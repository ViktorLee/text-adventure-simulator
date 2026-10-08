const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const runtime = require('../src/runtime/session-v2.js');
const facade = require('../src/session-runtime.js');

function options() {
  return {
    sessionId: 'session:test', timestamp: '2026-07-21T00:00:00Z',
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Player' }, actorInstances: [],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: [], discoveredLocationIds: [], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: [], unresolvedEventIds: [] }, quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  };
}

test('new Session identities are save-compatible with UUID and fallback generation', () => {
  const uuidId = facade.createSessionId({
    cryptoApi: { randomUUID: () => '123E4567-E89B-12D3-A456-426614174000' }
  });
  assert.equal(uuidId, 'session-123e4567-e89b-12d3-a456-426614174000');

  const fallbackCrypto = {
    getRandomValues(values) {
      values[0] = 0x12345678;
      values[1] = 0x90abcdef;
      return values;
    }
  };
  const fallbackOne = facade.createSessionId({ cryptoApi: fallbackCrypto, now: () => 1785254400000 });
  const fallbackTwo = facade.createSessionId({ cryptoApi: fallbackCrypto, now: () => 1785254400000 });
  for (const id of [uuidId, fallbackOne, fallbackTwo]) {
    assert.match(id, /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/);
    assert.equal(id.includes(':'), false);
    assert.ok(id.length <= 64);
  }
  assert.notEqual(fallbackOne, fallbackTwo);
});

test('Session v2 creation is isolated, schema-valid, and has one revision authority', () => {
  const input = options();
  const before = structuredClone(input);
  const session = runtime.createSessionV2(input);
  assert.equal(runtime.validateSessionV2(session).ok, true);
  assert.equal(runtime.isSessionV2(session), true);
  assert.equal(session.revision, 0);
  assert.equal(session.turn, 0);
  assert.equal(session.settings.readingUnitsOffset, 0);
  assert.equal(session.settings.contentRating, 'mature');
  assert.deepEqual(session.locationState.discoveredAreaIds, ['area:a']);
  assert.equal(Object.hasOwn(session.transactions, 'revision'), false);
  assert.deepEqual(input, before);
  session.player.name = 'Changed';
  assert.equal(input.player.name, 'Player');
  assert.deepEqual(runtime.cloneSessionV2(session), session);

  const invalidReadingUnits = structuredClone(session);
  invalidReadingUnits.settings.readingUnitsOffset = 5;
  assert.equal(runtime.validateSessionV2(invalidReadingUnits).ok, false);
});

test('Actor controlledItems default empty, round-trip, and validate identity and quantity', () => {
  const legacy = options();
  legacy.actorInstances = [{
    instanceId: 'actor:legacy', templateId: 'npc:legacy', name: 'Legacy', presence: 'present',
    locationId: 'location:a', areaId: 'area:a', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: []
  }];
  const normalizedLegacy = runtime.createSessionV2(legacy);
  assert.deepEqual(normalizedLegacy.actorInstances[0].controlledItems, {});

  const authored = options();
  authored.actorInstances = [{
    instanceId: 'actor:keeper', templateId: 'npc:keeper', name: 'Keeper', presence: 'present',
    locationId: 'location:a', areaId: 'area:a', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [],
    controlledItems: {
      token: { itemTypeId: 'item:token', quantity: 2 },
      locket: { name: 'Locket', description: 'A silver locket.', quantity: 1 }
    }
  }];
  const session = runtime.createSessionV2(authored);
  const payload = facade.buildSavePayload(session);
  const reloaded = runtime.normalizeSessionV2(JSON.parse(JSON.stringify(payload.state)));
  assert.deepEqual(reloaded.actorInstances[0].controlledItems, session.actorInstances[0].controlledItems);

  for (const controlledItems of [
    { token: { quantity: 1 } },
    { token: { itemTypeId: 'item:token', quantity: 0 } },
    { 'bad id': { name: 'Token', quantity: 1 } },
    { token: { name: ' ', quantity: 1 } }
  ]) {
    const invalid = options();
    invalid.actorInstances = [{
      instanceId: 'actor:invalid', templateId: 'npc:invalid', name: 'Invalid', presence: 'present',
      locationId: 'location:a', areaId: 'area:a', hardFacts: [],
      capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [],
      controlledItems
    }];
    assert.throws(() => runtime.createSessionV2(invalid), /Invalid Session v2 creation input/);
  }
});

test('SceneEvent registry is backward-compatible, referentially strict, and reload-safe', () => {
  const legacy = runtime.createSessionV2(options());
  delete legacy.sceneEvents;
  assert.equal(runtime.validateSessionV2(legacy).ok, true);
  const normalizedLegacy = runtime.normalizeSessionV2(legacy);
  assert.deepEqual(normalizedLegacy.sceneEvents, []);

  const event = {
    contractVersion: 1, id: 'scene-event:opening', templateKind: 'story-start', templateRef: 'story-start:test',
    originTriggerRef: 'trigger:bootstrap:story-start:test', status: 'active', locationId: 'location:a', areaId: 'area:a',
    startedTurn: 0, activeTurnCount: 1, sourceRefs: ['story-start:test']
  };
  const populated = runtime.normalizeSessionV2({ ...legacy, sceneEvents: [event], scene: { ...legacy.scene, unresolvedEventIds: [event.id] } });
  assert.equal(runtime.validateSessionV2(populated).ok, true);
  const reloaded = runtime.normalizeSessionV2(JSON.parse(JSON.stringify(populated)));
  assert.deepEqual(reloaded.sceneEvents, [event]);
  assert.deepEqual(reloaded.scene.unresolvedEventIds, [event.id]);
  assert.equal(runtime.validateSessionV2({ ...reloaded, scene: { ...reloaded.scene, unresolvedEventIds: ['scene-event:missing'] } }).ok, false);
  assert.equal(runtime.validateSessionV2({ ...reloaded, sceneEvents: [event, event] }).ok, false);
});

test('SceneEvent lifecycle normalization derives unresolved events from active current-scene registry entries', () => {
  const legacy = runtime.createSessionV2(options());
  const activeHere = { contractVersion: 1, id: 'scene-event:here', templateKind: 'story-start', templateRef: 'story-start:here', originTriggerRef: 'trigger:here', status: 'active', locationId: 'location:a', areaId: 'area:a', startedTurn: 0, activeTurnCount: 1, sourceRefs: [] };
  const activeElsewhere = { ...activeHere, id: 'scene-event:elsewhere', templateRef: 'story-start:elsewhere', originTriggerRef: 'trigger:elsewhere', locationId: 'location:b' };
  const completedHere = { ...activeHere, id: 'scene-event:completed', templateRef: 'story-start:completed', originTriggerRef: 'trigger:completed', status: 'completed', completedTurn: 1 };
  const normalized = runtime.normalizeSessionV2({ ...legacy, sceneEvents: [activeHere, activeElsewhere, completedHere], scene: { ...legacy.scene, unresolvedEventIds: [] } });
  assert.deepEqual(normalized.scene.unresolvedEventIds, ['scene-event:here']);
  assert.equal(runtime.validateSessionV2(normalized).ok, true);
  assert.equal(runtime.validateSessionV2({ ...normalized, scene: { ...normalized.scene, unresolvedEventIds: ['scene-event:completed'] } }).ok, false);
  assert.equal(runtime.validateSessionV2({ ...normalized, sceneEvents: [{ ...activeHere, status: 'completed' }] }).ok, false);
});

test('Session v2 owns an explicit committed Turn counter and preserves mortality metadata', () => {
  const input = options();
  input.turn = 7;
  input.player.resources = [{ id: 'resource:vitality', name: 'Vitality', resourceRole: 'health', current: 0, min: 0, max: 10 }];
  input.player.statuses = [{ id: 'dying', name: 'Dying', source: 'rule', data: { healthResourceId: 'resource:vitality', enteredTurn: 7, deathEligibleTurn: 9, causedByOpId: 'op:damage' } }];
  const session = runtime.createSessionV2(input);
  const reloaded = runtime.normalizeSessionV2(JSON.parse(JSON.stringify(session)));
  assert.equal(reloaded.turn, 7);
  assert.equal(reloaded.player.resources[0].resourceRole, 'health');
  assert.deepEqual(reloaded.player.statuses[0].data, input.player.statuses[0].data);
  assert.equal(runtime.validateSessionV2(reloaded).ok, true);

  const oldSave = structuredClone(session);
  delete oldSave.turn;
  assert.equal(runtime.normalizeSessionV2(oldSave).turn, 0);
});

test('explicit negative authoritative Health normalizes once for Player and ActorInstance without inventing mortality', () => {
  const input = options();
  input.player.resources = [
    { id: 'resource:player-health', name: 'Health', resourceRole: 'health', current: -3, min: 5, max: 10 },
    { id: 'resource:unclassified', name: 'Health', current: -4, max: 10 }
  ];
  input.actorInstances = [{
    instanceId: 'actor:negative-health', templateId: 'npc:negative-health', name: 'Negative Health NPC',
    presence: 'present', locationId: 'location:a', areaId: 'area:a', resources: [
      { id: 'resource:npc-health', name: 'Vitality', resourceRole: 'health', current: -7, min: 0, max: 12 }
    ], statuses: [], relationships: {}, knowledge: []
  }];
  input.scene.actorInstanceIds = ['actor:negative-health'];

  const raw = runtime.createSessionV2(input);
  raw.player.resources[0].current = -3;
  raw.actorInstances[0].resources[0].current = -7;
  const rawValidation = runtime.validateSessionV2(raw);
  assert.equal(rawValidation.ok, false);
  assert.equal(rawValidation.errors.filter(error => error.code === 'health-current-negative').length, 2);

  const normalized = runtime.normalizeSessionV2(raw);
  assert.equal(normalized.player.resources[0].current, 0);
  assert.equal(normalized.player.resources[0].min, 5);
  assert.equal(normalized.player.resources[1].current, -4);
  assert.equal(normalized.actorInstances[0].resources[0].current, 0);
  assert.deepEqual(normalized.player.statuses, []);
  assert.deepEqual(normalized.actorInstances[0].statuses, []);
  assert.deepEqual(normalized.migration.warnings, [
    { code: 'health-current-normalized-to-zero', actorId: 'player', resourceId: 'resource:player-health', previousCurrent: -3, normalizedCurrent: 0 },
    { code: 'health-current-normalized-to-zero', actorId: 'actor:negative-health', resourceId: 'resource:npc-health', previousCurrent: -7, normalizedCurrent: 0 }
  ]);

  const reloaded = runtime.normalizeSessionV2(JSON.parse(JSON.stringify(normalized)));
  assert.deepEqual(reloaded, normalized);
  assert.equal(runtime.validateSessionV2(reloaded).ok, true);
});

test('Session content ratings normalize, validate, and survive save reload without changing format version', () => {
  for (const rating of ['everyone', 'teen', 'mature', 'unrated']) {
    const input = options();
    input.settings.contentRating = rating;
    const session = runtime.createSessionV2(input);
    assert.equal(session.formatVersion, 2);
    assert.equal(session.settings.contentRating, rating);
    assert.equal(runtime.normalizeSessionV2(JSON.parse(JSON.stringify(session))).settings.contentRating, rating);
  }
  const normalized = runtime.normalizeSessionV2({ ...options(), settings: { ...options().settings, contentRating: 'unknown' } });
  assert.equal(normalized.settings.contentRating, 'unknown');
  assert.equal(runtime.validateSessionV2(normalized).ok, false);
  assert.throws(() => runtime.createSessionV2({ ...options(), settings: { ...options().settings, contentRating: 'unknown' } }), /Invalid Session v2 creation input/);
});

test('Player portrait sources normalize to safe remote URLs or managed asset references', () => {
  const input = options();
  input.player.portraitUrl = 'javascript:alert(1)';
  input.player.portraitAsset = { key: '../outside', mimeType: 'image/png' };
  const invalid = runtime.normalizeSessionV2(input);
  assert.equal(Object.hasOwn(invalid.player, 'portraitUrl'), false);
  assert.equal(Object.hasOwn(invalid.player, 'portraitAsset'), false);

  input.player.portraitUrl = 'https://images.example.test/player.png';
  input.player.portraitAsset = { key: 'player-portrait', mimeType: 'image/webp' };
  const session = runtime.createSessionV2(input);
  assert.equal(session.player.portraitUrl, 'https://images.example.test/player.png');
  assert.deepEqual(session.player.portraitAsset, { key: 'player-portrait', mimeType: 'image/webp' });
  assert.equal(runtime.validateSessionV2(session).ok, true);
  assert.deepEqual(runtime.normalizeSessionV2(JSON.parse(JSON.stringify(session))).player.portraitAsset, session.player.portraitAsset);
});

test('authoritative Player rules preserve sparse fields, explicit zeroes, variants, and equipment projection across reload', () => {
  const input = options();
  input.player = {
    id: 'player', name: 'Sparse Player', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
    progression: null,
    attributes: [{ id: 'attribute:stillness', name: 'Stillness', value: 0, base: 0, modifier: 0 }],
    resources: [{ id: 'resource:focus', name: 'Focus', current: 0, max: 10, modifier: 0 }],
    statuses: [],
    skills: [{ id: 'skill:novice', name: 'Novice', level: 0, modifier: 0 }, { id: 'skill:unrated', name: 'Unrated' }],
    traits: [],
    abilities: [{ id: 'ability:plain', name: 'Plain ability' }],
    inventory: [{
      stackId: 'stack:blade', itemTemplateId: 'item:blade', name: 'Blade', quantity: 1,
      data: { legacyVariants: [{ slot: 'left', effects: ['a'] }, { slot: 'right', effects: ['b'] }] }
    }],
    equipment: [{ stackId: 'stack:blade', slotId: null, equippedAt: '2026-07-21T00:00:00Z' }]
  };
  const session = runtime.createSessionV2(input);
  const reloaded = runtime.normalizeSessionV2(JSON.parse(JSON.stringify(session)));
  assert.equal(reloaded.player.progression, null);
  assert.equal(reloaded.player.attributes[0].value, 0);
  assert.equal(reloaded.player.resources[0].current, 0);
  assert.equal(reloaded.player.skills[0].level, 0);
  assert.equal(reloaded.player.skills[0].modifier, 0);
  assert.equal(Object.hasOwn(reloaded.player.skills[1], 'level'), false);
  assert.equal(Object.hasOwn(reloaded.player.abilities[0], 'cooldown'), false);
  assert.deepEqual(reloaded.player.inventory, session.player.inventory);
  assert.deepEqual(reloaded.player.equipment, [{ stackId: 'stack:blade', slotId: null, equippedAt: '2026-07-21T00:00:00Z' }]);
  assert.equal(runtime.validateSessionV2(reloaded).ok, true);
});

test('legacy Session v2 location state discovers current, visited, and visible adjacent Areas', () => {
  const input = options();
  input.locationState.visitedAreaIds = ['area:old'];
  input.locationState.sessionAreaOverlays = {
    'area:a': {
      name: 'Area A',
      exits: [{ id: 'area:b', name: 'Area B' }]
    }
  };
  const session = runtime.createSessionV2(input);
  assert.deepEqual(session.locationState.discoveredAreaIds, ['area:old', 'area:a', 'area:b']);
  const reloaded = runtime.normalizeSessionV2(structuredClone(session));
  assert.deepEqual(reloaded.locationState.discoveredAreaIds, session.locationState.discoveredAreaIds);
});

test('Session v2 normalization is idempotent and preserves blocking corruption for validation', () => {
  const session = runtime.createSessionV2(options());
  assert.deepEqual(runtime.normalizeSessionV2(runtime.normalizeSessionV2(session)), runtime.normalizeSessionV2(session));
  const corrupt = structuredClone(session);
  corrupt.revision = 'broken';
  const normalized = runtime.normalizeSessionV2(corrupt);
  assert.equal(normalized.revision, 'broken');
  assert.equal(runtime.validateSessionV2(normalized).ok, false);
});

test('Session v2 validation rejects Scene Location/Area authority drift', () => {
  const session = runtime.createSessionV2(options());
  const remote = {
    instanceId: 'actor:remote', templateId: 'npc:remote', name: 'Remote', presence: 'present',
    locationId: 'location:remote', areaId: 'area:a', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: []
  };
  const remoteScene = structuredClone(session);
  remoteScene.actorInstances.push(remote);
  remoteScene.scene.actorInstanceIds = [remote.instanceId];
  remoteScene.scene.actorInteractionModes = { [remote.instanceId]: 'present' };
  const actorErrors = runtime.validateSessionV2(remoteScene);
  assert.equal(actorErrors.ok, false);
  assert.ok(actorErrors.errors.some(error => error.code === 'scene-actor-location-mismatch'));

  const areaErrors = runtime.validateSessionV2({
    ...session,
    scene: { ...session.scene, areaId: 'area:other' }
  });
  assert.equal(areaErrors.ok, false);
  assert.ok(areaErrors.errors.some(error => error.code === 'scene-area-mismatch'));
});

test('NarrativeRecord checkResults are reload-safe and schema-validated', () => {
  const session = runtime.createSessionV2(options());
  session.narrative.records.push({
    id: 'record:check',
    turn: 1,
    kind: 'turn',
    action: 'Climb',
    text: 'The attempt resolves.',
    blocks: [],
    checkResults: [{
      id: 'check:athletics',
      label: 'Athletics',
      roll: 8,
      modifier: 2,
      total: 10,
      dc: 14,
      outcome: 'failure'
    }],
    createdAt: '2026-07-21T00:01:00Z'
  });
  const reloaded = runtime.normalizeSessionV2(JSON.parse(JSON.stringify(session)));
  assert.deepEqual(reloaded.narrative.records[0].checkResults, session.narrative.records[0].checkResults);
  assert.equal(runtime.validateSessionV2(reloaded).ok, true);

  reloaded.narrative.records[0].checkResults[0].outcome = 'impossible';
  assert.equal(runtime.validateSessionV2(reloaded).ok, false);
  delete reloaded.narrative.records[0].checkResults;
  assert.equal(runtime.validateSessionV2(reloaded).ok, true);
});

test('NarrativeRecord generation diagnostics are optional, strict, and reload-safe', () => {
  const session = runtime.createSessionV2(options());
  const diagnostics = {
    narrativeGenerationOk: false,
    requestedBackend: 'gemini',
    finalBackend: 'gemini',
    requestedModel: 'gpt-5.6-terra',
    requestedReasoningEffort: 'low',
    finalModel: 'gpt-5.6-sol',
    finalReasoningEffort: 'low',
    responseId: null,
    repairTriggered: true,
    fallbackUsed: true,
    fallbackReason: 'narrative-structure-invalid',
    attempts: [{
      kind: 'initial',
      requestedBackend: 'gemini',
      backend: 'gemini',
      model: 'gpt-5.6-terra',
      reasoningEffort: 'low',
      responseId: null,
      finishReason: 'STOP',
      latencyMs: 25,
      usage: { promptTokens: null, completionTokens: null, totalTokens: 12 },
      promptComposition: {
        totalSerializedCharacters: 1234,
        components: { sceneAuthority: 321 }
      },
      result: {
        requestCompleted: true,
        parsed: true,
        structurallyValid: false,
        hardValidationPassed: false
      },
      validationErrorCode: 'narrative-structure-invalid'
    }],
    warningCodes: [],
    authorityBlockedCodes: ['scene-change-blocked'],
    errorCodes: ['narrative-structure-invalid', 'repair-failed', 'fallback-used'],
    totalLatencyMs: 25,
    totalUsage: { promptTokens: null, completionTokens: null, totalTokens: 12 }
  };
  session.narrative.records.push({
    id: 'record:diagnostics',
    turn: 0,
    kind: 'opening',
    action: '',
    text: 'The safe opening remains complete.',
    blocks: [],
    generationDiagnostics: diagnostics,
    createdAt: '2026-07-21T00:01:00Z'
  });
  const reloaded = runtime.normalizeSessionV2(JSON.parse(JSON.stringify(session)));
  assert.deepEqual(reloaded.narrative.records[0].generationDiagnostics, diagnostics);
  assert.equal(runtime.validateSessionV2(reloaded).ok, true);

  delete reloaded.narrative.records[0].generationDiagnostics.attempts[0].finishReason;
  assert.equal(runtime.validateSessionV2(reloaded).ok, true);
  reloaded.narrative.records[0].generationDiagnostics.attempts[0].finishReason = 'STOP';

  reloaded.narrative.records[0].generationDiagnostics.requestedBackend = 'agent-platform';
  reloaded.narrative.records[0].generationDiagnostics.finalBackend = 'agent-platform';
  reloaded.narrative.records[0].generationDiagnostics.attempts[0].requestedBackend = 'agent-platform';
  reloaded.narrative.records[0].generationDiagnostics.attempts[0].backend = 'agent-platform';
  assert.equal(runtime.validateSessionV2(reloaded).ok, true);

  const components = reloaded.narrative.records[0].generationDiagnostics.attempts[0].promptComposition.components;
  components.unknownComponent = 1;
  const unknownComponent = runtime.validateSessionV2(reloaded);
  assert.equal(unknownComponent.ok, false);
  assert.ok(unknownComponent.errors.some(error => (
    error.code === 'unknown-property'
    && error.path.endsWith('/promptComposition/components/unknownComponent')
  )));
  delete components.unknownComponent;

  reloaded.narrative.records[0].generationDiagnostics.attempts[0].rawResponse = 'private';
  const unknownAttemptField = runtime.validateSessionV2(reloaded);
  assert.equal(unknownAttemptField.ok, false);
  assert.ok(unknownAttemptField.errors.some(error => (
    error.code === 'unknown-property'
    && error.path.endsWith('/generationDiagnostics/attempts/0/rawResponse')
  )));
  delete reloaded.narrative.records[0].generationDiagnostics;
  assert.equal(runtime.validateSessionV2(reloaded).ok, true);
});

test('session facade delegates explicit v2 APIs without changing v1 creation', () => {
  const v1 = facade.createSession();
  assert.equal(v1.formatVersion, 1);
  const v2 = facade.createSessionV2(options());
  assert.equal(v2.formatVersion, 2);
  assert.equal(facade.validateSessionV2(v2).ok, true);
  const migrated = facade.migrateSessionV1ToV2(require('./fixtures/refactor/session-v1-minimal.json'), { timestamp: '2026-07-21T00:00:00Z', sourceHash: 'hash' });
  assert.equal(migrated.session.formatVersion, 2);
});

test('normalization preserves blocking evidence and validation rejects ambiguous IDs', () => {
  const session = runtime.createSessionV2(options());
  session.unknownTop = { evidence: true };
  session.actorInstances = [{ instanceId: 'actor:x', templateId: 'npc:x', name: 'X', presence: 'invalid', locationId: 'location:a', areaId: 'area:a', hardFacts: [], capabilities: { canMove: 'yes', canSpeak: 1, canRespond: {} }, resources: [], statuses: [], relationships: {}, knowledge: [] }];
  session.player.traits = ['A B', 'A-B'];
  const normalized = runtime.normalizeSessionV2(session);
  assert.deepEqual(normalized.unknownTop, session.unknownTop);
  assert.equal(normalized.actorInstances[0].presence, 'invalid');
  assert.deepEqual(normalized.actorInstances[0].capabilities, session.actorInstances[0].capabilities);
  assert.notEqual(normalized.player.traits[0].id, normalized.player.traits[1].id);
  const validation = runtime.validateSessionV2(normalized);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some(error => error.code === 'unknown-property' && error.path === '$/unknownTop'));
  assert.ok(validation.errors.some(error => error.path === '$/actorInstances/0/presence'));
  const duplicate = runtime.createSessionV2(options());
  duplicate.player.traits = [{ id: 'trait:x', name: 'X' }, { id: 'trait:x', name: 'Y' }];
  assert.ok(runtime.validateSessionV2(duplicate).errors.some(error => error.code === 'duplicate-id'));

  const invalidKinds = runtime.normalizeSessionV2({
    ...session,
    format: 'legacy-session',
    formatVersion: 1,
    settings: { ...session.settings, experienceFocus: '', gameIntensity: '' },
    actorInstances: 'not-an-array',
    player: { ...session.player, capabilities: 'not-an-object', inventory: 'not-an-array' }
  });
  assert.equal(invalidKinds.format, 'legacy-session');
  assert.equal(invalidKinds.formatVersion, 1);
  assert.equal(invalidKinds.settings.experienceFocus, '');
  assert.equal(invalidKinds.settings.gameIntensity, '');
  assert.equal(invalidKinds.actorInstances, 'not-an-array');
  assert.equal(invalidKinds.player.capabilities, 'not-an-object');
  assert.equal(invalidKinds.player.inventory, 'not-an-array');
  assert.equal(runtime.validateSessionV2(invalidKinds).ok, false);
});

test('browser runtime loads the published Session schema before façade validation', async () => {
  const browser = {};
  vm.createContext(browser);
  for (const file of ['runtime/contract-runtime.js', 'runtime/session-v2.js', 'runtime/migration-runtime.js', 'session-runtime.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), browser, { filename: file });
  }
  assert.equal(browser.TextAdventureSessionV2.validateSessionV2({}).errors[0].code, 'validator-unavailable');
  const schema = require('../schemas/runtime-v2/session-v2.schema.json');
  await browser.TextAdventureSession.loadSessionV2Schema('/schemas/runtime-v2/session-v2.schema.json', async () => ({ ok: true, json: async () => schema }));
  const created = browser.TextAdventureSession.createSessionV2(options());
  assert.equal(browser.TextAdventureSession.validateSessionV2(created).ok, true);
});

 test('legacy narrative language is frozen per record and block across preference changes and reload', () => {
   const input = options();
   input.settings.narrativeLanguage = 'en';
   input.settings.subtitleLanguage = 'zh-CN';
   input.narrative.records = [{ id: 'record:old', turn: 0, kind: 'opening', text: 'The door opens.', createdAt: input.timestamp,
     blocks: [{ id: 'block:old', type: 'narration', text: 'The door opens.', subtitleText: '门开了。' }] }];
   const session = runtime.createSessionV2(input);
   assert.equal(session.narrative.records[0].sourceLanguage, 'en');
   session.settings.narrativeLanguage = 'zh-CN';
   session.settings.subtitleLanguage = 'en';
   const loaded = runtime.normalizeSessionV2(JSON.parse(JSON.stringify(session)));
   assert.equal(loaded.narrative.records[0].blocks[0].sourceLanguage, 'en');
   assert.equal(loaded.narrative.records[0].blocks[0].translationLanguage, 'zh-CN');
   assert.equal(loaded.narrative.records[0].blocks[0].text, 'The door opens.');
   const generated = runtime.stampNarrativeRecord({ blocks: [{ type: 'narration', text: '门开了。', sourceLanguage: 'en' }] }, 'zh-CN', '', true);
   assert.equal(generated.blocks[0].sourceLanguage, 'zh-CN');
   const unchanged = runtime.stampNarrativeRecord(generated, 'en', 'zh-CN');
   assert.equal(unchanged.translationLanguage, '');
   assert.equal(unchanged.blocks[0].translationLanguage, '');
 });
