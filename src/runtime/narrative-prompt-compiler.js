(function attachNarrativePromptCompiler(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./rule-resolver.js') : root?.TextAdventureRuleResolver,
    typeof module === 'object' && module.exports ? require('./opening-quality-policy.js') : root?.TextAdventureOpeningQualityPolicy,
    typeof module === 'object' && module.exports ? require('./history-runtime.js') : root?.TextAdventureHistoryRuntime
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureNarrativePromptCompiler = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createNarrativePromptCompiler(ruleResolver, openingQualityPolicy, historyRuntime) {
  'use strict';

  const TASK_MODULE_MATCHERS = Object.freeze([
    ['general', new Set(['howtousethenarrator', 'turnstructure', 'turnboundariesandendings', 'playeragency', 'policy'])],
    ['opening', new Set(['opening', 'openingstructure', 'initialstart', 'start'])],
    ['movement', new Set(['movement', 'move', 'travel', 'journey', 'departure', 'arrival'])],
    ['combat', new Set(['combat', 'battle', 'conflict', 'fight'])],
    ['downtime', new Set(['downtime', 'rest', 'daily', 'shopping', 'quietconversation'])],
    ['dialogue', new Set(['dialogue', 'conversation', 'speech', 'social'])],
    ['characterBehavior', new Set(['characterbehavior', 'characterbehaviour', 'behavior', 'behaviour', 'npcbehavior', 'npcbehaviour'])],
    ['storyBeat', new Set(['storybeat', 'story', 'beat', 'narrative'])],
    ['style', new Set(['style', 'styleprinciples', 'voice', 'presentation'])]
  ]);
  const DEFAULT_BUDGETS = Object.freeze({
    system: 2500,
    task: 6000,
    continuity: 5400,
    actors: 4500,
    action: 3500,
    outputSpec: 2000
  });
  const TASK_METADATA_KEYS = new Set(['source', 'sourceref', 'sourcehash', 'taskversion', 'validationstatus', 'diagnostics', 'schemaversion', 'id']);
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const list = value => Array.isArray(value) ? value : [];
  const text = (value, fallback = '') => String(value ?? '').trim() || fallback;
  const chars = value => Array.from(text(value));
  const bounded = (value, limit = 600) => {
    const source = chars(value);
    return source.length <= limit ? source.join('') : `…${source.slice(-limit).join('')}`;
  };
  const stable = value => {
    if (Array.isArray(value)) return value.map(stable);
    if (isObject(value)) return Object.fromEntries(Object.keys(value).sort((left, right) => left.localeCompare(right, 'en')).map(key => [key, stable(value[key])]));
    return value;
  };
  const serialized = (value, space = 0) => {
    const source = JSON.stringify(value, null, space);
    return typeof source === 'string' ? source : '';
  };
  const normalizedText = value => text(typeof value === 'string' ? value : serialized(value)).normalize('NFKC').replace(/\s+/gu, ' ').trim().toLocaleLowerCase('und');
  const hasValue = value => value !== undefined && value !== null && value !== '';
  const unique = values => [...new Set(values.filter(hasValue).map(String))];
  const normalizeForbiddenOutcomeClaims = values => {
    if (typeof ruleResolver?.normalizeForbiddenOutcomeClaims === 'function') {
      return ruleResolver.normalizeForbiddenOutcomeClaims(values);
    }
    const allowed = new Set([
      'successful execution', 'confirmed hit', 'damage', 'wound', 'death',
      'resource/status/inventory/equipment change', 'location/area/presence change',
      'Quest/Relationship/Canon/permanent fact', 'transaction completion',
      'consent/commitment', 'other permanent state change'
    ]);
    return unique(Array.isArray(values) ? values : [values]).filter(value => allowed.has(value));
  };

  function stripTaskMetadata(value) {
    if (Array.isArray(value)) return value.map(stripTaskMetadata);
    if (!isObject(value)) return clone(value);
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !TASK_METADATA_KEYS.has(taskModeKey(key)))
      .map(([key, entry]) => [key, stripTaskMetadata(entry)]));
  }

  function compactInputSource(brief) {
    const raw = text(brief?.playerInputSource || brief?.actionSource || brief?.inputSource).toLocaleLowerCase('en');
    if (brief?.scene?.mode === 'opening' || raw === 'opening') return 'opening';
    if (/ui|typed|command|button|menu/iu.test(raw)) return 'typed-command';
    return 'free-text';
  }

  function taskModeKey(value) {
    return text(value).normalize('NFKC').toLocaleLowerCase('en').replace(/[^a-z0-9\p{Script=Han}]+/gu, '');
  }

  function moduleMatchesTurn(moduleKey, turnMode) {
    const normalized = taskModeKey(moduleKey);
    if (!normalized || normalized === 'custom') return true;
    const mode = taskModeKey(turnMode);
    const matched = TASK_MODULE_MATCHERS.find(([, keys]) => keys.has(normalized));
    if (!matched) return false;
    const [category] = matched;
    if (category === 'general') return true;
    if (category === 'opening') return mode === 'opening' || mode === 'initialstart';
    if (category === 'movement') return ['move', 'travel', 'movement', 'journey'].includes(mode);
    if (category === 'combat') return mode === 'combat' || mode === 'attack' || mode === 'conflict';
    if (category === 'downtime') return ['downtime', 'daily', 'shopping', 'quietconversation', 'conversation', 'freeaction'].includes(mode);
    if (category === 'dialogue') return ['dialogue', 'conversation', 'social', 'freeaction', 'quietconversation', 'opening'].includes(mode);
    if (category === 'storyBeat') return !['opening', 'move', 'travel', 'combat', 'attack'].includes(mode);
    return true;
  }

  function compileEffectiveTaskPolicy(aiTask, turnMode, options = {}) {
    const taskName = text(aiTask?.taskName, text(options.taskName, 'generateStory'));
    const rawContent = aiTask?.rawContent;
    const modules = [];
    const omitted = [];
    const deduped = [];
    const frameworkTexts = new Set([
      ...list(options.frameworkOwnedTexts).map(normalizedText),
      ...list(options.frameworkOwnedModules).map(normalizedText)
    ].filter(Boolean));
    if (typeof rawContent === 'string') {
      modules.push({ key: 'custom', value: rawContent });
    } else if (isObject(rawContent)) {
      Object.entries(rawContent).forEach(([key, value]) => {
        if (TASK_METADATA_KEYS.has(taskModeKey(key))) {
          omitted.push({ module: key, reason: 'metadata' });
          return;
        }
        modules.push({ key, value: stripTaskMetadata(value) });
      });
    } else if (hasValue(rawContent)) {
      modules.push({ key: 'custom', value: rawContent });
    }
    const selected = [];
    const seenContent = new Map();
    modules.sort((left, right) => {
      const leftCustom = taskModeKey(left.key) === 'custom';
      const rightCustom = taskModeKey(right.key) === 'custom';
      return Number(rightCustom) - Number(leftCustom);
    });
    modules.forEach(({ key, value }) => {
      const custom = taskModeKey(key) === 'custom';
      const recognized = TASK_MODULE_MATCHERS.some(([, keys]) => keys.has(taskModeKey(key)));
      if (!custom && !recognized) {
        omitted.push({ module: key, reason: 'unknown-module' });
        return;
      }
      if (!custom && !moduleMatchesTurn(key, turnMode)) {
        omitted.push({ module: key, reason: 'turn-mode' });
        return;
      }
      const contentKey = normalizedText(value);
      if (contentKey && frameworkTexts.has(contentKey)) {
        omitted.push({ module: key, reason: 'framework-owned' });
        return;
      }
      if (contentKey && seenContent.has(contentKey)) {
        deduped.push({ module: key, retained: seenContent.get(contentKey), contentCharacters: chars(serialized(value)).length });
        return;
      }
      if (contentKey) seenContent.set(contentKey, key);
      selected.push({ module: key, value: clone(value), recognized: custom || recognized });
    });
    selected.sort((left, right) => (taskModeKey(left.module) === 'custom' ? -1 : 0) - (taskModeKey(right.module) === 'custom' ? -1 : 0));
    const policy = Object.fromEntries(selected.map(entry => [entry.module, entry.value]));
    const diagnostics = {
      selectedTaskModules: selected.map(entry => entry.module),
      omittedTaskModules: omitted.map(entry => entry.module),
      retainedUnknownTaskModules: selected.filter(entry => !entry.recognized).map(entry => entry.module),
      dedupedTaskModules: deduped.map(entry => entry.module),
      dedupedCharacters: deduped.reduce((sum, entry) => sum + Number(entry.contentCharacters || 0) + chars(entry.retained).length + chars(entry.module).length, 0),
      taskModuleCharacters: chars(serialized(policy)).length,
      taskModuleDiagnostics: [
        ...omitted.map(entry => ({ ...entry })),
        ...deduped.map(entry => ({ module: entry.module, retained: entry.retained, reason: 'duplicate-content' }))
      ]
    };
    return { taskName, policy, diagnostics };
  }

  function sceneLocation(brief) {
    const hard = brief?.hardScene || {};
    const movement = brief?.movementContext || {};
    const source = movement.before || hard.location || brief?.scene || {};
    const location = source.location || source;
    const area = source.area || {};
    const signature = brief?.currentLocationSignature || {};
    const planFrame = brief?.openingPlan?.mode === 'directed' && isObject(brief.openingPlan.locationFrame)
      ? brief.openingPlan.locationFrame
      : {};
    const canonicalDetails = unique([
      ...list(signature.details),
      ...list(planFrame.details)
    ].map(value => bounded(value, 360)).filter(Boolean)).slice(0, 4);
    return {
      ...(text(location?.id || source.locationId || planFrame.locationId) ? { id: text(location?.id || source.locationId || planFrame.locationId) } : {}),
      ...(text(location?.name || source.locationName || source.location || planFrame.locationName) ? { name: text(location?.name || source.locationName || source.location || planFrame.locationName) } : {}),
      ...(text(location?.summary || source.locationSummary) ? { summary: bounded(location?.summary || source.locationSummary, 520) } : {}),
      ...(text(area?.id || source.areaId || planFrame.areaId) ? { areaId: text(area?.id || source.areaId || planFrame.areaId) } : {}),
      ...(text(area?.name || source.areaName || planFrame.areaName) ? { areaName: text(area?.name || source.areaName || planFrame.areaName) } : {}),
      ...(text(area?.summary || source.areaSummary) ? { areaSummary: bounded(area?.summary || source.areaSummary, 520) } : {}),
      ...(canonicalDetails.length ? { canonicalDetails } : {})
    };
  }

  function actorSource(brief) {
    const preferred = list(brief?.narratorActors);
    if (preferred.length) return preferred.map(actor => ({ actor, source: 'narrator' }));
    return [
      ...list(brief?.foregroundCharacters).map(actor => ({ actor, source: 'foreground' })),
      ...list(brief?.availableCharacters).map(actor => ({ actor, source: 'available' })),
      ...list(brief?.characterContexts).map(actor => ({ actor, source: 'context' }))
    ];
  }

  function compactActor(actor, index) {
    const id = text(actor?.id || actor?.instanceId || actor?.entityId || actor?.templateId, `actor@${index + 1}`);
    const capabilities = isObject(actor?.capabilities)
      ? Object.fromEntries(['canMove', 'canSpeak', 'canRespond', 'canInteract', 'canUseItems', 'canAttack']
        .filter(key => hasValue(actor.capabilities[key]))
        .map(key => [key, clone(actor.capabilities[key])]))
      : null;
    const output = {
      ref: id,
      name: text(actor?.name, id),
      ...(text(actor?.role || actor?.archetypeName) ? { role: bounded(actor.role || actor.archetypeName, 180) } : {}),
      ...(text(actor?.summary || actor?.publicSummary || actor?.gmSummary || actor?.background) ? { summary: bounded(actor.summary || actor.publicSummary || actor.gmSummary || actor.background, 520) } : {}),
      ...(text(actor?.currentDesire || actor?.desire || actor?.goal) ? { desire: bounded(actor.currentDesire || actor.desire || actor.goal, 280) } : {}),
      ...(text(actor?.speechGuidance) ? { speech: bounded(actor.speechGuidance, 320) } : {}),
      ...(list(actor?.knownRelevantFacts || actor?.knowledge).length ? { knowledge: list(actor.knownRelevantFacts || actor.knowledge).map(value => bounded(value, 220)).filter(Boolean).slice(0, 6) } : {}),
      ...(list(actor?.hardFacts).length ? { hardFacts: list(actor.hardFacts).map(value => bounded(value, 240)).filter(Boolean).slice(0, 8) } : {}),
      ...(capabilities && Object.keys(capabilities).length ? { capabilities } : {}),
      ...(text(actor?.interactionMode) ? { interaction: actor.interactionMode } : {}),
      ...(text(actor?.authority) ? { authority: actor.authority } : {})
    };
    return output;
  }

  function compactActors(brief) {
    const playerRef = text(brief?.scenePolicy?.playerId || brief?.playerId || 'player');
    const source = actorSource(brief);
    const byKey = new Map();
    const sourceByKey = new Map();
    source.forEach(({ actor, source: sourceKind }, index) => {
      const value = compactActor(actor, index);
      const key = text(actor?.id || actor?.instanceId || actor?.entityId || actor?.templateId || actor?.name, value.ref);
      const existing = byKey.get(key);
      if (!existing || key === playerRef || value.ref === playerRef) byKey.set(key, value);
      if (!sourceByKey.has(key)) sourceByKey.set(key, sourceKind);
    });
    const actionText = normalizedText(brief?.playerAction);
    const bindings = directBindings(brief);
    const referencedRefs = new Set([
      ...list(brief?.scenePolicy?.currentCharacterIds),
      ...list(brief?.scenePolicy?.allowedEnterCharacterIds),
      ...list(brief?.movementContext?.currentSceneActorsBefore).map(actor => actor?.actorRef),
      ...list(brief?.movementContext?.actorStatesAfter).map(actor => actor?.actorRef),
      ...list(bindings.targets).map(target => target.ref)
    ].map(text).filter(Boolean));
    const allowedEnterRefs = new Set(list(brief?.scenePolicy?.allowedEnterCharacterIds).map(text).filter(Boolean));
    const actors = [...byKey.entries()]
      .filter(([key, actor]) => {
        if (brief.committedNarrativeRetry === true) return true;
        const sourceKind = sourceByKey.get(key);
        const actorRef = text(actor.ref);
        const actorName = normalizedText(actor.name);
        const interaction = text(actor.interaction).toLocaleLowerCase('en');
        const isPlayer = actorRef === playerRef || key === playerRef || actor.authority === 'canonical-player';
        const isPresent = interaction === 'present' || (sourceKind === 'foreground' && !interaction);
        const isReferenced = referencedRefs.has(actorRef) || referencedRefs.has(key);
        const isMentioned = Boolean(actionText && [actorName, normalizedText(actorRef)].some(value => value && actionText.includes(value)));
        const isAllowedCandidate = allowedEnterRefs.has(actorRef) || allowedEnterRefs.has(key);
        return isPlayer || isPresent || isReferenced || isMentioned || isAllowedCandidate;
      })
      .map(([, actor]) => actor);
    actors.sort((left, right) => (left.ref === playerRef ? -1 : 0) - (right.ref === playerRef ? -1 : 0));
    return actors;
  }

  function compactMemory(memory) {
    const source = isObject(memory) ? memory : {};
    const candidates = list(source.facts);
    const facts = candidates.length ? historyRuntime.selectVisibleFacts(candidates, {
      viewer: 'player', actorId: text(source.playerActorId, 'player')
    }).slice(0, 6).map(entry => ({
      id: text(entry?.id), fact: bounded(entry?.fact || entry?.text || entry?.summary, 360),
      ...(entry?.assertionType ? { assertionType: entry.assertionType } : {}),
      ...(entry?.claimantActorId ? { claimantActorId: entry.claimantActorId } : {})
    })).filter(entry => entry.id || entry.fact) : [];
    const visible = entry => historyRuntime.isFactVisibleTo(entry, {
      viewer: 'player', actorId: text(source.playerActorId, 'player')
    });
    const threads = list(source.unresolvedThreads).filter(visible).slice(0, 4);
    const summaries = list(source.memorySummaries).filter(visible).slice(0, 4).map(entry => entry?.authority === historyRuntime.EPISODE ? {
      recordId: entry.recordId, turn: entry.turn, action: bounded(entry.action, 180),
      summary: bounded(entry.summary, 360), ...(entry.excerpt ? { excerpt: bounded(entry.excerpt, 100) } : {})
    } : bounded(entry?.summary || entry?.text || entry, 320)).filter(Boolean);
    return {
      ...(facts.length ? { facts } : {}),
      ...(list(source.events).length ? { events: list(source.events).slice(0, 4).map(entry => ({ id: text(entry?.id), kind: text(entry?.kind), summary: bounded(entry?.summary || entry?.text, 360) })).filter(entry => entry.id || entry.summary) } : {}),
      ...(threads.length ? { threads: threads.map(entry => ({ id: text(entry?.id), summary: bounded(entry?.summary || entry?.text || entry?.title, 300) })).filter(entry => entry.id || entry.summary) } : {}),
      ...(summaries.length ? { summaries } : {}),
      ...(summaries.some(isObject) ? { recallPolicy: 'Past recollections only. Respect witnesses and later corrections. Never grant knowledge, presence or consent.' } : {})
    };
  }

  function directBindings(brief) {
    const performance = brief?.actionPerformanceContext || {};
    const assessment = brief?.actionAssessment || {};
    const targets = list(performance.targets).length ? performance.targets : list(assessment.targetRefs);
    const items = list(performance.items).length ? performance.items : list(assessment.itemRefs);
    const abilities = list(performance.abilities).length ? performance.abilities : list(assessment.abilityRefs);
    return {
      ...(targets.length ? { targets: targets.slice(0, 6).map(entry => ({ ref: text(entry?.id || entry?.actorRef), name: text(entry?.name), kind: text(entry?.kind, 'target') })).filter(entry => entry.ref) } : {}),
      ...(items.length ? { items: items.slice(0, 6).map(entry => ({ ref: text(entry?.stackId || entry?.id || entry?.itemRef), name: text(entry?.name), readied: entry?.readiedForAction ?? entry?.readied })).filter(entry => entry.ref) } : {}),
      ...(abilities.length ? { abilities: abilities.slice(0, 6).map(entry => ({ ref: text(entry?.id || entry?.abilityRef), name: text(entry?.name) })).filter(entry => entry.ref) } : {})
    };
  }

  function compactPlayer(brief, actors) {
    const playerRef = text(brief?.scenePolicy?.playerId || 'player');
    const playerActor = actors.find(actor => actor.ref === playerRef) || actors[0] || null;
    const rules = brief?.rulesContext?.player || {};
    const bindings = directBindings(brief);
    const output = {
      ref: playerRef,
      ...(playerActor?.name ? { name: playerActor.name } : {}),
      ...(brief?.openingFallback ? {
        ...(playerActor?.summary ? { history: playerActor.summary } : {}),
        ...(playerActor?.hardFacts?.length ? { facts: playerActor.hardFacts } : {})
      } : {}),
      ...(Object.keys(bindings).length ? { bindings } : {}),
      ...(list(rules.statuses).length ? { statuses: list(rules.statuses).slice(0, 8) } : {}),
      ...(list(rules.resources).length ? { resources: list(rules.resources).slice(0, 8).map(entry => ({ id: text(entry?.id), name: text(entry?.name) })).filter(entry => entry.id || entry.name) } : {})
    };
    return output;
  }

  function compactPlayerIdentityContract(value) {
    const player = value?.player || {};
    const output = {
      authority: text(value?.authority, 'session.player'),
      player: {
        ...(text(player.id) ? { id: text(player.id) } : {}),
        ...(text(player.name) ? { name: text(player.name) } : {}),
        ...(text(player.archetypeName || player.role) ? { archetypeName: bounded(player.archetypeName || player.role, 180) } : {}),
        ...(text(player.background) ? { background: bounded(player.background, 620) } : {}),
        ...(text(player.goal) ? { goal: bounded(player.goal, 320) } : {}),
        ...(list(player.traits).length ? { traits: list(player.traits).map(value => bounded(value, 120)).filter(Boolean).slice(0, 8) } : {}),
        ...(list(player.hardFacts).length ? { hardFacts: list(player.hardFacts).map(value => bounded(value, 240)).filter(Boolean).slice(0, 8) } : {})
      },
      ...(text(value?.instruction) ? { instruction: bounded(value.instruction, 760) } : {})
    };
    return output;
  }

  function compactChanges(value) {
    const changes = list(value?.changes);
    if (!changes.length) return null;
    return {
      changes: changes.slice(-12).map(change => {
        const output = { kind: text(change?.kind), ...(text(change?.actorRef) ? { actorRef: text(change.actorRef) } : {}), ...(text(change?.actorName) ? { actor: text(change.actorName) } : {}) };
        const resourceChange = text(change?.kind) === 'resource.adjust' || hasValue(change?.resourceId) || hasValue(change?.resourceName);
        ['itemName', 'resourceName', 'statusName', 'presence', 'equipped', ...(resourceChange ? [] : ['delta', 'current', 'max', 'after'])].forEach(key => {
          if (hasValue(change?.[key])) output[key] = clone(change[key]);
        });
        if (resourceChange && ['loss', 'gain'].includes(change?.appliedDirection)) output.direction = change.appliedDirection;
        return output;
      }),
      instruction: bounded(value?.instruction, 360)
    };
  }

  function compactOperation(op) {
    if (!isObject(op)) return null;
    const allowed = ['opId', 'kind', 'reason', 'actorRef', 'targetRef', 'itemRef', 'stackId', 'resourceId', 'resourceName', 'statusId', 'statusName', 'delta', 'amount', 'locationId', 'areaId', 'presence', 'equipped', 'slotId'];
    const opaqueResourceOperation = op.kind === 'combat.damage' || op.kind === 'resource.adjust';
    const result = {};
    allowed.forEach(key => {
      if (!hasValue(op[key])) return;
      if (opaqueResourceOperation && (key === 'delta' || key === 'amount')) return;
      result[key] = typeof op[key] === 'string'
        ? bounded(op[key], key === 'reason' ? 420 : 220)
        : clone(op[key]);
    });
    if (op.kind === 'fact.assert') result.fact = { id: op.fact?.id, text: bounded(op.fact?.text, 900), assertionType: op.fact?.assertionType, claimantActorId: op.fact?.claimantActorId };
    if (op.kind === 'quest.create') result.quest = { id: op.quest?.id, title: op.quest?.title, status: op.quest?.status, description: bounded(op.quest?.data?.questStatement || op.quest?.mainObjective, 900) };
    if (op.kind === 'quest.update') Object.assign(result, { questId: op.questId, status: op.status, currentObjective: op.currentObjective, outcome: op.outcome, journal: op.journal });
    if (op.kind === 'object.create') result.object = { objectId: op.object?.objectId, name: op.object?.name, description: bounded(op.object?.description || op.object?.data?.description, 600), quantity: op.object?.quantity, owner: clone(op.owner) };
    if (op.kind === 'object.transfer') Object.assign(result, { objectId: op.objectId, from: clone(op.from), to: clone(op.to), quantity: op.quantity });
    if (op.kind === 'object.update') Object.assign(result, { objectId: op.objectId, owner: clone(op.owner), changes: clone(op.changes) });
    if (op.kind === 'actor.update') result.changes = clone(op.changes);
    if (op.kind === 'actor.spawn' && op.enterScene) result.participant = { name: op.instance.name, role: op.instance.role };
    if (op.kind === 'actor.learn') Object.assign(result, { actorId: op.actorId, entryKind: op.entryKind, entry: { id: op.entry?.id, name: op.entry?.name, description: bounded(op.entry?.description, 600) } });
    if (op.kind === 'time.advance') Object.assign(result, { amount: op.amount, unit: op.unit });
    if (op.kind === 'resource.adjust') {
      if (['loss', 'gain'].includes(op.appliedDirection)) result.direction = op.appliedDirection;
    }
    return Object.keys(result).length ? result : null;
  }

  function compactCombatParticipant(value) {
    if (!isObject(value)) return null;
    const ref = text(value.ref || value.id);
    const name = text(value.name, ref);
    if (!ref && !name) return null;
    return {
      ...(ref ? { ref } : {}),
      ...(name ? { name } : {})
    };
  }

  function compactCombatResult(value) {
    const result = isObject(value) ? value : {};
    const appliedDamage = Number(result.appliedDamage);
    const approvedDamage = Number(result.approvedDamage);
    const harmOccurred = hasValue(result.harmOccurred)
      ? Boolean(result.harmOccurred)
      : (Number.isFinite(appliedDamage) ? appliedDamage > 0 : Number.isFinite(approvedDamage) && approvedDamage > 0);
    return {
      attemptId: text(result.attemptId || result.attempt?.id) || null,
      checkId: text(result.checkId || result.check?.checkId || result.check?.id) || null,
      attacker: compactCombatParticipant(result.attacker),
      target: compactCombatParticipant(result.target),
      ...(text(result.means?.abilityRef) ? { means: { abilityRef: text(result.means.abilityRef), name: bounded(result.means.name, 120) } } : {}),
      outcome: text(result.outcome || result.check?.outcome) || null,
      harmOccurred,
      targetState: result.formalDeath ? 'dead' : result.enteredDying ? 'dying' : 'alive',
      enteredDying: Boolean(result.enteredDying),
      recoveredFromDying: Boolean(result.recoveredFromDying),
      formalDeath: Boolean(result.formalDeath)
    };
  }

  function compactCombatFacts(value) {
    const combat = isObject(value) ? value : {};
    const combatResults = Array.isArray(combat.combatResults)
      ? combat.combatResults.map(compactCombatResult)
      : [];
    if (combatResults.length) {
      const primary = combatResults[0];
      return {
        combatResults,
        attacker: primary.attacker,
        target: primary.target,
        checkOutcome: primary.outcome,
        harmOccurred: combatResults.some(result => result.harmOccurred),
        targetState: primary.targetState,
        enteredDying: primary.enteredDying,
        recoveredFromDying: primary.recoveredFromDying,
        formalDeath: primary.formalDeath
      };
    }
    const appliedDamage = Number(combat.appliedDamage);
    const harmOccurred = hasValue(combat.harmOccurred)
      ? Boolean(combat.harmOccurred)
      : Number.isFinite(appliedDamage) && appliedDamage > 0;
    return {
      attacker: compactCombatParticipant(combat.attacker),
      target: compactCombatParticipant(combat.target),
      checkOutcome: text(combat.checkOutcome || combat.check?.outcome) || null,
      harmOccurred,
      targetState: combat.formalDeath ? 'dead' : combat.enteredDying ? 'dying' : 'alive',
      enteredDying: Boolean(combat.enteredDying),
      recoveredFromDying: Boolean(combat.recoveredFromDying),
      formalDeath: Boolean(combat.formalDeath)
    };
  }

  function compactResolvedResult(brief) {
    const fixed = isObject(brief?.fixedResolution) ? brief.fixedResolution : {};
    const performance = isObject(brief?.actionPerformanceContext) ? brief.actionPerformanceContext : {};
    const assessment = isObject(brief?.actionAssessment) ? brief.actionAssessment : {};
    const plan = isObject(brief?.approvedPlan) ? brief.approvedPlan : {};
    const ruling = fixed.ruling || plan.ruling || null;
    const semantics = fixed.semantics || performance.primaryRuleAction || null;
    const performanceCheck = performance.primaryRuleAction?.check;
    const checks = list(fixed.checks).length
      ? fixed.checks
      : (performanceCheck && isObject(performanceCheck) ? [performanceCheck] : []);
    const visibleOperation = op => op?.kind !== 'fact.assert' || historyRuntime.isFactVisibleTo(op.fact, { viewer: 'player', actorId: brief?.memoryContext?.playerActorId || 'player' });
    const ops = (list(fixed.approvedOps).length ? fixed.approvedOps : list(plan.approvedOps)).filter(visibleOperation);
    const allowedScope = unique([
      ...list(fixed.actionScope?.allowedNarrativeScope),
      ...list(performance.authorityBoundary?.allowedNarrativeScope)
    ]).slice(0, 10);
    const result = {
      ...(isObject(brief?.dmExecution) ? { dmExecution: clone(brief.dmExecution) } : {}),
      ...(ruling ? { ruling: { status: text(ruling.status), reason: bounded(ruling.reason, 420) } } : {}),
      ...(semantics ? { outcome: { execution: text(semantics.execution), handling: text(semantics.handling), outcome: text(semantics.outcome), ...(text(semantics.blocker || ruling?.reason) ? { blocker: bounded(semantics.blocker || ruling.reason, 360) } : {}) } } : {}),
      ...(checks.length ? { checks: checks.map(check => ({ id: text(check?.checkId || check?.id), kind: text(check?.kind), skill: text(check?.skillId || check?.skill), difficulty: check?.difficulty, roll: check?.roll, total: check?.total, outcome: text(check?.outcome) })) } : {}),
      ...(list(fixed.attempts).length ? { attempts: list(fixed.attempts).map((attempt, index) => ({
        order: index + 1,
        id: text(attempt?.attemptId),
        actorRef: text(attempt?.actorRef || attempt?.actorId),
        action: text(attempt?.assessment?.normalizedIntent?.action || attempt?.intent?.kind),
        method: bounded(attempt?.assessment?.method || attempt?.intent?.rawText, 360),
        outcome: text(attempt?.resolution?.outcome),
        checks: list(attempt?.resolution?.checks).map(check => ({ id: text(check?.checkId), kind: text(check?.kind), outcome: text(check?.outcome), roll: check?.roll, total: check?.total })),
        approvedConsequences: list(attempt?.resolution?.approvedOps).filter(visibleOperation).map(compactOperation).filter(Boolean)
      })) } : {}),
      ...(ops.length ? { approvedConsequences: ops.map(compactOperation).filter(Boolean) } : {}),
      ...(normalizeForbiddenOutcomeClaims([
        ...list(fixed.forbiddenNarrativeClaims),
        ...list(performance.authorityBoundary?.forbiddenAuthoritativeOutcomes)
      ]).length ? {
        forbidden: normalizeForbiddenOutcomeClaims([
          ...list(fixed.forbiddenNarrativeClaims),
          ...list(performance.authorityBoundary?.forbiddenAuthoritativeOutcomes)
        ]).slice(0, 14)
      } : {}),
      ...(performance.validatedMethod || assessment.method ? { method: bounded(performance.validatedMethod || assessment.method, 620) } : {}),
      ...(allowedScope.length ? { scope: allowedScope } : {}),
      ...(list(performance.enactmentOrder).length ? { order: performance.enactmentOrder.slice(0, 6).map(value => bounded(value, 360)) } : {}),
      ...(text(performance.beatBoundary) ? { beatBoundary: bounded(performance.beatBoundary, 420) } : {}),
      ...(Object.keys(directBindings(brief)).length ? { bindings: directBindings(brief) } : {}),
      ...(isObject(brief?.combat) ? { combat: compactCombatFacts(brief.combat) } : {})
    };
    return Object.keys(result).length ? result : null;
  }

  function compactAfter(brief) {
    const movement = brief?.movementContext;
    if (isObject(movement?.after)) {
      return {
        ...(text(movement.after.locationId || movement.after.locationName) ? { location: { id: text(movement.after.locationId), name: text(movement.after.locationName), summary: bounded(movement.after.locationSummary, 420) } } : {}),
        ...(text(movement.after.areaId || movement.after.areaName) ? { area: { id: text(movement.after.areaId), name: text(movement.after.areaName), summary: bounded(movement.after.areaSummary, 420) } } : {}),
        ...(list(movement.actorStatesAfter).length ? { actors: list(movement.actorStatesAfter).map(actor => ({ ref: text(actor.actorRef), name: text(actor.name), moved: Boolean(actor.moved), travelsWithPlayer: Boolean(actor.travelsWithPlayer), ...(actor.hardLocation ? { location: clone(actor.hardLocation) } : {}) })).filter(actor => actor.ref) } : {})
      };
    }
    return null;
  }

  function compactContinuity(brief) {
    const movement = brief?.movementContext;
    const source = movement?.softContinuity || brief?.softNarrativeContinuity || null;
    if (isObject(source)) {
      return {
        ...(text(source.lastRelevantSceneTail || source.visibleTail || source.tail) ? { tail: bounded(source.lastRelevantSceneTail || source.visibleTail || source.tail, historyRuntime.SCENE_CHARS) } : {}),
        ...(source.recordId ? { recordId: source.recordId } : {}),
        ...(source.truncated ? { truncated: true } : {}),
        ...(list(source.speakers).length ? { speakers: source.speakers } : {}),
        ...(text(source.previousPlayerAction || source.playerAction) ? { previousAction: bounded(source.previousPlayerAction || source.playerAction, 360) } : {}),
        ...(text(source.instruction) ? { guidance: bounded(source.instruction, 300) } : {})
      };
    }
    const previousTail = text(brief?.previousTail);
    if (previousTail && !/^use\s+softnarrativecontinuity|^这是新会话/iu.test(previousTail)) return { tail: bounded(previousTail, 900) };
    const recent = list(brief?.memoryContext?.recentNarrative).at(-1);
    if (recent) return { tail: bounded(recent.text, historyRuntime.SCENE_CHARS), previousAction: bounded(recent.action, 360) };
    return null;
  }

  function isOpeningBrief(brief) {
    return brief?.scene?.mode === 'opening'
      || Boolean(brief?.openingFallback)
      || brief?.openingPlan?.mode === 'directed';
  }

  function compactRequiredBeats(brief) {
    return list(brief?.requiredFacts).slice(0, 8)
      .map(fact => ({ id: text(fact?.id), goal: bounded(fact?.fact || fact?.text, 300) }))
      .filter(entry => entry.id || entry.goal);
  }

  function openingSoftTarget(brief) {
    const outputLanguage = text(brief?.languageContext?.outputLanguage, 'zh-CN');
    const target = typeof openingQualityPolicy?.openingQualityTargetForLanguage === 'function'
      ? openingQualityPolicy.openingQualityTargetForLanguage(outputLanguage)
      : (/^(?:zh|ja|ko)(?:[-_]|$)/iu.test(outputLanguage)
        ? { characters: '1600–2800 Unicode characters', readableUnits: '14–22 visible reading units', minCharacters: 1600, maxCharacters: 2800, minVisibleUnits: 14, maxVisibleUnits: 22 }
        : { characters: '2400–3800 Unicode characters', readableUnits: '16–24 visible reading units', minCharacters: 2400, maxCharacters: 3800, minVisibleUnits: 16, maxVisibleUnits: 24 });
    return {
      characters: target.characters || `${target.minCharacters}–${target.maxCharacters} Unicode characters`,
      readableUnits: target.readableUnits || `${target.minVisibleUnits}–${target.maxVisibleUnits} visible reading units`
    };
  }

  function openingPremiseBound(value, limit = 3600) {
    const source = chars(value);
    if (source.length <= limit) return source.join('');
    const marker = '…';
    const available = Math.max(0, limit - chars(marker).length);
    const headLength = Math.ceil(available / 2);
    const tailLength = Math.floor(available / 2);
    return `${source.slice(0, headLength).join('')}${marker}${source.slice(-tailLength).join('')}`;
  }

  function compactOpeningGuidance(brief) {
    const directedPlan = isObject(brief?.openingPlan) && brief.openingPlan.mode === 'directed'
      ? brief.openingPlan
      : null;
    const fallback = isObject(brief?.openingFallback) ? brief.openingFallback : {};
    const source = isObject(brief?.openingSourceContract) ? brief.openingSourceContract : {};
    const directedSourceGuidance = directedPlan
      ? list(directedPlan.guidance?.narratorGuidance).map(value => bounded(value, 1800)).filter(Boolean).join('\n')
      : '';
    const sourceGuidance = directedSourceGuidance || text(source.sourceGuidance);
    const materialFactsPolicy = isObject(source.materialFactsPolicy) ? source.materialFactsPolicy : {
      sourceAdaptation: 'Only source clauses that conflict with canonical Player identity may be removed or rewritten.',
      nonSubstitutable: 'Compatible Story Start material is authored source Authority. Preserve supplied proper names exactly unless a canonical localization or name overlay supplies a replacement. Preserve relationships, roles, immediate pressure, known causes, stakes, timing, objectives, items, destinations, and prohibitions. Paraphrase is allowed; replacement causal facts are not.',
      epistemicBoundary: 'Preserve the source epistemic state. A suspected, ambiguous, temporally suspicious, unknown, or unstated cause must remain unresolved; do not invent a concrete causal mechanism.',
      narrativeExpansion: 'Harmless sensory and choreographic connective detail may be added only when it does not replace, resolve, or contradict authored source material or create a new cause, relationship, objective, item, timing, destination, identity, or proper name.'
    };
    const premise = text(
      directedPlan?.sourcePurpose
      || source.purpose
      || fallback.storyStartDescription
      || fallback.description
      || fallback.premise
      || brief?.storyStart?.description
    );
    const requiredBeats = directedPlan?.constraints?.requiredBeats?.length
      ? list(directedPlan.constraints.requiredBeats).slice(0, 16).map((beat, index) => ({
          id: text(beat?.id || beat?.beatId, `opening-beat-${index + 1}`),
          kind: text(beat?.kind),
          text: bounded(beat?.literalText || beat?.meaning || beat?.kind, 900),
          ...(text(beat?.actorTemplateId) ? { actorTemplateId: text(beat.actorTemplateId) } : {})
        }))
      : compactRequiredBeats(brief);
    const explicitProhibitions = list(directedPlan?.guidance?.explicitProhibitions || source.explicitProhibitions || source.prohibitions)
      .map(value => bounded(value?.text || value, 360)).filter(Boolean).slice(0, 8);
    return {
      ...(!directedPlan && (sourceGuidance || explicitProhibitions.length) ? {
        sourceContract: {
          authority: 'Opening narrative source; subordinate only to canonical Player identity and permanent Game State Authority.',
          ...(sourceGuidance ? { guidance: openingPremiseBound(sourceGuidance) } : {}),
          ...(explicitProhibitions.length ? { explicitProhibitions } : {}),
          materialFactsPolicy,
          instruction: 'Follow the source purpose, required situation, relationships, progression, and explicit prohibitions. Do not treat the source as optional inspiration or invent a replacement quest, crisis, motive, or escalation.'
        }
      } : {}),
      ...(premise ? { premise: openingPremiseBound(premise) } : {}),
      ...(requiredBeats.length ? { requiredBeats } : {}),
      ...(directedPlan ? {
        directedPlan: {
          sourcePurpose: bounded(directedPlan.sourcePurpose, 720),
          ...(isObject(directedPlan.locationFrame) ? { locationFrame: clone(directedPlan.locationFrame) } : {}),
          cast: {
            sceneParticipants: list(directedPlan.cast?.sceneParticipants).slice(0, 16).map(participant => ({
              ref: text(participant?.ref),
              bindingKind: text(participant?.bindingKind),
              ...(text(participant?.candidateRef) ? { candidateRef: text(participant.candidateRef) } : {}),
              ...(text(participant?.name) ? { name: bounded(participant.name, 240) } : {}),
              ...(text(participant?.role) ? { role: bounded(participant.role, 180) } : {})
            })),
            mentionedOnly: list(directedPlan.cast?.mentionedOnly).slice(0, 16),
            backgroundGroups: list(directedPlan.cast?.backgroundGroups).slice(0, 16)
          },
          ...(sourceGuidance ? { sourceGuidance: openingPremiseBound(sourceGuidance) } : {}),
          ...(explicitProhibitions.length ? { explicitProhibitions } : {}),
          materialFactsPolicy,
          specificityPrecedence: [
            'Specific Story Start opening requirements override general world generateInitialStart guidance when they conflict.',
            'The world generateInitialStart task supplies the general opening writing policy and remains in force unless a more specific Story Start requirement governs.',
            'The resolved OpeningPlan supplies canonical cast, location, required beats, and handoff.',
            'The TAS Runtime overlay constrains execution only; it never replaces or rewrites world or Story Start instructions.'
          ],
          runtimeOverlay: 'The OpeningPlan is already resolved. Narrate it without re-planning cast, location, required beats, or handoff; do not create structured Actors or alter permanent authority.',
          scenePhases: list(directedPlan.scenePhases).slice(0, 8).map(phase => ({
            id: text(phase?.id),
            purpose: bounded(phase?.purpose || phase?.developmentIntent, 420),
            actorRefs: list(phase?.actorRefs).map(text).filter(Boolean).slice(0, 16),
            sourceBeatIds: list(phase?.sourceBeatIds).map(text).filter(Boolean).slice(0, 16)
          })),
          handoff: (() => {
            const handoff = clone(directedPlan.handoff || {});
            if (handoff && typeof handoff === 'object') delete handoff.canonicalLocation;
            return handoff;
          })(),
          constraints: (() => {
            const constraints = clone(directedPlan.constraints || {});
            if (constraints && typeof constraints === 'object') {
              delete constraints.canonicalLocation;
              // Required beat text is projected once as `requiredBeats` above;
              // keeping it in the nested constraint copy would duplicate hard source.
              delete constraints.requiredBeats;
            }
            return constraints;
          })(),
          instruction: 'Use scenePhases as the development order, not as visible system headings. Expand them through multiple natural narration and dialogue blocks; one narration block normally forms one readable paragraph/unit, and speaker changes use separate dialogue blocks. Do not compress several independent developments into one oversized narration block. A phase need not map one-to-one to a block, and do not add filler or empty blocks to reach a count. Cast is already resolved; use only supplied actor refs. Mentioned-only people may be discussed or recalled but may not independently speak, act, enter, wait for a response, or become an immediate target. Background groups remain contextual prose. Do not propose, spawn, enter, or remove Actors.'
        }
      } : {}),
      composition: [
        'Write a scene, not a synopsis or planning-table expansion; compose fields and beats into one causal, sequential progression instead of rendering them one-by-one.',
        'Use the Player as the sensory/spatial/relational anchor through current space, supported perception, environmental contact, and how others face them; never invent motive, emotional conclusion, or a major decision.',
        'Ground the supplied Location/Area with 2–4 canonical details, prioritizing its distinctive identity over generic scenery and weaving details into action instead of listing or inventing landmarks.',
        'Keep the environment causally active, vary prose rhythm naturally, and reserve abrupt short sentences for real impact.',
        'Show source events on screen through connected action, speech, interruption, reaction, and aftermath; weave dialogue into action and use exposition restraint instead of an NPC setup/task/reward dump.',
        'Introduce interactive participants before speech or action; develop the source situation sufficiently before handoff, and do not invent a second crisis when the source already supplies pressure.'
      ],
      castPolicy: {
        interactive: directedPlan ? 'Every actionable participant was resolved before narration; use exactly the supplied individual actor refs.' : 'Use existing Actor refs first, then a unique authoritative World Actor, then a generated actorProposal.',
        proposal: directedPlan ? 'Actor creation and cast changes are unavailable to the Narrator in directed opening mode.' : 'Any distinct participant who speaks, directly responds, waits for an answer, acts independently, enters the current space, boards, blocks, pursues, controls, attacks, prepares an attack, becomes immediately interactive, joins the pressure, or remains a plausible next target needs a structured ref or proposal; proper names are optional and stable role or descriptor labels are valid display names.',
        background: 'Keep crowds, groups, distant people, and other non-distinct extras prose-only; do not create group Actors.',
        coverage: directedPlan ? 'Use every planned individual who crosses the actionable-participant threshold, and no mentioned-only person or background group.' : 'Materialize every distinct individual who crosses the actionable-participant threshold, and no others; never leave a concrete boarder, attacker, blocker, pursuer, controller, responder, or attack-preparer prose-only.'
      },
      softTarget: openingSoftTarget(brief),
      stop: text(directedPlan?.handoff?.stopCondition || source.stopIntent)
        ? `Source stop intent: ${bounded(directedPlan?.handoff?.stopCondition || source.stopIntent, 420)} Fully develop the source situation before ending at the first genuine consequential Player decision; this is never an early generation objective. Do not invent a Player choice. A natural in-world NPC question may form the boundary only after the scene is fully established; narrator meta handoffs and choice lists are forbidden.`
        : 'Fully develop the source situation before ending at the first genuine consequential Player decision; this is never an early generation objective. Do not invent a Player choice. A natural in-world NPC question may form the boundary only after the scene is fully established; narrator meta handoffs and choice lists are forbidden.',
      forbiddenPlayerOutcomes: [
        'accept a task or commitment',
        'attack, flee, surrender, or agree to cooperate',
        'decide a relationship or future plan',
        'invent or present a narrator meta choice list'
      ]
    };
  }

  function compactGuidance(brief, taskPolicy) {
    const content = brief?.contentPolicy || {};
    const world = brief?.worldInstructions || {};
    const movement = brief?.movementContext || {};
    const opening = isOpeningBrief(brief);
    const style = [
      world.narratorStyle,
      ...(opening && !text(brief?.openingSourceContract?.sourceGuidance) ? [world.opening] : [])
    ].map(value => text(value)).filter(Boolean);
    const required = compactRequiredBeats(brief);
    return {
      language: text(brief?.languageContext?.outputLanguage, 'zh-CN'),
      ...(brief.collectMemory ? { memory: 'Write memoryNote last, in story language. Summarize only this turn’s visible events (≤300 characters). Keep names, witnesses, claims vs facts, promises, refusals, deadlines and open questions as relevant. Cite 1–6 supporting block IDs from this answer.' } : {}),
      ...(list(brief?.languageContext?.literalPreserve).length || brief?.actionPerformanceContext?.playerUtterance ? {
        literalPreserve: list(brief.languageContext.literalPreserve).map(value => bounded(value, 240)).filter(Boolean).slice(0, 16)
      } : {}),
      ...(content.rating ? {
        contentRating: {
          rating: content.rating,
          presentation: bounded(content.presentation, 700),
          ...(list(content.hardRules).length ? { hardRules: list(content.hardRules).slice(0, 8).map(value => bounded(value, 260)).filter(Boolean) } : {})
        }
      } : {}),
      ...(world.gameMode ? { gameMode: {
        name: text(world.gameMode.name),
        description: text(world.gameMode.description),
        instructions: text(world.gameMode.instructions),
        ...(world.gameMode.difficulty !== undefined ? { difficulty: world.gameMode.difficulty } : {}),
        boundary: 'Authored narrative guidance; resolved rules, session content policy and player agency remain authoritative.'
      } } : {}),
      ...(style.length ? { style: [...new Set(style)] } : {}),
      ...(opening ? { opening: compactOpeningGuidance(brief) } : {}),
      ...(!opening && required.length ? { beat: required } : {}),
      ...(!opening && text(brief?.targetCharacters) ? { length: bounded(brief.targetCharacters, 180) } : {}),
      ...(!opening && text(brief?.softValidation?.narrativeUnitsGuidance) ? { rhythm: bounded(brief.softValidation.narrativeUnitsGuidance, 260) } : {}),
      ...((text(movement.departureGuidance) || list(movement.guidance).length) ? {
        movement: [movement.departureGuidance, ...list(movement.guidance)].map(value => bounded(value, 300)).filter(Boolean).slice(0, 4)
      } : {}),
      ...(!opening && text(brief?.stopCondition) ? { stop: bounded(brief.stopCondition, 420) } : {}),
      ...(list(brief?.triggerGuidance).length ? { trigger: list(brief.triggerGuidance).map(value => bounded(value, 900)).filter(Boolean).slice(0, 12) } : {}),
      ...(taskPolicy?.diagnostics?.selectedTaskModules?.length ? { taskModules: taskPolicy.diagnostics.selectedTaskModules } : {})
    };
  }

  function compactPresentationTarget(brief) {
    if (isOpeningBrief(brief)) return null;
    const targetCharacters = text(brief?.targetCharacters).replace(/\s+as flexible guidance$/iu, '').trim();
    const range = isObject(brief?.softValidation?.narrativeUnitsRange)
      ? brief.softValidation.narrativeUnitsRange
      : null;
    const minimum = Number(range?.minimum);
    const maximum = Number(range?.maximum);
    if (!(Number.isFinite(minimum) && Number.isFinite(maximum))) return null;
    return {
      ...(targetCharacters ? { targetCharacters: bounded(targetCharacters, 180) } : {}),
      ...(Number.isFinite(minimum) && Number.isFinite(maximum)
        ? { targetNarrativeUnits: `${minimum}–${maximum} visible reading units` }
        : {}),
      instruction: 'Complete a natural scene; exact counting is secondary.'
    };
  }

  function compactAuthorityBoundary(brief, actors, resolvedResult) {
    const policy = brief?.scenePolicy || {};
    const performance = brief?.actionPerformanceContext || {};
    const playerIdentity = brief?.playerIdentityContract ? compactPlayerIdentityContract(brief.playerIdentityContract) : null;
    const forbiddenClaims = normalizeForbiddenOutcomeClaims([
      ...list(brief?.forbiddenFacts),
      ...list(performance.authorityBoundary?.forbiddenAuthoritativeOutcomes),
      ...list(resolvedResult?.forbidden)
    ]).map(value => bounded(value, 360)).slice(0, 18);
    return {
      permanentState: 'Permanent state comes only from the supplied resolved result and Reducer; narration cannot create StateOps, Checks, Canon, Quest, relationship, resource, inventory, or location changes.',
      playerAgency: 'Major choices require playerAgencyAuthority; success requires fixed results. Render supplied speech meaning in narrativeGuidance.language; claims stay content, not Canon.',
      playerAgencyAuthority: brief.playerAgencyAuthority || null,
      ...(brief.committedNarrativeRetry === true ? { committedRetry: 'Same committed facts, different wording. Checks, consequences, formal cast, Quest and State are frozen. Only prose and presentation may change; no entity proposal becomes authoritative.' } : {}),
      ...(playerIdentity ? { playerIdentity } : {}),
      actorResponse: 'Present Actors with canRespond !== false may answer or react from current knowledge. A response is ordinary scene content and does not automatically create permanent Canon, relationship, Quest, or StateOp.',
      ...(normalizeForbiddenOutcomeClaims([
        ...list(performance.authorityBoundary?.forbiddenAuthoritativeOutcomes),
        ...list(resolvedResult?.forbidden)
      ]).length ? {
        forbiddenOutcomes: normalizeForbiddenOutcomeClaims([
          ...list(performance.authorityBoundary?.forbiddenAuthoritativeOutcomes),
          ...list(resolvedResult?.forbidden)
        ]).slice(0, 16)
      } : {}),
      ...(forbiddenClaims.length ? { forbiddenClaims } : {}),
      ...(list(policy.currentCharacterIds).length ? { presentActorRefs: list(policy.currentCharacterIds).slice(0, 16) } : {}),
      ...(actors.length ? { actorRefs: actors.map(actor => actor.ref) } : {}),
      dynamicActorProposal: brief.committedNarrativeRetry === true
        ? 'Disabled for committed Narrative Retry. Use only saved formal Actor refs; cast is frozen.'
        : brief?.openingPlan?.mode === 'directed'
        ? 'Disabled for this directed opening. Cast is pre-bound and Narrator structured Actor changes are ignored.'
        : 'Use supplied actor@N; do not re-propose existing Actors. actorProposals is required for unbound individuals: independent identity/action, attacking, blocking, receiving consequences, rules resolution, separate targeting/addressing, or continuity across Turns. One proposal per person; same-label individuals need distinct refs. Proper names optional; stable role/descriptor labels valid. Propose unbound active individuals, including prior prose-only or silent enemies. Crowds, background groups, passive passersby and incidental speech/presence without independent state stay prose-only; no crowd expansion or group proxy.',
      stop: 'Do not add another rule action, Check, StateOp, or permanent outcome.'
    };
  }

  function compileCompactNarrativeOutputSpec(brief = {}) {
    const policy = isObject(brief.scenePolicy) ? brief.scenePolicy : null;
    const opening = isOpeningBrief(brief);
    const directedOpening = opening && brief?.openingPlan?.mode === 'directed';
    const actors = compactActors(brief);
    const actorRefs = actors.map(actor => actor.ref).filter(Boolean);
    const spec = {
      format: 'Return exactly one JSON object.',
      blocks: {
        narration: { id: 'unique string', type: 'narration', text: text(brief.languageContext?.subtitleLanguage) ? 'non-empty prose in ' + text(brief.languageContext.outputLanguage) : 'non-empty prose', ...(text(brief.languageContext?.subtitleLanguage) ? { subtitleText: `natural translation in ${text(brief.languageContext.subtitleLanguage)} preserving the source voice` } : {}) },
        dialogue: { id: 'unique string', type: 'dialogue', speakerId: 'actor ref or proposal ref', text: text(brief.languageContext?.subtitleLanguage) ? 'spoken words only in ' + text(brief.languageContext.outputLanguage) : 'spoken words only', ...(text(brief.languageContext?.subtitleLanguage) ? { subtitleText: `the same character naturally speaking ${text(brief.languageContext.subtitleLanguage)}` } : {}), delivery: 'optional light tone/facial/speaking state', groundingRefs: 'optional supplied grounding refs' }
      },
      actorRefs
    };
    if (brief.collectMemory) spec.memoryNote = { summary: 'text', blockIds: ['id'] };
    if (brief.dmExecution && !brief.committedNarrativeRetry) spec.reviewBlocks = 'Return [] if all arrivals, injuries, healing and possession changes in your prose are covered by resolved results or actor proposals. Otherwise list the affected block IDs for DM review. Mentions and promises are not changes.';
    const evidence = Object.fromEntries(list(brief.requiredFacts).map(fact => [text(fact?.id), ['block id']]).filter(([id]) => id));
    if (Object.keys(evidence).length) spec.evidence = evidence;
    if (text(brief.languageContext?.subtitleLanguage)) spec.subtitlePolicy = `subtitleText is presentation-only. Preserve the source voice, not the source syntax. Do not beautify beyond the source. Translate every sentence, including authored fixed openings and verbatim passages; literal-preserve applies to source text, not subtitleText. Localize narrator labels. In Chinese subtitles use consistent Chinese transliterations for person and place names, reusing established subtitle spellings; preserve identity and never alter structured refs. Preserve meaning, facts, causality, chronology, uncertainty, emotional intensity, register, and voice: restrained stays restrained, crude stays crude, casual stays casual, formal stays formal, and funny stays funny. Dialogue must sound like the same character naturally speaking ${text(brief.languageContext.subtitleLanguage)}. Natural target-language reordering, idiom substitution, and sentence restructuring are allowed; naturalness is not embellishment. Do not upgrade plain prose into florid prose or add metaphors, motives, facts, implications, choices, outcomes, or invented aliases. Primary text remains the only continuity and Authority source in ${text(brief.languageContext.outputLanguage)}.`;
    if (brief.committedNarrativeRetry !== true && !directedOpening && (opening || policy)) {
      spec.actorProposals = [{ ref: 'proposal@N', name: 'label', role: 'optional', summary: 'optional', currentDesire: 'optional', speechGuidance: 'optional', participantKind: 'individual', sceneParticipant: true }];
    }
    if (brief.committedNarrativeRetry !== true) {
      spec.softPropProposals = [{ ref: 'prop@N', name: 'ordinary visible object', sourceBlockId: 'block id', currentScene: true, description: 'optional short appearance' }];
      spec.softPropPolicy = 'Optional. Cite new, visible, unowned objects usable here. Exclude scenery and hearsay. Reuse IDs. No powers, value or rights.';
    }
    if (list(brief.groundingIds).length) spec.groundingRefs = list(brief.groundingIds).slice(0, 24);
    const presentationTarget = compactPresentationTarget(brief);
    if (presentationTarget) spec.presentationTarget = presentationTarget;
    return spec;
  }

  // Never forward the receipt, reasons, full actor sheets or query results to
  // the prose model. Keep the outcomes it must honour and local speaker refs.
  function visibleChange(op, handoffs, reviewed = false) {
    const { kind, actorRef, targetRef, direction, status, resourceName, quantity, presence, equipped } = op;
    const change = { kind, actorRef, targetRef, direction, status, resourceName, quantity, presence, equipped };
    if (op.object) Object.assign(change, { name: op.object.name, quantity: op.object.quantity });
    if (op.participant?.name || op.changes?.name || op.entry?.name || op.name) {
      change.name = op.participant?.name || op.changes?.name || op.entry?.name || op.name;
    }
    if (op.quest) Object.assign(change, { title: op.quest.title, status: op.quest.status });
    if (kind === 'time.advance') Object.assign(change, { amount: op.amount, unit: op.unit });
    const handoff = handoffs.get(op.opId);
    if (handoff && (kind === 'object.create' || kind === 'object.transfer')) {
      change.name = text(handoff.item);
      if (handoff.from) change.from = text(handoff.from);
      if (handoff.to) change.to = text(handoff.to);
    }
    if (!reviewed && kind === 'fact.assert' && op.fact) {
      change.fact = { text: op.fact.text, assertionType: op.fact.assertionType };
    }
    if (typeof op.actor === 'string') change.actor = op.actor;
    if (typeof op.ref === 'string') change.ref = op.ref;
    return change;
  }

  const writingLimits = Object.freeze({ writingStyle: 200, writingExample: 500 });

  // Apply current preferences to the outgoing copy only, including on rewrites.
  function withWritingPreferences(plan, preferences = {}) {
    const brief = plan?.narrativeBrief;
    if (!brief?.writerScene) return plan;
    const { writingStyle, writingExample } = preferences;
    return { ...plan, narrativeBrief: { ...brief, writingStyle, writingExample } };
  }

  function continuationStyle(brief) {
    const style = text(brief.worldInstructions?.narratorStyle);
    const result = { style };
    const seen = new Set([style]);
    for (const [key, limit] of Object.entries(writingLimits)) {
      const value = typeof brief[key] === 'string' ? brief[key].trim() : '';
      if (!value || value.length > limit || seen.has(value)) continue;
      if (key === 'writingExample' && text(brief.softNarrativeContinuity?.tail).includes(value)) continue;
      result[key] = value;
      seen.add(value);
    }
    return result;
  }

  function continuationPlace(brief) {
    const location = sceneLocation(brief);
    const area = brief.hardScene?.area;
    const name = location.name;
    const areaName = text(area?.name || location.areaName);
    const detail = text(area?.summary || location.areaSummary || brief.hardScene?.location?.summary);
    // Skip long descriptions wholesale. A clipped sentence can reverse a spatial constraint.
    return { name, ...(areaName && areaName !== name ? { area: areaName } : {}),
      ...(detail && detail !== name && detail !== areaName && chars(detail).length <= 220 ? { detail } : {}) };
  }

  function compileContinuation(brief) {
    const { beats, stop } = brief.writerScene;
    const guidance = compactGuidance(brief);
    const { language, contentRating, literalPreserve, beat } = guidance;
    const present = new Set(list(brief.hardScene?.presentActors).map(a => a.actorRef));
    const actors = compactActors(brief).map(({ ref, name, interaction, capabilities }) => {
      if (ref !== brief.scenePolicy?.playerId && Array.isArray(brief.hardScene?.presentActors)) {
        interaction = present.has(ref) ? 'present' : interaction === 'reachable' ? 'reachable' : 'available';
      }
      return { ref, name, interaction, capabilities };
    });
    const handoffs = new Map(list(brief.dmExecution.handoffs).filter(h => h?.opId).map(h => [h.opId, h]));
    const performance = brief.actionPerformanceContext || {};
    const resolved = compactResolvedResult(brief) || {};
    const continuity = brief.softNarrativeContinuity;
    const assigned = new Set();
    const decisions = list(brief.dmExecution.steps).map(step => {
      const attempt = resolved.attempts?.[step.order];
      const checks = list(attempt?.checks).map(({kind, outcome}) => ({kind, outcome}));
      const changes = list(attempt?.approvedConsequences).map(op => {
        if (op.opId) assigned.add(op.opId);
        return visibleChange(op, handoffs);
      });
      return { order: step.order, actorRef: attempt?.actorRef, status: step.status,
        ...(checks.length ? {checks} : {}), ...(changes.length ? {changes} : {}) };
    });
    const review = list(brief.dmExecution.confirmedOnReview).map(op => visibleChange(op, handoffs, true));
    const changes = list(resolved.approvedConsequences).filter(op => !assigned.has(op.opId)).map(op => visibleChange(op, handoffs));
    const committed = compactChanges(brief.authoritativeChangesSinceLastNarrative);
    const boundary = compactAuthorityBoundary(brief, actors, resolved);
    const envelope = {
      mode: 'continuation',
      narrativeGuidance: {
        language, contentRating, literalPreserve, beat,
        ...continuationStyle(brief),
        ...(brief.committedNarrativeRetry ? { rewrite: 'Retell the same confirmed events with the same cast. No new entities or consequences.' } : {})
      },
      before: {
        location: continuationPlace(brief),
        ...(committed ? { committedChanges: committed.changes } : {}),
        player: brief.scenePolicy?.playerId, actors,
        speakers: list(continuity?.speakers).map(({ref, cue}) => ({ref, cue}))
      },
      playerIntent: {
        raw: text(brief.playerAction),
        ...(performance.playerUtterance ? { speech: text(performance.playerUtterance.text) } : {})
      },
      resolvedResult: {
        decisions,
        ...(changes.length ? { changes } : {}),
        ...(review.length ? { confirmedOnReview: review } : {}),
        ...(resolved.checks && !decisions.some(step => step.checks) ? { checks: resolved.checks.map(({kind, outcome}) => ({kind, outcome})) } : {}),
        ...(boundary.forbiddenClaims?.length ? { forbidden: boundary.forbiddenClaims } : {})
      },
      scene: { beats: beats.map(line => text(line)), stop: text(stop),
        ...(typeof brief.writerScene.context === 'string' && chars(brief.writerScene.context).length <= 180
          ? { context: text(brief.writerScene.context) } : {}) },
      prose: text(continuity?.tail)
    };
    Object.defineProperty(envelope, 'diagnostics', { value: {
      internalBriefCharacters: chars(serialized(brief)).length,
      envelopeCharacters: chars(serializeNarratorInput(envelope)).length
    } });
    return envelope;
  }

  // Put the actual, unescaped novel last. Never append a footer, hint or
  // regeneration instruction to the last line of the previous scene.
  function serializeNarratorInput(envelope) {
    if (envelope.mode !== 'continuation') return serialized(envelope, 2);
    const { prose, before, narrativeGuidance: g, playerIntent, resolvedResult, scene } = envelope;
    const names = new Map(before.actors.map(a => [a.ref, a.name]));
    // Only label unambiguous standalone lines. Use their order, never repeat
    // old dialogue as a writing cue or infer the speaker from a pronoun.
    const speakerLines = prose.split('\n').map(line => line.trim()).filter(Boolean);
    const speakers = before.speakers.flatMap(({ref, cue}) => {
      const name = names.get(ref);
      if (!name || !cue || before.actors.filter(a => a.name === name).length !== 1 ||
          prose.indexOf(cue) !== prose.lastIndexOf(cue)) return [];
      const line = speakerLines.findIndex(value => value === cue || value === '“' + cue + '”' || value === '"' + cue + '"');
      return line < 0 || speakerLines.length - line > 6 ? [] : [name + ' (line ' + (speakerLines.length - line) + ' from end)'];
    }).slice(-2);
    const describe = value => {
      if (value == null) return '';
      if (typeof value !== 'object') return names.get(value) || String(value);
      if (value.kind === 'object.transfer' || value.kind === 'object.create') {
        return [value.kind === 'object.create' ? 'New item' : 'Transfer', value.name, value.quantity, value.from && 'from ' + value.from,
          value.to && 'to ' + value.to].filter(Boolean).join(' · ');
      }
      if (value.kind === 'actor.spawn' && value.name) return 'Arrival: ' + value.name;
      return Object.values(value).map(describe).filter(Boolean).join(' · ');
    };
    const resultLine = decision => {
      const changes = list(decision.changes).filter(change => change.kind !== 'fact.inform');
      if (decision.status === 'applied' && !decision.checks && !changes.length) return '';
      return [describe(decision.actorRef), decision.status, describe(decision.checks), describe(changes)].filter(Boolean).join(' — ');
    };
    const events = [
      ...list(before.committedChanges),
      ...resolvedResult.decisions.map(resultLine),
      ...list(resolvedResult.changes), ...list(resolvedResult.confirmedOnReview), ...list(resolvedResult.checks)
    ].map(describe).filter(Boolean);
    return [
      'Language: ' + g.language,
      g.contentRating && 'Content limits: ' + describe(g.contentRating),
      g.style && 'World writing style (reference only):\n' + g.style,
      g.writingStyle && 'Personal style preference:\n' + g.writingStyle,
      g.writingExample && 'Style sample (voice and rhythm only):\n' + g.writingExample,
      g.rewrite, g.retryInstruction,
      'Setting: ' + [before.location.name, before.location.area].filter(Boolean).join(' · '),
      before.location.detail && 'Surroundings (reference only): ' + before.location.detail,
      'Player: ' + describe(before.player),
      'Cast at start: ' + before.actors.map(a => [a.name,
        a.interaction === 'reachable' ? '(remote)' : a.interaction === 'available' ? '(off scene)' : '',
        ...Object.entries(a.capabilities || {}).filter(([, v]) => v === false).map(([k]) => k + '=false')].filter(Boolean).join(' ')).join(', '),
      speakers.length && 'Earlier speakers (count nonempty lines): ' + speakers.join(', '),
      scene.context && 'Background only (respect who knows it): ' + scene.context,
      'Player input: ' + playerIntent.raw,
      playerIntent.speech && 'Exact speech: ' + playerIntent.speech,
      list(g.literalPreserve).length && 'Keep verbatim: ' + g.literalPreserve.join(' / '),
      events.length && 'Confirmed outcomes:\n' + events.join('\n'),
      ...list(g.beat).filter(item => item.goal).map(item => 'Required detail: ' + item.goal),
      list(resolvedResult.forbidden).length && 'Exclude: ' + describe(resolvedResult.forbidden),
      'Events in order (outline only):\n' + scene.beats.join('\n'),
      'End point: ' + scene.stop,
      prose && 'Previous prose:\n' + prose
    ].filter(Boolean).join('\n\n');
  }

  function compileNarratorPromptEnvelope(brief = {}, options = {}) {
    if (brief.dmExecution && list(brief.writerScene?.beats).length && text(brief.writerScene?.stop) &&
        !isOpeningBrief(brief) && !brief.movementContext && !brief.combat && !brief.encounter) {
      return compileContinuation(brief);
    }
    const directedOpening = isOpeningBrief(brief) && brief?.openingPlan?.mode === 'directed';
    const taskPolicy = compileEffectiveTaskPolicy(brief.aiTask, brief.scene?.mode || brief.movementContext?.kind || options.turnMode || 'ordinary', {
      ...options,
      frameworkOwnedTexts: [
        ...list(options.frameworkOwnedTexts),
        ...(directedOpening
          ? []
          : [brief?.worldInstructions?.narratorStyle, brief?.worldInstructions?.opening])
      ]
    });
    const actors = compactActors(brief);
    const resolvedResult = compactResolvedResult(brief);
    const location = sceneLocation(brief);
    const player = compactPlayer(brief, actors);
    const continuity = compactContinuity(brief);
    const memory = compactMemory(brief.memoryContext);
    const outputSpec = compileCompactNarrativeOutputSpec(brief);
    const envelope = {
      task: { taskName: taskPolicy.taskName, policy: taskPolicy.policy },
      before: {
        ...(Object.keys(location).length ? { location } : {}),
        ...(actors.length ? { actors } : {}),
        ...(Object.keys(player).length ? { player } : {}),
        ...(list(brief.itemAuthority?.softProps).length ? { softProps: list(brief.itemAuthority.softProps).map(prop => ({
          id: prop.id, name: prop.name, ...(prop.description ? { description: bounded(prop.description, 600) } : {})
        })) } : {}),
        ...(brief.hardScene?.environment || brief.scene?.time || brief.scene?.weather || brief.scene?.sensoryAnchor ? {
          environment: {
            ...(brief.hardScene?.environment ? { visible: bounded(brief.hardScene.environment, 520) } : {}),
            ...(text(brief.scene?.time) ? { time: bounded(brief.scene.time, 120) } : {}),
            ...(text(brief.scene?.weather) ? { weather: bounded(brief.scene.weather, 180) } : {}),
            ...(text(brief.scene?.sensoryAnchor) ? { sensory: bounded(brief.scene.sensoryAnchor, 240) } : {})
          }
        } : {}),
        ...(compactChanges(brief.authoritativeChangesSinceLastNarrative) ? { committedChanges: compactChanges(brief.authoritativeChangesSinceLastNarrative) } : {}),
        ...(Object.keys(memory).length ? { memory } : {})
      },
      playerIntent: {
        raw: text(brief.playerAction),
        source: compactInputSource(brief),
        ...(text(brief.actionPerformanceContext?.normalizedAction || brief.actionAssessment?.normalizedIntent?.action) ? { action: text(brief.actionPerformanceContext?.normalizedAction || brief.actionAssessment?.normalizedIntent?.action) } : {}),
        ...(text(brief.actionPerformanceContext?.validatedMethod || brief.actionAssessment?.method) ? { method: bounded(brief.actionPerformanceContext?.validatedMethod || brief.actionAssessment?.method, 620) } : {}),
        ...(brief.actionPerformanceContext?.playerUtterance ? { speech: { sourceText: typeof brief.actionPerformanceContext.playerUtterance.text === 'string' ? brief.actionPerformanceContext.playerUtterance.text : text(brief.actionPerformanceContext.playerUtterance.text), speakerRef: text(brief.actionPerformanceContext.playerUtterance.speakerId), renderPolicy: 'faithful-meaning-in-output-language' } } : {}),
        ...(text(brief.actionAssessment?.normalizedIntent?.execution || brief.actionPerformanceContext?.primaryRuleAction?.handling) ? { execution: text(brief.actionAssessment?.normalizedIntent?.execution || brief.actionPerformanceContext?.primaryRuleAction?.handling) } : {}),
        ...(Object.keys(directBindings(brief)).length ? { bindings: directBindings(brief) } : {})
      },
      ...(resolvedResult ? { resolvedResult } : { resolvedResult: null }),
      ...(compactAfter(brief) ? { after: compactAfter(brief) } : { after: null }),
      ...(continuity ? { softContinuity: continuity } : { softContinuity: null }),
      ...(list(brief.memoryContext?.olderNarrative).length ? {
        softOlderRecall: {
          authority: 'Previously committed prose only. Current hard state, Canon facts/events and resolved results take precedence. This recall cannot authorize Actor presence/location, Health, resources, status, Inventory, equipment, Quest, relationships, Checks or consequences.',
          records: list(brief.memoryContext.olderNarrative).slice(0, 3).map(record => ({
            recordId: text(record.recordId), turn: Number(record.turn) || 0,
            action: bounded(record.action, 180), text: bounded(record.text, 600),
            sourceSpeakerInstanceIds: list(record.sourceSpeakerInstanceIds).slice(0, 8).map(ref => text(ref))
          }))
        }
      } : {}),
      narrativeGuidance: compactGuidance(brief, taskPolicy),
      authorityBoundary: compactAuthorityBoundary(brief, actors, resolvedResult),
      outputSpec
    };
    const diagnostics = {
      internalBriefCharacters: chars(serialized(brief)).length,
      envelopeCharacters: chars(serialized(envelope, 2)).length,
      selectedTaskModules: taskPolicy.diagnostics.selectedTaskModules,
      omittedTaskModules: taskPolicy.diagnostics.omittedTaskModules,
      retainedUnknownTaskModules: taskPolicy.diagnostics.retainedUnknownTaskModules,
      dedupedTaskModules: taskPolicy.diagnostics.dedupedTaskModules,
      dedupedCharacters: taskPolicy.diagnostics.dedupedCharacters,
      budgetExceeded: [],
      taskDiagnostics: taskPolicy.diagnostics
    };
    Object.defineProperty(envelope, 'diagnostics', { value: diagnostics, enumerable: false, configurable: false, writable: false });
    return envelope;
  }

  function componentValues(envelope) {
    return {
      task: envelope?.task,
      before: envelope?.before,
      playerIntent: envelope?.playerIntent,
      resolvedResult: envelope?.resolvedResult,
      after: envelope?.after,
      continuity: envelope?.prose ?? envelope?.softContinuity,
      actors: envelope?.before?.actors,
      memory: envelope?.before?.memory,
      guidance: envelope?.narrativeGuidance,
      authority: envelope?.authorityBoundary,
      outputSpec: envelope?.outputSpec
    };
  }

  function measureNarratorPromptEnvelope(envelope, systemPrompt = '') {
    const components = Object.fromEntries(Object.entries(componentValues(envelope)).map(([key, value]) => [key, chars(serialized(value, 2)).length]));
    const systemCharacters = chars(systemPrompt).length;
    const userCharacters = chars(serializeNarratorInput(envelope)).length;
    const budgets = { ...DEFAULT_BUDGETS };
    const budgetEntries = [
      ['system', systemCharacters, budgets.system],
      ['task', components.task, budgets.task],
      ['continuity', components.continuity, budgets.continuity],
      ['actors', components.actors, budgets.actors],
      ['resolvedResult', components.resolvedResult, budgets.action],
      ['outputSpec', components.outputSpec, budgets.outputSpec]
    ];
    const budgetExceededComponents = budgetEntries.filter(([, size, limit]) => size > limit).map(([key]) => key);
    const diagnostics = {
      internalBriefCharacters: Number(envelope?.diagnostics?.internalBriefCharacters) || 0,
      ...(envelope.mode === 'continuation' ? {
        mode: envelope.mode, proseCharacters: chars(envelope.prose).length,
        sceneCharacters: chars(serialized(envelope.scene)).length
      } : {}),
      envelopeCharacters: userCharacters,
      systemCharacters,
      userCharacters,
      totalSerializedCharacters: systemCharacters + userCharacters,
      estimatedInputTokens: Math.ceil((systemCharacters + userCharacters) / 4),
      selectedTaskModules: envelope?.diagnostics?.selectedTaskModules || [],
      omittedTaskModules: envelope?.diagnostics?.omittedTaskModules || [],
      retainedUnknownTaskModules: envelope?.diagnostics?.retainedUnknownTaskModules || [],
      dedupedCharacters: Number(envelope?.diagnostics?.dedupedCharacters) || 0,
      budgetExceeded: budgetExceededComponents.length,
      budgetExceededComponents,
      components
    };
    return diagnostics;
  }

  return Object.freeze({
    DEFAULT_BUDGETS,
    writingLimits,
    withWritingPreferences,
    compileCompactNarrativeOutputSpec,
    compileEffectiveTaskPolicy,
    compileNarratorPromptEnvelope,
    serializeNarratorInput,
    measureNarratorPromptEnvelope,
    moduleMatchesTurn
  });
});
