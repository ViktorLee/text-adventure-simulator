(function attachNpcTurnPlanner(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureNpcTurnPlanner = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createNpcTurnPlanner() {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const text = (value, fallback = '') => String(value ?? '').trim() || fallback;
  const bounded = (value, max = 320) => text(value).slice(0, max);

  function actorFor(session, actorId) {
    const id = text(actorId);
    if (!id) return null;
    if (id === 'player' || id === text(session?.player?.id)) return session?.player || null;
    return list(session?.actorInstances).find(actor => text(actor?.instanceId) === id) || null;
  }

  function isDeadOrUnavailable(actor) {
    if (!actor) return true;
    if (['dead', 'destroyed', 'departed', 'offstage'].includes(text(actor.presence))) return true;
    return list(actor.statuses).some(status => text(status?.id || status) === 'dead');
  }

  function eligibleCurrentSceneActors(session, { candidateSession = session, playerId = '' } = {}) {
    const currentLocationId = text(candidateSession?.locationState?.currentLocationId);
    const currentAreaId = text(candidateSession?.locationState?.currentAreaId);
    const currentSceneIds = list(candidateSession?.scene?.actorInstanceIds).map(text).filter(Boolean);
    const actorById = new Map(list(candidateSession?.actorInstances).map(actor => [text(actor?.instanceId), actor]));
    const selected = [];
    const seen = new Set();
    for (const actorId of currentSceneIds) {
      if (seen.has(actorId)) continue;
      seen.add(actorId);
      const actor = actorById.get(actorId);
      if (!actor || actorId === text(playerId || candidateSession?.player?.id)) continue;
      if (actor.presence !== 'present' || isDeadOrUnavailable(actor)) continue;
      if (text(actor.locationId) !== currentLocationId || text(actor.areaId) !== currentAreaId) continue;
      if (candidateSession.scene?.actorInteractionModes?.[actorId] !== 'present') continue;
      if (actor.capabilities?.canRespond === false) continue;
      selected.push(actor);
    }
    return selected;
  }

  function actorRef(value) {
    if (typeof value === 'string') return text(value);
    return text(value?.id || value?.actorId || value?.instanceId || value?.ref);
  }

  function targetRef(value) {
    if (typeof value === 'string') return text(value);
    return text(value?.id || value?.actorId || value?.instanceId || value?.ref);
  }

  function normalizeProposal(value, { candidateSession = {}, playerId = '' } = {}) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { proposal: null, code: 'npc-proposal-invalid' };
    const actorId = actorRef(value.actorRef || value.actorId || value.actor);
    const kind = text(value.kind || value.action).toLocaleLowerCase('en');
    const canonicalPlayerId = text(playerId || candidateSession?.player?.id);
    if (!actorId || !canonicalPlayerId) return { proposal: null, code: 'npc-proposal-ref-missing' };
    const actor = actorFor(candidateSession, actorId);
    if (!actor || actorId === canonicalPlayerId) return { proposal: null, code: 'npc-proposal-actor-unresolved' };
    if (!eligibleCurrentSceneActors(candidateSession, { candidateSession, playerId: canonicalPlayerId }).some(entry => text(entry.instanceId) === actorId)) {
      return { proposal: null, code: 'npc-proposal-actor-ineligible', actorRef: actorId };
    }
    if (kind !== 'attack') return { proposal: null, code: 'npc-proposal-kind-unsupported', actorRef: actorId, kind };
    const rawTargets = list(value.targetRefs || value.targets || value.targetIds);
    const targetIds = [...new Set(rawTargets.map(targetRef).filter(Boolean))];
    if (targetIds.length !== 1 || targetIds[0] !== canonicalPlayerId) {
      return { proposal: null, code: targetIds.length ? 'npc-proposal-target-invalid' : 'npc-proposal-target-missing', actorRef: actorId };
    }
    const target = actorFor(candidateSession, canonicalPlayerId);
    if (!target || isDeadOrUnavailable(target)) return { proposal: null, code: 'npc-proposal-target-unavailable', actorRef: actorId };
    return {
      proposal: {
        actorRef: actorId,
        kind,
        targetRefs: [{ id: canonicalPlayerId, kind: 'actor' }],
        ...(text(value.method) ? { method: bounded(value.method, 240) } : {}),
        ...(text(value.reason) ? { reason: bounded(value.reason, 320) } : {})
      },
      code: null
    };
  }

  function defaultProposal(eligible, playerId) {
    const actor = eligible[0];
    if (!actor || !text(playerId)) return null;
    return {
      actorRef: text(actor.instanceId),
      kind: 'attack',
      targetRefs: [{ id: text(playerId), kind: 'actor' }],
      reason: 'The first eligible current-scene NPC takes one bounded consequential action.'
    };
  }

  function planNpcTurn({ session, candidateSession = session, playerId = '', planner = null } = {}) {
    const canonicalPlayerId = text(playerId || candidateSession?.player?.id || session?.player?.id);
    const eligible = eligibleCurrentSceneActors(session, { candidateSession, playerId: canonicalPlayerId });
    if (!eligible.length) return { proposal: null, diagnostics: [{ policy: 'npc-formal-turn', code: 'npc-no-eligible-actor' }], eligibleActorIds: [] };

    let raw = null;
    let providerUnavailable = false;
    if (typeof planner === 'function') {
      try {
        raw = planner({
          candidateSession: clone(candidateSession),
          actorRefs: eligible.map(actor => ({ id: text(actor.instanceId), kind: 'actor' })),
          targetRefs: [{ id: canonicalPlayerId, kind: 'actor' }],
          actors: eligible.map(actor => ({
            id: text(actor.instanceId),
            role: text(actor.role),
            currentDesire: bounded(actor.currentDesire, 240),
            capabilities: clone(actor.capabilities || {})
          })),
          playerRef: canonicalPlayerId
        });
        if (raw && typeof raw.then === 'function') {
          providerUnavailable = true;
          raw = null;
        }
      } catch {
        providerUnavailable = true;
        raw = null;
      }
    } else {
      raw = defaultProposal(eligible, canonicalPlayerId);
    }
    if (providerUnavailable) return {
      proposal: null,
      eligibleActorIds: eligible.map(actor => text(actor.instanceId)),
      diagnostics: [{ policy: 'npc-formal-turn', code: 'npc-planner-unavailable' }]
    };
    const candidates = Array.isArray(raw) ? raw : Array.isArray(raw?.proposals) ? raw.proposals : raw ? [raw] : [];
    const diagnostics = [];
    for (const candidate of candidates) {
      const normalized = normalizeProposal(candidate, { candidateSession, playerId: canonicalPlayerId });
      if (normalized.proposal) return {
        proposal: normalized.proposal,
        eligibleActorIds: eligible.map(actor => text(actor.instanceId)),
        diagnostics
      };
      if (normalized.code) diagnostics.push({ policy: 'npc-formal-turn', code: normalized.code, ...(normalized.actorRef ? { actorRef: normalized.actorRef } : {}) });
    }
    return {
      proposal: null,
      eligibleActorIds: eligible.map(actor => text(actor.instanceId)),
      diagnostics: diagnostics.length ? diagnostics : [{ policy: 'npc-formal-turn', code: 'npc-planner-no-op' }]
    };
  }

  return Object.freeze({ eligibleCurrentSceneActors, normalizeProposal, planNpcTurn });
});
