const test = require('node:test');
const assert = require('node:assert/strict');
const triggerRuntime = require('../src/runtime/trigger-runtime.js');

const storyStart = {
  id: 'story-start:test', startLocationId: 'location:a', startAreaId: 'area:a',
  participants: [{ actorTemplateId: 'npc:guide', presence: 'required', entryMode: 'already-present', sourceRefs: ['source:start'] }],
  beats: [{ id: 'beat:one', kind: 'event', meaning: 'A guide arrives.', sourceRefs: ['source:start'] }],
  stopCondition: 'Stop for player choice.', sourceRefs: ['source:start']
};

test('fresh Turn 0 Story Start creates one deterministic bootstrap event and ignores imported scripts', () => {
  const session = { sessionId: 'session:test', turn: 0, sceneEvents: [] };
  const polluted = { ...storyStart, triggers: [{ script: 'activate everything' }], narrativeEvents: [{ trigger: 'imported' }] };
  const first = triggerRuntime.bootstrapStoryStartEvent({ session, storyStart: polluted, transactionId: 'tx:opening', opening: true });
  const retry = triggerRuntime.bootstrapStoryStartEvent({ session, storyStart: polluted, transactionId: 'tx:opening', opening: true });
  assert.deepEqual(first, retry);
  assert.equal(first.created, true);
  assert.equal(first.op.kind, 'scene-event.start');
  assert.equal(first.completionOp.kind, 'scene-event.complete');
  assert.equal(first.event.originTriggerRef, 'trigger:bootstrap:story-start:story-start:test');
  assert.equal(JSON.stringify(first).includes('activate everything'), false);
  assert.equal(triggerRuntime.bootstrapStoryStartEvent({ session: { ...session, turn: 1 }, storyStart, transactionId: 'tx:late', opening: true }), null);
  assert.equal(triggerRuntime.bootstrapStoryStartEvent({ session, storyStart, transactionId: 'tx:ordinary', opening: false }), null);

  const existing = triggerRuntime.bootstrapStoryStartEvent({ session: { ...session, sceneEvents: [first.event] }, storyStart, transactionId: 'tx:retry', opening: true });
  assert.equal(existing.created, false);
  assert.equal(existing.op, null);
  assert.equal(existing.completionOp.kind, 'scene-event.complete');
  assert.deepEqual(existing.event, first.event);
});

test('legacy active Story Start converges deterministically without semantic assessment or progress', () => {
  const session = {
    turn: 1,
    triggerState: { firedTriggerIds: [], storage: {} },
    narrative: { records: [] },
    sceneEvents: [{
      id: 'scene-event:story-start:legacy', templateId: storyStart.id, templateKind: 'story-start',
      name: 'Legacy opening', status: 'active', startedTurn: 0, activeTurnCount: 1,
      completion: { mode: 'semantic' }, sourceRefs: ['source:start']
    }]
  };
  const assessment = triggerRuntime.collectStateTriggerAssessment({
    session, storyStartTemplate: storyStart, triggers: [], acceptedDraft: { blocks: [{ text: 'Ordinary turn.' }] }
  });
  assert.equal(assessment.request, null);
  const compiled = triggerRuntime.compileStateTriggerOps({
    session, storyStartTemplate: storyStart, triggers: [], acceptedDraft: { blocks: [] },
    transactionId: 'tx:legacy-converge', turn: 1
  });
  assert.deepEqual(compiled.ops.map(op => op.kind), ['scene-event.complete']);
  assert.equal(compiled.ops[0].completedTurn, 0);
});

test('Story Start event context is bounded and excludes session, world, prompt, and imported trigger payloads', () => {
  const bootstrap = triggerRuntime.bootstrapStoryStartEvent({ session: { sessionId: 'session:test', turn: 0, sceneEvents: [] }, storyStart, transactionId: 'tx:opening', opening: true });
  const context = triggerRuntime.buildStoryStartEventContext({
    event: bootstrap.event, storyStart: { ...storyStart, world: { huge: true }, prompt: 'secret', triggers: ['inactive'] },
    sourcePurpose: 'Open the story.', openingGuidance: ['Keep it focused.']
  });
  const serialized = JSON.stringify(context);
  assert.equal(context.event.id, bootstrap.event.id);
  assert.equal(Object.hasOwn(context, 'mentionedOnlyRequirements'), false);
  assert.equal(Object.hasOwn(context, 'backgroundGroupRequirements'), false);
  for (const forbidden of ['"session"', '"world"', '"prompt"', '"triggers"', 'narrativeEvents']) assert.equal(serialized.includes(forbidden), false);
  assert.ok(serialized.length < 12000);
});

test('Story Start event context preserves participants while bounding mentioned-only and background-group requirements independently', () => {
  const bootstrap = triggerRuntime.bootstrapStoryStartEvent({ session: { sessionId: 'session:categories', turn: 0, sceneEvents: [] }, storyStart, transactionId: 'tx:categories', opening: true });
  const participants = [
    ...Array.from({ length: 16 }, (_, index) => ({ actorTemplateId: `npc:optional-${index + 1}`, presence: 'optional', entryMode: 'already-present' })),
    { actorTemplateId: 'npc:required-late', presence: 'required', entryMode: 'already-present' }
  ];
  const mentionedOnly = Array.from({ length: 17 }, (_, index) => ({ ref: `mentioned:${index + 1}`, text: `Mentioned ${index + 1}` }));
  const backgroundGroups = Array.from({ length: 17 }, (_, index) => ({ ref: `group:${index + 1}`, label: `Group ${index + 1}` }));
  const context = triggerRuntime.buildStoryStartEventContext({
    event: bootstrap.event,
    storyStart: { ...storyStart, participants, mentionedOnly, backgroundGroups },
    sourcePurpose: 'Keep the opening categories explicit.'
  });

  assert.equal(context.participantRequirements.length, 17);
  assert.equal(context.participantRequirements.at(-1).actorTemplateId, 'npc:required-late');
  assert.equal(context.mentionedOnlyRequirements.length, 16);
  assert.equal(context.backgroundGroupRequirements.length, 16);
  assert.equal(context.mentionedOnlyRequirements[0].ref, 'mentioned:1');
  assert.equal(context.backgroundGroupRequirements[0].ref, 'group:1');
  assert.equal(context.mentionedOnlyRequirements.some(entry => entry.ref === 'group:1'), false);
  assert.equal(context.backgroundGroupRequirements.some(entry => entry.ref === 'mentioned:1'), false);
});

test('Story Start guidance uses the existing bounded Opening budget for long firstQuestContext prose', () => {
  const longGuidance = `FIRST-QUEST-HEAD ${'x'.repeat(1900)} FIRST-QUEST-TAIL`;
  const bootstrap = triggerRuntime.bootstrapStoryStartEvent({ session: { sessionId: 'session:test', turn: 0, sceneEvents: [] }, storyStart, transactionId: 'tx:opening', opening: true });
  const context = triggerRuntime.buildStoryStartEventContext({
    event: bootstrap.event,
    storyStart,
    openingGuidance: [longGuidance]
  });
  assert.ok(context.openingGuidance[0].length > 1200);
  assert.ok(context.openingGuidance[0].length <= 1800);
  assert.match(context.openingGuidance[0], /^FIRST-QUEST-HEAD/u);
  assert.match(context.openingGuidance[0], /FIRST-QUEST-TAIL$/u);
});

test('State triggers gate semantics, emit one Reducer-owned commit, and defer story guidance', () => {
  const session = require('../src/runtime/session-v2.js').createSessionV2({
    sessionId: 'session:trigger', timestamp: '2026-08-18T00:00:00Z',
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' }, player: { id: 'player', name: 'Player' }, actorInstances: [],
    locationState: { currentLocationId: 'location:inn', currentAreaId: 'area:inn::common', visitedAreaIds: [], discoveredLocationIds: [], sessionAreaOverlays: {} },
    scene: { areaId: 'area:inn::common', actorInstanceIds: [], unresolvedEventIds: [] }, quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }, turn: 1
  });
  const trigger = { id: 'trigger:documents', phase: 'state', runtimeStatus: 'active', recurring: false, sourceRefs: ['external-v1#/triggers/documents'],
    conditions: [{ id: 'trigger:documents:condition:0', type: 'party-location', operator: 'equals', value: 'location:inn' }, { id: 'trigger:documents:condition:1', type: 'story', query: 'The player learned the documents are missing.' }],
    effects: [{ type: 'quest-init', questTemplateId: 'quest-template:documents' }, { type: 'write-boolean', key: 'documentsKnown', operator: 'set', value: true }, { type: 'story', instruction: 'Treat the missing documents as concrete.' }] };
  const assessment = triggerRuntime.collectStateTriggerAssessment({ session, triggers: [trigger], acceptedDraft: { blocks: [{ text: 'The clerk explains the documents are missing.' }] } });
  assert.equal(assessment.request.conditions.length, 1);
  const compiled = triggerRuntime.compileStateTriggerOps({ session, triggers: [trigger], acceptedDraft: { blocks: [] }, semanticResponse: { results: [{ conditionId: 'trigger:documents:condition:1', passed: true }] }, questTemplates: { 'quest-template:documents': { title: 'Missing Documents', steps: [{ id: 'step:find', title: 'Find them' }] } }, transactionId: 'tx:trigger', turn: 1 });
  assert.equal(compiled.ops.filter(op => op.kind === 'quest.create').length, 1);
  const committed = require('../src/runtime/state-reducer.js').applyStateOps(session, compiled.ops, { transactionId: 'tx:trigger', timestamp: '2026-08-18T00:00:01Z' });
  assert.equal(committed.ok, true, JSON.stringify(committed.errors));
  assert.equal(committed.session.triggerState.storage.documentsKnown, true);
  assert.deepEqual(committed.session.triggerState.firedTriggerIds, ['trigger:documents']);
  assert.equal(committed.session.triggerState.pendingStoryInstructions.length, 1);
});

test('Quest-init materializes a zero-step Quest with its authored Quest-level objective', () => {
  const session = require('../src/runtime/session-v2.js').createSessionV2({
    sessionId: 'session:trigger-zero-step', timestamp: '2026-08-18T00:00:00Z',
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' }, player: { id: 'player', name: 'Player' }, actorInstances: [],
    locationState: { currentLocationId: 'location:inn', currentAreaId: 'area:inn::common', visitedAreaIds: [], discoveredLocationIds: [], sessionAreaOverlays: {} },
    scene: { areaId: 'area:inn::common', actorInstanceIds: [], unresolvedEventIds: [] }, quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }, turn: 1
  });
  const mainObjective = 'Complete one supervised Initiate case and earn authorization for the Rite of Bonding';
  const trigger = {
    id: 'trigger:zero-step-quest', phase: 'state', runtimeStatus: 'active', recurring: false, sourceRefs: ['larion:trigger:zero-step'],
    conditions: [{ id: 'trigger:zero-step-quest:condition', type: 'party-location', operator: 'equals', value: 'location:inn' }],
    effects: [{ type: 'quest-init', questTemplateId: 'quest-template:Complete Your Initiate Trial' }]
  };
  const compiled = triggerRuntime.compileStateTriggerOps({
    session, triggers: [trigger], acceptedDraft: { blocks: [] },
    questTemplates: { 'quest-template:Complete Your Initiate Trial': { title: 'Complete Your Initiate Trial', mainObjective, steps: [], completionCondition: { type: 'story', query: 'Resolve the assigned case.' }, data: { questSource: 'Shadow Inquisition', questStatement: 'Resolve a supervised case.' } } },
    transactionId: 'tx:trigger-zero-step', turn: 1
  });
  const questCreate = compiled.ops.find(op => op.kind === 'quest.create');
  assert.ok(questCreate);
  assert.equal(questCreate.quest.mainObjective, mainObjective);
  assert.equal(questCreate.quest.data.questSource, 'Shadow Inquisition');
  assert.equal(questCreate.quest.data.questStatement, 'Resolve a supervised case.');
  assert.deepEqual(questCreate.quest.data.completionCondition, { type: 'story', query: 'Resolve the assigned case.' });
  assert.deepEqual(questCreate.quest.steps, []);
  const committed = require('../src/runtime/state-reducer.js').applyStateOps(session, compiled.ops, { transactionId: 'tx:trigger-zero-step', timestamp: '2026-08-18T00:00:01Z' });
  assert.equal(committed.ok, true, JSON.stringify(committed.errors));
  assert.equal(committed.session.quests[0].mainObjective, mainObjective);
  assert.deepEqual(committed.session.quests[0].steps, []);
});

test('State triggers read the supplied same-turn candidate and give each story effect a stable identity', () => {
  const session = require('../src/runtime/session-v2.js').createSessionV2({
    sessionId: 'session:candidate', timestamp: '2026-08-18T00:00:00Z', worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' }, player: { id: 'player', name: 'Player' }, actorInstances: [],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a::one', visitedAreaIds: [], discoveredLocationIds: [], sessionAreaOverlays: {} }, scene: { areaId: 'area:a::one', actorInstanceIds: [], unresolvedEventIds: [] }, quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }, turn: 1
  });
  const candidate = { ...session, locationState: { ...session.locationState, currentLocationId: 'location:b', currentAreaId: 'area:b::one' } };
  const trigger = { id: 'trigger:candidate', phase: 'state', runtimeStatus: 'active', recurring: false, sourceRefs: [], conditions: [{ id: 'area', type: 'party-area', operator: 'equals', value: 'area:b::one' }], effects: [{ type: 'story', instruction: 'First.' }, { type: 'story', instruction: 'Second.' }] };
  const compiled = triggerRuntime.compileStateTriggerOps({ session, structuralSession: candidate, triggers: [trigger], acceptedDraft: { blocks: [] }, transactionId: 'tx:candidate', turn: 2 });
  assert.deepEqual(compiled.ops[0].storyInstructions.map(entry => entry.id), ['trigger-story:trigger:candidate:2:0', 'trigger-story:trigger:candidate:2:1']);
});

test('State Trigger semantic requests use only the accepted draft and fail closed when assessment is unavailable', () => {
  const session = { turn: 1, triggerState: { firedTriggerIds: [], storage: {} }, narrative: { records: [] } };
  const trigger = {
    id: 'trigger:accepted-story', phase: 'state', runtimeStatus: 'active', recurring: false, sourceRefs: [],
    conditions: [{ id: 'story:accepted', type: 'story', query: 'Accepted story evidence.' }],
    effects: [{ type: 'write-boolean', key: 'accepted', operator: 'set', value: true }]
  };
  const assessment = triggerRuntime.collectStateTriggerAssessment({
    session,
    triggers: [trigger],
    acceptedDraft: { blocks: [{ type: 'narration', text: 'Accepted story evidence.' }] }
  });
  assert.equal(assessment.request.currentStory, 'Accepted story evidence.');
  assert.doesNotMatch(assessment.request.currentStory, /raw provider draft/i);
  const unavailable = triggerRuntime.compileStateTriggerOps({
    session, triggers: [trigger], acceptedDraft: { blocks: [{ text: 'Accepted story evidence.' }] }, semanticResponse: null,
    transactionId: 'tx:accepted-story', turn: 1
  });
  assert.deepEqual(unavailable.ops, []);
  assert.equal(unavailable.diagnostics.some(entry => entry.code === 'trigger-semantic-unavailable'), true);
});
