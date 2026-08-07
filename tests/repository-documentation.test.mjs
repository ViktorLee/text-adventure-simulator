import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const navigationDocuments = [
  'README.md',
  'AGENTS.md',
  'docs/README.md',
  'docs/tas/README.md',
  'docs/tas/TAS_REPOSITORY_MAP.md',
  'docs/archive/README.md'
];

const requiredAgentDocuments = [
  'README.md',
  'docs/README.md',
  'docs/tas/README.md',
  'docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md',
  'docs/tas/TAS_CURRENT_STATE.md',
  'docs/tas/TAS_PRODUCT_CONSTITUTION.md',
  'docs/tas/TAS_ROADMAP_AND_DEFERRED.md',
  'docs/tas/TAS_REPOSITORY_MAP.md',
  'SDL.md',
  'CHANGELOG.md'
];

function absolute(relativePath) {
  return path.join(root, ...relativePath.split('/'));
}

function localMarkdownTargets(relativePath) {
  const content = fs.readFileSync(absolute(relativePath), 'utf8');
  const targets = [];
  for (const match of content.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const raw = match[1].trim().replace(/^<|>$/g, '');
    if (!raw || raw.startsWith('#') || /^[a-z][a-z+.-]*:/i.test(raw)) continue;
    const withoutAnchor = decodeURIComponent(raw.split('#', 1)[0]);
    if (withoutAnchor) targets.push(withoutAnchor);
  }
  return targets;
}

test('repository navigation documents and their local Markdown links exist', () => {
  for (const document of navigationDocuments) {
    assert.equal(fs.existsSync(absolute(document)), true, `missing navigation document: ${document}`);
    for (const target of localMarkdownTargets(document)) {
      const resolved = path.resolve(path.dirname(absolute(document)), target);
      assert.equal(fs.existsSync(resolved), true, `broken local link in ${document}: ${target}`);
    }
  }
});

test('AGENTS bootstrap routes to every required authority document', () => {
  const agents = fs.readFileSync(absolute('AGENTS.md'), 'utf8');
  for (const document of requiredAgentDocuments) {
    assert.equal(fs.existsSync(absolute(document)), true, `missing required document: ${document}`);
    assert.match(agents, new RegExp(document.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `AGENTS does not route to ${document}`);
  }
});

test('repository map references the critical tracked directory families', () => {
  const map = fs.readFileSync(absolute('docs/tas/TAS_REPOSITORY_MAP.md'), 'utf8');
  for (const directory of ['src/', 'src/runtime/', 'scripts/', 'schemas/', 'tests/', 'docs/', 'saves/']) {
    assert.equal(fs.existsSync(absolute(directory)), true, `missing key directory: ${directory}`);
    assert.equal(map.includes(directory), true, `repository map omits ${directory}`);
  }
});

test('active specs have one canonical copy and migrated active paths are gone', () => {
  const specs = [
    'NARRATIVE_STYLE_GUIDE.md',
    'TASK_GENERATION_SPEC.md',
    'WORLD_PACKAGE_SPEC.md',
    'AI_NARRATIVE_TESTING.md'
  ];
  for (const spec of specs) {
    assert.equal(fs.existsSync(absolute(`docs/specs/${spec}`)), true, `missing canonical spec: ${spec}`);
    assert.equal(fs.existsSync(absolute(`docs/${spec}`)), false, `duplicate old canonical spec: docs/${spec}`);
  }

  for (const oldPath of ['docs/engineering', 'tasks/refactor', 'templates/refactor', 'docs/CHANGELOG_LEGACY.md']) {
    assert.equal(fs.existsSync(absolute(oldPath)), false, `migrated active path still exists: ${oldPath}`);
  }
  assert.equal(fs.existsSync(absolute('docs/archive/README.md')), true, 'archive warning/index is missing');
});

test('active navigation does not link to migrated canonical paths', () => {
  const forbidden = [
    'docs/NARRATIVE_STYLE_GUIDE.md',
    'docs/TASK_GENERATION_SPEC.md',
    'docs/WORLD_PACKAGE_SPEC.md',
    'docs/AI_NARRATIVE_TESTING.md',
    'docs/CHANGELOG_LEGACY.md',
    'tasks/refactor/',
    'templates/refactor/'
  ];
  for (const document of navigationDocuments) {
    const content = fs.readFileSync(absolute(document), 'utf8');
    for (const oldPath of forbidden) {
      assert.equal(content.includes(oldPath), false, `${document} contains migrated active path ${oldPath}`);
    }
  }
});
