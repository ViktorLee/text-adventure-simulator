(function attachEncounterRuntime(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureEncounterRuntime = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createEncounterRuntime() {
  'use strict';

  const list = value => Array.isArray(value) ? value : [];
  const record = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const text = value => typeof value === 'string' ? value.trim() : '';
  const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor']);

  function fail(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  function stableId(value, label) {
    if (!text(value) || value !== value.trim() || forbiddenKeys.has(value)) {
      throw fail('encounter-reference-invalid', label + ' must be a stable, nonempty reference.');
    }
    return value;
  }

  function actorFor(session, actorId) {
    if (actorId === session?.player?.id || actorId === 'player') return session?.player || null;
    return list(session?.actorInstances).find(actor => actor?.instanceId === actorId) || null;
  }

  function canonicalActorId(session, actorId) {
    return actorId === 'player' ? session?.player?.id || 'player' : actorId;
  }

  function isActionableActor(session, actorId, encounter) {
    const actor = actorFor(session, actorId);
    if (!actor || ['dead', 'destroyed', 'departed', 'offstage'].includes(actor.presence)) return false;
    if (actor.capabilities?.canRespond === false) return false;
    if (list(actor.statuses).some(status => {
      const id = typeof status === 'string' ? status : status?.id;
      const active = !record(status) || status.expiresAtTurn == null || status.expiresAtTurn > (session?.turn || 0);
      return active && ['dead', 'dying'].includes(id);
    })) return false;
    const health = list(actor.resources).filter(resource => resource?.resourceRole === 'health');
    if (health.length === 1 && Number.isFinite(health[0].current) && health[0].current <= 0) return false;
    if (encounter && canonicalActorId(session, actorId) !== session?.player?.id) {
      if (actor.presence !== 'present' || actor.locationId !== encounter.locationId || actor.areaId !== encounter.areaId) return false;
    }
    if (encounter && (session?.locationState?.currentLocationId !== encounter.locationId
      || (session?.locationState?.currentAreaId || '') !== encounter.areaId)) return false;
    return true;
  }

  function tokenFor(encounter) {
    return encodeURIComponent(encounter.id) + ':' + encounter.round + ':' + encounter.cursor;
  }

  function assertEncounter(encounter) {
    if (!record(encounter) || encounter.contractVersion !== 1 || !['active', 'resolved'].includes(encounter.status)) {
      throw fail('encounter-invalid', 'Encounter version and status are required.');
    }
    stableId(encounter.id, 'Encounter id');
    if (!Array.isArray(encounter.order) || !encounter.order.length
      || new Set(encounter.order).size !== encounter.order.length
      || !Number.isSafeInteger(encounter.round) || encounter.round < 1
      || !Number.isInteger(encounter.cursor) || encounter.cursor < 0 || encounter.cursor > encounter.order.length) {
      throw fail('encounter-schedule-invalid', 'Encounter order, round and cursor must define one exact action.');
    }
    const participants = list(encounter.participants);
    if (participants.length !== encounter.order.length || new Set(participants.map(entry => entry?.actorId)).size !== participants.length
      || encounter.order.some(id => !participants.some(entry => entry?.actorId === id))) {
      throw fail('encounter-participants-invalid', 'Every ordered Actor must have exactly one participant record.');
    }
    encounter.order.forEach(id => stableId(id, 'Participant id'));
    if (encounter.status === 'active' && encounter.actionToken !== tokenFor(encounter)) {
      throw fail('encounter-token-invalid', 'Encounter action token does not match the saved schedule.');
    }
  }

  function createEncounter(session, specification = {}) {
    if (session?.encounter?.status === 'active') throw fail('encounter-already-active', 'Finish the active encounter before starting another.');
    const id = stableId(specification.id, 'Encounter id');
    if (session?.encounter?.id === id) throw fail('encounter-id-conflict', 'Encounter id has already been used.');
    const locationId = stableId(specification.locationId || session?.locationState?.currentLocationId, 'Encounter location');
    const areaId = specification.areaId ?? session?.locationState?.currentAreaId ?? '';
    if (typeof areaId !== 'string' || areaId !== areaId.trim() || forbiddenKeys.has(areaId)) {
      throw fail('encounter-reference-invalid', 'Encounter area must be a stable reference or empty.');
    }
    if (locationId !== session?.locationState?.currentLocationId || areaId !== (session?.locationState?.currentAreaId || '')) {
      throw fail('encounter-location-invalid', 'An encounter starts at the current physical location.');
    }
    const participants = list(specification.participants).map(entry => {
      if (!record(entry)) throw fail('encounter-participants-invalid', 'A participant must identify an Actor and side.');
      const actorId = stableId(canonicalActorId(session, entry.actorId), 'Participant id');
      const actor = actorFor(session, actorId);
      if (!actor) throw fail('encounter-actor-missing', 'Encounter Actor does not exist: ' + actorId);
      if (!['player', 'ally', 'opponent'].includes(entry.side)
        || (entry.side === 'player') !== (actorId === session?.player?.id)) {
        throw fail('encounter-side-invalid', 'Player and DM controlled participants must have the correct side.');
      }
      if (actorId !== session?.player?.id && (actor.presence !== 'present' || actor.locationId !== locationId || actor.areaId !== areaId)) {
        throw fail('encounter-actor-not-present', 'Encounter Actor is not physically present: ' + actorId);
      }
      return { actorId, side: entry.side, ...(text(entry.goal) ? { goal: text(entry.goal) } : {}) };
    });
    if (participants.length < 2 || new Set(participants.map(entry => entry.actorId)).size !== participants.length
      || participants.filter(entry => entry.side === 'player').length !== 1
      || !participants.some(entry => entry.side === 'opponent')) {
      throw fail('encounter-participants-invalid', 'An encounter needs the Player and distinct opposing participants.');
    }
    const defaultOrder = [session.player.id, ...participants.filter(entry => entry.actorId !== session.player.id).map(entry => entry.actorId)];
    const order = specification.order === undefined ? defaultOrder : list(specification.order).map(id => canonicalActorId(session, id));
    const encounter = {
      contractVersion: 1, id, status: 'active', locationId, areaId,
      objective: text(specification.objective), participants, order, round: 1, cursor: 0, actionToken: '', receipts: []
    };
    const cursor = order.findIndex(actorId => isActionableActor(session, actorId, encounter));
    if (cursor < 0) throw fail('encounter-no-actionable-actors', 'No participant can act in this encounter.');
    encounter.cursor = cursor;
    encounter.actionToken = tokenFor(encounter);
    assertEncounter(encounter);
    return encounter;
  }

  function currentActor(session, encounter = session?.encounter) {
    assertEncounter(encounter);
    if (encounter.status !== 'active' || encounter.cursor === encounter.order.length) return null;
    const actorId = encounter.order[encounter.cursor];
    return isActionableActor(session, actorId, encounter) ? actorFor(session, actorId) : null;
  }

  function validateActionToken(encounter, { actorId, actionToken } = {}) {
    assertEncounter(encounter);
    if (encounter.status !== 'active') throw fail('encounter-resolved', 'This encounter has ended.');
    if (actionToken !== encounter.actionToken || actorId !== encounter.order[encounter.cursor]) {
      throw fail('encounter-action-stale', 'This action does not hold the current encounter action permission.');
    }
    return { actorId, actionToken, round: encounter.round };
  }

  // Scheduling does not apply status pulses or advance Session.turn. The caller
  // runs the shared lifecycle once when a committed aggregate round completes.
  function nextSchedule(session, encounter, startCursor) {
    const next = clone(encounter);
    let index = next.order.findIndex((id, cursor) => cursor >= startCursor && isActionableActor(session, id, next));
    let roundCompleted = false;
    if (index < 0) {
      next.round += 1;
      roundCompleted = true;
      index = next.order.findIndex(id => isActionableActor(session, id, next));
    }
    next.cursor = index < 0 ? next.order.length : index;
    next.actionToken = tokenFor(next);
    next.receipts = list(next.receipts).filter(receipt => receipt.round >= next.round - 1);
    return { encounter: next, roundCompleted, lifecycleRequired: roundCompleted, replayed: false };
  }

  function syncEncounter(session, encounter = session?.encounter) {
    assertEncounter(encounter);
    if (encounter.status !== 'active' || currentActor(session, encounter)
      || !encounter.order.some(id => isActionableActor(session, id, encounter))) {
      return { encounter: clone(encounter), roundCompleted: false, lifecycleRequired: false, replayed: false };
    }
    return nextSchedule(session, encounter, encounter.cursor + 1);
  }

  function finishEncounter(encounter, { outcome, transactionId } = {}) {
    assertEncounter(encounter);
    if (!text(outcome)) throw fail('encounter-outcome-required', 'An ended encounter needs its actual outcome.');
    if (encounter.status === 'resolved') {
      if (encounter.outcome !== text(outcome)) throw fail('encounter-outcome-conflict', 'The encounter already has a different outcome.');
      return clone(encounter);
    }
    return { ...clone(encounter), status: 'resolved', outcome: text(outcome),
      ...(text(transactionId) ? { resolvedTransactionId: text(transactionId) } : {}) };
  }

  function advanceEncounter(session, encounter, action = {}) {
    assertEncounter(encounter);
    stableId(action.transactionId, 'Action transaction id');
    const prior = list(encounter.receipts).find(receipt => receipt.actionToken === action.actionToken);
    if (prior) {
      if (prior.transactionId !== action.transactionId || prior.actorId !== action.actorId
        || JSON.stringify(prior.result) !== JSON.stringify(action.receipt) || prior.outcome !== action.outcome) {
        throw fail('encounter-action-conflict', 'This encounter action token was committed with different content.');
      }
      return { encounter: clone(encounter), roundCompleted: false, lifecycleRequired: false, replayed: true };
    }
    validateActionToken(encounter, action);
    if (!isActionableActor(session, action.actorId, encounter)) throw fail('encounter-actor-unavailable', 'The current Actor cannot act.');
    if (action.receipt !== undefined && !record(action.receipt)) throw fail('encounter-receipt-invalid', 'An action receipt must be an object.');
    const next = clone(encounter);
    next.receipts.push({
      transactionId: action.transactionId, actionToken: action.actionToken, actorId: action.actorId, round: encounter.round,
      ...(action.receipt !== undefined ? { result: clone(action.receipt) } : {}),
      ...(action.outcome !== undefined ? { outcome: action.outcome } : {})
    });
    if (action.outcome !== undefined) {
      return { encounter: finishEncounter(next, action), roundCompleted: false, lifecycleRequired: false, replayed: false };
    }
    return nextSchedule(action.candidateSession || session, next, encounter.cursor + 1);
  }

  function projectEncounter(session, encounter = session?.encounter) {
    if (!encounter) return null;
    assertEncounter(encounter);
    return {
      id: encounter.id, status: encounter.status, objective: encounter.objective, round: encounter.round,
      currentActorId: encounter.status === 'active' && currentActor(session, encounter) ? encounter.order[encounter.cursor] : null,
      actionToken: encounter.actionToken, ...(encounter.outcome ? { outcome: encounter.outcome } : {}),
      participants: encounter.participants.map(participant => ({
        ...clone(participant), name: text(actorFor(session, participant.actorId)?.name),
        controller: participant.side === 'player' ? 'player' : 'dm',
        actionable: isActionableActor(session, participant.actorId, encounter)
      }))
    };
  }

  return { actorFor, isActionableActor, createEncounter, currentActor, validateActionToken,
    syncEncounter, advanceEncounter, finishEncounter, projectEncounter };
});
