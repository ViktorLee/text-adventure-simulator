const test = require('node:test');
const assert = require('node:assert/strict');

const sessionV2 = require('../src/runtime/session-v2.js');
const stateReducer = require('../src/runtime/state-reducer.js');
const questLifecycle = require('../src/runtime/quest-lifecycle.js');
const triggerRuntime = require('../src/runtime/trigger-runtime.js');
const contextBuilder = require('../src/runtime/context-builder.js');

const timestamp = '2026-08-20T10:00:00Z';

function quest(overrides = {}) {
  return {
    id: 'quest:signal-fire',
    templateId: 'quest-template:signal-fire',
    title: 'Light the signal fire',
    status: 'active',
    currentStepId: 'step:kindling',
    steps: [
      { id: 'step:scout', title: 'Scout the ridge', status: 'completed' },
      { id: 'step:kindling', title: 'Gather dry kindling', status: 'active' },
      { id: 'step:light', title: 'Light the fire', status: 'locked' }
    ],
    rewardApplied: false,
    source: 'trigger',
    data: { sourceRefs: ['quest-source:signal-fire'] },
    ...overrides
  };
}

function createSession(quests = [quest()]) {
  return sessionV2.createSessionV2({
    sessionId: 'session:world-progression-quest',
    timestamp,
    worldRef: {
      id: 'world:progression', title: 'Progression Test', version: '1', hash: 'hash',
      sourceLanguage: 'en', narrativeLanguage: 'en'
    },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player', name: 'Traveler', inventory: [],
      resources: [{ id: 'renown', name: 'Renown', current: 0, min: 0, max: 20 }]
    },
    actorInstances: [],
    locationState: {
      currentLocationId: 'location:ridge', currentAreaId: 'area:beacon',
      visitedAreaIds: ['area:beacon'], discoveredLocationIds: ['location:ridge'], sessionAreaOverlays: {}
    },
    scene: { areaId: 'area:beacon', actorInstanceIds: [], unresolvedEventIds: [] },
    quests,
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] }
  });
}

test('exact terminal progression completes every unresolved step in one reducer transaction and retries idempotently', () => {
  const session = createSession();
  const planned = questLifecycle.planQuestTerminalProgression(session, {
    transactionId: 'tx:quest-terminal:1',
    questTemplateId: 'quest-template:signal-fire',
    evidenceRefs: ['effect:signal-fire-complete']
  });

  assert.equal(planned.ok, true);
  assert.equal(planned.code, 'planned');
  assert.equal(planned.ops.length, 1);
  assert.deepEqual(planned.ops[0].completedStepIds, ['step:kindling', 'step:light']);
  assert.equal(session.quests[0].status, 'active');

  const completed = stateReducer.applyStateOps(session, planned.ops, {
    transactionId: 'tx:quest-terminal:1', timestamp
  });
  assert.equal(completed.ok, true, JSON.stringify(completed.errors));
  assert.equal(completed.session.quests[0].status, 'completed');
  assert.equal(completed.session.quests[0].rewardApplied, true);
  assert.deepEqual(completed.session.quests[0].steps.map(step => step.status), ['completed', 'completed', 'completed']);
  assert.equal(completed.session.transactions.auditRecords.at(-1).ops.length, 1);

  const retry = stateReducer.applyStateOps(completed.session, planned.ops, {
    transactionId: 'tx:quest-terminal:1', timestamp
  });
  assert.equal(retry.ok, true, JSON.stringify(retry.errors));
  assert.equal(retry.session.revision, completed.session.revision);
  assert.deepEqual(retry.session.quests, completed.session.quests);
});

test('Larion zero-step Quest completes through exact formal progression, rewards once, and unlocks downstream authored progression', () => {
  const mainObjective = 'Complete one supervised Initiate case and earn authorization for the Rite of Bonding';
  const questId = 'quest:larion:initiate-trial';
  const questTemplateId = 'quest-template:Complete Your Initiate Trial';
  const session = createSession([quest({
    id: questId, templateId: questTemplateId, title: 'Complete Your Initiate Trial', status: 'active',
    mainObjective, currentStepId: undefined, steps: []
  })]);
  const planned = questLifecycle.planQuestTerminalProgression(session, {
    transactionId: 'tx:larion:initiate-trial:complete', questId, questTemplateId,
    evidenceRefs: ['larion:shadow-inquisition:formal-completion'],
    rewardOps: [{
      opId: 'op:larion:initiate-trial:renown', kind: 'resource.adjust', source: 'rule',
      reason: 'Apply the authored Initiate authorization reward.', evidenceRefs: ['larion:shadow-inquisition:formal-completion'],
      actorId: 'player', resourceId: 'renown', delta: 3
    }]
  });
  assert.equal(planned.ok, true, JSON.stringify(planned.diagnostics));
  assert.equal(planned.ops[0].questId, questId);
  assert.equal(Object.hasOwn(planned.ops[0], 'completedStepIds'), false);

  const completed = stateReducer.applyStateOps(session, planned.ops, {
    transactionId: 'tx:larion:initiate-trial:complete', timestamp
  });
  assert.equal(completed.ok, true, JSON.stringify(completed.errors));
  assert.equal(completed.session.quests[0].status, 'completed');
  assert.equal(completed.session.quests[0].rewardApplied, true);
  assert.equal(completed.session.player.resources[0].current, 3);
  assert.deepEqual(completed.session.quests[0].steps, []);

  const downstream = triggerRuntime.compileStateTriggerOps({
    session: completed.session, structuralSession: completed.session, transactionId: 'tx:larion:downstream', turn: 2,
    triggers: [{
      id: 'trigger:larion:initiate-complete', phase: 'state', runtimeStatus: 'active', recurring: false, sourceRefs: ['larion:downstream'],
      conditions: [{ id: 'condition:larion:initiate-complete', type: 'quests-completed', questTemplateId, operator: 'contains', value: questTemplateId }],
      effects: [{ type: 'write-boolean', key: 'initiateAuthorized', operator: 'set', value: true }]
    }]
  });
  assert.equal(triggerRuntime.evaluateMechanicalCondition({ type: 'quests-completed', questTemplateId, operator: 'contains', value: questTemplateId }, completed.session).status, 'pass');
  const downstreamCommitted = stateReducer.applyStateOps(completed.session, downstream.ops, { transactionId: 'tx:larion:downstream', timestamp });
  assert.equal(downstreamCommitted.ok, true, JSON.stringify(downstreamCommitted.errors));
  assert.equal(downstreamCommitted.session.triggerState.storage.initiateAuthorized, true);

  const retry = stateReducer.applyStateOps(completed.session, planned.ops, {
    transactionId: 'tx:larion:initiate-trial:complete', timestamp
  });
  assert.equal(retry.ok, true, JSON.stringify(retry.errors));
  assert.equal(retry.session.revision, completed.session.revision);
  assert.equal(retry.session.player.resources[0].current, 3);
  assert.deepEqual(retry.session.quests[0], completed.session.quests[0]);
});

test('terminal progression requires one exact active instance and never auto-accepts an offered quest', () => {
  const offered = createSession([quest({
    status: 'offered', currentStepId: undefined,
    steps: quest().steps.map(step => ({ ...step, status: 'locked' }))
  })]);
  const offeredPlan = questLifecycle.planQuestTerminalProgression(offered, {
    transactionId: 'tx:offered', questTemplateId: 'quest-template:signal-fire', evidenceRefs: ['effect:progress']
  });
  assert.equal(offeredPlan.ok, true);
  assert.equal(offeredPlan.code, 'quest-offered-not-accepted');
  assert.deepEqual(offeredPlan.ops, []);
  assert.equal(offered.quests[0].status, 'offered');

  const ambiguous = createSession([
    quest(),
    quest({ id: 'quest:signal-fire:second', currentStepId: 'step:kindling' })
  ]);
  const ambiguousPlan = questLifecycle.planQuestTerminalProgression(ambiguous, {
    transactionId: 'tx:ambiguous', questTemplateId: 'quest-template:signal-fire', evidenceRefs: ['effect:progress']
  });
  assert.equal(ambiguousPlan.ok, true);
  assert.equal(ambiguousPlan.code, 'ambiguous-quest-instance');
  assert.deepEqual(ambiguousPlan.ops, []);

  const exactPlan = questLifecycle.planQuestTerminalProgression(ambiguous, {
    transactionId: 'tx:exact-instance', questId: 'quest:signal-fire:second',
    questTemplateId: 'quest-template:signal-fire', evidenceRefs: ['effect:progress']
  });
  assert.equal(exactPlan.ok, true);
  assert.equal(exactPlan.ops[0].questId, 'quest:signal-fire:second');
});

test('structured reward ops settle once while unsupported authored rewards stay diagnostic-only', () => {
  const session = createSession();
  const evidenceRef = 'reward-source:signal-fire';
  const planned = questLifecycle.planQuestTerminalProgression(session, {
    transactionId: 'tx:quest-reward',
    questTemplateId: 'quest-template:signal-fire',
    evidenceRefs: [evidenceRef],
    rewardOps: [{
      opId: 'op:reward:renown', kind: 'resource.adjust', source: 'rule',
      reason: 'Apply the exact structured renown reward.', evidenceRefs: [evidenceRef],
      actorId: 'player', resourceId: 'renown', delta: 3
    }]
  });
  const completed = stateReducer.applyStateOps(session, planned.ops, {
    transactionId: 'tx:quest-reward', timestamp
  });
  assert.equal(completed.ok, true, JSON.stringify(completed.errors));
  assert.equal(completed.session.player.resources[0].current, 3);

  const retry = stateReducer.applyStateOps(completed.session, planned.ops, {
    transactionId: 'tx:quest-reward', timestamp
  });
  assert.equal(retry.ok, true);
  assert.equal(retry.session.player.resources[0].current, 3);

  const triggerPlan = triggerRuntime.compileStateTriggerOps({
    session,
    structuralSession: session,
    transactionId: 'tx:trigger-quest-progress',
    turn: 1,
    triggers: [{
      id: 'trigger:finish-signal-fire', runtimeStatus: 'active', phase: 'state', recurring: false,
      conditions: [{ id: 'condition:turn', type: 'game-tick', operator: 'equals', value: 0 }],
      effects: [{ type: 'quest-progress', questTemplateId: 'quest-template:signal-fire', sourceRefs: ['effect:quest-progress'] }],
      sourceRefs: ['trigger-source:finish-signal-fire']
    }],
    questTemplates: {
      'quest-template:signal-fire': {
        id: 'quest-template:signal-fire', title: 'Light the signal fire',
        rewards: [{ type: 'player-resource', resourceId: 'renown', amount: 3 }]
      }
    }
  });
  assert.ok(triggerPlan.ops.some(op => op.kind === 'quest.update'));
  assert.ok(triggerPlan.ops.some(op => op.kind === 'trigger.commit'));
  assert.ok(triggerPlan.diagnostics.some(item => item.code === 'quest-reward-unsupported'));
  assert.ok(triggerPlan.ops.every(op => op.kind !== 'resource.adjust'));
});

test('Narrative Context exposes a bounded list of active Quest guidance only', () => {
  const quests = Array.from({ length: 8 }, (_, index) => quest({
    id: `quest:active:${index}`,
    templateId: `quest-template:active:${index}`,
    title: `Quest ${index}`
  }));
  quests.push(quest({ id: 'quest:offered', templateId: 'quest-template:offered', status: 'offered', currentStepId: undefined }));
  const session = createSession(quests);
  const questTemplates = Object.fromEntries(quests.map(item => [item.templateId, {
    title: item.title,
    mainObjective: 'M'.repeat(500),
    completionCondition: { type: 'story', query: 'C'.repeat(700) },
    data: { sourceRefs: [`template-source:${item.templateId}`] }
  }]));

  const progression = contextBuilder.progressionContext(session, { questTemplates });
  assert.equal(progression.quests.length, 6);
  assert.ok(progression.quests.every(item => item.id.startsWith('quest:active:')));
  assert.ok(progression.quests.every(item => item.mainObjective.length === 420));
  assert.ok(progression.quests.every(item => item.completionGuidance.length === 600));
  assert.ok(progression.quests.every(item => item.remainingStepCount === 2));
  assert.deepEqual(progression.events, []);
});
