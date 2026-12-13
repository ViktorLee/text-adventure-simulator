(function attachDmRuntime(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./rule-resolver.js') : root?.TextAdventureRuleResolver,
    typeof module === 'object' && module.exports ? require('./state-reducer.js') : root?.TextAdventureStateReducer,
    typeof module === 'object' && module.exports ? require('./state-ops.js') : root?.TextAdventureStateOps,
    typeof module === 'object' && module.exports ? require('./object-runtime.js') : root?.TextAdventureObjectRuntime,
    typeof module === 'object' && module.exports ? require('./context-builder.js') : root?.TextAdventureContextBuilder,
    typeof module === 'object' && module.exports ? require('./trigger-runtime.js') : root?.TextAdventureTriggerRuntime,
    typeof module === 'object' && module.exports ? require('./encounter-runtime.js') : root?.TextAdventureEncounterRuntime,
    typeof module === 'object' && module.exports ? require('./world-continuity.js') : root?.TextAdventureWorldContinuity,
    typeof module === 'object' && module.exports ? require('./item-use-context.js') : root?.TextAdventureItemUseContext,
    typeof module === 'object' && module.exports ? require('./mortality-planner.js') : root?.TextAdventureMortalityPlanner,
    typeof module === 'object' && module.exports ? require('./story-start-compiler.js') : root?.TextAdventureStoryStartCompiler
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureDmRuntime = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createDmRuntime(resolver, reducer, stateOps, objects, contexts, triggers, encounters, world, items, mortality, storyStart) {
  'use strict';
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const text = value => String(value ?? '').trim();
  const fail = (code, message) => Object.assign(new Error(message), { code });
  const EFFECTS = new Set(['fact.assert', 'fact.retract', 'fact.inform', 'quest.offer', 'quest.update', 'object.create', 'object.transfer',
    'object.update', 'object.consume', 'actor.create', 'actor.update', 'health.adjust',
    'location.create', 'time.advance', 'actor.learn', 'actor.stay', 'actor.move', 'actor.spawn', 'actor.despawn',
    'relationship.adjust', 'actor.recruitability', 'party.join', 'party.leave', 'resource.adjust', 'encounter.start', 'encounter.end']);
  const actorFor = (session, id) => id === 'player' || id === session.player.id ? session.player
    : list(session.actorInstances).find(actor => actor.instanceId === id);
  const playerId = session => session.player.id;
  const currentActors = session => list(session.actorInstances).filter(actor => actor.presence === 'present'
    && actor.locationId === session.locationState.currentLocationId && actor.areaId === session.locationState.currentAreaId);

  // Walk backwards only from a live fact. Broken chains, cycles and bare
  // retractions have no live endpoint. Never use the ranked knownFacts window.
  function priorBeliefs(session, actorId) {
    const facts = list(session.canon?.facts);
    const previous = new Map();
    const ids = new Set();
    const duplicates = new Set();
    for (const fact of facts) {
      if (ids.has(fact.id)) duplicates.add(fact.id);
      ids.add(fact.id);
      if (fact.status === 'retracted' && fact.replacedBy) {
        previous.set(fact.replacedBy, previous.has(fact.replacedBy) ? null : fact);
      }
    }
    const result = [];
    for (let i = facts.length - 1; i >= 0 && result.length < 4; i--) {
      const current = facts[i];
      if (current.status === 'retracted' || current.replacedBy) continue;
      for (let fact = current; fact && fact.id && !duplicates.has(fact.id); fact = previous.get(fact.id)) {
        const explicit = list(fact.knownToActorIds).includes(actorId);
        if (!explicit && (Object.hasOwn(fact, 'knownToActorIds') || fact.visibility === 'private')) continue;
        // A visible update displaces earlier impressions. Only an explicit
        // witness can carry an old version into dialogue.
        if (fact !== current && explicit && typeof fact.text === 'string' && fact.text.trim()) {
          const belief = { text: Array.from(fact.text.trim()).slice(0, 240).join('') };
          if (typeof fact.assertionType === 'string' && /^[\w-]{1,32}$/.test(fact.assertionType)) {
            belief.assertionType = fact.assertionType;
          }
          if (typeof fact.claimantActorId === 'string' && fact.claimantActorId.length <= 128
            && actorFor(session, fact.claimantActorId)) {
            belief.claimantActorId = fact.claimantActorId;
          }
          result.push(belief);
        }
        break;
      }
    }
    return result;
  }

  function actorView(session, actor, focus = '') {
    const id = actor.instanceId || actor.id;
    return {
      id, templateId: actor.templateId, name: actor.name, role: actor.role, summary: actor.summary,
      hardFacts: clone(actor.hardFacts || []), traits: clone(actor.traits?.length ? actor.traits : actor.personality || []),
      speechGuidance: actor.speechGuidance, knowledge: clone(actor.knowledge || []), relationships: clone(actor.relationships || {}),
      locationId: actor.locationId, areaId: actor.areaId, presence: actor.presence,
      capabilities: clone(actor.capabilities || {}), resources: clone(actor.resources || []),
      skills: clone(actor.skills || []), attributes: clone(actor.attributes || []),
      abilities: list(actor.abilities).map(ability => {
        const binding = resolver.validAbilityCostBinding(ability, id);
        const value = clone(ability);
        delete value.costBinding;
        if (binding) value.costBinding = { resourceCosts: binding.resourceCosts };
        return value;
      }),
      statuses: clone(actor.statuses || []), currentDesire: actor.currentDesire,
      knownFacts: contexts.selectCanonMemory(session, focus, { viewer: 'actor', actorId: id, factLimit: 8, factsOnly: true }).facts,
      ...(actor !== session.player && id && actorFor(session, id) === actor ? { priorBeliefs: priorBeliefs(session, id) } : {}),
      partyMember: list(session.party?.memberActorIds).includes(id),
      partyDuty: list(session.party?.memberActorIds).includes(id) ? actor.data?.partyDuty || 'follow' : null,
      interactionMode: session.scene?.actorInteractionModes?.[id] || null
    };
  }

  function queryContext(session, context = {}, query = {}) {
    const kind = text(query.kind);
    if (kind === 'facts') {
      if (query.id) return list(session.canon?.facts).filter(fact => fact.id === query.id).map(clone);
      if (query.includeRetracted) {
        const facts = list(session.canon?.facts);
        const refs = new Set(list(query.relatedRefs));
        const needle = text(query.query).toLowerCase();
        // A question may paraphrase the message. Follow explicit fact references
        // back through earlier versions even if none match the literal wording.
        const linked = new Set(facts.filter(f => refs.has(f.id)).map(f => f.id));
        for (let i = facts.length - 1; i >= 0; i--) {
          const fact = facts[i];
          if (fact.replacedBy && linked.has(fact.replacedBy)) linked.add(fact.id);
        }
        return facts.filter(f => linked.has(f.id) || (needle ? f.text.toLowerCase().includes(needle) : !linked.size))
          .slice(-32).map(clone);
      }
      return contexts.selectCanonMemory(session, text(query.query), { viewer: 'dm' });
    }
    if (kind === 'actor') {
      const actor = actorFor(session, text(query.id));
      return actor ? actorView(session, actor, text(query.query)) : { missing: true, id: text(query.id) };
    }
    if (kind === 'quest') return list(session.quests).filter(quest => !query.id || quest.id === query.id).map(clone);
    if (kind === 'object') {
      const available = objects.projectObjects(session);
      return query.id ? available.filter(object => object.objectId === query.id) : available;
    }
    if (kind === 'locations') return world.locationCatalog(session, context.locationCatalog || context.world?.worldMap?.locations || []);
    if (kind === 'rules') return {
      resourceSettings: clone(context.world?.resourceSettings || {}),
      rules: clone(context.resolverContext?.checkRules || {}),
      mechanicsSourceRef: 'world-mechanics:dm',
      worldInstructions: clone(context.world?.instructions || context.world?.rules || {})
    };
    throw fail('dm-query-unsupported', 'This query needs a world or history reader: ' + kind);
  }

  // Supply local landmarks without making the GM request the entire map.
  function localArea(session, context) {
    const { currentLocationId, currentAreaId, sessionAreaOverlays } = session.locationState;
    const location = list(context.locationCatalog || context.world?.worldMap?.locations)
      .find(row => row.id === currentLocationId);
    const area = list(location?.areas).find(row => row.id === currentAreaId);
    const overlay = clone(sessionAreaOverlays?.[currentAreaId] || {});
    if (!location) return overlay;
    const view = { ...overlay };
    if (!view.locationName && location.name) view.locationName = text(location.name).slice(0, 120);
    if (!view.name && area?.name) view.name = text(area.name).slice(0, 120);
    const summary = area?.publicSummary || area?.summary;
    if (!view.summary && summary) view.summary = Array.from(text(summary)).slice(0, 360).join('');
    const reachable = context.resolverContext?.reachableAreaIds;
    if (currentAreaId === context.originAreaId && Array.isArray(reachable) && !Array.isArray(view.exits)) {
      view.exits = reachable.slice(0, 12).map(id => ({
        id, name: text(sessionAreaOverlays?.[id]?.name || list(location.areas).find(row => row.id === id)?.name).slice(0, 120)
      }));
    }
    return view;
  }

  function buildDmRequest(session, { action, transactionId } = {}, context = {}) {
    const outputLanguage = text(session.settings?.primaryDisplayLanguage || session.settings?.narrativeLanguage || session.worldRef?.narrativeLanguage) || 'zh-CN';
    const sceneIds = new Set(list(session.scene?.actorInstanceIds));
    const memory = contexts.selectCanonMemory(session, action, { viewer: 'dm', proseViewer: 'player' });
    const lastSpeaker = memory.recentNarrative.at(-1)?.speakers?.findLast(row =>
      row.speakerInstanceId !== session.player.id)?.speakerInstanceId;
    const priority = actor => (sceneIds.has(actor.instanceId) ? 1 : 0)
      + (actor.instanceId === lastSpeaker ? 2 : 0)
      + (actor.name && text(action).includes(actor.name) ? 4 : 0);
    const byPriority = (a, b) => priority(b) - priority(a);
    const actors = currentActors(session).reverse().sort(byPriority).slice(0, 12);
    const objectPriority = row => (text(action).includes(row.name) ? 4 : 0)
      + (row.owner.kind === 'player' || sceneIds.has(row.owner.actorId)
        || (row.owner.locationId === session.locationState.currentLocationId && row.owner.areaId === session.locationState.currentAreaId) ? 1 : 0);
    const actorIndex = [...list(session.actorInstances)].reverse().sort(byPriority).map(actor => ({ id: actor.instanceId, name: actor.name,
      presence: actor.presence, locationId: actor.locationId, areaId: actor.areaId,
      interactionMode: session.scene?.actorInteractionModes?.[actor.instanceId] || null })).slice(0, 80);
    return {
      contractVersion: 1, transactionId, baseRevision: session.revision, playerAction: action,
      outputLanguage,
      // The GM needs the world instructions before choosing the visible outcome.
      planningGuidance: [...new Set([
        ...list(session.triggerState?.pendingStoryInstructions).slice(0, 12).map(row => row?.instruction),
        ...list(context.planningGuidance).slice(0, 12)
      ].filter(value => typeof value === 'string' && value.trim())
        .map(value => Array.from(value.trim()).slice(0, 900).join('')))],
      worldRef: clone(session.worldRef), playerRef: playerId(session),
      worldGuidance: {
        ...(text(context.world?.narrativePrompts?.narratorStyle) ? {
          narratorStyle: text(context.world.narrativePrompts.narratorStyle)
        } : {}),
        partyObjective: text(session.triggerState?.storage?.['tas:objective:party']).slice(0,900),
        questObjectives: list(session.quests).filter(q=>q.status==='active').map(q=>({
          id:q.id,text:text(session.triggerState?.storage?.['tas:objective:'+q.templateId]).slice(0,900)
        })).filter(row=>row.text).slice(0,8),
        knownNpcs: Object.entries(session.triggerState?.storage || {}).filter(([k,v])=>k.startsWith('tas:known:npc:') && v===true)
          .map(([k])=>k.slice('tas:known:'.length)).slice(-48)
      },
      party: clone(session.party), scene: { actorInstanceIds: clone(session.scene?.actorInstanceIds || []), actorInteractionModes: clone(session.scene?.actorInteractionModes || {}) },
      currentLocation: { locationId: session.locationState.currentLocationId, areaId: session.locationState.currentAreaId,
        area: localArea(session, context) }, worldClock: clone(session.worldClock || { elapsedMinutes: 0 }),
      player: actorView(session, session.player, action), actors: actors.map(actor => actorView(session, actor, action)),
      index: { actors: actorIndex, quests: list(session.quests).map(quest => ({ id: quest.id, title: quest.title, status: quest.status })),
        objects: objects.projectObjects(session).reverse().sort((a, b) => objectPriority(b) - objectPriority(a)).slice(0, 64).map(object => ({ objectId: object.objectId, stackId: object.stackId,
          name: object.name, quantity: object.quantity, owner: object.owner, itemTemplateId: object.itemTemplateId })), worldQueryKinds: ['search', 'entity', 'related', 'lore', 'prompt', 'history', 'facts', 'actor', 'quest', 'object', 'locations', 'rules'] },
      memory, quests: list(session.quests).filter(quest => ['active', 'offered'].includes(quest.status)).slice(0, 8).map(clone), encounter: session.encounter ? encounters.projectEncounter(session, session.encounter) : null,
      mechanicsSourceRef: 'world-mechanics:dm',
      firstQuestContext: clone(context.world?.firstQuestContext || context.storyStart?.firstQuestContext || null),
      authorship: clone(context.world?.narrativePolicies || context.world?.instructions || {}),
      language: outputLanguage, contentRating: session.settings.contentRating,
      modes: { gameIntensity: session.settings.gameIntensity, experienceFocus: session.settings.experienceFocus,
        ...(session.settings.worldGameMode ? { worldGameMode: clone(session.settings.worldGameMode) } : {}) },
      authoredDifficulty: clone(context.world?.difficulty || context.world?.metadata?.difficulty || null)
    };
  }

  function effectOp(session, effect, { transactionId, order, index, turn, healthResource }) {
    const kind = text(effect.kind);
    if (!EFFECTS.has(kind)) throw fail('dm-effect-unsupported', 'Unsupported world change: ' + kind);
    if (['opId', 'source', 'actionOrder', 'timing'].some(key => Object.hasOwn(effect, key))) {
      throw fail('dm-effect-metadata', 'DM changes cannot supply execution metadata.');
    }
    const evidenceRefs = [...new Set([...(effect.sourceRefs || []), 'transaction:' + transactionId])];
    const reason = text(effect.reason) || 'The DM decided this consequence from the supplied situation.';
    if (kind === 'object.consume') {
      const stack = objects.findObject(session, effect.objectId);
      if (!stack?.stackId || stack.owner.kind !== 'player' || !Number.isSafeInteger(effect.quantity)
        || effect.quantity < 1 || effect.quantity > stack.quantity
        || list(session.player.equipment).some(e => e.stackId === stack.stackId)) {
        throw fail('dm-consumption-invalid', 'Consumption requires a held, unequipped object and an available quantity.');
      }
      return { kind: 'inventory.adjust', actorId: session.player.id, stackId: stack.stackId,
        itemTemplateId: stack.itemTemplateId, quantityDelta: -effect.quantity, source: 'system',
        opId: transactionId + ':dm:' + order + ':' + index, actionOrder: order, reason,
        evidenceRefs: [...new Set([...evidenceRefs, effect.objectId])] };
    }
    if (kind === 'actor.create') {
      const actor = effect.actor;
      if (!actor || typeof actor.name !== 'string' || !text(actor.name)
        || Object.keys(actor).some(key => !['instanceId', 'name', 'role', 'summary', 'speechGuidance', 'currentDesire'].includes(key)
          || typeof actor[key] !== 'string')) throw fail('dm-actor-invalid', 'Provide only a new participant’s identity and profile.');
      const key = encodeURIComponent(JSON.stringify([transactionId, order, index]));
      const instanceId = text(actor.instanceId) || 'actor:dm:' + key;
      if (instanceId === 'player' || actorFor(session, instanceId)) throw fail('actor-id-conflict', 'Use actor.update for an existing character.');
      const instance = {
        ...actor, name: text(actor.name), instanceId, templateId: 'npc:dm:' + key, presence: 'present',
        locationId: session.locationState.currentLocationId, areaId: session.locationState.currentAreaId,
        hardFacts: [], capabilities: { canMove: null, canSpeak: null, canRespond: null },
        resources: healthResource ? [clone(healthResource)] : [], statuses: [], relationships: {}, knowledge: [],
        data: { source: 'dm-creation', sourceTransactionId: transactionId, sourceLanguage: session.settings.narrativeLanguage }
      };
      return { opId: transactionId + ':dm:' + order + ':' + index, kind: 'actor.spawn', source: 'system',
        instance, enterScene: true, reason, evidenceRefs, actionOrder: order };
    }
    if (kind === 'health.adjust') {
      if (session.encounter?.status === 'active') throw fail('dm-health-encounter', 'Use the encounter resolution for health changes during combat.');
      const actor = actorFor(session, text(effect.actorId));
      const health = list(actor?.resources).filter(row => row.resourceRole === 'health');
      if (health.length !== 1 || !Number.isFinite(effect.delta) || !effect.delta) {
        throw fail('dm-health-unavailable', 'A health change needs one canonical health resource and a nonzero delta.');
      }
      return { opId: transactionId + ':dm:' + order + ':' + index, kind: 'resource.adjust', source: 'system',
        actorId: actor.instanceId || actor.id, resourceId: health[0].id, delta: effect.delta, clamp: true,
        reason, evidenceRefs, actionOrder: order };
    }
    if (kind === 'quest.offer') {
      const templateId = text(effect.templateId) || 'quest-template:dm:' + transactionId + ':' + order + ':' + index;
      const template = clone(effect.template || {});
      if (!text(template.title) || !text(template.mainObjective || template.description)) throw fail('dm-quest-description', 'A new offer needs a title and initial description.');
      template.mainObjective ||= template.description;
      template.data = { ...(template.data || {}), questStatement: template.description || template.mainObjective };
      const op = triggers.materializeQuest(template, templateId, { sourceRefs: evidenceRefs }, transactionId, order * 32 + index, session.sessionId);
      if (!op) throw fail('dm-quest-offer-invalid', 'The quest offer could not be created.');
      return { ...op, actionOrder: order };
    }
    const value = clone(effect);
    delete value.when;
    delete value.sourceRefs;
    value.opId = transactionId + ':dm:' + order + ':' + index;
    value.kind = kind; value.source = 'system'; value.reason = reason;
    value.evidenceRefs = evidenceRefs; value.actionOrder = order;
    if (kind === 'object.create' && value.object && !Object.hasOwn(value.object, 'objectId')) {
      value.object.objectId = 'object:dm:' + encodeURIComponent(JSON.stringify([transactionId, order, index]));
    }
    if (kind === 'actor.learn') value.sourceRefs = evidenceRefs;
    if (kind === 'fact.assert') {
      value.fact = {
        ...clone(effect.fact || {}),
        id: text(effect.fact?.id) || 'fact:' + transactionId + ':' + order + ':' + index,
        text: text(effect.fact?.text), status: effect.fact?.status || 'active',
        sourceRefs: [...new Set([...(effect.fact?.sourceRefs || []), ...evidenceRefs])],
        createdTurn: turn
      };
      if (!value.fact.text) throw fail('dm-fact-empty', 'A lasting fact needs content.');
      if (list(value.fact.knownToActorIds).some(id => !actorFor(session, id))) throw fail('dm-fact-knower', 'Fact knowledge references an unknown character.');
      if (Array.isArray(value.fact.knownToActorIds)) {
        value.fact.knownToActorIds = [...new Set(value.fact.knownToActorIds.map(id => id === 'player' ? session.player.id : id))];
      }
    }
    if (kind === 'resource.adjust') {
      const actor = actorFor(session, value.actorId);
      const resource = list(actor?.resources).find(item => item.id === value.resourceId);
      if (!resource || !Number.isFinite(value.delta) || resource.current + value.delta < (resource.min ?? 0)) {
        throw fail('dm-resource-unavailable', 'This resource change cannot be paid or applied.');
      }
    }
    return value;
  }

  function resolutionForAction(session, action, context, order) {
    const actorId = text(action.actorId) || playerId(session);
    const actor = actorFor(session, actorId);
    if (!actor) throw fail('dm-actor-missing', 'The acting character does not exist.');
    const type = text(action.type || 'effects');
    let executable = ['attack', 'check', 'use-item', 'travel', 'move', 'equip', 'unequip'].includes(type);
    let kind = type === 'check' ? 'simple-check' : executable ? type : 'free-action';
    const targets = list(action.targetIds).map(text).filter(Boolean).map(id => {
      if (!['use-item', 'equip', 'unequip'].includes(type)) return id;
      const object = objects.projectObjects(session).find(entry => entry.objectId === id && entry.owner?.kind === 'player');
      return object?.stackId || id;
    });
    const sharedItems = items.buildItemUseContext(session);
    if (type === 'use-item' && sharedItems.itemRules[targets[0]]?.requiresDmAdjudication) {
      const stack = list(session.player.inventory).find(entry => entry.stackId === targets[0] && entry.quantity > 0);
      if (actorId !== playerId(session) || !stack || targets.length !== 1) throw fail('dm-tool-unavailable', 'This tool is not possessed by the acting character.');
      if (!list(action.effects).length) throw fail('dm-tool-consequence-required', 'Tool use needs a supported contextual consequence.');
      executable = false;
      kind = 'free-action';
    }
    const tx = context.transactionId + ':action:' + order;
    const turn = session.turn + 1;
    const input = { rawText: executable ? text(action.description || context.action || type) : 'Wait',
      kind, actorId, targetIds: targets, parameters: clone(action.parameters || {}), confidence: 1 };
    if (['travel', 'move'].includes(type)) {
      if (actorId !== playerId(session)) throw fail('dm-movement-actor', 'Use actor.move for an NPC; player travel cannot move another actor.');
      const catalog = world.locationCatalog(session, context.locationCatalog || context.world?.worldMap?.locations || []);
      if (!targets.length) {
        const destinationId = text(input.parameters[type === 'travel' ? 'locationId' : 'areaId']);
        if (destinationId) targets.push(destinationId);
      }
      const destination = catalog.find(location => location.id === targets[0]);
      if (destination) input.parameters = { ...input.parameters, travelMode: 'location',
        locationId: destination.id, areaId: input.parameters.areaId || destination.areas?.[0]?.id };
      const movement = resolver.normalizeTurnResolution(resolver.resolveTurn(session, input, {
        ...(context.resolverContext || {}), transactionId: tx, seed: tx, timestamp: context.timestamp, turn,
        locationCatalog: catalog, locationByArea: context.locationByArea || context.resolverContext?.locationByArea,
        actionAssessmentRequired: false, actionAssessment: null, consequenceGate: undefined
      }));
      if (movement.ruling.status !== 'blocked' && !movement.approvedOps.some(op => op.kind === 'player.move')) {
        throw fail('dm-action-unresolved', 'Movement needs a destination: use targetIds, parameters.areaId for move, or parameters.locationId for travel.');
      }
      if (action.costs?.length || action.abilityId || action.abilityCosts) {
        const payment = resolutionForAction(session, { ...action, type: 'effects', targetIds: [], effects: [] }, context, order);
        if (payment.ruling.status === 'blocked' || payment.semantics?.handling === 'diegetic-blocked'
          || payment.semantics?.execution === 'unsupported-resolution') return payment;
        movement.approvedOps = [...payment.approvedOps, ...movement.approvedOps];
        movement.diagnostics.push(...payment.diagnostics);
        movement.actionSet.attempts[0].resolution.approvedOps = clone(movement.approvedOps);
      }
      return movement;
    }
    if (actorId !== playerId(session) && ['use-item', 'equip', 'unequip'].includes(type)) {
      throw fail('dm-inventory-actor', 'These inventory commands require the player as their actual owner.');
    }
    let assessment;
    if (executable || action.costs?.length || action.abilityId || action.abilityCosts) {
      const check = type === 'attack' || type === 'check';
      const ruleId = 'dm:rule:' + order;
      assessment = {
        status: check ? 'check-required' : 'automatic',
        consequenceFamily: type === 'attack' ? 'attack' : ['move', 'travel'].includes(type) ? 'movement' : 'utility',
        normalizedIntent: { action: kind, execution: 'execute', ...(targets[0] ? { targetId: targets[0] } : {}) },
        targetRefs: targets.map(id => ({ id, kind: ['move', 'travel'].includes(type) ? 'area' : ['use-item', 'equip', 'unequip'].includes(type) ? 'item' : 'actor' })),
        missingFacts: [], reason: text(action.reason || action.description) || 'Resolve the DM-selected action.',
        ...(action.abilityId ? { abilityRefs: [{ id: action.abilityId, kind: 'ability' }] } : {}),
        ...(['use-item', 'equip', 'unequip'].includes(type) ? { itemRefs: targets.map(id => ({ id, kind: 'item' })) } : {}),
        ...(check ? { checkSpec: { ruleId, kind: type === 'attack' ? 'attack' : 'simple-check',
          targetId: targets[0], skillId: text(action.skillId) || 'skill:attack', difficulty: action.difficulty ?? 10 } } : {}),
        ...(action.abilityCosts || action.costs?.length ? { mechanicalProposal: {
          ...(action.abilityCosts ? { abilityCosts: clone(action.abilityCosts) } : {}),
          ...(action.costs?.length ? { resourceCosts: clone(action.costs) } : {})
        } } : {})
      };
    }
    const checkRule = { id: 'dm:rule:' + order, kind: type === 'attack' ? 'attack' : 'simple-check',
      skillId: text(action.skillId) || 'skill:attack', difficulty: action.difficulty ?? 10 };
    const resolverContext = {
      ...(context.resolverContext || {}), ...sharedItems,
      transactionId: tx, seed: tx, timestamp: context.timestamp, turn,
      genericCheckPolicy: { allowUntrained: true, defaultSkillId: checkRule.skillId, defaultRisk: 'standard' },
      checkRules: { ...(context.resolverContext?.checkRules || {}), [checkRule.id]: checkRule },
      actionAssessment: assessment, actionAssessmentRequired: Boolean(assessment),
      dmAutomaticAction: kind === 'free-action',
      authoritativeEntities: { ...(context.resolverContext?.authoritativeEntities || {}), 'world-mechanics:dm': { kind: 'mechanics-source' } }
    };
    const result = resolver.normalizeTurnResolution(resolver.resolveTurn(session, input, resolverContext));
    if (executable && ['use-item', 'equip', 'unequip', 'travel', 'move'].includes(type) && result.ruling.status === 'allowed' && !result.approvedOps.length) {
      throw fail('dm-action-unresolved', 'The selected action did not produce its required execution result.');
    }
    result.intent.actorId = actorId;
    result.actionSet.attempts[0].actorId = actorId;
    result.actionSet.attempts[0].intent.actorId = actorId;
    result.intent.rawText = text(action.description || context.action) || 'Continue the scene.';
    result.actionSet.attempts[0].intent.rawText = result.intent.rawText;
    return result;
  }

  function resolveDmPlan(session, decision = {}, context = {}) {
    const transactionId = text(context.transactionId);
    if (!transactionId) throw fail('dm-transaction-missing', 'A DM turn requires a transaction identity.');
    const actions = list(decision.actions);
    if (actions.length > 16) throw fail('dm-actions-budget', 'A DM turn supports at most 16 ordered actions.');
    let candidate = clone(session), base = null, encounterRoundCompleted = false, playerActedInEncounter = false;
    const attempts = [], steps = [], allOps = [], allChecks = [];
    const requested = actions.length ? actions : [{ type: 'effects', effects: [], description: context.action }];
    for (const [order, action] of requested.entries()) {
      const before = clone(candidate);
      let result, applied = [], status = 'applied', problems = [];
      try {
        if (!action || typeof action !== 'object' || Array.isArray(action) || !['effects', 'attack', 'check', 'use-item', 'travel', 'move', 'equip', 'unequip'].includes(action.type || 'effects') || action.effects !== undefined && !Array.isArray(action.effects) || list(action.effects).length > 32) throw fail('dm-action-invalid', 'The DM action has an invalid shape or unsupported type.');
        const actorId = text(action.actorId) || playerId(candidate);
        const active = candidate.encounter?.status === 'active';
        const permitted = active && encounters.currentActor(candidate, candidate.encounter);
        const terminalOnly = active && (!permitted || encounterRoundCompleted) && (action.type || 'effects') === 'effects'
          && list(action.effects).length === 1 && action.effects[0]?.kind === 'encounter.end'
          && ['always', 'success'].includes(action.effects[0].when || 'always')
          && !action.costs?.length && !action.abilityId && !action.abilityCosts;
        if (encounterRoundCompleted && !terminalOnly) throw fail('dm-round-complete', 'This input already completed one encounter round. Continue on the next input.');
        if (active) {
          if (!terminalOnly) {
            if (actorId === playerId(session) && playerActedInEncounter) throw fail('dm-player-action-budget', 'The next player turn requires their next input.');
            if (permitted?.actorId !== actorId && permitted?.instanceId !== actorId && permitted?.id !== actorId && permitted !== actorId) {
              throw fail('encounter-action-not-current', 'This character is not currently permitted to act.');
            }
          }
        }
        result = resolutionForAction(candidate, action, { ...context, transactionId }, order);
        base ||= clone(result);
        const blocked = result.ruling.status === 'blocked' || result.semantics?.handling === 'diegetic-blocked'
          || result.semantics?.execution === 'unsupported-resolution';
        const partially = !blocked && result.checks.some(check => check.outcome === 'partial') && !result.checks.some(check => ['failure', 'critical-failure'].includes(check.outcome));
        const succeeded = !blocked && result.checks.every(check => ['success', 'critical-success'].includes(check.outcome));
        let ops = list(result.approvedOps).map(op => ({ ...op, actionOrder: order }));
        if (!blocked) {
          for (const [index, effect] of list(action.effects).entries()) {
            const condition = effect.when || (result.checks.length ? 'success' : 'always');
            if (!['always', 'success', 'failure', 'partial'].includes(condition)) throw fail('dm-effect-condition', 'Unknown effect condition.');
            if (condition === 'success' && !succeeded || condition === 'failure' && (succeeded || partially) || condition === 'partial' && !partially) continue;
            const options = { transactionId, order, index, turn: session.turn + 1,
              healthResource: storyStart.canonicalWorldHealthResource(context.world?.resourceSettings).resource };
            if (effect.kind === 'fact.inform') {
              const speaker = actorId === 'player' ? candidate.player.id : actorId;
              const listenerId = effect.listenerId === 'player' ? candidate.player.id : effect.listenerId;
              ops.push(effectOp(candidate, { ...effect, actorId: speaker, listenerId }, options));
            } else if (effect.kind === 'fact.assert' && Object.hasOwn(effect, 'supersedes')) {
              // Both operations go through the same atomic candidate application.
              const { supersedes, ...assertion } = effect;
              const prior = candidate.canon.facts.find(fact => fact.id === supersedes && fact.status !== 'retracted');
              if (!prior || ops.some(op => op.kind === 'fact.retract' && op.factId === supersedes)) {
                throw fail('dm-fact-outdated', 'Query the current fact before replacing it.');
              }
              const fact = { ...assertion.fact };
              for (const key of ['knownToActorIds','visibility','relatedRefs','assertionType','claimantActorId']) {
                if (Object.hasOwn(prior, key) && !Object.hasOwn(fact, key)) fact[key] = clone(prior[key]);
              }
              const next = effectOp(candidate, { ...assertion, fact }, options);
              ops.push(next, effectOp(candidate, { kind: 'fact.retract', factId: prior.id,
                replacementFactId: next.fact.id }, { ...options, index: index + ':prior' }));
            } else ops.push(effectOp(candidate, effect, options));
          }
        }
        if (blocked) {
          status = 'blocked'; problems = list(result.diagnostics);
        } else {
          ops.push(...mortality.planMortalityOps({ session: before, plannedOps: ops, turn: session.turn + 1, transactionId: transactionId + ':action:' + order }).map(op => ({ ...op, actionOrder: order })));
          let preview = reducer.applyStateOps(before, ops, { transactionId: transactionId + ':preview:' + order,
            timestamp: context.timestamp, checks: result.checks, locationCatalog: context.locationCatalog });
          if (!preview.ok) throw Object.assign(fail('dm-execution-blocked', preview.errors?.[0]?.message || 'World change was rejected.'), { problems: preview.errors });
          if (preview.session.encounter?.status === 'active') {
            const actorId = text(action.actorId) || playerId(before);
            const permitted = encounters.currentActor(before, preview.session.encounter);
            const permittedId = typeof permitted === 'string' ? permitted : permitted?.actorId || permitted?.instanceId || permitted?.id;
            if (permittedId === actorId) {
              const advance = {
                opId: transactionId + ':dm:' + order + ':advance', kind: 'encounter.advance', source: 'system',
                reason: 'The permitted character completed this action.', evidenceRefs: ['transaction:' + transactionId],
                actorId, actionToken: preview.session.encounter.actionToken,
                receipt: { outcome: result.actionSet.attempts[0].resolution.outcome }, actionOrder: order
              };
              const scheduling = encounters.advanceEncounter(before, preview.session.encounter, {
                actorId, actionToken: advance.actionToken, transactionId, receipt: advance.receipt, candidateSession: preview.session
              });
              encounterRoundCompleted ||= scheduling.lifecycleRequired;
              if (actorId === playerId(session)) playerActedInEncounter = true;
              ops.push(advance);
              preview = reducer.applyStateOps(before, ops, { transactionId: transactionId + ':preview:' + order,
                timestamp: context.timestamp, checks: result.checks, locationCatalog: context.locationCatalog });
              if (!preview.ok) throw fail('dm-encounter-preview', preview.errors?.[0]?.message || 'The encounter could not advance.');
            }
          }
          candidate = preview.session;
          applied = preview.appliedOps.map(op => ({ ...op, actionOrder: order }));
          allOps.push(...applied); allChecks.push(...result.checks);
          if (!succeeded) status = partially ? 'partial' : 'failed';
        }
      } catch (error) {
        candidate = before; status = 'blocked';
        problems = error.problems || [{ code: error.code || 'dm-execution-failed', message: error.message }];
        result ||= resolutionForAction(before, { type: 'effects', actorId: actorFor(before, text(action.actorId)) ? text(action.actorId) : playerId(before), effects: [], description: action.description }, { ...context, transactionId }, order);
        base ||= clone(result);
      }
      const attempt = clone(result.actionSet.attempts[0]);
      attempt.attemptId = transactionId + ':attempt:' + (order + 1);
      attempt.resolution.approvedOps = applied;
      if (status === 'blocked') { attempt.resolution.checks = []; attempt.resolution.outcome = 'blocked'; }
      attempts.push(attempt);
      steps.push({ order, actorId: attempt.actorId, status, checks: clone(attempt.resolution.checks),
        changes: applied.map(op => ({ kind: op.kind, opId: op.opId, ...(op.fact ? { fact: op.fact } : {}),
          ...(op.object ? { object: op.object } : {}), ...(op.quest ? { quest: op.quest } : {}),
          ...(op.instance ? { actorInstanceId: op.instance.instanceId, name: op.instance.name } : {}),
          ...(op.actorInstanceId ? { actorInstanceId: op.actorInstanceId } : {}),
          ...(op.changes ? { changes: clone(op.changes) } : {}),
          ...(op.questId ? { questId: op.questId } : {}), ...(op.objectId ? { objectId: op.objectId } : {}) })), problems });
    }
    const resolution = {
      ...base, transactionId, baseRevision: session.revision,
      turn: candidate.encounter?.status === 'active' && !encounterRoundCompleted ? session.turn : session.turn + 1,
      actionSet: { contractVersion: 1, primaryAttemptId: attempts[0].attemptId, attempts },
      checks: allChecks, approvedOps: allOps,
      ruling: { status: steps.every(step => step.status === 'blocked') ? 'blocked' : 'allowed', reason: text(decision.reason) || 'The DM decision was executed against current facts.' },
      diagnostics: steps.flatMap(step => step.problems),
      narrativeContract: { ...clone(base.narrativeContract), requiredFacts: [], forbiddenFacts: [] }
    };
    delete resolution.assessment;
    delete resolution.semantics;
    delete resolution.actionScope;
    const normalized = resolver.normalizeTurnResolution(resolution);
    const receipt = { transactionId, baseRevision: session.revision, candidateRevision: session.revision + 1, committed: false,
      steps, encounter: candidate.encounter ? encounters.projectEncounter(candidate, candidate.encounter) : null,
      roundCompleted: encounterRoundCompleted, relatedRefs: [...new Set([
        ...requested.flatMap(action => [action.actorId || playerId(session), ...list(action.targetIds)]),
        ...allOps.flatMap(op => [op.questId, op.quest?.id, op.objectId, op.object?.objectId, op.actorInstanceId,
          op.instance?.instanceId, op.actorId, op.targetActorId, op.owner?.actorId, op.from?.actorId, op.to?.actorId,
          op.listenerId, ...list(op.fact?.relatedRefs)])
      ].filter(Boolean))] };
    return { resolution: normalized, receipt, candidateSession: candidate };
  }

  // A second reader can identify consequences omitted by the DM. It sees the
  // post-ruling candidate, never supplies raw StateOps and cannot reroll a check.
  function storyReview(session, draft, ops) {
    const actors = [session.player, ...currentActors(session).filter(a => session.scene.actorInstanceIds.includes(a.instanceId))];
    const ids = new Set(actors.map(a => a.instanceId || a.id));
    const local = owner => owner.kind === 'player' || (owner.kind === 'actor' ? ids.has(owner.actorId)
      : owner.locationId === session.locationState.currentLocationId && owner.areaId === session.locationState.currentAreaId);
    return {
      playerId: session.player.id,
      blocks: list(draft.blocks).map(b => ({ id: b.id, type: b.type, text: b.text, speaker: b.speakerId })),
      actors: actors.map(a => ({ actorId: a.instanceId || a.id, name: a.name,
        health: list(a.resources).filter(r => r.resourceRole === 'health').map(r => ({ current: r.current, max: r.max })) })),
      objects: objects.projectObjects(session).filter(o => local(o.owner)).slice(0, 80)
        .map(({ objectId, owner, name, quantity }) => ({ objectId, owner, name, quantity })),
      alreadyApplied: ops.map(op => ({ kind: op.kind, actorId: op.actorId || op.targetActorId || op.instance?.instanceId,
        resourceId: op.resourceId, objectId: op.object?.objectId || op.objectId, name: op.object?.name || op.name || op.instance?.name }))
    };
  }

  function planStoryCorrections(session, review, observations, { transactionId, order, priorOps, healthResource }) {
    const ops = [], touched = new Set();
    const norm = name => text(name).normalize('NFKC').toLowerCase();
    const changedActors = new Set(priorOps.filter(op => op.kind === 'combat.damage' ||
      (op.kind === 'resource.adjust' && list(actorFor(session, op.actorId)?.resources)
        .some(r => r.id === op.resourceId && r.resourceRole === 'health'))).map(op => op.targetActorId || op.actorId));
    const inventoryOps = priorOps.filter(op => op.kind.startsWith('inventory.') || op.kind === 'controlled-item.transfer');
    const changedObjects = new Set(priorOps.flatMap(op => [op.objectId, op.object?.objectId]).filter(Boolean));
    const invalid = () => { throw fail('dm-story-conflict', 'The reported change does not match an available actor, object or source passage.'); };
    const visible = id => review.actors.some(a => a.actorId === id);
    const owner = id => {
      if (id === session.player.id || id === 'player') return { kind: 'player' };
      if (id === 'ground') return { kind: 'location', locationId: session.locationState.currentLocationId, areaId: session.locationState.currentAreaId };
      if (!visible(id)) invalid();
      return { kind: 'actor', actorId: id };
    };
    for (const row of list(observations)) {
      if (ops.length >= 12) invalid();
      const block = review.blocks.find(b => b.type === 'narration' && b.id === row?.blockId);
      if (!block || typeof row.quote !== 'string' || !text(row.quote) || !block.text.includes(row.quote)) invalid();
      let effect, key;
      if (row.kind === 'health') {
        const actorId = row.actorId === 'player' ? session.player.id : row.actorId;
        if (changedActors.has(actorId) || actorId === session.player.id && changedActors.has('player')) continue;
        if (!visible(actorId) || !Number.isSafeInteger(row.delta) || !row.delta) invalid();
        key = 'health:' + actorId;
        effect = { kind: 'health.adjust', actorId, delta: row.delta };
      } else if (row.kind === 'arrival') {
        if (!text(row.name) || !row.quote.includes(row.name)) invalid();
        key = 'arrival:' + norm(row.name);
        if (session.actorInstances.some(a => norm(a.name) === norm(row.name)) || norm(session.player.name) === norm(row.name)) continue;
        effect = { kind: 'actor.create', actor: { name: row.name, summary: text(row.summary) || row.quote } };
      } else if (row.kind === 'newItem') {
        if (inventoryOps.some(op => !op.name || norm(op.name) === norm(row.name))) continue;
        if (!text(row.name) || !row.quote.includes(row.name) || !Number.isSafeInteger(row.quantity) || row.quantity < 1) invalid();
        key = 'newItem:' + norm(row.name);
        if (review.objects.some(o => norm(o.name) === norm(row.name))) continue;
        effect = { kind: 'object.create', object: { name: row.name, description: text(row.description), quantity: row.quantity },
          owner: owner(row.to) };
      } else if (row.kind === 'handoff' || row.kind === 'consume') {
        const existing = objects.findObject(session, row.objectId);
        if (changedObjects.has(row.objectId) || inventoryOps.some(op => op.stackId
          ? op.stackId === existing?.stackId : op.itemTemplateId === existing?.itemTemplateId)) continue;
        const item = review.objects.find(o => o.objectId === row.objectId);
        if (!item || !Number.isSafeInteger(row.quantity) || row.quantity < 1 || row.quantity > item.quantity) invalid();
        key = 'object:' + row.objectId;
        if (row.kind === 'handoff') {
          effect = { kind: 'object.transfer', objectId: item.objectId, quantity: row.quantity, from: item.owner, to: owner(row.to) };
        } else {
          effect = { kind: 'object.consume', objectId: item.objectId, quantity: row.quantity };
        }
      } else invalid();
      if (touched.has(key)) continue;
      touched.add(key);
      const sourceRefs = ['record:' + transactionId + '#' + block.id];
      const params = { transactionId: transactionId + ':review', order, index: ops.length, turn: session.turn, healthResource };
      ops.push(effectOp(session, { ...effect, sourceRefs }, params));
    }
    if (ops.some(op => op.kind === 'resource.adjust')) {
      ops.push(...mortality.planMortalityOps({ session, plannedOps: ops, turn: session.turn, transactionId: transactionId + ':review' })
        .map(op => ({ ...op, actionOrder: order })));
    }
    return ops;
  }

  // Only the visible scene crosses the boundary to the writer. Never forward a
  // partial plan (especially a cut-off stop) or a private field from the DM.
  function visibleScene(scene) {
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return;
    const { beats, stop } = scene;
    if (!Array.isArray(beats) || !beats.length || beats.length > 12) return;
    let remaining = 1800;
    for (const line of [...beats, stop]) {
      if (typeof line !== 'string' || !line.trim()) return;
      remaining -= Array.from(line).length;
      if (remaining < 0) return;
    }
    // Optional background may be omitted in full, never cut mid-qualification.
    const context = typeof scene.context === 'string' ? scene.context.trim() : '';
    return { beats: beats.map(line => line.trim()), stop: stop.trim(),
      ...(context && Array.from(context).length <= Math.min(180, remaining) ? { context } : {}),
      ...(scene.conversationOnly === true ? { conversationOnly: true } : {}) };
  }

  return Object.freeze({ buildDmRequest, queryContext, resolveDmPlan, storyReview, planStoryCorrections, visibleScene,
    projectObjects: objects.projectObjects, EFFECTS: Object.freeze([...EFFECTS]) });
});
