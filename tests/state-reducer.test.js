const test = require('node:test');
const assert = require('node:assert/strict');
const sessionV2 = require('../src/runtime/session-v2.js');
const stateOps = require('../src/runtime/state-ops.js');
const reducer = require('../src/runtime/state-reducer.js');
const settlements = require('../src/runtime/settlement-projector.js');
const potionFixture = require('./fixtures/refactor/potion-use.json');

const timestamp = '2026-07-22T00:00:00Z';
const envelope = (opId, kind, fields = {}) => ({ opId, kind, source: 'rule', reason: `Apply ${kind}.`, evidenceRefs: ['block:1'], ...fields });
const sceneEvent = (id = 'scene-event:opening') => ({
  contractVersion: 1, id, templateKind: 'story-start', templateRef: 'story-start:test',
  originTriggerRef: 'trigger:bootstrap:story-start:test', status: 'active',
  locationId: 'location:a', areaId: 'area:a', startedTurn: 0, activeTurnCount: 1,
  sourceRefs: ['story-start:test']
});
const sceneEventOp = (id = 'scene-event:opening', opId = '15b') => ({
  ...envelope(opId, 'scene-event.start', { event: sceneEvent(id) }), source: 'story-start'
});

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
      hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [{ id: 'health', name: 'Health', resourceRole: 'health', current: 12, min: 0, max: 12 }, { id: 'focus', name: 'Focus', current: 2, min: 0, max: 4 }], statuses: [], relationships: {}, knowledge: []
    }],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'], discoveredLocationIds: ['location:a'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: ['actor:guide'], unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

test('bilingual subtitle settings commit through StateOp, persist through normalization, and keep the whitelist strict', () => {
  const session = createSession();
  assert.equal(Object.hasOwn(session.settings, 'subtitleLanguage'), false);
  const settingsOp = (opId, settings) => ({
    ...envelope(opId, 'settings.update', { settings }),
    source: 'system'
  });

  const enableEnglish = settingsOp('settings:subtitle:en', { subtitleLanguage: 'en' });
  assert.equal(stateOps.validateStateOpBatch([enableEnglish]).ok, true);
  const enabled = reducer.applyStateOps(session, [enableEnglish], { transactionId: 'tx:subtitle:en', timestamp });
  assert.equal(enabled.ok, true, JSON.stringify(enabled.errors));
  assert.equal(enabled.session.settings.subtitleLanguage, 'en');
  assert.equal(sessionV2.validateSessionV2(enabled.session).ok, true);

  const disable = settingsOp('settings:subtitle:off', { subtitleLanguage: '' });
  assert.equal(stateOps.validateStateOpBatch([disable]).ok, true);
  const disabled = reducer.applyStateOps(enabled.session, [disable], { transactionId: 'tx:subtitle:off', timestamp: '2026-07-22T00:00:01Z' });
  assert.equal(disabled.ok, true, JSON.stringify(disabled.errors));
  assert.equal(disabled.session.settings.subtitleLanguage, '');
  const reloaded = sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(disabled.session)));
  assert.equal(sessionV2.validateSessionV2(reloaded).ok, true);
  assert.equal(reloaded.settings.subtitleLanguage || '', '');

  const nonChinesePrimary = createSession();
  nonChinesePrimary.settings.narrativeLanguage = 'en';
  nonChinesePrimary.worldRef.narrativeLanguage = 'en';
  const enableChinese = settingsOp('settings:subtitle:zh', { subtitleLanguage: 'zh-CN' });
  assert.equal(stateOps.validateStateOpBatch([enableChinese]).ok, true);
  const chineseSubtitle = reducer.applyStateOps(nonChinesePrimary, [enableChinese], { transactionId: 'tx:subtitle:zh', timestamp });
  assert.equal(chineseSubtitle.ok, true, JSON.stringify(chineseSubtitle.errors));
  assert.equal(chineseSubtitle.session.settings.subtitleLanguage, 'zh-CN');
  assert.equal(sessionV2.validateSessionV2(chineseSubtitle.session).ok, true);

  const unknown = settingsOp('settings:subtitle:unknown', { subtitleLanguage: 'en', unlistedSetting: true });
  assert.equal(stateOps.validateStateOpBatch([unknown]).ok, false);
  const rejected = reducer.applyStateOps(session, [unknown], { transactionId: 'tx:subtitle:unknown', timestamp });
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.session, session);
});

test('StateOp validation and sorting cover the complete whitelist deterministically', () => {
  const actor = { instanceId: 'actor:new', templateId: 'npc:new', name: 'New', presence: 'present', locationId: 'location:a', areaId: 'area:a', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [] };
  const quest = { id: 'quest:one', templateId: 'quest-template:one', title: 'One', status: 'offered', steps: [{ id: 'step:one', title: 'One', status: 'active' }], rewardApplied: false };
  const fact = { id: 'fact:one', text: 'One', status: 'active', sourceRefs: ['block:1'], createdTurn: 0 };
  const all = [
    { ...envelope('new-location', 'location.create', { location: { id: 'location:new', name: 'New location', areas: [{ id: 'area:new', name: 'New area', exits: [] }] } }), source: 'system' },
    { ...envelope('new-learn', 'actor.learn', { actorId: 'player', entryKind: 'skill', entry: { id: 'skill:new', name: 'New skill' }, sourceRefs: ['event:lesson'] }), source: 'system' },
    { ...envelope('new-stay', 'actor.stay', { actorId: 'actor:guide', staying: true }), source: 'system' },
    { ...envelope('new-encounter', 'encounter.start', { encounter: { id: 'encounter:new', objective: 'Escape', participants: [{ actorId: 'player', side: 'player' }, { actorId: 'actor:guide', side: 'opponent' }] } }), source: 'system' },
    { ...envelope('new-object', 'object.create', { object: { objectId: 'object:new', name: 'New object', quantity: 1 }, owner: { kind: 'player' } }), source: 'system' },
    { ...envelope('rename-object', 'object.update', { objectId: 'object:new', owner: { kind: 'player' }, changes: { name: 'Marked object' } }), source: 'system' },
    { ...envelope('rename-actor', 'actor.update', { actorInstanceId: 'actor:new', changes: { name: 'Witness' } }), source: 'system' },
    { ...envelope('new-transfer', 'object.transfer', { objectId: 'object:new', from: { kind: 'player' }, to: { kind: 'actor', actorId: 'actor:guide' }, quantity: 1 }), source: 'system' },
    { ...envelope('new-advance', 'encounter.advance', { actorId: 'player', actionToken: 'token:new', receipt: { outcome: 'success' } }), source: 'system' },
    { ...envelope('new-end', 'encounter.end', { outcome: 'The party escaped.' }), source: 'system' },
    { ...envelope('18', 'equipment.equip', { stackId: 'stack:potion', slotId: '随身物品', equippedAt: timestamp }) },
    { ...envelope('17', 'equipment.unequip', { stackId: 'stack:potion' }) },
    { ...envelope('16', 'settings.update', { settings: { gameIntensity: 'harsh' } }), source: 'system' },
    { ...envelope('16b', 'party.leave', { actorInstanceId: 'actor:guide' }), source: 'system' },
    { ...envelope('16c', 'party.join', { actorInstanceId: 'actor:guide' }), source: 'system' },
    envelope('15', 'scene.set', { areaId: 'area:a', actorInstanceIds: ['actor:guide'] }),
    sceneEventOp(),
    envelope('15c', 'scene-event.progress', { source: 'system', eventId: 'scene-event:opening' }),
    envelope('15d', 'scene-event.complete', { source: 'system', eventId: 'scene-event:opening', completedTurn: 1 }),
    { opId: '15e', kind: 'trigger.commit', source: 'system', reason: 'test', evidenceRefs: ['trigger:test'], triggerId: 'trigger:test', firedTriggerId: 'trigger:test', storageWrites: [], storyInstructions: [] },
    { opId: '15f', kind: 'trigger.story.consume', source: 'system', reason: 'test', evidenceRefs: ['trigger:test'], instructionIds: [] },
    envelope('14', 'time.advance', { amount: 1, unit: 'turn' }),
    envelope('13', 'fact.retract', { factId: 'fact:one' }), envelope('12', 'fact.assert', { fact }),
    envelope('11', 'relationship.adjust', { fromActorId: 'actor:guide', toActorId: 'player', dimension: 'trust', delta: 1 }),
    envelope('10', 'quest.update', { questId: 'quest:one', status: 'active', currentStepId: 'step:one' }), envelope('09', 'quest.create', { quest }),
    envelope('08', 'player.move', { locationId: 'location:a', areaId: 'area:a' }),
    {opId:'08b',kind:'player.modify',source:'system',reason:'test',evidenceRefs:['trigger:new'],
      changes:[{mode:'add',trait:{id:'trait:ready',name:'Ready'},skills:[],attributes:[],resources:[],abilities:[]}]},
    envelope('07', 'actor.despawn', { actorInstanceId: 'actor:new', finalState: 'departed' }), envelope('06', 'actor.move', { actorInstanceId: 'actor:new', locationId: 'location:a', areaId: 'area:a' }),
    envelope('05', 'actor.spawn', { instance: actor }), envelope('05b', 'actor.recruitability', { actorInstanceId: 'actor:new', recruitable: true }), envelope('04', 'status.remove', { actorId: 'player', statusId: 'status:old' }),
    envelope('03', 'status.add', { actorId: 'player', status: { id: 'status:new', name: 'New', source: 'rule' } }),
    envelope('02b', 'combat.damage', { attackerId: 'player', targetActorId: 'actor:guide', resourceId: 'health', amount: 1, checkId: 'check:attack', outcome: 'success' }),
    envelope('02d', 'inventory.grant', { source: 'story-start', actorId: 'player', itemTemplateId: 'item:torch', quantity: 1, name: 'Torch' }),
    envelope('02', 'inventory.adjust', { actorId: 'player', itemTemplateId: 'item:healing-potion', quantityDelta: -1 }),
    envelope('02c', 'controlled-item.transfer', { sourceActorId: 'actor:guide', controlledItemId: 'potion', itemTemplateId: 'item:healing-potion', quantity: 1 }),
    envelope('ability', 'ability.use', { actorId: 'player', abilityId: 'ability:test', usedTurn: 1 }),
    envelope('01', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: 1 })
  ];
  assert.equal(stateOps.validateStateOpBatch(all).ok, true);
  assert.deepEqual(stateOps.sortStateOps(all).map(op => op.kind), stateOps.KIND_ORDER);
  assert.equal(stateOps.validateStateOpBatch([...all, all[0]]).ok, false);
  assert.equal(stateOps.validateStateOpBatch([envelope('zero', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: 0 })]).ok, false);
});

test('scene-event.start registers one scoped event atomically and orders it after scene.set', () => {
  const session = createSession();
  const op = sceneEventOp();
  assert.equal(stateOps.validateStateOp(op).ok, true);
  assert.ok(stateOps.sortStateOps([op, envelope('scene', 'scene.set', { areaId: 'area:a', actorInstanceIds: ['actor:guide'] })])
    .findIndex(item => item.kind === 'scene.set') < stateOps.sortStateOps([op, envelope('scene', 'scene.set', { areaId: 'area:a', actorInstanceIds: ['actor:guide'] })])
      .findIndex(item => item.kind === 'scene-event.start'));
  const applied = reducer.applyStateOps(session, [op], { transactionId: 'tx:event', timestamp });
  assert.equal(applied.ok, true, JSON.stringify(applied.errors));
  assert.deepEqual(applied.session.sceneEvents, [sceneEvent()]);
  assert.deepEqual(applied.session.scene.unresolvedEventIds, ['scene-event:opening']);
  assert.deepEqual(applied.session.quests, session.quests);
  assert.deepEqual(applied.session.canon, session.canon);
  assert.deepEqual(applied.session.actorInstances, session.actorInstances);

  const cases = [
    ['scene-event-id-conflict', [op, sceneEventOp('scene-event:opening', 'duplicate')]],
    ['scene-event-location-mismatch', [{ ...op, opId: 'wrong-location', event: { ...op.event, locationId: 'location:b' } }]],
    ['scene-event-area-mismatch', [{ ...op, opId: 'wrong-area', event: { ...op.event, areaId: 'area:b' } }]]
  ];
  for (const [code, ops] of cases) {
    const failed = reducer.applyStateOps(session, ops, { transactionId: `tx:${code}`, timestamp });
    assert.equal(failed.ok, false);
    assert.equal(failed.errors[0].code, code);
    assert.deepEqual(failed.session, session);
  }
  assert.equal(stateOps.validateStateOp({ ...op, event: { ...op.event, templateRef: '' } }).ok, false);
});

test('scene-event lifecycle progress and completion are atomic and reconcile the current scene projection', () => {
  const session = createSession();
  const start = reducer.applyStateOps(session, [sceneEventOp()], { transactionId: 'tx:event-start', timestamp });
  assert.equal(start.ok, true, JSON.stringify(start.errors));
  const lifecycle = reducer.applyStateOps(start.session, [
    envelope('event-progress', 'scene-event.progress', { source: 'system', eventId: 'scene-event:opening' }),
    envelope('event-complete', 'scene-event.complete', { source: 'system', eventId: 'scene-event:opening', completedTurn: 1 })
  ], { transactionId: 'tx:event-complete', timestamp });
  assert.equal(lifecycle.ok, true, JSON.stringify(lifecycle.errors));
  assert.equal(lifecycle.session.sceneEvents[0].activeTurnCount, 2);
  assert.equal(lifecycle.session.sceneEvents[0].status, 'completed');
  assert.equal(lifecycle.session.sceneEvents[0].completedTurn, 1);
  assert.deepEqual(lifecycle.session.scene.unresolvedEventIds, []);

  const failed = reducer.applyStateOps(start.session, [
    envelope('event-progress-atomic', 'scene-event.progress', { source: 'system', eventId: 'scene-event:opening' }),
    envelope('event-fail-atomic', 'scene-event.complete', { source: 'system', eventId: 'scene-event:missing', completedTurn: 1 })
  ], { transactionId: 'tx:event-atomic-failure', timestamp });
  assert.equal(failed.ok, false);
  assert.deepEqual(failed.session, start.session);
});

test('active SceneEvents remain in the registry while player movement reconciles their projection', () => {
  const session = createSession();
  const started = reducer.applyStateOps(session, [sceneEventOp()], { transactionId: 'tx:event-projection-start', timestamp });
  assert.equal(started.ok, true, JSON.stringify(started.errors));
  const departed = reducer.applyStateOps(started.session, [
    envelope('move-away', 'player.move', { locationId: 'location:b', areaId: 'area:b' })
  ], { transactionId: 'tx:event-projection-away', timestamp });
  assert.equal(departed.ok, true, JSON.stringify(departed.errors));
  assert.equal(departed.session.sceneEvents[0].status, 'active');
  assert.deepEqual(departed.session.scene.unresolvedEventIds, []);
  const returned = reducer.applyStateOps(departed.session, [
    envelope('move-back', 'player.move', { locationId: 'location:a', areaId: 'area:a' })
  ], { transactionId: 'tx:event-projection-back', timestamp });
  assert.equal(returned.ok, true, JSON.stringify(returned.errors));
  assert.deepEqual(returned.session.scene.unresolvedEventIds, ['scene-event:opening']);
});

test('combat.damage validates formal Health Authority and applies atomically without negative Health', () => {
  const session = createSession();
  const checks = [{ checkId: 'check:attack', kind: 'attack', actorId: 'player', targetId: 'actor:guide', outcome: 'success' }];
  const damage = amount => envelope(`damage:${amount}`, 'combat.damage', {
    attackerId: 'player', targetActorId: 'actor:guide', resourceId: 'health', amount,
    checkId: 'check:attack', outcome: 'success'
  });
  assert.equal(stateOps.validateStateOp(damage(3)).ok, true);
  for (const amount of [0, -1, 1.5]) assert.equal(stateOps.validateStateOp(damage(amount)).ok, false);
  assert.equal(stateOps.validateStateOp({ ...damage(1), outcome: 'failure' }).ok, false);

  const applied = reducer.applyStateOps(session, [damage(12)], { transactionId: 'tx:damage', timestamp, checks });
  assert.equal(applied.ok, true, JSON.stringify(applied.errors));
  assert.equal(applied.session.actorInstances[0].resources[0].current, 0);
  assert.deepEqual(applied.appliedOps, [damage(12)]);

  const cases = [
    ['unknown-attacker', { ...damage(1), opId: 'damage:attacker', attackerId: 'actor:missing' }],
    ['unknown-target', { ...damage(1), opId: 'damage:target', targetActorId: 'actor:missing' }],
    ['combat-health-resource-mismatch', { ...damage(1), opId: 'damage:resource', resourceId: 'focus' }],
    ['combat-damage-exceeds-current', damage(13)]
  ];
  for (const [code, op] of cases) {
    const result = reducer.applyStateOps(session, [op], { transactionId: `tx:${code}`, timestamp, checks });
    assert.equal(result.ok, false);
    assert.equal(result.errors[0].code, code);
    assert.deepEqual(result.session, session);
  }
  const nonHealth = createSession();
  nonHealth.actorInstances[0].resources[0].resourceRole = undefined;
  const unavailable = reducer.applyStateOps(nonHealth, [damage(1)], { transactionId: 'tx:unavailable', timestamp, checks });
  assert.equal(unavailable.errors[0].code, 'combat-health-authority-unavailable');
  const ambiguous = createSession();
  ambiguous.actorInstances[0].resources.push({ id: 'health:other', name: 'Other', resourceRole: 'health', current: 2, min: 0, max: 2 });
  const ambiguity = reducer.applyStateOps(ambiguous, [damage(1)], { transactionId: 'tx:ambiguous-health', timestamp, checks });
  assert.equal(ambiguity.errors[0].code, 'combat-health-authority-ambiguous');

  const unresolved = reducer.applyStateOps(session, [damage(1)], { transactionId: 'tx:unresolved-check', timestamp });
  assert.equal(unresolved.errors[0].code, 'combat-damage-check-unresolved');
  const mismatched = reducer.applyStateOps(session, [damage(1)], {
    transactionId: 'tx:mismatched-check', timestamp,
    checks: [{ ...checks[0], outcome: 'partial' }]
  });
  assert.equal(mismatched.errors[0].code, 'combat-damage-check-mismatch');
  const retargeted = reducer.applyStateOps(session, [damage(1)], {
    transactionId: 'tx:retargeted-check', timestamp,
    checks: [{ ...checks[0], targetId: 'actor:someone-else' }]
  });
  assert.equal(retargeted.errors[0].code, 'combat-damage-check-mismatch');
});

test('successful Reducer batches return ordered transient transitions while retries and failures return none', () => {
  const session = createSession();
  const checks = [
    { checkId: 'check:damage:one', kind: 'attack', actorId: 'player', targetId: 'actor:guide', outcome: 'success' },
    { checkId: 'check:damage:two', kind: 'attack', actorId: 'player', targetId: 'actor:guide', outcome: 'success' }
  ];
  const ops = [
    envelope('damage:one', 'combat.damage', { attackerId: 'player', targetActorId: 'actor:guide', resourceId: 'health', amount: 5, checkId: checks[0].checkId, outcome: 'success' }),
    envelope('damage:two', 'combat.damage', { attackerId: 'player', targetActorId: 'actor:guide', resourceId: 'health', amount: 2, checkId: checks[1].checkId, outcome: 'success' }),
    envelope('dying:add', 'status.add', { actorId: 'actor:guide', status: { id: 'dying', name: 'Dying', source: 'rule' } })
  ];
  const result = reducer.applyStateOps(session, ops, { transactionId: 'tx:transition-evidence', timestamp, checks });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.operationTransitions.filter(entry => entry.kind === 'combat.damage'), [
    { opId: 'damage:one', kind: 'combat.damage', actorId: 'actor:guide', attackerId: 'player', targetActorId: 'actor:guide', resourceId: 'health', before: 12, after: 7, max: 12, delta: -5, appliedDamage: 5 },
    { opId: 'damage:two', kind: 'combat.damage', actorId: 'actor:guide', attackerId: 'player', targetActorId: 'actor:guide', resourceId: 'health', before: 7, after: 5, max: 12, delta: -2, appliedDamage: 2 }
  ]);
  assert.deepEqual(result.operationTransitions.find(entry => entry.opId === 'dying:add'), {
    opId: 'dying:add', kind: 'status.add', actorId: 'actor:guide', statusId: 'dying',
    status: { id: 'dying', name: 'Dying', source: 'rule' }, before: false, after: true,
    health: { resourceId: 'health', before: 5, after: 5, max: 12 }
  });
  assert.equal(result.operationTransitions.length, result.appliedOps.length);

  const retry = reducer.applyStateOps(result.session, ops, { transactionId: 'tx:transition-evidence', timestamp, checks });
  assert.equal(retry.duplicateTransaction, true);
  assert.deepEqual(retry.operationTransitions || [], []);

  const failed = reducer.applyStateOps(session, [
    ops[0],
    envelope('status:duplicate', 'status.add', { actorId: 'player', status: { id: 'status:old', name: 'Old', source: 'rule' } })
  ], { transactionId: 'tx:transition-failure', timestamp, checks });
  assert.equal(failed.ok, false);
  assert.deepEqual(failed.operationTransitions || [], []);
  assert.deepEqual(failed.session, session);

  const despawned = reducer.applyStateOps(session, [envelope('despawn:dead', 'actor.despawn', {
    actorInstanceId: 'actor:guide', finalState: 'dead'
  })], { transactionId: 'tx:despawn-transition', timestamp });
  assert.equal(despawned.ok, true, JSON.stringify(despawned.errors));
  assert.deepEqual(despawned.operationTransitions, [{
    opId: 'despawn:dead', kind: 'actor.despawn', actorInstanceId: 'actor:guide',
    before: { present: true, presence: 'present' }, after: { present: true, presence: 'dead' },
    beforePresence: 'present', afterPresence: 'dead'
  }]);
});

test('resource.adjust enforces the Health zero floor while preserving ordinary resource bounds', () => {
  const adjust = (opId, fields) => envelope(opId, 'resource.adjust', fields);

  const missingMin = createSession();
  delete missingMin.actorInstances[0].resources[0].min;
  const clampedMissingMin = reducer.applyStateOps(missingMin, [adjust('health:missing-min', {
    actorId: 'actor:guide', resourceId: 'health', delta: -20, clamp: true
  })], { transactionId: 'tx:health-missing-min', timestamp });
  assert.equal(clampedMissingMin.ok, true);
  assert.equal(clampedMissingMin.session.actorInstances[0].resources[0].current, 0);

  const negativeMin = createSession();
  negativeMin.actorInstances[0].resources[0].min = -10;
  const clampedNegativeMin = reducer.applyStateOps(negativeMin, [adjust('health:negative-min', {
    actorId: 'actor:guide', resourceId: 'health', delta: -20, clamp: true
  })], { transactionId: 'tx:health-negative-min', timestamp });
  assert.equal(clampedNegativeMin.ok, true);
  assert.equal(clampedNegativeMin.session.actorInstances[0].resources[0].current, 0);

  const unclamped = createSession();
  const unclampedBefore = structuredClone(unclamped);
  const rejected = reducer.applyStateOps(unclamped, [adjust('health:reject-negative', {
    actorId: 'actor:guide', resourceId: 'health', delta: -13, clamp: false
  })], { transactionId: 'tx:health-reject-negative', timestamp });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.errors[0].code, 'resource-out-of-range');
  assert.deepEqual(rejected.session, unclampedBefore);

  const conflicting = createSession();
  conflicting.actorInstances[0].resources[0].min = 1;
  const conflict = reducer.applyStateOps(conflicting, [adjust('health:positive-min', {
    actorId: 'actor:guide', resourceId: 'health', delta: -1, clamp: true
  })], { transactionId: 'tx:health-positive-min', timestamp });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.errors[0].code, 'health-authority-conflict');
  assert.deepEqual(conflict.session, conflicting);

  const ordinary = createSession();
  const ordinaryClamped = reducer.applyStateOps(ordinary, [adjust('focus:clamp', {
    actorId: 'actor:guide', resourceId: 'focus', delta: -20, clamp: true
  })], { transactionId: 'tx:focus-clamp', timestamp });
  assert.equal(ordinaryClamped.ok, true);
  assert.equal(ordinaryClamped.session.actorInstances[0].resources[1].current, 0);

  const ordinaryNegativeMin = createSession();
  ordinaryNegativeMin.actorInstances[0].resources[1].min = -2;
  const ordinaryNegative = reducer.applyStateOps(ordinaryNegativeMin, [adjust('focus:negative-min', {
    actorId: 'actor:guide', resourceId: 'focus', delta: -20, clamp: true
  })], { transactionId: 'tx:focus-negative-min', timestamp });
  assert.equal(ordinaryNegative.ok, true);
  assert.equal(ordinaryNegative.session.actorInstances[0].resources[1].current, -2);

  const repeated = reducer.applyStateOps(clampedNegativeMin.session, [adjust('health:negative-min', {
    actorId: 'actor:guide', resourceId: 'health', delta: -20, clamp: true
  })], { transactionId: 'tx:health-negative-min', timestamp });
  assert.equal(repeated.ok, true);
  assert.equal(repeated.duplicateTransaction, true);
  assert.deepEqual(repeated.appliedOps, []);
});

test('dynamic equipment preserves custom slots, permits shared slots, and unequips by stack', () => {
  const session = createSession();
  session.player.inventory.push(
    { stackId: 'stack:ring-a', itemTemplateId: 'item:ring-a', name: 'Ring A', quantity: 1, data: { slot: 'accessory', effects: [{ skillId: 'notice', modifier: 1 }] } },
    { stackId: 'stack:ring-b', itemTemplateId: 'item:ring-b', name: 'Ring B', quantity: 1, data: { slot: 'accessory' } }
  );
  const equip = reducer.applyStateOps(session, [envelope('equip:a', 'equipment.equip', { stackId: 'stack:ring-a', slotId: '饰品', equippedAt: timestamp })], { transactionId: 'tx:equip-a', timestamp });
  assert.equal(equip.ok, true);
  assert.deepEqual(equip.session.player.equipment, [{ stackId: 'stack:ring-a', slotId: '饰品', equippedAt: timestamp }]);
  assert.deepEqual(settlements.projectSettlements(session, equip.session, equip.appliedOps, { locale: 'zh-CN' }), [{
    id: 'settlement:equipment:1',
    kind: 'equipment',
    heading: '装备 · Ring A',
    text: '已装备 · 饰品'
  }]);
  const shared = reducer.applyStateOps(equip.session, [envelope('equip:b', 'equipment.equip', { stackId: 'stack:ring-b', slotId: '饰品', equippedAt: timestamp })], { transactionId: 'tx:equip-b', timestamp });
  assert.equal(shared.ok, true);
  assert.equal(shared.session.player.equipment.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(shared.session)).player.equipment.map(entry => entry.slotId), ['饰品', '饰品']);
  const unequip = reducer.applyStateOps(shared.session, [envelope('unequip:b', 'equipment.unequip', { stackId: 'stack:ring-b' })], { transactionId: 'tx:unequip-b', timestamp });
  assert.equal(unequip.ok, true);
  assert.deepEqual(unequip.session.player.equipment.map(entry => entry.stackId), ['stack:ring-a']);
  const settings = reducer.applyStateOps(unequip.session, [{ ...envelope('settings:1', 'settings.update', { settings: { experienceFocus: 'exploration', gameIntensity: 'brutal', contentRating: 'teen', readingUnitsOffset: 4 } }), source: 'system' }], { transactionId: 'tx:settings', timestamp });
  assert.equal(settings.ok, true);
  assert.equal(settings.session.settings.experienceFocus, 'exploration');
  assert.equal(settings.session.settings.gameIntensity, 'brutal');
  assert.equal(settings.session.settings.contentRating, 'teen');
  assert.equal(settings.session.settings.readingUnitsOffset, 4);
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
  const projected = settlements.projectSettlements(session, result.session, result.appliedOps, { locale: 'zh-CN' });
  assert.deepEqual(projected.map(item => item.delta), [5, -1]);
  assert.deepEqual(projected.map(item => item.heading), ['资源 · HP', '物品 · Healing potion']);
  assert.deepEqual(projected.map(item => item.text), ['10 → 15', '2 → 1']);
  assert.ok(projected.every(item => !Object.hasOwn(item, 'opId') && !Object.hasOwn(item, 'reason')));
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
  session.locationState.sessionAreaOverlays['area:b'] = {
    name: 'Area B',
    exits: [{ id: 'area:c', name: 'Area C' }]
  };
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
    envelope('op:scene', 'scene.set', { areaId: 'area:b', actorInstanceIds: ['actor:new'], unresolvedEventIds: [] }),
    { ...sceneEventOp('event:one', 'op:event'), event: { ...sceneEvent('event:one'), locationId: 'location:b', areaId: 'area:b' } }
  ];
  const result = reducer.applyStateOps(session, ops, { transactionId: 'tx:domains', timestamp });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.session.locationState.currentAreaId, 'area:b');
  assert.deepEqual(result.session.locationState.discoveredAreaIds, ['area:a', 'area:b', 'area:c']);
  assert.deepEqual(result.session.scene.actorInstanceIds, ['actor:new']);
  assert.equal(result.session.actorInstances.find(item => item.instanceId === 'actor:new').relationships['player:trust'], 2);
  assert.equal(result.session.quests[0].status, 'active');
  assert.equal(result.session.canon.facts[0].id, 'fact:one');
  assert.equal(result.session.canon.events[0].sourceOpId, 'op:time');
  const projected = settlements.projectSettlements(session, result.session, result.appliedOps, { locale: 'en' });
  assert.deepEqual(projected.map(item => item.kind), ['status', 'status', 'location-changed', 'quest', 'quest', 'relationship']);
  assert.ok(projected.every(item => item.heading && (item.kind === 'location-changed' || item.text) && !Object.hasOwn(item, 'opId') && !Object.hasOwn(item, 'reason')));
  assert.doesNotMatch(JSON.stringify(projected), /op:spawn|actor:new|npc:new|op:scene|Apply actor|Apply scene/);
  assert.ok(result.session.transactions.auditRecords.some(record => JSON.stringify(record).includes('Apply actor.spawn.')));

  const moved = reducer.applyStateOps(result.session, [envelope('op:move-npc', 'actor.move', { actorInstanceId: 'actor:new', locationId: 'location:c', areaId: 'area:c' })], { transactionId: 'tx:move-npc', timestamp });
  assert.deepEqual(moved.session.scene.actorInstanceIds, []);
  assert.equal(moved.session.actorInstances.find(item => item.instanceId === 'actor:new').templateId, 'npc:new');
  const despawned = reducer.applyStateOps(moved.session, [envelope('op:despawn', 'actor.despawn', { actorInstanceId: 'actor:new', finalState: 'dead' })], { transactionId: 'tx:despawn', timestamp });
  assert.equal(despawned.session.actorInstances.find(item => item.instanceId === 'actor:new').presence, 'dead');
  const retracted = reducer.applyStateOps(despawned.session, [envelope('op:retract', 'fact.retract', { factId: 'fact:one' })], { transactionId: 'tx:retract', timestamp });
  assert.equal(retracted.session.canon.facts[0].status, 'retracted');
});

test('actor.move removes an Actor when Location changes even if the Area id is reused', () => {
  const session = createSession();
  const moved = reducer.applyStateOps(session, [envelope('op:move-reused-area', 'actor.move', {
    actorInstanceId: 'actor:guide', locationId: 'location:b', areaId: 'area:a', presence: 'present'
  })], { transactionId: 'tx:move-reused-area', timestamp });
  assert.equal(moved.ok, true, JSON.stringify(moved.errors));
  assert.deepEqual(moved.session.scene.actorInstanceIds, []);
  assert.deepEqual(moved.session.scene.actorInteractionModes, {});
});

test('present Actor spawn fails closed when its formal Location is missing', () => {
  const session = createSession();
  const invalid = {
    ...structuredClone(session.actorInstances[0]),
    instanceId: 'actor:missing-location',
    templateId: 'npc:missing-location',
    locationId: '',
    areaId: 'area:a'
  };
  const result = reducer.applyStateOps(session, [envelope('op:spawn-missing-location', 'actor.spawn', { instance: invalid })], {
    transactionId: 'tx:spawn-missing-location', timestamp
  });
  assert.equal(result.ok, false);
  assert.equal(result.errors[0].code, 'invalid-result-session');
  assert.ok(result.errors[0].validation.errors.some(error => error.code === 'actor-location-missing'));
  assert.equal(result.session.actorInstances.some(actor => actor.instanceId === invalid.instanceId), false);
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

test('Location settlement classification distinguishes start, Area MOVE, and simple Location travel', () => {
  const oldStart = { locationState: { currentLocationId: '', currentAreaId: '' } };
  const simpleStart = { locationState: { currentLocationId: 'location:a', currentAreaId: '' } };
  const simpleArrival = { locationState: { currentLocationId: 'location:b', currentAreaId: '' } };
  const start = settlements.projectSettlements(oldStart, simpleStart, [{ opId: 'op:start', kind: 'player.move', locationId: 'location:a', areaId: '' }])[0];
  const arrival = settlements.projectSettlements(simpleStart, simpleArrival, [{ opId: 'op:arrival', kind: 'player.move', locationId: 'location:b', areaId: '' }])[0];
  const area = settlements.projectSettlements({ locationState: { currentLocationId: 'location:b', currentAreaId: '' } }, { locationState: { currentLocationId: 'location:b', currentAreaId: 'area:inside' } }, [{ opId: 'op:area', kind: 'player.move', locationId: 'location:b', areaId: 'area:inside' }])[0];
  const unchanged = settlements.projectSettlements(simpleArrival, structuredClone(simpleArrival), [{ opId: 'op:unchanged', kind: 'player.move', locationId: 'location:b', areaId: '' }]);
  const openingConfirmed = settlements.projectSettlements(simpleArrival, structuredClone(simpleArrival), [{
    opId: 'op:opening-confirmed',
    kind: 'player.move',
    source: 'story-start',
    reason: 'Internal opening placement.',
    locationId: 'location:b',
    areaId: ''
  }], { locale: 'zh-CN' })[0];
  const openingConfirmedEnglish = settlements.projectSettlements(simpleArrival, structuredClone(simpleArrival), [{
    opId: 'op:opening-confirmed-en',
    kind: 'player.move',
    source: 'story-start',
    locationId: 'location:b',
    areaId: ''
  }], { locale: 'en' })[0];
  assert.equal(start.kind, 'location-established');
  assert.equal(arrival.kind, 'location-changed');
  assert.equal(area.kind, 'area-update');
  assert.deepEqual(unchanged, []);
  assert.equal(openingConfirmed.kind, 'location-confirmed');
  assert.equal(openingConfirmed.heading, '开场位置已确认');
  assert.equal(openingConfirmedEnglish.heading, 'Starting location confirmed');
  assert.deepEqual(openingConfirmed.before, openingConfirmed.after);
  assert.equal(openingConfirmed.locationId, 'location:b');
  assert.equal(openingConfirmed.areaId, '');
  assert.doesNotMatch(JSON.stringify(openingConfirmed), /op:opening-confirmed|Internal opening placement|story-start|reason|opId/);

  const session = createSession();
  const committed = reducer.applyStateOps(session, [
    envelope('op:no-op-opening-location', 'player.move', {
      locationId: session.locationState.currentLocationId,
      areaId: session.locationState.currentAreaId
    })
  ], { transactionId: 'tx:no-op-opening-location', timestamp });
  assert.equal(committed.ok, true);
  assert.deepEqual(settlements.projectSettlements(session, committed.session, committed.appliedOps), []);
  assert.equal(committed.session.transactions.auditRecords[0].ops[0].kind, 'player.move');
  assert.equal(committed.session.transactions.auditRecords[0].ops[0].reason, 'Apply player.move.');
});

test('Location visit ledger records start, arrival, revisit, previous location, and skips Area MOVE', () => {
  const empty = location => ({ locationState: { currentLocationId: location, currentAreaId: '' }, canon: { events: [] } });
  const startSession = empty('location:a');
  const startNext = empty('location:a');
  const start = settlements.projectVisit({ locationState: { currentLocationId: '', currentAreaId: '' }, canon: { events: [] } }, startNext, [{ opId: 'op:start', kind: 'player.move', locationId: 'location:a', areaId: '' }], { turn: 0, transactionId: 'tx:start', timestamp });
  settlements.appendVisit(startNext, start);
  assert.deepEqual({ visitType: start.visitType, sequence: start.sequence, previousLocationId: start.previousLocationId }, { visitType: 'start', sequence: 1, previousLocationId: null });
  assert.equal(start.arrivalAreaId, '');

  const arrivalNext = empty('location:b');
  arrivalNext.canon.events = structuredClone(startNext.canon.events);
  const arrival = settlements.projectVisit(startNext, arrivalNext, [{ opId: 'op:arrival', kind: 'player.move', locationId: 'location:b', areaId: '' }], { turn: 1, transactionId: 'tx:arrival', timestamp });
  settlements.appendVisit(arrivalNext, arrival);
  assert.deepEqual({ visitType: arrival.visitType, sequence: arrival.sequence, previousLocationId: arrival.previousLocationId }, { visitType: 'arrival', sequence: 2, previousLocationId: 'location:a' });

  const revisitNext = empty('location:a');
  revisitNext.canon.events = structuredClone(arrivalNext.canon.events);
  const revisit = settlements.projectVisit(arrivalNext, revisitNext, [{ opId: 'op:revisit', kind: 'player.move', locationId: 'location:a', areaId: '' }], { turn: 2, transactionId: 'tx:revisit', timestamp });
  assert.equal(revisit.visitType, 'revisit');
  assert.equal(revisit.sequence, 3);
  assert.equal(revisit.previousLocationId, 'location:b');

  const areaMove = settlements.projectVisit(revisitNext, { locationState: { currentLocationId: 'location:a', currentAreaId: 'area:inside' }, canon: { events: structuredClone(revisitNext.canon.events) } }, [{ opId: 'op:area', kind: 'player.move', locationId: 'location:a', areaId: 'area:inside' }], { turn: 3, transactionId: 'tx:area', timestamp });
  assert.equal(areaMove, null);
  assert.deepEqual(revisitNext.canon.events.map(event => event.locationId), ['location:a', 'location:b']);
});

test('new Session location history starts at turn zero and remains reload-idempotent', () => {
  const session = createSession();
  settlements.migrateVisitHistory(session, { migrationRevision: 'location-history-v1', now: '2026-07-23T00:00:00Z' });
  settlements.migrateVisitHistory(session, { migrationRevision: 'location-history-v1', now: '2026-07-23T00:01:00Z' });
  const restored = JSON.parse(JSON.stringify(session));
  assert.equal(sessionV2.validateSessionV2(restored).ok, true);
  assert.equal(settlements.locationVisits(restored).length, 1);
  assert.deepEqual({
    turn: restored.canon.events[0].turn,
    visitType: restored.canon.events[0].visitType,
    firstVisit: restored.canon.events[0].firstVisit,
    historyIncomplete: restored.canon.events[0].historyIncomplete,
    source: restored.canon.events[0].source
  }, { turn: 0, visitType: 'start', firstVisit: true, historyIncomplete: false, source: 'story-start' });
  assert.equal(restored.canon.events[0].arrivalAreaId, 'area:a');
  assert.equal(restored.migration.locationHistory.audit.length, 1);
});

test('migrated Location history remains incomplete, auditable, idempotent, and reload-stable', () => {
  const save = { createdAt: '2026-07-22T00:00:00Z', locationState: { currentLocationId: 'location:plain', currentAreaId: '' }, canon: { events: [] }, migration: { fromVersion: 1, warnings: [], conflicts: [] } };
  settlements.migrateVisitHistory(save, { migrationRevision: 'location-history-v1', now: '2026-07-23T00:00:00Z' });
  settlements.migrateVisitHistory(save, { migrationRevision: 'location-history-v1', now: '2026-07-23T00:01:00Z' });
  const restored = JSON.parse(JSON.stringify(save));
  assert.equal(settlements.locationVisits(restored).length, 1);
  assert.equal(restored.canon.events[0].historyIncomplete, true);
  assert.equal(restored.canon.events[0].visitType, 'migrated-current');
  assert.equal(restored.canon.events[0].turn, null);
  assert.equal(restored.canon.events[0].arrivalAreaId, '');
  assert.notEqual(restored.canon.events[0].firstVisit, true);
  assert.equal(restored.migration.locationHistory.audit.length, 1);
  assert.equal(restored.migration.locationHistory.audit[0].revision, 'location-history-v1');
});

function controlledItemSession(controlledItems, inventory = []) {
  const session = createSession();
  session.player.inventory = inventory;
  session.actorInstances[0].controlledItems = structuredClone(controlledItems);
  session.scene.actorInteractionModes = { 'actor:guide': 'present' };
  return session;
}

test('controlled-item.transfer atomically handles partial and full fungible acquisition', () => {
  const session = controlledItemSession({ token: { itemTypeId: 'item:token', name: 'Token', quantity: 2 } }, []);
  const first = envelope('transfer:one', 'controlled-item.transfer', {
    sourceActorId: 'actor:guide', controlledItemId: 'token', itemTemplateId: 'item:token', quantity: 1
  });
  const partial = reducer.applyStateOps(session, [first], { transactionId: 'tx:transfer:one', timestamp });
  assert.equal(partial.ok, true);
  assert.equal(partial.session.actorInstances[0].controlledItems.token.quantity, 1);
  assert.deepEqual(partial.session.player.inventory.map(({ itemTemplateId, quantity }) => ({ itemTemplateId, quantity })), [{ itemTemplateId: 'item:token', quantity: 1 }]);
  const originalId = 'object:actor:actor%3Aguide:token';
  const splitId = `object:split:${encodeURIComponent(originalId)}:${encodeURIComponent(first.opId)}`;
  assert.equal(partial.session.actorInstances[0].controlledItems.token.data.objectId, originalId);
  assert.equal(partial.session.player.inventory[0].data.objectId, splitId);
  assert.equal(partial.session.player.inventory[0].data.originObjectId, originalId);

  const second = envelope('transfer:two', 'controlled-item.transfer', {
    sourceActorId: 'actor:guide', controlledItemId: 'token', itemTemplateId: 'item:token', quantity: 1
  });
  const full = reducer.applyStateOps(partial.session, [second], { transactionId: 'tx:transfer:two', timestamp });
  assert.equal(full.ok, true);
  assert.deepEqual(full.session.actorInstances[0].controlledItems, {});
  assert.deepEqual(full.session.player.inventory.map(stack => stack.quantity), [1, 1]);
  assert.deepEqual(new Set(full.session.player.inventory.map(stack => stack.data.objectId)), new Set([splitId, originalId]));
  assert.equal(settlements.projectSettlements(partial.session, full.session, full.appliedOps)[0].quantity, 1);
  const duplicate = reducer.applyStateOps(full.session, [second], { transactionId: 'tx:transfer:two', timestamp });
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.duplicateTransaction, true);
  assert.deepEqual(duplicate.session, full.session);
});

test('controlled-item.transfer materializes a unique item with stable identity and description', () => {
  const session = controlledItemSession({ locket: { name: 'Locket', description: 'Silver locket', quantity: 1 } }, []);
  const itemTemplateId = sessionV2.controlledItemTemplateId('actor:guide', 'locket', session.actorInstances[0].controlledItems.locket);
  const op = envelope('transfer:unique', 'controlled-item.transfer', {
    sourceActorId: 'actor:guide', controlledItemId: 'locket', itemTemplateId, quantity: 1
  });
  const result = reducer.applyStateOps(session, [op], { transactionId: 'tx:transfer:unique', timestamp });
  assert.equal(result.ok, true);
  assert.deepEqual(result.session.actorInstances[0].controlledItems, {});
  assert.deepEqual(result.session.player.inventory, [{
    stackId: `stack:${[...itemTemplateId].map(character => character.codePointAt(0).toString(16).padStart(6, '0')).join('-')}`,
    itemTemplateId,
    name: 'Locket', quantity: 1, data: { description: 'Silver locket', objectId: 'object:actor:actor%3Aguide:locket' }
  }]);
  assert.deepEqual(result.session.player.equipment, []);
});

test('controlled-item.transfer rejects legacy authority, stale bindings, underflow, and destination conflicts without partial mutation', () => {
  const legacy = controlledItemSession({}, []);
  legacy.actorInstances[0].data = { inventory: [{ itemTemplateId: 'item:legacy', name: 'Legacy key', quantity: 1 }] };
  const legacyOp = envelope('transfer:legacy', 'controlled-item.transfer', {
    sourceActorId: 'actor:guide', controlledItemId: 'legacy', itemTemplateId: 'item:legacy', quantity: 1
  });
  const legacyResult = reducer.applyStateOps(legacy, [legacyOp], { transactionId: 'tx:transfer:legacy', timestamp });
  assert.equal(legacyResult.ok, false);
  assert.equal(legacyResult.errors[0].code, 'unknown-controlled-item');
  assert.deepEqual(legacyResult.session, legacy);

  const stale = controlledItemSession({ token: { itemTypeId: 'item:token', quantity: 1 } }, []);
  stale.scene.actorInteractionModes['actor:guide'] = 'reachable';
  const staleBefore = structuredClone(stale);
  const staleResult = reducer.applyStateOps(stale, [envelope('transfer:stale', 'controlled-item.transfer', {
    sourceActorId: 'actor:guide', controlledItemId: 'token', itemTemplateId: 'item:token', quantity: 1
  })], { transactionId: 'tx:transfer:stale', timestamp });
  assert.equal(staleResult.ok, false);
  assert.deepEqual(staleResult.session, staleBefore);

  const underflow = controlledItemSession({ token: { itemTypeId: 'item:token', quantity: 1 } }, []);
  const underflowBefore = structuredClone(underflow);
  const underflowResult = reducer.applyStateOps(underflow, [envelope('transfer:underflow', 'controlled-item.transfer', {
    sourceActorId: 'actor:guide', controlledItemId: 'token', itemTemplateId: 'item:token', quantity: 2
  })], { transactionId: 'tx:transfer:underflow', timestamp });
  assert.equal(underflowResult.ok, false);
  assert.deepEqual(underflowResult.session, underflowBefore);

  const conflict = controlledItemSession({ token: { itemTypeId: 'item:token', quantity: 1 } }, [{
    stackId: 'stack:conflict', itemTemplateId: 'item:other', name: 'Other', quantity: 1
  }]);
  const conflictBefore = structuredClone(conflict);
  const conflictResult = reducer.applyStateOps(conflict, [envelope('transfer:conflict', 'controlled-item.transfer', {
    sourceActorId: 'actor:guide', controlledItemId: 'token', itemTemplateId: 'item:token', quantity: 1, stackId: 'stack:conflict'
  })], { transactionId: 'tx:transfer:conflict', timestamp });
  assert.equal(conflictResult.ok, false);
  assert.equal(conflictResult.errors[0].code, 'stack-id-conflict');
  assert.deepEqual(conflictResult.session, conflictBefore);
});

test('changing generation language freezes legacy originals before changing session settings', () => {
 const session = createSession();
 session.settings.narrativeLanguage = 'en'; session.settings.subtitleLanguage = 'zh-CN';
 session.narrative.records = [{ id: 'record:legacy', turn: 0, kind: 'opening', text: 'Old original', createdAt: timestamp,
   blocks: [{ id: 'old', type: 'narration', text: 'Old original', subtitleText: '旧译文' }] }];
 const op = { ...envelope('language:zh', 'settings.update', { settings: { narrativeLanguage: 'zh-CN', primaryDisplayLanguage: 'zh-CN', subtitleLanguage: 'en' } }), source: 'system' };
 const result = reducer.applyStateOps(session, [op], { transactionId: 'tx:language:zh', timestamp });
 assert.equal(result.ok, true, JSON.stringify(result.errors));
 assert.equal(result.session.narrative.records[0].blocks[0].sourceLanguage, 'en');
 assert.equal(result.session.narrative.records[0].blocks[0].translationLanguage, 'zh-CN');
 assert.equal(result.session.narrative.records[0].blocks[0].text, 'Old original');
 assert.equal(session.narrative.records[0].sourceLanguage, undefined);
 assert.equal(result.session.settings.narrativeLanguage, 'zh-CN');
 const invalid = { ...op, settings: { narrativeLanguage: 'not-a-language' } };
 assert.equal(stateOps.validateStateOpBatch([invalid]).ok, false);
});
