import test from 'node:test';
import assert from 'node:assert/strict';
import { agentPlatformUsage, buildCodexCliArgs, chatUsage, parseCodexOutput } from '../scripts/ai-narrative-smoke.mjs';

const turn = usage => JSON.stringify({ type: 'turn.completed', usage });
const message = text => JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text } });

test('Codex returns the final answer and sums turns without counting subsets twice', () => {
  assert.ok(buildCodexCliArgs('.', {}).includes('--json'));
  const answer = '{"answer":"完成"}';
  const stream = [
    message('progress'),
    turn({ input_tokens: 10, cached_input_tokens: 3, output_tokens: 6, reasoning_output_tokens: 2 }),
    '{"type":"item.completed","item":{"type":"reasoning","text":"private"}}',
    message(answer),
    turn({ input_tokens: 8, cached_input_tokens: 4, output_tokens: 5, reasoning_output_tokens: 1 })
  ].join('\r\n');
  assert.deepEqual(parseCodexOutput(stream, 'tokens used\n99'), {
    stdout: answer,
    usage: { input_tokens: 18, cached_input_tokens: 7, output_tokens: 11, reasoning_output_tokens: 3, total_tokens: 29 }
  });
});

test('legacy output survives and missing counts stay unknown', () => {
  const plain = 'answer\n{"value":1}';
  assert.deepEqual(parseCodexOutput(plain, 'tokens used\n1,234'), { stdout: plain, usage: { total_tokens: 1234 } });
  assert.equal(parseCodexOutput(plain).usage, null);
  const stream = [turn({ input_tokens: 0, cached_input_tokens: 0 }), turn({ input_tokens: 2 })].join('\n');
  assert.deepEqual(parseCodexOutput(stream), { stdout: '', usage: { input_tokens: 2 } });
});

test('failed and malformed events reject without revealing their contents', () => {
  for (const line of ['{"type":"turn.failed","error":"private"}', '{"type":"error","message":"private"}', '{"type":"item.completed","private"']) {
    assert.throws(() => parseCodexOutput(message('partial') + '\n' + line), error =>
      Boolean(error.publicCode) && !String(error).includes('private') && !error.publicDetail.includes('private'));
  }
});

test('provider totals retain cached and reasoning breakdowns when available', () => {
  const common = { input_tokens: 7, cached_input_tokens: 0, output_tokens: 16, reasoning_output_tokens: 5, total_tokens: 23 };
  assert.deepEqual(agentPlatformUsage({ promptTokenCount: 7, cachedContentTokenCount: 0, candidatesTokenCount: 11, thoughtsTokenCount: 5, totalTokenCount: 23 }),
    { ...common, prompt_tokens: 7, completion_tokens: 11 });
  assert.deepEqual(chatUsage({ prompt_tokens: 7, completion_tokens: 16, prompt_tokens_details: { cached_tokens: 0 }, completion_tokens_details: { reasoning_tokens: 5 }, total_tokens: 23 }),
    { ...common, prompt_tokens: 7, completion_tokens: 16 });
  assert.deepEqual(agentPlatformUsage({ totalTokenCount: 9, thoughtsTokenCount: null }), { total_tokens: 9 });
});
