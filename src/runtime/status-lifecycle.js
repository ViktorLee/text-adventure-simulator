(function attachStatusLifecycle(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./resource-authority.js') : root?.TextAdventureResourceAuthority,
    typeof module === 'object' && module.exports ? require('./state-ops.js') : root?.TextAdventureStateOps
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureStatusLifecycle = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createStatusLifecycleRuntime(resourceAuthority, stateOps) {
  'use strict';

  const list = value => Array.isArray(value) ? value : [];
  const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const text = value => typeof value === 'string' ? value : '';

  /**
   * A status with no expiry is active forever. Invalid expiry values fail closed
   * so a malformed status cannot keep blocking an action or produce a pulse.
   */
  function isStatusActive(status, currentTurn) {
    if (!isRecord(status) || !Number.isInteger(currentTurn) || currentTurn < 0) return false;
    if (status.expiresAtTurn === undefined || status.expiresAtTurn === null) return true;
    return Number.isInteger(status.expiresAtTurn) && status.expiresAtTurn > currentTurn;
  }

  function diagnostic(code, details = {}) {
    return { code, ...details };
  }

  function normalizedActorId(session, actorId) {
    return actorId === 'player' ? text(session?.player?.id) || 'player' : actorId;
  }

  function cloneEquipment(session, plannedOps) {
    return resourceAuthority.projectEquipment(session, stateOps.sortStateOps(list(plannedOps)));
  }

  function encoded(value) {
    return encodeURIComponent(String(value));
  }

  function planStatusLifecycleOps({ session, turn, transactionId, plannedOps = [] } = {}) {
    const ops = [];
    const diagnostics = [];
    const baseTurn = session?.turn;
    if (!Number.isInteger(baseTurn) || baseTurn < 0) {
      diagnostics.push(diagnostic('status-lifecycle-session-turn-invalid', { message: 'Session turn must be a non-negative integer.' }));
      return { ops, diagnostics };
    }
    if (!Number.isInteger(turn) || turn !== baseTurn + 1) {
      diagnostics.push(diagnostic('status-lifecycle-target-turn-invalid', { turn, sessionTurn: baseTurn, message: 'Status lifecycle only plans the immediately following mechanical turn.' }));
      return { ops, diagnostics };
    }
    if (!text(transactionId)) {
      diagnostics.push(diagnostic('status-lifecycle-transaction-id-invalid', { message: 'A transactionId is required for deterministic lifecycle operation IDs.' }));
      return { ops, diagnostics };
    }

    const planned = list(plannedOps);
    const plannedIds = new Set(planned.map(op => text(op?.opId)).filter(Boolean));
    const additions = new Set(planned
      .filter(op => op?.kind === 'status.add' && text(op?.actorId) && text(op?.status?.id))
      .map(op => `${normalizedActorId(session, op.actorId)}\u0000${op.status.id}`));
    const removals = new Set(planned
      .filter(op => op?.kind === 'status.remove' && text(op?.actorId) && text(op?.statusId))
      .map(op => `${normalizedActorId(session, op.actorId)}\u0000${op.statusId}`));
    const equipment = cloneEquipment(session, planned);

    const uniqueOpId = base => {
      if (!base || plannedIds.has(base) || ops.some(op => op.opId === base)) return null;
      return base;
    };

    const owners = [];
    if (session?.player && text(session.player.id || 'player')) owners.push({ actorId: text(session.player.id || 'player'), owner: session.player, player: true });
    for (const actor of list(session?.actorInstances)) {
      if (text(actor?.instanceId)) owners.push({ actorId: actor.instanceId, owner: actor, player: false });
    }

    owners.forEach(({ actorId, owner, player }) => {
      // A dead or destroyed entity has left the mechanical lifecycle permanently.
      if (!player && ['dead', 'destroyed'].includes(owner?.presence)) return;
      list(owner.statuses).forEach((status, statusIndex) => {
        const statusId = text(status?.id);
        if (!statusId) {
          diagnostics.push(diagnostic('status-lifecycle-status-invalid', { actorId, statusIndex, message: 'Status id is required.' }));
          return;
        }
        const key = `${actorId}\u0000${statusId}`;
        if (additions.has(key) || removals.has(key)) return;

        const expiredAtBase = status.expiresAtTurn !== undefined && status.expiresAtTurn !== null;
        if (expiredAtBase && (!Number.isInteger(status.expiresAtTurn) || status.expiresAtTurn < 0)) {
          diagnostics.push(diagnostic('status-lifecycle-expiry-invalid', { actorId, statusId, statusIndex, expiresAtTurn: status.expiresAtTurn, message: 'Status expiry must be a non-negative integer or null.' }));
          return;
        }
        if (!isStatusActive(status, baseTurn)) {
          const removeId = uniqueOpId(`status-lifecycle:${encoded(transactionId)}:${encoded(actorId)}:${encoded(statusId)}:${statusIndex}:expire`);
          if (removeId) ops.push({
            opId: removeId,
            kind: 'status.remove',
            source: 'system',
            reason: 'Remove a stale Status at the mechanical lifecycle boundary.',
            evidenceRefs: [],
            actorId,
            statusId,
            timing: 'end-of-turn'
          });
          return;
        }

        const authoredEffects = status?.data?.periodicResourceEffects;
        if (authoredEffects !== undefined && !Array.isArray(authoredEffects)) {
          diagnostics.push(diagnostic('status-lifecycle-effects-invalid', { actorId, statusId, statusIndex, message: 'periodicResourceEffects must be an array.' }));
        }
        const effects = list(authoredEffects);
        const effectLimit = Math.min(effects.length, 8);
        if (effects.length > 8) diagnostics.push(diagnostic('status-lifecycle-effects-truncated', { actorId, statusId, statusIndex, count: effects.length, max: 8 }));
        for (let effectIndex = 0; effectIndex < effectLimit; effectIndex += 1) {
          const effect = effects[effectIndex];
          const effectDetails = { actorId, statusId, statusIndex, effectIndex };
          if (!isRecord(effect)) {
            diagnostics.push(diagnostic('status-lifecycle-effect-invalid', { ...effectDetails, message: 'Periodic effect must be an object.' }));
            continue;
          }
          const resourceId = text(effect.resourceId);
          const mode = text(effect.mode);
          const amount = effect.amount;
          if (!resourceId || !['flat', 'fractionOfMax'].includes(mode) || !finite(amount)) {
            diagnostics.push(diagnostic('status-lifecycle-effect-invalid', { ...effectDetails, message: 'Periodic effect requires resourceId, supported mode, and finite amount.' }));
            continue;
          }
          if (mode === 'fractionOfMax' && Math.abs(amount) > 1) {
            diagnostics.push(diagnostic('status-lifecycle-fraction-out-of-range', { ...effectDetails, amount, message: 'Fractional periodic effect magnitude must be at most 1.' }));
            continue;
          }
          const rounding = effect.rounding;
          if (mode === 'fractionOfMax' && !['nearest', 'floor', 'ceil'].includes(rounding)) {
            diagnostics.push(diagnostic('status-lifecycle-rounding-invalid', { ...effectDetails, rounding, message: 'Fractional periodic effects require nearest, floor, or ceil rounding.' }));
            continue;
          }
          if (mode === 'flat' && rounding !== undefined && !['nearest', 'floor', 'ceil'].includes(rounding)) {
            diagnostics.push(diagnostic('status-lifecycle-rounding-invalid', { ...effectDetails, rounding, message: 'Flat periodic effect rounding must be nearest, floor, or ceil.' }));
            continue;
          }
          const resource = list(owner.resources).find(entry => entry?.id === resourceId);
          if (!resource || !finite(resource.current)) {
            diagnostics.push(diagnostic('status-lifecycle-resource-invalid', { ...effectDetails, resourceId, message: 'Periodic effect resource is absent or non-numeric.' }));
            continue;
          }
          let delta = amount;
          if (mode === 'fractionOfMax') {
            const maximum = resourceAuthority?.effectiveResourceMax?.(session, actorId, resource, player ? equipment : undefined);
            if (!finite(maximum)) {
              diagnostics.push(diagnostic('status-lifecycle-effective-max-invalid', { ...effectDetails, resourceId, message: 'Fractional periodic effect requires a finite effective resource maximum.' }));
              continue;
            }
            const magnitude = Math.abs(maximum * amount);
            const roundedMagnitude = rounding === 'floor' ? Math.floor(magnitude) : rounding === 'ceil' ? Math.ceil(magnitude) : Math.round(magnitude);
            delta = amount < 0 ? -roundedMagnitude : roundedMagnitude;
          } else if (rounding !== undefined) {
            const magnitude = Math.abs(amount);
            const roundedMagnitude = rounding === 'floor' ? Math.floor(magnitude) : rounding === 'ceil' ? Math.ceil(magnitude) : Math.round(magnitude);
            delta = amount < 0 ? -roundedMagnitude : roundedMagnitude;
          }
          if (!finite(delta) || delta === 0) {
            diagnostics.push(diagnostic('status-lifecycle-effect-zero', { ...effectDetails, resourceId, message: 'Periodic effect produced no resource change.' }));
            continue;
          }
          const opBase = `status-lifecycle:${encoded(transactionId)}:${encoded(actorId)}:${encoded(statusId)}:${statusIndex}:${effectIndex}`;
          const opId = uniqueOpId(opBase);
          if (opId) ops.push({
            opId,
            kind: 'resource.adjust',
            source: 'system',
            reason: `Apply the persisted periodic effect from Status ${statusId}.`,
            evidenceRefs: [],
            actorId,
            resourceId,
            delta,
            clamp: true,
            timing: 'end-of-turn'
          });
        }

        if (status.expiresAtTurn === turn) {
          const opBase = `status-lifecycle:${encoded(transactionId)}:${encoded(actorId)}:${encoded(statusId)}:${statusIndex}:expire`;
          const removeId = uniqueOpId(opBase);
          if (removeId) ops.push({
            opId: removeId,
            kind: 'status.remove',
            source: 'system',
            reason: 'Remove a Status after its final mechanical lifecycle tick.',
            evidenceRefs: [],
            actorId,
            statusId,
            timing: 'end-of-turn'
          });
        }
      });
    });

    return { ops, diagnostics };
  }

  return Object.freeze({ isStatusActive, planStatusLifecycleOps });
});
