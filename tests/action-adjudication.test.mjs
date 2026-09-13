import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sessionRuntime = require('../src/session-runtime.js');
const sessionV2 = require('../src/runtime/session-v2.js');
const gm = require('../src/gm-runtime.js');
const reducer = require('../src/runtime/state-reducer.js');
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

test('routing keeps deterministic inputs local and sends freeform intent to semantic assessment', () => {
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
    'Great!',
    'look around',
    'wait for her answer',
    'speak gently to the guard',
    'I shrug and stay here.'
  ]) {
    const naturalRequest = gm.buildActionAdjudicationRequestV2(current, {
      action,
      transactionId: `tx:natural:${action}`
    }, runtimeContext);
    assert.ok(naturalRequest, action);
    const classification = gm.classifyTurnActionV2(current, { action, transactionId: `tx:gate:${action}` }, runtimeContext);
    assert.equal(classification.gate.requiresAssessment, true, action);
    assert.equal(classification.requiresActionAssessment, true, action);
  }
  for (const action of [
    'listen at the door',
    'rummage beneath the loose floorboards',
    'attack the guard',
    'force the swollen door open',
    'offer the guard a bargain',
    'use the potion on the guard',
    'I accept the quest and leave for the north gate',
    'I formally move to the north gate.'
  ]) {
    const request = gm.buildActionAdjudicationRequestV2(current, { action, transactionId: `tx:consequential:${action}` }, runtimeContext);
    assert.ok(request, action);
    assert.equal(request.parsedIntent.kind, 'free-action', action);
  }
  const request = gm.buildActionAdjudicationRequestV2(current, { action: 'attack the guard', transactionId: 'tx:danger' }, runtimeContext);
  assert.equal(request.task.source, 'world-package');
  assert.equal(request.task.sourceHash, 'world-task-hash');
  assert.equal(request.task.rawContent.custom, 'Interpret free actions using this world policy.');
  assert.equal(request.transactionId, 'tx:danger');
});

test('a consequential attempt to secretly take an item controlled by a present Actor enters Action Assessment', () => {
  const current = session();
  const actor = {
    instanceId: 'actor:rennick', templateId: 'npc:rennick', name: 'Rennick', presence: 'present',
    locationId: 'location:room', areaId: 'area:room',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    data: { inventory: [{ stackId: 'stack:key', itemTemplateId: 'item:key', name: '钥匙', aliases: ['key'], quantity: 1 }] },
    hardFacts: [], knowledge: [], resources: [], statuses: [], relationships: {}
  };
  current.actorInstances = [actor];
  current.scene.actorInstanceIds = [actor.instanceId];
  current.scene.actorInteractionModes = { [actor.instanceId]: 'present' };
  const runtimeContext = {
    world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } },
    resolverContext: { presentActorInstanceIds: [actor.instanceId] }
  };
  for (const [index, action] of [
    '我趁所有人不注意，偷偷从 Rennick 身上偷走他的钥匙。',
    'I quietly lift the key from Rennick while he is distracted.',
    "I pocket Rennick's key before he notices."
  ].entries()) {
    const classification = gm.classifyTurnActionV2(current, { action, transactionId: `tx:steal-key-gate:${index}` }, runtimeContext);
    assert.equal(classification.gate.requiresAssessment, true, action);
    assert.equal(classification.requiresActionAssessment, true, action);
    assert.ok(gm.buildActionAdjudicationRequestV2(current, { action, transactionId: `tx:steal-key-request:${index}` }, runtimeContext));
  }
});

test('typos, unusual word order, abstract theft, and ordinary freeform all route to Fast GM', () => {
  const current = session();
  const runtimeContext = { world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } } };
  const corpus = [
    '钥匙他腰上那个趁没注意我想弄过来',
    '我等他看别处的时候把那玩意儿顺手弄到我这',
    'I wana snach teh kee frm Rennik',
    'Before he notices, that thing on his belt, I want it over here with me.',
    'I look at the rain.',
    '我环顾房间。',
    "I ask Rennick how he's doing.",
    '我靠在墙边休息一下。'
  ];
  for (const [index, action] of corpus.entries()) {
    const classification = gm.classifyTurnActionV2(current, { action, transactionId: `tx:semantic-corpus:${index}` }, runtimeContext);
    assert.equal(classification.requiresActionAssessment, true, action);
    assert.equal(classification.gate.reason, 'freeform-semantic-assessment', action);
    assert.ok(gm.buildActionAdjudicationRequestV2(current, { action, transactionId: `tx:semantic-request:${index}` }, runtimeContext), action);
  }
});

test('the assessed controlled-item intent reaches the existing Resolver Check path', () => {
  const current = session();
  const actor = {
    instanceId: 'actor:rennick', templateId: 'npc:rennick', name: 'Rennick', presence: 'present',
    locationId: 'location:room', areaId: 'area:room',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    data: { inventory: [{ stackId: 'stack:key', itemTemplateId: 'item:key', name: '钥匙', aliases: ['key'], quantity: 1 }] },
    hardFacts: [], knowledge: [], resources: [], statuses: [], relationships: {}
  };
  current.actorInstances = [actor];
  current.scene.actorInstanceIds = [actor.instanceId];
  current.scene.actorInteractionModes = { [actor.instanceId]: 'present' };
  const runtimeContext = {
    world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } },
    resolverContext: { presentActorInstanceIds: [actor.instanceId] }
  };
  const action = 'I quietly lift the key from Rennick while he is distracted.';
  const actionAssessment = {
    status: 'check-required',
    consequenceFamily: 'utility',
    normalizedIntent: { action: 'acquire-item', execution: 'execute', targetId: actor.instanceId },
    targetRefs: [{ id: actor.instanceId, kind: 'actor' }],
    itemRefs: [],
    abilityRefs: [],
    method: action,
    requiredFacts: ['target-present'],
    satisfiedFacts: ['target-present'],
    missingFacts: [],
    authoritativeEvidence: [{ sourceRef: actor.instanceId, fact: 'target-present' }],
    checkSpec: { skillId: 'skill:notice', difficulty: 10 },
    allowedOutcomeScope: ['describe the resolved attempt and immediate reaction'],
    forbiddenOutcomeClaims: ['inventory change'],
    reason: 'The attempt has an uncertain outcome and requires a Check.'
  };
  const transaction = gm.beginTurnV2(current, {
    action,
    transactionId: 'tx:steal-key-check',
    agencyByAssessment: [[]], actionAssessment,
    actionAdjudicationAudit: { taskName: 'generateActionInfo', taskSource: 'fixture', transactionId: 'tx:steal-key-check' }
  }, sessionRuntime, runtimeContext);
  assert.equal(transaction.actionAssessment.status, 'check-required');
  assert.equal(transaction.actionAdjudicationAudit.enteredCheck, true);
  assert.equal(transaction.resolution.checks.length, 1);
  assert.equal(transaction.resolution.actionSet.attempts.length, 1);
  assert.equal(transaction.resolution.actionSet.primaryAttemptId, 'tx:steal-key-check:attempt:1');
  assert.equal(transaction.resolution.semantics.handling, 'checked');
});

test('mixed quoted speech and item action reaches assessed Resolver Check path', () => {
  const current = session();
  const actor = {
    instanceId: 'actor:rennick', templateId: 'npc:rennick', name: 'Rennick', presence: 'present',
    locationId: 'location:room', areaId: 'area:room',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    data: { inventory: [{ stackId: 'stack:key', itemTemplateId: 'item:key', name: '钥匙', aliases: ['key'], quantity: 1 }] },
    hardFacts: [], knowledge: [], resources: [], statuses: [], relationships: {}
  };
  current.actorInstances = [actor];
  current.scene.actorInstanceIds = [actor.instanceId];
  current.scene.actorInteractionModes = { [actor.instanceId]: 'present' };
  const runtimeContext = {
    world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } },
    resolverContext: { presentActorInstanceIds: [actor.instanceId] }
  };
  const action = '“别看我。”我伸手去拿 Rennick 的钥匙。“只是看看。”';
  const classification = gm.classifyTurnActionV2(current, { action, transactionId: 'tx:mixed-quote-gate' }, runtimeContext);
  assert.equal(classification.requiresActionAssessment, true);
  assert.equal(classification.gate.reason, 'freeform-semantic-assessment');
  assert.ok(gm.buildActionAdjudicationRequestV2(current, { action, transactionId: 'tx:mixed-quote-request' }, runtimeContext));

  const actionAssessment = {
    status: 'check-required',
    consequenceFamily: 'utility',
    normalizedIntent: {
      action: 'acquire-item', execution: 'execute', targetId: actor.instanceId,
      intendedSpeech: { mode: 'direct', text: '别看我。' }
    },
    targetRefs: [{ id: actor.instanceId, kind: 'actor' }],
    itemRefs: [],
    abilityRefs: [],
    method: action,
    missingFacts: [],
    checkSpec: { skillId: 'skill:notice', difficulty: 10 },
    reason: 'The item action requires a Check.'
  };
  const transaction = gm.beginTurnV2(current, {
    action,
    transactionId: 'tx:mixed-quote-check',
    agencyByAssessment: [[]], actionAssessment,
    actionAdjudicationAudit: { taskName: 'generateActionInfo', taskSource: 'fixture', transactionId: 'tx:mixed-quote-check' }
  }, sessionRuntime, runtimeContext);
  assert.equal(transaction.actionAssessment.status, 'check-required');
  assert.equal(transaction.actionAdjudicationAudit.enteredCheck, true);
  assert.equal(transaction.resolution.checks.length, 1);
  assert.equal(transaction.resolution.actionSet.attempts.length, 1);
  assert.equal(transaction.resolution.actionSet.primaryAttemptId, 'tx:mixed-quote-check:attempt:1');
  assert.equal(transaction.resolution.semantics.handling, 'checked');
});

test('authority references route to semantic ambiguity without consequence proof', () => {
  const current = session();
  const actor = {
    instanceId: 'actor:rennick', templateId: 'npc:rennick', name: 'Rennick', presence: 'present',
    locationId: 'location:room', areaId: 'area:room',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    data: { inventory: [{ stackId: 'stack:key', itemTemplateId: 'item:key', name: '钥匙', aliases: ['key'], quantity: 1 }] },
    hardFacts: [], knowledge: [], resources: [], statuses: [], relationships: {}
  };
  current.actorInstances = [actor];
  current.scene.actorInstanceIds = [actor.instanceId];
  current.scene.actorInteractionModes = { [actor.instanceId]: 'present' };
  const runtimeContext = { resolverContext: { presentActorInstanceIds: [actor.instanceId] } };
  const references = [
    '我问 Rennick，这把钥匙是不是他的。',
    'I ask Rennick whether the key is his.',
    '我看着 Rennick 的钥匙，问他：“这是你的？”',
    "I look at Rennick's key.",
    "I inspect Rennick's key."
  ];
  for (const [index, action] of references.entries()) {
    const classification = gm.classifyTurnActionV2(current, { action, transactionId: `tx:red-authority-reference:${index}` }, runtimeContext);
    assert.equal(classification.gate.requiresAssessment, true, action);
    assert.equal(classification.requiresActionAssessment, true, action);
    assert.equal(classification.gate.reason, 'freeform-semantic-assessment', action);

    const request = gm.buildActionAdjudicationRequestV2(current, {
      action,
      transactionId: `tx:authority-reference-request:${index}`
    }, runtimeContext);
    assert.deepEqual(request.routingSignals, { reason: 'freeform-semantic-assessment' }, action);
  }

  const action = references[0];
  const allowedAssessment = {
    status: 'allowed',
    consequenceFamily: 'narrative-only',
    normalizedIntent: { action: 'observe', execution: 'execute', targetId: actor.instanceId },
    targetRefs: [{ id: actor.instanceId, kind: 'actor' }],
    itemRefs: [],
    abilityRefs: [],
    method: action,
    requiredFacts: ['target-present'],
    satisfiedFacts: ['target-present'],
    missingFacts: [],
    authoritativeEvidence: [{ sourceRef: actor.instanceId, fact: 'target-present' }],
    allowedOutcomeScope: ['describe the reference or observation without executing it'],
    forbiddenOutcomeClaims: ['inventory change', 'control transfer'],
    reason: 'The Player is asking about the item rather than attempting to change its control.'
  };
  const transaction = gm.beginTurnV2(current, {
    action,
    transactionId: 'tx:authority-reference-allowed',
    agencyByAssessment: [[]], actionAssessment: allowedAssessment,
    actionAdjudicationAudit: { taskName: 'generateActionInfo', taskSource: 'fixture', transactionId: 'tx:authority-reference-allowed' }
  }, sessionRuntime, runtimeContext);
  assert.equal(transaction.actionAssessment.status, 'allowed');
  assert.deepEqual(transaction.resolution.checks, []);
  assert.deepEqual(transaction.resolution.approvedOps, []);
  assert.deepEqual(transaction.resolution.settlementPreview, []);
  assert.deepEqual(transaction.resolution.semantics, {
    execution: 'resolved', handling: 'narrative-only', outcome: 'none'
  });
  assert.equal(transaction.actionAdjudicationAudit.enteredCheck, false);
  assert.equal(transaction.actionAdjudicationAudit.producedStateOps, false);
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
  assert.deepEqual(request.bindingRefs['resource@1'], {
    id: 'player:resource:hp', kind: 'resource', actorId: 'player', resourceId: 'hp'
  });
  assert.deepEqual(request.bindingRefs['mechanics@1'], {
    id: `world-mechanics:${worldTask.sourceHash}`, kind: 'mechanics-source'
  });
  assert.deepEqual(request.authoritativeContext.mechanicsSourceRefs, ['mechanics@1']);
  assert.deepEqual(
    request.authoritativeContext.entities.find(entry => entry.id === 'resource@1'),
    { id: 'resource@1', resourceId: 'resource@1', actorId: 'actor@1', kind: 'resource', name: 'HP', current: 10, max: 10 }
  );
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

test('Action Assessment final provider messages distinguish recent dialogue without changing hard authority', async () => {
  const { buildActionAssessmentMessages } = await import('../scripts/ai-narrative-smoke.mjs');
  const actors = [
    {
      instanceId: 'actor:guide', templateId: 'npc:guide', name: 'Guide', presence: 'present',
      locationId: 'location:room', areaId: 'area:room', summary: 'A patient guide.',
      capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: []
    },
    {
      instanceId: 'actor:warden', templateId: 'npc:warden', name: 'Warden', presence: 'present',
      locationId: 'location:room', areaId: 'area:room', summary: 'A careful warden.',
      capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: []
    }
  ];
  const makeSession = (speakerId, dialogue) => {
    const current = session();
    current.actorInstances = structuredClone(actors);
    current.scene.actorInstanceIds = actors.map(actor => actor.instanceId);
    current.scene.actorInteractionModes = Object.fromEntries(actors.map(actor => [actor.instanceId, 'present']));
    current.narrative.records = [{
      id: `record:${speakerId}`,
      turn: 4,
      kind: 'turn',
      action: 'wait for the reply',
      text: dialogue,
      blocks: [{ id: `block:${speakerId}`, type: 'dialogue', speakerId, text: dialogue }]
    }];
    return current;
  };
  const runtimeContext = {
    world: {
      aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] },
      worldMap: {
        locations: [{
          id: 'location:room', name: 'House', publicSummary: 'A weathered house.',
          areas: [{ id: 'area:room', name: 'Room', publicSummary: 'A room with a locked door.' }]
        }]
      }
    },
    resolverContext: {}
  };
  const requestA = gm.buildActionAdjudicationRequestV2(makeSession('actor:guide', '把钥匙交给我。'), {
    action: '照做。', transactionId: 'tx:soft-guide'
  }, runtimeContext);
  const requestB = gm.buildActionAdjudicationRequestV2(makeSession('actor:warden', '把门打开。'), {
    action: '照做。', transactionId: 'tx:soft-warden'
  }, runtimeContext);
  assert.ok(requestA);
  assert.ok(requestB);
  assert.deepEqual(requestA.authoritativeContext, requestB.authoritativeContext);

  const payloadA = JSON.parse(buildActionAssessmentMessages(requestA)[1].content);
  const payloadB = JSON.parse(buildActionAssessmentMessages(requestB)[1].content);
  assert.deepEqual(payloadA.authoritativeContext, payloadB.authoritativeContext);
  assert.equal(payloadA.interpretationContext.fragments[0].text, '把钥匙交给我。');
  assert.equal(payloadB.interpretationContext.fragments[0].text, '把门打开。');
  assert.equal(payloadA.interpretationContext.fragments[0].speakerRef, 'actor@2');
  assert.equal(payloadB.interpretationContext.fragments[0].speakerRef, 'actor@3');
  assert.equal(payloadA.interpretationContext.previousPlayerAction.text, 'wait for the reply');
  assert.equal(payloadA.interpretationContext.currentPlace.visibleSummary, 'A room with a locked door.');
  assert.equal(payloadA.interpretationContext.fragments.length, 1);
  assert.match(payloadA.interpretationContext.authority, /Soft interpretation context only/);
  assert.match(payloadA.interpretationContext.authority, /never overrides authoritativeContext/);

  const marker = 'GUIDANCE_MARKER_DO_NOT_DROP';
  const guidanceRequest = gm.buildActionAdjudicationRequestV2(makeSession('actor:guide', '把钥匙交给我。'), {
    action: '照做。', transactionId: 'tx:guidance', planningGuidance: [marker]
  }, runtimeContext);
  const guidanceMessages = buildActionAssessmentMessages(guidanceRequest);
  const guidancePayload = JSON.parse(guidanceMessages[1].content);
  assert.deepEqual(guidancePayload.planningGuidance, [marker]);
  assert.equal(JSON.stringify(guidancePayload.authoritativeContext).includes(marker), false);
  assert.equal(guidanceMessages[0].content.includes(marker), false);
});

test('historical or offstage dialogue stays soft prose provenance without an Actor binding', async () => {
  const { buildActionAssessmentMessages } = await import('../scripts/ai-narrative-smoke.mjs');
  const current = session();
  const present = {
    instanceId: 'actor:present', templateId: 'npc:present', name: 'Present Guide', presence: 'present',
    locationId: 'location:room', areaId: 'area:room', capabilities: { canSpeak: true, canRespond: true }, resources: [], statuses: []
  };
  const departed = {
    instanceId: 'actor:departed', templateId: 'npc:departed', name: 'Departed Guide', presence: 'departed',
    locationId: 'location:old', areaId: 'area:old', capabilities: { canSpeak: true, canRespond: true }, resources: [], statuses: []
  };
  current.actorInstances = [present, departed];
  current.scene.actorInstanceIds = [present.instanceId];
  current.scene.actorInteractionModes = { [present.instanceId]: 'present' };
  current.narrative.records = [{
    id: 'record:historical-dialogue', turn: 3, kind: 'turn', action: 'remember the warning',
    text: 'Departed Guide once said to keep the gate shut.',
    blocks: [{ id: 'block:historical-dialogue', type: 'dialogue', speakerId: departed.instanceId, text: '把门关好。' }]
  }];
  const request = gm.buildActionAdjudicationRequestV2(current, {
    action: '照他说的做。', transactionId: 'tx:historical-soft'
  }, { world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } }, resolverContext: {} });
  const payload = JSON.parse(buildActionAssessmentMessages(request)[1].content);
  const historical = payload.interpretationContext.fragments[0];
  assert.equal(payload.authoritativeContext.entities.some(entry => entry.name === 'Departed Guide'), false);
  assert.equal(Object.values(request.bindingRefs).some(binding => binding.id === departed.instanceId), false);
  assert.equal(Object.hasOwn(historical, 'speakerRef'), false);
  assert.equal(historical.speakerLabel, 'Departed Guide');
  assert.equal(historical.speakerLabelProvenance, 'speakerLabel is soft prose provenance, not an Actor binding.');
});

test('interpretation context uses deterministic recent fragments and fixed prose budgets', () => {
  const current = session();
  current.locationState.sessionAreaOverlays['area:room'].summary = '场景摘要'.repeat(300);
  current.narrative.records = Array.from({ length: 5 }, (_, index) => ({
    id: `record:budget:${index + 1}`,
    turn: index + 1,
    kind: 'turn',
    action: `previous action ${'x'.repeat(260)}`,
    text: `record text ${index + 1}`,
    blocks: [{
      id: `block:budget:${index + 1}`,
      type: index % 2 ? 'narration' : 'dialogue',
      ...(index % 2 ? {} : { speakerId: 'actor:historical' }),
      text: `visible fragment ${index + 1} ${'正文'.repeat(400)}`,
      subtitleText: 'SUBTITLE_DUPLICATE_MUST_NOT_ENTER'
    }]
  }));
  const request = gm.buildActionAdjudicationRequestV2(current, {
    action: 'look around', transactionId: 'tx:soft-budget'
  }, { world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } }, resolverContext: {} });
  const context = request.interpretationContext;
  assert.deepEqual(context.fragments.map(fragment => fragment.recordId), [
    'record:budget:3', 'record:budget:4', 'record:budget:5'
  ]);
  assert.ok(context.fragments.every(fragment => Array.from(fragment.text).length <= 600));
  assert.ok(Array.from(context.previousPlayerAction.text).length <= 180);
  assert.ok(Array.from(context.currentPlace.visibleSummary).length <= 400);
  const proseLength = context.fragments.reduce((sum, fragment) => sum + Array.from(fragment.text).length, 0)
    + Array.from(context.previousPlayerAction.text).length
    + Array.from(context.currentPlace.visibleSummary).length;
  assert.ok(proseLength <= 2400);
  assert.equal(JSON.stringify(context).includes('SUBTITLE_DUPLICATE_MUST_NOT_ENTER'), false);
});

test('Fast GM excludes a present Actor at another Location even when the Area id is reused', () => {
  const current = session();
  const remote = {
    instanceId: 'actor:remote-same-area', templateId: 'npc:remote-same-area', name: 'Remote', presence: 'present',
    locationId: 'location:other', areaId: 'area:room', capabilities: { canRespond: true }, resources: [], statuses: []
  };
  current.actorInstances.push(remote);
  current.scene.actorInstanceIds = [remote.instanceId];
  current.scene.actorInteractionModes = { [remote.instanceId]: 'present' };
  const request = gm.buildActionAdjudicationRequestV2(current, {
    action: 'stab Remote', transactionId: 'tx:fast-gm-reused-area'
  }, {
    world: { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } }, resolverContext: {}
  });
  assert.equal(request.authoritativeContext.entities.some(entry => entry.kind === 'actor' && entry.name === 'Remote'), false);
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
    consequenceFamily: 'attack',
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
    agencyByAssessment: [[]], actionAssessment: baseAssessment,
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
    agencyByAssessment: [[]], actionAssessment: {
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
  ambiguousAssessment.checkSpec = { skillId: 'skill@1', targetId: 'actor@2', difficulty: 10 };
  const ambiguous = gm.beginTurnV2(current, {
    action: 'attack one of them',
    transactionId: 'tx:matching-candidate-set',
    actionAssessmentRequired: true,
    agencyByAssessment: [[]], actionAssessment: ambiguousAssessment,
    actionBindingRefs: request.bindingRefs
  }, sessionRuntime, runtimeContext);
  assert.notEqual(ambiguous.resolution.ruling.status, 'needs-clarification');
  assert.deepEqual(
    ambiguous.resolution.assessment.targetRefs.map(ref => ref.id),
    ['actor:target']
  );
  assert.equal(ambiguous.resolution.checks.length, 1);
  assert.deepEqual(ambiguous.resolution.assessment.normalizedIntent.targetIds, ['actor:target', 'actor:other']);
  assert.ok(ambiguous.resolution.diagnostics.some(entry => entry.code === 'action-targets-constrained'));

  const prioritized = gm.beginTurnV2(current, {
    action: 'attack all of them, starting with Other',
    transactionId: 'tx:player-target-priority',
    actionAssessmentRequired: true,
    agencyByAssessment: [[]], actionAssessment: {
      ...ambiguousAssessment,
      normalizedIntent: {
        ...ambiguousAssessment.normalizedIntent,
        targetPriorityIds: ['actor@3']
      }
    },
    actionBindingRefs: request.bindingRefs
  }, sessionRuntime, runtimeContext);
  assert.deepEqual(prioritized.resolution.assessment.targetRefs, [{ id: 'actor:other', kind: 'actor' }]);
  assert.equal(
    prioritized.resolution.diagnostics.find(entry => entry.code === 'action-targets-constrained')?.authority,
    'player-interpreted-priority'
  );

  const consequentialChoice = gm.beginTurnV2(current, {
    action: 'attack one of them',
    transactionId: 'tx:material-target-choice',
    actionAssessmentRequired: true,
    agencyByAssessment: [[]], actionAssessment: ambiguousAssessment,
    actionBindingRefs: request.bindingRefs
  }, sessionRuntime, {
    ...runtimeContext,
    resolverContext: {
      ...runtimeContext.resolverContext,
      materiallyConsequentialTargetIds: ['actor:other']
    }
  });
  assert.equal(consequentialChoice.resolution.ruling.status, 'needs-clarification');
  assert.deepEqual(consequentialChoice.resolution.checks, []);
  assert.ok(consequentialChoice.resolution.diagnostics.some(entry => entry.code === 'action-target-clarification-required'));

  assert.throws(() => gm.beginTurnV2(current, {
      action: request.playerAction,
      transactionId: 'tx:contradictory-local-ref',
      actionAssessmentRequired: true,
      agencyByAssessment: [[]], actionAssessment: {
        ...baseAssessment,
        normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'player' }
      },
      actionBindingRefs: request.bindingRefs
    }, sessionRuntime, runtimeContext), error => {
      assert.equal(error.code, 'action-assessment-target-binding-conflict');
      assert.equal(error.recoverable, true);
      return true;
    });

  assert.throws(() => gm.beginTurnV2(current, {
      action: request.playerAction,
      transactionId: 'tx:evidence-only-local-ref',
      actionAssessmentRequired: true,
      agencyByAssessment: [[]], actionAssessment: {
        ...baseAssessment,
        status: 'allowed',
        targetRefs: [],
        itemRefs: [],
        abilityRefs: [],
        authoritativeEvidence: [{ sourceRef: 'actor@2' }]
      },
      actionBindingRefs: request.bindingRefs
    }, sessionRuntime, runtimeContext), error => {
      assert.equal(error.code, 'action-assessment-target-binding-unresolved');
      assert.equal(error.recoverable, true);
      return true;
    });

  const unknown = gm.beginTurnV2(current, {
    action: request.playerAction,
    transactionId: 'tx:unknown-local-ref',
    actionAssessmentRequired: true,
    agencyByAssessment: [[]], actionAssessment: { ...baseAssessment, itemRefs: [{ id: 'item@999', kind: 'item' }] },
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
    agencyByAssessment: [[]], actionAssessment: {
      status: 'check-required',
      consequenceFamily: 'attack',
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

test('Player utterances preserve source intent for narrative-language projection without gaining authority', () => {
  const current = session();
  const assessed = (action, normalizedIntent = {}) => ({
    status: 'allowed',
    consequenceFamily: normalizedIntent.intendedSpeech ? 'speech-social' : 'narrative-only',
    normalizedIntent: { action: 'free-action', execution: 'execute', ...normalizedIntent },
    targetRefs: [], itemRefs: [], abilityRefs: [], method: action,
    missingFacts: [], authoritativeEvidence: [], reason: 'The action can continue within confirmed scene facts.'
  });
  const begin = (action, id, actionAssessment = null) => gm.beginTurnV2(current, {
    action,
    transactionId: id,
    ...(actionAssessment ? { agencyByAssessment: [[]], actionAssessment } : {})
  }, sessionRuntime, {});

  const sourceSpeech = '有谁亲眼看到这个男孩杀人了吗';
  const ready = begin(`“${sourceSpeech}”`, 'tx:player-speech-ready');
  assert.deepEqual(ready.plan.narrativeBrief.actionPerformanceContext.playerUtterance, {
    speakerId: ready.plan.narrativeBrief.scenePolicy.playerId,
    text: sourceSpeech,
    authority: ready.plan.narrativeBrief.actionPerformanceContext.playerUtterance.authority
  });
  assert.equal(current.settings.narrativeLanguage, 'en');
  assert.equal(ready.plan.narrativeBrief.actionPerformanceContext.playerIntent, `“${sourceSpeech}”`);
  assert.match(ready.plan.narrativeBrief.actionPerformanceContext.playerUtterance.authority, /creates no Canon.*title.*relationship.*Quest.*StateOp/is);
  assert.match(ready.plan.narrativeBrief.actionPerformanceContext.enactmentOrder[0], /Player Actor.*intended utterance.*narrative output language.*spoken claim.*world truth/i);
  assert.doesNotMatch(ready.plan.narrativeBrief.actionPerformanceContext.enactmentOrder[0], /exact supplied text/i);

  const claim = begin(
    'I tell the herald, "I am the king."',
    'tx:player-speech-claim',
    assessed('I tell the herald, "I am the king."', {
      intendedSpeech: { mode: 'direct', text: 'I am the king.' }
    })
  );
  assert.equal(claim.plan.narrativeBrief.actionPerformanceContext.playerUtterance.text, 'I am the king.');
  assert.deepEqual(claim.resolution.approvedOps, []);
  assert.equal(Object.hasOwn(claim.resolution, 'canon'), false);

  const movement = begin(
    'I cross the room and notice the latch.',
    'tx:ordinary-non-speech',
    assessed('I cross the room and notice the latch.', { action: 'observe' })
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
    consequenceFamily: 'narrative-only',
    normalizedIntent: { action: 'search', execution: 'execute' },
    targetRefs: [],
    itemRefs: [],
    method: 'Search the hidden compartment',
    requiredFacts: [],
    satisfiedFacts: [],
    missingFacts: [],
    authoritativeEvidence: [],
    allowedOutcomeScope: ['describe the search'],
    forbiddenOutcomeClaims: ['Quest/Relationship/Canon/permanent fact'],
    reason: 'Search has no authoritative state change.'
  };
  const transaction = gm.beginTurnV2(current, {
    action: 'Search the hidden compartment',
    transactionId: 'tx:one-assessment',
    agencyByAssessment: [[]], actionAssessment: assessment,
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
  assert.deepEqual(transaction.actionAssessment, {
    status: assessment.status,
    consequenceFamily: assessment.consequenceFamily,
    normalizedIntent: assessment.normalizedIntent,
    targetRefs: assessment.targetRefs,
    itemRefs: assessment.itemRefs,
    method: assessment.method,
    missingFacts: assessment.missingFacts,
    reason: assessment.reason
  });
  assert.equal(transaction.actionAdjudicationAudit.assessmentStatus, 'allowed');
  assert.equal(transaction.actionAdjudicationAudit.enteredCheck, false);
  assert.equal(transaction.actionAdjudicationAudit.producedStateOps, false);
  assert.deepEqual(transaction.plan.narrativeBrief.actionAssessment, transaction.actionAssessment);
  assert.deepEqual(transaction.plan.narrativeBrief.actionScope, transaction.resolution.actionScope);
  assert.deepEqual(transaction.plan.narrativeBrief.fixedResolution.actionScope, transaction.resolution.actionScope);
  assert.deepEqual(transaction.plan.narrativeBrief.fixedResolution.approvedOps, []);
});

test('pure direct speech is the tiny fast path while other ordinary freeform is assessed', () => {
  const current = session();
  const actor = {
    instanceId: 'actor:guide', templateId: 'npc:guide', name: 'Guide', presence: 'present',
    locationId: 'location:room', areaId: 'area:room',
    capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: []
  };
  current.actorInstances = [actor];
  current.scene.actorInstanceIds = [actor.instanceId];
  current.scene.actorInteractionModes = { [actor.instanceId]: 'present' };
  const runtimeContext = { resolverContext: { presentActorInstanceIds: [actor.instanceId] } };

  const quoted = gm.classifyTurnActionV2(current, { action: '“我这是在哪？”', transactionId: 'tx:quoted' }, runtimeContext);
  assert.equal(quoted.requiresActionAssessment, false);
  assert.equal(quoted.gate.reason, 'safe-narrative-fast-path');
  assert.equal(gm.buildActionAdjudicationRequestV2(current, { action: '“我这是在哪？”', transactionId: 'tx:quoted-request' }, runtimeContext), null);

  for (const [label, action] of [
    ['unquoted answer', 'I answer the guide calmly.'],
    ['visible observation', 'I look at the room.'],
    ['waiting', 'I wait for her answer.'],
    ['micro-action', 'I shrug and stay here.']
  ]) {
    const classification = gm.classifyTurnActionV2(current, { action, transactionId: `tx:gate:${label}` }, runtimeContext);
    assert.equal(classification.gate.requiresAssessment, true, label);
    assert.equal(classification.requiresActionAssessment, true, label);
    assert.ok(gm.buildActionAdjudicationRequestV2(current, { action, transactionId: `tx:request:${label}` }, runtimeContext), label);
  }

  const quote = gm.beginTurnV2(current, {
    action: '“我这是在哪？”', transactionId: 'tx:quote-hint'
  }, sessionRuntime, runtimeContext);
  assert.equal(quote.plan.narrativeBrief.actionPerformanceContext.playerUtterance.text, '我这是在哪？');

  const title = gm.classifyTurnActionV2(current, {
    action: 'I read 《The Hobbit》.', transactionId: 'tx:book-title'
  }, runtimeContext);
  assert.equal(title.gate.requiresAssessment, true);
  assert.ok(!title.speechHint);
  const titleTurn = gm.beginTurnV2(current, {
    action: 'I read 《The Hobbit》.', transactionId: 'tx:book-title-turn',
    agencyByAssessment: [[]], actionAssessment: {
      status: 'allowed',
      consequenceFamily: 'narrative-only',
      normalizedIntent: { action: 'observe', execution: 'execute' },
      targetRefs: [], itemRefs: [], abilityRefs: [], method: 'Read the book title.',
      missingFacts: [], authoritativeEvidence: [], reason: 'The title is ordinary narration.'
    }
  }, sessionRuntime, runtimeContext);
  assert.equal(Object.hasOwn(titleTurn.plan.narrativeBrief.actionPerformanceContext, 'playerUtterance'), false);
});

test('public speech remains narrative-only even with multiple present listeners', () => {
  const current = session();
  const actor = {
    instanceId: 'actor:guide', templateId: 'npc:guide', name: 'Guide', presence: 'present',
    locationId: 'location:room', areaId: 'area:room', capabilities: { canSpeak: true, canRespond: true }, resources: [], statuses: []
  };
  current.actorInstances = [actor, { ...actor, instanceId: 'actor:other', templateId: 'npc:other', name: 'Other' }];
  current.scene.actorInstanceIds = ['actor:guide', 'actor:other'];
  current.scene.actorInteractionModes = { 'actor:guide': 'present', 'actor:other': 'present' };
  const runtimeContext = { resolverContext: { presentActorInstanceIds: ['actor:guide', 'actor:other'] } };
  const classification = gm.classifyTurnActionV2(current, { action: '“大家听我说。”', transactionId: 'tx:public-speech' }, runtimeContext);
  assert.equal(classification.gate.requiresAssessment, false);
  assert.equal(classification.requiresActionAssessment, false);
  assert.equal(gm.buildActionAdjudicationRequestV2(current, { action: '“大家听我说。”', transactionId: 'tx:public-speech-request' }, runtimeContext), null);
  const transaction = gm.beginTurnV2(current, { action: '“大家听我说。”', transactionId: 'tx:public-speech-turn' }, sessionRuntime, runtimeContext);
  assert.deepEqual(transaction.resolution.approvedOps, []);
  assert.equal(Object.hasOwn(transaction, 'directSpeechFastPath'), false);
  assert.equal(transaction.plan.narrativeBrief.actionPerformanceContext.playerUtterance.text, '大家听我说。');
});

test('a permanent declaration cannot write Canon or StateOps without an assessed result', () => {
  const current = session();
  const action = 'I permanently become the rightful king.';
  const classification = gm.classifyTurnActionV2(current, { action, transactionId: 'tx:permanent-gate' }, {});
  assert.equal(classification.gate.requiresAssessment, true);
  assert.throws(() => gm.beginTurnV2(current, { action, transactionId: 'tx:permanent-declaration' }, sessionRuntime, {}), error => {
    assert.equal(error.code, 'action-assessment-unavailable');
    assert.equal(error.recoverable, true);
    return true;
  });
});

test('mixed consequential input preserves the supplied intendedSpeech on its assessed intent', () => {
  const current = session();
  const actor = {
    instanceId: 'actor:target', templateId: 'npc:target', name: 'Target', presence: 'present',
    locationId: 'location:room', areaId: 'area:room', capabilities: { canSpeak: true, canRespond: true },
    hardFacts: [], knowledge: [], resources: [], statuses: [], relationships: {}
  };
  current.actorInstances = [actor];
  current.scene.actorInstanceIds = [actor.instanceId];
  current.scene.actorInteractionModes = { [actor.instanceId]: 'present' };
  const action = 'I attack Target and say “Stand back!”';
  const classification = gm.classifyTurnActionV2(current, { action, transactionId: 'tx:mixed-gate' }, {});
  assert.equal(classification.gate.requiresAssessment, true);
  const actionAssessment = {
    status: 'check-required',
    consequenceFamily: 'attack',
    normalizedIntent: {
      action: 'attack', execution: 'execute', targetId: 'actor:target',
      intendedSpeech: { mode: 'direct', text: 'Stand back!' }
    },
    targetRefs: [{ id: 'actor:target', kind: 'actor' }], itemRefs: [], abilityRefs: [],
    method: 'Attack Target while saying the supplied words.',
    requiredFacts: [], satisfiedFacts: [], missingFacts: [], authoritativeEvidence: [],
    checkSpec: { skillId: 'skill:notice', difficulty: 10 },
    allowedOutcomeScope: ['describe one resolved attack'], forbiddenOutcomeClaims: ['damage'],
    reason: 'Resolve one attack with the supplied speech.'
  };
  const transaction = gm.beginTurnV2(current, {
    action, transactionId: 'tx:mixed-assessed', actionAssessmentRequired: true, agencyByAssessment: [["attack"]], actionAssessment
  }, sessionRuntime, { resolverContext: { genericCheckPolicy: { defaultRisk: 'moderate' } } });
  assert.deepEqual(transaction.resolution.assessment.normalizedIntent.intendedSpeech, actionAssessment.normalizedIntent.intendedSpeech);
  assert.deepEqual(transaction.plan.narrativeBrief.actionAssessment.normalizedIntent.intendedSpeech, actionAssessment.normalizedIntent.intendedSpeech);
});

test('required but unavailable ActionAssessment throws before a resolution is created', () => {
  const current = session();
  assert.throws(() => gm.beginTurnV2(current, {
    action: 'Kill Bain',
    transactionId: 'tx:kill-bain-unavailable',
    actionAssessmentRequired: true,
    agencyByAssessment: [[]], actionAssessment: null,
    actionAdjudicationAudit: {
      assessmentFallbackUsed: true,
      failureCode: 'action-assessment-schema-invalid'
    }
  }, sessionRuntime, {}), error => {
    assert.equal(error.code, 'action-assessment-unavailable');
    assert.equal(error.recoverable, true);
    assert.equal(error.audit.failureCode, 'action-assessment-schema-invalid');
    return true;
  });
});

test('isolated forbidden result prose is stripped while a safe attempt remains displayable', () => {
  const current = session();
  const transaction = gm.beginTurnV2(current, {
    action: 'cut his head off',
    transactionId: 'tx:behead-unavailable',
    actionAssessmentRequired: true,
    agencyByAssessment: [[]], actionAssessment: {
      status: 'allowed',
      consequenceFamily: 'narrative-only',
      normalizedIntent: { action: 'free-action', execution: 'execute' },
      targetRefs: [],
      itemRefs: [],
      abilityRefs: [],
      method: 'Attempt the described action.',
      missingFacts: ['The target outcome is not authoritative.'],
      authoritativeEvidence: [],
      reason: 'The attempt can be narrated without confirming a lasting result.'
    }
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

function controlledActor(instanceId = 'actor:keeper', mode = 'present', overrides = {}) {
  return {
    instanceId, templateId: `npc:${instanceId.split(':').at(-1)}`, name: 'Keeper', presence: 'present',
    locationId: 'location:room', areaId: 'area:room',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    hardFacts: [], knowledge: [], resources: [], statuses: [], relationships: {},
    controlledItems: {
      first: { name: 'Key', description: 'First key', quantity: 1 },
      second: { name: 'Key', itemTypeId: 'item:key:second', quantity: 1 }
    },
    ...overrides
  };
}

function actionWorld() {
  return { aiTaskRegistry: { schemaVersion: 1, tasks: [worldTask] } };
}

test('Fast GM projects only exact current physical controlled items and preserves same-name stable refs', () => {
  const current = session();
  const present = controlledActor();
  const reachable = controlledActor('actor:reachable', 'reachable');
  const offscene = controlledActor('actor:offscene', 'present', { locationId: 'location:other' });
  present.data = { inventory: [{ stackId: 'stack:legacy-key', itemTemplateId: 'item:legacy-key', name: 'Legacy key', quantity: 1 }] };
  current.actorInstances = [present, reachable, offscene];
  current.scene.actorInstanceIds = [present.instanceId, reachable.instanceId, offscene.instanceId];
  current.scene.actorInteractionModes = {
    [present.instanceId]: 'present', [reachable.instanceId]: 'reachable', [offscene.instanceId]: 'present'
  };
  const request = gm.buildActionAdjudicationRequestV2(current, {
    action: 'I quietly take a key from the keeper.', transactionId: 'tx:controlled-projection'
  }, { world: actionWorld(), resolverContext: {} });
  const controlledEntities = request.authoritativeContext.entities.filter(entity => entity.source === 'controlled-items');
  assert.equal(controlledEntities.length, 2);
  assert.equal(controlledEntities.every(entity => entity.ownerActorId === present.instanceId), true);
  assert.equal(request.authoritativeContext.entities.some(entity => entity.id === 'stack:legacy-key'), false);
  const controlledRefs = Object.values(request.bindingRefs)
    .filter(binding => binding.kind === 'item' && binding.id.startsWith('controlled-item:'))
    .map(binding => binding.id);
  assert.equal(controlledRefs.length, 2);
  assert.equal(new Set(controlledRefs).size, 2);
});

test('Resolver emits one controlled-item.transfer only after a successful exact acquisition check', () => {
  const current = session();
  current.player.skills[0].modifier = 20;
  const actor = controlledActor('actor:keeper', 'present', {
    controlledItems: { key: { itemTypeId: 'item:key', name: 'Key', description: 'Brass key', quantity: 2 } }
  });
  current.actorInstances = [actor];
  current.scene.actorInstanceIds = [actor.instanceId];
  current.scene.actorInteractionModes = { [actor.instanceId]: 'present' };
  const itemRef = sessionV2.controlledItemAuthorityId(actor.instanceId, 'key');
  const action = 'I take one key from the keeper.';
  const assessment = {
    status: 'check-required',
    consequenceFamily: 'utility',
    normalizedIntent: { action: 'acquire-item', execution: 'execute', targetId: actor.instanceId, amount: 1 },
    targetRefs: [{ id: actor.instanceId, kind: 'actor' }], itemRefs: [{ id: itemRef, kind: 'item' }], abilityRefs: [],
    method: action, missingFacts: [], requiredFacts: [], satisfiedFacts: [],
    checkSpec: { skillId: 'skill:notice', difficulty: 10, targetId: actor.instanceId, kind: 'acquire-item' },
    reason: 'The exact controlled item requires a check.'
  };
  const transaction = gm.beginTurnV2(current, {
    action, transactionId: 'tx:controlled-success', agencyByAssessment: [[]], actionAssessment: assessment,
    actionAdjudicationAudit: { taskName: 'generateActionInfo', taskSource: 'fixture', transactionId: 'tx:controlled-success' }
  }, sessionRuntime, { world: actionWorld(), resolverContext: {} });
  const transfers = transaction.resolution.approvedOps.filter(op => op.kind === 'controlled-item.transfer');
  assert.equal(transfers.length, 1);
  assert.deepEqual({ sourceActorId: transfers[0].sourceActorId, controlledItemId: transfers[0].controlledItemId, itemTemplateId: transfers[0].itemTemplateId, quantity: transfers[0].quantity }, {
    sourceActorId: actor.instanceId, controlledItemId: 'key', itemTemplateId: 'item:key', quantity: 1
  });
  const committed = reducer.applyStateOps(current, transaction.resolution.approvedOps, { transactionId: 'tx:controlled-success', timestamp: '2026-07-23T00:00:01Z', checks: transaction.resolution.checks });
  assert.equal(committed.ok, true);
  assert.equal(committed.session.actorInstances[0].controlledItems.key.quantity, 1);
  const acquired = committed.session.player.inventory.find(item => item.itemTemplateId === 'item:key');
  assert.equal(acquired?.quantity, 1);

  const failed = structuredClone(current);
  failed.player.skills[0].modifier = -100;
  const failedTransaction = gm.beginTurnV2(failed, {
    action, transactionId: 'tx:controlled-failure', agencyByAssessment: [[]], actionAssessment: assessment,
    actionAdjudicationAudit: { taskName: 'generateActionInfo', taskSource: 'fixture', transactionId: 'tx:controlled-failure' }
  }, sessionRuntime, { world: actionWorld(), resolverContext: {} });
  assert.equal(failedTransaction.resolution.approvedOps.some(op => op.kind === 'controlled-item.transfer'), false);
  assert.equal(failedTransaction.resolution.checks[0].outcome === 'failure' || failedTransaction.resolution.checks[0].outcome === 'critical-failure', true);
});
