(function attachLivingWorldRuntime(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureLivingWorld = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createLivingWorldRuntime() {
  'use strict';

  const list = value => Array.isArray(value) ? value : [];
  const text = (value, fallback = '') => String(value ?? '').trim() || fallback;

  function eligibleOffscreenActors(session, { candidateSession = session } = {}) {
    const currentLocationId = text(candidateSession?.locationState?.currentLocationId);
    const currentAreaId = text(candidateSession?.locationState?.currentAreaId);
    return list(candidateSession?.actorInstances).filter(actor => {
      if (!text(actor?.instanceId) || ['dead', 'destroyed', 'departed'].includes(text(actor.presence))) return false;
      if (actor.presence !== 'present') return false;
      if (text(actor.locationId) === currentLocationId && text(actor.areaId) === currentAreaId) return false;
      if (actor.capabilities?.canMove === false) return false;
      return true;
    });
  }

  function topologyAreas(session, runtimeContext = {}, locationId) {
    const exactLocationId = text(locationId);
    const map = runtimeContext?.world?.worldMap || runtimeContext?.world?.map || {};
    const locations = list(
      map.locations
      || runtimeContext?.world?.locations
      || runtimeContext?.locationCatalog
      || runtimeContext?.storyStart?.locations
    );
    const location = locations.find(entry => text(entry?.id) === exactLocationId);
    if (location) return list(location.areas).map(area => ({ id: text(area?.id), exits: list(area?.exits || area?.paths) }));
    if (exactLocationId !== text(session?.locationState?.currentLocationId)) return [];
    return Object.entries(session?.locationState?.sessionAreaOverlays || {}).map(([id, area]) => ({ id, exits: list(area?.exits || area?.paths) }));
  }

  function adjacentArea(session, runtimeContext, locationId, fromAreaId, toAreaId) {
    const from = text(fromAreaId);
    const to = text(toAreaId);
    if (!from || !to || from === to) return false;
    const area = topologyAreas(session, runtimeContext, locationId).find(entry => entry.id === from);
    if (!area) return false;
    return area.exits.some(exit => text(typeof exit === 'string' ? exit : exit?.id || exit?.areaId) === to);
  }

  function normalizeMoveProposal(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const actorRef = text(value.actorRef || value.actorId || value.actor);
    const destination = value.destinationRef || value.destination;
    const locationId = text(destination?.locationId || destination?.location || value.locationId);
    const areaId = text(destination?.areaId || destination?.area || value.areaId);
    if (!actorRef) return null;
    if (text(value.action || value.kind, 'none').toLocaleLowerCase('en') !== 'move') return { actorRef, action: 'none' };
    if (!locationId || !areaId) return null;
    return { actorRef, action: 'move', destinationRef: { locationId, areaId }, reason: text(value.reason).slice(0, 320) };
  }

  function compileMoveProposal(session, candidateSession, runtimeContext, proposal, transactionId) {
    const normalized = normalizeMoveProposal(proposal);
    if (!normalized || normalized.action !== 'move') return { op: null, code: normalized ? 'living-world-no-op' : 'living-world-proposal-invalid' };
    const actor = list(candidateSession?.actorInstances).find(entry => text(entry?.instanceId) === normalized.actorRef);
    if (!actor) return { op: null, code: 'living-world-actor-unresolved' };
    const eligible = eligibleOffscreenActors(session, { candidateSession }).some(entry => text(entry.instanceId) === normalized.actorRef);
    if (!eligible) return { op: null, code: 'living-world-actor-ineligible' };
    const destination = normalized.destinationRef;
    if (destination.locationId !== text(actor.locationId)) return { op: null, code: 'living-world-cross-location-move-unsupported' };
    if (!adjacentArea(candidateSession, runtimeContext, actor.locationId, actor.areaId, destination.areaId)) return { op: null, code: 'living-world-topology-invalid' };
    return {
      op: {
        opId: `${text(transactionId)}:living-world:move:${normalized.actorRef}`,
        kind: 'actor.move',
        source: 'system',
        reason: normalized.reason || 'Apply one exact off-screen Living World actor move.',
        evidenceRefs: [normalized.actorRef, destination.areaId],
        actorInstanceId: normalized.actorRef,
        locationId: destination.locationId,
        areaId: destination.areaId,
        presence: 'present'
      },
      code: null
    };
  }

  function planLivingWorld({ session, candidateSession = session, runtimeContext = {}, planner = null, transactionId = '' } = {}) {
    if (candidateSession?.settings?.livingWorld !== true) return { op: null, diagnostics: [{ policy: 'living-world', code: 'living-world-disabled' }], eligibleActorIds: [] };
    const eligible = eligibleOffscreenActors(session, { candidateSession });
    if (!eligible.length) return { op: null, diagnostics: [{ policy: 'living-world', code: 'living-world-no-eligible-actor' }], eligibleActorIds: [] };
    let raw = null;
    let providerUnavailable = false;
    if (typeof planner === 'function') {
      try {
        raw = planner({
          actors: eligible.map(actor => ({ id: text(actor.instanceId), locationId: text(actor.locationId), areaId: text(actor.areaId), currentDesire: text(actor.currentDesire), role: text(actor.role) })),
          topology: topologyAreas(candidateSession, runtimeContext, eligible[0]?.locationId)
        });
        if (raw && typeof raw.then === 'function') { providerUnavailable = true; raw = null; }
      } catch { providerUnavailable = true; }
    }
    if (providerUnavailable) return { op: null, diagnostics: [{ policy: 'living-world', code: 'living-world-planner-unavailable' }], eligibleActorIds: eligible.map(actor => text(actor.instanceId)) };
    if (!raw) return { op: null, diagnostics: [{ policy: 'living-world', code: 'living-world-planner-no-op' }], eligibleActorIds: eligible.map(actor => text(actor.instanceId)) };
    const compiled = compileMoveProposal(session, candidateSession, runtimeContext, raw, transactionId);
    return {
      op: compiled.op,
      diagnostics: compiled.code ? [{ policy: 'living-world', code: compiled.code, actorRef: text(raw.actorRef || raw.actorId) }] : [],
      eligibleActorIds: eligible.map(actor => text(actor.instanceId))
    };
  }

  return Object.freeze({ adjacentArea, compileMoveProposal, eligibleOffscreenActors, normalizeMoveProposal, planLivingWorld, topologyAreas });
});
