(function attachStateReducer(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./state-ops.js') : root?.TextAdventureStateOps,
    typeof module === 'object' && module.exports ? require('./session-v2.js') : root?.TextAdventureSessionV2,
    typeof module === 'object' && module.exports ? require('./resource-authority.js') : root?.TextAdventureResourceAuthority,
    typeof module === 'object' && module.exports ? require('./object-runtime.js') : root?.TextAdventureObjectRuntime,
    typeof module === 'object' && module.exports ? require('./world-continuity.js') : root?.TextAdventureWorldContinuity,
    typeof module === 'object' && module.exports ? require('./encounter-runtime.js') : root?.TextAdventureEncounterRuntime,
    typeof module === 'object' && module.exports ? require('./world-components.js') : root?.TextAdventureWorldComponents
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureStateReducer = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createStateReducerRuntime(stateOps, sessionV2, resourceAuthority, objectRuntime, worldContinuity, encounterRuntime, components) {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort((left, right) => left.localeCompare(right, 'en')).map(key => [key, canonical(value[key])]))
    : value;
  const same = (left, right) => JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
  const fail = (code, op, message) => Object.assign(new Error(message), { code, opId: op?.opId || null });
  const encoded = value => [...String(value)].map(character => character.codePointAt(0).toString(16).padStart(6, '0')).join('-');
  const actor = (session, id) => id === session.player.id || id === 'player' ? session.player : session.actorInstances.find(item => item.instanceId === id);
  const npc = (session, id) => session.actorInstances.find(item => item.instanceId === id);
  const numericResource = (session, actorId, resourceId) => actor(session, actorId)?.resources?.find(resource => resource?.id === resourceId);

  function operationState(session, op) {
    if (op.kind === 'combat.damage') {
      const health = numericResource(session, op.targetActorId, op.resourceId);
      return {
        actorId: op.targetActorId,
        attackerId: op.attackerId,
        targetActorId: op.targetActorId,
        resourceId: op.resourceId,
        before: health?.current,
        max: health?.max,
        resourceRole: health?.resourceRole
      };
    }
    if (op.kind === 'resource.adjust') {
      const resource = numericResource(session, op.actorId, op.resourceId);
      return {
        actorId: op.actorId,
        resourceId: op.resourceId,
        before: resource?.current,
        max: resource?.max,
        resourceRole: resource?.resourceRole
      };
    }
    if (op.kind === 'status.add' || op.kind === 'status.remove') {
      const owner = actor(session, op.actorId);
      const statusId = op.kind === 'status.add' ? op.status?.id : op.statusId;
      const health = owner?.resources?.filter(resource => resource?.resourceRole === 'health').length === 1
        ? owner.resources.find(resource => resource?.resourceRole === 'health')
        : null;
      return {
        actorId: op.actorId,
        statusId,
        status: owner?.statuses?.find(status => status?.id === statusId),
        present: Boolean(owner?.statuses?.some(status => status?.id === statusId)),
        health: health ? { resourceId: health.id, current: health.current, max: health.max } : null
      };
    }
    if (op.kind === 'actor.despawn') {
      const target = npc(session, op.actorInstanceId);
      return {
        actorInstanceId: op.actorInstanceId,
        presence: target?.presence,
        present: Boolean(target)
      };
    }
    return {};
  }

  function operationTransition(before, session, op) {
    const after = operationState(session, op);
    const transition = { opId: op.opId, kind: op.kind };
    if (op.kind === 'combat.damage' && Number.isFinite(before.before) && Number.isFinite(after.before)) {
      const appliedDamage = Math.max(0, before.before - after.before);
      return {
        ...transition,
        actorId: op.targetActorId,
        attackerId: op.attackerId,
        targetActorId: op.targetActorId,
        resourceId: op.resourceId,
        before: before.before,
        after: after.before,
        ...(Number.isFinite(after.max) ? { max: after.max } : Number.isFinite(before.max) ? { max: before.max } : {}),
        delta: after.before - before.before,
        appliedDamage
      };
    }
    if (op.kind === 'resource.adjust' && Number.isFinite(before.before) && Number.isFinite(after.before)) {
      return {
        ...transition,
        actorId: op.actorId,
        resourceId: op.resourceId,
        ...(after.resourceRole ? { resourceRole: after.resourceRole } : before.resourceRole ? { resourceRole: before.resourceRole } : {}),
        before: before.before,
        after: after.before,
        ...(Number.isFinite(after.max) ? { max: after.max } : Number.isFinite(before.max) ? { max: before.max } : {}),
        delta: after.before - before.before
      };
    }
    if (op.kind === 'status.add' || op.kind === 'status.remove') {
      return {
        ...transition,
        actorId: op.actorId,
        statusId: after.statusId || before.statusId,
        ...(after.status || before.status ? { status: clone(after.status || before.status) } : {}),
        before: before.present === true,
        after: after.present === true,
        ...(before.health || after.health ? {
          health: {
            resourceId: after.health?.resourceId || before.health?.resourceId,
            before: before.health?.current,
            after: after.health?.current,
            ...(Number.isFinite(after.health?.max) ? { max: after.health.max } : Number.isFinite(before.health?.max) ? { max: before.health.max } : {})
          }
        } : {})
      };
    }
    if (op.kind === 'actor.despawn') {
      return {
        ...transition,
        actorInstanceId: op.actorInstanceId,
        before: { present: before.present === true, presence: before.presence },
        after: { present: after.present === true, presence: after.presence },
        beforePresence: before.presence,
        afterPresence: after.presence
      };
    }
    return transition;
  }

  const healthAuthorityConflict = resource => resource?.resourceRole === 'health'
    && resource.min !== undefined
    && (typeof resource.min !== 'number' || resource.min > 0);
  const resourceMinimum = resource => resource?.resourceRole === 'health'
    ? 0
    : typeof resource?.min === 'number' ? resource.min : -Infinity;

  function reconcileCurrentSceneEventProjection(session) {
    const locationId = session.locationState?.currentLocationId;
    const areaId = session.locationState?.currentAreaId;
    session.scene = {
      ...session.scene,
      unresolvedEventIds: (session.sceneEvents || []).filter(event => event?.status === 'active'
        && event.locationId === locationId && event.areaId === areaId).map(event => event.id)
    };
  }

  function applyResource(session, op) {
    const owner = actor(session, op.actorId);
    if (!owner) throw fail('unknown-actor', op, `Unknown actor ${op.actorId}.`);
    const resource = owner.resources.find(item => item.id === op.resourceId);
    if (!resource || typeof resource.current !== 'number') throw fail('unknown-resource', op, `Unknown numeric resource ${op.resourceId}.`);
    if (healthAuthorityConflict(resource)) throw fail('health-authority-conflict', op, `Health resource ${op.resourceId} has a conflicting minimum.`);
    const minimum = resourceMinimum(resource);
    const maximum = resourceAuthority.effectiveResourceMax(session, op.actorId, resource);
    let next = resource.current + op.delta;
    if (next < minimum || next > maximum) {
      if (!op.clamp) throw fail('resource-out-of-range', op, `Resource ${op.resourceId} would leave its bounds.`);
      next = Math.min(maximum, Math.max(minimum, next));
    }
    resource.current = next;
  }

  function applyCombatDamage(session, op, context = {}) {
    const attacker = actor(session, op.attackerId);
    if (!attacker) throw fail('unknown-attacker', op, `Unknown attacker ${op.attackerId}.`);
    const target = actor(session, op.targetActorId);
    if (!target) throw fail('unknown-target', op, `Unknown target ${op.targetActorId}.`);
    const healthResources = target.resources.filter(resource => resource?.resourceRole === 'health');
    if (healthResources.length !== 1) throw fail(
      healthResources.length ? 'combat-health-authority-ambiguous' : 'combat-health-authority-unavailable',
      op,
      `Target ${op.targetActorId} does not have exactly one Health Authority resource.`
    );
    const health = healthResources[0];
    if (health.id !== op.resourceId || !Number.isFinite(health.current)) throw fail('combat-health-resource-mismatch', op, `Resource ${op.resourceId} is not the target Health Authority.`);
    if (healthAuthorityConflict(health)) throw fail('combat-health-authority-conflict', op, `Health resource ${op.resourceId} has a conflicting minimum.`);
    if (!Number.isInteger(op.amount) || op.amount <= 0) throw fail('combat-damage-invalid-amount', op, 'Combat Damage amount must be a positive integer.');
    const check = (context.checks || []).find(entry => entry?.checkId === op.checkId);
    if (!check) throw fail('combat-damage-check-unresolved', op, `Combat Damage check ${op.checkId} is not resolved in this transaction.`);
    if (check.kind !== 'attack' || check.actorId !== op.attackerId || check.targetId !== op.targetActorId || check.outcome !== op.outcome) {
      throw fail('combat-damage-check-mismatch', op, `Combat Damage does not match resolved attack check ${op.checkId}.`);
    }
    if (op.amount > health.current) throw fail('combat-damage-exceeds-current', op, `Combat Damage exceeds current Health for ${op.targetActorId}.`);
    health.current -= op.amount;
  }

  function applyInventory(session, op) {
    if (op.actorId !== session.player.id && op.actorId !== 'player') throw fail('inventory-owner-unsupported', op, 'Only the player inventory is available in Session v2.');
    const matches = session.player.inventory.filter(stack => stack.itemTemplateId === op.itemTemplateId && (!op.stackId || stack.stackId === op.stackId));
    if (matches.length > 1) throw fail('ambiguous-inventory-stack', op, `Multiple stacks match ${op.itemTemplateId}; stackId is required.`);
    let stack = matches[0];
    if (!stack) {
      if (op.quantityDelta < 0) throw fail('inventory-underflow', op, `Cannot remove missing item ${op.itemTemplateId}.`);
      const stackId = op.stackId || `stack:${encoded(op.itemTemplateId)}`;
      if (session.player.inventory.some(item => item.stackId === stackId)) throw fail('stack-id-conflict', op, `Stack ID ${stackId} already belongs to another item.`);
      stack = { stackId, itemTemplateId: op.itemTemplateId, name: op.itemTemplateId, quantity: op.quantityDelta };
      session.player.inventory.push(stack);
      return;
    }
    const next = stack.quantity + op.quantityDelta;
    if (next < 0) throw fail('inventory-underflow', op, `Item ${op.itemTemplateId} quantity would be negative.`);
    if (next === 0) session.player.inventory.splice(session.player.inventory.indexOf(stack), 1);
    else stack.quantity = next;
  }

  function applyInventoryGrant(session, op) {
    if (op.actorId !== session.player.id && op.actorId !== 'player') throw fail('inventory-owner-unsupported', op, 'Only the player inventory is available in Session v2.');
    if (!Number.isInteger(op.quantity) || op.quantity <= 0) throw fail('inventory-grant-invalid-quantity', op, 'Inventory grant quantity must be a positive integer.');
    if (!String(op.itemTemplateId || '').trim() || !String(op.name || '').trim()) throw fail('inventory-grant-invalid-item', op, 'Inventory grant requires an item template and name.');
    const provenance = op.data?.provenance;
    let softProp;
    if (provenance?.kind === 'soft-narrative-prop' && provenance.softPropId) {
      const matches = list(session.softProps).filter(prop => prop.id === provenance.softPropId);
      softProp = matches.length === 1 ? matches[0] : null;
      if (!softProp || softProp.acquisitionTransactionId || !String(provenance.acquisitionTransactionId || '').trim()
        || softProp.locationId !== session.locationState.currentLocationId
        || softProp.areaId !== session.locationState.currentAreaId
        || softProp.name !== op.name || op.quantity !== 1
        || softProp.provenance.sourceRecordId !== provenance.sourceRecordId
        || softProp.provenance.sourceBlockId !== provenance.sourceBlockId) {
        throw fail('soft-prop-already-acquired', op, 'This ordinary prop is unavailable for first acquisition.');
      }
    }
    if (provenance?.kind === 'soft-narrative-prop' && session.player.inventory.some(item =>
      item.stackId === op.stackId || item.itemTemplateId === op.itemTemplateId
      || item.data?.provenance?.kind === 'soft-narrative-prop'
        && (item.data.provenance.softPropId && provenance.softPropId
          ? item.data.provenance.softPropId === provenance.softPropId
          : item.data.provenance.sourceRecordId === provenance.sourceRecordId
            && item.data.provenance.sourceBlockId === provenance.sourceBlockId
            && (!item.data.provenance.sourceSpan || !provenance.sourceSpan
              || item.data.provenance.sourceSpan.start < provenance.sourceSpan.end
                && provenance.sourceSpan.start < item.data.provenance.sourceSpan.end)))) {
      throw fail('soft-prop-already-acquired', op, 'This committed soft prop is already formal Inventory.');
    }
    const matches = session.player.inventory.filter(stack => stack.itemTemplateId === op.itemTemplateId && (!op.stackId || stack.stackId === op.stackId));
    if (matches.length > 1) throw fail('ambiguous-inventory-stack', op, `Multiple stacks match ${op.itemTemplateId}; stackId is required.`);
    let stack = matches[0];
    const stackId = op.stackId || `stack:${encoded(op.itemTemplateId)}`;
    if (!stack && session.player.inventory.some(item => item.stackId === stackId)) throw fail('stack-id-conflict', op, `Stack ID ${stackId} already belongs to another item.`);
    if (!stack) {
      stack = {
        stackId,
        itemTemplateId: op.itemTemplateId,
        name: op.name,
        quantity: op.quantity,
        ...(op.data && typeof op.data === 'object' && !Array.isArray(op.data) ? { data: clone(op.data) } : {})
      };
      session.player.inventory.push(stack);
    } else {
      const next = stack.quantity + op.quantity;
      if (!Number.isInteger(next) || next <= 0) throw fail('inventory-grant-invalid-result', op, `Item ${op.itemTemplateId} quantity would be invalid.`);
      stack.quantity = next;
      if (op.data && typeof op.data === 'object' && !Array.isArray(op.data)) {
        stack.data = { ...clone(op.data), ...(stack.data && typeof stack.data === 'object' && !Array.isArray(stack.data) ? clone(stack.data) : {}) };
      }
    }
    if (softProp) softProp.acquisitionTransactionId = provenance.acquisitionTransactionId;
  }

  function applyControlledItemTransfer(session, op) {
    const source = npc(session, op.sourceActorId);
    if (!source) throw fail('unknown-source-actor', op, `Unknown controlled item source actor ${op.sourceActorId}.`);
    if (source.presence !== 'present'
      || source.locationId !== session.locationState.currentLocationId
      || source.areaId !== session.locationState.currentAreaId
      || !session.scene.actorInstanceIds.includes(source.instanceId)
      || session.scene.actorInteractionModes?.[source.instanceId] !== 'present') {
      throw fail('controlled-item-source-not-present', op, `Controlled item source actor ${op.sourceActorId} is not physically present in the current scene.`);
    }
    const controlledItems = source.controlledItems;
    const entry = controlledItems && typeof controlledItems === 'object' && !Array.isArray(controlledItems)
      ? controlledItems[op.controlledItemId]
      : null;
    if (!entry) throw fail('unknown-controlled-item', op, `Unknown controlled item ${op.controlledItemId} on actor ${op.sourceActorId}.`);
    const expectedTemplateId = sessionV2.controlledItemTemplateId(op.sourceActorId, op.controlledItemId, entry);
    if (op.itemTemplateId !== expectedTemplateId) throw fail('controlled-item-template-mismatch', op, `Controlled item ${op.controlledItemId} does not resolve to ${op.itemTemplateId}.`);
    if (!Number.isInteger(op.quantity) || op.quantity <= 0) throw fail('controlled-item-invalid-quantity', op, 'Controlled item transfer quantity must be a positive integer.');
    if (!Number.isInteger(entry.quantity) || op.quantity > entry.quantity) throw fail('controlled-item-underflow', op, `Controlled item ${op.controlledItemId} quantity would become negative.`);

    const objectId = (typeof entry.data?.objectId === 'string' && entry.data.objectId.trim())
      || objectRuntime.legacyObjectId('actor', source.instanceId, op.controlledItemId);
    const transferredId = op.quantity < entry.quantity ? objectRuntime.legacyObjectId('split', objectId, op.opId) : objectId;
    const preferredStackId = op.stackId || `stack:${encoded(op.itemTemplateId)}`;
    const stackOccupied = session.player.inventory.some(stack => stack.stackId === preferredStackId);
    if (op.stackId && stackOccupied) throw fail('stack-id-conflict', op, `Stack ID ${preferredStackId} already belongs to another object.`);
    objectRuntime.applyObjectTransfer(session, {
      ...op, objectId, from: { kind: 'actor', actorId: source.instanceId }, to: { kind: 'player' }
    });
    const destination = session.player.inventory.find(stack => stack.data?.objectId === transferredId);
    destination.itemTemplateId = op.itemTemplateId;
    if (!stackOccupied) destination.stackId = preferredStackId;
  }

  function applyStatus(session, op) {
    const owner = actor(session, op.actorId);
    if (!owner) throw fail('unknown-actor', op, `Unknown actor ${op.actorId}.`);
    if (op.kind === 'status.add') {
      if (owner.statuses.some(status => status.id === op.status.id)) throw fail('status-exists', op, `Status ${op.status.id} already exists.`);
      owner.statuses.push(clone(op.status));
    } else {
      const index = owner.statuses.findIndex(status => status.id === op.statusId);
      if (index < 0) throw fail('unknown-status', op, `Unknown status ${op.statusId}.`);
      owner.statuses.splice(index, 1);
    }
  }

  function applyActor(session, op) {
    if (op.kind === 'actor.spawn') {
      if (op.instance.instanceId === session.player.id || session.actorInstances.some(item => item.instanceId === op.instance.instanceId)) throw fail('actor-id-conflict', op, `Actor ${op.instance.instanceId} already exists.`);
      session.actorInstances.push(clone(op.instance));
      if (op.enterScene) {
        const { instanceId, locationId, areaId, presence } = op.instance;
        if (presence !== 'present' || locationId !== session.locationState.currentLocationId
          || areaId !== session.locationState.currentAreaId || areaId !== session.scene.areaId) {
          throw fail('actor-spawn-location', op, 'A new scene actor must be physically present.');
        }
        session.scene.actorInstanceIds.push(instanceId);
        session.scene.actorInteractionModes[instanceId] = 'present';
      }
      return;
    }
    const target = npc(session, op.actorInstanceId);
    if (!target) throw fail('unknown-actor', op, `Unknown actor ${op.actorInstanceId}.`);
    if (op.kind === 'actor.update') {
      if (!Object.keys(op.changes).length || (op.changes.name !== undefined && !op.changes.name.trim())) {
        throw fail('actor-update-invalid', op, 'A profile change must specify fields and cannot erase the name.');
      }
      for (const field of ['name', 'role', 'summary', 'currentDesire', 'speechGuidance']) {
        if (Object.hasOwn(op.changes, field)) target[field] = op.changes[field].trim();
      }
    } else if (op.kind === 'actor.recruitability') {
      target.capabilities = { ...target.capabilities, recruitable: op.recruitable };
    } else if (op.kind === 'actor.move') {
      target.locationId = op.locationId;
      target.areaId = op.areaId;
      if (op.presence !== undefined) target.presence = op.presence;
      const remainsInCurrentScene = target.presence === 'present'
        && target.locationId === session.locationState.currentLocationId
        && target.areaId === session.locationState.currentAreaId
        && session.scene.areaId === session.locationState.currentAreaId;
      if (op.enterScene && remainsInCurrentScene) {
        if (!session.scene.actorInstanceIds.includes(target.instanceId)) session.scene.actorInstanceIds.push(target.instanceId);
        session.scene.actorInteractionModes[target.instanceId]='present';
      } else if (!remainsInCurrentScene) {
        session.scene.actorInstanceIds = session.scene.actorInstanceIds.filter(id => id !== target.instanceId);
        delete session.scene.actorInteractionModes[target.instanceId];
      }
    } else {
      target.presence = op.finalState;
      session.scene.actorInstanceIds = session.scene.actorInstanceIds.filter(id => id !== target.instanceId);
      delete session.scene.actorInteractionModes[target.instanceId];
    }
  }

  function applyPlayerMove(session, op) {
    session.locationState.currentLocationId = op.locationId;
    session.locationState.currentAreaId = op.areaId;
    if (!session.locationState.discoveredLocationIds.includes(op.locationId)) session.locationState.discoveredLocationIds.push(op.locationId);
    if (op.areaId && !session.locationState.visitedAreaIds.includes(op.areaId)) session.locationState.visitedAreaIds.push(op.areaId);
    const discoveredAreaIds = new Set(session.locationState.discoveredAreaIds || []);
    if (op.areaId) discoveredAreaIds.add(op.areaId);
    const overlay = session.locationState.sessionAreaOverlays?.[op.areaId] || {};
    for (const exit of Array.isArray(overlay.exits) ? overlay.exits : []) {
      const exitId = String(typeof exit === 'string' ? exit : exit?.id || exit?.areaId || '').trim();
      if (exitId) discoveredAreaIds.add(exitId);
    }
    session.locationState.discoveredAreaIds = [...discoveredAreaIds];
    session.scene = { ...session.scene, areaId: op.areaId, actorInstanceIds: [], actorInteractionModes: {} };
    reconcileCurrentSceneEventProjection(session);
  }

  function applyQuest(session, op) {
    if (op.kind === 'quest.create') {
      if (session.quests.some(quest => quest.id === op.quest.id)) throw fail('quest-id-conflict', op, `Quest ${op.quest.id} already exists.`);
      session.quests.push(clone(op.quest));
      return;
    }
    const quest = session.quests.find(item => item.id === op.questId);
    if (!quest) throw fail('unknown-quest', op, `Unknown quest ${op.questId}.`);
    const transitions = { offered: ['active', 'declined'], active: ['completed', 'failed', 'abandoned'], completed: [], failed: [], declined: [], abandoned: [] };
    if (op.status !== undefined && op.status !== quest.status) {
      if (!transitions[quest.status]?.includes(op.status)) throw fail('invalid-quest-transition', op, `Quest cannot transition from ${quest.status} to ${op.status}.`);
      quest.status = op.status;
      if (op.status === 'completed' && op.rewardApplied === true) quest.rewardApplied = true;
      if (op.status === 'failed' && quest.currentStepId) {
        const failedStep = quest.steps.find(step => step.id === quest.currentStepId);
        if (failedStep) failedStep.status = 'failed';
      }
    }
    if (op.currentObjective) {
      if (op.currentStepId !== undefined && op.currentStepId !== op.currentObjective.id) {
        throw fail('quest-objective-conflict', op, 'currentStepId and currentObjective must refer to the same step.');
      }
      let step = quest.steps.find(item => item.id === op.currentObjective.id);
      if (step) {
        step.title = op.currentObjective.title;
        step.status = 'active';
      } else {
        step = { ...clone(op.currentObjective), status: 'active' };
        quest.steps.push(step);
      }
      quest.currentStepId = step.id;
    } else if (op.currentStepId !== undefined) {
      const step = quest.steps.find(item => item.id === op.currentStepId);
      if (!step) throw fail('unknown-quest-step', op, `Unknown quest step ${op.currentStepId}.`);
      quest.currentStepId = op.currentStepId;
      step.status = 'active';
    }
    if (op.tracked !== undefined) quest.tracked = op.tracked;
    for (const [stepIds, status] of [[op.completedStepIds || [], 'completed'], [op.skippedStepIds || [], 'skipped']]) {
      for (const stepId of stepIds) {
        const step = quest.steps.find(item => item.id === stepId);
        if (!step) throw fail('unknown-quest-step', op, `Unknown quest step ${stepId}.`);
        step.status = status;
      }
    }
    if (op.outcome !== undefined || op.journal !== undefined) {
      quest.data = {
        ...clone(quest.data || {}),
        ...(op.outcome !== undefined ? { outcome: clone(op.outcome) } : {}),
        ...(op.journal !== undefined ? { journal: clone(op.journal) } : {})
      };
    }
  }

  function applyRelationship(session, op) {
    if (!actor(session, op.toActorId)) throw fail('unknown-actor', op, `Unknown actor ${op.toActorId}.`);
    const source = npc(session, op.fromActorId);
    if (!source) throw fail('relationship-owner-unsupported', op, 'Relationship state must be owned by an actor instance.');
    const key = `${op.toActorId}:${op.dimension}`;
    const current = source.relationships[key] || 0;
    const validation = stateOps.validateRelationshipAdjustment(op, current);
    if (!validation.ok) throw fail(validation.errors[0].code, op, validation.errors[0].message);
    source.relationships[key] = current + op.delta;
  }

  function applyFact(session, op) {
    if (op.kind === 'fact.assert') {
      if (session.canon.facts.some(fact => fact.id === op.fact.id)) throw fail('fact-id-conflict', op, `Fact ${op.fact.id} already exists.`);
      session.canon.facts.push(clone(op.fact));
      return;
    }
    const fact = session.canon.facts.find(item => item.id === op.factId);
    if (!fact) throw fail('unknown-fact', op, `Unknown fact ${op.factId}.`);
    if (op.kind === 'fact.inform') {
      const present = id => {
        const person = actor(session, id);
        return id === session.player.id || (person?.instanceId === id && person.presence === 'present'
          && person.locationId === session.locationState.currentLocationId && person.areaId === session.locationState.currentAreaId
          && session.scene.actorInstanceIds.includes(id) && session.scene.actorInteractionModes?.[id] !== 'reachable');
      };
      if (fact.status === 'retracted' || !Array.isArray(fact.knownToActorIds)
        || !fact.knownToActorIds.includes(op.actorId) || op.actorId === op.listenerId
        || !present(op.actorId) || !present(op.listenerId) || actor(session, op.actorId)?.capabilities?.canSpeak === false) {
        throw fail('fact-inform-unavailable', op, 'A present speaker must know the current message and address a present listener.');
      }
      if (!fact.knownToActorIds.includes(op.listenerId)) fact.knownToActorIds.push(op.listenerId);
      return;
    }
    if (op.replacementFactId && !session.canon.facts.some(item => item.id === op.replacementFactId)) throw fail('unknown-replacement-fact', op, `Unknown replacement fact ${op.replacementFactId}.`);
    fact.status = 'retracted';
    if (op.replacementFactId) fact.replacedBy = op.replacementFactId;
  }

  function applyTime(session, op) {
    worldContinuity.applyWorldTime(session, op);
    session.canon.events.push({ id: `time:${op.opId}`, kind: 'time-advance', amount: op.amount, unit: op.unit, sourceOpId: op.opId });
  }

  function applyScene(session, op) {
    if (op.areaId !== session.locationState.currentAreaId) throw fail('scene-area-mismatch', op, 'Scene area must match the player current area.');
    const actorInteractionModes = op.actorInteractionModes && typeof op.actorInteractionModes === 'object' && !Array.isArray(op.actorInteractionModes)
      ? clone(op.actorInteractionModes)
      : Object.fromEntries(op.actorInstanceIds.map(id => [id, 'present']));
    for (const id of op.actorInstanceIds) {
      const target = npc(session, id);
      const mode = actorInteractionModes[id];
      if (!target || !['present', 'reachable'].includes(mode)) throw fail('invalid-scene-actor', op, `Actor ${id} has no valid scene interaction mode.`);
      if (mode === 'present' && (target.locationId !== session.locationState.currentLocationId || target.areaId !== op.areaId || target.presence !== 'present')) {
        throw fail('invalid-scene-actor', op, `Actor ${id} is not physically present in scene ${op.areaId}.`);
      }
      if (mode === 'reachable' && target.presence === 'destroyed') throw fail('invalid-scene-actor', op, `Actor ${id} cannot be reached.`);
    }
    const unexpectedModeId = Object.keys(actorInteractionModes).find(id => !op.actorInstanceIds.includes(id));
    if (unexpectedModeId) throw fail('invalid-scene-actor', op, `Interaction mode references non-scene actor ${unexpectedModeId}.`);
    session.scene = { ...session.scene, areaId: op.areaId, actorInstanceIds: [...op.actorInstanceIds], actorInteractionModes };
    reconcileCurrentSceneEventProjection(session);
  }

  function applySceneEventStart(session, op) {
    session.sceneEvents ||= [];
    if (session.sceneEvents.some(event => event.id === op.event.id)) {
      throw fail('scene-event-id-conflict', op, `SceneEvent ${op.event.id} already exists.`);
    }
    if (op.event.locationId !== session.locationState.currentLocationId) {
      throw fail('scene-event-location-mismatch', op, 'SceneEvent location must match the player current location.');
    }
    if (op.event.areaId !== session.locationState.currentAreaId || op.event.areaId !== session.scene.areaId) {
      throw fail('scene-event-area-mismatch', op, 'SceneEvent area must match the current scene area.');
    }
    session.sceneEvents.push(clone(op.event));
    reconcileCurrentSceneEventProjection(session);
  }

  function applySceneEventLifecycle(session, op) {
    const event = (session.sceneEvents || []).find(entry => entry.id === op.eventId);
    if (!event) throw fail('unknown-scene-event', op, `SceneEvent ${op.eventId} does not exist.`);
    if (event.status !== 'active') throw fail('scene-event-invalid-transition', op, `SceneEvent ${op.eventId} is not active.`);
    if (op.kind === 'scene-event.progress') {
      event.activeTurnCount += 1;
    } else {
      if (op.completedTurn < event.startedTurn) throw fail('scene-event-completed-turn-invalid', op, 'SceneEvent completion cannot predate start.');
      event.status = 'completed';
      event.completedTurn = op.completedTurn;
    }
    reconcileCurrentSceneEventProjection(session);
  }

  function applyEquipment(session, op) {
    const equipment = Array.isArray(session.player.equipment) ? session.player.equipment : [];
    if (op.kind === 'equipment.unequip') {
      const index = equipment.findIndex(entry => entry.stackId === op.stackId);
      if (index < 0) throw fail('equipment-not-equipped', op, `Inventory stack ${op.stackId} is not equipped.`);
      equipment.splice(index, 1);
      session.player.equipment = equipment;
      return;
    }
    const stack = session.player.inventory.find(item => item.stackId === op.stackId);
    if (!stack) throw fail('unknown-inventory-stack', op, `Unknown inventory stack ${op.stackId}.`);
    if (stack.equippable === false || stack.data?.equippable === false) throw fail('equipment-forbidden', op, `${stack.name} cannot be equipped.`);
    if (equipment.some(entry => entry.stackId === op.stackId)) throw fail('equipment-already-equipped', op, `${stack.name} is already equipped.`);
    equipment.push({ stackId: op.stackId, slotId: Object.hasOwn(op, 'slotId') ? op.slotId : null, equippedAt: op.equippedAt });
    session.player.equipment = equipment;
  }

  function applySettings(session, op) {
    if (op.settings.narrativeLanguage || op.settings.primaryDisplayLanguage) {
      session.narrative.records = session.narrative.records.map(record => sessionV2.stampNarrativeRecord(
        record, session.settings.narrativeLanguage || session.worldRef.narrativeLanguage, session.settings.subtitleLanguage || ''));
    }
    session.settings = { ...session.settings, ...clone(op.settings) };
  }

  function partyFollowOps(session, ops, transactionId) {
    const sorted = stateOps.sortStateOps(list(ops).filter(op => op && typeof op === 'object'));
    const move = [...sorted].reverse().find(op => op.kind === 'player.move');
    if (!move) return [];
    const existingMoves = new Set(sorted.filter(op => op.kind === 'actor.move').map(op => op.actorInstanceId));
    const priorDuties = new Map();
    for (const op of sorted.slice(0, sorted.indexOf(move))) {
      if (op.kind === 'actor.stay' && typeof op.staying === 'boolean') priorDuties.set(op.actorId, op.staying);
    }
    const memberIds = new Set(list(session.party?.memberActorIds));
    const moveKey = String(move.opId || transactionId || 'player-move');
    return list(session.actorInstances).filter(member => memberIds.has(member.instanceId)
      && !existingMoves.has(member.instanceId)
      && member.presence === 'present'
      && member.locationId === session.locationState.currentLocationId
      && member.areaId === session.locationState.currentAreaId
      && member.capabilities?.canMove !== false
      && !(priorDuties.has(member.instanceId) ? priorDuties.get(member.instanceId) : member.data?.partyDuty === 'stay'))
      .map(member => ({
        opId: `${moveKey}:party-follow:${member.instanceId}`,
        kind: 'actor.move', source: 'rule', reason: `${member.name} follows the Player movement.`, evidenceRefs: [],
        ...(move.actionOrder !== undefined ? { actionOrder: move.actionOrder } : {}),
        actorInstanceId: member.instanceId, locationId: move.locationId, areaId: move.areaId, presence: 'present'
      }));
  }

  function expandStateOps(inputSession, inputOps, { transactionId, checks = [], locationCatalog = [], inputOpIds } = {}) {
    if (!Array.isArray(inputOps)) return inputOps;
    const followOps = partyFollowOps(inputSession, inputOps, transactionId);
    const baseOps = [...clone(inputOps), ...followOps];
    const orderedEquipment = inputOps.some(op => op?.actionOrder !== undefined)
      && inputOps.some(op => op?.kind === 'equipment.equip' || op?.kind === 'equipment.unequip');
    if (!orderedEquipment) {
      const clampOps = resourceAuthority.equipmentResourceClampOps(inputSession, inputOps, transactionId);
      return [...baseOps, ...clampOps];
    }

    const originalIds = Array.isArray(inputOpIds) ? inputOpIds : Array.isArray(inputOps.inputOpIds)
      ? inputOps.inputOpIds : inputOps.map(op => op?.opId);
    const withInputIds = ops => {
      Object.defineProperty(ops, 'inputOpIds', { value: [...originalIds], enumerable: false });
      return ops;
    };
    if (!stateOps.validateStateOpBatch(baseOps).ok) return withInputIds(baseOps);
    const sorted = stateOps.sortStateOps(baseOps);
    const candidate = clone(inputSession);
    const derived = [];
    let index = 0;
    while (index < sorted.length) {
      const first = sorted[index];
      const timing = first.timing === 'end-of-turn' ? 'end' : 'action';
      const actionOrder = first.actionOrder ?? 0;
      const group = [];
      while (index < sorted.length
        && (sorted[index].timing === 'end-of-turn' ? 'end' : 'action') === timing
        && (sorted[index].actionOrder ?? 0) === actionOrder) {
        group.push(sorted[index++]);
      }
      const clampOps = resourceAuthority.equipmentResourceClampOps(candidate, group, transactionId)
        .map(op => ({ ...op, actionOrder }));
      derived.push(...clampOps);
      const actionSession = clone(candidate);
      try {
        for (const op of stateOps.sortStateOps([...group, ...clampOps])) {
          applyOne(candidate, op, { actionSession, checks, transactionId, locationCatalog });
        }
      } catch {
        // The actual reduction reports validation or application errors atomically.
        break;
      }
    }
    return withInputIds([...baseOps, ...derived]);
  }

  function applyParty(session, op) {
    const members = Array.isArray(session.party?.memberActorIds) ? [...session.party.memberActorIds] : [];
    const member = npc(session, op.actorInstanceId);
    if (!member) throw fail('party-actor-unknown', op, `Unknown Party Actor ${op.actorInstanceId}.`);
    const index = members.indexOf(op.actorInstanceId);
    if (op.kind === 'party.join') {
      if (member.capabilities?.recruitable !== true) throw fail('party-actor-not-recruitable', op, `${member.name} is not explicitly recruitable.`);
      if (['dead', 'destroyed', 'departed'].includes(member.presence)) throw fail('party-actor-unavailable', op, `${member.name} is unavailable.`);
      if (index >= 0) throw fail('party-already-member', op, `${member.name} is already in the Party.`);
      members.push(op.actorInstanceId);
    } else {
      if (index < 0) throw fail('party-not-member', op, `${member.name} is not in the Party.`);
      members.splice(index, 1);
    }
    session.party = { memberActorIds: members };
  }

  function applyTriggerCommit(session, op) {
    const state = session.triggerState || { firedTriggerIds: [], storage: {}, pendingStoryInstructions: [] };
    const fired = new Set(list(state.firedTriggerIds));
    if (op.firedTriggerId) fired.add(op.firedTriggerId);
    const storage = { ...(state.storage || {}) };
    list(op.storageWrites).forEach(write => {
      if (!components.storageKey(write.key)) throw fail('invalid-storage-key',op,'Invalid storage key.');
      storage[write.key] = clone(write.value);
    });
    const pending = list(state.pendingStoryInstructions);
    const pendingIds = new Set(pending.map(item => item.id));
    list(op.storyInstructions).forEach(item => { if (!pendingIds.has(item.id)) pending.push(clone(item)); });
    session.triggerState = { firedTriggerIds: [...fired].sort(), storage, pendingStoryInstructions: pending.slice(-24) };
  }

  function applyTriggerStoryConsume(session, op) {
    const state = session.triggerState || { firedTriggerIds: [], storage: {}, pendingStoryInstructions: [] };
    const ids = new Set(list(op.instructionIds));
    session.triggerState = { ...clone(state), pendingStoryInstructions: list(state.pendingStoryInstructions).filter(item => !ids.has(item.id)) };
  }

  function applyOne(session, op, context = {}) {
    if (op.kind === 'ability.use') {
      const matches = list(actor(session, op.actorId)?.abilities).filter(ability => ability?.id === op.abilityId);
      if (matches.length !== 1) throw fail('unknown-ability', op, 'Ability must belong to the acting entity.');
      if (op.usedTurn !== session.turn + 1) throw fail('invalid-ability-use-turn', op, 'Ability use must belong to the next mechanical turn.');
      const ability = matches[0];
      if (Number.isInteger(ability.lastUsedTurn) && (op.usedTurn < ability.lastUsedTurn || (Number.isInteger(ability.cooldown) && op.usedTurn - ability.lastUsedTurn < ability.cooldown))) throw fail('duplicate-ability-use', op, 'Ability already used at this turn or later.');
      ability.lastUsedTurn = op.usedTurn;
      if (op.costBinding) ability.costBinding = clone(op.costBinding);
      return;
    }
    if (op.kind === 'resource.adjust') return applyResource(session, op);
    if (op.kind === 'player.modify') return components.apply(session.player, op.changes);
    if (op.kind === 'combat.damage') return applyCombatDamage(session, op, context);
    if (op.kind === 'inventory.grant') return applyInventoryGrant(session, op);
    if (op.kind === 'inventory.adjust') return applyInventory(session, op);
    if (op.kind === 'controlled-item.transfer') return applyControlledItemTransfer(session, op);
    if (op.kind === 'object.create') return objectRuntime.applyObjectCreate(session, op);
    if (op.kind === 'object.update') return objectRuntime.applyObjectUpdate(session, op);
    if (op.kind === 'object.transfer') return objectRuntime.applyObjectTransfer(session, op);
    if (op.kind === 'location.create') return worldContinuity.applyLocationCreate(session, op, { locations: context.locationCatalog });
    if (op.kind === 'actor.learn') return worldContinuity.applyLearning(session, op);
    if (op.kind === 'actor.stay') return worldContinuity.applyPartyStay(session, op);
    if (op.kind === 'encounter.start') {
      session.encounter = encounterRuntime.createEncounter(session, op.encounter);
      return;
    }
    if (op.kind === 'encounter.advance') {
      session.encounter = encounterRuntime.advanceEncounter(context.actionSession, session.encounter, {
        actorId: op.actorId, actionToken: op.actionToken, transactionId: context.transactionId,
        ...(op.receipt !== undefined ? { receipt: op.receipt } : {}),
        ...(op.outcome !== undefined ? { outcome: op.outcome } : {}),
        candidateSession: session
      }).encounter;
      return;
    }
    if (op.kind === 'encounter.end') {
      session.encounter = encounterRuntime.finishEncounter(session.encounter, { outcome: op.outcome, transactionId: context.transactionId });
      return;
    }
    if (op.kind === 'status.add' || op.kind === 'status.remove') return applyStatus(session, op);
    if (op.kind.startsWith('actor.')) return applyActor(session, op);
    if (op.kind === 'player.move') return applyPlayerMove(session, op);
    if (op.kind.startsWith('quest.')) return applyQuest(session, op);
    if (op.kind === 'relationship.adjust') return applyRelationship(session, op);
    if (op.kind.startsWith('fact.')) return applyFact(session, op);
    if (op.kind === 'time.advance') return applyTime(session, op);
    if (op.kind === 'scene.set') return applyScene(session, op);
    if (op.kind === 'scene-event.start') return applySceneEventStart(session, op);
    if (op.kind === 'scene-event.progress' || op.kind === 'scene-event.complete') return applySceneEventLifecycle(session, op);
    if (op.kind === 'trigger.commit') return applyTriggerCommit(session, op);
    if (op.kind === 'trigger.story.consume') return applyTriggerStoryConsume(session, op);
    if (op.kind === 'settings.update') return applySettings(session, op);
    if (op.kind === 'party.join' || op.kind === 'party.leave') return applyParty(session, op);
    if (op.kind === 'equipment.equip' || op.kind === 'equipment.unequip') return applyEquipment(session, op);
    throw fail('unsupported-op', op, `Unsupported StateOp kind ${op.kind}.`);
  }

  function applyStateOps(inputSession, inputOps, { transactionId, timestamp, checks = [], locationCatalog = [], inputOpIds, expandDerivedOps = true } = {}) {
    const original = clone(inputSession);
    const inputValidation = sessionV2?.validateSessionV2?.(original);
    if (!inputValidation?.ok) return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: [], errors: inputValidation?.errors || [{ code: 'invalid-session' }] };
    if (typeof transactionId !== 'string' || !transactionId) return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: [], errors: [{ code: 'missing-transaction-id', message: 'transactionId is required.' }] };
    if (typeof timestamp !== 'string' || !timestamp) return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: [], errors: [{ code: 'missing-timestamp', message: 'timestamp is required.' }] };
    const priorTransaction = [...original.transactions.auditRecords].reverse().find(record => record?.transactionId === transactionId);
    const hasInputProvenance = !expandDerivedOps && (Array.isArray(inputOpIds) || Array.isArray(inputOps?.inputOpIds));
    const suppliedInputIds = hasInputProvenance
      ? (Array.isArray(inputOpIds) ? inputOpIds : inputOps.inputOpIds)
      : Array.isArray(inputOps) ? inputOps.map(op => op?.opId) : [];
    const normalizedInputIds = [...suppliedInputIds].sort();
    if (hasInputProvenance && (!Array.isArray(inputOps)
      || new Set(normalizedInputIds).size !== normalizedInputIds.length
      || normalizedInputIds.some(id => typeof id !== 'string' || !inputOps.some(op => op?.opId === id)))) {
      return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: [], errors: [{ code: 'input-op-provenance-invalid', message: 'Original operation IDs must identify distinct supplied operations.' }] };
    }
    if (priorTransaction && Array.isArray(priorTransaction.inputOpIds)) {
      const validation = stateOps.validateStateOpBatch(inputOps);
      if (!validation.ok) return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: [], errors: validation.errors };
      const priorById = new Map((priorTransaction.ops || []).map(op => [op.opId, op]));
      const suppliedById = new Map(inputOps.map(op => [op.opId, op]));
      const sameInput = same(priorTransaction.inputOpIds, normalizedInputIds)
        && normalizedInputIds.every(id => suppliedById.has(id))
        && inputOps.every(op => priorById.has(op.opId) && same(priorById.get(op.opId), op));
      if (!sameInput) return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: [], errors: [{ code: 'transaction-id-conflict', message: `Transaction ${transactionId} was already used for different ops.` }], baseRevision: original.revision, nextRevision: original.revision };
      return { ok: true, session: original, appliedOps: [], operationTransitions: [], skippedOps: clone(inputOps), errors: [], duplicateTransaction: true, baseRevision: original.revision, nextRevision: original.revision };
    }
    const ops = Array.isArray(inputOps)
      ? (expandDerivedOps ? expandStateOps(original, inputOps, { transactionId, checks, locationCatalog }) : clone(inputOps))
      : inputOps;
    const validation = stateOps.validateStateOpBatch(ops);
    if (!validation.ok) return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: [], errors: validation.errors };
    const requestedOps = stateOps.sortStateOps(ops);
    const requestedOpIds = requestedOps.map(op => op.opId);
    const orderedEquipment = requestedOps.some(op => op.actionOrder !== undefined)
      && requestedOps.some(op => op.kind === 'equipment.equip' || op.kind === 'equipment.unequip');
    if (orderedEquipment && hasInputProvenance) {
      const originals = inputOps.filter(op => normalizedInputIds.includes(op.opId));
      const expanded = expandStateOps(original, originals, { transactionId, checks, locationCatalog });
      if (!same(stateOps.sortStateOps(expanded), requestedOps)) {
        return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: [], errors: [{ code: 'input-op-provenance-invalid', message: 'Expanded operations do not match the supplied original operations.' }], baseRevision: original.revision, nextRevision: original.revision };
      }
    }
    if (priorTransaction) {
      const priorOpIds = [...(priorTransaction.opIds || [])];
      const priorOps = stateOps.sortStateOps(priorTransaction.ops || []);
      if (!same(priorOpIds, requestedOpIds) || !same(priorOps, requestedOps)) return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: [], errors: [{ code: 'transaction-id-conflict', message: `Transaction ${transactionId} was already used for different ops.` }], baseRevision: original.revision, nextRevision: original.revision };
      return { ok: true, session: original, appliedOps: [], operationTransitions: [], skippedOps: clone(ops), errors: [], duplicateTransaction: true, baseRevision: original.revision, nextRevision: original.revision };
    }
    const priorOps = new Map(original.transactions.auditRecords.flatMap(record => Array.isArray(record?.ops) ? record.ops : []).map(op => [op.opId, op]));
    const conflictingOp = ops.find(op => priorOps.has(op.opId) && !same(priorOps.get(op.opId), op));
    if (conflictingOp) return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: [], errors: [{ code: 'op-id-conflict', opId: conflictingOp.opId, message: `opId ${conflictingOp.opId} was already used for different content.` }], baseRevision: original.revision, nextRevision: original.revision };
    const alreadyApplied = new Set(original.transactions.appliedOpIds);
    const unverifiableOp = ops.find(op => alreadyApplied.has(op.opId) && !priorOps.has(op.opId));
    if (unverifiableOp) return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: [], errors: [{ code: 'op-id-unverifiable', opId: unverifiableOp.opId, message: `Applied opId ${unverifiableOp.opId} has no audit content to verify.` }], baseRevision: original.revision, nextRevision: original.revision };
    const skippedOps = ops.filter(op => alreadyApplied.has(op.opId));
    const pending = stateOps.sortStateOps(ops.filter(op => !alreadyApplied.has(op.opId)));
    if (!pending.length) return { ok: true, session: original, appliedOps: [], operationTransitions: [], skippedOps: clone(skippedOps), errors: [], baseRevision: original.revision, nextRevision: original.revision };
    const working = clone(original);
    try {
      const operationTransitions = [];
      let actionGroup = null;
      let actionSession = null;
      pending.forEach(op => {
        const nextGroup = `${op.timing === 'end-of-turn' ? 'end' : 'action'}:${op.actionOrder ?? 0}`;
        if (nextGroup !== actionGroup) {
          actionGroup = nextGroup;
          actionSession = clone(working);
        }
        const before = operationState(working, op);
        try {
          applyOne(working, op, { actionSession, checks, transactionId, locationCatalog });
        } catch (error) {
          if (error && !error.opId) error.opId = op.opId;
          throw error;
        }
        operationTransitions.push(operationTransition(before, working, op));
      });
      if (working.encounter?.status === 'active' && pending.some(op => op.timing === 'end-of-turn')) {
        // Round-end effects can invalidate the permission selected before the
        // lifecycle. Align it only after those effects, leaving action previews
        // untouched until their encounter.advance receipt has been written.
        working.encounter = encounterRuntime.syncEncounter(working, working.encounter).encounter;
      }
      working.revision = original.revision + 1;
      working.updatedAt = timestamp;
      working.transactions.lastTransactionId = transactionId;
      working.transactions.appliedOpIds.push(...pending.map(op => op.opId));
      working.transactions.auditRecords.push({
        transactionId, baseRevision: original.revision, nextRevision: working.revision, timestamp,
        opIds: requestedOpIds, ops: clone(requestedOps), ...(orderedEquipment ? { inputOpIds: normalizedInputIds } : {})
      });
      const finalValidation = sessionV2.validateSessionV2(working);
      if (!finalValidation.ok) throw Object.assign(fail('invalid-result-session', null, 'Applied batch produced an invalid Session v2.'), { validation: finalValidation });
      return { ok: true, session: working, appliedOps: clone(pending), operationTransitions: clone(operationTransitions), skippedOps: clone(skippedOps), errors: [], baseRevision: original.revision, nextRevision: working.revision };
    } catch (error) {
      return { ok: false, session: original, appliedOps: [], operationTransitions: [], skippedOps: clone(skippedOps), errors: [{ code: error.code || 'apply-failed', opId: error.opId || null, message: error.message, ...(error.validation ? { validation: error.validation } : {}) }], baseRevision: original.revision, nextRevision: original.revision };
    }
  }

  return Object.freeze({ applyStateOps, expandStateOps, partyFollowOps });
});
