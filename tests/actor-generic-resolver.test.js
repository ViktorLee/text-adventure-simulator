const test = require('node:test');
const assert = require('node:assert/strict');
const sessionV2 = require('../src/runtime/session-v2.js');
const resolver = require('../src/runtime/rule-resolver.js');

const timestamp = '2026-08-19T00:00:00.000Z';
const playerId = 'player:hero';
const npcId = 'npc:guard';

function createSession() {
  const session = sessionV2.createSessionV2({
    sessionId: 'session:actor-generic-resolver',
    timestamp,
    worldRef: {
      id: 'world:test',
      title: 'Actor Generic Test World',
      version: '1',
      hash: 'hash',
      sourceLanguage: 'en',
      narrativeLanguage: 'en'
    },
    settings: {
      uiLanguage: 'en',
      narrativeLanguage: 'en',
      experienceFocus: 'exploration',
      gameIntensity: 'standard'
    },
    player: {
      id: playerId,
      name: 'Hero',
      hardFacts: [],
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      attributes: [{ id: 'attribute:power', name: 'Power', value: 2 }],
      skills: [{ id: 'skill:attack', name: 'Attack', modifier: 3 }],
      abilities: [],
      resources: [{ id: 'resource:hero-health', name: 'Health', resourceRole: 'health', current: 20, min: 0, max: 20 }],
      statuses: [],
      inventory: [],
      equipment: []
    },
    // NPCs are fixture data only. This test does not add a producer or persist
    // any NPC inventory/equipment schema.
    actorInstances: [{
      instanceId: npcId,
      templateId: 'template:guard',
      name: 'Guard',
      presence: 'present',
      locationId: 'location:test',
      areaId: 'area:test',
      hardFacts: [],
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      resources: [{ id: 'resource:guard-vitality', name: 'Vitality', resourceRole: 'health', current: 10, min: 0, max: 10 }],
      statuses: [],
      relationships: {},
      knowledge: []
    }],
    locationState: {
      currentLocationId: 'location:test',
      currentAreaId: 'area:test',
      visitedAreaIds: ['area:test'],
      discoveredLocationIds: ['location:test'],
      sessionAreaOverlays: {}
    },
    scene: {
      areaId: 'area:test',
      actorInstanceIds: [npcId],
      actorInteractionModes: { [npcId]: 'present' },
      unresolvedEventIds: []
    },
    quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] }
  });

  return session;
}

function attackAssessment(targetId, { abilityRefs } = {}) {
  return {
    status: 'check-required',
    consequenceFamily: 'attack',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId },
    targetRefs: [{ id: targetId, kind: 'actor' }],
    ...(abilityRefs ? { abilityRefs } : {}),
    missingFacts: [],
    reason: 'A formal attack check is required.',
    checkSpec: {
      ruleId: 'attack',
      kind: 'attack',
      targetId,
      skillId: 'skill:attack',
      difficulty: 10
    }
  };
}

function attackRule() {
  return { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 10 };
}

function resolveAttack(session, { actorId, targetId, transactionId, seed, assessment = attackAssessment(targetId), genericCheckPolicy }) {
  return resolver.resolveTurn(session, {
    rawText: `Attack ${targetId}`,
    kind: 'attack',
    actorId,
    targetIds: [targetId],
    parameters: {},
    confidence: 1
  }, {
    transactionId,
    timestamp,
    seed,
    actionAssessment: assessment,
    checkRules: { attack: attackRule() },
    ...(genericCheckPolicy ? { genericCheckPolicy } : {})
  });
}

test('resolveActorMechanics exposes canonical Player and sparse NPC read views', () => {
  const session = createSession();
  const player = resolver.resolveActorMechanics(session, 'player');
  assert.ok(player);
  assert.equal(player.actorId, playerId);
  assert.equal(player.isPlayer, true);
  assert.deepEqual(player.actor, session.player);
  assert.deepEqual(player.resources, session.player.resources);
  assert.deepEqual(player.statuses, session.player.statuses);
  assert.deepEqual(player.attributes, session.player.attributes);
  assert.deepEqual(player.skills, session.player.skills);
  assert.deepEqual(player.abilities, session.player.abilities);
  assert.deepEqual(player.healthResources, [session.player.resources[0]]);
  assert.deepEqual(player.health, session.player.resources[0]);
  assert.ok(Array.isArray(player.inventory));
  assert.ok(Array.isArray(player.equipment));

  const npc = resolver.resolveActorMechanics(session, npcId);
  assert.ok(npc);
  assert.equal(npc.actorId, npcId);
  assert.equal(npc.isPlayer, false);
  assert.deepEqual(npc.actor, session.actorInstances[0]);
  assert.deepEqual(npc.resources, session.actorInstances[0].resources);
  assert.deepEqual(npc.statuses, session.actorInstances[0].statuses);
  assert.deepEqual(npc.attributes, []);
  assert.deepEqual(npc.skills, []);
  assert.deepEqual(npc.abilities, []);
  assert.deepEqual(npc.healthResources, [session.actorInstances[0].resources[0]]);
  assert.deepEqual(npc.health, session.actorInstances[0].resources[0]);
  assert.deepEqual(npc.inventory, []);
  assert.deepEqual(npc.equipment, []);

  assert.equal(resolver.resolveActorMechanics(session, 'actor:missing'), null);
});

test('resolveActorMechanics fails closed for dead, destroyed, departed, and offstage actors', () => {
  const session = createSession();
  for (const presence of ['dead', 'destroyed', 'departed', 'offstage']) {
    session.actorInstances[0].presence = presence;
    assert.equal(resolver.resolveActorMechanics(session, npcId).available, false, presence);
  }
  session.actorInstances[0].presence = 'present';
  assert.equal(resolver.resolveActorMechanics(session, npcId).available, true);

  session.player.statuses.push({ id: 'dead', name: 'Dead', source: 'rule' });
  assert.equal(resolver.resolveActorMechanics(session, playerId).available, false);
});

test('Player to NPC attack keeps canonical target Health authority on the current path', () => {
  const session = createSession();
  session.player.abilities = [{ id: 'ability:slash', name: 'Slash', damage: 5 }];
  const result = resolveAttack(session, {
    actorId: playerId,
    targetId: npcId,
    transactionId: 'tx:player-to-npc',
    seed: 'player-vs-npc',
    assessment: attackAssessment(npcId, { abilityRefs: [{ id: 'ability:slash', kind: 'ability' }] })
  });
  const damage = result.approvedOps.find(op => op.kind === 'combat.damage');
  assert.ok(damage, JSON.stringify(result));
  assert.equal(damage.attackerId, playerId);
  assert.equal(damage.targetActorId, npcId);
  assert.equal(damage.resourceId, 'resource:guard-vitality');
  assert.equal(damage.sourceRef, 'ability:slash');
  assert.ok(result.checks.some(check => check.kind === 'attack' && check.actorId === playerId));
});

test('attack checks remain available for a present target that cannot respond', () => {
  const session = createSession();
  session.actorInstances[0].capabilities.canRespond = false;
  const result = resolveAttack(session, {
    actorId: playerId,
    targetId: npcId,
    transactionId: 'tx:attack-unresponsive-target',
    seed: 'attack-unresponsive-target',
    assessment: attackAssessment(npcId)
  });
  assert.equal(result.checks.length, 1);
  assert.equal(result.semantics.handling, 'checked');
  assert.equal(result.assessment.checkSpec.targetId, npcId);
});

test('response-dependent non-attack actions still require a responding target', () => {
  const session = createSession();
  session.actorInstances[0].capabilities.canRespond = false;
  const result = resolver.resolveTurn(session, {
    rawText: 'Speak to the guard', kind: 'speak', actorId: playerId,
    targetIds: [npcId], parameters: {}, confidence: 1
  }, {
    transactionId: 'tx:speak-unresponsive-target',
    actionAssessment: {
      status: 'check-required', consequenceFamily: 'speech-social',
      normalizedIntent: { action: 'speak', execution: 'execute', targetId: npcId },
      targetRefs: [{ id: npcId, kind: 'actor' }], missingFacts: [],
      reason: 'A response-dependent social action requires a present respondent.',
      checkSpec: { ruleId: 'speak', kind: 'speak', targetId: npcId }
    },
    checkRules: { speak: { id: 'speak', kind: 'speak', skillId: 'skill:attack', difficulty: 10 } }
  });
  assert.equal(result.checks.length, 0, JSON.stringify(result));
  assert.deepEqual(result.approvedOps, []);
});

test('NPC to Player direct attack resolves through the same Resolver fixture and ignores Player equipment bonus', () => {
  const session = createSession();
  session.player.inventory = [{
    stackId: 'stack:heavy-blade',
    itemTemplateId: 'item:heavy-blade',
    name: 'Heavy blade',
    quantity: 1,
    data: { bonuses: [{ type: 'stat', variable: 'damage', value: 10 }] }
  }];
  session.player.equipment = [{ stackId: 'stack:heavy-blade', slotId: 'hand', equippedAt: timestamp }];
  const result = resolveAttack(session, {
    actorId: npcId,
    targetId: playerId,
    transactionId: 'tx:npc-to-player',
    seed: 'npc-success-2',
    genericCheckPolicy: { allowUntrained: true, defaultSkillId: 'skill:attack', defaultRisk: 'low' }
  });
  const damage = result.approvedOps.find(op => op.kind === 'combat.damage');
  assert.ok(damage, JSON.stringify(result));
  assert.equal(damage.attackerId, npcId);
  assert.equal(damage.targetActorId, playerId);
  assert.equal(damage.resourceId, 'resource:hero-health');
  // No NPC inventory/equipment is invented, and Player-only damage bonuses do
  // not leak into an NPC attack. Compare with the same attack without the
  // Player's equipped bonus; only the resolved Check outcome may vary damage.
  const unequipped = resolveAttack(createSession(), {
    actorId: npcId,
    targetId: playerId,
    transactionId: 'tx:npc-to-player:without-player-bonus',
    seed: 'npc-success-2',
    genericCheckPolicy: { allowUntrained: true, defaultSkillId: 'skill:attack', defaultRisk: 'low' }
  });
  const unEquippedDamage = unequipped.approvedOps.find(op => op.kind === 'combat.damage');
  assert.ok(unEquippedDamage, JSON.stringify(unequipped));
  assert.equal(damage.amount, unEquippedDamage.amount);
  assert.ok(result.checks.some(check => check.kind === 'attack' && check.actorId === npcId));
});

test('absent NPC attacker fails closed without authorizing combat Damage', () => {
  const session = createSession();
  session.actorInstances[0].presence = 'departed';
  const result = resolveAttack(session, {
    actorId: npcId,
    targetId: playerId,
    transactionId: 'tx:departed-npc',
    seed: 'npc-success-0',
    genericCheckPolicy: { allowUntrained: true, defaultSkillId: 'skill:attack', defaultRisk: 'low' }
  });
  assert.equal(result.approvedOps.some(op => op.kind === 'combat.damage'), false);
});

test('combat Damage cannot use a Check owned by an unrelated Attempt', () => {
  const session = createSession();
  const base = resolveAttack(session, {
    actorId: npcId,
    targetId: playerId,
    transactionId: 'tx:attempt-ownership',
    seed: 'npc-success-0',
    genericCheckPolicy: { allowUntrained: true, defaultSkillId: 'skill:attack', defaultRisk: 'low' }
  });
  const tampered = structuredClone(base);
  const attackAttempt = tampered.actionSet.attempts[0];
  const damage = attackAttempt.resolution.approvedOps.find(op => op.kind === 'combat.damage');
  assert.ok(damage, JSON.stringify(base));
  damage.checkId = 'tx:attempt-ownership:unrelated-check';
  const unrelatedCheck = {
    ...structuredClone(tampered.checks[0]),
    checkId: 'tx:attempt-ownership:unrelated-check',
    actorId: playerId,
    targetId: npcId
  };
  tampered.actionSet.attempts.push({
    attemptId: 'tx:attempt-ownership:attempt:2',
    actorId: playerId,
    intent: {
      contractVersion: 1,
      rawText: 'Observe',
      kind: 'simple-check',
      actorId: playerId,
      targetIds: [],
      parameters: {},
      confidence: 1
    },
    resolution: { outcome: unrelatedCheck.outcome, checks: [unrelatedCheck], approvedOps: [] }
  });
  tampered.checks = tampered.actionSet.attempts.flatMap(attempt => attempt.resolution.checks);
  tampered.approvedOps = tampered.actionSet.attempts.flatMap(attempt => attempt.resolution.approvedOps);
  const validation = resolver.validateTurnResolution(tampered, { normalize: false });
  assert.equal(validation.ok, false);
  assert.match(JSON.stringify(validation.errors), /same Attempt|owned by the same Attempt/i);
});
