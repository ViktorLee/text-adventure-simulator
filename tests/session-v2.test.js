const test = require('node:test');
const assert = require('node:assert/strict');
const runtime = require('../src/runtime/session-v2.js');

function options() {
  return {
    sessionId: 'session:test', timestamp: '2026-07-21T00:00:00Z',
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Player' }, actorInstances: [],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: [], discoveredLocationIds: [], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: [], unresolvedEventIds: [] }, quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  };
}

test('Session v2 creation is isolated, schema-valid, and has one revision authority', () => {
  const input = options();
  const before = structuredClone(input);
  const session = runtime.createSessionV2(input);
  assert.equal(runtime.validateSessionV2(session).ok, true);
  assert.equal(runtime.isSessionV2(session), true);
  assert.equal(session.revision, 0);
  assert.equal(Object.hasOwn(session.transactions, 'revision'), false);
  assert.deepEqual(input, before);
  session.player.name = 'Changed';
  assert.equal(input.player.name, 'Player');
  assert.deepEqual(runtime.cloneSessionV2(session), session);
});

test('Session v2 normalization is idempotent and preserves blocking corruption for validation', () => {
  const session = runtime.createSessionV2(options());
  assert.deepEqual(runtime.normalizeSessionV2(runtime.normalizeSessionV2(session)), runtime.normalizeSessionV2(session));
  const corrupt = structuredClone(session);
  corrupt.revision = 'broken';
  const normalized = runtime.normalizeSessionV2(corrupt);
  assert.equal(normalized.revision, 'broken');
  assert.equal(runtime.validateSessionV2(normalized).ok, false);
});
