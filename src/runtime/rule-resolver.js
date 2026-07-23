(function attachRuleResolver(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./contract-runtime.js') : root?.TextAdventureContracts,
    typeof module === 'object' && module.exports ? require('./state-ops.js') : root?.TextAdventureStateOps,
    typeof module === 'object' && module.exports ? require('./state-reducer.js') : root?.TextAdventureStateReducer,
    typeof module === 'object' && module.exports ? require('./settlement-projector.js') : root?.TextAdventureSettlementProjector,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/turn-intent.schema.json') : root?.TextAdventureRuntimeSchemas?.turnIntent,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/turn-resolution.schema.json') : root?.TextAdventureRuntimeSchemas?.turnResolution,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/state-op.schema.json') : root?.TextAdventureRuntimeSchemas?.stateOp,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/session-v2.schema.json') : root?.TextAdventureRuntimeSchemas?.sessionV2,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/action-assessment.schema.json') : root?.TextAdventureRuntimeSchemas?.actionAssessment
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureRuleResolver = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createRuleResolver(contracts, stateOps, reducer, projector, intentSchema, resolutionSchema, stateOpSchema, sessionSchema, actionAssessmentSchema) {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const INTENSITY = Object.freeze({
    relaxed: { dc: -2, pressure: 0.5, failureSeverity: 'minor' },
    standard: { dc: 0, pressure: 1, failureSeverity: 'standard' },
    harsh: { dc: 2, pressure: 1.25, failureSeverity: 'serious' },
    brutal: { dc: 4, pressure: 1.5, failureSeverity: 'severe' }
  });
  // These names are the stable TAS-side mapping for External planning intents.
  const intentKinds = new Set(['free-action', 'use-item', 'travel', 'move', 'teleport', 'fastTravel', 'attack', 'interact', 'simple-check', 'opening', 'clarification']);
  const envelope = (opId, kind, fields, reason, evidenceRefs = []) => ({ opId, kind, source: 'rule', reason, evidenceRefs, ...fields });
  const narrative = (session, status, reason, opIds, diagnostics = [], extraForbiddenFacts = []) => ({
    language: session.settings.narrativeLanguage,
    requiredFacts: [{ id: 'ruling', text: reason, sourceRefs: opIds }],
    forbiddenFacts: [...new Set([...(status === 'blocked' || status === 'needs-clarification' ? ['The blocked action succeeds.'] : []), ...extraForbiddenFacts])],
    allowedSpeakerInstanceIds: session.actorInstances.filter(actor => actor.presence === 'present' && actor.areaId === (session.scene.areaId || session.locationState?.currentAreaId) && actor.capabilities.canSpeak !== false).map(actor => actor.instanceId),
    requiredEvidenceIds: opIds,
    stylePolicies: [{ policy: 'experience-focus', value: session.settings.experienceFocus }, ...diagnostics],
    stopCondition: status === 'needs-clarification' ? 'Stop after the clarification request.' : 'Stop after the direct ruled consequence is visible.'
  });

  function parseTurnIntent(input, defaults = {}) {
    const source = typeof input === 'string' ? { rawText: input } : clone(input || {});
    const rawText = String(source.rawText ?? '').trim();
    const kind = source.kind || defaults.kind || 'free-action';
    const intent = {
      contractVersion: 1,
      rawText: rawText || '[empty input]',
      kind: intentKinds.has(kind) ? kind : 'clarification',
      actorId: String(source.actorId || defaults.actorId || 'player'),
      targetIds: [...new Set(Array.isArray(source.targetIds) ? source.targetIds.map(String).filter(Boolean) : [])],
      parameters: source.parameters && typeof source.parameters === 'object' && !Array.isArray(source.parameters) ? clone(source.parameters) : {},
      confidence: rawText && intentKinds.has(kind) ? Math.min(1, Math.max(0, Number(source.confidence ?? defaults.confidence ?? 1))) : 0
    };
    const validation = contracts.validateSchema(intentSchema, intent);
    return { ok: validation.ok && Boolean(rawText) && intent.kind !== 'clarification', intent, errors: validation.errors, empty: !rawText };
  }

  function seededRoll(seed) {
    let hash = 2166136261;
    for (const character of String(seed)) { hash ^= character.codePointAt(0); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0) % 20 + 1;
  }

  function classifyRawInput(rawText, context) {
    const normalized = String(rawText).normalize('NFKC').trim().toLocaleLowerCase('und');
    const matches = (context.intentCatalog || []).filter(entry => (entry.phrases || []).some(phrase => normalized.includes(String(phrase).normalize('NFKC').trim().toLocaleLowerCase('und'))));
    if (matches.length !== 1) return { rawText, ...(matches.length > 1 ? { kind: 'clarification' } : {}), actorId: 'player', targetIds: matches.map(entry => entry.targetId).filter(Boolean), parameters: {}, confidence: matches.length ? 0 : 0.5 };
    const match = matches[0];
    return { rawText, kind: match.kind, actorId: match.actorId || 'player', targetIds: match.targetId ? [match.targetId] : [], parameters: clone(match.parameters || {}), confidence: 1 };
  }

  /* Removed keyword-only adjudicator; authority-based assessFreeAction below is the sole path.
  function assessFreeActionLegacy(session, intent) {
    const rawText = String(intent.rawText || '').normalize('NFKC').trim();
    const contemplation = /(\bconsider\b|\bthink(?:ing)? about\b|\bmaybe\b|\bponder\b|考虑|想想|打算)/iu.test(rawText);
    const cliffJump = /(jump(?:ing)?|leap(?:ing)?|throw(?:ing)?)\s+(?:off|from)\s+(?:the\s+)?cliff|跳下悬崖|跳下峭壁/iu.test(rawText);
    const directKill = /(?:\bkill\b|\bmurder\b|\bexecute\b|杀死|杀掉|处决)/iu.test(rawText);
    if (cliffJump && !contemplation) return {
      status: 'blocked',
      reason: 'The described action is impossible in the current situation and produces no roll or death result.',
      diagnostics: [{ policy: 'impossible-action', action: 'cliff-jump', outcome: 'blocked' }],
      forbiddenFacts: ['The player jumps successfully.', 'The player dies from the described action.']
    };
    if (directKill && !contemplation) return {
      status: 'needs-check',
      reason: 'A claimed killing is an outcome, not an automatic fact; the action needs a valid target and adjudication.',
      diagnostics: [{ policy: 'claimed-outcome', action: 'kill', outcome: 'needs-adjudication' }],
      forbiddenFacts: ['The target is dead.', 'The player automatically succeeds.']
    };
    if (contemplation && (cliffJump || directKill)) return {
      status: 'allowed',
      reason: 'The player is considering an action; consideration does not execute it.',
      diagnostics: [{ policy: 'intent-only', action: cliffJump ? 'cliff-jump' : 'kill', outcome: 'no-execution' }],
      forbiddenFacts: ['The considered action is executed.', 'The target is dead.', 'The player dies from the considered action.']
    };
    return {
      status: 'allowed',
      reason: 'The player action is recorded as an intent; only adjudicated consequences may change authoritative state.',
      diagnostics: [{ policy: 'intent-only', outcome: 'await-adjudication' }],
      forbiddenFacts: ['The player action automatically changes inventory, resources, relationships, status, location, or life state.']
    };
  }

  */
  function assessFreeAction(session, intent, context = {}) {
    const rawText = String(intent.rawText || '').normalize('NFKC').trim();
    const contemplation = /(?:\bconsider\b|\bthinking? about\b|\bmaybe\b|\bponder\b|考虑|想想|打算)/iu.test(rawText);
    const cliffJump = /(?:jump(?:ing)?|leap(?:ing)?|throw(?:ing)?)\s+(?:off|from)\s+(?:the\s+)?cliff|跳下悬崖|跳下峭壁/iu.test(rawText);
    const killClaim = /(?:\bkill\b|\bmurder\b|\bexecute\b|杀死|杀掉|处决)/iu.test(rawText);
    const facts = Array.isArray(context.sceneFacts) ? context.sceneFacts.map(String) : [];
    const actors = [...(Array.isArray(session.actorInstances) ? session.actorInstances : []), ...(Array.isArray(context.actors) ? context.actors : [])];
    const targetName = rawText.match(/(?:kill|murder|execute|杀死|杀掉|处决)\s+([\p{L}\w:-]+)/iu)?.[1] || '';
    const target = intent.targetIds?.[0]
      ? actors.find(entry => entry.instanceId === intent.targetIds[0] || entry.id === intent.targetIds[0])
      : actors.find(entry => String(entry.name || '').toLocaleLowerCase('und') === targetName.toLocaleLowerCase('und'));
    const targetRefs = target ? [{ id: target.instanceId || target.id, kind: 'actor', name: target.name || '' }] : targetName ? [{ id: targetName, kind: 'unresolved-actor', name: targetName }] : [];
    const base = {
      normalizedIntent: { ...clone(intent), action: cliffJump ? 'jump' : killClaim ? 'attack' : 'free-action' },
      targetRefs, requiredFacts: [], satisfiedFacts: [], missingFacts: [], authoritativeEvidence: [], allowedOutcomeScope: [], forbiddenOutcomeClaims: [], reason: ''
    };
    if (contemplation && (cliffJump || killClaim)) return { ...base, status: 'allowed', requiredFacts: ['player-intent-is-consideration'], satisfiedFacts: ['player-intent-is-consideration'], authoritativeEvidence: [{ kind: 'input', text: rawText }], allowedOutcomeScope: ['describe consideration only'], forbiddenOutcomeClaims: ['executed action', 'movement', 'damage', 'death', 'target death'], reason: 'The input expresses consideration only; no execution or consequence is authorized.' };
    if (cliffJump) {
      const cliff = context.hazards?.cliff || context.hazards?.['hazard:cliff'];
      const exists = Boolean(cliff) || facts.some(fact => /cliff|悬崖|峭壁/iu.test(fact));
      const reachable = cliff?.reachable === true || facts.some(fact => /reachable cliff|可接近悬崖|靠近悬崖/iu.test(fact));
      base.requiredFacts = ['cliff-exists', 'cliff-is-reachable'];
      if (exists) { base.satisfiedFacts.push('cliff-exists'); base.authoritativeEvidence.push({ kind: 'scene-fact', value: 'cliff' }); } else base.missingFacts.push('cliff-exists');
      if (reachable) { base.satisfiedFacts.push('cliff-is-reachable'); base.authoritativeEvidence.push({ kind: 'scene-fact', value: 'cliff-reachable' }); } else base.missingFacts.push('cliff-is-reachable');
      if (base.missingFacts.length) return { ...base, status: 'blocked', allowedOutcomeScope: ['describe failed attempt or observation'], forbiddenOutcomeClaims: ['successful jump', 'damage', 'death'], reason: 'The current authoritative scene does not establish a reachable cliff.' };
      return { ...base, status: 'check-required', checkSpec: { kind: 'hazardous-movement', skillId: 'skill:athletics', difficulty: Number(cliff?.difficulty || 12) }, allowedOutcomeScope: ['attempt the jump', 'resolve movement and hazard outcome through a check'], forbiddenOutcomeClaims: ['automatic death'], reason: 'A reachable cliff is established, but the outcome requires a real check.' };
    }
    if (killClaim) {
      base.requiredFacts = ['target-is-present', 'target-is-interactable'];
      const present = Boolean(target && target.presence === 'present' && (!target.locationId || target.locationId === session.locationState?.currentLocationId) && (!target.areaId || target.areaId === session.locationState?.currentAreaId));
      const interactable = present && target.capabilities?.canRespond !== false;
      if (present) { base.satisfiedFacts.push('target-is-present'); base.authoritativeEvidence.push({ kind: 'actor', id: target.instanceId || target.id, presence: target.presence }); } else base.missingFacts.push('target-is-present');
      if (interactable) base.satisfiedFacts.push('target-is-interactable'); else base.missingFacts.push('target-is-interactable');
      if (!target || base.missingFacts.length) return { ...base, status: 'blocked', allowedOutcomeScope: ['describe failed attempt or lack of target'], forbiddenOutcomeClaims: ['target death'], reason: 'The claimed target is not present and interactable in the authoritative scene.' };
      return { ...base, status: 'check-required', normalizedIntent: { ...base.normalizedIntent, action: 'attack', targetId: target.instanceId || target.id }, checkSpec: { kind: 'attack', targetId: target.instanceId || target.id, difficulty: Number(target.combat?.difficulty || 10) }, allowedOutcomeScope: ['attempt an attack', 'resolve damage and death only through a validated check'], forbiddenOutcomeClaims: ['automatic target death'], reason: 'The target is present, but a claimed killing requires attack adjudication.' };
    }
    return { ...base, status: 'allowed', allowedOutcomeScope: ['describe observation, speech, or intent without authoritative state change'], forbiddenOutcomeClaims: ['unsubmitted state changes'], reason: 'The action is a non-mutating free action.' };
  }

  function findResource(session, actorId, resourceId) {
    const owner = actorId === session.player.id || actorId === 'player' ? session.player : session.actorInstances.find(actor => actor.instanceId === actorId);
    return owner?.resources.find(resource => resource.id === resourceId);
  }

  function equippedEffects(session) {
    const equipment = Array.isArray(session.player.equipment) ? session.player.equipment : [];
    return equipment.flatMap(entry => {
      const stack = session.player.inventory.find(item => item.stackId === entry.stackId);
      if (!stack) return [];
      const variants = Array.isArray(stack.data?.legacyVariants) ? stack.data.legacyVariants : [];
      const effects = Array.isArray(stack.data?.effects) ? stack.data.effects : variants.flatMap(item => Array.isArray(item.effects) ? item.effects : []);
      return effects.map(effect => ({ ...clone(effect), slotId: entry.slotId, stackId: entry.stackId, itemName: stack.name }));
    });
  }

  function resolveTurn(session, input, context = {}) {
    const parsed = parseTurnIntent(typeof input === 'string' ? classifyRawInput(input, context) : input, { actorId: session.player.id });
    const intent = parsed.intent;
    const transactionId = String(context.transactionId || '').trim();
    if (!transactionId) throw new Error('resolveTurn requires an explicit transactionId.');
    const intensity = INTENSITY[session.settings.gameIntensity] || INTENSITY.standard;
    const equipmentEffects = equippedEffects(session);
    const diagnostics = [{ policy: 'game-intensity', value: session.settings.gameIntensity, dcModifier: intensity.dc, resourcePressure: intensity.pressure, failureSeverity: intensity.failureSeverity }];
    if (equipmentEffects.length) diagnostics.push({ policy: 'equipment-effects', effects: equipmentEffects });
    let status = 'allowed', reason = 'The action is locally possible.', checks = [], approvedOps = [], extraForbiddenFacts = [];

    if (!parsed.ok) {
      status = 'needs-clarification';
      reason = parsed.empty ? 'A player action is required.' : 'The action kind or target is unclear.';
    } else if (intent.targetIds.length > 1 && ['use-item', 'travel', 'interact'].includes(intent.kind)) {
      status = 'needs-clarification'; reason = 'Choose one target for this action.';
    } else if (intent.kind === 'free-action') {
      const assessment = assessFreeAction(session, intent, context);
      status = assessment.status === 'check-required' ? 'needs-check' : assessment.status === 'clarification-required' ? 'needs-clarification' : assessment.status;
      reason = assessment.reason;
      diagnostics.push({ policy: 'action-assessment', assessment });
      extraForbiddenFacts = assessment.forbiddenOutcomeClaims;
    } else if (intent.kind === 'use-item') {
      const itemId = intent.targetIds[0];
      const stack = session.player.inventory.find(item => item.itemTemplateId === itemId || item.stackId === itemId);
      const rule = context.itemRules?.[itemId] || context.itemRules?.[stack?.itemTemplateId];
      if (!itemId) { status = 'needs-clarification'; reason = 'Choose an item to use.'; }
      else if (!stack) { status = 'blocked'; reason = `Item ${itemId} is unavailable.`; }
      else if (!rule) { status = 'blocked'; reason = `Item ${itemId} has no deterministic use rule.`; }
      else {
        const resource = findResource(session, intent.actorId, rule.resourceId);
        if (!resource) { status = 'blocked'; reason = `Resource ${rule.resourceId} is unavailable.`; }
        else if (rule.delta > 0 && typeof resource.max === 'number' && resource.current >= resource.max) { status = 'blocked'; reason = `${rule.resourceId} is already full.`; }
        else {
          const effect = Math.sign(rule.delta) * Math.max(1, Math.round(Math.abs(rule.delta) / intensity.pressure));
          approvedOps = [
            envelope(`${transactionId}:effect`, 'resource.adjust', { actorId: intent.actorId, resourceId: rule.resourceId, delta: effect, clamp: rule.delta > 0 }, reason),
            envelope(`${transactionId}:consume`, 'inventory.adjust', { actorId: intent.actorId, itemTemplateId: stack.itemTemplateId, stackId: stack.stackId, quantityDelta: -(rule.consumeQuantity || 1) }, reason)
          ];
          reason = `Use ${stack.name} and apply its deterministic effect.`;
          approvedOps.forEach(op => { op.reason = reason; });
        }
      }
    } else if (['travel', 'move', 'teleport', 'fastTravel'].includes(intent.kind)) {
      const areaId = intent.targetIds[0];
      const locationMode = intent.parameters.travelMode === 'location' || ['teleport', 'fastTravel'].includes(intent.kind);
      if (!areaId) { status = 'needs-clarification'; reason = 'Choose a travel destination.'; }
      else if (locationMode) {
        const locationId = String(intent.parameters.locationId || areaId).trim();
        const destination = context.locationCatalog?.find(location => location.id === locationId);
        if (!destination) { status = 'blocked'; reason = `Location ${locationId} is not known or available.`; }
        else if (locationId === session.locationState.currentLocationId) { status = 'blocked'; reason = 'The destination is the current Location; use MOVE for an Area path.'; }
        else if (intent.kind === 'travel' && Array.isArray(context.reachableLocationIds) && !context.reachableLocationIds.includes(locationId)) { status = 'blocked'; reason = `Location ${locationId} is outside the available travel range.`; }
        else {
          const destinationAreaId = String(intent.parameters.areaId || destination.areaId || destination.areas?.[0]?.id || '').trim();
          reason = intent.kind === 'teleport' ? `Teleport to Location ${locationId}.` : intent.kind === 'fastTravel' ? `Fast travel to Location ${locationId}.` : `Travel to Location ${locationId}.`;
          approvedOps = [envelope(`${transactionId}:travel`, 'player.move', { locationId, areaId: destinationAreaId }, reason)];
        }
      } else if (!Array.isArray(context.reachableAreaIds) || !context.reachableAreaIds.includes(areaId)) {
        status = 'blocked'; reason = `Area ${areaId} is not adjacent or reachable within this Location.`;
      } else {
        const locationId = String(intent.parameters.locationId || context.locationByArea?.[areaId] || '').trim();
        if (!locationId) { status = 'needs-clarification'; reason = `The Location for Area ${areaId} is unresolved.`; }
        else { reason = `MOVE to Area ${areaId} within Location ${locationId}.`; approvedOps = [envelope(`${transactionId}:move`, 'player.move', { locationId, areaId }, reason)]; }
      }
    } else if (intent.kind === 'attack') {
      const targetId = intent.targetIds[0];
      if (!targetId) { status = 'needs-clarification'; reason = 'Choose an attack target.'; }
      else { status = 'needs-check'; reason = 'An attack is an intent; resolve its check and outcome before changing authoritative state.'; diagnostics.push({ policy: 'intent-mapping', action: 'attack', outcome: 'needs-adjudication', targetId }); extraForbiddenFacts = ['The target is already wounded or dead.', 'The attack automatically succeeds.']; }
    } else if (intent.kind === 'interact') {
      const targetId = intent.targetIds[0];
      if (!targetId) { status = 'needs-clarification'; reason = 'Choose one interaction target.'; }
      else if (!context.interactableIds?.includes(targetId)) { status = 'blocked'; reason = `Target ${targetId} is unavailable here.`; }
    } else if (intent.kind === 'simple-check') {
      const baseDifficulty = Number.isFinite(Number(intent.parameters.difficulty)) ? Number(intent.parameters.difficulty) : 10;
      const difficulty = baseDifficulty + intensity.dc;
      const skillId = String(intent.parameters.skillId || 'untrained');
      const equipmentModifier = equipmentEffects.reduce((total, effect) => {
        const target = String(effect.skillId || effect.attributeId || effect.name || '').trim();
        return total + (target === skillId ? Number(effect.modifier ?? effect.value) || 0 : 0);
      }, 0);
      const modifier = Number(session.player.skills.find(skill => skill.id === skillId)?.modifier || 0) + equipmentModifier;
      if (context.seed === undefined || context.seed === null || context.seed === '') {
        status = 'needs-check'; reason = `A deterministic ${skillId} check is required.`;
        diagnostics.push({ policy: 'pending-check', checkId: `${transactionId}:check`, actorId: intent.actorId, skillId, difficulty });
      } else {
        const roll = seededRoll(context.seed), total = roll + modifier;
        const outcome = roll === 1 ? 'critical-failure' : roll === 20 ? 'critical-success' : total >= difficulty + 5 ? 'critical-success' : total >= difficulty ? 'success' : total >= difficulty - 3 ? 'partial' : 'failure';
        checks = [{ checkId: `${transactionId}:check`, kind: 'simple-check', actorId: intent.actorId, skillId, difficulty, seed: String(context.seed), roll, total, outcome }];
        status = outcome === 'partial' ? 'partial' : outcome.includes('success') ? 'allowed' : 'blocked';
        reason = `The ${skillId} check resolves as ${outcome} (${total} vs DC ${difficulty}).`;
      }
    }

    const opValidation = stateOps.validateStateOpBatch(approvedOps);
    if (!opValidation.ok) throw Object.assign(new Error('Resolver produced invalid StateOps.'), { validation: opValidation });
    let settlementPreview = [];
    if (approvedOps.length) {
      const preview = reducer.applyStateOps(session, approvedOps, { transactionId: `preview:${transactionId}`, timestamp: String(context.timestamp || session.updatedAt) });
      if (!preview.ok) { status = 'blocked'; reason = preview.errors[0]?.message || 'The action cannot be applied.'; approvedOps = []; }
      else settlementPreview = projector.projectSettlements(session, preview.session, preview.appliedOps);
    }
    const opIds = approvedOps.map(op => op.opId);
    const resolution = {
      contractVersion: 2, transactionId, baseRevision: session.revision,
      turn: Number.isInteger(context.turn) ? context.turn : Math.max(0, ...session.narrative.records.map(record => Number(record.turn) || 0)) + 1,
      intent, ruling: { status, reason }, checks, approvedOps, narrativeContract: narrative(session, status, reason, opIds, diagnostics, extraForbiddenFacts), settlementPreview,
      diagnostics,
      ...(intent.kind === 'free-action' ? { assessment: assessFreeAction(session, intent, context) } : {})
    };
    const validation = contracts.validateSchema(resolutionSchema, resolution, { schemas: { 'turn-intent.schema.json': intentSchema, 'turn-resolution.schema.json': resolutionSchema, 'state-op.schema.json': stateOpSchema, 'session-v2.schema.json': sessionSchema, 'action-assessment.schema.json': actionAssessmentSchema } });
    if (!validation.ok) throw Object.assign(new Error('Resolver produced an invalid TurnResolution.'), { validation });
    return resolution;
  }

  function installRuleResolverSchemas(next = {}) {
    intentSchema = clone(next.intentSchema);
    resolutionSchema = clone(next.resolutionSchema);
    stateOpSchema = clone(next.stateOpSchema);
    sessionSchema = clone(next.sessionSchema);
    actionAssessmentSchema = clone(next.actionAssessmentSchema || actionAssessmentSchema);
  }

  function validateActionAssessment(value) {
    return contracts.validateSchema(actionAssessmentSchema, value);
  }

  return Object.freeze({ INTENSITY, assessFreeAction, classifyRawInput, equippedEffects, installRuleResolverSchemas, parseTurnIntent, resolveTurn, seededRoll, validateActionAssessment });
});
