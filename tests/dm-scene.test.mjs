import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runDmTurn } from '../scripts/dm-director.mjs';

const require = createRequire(import.meta.url);
const { createBrowserSession } = require('./e2e/fixtures.cjs');
const legacy = '店主点头。';

async function finish(fields, displayLanguage) {
  const session = createBrowserSession({ runtimeV2: true });
  session.settings.narrativeLanguage = 'fr';
  if (displayLanguage) session.settings.primaryDisplayLanguage = displayLanguage;
  else delete session.settings.primaryDisplayLanguage;

  const input = { session, action: '我向店主问好。', transactionId: 'tx:dm-scene' };
  const value = { kind: 'finish', presentation: legacy, ...fields };
  const before = structuredClone({ input, value });
  let calls = 0;
  const generated = await runDmTurn(input, async messages => {
    assert.equal(++calls, 1);
    const request = JSON.parse(messages.at(-1).content);
    assert.equal(request.outputLanguage, displayLanguage ?? 'fr');
    return { value, model: 'test-model', backend: 'codex', usage: { total_tokens: 4 }, latencyMs: 1 };
  });
  assert.equal(calls, 1);
  assert.deepEqual({ input, value }, before);
  return generated;
}

test('one greeting uses the display language and exposes only visible scene fields', async () => {
  const { decision, presentation } = await finish({
    privateNotes: 'hidden motive',
    scene: {
      beats: [' 店主抬头。 ', '他问你要喝什么。'],
      stop: ' 等你回答。 ',
      secrets: { plan: 'hidden ambush' },
      actions: [{ type: 'effects', reason: 'hidden change' }]
    }
  }, 'zh-TW');
  const scene = { beats: ['店主抬头。', '他问你要喝什么。'], stop: '等你回答。' };
  const reason = scene.beats.join('\n');
  assert.deepEqual(decision, { actions: [], reason, scene });
  assert.equal(presentation, reason);
});

test('legacy finishes and malformed scenes retain the legacy presentation', async () => {
  for (const fields of [
    {},
    { scene: { beats: [], stop: '停' } },
    { scene: { beats: ['问好'] } },
    { scene: { beats: ['问好', { private: 'secret' }], stop: '停' } },
    { scene: { beats: ['问好'], stop: '  ' } }
  ]) {
    const { decision, presentation } = await finish(fields);
    assert.deepEqual(decision, { actions: [], reason: legacy }, JSON.stringify(fields));
    assert.equal(presentation, legacy);
  }
});

test('optional social context stays out of presentation and never crowds out a valid scene', async () => {
  const scene = { beats: ['店主答应了。'], stop: '答话后' };
  const context = '🌱'.repeat(180);
  const { decision, presentation } = await finish({ scene: { ...scene, context } });
  assert.equal(decision.scene.context, context);
  assert.equal(presentation, scene.beats[0]);
  for (const invalid of [context + '。', { reason:'private' }, ['unknown'], '  ', null]) {
    assert.deepEqual((await finish({scene:{...scene, context:invalid}})).decision.scene, scene);
  }
  const full = { beats:['茶'.repeat(1799)], stop:'停' };
  assert.deepEqual((await finish({scene:{...full, context:'。'}})).decision.scene, full);
});

test('scene accepts 12 beats and 1800 Unicode code points including stop, with no truncation', async () => {
  const beats = [...Array(11).fill('雨'), '🌧'.repeat(1788)];
  const scene = { beats, stop: '停' };
  assert.deepEqual((await finish({ scene })).decision.scene, scene);

  for (const invalid of [
    { beats, stop: '停下' },
    { beats: Array(13).fill('雨'), stop: '停' }
  ]) {
    const { decision, presentation } = await finish({ scene: invalid });
    assert.deepEqual(decision, { actions: [], reason: legacy });
    assert.equal(presentation, legacy);
  }
});
