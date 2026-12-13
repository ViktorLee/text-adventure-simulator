import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createAiBridge } from '../scripts/ai-bridge.mjs';

const require = createRequire(import.meta.url);
const gm = require('../src/gm-runtime.js');
const facade = require('../src/session-runtime.js');
const sessionV2 = require('../src/runtime/session-v2.js');
const reducer = require('../src/runtime/state-reducer.js');
const resolver = require('../src/runtime/rule-resolver.js');
const controllerRuntime = require('../src/runtime/turn-controller.js');
const now = '2026-09-14T01:00:00Z';
const prose = 'A brass key lies beside the ledger.';
const draft = (text, id = 'b1') => ({ blocks: [{ id, type: 'narration', text }] });
const assessment = (overrides = {}) => ({
  status: 'allowed', consequenceFamily: 'utility',
  normalizedIntent: { action: 'acquire-item', execution: 'execute' },
  targetRefs: [], missingFacts: [], reason: 'Acquire the single ordinary key.', ...overrides
});
const metadata = (overrides = {}) => ({
  sourceRecordId: 'record:tx:source', sourceBlockId: 'b1',
  sourceQuote: 'brass key', itemName: 'Brass Key', ...overrides
});
function fresh() {
  return facade.createSessionV2({
    sessionId: 'session:soft-prop', timestamp: now,
    worldRef: { id: 'world:soft-prop', title: 'Soft props', version: '1', hash: 'fixture', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', gameIntensity: 'standard' },
    player: { id: 'hero', name: 'Hero', resources: [], inventory: [], equipment: [], statuses: [], abilities: [],
      skills: [{ id: 'skill:notice', name: 'Notice', modifier: 20 }] },
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a' },
    scene: { areaId: 'area:a', actorInstanceIds: [] }
  });
}
function observe(live, blocks = draft(prose).blocks, transactionId = 'tx:source') {
  const tx = gm.beginTurnV2(live, { action: 'Look at the desk.', transactionId, now,
    actionAssessment: assessment({ consequenceFamily: 'narrative-only', normalizedIntent: { action: 'observe', execution: 'execute' } }),
    agencyByAssessment: [[]] }, facade, {});
  return gm.stageTurnV2(tx, { draft: { blocks } }, facade, live).nextSession;
}
const sourceSession = () => observe(fresh());
function request(live) {
  return gm.buildActionAdjudicationRequestV2(live, { action: 'I pick up the brass key.', transactionId: 'tx:pickup' }, {});
}
function pickup(live, candidate = metadata(), assessed = assessment(), options = {}, runtimeContext = {}) {
  return gm.beginTurnV2(live, {
    action: 'I pick up the brass key.', transactionId: 'tx:pickup', now,
    actionAssessment: assessed, agencyByAssessment: assessed.attempts ? assessed.attempts.map(() => []) : [[]],
    softItemAcquisitionByAssessment: Array.isArray(candidate) ? candidate : [candidate], ...options
  }, facade, runtimeContext);
}
const grants = tx => tx.resolution.approvedOps.filter(op => op.kind === 'inventory.grant');
const commit = (live, tx) => gm.stageTurnV2(tx, { draft: draft('Hero picks up the brass key.', 'picked') }, facade, live);
const invalidEvidence = error => error.code === 'action-assessment-schema-invalid' && error.recoverable === true;

test('A/J/K real HTTP provider -> stripped sidecar -> Runtime -> Resolver -> Reducer -> reload -> committed Retry', async () => {
  const live = sourceSession();
  assert.deepEqual(live.player.inventory, []);
  const input = request(live);
  assert.deepEqual(input.authoritativeContext.softPropSources, [{
    sourceRecordId: 'record:tx:source', sourceBlockId: 'b1', sourceTurn: 1, text: prose,
    locationId: 'location:a', areaId: 'area:a'
  }]);
  let calls = 0;
  const provider = { ...assessment(), agencyClasses: [], softItemAcquisition: metadata() };
  const bridge = createAiBridge({ port: 0, adjudicate: async () => { calls++; return { assessment: provider }; } });
  const address = await bridge.listen();
  try {
    const response = await fetch('http://' + address.host + ':' + address.port + '/gm/action-assessment', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request: input })
    });
    assert.equal(response.status, 200, await response.clone().text());
    const result = await response.json();
    assert.deepEqual(result.softItemAcquisitionByAssessment, [metadata()]);
    assert.equal(Object.hasOwn(result.assessment, 'softItemAcquisition'), false);
    assert.doesNotMatch(JSON.stringify(result.audit), /softItemAcquisition|sourceQuote/);
    // Same explicit fields passed by the production App (not an opaque response).
    const tx = gm.beginTurnV2(live, {
      action: input.playerAction, transactionId: input.transactionId, now,
      actionAssessment: result.assessment, agencyByAssessment: result.agencyByAssessment,
      softItemAcquisitionByAssessment: result.softItemAcquisitionByAssessment,
      actionAdjudicationAudit: result.audit, actionBindingRefs: input.bindingRefs
    }, facade, {});
    assert.equal(grants(tx).length, 1);
    const op = grants(tx)[0];
    assert.equal(op.source, 'rule');
    assert.ok(op.evidenceRefs.includes(tx.resolution.actionSet.primaryAttemptId));
    assert.equal(tx.resolution.actionSet.attempts[0].resolution.approvedOps[0].opId, op.opId);
    assert.ok(tx.plan.narrativeBrief.fixedResolution.approvedOps.some(entry => entry.opId === op.opId));
    const staged = commit(live, tx);
    gm.preflightTurnV2(live, staged);
    assert.equal(staged.appliedOps.filter(entry => entry.kind === 'inventory.grant').length, 1);
    const stack = staged.nextSession.player.inventory[0];
    assert.equal(staged.nextSession.player.inventory.length, 1);
    assert.deepEqual(stack, {
      itemTemplateId: 'item:soft-prop:%5B%22record%3Atx%3Asource%22%2C%22b1%22%2C2%2C11%5D',
      stackId: 'stack:soft-prop:%5B%22record%3Atx%3Asource%22%2C%22b1%22%2C2%2C11%5D',
      name: 'Brass Key', quantity: 1,
      data: { provenance: { kind: 'soft-narrative-prop', sourceRecordId: 'record:tx:source',
        sourceBlockId: 'b1', sourceTurn: 1, sourceQuote: 'brass key', sourceSpan: { start: 2, end: 11 },
        locationId: 'location:a', areaId: 'area:a', acquisitionTransactionId: 'tx:pickup' } }
    });
    const reloaded = sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(staged.nextSession)));
    assert.equal(sessionV2.validateSessionV2(reloaded).ok, true);
    assert.deepEqual(reloaded.player.inventory, [stack]);
    assert.doesNotMatch(JSON.stringify(reloaded), /softItemAcquisitionByAssessment|softItemAcquisition"/);
    assert.equal(request(reloaded).authoritativeContext.entities.filter(entity => entity.kind === 'item').some(item => Object.hasOwn(item, 'description')), false);
    const retry = gm.buildCommittedNarrativeRetryV2(reloaded);
    const retried = gm.stageCommittedNarrativeRetryV2(reloaded, retry, { draft: draft('Hero holds the brass key.', 'retry') }, now);
    assert.deepEqual(retried.nextSession.player, reloaded.player);
    assert.deepEqual(retried.appliedOps, []);
    assert.deepEqual(retried.nextSession.narrative.records.at(-1).settlements, reloaded.narrative.records.at(-1).settlements);
    assert.equal(calls, 1);
    assert.equal(provider.softItemAcquisition.sourceQuote, 'brass key');
  } finally { await bridge.close(); }
});

test('live app uses the DM decision for object transfers and does not replay the legacy acquisition sidecar', () => {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const start = app.indexOf('const directed = await requestGmDmTurn(');
  const flow = app.slice(start, app.indexOf('transaction.plan.triggerRequestOptions = triggerRequestOptions;', start));
  assert.match(flow, /gmRuntime\.beginDmTurnV2\(session,\s*\{[^}]*dmDecision:\s*directed\.decision/);
  assert.doesNotMatch(flow, /softItemAcquisitionByAssessment/);
});

for (const [name, change] of [
  ['missing record', () => metadata({ sourceRecordId: 'record:absent' })],
  ['missing block', () => metadata({ sourceBlockId: 'absent' })],
  ['wrong quote', () => metadata({ sourceQuote: 'red gem', itemName: 'Red Gem' })],
  ['ungrounded name', () => metadata({ itemName: 'Magic Sword' })],
  ['extra mechanics', () => ({ ...metadata(), damage: 9 })],
  ['wrong type', () => ({ ...metadata(), sourceQuote: 1 })],
  ['blank quote', () => metadata({ sourceQuote: ' ', itemName: ' ' })]
]) test('B Runtime independently rejects ' + name, () => {
  assert.throws(() => pickup(sourceSession(), change()), invalidEvidence);
});
test('B narration-only sources, exact live text, audit continuity, and bounds fail closed', () => {
  for (const alter of [
    live => { live.narrative.records[0].blocks[0].type = 'dialogue'; },
    live => { live.narrative.records[0].blocks.push({ ...live.narrative.records[0].blocks[0] }); },
    live => { live.transactions.auditRecords = []; },
    live => { live.revision += 1; },
    live => { live.narrative.records[0].narrativeRetrySnapshot.plan.narrativeBrief.scene.areaId = 'area:other'; },
    live => { live.narrative.records[0].blocks[0].text += ' '.repeat(601); }
  ]) {
    const live = sourceSession(); alter(live);
    assert.deepEqual(request(live).authoritativeContext.softPropSources, []);
    assert.throws(() => pickup(live), invalidEvidence);
  }
});
test('C current-turn invention cannot bootstrap authority; narration mention creates no Inventory', () => {
  const live = fresh();
  assert.deepEqual(request(live).authoritativeContext.softPropSources, []);
  assert.throws(() => pickup(live), invalidEvidence);
  const tx = pickup(live, null);
  assert.deepEqual(grants(tx), []);
  const saved = gm.stageTurnV2(tx, { draft: draft('A red gem glints on the desk.') }, facade, live).nextSession;
  assert.deepEqual(saved.player.inventory, []);
});
test('D ambiguous duplicate quotes and same-name blocks cannot arbitrarily promote', () => {
  for (const blocks of [
    draft('A brass key lies here; another brass key lies there.').blocks,
    [...draft(prose).blocks, ...draft('A brass key lies by the door.', 'b2').blocks],
    [...draft(prose).blocks, ...draft('A Brass Key lies by the door.', 'b2').blocks]
  ]) {
    const live = observe(fresh(), blocks);
    assert.throws(() => pickup(live), invalidEvidence);
  }
});
for (const execution of ['consideration', 'hypothetical', 'refrain']) {
  test('E no grant for non-positive execution ' + execution, () => {
    const tx = pickup(sourceSession(), metadata(), assessment({ normalizedIntent: { action: 'acquire-item', execution } }));
    assert.deepEqual(grants(tx), []);
  });
}
for (const status of ['blocked', 'clarification-required']) {
  test('E no grant from original ' + status + ' metadata', () => {
    assert.deepEqual(grants(pickup(sourceSession(), metadata(), assessment({ status }))), []);
  });
}
const checked = () => assessment({ status: 'check-required', checkSpec: { kind: 'acquire-item', targetId: 'area:a', skillId: 'skill:notice', difficulty: 12 } });
test('F checked acquisition grants only on its own final success, never failure or partial', () => {
  const found = new Set();
  for (let i = 0; i < 100 && found.size < 3; i++) {
    const live = sourceSession();
    live.player.skills[0].modifier = i % 2 ? -100 : 0;
    const tx = pickup(live, metadata(), checked(), { transactionId: 'tx:check:' + i });
    const outcome = tx.resolution.checks[0]?.outcome;
    assert.ok(outcome, JSON.stringify(tx.resolution));
    if (['success', 'critical-success'].includes(outcome)) {
      found.add('success'); assert.equal(grants(tx).length, 1);
    } else {
      found.add(outcome === 'partial' ? 'partial' : 'failure'); assert.equal(grants(tx).length, 0);
    }
    assert.deepEqual(live.player.inventory, []);
  }
  assert.deepEqual([...found].sort(), ['failure', 'partial', 'success']);
});
test('G compound final retained Attempt owns the grant and unexecuted tails do not grant', () => {
  const live = sourceSession();
  const first = assessment({ consequenceFamily: 'narrative-only', normalizedIntent: { action: 'observe', execution: 'execute' } });
  const tx = pickup(live, [null, metadata()], { attempts: [first, assessment()] });
  assert.equal(grants(tx).length, 1);
  assert.ok(grants(tx)[0].evidenceRefs.includes('tx:pickup:attempt:2'));
  assert.deepEqual(tx.resolution.actionSet.attempts[0].resolution.approvedOps, []);
  assert.equal(tx.resolution.actionSet.attempts[1].resolution.approvedOps.filter(op => op.kind === 'inventory.grant').length, 1);
  live.player.skills[0].modifier = -100;
  let failed;
  for (let i = 0; i < 10; i++) {
    const candidate = pickup(live, [null, metadata()], { attempts: [checked(), assessment()] }, { transactionId: 'tx:early:' + i });
    if (candidate.resolution.actionSet.attempts.length === 1) { failed = candidate; break; }
  }
  assert.ok(failed);
  assert.deepEqual(grants(failed), []);
});
test('H NPC/world attempt cannot consume soft Player acquisition authority', () => {
  const live = sourceSession();
  const tx = pickup(live);
  live.actorInstances.push({ instanceId: 'actor:other', templateId: 'npc:other', name: 'Other', presence: 'present',
    locationId: 'location:a', areaId: 'area:a', hardFacts: [], capabilities: {}, resources: [], skills: [],
    statuses: [], relationships: {}, knowledge: [] });
  const direct = resolver.resolveTurn(live, { rawText: 'Take key.', kind: 'free-action', actorId: 'actor:other', targetIds: [], parameters: {}, confidence: 1 }, {
    transactionId: 'tx:npc', actionAssessment: assessment(), adjudicated: true,
    softPropAcquisition: { ...grants(tx)[0], opId: undefined, kind: undefined, source: undefined }
  });
  assert.equal(direct.approvedOps.some(op => op.kind === 'inventory.grant'), false);
});
test('I deterministic planning, restaging, duplicate metadata and Reducer replay do not double grant', () => {
  const live = sourceSession();
  const tx = pickup(live);
  assert.deepEqual(grants(pickup(live)), grants(tx));
  assert.deepEqual(commit(live, tx).nextSession.player.inventory, commit(live, tx).nextSession.player.inventory);
  const duplicate = pickup(live, [metadata(), metadata()], { attempts: [assessment(), assessment()] });
  assert.equal(grants(duplicate).length, 1);
  const once = reducer.applyStateOps(live, grants(tx), { transactionId: tx.id, timestamp: now });
  assert.equal(once.ok, true);
  const replay = reducer.applyStateOps(once.session, grants(tx), { transactionId: tx.id, timestamp: now });
  assert.equal(replay.ok, true);
  assert.deepEqual(replay.session.player.inventory, once.session.player.inventory);
  const anotherOp = { ...grants(tx)[0], opId: 'op:duplicate' };
  const duplicateOp = reducer.applyStateOps(once.session, [anotherOp], { transactionId: 'tx:duplicate', timestamp: now });
  assert.equal(duplicateOp.ok, false);
  assert.ok(duplicateOp.errors.some(error => error.code === 'soft-prop-already-acquired'));
  const saved = commit(live, tx).nextSession;
  const newer = metadata({ sourceRecordId: 'record:tx:pickup', sourceBlockId: 'picked' });
  assert.deepEqual(grants(pickup(saved, newer, assessment(), { transactionId: 'tx:again' })), []);
  assert.equal(saved.player.inventory[0].quantity, 1);
});
test('I save failure -> JSON recovery -> retry saves the staged grant once without replanning/narration', async () => {
  let live = sourceSession(), disk = structuredClone(live), canSave = false, plans = 0, narrations = 0;
  const adapters = {
    sessionId: live.sessionId, transactionId: 'tx:pickup', kind: 'turn', baseRevision: live.revision,
    isCurrent: () => true,
    plan: () => { plans++; return pickup(live); },
    narrate: () => { narrations++; return { draft: draft('Hero picks up the brass key.', 'picked') }; },
    validate: (tx, result) => gm.stageTurnV2(tx, result, facade, live),
    preflight: staged => gm.preflightTurnV2(live, staged),
    present: () => () => {},
    persist: candidate => { if (!canSave) throw new Error('fixture disk full'); const old = disk; disk = structuredClone(candidate); return () => { disk = old; }; },
    apply: candidate => { live = structuredClone(candidate); },
    snapshot: () => structuredClone(live), restore: value => { live = value; }
  };
  const controller = controllerRuntime.createTurnController();
  assert.equal((await controller.execute(adapters)).status, 'recoverable-save-error');
  assert.deepEqual(live.player.inventory, []);
  assert.deepEqual(disk.player.inventory, []);
  const recovery = JSON.parse(JSON.stringify(controller.getRecovery(live.sessionId)));
  assert.equal(recovery.staged.nextSession.player.inventory.length, 1);
  const restored = controllerRuntime.createTurnController();
  assert.equal(restored.restoreRecovery(recovery, adapters), true);
  canSave = true;
  assert.equal((await restored.retrySave(live.sessionId)).status, 'committed');
  assert.equal(plans, 1); assert.equal(narrations, 1);
  assert.equal(live.player.inventory.length, 1); assert.equal(live.player.inventory[0].quantity, 1);
  assert.deepEqual(disk.player.inventory, live.player.inventory);
});
test('L source committed Retry uses current record text and invalidates stale quotes', () => {
  const live = sourceSession();
  for (const replacement of [prose, 'The ledger lies alone on the desk.']) {
    const retried = gm.stageCommittedNarrativeRetryV2(live, gm.buildCommittedNarrativeRetryV2(live),
      { draft: draft(replacement) }, now).nextSession;
    if (replacement === prose) assert.equal(grants(pickup(retried)).length, 1);
    else assert.throws(() => pickup(retried), invalidEvidence);
    assert.deepEqual(retried.player.inventory, []);
  }
});
test('M movement away and back, including same Location area changes, invalidates source', () => {
  let live = sourceSession();
  for (const [i, areaId] of ['area:b', 'area:a'].entries()) {
    const moved = reducer.applyStateOps(live, [{
      opId: 'move:' + i, kind: 'player.move', source: 'rule', reason: 'Move.', evidenceRefs: [],
      locationId: 'location:a', areaId
    }], { transactionId: 'tx:move:' + i, timestamp: now });
    assert.equal(moved.ok, true, JSON.stringify(moved.errors));
    live = moved.session;
    assert.deepEqual(request(live).authoritativeContext.softPropSources, []);
    assert.throws(() => pickup(live), invalidEvidence);
  }
});
test('latest-record limitation never searches older records or movement-turn prose', () => {
  const old = sourceSession();
  const later = observe(old, draft('Dust floats in the light.', 'later').blocks, 'tx:later');
  assert.throws(() => pickup(later), invalidEvidence);
  const scene = sourceSession();
  scene.transactions.auditRecords[0].ops = [{ opId: 'move:source', kind: 'player.move' }];
  scene.transactions.auditRecords[0].opIds = ['move:source'];
  assert.deepEqual(request(scene).authoritativeContext.softPropSources, []);
});
test('N formal controlled item transfer wins over a same-source soft proposal', () => {
  const live = sourceSession();
  const actor = { instanceId: 'actor:keeper', templateId: 'npc:keeper', name: 'Keeper', presence: 'present',
    locationId: 'location:a', areaId: 'area:a', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [], statuses: [], relationships: {}, knowledge: [],
    controlledItems: { key: { itemTypeId: 'item:key', name: 'Brass Key', quantity: 1 } } };
  live.actorInstances = [actor]; live.scene.actorInstanceIds = [actor.instanceId];
  live.scene.actorInteractionModes = { [actor.instanceId]: 'present' };
  const assessed = checked();
  assessed.targetRefs = [{ id: actor.instanceId, kind: 'actor' }];
  assessed.itemRefs = [{ id: sessionV2.controlledItemAuthorityId(actor.instanceId, 'key'), kind: 'item' }];
  assessed.checkSpec.targetId = actor.instanceId;
  let tx;
  for (let i = 0; i < 10; i++) {
    const candidate = pickup(live, metadata(), assessed, { transactionId: 'tx:controlled:' + i });
    if (candidate.resolution.approvedOps.some(op => op.kind === 'controlled-item.transfer')) { tx = candidate; break; }
  }
  assert.ok(tx); assert.equal(grants(tx).length, 0);
  const applied = reducer.applyStateOps(live, tx.resolution.approvedOps, { transactionId: tx.id, timestamp: now, checks: tx.resolution.checks });
  assert.equal(applied.ok, true);
  assert.equal(applied.session.player.inventory.length, 1);
  assert.equal(applied.session.player.inventory[0].itemTemplateId, 'item:key');
});
test('formal Inventory/equipment prevents a soft duplicate without name-based merging', () => {
  const live = sourceSession();
  live.player.inventory.push({ stackId: 'stack:authored', itemTemplateId: 'item:authored', name: 'Brass Key', quantity: 1 });
  live.player.equipment.push({ stackId: 'stack:authored', slotId: null, equippedAt: now });
  assert.deepEqual(grants(pickup(live)), []);
  assert.deepEqual(live.player.inventory.map(item => [item.stackId, item.quantity]), [['stack:authored', 1]]);
});
test('independent exact source identities with the same visible name do not collide', () => {
  const first = sourceSession();
  const second = observe(fresh(), draft(prose).blocks, 'tx:source:other');
  const one = grants(pickup(first))[0];
  const two = grants(pickup(second, metadata({ sourceRecordId: 'record:tx:source:other' })))[0];
  assert.equal(one.name, two.name);
  assert.notEqual(one.itemTemplateId, two.itemTemplateId);
  assert.notEqual(one.stackId, two.stackId);
});

test('I overlapping aliases identify one mention while disjoint props in the same block stay independent', () => {
  const live = observe(fresh(), draft('A brass key lies beside a wooden cup.').blocks);
  const alias = metadata({ sourceQuote: 'key', itemName: 'Key' });
  const duplicate = pickup(live, [metadata(), alias], { attempts: [assessment(), assessment()] });
  assert.equal(grants(duplicate).length, 1);
  const cup = metadata({ sourceQuote: 'wooden cup', itemName: 'Wooden Cup' });
  const distinct = pickup(live, [metadata(), cup], { attempts: [assessment(), assessment()] });
  assert.equal(grants(distinct).length, 2);
  assert.notEqual(grants(distinct)[0].stackId, grants(distinct)[1].stackId);
  const applied = reducer.applyStateOps(live, distinct.resolution.approvedOps, { transactionId: distinct.id, timestamp: now });
  assert.equal(applied.ok, true);
  assert.deepEqual(applied.session.player.inventory.map(item => item.quantity), [1, 1]);
  const first = reducer.applyStateOps(live, grants(duplicate), { transactionId: 'tx:first', timestamp: now });
  const overlap = { ...grants(duplicate)[0], opId: 'op:alias', stackId: 'stack:alias', itemTemplateId: 'item:alias',
    data: { provenance: { ...grants(duplicate)[0].data.provenance, sourceQuote: 'key', sourceSpan: { start: 8, end: 11 } } } };
  const second = reducer.applyStateOps(first.session, [overlap], { transactionId: 'tx:alias', timestamp: now });
  assert.equal(second.ok, false);
  assert.equal(second.errors[0].code, 'soft-prop-already-acquired');
});
test('quantity above one and material missing facts never authorize promotion', () => {
  const live = sourceSession();
  for (const override of [
    { normalizedIntent: { action: 'acquire-item', execution: 'execute', quantity: 2 } },
    { normalizedIntent: { action: 'acquire-item', execution: 'execute', amount: 2 } },
    { missingFacts: ['The prop is inaccessible.'] }
  ]) assert.deepEqual(grants(pickup(live, metadata(), assessment(override))), []);
});
test('B Bridge rejects non-contract action casing and structured speaker candidates', async () => {
  const live = sourceSession(), input = request(live);
  let provider = { ...assessment(), agencyClasses: [], softItemAcquisition: metadata() };
  const bridge = createAiBridge({ port: 0, adjudicate: async () => ({ assessment: provider }) });
  const address = await bridge.listen();
  const post = () => fetch('http://' + address.host + ':' + address.port + '/gm/action-assessment', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request: input })
  });
  try {
    for (const normalizedIntent of [
      { action: 'ACQUIRE-ITEM', execution: 'execute' }, { action: 'acquire-item', execution: 'EXECUTE' }
    ]) {
      provider = { ...assessment({ normalizedIntent }), agencyClasses: [], softItemAcquisition: metadata() };
      const result = await post(); assert.equal(result.status, 422);
      assert.equal((await result.json()).code, 'action-assessment-schema-invalid');
    }
    provider = { ...assessment(), agencyClasses: [], softItemAcquisition: metadata() };
    input.authoritativeContext.softPropSources[0].speakerId = 'actor@1';
    assert.equal((await post()).status, 422);
  } finally { await bridge.close(); }
});
test('H final World Agency keeps the retained Player grant and grants nothing for NPC attempts', () => {
  const live = sourceSession();
  live.player.resources = [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 20, min: 0, max: 20 }];
  live.actorInstances = [{
    instanceId: 'actor:other', templateId: 'npc:other', name: 'Other', presence: 'present',
    locationId: 'location:a', areaId: 'area:a', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'npc:hp', name: 'Health', resourceRole: 'health', current: 10, min: 0, max: 10 }],
    statuses: [], relationships: {}, knowledge: []
  }];
  live.scene.actorInstanceIds = ['actor:other']; live.scene.actorInteractionModes = { 'actor:other': 'present' };
  const tx = pickup(live, metadata(), assessment(), { deferWorldAgencyPlanning: true });
  gm.applyWorldAgencyPlanV2(tx, live, { npcAction: {
    actorRef: 'actor:other', kind: 'attack', targetRefs: [{ id: live.player.id, kind: 'actor' }], method: 'Strike the Player.'
  } }, {});
  const attempts = tx.resolution.actionSet.attempts;
  assert.equal(attempts.length, 2);
  assert.equal(grants(tx).length, 1);
  assert.equal(attempts[0].resolution.approvedOps.filter(op => op.kind === 'inventory.grant').length, 1);
  assert.equal(attempts[1].resolution.approvedOps.some(op => op.kind === 'inventory.grant'), false);
  assert.ok(grants(tx)[0].evidenceRefs.includes(attempts[0].attemptId));
});

for (const ruleKey of ['acquire-item', 'area:a']) {
  test('F existing formal check at ' + ruleKey + ' cannot be bypassed by an allowed soft pickup', () => {
    const live = sourceSession();
    live.player.skills[0].modifier = -100;
    const rule = { id: 'rule:pickup', kind: 'acquire-item', targetId: 'area:a', skillId: 'skill:notice', difficulty: 1000 };
    let failure;
    for (let i = 0; i < 10; i++) {
      const tx = pickup(live, metadata(), assessment(), { transactionId: 'tx:formal-check:' + i },
        { resolverContext: { checkRules: { [ruleKey]: rule } } });
      assert.equal(tx.resolution.checks.length, 1);
      assert.equal(tx.resolution.checks[0].difficulty, 1000);
      if (!['success', 'critical-success'].includes(tx.resolution.checks[0].outcome)) { failure = tx; break; }
    }
    assert.ok(failure);
    assert.deepEqual(grants(failure), []);
    assert.deepEqual(commit(live, failure).nextSession.player.inventory, []);
  });
}

for (const sourceQuote of ['Brass Key', 'brass key']) {
  test('HS-06 same-block case-variant Runtime rejects exact selection ' + sourceQuote, () => {
    const live = observe(fresh(), draft('A Brass Key lies here; another brass key lies there.').blocks);
    const before = structuredClone(live);
    assert.throws(() => pickup(live, metadata({ sourceQuote })), invalidEvidence);
    assert.deepEqual(live, before);
    assert.deepEqual(live.player.inventory, []);
  });
}
test('HS-06 unique uppercase source preserves exact quote, span and Inventory identity', () => {
  const live = observe(fresh(), draft('A BRASS KEY lies beside the ledger.').blocks);
  const tx = pickup(live, metadata({ sourceQuote: 'BRASS KEY' }));
  assert.equal(grants(tx).length, 1);
  const stack = commit(live, tx).nextSession.player.inventory[0];
  assert.equal(stack.quantity, 1);
  assert.equal(stack.name, 'Brass Key');
  assert.equal(stack.data.provenance.sourceQuote, 'BRASS KEY');
  assert.deepEqual(stack.data.provenance.sourceSpan, { start: 2, end: 11 });
  const original = grants(pickup(sourceSession()))[0];
  assert.equal(stack.stackId, original.stackId);
  assert.equal(stack.itemTemplateId, original.itemTemplateId);
  assert.throws(() => pickup(live, metadata()), invalidEvidence);
});

function registerProps(live = fresh(), proposals = [{
  ref: 'key', name: 'Brass Key', sourceBlockId: 'b1', currentScene: true, description: 'A worn brass key.'
}], blocks = draft(prose).blocks) {
  const tx = gm.beginTurnV2(live, { action: 'Look around.', transactionId: 'tx:props', now,
    actionAssessment: assessment({ consequenceFamily: 'narrative-only', normalizedIntent: { action: 'observe', execution: 'execute' } }),
    agencyByAssessment: [[]] }, facade, {});
  return gm.stageTurnV2(tx, { draft: { blocks, softPropProposals: proposals } }, facade, live).nextSession;
}
test('Lazy props persist identity across later narration and promote detailed appearance with one Assessment', async () => {
  let live = registerProps();
  const prop = live.softProps[0];
  assert.equal(live.player.inventory.length, 0);
  live = observe(live, draft('The afternoon passes quietly.').blocks, 'tx:later');
  const input = request(live);
  assert.equal(input.authoritativeContext.softProps[0].id, prop.id);
  let calls = 0;
  const bridge = createAiBridge({ port: 0, adjudicate: async () => {
    calls++; return { assessment: { ...assessment(), agencyClasses: [],
      softItemAcquisition: { softPropId: prop.id, description: 'A small brass key, its bow polished smooth by use.' } } };
  } });
  const address = await bridge.listen();
  try {
    const response = await fetch('http://' + address.host + ':' + address.port + '/gm/action-assessment', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request: input })
    });
    assert.equal(response.status, 200, await response.clone().text());
    const result = await response.json();
    const tx = pickup(live, result.softItemAcquisitionByAssessment, result.assessment);
    const saved = commit(live, tx).nextSession;
    const stack = saved.player.inventory[0];
    assert.equal(stack.data.description, 'A small brass key, its bow polished smooth by use.');
    assert.equal(stack.data.provenance.softPropId, prop.id);
    assert.equal(saved.softProps[0].acquisitionTransactionId, 'tx:pickup');
    assert.equal(calls, 1);
    assert.deepEqual(sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(saved))).softProps, saved.softProps);
    assert.equal(sessionV2.validateSessionV2(saved).ok, true);
  } finally { await bridge.close(); }
});
test('Lazy prop optional metadata preserves prose and minimal usable acquisition', () => {
  assert.equal((observe(fresh()).softProps || []).length, 0);
  for (const bad of [null, {}, [{ ref: 'bad', name: 'Remote sword', sourceBlockId: 'b1', currentScene: false }]]) {
    const saved = registerProps(fresh(), bad);
    assert.equal(saved.narrative.records[0].text.includes('brass key'), true);
    assert.equal((saved.softProps || []).length, 0);
  }
  for (const description of [undefined, { malformed: true }, 'x'.repeat(601)]) {
    const live = registerProps();
    const tx = pickup(live, { softPropId: live.softProps[0].id, ...(description === undefined ? {} : { description }) });
    assert.equal(grants(tx).length, 1);
    assert.equal(grants(tx)[0].data.description, 'A worn brass key.');
    assert.equal(grants(tx)[0].data.effects, undefined);
  }
  const bare = registerProps(fresh(), [{ ref: 'key', name: 'Brass Key', sourceBlockId: 'b1', currentScene: true }]);
  assert.equal(grants(pickup(bare, { softPropId: bare.softProps[0].id }))[0].name, 'Brass Key');
});
test('Lazy props keep two different objects from one source block distinct', () => {
  let live = registerProps(fresh(), [
    { ref: 'key', name: 'Brass Key', sourceBlockId: 'b1', currentScene: true },
    { ref: 'coin', name: 'Iron Token', sourceBlockId: 'b1', currentScene: true }
  ], draft('A brass key and an iron token rest on the table.').blocks);
  const [key, token] = live.softProps;
  live = commit(live, pickup(live, { softPropId: key.id })).nextSession;
  const tokenTx = pickup(live, { softPropId: token.id }, assessment(), { transactionId: 'tx:token' });
  assert.equal(grants(tokenTx).length, 1);
  live = commit(live, tokenTx).nextSession;
  assert.deepEqual(live.player.inventory.map(item => item.name), ['Brass Key', 'Iron Token']);
});
test('Lazy prop location, retry and successful inventory guard prevent duplicate mint after consumption', () => {
  const source = registerProps();
  const prop = source.softProps[0];
  const tx = pickup(source, { softPropId: prop.id });
  const saved = commit(source, tx).nextSession;
  const retry = gm.stageCommittedNarrativeRetryV2(saved, gm.buildCommittedNarrativeRetryV2(saved), {
    draft: { ...draft('The key rests in Hero\'s hand.'), softPropProposals: [{ ref: 'other', name: 'Ruby', sourceBlockId: 'b1', currentScene: true }] }
  }, now).nextSession;
  assert.deepEqual(retry.softProps, saved.softProps);
  const stack = saved.player.inventory[0];
  const consumed = reducer.applyStateOps(saved, [{
    opId: 'consume:key', kind: 'inventory.adjust', source: 'rule', reason: 'Consume key.', evidenceRefs: [],
    actorId: 'hero', itemTemplateId: stack.itemTemplateId, quantityDelta: -1
  }], { transactionId: 'tx:consume', timestamp: now });
  assert.equal(consumed.ok, true, JSON.stringify(consumed.errors));
  assert.equal(consumed.session.player.inventory.length, 0);
  assert.deepEqual(grants(pickup(consumed.session, { softPropId: prop.id })), []);
  const replay = reducer.applyStateOps(consumed.session, [{ ...grants(tx)[0], opId: 'mint:again' }], { transactionId: 'tx:again', timestamp: now });
  assert.equal(replay.ok, false);
  assert.ok(replay.errors.some(error => error.code === 'soft-prop-already-acquired'));
  const elsewhere = structuredClone(source); elsewhere.locationState.currentAreaId = 'area:b';
  assert.equal(request(elsewhere).authoritativeContext.softProps.length, 0);
  assert.deepEqual(grants(pickup(elsewhere, { softPropId: prop.id })), []);
});
test('Lazy props ignore ambiguous duplicate proposals and preserve existing same-label identity', () => {
  const live = registerProps();
  const old = structuredClone(live.softProps);
  const tx = gm.beginTurnV2(live, { action: 'Observe again.', transactionId: 'tx:props-again', now,
    actionAssessment: assessment({ consequenceFamily: 'narrative-only', normalizedIntent: { action: 'observe', execution: 'execute' } }),
    agencyByAssessment: [[]] }, facade, {});
  const next = gm.stageTurnV2(tx, { draft: { ...draft(prose), softPropProposals: [
    { ref: 'new-key', name: 'Brass Key', sourceBlockId: 'b1', currentScene: true, description: 'Different description.' }
  ] } }, facade, live).nextSession;
  assert.deepEqual(next.softProps, old);
  const ambiguous = registerProps(fresh(), [
    { ref: 'a', name: 'Key', sourceBlockId: 'b1', currentScene: true },
    { ref: 'b', name: 'Key', sourceBlockId: 'b1', currentScene: true }
  ]);
  assert.equal((ambiguous.softProps || []).length, 0);
});

test('Lazy props support a simple Location without an Area', () => {
  const initial = fresh();
  initial.locationState.currentAreaId = '';
  initial.scene.areaId = '';
  const live = registerProps(initial);
  assert.equal(live.softProps[0].areaId, '');
  assert.equal(sessionV2.validateSessionV2(live).ok, true);
  const saved = commit(live, pickup(live, { softPropId: live.softProps[0].id })).nextSession;
  assert.equal(saved.player.inventory.length, 1);
});
