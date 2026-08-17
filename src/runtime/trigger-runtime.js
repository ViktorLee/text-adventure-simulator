(function attachTriggerRuntime(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureTriggerRuntime = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createTriggerRuntime() {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const unique = values => [...new Set(values.filter(Boolean).map(String))];
  const safeId = value => String(value).normalize('NFKC').replace(/[^\p{L}\p{N}._:-]+/gu, '-');
  const MAX_OPENING_GUIDANCE_STRING = 1800;
  const MAX_OPENING_GUIDANCE_TOTAL = 3600;
  const boundedText = (value, limit = 1200) => {
    const normalized = String(value || '').trim();
    if (normalized.length <= limit) return normalized;
    const edge = Math.floor((limit - 5) / 2);
    return `${normalized.slice(0, edge)} ... ${normalized.slice(-edge)}`;
  };
  const stableHash = value => {
    let hash = 2166136261;
    for (const character of String(value)) {
      hash ^= character.codePointAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  };

  function storyStartTriggerRef(storyStartId) {
    return `trigger:bootstrap:story-start:${safeId(storyStartId)}`;
  }

  function storyStartEventId(sessionId, storyStartId) {
    return `scene-event:story-start:${stableHash(`${sessionId}\u0000${storyStartId}`)}`;
  }

  function bootstrapStoryStartEvent({ session, storyStart, transactionId, opening = false } = {}) {
    if (!opening || !session || !storyStart?.id || Number(session.turn) !== 0) return null;
    const existing = list(session.sceneEvents).find(event => event.templateKind === 'story-start' && event.templateRef === String(storyStart.id));
    if (existing) return { created: false, event: clone(existing), op: null };
    const sourceRefs = unique([storyStart.id, ...list(storyStart.sourceRefs)]).slice(0, 16);
    const event = {
      contractVersion: 1,
      id: storyStartEventId(session.sessionId, storyStart.id),
      templateKind: 'story-start',
      templateRef: String(storyStart.id),
      originTriggerRef: storyStartTriggerRef(storyStart.id),
      status: 'active',
      locationId: String(storyStart.startLocationId || ''),
      areaId: String(storyStart.startAreaId || ''),
      startedTurn: 0,
      activeTurnCount: 1,
      sourceRefs
    };
    return {
      created: true,
      event: clone(event),
      op: {
        opId: `op:${safeId(transactionId || 'turn-0')}:scene-event-start`,
        kind: 'scene-event.start',
        source: 'story-start',
        reason: 'Activate the deterministic Story Start scene event for the opening turn.',
        evidenceRefs: sourceRefs,
        event
      }
    };
  }

  function buildStoryStartEventContext({ event, storyStart, sourcePurpose, openingGuidance, openingTask, locationFrame } = {}) {
    if (!event || !storyStart) return null;
    const location = list(storyStart.locations).find(entry => String(entry?.id || '') === event.locationId) || {};
    const area = list(location.areas).find(entry => String(entry?.id || '') === event.areaId) || {};
    const details = unique([
      ...list(location.details || location.features).map(value => value?.summary || value?.description || value),
      ...list(area.details || area.features).map(value => value?.summary || value?.description || value),
      ...list(locationFrame?.details).map(value => value?.summary || value?.description || value)
    ]).map(value => boundedText(value, 360)).filter(Boolean).slice(0, 4);
    const boundedLocationFrame = {
      ...(clone(locationFrame) || {}),
      locationId: event.locationId,
      areaId: event.areaId,
      ...(details.length ? { details } : {})
    };
    const beatTexts = list(storyStart.beats).flatMap(beat => {
      if (typeof beat === 'string') return [beat];
      if (!beat || typeof beat !== 'object') return [];
      return ['meaning', 'literalText', 'text', 'description']
        .map(field => String(beat[field] || '').trim()).filter(Boolean);
    }).flatMap(value => {
      const adaptablePrefix = 'Adaptable Story Start theme: ';
      const exactSources = [value];
      if (value.startsWith(adaptablePrefix)) exactSources.push(value.slice(adaptablePrefix.length));
      return exactSources;
    });
    const duplicatesBeatSource = guidance => beatTexts.some(beatText => {
      if (beatText === guidance) return true;
      if (beatText.length < 480 || guidance.length < 480) return false;
      const head = guidance.slice(0, 240);
      const tail = guidance.slice(-240);
      const headIndex = beatText.indexOf(head);
      const tailIndex = beatText.lastIndexOf(tail);
      return headIndex >= 0 && tailIndex >= headIndex + head.length;
    });
    const boundedGuidance = [];
    const seenGuidance = new Set();
    let remainingGuidance = MAX_OPENING_GUIDANCE_TOTAL;
    for (const value of list(openingGuidance)) {
      if (remainingGuidance <= 0 || boundedGuidance.length >= 12) break;
      const projected = boundedText(value, Math.min(MAX_OPENING_GUIDANCE_STRING, remainingGuidance));
      if (!projected || seenGuidance.has(projected) || duplicatesBeatSource(projected)) continue;
      seenGuidance.add(projected);
      boundedGuidance.push(projected);
      remainingGuidance -= projected.length;
    }
    return {
      contractVersion: 1,
      event: {
        id: String(event.id), templateKind: event.templateKind, templateRef: event.templateRef,
        originTriggerRef: event.originTriggerRef, locationId: event.locationId, areaId: event.areaId
      },
      sourcePurpose: boundedText(sourcePurpose || storyStart.sourcePurpose || 'Generate the bounded opening scene plan.', 500),
      participantRequirements: clone(list(storyStart.participants).slice(0, 16)),
      requiredBeats: clone(list(storyStart.beats).slice(0, 24)),
      ...(storyStart.openingPhrase ? { openingPhrase: clone(storyStart.openingPhrase) } : {}),
      stopCondition: boundedText(storyStart.stopCondition, 500),
      openingGuidance: boundedGuidance,
      ...(openingTask ? { openingTask: clone(openingTask) } : {}),
      locationFrame: boundedLocationFrame,
      sourceRefs: unique(event.sourceRefs).slice(0, 16)
    };
  }

  return Object.freeze({ bootstrapStoryStartEvent, buildStoryStartEventContext, storyStartEventId, storyStartTriggerRef });
});
