const test = require('node:test');
const assert = require('node:assert/strict');
const sessionV2 = require('../src/runtime/session-v2.js');
const reducer = require('../src/runtime/state-reducer.js');
const contextBuilder = require('../src/runtime/context-builder.js');

function createSession() {
  return sessionV2.createSessionV2({
    sessionId: 'session:long-run', timestamp: '2026-07-22T00:00:00Z',
    worldRef: { id: 'world:long-run', title: 'Long Run', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Player', resources: [{ id: 'focus', name: 'Focus', current: 50, min: 0, max: 100 }] },
    actorInstances: [],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'], discoveredLocationIds: ['location:a'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: [], unresolvedEventIds: [] }, quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

const envelope = (turn, kind, fields) => ({
  opId: `op:${turn}:${kind}`, kind, source: 'rule', reason: `Deterministic long-run turn ${turn}.`, evidenceRefs: [`block:${turn}`], ...fields
});

test('100 committed turns preserve state bounds, audit identity, memory retrieval, and JSON round-trip', () => {
  let session = createSession();
  let finalOps;
  for (let turn = 1; turn <= 100; turn += 1) {
    const ops = [
      envelope(turn, 'resource.adjust', { actorId: 'player', resourceId: 'focus', delta: turn % 2 ? 1 : -1 }),
      envelope(turn, 'time.advance', { amount: 1, unit: 'turn' })
    ];
    if (turn === 2) ops.push(envelope(turn, 'fact.assert', { fact: { id: 'fact:early-promise', text: 'The guide promised at turn 2 to wait at the north gate.', status: 'active', sourceRefs: ['block:2'], createdTurn: 2 } }));
    const timestamp = `2026-07-22T00:${String(Math.floor(turn / 60)).padStart(2, '0')}:${String(turn % 60).padStart(2, '0')}Z`;
    const result = reducer.applyStateOps(session, ops, { transactionId: `tx:turn:${turn}`, timestamp });
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    assert.equal(sessionV2.validateSessionV2(result.session).ok, true);
    session = result.session;
    finalOps = ops;
  }
  assert.equal(session.revision, 100);
  assert.equal(session.player.resources[0].current, 50);
  assert.equal(session.transactions.auditRecords.length, 100);
  assert.equal(new Set(session.transactions.appliedOpIds).size, session.transactions.appliedOpIds.length);
  assert.equal(session.canon.events.length, 100);
  const retry = reducer.applyStateOps(session, finalOps, { transactionId: 'tx:turn:100', timestamp: session.updatedAt });
  assert.equal(retry.duplicateTransaction, true);
  assert.deepEqual(retry.session, session);
  const restored = JSON.parse(JSON.stringify(session));
  assert.equal(sessionV2.validateSessionV2(restored).ok, true);
  const context = contextBuilder.buildNarrativeContext({ session: restored, action: 'Ask about the promise at the north gate.', maxTokens: 2000 });
  assert.equal(context.memory.facts.some(fact => fact.id === 'fact:early-promise'), true);
});
