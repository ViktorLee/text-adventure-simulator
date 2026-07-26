const test = require('node:test');
const assert = require('node:assert/strict');

function makeDraft() {
  return {
    blocks: [{ id: 'b1', type: 'narration', characterActions: [{ characterId: 'nolan', kind: 'move' }], text: '诺岚走到药摊前，付钱收好药膏。' }],
    evidence: { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] }
  };
}

function makeRepairTurnPlan() {
  return {
    contractVersion: 1,
    id: 'gm-repair-test',
    turn: 0,
    kind: 'opening',
    intent: { kind: 'opening', action: '', travelTargetId: '' },
    ruling: { status: 'allowed' },
    requiredFacts: [{ id: 'F1', fact: '风吹过门前。' }],
    narrativeBrief: {
      targetCharacters: '100–200 个中文字符',
      previousTail: 'PRIVATE OPENING CONTEXT',
      playerAction: '开始冒险',
      stopCondition: '压力出现后停笔。',
      scene: { mode: 'opening', location: '门前' },
      foregroundCharacters: [{ id: 'rael', name: 'Rael', desire: '观察' }],
      availableCharacters: [],
      requiredFacts: [{ id: 'F1', fact: '风吹过门前。' }],
      forbiddenFacts: [],
      fixedResolution: {
        transactionId: 'gm-repair-test',
        stateOps: [{ id: 'op:fixed', kind: 'noop-for-test' }]
      },
      scenePolicy: {
        playerId: 'rael',
        currentCharacterIds: [],
        allowedEnterCharacterIds: [],
        allowedLeaveCharacterIds: []
      },
      aiTask: {
        taskName: 'generateInitialStart',
        source: 'world-package',
        sourceHash: 'sha256:repair-task'
      }
    }
  };
}

function validRepairDraft() {
  return {
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: '风吹过门前，檐铃轻响。' }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: { F1: ['b1'] }
  };
}

test('AI bridge exposes health, catalogs, real process usage and a local narration endpoint', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let receivedGeneration;
  const bridge = createAiBridge({ port: 0, narrate: async (_brief, generation) => {
    receivedGeneration = generation;
    return {
    backend: 'test',
    model: 'fixture',
    reasoningEffort: generation.reasoningEffort,
    draft: makeDraft(),
    latencyMs: 120,
    usage: { total_tokens: 321 },
    responseId: null
    };
  } });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const health = await fetch(`${baseUrl}/health`).then(response => response.json());
    assert.equal(health.ok, true);
    assert.equal(health.service, 'text-adventure-simulator');
    assert.equal(health.busy, false);
    assert.ok(health.defaultModel);
    assert.ok(health.defaultReasoningEffort);
    assert.equal(health.lastRequestModel, null);
    assert.equal(health.aiEnabled, true);

    const page = await fetch(`${baseUrl}/index.html`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /^text\/html/);
    assert.equal(page.headers.get('cache-control'), 'no-store');
    assert.match(await page.text(), /<!doctype html>/i);

    const appScript = await fetch(`${baseUrl}/app.js?v=0.7.0`);
    assert.equal(appScript.status, 200);
    assert.equal(appScript.headers.get('cache-control'), 'no-store');

    const releaseDemo = await fetch(`${baseUrl}/demo/v0.7.2/`);
    assert.equal(releaseDemo.status, 200);
    assert.equal(releaseDemo.headers.get('x-demo-version'), 'v0.7.2');
    assert.match(await releaseDemo.text(), /<script src="demo-world\.js\?v=0\.7\.2"><\/script>/);
    const releaseDemoScript = await fetch(`${baseUrl}/demo/v0.7.2/demo-world.js`);
    assert.equal(releaseDemoScript.status, 200);
    assert.equal(releaseDemoScript.headers.get('x-demo-version'), 'v0.7.2');

    const models = await fetch(`${baseUrl}/models`).then(response => response.json());
    assert.ok(models.models.some(model => model.id === 'gpt-5.6-terra' && model.reasoningEfforts.includes('ultra')));
    assert.ok(models.models.some(model => model.id === 'gpt-5.5' && !model.reasoningEfforts.includes('max')));

    const listed = await fetch(`${baseUrl}/scenarios`).then(response => response.json());
    assert.ok(listed.scenarios.some(scenario => scenario.id === 'shopping'));

    const emptyUsage = await fetch(`${baseUrl}/usage`).then(response => response.json());
    assert.equal(emptyUsage.requests, 0);
    assert.equal(emptyUsage.totalTokens, 0);

    const stopped = await fetch(`${baseUrl}/service/ai/stop`, { method: 'POST' }).then(response => response.json());
    assert.equal(stopped.aiEnabled, false);
    const stoppedNarration = await fetch(`${baseUrl}/narrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping' })
    });
    assert.equal(stoppedNarration.status, 503);
    const started = await fetch(`${baseUrl}/service/ai/start`, { method: 'POST' }).then(response => response.json());
    assert.equal(started.aiEnabled, true);

    const response = await fetch(`${baseUrl}/narrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping', model: 'gpt-5.5', reasoningEffort: 'xhigh' })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.backend, 'test');
    assert.deepEqual(receivedGeneration, { model: 'gpt-5.5', reasoningEffort: 'xhigh' });
    assert.match(result.renderedText, /诺岚走到药摊前/);

    const usage = await fetch(`${baseUrl}/usage`).then(response => response.json());
    assert.equal(usage.requests, 1);
    assert.equal(usage.successfulRequests, 1);
    assert.equal(usage.failedRequests, 0);
    assert.equal(usage.totalTokens, 321);
    assert.equal(usage.averageLatencyMs, 120);
    assert.equal(usage.lastRequest.model, 'fixture');
    assert.equal(usage.lastRequest.reasoningEffort, 'xhigh');

    const updatedHealth = await fetch(`${baseUrl}/health`).then(response => response.json());
    assert.equal(updatedHealth.defaultModel, health.defaultModel);
    assert.equal(updatedHealth.lastRequestModel, 'fixture');
    assert.equal(updatedHealth.lastRequestReasoningEffort, 'xhigh');
  } finally {
    await bridge.close();
  }
});

test('AI bridge accepts validated GM turn plans and echoes the committed contract identity', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let receivedBrief;
  const bridge = createAiBridge({ port: 0, narrate: async brief => {
    receivedBrief = brief;
    return {
      backend: 'test',
      model: 'fixture',
      reasoningEffort: 'low',
      draft: {
        blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'watcher', delivery: '低声', text: '炉火会留下痕迹。' }],
        sceneChanges: { enterCharacterIds: ['watcher'], leaveCharacterIds: [], evidence: { watcher: ['b1'] } },
        evidence: { F1: ['b1'] }
      },
      latencyMs: 5,
      usage: { total_tokens: 20 }
    };
  } });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  const turnPlan = {
    contractVersion: 1,
    id: 'gm-1-test',
    turn: 1,
    kind: 'free-action',
    intent: { kind: 'free-action', action: '检查信封', travelTargetId: '' },
    ruling: { status: 'allowed' },
    requiredFacts: [{ id: 'F1', fact: '玩家检查信封。' }],
    narrativeBrief: {
      targetCharacters: '100–200 个中文字符',
      previousTail: 'Rael 坐在炉火旁。',
      playerAction: '检查信封',
      stopCondition: '直接后果可见后停笔。',
      scene: { mode: 'free-action', location: '市场' },
      foregroundCharacters: [{ id: 'rael', name: 'Rael', desire: '查明真相' }],
      availableCharacters: [{ id: 'watcher', name: '黑衣侍者', role: '观察来客' }],
      requiredFacts: [{ id: 'F1', fact: '玩家检查信封。' }],
      forbiddenFacts: [],
      scenePolicy: {
        playerId: 'rael',
        currentCharacterIds: [],
        allowedEnterCharacterIds: ['watcher'],
        allowedLeaveCharacterIds: []
      }
    }
  };
  try {
    const response = await fetch(`${baseUrl}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.turnPlan.id, 'gm-1-test');
    assert.deepEqual(result.draft.sceneChanges.enterCharacterIds, ['watcher']);
    assert.equal(receivedBrief.approvedPlan.id, 'gm-1-test');
    assert.equal(receivedBrief.scenePolicy.playerId, 'rael');
  } finally {
    await bridge.close();
  }
});

test('GM turn performs one structure-only repair, preserves fixed resolution, and aggregates generation metadata', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const calls = [];
  const turnPlan = makeRepairTurnPlan();
  const before = structuredClone(turnPlan);
  const bridge = createAiBridge({
    port: 0,
    narrate: async (brief, generation, request) => {
      calls.push({ brief: structuredClone(brief), generation: structuredClone(generation), request: structuredClone(request) });
      if (request.kind === 'initial') {
        return {
          backend: 'test', model: 'initial-model', reasoningEffort: 'low',
          rawText: '{"blocks":[]}', draft: {
            blocks: [{ id: 'b1', type: 'narration', text: '风吹过门前。' }],
            sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
            evidence: { F1: ['b1'] }
          },
          latencyMs: 7, usage: { prompt_tokens: 4, completion_tokens: 6, total_tokens: 10 }, responseId: 'initial-response'
        };
      }
      return {
        backend: 'test', model: 'repair-model', reasoningEffort: 'low',
        rawText: JSON.stringify(validRepairDraft()), draft: validRepairDraft(),
        latencyMs: 11, usage: { prompt_tokens: 8, completion_tokens: 7, total_tokens: 15 }, responseId: 'repair-response'
      };
    }
  });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const response = await fetch(`${baseUrl}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan })
    });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].request.kind, 'initial');
    assert.equal(calls[1].request.kind, 'structural-repair');
    assert.deepEqual(calls[1].request.originalDraft, {
      blocks: [{ id: 'b1', type: 'narration', text: '风吹过门前。' }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: { F1: ['b1'] }
    });
    assert.match(calls[1].request.validationError, /characterActions/);
    assert.deepEqual(calls[0].brief.fixedResolution, before.narrativeBrief.fixedResolution);
    assert.deepEqual(calls[1].brief.fixedResolution, before.narrativeBrief.fixedResolution);
    assert.deepEqual(turnPlan, before);
    assert.equal(payload.usage.total_tokens, 25);
    assert.equal(payload.usage.prompt_tokens, 12);
    assert.equal(payload.latencyMs, 18);
    assert.deepEqual(payload.generationAttempts.map(attempt => attempt.kind), ['initial', 'structural-repair']);
    assert.match(payload.generationAttempts[0].validationError, /characterActions/);
    assert.equal(payload.generationResults[0].rawText, '{"blocks":[]}');
    const usage = await fetch(`${baseUrl}/usage`).then(result => result.json());
    assert.equal(usage.totalTokens, 25);
    assert.equal(usage.lastRequest.tokens, 25);
    assert.equal(usage.lastRequest.generationAttempts.length, 2);
  } finally {
    await bridge.close();
  }
});

test('GM turn stops after one failed structural repair, retains nonzero usage, and emits only safe structured diagnostics', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const turnPlan = makeRepairTurnPlan();
  const before = structuredClone(turnPlan);
  const logs = [];
  let calls = 0;
  const bridge = createAiBridge({
    port: 0,
    logError: line => { logs.push(line); },
    narrate: async (_brief, generation, request) => {
      calls += 1;
      return {
        backend: 'test',
        model: generation.model,
        reasoningEffort: generation.reasoningEffort,
        rawText: JSON.stringify({ invalid: request.kind }),
        draft: {
          blocks: [{ id: 'b1', type: 'narration', text: '风吹过门前。' }],
          sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
          evidence: { F1: ['b1'] }
        },
        latencyMs: request.kind === 'initial' ? 5 : 6,
        usage: { total_tokens: request.kind === 'initial' ? 12 : 18 },
        responseId: request.kind
      };
    }
  });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const response = await fetch(`${baseUrl}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan })
    });
    const payload = await response.json();
    assert.equal(response.status, 422);
    assert.equal(payload.code, 'narrative-structure-invalid');
    assert.match(payload.detail, /one repair attempt/);
    assert.equal(calls, 2);
    assert.deepEqual(turnPlan, before);
    const usage = await fetch(`${baseUrl}/usage`).then(result => result.json());
    assert.equal(usage.failedRequests, 1);
    assert.equal(usage.totalTokens, 30);
    assert.equal(usage.lastRequest.tokens, 30);
    assert.equal(usage.lastRequest.generationAttempts.length, 2);
    assert.match(usage.lastRequest.validationError, /characterActions/);
    assert.equal(logs.length, 1);
    const diagnostic = JSON.parse(logs[0]);
    assert.deepEqual(Object.keys(diagnostic).sort(), [
      'attempts', 'event', 'model', 'reasoningEffort', 'scenarioId', 'source',
      'taskName', 'transactionId', 'turnPlanId', 'validationError'
    ]);
    assert.equal(diagnostic.transactionId, 'gm-repair-test');
    assert.equal(diagnostic.attempts.length, 2);
    assert.doesNotMatch(logs[0], /PRIVATE OPENING CONTEXT|noop-for-test|worldInstructions|authorization/i);
  } finally {
    await bridge.close();
  }
});

test('failed structural repair retains raw, parsed, latency, usage, and attempt metadata', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  await assert.rejects(
    () => generateValidatedNarrative(async () => {
      calls += 1;
      const draft = {
        blocks: [{ id: 'b1', type: 'narration', text: '风吹过门前。' }],
        sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
        evidence: { F1: ['b1'] }
      };
      return {
        backend: 'test',
        model: `model-${calls}`,
        reasoningEffort: 'low',
        rawText: `raw-${calls}`,
        draft,
        parseError: null,
        latencyMs: calls * 5,
        usage: { prompt_tokens: calls, completion_tokens: calls + 1, total_tokens: calls * 2 + 1 },
        responseId: `response-${calls}`
      };
    }, makeRepairTurnPlan().narrativeBrief, { model: 'requested-model', reasoningEffort: 'low' }),
    error => {
      assert.equal(calls, 2);
      assert.deepEqual(error.generationAttempts.map(attempt => attempt.kind), ['initial', 'structural-repair']);
      assert.deepEqual(error.generationResults.map(result => result.rawText), ['raw-1', 'raw-2']);
      assert.equal(error.generationResults[1].draft.blocks[0].text, '风吹过门前。');
      assert.equal(error.generationAttempts[1].responseId, 'response-2');
      assert.equal(error.aggregateLatencyMs, 15);
      assert.equal(error.aggregateUsage.total_tokens, 8);
      assert.match(error.validationError, /characterActions/);
      return true;
    }
  );
});

test('GM turn does not repair an unparsed initial response', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  const bridge = createAiBridge({
    port: 0,
    logError: () => {},
    narrate: async () => {
      calls += 1;
      return {
        backend: 'test', model: 'fixture', reasoningEffort: 'low',
        rawText: 'not json', draft: null, parseError: 'Model response does not contain a JSON object.',
        latencyMs: 4, usage: { total_tokens: 9 }, responseId: 'parse-failure'
      };
    }
  });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan: makeRepairTurnPlan() })
    });
    const payload = await response.json();
    assert.equal(response.status, 502);
    assert.equal(payload.code, 'narrative-json-invalid');
    assert.equal(calls, 1);
    assert.equal(bridge.usage.lastRequest.tokens, 9);
    assert.equal(bridge.usage.lastRequest.generationAttempts.length, 1);
  } finally {
    await bridge.close();
  }
});

test('AI bridge shutdown endpoint closes the unified local server', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const bridge = createAiBridge({ port: 0 });
  const address = await bridge.listen();
  const response = await fetch(`http://${address.host}:${address.port}/service/shutdown`, { method: 'POST' });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).shuttingDown, true);
  for (let attempt = 0; attempt < 20 && bridge.server.listening; attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.equal(bridge.server.listening, false);
});

test('AI bridge rejects unsupported model and reasoning combinations before calling Codex', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  const bridge = createAiBridge({ port: 0, narrate: async () => { calls += 1; } });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const response = await fetch(`${baseUrl}/narrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping', model: 'gpt-5.5', reasoningEffort: 'ultra' })
    });
    assert.equal(response.status, 400);
    assert.equal(calls, 0);
  } finally {
    await bridge.close();
  }
});

test('AI bridge rejects remote browser origins and concurrent model calls', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let release;
  let started;
  const startedPromise = new Promise(resolve => { started = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const bridge = createAiBridge({ port: 0, narrate: async () => {
    started();
    await gate;
    return { backend: 'test', model: 'fixture', draft: makeDraft(), latencyMs: 1, usage: null, responseId: null };
  } });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const localFileOrigin = await fetch(`${baseUrl}/health`, { headers: { origin: 'null' } });
    assert.equal(localFileOrigin.status, 200);
    assert.equal(localFileOrigin.headers.get('access-control-allow-origin'), 'null');

    const forbidden = await fetch(`${baseUrl}/health`, { headers: { origin: 'https://example.com' } });
    assert.equal(forbidden.status, 403);

    const first = fetch(`${baseUrl}/narrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping' })
    });
    await startedPromise;
    const second = await fetch(`${baseUrl}/narrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping' })
    });
    assert.equal(second.status, 429);
    release();
    assert.equal((await first).status, 200);
  } finally {
    release();
    await bridge.close();
  }
});

test('Action Adjudicator endpoint calls the model once, validates schema, and records Task audit fields', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  let received;
  const validAssessment = {
    status: 'allowed',
    normalizedIntent: { action: 'observe', execution: 'execute' },
    targetRefs: [],
    requiredFacts: [],
    satisfiedFacts: [],
    missingFacts: [],
    authoritativeEvidence: [],
    allowedOutcomeScope: ['describe observation'],
    forbiddenOutcomeClaims: ['state change'],
    reason: 'No state change is requested.'
  };
  const bridge = createAiBridge({
    port: 0,
    adjudicate: async (request, generation) => {
      calls += 1;
      received = { request, generation };
      return { assessment: validAssessment, model: generation.model, reasoningEffort: generation.reasoningEffort, latencyMs: 17, usage: { total_tokens: 9 } };
    }
  });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  const request = {
    contractVersion: 1,
    transactionId: 'tx:assessment',
    task: {
      taskName: 'generateActionInfo',
      rawContent: { custom: 'Use world action policy.' },
      source: 'world-package',
      sourceRef: 'reports/ai-task-registry.json',
      sourceHash: 'sha256:task',
      taskVersion: '1',
      validationStatus: 'valid',
      diagnostics: []
    },
    playerAction: 'Look around',
    parsedIntent: { kind: 'free-action', rawText: 'Look around' },
    authoritativeContext: { entities: [{ id: 'input:player-action', kind: 'input' }] }
  };
  try {
    const response = await fetch(`${baseUrl}/gm/action-assessment`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ request })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(calls, 1);
    assert.equal(received.request.task.rawContent.custom, 'Use world action policy.');
    assert.deepEqual(result.assessment, validAssessment);
    assert.deepEqual({
      taskName: result.audit.taskName,
      taskSource: result.audit.taskSource,
      taskHash: result.audit.taskHash,
      transactionId: result.audit.transactionId,
      assessmentStatus: result.audit.assessmentStatus,
      enteredCheck: result.audit.enteredCheck,
      producedStateOps: result.audit.producedStateOps
    }, {
      taskName: 'generateActionInfo',
      taskSource: 'world-package',
      taskHash: 'sha256:task',
      transactionId: 'tx:assessment',
      assessmentStatus: 'allowed',
      enteredCheck: false,
      producedStateOps: false
    });
  } finally {
    await bridge.close();
  }
});

test('Action Adjudicator schema failure is recoverable and never returns a partial assessment', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const bridge = createAiBridge({ port: 0, adjudicate: async () => ({ assessment: { status: 'allowed' }, latencyMs: 1 }) });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/action-assessment`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        request: {
          contractVersion: 1,
          transactionId: 'tx:invalid',
          task: { taskName: 'generateActionInfo', rawContent: {}, source: 'framework-fallback', sourceHash: 'hash', validationStatus: 'valid' },
          playerAction: 'Do something',
          authoritativeContext: { entities: [] }
        }
      })
    });
    const result = await response.json();
    assert.equal(response.status, 422);
    assert.match(result.error, /invalid ActionAssessment/);
    assert.equal(Object.hasOwn(result, 'assessment'), false);
  } finally {
    await bridge.close();
  }
});
