(function attachSettlementProjector(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) {
    root.TextAdventureSettlementProjector = runtime;
    root.TextAdventureLocationHistory = runtime;
  }
})(typeof globalThis === 'object' ? globalThis : this, function createSettlementProjector() {
  'use strict';
  const clone = value => JSON.parse(JSON.stringify(value));
  const actor = (session, id) => id === session.player.id || id === 'player' ? session.player : session.actorInstances.find(item => item.instanceId === id);
  const quantity = (session, op) => session.player.inventory.filter(item => item.itemTemplateId === op.itemTemplateId && (!op.stackId || item.stackId === op.stackId)).reduce((sum, item) => sum + item.quantity, 0);
  const relationship = (session, op) => actor(session, op.fromActorId)?.relationships?.[`${op.toActorId}:${op.dimension}`] || 0;

  function projectSettlements(oldSession, newSession, appliedOps) {
    return clone(appliedOps).map(op => {
      const base = { id: `settlement:${op.opId}`, opId: op.opId, kind: settlementKind(op.kind), sourceKind: op.kind, reason: op.reason, heading: op.reason || settlementKind(op.kind) };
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
      if (op.kind === 'player.move') {
        const before = { locationId: oldSession.locationState.currentLocationId, areaId: oldSession.locationState.currentAreaId };
        const after = { locationId: newSession.locationState.currentLocationId, areaId: newSession.locationState.currentAreaId };
        const established = !before.locationId;
        const locationChanged = Boolean(before.locationId && before.locationId !== after.locationId);
        const areaChanged = Boolean(!locationChanged && before.locationId === after.locationId && before.areaId !== after.areaId);
        return {
          ...base,
          kind: established ? 'location-established' : locationChanged ? 'location-changed' : areaChanged ? 'area-update' : 'location-update',
          heading: established ? 'Current location established' : locationChanged ? 'Location changed' : areaChanged ? 'Area changed' : 'Location updated',
          locationId: after.locationId,
          areaId: after.areaId,
          before,
          after,
          established, locationChanged, areaChanged
        };
      }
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

  function settlementKind(kind) {
    return {
      'resource.adjust': 'resource',
      'inventory.adjust': 'inventory',
      'status.add': 'status',
      'status.remove': 'status',
      'player.move': 'location',
      'actor.move': 'actor',
      'actor.spawn': 'actor',
      'actor.despawn': 'actor',
      'quest.create': 'quest',
      'quest.update': 'quest',
      'relationship.adjust': 'relationship',
      'fact.assert': 'fact',
      'fact.retract': 'fact',
      'time.advance': 'time',
      'scene.set': 'scene'
    }[kind] || 'system';
  }

  function locationVisits(session) {
    return Array.isArray(session?.canon?.events) ? session.canon.events.filter(event => event?.kind === 'location-visit') : [];
  }

  function projectVisit(oldSession, newSession, appliedOps, { turn = 0, transactionId = '', timestamp = '' } = {}) {
    const move = (Array.isArray(appliedOps) ? appliedOps : []).find(op => op?.kind === 'player.move');
    if (!move) return null;
    const locationId = String(newSession?.locationState?.currentLocationId || move.locationId || '').trim();
    const areaId = String(newSession?.locationState?.currentAreaId || move.areaId || '').trim();
    if (!locationId) return null;
    const previousLocationId = String(oldSession?.locationState?.currentLocationId || '').trim();
    const visits = locationVisits(oldSession);
    const firstVisit = !visits.some(event => event.locationId === locationId);
    const visitType = !visits.length ? 'start' : !previousLocationId ? 'start' : previousLocationId === locationId ? 'area-change' : firstVisit ? 'arrival' : 'revisit';
    if (visitType === 'area-change') return null;
    const stopIndex = visits.length + 1;
    return {
      id: `location-visit:${transactionId || move.opId}`, kind: 'location-visit',
      turn: Math.max(0, Number(turn) || 0), sequence: stopIndex, stopIndex,
      locationId, arrivalAreaId: areaId, previousLocationId: previousLocationId || null,
      visitType, firstVisit, createdAt: String(timestamp || new Date().toISOString()),
      sourceOpId: String(move.opId || ''), historyIncomplete: false
    };
  }

  function appendVisit(session, visit) {
    if (!visit) return session;
    session.canon = session.canon || { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] };
    const events = Array.isArray(session.canon.events) ? session.canon.events : [];
    if (!events.some(event => event.id === visit.id)) session.canon.events = [...events, clone(visit)];
    return session;
  }

  function migrateVisitHistory(session, { migrationRevision = 'location-history-v1', now = '' } = {}) {
    if (!session?.canon) return session;
    session.migration = session.migration || { fromVersion: null, warnings: [], conflicts: [] };
    session.migration.locationHistory = session.migration.locationHistory || { revision: migrationRevision, audit: [], historyIncomplete: false };
    if (session.migration.locationHistory.audit.some(entry => entry.revision === migrationRevision)) return session;
    if (locationVisits(session).length) {
      session.migration.locationHistory.audit.push({ revision: migrationRevision, action: 'preserved-existing-history', createdAt: String(now || new Date().toISOString()), source: 'runtime' });
      return session;
    }
    const locationId = String(session.locationState?.currentLocationId || '').trim();
    if (!locationId) return session;
    appendVisit(session, {
      id: 'location-visit:migrated-current', kind: 'location-visit', turn: null, sequence: 1, stopIndex: 1,
      locationId, arrivalAreaId: String(session.locationState?.currentAreaId || '').trim(), previousLocationId: null,
      visitType: 'migrated-current', firstVisit: null, createdAt: String(now || new Date().toISOString()), sourceOpId: null, historyIncomplete: true, source: 'migration'
    });
    session.migration.locationHistory.historyIncomplete = true;
    session.migration.locationHistory.audit.push({ revision: migrationRevision, action: 'created-incomplete-current-location-history', createdAt: String(now || new Date().toISOString()), source: 'runtime' });
    return session;
  }

  return Object.freeze({ appendVisit, locationVisits, migrateVisitHistory, projectSettlements, projectVisit });
});
