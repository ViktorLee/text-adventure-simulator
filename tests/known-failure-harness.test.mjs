import test from 'node:test';
import assert from 'node:assert/strict';
import { runKnownFailures } from '../scripts/known-failures/run-known-failures.mjs';

test('remaining Runtime v2 known-failure harness reproduces the five-item red baseline', () => {
  const summary = runKnownFailures();
  assert.equal(summary.manifest.scenarios.length, 5);
  assert.deepEqual(
    summary.results.filter(result => result.errors.length).map(result => ({
      id: result.entry.id,
      errors: result.errors
    })),
    []
  );
  assert.equal(summary.ok, true);
});

test('structural sentinels are provisional and declare a mandatory behavioral replacement stage', () => {
  const summary = runKnownFailures();
  const sentinels = summary.manifest.scenarios.filter(entry => entry.evidenceMode?.includes('structural-sentinel'));
  assert.deepEqual(sentinels.map(entry => entry.id).sort(), ['custom-archetype']);
  for (const entry of sentinels) {
    assert.equal(entry.stability, 'provisional');
    assert.match(entry.replaceByTask, /^(?:02A|03)-/);
    assert.match(entry.replacementRequirement, /无副作用/);
    assert.match(entry.replacementRequirement, /真实/);
  }
});
