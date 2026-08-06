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

test('structured deterministic actions skip adjudication while natural language enters semantic assessment', () => {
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
  for (const action of [
    'look around',
    'listen at the door',
    'wait for her answer',
    'speak gently to the guard',
    'rummage beneath the loose floorboards',
    'shoulder the swollen door open',
    '砍那个兽人'
  ]) {
    const naturalRequest = gm.buildActionAdjudicationRequestV2(current, {
      action,
      transactionId: `tx:natural:${action}`
    }, runtimeContext);
    assert.ok(naturalRequest, action);
    assert.equal(naturalRequest.parsedIntent.kind, 'free-action');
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
  current.player.equipment = [{ stackId: 'stack:potion', slotId: 'hand', equippedAt: '2026-07-22T00:00:00Z' }];
  current.actorInstances = [
    {
      instanceId: 'actor:present-with-a-long-stable-id', templateId: 'npc:present', name: 'Mara Venn',
      role: 'harbor warden', summary: 'A scarred human woman in a salt-stiff blue coat.',
      presence: 'present',
      locationId: 'location:room', areaId: 'area:room',
      capabilities: { canRespond: true }, resources: [{ id: 'hp' }], statuses: []
    },
    {
      instanceId: 'actor:present-orc', templateId: 'npc:orc', name: 'Rusk',
      role: 'dock porter', summary: 'A broad orc with a brass ring through one tusk.',
      presence: 'present',
      locationId: 'location:room', areaId: 'area:room',
      capabilities: { canRespond: true }, resources: [], statuses: []
    },
    {
      instanceId: 'actor:elsewhere', templateId: 'npc:elsewhere', name: 'Elsewhere', presence: 'present',
      locationId: 'location:other', areaId: 'area:other',
      capabilities: { canRespond: true }, resources: [], statuses: []
    }
  ];
  current.scene.actorInstanceIds = ['actor:present-with-a-long-stable-id', 'actor:present-orc'];
  current.canon.facts = [{ id: 'fact:secret', text: 'Full lore must stay out.' }];
  const request = gm.buildActionAdjudicationRequestV2(current, {
    action: 'stab Present with my potion', transactionId: 'tx:bounded-context'
  }, {
    world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } },
    resolverContext: {}
  });
  const ids = request.authoritativeContext.entities.map(entry => entry.id);
  assert.ok(ids.includes('actor@2'));
  assert.ok(ids.includes('actor@3'));
  assert.ok(ids.includes('item@1'));
  assert.equal(ids.includes('actor:elsewhere'), false);
  assert.equal(ids.includes('actor:present-with-a-long-stable-id'), false);
  assert.deepEqual(request.bindingRefs['actor@2'], { id: 'actor:present-with-a-long-stable-id', kind: 'actor' });
  assert.deepEqual(request.bindingRefs['item@1'], { id: 'stack:potion', kind: 'item' });
  assert.deepEqual(
    request.authoritativeContext.entities
      .filter(entry => entry.kind === 'actor' && !entry.current)
      .map(({ id, name, role, summary }) => ({ id, name, role, summary })),
    [
      {
        id: 'actor@2', name: 'Mara Venn', role: 'harbor warden',
        summary: 'A scarred human woman in a salt-stiff blue coat.'
      },
      {
        id: 'actor@3', name: 'Rusk', role: 'dock porter',
        summary: 'A broad orc with a brass ring through one tusk.'
      }
    ]
  );
  assert.equal(Object.hasOwn(request.authoritativeContext, 'canonFacts'), false);
  assert.deepEqual(request.authoritativeContext.equipment, [{ itemRef: 'item@1', slotId: 'hand' }]);
  assert.deepEqual(request.authoritativeContext.playerCandidates, {
    skills: [
      { id: 'skill@1', kind: 'skill', name: 'Notice', modifier: 2 },
      { id: 'skill@2', kind: 'skill', name: 'Blade Handling', description: 'Synthetic blade handling.', modifier: 4 }
    ],
    attributes: [{ id: 'attribute@1', kind: 'attribute', name: 'Presence', description: 'Synthetic presence.', modifier: 2 }],
    abilities: [{ id: 'ability@1', kind: 'ability', name: 'Burst Step', description: 'Synthetic fixture ability' }]
  });
  assert.deepEqual(
    request.authoritativeContext.entities.find(entry => entry.id === 'item@1'),
    {
      id: 'item@1', kind: 'item', name: 'Potion', quantity: 1,
      category: 'Consumable', description: 'Synthetic potion.'
    }
  );
  assert.equal(Object.hasOwn(request.authoritativeContext.entities.find(entry => entry.id === 'actor@2'), 'resourceIds'), false);
});

test('turn-local refs resolve exactly and unknown refs fail closed without claiming missing inventory', () => {
  const current = session();
  current.player.equipment = [{ stackId: 'stack:potion', slotId: 'hand' }];
  current.actorInstances = [
    {
      instanceId: 'actor:target', templateId: 'npc:target', name: 'Target', presence: 'present',
      locationId: 'location:room', areaId: 'area:room',
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      hardFacts: [], knowledge: [], resources: [], statuses: [], relationships: {}
    },
    {
      instanceId: 'actor:other', templateId: 'npc:other', name: 'Other', presence: 'present',
      locationId: 'location:room', areaId: 'area:room',
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      hardFacts: [], knowledge: [], resources: [], statuses: [], relationships: {}
    }
  ];
  current.scene.actorInstanceIds = ['actor:target', 'actor:other'];
  current.scene.actorInteractionModes = { 'actor:target': 'present', 'actor:other': 'present' };
  const runtimeContext = {
    world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } },
    resolverContext: { genericCheckPolicy: { defaultRisk: 'moderate' } }
  };
  const request = gm.buildActionAdjudicationRequestV2(current, {
    action: 'attack Target with the carried item', transactionId: 'tx:local-refs'
  }, runtimeContext);
  const baseAssessment = {
    status: 'check-required',
    normalizedIntent: { action: 'attack', execution: 'execute' },
    targetRefs: [{ id: 'actor@2', kind: 'actor' }],
    itemRefs: [{ id: 'item@1', kind: 'item' }],
    abilityRefs: [{ id: 'ability@1', kind: 'ability' }],
    method: 'approach, feint, then attack',
    requiredFacts: [], satisfiedFacts: [], missingFacts: [], authoritativeEvidence: [],
    checkSpec: { skillId: 'skill@1', difficulty: 10 },
    allowedOutcomeScope: ['describe the attempt'],
    forbiddenOutcomeClaims: ['damage'],
    reason: 'Resolve one attack.'
  };
  const resolved = gm.beginTurnV2(current, {
    action: request.playerAction,
    transactionId: request.transactionId,
    actionAssessmentRequired: true,
    actionAssessment: baseAssessment,
    actionBindingRefs: request.bindingRefs
  }, sessionRuntime, runtimeContext);
  assert.deepEqual(resolved.resolution.assessment.targetRefs, [{ id: 'actor:target', kind: 'actor' }]);
  assert.deepEqual(resolved.resolution.assessment.itemRefs, [{ id: 'stack:potion', kind: 'item' }]);
  assert.deepEqual(resolved.resolution.assessment.abilityRefs, [{ id: 'ability:fixture-burst', kind: 'ability' }]);
  assert.equal(resolved.resolution.checks[0].skillId, 'skill:notice');

  const converged = gm.beginTurnV2(current, {
    action: request.playerAction,
    transactionId: 'tx:converged-local-ref',
    actionAssessmentRequired: true,
    actionAssessment: {
      ...baseAssessment,
      targetRefs: [],
      normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'actor@2' },
      checkSpec: { skillId: 'skill@1', targetId: 'actor@2', difficulty: 10 }
    },
    actionBindingRefs: request.bindingRefs
  }, sessionRuntime, runtimeContext);
  assert.deepEqual(converged.resolution.assessment.targetRefs, [{ id: 'actor:target', kind: 'actor' }]);
  assert.equal(converged.resolution.assessment.checkSpec.targetId, 'actor:target');

  const ambiguousAssessment = {
    ...baseAssessment,
    status: 'clarification-required',
    targetRefs: [
      { id: 'actor@2', kind: 'actor' },
      { id: 'actor@3', kind: 'actor' }
    ],
    normalizedIntent: {
      action: 'attack',
      execution: 'execute',
      targetIds: ['actor@3', 'actor@2']
    },
    reason: 'Choose which current Actor is the intended target.'
  };
  delete ambiguousAssessment.checkSpec;
  const ambiguous = gm.beginTurnV2(current, {
    action: 'attack one of them',
    transactionId: 'tx:matching-candidate-set',
    actionAssessmentRequired: true,
    actionAssessment: ambiguousAssessment,
    actionBindingRefs: request.bindingRefs
  }, sessionRuntime, runtimeContext);
  assert.equal(ambiguous.resolution.ruling.status, 'needs-clarification');
  assert.deepEqual(
    ambiguous.resolution.assessment.targetRefs.map(ref => ref.id),
    ['actor:target', 'actor:other']
  );
  assert.deepEqual(ambiguous.resolution.checks, []);

  assert.throws(
    () => gm.beginTurnV2(current, {
      action: request.playerAction,
      transactionId: 'tx:contradictory-local-ref',
      actionAssessmentRequired: true,
      actionAssessment: {
        ...baseAssessment,
        normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'player' }
      },
      actionBindingRefs: request.bindingRefs
    }, sessionRuntime, runtimeContext),
    error => error.code === 'action-assessment-target-binding-conflict'
  );

  assert.throws(
    () => gm.beginTurnV2(current, {
      action: request.playerAction,
      transactionId: 'tx:evidence-only-local-ref',
      actionAssessmentRequired: true,
      actionAssessment: {
        ...baseAssessment,
        status: 'allowed',
        targetRefs: [],
        itemRefs: [],
        abilityRefs: [],
        authoritativeEvidence: [{ sourceRef: 'actor@2' }]
      },
      actionBindingRefs: request.bindingRefs
    }, sessionRuntime, runtimeContext),
    error => error.code === 'action-assessment-target-binding-unresolved'
  );

  const unknown = gm.beginTurnV2(current, {
    action: request.playerAction,
    transactionId: 'tx:unknown-local-ref',
    actionAssessmentRequired: true,
    actionAssessment: { ...baseAssessment, itemRefs: [{ id: 'item@999', kind: 'item' }] },
    actionBindingRefs: request.bindingRefs
  }, sessionRuntime, runtimeContext);
  assert.deepEqual(unknown.resolution.checks, []);
  assert.deepEqual(unknown.resolution.approvedOps, []);
  assert.ok(unknown.resolution.assessment.missingFacts.includes('unresolved-authority:item@999'));
  assert.doesNotMatch(unknown.resolution.ruling.reason, /not in the player/i);
});

test('carried weapon preparation is exposed as natural action performance context', () => {
  const current = session();
  current.player.inventory.push({
    stackId: 'stack:dagger',
    itemTemplateId: 'item:dagger',
    name: 'Dagger',
    quantity: 1,
    data: { equipmentSlot: 'hand', category: 'Weapon' }
  });
  current.player.equipment = [{
    stackId: 'stack:potion',
    slotId: 'hand',
    equippedAt: '2026-07-22T00:00:00Z'
  }];
  current.actorInstances = [{
    instanceId: 'actor:target', templateId: 'npc:target', name: 'Target', presence: 'present',
    locationId: 'location:room', areaId: 'area:room',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    hardFacts: [], knowledge: [], resources: [], statuses: [], relationships: {}
  }];
  current.scene.actorInstanceIds = ['actor:target'];
  current.scene.actorInteractionModes = { 'actor:target': 'present' };
  const transaction = gm.beginTurnV2(current, {
    action: 'Draw my dagger and attack Target',
    transactionId: 'tx:performance-ready',
    actionAssessmentRequired: true,
    actionAssessment: {
      status: 'check-required',
      normalizedIntent: { action: 'attack', execution: 'execute' },
      targetRefs: [{ id: 'actor:target', kind: 'actor' }],
      itemRefs: [{ id: 'stack:dagger', kind: 'item' }],
      abilityRefs: [],
      method: 'Draw the carried dagger, close distance, and strike once.',
      requiredFacts: [], satisfiedFacts: [], missingFacts: [], authoritativeEvidence: [],
      checkSpec: { skillId: 'skill:notice', difficulty: 10 },
      allowedOutcomeScope: ['describe one resolved attack'],
      forbiddenOutcomeClaims: ['damage'],
      reason: 'Resolve one attack with the carried dagger.'
    }
  }, sessionRuntime, { resolverContext: { genericCheckPolicy: { defaultRisk: 'moderate' } } });
  const performance = transaction.plan.narrativeBrief.actionPerformanceContext;
  assert.deepEqual(performance.preparation.map(entry => entry.kind), ['equipment.unequip', 'equipment.equip']);
  assert.deepEqual(performance.items, [{
    stackId: 'stack:dagger',
    itemTemplateId: 'item:dagger',
    name: 'Dagger',
    possessed: true,
    readiedBefore: false,
    readiedForAction: true
  }]);
  assert.equal(performance.primaryRuleAction.maximumCount, 1);
  assert.equal(performance.primaryRuleAction.check.outcome, transaction.resolution.checks[0].outcome);
});

test('direct Player utterances are enacted exactly without becoming permanent truth', () => {
  const current = session();
  const assessment = (action, intendedSpeech) => ({
    status: 'allowed',
    normalizedIntent: {
      action,
      execution: 'execute',
      ...(intendedSpeech ? { intendedSpeech: { mode: 'direct', text: intendedSpeech } } : {})
    },
    targetRefs: [],
    itemRefs: [],
    abilityRefs: [],
    method: action,
    requiredFacts: [],
    satisfiedFacts: [],
    missingFacts: [],
    authoritativeEvidence: [],
    allowedOutcomeScope: ['describe the ordinary action'],
    forbiddenOutcomeClaims: ['canon', 'title', 'relationship', 'quest', 'state change'],
    reason: 'Resolve one ordinary Player action.'
  });
  const begin = (action, value, id) => gm.beginTurnV2(current, {
    action,
    transactionId: id,
    actionAssessmentRequired: true,
    actionAssessment: value
  }, sessionRuntime, {});

  const ready = begin('"I\'m ready!"', assessment('speak', "I'm ready!"), 'tx:player-speech-ready');
  assert.deepEqual(ready.plan.narrativeBrief.actionPerformanceContext.playerUtterance, {
    speakerId: ready.plan.narrativeBrief.scenePolicy.playerId,
    text: "I'm ready!",
    authority: ready.plan.narrativeBrief.actionPerformanceContext.playerUtterance.authority
  });
  assert.match(ready.plan.narrativeBrief.actionPerformanceContext.playerUtterance.authority, /creates no Canon.*title.*relationship.*Quest.*StateOp/is);
  assert.match(ready.plan.narrativeBrief.actionPerformanceContext.enactmentOrder[0], /Player Actor.*exact supplied text.*not established world truth/i);

  const claim = begin(
    'I tell the herald, "I am the king."',
    assessment('speak', 'I am the king.'),
    'tx:player-speech-claim'
  );
  assert.equal(claim.plan.narrativeBrief.actionPerformanceContext.playerUtterance.text, 'I am the king.');
  assert.deepEqual(claim.resolution.approvedOps, []);
  assert.equal(Object.hasOwn(claim.resolution, 'canon'), false);

  const movement = begin(
    'I cross the room and inspect the latch.',
    assessment('inspect', null),
    'tx:ordinary-non-speech'
  );
  assert.equal(Object.hasOwn(movement.plan.narrativeBrief.actionPerformanceContext, 'playerUtterance'), false);
});

test('item metadata projection uses only normalized or non-conflicting legacy values', () => {
  const current = session();
  delete current.player.inventory[0].data.category;
  delete current.player.inventory[0].data.description;
  current.player.inventory[0].data.legacyVariants = [
    { category: 'Tool', description: 'Consistent description.' },
    { category: 'Tool', description: 'Consistent description.' }
  ];
  const context = { world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } } };
  const consistent = gm.buildActionAdjudicationRequestV2(current, {
    action: 'attack with the item', transactionId: 'tx:legacy-consistent'
  }, context).authoritativeContext.entities.find(entry => entry.id === 'item@1');
  assert.equal(consistent.category, 'Tool');
  assert.equal(consistent.description, 'Consistent description.');

  current.player.inventory[0].data.legacyVariants[1] = { category: 'Weapon', description: 'Conflicting description.' };
  const conflicting = gm.buildActionAdjudicationRequestV2(current, {
    action: 'attack with the item', transactionId: 'tx:legacy-conflict'
  }, context).authoritativeContext.entities.find(entry => entry.id === 'item@1');
  assert.equal(Object.hasOwn(conflicting, 'category'), false);
  assert.equal(Object.hasOwn(conflicting, 'description'), false);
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

test('a safe direct utterance uses the one-call fast path with one present Actor', () => {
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
  alone.scene.actorInteractionModes = { [actor.instanceId]: 'present' };
  const actorContext = { resolverContext: { presentActorInstanceIds: [actor.instanceId] } };
  const request = gm.buildActionAdjudicationRequestV2(alone, {
    action: '“我这是在哪？”',
    transactionId: 'tx:question'
  }, actorContext);
  assert.equal(request, null);
  const transaction = gm.beginTurnV2(alone, {
    action: '“我这是在哪？”',
    transactionId: 'tx:question'
  }, sessionRuntime, actorContext);
  assert.deepEqual(transaction.directSpeechFastPath, {
    kind: 'speak',
    execution: 'execute',
    listenerResolution: 'unique-present',
    listenerRef: actor.instanceId,
    diagnostics: []
  });
  assert.equal(transaction.actionAdjudicationAudit.fastPath, true);
  assert.equal(transaction.actionAdjudicationAudit.fastPathKind, 'direct-speech');
  assert.equal(Object.hasOwn(transaction, 'actionAssessment'), false);
  assert.deepEqual(transaction.resolution.checks, []);
  assert.deepEqual(transaction.resolution.approvedOps, []);
  assert.deepEqual(transaction.plan.narrativeBrief.actionPerformanceContext.playerUtterance.text, '我这是在哪？');
  assert.equal(transaction.plan.narrativeBrief.actionPerformanceContext.normalizedAction, 'speak');

  const paddedTransaction = gm.beginTurnV2(alone, {
    action: '“  你好  ”',
    transactionId: 'tx:padded-question'
  }, sessionRuntime, actorContext);
  assert.equal(paddedTransaction.plan.narrativeBrief.actionPerformanceContext.playerUtterance.text, '  你好  ');

  const silentActorSession = session();
  const silentActor = { ...actor, capabilities: { ...actor.capabilities, canRespond: false } };
  silentActorSession.actorInstances = [silentActor];
  silentActorSession.scene.actorInstanceIds = [silentActor.instanceId];
  silentActorSession.scene.actorInteractionModes = { [silentActor.instanceId]: 'present' };
  const silentTransaction = gm.beginTurnV2(silentActorSession, {
    action: '“我这是在哪？”',
    transactionId: 'tx:silent-question'
  }, sessionRuntime, {});
  assert.equal(silentTransaction.directSpeechFastPath.listenerRef, silentActor.instanceId);
  const silentRef = silentTransaction.narratorActorRefs[silentActor.instanceId];
  assert.equal(silentTransaction.plan.narrativeBrief.narratorActors.find(entry => entry.id === silentRef).capabilities.canRespond, false);
  assert.deepEqual(silentTransaction.resolution.approvedOps, []);

  const empty = session();
  const unaddressed = gm.buildActionAdjudicationRequestV2(empty, {
    action: '“我这是在哪？”',
    transactionId: 'tx:unaddressed'
  }, { resolverContext: { presentActorInstanceIds: [] } });
  assert.equal(unaddressed, null);
  const publicTransaction = gm.beginTurnV2(empty, {
    action: '“我这是在哪？”',
    transactionId: 'tx:public-question'
  }, sessionRuntime, { resolverContext: { presentActorInstanceIds: [] } });
  assert.deepEqual(publicTransaction.directSpeechFastPath, {
    kind: 'speak',
    execution: 'execute',
    listenerResolution: 'public',
    listenerRef: '',
    diagnostics: []
  });
  assert.equal(publicTransaction.plan.narrativeBrief.actionPerformanceContext.playerUtterance.text, '我这是在哪？');
  assert.deepEqual(publicTransaction.resolution.approvedOps, []);

  const ambiguous = session();
  ambiguous.actorInstances = [
    actor,
    { ...actor, instanceId: 'actor:other', templateId: 'npc:other', name: 'Other' }
  ];
  ambiguous.scene.actorInstanceIds = ['actor:guide', 'actor:other'];
  ambiguous.scene.actorInteractionModes = { 'actor:guide': 'present', 'actor:other': 'present' };
  const ambiguousRequest = gm.buildActionAdjudicationRequestV2(ambiguous, {
    action: '“我这是在哪？”',
    transactionId: 'tx:ambiguous-question'
  }, {});
  assert.ok(ambiguousRequest);
  assert.equal(ambiguousRequest.parsedIntent.kind, 'free-action');

  const highImpactRequest = gm.buildActionAdjudicationRequestV2(alone, {
    action: '“攻击他”',
    transactionId: 'tx:high-impact-speech'
  }, actorContext);
  assert.ok(highImpactRequest);

  const multipleQuoteRequest = gm.buildActionAdjudicationRequestV2(alone, {
    action: '“我在这里”然后“你呢？”',
    transactionId: 'tx:multiple-speech'
  }, actorContext);
  assert.ok(multipleQuoteRequest);

  for (const action of [
    '我打开门，然后说“你好”',
    '我拔剑然后说“你好”',
    'I open the gate, then say “hello”',
    '我已经成功了，对 Guide 说“你好”',
    '我坐下说“你好”'
  ]) {
    assert.ok(gm.buildActionAdjudicationRequestV2(alone, { action, transactionId: `tx:context-action:${action}` }, actorContext), action);
  }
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
