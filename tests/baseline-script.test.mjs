import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const baselineScript = path.join(repositoryRoot, 'scripts', 'spec', 'check-baseline.mjs');

function run(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: 'utf8' });
}

function git(args, cwd) {
  const result = run('git', args, cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result;
}

test('baseline checker accepts descendant HEAD and rejects moved tag or unrelated HEAD', t => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-baseline-check-'));
  t.after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));
  const clone = path.join(temporaryRoot, 'repo');
  git(['clone', '--quiet', '--no-local', repositoryRoot, clone], temporaryRoot);
  fs.mkdirSync(path.join(clone, 'scripts', 'spec'), { recursive: true });
  fs.copyFileSync(baselineScript, path.join(clone, 'scripts', 'spec', 'check-baseline.mjs'));
  git(['config', 'user.name', 'Task 00 Test'], clone);
  git(['config', 'user.email', 'task00@example.invalid'], clone);
  git(['commit', '--quiet', '--allow-empty', '-m', 'descendant test commit'], clone);

  const descendant = run(process.execPath, ['scripts/spec/check-baseline.mjs', '.'], clone);
  assert.equal(descendant.status, 0, descendant.stderr || descendant.stdout);
  assert.match(descendant.stdout, /tag, ancestry and protected source hashes match/i);

  git(['tag', '--force', 'v0.8.0', 'HEAD'], clone);
  const movedTag = run(process.execPath, ['scripts/spec/check-baseline.mjs', '.'], clone);
  assert.notEqual(movedTag.status, 0);
  assert.match(movedTag.stderr, /v0\.8\.0 points to/);

  git(['tag', '--force', 'v0.8.0', '4e78687fb03f558e5916b58f8cca274f3f6f4b20'], clone);
  git(['checkout', '--quiet', '--orphan', 'unrelated-history'], clone);
  git(['commit', '--quiet', '--allow-empty', '-m', 'unrelated test commit'], clone);
  const unrelated = run(process.execPath, ['scripts/spec/check-baseline.mjs', '.'], clone);
  assert.notEqual(unrelated.status, 0);
  assert.match(unrelated.stderr, /is not an ancestor of current HEAD/);
});
