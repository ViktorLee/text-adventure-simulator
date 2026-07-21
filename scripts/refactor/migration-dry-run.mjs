import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const migration = require('../../src/runtime/migration-runtime.js');
const sessionV2 = require('../../src/runtime/session-v2.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const fixturePath = path.join(root, 'tests', 'fixtures', 'refactor', 'session-v1-minimal.json');
const originalText = fs.readFileSync(fixturePath, 'utf8');
const original = JSON.parse(originalText);
const clone = value => JSON.parse(JSON.stringify(value));
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort((left, right) => left.localeCompare(right, 'en')).map(key => [key, canonical(value[key])]))
  : value;
const equal = (left, right) => JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const timestamp = '2026-07-22T00:00:00Z';

const samples = [
  { id: 'anonymous-minimal', input: clone(original), knownAreaIds: ['area:a'] },
  {
    id: 'anonymous-legacy-settlement', input: (() => {
      const value = clone(original);
      value.id = 'session-v1-settlement';
      value.narrative.records = [{ id: 'record:1', turn: 1, kind: 'turn', text: 'A prior event.', blocks: [], settlements: [{ kind: 'resource', delta: 2 }], createdAt: timestamp }];
      return value;
    })(), knownAreaIds: ['area:a']
  },
  { id: 'anonymous-unresolved-area', input: { ...clone(original), id: 'session-v1-unresolved' }, knownAreaIds: ['area:other'] }
];

const results = samples.map(sample => {
  const sourceBefore = clone(sample.input);
  const context = {
    timestamp, sourceHash: digest(JSON.stringify(canonical(sample.input))), backupPath: `${sample.id}.v1-backup`, knownAreaIds: sample.knownAreaIds,
    worldRef: { id: sample.input.world.id, title: sample.input.world.title, version: sample.input.world.version, hash: sample.input.world.hash, sourceLanguage: 'en', narrativeLanguage: 'zh-CN' }
  };
  const first = migration.migrateSessionV1ToV2(sample.input, context);
  const second = migration.migrateSessionV1ToV2(sample.input, context);
  const validation = sessionV2.validateSessionV2(first.session);
  return {
    sampleId: sample.id,
    sourceSha256: digest(JSON.stringify(canonical(sample.input))),
    status: first.migrationReport.status,
    warnings: first.migrationReport.warnings.length,
    conflicts: first.migrationReport.conflicts.length,
    deterministic: equal(first, second),
    sessionValid: validation.ok,
    sourceUnchanged: equal(sample.input, sourceBefore)
  };
});

const output = {
  format: 'tas-runtime-v2-migration-dry-run', formatVersion: 1, generatedAt: timestamp,
  sourceFixture: 'tests/fixtures/refactor/session-v1-minimal.json', sourceFixtureSha256: digest(originalText),
  anonymized: true, writesPerformed: false, samples: results,
  summary: {
    total: results.length,
    ready: results.filter(result => result.status !== 'blocked').length,
    blocked: results.filter(result => result.status === 'blocked').length,
    deterministic: results.every(result => result.deterministic),
    valid: results.every(result => result.sessionValid && result.sourceUnchanged)
  }
};

process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
if (!output.summary.deterministic || !output.summary.valid) process.exit(1);
