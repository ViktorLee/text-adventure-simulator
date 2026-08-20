const test = require('node:test');
const assert = require('node:assert/strict');
const sessionRuntime = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');
const reducer = require('../src/runtime/state-reducer.js');

const timestamp = '2026-08-21T02:00:00Z';

function createSession() {
  return sessionRuntime.createSessionV2({
    sessionId: 'session:compound', timestamp,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player', name: 'Player', resources: [],
      inventory: [
        { stackId: 'stack:blade', itemTemplateId: 'item:blade', name: 'Blade', quantity: 1 },
        { stackId: 'stack:ring', itemTemplateId: 'item:ring', name: 'Ring', quantity: 1 }
      ], equipment: []
    },
    actorInstances: [],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'], discoveredLocationIds: ['location:a'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

const automatic = (action, stackId) => ({
  status: 'automatic', normalizedIntent: { action, execution: 'execute' }, targetRefs: [],
  itemRefs: [{ id: stackId, kind: 'item' }], abilityRefs: [], method: `${action} ${stackId}`,
  missingFacts: [], reason: 'The deterministic Equipment action is available.'
});

const allowed = method => ({
  status: 'allowed', normalizedIntent: { action: 'free-action', execution: 'execute' }, targetRefs: [],
  itemRefs: [], abilityRefs: [], method, missingFacts: [], reason: 'Narrative-only action.'
});

function begin(current, transactionId, attempts) {
  return gm.beginTurnV2(current, {
    action: 'Perform the ordered actions.', transactionId, now: timestamp,
    actionAssessmentRequired: true,
    actionAssessment: { attempts },
    actionAdjudicationAudit: { taskName: 'generateActionInfo', modelCallCount: 1 }
  }, sessionRuntime, {});
}

test('one input resolves two and three Player Attempts against cumulative candidate state', () => {
  const two = begin(createSession(), 'tx:compound:two', [automatic('equip', 'stack:blade'), automatic('equip', 'stack:ring')]);
  assert.equal(two.resolution.actionSet.attempts.length, 2);
  assert.deepEqual(two.resolution.actionSet.attempts.map(attempt => attempt.attemptId), ['tx:compound:two:attempt:1', 'tx:compound:two:attempt:2']);
  assert.deepEqual(two.resolution.approvedOps.map(op => op.stackId), ['stack:blade', 'stack:ring']);
  const committed = reducer.applyStateOps(createSession(), two.resolution.approvedOps, { transactionId: 'tx:compound:commit', timestamp, checks: two.resolution.checks });
  assert.equal(committed.ok, true);
  assert.deepEqual(committed.session.player.equipment.map(entry => entry.stackId), ['stack:blade', 'stack:ring']);

  const three = begin(createSession(), 'tx:compound:three', [automatic('equip', 'stack:blade'), automatic('equip', 'stack:ring'), allowed('Survey the result.')]);
  assert.equal(three.resolution.actionSet.attempts.length, 3);
  assert.deepEqual(three.resolution.actionSet.attempts.map(attempt => attempt.resolution.outcome), ['automatic-success', 'automatic-success', 'none']);
  assert.equal(three.actionAssessment.attempts.length, 3);
  assert.equal(three.actionAdjudicationAudit.attemptCount, 3);
  assert.equal(three.plan.narrativeBrief.fixedResolution.attempts.length, 3);
});

test('blocked Attempt stops later proposals while preserving earlier executable consequences', () => {
  const blocked = { ...allowed('The second action is blocked.'), status: 'blocked', reason: 'A required precondition is unavailable.' };
  const transaction = begin(createSession(), 'tx:compound:stop', [automatic('equip', 'stack:blade'), blocked, automatic('equip', 'stack:ring')]);
  assert.equal(transaction.resolution.actionSet.attempts.length, 1);
  assert.deepEqual(transaction.resolution.approvedOps.map(op => op.stackId), ['stack:blade']);
  assert.equal(transaction.resolution.diagnostics.some(entry => entry.code === 'attempt-blocked'), true);
});

test('sequence hard bound rejects zero or more than three proposals', () => {
  assert.throws(() => begin(createSession(), 'tx:compound:none', []), error => error.code === 'action-sequence-count-invalid');
  assert.throws(() => begin(createSession(), 'tx:compound:four', [allowed('1'), allowed('2'), allowed('3'), allowed('4')]), error => error.code === 'action-sequence-count-invalid');
});
