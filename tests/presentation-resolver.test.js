const test = require('node:test');
const assert = require('node:assert/strict');
const presentation = require('../src/runtime/presentation-resolver.js');

test('world visual resolver supports flat and V36 geography images with normalized focus', () => {
  assert.deepEqual(presentation.worldVisual({ imageUrl: 'https://example.test/legacy.jpg', imageFocus: '25% 75%' }), { url: 'https://example.test/legacy.jpg', focus: '25% 75%' });
  assert.deepEqual(presentation.worldVisual({ images: { map: { imageUrl: 'https://example.test/region.jpg', focus: { x: 120, y: -5 } } } }, { kind: 'region' }), { url: 'https://example.test/region.jpg', focus: '100% 0%' });
  assert.deepEqual(presentation.worldVisual({ images: { establishingShot: { imageUrl: 'https://example.test/place.jpg', crop: { focus: { x: 41, y: 68 } } } } }, { kind: 'area' }), { url: 'https://example.test/place.jpg', focus: '41% 68%' });
  assert.deepEqual(presentation.worldVisual({ images: { map: 'bad' } }, { kind: 'region' }), { url: '', focus: '50% 50%' });
});

test('Actor portrait resolves from the ordinary world presentation catalog', () => {
  const actor = { instanceId: 'actor:finnea:1', templateId: 'npc:finnea', name: 'Finnea Tethlar' };
  const context = { world: { art: { characters: [{ id: 'npc:finnea', url: 'https://example.test/finnea.jpg', focus: '38% 22%' }] } } };
  assert.deepEqual(presentation.actorPortrait(actor, context), { url: 'https://example.test/finnea.jpg', focus: '38% 22%' });
  assert.equal(Object.hasOwn(actor, 'portraitUrl'), false);
});

test('Actor portrait resolves from its stable world template while labels remain presentation-only', () => {
  const actor = { instanceId: 'actor:finnea', templateId: 'npc:finnea', name: 'Finnea Tethlar' };
  const context = { storyStart: { locations: [{ areas: [{ sceneCharacters: [{ id: 'npc:finnea', name: 'Finnea Tethlar', portraitUrl: 'https://example.test/finnea.jpg', portraitFocus: { x: 40, y: 20 } }] }] }] } };
  assert.deepEqual(presentation.actorPortrait(actor, context), { url: 'https://example.test/finnea.jpg', focus: '40% 20%' });
  assert.deepEqual(presentation.actorLabels(actor), { full: 'Finnea Tethlar', compact: 'Finnea' });
  assert.deepEqual(presentation.actorLabels({ name: 'Nadra Solven' }), { full: 'Nadra Solven', compact: 'Nadra' });
  assert.deepEqual(presentation.actorLabels({ name: '张无忌' }), { full: '张无忌', compact: '张无忌' });
  assert.deepEqual(presentation.actorLabels({ name: 'The Brass Embassy' }), { full: 'The Brass Embassy', compact: 'The Brass Embassy' });
});

test('Resource registry is semantic, dynamic, and stable without mutating resources', () => {
  const tarnish = { id: 'resource:tarnish', name: 'Tarnish', current: 2, max: 8 };
  const before = structuredClone(tarnish);
  assert.equal(presentation.resourcePresentation({ id: 'health', name: 'Health' }).family, 'health');
  assert.equal(presentation.resourcePresentation({ id: 'mana', name: 'Mana' }).family, 'mana');
  assert.equal(presentation.resourcePresentation({ id: 'stamina', name: 'Stamina' }).family, 'stamina');
  assert.equal(presentation.resourcePresentation(tarnish).family, 'corruption');
  assert.deepEqual(tarnish, before);
  const first = presentation.resourcePresentation({ id: 'resource:odd-one', name: 'Odd One' });
  assert.deepEqual(first, presentation.resourcePresentation({ id: 'resource:odd-one', name: 'Odd One' }));
  assert.notEqual(first.family, presentation.resourcePresentation({ id: 'resource:odd-two', name: 'Odd Two' }).family);
});
