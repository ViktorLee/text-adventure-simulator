const test = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');

test('AI controls live in a standalone functional settings page', async () => {
  const [html, app, styles, bridge, narrative] = await Promise.all([
    readFile(path.join(repoRoot, 'src', 'index.html'), 'utf8'),
    readFile(path.join(repoRoot, 'src', 'app.js'), 'utf8'),
    readFile(path.join(repoRoot, 'src', 'styles.css'), 'utf8'),
    readFile(path.join(repoRoot, 'scripts', 'ai-bridge.mjs'), 'utf8'),
    readFile(path.join(repoRoot, 'scripts', 'ai-narrative-smoke.mjs'), 'utf8')
  ]);
  assert.match(html, /id="settingsTabAi"[\s\S]*data-settings-tab="ai"/);
  assert.match(html, /id="settingsPageAi"[\s\S]*data-settings-page="ai"/);
  const gamePage = html.slice(html.indexOf('id="settingsPageGame"'), html.indexOf('id="settingsPageAi"'));
  assert.doesNotMatch(gamePage, /aiModelSetting|aiReasoningSetting/);
  assert.match(html, /id="aiBridgeStatus"/);
  assert.match(html, /id="toggleAiBridge"/);
  assert.match(html, /id="toggleAiBridge"[^>]*data-service-action="start"[\s\S]*data-i18n="settings\.aiStart"/);
  assert.doesNotMatch(html, /id="enableAiBridge"|id="disableAiBridge"/);
  assert.match(html, /id="refreshAiBridge"/);
  assert.match(html, /id="aiRuntimeRefresh"/);
  assert.match(html, /id="aiProviderSetting"[\s\S]*value="codex"[\s\S]*value="agent-platform"[\s\S]*value="gemini"/);
  assert.doesNotMatch(html.match(/id="aiProviderSetting"[\s\S]*?<\/select>/)?.[0] || '', /value="api"/);
  assert.match(html, /id="saveAiProvider"[\s\S]*settings\.aiSaveApply/);
  assert.match(html, /id="aiAgentPlatformPanel"[^>]*hidden/);
  assert.match(html, /type="password"[^>]*id="aiAgentPlatformKey"/);
  assert.match(html, /id="aiAgentPlatformMode"[\s\S]*value="express"[\s\S]*value="standard"/);
  assert.match(html, /id="aiAgentPlatformStandard"[^>]*hidden[\s\S]*id="aiAgentPlatformProject"[\s\S]*id="aiAgentPlatformLocation"/);
  assert.match(html, /id="aiAgentPlatformModelSelect"[\s\S]*value="__custom__"/);
  assert.match(html, /id="aiAgentPlatformCustomModelRow"[^>]*hidden[\s\S]*id="aiAgentPlatformCustomModel"/);
  assert.match(html, /id="aiAgentPlatformThinking"[\s\S]*value=""[\s\S]*value="minimal"[\s\S]*value="low"[\s\S]*value="medium"[\s\S]*value="high"/);
  assert.match(html, /id="clearAiAgentPlatformKey"/);
  assert.match(html, /Gemini Developer API/);
  assert.match(html, /id="aiGeminiPanel"[^>]*hidden/);
  assert.match(html, /type="password"[^>]*id="aiGeminiKey"/);
  assert.match(html, /type="text"[^>]*id="aiGeminiModel"/);
  assert.match(html, /type="text"[^>]*id="aiGeminiReasoning"/);
  assert.match(html, /id="clearAiGeminiKey"/);
  assert.match(html, /symbol id="i-copy"/);
  assert.match(html, /id="aiRuntimeCopyPath"/);
  assert.match(html, /id="aiRuntimeInstall"[\s\S]*id="aiRuntimeRepair"[\s\S]*id="aiRuntimeUpdate"/);
  assert.doesNotMatch(html, /id="aiRuntimeReinstall"/);
  assert.match(html, /id="aiTimeoutSetting"[^>]*min="10"[^>]*max="300"[^>]*value="60"/);
  assert.match(html, /id="leaveGame"/);
  assert.doesNotMatch(html, />AI 连接</);
  assert.doesNotMatch(html, /id="aiConnectionResult"/);
  const aiPage = html.slice(html.indexOf('id="settingsPageAi"'), html.indexOf('id="settingsPageDisplay"'));
  const groupOrder = ['ai-provider-settings', 'id="aiRuntimePanel"', 'id="aiAgentPlatformPanel"', 'id="aiGeminiPanel"', 'ai-timeout-setting', 'id="aiGenerationProvider"', 'ai-bridge-card', 'settings.aiProcessUsage']
    .map(marker => aiPage.indexOf(marker));
  assert.ok(groupOrder.every(index => index >= 0));
  assert.deepEqual(groupOrder, [...groupOrder].sort((left, right) => left - right));
  const generationIndex = aiPage.indexOf('id="aiGenerationProvider"');
  const serviceIndex = aiPage.indexOf('ai-bridge-card');
  const usageIndex = aiPage.indexOf('settings.aiProcessUsage');
  assert.ok(generationIndex < serviceIndex && serviceIndex < usageIndex);
  assert.doesNotMatch(aiPage.slice(serviceIndex, usageIndex), /ai-timeout-setting|ai-model-settings/);
  assert.match(aiPage, /data-i18n="settings\.aiBridge">TAS AI 服务/);
  for (const id of ['aiUsageRequests', 'aiUsageModelAttempts', 'aiUsageSuccess', 'aiUsageFailed', 'aiUsageRecovered', 'aiUsageTokens', 'aiUsageLatency', 'aiUsageLastModel']) {
    assert.match(aiPage, new RegExp(`id="${id}"`));
  }
  assert.doesNotMatch(html, /运行一次真实生成|Run one real generation/);
  assert.match(app, /async function checkAiConnection/);
  assert.match(app, /Promise\.all\(\[\s*fetch\(AI_BRIDGE_URL \+ '\/health'/);
  assert.doesNotMatch(app.slice(app.indexOf('async function checkAiConnection'), app.indexOf('function savePreferences')), /requestAiNarrative|\/narrate/);
  assert.match(app, /\/service\/ai\/start/);
  assert.match(app, /\/service\/ai\/stop/);
  assert.match(app, /\/service\/shutdown/);
  assert.match(app, /'settings\.aiStart': 'Start bridge'/);
  assert.match(app, /'settings\.aiStop': 'Stop bridge'/);
  assert.match(app, /'settings\.aiBridge': 'TAS AI Service'/);
  assert.match(app, /'settings\.leave': 'Leave game'/);
  assert.doesNotMatch(html, /<small data-i18n="settings\.(?:gameHint|aiEngineHint|displayHint|audioHint|toolsHint)"/);
  assert.match(styles, /\.settings-modal \.settings-tabs button \{[\s\S]*height: 52px/);
  assert.doesNotMatch(styles, /\.settings-modal \.settings-tabs button small/);
  assert.match(styles, /width: min\(1080px, calc\(100vw - 40px\)\)/);
  assert.match(styles, /height: min\(760px, calc\(100vh - 40px\)\)/);
  assert.match(styles, /\.settings-modal \.settings-header \{[\s\S]*padding: 18px 26px 16px/);
  assert.match(styles, /@media \(max-width: 760px\) \{[\s\S]*\.settings-modal \{ width: calc\(100vw - 24px\); height: calc\(100vh - 24px\); max-height: calc\(100vh - 24px\); \}/);
  assert.match(html, /id="aiModelSetting"[^>]*disabled/);
  assert.match(html, /id="refreshCodexModels"/);
  assert.match(app, /refreshCodexModelCatalog/);
  for (const effort of ['low', 'medium', 'high', 'xhigh', 'max', 'ultra']) {
    assert.match(html, new RegExp(`value="${effort}"`));
  }
  assert.match(html, /id="aiAuxiliaryModel"[\s\S]*value="auto"/);
  assert.doesNotMatch(html, /id="aiAuxiliaryMode"|id="aiAuxiliaryCustomSettings"/);
  assert.match(html, /id="aiAuxiliaryReasoning"/);
  assert.match(html, /id="aiAuxiliaryFallbackStatus"/);
  assert.match(html, /id="aiAgentPlatformModelStatus"/);
  assert.match(html, /id="refreshAgentPlatformModels"/);
  assert.match(html, /id="aiAgentPlatformModelSelect"[\s\S]*value="gemini-3\.5-flash"[\s\S]*value="__custom__"/);
  assert.match(app, /aiModel:\s*\$\('#aiModelSetting'\)/);
  assert.match(app, /aiReasoningEffort:[^\n]*stored\.aiReasoningEffort[^\n]*\$\('#aiReasoningSetting'\)/);
  assert.match(app, /aiAuxiliaryModel:\s*\$\('#aiAuxiliaryModel'\)/);
  assert.match(app, /aiAuxiliaryReasoningEffort:[^\n]*stored\.aiAuxiliaryReasoningEffort[^\n]*\$\('#aiAuxiliaryReasoning'\)/);
  assert.match(html, /id="aiGeminiAuxiliaryModel"/);
  assert.match(html, /id="aiAgentPlatformAuxiliaryModel"/);
  assert.match(app, /fetchAiBridgeJson\('\/models\/gemini'\)/);
  assert.match(app, /fetchAiBridgeJson\('\/models\/agent-platform'\)/);
  assert.match(app, /refreshAgentPlatformModelsFromButton/);
  assert.match(app, /fetchAiBridgeJson\('\/settings\/ai'\)/);
  assert.match(app, /fetchAiBridge\('\/settings\/ai', \{[\s\S]*method: 'POST'/);
  assert.match(app, /clearApiKey = false/);
  assert.match(app, /function clearGeminiApiKey\(\)[\s\S]*activeAiProvider === 'gemini'[\s\S]*settings\.aiClearKeyActive/);
  assert.match(app, /saveAiProviderSettings\(\{ clearApiKey: true, backend: activeAiProvider, keepDraft: true \}\)/);
  assert.match(app, /#clearAiGeminiKey'\)\.addEventListener\('click', clearGeminiApiKey\)/);
  assert.match(app, /function clearAgentPlatformApiKey\(\)[\s\S]*activeAiProvider === 'agent-platform'[\s\S]*settings\.aiAgentPlatformClearKeyActive/);
  assert.match(app, /saveAiProviderSettings\(\{ clearAgentPlatformApiKey: true, backend: activeAiProvider, keepDraft: true \}\)/);
  assert.match(app, /#clearAiAgentPlatformKey'\)\.addEventListener\('click', clearAgentPlatformApiKey\)/);
  assert.match(app, /'settings\.aiClearKeyActive': 'Switch to another AI Provider/);
  assert.match(app, /#aiRuntimePanel'\)\.hidden = !codexSelected/);
  assert.match(app, /#aiAgentPlatformPanel'\)\.hidden = !agentPlatformSelected/);
  assert.match(app, /#aiGeminiPanel'\)\.hidden = !geminiSelected/);
  const preferences = app.slice(app.indexOf('function savePreferences'), app.indexOf('function restorePreferences'));
  assert.doesNotMatch(preferences, /Gemini|AgentPlatform|agentPlatform|apiKey|aiProvider/);
  assert.doesNotMatch(app, /localStorage\.(?:setItem|getItem)\([^)]*(?:Gemini|AgentPlatform|agentPlatform|apiKey)/i);
  assert.match(app, /aiTimeoutSeconds:\s*aiTimeoutSeconds\(\)/);
  assert.match(app, /function compactRuntimePath\(value\)[\s\S]*?runtimePath\.length <= 48[\s\S]*?filename/);
  assert.match(app, /runtime\.version\?\.replace\(\/\^codex/);
  assert.match(app, /'project standalone Codex CLI': \[libraryText\('Bundled with project', '项目内置'\), 'standalone-codex'\]/);
  assert.match(app, /function fetchAiBridge\(path, options = \{\}\)[\s\S]*?TimeoutError[\s\S]*?controller\.abort\(error\)/);
  assert.match(app, /fetchAiBridge\('\/gm\/turn'/);
  assert.match(app, /fetchAiBridge\('\/gm\/action-assessment'/);
  assert.match(app, /fetchAiBridge\('\/gm\/state-trigger-assessment'[\s\S]*?getAuxiliaryRequestOptions\(\{ profile: 'high-risk-structured-mechanics' \}\)/);
  assert.match(app, /#aiTimeoutSetting'\)\.addEventListener\('change'[\s\S]*?savePreferences\(\)/);
  assert.match(app, /JSON\.stringify\(\{ \.\.\.payload, \.\.\.getAiRequestOptions\(\) \}\)/);
  for (const route of ['/settings/ai', '/health', '/models', '/scenarios', '/usage']) {
    assert.match(app, new RegExp(`fetchAiBridgeJson\\('${route}'\\)`));
  }
  assert.match(bridge, /url\.pathname === '\/usage'/);
  assert.match(narrative, /backend === 'api'/);
});

test('turn settlement is an invariant instead of a user preference', async () => {
  const [html, app] = await Promise.all([
    readFile(path.join(repoRoot, 'src', 'index.html'), 'utf8'),
    readFile(path.join(repoRoot, 'src', 'app.js'), 'utf8')
  ]);
  assert.doesNotMatch(html, /autoSettlementSetting|settings\.autoSettlement/);
  assert.doesNotMatch(app, /autoSettlementSetting|preferences\.autoSettlement|settings\.autoSettlement/);
});

test('managed runtime help lists the same discovery order as the resolver', async () => {
  const [app, runtime] = await Promise.all([
    readFile(path.join(repoRoot, 'src', 'app.js'), 'utf8'),
    readFile(path.join(repoRoot, 'scripts', 'ai-narrative-smoke.mjs'), 'utf8')
  ]);
  assert.match(
    app,
    /TAS checks AI_CODEX_PATH first, then the product-managed runtime, a working official CLI on PATH, the global npm Codex CLI, and finally the project standalone CLI\./
  );
  const candidates = runtime.slice(runtime.indexOf('function codexCandidates'), runtime.indexOf('function probeCodexLogin'));
  const actualOrder = [
    "add('AI_CODEX_PATH'",
    "add('managed runtime'",
    "add('system PATH'",
    "add('global npm Codex CLI'",
    "add('project standalone Codex CLI'"
  ].map(label => candidates.indexOf(label));
  assert.ok(actualOrder.every(index => index >= 0));
  assert.deepEqual(actualOrder, [...actualOrder].sort((left, right) => left - right));
});
