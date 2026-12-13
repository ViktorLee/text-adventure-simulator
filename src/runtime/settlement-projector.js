(function attachSettlementProjector(root, factory) {
  const runtime = factory(typeof module === 'object' && module.exports ? require('./object-runtime.js') : root?.TextAdventureObjectRuntime);
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) {
    root.TextAdventureSettlementProjector = runtime;
    root.TextAdventureLocationHistory = runtime;
  }
})(typeof globalThis === 'object' ? globalThis : this, function createSettlementProjector(objects) {
  'use strict';
  const clone = value => JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const actor = (session, id) => id === session?.player?.id || id === 'player'
    ? session?.player
    : list(session?.actorInstances).find(item => item.instanceId === id);
  const quantity = (session, op) => session.player.inventory.filter(item => item.itemTemplateId === op.itemTemplateId && (!op.stackId || item.stackId === op.stackId)).reduce((sum, item) => sum + item.quantity, 0);
  const controlledQuantity = (session, op) => Number(actor(session, op.sourceActorId)?.controlledItems?.[op.controlledItemId]?.quantity || 0);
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
  const canonicalActor = (session, actorId) => {
    const found = actor(session, actorId);
    const name = String(found?.name || '').trim();
    const id = String(actorId || '').trim();
    return id && name ? { id, name } : null;
  };
  const healthTransition = (oldSession, newSession, actorId, resourceId) => {
    const before = list(canonicalActor(oldSession, actorId) ? actor(oldSession, actorId)?.resources : [])
      .find(resource => resource.id === resourceId)?.current;
    const after = list(canonicalActor(newSession, actorId) ? actor(newSession, actorId)?.resources : [])
      .find(resource => resource.id === resourceId)?.current;
    return Number.isFinite(before) && Number.isFinite(after)
      ? { resourceId: String(resourceId), before, after }
      : null;
  };
  const statusId = op => String(op?.status?.id || op?.statusId || '').trim();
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

  function projectSettlements(oldSession, newSession, appliedOps, { locale = newSession?.settings?.uiLanguage, transitions } = {}) {
    const applied = list(appliedOps);
    const transitionEvidence = transitions === undefined ? null : new Map(list(transitions).map(transition => [transition?.opId, transition]));
    const transitionFor = op => transitionEvidence ? transitionEvidence.get(op?.opId) : null;
    const healthFromTransition = transition => {
      const source = transition && Number.isFinite(transition.before) && Number.isFinite(transition.after)
        ? transition
        : transition?.health;
      if (!source || !Number.isFinite(source.before) || !Number.isFinite(source.after)) return null;
      return {
        resourceId: String(source.resourceId || transition.resourceId || ''), before: source.before, after: source.after,
        ...(Number.isFinite(source.max) ? { max: source.max } : {})
      };
    };
    const healthEvidenceFor = (actorId, resourceId = '') => {
      if (!transitionEvidence) return null;
      const entries = [...transitionEvidence.values()].filter(transition => (
        transition?.actorId === actorId || transition?.targetActorId === actorId
      ) && (!resourceId || transition.resourceId === resourceId || transition.health?.resourceId === resourceId));
      return [...entries].reverse().map(healthFromTransition).find(Boolean) || null;
    };
    const formalDeathActors = new Set(applied
      .filter(op => (
        op?.kind === 'actor.despawn'
        && op.finalState === 'dead'
        && !isPlayer(newSession, op.actorInstanceId)
      ) || (
        op?.kind === 'status.add'
        && statusId(op) === 'dead'
        && isPlayer(newSession, op.actorId)
      ))
      .map(op => op.kind === 'actor.despawn' ? op.actorInstanceId : op.actorId));
    const tracked = applied.some(op => op.kind.startsWith('object.'));
    const inventory = session => new Map(objects.projectObjects(session).filter(row => row.owner.kind === 'player').map(row => [row.objectId, row]));
    const oldItems = tracked && inventory(oldSession), newItems = tracked && inventory(newSession);
    const seenObjects = new Set();
    const shownChanges=new Set();
    return applied.map((op, index) => {
      const base = { id: `settlement:${settlementKind(op.kind)}:${index + 1}`, kind: settlementKind(op.kind) };
      if (op.kind==='player.modify') {
        const changes=[];
        for (const change of op.changes) {
          if (change.trait && !shownChanges.has(change.trait.id)) {
            const owns = s=>s.player.traits.some(t=>t.id===change.trait.id || t.name===change.trait.name);
            if (owns(oldSession)!==owns(newSession)) changes.push((owns(newSession)?'+ ':'− ')+change.trait.name);
            shownChanges.add(change.trait.id);
          }
          for (const field of ['attributes','skills']) for (const item of change[field]) {
            const key=field+':'+item.name;
            if (shownChanges.has(key)) continue;
            shownChanges.add(key);
            const read=s=>{const v=s.player[field].find(e=>e.name===item.name); return v?.level ?? v?.value ?? v?.modifier ?? 0;};
            if (read(oldSession)!==read(newSession)) changes.push(item.name+' '+read(oldSession)+' → '+read(newSession));
          }
        }
        return changes.length ? {...base,heading:localized(locale,'Character','角色变化'),text:changes.join(' · ')} : null;
      }
      const combatBase = { ...base, id: `settlement:combat:${index + 1}`, kind: 'combat' };
      if (op.kind === 'combat.damage') {
        const attacker = canonicalActor(newSession, op.attackerId) || canonicalActor(oldSession, op.attackerId);
        const target = canonicalActor(newSession, op.targetActorId) || canonicalActor(oldSession, op.targetActorId);
        const transition = transitionFor(op);
        if (transitionEvidence && !transition) return null;
        const amount = transitionEvidence
          ? Number.isFinite(transition?.appliedDamage)
            ? transition.appliedDamage
            : Number.isFinite(transition?.before) && Number.isFinite(transition?.after)
              ? Math.max(0, transition.before - transition.after)
              : null
          : op.amount;
        if (!attacker || !target || !Number.isFinite(amount) || amount < 0 || (!transitionEvidence && (!Number.isInteger(op.amount) || op.amount <= 0))) return null;
        const health = transitionEvidence ? healthFromTransition(transition) : healthTransition(oldSession, newSession, op.targetActorId, op.resourceId);
        if (transitionEvidence && !health) return null;
        const healthText = health ? ` ${localized(locale, `Health: ${health.before} → ${health.after}.`, `生命：${health.before} → ${health.after}。`)}` : '';
        return {
          ...combatBase,
          heading: localized(locale, `Combat · ${attacker.name} → ${target.name}`, `战斗 · ${attacker.name} → ${target.name}`),
          text: localized(locale, `${attacker.name} dealt ${amount} damage to ${target.name}.${healthText}`, `${attacker.name}对${target.name}造成${amount}点伤害。${health ? `生命：${health.before} → ${health.after}。` : ''}`),
          attacker,
          target,
          amount,
          damage: amount,
          ...(health ? { health } : {})
        };
      }
      if (op.kind === 'actor.despawn' && op.finalState === 'dead' && !isPlayer(newSession, op.actorInstanceId)) {
        const target = canonicalActor(newSession, op.actorInstanceId) || canonicalActor(oldSession, op.actorInstanceId);
        if (transitionEvidence && (!transitionFor(op)?.after || transitionFor(op).after.presence !== 'dead')) return null;
        if (!target) return null;
        return {
          ...combatBase,
          heading: localized(locale, 'Combat · Death', '战斗 · 死亡'),
          text: localized(locale, `${target.name} died.`, `${target.name}死亡。`),
          target,
          formalDeath: true,
          deathType: 'npc'
        };
      }
      if (op.kind === 'resource.adjust') {
        const oldResource = list(actor(oldSession, op.actorId)?.resources).find(entry => entry.id === op.resourceId);
        const newResource = list(actor(newSession, op.actorId)?.resources).find(entry => entry.id === op.resourceId);
        const player = isPlayer(newSession, op.actorId);
        if (!player && (newResource?.resourceRole !== 'health'
          || !list(newSession.scene?.actorInstanceIds).includes(op.actorId))) return null;
        const label = newResource?.name || oldResource?.name;
        const name = player ? label : actorName(newSession, op.actorId) + ' · ' + label;
        if (!name) return null;
        const transition = transitionFor(op);
        if (transitionEvidence && (!transition || !Number.isFinite(transition.before) || !Number.isFinite(transition.after))) return null;
        const before = transitionEvidence ? transition.before : oldResource?.current;
        const after = transitionEvidence ? transition.after : newResource?.current;
        return { ...base, heading: localized(locale, `Resource · ${name}`, `资源 · ${name}`), text: `${before} → ${after}`, before, after, delta: after - before };
      }
      if (op.kind.startsWith('object.')) {
        const source = op.object?.objectId || op.objectId;
        const split = objects.legacyObjectId('split', source, op.opId);
        const id = newItems.has(split) ? split : source;
        if (seenObjects.has(id)) return null;
        seenObjects.add(id);
        const prior = oldItems.get(id), current = newItems.get(id);
        const before = prior?.quantity || 0, after = current?.quantity || 0;
        const name = current?.name || prior?.name;
        if (!name) return null;
        const heading = localized(locale, 'Inventory · ' + name, '物品 · ' + name);
        if (before !== after) return { ...base, heading, text: before + ' → ' + after, before, after, delta: after - before };
        if (prior.name !== current.name) return { ...base, heading, text: prior.name + ' → ' + current.name };
        if (prior.data.description !== current.data.description) return { ...base, heading, text: current.data.description || localized(locale, 'Description updated', '描述已更新') };
        return null;
      }
      if (op.kind === 'inventory.adjust' || op.kind === 'inventory.grant') {
        if (!isPlayer(newSession, op.actorId)) return null;
        const name = item(newSession, op)?.name || item(oldSession, op)?.name;
        if (!name) return null;
        const before = quantity(oldSession, op), after = quantity(newSession, op);
        return { ...base, heading: localized(locale, `Inventory · ${name}`, `物品 · ${name}`), text: `${before} → ${after}`, before, after, delta: after - before };
      }
      if (op.kind === 'controlled-item.transfer') {
        const source = canonicalActor(newSession, op.sourceActorId) || canonicalActor(oldSession, op.sourceActorId);
        const name = actor(newSession, op.sourceActorId)?.controlledItems?.[op.controlledItemId]?.name
          || actor(oldSession, op.sourceActorId)?.controlledItems?.[op.controlledItemId]?.name
          || op.itemTemplateId;
        if (!source || !name) return null;
        const sourceBefore = controlledQuantity(oldSession, op), sourceAfter = controlledQuantity(newSession, op);
        const destinationBefore = quantity(oldSession, op), destinationAfter = quantity(newSession, op);
        return {
          ...base,
          heading: localized(locale, `Inventory · ${name}`, `物品 · ${name}`),
          text: localized(locale, `${source.name} transferred ${op.quantity} ${name} to the player.`, `${source.name}将${op.quantity}件${name}转给了玩家。`),
          source,
          sourceActorId: op.sourceActorId,
          controlledItemId: op.controlledItemId,
          itemTemplateId: op.itemTemplateId,
          quantity: op.quantity,
          before: sourceBefore,
          after: sourceAfter,
          sourceBefore,
          sourceAfter,
          destinationBefore,
          destinationAfter
        };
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
      if (op.kind === 'party.join' || op.kind === 'party.leave') {
        const member = canonicalActor(newSession, op.actorInstanceId) || canonicalActor(oldSession, op.actorInstanceId);
        if (!member) return null;
        const joined = op.kind === 'party.join';
        return {
          ...base,
          heading: localized(locale, `Party · ${member.name}`, `队伍 · ${member.name}`),
          text: joined
            ? localized(locale, `${member.name} joined the Party.`, `${member.name}加入了队伍。`)
            : localized(locale, `${member.name} left the Party.`, `${member.name}离开了队伍。`),
          actor: member,
          joined
        };
      }
      if (op.kind === 'status.add' || op.kind === 'status.remove') {
        const appliedStatusId = statusId(op);
        const owner = canonicalActor(newSession, op.actorId) || canonicalActor(oldSession, op.actorId);
        const transition = transitionFor(op);
        if (transitionEvidence && (!transition || transition.actorId !== op.actorId)) return null;
        if (appliedStatusId === 'dying' && op.kind === 'status.remove') {
          if (formalDeathActors.has(op.actorId)) return null;
          if (transitionEvidence && !(transition.before === true && transition.after === false)) return null;
          const healthResourceId = status(newSession, op.actorId, appliedStatusId)?.data?.healthResourceId || status(oldSession, op.actorId, appliedStatusId)?.data?.healthResourceId;
          const health = transitionEvidence
            ? healthEvidenceFor(op.actorId, healthResourceId)
            : healthTransition(oldSession, newSession, op.actorId, healthResourceId);
          if (!health || !(health.after > 0)) return null;
          return {
            ...combatBase,
            heading: localized(locale, 'Combat · Recovery', '战斗 · 恢复'),
            text: localized(locale, `${owner?.name || 'Actor'} recovered from dying.`, `${owner?.name || '角色'}从濒死状态恢复。`),
            target: owner,
            recoveredFromDying: true,
            health
          };
        }
        if (appliedStatusId === 'dying' && op.kind === 'status.add') {
          if (!owner) return null;
          if (transitionEvidence && !(transition.before === false && transition.after === true)) return null;
          return {
            ...combatBase,
            heading: localized(locale, 'Combat · Dying', '战斗 · 濒死'),
            text: localized(locale, `${owner.name} is dying.`, `${owner.name}进入濒死状态。`),
            target: owner,
            enteredDying: true
          };
        }
        if (appliedStatusId === 'dead' && op.kind === 'status.add' && isPlayer(newSession, op.actorId)) {
          if (!owner) return null;
          if (transitionEvidence && !(transition.before === false && transition.after === true)) return null;
          return {
            ...combatBase,
            heading: localized(locale, 'Combat · Death', '战斗 · 死亡'),
            text: localized(locale, `${owner.name} died.`, `${owner.name}死亡。`),
            target: owner,
            formalDeath: true,
            deathType: 'player'
          };
        }
        const name = op.status?.name || status(newSession, op.actorId, appliedStatusId)?.name || status(oldSession, op.actorId, appliedStatusId)?.name;
        const ownerName = owner?.name || actorName(newSession, op.actorId) || actorName(oldSession, op.actorId);
        if (!name || !ownerName) return null;
        const before = transitionEvidence ? transition.before === true : Boolean(status(oldSession, op.actorId, appliedStatusId));
        const after = transitionEvidence ? transition.after === true : Boolean(status(newSession, op.actorId, appliedStatusId));
        return {
          ...base,
          heading: localized(locale, `Status · ${name}`, `状态 · ${name}`),
          text: after
            ? localized(locale, `${ownerName} gained this status.`, `${ownerName}获得了该状态。`)
            : localized(locale, `${ownerName} lost this status.`, `${ownerName}失去了该状态。`),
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
        return {
          ...base,
          heading: localized(locale, `Quest · ${title}`, `任务 · ${title}`),
          text: `${statusLabel(before, locale) || '—'} → ${statusLabel(after, locale) || '—'}`,
          before,
          after,
          quest: afterQuest || beforeQuest
        };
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
      'player.modify': 'status',
      'inventory.adjust': 'inventory',
      'inventory.grant': 'inventory',
      'object.create': 'inventory',
      'object.update': 'inventory',
      'object.transfer': 'inventory',
      'controlled-item.transfer': 'inventory',
      'equipment.equip': 'equipment',
      'equipment.unequip': 'equipment',
      'party.join': 'party',
      'party.leave': 'party',
      'combat.damage': 'combat',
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
      'fact.inform': 'fact',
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
