const test = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('./fixtures/refactor/session-v1-minimal.json');
const migration = require('../src/runtime/migration-runtime.js');
const sessionV2 = require('../src/runtime/session-v2.js');
const contracts = require('../src/runtime/contract-runtime.js');
const migrationSchema = require('../schemas/runtime-v2/migration-report.schema.json');
const compatibilitySchema = require('../schemas/runtime-v2/compatibility-report.schema.json');

const context = { timestamp: '2026-07-21T13:14:01Z', sourceHash: 'source-hash', backupPath: 'save.v1-backup' };

test('minimal v1 migration maps authoritative state and is deterministic without mutation', () => {
  const input = structuredClone(fixture), before = structuredClone(input);
  const first = migration.migrateSessionV1ToV2(input, context);
  const second = migration.migrateSessionV1ToV2(input, context);
  assert.deepEqual(first, second);
  assert.deepEqual(input, before);
  assert.equal(first.session.revision, fixture.gm.revision);
  assert.deepEqual(first.session.transactions.auditRecords, fixture.gm.records);
  assert.equal(Object.hasOwn(first.session.transactions, 'revision'), false);
  assert.equal(first.session.player.inventory[0].itemTemplateId, 'potion');
  assert.equal(first.session.locationState.currentAreaId, 'area:a');
  assert.equal(sessionV2.validateSessionV2(first.session).ok, true);
  assert.equal(contracts.validateSchema(migrationSchema, first.migrationReport).ok, true);
  assert.equal(contracts.validateSchema(compatibilitySchema, first.compatibilityReport).ok, true);
});

test('scene actors and objective use stable non-duplicating instance identities', () => {
  const input = structuredClone(fixture);
  input.scene.characters = [{ id: 'npc:a', entityId: 'npc:a', name: 'A' }];
  input.scene.characterIds = ['npc:a'];
  input.objective = { id: 'goal:a', title: 'Do A' };
  const first = migration.migrateSessionV1ToV2(input, context).session;
  const second = migration.migrateSessionV1ToV2(input, context).session;
  assert.deepEqual(first.actorInstances, second.actorInstances);
  assert.deepEqual(first.quests, second.quests);
  assert.equal(first.scene.actorInstanceIds[0], first.actorInstances[0].instanceId);
  assert.equal(first.actorInstances[0].templateId, 'npc:a');
  assert.notEqual(first.actorInstances[0].instanceId, first.player.id);
  assert.equal(first.quests.length, 1);
  assert.ok(first.migration.warnings.some(item => item.code === 'objective-type-defaulted'));
});

test('corrupt locations block play while stable area IDs beat legacy summaries', () => {
  const conflict = structuredClone(fixture);
  conflict.currentLocation.summary = 'Summary for a different area';
  const stable = migration.migrateSessionV1ToV2(conflict, { ...context, knownAreaIds: ['area:a'] });
  assert.equal(stable.session.locationState.currentAreaId, 'area:a');
  assert.ok(stable.session.migration.warnings.some(item => item.code === 'legacy-location-summary'));
  const corrupt = migration.migrateSessionV1ToV2(conflict, { ...context, knownAreaIds: ['area:b'] });
  assert.equal(corrupt.migrationReport.status, 'blocked');
  assert.ok(corrupt.session.migration.conflicts.some(item => item.code === 'unresolved-location-binding' && item.blocksPlayable));
});

test('hard facts conflict with legacy dialogue without deleting narrative', () => {
  const input = structuredClone(fixture);
  input.scene.characters = [{ id: 'npc:silent', name: 'Silent', capabilities: { canSpeak: false } }];
  input.narrative.records = [{ id: 'record:1', turn: 1, kind: 'turn', text: 'Hello', createdAt: context.timestamp, blocks: [{ id: 'block:1', type: 'dialogue', speakerId: 'npc:silent', text: 'Hello' }] }];
  const result = migration.migrateSessionV1ToV2(input, context);
  assert.equal(result.session.narrative.records[0].blocks[0].text, 'Hello');
  assert.ok(result.session.migration.conflicts.some(item => item.code === 'canon-conflict' && item.blockId === 'block:1'));
  assert.equal(result.session.actorInstances[0].capabilities.canSpeak, false);
});

test('legacy settlements remain evidence and never alter state', () => {
  const input = structuredClone(fixture);
  input.narrative.records = [{ id: 'record:1', turn: 1, kind: 'turn', text: 'History', createdAt: context.timestamp, blocks: [], settlements: [{ hp: -100, item: 'invented' }] }];
  const beforePlayer = structuredClone(input.player);
  const result = migration.migrateSessionV1ToV2(input, context);
  const record = result.session.narrative.records[0];
  assert.equal(record.notAppliedToState, true);
  assert.deepEqual(record.legacySettlements, input.narrative.records[0].settlements);
  assert.deepEqual(result.session.player.resources, beforePlayer.resources);
  assert.equal(result.session.player.inventory[0].quantity, beforePlayer.items[0].quantity);
});

test('world incompatibility is visible and mappings deterministically rebind locations', () => {
  const mismatch = migration.migrateSessionV1ToV2(fixture, { ...context, worldRef: { id: 'world:other', version: '2', hash: 'other' } });
  assert.equal(mismatch.compatibilityReport.status, 'needs-review');
  assert.ok(mismatch.compatibilityReport.diagnostics.some(item => item.code === 'world-id-mismatch' && item.blocksPlayable));
  assert.equal(mismatch.migrationReport.status, 'blocked');
  const rebound = migration.migrateSessionV1ToV2(fixture, { ...context, worldRef: { id: 'world:test', version: '2', hash: 'other' }, compatibilityMap: { locations: { 'area:a': 'area:new', 'location:a': 'location:new' } } });
  assert.equal(rebound.session.locationState.currentAreaId, 'area:new');
  assert.equal(rebound.session.locationState.currentLocationId, 'location:new');
  assert.equal(rebound.compatibilityReport.diagnostics.some(item => item.blocksPlayable), false);
});

test('legacy string traits normalize to schema-valid rule entries', () => {
  const input = structuredClone(fixture);
  input.player.traits = ['Patient', '观察敏锐'];
  const result = migration.migrateSessionV1ToV2(input, context);
  assert.deepEqual(result.session.player.traits.map(item => item.name), input.player.traits);
  assert.equal(sessionV2.validateSessionV2(result.session).ok, true);
});
