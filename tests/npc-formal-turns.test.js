const assert = require('node:assert/strict');
const { test } = require('node:test');
const facade = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');

const timestamp = '2026-08-20T00:00:00.000Z';
const playerId = 'player:hero';
const npcId = 'npc:guard';

function session({ npcHealth = 100, npcPresence = 'present' } = {}) {
  return facade.createSessionV2({
    sessionId: 'session:npc-formal',
    timestamp,
    worldRef: { id: 'world:test', title: 'NPC test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard', livingWorld: false },
    player: {
      id: playerId,
      name: 'Hero',
      hardFacts: [],
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      attributes: [],
      skills: [{ id: 'skill:attack', name: 'Attack', modifier: 3 }],
      abilities: [{ id: 'ability:slash', name: 'Slash', damage: 5 }],
      resources: [{ id: 'health:hero', name: 'Health', resourceRole: 'health', current: 20, min: 0, max: 20 }],
      statuses: [],
      inventory: [],
      equipment: []
    },
    actorInstances: [{
      instanceId: npcId,
      templateId: 'template:guard',
      name: 'Guard',
      presence: npcPresence,
      locationId: 'location:test',
      areaId: 'area:test',
      hardFacts: [],
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      resources: [{ id: 'health:guard', name: 'Health', resourceRole: 'health', current: npcHealth, min: 0, max: npcHealth }],
      abilities: [{ id: 'ability:club', name: 'Club', damage: 10 }],
      statuses: [],
      relationships: {},
      knowledge: []
    }],
    locationState: {
      currentLocationId: 'location:test',
      currentAreaId: 'area:test',
      visitedAreaIds: ['area:test'],
      discoveredAreaIds: ['area:test'],
      discoveredLocationIds: ['location:test'],
      sessionAreaOverlays: { 'area:test': { name: 'Test area', locationName: 'Test location', exits: [] } }
    },
    scene: { areaId: 'area:test', actorInstanceIds: [npcId], actorInteractionModes: { [npcId]: 'present' }, unresolvedEventIds: [] },
    quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] },
    transactions: { lastTransactionId: null, appliedOpIds: [], auditRecords: [] },
    migration: { fromVersion: null, warnings: [], conflicts: [] }
  });
}

function assessment(targetId) {
  return {
    status: 'check-required',
    consequenceFamily: 'attack',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId },
    targetRefs: [{ id: targetId, kind: 'actor' }],
    missingFacts: [],
    reason: 'The target is present and supports a local attack check.',
    checkSpec: { ruleId: 'attack', kind: 'attack', targetId, skillId: 'skill:attack', difficulty: 10 }
  };
}

function begin(sessionValue, transactionId = 'tx:npc-formal') {
  return gm.beginTurnV2(sessionValue, {
    action: 'Strike the guard',
    transactionId,
    now: timestamp,
    actionAssessmentRequired: true,
    actionAssessment: assessment(npcId),
    npcPlanner: () => ({ actorRef: npcId, kind: 'attack', targetRefs: [{ id: playerId, kind: 'actor' }] })
  }, facade, {});
}

function freeActionAssessment() {
  return {
    status: 'allowed',
    consequenceFamily: 'narrative-only',
    normalizedIntent: { action: 'free-action', execution: 'execute' },
    targetRefs: [], requiredFacts: [], satisfiedFacts: [], missingFacts: [], authoritativeEvidence: [],
    allowedOutcomeScope: ['describe a non-mutating action'], forbiddenOutcomeClaims: ['unsubmitted state changes'], reason: 'No lasting state change is requested.'
  };
}

test('formal NPC planning appends one post-Player Attempt and keeps Player primary', async () => {
  const transaction = begin(session());
  const attempts = transaction.resolution.actionSet.attempts;
  assert.deepEqual(attempts.map(attempt => attempt.attemptId), ['tx:npc-formal:attempt:1', 'tx:npc-formal:attempt:2']);
  assert.equal(transaction.resolution.actionSet.primaryAttemptId, 'tx:npc-formal:attempt:1');
  assert.equal(attempts[1].actorId, npcId);
  assert.ok(attempts[1].resolution.checks.some(check => check.actorId === npcId));
  assert.ok(transaction.resolution.approvedOps.some(op => op.kind === 'combat.damage' && op.attackerId === npcId && op.targetActorId === playerId));
  assert.ok(transaction.plan.requiredFacts.some(fact => fact.id === `npc-attempt:${npcId}`));
  assert.ok(transaction.plan.narrativeBrief.combat?.additionalConsequences?.some(entry => entry.attacker?.id === npcId));
  const combatResults = transaction.plan.narrativeBrief.combat?.combatResults || [];
  assert.equal(combatResults.length, 2);
  assert.deepEqual(combatResults.map(result => result.attemptId), ['tx:npc-formal:attempt:1', 'tx:npc-formal:attempt:2']);
  assert.equal(combatResults.every(result => result.attemptId && result.checkId && result.outcome && Object.hasOwn(result, 'appliedDamage')), true);
  assert.equal(combatResults.every(result => result.attacker?.ref?.startsWith('actor@') && result.target?.ref?.startsWith('actor@')), true);
  const { buildMessages } = await import('../scripts/ai-narrative-smoke.mjs');
  const providerEnvelope = JSON.parse(buildMessages({ ...transaction.plan.narrativeBrief, targetCharacters: '700–1000 Unicode characters as flexible guidance' })[1].content);
  assert.equal(providerEnvelope.resolvedResult.combat.combatResults.length, 2);
  assert.deepEqual(providerEnvelope.resolvedResult.combat.combatResults.map(result => result.checkId), combatResults.map(result => result.checkId));
  assert.equal(providerEnvelope.resolvedResult.attempts.every(attempt => /^actor@\d+$/u.test(attempt.actorRef)), true, JSON.stringify(providerEnvelope.resolvedResult.attempts));
  assert.equal(providerEnvelope.resolvedResult.combat.combatResults.every(result => (
    /^actor@\d+$/u.test(result.attacker.ref) && /^actor@\d+$/u.test(result.target.ref)
  )), true);
});

test('NPC planner sees the post-Player candidate and dead or sparse actors fail closed', () => {
  let observedCandidate;
  const live = session({ npcHealth: 100 });
  const transaction = gm.beginTurnV2(live, {
    action: 'Strike the guard',
    transactionId: 'tx:npc-post-player',
    now: timestamp,
    actionAssessmentRequired: true,
    actionAssessment: assessment(npcId),
    planningTriggerPlan: {
      ops: [{
        opId: 'tx:npc-post-player:planning', kind: 'settings.update', source: 'system',
        reason: 'Test planning state is part of the post-Player candidate.', evidenceRefs: [],
        settings: { livingWorld: true }
      }],
      diagnostics: []
    },
    npcPlanner: ({ candidateSession }) => {
      observedCandidate = candidateSession;
      return { actorRef: npcId, kind: 'attack', targetRefs: [{ id: playerId, kind: 'actor' }] };
    }
  }, facade, {});
  assert.ok(observedCandidate && observedCandidate !== live);
  assert.equal(observedCandidate.settings.livingWorld, true);
  assert.equal(transaction.resolution.actionSet.attempts.length, 2);

  const dead = session({ npcPresence: 'dead' });
  const deadTransaction = gm.beginTurnV2(dead, {
    action: 'Wait', transactionId: 'tx:npc-dead', now: timestamp, actionAssessment: freeActionAssessment(),
    npcPlanner: () => ({ actorRef: npcId, kind: 'attack', targetRefs: [{ id: playerId, kind: 'actor' }] })
  }, facade, {});
  assert.equal(deadTransaction.resolution.actionSet.attempts.length, 1);

  const sparse = session();
  sparse.actorInstances[0].resources = [];
  const sparseTransaction = gm.beginTurnV2(sparse, {
    action: 'Wait', transactionId: 'tx:npc-sparse', now: timestamp, actionAssessment: freeActionAssessment()
  }, facade, {});
  assert.equal(sparseTransaction.resolution.actionSet.attempts.length, 1);

  const sparseChecked = session();
  sparseChecked.actorInstances[0].resources = [];
  const sparseCheckedTransaction = gm.beginTurnV2(sparseChecked, {
    action: 'Strike the guard', transactionId: 'tx:npc-sparse-checked', now: timestamp,
    actionAssessmentRequired: true, actionAssessment: assessment(npcId),
    npcPlanner: () => ({ actorRef: npcId, kind: 'attack', targetRefs: [{ id: playerId, kind: 'actor' }] })
  }, facade, {});
  const sparseAttempt = sparseCheckedTransaction.resolution.actionSet.attempts[1];
  assert.ok(sparseAttempt.resolution.checks.some(check => check.actorId === npcId));
  assert.equal(sparseAttempt.resolution.approvedOps.some(op => op.kind === 'combat.damage'), false);
});

test('invalid NPC proposals and unavailable planners leave the Player Turn intact', () => {
  const omitted = gm.beginTurnV2(session(), {
    action: 'Strike the guard', transactionId: 'tx:npc-omitted', now: timestamp,
    actionAssessmentRequired: true, actionAssessment: assessment(npcId)
  }, facade, {});
  assert.equal(omitted.resolution.actionSet.attempts.length, 1);
  assert.ok(omitted.npcPlanning.diagnostics.some(item => item.code === 'npc-planner-unavailable'));

  const invalid = gm.beginTurnV2(session(), {
    action: 'Strike the guard', transactionId: 'tx:npc-invalid', now: timestamp,
    actionAssessmentRequired: true, actionAssessment: assessment(npcId),
    npcPlanner: () => ({ actorRef: 'npc:missing', kind: 'attack', targetRefs: [{ id: playerId, kind: 'actor' }] })
  }, facade, {});
  assert.equal(invalid.resolution.actionSet.attempts.length, 1);
  assert.ok(invalid.npcPlanning.diagnostics.some(item => item.code === 'npc-proposal-actor-unresolved' || item.code === 'npc-proposal-actor-ineligible'));

  const unavailable = gm.beginTurnV2(session(), {
    action: 'Strike the guard', transactionId: 'tx:npc-unavailable', now: timestamp,
    actionAssessmentRequired: true, actionAssessment: assessment(npcId),
    npcPlanner: async () => ({ actorRef: npcId, kind: 'attack', targetRefs: [{ id: playerId, kind: 'actor' }] })
  }, facade, {});
  assert.equal(unavailable.resolution.actionSet.attempts.length, 1);
  assert.ok(unavailable.npcPlanning.diagnostics.some(item => item.code === 'npc-planner-unavailable'));
});
