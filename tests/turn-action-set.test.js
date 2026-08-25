const test = require('node:test');
const assert = require('node:assert/strict');
const resolver = require('../src/runtime/rule-resolver.js');

function intent({ actorId = 'player', rawText = 'Look around', kind = 'free-action', targetIds = [] } = {}) {
  return {
    contractVersion: 1,
    rawText,
    kind,
    actorId,
    targetIds,
    parameters: {},
    confidence: 1
  };
}

function narrativeContract() {
  return {
    language: 'en',
    requiredFacts: [],
    forbiddenFacts: [],
    allowedSpeakerInstanceIds: [],
    requiredEvidenceIds: [],
    stopCondition: 'Stop after the direct consequence.'
  };
}

function assessment() {
  return {
    status: 'allowed',
    consequenceFamily: 'narrative-only',
    normalizedIntent: { action: 'observe', execution: 'execute' },
    targetRefs: [],
    missingFacts: [],
    reason: 'The action can be described without authoritative state change.'
  };
}

function baseResolution(overrides = {}) {
  return {
    contractVersion: 2,
    transactionId: 'tx:action-set',
    baseRevision: 0,
    turn: 1,
    intent: intent(),
    ruling: { status: 'allowed', reason: 'The action stays within confirmed facts.' },
    semantics: { execution: 'resolved', handling: 'narrative-only', outcome: 'none' },
    checks: [],
    approvedOps: [],
    narrativeContract: narrativeContract(),
    settlementPreview: [],
    ...overrides
  };
}

function attempt({ attemptId, actorId, actionIntent, outcome = 'none', checks = [], approvedOps = [] }) {
  return {
    attemptId,
    actorId,
    intent: actionIntent,
    resolution: { outcome, checks, approvedOps }
  };
}

function actionSet(primaryAttemptId, attempts) {
  return { contractVersion: 1, primaryAttemptId, attempts };
}

function check({ checkId, actorId, kind = 'simple-check', targetId, outcome = 'success' }) {
  return {
    checkId,
    kind,
    ...(actorId ? { actorId } : {}),
    ...(targetId ? { targetId } : {}),
    skillId: 'skill:notice',
    difficulty: 10,
    seed: 'seed',
    roll: 10,
    total: 10,
    outcome
  };
}

function resourceOp(opId, actorId) {
  return {
    opId,
    kind: 'resource.adjust',
    source: 'rule',
    reason: 'Adjust the confirmed reserve.',
    evidenceRefs: [],
    actorId,
    resourceId: 'resource:focus',
    delta: 1
  };
}

function multiAttemptResolution() {
  const attackIntent = intent({ actorId: 'player', rawText: 'Attack the raider.', kind: 'attack', targetIds: ['actor:raider'] });
  const laterIntent = intent({ actorId: 'ally', rawText: 'Scout the path.', kind: 'free-action' });
  const attackCheck = check({ checkId: 'tx:multi:check:attack', actorId: 'player', kind: 'attack', targetId: 'actor:raider' });
  const laterCheck = check({ checkId: 'tx:multi:check:later', actorId: 'ally' });
  const damage = {
    opId: 'tx:multi:damage',
    kind: 'combat.damage',
    source: 'rule',
    reason: 'Apply the resolved attack damage.',
    evidenceRefs: ['tx:multi:check:attack'],
    attackerId: 'player',
    targetActorId: 'actor:raider',
    resourceId: 'resource:health',
    amount: 3,
    checkId: attackCheck.checkId,
    outcome: 'success'
  };
  const first = attempt({
    attemptId: 'tx:multi:attempt:1', actorId: 'player', actionIntent: attackIntent,
    outcome: 'success', checks: [attackCheck], approvedOps: [damage]
  });
  const second = attempt({
    attemptId: 'tx:multi:attempt:2', actorId: 'ally', actionIntent: laterIntent,
    outcome: 'success', checks: [laterCheck]
  });
  return baseResolution({
    transactionId: 'tx:multi',
    intent: attackIntent,
    semantics: { execution: 'resolved', handling: 'checked', outcome: 'success' },
    checks: [attackCheck, laterCheck],
    approvedOps: [damage],
    actionSet: actionSet(first.attemptId, [first, second])
  });
}

test('one Player action receives a stable TurnActionSet Attempt ID and compatibility projections', () => {
  const source = baseResolution({ transactionId: 'tx:stable', assessment: assessment() });
  const first = resolver.validateTurnResolution(source);
  const second = resolver.validateTurnResolution(source);

  assert.equal(first.ok, true, JSON.stringify(first.errors));
  assert.equal(second.ok, true, JSON.stringify(second.errors));
  const normalized = first.resolution;
  const actionSet = normalized.actionSet;
  assert.deepEqual(actionSet, {
    contractVersion: 1,
    primaryAttemptId: 'tx:stable:attempt:1',
    attempts: [{
      attemptId: 'tx:stable:attempt:1',
      actorId: 'player',
      intent: source.intent,
      assessment: source.assessment,
      resolution: { outcome: 'none', checks: [], approvedOps: [] }
    }]
  });
  assert.deepEqual(second.resolution.actionSet, actionSet);
  assert.deepEqual(normalized.intent, actionSet.attempts[0].intent);
  assert.deepEqual(normalized.assessment, actionSet.attempts[0].assessment);
  assert.deepEqual(normalized.checks, actionSet.attempts[0].resolution.checks);
  assert.deepEqual(normalized.approvedOps, actionSet.attempts[0].resolution.approvedOps);
});

test('malformed and duplicate Attempt, Check, and StateOp IDs are rejected', () => {
  const validAttempt = attempt({
    attemptId: 'tx:ids:attempt:1', actorId: 'player', actionIntent: intent(), outcome: 'none'
  });
  const malformed = baseResolution({
    actionSet: actionSet('tx:ids:attempt:1', [{ ...validAttempt, attemptId: '' }])
  });
  const malformedValidation = resolver.validateTurnResolution(malformed, { normalize: false });
  assert.equal(malformedValidation.ok, false);
  assert.ok(malformedValidation.errors.some(error => error.path.includes('attemptId')));

  const duplicateAttempts = baseResolution({
    actionSet: actionSet('tx:ids:attempt:1', [
      validAttempt,
      attempt({ attemptId: validAttempt.attemptId, actorId: 'ally', actionIntent: intent({ actorId: 'ally' }) })
    ])
  });
  const duplicateAttemptValidation = resolver.validateTurnResolution(duplicateAttempts, { normalize: false });
  assert.equal(duplicateAttemptValidation.ok, false);
  assert.ok(duplicateAttemptValidation.errors.some(error => /Attempt IDs must be unique/.test(error.message)));

  const duplicateCheck = check({ checkId: 'tx:ids:check:duplicate', actorId: 'player' });
  const duplicateCheckResolution = baseResolution({
    intent: intent({ actorId: 'player' }),
    semantics: { execution: 'resolved', handling: 'checked', outcome: 'success' },
    checks: [duplicateCheck, { ...duplicateCheck, actorId: 'ally' }],
    actionSet: actionSet('tx:ids:attempt:1', [
      attempt({ attemptId: 'tx:ids:attempt:1', actorId: 'player', actionIntent: intent({ actorId: 'player' }), outcome: 'success', checks: [duplicateCheck] }),
      attempt({ attemptId: 'tx:ids:attempt:2', actorId: 'ally', actionIntent: intent({ actorId: 'ally' }), outcome: 'success', checks: [{ ...duplicateCheck, actorId: 'ally' }] })
    ])
  });
  const duplicateCheckValidation = resolver.validateTurnResolution(duplicateCheckResolution, { normalize: false });
  assert.equal(duplicateCheckValidation.ok, false);
  assert.ok(duplicateCheckValidation.errors.some(error => /Each Check must belong to exactly one Attempt/.test(error.message)));

  const firstOp = resourceOp('tx:ids:op:duplicate', 'player');
  const secondOp = resourceOp('tx:ids:op:duplicate', 'ally');
  const duplicateOpResolution = baseResolution({
    intent: intent({ actorId: 'player' }),
    semantics: { execution: 'resolved', handling: 'deterministic', outcome: 'automatic-success' },
    approvedOps: [firstOp, secondOp],
    actionSet: actionSet('tx:ids:attempt:1', [
      attempt({ attemptId: 'tx:ids:attempt:1', actorId: 'player', actionIntent: intent({ actorId: 'player' }), outcome: 'automatic-success', approvedOps: [firstOp] }),
      attempt({ attemptId: 'tx:ids:attempt:2', actorId: 'ally', actionIntent: intent({ actorId: 'ally' }), outcome: 'automatic-success', approvedOps: [secondOp] })
    ])
  });
  const duplicateOpValidation = resolver.validateTurnResolution(duplicateOpResolution, { normalize: false });
  assert.equal(duplicateOpValidation.ok, false);
  assert.ok(duplicateOpValidation.errors.some(error => /Each approved StateOp must belong to exactly one Attempt/.test(error.message)));
});

test('two Attempts keep combat.damage ownership bound to their own Check', () => {
  const valid = multiAttemptResolution();
  const validation = resolver.validateTurnResolution(valid, { normalize: false });
  assert.equal(validation.ok, true, JSON.stringify(validation.errors));
  assert.deepEqual(validation.resolution.checks, valid.actionSet.attempts.flatMap(item => item.resolution.checks));
  assert.deepEqual(validation.resolution.approvedOps, valid.actionSet.attempts.flatMap(item => item.resolution.approvedOps));

  const unrelatedCheckAuthorizesDamage = structuredClone(valid);
  const damage = unrelatedCheckAuthorizesDamage.actionSet.attempts[0].resolution.approvedOps[0];
  damage.checkId = 'tx:multi:check:later';
  unrelatedCheckAuthorizesDamage.approvedOps = unrelatedCheckAuthorizesDamage.actionSet.attempts.flatMap(item => item.resolution.approvedOps);
  const rejected = resolver.validateTurnResolution(unrelatedCheckAuthorizesDamage, { normalize: false });
  assert.equal(rejected.ok, false);
  assert.ok(rejected.errors.some(error => /Combat Damage must reference a Check owned by the same Attempt/.test(error.message)));
});

test('compatibility projections cannot diverge from the ActionSet', () => {
  const source = multiAttemptResolution();
  const checksMismatch = structuredClone(source);
  checksMismatch.checks = [checksMismatch.checks[0]];
  const checkValidation = resolver.validateTurnResolution(checksMismatch, { normalize: false });
  assert.equal(checkValidation.ok, false);
  assert.ok(checkValidation.errors.some(error => error.path === 'TurnResolution.checks'));

  const opsMismatch = structuredClone(source);
  opsMismatch.approvedOps = [];
  const opValidation = resolver.validateTurnResolution(opsMismatch, { normalize: false });
  assert.equal(opValidation.ok, false);
  assert.ok(opValidation.errors.some(error => error.path === 'TurnResolution.approvedOps'));
});

test('top-level intent remains a compatibility projection of the primary Attempt', () => {
  const canonical = resolver.validateTurnResolution(
    baseResolution({ transactionId: 'tx:projection', assessment: assessment() })
  ).resolution;

  const intentMismatch = structuredClone(canonical);
  intentMismatch.intent = intent({ actorId: 'ally', rawText: 'A divergent intent.' });
  const intentValidation = resolver.validateTurnResolution(intentMismatch, { normalize: false });
  assert.equal(intentValidation.ok, false);
  assert.ok(intentValidation.errors.some(error => error.path === 'TurnResolution.intent'));
});

test('top-level assessment remains a compatibility projection of the primary Attempt', () => {
  const canonical = resolver.validateTurnResolution(
    baseResolution({ transactionId: 'tx:projection-assessment', assessment: assessment() })
  ).resolution;
  const assessmentMismatch = structuredClone(canonical);
  assessmentMismatch.assessment.reason = 'A divergent assessment.';
  const assessmentValidation = resolver.validateTurnResolution(assessmentMismatch, { normalize: false });
  assert.equal(assessmentValidation.ok, false);
  assert.ok(assessmentValidation.errors.some(error => error.path === 'TurnResolution.assessment'));
});
