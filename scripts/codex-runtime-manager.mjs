import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

export const CODEX_RUNTIME_MANIFEST = Object.freeze({
  platform: process.platform === 'win32' ? 'win32-x64' : `${process.platform}-${process.arch}`,
  supportedVersions: Object.freeze(['0.145.0']),
  assets: Object.freeze({ '0.145.0': Object.freeze({ version: '0.145.0', platform: 'win32-x64', assetName: 'codex.exe', sha256: '' }) })
});

const clone = value => JSON.parse(JSON.stringify(value));
const sha256 = filePath => crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');

function runVersion(executable, timeoutMs = 5000) {
  return new Promise(resolve => {
    const child = spawn(executable, ['--version'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let stdout = '', stderr = '', timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', error => { clearTimeout(timer); resolve({ ok: false, error: error.message, stdout, stderr, timedOut }); });
    child.on('close', code => { clearTimeout(timer); resolve({ ok: code === 0 && !timedOut, code, stdout: stdout.trim(), stderr: stderr.trim(), timedOut }); });
  });
}

function readVersion(output) {
  return String(output || '').match(/(?:codex\s+)?v?(\d+\.\d+\.\d+)/i)?.[1] || '';
}

export function createCodexRuntimeManager({ rootPath, manifest = CODEX_RUNTIME_MANIFEST, probe = runVersion, copyFile = fs.copyFileSync } = {}) {
  if (!rootPath) throw new Error('Codex runtime rootPath is required.');
  const executableName = process.platform === 'win32' ? 'codex.exe' : 'codex';
  const executablePath = path.join(rootPath, executableName);
  const statePath = path.join(rootPath, 'runtime-state.json');
  const loadState = () => fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : { status: 'missing', version: null, source: 'managed-runtime' };
  const saveState = state => { fs.mkdirSync(rootPath, { recursive: true }); fs.writeFileSync(statePath, JSON.stringify(state, null, 2)); };

  async function validateAsset(assetPath, expectedVersion, expectedSha256 = '') {
    if (!fs.existsSync(assetPath)) throw new Error(`Codex runtime asset is missing: ${assetPath}`);
    if (expectedSha256 && sha256(assetPath).toLowerCase() !== expectedSha256.toLowerCase()) throw new Error('Codex runtime asset SHA-256 does not match the supported manifest.');
    const probeResult = await probe(assetPath);
    const actualVersion = readVersion(probeResult.stdout);
    if (!probeResult.ok || actualVersion !== expectedVersion) throw new Error(`Codex runtime --version probe failed or returned ${actualVersion || 'unknown'}; expected ${expectedVersion}.`);
    return { version: actualVersion, sha256: sha256(assetPath) };
  }

  async function replace(operation, { assetPath, version, expectedSha256 = '' } = {}) {
    const expected = version || manifest.supportedVersions[0];
    if (!manifest.supportedVersions.includes(expected)) throw new Error(`Unsupported Codex runtime version: ${expected}.`);
    let verified;
    try {
      verified = await validateAsset(assetPath, expected, expectedSha256 || manifest.assets[expected]?.sha256 || '');
    } catch (error) {
      saveState({ ...loadState(), lastOperation: operation, operationStatus: 'failed', error: error.message, updatedAt: new Date().toISOString() });
      throw error;
    }
    const temporary = path.join(rootPath, `.codex-runtime-${process.pid}-${Date.now()}.tmp`);
    const backup = `${executablePath}.previous`;
    fs.mkdirSync(rootPath, { recursive: true });
    let staged;
    try {
      copyFile(assetPath, temporary);
      staged = await validateAsset(temporary, expected, verified.sha256);
    } catch (error) {
      if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
      saveState({ ...loadState(), lastOperation: operation, operationStatus: 'failed', error: error.message, updatedAt: new Date().toISOString() });
      throw error;
    }
    if (fs.existsSync(backup)) fs.rmSync(backup, { force: true });
    const hadExisting = fs.existsSync(executablePath);
    try {
      if (hadExisting) fs.renameSync(executablePath, backup);
      fs.renameSync(temporary, executablePath);
      if (fs.existsSync(backup)) fs.rmSync(backup, { force: true });
      saveState({ status: 'healthy', version: staged.version, sha256: staged.sha256, source: 'managed-runtime', lastOperation: operation, operationStatus: 'succeeded', error: '', updatedAt: new Date().toISOString() });
      return { ok: true, action: operation, path: executablePath, ...staged };
    } catch (error) {
      if (fs.existsSync(executablePath)) fs.rmSync(executablePath, { force: true });
      if (fs.existsSync(backup)) fs.renameSync(backup, executablePath);
      if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
      const previous = loadState();
      saveState({ ...previous, status: hadExisting && previous.status === 'healthy' ? 'healthy' : 'failed', lastOperation: operation, operationStatus: 'failed', error: error.message, rollback: hadExisting, updatedAt: new Date().toISOString() });
      throw error;
    }
  }

  const install = options => replace('install', options);
  const repair = options => replace('repair', options);
  const update = options => options?.assetPath
    ? replace('update', options)
    : Promise.resolve({ ok: false, action: 'update', status: 'unavailable', reason: 'No trusted update asset is available.' });
  const reinstall = options => replace('reinstall', options);
  const status = () => ({ ...loadState(), path: executablePath, manifest: clone(manifest) });
  return Object.freeze({ install, repair, update, reinstall, status, validateAsset });
}

export { readVersion, runVersion, sha256 };
