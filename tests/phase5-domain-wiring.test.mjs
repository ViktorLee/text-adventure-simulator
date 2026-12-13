import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sessionV2 = require('../src/runtime/session-v2.js');
const stateOps = require('../src/runtime/state-ops.js');
const reducer = require('../src/runtime/state-reducer.js');
const objects = require('../src/runtime/object-runtime.js');

const timestamp = '2026-11-02T00:00:00Z';
const metadata = (opId, kind, fields = {}) => ({
  opId, kind, source: 'system', reason: 'Directed domain wiring test', evidenceRefs: ['evidence:test'], ...fields
});

function fixture() {
  return sessionV2.createSessionV2({
    sessionId: 'session:domain', timestamp,
    worldRef: { id: 'world:test', title: 'World', version: '1', hash: 'hash:test', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en' },
    player: { id: 'player', name: 'Player', resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 10, max: 10 }] },
    actorInstances: [{
      instanceId: 'actor:one', templateId: 'npc:one', name: 'Companion', presence: 'present',
      locationId: 'location:start', areaId: 'area:start',
      resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 8, max: 8 }]
    }],
    party: { memberActorIds: ['actor:one'] },
    locationState: {
      currentLocationId: 'location:start', currentAreaId: 'area:start', visitedAreaIds: ['area:start'],
      discoveredLocationIds: ['location:start'], sessionAreaOverlays: { 'area:start': { name: 'Start', exits: [] } }
    },
    scene: { areaId: 'area:start', actorInstanceIds: ['actor:one'], unresolvedEventIds: [] },
    quests: [{
      id: 'quest:one', templateId: 'quest-template:one', title: 'Quest', mainObjective: 'Original objective',
      status: 'active', currentStepId: 'step:one', rewardApplied: false,
      steps: [{ id: 'step:one', title: 'First', status: 'active' }, { id: 'step:two', title: 'Second', status: 'locked' }],
      data: { questStatement: 'Original statement' }
    }],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

function apply(session, ops, transactionId, options = {}) {
  return reducer.applyStateOps(session, ops, { transactionId, timestamp, ...options });
}

test('object operations retain ownership and data through ground, actor and player', () => {
  const base = fixture();
  const create = metadata('object:create', 'object.create', {
    object: { objectId: 'object:one', name: 'Seal', quantity: 1, description: 'Marked', data: { custom: 'kept' } },
    owner: { kind: 'location', locationId: 'location:start', areaId: 'area:start' }
  });
  const made = apply(base, [create], 'tx:object-create');
  assert.equal(made.ok, true, JSON.stringify(made.errors));
  assert.equal(made.session.groundItems[0].data.description, 'Marked');
  const toActor = metadata('object:actor', 'object.transfer', {
    objectId: 'object:one', from: { kind: 'location', locationId: 'location:start', areaId: 'area:start' },
    to: { kind: 'actor', actorId: 'actor:one' }, quantity: 1
  });
  const held = apply(made.session, [toActor], 'tx:object-actor');
  assert.equal(held.ok, true, JSON.stringify(held.errors));
  const controlled = Object.values(held.session.actorInstances[0].controlledItems)[0];
  assert.deepEqual(controlled.data, { custom: 'kept', description: 'Marked', objectId: 'object:one' });
  const toPlayer = metadata('object:player', 'object.transfer', {
    objectId: 'object:one', from: { kind: 'actor', actorId: 'actor:one' }, to: { kind: 'player' }, quantity: 1
  });
  const acquired = apply(held.session, [toPlayer], 'tx:object-player');
  assert.equal(acquired.ok, true, JSON.stringify(acquired.errors));
  assert.equal(acquired.session.player.inventory[0].data.custom, 'kept');
  assert.equal(objects.findObject(acquired.session, 'object:one').owner.kind, 'player');
  assert.deepEqual(sessionV2.normalizeSessionV2(acquired.session).player.inventory[0].data, acquired.session.player.inventory[0].data);
  const invalid = apply(acquired.session, [{ ...toPlayer, opId: 'object:stale' }], 'tx:invalid-source');
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.session, acquired.session);
});

test('legacy controlled item transfer preserves object identity, metadata and description', () => {
  const base = fixture();
  base.actorInstances[0].controlledItems = {
    token: { itemTypeId: 'item:token', name: 'Token', quantity: 1, description: 'Engraved', data: { rarity: 'rare', objectId: 'object:token' } }
  };
  const transfer = metadata('legacy:transfer', 'controlled-item.transfer', {
    source: 'rule', sourceActorId: 'actor:one', controlledItemId: 'token', itemTemplateId: 'item:token', quantity: 1
  });
  const result = apply(base, [transfer], 'tx:legacy');
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.session.player.inventory[0].data, { rarity: 'rare', objectId: 'object:token', description: 'Engraved' });
});

test('world time, learning, new locations and stay duty survive normalization', () => {
  const base = fixture();
  const ops = [
    metadata('location', 'location.create', { location: { id: 'location:new', name: 'New', areas: [
      { id: 'area:new', name: 'New area', exits: [{ id: 'area:start' }] }
    ] } }),
    metadata('learn', 'actor.learn', { actorId: 'actor:one', entryKind: 'skill', entry: { id: 'skill:climb', name: 'Climb' }, sourceRefs: ['event:lesson'] }),
    metadata('stay', 'actor.stay', { actorId: 'actor:one', staying: true }),
    metadata('time:turn', 'time.advance', { amount: 4, unit: 'turn', actionOrder: 0 }),
    metadata('time:hours', 'time.advance', { amount: 2, unit: 'hour', actionOrder: 1 })
  ];
  const result = apply(base, ops, 'tx:continuity', { locationCatalog: [{ id: 'location:base', name: 'Base', areas: [{ id: 'area:base', name: 'Base', exits: [] }] }] });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.session.turn, base.turn);
  assert.deepEqual(result.session.worldClock, { elapsedMinutes: 120 });
  assert.equal(result.session.canon.events.length, 2);
  assert.deepEqual(result.session.actorInstances[0].skills[0].sourceRefs, ['event:lesson']);
  assert.equal(result.session.actorInstances[0].data.partyDuty, 'stay');
  assert.deepEqual(result.session.locationState.sessionLocations[0].areas[0].exits, [{ id: 'area:start' }]);
  assert.deepEqual(sessionV2.normalizeSessionV2(result.session).worldClock, result.session.worldClock);
  const moved = apply(result.session, [metadata('move', 'player.move', { locationId: 'location:new', areaId: 'area:new' })], 'tx:move');
  assert.equal(moved.ok, true, JSON.stringify(moved.errors));
  assert.equal(moved.session.actorInstances[0].areaId, 'area:start');
  const duplicate = apply(result.session, [{ ...ops[1], opId: 'learn:again' }], 'tx:learn-again');
  assert.equal(duplicate.ok, false);
  assert.deepEqual(duplicate.session, result.session);
});

test('ordered encounters validate each actor before consequences and schedule from the candidate', () => {
  const base = fixture();
  const started = apply(base, [metadata('start', 'encounter.start', { encounter: {
    id: 'encounter:one', participants: [{ actorId: 'player', side: 'player' }, { actorId: 'actor:one', side: 'opponent' }]
  } })], 'tx:start');
  assert.equal(started.ok, true, JSON.stringify(started.errors));
  const firstToken = started.session.encounter.actionToken;
  const secondToken = 'encounter%3Aone:1:1';
  const batch = [
    metadata('damage:player', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: -10, actionOrder: 0 }),
    metadata('advance:player', 'encounter.advance', { actorId: 'player', actionToken: firstToken, receipt: { action: 'risk' }, actionOrder: 0 }),
    metadata('damage:actor', 'resource.adjust', { actorId: 'actor:one', resourceId: 'hp', delta: -8, actionOrder: 1 }),
    metadata('advance:actor', 'encounter.advance', { actorId: 'actor:one', actionToken: secondToken, actionOrder: 1 })
  ];
  const result = apply(started.session, batch, 'tx:round');
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.session.player.resources[0].current, 0);
  assert.equal(result.session.actorInstances[0].resources[0].current, 0);
  assert.equal(result.session.encounter.round, 2);
  assert.equal(result.session.encounter.cursor, 2);
  assert.deepEqual(result.session.encounter.receipts.map(item => item.actorId), ['player', 'actor:one']);
  assert.deepEqual(sessionV2.normalizeSessionV2(result.session).encounter, result.session.encounter);
  const conflict = apply(started.session, [metadata('start:again', 'encounter.start', { encounter: {
    id: 'encounter:two', participants: [{ actorId: 'player', side: 'player' }, { actorId: 'actor:one', side: 'opponent' }]
  } })], 'tx:start-again');
  assert.equal(conflict.ok, false);
  assert.deepEqual(conflict.session, started.session);
  const ended = apply(started.session, [metadata('end', 'encounter.end', { outcome: 'escaped' })], 'tx:end');
  assert.equal(ended.ok, true, JSON.stringify(ended.errors));
  assert.equal(ended.session.encounter.outcome, 'escaped');
});

test('quest progress persists dynamic objective, explicit step outcomes and immutable original description', () => {
  const base = fixture();
  const update = metadata('quest:update', 'quest.update', {
    questId: 'quest:one', currentObjective: { id: 'step:new', title: 'A new lead' },
    completedStepIds: ['step:one'], skippedStepIds: ['step:two'],
    outcome: { text: 'Found the lead', sourceRefs: ['fact:lead'] },
    journal: { text: 'The search continues', sourceRefs: ['record:lead'] }
  });
  const result = apply(base, [update], 'tx:quest');
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const quest = result.session.quests[0];
  assert.equal(quest.mainObjective, 'Original objective');
  assert.equal(quest.data.questStatement, 'Original statement');
  assert.equal(quest.currentStepId, 'step:new');
  assert.deepEqual(quest.steps.map(step => step.status), ['completed', 'skipped', 'active']);
  assert.equal(quest.data.outcome.text, 'Found the lead');
  assert.equal(quest.data.journal.text, 'The search continues');
});

test('legacy ordering stays stable, ordered actions are grouped, and end-of-turn is last', () => {
  const ops = [
    metadata('later', 'resource.adjust', { actionOrder: 2 }),
    metadata('end', 'resource.adjust', { timing: 'end-of-turn', actionOrder: 0 }),
    metadata('first', 'quest.update', { actionOrder: 0 }),
    metadata('middle', 'resource.adjust', { actionOrder: 1 })
  ];
  assert.deepEqual(stateOps.sortStateOps(ops).map(op => op.opId), ['first', 'middle', 'later', 'end']);
});

test('legacy partial transfers split identity and never merge distinct objects', () => {
  const base = fixture();
  base.actorInstances[0].controlledItems = {
    token: { itemTypeId: 'item:token', name: 'Token', quantity: 3, description: 'Engraved', data: { objectId: 'object:token', rarity: 'rare' } }
  };
  const split = metadata('legacy:split', 'controlled-item.transfer', {
    source: 'rule', sourceActorId: 'actor:one', controlledItemId: 'token', itemTemplateId: 'item:token', quantity: 1
  });
  const first = apply(base, [split], 'tx:legacy-split');
  assert.equal(first.ok, true, JSON.stringify(first.errors));
  const splitId = objects.legacyObjectId('split', 'object:token', split.opId);
  assert.equal(first.session.actorInstances[0].controlledItems.token.data.objectId, 'object:token');
  assert.equal(first.session.player.inventory[0].data.objectId, splitId);
  assert.equal(first.session.player.inventory[0].data.originObjectId, 'object:token');
  assert.equal(first.session.player.inventory[0].data.rarity, 'rare');
  const whole = { ...split, opId: 'legacy:rest', quantity: 2 };
  const second = apply(first.session, [whole], 'tx:legacy-rest');
  assert.equal(second.ok, true, JSON.stringify(second.errors));
  assert.equal(second.session.player.inventory.length, 2);
  assert.equal(objects.findObject(second.session, splitId).quantity, 1);
  assert.equal(objects.findObject(second.session, 'object:token').quantity, 2);
  assert.notEqual(second.session.player.inventory[0].stackId, second.session.player.inventory[1].stackId);
  const conflict = apply(first.session, [{ ...whole, opId: 'legacy:collision', stackId: first.session.player.inventory[0].stackId }], 'tx:collision');
  assert.equal(conflict.ok, false);
  assert.deepEqual(conflict.session, first.session);
});

test('turn units do not create a world clock and extensions survive a save normalization', () => {
  const base = fixture();
  const result = apply(base, [
    metadata('time:turn-only', 'time.advance', { amount: 2, unit: 'turn' }),
    metadata('fact', 'fact.assert', { fact: {
      id: 'fact:claim', text: 'A rumor', status: 'active', sourceRefs: ['record:one'], createdTurn: 0,
      relatedRefs: ['actor:one'], knownToActorIds: ['actor:one'], visibility: 'private',
      assertionType: 'claim', claimantActorId: 'actor:one'
    } })
  ], 'tx:turn-only');
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(Object.hasOwn(result.session, 'worldClock'), false);
  result.session.narrative.history = { lineageId: 'lineage:test', head: 'history:1', recordCount: 1 };
  result.session.narrative.records.push({
    id: 'record:one', turn: 0, kind: 'narration', text: 'A rumor', blocks: [], createdAt: timestamp, relatedRefs: ['fact:claim']
  });
  const saved = sessionV2.normalizeSessionV2(result.session);
  assert.equal(sessionV2.validateSessionV2(saved).ok, true);
  assert.deepEqual(saved.narrative.history, result.session.narrative.history);
  assert.deepEqual(saved.narrative.records[0].relatedRefs, ['fact:claim']);
  assert.equal(saved.canon.facts[0].visibility, 'private');
  const invalid = structuredClone(saved);
  invalid.actorInstances[0].controlledItems['object:bad%GG'] = { name: 'Invalid', quantity: 1 };
  assert.equal(sessionV2.validateSessionV2(invalid).ok, false);
});

test('stay changes in an earlier action group govern the later derived party follow', () => {
  const staying = apply(fixture(), [
    metadata('stay:first', 'actor.stay', { actorId: 'actor:one', staying: true, actionOrder: 0 }),
    metadata('move:later', 'player.move', { locationId: 'location:away', areaId: 'area:away', actionOrder: 1 })
  ], 'tx:stay-then-move');
  assert.equal(staying.ok, true, JSON.stringify(staying.errors));
  assert.equal(staying.session.actorInstances[0].areaId, 'area:start');

  const base = fixture();
  base.actorInstances[0].data = { partyDuty: 'stay' };
  const following = apply(base, [
    metadata('follow:first', 'actor.stay', { actorId: 'actor:one', staying: false, actionOrder: 0 }),
    metadata('move:later', 'player.move', { locationId: 'location:away', areaId: 'area:away', actionOrder: 1 })
  ], 'tx:follow-then-move');
  assert.equal(following.ok, true, JSON.stringify(following.errors));
  assert.equal(following.session.actorInstances[0].areaId, 'area:away');
});

test('ordered equipment clamp uses the resource after earlier actions', () => {
  const base = fixture();
  base.player.resources[0].current = 10;
  base.player.resources[0].max = 5;
  base.player.inventory.push({
    stackId: 'stack:ring', itemTemplateId: 'item:ring', name: 'Ring', quantity: 1,
    data: { effects: [{ type: 'resource', variable: 'hp', value: 5 }] }
  });
  base.player.equipment.push({ stackId: 'stack:ring', slotId: null, equippedAt: timestamp });
  const ops = [
    metadata('damage:first', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: -4, actionOrder: 0 }),
    metadata('unequip:later', 'equipment.unequip', { stackId: 'stack:ring', actionOrder: 1 })
  ];
  const tx = 'tx:ordered-clamp';
  const expanded = reducer.expandStateOps(base, ops, { transactionId: tx });
  const result = apply(base, ops, tx);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.session.player.resources[0].current, 5);
  const clamp = result.appliedOps.find(op => op.kind === 'resource.adjust' && op.clamp === true);
  assert.equal(clamp.delta, -1);
  assert.equal(clamp.actionOrder, 1);
  const preExpanded = apply(base, expanded, tx, { expandDerivedOps: false });
  assert.equal(preExpanded.ok, true, JSON.stringify(preExpanded.errors));
  assert.deepEqual(preExpanded.session, result.session);
  const retry = apply(result.session, ops, tx);
  assert.equal(retry.ok, true, JSON.stringify(retry.errors));
  assert.equal(retry.duplicateTransaction, true);
  assert.deepEqual(retry.session, result.session);
  const changed = apply(result.session, [{ ...ops[0], delta: -3 }, ops[1]], tx);
  assert.equal(changed.ok, false);
  assert.equal(changed.errors[0].code, 'transaction-id-conflict');
  const removed = apply(result.session, [ops[1]], tx, { inputOpIds: [ops[1].opId] });
  assert.equal(removed.ok, false);
  assert.equal(removed.errors[0].code, 'transaction-id-conflict');
  const added = metadata('extra:time', 'time.advance', { amount: 1, unit: 'turn', actionOrder: 2 });
  const addedRetry = apply(result.session, [...ops, added], tx);
  assert.equal(addedRetry.ok, false);
  assert.equal(addedRetry.errors[0].code, 'transaction-id-conflict');
  const forged = apply(base, expanded, tx, { expandDerivedOps: false, inputOpIds: [ops[1].opId] });
  assert.equal(forged.ok, false);
  assert.equal(forged.errors[0].code, 'input-op-provenance-invalid');
  const extended = reducer.expandStateOps(base, [...expanded, added], {
    transactionId: tx, inputOpIds: [...expanded.inputOpIds, added.opId]
  });
  const extendedResult = apply(base, extended, tx, { expandDerivedOps: false });
  assert.equal(extendedResult.ok, true, JSON.stringify(extendedResult.errors));
  assert.deepEqual(extendedResult.session.transactions.auditRecords[0].inputOpIds, ['damage:first', 'extra:time', 'unequip:later']);
});
