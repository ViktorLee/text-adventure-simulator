import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  extractRawAbsolutePathCandidates,
  extractStringLiteralValues,
  findDangerousAbsolutePaths,
  isDangerousAbsolutePath
} from '../scripts/spec/check-release-tree.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scanner = path.join(repositoryRoot, 'scripts', 'spec', 'check-release-tree.mjs');

function runScanner(directory) {
  return spawnSync(process.execPath, [scanner, directory], { encoding: 'utf8' });
}

function sampleTree(t, prefix, filename, content) {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));
  fs.writeFileSync(path.join(temporaryRoot, filename), content);
  return temporaryRoot;
}

function windowsPath(drive, ...segments) {
  return [drive, ...segments].join('\\');
}

function slashPath(...segments) {
  return ['', ...segments].join('/');
}

function uncPath(...segments) {
  return ['', '', ...segments].join('\\');
}

function javascriptTemplate(value) {
  return `\`${value.replaceAll('\\', '\\\\').replaceAll('`', '\\`')}\``;
}

test('release tree scanner accepts a clean staging tree', t => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-release-clean-'));
  t.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));
  fs.mkdirSync(path.join(temporaryRoot, 'src'));
  fs.writeFileSync(path.join(temporaryRoot, 'src', 'index.html'), '<!doctype html><title>TAS</title>');
  const result = runScanner(temporaryRoot);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /passes privacy scan/i);
});

test('release tree scanner rejects local data, environment files and generated artifacts', t => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-release-dirty-'));
  t.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));
  for (const directory of ['.git', '.cache', '.private', 'saves', 'sessions', 'worlds']) {
    fs.mkdirSync(path.join(temporaryRoot, directory));
  }
  fs.writeFileSync(path.join(temporaryRoot, '.env.example'), 'KEY=value');
  fs.writeFileSync(path.join(temporaryRoot, 'service.log'), 'log');
  const result = runScanner(temporaryRoot);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /forbidden path: \.git/);
  assert.match(result.stderr, /forbidden path: \.cache/);
  assert.match(result.stderr, /forbidden path: \.private/);
  assert.match(result.stderr, /forbidden path: saves/);
  assert.match(result.stderr, /forbidden path: sessions/);
  assert.match(result.stderr, /forbidden path: worlds/);
  assert.match(result.stderr, /environment file: \.env\.example/);
  assert.match(result.stderr, /generated artifact: service\.log/);
});

test('release tree scanner rejects private attachment references', t => {
  const privateReference = ['.private', 'attachment.jpg'].join('/');
  const temporaryRoot = sampleTree(t, 'tas-release-private-', 'notes.md', `Attachment: ${privateReference}`);
  const result = runScanner(temporaryRoot);
  assert.notEqual(result.status, 0, 'private attachment reference should fail the release scan');
  assert.match(result.stderr, /private attachment reference: notes\.md/);
});

const dangerousAbsolutePaths = [
  { name: 'uppercase drive root', label: 'Windows drive path', content: windowsPath('C:', 'secret.txt') },
  { name: 'lowercase drive root', label: 'Windows drive path', content: windowsPath('c:', 'secret.txt') },
  { name: 'uppercase drive nested', label: 'Windows drive path', content: windowsPath('C:', 'temp', 'secret.txt') },
  { name: 'lowercase drive nested', label: 'Windows drive path', content: windowsPath('c:', 'temp', 'secret.txt') },
  { name: 'uppercase drive forward slash', label: 'Windows drive path', content: ['C:', 'temp', 'secret.txt'].join('/') },
  { name: 'lowercase drive forward slash', label: 'Windows drive path', content: ['c:', 'temp', 'secret.txt'].join('/') },
  { name: 'UNC share', label: 'UNC path', content: uncPath('server', 'share', 'secret.txt') },
  { name: 'Unix tmp', label: 'Unix private path', content: slashPath('tmp', 'private', 'secret.txt') },
  { name: 'Unix home', label: 'Unix private path', content: slashPath('home', 'user', 'secret.txt') },
  { name: 'macOS Users', label: 'Unix private path', content: slashPath('Users', 'user', 'secret.txt') },
  {
    name: 'JSON escaped Windows path',
    label: 'Windows drive path',
    filename: 'sample.json',
    content: JSON.stringify({ path: windowsPath('C:', 'temp', 'secret.txt') })
  },
  {
    name: 'JSON escaped Windows root without extension',
    label: 'Windows drive path',
    filename: 'sample.json',
    content: JSON.stringify({ path: windowsPath('c:', 'secret') })
  },
  {
    name: 'JavaScript escaped real Windows path',
    label: 'Windows drive path',
    filename: 'sample.js',
    content: `const privatePath = ${JSON.stringify(windowsPath('c:', 'temp', 'secret.txt'))};`
  },
  {
    name: 'JavaScript escaped Windows root without extension',
    label: 'Windows drive path',
    filename: 'sample.js',
    content: `const privatePath = ${JSON.stringify(windowsPath('c:', 'secret'))};`
  },
  {
    name: 'JSON escaped UNC path',
    label: 'UNC path',
    filename: 'sample.json',
    content: JSON.stringify({ path: uncPath('server', 'share', 'secret.txt') })
  },
  {
    name: 'JavaScript escaped UNC path',
    label: 'UNC path',
    filename: 'sample.js',
    content: `const privatePath = ${JSON.stringify(uncPath('server', 'share', 'secret.txt'))};`
  },
  {
    name: 'JavaScript escaped C new neighbor',
    label: 'Windows drive path',
    filename: 'sample.js',
    content: `const privatePath = ${JSON.stringify(windowsPath('C:', 'new'))};`
  },
  {
    name: 'JavaScript escaped C notes neighbor',
    label: 'Windows drive path',
    filename: 'sample.js',
    content: `const privatePath = ${JSON.stringify(windowsPath('C:', 'notes'))};`
  },
  {
    name: 'JavaScript escaped T secret neighbor',
    label: 'Windows drive path',
    filename: 'sample.js',
    content: `const privatePath = ${JSON.stringify(windowsPath('T:', 'secret'))};`
  },
  {
    name: 'JavaScript path after apostrophe line comment',
    label: 'Windows drive path',
    filename: 'sample.js',
    content: `// don't expose local paths\nconst privatePath = ${JSON.stringify(windowsPath('C:', 'secret'))};`
  },
  {
    name: 'JavaScript path after quoted regular expression',
    label: 'Windows drive path',
    filename: 'sample.js',
    content: `const pattern = /["']/;\nconst privatePath = ${JSON.stringify(windowsPath('C:', 'secret'))};`
  },
  {
    name: 'JavaScript path after quoted block comment',
    label: 'Windows drive path',
    filename: 'sample.js',
    content: `/* user's "temporary" value */\nconst privatePath = ${JSON.stringify(windowsPath('C:', 'secret'))};`
  },
  {
    name: 'JavaScript UNC path after complex regular expression',
    label: 'UNC path',
    filename: 'sample.js',
    content: `const pattern = /[/"']/g;\nconst privatePath = ${JSON.stringify(uncPath('server', 'share', 'secret.txt'))};`
  },
  {
    name: 'JavaScript path after division expression',
    label: 'Windows drive path',
    filename: 'sample.js',
    content: `const ratio = total / count;\nconst privatePath = ${JSON.stringify(windowsPath('C:', 'secret'))};`
  },
  {
    name: 'JavaScript lowercase path after backtick line comment',
    label: 'Windows drive path',
    filename: 'sample.js',
    content: `// \`temporary\`\nconst privatePath = ${JSON.stringify(windowsPath('c:', 'secret'))};`
  },
  {
    name: 'JavaScript template static Windows path',
    label: 'Windows drive path',
    filename: 'sample.js',
    content: `const privatePath = ${javascriptTemplate(windowsPath('C:', 'secret'))};`
  }
];

for (const [index, sample] of dangerousAbsolutePaths.entries()) {
  test(`release tree scanner rejects ${sample.name}`, t => {
    const filename = sample.filename || `dangerous-${index}.md`;
    const temporaryRoot = sampleTree(t, 'tas-release-dangerous-', filename, sample.content);
    const result = runScanner(temporaryRoot);
    assert.notEqual(result.status, 0, `${sample.name} should fail the release scan`);
    assert.match(result.stderr, new RegExp(`${sample.label}: ${filename.replace('.', '\\.')}\\b`), sample.name);
  });
}

const allowedAbsolutePathLookalikes = [
  { name: 'JavaScript escaped text', content: String.raw`const text = "T:\\n-";` },
  { name: 'HTTPS URL', content: 'https://example.com/path/file.txt' },
  { name: 'localhost HTTP URL', content: 'http://127.0.0.1:4173/index.html' },
  { name: 'Windows drive regular expression', content: String.raw`const pattern = /^[A-Za-z]:\\\\/;` },
  {
    name: 'apostrophe comment before normal JavaScript string',
    content: `// don't treat this comment as a string\nconst value = "normal text";`
  },
  {
    name: 'quoted regular expression before normal JavaScript string',
    content: `const pattern = /["']/;\nconst value = "normal text";`
  },
  { name: 'JavaScript division expression', content: 'const ratio = total / count;' },
  { name: 'JavaScript template static text', content: 'const value = `normal text`;' }
];

for (const [index, sample] of allowedAbsolutePathLookalikes.entries()) {
  test(`release tree scanner accepts ${sample.name}`, t => {
    const filename = `allowed-${index}.js`;
    const temporaryRoot = sampleTree(t, 'tas-release-allowed-', filename, sample.content);
    const result = runScanner(temporaryRoot);
    assert.equal(result.status, 0, `${sample.name} should pass the release scan:\n${result.stderr}`);
    assert.match(result.stdout, /passes privacy scan/i, sample.name);
  });
}

test('raw and escaped candidates use the same absolute path predicate', () => {
  const rawPath = windowsPath('C:', 'secret');
  const source = `const privatePath = ${JSON.stringify(rawPath)};`;
  const rawCandidates = extractRawAbsolutePathCandidates(rawPath);
  const extracted = extractStringLiteralValues(source, '.js');
  const escapedCandidates = extracted.flatMap(extractRawAbsolutePathCandidates);

  assert.deepEqual(rawCandidates, [rawPath]);
  assert.deepEqual(escapedCandidates, [rawPath]);
  assert.equal(isDangerousAbsolutePath(rawCandidates[0]), true);
  assert.equal(isDangerousAbsolutePath(escapedCandidates[0]), true);
  assert.deepEqual(findDangerousAbsolutePaths(source, '.js'), [rawPath]);
});

test('JavaScript lexer extracts strings after comments, regular expressions and division', () => {
  const privatePath = windowsPath('C:', 'secret');
  const encodedPath = JSON.stringify(privatePath);
  const source = [
    `// don't treat this as a string`,
    `const quoted = /["']/;`,
    'const ratio = total / count;',
    `const privatePath = ${encodedPath};`
  ].join('\n');

  assert.deepEqual(extractStringLiteralValues(source, '.js'), [privatePath]);
  assert.deepEqual(findDangerousAbsolutePaths(source, '.js'), [privatePath]);
});

const ambiguousJavaScript = [
  { name: 'unterminated string', content: 'const value = "unfinished\nconst next = 1;' },
  { name: 'unterminated template', content: 'const value = `unfinished' },
  { name: 'unterminated regular expression', content: 'const value = /unfinished' },
  { name: 'unterminated block comment', content: '/* unfinished' }
];

for (const sample of ambiguousJavaScript) {
  test(`JavaScript lexer blocks ${sample.name}`, () => {
    assert.throws(
      () => extractStringLiteralValues(sample.content, '.js'),
      error => error?.code === 'LEXICAL_AMBIGUITY',
      sample.name
    );
  });
}

test('release tree scanner blocks lexical ambiguity', t => {
  const filename = 'ambiguous.js';
  const temporaryRoot = sampleTree(t, 'tas-release-ambiguous-', filename, '/* unfinished');
  const result = runScanner(temporaryRoot);

  assert.notEqual(result.status, 0, 'lexical ambiguity should fail the release scan');
  assert.match(result.stderr, /lexical ambiguity: unterminated block comment.*ambiguous\.js/i);
});
