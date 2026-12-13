(function attachWorldContinuity(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureWorldContinuity = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createWorldContinuityRuntime() {
  'use strict';

  const list = value => Array.isArray(value) ? value : [];
  const record = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor']);

  function fail(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  function nonempty(value) {
    return typeof value === 'string' && Boolean(value.trim());
  }

  function stableId(value, label) {
    if (!nonempty(value) || value !== value.trim() || forbiddenKeys.has(value)) {
      throw fail('world-reference-invalid', label + ' must be a stable, nonempty reference.');
    }
    return value;
  }

  function safeData(value) {
    if (Array.isArray(value)) return value.forEach(safeData);
    if (!record(value)) return;
    Object.entries(value).forEach(([key, entry]) => {
      if (forbiddenKeys.has(key)) throw fail('world-data-key-invalid', 'Unsafe data key: ' + key);
      safeData(entry);
    });
  }

  function actorFor(session, actorId) {
    if (actorId === 'player' || actorId === session?.player?.id) return session?.player || null;
    return list(session?.actorInstances).find(actor => actor?.instanceId === actorId) || null;
  }

  function locationCatalog(session, baseLocations = []) {
    const locations = list(baseLocations).map(clone);
    const ids = new Set(locations.map(location => location?.id));
    for (const location of list(session?.locationState?.sessionLocations)) {
      if (ids.has(location?.id)) throw fail('location-id-conflict', 'Saved location conflicts with a source location: ' + location.id);
      ids.add(location?.id);
      locations.push(clone(location));
    }
    return locations;
  }

  function projectAreaOverlays(session) {
    const overlays = clone(session?.locationState?.sessionAreaOverlays || {});
    for (const location of list(session?.locationState?.sessionLocations)) {
      stableId(location?.id, 'Location id');
      for (const area of list(location.areas)) {
        stableId(area?.id, 'Area id');
        overlays[area.id] = {
          ...clone(area), locationId: location.id, locationName: location.name
        };
      }
    }
    return overlays;
  }

  function applyLocationCreate(session, op, { locations = [] } = {}) {
    const location = op?.location;
    if (!record(session?.locationState) || !record(location)) {
      throw fail('location-create-invalid', 'Location creation needs a Session location state and location definition.');
    }
    safeData(location);
    const id = stableId(location.id, 'Location id');
    if (!nonempty(location.name) || !Array.isArray(location.areas)) {
      throw fail('location-create-invalid', 'Location creation needs a name and explicit areas.');
    }
    if (!list(op.evidenceRefs).length || list(op.evidenceRefs).some(ref => !nonempty(ref))) {
      throw fail('location-source-required', 'A new location needs its creation source.');
    }
    const existing = locationCatalog(session, locations);
    if (existing.some(entry => entry?.id === id) || session.locationState.currentLocationId === id
      || list(session.locationState.discoveredLocationIds).includes(id)) {
      throw fail('location-id-conflict', 'Location id already exists: ' + id);
    }
    const overlays = session.locationState.sessionAreaOverlays || {};
    const existingAreaIds = new Set([
      ...existing.flatMap(entry => list(entry.areas).map(area => area?.id)),
      ...Object.keys(overlays),
      session.locationState.currentAreaId
    ].filter(Boolean));
    const newAreaIds = new Set();
    for (const area of location.areas) {
      if (!record(area)) throw fail('location-area-invalid', 'Every location area needs a definition.');
      stableId(area.id, 'Area id');
      if (!nonempty(area.name) || !Array.isArray(area.exits) || (area.summary !== undefined && typeof area.summary !== 'string')) {
        throw fail('location-area-invalid', 'Every location area needs a name and explicit exits.');
      }
      if (newAreaIds.has(area.id) || existingAreaIds.has(area.id)) {
        throw fail('location-area-id-conflict', 'Area id already exists: ' + area.id);
      }
      newAreaIds.add(area.id);
    }
    const validExitIds = new Set([...existingAreaIds, ...newAreaIds]);
    for (const area of location.areas) {
      const exitIds = new Set();
      for (const exit of area.exits) {
        if (!record(exit)) throw fail('location-exit-invalid', 'An exit must identify its destination area.');
        stableId(exit.id, 'Exit destination');
        if (!validExitIds.has(exit.id) || exit.id === area.id || exitIds.has(exit.id)
          || (exit.name !== undefined && typeof exit.name !== 'string')
          || (exit.summary !== undefined && typeof exit.summary !== 'string')) {
          throw fail('location-exit-invalid', 'Exit must refer to one distinct, existing destination: ' + exit.id);
        }
        exitIds.add(exit.id);
      }
    }
    // No Session writes occur before the complete location graph is validated.
    const stored = clone(location);
    session.locationState.sessionLocations = [...list(session.locationState.sessionLocations), stored];
    const nextOverlays = clone(overlays);
    for (const area of stored.areas) {
      nextOverlays[area.id] = { ...clone(area), locationId: id, locationName: stored.name };
    }
    session.locationState.sessionAreaOverlays = nextOverlays;
    return clone(stored);
  }

  function applyLearning(session, op) {
    if (!['skill', 'ability'].includes(op?.entryKind) || !record(op?.entry)) {
      throw fail('learning-entry-invalid', 'Learning must identify a skill or ability entry.');
    }
    const actor = actorFor(session, stableId(op.actorId, 'Learning Actor'));
    if (!actor) throw fail('learning-actor-missing', 'The learning Actor does not exist: ' + op.actorId);
    safeData(op.entry);
    const id = stableId(op.entry.id, 'Learned entry id');
    if (!nonempty(op.entry.name) || (op.entry.description !== undefined && typeof op.entry.description !== 'string')) {
      throw fail('learning-entry-invalid', 'A learned entry needs a name and a valid description.');
    }
    for (const field of ['current', 'max', 'min', 'modifier']) {
      if (op.entry[field] !== undefined && (typeof op.entry[field] !== 'number' || !Number.isFinite(op.entry[field]))) {
        throw fail('learning-entry-invalid', 'Learned ' + field + ' must be a finite number.');
      }
    }
    if (!Array.isArray(op.sourceRefs) || !op.sourceRefs.length || op.sourceRefs.some(ref => !nonempty(ref))) {
      throw fail('learning-source-required', 'Learning needs a source supplied by this world and event.');
    }
    if (op.entry.sourceRefs !== undefined && (!Array.isArray(op.entry.sourceRefs)
      || op.entry.sourceRefs.some(ref => !nonempty(ref)))) {
      throw fail('learning-source-invalid', 'An entry source list must contain nonempty references.');
    }
    const field = op.entryKind === 'skill' ? 'skills' : 'abilities';
    if (list(actor[field]).some(entry => entry?.id === id)) {
      throw fail('learning-entry-conflict', 'The Actor already has this ' + op.entryKind + ': ' + id);
    }
    const entry = {
      ...clone(op.entry),
      sourceRefs: [...new Set([...list(op.entry.sourceRefs), ...op.sourceRefs])]
    };
    actor[field] = [...list(actor[field]), entry];
    return clone(entry);
  }

  function applyWorldTime(session, op) {
    if (!Number.isSafeInteger(op?.amount) || op.amount < 1 || !['turn', 'minute', 'hour', 'day'].includes(op?.unit)) {
      throw fail('world-time-invalid', 'Time advancement needs a positive integer and an explicit supported unit.');
    }
    const previous = session?.worldClock?.elapsedMinutes ?? 0;
    if (!Number.isSafeInteger(previous) || previous < 0) {
      throw fail('world-clock-invalid', 'World clock elapsed minutes must be a nonnegative safe integer.');
    }
    if (op.unit === 'turn') return { elapsedMinutes: previous, advancedMinutes: 0 };
    const factor = { minute: 1, hour: 60, day: 1440 }[op.unit];
    const advancedMinutes = op.amount * factor;
    const elapsedMinutes = previous + advancedMinutes;
    if (!Number.isSafeInteger(advancedMinutes) || !Number.isSafeInteger(elapsedMinutes)) {
      throw fail('world-clock-overflow', 'World clock advancement exceeds exact integer minutes.');
    }
    session.worldClock = { ...clone(session.worldClock || {}), elapsedMinutes };
    return { elapsedMinutes, advancedMinutes };
  }

  function applyPartyStay(session, op) {
    const actor = actorFor(session, stableId(op?.actorId, 'Staying Actor'));
    if (!actor || actor === session?.player || !list(session?.party?.memberActorIds).includes(op.actorId)) {
      throw fail('party-stay-actor-invalid', 'Only an existing companion may be assigned a party duty.');
    }
    if (typeof op.staying !== 'boolean') throw fail('party-stay-invalid', 'Party duty requires an explicit staying value.');
    actor.data = { ...clone(actor.data || {}), partyDuty: op.staying ? 'stay' : 'follow' };
    return actor.data.partyDuty;
  }

  return { actorFor, locationCatalog, projectAreaOverlays, applyLocationCreate, applyLearning, applyWorldTime, applyPartyStay };
});
