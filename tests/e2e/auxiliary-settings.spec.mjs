import { test, expect } from '@playwright/test';

async function setPreferences(page, preferences) {
  const response = await page.request.post('/settings/game', { data: { settings: { preferences } } });
  expect(response.ok()).toBe(true);
}

async function savedPreferences(page) {
  return (await (await page.request.get('/settings/game')).json()).settings.preferences;
}

test('Codex Auxiliary AI settings switch, persist, and keep Session state untouched', async ({ page }) => {
  await setPreferences(page, { aiAuxiliaryModel: 'auto' });
  await page.route('**/settings/ai', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ ok: true, backend: 'codex', gemini: {}, agentPlatform: {}, genericApiConfigured: false })
  }));
  await page.route('**/health', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ ok: true, backend: 'codex', defaultModel: 'gpt-5.6-sol', defaultReasoningEffort: 'low', aiEnabled: true, busy: false })
  }));
  await page.route('**/models', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ ok: true, defaultModel: 'gpt-5.6-sol', auxiliaryDefaultModel: 'gpt-5.6-luna', models: [
      { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol', defaultReasoningEffort: 'low', reasoningEfforts: ['low', 'medium', 'high'] },
      { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna', defaultReasoningEffort: 'medium', reasoningEfforts: ['low', 'medium', 'high'] }
    ] })
  }));
  await page.route('**/scenarios', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, scenarios: [] }) }));
  await page.route('**/usage', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) }));
  await page.route('**/runtime-status', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, runtime: {}, managed: {} }) }));

  await page.goto('/index.html?e2e=auxiliary-settings');
  await page.locator('#openMenuSettings').click();
  await page.locator('#settingsTabAi').click();
  await expect(page.locator('#aiModelSetting')).toBeVisible();
  await expect(page.locator('#aiAuxiliaryModel')).toHaveValue('auto');
  await expect(page.locator('#aiAuxiliaryModel option[value="gpt-5.6-luna"]')).toHaveText('GPT-5.6 Luna');
  await expect(page.locator('#aiAuxiliaryReasoningRow')).toBeHidden();

  const sessionBefore = await page.evaluate(() => localStorage.getItem('text-adventure-current-session-v2'));
  await page.locator('#aiAuxiliaryModel').selectOption('gpt-5.6-sol');
  await expect(page.locator('#aiAuxiliaryReasoningRow')).toBeVisible();
  await page.locator('#aiAuxiliaryReasoning').selectOption('high');
  await expect.poll(() => savedPreferences(page)).toMatchObject({ aiAuxiliaryModel: 'gpt-5.6-sol', aiAuxiliaryReasoningEffort: 'high' });
  expect(await page.evaluate(() => localStorage.getItem('text-adventure-current-session-v2'))).toBe(sessionBefore);

  await page.reload();
  await page.locator('#openMenuSettings').click();
  await page.locator('#settingsTabAi').click();
  await expect(page.locator('#aiAuxiliaryModel')).toHaveValue('gpt-5.6-sol');
  await expect(page.locator('#aiAuxiliaryReasoning')).toHaveValue('high');

  await setPreferences(page, { aiAuxiliaryModel: 'removed-model', aiAuxiliaryReasoningEffort: 'ultra' });
  await page.reload();
  await page.locator('#openMenuSettings').click();
  await page.locator('#settingsTabAi').click();
  await expect(page.locator('#aiAuxiliaryFallbackStatus')).toBeVisible();
  await expect(page.locator('#aiAuxiliaryFallbackStatus')).toContainText(/unavailable|不可用/);
  await expect(page.locator('#aiAuxiliaryModel')).toHaveValue('gpt-5.6-luna');
});

test('recent turn details separate unavailable counters from zero', async ({ page }) => {
  await page.route('**/usage', route => route.fulfill({ json: { ok: true, turns: [{
    turn: 8, kind: 'turn', ms: 1750, total: 28, partial: ['total'], calls: [
      { started: Date.now(), stage: 'gm', decision: 'finish', model: 'director', status: 'returned', total: 28, cached: 0 },
      { stage: 'writer', model: 'writer', status: 'failed' }
    ]
  }] } }));
  await page.goto('/index.html');
  await page.locator('#openMenuSettings').click();
  await page.locator('#settingsTabAi').click();
  await expect(page.locator('#aiTurnUsage summary')).toContainText('28+ tokens');
  await expect(page.locator('#aiTurnUsage tbody tr').first().locator('td').nth(4)).toHaveText('0');
  await expect(page.locator('#aiTurnUsage tbody tr').nth(1).locator('td').last()).toHaveText('—');
});

test('dynamic narrative model and effort survive reload, slow catalog loading and catalog refresh', async ({ page }) => {
  let received;
  await page.route('**/narrate', route => {
    received = route.request().postDataJSON();
    return route.fulfill({ json: { ok: true, model: received.model, reasoningEffort: received.reasoningEffort } });
  });
  await setPreferences(page, {
    autoplay: false, aiModel: 'gpt-6-sol', aiReasoningEffort: 'max',
    aiAuxiliaryModel: 'gpt-6-luna', aiAuxiliaryReasoningEffort: 'high'
  });
  await page.route('**/settings/ai', route => route.fulfill({ json: { ok: true, backend: 'codex', gemini: {}, agentPlatform: {} } }));
  await page.route('**/health', route => route.fulfill({ json: { ok: true, backend: 'codex', aiEnabled: true, busy: false } }));
  let releaseCatalog;
  let nextCatalogGate = null;
  const catalogReady = new Promise(resolve => { releaseCatalog = resolve; });
  await page.route('**/models*', async route => {
    await catalogReady;
    if (nextCatalogGate) await nextCatalogGate;
    await route.fulfill({ json: {
      defaultModel: 'gpt-6-astra', auxiliaryDefaultModel: 'gpt-6-luna',
      models: ['astra', 'sol', 'luna'].map(name => ({
        id: 'gpt-6-' + name, label: 'GPT-6-' + name,
        defaultReasoningEffort: 'low', reasoningEfforts: ['low', 'medium', 'high', 'max']
      }))
    } });
  });
  await page.goto('/index.html');
  await page.locator('#openMenuSettings').click();
  await page.locator('#autoplaySetting').check();
  await expect.poll(() => savedPreferences(page)).toMatchObject({
    autoplay: true,
    aiModel: 'gpt-6-sol', aiReasoningEffort: 'max',
    aiAuxiliaryModel: 'gpt-6-luna', aiAuxiliaryReasoningEffort: 'high'
  });
  releaseCatalog();
  await page.locator('#settingsTabAi').click();
  await expect(page.locator('#aiModelSetting')).toHaveValue('gpt-6-sol');
  await expect(page.locator('#aiReasoningSetting')).toHaveValue('max');
  await page.locator('#aiModelSetting').focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(page.locator('#aiModelSetting')).toHaveValue('gpt-6-astra');
  await page.locator('#aiReasoningSetting').selectOption('medium');
  await expect.poll(() => savedPreferences(page)).toMatchObject({ aiModel: 'gpt-6-astra', aiReasoningEffort: 'medium' });
  await page.reload();
  await page.locator('#openMenuSettings').click();
  await page.locator('#settingsTabAi').click();
  await expect(page.locator('#aiModelSetting')).toHaveValue('gpt-6-astra');
  await expect(page.locator('#aiReasoningSetting')).toHaveValue('medium');
  await page.locator('#aiModelSetting').selectOption('gpt-6-sol');
  await page.locator('#aiReasoningSetting').selectOption('high');
  let finishRefresh;
  nextCatalogGate = new Promise(resolve => { finishRefresh = resolve; });
  await page.locator('#refreshCodexModels').click();
  await page.locator('#aiModelSetting').selectOption('gpt-6-luna');
  await page.locator('#aiReasoningSetting').selectOption('medium');
  await expect(page.locator('#aiModelSetting')).toHaveValue('gpt-6-luna');
  finishRefresh();
  await expect(page.locator('#refreshCodexModels')).toBeEnabled();
  await expect(page.locator('#aiModelSetting')).toHaveValue('gpt-6-luna');
  await expect(page.locator('#aiReasoningSetting')).toHaveValue('medium');
  await page.locator('#aiModelSetting').selectOption('gpt-6-sol');
  await page.locator('#aiReasoningSetting').selectOption('high');
  await expect.poll(() => savedPreferences(page)).toMatchObject({ aiModel: 'gpt-6-sol', aiReasoningEffort: 'high' });
  await page.reload();
  const coldResult = await page.evaluate(() => window.TextAdventureAI.narrate({ scenarioId: 'shopping' }));
  expect(coldResult).toMatchObject({ model: 'gpt-6-sol', reasoningEffort: 'high' });
  await page.locator('#openMenuSettings').click();
  await page.locator('#settingsTabAi').click();
  await expect(page.locator('#aiModelSetting')).toHaveValue('gpt-6-sol');
  await expect(page.locator('#aiReasoningSetting')).toHaveValue('high');
  await expect(page.locator('#aiAuxiliaryModel')).toHaveValue('gpt-6-luna');
  await expect(page.locator('#aiAuxiliaryReasoning')).toHaveValue('high');
  await expect(page.locator('#aiBridgeBackend')).toContainText('gpt-6-sol / high');
  const result = await page.evaluate(() => window.TextAdventureAI.narrate({ scenarioId: 'shopping' }));
  expect(received).toMatchObject({ model: 'gpt-6-sol', reasoningEffort: 'high' });
  expect(result).toMatchObject({ model: 'gpt-6-sol', reasoningEffort: 'high' });
});
