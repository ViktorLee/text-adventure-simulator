(function attachRuleResolver(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./contract-runtime.js') : root?.TextAdventureContracts,
    typeof module === 'object' && module.exports ? require('./state-ops.js') : root?.TextAdventureStateOps,
    typeof module === 'object' && module.exports ? require('./state-reducer.js') : root?.TextAdventureStateReducer,
    typeof module === 'object' && module.exports ? require('./settlement-projector.js') : root?.TextAdventureSettlementProjector,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/turn-intent.schema.json') : root?.TextAdventureRuntimeSchemas?.turnIntent,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/turn-resolution.schema.json') : root?.TextAdventureRuntimeSchemas?.turnResolution,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/state-op.schema.json') : root?.TextAdventureRuntimeSchemas?.stateOp,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/session-v2.schema.json') : root?.TextAdventureRuntimeSchemas?.sessionV2
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureRuleResolver = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createRuleResolver(contracts, stateOps, reducer, projector, intentSchema, resolutionSchema, stateOpSchema, sessionSchema) {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const INTENSITY = Object.freeze({
    relaxed: { dc: -2, pressure: 0.5, failureSeverity: 'minor' },
    standard: { dc: 0, pressure: 1, failureSeverity: 'standard' },
    harsh: { dc: 2, pressure: 1.25, failureSeverity: 'serious' },
    brutal: { dc: 4, pressure: 1.5, failureSeverity: 'severe' }
  });
  const intentKinds = new Set(['free-action', 'use-item', 'travel', 'interact', 'simple-check', 'opening', 'clarification']);
  const envelope = (opId, kind, fields, reason, evidenceRefs = []) => ({ opId, kind, source: 'rule', reason, evidenceRefs, ...fields });
  const narrative = (session, status, reason, opIds, diagnostics = []) => ({
    language: session.settings.narrativeLanguage,
    requiredFacts: [{ id: 'ruling', text: reason, sourceRefs: opIds }],
    forbiddenFacts: status === 'blocked' || status === 'needs-clarification' ? ['The blocked action succeeds.'] : [],
    allowedSpeakerInstanceIds: session.actorInstances.filter(actor => actor.presence === 'present' && actor.areaId === session.scene.areaId && actor.capabilities.canSpeak !== false).map(actor => actor.instanceId),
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
    let status = 'allowed', reason = 'The action is locally possible.', checks = [], approvedOps = [];

    if (!parsed.ok) {
      status = 'needs-clarification';
      reason = parsed.empty ? 'A player action is required.' : 'The action kind or target is unclear.';
    } else if (intent.targetIds.length > 1 && ['use-item', 'travel', 'interact'].includes(intent.kind)) {
      status = 'needs-clarification'; reason = 'Choose one target for this action.';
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
    } else if (intent.kind === 'travel') {
      const areaId = intent.targetIds[0];
      if (!areaId) { status = 'needs-clarification'; reason = 'Choose a travel destination.'; }
      else if (!Array.isArray(context.reachableAreaIds) || !context.reachableAreaIds.includes(areaId)) { status = 'blocked'; reason = `Area ${areaId} is not adjacent or reachable.`; }
      else {
        const locationId = String(intent.parameters.locationId || context.locationByArea?.[areaId] || '').trim();
        if (!locationId) { status = 'needs-clarification'; reason = `The location for area ${areaId} is unresolved.`; }
        else { reason = `Travel to reachable area ${areaId}.`; approvedOps = [envelope(`${transactionId}:travel`, 'player.move', { locationId, areaId }, reason)]; }
      }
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
      intent, ruling: { status, reason }, checks, approvedOps, narrativeContract: narrative(session, status, reason, opIds, diagnostics), settlementPreview,
      diagnostics
    };
    const validation = contracts.validateSchema(resolutionSchema, resolution, { schemas: { 'turn-intent.schema.json': intentSchema, 'turn-resolution.schema.json': resolutionSchema, 'state-op.schema.json': stateOpSchema, 'session-v2.schema.json': sessionSchema } });
    if (!validation.ok) throw Object.assign(new Error('Resolver produced an invalid TurnResolution.'), { validation });
    return resolution;
  }

  function installRuleResolverSchemas(next = {}) {
    intentSchema = clone(next.intentSchema);
    resolutionSchema = clone(next.resolutionSchema);
    stateOpSchema = clone(next.stateOpSchema);
    sessionSchema = clone(next.sessionSchema);
  }

  return Object.freeze({ INTENSITY, classifyRawInput, equippedEffects, installRuleResolverSchemas, parseTurnIntent, resolveTurn, seededRoll });
});
