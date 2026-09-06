const test = require('node:test');
const assert = require('node:assert/strict');
const sessionRuntime = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');
const reducer = require('../src/runtime/state-reducer.js');

const timestamp = '2026-08-21T02:00:00Z';

function createSession() {
  return sessionRuntime.createSessionV2({
    sessionId: 'session:compound', timestamp,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player', name: 'Player', resources: [],
      inventory: [
        { stackId: 'stack:blade', itemTemplateId: 'item:blade', name: 'Blade', quantity: 1 },
        { stackId: 'stack:ring', itemTemplateId: 'item:ring', name: 'Ring', quantity: 1 }
      ], equipment: []
    },
    actorInstances: [],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'], discoveredLocationIds: ['location:a'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

function createResourceCompoundSession() {
  const current = createSession();
  current.player.resources = [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 15, min: 0, max: 10 }];
  current.player.inventory.find(item => item.stackId === 'stack:ring').data = {
    bonuses: [{ type: 'resource', variable: 'hp', value: 5 }]
  };
  current.player.inventory.push({ stackId: 'stack:spend', itemTemplateId: 'item:spend', name: 'Tonic', quantity: 1 });
  current.player.equipment = [{ stackId: 'stack:ring', slotId: null, equippedAt: timestamp }];
  return current;
}

const automatic = (action, stackId) => ({
  status: 'automatic', consequenceFamily: 'utility', normalizedIntent: { action, execution: 'execute' }, targetRefs: [],
  itemRefs: [{ id: stackId, kind: 'item' }], abilityRefs: [], method: `${action} ${stackId}`,
  missingFacts: [], reason: 'The deterministic Equipment action is available.'
});

const automaticUnequip = stackId => ({
  status: 'automatic', consequenceFamily: 'utility', normalizedIntent: { action: 'unequip', execution: 'execute' }, targetRefs: [],
  itemRefs: [{ id: stackId, kind: 'item' }], abilityRefs: [], method: `unequip ${stackId}`,
  missingFacts: [], reason: 'The deterministic Equipment action is available.'
});

const allowed = method => ({
  status: 'allowed', consequenceFamily: 'narrative-only', normalizedIntent: { action: 'free-action', execution: 'execute' }, targetRefs: [],
  itemRefs: [], abilityRefs: [], method, missingFacts: [], reason: 'Narrative-only action.'
});

function begin(current, transactionId, attempts, runtimeContext = {}) {
  return gm.beginTurnV2(current, {
    action: 'Perform the ordered actions.', transactionId, now: timestamp,
    actionAssessmentRequired: true,
    actionAssessment: { attempts },
    actionAdjudicationAudit: { taskName: 'generateActionInfo', modelCallCount: 1 }
  }, sessionRuntime, runtimeContext);
}

function combatAssessment(targetId) {
  return {
    status: 'check-required', consequenceFamily: 'attack',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId },
    targetRefs: [{ id: targetId, kind: 'actor' }], itemRefs: [], abilityRefs: [{ id: 'ability:blade', kind: 'ability' }],
    method: `Strike ${targetId}.`, requiredFacts: [], satisfiedFacts: [], missingFacts: [], authoritativeEvidence: [],
    checkSpec: { kind: 'attack', targetId, skillId: 'skill:attack', difficulty: 10 },
    allowedOutcomeScope: ['describe the locally resolved attack check'], forbiddenOutcomeClaims: [],
    reason: 'The present target and local attack stat support a formal attack check.'
  };

}

test('one input resolves two and three Player Attempts against cumulative candidate state', () => {
  const two = begin(createSession(), 'tx:compound:two', [automatic('equip', 'stack:blade'), automatic('equip', 'stack:ring')]);
  assert.equal(two.resolution.actionSet.attempts.length, 2);
  assert.deepEqual(two.resolution.actionSet.attempts.map(attempt => attempt.attemptId), ['tx:compound:two:attempt:1', 'tx:compound:two:attempt:2']);
  assert.deepEqual(two.resolution.approvedOps.map(op => op.stackId), ['stack:blade', 'stack:ring']);
  const committed = reducer.applyStateOps(createSession(), two.resolution.approvedOps, { transactionId: 'tx:compound:commit', timestamp, checks: two.resolution.checks });
  assert.equal(committed.ok, true);
  assert.deepEqual(committed.session.player.equipment.map(entry => entry.stackId), ['stack:blade', 'stack:ring']);

  const three = begin(createSession(), 'tx:compound:three', [automatic('equip', 'stack:blade'), automatic('equip', 'stack:ring'), allowed('Survey the result.')]);
  assert.equal(three.resolution.actionSet.attempts.length, 3);
  assert.deepEqual(three.resolution.actionSet.attempts.map(attempt => attempt.resolution.outcome), ['automatic-success', 'automatic-success', 'none']);
  assert.equal(three.actionAssessment.attempts.length, 3);
  assert.equal(three.actionAdjudicationAudit.attemptCount, 3);
  assert.equal(three.plan.narrativeBrief.fixedResolution.attempts.length, 3);
});

test('compound combat Attempts retain ordered results for multiple same-name targets in the provider envelope', async () => {
  const base = createSession();
  base.player.skills = [{ id: 'skill:attack', name: 'Attack', modifier: 3 }];
  base.player.abilities = [{ id: 'ability:blade', name: 'Blade', damage: 2 }];
  base.actorInstances = ['a', 'b'].map((suffix, index) => ({
    instanceId: `actor:compound-${suffix}`, templateId: `npc:compound-${suffix}`, name: 'Target',
    presence: 'present', locationId: 'location:a', areaId: 'area:a', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: `health:compound-${suffix}`, name: 'Health', resourceRole: 'health', current: 10, min: 0, max: 10 }],
    statuses: [], relationships: {}, knowledge: []
  }));
  base.scene.actorInstanceIds = base.actorInstances.map(actor => actor.instanceId);
  base.scene.actorInteractionModes = Object.fromEntries(base.scene.actorInstanceIds.map(id => [id, 'present']));
  const transaction = begin(base, 'tx:compound:combat', [
    combatAssessment(base.actorInstances[0].instanceId),
    combatAssessment(base.actorInstances[1].instanceId)
  ]);
  assert.equal(transaction.resolution.actionSet.attempts.length, 2);
  const combatResults = transaction.plan.narrativeBrief.combat.combatResults;
  assert.equal(combatResults.length, 2);
  assert.deepEqual(combatResults.map(result => result.attemptId), [
    'tx:compound:combat:attempt:1', 'tx:compound:combat:attempt:2'
  ]);
  assert.deepEqual(combatResults.map(result => result.target?.name), ['Target', 'Target']);
  assert.deepEqual(combatResults.map(result => result.target?.ref), ['actor@2', 'actor@3']);
  assert.equal(combatResults.every(result => result.attemptId && result.checkId && Object.hasOwn(result, 'appliedDamage')), true);
  const { buildMessages } = await import('../scripts/ai-narrative-smoke.mjs');
  const providerEnvelope = JSON.parse(buildMessages({
    ...transaction.plan.narrativeBrief,
    targetCharacters: '700–1000 Unicode characters as flexible guidance'
  })[1].content);
  const providerResults = providerEnvelope.resolvedResult.combat.combatResults;
  assert.deepEqual(providerResults.map(result => result.target), [
    { ref: 'actor@2', name: 'Target' },
    { ref: 'actor@3', name: 'Target' }
  ]);
  assert.equal(JSON.stringify(providerResults).includes(base.actorInstances[0].instanceId), false);
  assert.equal(JSON.stringify(providerResults).includes(base.actorInstances[1].instanceId), false);
  assert.equal(JSON.stringify(providerEnvelope.resolvedResult.attempts).includes(base.actorInstances[0].instanceId), false);
  assert.equal(JSON.stringify(providerEnvelope.resolvedResult.attempts).includes(base.actorInstances[1].instanceId), false);
});

test('blocked Attempt stops later proposals while preserving earlier executable consequences', () => {
  const blocked = { ...allowed('The second action is blocked.'), status: 'blocked', reason: 'A required precondition is unavailable.' };
  const transaction = begin(createSession(), 'tx:compound:stop', [automatic('equip', 'stack:blade'), blocked, automatic('equip', 'stack:ring')]);
  assert.equal(transaction.resolution.actionSet.attempts.length, 1);
  assert.deepEqual(transaction.resolution.approvedOps.map(op => op.stackId), ['stack:blade']);
  assert.equal(transaction.resolution.diagnostics.some(entry => entry.code === 'attempt-blocked'), true);
});

test('sequence hard bound rejects zero or more than three proposals', () => {
  assert.throws(() => begin(createSession(), 'tx:compound:none', []), error => error.code === 'action-sequence-count-invalid');
  assert.throws(() => begin(createSession(), 'tx:compound:four', [allowed('1'), allowed('2'), allowed('3'), allowed('4')]), error => error.code === 'action-sequence-count-invalid');
});

test('compound equipment attempts retain one Attempt-owned clamp and preserve the cumulative candidate', () => {
  const base = createResourceCompoundSession();
  const transaction = begin(base, 'tx:compound:resource:swap', [
    automaticUnequip('stack:ring'),
    automatic('equip', 'stack:ring')
  ]);
  const attempts = transaction.resolution.actionSet.attempts;
  const firstClamps = attempts[0].resolution.approvedOps.filter(op => op.kind === 'resource.adjust' && op.clamp === true);
  const secondClamps = attempts[1].resolution.approvedOps.filter(op => op.kind === 'resource.adjust' && op.clamp === true);
  assert.equal(firstClamps.length, 1);
  assert.equal(secondClamps.length, 0);
  assert.equal(transaction.resolution.approvedOps.filter(op => op.opId === firstClamps[0].opId).length, 1);
  assert.deepEqual(transaction.resolution.approvedOps, attempts.flatMap(attempt => attempt.resolution.approvedOps));

  const committed = reducer.applyStateOps(base, transaction.resolution.approvedOps, {
    transactionId: 'tx:compound:resource:swap:commit', timestamp, checks: transaction.resolution.checks
  });
  assert.equal(committed.ok, true);
  assert.equal(committed.appliedOps.filter(op => op.opId === firstClamps[0].opId).length, 1);
  assert.equal(committed.session.player.resources[0].current, 10);
  assert.equal(committed.session.player.equipment.some(entry => entry.stackId === 'stack:ring'), true);
  assert.equal(require('../src/runtime/resource-authority.js').effectiveResourceMax(committed.session, 'player', 'hp'), 15);
});

test('compound expanded StateOps reach V2 staging as one persistent Reducer commit', () => {
  const base = createResourceCompoundSession();
  const transaction = begin(base, 'tx:compound:resource:staged', [
    automaticUnequip('stack:ring'),
    automatic('equip', 'stack:ring')
  ]);
  const blockId = 'block:compound-resource';
  const staged = gm.stageTurnV2(transaction, {
    turnPlan: { id: transaction.id },
    draft: {
      blocks: [{ id: blockId, type: 'narration', text: 'The ring settles back into place.' }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, [blockId]]))
    }
  }, sessionRuntime, base);
  assert.equal(staged.nextSession.player.resources[0].current, 10);
  assert.equal(staged.nextSession.player.equipment.some(entry => entry.stackId === 'stack:ring'), true);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'resource.adjust' && op.clamp === true).length, 1);
  assert.equal(staged.nextSession.transactions.auditRecords.filter(record => record.transactionId === transaction.id).length, 1);
});

test('compound unequip, re-equip, then spend resolves against the clamped intermediate candidate', () => {
  const base = createResourceCompoundSession();
  const transaction = begin(base, 'tx:compound:resource:spend', [
    automaticUnequip('stack:ring'),
    automatic('equip', 'stack:ring'),
    automatic('use-item', 'stack:spend')
  ], { resolverContext: { itemRules: { 'item:spend': { resourceId: 'hp', delta: -5, consumeQuantity: 1 } } } });
  const attempts = transaction.resolution.actionSet.attempts;
  assert.equal(attempts.length, 3);
  assert.equal(attempts[0].resolution.approvedOps.filter(op => op.kind === 'resource.adjust' && op.clamp === true).length, 1);
  assert.equal(attempts[2].resolution.approvedOps.some(op => op.kind === 'resource.adjust' && op.resourceId === 'hp' && op.delta === -5), true);

  const committed = reducer.applyStateOps(base, transaction.resolution.approvedOps, {
    transactionId: 'tx:compound:resource:spend:commit', timestamp, checks: transaction.resolution.checks
  });
  assert.equal(committed.ok, true);
  assert.equal(committed.session.player.resources[0].current, 5);
});

test('single compound Attempt keeps the existing direct unequip clamp behavior', () => {
  const base = createResourceCompoundSession();
  const transaction = begin(base, 'tx:compound:resource:single', [automaticUnequip('stack:ring')]);
  const committed = reducer.applyStateOps(base, transaction.resolution.approvedOps, {
    transactionId: 'tx:compound:resource:single:commit', timestamp, checks: transaction.resolution.checks
  });
  assert.equal(committed.ok, true);
  assert.equal(committed.session.player.resources[0].current, 10);
  assert.equal(committed.appliedOps.filter(op => op.kind === 'resource.adjust' && op.clamp === true).length, 1);
});
