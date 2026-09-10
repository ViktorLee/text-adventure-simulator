(function attachMortalityPlanner(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./resource-authority.js') : root?.TextAdventureResourceAuthority,
    typeof module === 'object' && module.exports ? require('./state-ops.js') : root?.TextAdventureStateOps,
    typeof module === 'object' && module.exports ? require('./status-lifecycle.js') : root?.TextAdventureStatusLifecycle
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureMortalityPlanner = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createMortalityPlannerRuntime(resourceAuthority, stateOps, statusLifecycle) {
  'use strict';

  const PROJECTABLE_ORDER = Object.freeze({
    'resource.adjust': 0,
    'combat.damage': 1,
    'status.add': 2,
    'status.remove': 3
  });

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const text = value => typeof value === 'string' ? value : '';

  function actorStates(session) {
    const states = [];
    const player = session?.player;
    if (isRecord(player)) {
      states.push({
        actorId: text(player.id) || 'player',
        owner: player,
        isPlayer: true,
        session
      });
    }
    for (const actor of Array.isArray(session?.actorInstances) ? session.actorInstances : []) {
      if (!isRecord(actor) || !text(actor.instanceId)) continue;
      if (states.some(state => state.actorId === actor.instanceId)) continue;
      states.push({ actorId: actor.instanceId, owner: actor, isPlayer: false });
    }
    return states.sort((left, right) => left.actorId.localeCompare(right.actorId, 'en'));
  }

  function findActor(states, actorId) {
    const requestedId = text(actorId);
    if (!requestedId) return null;
    const state = states.find(entry => entry.actorId === requestedId);
    if (state) return state;
    if (requestedId === 'player') return states.find(entry => entry.isPlayer) || null;
    return null;
  }

  function healthAuthority(owner) {
    const resources = Array.isArray(owner?.resources) ? owner.resources : [];
    const matches = resources.filter(resource => resource?.resourceRole === 'health');
    if (matches.length !== 1) return null;
    const resource = matches[0];
    if (!Number.isFinite(resource.current)) return null;
    if (resource.min !== undefined && (typeof resource.min !== 'number' || resource.min > 0)) return null;
    return resource;
  }

  function statusMap(owner, turn) {
    return new Map(
      (Array.isArray(owner?.statuses) ? owner.statuses : [])
        .filter(status => text(status?.id) && statusLifecycle.isStatusActive(status, turn))
        .map(status => [status.id, clone(status)])
    );
  }

  function projectedOpList(plannedOps) {
    return stateOps.sortStateOps(plannedOps.filter(op => isRecord(op)
      && (Object.hasOwn(PROJECTABLE_ORDER, op.kind) || op.kind === 'equipment.equip' || op.kind === 'equipment.unequip')));
  }

  function applyProjectedResource(state, nextValue, op) {
    const previous = state.current;
    let next = nextValue;
    const minimum = state.health.resourceRole === 'health'
      ? 0
      : typeof state.health.min === 'number' ? state.health.min : -Infinity;
    const maximum = resourceAuthority.effectiveResourceMax(state.session || {}, state.actorId, state.health);
    if (next < minimum || next > maximum) {
      if (!op.clamp) return false;
      next = Math.min(maximum, Math.max(minimum, next));
    }
    state.current = next;
    if (previous > 0 && next <= 0 && text(op.opId)) state.zeroEntryOpId = op.opId;
    return true;
  }

  function applyProjection(states, plannedOps) {
    for (const op of projectedOpList(plannedOps)) {
      if (op.kind === 'equipment.equip' || op.kind === 'equipment.unequip') {
        for (const state of states.filter(entry => entry.isPlayer)) {
          state.session = { ...state.session, player: { ...state.session.player,
            equipment: resourceAuthority.projectEquipment(state.session, [op]) } };
        }
        continue;
      }
      if (op.kind === 'resource.adjust') {
        const state = findActor(states, op.actorId);
        if (!state || op.resourceId !== state.health.id || !Number.isFinite(op.delta)) continue;
        if (!applyProjectedResource(state, state.current + op.delta, op)) return false;
        continue;
      }
      if (op.kind === 'combat.damage') {
        const state = findActor(states, op.targetActorId);
        if (!state || op.resourceId !== state.health.id || !Number.isFinite(op.amount) || op.amount <= 0) continue;
        if (op.amount > state.current) return false;
        if (!applyProjectedResource(state, state.current - op.amount, op)) return false;
        continue;
      }
      const state = findActor(states, op.actorId);
      if (!state) continue;
      if (op.kind === 'status.add' && isRecord(op.status) && text(op.status.id)) {
        if (!state.statuses.has(op.status.id)) state.statuses.set(op.status.id, clone(op.status));
      } else if (op.kind === 'status.remove' && text(op.statusId)) {
        state.statuses.delete(op.statusId);
      }
    }
    return true;
  }

  function envelope(transactionId, actorId, suffix, reason, fields) {
    return {
      opId: `mortality:${transactionId}:${actorId}:${suffix}`,
      kind: fields.kind,
      source: 'rule',
      reason,
      evidenceRefs: [],
      ...fields
    };
  }

  function planForState(state, turn, transactionId) {
    const hasDeadStatus = state.statuses.has('dead');
    const npcAlreadyDead = !state.isPlayer && ['dead', 'destroyed'].includes(state.owner.presence);
    if (hasDeadStatus || npcAlreadyDead) return [];

    const dying = state.statuses.get('dying');
    const originalDying = state.originalDying;
    const result = [];

    if (state.current > 0) {
      if (originalDying && dying) {
        result.push(envelope(transactionId, state.actorId, 'dying-remove', 'Health recovered above zero; remove dying.', {
          kind: 'status.remove', actorId: state.actorId, statusId: 'dying'
        }));
      }
      return result;
    }

    if (state.current !== 0) return result;

    if (!originalDying && !dying && text(state.zeroEntryOpId)) {
      return [envelope(transactionId, state.actorId, 'dying-add', 'Health reached zero; enter dying.', {
        kind: 'status.add',
        actorId: state.actorId,
        status: {
          id: 'dying',
          name: 'Dying',
          source: 'rule',
          data: {
            healthResourceId: state.health.id,
            enteredTurn: turn,
            deathEligibleTurn: turn + 2,
            causedByOpId: state.zeroEntryOpId
          }
        }
      })];
    }

    if (!originalDying || !dying) return result;
    const deathEligibleTurn = dying.data?.deathEligibleTurn;
    if (!Number.isInteger(deathEligibleTurn) || turn < deathEligibleTurn) return result;

    result.push(envelope(transactionId, state.actorId, 'dying-remove', 'Dying deadline reached; remove dying before death.', {
      kind: 'status.remove', actorId: state.actorId, statusId: 'dying'
    }));
    if (state.isPlayer) {
      result.push(envelope(transactionId, state.actorId, 'dead-add', 'Dying deadline reached without recovery; commit player death.', {
        kind: 'status.add',
        actorId: state.actorId,
        status: {
          id: 'dead',
          name: 'Dead',
          source: 'rule',
          data: { deathTurn: turn, healthResourceId: state.health.id }
        }
      }));
    } else {
      result.push(envelope(transactionId, state.actorId, 'despawn-dead', 'Dying deadline reached without recovery; commit NPC death.', {
        kind: 'actor.despawn', actorInstanceId: state.actorId, finalState: 'dead'
      }));
    }
    return result;
  }

  function planMortalityOps(input = {}) {
    if (!isRecord(input)) return [];
    const { session, plannedOps = [], turn, transactionId } = input;
    if (!isRecord(session) || !Array.isArray(plannedOps) || !Number.isInteger(turn) || turn < 0 || !text(transactionId)) return [];
    const states = actorStates(session)
      .map(entry => {
        const health = healthAuthority(entry.owner);
        if (!health) return null;
        const statuses = statusMap(entry.owner, session.turn);
        return {
          ...entry,
          health,
          current: health.current,
          originalDying: statuses.get('dying') || null,
          statuses,
          zeroEntryOpId: null
        };
      })
      .filter(Boolean);
    if (!applyProjection(states, plannedOps)) return [];
    const endOfTurn = plannedOps.some(op => op?.timing === 'end-of-turn');
    return states.flatMap(state => planForState(state, turn, transactionId))
      .map(op => endOfTurn ? { ...op, timing: 'end-of-turn' } : op);
  }

  return Object.freeze({ planMortalityOps });
});
