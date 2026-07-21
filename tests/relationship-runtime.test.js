const test = require('node:test');
const assert = require('node:assert/strict');
const sessionV2 = require('../src/runtime/session-v2.js');
const reducer = require('../src/runtime/state-reducer.js');
const relationships = require('../src/runtime/relationship-runtime.js');
const selectors = require('../src/runtime/ui-selectors.js');

const timestamp = '2026-07-22T00:00:00Z';
const op = (opId, fields = {}) => ({
  opId, kind: 'relationship.adjust', source: 'rule', reason: 'A witnessed choice changed the relationship.',
  evidenceRefs: [`block:${opId}`], fromActorId: 'actor:guide', toActorId: 'player', dimension: 'trust', delta: 1,
  ...fields
});

function fixture() {
  return sessionV2.createSessionV2({
    sessionId: 'session:relationships', timestamp,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Player' },
    actorInstances: [{
      instanceId: 'actor:guide', templateId: 'npc:guide', name: 'Guide', presence: 'present', locationId: 'location:a', areaId: 'area:a',
      hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [],
      relationships: { 'player:trust': 4, 'player:affection': 7, 'player:unknown': 99 }, knowledge: [],
      data: { relationshipVisibility: ['player:trust', 'player:unknown'] }
    }],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'], discoveredLocationIds: ['location:a'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: ['actor:guide'], unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

test('explicit StateOps adjust bounded known dimensions and retain auditable sources', () => {
  const session = fixture();
  const applied = reducer.applyStateOps(session, [op('relationship:earned', { delta: 3 })], { transactionId: 'tx:relationship:earned', timestamp });
  assert.equal(applied.ok, true, JSON.stringify(applied.errors));
  assert.equal(applied.session.actorInstances[0].relationships['player:trust'], 7);
  const internal = relationships.projectInternal(applied.session).find(entry => entry.dimension === 'trust');
  assert.deepEqual(internal.sources, [{
    opId: 'relationship:earned', source: 'rule', reason: 'A witnessed choice changed the relationship.',
    evidenceRefs: ['block:relationship:earned'], transactionId: 'tx:relationship:earned', timestamp
  }]);
});

test('relationship retries are idempotent and conflicting reuse is rejected', () => {
  const change = op('relationship:once');
  const first = reducer.applyStateOps(fixture(), [change], { transactionId: 'tx:relationship:once', timestamp });
  const retry = reducer.applyStateOps(first.session, [change], { transactionId: 'tx:relationship:once', timestamp });
  assert.equal(retry.duplicateTransaction, true);
  assert.equal(retry.session.actorInstances[0].relationships['player:trust'], 5);
  const conflict = reducer.applyStateOps(first.session, [{ ...change, delta: 2 }], { transactionId: 'tx:relationship:other', timestamp });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.errors[0].code, 'op-id-conflict');
});

test('player projection exposes only explicitly visible supported dimensions', () => {
  const session = fixture();
  const internal = relationships.projectInternal(session);
  assert.equal(internal.length, 3);
  assert.deepEqual(relationships.projectForPlayer(session), [{ actorId: 'actor:guide', actorName: 'Guide', dimension: 'trust', labelKey: 'relationship.trust', value: 4 }]);
  assert.deepEqual(selectors.view(session).relationships, relationships.projectForPlayer(session));
  assert.ok(!JSON.stringify(selectors.view(session).relationships).includes('affection'));
  assert.ok(!JSON.stringify(selectors.view(session).relationships).includes('unknown'));
});

test('unknown dimensions, fractional deltas, missing evidence, and boundary overflow fail atomically', () => {
  const cases = [
    [op('bad:dimension', { dimension: 'loyalty' }), 'unsupported-relationship-dimension'],
    [op('bad:fraction', { delta: 0.5 }), 'non-integer-relationship-delta'],
    [op('bad:evidence', { evidenceRefs: [] }), 'missing-relationship-evidence'],
    [op('bad:range', { delta: 97 }), 'relationship-out-of-range']
  ];
  for (const [change, code] of cases) {
    const session = fixture();
    const result = reducer.applyStateOps(session, [change], { transactionId: `tx:${change.opId}`, timestamp });
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(error => error.code === code), JSON.stringify(result.errors));
    assert.deepEqual(result.session, session);
  }
});

test('quest and intimacy choices are record-only unless an authorized StateOp is supplied', () => {
  const session = fixture();
  const before = structuredClone(session.actorInstances[0].relationships);
  for (const kind of ['quest.accepted', 'quest.declined', 'intimacy.accepted', 'intimacy.declined', 'intimacy.stopped', 'intimacy.withdrawn']) {
    assert.equal(relationships.classifyEvent(kind), 'record-only');
  }
  assert.equal(relationships.classifyEvent('relationship.changed-by-rule'), 'explicit-adjustment-required');
  assert.deepEqual(session.actorInstances[0].relationships, before);
});

test('relationship ledger and visibility survive a Session v2 JSON round-trip', () => {
  const restored = JSON.parse(JSON.stringify(fixture()));
  assert.equal(sessionV2.validateSessionV2(restored).ok, true);
  assert.deepEqual(relationships.projectInternal(restored), relationships.projectInternal(fixture()));
  assert.deepEqual(relationships.projectForPlayer(restored), relationships.projectForPlayer(fixture()));
});
