const test = require('node:test');
const assert = require('node:assert/strict');
const settlementProjector = require('../src/runtime/settlement-projector.js');

const timestamp = '2026-08-04T00:00:00Z';

function makeSession({ targetHealth = 10, targetStatuses = [], targetPresence = 'present', playerHealth = null, playerStatuses = [] } = {}) {
  return {
    settings: { uiLanguage: 'en' },
    player: {
      id: 'player',
      name: 'Nora',
      resources: playerHealth === null ? [] : [{ id: 'health', name: 'Health', resourceRole: 'health', current: playerHealth, min: 0, max: 10 }],
      inventory: [],
      statuses: playerStatuses
    },
    actorInstances: [{
      instanceId: 'actor:ember',
      templateId: 'npc:ember',
      name: 'Ember',
      presence: targetPresence,
      locationId: 'location:road',
      areaId: 'area:gate',
      resources: targetHealth === null ? [] : [{ id: 'health', name: 'Health', resourceRole: 'health', current: targetHealth, min: 0, max: 10 }],
      statuses: targetStatuses,
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      relationships: {}
    }]
  };
}

function envelope(opId, kind, fields) {
  return { opId, kind, source: 'rule', reason: `Apply ${kind}.`, evidenceRefs: ['block:combat'], ...fields };
}

test('Quest creation settlement carries the same formal offered Quest for rich Turn presentation', () => {
  const oldSession = { ...makeSession(), quests: [] };
  const quest = { id: 'quest:new', templateId: 'quest-template:new', title: 'Not What She Summoned', description: 'Hear Senna out.', mainObjective: 'Learn what crossed the threshold.', status: 'offered', steps: [], rewardApplied: false };
  const newSession = { ...makeSession(), quests: [quest] };
  const records = settlementProjector.projectSettlements(oldSession, newSession, [envelope('op:quest', 'quest.create', { quest })]);
  assert.equal(records.length, 1);
  assert.equal(records[0].kind, 'quest');
  assert.equal(records[0].after, 'offered');
  assert.deepEqual(records[0].quest, quest);
});

test('projects applied combat damage with canonical identities and supported Health transition', () => {
  const oldSession = makeSession({ targetHealth: 10 });
  const newSession = makeSession({ targetHealth: 7 });
  const damage = envelope('op:damage', 'combat.damage', {
    attackerId: 'player', targetActorId: 'actor:ember', resourceId: 'health', amount: 3,
    checkId: 'check:attack', outcome: 'success'
  });

  const projected = settlementProjector.projectSettlements(oldSession, newSession, [damage]);

  assert.deepEqual(projected, [{
    id: 'settlement:combat:1',
    kind: 'combat',
    heading: 'Combat · Nora → Ember',
    text: 'Nora dealt 3 damage to Ember. Health: 10 → 7.',
    attacker: { id: 'player', name: 'Nora' },
    target: { id: 'actor:ember', name: 'Ember' },
    amount: 3,
    damage: 3,
    health: { resourceId: 'health', before: 10, after: 7 }
  }]);
  assert.equal(JSON.stringify(projected).includes('check:attack'), false);
  assert.equal(JSON.stringify(projected).includes('Apply combat.damage.'), false);
});

test('projects actual damage without inventing Health transition and creates no empty card without appliedOps', () => {
  const oldSession = makeSession({ targetHealth: null });
  const newSession = makeSession({ targetHealth: null });
  const damage = envelope('op:damage', 'combat.damage', {
    attackerId: 'player', targetActorId: 'actor:ember', resourceId: 'health', amount: 2,
    checkId: 'check:attack', outcome: 'success'
  });

  const actual = settlementProjector.projectSettlements(oldSession, newSession, [damage]);
  assert.equal(actual.length, 1);
  assert.equal(actual[0].amount, 2);
  assert.equal(Object.hasOwn(actual[0], 'health'), false);
  assert.deepEqual(settlementProjector.projectSettlements(oldSession, newSession, []), []);
});

test('projects sequential Health evidence per applied operation, including damage, healing, and multiple targets', () => {
  const oldSession = makeSession({ targetHealth: 30, playerHealth: 5 });
  oldSession.actorInstances[0].resources[0].max = 40;
  const other = structuredClone(oldSession.actorInstances[0]);
  other.instanceId = 'actor:other';
  other.templateId = 'npc:other';
  other.name = 'Other';
  other.resources[0].id = 'health:other';
  other.resources[0].current = 8;
  oldSession.actorInstances.push(other);
  const newSession = structuredClone(oldSession);
  newSession.player.resources[0].current = 8;
  newSession.actorInstances[0].resources[0].current = 20;
  newSession.actorInstances[1].resources[0].current = 3;
  const ops = [
    envelope('damage:first', 'combat.damage', { attackerId: 'player', targetActorId: 'actor:ember', resourceId: 'health', amount: 5, checkId: 'check:first', outcome: 'success' }),
    envelope('damage:second', 'combat.damage', { attackerId: 'player', targetActorId: 'actor:ember', resourceId: 'health', amount: 5, checkId: 'check:second', outcome: 'success' }),
    envelope('damage:other', 'combat.damage', { attackerId: 'player', targetActorId: 'actor:other', resourceId: 'health:other', amount: 5, checkId: 'check:other', outcome: 'success' }),
    envelope('heal:player', 'resource.adjust', { actorId: 'player', resourceId: 'health', delta: 3 })
  ];
  const transitions = [
    { opId: 'damage:first', kind: 'combat.damage', actorId: 'actor:ember', targetActorId: 'actor:ember', resourceId: 'health', before: 30, after: 25, max: 40, delta: -5, appliedDamage: 5 },
    { opId: 'damage:second', kind: 'combat.damage', actorId: 'actor:ember', targetActorId: 'actor:ember', resourceId: 'health', before: 25, after: 20, max: 40, delta: -5, appliedDamage: 5 },
    { opId: 'damage:other', kind: 'combat.damage', actorId: 'actor:other', targetActorId: 'actor:other', resourceId: 'health:other', before: 8, after: 3, max: 10, delta: -5, appliedDamage: 5 },
    { opId: 'heal:player', kind: 'resource.adjust', actorId: 'player', resourceId: 'health', resourceRole: 'health', before: 5, after: 8, max: 10, delta: 3 }
  ];
  const projected = settlementProjector.projectSettlements(oldSession, newSession, ops, { transitions });
  assert.deepEqual(projected.filter(record => record.kind === 'combat' && record.attacker).map(record => record.health), [
    { resourceId: 'health', before: 30, after: 25, max: 40 },
    { resourceId: 'health', before: 25, after: 20, max: 40 },
    { resourceId: 'health:other', before: 8, after: 3, max: 10 }
  ]);
  assert.deepEqual(projected.find(record => record.kind === 'resource'), {
    id: 'settlement:resource:4', kind: 'resource', heading: 'Resource · Health', text: '5 → 8', before: 5, after: 8, delta: 3
  });
  assert.equal(settlementProjector.projectSettlements(oldSession, newSession, [ops[0]], { transitions: [] }).length, 0);
  const zero = settlementProjector.projectSettlements(oldSession, newSession, [ops[0]], {
    transitions: [{ opId: 'damage:first', kind: 'combat.damage', actorId: 'actor:ember', targetActorId: 'actor:ember', resourceId: 'health', before: 30, after: 30, appliedDamage: 0 }]
  });
  assert.equal(zero[0].damage, 0);
});

test('projects entered Dying and recovery only from applied status operations', () => {
  const dying = { id: 'dying', name: 'Dying', source: 'rule', data: { healthResourceId: 'health' } };
  const oldSession = makeSession({ targetHealth: 10 });
  const dyingSession = makeSession({ targetHealth: 0, targetStatuses: [dying] });
  const entered = settlementProjector.projectSettlements(oldSession, dyingSession, [envelope('op:dying', 'status.add', {
    actorId: 'actor:ember', status: dying
  })]);
  assert.deepEqual(entered.map(record => ({ kind: record.kind, enteredDying: record.enteredDying, target: record.target })), [{
    kind: 'combat', enteredDying: true, target: { id: 'actor:ember', name: 'Ember' }
  }]);

  const recoveredSession = makeSession({ targetHealth: 4 });
  const recovered = settlementProjector.projectSettlements(dyingSession, recoveredSession, [envelope('op:recover', 'status.remove', {
    actorId: 'actor:ember', statusId: 'dying'
  })]);
  assert.deepEqual(recovered.map(record => ({ kind: record.kind, recoveredFromDying: record.recoveredFromDying, health: record.health })), [{
    kind: 'combat', recoveredFromDying: true, health: { resourceId: 'health', before: 0, after: 4 }
  }]);
});

test('projects formal Player and NPC death once and does not treat death cleanup as recovery', () => {
  const dying = { id: 'dying', name: 'Dying', source: 'rule', data: { healthResourceId: 'health' } };
  const dead = { id: 'dead', name: 'Dead', source: 'rule', data: { healthResourceId: 'health', deathTurn: 4 } };
  const playerOld = makeSession({ targetHealth: 0, playerHealth: 0, playerStatuses: [dying] });
  const playerDead = makeSession({ targetHealth: 0, playerHealth: 0, playerStatuses: [dead] });
  const playerRecords = settlementProjector.projectSettlements(playerOld, playerDead, [
    envelope('op:remove-dying', 'status.remove', { actorId: 'player', statusId: 'dying' }),
    envelope('op:add-dead', 'status.add', { actorId: 'player', status: dead })
  ]);
  assert.deepEqual(playerRecords.map(record => ({ kind: record.kind, formalDeath: record.formalDeath, deathType: record.deathType, target: record.target })), [{
    kind: 'combat', formalDeath: true, deathType: 'player', target: { id: 'player', name: 'Nora' }
  }]);

  const npcOld = makeSession({ targetHealth: 0, targetStatuses: [dying] });
  const npcDead = makeSession({ targetHealth: 0, targetPresence: 'dead' });
  const npcRecords = settlementProjector.projectSettlements(npcOld, npcDead, [
    envelope('op:remove-dying', 'status.remove', { actorId: 'actor:ember', statusId: 'dying' }),
    envelope('op:despawn-dead', 'actor.despawn', { actorInstanceId: 'actor:ember', finalState: 'dead' })
  ]);
  assert.deepEqual(npcRecords.map(record => ({ kind: record.kind, formalDeath: record.formalDeath, deathType: record.deathType, target: record.target })), [{
    kind: 'combat', formalDeath: true, deathType: 'npc', target: { id: 'actor:ember', name: 'Ember' }
  }]);
});
