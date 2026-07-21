const test = require('node:test');
const assert = require('node:assert/strict');
const sessionV2 = require('../src/runtime/session-v2.js');
const stateOps = require('../src/runtime/state-ops.js');
const reducer = require('../src/runtime/state-reducer.js');
const settlements = require('../src/runtime/settlement-projector.js');
const potionFixture = require('./fixtures/refactor/potion-use.json');

const timestamp = '2026-07-22T00:00:00Z';
const envelope = (opId, kind, fields = {}) => ({ opId, kind, source: 'rule', reason: `Apply ${kind}.`, evidenceRefs: ['block:1'], ...fields });

function createSession() {
  return sessionV2.createSessionV2({
    sessionId: 'session:reducer', timestamp: '2026-07-21T00:00:00Z',
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player', name: 'Player',
      resources: [{ id: 'hp', name: 'HP', current: potionFixture.session.playerHp.current, min: 0, max: potionFixture.session.playerHp.max }],
      inventory: [{ stackId: 'stack:potion', itemTemplateId: 'item:healing-potion', name: 'Healing potion', quantity: potionFixture.session.inventory['item:healing-potion'] }],
      statuses: [{ id: 'status:old', name: 'Old', source: 'rule' }]
    },
    actorInstances: [{
      instanceId: 'actor:guide', templateId: 'npc:guide', name: 'Guide', presence: 'present', locationId: 'location:a', areaId: 'area:a',
      hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [{ id: 'focus', name: 'Focus', current: 2, min: 0, max: 4 }], statuses: [], relationships: {}, knowledge: []
    }],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'], discoveredLocationIds: ['location:a'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: ['actor:guide'], unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

test('StateOp validation and sorting cover the complete whitelist deterministically', () => {
  const actor = { instanceId: 'actor:new', templateId: 'npc:new', name: 'New', presence: 'present', locationId: 'location:a', areaId: 'area:a', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [] };
  const quest = { id: 'quest:one', templateId: 'quest-template:one', title: 'One', status: 'offered', steps: [{ id: 'step:one', title: 'One', status: 'active' }], rewardApplied: false };
  const fact = { id: 'fact:one', text: 'One', status: 'active', sourceRefs: ['block:1'], createdTurn: 0 };
  const all = [
    { ...envelope('18', 'equipment.equip', { stackId: 'stack:potion', slot: 'accessory', replace: false }) },
    { ...envelope('17', 'equipment.unequip', { slot: 'accessory' }) },
    { ...envelope('16', 'settings.update', { settings: { gameIntensity: 'harsh' } }), source: 'system' },
    envelope('15', 'scene.set', { areaId: 'area:a', actorInstanceIds: ['actor:guide'] }),
    envelope('14', 'time.advance', { amount: 1, unit: 'turn' }),
    envelope('13', 'fact.retract', { factId: 'fact:one' }), envelope('12', 'fact.assert', { fact }),
    envelope('11', 'relationship.adjust', { fromActorId: 'actor:guide', toActorId: 'player', dimension: 'trust', delta: 1 }),
    envelope('10', 'quest.update', { questId: 'quest:one', status: 'active', currentStepId: 'step:one' }), envelope('09', 'quest.create', { quest }),
    envelope('08', 'player.move', { locationId: 'location:a', areaId: 'area:a' }),
    envelope('07', 'actor.despawn', { actorInstanceId: 'actor:new', finalState: 'departed' }), envelope('06', 'actor.move', { actorInstanceId: 'actor:new', locationId: 'location:a', areaId: 'area:a' }),
    envelope('05', 'actor.spawn', { instance: actor }), envelope('04', 'status.remove', { actorId: 'player', statusId: 'status:old' }),
    envelope('03', 'status.add', { actorId: 'player', status: { id: 'status:new', name: 'New', source: 'rule' } }),
    envelope('02', 'inventory.adjust', { actorId: 'player', itemTemplateId: 'item:healing-potion', quantityDelta: -1 }),
    envelope('01', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: 1 })
  ];
  assert.equal(stateOps.validateStateOpBatch(all).ok, true);
  assert.deepEqual(stateOps.sortStateOps(all).map(op => op.kind), stateOps.KIND_ORDER);
  assert.equal(stateOps.validateStateOpBatch([...all, all[0]]).ok, false);
  assert.equal(stateOps.validateStateOpBatch([envelope('zero', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: 0 })]).ok, false);
});

test('equipment equip, explicit replacement, unequip, persistence shape, and settings are atomic', () => {
  const session = createSession();
  session.player.inventory.push(
    { stackId: 'stack:ring-a', itemTemplateId: 'item:ring-a', name: 'Ring A', quantity: 1, data: { slot: 'accessory', effects: [{ skillId: 'notice', modifier: 1 }] } },
    { stackId: 'stack:ring-b', itemTemplateId: 'item:ring-b', name: 'Ring B', quantity: 1, data: { slot: 'accessory' } }
  );
  const equip = reducer.applyStateOps(session, [envelope('equip:a', 'equipment.equip', { stackId: 'stack:ring-a', slot: 'accessory', replace: false })], { transactionId: 'tx:equip-a', timestamp });
  assert.equal(equip.ok, true);
  assert.equal(equip.session.player.equipment.accessory, 'stack:ring-a');
  const conflict = reducer.applyStateOps(equip.session, [envelope('equip:b:no', 'equipment.equip', { stackId: 'stack:ring-b', slot: 'accessory', replace: false })], { transactionId: 'tx:equip-b-no', timestamp });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.session.player.equipment.accessory, 'stack:ring-a');
  const replace = reducer.applyStateOps(equip.session, [envelope('equip:b', 'equipment.equip', { stackId: 'stack:ring-b', slot: 'accessory', replace: true })], { transactionId: 'tx:equip-b', timestamp });
  assert.equal(replace.ok, true);
  assert.equal(replace.session.player.equipment.accessory, 'stack:ring-b');
  assert.equal(JSON.parse(JSON.stringify(replace.session)).player.equipment.accessory, 'stack:ring-b');
  const unequip = reducer.applyStateOps(replace.session, [envelope('unequip:b', 'equipment.unequip', { slot: 'accessory' })], { transactionId: 'tx:unequip-b', timestamp });
  assert.equal(unequip.ok, true);
  assert.equal(unequip.session.player.equipment.accessory, null);
  const settings = reducer.applyStateOps(unequip.session, [{ ...envelope('settings:1', 'settings.update', { settings: { experienceFocus: 'exploration', gameIntensity: 'brutal' } }), source: 'system' }], { transactionId: 'tx:settings', timestamp });
  assert.equal(settings.ok, true);
  assert.equal(settings.session.settings.experienceFocus, 'exploration');
  assert.equal(settings.session.settings.gameIntensity, 'brutal');
});

test('potion ops atomically update real resources and inventory and derive exact settlements', () => {
  const session = createSession();
  const before = structuredClone(session);
  const ops = [
    envelope('op:potion-heal', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: potionFixture.expected.resourceDelta, clamp: true }),
    envelope('op:potion-use', 'inventory.adjust', { actorId: 'player', itemTemplateId: 'item:healing-potion', quantityDelta: potionFixture.expected.inventoryDelta })
  ];
  const result = reducer.applyStateOps(session, ops, { transactionId: 'tx:potion', timestamp });
  assert.equal(result.ok, true);
  assert.deepEqual(session, before);
  assert.equal(result.session.player.resources[0].current, 15);
  assert.equal(result.session.player.inventory[0].quantity, 1);
  assert.equal(result.session.revision, session.revision + 1);
  assert.deepEqual(result.session.transactions.appliedOpIds, result.appliedOps.map(op => op.opId));
  assert.equal(sessionV2.validateSessionV2(result.session).ok, true);
  assert.deepEqual(settlements.projectSettlements(session, result.session, result.appliedOps).map(item => item.delta), [5, -1]);
});

test('resource and inventory boundaries reject or clamp without partial mutation', () => {
  const session = createSession();
  const failed = reducer.applyStateOps(session, [
    envelope('op:valid-first', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: 2 }),
    envelope('op:underflow', 'inventory.adjust', { actorId: 'player', itemTemplateId: 'item:healing-potion', quantityDelta: -9 })
  ], { transactionId: 'tx:fail', timestamp });
  assert.equal(failed.ok, false);
  assert.deepEqual(failed.session, session);
  assert.deepEqual(session.transactions.appliedOpIds, []);
  const clamped = reducer.applyStateOps(session, [envelope('op:clamp', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: 999, clamp: true })], { transactionId: 'tx:clamp', timestamp });
  assert.equal(clamped.session.player.resources[0].current, 20);
  const removed = reducer.applyStateOps(session, [envelope('op:remove-all', 'inventory.adjust', { actorId: 'player', itemTemplateId: 'item:healing-potion', quantityDelta: -2 })], { transactionId: 'tx:remove', timestamp });
  assert.deepEqual(removed.session.player.inventory, []);
});

test('status, actors, movement, scene, quests, relationships, facts, and time use stable references', () => {
  const session = createSession();
  const spawned = { instanceId: 'actor:new', templateId: 'npc:new', name: 'New', presence: 'present', locationId: 'location:b', areaId: 'area:b', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [] };
  const quest = { id: 'quest:one', templateId: 'quest-template:one', title: 'One', status: 'offered', steps: [{ id: 'step:one', title: 'One', status: 'active' }], rewardApplied: false };
  const fact = { id: 'fact:one', text: 'One', status: 'active', sourceRefs: ['block:1'], createdTurn: 0 };
  const ops = [
    envelope('op:spawn', 'actor.spawn', { instance: spawned }),
    envelope('op:status-add', 'status.add', { actorId: 'actor:guide', status: { id: 'status:ready', name: 'Ready', source: 'rule' } }),
    envelope('op:status-remove', 'status.remove', { actorId: 'player', statusId: 'status:old' }),
    envelope('op:move-player', 'player.move', { locationId: 'location:b', areaId: 'area:b' }),
    envelope('op:relation', 'relationship.adjust', { fromActorId: 'actor:new', toActorId: 'player', dimension: 'trust', delta: 2 }),
    envelope('op:quest-create', 'quest.create', { quest }),
    envelope('op:quest-update', 'quest.update', { questId: 'quest:one', status: 'active', currentStepId: 'step:one' }),
    envelope('op:fact', 'fact.assert', { fact }),
    envelope('op:time', 'time.advance', { amount: 2, unit: 'hour' }),
    envelope('op:scene', 'scene.set', { areaId: 'area:b', actorInstanceIds: ['actor:new'], unresolvedEventIds: ['event:one'] })
  ];
  const result = reducer.applyStateOps(session, ops, { transactionId: 'tx:domains', timestamp });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.session.locationState.currentAreaId, 'area:b');
  assert.deepEqual(result.session.scene.actorInstanceIds, ['actor:new']);
  assert.equal(result.session.actorInstances.find(item => item.instanceId === 'actor:new').relationships['player:trust'], 2);
  assert.equal(result.session.quests[0].status, 'active');
  assert.equal(result.session.canon.facts[0].id, 'fact:one');
  assert.equal(result.session.canon.events[0].sourceOpId, 'op:time');
  const projected = settlements.projectSettlements(session, result.session, result.appliedOps);
  assert.equal(projected.length, result.appliedOps.length);
  assert.ok(projected.every(item => item.opId && item.reason && !Object.hasOwn(item, 'text')));

  const moved = reducer.applyStateOps(result.session, [envelope('op:move-npc', 'actor.move', { actorInstanceId: 'actor:new', locationId: 'location:c', areaId: 'area:c' })], { transactionId: 'tx:move-npc', timestamp });
  assert.deepEqual(moved.session.scene.actorInstanceIds, []);
  assert.equal(moved.session.actorInstances.find(item => item.instanceId === 'actor:new').templateId, 'npc:new');
  const despawned = reducer.applyStateOps(moved.session, [envelope('op:despawn', 'actor.despawn', { actorInstanceId: 'actor:new', finalState: 'dead' })], { transactionId: 'tx:despawn', timestamp });
  assert.equal(despawned.session.actorInstances.find(item => item.instanceId === 'actor:new').presence, 'dead');
  const retracted = reducer.applyStateOps(despawned.session, [envelope('op:retract', 'fact.retract', { factId: 'fact:one' })], { transactionId: 'tx:retract', timestamp });
  assert.equal(retracted.session.canon.facts[0].status, 'retracted');
});

test('op and transaction retries are idempotent', () => {
  const session = createSession();
  const op = envelope('op:once', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: 1 });
  const first = reducer.applyStateOps(session, [op], { transactionId: 'tx:once', timestamp });
  const transactionRetry = reducer.applyStateOps(first.session, [op], { transactionId: 'tx:once', timestamp });
  assert.equal(transactionRetry.duplicateTransaction, true);
  assert.deepEqual(transactionRetry.session, first.session);
  const opRetry = reducer.applyStateOps(first.session, [op], { transactionId: 'tx:twice', timestamp });
  assert.equal(opRetry.appliedOps.length, 0);
  assert.deepEqual(opRetry.session, first.session);
  const fresh = envelope('op:fresh', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: 2 });
  const mixed = reducer.applyStateOps(first.session, [op, fresh], { transactionId: 'tx:mixed', timestamp });
  assert.deepEqual(mixed.appliedOps.map(item => item.opId), ['op:fresh']);
  const mixedRetry = reducer.applyStateOps(mixed.session, [fresh, op], { transactionId: 'tx:mixed', timestamp });
  assert.equal(mixedRetry.duplicateTransaction, true);
  assert.deepEqual(mixedRetry.session, mixed.session);
  const transactionCollision = reducer.applyStateOps(first.session, [{ ...op, opId: 'op:different' }], { transactionId: 'tx:once', timestamp });
  assert.equal(transactionCollision.errors[0].code, 'transaction-id-conflict');
  const transactionContentCollision = reducer.applyStateOps(first.session, [{ ...op, delta: 2 }], { transactionId: 'tx:once', timestamp });
  assert.equal(transactionContentCollision.errors[0].code, 'transaction-id-conflict');
  const opCollision = reducer.applyStateOps(first.session, [{ ...op, delta: 2 }], { transactionId: 'tx:collision', timestamp });
  assert.equal(opCollision.errors[0].code, 'op-id-conflict');
  const withoutAudit = structuredClone(first.session);
  withoutAudit.transactions.auditRecords = [];
  const unverifiable = reducer.applyStateOps(withoutAudit, [op], { transactionId: 'tx:unverifiable', timestamp });
  assert.equal(unverifiable.errors[0].code, 'op-id-unverifiable');
});

test('1000 seeded valid and invalid batches preserve reducer purity and rollback invariants', () => {
  let seed = 0x5eed1234;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
  for (let index = 0; index < 1000; index += 1) {
    const session = createSession();
    const before = structuredClone(session);
    const invalid = next() % 3 === 0;
    const delta = (next() % 81) - 40;
    const op = envelope(`op:fuzz:${index}`, 'resource.adjust', { actorId: 'player', resourceId: invalid ? 'missing' : 'hp', delta, clamp: Boolean(next() & 1) });
    const result = reducer.applyStateOps(session, [op], { transactionId: `tx:fuzz:${index}`, timestamp });
    assert.deepEqual(session, before);
    if (!result.ok) assert.deepEqual(result.session, before);
    else assert.equal(sessionV2.validateSessionV2(result.session).ok, true);
  }
});
