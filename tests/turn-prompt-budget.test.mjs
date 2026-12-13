import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Exercise the production builders and turn loop without loading providers or game data.
const source = name => readFileSync(new URL('../scripts/' + name, import.meta.url), 'utf8');
const isolated = code => import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const smoke = source('ai-narrative-smoke.mjs');
const { buildStateTriggerAssessmentMessages } = await isolated(smoke.slice(
  smoke.indexOf('export function buildStateTriggerAssessmentMessages'),
  smoke.indexOf('export async function callStateTriggerAssessment')));
const { buildDmMessages, runDmTurn, dmRuntime } = await isolated(
  source('dm-director.mjs').replace(/^import .* from ['"]\.\.?\/.*$/gm, '') +
  `\nimport { usageCounters } from '${new URL('../scripts/turn-usage.mjs', import.meta.url)}';
  const WorldPackage = null; export const dmRuntime = {};`);

test('planning, reward assessment and prose review compose independently', () => {
  const base = { conditions: [{ conditionId: ' A-01 ' }], attempt: 'ask', currentStory: 'a\nb', history: [], state: {} };
  for (const questRewards of [undefined, [], [{ sourceText: 'Choose one' }]]) {
    for (const storyReview of [undefined, { blocks: [{ blockId: '1', text: 'a' }] }]) {
      const [system, user] = buildStateTriggerAssessmentMessages({ ...base, questRewards, storyReview });
      const expected = { ...base };
      if (questRewards?.length) expected.questRewards = questRewards;
      if (storyReview) expected.storyReview = storyReview;
      assert.equal(user.content, JSON.stringify(expected));
      assert.match(system.content, /conditionId.*satisfied.*byte-for-byte/);
      assert.match(system.content, /StateOps/);
      if (storyReview) assert.match(system.content, /observations.*verbatim quote/);
      else assert.doesNotMatch(system.content, /observations|blockId/);
      if (questRewards?.length) assert.match(system.content, /ready.*pending.*awaiting-choice.*itemOptions/);
      else assert.doesNotMatch(system.content, /questRewards|awaiting-choice|itemOptions/);
    }
  }
});

const view = { action: 'Tell me about the last battle', actors: [], memory: { facts: ['remember'] },
  recentNarrative: ['exact words'] };
const encounter = { status: 'active', order: ['p'], cursor: 0 };
test('ordinary turns retain context, decisions and effects without round mechanics', () => {
  const [system, user] = buildDmMessages(view);
  assert.deepEqual(JSON.parse(user.content), view);
  const active = buildDmMessages({ ...view, encounter })[0].content;
  assert.match(active, /current action token order/);
  assert.ok(active.length - system.content.length > 400);
  for (const term of ('fact.assert fact.retract quest.offer quest.update object.create object.update object.transfer object.consume ' +
    'location.create actor.create actor.update actor.learn actor.stay actor.move actor.recruitability party.join party.leave ' +
    'time.advance relationship.adjust resource.adjust health.adjust encounter.start encounter.end agencyClasses abilityCosts ' +
    'batch execute.scene recentNarrative history planningGuidance').split(' ')) {
    assert.ok(system.content.includes(term), term);
  }
  assert.match(system.content, /Never force drama/);
});

test('first accepted encounter adds rules before the next decision and keeps them through batched queries', async () => {
  dmRuntime.buildDmRequest = session => ({ ...view, encounter: session.encounter });
  dmRuntime.resolveDmPlan = (session, { actions }) => ({
    candidateSession: actions.length ? { ...session, encounter } : session, receipt: {}
  });
  dmRuntime.visibleScene = scene => scene;
  dmRuntime.queryContext = () => [];
  const replies = [
    { kind: 'execute', actions: [{ type: 'effects', effects: [{ kind: 'encounter.start', encounter }] }] },
    { kind: 'query', queries: [{ kind: 'facts' }, { kind: 'rules' }] },
    { kind: 'finish', scene: { beats: ['They wait.'], stop: 'Your move.' } }
  ];
  const prompts = [];
  await runDmTurn({ session: { formatVersion: 2, player: { id: 'p' } }, action: 'Wait', transactionId: 't' },
    async messages => {
      prompts.push(structuredClone(messages));
      return { value: replies.shift() };
    });
  assert.equal(prompts.length, 3);
  assert.doesNotMatch(prompts[0][0].content, /current action token order/);
  for (const prompt of prompts.slice(1)) {
    assert.equal(prompt[0].content.match(/current action token order/g)?.length, 1);
  }
  assert.equal(JSON.parse(prompts[2].at(-1).content).queryResults.length, 2);
});
