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

test('release tree scanner rejects local absolute paths and private attachment references', t => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-release-content-'));
  t.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));
  const localPath = ['C:', 'Users', 'example', 'notes.txt'].join('\\');
  const privateReference = ['.private', 'attachment.jpg'].join('/');
  fs.writeFileSync(path.join(temporaryRoot, 'notes.md'), `Local source: ${localPath}\nAttachment: ${privateReference}`);
  const result = runScanner(temporaryRoot);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Windows drive path: notes\.md/);
  assert.match(result.stderr, /private attachment reference: notes\.md/);
});

test('release tree scanner rejects shallow drive, nested drive, UNC, and private Unix paths', t => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-release-paths-'));
  t.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));
  const samples = [
    ['C:', 'secret.txt'].join('\\'),
    ['C:', 'temp', 'secret.txt'].join('\\'),
    ['', '', 'server', 'share', 'secret.txt'].join('\\'),
    ['', 'tmp', 'private', 'secret.txt'].join('/'),
    ['', 'home', 'example', 'secret.txt'].join('/'),
    ['', 'Users', 'example', 'secret.txt'].join('/')
  ];
  fs.writeFileSync(path.join(temporaryRoot, 'paths.md'), samples.join('\n'));
  const result = runScanner(temporaryRoot);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Windows drive path: paths\.md/);
  assert.match(result.stderr, /UNC path: paths\.md/);
  assert.match(result.stderr, /Unix private path: paths\.md/);
});
