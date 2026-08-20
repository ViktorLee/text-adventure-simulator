const test = require('node:test');
const assert = require('node:assert/strict');
const sessionV2 = require('../src/runtime/session-v2.js');
const reducer = require('../src/runtime/state-reducer.js');
const authority = require('../src/runtime/resource-authority.js');

const timestamp = '2026-08-21T00:00:00Z';
const op = (opId, kind, fields) => ({ opId, kind, source: 'rule', reason: kind, evidenceRefs: [], ...fields });

function session() {
  return sessionV2.createSessionV2({
    sessionId: 'session:resource-max', timestamp,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player', name: 'Player',
      resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 10, min: 0, max: 10 }],
      inventory: [
        { stackId: 'ring:a', itemTemplateId: 'item:ring-a', name: 'Ring A', quantity: 1, data: { bonuses: [{ type: 'resource', variable: 'hp', value: 5 }], effects: [{ type: 'resource', variable: 'hp', value: 5 }] } },
        { stackId: 'ring:b', itemTemplateId: 'item:ring-b', name: 'Ring B', quantity: 1, data: { bonuses: [{ type: 'resource', variable: 'hp', value: 3 }] } },
        { stackId: 'ring:low', itemTemplateId: 'item:ring-low', name: 'Ring Low', quantity: 1, data: { bonuses: [{ type: 'resource', variable: 'hp', value: -20 }] } }
      ], equipment: []
    },
    actorInstances: [{ instanceId: 'actor:npc', templateId: 'npc:test', name: 'NPC', presence: 'present', locationId: 'location:a', areaId: 'area:a', hardFacts: [], capabilities: { canMove: true }, resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 7, min: 0, max: 7 }], statuses: [], relationships: {}, knowledge: [] }],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'], discoveredLocationIds: ['location:a'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: ['actor:npc'], unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

test('canonical equipped Resource modifiers derive one additive effective max without changing base max', () => {
  const base = session();
  base.player.equipment = [{ stackId: 'ring:a', slotId: null, equippedAt: timestamp }, { stackId: 'ring:b', slotId: null, equippedAt: timestamp }];
  assert.equal(authority.effectiveResourceMax(base, 'player', 'hp'), 18);
  assert.equal(authority.effectiveResourceMax(base, 'actor:npc', base.actorInstances[0].resources[0]), 7);
  assert.equal(base.player.resources[0].max, 10);
});

test('equip does not heal and unequip emits an applied clamp in the same transaction', () => {
  const base = session();
  const equipped = reducer.applyStateOps(base, [op('equip:a', 'equipment.equip', { stackId: 'ring:a', slotId: null, equippedAt: timestamp })], { transactionId: 'tx:equip', timestamp });
  assert.equal(equipped.ok, true);
  assert.equal(equipped.session.player.resources[0].current, 10);
  assert.equal(equipped.session.player.resources[0].max, 10);
  equipped.session.player.resources[0].current = 15;
  const unequipped = reducer.applyStateOps(equipped.session, [op('unequip:a', 'equipment.unequip', { stackId: 'ring:a' })], { transactionId: 'tx:unequip', timestamp: '2026-08-21T00:00:01Z' });
  assert.equal(unequipped.ok, true);
  assert.equal(unequipped.session.player.resources[0].current, 10);
  assert.equal(unequipped.session.player.resources[0].max, 10);
  assert.ok(unequipped.appliedOps.some(entry => entry.kind === 'resource.adjust' && entry.resourceId === 'hp' && entry.delta === -5));
});

test('effective maximum bounds resource adjustment and lower bonuses cannot cross the formal minimum', () => {
  const base = session();
  base.player.equipment = [{ stackId: 'ring:b', slotId: null, equippedAt: timestamp }];
  const filled = reducer.applyStateOps(base, [op('heal', 'resource.adjust', { actorId: 'player', resourceId: 'hp', delta: 99, clamp: true })], { transactionId: 'tx:heal', timestamp });
  assert.equal(filled.ok, true);
  assert.equal(filled.session.player.resources[0].current, 13);
  const lowered = reducer.applyStateOps(filled.session, [op('unequip:b', 'equipment.unequip', { stackId: 'ring:b' }), op('equip:low', 'equipment.equip', { stackId: 'ring:low', slotId: null, equippedAt: timestamp })], { transactionId: 'tx:swap', timestamp: '2026-08-21T00:00:01Z' });
  assert.equal(lowered.ok, true);
  assert.equal(authority.effectiveResourceMax(lowered.session, 'player', 'hp'), 0);
  assert.equal(lowered.session.player.resources[0].current, 0);
  assert.equal(lowered.session.player.resources[0].max, 10);
  const reload = sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(lowered.session)));
  assert.equal(authority.effectiveResourceMax(reload, 'player', 'hp'), 0);
  assert.equal(Object.hasOwn(reload.player.resources[0], 'effectiveMax'), false);
});
