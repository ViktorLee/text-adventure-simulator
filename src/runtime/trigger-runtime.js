(function attachTriggerRuntime(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureTriggerRuntime = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createTriggerRuntime() {
  'use strict';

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


  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const text = value => typeof value === 'string' ? value.trim() : '';
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const triggerStorageValue = value => typeof value === 'boolean' || typeof value === 'string' || finite(value);
  const fallbackStorageValue = type => type === 'boolean' ? false : type === 'number' ? 0 : '';

  function storageValue(storage, key, type) {
    const value = storage && typeof storage === 'object' ? storage[key] : undefined;
    return (type === 'boolean' ? typeof value === 'boolean' : type === 'number' ? finite(value) : typeof value === 'string')
      ? value
      : fallbackStorageValue(type);
  }

  function compare(left, operator, right) {
    if (operator === 'equals') return left === right;
    if (operator === 'notEquals') return left !== right;
    if (operator === 'contains') return typeof left === 'string' && left.includes(String(right));
    if (operator === 'notContains') return typeof left === 'string' && !left.includes(String(right));
    if (operator === 'greaterThan') return left > right;
    if (operator === 'lessThan') return left < right;
    if (operator === 'greaterThanOrEqual') return left >= right;
    if (operator === 'lessThanOrEqual') return left <= right;
    return null;
  }

  function evaluateMechanicalCondition(condition, session) {
    const type = text(condition?.type);
    const storage = session?.triggerState?.storage || {};
    const location = text(session?.locationState?.currentLocationId);
    const area = text(session?.locationState?.currentAreaId);
    let left;
    if (type === 'game-tick') left = Number(session?.turn) || 0;
    else if (type === 'party-location') left = location;
    else if (type === 'party-area') left = area;
    else if (type === 'read-boolean') left = storageValue(storage, text(condition?.key), 'boolean');
    else if (type === 'read-string') left = storageValue(storage, text(condition?.key), 'string');
    else if (type === 'read-number') left = storageValue(storage, text(condition?.key), 'number');
    else return { status: 'unsupported', code: 'trigger-condition-unsupported' };
    const passed = compare(left, text(condition?.operator), condition?.value);
    return passed === null ? { status: 'unsupported', code: 'trigger-operator-unsupported' } : { status: passed ? 'pass' : 'fail' };
  }

  function semanticBudget(session) {
    return 15 + 5 * list(session?.quests).filter(quest => quest?.status === 'active').length;
  }

  function collectStateTriggerAssessment({ session, structuralSession = session, triggers = [], acceptedDraft } = {}) {
    const fired = new Set(list(session?.triggerState?.firedTriggerIds));
    const eligible = [];
    const conditions = [];
    const diagnostics = [];
    for (const trigger of list(triggers)) {
      if (trigger?.runtimeStatus !== 'active' || trigger?.phase !== 'state') continue;
      if (trigger.recurring !== true && fired.has(trigger.id)) continue;
      const structural = list(trigger.conditions).filter(condition => condition?.type !== 'story');
      const result = structural.map(condition => evaluateMechanicalCondition(condition, structuralSession));
      if (result.some(item => item.status !== 'pass')) {
        if (result.some(item => item.status === 'unsupported')) diagnostics.push({ code: 'trigger-structural-unsupported', triggerId: trigger.id, sourceRefs: list(trigger.sourceRefs) });
        continue;
      }
      const semantic = list(trigger.conditions).filter(condition => condition?.type === 'story');
      eligible.push({ trigger, semantic });
      semantic.forEach(condition => conditions.push({
        conditionId: condition.id,
        query: condition.query,
        triggerId: trigger.id,
        sourceRefs: list(condition.sourceRefs)
      }));
    }
    const budget = semanticBudget(session);
    const assessed = conditions.slice(0, budget);
    for (const condition of conditions.slice(budget)) diagnostics.push({ code: 'trigger-semantic-deferred', triggerId: condition.triggerId, conditionId: condition.conditionId, sourceRefs: condition.sourceRefs });
    return {
      eligible,
      semanticConditions: assessed,
      deferredConditionIds: new Set(conditions.slice(budget).map(condition => condition.conditionId)),
      diagnostics,
      request: assessed.length ? {
        conditions: assessed.map(({ conditionId, query }) => ({ conditionId, query })),
        currentStory: list(acceptedDraft?.blocks).map(block => text(block?.text)).filter(Boolean).join('\n'),
        history: list(session?.narrative?.records).slice(-8).map(record => text(record?.text)).filter(Boolean)
      } : null
    };
  }

  function strictSemanticResults(response, requested) {
    const requestIds = new Set(list(requested).map(condition => condition.conditionId));
    const seen = new Set();
    const results = new Map();
    for (const result of list(response?.results)) {
      if (!result || !requestIds.has(result.conditionId) || seen.has(result.conditionId) || typeof result.passed !== 'boolean') return null;
      seen.add(result.conditionId);
      results.set(result.conditionId, result.passed);
    }
    return seen.size === requestIds.size ? results : null;
  }

  function resolveWrite(effect, storage) {
    const type = text(effect?.type);
    const key = text(effect?.key);
    if (!key) return null;
    if (type === 'write-boolean') {
      const current = storageValue(storage, key, 'boolean');
      if (effect.operator === 'toggle') return { key, value: !current };
      return typeof effect.value === 'boolean' && effect.operator === 'set' ? { key, value: effect.value } : null;
    }
    if (type === 'write-string') return effect.operator === 'set' && typeof effect.value === 'string' ? { key, value: effect.value } : null;
    if (type !== 'write-number' || !finite(effect.value)) return null;
    const current = storageValue(storage, key, 'number');
    const next = effect.operator === 'set' ? effect.value
      : effect.operator === 'add' ? current + effect.value
        : effect.operator === 'subtract' ? current - effect.value
          : effect.operator === 'multiply' ? current * effect.value
            : effect.operator === 'divide' && effect.value !== 0 ? current / effect.value : NaN;
    return finite(next) ? { key, value: next } : null;
  }

  function materializeQuest(template, trigger, transactionId, index) {
    if (!template) return null;
    const steps = list(template.steps).map(step => ({ id: text(step?.id), title: text(step?.title), status: 'locked' }));
    return {
      opId: `${transactionId}:trigger:${String(index).padStart(4, '0')}:quest`,
      kind: 'quest.create', source: 'system', reason: 'state-trigger-quest-init',
      evidenceRefs: list(trigger.sourceRefs), quest: {
        id: `quest:${trigger.id}`, templateId: trigger.effects.find(effect => effect.type === 'quest-init')?.questTemplateId,
        title: text(template.title), status: 'offered', steps, rewardApplied: false, source: 'trigger',
        data: { sourceRefs: list(trigger.sourceRefs) }
      }
    };
  }

  function compileStateTriggerOps({ session, structuralSession = session, triggers = [], acceptedDraft, semanticResponse, questTemplates = {}, transactionId, turn } = {}) {
    const assessment = collectStateTriggerAssessment({ session, structuralSession, triggers, acceptedDraft });
    const results = assessment.semanticConditions.length
      ? strictSemanticResults(semanticResponse, assessment.semanticConditions)
      : new Map();
    const diagnostics = [...assessment.diagnostics];
    if (assessment.semanticConditions.length && !results) diagnostics.push({ code: 'trigger-semantic-unavailable' });
    const fired = new Set(list(session?.triggerState?.firedTriggerIds));
    const storage = { ...(session?.triggerState?.storage || {}) };
    const ops = [];
    let sequence = 0;
    for (const { trigger, semantic } of assessment.eligible) {
      if (semantic.some(condition => assessment.deferredConditionIds.has(condition.id))) continue;
      if (semantic.length && (!results || semantic.some(condition => results.get(condition.id) !== true))) continue;
      const writes = [];
      const storyInstructions = [];
      let questOp = null;
      let valid = true;
      for (const [effectIndex, effect] of list(trigger.effects).entries()) {
        if (effect.type === 'quest-init') {
          const exists = list(session?.quests).some(quest => quest?.templateId === effect.questTemplateId)
            || ops.some(op => op.kind === 'quest.create' && op.quest?.templateId === effect.questTemplateId);
          if (!exists) {
            const template = questTemplates[effect.questTemplateId];
            questOp = materializeQuest(template, trigger, transactionId, sequence);
            if (!questOp) valid = false;
          }
        } else if (effect.type === 'story') {
          if ((Number(turn) || 0) > 0) storyInstructions.push({
            id: `trigger-story:${trigger.id}:${Number(turn) || 0}:${effectIndex}`, triggerId: trigger.id, instruction: effect.instruction,
            createdTurn: Number(turn) || 0, sourceRefs: list(effect.sourceRefs || trigger.sourceRefs)
          });
        } else {
          const write = resolveWrite(effect, storage);
          if (!write || !triggerStorageValue(write.value)) { valid = false; break; }
          storage[write.key] = write.value;
          writes.push(write);
        }
      }
      if (!valid) {
        diagnostics.push({ code: 'trigger-storage-invalid-write', triggerId: trigger.id, sourceRefs: list(trigger.sourceRefs) });
        continue;
      }
      if (questOp) ops.push({ ...questOp, opId: `${transactionId}:trigger:${String(sequence).padStart(4, '0')}:quest` });
      ops.push({
        opId: `${transactionId}:trigger:${String(sequence).padStart(4, '0')}:commit`,
        kind: 'trigger.commit', source: 'system', reason: 'state-trigger-fired', evidenceRefs: list(trigger.sourceRefs),
        triggerId: trigger.id, ...(trigger.recurring === true ? {} : { firedTriggerId: trigger.id }),
        storageWrites: writes, storyInstructions
      });
      sequence += 1;
    }
    return { ops, diagnostics, request: assessment.request };
  }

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

  return Object.freeze({ bootstrapStoryStartEvent, buildStoryStartEventContext, storyStartEventId, storyStartTriggerRef, evaluateMechanicalCondition, collectStateTriggerAssessment, compileStateTriggerOps, strictSemanticResults, semanticBudget });
});
