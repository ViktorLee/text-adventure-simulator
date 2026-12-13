const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const presentation = require('../src/runtime/presentation-resolver.js');

const app = fs.readFileSync(require.resolve('../src/app.js'), 'utf8');
function source(name) {
  const start = app.indexOf('  function ' + name + '(');
  assert.ok(start >= 0, name);
  return app.slice(start, app.indexOf('\n  }', start + 1) + 4);
}
function element() {
  return {
    dataset: {}, children: [], style: { setProperty() {} },
    get textContent() { return this.children.map(child => child.textContent).join(''); },
    set textContent(value) { this.children = [{ textContent: String(value) }]; },
    replaceChildren(...children) { this.children = children; },
    append(...children) { this.children.push(...children); },
    toggleAttribute() {}
  };
}
function harness(characters = []) {
  const world = { id: 'first-world', title: 'First world', description: 'A public frontier setting.' };
  const context = vm.createContext({
    document: { createElement: element, createTextNode: text => ({ textContent: text }) },
    activeSession: { player: { name: 'Player' } }, mainMenu: { hidden: true },
    sessionRuntimeContext: () => ({ world: {} }), currentSetupWorld: () => world,
    uiSelectors: { actorId: actor => actor.id, visibleCharacters: () => characters, partyMembers: () => [],
      findCharacter: (_session, id) => characters.find(actor => actor.id === id),
      world: () => world, sessionId: () => 'session-1' },
    characterThemeColor: () => '#ffffff', TextAdventurePresentationResolver: presentation,
    displayTranslationJob: { world }, textTranslationTail: Promise.resolve(),
    translatedBatches: [], translateDisplayBatch: payload => { context.translatedBatches.push(payload); return payload; }
  });
  vm.runInContext(['escapeNarrativeToken', 'narrativeCharacters', 'narrativeActorNames', 'setNarrativeText', 'referenceDisplayText', 'queueTextTranslation'].map(source).join('\n'), context);
  return { context, world };
}

test('narrative short names and aliases retain their own translation source and shared identity', () => {
  const { context } = harness([
    { id: 'veska', name: 'Veska Blackthorn' },
    { id: 'garran', name: 'Garran Stone' },
    { id: 'colm', name: 'Colm Reed', aliases: ['Old Reed'] }
  ]);
  const node = element();
  context.setNarrativeText(node, 'Veska朝Garran点头。Colm与Old Reed指同一人；Colmar走开。');
  assert.equal(node.textContent, 'Veska朝Garran点头。Colm与Old Reed指同一人；Colmar走开。');
  const names = node.children.filter(child => child.className === 'narrative-character');
  assert.deepEqual(names.map(child => [child.textContent, child.dataset.characterId, child.dataset.displayLookupSource]), [
    ['Veska', 'veska', undefined], ['Garran', 'garran', undefined],
    ['Colm', 'colm', undefined], ['Old Reed', 'colm', undefined]
  ]);
});

test('shared actor short names stay unbound while full names remain identifiable', () => {
  const { context } = harness([{ id: 'one', name: 'Veska Blackthorn' }, { id: 'two', name: 'Veska Dawn' }]);
  const node = element();
  context.setNarrativeText(node, 'Veska meets Veska Dawn.');
  const names = node.children.filter(child => child.className === 'narrative-character');
  assert.deepEqual(names.map(child => [child.textContent, child.dataset.characterId]), [['Veska Dawn', 'two']]);
  assert.equal(node.textContent, 'Veska meets Veska Dawn.');
});

test('party and epithet identities preserve source forms of address', () => {
  const { context } = harness([{ id: 'iliora', name: 'Iliora the Veiled' }]);
  context.uiSelectors.partyMembers = () => [{ id: 'vesna', name: 'Vesna Calloway' }];
  const node = element();
  context.setNarrativeText(node, 'Vesna说完。Iliora抬起下颌。队伍 · Vesna Calloway');
  const names = node.children.filter(child => child.className === 'narrative-character');
  assert.deepEqual(names.map(child => [child.textContent, child.dataset.characterId, child.dataset.displayLookupSource]), [
    ['Vesna', 'vesna', undefined], ['Iliora', 'iliora', undefined], ['Vesna Calloway', 'vesna', undefined]
  ]);
  context.uiSelectors.partyMembers = () => [{ id: 'other', name: 'Iliora the Elder' }];
  context.setNarrativeText(node, 'Iliora抬起下颌。');
  assert.equal(node.children.some(child => child.className === 'narrative-character'), false);
});

test('queued translation captures public context from its scope before a world switch', async () => {
  const { context, world } = harness();
  let release;
  context.textTranslationTail = new Promise(resolve => { release = resolve; });
  const pending = context.queueTextTranslation({ scope: 'world:first-world:session:session-1', language: 'zh-CN', entries: [] });
  world.title = 'Changed after queueing';
  context.displayTranslationJob = { world: { id: 'another-world', title: 'Another world' } };
  release();
  const payload = await pending;
  assert.deepEqual({ ...payload.publicContext }, { title: 'First world', description: 'A public frontier setting.' });
  assert.equal(Object.hasOwn(payload, 'scope'), false);
  const unmatched = await context.queueTextTranslation({ scope: 'world:unknown', entries: [] });
  assert.equal(Object.hasOwn(unmatched, 'publicContext'), false);
});

test('production V2 selectors include a companion in narrative identity lookup', () => {
  const { context } = harness();
  context.uiSelectors = require('../src/runtime/ui-selectors.js');
  context.activeSession = {
    format: 'tas-session', formatVersion: 2, sessionId: 'identity-test',
    player: { name: 'Player' },
    actorInstances: [{ instanceId: 'vesna', name: 'Vesna Calloway', presence: 'present', locationId: 'tower', areaId: 'pit' }],
    party: { memberActorIds: ['vesna'] }, scene: { actorInstanceIds: ['vesna'] },
    locationState: { currentLocationId: 'tower', currentAreaId: 'pit' }
  };
  assert.equal(context.uiSelectors.visibleCharacters(context.activeSession).some(actor => actor.instanceId === 'vesna'), false);
  const node = element();
  context.setNarrativeText(node, 'Vesna说完便停下来。');
  const name = node.children.find(child => child.className === 'narrative-character');
  assert.equal(name.dataset.characterId, 'vesna');
  assert.equal(name.dataset.displayLookupSource, undefined);
});

test('character card hover reads full-name translation and updates after cache completion', () => {
  const label = { removeAttribute() {} };
  const name = { textContent: '' };
  const card = { dataset: { fullName: 'Iliora the Veiled', characterId: 'iliora' }, removeAttribute() {} };
  const preview = { dataset: { characterId: 'iliora' } };
  let translated = 'Iliora the Veiled';
  const requests = [];
  const context = vm.createContext({
    $$: () => [card], $: selector => selector === '#characterHoverCard' ? preview : selector === 'strong' ? name : label,
    displayTranslationEnabled: () => true, displayWorldScope: () => 'world:test',
    activeReadingLanguage: () => 'zh-CN',
    displayTranslationService: {
      lookup: request => { requests.push(request); return translated; },
      peek: () => translated
    }
  });
  vm.runInContext(source('refreshCharacterCardTitles'), context);
  context.refreshCharacterCardTitles(true);
  assert.equal(requests[0].source, 'Iliora the Veiled');
  translated = '蒙面者伊莉奥拉';
  context.refreshCharacterCardTitles();
  assert.equal(name.textContent, '蒙面者伊莉奥拉');
  context.displayTranslationEnabled = () => false;
  context.refreshCharacterCardTitles();
  assert.equal(name.textContent, 'Iliora the Veiled');
});

test('profile wraps between translated epithet and personal name, never inside the name', () => {
  const node = element();
  node.dataset = { fullName: 'Iliora the Veiled', shortName: 'Iliora' };
  const context = vm.createContext({
    $: () => node, document: { createElement: element },
    displayTranslationEnabled: () => true, displayWorldScope: () => 'world:test', activeReadingLanguage: () => 'zh-CN',
    displayTranslationService: { peek: ({ source }) => source === 'Iliora' ? '伊莉奥拉' : '蒙面者伊莉奥拉' }
  });
  vm.runInContext(source('refreshProfileName'), context);
  context.refreshProfileName();
  assert.deepEqual(node.children.map(child => child.textContent), ['蒙面者', '伊莉奥拉']);
  assert.equal(node.textContent, '蒙面者伊莉奥拉');
});
