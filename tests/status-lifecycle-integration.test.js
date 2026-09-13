const test = require('node:test');
const assert = require('node:assert/strict');

const facade = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');
const resolver = require('../src/runtime/rule-resolver.js');

const now = index => `2026-09-11T10:0${index}:00Z`;

function session({ health = 1, statuses = [] } = {}) {
  return facade.createSessionV2({
    sessionId: 'session:status-integration', timestamp: now(0), revision: 0, turn: 5,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player', name: 'Player', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
      traits: [], attributes: [], resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: health, min: 0, max: 10 }],
      statuses, skills: [], abilities: [], inventory: [], equipment: []
    },
    actorInstances: [],
    locationState: { currentLocationId: 'location:home', currentAreaId: 'area:home', visitedAreaIds: ['area:home'], discoveredLocationIds: ['location:home'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:home', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] },
    transactions: { lastTransactionId: null, appliedOpIds: [], auditRecords: [] }, migration: { fromVersion: null, warnings: [], conflicts: [] }
  });
}

function freeAction(action, timestamp, extras = {}) {
  return {
    action, now: timestamp, transactionId: `tx:status:${timestamp}`,
    agencyByAssessment: [[]], actionAssessment: {
      status: 'allowed', consequenceFamily: 'narrative-only',
      normalizedIntent: { action: 'free-action', execution: 'execute' }, targetRefs: [], requiredFacts: [],
      satisfiedFacts: [], missingFacts: [], authoritativeEvidence: [], allowedOutcomeScope: ['describe a non-mutating action'],
      forbiddenOutcomeClaims: ['unsubmitted state changes'], reason: 'The test action is a bounded free action.'
    },
    ...extras
  };
}

function draftFor(transaction, text = 'The turn passes.') {
  return {
    turnPlan: { id: transaction.id }, renderedText: text,
    draft: {
      blocks: [{ id: 'block:status', type: 'narration', text }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }, evidence: {}
    }
  };
}

function pulseStatus({ expiresAtTurn = 6, amount = -2 } = {}) {
  return {
    id: 'status:bleeding', name: 'Bleeding', source: 'rule', expiresAtTurn,
    data: { periodicResourceEffects: [{ resourceId: 'hp', mode: 'flat', amount }] }
  };
}

function npc({ id = 'actor:npc', health = 4, statuses = [] } = {}) {
  return {
    instanceId: id, templateId: `npc:${id.replace(/^actor:/u, '')}`, name: 'NPC', presence: 'present',
    locationId: 'location:home', areaId: 'area:home', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: health, min: 0, max: 10 }],
    statuses, relationships: {}, knowledge: []
  };
}

test('real GM begin/stage path applies the lifecycle pulse before existing mortality planning', () => {
  const live = session({ health: 1, statuses: [pulseStatus()] });
  live.actorInstances = [npc({ health: 4, statuses: [pulseStatus({ expiresAtTurn: 7, amount: -1 })] })];
  const transaction = gm.beginTurnV2(live, freeAction('Wait', now(1)), facade, {});
  const lifecycleDamage = transaction.resolution.approvedOps.find(op => op.kind === 'resource.adjust' && op.timing === 'end-of-turn');
  assert.ok(lifecycleDamage, JSON.stringify(transaction.resolution.diagnostics));
  assert.equal(lifecycleDamage.delta, -2);
  assert.equal(lifecycleDamage.clamp, true);
  assert.ok(transaction.resolution.approvedOps.some(op => op.kind === 'status.remove' && op.statusId === 'status:bleeding'));
  assert.ok(transaction.resolution.approvedOps.some(op => op.kind === 'status.add' && op.status?.id === 'dying'));

  const staged = gm.stageTurnV2(transaction, draftFor(transaction), facade, live);
  assert.equal(staged.nextSession.turn, 6);
  assert.equal(staged.nextSession.player.resources.find(resource => resource.id === 'hp').current, 0);
  assert.equal(staged.nextSession.player.statuses.some(status => status.id === 'status:bleeding'), false);
  assert.equal(staged.nextSession.player.statuses.some(status => status.id === 'dying'), true);
  assert.equal(staged.nextSession.actorInstances[0].resources.find(resource => resource.id === 'hp').current, 3);
  assert.equal(staged.nextSession.actorInstances[0].statuses.some(status => status.id === 'status:bleeding'), true);
});

test('production GM preview and Narrator messages use actual clamped resource transitions', async () => {
  const { buildMessages } = await import('../scripts/ai-narrative-smoke.mjs');
  for (const scenario of [
    { label: 'max-positive', health: 10, delta: 3, expected: undefined },
    { label: 'min-negative', health: 0, delta: -3, expected: undefined },
    { label: 'actual-loss', health: 8, delta: -3, expected: 'loss' },
    { label: 'actual-gain', health: 4, delta: 3, expected: 'gain' }
  ]) {
    const live = session({ health: scenario.health, statuses: [pulseStatus({ amount: scenario.delta })] });
    const transaction = gm.beginTurnV2(live, freeAction('Wait', `2026-09-11T11:0${Math.abs(scenario.delta)}:00Z`), facade, {});
    const op = transaction.resolution.approvedOps.find(entry => entry.kind === 'resource.adjust');
    const projected = transaction.plan.narrativeBrief.fixedResolution.approvedOps.find(entry => entry.opId === op.opId);
    assert.equal(projected.appliedDirection, scenario.expected || 'unchanged');
    const envelope = JSON.parse(buildMessages({ ...transaction.plan.narrativeBrief, targetCharacters: transaction.plan.narrativeBrief.targetLength })[1].content);
    const consequence = envelope.resolvedResult.approvedConsequences.find(entry => entry.opId === op.opId);
    assert.equal(consequence.direction, scenario.expected);
    assert.equal(consequence.delta, undefined);
    assert.equal(consequence.amount, undefined);
    const serialized = JSON.stringify(consequence);
    assert.doesNotMatch(serialized, /"before"|"after"|"current"|"max"/);
  }
});

test('Resolver ignores stale forbiddenActions while an active formal Status still contributes its block data', () => {
  const live = session({ health: 8, statuses: [{
    id: 'status:stale-lock', name: 'Stale lock', source: 'rule', expiresAtTurn: 5,
    data: { forbiddenActions: ['attack'] }
  }] });
  assert.deepEqual(resolver.resolveActorMechanics(live, 'player').statuses, []);
  live.player.statuses[0].expiresAtTurn = 7;
  assert.deepEqual(resolver.resolveActorMechanics(live, 'player').statuses.map(status => status.id), ['status:stale-lock']);
});

test('same-turn treatment suppresses the integrated lifecycle pulse and survives save reload', () => {
  const live = session({ health: 8, statuses: [pulseStatus()] });
  const treatment = {
    opId: 'treatment:bleeding', kind: 'status.remove', source: 'rule', reason: 'The treatment removes Bleeding.', evidenceRefs: ['test:treatment'],
    actorId: 'player', statusId: 'status:bleeding', timing: 'end-of-turn'
  };
  const transaction = gm.beginTurnV2(live, freeAction('Treat the wound', now(2), { planningTriggerPlan: { ops: [treatment] } }), facade, {});
  assert.equal(transaction.resolution.approvedOps.some(op => op.kind === 'resource.adjust' && op.timing === 'end-of-turn'), false);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, 'The wound is treated.'), facade, live);
  assert.equal(staged.nextSession.player.resources.find(resource => resource.id === 'hp').current, 8);
  assert.equal(staged.nextSession.player.statuses.some(status => status.id === 'status:bleeding'), false);
  const reloaded = JSON.parse(JSON.stringify(staged.nextSession));
  assert.equal(facade.validateSessionV2(reloaded).ok, true);
  assert.equal(reloaded.player.statuses.some(status => status.id === 'status:bleeding'), false);
});

test('committed Narrative Retry reuses presentation state without running lifecycle again', () => {
  const live = session({ health: 5, statuses: [pulseStatus({ expiresAtTurn: null, amount: -1 })] });
  const transaction = gm.beginTurnV2(live, freeAction('Wait', now(3)), facade, {});
  const staged = gm.stageTurnV2(transaction, draftFor(transaction), facade, live);
  const afterPulse = staged.nextSession.player.resources.find(resource => resource.id === 'hp').current;
  assert.equal(afterPulse, 4);

  const reloaded = JSON.parse(JSON.stringify(staged.nextSession));
  const retry = gm.buildCommittedNarrativeRetryV2(reloaded);
  const retried = gm.stageCommittedNarrativeRetryV2(reloaded, retry, draftFor(retry, 'The retried presentation remains unchanged.'), now(4));
  assert.equal(retried.nextSession.player.resources.find(resource => resource.id === 'hp').current, 4);
  assert.equal(retried.appliedOps.length, 0);
  assert.equal(retried.nextSession.turn, reloaded.turn);
});

test('deferred World Agency applies lifecycle once when the deferred plan is finalized', () => {
  const live = session({ health: 8, statuses: [pulseStatus({ expiresAtTurn: 6, amount: -1 })] });
  const transaction = gm.beginTurnV2(live, freeAction('Wait', now(5), { deferWorldAgencyPlanning: true }), facade, {});
  assert.equal(transaction.resolution.approvedOps.some(op => op.kind === 'resource.adjust' && op.timing === 'end-of-turn'), false);
  gm.applyWorldAgencyPlanV2(transaction, live, {}, {});
  const pulse = transaction.resolution.approvedOps.find(op => op.kind === 'resource.adjust' && op.timing === 'end-of-turn');
  assert.ok(pulse, JSON.stringify(transaction.resolution.diagnostics));
  assert.equal(transaction.worldAgencyBaseResolution.approvedOps.some(op => op.opId === pulse.opId), false);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction), facade, live);
  assert.equal(staged.nextSession.player.resources.find(resource => resource.id === 'hp').current, 7);
});

test('a formally blocked committed Turn still runs lifecycle cleanup before the narrative boundary', () => {
  const live = session({ health: 8, statuses: [pulseStatus({ expiresAtTurn: 6, amount: -1 })] });
  live.actorInstances = [npc({ id: 'actor:departed', health: 10 })];
  live.actorInstances[0].presence = 'departed';
  const options = freeAction('Talk to the departed actor', now(6));
  options.actionAssessment = {
    ...options.actionAssessment,
    status: 'blocked',
    consequenceFamily: 'narrative-only',
    normalizedIntent: { action: 'interact', execution: 'execute', targetId: 'actor:departed' },
    targetRefs: [{ id: 'actor:departed', kind: 'actor' }],
    reason: 'The target is no longer present.'
  };
  const transaction = gm.beginTurnV2(live, options, facade, {});
  assert.equal(transaction.resolution.semantics.handling, 'diegetic-blocked');
  assert.ok(transaction.resolution.approvedOps.some(op => op.kind === 'resource.adjust' && op.timing === 'end-of-turn'));
  assert.ok(transaction.resolution.approvedOps.some(op => op.kind === 'status.remove' && op.statusId === 'status:bleeding'));
});

test('existing dying deadline remains authoritative after a lifecycle turn', () => {
  const live = session({ health: 0, statuses: [{
    id: 'dying', name: 'Dying', source: 'rule',
    data: { healthResourceId: 'hp', enteredTurn: 5, deathEligibleTurn: 7, causedByOpId: 'damage:old' }
  }] });
  const transaction = gm.beginTurnV2(live, freeAction('Wait', now(6)), facade, {});
  assert.equal(transaction.resolution.approvedOps.some(op => op.kind === 'status.add' && op.status?.id === 'dead'), false);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction), facade, live);
  assert.equal(staged.nextSession.player.statuses.some(status => status.id === 'dying'), true);

  const next = staged.nextSession;
  const deadlineTransaction = gm.beginTurnV2(next, freeAction('Wait', now(7)), facade, {});
  assert.equal(deadlineTransaction.resolution.approvedOps.some(op => op.kind === 'status.add' && op.status?.id === 'dead'), true);
});
