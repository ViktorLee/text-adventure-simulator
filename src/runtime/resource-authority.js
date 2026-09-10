(function attachResourceAuthority(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureResourceAuthority = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createResourceAuthorityRuntime() {
  'use strict';

  const list = value => Array.isArray(value) ? value : [];
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));

  function resourceMinimum(resource) {
    if (resource?.resourceRole === 'health') return 0;
    return typeof resource?.min === 'number' && Number.isFinite(resource.min) ? resource.min : -Infinity;
  }

  function canonicalItemModifiers(item, player = {}) {
    const data = item?.data || item || {};
    const variants = list(data.legacyVariants);
    const legacy = Array.isArray(data.effects)
      ? data.effects
      : variants.length === 1 && Array.isArray(variants[0]?.effects) ? variants[0].effects : [];
    const bonuses = list(data.bonuses);
    const known = new Set([...list(player.skills), ...list(player.attributes), ...list(player.resources)].map(entry => String(entry?.id || '')));
    const normalized = [...legacy, ...bonuses].flatMap(effect => {
      if (!effect || typeof effect !== 'object' || Array.isArray(effect)) return [];
      const kind = String(effect.type || (effect.skillId ? 'skill' : effect.attributeId ? 'attribute' : '')).trim().toLowerCase();
      const targetId = String(effect.variable || effect.skillId || effect.attributeId || '').trim();
      const value = Number(effect.value ?? effect.modifier);
      if (!Number.isFinite(value)) return [];
      if (kind === 'stat') return ['damage', 'armor'].includes(targetId) ? [{ kind, stat: targetId, value }] : [];
      if (!['skill', 'attribute', 'resource'].includes(kind) || !targetId || !known.has(targetId)) return [];
      return [{ kind, targetId, value }];
    });
    const seen = new Set();
    return normalized.filter(modifier => {
      const key = JSON.stringify(modifier);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function equippedEffects(session, equipment = session?.player?.equipment) {
    const player = session?.player || {};
    return list(equipment).flatMap(entry => {
      const stack = list(player.inventory).find(item => item.stackId === entry?.stackId);
      if (!stack) return [];
      return canonicalItemModifiers(stack, player).map(effect => ({
        ...effect,
        slotId: entry.slotId,
        stackId: entry.stackId,
        itemName: stack.name
      }));
    });
  }

  function effectiveResourceMax(session, actorId, resourceOrId, equipment = session?.player?.equipment) {
    const playerId = String(session?.player?.id || 'player');
    const requestedActorId = String(actorId || playerId);
    const isPlayer = requestedActorId === playerId || requestedActorId === 'player';
    const owner = isPlayer ? session?.player : list(session?.actorInstances).find(actor => actor?.instanceId === requestedActorId);
    const resource = typeof resourceOrId === 'object'
      ? resourceOrId
      : list(owner?.resources).find(entry => entry?.id === resourceOrId);
    if (!resource || typeof resource.max !== 'number' || !Number.isFinite(resource.max)) return Infinity;
    if (!isPlayer) return Math.max(resourceMinimum(resource), resource.max);
    const bonus = equippedEffects(session, equipment)
      .filter(modifier => modifier.kind === 'resource' && modifier.targetId === resource.id)
      .reduce((total, modifier) => total + modifier.value, 0);
    return Math.max(resourceMinimum(resource), resource.max + bonus);
  }

  function projectEquipment(session, ops) {
    const equipment = clone(list(session?.player?.equipment));
    for (const op of list(ops)) {
      if (op?.kind === 'equipment.unequip') {
        const index = equipment.findIndex(entry => entry.stackId === op.stackId);
        if (index >= 0) equipment.splice(index, 1);
      } else if (op?.kind === 'equipment.equip' && !equipment.some(entry => entry.stackId === op.stackId)) {
        equipment.push({ stackId: op.stackId, slotId: Object.hasOwn(op, 'slotId') ? op.slotId : null, equippedAt: op.equippedAt });
      }
    }
    return equipment;
  }

  function equipmentResourceClampOps(session, ops, transactionId) {
    const equipmentOps = list(ops).filter(op => op?.kind === 'equipment.equip' || op?.kind === 'equipment.unequip');
    if (!equipmentOps.length) return [];
    const equipment = projectEquipment(session, ops);
    const existingIds = new Set(list(ops).map(op => op?.opId));
    const derivationKey = equipmentOps.map(op => String(op.opId || '')).filter(Boolean).join('|') || String(transactionId || 'derived-equipment');
    return list(session?.player?.resources).flatMap(resource => {
      if (!Number.isFinite(resource?.current)) return [];
      const maximum = effectiveResourceMax(session, session.player.id, resource, equipment);
      if (!Number.isFinite(maximum) || resource.current <= maximum) return [];
      const delta = maximum - resource.current;
      const alreadyExpanded = list(ops).some(op => op?.kind === 'resource.adjust'
        && op?.clamp === true
        && op?.actorId === session.player.id
        && op?.resourceId === resource.id
        && Number(op?.delta) === delta);
      if (alreadyExpanded) return [];
      const baseId = `${derivationKey}:resource-max-clamp:${resource.id}`;
      let opId = baseId;
      let suffix = 2;
      while (existingIds.has(opId)) opId = `${baseId}:${suffix++}`;
      existingIds.add(opId);
      return [{
        opId,
        kind: 'resource.adjust',
        source: 'rule',
        reason: `Clamp ${resource.name || resource.id} to its effective maximum after Equipment changed.`,
        evidenceRefs: [],
        actorId: session.player.id,
        resourceId: resource.id,
        delta,
        clamp: true
      }];
    });
  }

  return Object.freeze({ resourceMinimum, canonicalItemModifiers, equippedEffects, effectiveResourceMax, projectEquipment, equipmentResourceClampOps });
});
