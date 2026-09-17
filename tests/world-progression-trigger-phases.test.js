const test = require('node:test');
const assert = require('node:assert/strict');

const triggerRuntime = require('../src/runtime/trigger-runtime.js');
const sessionV2 = require('../src/runtime/session-v2.js');
const stateReducer = require('../src/runtime/state-reducer.js');

function createSession(overrides = {}) {
  return sessionV2.createSessionV2({
    sessionId: 'session:trigger-phases',
    timestamp: '2026-08-20T00:00:00Z',
    worldRef: {
      id: 'world:test', title: 'Test', version: '1', hash: 'hash',
      sourceLanguage: 'en', narrativeLanguage: 'en'
    },
    settings: {
      uiLanguage: 'en', narrativeLanguage: 'en',
      experienceFocus: 'balanced', gameIntensity: 'standard'
    },
    player: { id: 'player', name: 'Player' },
    actorInstances: [],
    locationState: {
      currentLocationId: 'location:market', currentAreaId: 'area:market::square',
      visitedAreaIds: [], discoveredLocationIds: [], sessionAreaOverlays: {}
    },
    scene: { areaId: 'area:market::square', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] },
    turn: 4,
    ...overrides
  });
}

test('accepting a quest and firing its recurring source after reload keeps one quest instance', () => {
  const lifecycle = require('../src/runtime/quest-lifecycle.js');
  const templateId = 'quest-template:standing';
  const trigger = {
    id: 'trigger:standing', phase: 'state', runtimeStatus: 'active', recurring: true,
    sourceRefs: ['fixture:standing'],
    conditions: [{ id: 'at-market', type: 'party-location', operator: 'equals', value: 'location:market' }],
    effects: [{ type: 'quest-init', questTemplateId: templateId }]
  };
  const templates = { [templateId]: { title: 'Earn standing', steps: [], mainObjective: 'Report three deeds.' } };
  let session = createSession();
  const offer = triggerRuntime.compileStateTriggerOps({ session, triggers: [trigger], questTemplates: templates,
    acceptedDraft: { blocks: [] }, transactionId: 'tx:offer', turn: 5 });
  const offered = stateReducer.applyStateOps(session, offer.ops, { transactionId: 'tx:offer', timestamp: '2026-09-18T00:00:00Z' });
  assert.equal(offered.ok, true, JSON.stringify(offered.errors));
  assert.equal(offered.session.quests.length, 1);
  const questId = offered.session.quests[0].id;
  const accepted = lifecycle.executeQuestCommand(offered.session, {
    commandId: 'command:accept', transactionId: 'tx:accept', questId, kind: 'accept',
    timestamp: '2026-09-18T00:01:00Z'
  });
  assert.equal(accepted.ok, true, JSON.stringify(accepted.errors));
  session = sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(accepted.session)));
  const repeat = triggerRuntime.compileStateTriggerOps({ session, triggers: [trigger], questTemplates: templates,
    acceptedDraft: { blocks: [] }, transactionId: 'tx:repeat', turn: 6 });
  assert.equal(repeat.ops.some(op => op.kind === 'quest.create'), false);
  const continued = stateReducer.applyStateOps(session, repeat.ops, { transactionId: 'tx:repeat', timestamp: '2026-09-18T00:02:00Z' });
  assert.equal(continued.ok, true, JSON.stringify(continued.errors));
  assert.equal(continued.session.quests.length, 1);
  assert.equal(continued.session.quests[0].id, questId);
  assert.equal(continued.session.quests[0].status, 'active');
});

test('Planning action semantics deliver same-turn guidance and stage typed writes with stable identities', () => {
  const session = createSession();
  const triggers = [
    {
      id: 'trigger:planning:parley', phase: 'planning', runtimeStatus: 'active', recurring: false,
      sourceRefs: ['external-v1#/triggers/parley'],
      conditions: [
        { id: 'condition:action', type: 'action', query: 'The player sincerely offers a truce.' },
        { id: 'condition:text', type: 'action-text', query: 'The attempt explicitly mentions the signet.' }
      ],
      effects: [
        { type: 'story', instruction: 'Let the envoy recognize the signet before resolving the offer.' },
        { type: 'write-boolean', key: 'truceOffered', operator: 'set', value: true },
        { type: 'write-string', key: 'lastApproach', operator: 'set', value: 'parley' },
        { type: 'write-number', key: 'parleyAttempts', operator: 'add', value: 1 }
      ]
    },
    {
      id: 'trigger:planning:witness', phase: 'planning', runtimeStatus: 'active', recurring: false,
      sourceRefs: ['external-v1#/triggers/witness'],
      conditions: [{ id: 'condition:witness', type: 'action', query: 'The envoy can see the player.' }],
      effects: [{ type: 'write-number', key: 'witnessedOffers', operator: 'add', value: 2 }]
    }
  ];
  const action = 'I show the signet and offer a truce.';
  const assessment = triggerRuntime.collectPlanningTriggerAssessment({ session, triggers, action });

  assert.deepEqual(assessment.request, {
    conditions: [
      { conditionId: 'condition:action', query: 'The player sincerely offers a truce.' },
      { conditionId: 'condition:text', query: 'The attempt explicitly mentions the signet.' },
      { conditionId: 'condition:witness', query: 'The envoy can see the player.' }
    ],
    attempt: action,
    state: { turn: 4, locationId: 'location:market', areaId: 'area:market::square' }
  });

  const input = {
    session, triggers, action, transactionId: 'tx:planning', turn: 5,
    semanticResponse: {
      results: [
        { conditionId: 'condition:action', satisfied: true },
        { conditionId: 'condition:text', satisfied: true },
        { conditionId: 'condition:witness', satisfied: true }
      ]
    }
  };
  const first = triggerRuntime.compilePlanningTriggerPlan(input);
  const retry = triggerRuntime.compilePlanningTriggerPlan(input);

  assert.deepEqual(retry, first);
  assert.deepEqual(first.guidance, [{
    id: 'planning-guidance:trigger:planning:parley:5:0',
    triggerId: 'trigger:planning:parley',
    instruction: 'Let the envoy recognize the signet before resolving the offer.',
    sourceRefs: ['external-v1#/triggers/parley']
  }]);
  assert.deepEqual(first.ops.map(op => op.opId), [
    'tx:planning:planning-trigger:0000:commit',
    'tx:planning:planning-trigger:0001:commit'
  ]);
  assert.deepEqual(first.ops[0].storageWrites, [
    { key: 'truceOffered', value: true },
    { key: 'lastApproach', value: 'parley' },
    { key: 'parleyAttempts', value: 1 }
  ]);
  assert.deepEqual(first.ops[1].storageWrites, [{ key: 'witnessedOffers', value: 2 }]);
  assert.deepEqual(first.ops.flatMap(op => op.storyInstructions), []);

  const committed = stateReducer.applyStateOps(session, first.ops, {
    transactionId: 'tx:planning', timestamp: '2026-08-20T00:00:01Z'
  });
  assert.equal(committed.ok, true, JSON.stringify(committed.errors));
  assert.deepEqual(committed.session.triggerState.storage, {
    truceOffered: true, lastApproach: 'parley', parleyAttempts: 1, witnessedOffers: 2
  });
  assert.deepEqual(committed.session.triggerState.firedTriggerIds, [
    'trigger:planning:parley', 'trigger:planning:witness'
  ]);

  const replay = stateReducer.applyStateOps(committed.session, first.ops, {
    transactionId: 'tx:planning', timestamp: '2026-08-20T00:00:02Z'
  });
  assert.equal(replay.ok, true, JSON.stringify(replay.errors));
  assert.deepEqual(replay.session, committed.session);
});

test('Planning semantic assessment fails closed without staging guidance or state effects', () => {
  const session = createSession();
  const trigger = {
    id: 'trigger:planning:closed', phase: 'planning', runtimeStatus: 'active', recurring: false, sourceRefs: [],
    conditions: [{ id: 'condition:closed', type: 'action', query: 'The action meets the authored intent.' }],
    effects: [
      { type: 'story', instruction: 'This must not reach the Resolver.' },
      { type: 'write-boolean', key: 'unsafe', operator: 'set', value: true }
    ]
  };

  for (const semanticResponse of [null, { results: [] }, { results: [{ conditionId: 'condition:closed', satisfied: 'yes' }] }]) {
    const plan = triggerRuntime.compilePlanningTriggerPlan({
      session, triggers: [trigger], action: 'Try it.', semanticResponse,
      transactionId: 'tx:planning:closed', turn: 5
    });
    assert.deepEqual(plan.ops, []);
    assert.deepEqual(plan.guidance, []);
    assert.equal(plan.diagnostics.some(entry => entry.code === 'planning-trigger-semantic-unavailable'), true);
  }
});

test('State phase evaluates exact Quest and Event status conditions deterministically in authored order', () => {
  const session = createSession({
    quests: [
      {
        id: 'quest:road', templateId: 'quest-template:road', title: 'The Road', status: 'active',
        steps: [{ id: 'step:road', title: 'Travel', status: 'active' }], rewardApplied: false, source: 'trigger'
      },
      {
        id: 'quest:crown', templateId: 'quest-template:crown', title: 'The Crown', status: 'completed',
        steps: [{ id: 'step:crown', title: 'Return it', status: 'completed' }], rewardApplied: true, source: 'trigger'
      }
    ]
  });
  const triggers = [
    {
      id: 'trigger:quest-status', phase: 'state', runtimeStatus: 'active', recurring: false, sourceRefs: [],
      conditions: [{ id: 'q-active', type: 'quest-status', questTemplateId: 'quest-template:road', operator: 'equals', value: 'active' }],
      effects: [{ type: 'write-string', key: 'questState', operator: 'set', value: 'active' }]
    },
    {
      id: 'trigger:quests-completed', phase: 'state', runtimeStatus: 'active', recurring: false, sourceRefs: [],
      conditions: [{ id: 'q-complete', type: 'quests-completed', questTemplateId: 'quest-template:crown', operator: 'contains', value: 'quest-template:crown' }],
      effects: [{ type: 'write-boolean', key: 'crownReturned', operator: 'set', value: true }]
    },
    {
      id: 'trigger:event-inactive', phase: 'state', runtimeStatus: 'active', recurring: false, sourceRefs: [],
      conditions: [{ id: 'e-inactive', type: 'narrative-event-status', narrativeEventTemplateId: 'event-template:ambush', operator: 'equals', value: 'inactive' }],
      effects: [{ type: 'write-number', key: 'safeRoads', operator: 'add', value: 1 }]
    }
  ];

  assert.deepEqual(triggers.map(trigger => triggerRuntime.evaluateMechanicalCondition(trigger.conditions[0], session)), [
    { status: 'pass' }, { status: 'pass' }, { status: 'pass' }
  ]);
  const compiled = triggerRuntime.compileStateTriggerOps({
    session, structuralSession: session, triggers, acceptedDraft: { blocks: [] },
    transactionId: 'tx:state:deterministic', turn: 5
  });
  assert.equal(compiled.request, null);
  assert.deepEqual(compiled.ops.map(op => op.opId), [
    'tx:state:deterministic:trigger:0000:commit',
    'tx:state:deterministic:trigger:0001:commit',
    'tx:state:deterministic:trigger:0002:commit'
  ]);
  assert.deepEqual(compiled.ops.map(op => op.triggerId), triggers.map(trigger => trigger.id));
});

test('State story semantics use accepted bound prose and fail closed with stable story-effect IDs', () => {
  const session = {
    ...createSession(),
    narrative: { records: [{ id: 'record:old', turn: 3, text: 'Earlier accepted history.' }] }
  };
  const trigger = {
    id: 'trigger:state:revelation', phase: 'state', runtimeStatus: 'active', recurring: false,
    sourceRefs: ['external-v1#/triggers/revelation'],
    conditions: [{ id: 'condition:revelation', type: 'story', query: 'The accepted result reveals the hidden name.' }],
    effects: [
      { type: 'story', instruction: 'Carry the revealed name forward.' },
      { type: 'write-string', key: 'knownName', operator: 'set', value: 'Mara' }
    ]
  };
  const acceptedDraft = {
    blocks: [
      { type: 'narration', text: 'The accepted narration names Mara.' },
      { type: 'dialogue', text: 'Remember that name.' }
    ]
  };
  const assessment = triggerRuntime.collectStateTriggerAssessment({
    session, structuralSession: session, triggers: [trigger], acceptedDraft
  });
  assert.equal(assessment.request.currentStory, 'The accepted narration names Mara.\nRemember that name.');
  assert.deepEqual(assessment.request.history, ['Earlier accepted history.']);

  const unavailable = triggerRuntime.compileStateTriggerOps({
    session, structuralSession: session, triggers: [trigger], acceptedDraft,
    semanticResponse: null, transactionId: 'tx:state:closed', turn: 5
  });
  assert.deepEqual(unavailable.ops, []);
  assert.equal(unavailable.diagnostics.some(entry => entry.code === 'trigger-semantic-unavailable'), true);

  const input = {
    session, structuralSession: session, triggers: [trigger], acceptedDraft,
    semanticResponse: { results: [{ conditionId: 'condition:revelation', satisfied: true }] },
    transactionId: 'tx:state:accepted', turn: 5
  };
  const first = triggerRuntime.compileStateTriggerOps(input);
  assert.deepEqual(triggerRuntime.compileStateTriggerOps(input), first);
  assert.equal(first.ops.length, 1);
  assert.deepEqual(first.ops[0].storageWrites, [{ key: 'knownName', value: 'Mara' }]);
  assert.deepEqual(first.ops[0].storyInstructions, [{
    id: 'trigger-story:trigger:state:revelation:5:0',
    triggerId: 'trigger:state:revelation',
    instruction: 'Carry the revealed name forward.',
    createdTurn: 5,
    sourceRefs: ['external-v1#/triggers/revelation']
  }]);
});
