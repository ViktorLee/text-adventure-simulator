import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createGameSettingsStore } from '../scripts/game-settings.mjs';
import { createAiBridge } from '../scripts/ai-bridge.mjs';

test('browser preferences migrate once, persist on disk and load in another browser', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tas-settings-'));
  const file = path.join(root, 'settings.json');
  const bridge = createAiBridge({ port: 0, gameSettingsPath: file });
  try {
    const { port } = await bridge.listen();
    const context = vm.createContext({ fetch, AbortSignal });
    vm.runInContext(await fs.readFile(new URL('../src/game-settings.js', import.meta.url), 'utf8'), context);
    const statuses = [];
    const options = { baseUrl: `http://127.0.0.1:${port}`, onStatus: (...args) => statuses.push(args) };
    const first = context.TextAdventureGameSettings.create({ ...options, storage: { getItem: key => key.includes('preferences') ? JSON.stringify({ fontSize: '23', aiModel: 'gpt-6.1-sol' }) : 'hidden' } });
    await first.load();
    assert.equal(first.preferences().fontSize, '23');
    assert.equal(first.getItem('text-adventure-original-on-hover-v1'), 'hidden');
    await Promise.all([first.setPreferences({ ...first.preferences(), theme: 'pine' }), first.setItem('text-adventure-original-on-hover-v1', 'visible')]);
    const second = context.TextAdventureGameSettings.create({ ...options, storage: { getItem: () => { throw new Error('Old browser must not be read'); } } });
    await second.load();
    assert.equal(second.preferences().theme, 'pine');
    assert.equal(second.preferences().aiModel, 'gpt-6.1-sol');
    assert.equal(second.getItem('text-adventure-original-on-hover-v1'), 'visible');
    assert.equal(JSON.parse(await fs.readFile(file, 'utf8')).preferences.fontSize, '23');
    assert.equal(statuses.some(([status]) => status === 'error'), false);
    await bridge.close();
    await second.setItem('text-adventure-original-on-hover-v1', 'hidden');
    assert.equal(statuses.at(-1)[0], 'error');
  } finally { await bridge.close(); await fs.rm(root, { recursive: true, force: true }); }
});

test('initialization preserves existing settings; corrupt file is never overwritten', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tas-settings-'));
  try {
    const file = path.join(root, 'settings.json');
    const store = createGameSettingsStore(file);
    await store.write({ preferences: { fontSize: '24' } }, true);
    await store.write({ preferences: { fontSize: '12' } }, true);
    assert.equal((await store.read()).preferences.fontSize, '24');
    const [, reloaded] = await Promise.all([
      store.write({ preferences: { aiCodexNarratorModel: 'writer' } }), store.read()
    ]);
    assert.equal(reloaded.preferences.aiCodexNarratorModel, 'writer');
    await fs.writeFile(file, '{broken');
    await assert.rejects(store.write({ preferences: { fontSize: '12' } }));
    assert.equal(await fs.readFile(file, 'utf8'), '{broken');
    assert.deepEqual(await fs.readdir(root), ['settings.json']);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
