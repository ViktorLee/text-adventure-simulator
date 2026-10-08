(function attachOpeningPlan(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureOpeningPlan = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createOpeningPlan() {
  'use strict';

  const CONTRACT_VERSION = 1;
  const MAX_CAST = 16;
  const MAX_PHASES = 8;
  const MAX_ACTOR_CANDIDATES = 32;
  const MAX_STRING = 1000;
  const MAX_BEAT_STRING = 2400;
  const MAX_SHORT_STRING = 280;
  const MAX_GUIDANCE_STRING = 1800;
  const MAX_GUIDANCE_TOTAL = 3600;
  const MAX_TASK_CONTENT = 1600;
  const MAX_DIAGNOSTICS = 32;

  const isObject = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
  const list = value => Array.isArray(value) ? value : [];
  const text = (value, limit = MAX_STRING) => {
    if (value === undefined || value === null) return '';
    const result = String(value).normalize('NFKC').trim();
    return result.slice(0, limit);
  };
  const unique = values => [...new Set(list(values).map(value => text(value, MAX_SHORT_STRING)).filter(Boolean))];
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const bounded = (values, limit) => list(values).slice(0, limit);
  const diagnostic = (code, message, severity = 'warning', details = {}) => ({
    code: text(code, 80), severity: text(severity, 24) || 'warning', message: text(message, MAX_SHORT_STRING), ...details
  });

  function firstText(...values) {
    for (const value of values) {
      const result = text(value);
      if (result) return result;
    }
    return '';
  }

  function normalizeBindingKind(value) {
    const kind = text(value, 40).toLocaleLowerCase('en');
    if (kind === 'generated' || kind === 'new' || kind === 'plan-local') return 'generated';
    if (kind === 'candidate' || kind === 'existing' || kind === 'authoritative') return 'candidate';
    return '';
  }

  function boundedHeadTailText(value, limit) {
    if (typeof value !== 'string') return '';
    const normalized = value.normalize('NFKC').trim();
    if (normalized.length <= limit) return normalized;
    const separator = '\n…\n';
    if (limit <= separator.length) return normalized.slice(-Math.max(0, limit));
    const available = Math.max(0, limit - separator.length);
    const headLength = Math.ceil(available * 0.6);
    return `${normalized.slice(0, headLength)}${separator}${normalized.slice(-(available - headLength))}`;
  }

  function normalizeGuidance(values) {
    const guidance = [];
    const seen = new Set();
    let remaining = MAX_GUIDANCE_TOTAL;
    for (const value of list(values)) {
      if (remaining <= 0 || guidance.length >= MAX_CAST) break;
      const projected = boundedHeadTailText(value, Math.min(MAX_GUIDANCE_STRING, remaining));
      if (!projected || seen.has(projected)) continue;
      seen.add(projected);
      guidance.push(projected);
      remaining -= projected.length;
    }
    return guidance;
  }

  function stableTaskValue(value, depth = 0) {
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value === 'string') return text(value);
    if (depth >= 4) return null;
    if (Array.isArray(value)) return value.slice(0, MAX_CAST).map(item => stableTaskValue(item, depth + 1));
    if (!isObject(value)) return null;
    const projected = {};
    for (const key of Object.keys(value).sort().slice(0, MAX_CAST)) {
      const item = stableTaskValue(value[key], depth + 1);
      if (item !== undefined) projected[text(key, MAX_SHORT_STRING)] = item;
    }
    return projected;
  }

  function taskContent(...values) {
    for (const value of values) {
      if (typeof value === 'string') {
        const projected = boundedHeadTailText(value, MAX_TASK_CONTENT);
        if (projected) return projected;
      } else if (isObject(value)) {
        const serialized = JSON.stringify(stableTaskValue(value));
        const projected = boundedHeadTailText(serialized, MAX_TASK_CONTENT);
        if (projected) return projected;
      }
    }
    return '';
  }

  function projectOpeningTask(task) {
    if (text(task?.source, 80) !== 'world-package') return null;
    const rawContent = taskContent(task?.rawContent, task?.content);
    return rawContent ? { rawContent } : null;
  }

  function normalizePhrase(value) {
    if (!isObject(value)) return text(value, MAX_SHORT_STRING) ? { text: text(value, MAX_SHORT_STRING) } : null;
    const phrase = {};
    for (const key of ['form', 'text', 'localizationKey', 'languagePolicy']) {
      if (value[key] !== undefined && value[key] !== null) {
        const normalized = text(value[key], MAX_SHORT_STRING);
        if (normalized) phrase[key] = normalized;
      }
    }
    return Object.keys(phrase).length ? phrase : null;
  }

  function normalizeBeat(value, index, sourceRefs) {
    if (!isObject(value)) return null;
    const beat = {};
    if (text(value.id, MAX_SHORT_STRING)) beat.id = text(value.id, MAX_SHORT_STRING);
    if (text(value.kind, MAX_SHORT_STRING)) beat.kind = text(value.kind, MAX_SHORT_STRING);
    if (text(value.actorTemplateId, MAX_SHORT_STRING)) beat.actorTemplateId = text(value.actorTemplateId, MAX_SHORT_STRING);
    // Required beats are hard source evidence. Keep a deterministic head/tail
    // projection so late prohibitions and clauses survive the capsule boundary.
    if (value.meaning !== undefined && boundedHeadTailText(String(value.meaning), MAX_BEAT_STRING)) {
      beat.meaning = boundedHeadTailText(String(value.meaning), MAX_BEAT_STRING);
    }
    if (value.literalText !== undefined && boundedHeadTailText(String(value.literalText), MAX_BEAT_STRING)) {
      beat.literalText = boundedHeadTailText(String(value.literalText), MAX_BEAT_STRING);
    }
    const refs = unique(value.sourceRefs?.length ? value.sourceRefs : sourceRefs);
    if (refs.length) beat.sourceRefs = refs.slice(0, MAX_CAST);
    if (!Object.keys(beat).length) return null;
    // Index is used only as a deterministic tie-breaker in local diagnostics; it never creates an authority id.
    if (!beat.id && index < 0) return null;
    return beat;
  }

  function normalizeParticipant(value, sourceRefs) {
    if (!isObject(value)) return null;
    const declaredKind = firstText(value.participantKind, value.kind).toLocaleLowerCase('en');
    if ((declaredKind && declaredKind !== 'individual') || value.mentionedOnly === true || value.background === true) return null;
    const participant = {};
    const actorTemplateId = firstText(value.actorTemplateId, value.templateId, value.actorId);
    if (actorTemplateId) participant.actorTemplateId = actorTemplateId;
    const ref = firstText(value.ref, value.actorTemplateId, value.templateId, value.actorId);
    if (ref) participant.ref = ref;
    const refs = unique(value.sourceRefs?.length
      ? value.sourceRefs
      : (value.sourceRef ? [value.sourceRef] : sourceRefs));
    if (refs.length) participant.sourceRefs = refs.slice(0, MAX_CAST);
    const presence = text(value.presence, 24);
    const entryMode = text(value.entryMode, 40);
    if (presence) participant.presence = presence;
    if (entryMode) participant.entryMode = entryMode;
    if (value.participantKind !== undefined) participant.participantKind = text(value.participantKind, 40);
    return Object.keys(participant).length ? participant : null;
  }

  function normalizeBoundParticipants(values, sourceRefs) {
    const hard = [];
    const optional = [];
    for (const value of list(values)) {
      const participant = normalizeParticipant(value, sourceRefs);
      if (!participant) continue;
      const isHard = participant.presence === 'required'
        || participant.presence === 'forbidden'
        || participant.entryMode === 'offstage';
      (isHard ? hard : optional).push(participant);
    }
    return [...hard, ...optional].slice(0, MAX_CAST);
  }

  function normalizeActorCandidate(value, fallbackSourceRefs) {
    if (!isObject(value)) return null;
    const candidate = {};
    const ref = firstText(value.ref, value.actorRef, value.instanceId, value.actorTemplateId, value.templateId);
    if (ref) candidate.ref = ref;
    const sourceRefs = unique(value.sourceRefs?.length ? value.sourceRefs : (value.sourceRef ? [value.sourceRef] : fallbackSourceRefs));
    if (sourceRefs.length) candidate.sourceRefs = sourceRefs.slice(0, MAX_CAST);
    const bindingRefs = unique(value.bindingRefs);
    if (bindingRefs.length) candidate.bindingRefs = bindingRefs.slice(0, MAX_CAST);
    const templateId = firstText(value.actorTemplateId, value.templateId);
    if (templateId) candidate.actorTemplateId = templateId;
    for (const key of ['authoredLocationId', 'authoredAreaId']) {
      const valueText = text(value[key]);
      if (valueText) candidate[key] = valueText;
    }
    for (const key of ['name', 'role', 'summary', 'currentDesire', 'speechGuidance']) {
      const valueText = text(value[key]);
      if (valueText) candidate[key] = valueText;
    }
    if (value.participantKind === 'individual' || value.participantKind === 'group') candidate.participantKind = value.participantKind;
    return Object.keys(candidate).length ? candidate : null;
  }

  function deriveStoryStart(input) {
    if (isObject(input?.storyStart)) return input.storyStart;
    if (isObject(input?.opening)) return input.opening;
    return isObject(input) ? input : {};
  }

  function normalizeLocationFrame(storyStart, source, locationId, areaId) {
    const signature = isObject(source?.currentLocationSignature) ? source.currentLocationSignature : {};
    const locations = list(storyStart?.locations);
    const location = locations.find(entry => firstText(entry?.id) === locationId)
      || (locationId ? {} : locations[0] || {});
    const areas = list(location?.areas);
    const area = areas.find(entry => firstText(entry?.id) === areaId)
      || (areaId ? {} : areas[0] || {});
    const details = [];
    const addDetails = values => list(values).forEach(value => {
      const item = text(value?.summary || value?.description || value, 360);
      if (item && !details.includes(item)) details.push(item);
    });
    addDetails(location.details || location.features);
    addDetails(area.details || area.features);
    addDetails(signature.details);
    if (!details.length) {
      addDetails([location.publicSummary || location.summary, area.publicSummary || area.summary]);
    }
    const frame = {
      ...(locationId || firstText(location.id) ? { locationId: locationId || firstText(location.id) } : {}),
      ...(areaId || firstText(area.id) ? { areaId: areaId || firstText(area.id) } : {}),
      ...(firstText(location.name, signature.location?.name) ? { locationName: firstText(location.name, signature.location?.name) } : {}),
      ...(firstText(area.name, signature.area?.name) ? { areaName: firstText(area.name, signature.area?.name) } : {}),
      ...(details.length ? { details: details.slice(0, 4) } : {})
    };
    return frame;
  }

  function buildOpeningSourceCapsule(input = {}) {
    const rawSource = isObject(input) ? input : {};
    const eventContext = isObject(rawSource.sceneEventContext) ? rawSource.sceneEventContext : null;
    const eventMentionedOnly = Array.isArray(eventContext?.mentionedOnlyRequirements)
      ? eventContext.mentionedOnlyRequirements
      : (Array.isArray(eventContext?.mentionedOnly) ? eventContext.mentionedOnly : null);
    const eventBackgroundGroups = Array.isArray(eventContext?.backgroundGroupRequirements)
      ? eventContext.backgroundGroupRequirements
      : (Array.isArray(eventContext?.backgroundGroups) ? eventContext.backgroundGroups : null);
    const source = eventContext ? {
      ...rawSource,
      storyStart: {
        id: firstText(eventContext.event?.templateRef),
        startLocationId: firstText(eventContext.event?.locationId),
        startAreaId: firstText(eventContext.event?.areaId),
        participants: clone(eventContext.participantRequirements),
        ...(eventMentionedOnly ? { mentionedOnly: clone(eventMentionedOnly) } : {}),
        ...(eventBackgroundGroups ? { backgroundGroups: clone(eventBackgroundGroups) } : {}),
        beats: clone(eventContext.requiredBeats),
        ...(eventContext.openingPhrase ? { openingPhrase: clone(eventContext.openingPhrase) } : {}),
        stopCondition: firstText(eventContext.stopCondition),
        sourceRefs: unique(eventContext.sourceRefs)
      },
      sourcePurpose: firstText(eventContext.sourcePurpose),
      openingGuidance: clone(eventContext.openingGuidance),
      ...(eventContext.openingTask ? { generateInitialStart: clone(eventContext.openingTask) } : {}),
      currentLocationSignature: clone(eventContext.locationFrame)
    } : rawSource;
    const storyStart = deriveStoryStart(source);
    const sourceRefs = unique(storyStart.sourceRefs?.length ? storyStart.sourceRefs : source.sourceRefs);
    const storyId = firstText(storyStart.id, source.storyStartId);
    const storyName = firstText(storyStart.name, source.storyStartName);
    const startLocationId = firstText(storyStart.startLocationId, storyStart.locationId, source.startLocationId);
    const startAreaId = firstText(storyStart.startAreaId, storyStart.areaId, source.startAreaId);
    const locationFrame = normalizeLocationFrame(storyStart, source, startLocationId, startAreaId);
    const canonicalLocation = {
      locationId: startLocationId,
      areaId: startAreaId,
      signature: [startLocationId, startAreaId].filter(Boolean).join('/')
    };
    for (const key of ['locationName', 'areaName']) {
      const value = firstText(storyStart[key], source[key]);
      if (value) canonicalLocation[key] = value;
    }
    if (!canonicalLocation.locationName && locationFrame.locationName) canonicalLocation.locationName = locationFrame.locationName;
    if (!canonicalLocation.areaName && locationFrame.areaName) canonicalLocation.areaName = locationFrame.areaName;

    const participants = normalizeBoundParticipants(storyStart.participants, sourceRefs);
    const mentionedOnly = bounded(storyStart.mentionedOnly, MAX_CAST)
      .map(entry => normalizeLooseEntry(entry, sourceRefs)).filter(Boolean);
    const backgroundGroups = bounded(storyStart.backgroundGroups, MAX_CAST)
      .map(entry => normalizeLooseEntry(entry, sourceRefs)).filter(Boolean);
    const nonActorRequirementRefs = new Set([
      ...mentionedOnly,
      ...backgroundGroups
    ].map(entry => firstText(entry.ref)).filter(Boolean));
    const beats = bounded(storyStart.beats, MAX_PHASES * 2)
      .map((entry, index) => normalizeBeat(entry, index, sourceRefs)).filter(Boolean);
    const initialQuestTemplateIds = unique(storyStart.initialQuestTemplateIds || source.initialQuestTemplateIds).slice(0, MAX_CAST);
    const openingPhrase = normalizePhrase(storyStart.openingPhrase || source.openingPhrase);
    const stopCondition = firstText(storyStart.stopCondition, source.stopCondition);
    const explicitProhibitions = unique([
      ...list(storyStart.explicitProhibitions || storyStart.prohibitions || storyStart.forbiddenInventions),
      ...list(source.explicitProhibitions || source.prohibitions)
    ].map(value => value?.text || value)).slice(0, 8);
    const canonicalPlayer = source.player || source.canonicalPlayer || source.session?.player;
    let player = isObject(canonicalPlayer) ? {} : null;
    if (player) {
      const playerRef = firstText(canonicalPlayer.ref, canonicalPlayer.id, canonicalPlayer.instanceId);
      if (playerRef) player.ref = playerRef;
      const playerName = firstText(canonicalPlayer.name, canonicalPlayer.displayName);
      if (playerName) player.name = playerName;
      for (const key of ['role', 'summary', 'speechGuidance']) {
        const value = text(canonicalPlayer[key]);
        if (value) player[key] = value;
      }
      if (!Object.keys(player).length) player = null;
    }

    const candidateInput = [
      ...list(source.actorCandidates),
      ...list(storyStart.actorCandidates),
      ...list(source.actors),
      ...list(source.session?.actorInstances)
    ];
    const candidates = [];
    const candidateKeys = new Set();
    for (const entry of candidateInput) {
      if (isObject(entry) && (
        entry.mentionedOnly === true
        || entry.background === true
        || entry.participantKind === 'group'
        || entry.kind === 'group'
      )) continue;
      const candidate = normalizeActorCandidate(entry, sourceRefs);
      if (!candidate) continue;
      if ([candidate.ref, candidate.actorTemplateId, ...list(candidate.bindingRefs)]
        .map(value => firstText(value)).some(ref => nonActorRequirementRefs.has(ref))) continue;
      const dedupeKey = `${candidate.ref || ''}\u0000${candidate.actorTemplateId || ''}\u0000${candidate.name || ''}`;
      if (candidateKeys.has(dedupeKey)) continue;
      candidateKeys.add(dedupeKey);
      candidates.push(candidate);
      if (candidates.length >= MAX_ACTOR_CANDIDATES) break;
    }
    // Story Start participants are authoritative candidate declarations, even when no actor template payload was supplied.
    for (const participant of participants) {
      if (participant.presence === 'forbidden') continue;
      const ref = firstText(participant.ref, participant.actorTemplateId, participant.sourceRefs?.[0]);
      if (!ref) continue;
      if (nonActorRequirementRefs.has(ref) || nonActorRequirementRefs.has(firstText(participant.actorTemplateId))) continue;
      const dedupeKey = `${ref}\u0000${participant.actorTemplateId || ''}`;
      if (candidateKeys.has(dedupeKey)) continue;
      candidateKeys.add(dedupeKey);
      candidates.push({ ref, ...(participant.sourceRefs?.length ? { sourceRefs: participant.sourceRefs } : {}), ...(participant.actorTemplateId ? { actorTemplateId: participant.actorTemplateId } : {}) });
      if (candidates.length >= MAX_ACTOR_CANDIDATES) break;
    }

    const hardSource = {
      storyStart: { ...(storyId ? { id: storyId } : {}), ...(storyName ? { name: storyName } : {}) },
      canonicalLocation,
      participants,
      mentionedOnly,
      backgroundGroups,
      requiredBeats: beats,
      ...(openingPhrase ? { openingPhrase } : {}),
      initialQuestTemplateIds,
      stopCondition,
      sourceRefs,
      ...(player ? { player } : {}),
      actorCandidates: candidates
    };

    const task = source.generateInitialStart || source.initialStartTask || source.task || source.tasks?.generateInitialStart;
    const rawContent = taskContent(task?.rawContent, task?.content, source.generateInitialStartRawContent, source.rawContent);
    const sourcePurpose = firstText(source.sourcePurpose, storyStart.sourcePurpose, task?.sourcePurpose, 'Generate the bounded opening scene plan.');
    const guidanceValues = [
      ...list(source.openingGuidance), ...list(source.narratorGuidance),
      ...list(storyStart.openingGuidance), ...list(storyStart.narratorGuidance),
      ...list(task?.guidance)
    ];
    const guidance = normalizeGuidance(guidanceValues);
    const narrativeSource = {
      sourcePurpose,
      ...(rawContent ? { generateInitialStart: { rawContent } } : {}),
      ...(explicitProhibitions.length ? { explicitProhibitions } : {}),
      ...(guidance.length ? { narratorGuidance: guidance } : {})
    };
    const diagnostics = bounded([...(list(source.diagnostics)), ...(list(storyStart.diagnostics))], MAX_DIAGNOSTICS)
      .map(item => isObject(item) ? {
        ...(text(item.code, 80) ? { code: text(item.code, 80) } : {}),
        ...(text(item.severity, 24) ? { severity: text(item.severity, 24) } : {}),
        ...(text(item.message, MAX_SHORT_STRING) ? { message: text(item.message, MAX_SHORT_STRING) } : {})
      } : diagnostic('opening-source-diagnostic', item)).filter(item => Object.keys(item).length);
    return {
      contractVersion: CONTRACT_VERSION,
      ...(eventContext?.event?.id ? { sceneEvent: clone(eventContext.event) } : {}),
      hardSource,
      ...(locationFrame.details?.length || locationFrame.locationId || locationFrame.areaId
        ? { locationFrame: clone(locationFrame) }
        : {}),
      narrativeSource,
      ...(text(source.outputLanguage) ? { outputLanguage: text(source.outputLanguage) } : {}),
      diagnostics
    };
  }

  function buildOpeningDirectorEnvelope(capsule) {
    const normalized = capsule?.hardSource && capsule?.narrativeSource
      ? {
        ...(capsule.sceneEvent ? { sceneEvent: clone(capsule.sceneEvent) } : {}),
        outputLanguage: text(capsule.outputLanguage),
        hardSource: clone(capsule.hardSource),
        narrativeSource: clone(capsule.narrativeSource),
        ...(capsule.locationFrame ? { locationFrame: clone(capsule.locationFrame) } : {})
      }
      : buildOpeningSourceCapsule(capsule || {});
    return {
      contractVersion: CONTRACT_VERSION,
      ...(normalized.sceneEvent ? { sceneEvent: clone(normalized.sceneEvent) } : {}),
      proposalContract: {
        contractVersion: CONTRACT_VERSION,
        cast: {
          sceneParticipants: [{ ref: 'opening-actor@role', bindingKind: 'generated | candidate', participantKind: 'individual', candidateRef: 'required when bindingKind is candidate', name: 'required for generated unless role is supplied', role: 'stable role or descriptor' }],
          mentionedOnly: [],
          backgroundGroups: []
        },
        scenePhases: [{ id: 'phase:unique', purpose: 'planned scene development', actorRefs: ['canonical Player ref or cast.sceneParticipants ref only'] }]
      },
      outputLanguage: normalized.outputLanguage || 'zh-CN',
      sourcePurpose: normalized.narrativeSource.sourcePurpose,
      hardSource: clone(normalized.hardSource),
      narrativeSource: clone(normalized.narrativeSource),
      ...(normalized.locationFrame ? { locationFrame: clone(normalized.locationFrame) } : {})
    };
  }

  function capsuleFacts(capsule) {
    const hard = isObject(capsule?.hardSource) ? capsule.hardSource : {};
    const candidateByRef = new Map();
    for (const candidate of list(hard.actorCandidates)) {
      // Candidate binding accepts authoritative identity/alias refs only. Source
      // refs remain provenance evidence and never establish Actor identity.
      const refs = unique([candidate.ref, ...list(candidate.bindingRefs), candidate.actorTemplateId]);
      for (const ref of refs) if (ref) candidateByRef.set(ref, candidate);
    }
    const required = list(hard.participants).filter(item => item?.presence === 'required' && item.entryMode !== 'offstage');
    const forbidden = list(hard.participants).filter(item => item?.presence === 'forbidden' || item.entryMode === 'offstage');
    const requiredMentionedOnly = bounded(hard.mentionedOnly, MAX_CAST)
      .map(entry => normalizeLooseEntry(entry, hard.sourceRefs)).filter(Boolean);
    const requiredBackgroundGroups = bounded(hard.backgroundGroups, MAX_CAST)
      .map(entry => normalizeLooseEntry(entry, hard.sourceRefs)).filter(Boolean);
    const nonActorRefs = new Set([
      ...requiredMentionedOnly,
      ...requiredBackgroundGroups
    ].map(entry => firstText(entry.ref)).filter(Boolean));
    const forbiddenRefs = new Set();
    for (const participant of forbidden) for (const ref of [participant.ref, participant.actorTemplateId, ...list(participant.sourceRefs)]) if (ref) forbiddenRefs.add(String(ref));
    const playerRefs = new Set();
    for (const ref of [hard.player?.ref, hard.player?.id, hard.player?.instanceId]) {
      if (ref) playerRefs.add(String(ref));
    }
    return { hard, candidateByRef, required, requiredMentionedOnly, requiredBackgroundGroups, nonActorRefs, forbiddenRefs, playerRefs };
  }

  function participantFromCandidate(candidate, required = false) {
    if (!isObject(candidate)) return null;
    const ref = firstText(candidate.ref, candidate.candidateRef, candidate.actorTemplateId);
    if (!ref) return null;
    const result = {
      ref,
      bindingKind: 'candidate',
      candidateRef: ref,
      ...(candidate.sourceRefs?.[0] ? { sourceRef: text(candidate.sourceRefs[0], MAX_SHORT_STRING) } : {}),
      ...(firstText(candidate.name) ? { name: firstText(candidate.name) } : {}),
      ...(firstText(candidate.role) ? { role: firstText(candidate.role) } : {}),
      ...(firstText(candidate.summary) ? { summary: firstText(candidate.summary) } : {}),
      ...(firstText(candidate.currentDesire) ? { currentDesire: firstText(candidate.currentDesire) } : {}),
      ...(firstText(candidate.speechGuidance) ? { speechGuidance: firstText(candidate.speechGuidance) } : {}),
      participantKind: 'individual'
    };
    if (!result.name) result.name = ref;
    if (required) result.required = true;
    return result;
  }

  function normalizeSceneParticipant(value, facts, diagnostics) {
    if (!isObject(value)) return null;
    const kind = text(value.participantKind || value.kind, 40);
    if (kind && kind !== 'individual') {
      diagnostics.push(diagnostic('opening-plan-group-participant-stripped', 'A director group cannot occupy sceneParticipants.'));
      return null;
    }
    if (value.sceneParticipant === false || value.mentionedOnly === true || value.background === true) return null;
    const bindingKind = normalizeBindingKind(value.bindingKind || value.binding || value.bindingType)
      || 'candidate';
    const candidateRef = firstText(value.candidateRef, value.actorRef, value.actorTemplateId,
      bindingKind === 'candidate' ? value.ref : '');
    const ref = firstText(value.ref, candidateRef);
    if (!ref) return null;
    if (facts.nonActorRefs.has(ref) || facts.nonActorRefs.has(candidateRef)) {
      diagnostics.push(diagnostic('opening-plan-non-actor-participant-stripped', 'A mentioned-only or background-group requirement cannot occupy sceneParticipants.'));
      return null;
    }
    const sourceRef = firstText(value.sourceRef, value.sourceRefs?.[0]);
    if ([ref, candidateRef, sourceRef].some(item => item && facts.playerRefs.has(item))) {
      diagnostics.push(diagnostic('opening-plan-player-in-scene-cast-stripped', 'Canonical Player cannot be materialized as an NPC scene participant.'));
      return null;
    }
    if (facts.forbiddenRefs.has(ref) || (candidateRef && facts.forbiddenRefs.has(candidateRef)) || (sourceRef && facts.forbiddenRefs.has(sourceRef))) return null;
    if (bindingKind === 'generated') {
      const generated = {
        ref,
        bindingKind: 'generated',
        ...(sourceRef ? { sourceRef } : {}),
        ...(firstText(value.name, value.role, ref) ? { name: firstText(value.name, value.role, ref) } : {}),
        ...(firstText(value.role) ? { role: firstText(value.role) } : {}),
        ...(firstText(value.summary) ? { summary: firstText(value.summary) } : {}),
        ...(firstText(value.currentDesire) ? { currentDesire: firstText(value.currentDesire) } : {}),
        ...(firstText(value.speechGuidance) ? { speechGuidance: firstText(value.speechGuidance) } : {}),
        participantKind: 'individual'
      };
      if (!firstText(value.name, value.role)) {
        diagnostics.push(diagnostic('opening-plan-generated-participant-identity-missing', `Generated participant ${ref} requires a name or stable role/descriptor.`));
        return null;
      }
      return generated;
    }
    const candidate = facts.candidateByRef.get(candidateRef);
    if (!candidate) {
      diagnostics.push(diagnostic('opening-plan-unknown-candidate-ref-stripped', `Unknown candidate ref ${candidateRef || ref} was stripped.`));
      return null;
    }
    const result = participantFromCandidate({ ...candidate, ...value, ref }, false);
    if (!result) return null;
    result.bindingKind = 'candidate';
    result.candidateRef = firstText(candidate.ref, candidateRef);
    if (sourceRef) result.sourceRef = sourceRef;
    return result;
  }

  function normalizeLooseEntry(value, fallbackSourceRefs = []) {
    const result = {};
    if (typeof value === 'string') {
      const normalized = text(value, MAX_SHORT_STRING);
      if (normalized) result.text = normalized;
    } else {
      if (!isObject(value)) return null;
      const structuralRef = firstText(value.ref, value.actorTemplateId, value.templateId, value.id);
      if (structuralRef) result.ref = structuralRef;
      for (const key of ['ref', 'sourceRef', 'name', 'role', 'summary', 'reason', 'text', 'group', 'label']) {
        if (value[key] !== undefined) {
          const normalized = text(value[key], MAX_SHORT_STRING);
          if (normalized) result[key] = normalized;
        }
      }
    }
    const refs = unique([
      ...list(value?.sourceRefs),
      value?.sourceRef,
      ...list(fallbackSourceRefs)
    ]).slice(0, MAX_CAST);
    if (refs.length) result.sourceRefs = refs;
    if (isObject(value) && (value.participantKind === 'group' || value.kind === 'group')) result.participantKind = 'group';
    return Object.keys(result).length ? result : null;
  }

  function structuralRef(value) {
    return firstText(value?.ref);
  }

  function mergeLooseEntries(hardEntries, optionalEntries, reservedRefs = new Set()) {
    const merged = [];
    const seenRefs = new Set();
    const append = (entry, optional) => {
      if (merged.length >= MAX_CAST) return;
      const ref = structuralRef(entry);
      if (ref && (seenRefs.has(ref) || (optional && reservedRefs.has(ref)))) return;
      if (ref) seenRefs.add(ref);
      merged.push(entry);
    };
    for (const entry of list(hardEntries)) append(entry, false);
    for (const entry of list(optionalEntries)) append(entry, true);
    return merged;
  }

  function hardConstraints(facts) {
    const hard = facts.hard;
    return {
      canonicalLocation: clone(hard.canonicalLocation || {}),
      requiredParticipants: clone(facts.required),
      requiredBeats: clone(list(hard.requiredBeats)),
      ...(hard.openingPhrase ? { openingPhrase: clone(hard.openingPhrase) } : {}),
      initialQuestTemplateIds: unique(hard.initialQuestTemplateIds),
      stopCondition: text(hard.stopCondition),
      sourceRefs: unique(hard.sourceRefs)
    };
  }

  function basePlan(mode, capsule, facts, diagnostics, fallbackUsed) {
    const narrative = isObject(capsule?.narrativeSource) ? capsule.narrativeSource : {};
    const narratorGuidance = normalizeGuidance(narrative.narratorGuidance);
    const locationFrame = isObject(capsule?.locationFrame)
      ? clone(capsule.locationFrame)
      : (facts.hard.canonicalLocation?.details?.length
        ? {
            locationId: text(facts.hard.canonicalLocation.locationId),
            areaId: text(facts.hard.canonicalLocation.areaId),
            locationName: text(facts.hard.canonicalLocation.locationName),
            areaName: text(facts.hard.canonicalLocation.areaName),
            details: list(facts.hard.canonicalLocation.details).map(value => text(value, 360)).filter(Boolean).slice(0, 4)
          }
        : null);
    return {
      contractVersion: CONTRACT_VERSION,
      mode,
      sourcePurpose: text(narrative.sourcePurpose) || 'Generate the bounded opening scene plan.',
      ...(locationFrame ? { locationFrame } : {}),
      cast: { sceneParticipants: [], mentionedOnly: [], backgroundGroups: [] },
      scenePhases: [],
      handoff: { stopCondition: text(facts.hard.stopCondition) },
      constraints: hardConstraints(facts),
      guidance: {
        ...(narratorGuidance.length ? { narratorGuidance } : {}),
        ...(list(narrative.explicitProhibitions).length
          ? { explicitProhibitions: list(narrative.explicitProhibitions).map(value => text(value, MAX_SHORT_STRING)).filter(Boolean).slice(0, 8) }
          : {}),
        allowLegacyActorProposals: Boolean(fallbackUsed)
      },
      provenance: {
        sourceRefs: unique(facts.hard.sourceRefs),
        ...(capsule?.sceneEvent?.id ? { sceneEventId: text(capsule.sceneEvent.id, MAX_SHORT_STRING) } : {}),
        fallbackUsed: Boolean(fallbackUsed),
        capsuleContractVersion: Number(capsule?.contractVersion) || CONTRACT_VERSION
      },
      diagnostics: bounded(diagnostics, MAX_DIAGNOSTICS)
    };
  }

  function hardParticipantPlans(facts) {
    return facts.required.map(participant => {
      const hardRefs = [participant.ref, participant.actorTemplateId].filter(Boolean).map(String);
      if (hardRefs.some(ref => facts.playerRefs.has(ref))) return null;
      const refs = [participant.ref, participant.actorTemplateId].filter(Boolean).map(String);
      if (refs.some(ref => facts.nonActorRefs.has(ref))) return null;
      const candidate = refs.map(ref => facts.candidateByRef.get(ref)).find(Boolean);
      const plan = participantFromCandidate({ ...(candidate || {}), ...participant, ref: firstText(participant.ref, participant.actorTemplateId, candidate?.ref) }, true);
      return plan;
    }).filter(Boolean);
  }

  function hardPhases(facts) {
    const beats = [];
    const seenBeatIds = new Set();
    for (const beat of list(facts.hard.requiredBeats)) {
      if (beat.id && seenBeatIds.has(beat.id)) continue;
      if (beat.id) seenBeatIds.add(beat.id);
      beats.push(beat);
    }
    if (!beats.length) return [];
    const phases = [];
    const phaseCount = Math.min(beats.length, MAX_PHASES);
    for (let phaseIndex = 0; phaseIndex < phaseCount; phaseIndex += 1) {
      const start = Math.floor((phaseIndex * beats.length) / phaseCount);
      const end = Math.floor(((phaseIndex + 1) * beats.length) / phaseCount);
      const covered = beats.slice(start, end);
      const sourceBeatIds = covered.map(beat => text(beat.id, MAX_SHORT_STRING)).filter(Boolean);
      phases.push({
        id: `phase:source-coverage:${phaseIndex + 1}`,
        ...(sourceBeatIds[0] ? { beatId: sourceBeatIds[0], sourceBeatIds } : {}),
        required: true
      });
    }
    return phases;
  }

  function createFallbackOpeningPlan(capsule, diagnostics = [], options = {}) {
    const facts = capsuleFacts(capsule);
    const allDiagnostics = [
      ...list(capsule?.diagnostics),
      ...list(diagnostics),
      ...(options.reason ? [diagnostic('opening-plan-fallback', options.reason)] : [])
    ];
    const plan = basePlan('fallback', capsule, facts, allDiagnostics, true);
    plan.cast.sceneParticipants = hardParticipantPlans(facts).slice(0, MAX_CAST);
    plan.cast.mentionedOnly = facts.requiredMentionedOnly.slice(0, MAX_CAST);
    plan.cast.backgroundGroups = facts.requiredBackgroundGroups.slice(0, MAX_CAST);
    plan.scenePhases = hardPhases(facts);
    if (!plan.scenePhases.length) plan.scenePhases.push({ kind: 'establish-opening-situation', required: true });
    plan.handoff = {
      stopCondition: text(facts.hard.stopCondition),
      ...(facts.hard.openingPhrase ? { openingPhrase: clone(facts.hard.openingPhrase) } : {}),
      ...(facts.hard.canonicalLocation ? { canonicalLocation: clone(facts.hard.canonicalLocation) } : {})
    };
    return plan;
  }

  function extractProposal(value) {
    if (!isObject(value)) return null;
    if (isObject(value.openingPlan)) return value.openingPlan;
    if (isObject(value.plan)) return value.plan;
    return value;
  }

  function resolveOpeningPlan(proposal, capsule, diagnostics = [], options = {}) {
    if (!Array.isArray(diagnostics) && isObject(diagnostics)) {
      options = diagnostics;
      diagnostics = options.diagnostics || [];
    }
    const candidate = extractProposal(proposal);
    if (!candidate || Number(candidate.contractVersion) !== CONTRACT_VERSION) {
      return createFallbackOpeningPlan(capsule, [...list(diagnostics), diagnostic('opening-plan-invalid-proposal', 'Proposal is empty, malformed, or has an unsupported contract version.')], options);
    }
    const facts = capsuleFacts(capsule);
    const output = basePlan('directed', capsule, facts, [...list(capsule?.diagnostics), ...list(diagnostics)], false);
    const proposalCast = isObject(candidate.cast) ? candidate.cast : {};
    const normalizedParticipants = [];
    const seenRefs = new Set();
    const hardParticipants = hardParticipantPlans(facts);
    for (const required of hardParticipants) {
      if (seenRefs.has(required.ref)) continue;
      if (normalizedParticipants.length >= MAX_CAST) break;
      seenRefs.add(required.ref);
      normalizedParticipants.push(required);
    }
    const normalizedDirectorParticipants = [];
    // Scan a bounded prefix of proposals so invalid entries cannot crowd out valid later refs.
    for (const entry of bounded(proposalCast.sceneParticipants, MAX_CAST * 8)) {
      const normalized = normalizeSceneParticipant(entry, facts, output.diagnostics);
      if (!normalized) continue;
      if (seenRefs.has(normalized.ref)) {
        output.diagnostics.push(diagnostic('opening-plan-duplicate-ref-stripped', `Duplicate participant ref ${normalized.ref} was stripped.`));
        continue;
      }
      if (normalizedParticipants.length >= MAX_CAST) break;
      seenRefs.add(normalized.ref);
      normalizedParticipants.push(normalized);
      normalizedDirectorParticipants.push(normalized);
    }
    const normalizedDirectorMentionedOnly = bounded(proposalCast.mentionedOnly, MAX_CAST)
      .map(entry => normalizeLooseEntry(entry)).filter(Boolean);
    const normalizedDirectorBackgroundGroups = bounded(proposalCast.backgroundGroups, MAX_CAST)
      .map(entry => normalizeLooseEntry(entry)).filter(Boolean);
    const hardCategoryRefs = new Set([
      ...hardParticipants,
      ...facts.requiredMentionedOnly,
      ...facts.requiredBackgroundGroups
    ].map(structuralRef).filter(Boolean));
    output.cast.sceneParticipants = normalizedParticipants.slice(0, MAX_CAST);
    output.cast.mentionedOnly = mergeLooseEntries(
      facts.requiredMentionedOnly,
      normalizedDirectorMentionedOnly,
      new Set([...hardCategoryRefs, ...facts.requiredBackgroundGroups.map(structuralRef).filter(Boolean)])
    );
    output.cast.backgroundGroups = mergeLooseEntries(
      facts.requiredBackgroundGroups,
      normalizedDirectorBackgroundGroups,
      new Set([...hardCategoryRefs, ...facts.requiredMentionedOnly.map(structuralRef).filter(Boolean)])
    );

    const hard = hardPhases(facts);
    const hardIndexByRef = new Map();
    hard.forEach((phase, index) => {
      for (const ref of [phase.beatId, ...list(phase.sourceBeatIds)]) if (ref) hardIndexByRef.set(ref, index);
    });
    const directorHardPhases = new Map();
    const seenHardRefs = new Set();
    const seenPhaseRefs = new Set();
    const optionalEntries = [];
    const allowedPhaseRefs = new Set([...seenRefs, ...facts.playerRefs]);
    let hardCursor = 0;
    for (const phase of bounded(candidate.scenePhases, MAX_PHASES * 2)) {
      if (!isObject(phase)) continue;
      const normalized = {};
      for (const key of ['id', 'beatId', 'kind', 'actorTemplateId', 'meaning', 'literalText', 'purpose', 'developmentIntent', 'objective', 'transition', 'sourceRef', 'locationFocus', 'pressureIntent', 'relationshipIntent']) {
        if (phase[key] !== undefined) {
          const value = text(phase[key]);
          if (value) normalized[key] = value;
        }
      }
      if (phase.required === true) normalized.required = true;
      if (Array.isArray(phase.sourceRefs)) normalized.sourceRefs = unique(phase.sourceRefs).slice(0, MAX_CAST);
      if (Array.isArray(phase.sourceBeatIds)) normalized.sourceBeatIds = unique(phase.sourceBeatIds).slice(0, MAX_CAST);
      if (Array.isArray(phase.actorRefs)) {
        const requestedRefs = unique(phase.actorRefs).slice(0, MAX_CAST);
        const validRefs = requestedRefs.filter(ref => allowedPhaseRefs.has(ref));
        requestedRefs.filter(ref => !allowedPhaseRefs.has(ref)).forEach(ref => {
          output.diagnostics.push(diagnostic('opening-plan-unknown-actor-ref-stripped', `Unknown phase actor ref ${ref} was stripped.`));
        });
        if (requestedRefs.length && !validRefs.length && phase.required !== true) {
          output.diagnostics.push(diagnostic('opening-plan-phase-dropped', 'Optional Director phase had no valid structural actor refs and was dropped.'));
          continue;
        }
        normalized.actorRefs = validRefs;
      }
      if (!Object.keys(normalized).length) continue;
      const hardRef = [normalized.beatId, normalized.id, ...list(normalized.sourceBeatIds)]
        .find(ref => hardIndexByRef.has(ref));
      if (hardRef) {
        if (!directorHardPhases.has(hardRef)) directorHardPhases.set(hardRef, normalized);
        seenHardRefs.add(hardRef);
        while (hardCursor < hard.length && seenHardRefs.has(hard[hardCursor].beatId)) hardCursor += 1;
        continue;
      }
      const phaseRef = normalized.beatId || normalized.id;
      if (phaseRef && seenPhaseRefs.has(phaseRef)) continue;
      if (phaseRef) seenPhaseRefs.add(phaseRef);
      optionalEntries.push({ bucket: hardCursor, phase: normalized });
    }

    const optionalCapacity = Math.max(0, MAX_PHASES - hard.length);
    const selectedOptional = optionalEntries.slice(0, optionalCapacity);
    if (optionalEntries.length > selectedOptional.length) {
      output.diagnostics.push(diagnostic('opening-plan-phase-bound', 'Optional Director phases were omitted so hard required beats retain bounded priority.'));
    }
    const hasUsableDirectorParticipant = normalizedDirectorParticipants.some(participant => (
      participant.bindingKind === 'generated'
      || facts.candidateByRef.has(firstText(participant.candidateRef, participant.ref))
    ));
    const normalizedDirectorPhaseCount = directorHardPhases.size + optionalEntries.length;
    output.provenance.directorContribution = {
      attemptedParticipants: list(proposalCast.sceneParticipants).length,
      normalizedParticipants: normalizedDirectorParticipants.length,
      attemptedPhases: list(candidate.scenePhases).length,
      normalizedPhases: normalizedDirectorPhaseCount
    };
    if (!hasUsableDirectorParticipant && normalizedDirectorPhaseCount === 0) {
      return createFallbackOpeningPlan(capsule, [
        ...output.diagnostics,
        diagnostic('opening-plan-structural-invalid-fallback', 'Director proposal had no usable planning contribution after structural normalization.')
      ], options);
    }

    const phases = [];
    for (let index = 0; index <= hard.length; index += 1) {
      for (const entry of selectedOptional) {
        if (entry.bucket === index) phases.push(entry.phase);
      }
      if (index >= hard.length) continue;
      const required = hard[index];
      const planned = directorHardPhases.get(required.beatId) || {};
      phases.push({ ...planned, ...required, required: true });
    }
    output.scenePhases = phases.slice(0, MAX_PHASES);
    for (const key of ['handoff', 'constraints', 'guidance']) {
      if (isObject(candidate[key])) {
        for (const [field, value] of Object.entries(candidate[key])) {
          if (field === 'allowLegacyActorProposals') continue;
          if (typeof value === 'string') output[key][field] = text(value);
          else if (Array.isArray(value)) output[key][field] = clone(value).slice(0, MAX_CAST);
          else if (isObject(value)) output[key][field] = clone(value);
        }
      }
    }
    // Hard constraints are authoritative and are always restored after proposal overlay.
    output.constraints = hardConstraints(facts);
    output.handoff.stopCondition = text(facts.hard.stopCondition);
    if (facts.hard.openingPhrase) output.handoff.openingPhrase = clone(facts.hard.openingPhrase);
    output.handoff.canonicalLocation = clone(facts.hard.canonicalLocation || {});
    if (output.guidance.narratorGuidance?.length) {
      output.guidance.narratorGuidance = normalizeGuidance(output.guidance.narratorGuidance);
    }
    const authoritativeGuidance = isObject(capsule?.narrativeSource) ? capsule.narrativeSource : {};
    if (list(authoritativeGuidance.explicitProhibitions).length) {
      output.guidance.explicitProhibitions = list(authoritativeGuidance.explicitProhibitions)
        .map(value => text(value, MAX_SHORT_STRING)).filter(Boolean).slice(0, 8);
    }
    output.guidance.allowLegacyActorProposals = false;
    output.provenance.fallbackUsed = false;
    const candidateProvenance = isObject(candidate.provenance) ? candidate.provenance : {};
    for (const key of ['sourceRefs', 'sourcePurpose']) {
      if (candidateProvenance[key] !== undefined && key !== 'sourcePurpose') output.provenance[key] = unique(candidateProvenance[key]);
    }
    output.diagnostics = bounded(output.diagnostics, MAX_DIAGNOSTICS);
    return output;
  }

  return Object.freeze({
    CONTRACT_VERSION,
    projectOpeningTask,
    buildOpeningSourceCapsule,
    buildOpeningDirectorEnvelope,
    resolveOpeningPlan,
    createFallbackOpeningPlan
  });
});
