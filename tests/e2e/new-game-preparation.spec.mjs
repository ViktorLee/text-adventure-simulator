import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const setups = new Map();
const evidenceRoot = path.resolve('.cache/new-game-evidence');
const storageKey = 'text-adventure-current-session-v2';
test.describe.configure({ timeout: 180_000 });
test.use({ actionTimeout: 10_000 });
test.beforeAll(async ({ request }) => {
  test.setTimeout(180_000);
  fs.mkdirSync(evidenceRoot, { recursive: true });
  for (const [id, file] of [['setup-larion', 'official-world-larion-20260910.json'], ['setup-dnd', 'custom-world-dnd-de-20260917.json']]) {
    const existing = await request.get('/library/worlds/' + id + '/setup', { timeout: 120_000 });
    if (existing.ok()) { setups.set(id, (await existing.json()).world); continue; }
    const sourceText = fs.readFileSync(path.resolve('docs/voyage-reference/world-packages', file), 'utf8');
    const response = await request.post('/library/worlds/import', { timeout: 120_000,
      data: { sourceText, fileName: file, id, title: id === 'setup-larion' ? 'Larion' : 'DND', worldVersion: '1.0.0' } });
    expect(response.status(), await response.text()).toBe(201);
    const setup = await request.get('/library/worlds/' + id + '/setup', { timeout: 120_000 });
    expect(setup.ok()).toBe(true);
    setups.set(id, (await setup.json()).world);
  }
});

async function openPreparation(page, id) {
  await page.goto('/index.html?e2e=real-preparation');
  await page.evaluate(() => {
    window.preparationToasts = [];
    new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
      window.preparationToasts.push(node.textContent);
    }))).observe(document.querySelector('#toastRegion'), { childList: true });
  });
  await page.locator('#enterGame').click();
  await page.locator('[data-new-game-world="' + id + '"]').click();
  await expect(page.locator('#newGameWorldSummary')).toContainText(setups.get(id).title);
  await expect(page.locator('#continueWorldSelection')).toBeEnabled();
  await screenshot(page, id + '-world-selection');
  await page.locator('#continueWorldSelection').click();
  await page.locator('[data-narrative-language="en"]').click();
  await page.locator('#continueLanguageSelection').click();
  await expect(page.locator('[data-main-menu-page="character-select"]')).toBeVisible();
}
async function openJourneyReview(page) {
  await page.locator('#openJourneyReview').click();
  await expect(page.locator('[data-main-menu-page="journey-review"]')).toBeVisible();
}
async function tab(page, name) {
  await page.locator('[data-preparation-tab="' + name + '"]').click();
  await expect(page.locator('[data-preparation-panel="' + name + '"]')).toBeVisible();
  for (const other of ['story', 'mode', 'character'].filter(value => value !== name)) {
    await expect(page.locator('[data-preparation-panel="' + other + '"]')).toBeHidden();
  }
}
async function editorTab(page, name) {
  await page.locator('[data-character-editor-tab="' + name + '"]').click();
}
async function previewReady(page) {
  await expect(page.locator('#customCharacterPreviewValidation')).toContainText(/可以保存|Ready to save/);
}
async function screenshot(page, name) {
  await page.screenshot({ path: path.join(evidenceRoot, name + '.png'), fullPage: true });
}
async function assertLayout(page) {
  await expect(page.locator('[data-main-menu-page="character-select"]')).toBeVisible();
  const nav = await page.locator('.preparation-layout > .setup-side-tabs').boundingBox();
  const main = await page.locator('.preparation-main').boundingBox();
  expect(nav.x + nav.width).toBeLessThanOrEqual(main.x + 1);
  const tabs = await page.locator('[data-preparation-tab]').evaluateAll(nodes => nodes.map(node => {
    const b = node.getBoundingClientRect(); return { x: b.x, y: b.y, bottom: b.bottom };
  }));
  expect(tabs[1].y).toBeGreaterThanOrEqual(tabs[0].bottom);
  expect(tabs[2].y).toBeGreaterThanOrEqual(tabs[1].bottom);
  expect(tabs.every(item => Math.abs(item.x - tabs[0].x) < 2)).toBe(true);
  const button = page.locator('#openJourneyReview');
  await expect(button).toBeInViewport();
  expect(await button.evaluate(node => {
    const b = node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
  })).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
async function finishOpening(page) {
  await expect.poll(async () => {
    const failure = await page.evaluate(() => (window.preparationToasts || []).find(text => /无法开始会话|Unable to start session/.test(text)));
    if (failure) throw new Error(failure);
    return page.locator('#mainMenu').isHidden();
  }, { timeout: 60_000 }).toBe(true);
  await expect.poll(async () => await page.locator('#dialogueLayer').isVisible()
    || ['idle', 'error'].includes(await page.locator('#turnStatus').getAttribute('data-state')), { timeout: 30_000 }).toBe(true);
  if (await page.locator('#dialogueLayer').isVisible()) await page.locator('#dialogueNext').click();
  await expect(page.locator('#dialogueLayer')).toBeHidden();
  await expect(page.locator('#turnStatus')).not.toHaveAttribute('data-state', 'busy');
  await expect.poll(async () => (await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey))?.narrative?.records?.length || 0).toBeGreaterThan(0);
}
async function saveAndReload(page, request) {
  const session = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
  const responsePromise = page.waitForResponse(response => response.url().endsWith('/library/saves') && response.request().method() === 'POST');
  await page.locator('#quickSave').click();
  expect((await responsePromise).status()).toBe(201);
  const saved = await request.get('/library/saves/' + session.sessionId).then(response => response.json());
  expect(saved.save.state.player).toEqual(session.player);
  expect(saved.save.state.settings.worldGameMode).toEqual(session.settings.worldGameMode);
  await page.reload();
  await expect(page.locator('#continueSession')).toBeEnabled();
  await page.locator('#continueSession').click();
  await expect(page.locator('#mainMenu')).toBeHidden({ timeout: 60_000 });
  const after = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
  expect(after.player).toEqual(session.player);
  expect(after.settings.worldGameMode).toEqual(session.settings.worldGameMode);
  return session;
}

test('real Larion: searchable openings, authored modes, preset edit and durable session', async ({ page, request }) => {
  const errors = [];
  const narratorRequests = [];
  page.on('request', request => { if (new URL(request.url()).pathname === '/gm/turn') narratorRequests.push(request.postDataJSON()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openPreparation(page, 'setup-larion');
  const setup = setups.get('setup-larion');
  await assertLayout(page);
  const start = setup.storyStarts.filter(item => item.playable).sort((a, b) => (b.description || '').length - (a.description || '').length)[0];
  await page.locator('#storyStartSearch').fill(start.name);
  await page.locator('[data-story-start="' + start.id + '"]').click();
  await expect(page.locator('#storyStartDetail')).toContainText(start.description);
  const detail = page.locator('#storyStartDetail');
  const scrollRange = await detail.evaluate(node => node.scrollHeight - node.clientHeight);
  if (scrollRange > 0) {
    const before = await page.locator('#openJourneyReview').boundingBox();
    await detail.hover();
    await page.mouse.wheel(0, 1000);
    await expect.poll(() => detail.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
    const after = await page.locator('#openJourneyReview').boundingBox();
    expect(Math.abs(before.y - after.y)).toBeLessThan(1);
  }
  await screenshot(page, 'larion-openings-1600');
  await tab(page, 'mode');
  const mode = setup.gameModes.at(-1);
  await page.locator('[data-game-mode="' + mode.id + '"]').click();
  await expect(page.locator('#gameModeList')).toContainText(mode.description);
  if (mode.instructions && mode.instructions !== mode.description) {
    expect(await page.locator('#gameModeList').innerText()).not.toContain(mode.instructions);
  }
  await screenshot(page, 'larion-modes-1600');
  await tab(page, 'character');
  await expect(page.locator('#premadeCharacterList > :first-child')).toHaveAttribute('id', 'openCharacterCreator');
  const preset = setup.premadeCharacters[0];
  await page.locator('[data-premade-character="' + preset.id + '"]').click();
  await expect(page.locator('[data-premade-character="' + preset.id + '"]')).toHaveAttribute('aria-pressed', 'true');
  await screenshot(page, 'larion-character-1600');
  await page.locator('#customizePremade').click();
  await previewReady(page);
  await editorTab(page, 'background');
  const background = '曾在北境守卫一座旧图书馆。\n如今带着未寄出的信出发。';
  await page.locator('[data-creator-field="background"]').fill(background);
  await screenshot(page, setup.key + '-background');
  await editorTab(page, 'portrait');
  await page.route('https://example.invalid/portrait.png', route => route.fulfill({ status: 404, body: '' }));
  await page.locator('[data-creator-field="portraitUrl"]').fill('https://example.invalid/portrait.png');
  await expect(page.locator('#customCharacterPreviewArt')).toHaveClass(/remote-art-broken/);
  await page.locator('#saveCharacterDraft').click();
  await expect(page.locator('[data-main-menu-page="character-select"]')).toBeVisible();
  await expect(page.locator('[data-story-start="' + start.id + '"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-game-mode="' + mode.id + '"]')).toHaveAttribute('aria-selected', 'true');
  await page.locator('#editCharacterDraft').click();
  await editorTab(page, 'background');
  await expect(page.locator('[data-creator-field="background"]')).toHaveValue(background);
  await page.locator('#saveCharacterDraft').click();
  await openJourneyReview(page);
  await expect(page.locator('#reviewCharacterName')).toContainText(preset.name);
  await expect(page.locator('#reviewStoryTitle')).toHaveText(start.name);
  await expect(page.locator('#reviewModeTitle')).toHaveText(mode.name);
  await page.locator('#startAdventure').click();
  await finishOpening(page);
  const session = await saveAndReload(page, request);
  expect(session.worldRef.storyStartId).toBe(start.id);
  expect(session.settings.worldGameMode).toEqual(mode);
  expect(session.player.background).toBe(background);
  expect(session.player.portraitUrl).toBe('https://example.invalid/portrait.png');
  expect(session.player.creation).toEqual(preset.creation);
  const editedInventory = session.player.inventory;
  await openPreparation(page, 'setup-larion');
  await tab(page, 'character');
  await page.locator('[data-premade-character="' + preset.id + '"]').click();
  await openJourneyReview(page);
  await page.locator('#startAdventure').click();
  await finishOpening(page);
  const direct = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
  expect(direct.player.background).toBe(preset.description);
  expect(direct.player.creation).toEqual(preset.creation);
  expect(direct.player.inventory).toEqual(editedInventory);
  expect(narratorRequests.length).toBeGreaterThan(0);
  expect(narratorRequests[0].turnPlan.narrativeBrief.worldInstructions.gameMode).toEqual(session.settings.worldGameMode);
  expect(JSON.stringify(narratorRequests[0].turnPlan.narrativeBrief)).toContain(background.split('\n')[0]);
  expect(errors).toEqual([]);
});

test('real DND: empty preset grid, dynamic optional traits, multiple selections, grants and smaller layout', async ({ page, request }) => {
  const errors = [];
  const narratorRequests = [];
  page.on('request', request => { if (new URL(request.url()).pathname === '/gm/turn') narratorRequests.push(request.postDataJSON()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1100, height: 760 });
  await openPreparation(page, 'setup-dnd');
  const setup = setups.get('setup-dnd');
  await assertLayout(page);
  expect(await page.locator('[data-story-start] strong').allTextContents()).toEqual(setup.storyStarts.map(start => start.name));
  const blocked = setup.storyStarts.find(start => !start.playable && /STORY START LIST/i.test(start.name));
  const blockedCard = page.locator('[data-story-start="' + blocked.id + '"]');
  await blockedCard.click();
  await expect(page.locator('#storyStartDetail')).toContainText(blocked.description);
  await expect(page.locator('#storyStartDetail')).toContainText('缺少起始地点');
  await expect(blockedCard).not.toContainText('缺少起始地点');
  await openJourneyReview(page);
  await expect(page.locator('#startAdventure')).toBeDisabled();
  await expect(page.locator('#journeyReviewNotice')).toContainText(/故事开场|story opening/i);
  await page.locator('#journeyReviewNotice').click();
  await screenshot(page, 'dnd-unavailable-opening-1100');
  const playableStart = setup.storyStarts.find(start => start.playable && start.locations?.some(location => location.region));
  await page.locator('[data-story-start="' + playableStart.id + '"]').click();
  await expect(page.locator('.story-start-map-preview')).toBeVisible();
  await expect(page.locator('.story-start-map-location')).toContainText(playableStart.locations[0].name);
  expect(await page.locator('.story-start-map-preview').evaluate(node => getComputedStyle(node).pointerEvents)).toBe('none');
  await openJourneyReview(page);
  await expect(page.locator('#startAdventure')).toBeDisabled();
  await page.locator('#journeyReviewNotice').click();
  await screenshot(page, 'dnd-openings-1100');
  await tab(page, 'mode');
  const mode = setup.gameModes[1] || setup.gameModes[0];
  await page.locator('[data-game-mode="' + mode.id + '"]').click();
  await expect(page.locator('#gameModeList')).toContainText(mode.description);
  await screenshot(page, 'dnd-modes-1100');
  await tab(page, 'character');
  await expect(page.locator('[data-premade-character]')).toHaveCount(0);
  await expect(page.locator('.preparation-header #characterSelectWorldHero')).toHaveCount(1);
  await expect(page.locator('.preparation-character-layout #characterSelectWorldHero')).toHaveCount(0);
  const newCard = page.locator('#openCharacterCreator');
  await expect(newCard).toBeVisible();
  expect((await newCard.boundingBox()).width).toBeLessThan(350);
  await screenshot(page, 'dnd-empty-grid-1100');
  await newCard.click();
  await expect(page.locator('[data-character-editor-tab^="category:"]')).toHaveCount(setup.characterCreation.categories.length);
  const nameInput = page.locator('[data-creator-field="name"]');
  await nameInput.pressSequentially('Mira Vale', { delay: 30 });
  await expect(nameInput).toHaveValue('Mira Vale');
  const choose = async name => {
    const trait = setup.characterCreation.traits.find(item => item.name === name);
    const category = setup.characterCreation.categories.find(item => item.traitIds.includes(trait.id));
    await editorTab(page, 'category:' + category.id);
    await page.locator('[data-creator-trait="' + trait.id + '"]').check();
    await previewReady(page);
  };
  await choose('Human');
  await choose('Elf');
  await expect(page.locator('[data-creator-trait="trait:Human"]')).toBeChecked();
  await expect(page.locator('[data-creator-trait="trait:Elf"]')).toBeChecked();
  await page.locator('[data-creator-trait="trait:Elf"]').uncheck();
  await previewReady(page);
  await expect(page.locator('[data-creator-trait="trait:Human"]')).toBeChecked();
  await choose('Wizard');
  await choose('School of Abjuration');
  await choose('Commoner Gear');
  await screenshot(page, 'dnd-trait-categories-1100');
  await editorTab(page, 'attributes');
  await expect(page.locator('[data-creator-attribute]')).toHaveCount(6);
  await page.locator('[data-creator-attribute="intelligence"]').fill('10');
  await previewReady(page);
  await screenshot(page, 'dnd-attributes-1100');
  await editorTab(page, 'background');
  const background = 'I repaired lamps in the old quarter.\nA missing ledger brought me here.';
  await page.locator('[data-creator-field="background"]').fill(background);
  await screenshot(page, setup.key + '-background');
  await editorTab(page, 'portrait');
  await page.route('https://portrait.test/mira.svg', route => route.fulfill({ contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240"><rect width="200" height="240" fill="#334b51"/><circle cx="100" cy="80" r="40" fill="#ceb58a"/></svg>' }));
  await page.locator('[data-creator-field="portraitUrl"]').fill('https://portrait.test/mira.svg');
  await expect.poll(() => page.locator('#customCharacterPreviewArt img').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  await screenshot(page, 'dnd-portrait-1100');
  await page.locator('#saveCharacterDraft').click();
  await expect(page.locator('#premadeCharacterDetail')).toContainText('Mira Vale');
  await page.locator('#editCharacterDraft').click();
  await editorTab(page, 'background');
  await expect(page.locator('[data-creator-field="background"]')).toHaveValue(background);
  await page.locator('#saveCharacterDraft').click();
  await assertLayout(page);
  await screenshot(page, 'dnd-ready-1100');
  await openJourneyReview(page);
  await expect(page.locator('#reviewCharacterName')).toHaveText('Mira Vale');
  await expect(page.locator('#reviewCharacterDetails')).toContainText(/Attributes|属性/);
  await expect(page.locator('#reviewCharacterDetails')).toContainText(/Resources|资源/);
  const reviewMain = await page.locator('.journey-review-main').boundingBox();
  const reviewCharacter = await page.locator('.journey-character-card').boundingBox();
  expect(reviewCharacter.width).toBeGreaterThan(reviewMain.width);
  await page.locator('#startAdventure').click();
  await finishOpening(page);
  const session = await saveAndReload(page, request);
  expect(session.player.name).toBe('Mira Vale');
  expect(session.settings.worldGameMode).toEqual(mode);
  expect(session.player.background).toBe(background);
  expect(session.player.portraitUrl).toBe('https://portrait.test/mira.svg');
  expect(session.player.creation.selectedTraitIds).toEqual(expect.arrayContaining(['trait:Human', 'trait:Wizard', 'trait:School of Abjuration', 'trait:Commoner Gear']));
  expect(session.player.creation.attributeValues.intelligence).toBe(10);
  expect(session.player.abilities.length).toBeGreaterThan(0);
  expect(session.player.inventory.find(item => item.name === 'Rations').quantity).toBe(3);
  expect(narratorRequests.length).toBeGreaterThan(0);
  expect(narratorRequests[0].turnPlan.narrativeBrief.worldInstructions.gameMode).toEqual(session.settings.worldGameMode);
  expect(JSON.stringify(narratorRequests[0].turnPlan.narrativeBrief)).toContain(background.split('\n')[0]);
  expect(errors).toEqual([]);
});

test('default-rule fallback, draft navigation, world isolation and menu controls', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1100, height: 760 });
  // Only the absent-mode presentation is a fixture; preview still uses the imported DND package.
  await page.route(url => url.pathname === '/library/worlds/setup-dnd/setup', route =>
    route.fulfill({ json: { ok: true, world: { ...setups.get('setup-dnd'), gameModes: [] } } }));
  await openPreparation(page, 'setup-dnd');
  await tab(page, 'mode');
  await expect(page.locator('#gameModeEmpty')).toBeVisible();
  await expect(page.locator('[data-game-mode]')).toHaveCount(0);
  await openJourneyReview(page);
  await expect(page.locator('#reviewModeTitle')).toContainText(/默认|default/);
  await expect(page.locator('#startAdventure')).toBeDisabled();
  await page.locator('#journeyReviewNotice').click();
  await expect(page.locator('[data-preparation-panel="character"]')).toBeVisible();
  await page.locator('#openCharacterCreator').click();
  await page.locator('[data-creator-field="name"]').fill('Retained draft');
  await editorTab(page, 'background');
  await page.locator('[data-creator-field="background"]').fill('A draft carried through navigation.');
  await page.locator('#backFromCharacterCreator').click();
  await page.locator('#openCharacterCreator').click();
  await editorTab(page, 'identity');
  await expect(page.locator('[data-creator-field="name"]')).toHaveValue('Retained draft');
  await page.locator('#cancelCharacterDraft').click();
  await page.locator('#backToLanguageSelection').click();
  await page.locator('[data-narrative-language="zh-CN"]').click();
  await page.locator('#continueLanguageSelection').click();
  await tab(page, 'character');
  await page.locator('#openCharacterCreator').click();
  await editorTab(page, 'background');
  await expect(page.locator('[data-creator-field="background"]')).toHaveValue('A draft carried through navigation.');
  await page.locator('#cancelCharacterDraft').click();
  await page.locator('#backToLanguageSelection').click();
  await page.locator('#backToLanguageWorld').click();
  await page.locator('[data-new-game-world="setup-larion"]').click();
  await expect(page.locator('#continueWorldSelection')).toBeEnabled();
  await page.locator('#continueWorldSelection').click();
  await page.locator('#continueLanguageSelection').click();
  await tab(page, 'character');
  await page.locator('#openCharacterCreator').click();
  await editorTab(page, 'identity');
  await expect(page.locator('[data-creator-field="name"]')).toHaveValue('');
  await expect(page.locator('[data-character-editor-tab^="category:"]')).toHaveCount(8);
  await screenshot(page, 'larion-dynamic-editor-1100');
  await page.locator('#cancelCharacterDraft').click();
  await page.locator('#openPreparationSettings').click();
  await expect(page.locator('#settingsPanel')).toBeVisible();
  await page.locator('#settingsPanel .close-panel').click();
  await page.locator('#backToLanguageSelection').click();
  await page.locator('#backToLanguageWorld').click();
  await page.locator('#backFromWorldSelect').click();
  // Exercise the exit UI without terminating the shared isolated test server.
  let shutdownRequested = false;
  await page.route(url => url.pathname === '/service/shutdown', route => {
    shutdownRequested = true;
    return route.fulfill({ json: { ok: true } });
  });
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#leaveGame').click();
  await expect(page).toHaveURL('about:blank');
  expect(shutdownRequested).toBe(true);
  expect(errors).toEqual([]);
});
