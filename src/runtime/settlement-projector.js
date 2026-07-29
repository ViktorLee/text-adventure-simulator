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
  const list = value => Array.isArray(value) ? value : [];
  const actor = (session, id) => id === session.player.id || id === 'player' ? session.player : session.actorInstances.find(item => item.instanceId === id);
  const quantity = (session, op) => session.player.inventory.filter(item => item.itemTemplateId === op.itemTemplateId && (!op.stackId || item.stackId === op.stackId)).reduce((sum, item) => sum + item.quantity, 0);
  const relationship = (session, op) => actor(session, op.fromActorId)?.relationships?.[`${op.toActorId}:${op.dimension}`] || 0;
  const isPlayer = (session, id) => id === 'player' || id === session?.player?.id;
  const localized = (locale, english, chinese) => String(locale || '').toLowerCase().startsWith('zh') ? chinese : english;
  const humanize = value => {
    const suffix = String(value || '').split(':').at(-1);
    return suffix.replace(/[-_]+/g, ' ').replace(/\b\w/g, character => character.toUpperCase()).trim();
  };
  const item = (session, op) => list(session?.player?.inventory).find(entry => (
    op.stackId ? entry.stackId === op.stackId : entry.itemTemplateId === op.itemTemplateId
  ));
  const status = (session, actorId, statusId) => list(actor(session, actorId)?.statuses).find(entry => entry.id === statusId);
  const quest = (session, questId) => list(session?.quests).find(entry => entry.id === questId);
  const actorName = (session, actorId) => actor(session, actorId)?.name || '';
  const statusLabel = (value, locale) => ({
    offered: localized(locale, 'Offered', '已提供'),
    active: localized(locale, 'Active', '进行中'),
    completed: localized(locale, 'Completed', '已完成'),
    failed: localized(locale, 'Failed', '失败')
  }[value] || humanize(value));
  const relationshipLabel = (dimension, locale) => ({
    trust: localized(locale, 'Trust', '信任'),
    affinity: localized(locale, 'Affinity', '亲近'),
    fear: localized(locale, 'Fear', '畏惧'),
    respect: localized(locale, 'Respect', '尊重')
  }[dimension] || humanize(dimension));

  function projectSettlements(oldSession, newSession, appliedOps, { locale = newSession?.settings?.uiLanguage } = {}) {
    return clone(list(appliedOps)).map((op, index) => {
      const base = { id: `settlement:${settlementKind(op.kind)}:${index + 1}`, kind: settlementKind(op.kind) };
      if (op.kind === 'resource.adjust') {
        if (!isPlayer(newSession, op.actorId)) return null;
        const oldResource = list(actor(oldSession, op.actorId)?.resources).find(entry => entry.id === op.resourceId);
        const newResource = list(actor(newSession, op.actorId)?.resources).find(entry => entry.id === op.resourceId);
        const name = newResource?.name || oldResource?.name;
        if (!name) return null;
        const before = oldResource?.current, after = newResource?.current;
        return { ...base, heading: localized(locale, `Resource · ${name}`, `资源 · ${name}`), text: `${before} → ${after}`, before, after, delta: after - before };
      }
      if (op.kind === 'inventory.adjust') {
        if (!isPlayer(newSession, op.actorId)) return null;
        const name = item(newSession, op)?.name || item(oldSession, op)?.name;
        if (!name) return null;
        const before = quantity(oldSession, op), after = quantity(newSession, op);
        return { ...base, heading: localized(locale, `Inventory · ${name}`, `物品 · ${name}`), text: `${before} → ${after}`, before, after, delta: after - before };
      }
      if (op.kind === 'equipment.equip' || op.kind === 'equipment.unequip') {
        if (!isPlayer(newSession, op.actorId || 'player')) return null;
        const name = item(newSession, op)?.name || item(oldSession, op)?.name;
        if (!name) return null;
        const equipped = op.kind === 'equipment.equip';
        return {
          ...base,
          heading: localized(locale, `Equipment · ${name}`, `装备 · ${name}`),
          text: equipped
            ? localized(locale, `Equipped${op.slotId ? ` · ${op.slotId}` : ''}`, `已装备${op.slotId ? ` · ${op.slotId}` : ''}`)
            : localized(locale, 'Unequipped', '已卸下')
        };
      }
      if (op.kind === 'status.add' || op.kind === 'status.remove') {
        const statusId = op.status?.id || op.statusId;
        const name = op.status?.name || status(newSession, op.actorId, statusId)?.name || status(oldSession, op.actorId, statusId)?.name;
        const owner = actorName(newSession, op.actorId) || actorName(oldSession, op.actorId);
        if (!name || !owner) return null;
        const before = Boolean(status(oldSession, op.actorId, statusId));
        const after = Boolean(status(newSession, op.actorId, statusId));
        return {
          ...base,
          heading: localized(locale, `Status · ${name}`, `状态 · ${name}`),
          text: after
            ? localized(locale, `${owner} gained this status.`, `${owner}获得了该状态。`)
            : localized(locale, `${owner} lost this status.`, `${owner}失去了该状态。`),
          before,
          after
        };
      }
      if (op.kind === 'player.move') {
        const before = { locationId: oldSession.locationState.currentLocationId, areaId: oldSession.locationState.currentAreaId };
        const after = { locationId: newSession.locationState.currentLocationId, areaId: newSession.locationState.currentAreaId };
        const established = !before.locationId;
        const locationChanged = Boolean(before.locationId && before.locationId !== after.locationId);
        const areaChanged = Boolean(!locationChanged && before.locationId === after.locationId && before.areaId !== after.areaId);
        const openingConfirmed = op.source === 'story-start' && !established && !locationChanged && !areaChanged;
        if (!established && !locationChanged && !areaChanged && !openingConfirmed) return null;
        return {
          ...base,
          kind: established
            ? 'location-established'
            : locationChanged
              ? 'location-changed'
              : areaChanged
                ? 'area-update'
                : 'location-confirmed',
          heading: established
            ? localized(locale, 'Current location established', '已确定当前位置')
            : locationChanged
              ? localized(locale, 'Location changed', '地点已变更')
              : areaChanged
                ? localized(locale, 'Area changed', '区域已变更')
                : localized(locale, 'Starting location confirmed', '开场位置已确认'),
          locationId: after.locationId,
          areaId: after.areaId,
          before,
          after,
          established, locationChanged, areaChanged
        };
      }
      if (op.kind.startsWith('quest.')) {
        const questId = op.quest?.id || op.questId;
        const beforeQuest = quest(oldSession, questId), afterQuest = quest(newSession, questId);
        const title = afterQuest?.title || beforeQuest?.title;
        if (!title) return null;
        const before = beforeQuest?.status || null, after = afterQuest?.status || null;
        return { ...base, heading: localized(locale, `Quest · ${title}`, `任务 · ${title}`), text: `${statusLabel(before, locale) || '—'} → ${statusLabel(after, locale) || '—'}`, before, after };
      }
      if (op.kind === 'relationship.adjust') {
        const fromName = actorName(newSession, op.fromActorId) || actorName(oldSession, op.fromActorId);
        const toName = actorName(newSession, op.toActorId) || actorName(oldSession, op.toActorId);
        const dimension = relationshipLabel(op.dimension, locale);
        if (!fromName || !toName || !dimension) return null;
        const before = relationship(oldSession, op), after = relationship(newSession, op);
        return { ...base, heading: localized(locale, `Relationship · ${dimension}`, `关系 · ${dimension}`), text: `${fromName} → ${toName}: ${before} → ${after}`, before, after, delta: after - before };
      }
      return null;
    }).filter(Boolean);
  }

  function settlementKind(kind) {
    return {
      'resource.adjust': 'resource',
      'inventory.adjust': 'inventory',
      'equipment.equip': 'equipment',
      'equipment.unequip': 'equipment',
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
    if (move.source !== 'story-start' && previousLocationId && previousLocationId === locationId) return null;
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
    const createdAt = String(session.createdAt || now || new Date().toISOString());
    const migrated = session.migration.fromVersion !== null && session.migration.fromVersion !== undefined;
    const missingPastHistory = list(session.narrative?.records).some(record => Math.max(0, Number(record?.turn) || 0) > 0);
    if (migrated || missingPastHistory) {
      const source = migrated ? 'migration' : 'runtime';
      appendVisit(session, {
        id: migrated ? 'location-visit:migrated-current' : 'location-visit:backfilled-current', kind: 'location-visit', turn: null, sequence: 1, stopIndex: 1,
        locationId, arrivalAreaId: String(session.locationState?.currentAreaId || '').trim(), previousLocationId: null,
        visitType: 'migrated-current', firstVisit: null, createdAt, sourceOpId: null, historyIncomplete: true, source
      });
      session.migration.locationHistory.historyIncomplete = true;
      session.migration.locationHistory.audit.push({ revision: migrationRevision, action: 'created-incomplete-current-location-history', createdAt: String(now || createdAt), source });
      return session;
    }
    appendVisit(session, {
      id: 'location-visit:initial', kind: 'location-visit', turn: 0, sequence: 1, stopIndex: 1,
      locationId, arrivalAreaId: String(session.locationState?.currentAreaId || '').trim(), previousLocationId: null,
      visitType: 'start', firstVisit: true, createdAt, sourceOpId: null, historyIncomplete: false, source: 'story-start'
    });
    session.migration.locationHistory.historyIncomplete = false;
    session.migration.locationHistory.audit.push({ revision: migrationRevision, action: 'created-initial-location-history', createdAt: String(now || createdAt), source: 'runtime' });
    return session;
  }

  return Object.freeze({ appendVisit, locationVisits, migrateVisitHistory, projectSettlements, projectVisit });
});
