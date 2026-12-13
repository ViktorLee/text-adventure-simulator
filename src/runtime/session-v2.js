(function attach(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./contract-runtime.js') : root?.TextAdventureContracts,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/session-v2.schema.json') : root?.TextAdventureRuntimeSchemas?.sessionV2,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/scene-event.schema.json') : root?.TextAdventureRuntimeSchemas?.sceneEvent
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureSessionV2 = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function sessionV2Factory(contracts, schema, sceneEventSchema) {
  'use strict';
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const text = (value, fallback = '') => String(value ?? '').trim() || fallback;
  const remoteUrl = value => {
    const candidate = String(value ?? '').trim();
    return /^https?:\/\//i.test(candidate) ? candidate : '';
  };
  const portraitAsset = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const key = text(value.key);
    const mimeType = text(value.mimeType).toLocaleLowerCase('en');
    if (key !== 'player-portrait' || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(mimeType)) return null;
    return { key, mimeType };
  };
  const mapped = (value, mapper = clone) => value === undefined ? [] : Array.isArray(value) ? value.map(mapper) : clone(value);
  const unique = value => value === undefined ? [] : Array.isArray(value) ? [...new Set(value.map(item => text(item)).filter(Boolean))] : clone(value);
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  const reconcileCurrentSceneEventProjection = (events, locationId, areaId) => list(events)
    .filter(event => event?.status === 'active' && event.locationId === locationId && event.areaId === areaId)
    .map(event => event.id);
  const bool = value => typeof value === 'boolean' ? value : value;
  const isExplicitNegativeHealth = resource => resource?.resourceRole === 'health'
    && typeof resource.current === 'number'
    && Number.isFinite(resource.current)
    && resource.current < 0;
  const caps = value => value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value)) ? clone(value) : ({
    canMove: Object.hasOwn(value || {}, 'canMove') ? bool(value.canMove) : null,
    canSpeak: Object.hasOwn(value || {}, 'canSpeak') ? bool(value.canSpeak) : null,
    canRespond: Object.hasOwn(value || {}, 'canRespond') ? bool(value.canRespond) : null,
    ...(typeof value?.recruitable === 'boolean' ? { recruitable: value.recruitable } : {}),
    ...extras(value, ['canMove', 'canSpeak', 'canRespond', 'recruitable'])
  });
  const encodedId = value => [...text(value)].map(character => character.codePointAt(0).toString(16).padStart(6, '0')).join('-');
  const controlledItemAuthorityId = (actorId, controlledItemId) => `controlled-item:${encodedId(actorId)}:${encodedId(controlledItemId)}`;
  const controlledItemTemplateId = (actorId, controlledItemId, entry = {}) => text(entry?.itemTypeId)
    || controlledItemAuthorityId(actorId, controlledItemId);
  const extras = (value, known) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).filter(([key]) => !known.includes(key)).map(([key, entry]) => [key, clone(entry)]))
    : {};
  const ruleEntries = (value, kind) => mapped(value, (entry, index) => typeof entry === 'string'
    ? { id: `${kind}:${encodedId(entry) || index + 1}`, name: text(entry) }
    : clone(entry));
  const statuses = value => mapped(value, (entry, index) => typeof entry === 'string'
    ? { id: `status:${encodedId(entry) || index + 1}`, name: text(entry), source: 'migration' }
    : { ...clone(entry), source: text(entry?.source, 'migration') });
  function normalizeHealthResources(resources, actorId, warnings) {
    list(resources).forEach(resource => {
      if (!isExplicitNegativeHealth(resource)) return;
      const diagnostic = {
        code: 'health-current-normalized-to-zero',
        actorId: text(actorId),
        resourceId: text(resource.id),
        previousCurrent: resource.current,
        normalizedCurrent: 0
      };
      resource.current = 0;
      if (!list(warnings).some(warning => warning?.code === diagnostic.code
        && warning.actorId === diagnostic.actorId
        && warning.resourceId === diagnostic.resourceId
        && warning.previousCurrent === diagnostic.previousCurrent
        && warning.normalizedCurrent === diagnostic.normalizedCurrent)) warnings.push(diagnostic);
    });
  }

  function normalizePlayer(value = {}) {
    const optional = {};
    for (const key of ['templateId', 'replacesNpcId', 'gender', 'pronouns', 'archetypeId', 'archetypeName', 'archetype', 'background', 'goal', 'portraitFocus']) if (text(value[key])) optional[key] = text(value[key]);
    const remotePortrait = remoteUrl(value.portraitUrl);
    if (remotePortrait) optional.portraitUrl = remotePortrait;
    const managedPortrait = portraitAsset(value.portraitAsset);
    if (managedPortrait) optional.portraitAsset = managedPortrait;
    const equipment = mapped(value.equipment).filter(entry => entry && typeof entry === 'object').map(entry => ({ stackId: text(entry.stackId), slotId: entry.slotId == null ? null : text(entry.slotId), equippedAt: text(entry.equippedAt), ...extras(entry, ['stackId', 'slotId', 'equippedAt']) }));
    return { id: text(value.id, 'player'), ...optional, name: text(value.name, 'Player'), hardFacts: mapped(value.hardFacts), capabilities: caps(value.capabilities), traits: ruleEntries(value.traits, 'trait'), ...(value.progression === null || value.progression && typeof value.progression === 'object' ? { progression: clone(value.progression) } : {}), attributes: ruleEntries(value.attributes, 'attribute'), resources: ruleEntries(value.resources, 'resource'), statuses: statuses(value.statuses), skills: ruleEntries(value.skills, 'skill'), abilities: ruleEntries(value.abilities, 'ability'), inventory: mapped(value.inventory), equipment, ...extras(value, ['id', 'templateId', 'replacesNpcId', 'name', 'gender', 'pronouns', 'archetypeId', 'archetypeName', 'archetype', 'background', 'goal', 'hardFacts', 'capabilities', 'traits', 'progression', 'attributes', 'resources', 'statuses', 'skills', 'abilities', 'inventory', 'equipment', 'portraitUrl', 'portraitFocus', 'portraitAsset']) };
  }

  function normalizeActor(value = {}) {
    const optional = {};
    for (const key of ['role', 'summary', 'currentDesire', 'speechGuidance']) if (text(value[key])) optional[key] = text(value[key]);
    if (value.data && typeof value.data === 'object' && !Array.isArray(value.data)) optional.data = clone(value.data);
    const mechanics = {
      ...(value.attributes === undefined ? {} : { attributes: ruleEntries(value.attributes, 'attribute') }),
      ...(value.skills === undefined ? {} : { skills: ruleEntries(value.skills, 'skill') }),
      ...(value.abilities === undefined ? {} : { abilities: ruleEntries(value.abilities, 'ability') })
    };
    return { instanceId: text(value.instanceId), templateId: text(value.templateId), name: text(value.name), ...optional, presence: value.presence === undefined ? 'present' : value.presence, locationId: text(value.locationId), areaId: text(value.areaId), hardFacts: mapped(value.hardFacts), capabilities: caps(value.capabilities), resources: ruleEntries(value.resources, 'resource'), ...mechanics, statuses: statuses(value.statuses), relationships: value.relationships && typeof value.relationships === 'object' && !Array.isArray(value.relationships) ? clone(value.relationships) : {}, knowledge: mapped(value.knowledge), controlledItems: value.controlledItems === undefined ? {} : clone(value.controlledItems), ...extras(value, ['instanceId', 'templateId', 'name', 'role', 'summary', 'currentDesire', 'speechGuidance', 'presence', 'locationId', 'areaId', 'hardFacts', 'capabilities', 'resources', 'attributes', 'skills', 'abilities', 'statuses', 'relationships', 'knowledge', 'controlledItems', 'data']) };
  }

  // Language belongs to the original content, independently of the current reading preference.
  function stampNarrativeRecord(record, sourceLanguage, translationLanguage = '', force = false) {
    const source = force ? sourceLanguage : text(record.sourceLanguage, sourceLanguage);
    const target = force || record.translationLanguage == null ? translationLanguage : text(record.translationLanguage);
    return { ...clone(record), sourceLanguage: source, translationLanguage: target,
      ...(Array.isArray(record.blocks) ? { blocks: record.blocks.map(block => ({ ...clone(block),
        sourceLanguage: force ? source : text(block.sourceLanguage, source),
        translationLanguage: force || block.translationLanguage == null ? target : text(block.translationLanguage)
      })) } : {}) };
  }

  function normalizeSessionV2(input = {}) {
    const value = clone(input);
    const world = value.worldRef || {}, settings = value.settings || {}, location = value.locationState || {}, scene = value.scene || {}, tx = value.transactions || {}, migration = value.migration || {};
    const actorInstances = mapped(value.actorInstances, normalizeActor);
    const player = normalizePlayer(value.player);
    const warnings = Array.isArray(migration.warnings) ? migration.warnings.map(clone) : [];
    normalizeHealthResources(player.resources, player.id, warnings);
    if (Array.isArray(actorInstances)) actorInstances.forEach(actor => normalizeHealthResources(actor.resources, actor.instanceId, warnings));
    const actorsById = new Map(list(actorInstances).map(actor => [actor.instanceId, actor]));
    const sceneAreaId = text(scene.areaId);
    const explicitModes = scene.actorInteractionModes && typeof scene.actorInteractionModes === 'object' && !Array.isArray(scene.actorInteractionModes)
      ? scene.actorInteractionModes
      : null;
    const overlaySource = location.sessionAreaOverlays && typeof location.sessionAreaOverlays === 'object' && !Array.isArray(location.sessionAreaOverlays)
      ? location.sessionAreaOverlays
      : {};
    const currentAreaId = text(location.currentAreaId);
    const visibleExitIds = list(overlaySource[currentAreaId]?.exits)
      .map(exit => text(typeof exit === 'string' ? exit : exit?.id || exit?.areaId))
      .filter(Boolean);
    const discoveredAreaIds = location.discoveredAreaIds !== undefined && !Array.isArray(location.discoveredAreaIds)
      ? clone(location.discoveredAreaIds)
      : unique([
          ...list(location.discoveredAreaIds),
          ...list(location.visitedAreaIds),
          currentAreaId,
          ...visibleExitIds
        ]);
    const actorInstanceIds = [];
    const actorInteractionModes = {};
    unique(scene.actorInstanceIds).forEach(actorId => {
      const actor = actorsById.get(actorId);
      const mode = explicitModes ? text(explicitModes[actorId]) : 'present';
      const valid = mode === 'present'
        ? actor?.presence === 'present' && actor.locationId === text(location.currentLocationId) && actor.areaId === sceneAreaId
        : mode === 'reachable' && actor && actor.presence !== 'destroyed';
      if (!valid) return;
      actorInstanceIds.push(actorId);
      actorInteractionModes[actorId] = mode;
    });
    const triggerState = value.triggerState && typeof value.triggerState === 'object' && !Array.isArray(value.triggerState)
      ? value.triggerState
      : {};
    const pendingStoryInstructions = list(triggerState.pendingStoryInstructions)
      .filter(entry => text(entry?.id) && text(entry?.triggerId) && text(entry?.instruction))
      .slice(-24)
      .map(entry => ({ id: text(entry.id), triggerId: text(entry.triggerId), instruction: text(entry.instruction), createdTurn: Number.isInteger(entry.createdTurn) && entry.createdTurn >= 0 ? entry.createdTurn : 0, sourceRefs: unique(entry.sourceRefs) }));
    const storage = Object.fromEntries(Object.entries(triggerState.storage && typeof triggerState.storage === 'object' && !Array.isArray(triggerState.storage) ? triggerState.storage : {})
      .filter(([, entry]) => (Array.isArray(entry) ? entry : [entry]).every(v => typeof v === 'boolean' || typeof v === 'string' || Number.isFinite(v)))
      .map(([key, entry]) => [key,clone(entry)]));
    return {
      format: value.format === undefined ? 'tas-session' : value.format, formatVersion: value.formatVersion === undefined ? 2 : value.formatVersion, sessionId: text(value.sessionId), ...(text(value.source) ? { source: text(value.source) } : {}),
      createdAt: text(value.createdAt), updatedAt: text(value.updatedAt), revision: value.revision,
      turn: Number.isInteger(value.turn) && value.turn >= 0 ? value.turn : 0,
      worldRef: { ...(text(world.key) ? { key: text(world.key) } : {}), id: text(world.id), title: text(world.title), version: text(world.version), hash: text(world.hash), sourceLanguage: text(world.sourceLanguage), narrativeLanguage: text(world.narrativeLanguage), ...extras(world, ['key', 'id', 'title', 'version', 'hash', 'sourceLanguage', 'narrativeLanguage']) },
      settings: { uiLanguage: text(settings.uiLanguage), narrativeLanguage: text(settings.narrativeLanguage), ...(Object.hasOwn(settings, 'subtitleLanguage') ? { subtitleLanguage: text(settings.subtitleLanguage) } : {}), experienceFocus: settings.experienceFocus === undefined ? 'balanced' : settings.experienceFocus, gameIntensity: settings.gameIntensity === undefined ? 'standard' : settings.gameIntensity, contentRating: settings.contentRating === undefined ? 'mature' : settings.contentRating, readingUnitsOffset: settings.readingUnitsOffset === undefined ? 0 : settings.readingUnitsOffset, livingWorld: settings.livingWorld === true, ...extras(settings, ['uiLanguage', 'narrativeLanguage', 'subtitleLanguage', 'experienceFocus', 'gameIntensity', 'contentRating', 'readingUnitsOffset', 'livingWorld']) },
      player, actorInstances, party: { memberActorIds: unique(value.party?.memberActorIds) }, sceneEvents: mapped(value.sceneEvents),
      triggerState: { firedTriggerIds: unique(triggerState.firedTriggerIds), storage, pendingStoryInstructions },
      locationState: { currentLocationId: text(location.currentLocationId), currentAreaId, visitedAreaIds: unique(location.visitedAreaIds), discoveredAreaIds, discoveredLocationIds: unique(location.discoveredLocationIds), sessionAreaOverlays: clone(overlaySource), ...extras(location, ['currentLocationId', 'currentAreaId', 'visitedAreaIds', 'discoveredAreaIds', 'discoveredLocationIds', 'sessionAreaOverlays']) },
      scene: { areaId: sceneAreaId, actorInstanceIds, actorInteractionModes, unresolvedEventIds: reconcileCurrentSceneEventProjection(value.sceneEvents, text(location.currentLocationId), currentAreaId), ...(Array.isArray(scene.sensoryFacts) ? { sensoryFacts: clone(scene.sensoryFacts) } : {}), ...extras(scene, ['areaId', 'actorInstanceIds', 'actorInteractionModes', 'unresolvedEventIds', 'sensoryFacts']) },
      quests: mapped(value.quests), canon: { facts: mapped(value.canon?.facts), events: mapped(value.canon?.events), unresolvedThreads: mapped(value.canon?.unresolvedThreads), memorySummaries: mapped(value.canon?.memorySummaries), ...extras(value.canon, ['facts', 'events', 'unresolvedThreads', 'memorySummaries']) },
      narrative: { records: mapped(value.narrative?.records, record => stampNarrativeRecord(record, text(settings.narrativeLanguage || world.narrativeLanguage, 'zh-CN'), text(settings.subtitleLanguage))), ...extras(value.narrative, ['records']) }, transactions: { lastTransactionId: tx.lastTransactionId === null ? null : text(tx.lastTransactionId) || null, appliedOpIds: unique(tx.appliedOpIds), auditRecords: mapped(tx.auditRecords), ...extras(tx, ['lastTransactionId', 'appliedOpIds', 'auditRecords']) },
      migration: { fromVersion: migration.fromVersion === undefined ? null : migration.fromVersion, ...(text(migration.migratedAt) ? { migratedAt: text(migration.migratedAt) } : {}), ...(text(migration.sourceHash) ? { sourceHash: text(migration.sourceHash) } : {}), warnings, conflicts: mapped(migration.conflicts), ...extras(migration, ['fromVersion', 'migratedAt', 'sourceHash', 'warnings', 'conflicts']) },
      ...extras(value, ['format', 'formatVersion', 'sessionId', 'source', 'createdAt', 'updatedAt', 'revision', 'turn', 'worldRef', 'settings', 'player', 'actorInstances', 'party', 'sceneEvents', 'triggerState', 'locationState', 'scene', 'quests', 'canon', 'narrative', 'transactions', 'migration'])
    };
  }

  function validateSessionV2(value) {
    if (!contracts?.validateSchema || !schema) return { ok: false, errors: [{ code: 'validator-unavailable', path: '$', keyword: 'schema', message: 'Session v2 validator is unavailable.', schemaPath: '#' }] };
    const structural = contracts.validateSchema(schema, value, { schemas: { 'session-v2.schema.json': schema, 'scene-event.schema.json': sceneEventSchema } });
    const errors = [...structural.errors];
    const requireUnique = (entries, key, path) => {
      const seen = new Set();
      list(entries).forEach((entry, index) => {
        const id = entry?.[key];
        if (typeof id === 'string' && seen.has(id)) errors.push({ code: 'duplicate-id', path: `${path}/${index}/${key}`, keyword: 'semantic', message: `Duplicate ${key}: ${id}.`, schemaPath: '#' });
        seen.add(id);
      });
    };
    requireUnique(value?.actorInstances, 'instanceId', '$/actorInstances');
    const actorIds = new Set(list(value?.actorInstances).map(actor => actor?.instanceId));
    list(value?.party?.memberActorIds).forEach((id, index) => {
      if (id === value?.player?.id || id === 'player') errors.push({ code: 'party-player-duplicate', path: `$/party/memberActorIds/${index}`, keyword: 'semantic', message: 'Player is the implicit Party leader and cannot be a Party member entry.', schemaPath: '#' });
      else if (!actorIds.has(id)) errors.push({ code: 'party-actor-unknown', path: `$/party/memberActorIds/${index}`, keyword: 'semantic', message: `Party references unknown Actor ${id}.`, schemaPath: '#' });
    });
    requireUnique(value?.sceneEvents, 'id', '$/sceneEvents');
    list(value?.sceneEvents).forEach((event, index) => {
      if (event?.status === 'completed' && (!Number.isInteger(event.completedTurn) || event.completedTurn < event.startedTurn)) errors.push({ code: 'scene-event-completed-turn-invalid', path: `$/sceneEvents/${index}/completedTurn`, keyword: 'semantic', message: 'A completed SceneEvent requires a completedTurn at or after startedTurn.', schemaPath: '#' });
    });
    requireUnique(value?.player?.inventory, 'stackId', '$/player/inventory');
    for (const key of ['traits', 'attributes', 'resources', 'statuses', 'skills', 'abilities']) requireUnique(value?.player?.[key], 'id', `$/player/${key}`);
    list(value?.actorInstances).forEach((actor, index) => {
      for (const key of ['attributes', 'skills', 'abilities']) requireUnique(actor?.[key], 'id', `$/actorInstances/${index}/${key}`);
    });
    const checkNegativeHealth = (resources, actorId, path) => list(resources).forEach((resource, index) => {
      if (!isExplicitNegativeHealth(resource)) return;
      errors.push({ code: 'health-current-negative', path: `${path}/${index}/current`, keyword: 'semantic', message: `Explicit Health for ${text(actorId, 'actor')} must have a non-negative current value.`, schemaPath: '#' });
    });
    checkNegativeHealth(value?.player?.resources, value?.player?.id, '$/player/resources');
    list(value?.actorInstances).forEach((actor, index) => {
      checkNegativeHealth(actor?.resources, actor?.instanceId, `$/actorInstances/${index}/resources`);
      if (actor?.presence === 'present' && typeof actor.locationId === 'string' && !actor.locationId.trim()) {
        errors.push({ code: 'actor-location-missing', path: `$/actorInstances/${index}/locationId`, keyword: 'semantic', message: `Present Actor ${actor.instanceId || '(unknown)'} must have a formal Location.`, schemaPath: '#' });
      }
      const controlledItems = actor?.controlledItems;
      if (controlledItems && typeof controlledItems === 'object' && !Array.isArray(controlledItems)) {
        Object.entries(controlledItems).forEach(([controlledItemId, entry]) => {
          const localId = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(controlledItemId);
          const objectId = /^object:(?:[A-Za-z0-9._!~*'()-]|%[0-9A-F]{2})+$/.test(controlledItemId);
          if (!localId && !objectId) {
            errors.push({ code: 'controlled-item-id-invalid', path: `$/actorInstances/${index}/controlledItems/${controlledItemId}`, keyword: 'semantic', message: `Controlled item id ${controlledItemId} must be a stable local id.`, schemaPath: '#' });
          }
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
          if (!text(entry.itemTypeId) && !text(entry.name)) {
            errors.push({ code: 'controlled-item-identity-missing', path: `$/actorInstances/${index}/controlledItems/${controlledItemId}`, keyword: 'semantic', message: 'A controlled item requires itemTypeId or a non-empty name.', schemaPath: '#' });
          }
          if (entry.itemTypeId !== undefined && !text(entry.itemTypeId)) {
            errors.push({ code: 'controlled-item-type-invalid', path: `$/actorInstances/${index}/controlledItems/${controlledItemId}/itemTypeId`, keyword: 'semantic', message: 'Controlled item itemTypeId must be non-empty when provided.', schemaPath: '#' });
          }
          if (entry.name !== undefined && !text(entry.name)) {
            errors.push({ code: 'controlled-item-name-invalid', path: `$/actorInstances/${index}/controlledItems/${controlledItemId}/name`, keyword: 'semantic', message: 'Controlled item name must be non-empty when provided.', schemaPath: '#' });
          }
          if (!Number.isInteger(entry.quantity) || entry.quantity <= 0) {
            errors.push({ code: 'controlled-item-quantity-invalid', path: `$/actorInstances/${index}/controlledItems/${controlledItemId}/quantity`, keyword: 'semantic', message: 'Controlled item quantity must be a positive integer.', schemaPath: '#' });
          }
        });
      }
    });
    const sceneIds = new Set(list(value?.scene?.actorInstanceIds));
    const modeKeys = Object.keys(value?.scene?.actorInteractionModes || {});
    const currentLocationId = value?.locationState?.currentLocationId;
    const currentAreaId = value?.locationState?.currentAreaId;
    if (typeof value?.scene?.areaId === 'string' && typeof currentAreaId === 'string' && value.scene.areaId !== currentAreaId) {
      errors.push({ code: 'scene-area-mismatch', path: '$/scene/areaId', keyword: 'semantic', message: 'Scene Area must equal the Session current Area.', schemaPath: '#' });
    }
    const actorsById = new Map(list(value?.actorInstances).map(actor => [actor?.instanceId, actor]));
    list(value?.scene?.actorInstanceIds).forEach((id, index) => {
      if (!Object.hasOwn(value?.scene?.actorInteractionModes || {}, id)) errors.push({ code: 'missing-scene-actor-mode', path: `$/scene/actorInstanceIds/${index}`, keyword: 'semantic', message: `Scene actor ${id} has no interaction mode.`, schemaPath: '#' });
      const mode = value?.scene?.actorInteractionModes?.[id];
      if (mode !== 'present') return;
      const actor = actorsById.get(id);
      if (actor?.presence !== 'present' || actor.locationId !== currentLocationId || actor.areaId !== currentAreaId) {
        errors.push({ code: 'scene-actor-location-mismatch', path: `$/scene/actorInstanceIds/${index}`, keyword: 'semantic', message: `Present Scene actor ${id} must share the Session current Location and Area.`, schemaPath: '#' });
      }
    });
    modeKeys.forEach(id => {
      if (!sceneIds.has(id)) errors.push({ code: 'orphan-scene-actor-mode', path: `$/scene/actorInteractionModes/${id}`, keyword: 'semantic', message: `Interaction mode references non-scene actor ${id}.`, schemaPath: '#' });
    });
    const eventIds = new Set(list(value?.sceneEvents).map(event => event?.id).filter(Boolean));
    list(value?.scene?.unresolvedEventIds).forEach((id, index) => {
      const event = list(value?.sceneEvents).find(entry => entry?.id === id);
      if (!eventIds.has(id)) errors.push({ code: 'unknown-scene-event', path: `$/scene/unresolvedEventIds/${index}`, keyword: 'semantic', message: `Scene references unknown event ${id}.`, schemaPath: '#' });
      else if (event.status !== 'active' || event.locationId !== value?.locationState?.currentLocationId || event.areaId !== value?.locationState?.currentAreaId) errors.push({ code: 'scene-event-projection-mismatch', path: `$/scene/unresolvedEventIds/${index}`, keyword: 'semantic', message: `Scene event ${id} is not active in the current Location and Area.`, schemaPath: '#' });
    });
    const projectedEventIds = reconcileCurrentSceneEventProjection(value?.sceneEvents, value?.locationState?.currentLocationId, value?.locationState?.currentAreaId);
    if (!same(list(value?.scene?.unresolvedEventIds), projectedEventIds)) errors.push({ code: 'scene-event-projection-mismatch', path: '$/scene/unresolvedEventIds', keyword: 'semantic', message: 'Scene unresolved events must be the deterministic projection of active current-scene events.', schemaPath: '#' });
    return { ok: errors.length === 0, errors };
  }
  function installSessionV2Schema(value, nextSceneEventSchema = sceneEventSchema) { schema = clone(value); sceneEventSchema = clone(nextSceneEventSchema); return validateSessionV2; }
  async function loadSessionV2Schema(url, fetchImplementation = globalThis.fetch) {
    if (typeof fetchImplementation !== 'function') throw new Error('A fetch implementation is required to load the Session v2 schema.');
    const response = await fetchImplementation(url);
    if (!response?.ok) throw new Error(`Unable to load Session v2 schema: ${response?.status || 'unknown status'}.`);
    installSessionV2Schema(await response.json());
    return schema;
  }
  function createSessionV2(options = {}) {
    const timestamp = text(options.timestamp || options.createdAt);
    const { timestamp: ignoredTimestamp, ...sessionOptions } = options;
    const result = normalizeSessionV2({ ...sessionOptions, createdAt: timestamp, updatedAt: text(options.updatedAt, timestamp), revision: options.revision ?? 0, turn: options.turn ?? 0, transactions: options.transactions || { lastTransactionId: null, appliedOpIds: [], auditRecords: [] }, migration: options.migration || { fromVersion: null, warnings: [], conflicts: [] } });
    const validation = validateSessionV2(result);
    if (!validation.ok) throw Object.assign(new Error('Invalid Session v2 creation input.'), { validation });
    return result;
  }
  return Object.freeze({ SESSION_FORMAT: 'tas-session', SESSION_VERSION: 2, cloneSessionV2: clone, controlledItemAuthorityId, controlledItemTemplateId, createSessionV2, normalizeSessionV2, stampNarrativeRecord, validateSessionV2, installSessionV2Schema, loadSessionV2Schema, isSessionV2: value => value?.format === 'tas-session' && value?.formatVersion === 2 });
});
