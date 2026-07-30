import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sessionRuntime = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');
const narrativeDraftContract = require('../src/runtime/narrative-draft-contract.js');

function session() {
  return sessionRuntime.createSessionV2({
    sessionId: 'session:action-adjudication',
    timestamp: '2026-07-23T00:00:00Z',
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player',
      name: 'Player',
      resources: [{ id: 'hp', name: 'HP', current: 10, min: 0, max: 10 }],
      attributes: [{ id: 'attribute:fixture-presence', name: 'Presence', description: 'Synthetic presence.', modifier: 2 }],
      skills: [
        { id: 'skill:notice', name: 'Notice', modifier: 2 },
        { id: 'skill:fixture-blade', name: 'Blade Handling', description: 'Synthetic blade handling.', modifier: 4 }
      ],
      abilities: [{ id: 'ability:fixture-burst', name: 'Burst Step', description: 'Synthetic fixture ability', modifier: 99 }],
      inventory: [{
        stackId: 'stack:potion', itemTemplateId: 'item:potion', name: 'Potion', quantity: 1,
        data: { category: 'Consumable', description: 'Synthetic potion.', privateLegacyPayload: { large: true } }
      }]
    },
    actorInstances: [],
    locationState: {
      currentLocationId: 'location:room',
      currentAreaId: 'area:room',
      visitedAreaIds: ['area:room'],
      discoveredLocationIds: ['location:room'],
      sessionAreaOverlays: { 'area:room': { name: 'Room', locationName: 'House', summary: 'A room.', exits: [] } }
    },
    scene: { areaId: 'area:room', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] }
  });
}

const worldTask = {
  taskName: 'generateActionInfo',
  rawContent: { custom: 'Interpret free actions using this world policy.' },
  source: 'world-package',
  sourceRef: 'reports/ai-task-registry.json',
  sourceHash: 'world-task-hash',
  taskVersion: '35',
  validationStatus: 'valid',
  diagnostics: []
};

test('ordinary free actions and deterministic actions skip adjudication while dangerous actions keep it', () => {
  const current = session();
  const runtimeContext = {
    world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } },
    resolverContext: {
      intentCatalog: [
        { kind: 'move', targetId: 'area:next', phrases: ['MOVE east'], parameters: { locationId: 'location:room' } },
        { kind: 'travel', targetId: 'location:next', phrases: ['TRAVEL north'], parameters: { travelMode: 'location', locationId: 'location:next' } },
        { kind: 'use-item', targetId: 'item:potion', phrases: ['use potion'] },
        { kind: 'equip', targetId: 'stack:potion', phrases: ['equip potion'], parameters: { slotId: 'hand' } }
      ]
    }
  };
  for (const action of ['MOVE east', 'TRAVEL north', 'use potion', 'equip potion']) {
    assert.equal(gm.buildActionAdjudicationRequestV2(current, { action, transactionId: `tx:${action}` }, runtimeContext), null);
  }
  assert.ok(gm.buildActionAdjudicationRequestV2(current, {
    action: 'Use potion to poison the guard', transactionId: 'tx:semantic-item'
  }, runtimeContext));
  for (const action of ['look around', 'observe surroundings', 'listen', 'wait', 'continue', 'walk around']) {
    assert.equal(gm.buildActionAdjudicationRequestV2(current, { action, transactionId: `tx:${action}` }, runtimeContext), null);
  }
  const request = gm.buildActionAdjudicationRequestV2(current, { action: 'attack the guard', transactionId: 'tx:danger' }, runtimeContext);
  assert.equal(request.task.source, 'world-package');
  assert.equal(request.task.sourceHash, 'world-task-hash');
  assert.equal(request.task.rawContent.custom, 'Interpret free actions using this world policy.');
  assert.equal(request.transactionId, 'tx:danger');
});

test('missing generateActionInfo uses per-Task fallback and malformed world Task is recoverable', () => {
  const current = session();
  const fallback = gm.buildActionAdjudicationRequestV2(current, { action: 'attack the guard', transactionId: 'tx:fallback' }, { world: {} });
  assert.equal(fallback.task.taskName, 'generateActionInfo');
  assert.equal(fallback.task.source, 'framework-fallback');

  const malformedContext = {
    world: {
      aiTaskRegistry: {
        schemaVersion: 1,
        tasks: [{ ...worldTask, rawContent: [], validationStatus: 'invalid', diagnostics: ['broken task'] }]
      }
    }
  };
  assert.throws(
    () => gm.buildActionAdjudicationRequestV2(current, { action: 'attack the guard', transactionId: 'tx:broken' }, malformedContext),
    error => error.code === 'generate-action-info-invalid' && error.recoverable === true
  );
  assert.equal(current.revision, 0);
  assert.equal(current.transactions.lastTransactionId, null);
});

test('Fast GM request exposes only current authoritative binding candidates', () => {
  const current = session();
  current.player.equipment = [{ stackId: 'stack:potion', slotId: 'hand' }];
  current.actorInstances = [
    {
      instanceId: 'actor:present', templateId: 'npc:present', name: 'Present', presence: 'present',
      locationId: 'location:room', areaId: 'area:room',
      capabilities: { canRespond: true }, resources: [{ id: 'hp' }], statuses: []
    },
    {
      instanceId: 'actor:elsewhere', templateId: 'npc:elsewhere', name: 'Elsewhere', presence: 'present',
      locationId: 'location:other', areaId: 'area:other',
      capabilities: { canRespond: true }, resources: [], statuses: []
    }
  ];
  current.scene.actorInstanceIds = ['actor:present'];
  current.canon.facts = [{ id: 'fact:secret', text: 'Full lore must stay out.' }];
  const request = gm.buildActionAdjudicationRequestV2(current, {
    action: 'stab Present with my potion', transactionId: 'tx:bounded-context'
  }, {
    world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } },
    resolverContext: {}
  });
  const ids = request.authoritativeContext.entities.map(entry => entry.id);
  assert.ok(ids.includes('actor:present'));
  assert.ok(ids.includes('stack:potion'));
  assert.equal(ids.includes('actor:elsewhere'), false);
  assert.equal(Object.hasOwn(request.authoritativeContext, 'canonFacts'), false);
  assert.deepEqual(request.authoritativeContext.equipment, [{ stackId: 'stack:potion', slotId: 'hand' }]);
  assert.deepEqual(request.authoritativeContext.playerCandidates, {
    skills: [
      { id: 'skill:notice', name: 'Notice', modifier: 2 },
      { id: 'skill:fixture-blade', name: 'Blade Handling', description: 'Synthetic blade handling.', modifier: 4 }
    ],
    attributes: [{ id: 'attribute:fixture-presence', name: 'Presence', description: 'Synthetic presence.', modifier: 2 }],
    abilities: [{ id: 'ability:fixture-burst', name: 'Burst Step', description: 'Synthetic fixture ability' }]
  });
  assert.deepEqual(
    request.authoritativeContext.entities.find(entry => entry.id === 'stack:potion'),
    {
      id: 'stack:potion', templateId: 'item:potion', kind: 'item', name: 'Potion',
      quantity: 1, category: 'Consumable', description: 'Synthetic potion.'
    }
  );
  assert.equal(Object.hasOwn(request.authoritativeContext.entities.find(entry => entry.id === 'actor:present'), 'resourceIds'), false);
});

test('validated assessment and fixed Resolver result are stored on one GM transaction', () => {
  const current = session();
  const assessment = {
    status: 'allowed',
    normalizedIntent: { action: 'observe', execution: 'execute' },
    targetRefs: [],
    itemRefs: [],
    method: 'Study the strange carving',
    requiredFacts: [],
    satisfiedFacts: [],
    missingFacts: [],
    authoritativeEvidence: [],
    allowedOutcomeScope: ['describe observation'],
    forbiddenOutcomeClaims: ['state change'],
    reason: 'Observation has no authoritative state change.'
  };
  const transaction = gm.beginTurnV2(current, {
    action: 'Study the strange carving',
    transactionId: 'tx:one-assessment',
    actionAssessment: assessment,
    actionAdjudicationAudit: {
      taskName: 'generateActionInfo',
      taskSource: 'world-package',
      taskHash: 'world-task-hash',
      transactionId: 'tx:one-assessment',
      model: 'fixture',
      reasoningEffort: 'medium',
      latencyMs: 12
    }
  }, sessionRuntime, { world: { aiTaskRegistry: { tasks: [worldTask] } } });
  assert.equal(transaction.id, 'tx:one-assessment');
  assert.deepEqual(transaction.actionAssessment, assessment);
  assert.equal(transaction.actionAdjudicationAudit.assessmentStatus, 'allowed');
  assert.equal(transaction.actionAdjudicationAudit.enteredCheck, false);
  assert.equal(transaction.actionAdjudicationAudit.producedStateOps, false);
  assert.deepEqual(transaction.plan.narrativeBrief.actionAssessment, assessment);
  assert.deepEqual(transaction.plan.narrativeBrief.actionScope, transaction.resolution.actionScope);
  assert.deepEqual(transaction.plan.narrativeBrief.fixedResolution.actionScope, transaction.resolution.actionScope);
  assert.deepEqual(transaction.plan.narrativeBrief.fixedResolution.approvedOps, []);
});

test('an ordinary identity question binds a unique actor and stays narratable without one', () => {
  const alone = session();
  const actor = {
    instanceId: 'actor:guide',
    templateId: 'npc:guide',
    name: 'Guide',
    presence: 'present',
    locationId: 'location:room',
    areaId: 'area:room',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [],
    statuses: []
  };
  alone.actorInstances = [actor];
  alone.scene.actorInstanceIds = [actor.instanceId];
  const actorContext = { resolverContext: { presentActorInstanceIds: [actor.instanceId] } };
  assert.equal(gm.buildActionAdjudicationRequestV2(alone, {
    action: 'Who are you?',
    transactionId: 'tx:question'
  }, actorContext), null);
  const addressed = gm.beginTurnV2(alone, {
    action: 'Who are you?',
    transactionId: 'tx:question'
  }, sessionRuntime, actorContext);
  assert.equal(addressed.resolution.intent.kind, 'interact');
  assert.deepEqual(addressed.resolution.intent.targetIds, [actor.instanceId]);

  const empty = session();
  const unaddressed = gm.beginTurnV2(empty, {
    action: 'Who are you?',
    transactionId: 'tx:unaddressed'
  }, sessionRuntime, { resolverContext: { presentActorInstanceIds: [] } });
  assert.equal(unaddressed.resolution.ruling.status, 'allowed');
  assert.equal(unaddressed.resolution.semantics.handling, 'narrative-only');
  assert.deepEqual(unaddressed.resolution.approvedOps, []);
});

test('required but unavailable ActionAssessment fails closed as an unresolved attempt', () => {
  const current = session();
  const transaction = gm.beginTurnV2(current, {
    action: 'Kill Bain',
    transactionId: 'tx:kill-bain-unavailable',
    actionAssessmentRequired: true,
    actionAssessment: null,
    actionAdjudicationAudit: {
      assessmentFallbackUsed: true,
      failureCode: 'action-assessment-schema-invalid'
    }
  }, sessionRuntime, {});
  assert.equal(transaction.resolution.semantics.handling, 'narrative-only');
  assert.equal(transaction.resolution.semantics.outcome, 'none');
  assert.deepEqual(transaction.resolution.checks, []);
  assert.deepEqual(transaction.resolution.approvedOps, []);
  assert.equal(transaction.resolution.actionScope.originalAction, 'Kill Bain');
  assert.ok(transaction.resolution.actionScope.allowedNarrativeScope[0].includes('attempt'));
  for (const outcome of ['successful execution', 'confirmed hit', 'damage', 'wound', 'death', 'resource change', 'status change', 'inventory change', 'location change', 'relationship change', 'other permanent state change']) {
    assert.ok(transaction.plan.narrativeBrief.fixedResolution.forbiddenNarrativeClaims.includes(outcome), outcome);
  }
  assert.equal(transaction.actionAdjudicationAudit.assessmentFallbackUsed, true);
  assert.equal(transaction.actionAdjudicationAudit.enteredCheck, false);
  assert.equal(transaction.actionAdjudicationAudit.producedStateOps, false);

  const brief = transaction.plan.narrativeBrief;
  const draft = text => ({
    blocks: [{ id: 'attempt', type: 'narration', text, characterActions: [] }],
    evidence: { ruling: ['attempt'] }
  });
  assert.equal(
    narrativeDraftContract.validateNarrativeDraft(draft('Brennan draws his sword and moves to attack Bain.'), brief).blocks[0].text,
    'Brennan draws his sword and moves to attack Bain.'
  );
  for (const claim of [
    'Bain is killed.',
    'Bain is beheaded.',
    'Bain is wounded.',
    'Brennan successfully strikes Bain.',
    'Brennan gains a status.',
    'Brennan obtains the item.',
    'Brennan arrives at the new location.',
    'Their relationship improves.'
  ]) {
    assert.throws(
      () => narrativeDraftContract.validateNarrativeDraft(draft(`Brennan moves to attack Bain. ${claim}`), brief),
      error => error.code === 'fixed-resolution-conflict'
    );
  }
});

test('isolated forbidden result prose is stripped while a safe attempt remains displayable', () => {
  const current = session();
  const transaction = gm.beginTurnV2(current, {
    action: 'cut his head off',
    transactionId: 'tx:behead-unavailable',
    actionAssessmentRequired: true
  }, sessionRuntime, {});
  const accepted = narrativeDraftContract.validateNarrativeDraft({
    blocks: [
      { id: 'attempt', type: 'narration', text: 'Brennan draws his sword and steps toward Bain.', characterActions: [] },
      { id: 'result', type: 'narration', text: 'Bain is beheaded.', characterActions: [] }
    ],
    evidence: { ruling: ['attempt'] }
  }, transaction.plan.narrativeBrief);
  assert.deepEqual(accepted.blocks.map(block => block.id), ['attempt']);
  assert.equal(accepted.blocks[0].text, 'Brennan draws his sword and steps toward Bain.');
});
