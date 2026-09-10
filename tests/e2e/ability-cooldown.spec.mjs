import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const sessionStorageKey = 'text-adventure-current-session-v2';

test('Ability cooldown presentation follows persisted lastUsedTurn across turns', async ({ page }) => {
  const { createBrowserSession } = require('./fixtures.cjs');
  const session = createBrowserSession({ runtimeV2: true });
  session.turn = 5;
  session.player.abilities = [{
    id: 'ability:signal-ward', name: 'Signal Ward', level: 2, cooldown: 3, lastUsedTurn: 5,
    description: 'A ward that holds for a short while.'
  }];
  const world = { ...session.worldRef, id: 'fixture-world', key: 'fixture-world', title: '测试世界', sourceHash: 'fixture-hash', storyStarts: [] };
  await page.addInitScript(({ key, value }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value)); }, { key: sessionStorageKey, value: session });
  await page.route('**/library/saves', route => route.request().method() === 'GET'
    ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, saves: [{ id: session.sessionId, title: session.player.name, worldId: 'fixture-world', currentTurn: session.turn, updatedAt: session.updatedAt, status: 'ready' }], trash: [] }) })
    : route.fallback());
  await page.route(`**/library/saves/${encodeURIComponent(session.sessionId)}`, async route => {
    const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null'), sessionStorageKey);
    const state = stored || session;
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, save: { metadata: { id: state.sessionId, updatedAt: state.updatedAt }, state } }) });
  });
  await page.route('**/library/worlds/**', route => {
    if (new URL(route.request().url()).pathname.endsWith('/validate')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, validation: { ok: true, mountable: true, packageValid: true, errors: [], warnings: [] } }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, world }) });
  });

  await page.goto('/index.html?e2e=ability-cooldown');
  await expect(page.locator('#continueSession')).toBeEnabled();
  await page.getByRole('button', { name: /继续当前会话|Continue current session/ }).click();
  await expect(page.locator('#mainMenu')).toBeHidden();
  await page.locator('[data-panel="characterPanel"]').click();
  await page.locator('[data-tabs="character"] [data-tab="abilities"]').click();
  const ability = page.locator('.character-ability-entry').filter({ hasText: 'Signal Ward' });
  await expect(ability).toContainText(/还需 2 回合|Ready in 2 turns/);
  await expect(ability).toContainText(/冷却 3|Cooldown 3/);

  await page.evaluate(key => {
    const stored = JSON.parse(localStorage.getItem(key));
    stored.turn = 7;
    localStorage.setItem(key, JSON.stringify(stored));
  }, sessionStorageKey);
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话|Continue current session/ }).click();
  await page.locator('[data-panel="characterPanel"]').click();
  await page.locator('[data-tabs="character"] [data-tab="abilities"]').click();
  const readyAbility = page.locator('.character-ability-entry').filter({ hasText: 'Signal Ward' });
  await expect(readyAbility).toContainText(/可用|Ready/);
  await expect(readyAbility).toContainText(/冷却 3|Cooldown 3/);
  await expect(readyAbility).toContainText('Signal Ward');
});
