const test = require('node:test');
const assert = require('node:assert/strict');
const localization = require('../src/runtime/localization-runtime.js');

test('localization cache is isolated by source hash and target language', () => {
  assert.equal(localization.cacheKey('hash-a', 'zh-CN'), 'tas-localization-overlay:hash-a:zh-cn');
  assert.notEqual(localization.cacheKey('hash-a', 'zh-CN'), localization.cacheKey('hash-b', 'zh-CN'));
  assert.notEqual(localization.cacheKey('hash-a', 'zh-CN'), localization.cacheKey('hash-a', 'en'));
});

test('deterministic terminology normalization touches narrative fields only', () => {
  const input = { id: 'actor:Silver Guard', entityId: 'location:Silver', groundingRefs: ['Silver Guard'], blocks: [{ type: 'narration', text: 'Silver Guard reached Silver Harbor with Silver.' }], title: 'Silver Guard' };
  const terminology = [{ source: 'Silver Guard', aliases: ['The Silver Guard'], canonical: '银卫' }, { source: 'Silver Harbor', canonical: '银港' }];
  const output = localization.normalizeNarrativeFields(input, terminology);
  assert.equal(output.blocks[0].text, '银卫 reached 银港 with Silver.');
  assert.equal(output.title, '银卫');
  assert.equal(output.id, input.id);
  assert.equal(output.entityId, input.entityId);
  assert.deepEqual(output.groundingRefs, input.groundingRefs);
});

test('overlay preserves aliases and canonical names separately', () => {
  const overlay = localization.createOverlay({ sourceHash: 'hash', sourceLanguage: 'en', targetLanguage: 'zh-CN', terminology: { Alice: { aliases: ['Lady Alice'], canonical: '爱丽丝' } } });
  assert.deepEqual(overlay.terminology[0], { source: 'Alice', aliases: ['Alice', 'Lady Alice'], canonical: '爱丽丝' });
});
