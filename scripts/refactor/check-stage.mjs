import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const milestone = process.argv.includes('--milestone');
const explicitTask = process.argv.find(argument => /^--task=/.test(argument))?.split('=')[1];
const legacyStatusPath = path.join(repositoryRoot, 'docs', 'engineering', 'REFACTOR_STATUS.md');
const currentStatePath = path.join(repositoryRoot, 'docs', 'tas', 'TAS_CURRENT_STATE.md');
const hasLegacyStatus = fs.existsSync(legacyStatusPath);
const status = fs.readFileSync(hasLegacyStatus ? legacyStatusPath : currentStatePath, 'utf8');
// The legacy Task marker was retired with REFACTOR_STATUS.md; the current TAS authority
// has no task number, so an implicit check uses the strictest release-gate mapping.
const task = String(explicitTask || status.match(/当前 Task：`([^`]+)`/)?.[1] || (!hasLegacyStatus ? '14' : '')).toUpperCase();

const focusedTests = {
  '03': ['tests/runtime-v2-contracts.test.js', 'tests/session-v2.test.js', 'tests/session-migration.test.js', 'tests/library-manager.test.mjs', 'tests/release-build.test.mjs'],
  '04': ['tests/state-reducer.test.js', 'tests/runtime-v2-contracts.test.js', 'tests/runtime-v1-protections.test.js'],
  '05': ['tests/rule-resolver.test.js', 'tests/state-reducer.test.js', 'tests/gm-runtime.test.js', 'tests/runtime-v2-contracts.test.js'],
  '06': ['tests/story-start-compiler.test.js', 'tests/gm-runtime.test.js', 'tests/ai-narrative-smoke.test.js', 'tests/runtime-v2-contracts.test.js'],
  '07': ['tests/external-world-importer.test.mjs', 'tests/world-ir-compiler.test.mjs', 'tests/library-manager.test.mjs', 'tests/runtime-v2-contracts.test.js'],
  '08': ['tests/context-builder.test.js', 'tests/session-runtime.test.js', 'tests/gm-runtime.test.js', 'tests/ai-narrative-smoke.test.js', 'tests/library-manager.test.mjs'],
  '09': ['tests/turn-controller.test.js', 'tests/atomic-guard.test.js', 'tests/gm-runtime.test.js', 'tests/state-reducer.test.js'],
  '10': ['tests/ui-selectors.test.js', 'tests/world-session-ui.test.js', 'tests/session-runtime.test.js', 'tests/turn-controller.test.js'],
  '11': ['tests/world-session-ui.test.js', 'tests/runtime-v1-protections.test.js'],
  '12A': ['tests/quest-lifecycle.test.js', 'tests/state-reducer.test.js', 'tests/story-start-compiler.test.js', 'tests/ui-selectors.test.js'],
  '12B': ['tests/relationship-runtime.test.js', 'tests/state-reducer.test.js', 'tests/quest-lifecycle.test.js', 'tests/ui-selectors.test.js', 'tests/session-runtime.test.js'],
  '12C': ['tests/session-runtime.test.js'],
  '13': ['tests/library-manager.test.mjs', 'tests/context-builder.test.js', 'tests/world-session-ui.test.js', 'tests/release-build.test.mjs'],
  '14': [
    'tests/runtime-v2-contracts.test.js', 'tests/session-migration.test.js', 'tests/library-manager.test.mjs',
    'tests/state-reducer.test.js', 'tests/rule-resolver.test.js', 'tests/story-start-compiler.test.js',
    'tests/context-builder.test.js', 'tests/turn-controller.test.js', 'tests/quest-lifecycle.test.js',
    'tests/relationship-runtime.test.js', 'tests/external-world-importer.test.mjs', 'tests/world-ir-compiler.test.mjs',
    'tests/runtime-v2-long-run.test.js', 'tests/runtime-v2-production-cutover.test.mjs', 'tests/release-build.test.mjs', 'tests/release-tree-policy.test.mjs'
  ]
};

function run(label, command, args, options = {}) {
  process.stdout.write(`\n[refactor:check] ${label}\n`);
  const result = spawnSync(command, args, { cwd: repositoryRoot, encoding: 'utf8', stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const tests = (focusedTests[task] || []).filter(file => fs.existsSync(path.join(repositoryRoot, file)));
if (!tests.length) throw new Error(`No focused test mapping is available for Task ${task || '(unknown)'}.`);

run(`Task ${task} focused tests`, process.execPath, ['--test', ...tests]);
run('Schema and stable contract checks', process.execPath, ['--test', 'tests/runtime-v2-contracts.test.js']);
if (task === '11' || task === '13' || task === '14') {
  run('Chromium E2E and accessibility checks', process.execPath, ['node_modules/@playwright/test/cli.js', 'test']);
}
if (task === '13' || task === '14') run('large-world and long-session performance budgets', process.execPath, ['scripts/refactor/perf-budget.mjs']);
if (task === '14') run('anonymous v1 migration dry-run', process.execPath, ['scripts/refactor/migration-dry-run.mjs']);
run('working-tree whitespace check', 'git', ['diff', '--check']);
run('branch whitespace check', 'git', [
  'diff', '--check', 'origin/main...HEAD', '--', '.',
  ':!docs/external-reference/world-packages/**',
  ':!docs/external-reference/archived-world-packages/**',
  ':!docs/external-reference/save-references/**'
]);

const worktree = spawnSync('git', ['status', '--porcelain=v1'], { cwd: repositoryRoot, encoding: 'utf8' });
if (worktree.status !== 0) process.exit(worktree.status ?? 1);
const unsafe = worktree.stdout.split(/\r?\n/).filter(line => /(?:^|[\\/])(?:saves|sessions|\.env|\.private)(?:[\\/]|$)/i.test(line.slice(3)));
if (unsafe.length) throw new Error(`Unsafe local/private paths are present in the worktree:\n${unsafe.join('\n')}`);
process.stdout.write(`\n[refactor:check] worktree entries: ${worktree.stdout.trim() ? worktree.stdout.trim().split(/\r?\n/).length : 0}\n`);

if (milestone || task === '11' || task === '13') {
  run('full Node test suite', process.execPath, ['--test']);
}
if (milestone) {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-refactor-milestone-'));
  try {
    run('Player/Developer build and release privacy scan', process.execPath, [
      'scripts/build-release.mjs', '--output', output, '--version', 'refactor-check', '--skip-service-check'
    ]);
  } finally {
    fs.rmSync(output, { recursive: true, force: true });
  }
}

process.stdout.write(`\n[refactor:check] Task ${task}${milestone ? ' milestone' : ''} checks passed.\n`);
