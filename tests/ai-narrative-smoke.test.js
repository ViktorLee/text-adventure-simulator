const test = require('node:test');
const assert = require('node:assert/strict');

test('AI smoke scenarios build bounded narrator messages', async () => {
  const { buildCodexPrompt, buildMessages, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  for (const scenario of Object.values(scenarios)) {
    const messages = buildMessages(scenario);
    assert.equal(messages.length, 2);
    assert.equal(messages[0].role, 'system');
    assert.equal(messages[1].role, 'user');
    assert.ok(messages[1].content.includes(scenario.playerAction));
    assert.ok(messages[1].content.includes(scenario.stopCondition));
    const codexPrompt = buildCodexPrompt(scenario);
    assert.ok(codexPrompt.includes('不要调用工具'));
    assert.ok(codexPrompt.includes(scenario.playerAction));
  }
});

test('AI smoke response parser accepts fenced JSON and validates evidence', async () => {
  const { parseNarrativeResponse, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const scenario = scenarios.shopping;
  const draft = {
    blocks: [{ id: 'b1', type: 'narration', text: '诺岚走到药摊前，买下药膏。' }],
    evidence: { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] }
  };
  const parsed = parseNarrativeResponse('```json\n' + JSON.stringify(draft) + '\n```');
  assert.deepEqual(validateNarrativeDraft(parsed, scenario), draft);
});

test('AI smoke validator rejects unavailable dialogue speakers', async () => {
  const { scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const draft = {
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'stranger', text: '跟我走。' }],
    evidence: { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] }
  };
  assert.throws(() => validateNarrativeDraft(draft, scenarios.shopping), /unavailable speaker/);
});

test('AI smoke renderer keeps dialogue attribution grammatical', async () => {
  const { renderDraft, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const scenario = scenarios.shopping;
  const concise = { blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'vendor', delivery: '小声', text: '四枚铜叶。' }] };
  const overfilled = { blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'vendor', delivery: '确认凉意后，随口招呼', text: '四枚铜叶。' }] };
  assert.equal(renderDraft(concise, scenario), '药摊摊主小声地说“四枚铜叶。”');
  assert.equal(renderDraft(overfilled, scenario), '药摊摊主说“四枚铜叶。”');
});

test('Codex model options enforce each model reasoning range', async () => {
  const { resolveCodexGenerationOptions } = await import('../scripts/ai-narrative-smoke.mjs');
  assert.deepEqual(resolveCodexGenerationOptions({ model: 'gpt-5.6-luna', reasoningEffort: 'max' }), {
    model: 'gpt-5.6-luna',
    reasoningEffort: 'max'
  });
  assert.throws(
    () => resolveCodexGenerationOptions({ model: 'gpt-5.5', reasoningEffort: 'ultra' }),
    /not supported/
  );
  assert.throws(
    () => resolveCodexGenerationOptions({ model: 'gpt-6-fictional', reasoningEffort: 'low' }),
    /Unsupported Codex model/
  );
});
