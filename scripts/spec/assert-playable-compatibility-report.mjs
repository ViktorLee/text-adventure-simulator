import fs from 'node:fs';
import path from 'node:path';

export function computeCompatibilityStatus(report) {
  const diagnostics = Array.isArray(report?.diagnostics) ? report.diagnostics : [];
  const checks = Array.isArray(report?.checks) ? report.checks : [];
  const hasError = diagnostics.some(item => item?.severity === 'error');
  const hasBlockingDiagnostic = diagnostics.some(item => item?.blocksPlayable === true);
  const hasBlockingCheck = checks.some(item => item?.blocksPlayable === true && item?.status !== 'passed');
  if (hasError) return 'rejected';
  if (hasBlockingDiagnostic || hasBlockingCheck) return 'needs-review';
  if (!checks.length || checks.some(item => item?.status === 'not-run')) return 'compiled';
  return 'playable';
}

export function assertPlayableCompatibilityReport(report) {
  const errors = [];
  if (!report || typeof report !== 'object') errors.push('report must be an object');
  for (const [index, item] of (report?.diagnostics || []).entries()) {
    if (!['explicit','inferred','unresolved'].includes(item.interpretationStatus)) errors.push(`diagnostics[${index}] missing interpretationStatus`);
    if (!Array.isArray(item.sourceRefs) || item.sourceRefs.length === 0) errors.push(`diagnostics[${index}] missing sourceRefs`);
    if (typeof item.blocksPlayable !== 'boolean') errors.push(`diagnostics[${index}] missing blocksPlayable`);
    if (item.interpretationStatus === 'inferred' && (typeof item.confidence !== 'number' || !item.interpretationNotes)) errors.push(`diagnostics[${index}] inferred mapping requires confidence and notes`);
    if (item.interpretationStatus === 'unresolved' && !item.interpretationNotes) errors.push(`diagnostics[${index}] unresolved mapping requires notes`);
  }
  const computed = computeCompatibilityStatus(report);
  if (report?.status !== computed) errors.push(`status mismatch: declared=${report?.status} computed=${computed}`);
  if (report?.status === 'playable' && computed !== 'playable') errors.push('playable report contains blocking conditions');
  if (errors.length) {
    const error = new Error(errors.join('\n'));
    error.code = 'COMPATIBILITY_REPORT_INVALID';
    throw error;
  }
  return report;
}

if (import.meta.url === `file://${process.argv[1].replaceAll('\\','/')}` || process.argv[1]?.endsWith('assert-playable-compatibility-report.mjs')) {
  const input = process.argv[2];
  if (!input) {
    console.error('usage: node assert-playable-compatibility-report.mjs <report.json> [--expect-invalid]');
    process.exit(2);
  }
  const expectInvalid = process.argv.includes('--expect-invalid');
  try {
    const report = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'));
    assertPlayableCompatibilityReport(report);
    if (expectInvalid) throw new Error('expected report to be invalid');
    console.log(`compatibility report valid: ${report.worldId} -> ${report.status}`);
  } catch (error) {
    if (expectInvalid && error.code === 'COMPATIBILITY_REPORT_INVALID') {
      console.log(`compatibility report rejected as expected: ${error.message.split('\n')[0]}`);
      process.exit(0);
    }
    console.error(error.message);
    process.exit(1);
  }
}
