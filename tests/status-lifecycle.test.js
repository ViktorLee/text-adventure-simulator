const test = require('node:test');
const assert = require('node:assert/strict');

const lifecycle = require('../src/runtime/status-lifecycle.js');

function status(id, { expiresAtTurn, effects, data = {} } = {}) {
  return {
    id,
    name: id,
    source: 'rule',
    ...(expiresAtTurn === undefined ? {} : { expiresAtTurn }),
    data: { ...data, ...(effects === undefined ? {} : { periodicResourceEffects: effects }) }
  };
}

function makeSession(overrides = {}) {
  return {
    format: 'tas-session',
    formatVersion: 2,
    turn: 5,
    player: {
      id: 'player',
      name: 'Player',
      resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 10, min: 0, max: 10 }],
      statuses: [],
      inventory: [{
        stackId: 'ring:max', itemTemplateId: 'item:ring-max', name: 'Max Ring', quantity: 1,
        data: { bonuses: [{ type: 'resource', variable: 'hp', value: 5 }] }
      }],
      equipment: []
    },
    actorInstances: [{
      instanceId: 'actor:npc', templateId: 'npc:test', name: 'NPC', presence: 'present', locationId: 'location:a', areaId: 'area:a',
      hardFacts: [], capabilities: { canMove: true },
      resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 15, min: 0, max: 15 }],
      statuses: [], relationships: {}, knowledge: []
    }],
    ...overrides
  };
}

test('active predicate observes the permanent, active, and final-turn boundaries', () => {
  assert.equal(lifecycle.isStatusActive(status('permanent', { expiresAtTurn: null }), 99), true);
  assert.equal(lifecycle.isStatusActive(status('missing-expiry'), 99), true);
  assert.equal(lifecycle.isStatusActive(status('temporary', { expiresAtTurn: 6 }), 5), true);
  assert.equal(lifecycle.isStatusActive(status('temporary', { expiresAtTurn: 6 }), 6), false);
  assert.equal(lifecycle.isStatusActive(status('stale', { expiresAtTurn: 5 }), 5), false);
});

test('Player and NPC statuses pulse on the next turn and expire on their authored final turn', () => {
  const session = makeSession();
  session.player.statuses = [status('status:player-pulse', {
    expiresAtTurn: 6,
    effects: [{ resourceId: 'hp', mode: 'flat', amount: -2 }]
  })];
  session.actorInstances[0].statuses = [status('status:npc-pulse', {
    expiresAtTurn: 7,
    effects: [{ resourceId: 'hp', mode: 'fractionOfMax', amount: -0.1, rounding: 'nearest' }]
  })];

  const atTurn6 = lifecycle.planStatusLifecycleOps({ session, turn: 6, transactionId: 'tx:status:6' });
  assert.deepEqual(atTurn6.diagnostics, []);
  assert.deepEqual(atTurn6.ops.map(op => ({ kind: op.kind, actorId: op.actorId, statusId: op.statusId, resourceId: op.resourceId, delta: op.delta })), [
    { kind: 'resource.adjust', actorId: 'player', statusId: undefined, resourceId: 'hp', delta: -2 },
    { kind: 'status.remove', actorId: 'player', statusId: 'status:player-pulse', resourceId: undefined, delta: undefined },
    { kind: 'resource.adjust', actorId: 'actor:npc', statusId: undefined, resourceId: 'hp', delta: -2 }
  ]);
  assert.equal(atTurn6.ops[0].timing, 'end-of-turn');
  assert.equal(atTurn6.ops[0].clamp, true);
  assert.equal(atTurn6.ops[1].timing, 'end-of-turn');

  const atTurn7 = lifecycle.planStatusLifecycleOps({
    session: { ...session, turn: 6, player: { ...session.player, statuses: [] } },
    turn: 7,
    transactionId: 'tx:status:7'
  });
  assert.deepEqual(atTurn7.ops.map(op => [op.kind, op.actorId, op.statusId, op.delta]), [
    ['resource.adjust', 'actor:npc', undefined, -2],
    ['status.remove', 'actor:npc', 'status:npc-pulse', undefined]
  ]);
});

test('fraction effects use the effective maximum from projected equipment and source rounding', () => {
  const session = makeSession();
  session.player.statuses = [status('fractional', {
    expiresAtTurn: 8,
    effects: [
      { resourceId: 'hp', mode: 'fractionOfMax', amount: -0.2, rounding: 'nearest' },
      { resourceId: 'hp', mode: 'fractionOfMax', amount: 0.2, rounding: 'floor' },
      { resourceId: 'hp', mode: 'fractionOfMax', amount: -0.2, rounding: 'ceil' }
    ]
  })];
  const result = lifecycle.planStatusLifecycleOps({
    session,
    turn: 6,
    transactionId: 'tx:effective-max',
    plannedOps: [{ kind: 'equipment.equip', stackId: 'ring:max', slotId: null }]
  });
  assert.deepEqual(result.diagnostics, []);
  assert.deepEqual(result.ops.filter(op => op.kind === 'resource.adjust').map(op => op.delta), [-3, 3, -3]);
  assert.ok(result.ops.every(op => op.kind !== 'resource.adjust' || op.timing === 'end-of-turn'));
  assert.equal(session.player.equipment.length, 0, 'planning must not mutate the base Session');
});

test('fraction effects use the same canonical equipment projection ordering as the reducer', () => {
  const session = makeSession();
  session.player.equipment = [{ stackId: 'ring:max', slotId: null }];
  session.player.statuses = [status('status:equipment-order', {
    expiresAtTurn: 8,
    effects: [{ resourceId: 'hp', mode: 'fractionOfMax', amount: -0.2, rounding: 'nearest' }]
  })];

  // The reducer sorts unequip before equip. The reversed input keeps the item equipped
  // after canonical sorting, so the projected effective maximum remains 15.
  const result = lifecycle.planStatusLifecycleOps({
    session,
    turn: 6,
    transactionId: 'tx:equipment-order',
    plannedOps: [
      { kind: 'equipment.equip', stackId: 'ring:max', slotId: null },
      { kind: 'equipment.unequip', stackId: 'ring:max' }
    ]
  });
  assert.deepEqual(result.diagnostics, []);
  assert.equal(result.ops.find(op => op.kind === 'resource.adjust')?.delta, -3);
});

test('same-turn treatment, replacement, and new statuses suppress base pulses', () => {
  const session = makeSession();
  session.player.statuses = [status('status:treated', { expiresAtTurn: 6, effects: [{ resourceId: 'hp', mode: 'flat', amount: -4 }] })];
  session.actorInstances[0].statuses = [status('status:replaced', { expiresAtTurn: 6, effects: [{ resourceId: 'hp', mode: 'flat', amount: -4 }] })];
  const result = lifecycle.planStatusLifecycleOps({
    session,
    turn: 6,
    transactionId: 'tx:treatment',
    plannedOps: [
      { kind: 'status.remove', actorId: 'player', statusId: 'status:treated' },
      { kind: 'status.remove', actorId: 'actor:npc', statusId: 'status:replaced' },
      { kind: 'status.add', actorId: 'actor:npc', status: status('status:replaced', { expiresAtTurn: 8, effects: [{ resourceId: 'hp', mode: 'flat', amount: -1 }] }) },
      { kind: 'status.add', actorId: 'player', status: status('status:new', { expiresAtTurn: 7, effects: [{ resourceId: 'hp', mode: 'flat', amount: -1 }] }) }
    ]
  });
  assert.deepEqual(result.ops, []);
});

test('player alias suppresses the base status and a preplanned lifecycle ID cannot create a second pulse', () => {
  const session = makeSession();
  session.player.statuses = [status('status:alias', { effects: [{ resourceId: 'hp', mode: 'flat', amount: -2 }] })];
  const initial = lifecycle.planStatusLifecycleOps({ session, turn: 6, transactionId: 'tx:alias' });
  assert.equal(initial.ops.length, 1);
  const suppressed = lifecycle.planStatusLifecycleOps({
    session,
    turn: 6,
    transactionId: 'tx:alias',
    plannedOps: [{ kind: 'status.remove', actorId: 'player', statusId: 'status:alias' }]
  });
  assert.deepEqual(suppressed.ops, []);
  const duplicate = lifecycle.planStatusLifecycleOps({
    session,
    turn: 6,
    transactionId: 'tx:alias',
    plannedOps: [initial.ops[0]]
  });
  assert.deepEqual(duplicate.ops, []);
});

test('offstage statuses remain formal lifecycle inputs while dead and destroyed actors are skipped', () => {
  const session = makeSession();
  session.actorInstances[0].presence = 'offstage';
  session.actorInstances[0].statuses = [status('status:offstage', { effects: [{ resourceId: 'hp', mode: 'flat', amount: -1 }] })];
  const dead = {
    ...session.actorInstances[0],
    instanceId: 'actor:dead',
    presence: 'dead',
    statuses: [status('status:dead', { effects: [{ resourceId: 'hp', mode: 'flat', amount: -1 }] })]
  };
  session.actorInstances.push(dead);
  const result = lifecycle.planStatusLifecycleOps({ session, turn: 6, transactionId: 'tx:presence' });
  assert.deepEqual(result.ops.map(op => [op.actorId, op.delta]), [['actor:npc', -1]]);
});

test('stale statuses are removed without a pulse while permanent statuses continue', () => {
  const session = makeSession();
  session.player.statuses = [
    status('status:stale', { expiresAtTurn: 4, effects: [{ resourceId: 'hp', mode: 'flat', amount: -9 }] }),
    status('status:permanent', { expiresAtTurn: null, effects: [{ resourceId: 'hp', mode: 'flat', amount: -1 }] })
  ];
  const result = lifecycle.planStatusLifecycleOps({ session, turn: 6, transactionId: 'tx:stale' });
  assert.deepEqual(result.ops.map(op => [op.kind, op.statusId, op.delta]), [
    ['status.remove', 'status:stale', undefined],
    ['resource.adjust', undefined, -1]
  ]);
});

test('malformed effects fail closed while valid sibling effects survive', () => {
  const session = makeSession();
  session.player.statuses = [status('status:malformed', {
    expiresAtTurn: 7,
    effects: [
      { resourceId: 'hp', mode: 'fractionOfMax', amount: -2, rounding: 'nearest' },
      { resourceId: 'hp', mode: 'flat', amount: -2 },
      { resourceId: 'missing', mode: 'flat', amount: -1 },
      { resourceId: 'hp', mode: 'fractionOfMax', amount: -0.1 }
    ]
  })];
  const result = lifecycle.planStatusLifecycleOps({ session, turn: 6, transactionId: 'tx:malformed' });
  assert.deepEqual(result.ops.filter(op => op.kind === 'resource.adjust').map(op => op.delta), [-2]);
  assert.equal(result.diagnostics.length, 3);
  assert.ok(result.diagnostics.some(entry => entry.code === 'status-lifecycle-fraction-out-of-range'));
  assert.ok(result.diagnostics.some(entry => entry.code === 'status-lifecycle-resource-invalid'));
  assert.ok(result.diagnostics.some(entry => entry.code === 'status-lifecycle-rounding-invalid'));
});

test('IDs are pure, deterministic, encoded, and stable across save reload and retry planning', () => {
  const session = makeSession();
  session.player.statuses = [status('status/a', { expiresAtTurn: 6, effects: [{ resourceId: 'hp', mode: 'flat', amount: -1 }] })];
  const input = { session, turn: 6, transactionId: 'tx/a?1', plannedOps: [] };
  const first = lifecycle.planStatusLifecycleOps(input);
  const second = lifecycle.planStatusLifecycleOps(input);
  const reloaded = lifecycle.planStatusLifecycleOps({ ...input, session: JSON.parse(JSON.stringify(session)) });
  assert.deepEqual(first, second);
  assert.deepEqual(first, reloaded);
  assert.match(first.ops[0].opId, /tx%2Fa%3F1/);
  assert.match(first.ops[0].opId, /status%2Fa/);
  assert.deepEqual(session.player.statuses[0].data.periodicResourceEffects, [{ resourceId: 'hp', mode: 'flat', amount: -1 }]);
});

test('lifecycle refuses non-adjacent target turns and malformed session turns without mutation', () => {
  const session = makeSession();
  session.player.statuses = [status('status:steady', { effects: [{ resourceId: 'hp', mode: 'flat', amount: -1 }] })];
  assert.equal(lifecycle.planStatusLifecycleOps({ session, turn: 5, transactionId: 'tx:same' }).ops.length, 0);
  assert.equal(lifecycle.planStatusLifecycleOps({ session, turn: 7, transactionId: 'tx:future' }).ops.length, 0);
  assert.equal(lifecycle.planStatusLifecycleOps({ session: { ...session, turn: '5' }, turn: 6, transactionId: 'tx:bad' }).ops.length, 0);
});
