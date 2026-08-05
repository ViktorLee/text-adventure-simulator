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
  assert.equal(first.session.settings.contentRating, 'mature');
  assert.equal(migration.migrateSessionV1ToV2(input, { ...context, contentRating: 'unrated' }).session.settings.contentRating, 'mature');
  assert.equal(sessionV2.validateSessionV2(first.session).ok, true);
  assert.equal(contracts.validateSchema(migrationSchema, first.migrationReport).ok, true);
  assert.equal(contracts.validateSchema(compatibilitySchema, first.compatibilityReport).ok, true);
});

test('v1 migration normalizes explicit negative Player and NPC Health with one diagnostic each', () => {
  const input = structuredClone(fixture);
  input.player.resources[0].resourceRole = 'health';
  input.player.resources[0].current = -6;
  input.scene.characters = [{
    id: 'npc:negative-health', entityId: 'npc:negative-health', name: 'Negative Health NPC',
    resources: [{ id: 'resource:npc-health', name: 'Health', resourceRole: 'health', current: -2, max: 5 }],
    statuses: []
  }];
  input.scene.characterIds = ['npc:negative-health'];
  const result = migration.migrateSessionV1ToV2(input, context);

  assert.equal(result.session.player.resources[0].current, 0);
  assert.equal(result.session.actorInstances[0].resources[0].current, 0);
  assert.deepEqual(result.session.migration.warnings.filter(warning => warning.code === 'health-current-normalized-to-zero'), [
    { code: 'health-current-normalized-to-zero', actorId: 'player', resourceId: 'hp', previousCurrent: -6, normalizedCurrent: 0 },
    { code: 'health-current-normalized-to-zero', actorId: result.session.actorInstances[0].instanceId, resourceId: 'resource:npc-health', previousCurrent: -2, normalizedCurrent: 0 }
  ]);
  assert.equal(result.migrationReport.warnings.filter(warning => warning.code === 'health-current-normalized-to-zero').length, 2);
  assert.equal(result.session.actorInstances[0].statuses.length, 0);
  assert.equal(sessionV2.validateSessionV2(result.session).ok, true);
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
  const rebound = migration.migrateSessionV1ToV2(fixture, { ...context, worldRef: { id: 'world:test', version: '2', hash: 'other' }, compatibilityMap: { areaIds: { 'area:a': 'area:new' }, locationIds: { 'location:a': 'location:new' }, world: { hash: 'unused', [fixture.world.hash]: 'other' }, worldVersion: { [fixture.world.version]: '2' } } });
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

test('rich legacy fields, overlays, and every settlement container remain recoverable', () => {
  const input = structuredClone(fixture);
  input.player.items = [
    { id: 'A B', name: 'One', description: 'Description', quantity: 1, quality: 'rare', effects: [{ kind: 'legacy' }], custom: 'keep' },
    { id: 'A-B', name: 'Two', quantity: 1 },
    { id: 'same', name: 'First', quantity: 1, custom: 'first' },
    { id: 'same', name: 'Second', quantity: 2, custom: 'second' }
  ];
  input.scene.characters = [{ id: 'npc:x', entityId: 'npc:template', name: 'X', gender: 'f', portraitUrl: 'portrait', color: '#abc', custom: 'keep' }];
  input.objective = { id: 'objective:x', title: 'Objective', description: 'Details', currentStep: 'step:x', rewards: ['reward:x'], custom: 'keep' };
  input.overlays = { world: { worldKey: 'world-value' }, session: { sessionKey: 'session-value' } };
  input.settlements = [{ top: true }];
  input.narrative.records = [{ id: 'record:1', turn: 1, kind: 'turn', text: 'History', createdAt: context.timestamp, blocks: [{ id: 'block:1', type: 'narration', text: 'History', oldSettlement: { block: true } }] }];
  const result = migration.migrateSessionV1ToV2(input, context);
  assert.notEqual(result.session.player.inventory[0].stackId, result.session.player.inventory[1].stackId);
  assert.deepEqual(result.session.player.inventory[0].data.legacyVariants[0], input.player.items[0]);
  assert.equal(result.session.player.inventory.find(stack => stack.itemTemplateId === 'same').data.legacyVariants.length, 2);
  assert.ok(result.session.migration.warnings.some(warning => warning.code === 'inventory-stack-data-conflict'));
  assert.deepEqual(result.session.actorInstances[0].data.legacy, input.scene.characters[0]);
  assert.deepEqual(result.session.quests[0].data.legacy, input.objective);
  assert.deepEqual(result.session.migration.warnings.find(warning => warning.code === 'legacy-overlays-preserved').legacyValue, input.overlays);
  assert.ok(result.session.narrative.records.some(record => record.id === 'migration:legacy-settlements' && record.notAppliedToState));
  assert.equal(result.session.narrative.records[0].notAppliedToState, true);
  assert.equal(sessionV2.validateSessionV2(result.session).ok, true);
});

test('actor IDs survive unrelated insertion and unresolved speakers block migration', () => {
  const input = structuredClone(fixture);
  input.scene.characters = [{ id: 'npc:x', entityId: 'npc:template', name: 'X' }];
  const first = migration.migrateSessionV1ToV2(input, context).session.actorInstances[0].instanceId;
  input.scene.characters.unshift({ id: 'npc:y', entityId: 'npc:other', name: 'Y' });
  const second = migration.migrateSessionV1ToV2(input, context).session.actorInstances.find(actor => actor.name === 'X').instanceId;
  assert.equal(first, second);
  input.narrative.records = [{ id: 'record:x', turn: 1, kind: 'turn', text: 'Unknown', createdAt: context.timestamp, blocks: [{ id: 'block:x', type: 'dialogue', speakerId: 'npc:missing', text: 'Unknown' }] }];
  const unresolved = migration.migrateSessionV1ToV2(input, context);
  assert.equal(unresolved.migrationReport.status, 'blocked');
  assert.ok(unresolved.session.migration.conflicts.some(conflict => conflict.code === 'unresolved-speaker-binding' && conflict.blockId === 'block:x'));
});

test('same-template actors keep distinct identities when their order changes', () => {
  const first = structuredClone(fixture);
  first.scene.characters = [
    { templateId: 'npc:guard', name: 'North Guard' },
    { templateId: 'npc:guard', name: 'South Guard' }
  ];
  first.scene.characterIds = [];
  const second = structuredClone(first);
  second.scene.characters.reverse();
  const firstResult = migration.migrateSessionV1ToV2(first, context);
  const secondResult = migration.migrateSessionV1ToV2(second, context);
  const idsByName = result => Object.fromEntries(result.session.actorInstances.map(actor => [actor.name, actor.instanceId]));
  assert.deepEqual(idsByName(firstResult), idsByName(secondResult));
  assert.notEqual(idsByName(firstResult)['North Guard'], idsByName(firstResult)['South Guard']);
});

test('indistinguishable duplicate actor identities block playable migration', () => {
  const input = structuredClone(fixture);
  input.scene.characters = [
    { id: 'npc:duplicate', templateId: 'npc:guard', name: 'First' },
    { id: 'npc:duplicate', templateId: 'npc:guard', name: 'Second' }
  ];
  const result = migration.migrateSessionV1ToV2(input, context);
  assert.equal(result.migrationReport.status, 'blocked');
  assert.ok(result.session.migration.conflicts.some(conflict => conflict.code === 'actor-instance-identity-ambiguous' && conflict.blocksPlayable));
});

test('compatibility mappings use separate namespaces and mapped targets remain validated', () => {
  const mapped = migration.migrateSessionV1ToV2(fixture, { ...context, knownAreaIds: ['area:new'], compatibilityMap: { areaIds: { 'area:a': 'area:new' }, locationIds: { 'location:a': 'location:new' } } });
  assert.equal(mapped.session.locationState.currentAreaId, 'area:new');
  assert.equal(mapped.session.locationState.currentLocationId, 'location:new');
  const invalidTarget = migration.migrateSessionV1ToV2(fixture, { ...context, knownAreaIds: ['area:other'], compatibilityMap: { areaIds: { 'area:a': 'area:new' } } });
  assert.ok(invalidTarget.session.migration.conflicts.some(conflict => conflict.code === 'unresolved-location-binding'));
});
