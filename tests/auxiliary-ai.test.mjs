import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAiBridge, resolveActionAdjudicationGenerationOptions, resolveAuxiliaryGenerationOptions, selectAuxiliaryGenerationOptions } from '../scripts/ai-bridge.mjs';
import { getWorldSetup } from '../scripts/library-manager.mjs';

const catalog = {
  'gpt-5.6-sol': { defaultReasoningEffort: 'low', reasoningEfforts: ['low', 'medium', 'high'] },
  'gpt-5.6-luna': { defaultReasoningEffort: 'medium', reasoningEfforts: ['low', 'medium', 'high'] },
  'gpt-5.5': { defaultReasoningEffort: 'medium', reasoningEfforts: ['low', 'medium'] }
};

test('Auxiliary Custom honors a supported model and effort exactly', () => {
  assert.deepEqual(selectAuxiliaryGenerationOptions({
    mode: 'custom', model: 'gpt-5.6-sol', reasoningEffort: 'high', catalog
  }), { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'high' });
});

test('Auxiliary Auto uses Luna medium and follows deep Narrative reasoning', () => {
  assert.deepEqual(selectAuxiliaryGenerationOptions({ catalog }), {
    backend: 'codex', model: 'gpt-5.6-luna', reasoningEffort: 'medium'
  });
  assert.deepEqual(selectAuxiliaryGenerationOptions({
    narrativeModel: 'gpt-5.6-sol', narrativeReasoningEffort: 'xhigh', profile: 'action-assessment', catalog
  }), { backend: 'codex', model: 'gpt-5.6-luna', reasoningEffort: 'high' });
  assert.deepEqual(selectAuxiliaryGenerationOptions({
    narrativeModel: 'gpt-5.6-sol', narrativeReasoningEffort: 'xhigh', profile: 'utility', catalog
  }), { backend: 'codex', model: 'gpt-5.6-luna', reasoningEffort: 'medium' });
});

test('Auxiliary Auto falls back deterministically when Luna is unavailable', () => {
  const reducedCatalog = {
    'gpt-5.5': { defaultReasoningEffort: 'medium', reasoningEfforts: ['low', 'medium'] }
  };
  assert.deepEqual(selectAuxiliaryGenerationOptions({
    narrativeModel: 'gpt-5.5', narrativeReasoningEffort: 'high', catalog: reducedCatalog
  }), { backend: 'codex', model: 'gpt-5.5', reasoningEffort: 'medium' });
});

test('Auxiliary Auto only returns an effort supported by the selected catalog entry', () => {
  const reducedCatalog = {
    'gpt-5.6-luna': { defaultReasoningEffort: 'ultra', reasoningEfforts: [] },
    'gpt-5.5': { defaultReasoningEffort: 'ultra', reasoningEfforts: ['low'] }
  };
  assert.deepEqual(selectAuxiliaryGenerationOptions({ catalog: reducedCatalog }), {
    backend: 'codex', model: 'gpt-5.5', reasoningEffort: 'low'
  });
});

test('stale Auxiliary Custom choices degrade to the same deterministic Auto policy', () => {
  assert.deepEqual(selectAuxiliaryGenerationOptions({
    mode: 'custom', model: 'removed-model', reasoningEffort: 'ultra', catalog
  }), { backend: 'codex', model: 'gpt-5.6-luna', reasoningEffort: 'medium' });
});

test('Action Assessment routing accepts the browser Auxiliary payload shape', () => {
  const previousBackend = process.env.AI_BACKEND;
  try {
    process.env.AI_BACKEND = 'codex';
    assert.deepEqual(resolveActionAdjudicationGenerationOptions({
      auxiliary: { mode: 'custom', model: 'gpt-5.6-sol', reasoningEffort: 'high' }
    }), { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'high' });
  } finally {
    if (previousBackend === undefined) delete process.env.AI_BACKEND;
    else process.env.AI_BACKEND = previousBackend;
  }
});

test('Google backends resolve their saved auxiliary model independently from the narrative model', () => {
  const previous = Object.fromEntries([
    'AI_BACKEND', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_AUXILIARY_MODEL', 'GEMINI_AUXILIARY_REASONING_EFFORT',
    'AGENT_PLATFORM_MODE', 'AGENT_PLATFORM_API_KEY', 'AGENT_PLATFORM_MODEL', 'AGENT_PLATFORM_AUXILIARY_MODEL', 'AGENT_PLATFORM_AUXILIARY_THINKING_LEVEL'
  ].map(key => [key, process.env[key]]));
  try {
    Object.assign(process.env, {
      AI_BACKEND: 'gemini', GEMINI_API_KEY: 'fixture', GEMINI_MODEL: 'gemini-narrative',
      GEMINI_AUXILIARY_MODEL: 'gemini-auxiliary', GEMINI_AUXILIARY_REASONING_EFFORT: 'low'
    });
    assert.deepEqual(resolveAuxiliaryGenerationOptions({}), {
      backend: 'gemini', model: 'gemini-auxiliary', reasoningEffort: 'low'
    });

    Object.assign(process.env, {
      AI_BACKEND: 'agent-platform', AGENT_PLATFORM_MODE: 'express', AGENT_PLATFORM_API_KEY: 'fixture',
      AGENT_PLATFORM_MODEL: 'agent-narrative', AGENT_PLATFORM_AUXILIARY_MODEL: 'agent-auxiliary',
      AGENT_PLATFORM_AUXILIARY_THINKING_LEVEL: 'medium'
    });
    assert.deepEqual(resolveAuxiliaryGenerationOptions({}), {
      backend: 'agent-platform', model: 'agent-auxiliary', reasoningEffort: 'medium'
    });
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('Narrative routes retain Narrative options while localization uses Auxiliary options', async () => {
  const previousBackend = process.env.AI_BACKEND;
  const savesRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-auxiliary-routing-'));
  const generations = [];
  const fakeNarrate = async (brief, generation) => {
    generations.push({ route: 'narrative', ...generation });
    const blockId = 'auxiliary-routing-block';
    return {
      model: 'fixture', reasoningEffort: generation.reasoningEffort, latencyMs: 1, usage: { total_tokens: 1 },
      draft: {
        blocks: [{ id: blockId, type: 'narration', characterActions: [], text: 'The fixture turn is complete.' }],
        sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
        evidence: Object.fromEntries((brief.requiredFacts || []).map(fact => [fact.id, [blockId]]))
      }
    };
  };
  const fakeWorldAgency = async (_messages, generation) => {
    generations.push({ route: 'world-agency', ...generation });
    return { value: {}, model: 'fixture', reasoningEffort: generation.reasoningEffort, latencyMs: 1, usage: { total_tokens: 1 } };
  };
  const fakeLocalize = async (_prompt, generation) => {
    generations.push({ route: 'localization', ...generation });
    return { value: { terminology: [], display: {} }, model: 'fixture', reasoningEffort: generation.reasoningEffort, latencyMs: 1, usage: { total_tokens: 1 } };
  };
  const bridge = createAiBridge({
    port: 0,
    worldsRoot: path.resolve('worlds'),
    savesRoot,
    narrate: fakeNarrate,
    planWorldAgency: fakeWorldAgency,
    localize: fakeLocalize
  });
  const openingPlan = {
    contractVersion: 1, id: 'auxiliary-opening', turn: 0, kind: 'opening', intent: { kind: 'opening', action: '', travelTargetId: '' },
    ruling: { status: 'allowed' }, requiredFacts: [{ id: 'F1', fact: 'The gate is open.' }], narrativeBrief: {
      targetCharacters: '100–200 Unicode characters', previousTail: 'A quiet road.', playerAction: 'Begin.', stopCondition: 'Stop at the gate.',
      scene: { mode: 'opening', location: 'gate' }, foregroundCharacters: [{ id: 'player', name: 'Player', desire: 'Observe' }], requiredFacts: [{ id: 'F1', fact: 'The gate is open.' }], forbiddenFacts: [],
      fixedResolution: { transactionId: 'auxiliary-opening', stateOps: [] }, scenePolicy: { playerId: 'player', currentCharacterIds: [], allowedEnterCharacterIds: [], allowedLeaveCharacterIds: [] },
      aiTask: { taskName: 'generateInitialStart', source: 'fixture', sourceHash: 'sha256:fixture' }
    }
  };
  const turnPlan = structuredClone(openingPlan);
  turnPlan.id = 'auxiliary-turn';
  turnPlan.kind = 'free-action';
  turnPlan.intent = { kind: 'free-action', action: 'Observe', travelTargetId: '' };
  try {
    process.env.AI_BACKEND = 'codex';
    const address = await bridge.listen();
    const baseUrl = `http://${address.host}:${address.port}`;
    const narrative = { model: 'gpt-5.6-sol', reasoningEffort: 'high' };
    const post = (route, body) => fetch(`${baseUrl}${route}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    });
    assert.equal((await post('/narrate', { scenarioId: 'shopping', ...narrative })).status, 200);
    assert.equal((await post('/gm/turn', { turnPlan, ...narrative })).status, 200);
    assert.equal((await post('/gm/opening-plan', { sourceCapsule: { ...openingPlan.narrativeBrief }, ...narrative })).status, 200);
    assert.equal((await post('/gm/world-agency-plan', { request: { contractVersion: 1 }, ...narrative })).status, 200);
    const world = getWorldSetup(path.resolve('worlds'), 'official-world-larion');
    assert.equal((await post('/localize-world', {
      worldKey: world.key, sourceHash: world.sourceHash, sourceLanguage: 'en', targetLanguage: 'zh-CN',
      auxiliary: { mode: 'custom', model: 'gpt-5.6-luna', reasoningEffort: 'medium', profile: 'utility' }
    })).status, 200);
    assert.deepEqual(generations.slice(0, 4).map(({ route, model, reasoningEffort }) => ({ route, model, reasoningEffort })), [
      { route: 'narrative', model: 'gpt-5.6-sol', reasoningEffort: 'high' },
      { route: 'narrative', model: 'gpt-5.6-sol', reasoningEffort: 'high' },
      { route: 'narrative', model: 'gpt-5.6-sol', reasoningEffort: 'high' },
      { route: 'world-agency', model: 'gpt-5.6-sol', reasoningEffort: 'high' }
    ]);
    assert.deepEqual(generations.at(-1), { route: 'localization', backend: 'codex', model: 'gpt-5.6-luna', reasoningEffort: 'medium' });
  } finally {
    await bridge.close();
    fs.rmSync(savesRoot, { recursive: true, force: true });
    if (previousBackend === undefined) delete process.env.AI_BACKEND;
    else process.env.AI_BACKEND = previousBackend;
  }
});

test('State Trigger routes through Auxiliary generation settings for every backend', async () => {
  const environmentKeys = [
    'AI_BACKEND', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_AUXILIARY_MODEL', 'GEMINI_AUXILIARY_REASONING_EFFORT',
    'AGENT_PLATFORM_MODE', 'AGENT_PLATFORM_API_KEY', 'AGENT_PLATFORM_MODEL', 'AGENT_PLATFORM_AUXILIARY_MODEL', 'AGENT_PLATFORM_AUXILIARY_THINKING_LEVEL'
  ];
  const previous = Object.fromEntries(environmentKeys.map(key => [key, process.env[key]]));
  const calls = [];
  const bridge = createAiBridge({
    port: 0,
    assessStateTrigger: async (payload, generation) => {
      calls.push({ payload, generation });
      return { assessment: {}, model: generation.model, reasoningEffort: generation.reasoningEffort, latencyMs: 1, usage: { total_tokens: 1 } };
    }
  });
  try {
    const address = await bridge.listen();
    const post = body => fetch(`http://${address.host}:${address.port}/gm/state-trigger-assessment`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    });

    process.env.AI_BACKEND = 'codex';
    assert.equal((await post({ conditions: [], auxiliary: { mode: 'custom', model: 'gpt-5.6-luna', reasoningEffort: 'high', profile: 'high-risk-structured-mechanics' } })).status, 200);

    Object.assign(process.env, {
      AI_BACKEND: 'gemini', GEMINI_API_KEY: 'fixture', GEMINI_MODEL: 'gemini-narrative',
      GEMINI_AUXILIARY_MODEL: 'gemini-auxiliary', GEMINI_AUXILIARY_REASONING_EFFORT: 'low'
    });
    assert.equal((await post({ conditions: [] })).status, 200);

    Object.assign(process.env, {
      AI_BACKEND: 'agent-platform', AGENT_PLATFORM_MODE: 'express', AGENT_PLATFORM_API_KEY: 'fixture',
      AGENT_PLATFORM_MODEL: 'agent-narrative', AGENT_PLATFORM_AUXILIARY_MODEL: 'agent-auxiliary',
      AGENT_PLATFORM_AUXILIARY_THINKING_LEVEL: 'medium'
    });
    assert.equal((await post({ conditions: [] })).status, 200);

    assert.deepEqual(calls.map(({ generation }) => generation), [
      { backend: 'codex', model: 'gpt-5.6-luna', reasoningEffort: 'high' },
      { backend: 'gemini', model: 'gemini-auxiliary', reasoningEffort: 'low' },
      { backend: 'agent-platform', model: 'agent-auxiliary', reasoningEffort: 'medium' }
    ]);
    assert.equal(calls[0].payload.auxiliary.profile, 'high-risk-structured-mechanics');
  } finally {
    await bridge.close();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
