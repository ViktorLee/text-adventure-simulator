(function attach(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./contract-runtime.js') : root?.TextAdventureContracts,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/session-v2.schema.json') : root?.TextAdventureRuntimeSchemas?.sessionV2
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureSessionV2 = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function sessionV2Factory(contracts, schema) {
  'use strict';
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const text = (value, fallback = '') => String(value ?? '').trim() || fallback;
  const unique = value => [...new Set(list(value).map(item => text(item)).filter(Boolean))];
  const caps = value => ({ canMove: bool(value?.canMove), canSpeak: bool(value?.canSpeak), canRespond: bool(value?.canRespond) });
  const bool = value => typeof value === 'boolean' ? value : null;
  const ruleEntries = (value, kind) => list(value).map((entry, index) => typeof entry === 'string'
    ? { id: `${kind}:${text(entry).normalize('NFKC').replace(/\s+/g, '-').toLowerCase() || index + 1}`, name: text(entry) }
    : clone(entry));
  const statuses = value => list(value).map((entry, index) => typeof entry === 'string'
    ? { id: `status:${text(entry).normalize('NFKC').replace(/\s+/g, '-').toLowerCase() || index + 1}`, name: text(entry), source: 'migration' }
    : { ...clone(entry), source: text(entry?.source, 'migration') });

  function normalizePlayer(value = {}) {
    const optional = {};
    for (const key of ['templateId', 'gender', 'pronouns', 'archetypeId', 'archetypeName', 'background', 'goal', 'portraitUrl', 'portraitFocus']) if (text(value[key])) optional[key] = text(value[key]);
    return { id: text(value.id, 'player'), ...optional, name: text(value.name, 'Player'), hardFacts: list(value.hardFacts).map(clone), capabilities: caps(value.capabilities), traits: ruleEntries(value.traits, 'trait'), ...(value.progression === null || value.progression && typeof value.progression === 'object' ? { progression: clone(value.progression) } : {}), attributes: ruleEntries(value.attributes, 'attribute'), resources: ruleEntries(value.resources, 'resource'), statuses: statuses(value.statuses), skills: ruleEntries(value.skills, 'skill'), abilities: ruleEntries(value.abilities, 'ability'), inventory: list(value.inventory).map(clone) };
  }

  function normalizeActor(value = {}) {
    const optional = {};
    for (const key of ['role', 'summary', 'currentDesire', 'speechGuidance']) if (text(value[key])) optional[key] = text(value[key]);
    if (value.data && typeof value.data === 'object' && !Array.isArray(value.data)) optional.data = clone(value.data);
    return { instanceId: text(value.instanceId), templateId: text(value.templateId), name: text(value.name), ...optional, presence: ['offstage', 'present', 'departed', 'dead', 'destroyed'].includes(value.presence) ? value.presence : 'present', locationId: text(value.locationId), areaId: text(value.areaId), hardFacts: list(value.hardFacts).map(clone), capabilities: caps(value.capabilities), resources: ruleEntries(value.resources, 'resource'), statuses: statuses(value.statuses), relationships: value.relationships && typeof value.relationships === 'object' && !Array.isArray(value.relationships) ? clone(value.relationships) : {}, knowledge: list(value.knowledge).map(clone) };
  }

  function normalizeSessionV2(input = {}) {
    const value = clone(input);
    const world = value.worldRef || {}, settings = value.settings || {}, location = value.locationState || {}, scene = value.scene || {}, tx = value.transactions || {}, migration = value.migration || {};
    return {
      format: 'tas-session', formatVersion: 2, sessionId: text(value.sessionId), ...(text(value.source) ? { source: text(value.source) } : {}),
      createdAt: text(value.createdAt), updatedAt: text(value.updatedAt), revision: value.revision,
      worldRef: { ...(text(world.key) ? { key: text(world.key) } : {}), id: text(world.id), title: text(world.title), version: text(world.version), hash: text(world.hash), sourceLanguage: text(world.sourceLanguage), narrativeLanguage: text(world.narrativeLanguage) },
      settings: { uiLanguage: text(settings.uiLanguage), narrativeLanguage: text(settings.narrativeLanguage), experienceFocus: text(settings.experienceFocus, 'balanced'), gameIntensity: text(settings.gameIntensity, 'standard') },
      player: normalizePlayer(value.player), actorInstances: list(value.actorInstances).map(normalizeActor),
      locationState: { currentLocationId: text(location.currentLocationId), currentAreaId: text(location.currentAreaId), visitedAreaIds: unique(location.visitedAreaIds), discoveredLocationIds: unique(location.discoveredLocationIds), sessionAreaOverlays: location.sessionAreaOverlays && typeof location.sessionAreaOverlays === 'object' && !Array.isArray(location.sessionAreaOverlays) ? clone(location.sessionAreaOverlays) : {} },
      scene: { areaId: text(scene.areaId), actorInstanceIds: unique(scene.actorInstanceIds), unresolvedEventIds: unique(scene.unresolvedEventIds), ...(Array.isArray(scene.sensoryFacts) ? { sensoryFacts: clone(scene.sensoryFacts) } : {}) },
      quests: list(value.quests).map(clone), canon: { facts: list(value.canon?.facts).map(clone), events: list(value.canon?.events).map(clone), unresolvedThreads: list(value.canon?.unresolvedThreads).map(clone), memorySummaries: list(value.canon?.memorySummaries).map(clone) },
      narrative: { records: list(value.narrative?.records).map(clone) }, transactions: { lastTransactionId: tx.lastTransactionId === null ? null : text(tx.lastTransactionId) || null, appliedOpIds: unique(tx.appliedOpIds), auditRecords: list(tx.auditRecords).map(clone) },
      migration: { fromVersion: migration.fromVersion === null || Number.isInteger(migration.fromVersion) ? migration.fromVersion : null, ...(text(migration.migratedAt) ? { migratedAt: text(migration.migratedAt) } : {}), ...(text(migration.sourceHash) ? { sourceHash: text(migration.sourceHash) } : {}), warnings: list(migration.warnings).map(clone), conflicts: list(migration.conflicts).map(clone) }
    };
  }

  function validateSessionV2(value) {
    return contracts?.validateSchema && schema ? contracts.validateSchema(schema, value) : { ok: false, errors: [{ code: 'validator-unavailable', path: '$', keyword: 'schema', message: 'Session v2 validator is unavailable.', schemaPath: '#' }] };
  }
  function createSessionV2(options = {}) {
    const timestamp = text(options.timestamp || options.createdAt);
    const result = normalizeSessionV2({ ...options, createdAt: timestamp, updatedAt: text(options.updatedAt, timestamp), revision: options.revision ?? 0, transactions: options.transactions || { lastTransactionId: null, appliedOpIds: [], auditRecords: [] }, migration: options.migration || { fromVersion: null, warnings: [], conflicts: [] } });
    const validation = validateSessionV2(result);
    if (!validation.ok) throw Object.assign(new Error('Invalid Session v2 creation input.'), { validation });
    return result;
  }
  return Object.freeze({ SESSION_FORMAT: 'tas-session', SESSION_VERSION: 2, cloneSessionV2: clone, createSessionV2, normalizeSessionV2, validateSessionV2, isSessionV2: value => value?.format === 'tas-session' && value?.formatVersion === 2 });
});
