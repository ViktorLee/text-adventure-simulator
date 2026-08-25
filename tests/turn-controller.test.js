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
    'presenting',
    'persisting',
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

test('A08 save failure retains a presented recoverable transaction and retry commits once', async () => {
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
  assert.equal(controller.getState('session:one').presented, true);
  assert.equal(controller.getRecovery('session:one').staged.nextSession.revision, 1);
  assert.equal(applyCalls, 0);
  failSave = false;
  const committed = controller.retrySave('session:one');
  assert.equal(committed.status, 'committed');
  assert.equal(applyCalls, 1);
  assert.equal(setup.calls.filter(call => call === 'present').length, 1);
});

test('recoverable save snapshots survive controller recreation without rerunning narrative', async () => {
  const first = runtime.createTurnController();
  const failedSetup = harness({ persist: () => { throw new Error('offline'); } });
  assert.equal((await first.execute(failedSetup.adapters)).status, 'recoverable-save-error');
  const snapshot = first.getRecovery('session:one');
  const restoredSetup = harness();
  let narrativeCalls = 0;
  restoredSetup.adapters.narrate = () => { narrativeCalls += 1; throw new Error('must not rerun'); };
  const restored = runtime.createTurnController();
  assert.equal(restored.restoreRecovery(snapshot, restoredSetup.adapters), true);
  assert.equal(restored.retrySave('session:one').status, 'committed');
  assert.equal(narrativeCalls, 0);
  assert.equal(restoredSetup.memory().revision, 1);
});

test('stale commit rolls back candidate presentation without changing memory or disk', async () => {
  let preflights = 0;
  const setup = harness({ preflight: () => { preflights += 1; if (preflights === 2) throw new Error('stale revision'); } });
  const controller = runtime.createTurnController();
  const result = await controller.execute(setup.adapters);
  assert.equal(result.status, 'conflict');
  assert.equal(setup.calls.includes('rollback-present'), true);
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
  assert.equal(rejected.error.phase, 'present');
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
