(function attachTriggerRuntime(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./quest-lifecycle.js') : root?.TextAdventureQuestLifecycle,
    typeof module === 'object' && module.exports ? require('./world-components.js') : root?.TextAdventureWorldComponents
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureTriggerRuntime = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createTriggerRuntime(questLifecycle, components) {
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
  const triggerStorageValue = components.storageValue;
  const playerEffect = e => ['player-traits','player-resource','player-attribute'].includes(e.type);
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
    else if (type === 'quest-status') {
      const matches = list(session?.quests).filter(quest => quest?.templateId === text(condition?.questTemplateId));
      if (matches.length !== 1) return { status: 'fail', code: matches.length ? 'trigger-quest-ambiguous' : 'trigger-quest-missing' };
      left = text(matches[0].status);
    } else if (type === 'quests-completed') {
      const matches = list(session?.quests).filter(quest => quest?.templateId === text(condition?.questTemplateId));
      if (matches.length !== 1) return { status: 'fail', code: matches.length ? 'trigger-quest-ambiguous' : 'trigger-quest-missing' };
      left = matches[0].status === 'completed';
      const expected = condition?.value === undefined || ['contains', 'equals'].includes(text(condition?.operator)) ? true : condition.value;
      const passed = compare(left, 'equals', expected);
      return { status: passed ? 'pass' : 'fail' };
    } else if (type === 'narrative-event-status') {
      const matches = list(session?.sceneEvents).filter(event => event?.templateRef === text(condition?.narrativeEventTemplateId));
      if (!matches.length) left = 'inactive';
      else if (matches.length === 1) left = text(matches[0].status);
      else return { status: 'fail', code: 'trigger-event-ambiguous' };
    }
    else {
      const pass = components.test(condition,session,compare);
      if (pass===null) return {status:'unsupported',code:'trigger-condition-unsupported'};
      return {status:pass ? 'pass' : 'fail'};
    }
    const passed = compare(left, text(condition?.operator), condition?.value);
    return passed === null ? { status: 'unsupported', code: 'trigger-operator-unsupported' } : { status: passed ? 'pass' : 'fail' };
  }

  function semanticBudget(session) {
    return Math.min(48, 15 + 5 * list(session?.quests).filter(quest => quest?.status === 'active').length);
  }

  function collectPlanningTriggerAssessment({ session, triggers = [], action = '' } = {}) {
    const fired = new Set(list(session?.triggerState?.firedTriggerIds));
    const eligible = [];
    const conditions = [];
    const diagnostics = [];
    for (const trigger of list(triggers)) {
      if (trigger?.runtimeStatus !== 'active' || trigger?.phase !== 'planning') continue;
      if (trigger.recurring !== true && fired.has(trigger.id)) continue;
      const semantic = list(trigger.conditions).filter(condition => ['action', 'action-text'].includes(condition?.type));
      const structural = list(trigger.conditions).filter(condition => !['action', 'action-text'].includes(condition?.type));
      const structuralResults = structural.map(condition => evaluateMechanicalCondition(condition, session));
      if (!semantic.length || structuralResults.some(result => result.status !== 'pass')) {
        if (structuralResults.some(result => result.status === 'unsupported')) diagnostics.push({ code: 'planning-trigger-structural-unsupported', triggerId: trigger.id, sourceRefs: list(trigger.sourceRefs) });
        continue;
      }
      eligible.push({ trigger, semantic });
      semantic.forEach(condition => conditions.push({ conditionId: condition.id, query: boundedText(condition.query, 1800), triggerId: trigger.id, sourceRefs: list(condition.sourceRefs) }));
    }
    const assessed = conditions.slice(0, semanticBudget(session));
    const deferredConditionIds = new Set(conditions.slice(assessed.length).map(condition => condition.conditionId));
    conditions.slice(assessed.length).forEach(condition => diagnostics.push({ code: 'planning-trigger-semantic-deferred', triggerId: condition.triggerId, conditionId: condition.conditionId, sourceRefs: condition.sourceRefs }));
    return {
      eligible,
      semanticConditions: assessed,
      deferredConditionIds,
      diagnostics,
      request: assessed.length ? {
        conditions: assessed.map(({ conditionId, query }) => ({ conditionId, query })),
        attempt: boundedText(action, 1200),
        state: { turn: Number(session?.turn) || 0, locationId: text(session?.locationState?.currentLocationId), areaId: text(session?.locationState?.currentAreaId) }
      } : null
    };
  }

  function compilePlanningTriggerPlan({ session, triggers = [], action = '', semanticResponse, transactionId, turn } = {}) {
    const assessment = collectPlanningTriggerAssessment({ session, triggers, action });
    const results = assessment.semanticConditions.length ? strictSemanticResults(semanticResponse, assessment.semanticConditions) : new Map();
    const diagnostics = [...assessment.diagnostics];
    if (assessment.semanticConditions.length && !results) diagnostics.push({ code: 'planning-trigger-semantic-unavailable' });
    const storage = { ...(session?.triggerState?.storage || {}) };
    const ops = [];
    const guidance = [];
    let sequence = 0;
    for (const { trigger, semantic } of assessment.eligible) {
      if (semantic.some(condition => assessment.deferredConditionIds.has(condition.id))) continue;
      if (!results || semantic.some(condition => results.get(condition.id) !== true)) continue;
      const writes = [];
      const stagedOps = [], stagedGuidance = [];
      const draftStorage = {...storage};
      let failed = false;
      for (const [effectIndex, effect] of list(trigger.effects).entries()) {
        if (playerEffect(effect)) {
          const planned=components.plan(effect,session,{opId:transactionId+':planning:'+String(sequence).padStart(4,'0')+':'+String(effectIndex).padStart(4,'0'),
            source:'system',reason:'planning-trigger',evidenceRefs:unique([...list(effect.sourceRefs),...list(trigger.sourceRefs),trigger.id])},[...ops,...stagedOps]);
          if (!planned) { failed=true; break; }
          stagedOps.push(...planned);
          continue;
        }
        if (effect.type === 'story') {
          const instruction = boundedText(effect.instruction || effect.value, 900);
          if (instruction) stagedGuidance.push({ id: `planning-guidance:${trigger.id}:${Number(turn) || 0}:${effectIndex}`, triggerId: trigger.id, instruction, sourceRefs: list(effect.sourceRefs || trigger.sourceRefs) });
          continue;
        }
        if (['quest-init', 'quest-progress', 'narrative-event-start'].includes(effect.type)) {
          diagnostics.push({ code: 'planning-progression-effect-deferred', triggerId: trigger.id, effectType: effect.type, sourceRefs: list(effect.sourceRefs || trigger.sourceRefs) });
          continue;
        }
        const write = resolveWrite(effect, draftStorage);
        if (!write || !triggerStorageValue(write.value)) {
          diagnostics.push({ code: 'trigger-storage-invalid-write', triggerId: trigger.id, sourceRefs: list(effect.sourceRefs || trigger.sourceRefs) });
          failed=true; break;
        }
        draftStorage[write.key] = write.value;
        writes.push(write);
      }
      if (failed) { diagnostics.push({code:'planning-trigger-not-applied',triggerId:trigger.id}); continue; }
      Object.assign(storage,draftStorage);
      ops.push(...stagedOps);
      guidance.push(...stagedGuidance);
      ops.push({
        opId: `${transactionId}:planning-trigger:${String(sequence).padStart(4, '0')}:commit`, kind: 'trigger.commit', source: 'system',
        reason: 'planning-trigger-fired', evidenceRefs: list(trigger.sourceRefs), triggerId: trigger.id,
        ...(trigger.recurring === true ? {} : { firedTriggerId: trigger.id }), storageWrites: writes, storyInstructions: []
      });
      sequence += 1;
    }
    return { ops, guidance, diagnostics, request: assessment.request };
  }

  function eventCompletionSpecification(event, narrativeEventTemplates) {
    if (event?.templateKind === 'narrative-event') {
      const template = narrativeEventTemplates?.[event.templateRef];
      if (!template || template.runtimeStatus === 'inactive') return null;
      const beats = list(template.beats).map(value => boundedText(value, 900)).filter(Boolean).slice(0, 8);
      return beats.length ? { query: boundedText(beats.join('\n'), 6000), sourceRefs: unique([...(event.sourceRefs || []), ...(template.sourceRefs || [])]), template } : null;
    }
    return null;
  }

  
  function questRewardCandidates({ session, owners, questTemplates, itemTemplates, diagnostics }) {
    const ids = unique(owners.flatMap(owner => list(owner?.effects).filter(effect => effect?.type === 'quest-progress').map(effect => effect.questTemplateId)));
    const candidates = [];
    const rewardItemTemplates = {};
    for (const questTemplateId of ids) {
      const quests = list(session?.quests).filter(quest => quest.templateId === questTemplateId);
      if (quests.length !== 1 || quests[0].status !== 'active') continue;
      const template = questTemplates[questTemplateId];
      if (!template) continue;
      const authored = template.rewards ?? template.reward;
      const hasStructured = Array.isArray(authored) ? authored.length > 0 : Boolean(authored && typeof authored === 'object');
      const brief = text(template.data?.questDesignBrief || template.questDesignBrief);
      if (!hasStructured && !/\b(?:rewards?|earns?|receives?|grants?|purse|payment)\b|奖励|报酬|赏赐/i.test(brief)) continue;
      const sourceText = [brief, hasStructured ? JSON.stringify(authored) : ''].filter(Boolean).join('\n');
      const relevant = Object.entries(itemTemplates).filter(([, item]) => text(item?.name)
        && sourceText.toLocaleLowerCase('en').includes(item.name.toLocaleLowerCase('en')));
      const options = relevant.slice(0, 16);
      for (const [id, item] of options) rewardItemTemplates[id] = item;
      candidates.push({
        questTemplateId, title: text(template.title || quests[0].title), sourceText,
        sourceRefs: unique([questTemplateId, ...list(template.data?.sourceRefs), ...list(template.sourceRefs)]),
        itemOptions: options.map(([itemTemplateId, item]) => ({ itemTemplateId, name: item.name })),
        resources: list(session?.player?.resources).map(resource => ({ resourceId: resource.id, name: resource.name || resource.id }))
      });
      if (relevant.length > options.length) diagnostics.push({ code: 'quest-reward-item-options-deferred', questTemplateId });
    }
    return { candidates, rewardItemTemplates };
  }

  function compileQuestRewards({ session, questTemplateId, candidate, semanticResponse, itemTemplates, transactionId, evidenceRefs }) {
    if (!candidate) return { ops: [], diagnostics: [] };
    const pending = reason => ({ ops: [], diagnostics: [{ code: 'quest-reward-pending', questTemplateId, reason, sourceRefs: candidate.sourceRefs }] });
    const proposals = list(semanticResponse?.questRewards).filter(entry => entry?.questTemplateId === questTemplateId);
    if (proposals.length !== 1) return pending(proposals.length ? 'ambiguous-reward-assessment' : 'reward-assessment-unavailable');
    const proposal = proposals[0];
    if (proposal.status === 'none') return { ops: [], diagnostics: [] };
    if (proposal.status !== 'ready') return pending(text(proposal.reason) || 'unresolved-reward');
    if (!Array.isArray(proposal.rewards) || !proposal.rewards.length || proposal.rewards.length > 16) return pending('invalid-reward-package');
    const quest = list(session?.quests).find(entry => entry.templateId === questTemplateId && entry.status === 'active');
    if (!quest) return { ops: [], diagnostics: [] };
    const ops = [];
    for (const [index, reward] of proposal.rewards.entries()) {
      const base = {
        opId: `${transactionId}:quest-reward:${safeId(quest.id)}:${index}`, source: 'rule',
        reason: 'Apply the complete source-bound Quest reward package.',
        evidenceRefs: unique([...evidenceRefs, ...candidate.sourceRefs, quest.id])
      };
      if (reward?.type === 'resource') {
        if (!list(session.player.resources).some(resource => resource.id === reward.resourceId && finite(resource.current))) return pending('missing-resource');
        if (!finite(reward.amount) || reward.amount <= 0 || reward.amount > 1000000) return pending('amount-unspecified');
        ops.push({ ...base, kind: 'resource.adjust', actorId: session.player.id, resourceId: reward.resourceId, delta: reward.amount });
      } else if (reward?.type === 'item') {
        const template = itemTemplates[reward.itemTemplateId];
        if (!template || !candidate.itemOptions.some(option => option.itemTemplateId === reward.itemTemplateId)) return pending('missing-item-template');
        if (!Number.isInteger(reward.quantity) || reward.quantity <= 0 || reward.quantity > 1000000) return pending('amount-unspecified');
        ops.push({
          ...base, kind: 'inventory.grant', actorId: session.player.id, itemTemplateId: reward.itemTemplateId,
          stackId: `stack:quest-reward:${safeId(quest.id)}:${safeId(reward.itemTemplateId)}`,
          name: template.name, quantity: reward.quantity,
          data: {
            ...clone(template.data || {}),
            ...(text(template.description) ? { description: template.description } : {}),
            provenance: { kind: 'quest-reward', questId: quest.id, questTemplateId, sourceRefs: candidate.sourceRefs }
          }
        });
      } else return pending('unsupported-reward');
    }
    return { ops, diagnostics: [] };
  }

  function collectStateTriggerAssessment({ session, structuralSession = session, triggers = [], acceptedDraft, questTemplates = {}, itemTemplates = {}, narrativeEventTemplates = {}, storyStartTemplate = null } = {}) {
    const fired = new Set(list(session?.triggerState?.firedTriggerIds));
    const eligible = [];
    const conditions = [];
    const diagnostics = [];
    for (const trigger of list(triggers)) {
      if (trigger?.runtimeStatus !== 'active' || trigger?.phase !== 'state') continue;
      if (trigger.recurring !== true && fired.has(trigger.id)) continue;
      if (trigger.sourceKind==='quest-trigger' && list(trigger.effects).some(effect=>effect.type==='quest-progress'
          && !list(structuralSession?.quests).some(q=>q.templateId===effect.questTemplateId && q.status==='active'))) continue;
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
        query: boundedText(condition.query, 1800),
        triggerId: trigger.id,
        sourceRefs: list(condition.sourceRefs)
      }));
    }
    const activeEvents = [];
    for (const event of list(session?.sceneEvents).filter(entry => entry?.status === 'active')) {
      if (event.templateKind === 'story-start') continue;
      const specification = eventCompletionSpecification(event, narrativeEventTemplates);
      if (!specification) {
        diagnostics.push({ code: 'event-completion-specification-unavailable', eventId: event.id, sourceRefs: list(event.sourceRefs) });
        continue;
      }
      const conditionId = `event-completion:${event.id}`;
      activeEvents.push({ event, conditionId, specification });
      conditions.push({ conditionId, query: specification.query, eventId: event.id, sourceRefs: specification.sourceRefs });
    }
    const rewardAssessment = questRewardCandidates({
      session: structuralSession,
      owners: [...eligible.map(entry => entry.trigger), ...activeEvents.map(entry => ({ effects: entry.specification.template.onCompleteEffects }))],
      questTemplates, itemTemplates, diagnostics
    });
    const catalogAssessment = questRewardCandidates({
      session: structuralSession,
      owners: [{ effects: list(structuralSession?.quests).filter(quest => quest.status === 'active')
        .map(quest => ({ type: 'quest-progress', questTemplateId: quest.templateId })) }],
      questTemplates, itemTemplates, diagnostics: []
    });
    const budget = semanticBudget(session);
    const priority = new Set(eligible.filter(({trigger})=>list(trigger.effects).some(e=>e.type==='quest-progress' &&
      list(structuralSession.quests).some(q=>q.templateId===e.questTemplateId && q.status==='active'))).map(({trigger})=>trigger.id));
    const rank = c => c.eventId || priority.has(c.triggerId) ? 0 : 1;
    conditions.sort((a,b)=>rank(a)-rank(b));
    const assessed = conditions.slice(0, budget);
    for (const condition of conditions.slice(budget)) diagnostics.push({ code: 'trigger-semantic-deferred', triggerId: condition.triggerId, conditionId: condition.conditionId, sourceRefs: condition.sourceRefs });
    return {
      eligible,
      activeEvents,
      questRewards: rewardAssessment.candidates,
      rewardItemTemplates: catalogAssessment.rewardItemTemplates,
      semanticConditions: assessed,
      deferredConditionIds: new Set(conditions.slice(budget).map(condition => condition.conditionId)),
      diagnostics,
      request: assessed.length || rewardAssessment.candidates.length ? {
        ...(rewardAssessment.candidates.length ? { questRewards: clone(rewardAssessment.candidates) } : {}),
        conditions: assessed.map(({ conditionId, query }) => ({ conditionId, query })),
        currentStory: boundedText(list(acceptedDraft?.blocks).map(block => text(block?.text)).filter(Boolean).join('\n'), 6000),
        history: list(session?.narrative?.records).slice(-8).map(record => boundedText(record?.text, 900)).filter(Boolean),
        state: {
          turn: Number(structuralSession?.turn) || 0,
          activeQuestTemplateIds: list(structuralSession?.quests).filter(quest => quest?.status === 'active').map(quest => quest.templateId).slice(0, 12),
          activeEventIds: list(structuralSession?.sceneEvents).filter(event => event?.status === 'active').map(event => event.id).slice(0, 12)
        }
      } : null
    };
  }

  function strictSemanticResults(response, requested) {
    const requestIds = new Set(list(requested).map(condition => condition.conditionId));
    const seen = new Set();
    const results = new Map();
    for (const result of list(response?.results)) {
      const satisfied = typeof result?.satisfied === 'boolean' ? result.satisfied : result?.passed;
      if (!result || !requestIds.has(result.conditionId) || seen.has(result.conditionId) || typeof satisfied !== 'boolean') return null;
      seen.add(result.conditionId);
      results.set(result.conditionId, satisfied);
    }
    return seen.size === requestIds.size ? results : null;
  }

  function resolveWrite(effect, storage) {
    const type = text(effect?.type);
    const key = text(effect?.key);
    if (!components.storageKey(key)) return null;
    if (type==='write-array') {
      const previous=storage[key] ?? [];
      if (!Array.isArray(previous)) return null;
      if (effect.operator==='clear') return {key,value:[]};
      if (effect.operator==='set') return Array.isArray(effect.value) && effect.value.every(components.scalar) ? {key,value:[...effect.value]} : null;
      const values=Array.isArray(effect.value) ? effect.value : [effect.value];
      if (!values.every(components.scalar)) return null;
      if (effect.operator==='add') return {key,value:[...new Set([...previous,...values])]};
      if (effect.operator==='remove') return {key,value:previous.filter(v=>!values.includes(v))};
      return null;
    }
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

  function materializeQuest(template, questTemplateId, owner, transactionId, index, sessionId) {
    if (!template) return null;
    const authoredSteps = list(template.steps).map(step => ({ id: text(step?.id), title: text(step?.title), status: 'locked' })).filter(step => step.id && step.title);
    const mainObjective = text(template.mainObjective || template.data?.mainObjective).trim();
    return {
      opId: `${transactionId}:progression:${String(index).padStart(4, '0')}:quest`,
      kind: 'quest.create', source: 'system', reason: 'state-trigger-quest-init',
      evidenceRefs: list(owner.sourceRefs), quest: {
        id: `quest:${stableHash(`${sessionId}\u0000${questTemplateId}`)}`, templateId: questTemplateId,
        title: text(template.title), status: 'offered', ...(mainObjective ? { mainObjective } : {}), steps: authoredSteps, rewardApplied: false, source: 'trigger',
        data: {
          ...(template.data?.questSource ? { questSource: text(template.data.questSource) } : {}),
          ...(template.data?.questStatement ? { questStatement: text(template.data.questStatement) } : {}),
          ...(template.completionCondition ? { completionCondition: clone(template.completionCondition) } : {}),
          sourceRefs: unique([...(owner.sourceRefs || []), ...(template.data?.sourceRefs || [])])
        }
      }
    };
  }

  function materializeNarrativeEvent(template, templateId, owner, structuralSession, transactionId, index, turn) {
    if (!template || template.runtimeStatus === 'inactive') return null;
    const sourceRefs = unique([...(owner.sourceRefs || []), ...(template.sourceRefs || [])]).slice(0, 16);
    return {
      opId: `${transactionId}:progression:${String(index).padStart(4, '0')}:event-start`,
      kind: 'scene-event.start', source: 'system', reason: 'progression-narrative-event-start', evidenceRefs: sourceRefs,
      event: {
        contractVersion: 1,
        id: `scene-event:${stableHash(`${structuralSession?.sessionId}\u0000${templateId}`)}`,
        templateKind: 'narrative-event', templateRef: templateId, originTriggerRef: owner.id,
        status: 'active', locationId: text(structuralSession?.locationState?.currentLocationId), areaId: text(structuralSession?.locationState?.currentAreaId),
        startedTurn: Number(turn) || 0, activeTurnCount: 0, sourceRefs
      }
    };
  }

  function compileProgressionEffects({ effects, owner, session, structuralSession, questTemplates, itemTemplates, rewardCandidates, semanticResponse, narrativeEventTemplates, transactionId, turn, sequence, storage, priorOps }) {
    const ops = [];
    const writes = [];
    const storyInstructions = [];
    const diagnostics = [];
    let blocksOwnerCommit = false;
    const pendingStorage = { ...storage };
    const queue = [...list(effects)];
    for (const [effectIndex, effect] of queue.entries()) {
      // Keep the source and its local effect separate, including queued completion effects.
      const effectId = String(sequence).padStart(5,'0') + ':' + String(effectIndex).padStart(5,'0');
      const effectEvidence = unique([...(effect?.sourceRefs || []), ...(owner?.sourceRefs || [])]);
      if (effect.type==='item-add' || effect.type==='npc-placement') {
        const base={opId:transactionId+':progression:'+effectId+':world',
          source:'rule',reason:'world-progression',evidenceRefs:unique([...effectEvidence,owner.id])};
        const template=itemTemplates[effect.itemTemplateId];
        const planned=effect.type==='npc-placement' ? components.place(effect,structuralSession,base,[...priorOps,...ops])
          : !template ? null : [{...base,kind:'inventory.grant',actorId:structuralSession.player.id,
            itemTemplateId:effect.itemTemplateId,name:template.name,quantity:effect.quantity,
            data:{...clone(template.data || {}),description:template.description || ''}}];
        if (!planned) {
          diagnostics.push({code:'world-target-unavailable',ownerId:owner.id,sourceRefs:effectEvidence});
          blocksOwnerCommit=true;
        } else ops.push(...planned);
      } else if (playerEffect(effect)) {
        const planned=components.plan(effect,structuralSession,{
          opId:transactionId+':progression:'+effectId+':player',
          source:'system',reason:'world-progression',evidenceRefs:unique([...effectEvidence,owner.id])},[...priorOps,...ops]);
        if (!planned) {
          diagnostics.push({code:'world-component-missing',ownerId:owner.id,sourceRefs:effectEvidence});
          blocksOwnerCommit=true;
        } else ops.push(...planned);
      } else if (effect.type === 'quest-init') {
        const exists = list(structuralSession?.quests).some(quest => quest?.templateId === effect.questTemplateId)
          || [...list(priorOps), ...ops].some(op => op.kind === 'quest.create' && op.quest?.templateId === effect.questTemplateId);
        if (exists) continue;
        const op = materializeQuest(questTemplates[effect.questTemplateId], effect.questTemplateId, { sourceRefs: effectEvidence }, transactionId, effectId, session?.sessionId);
        if (op) ops.push(op);
        else diagnostics.push({ code: 'progression-quest-template-unavailable', ownerId: owner.id, sourceRefs: effectEvidence });
      } else if (effect.type === 'quest-progress') {
        const quest = list(structuralSession?.quests).find(entry => entry.templateId === effect.questTemplateId);
        if (effect.questGuard==='active' && quest?.status!=='active') continue;
        if (quest && [...list(priorOps), ...ops].some(op => op.kind === 'quest.update' && op.questId === quest.id && op.status === 'completed')) continue;
        const rewards = compileQuestRewards({
          session: structuralSession, questTemplateId: effect.questTemplateId,
          candidate: list(rewardCandidates).find(entry => entry.questTemplateId === effect.questTemplateId),
          semanticResponse, itemTemplates, transactionId, evidenceRefs: effectEvidence
        });
        const planned = questLifecycle?.planQuestTerminalProgression?.(structuralSession, {
          transactionId,
          questTemplateId: effect.questTemplateId,
          evidenceRefs: effectEvidence,
          rewardOps: rewards.ops,
          ...(Array.isArray(effect.completedStepIds) ? { completedStepIds: effect.completedStepIds } : {}),
          ...(Array.isArray(effect.skippedStepIds) ? { skippedStepIds: effect.skippedStepIds } : {}),
          ...(effect.outcome ? { outcome: effect.outcome } : {}),
          ...(effect.journal ? { journal: effect.journal } : {})
        });
        if (planned?.ok && planned.ops?.length) {
          queue.push(...list(questTemplates[effect.questTemplateId]?.onCompleteEffects));
          ops.push(...planned.ops.map((op, opIndex) => ({ ...op, opId: `${transactionId}:progression:${effectId}:quest-terminal:${opIndex}` })));
          diagnostics.push(...rewards.diagnostics.map(entry => ({ ...entry, ownerId: owner.id })));
        } else {
          diagnostics.push(...list(planned?.diagnostics).map(item => ({ ...item, ownerId: owner.id, sourceRefs: effectEvidence })));
          if (planned?.code === 'quest-offered-not-accepted' || planned?.ok === false) blocksOwnerCommit = true;
        }
      } else if (effect.type === 'narrative-event-start') {
        const exists = list(structuralSession?.sceneEvents).some(event => event?.templateRef === effect.narrativeEventTemplateId)
          || [...list(priorOps), ...ops].some(op => op.kind === 'scene-event.start' && op.event?.templateRef === effect.narrativeEventTemplateId);
        if (exists) continue;
        const op = materializeNarrativeEvent(narrativeEventTemplates[effect.narrativeEventTemplateId], effect.narrativeEventTemplateId, { id: owner.id, sourceRefs: effectEvidence }, structuralSession, transactionId, effectId, turn);
        if (op) ops.push(op);
        else diagnostics.push({ code: 'progression-event-template-unavailable', ownerId: owner.id, sourceRefs: effectEvidence });
      } else if (effect.type === 'story') {
        const instruction = text(effect.instruction || effect.value);
        if (instruction && (Number(turn) || 0) > 0) storyInstructions.push({
          id: `trigger-story:${owner.id}:${Number(turn) || 0}:${effectIndex}`, triggerId: owner.id, instruction,
          createdTurn: Number(turn) || 0, sourceRefs: effectEvidence
        });
      } else {
        const write = resolveWrite(effect, pendingStorage);
        if (!write || !triggerStorageValue(write.value)) {
          diagnostics.push({ code: 'trigger-storage-invalid-write', ownerId: owner.id, sourceRefs: effectEvidence });
          blocksOwnerCommit = true;
          continue;
        }
        pendingStorage[write.key] = write.value;
        writes.push(write);
      }
    }
    if (!blocksOwnerCommit) Object.assign(storage, pendingStorage);
    return { ops, writes, storyInstructions, diagnostics, blocksOwnerCommit };
  }

  function compileStateTriggerOps({ session, structuralSession = session, triggers = [], acceptedDraft, semanticResponse, questTemplates = {}, itemTemplates = {}, narrativeEventTemplates = {}, storyStartTemplate = null, transactionId, turn } = {}) {
    const assessment = collectStateTriggerAssessment({ session, structuralSession, triggers, acceptedDraft, questTemplates, itemTemplates, narrativeEventTemplates, storyStartTemplate });
    const results = assessment.semanticConditions.length
      ? strictSemanticResults(semanticResponse, assessment.semanticConditions)
      : new Map();
    const diagnostics = [...assessment.diagnostics];
    if (assessment.semanticConditions.length && !results) diagnostics.push({ code: 'trigger-semantic-unavailable' });
    const fired = new Set(list(session?.triggerState?.firedTriggerIds));
    const storage = { ...(structuralSession?.triggerState?.storage || {}) };
    const ops = [];
    let sequence = 0;
    // A direct DM decision can complete a quest before the trigger pass. Run the same
    // completion effects exactly once, keyed by the transition rather than past prose.
    for (const quest of list(structuralSession?.quests)) {
      if (quest.status!=='completed' || !list(session?.quests).some(q=>q.id===quest.id && q.status==='active')) continue;
      const effects=list(questTemplates[quest.templateId]?.onCompleteEffects);
      if (!effects.length) continue;
      const owner={id:'quest-completion:'+quest.id,sourceRefs:[quest.id]};
      const compiled=compileProgressionEffects({effects,owner,session,structuralSession,questTemplates,itemTemplates,
        rewardCandidates:assessment.questRewards,semanticResponse,narrativeEventTemplates,transactionId,turn,sequence,storage,priorOps:ops});
      diagnostics.push(...compiled.diagnostics);
      if (compiled.blocksOwnerCommit) continue;
      ops.push(...compiled.ops,{opId:transactionId+':trigger:'+String(sequence).padStart(4,'0')+':commit',
        kind:'trigger.commit',source:'system',reason:'quest-completion',evidenceRefs:[quest.id],triggerId:owner.id,
        storageWrites:compiled.writes,storyInstructions:compiled.storyInstructions});
      sequence+=1;
    }
    for (const { trigger, semantic } of assessment.eligible) {
      if (semantic.some(condition => assessment.deferredConditionIds.has(condition.id))) continue;
      if (semantic.length && (!results || semantic.some(condition => results.get(condition.id) !== true))) continue;
      const compiled = compileProgressionEffects({ effects: trigger.effects, owner: trigger, session, structuralSession, questTemplates, itemTemplates, rewardCandidates: assessment.questRewards, semanticResponse, narrativeEventTemplates, transactionId, turn, sequence, storage, priorOps: ops });
      diagnostics.push(...compiled.diagnostics);
      if (compiled.blocksOwnerCommit) {
        continue;
      }
      ops.push(...compiled.ops);
      if (trigger.recurring && !compiled.ops.length && !compiled.writes.length && !compiled.storyInstructions.length && list(trigger.effects).every(playerEffect)) {
        sequence+=1;
        continue;
      }
      ops.push({
        opId: `${transactionId}:trigger:${String(sequence).padStart(4, '0')}:commit`,
        kind: 'trigger.commit', source: 'system', reason: 'state-trigger-fired', evidenceRefs: list(trigger.sourceRefs),
        triggerId: trigger.id, ...(trigger.recurring === true ? {} : { firedTriggerId: trigger.id }),
        storageWrites: compiled.writes, storyInstructions: compiled.storyInstructions
      });
      sequence += 1;
    }
    for (const event of list(session?.sceneEvents).filter(entry => entry?.status === 'active')) {
      const progressEvidence = unique([event.id, ...list(event.sourceRefs)]);
      if (event.templateKind === 'story-start') {
        ops.push({
          opId: `${transactionId}:event:${safeId(event.id)}:complete`, kind: 'scene-event.complete', source: 'system',
          reason: 'Converge a legacy active Story Start to the completed Turn 0 opening lifecycle.', evidenceRefs: progressEvidence,
          eventId: event.id, completedTurn: Number(event.startedTurn) || 0
        });
        diagnostics.push({ code: 'story-start-lifecycle-converged', eventId: event.id, sourceRefs: progressEvidence });
        continue;
      }
      ops.push({
        opId: `${transactionId}:event:${safeId(event.id)}:progress`, kind: 'scene-event.progress', source: 'system',
        reason: 'Committed ordinary turn progressed the active Event once.', evidenceRefs: progressEvidence, eventId: event.id
      });
      const assessmentEntry = assessment.activeEvents.find(entry => entry.event.id === event.id);
      if (!assessmentEntry || assessment.deferredConditionIds.has(assessmentEntry.conditionId) || !results || results.get(assessmentEntry.conditionId) !== true) continue;
      const template = assessmentEntry.specification.template;
      const owner = { id: `event-completion:${event.id}`, sourceRefs: assessmentEntry.specification.sourceRefs };
      const compiled = compileProgressionEffects({ effects: template.onCompleteEffects, owner, session, structuralSession, questTemplates, itemTemplates, rewardCandidates: assessment.questRewards, semanticResponse, narrativeEventTemplates, transactionId, turn, sequence, storage, priorOps: ops });
      diagnostics.push(...compiled.diagnostics);
      if (compiled.blocksOwnerCommit) continue;
      ops.push({
        opId: `${transactionId}:event:${safeId(event.id)}:complete`, kind: 'scene-event.complete', source: 'system',
        reason: 'Structured semantic assessment confirmed the exact active Event completion condition.', evidenceRefs: assessmentEntry.specification.sourceRefs,
        eventId: event.id, completedTurn: Number(turn) || 0
      });
      ops.push(...compiled.ops);
      if (compiled.writes.length || compiled.storyInstructions.length) {
        ops.push({
          opId: `${transactionId}:trigger:${String(sequence).padStart(4,'0')}:event:${safeId(event.id)}:effects`, kind: 'trigger.commit', source: 'system', reason: 'event-completion-effects',
          evidenceRefs: assessmentEntry.specification.sourceRefs, triggerId: owner.id, storageWrites: compiled.writes, storyInstructions: compiled.storyInstructions
        });
      }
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
    if (existing) return {
      created: false,
      event: clone(existing),
      op: null,
      completionOp: existing.status === 'active' ? {
        opId: `op:${safeId(transactionId || 'turn-0')}:scene-event-complete`,
        kind: 'scene-event.complete', source: 'system',
        reason: 'Complete the accepted Turn 0 Story Start opening lifecycle.',
        evidenceRefs: unique([existing.id, ...list(existing.sourceRefs)]),
        eventId: existing.id, completedTurn: 0
      } : null
    };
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
      },
      completionOp: {
        opId: `op:${safeId(transactionId || 'turn-0')}:scene-event-complete`,
        kind: 'scene-event.complete', source: 'system',
        reason: 'Complete the accepted Turn 0 Story Start opening lifecycle.',
        evidenceRefs: unique([event.id, ...sourceRefs]),
        eventId: event.id,
        completedTurn: 0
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
      participantRequirements: clone(list(storyStart.participants)),
      ...(Array.isArray(storyStart.mentionedOnly)
        ? { mentionedOnlyRequirements: clone(storyStart.mentionedOnly.slice(0, 16)) }
        : {}),
      ...(Array.isArray(storyStart.backgroundGroups)
        ? { backgroundGroupRequirements: clone(storyStart.backgroundGroups.slice(0, 16)) }
        : {}),
      requiredBeats: clone(list(storyStart.beats).slice(0, 24)),
      ...(storyStart.openingPhrase ? { openingPhrase: clone(storyStart.openingPhrase) } : {}),
      stopCondition: boundedText(storyStart.stopCondition, 500),
      openingGuidance: boundedGuidance,
      ...(openingTask ? { openingTask: clone(openingTask) } : {}),
      locationFrame: boundedLocationFrame,
      sourceRefs: unique(event.sourceRefs).slice(0, 16)
    };
  }

  return Object.freeze({
    materializeQuest, bootstrapStoryStartEvent, buildStoryStartEventContext, storyStartEventId, storyStartTriggerRef, evaluateMechanicalCondition, collectPlanningTriggerAssessment, compilePlanningTriggerPlan, collectStateTriggerAssessment, compileStateTriggerOps, strictSemanticResults, semanticBudget });
});
