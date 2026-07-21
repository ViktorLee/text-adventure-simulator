import { createRequire } from 'node:module';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const require = createRequire(import.meta.url);
const { createBrowserSession } = require('./fixtures.cjs');
const sessionStorageKey = 'text-adventure-current-session-v2';

async function prepareSessionPage(page, options = {}) {
  const session = createBrowserSession(options);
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
    body: JSON.stringify({ ok: true, world: { id: 'fixture-world', title: '测试世界' } })
  }));
  await page.goto('/index.html?e2e=task11');
  await expect(page.getByRole('button', { name: /继续当前会话/ })).toBeEnabled();
}

async function enterSession(page, options = {}) {
  await prepareSessionPage(page, options);
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#sceneName')).toHaveText('炉边屋');
  await expect(page.locator('#turnStatus')).toContainText('可以行动');
}

async function finishPresentation(page) {
  await expect(page.locator('#dialogueLayer')).toBeVisible();
  await page.locator('#dialogueNext').click();
  await expect(page.locator('#dialogueLayer')).toBeHidden();
}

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
  await page.getByRole('button', { name: '地图' }).click();
  await expect(page.locator('.session-map-node.current')).toContainText('炉边屋');
  await page.locator('.session-map-node', { hasText: '木码头' }).click();
  await page.locator('.map-travel-button').click();
  await page.locator('[data-map-confirm]').click();
  await finishPresentation(page);
  await expect(page.locator('#sceneName')).toHaveText('木码头');
  await expect(page.locator('#sceneTime')).toHaveText('港镇');
  await expect(page.locator('#ambientPulseTitle')).toHaveText('木码头');
  await expect(page.locator('.session-map-node.current')).toContainText('木码头');
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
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
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).turn, sessionStorageKey)).toBe(1);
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
