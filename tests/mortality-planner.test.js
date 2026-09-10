const test = require('node:test');
const assert = require('node:assert/strict');
const sessionV2 = require('../src/runtime/session-v2.js');
const stateOps = require('../src/runtime/state-ops.js');
const { planMortalityOps } = require('../src/runtime/mortality-planner.js');

const timestamp = '2026-08-04T00:00:00Z';

function makeSession({
  turn = 0,
  playerHealth = 10,
  playerStatuses = [],
  playerHealthResource = true,
  playerHealthHasMin = true,
  playerHealthMin = 0,
  npcHealth = 10,
  npcStatuses = [],
  npcHealthResource = true,
  npcHealthHasMin = true,
  npcHealthMin = 0,
  npcPresence = 'present',
  secondNpcHealth = false
} = {}) {
  const playerResource = {
    id: 'health:player', name: 'Health', current: playerHealth,
    ...(playerHealthHasMin ? { min: playerHealthMin } : {}), max: 10
  };
  if (playerHealthResource) playerResource.resourceRole = 'health';
  const npcResource = {
    id: 'health:npc', name: 'Health', current: npcHealth,
    ...(npcHealthHasMin ? { min: npcHealthMin } : {}), max: 10
  };
  if (npcHealthResource) npcResource.resourceRole = 'health';
  const npcResources = [npcResource];
  if (secondNpcHealth) npcResources.push({ id: 'health:npc:other', name: 'Other Health', resourceRole: 'health', current: npcHealth, min: 0, max: 10 });

  return sessionV2.createSessionV2({
    sessionId: 'session:mortality',
    timestamp,
    turn,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player',
      name: 'Player',
      resources: [playerResource],
      inventory: [],
      statuses: playerStatuses
    },
    actorInstances: [{
      instanceId: 'actor:npc',
      templateId: 'npc:test',
      name: 'NPC',
      presence: npcPresence,
      locationId: 'location:test',
      areaId: 'area:test',
      hardFacts: [],
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      resources: npcResources,
      statuses: npcStatuses,
      relationships: {},
      knowledge: []
    }],
    locationState: { currentLocationId: 'location:test', currentAreaId: 'area:test', visitedAreaIds: ['area:test'], discoveredAreaIds: ['area:test'], discoveredLocationIds: ['location:test'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:test', actorInstanceIds: ['actor:npc'], unresolvedEventIds: [] },
    quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] }
  });
}

function op(opId, kind, fields = {}) {
  return { opId, kind, source: 'rule', reason: `Apply ${kind}.`, evidenceRefs: [], ...fields };
}

function playerDamage(opId = 'damage:player', amount = 10) {
  return op(opId, 'combat.damage', {
    attackerId: 'player', targetActorId: 'player', resourceId: 'health:player', amount,
    checkId: `check:${opId}`, outcome: 'success'
  });
}

function npcDamage(opId = 'damage:npc', amount = 10) {
  return op(opId, 'combat.damage', {
    attackerId: 'player', targetActorId: 'actor:npc', resourceId: 'health:npc', amount,
    checkId: `check:${opId}`, outcome: 'success'
  });
}

function dyingStatus(enteredTurn = 0, deathEligibleTurn = enteredTurn + 2, healthResourceId = 'health:player') {
  return { id: 'dying', name: 'Dying', source: 'rule', data: { healthResourceId, enteredTurn, deathEligibleTurn, causedByOpId: 'damage:old' } };
}

test('zero Health enters dying at N with deterministic metadata and no capability side effects', () => {
  const session = makeSession({ playerHealth: 10 });
  const before = structuredClone(session);
  const planned = [playerDamage('damage:new', 10)];
  const result = planMortalityOps({ session, plannedOps: planned, turn: 7, transactionId: 'tx:zero' });

  assert.deepEqual(result, [{
    opId: 'mortality:tx:zero:player:dying-add',
    kind: 'status.add',
    source: 'rule',
    reason: 'Health reached zero; enter dying.',
    evidenceRefs: [],
    actorId: 'player',
    status: {
      id: 'dying', name: 'Dying', source: 'rule',
      data: { healthResourceId: 'health:player', enteredTurn: 7, deathEligibleTurn: 9, causedByOpId: 'damage:new' }
    }
  }]);
  assert.deepEqual(session, before);
  assert.deepEqual(session.actorInstances[0].capabilities, { canMove: true, canSpeak: true, canRespond: true });
  assert.equal(stateOps.validateStateOpBatch(result).ok, true);
});

test('Health projection uses zero as the effective floor for missing and negative min values', () => {
  for (const [label, options] of [
    ['missing-min', { playerHealthHasMin: false }],
    ['negative-min', { playerHealthMin: -5 }]
  ]) {
    const result = planMortalityOps({
      session: makeSession({ playerHealth: 5, ...options }),
      plannedOps: [op(`adjust:${label}`, 'resource.adjust', {
        actorId: 'player', resourceId: 'health:player', delta: -20, clamp: true
      })],
      turn: 7,
      transactionId: `tx:${label}`
    });
    assert.equal(result.length, 1, label);
    assert.equal(result[0].kind, 'status.add', label);
    assert.equal(result[0].status.id, 'dying', label);
    assert.equal(result[0].status.data.causedByOpId, `adjust:${label}`, label);
  }
});

test('non-clamp Health underflow is rejected by the reducer boundary and does not project mortality', () => {
  const result = planMortalityOps({
    session: makeSession({ playerHealth: 5 }),
    plannedOps: [op('adjust:reject', 'resource.adjust', {
      actorId: 'player', resourceId: 'health:player', delta: -6, clamp: false
    })],
    turn: 7,
    transactionId: 'tx:reject'
  });
  assert.deepEqual(result, []);
});

test('over-capacity combat damage is rejected by the reducer boundary and does not project mortality', () => {
  const result = planMortalityOps({
    session: makeSession({ playerHealth: 5 }),
    plannedOps: [playerDamage('damage:over-capacity', 6)],
    turn: 7,
    transactionId: 'tx:over-capacity'
  });
  assert.deepEqual(result, []);
});

test('N+1 remains dying and N+2 commits player death with dying removal first', () => {
  const session = makeSession({ playerHealth: 0, playerStatuses: [dyingStatus(7, 9)] });
  const atNPlusOne = planMortalityOps({ session, plannedOps: [], turn: 8, transactionId: 'tx:n-plus-one' });
  assert.deepEqual(atNPlusOne, []);

  const atNPlusTwo = planMortalityOps({ session, plannedOps: [], turn: 9, transactionId: 'tx:n-plus-two' });
  assert.equal(atNPlusTwo.length, 2);
  assert.equal(atNPlusTwo[0].kind, 'status.remove');
  assert.equal(atNPlusTwo[0].statusId, 'dying');
  assert.equal(atNPlusTwo[1].kind, 'status.add');
  assert.equal(atNPlusTwo[1].status.id, 'dead');
  assert.deepEqual(atNPlusTwo[1].status.data, { deathTurn: 9, healthResourceId: 'health:player' });
  assert.equal(atNPlusTwo[1].actorId, 'player');
});

test('healing above zero removes dying and never commits death', () => {
  const session = makeSession({ playerHealth: 0, playerStatuses: [dyingStatus(7, 9)] });
  const result = planMortalityOps({
    session,
    plannedOps: [op('heal:player', 'resource.adjust', { actorId: 'player', resourceId: 'health:player', delta: 3 })],
    turn: 9,
    transactionId: 'tx:heal'
  });
  assert.deepEqual(result.map(item => [item.kind, item.statusId || item.status?.id]), [['status.remove', 'dying']]);
});

test('re-entry after recovery creates a fresh deadline and cause', () => {
  const recovered = makeSession({ playerHealth: 3, turn: 9 });
  const result = planMortalityOps({
    session: recovered,
    plannedOps: [playerDamage('damage:reentry', 3)],
    turn: 10,
    transactionId: 'tx:reentry'
  });
  assert.equal(result.length, 1);
  assert.equal(result[0].status.data.enteredTurn, 10);
  assert.equal(result[0].status.data.deathEligibleTurn, 12);
  assert.equal(result[0].status.data.causedByOpId, 'damage:reentry');
});

test('NPC death removes dying then despawns dead without a dead status', () => {
  const session = makeSession({ npcHealth: 0, npcStatuses: [dyingStatus(3, 5, 'health:npc')] });
  const result = planMortalityOps({ session, plannedOps: [], turn: 5, transactionId: 'tx:npc-death' });
  assert.deepEqual(result.map(item => item.kind), ['status.remove', 'actor.despawn']);
  assert.equal(result[0].actorId, 'actor:npc');
  assert.equal(result[1].actorInstanceId, 'actor:npc');
  assert.equal(result[1].finalState, 'dead');
  assert.equal(result.some(item => item.status?.id === 'dead'), false);
});

test('duplicate lifecycle operations are suppressed when planned status ops already cover them', () => {
  const fresh = makeSession({ playerHealth: 10 });
  const plannedDying = [
    playerDamage('damage:one', 10),
    op('status:dying', 'status.add', { actorId: 'player', status: { id: 'dying', name: 'Dying', source: 'rule', data: { healthResourceId: 'health:player', enteredTurn: 4, deathEligibleTurn: 6, causedByOpId: 'damage:one' } } })
  ];
  assert.deepEqual(planMortalityOps({ session: fresh, plannedOps: plannedDying, turn: 4, transactionId: 'tx:duplicate' }), []);

  const dying = makeSession({ playerHealth: 0, playerStatuses: [dyingStatus(4, 6)] });
  const plannedRecovery = [
    op('heal:one', 'resource.adjust', { actorId: 'player', resourceId: 'health:player', delta: 1 }),
    op('status:remove', 'status.remove', { actorId: 'player', statusId: 'dying' })
  ];
  assert.deepEqual(planMortalityOps({ session: dying, plannedOps: plannedRecovery, turn: 6, transactionId: 'tx:duplicate-recovery' }), []);
});

test('missing, ambiguous, invalid-min, and non-finite Health Authority create no lifecycle', () => {
  assert.deepEqual(planMortalityOps({ session: makeSession({ playerHealth: 1, playerHealthResource: false }), plannedOps: [playerDamage('damage:no-health', 1)], turn: 1, transactionId: 'tx:no-health' }), []);
  assert.deepEqual(planMortalityOps({ session: makeSession({ npcHealth: 1, secondNpcHealth: true }), plannedOps: [npcDamage('damage:ambiguous', 1)], turn: 1, transactionId: 'tx:ambiguous' }), []);

  const invalidMin = makeSession({ playerHealth: 1 });
  invalidMin.player.resources[0].min = 1;
  assert.deepEqual(planMortalityOps({ session: invalidMin, plannedOps: [playerDamage('damage:min', 1)], turn: 1, transactionId: 'tx:min' }), []);

  const nonFinite = makeSession({ playerHealth: 1 });
  nonFinite.player.resources[0].current = Infinity;
  assert.deepEqual(planMortalityOps({ session: nonFinite, plannedOps: [playerDamage('damage:infinite', 1)], turn: 1, transactionId: 'tx:infinite' }), []);
});

test('projection is deterministic, ignores unrelated ops, and does not mutate inputs', () => {
  const session = makeSession({ playerHealth: 5 });
  const plannedOps = [
    op('status:unrelated', 'status.add', { actorId: 'player', status: { id: 'unrelated', name: 'Unrelated', source: 'rule' } }),
    playerDamage('damage:deterministic', 5),
    op('quest:ignored', 'quest.update', { questId: 'quest:none', status: 'active' })
  ];
  const sessionBefore = structuredClone(session);
  const plannedBefore = structuredClone(plannedOps);
  const first = planMortalityOps({ session, plannedOps, turn: 2, transactionId: 'tx:deterministic' });
  const second = planMortalityOps({ session, plannedOps: [...plannedOps].reverse(), turn: 2, transactionId: 'tx:deterministic' });
  assert.deepEqual(first, second);
  assert.deepEqual(session, sessionBefore);
  assert.deepEqual(plannedOps, plannedBefore);
  assert.equal(first[0].status.id, 'dying');
  assert.equal(first[0].status.data.causedByOpId, 'damage:deterministic');
});

test('stale mortality Status cannot suppress a new authoritative zero crossing', () => {
  const session = makeSession({ turn: 5, playerHealth: 1,
    playerStatuses: [{ id: 'dead', name: 'Dead', source: 'rule', expiresAtTurn: 5 }] });
  const ops = planMortalityOps({ session, turn: 6, transactionId: 'tx:stale-mortality',
    plannedOps: [{ opId: 'tick', kind: 'resource.adjust', actorId: 'player',
      resourceId: 'health:player', delta: -1, clamp: true, timing: 'end-of-turn' }] });
  assert.equal(ops.length, 1);
  assert.equal(ops[0].status.id, 'dying');
  assert.equal(ops[0].timing, 'end-of-turn');
});
