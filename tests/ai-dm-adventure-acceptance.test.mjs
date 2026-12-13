import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createAiBridge } from '../scripts/ai-bridge.mjs';
import { buildMessages } from '../scripts/ai-narrative-smoke.mjs';
import { readSaveSnapshot, writeSaveSnapshot } from '../scripts/library-manager.mjs';
import { prepareNarrativeHistory } from '../scripts/narrative-archive.mjs';

const require = createRequire(import.meta.url);
const { createBrowserSession } = require('./e2e/fixtures.cjs');
const sessionRuntime = require('../src/session-runtime.js');
const sessions = require('../src/runtime/session-v2.js');
const gm = require('../src/gm-runtime.js');
const quests = require('../src/runtime/quest-lifecycle.js');
const selectors = require('../src/runtime/ui-selectors.js');
const objects = require('../src/runtime/object-runtime.js');
const history = require('../src/runtime/history-runtime.js');
const atomic = require('../src/runtime/atomic-guard.js');
const { createTurnController } = require('../src/runtime/turn-controller.js');

const timestamp = '2026-11-02T10:00:00.000Z';
const promise = 'Recover the ledger and return it to the patron, who promises an ash amulet.';
const secret = 'The patron secretly owns the hidden mint';
const amuletId = 'object:ledger-adventure:amulet';
const ledgerId = 'object:ledger-adventure:ledger';
const patronId = 'actor:ledger-patron';
const companionId = 'actor:ledger-companion';
const guardIds = ['actor:ledger-guard:one', 'actor:ledger-guard:two'];
const locationId = 'location:harbor';
const hallId = 'area:hearth';
const exitId = 'area:pier';
const effects = (...rows) => ({ type: 'effects', effects: rows });
const modelResult = value => ({ value, model: 'gpt-5.6-sol', backend: 'codex', usage: { total_tokens: 1 } });

const locations = [{
  id: locationId, name: 'Harbor', areas: [
    { id: hallId, name: 'Archive Hall', exits: [{ id: exitId }] },
    { id: exitId, name: 'Pier', exits: [{ id: hallId }] }
  ]
}];
const runtimeContext = {
  timestamp, locationCatalog: locations, world: { worldMap: { locations } },
  resolverContext: {
    locationCatalog: locations,
    locationByArea: { [hallId]: locationId, [exitId]: locationId },
    reachableLocationIds: [locationId], reachableAreaIds: [hallId, exitId]
  }
};

function actor(id, name) {
  return {
    instanceId: id, templateId: 'template:' + id, name, presence: 'present',
    locationId, areaId: hallId, hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'health', name: 'Health', resourceRole: 'health', current: 20, min: 0, max: 20 }],
    skills: [{ id: 'skill:notice', name: 'Notice', modifier: 100 }],
    abilities: [], statuses: [], controlledItems: {}, knowledge: [], relationships: {}
  };
}

function legacySession(id) {
  const session = createBrowserSession({ runtimeV2: true });
  session.sessionId = id;
  session.settings.uiLanguage = 'en';
  session.settings.narrativeLanguage = 'en';
  session.actorInstances = [
    actor(patronId, 'Patron'), actor(companionId, 'Companion'),
    ...guardIds.map(id => actor(id, 'Guard'))
  ];
  session.scene.actorInstanceIds = session.actorInstances.map(entry => entry.instanceId);
  session.scene.actorInteractionModes = Object.fromEntries(session.scene.actorInstanceIds.map(id => [id, 'present']));
  session.party.memberActorIds = [companionId];
  session.quests = [{
    id: 'quest:legacy-completed', templateId: 'template:legacy-completed', title: 'An earlier promise',
    status: 'completed', mainObjective: 'Carry the sealed letter to the harbor.',
    steps: [{ id: 'step:legacy-letter', title: 'Deliver the sealed letter', status: 'completed' }],
    rewardApplied: false, source: 'story-start',
    data: { questStatement: 'Carry the sealed letter to the harbor.', sourceRefs: ['record:legacy-opening', 'world:old-letter'] }
  }];
  session.narrative.records[0].id = 'record:legacy-opening';
  session.narrative.records[0].sourceTransactionId = 'tx:legacy-opening';
  session.player.statuses = [{
    id: 'status:bleeding', name: 'Bleeding', source: 'world:old-injury',
    data: { periodicResourceEffects: [{ resourceId: session.player.resources[0].id, mode: 'flat', amount: -1 }] }
  }];
  delete session.narrative.history;
  delete session.encounter;
  delete session.worldClock;
  const valid = sessions.validateSessionV2(session);
  assert.equal(valid.ok, true, JSON.stringify(valid.errors));
  return session;
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

async function withBridge(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-ledger-acceptance-'));
  const worldsRoot = path.join(root, 'worlds');
  const savesRoot = path.join(root, 'saves');
  const world = path.join(worldsRoot, 'fixture-world');
  writeJson(path.join(world, 'manifest.json'), {
    id: 'fixture-world', packageFormat: 'tas-world', worldVersion: '1.0.0', language: 'en',
    source: { canonicalSha256: 'fixture-hash' },
    catalogs: { entities: 'entities.json', byKind: 'by-kind.json', lore: 'lore.json', prompts: 'prompts.json' }
  });
  writeJson(path.join(world, 'entities.json'), [{
    id: 'location:archive-source', name: 'Archive', kind: 'location',
    source: { sourceId: 'archive' }, path: 'archive.json'
  }]);
  writeJson(path.join(world, 'archive.json'), {
    id: 'location:archive-source', name: 'Archive', kind: 'location',
    content: { gmSummary: 'The ledger lies in the guarded hall.' }
  });
  writeJson(path.join(world, 'by-kind.json'), { location: ['location:archive-source'] });
  writeJson(path.join(world, 'lore.json'), []);
  writeJson(path.join(world, 'prompts.json'), []);
  let script = [];
  let modelCalls = 0;
  const bridge = createAiBridge({
    port: 0, worldsRoot, savesRoot, logError: () => {},
    dmGenerate: async messages => {
      modelCalls += 1;
      assert.ok(script.length, 'Unexpected DM model request.');
      const response = script.shift();
      return modelResult(typeof response === 'function' ? response(messages) : response);
    }
  });
  const address = await bridge.listen();
  const base = 'http://' + address.host + ':' + address.port;
  const post = async (route, payload) => {
    const response = await fetch(base + route, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload)
    });
    return { status: response.status, body: await response.json() };
  };
  const setScript = rows => { assert.equal(script.length, 0); script = [...rows]; };
  try { await run({ post, savesRoot, setScript, modelCalls: () => modelCalls }); }
  finally { await bridge.close(); fs.rmSync(root, { recursive: true, force: true }); }
}

function saveAndReopen(savesRoot, session) {
  writeSaveSnapshot(savesRoot, { id: session.sessionId, state: session });
  const saved = readSaveSnapshot(savesRoot, session.sessionId);
  const reopened = sessions.normalizeSessionV2(sessionRuntime.hydrateSession(saved.state));
  const valid = sessions.validateSessionV2(reopened);
  assert.equal(valid.ok, true, JSON.stringify(valid.errors));
  return reopened;
}

function acceptanceHarness(initial, bridge) {
  let memory = structuredClone(initial);
  const values = new Map([['current', JSON.stringify(initial)]]);
  let failStorage = false;
  let failPresentation = false;
  const counts = { plan: 0, narrate: 0, validate: 0, prepare: 0, persist: 0, apply: 0, present: 0 };
  const storage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => {
      if (failStorage) { failStorage = false; throw new Error('Injected localStorage write failure'); }
      values.set(key, value);
    },
    removeItem: key => values.delete(key)
  };
  const persist = candidate => {
    counts.persist += 1;
    return atomic.persistStrictCandidate({ storage, key: 'current', candidate });
  };
  const apply = candidate => { counts.apply += 1; memory = structuredClone(candidate); };
  const snapshot = () => structuredClone(memory);
  const restore = previous => { memory = structuredClone(previous); };
  const checkpoint = () => {
    memory = saveAndReopen(bridge.savesRoot, memory);
    storage.setItem('current', JSON.stringify(memory));
    return memory;
  };
  const accept = questId => {
    const accepted = quests.executeQuestCommand(memory, {
      kind: 'accept', questId, commandId: 'command:ledger-accept',
      transactionId: 'tx:ledger-accept', timestamp
    });
    assert.equal(accepted.ok, true, JSON.stringify(accepted.errors));
    atomic.persistApplyCandidate({ candidate: accepted.session, persist, apply, snapshot, restore, isCurrent: () => true });
  };
  const turn = async ({ id, action, actions, prose, queries = [], inspectQuery, failSave = false, failPlayback = false, narratorText = '' }) => {
    const source = structuredClone(memory);
    const stagedInputs = [];
    const archiveResults = [];
    let transaction;
    const responses = [];
    if (queries.length) responses.push({ kind: 'query', queries });
    if (queries.length) responses.push(messages => {
      const results = JSON.parse(messages.at(-1).content).queryResults;
      assert.ok(results.every(row => !row.error), JSON.stringify(results));
      inspectQuery?.(results);
      return { kind: 'execute', actions };
    });
    else responses.push({ kind: 'execute', actions });
    responses.push(messages => {
      const receipt = JSON.parse(messages.at(-1).content).candidateReceipt;
      assert.ok(receipt.steps.every(step => step.status === 'applied'), JSON.stringify(receipt));
      return { kind: 'finish', presentation: prose };
    });
    bridge.setScript(responses);
    failStorage = failSave;
    failPresentation = failPlayback;
    const controller = createTurnController();
    const result = await controller.execute({
      sessionId: source.sessionId, transactionId: id, baseRevision: source.revision, pipelineVersion: 'v2',
      isCurrent: () => memory.sessionId === source.sessionId,
      plan: async () => {
        counts.plan += 1;
        const response = await bridge.post('/gm/dm-turn', {
          session: source, action, transactionId: id, worldKey: 'fixture-world',
          runtimeContext, configuration: { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'low' }
        });
        assert.equal(response.status, 200, JSON.stringify(response.body));
        assert.equal(response.body.ok, true);
        transaction = gm.beginDmTurnV2(source, {
          action, transactionId: id, dmDecision: response.body.decision, now: timestamp
        }, sessionRuntime, runtimeContext);
        assert.ok(transaction.dmReceipt.steps.every(step => step.status === 'applied'), JSON.stringify(transaction.dmReceipt));
        assert.deepEqual(memory, source);
        return transaction;
      },
      narrate: planned => {
        counts.narrate += 1;
        const messages = buildMessages(planned.plan.narrativeBrief);
        assert.ok(JSON.stringify(messages).includes('dmExecution'));
        if (narratorText) assert.ok(JSON.stringify(messages).includes(narratorText));
        assert.ok(!JSON.stringify(messages).includes(secret), 'The formal Narrator messages must omit the future secret.');
        return {
          turnPlan: { id: planned.id },
          draft: {
            blocks: [{ id: 'ledger-b1', type: 'narration', characterActions: [], text: prose }],
            sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
            evidence: Object.fromEntries(planned.plan.requiredFacts.map(fact => [fact.id, ['ledger-b1']]))
          }
        };
      },
      validate: (planned, narrative) => {
        counts.validate += 1;
        const staged = gm.stageTurnV2(planned, narrative, sessionRuntime, source);
        assert.deepEqual(memory, source);
        assert.equal(sessions.validateSessionV2(staged.nextSession).ok, true);
        return staged;
      },
      preflight: staged => gm.preflightTurnV2(memory, staged),
      preparePersistence: async (staged, context) => {
        counts.prepare += 1;
        stagedInputs.push(staged);
        staged.historyPreparation ||= history.prepareHistorySegment(source, staged.nextSession, { transactionId: context.transactionId });
        staged.nextSession.narrative.history = staged.historyPreparation.descriptor;
        const response = await bridge.post('/library/saves/' + encodeURIComponent(source.sessionId) + '/history/prepare', {
          segment: staged.historyPreparation.segment
        });
        assert.equal(response.status, 200, JSON.stringify(response.body));
        archiveResults.push(response.body);
      },
      persist, apply, snapshot, restore,
      present: () => {
        counts.present += 1;
        if (failPresentation) { failPresentation = false; throw new Error('Injected presentation failure'); }
      }
    });
    return { result, controller, source, stagedInputs, archiveResults, transaction: () => transaction };
  };
  return { turn, accept, checkpoint, counts, memory: () => memory, disk: () => JSON.parse(storage.getItem('current')) };
}

test('legacy ledger adventure commits through the DM, GM, controller, archive and checkpoint, including save retry', async () => {
  await withBridge(async bridge => {
    const legacy = legacySession('save-ledger-adventure');
    let initial = saveAndReopen(bridge.savesRoot, legacy);
    assert.equal(initial.narrative.history, undefined);
    assert.equal(initial.encounter, undefined);
    assert.equal(initial.worldClock, undefined);
    const oldQuest = structuredClone(initial.quests[0]);
    const oldRecord = structuredClone(initial.narrative.records[0]);
    const harness = acceptanceHarness(initial, bridge);

    const offer = await harness.turn({
      id: 'tx:ledger-offer', action: 'I ask the patron what work is available.',
      queries: [{ kind: 'actor', id: patronId }],
      inspectQuery: rows => assert.equal(rows[0].result.id, patronId),
      actions: [effects(
        { kind: 'quest.offer', templateId: 'template:ledger-adventure', sourceRefs: ['world:firstQuest:unresolved'],
          template: { title: 'The guarded ledger', description: promise, steps: [
            { id: 'step:ledger', title: 'Recover the guarded ledger' },
            { id: 'step:secret', title: secret }
          ] } },
        { kind: 'object.create', object: { objectId: amuletId, name: 'Ash amulet', quantity: 1,
          description: 'Warm ash sealed in glass.', data: { unique: true, provenance: { sourceRefs: ['world:patron-promise'] } } },
          owner: { kind: 'actor', actorId: patronId } },
        { kind: 'object.create', object: { objectId: ledgerId, name: 'Guarded ledger', quantity: 1,
          description: 'A ledger bound in black leather.', data: { unique: true } },
          owner: { kind: 'location', locationId, areaId: hallId } }
      )],
      prose: 'The patron asks us to recover a guarded ledger and promises an ash amulet.'
    });
    assert.equal(offer.result.status, 'committed', JSON.stringify(offer.result));
    let state = harness.checkpoint();
    const quest = state.quests.find(entry => entry.templateId === 'template:ledger-adventure');
    const questId = quest.id;
    assert.equal(quest.status, 'offered');
    assert.equal(quest.data.questStatement, promise);
    assert.ok(quest.data.sourceRefs.includes('world:firstQuest:unresolved'));
    assert.equal(objects.findObject(state, amuletId).owner.actorId, patronId);
    assert.equal(objects.findObject(state, ledgerId).owner.areaId, hallId);
    assert.deepEqual(state.quests.find(entry => entry.id === oldQuest.id), oldQuest);
    assert.deepEqual(state.narrative.records.find(entry => entry.id === oldRecord.id), oldRecord);

    harness.accept(questId);
    state = harness.checkpoint();
    const visible = selectors.quests(state).find(entry => entry.id === questId);
    assert.equal(visible.status, 'active');
    assert.equal(visible.steps.find(step => step.id === visible.currentStepId)?.title, 'Recover the guarded ledger');
    assert.ok(!JSON.stringify(visible).includes(secret));
    assert.ok(!JSON.stringify(visible).includes('step:secret'));

    const healthId = state.player.resources[0].id;
    const healthBefore = state.player.resources[0].current;
    const turnBefore = state.turn;
    const battle = await harness.turn({
      id: 'tx:ledger-encounter', action: 'I cover my companion while they take the ledger; then we withdraw.',
      actions: [
        { type: 'effects', actorId: state.player.id, description: 'Cover the companion.',
          effects: [{ kind: 'encounter.start', encounter: {
            id: 'encounter:ledger', objective: 'Take the ledger and withdraw.',
            participants: [{ actorId: state.player.id, side: 'player' }, { actorId: companionId, side: 'ally' },
              ...guardIds.map(actorId => ({ actorId, side: 'opponent' }))]
          } }, { kind: 'fact.assert', fact: { id: 'fact:ledger-cover', text: 'The traveler covers the companion.', visibility: 'public' } }] },
        { type: 'check', actorId: companionId, skillId: 'skill:notice', difficulty: 1,
          description: 'Take the ledger under cover.', effects: [{
            kind: 'object.transfer', when: 'success', objectId: ledgerId,
            from: { kind: 'location', locationId, areaId: hallId }, to: { kind: 'actor', actorId: companionId }, quantity: 1
          }] },
        ...guardIds.map((actorId, index) => ({
          type: 'effects', actorId, description: 'The guard attempts to prevent the withdrawal.',
          effects: [{ kind: 'fact.assert', fact: { id: 'fact:guard:' + index,
            text: 'A guard is delayed by the traveler and companion.', visibility: 'public' } }]
        })),
        effects({ kind: 'encounter.end', outcome: 'The traveler and companion escape with the ledger.' })
      ],
      prose: 'The traveler covers the companion, who takes the ledger; the guards are delayed and the pair withdraw.'
    });
    assert.equal(battle.result.status, 'committed', JSON.stringify(battle.result));
    assert.equal(battle.transaction().dmReceipt.roundCompleted, true);
    assert.equal(battle.transaction().resolution.approvedOps.filter(op => op.kind === 'encounter.advance').length, 4);
    state = harness.checkpoint();
    assert.equal(state.encounter.status, 'resolved');
    assert.deepEqual(state.encounter.order, [state.player.id, companionId, ...guardIds]);
    assert.equal(state.actorInstances.filter(entry => entry.name === 'Guard').length, 2);
    assert.deepEqual(state.actorInstances.filter(entry => entry.name === 'Guard').map(entry => entry.instanceId), guardIds);
    assert.equal(state.turn, turnBefore + 1);
    assert.equal(state.player.resources.find(entry => entry.id === healthId).current, healthBefore - 1);
    assert.equal(objects.findObject(state, ledgerId).owner.actorId, companionId);

    const retreat = await harness.turn({
      id: 'tx:ledger-retreat', action: 'We leave the hall for the pier and ask the patron to meet us there.',
      actions: [
        { type: 'move', targetIds: [exitId], parameters: { locationId }, description: 'Leave the hall for the pier.' },
        effects({ kind: 'actor.move', actorInstanceId: patronId, locationId, areaId: exitId })
      ],
      prose: 'The traveler and companion leave the hall for the pier, where the patron meets them.'
    });
    assert.equal(retreat.result.status, 'committed', JSON.stringify(retreat.result));
    state = harness.checkpoint();
    assert.equal(state.locationState.currentAreaId, exitId);
    assert.equal(state.actorInstances.find(entry => entry.instanceId === companionId).areaId, exitId);
    assert.equal(state.actorInstances.find(entry => entry.instanceId === patronId).areaId, exitId);
    assert.equal(objects.findObject(state, amuletId).owner.actorId, patronId);

    const journal = 'I agreed to recover a ledger for an ash amulet. My companion took it while I provided cover; we escaped and returned it to the patron, who handed me the amulet.';
    const outcome = 'The ledger was returned and the promised ash amulet was delivered.';
    const appliesBeforeCompletion = harness.counts.apply;
    const completed = await harness.turn({
      id: 'tx:ledger-completion', action: 'We return the ledger and receive the promised amulet.',
      actions: [effects(
        { kind: 'object.transfer', objectId: ledgerId, from: { kind: 'actor', actorId: companionId },
          to: { kind: 'actor', actorId: patronId }, quantity: 1 },
        { kind: 'quest.update', questId, status: 'completed', completedStepIds: ['step:ledger'],
          outcome: { text: outcome, sourceRefs: ['record:ledger-return'] },
          journal: { text: journal, sourceRefs: ['record:ledger-return'] } },
        { kind: 'object.transfer', objectId: amuletId, from: { kind: 'actor', actorId: patronId },
          to: { kind: 'player' }, quantity: 1 }
      )],
      prose: 'We return the ledger, and the patron gives me the promised ash amulet.',
      failSave: true, failPlayback: true, narratorText: journal
    });
    assert.equal(completed.result.status, 'recoverable-save-error', JSON.stringify(completed.result));
    assert.deepEqual(harness.memory(), completed.source);
    assert.deepEqual(harness.disk(), completed.source);
    assert.equal(objects.findObject(harness.memory(), amuletId).owner.actorId, patronId);
    assert.equal(harness.counts.apply, appliesBeforeCompletion);
    const stagedBeforeRetry = completed.stagedInputs[0];
    const segmentBeforeRetry = stagedBeforeRetry.historyPreparation.segment;
    const candidateBeforeRetry = JSON.stringify(stagedBeforeRetry.nextSession);
    const completionRecords = segmentBeforeRetry.recordUpserts.filter(record => record.sourceTransactionId === 'tx:ledger-completion');
    assert.equal(completionRecords.length, 1);
    const completionRecord = completionRecords[0];
    const afterFailure = { ...harness.counts, modelCalls: bridge.modelCalls() };
    const retry = await completed.controller.retrySave(completed.source.sessionId);
    assert.equal(retry.status, 'committed', JSON.stringify(retry));
    assert.strictEqual(completed.stagedInputs[1], stagedBeforeRetry);
    assert.strictEqual(completed.stagedInputs[1].historyPreparation.segment, segmentBeforeRetry);
    assert.equal(JSON.stringify(completed.stagedInputs[1].nextSession), candidateBeforeRetry);
    assert.equal(completed.archiveResults[1].reused, true);
    assert.equal(harness.counts.plan, afterFailure.plan);
    assert.equal(harness.counts.narrate, afterFailure.narrate);
    assert.equal(harness.counts.validate, afterFailure.validate);
    assert.equal(bridge.modelCalls(), afterFailure.modelCalls);
    assert.equal(completed.controller.getState(completed.source.sessionId).status, 'awaiting-presentation-retry');
    const beforePresentationRetry = { ...harness.counts };
    assert.equal((await completed.controller.retryPresentation(completed.source.sessionId)).status, 'committed');
    assert.equal(harness.counts.present, beforePresentationRetry.present + 1);
    assert.equal(harness.counts.persist, beforePresentationRetry.persist);
    assert.equal(harness.counts.apply, beforePresentationRetry.apply);
    assert.equal(harness.counts.prepare, beforePresentationRetry.prepare);

    assert.deepEqual(harness.disk(), JSON.parse(JSON.stringify(harness.memory())));
    const amuletStackId = objects.findObject(harness.memory(), amuletId).stackId;
    state = harness.checkpoint();
    assert.equal(objects.findObject(state, amuletId).stackId, amuletStackId);
    const finished = state.quests.find(entry => entry.id === questId);
    assert.equal(finished.status, 'completed');
    assert.equal(finished.data.questStatement, promise);
    assert.equal(finished.data.journal.text, journal);
    assert.equal(finished.data.outcome.text, outcome);
    assert.equal(finished.steps.find(step => step.id === 'step:ledger').status, 'completed');
    assert.equal(finished.steps.find(step => step.id === 'step:secret').status, 'locked');
    assert.equal(objects.findObject(state, amuletId).owner.kind, 'player');
    assert.equal(objects.findObject(state, ledgerId).owner.actorId, patronId);
    assert.equal(state.player.inventory.filter(entry => entry.data?.objectId === amuletId).length, 1);
    assert.deepEqual(state.quests.find(entry => entry.id === oldQuest.id), oldQuest);
    assert.equal(state.quests.find(entry => entry.id === oldQuest.id).rewardApplied, false);
    assert.deepEqual(state.narrative.records.find(entry => entry.id === oldRecord.id), oldRecord);
    const completionAudit = state.transactions.auditRecords.filter(entry => entry.transactionId === 'tx:ledger-completion');
    assert.equal(completionAudit.length, 1);
    assert.equal(completionAudit[0].ops.filter(op => op.kind === 'object.transfer' && op.objectId === amuletId).length, 1);
    assert.equal(completionAudit[0].ops.filter(op => op.kind === 'quest.update' && op.questId === questId).length, 1);
    assert.deepEqual(harness.disk(), state);

    bridge.setScript([
      { kind: 'query', queries: [{ kind: 'quest', id: questId }, { kind: 'object', id: amuletId },
        { kind: 'history', id: oldRecord.id }, { kind: 'history', id: completionRecord.id }] },
      messages => {
        const results = JSON.parse(messages.at(-1).content).queryResults;
        assert.ok(results.every(row => !row.error), JSON.stringify(results));
        assert.equal(results[0].result[0].data.journal.text, journal);
        assert.equal(results[1].result[0].owner.kind, 'player');
        assert.equal(results[2].result.records[0].id, oldRecord.id);
        assert.equal(results[2].result.records[0].sourceTransactionId, oldRecord.sourceTransactionId);
        assert.equal(results[2].result.records[0].text, oldRecord.text);
        assert.equal(results[3].result.records.length, 1);
        assert.equal(results[3].result.records[0].sourceTransactionId, 'tx:ledger-completion');
        assert.equal(results[3].result.records[0].text, completionRecord.text);
        return { kind: 'finish', presentation: 'The patron remembers the ledger and the amulet.' };
      }
    ]);
    const queried = await bridge.post('/gm/dm-turn', {
      session: state, action: 'What happened to the ledger and the amulet?', transactionId: 'tx:ledger-follow-up',
      worldKey: 'fixture-world', runtimeContext,
      configuration: { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'low' }
    });
    assert.equal(queried.status, 200, JSON.stringify(queried.body));
    assert.equal(queried.body.ok, true);
  });
});

test('a real 81-record archive survives the 80-record checkpoint projection and is available to a later DM query', async () => {
  await withBridge(async bridge => {
    const previous = legacySession('save-ledger-history');
    previous.revision = 80;
    previous.turn = 80;
    // Seed 80 retained fixture records and one new record; this does not simulate 81 GM turns.
    previous.narrative.records = Array.from({ length: 80 }, (_, index) => ({
      id: 'record:history:' + index, turn: index, kind: 'turn', action: 'Speak with the patron.',
      text: index === 0 ? 'The patron promised to meet at dawn.' : 'The party spent another day on the road.',
      primaryText: index === 0 ? 'The patron promised to meet at dawn.' : 'The party spent another day on the road.',
      blocks: [], sourceTransactionId: 'tx:history:' + index, stateRevision: index, createdAt: timestamp
    }));
    previous.canon.facts.push({
      id: 'fact:patron-secret', text: 'Only the patron knows the hidden mint.', status: 'active',
      sourceRefs: ['record:history:0'], relatedRefs: [patronId], createdTurn: 0,
      visibility: 'private', knownToActorIds: [patronId]
    });
    const candidate = structuredClone(previous);
    candidate.revision = 81;
    candidate.turn = 81;
    candidate.narrative.records = [...previous.narrative.records, {
      id: 'record:history:80', turn: 81, kind: 'turn', action: 'Continue the journey.',
      text: 'The party arrives at the harbor.', primaryText: 'The party arrives at the harbor.',
      blocks: [], sourceTransactionId: 'tx:history:80', stateRevision: 81, createdAt: timestamp
    }].slice(-80);
    const prepared = history.prepareHistorySegment(previous, candidate, { transactionId: 'tx:history:80' });
    assert.equal(prepared.segment.recordUpserts.length, 81);
    assert.equal(prepared.descriptor.recordCount, 81);
    prepareNarrativeHistory(bridge.savesRoot, previous.sessionId, prepared.segment);
    candidate.narrative.history = prepared.descriptor;
    const reopened = saveAndReopen(bridge.savesRoot, candidate);
    assert.equal(reopened.narrative.records.length, 80);
    assert.ok(!reopened.narrative.records.some(record => record.id === 'record:history:0'));
    const visible = viewer => history.selectVisibleFacts(reopened.canon.facts, viewer);
    assert.ok(visible({ viewer: 'dm' }).some(fact => fact.id === 'fact:patron-secret'));
    assert.ok(visible({ viewer: 'actor', actorId: patronId }).some(fact => fact.id === 'fact:patron-secret'));
    assert.ok(!visible({ viewer: 'actor', actorId: companionId }).some(fact => fact.id === 'fact:patron-secret'));
    assert.ok(!visible({ viewer: 'player', actorId: reopened.player.id }).some(fact => fact.id === 'fact:patron-secret'));

    bridge.setScript([
      { kind: 'query', queries: [{ kind: 'history', id: 'record:history:0' }] },
      messages => {
        const result = JSON.parse(messages.at(-1).content).queryResults[0];
        assert.equal(result.error, undefined, JSON.stringify(result.error));
        assert.equal(result.result.records.length, 1);
        assert.equal(result.result.records[0].id, 'record:history:0');
        assert.equal(result.result.records[0].text, 'The patron promised to meet at dawn.');
        assert.equal(result.result.records[0].sourceTransactionId, 'tx:history:0');
        return { kind: 'finish', presentation: 'The patron recalls the promise to meet at dawn.' };
      }
    ]);
    const response = await bridge.post('/gm/dm-turn', {
      session: reopened, action: 'What did the patron promise?', transactionId: 'tx:history-query',
      worldKey: 'fixture-world', runtimeContext,
      configuration: { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'low' }
    });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.ok, true);
  });
});
