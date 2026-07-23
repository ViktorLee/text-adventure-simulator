import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createCodexRuntimeManager } from '../scripts/codex-runtime-manager.mjs';

const digest = value => crypto.createHash('sha256').update(value).digest('hex');

test('Codex runtime manager verifies version and SHA-256 before atomic install', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-codex-runtime-'));
  const asset = path.join(root, 'asset.exe');
  fs.writeFileSync(asset, 'fake-codex-0.145.0');
  const manager = createCodexRuntimeManager({ rootPath: path.join(root, 'managed'), probe: async candidate => ({ ok: true, stdout: 'codex 0.145.0', stderr: '', code: 0 }) });
  const result = await manager.install({ assetPath: asset, version: '0.145.0', expectedSha256: digest('fake-codex-0.145.0') });
  assert.equal(result.version, '0.145.0');
  assert.equal(manager.status().status, 'healthy');
  assert.equal(fs.existsSync(result.path), true);
  assert.equal(Object.hasOwn(manager.status(), 'auth'), false);
});

test('Codex runtime manager rejects a corrupt asset and preserves the existing runtime', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-codex-runtime-'));
  const asset = path.join(root, 'asset.exe');
  fs.writeFileSync(asset, 'corrupt');
  const manager = createCodexRuntimeManager({ rootPath: path.join(root, 'managed'), probe: async () => ({ ok: true, stdout: 'codex 0.145.0', stderr: '', code: 0 }) });
  await assert.rejects(() => manager.install({ assetPath: asset, version: '0.145.0', expectedSha256: digest('expected') }), /SHA-256/);
  assert.equal(manager.status().status, 'missing');
});

test('Codex runtime stream or version probe failure is reported as runtime validation failure, not auth data', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-codex-runtime-'));
  const asset = path.join(root, 'asset.exe');
  fs.writeFileSync(asset, 'fake');
  const manager = createCodexRuntimeManager({ rootPath: path.join(root, 'managed'), probe: async () => ({ ok: false, stdout: '', stderr: 'stream disconnected', code: 1 }) });
  await assert.rejects(() => manager.install({ assetPath: asset, version: '0.145.0' }), /version probe failed/);
  assert.equal(manager.status().status, 'missing');
});
