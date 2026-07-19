const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'src', 'styles.css'), 'utf8');

test('production entry uses the generic session runtime without static Demo characters', () => {
  const runtimeScript = html.match(/<script src="session-runtime\.js\?v=([0-9]+\.[0-9]+\.[0-9]+)"><\/script>/);
  const appScript = html.match(/<script src="app\.js\?v=([0-9]+\.[0-9]+\.[0-9]+)"><\/script>/);
  assert.ok(runtimeScript && appScript);
  assert.equal(runtimeScript[1], appScript[1]);
  assert.ok(runtimeScript.index < appScript.index);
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

test('world runtime owns panels and recoverable save entry points without Demo action chips', () => {
  assert.match(app, /document\.body\.dataset\.runtime = 'world'/);
  assert.doesNotMatch(html, /storySuggestions|actions\.prototype|情境行动/);
  assert.doesNotMatch(styles, /composer-hint|composer-hint-space|quick-action-shelf|\.suggestions/);
  assert.doesNotMatch(app, /deriveActions|renderPreparedSessionSuggestions|renderSuggestions/);
  assert.match(app, /function openPanel\(id, force\)[\s\S]*?if \(open !== panel\)/);
  assert.match(app, /button\.classList\.toggle\('is-active', active\)/);
  assert.doesNotMatch(app, /session\.storyStart\.description \? ' ' \+ session\.storyStart\.description/);
  assert.match(app, /function preparedOpeningFallback\(session\)[\s\S]*?session\.currentLocation\?\.summary/);
  assert.match(app, /sessionRuntime\.findCharacter\(session, block\.speakerId\)/);
  assert.match(app, /function saveCurrentLibrarySnapshot\(\)[\s\S]*?saveActiveSession/);
  assert.match(app, /function createCheckpoint\(event\)[\s\S]*?saveActiveSession/);
  assert.match(app, /data-library-action="load"/);
  assert.match(app, /sessionRuntime\.checkWorldCompatibility/);
  assert.match(app, /await assertWorldReadyForSession\(worldKey\)/);
  assert.match(app, /await assertWorldReadyForSession\(world\.key \|\| world\.id\)/);
  assert.match(app, /session\.objective\?\.currentStep \|\| libraryText\('No tracked objective', '无追踪目标'\)/);
  assert.match(app, /activeSession = savePayload\.state;\s*persistActiveSession\(\)/);
  assert.match(app, /session\.world\.key \|\| session\.world\.id/);
  assert.match(app, /catch \(error\) \{[\s\S]*?actionInput\.value = action;[\s\S]*?This turn was not generated/);
  assert.match(app, /Promise\.all\(summaries\.map\(async summary => \{[\s\S]*?loadError:/);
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
  assert.match(app, /function renderSceneCast[\s\S]*?activeSession\.scene\?\.characters/);
  assert.match(app, /portraitUrl \? '' : profile\.name/);
  assert.match(app, /tab === 'abilities'[\s\S]*?profile\?\.skills[\s\S]*?profile\?\.abilities/);
  assert.match(app, /tab === 'gear'[\s\S]*?profile\?\.items/);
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
  assert.match(app, /sessionRuntime\.locationGraph\(activeSession\)/);
  assert.match(app, /sessionRuntime\.travelToArea\(session, travelTargetId\)/);
  assert.match(app, /function playPreparedSessionAction[\s\S]*?collapseSettlements\(\)[\s\S]*?result\.draft\?\.settlements[\s\S]*?appendSettlement\(nextTurn, settlements\)/);
  assert.match(app, /function restorePreparedSessionNarrative[\s\S]*?lastSettlementIndex[\s\S]*?appendSettlement\(record\.turn, record\.settlements, \{ open: index === lastSettlementIndex \}\)/);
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
  assert.match(styles, /\.map-mode-tabs button\.active::after/);
});
