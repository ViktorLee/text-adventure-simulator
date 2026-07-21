(function attachSettlementProjector(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureSettlementProjector = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createSettlementProjector() {
  'use strict';
  const clone = value => JSON.parse(JSON.stringify(value));
  const actor = (session, id) => id === session.player.id || id === 'player' ? session.player : session.actorInstances.find(item => item.instanceId === id);
  const quantity = (session, op) => session.player.inventory.filter(item => item.itemTemplateId === op.itemTemplateId && (!op.stackId || item.stackId === op.stackId)).reduce((sum, item) => sum + item.quantity, 0);
  const relationship = (session, op) => actor(session, op.fromActorId)?.relationships?.[`${op.toActorId}:${op.dimension}`] || 0;

  function projectSettlements(oldSession, newSession, appliedOps) {
    return clone(appliedOps).map(op => {
      const base = { id: `settlement:${op.opId}`, opId: op.opId, kind: op.kind, reason: op.reason };
      if (op.kind === 'resource.adjust') {
        const before = actor(oldSession, op.actorId)?.resources.find(item => item.id === op.resourceId)?.current;
        const after = actor(newSession, op.actorId)?.resources.find(item => item.id === op.resourceId)?.current;
        return { ...base, actorId: op.actorId, resourceId: op.resourceId, before, after, delta: after - before };
      }
      if (op.kind === 'inventory.adjust') {
        const before = quantity(oldSession, op), after = quantity(newSession, op);
        return { ...base, actorId: op.actorId, itemTemplateId: op.itemTemplateId, before, after, delta: after - before };
      }
      if (op.kind === 'status.add' || op.kind === 'status.remove') {
        const statusId = op.status?.id || op.statusId;
        return { ...base, actorId: op.actorId, statusId, before: Boolean(actor(oldSession, op.actorId)?.statuses.some(item => item.id === statusId)), after: Boolean(actor(newSession, op.actorId)?.statuses.some(item => item.id === statusId)) };
      }
      if (op.kind.startsWith('actor.')) {
        const actorId = op.instance?.instanceId || op.actorInstanceId;
        const before = actor(oldSession, actorId), after = actor(newSession, actorId);
        return { ...base, actorId, before: before ? { presence: before.presence, locationId: before.locationId, areaId: before.areaId } : null, after: after ? { presence: after.presence, locationId: after.locationId, areaId: after.areaId } : null };
      }
      if (op.kind === 'player.move') return { ...base, before: { locationId: oldSession.locationState.currentLocationId, areaId: oldSession.locationState.currentAreaId }, after: { locationId: newSession.locationState.currentLocationId, areaId: newSession.locationState.currentAreaId } };
      if (op.kind.startsWith('quest.')) {
        const questId = op.quest?.id || op.questId;
        const before = oldSession.quests.find(item => item.id === questId), after = newSession.quests.find(item => item.id === questId);
        return { ...base, questId, before: before?.status || null, after: after?.status || null };
      }
      if (op.kind === 'relationship.adjust') {
        const before = relationship(oldSession, op), after = relationship(newSession, op);
        return { ...base, fromActorId: op.fromActorId, toActorId: op.toActorId, dimension: op.dimension, before, after, delta: after - before };
      }
      if (op.kind.startsWith('fact.')) {
        const factId = op.fact?.id || op.factId;
        return { ...base, factId, before: oldSession.canon.facts.find(item => item.id === factId)?.status || null, after: newSession.canon.facts.find(item => item.id === factId)?.status || null };
      }
      if (op.kind === 'time.advance') return { ...base, amount: op.amount, unit: op.unit, eventId: `time:${op.opId}` };
      if (op.kind === 'scene.set') return { ...base, before: { areaId: oldSession.scene.areaId, actorInstanceIds: [...oldSession.scene.actorInstanceIds] }, after: { areaId: newSession.scene.areaId, actorInstanceIds: [...newSession.scene.actorInstanceIds] } };
      return base;
    });
  }

  return Object.freeze({ projectSettlements });
});
