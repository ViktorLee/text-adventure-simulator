import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertReleaseTree } from './spec/check-release-tree.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const archiveHelper = path.join(repositoryRoot, 'scripts', 'release-archive.ps1');
const releaseTypes = ['player', 'developer'];

export const PLAYER_ALLOWLIST = Object.freeze([
  'CHANGELOG.md',
  'README.md',
  'schemas/world-entity-v1.schema.json',
  'schemas/world-package-manifest-v1.schema.json',
  'schemas/runtime-v2/session-v2.schema.json',
  'schemas/runtime-v2/scene-event.schema.json',
  'schemas/runtime-v2/migration-report.schema.json',
  'schemas/runtime-v2/compatibility-report.schema.json',
  'schemas/runtime-v2/state-op.schema.json',
  'schemas/runtime-v2/turn-intent.schema.json',
  'schemas/runtime-v2/turn-resolution.schema.json',
  'schemas/runtime-v2/action-assessment.schema.json',
  'schemas/runtime-v2/major-event.schema.json',
  'schemas/runtime-v2/story-start-ir.schema.json',
  'schemas/runtime-v2/opening-plan.schema.json',
  'schemas/runtime-v2/world-ir.schema.json',
  'scripts/ai-bridge.mjs',
  'scripts/turn-usage.mjs',
  'scripts/game-settings.mjs',
  'scripts/dm-director.mjs',
  'scripts/narrative-archive.mjs',
  'scripts/ai-task-registry.mjs',
  'scripts/ai-narrative-smoke.mjs',
  'scripts/codex-runtime-manager.mjs',
  'scripts/codex-model-catalog.mjs',
  'scripts/resource-icon-manager.mjs',
  'scripts/import-external-world.mjs',
  'scripts/external/world-ir-compiler.mjs',
  'scripts/library-manager.mjs',
  'scripts/start-local-game.ps1',
  'scripts/world-package.mjs',
  'scripts/world-versions.mjs',
  'scripts/source-layout.mjs',
  'scripts/external/definition.mjs',
  'scripts/external/coverage.mjs',
  'scripts/external/rules.mjs',
  'src',
  '启动游戏.bat'
]);

export const DEVELOPER_ALLOWLIST = Object.freeze([
  ...PLAYER_ALLOWLIST,
  '.gitignore',
  'AGENTS.md',
  'SDL.md',
  'package.json',
  'package-lock.json',
  'playwright.config.mjs',
  'scripts/README.md',
  'docs',
  'schemas/runtime-v2',
  'scripts/build-release.mjs',
  'scripts/refactor',
  'scripts/release-archive.ps1',
  'scripts/spec',
  'docs/archive/runtime-v2/tasks',
  'docs/archive/runtime-v2/templates',
  'tests'
]);

function parseArguments(argv) {
  const options = {
    outputDirectory: path.join(repositoryRoot, 'dist', 'release'),
    keepStaging: false,
    types: [...releaseTypes],
    verifyService: true,
    version: null
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--output') options.outputDirectory = path.resolve(argv[++index]);
    else if (argument === '--type') {
      const value = argv[++index];
      if (value !== 'all' && !releaseTypes.includes(value)) throw new Error(`Unknown release type: ${value}`);
      options.types = value === 'all' ? [...releaseTypes] : [value];
    } else if (argument === '--version') options.version = argv[++index];
    else if (argument === '--keep-staging') options.keepStaging = true;
    else if (argument === '--skip-service-check') options.verifyService = false;
    else throw new Error(`Unknown argument: ${argument}`);
  }
  return options;
}

export function readProductVersion() {
  const indexHtml = fs.readFileSync(path.join(repositoryRoot, 'src', 'index.html'), 'utf8');
  const match = indexHtml.match(/main-menu-footer[^>]*>[\s\S]*?<strong>v(\d+\.\d+\.\d+)<\/strong>/);
  if (!match) throw new Error('Unable to determine the product version from src/index.html.');
  return match[1];
}

function trackedFiles() {
  const result = spawnSync('git', ['ls-files', '--cached', '-z'], {
    cwd: repositoryRoot,
    encoding: 'buffer',
    windowsHide: true
  });
  if (result.status !== 0) {
    throw new Error(`git ls-files failed: ${result.stderr.toString('utf8').trim()}`);
  }
  return result.stdout.toString('utf8').split('\0').filter(Boolean).map(file => file.replaceAll('\\', '/'));
}

function matchesAllowlist(relativePath, allowlist) {
  return allowlist.some(entry => relativePath === entry || relativePath.startsWith(`${entry}/`));
}

export function filesForRelease(type, files = trackedFiles()) {
  if (!releaseTypes.includes(type)) throw new Error(`Unknown release type: ${type}`);
  const allowlist = type === 'player' ? PLAYER_ALLOWLIST : DEVELOPER_ALLOWLIST;
  const localOnly = /^docs\/(?:[^/]+-reference\/|tas\/TAS_ACCEPTANCE_CORPUS\.json$)/i;
  return files.filter(file => !localOnly.test(file) && matchesAllowlist(file, allowlist)).sort();
}

function safeRemove(target, outputRoot) {
  const resolvedTarget = path.resolve(target);
  const resolvedRoot = path.resolve(outputRoot);
  if (resolvedTarget === resolvedRoot || !resolvedTarget.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw new Error(`Refusing to remove path outside release output: ${resolvedTarget}`);
  }
  fs.rmSync(resolvedTarget, { recursive: true, force: true });
}

function cleanPreviousArtifacts(outputRoot, type) {
  if (!fs.existsSync(outputRoot)) return;
  const pattern = new RegExp(`^text-adventure-simulator-v.+-${type}\\.zip(?:\\.sha256)?$`);
  for (const entry of fs.readdirSync(outputRoot, { withFileTypes: true })) {
    if (entry.isFile() && pattern.test(entry.name)) {
      safeRemove(path.join(outputRoot, entry.name), outputRoot);
    }
  }
}

function copyReleaseTree(type, stagingRoot, files) {
  for (const relativePath of files) {
    const source = path.join(repositoryRoot, ...relativePath.split('/'));
    const destination = path.join(stagingRoot, ...relativePath.split('/'));
    if (!fs.existsSync(source) || !fs.statSync(source).isFile()) {
      throw new Error(`Allowlisted tracked file is missing: ${relativePath}`);
    }
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(source, destination);
  }
  if (!fs.existsSync(path.join(stagingRoot, '启动游戏.bat'))) {
    throw new Error(`${type} staging is missing 启动游戏.bat.`);
  }
}

function runArchiveHelper(mode, sourcePath, destinationPath) {
  const result = spawnSync('powershell.exe', [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', archiveHelper,
    '-Mode', mode, '-SourcePath', sourcePath, '-DestinationPath', destinationPath
  ], { cwd: repositoryRoot, encoding: 'utf8', windowsHide: true });
  if (result.status !== 0) {
    throw new Error(`Release archive ${mode.toLowerCase()} failed: ${result.stderr || result.stdout}`);
  }
}

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function reservePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(error => error ? reject(error) : resolve(port));
    });
  });
}

function request({ method = 'GET', port, pathname }) {
  return new Promise((resolve, reject) => {
    const handle = http.request({ host: '127.0.0.1', method, path: pathname, port, timeout: 2000 }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => resolve({ body, statusCode: response.statusCode }));
    });
    handle.once('error', reject);
    handle.once('timeout', () => handle.destroy(new Error('request timed out')));
    handle.end();
  });
}

async function waitForHealth(port, child) {
  const deadline = Date.now() + 15000;
  let lastError = null;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Extracted release service exited with code ${child.exitCode}.`);
    try {
      const response = await request({ port, pathname: '/health' });
      if (response.statusCode === 200 && JSON.parse(response.body).service === 'text-adventure-simulator') return;
    } catch (error) {
      lastError = error;
    }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error(`Extracted release service did not become healthy: ${lastError?.message || 'timeout'}`);
}

function waitForExit(child, timeoutMs = 5000) {
  if (child.exitCode !== null) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('Extracted release service did not exit after shutdown.'));
    }, timeoutMs);
    child.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });
  });
}

export async function verifyReleaseService(packageRoot) {
  const port = await reservePort();
  const child = spawn(process.execPath, ['scripts/ai-bridge.mjs'], {
    cwd: packageRoot,
    env: { ...process.env, AI_BRIDGE_PORT: String(port), NODE_ENV: 'production' },
    stdio: 'ignore',
    windowsHide: true
  });
  try {
    await waitForHealth(port, child);
    const response = await request({ method: 'POST', port, pathname: '/service/shutdown' });
    if (response.statusCode !== 200) throw new Error(`Extracted release shutdown returned ${response.statusCode}.`);
    await waitForExit(child);
  } finally {
    if (child.exitCode === null) {
      child.kill();
      await waitForExit(child).catch(() => {});
    }
  }
}

async function buildRelease(type, options, files) {
  const outputRoot = path.resolve(options.outputDirectory);
  const stagingRoot = path.join(outputRoot, 'staging', type);
  const baseName = `text-adventure-simulator-v${options.version}-${type}`;
  const archivePath = path.join(outputRoot, `${baseName}.zip`);
  const checksumPath = `${archivePath}.sha256`;

  fs.mkdirSync(outputRoot, { recursive: true });
  cleanPreviousArtifacts(outputRoot, type);
  safeRemove(stagingRoot, outputRoot);
  fs.mkdirSync(stagingRoot, { recursive: true });
  copyReleaseTree(type, stagingRoot, files);
  assertReleaseTree(stagingRoot);
  runArchiveHelper('Compress', stagingRoot, archivePath);

  const verificationRoot = fs.mkdtempSync(path.join(os.tmpdir(), `tas-release-${type}-`));
  try {
    runArchiveHelper('Expand', archivePath, verificationRoot);
    assertReleaseTree(verificationRoot);
    if (!fs.existsSync(path.join(verificationRoot, '启动游戏.bat'))) {
      throw new Error(`${type} ZIP did not preserve 启动游戏.bat.`);
    }
    if (options.verifyService) await verifyReleaseService(verificationRoot);
  } finally {
    fs.rmSync(verificationRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }

  const digest = sha256(archivePath);
  fs.writeFileSync(checksumPath, `${digest}  ${path.basename(archivePath)}\n`, 'utf8');
  if (!options.keepStaging) safeRemove(stagingRoot, outputRoot);
  return { archivePath, checksumPath, digest, fileCount: files.length, stagingRoot, type };
}

export async function buildReleases(options) {
  const files = trackedFiles();
  const results = [];
  for (const type of options.types) {
    results.push(await buildRelease(type, options, filesForRelease(type, files)));
  }
  return results;
}

const invokedDirectly = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  try {
    const options = parseArguments(process.argv.slice(2));
    options.version ||= readProductVersion();
    const results = await buildReleases(options);
    for (const result of results) {
      console.log(`${result.type}: ${result.fileCount} files`);
      console.log(`staging: ${options.keepStaging ? result.stagingRoot : 'cleaned after packaging'}`);
      console.log(`archive: ${result.archivePath}`);
      console.log(`sha256: ${result.digest}`);
      console.log('extracted scan: passed');
      console.log(`service check: ${options.verifyService ? 'passed' : 'skipped'}`);
    }
  } catch (error) {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  }
}
