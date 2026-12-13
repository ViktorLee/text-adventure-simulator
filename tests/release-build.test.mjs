import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  DEVELOPER_ALLOWLIST,
  PLAYER_ALLOWLIST,
  filesForRelease,
  readProductVersion,
  verifyReleaseService
} from '../scripts/build-release.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const builder = path.join(repositoryRoot, 'scripts', 'build-release.mjs');
const archiveHelper = path.join(repositoryRoot, 'scripts', 'release-archive.ps1');

test('Player and Developer manifests expose separate explicit allowlists', () => {
  assert.equal(readProductVersion(), '0.10.1');
  assert.ok(PLAYER_ALLOWLIST.includes('src'));
  assert.ok(PLAYER_ALLOWLIST.includes('scripts/turn-usage.mjs'));
  assert.ok(PLAYER_ALLOWLIST.includes('schemas/runtime-v2/session-v2.schema.json'));
  assert.ok(PLAYER_ALLOWLIST.includes('schemas/runtime-v2/scene-event.schema.json'));
  assert.ok(PLAYER_ALLOWLIST.includes('schemas/runtime-v2/opening-plan.schema.json'));
  assert.ok(PLAYER_ALLOWLIST.includes('schemas/runtime-v2/migration-report.schema.json'));
  assert.ok(PLAYER_ALLOWLIST.includes('schemas/runtime-v2/compatibility-report.schema.json'));
  assert.ok(PLAYER_ALLOWLIST.includes('schemas/runtime-v2/state-op.schema.json'));
  assert.ok(PLAYER_ALLOWLIST.includes('schemas/runtime-v2/turn-intent.schema.json'));
  assert.ok(PLAYER_ALLOWLIST.includes('schemas/runtime-v2/turn-resolution.schema.json'));
  assert.ok(PLAYER_ALLOWLIST.includes('schemas/runtime-v2/story-start-ir.schema.json'));
  assert.ok(PLAYER_ALLOWLIST.includes('schemas/runtime-v2/world-ir.schema.json'));
  assert.ok(PLAYER_ALLOWLIST.includes('scripts/external/world-ir-compiler.mjs'));
  assert.ok(PLAYER_ALLOWLIST.includes('scripts/world-versions.mjs'));
  assert.ok(DEVELOPER_ALLOWLIST.includes('Import-World.cmd'));
  assert.ok(!PLAYER_ALLOWLIST.includes('Import-World.cmd'));
  assert.ok(PLAYER_ALLOWLIST.includes('scripts/codex-runtime-manager.mjs'));
  assert.ok(PLAYER_ALLOWLIST.includes('scripts/codex-model-catalog.mjs'));
  assert.ok(PLAYER_ALLOWLIST.includes('scripts/resource-icon-manager.mjs'));
  assert.ok(PLAYER_ALLOWLIST.includes('启动游戏.bat'));
  assert.ok(!PLAYER_ALLOWLIST.includes('tests'));
  assert.ok(!PLAYER_ALLOWLIST.includes('docs'));
  assert.ok(DEVELOPER_ALLOWLIST.includes('tests'));
  assert.ok(DEVELOPER_ALLOWLIST.includes('docs'));
  assert.ok(DEVELOPER_ALLOWLIST.includes('scripts/refactor'));
  assert.ok(DEVELOPER_ALLOWLIST.includes('docs/archive/runtime-v2/tasks'));
  assert.ok(DEVELOPER_ALLOWLIST.includes('docs/archive/runtime-v2/templates'));
  assert.ok(DEVELOPER_ALLOWLIST.includes('.gitignore'));
  assert.ok(!DEVELOPER_ALLOWLIST.includes('CLAUDE.md'));

  const sample = [
    '.env.example', '.git/config', ['.private', 'photo.jpg'].join('/'), 'README.md',
    'saves/slot.json', 'sessions/example/LOG.md', 'src/app.js',
    'tests/release-build.test.mjs', 'worlds/example/manifest.json'
  ];
  assert.deepEqual(filesForRelease('player', sample), ['README.md', 'src/app.js']);
  assert.deepEqual(filesForRelease('developer', sample), ['README.md', 'src/app.js', 'tests/release-build.test.mjs']);
});

test('Player Release starts ai-bridge from the package and fails when a static dependency is missing', async t => {
  const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-player-service-'));
  t.after(() => fs.rmSync(outputRoot, { recursive: true, force: true }));

  const build = spawnSync(process.execPath, [
    builder, '--output', outputRoot, '--version', '0.0.0-test', '--type', 'player', '--keep-staging'
  ], { cwd: repositoryRoot, encoding: 'utf8' });
  assert.equal(build.status, 0, build.stderr || build.stdout);
  assert.match(build.stdout, /service check: passed/);

  const playerStaging = path.join(outputRoot, 'staging', 'player');
  const runtimeManager = path.join(playerStaging, 'scripts', 'codex-runtime-manager.mjs');
  assert.ok(fs.existsSync(runtimeManager));
  fs.rmSync(runtimeManager);
  await assert.rejects(
    verifyReleaseService(playerStaging),
    /exited with code|did not become healthy/
  );
});

test('release builder creates and round-trips clean Player and Developer ZIPs', t => {
  const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-release-build-'));
  const extractRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-release-extract-'));
  t.after(() => fs.rmSync(outputRoot, { recursive: true, force: true }));
  t.after(() => fs.rmSync(extractRoot, { recursive: true, force: true }));
  fs.writeFileSync(path.join(outputRoot, 'text-adventure-simulator-v0.0.0-old-player.zip'), 'stale');
  fs.writeFileSync(path.join(outputRoot, 'text-adventure-simulator-v0.0.0-old-developer.zip.sha256'), 'stale');

  const build = spawnSync(process.execPath, [
    builder, '--output', outputRoot, '--version', '0.0.0-test', '--skip-service-check', '--keep-staging'
  ], { cwd: repositoryRoot, encoding: 'utf8' });
  assert.equal(build.status, 0, build.stderr || build.stdout);
  assert.ok(!fs.existsSync(path.join(outputRoot, 'text-adventure-simulator-v0.0.0-old-player.zip')));
  assert.ok(!fs.existsSync(path.join(outputRoot, 'text-adventure-simulator-v0.0.0-old-developer.zip.sha256')));

  const playerStaging = path.join(outputRoot, 'staging', 'player');
  const developerStaging = path.join(outputRoot, 'staging', 'developer');
  for (const file of ['Import-World.cmd','scripts/external-pull.mjs','package.json','package-lock.json','docs/tas/DECISIONS.md','tests/dm-runtime.test.mjs','tests/external-upgrade.test.mjs']) {
    assert.ok(fs.existsSync(path.join(developerStaging,file)),file);
  }
  assert.ok(!fs.existsSync(path.join(playerStaging,'scripts/external-pull.mjs')));
  assert.ok(!fs.existsSync(path.join(playerStaging,'scripts/refactor')));
  assert.ok(fs.existsSync(path.join(playerStaging,'scripts/external/world-ir-compiler.mjs')));
  assert.ok(fs.existsSync(path.join(playerStaging, '启动游戏.bat')));
  assert.ok(fs.existsSync(path.join(playerStaging, 'src', 'index.html')));
  assert.ok(fs.existsSync(path.join(playerStaging, 'schemas', 'runtime-v2', 'session-v2.schema.json')));
  assert.ok(fs.existsSync(path.join(playerStaging, 'schemas', 'runtime-v2', 'scene-event.schema.json')));
  assert.ok(fs.existsSync(path.join(playerStaging, 'schemas', 'runtime-v2', 'opening-plan.schema.json')));
  const playerImport = spawnSync(process.execPath, [
    '--input-type=module', '--eval', "await import('./scripts/library-manager.mjs')"
  ], { cwd: playerStaging, encoding: 'utf8' });
  assert.equal(playerImport.status, 0, playerImport.stderr || playerImport.stdout);
  const playerGmImport = spawnSync(process.execPath, [
    '--input-type=module', '--eval', "await import('./src/gm-runtime.js')"
  ], { cwd: playerStaging, encoding: 'utf8' });
  assert.equal(playerGmImport.status, 0, playerGmImport.stderr || playerGmImport.stdout);
  assert.ok(!fs.existsSync(path.join(playerStaging, 'tests')));
  assert.ok(fs.existsSync(path.join(developerStaging, 'tests', 'release-build.test.mjs')));
  assert.ok(fs.existsSync(path.join(developerStaging, 'scripts', 'refactor', 'migration-dry-run.mjs')));
  assert.ok(fs.existsSync(path.join(developerStaging, 'docs', 'archive', 'runtime-v2', 'engineering', '10_RELEASE_SECURITY_PRIVACY.md')));
  assert.ok(!fs.existsSync(path.join(developerStaging, 'CLAUDE.md')));

  for (const type of ['player', 'developer']) {
    const archive = path.join(outputRoot, `text-adventure-simulator-v0.0.0-test-${type}.zip`);
    const checksum = `${archive}.sha256`;
    assert.ok(fs.existsSync(archive));
    assert.match(fs.readFileSync(checksum, 'utf8'), /^[a-f0-9]{64}  /);
    const destination = path.join(extractRoot, type);
    const expand = spawnSync('powershell.exe', [
      '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', archiveHelper,
      '-Mode', 'Expand', '-SourcePath', archive, '-DestinationPath', destination
    ], { cwd: repositoryRoot, encoding: 'utf8' });
    assert.equal(expand.status, 0, expand.stderr || expand.stdout);
    assert.ok(fs.existsSync(path.join(destination, '启动游戏.bat')));
  }
});
