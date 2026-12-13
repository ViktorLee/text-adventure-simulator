import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { prepareNarrativeHistory, queryNarrativeHistory } from '../scripts/narrative-archive.mjs';
import { readSaveSnapshot, writeSaveSnapshot } from '../scripts/library-manager.mjs';
const require = createRequire(import.meta.url);
const controllerRuntime = require('../src/runtime/turn-controller.js');
const historyRuntime = require('../src/runtime/history-runtime.js');
const atomic = require('../src/runtime/atomic-guard.js');
const sessionV2 = require('../src/runtime/session-v2.js');
const reducer = require('../src/runtime/state-reducer.js');
const timestamp = '2026-11-02T00:00:00Z';
const temporary = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tas-history-persistence-'));
const deferred = () => {
  let resolve;
  const promise = new Promise(ready => { resolve = ready; });
  return { promise, resolve };
};

function originalSession() {
  const session = sessionV2.createSessionV2({
    sessionId: 'save-integration', timestamp,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    player: { id: 'player', name: 'Nora', resources: [{ id: 'focus', name: 'Focus', current: 3, max: 3 }] },
    locationState: { currentLocationId: 'location:road', currentAreaId: 'area:gate', visitedAreaIds: ['area:gate'], discoveredLocationIds: ['location:road'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:gate', actorInstanceIds: [], unresolvedEventIds: [] }
  });
  assert.equal(sessionV2.validateSessionV2(session).ok, true);
  return session;
}

function harness(root, options = {}) {
  const original = originalSession();
  let memory = structuredClone(original);
  const disk = new Map([['current', JSON.stringify(original)]]);
  const calls = [];
  const counts = { rolls: 0, reduce: 0, plan: 0, narrate: 0, validate: 0, prepare: 0, preflight: 0, persist: 0, apply: 0, present: 0 };
  const archived = [];
  const stagedInputs = [];
  let active = true;
  let failPrepare = Boolean(options.failPrepare);
  let failAcknowledgement = Boolean(options.failAcknowledgement);
  let failStorage = Boolean(options.failStorage);
  let failPresentation = Boolean(options.failPresentation);
  const storage = {
    getItem: key => disk.has(key) ? disk.get(key) : null,
    setItem: (key, value) => {
      if (failStorage) { failStorage = false; throw new Error('Injected localStorage write failure'); }
      disk.set(key, value);
    },
    removeItem: key => disk.delete(key)
  };
  const adapters = {
    sessionId: original.sessionId, transactionId: 'tx:history-integration', baseRevision: original.revision, pipelineVersion: 'v2',
    isCurrent: () => active,
    plan: () => {
      counts.plan += 1; counts.rolls += 1; counts.reduce += 1;
      const reduced = reducer.applyStateOps(original, [{
        opId: 'op:focus-cost', kind: 'resource.adjust', source: 'rule', reason: 'Use the chosen ability',
        evidenceRefs: [], actorId: 'player', resourceId: 'focus', delta: -1
      }], { transactionId: 'tx:history-integration', timestamp, checks: [] });
      assert.equal(reduced.ok, true, JSON.stringify(reduced.errors));
      return {
        transactionId: 'tx:history-integration', die: 4, candidateSession: reduced.session,
        narratorActorBindings: { actorIdsByRef: new Map([['player', 'player']]), blockedRefs: new Set() }
      };
    },
    narrate: resolution => { counts.narrate += 1; return { text: 'Nora makes the promised effort.', die: resolution.die }; },
    validate: (resolution, draft) => {
      counts.validate += 1;
      const candidate = structuredClone(resolution.candidateSession);
      candidate.turn = 1;
      candidate.narrative.records.push({
        id: 'record:' + resolution.transactionId, sourceTransactionId: resolution.transactionId,
        stateRevision: candidate.revision, turn: 1, kind: 'turn', action: 'Try the promised ability',
        text: draft.text, primaryText: draft.text, blocks: [{ type: 'narration', text: draft.text }], createdAt: timestamp
      });
      return { transactionId: resolution.transactionId, baseRevision: original.revision, resolution,
        nextSession: sessionV2.normalizeSessionV2(candidate) };
    },
    preflight: staged => {
      counts.preflight += 1; calls.push('preflight');
      if (memory.revision !== staged.baseRevision) throw new Error('Candidate revision became stale.');
      options.preflight?.(staged, counts.preflight);
    },
    preparePersistence: async (staged, context) => {
      counts.prepare += 1; calls.push('prepare:start'); stagedInputs.push(staged);
      assert.equal(context.transactionId, adapters.transactionId);
      assert.equal(context.signal instanceof AbortSignal, true);
      if (!staged.historyPreparation) {
        staged.historyPreparation = historyRuntime.prepareHistorySegment(original, staged.nextSession, { transactionId: context.transactionId });
        staged.nextSession.narrative.history = staged.historyPreparation.descriptor;
      }
      await options.prepareGate?.(staged, context);
      if (failPrepare) { failPrepare = false; throw new Error('Injected archive transport failure'); }
      const result = prepareNarrativeHistory(root, original.sessionId, staged.historyPreparation.segment);
      archived.push(result);
      if (failAcknowledgement) { failAcknowledgement = false; throw new Error('Injected lost archive acknowledgement'); }
      calls.push('prepare:done');
    },
    persist: candidate => {
      counts.persist += 1; calls.push('persist');
      return atomic.persistStrictCandidate({ storage, key: 'current', candidate, serialize: JSON.stringify });
    },
    snapshot: () => structuredClone(memory),
    restore: previous => { memory = structuredClone(previous); },
    apply: candidate => { counts.apply += 1; calls.push('apply'); memory = structuredClone(candidate); },
    present: () => {
      counts.present += 1; calls.push('present');
      if (failPresentation) { failPresentation = false; throw new Error('Injected presentation failure'); }
    },
    finalize: () => calls.push('finalize')
  };
  return {
    adapters, counts, calls, stagedInputs, archived, original, storage,
    memory: () => memory, disk: () => JSON.parse(storage.getItem('current')),
    changeRevision: () => { memory.revision += 1; }, deactivate: () => { active = false; }
  };
}

test('awaited archive preparation precedes sync persistence/apply/presentation and reruns preflight', async () => {
  const root = temporary();
  try {
    const entered = deferred();
    const release = deferred();
    const setup = harness(root, { prepareGate: async () => { entered.resolve(); await release.promise; } });
    const controller = controllerRuntime.createTurnController();
    const pending = controller.execute(setup.adapters);
    await entered.promise;
    assert.equal(setup.counts.persist, 0);
    assert.equal(setup.counts.apply, 0);
    assert.equal(setup.counts.present, 0);
    assert.equal(setup.memory().revision, 0);
    release.resolve();
    const result = await pending;
    assert.equal(result.status, 'committed');
    assert.deepEqual(setup.calls, ['preflight', 'prepare:start', 'prepare:done', 'preflight', 'persist', 'apply', 'present', 'finalize']);
    assert.equal(setup.memory().player.resources[0].current, 2);
    assert.deepEqual(setup.disk(), setup.memory());
    assert.equal(queryNarrativeHistory(root, setup.original.sessionId, { descriptor: setup.memory().narrative.history }).records.length, 1);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

for (const failure of ['failPrepare', 'failAcknowledgement', 'failStorage']) {
  test(failure + ' retains the exact staged candidate and save retry never rerolls or reapplies cost', async () => {
    const root = temporary();
    try {
      const setup = harness(root, { [failure]: true });
      const controller = controllerRuntime.createTurnController();
      const first = await controller.execute(setup.adapters);
      assert.equal(first.status, 'recoverable-save-error');
      assert.equal(first.error.phase, 'persist');
      assert.equal(setup.memory().revision, 0);
      assert.equal(setup.memory().player.resources[0].current, 3);
      assert.equal(setup.disk().revision, 0);
      assert.equal(setup.counts.apply, 0);
      assert.equal(setup.counts.present, 0);
      assert.ok(controller.getRecovery(setup.original.sessionId).staged.historyPreparation.segment);
      const retry = await controller.retrySave(setup.original.sessionId);
      assert.equal(retry.status, 'committed');
      assert.strictEqual(setup.stagedInputs[1], setup.stagedInputs[0]);
      assert.equal(setup.counts.rolls, 1);
      assert.equal(setup.counts.reduce, 1);
      assert.equal(setup.counts.plan, 1);
      assert.equal(setup.counts.narrate, 1);
      assert.equal(setup.counts.validate, 1);
      assert.equal(setup.counts.apply, 1);
      assert.equal(setup.counts.present, 1);
      assert.equal(setup.memory().player.resources[0].current, 2);
      assert.equal(setup.memory().transactions.appliedOpIds.filter(id => id === 'op:focus-cost').length, 1);
      if (failure !== 'failPrepare') assert.equal(setup.archived.at(-1).reused, true);
      assert.equal(queryNarrativeHistory(root, setup.original.sessionId, { descriptor: setup.memory().narrative.history }).records.length, 1);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });
}

test('serialized v2 recovery retries the retained immutable archive candidate without planning or narration', async () => {
  const root = temporary();
  try {
    const setup = harness(root, { failAcknowledgement: true });
    const firstController = controllerRuntime.createTurnController();
    assert.equal((await firstController.execute(setup.adapters)).status, 'recoverable-save-error');
    const recovery = JSON.parse(JSON.stringify(firstController.getRecovery(setup.original.sessionId)));
    const preparedBefore = JSON.stringify(recovery.staged.historyPreparation);
    const restored = controllerRuntime.createTurnController();
    assert.equal(restored.restoreRecovery(recovery, setup.adapters), true);
    assert.equal((await restored.retrySave(setup.original.sessionId)).status, 'committed');
    assert.equal(JSON.stringify(setup.stagedInputs[1].historyPreparation), preparedBefore);
    assert.equal(setup.counts.plan, 1);
    assert.equal(setup.counts.rolls, 1);
    assert.equal(setup.counts.validate, 1);
    assert.equal(setup.counts.apply, 1);
    assert.equal(setup.archived.at(-1).reused, true);
    assert.equal(setup.memory().player.resources[0].current, 2);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

for (const change of ['revision', 'session', 'abort']) {
  test(change + ' change during archive preparation prevents sync persistence and application', async () => {
    const root = temporary();
    try {
      const entered = deferred();
      const release = deferred();
      const setup = harness(root, { prepareGate: async () => { entered.resolve(); await release.promise; } });
      const controller = controllerRuntime.createTurnController();
      const pending = controller.execute(setup.adapters);
      await entered.promise;
      if (change === 'revision') setup.changeRevision();
      if (change === 'session') setup.deactivate();
      if (change === 'abort') controller.abort(setup.original.sessionId);
      release.resolve();
      const result = await pending;
      assert.equal(result.status, change === 'abort' ? 'rejected' : 'conflict');
      if (change === 'abort') assert.equal(result.error.code, 'turn-aborted');
      assert.equal(setup.counts.persist, 0);
      assert.equal(setup.counts.apply, 0);
      assert.equal(setup.counts.present, 0);
      assert.equal(setup.disk().revision, 0);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });
}

test('post-await preflight remains synchronous and presentation retry only replays committed output', async () => {
  const root = temporary();
  try {
    const invalid = harness(root, { preflight: (_staged, count) => { if (count === 2) throw new Error('Post-await stale candidate'); } });
    const first = controllerRuntime.createTurnController();
    assert.equal((await first.execute(invalid.adapters)).status, 'conflict');
    assert.equal(invalid.counts.persist, 0);
    const setup = harness(root, { failPresentation: true });
    const controller = controllerRuntime.createTurnController();
    const result = await controller.execute(setup.adapters);
    assert.equal(result.status, 'committed');
    assert.equal(controller.getState(setup.original.sessionId).status, 'awaiting-presentation-retry');
    assert.equal((await controller.retryPresentation(setup.original.sessionId)).status, 'committed');
    assert.equal(setup.counts.prepare, 1);
    assert.equal(setup.counts.persist, 1);
    assert.equal(setup.counts.apply, 1);
    assert.equal(setup.counts.present, 2);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});


test('post-await preflight rejects a Promise before entering the synchronous atomic guard', async () => {
  const root = temporary();
  try {
    const setup = harness(root);
    let checks = 0;
    setup.adapters.preflight = () => { checks += 1; return checks === 2 ? Promise.resolve() : undefined; };
    const controller = controllerRuntime.createTurnController();
    const result = await controller.execute(setup.adapters);
    assert.equal(result.status, 'rejected');
    assert.match(result.error.message, /preflight must be synchronous/);
    assert.equal(checks, 2);
    assert.equal(setup.counts.prepare, 1);
    assert.equal(setup.counts.persist, 0);
    assert.equal(setup.counts.apply, 0);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('checkpoint rejects missing/corrupt archive head before changing saved state; legacy snapshots remain readable', () => {
  const root = temporary();
  try {
    const original = originalSession();
    writeSaveSnapshot(root, { id: original.sessionId, state: original });
    const legacy = readSaveSnapshot(root, original.sessionId);
    assert.equal(legacy.state.narrative.history, undefined);
    const candidate = structuredClone(original);
    candidate.revision += 1;
    const prepared = historyRuntime.prepareHistorySegment(original, candidate, { transactionId: 'tx:checkpoint' });
    candidate.narrative.history = prepared.descriptor;
    assert.throws(() => writeSaveSnapshot(root, { id: original.sessionId, state: candidate }), error => error.code === 'history-segment-missing' && error.statusCode === 422);
    assert.deepEqual(readSaveSnapshot(root, original.sessionId), legacy);
    prepareNarrativeHistory(root, original.sessionId, prepared.segment);
    writeSaveSnapshot(root, { id: original.sessionId, state: candidate });
    const saved = readSaveSnapshot(root, original.sessionId);
    assert.deepEqual(saved.state.narrative.history, prepared.descriptor);
    const directory = path.join(root, original.sessionId, 'history', 'segments');
    const headFile = path.join(directory, fs.readdirSync(directory).find(file => file.endsWith('.json')));
    fs.writeFileSync(headFile, '{broken');
    assert.throws(() => writeSaveSnapshot(root, { id: original.sessionId, state: candidate }), error => error.code === 'history-segment-corrupt');
    assert.deepEqual(readSaveSnapshot(root, original.sessionId), saved);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
