import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createResourceIconManager, resourceFingerprint } from '../scripts/resource-icon-manager.mjs';
import { createAiBridge } from '../scripts/ai-bridge.mjs';
const icons = createRequire(import.meta.url)('../src/runtime/resource-icons.js');

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-resource-icons-'));
  const target = path.join(root, 'world');
  fs.mkdirSync(target);
  const resources = [
    { id: 'credits', name: 'Credits', description: 'Money used in transactions.', current: 500, max: 100000000 },
    { id: 'energy', name: 'Energy', description: 'Consumed by active superhuman output and powered technology.' },
    { id: 'stamina', name: 'Stamina', description: 'Physical exertion and sustaining movement.' }
  ];
  const resolve = () => ({ id: 'world', target, resources });
  return { root, target, resources, resolve, manager: createResourceIconManager(resolve),
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
function generated(resources) {
  return { value: { assignments: resources.map(row => ({ id: row.id,
    iconId: { credits: 'money-bag', energy: 'bolt', stamina: 'lungs' }[row.id] || 'heart' })) },
    usage: { total_tokens: 12 }, model: 'fixture', latencyMs: 2 };
}

test('batch assignment persists in world folder, reuses after restart and ignores numeric changes', async () => {
  const f = fixture();
  try {
    let calls = 0, prompt = '';
    const generate = async (text, rows) => { calls++; prompt = text; return generated(rows); };
    const result = await f.manager.assign('world', { generate });
    assert.equal(calls, 1);
    assert.deepEqual(result.resources.map(row => row.iconId), ['money-bag', 'bolt', 'lungs']);
    const input = JSON.parse(prompt.slice(prompt.indexOf('{"catalog"')));
    assert.equal(input.catalog.length, 24);
    assert.equal(input.resources.length, 3);
    assert.match(input.resources[1].description, /superhuman/);
    assert.equal(Object.hasOwn(input.resources[0], 'max'), false);
    assert.ok(fs.existsSync(path.join(f.target, 'presentation', 'resource-icons.json')));
    f.resources[0].current = 1; f.resources[0].max = 999;
    const reloaded = createResourceIconManager(f.resolve);
    await reloaded.assign('world', { generate });
    assert.equal(calls, 1);
    f.resources[1].description += ' A revised use.';
    const requested = [];
    await reloaded.assign('world', { generate: async (_, rows) => { requested.push(...rows); return generated(rows); } });
    assert.deepEqual(requested.map(row => row.id), ['energy']);
    assert.equal(reloaded.snapshot('world').needsAutomatic, false);
    assert.equal(resourceFingerprint(f.resources[0]), resourceFingerprint({ ...f.resources[0], current: 100 }));
  } finally { f.cleanup(); }
});

test('concurrent assignment collapses by world and preserves manual changes made during generation', async () => {
  const f = fixture();
  try {
    let release, calls = 0;
    const gate = new Promise(resolve => { release = resolve; });
    const generate = async (_, rows) => { calls++; await gate; return generated(rows); };
    const first = f.manager.assign('world', { generate });
    const second = f.manager.assign('alias', { generate });
    await Promise.resolve();
    assert.equal(f.manager.snapshot('world').assigning, true);
    f.manager.manual('world', { id: 'energy', iconId: 'atom' });
    release();
    await Promise.all([first, second]);
    assert.equal(calls, 1);
    assert.equal(f.manager.snapshot('world').resources[1].iconId, 'atom');
    assert.equal(f.manager.snapshot('world').resources[1].source, 'manual');
    let rows;
    await f.manager.assign('world', { mode: 'all', generate: async (_, requested) => { rows = requested; return generated(requested); } });
    assert.deepEqual(rows.map(row => row.id), ['credits', 'stamina']);
    f.manager.manual('world', { id: 'energy', iconId: null });
    assert.equal(f.manager.snapshot('world').resources[1].iconId, 'unknown');
    await f.manager.assign('world', { generate: async (_, requested) => generated(requested) });
    assert.equal(f.manager.snapshot('world').resources[1].source, 'automatic');
  } finally { f.cleanup(); }
});

test('invalid AI output is rejected atomically; retries are explicit and survive restart', async () => {
  const f = fixture();
  try {
    const invalid = [
      [],
      [{ id: 'credits', iconId: 'money-bag' }, { id: 'energy', iconId: 'bolt' }, { id: 'energy', iconId: 'lungs' }],
      [{ id: 'credits', iconId: 'money-bag' }, { id: 'energy', iconId: 'made-up' }, { id: 'stamina', iconId: 'lungs' }],
      [{ id: 'credits', iconId: 'money-bag' }, { id: 'energy', iconId: 'bolt' }, { id: 'extra', iconId: 'lungs' }]
    ];
    for (const assignments of invalid) {
      await assert.rejects(f.manager.assign('world', { mode: 'missing',
        generate: async () => ({ value: { assignments } }) }), /resource icon response/);
      assert.ok(f.manager.snapshot('world').resources.every(row => row.iconId === 'unknown'));
    }
    let calls = 0;
    const reload = createResourceIconManager(f.resolve);
    await reload.assign('world', { generate: async () => { calls++; } });
    assert.equal(calls, 0);
    assert.equal(reload.snapshot('world').needsAutomatic, false);
    await reload.assign('world', { mode: 'missing', generate: async (_, rows) => generated(rows) });
    assert.ok(reload.snapshot('world').resources.every(row => row.source === 'automatic'));
    assert.throws(() => reload.manual('world', { id: 'other', iconId: 'heart' }));
    assert.throws(() => reload.manual('world', { id: 'credits', iconId: '<script>' }));
  } finally { f.cleanup(); }
});

test('definitions changed during generation discard stale results; cancelled work does not apply', async () => {
  const f = fixture();
  try {
    await f.manager.assign('world', { generate: async (_, rows) => {
      f.resources[1].name = 'Revised energy';
      return generated(rows);
    } });
    assert.equal(f.manager.snapshot('world').resources[1].iconId, 'unknown');
    const controller = new AbortController();
    await assert.rejects(f.manager.assign('world', { mode: 'missing', signal: controller.signal,
      generate: async (_, rows) => { controller.abort(); return generated(rows); } }), /abort/i);
    assert.equal(f.manager.snapshot('world').resources[1].iconId, 'unknown');
  } finally { f.cleanup(); }
});

function installPackage(f) {
  const catalog = f.resources.map(row => ({ id: 'resource:' + row.id, kind: 'resource',
    path: row.id + '.json', source: { sourceId: row.id } }));
  const manifest = { id: 'world', catalogs: { entities: 'entities.json', byKind: 'kinds.json', lore: 'lore.json', prompts: 'prompts.json' } };
  fs.writeFileSync(path.join(f.target, 'manifest.json'), JSON.stringify(manifest));
  fs.writeFileSync(path.join(f.target, 'entities.json'), JSON.stringify(catalog));
  fs.writeFileSync(path.join(f.target, 'kinds.json'), JSON.stringify({ resource: catalog.map(row => row.id) }));
  for (const file of ['lore.json', 'prompts.json']) fs.writeFileSync(path.join(f.target, file), '[]');
  f.resources.forEach(row => fs.writeFileSync(path.join(f.target, row.id + '.json'), JSON.stringify({
    id: 'resource:' + row.id, kind: 'resource', name: row.name, source: { sourceId: row.id },
    data: { usageInstructions: row.description, initialValue: row.current, maxValue: row.max }
  })));
}

test('HTTP feature uses auxiliary provider, exposes usage and restores persisted icons through fresh bridge', async () => {
  const f = fixture(); installPackage(f);
  const original = fs.readFileSync(path.join(f.target, 'manifest.json'), 'utf8');
  let calls = 0;
  const bridge = createAiBridge({ port: 0, worldsRoot: f.root, logError: () => {},
    assignResourceIcons: async (prompt, options) => {
      calls++; assert.equal(options.backend, 'codex'); assert.equal(options.model, 'gpt-5.6-sol');
      assert.equal(options.reasoningEffort, 'high');
      return generated(JSON.parse(prompt.slice(prompt.indexOf('{"catalog"'))).resources);
    } });
  let next;
  try {
    const { host, port } = await bridge.listen();
    const base = 'http://' + host + ':' + port + '/library/worlds/world/resource-icons';
    const response = await fetch(base + '/assign', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ auxiliary: { mode: 'custom', model: 'gpt-5.6-sol', reasoningEffort: 'high' } }) });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).resources[0].iconId, 'money-bag');
    assert.equal(bridge.usage.resourceIcons.calls, 1);
    assert.equal(bridge.usage.totalTokens, 12);
    const again = await fetch(base + '/assign', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(again.status, 200);
    assert.equal(calls, 1);
    assert.equal((await fetch(base + '/assign')).status, 405);
    assert.equal(fs.readFileSync(path.join(f.target, 'manifest.json'), 'utf8'), original);
    await bridge.close();
    next = createAiBridge({ port: 0, worldsRoot: f.root, logError: () => {} });
    const address = await next.listen();
    const result = await (await fetch('http://' + address.host + ':' + address.port + '/library/worlds/world/resource-icons')).json();
    assert.deepEqual(result.resources.map(row => row.iconId), ['money-bag', 'bolt', 'lungs']);
  } finally { await bridge.close(); if (next) await next.close(); f.cleanup(); }
});

test('catalog rendering cannot inject provider SVG and uses neutral icon until an explicit choice', () => {
  assert.equal(icons.catalog.length, 24);
  for (const id of ['money-bag', 'resilience', 'corruption']) assert.ok(icons.valid(id));
  assert.equal(icons.svg('<script>'), icons.svg('unknown'));
  assert.match(icons.svg('unknown'), /svg/);
  const presentation = createRequire(import.meta.url)('../src/runtime/presentation-resolver.js');
  assert.equal(presentation.resourcePresentation({ id: 'energy', name: 'Energy' }).iconId, 'unknown');
  assert.equal(presentation.resourcePresentation({ id: 'health', iconId: 'heart' }).iconId, 'heart');
});

test('app loads stored choices without regeneration and updates meters without rebuilding panel', async () => {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const fragment = source.slice(source.indexOf('  const resourceIconStates = new Map();'), source.indexOf('  const translationStores = new Map();'));
  const meter = { dataset: { resourceId: 'credits' }, icon: { innerHTML: '' } };
  let posts = 0;
  const state = { worldId: 'world', needsAutomatic: false, assigning: false, resources: [{ id: 'credits', iconId: 'money-bag' }] };
  const context = vm.createContext({
    activeSession: { worldRef: { id: 'world' } }, uiSelectors: { world: session => session.worldRef },
    TextAdventureResourceIcons: icons, dictionaryWorld: null,
    $: (selector, root) => root ? root.icon : null, $$: () => [meter],
    fetchLibraryJson: async () => structuredClone(state),
    ensureAiRequestConfiguration: async () => {}, getAuxiliaryRequestOptions: () => ({}),
    fetchAiBridge: async () => { posts++; return { ok: true, json: async () => structuredClone(state) }; },
    fetchAiBridgeJson: async () => ({}), renderAiUsage: () => {}
  });
  vm.runInContext(fragment, context);
  vm.runInContext('applyResourceMeterIcon', context)(meter);
  assert.equal(meter.dataset.resourceIcon, 'unknown');
  const ensure = vm.runInContext('ensureWorldResourceIcons', context);
  await ensure('world'); await ensure('world');
  assert.equal(posts, 0);
  assert.equal(meter.dataset.resourceIcon, 'money-bag');
  state.needsAutomatic = true;
  await Promise.all([ensure('world'), ensure('world')]);
  assert.equal(posts, 1);
});
