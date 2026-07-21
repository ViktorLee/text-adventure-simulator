(function attachUiSelectors(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./relationship-runtime.js') : root?.TextAdventureRelationships
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureUiSelectors = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createUiSelectors(relationships) {
  'use strict';

  const list = value => Array.isArray(value) ? value.filter(Boolean) : [];
  const text = (value, fallback = '') => String(value ?? '').trim() || fallback;
  const isV2 = session => session?.format === 'tas-session' && session?.formatVersion === 2 && typeof session.sessionId === 'string';

  function sessionId(session) {
    return text(isV2(session) ? session.sessionId : session?.id);
  }

  function revision(session) {
    return Math.max(0, Number(isV2(session) ? session?.revision : session?.gm?.revision) || 0);
  }

  function world(session) {
    const source = isV2(session) ? session?.worldRef : session?.world;
    return {
      id: text(source?.id), key: text(source?.key || source?.id), title: text(source?.title),
      version: text(source?.version), hash: text(source?.hash),
      sourceLanguage: text(source?.sourceLanguage || source?.language, 'und'),
      narrativeLanguage: text(source?.narrativeLanguage || session?.settings?.narrativeLanguage, 'zh-CN'),
      coverUrl: text(source?.coverUrl), map: source?.map || {}
    };
  }

  function settings(session) {
    const source = session?.settings || {};
    return {
      uiLanguage: text(source.uiLanguage, 'zh-CN'),
      narrativeLanguage: text(source.narrativeLanguage, world(session).narrativeLanguage),
      experienceFocus: text(source.experienceFocus, 'balanced'),
      gameIntensity: text(source.gameIntensity, 'standard'),
      editable: isV2(session)
    };
  }

  function player(session) {
    return session?.player || null;
  }

  function actorId(actor) {
    return text(actor?.instanceId || actor?.id);
  }

  function sceneCharacters(session) {
    if (!isV2(session)) return list(session?.scene?.characters);
    const ids = new Set(list(session?.scene?.actorInstanceIds));
    return list(session?.actorInstances).filter(actor => ids.has(actor.instanceId) && actor.presence === 'present');
  }

  function visibleCharacters(session) {
    return [player(session), ...sceneCharacters(session)].filter(Boolean);
  }

  function findCharacter(session, id) {
    return visibleCharacters(session).find(character => actorId(character) === id || character.templateId === id || character.entityId === id) || null;
  }

  function currentArea(session) {
    if (isV2(session)) {
      const areaId = text(session?.locationState?.currentAreaId || session?.scene?.areaId);
      const locationId = text(session?.locationState?.currentLocationId);
      const overlay = session?.locationState?.sessionAreaOverlays?.[areaId] || {};
      return {
        id: areaId, areaId, locationId,
        name: text(overlay.name, areaId || locationId),
        locationName: text(overlay.locationName, locationId),
        summary: text(overlay.summary), exits: list(overlay.exits),
        imageUrl: text(overlay.imageUrl), imageFocus: overlay.imageFocus
      };
    }
    const location = session?.currentLocation || {};
    return {
      id: text(location.areaId || location.id), areaId: text(location.areaId), locationId: text(location.id),
      name: text(location.areaName || location.name), locationName: text(location.name),
      summary: text(location.summary), exits: list(location.exits),
      imageUrl: text(location.imageUrl), imageFocus: location.imageFocus
    };
  }

  function quests(session) {
    if (isV2(session)) return list(session?.quests);
    return session?.objective ? [{
      id: text(session.objective.id), title: text(session.objective.title), status: text(session.objective.status, 'active'),
      currentStepId: 'current', steps: [{ id: 'current', title: text(session.objective.currentStep || session.objective.title), status: 'active' }],
      source: text(session.objective.source, 'session')
    }] : [];
  }

  function activeQuest(session) {
    return quests(session).find(quest => quest.status === 'active') || null;
  }

  function currentQuestStep(quest) {
    if (!quest) return '';
    return text(list(quest.steps).find(step => step.id === quest.currentStepId)?.title
      || list(quest.steps).find(step => step.status === 'active')?.title
      || quest.currentStep || quest.title);
  }

  function narrativeRecords(session) {
    return list(session?.narrative?.records);
  }

  function turn(session) {
    if (!isV2(session)) return Math.max(0, Number(session?.turn) || 0);
    return narrativeRecords(session).reduce((latest, record) => Math.max(latest, Number(record?.turn) || 0), 0);
  }

  function view(session) {
    if (!session) return null;
    return Object.freeze({
      id: sessionId(session), formatVersion: Number(session.formatVersion) || 0, revision: revision(session),
      world: world(session), settings: settings(session), player: player(session),
      characters: visibleCharacters(session), area: currentArea(session), quests: quests(session),
      activeQuest: activeQuest(session), relationships: isV2(session) ? relationships.projectForPlayer(session) : [],
      records: narrativeRecords(session), turn: turn(session)
    });
  }

  return Object.freeze({
    activeQuest, actorId, currentArea, currentQuestStep, findCharacter, isV2, narrativeRecords,
    player, quests, revision, sceneCharacters, sessionId, settings, turn, view, visibleCharacters, world
  });
});
