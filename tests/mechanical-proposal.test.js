const test = require('node:test');
const assert = require('node:assert/strict');

const sessionV2 = require('../src/runtime/session-v2.js');
const resolver = require('../src/runtime/rule-resolver.js');
const reducer = require('../src/runtime/state-reducer.js');
const statusLifecycle = require('../src/runtime/status-lifecycle.js');

const mechanicsBinding = Object.freeze({
  'mechanics@1': { id: 'world-mechanics:task-hash', kind: 'mechanics-source' }
});

const checkRule = Object.freeze({
  id: 'rule:lock',
  kind: 'simple-check',
  skillId: 'skill:notice',
  difficulty: 10
});

function createSession({ focus = 5 } = {}) {
  return sessionV2.createSessionV2({
    sessionId: 'session:mechanical-proposal',
    timestamp: '2026-08-19T00:00:00Z',
    worldRef: {
      id: 'world:test', title: 'Test', version: '1', hash: 'hash',
      sourceLanguage: 'en', narrativeLanguage: 'en'
    },
    settings: {
      uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard'
    },
    player: {
      id: 'player',
      name: 'Player',
      resources: [
        { id: 'hp', name: 'HP', current: 10, min: 0, max: 10 },
        { id: 'focus', name: 'Focus', current: focus, min: 0, max: 10 }
      ],
      skills: [{ id: 'skill:notice', name: 'Notice', modifier: 2 }],
      inventory: []
    },
    actorInstances: [],
    locationState: {
      currentLocationId: 'location:room',
      currentAreaId: 'area:room',
      visitedAreaIds: ['area:room'],
      discoveredLocationIds: ['location:room'],
      sessionAreaOverlays: {}
    },
    scene: { areaId: 'area:room', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] }
  });
}

function action() {
  return {
    rawText: 'Inspect the lock',
    kind: 'simple-check',
    actorId: 'player',
    targetIds: [],
    parameters: {},
    confidence: 1
  };
}

function assessment(mechanicalProposal, overrides = {}) {
  const value = {
    status: 'check-required',
    consequenceFamily: 'utility',
    normalizedIntent: { action: 'simple-check', execution: 'execute' },
    targetRefs: [],
    itemRefs: [],
    abilityRefs: [],
    method: 'Inspect the lock.',
    missingFacts: [],
    checkSpec: { ruleId: checkRule.id, kind: checkRule.kind },
    reason: 'The action requires a resolved check.',
    ...overrides
  };
  if (mechanicalProposal !== undefined) value.mechanicalProposal = mechanicalProposal;
  return value;
}

function proposal({ difficultyAdjustment, resourceCosts, statusApplications, reviewedTags } = {}) {
  const value = {};
  if (difficultyAdjustment !== undefined) value.difficultyAdjustment = difficultyAdjustment;
  if (resourceCosts !== undefined) value.resourceCosts = resourceCosts;
  if (statusApplications !== undefined) value.statusApplications = statusApplications;
  if (reviewedTags !== undefined) value.reviewedTags = reviewedTags;
  return value;
}

function bleeding(overrides = {}) {
  return {
    targetActorId: 'player', statusName: 'Bleeding', timing: 'success', durationTurns: 1,
    periodicResourceEffects: [{ resourceId: 'hp', mode: 'fractionOfMax', amount: -0.05, rounding: 'nearest' }],
    sourceRefs: ['mechanics@1'], ...overrides
  };
}

function addPresentActor(session, id, name = id) {
  session.actorInstances.push({
    instanceId: id, templateId: `npc:${id}`, name, presence: 'present',
    locationId: 'location:room', areaId: 'area:room', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'health', name: 'Health', resourceRole: 'health', current: 20, min: 0, max: 20 }],
    statuses: [], relationships: {}, knowledge: []
  });
  session.scene.actorInstanceIds.push(id);
  session.scene.actorInteractionModes = { ...(session.scene.actorInteractionModes || {}), [id]: 'present' };
}

function resolveWithProposal(mechanicalProposal, {
  seed = 'failure',
  transactionId = `tx:mechanical:${seed}`,
  session = createSession(),
  assessmentOverrides = {},
  context = {}
} = {}) {
  const statusTargetDefaults = mechanicalProposal?.statusApplications?.length && !Object.prototype.hasOwnProperty.call(assessmentOverrides, 'targetRefs')
    ? {
        targetRefs: [{ id: 'player', kind: 'actor' }],
        normalizedIntent: { action: 'simple-check', execution: 'execute', targetId: 'player' },
        checkSpec: { ruleId: checkRule.id, kind: checkRule.kind, targetId: 'player' }
      }
    : {};
  return resolver.resolveTurn(session, action(), {
    transactionId,
    seed,
    adjudicated: true,
    actionAssessmentRequired: true,
    actionAssessment: assessment(mechanicalProposal, { ...statusTargetDefaults, ...assessmentOverrides }),
    turnLocalBindings: mechanicsBinding,
    checkRules: { [checkRule.id]: checkRule },
    ...context
  });
}

function diagnosticsFor(result, code) {
  return result.diagnostics.filter(entry => entry.policy === 'mechanical-proposal' && (!code || entry.code === code));
}

function costOps(result) {
  return result.approvedOps.filter(op => op.kind === 'resource.adjust');
}

test('valid source-bound Status is compiled by Runtime only on success', () => {
  const success = resolveWithProposal(proposal({ statusApplications: [bleeding()] }), { seed: 'tx:supported-attack-success', transactionId: 'tx:status-success' });
  assert.ok(['success', 'critical-success'].includes(success.checks[0].outcome));
  const op = success.approvedOps.find(entry => entry.kind === 'status.add');
  assert.ok(op);
  assert.equal(op.actorId, 'player');
  assert.equal(op.status.name, 'Bleeding');
  assert.equal(op.status.expiresAtTurn, 2);
  assert.deepEqual(op.status.data.periodicResourceEffects, [{ resourceId: 'hp', mode: 'fractionOfMax', amount: -0.05, rounding: 'nearest' }]);
  assert.deepEqual(op.status.data.sourceRefs, ['world-mechanics:task-hash']);

  const failure = resolveWithProposal(proposal({ statusApplications: [bleeding()] }), { seed: 'failure', transactionId: 'tx:status-failure' });
  assert.equal(failure.approvedOps.some(entry => entry.kind === 'status.add'), false);
});

test('source-bound Status creation persists and produces exactly one later 5% nearest pulse before expiry', () => {
  const live = createSession();
  live.actorInstances.push({
    instanceId: 'actor:foe', templateId: 'npc:foe', name: 'Living foe', presence: 'present',
    locationId: 'location:room', areaId: 'area:room', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'health', name: 'Health', resourceRole: 'health', current: 73, min: 0, max: 90 }],
    statuses: [], relationships: {}, knowledge: []
  });
  live.scene.actorInstanceIds.push('actor:foe');
  live.scene.actorInteractionModes = { 'actor:foe': 'present' };
  const application = bleeding({
    targetActorId: 'actor:foe',
    periodicResourceEffects: [{ resourceId: 'health', mode: 'fractionOfMax', amount: -0.05, rounding: 'nearest' }]
  });
  const attackRule = { id: 'rule:first-cut', kind: 'attack', skillId: 'skill:notice', targetId: 'actor:foe', difficulty: 10 };
  const result = resolveWithProposal(proposal({ statusApplications: [application] }), {
    session: live, seed: 'tx:supported-attack-success', transactionId: 'tx:first-cut',
    assessmentOverrides: {
      consequenceFamily: 'attack', targetRefs: [{ id: 'actor:foe', kind: 'actor' }],
      normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'actor:foe' },
      checkSpec: { ruleId: attackRule.id, kind: attackRule.kind, targetId: 'actor:foe' }
    },
    context: { checkRules: { [attackRule.id]: attackRule } }
  });
  const add = result.approvedOps.find(op => op.kind === 'status.add');
  assert.ok(add, JSON.stringify({ checks: result.checks, diagnostics: result.diagnostics }));
  const created = reducer.applyStateOps(live, result.approvedOps, { transactionId: 'tx:first-cut', timestamp: '2026-08-19T00:00:01Z', checks: result.checks });
  assert.equal(created.ok, true);
  created.session.turn = 1;
  const combatDamage = result.approvedOps.find(op => op.kind === 'combat.damage')?.amount || 0;
  assert.equal(created.session.actorInstances[0].resources[0].current, 73 - combatDamage, 'creation turn applies attack damage but no Status pulse');
  const persisted = created.session.actorInstances[0].statuses[0];
  assert.equal(persisted.expiresAtTurn, 2);
  assert.deepEqual(persisted.data.periodicResourceEffects[0], { resourceId: 'health', mode: 'fractionOfMax', amount: -0.05, rounding: 'nearest' });
  const lifecycle = statusLifecycle.planStatusLifecycleOps({ session: created.session, turn: 2, transactionId: 'tx:next-exchange' });
  assert.equal(lifecycle.ops.filter(op => op.kind === 'resource.adjust').length, 1);
  assert.equal(lifecycle.ops.find(op => op.kind === 'resource.adjust').delta, -5);
  assert.equal(lifecycle.ops.filter(op => op.kind === 'status.remove').length, 1);
  const expired = reducer.applyStateOps(created.session, lifecycle.ops, { transactionId: 'tx:next-exchange', timestamp: '2026-08-19T00:00:02Z' });
  assert.equal(expired.ok, true);
  assert.equal(expired.session.actorInstances[0].resources[0].current, 68 - combatDamage);
  assert.equal(expired.session.actorInstances[0].statuses.length, 0);
});

test('Status applications bind to canonical formal Attempt targets and reject present cross-target siblings', () => {
  const live = createSession();
  live.player.abilities = [{ id: 'ability:blade', name: 'Blade', damage: 2 }];
  addPresentActor(live, 'actor:a', 'Target A');
  addPresentActor(live, 'actor:b', 'Target B');
  const attackRule = { id: 'rule:target-a', kind: 'attack', skillId: 'skill:notice', targetId: 'actor:a', difficulty: 10 };
  const result = resolveWithProposal(proposal({
    resourceCosts: [{ actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['mechanics@1'] }],
    statusApplications: [
      bleeding({ targetActorId: 'actor@1', periodicResourceEffects: [{ resourceId: 'health', mode: 'fractionOfMax', amount: -0.05, rounding: 'nearest' }] }),
      bleeding({ targetActorId: 'actor:b', statusName: 'Poisoned', periodicResourceEffects: [{ resourceId: 'health', mode: 'fractionOfMax', amount: -0.05, rounding: 'nearest' }] }),
      bleeding({ targetActorId: 'player', statusName: 'Burning' })
    ]
  }), {
    session: live, seed: 'tx:supported-attack-success', transactionId: 'tx:target-binding',
    assessmentOverrides: {
      consequenceFamily: 'attack', targetRefs: [{ id: 'actor@1', kind: 'actor' }],
      abilityRefs: [{ id: 'ability:blade', kind: 'ability' }],
      normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'actor@1' },
      checkSpec: { ruleId: attackRule.id, kind: attackRule.kind, targetId: 'actor@1' }
    },
    context: {
      turnLocalBindings: { ...mechanicsBinding, 'actor@1': { id: 'actor:a', kind: 'actor' } },
      checkRules: { [attackRule.id]: attackRule }
    }
  });
  assert.equal(result.checks[0].targetId, 'actor:a');
  assert.ok(result.approvedOps.some(op => op.kind === 'combat.damage' && op.targetActorId === 'actor:a'));
  assert.deepEqual(result.approvedOps.filter(op => op.kind === 'status.add').map(op => [op.actorId, op.status.name]), [['actor:a', 'Bleeding']]);
  assert.ok(result.approvedOps.some(op => op.kind === 'resource.adjust' && op.actorId === 'player' && op.resourceId === 'focus'));
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-status-target-mismatch').length, 2);
});

test('same-proposal equivalent Status applications compile once and produce one later pulse', () => {
  const live = createSession();
  const result = resolveWithProposal(proposal({ statusApplications: [
    bleeding(),
    bleeding({ statusName: ' bleeding ' }),
    bleeding({ statusName: 'Burning' })
  ] }), { session: live, seed: 'tx:supported-attack-success', transactionId: 'tx:proposal-duplicate' });
  assert.deepEqual(result.approvedOps.filter(op => op.kind === 'status.add').map(op => op.status.name), ['Bleeding', 'Burning']);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-status-reapplication-unsupported').length, 1);
  const applied = reducer.applyStateOps(live, result.approvedOps, { transactionId: 'tx:proposal-duplicate', timestamp: '2026-08-19T00:00:01Z', checks: result.checks });
  assert.equal(applied.ok, true);
  applied.session.turn = 1;
  const bleedingStatusId = applied.session.player.statuses.find(status => status.name === 'Bleeding').id;
  const lifecycle = statusLifecycle.planStatusLifecycleOps({ session: applied.session, turn: 2, transactionId: 'tx:duplicate-next' });
  assert.equal(lifecycle.ops.filter(op => op.kind === 'resource.adjust' && op.reason.includes(bleedingStatusId)).length, 1);
});

test('Status proposal rejects reserved, foreign, unbound, and duplicate applications independently', () => {
  const active = createSession();
  active.player.statuses.push({ id: 'status:existing', name: 'Bleeding', source: 'fixture' });
  const result = resolveWithProposal(proposal({ statusApplications: [
    bleeding({ statusName: 'dead' }),
    bleeding({ targetActorId: 'actor:foreign', statusName: 'Poisoned' }),
    bleeding({ statusName: 'Poisoned', sourceRefs: ['unbound@9'] }),
    bleeding(),
    bleeding({ statusName: 'Burning' })
  ] }), { seed: 'tx:supported-attack-success', transactionId: 'tx:status-invalid-siblings', session: active });
  assert.deepEqual(result.approvedOps.filter(entry => entry.kind === 'status.add').map(entry => entry.status.name), ['Burning']);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-status-reserved').length, 1);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-status-actor-invalid').length, 1);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-source-invalid').length, 1);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-status-reapplication-unsupported').length, 1);
  assert.equal(active.player.statuses[0].id, 'status:existing');
});

test('Status proposal rejects an unknown target Resource without corrupting a valid sibling', () => {
  const result = resolveWithProposal(proposal({ statusApplications: [
    bleeding({ periodicResourceEffects: [{ resourceId: 'unknown', mode: 'fractionOfMax', amount: -0.05, rounding: 'nearest' }] }),
    bleeding({ statusName: 'Burning' })
  ] }), { seed: 'tx:supported-attack-success', transactionId: 'tx:status-resource' });
  assert.deepEqual(result.approvedOps.filter(entry => entry.kind === 'status.add').map(entry => entry.status.name), ['Burning']);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-status-resource-invalid').length, 1);
});

test('valid attempt cost is compiler-owned, source-bound, and uses the deterministic Attempt op id', () => {
  const result = resolveWithProposal(proposal({
    resourceCosts: [{
      actorId: 'player', resourceId: 'focus', amount: 2, timing: 'attempt', sourceRefs: ['mechanics@1']
    }]
  }), { seed: 'failure', transactionId: 'tx:attempt-cost' });

  assert.equal(result.checks[0].outcome, 'failure');
  const [cost] = costOps(result);
  assert.ok(cost);
  assert.equal(cost.opId, 'tx:attempt-cost:attempt:1:cost:1');
  assert.equal(cost.actorId, 'player');
  assert.equal(cost.resourceId, 'focus');
  assert.equal(cost.delta, -2);
  assert.equal(cost.kind, 'resource.adjust');
  assert.equal(cost.source, 'rule');
  assert.ok(cost.evidenceRefs.includes('world-mechanics:task-hash'));
  assert.equal(Object.hasOwn(cost, 'stateOps'), false);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-invalid').length, 0);

  const committed = reducer.applyStateOps(createSession(), result.approvedOps, {
    transactionId: result.transactionId,
    timestamp: '2026-08-19T00:00:01Z',
    checks: result.checks
  });
  assert.equal(committed.ok, true);
  assert.equal(committed.session.player.resources.find(item => item.id === 'focus').current, 3);
});

test('attempt costs still apply when the Check fails, while success-timed costs wait for success', () => {
  const mechanical = proposal({
    resourceCosts: [
      { actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['mechanics@1'] },
      { actorId: 'player', resourceId: 'focus', amount: 2, timing: 'success', sourceRefs: ['mechanics@1'] }
    ]
  });
  const failed = resolveWithProposal(mechanical, { seed: 'failure', transactionId: 'tx:cost-failure' });
  assert.equal(failed.checks[0].outcome, 'failure');
  assert.deepEqual(costOps(failed).map(op => ({ opId: op.opId, delta: op.delta })), [
    { opId: 'tx:cost-failure:attempt:1:cost:1', delta: -1 }
  ]);

  const succeeded = resolveWithProposal(mechanical, {
    seed: 'tx:supported-attack-success', transactionId: 'tx:cost-success'
  });
  assert.ok(['success', 'critical-success'].includes(succeeded.checks[0].outcome));
  assert.deepEqual(costOps(succeeded).map(op => ({ opId: op.opId, delta: op.delta })), [
    { opId: 'tx:cost-success:attempt:1:cost:1', delta: -1 },
    { opId: 'tx:cost-success:attempt:1:cost:2', delta: -2 }
  ]);
});

test('difficultyAdjustment changes only the resolved Check difficulty when its mechanics source is valid', () => {
  const baseline = resolveWithProposal(undefined, { seed: 'tx:supported-attack-success', transactionId: 'tx:difficulty-baseline' });
  const adjusted = resolveWithProposal(proposal({
    difficultyAdjustment: { value: 2, sourceRefs: ['mechanics@1'] }
  }), { seed: 'tx:supported-attack-success', transactionId: 'tx:difficulty-adjusted' });

  assert.equal(adjusted.checks[0].difficulty, baseline.checks[0].difficulty + 2);
  assert.equal(diagnosticsFor(adjusted, 'mechanical-proposal-invalid').length, 0);
  assert.equal(diagnosticsFor(adjusted, 'mechanical-proposal-source-invalid').length, 0);
});

test('invalid actor or resource costs block the Attempt without charging valid siblings', () => {
  const result = resolveWithProposal(proposal({
    resourceCosts: [
      { actorId: 'actor:unknown', resourceId: 'focus', amount: 9, timing: 'attempt', sourceRefs: ['mechanics@1'] },
      { actorId: 'player', resourceId: 'resource:unknown', amount: 9, timing: 'attempt', sourceRefs: ['mechanics@1'] },
      { actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['mechanics@1'] }
    ]
  }), { seed: 'failure', transactionId: 'tx:invalid-bindings' });

  assert.deepEqual(costOps(result), []);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-actor-invalid').length, 1);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-resource-invalid').length, 1);
  assert.deepEqual(result.checks, []);
  assert.equal(result.ruling.status, 'blocked');
});

test('nonnumeric resource state is rejected without turning the Turn into a resolver error', () => {
  const session = createSession();
  session.player.resources.find(item => item.id === 'focus').current = 'many';
  const result = resolveWithProposal(proposal({
    resourceCosts: [{ actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['mechanics@1'] }]
  }), { session, seed: 'failure', transactionId: 'tx:nonnumeric-resource' });

  assert.deepEqual(costOps(result), []);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-resource-nonnumeric').length, 1);
  assert.deepEqual(result.checks, []);
  assert.equal(result.ruling.status, 'blocked');
});

test('an unaffordable required cost blocks the Attempt before its Check', () => {
  const result = resolveWithProposal(proposal({
    resourceCosts: [{ actorId: 'player', resourceId: 'focus', amount: 6, timing: 'attempt', sourceRefs: ['mechanics@1'] }]
  }), { session: createSession({ focus: 5 }), seed: 'failure', transactionId: 'tx:unaffordable-cost' });

  assert.deepEqual(costOps(result), []);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-cost-unaffordable').length, 1);
  assert.deepEqual(result.checks, []);
  assert.equal(result.ruling.status, 'blocked');
});

test('malformed amount and timing costs block the Attempt with bounded diagnostics', () => {
  const malformed = [
    {
      code: 'mechanical-proposal-amount-invalid',
      cost: { actorId: 'player', resourceId: 'focus', amount: 0, timing: 'attempt', sourceRefs: ['mechanics@1'] }
    },
    {
      code: 'mechanical-proposal-amount-invalid',
      cost: { actorId: 'player', resourceId: 'focus', amount: 'two', timing: 'attempt', sourceRefs: ['mechanics@1'] }
    },
    {
      code: 'mechanical-proposal-amount-invalid',
      cost: { actorId: 'player', resourceId: 'focus', amount: '2', timing: 'attempt', sourceRefs: ['mechanics@1'] }
    },
    {
      code: 'mechanical-proposal-timing-unsupported',
      cost: { actorId: 'player', resourceId: 'focus', amount: 1, timing: 'round', sourceRefs: ['mechanics@1'] }
    }
  ];
  for (const [index, entry] of malformed.entries()) {
    const result = resolveWithProposal(proposal({ resourceCosts: [entry.cost] }), {
      seed: 'failure', transactionId: `tx:malformed:${index}`
    });
    assert.deepEqual(costOps(result), [], entry.code);
    assert.equal(diagnosticsFor(result, entry.code).length, 1, entry.code);
    assert.deepEqual(result.checks, []);
    assert.equal(result.ruling.status, 'blocked');
  }
});

test('duplicate costs compile once and report one bounded duplicate diagnostic', () => {
  const cost = { actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['mechanics@1'] };
  const result = resolveWithProposal(proposal({ resourceCosts: [cost, { ...cost }] }), {
    seed: 'failure', transactionId: 'tx:duplicate-cost'
  });

  assert.equal(costOps(result).length, 1);
  assert.equal(costOps(result)[0].opId, 'tx:duplicate-cost:attempt:1:cost:1');
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-cost-duplicate').length, 1);
  assert.equal(result.checks[0].outcome, 'failure');
});

test('invalid and missing cost sources block the entire Attempt', () => {
  const result = resolveWithProposal(proposal({
    resourceCosts: [
      { actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['unbound@9'] },
      { actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt' },
      { actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['mechanics@1'] }
    ],
    difficultyAdjustment: { value: 1, sourceRefs: ['unbound@9'] }
  }), { seed: 'failure', transactionId: 'tx:source-boundary' });

  assert.deepEqual(costOps(result), []);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-source-invalid').length, 2);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-invalid').length, 1);
  assert.deepEqual(result.checks, []);
  assert.equal(result.ruling.status, 'blocked');
});

test('reviewedTags are diagnostics-only and cannot introduce StateOps', () => {
  const result = resolveWithProposal(proposal({
    reviewedTags: [{ tag: 'state-op:resource.adjust', sourceRefs: ['mechanics@1'] }]
  }), { seed: 'failure', transactionId: 'tx:unsupported-tag' });

  assert.deepEqual(costOps(result), []);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-tag-unsupported').length, 1);
  assert.equal(result.checks[0].outcome, 'failure');
});

test('unknown proposal fields and result-shaped cost properties cannot gain authority', () => {
  const result = resolveWithProposal({
    stateOps: [{ kind: 'resource.adjust' }],
    resourceCosts: [{
      actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['mechanics@1'],
      outcome: 'success'
    }]
  }, { seed: 'failure', transactionId: 'tx:proposal-injection' });

  assert.deepEqual(costOps(result), []);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-invalid').length, 2);
  assert.deepEqual(result.checks, []);
  assert.equal(result.ruling.status, 'blocked');
});

test('absence of MechanicalProposal preserves the existing one-Attempt resolution behavior', () => {
  const baseline = resolveWithProposal(undefined, { seed: 'failure', transactionId: 'tx:no-proposal-baseline' });
  const absent = resolveWithProposal(undefined, { seed: 'failure', transactionId: 'tx:no-proposal-absent' });

  assert.deepEqual(absent.checks.map(check => ({ ...check, checkId: undefined })), baseline.checks.map(check => ({ ...check, checkId: undefined })));
  assert.deepEqual(absent.approvedOps, baseline.approvedOps);
  assert.equal(absent.actionSet.contractVersion, 1);
  assert.equal(absent.actionSet.attempts.length, 1);
  assert.equal(absent.actionSet.primaryAttemptId, 'tx:no-proposal-absent:attempt:1');
  assert.equal(absent.actionSet.attempts[0].mechanicalProposal, undefined);
  assert.equal(diagnosticsFor(absent).length, 0);
});

function createCostedAttackSession() {
  const session = createSession();
  session.player.abilities = [{ id: 'ability:blade', name: 'Blade', damage: 4, cooldown: 2 }];
  addPresentActor(session, 'actor:foe', 'Foe');
  return session;
}

function resolveCostedAttack(session, resourceCosts, transactionId = 'tx:atomic-attack') {
  const attackRule = { id: 'rule:costed-attack', kind: 'attack', skillId: 'skill:notice', targetId: 'actor:foe', difficulty: 10 };
  return resolveWithProposal(proposal({ resourceCosts }), {
    session, seed: 'tx:supported-attack-success', transactionId,
    assessmentOverrides: {
      consequenceFamily: 'attack',
      normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'actor:foe' },
      targetRefs: [{ id: 'actor:foe', kind: 'actor' }],
      abilityRefs: [{ id: 'ability:blade', kind: 'ability' }],
      checkSpec: { ruleId: attackRule.id, kind: 'attack', targetId: 'actor:foe' }
    },
    context: { checkRules: { [attackRule.id]: attackRule } }
  });
}

test('costed attack commits damage, required cost and cooldown atomically and replay charges once', () => {
  const session = createCostedAttackSession();
  const cost = { actorId: 'player', resourceId: 'focus', amount: 3, timing: 'attempt', sourceRefs: ['mechanics@1'] };
  const result = resolveCostedAttack(session, [cost]);
  assert.ok(['success', 'critical-success'].includes(result.checks[0].outcome));
  const damage = result.approvedOps.find(op => op.kind === 'combat.damage');
  assert.ok(damage);
  assert.equal(costOps(result)[0].delta, -3);
  assert.equal(result.approvedOps.filter(op => op.kind === 'ability.use').length, 1);
  const options = { transactionId: result.transactionId, timestamp: '2026-08-19T00:00:01Z', checks: result.checks };
  const committed = reducer.applyStateOps(session, result.approvedOps, options);
  assert.equal(committed.ok, true);
  assert.equal(committed.session.player.resources.find(resource => resource.id === 'focus').current, 2);
  assert.equal(committed.session.actorInstances[0].resources[0].current, 20 - damage.amount);
  const replay = reducer.applyStateOps(committed.session, result.approvedOps, options);
  assert.equal(replay.ok, true);
  assert.deepEqual(replay.session.player.resources, committed.session.player.resources);
  assert.deepEqual(replay.session.actorInstances[0].resources, committed.session.actorInstances[0].resources);
  assert.equal(replay.appliedOps.length, 0);
});

test('unaffordable or invalid required attack costs produce no damage, charge or cooldown', () => {
  const baseCost = { actorId: 'player', resourceId: 'focus', amount: 3, timing: 'attempt', sourceRefs: ['mechanics@1'] };
  for (const [index, cost] of [
    { ...baseCost, amount: 6 },
    { ...baseCost, actorId: 'actor:foe' },
    { ...baseCost, resourceId: 'unknown' },
    { ...baseCost, sourceRefs: ['unbound@9'] }
  ].entries()) {
    const session = createCostedAttackSession();
    const result = resolveCostedAttack(session, [cost], `tx:blocked-attack:${index}`);
    assert.equal(result.ruling.status, 'blocked');
    assert.deepEqual(result.checks, []);
    assert.deepEqual(result.approvedOps, []);
    assert.equal(session.player.resources.find(resource => resource.id === 'focus').current, 5);
    assert.equal(session.actorInstances[0].resources[0].current, 20);
  }
});

test('combined attempt and success costs reserve the same resource before an attack', () => {
  const cost = { actorId: 'player', resourceId: 'focus', amount: 3, timing: 'attempt', sourceRefs: ['mechanics@1'] };
  const result = resolveCostedAttack(createCostedAttackSession(), [cost, { ...cost, timing: 'success' }], 'tx:combined-costs');
  assert.equal(result.ruling.status, 'blocked');
  assert.deepEqual(result.checks, []);
  assert.deepEqual(result.approvedOps, []);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-cost-unaffordable').length, 1);
});

test('missing, ambiguous or unusable combat health blocks an attack before costs and cooldown', () => {
  const cost = { actorId: 'player', resourceId: 'focus', amount: 3, timing: 'attempt', sourceRefs: ['mechanics@1'] };
  const scenarios = [
    health => { delete health.resourceRole; },
    (health, actor) => { actor.resources.push({ ...health, id: 'other-health' }); },
    health => { health.current = 'unknown'; },
    health => { health.min = 1; },
    health => { health.id = ''; }
  ];
  for (const [index, mutate] of scenarios.entries()) {
    const session = createCostedAttackSession();
    mutate(session.actorInstances[0].resources[0], session.actorInstances[0]);
    const result = resolveCostedAttack(session, [cost], `tx:health-blocked:${index}`);
    assert.equal(result.ruling.status, 'blocked');
    assert.deepEqual(result.checks, []);
    assert.deepEqual(result.approvedOps, []);
    assert.ok(result.diagnostics.some(entry => entry.policy === 'combat-damage' && entry.code.startsWith('combat-health-authority-')));
  }
});

test('zero remaining health remains a valid combat authority and free abilities remain executable', () => {
  const session = createCostedAttackSession();
  session.actorInstances[0].resources[0].current = 0;
  const cost = { actorId: 'player', resourceId: 'focus', amount: 3, timing: 'attempt', sourceRefs: ['mechanics@1'] };
  const zero = resolveCostedAttack(session, [cost], 'tx:zero-health');
  assert.ok(['success', 'critical-success'].includes(zero.checks[0].outcome));
  assert.equal(zero.approvedOps.some(op => op.kind === 'combat.damage'), false);
  assert.equal(costOps(zero)[0].delta, -3);
  const free = resolveCostedAttack(createCostedAttackSession(), undefined, 'tx:free-attack');
  assert.ok(free.approvedOps.some(op => op.kind === 'combat.damage'));
  assert.deepEqual(costOps(free), []);
});

test('distinct costs at the same timing are summed while identical suggestions charge once', () => {
  const cost = { actorId: 'player', resourceId: 'focus', amount: 3, timing: 'attempt', sourceRefs: ['mechanics@1'] };
  const blocked = resolveCostedAttack(createCostedAttackSession(), [cost, { ...cost, amount: 4 }], 'tx:distinct-unaffordable');
  assert.equal(blocked.ruling.status, 'blocked');
  assert.deepEqual(blocked.approvedOps, []);
  assert.deepEqual(blocked.checks, []);
  const paid = resolveCostedAttack(createCostedAttackSession(), [
    { ...cost, amount: 1 }, { ...cost, amount: 2 }, { ...cost, amount: 1 }
  ], 'tx:distinct-paid');
  assert.deepEqual(costOps(paid).map(op => op.delta), [-1, -2]);
  assert.equal(diagnosticsFor(paid, 'mechanical-proposal-cost-duplicate').length, 1);
});
