const test = require('node:test');
const assert = require('node:assert/strict');

function makeDraft() {
  return {
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: '诺岚走到药摊前，付钱收好药膏。' }],
    evidence: { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] }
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
