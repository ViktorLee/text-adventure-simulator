import test from 'node:test';
import { createAiBridge } from '../scripts/ai-bridge.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readWorldTranslations, updateWorldTranslations } from '../scripts/library-manager.mjs';
test('world dictionary persists under package, merges entries and deletes without changing manifest', () => {
 const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-dictionary-'));
 try {
  fs.mkdirSync(path.join(root, 'world'));
  const manifest = JSON.stringify({ id: 'world' });
  fs.writeFileSync(path.join(root, 'world', 'manifest.json'), manifest);
  assert.equal(readWorldTranslations(root, 'world').exists, false);
  const row = { id: 'entry', scope: JSON.stringify('world:world'), kind: 'text', language: 'zh-CN', source: 'Original', text: '译文' };
  updateWorldTranslations(root, 'world', { entries: [row] });
  assert.equal(readWorldTranslations(root, 'world').entries[0].text, '译文');
  assert.ok(fs.existsSync(path.join(root, 'world', 'translations', 'dictionary.json')));
  assert.throws(() => updateWorldTranslations(root, 'world', { entries: [{ ...row, scope: JSON.stringify('world:other') }] }));
  assert.throws(() => readWorldTranslations(root, '../escape'));
  updateWorldTranslations(root, 'world', { remove: ['entry'] });
  assert.deepEqual(readWorldTranslations(root, 'world').entries, []);
  assert.equal(fs.readFileSync(path.join(root, 'world', 'manifest.json'), 'utf8'), manifest);
 } finally { fs.rmSync(root, { recursive: true, force: true }); }
});


test('dictionary HTTP API writes and reads an isolated package', async () => {
 const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-dictionary-http-'));
 fs.mkdirSync(path.join(root, 'world'));
 fs.writeFileSync(path.join(root, 'world', 'manifest.json'), JSON.stringify({ id: 'world' }));
 const bridge = createAiBridge({ port: 0, worldsRoot: root, logError: () => {} });
 try {
  const address = await bridge.listen();
  const url = 'http://' + address.host + ':' + address.port + '/library/worlds/world/translations';
  const row = { id: 'row', scope: JSON.stringify('world:world'), kind: 'name', language: 'zh-CN', source: 'Harbor', text: '港口' };
  assert.equal((await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entries: [row] }) })).status, 200);
  assert.equal((await (await fetch(url)).json()).entries[0].text, '港口');
 } finally {
  await bridge.close();
  fs.rmSync(root, { recursive: true, force: true });
 }
});
