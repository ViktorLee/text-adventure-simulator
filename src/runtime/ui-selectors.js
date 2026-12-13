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
      coverUrl: text(source?.coverUrl), map: isV2(session) ? { ...(source?.map || {}), locations: [...list(source?.map?.locations), ...list(session?.locationState?.sessionLocations)] } : source?.map || {}
    };
  }

  function settings(session) {
    const source = session?.settings || {};
    return {
      uiLanguage: text(source.uiLanguage, 'zh-CN'),
      narrativeLanguage: text(source.narrativeLanguage, world(session).narrativeLanguage),
      experienceFocus: text(source.experienceFocus, 'balanced'),
      gameIntensity: text(source.gameIntensity, 'standard'),
      contentRating: text(source.contentRating, 'mature'),
      subtitleLanguage: text(source.subtitleLanguage),
      ...(source.primaryDisplayLanguage ? { primaryDisplayLanguage: text(source.primaryDisplayLanguage) } : {}),
      ...(typeof source.bilingualSubtitles === 'boolean' ? { bilingualSubtitles: source.bilingualSubtitles } : {}),
      readingUnitsOffset: Number.isInteger(source.readingUnitsOffset)
        ? Math.min(4, Math.max(-2, source.readingUnitsOffset))
        : 0,
      livingWorld: source.livingWorld === true,
      editable: isV2(session)
    };
  }

  function player(session) {
    return session?.player || null;
  }

  function actorId(actor) {
    return text(actor?.instanceId || actor?.id);
  }

  function healthAuthority(character) {
    const resources = Array.isArray(character?.resources) ? character.resources : [];
    const matches = resources.filter(resource => resource?.resourceRole === 'health');
    if (matches.length !== 1) return null;
    const resource = matches[0];
    if (!Number.isFinite(resource?.current)) return null;
    if (resource.min !== undefined && (typeof resource.min !== 'number' || resource.min > 0)) return null;
    return resource;
  }

  function mortalityState(character) {
    const statuses = Array.isArray(character?.statuses) ? character.statuses : [];
    const hasStatus = id => statuses.some(status => status && typeof status === 'object' && status.id === id);
    if (hasStatus('dead') || character?.presence === 'dead' || character?.presence === 'destroyed') return 'dead';
    if (hasStatus('dying')) return 'dying';
    const health = healthAuthority(character);
    if (!health) return 'unknown';
    if (health.current === 0) return 'dying';
    if (health.current > 0) return 'alive';
    return 'unknown';
  }

  function sceneCharacters(session) {
    if (!isV2(session)) return list(session?.scene?.characters);
    const ids = new Set(list(session?.scene?.actorInstanceIds));
    const partyIds = new Set(list(session?.party?.memberActorIds));
    const modes = session?.scene?.actorInteractionModes || {};
    return list(session?.actorInstances)
      .filter(actor => {
        if (!ids.has(actor.instanceId) || partyIds.has(actor.instanceId)) return false;
        const mode = modes[actor.instanceId] || 'present';
        if (mode === 'reachable') return actor.presence !== 'destroyed';
        return mode === 'present'
          && actor.presence === 'present'
          && actor.locationId === session.locationState?.currentLocationId
          && actor.areaId === session.locationState?.currentAreaId;
      })
      .map(actor => ({ ...actor, interactionMode: modes[actor.instanceId] || 'present' }));
  }

  function visibleCharacters(session) {
    return [player(session), ...sceneCharacters(session)].filter(Boolean);
  }

  function partyMembers(session) {
    if (!isV2(session)) return list(session?.party?.members);
    const ids = new Set(list(session?.party?.memberActorIds));
    return list(session?.actorInstances).filter(actor => ids.has(actor.instanceId)).map(actor => ({
      ...actor,
      partyPresence: actor.presence === 'present'
        && actor.locationId === session.locationState?.currentLocationId
        && actor.areaId === session.locationState?.currentAreaId ? 'present' : 'away'
    }));
  }

  function findCharacter(session, id) {
    return visibleCharacters(session).find(character => actorId(character) === id || character.templateId === id || character.entityId === id) || null;
  }

  function dialogueSpeaker(session, block) {
    if (block?.type !== 'dialogue') return null;
    const speakerInstanceId = text(block.speakerInstanceId || block.speakerId);
    if (!speakerInstanceId) return null;
    if (!isV2(session)) return findCharacter(session, speakerInstanceId);
    return visibleCharacters(session).find(character => actorId(character) === speakerInstanceId)
      || partyMembers(session).find(character => actorId(character) === speakerInstanceId) || null;
  }

  function currentArea(session) {
    if (isV2(session)) {
      const areaId = text(session?.locationState?.currentAreaId || session?.scene?.areaId);
      const locationId = text(session?.locationState?.currentLocationId);
      const overlay = session?.locationState?.sessionAreaOverlays?.[areaId] || {};
      return {
        id: areaId, areaId, locationId,
        name: areaId ? text(overlay.name) : '',
        locationName: text(overlay.locationName, locationId),
        summary: text(overlay.summary), exits: list(overlay.exits),
        imageUrl: text(overlay.imageUrl), imageFocus: overlay.imageFocus
      };
    }
    const location = session?.currentLocation || {};
    const areaId = text(location.areaId);
    return {
      id: areaId, areaId, locationId: text(location.id),
      name: areaId ? text(location.areaName || location.name) : '', locationName: text(location.name),
      summary: areaId ? text(location.summary) : '', exits: areaId ? list(location.exits) : [],
      imageUrl: text(location.imageUrl), imageFocus: location.imageFocus
    };
  }

  function locationHierarchy(session, locationId = '') {
    const worldMap = world(session).map || {};
    const id = text(locationId || (isV2(session) ? session?.locationState?.currentLocationId : session?.currentLocation?.id));
    const location = list(worldMap.locations).find(entry => entry.id === id) || {};
    const region = list(worldMap.regions).find(entry => entry.id === location.region || entry.name === location.region) || {};
    const realm = list(worldMap.realms).find(entry => entry.id === region.realm || entry.name === region.realm) || {};
    return { realm: text(realm.name || region.realm || location.realm), region: text(region.name || location.region), location: text(location.name || id), locationId: id, area: currentArea(session) };
  }

  function quests(session) {
    if (isV2(session)) return list(session?.quests).map(quest => {
      const steps = list(quest.steps);
      const current = steps.find(step => step.id === quest.currentStepId && step.status === 'active');
      const data = quest.data || {};
      return {
        id: quest.id, templateId: quest.templateId, title: quest.title, status: quest.status,
        mainObjective: text(data.questStatement || quest.mainObjective), tracked: quest.tracked,
        ...(quest.status === 'active' && current ? { currentStepId: current.id } : {}),
        steps: steps.filter(step => step.status === 'completed' || quest.status === 'active' && step.id === current?.id).map(step => ({ id: step.id, title: step.title, status: step.status })),
        rewardApplied: quest.rewardApplied, source: quest.source,
        data: { ...(data.questStatement ? { questStatement: data.questStatement } : {}),
          ...(data.questSource ? { questSource: data.questSource } : {}),
          ...(data.outcome ? { outcome: JSON.parse(JSON.stringify(data.outcome)) } : {}),
          ...(quest.status === 'completed' && data.journal ? { journal: JSON.parse(JSON.stringify(data.journal)) } : {}) }
      };
    });
    return session?.objective ? [{
      id: text(session.objective.id), title: text(session.objective.title), status: text(session.objective.status, 'active'),
      currentStepId: 'current', steps: [{ id: 'current', title: text(session.objective.currentStep || session.objective.title), status: 'active' }],
      source: text(session.objective.source, 'session')
    }] : [];
  }

  function offeredQuests(session) {
    return quests(session).filter(quest => quest.status === 'offered');
  }

  function trackedQuests(session) {
    const trackedStatuses = new Set(['active', 'completed', 'failed', 'abandoned']);
    return quests(session).filter(quest => trackedStatuses.has(quest.status));
  }

  function activeQuest(session) {
    return quests(session).find(quest => quest.status === 'active' && quest.tracked !== false) || null;
  }

  function currentQuestStep(quest) {
    if (!quest) return '';
    return text(list(quest.steps).find(step => step.id === quest.currentStepId)?.title
      || list(quest.steps).find(step => step.status === 'active')?.title
      || quest.mainObjective
      || quest.currentStep);
  }

  function narrativeRecords(session) {
    return list(session?.narrative?.records);
  }

  function turn(session) {
    if (!isV2(session)) return Math.max(0, Number(session?.turn) || 0);
    return narrativeRecords(session).reduce((latest, record) => Math.max(latest, Number(record?.turn) || 0), 0);
  }

  function questPresentation(session, quest = {}, template = {}) {
    const data = { ...(template.data || {}), ...(quest.data || {}) };
    const initialDescription = text(data.questStatement || quest.description || quest.summary || quest.mainObjective || template.description || template.mainObjective);
    const currentStep = quest.status === 'active'
      ? list(quest.steps).find(step => step.id === quest.currentStepId && step.status === 'active')
        || list(quest.steps).find(step => step.status === 'active')
      : null;
    let currentObjective = text(currentStep?.title);
    let objectives = currentObjective ? [{ text: currentObjective, status: 'active' }] : [];
    if (!currentObjective && quest.status === 'active' && text(data.questLocation)) {
      const destination = text(data.questLocation);
      currentObjective = destination;
      objectives = [{ kind: 'travel', destination, destinationId: text(data.questLocationId), status: 'active' }];
    } else if (!currentObjective && quest.status === 'active') {
      currentObjective = text(quest.mainObjective || template.mainObjective);
      if (currentObjective) objectives = [{ text: currentObjective, status: 'active' }];
    }
    return {
      initialDescription, currentObjective, objectives,
      outcome: data.outcome || null,
      journal: quest.status === 'completed' ? data.journal || null : null
    };
  }

  function narrativePresentation(session, block) {
    const settings = session?.settings || {};
    const sourceLanguage = text(block?.sourceLanguage || settings.narrativeLanguage);
    const translationLanguage = text(block?.translationLanguage ?? settings.subtitleLanguage);
    const primary = text(settings.primaryDisplayLanguage || settings.narrativeLanguage);
    const original = text(block?.text);
    const translated = text(block?.subtitleText);
    const translatedFirst = primary === translationLanguage && primary !== sourceLanguage && Boolean(translated);
    const missingTranslation = Boolean(primary && primary !== sourceLanguage && !translatedFirst);
    const secondaryLanguage = primary === sourceLanguage ? translationLanguage : sourceLanguage;
    const secondary = translatedFirst ? original : translated;
    const enabled = settings.bilingualSubtitles !== false && secondaryLanguage && secondaryLanguage !== primary;
    return {
      ...block, sourceLanguage, translationLanguage, originalText: original,
      text: translatedFirst ? translated : original,
      subtitleText: enabled && !missingTranslation && secondary !== (translatedFirst ? translated : original) ? secondary : '',
      subtitleDisplayLanguage: secondaryLanguage,
      ...(missingTranslation ? { pendingTranslationLanguage: primary } : {})
    };
  }

  function view(session) {
    if (!session) return null;
    return Object.freeze({
      id: sessionId(session), formatVersion: Number(session.formatVersion) || 0, revision: revision(session),
      world: world(session), settings: settings(session), player: player(session), party: partyMembers(session),
      characters: visibleCharacters(session), area: currentArea(session), hierarchy: locationHierarchy(session), quests: quests(session),
      activeQuest: activeQuest(session), relationships: isV2(session) ? relationships.projectForPlayer(session) : [],
      records: narrativeRecords(session), turn: turn(session)
    });
  }

  return Object.freeze({
    activeQuest, actorId, currentArea, currentQuestStep, dialogueSpeaker, findCharacter, isV2, locationHierarchy, mortalityState, questPresentation, narrativePresentation, narrativeRecords,
    offeredQuests, partyMembers, player, quests, revision, sceneCharacters, sessionId, settings, trackedQuests, turn, view, visibleCharacters, world
  });
});
