import test from 'node:test';
import assert from 'node:assert/strict';
import { runKnownFailures } from '../scripts/known-failures/run-known-failures.mjs';

test('Runtime v2 red baseline is retired after production cutover regression coverage', () => {
  const summary = runKnownFailures();
  assert.equal(summary.manifest.scenarios.length, 0);
  assert.equal(summary.manifest.retiredScenarios.length, 5);
  assert.equal(summary.manifest.retiredBy, '14-final-migration-and-release-gate');
  assert.equal(summary.ok, true);
});

test('retired structural sentinels have behavioral replacements', () => {
  const summary = runKnownFailures();
  const sentinels = summary.manifest.retiredScenarios.filter(entry => entry.evidenceMode?.includes('structural-sentinel'));
  assert.deepEqual(sentinels.map(entry => entry.id).sort(), ['custom-archetype']);
  for (const entry of sentinels) {
    assert.equal(entry.stability, 'provisional');
    assert.match(entry.replaceByTask, /^(?:02A|03)-/);
    assert.match(entry.replacementRequirement, /无副作用/);
    assert.match(entry.replacementRequirement, /真实/);
  }
});
