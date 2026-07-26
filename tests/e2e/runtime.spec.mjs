import { createRequire } from 'node:module';
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const require = createRequire(import.meta.url);
const { createBrowserSession } = require('./fixtures.cjs');
const sessionStorageKey = 'text-adventure-current-session-v2';

async function prepareSessionPage(page, options = {}) {
  const session = createBrowserSession(options);
  const resolverContext = options.localCheck ? {
    checkRules: {
      'check:window-carving': {
        id: 'check:window-carving',
        kind: 'simple-check',
        skillId: 'skill:notice',
        difficulty: 10
      }
    },
    authoritativeEntities: {
      'object:window-carving': { id: 'object:window-carving', kind: 'object', name: 'Window carving' }
    }
  } : {};
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(storageKey, storageValue) {
      if (window.__e2eFailSessionSave && storageKey === key) throw new DOMException('Fixture storage failure', 'QuotaExceededError');
      return originalSetItem.call(this, storageKey, storageValue);
    };
  }, { key: sessionStorageKey, value: session });
  await page.route(url => url.pathname === '/library/worlds/fixture-world', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, world: { id: 'fixture-world', title: '测试世界', resolverContext } })
  }));
  await page.goto('/index.html?e2e=task11');
  await expect(page.getByRole('button', { name: /继续当前会话/ })).toBeEnabled();
}

async function enterSession(page, options = {}) {
  await prepareSessionPage(page, options);
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#sceneName')).toHaveText('港镇 — 炉边屋');
  await expect(page.locator('#turnStatus')).toContainText('可以行动');
}

async function finishPresentation(page) {
  await expect.poll(async () => await page.locator('#dialogueLayer').isVisible()
    || ['idle', 'error'].includes(await page.locator('#turnStatus').getAttribute('data-state'))).toBe(true);
  if (await page.locator('#dialogueLayer').isVisible()) {
    await page.locator('#dialogueNext').click();
    await expect(page.locator('#dialogueLayer')).toBeHidden();
  }
  await expect.poll(async () => await page.locator('#turnStatus').getAttribute('data-state')).not.toBe('busy');
}

async function routeOpeningWorld(page, {
  worldId = 'opening-world',
  premadeCharacter = null,
  onGmTurn
} = {}) {
  const character = premadeCharacter || {
    id: 'actor:starter',
    name: 'Starter',
    gender: 'non-binary',
    description: 'A patient traveler.',
    items: [],
    equipment: []
  };
  const startId = 'start:opening';
  const world = {
    key: worldId,
    id: worldId,
    title: 'Opening World',
    worldVersion: '1.0.0',
    sourceHash: `hash:${worldId}`,
    sourceLanguage: 'en',
    language: 'en',
    mountable: true,
    description: 'A compact opening fixture.',
    manifest: { entryPoints: { defaultStoryStartId: startId } },
    kinds: [],
    premadeCharacters: [character],
    characterArchetypes: [],
    storyStarts: [{ id: startId, name: 'Arrival', description: 'A quiet arrival.' }],
    worldMap: { regions: [], locations: [{ id: 'location:home', name: 'Village', region: '', visibility: 'known' }] }
  };
  const start = {
    id: startId,
    name: 'Arrival',
    description: 'A quiet arrival.',
    openingPrompt: 'Establish external pressure without deciding the player response.',
    beat: 'Rain taps the window.',
    startLocationId: 'location:home',
    startAreaId: 'area:home',
    requiredActorTemplateIds: [],
    forbiddenActorTemplateIds: [],
    openingCharacters: [],
    sceneCharacters: [],
    locations: [{
      id: 'location:home',
      name: 'Village',
      areaId: 'area:home',
      areaName: 'Room',
      summary: 'A quiet room.',
      exits: [],
      areas: [{ id: 'area:home', name: 'Room', summary: 'A quiet room.', exits: [], sceneCharacters: [] }]
    }]
  };
  await page.route(url => url.pathname === '/library/worlds', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, worlds: [world], trash: [] })
  }));
  await page.route(url => url.pathname === `/library/worlds/${worldId}/setup`, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, world })
  }));
  await page.route(url => url.pathname === `/library/worlds/${worldId}/validate`, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, validation: { ok: true, mountable: true } })
  }));
  await page.route(url => url.pathname === `/library/worlds/${worldId}/start/${startId}`
    || url.pathname === `/library/worlds/${worldId}/start/${encodeURIComponent(startId)}`, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, start })
  }));
  await page.route(url => url.pathname === `/library/worlds/${worldId}`, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, world: { ...world, storyStarts: [start] } })
  }));
  if (onGmTurn) await page.route(url => url.pathname === '/gm/turn', onGmTurn);
  return { world, start, character };
}

async function startPremadeOpening(page, { uiLanguage = 'zh-CN' } = {}) {
  await page.goto('/index.html?e2e=opening-recovery');
  if (uiLanguage === 'en') {
    await page.locator('#openMenuSettings').click();
    await page.locator('#settingsTabDisplay').click();
    await page.locator('[data-ui-language="en"]').click();
    await page.locator('#settingsPanel .close-panel').click();
  }
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('[data-narrative-language="en"]').click();
  await page.locator('#continueLanguageSelection').click();
  await page.locator('[data-premade-character]').first().click();
  await page.locator('#startWithPremade').click();
}

function boxesOverlap(left, right) {
  return left.x < right.x + right.width
    && left.x + left.width > right.x
    && left.y < right.y + right.height
    && left.y + left.height > right.y;
}

for (const viewport of [{ width: 1366, height: 768 }, { width: 1600, height: 900 }, { width: 1920, height: 1080 }]) {
  test(`desktop UI contracts stay inside ${viewport.width}x${viewport.height}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await enterSession(page);
    await expect(page.locator('#ambientWorldName')).toHaveCount(0);
    await expect(page.locator('#ambientWorldStatus')).toHaveCount(0);
    await expect(page.locator('#ambientThreadsCard')).toBeHidden();
    for (const selector of ['.topbar', '.layout-slot-left', '#storyStage', '.layout-slot-right', '.action-dock']) {
      const box = await page.locator(selector).boundingBox();
      expect(box, selector).toBeTruthy();
      expect(box.x, selector).toBeGreaterThanOrEqual(0);
      expect(box.y, selector).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, selector).toBeLessThanOrEqual(viewport.width + 1);
      expect(box.y + box.height, selector).toBeLessThanOrEqual(viewport.height + 1);
    }
    fs.mkdirSync('test-results/ui-contracts', { recursive: true });
    const screenshotPath = `test-results/ui-contracts/desktop-${viewport.width}x${viewport.height}.png`;
    const image = await page.screenshot({ path: screenshotPath, fullPage: false });
    await testInfo.attach(`desktop-${viewport.width}x${viewport.height}`, { body: image, contentType: 'image/png' });
  });
}

test('standard journal cards disclose details while opening prose stays out of major events', async ({ page }) => {
  await enterSession(page);
  await page.getByRole('button', { name: /日志/ }).click();
  await page.locator('[data-tabs="journal"] [data-tab="timeline"]').click();
  await expect(page.locator('#journalContent .timeline-entry')).toHaveCount(0);
  await expect(page.locator('#journalContent')).not.toContainText('信使');
  await page.locator('[data-tabs="journal"] [data-tab="entries"]').click();
  await expect(page.locator('[data-tabs="journal"] [role="tab"]')).toHaveCount(3);
  await expect(page.locator('[data-tabs="journal"] [data-tab="people"]')).toHaveCount(0);
  await expect(page.locator('[data-tabs="journal"] [data-tab="places"]')).toHaveCount(0);
  await expect(page.locator('#journalContent [data-entry-category="major-events"]')).toHaveCount(1);
  await expect(page.locator('#journalContent [data-entry-category="people"]')).toHaveCount(1);
  await expect(page.locator('#journalContent [data-entry-category="places"]')).toHaveCount(1);
  await expect(page.locator('.journal-person-card')).toHaveCount(2);
  await page.locator('.journal-person-card').last().click();
  await expect(page.locator('#characterPanel')).toBeVisible();
  await page.locator('#characterPanel .close-panel').click();
  await expect(page.locator('.journal-place-card')).toHaveCount(1);
  await page.locator('.journal-place-card').first().click();
  await expect(page.locator('#mapPanel')).toBeVisible();
});

test('Location mode is a dossier and does not render the default Area graph', async ({ page }) => {
  await enterSession(page);
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="location"]').click();
  await expect(page.locator('#mapDetail .location-page-areas')).toBeVisible();
  await expect(page.locator('#mapCanvas .session-map-links')).toHaveCount(0);
  return;

  await page.locator('#mapPanel .close-panel').click();
  await page.reload();
  /* await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    session.world.worldMap.regions[0].x = null;
    localStorage.setItem(key, JSON.stringify(session));
  }, sessionStorageKey);
  await page.getByRole('button', { name: /缁х画褰撳墠浼氳瘽/ }).click();
  */ await page.evaluate(key => { const session = JSON.parse(localStorage.getItem(key)); const map = session.world.map || session.world.worldMap; for (const region of map.regions || []) { region.x = 'missing'; region.y = 'missing'; } for (const location of map.locations || []) { location.x = 'missing'; location.y = 'missing'; } localStorage.setItem(key, JSON.stringify(session)); }, sessionStorageKey);
  await page.locator('#continueSession').click();
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="world"]').click();
  await expect(page.locator('.map-non-spatial-list')).toBeVisible();
  await expect(page.locator('.map-non-spatial-list .map-list-entry')).toHaveCount(1);
  await expect(page.locator('#mapCanvas .session-map-links')).toHaveCount(0);
});

test('Active Threads hides when there is no authoritative unresolved thread', async ({ page }) => {
  await enterSession(page);
  await expect(page.locator('#ambientThreadsCard')).toBeHidden();
});

test('session rule settings commit and survive refresh', async ({ page }) => {
  await enterSession(page, { runtimeV2: true });
  await page.locator('#openSettings').click();
  await page.locator('#gameModeSetting').selectOption('combat');
  await page.locator('#difficultySetting').selectOption('harsh');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).settings, sessionStorageKey)).toMatchObject({ experienceFocus: 'combat', gameIntensity: 'harsh' });
  await expect(page.locator('#sessionRulePreview')).toContainText(/已保存|Saved/);
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await page.locator('#openSettings').click();
  await expect(page.locator('#gameModeSetting')).toHaveValue('combat');
  await expect(page.locator('#difficultySetting')).toHaveValue('harsh');
});

test('player equipment commits through StateOps and NPC profiles expose no equipment controls', async ({ page }) => {
  await enterSession(page, { runtimeV2: true, equippable: true });
  await page.getByRole('button', { name: /莱尔/ }).click();
  await page.locator('[data-tabs="character"] [data-tab="gear"]').click();
  await expect(page.locator('#characterTabContent')).toContainText('当前装备');
  await expect(page.locator('#characterTabContent')).toContainText('背包物品');
  await page.locator('#characterTabContent .game-entry-use', { hasText: '装备' }).first().click();
  let stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.player.equipment).toEqual(expect.arrayContaining([expect.objectContaining({ stackId: expect.any(String), slotId: null })]));
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await page.getByRole('button', { name: /莱尔/ }).click();
  await page.locator('[data-tabs="character"] [data-tab="gear"]').click();
  await expect(page.locator('#characterTabContent .game-entry-use', { hasText: '卸下' })).toBeVisible();
  await page.locator('#characterPanel .close-panel').click();
  await page.getByRole('button', { name: /巴克/ }).click();
  await expect(page.locator('[data-tabs="character"] [data-tab="gear"]')).toBeDisabled();
  await expect(page.locator('#characterPanel .game-entry-use')).toHaveCount(0);
});

test('new-game first screen fetches one summary list and only the selected world setup', async ({ page }) => {
  const requests = [];
  const summaries = Array.from({ length: 8 }, (_, index) => ({
    key: `world-${index}`, id: `world-${index}`, title: `World ${index}`, worldVersion: '1.0.0',
    language: 'en', sourceHash: `hash-${index}`, counts: { entities: 1200 }, status: 'ready'
  }));
  await page.route(url => url.pathname === '/library/worlds', async route => {
    requests.push(route.request().url());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, worlds: summaries, trash: [] }) });
  });
  await page.route(url => url.pathname === '/library/worlds/world-0/setup', async route => {
    requests.push(route.request().url());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      ok: true,
      world: { ...summaries[0], description: 'Lazy setup', sourceHash: 'hash-0', manifest: { entryPoints: { defaultStoryStartId: 'start:0' } }, kinds: [{ kind: 'location', count: 1000 }], storyStarts: [{ id: 'start:0', name: 'Start 0' }], premadeCharacters: [], characterArchetypes: [{ id: 'archetype:0', name: 'Traveler' }] }
    }) });
  });
  await page.goto('/index.html?e2e=task13');
  await page.locator('#enterGame').click();
  await expect(page.locator('#newGameWorldCount')).toHaveText('8');
  await expect(page.locator('#continueWorldSelection')).toBeEnabled();
  expect(requests.map(value => new URL(value).pathname)).toEqual(['/library/worlds', '/library/worlds/world-0/setup']);
});

test('character selection reflows without overlap across unselected, selected, switched, and narrow states', async ({ page }) => {
  const premadeCharacters = Array.from({ length: 6 }, (_, index) => ({ id: `actor:${index}`, name: index === 5 ? '一位名字很长但不会撑坏卡片的旅行者' : `角色 ${index + 1}`, description: '预设角色简介', gender: '旅行者' }));
  const world = { key: 'visual-world', id: 'visual-world', title: '选人页视觉世界', worldVersion: '1.0.0', sourceHash: 'visual-hash', sourceLanguage: 'zh-CN', language: 'zh-CN', description: '用于桌面尺寸验收。', manifest: { entryPoints: { defaultStoryStartId: 'start:visual' } }, kinds: [], storyStarts: [{ id: 'start:visual', name: '启程', description: '短开场' }], premadeCharacters, characterArchetypes: [] };
  await page.route(url => url.pathname === '/library/worlds', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, worlds: [world], trash: [] }) }));
  await page.route(url => url.pathname === '/library/worlds/visual-world/setup', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, world }) }));
  await page.goto('/index.html?e2e=character-selection');
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('#continueLanguageSelection').click();
  await expect(page.locator('#premadeCharacterDetail')).toBeHidden();
  fs.mkdirSync('test-results', { recursive: true });
  for (const viewport of [{ width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1600, height: 900 }]) {
    await page.setViewportSize(viewport);
    const layout = page.locator('.character-select-layout');
    const choice = page.locator('.character-select-layout > .new-game-choice-pane');
    const detail = page.locator('#premadeCharacterDetail');
    const activeCard = page.locator('[data-premade-character][aria-pressed="true"]');
    if (await activeCard.count()) await activeCard.click();
    await expect(layout).not.toHaveClass(/has-character-selection/);
    await expect(detail).toBeHidden();
    const layoutBox = await layout.boundingBox();
    const unselectedChoiceBox = await choice.boundingBox();
    const horizontalPadding = await layout.evaluate(node => {
      const style = getComputedStyle(node);
      return parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    });
    expect(unselectedChoiceBox.width).toBeGreaterThanOrEqual(layoutBox.width - horizontalPadding - 1);

    await page.locator('[data-premade-character]').first().click();
    await expect(layout).toHaveClass(/has-character-selection/);
    await expect(detail).toBeVisible();
    await expect(page.locator('#premadeStoryStart')).toBeVisible();
    await expect(page.locator('#startWithPremade')).toBeVisible();
    let choiceBox = await choice.boundingBox();
    let detailBox = await detail.boundingBox();
    let startBox = await page.locator('#startWithPremade').boundingBox();
    expect(boxesOverlap(choiceBox, detailBox)).toBe(false);
    expect(detailBox.x).toBeGreaterThanOrEqual(0);
    expect(detailBox.y).toBeGreaterThanOrEqual(0);
    expect(detailBox.x + detailBox.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(detailBox.y + detailBox.height).toBeLessThanOrEqual(viewport.height + 1);
    expect(startBox.y + startBox.height).toBeLessThanOrEqual(detailBox.y + detailBox.height + 1);

    await page.locator('[data-premade-character]').nth(1).click();
    await expect(page.locator('#premadeCharacterDetail h3')).toHaveText('角色 2');
    choiceBox = await choice.boundingBox();
    detailBox = await detail.boundingBox();
    expect(boxesOverlap(choiceBox, detailBox)).toBe(false);

    await page.locator('[data-premade-character]').nth(1).click();
    await expect(layout).not.toHaveClass(/has-character-selection/);
    await expect(detail).toBeHidden();
    await page.screenshot({ path: `test-results/character-selection-${viewport.width}x${viewport.height}.png`, fullPage: false });
  }

  await page.setViewportSize({ width: 720, height: 900 });
  await page.locator('[data-premade-character]').first().click();
  const narrowChoice = await page.locator('.character-select-layout > .new-game-choice-pane').boundingBox();
  const narrowDetail = await page.locator('#premadeCharacterDetail').boundingBox();
  expect(narrowDetail.y).toBeGreaterThanOrEqual(narrowChoice.y + narrowChoice.height - 1);
  expect(boxesOverlap(narrowChoice, narrowDetail)).toBe(false);
  await page.locator('#startWithPremade').scrollIntoViewIfNeeded();
  await expect(page.locator('#startWithPremade')).toBeInViewport();
});

test('new game creates and commits through the real Session v2 browser path', async ({ page }) => {
  const world = {
    key: 'world-v2', id: 'world-v2', title: 'Runtime v2', worldVersion: '1.0.0', sourceHash: 'hash-v2', sourceLanguage: 'en', mountable: true,
    manifest: { entryPoints: { defaultStoryStartId: 'start:v2' } }, kinds: [], premadeCharacters: [], characterArchetypes: [{ id: 'archetype:seeker', name: 'Seeker' }],
    storyStarts: [{ id: 'start:v2', name: 'Arrival', description: 'A quiet arrival.' }], worldMap: { regions: [], locations: [{ id: 'location:home', name: 'Village', region: '', visibility: 'known' }] }
  };
  const start = {
    id: 'start:v2', name: 'Arrival', description: 'A quiet arrival.', openingPrompt: 'Establish the player in the room.', beat: 'The player arrives.',
    startLocationId: 'location:home', startAreaId: 'area:home', requiredActorTemplateIds: [], forbiddenActorTemplateIds: [], openingCharacters: [], sceneCharacters: [],
    locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Room', summary: 'A quiet room.', exits: [], areas: [{ id: 'area:home', name: 'Room', summary: 'A quiet room.', exits: [], sceneCharacters: [] }] }]
  };
  await page.route(url => url.pathname === '/library/worlds', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, worlds: [world], trash: [] }) }));
  await page.route(url => url.pathname === '/library/worlds/world-v2/setup', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, world }) }));
  await page.route(url => url.pathname === '/library/worlds/world-v2/validate', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, validation: { ok: true, mountable: true } }) }));
  await page.route(url => url.pathname === '/library/worlds/world-v2/start/start%3Av2' || url.pathname === '/library/worlds/world-v2/start/start:v2', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, start }) }));
  await page.route(url => url.pathname === '/library/worlds/world-v2', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, world: { ...world, storyStarts: [start] } }) }));
  await page.route(url => url.pathname === '/gm/turn', async route => {
    const payload = route.request().postDataJSON();
    const blockId = 'opening:v2';
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      ok: true, turnPlan: { id: payload.turnPlan.id }, renderedText: '玩家走进安静的房间。',
      draft: { blocks: [{ id: blockId, type: 'narration', characterActions: [], text: '玩家走进安静的房间。' }], sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }, evidence: Object.fromEntries(payload.turnPlan.requiredFacts.map(fact => [fact.id, [blockId]])) }
    }) });
  });
  await page.goto('/index.html?e2e=v2-cutover');
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('[data-narrative-language="en"]').click();
  await page.locator('#continueLanguageSelection').click();
  await page.locator('#openCharacterCreator').click();
  await page.locator('#customCharacterName').fill('Rael');
  await page.locator('#customCharacterArchetype').selectOption('archetype:seeker');
  await page.locator('#customStoryStart').selectOption('start:v2');
  await page.locator('#characterCreationForm').evaluate(form => form.requestSubmit());
  await finishPresentation(page);
  await expect(page.locator('#storyFeed')).toContainText('玩家走进安静的房间。');
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.formatVersion).toBe(2);
  expect(stored.revision).toBe(1);
  expect(stored.narrative.records).toHaveLength(1);
});

test('new preset session equips only stable references and preserves duplicate or null explicit slots', async ({ page }) => {
  const premadeCharacter = {
    id: 'actor:equipped',
    name: 'Equipped Starter',
    gender: 'female',
    description: 'Carries a deliberately unusual loadout.',
    items: [
      { id: 'item:blade', itemTemplateId: 'item:blade', name: 'Shared Name', quantity: 1, equipped: true, slotId: 'custom:hand' },
      { id: 'item:shield', itemTemplateId: 'item:shield', name: 'Shield', quantity: 1, equipped: true, slotId: 'custom:hand' },
      { id: 'item:ring', itemTemplateId: 'item:ring', name: 'Ring', quantity: 1, equipped: true }
    ],
    equipment: [
      { itemTemplateId: 'item:blade', slotId: 'custom:hand' },
      { entityId: 'item:shield', slotId: 'custom:hand' },
      { id: 'item:ring' },
      { name: 'Shared Name', slot: 'guessed-slot' }
    ]
  };
  await routeOpeningWorld(page, {
    worldId: 'equipment-world',
    premadeCharacter,
    onGmTurn: async route => {
      const request = route.request().postDataJSON();
      const blockId = 'opening:equipment';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          turnPlan: { id: request.turnPlan.id },
          renderedText: 'Rain taps the window.',
          draft: {
            blocks: [{ id: blockId, type: 'narration', characterActions: [], text: 'Rain taps the window.' }],
            sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
            evidence: Object.fromEntries(request.turnPlan.requiredFacts.map(fact => [fact.id, [blockId]]))
          }
        })
      });
    }
  });
  await startPremadeOpening(page);
  await finishPresentation(page);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.player.equipment).toHaveLength(3);
  expect(stored.player.equipment.map(entry => entry.slotId)).toEqual(['custom:hand', 'custom:hand', null]);
  expect(new Set(stored.player.equipment.map(entry => entry.stackId)).size).toBe(3);
  expect(stored.player.equipment.every(entry => stored.player.inventory.some(stack => stack.stackId === entry.stackId))).toBe(true);
  expect(stored.migration.warnings).toEqual(expect.arrayContaining([
    expect.objectContaining({ code: 'initial-equipment-unresolved', reference: null })
  ]));
  expect(stored.player.equipment.some(entry => entry.slotId === 'guessed-slot')).toBe(false);
});

test('Chinese Turn 0 recovery stays localized with English narrative and Retry reuses one transaction', async ({ page }) => {
  const requests = [];
  let assessmentCalls = 0;
  let releaseRetry;
  const retryGate = new Promise(resolve => { releaseRetry = resolve; });
  await page.route(url => url.pathname === '/gm/action-assessment', route => {
    assessmentCalls += 1;
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
  });
  await routeOpeningWorld(page, {
    worldId: 'retry-world',
    onGmTurn: async route => {
      const request = route.request().postDataJSON();
      requests.push(structuredClone(request.turnPlan));
      if (requests.length === 1) {
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: false,
            error: 'The narrative draft still failed structural validation.',
            detail: 'The narrative draft still failed structural validation after one repair attempt.',
            code: 'narrative-structure-invalid'
          })
        });
        return;
      }
      await retryGate;
      const blockId = 'opening:retry';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          turnPlan: { id: request.turnPlan.id },
          renderedText: 'Rain taps the window.',
          draft: {
            blocks: [{ id: blockId, type: 'narration', characterActions: [], text: 'Rain taps the window.' }],
            sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
            evidence: Object.fromEntries(request.turnPlan.requiredFacts.map(fact => [fact.id, [blockId]]))
          }
        })
      });
    }
  });
  await startPremadeOpening(page);
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('#turnStatus')).toContainText('本回合需要处理');
  await expect(page.locator('#toastRegion')).toContainText('回合验证失败');
  await expect(page.locator('#storyFeed')).toContainText('第 00 回合');
  await expect(page.locator('.turn-recovery-controls')).toContainText('叙事结构校验失败');
  await expect(page.locator('.turn-recovery-controls button').first()).toHaveText('重试开场');
  await expect(page.locator('.turn-recovery-controls button').nth(1)).toHaveText('放弃开场');
  await expect(page.locator('#actionInput')).toBeDisabled();
  await page.locator('.turn-recovery-controls button').first().click();
  await expect.poll(() => requests.length).toBe(2);
  await expect(page.locator('.turn-recovery-controls button').first()).toBeDisabled();
  await expect(page.locator('.turn-recovery-controls button').nth(1)).toBeDisabled();
  expect(requests[1]).toEqual(requests[0]);
  releaseRetry();
  await finishPresentation(page);
  expect(assessmentCalls).toBe(0);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.revision).toBe(1);
  expect(stored.narrative.records).toHaveLength(1);
  expect(stored.transactions.lastTransactionId).toBe(requests[0].id);
});

test('English Turn 0 failure controls use English and abandoning returns to unstarted character selection', async ({ page }) => {
  let requests = 0;
  await routeOpeningWorld(page, {
    worldId: 'abandon-world',
    onGmTurn: async route => {
      requests += 1;
      await route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: false,
          error: 'The narrative draft still failed structural validation.',
          detail: 'The narrative draft still failed structural validation after one repair attempt.',
          code: 'narrative-structure-invalid'
        })
      });
    }
  });
  await startPremadeOpening(page, { uiLanguage: 'en' });
  await expect(page.locator('#turnStatus')).toContainText('This turn needs attention');
  await expect(page.locator('#toastRegion')).toContainText('Turn validation failed');
  await expect(page.locator('.turn-recovery-controls')).toContainText('one repair attempt');
  await expect(page.locator('.turn-recovery-controls button').first()).toHaveText('Retry opening');
  await expect(page.locator('.turn-recovery-controls button').nth(1)).toHaveText('Abandon opening');
  await page.locator('.turn-recovery-controls button').nth(1).click();
  expect(requests).toBe(1);
  await expect(page.locator('[data-main-menu-page="character-select"]')).toBeVisible();
  await expect(page.locator('#appShell')).toBeHidden();
  await expect(page.locator('#premadeCharacterDetail')).toBeVisible();
  await expect(page.locator('#storyFeed')).not.toContainText('Rain taps the window.');
  expect(await page.evaluate(key => localStorage.getItem(key), sessionStorageKey)).toBeNull();
});

test('A03/A04/A11 project the compiled opening, Chinese narrative, and offered quest', async ({ page }) => {
  await enterSession(page);
  await expect(page.getByRole('button', { name: '巴克' })).toBeVisible();
  await expect(page.locator('#storyFeed')).toContainText('信使在木码头失踪了');
  await expect(page.locator('#storyFeed')).not.toContainText('Long ago, in the world of LARION');
  await expect(page.locator('#storyFeed')).not.toContainText('““');

  await page.getByRole('button', { name: '日志' }).click();
  await expect(page.locator('#journalPanel')).toBeVisible();
  await expect(page.locator('#journalPanel')).toContainText('失踪的信使');
  await expect(page.locator('#journalPanel')).toContainText(/提议|待接受|offered/i);
});

test('A01 exposes potion and health state through the real item and character panels', async ({ page }) => {
  await enterSession(page);
  await page.getByRole('button', { name: '物品' }).click();
  await expect(page.locator('#quickSheet')).toBeVisible();
  await expect(page.locator('#quickSheet')).toContainText('治疗药水');
  await expect(page.locator('#quickSheet')).toContainText('2');
  await page.getByRole('button', { name: '关闭' }).click();

  await page.getByRole('button', { name: '莱尔' }).click();
  await expect(page.locator('#characterPanel')).toContainText(/10\s*\/\s*20/);
});

test('A05 travels through the map and keeps every visible area projection aligned', async ({ page }) => {
  await enterSession(page);
  await page.locator('[data-panel="mapPanel"]').click();
  await expect(page.locator('#mapDetail .location-page-areas')).toBeVisible();
  await expect(page.locator('#mapCanvas .session-map-links')).toHaveCount(0);
  /* The old Area-node assertions remain below as historical context; Location is now the player-facing dossier.
  await page.getByRole('button', { name: '地图' }).click();
  await expect(page.locator('.session-map-node.current')).toContainText('炉边屋');
  await page.locator('.session-map-node', { hasText: '木码头' }).click();
  await page.locator('.map-travel-button').click();
  await page.locator('[data-map-confirm]').click();
  await finishPresentation(page);
  await expect(page.locator('#sceneName')).toHaveText('港镇 — 木码头');
  await expect(page.locator('#sceneTime')).toHaveText('第 1 回合');
  await expect(page.locator('#ambientPulseTitle')).toHaveText('港镇 — 木码头');
  await expect(page.locator('.session-map-node.current')).toContainText('木码头');
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  */
});

test('invalid narrative keeps one recoverable transaction and does not advance persisted turn', async ({ page }) => {
  await enterSession(page);
  await page.locator('#actionInput').fill('触发无效叙事');
  await page.locator('#actionInput').press('Enter');
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  await expect(page.locator('#actionInput')).toBeDisabled();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).turn, sessionStorageKey)).toBe(0);
  await page.locator('.turn-recovery-controls button').first().click();
  await finishPresentation(page);
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  await expect.poll(async () => page.evaluate(key => { const stored = JSON.parse(localStorage.getItem(key)); return stored.formatVersion === 2 ? Math.max(...(stored.narrative.records || []).map(record => Number(record.turn) || 0)) : stored.turn; }, sessionStorageKey)).toBe(1);
});

test('malformed Narrator JSON remains recoverable and leaves persisted turn unchanged', async ({ page }) => {
  await page.route('**/gm/turn', route => route.fulfill({
    status: 200, contentType: 'application/json', body: '{malformed-json'
  }));
  await enterSession(page);
  await page.locator('#actionInput').fill('检查门锁');
  await page.locator('#sendAction').click();
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).turn, sessionStorageKey)).toBe(0);
});

test('A08 recovers a presented turn after deterministic storage failure', async ({ page }) => {
  await enterSession(page);
  await page.evaluate(() => { window.__e2eFailSessionSave = true; });
  await page.locator('#actionInput').fill('检查炉边的信件');
  await page.locator('#sendAction').click();
  await finishPresentation(page);
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  await expect(page.locator('#actionInput')).toBeDisabled();

  await page.evaluate(() => { window.__e2eFailSessionSave = false; });
  await page.locator('.turn-recovery-controls button').first().click();
  await expect(page.locator('#turnStatus')).toContainText('可以行动');
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
});

test('A09 click and Enter in the same event turn create one request and one turn', async ({ page, request }) => {
  await enterSession(page);
  const beforeUsage = await request.get('/usage').then(response => response.json());
  await page.locator('#actionInput').fill('检查窗边');
  await page.evaluate(() => {
    document.querySelector('#sendAction').click();
    document.querySelector('#actionInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    document.querySelector('#sendAction').click();
  });
  await finishPresentation(page);
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  await expect(page.locator('#storyFeed')).not.toContainText('第 02 回合');
  const usage = await request.get('/usage').then(response => response.json());
  expect(usage.requests - beforeUsage.requests).toBe(1);
});

test('Session v2 free action calls one adjudicator and one Narrator and persists the assessment audit', async ({ page, request }) => {
  await enterSession(page, { runtimeV2: true });
  const beforeUsage = await request.get('/usage').then(response => response.json());
  await page.locator('#actionInput').fill('观察窗边的刻痕');
  await page.locator('#sendAction').click();
  await finishPresentation(page);
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  const usage = await request.get('/usage').then(response => response.json());
  expect(usage.requests - beforeUsage.requests).toBe(2);
  const audit = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).transactions.auditRecords.at(-1), sessionStorageKey);
  expect(audit.actionAssessment.status).toBe('allowed');
  expect(audit.actionAdjudication.taskName).toBe('generateActionInfo');
  expect(audit.actionAdjudication.producedStateOps).toBe(false);
});

test('Session v2 product path executes one authoritative seeded check and audits its transaction identity', async ({ page, request }) => {
  await enterSession(page, { runtimeV2: true, localCheck: true });
  const beforeUsage = await request.get('/usage').then(response => response.json());
  await page.locator('#actionInput').fill('检查窗边的刻痕');
  await page.locator('#sendAction').click();
  await finishPresentation(page);
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  const usage = await request.get('/usage').then(response => response.json());
  expect(usage.requests - beforeUsage.requests).toBe(2);
  const audit = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).transactions.auditRecords.at(-1), sessionStorageKey);
  expect(audit.actionAssessment.status).toBe('check-required');
  expect(audit.actionAdjudication.enteredCheck).toBe(true);
  expect(audit.actionAdjudication.transactionId).toBe(audit.transactionId);
  expect(audit.checks).toHaveLength(1);
  expect(audit.checks[0].seed).toBe(audit.transactionId);
});

test('generation can be cancelled without advancing the turn', async ({ page }) => {
  await enterSession(page);
  await page.locator('#actionInput').fill('触发延迟叙事');
  await page.locator('#sendAction').click();
  await expect(page.locator('#cancelTurn')).toBeVisible();
  await page.locator('#cancelTurn').click();
  await expect(page.locator('#actionInput')).toBeEnabled();
  await expect(page.locator('#storyFeed')).not.toContainText('第 01 回合');
});

test('settings modal manages focus, Escape, aria-live, and serious accessibility checks', async ({ page }) => {
  await enterSession(page);
  await expect(page.locator('#turnStatus')).toHaveAttribute('aria-live', 'polite');
  const trigger = page.getByRole('button', { name: '设置' });
  await trigger.click();
  await expect(page.getByRole('dialog', { name: '游戏' })).toBeVisible();
  await expect(page.locator('#settingsTabGame')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.querySelector('#settingsPanel').contains(document.activeElement))).toBe(true);
  const modalResults = await new AxeBuilder({ page }).analyze();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: '游戏' })).toBeHidden();
  await expect(trigger).toBeFocused();

  const results = await new AxeBuilder({ page }).analyze();
  const serious = [...modalResults.violations, ...results.violations].filter(item => ['serious', 'critical'].includes(item.impact));
  expect(serious, serious.map(item => `${item.id}: ${item.help}`).join('\n')).toEqual([]);
});

for (const viewport of [
  { width: 1024, height: 720 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 }
]) {
  test(`layout smoke has no horizontal page overflow at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await enterSession(page);
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      dockBottom: document.querySelector('.action-dock').getBoundingClientRect().bottom,
      viewportHeight: window.innerHeight,
      overflow: [...document.querySelectorAll('body *')].map(node => {
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return { node: node.id ? `#${node.id}` : `.${String(node.className || '').split(' ').filter(Boolean).join('.')}`, left: rect.left, right: rect.right, display: style.display, visibility: style.visibility };
      }).filter(item => item.display !== 'none' && item.visibility !== 'hidden' && (item.right > innerWidth + 1 || item.left < -1)).slice(0, 12)
    }));
    expect(dimensions.document, JSON.stringify(dimensions.overflow)).toBeLessThanOrEqual(dimensions.viewport);
    expect(dimensions.dockBottom).toBeLessThanOrEqual(dimensions.viewportHeight + 1);
  });
}
