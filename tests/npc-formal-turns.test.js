const assert = require('node:assert/strict');
const { test } = require('node:test');
const facade = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');
const npcPlanner = require('../src/runtime/npc-turn-planner.js');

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
    agencyByAssessment: [['attack']], actionAssessment: assessment(npcId),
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

function abilityTurn(live, fields = {}, plannerOverride) {
  return gm.beginTurnV2(live, {
    action: 'Strike the guard', transactionId: 'tx:npc-formal', now: timestamp,
    actionAssessmentRequired: true, agencyByAssessment: [['attack']], actionAssessment: assessment(npcId),
    npcPlanner: plannerOverride || (() => ({ actorRef: npcId, kind: 'attack', targetRefs: [{ id: playerId, kind: 'actor' }], ...fields }))
  }, facade, {});
}

test('F19 selected owned numeric Ability reaches shared damage and final Narrator with fixed check', async () => {
  const live = session();
  live.actorInstances[0].abilities = [
    { id: 'ability:weak', name: 'Same name', damage: 1 },
    { id: 'ability:strong', name: 'Same name', data: { damage: 1000 } }
  ];
  const weak = abilityTurn(live, { abilityRef: 'ability:weak', method: 'Uses an unrelated description' });
  const strong = abilityTurn(live, { abilityRef: 'ability:strong', method: 'Uses an unrelated description' });
  const npcAttempt = tx => tx.resolution.actionSet.attempts[1];
  assert.deepEqual(npcAttempt(weak).resolution.checks, npcAttempt(strong).resolution.checks);
  const damage = tx => npcAttempt(tx).resolution.approvedOps.find(op => op.kind === 'combat.damage');
  assert.equal(damage(weak).amount, 2);
  assert.equal(damage(strong).amount, 20);
  assert.equal(damage(weak).sourceRef, 'ability:weak');
  assert.equal(damage(strong).sourceRef, 'ability:strong');
  for (const [tx, ref] of [[weak, 'ability:weak'], [strong, 'ability:strong']]) {
    assert.deepEqual(npcAttempt(tx).assessment.abilityRefs, [{ id: ref, kind: 'ability' }]);
    assert.ok(tx.resolution.diagnostics.some(entry => entry.assessment?.abilityRefs?.[0]?.id === ref), JSON.stringify(tx.resolution.diagnostics));
    assert.equal(tx.npcPlanning.proposal.abilityRef, ref);
  }
  const { buildMessages } = await import('../scripts/ai-narrative-smoke.mjs');
  const envelope = JSON.parse(buildMessages(strong.plan.narrativeBrief)[1].content);
  const results = envelope.resolvedResult.combat.combatResults;
  assert.equal(results.length, 2);
  assert.deepEqual(results[1].means, { abilityRef: 'ability:strong', name: 'Same name' });
  assert.equal(results[1].appliedDamage, undefined);
  assert.equal(results[1].harmOccurred, true);
  assert.equal(results[1].targetState, 'dying');
  assert.equal(strong.plan.narrativeBrief.combat.combatResults[1].appliedDamage, 20);
  assert.ok(results[1].checkId);
  assert.match(results[1].attacker.ref, /^actor@/);
  assert.match(results[1].target.ref, /^actor@/);
});

test('F19 omitted means keeps generic damage and method never binds an Ability', () => {
  const live = session();
  const proposal = npcPlanner.normalizeProposal({ actorRef: npcId, kind: 'attack', targetRefs: [playerId], method: 'Club' }, { candidateSession: live }).proposal;
  assert.equal(proposal.fallbackReason, 'npc-attack-means-omitted');
  assert.equal(Object.hasOwn(proposal, 'abilityRef'), false);
  const tx = abilityTurn(live, { method: 'Club' });
  assert.equal(tx.npcPlanning.proposal.fallbackReason, 'npc-attack-means-omitted');
  const damage = tx.resolution.actionSet.attempts[1].resolution.approvedOps.find(op => op.kind === 'combat.damage');
  assert.equal(damage.amount, 3);
  assert.equal(Object.hasOwn(damage, 'sourceRef'), false);
  assert.equal(Object.hasOwn(tx.plan.narrativeBrief.combat.combatResults[1], 'means'), false);
});

test('F19 foreign, unknown, malformed and unsupported refs reject the NPC while preserving Player results', () => {
  const live = session();
  live.actorInstances.push({ ...structuredClone(live.actorInstances[0]), instanceId: 'npc:other', abilities: [{ id: 'ability:other', name: 'Club', damage: 1000 }] });
  live.actorInstances[0].abilities.push({ id: 'ability:dice', name: 'Club', damage: '1d6' });
  const baseline = abilityTurn(live, {}, () => ({}));
  for (const [abilityRef, code] of [
    ['ability:other', 'npc-proposal-ability-not-owned'], ['ability:slash', 'npc-proposal-ability-not-owned'],
    ['ability:unknown', 'npc-proposal-ability-unresolved'], ['ability:dice', 'npc-proposal-ability-unsupported'],
    [null, 'npc-proposal-ability-unresolved'], ['', 'npc-proposal-ability-unresolved'],
    [{ id: 'ability:club' }, 'npc-proposal-ability-unresolved'], [' ability:club', 'npc-proposal-ability-unresolved']
  ]) {
    const tx = abilityTurn(live, { abilityRef, method: 'Club' });
    assert.deepEqual(tx.resolution.actionSet.attempts, baseline.resolution.actionSet.attempts);
    assert.deepEqual(tx.resolution.approvedOps, baseline.resolution.approvedOps);
    assert.ok(tx.resolution.diagnostics.some(entry => entry.code === code), JSON.stringify(tx.resolution.diagnostics));
  }
});

test('F19 request catalogs are bounded actor-owned snapshots and reject unsupported structured rules', () => {
  const live = session();
  const actor = live.actorInstances[0];
  actor.abilities = Array.from({ length: 20 }, (_, index) => ({ id: `ability:${index}`, name: 'X'.repeat(200), damage: index + 1 }));
  actor.abilities.unshift({ id: 'ability:rules', name: 'Rules', damage: 10, cooldown: 10, requirements: [{ type: 'trait', variable: 'Halfling', amount: 1 }] });
  actor.abilities.unshift({ id: 'ability:conflict', name: 'Conflict', damage: 1, data: { damage: 2 } });
  const before = structuredClone(live);
  let observed;
  abilityTurn(live, {}, request => { observed = request.actors[0]; return {}; });
  assert.equal(observed.attackMeans.length, 16);
  assert.equal(observed.attackMeans.every(means => means.name.length === 120 && Object.keys(means).length === 2), true);
  assert.deepEqual(observed.attackMeans, npcPlanner.selectableAttackMeans(actor));
  assert.equal(observed.attackMeans.some(means => means.abilityRef === 'ability:slash'), false);
  for (const abilityRef of ['ability:rules', 'ability:conflict', 'ability:19']) {
    const result = npcPlanner.normalizeProposal({ actorRef: npcId, kind: 'attack', targetRefs: [playerId], abilityRef }, { candidateSession: live });
    assert.equal(result.code, 'npc-proposal-ability-unsupported');
  }
  assert.deepEqual(live, before);
});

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
    agencyByAssessment: [['attack']], actionAssessment: assessment(npcId),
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
    action: 'Wait', transactionId: 'tx:npc-dead', now: timestamp, agencyByAssessment: [[]], actionAssessment: freeActionAssessment(),
    npcPlanner: () => ({ actorRef: npcId, kind: 'attack', targetRefs: [{ id: playerId, kind: 'actor' }] })
  }, facade, {});
  assert.equal(deadTransaction.resolution.actionSet.attempts.length, 1);

  const sparse = session();
  sparse.actorInstances[0].resources = [];
  const sparseTransaction = gm.beginTurnV2(sparse, {
    action: 'Wait', transactionId: 'tx:npc-sparse', now: timestamp, agencyByAssessment: [[]], actionAssessment: freeActionAssessment()
  }, facade, {});
  assert.equal(sparseTransaction.resolution.actionSet.attempts.length, 1);

  const sparseChecked = session();
  sparseChecked.actorInstances[0].resources = [];
  const sparseCheckedTransaction = gm.beginTurnV2(sparseChecked, {
    action: 'Strike the guard', transactionId: 'tx:npc-sparse-checked', now: timestamp,
    actionAssessmentRequired: true, agencyByAssessment: [['attack']], actionAssessment: assessment(npcId),
    npcPlanner: () => ({ actorRef: npcId, kind: 'attack', targetRefs: [{ id: playerId, kind: 'actor' }] })
  }, facade, {});
  const sparseAttempt = sparseCheckedTransaction.resolution.actionSet.attempts[1];
  assert.ok(sparseAttempt.resolution.checks.some(check => check.actorId === npcId));
  assert.equal(sparseAttempt.resolution.approvedOps.some(op => op.kind === 'combat.damage'), false);
});

test('invalid NPC proposals and unavailable planners leave the Player Turn intact', () => {
  const omitted = gm.beginTurnV2(session(), {
    action: 'Strike the guard', transactionId: 'tx:npc-omitted', now: timestamp,
    actionAssessmentRequired: true, agencyByAssessment: [['attack']], actionAssessment: assessment(npcId)
  }, facade, {});
  assert.equal(omitted.resolution.actionSet.attempts.length, 1);
  assert.ok(omitted.npcPlanning.diagnostics.some(item => item.code === 'npc-planner-unavailable'));

  const invalid = gm.beginTurnV2(session(), {
    action: 'Strike the guard', transactionId: 'tx:npc-invalid', now: timestamp,
    actionAssessmentRequired: true, agencyByAssessment: [['attack']], actionAssessment: assessment(npcId),
    npcPlanner: () => ({ actorRef: 'npc:missing', kind: 'attack', targetRefs: [{ id: playerId, kind: 'actor' }] })
  }, facade, {});
  assert.equal(invalid.resolution.actionSet.attempts.length, 1);
  assert.ok(invalid.npcPlanning.diagnostics.some(item => item.code === 'npc-proposal-actor-unresolved' || item.code === 'npc-proposal-actor-ineligible'));

  const unavailable = gm.beginTurnV2(session(), {
    action: 'Strike the guard', transactionId: 'tx:npc-unavailable', now: timestamp,
    actionAssessmentRequired: true, agencyByAssessment: [['attack']], actionAssessment: assessment(npcId),
    npcPlanner: async () => ({ actorRef: npcId, kind: 'attack', targetRefs: [{ id: playerId, kind: 'actor' }] })
  }, facade, {});
  assert.equal(unavailable.resolution.actionSet.attempts.length, 1);
  assert.ok(unavailable.npcPlanning.diagnostics.some(item => item.code === 'npc-planner-unavailable'));
});

function npcCostRecognition(amount, mode = 'fixed') {
  return [{
    abilityId: 'ability:club', mode,
    resourceCosts: amount ? [{
      actorId: npcId, resourceId: 'stamina', amount, timing: 'attempt',
      sourceRefs: [`npc-mechanics:${npcId}`, 'ability:club']
    }] : []
  }];
}

test('described NPC ability uses explicit free recognition and keeps the original formal check', () => {
  const live = session();
  const plain = abilityTurn(live, { abilityRef: 'ability:club' });
  live.actorInstances[0].abilities[0].description = 'Swing the club without a resource fee.';
  const unrecognized = abilityTurn(live, { abilityRef: 'ability:club' });
  assert.equal(unrecognized.resolution.actionSet.attempts[1].resolution.checks.length, 0);
  assert.ok(unrecognized.resolution.diagnostics.some(row => row.code === 'ability-cost-unresolved'));
  const recognized = abilityTurn(live, { abilityRef: 'ability:club', abilityCosts: npcCostRecognition(0) });
  const attempt = recognized.resolution.actionSet.attempts[1];
  assert.deepEqual(attempt.resolution.checks, plain.resolution.actionSet.attempts[1].resolution.checks);
  const binding = attempt.resolution.approvedOps.find(op => op.kind === 'ability.use').costBinding;
  assert.deepEqual(binding.resourceCosts, []);
  assert.equal(attempt.resolution.approvedOps.some(op => op.kind === 'resource.adjust'), false);
});

test('NPC fee crosses the real World Agency request and bridge, persists, and invalidates on source change', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const reducer = require('../src/runtime/state-reducer.js');
  const live = session();
  const actor = live.actorInstances[0];
  actor.abilities[0].description = 'Spend 5 stamina to strike with the club.';
  actor.abilities[0].cost = '5 stamina';
  actor.resources.push({ id: 'stamina', name: 'Stamina', current: 15, min: 0, max: 15 });
  const transaction = gm.beginTurnV2(live, {
    action: 'Strike the guard', transactionId: 'tx:npc-fee-bridge', now: timestamp,
    actionAssessmentRequired: true, agencyByAssessment: [['attack']], actionAssessment: assessment(npcId),
    deferWorldAgencyPlanning: true
  }, facade, {});
  const bridge = createAiBridge({ port: 0, planWorldAgency: async messages => {
    assert.match(messages[0].content, /npcAction\.abilityCosts/);
    const candidate = JSON.parse(messages[1].content).npcCandidates[0];
    const means = candidate.attackMeans.find(entry => entry.abilityRef === 'ability:club');
    assert.equal(means.description, actor.abilities[0].description);
    assert.equal(means.cost, actor.abilities[0].cost);
    assert.equal(means.costBinding, undefined);
    assert.equal(candidate.resources.find(entry => entry.id === 'stamina').current, 15);
    return { value: { npcAction: {
      actorRef: candidate.id, kind: 'attack', targetRefs: [playerId],
      abilityRef: means.abilityRef, abilityCosts: npcCostRecognition(5)
    } }, model: 'fixture', latencyMs: 1, usage: { total_tokens: 2 } };
  } });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/world-agency-plan`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ request: transaction.worldAgencyPlanningRequest })
    });
    assert.equal(response.status, 200);
    gm.applyWorldAgencyPlanV2(transaction, live, (await response.json()).plan);
  } finally { await bridge.close(); }
  const costs = transaction.resolution.approvedOps.filter(op => op.kind === 'resource.adjust' && op.actorId === npcId);
  assert.equal(costs.length, 1);
  assert.equal(costs[0].delta, -5);
  const applied = reducer.applyStateOps(live, transaction.resolution.approvedOps, {
    transactionId: transaction.id, timestamp, checks: transaction.resolution.checks
  });
  assert.equal(applied.ok, true, JSON.stringify(applied.errors));
  const reloaded = facade.createSessionV2(JSON.parse(JSON.stringify(applied.session)));
  assert.equal(reloaded.actorInstances[0].resources.find(resource => resource.id === 'stamina').current, 10);
  assert.equal(reloaded.actorInstances[0].abilities[0].costBinding.resourceCosts[0].amount, 5);
  const projected = npcPlanner.projectCandidate(reloaded.actorInstances[0]).attackMeans[0];
  assert.equal(projected.costBinding.sourceText, undefined);
  assert.equal(projected.costBinding.resourceCosts[0].amount, 5);
  const reused = abilityTurn(reloaded, { abilityRef: 'ability:club' });
  assert.equal(reused.resolution.actionSet.attempts[1].resolution.checks.length, 1);
  assert.equal(reused.resolution.approvedOps.filter(op => op.kind === 'resource.adjust' && op.actorId === npcId).length, 1);
  reloaded.actorInstances[0].abilities[0].description += ' Revised source.';
  assert.equal(npcPlanner.projectCandidate(reloaded.actorInstances[0]).attackMeans[0].costBinding, undefined);
  const stale = abilityTurn(reloaded, { abilityRef: 'ability:club' });
  assert.equal(stale.resolution.actionSet.attempts[1].resolution.checks.length, 0);
  assert.ok(stale.resolution.diagnostics.some(row => row.code === 'ability-cost-unresolved'));
});

test('NPC required fees block insufficient or invalid recognition and contextual fees stay unbound', () => {
  const live = session();
  live.actorInstances[0].abilities[0].description = 'Spend stamina to swing the club.';
  live.actorInstances[0].resources.push({ id: 'stamina', name: 'Stamina', current: 4, min: 0, max: 10 });
  const foreignCost = npcCostRecognition(1);
  foreignCost[0].resourceCosts[0].actorId = playerId;
  const invalidSource = npcCostRecognition(1);
  invalidSource[0].resourceCosts[0].sourceRefs = ['source:invented'];
  for (const abilityCosts of [npcCostRecognition(5), foreignCost, invalidSource, null]) {
    const tx = abilityTurn(live, { abilityRef: 'ability:club', abilityCosts });
    const attempt = tx.resolution.actionSet.attempts[1];
    assert.equal(attempt.resolution.checks.length, 0);
    assert.deepEqual(attempt.resolution.approvedOps, []);
    assert.ok(tx.resolution.actionSet.attempts[0].resolution.checks.length);
  }
  const contextual = abilityTurn(live, { abilityRef: 'ability:club', abilityCosts: npcCostRecognition(1, 'contextual') });
  const attempt = contextual.resolution.actionSet.attempts[1];
  assert.equal(attempt.resolution.checks.length, 1);
  assert.equal(attempt.resolution.approvedOps.filter(op => op.kind === 'resource.adjust').length, 1);
  assert.equal(attempt.resolution.approvedOps.some(op => op.costBinding), false);
});
