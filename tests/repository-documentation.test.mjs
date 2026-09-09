import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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
  'docs/tas/TAS_CURRENT_STATE.md',
  'docs/tas/TAS_ROADMAP_AND_DEFERRED.md',
  'docs/tas/TAS_REPOSITORY_MAP.md',
  'docs/archive/README.md',
  'docs/external-reference/README.md',
  'docs/external-reference/world-packages/README.md',
  'docs/external-reference/archived-world-packages/README.md',
  'docs/external-reference/save-references/README.md'
];

const bootstrapDocuments = [
  'README.md',
  'docs/README.md',
  'docs/tas/README.md',
  'docs/tas/TAS_CURRENT_STATE.md',
  'SDL.md'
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

test('AGENTS bootstrap stays concise and routes to the startup documents', () => {
  const agents = fs.readFileSync(absolute('AGENTS.md'), 'utf8');
  for (const document of bootstrapDocuments) {
    assert.equal(fs.existsSync(absolute(document)), true, `missing required document: ${document}`);
    assert.match(agents, new RegExp(document.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `AGENTS does not route to ${document}`);
  }
  assert.doesNotMatch(agents, /依次读取[\s\S]*TAS_PRODUCT_CONSTITUTION\.md/);
  assert.doesNotMatch(agents, /依次读取[\s\S]*TAS_COLLABORATION_AND_EXECUTION_RULES\.md/);
});

test('acceptance corpus manifest keeps six hashed current inputs and valid repository paths', () => {
  const corpus = JSON.parse(fs.readFileSync(absolute('docs/tas/TAS_ACCEPTANCE_CORPUS.json'), 'utf8'));
  assert.equal(corpus.schemaVersion, 1);
  assert.equal(Array.isArray(corpus.entries), true);
  assert.equal(corpus.entries.length, 6);
  for (const entry of corpus.entries) {
    assert.match(entry.fileName, /\.json$/);
    assert.match(entry.sha256, /^[a-f0-9]{64}$/);
    assert.equal(entry.fileName.includes('\\'), false);
    assert.equal(entry.fileName.includes('/'), false);
    if (entry.repositoryPath) {
      assert.equal(path.isAbsolute(entry.repositoryPath), false);
      const repositoryInput = absolute(entry.repositoryPath);
      assert.equal(fs.existsSync(repositoryInput), true, `missing repository input: ${entry.repositoryPath}`);
      const actualHash = crypto.createHash('sha256').update(fs.readFileSync(repositoryInput)).digest('hex');
      assert.equal(actualHash, entry.sha256, `hash mismatch for repository input: ${entry.repositoryPath}`);
    }
  }
});

test('External source directories separate current worlds, archived worlds, and save references', () => {
  const currentDirectory = absolute('docs/external-reference/world-packages');
  const currentLarion = fs.readdirSync(currentDirectory).filter(file => /larion.*\.json$/i.test(file));
  assert.deepEqual(currentLarion, ['official-world-larion-20260910.json']);
  assert.equal(fs.existsSync(absolute('docs/external-reference/archived-world-packages/official-world-larion-20260828.json')), true);
  assert.equal(fs.existsSync(absolute('docs/external-reference/archived-world-packages/official-world-larion-20260822.json')), true);
  assert.equal(fs.existsSync(absolute('docs/external-reference/save-references/alpha-save-larion-initial-tick-1.json')), true);
  assert.equal(fs.existsSync(absolute('docs/external-reference/source-samples')), false);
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
