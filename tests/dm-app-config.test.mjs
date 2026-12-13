import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizeGameSettings } from '../scripts/game-settings.mjs';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
function load(name, dependencies) {
  const start = source.indexOf('  async function ' + name + '(');
  assert.ok(start >= 0);
  const end = source.indexOf('\n  }\n', start) + '\n  }'.length;
  assert.ok(end > start);
  return new Function(...Object.keys(dependencies), source.slice(start, end) + '\nreturn ' + name + ';')(...Object.values(dependencies));
}
const primary = { backend: 'codex', model: 'narrative-primary', reasoningEffort: 'low' };
const auxiliary = { backend: 'codex', model: 'auxiliary-custom', reasoningEffort: 'high' };

test('story review runs only when needed, shares trigger assessment and cannot silently lose a pending review', async () => {
  const transaction = { plan: { narrativeBrief: { playerAction: 'Listen' } } };
  let reviewBlocks = [], assessment = null, calls = 0, response = { results: [], observations: [] };
  const stage = load('stageTurnV2WithTriggers', {
    window: { TextAdventureTriggerRuntime: { collectStateTriggerAssessment: () => assessment } },
    gmRuntime: {
      prepareTurnV2Staging: () => ({ acceptedBoundDraft: { reviewBlocks }, storyReview: { blocks: [{ id: 'b1', text: 'Mira arrives.' }] } }),
      stageTurnV2: (_tx, result) => result
    },
    sessionRuntime: {},
    requestGmStateTriggerAssessment: async payload => {
      calls++;
      assert.equal(payload.storyReview.blocks[0].text, 'Mira arrives.');
      assert.equal(payload.attempt, 'Listen');
      return { assessment: response };
    }
  });
  await stage(transaction, {}, {}, null);
  assert.equal(calls, 0);
  reviewBlocks = ['b1'];
  await stage(transaction, {}, {}, null);
  assert.equal(calls, 1);
  assessment = { request: { conditions: [{ conditionId: 'c' }] } };
  await stage(transaction, {}, {}, null);
  assert.equal(calls, 2);
  response = {};
  await assert.rejects(stage(transaction, {}, {}, null), { message: /未提交/, retryStoryReview: true });
});

test('App stage uses its captured independent Auxiliary snapshot and retains it for retry', async () => {
  const transaction = { plan: { triggerGenerationConfiguration: auxiliary }, generationConfiguration: primary };
  const calls = [];
  const stage = load('stageTurnV2WithTriggers', {
    window: { TextAdventureTriggerRuntime: { collectStateTriggerAssessment: () => ({ request: { conditions: [] } }) } },
    gmRuntime: {
      prepareTurnV2Staging: () => ({ candidateSession: {}, acceptedBoundDraft: {} }),
      stageTurnV2: (_transaction, result) => result
    },
    sessionRuntime: {},
    requestGmStateTriggerAssessment: async (_request, options) => {
      calls.push(structuredClone(options));
      return { assessment: { conditions: [{ conditionId: 'condition:known', matched: true }] }, configuration: auxiliary };
    }
  });
  const result = await stage(transaction, { draft: {} }, {}, null);
  assert.deepEqual(calls[0].configuration, auxiliary);
  assert.notEqual(calls[0].configuration.model, primary.model);
  assert.equal(result.triggerSemanticResponse.conditions[0].matched, true);
  assert.deepEqual(transaction.plan.triggerGenerationConfiguration, auxiliary);
  await stage(transaction, { draft: {} }, {}, null);
  assert.deepEqual(calls[1].configuration, auxiliary);
});

test('App Auxiliary request uses captured preferences without re-reading changed UI controls', async () => {
  const captured = { backend: 'codex', auxiliary: { mode: 'custom', model: 'auxiliary-custom', reasoningEffort: 'high', profile: 'high-risk-structured-mechanics' } };
  let sent;
  const request = load('requestGmStateTriggerAssessment', {
    ensureAiRequestConfiguration: async () => {},
    getAuxiliaryRequestOptions: () => { throw new Error('UI preferences changed after the turn started.'); },
    fetchAiBridge: async (url, options) => {
      assert.equal(url, '/gm/state-trigger-assessment');
      sent = JSON.parse(options.body);
      return { ok: true, json: async () => ({ assessment: {}, configuration: auxiliary }) };
    }
  });
  const result = await request({ conditions: [] }, { requestOptions: captured });
  assert.deepEqual(sent.auxiliary, captured.auxiliary);
  assert.equal(sent.backend, captured.backend);
  assert.deepEqual(result.configuration, auxiliary);
  await request({ conditions: [] }, { configuration: auxiliary });
  assert.deepEqual(sent.configuration, auxiliary);
});

test('App Narrator keeps primary configuration and stores the returned independent Auxiliary snapshot on the retry plan', async () => {
  let sent;
  const request = load('requestGmTurn', {
    ensureAiRequestConfiguration: async () => {},
    activeAiProvider: 'codex',
    getAiRequestOptions: () => { throw new Error('Primary UI was read again.'); },
    gmTurnErrorDetail: () => 'Unexpected request failure',
    fetchAiBridge: async (url, options) => {
      assert.equal(url, '/gm/turn');
      sent = JSON.parse(options.body);
      return { ok: true, json: async () => ({ draft: {}, auxiliaryConfiguration: auxiliary }) };
    }
  });
  const plan = { id: 'tx:captured-config' };
  await request({ turnPlan: plan }, { configuration: primary });
  assert.deepEqual(sent.configuration, primary);
  assert.deepEqual(plan.triggerGenerationConfiguration, auxiliary);
});

test('Narrator preferences survive catalog loading and provider switches without copying credentials', () => {
  const stored = {
    aiCodexNarratorModel: 'writer', aiCodexNarratorEffort: 'high',
    aiGeminiNarratorModel: 'flash', aiGeminiNarratorEffort: '',
    aiAgentPlatformNarratorModel: 'pro', aiAgentPlatformNarratorEffort: 'medium'
  };
  const controls = {
    '#aiModelSetting': { disabled: true, options: [{ value: 'writer' }] },
    '#aiGeminiModelSelect': { options: [{ value: 'flash' }] },
    '#aiAgentPlatformModelSelect': { options: [] }
  };
  const providers = source.slice(source.indexOf('  const narratorProviders ='), source.indexOf('  let aiProviderSettingsLoaded'));
  const helpers = source.slice(source.indexOf('  function providerGmConfiguration('), source.indexOf('  function renderNarratorOptions('));
  const { narratorConfigurationFor: choose, providerGmConfiguration: gm, narratorPreferences: pick } =
    new Function('$', 'AI_MODEL_REASONING_LEVELS', 'agentPlatformKnownModels', 'agentPlatformModelCapabilities',
      providers + helpers + 'return { narratorConfigurationFor, providerGmConfiguration, narratorPreferences }')(
      id => controls[id], { writer: { efforts: ['low', 'high'], defaultEffort: 'low' } },
      new Set(['pro']), new Map([['pro', { reasoningEfforts: ['high'] }]]));
  const preferences = pick({ ...stored, apiKey: 'excluded' });
  assert.deepEqual(normalizeGameSettings({ preferences }).preferences, stored);
  assert.deepEqual(preferences, stored);
  assert.equal(choose('codex', preferences), undefined);
  controls['#aiModelSetting'].disabled = false;
  assert.equal(choose('codex', preferences).reasoningEffort, 'high');
  assert.deepEqual(choose('gemini', preferences), { backend: 'gemini', model: 'flash', reasoningEffort: null });
  controls['#aiGeminiModelSelect'].options = [{ value: '__custom__' }];
  assert.equal(choose('gemini', preferences).model, 'flash');
  controls['#aiGeminiModelSelect'].options = [{ value: 'different-model' }];
  assert.equal(choose('gemini', preferences), undefined);
  assert.equal(choose('agent-platform', preferences).reasoningEffort, null);
  assert.equal(choose('codex', {}), undefined);
  assert.equal(choose('codex', { ...preferences, aiCodexNarratorModel: '' }), undefined);
  assert.deepEqual(gm('gemini', { gemini: { model: 'saved', apiKey: 'excluded' } }),
    { backend: 'gemini', model: 'saved', reasoningEffort: null });
  assert.equal(gm('agent-platform', { agentPlatform: { model: 'saved', thinkingLevel: 'high' } }).reasoningEffort, 'high');
});

test('DM planning captures separate GM, Narrator and Auxiliary before awaiting triggers', async () => {
  const start = source.lastIndexOf('plan: async context =>', source.indexOf('const generationConfiguration = currentGmConfiguration()'));
  const plan = source.slice(start, source.indexOf('completeWithoutCommit:', start));
  const writer = { ...primary, model: 'writer' };
  const resolved = { ...writer, reasoningEffort: 'medium' };
  for (const mode of ['resolved', 'legacy', 'follow', 'combat']) {
    let selection = mode === 'follow' ? undefined : writer;
    const session = mode === 'combat' ? { encounter: { status: 'active' } } : {};
    const deps = {
      session, action: 'Listen', travelTargetId: null, sessionRuntime: {},
      uiSelectors: { isV2: () => true, turn: () => 1 },
      ensureAiRequestConfiguration: async () => {}, currentGmConfiguration: () => primary,
      activeAiProvider: 'codex', narratorConfigurationFor: () => selection,
      getAuxiliaryRequestOptions: () => ({ auxiliary }), buildSessionV2TurnContext: () => ({ resolverContext: {} }),
      window: { TextAdventureTriggerRuntime: { collectPlanningTriggerAssessment: () => ({ request: {} }) } },
      requestGmStateTriggerAssessment: async () => { selection = auxiliary; return { configuration: auxiliary }; },
      sessionForDmRequest: () => session,
      requestGmDmTurn: async payload => {
        assert.equal(payload.configuration, primary);
        assert.equal(payload.auxiliary, auxiliary);
        assert.equal(payload.auxiliaryConfiguration, auxiliary);
        assert.equal(payload.narratorConfiguration, ['combat', 'follow'].includes(mode) ? undefined : writer);
        return { configuration: primary, narratorConfiguration: mode === 'legacy' ? undefined : resolved };
      },
      gmRuntime: { classifyTurnActionV2: () => ({}), beginDmTurnV2: (_, options) => ({ ...options, plan: {} }) }
    };
    const run = new Function(...Object.keys(deps), 'let transaction; return ({' + plan + '}).plan')(...Object.values(deps));
    const tx = await run({ setPhase() {}, transactionId: 'turn' });
    assert.equal(tx.gmGenerationConfiguration, primary);
    assert.equal(tx.generationConfiguration, mode === 'resolved' ? resolved : mode === 'legacy' ? writer : primary);
    assert.equal(tx.plan.triggerGenerationConfiguration, auxiliary);
  }
});

test('DM retry plan keeps GM diagnostics and uses the GM for newly resolved combat', () => {
  const runtime = fs.readFileSync(new URL('../src/gm-runtime.js', import.meta.url), 'utf8');
  const bind = new Function('clone', runtime.slice(runtime.indexOf('  function bindDmGeneration('),
    runtime.indexOf('  function beginDmTurnV2(')) + 'return bindDmGeneration;')(structuredClone);
  const writer = { ...primary, model: 'writer' };
  for (const combat of [false, true]) {
    const tx = { plan: { narrativeBrief: combat ? { combat } : { writerScene: { beats: ['Wait.'], stop: 'Pause.' } } } };
    bind(tx, { gmGenerationConfiguration: primary, generationConfiguration: writer });
    assert.deepEqual(tx.plan.gmGenerationConfiguration, primary);
    assert.deepEqual(tx.generationConfiguration, combat ? primary : writer);
    assert.deepEqual(tx.plan.generationConfiguration, tx.generationConfiguration);
    assert.deepEqual(tx.plan.narrativeBrief.generationConfiguration, tx.generationConfiguration);
  }
});
