const assert = require('node:assert/strict');
const { test } = require('node:test');
const sessionV2 = require('../src/runtime/session-v2.js');
const resolver = require('../src/runtime/rule-resolver.js');
const reducer = require('../src/runtime/state-reducer.js');

const timestamp = '2026-08-20T00:00:00.000Z';
const playerId = 'player:hero';
const npcId = 'npc:raider';

function makeSession(armor = null) {
  return sessionV2.createSessionV2({
    sessionId: `session:armor:${String(armor)}`,
    timestamp,
    worldRef: { id: 'world:test', title: 'Armor test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'combat', gameIntensity: 'standard' },
    player: {
      id: playerId, name: 'Hero', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
      attributes: [], skills: [{ id: 'skill:attack', name: 'Attack', modifier: 0 }], abilities: [],
      resources: [{ id: 'health:hero', name: 'Health', resourceRole: 'health', current: 20, min: 0, max: 20 }],
      statuses: [], inventory: armor === null ? [] : [{ stackId: 'stack:armor', itemTemplateId: 'item:armor', name: 'Armor', quantity: 1, data: { bonuses: [{ type: 'stat', variable: 'armor', value: armor }] } }],
      equipment: armor === null ? [] : [{ stackId: 'stack:armor', slotId: 'body', equippedAt: timestamp }]
    },
    actorInstances: [{
      instanceId: npcId, templateId: 'template:raider', name: 'Raider', presence: 'present', locationId: 'location:test', areaId: 'area:test',
      hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
      resources: [{ id: 'health:raider', name: 'Health', resourceRole: 'health', current: 30, min: 0, max: 30 }],
      abilities: [{ id: 'ability:club', name: 'Club', damage: 10 }], statuses: [], relationships: {}, knowledge: []
    }],
    locationState: { currentLocationId: 'location:test', currentAreaId: 'area:test', visitedAreaIds: ['area:test'], discoveredLocationIds: ['location:test'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:test', actorInstanceIds: [npcId], actorInteractionModes: { [npcId]: 'present' }, unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

function assessment(targetId, abilityId = 'ability:club') {
  return {
    status: 'check-required',
    consequenceFamily: 'attack',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId },
    targetRefs: [{ id: targetId, kind: 'actor' }], abilityRefs: [{ id: abilityId, kind: 'ability' }], missingFacts: [],
    reason: 'A shared incoming attack check.',
    checkSpec: { ruleId: 'attack', kind: 'attack', targetId, skillId: 'skill:attack', difficulty: 10 }
  };
}

function incoming(armor, { currentHealth = 20, damage = 10 } = {}) {
  const session = makeSession(armor);
  session.player.resources[0].current = currentHealth;
  session.actorInstances[0].abilities[0].damage = damage;
  const result = resolver.resolveTurn(session, { rawText: 'Raider attacks Hero', kind: 'attack', actorId: npcId, targetIds: [playerId], parameters: {}, confidence: 1 }, {
    transactionId: `tx:armor:${String(armor)}`, timestamp, seed: 'npc-success-2',
    actionAssessment: assessment(playerId), checkRules: { attack: { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 10 } },
    genericCheckPolicy: { allowUntrained: true, defaultSkillId: 'skill:attack', defaultRisk: 'low' }
  });
  return { session, result, damage: result.approvedOps.find(op => op.kind === 'combat.damage') };
}

test('incoming Armor is canonical, equipped-only, capped, and applies before combat.damage', () => {
  assert.equal(resolver.equippedArmor(makeSession(80)), 80);
  const baseDamage = incoming(null).damage.amount;
  assert.equal(baseDamage, 15);
  assert.equal(incoming(80).damage.amount, Math.round(baseDamage * 0.92));
  assert.equal(incoming(900).damage.amount, Math.round(baseDamage * 0.10));
  assert.equal(incoming(1200).damage.amount, Math.round(baseDamage * 0.10));
  assert.equal(incoming(-20).damage.amount, baseDamage);
  assert.equal(incoming(500, { currentHealth: 2 }).damage.amount, 2);
  assert.equal(incoming(900, { currentHealth: 2 }).damage.amount, 2);
  assert.equal(incoming(900, { damage: 1 }).damage, undefined);
  const unequipped = makeSession(80);
  unequipped.player.equipment = [];
  const noArmor = resolver.resolveTurn(unequipped, { rawText: 'Raider attacks Hero', kind: 'attack', actorId: npcId, targetIds: [playerId], parameters: {}, confidence: 1 }, {
    transactionId: 'tx:armor:unequipped', timestamp, seed: 'npc-success-2', actionAssessment: assessment(playerId),
    checkRules: { attack: { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 10 } }, genericCheckPolicy: { allowUntrained: true, defaultSkillId: 'skill:attack', defaultRisk: 'low' }
  });
  assert.equal(noArmor.approvedOps.find(op => op.kind === 'combat.damage').amount, baseDamage);
});

test('Player Armor never reduces outgoing Player damage and Reducer consumes only final amount', () => {
  const session = makeSession(900);
  session.player.abilities = [{ id: 'ability:slash', name: 'Slash', damage: 10 }];
  const result = resolver.resolveTurn(session, { rawText: 'Hero attacks Raider', kind: 'attack', actorId: playerId, targetIds: [npcId], parameters: {}, confidence: 1 }, {
    transactionId: 'tx:armor:outgoing', timestamp, seed: 'npc-success-2',
    actionAssessment: { ...assessment(npcId), abilityRefs: [{ id: 'ability:slash', kind: 'ability' }] },
    checkRules: { attack: { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 10 } }
  });
  const damage = result.approvedOps.find(op => op.kind === 'combat.damage');
  const withoutArmor = makeSession(null);
  withoutArmor.player.abilities = [{ id: 'ability:slash', name: 'Slash', damage: 10 }];
  const unarmoredResult = resolver.resolveTurn(withoutArmor, { rawText: 'Hero attacks Raider', kind: 'attack', actorId: playerId, targetIds: [npcId], parameters: {}, confidence: 1 }, {
    transactionId: 'tx:armor:outgoing:without', timestamp, seed: 'npc-success-2',
    actionAssessment: { ...assessment(npcId), abilityRefs: [{ id: 'ability:slash', kind: 'ability' }] },
    checkRules: { attack: { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 10 } }
  });
  assert.equal(damage.amount, unarmoredResult.approvedOps.find(op => op.kind === 'combat.damage').amount);
  const applied = reducer.applyStateOps(session, [damage], { transactionId: 'tx:armor:outgoing', timestamp, checks: result.checks });
  assert.equal(applied.ok, true, JSON.stringify(applied));
  assert.equal(applied.session.actorInstances[0].resources[0].current, 30 - damage.amount);
});
