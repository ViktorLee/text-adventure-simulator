import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scanner = path.join(repositoryRoot, 'scripts', 'spec', 'check-release-tree.mjs');

function runScanner(directory) {
  return spawnSync(process.execPath, [scanner, directory], { encoding: 'utf8' });
}

test('release tree scanner accepts a clean staging tree', t => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-release-clean-'));
  t.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));
  fs.mkdirSync(path.join(temporaryRoot, 'src'));
  fs.writeFileSync(path.join(temporaryRoot, 'src', 'index.html'), '<!doctype html><title>TAS</title>');
  const result = runScanner(temporaryRoot);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /passes forbidden-path scan/i);
});

test('release tree scanner rejects private, save, world and absolute-path content', t => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-release-dirty-'));
  t.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));
  fs.mkdirSync(path.join(temporaryRoot, '.private'));
  fs.mkdirSync(path.join(temporaryRoot, 'saves'));
  fs.mkdirSync(path.join(temporaryRoot, 'worlds'));
  fs.writeFileSync(path.join(temporaryRoot, '.env.local'), 'SECRET=test');
  fs.writeFileSync(path.join(temporaryRoot, 'notes.md'), 'Local source: C:\\Users\\example\\private.txt');
  const result = runScanner(temporaryRoot);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /forbidden: \.env\.local/);
  assert.match(result.stderr, /forbidden: \.private/);
  assert.match(result.stderr, /local data: saves/);
  assert.match(result.stderr, /local data: worlds/);
  assert.match(result.stderr, /absolute Windows path: notes\.md/);
});
