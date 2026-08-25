const test = require('node:test');
const assert = require('node:assert/strict');

const sessionV2 = require('../src/runtime/session-v2.js');
const resolver = require('../src/runtime/rule-resolver.js');
const reducer = require('../src/runtime/state-reducer.js');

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

function proposal({ difficultyAdjustment, resourceCosts, reviewedTags } = {}) {
  const value = {};
  if (difficultyAdjustment !== undefined) value.difficultyAdjustment = difficultyAdjustment;
  if (resourceCosts !== undefined) value.resourceCosts = resourceCosts;
  if (reviewedTags !== undefined) value.reviewedTags = reviewedTags;
  return value;
}

function resolveWithProposal(mechanicalProposal, {
  seed = 'failure',
  transactionId = `tx:mechanical:${seed}`,
  session = createSession(),
  assessmentOverrides = {},
  context = {}
} = {}) {
  return resolver.resolveTurn(session, action(), {
    transactionId,
    seed,
    adjudicated: true,
    actionAssessmentRequired: true,
    actionAssessment: assessment(mechanicalProposal, assessmentOverrides),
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

test('invalid actor and resource entries fail closed while valid sibling costs still compile', () => {
  const result = resolveWithProposal(proposal({
    resourceCosts: [
      { actorId: 'actor:unknown', resourceId: 'focus', amount: 9, timing: 'attempt', sourceRefs: ['mechanics@1'] },
      { actorId: 'player', resourceId: 'resource:unknown', amount: 9, timing: 'attempt', sourceRefs: ['mechanics@1'] },
      { actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['mechanics@1'] }
    ]
  }), { seed: 'failure', transactionId: 'tx:invalid-bindings' });

  assert.deepEqual(costOps(result).map(op => op.opId), ['tx:invalid-bindings:attempt:1:cost:1']);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-actor-invalid').length, 1);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-resource-invalid').length, 1);
  assert.equal(result.checks[0].outcome, 'failure');
});

test('nonnumeric resource state is rejected without turning the Turn into a resolver error', () => {
  const session = createSession();
  session.player.resources.find(item => item.id === 'focus').current = 'many';
  const result = resolveWithProposal(proposal({
    resourceCosts: [{ actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['mechanics@1'] }]
  }), { session, seed: 'failure', transactionId: 'tx:nonnumeric-resource' });

  assert.deepEqual(costOps(result), []);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-resource-nonnumeric').length, 1);
  assert.equal(result.checks[0].outcome, 'failure');
});

test('an unaffordable cost fails closed without blocking the rest of the Turn', () => {
  const result = resolveWithProposal(proposal({
    resourceCosts: [{ actorId: 'player', resourceId: 'focus', amount: 6, timing: 'attempt', sourceRefs: ['mechanics@1'] }]
  }), { session: createSession({ focus: 5 }), seed: 'failure', transactionId: 'tx:unaffordable-cost' });

  assert.deepEqual(costOps(result), []);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-cost-unaffordable').length, 1);
  assert.equal(result.checks[0].outcome, 'failure');
});

test('malformed amount and timing entries fail closed with bounded diagnostics and preserve the resolved Check', () => {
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
    assert.equal(result.checks[0].outcome, 'failure');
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

test('invalid and missing source refs drop only the affected proposal entry', () => {
  const result = resolveWithProposal(proposal({
    resourceCosts: [
      { actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['unbound@9'] },
      { actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt' },
      { actorId: 'player', resourceId: 'focus', amount: 1, timing: 'attempt', sourceRefs: ['mechanics@1'] }
    ],
    difficultyAdjustment: { value: 1, sourceRefs: ['unbound@9'] }
  }), { seed: 'failure', transactionId: 'tx:source-boundary' });

  assert.deepEqual(costOps(result).map(op => op.opId), ['tx:source-boundary:attempt:1:cost:1']);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-source-invalid').length, 2);
  assert.equal(diagnosticsFor(result, 'mechanical-proposal-invalid').length, 1);
  assert.equal(result.checks[0].outcome, 'failure');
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
  assert.equal(result.checks[0].outcome, 'failure');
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
