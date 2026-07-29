const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
const gm = fs.readFileSync(path.join(root, 'src', 'gm-runtime.js'), 'utf8');
const settlementProjector = fs.readFileSync(path.join(root, 'src', 'runtime', 'settlement-projector.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'src', 'styles.css'), 'utf8');

test('production entry uses the generic session runtime without static Demo characters', () => {
  const runtimeScript = html.match(/<script src="session-runtime\.js\?v=([0-9]+\.[0-9]+\.[0-9]+)"><\/script>/);
  const gmScript = html.match(/<script src="gm-runtime\.js\?v=([0-9]+\.[0-9]+\.[0-9]+)"><\/script>/);
  const atomicScript = html.match(/<script src="runtime\/atomic-guard\.js\?v=([0-9]+\.[0-9]+\.[0-9]+)"><\/script>/);
  const selectorScript = html.match(/<script src="runtime\/ui-selectors\.js\?v=([0-9]+\.[0-9]+\.[0-9]+)"><\/script>/);
  const appScript = html.match(/<script src="app\.js\?v=([0-9]+\.[0-9]+\.[0-9]+)"><\/script>/);
  assert.ok(runtimeScript && gmScript && atomicScript && selectorScript && appScript);
  assert.equal(runtimeScript[1], appScript[1]);
  assert.equal(gmScript[1], appScript[1]);
  assert.equal(atomicScript[1], appScript[1]);
  assert.equal(selectorScript[1], appScript[1]);
  assert.ok(runtimeScript.index < appScript.index);
  assert.ok(gmScript.index < appScript.index);
  assert.ok(atomicScript.index < appScript.index);
  assert.ok(selectorScript.index < appScript.index);
  assert.doesNotMatch(html, /<script src="demo-world\.js/);
  assert.equal(fs.existsSync(path.join(root, 'src', 'demo-world.js')), false);
  assert.doesNotMatch(html, /data-character-id="(?:noran|resha)"/);
  assert.doesNotMatch(html, /灼溪诸邦|铜雨镇|七槽渠|上闸院|翻锅馆|丰水宴|诺岚·维什/);
  assert.doesNotMatch(html, /class="map-node/);
  assert.doesNotMatch(app, /DemoWorld must load/);
  assert.match(app, /let activeSession =/);
  assert.doesNotMatch(app, /activeSessionDraft/);
  assert.doesNotMatch(app, /scene-character|附近的人/);
  assert.doesNotMatch(app, /event-icon\">' \+ beat\.icon/);
  assert.match(html, /id="openReleaseDemo" href="\/demo\/v0\.7\.2\/"/);
});

test('Task 10 projects UI state through selectors and exposes one controller-owned interaction path', () => {
  assert.match(app, /const uiSelectors = window\.TextAdventureUiSelectors/);
  assert.match(app, /function renderActiveObjective\(\)[\s\S]*?uiSelectors\.activeQuest\(activeSession\)[\s\S]*?uiSelectors\.currentQuestStep\(quest\)/);
  assert.match(app, /function refreshPreparedSessionLocationPresentation\(session\)[\s\S]*?const view = uiSelectors\.view\(session\)[\s\S]*?#sceneName[\s\S]*?#sceneTime[\s\S]*?#ambientPulseTitle[\s\S]*?#ambientPulseText/);
  assert.match(app, /function renderActiveSessionJournal\(tab, root\)[\s\S]*?uiSelectors\.quests\(session\)[\s\S]*?session\.actorInstances[\s\S]*?uiSelectors\.currentArea\(session\)/);
  assert.match(app, /function submitCustomAction\(\)[\s\S]*?playPreparedSessionAction\(action\)/);
  assert.match(app, /function confirmTravel\(\)[\s\S]*?playPreparedSessionAction\(action, \{ travelTargetId: id \}\)/);
  assert.match(app, /present: async staged => \{[\s\S]*?await playPreparedNarrative\(staged, staged\.nextSession\)/);
  assert.match(app, /sessionTurnController\.subscribe\([\s\S]*?projectSessionTurnBusy/);
  assert.doesNotMatch(app, /accept_kiln_rescue|defer_kiln_rescue/);
  assert.doesNotMatch(html, /questAcquisitionLayer|id="rulingStyleSetting"/);
  assert.match(html, /id="readingUnitsSetting"[\s\S]*?min="-2" max="4" value="0"/);
  assert.match(app, /function restorePreferences\(\)[\s\S]*?sessionSettings\.readingUnitsOffset/);
  assert.match(app, /readingUnitsSetting: 'readingUnitsOffset'/);
  assert.match(app, /kind: 'settings\.update'[\s\S]*?settings: \{ \[key\]: value \}/);
  assert.match(app, /bindRange\('readingUnitsSetting', 'readingUnitsValue'/);
});

test('product closure keeps runtime file selection one-step and large-file encoding bounded', () => {
  assert.match(app, /#aiRuntimeAsset'\)\?\.addEventListener\('change'[\s\S]*?manageAiRuntime\(operation, file\)/);
  assert.match(app, /function bytesToBase64\(bytes\)[\s\S]*?subarray/);
  assert.doesNotMatch(app, /String\.fromCharCode\(\.\.\.new Uint8Array/);
  assert.match(app, /operation !== 'update' && !selectedFile/);
  assert.match(app, /result\.result\?\.status === 'unavailable'/);
});

test('scene presentation hides unsupported pulse and contains no hard-coded exploring fallback', () => {
  assert.match(html, /id="ambientPulseCard" hidden/);
  assert.match(app, /const sceneStatus = \$\('\.scene-status > span'\)/);
  assert.match(app, /if \(pulseCard\) pulseCard\.hidden = !pulse\.length/);
  assert.doesNotMatch(app, /No immediate pressure is active|当前没有即时局势|褰撳墠娌℃湁/);
  assert.doesNotMatch(html + app, /探索中|Exploring/);
});

test('main menu recovery, editable session rules, persistent turn feedback, and long-content guards are present', () => {
  assert.match(html, /id="continueSession" disabled aria-disabled="true"/);
  assert.match(app, /#continueSession'[\s\S]*?enterPreparedSession/);
  assert.match(app, /function showMainMenu\(page = 'home'\)[\s\S]*?uiSelectors\.view\(activeSession\)[\s\S]*?continueButton\.disabled = !view/);
  assert.match(html, /id="gameModeSetting">/);
  assert.match(html, /id="difficultySetting">/);
  assert.match(app, /function updateSessionRuleSetting[\s\S]*?commitSessionStateOps[\s\S]*?settings\.update/);
  assert.match(app, /function commitSessionStateOps[\s\S]*?atomicRuntime\.persistApplyCandidate[\s\S]*?persistSessionCandidateStrict[\s\S]*?sessionRuntime\.replaceSession/);
  assert.match(html, /id="livingWorldSetting" disabled/);
  assert.match(html, /id="turnStatus" data-state="idle" aria-live="polite"/);
  assert.match(html, /id="cancelTurn"[^>]*hidden/);
  assert.match(html, /id="retryTurnSurface"[^>]*hidden/);
  assert.match(app, /#cancelTurn'\)\.addEventListener\('click'[\s\S]*?sessionTurnController\.abort/);
  assert.match(app, /function showTurnSurfaceError\(error, retry\)[\s\S]*?projectSessionTurnBusy/);
  assert.match(app, /hydrateActiveSessionFromWorld\(\{ force: true \}\)[\s\S]*?showTurnSurfaceError/);
  assert.match(styles, /\.turn-recovery-controls/);
  assert.match(styles, /body\[data-runtime="world"\] #sceneName[\s\S]*?overflow-wrap: anywhere/);
  assert.match(styles, /\.main-menu-action:disabled/);
});

test('world runtime owns panels and recoverable save entry points without Demo action chips', () => {
  assert.match(app, /document\.body\.dataset\.runtime = 'world'/);
  assert.doesNotMatch(html, /storySuggestions|actions\.prototype|情境行动/);
  assert.doesNotMatch(styles, /composer-hint|composer-hint-space|quick-action-shelf|\.suggestions/);
  assert.doesNotMatch(app, /deriveActions|renderPreparedSessionSuggestions|renderSuggestions/);
  assert.match(app, /function openPanel\(id, force\)[\s\S]*?if \(open !== panel\)/);
  assert.match(app, /button\.classList\.toggle\('is-active', active\)/);
  assert.doesNotMatch(app, /session\.storyStart\.description \? ' ' \+ session\.storyStart\.description/);
  assert.match(app, /function preparedOpeningFallback\(session\)[\s\S]*?preparedSessionLocation\(session\)/);
  assert.match(app, /uiSelectors\.findCharacter\(session, block\.speakerInstanceId \|\| block\.speakerId\)/);
  assert.match(app, /function saveCurrentLibrarySnapshot\(\)[\s\S]*?saveActiveSession/);
  assert.match(app, /function createCheckpoint\(event\)[\s\S]*?saveActiveSession/);
  assert.match(app, /data-library-action="load"/);
  assert.match(app, /sessionRuntime\.checkWorldCompatibility/);
  assert.match(app, /await assertWorldReadyForSession\(worldKey\)/);
  assert.match(app, /await assertWorldReadyForSession\(world\.key \|\| world\.id\)/);
  assert.match(app, /payload\.validation\?\.mountable === true/);
  assert.match(app, /uiSelectors\.currentQuestStep\(uiSelectors\.activeQuest\(session\)\) \|\| libraryText\('No tracked objective', '无追踪目标'\)/);
  assert.match(app, /activeSession = savePayload\.state;\s*persistActiveSession\(\)/);
  assert.match(app, /const worldView = uiSelectors\.world\(session\)[\s\S]*?worldView\.key \|\| worldView\.id/);
  assert.match(app, /turnControllerRuntime\.createTurnController\(\)/);
  assert.match(app, /sessionTurnController\.execute\(\{[\s\S]*?kind: 'opening'/);
  assert.match(app, /sessionTurnController\.execute\(\{[\s\S]*?kind: travelTargetId \? 'travel' : 'turn'/);
  assert.match(app, /atomicRuntime\.persistApplyCandidate/);
  assert.match(app, /TURN_RECOVERY_STORAGE_KEY/);
  assert.match(app, /sessionTurnController\.retrySave/);
  assert.doesNotMatch(app, /This turn was not generated|本回合未能生成/);
  assert.doesNotMatch(app, /Promise\.all\(summaries\.map\(async summary =>/);
  assert.match(app, /fetchLibraryJson\(`\/library\/worlds\/\$\{encodeURIComponent\(worldKey\)\}\/setup`, \{ signal: controller\.signal \}\)/);
});

test('world runtime preserves the established stage, dock, map, and drawer rules', () => {
  assert.match(styles, /\[hidden\]\s*\{\s*display:\s*none\s*!important;/);
  assert.doesNotMatch(styles, /body\[data-runtime="world"\] \.game-layout/);
  assert.doesNotMatch(styles, /body\[data-runtime="world"\] \.action-dock/);
  assert.doesNotMatch(styles, /body\[data-runtime="world"\] \.map-viewport/);
  assert.match(styles, /\.story-stage\s*\{[^}]*grid-column:\s*2/);
  assert.match(styles, /body\.drawer-right-open \.story-stage\s*\{[\s\S]*?translate3d/);
});

test('world character portraits, profile tabs, and map use projected package data', () => {
  assert.match(app, /card\.className = 'party-member'[\s\S]*?has-portrait/);
  assert.match(app, /function createActiveSessionCharacterCard[\s\S]*?party-health/);
  assert.match(app, /function dominantPortraitColor[\s\S]*?getImageData/);
  assert.match(app, /function renderSceneCast[\s\S]*?uiSelectors\.sceneCharacters\(activeSession\)/);
  assert.match(app, /scene-cast-empty[\s\S]*?container\.hidden = false/);
  assert.match(app, /--character-text-color[\s\S]*?color-mix/);
  assert.match(app, /portraitUrl \? '' : profile\.name/);
  assert.match(app, /tab === 'abilities'[\s\S]*?profile\?\.skills[\s\S]*?profile\?\.abilities/);
  assert.match(app, /tab === 'gear'[\s\S]*?renderPlayerEquipment/);
  assert.match(app, /function renderPlayerEquipment[\s\S]*?Current equipment[\s\S]*?Backpack items/);
  assert.match(app, /function createSessionRulesEntry\(entry, kind\)[\s\S]*?game-entry-rank[\s\S]*?game-entry-use/);
  assert.match(app, /function romanSkillLevel\(value\)/);
  assert.match(app, /function itemQualityColor\(entry\)[\s\S]*?qualityCount/);
  assert.match(app, /function itemQualityLabel\(entry\)/);
  assert.doesNotMatch(app, /kind === 'skill' && entry\.modifier[\s\S]*?game-entry-rank/);
  assert.match(app, /actionInput\.value = libraryText\('Use ', '使用'\) \+ entry\.name/);
  assert.match(app, /resourceMeters\.push\([\s\S]*?label: libraryText\('Experience', '经验'\)/);
  assert.doesNotMatch(app, /const progressionFacts = profile\.progression/);
  assert.match(app, /objective\.hidden = false;[\s\S]*?objective\.dataset\.state = 'empty'/);
  assert.match(app, /function renderSessionMap\(\)[\s\S]*?session-map-links[\s\S]*?session-map-node/);
  assert.match(app, /line\.setAttribute\('x1', `\$\{from\.x\}%`\)/);
  assert.doesNotMatch(app, /svg\.setAttribute\('viewBox', '0 0 100 100'\)/);
  assert.match(app, /worldMap\.regions[\s\S]*?mapKind: 'region'/);
  assert.match(app, /button\.className = 'map-region-tile'/);
  assert.match(styles, /\.map-region-tile\.current-region/);
  assert.match(styles, /\.session-map-node\.known-area span[\s\S]*?opacity: 0/);
  assert.match(app, /sessionRuntime\.locationGraph\(activeSession\)/);
  assert.match(gm, /adapter\.travelToArea\(workingSession, intent\.travelTargetId/);
  assert.match(app, /function playPreparedSessionAction[\s\S]*?collapseSettlements\(\)[\s\S]*?gmRuntime\.stageTurnV2[\s\S]*?appendSettlement\(uiSelectors\.turn\(session\), staged\.settlements, \{ checkResults: staged\.checkResults \}\)/);
  assert.match(app, /function restorePreparedSessionNarrative[\s\S]*?lastSettlementIndex[\s\S]*?appendSettlement\(record\.turn, record\.settlements,[\s\S]*?checkResults: record\.checkResults/);
  assert.match(app, /hydrateActiveSessionFromWorld\(\{ force: true \}\)/);
  assert.match(html, /data-map-mode="world"[\s\S]*?data-map-mode="location"/);
  assert.match(app, /trait-effect-list/);
  assert.match(styles, /\.trait-effect-list span\.is-positive/);
  assert.match(styles, /\.trait-effect-list span\.is-negative/);
  assert.doesNotMatch(app, /entry\.sources|Source: world package|来源：世界包/);
  assert.match(styles, /\.party-member\.has-portrait \.party-initial/);
  assert.match(styles, /body\[data-runtime="world"\] #characterPanel \.stat-grid \{[\s\S]*?repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(styles, /\.resource-stack i\.experience em/);
  assert.match(styles, /\.session-rules-entry:not\(\.character-trait\) > summary[\s\S]*?grid-template-columns: 42px minmax\(0, 1fr\) 44px 14px 62px/);
  assert.match(styles, /summary > svg \{[\s\S]*?grid-column: 4/);
  assert.match(styles, /\.session-rules-entry \.game-entry-use \{[\s\S]*?grid-column: 5/);
  assert.match(styles, /\.session-map-links line/);
  assert.match(styles, /\.map-viewport\s*\{[\s\S]*?repeating-linear-gradient/);
  assert.match(styles, /\.map-canvas\s*\{[\s\S]*?background:\s*transparent/);
  assert.match(styles, /\.map-mode-tabs button\.active::after/);
  assert.match(app, /function makeLocationSettlementRecord[\s\S]*?libraryText\('Location updated', '位置已更新'\)/);
  assert.match(app, /location\?\.content\?\.publicSummary/);
  assert.match(app, /areaName \? `\$\{locationName\} — \$\{areaName\}` : locationName/);
  assert.doesNotMatch(app, /record\.sourceKind !== 'scene\.set'/);
  assert.doesNotMatch(app, /Set the opening scene from compiled participants/);
  assert.match(settlementProjector, /function projectSettlements[\s\S]*?resource\.adjust[\s\S]*?inventory\.adjust[\s\S]*?equipment\.equip[\s\S]*?player\.move[\s\S]*?quest\./);
  assert.match(settlementProjector, /return null;[\s\S]*?\.filter\(Boolean\)/);
  assert.doesNotMatch(settlementProjector, /reason: op\.reason|opId: op\.opId/);
});

test('turn status uses controller phases and check results render inside settlement projection', () => {
  assert.match(app, /planning: 'understanding'[\s\S]*?adjudicating: 'adjudicating'[\s\S]*?'awaiting-narrative': 'narrating'[\s\S]*?'validating-narrative': 'validating'[\s\S]*?persisting: 'persisting'/);
  assert.match(app, /context\.setPhase\('adjudicating'\)[\s\S]*?requestGmActionAssessment/);
  assert.match(app, /function makeCheckResultRecord\(check\)[\s\S]*?turn-check-formula[\s\S]*?critical-failure/);
  assert.match(app, /function appendSettlement\(turn, records = \[\], \{ open = true, checkResults = \[\] \} = \{\}\)[\s\S]*?checks\.forEach\(check => panel\.append\(makeCheckResultRecord\(check\)\)\)[\s\S]*?settlementRecords\.forEach/);
  assert.match(styles, /\.turn-check-result[\s\S]*?\.turn-check-formula[\s\S]*?outcome-critical-failure/);
});
