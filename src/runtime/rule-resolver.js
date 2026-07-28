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
  const intentKinds = new Set(['free-action', 'use-item', 'equip', 'unequip', 'travel', 'move', 'teleport', 'fastTravel', 'attack', 'interact', 'simple-check', 'opening', 'clarification']);
  const deterministicKinds = new Set(['use-item', 'equip', 'unequip', 'travel', 'move', 'teleport', 'fastTravel']);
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

  function inferResolutionSemantics(status, checks = [], approvedOps = [], intent = {}) {
    const check = Array.isArray(checks) ? checks.at(-1) : null;
    if (status === 'needs-clarification') {
      return { execution: 'needs-clarification', handling: 'narrative-only', outcome: 'none' };
    }
    if (status === 'needs-check') {
      return { execution: 'unsupported-resolution', handling: 'checked', outcome: 'none' };
    }
    if (check?.outcome) {
      return { execution: 'resolved', handling: 'checked', outcome: check.outcome };
    }
    if (status === 'blocked') {
      return { execution: 'resolved', handling: 'diegetic-blocked', outcome: 'diegetic-blocked' };
    }
    if (deterministicKinds.has(intent?.kind) || approvedOps.length) {
      return { execution: 'resolved', handling: 'deterministic', outcome: 'automatic-success' };
    }
    return { execution: 'resolved', handling: 'narrative-only', outcome: 'none' };
  }

  function projectCompatibilityRuling(semantics, reason) {
    let status = 'allowed';
    if (semantics.execution === 'needs-clarification') status = 'needs-clarification';
    else if (semantics.execution === 'unsupported-resolution') status = 'needs-check';
    else if (semantics.handling === 'diegetic-blocked') status = 'blocked';
    else if (semantics.outcome === 'partial') status = 'partial';
    return { status, reason: String(reason || 'The action has been resolved.') };
  }

  function normalizeTurnResolution(value) {
    const resolution = clone(value || {});
    if (!resolution.semantics) {
      resolution.semantics = inferResolutionSemantics(
        resolution.ruling?.status,
        resolution.checks,
        resolution.approvedOps,
        resolution.intent
      );
      resolution.ruling = projectCompatibilityRuling(resolution.semantics, resolution.ruling?.reason);
    }
    return resolution;
  }

  function validateTurnResolution(value, { normalize = true } = {}) {
    const resolution = normalize ? normalizeTurnResolution(value) : clone(value);
    const validation = contracts.validateSchema(resolutionSchema, resolution, {
      schemas: {
        'turn-intent.schema.json': intentSchema,
        'turn-resolution.schema.json': resolutionSchema,
        'state-op.schema.json': stateOpSchema,
        'session-v2.schema.json': sessionSchema,
        'action-assessment.schema.json': actionAssessmentSchema
      }
    });
    return { ...validation, resolution };
  }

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

  function isDeterministicIntent(input, context = {}) {
    const parsed = parseTurnIntent(typeof input === 'string' ? classifyRawInput(input, context) : input);
    if (!parsed.ok) return { parsed, deterministic: false };
    const intent = parsed.intent;
    if (deterministicKinds.has(intent.kind)) return { parsed, deterministic: true };
    if (intent.kind === 'interact') {
      const targetId = intent.targetIds[0];
      return { parsed, deterministic: Boolean(targetId && context.interactableIds?.includes(targetId) && context.interactionRules?.[targetId]) };
    }
    if (intent.kind === 'simple-check') {
      const skillId = String(intent.parameters.skillId || '');
      return { parsed, deterministic: Boolean(skillId && Number.isFinite(Number(intent.parameters.difficulty)) && context.allowedCheckSkillIds?.includes(skillId)) };
    }
    return { parsed, deterministic: false };
  }

  function requiresActionAssessment(input, context = {}) {
    const classification = isDeterministicIntent(input, context);
    const intent = classification.parsed.intent;
    if (!classification.parsed.ok || classification.deterministic) {
      return { ...classification, requiresAssessment: false };
    }
    if (intent.kind !== 'free-action' && intent.kind !== 'interact') {
      return { ...classification, requiresAssessment: true };
    }

    const normalized = String(intent.rawText || '').normalize('NFKC').trim().toLocaleLowerCase('und');
    const dialoguePattern = /^(?:who are you|what is your name|tell me about yourself|你是谁|你叫什么|介绍一下你自己)[?？。.!！]*$/u;
    if (intent.kind === 'free-action' && dialoguePattern.test(normalized)) {
      const actors = [...new Set((context.presentActorInstanceIds || []).map(String).filter(Boolean))];
      if (actors.length === 1) {
        intent.kind = 'interact';
        intent.targetIds = actors;
        intent.parameters = { ...intent.parameters, interaction: 'conversation' };
        return { ...classification, requiresAssessment: false };
      }
      intent.kind = 'clarification';
      intent.confidence = 0;
      return { ...classification, requiresAssessment: false };
    }
    const statefulPattern = /\b(?:attack|ambush|fight|kill|shoot|stab|strike|steal|pickpocket|break|force|burn|poison|heal|cast|spend|buy|sell|take|drop|give|equip|unequip|use|consume|travel|leave|enter|climb|jump|sneak|escape)\b|攻击|袭击|战斗|杀|射击|刺|偷|抢|破坏|强行|燃烧|下毒|治疗|施法|花费|购买|出售|拿走|丢弃|给予|装备|使用|消耗|旅行|离开|进入|攀爬|跳跃|潜行|逃跑/u;
    const checkPattern = /\b(?:try|attempt|check|test|convince|persuade|deceive|intimidate|threaten|unlock|disarm|track|search for)\b|尝试|检定|说服|欺骗|威胁|恐吓|开锁|解除|追踪|搜寻/u;
    const authorityPattern = /\b(?:do i have|can i afford|am i able|is .* (?:true|real|safe)|how much|where exactly)\b|我有|买得起|能否做到|是否真实|是否安全|确切位置|多少/u;
    const ambiguityPattern = /\b(?:that one|them|him|her|it)\b|那个|他们|他|她|它/u;
    const requiresAssessment = statefulPattern.test(normalized)
      || checkPattern.test(normalized)
      || authorityPattern.test(normalized)
      || (ambiguityPattern.test(normalized) && !intent.targetIds.length);
    return { ...classification, requiresAssessment };
  }

  function authorityIndex(session, intent, context = {}) {
    const entries = new Map();
    const add = (id, kind, value = {}) => {
      const normalized = String(id || '').trim();
      if (normalized) entries.set(normalized, { id: normalized, kind, value });
    };
    add('input:player-action', 'input', { rawText: intent.rawText });
    add(session.player.id || 'player', 'actor', session.player);
    add(session.locationState?.currentLocationId, 'location', { current: true });
    add(session.locationState?.currentAreaId, 'area', { current: true });
    for (const actor of session.actorInstances || []) {
      add(actor.instanceId, 'actor', actor);
      add(actor.templateId, 'actor-template', actor);
      for (const resource of actor.resources || []) add(`${actor.instanceId}:resource:${resource.id}`, 'resource', resource);
      for (const status of actor.statuses || []) add(`${actor.instanceId}:status:${status.id || status}`, 'status', status);
    }
    for (const stack of session.player.inventory || []) {
      add(stack.stackId, 'item', stack);
      add(stack.itemTemplateId, 'item-template', stack);
    }
    for (const resource of session.player.resources || []) {
      add(resource.id, 'resource', resource);
      add(`player:resource:${resource.id}`, 'resource', resource);
    }
    for (const status of session.player.statuses || []) add(status.id || status, 'status', status);
    for (const fact of session.canon?.facts || []) add(fact.id, 'fact', fact);
    for (const location of context.locationCatalog || []) {
      add(location.id, 'location', location);
      for (const area of location.areas || []) add(area.id, 'area', area);
    }
    for (const [id, value] of Object.entries(context.authoritativeEntities || {})) add(id, value.kind || 'world-entity', value);
    for (const [id, value] of Object.entries(context.hazards || {})) add(id.startsWith('hazard:') ? id : `hazard:${id}`, 'hazard', value);
    return entries;
  }

  function evidenceFactIds(evidence) {
    return [...new Set([
      ...(Array.isArray(evidence?.factIds) ? evidence.factIds : []),
      ...(evidence?.fact ? [evidence.fact] : [])
    ].map(String).filter(Boolean))];
  }

  function validateAuthoritativeActionAssessment(session, intent, value, context = {}) {
    const schemaValidation = contracts.validateSchema(actionAssessmentSchema, value);
    if (!schemaValidation.ok) return { ok: false, recoverable: true, code: 'action-assessment-schema-invalid', errors: schemaValidation.errors };
    const forbiddenResultFields = ['stateOps', 'approvedOps', 'roll', 'total', 'outcome', 'damage', 'death', 'itemChange', 'resourceChange', 'locationChange'];
    const forbiddenField = [value.normalizedIntent, value.checkSpec]
      .filter(entry => entry && typeof entry === 'object')
      .flatMap(entry => forbiddenResultFields.filter(key => Object.prototype.hasOwnProperty.call(entry, key)))[0];
    if (forbiddenField) {
      return {
        ok: false,
        recoverable: true,
        code: 'action-assessment-claims-result',
        errors: [{ path: `ActionAssessment.${forbiddenField}`, message: `Action Adjudicator cannot provide ${forbiddenField}.` }]
      };
    }
    const assessment = clone(value);
    const authority = authorityIndex(session, intent, context);
    const unknownRefs = [];
    assessment.targetRefs = assessment.targetRefs.filter(ref => {
      const id = String(ref?.id || ref?.sourceRef || '').trim();
      if (id && authority.has(id)) return true;
      if (id) unknownRefs.push(id);
      return false;
    });
    const knownEvidence = assessment.authoritativeEvidence.filter(evidence => {
      const ref = String(evidence?.sourceRef || evidence?.id || evidence?.ref || '').trim();
      return ref && authority.has(ref);
    });
    const evidencedFacts = new Set(knownEvidence.flatMap(evidenceFactIds));
    const required = [...new Set(assessment.requiredFacts.map(String).filter(Boolean))];
    const declaredSatisfied = new Set(assessment.satisfiedFacts.map(String));
    const satisfied = required.filter(fact => declaredSatisfied.has(fact) && evidencedFacts.has(fact));
    const missing = [...new Set([
      ...assessment.missingFacts.map(String),
      ...required.filter(fact => !satisfied.includes(fact)),
      ...unknownRefs.map(ref => `unresolved-authority:${ref}`)
    ].filter(Boolean))];
    assessment.requiredFacts = required;
    assessment.satisfiedFacts = satisfied;
    assessment.missingFacts = missing;
    assessment.authoritativeEvidence = knownEvidence;

    const execution = String(assessment.normalizedIntent?.execution || assessment.normalizedIntent?.mode || '').trim();
    if (execution === 'consideration' || execution === 'hypothetical') {
      assessment.status = 'allowed';
      assessment.missingFacts = [];
      delete assessment.checkSpec;
      assessment.allowedOutcomeScope = ['describe the stated consideration without executing it'];
      assessment.forbiddenOutcomeClaims = [...new Set([...assessment.forbiddenOutcomeClaims, 'execution', 'movement', 'damage', 'death', 'state change'])];
      assessment.reason = 'The interpreted intent is non-executing; no authoritative consequence is permitted.';
      return { ok: true, assessment, checkRule: null };
    }
    if (assessment.status === 'clarification-required') return { ok: true, assessment, checkRule: null };
    if (missing.length) {
      assessment.status = 'blocked';
      delete assessment.checkSpec;
      assessment.allowedOutcomeScope = ['describe why the attempted action cannot be resolved from current authoritative facts'];
      assessment.forbiddenOutcomeClaims = [...new Set([...assessment.forbiddenOutcomeClaims, 'successful execution', 'damage', 'death', 'inventory change', 'resource change', 'location change'])];
      assessment.reason = 'Required authoritative facts or entity references are missing.';
      return { ok: true, assessment, checkRule: null };
    }
    const normalizedAction = String(assessment.normalizedIntent?.action || assessment.checkSpec?.kind || '').trim();
    const mutatingActionKinds = new Set(['attack', 'hazardous-movement', ...(context.mutatingActionKinds || []).map(String)]);
    if (assessment.status === 'automatic') {
      const automaticRule = context.automaticRules?.[assessment.normalizedIntent?.ruleId];
      if (!automaticRule) {
        assessment.status = 'blocked';
        assessment.reason = 'No authoritative local automatic rule supports the proposed result.';
        assessment.forbiddenOutcomeClaims = [...new Set([...assessment.forbiddenOutcomeClaims, 'automatic state change'])];
        return { ok: true, assessment, checkRule: null, automaticRule: null };
      }
      return { ok: true, assessment, checkRule: null, automaticRule: clone(automaticRule) };
    }
    if (assessment.status === 'allowed' && mutatingActionKinds.has(normalizedAction)) {
      assessment.status = 'blocked';
      assessment.reason = 'This action requires a locally confirmed check or automatic rule.';
      assessment.forbiddenOutcomeClaims = [...new Set([...assessment.forbiddenOutcomeClaims, 'direct result', 'damage', 'death', 'state change'])];
      return { ok: true, assessment, checkRule: null };
    }
    if (assessment.status !== 'check-required') return { ok: true, assessment, checkRule: null };

    const candidate = assessment.checkSpec || {};
    const targetId = String(candidate.targetId || assessment.normalizedIntent?.targetId || assessment.targetRefs[0]?.id || '').trim();
    const target = authority.get(targetId);
    let rule = context.checkRules?.[candidate.ruleId] || context.checkRules?.[targetId] || context.checkRules?.[normalizedAction];
    if (!rule && normalizedAction === 'attack' && target?.kind === 'actor') rule = target.value?.combat?.checkRule;
    const targetPresent = target?.kind === 'actor'
      ? target.value.presence === 'present'
        && (!target.value.locationId || target.value.locationId === session.locationState?.currentLocationId)
        && (!target.value.areaId || target.value.areaId === session.locationState?.currentAreaId)
        && target.value.capabilities?.canRespond !== false
      : true;
    const targetKindAllowed = normalizedAction !== 'attack' || target?.kind === 'actor';
    const skillId = String(rule?.skillId || '').trim();
    const knownSkill = (session.player.skills || []).some(skill => skill.id === skillId);
    if (!rule || !target || !targetPresent || !targetKindAllowed || !skillId || !knownSkill || !Number.isFinite(Number(rule.difficulty))) {
      assessment.status = 'blocked';
      delete assessment.checkSpec;
      assessment.reason = 'No authoritative local rule supports the proposed check, target, skill, and difficulty.';
      assessment.forbiddenOutcomeClaims = [...new Set([...assessment.forbiddenOutcomeClaims, 'unvalidated check result', 'damage', 'death', 'state change'])];
      return { ok: true, assessment, checkRule: null };
    }
    assessment.checkSpec = {
      ruleId: String(rule.id || candidate.ruleId || targetId || normalizedAction),
      kind: String(rule.kind || candidate.kind || 'simple-check'),
      targetId,
      skillId,
      difficulty: Number(rule.difficulty)
    };
    return { ok: true, assessment, checkRule: clone(rule) };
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

  function checkModifier(session, actorId, skillId, effects = equippedEffects(session)) {
    const owner = actorId === session.player.id || actorId === 'player'
      ? session.player
      : session.actorInstances.find(actor => actor.instanceId === actorId);
    const base = Number(owner?.skills?.find(skill => skill.id === skillId)?.modifier || 0);
    const equipment = actorId === session.player.id || actorId === 'player'
      ? effects.reduce((total, effect) => {
        const target = String(effect.skillId || effect.attributeId || effect.name || '').trim();
        return total + (target === skillId ? Number(effect.modifier ?? effect.value) || 0 : 0);
      }, 0)
      : 0;
    return base + equipment;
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
    } else if (
      intent.targetIds.length > 1
      && ['use-item', 'travel', 'interact'].includes(intent.kind)
      && !context.adjudicated
      && !context.actionAssessment
    ) {
      status = 'needs-clarification'; reason = 'Choose one target for this action.';
    } else if (context.adjudicated || context.actionAssessment) {
      if (!context.actionAssessment) {
        const error = new Error('Adjudicated actions require one ActionAssessment before Resolver execution.');
        error.code = 'action-assessment-required';
        error.recoverable = true;
        throw error;
      }
      const validated = validateAuthoritativeActionAssessment(session, intent, context.actionAssessment, context);
      if (!validated.ok) {
        const error = new Error('ActionAssessment failed schema validation.');
        error.code = validated.code;
        error.recoverable = true;
        error.validation = validated.errors;
        throw error;
      }
      const assessment = validated.assessment;
      status = assessment.status === 'check-required' ? 'needs-check' : assessment.status === 'clarification-required' ? 'needs-clarification' : assessment.status === 'automatic' ? 'allowed' : assessment.status;
      reason = assessment.reason;
      diagnostics.push({ policy: 'action-assessment', assessment });
      extraForbiddenFacts = assessment.forbiddenOutcomeClaims;
      if (assessment.status === 'automatic' && validated.automaticRule) {
        approvedOps = (validated.automaticRule.ops || []).map((op, index) => envelope(
          `${transactionId}:automatic:${index + 1}`,
          op.kind,
          clone(op.fields || {}),
          assessment.reason,
          assessment.authoritativeEvidence.map(evidence => String(evidence.sourceRef || evidence.id || '')).filter(Boolean)
        ));
      }
      if (assessment.status === 'check-required' && validated.checkRule) {
        const skillId = assessment.checkSpec.skillId;
        const difficulty = assessment.checkSpec.difficulty + intensity.dc;
        const modifier = checkModifier(session, intent.actorId, skillId, equipmentEffects);
        if (context.seed === undefined || context.seed === null || context.seed === '') {
          diagnostics.push({ policy: 'pending-check', checkId: `${transactionId}:check`, actorId: intent.actorId, skillId, difficulty });
        } else {
          const roll = seededRoll(context.seed);
          const total = roll + modifier;
          const outcome = roll === 1 ? 'critical-failure' : roll === 20 ? 'critical-success' : total >= difficulty + 5 ? 'critical-success' : total >= difficulty ? 'success' : total >= difficulty - 3 ? 'partial' : 'failure';
          checks = [{ checkId: `${transactionId}:check`, kind: assessment.checkSpec.kind, actorId: intent.actorId, skillId, difficulty, seed: String(context.seed), roll, total, outcome }];
          status = outcome === 'partial' ? 'partial' : outcome.includes('success') ? 'allowed' : 'blocked';
          reason = `The ${skillId} check resolves as ${outcome} (${total} vs DC ${difficulty}).`;
          const outcomeOps = validated.checkRule.outcomeOps?.[outcome];
          if (Array.isArray(outcomeOps)) {
            approvedOps = outcomeOps.map((op, index) => envelope(`${transactionId}:check:${index + 1}`, op.kind, clone(op.fields || {}), reason, assessment.authoritativeEvidence.map(evidence => String(evidence.sourceRef || evidence.id || '')).filter(Boolean)));
          }
        }
      }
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
    } else if (intent.kind === 'equip') {
      const stackId = intent.targetIds[0];
      const stack = session.player.inventory.find(item => item.stackId === stackId || item.itemTemplateId === stackId);
      const slotId = Object.prototype.hasOwnProperty.call(intent.parameters, 'slotId') && intent.parameters.slotId !== null
        ? String(intent.parameters.slotId).trim() || null
        : null;
      if (!stackId || !stack) { status = 'blocked'; reason = `Item ${stackId || '(missing)'} is unavailable.`; }
      else {
        reason = `Equip ${stack.name}.`;
        approvedOps = [envelope(`${transactionId}:equip`, 'equipment.equip', { stackId: stack.stackId, slotId, equippedAt: String(context.timestamp || session.updatedAt) }, reason)];
      }
    } else if (intent.kind === 'unequip') {
      const stackId = intent.targetIds[0];
      if (!stackId || !session.player.equipment.some(entry => entry.stackId === stackId)) { status = 'blocked'; reason = `Equipped item ${stackId || '(missing)'} is unavailable.`; }
      else {
        reason = `Unequip ${stackId}.`;
        approvedOps = [envelope(`${transactionId}:unequip`, 'equipment.unequip', { stackId }, reason)];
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
      const modifier = checkModifier(session, intent.actorId, skillId, equipmentEffects);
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
    if (!opValidation.ok) throw Object.assign(new Error('Resolver produced invalid StateOps.'), { code: 'resolver-invalid-state-ops', validation: opValidation });
    let settlementPreview = [];
    if (approvedOps.length) {
      const preview = reducer.applyStateOps(session, approvedOps, { transactionId: `preview:${transactionId}`, timestamp: String(context.timestamp || session.updatedAt) });
      if (!preview.ok) {
        const gameplayConstraintCodes = new Set(['resource-out-of-range', 'inventory-underflow']);
        if (preview.errors.length > 0 && preview.errors.every(entry => gameplayConstraintCodes.has(entry.code))) {
          status = 'blocked';
          reason = preview.errors.map(entry => entry.message).join(' ');
          approvedOps = [];
        } else {
          const error = new Error(preview.errors[0]?.message || 'Resolver preview rejected approved StateOps.');
          error.code = 'resolver-preview-rejected';
          error.validation = preview.errors;
          throw error;
        }
      } else {
        settlementPreview = projector.projectSettlements(session, preview.session, preview.appliedOps);
      }
    }
    const opIds = approvedOps.map(op => op.opId);
    const semantics = inferResolutionSemantics(status, checks, approvedOps, intent);
    const ruling = projectCompatibilityRuling(semantics, reason);
    const outcomeForbiddenFacts = semantics.outcome === 'failure' || semantics.outcome === 'critical-failure'
      ? ['The attempted action succeeds.', 'The check is described as a success.']
      : semantics.outcome === 'partial' ? ['The action succeeds without its ruled cost or complication.'] : [];
    const resolution = normalizeTurnResolution({
      contractVersion: 2, transactionId, baseRevision: session.revision,
      turn: Number.isInteger(context.turn) ? context.turn : Math.max(0, ...session.narrative.records.map(record => Number(record.turn) || 0)) + 1,
      intent, ruling, semantics, checks, approvedOps, narrativeContract: narrative(session, ruling.status, reason, opIds, diagnostics, [...extraForbiddenFacts, ...outcomeForbiddenFacts]), settlementPreview,
      diagnostics,
      ...(diagnostics.some(entry => entry.policy === 'action-assessment')
        ? { assessment: diagnostics.find(entry => entry.policy === 'action-assessment').assessment }
        : {})
    });
    const validation = validateTurnResolution(resolution, { normalize: false });
    if (!validation.ok) throw Object.assign(new Error('Resolver produced an invalid TurnResolution.'), { code: 'resolver-invalid-resolution', validation });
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

  return Object.freeze({
    INTENSITY,
    classifyRawInput,
    checkModifier,
    equippedEffects,
    installRuleResolverSchemas,
    inferResolutionSemantics,
    isDeterministicIntent,
    normalizeTurnResolution,
    projectCompatibilityRuling,
    requiresActionAssessment,
    parseTurnIntent,
    resolveTurn,
    seededRoll,
    validateActionAssessment,
    validateAuthoritativeActionAssessment,
    validateTurnResolution
  });
});
