const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

const app = fs.readFileSync(require.resolve('../src/app.js'), 'utf8');
function source(name) {
  const start = app.indexOf('  function ' + name + '(');
  assert.ok(start >= 0, name);
  const end = app.indexOf('\n  function ', start + 1);
  return app.slice(start, end);
}

function harness() {
  let focusCount = 0;
  function node() {
    const classes = new Set();
    return {
      dataset: {}, children: [], hidden: false, textContent: '', style: {},
      classList: { add: value => classes.add(value), contains: value => classes.has(value), toggle(value, enabled) { enabled ? classes.add(value) : classes.delete(value); } },
      setAttribute() {}, addEventListener() {}, focus() { focusCount++; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      selectors: new Map()
    };
  }
  const root = node();
  const $ = (selector, parent = root) => {
    if (selector === '.scene-art' || selector === '.scene-status > span') return null;
    if (!parent.selectors.has(selector)) parent.selectors.set(selector, node());
    return parent.selectors.get(selector);
  };
  const tabButtons = ['stats', 'inventory'].map(tab => Object.assign(node(), { dataset: { tab } }));
  tabButtons[0].classList.add('active');
  const $$ = selector => selector === '[data-tabs="character"] button' ? tabButtons : [];
  const player = { id: 'player', name: 'Player', resources: [
    { id: 'hp', name: 'Health', current: 10, max: 10 },
    { id: 'mp', name: 'Mana', current: 8, max: 8 }
  ], inventory: [], equipment: [] };
  const session = { player, scene: {}, world: {}, area: {} };
  const profiles = [];
  const context = vm.createContext({
    activeSession: session, activeProfileCharacterId: 'player', activeInventoryPage: 'inventory', activeInventorySlotFilter: '',
    PLAYER_ID: 'player', quickSheet: node(), mapCanvas: node(), storyStage: node(),
    document: { body: Object.assign(node(), { dataset: { runtime: 'world' } }), createElement: node },
    $, $$, libraryText: en => en, t: (_key, fallback) => fallback,
    uiSelectors: {
      actorId: actor => actor?.id, player: current => current.player,
      findCharacter: (current, id) => id === current.player.id ? current.player : current.npc,
      view: current => current, turn: () => 1
    },
    sessionLocationHierarchy: () => ({ location: {} }), sessionSceneLabel: () => 'Area',
    renderActiveThreads() {}, renderActiveSessionParty() {}, renderSceneCast() {},
    currentSessionMapNodeId: () => '', renderMapDetail() {},
    renderCharacterProfile: id => profiles.push(id),
    sessionRuntimeContext: () => ({}),
    hasCharacterField: (entry, key) => entry?.[key] !== undefined && entry[key] !== null,
    characterResourceClass: () => 'resource', characterResourceColor: () => '',
    applyResourceMeterIcon() {}, referenceDisplayText: (element, value) => { element.textContent = value; },
    displayTranslationView: null, escapeLibraryHtml: value => value,
    appendCompactSection() {},
    createInventoryItemEntry: entry => Object.assign(node(), { textContent: entry.name + ' ×' + entry.quantity }),
    appendCharacterSection: (host, _title, nodes) => host.append(...nodes)
  });
  // Exercise the production refresh, tab, resource and inventory renderers. Leaf
  // portrait and item decoration stay outside this state synchronization fixture.
  vm.runInContext(['createResourceMeterRow', 'renderPlayerStats', 'renderPlayerInventory',
    'renderCharacterTab', 'openQuickSheet', 'refreshPreparedSessionLocationPresentation'].map(source).join('\n'), context);
  // This selector depends on the active class updated by the real tab renderer.
  const originalQuery = context.$;
  context.$ = (selector, parent) => selector === '[data-tabs="character"] button.active'
    ? tabButtons.find(button => button.classList.contains('active')) : originalQuery(selector, parent);
  $('#characterPanel').classList.add('is-open');
  return { context, session, $, profiles, focusCount: () => focusCount };
}

test('committed resource and inventory changes refresh an open profile without changing its tab', () => {
  const h = harness();
  h.context.renderCharacterTab('stats');
  const values = () => h.$('#profileResourceSummary').children.map(row => h.$('b', row).textContent);
  assert.deepEqual(values(), ['10 / 10', '8 / 8']);
  h.session.player = { ...h.session.player, resources: [
    { id: 'hp', name: 'Health', current: 6, max: 10 }, { id: 'mp', name: 'Mana', current: 3, max: 8 }
  ] };
  h.context.refreshPreparedSessionLocationPresentation(h.session);
  assert.deepEqual(values(), ['6 / 10', '3 / 8']);
  h.context.renderCharacterTab('inventory');
  h.session.player.inventory = [{ stackId: 'stack:key', name: 'Brass key', quantity: 2 }];
  h.context.refreshPreparedSessionLocationPresentation(h.session);
  const content = h.$('#characterTabContent');
  assert.equal(content.children[1].children[0].textContent, 'Brass key ×2');
  assert.equal(h.context.$('[data-tabs="character"] button.active').dataset.tab, 'inventory');
  assert.deepEqual(h.profiles, ['player', 'player']);
});

test('open quick sheet refreshes its recorded actor and collection without moving focus', () => {
  const h = harness();
  h.session.npc = { id: 'npc', name: 'Companion', inventory: [{ name: 'Torch', quantity: 1 }] };
  h.context.openQuickSheet('items', 'npc');
  assert.equal(h.focusCount(), 1);
  h.session.npc.inventory = [{ name: 'Torch', quantity: 3 }];
  h.context.refreshPreparedSessionLocationPresentation(h.session);
  const list = h.$('.game-entry-list', h.context.quickSheet);
  assert.equal(list.children[0].textContent, 'Torch ×3');
  assert.equal(h.context.quickSheet.dataset.characterId, 'npc');
  assert.equal(h.context.quickSheet.dataset.kind, 'items');
  assert.equal(h.focusCount(), 1);
  h.context.activeProfileCharacterId = 'npc';
  h.context.refreshPreparedSessionLocationPresentation(h.session);
  assert.equal(h.profiles.at(-1), 'npc');
});

test('R05 app staging sends reward templates with its current structural candidate and stages the assessment response', async () => {
  const start = app.indexOf('  async function stageTurnV2WithTriggers(');
  const end = app.indexOf('\n  async function runAiSmokeTest(', start);
  assert.ok(start >= 0 && end > start);
  const session = { revision: 7, player: { inventory: [] } };
  const transaction = {
    id: 'tx:quest-reward',
    stateTriggers: [{ id: 'trigger:reward' }],
    triggerQuestTemplates: { 'quest:delivery': { id: 'quest:delivery', rewards: [{ type: 'item', id: 'item:medal', quantity: 1 }] } },
    triggerItemTemplates: { 'item:medal': { id: 'item:medal', name: 'Guild medal' } },
    triggerNarrativeEventTemplates: {},
    triggerStoryStartTemplate: { id: 'start:guild' }
  };
  const result = { draft: { blocks: [{ id: 'b1', type: 'narration', text: 'The courier accepts the delivery.' }] } };
  const prepared = {
    candidateSession: { ...session, revision: 8 },
    acceptedBoundDraft: { blocks: [{ id: 'b1', type: 'narration', text: 'The courier accepts the delivery.' }] }
  };
  const request = { candidates: [{ id: 'quest:delivery:reward:0' }] };
  const response = { activatedRewardCandidateIds: ['quest:delivery:reward:0'] };
  const signal = new AbortController().signal;
  const facade = {};
  let collectorCalls = 0;
  let requestCalls = 0;
  let stageCalls = 0;
  const staged = { nextSession: { revision: 8 } };
  const stage = vm.runInNewContext('(' + app.slice(start, end).trim() + ')', {
    sessionRuntime: facade,
    window: { TextAdventureTriggerRuntime: { collectStateTriggerAssessment(input) {
      collectorCalls++;
      assert.equal(input.session, session);
      assert.equal(input.structuralSession, prepared.candidateSession);
      assert.equal(input.acceptedDraft, prepared.acceptedBoundDraft);
      assert.equal(input.triggers, transaction.stateTriggers);
      assert.equal(input.questTemplates, transaction.triggerQuestTemplates);
      assert.equal(input.itemTemplates, transaction.triggerItemTemplates);
      assert.equal(input.narrativeEventTemplates, transaction.triggerNarrativeEventTemplates);
      assert.equal(input.storyStartTemplate, transaction.triggerStoryStartTemplate);
      return { request };
    } } },
    gmRuntime: {
      prepareTurnV2Staging(tx, generated, live) {
        assert.equal(tx, transaction); assert.equal(generated, result); assert.equal(live, session);
        return prepared;
      },
      stageTurnV2(tx, generated, adapter, live, actualPrepared) {
        stageCalls++;
        assert.equal(tx, transaction); assert.equal(generated.draft, result.draft);
        assert.equal(generated.triggerSemanticResponse, response);
        assert.equal(adapter, facade); assert.equal(live, session); assert.equal(actualPrepared, prepared);
        return staged;
      }
    },
    requestGmStateTriggerAssessment: async (actualRequest, options) => {
      requestCalls++;
      assert.equal(actualRequest, request); assert.equal(options.signal, signal);
      return { assessment: response };
    }
  });
  assert.equal(await stage(transaction, result, session, signal), staged);
  assert.equal(collectorCalls, 1); assert.equal(requestCalls, 1); assert.equal(stageCalls, 1);
});
