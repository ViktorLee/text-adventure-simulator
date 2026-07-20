import { pathToFileURL } from 'node:url';
import {
  compareKnownFailure,
  loadKnownFailureManifest,
  runKnownFailureScenario
} from './known-failure-scenarios.mjs';

export function runKnownFailures() {
  const manifest = loadKnownFailureManifest();
  const results = manifest.scenarios.map(entry => {
    try {
      const actual = runKnownFailureScenario(entry);
      return { entry, actual, errors: compareKnownFailure(entry, actual) };
    } catch (error) {
      return {
        entry,
        actual: null,
        errors: [`unexpected exception: ${error.stack || error.message}`]
      };
    }
  });
  return {
    manifest,
    results,
    ok: results.every(result => result.errors.length === 0)
  };
}

function printSummary(summary) {
  for (const result of summary.results) {
    if (result.errors.length) {
      console.error(`not ok - ${result.entry.id}: ${result.errors.join('; ')}`);
      continue;
    }
    console.log(`ok - ${result.entry.id}: ${result.actual.code} @ ${result.actual.stage}`);
  }
  const matched = summary.results.filter(result => result.errors.length === 0).length;
  console.log(`known-failure baseline: ${matched}/${summary.results.length} matched`);
}

const invokedPath = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
if (import.meta.url === invokedPath) {
  const summary = runKnownFailures();
  printSummary(summary);
  if (!summary.ok) process.exitCode = 1;
}
