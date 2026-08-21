const assert = require('node:assert/strict');
const test = require('node:test');

const atomic = require('../src/runtime/atomic-guard.js');
const lifecycle = require('../src/runtime/quest-lifecycle.js');
const sessionRuntime = require('../src/session-runtime.js');
const sessionV2 = require('../src/runtime/session-v2.js');
const selectors = require('../src/runtime/ui-selectors.js');
const contracts = require('../src/runtime/contract-runtime.js');
const sessionSchema = require('../schemas/runtime-v2/session-v2.schema.json');

const larionObjective = 'Complete one supervised Initiate case and earn authorization for the Rite of Bonding';

function createSession() {
  return sessionV2.createSessionV2({
    sessionId: 'session:quest-command', timestamp: '2026-08-18T00:00:00Z', revision: 2,
    worldRef: { id: 'world:test', title: 'Test World', version: '1', hash: 'sha256:test', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Player', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, traits: [], attributes: [], resources: [], statuses: [], skills: [], abilities: [], inventory: [] },
    actorInstances: [],
    locationState: { currentLocationId: 'location:start', currentAreaId: 'area:start', visitedAreaIds: ['area:start'], discoveredLocationIds: ['location:start'], sessionAreaOverlays: { 'area:start': { name: 'Start', locationName: 'Start', summary: 'A test area.', exits: [] } } },
    scene: { areaId: 'area:start', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [{
      id: 'quest:offer', templateId: 'quest-template:offer', title: 'Find the lantern', status: 'offered',
      steps: [{ id: 'step:lantern', title: 'Find the lantern', status: 'locked' }], rewardApplied: false
    }],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] },
    transactions: { lastTransactionId: null, appliedOpIds: [], auditRecords: [] },
    migration: { fromVersion: null, warnings: [], conflicts: [] }
  });
}

function command(kind) {
  return {
    transactionId: `tx:quest:${kind}`,
    commandId: `command:quest:${kind}`,
    questId: 'quest:offer',
    kind,
    timestamp: '2026-08-18T00:01:00Z'
  };
}

function storageFor(session, { fail = false } = {}) {
  let value = JSON.stringify(session);
  return {
    getItem() { return value; },
    setItem(_key, next) { if (fail) throw new Error('disk unavailable'); value = next; },
    removeItem() { value = null; },
    read() { return value; }
  };
}

function persist(session, storage) {
  return candidate => atomic.persistStrictCandidate({
    storage, key: 'session', candidate,
    serialize: value => JSON.stringify(sessionRuntime.snapshot(value))
  });
}

function commit(session, result, storage, overrides = {}) {
  if (!result?.ok) return result;
  try {
    atomic.persistApplyCandidate({
      candidate: result.session,
      persist: overrides.persist || persist(session, storage),
      apply: candidate => sessionRuntime.replaceSession(session, candidate),
      snapshot: () => sessionRuntime.snapshot(session),
      restore: previous => sessionRuntime.replaceSession(session, previous),
      isCurrent: () => true
    });
    return { ...result, persisted: true };
  } catch (error) {
    return {
      ok: false,
      session: sessionRuntime.snapshot(session),
      code: 'quest-persistence-failed',
      errors: [{ code: 'quest-persistence-failed', phase: error?.phase || 'persist', message: error?.message || String(error) }],
      settlements: []
    };
  }
}

test('accept and decline use the lifecycle result, atomically persist, and never create a narrative turn', () => {
  for (const kind of ['accept', 'decline']) {
    const session = createSession();
    const beforeRecords = session.narrative.records.length;
    const result = lifecycle.executeQuestCommand(session, command(kind));
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    const storage = storageFor(session);
    const committed = commit(session, result, storage);
    assert.equal(committed.ok, true);
    assert.equal(committed.persisted, true);
    assert.equal(session.quests[0].status, kind === 'accept' ? 'active' : 'declined');
    assert.equal(session.narrative.records.length, beforeRecords);
    assert.equal(JSON.parse(storage.read()).quests[0].status, session.quests[0].status);
  }
});

test('persistence failure rolls back memory and storage, while invalid acceptance stays offered', () => {
  const session = createSession();
  const storage = storageFor(session, { fail: true });
  const result = lifecycle.executeQuestCommand(session, command('accept'));
  const failed = commit(session, result, storage);
  assert.equal(failed.ok, false);
  assert.equal(failed.code, 'quest-persistence-failed');
  assert.equal(session.quests[0].status, 'offered');
  assert.equal(JSON.parse(storage.read()).quests[0].status, 'offered');

  session.quests[0].steps = [];
  let persistCalls = 0;
  const invalid = lifecycle.executeQuestCommand(session, { ...command('accept'), transactionId: 'tx:quest:invalid', commandId: 'command:quest:invalid' });
  const rejected = commit(session, invalid, storageFor(session), { persist: () => { persistCalls += 1; throw new Error('must not persist'); } });
  assert.equal(rejected.ok, false);
    assert.equal(invalid.code, 'quest-no-actionable-objective');
    assert.equal(invalid.errors[0].message, 'Quest quest:offer has no actionable objective.');
  assert.equal(session.quests[0].status, 'offered');
  assert.equal(persistCalls, 0);
});

test('declined quests remain terminal and cannot be accepted later', () => {
  const session = createSession();
  const declined = lifecycle.executeQuestCommand(session, command('decline'));
  assert.equal(commit(session, declined, storageFor(session)).ok, true);
  assert.equal(session.quests[0].status, 'declined');
  const reopened = lifecycle.executeQuestCommand(session, { ...command('accept'), transactionId: 'tx:quest:reopen', commandId: 'command:quest:reopen' });
  assert.equal(reopened.ok, false);
  assert.equal(reopened.code, 'quest-not-offered');
  assert.equal(session.quests[0].status, 'declined');
});

test('accepted quest survives save and restore with its first objective active', () => {
  const session = createSession();
  const storage = storageFor(session);
  const result = lifecycle.executeQuestCommand(session, command('accept'));
  assert.equal(commit(session, result, storage).ok, true);
  const restored = sessionRuntime.normalizeSession(JSON.parse(storage.read()));
  assert.equal(restored.quests[0].status, 'active');
  assert.equal(restored.quests[0].currentStepId, 'step:lantern');
});

test('Larion zero-step Quest accepts with a canonical Quest-level objective and survives save/reload', () => {
  const session = createSession();
  Object.assign(session.quests[0], {
    templateId: 'quest-template:Complete Your Initiate Trial',
    title: 'Complete Your Initiate Trial',
    mainObjective: larionObjective,
    steps: []
  });
  delete session.quests[0].currentStepId;

  const result = lifecycle.executeQuestCommand(session, command('accept'));
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.projection.currentObjective, larionObjective);
  assert.equal(result.projection.details.steps.length, 0);

  const storage = storageFor(session);
  const committed = commit(session, result, storage);
  assert.equal(committed.ok, true);
  assert.equal(session.quests[0].status, 'active');
  assert.equal(Object.hasOwn(session.quests[0], 'currentStepId'), false);
  assert.deepEqual(session.quests[0].steps, []);
  assert.equal(session.quests[0].mainObjective, larionObjective);
  assert.equal(selectors.currentQuestStep(session.quests[0]), larionObjective);

  const restored = sessionRuntime.normalizeSession(JSON.parse(storage.read()));
  assert.equal(restored.quests[0].mainObjective, larionObjective);
  assert.deepEqual(restored.quests[0].steps, []);
  assert.equal(Object.hasOwn(restored.quests[0], 'currentStepId'), false);
  const validation = contracts.validateSchema(sessionSchema, restored);
  assert.equal(validation.ok, true, JSON.stringify(validation.errors));
});

test('multiple offers remain authoritative Session order without a local pending queue', () => {
  const session = createSession();
  session.quests.push({
    id: 'quest:second', templateId: 'quest-template:second', title: 'Find the bell', status: 'offered',
    steps: [{ id: 'step:bell', title: 'Find the bell', status: 'locked' }], rewardApplied: false
  });
  const first = selectors.offeredQuests(session);
  assert.deepEqual(first.map(quest => quest.id), ['quest:offer', 'quest:second']);
  const result = lifecycle.executeQuestCommand(session, command('accept'));
  assert.equal(commit(session, result, storageFor(session)).ok, true);
  assert.deepEqual(selectors.offeredQuests(session).map(quest => quest.id), ['quest:second']);
});
