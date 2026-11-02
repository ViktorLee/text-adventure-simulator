const test = require('node:test');
const assert = require('node:assert/strict');

const sessionV2 = require('../src/runtime/session-v2.js');
const sessionRuntime = require('../src/session-runtime.js');
const stateReducer = require('../src/runtime/state-reducer.js');
const triggerRuntime = require('../src/runtime/trigger-runtime.js');
const contextBuilder = require('../src/runtime/context-builder.js');

function createSession(overrides = {}) {
  return sessionV2.createSessionV2({
    sessionId: 'session:event-progression',
    timestamp: '2026-08-20T00:00:00Z',
    worldRef: {
      id: 'world:event-progression', title: 'Event Progression', version: '1', hash: 'hash:event-progression',
      sourceLanguage: 'en', narrativeLanguage: 'en'
    },
    settings: {
      uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard'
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
    turn: 1,
    ...overrides
  });
}

const ambushTemplate = {
  id: 'narrative-event:ambush', title: 'Market Ambush', runtimeStatus: 'active',
  beats: ['The ambushers are confronted and the attack reaches a durable outcome.'],
  targetTurns: 1, onCompleteEffects: [], sourceRefs: ['external-v1#/narrativeEvents/Ambush']
};

function startTrigger() {
  return {
    id: 'trigger:start-ambush', phase: 'state', runtimeStatus: 'active', recurring: true,
    conditions: [], sourceRefs: ['external-v1#/triggers/StartAmbush'],
    effects: [{
      type: 'narrative-event-start', narrativeEventTemplateId: ambushTemplate.id,
      sourceRefs: ['external-v1#/triggers/StartAmbush/effects/0']
    }]
  };
}

test('generic Event start is explicit, identity-stable, duplicate-safe, and never auto-completes on its first turn', () => {
  const session = createSession();
  const input = {
    session, structuralSession: session, triggers: [startTrigger()], acceptedDraft: { blocks: [] },
    narrativeEventTemplates: { [ambushTemplate.id]: ambushTemplate }, transactionId: 'tx:event-start', turn: 1
  };
  const first = triggerRuntime.compileStateTriggerOps(input);
  const replayPlan = triggerRuntime.compileStateTriggerOps(input);
  assert.deepEqual(replayPlan, first);
  assert.deepEqual(first.ops.map(op => op.kind), ['scene-event.start', 'trigger.commit']);
  assert.equal(first.ops.some(op => op.kind === 'scene-event.progress' || op.kind === 'scene-event.complete'), false);
  assert.equal(first.ops[0].event.templateKind, 'narrative-event');
  assert.equal(first.ops[0].event.templateRef, ambushTemplate.id);
  assert.equal(first.ops[0].event.activeTurnCount, 0);

  const committed = stateReducer.applyStateOps(session, first.ops, {
    transactionId: 'tx:event-start', timestamp: '2026-08-20T00:00:01Z'
  });
  assert.equal(committed.ok, true, JSON.stringify(committed.errors));
  assert.equal(committed.session.sceneEvents[0].status, 'active');

  const duplicate = triggerRuntime.compileStateTriggerOps({ ...input, session: committed.session, structuralSession: committed.session, transactionId: 'tx:event-start-again' });
  assert.equal(duplicate.ops.some(op => op.kind === 'scene-event.start'), false);
  assert.equal(committed.session.sceneEvents.length, 1);
});

test('an active Event survives scene changes, advances once per ordinary turn, and targetTurns has no completion authority', () => {
  const session = createSession();
  const startedPlan = triggerRuntime.compileStateTriggerOps({
    session, triggers: [startTrigger()], acceptedDraft: { blocks: [] },
    narrativeEventTemplates: { [ambushTemplate.id]: ambushTemplate }, transactionId: 'tx:start-cross-turn', turn: 1
  });
  const started = stateReducer.applyStateOps(session, startedPlan.ops, {
    transactionId: 'tx:start-cross-turn', timestamp: '2026-08-20T00:00:01Z'
  });
  assert.equal(started.ok, true, JSON.stringify(started.errors));

  const moved = sessionV2.normalizeSessionV2({
    ...started.session, turn: 2,
    locationState: {
      ...started.session.locationState, currentLocationId: 'location:docks', currentAreaId: 'area:docks::pier'
    },
    scene: { ...started.session.scene, areaId: 'area:docks::pier', unresolvedEventIds: [] }
  });
  const assessment = triggerRuntime.collectStateTriggerAssessment({
    session: moved, structuralSession: moved, triggers: [], acceptedDraft: { blocks: [{ text: 'The chase continues.' }] },
    narrativeEventTemplates: { [ambushTemplate.id]: ambushTemplate }
  });
  assert.equal(assessment.request.conditions[0].conditionId, `event-completion:${moved.sceneEvents[0].id}`);

  const unavailable = triggerRuntime.compileStateTriggerOps({
    session: moved, structuralSession: moved, triggers: [], acceptedDraft: { blocks: [{ text: 'The chase continues.' }] },
    narrativeEventTemplates: { [ambushTemplate.id]: ambushTemplate }, semanticResponse: null,
    transactionId: 'tx:event-progress', turn: 2
  });
  assert.deepEqual(unavailable.ops.map(op => op.kind), ['scene-event.progress']);
  assert.equal(unavailable.diagnostics.some(entry => entry.code === 'trigger-semantic-unavailable'), true);

  const progressed = stateReducer.applyStateOps(moved, unavailable.ops, {
    transactionId: 'tx:event-progress', timestamp: '2026-08-20T00:00:02Z'
  });
  assert.equal(progressed.ok, true, JSON.stringify(progressed.errors));
  assert.equal(progressed.session.sceneEvents[0].activeTurnCount, 1);
  assert.equal(progressed.session.sceneEvents[0].status, 'active');
  assert.equal(progressed.session.scene.unresolvedEventIds.length, 0);

  const narrativeContext = contextBuilder.buildNarrativeContext({
    session: progressed.session,
    action: 'Follow the ambushers to the docks.',
    worldContext: { narrativeEventTemplates: { [ambushTemplate.id]: ambushTemplate } }
  });
  assert.deepEqual(narrativeContext.progression.events, [{
    instanceId: progressed.session.sceneEvents[0].id,
    templateKind: 'narrative-event',
    templateRef: ambushTemplate.id,
    title: 'Market Ambush',
    beats: ambushTemplate.beats,
    targetTurns: 1,
    activeTurnCount: 1,
    sourceRefs: ['external-v1#/triggers/StartAmbush/effects/0', 'external-v1#/triggers/StartAmbush', 'external-v1#/narrativeEvents/Ambush']
  }]);
});

test('exact semantic completion and safe onComplete effects commit atomically, chain Events, and round-trip with stable retry', () => {
  const activeEvent = {
    contractVersion: 1, id: 'scene-event:ambush-live', templateKind: 'narrative-event',
    templateRef: ambushTemplate.id, originTriggerRef: 'trigger:start-ambush', status: 'active',
    locationId: 'location:market', areaId: 'area:market::square', startedTurn: 1,
    activeTurnCount: 3, sourceRefs: ['external-v1#/narrativeEvents/Ambush']
  };
  const session = createSession({
    turn: 4, sceneEvents: [activeEvent],
    scene: { areaId: 'area:market::square', actorInstanceIds: [], unresolvedEventIds: [activeEvent.id] }
  });
  const aftermathTemplate = {
    id: 'narrative-event:aftermath', title: 'Aftermath', runtimeStatus: 'active',
    beats: ['The market reckons with the attack.'], onCompleteEffects: [],
    sourceRefs: ['external-v1#/narrativeEvents/Aftermath']
  };
  const resolvingTemplate = {
    ...ambushTemplate,
    onCompleteEffects: [
      { type: 'write-boolean', key: 'ambushResolved', operator: 'set', value: true, sourceRefs: ['effect:write'] },
      { type: 'quest-init', questTemplateId: 'quest-template:aftermath', sourceRefs: ['effect:quest'] },
      { type: 'narrative-event-start', narrativeEventTemplateId: aftermathTemplate.id, sourceRefs: ['effect:event'] }
    ]
  };
  const templates = { [ambushTemplate.id]: resolvingTemplate, [aftermathTemplate.id]: aftermathTemplate };
  const assessment = triggerRuntime.collectStateTriggerAssessment({
    session, triggers: [], acceptedDraft: { blocks: [{ text: 'The last ambusher surrenders and the attack ends.' }] },
    narrativeEventTemplates: templates
  });
  const conditionId = assessment.request.conditions[0].conditionId;
  const plan = triggerRuntime.compileStateTriggerOps({
    session, triggers: [], acceptedDraft: { blocks: [{ text: 'The last ambusher surrenders and the attack ends.' }] },
    narrativeEventTemplates: templates,
    questTemplates: { 'quest-template:aftermath': { title: 'Secure the Market', steps: [{ id: 'step:report', title: 'Report to the watch' }] } },
    semanticResponse: { results: [{ conditionId, satisfied: true }] }, transactionId: 'tx:event-complete', turn: 4
  });
  assert.deepEqual(plan.ops.map(op => op.kind), [
    'scene-event.progress', 'scene-event.complete', 'quest.create', 'scene-event.start', 'trigger.commit'
  ]);

  const committed = stateReducer.applyStateOps(session, plan.ops, {
    transactionId: 'tx:event-complete', timestamp: '2026-08-20T00:00:04Z'
  });
  assert.equal(committed.ok, true, JSON.stringify(committed.errors));
  assert.equal(committed.session.sceneEvents.find(event => event.id === activeEvent.id).status, 'completed');
  assert.equal(committed.session.sceneEvents.find(event => event.templateRef === aftermathTemplate.id).status, 'active');
  assert.equal(committed.session.triggerState.storage.ambushResolved, true);
  assert.equal(committed.session.quests[0].templateId, 'quest-template:aftermath');

  const payload = sessionRuntime.buildSavePayload(committed.session);
  const reloaded = sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(payload.state)));
  assert.deepEqual(reloaded.sceneEvents, committed.session.sceneEvents);
  assert.equal(sessionV2.validateSessionV2(reloaded).ok, true);

  const retry = stateReducer.applyStateOps(reloaded, plan.ops, {
    transactionId: 'tx:event-complete', timestamp: '2026-08-20T00:00:05Z'
  });
  assert.equal(retry.ok, true, JSON.stringify(retry.errors));
  assert.equal(retry.duplicateTransaction, true);
  assert.deepEqual(retry.session, reloaded);
});

function retryableEvent(id = 'scene-event:retry', templateRef = ambushTemplate.id) {
  return {
    contractVersion: 1, id, templateKind: 'narrative-event', templateRef,
    originTriggerRef: 'trigger:start', status: 'active',
    locationId: 'location:market', areaId: 'area:market::square',
    startedTurn: 1, activeTurnCount: 0, sourceRefs: ['source:event-retry']
  };
}

function compileCompletedEvents(session, templates, transactionId) {
  return triggerRuntime.compileStateTriggerOps({
    session, triggers: [], acceptedDraft: { blocks: [] }, narrativeEventTemplates: templates,
    semanticResponse: { results: session.sceneEvents.filter(event => event.status === 'active')
      .map(event => ({ conditionId: `event-completion:${event.id}`, satisfied: true })) },
    transactionId, turn: session.turn + 1
  });
}

function commitEventPlan(session, plan, transactionId) {
  const result = stateReducer.applyStateOps(session, plan.ops, {
    transactionId, timestamp: '2026-11-02T00:00:00Z'
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  return result.session;
}

test('Event with an offered Quest keeps all completion effects for the turn after explicit acceptance', () => {
  const questLifecycle = require('../src/runtime/quest-lifecycle.js');
  const event = retryableEvent();
  const session = createSession({
    sceneEvents: [event],
    quests: [{
      id: 'quest:report', templateId: 'qt:report', title: 'Report back',
      mainObjective: 'Report to the watch.', status: 'offered', steps: [], rewardApplied: false
    }]
  });
  const templates = { [ambushTemplate.id]: {
    ...ambushTemplate, onCompleteEffects: [
      { type: 'write-boolean', key: 'reportDone', operator: 'set', value: true, sourceRefs: ['effect:write'] },
      { type: 'quest-progress', questTemplateId: 'qt:report', sourceRefs: ['effect:quest'] }
    ]
  } };
  const first = compileCompletedEvents(session, templates, 'tx:blocked-event');
  assert.deepEqual(first.ops.map(op => op.kind), ['scene-event.progress']);
  const after = commitEventPlan(session, first, 'tx:blocked-event');
  assert.equal(after.sceneEvents[0].status, 'active');
  assert.equal(after.quests[0].status, 'offered');
  assert.equal(after.triggerState.storage.reportDone, undefined);
  const nextAssessment = triggerRuntime.collectStateTriggerAssessment({
    session: after, triggers: [], acceptedDraft: { blocks: [] }, narrativeEventTemplates: templates
  });
  assert.ok(nextAssessment.request.conditions.some(condition => condition.conditionId === `event-completion:${event.id}`));
  const acceptance = questLifecycle.planQuestCommand(after, {
    kind: 'accept', questId: 'quest:report', commandId: 'command:accept-report', transactionId: 'tx:accept-report'
  });
  const accepted = commitEventPlan(after, acceptance, 'tx:accept-report');
  const completed = commitEventPlan(accepted, compileCompletedEvents(accepted, templates, 'tx:retry-event'), 'tx:retry-event');
  assert.equal(completed.sceneEvents[0].status, 'completed');
  assert.equal(completed.quests[0].status, 'completed');
  assert.equal(completed.triggerState.storage.reportDone, true);
  assert.equal(compileCompletedEvents(completed, templates, 'tx:after-event').ops.length, 0);
});

test('invalid Event storage neither completes nor leaks tentative values into another Event and retries once fixed', () => {
  const first = retryableEvent();
  const second = retryableEvent('scene-event:other', 'narrative-event:other');
  const session = createSession({ sceneEvents: [first, second] });
  const templates = {
    [ambushTemplate.id]: { ...ambushTemplate, onCompleteEffects: [
      { type: 'write-number', key: 'count', operator: 'set', value: 100, sourceRefs: ['effect:pending'] },
      { type: 'write-number', key: 'invalid', operator: 'divide', value: 0, sourceRefs: ['effect:invalid'] }
    ] },
    'narrative-event:other': { ...ambushTemplate, id: 'narrative-event:other', onCompleteEffects: [
      { type: 'write-number', key: 'count', operator: 'add', value: 1, sourceRefs: ['effect:other'] }
    ] }
  };
  const plan = compileCompletedEvents(session, templates, 'tx:invalid-event');
  assert.ok(plan.diagnostics.some(row => row.code === 'trigger-storage-invalid-write'));
  const after = commitEventPlan(session, plan, 'tx:invalid-event');
  assert.equal(after.sceneEvents[0].status, 'active');
  assert.equal(after.sceneEvents[1].status, 'completed');
  assert.equal(after.triggerState.storage.count, 1);
  templates[ambushTemplate.id].onCompleteEffects[1] = {
    type: 'write-number', key: 'invalid', operator: 'set', value: 2, sourceRefs: ['effect:fixed']
  };
  const retried = commitEventPlan(after, compileCompletedEvents(after, templates, 'tx:fixed-event'), 'tx:fixed-event');
  assert.equal(retried.sceneEvents[0].status, 'completed');
  assert.equal(retried.triggerState.storage.count, 100);
  assert.equal(retried.triggerState.storage.invalid, 2);
});
