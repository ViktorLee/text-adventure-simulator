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
  assert.equal(first.event.originTriggerRef, 'trigger:bootstrap:story-start:story-start:test');
  assert.equal(JSON.stringify(first).includes('activate everything'), false);
  assert.equal(triggerRuntime.bootstrapStoryStartEvent({ session: { ...session, turn: 1 }, storyStart, transactionId: 'tx:late', opening: true }), null);
  assert.equal(triggerRuntime.bootstrapStoryStartEvent({ session, storyStart, transactionId: 'tx:ordinary', opening: false }), null);

  const existing = triggerRuntime.bootstrapStoryStartEvent({ session: { ...session, sceneEvents: [first.event] }, storyStart, transactionId: 'tx:retry', opening: true });
  assert.equal(existing.created, false);
  assert.equal(existing.op, null);
  assert.deepEqual(existing.event, first.event);
});

test('Story Start event context is bounded and excludes session, world, prompt, and imported trigger payloads', () => {
  const bootstrap = triggerRuntime.bootstrapStoryStartEvent({ session: { sessionId: 'session:test', turn: 0, sceneEvents: [] }, storyStart, transactionId: 'tx:opening', opening: true });
  const context = triggerRuntime.buildStoryStartEventContext({
    event: bootstrap.event, storyStart: { ...storyStart, world: { huge: true }, prompt: 'secret', triggers: ['inactive'] },
    sourcePurpose: 'Open the story.', openingGuidance: ['Keep it focused.']
  });
  const serialized = JSON.stringify(context);
  assert.equal(context.event.id, bootstrap.event.id);
  for (const forbidden of ['"session"', '"world"', '"prompt"', '"triggers"', 'narrativeEvents']) assert.equal(serialized.includes(forbidden), false);
  assert.ok(serialized.length < 12000);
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
