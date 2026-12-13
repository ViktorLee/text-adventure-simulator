import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const controllerRuntime = require('../src/runtime/turn-controller.js');
const sessionV2 = require('../src/runtime/session-v2.js');
const sessionRuntime = require('../src/session-runtime.js');
const reducer = require('../src/runtime/state-reducer.js');
const history = require('../src/runtime/history-runtime.js');
const gm = require('../src/gm-runtime.js');
const uiSelectors = require('../src/runtime/ui-selectors.js');
const app = fs.readFileSync(require.resolve('../src/app.js'), 'utf8');

function extract(name, next, isAsync = false) {
  const start = app.indexOf(`  ${isAsync ? 'async ' : ''}function ${name}(`);
  assert.notEqual(start, -1, `Missing App function ${name}`);
  const end = app.indexOf(`\n  ${next}`, start);
  assert.notEqual(end, -1, `Missing boundary after ${name}`);
  return app.slice(start, end).trim();
}

const timestamp = '2026-09-07T09:00:00.000Z';
const base = sessionV2.createSessionV2({
  sessionId: 'legacy-recovery-probe', timestamp, revision: 4, turn: 8,
  worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
  player: { id: 'player', name: 'Nora', resources: [{ id: 'focus', name: 'Focus', current: 3, max: 3 }] },
  locationState: { currentLocationId: 'location:road', currentAreaId: 'area:gate', visitedAreaIds: ['area:gate'], discoveredLocationIds: ['location:road'], sessionAreaOverlays: {} },
  scene: { areaId: 'area:gate', actorInstanceIds: [], unresolvedEventIds: [] },
  narrative: { records: [{ id: 'record:old', turn: 8, kind: 'turn', action: 'Promise', text: 'Keep the promise.', primaryText: 'Keep the promise.', blocks: [], createdAt: timestamp }] }
});

test('full legacy digest coverage upgrades archived and retained turns once across save and reopen', async () => {
  const session = structuredClone(base);
  const [latest] = session.narrative.records;
  const archived = { ...latest, id: 'past', turn: 6, text: 'I promised to return.', primaryText: 'I promised to return.' };
  const retained = { ...latest, id: 'recent', turn: 7 };
  session.narrative.records.unshift(retained);
  session.narrative.history = { head: 'head', lineageId: 'line', recordCount: 3 };
  const originals = [archived, retained, latest].map(record => history.summarizeRecord(record));
  const manual = { summary: 'Private note', visibility: 'private' };
  const old = { ...originals[0], summary: 'Old excerpt', knownToActorIds: [] };
  delete old.digestVersion;
  session.canon.memorySummaries = [manual, old, { ...originals[1], digestVersion: 1, summary: 'Old', status: 'retracted' }];
  let reads = 0;
  const context = vm.createContext({
    uiSelectors, window: { TextAdventureHistoryRuntime: history },
    fetchLibraryJson: async () => { reads++; return { complete: true, memories: originals }; }
  });
  vm.runInContext(extract('restoreStoryMemory', 'function sessionForDmRequest', true), context);
  assert.equal(await context.restoreStoryMemory(session), true);
  const reopened = sessionRuntime.normalizeSession(sessionRuntime.buildSavePayload(session).state);
  assert.deepEqual(reopened.canon.memorySummaries, [
    manual, { ...originals[0], knownToActorIds: [] }, { ...originals[1], status: 'retracted' }
  ]);
  assert.equal(await context.restoreStoryMemory(reopened), false);
  assert.equal(reads, 1);
  delete reopened.canon.memorySummaries[2].digestVersion;
  assert.equal(await context.restoreStoryMemory(reopened), true);
  assert.equal(reads, 1, 'retained prose needs no archive read');
});

async function originalRecovery(committed) {
  assert.equal(sessionV2.validateSessionV2(base).ok, true);
  assert.equal(base.narrative.history, undefined);
  assert.equal(base.encounter, undefined);
  let memory = structuredClone(base);
  const tx = committed ? 'tx:old-committed' : 'tx:old-save';
  const reduced = reducer.applyStateOps(base, [{ opId: 'op:' + tx, kind: 'resource.adjust', source: 'rule', reason: 'The ability costs focus', evidenceRefs: [], actorId: 'player', resourceId: 'focus', delta: -1 }], { transactionId: tx, timestamp: '2026-09-07T09:01:00.000Z', checks: [] });
  assert.equal(reduced.ok, true, JSON.stringify(reduced.errors));
  const candidate = reduced.session;
  candidate.turn = 9;
  candidate.narrative.records.push({ id: 'record:' + tx, turn: 9, kind: 'turn', action: 'Try the promise', text: 'The promise stands.', primaryText: 'The promise stands.', blocks: [], sourceTransactionId: tx, createdAt: candidate.updatedAt });
  const resolution = { id: tx, transactionId: tx, base: { revision: base.revision, updatedAt: base.updatedAt, turn: 8 }, narratorActorBindings: { actorIdsByRef: new Map([['player', 'player']]), blockedRefs: new Set() }, checks: [{ id: 'check:' + tx, roll: 4, seed: tx, total: 4, outcome: 'success' }] };
  const staged = { transactionId: tx, base: resolution.base, plan: { id: tx, turn: 9, intent: { action: 'Try the promise' } }, resolution, nextSession: candidate, settlements: [] };
  const controller = controllerRuntime.createTurnController();
  const result = await controller.execute({
    sessionId: base.sessionId, transactionId: tx, pipelineVersion: 'v2', baseRevision: base.revision, isCurrent: () => true,
    plan: () => resolution,
    narrate: () => ({ text: 'The promise stands.' }),
    validate: () => staged,
    preflight: value => gm.preflightTurnV2(memory, value),
    persist: value => { if (!committed) throw new Error('Old disk failure'); sessionRuntime.buildSavePayload(value); return () => {}; },
    apply: value => { memory = structuredClone(value); },
    present: () => { throw new Error('Old playback failure'); },
    snapshot: () => structuredClone(memory), restore: value => { memory = value; }
  });
  assert.equal(result.status, committed ? 'committed' : 'recoverable-save-error');
  const snapshot = JSON.parse(JSON.stringify(controller.getRecovery(base.sessionId)));
  assert.equal(snapshot.staged.historyPreparation, undefined);
  assert.equal(snapshot.staged.nextSession.narrative.history, undefined);
  assert.equal(snapshot.staged.nextSession.encounter, undefined);
  return { snapshot, memory };
}

function newApp(snapshot, session, { archiveFailure = false } = {}) {
  const controller = controllerRuntime.createTurnController();
  const counts = { archive: 0, persist: 0, apply: 0, present: 0 };
  const segments = [];
  const context = {
    sessionStorage: { getItem: () => JSON.stringify(snapshot) }, TURN_RECOVERY_STORAGE_KEY: 'recovery',
    uiSelectors, sessionTurnController: controller, activeSession: session,
    sessionRuntime: { ...sessionRuntime, replaceSession: (target, value) => { counts.apply++; return sessionRuntime.replaceSession(target, value); } },
    turnPipelineVersion: value => uiSelectors.isV2(value) ? 'v2' : 'legacy',
    window: { TextAdventureHistoryRuntime: history },
    fetchAiBridge: async (url, options) => { counts.archive++; segments.push(JSON.parse(options.body).segment); if (archiveFailure) throw new Error('Lost archive acknowledgement'); return { ok: true, json: async () => ({}) }; },
    fetchLibraryJson: () => { throw new Error('Unexpected library read'); },
    libraryText: en => en,
    presentPreparedTurn: () => { counts.present++; },
    requestGmTurn: () => { throw new Error('Old recovery must not regenerate'); },
    stagePreparedTurn: () => { throw new Error('Old recovery must not restage'); },
    preflightPreparedTurn: (value, staged) => gm.preflightTurnV2(value, staged),
    persistSessionCandidateStrict: value => { counts.persist++; sessionRuntime.buildSavePayload(value); return () => {}; },
    clearTurnRecoveryControls: () => {}, appendSettlement: () => {}, appendWaiting: () => {}
  };
  vm.createContext(context);
  vm.runInContext([
    extract('recoveryCompatibility', 'function unusableRecoveryDiagnostic'),
    extract('unusableRecoveryDiagnostic', 'function restoreTurnRecovery'),
    extract('prepareHistoryPersistence', 'function stagePreparedTurn', true),
    extract('restoreTurnRecovery', 'const activeSessionHydrations')
  ].join('\n'), context);
  return { status: context.restoreTurnRecovery(session), controller, counts, segments };
}

test('old uncommitted recovery retries the same history segment after a lost archive acknowledgement', async () => {
  const old = await originalRecovery(false);
  const session = structuredClone(old.memory);
  const first = newApp(old.snapshot, session, { archiveFailure: true });
  assert.equal(first.status, 'recoverable-save-error');
  assert.equal((await first.controller.retrySave(base.sessionId)).status, 'recoverable-save-error');
  assert.deepEqual(first.counts, { archive: 1, persist: 0, apply: 0, present: 0 });
  const snapshot = JSON.parse(JSON.stringify(first.controller.getRecovery(base.sessionId)));
  const second = newApp(snapshot, session);
  assert.equal(second.status, 'recoverable-save-error');
  assert.equal((await second.controller.retrySave(base.sessionId)).status, 'committed');
  assert.deepEqual(second.segments[0], first.segments[0]);
  assert.deepEqual(second.counts, { archive: 1, persist: 1, apply: 1, present: 1 });
  assert.equal(session.player.resources[0].current, 2);
  assert.equal(session.transactions.appliedOpIds.filter(value => value === 'op:tx:old-save').length, 1);
  assert.equal(session.narrative.records[0].id, 'record:old');
  assert.equal(session.narrative.records[0].text, 'Keep the promise.');

  for (const [name, mutate, reason] of [
    ['session', value => { value.sessionId = 'other'; }, 'recovery-session-mismatch'],
    ['transaction', value => { value.staged.transactionId = 'other'; }, 'recovery-transaction-mismatch'],
    ['pipeline', value => { value.pipelineVersion = 'legacy'; }, 'recovery-pipeline-mismatch'],
    ['revision', value => { value.baseRevision--; }, 'recovery-stale'],
    ['unknown-envelope', value => { value.recoveryContractVersion = 999; }, 'recovery-envelope-version-unsupported']
  ]) {
    const invalid = structuredClone(old.snapshot);
    mutate(invalid);
    const setup = newApp(invalid, structuredClone(base));
    assert.equal(typeof setup.status === 'string' ? setup.status : setup.status.code, reason, name);
    assert.deepEqual(setup.counts, { archive: 0, persist: 0, apply: 0, present: 0 }, name);
  }
});

test('old committed recovery only replays presentation', async () => {
  const old = await originalRecovery(true);
  const session = structuredClone(old.memory);
  const replay = newApp(old.snapshot, session);
  assert.equal(replay.status, 'awaiting-presentation-retry');
  assert.equal((await replay.controller.retryPresentation(base.sessionId)).status, 'committed');
  assert.deepEqual(replay.counts, { archive: 0, persist: 0, apply: 0, present: 1 });
  assert.deepEqual(session, old.memory);
});
