import { test, expect } from '@playwright/test';

test('Codex Auxiliary AI settings switch, persist, and keep Session state untouched', async ({ page }) => {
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
    body: JSON.stringify({ ok: true, defaultModel: 'gpt-5.6-sol', models: [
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
  await expect(page.locator('#aiAuxiliaryMode')).toHaveValue('auto');
  await expect(page.locator('#aiAuxiliaryCustomSettings')).toBeHidden();

  const sessionBefore = await page.evaluate(() => localStorage.getItem('text-adventure-current-session-v2'));
  await page.locator('#aiAuxiliaryMode').selectOption('custom');
  await expect(page.locator('#aiAuxiliaryCustomSettings')).toBeVisible();
  await page.locator('#aiAuxiliaryModel').selectOption('gpt-5.6-sol');
  await page.locator('#aiAuxiliaryReasoning').selectOption('high');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('text-adventure-simulator.preferences.v1')));
  expect(saved).toMatchObject({ aiAuxiliaryMode: 'custom', aiAuxiliaryModel: 'gpt-5.6-sol', aiAuxiliaryReasoningEffort: 'high' });
  expect(await page.evaluate(() => localStorage.getItem('text-adventure-current-session-v2'))).toBe(sessionBefore);

  await page.reload();
  await page.locator('#openMenuSettings').click();
  await page.locator('#settingsTabAi').click();
  await expect(page.locator('#aiAuxiliaryMode')).toHaveValue('custom');
  await expect(page.locator('#aiAuxiliaryModel')).toHaveValue('gpt-5.6-sol');
  await expect(page.locator('#aiAuxiliaryReasoning')).toHaveValue('high');

  await page.evaluate(() => {
    const key = 'text-adventure-simulator.preferences.v1';
    const stored = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...stored, aiAuxiliaryMode: 'custom', aiAuxiliaryModel: 'removed-model', aiAuxiliaryReasoningEffort: 'ultra' }));
  });
  await page.reload();
  await page.locator('#openMenuSettings').click();
  await page.locator('#settingsTabAi').click();
  await expect(page.locator('#aiAuxiliaryFallbackStatus')).toBeVisible();
  await expect(page.locator('#aiAuxiliaryFallbackStatus')).toContainText(/unavailable|不可用/);
  await expect(page.locator('#aiAuxiliaryModel')).toHaveValue('gpt-5.6-luna');
});
