(function attachStoryStartCompiler(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./contract-runtime.js') : root?.TextAdventureContracts,
    typeof module === 'object' && module.exports ? require('./state-ops.js') : root?.TextAdventureStateOps,
    typeof module === 'object' && module.exports ? require('./state-reducer.js') : root?.TextAdventureStateReducer,
    typeof module === 'object' && module.exports ? require('./settlement-projector.js') : root?.TextAdventureSettlementProjector,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/story-start-ir.schema.json') : root?.TextAdventureRuntimeSchemas?.storyStartIr,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/turn-intent.schema.json') : root?.TextAdventureRuntimeSchemas?.turnIntent,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/turn-resolution.schema.json') : root?.TextAdventureRuntimeSchemas?.turnResolution,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/state-op.schema.json') : root?.TextAdventureRuntimeSchemas?.stateOp,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/session-v2.schema.json') : root?.TextAdventureRuntimeSchemas?.sessionV2,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/scene-event.schema.json') : root?.TextAdventureRuntimeSchemas?.sceneEvent
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureStoryStartCompiler = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createStoryStartCompiler(contracts, stateOps, reducer, projector, storyStartSchema, intentSchema, resolutionSchema, stateOpSchema, sessionSchema, sceneEventSchema) {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const unique = values => [...new Set(values.filter(Boolean).map(String))];
  const safeId = value => String(value).normalize('NFKC').replace(/[^\p{L}\p{N}._:-]+/gu, '-');
  const diagnostic = (code, severity, message, sourceRefs = []) => ({ code, severity, message, sourceRefs: unique(sourceRefs), blocksPlayable: severity === 'blocking' });
  const sourceOp = (opId, kind, fields, reason, evidenceRefs) => ({ opId, kind, source: 'story-start', reason, evidenceRefs: unique(evidenceRefs), ...fields });
  const stableHash = value => {
    let hash = 2166136261;
    for (const character of String(value)) {
      hash ^= character.codePointAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  };

  function normalizeParticipant(entry, sourceRef) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    const declaredKind = String(entry.participantKind || entry.kind || '').trim().toLocaleLowerCase('en');
    if ((declaredKind && declaredKind !== 'individual') || entry.mentionedOnly === true || entry.background === true) return null;
    return {
      actorTemplateId: String(entry.actorTemplateId || ''),
      presence: entry.presence || 'required',
      entryMode: entry.entryMode || (entry.presence === 'forbidden' ? 'offstage' : 'already-present'),
      sourceRefs: unique(entry.sourceRefs?.length ? entry.sourceRefs : [sourceRef])
    };
  }

  function normalizeOpeningRequirement(entry, sourceRef) {
    const value = typeof entry === 'string'
      ? { text: entry }
      : entry && typeof entry === 'object' && !Array.isArray(entry) ? entry : null;
    if (!value) return null;
    const result = {};
    const ref = [value.ref, value.actorTemplateId, value.templateId, value.id]
      .map(candidate => candidate === undefined || candidate === null ? '' : String(candidate).trim())
      .find(Boolean);
    if (ref) result.ref = ref;
    for (const key of ['ref', 'name', 'label', 'role', 'summary', 'reason', 'text', 'group']) {
      if (value[key] === undefined || value[key] === null) continue;
      const normalized = String(value[key]).trim();
      if (normalized) result[key] = normalized;
    }
    const refs = unique([
      ...list(value.sourceRefs),
      value.sourceRef,
      sourceRef
    ]);
    if (refs.length) result.sourceRefs = refs;
    return Object.keys(result).length ? result : null;
  }

  function compileStoryStartIR(input = {}, context = {}) {
    const sourceRef = String(list(input.sourceRefs)[0] || input.id || input.name || 'story-start:unknown');
    const locationCandidates = list(input.locations).map(entry => typeof entry === 'string' ? { id: entry } : clone(entry)).filter(entry => entry && typeof entry === 'object');
    const areaCandidates = list(input.locationAreas).map(entry => {
      const candidate = typeof entry === 'string' ? { id: entry } : clone(entry);
      if (!candidate || typeof candidate !== 'object') return candidate;
      const explicitOwner = candidate.locationId || candidate.parentLocationId;
      const hierarchyOwner = locationCandidates.find(location => list(location.areas).some(area => (typeof area === 'string' ? area : area?.id) === candidate.id))?.id;
      const locationId = explicitOwner || hierarchyOwner || (locationCandidates.length === 1 ? locationCandidates[0].id : '');
      return locationId ? { ...candidate, locationId } : candidate;
    }).filter(entry => entry && typeof entry === 'object');
    const legalAreas = location => {
      const embedded = list(location?.areas).map(area => typeof area === 'string' ? { id: area, locationId: location.id } : { ...clone(area), locationId: area.locationId || location.id });
      const candidates = [...areaCandidates.filter(area => area.locationId === location?.id), ...embedded];
      return [...new Map(candidates.filter(area => area.id).map(area => [String(area.id), area])).values()];
    };
    const requestedLocationId = String(input.startLocationId || input.locationId || '');
    const requestedLocation = locationCandidates.find(entry => entry.id === requestedLocationId);
    const requestedAreaId = String(input.startAreaId || '');
    const legalPairs = locationCandidates.flatMap(location => {
      const areas = legalAreas(location);
      if (areas.length) return areas.map(area => ({ location, area }));
      return list(location.areas).length === 0 ? [{ location, area: {} }] : [];
    });
    let selectedPair = null;
    if (requestedLocationId) {
      selectedPair = legalPairs.find(pair => pair.location.id === requestedLocationId
        && (!requestedAreaId || pair.area.id === requestedAreaId)) || null;
    } else if (requestedAreaId) {
      const areaMatches = legalPairs.filter(pair => pair.area.id === requestedAreaId);
      if (areaMatches.length === 1) selectedPair = areaMatches[0];
    } else if (context.selectionKey && legalPairs.length) {
      const canonicalPairs = [...legalPairs].sort((left, right) => (
        `${left.location.id}\u0000${left.area.id || ''}`.localeCompare(`${right.location.id}\u0000${right.area.id || ''}`, 'en')
      ));
      const candidateSignature = canonicalPairs.map(pair => `${pair.location.id}/${pair.area.id || ''}`).join('|');
      const selectionKey = `${context.selectionKey}|${input.id || input.name || sourceRef}|${candidateSignature}`;
      selectedPair = canonicalPairs[stableHash(selectionKey) % canonicalPairs.length];
    } else if (legalPairs.length === 1) selectedPair = legalPairs[0];
    const selectedLocation = selectedPair?.location || requestedLocation || {};
    const selectedArea = selectedPair?.area || {};
    const participants = list(input.participants).map(entry => normalizeParticipant(entry, sourceRef)).filter(Boolean);
    const mentionedOnly = list(input.mentionedOnly).map(entry => normalizeOpeningRequirement(entry, sourceRef)).filter(Boolean);
    const backgroundGroups = list(input.backgroundGroups).map(entry => normalizeOpeningRequirement(entry, sourceRef)).filter(Boolean);
    const requiredIds = unique([...(list(input.requiredActorTemplateIds)), input.requiredActorTemplateId]);
    const forbiddenIds = unique([...(list(input.forbiddenActorTemplateIds))]);
    const optionalIds = unique([...(list(input.optionalActorTemplateIds))]);
    for (const actorTemplateId of requiredIds) if (!participants.some(item => item.actorTemplateId === actorTemplateId && item.presence === 'required')) participants.push(normalizeParticipant({ actorTemplateId, presence: 'required' }, sourceRef));
    for (const actorTemplateId of optionalIds) if (!participants.some(item => item.actorTemplateId === actorTemplateId && item.presence === 'optional')) participants.push(normalizeParticipant({ actorTemplateId, presence: 'optional', entryMode: 'already-present' }, sourceRef));
    for (const actorTemplateId of forbiddenIds) if (!participants.some(item => item.actorTemplateId === actorTemplateId && item.presence === 'forbidden')) participants.push(normalizeParticipant({ actorTemplateId, presence: 'forbidden', entryMode: 'offstage' }, sourceRef));

    const beats = list(input.beats).map((beat, index) => ({
      id: String(beat.id || `${safeId(sourceRef)}:beat:${index + 1}`), kind: beat.kind || 'event',
      ...(beat.actorTemplateId ? { actorTemplateId: String(beat.actorTemplateId) } : {}),
      ...(beat.meaning ? { meaning: String(beat.meaning) } : {}),
      ...(beat.literalText ? { literalText: String(beat.literalText) } : {}),
      sourceRefs: unique(beat.sourceRefs?.length ? beat.sourceRefs : [sourceRef])
    }));
    if (!beats.length && input.beat) beats.push({ id: `${safeId(sourceRef)}:beat:1`, kind: 'event', meaning: String(input.beat), sourceRefs: [sourceRef] });
    for (const participant of participants.filter(item => item.presence === 'required' && item.entryMode === 'arrives-during-opening')) {
      if (!beats.some(beat => beat.kind === 'actor-enters' && beat.actorTemplateId === participant.actorTemplateId)) {
        beats.unshift({ id: `${safeId(sourceRef)}:entry:${safeId(participant.actorTemplateId)}`, kind: 'actor-enters', actorTemplateId: participant.actorTemplateId, sourceRefs: participant.sourceRefs });
      }
    }
    const result = {
      id: String(input.id || `story-start:${safeId(input.name || 'opening')}`),
      name: String(input.name || 'Opening'),
      locations: clone(locationCandidates),
      locationAreas: clone(areaCandidates),
      startLocationId: String(requestedLocationId || selectedLocation.id || ''),
      startAreaId: String(requestedAreaId || selectedLocation.areaId || selectedArea.id || ''),
      participants,
      ...(Array.isArray(input.mentionedOnly) ? { mentionedOnly } : {}),
      ...(Array.isArray(input.backgroundGroups) ? { backgroundGroups } : {}),
      ...(list(input.initialPartyActorTemplateIds).length
        ? { initialPartyActorTemplateIds: unique(input.initialPartyActorTemplateIds) }
        : {}),
      beats,
      ...(list(input.initialQuestTemplateIds).length ? { initialQuestTemplateIds: unique(input.initialQuestTemplateIds) } : {}),
      ...(String(input.firstQuestContext || '').trim() ? { firstQuestContext: String(input.firstQuestContext).trim() } : {}),
      ...(list(input.initialItemGrants).length ? { initialItemGrants: clone(input.initialItemGrants) } : {}),
      ...(input.openingPhrase ? { openingPhrase: clone(input.openingPhrase) } : {}),
      stopCondition: String(input.stopCondition || 'Stop when the opening situation is established and the player can choose an action.'),
      sourceRefs: unique(input.sourceRefs?.length ? input.sourceRefs : [sourceRef]),
      diagnostics: clone(list(input.diagnostics))
    };
    return result;
  }

  function materializeActorTemplate(templateId, template, placement) {
    const data = template.data && typeof template.data === 'object' ? clone(template.data) : {};
    const authoritativeAliases = unique([
      ...list(template.authoritativeAliases),
      ...list(data.authoritativeAliases)
    ]);
    if (authoritativeAliases.length) data.authoritativeAliases = authoritativeAliases;
    const sourceRefs = unique([...list(template.sourceRefs), ...list(data.sourceRefs)]);
    if (sourceRefs.length) data.sourceRefs = sourceRefs;
    const templateResources = clone(list(template.resources));
    const healthResources = templateResources.filter(resource => resource?.resourceRole === 'health');
    const validHealthResources = healthResources.filter(resource => {
      const current = Number(resource?.current);
      const max = Number(resource?.max);
      return String(resource?.id || '').trim()
        && String(resource?.name || '').trim()
        && Number.isFinite(current)
        && Number.isFinite(max)
        && max > 0
        && current >= 0
        && current <= max;
    });
    const authoredCurrent = template.hpCurrent ?? template.vitals?.current ?? template.data?.hpCurrent ?? template.data?.vitals?.current;
    const authoredMax = template.hpMax ?? template.vitals?.max ?? template.data?.hpMax ?? template.data?.vitals?.max;
    const authoredHealthIsValid = Number.isFinite(Number(authoredCurrent))
      && Number.isFinite(Number(authoredMax))
      && Number(authoredMax) > 0
      && Number(authoredCurrent) >= 0
      && Number(authoredCurrent) <= Number(authoredMax);
    const mechanics = {
      ...(template.attributes === undefined ? {} : { attributes: clone(list(template.attributes)) }),
      ...(template.skills === undefined ? {} : { skills: clone(list(template.skills)) }),
      ...(template.abilities === undefined ? {} : { abilities: clone(list(template.abilities)) })
    };
    let resources;
    if (validHealthResources.length === 1) {
      resources = templateResources.filter(resource => resource?.resourceRole !== 'health' || resource === validHealthResources[0]);
    } else {
      const nonHealthResources = templateResources.filter(resource => resource?.resourceRole !== 'health');
      const healthFallback = placement.defaultHealthResource
        ? {
            ...clone(placement.defaultHealthResource),
            ...(authoredHealthIsValid ? { current: Number(authoredCurrent), max: Number(authoredMax), min: 0 } : {})
          }
        : null;
      resources = [...nonHealthResources, ...(healthFallback ? [healthFallback] : [])];
    }
    return {
      instanceId: String(placement.instanceId), templateId,
      name: String(template.name || templateId),
      ...(template.role ? { role: String(template.role) } : {}), ...(template.summary ? { summary: String(template.summary) } : {}),
      ...(template.currentDesire ? { currentDesire: String(template.currentDesire) } : {}), ...(template.speechGuidance ? { speechGuidance: String(template.speechGuidance) } : {}),
      presence: String(placement.presence || 'present'), locationId: String(placement.locationId), areaId: String(placement.areaId),
      hardFacts: unique(template.hardFacts || []),
      capabilities: {
        canMove: template.capabilities?.canMove ?? null,
        canSpeak: template.capabilities?.canSpeak ?? null,
        canRespond: template.capabilities?.canRespond ?? null,
        ...(placement.recruitable === true ? { recruitable: true } : {})
      },
      resources, ...mechanics, statuses: clone(list(template.statuses)), relationships: clone(template.relationships || {}), knowledge: unique(template.knowledge || []),
      controlledItems: template.controlledItems === undefined ? {} : clone(template.controlledItems),
      ...(Object.keys(data).length ? { data } : {})
    };
  }

  function canonicalWorldHealthResource(resourceSettings) {
    const candidates = Object.entries(resourceSettings && typeof resourceSettings === 'object' ? resourceSettings : {})
      .filter(([, definition]) => definition?.isHealth === true);
    if (candidates.length !== 1) {
      return { resource: null, diagnosticCode: candidates.length ? 'world-health-authority-ambiguous' : 'world-health-authority-missing' };
    }
    const [id, definition] = candidates[0];
    const current = Number(definition.initialValue);
    const max = Number(definition.maxValue);
    if (!id || !Number.isFinite(current) || !Number.isFinite(max) || max <= 0) {
      return { resource: null, diagnosticCode: 'world-health-authority-invalid' };
    }
    return {
      resource: {
        id,
        name: String(definition.name || id),
        current,
        max,
        min: 0,
        resourceRole: 'health'
      },
      diagnosticCode: null
    };
  }

  function compileStoryStart(input, context = {}) {
    const session = context.session;
    if (!session || session.formatVersion !== 2) throw new Error('compileStoryStart requires a Session v2 context.');
    const transactionId = String(context.transactionId || '').trim();
    if (!transactionId) throw new Error('compileStoryStart requires an explicit transactionId.');
    const story = compileStoryStartIR(input, { selectionKey: context.selectionKey || session.sessionId });
    const diagnostics = list(story.diagnostics).map(entry => ({
      ...clone(entry),
      severity: entry?.severity || (entry?.blocksPlayable ? 'blocking' : 'warning'),
      blocksPlayable: entry?.blocksPlayable ?? entry?.severity === 'blocking',
      sourceRefs: unique(list(entry?.sourceRefs).length ? entry.sourceRefs : story.sourceRefs)
    }));
    const templates = context.actorTemplates || input.templates || {};
    const questTemplates = context.questTemplates || {};
    const byTemplate = new Map();
    for (const participant of story.participants) {
      if (!byTemplate.has(participant.actorTemplateId)) byTemplate.set(participant.actorTemplateId, new Set());
      byTemplate.get(participant.actorTemplateId).add(participant.presence);
    }
    for (const [templateId, states] of byTemplate) {
      if (states.has('required') && states.has('forbidden')) diagnostics.push(diagnostic('START-008', 'blocking', `Actor ${templateId} is both required and forbidden in the opening.`, story.sourceRefs));
    }
    const selectedLocation = list(story.locations).find(entry => entry?.id === story.startLocationId) || {};
    const selectedLocationIsLegal = list(story.locations).some(entry => entry?.id === story.startLocationId);
    const legalAreas = list(story.locationAreas).filter(entry => entry?.locationId === story.startLocationId);
    const hasDefinedAreas = list(selectedLocation.areas).length > 0 || legalAreas.length > 0;
    const selectedAreaIsLegal = !story.startAreaId || legalAreas.some(entry => entry.id === story.startAreaId)
      || list(selectedLocation.areas).some(entry => (typeof entry === 'string' ? entry : entry?.id) === story.startAreaId);
    const candidateConstrained = list(input.locations).length > 0 || list(input.locationAreas).length > 0;
    const requestedLocationId = String(input.startLocationId || input.locationId || '').trim();
    const requestedAreaId = String(input.startAreaId || '').trim();
    const requestedAreaOnly = !requestedLocationId && Boolean(requestedAreaId);
    const areaOwners = requestedAreaOnly
      ? [...new Set(list(story.locations).flatMap(location => {
        const explicit = list(story.locationAreas).filter(area => area?.locationId === location?.id && area?.id === requestedAreaId);
        const embedded = list(location?.areas).filter(area => (typeof area === 'string' ? area : area?.id) === requestedAreaId);
        return explicit.length || embedded.length ? [location.id] : [];
      }))]
      : [];
    if (requestedAreaOnly && areaOwners.length === 0) diagnostics.push(diagnostic('START-003', 'blocking', `Area ${requestedAreaId} has no owning Location.`, story.sourceRefs));
    if (requestedAreaOnly && areaOwners.length > 1) diagnostics.push(diagnostic('START-004', 'blocking', `Area ${requestedAreaId} has multiple owning Locations and cannot be selected deterministically.`, story.sourceRefs));
    if (!story.startLocationId
      || (candidateConstrained && !selectedLocationIsLegal)
      || (hasDefinedAreas && (!story.startAreaId || !selectedAreaIsLegal))
      || (candidateConstrained && !hasDefinedAreas && story.startAreaId)) {
      diagnostics.push(diagnostic('START-002', 'blocking', 'The opening has no legal Location and Area combination.', story.sourceRefs));
    }
    if (!list(input.beats).length && !input.beat && (input.openingPrompt || input.description)) diagnostics.push(diagnostic('START-ANALYSIS-001', 'blocking', 'Free-text opening content requires structured beat analysis before deterministic compilation.', story.sourceRefs));
    if (input.openingPhrase?.form === 'literal' && !input.openingPhrase.languagePolicy) diagnostics.push(diagnostic('LANG-003', 'blocking', 'Literal opening text requires an explicit language policy.', story.sourceRefs));

    const replacedNpcId = String(session.player?.replacesNpcId || '');
    const required = story.participants.filter(item => item.presence === 'required' && item.actorTemplateId !== replacedNpcId);
    const optional = story.participants.filter(item => item.presence === 'optional' && item.actorTemplateId !== replacedNpcId);
    const forbidden = new Set(story.participants.filter(item => item.presence === 'forbidden').map(item => item.actorTemplateId));
    const initialPartyActorTemplateIds = new Set(list(story.initialPartyActorTemplateIds));
    const requiredActorTemplateIds = new Set(required.map(item => item.actorTemplateId));
    for (const actorTemplateId of initialPartyActorTemplateIds) {
      if (!requiredActorTemplateIds.has(actorTemplateId)) {
        diagnostics.push(diagnostic('START-PARTY-001', 'blocking', `Initial Party actor ${actorTemplateId} must be a required opening participant.`, story.sourceRefs));
      }
    }
    const actorPlans = new Map();
    for (const participant of required) {
      const matches = session.actorInstances.filter(actor => actor.templateId === participant.actorTemplateId);
      if (matches.length > 1) diagnostics.push(diagnostic('START-012', 'blocking', `Required actor ${participant.actorTemplateId} has multiple instances and cannot be selected deterministically.`, participant.sourceRefs));
      else if (matches.length === 1) {
        if (['dead', 'destroyed'].includes(matches[0].presence)) diagnostics.push(diagnostic('START-014', 'blocking', `Required actor ${participant.actorTemplateId} is in terminal state ${matches[0].presence}.`, participant.sourceRefs));
        else if (participant.entryMode !== 'arrives-during-opening'
          && (matches[0].locationId !== story.startLocationId || matches[0].areaId !== story.startAreaId)) {
          diagnostics.push(diagnostic('START-015', 'blocking', `Required actor ${participant.actorTemplateId} is not present at the selected opening location.`, participant.sourceRefs));
        }
        actorPlans.set(participant.actorTemplateId, { participant, instance: matches[0], existing: true });
      }
      else if (!templates[participant.actorTemplateId]) diagnostics.push(diagnostic('START-011', 'blocking', `Required actor template ${participant.actorTemplateId} is missing.`, participant.sourceRefs));
      else {
        const template = templates[participant.actorTemplateId];
        const authority = template.locationAuthority || template.data?.locationInterpretation || {};
        if (participant.entryMode !== 'arrives-during-opening'
          && authority.runtimeRole !== 'template-default'
          && ((authority.defaultLocationId && authority.defaultLocationId !== story.startLocationId)
            || (authority.defaultAreaId && authority.defaultAreaId !== story.startAreaId))) {
          diagnostics.push(diagnostic('START-015', 'blocking', `Required actor ${participant.actorTemplateId} has structured location authority outside the selected opening location.`, participant.sourceRefs));
          continue;
        }
        const healthAuthority = canonicalWorldHealthResource(context.resourceSettings);
        const instance = materializeActorTemplate(participant.actorTemplateId, template, {
          instanceId: `actor:${safeId(session.sessionId)}:${safeId(participant.actorTemplateId)}:opening`,
          locationId: story.startLocationId,
          areaId: story.startAreaId,
          defaultHealthResource: healthAuthority.resource,
          recruitable: initialPartyActorTemplateIds.has(participant.actorTemplateId)
        });
        if (session.actorInstances.some(actor => actor.instanceId === instance.instanceId)) diagnostics.push(diagnostic('START-013', 'blocking', `Generated actor identity ${instance.instanceId} collides with an existing actor.`, participant.sourceRefs));
        actorPlans.set(participant.actorTemplateId, { participant, instance, existing: false });
      }
    }
    for (const beat of story.beats.filter(item => item.actorTemplateId)) {
      if (forbidden.has(beat.actorTemplateId)) diagnostics.push(diagnostic('START-009', 'blocking', `Beat ${beat.id} uses forbidden actor ${beat.actorTemplateId}.`, beat.sourceRefs));
      else if (!story.participants.some(item => item.actorTemplateId === beat.actorTemplateId)) diagnostics.push(diagnostic('START-010', 'blocking', `Beat ${beat.id} references an undeclared opening participant.`, beat.sourceRefs));
    }
    for (const questTemplateId of story.initialQuestTemplateIds || []) {
      if (!questTemplates[questTemplateId]) diagnostics.push(diagnostic('QUEST-001', 'blocking', `Initial quest template ${questTemplateId} is missing.`, story.sourceRefs));
      const questId = `${safeId(session.sessionId)}:${safeId(questTemplateId)}:opening`;
      if (session.quests.some(quest => quest.id === questId)) diagnostics.push(diagnostic('QUEST-002', 'blocking', `Opening quest identity ${questId} already exists.`, story.sourceRefs));
    }

    const schemaValidation = contracts.validateSchema(storyStartSchema, story);
    for (const error of schemaValidation.errors) diagnostics.push(diagnostic('START-SCHEMA', 'blocking', `${error.path}: ${error.message}`, story.sourceRefs));
    const blocked = diagnostics.some(item => item.blocksPlayable);
    const ops = [];
    let openingSceneIds = [];
    const evidence = story.sourceRefs;
    if (!blocked) {
      ops.push(sourceOp(`${transactionId}:player-entry`, 'player.move', { locationId: story.startLocationId, areaId: story.startAreaId }, 'Place the player at the explicit story start.', evidence));
      for (const { participant, instance, existing } of actorPlans.values()) {
        if (existing) {
          if (instance.locationId !== story.startLocationId || instance.areaId !== story.startAreaId || instance.presence !== 'present') ops.push(sourceOp(`${transactionId}:actor-entry:${safeId(instance.instanceId)}`, 'actor.move', { actorInstanceId: instance.instanceId, locationId: story.startLocationId, areaId: story.startAreaId, presence: 'present' }, `Place required actor ${participant.actorTemplateId} in the opening.`, participant.sourceRefs));
        } else ops.push(sourceOp(`${transactionId}:actor-spawn:${safeId(instance.instanceId)}`, 'actor.spawn', { instance }, `Instantiate required actor ${participant.actorTemplateId} for the opening.`, participant.sourceRefs));
        if (initialPartyActorTemplateIds.has(participant.actorTemplateId)) {
          ops.push(sourceOp(
            `${transactionId}:actor-recruitability:${safeId(instance.instanceId)}`,
            'actor.recruitability',
            { actorInstanceId: instance.instanceId, recruitable: true },
            `Preserve authored starting Party eligibility for ${participant.actorTemplateId}.`,
            participant.sourceRefs
          ));
          if (!list(session.party?.memberActorIds).includes(instance.instanceId)) {
            ops.push(sourceOp(
              `${transactionId}:party-join:${safeId(instance.instanceId)}`,
              'party.join',
              { actorInstanceId: instance.instanceId },
              `Bind authored starting Party member ${participant.actorTemplateId}.`,
              participant.sourceRefs
            ));
          }
        }
      }
      const requiredIds = [...actorPlans.values()].map(plan => plan.instance.instanceId);
      const optionalIds = optional.flatMap(participant => session.actorInstances.filter(actor => actor.templateId === participant.actorTemplateId && actor.presence === 'present' && actor.locationId === story.startLocationId && actor.areaId === story.startAreaId).map(actor => actor.instanceId));
      const ambientIds = input.exclusiveParticipants || input.forbidUnlistedParticipants ? [] : session.actorInstances.filter(actor => actor.presence === 'present' && actor.locationId === story.startLocationId && actor.areaId === story.startAreaId && !forbidden.has(actor.templateId)).map(actor => actor.instanceId);
      const sceneIds = unique([...ambientIds, ...requiredIds, ...optionalIds]);
      openingSceneIds = sceneIds;
      for (const questTemplateId of story.initialQuestTemplateIds || []) {
        const template = questTemplates[questTemplateId];
        const mainObjective = String(template.mainObjective || template.data?.mainObjective || '').trim();
        const questData = { ...(template.data ? clone(template.data) : {}), ...(template.completionCondition ? { completionCondition: clone(template.completionCondition) } : {}) };
        const quest = { id: `${safeId(session.sessionId)}:${safeId(questTemplateId)}:opening`, templateId: questTemplateId, title: String(template.title || template.name || questTemplateId), status: 'offered', ...(mainObjective ? { mainObjective } : {}), steps: list(template.steps).map((step, index) => ({ id: String(step.id || `${questTemplateId}:step:${index + 1}`), title: String(step.title || step.name || `Step ${index + 1}`), status: 'locked' })), rewardApplied: false, source: 'story-start', ...(Object.keys(questData).length ? { data: questData } : {}) };
        ops.push(sourceOp(`${transactionId}:quest-offer:${safeId(questTemplateId)}`, 'quest.create', { quest }, `Offer opening quest ${questTemplateId} without accepting it.`, evidence));
      }
      for (const [index, grant] of list(story.initialItemGrants).entries()) {
        ops.push(sourceOp(
          `${transactionId}:item-grant:${index + 1}:${safeId(grant.itemTemplateId)}`,
          'inventory.grant',
          {
            actorId: session.player.id,
            itemTemplateId: String(grant.itemTemplateId),
            quantity: grant.quantity,
            name: String(grant.name || grant.itemTemplateId),
            ...(grant.stackId ? { stackId: String(grant.stackId) } : {}),
            ...(grant.data && typeof grant.data === 'object' ? { data: clone(grant.data) } : {})
          },
          `Grant Story Start item ${grant.itemTemplateId} to the player.`,
          unique([...evidence, ...list(grant.sourceRefs)])
        ));
      }
      ops.push(sourceOp(`${transactionId}:scene`, 'scene.set', { areaId: story.startAreaId, actorInstanceIds: sceneIds, unresolvedEventIds: [] }, 'Set the opening scene from compiled participants.', evidence));
    }
    const opValidation = stateOps.validateStateOpBatch(ops);
    if (!opValidation.ok) throw Object.assign(new Error('Story Start compiler produced invalid StateOps.'), { validation: opValidation });

    let settlementPreview = [];
    if (ops.length) {
      const preview = reducer.applyStateOps(session, ops, { transactionId: `preview:${transactionId}`, timestamp: String(context.timestamp || session.updatedAt) });
      if (!preview.ok) throw Object.assign(new Error(`Story Start compiler produced an unappliable opening transaction: ${preview.errors[0]?.path ? `${preview.errors[0].path}: ` : ''}${preview.errors[0]?.message || preview.errors[0]?.code || 'unknown reducer error'}`), { validation: preview.errors });
      settlementPreview = projector.projectSettlements(session, preview.session, preview.appliedOps);
    }
    const plannedInstances = [...actorPlans.values()].map(plan => plan.instance);
    const optionalInstances = optional.flatMap(participant => session.actorInstances.filter(actor => actor.templateId === participant.actorTemplateId && actor.presence === 'present' && actor.locationId === story.startLocationId && actor.areaId === story.startAreaId));
    const speakerIds = unique([...plannedInstances, ...optionalInstances].filter(actor => actor.capabilities.canSpeak !== false).map(actor => actor.instanceId));
    const requiredFacts = [
      ...story.beats.map(beat => ({ id: beat.id, text: String(beat.literalText || beat.meaning || `${beat.kind}${beat.actorTemplateId ? `: ${beat.actorTemplateId}` : ''}`), sourceRefs: unique(beat.sourceRefs || story.sourceRefs) })),
      ...[...actorPlans.values()].map(({ participant, instance }) => ({
        id: `${safeId(story.id)}:required-actor:${safeId(instance.instanceId)}`,
        text: `The opening must explicitly show ${instance.name}.`,
        actorInstanceId: instance.instanceId,
        sourceRefs: participant.sourceRefs
      }))
    ];
    const stylePolicies = [
      { policy: 'story-start-ir', value: story.id },
      ...story.beats.filter(beat => beat.kind === 'literal-dialogue').map(beat => ({ policy: 'literal-dialogue', beatId: beat.id, value: beat.literalText })),
      ...(story.openingPhrase ? [{ policy: 'opening-phrase', form: story.openingPhrase.form, languagePolicy: story.openingPhrase.languagePolicy, value: story.openingPhrase.text || story.openingPhrase.localizationKey || '' }] : [])
    ];
    const reason = blocked ? diagnostics.filter(item => item.blocksPlayable).map(item => item.message).join(' ') : 'The structured story opening is ready to play.';
    const intent = { contractVersion: 1, rawText: story.name, kind: 'opening', actorId: session.player.id, targetIds: [], parameters: { storyStartId: story.id }, confidence: 1 };
    const approvedOps = blocked ? [] : ops;
    const outcome = blocked ? 'diegetic-blocked' : 'automatic-success';
    const resolution = {
      contractVersion: 2, transactionId, baseRevision: session.revision, turn: 0,
      actionSet: {
        contractVersion: 1,
        primaryAttemptId: `${transactionId}:attempt:1`,
        attempts: [{
          attemptId: `${transactionId}:attempt:1`,
          actorId: session.player.id,
          intent: clone(intent),
          resolution: { outcome, checks: [], approvedOps: clone(approvedOps) }
        }]
      },
      intent,
      ruling: { status: blocked ? 'blocked' : 'allowed', reason },
      semantics: blocked
        ? { execution: 'resolved', handling: 'diegetic-blocked', outcome: 'diegetic-blocked' }
        : { execution: 'resolved', handling: 'deterministic', outcome: 'automatic-success' },
      actionScope: {
        originalAction: story.name,
        normalizedIntent: { action: 'opening', execution: 'execute', targetIds: [] },
        confirmedFacts: unique(story.sourceRefs),
        unsupportedClaims: [],
        allowedNarrativeScope: ['narrate the compiled opening within its Story Start constraints'],
        forbiddenAuthoritativeOutcomes: [...forbidden].map(id => `Actor ${id} appears in the opening scene.`)
      },
      checks: [], approvedOps,
      narrativeContract: {
        language: session.settings.narrativeLanguage,
        requiredFacts,
        forbiddenFacts: [...forbidden].map(id => `Actor ${id} appears in the opening scene.`),
        allowedSpeakerInstanceIds: speakerIds,
        requiredEvidenceIds: unique(story.sourceRefs),
        requiredActors: [...actorPlans.values()].map(({ participant, instance }) => ({
          instanceId: instance.instanceId,
          templateId: instance.templateId,
          name: instance.name,
          capabilities: clone(instance.capabilities),
          sourceRefs: participant.sourceRefs
        })),
        sceneActors: openingSceneIds.map(instanceId => {
          const planned = [...actorPlans.values()].find(plan => plan.instance.instanceId === instanceId)?.instance;
          const instance = planned || session.actorInstances.find(actor => actor.instanceId === instanceId);
          return {
            instanceId,
            templateId: instance?.templateId || instanceId,
            name: instance?.name || instanceId,
            capabilities: clone(instance?.capabilities || {}),
            sourceRefs: unique(story.sourceRefs)
          };
        }),
        forbiddenActorTemplateIds: [...forbidden],
        stylePolicies,
        stopCondition: story.stopCondition
      },
      settlementPreview: blocked ? [] : settlementPreview, diagnostics: clone(diagnostics)
    };
    const resolutionValidation = contracts.validateSchema(resolutionSchema, resolution, { schemas: { 'turn-intent.schema.json': intentSchema, 'turn-resolution.schema.json': resolutionSchema, 'state-op.schema.json': stateOpSchema, 'session-v2.schema.json': sessionSchema, 'scene-event.schema.json': sceneEventSchema } });
    if (!resolutionValidation.ok) throw Object.assign(new Error('Story Start compiler produced an invalid TurnResolution.'), { validation: resolutionValidation });
    story.diagnostics = clone(diagnostics);
    return { ok: !blocked, playable: !blocked, storyStartIR: story, resolution, diagnostics };
  }

  function compileStatistics(results) {
    const entries = list(results);
    return { total: entries.length, playable: entries.filter(item => item?.playable).length, blocked: entries.filter(item => !item?.playable).length, diagnostics: entries.flatMap(item => list(item?.diagnostics)).reduce((counts, item) => ({ ...counts, [item.code]: (counts[item.code] || 0) + 1 }), {}) };
  }

  function installStoryStartSchemas(next = {}) {
    storyStartSchema = clone(next.storyStartSchema);
    resolutionSchema = clone(next.resolutionSchema);
    intentSchema = clone(next.intentSchema);
    stateOpSchema = clone(next.stateOpSchema);
    sessionSchema = clone(next.sessionSchema);
    sceneEventSchema = clone(next.sceneEventSchema);
  }

  return Object.freeze({ canonicalWorldHealthResource, compileStatistics, compileStoryStart, compileStoryStartIR, installStoryStartSchemas, materializeActorTemplate });
});
