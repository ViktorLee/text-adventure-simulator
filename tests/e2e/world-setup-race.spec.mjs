import { test, expect } from '@playwright/test';

for (const ignoreCancellation of [false, true]) {
  test('F14b late world A cannot overwrite B, ignore cancellation=' + ignoreCancellation, async ({ page }) => {
    const summary = key => ({
      key, id: key, title: key, worldVersion: '1.0.0', sourceHash: key + '-hash',
      language: 'en', description: key + ' summary', counts: { entities: 1 }, status: 'ready'
    });
    const setup = key => ({
      ...summary(key), description: key + ' resolved details',
      manifest: { entryPoints: { defaultStoryStartId: key + ':start' } },
      kinds: [{ kind: 'location', count: 1 }],
      storyStartSummary: { total: 1, playable: 1, blocked: 0 },
      storyStarts: [{ id: key + ':start', name: key + ' opening', playable: true, unavailableCodes: [], unavailableReasons: [] }],
      premadeCharacters: [], characterArchetypes: [{ id: key + ':traveler', name: key + ' traveler' }]
    });
    await page.addInitScript(({ ignoreCancellation }) => {
      const originalFetch = window.fetch.bind(window);
      window.__f14Completed = [];
      window.fetch = async (input, options) => {
        const url = typeof input === 'string' ? input : input.url;
        const isSetup = /\/library\/worlds\/race-[ab]\/setup(?:\?|$)/u.test(url);
        const response = await originalFetch(input, isSetup && ignoreCancellation ? { ...options, signal: undefined } : options);
        if (isSetup) {
          const originalJson = response.json.bind(response);
          response.json = async () => {
            const value = await originalJson();
            window.__f14Completed.push(value.world.key);
            return value;
          };
        }
        return response;
      };
    }, { ignoreCancellation });
    let releaseA;
    const heldA = new Promise(resolve => { releaseA = resolve; });
    let aStarted = false;
    let aHandlerDone = false;
    await page.route(url => url.pathname === '/library/worlds', route => route.fulfill({
      json: { ok: true, worlds: [summary('race-a'), summary('race-b')], trash: [] }
    }));
    await page.route(url => url.pathname === '/library/worlds/race-a/setup', async route => {
      aStarted = true;
      await heldA;
      try { await route.fulfill({ json: { ok: true, world: setup('race-a') } }); }
      finally { aHandlerDone = true; }
    });
    await page.route(url => url.pathname === '/library/worlds/race-b/setup', route => route.fulfill({
      json: { ok: true, world: setup('race-b') }
    }));
    await page.goto('/index.html?e2e=f14b-race');
    await page.locator('#enterGame').click();
    await expect.poll(() => aStarted).toBe(true);
    await page.locator('[data-new-game-world="race-b"]').click();
    await expect(page.locator('#newGameWorldSummary')).toContainText('race-b resolved details');
    await expect(page.locator('#continueWorldSelection')).toBeEnabled();
    const bMarkup = await page.locator('#newGameWorldSummary').innerHTML();
    const listMarkup = await page.locator('#newGameWorldList').innerHTML();
    releaseA();
    await expect.poll(() => aHandlerDone).toBe(true);
    if (ignoreCancellation) {
      await page.waitForFunction(() => window.__f14Completed.includes('race-a'));
    }
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.locator('#newGameWorldSummary')).toHaveJSProperty('innerHTML', bMarkup);
    await expect(page.locator('#newGameWorldList')).toHaveJSProperty('innerHTML', listMarkup);
    await expect(page.locator('[data-new-game-world="race-b"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#continueWorldSelection')).toBeEnabled();
    await page.locator('#continueWorldSelection').click();
    await expect(page.locator('[data-main-menu-page="language-select"]')).toHaveClass(/active/);
    expect(await page.evaluate(() => localStorage.getItem('text-adventure-current-session-v2'))).toBeNull();
  });
}
