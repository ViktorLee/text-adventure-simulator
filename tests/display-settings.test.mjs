import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const html = fs.readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
const app = fs.readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
const styles = fs.readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

test("display settings expose three persistent reading themes", () => {
  assert.match(html, /<html lang="zh-CN" data-theme="warm">/);
  assert.deepEqual([...html.matchAll(/data-theme-option="([^"]+)"/g)].map(match => match[1]), ["warm", "slate", "pine"]);
  assert.match(app, /const READING_THEMES = new Set\(\['warm', 'slate', 'pine'\]\)/);
  assert.match(app, /theme: document\.documentElement\.dataset\.theme \|\| 'warm'/);
  assert.match(app, /applyReadingTheme\(preferences\.theme, \{ persist: false \}\)/);
  assert.match(app, /button\.dataset\.themeOption/);
  assert.match(styles, /:root\[data-theme="warm"\]/);
  assert.match(styles, /:root\[data-theme="slate"\]/);
  assert.match(styles, /:root\[data-theme="pine"\]/);
  assert.match(styles, /--amber: var\(--highlight\)/);
  assert.match(styles, /--amber-soft: var\(--highlight-soft\)/);
  assert.match(styles, /--highlight-rgb: 217,166,87/);
  assert.match(styles, /--danger-rgb: 180,127,85/);
  assert.match(styles, /:root\s*\{[\s\S]*?--ink-0-rgb: 8,10,13/);
  assert.match(styles, /:root\[data-theme="warm"\][\s\S]*?--ink-2-rgb: 24,27,31/);
  assert.match(styles, /:root\[data-theme="slate"\][\s\S]*?--ink-2-rgb: 20,27,34/);
  assert.match(styles, /:root\[data-theme="pine"\][\s\S]*?--ink-2-rgb: 22,32,27/);
  assert.match(styles, /\.story-toolbar[^}]*rgba\(var\(--ink-0-rgb\),\.76\)/);
  assert.match(styles, /--line: rgba\(var\(--accent-rgb\), \.18\)/);
  assert.match(styles, /\.map-viewport[\s\S]*?var\(--ink-1\)/);
  assert.match(styles, /\.composer \{[^}]*background: var\(--ink-2\)/);
  assert.match(styles, /\.side-panel \{[\s\S]*?background: var\(--ink-1\)/);
  assert.match(styles, /\.new-game-page \{[\s\S]*?rgba\(var\(--ink-2-rgb\),\.98\)/);
  assert.doesNotMatch(styles, /rgba\(16, 30, 43, \.94\)|#151a20|#151a1e|#0f1318/);
  assert.doesNotMatch(styles, /rgba\(217,\s*166,\s*87,/);
  assert.doesNotMatch(styles, /rgba\(210,\s*118,\s*105,/);
  assert.doesNotMatch(html, /class="main-menu-action primary"/);
  assert.doesNotMatch(styles, /\.main-menu-action\.primary/);
  assert.doesNotMatch(styles, /\.main-menu-action:hover,[^}]*translateX/s);
  assert.match(styles, /\.main-menu-action\.danger \{[^}]*var\(--danger-rgb\)/);
});

test("library layout and HDR rendering hooks are present", () => {
  assert.match(html, /class="main-menu-page-header-inner"/);
  assert.match(styles, /\.main-menu-page-header-inner/);
  assert.match(styles, /@media \(dynamic-range: high\)/);
  assert.match(styles, /linear-gradient\(145deg in oklab/);
  assert.match(styles, /body::after/);
  assert.match(styles, /\.story-stage::before \{[^}]*position: sticky/);
  assert.match(styles, /\.scene-art \{[^}]*position: sticky/);
});

test("subtitle setup shares one preference, New Game, and Session UI path", () => {
  assert.match(app, /const SUBTITLE_LANGUAGE_VALUES = new Set\(\['', 'en', 'zh-CN'\]\)/);
  assert.match(app, /subtitleLanguageDefault/);
  assert.match(app, /newGameSetup = \{[\s\S]*?subtitleLanguage: ''/);
  assert.match(app, /subtitleLanguage: translationLanguage/);
  assert.match(app, /function updateSubtitleSettings\(event\)[\s\S]*?savePreferences\(\{ sessionDefaults: \{ subtitleLanguage: next \} \}\)[\s\S]*?commitSessionStateOps/);
  assert.doesNotMatch(html, /<select[^>]+id="subtitleLanguageSetting"/);
  assert.equal([...html.matchAll(/data-subtitle-language="/g)].length, 2);
  assert.equal([...html.matchAll(/id="bilingualSubtitlesSetting"/g)].length, 1);
  assert.match(html, /同时显示叙事与对白的第二语言字幕/);
  assert.doesNotMatch(html, /仅支持 English \/ 中文/);
  assert.match(app, /languageLabel\(uiSelectors\.settings\(session\)\.primaryDisplayLanguage \|\| uiSelectors\.settings\(session\)\.narrativeLanguage\)/);
  assert.match(app, /从下一次剧情生成开始生效，已有内容不会重新翻译/);
  assert.match(app, /用作新游戏的默认字幕设置/);
  assert.match(styles, /\.subtitle-language-options/);
  assert.match(styles, /\.new-game-subtitle-options/);
});
