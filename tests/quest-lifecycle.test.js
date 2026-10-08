const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sessionV2 = require('../src/runtime/session-v2.js');
const lifecycle = require('../src/runtime/quest-lifecycle.js');
const selectors = require('../src/runtime/ui-selectors.js');

const timestamp = index => `2026-07-22T10:0${index}:00Z`;

function createSession() {
  return sessionV2.createSessionV2({
    sessionId: 'session:quest', timestamp: '2026-07-22T10:00:00Z',
    worldRef: { id: 'world:larion', title: 'Larion', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Rael', resources: [{ id: 'xp', name: 'XP', current: 0, min: 0, max: 100 }], inventory: [] },
    actorInstances: [{
      instanceId: 'actor:bark', templateId: 'npc:Bark', name: 'Bark', presence: 'present', locationId: 'location:hillhome', areaId: 'area:hearthhome',
      hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: { 'player:trust': 0 }, knowledge: []
    }],
    locationState: { currentLocationId: 'location:hillhome', currentAreaId: 'area:hearthhome', visitedAreaIds: ['area:hearthhome'], discoveredLocationIds: ['location:hillhome'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:hearthhome', actorInstanceIds: ['actor:bark'], unresolvedEventIds: [] },
    quests: [{
      id: 'quest:missing-pig', templateId: 'quest-template:missing-pig', title: '失踪的松露猪', status: 'offered',
      steps: [
        { id: 'step:harness', title: '取回带铃铛的牵引带', status: 'locked' },
        { id: 'step:report', title: '向巴克汇报结果', status: 'locked' }
      ], rewardApplied: false, source: 'story-start', data: { originRefs: ['story-start:hogs'] }
    }],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

function command(kind, index, fields = {}) {
  return {
    kind, questId: 'quest:missing-pig', commandId: `quest-command:${kind}:${index}`,
    transactionId: `tx:quest:${kind}:${index}`, timestamp: timestamp(index), ...fields
  };
}

test('offered quest remains unaccepted until an explicit command activates exactly one objective', () => {
  const session = createSession();
  assert.equal(session.quests[0].status, 'offered');
  assert.equal(session.quests[0].currentStepId, undefined);
  assert.equal(selectors.activeQuest(session), null);

  const accepted = lifecycle.executeQuestCommand(session, command('accept', 1));
  assert.equal(accepted.ok, true, JSON.stringify(accepted.errors));
  assert.equal(accepted.session.quests[0].status, 'active');
  assert.equal(accepted.session.quests[0].tracked, true);
  assert.equal(accepted.session.quests[0].currentStepId, 'step:harness');
  assert.deepEqual(accepted.session.quests[0].steps.map(step => step.status), ['active', 'locked']);
  assert.equal(accepted.projection.currentObjective, '取回带铃铛的牵引带');
  assert.equal(accepted.projection.details.currentObjective, accepted.projection.currentObjective);
  assert.deepEqual(accepted.projection.details.steps.map(step => step.id), ['step:harness']);
  assert.equal(selectors.currentQuestStep(selectors.activeQuest(accepted.session)), accepted.projection.currentObjective);
  assert.equal(accepted.settlements[0].kind, 'quest-accepted');
  assert.deepEqual(session, createSession());
});

test('active quest tracking can clear, restore, and abandon without completing an objective', () => {
  const accepted = lifecycle.executeQuestCommand(createSession(), command('accept', 1));
  const untracked = lifecycle.executeQuestCommand(accepted.session, command('untrack', 2));
  assert.equal(untracked.ok, true, JSON.stringify(untracked.errors));
  assert.equal(untracked.session.quests[0].status, 'active');
  assert.equal(untracked.session.quests[0].tracked, false);
  assert.equal(untracked.session.quests[0].steps[0].status, 'active');
  assert.equal(selectors.activeQuest(untracked.session), null);

  const tracked = lifecycle.executeQuestCommand(untracked.session, command('track', 3));
  assert.equal(tracked.ok, true, JSON.stringify(tracked.errors));
  assert.equal(tracked.session.quests[0].status, 'active');
  assert.equal(tracked.session.quests[0].tracked, true);
  assert.equal(selectors.activeQuest(tracked.session).id, 'quest:missing-pig');

  const abandoned = lifecycle.executeQuestCommand(tracked.session, command('abandon', 4));
  assert.equal(abandoned.ok, true, JSON.stringify(abandoned.errors));
  assert.equal(abandoned.session.quests[0].status, 'abandoned');
  assert.equal(abandoned.session.quests[0].tracked, false);
  assert.equal(abandoned.session.quests[0].steps[0].status, 'active');
  assert.deepEqual(abandoned.settlements.map(item => item.kind), ['quest-abandoned']);
});

test('declining an offer is atomic and never adds a hidden relationship penalty', () => {
  const session = createSession();
  const beforeRelationships = structuredClone(session.actorInstances[0].relationships);
  const declined = lifecycle.executeQuestCommand(session, command('decline', 1));
  assert.equal(declined.ok, true);
  assert.equal(declined.session.quests[0].status, 'declined');
  assert.deepEqual(declined.session.actorInstances[0].relationships, beforeRelationships);
  assert.ok(declined.appliedOps.every(op => op.kind !== 'relationship.adjust'));
  assert.equal(declined.settlements[0].kind, 'quest-declined');
});

test('objective progress has no completion settlement and final completion applies reward once', () => {
  const accepted = lifecycle.executeQuestCommand(createSession(), command('accept', 1));
  const progressed = lifecycle.executeQuestCommand(accepted.session, command('progress', 2));
  assert.equal(progressed.ok, true);
  assert.deepEqual(progressed.session.quests[0].steps.map(step => step.status), ['completed', 'active']);
  assert.equal(progressed.settlements[0].kind, 'quest-updated');
  assert.equal(progressed.settlements.some(item => item.kind === 'quest-completed'), false);

  const completion = command('complete', 3);
  const evidenceRef = `command:${completion.commandId}`;
  completion.rewardOps = [{
    opId: 'reward:missing-pig:xp', kind: 'resource.adjust', source: 'rule', reason: 'Apply the fixed quest XP reward.',
    evidenceRefs: [evidenceRef], actorId: 'player', resourceId: 'xp', delta: 10
  }];
  const completed = lifecycle.executeQuestCommand(progressed.session, completion);
  assert.equal(completed.ok, true, JSON.stringify(completed.errors));
  assert.equal(completed.session.quests[0].status, 'completed');
  assert.equal(completed.session.quests[0].rewardApplied, true);
  assert.equal(completed.session.player.resources[0].current, 10);
  assert.deepEqual(completed.settlements.map(item => item.kind), ['quest-completed']);

  const retry = lifecycle.executeQuestCommand(completed.session, completion);
  assert.equal(retry.ok, true);
  assert.equal(retry.code, 'duplicate-command');
  assert.equal(retry.session.player.resources[0].current, 10);
  assert.deepEqual(retry.settlements, []);
  const secondCompletion = lifecycle.executeQuestCommand(completed.session, command('complete', 4, { rewardOps: completion.rewardOps }));
  assert.equal(secondCompletion.ok, false);
  assert.equal(secondCompletion.code, 'quest-not-active');
  assert.equal(secondCompletion.session.player.resources[0].current, 10);
  const collidedTransaction = lifecycle.executeQuestCommand(completed.session, { ...completion, commandId: 'quest-command:complete:other' });
  assert.equal(collidedTransaction.ok, false);
  assert.equal(collidedTransaction.code, 'transaction-id-conflict');
  const collidedReward = lifecycle.executeQuestCommand(completed.session, { ...completion, rewardOps: [{ ...completion.rewardOps[0], delta: 20 }] });
  assert.equal(collidedReward.ok, false);
  assert.equal(collidedReward.code, 'transaction-id-conflict');
});

test('failed quests mark the current objective failed and reject reward-bearing relationship changes', () => {
  const accepted = lifecycle.executeQuestCommand(createSession(), command('accept', 1));
  const failed = lifecycle.executeQuestCommand(accepted.session, command('fail', 2));
  assert.equal(failed.ok, true);
  assert.equal(failed.session.quests[0].status, 'failed');
  assert.equal(failed.session.quests[0].steps[0].status, 'failed');
  assert.equal(failed.session.quests[0].rewardApplied, false);

  const progressed = lifecycle.executeQuestCommand(accepted.session, command('progress', 2));
  const invalidReward = lifecycle.executeQuestCommand(progressed.session, command('complete', 3, { rewardOps: [{
    opId: 'hidden-penalty', kind: 'relationship.adjust', source: 'rule', reason: 'Hidden penalty.',
    evidenceRefs: ['command:quest-command:complete:3'], fromActorId: 'actor:bark', toActorId: 'player', dimension: 'trust', delta: -1
  }] }));
  assert.equal(invalidReward.ok, false);
  assert.equal(invalidReward.code, 'relationship-reward-out-of-scope');
});

test('quest command save round-trip preserves projection and op idempotency evidence', () => {
  const accepted = lifecycle.executeQuestCommand(createSession(), command('accept', 1));
  const saved = JSON.stringify(accepted.session);
  const restored = JSON.parse(saved);
  assert.equal(sessionV2.validateSessionV2(restored).ok, true);
  assert.deepEqual(lifecycle.questProjection(restored, 'quest:missing-pig'), accepted.projection);
  const retry = lifecycle.executeQuestCommand(restored, command('accept', 1));
  assert.equal(retry.ok, true);
  assert.equal(retry.code, 'duplicate-command');
  assert.equal(retry.session.revision, accepted.session.revision);
  const reusedCommand = lifecycle.executeQuestCommand(accepted.session, { ...command('accept', 2), commandId: 'quest-command:accept:1' });
  assert.equal(reusedCommand.ok, false);
  assert.equal(reusedCommand.code, 'command-id-reused');
});

test('browser entry loads quest dependencies in order and the local service publishes frozen schemas', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const ordered = [
    'runtime/contract-runtime.js', 'runtime/session-v2.js', 'runtime/state-ops.js',
    'runtime/state-reducer.js', 'runtime/quest-lifecycle.js', 'app.js'
  ].map(source => html.indexOf(`src="${source}?v=0.10.1"`));
  assert.ok(ordered.every(index => index >= 0));
  assert.deepEqual([...ordered].sort((left, right) => left - right), ordered);

  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const bridge = createAiBridge({ port: 0, aiEnabled: false });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/schemas/runtime-v2/state-op.schema.json`);
    assert.equal(response.status, 200);
    assert.match((await response.json()).$id, /\/schemas\/runtime-v2\/state-op\.schema\.json$/);
  } finally {
    await bridge.close();
  }
});
