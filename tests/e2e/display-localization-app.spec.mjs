import { test, expect } from '@playwright/test';
import localization from '../../src/runtime/display-localization.js';

const originalBackground = 'A patient traveller seeking the lost road.';
function worldFixture(description = 'Begin your journey beneath the old tower.', sourceHash = 'source-v1') {
  return {
    key: 'display-test', id: 'display-test', title: 'Display Test World', language: 'en',
    worldVersion: '1.0.0', sourceHash, description: 'A world for display tests.',
    storyStarts: [
      { id: 'tower', name: 'Tower Opening', description, playable: true, startLocationId: 'tower-place',
        locations: [{ id: 'tower-place', name: 'Old Tower', region: 'moor' }] },
      { id: 'harbor', name: 'Harbor Opening', description: 'Start near the quiet harbor.', playable: true, startLocationId: 'harbor-place',
        locations: [{ id: 'harbor-place', name: 'Quiet Harbor', region: 'moor' }] }
    ],
    premadeCharacters: [{ id: 'traveller', name: 'Brennan', race: 'Human', role: 'Paladin', background: originalBackground,
      attributes: { strength: 16, constitution: 11 }, inventory: [], traits: [], skills: [], abilities: [] }],
    gameModes: [], kinds: [], worldMap: { regions: [{ id: 'moor', name: 'Whitemoor', description: 'A land of old roads.' }] }
  };
}
const translations = {
  'Tower Opening': '高塔开场', 'Harbor Opening': '港口开场',
  'Begin your journey beneath the old tower.': '在古老的高塔下开始旅程。',
  'A changed opening at the tower.': '高塔开场的新说明。',
  'Start near the quiet harbor.': '从宁静的港口附近出发。',
  'Rowan': '奇塔瑞先锋突击兵', 'Brennan': '布伦南', [originalBackground]: '一位寻找失落道路的耐心旅人。'
};
async function mount(page, getWorld, batches, { fail = false, entries = [] } = {}) {
  const dictionary = new Map(entries.map(row => [row.id, row]));
  await page.route('**/library/worlds/*/translations', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { exists: dictionary.size > 0, entries: [...dictionary.values()] } });
    const body = route.request().postDataJSON();
    for (const row of body.entries || []) dictionary.set(row.id, row);
    for (const id of body.remove || []) dictionary.delete(id);
    return route.fulfill({ json: { ok: true } });
  });
  await page.route('**/library/worlds', route => route.fulfill({ json: { worlds: [getWorld()] } }));
  await page.route('**/library/worlds/display-test/setup', route => route.fulfill({ json: { world: getWorld() } }));
  await page.route('**/translate-display', async route => {
    const body = route.request().postDataJSON();
    batches.push(body);
    if (fail) return route.fulfill({ status: 503, json: { error: 'Fixture Auxiliary AI unavailable' } });
    await route.fulfill({ json: { translations: body.entries.map(entry => ({
      id: entry.id, text: translations[entry.source] || '译文：' + entry.source
    })) } });
  });
}
async function preparation(page) {
  await page.goto('/index.html');
  await page.locator('#enterGame').click();
  await expect(page.locator('#continueWorldSelection')).toBeEnabled();
  await page.locator('#continueWorldSelection').click();
  await page.locator('#continueLanguageSelection').click();
  await expect(page.locator('#storyStartDetail')).toBeVisible();
}
async function displaySettings(page) {
  await page.locator('#openPreparationSettings').click();
  await page.locator('[data-settings-tab="display"]').click();
}
test('Chinese opening display, search, original toggle and cache reload preserve source content', async ({ page }) => {
  const batches = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const world = worldFixture();
  const snapshot = JSON.stringify(world);
  await mount(page, () => world, batches);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await preparation(page);
  await expect(page.locator('#storyStartDetail h4')).toHaveText('高塔开场');
  await expect(page.locator('#storyStartDetail p').last()).toHaveText('在古老的高塔下开始旅程。');
  await expect(page.locator('#storyStartDetail h4')).toHaveAttribute('title', 'Tower Opening');
  await page.locator('#storyStartSearch').fill('港口');
  await expect(page.locator('#storyStartList [data-story-start]')).toHaveCount(1);
  await expect(page.locator('#storyStartList [data-story-start]')).toHaveAttribute('data-story-start', 'harbor');
  await page.locator('#storyStartSearch').fill('Tower');
  await expect(page.locator('#storyStartList [data-story-start]')).toHaveAttribute('data-story-start', 'tower');
  await page.locator('#storyStartSearch').fill('');
  await displaySettings(page);
  await page.locator('#displayTranslationSetting').uncheck();
  await expect(page.locator('#storyStartDetail h4')).toHaveText('Tower Opening');
  await page.locator('#displayTranslationSetting').check();
  await page.locator('button[data-close-settings]').first().click();
  await expect(page.locator('#storyStartDetail h4')).toHaveText('高塔开场');
  await expect(page.locator('#displayTranslationStatus')).not.toContainText('正在翻译');
  const count = batches.length;
  await preparation(page);
  await expect(page.locator('#storyStartDetail h4')).toHaveText('高塔开场');
  expect(batches.length).toBe(count);
  expect(JSON.stringify(world)).toBe(snapshot);
  expect(batches.every(batch => batch.language === 'zh-CN' && !batch.world && !batch.session)).toBe(true);
  expect(errors).toEqual([]);
  await page.screenshot({ path: '.cache/display-localization-preview.png', fullPage: true });
});
test('world update only retranslates changed fields and character display keeps source data', async ({ page }) => {
  const batches = [];
  let world = worldFixture();
  await mount(page, () => world, batches);
  await preparation(page);
  await expect(page.locator('#storyStartDetail h4')).toHaveText('高塔开场');
  await expect(page.locator('#storyStartDetail p').last()).toHaveText('在古老的高塔下开始旅程。');
  const before = batches.length;
  world = worldFixture('A changed opening at the tower.', 'source-v2');
  await preparation(page);
  await expect(page.locator('#storyStartDetail p').last()).toHaveText('高塔开场的新说明。');
  const newSources = batches.slice(before).flatMap(batch => batch.entries.map(entry => entry.source));
  expect(newSources).toContain('A changed opening at the tower.');
  expect(newSources).not.toContain('Tower Opening');
  expect(newSources).not.toContain('Start near the quiet harbor.');
  await page.locator('[data-preparation-tab="character"]').click();
  await expect(page.locator('#premadeCharacterList')).toContainText('布伦南');
  expect(world.premadeCharacters[0].background).toBe(originalBackground);
});
test('failed translation retains original and settings expose manual recovery', async ({ page }) => {
  const batches = [];
  await mount(page, () => worldFixture(), batches, { fail: true });
  await preparation(page);
  await displaySettings(page);
  await expect(page.locator('#displayTranslationStatus')).toContainText('部分内容暂时显示原文');
  await expect(page.locator('#storyStartDetail h4')).toHaveText('Tower Opening');
  const failedCount = batches.length;
  await page.waitForTimeout(400);
  expect(batches.length).toBe(failedCount);
  await page.locator('#retryDisplayTranslation').click();
  await expect.poll(() => batches.length).toBeGreaterThan(failedCount);
});

test('live player, generated actor and item display translate without rewriting session data', async ({ page }) => {
  const { default: runtime } = await import('../../src/session-runtime.js');
  const world = worldFixture();
  const character = {
    id: 'custom:traveller', name: 'Brennan', background: originalBackground, race: 'Human', role: 'Paladin',
    resources: [{ id: 'credits', name: 'credits', current: 500, max: 100000000 }, { id: 'energy', name: 'energy', current: 81, max: 81 }, { id: 'focus', name: 'focus', current: 69, max: 69 }, { id: 'health', name: 'health', current: 241, max: 241 }, { id: 'stamina', name: 'stamina', current: 73, max: 73 }],
    attributes: [{ id: 'strength', name: 'STRENGTH', value: 16 }, { id: 'presence', name: 'PRESENCE', value: 16 }],
    traits: [{ id: 'race:meta', name: 'META-HUMAN', category: 'Race' }, { id: 'trait:strength', name: 'Super Strength', category: 'Powersets', description: 'You possess immense strength.', effects: [{ name: 'strength', modifier: 3 }] }],
    items: [{ id: 'item:ashen-oath', name: 'Ashen Oath', quantity: 1, description: 'A blade recovered from the ruins.', category: 'Weapon' }]
  };
  const opening = {
    id: 'tower', name: 'Tower Opening', description: 'Begin your journey beneath the old tower.',
    locations: [{ id: 'tower-place', name: 'Old Tower', region: 'moor', areaId: 'gate', areaName: 'Gate',
      areas: [{ id: 'gate', name: 'Gate', summary: 'An old stone gate.', exits: [],
        sceneCharacters: [{ id: 'generated:guide', name: 'Rowan', summary: 'A guide created during this adventure.', source: 'session' }] }],
      sceneCharacters: [{ id: 'generated:guide', name: 'Rowan', summary: 'A guide created during this adventure.', source: 'session' }]
    }]
  };
  world.worldMap.locations = opening.locations;
  const legacy = runtime.createSession({ id: 'display-session', now: '2026-09-24T10:00:00.000Z', world, character, storyStart: opening });
  const { session } = runtime.migrateSessionV1ToV2(legacy, {
    timestamp: legacy.createdAt, sourceHash: 'display-session-fixture', knownAreaIds: ['gate'],
    sourceLanguage: 'en', narrativeLanguage: 'en', uiLanguage: 'zh-CN'
  });
  session.settings.primaryDisplayLanguage = 'zh-CN';
  session.player = runtime.materializePlayerV2(character, { timestamp: legacy.createdAt }).player;
  const { default: sessionV2 } = await import('../../src/runtime/session-v2.js');
  session.actorInstances = [{
    instanceId: 'generated:guide', templateId: '', name: 'Rowan', summary: 'A guide created during this adventure.',
    presence: 'present', locationId: session.locationState.currentLocationId, areaId: session.locationState.currentAreaId,
    capabilities: { canMove: true, canSpeak: true, canRespond: true }
  }];
  session.actorInstances[0].templateId = 'npc:guide';
  session.actorInstances[0].name = 'ROWAN';
  world.characterCreation = { categories: [{ id: 'powers', name: 'Powersets' }], traits: [{ id: 'race:meta', name: 'Meta-Human', category: 'Race' }, { id: 'trait:strength', name: 'Super Strength', description: 'You possess immense strength.' }] };
  session.canon.events.push({ id: 'visit:one', kind: 'location-visit', turn: 0, visitType: 'start', locationId: 'tower-place', arrivalAreaId: 'gate' });
  world.storyStarts[0].locations[0].sceneCharacters = [{ id: 'npc:guide', name: 'Rowan' }];
  world.questTemplates = { 'quest:storm': { id: 'quest:storm', title: 'Eye of the Storm', description: 'The original peaceful town.' } };
  session.quests = [{ id: 'quest:live', templateId: 'quest:storm', title: 'Eye of the Storm', status: 'active', steps: [], rewardApplied: false,
    mainObjective: 'Protect the people.', data: { questStatement: 'A city-wide emergency.', questLocation: 'Old Tower', questLocationId: 'tower-place' } }];
  session.narrative.records = [{ id: 'record:reference', turn: 0, kind: 'opening', action: '', text: '保持这句正文。',
    blocks: [{ id: 'block:guide', type: 'dialogue', speakerId: 'generated:guide', speakerInstanceId: 'generated:guide', text: '保持这句正文。', sourceLanguage: 'zh-CN' }],
    settlements: [{ kind: 'quest', heading: '任务已接受', quest: { ...session.quests[0] } }, { kind: 'location-confirmed', heading: '开局位置已确认', locationId: 'tower-place', areaId: 'gate' }],
    createdAt: legacy.createdAt }];
  session.scene.actorInstanceIds = ['generated:guide'];
  session.scene.actorInteractionModes = { 'generated:guide': 'present' };
  Object.assign(session, sessionV2.createSessionV2(session));
  const batches = [];
  const cachedSource = 'The original peaceful town.';
  const cachedId = localization.cacheIdentity('world:display-test', 'zh-CN', cachedSource, 'text');
  const seededTerms = ['Super Strength', 'Powersets', 'Ashen Oath', 'Tool', 'Weapon', 'Old Tower', 'Gate', 'Whitemoor'];
  const seededRows = seededTerms.map(source => ({ id: localization.cacheIdentity('world:display-test', 'zh-CN', source, 'name'), scope: JSON.stringify('world:display-test'), language: 'zh-CN', kind: 'name', source, text: '译文：' + source }));
  const descriptionSource = 'You possess immense strength.';
  seededRows.push({ id: localization.cacheIdentity('world:display-test', 'zh-CN', descriptionSource, 'text'), scope: JSON.stringify('world:display-test'), language: 'zh-CN', kind: 'text', source: descriptionSource, text: '你拥有巨大的力量。' });
  await mount(page, () => world, batches, { entries: [...seededRows, { id: cachedId, scope: JSON.stringify('world:display-test'), language: 'zh-CN', kind: 'text', source: cachedSource, text: '原来的和平小镇。' }] });
  await page.route('**/library/worlds/display-test', route => route.fulfill({ json: { world } }));
  await page.route('**/library/worlds/display-test/validate', route => route.fulfill({ json: { validation: { ok: true, mountable: true } } }));
  await page.route('**/library/saves', route => route.fulfill({ json: { saves: [{ id: 'display-session', title: 'Display test', status: 'ready', worldId: world.id, currentTurn: 0 }] } }));
  await page.route('**/library/saves/display-session', route => route.fulfill({ json: { save: { state: session, metadata: { id: 'display-session', updatedAt: legacy.createdAt } } } }));
  await page.goto('/index.html');
  await page.locator('#continueSession').click();
  await expect(page.locator('#mainMenu')).toBeHidden();
  await expect(page.locator('#sceneCast')).toContainText('奇塔瑞先锋突击兵');
  await expect(page.locator('#storyFeed .reference-speaker')).toHaveText('奇塔瑞先锋突击兵');
  await expect(page.locator('#storyFeed .quest-presentation-card h3')).toHaveText('译文：Eye of the Storm');
  await expect(page.locator('#storyFeed .location-settlement-copy strong')).toContainText('译文：Old Tower');
  await expect(page.locator('#storyFeed q')).toHaveText('保持这句正文。');
  await expect(page.locator('#activeObjectiveTitle')).toHaveText('译文：Eye of the Storm');
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('#mapCanvas [data-location="gate"]').click();
  await expect(page.locator('#mapSelectionCard h3')).toHaveText('译文：Gate');
  await page.locator('#mapSelectionCard [data-map-action="view"]').click();
  await expect(page.locator('#detailSheetTitle')).toHaveText('译文：Gate');
  await page.locator('#detailSheet .close-sheet').click();
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('#sceneCast .party-member').first().screenshot({ path: '.cache/reference-translation-card.png' });
  await page.locator('[data-panel="characterPanel"]').click();
  await expect(page.locator('#profileName')).toHaveText('布伦南');
  for (const width of [1600, 900]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForTimeout(200);
    const geometry = await page.evaluate(() => {
      const name = document.querySelector('#sceneCast .party-member-name');
      const card = name.closest('.party-member');
      const title = document.querySelector('#profileName');
      const portrait = document.querySelector('#profilePortrait');
      const style = getComputedStyle(name);
      return { nameHeight: name.getBoundingClientRect().height, lineHeight: parseFloat(style.lineHeight),
        nameBottom: name.getBoundingClientRect().bottom, cardBottom: card.getBoundingClientRect().bottom,
        titleTop: title.getBoundingClientRect().top, portraitTop: portrait.getBoundingClientRect().top };
    });
    expect(geometry.nameHeight).toBeGreaterThanOrEqual(geometry.lineHeight * 2 - 1);
    expect(geometry.nameBottom).toBeLessThanOrEqual(geometry.cardBottom);
    expect(geometry.titleTop).toBeGreaterThan(geometry.portraitTop);
  }
  for (const width of [900, 390]) {
  await page.setViewportSize({ width, height: 1000 });
  const layout = await page.locator('#characterPanel').evaluate(panel => {
    const portrait = panel.querySelector('#profilePortrait').getBoundingClientRect();
    const close = panel.querySelector('.close-panel').getBoundingClientRect();
    return { height: panel.querySelector('.character-hero').getBoundingClientRect().height,
      closeInside: close.left >= portrait.left && close.right <= portrait.right && close.top >= portrait.top,
      rows: [...panel.querySelectorAll('#profileResourceSummary .resource-meter-row')].map(row => ({ width: row.clientWidth, scroll: row.scrollWidth, name: getComputedStyle(row.querySelector('.resource-meter-name')).fontSize })) };
  });
  expect(layout.height).toBeLessThanOrEqual(240);
  expect(layout.closeInside).toBe(true);
  expect(layout.rows).toHaveLength(5);
  expect(layout.rows.every(row => row.scroll <= row.width + 1 && parseFloat(row.name) > 0)).toBe(true);
  }
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.screenshot({ path: '.cache/reference-translation-profile.png' });
  await expect(page.locator('#characterTabContent')).toContainText('力量');
  await expect(page.locator('#characterTabContent')).toContainText('气场');
  await expect(page.locator('#profileRace')).toHaveText('译文：Meta-Human');
  await expect(page.locator('#characterTabContent')).toContainText('一位寻找失落道路的耐心旅人。');
  await page.locator('[data-tabs="character"] [data-tab="inventory"]').click();
  await expect(page.locator('#characterTabContent')).toContainText('译文：Ashen Oath');
  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('text-adventure-current-session-v2')));
  expect(persisted.player.name).toBe(session.player.name);
  expect(persisted.player.background).toBe(session.player.background);
  expect(persisted.player.inventory).toEqual(session.player.inventory);
  expect(JSON.stringify(persisted)).not.toContain('译文：');
  const entries = batches.flatMap(batch => batch.entries);
  expect(entries.some(entry => entry.source === 'Ashen Oath')).toBe(false);
  expect(entries.some(entry => /×\s*1|STRENGTH:\s*16/u.test(entry.source))).toBe(false);
  await expect(page.locator('.item-summary-meta [data-display-original]').first()).toHaveText(' ×1');
  await page.locator('[data-tabs="character"] [data-tab="traits"]').click();
  const strengthTrait = page.locator('.character-trait-entry').filter({ hasText: '译文：Super Strength' });
  await expect(strengthTrait).toContainText('译文：Powersets');
  await strengthTrait.locator('summary').click();
  await expect(strengthTrait).toContainText('你拥有巨大的力量。');
  await page.locator('#characterPanel .close-panel').click();
  await page.locator('[data-panel="journalPanel"]').click();
  await expect(page.locator('#journalContent .quest-presentation-card h3')).toHaveText('译文：Eye of the Storm');
  await expect(page.locator('#journalContent .quest-card-description')).toHaveText('译文：A city-wide emergency.');
  await expect(page.locator('#journalContent .quest-card-objective-list')).toContainText('译文：Protect the people.');
  await expect(page.locator('#journalContent .quest-card-objective-list')).toContainText('译文：Old Tower');
  const allEntries = batches.flatMap(batch => batch.entries);
  for (const source of ['Rowan', 'Eye of the Storm']) expect(allEntries.filter(row => row.source === source)).toHaveLength(1);
  expect(allEntries.some(row => row.source.includes('前往 ') || row.source.includes('保持这句正文'))).toBe(false);
  await expect(page.locator('#journalContent .quest-card-description')).not.toContainText('原来的和平小镇');
  expect(allEntries.some(row => row.source === 'ROWAN' || row.source === 'META-HUMAN')).toBe(false);
  await page.locator('[data-tabs="journal"] [data-tab="timeline"]').click();
  await expect(page.locator('.location-visit-entry')).toContainText('译文：Old Tower');
  await expect(page.locator('.location-visit-entry')).toContainText('译文：Gate');
  await expect(page.locator('.location-visit-entry')).toContainText('译文：Whitemoor');
  await page.waitForTimeout(200);
  const requestedSources = batches.flatMap(batch => batch.entries.map(row => row.source));
  for (const source of [...seededTerms, descriptionSource]) expect(requestedSources).not.toContain(source);
  expect(requestedSources.some(source => source.includes('当前地点 ·'))).toBe(false);
});

test('content follows the selected game language independently of interface language', async ({ page }) => {
  const batches = [];
  await mount(page, () => worldFixture(), batches);
  await page.goto('/index.html');
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('[data-narrative-language="en"]').click();
  await page.locator('#continueLanguageSelection').click();
  await expect(page.locator('#storyStartDetail h4')).toHaveText('Tower Opening');
  await page.waitForTimeout(200);
  expect(batches).toHaveLength(0);

  await page.locator('#backToLanguageSelection').click();
  await page.locator('[data-narrative-language="zh-CN"]').click();
  await page.locator('#continueLanguageSelection').click();
  await expect(page.locator('#storyStartDetail h4')).toHaveText('高塔开场');
  await displaySettings(page);
  await page.locator('[data-ui-language="en"]').click();
  await page.locator('button[data-close-settings]').first().click();
  await expect(page.locator('#storyStartDetail h4')).toHaveText('高塔开场');

  await page.locator('#backToLanguageSelection').click();
  await page.locator('[data-narrative-language="en"]').click();
  await page.locator('#continueLanguageSelection').click();
  await expect(page.locator('#storyStartDetail h4')).toHaveText('Tower Opening');
});

test('translation discovers preparation content progressively instead of prefetching the world', async ({ page }) => {
  const world = worldFixture();
  world.gameModes = [{ id: 'relaxed', name: 'Relaxed Adventure', description: 'Travel at an easy pace.', instructions: 'PRIVATE_MODE_INSTRUCTION' }];
  world.characterCreation = {
    categories: [{ id: 'origin', name: 'Family Origin', traitIds: ['wanderer'] }],
    traits: [{ id: 'wanderer', name: 'Wandering Scholar', description: 'Learn from distant cities.' },
      ...Array.from({ length: 1100 }, (_, i) => ({ id: 'hidden-' + i, name: 'Unvisited option ' + i, description: 'Unvisited details ' + i }))]
  };
  const batches = [];
  await mount(page, () => world, batches);
  await page.route('**/character-preview', route => route.fulfill({ json: { validation: { valid: true, issues: [] }, optionStates: {} } }));
  await preparation(page);
  const sources = () => batches.flatMap(batch => batch.entries.map(entry => entry.source));
  await expect(page.locator('#translationProgressTitle')).toHaveText('资料翻译完成');
  await page.waitForTimeout(250);
  expect(sources().length).toBeLessThan(30);
  expect(sources()).not.toContain(originalBackground);
  expect(sources()).not.toContain('Travel at an easy pace.');
  expect(sources().join(' ')).not.toContain('Unvisited');
  await page.locator('[data-preparation-tab="mode"]').click();
  await expect.poll(sources).toContain('Travel at an easy pace.');
  expect(sources()).not.toContain(originalBackground);
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-premade-character="traveller"]').click();
  await expect.poll(sources).toContain(originalBackground);
  expect(sources()).not.toContain('Learn from distant cities.');
  await page.locator('[data-open-character-creator]').click();
  await page.locator('[data-character-editor-tab="category:origin"]').click();
  await expect.poll(sources).toContain('Learn from distant cities.');
  expect(sources().join(' ')).not.toContain('Unvisited');
  expect(sources().join(' ')).not.toContain('PRIVATE_');
});

test('switching to English keeps original display while the existing translation finishes', async ({ page }) => {
  const batches = [];
  await mount(page, () => worldFixture(), batches);
  let held;
  await page.route('**/translate-display', route => {
    batches.push(route.request().postDataJSON());
    if (batches.length === 1) held = route;
    else return route.fulfill({ json: { translations: route.request().postDataJSON().entries.map(entry => ({ id: entry.id, text: '译文：' + entry.source })) } });
  });
  await preparation(page);
  await expect.poll(() => batches.length).toBe(1);
  await page.locator('#backToLanguageSelection').click();
  await page.locator('[data-narrative-language="en"]').click();
  await page.locator('#continueLanguageSelection').click();
  await expect(page.locator('#storyStartDetail h4')).toHaveText('Tower Opening');
  await held.fulfill({ json: { translations: batches[0].entries.map(entry => ({
    id: entry.id, text: translations[entry.source] || '译文：' + entry.source
  })) } });
  await page.waitForTimeout(250);
  await expect(page.locator('#translationProgressTitle')).toHaveText('资料翻译完成');
  await expect(page.locator('#storyStartDetail h4')).toHaveText('Tower Opening');
});

test('selecting translated openings retains list nodes, focus and scroll position', async ({ page }) => {
  const world = worldFixture();
  world.storyStarts = Array.from({ length: 70 }, (_, index) => ({
    ...world.storyStarts[0], id: 'opening-' + index, name: 'Opening ' + index,
    description: ('A long description of an adventurous journey through distant lands. ').repeat(5)
  }));
  const batches = [];
  await mount(page, () => world, batches);
  await page.route('**/translate-display', route => {
    const body = route.request().postDataJSON();
    return route.fulfill({ json: { translations: body.entries.map(entry => ({
      id: entry.id, text: entry.source.startsWith('Opening ') ? '开场' + entry.source.slice(8) : '简短的中文说明。'
    })) } });
  });
  await preparation(page);
  await expect(page.locator('#storyStartDetail h4')).toHaveText('开场0');
  await page.locator('#storyStartList').evaluate(list => { list.scrollTop = 700; });
  await page.waitForTimeout(250);
  const id = await page.locator('#storyStartList').evaluate(list => {
    const bounds = list.getBoundingClientRect();
    const button = [...list.querySelectorAll('[data-story-start]')].find(node => {
      const rect = node.getBoundingClientRect();
      return rect.top > bounds.top + 20 && rect.bottom < bounds.bottom - 20;
    });
    window.openingSelectionProbe = { list, button, scrollTop: list.scrollTop };
    return button.dataset.storyStart;
  });
  await page.locator('[data-story-start="' + id + '"]').click();
  await expect(page.locator('#storyStartDetail h4')).toHaveText('开场' + id.split('-')[1]);
  await page.waitForTimeout(180);
  const result = await page.evaluate(() => ({
    sameNode: window.openingSelectionProbe.button.isConnected,
    focused: document.activeElement === window.openingSelectionProbe.button,
    scrollDelta: document.querySelector('#storyStartList').scrollTop - window.openingSelectionProbe.scrollTop
  }));
  expect(result.sameNode).toBe(true);
  expect(result.focused).toBe(true);
  expect(Math.abs(result.scrollDelta)).toBeLessThanOrEqual(1);
});

test('selecting a translated game mode preserves card content and keyboard focus', async ({ page }) => {
  const world = worldFixture();
  world.gameModes = [
    { id: 'relaxed', name: 'Relaxed Adventure', description: 'Travel at an easy pace.' },
    { id: 'danger', name: 'Dangerous Adventure', description: 'Explore dangerous lands.' }
  ];
  await mount(page, () => world, []);
  await preparation(page);
  await page.locator('[data-preparation-tab="mode"]').click();
  const card = page.locator('[data-game-mode="danger"]');
  await expect(card.locator('h4')).toContainText('译文：');
  await card.evaluate(node => {
    window.modeSelectionProbe = { node, title: node.querySelector('h4'), description: node.querySelector('p') };
  });
  await card.click();
  await expect(card).toHaveAttribute('aria-selected', 'true');
  expect(await page.evaluate(() => window.modeSelectionProbe.title.isConnected &&
    window.modeSelectionProbe.description.isConnected &&
    document.activeElement === window.modeSelectionProbe.node)).toBe(true);
  await page.locator('[data-game-mode="relaxed"]').focus();
  await page.keyboard.press('Space');
  await expect(page.locator('[data-game-mode="relaxed"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-game-mode="relaxed"]')).toBeFocused();
  await expect(card.locator('h4')).toContainText('译文：');
});

test('creator tabs and option clicks retain focus across asynchronous preview updates', async ({ page }) => {
  const world = worldFixture();
  world.characterCreation = {
    categories: [{ id: 'origin', name: 'Family Origin', maxSelections: 1, traitIds: ['river', 'mountain'] }],
    traits: [
      { id: 'river', name: 'River Scholar', description: 'Study the river settlements.' },
      { id: 'mountain', name: 'Mountain Scout', description: 'Explore the northern mountains.' }
    ]
  };
  await mount(page, () => world, []);
  let firstPreview;
  const selections = [];
  const preview = { validation: { valid: true, issues: [] }, optionStates: {
    river: { available: true, reasons: [] }, mountain: { available: true, reasons: [] }
  } };
  await page.route('**/character-preview', route => {
    selections.push(route.request().postDataJSON().selection);
    if (!firstPreview) { firstPreview = route; return; }
    return route.fulfill({ json: preview });
  });
  await preparation(page);
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-open-character-creator]').click();
  const tab = page.locator('[data-character-editor-tab="category:origin"]');
  await tab.evaluate(node => { window.creatorTabProbe = node; });
  await tab.click();
  await expect(tab).toBeFocused();
  expect(await page.evaluate(() => window.creatorTabProbe.isConnected)).toBe(true);
  const input = page.locator('[data-creator-trait="river"]');
  await expect(input).toBeEnabled();
  const rect = await input.boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await expect.poll(() => Boolean(firstPreview)).toBe(true);
  await firstPreview.fulfill({ json: preview });
  await expect(page.locator('#customCharacterPreviewValidation')).toHaveText('可以保存');
  await page.mouse.up();
  await expect(input).toBeChecked();
  await expect(input).toBeFocused();
  await expect.poll(() => selections.some(selection => selection.selectedTraitIds.includes('river'))).toBe(true);
  await expect(input).toBeFocused();
  await page.keyboard.press('Space');
  await expect(input).not.toBeChecked();
  await expect(input).toBeFocused();
  await page.locator('[data-creator-trait="mountain"]').locator('..').locator('strong').click();
  await expect(page.locator('[data-creator-trait="mountain"]')).toBeChecked();
  await expect(page.locator('[data-creator-trait="mountain"]')).toBeFocused();
  await expect(input.locator('..')).toHaveCSS('user-select', 'none');
  await expect(input.locator('..')).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await page.locator('[data-character-editor-tab="background"]').click();
  const background = page.locator('[data-creator-field="background"]');
  await background.fill('来自河畔的旅人。');
  await background.press('End');
  await background.press('Shift+Home');
  expect(await background.evaluate(node => node.value.slice(node.selectionStart, node.selectionEnd))).toBe('来自河畔的旅人。');
  await expect(background).toBeFocused();
  expect(await background.evaluate(node => getComputedStyle(node).caretColor)).not.toBe('rgba(0, 0, 0, 0)');
});

test('new-game headers share compact centered layout and world cover after world selection', async ({ page }) => {
  const world = { ...worldFixture(), cover: 'https://example.test/setup-cover.svg' };
  await mount(page, () => world, []);
  await page.route(world.cover, route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="160"><rect width="800" height="160" fill="#28465b"/></svg>'
  }));
  await page.route('**/character-preview', route => route.fulfill({
    json: { validation: { valid: true, issues: [] }, optionStates: {} }
  }));
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/index.html');
  await page.locator('#enterGame').click();
  const headers = [];
  async function checkHeader(pageName, hasCover) {
    const header = page.locator('[data-main-menu-page="' + pageName + '"] > .new-game-header');
    await expect(header).toBeVisible();
    await expect(header.locator('[data-setup-step]')).toHaveCount(0);
    if (hasCover) {
      const image = header.locator('.setup-header-art img');
      await expect(image).toHaveAttribute('src', world.cover);
      await expect.poll(() => image.evaluate(node => node.complete && node.naturalWidth > 0)).toBe(true);
    }
    else await expect(header.locator('.setup-header-art img')).toHaveCount(0);
    const geometry = await header.evaluate(node => {
      const box = node.getBoundingClientRect();
      const title = node.querySelector('.new-game-title').getBoundingClientRect();
      return { height: box.height, centerOffset: Math.abs(title.left + title.width / 2 - box.left - box.width / 2) };
    });
    expect(geometry.centerOffset).toBeLessThan(2);
    headers.push(geometry.height);
  }
  await checkHeader('world-select', false);
  await expect(page.locator('#continueWorldSelection')).toBeEnabled();
  await page.locator('#continueWorldSelection').click();
  expect(pageErrors).toEqual([]);
  await checkHeader('language-select', true);
  await page.locator('#continueLanguageSelection').click();
  await checkHeader('character-select', true);
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-open-character-creator]').click();
  await checkHeader('character-create', true);
  await page.locator('#cancelCharacterDraft').click();
  await page.locator('#openJourneyReview').click();
  await checkHeader('journey-review', true);
  expect(Math.max(...headers) - Math.min(...headers)).toBeLessThan(2);
});

test('floating translation panel expands, stops work and resumes explicitly', async ({ page }) => {
  const batches = [];
  const world = worldFixture();
  await mount(page, () => world, batches);
  let release;
  await page.route('**/translate-display', async route => {
    batches.push(route.request().postDataJSON());
    await new Promise(resolve => { release = resolve; });
    await route.fulfill({ json: { translations: [] } }).catch(() => {});
  });
  await preparation(page);
  await expect(page.locator('#translationProgress')).toBeVisible();
  await expect(page.locator('#translationProgressDetails')).toBeHidden();
  await page.screenshot({ path: '.cache/translation-compact-preview.png', fullPage: true });
  await page.locator('#translationProgressToggle').click();
  await expect(page.locator('#translationProgressWorld')).toHaveText('Display Test World');
  await expect(page.locator('#translationCurrentEntries')).toHaveCount(0);
  await expect(page.locator('#translationProgressCount')).toContainText('已完成 0 /');
  await page.screenshot({ path: '.cache/translation-expanded-preview.png', fullPage: true });
  await page.locator('#stopDisplayTranslation').click();
  await expect(page.locator('#translationProgressTitle')).toHaveText('翻译已停止');
  await expect(page.locator('#dismissTranslationProgress')).toHaveCount(0);
  await page.locator('#translationProgressToggle').click();
  await expect(page.locator('#translationProgressDetails')).toBeHidden();
  await page.locator('#translationProgressToggle').click();
  await expect(page.locator('#resumeDisplayTranslation')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.locator('#resumeDisplayTranslation')).toBeFocused();
  release();
  const stoppedCount = batches.length;
  await page.locator('[data-preparation-tab="character"]').click();
  await displaySettings(page);
  await expect(page.locator('#translationHeading')).toBeVisible();
  await expect(page.locator('#storyReadingHeading')).toBeVisible();
  await expect(page.locator('#translationProgressTitle')).toHaveText('翻译已停止');
  expect(batches.length).toBe(stoppedCount);
  await page.locator('#translationProgressToggle').click();
  await page.locator('#settingsTabSafety').click();
  await page.screenshot({ path: '.cache/settings-help-safety-preview.png', fullPage: true });
  await page.locator('#settingsTabDisplay').click();
  await page.locator('#subtitleSettingsScope').scrollIntoViewIfNeeded();
  await page.screenshot({ path: '.cache/settings-help-display-preview.png', fullPage: true });
  await page.locator('#translationProgressToggle').click();
  await page.screenshot({ path: '.cache/settings-translation-preview.png', fullPage: true });
  await page.locator('#resumeDisplayTranslation').click();
  await expect.poll(() => batches.length).toBeGreaterThan(stoppedCount);
  await page.locator('#stopDisplayTranslation').click();
  release();
  await page.setViewportSize({ width: 390, height: 844 });
  const panel = await page.locator('#translationProgress').boundingBox();
  expect(panel.x).toBeGreaterThanOrEqual(0);
  expect(panel.x + panel.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: '.cache/translation-mobile-preview.png', fullPage: true });
});

test('page exit aborts a pending translation request', async ({ page }) => {
  const batches = [];
  await mount(page, () => worldFixture(), batches);
  let release;
  await page.route('**/translate-display', async route => {
    await new Promise(resolve => { release = resolve; });
    await route.fulfill({ json: { translations: [] } }).catch(() => {});
  });
  await preparation(page);
  await expect(page.locator('#translationProgress')).toBeVisible();
  await expect.poll(() => typeof release).toBe('function');
  const aborted = page.waitForEvent('requestfailed', request => request.url().endsWith('/translate-display'));
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  await aborted;
  await expect(page.locator('#translationProgress')).toBeHidden();
  release();
});

test('translation survives world selection and panel visibility toggles', async ({ page }) => {
  const batches = [];
  await mount(page, () => worldFixture(), batches);
  let release;
  await page.route('**/translate-display', async route => {
    batches.push(route.request().postDataJSON());
    if (batches.length === 1) await new Promise(resolve => { release = resolve; });
    await route.fulfill({ json: { translations: route.request().postDataJSON().entries.map(entry => ({ id: entry.id, text: '译文：' + entry.source })) } }).catch(() => {});
  });
  await preparation(page);
  await expect.poll(() => batches.length).toBe(1);
  const failures = [];
  page.on('requestfailed', request => { if (request.url().endsWith('/translate-display')) failures.push(request.url()); });
  await displaySettings(page);
  await page.locator('#translationPanelSetting').uncheck();
  await expect(page.locator('#translationProgress')).toBeHidden();
  await page.locator('#translationPanelSetting').check();
  await expect(page.locator('#translationProgress')).toBeVisible();
  await page.locator('button[data-close-settings]').first().click();
  await page.locator('#backToLanguageSelection').click();
  await page.locator('#backToLanguageWorld').click();
  await expect(page.locator('#translationProgress')).toBeVisible();
  await expect(page.locator('#translationProgressWorld')).toHaveText('Display Test World');
  expect(failures).toEqual([]);
  release();
  await expect(page.locator('#translationProgressTitle')).toHaveText('资料翻译完成');
  expect(failures).toEqual([]);
});

for (const accept of [false, true]) {
  test('switching worlds asks before replacing unfinished translation: ' + accept, async ({ page }) => {
    const first = worldFixture();
    const second = { ...worldFixture(), key: 'second-world', id: 'second-world', title: 'Second World' };
    const batches = [];
    await mount(page, () => first, batches);
    await page.route('**/library/worlds', route => route.fulfill({ json: { worlds: [first, second] } }));
    await page.route('**/library/worlds/second-world/setup', route => route.fulfill({ json: { world: second } }));
    const releases = [];
    await page.route('**/translate-display', async route => {
      batches.push(route.request().postDataJSON());
      await new Promise(resolve => releases.push(resolve));
      await route.fulfill({ json: { translations: [] } }).catch(() => {});
    });
    await preparation(page);
    await expect.poll(() => batches.length).toBe(1);
    await page.locator('#backToLanguageSelection').click();
    await page.locator('#backToLanguageWorld').click();
    await page.locator('[data-new-game-world="second-world"]').click();
    await page.locator('#continueWorldSelection').click();
    const dialogs = [];
    page.on('dialog', async dialog => {
      dialogs.push(dialog.message());
      if (accept) await dialog.accept(); else await dialog.dismiss();
    });
    await page.locator('#continueLanguageSelection').click();
    await expect.poll(() => dialogs.length).toBe(1);
    expect(dialogs[0]).toContain('Display Test World');
    expect(dialogs[0]).toContain('Second World');
    await expect(page.locator('#translationProgressWorld')).toHaveText(accept ? 'Second World' : 'Display Test World');
    if (accept) await expect.poll(() => batches.length).toBe(2);
    else expect(batches.length).toBe(1);
    await page.locator('#translationProgressToggle').click();
    await page.locator('#stopDisplayTranslation').click();
    releases.forEach(release => release());
  });
}


test('journey review translates character copy, fits all rule groups and follows opening artwork', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const world = worldFixture();
  world.cover = 'https://example.test/world.svg';
  world.storyStarts[0].locations[0].imageUrl = 'https://example.test/tower.svg';
  world.storyStarts[0].locations[0].imageFocus = '25% 40%';
  world.storyStarts[1].locations[0].region = 'coast';
  world.worldMap.regions.push({ id: 'coast', name: 'Coast', imageUrl: 'https://example.test/coast.svg' });
  world.storyStarts.push({ id: 'plain', name: 'Plain Opening', playable: true, description: 'A quiet plain.', locations: [] });
  const character = world.premadeCharacters[0];
  character.resources = Array.from({ length: 5 }, (_, i) => ({ name: 'Resource ' + i, current: 500, max: 100000000 }));
  character.skills = Array.from({ length: 15 }, (_, i) => ({ name: 'Skill ' + i }));
  character.abilities = Array.from({ length: 8 }, (_, i) => ({ name: 'Ability ' + i }));
  character.inventory = Array.from({ length: 4 }, (_, i) => ({ name: 'Starting tool ' + i, quantity: 1 }));
  character.equipment = [{ name: 'Equipped shield' }];
  const original = JSON.stringify(world);
  const batches = [];
  await mount(page, () => world, batches);
  await page.route('**/map-image?*', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="500"><rect width="600" height="500" fill="#3a6478"/></svg>' }));
  await page.route(world.cover, route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="500"><rect width="600" height="500" fill="#78563a"/></svg>' }));
  await preparation(page);
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-premade-character]').first().click();
  const dossier = page.locator('#premadeCharacterDetail .character-dossier-details');
  for (const name of ['Resource 0', 'Skill 0', 'Ability 0', 'Starting tool 0', 'Equipped shield']) {
    await expect(dossier.locator('[data-display-kind="name"]').filter({ hasText: '译文：' + name })).toHaveCount(1);
  }
  await expect(dossier).toContainText('500 / 100000000');
  await page.locator('#startWithPremade').click();
  await page.locator('#openJourneyReview').click();
  await expect(page.locator('#reviewCharacterName')).toHaveText('布伦南');
  await expect(page.locator('#reviewCharacterDescription')).toHaveText(translations[originalBackground]);
  const image = page.locator('#journeyReviewCoverArt img');
  await expect(image).toHaveAttribute('src', /tower.svg/);
  await expect(image).toHaveAttribute('style', /25% 40%/);
  await expect.poll(() => image.evaluate(node => node.complete && node.naturalWidth > 0)).toBe(true);
  const checkRules = async () => {
    await expect(page.locator('#reviewCharacterDetails .journey-detail-group')).toHaveCount(6);
    const geometry = await page.locator('.journey-character-copy').evaluate(node => {
      const box = node.getBoundingClientRect();
      return { overflow: getComputedStyle(node).overflowY, clipped: node.scrollHeight > node.clientHeight + 1,
        childrenFit: [...node.querySelectorAll('.journey-detail-group, .journey-edit-character')].every(child => {
          const r = child.getBoundingClientRect(); return r.top >= box.top && r.bottom <= box.bottom + 1 && r.right <= box.right + 1;
        }) };
    });
    expect(geometry).toEqual({ overflow: 'visible', clipped: false, childrenFit: true });
  };
  await checkRules();
  await page.screenshot({ path: '.cache/journey-review-fixed.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await checkRules();
  for (const [id, expected] of [['harbor', /coast.svg/], ['plain', /world.svg/]]) {
    await page.locator('[data-review-edit="story"]').click();
    await page.locator('[data-story-start="' + id + '"]').click();
    await page.locator('#openJourneyReview').click();
    await expect(image).toHaveAttribute('src', expected);
    await expect(page.locator('#reviewCharacterDescription')).toHaveText(translations[originalBackground]);
  }
  const requests = batches.flatMap(batch => batch.entries);
  for (const name of ['Resource 0', 'Skill 0', 'Ability 0', 'Starting tool 0', 'Equipped shield']) {
    expect(requests.filter(entry => entry.source === name)).toHaveLength(1);
    expect(requests.find(entry => entry.source === name).kind).toBe('name');
  }
  expect(requests.some(entry => /500 \/ 100000000|Starting tool 0 ×/.test(entry.source))).toBe(false);
  expect(JSON.stringify(world)).toBe(original);
});


test('creator effects reuse translated terms across different modifiers without translating numbers', async ({ page }) => {
 const world = worldFixture();
 world.characterCreation = {
   categories: [{ id: 'combat', name: 'Combat', maxSelections: 2, traitIds: ['one', 'two'] }],
   traits: [
     { id: 'one', name: 'First style', effects: [{ id: 'melee', modifier: 5 }, { id: 'martial_arts', modifier: 10 }, { name: 'Astral lore', modifier: -3 }] },
     { id: 'two', name: 'Second style', effects: [{ id: 'melee', modifier: 8 }, 'agility +1', { name: 'Astral lore', modifier: 2 }] }
   ]
 };
 const batches = [];
 await mount(page, () => world, batches);
 await page.route('**/character-preview', route => route.fulfill({ json: { validation: { valid: true, issues: [] }, optionStates: {} } }));
 await preparation(page);
 await page.locator('[data-preparation-tab="character"]').click();
 await page.locator('[data-open-character-creator]').click();
 await page.locator('[data-character-editor-tab="category:combat"]').click();
 const first = page.locator('[data-creator-trait="one"]').locator('..').locator('.creator-effect-summary');
 const second = page.locator('[data-creator-trait="two"]').locator('..').locator('.creator-effect-summary');
 await expect(first).toHaveText('近战 +5 · 武术 +10 · 译文：Astral lore -3');
 await expect(second).toHaveText('近战 +8 · 敏捷 +1 · 译文：Astral lore +2');
 const sent = batches.flatMap(batch => batch.entries.map(entry => entry.source));
 expect(sent.filter(source => source === 'Astral lore')).toHaveLength(1);
 expect(sent.some(source => /melee|martial_arts|[+-]\d/.test(source))).toBe(false);
});


test('world dictionary filters, deletes, retries and reloads local package entries', async ({ page }) => {
 const world = worldFixture();
 await mount(page, () => world, []);
 await page.route('**/library/worlds/display-test', route => route.fulfill({ json: { world } }));
 const source = 'First term';
 const id = localization.cacheIdentity('world:display-test', 'zh-CN', source, 'name');
 const rows = new Map([[id, { id, scope: JSON.stringify('world:display-test'), language: 'zh-CN', kind: 'name', source, text: '已有译文' }]]);
 await page.route('**/library/worlds/display-test/translations', route => {
  if (route.request().method() === 'GET') return route.fulfill({ json: { exists: true, entries: [...rows.values()] } });
  const body = route.request().postDataJSON();
  for (const row of body.entries || []) rows.set(row.id, row);
  for (const key of body.remove || []) rows.delete(key);
  return route.fulfill({ json: { ok: true } });
 });
 async function open() {
  await page.goto('/index.html');
  await page.locator('#openMainLibrary').click();
  await page.locator('[data-library-view="worlds"]').click();
  await page.locator('#libraryWorldList [data-world-key]').first().click();
  await page.locator('[data-world-detail-tab="dictionary"]').click();
 }
 await open();
 await expect(page.locator('.translation-dictionary-row')).toHaveCount(1);
 await page.locator('#translationDictionaryKind').selectOption('text');
 await expect(page.locator('.translation-dictionary-row')).toHaveCount(0);
 await page.locator('#translationDictionaryKind').selectOption('name');
 await page.locator('[data-dictionary-action="select"]').click();
 await page.locator('[data-dictionary-action="remove"]').click();
 await expect.poll(() => rows.size).toBe(0);
 await expect(page.locator('.translation-dictionary-row')).toContainText('已删除');
 await page.locator('[data-dictionary-action="select"]').click();
 await page.locator('[data-dictionary-action="retry"]').click();
 await expect.poll(() => rows.size).toBe(1);
 await expect(page.locator('.translation-dictionary-row')).toContainText('译文：First term');
 await page.screenshot({ path: '.cache/translation-dictionary.png' });
 await open();
 await expect(page.locator('.translation-dictionary-row')).toHaveCount(1);
 await expect(page.locator('#translationDictionaryRows')).toContainText('译文：First term');
});


test('large dictionary migration uses byte-bounded chunks and resumes after partial failure and reload', async ({ page }) => {
 const world = worldFixture();
 const batches = [];
 await mount(page, () => world, batches);
 const legacy = Array.from({ length: 90 }, (_, i) => {
  const source = 'Previously translated paragraph ' + i;
  return { id: localization.cacheIdentity('world:display-test', 'zh-CN', source, 'text'),
    scope: JSON.stringify('world:display-test'), kind: 'text', language: 'zh-CN', source, text: '汉字译文'.repeat(700), used: i + 1 };
 });
 await page.addInitScript(rows => {
  if (!localStorage.getItem('text-adventure-display-localization-v1')) localStorage.setItem('text-adventure-display-localization-v1', JSON.stringify({ version: 1, entries: rows }));
 }, legacy);
 const stored = new Map();
 const sizes = [];
 let blocked = true;
 await page.route('**/library/worlds/display-test/translations', route => {
  if (route.request().method() === 'GET') return route.fulfill({ json: { exists: stored.size > 0, entries: [...stored.values()] } });
  const raw = route.request().postData();
  sizes.push(Buffer.byteLength(raw, 'utf8'));
  if (stored.size && blocked) return route.fulfill({ status: 503, json: { error: 'Fixture disk temporarily unavailable' } });
  for (const row of JSON.parse(raw).entries || []) stored.set(row.id, row);
  return route.fulfill({ json: { ok: true } });
 });
 await preparation(page);
 await expect(page.locator('#translationProgressTitle')).toHaveText('译文保存待重试');
 expect(stored.size).toBeGreaterThan(0);
 expect(stored.size).toBeLessThan(legacy.length);
 expect(batches).toHaveLength(0);
 await preparation(page);
 await expect(page.locator('#translationProgressTitle')).toHaveText('译文保存待重试');
 blocked = false;
 await page.locator('#translationProgressToggle').click();
 await page.locator('#resumeDisplayTranslation').click();
 await expect.poll(() => legacy.every(row => stored.has(row.id))).toBe(true);
 await expect(page.locator('#storyStartDetail h4')).toHaveText('高塔开场');
 await expect.poll(() => batches.length).toBeGreaterThan(0);
 expect(sizes.length).toBeGreaterThan(3);
 expect(sizes.every(size => size <= 240 * 1024)).toBe(true);
 expect(await page.evaluate(() => localStorage.getItem('tas-translation-migration:display-test'))).toBeNull();
});


test('trait badges and editor preview reuse world option name translations despite legacy text entries', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1200 });
  const world = worldFixture();
  world.characterCreation = {
    categories: [{ id: 'powers', name: 'Powers', maxSelections: 2, traitIds: ['trait:Cosmic Channel', 'trait:Gravity Control'] }],
    traits: [{ id: 'trait:Cosmic Channel', name: 'Cosmic Channel' }, { id: 'trait:Gravity Control', name: 'Gravity Control' }]
  };
  Object.assign(world.premadeCharacters[0], {
    traits: ['Cosmic Channel', { id: 'trait:Gravity Control', name: 'Gravity Control' }],
    creation: { presetId: 'traveller', selectedTraitIds: ['trait:Cosmic Channel', 'trait:Gravity Control'], attributeValues: {} }
  });
  const snapshot = JSON.stringify(world);
  const batches = [];
  await mount(page, () => world, batches);
  const rows = [['name', 'Cosmic Channel', '宇宙通道'], ['text', 'Cosmic Channel', '宇宙频道'],
    ['text', 'Cosmic Channel · Gravity Control', '旧的整句译文']].map(([kind, source, text]) => ({
      id: localization.cacheIdentity('world:display-test', 'zh-CN', source, kind),
      scope: JSON.stringify('world:display-test'), language: 'zh-CN', kind, source, text
    }));
  await page.route('**/library/worlds/display-test/translations', route => route.fulfill({ json:
    route.request().method() === 'GET' ? { exists: true, entries: rows } : { ok: true }
  }));
  await page.route('**/character-preview', route => route.fulfill({ json: { validation: { valid: true, issues: [] }, optionStates: {} } }));
  await preparation(page);
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-premade-character="traveller"]').click();
  const badges = page.locator('#premadeCharacterDetail .character-traits');
  await expect(badges.locator('[data-entity-id="trait:Cosmic Channel"]')).toHaveText('宇宙通道');
  await expect(badges.locator('[data-entity-id="trait:Gravity Control"]')).toHaveText('译文：Gravity Control');
  await page.locator('#customizePremade').focus();
  await page.keyboard.press('Enter');
  await page.locator('[data-character-editor-tab="category:powers"]').click();
  await expect(page.locator('[data-creator-trait="trait:Cosmic Channel"]').locator('..').locator('strong')).toHaveText('宇宙通道');
  const preview = page.locator('#customCharacterPreviewTraits');
  await expect(preview).toHaveText('宇宙通道 · 译文：Gravity Control');
  // Both full render and asynchronous preview updates retain individual identities.
  await page.locator('[data-creator-trait="trait:Gravity Control"]').uncheck();
  await expect(preview).toHaveText('宇宙通道');
  await page.locator('[data-creator-trait="trait:Gravity Control"]').check();
  await expect(preview).toHaveText('宇宙通道 · 译文：Gravity Control');
  const entries = batches.flatMap(batch => batch.entries);
  expect(entries.filter(entry => entry.source === 'Gravity Control')).toHaveLength(1);
  expect(entries.find(entry => entry.source === 'Gravity Control').kind).toBe('name');
  expect(entries.some(entry => entry.source.includes('Cosmic Channel'))).toBe(false);
  expect(JSON.stringify(world)).toBe(snapshot);
});


test('external portrait survives editing, saving and reload without leaking a page referrer', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  const world = worldFixture();
  const url = 'https://i.imgur.com/portrait-fixture.png';
  world.premadeCharacters[0].portraitUrl = url;
  world.premadeCharacters[0].creation = { presetId: 'traveller', selectedTraitIds: [], attributeValues: {} };
  await mount(page, () => world, []);
  const requests = [];
  await page.route(url, async route => {
    const referer = (await route.request().allHeaders()).referer;
    requests.push(referer || '');
    if (referer) return route.fulfill({ status: 403, body: 'Hotlink refused' });
    await route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64') });
  });
  await page.route('**/character-preview', route => {
    const request = route.request().postDataJSON();
    return route.fulfill({ json: { validation: { valid: true, issues: [] }, optionStates: {},
      character: { ...world.premadeCharacters[0], ...request.identity, creation: request.selection } } });
  });
  const loaded = async selector => {
    const image = page.locator(selector);
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
    await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);
  };
  await preparation(page);
  await page.locator('[data-preparation-tab="character"]').click();
  await loaded('[data-premade-character="traveller"] img');
  await page.locator('[data-premade-character="traveller"]').click();
  await loaded('#premadeCharacterDetail img');
  await page.locator('#customizePremade').focus();
  await page.keyboard.press('Enter');
  await loaded('#customCharacterPreviewArt img');
  await page.locator('[data-creator-field="name"]').fill('修改后角色');
  await page.locator('#saveCharacterDraft').focus();
  await page.keyboard.press('Enter');
  await loaded('[data-custom-character] img');
  await page.reload();
  await preparation(page);
  await page.locator('[data-preparation-tab="character"]').click();
  await loaded('[data-custom-character] img');
  await expect(page.locator('[data-custom-character] img')).toHaveAttribute('src', url);
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.every(referer => !referer)).toBe(true);
});

test('creator UI stays outside world translation while mixed-language lore remains eligible', async ({ page }) => {
  const world = worldFixture();
  const batches = [];
  world.characterCreation = {
    categories: [{ id: 'origin', name: 'Family Origin', description: 'Choose your homeland.', maxSelections: 1, traitIds: ['river'] }],
    traits: [{ id: 'river', name: 'River Scholar', description: '他在 Silver Harbor 研究古代文明。', effects: [{ name: 'power_control', modifier: 5 }] }],
    attributeSettings: { attributeNames: ['strength'], startingAttributeValue: 10 }
  };
  await mount(page, () => world, batches);
  await page.route('**/character-preview', route => route.fulfill({ json: { validation: { valid: true, issues: [] }, optionStates: {} } }));
  await preparation(page);
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-open-character-creator]').click();
  for (const tab of ['portrait', 'identity', 'background', 'attributes']) {
    await page.locator(`[data-character-editor-tab="${tab}"]`).click();
    await expect(page.locator('#characterEditorContent')).toBeVisible();
    if (tab !== 'attributes') await expect(page.locator('#characterEditorContent section')).toHaveAttribute('data-display-original', '');
  }
  await page.locator('[data-character-editor-tab="category:origin"]').click();
  await expect.poll(() => batches.flatMap(batch => batch.entries).some(row => row.source === '他在 Silver Harbor 研究古代文明。')).toBe(true);
  const sources = batches.flatMap(batch => batch.entries.map(row => row.source));
  expect(sources).not.toContain('头像 URL');
  expect(sources).not.toContain('输入一个持久的 HTTP(S) 图片地址。');
  expect(sources.some(source => source.includes('Choose up to') || source.includes('最多选择') || /power_control\s*\+5/u.test(source))).toBe(false);
});

test('legacy UI dictionary entries can be reviewed and removed without losing world prose', async ({ page }) => {
  const world = worldFixture();
  await mount(page, () => world, []);
  await page.route('**/library/worlds/display-test', route => route.fulfill({ json: { world } }));
  const sources = ['头像 URL', '输入一个持久的 HTTP(S) 图片地址。', 'leadership · persuasion · power_control', 'credits: 500 / 100000000 · energy: 70 / 70', 'strength: 12 · agility: 10', '他在 Silver Harbor 研究古代文明。'];
  const rows = new Map(sources.map(source => {
    const id = localization.cacheIdentity('world:display-test', 'zh-CN', source, 'text');
    return [id, { id, scope: JSON.stringify('world:display-test'), language: 'zh-CN', kind: 'text', source, text: '旧译文' }];
  }));
  await page.route('**/library/worlds/display-test/translations', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { exists: true, entries: [...rows.values()] } });
    const body = route.request().postDataJSON();
    for (const row of body.entries || []) rows.set(row.id, row);
    for (const id of body.remove || []) rows.delete(id);
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto('/index.html');
  await page.locator('#openMainLibrary').click();
  await page.locator('[data-library-view="worlds"]').click();
  await page.locator('#libraryWorldList [data-world-key]').first().click();
  await page.locator('[data-world-detail-tab="dictionary"]').click();
  await expect(page.locator('.translation-dictionary-row')).toHaveCount(6);
  expect(rows.size).toBe(6);
  await page.locator('#translationDictionaryKind').selectOption('legacy-ui');
  await expect(page.locator('.translation-dictionary-row')).toHaveCount(5);
  await page.locator('[data-dictionary-action="select"]').click();
  await page.locator('[data-dictionary-action="retry"]').click();
  await expect(page.locator('body')).toContainText('旧界面内容无需重译');
  expect(rows.size).toBe(6);
  await page.locator('[data-dictionary-action="remove"]').click();
  await expect.poll(() => rows.size).toBe(1);
  expect([...rows.values()][0].source).toBe(sources.at(-1));
});
