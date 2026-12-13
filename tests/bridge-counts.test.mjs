import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import { createAiBridge } from '../scripts/ai-bridge.mjs';

async function request(bridge, url, body) {
  const req = Object.assign(Readable.from(body ? [JSON.stringify(body)] : []), {
    method: body ? 'POST' : 'GET', headers: { 'x-tas-turn': 'fixture:opening:0' }, url
  });
  const res = new EventEmitter();
  res.writeHead = status => { res.status = status; };
  res.end = data => {
    res.body = JSON.parse(data);
    res.writableFinished = true;
    res.emit('close');
  };
  await bridge.server.listeners('request')[0](req, res);
  return res.body;
}

const brief = {
  targetCharacters: '100', previousTail: '入夜。', playerAction: '观察', stopCondition: '停笔',
  scene: { mode: 'opening', location: '门前' }, foregroundCharacters: [{ id: 'p', name: '林' }],
  requiredFacts: [], forbiddenFacts: [],
  scenePolicy: { playerId: 'p', currentCharacterIds: [], allowedEnterCharacterIds: [], allowedLeaveCharacterIds: [] }
};
const turnPlan = { contractVersion: 1, id: 'test', turn: 0, kind: 'opening', narrativeBrief: brief };
const invalid = {
  draft: { blocks: [] }, latencyMs: 4,
  usage: { input_tokens: 6, output_tokens: 3, cached_input_tokens: 4, reasoning_tokens: 2 }
};

for (const route of ['/gm/turn', '/narrate']) {
  test(route + ' counts the rejected attempt once when regeneration succeeds', async () => {
    const replies = [invalid, {
      draft: {
        blocks: [{ id: 'b', type: 'narration', text: '风吹过门前。', characterActions: [] }],
        sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }, evidence: {}
      },
      latencyMs: 16, usage: { total_tokens: 11, prompt_tokens: 8, completion_tokens: 3 }
    }];
    const bridge = createAiBridge({ narrate: async () => replies.shift() });
    const result = await request(bridge, route, route === '/gm/turn' ? { turnPlan } : { brief });
    assert.equal(result.fallbackUsed, false);
    const u = await request(bridge, '/usage');
    if (route === '/gm/turn') {
      assert.equal(u.turns[0].total, 20);
      assert.equal(u.turns[0].ms, 20);
      assert.deepEqual(u.turns[0].calls.map(c => [c.stage, c.status]), [['writer','invalid'],['regenerate','returned']]);
    } else assert.deepEqual(u.turns, []);
    assert.deepEqual([u.requests, u.successfulRequests, u.modelAttempts], [1, 1, 2]);
    assert.deepEqual([u.failedModelAttempts, u.successfulModelAttempts, u.recoveredModelAttempts], [1, 1, 1]);
    assert.deepEqual([u.totalTokens, u.lastRequest.tokens, u.totalModelLatencyMs, u.averageLatencyMs], [20, 20, 20, 10]);
  });
}

test('local fallback does not recover either rejected attempt', async () => {
  const bridge = createAiBridge({ narrate: async () => invalid });
  assert.equal((await request(bridge, '/narrate', { brief })).fallbackUsed, true);
  const u = bridge.usage;
  assert.deepEqual([u.successfulRequests, u.failedModelAttempts, u.recoveredModelAttempts, u.totalTokens], [1, 2, 0, 18]);
});

test('failed state trigger retains provider usage and latency', async () => {
  const bridge = createAiBridge({ assessStateTrigger: async () => {
    throw Object.assign(new Error('fixture'), {
      generationResult: { latencyMs: 7, usage: { prompt_tokens: 5, completion_tokens: 3 } }
    });
  } });
  await request(bridge, '/gm/state-trigger-assessment', { conditions: [] });
  const u = bridge.usage;
  assert.deepEqual([u.failedRequests, u.failedModelAttempts, u.totalTokens, u.averageLatencyMs], [1, 1, 8, 7]);
  assert.equal(u.turns[0].calls[0].status, 'failed');
  assert.equal(u.turns[0].total, 8);
});
