const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const runtime = require('../src/runtime/turn-controller.js');
const contracts = require('../src/runtime/contract-runtime.js');
const commitSchema = require('../schemas/runtime-v2/turn-commit-result.schema.json');
const assertStableResult = result => assert.equal(contracts.validateSchema(commitSchema, result).ok, true, JSON.stringify(result));

function harness(overrides = {}) {
  let memory = { revision: 0, value: 0 };
  let disk = structuredClone(memory);
  const calls = [];
  const adapters = {
    sessionId: 'session:one', transactionId: 'tx:one', kind: 'turn', baseRevision: 0,
    isCurrent: () => true,
    plan: () => { calls.push('plan'); return { transactionId: 'tx:one', approvedOps: [{ opId: 'op:one' }] }; },
    narrate: resolution => { calls.push('narrate'); return { resolution, text: 'Valid narrative.' }; },
    validate: (resolution, draft) => { calls.push('validate'); return { resolution, draft, nextSession: { revision: 1, value: 1 } }; },
    preflight: () => { calls.push('preflight'); },
    present: () => { calls.push('present'); return () => calls.push('rollback-present'); },
    persist: candidate => { calls.push('persist'); const previous = disk; disk = structuredClone(candidate); return () => { disk = previous; }; },
    apply: candidate => { calls.push('apply'); memory = structuredClone(candidate); },
    snapshot: () => structuredClone(memory), restore: value => { memory = structuredClone(value); },
    finalize: () => calls.push('finalize'),
    ...overrides
  };
  return { adapters, calls, memory: () => memory, disk: () => disk };
}

test('A09 double submit creates one transaction and one narrative request', async () => {
  const controller = runtime.createTurnController({ idFactory: () => 'tx:generated' });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let narrativeCalls = 0;
  const setup = harness({ narrate: async () => { narrativeCalls += 1; await gate; return { text: 'One.' }; } });
  const first = controller.execute(setup.adapters);
  const second = await controller.execute(setup.adapters);
  assert.deepEqual(second, { accepted: false, status: 'busy', transactionId: 'tx:one' });
  release();
  const committed = await first;
  assert.equal(committed.status, 'committed');
  assertStableResult(committed);
  assert.equal(narrativeCalls, 1);
  assert.equal(setup.memory().revision, 1);
});

test('completed transaction identity is idempotent inside the controller', async () => {
  const controller = runtime.createTurnController();
  let planCalls = 0;
  const setup = harness({ plan: () => { planCalls += 1; return { transactionId: 'tx:one' }; } });
  const first = await controller.execute(setup.adapters);
  const retry = await controller.execute(setup.adapters);
  assert.deepEqual(retry, first);
  assert.equal(planCalls, 1);
});

test('phase events follow real work and adjudicating is opt-in inside planning', async () => {
  const withoutAssessment = runtime.createTurnController();
  const ordinaryPhases = [];
  withoutAssessment.subscribe(event => ordinaryPhases.push(event.phase));
  assert.equal((await withoutAssessment.execute(harness().adapters)).status, 'committed');
  assert.deepEqual([...new Set(ordinaryPhases.filter(Boolean))], [
    'planning',
    'awaiting-narrative',
    'validating-narrative',
    'committing',
    'persisting',
    'presenting',
    'finalizing'
  ]);
  assert.equal(ordinaryPhases.includes('adjudicating'), false);

  const withAssessment = runtime.createTurnController();
  const checkedPhases = [];
  withAssessment.subscribe(event => checkedPhases.push(event.phase));
  const setup = harness({
    plan: async context => {
      context.setPhase('adjudicating');
      return { transactionId: 'tx:one', approvedOps: [] };
    }
  });
  assert.equal((await withAssessment.execute(setup.adapters)).status, 'committed');
  assert.equal(checkedPhases.includes('adjudicating'), true);
  assert.ok(checkedPhases.indexOf('planning') < checkedPhases.indexOf('adjudicating'));
  assert.ok(checkedPhases.indexOf('adjudicating') < checkedPhases.indexOf('awaiting-narrative'));
});

test('consequential ActionAssessment failure rejects during planning before Narrator or persistence', async () => {
  const controller = runtime.createTurnController();
  const setup = harness({
    plan: () => {
      const error = new Error('ActionAssessment unavailable.');
      error.code = 'action-assessment-unavailable';
      error.recoverable = true;
      throw error;
    }
  });
  const result = await controller.execute(setup.adapters);
  assert.equal(result.status, 'rejected');
  assert.equal(result.error.phase, 'plan');
  assert.equal(setup.calls.includes('narrate'), false);
  assert.equal(setup.calls.includes('validate'), false);
  assert.equal(setup.calls.includes('present'), false);
  assert.equal(setup.calls.includes('persist'), false);
  assert.equal(setup.memory().revision, 0);
  assert.equal(setup.disk().revision, 0);
  assert.equal(controller.getState('session:one').status, 'idle');
});

test('a pending story review retries the same draft without another generation', async () => {
  const controller = runtime.createTurnController();
  let generations = 0, reviews = 0;
  const setup = harness({
    narrate: () => ({ id: ++generations }),
    validate: (resolution, draft) => {
      assert.equal(draft.id, 1);
      if (++reviews === 1) throw Object.assign(new Error('review timeout'), { retryStoryReview: true });
      return { resolution, draft, nextSession: { revision: 1, value: 1 } };
    }
  });
  await controller.execute(setup.adapters);
  assert.equal(setup.memory().revision, 0);
  assert.equal((await controller.retryNarrative('session:one')).status, 'committed');
  assert.deepEqual([generations, reviews], [1, 2]);
});

test('A07 invalid narrative retains the same resolution for a clean retry', async () => {
  const controller = runtime.createTurnController();
  let valid = false;
  let planCalls = 0;
  const setup = harness({
    plan: () => { planCalls += 1; return { transactionId: 'tx:one', seed: 'fixed', approvedOps: [] }; },
    validate: (resolution, draft) => {
      if (!valid) throw new Error('Actor cannot speak.');
      return { resolution, draft, nextSession: { revision: 1, value: 1 } };
    }
  });
  const rejected = await controller.execute(setup.adapters);
  assert.equal(rejected.error.phase, 'validate');
  assertStableResult(rejected);
  assert.equal(controller.getState('session:one').status, 'awaiting-narrative-retry');
  assert.equal(setup.memory().revision, 0);
  valid = true;
  const committed = await controller.retryNarrative('session:one');
  assert.equal(committed.status, 'committed');
  assert.equal(planCalls, 1);
  assert.equal(controller.getAudit().at(-1).narrativeAttempts, 2);
});

test('Narrator retry reuses the transaction ActionAssessment without a second adjudication', async () => {
  const controller = runtime.createTurnController();
  let adjudicatorCalls = 0;
  let narrativeCalls = 0;
  const narratedChecks = [];
  const actionAssessment = {
    status: 'allowed',
    consequenceFamily: 'narrative-only',
    normalizedIntent: { action: 'observe' },
    targetRefs: [],
    requiredFacts: [],
    satisfiedFacts: [],
    missingFacts: [],
    authoritativeEvidence: [],
    allowedOutcomeScope: ['observation'],
    forbiddenOutcomeClaims: ['state change'],
    reason: 'Observation only.'
  };
  const setup = harness({
    plan: async () => {
      adjudicatorCalls += 1;
      return {
        transactionId: 'tx:one',
        actionAssessment,
        approvedOps: [],
        checks: [{ id: 'check:one', seed: 'tx:one', roll: 14, total: 16 }]
      };
    },
    narrate: resolution => {
      narrativeCalls += 1;
      narratedChecks.push(resolution.checks);
      if (narrativeCalls === 1) throw new Error('temporary narrator failure');
      return { resolution, text: 'Recovered.' };
    }
  });
  const first = await controller.execute(setup.adapters);
  assert.equal(first.error.phase, 'narrate');
  assert.equal(controller.getRecovery('session:one').resolution.actionAssessment.status, 'allowed');
  const committed = await controller.retryNarrative('session:one');
  assert.equal(committed.status, 'committed');
  assert.equal(adjudicatorCalls, 1);
  assert.equal(narrativeCalls, 2);
  assert.deepEqual(narratedChecks, [
    [{ id: 'check:one', seed: 'tx:one', roll: 14, total: 16 }],
    [{ id: 'check:one', seed: 'tx:one', roll: 14, total: 16 }]
  ]);
});

test('V2 narrative recovery survives a real JSON round-trip and rehydrates actor bindings', async () => {
  const fixedChecks = [{ id: 'check:v2:one', seed: 'tx:v2:one', roll: 18, total: 25, outcome: 'success' }];
  const fixedAssessment = { status: 'check-required', consequenceFamily: 'attack', normalizedIntent: { action: 'attack' } };
  const playerAgencyAuthority = { contractVersion: 1, attempts: [{ attemptId: 'tx:v2:one:attempt:1', actorRef: 'actor@1', classes: ['attack'] }] };
  const transaction = {
    id: 'tx:v2:one',
    base: { revision: 4, turn: 8, updatedAt: '2026-09-07T08:00:00.000Z' },
    plan: { id: 'tx:v2:one', turn: 8, intent: { action: 'attack' }, narrativeBrief: { narratorActors: [{ id: 'actor@1' }], playerAgencyAuthority } },
    resolution: { checks: fixedChecks, approvedOps: [], assessment: fixedAssessment },
    narrativeTransaction: { plan: { narrativeBrief: { narratorActors: [{ id: 'actor@1' }] } } },
    narratorActorBindings: {
      actorIdsByRef: new Map([['actor@1', 'actor:guide']]),
      blockedRefs: new Set(['actor@2']),
      authorityBlockedCodes: []
    },
    stateTriggers: [], planningTriggerOps: [], projectedTriggerStoryInstructionIds: []
  };
  const first = runtime.createTurnController();
  let planCalls = 0;
  let narratorCalls = 0;
  let validationCalls = 0;
  const narratedChecks = [];
  const makeAdapters = ({ failNarrative = false } = {}) => ({
    sessionId: 'session:v2', transactionId: transaction.id, pipelineVersion: 'v2', baseRevision: 4,
    isCurrent: () => true,
    plan: () => { planCalls += 1; return transaction; },
    narrate: recoveredTransaction => {
      narratorCalls += 1;
      assert.deepEqual(recoveredTransaction.plan.narrativeBrief.playerAgencyAuthority, playerAgencyAuthority);
      assert.equal(recoveredTransaction.narratorActorBindings.actorIdsByRef instanceof Map, true);
      assert.equal(recoveredTransaction.narratorActorBindings.blockedRefs instanceof Set, true);
      narratedChecks.push(recoveredTransaction.resolution.checks);
      if (failNarrative) throw new Error('Narrator unavailable.');
      return { text: 'Recovered V2 narrative.' };
    },
    validate: recoveredTransaction => {
      validationCalls += 1;
      assert.equal(recoveredTransaction.narratorActorBindings.actorIdsByRef instanceof Map, true);
      return { transactionId: transaction.id, base: transaction.base, resolution: recoveredTransaction.resolution, nextSession: { revision: 5, updatedAt: '2026-09-07T08:01:00.000Z' } };
    },
    preflight: () => {},
    present: () => () => {},
    persist: () => () => {},
    apply: () => {},
    snapshot: () => ({ revision: 4 }),
    restore: () => {}
  });

  const failed = await first.execute(makeAdapters({ failNarrative: true }));
  assert.equal(failed.error.phase, 'narrate');
  assert.equal(planCalls, 1);
  const snapshot = first.getRecovery('session:v2');
  assert.equal(snapshot.pipelineVersion, 'v2');
  assert.deepEqual(snapshot.resolution.narratorActorBindings.actorIdsByRef, [{ ref: 'actor@1', actorInstanceId: 'actor:guide' }]);
  assert.deepEqual(snapshot.resolution.narratorActorBindings.blockedRefs, ['actor@2']);

  const recovered = JSON.parse(JSON.stringify(snapshot));
  const second = runtime.createTurnController();
  assert.equal(second.restoreRecovery(recovered, makeAdapters()), true);
  const committed = await second.retryNarrative('session:v2');
  assert.equal(committed.status, 'committed');
  assert.equal(planCalls, 1);
  assert.equal(narratorCalls, 2);
  assert.equal(validationCalls, 1);
  assert.deepEqual(narratedChecks[0], fixedChecks);
  assert.deepEqual(narratedChecks[1], fixedChecks);
});

function recoveryContractSnapshot({ sessionId = 'session:recovery-contract', pipelineVersion = 'v2', status = 'awaiting-narrative-retry' } = {}) {
  return {
    contractVersion: 1,
    recoveryContractVersion: 2,
    pipelineVersion,
    sessionId,
    transactionId: 'tx:recovery-contract',
    status,
    phase: 'awaiting-narrative',
    baseRevision: 0,
    narrativeAttempts: 1,
    resolution: {
      id: 'tx:recovery-contract',
      narratorActorBindings: {
        actorIdsByRef: [{ ref: 'actor@1', actorInstanceId: 'actor:guide' }],
        blockedRefs: []
      }
    },
    draft: null,
    staged: null
  };
}

function recoveryContractAdapters(snapshot, pipelineVersion = snapshot.pipelineVersion) {
  return {
    sessionId: snapshot.sessionId,
    pipelineVersion,
    isCurrent: () => true
  };
}

test('recovery envelope validates current and legacy compatibility formats without defaulting unknown status', () => {
  const currentV2 = recoveryContractSnapshot({ sessionId: 'session:contract:v2' });
  assert.equal(runtime.createTurnController().restoreRecovery(currentV2, recoveryContractAdapters(currentV2)), true);

  const currentLegacy = recoveryContractSnapshot({ sessionId: 'session:contract:legacy', pipelineVersion: 'legacy' });
  delete currentLegacy.resolution.narratorActorBindings;
  assert.equal(runtime.createTurnController().restoreRecovery(currentLegacy, recoveryContractAdapters(currentLegacy)), true);

  const oldLegacy = recoveryContractSnapshot({ sessionId: 'session:contract:old-legacy' });
  delete oldLegacy.recoveryContractVersion;
  delete oldLegacy.pipelineVersion;
  delete oldLegacy.resolution.narratorActorBindings;
  assert.equal(runtime.createTurnController().restoreRecovery(oldLegacy, recoveryContractAdapters(oldLegacy, 'legacy')), true);

  const oldV2 = recoveryContractSnapshot({ sessionId: 'session:contract:old-v2' });
  delete oldV2.recoveryContractVersion;
  delete oldV2.pipelineVersion;
  assert.throws(
    () => runtime.createTurnController().restoreRecovery(oldV2, recoveryContractAdapters(oldV2, 'v2')),
    error => error.code === 'recovery-envelope-version-unsupported'
  );

  const cases = [
    ['contract-version', { contractVersion: 999 }, 'recovery-contract-version-unsupported'],
    ['envelope-version', { recoveryContractVersion: 999 }, 'recovery-envelope-version-unsupported'],
    ['pipeline', { pipelineVersion: 'future' }, 'recovery-pipeline-unsupported'],
    ['status', { status: 'future-status' }, 'recovery-status-unsupported'],
    ['actor-bindings', { resolution: { id: 'tx:recovery-contract' } }, 'recovery-v2-actor-bindings-missing']
  ];
  for (const [name, override, code] of cases) {
    const snapshot = recoveryContractSnapshot({ sessionId: `session:contract:${name}` });
    Object.assign(snapshot, override);
    assert.throws(
      () => runtime.createTurnController().restoreRecovery(snapshot, recoveryContractAdapters(snapshot)),
      error => error.code === code
    );
    assert.equal(runtime.createTurnController().getState(snapshot.sessionId).status, 'idle');
  }
});

test('V2 presentation recovery round-trips staged bindings without rerunning Narrator or staging', async () => {
  const checks = [{ id: 'check:v2:presentation', seed: 'tx:v2:presentation', roll: 12, total: 16, outcome: 'success' }];
  const transaction = {
    id: 'tx:v2:presentation',
    base: { revision: 4, turn: 8, updatedAt: '2026-09-07T08:00:00.000Z' },
    plan: { id: 'tx:v2:presentation', turn: 8, intent: { action: 'inspect' } },
    resolution: { checks, approvedOps: [], assessment: { status: 'check-required' } },
    narrativeTransaction: { plan: { narrativeBrief: {} } },
    narratorActorBindings: { actorIdsByRef: new Map([['actor@1', 'actor:guide']]), blockedRefs: new Set(), authorityBlockedCodes: [] }
  };
  const candidate = {
    revision: 5,
    updatedAt: '2026-09-07T08:01:00.000Z',
    turn: 8,
    stateOps: [{ kind: 'combat.damage', amount: 2, targetId: 'actor:guide' }]
  };
  let narrativeCalls = 0;
  let stageCalls = 0;
  let presentCalls = 0;
  let persistCalls = 0;
  let applyCalls = 0;
  let firstPresentation = true;
  const presentationOrder = [];
  const makeAdapters = ({ restored = false } = {}) => ({
    sessionId: 'session:v2:presentation', transactionId: transaction.id, pipelineVersion: 'v2', baseRevision: transaction.base.revision,
    isCurrent: () => true,
    plan: () => transaction,
    narrate: () => {
      narrativeCalls += 1;
      if (restored) throw new Error('Presentation retry must not narrate.');
      return { text: 'A stable narrative.' };
    },
    validate: resolution => {
      stageCalls += 1;
      if (restored) throw new Error('Presentation retry must not stage.');
      return {
        transactionId: transaction.id, base: transaction.base, plan: transaction.plan, resolution,
        draft: { blocks: [{ id: 'block:presentation', type: 'narration', text: 'A stable narrative.' }] },
        renderedText: 'A stable narrative.', checkResults: checks, nextSession: candidate
      };
    },
    preflight: staged => {
      assert.equal(staged.resolution.narratorActorBindings.actorIdsByRef instanceof Map, true);
      assert.equal(staged.resolution.narratorActorBindings.blockedRefs instanceof Set, true);
    },
    present: () => {
      presentCalls += 1;
      if (firstPresentation) {
        firstPresentation = false;
        throw new Error('renderer failed once');
      }
      presentationOrder.push('check');
      presentationOrder.push('narrative');
      return () => {};
    },
    persist: () => { persistCalls += 1; return () => {}; },
    apply: () => { applyCalls += 1; },
    snapshot: () => ({ revision: 4 }),
    restore: () => {},
    finalize: () => {}
  });

  const first = runtime.createTurnController();
  const failed = await first.execute(makeAdapters());
  assert.equal(failed.status, 'committed');
  assertStableResult(failed);
  assert.equal(first.getState('session:v2:presentation').error.phase, 'presenting');
  assert.equal(first.getState('session:v2:presentation').status, 'awaiting-presentation-retry');
  assert.equal(narrativeCalls, 1);
  assert.equal(stageCalls, 1);
  const snapshot = JSON.parse(JSON.stringify(first.getRecovery('session:v2:presentation')));
  assert.equal(snapshot.committed, true);
  assert.equal(persistCalls, 1);
  assert.equal(applyCalls, 1);
  assert.deepEqual(snapshot.staged.resolution.narratorActorBindings.actorIdsByRef, [{ ref: 'actor@1', actorInstanceId: 'actor:guide' }]);

  const second = runtime.createTurnController();
  assert.equal(second.restoreRecovery(snapshot, makeAdapters({ restored: true })), true);
  const committed = await second.retryPresentation('session:v2:presentation');
  assert.equal(committed.status, 'committed');
  assert.equal(narrativeCalls, 1);
  assert.equal(stageCalls, 1);
  assert.equal(presentCalls, 2);
  assert.deepEqual(presentationOrder, ['check', 'narrative']);
  assert.equal(persistCalls, 1);
  assert.equal(applyCalls, 1);
});

test('V2 save recovery round-trips one staged candidate and presents only after saving', async () => {
  const transaction = {
    id: 'tx:v2:save',
    base: { revision: 9, turn: 3, updatedAt: '2026-09-07T09:00:00.000Z' },
    plan: { id: 'tx:v2:save', turn: 3, intent: { action: 'use-item' } },
    resolution: { checks: [{ id: 'check:v2:save', seed: 'tx:v2:save', roll: 9, total: 11, outcome: 'success' }], approvedOps: [{ opId: 'damage:one', kind: 'combat.damage', amount: 2 }], assessment: { status: 'check-required' } },
    narrativeTransaction: { plan: { narrativeBrief: {} } },
    narratorActorBindings: { actorIdsByRef: new Map([['actor@1', 'actor:guide']]), blockedRefs: new Set(['actor@2']), authorityBlockedCodes: [] }
  };
  const candidate = {
    revision: 10,
    updatedAt: '2026-09-07T09:01:00.000Z',
    turn: 3,
    effects: { damage: 2, consumedItem: 'item:bandage', spawnedActors: 0 },
    narrative: { records: [{ id: 'record:tx:v2:save', checkResults: transaction.resolution.checks }] }
  };
  let narrativeCalls = 0;
  let stageCalls = 0;
  let presentCalls = 0;
  let persistCalls = 0;
  let applyCalls = 0;
  let failSave = true;
  const makeAdapters = ({ restored = false } = {}) => ({
    sessionId: 'session:v2:save', transactionId: transaction.id, pipelineVersion: 'v2', baseRevision: transaction.base.revision,
    isCurrent: () => true,
    plan: () => transaction,
    narrate: () => { narrativeCalls += 1; if (restored) throw new Error('Save retry must not narrate.'); return { text: 'Saved narrative.' }; },
    validate: resolution => {
      stageCalls += 1;
      if (restored) throw new Error('Save retry must not stage.');
      return { transactionId: transaction.id, base: transaction.base, plan: transaction.plan, resolution, draft: { blocks: [] }, renderedText: 'Saved narrative.', checkResults: transaction.resolution.checks, nextSession: candidate };
    },
    preflight: staged => { assert.deepEqual(staged.nextSession, candidate); },
    present: () => { presentCalls += 1; return () => {}; },
    persist: () => {
      persistCalls += 1;
      if (failSave) throw new Error('disk full');
      return () => {};
    },
    apply: () => { applyCalls += 1; },
    snapshot: () => ({ revision: 9 }),
    restore: () => {},
    finalize: () => {}
  });

  const first = runtime.createTurnController();
  const failed = await first.execute(makeAdapters());
  assert.equal(failed.status, 'recoverable-save-error');
  assert.equal(narrativeCalls, 1);
  assert.equal(stageCalls, 1);
  assert.equal(presentCalls, 0);
  const snapshot = JSON.parse(JSON.stringify(first.getRecovery('session:v2:save')));
  assert.equal(snapshot.committed, false);
  failSave = false;

  const second = runtime.createTurnController();
  assert.equal(second.restoreRecovery(snapshot, makeAdapters({ restored: true })), true);
  const committed = await second.retrySave('session:v2:save');
  assert.equal(committed.status, 'committed');
  assert.equal(narrativeCalls, 1);
  assert.equal(stageCalls, 1);
  assert.equal(presentCalls, 1);
  assert.equal(persistCalls, 2);
  assert.equal(applyCalls, 1);
  assert.deepEqual(snapshot.staged.nextSession.effects, { damage: 2, consumedItem: 'item:bandage', spawnedActors: 0 });
});

test('stale V2 recovery fails closed before persistence or apply', async () => {
  const transaction = {
    id: 'tx:v2:stale',
    base: { revision: 2, turn: 1, updatedAt: '2026-09-07T10:00:00.000Z' },
    plan: { id: 'tx:v2:stale', turn: 1, intent: { action: 'inspect' } },
    resolution: { checks: [], approvedOps: [] },
    narratorActorBindings: { actorIdsByRef: new Map([['actor@1', 'actor:guide']]), blockedRefs: new Set(), authorityBlockedCodes: [] }
  };
  const staged = {
    transactionId: transaction.id, base: transaction.base, plan: transaction.plan, resolution: transaction.resolution,
    nextSession: { revision: 3, updatedAt: '2026-09-07T10:01:00.000Z', state: 'stale-candidate' }
  };
  let persistCalls = 0;
  let applyCalls = 0;
  const adapters = {
    sessionId: 'session:v2:stale', transactionId: transaction.id, pipelineVersion: 'v2', baseRevision: 2,
    preflight: () => { throw new Error('The Session v2 state changed while this turn was being generated.'); },
    persist: () => { persistCalls += 1; },
    apply: () => { applyCalls += 1; },
    snapshot: () => ({ revision: 3 }), restore: () => {}, isCurrent: () => true
  };
  const controller = runtime.createTurnController();
  const snapshot = {
    contractVersion: 1, recoveryContractVersion: 2, sessionId: adapters.sessionId, transactionId: transaction.id,
    pipelineVersion: 'v2', status: 'recoverable-save-error', phase: 'persisting', baseRevision: 2, narrativeAttempts: 1,
    resolution: {
      ...transaction,
      narratorActorBindings: { actorIdsByRef: [{ ref: 'actor@1', actorInstanceId: 'actor:guide' }], blockedRefs: [] }
    },
    draft: { text: 'stale' },
    staged: {
      ...staged,
      resolution: {
        ...transaction.resolution,
        narratorActorBindings: { actorIdsByRef: [{ ref: 'actor@1', actorInstanceId: 'actor:guide' }], blockedRefs: [] }
      }
    }
  };
  assert.equal(controller.restoreRecovery(JSON.parse(JSON.stringify(snapshot)), adapters), true);
  const result = await controller.retrySave(adapters.sessionId);
  assert.equal(result.status, 'conflict');
  assert.equal(persistCalls, 0);
  assert.equal(applyCalls, 0);
});

test('A08 save failure retains an unpresented candidate and retry commits once', async () => {
  const controller = runtime.createTurnController();
  let failSave = true;
  let applyCalls = 0;
  const setup = harness();
  setup.adapters.persist = () => {
    setup.calls.push('persist');
    if (failSave) throw new Error('disk full');
    return () => {};
  };
  setup.adapters.apply = () => { applyCalls += 1; setup.calls.push('apply'); };
  const failed = await controller.execute(setup.adapters);
  assert.equal(failed.status, 'recoverable-save-error');
  assertStableResult(failed);
  assert.equal(controller.getState('session:one').presented, false);
  assert.equal(setup.calls.includes('present'), false);
  assert.equal(controller.getRecovery('session:one').staged.nextSession.revision, 1);
  assert.equal(applyCalls, 0);
  failSave = false;
  const committed = await controller.retrySave('session:one');
  assert.equal(committed.status, 'committed');
  assert.equal(applyCalls, 1);
  assert.equal(setup.calls.filter(call => call === 'present').length, 1);
});

test('recoverable save snapshots survive controller recreation without rerunning narrative', async () => {
  const first = runtime.createTurnController();
  const failedSetup = harness({ persist: () => { throw new Error('offline'); } });
  assert.equal((await first.execute(failedSetup.adapters)).status, 'recoverable-save-error');
  const snapshot = JSON.parse(JSON.stringify(first.getRecovery('session:one')));
  const restoredSetup = harness();
  let narrativeCalls = 0;
  restoredSetup.adapters.narrate = () => { narrativeCalls += 1; throw new Error('must not rerun'); };
  const restored = runtime.createTurnController();
  assert.equal(restored.restoreRecovery(snapshot, restoredSetup.adapters), true);
  assert.equal((await restored.retrySave('session:one')).status, 'committed');
  assert.equal(narrativeCalls, 0);
  assert.equal(restoredSetup.memory().revision, 1);
});

test('stale commit rejects before presentation without changing memory or disk', async () => {
  const setup = harness({ preflight: () => { throw new Error('stale revision'); } });
  const controller = runtime.createTurnController();
  const result = await controller.execute(setup.adapters);
  assert.equal(result.status, 'conflict');
  assert.equal(setup.calls.includes('present'), false);
  assert.deepEqual(setup.memory(), { revision: 0, value: 0 });
  assert.deepEqual(setup.disk(), { revision: 0, value: 0 });
});

test('abort and session switch cancel ownership and preserve an audit trail', async () => {
  const controller = runtime.createTurnController();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const setup = harness({ narrate: async (_resolution, context) => { await gate; if (context.signal.aborted) throw new Error('aborted'); return { text: 'late' }; } });
  const pending = controller.execute(setup.adapters);
  await Promise.resolve();
  controller.switchSession('session:two');
  assert.equal(controller.getState('session:one').status, 'idle');
  assert.equal(controller.getAudit().at(-1).status, 'aborted');
  release();
  const rejected = await pending;
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.error.code, 'turn-aborted');
  assertStableResult(rejected);
});

test('presentation failure is retryable and events expose the state machine', async () => {
  const controller = runtime.createTurnController();
  const events = [];
  controller.subscribe(event => events.push(event.phase));
  let fail = true;
  const setup = harness({ present: () => { if (fail) throw new Error('renderer failed'); return () => {}; } });
  const rejected = await controller.execute(setup.adapters);
  assert.equal(rejected.status, 'committed');
  assertStableResult(rejected);
  assert.equal(controller.getState('session:one').error.phase, 'presenting');
  assert.equal(setup.memory().revision, 1);
  assert.equal(setup.disk().revision, 1);
  assert.equal(controller.getState('session:one').status, 'awaiting-presentation-retry');
  fail = false;
  assert.equal((await controller.retryPresentation('session:one')).status, 'committed');
  assert.ok(events.includes('planning'));
  assert.equal(events.includes('clarifying'), false);
  assert.ok(events.includes('awaiting-narrative'));
  assert.ok(events.includes('validating-narrative'));
  assert.ok(events.includes('persisting'));
  assert.ok(events.includes('finalizing'));
});

test('browser runtime exposes the Turn Controller after Atomic Guard', () => {
  const context = { AbortController, structuredClone, console };
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/runtime/atomic-guard.js'), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/runtime/turn-controller.js'), 'utf8'), context);
  assert.equal(typeof context.TextAdventureTurnController.createTurnController, 'function');
});

test('clarification exits before narration, persistence, and mutation', async () => {
  const controller = runtime.createTurnController();
  const setup = harness({
    plan: () => {
      setup.calls.push('plan');
      return {
        transactionId: 'tx:one',
        semantics: { execution: 'needs-clarification', handling: 'narrative-only', outcome: 'unresolved' },
        approvedOps: []
      };
    },
    completeWithoutCommit: resolution => {
      setup.calls.push('clarify');
      assert.equal(resolution.semantics.execution, 'needs-clarification');
      return { clarification: { prompt: 'Which target?' } };
    }
  });
  const beforeMemory = structuredClone(setup.memory());
  const beforeDisk = structuredClone(setup.disk());
  const beforeAuditCount = controller.getAudit().length;
  const result = await controller.execute(setup.adapters);
  assert.equal(result.status, 'clarification');
  assert.equal(result.persistence.status, 'not-attempted');
  assert.equal(result.clarification.prompt, 'Which target?');
  assertStableResult(result);
  assert.deepEqual(setup.memory(), beforeMemory);
  assert.deepEqual(setup.disk(), beforeDisk);
  assert.deepEqual(setup.calls, ['plan', 'clarify']);
  assert.equal(controller.getState('session:one').status, 'idle');
  assert.equal(controller.getRecovery('session:one'), null);
  assert.equal(controller.getAudit().length, beforeAuditCount);
});


test('commits once before playback finishes and keeps the session busy while reading', async () => {
  const controller = runtime.createTurnController();
  let release;
  let started;
  const presenting = new Promise(resolve => { started = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const setup = harness({ present: async () => { setup.calls.push('present'); started(); await gate; } });
  const pending = controller.execute(setup.adapters);
  await presenting;
  assert.equal(setup.memory().revision, 1);
  assert.equal(setup.disk().revision, 1);
  assert.equal(controller.getState('session:one').committed, true);
  assert.equal(controller.getState('session:one').phase, 'presenting');
  assert.equal(setup.calls.filter(call => call === 'preflight').length, 1);
  assert.equal(setup.calls.includes('finalize'), false);
  assert.equal((await controller.execute(setup.adapters)).status, 'busy');
  assert.ok(setup.calls.indexOf('apply') < setup.calls.indexOf('present'));
  release();
  assert.equal((await pending).status, 'committed');
  assert.equal(setup.calls.filter(call => call === 'finalize').length, 1);
});

test('ending committed playback preserves the result and finalizes exactly once', async () => {
  const controller = runtime.createTurnController();
  let started;
  const presenting = new Promise(resolve => { started = resolve; });
  const setup = harness({
    present: (_staged, context) => new Promise(resolve => {
      context.signal.addEventListener('abort', resolve, { once: true });
      started();
    })
  });
  const pending = controller.execute(setup.adapters);
  await presenting;
  assert.equal(controller.abort('session:one'), true);
  assert.equal((await pending).status, 'committed');
  assert.equal(setup.memory().revision, 1);
  assert.equal(setup.disk().revision, 1);
  assert.equal(setup.calls.filter(call => call === 'persist').length, 1);
  assert.equal(setup.calls.filter(call => call === 'finalize').length, 1);
  assert.equal(controller.getAudit().at(-1).status, 'committed');
  assert.equal((await controller.execute(setup.adapters)).status, 'committed');
  assert.equal(setup.calls.filter(call => call === 'finalize').length, 1);
});

test('finalize failure preserves an already saved committed result', async () => {
  const controller = runtime.createTurnController();
  const setup = harness({ finalize: () => { throw new Error('settlement renderer failed'); } });
  const result = await controller.execute(setup.adapters);
  assert.equal(result.status, 'committed');
  assertStableResult(result);
  assert.equal(setup.memory().revision, 1);
  assert.equal(setup.disk().revision, 1);
  assert.equal(controller.getState('session:one').status, 'idle');
});


test('committed recovery accepts its saved revision and rejects stale or old uncommitted envelopes', () => {
  const app = fs.readFileSync(require.resolve('../src/app.js'), 'utf8');
  const start = app.indexOf('  function recoveryCompatibility(');
  const end = app.indexOf('\n  function unusableRecoveryDiagnostic(', start);
  const compatibility = vm.runInNewContext('(' + app.slice(start, end).trim() + ')', {
    turnPipelineVersion: () => 'v2',
    uiSelectors: { revision: session => session.revision }
  });
  const saved = { revision: 5, updatedAt: 'saved' };
  const recovery = {
    pipelineVersion: 'v2', transactionId: 'tx:one', baseRevision: 4, committed: true,
    resolution: { id: 'tx:one', base: { revision: 4, updatedAt: 'before' } },
    staged: { transactionId: 'tx:one', nextSession: saved }
  };
  assert.equal(compatibility(saved, recovery).ok, true);
  assert.equal(compatibility({ revision: 6, updatedAt: 'later' }, recovery).reason, 'recovery-stale');
  assert.equal(compatibility({ ...saved, updatedAt: 'different' }, recovery).reason, 'recovery-stale');
  delete recovery.committed;
  assert.equal(compatibility(saved, recovery).reason, 'recovery-stale');
  assert.equal(compatibility({ revision: 4, updatedAt: 'before' }, recovery).ok, true);
});

test('ending restored committed playback appends only remaining beats and settles once', async () => {
  const app = fs.readFileSync(require.resolve('../src/app.js'), 'utf8');
  const start = app.indexOf('  function playPreparedNarrative(');
  const end = app.indexOf('\n  function appendPreparedSessionLoading(', start);
  const beats = [{ text: 'First' }, { text: 'Second' }, { text: 'Third' }];
  const shown = [beats[0]];
  let complete;
  let finishes = 0;
  const play = vm.runInNewContext('(' + app.slice(start, end).trim() + ')', {
    preparedNarrativeBeats: () => beats,
    activeQueue: beats,
    queueIndex: 1,
    appendStoryBeat: beat => shown.push(beat),
    openBeatQueue: (_beats, options) => { complete = options.onComplete; },
    finishQueue: () => { finishes += 1; complete(); }
  });
  let finalized = 0;
  let persisted = 0;
  const setup = harness({
    present: (staged, context) => play(staged, {}, { signal: context.signal }),
    persist: () => { persisted += 1; throw new Error('Replay must not save again.'); },
    finalize: () => { finalized += 1; }
  });
  const controller = runtime.createTurnController();
  const snapshot = {
    contractVersion: 1, recoveryContractVersion: 2, pipelineVersion: 'legacy',
    sessionId: 'session:one', transactionId: 'tx:one', baseRevision: 0,
    status: 'awaiting-presentation-retry', phase: 'presenting', committed: true,
    resolution: {}, staged: { nextSession: { revision: 1 } }
  };
  assert.equal(controller.restoreRecovery(snapshot, setup.adapters), true);
  const pending = controller.retryPresentation('session:one');
  controller.abort('session:one');
  assert.equal((await pending).status, 'committed');
  assert.deepEqual(shown, beats);
  assert.equal(finishes, 1);
  assert.equal(finalized, 1);
  assert.equal(persisted, 0);
});


test('replaying a committed recovered record replaces only that rendered turn', async () => {
  const app = fs.readFileSync(require.resolve('../src/app.js'), 'utf8');
  const start = app.indexOf('  async function presentPreparedTurn(');
  const end = app.indexOf('\n  function recoveryCompatibility(', start);
  const children = [];
  const append = (type, recordId = '') => {
    const node = { type, dataset: { narrativeRecordId: recordId }, remove() { children.splice(children.indexOf(node), 1); } };
    children.push(node);
    return node;
  };
  const earlier = append('earlier-history', 'record:earlier');
  append('old-check', 'record:latest');
  append('old-body', 'record:latest');
  append('old-settlement', 'record:latest');
  const present = vm.runInNewContext('(' + app.slice(start, end).trim() + ')', {
    storyFeed: { children, append: () => append('action') },
    $$: () => [...children].filter(node => node.dataset.narrativeRecordId),
    $: () => null,
    refreshPreparedSessionLocationPresentation() {},
    renderSessionTools() {},
    renderJournalTab() {},
    activeJournalTab: 'quests',
    pendingOpeningSessionRollback: null,
    uiSelectors: { sessionId: () => 'session:one', turn: session => session.turn },
    appendTurnMarker: () => append('turn'),
    createActionCard: () => ({}),
    appendCheckReveal: () => append('check'),
    playPreparedNarrative: async () => { append('body'); }
  });
  const staged = {
    plan: { turn: 1, intent: { rawText: 'Look around' } },
    nextSession: { turn: 1, narrative: { records: [{ id: 'record:latest' }] } }, checkResults: []
  };
  await present(staged, staged.nextSession, { includeAction: true });
  assert.equal(children[0], earlier);
  assert.deepEqual(children.map(node => node.type), ['earlier-history', 'turn', 'action', 'check', 'body']);
});
