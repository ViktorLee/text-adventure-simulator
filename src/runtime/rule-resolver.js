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
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/scene-event.schema.json') : root?.TextAdventureRuntimeSchemas?.sceneEvent,
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/action-assessment.schema.json') : root?.TextAdventureRuntimeSchemas?.actionAssessment,
    typeof module === 'object' && module.exports ? require('./session-v2.js') : root?.TextAdventureSessionV2,
    typeof module === 'object' && module.exports ? require('./resource-authority.js') : root?.TextAdventureResourceAuthority,
    typeof module === 'object' && module.exports ? require('./ability-cooldown.js') : root?.TextAdventureAbilityCooldown,
    typeof module === 'object' && module.exports ? require('./status-lifecycle.js') : root?.TextAdventureStatusLifecycle
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureRuleResolver = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createRuleResolver(contracts, stateOps, reducer, projector, intentSchema, resolutionSchema, stateOpSchema, sessionSchema, sceneEventSchema, actionAssessmentSchema, sessionV2, resourceAuthority, abilityCooldown, statusLifecycle) {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const INTENSITY = Object.freeze({
    relaxed: { dc: -2, pressure: 0.5, failureSeverity: 'minor' },
    standard: { dc: 0, pressure: 1, failureSeverity: 'standard' },
    harsh: { dc: 2, pressure: 1.25, failureSeverity: 'serious' },
    brutal: { dc: 4, pressure: 1.5, failureSeverity: 'severe' }
  });
  // Keep these intent names stable for compatibility with existing plans.
  const intentKinds = new Set(['free-action', 'use-item', 'equip', 'unequip', 'travel', 'move', 'teleport', 'fastTravel', 'attack', 'interact', 'simple-check', 'opening', 'clarification']);
  const deterministicKinds = new Set(['use-item', 'equip', 'unequip', 'travel', 'move', 'teleport', 'fastTravel']);
  const unresolvedActionForbiddenOutcomes = Object.freeze([
    'successful execution',
    'confirmed hit',
    'damage',
    'wound',
    'death',
    'resource/status/inventory/equipment change',
    'location/area/presence change',
    'Quest/Relationship/Canon/permanent fact',
    'transaction completion',
    'consent/commitment',
    'other permanent state change'
  ]);
  const SPEECH_QUOTES = Object.freeze([
    ['“', '”'], ['「', '」'], ['『', '』'], ['"', '"'], ["'", "'"]
  ]);
  const FORBIDDEN_CLAIM_ALIASES = Object.freeze([
    ['successful execution', /successful execution|direct result|automatic success|automatic state change|the blocked action succeeds|the attempted action succeeds|check.*success|描述为成功|execution|执行|成功执行/iu],
    ['confirmed hit', /confirmed hit|hit confirmed|击中|命中/iu],
    ['damage', /damage|伤害|受伤|伤口|流血/iu],
    ['wound', /wound|injur|伤口|受伤|流血/iu],
    ['death', /death|dead|killed|死亡|杀死|已死/iu],
    ['resource/status/inventory/equipment change', /resource change|status change|inventory change|equipment change|资源变化|状态变化|物品变化|装备变化|resource|inventory|equipment|status/iu],
    ['location/area/presence change', /location change|area change|presence change|movement|move|location|area|presence|地点变化|区域变化|场景存在|移动|离开/iu],
    ['Quest/Relationship/Canon/permanent fact', /quest change|quest|relationship change|relationship|canon|permanent fact|永久事实|任务变化|关系变化|canon fact/iu],
    ['transaction completion', /transaction completion|transaction|trade completed|交易完成|交易/iu],
    ['consent/commitment', /consent|commitment|promise|commit|agreement|承诺|同意|效忠|投降/iu],
    ['other permanent state change', /other permanent state change|state change|unauthorized state change|permanent|状态改变|永久改变/iu]
  ]);
  const FORBIDDEN_PROSE_CLAIM = /npc|actor response|response content|dialogue|reaction|answer|refusal|hesitat|question|scene description|ordinary conversation|回答|回应|反应|对白|拒绝|迟疑|问题|场景描述|普通对话|反问|撒谎/iu;
  const DAMAGE_OUTCOMES = new Set(['partial', 'success', 'critical-success']);
  const DAMAGE_FACTORS = Object.freeze({
    partial: { round: value => Math.floor(value * 0.5) },
    success: { round: value => value },
    'critical-success': { round: value => Math.ceil(value * 1.5) }
  });
  const envelope = (opId, kind, fields, reason, evidenceRefs = []) => ({ opId, kind, source: 'rule', reason, evidenceRefs, ...fields });
  const narrative = (session, status, reason, opIds, diagnostics = [], extraForbiddenFacts = []) => ({
    language: session.settings.narrativeLanguage,
    requiredFacts: [{ id: 'ruling', text: reason, sourceRefs: opIds }],
    forbiddenFacts: normalizeForbiddenOutcomeClaims([
      ...(status === 'blocked' || status === 'needs-clarification' ? ['The blocked action succeeds.'] : []),
      ...extraForbiddenFacts
    ]),
    allowedSpeakerInstanceIds: session.actorInstances.filter(actor => actor.presence === 'present' && actor.areaId === (session.scene.areaId || session.locationState?.currentAreaId) && actor.capabilities.canSpeak !== false).map(actor => actor.instanceId),
    requiredEvidenceIds: opIds,
    stylePolicies: [{ policy: 'experience-focus', value: session.settings.experienceFocus }, ...diagnostics],
    stopCondition: status === 'needs-clarification' ? 'Stop after the clarification request.' : 'Stop after the direct ruled consequence is visible.'
  });

  function inferResolutionSemantics(status, checks = [], approvedOps = [], intent = {}, explicitOutcome = '') {
    const check = Array.isArray(checks) && checks.length === 1 ? checks[0] : null;
    if (status === 'needs-clarification') {
      return { execution: 'needs-clarification', handling: 'narrative-only', outcome: 'none' };
    }
    if (status === 'needs-check') {
      return { execution: 'unsupported-resolution', handling: 'checked', outcome: 'none' };
    }
    const checkedOutcome = String(explicitOutcome || check?.outcome || '').trim();
    if (['critical-failure', 'failure', 'partial', 'success', 'critical-success'].includes(checkedOutcome)) {
      return { execution: 'resolved', handling: 'checked', outcome: checkedOutcome };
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

  function deterministicAttemptId(transactionId, index = 0) {
    return `${String(transactionId || '').trim()}:attempt:${index + 1}`;
  }

  function inferAttemptOutcome(status, checks = [], approvedOps = [], intent = {}) {
    return inferResolutionSemantics(status, checks, approvedOps, intent).outcome;
  }

  function effectiveSemanticIntent(intent, assessment = null) {
    const coarse = clone(intent || {});
    const actorTargetIds = [...new Set((assessment?.targetRefs || [])
      .filter(ref => ref?.kind === 'actor')
      .map(assessmentRefId)
      .filter(Boolean))];
    const assessedTargetId = String(
      assessment?.checkSpec?.targetId
      || assessment?.normalizedIntent?.targetId
      || ''
    ).trim();
    const consequenceFamily = assessment
      ? String(assessment.consequenceFamily || '').trim()
      : coarse.kind === 'attack' ? 'attack'
        : ['travel', 'move', 'teleport', 'fastTravel'].includes(coarse.kind) ? 'movement'
          : 'narrative-only';
    const exactActorAttack = consequenceFamily === 'attack'
      && actorTargetIds.length === 1
      && assessedTargetId === actorTargetIds[0];
    const effectiveKind = consequenceFamily === 'attack'
      ? 'attack'
      : consequenceFamily === 'movement'
        ? (['travel', 'move', 'teleport', 'fastTravel'].includes(coarse.kind) ? coarse.kind : 'move')
        : coarse.kind === 'attack' ? 'free-action' : coarse.kind;
    return {
      ...coarse,
      kind: effectiveKind,
      ...(consequenceFamily === 'attack'
        ? { targetIds: exactActorAttack ? [assessedTargetId] : [] }
        : {}),
      parameters: {
        ...clone(coarse.parameters || {}),
        consequenceFamily
      }
    };
  }

  function buildSingleAttemptActionSet(resolution) {
    const attemptId = deterministicAttemptId(resolution.transactionId, 0);
    return {
      contractVersion: 1,
      primaryAttemptId: attemptId,
      attempts: [{
        attemptId,
        actorId: String(resolution.intent?.actorId || 'player'),
        intent: clone(resolution.intent || {}),
        ...(resolution.assessment ? { assessment: clone(resolution.assessment) } : {}),
        ...(resolution.assessment?.mechanicalProposal
          ? { mechanicalProposal: clone(resolution.assessment.mechanicalProposal) }
          : {}),
        resolution: {
          outcome: inferAttemptOutcome(
            resolution.ruling?.status,
            resolution.checks,
            resolution.approvedOps,
            resolution.intent
          ),
          checks: clone(Array.isArray(resolution.checks) ? resolution.checks : []),
          approvedOps: clone(Array.isArray(resolution.approvedOps) ? resolution.approvedOps : [])
        }
      }]
    };
  }

  function normalizeTurnActionSet(value, resolution = {}) {
    if (!value || typeof value !== 'object' || !Array.isArray(value.attempts) || !value.attempts.length) {
      return buildSingleAttemptActionSet(resolution);
    }
    const actionSet = clone(value);
    if (actionSet.attempts.length === 1) {
      const attempt = actionSet.attempts[0];
      const nestedChecks = Array.isArray(attempt?.resolution?.checks) ? attempt.resolution.checks : [];
      const nestedOps = Array.isArray(attempt?.resolution?.approvedOps) ? attempt.resolution.approvedOps : [];
      const checkIds = new Set(nestedChecks.map(check => String(check?.checkId || '')).filter(Boolean));
      const opIds = new Set(nestedOps.map(op => String(op?.opId || '')).filter(Boolean));
      for (const check of Array.isArray(resolution.checks) ? resolution.checks : []) {
        if (!checkIds.has(String(check?.checkId || ''))) nestedChecks.push(clone(check));
      }
      for (const op of Array.isArray(resolution.approvedOps) ? resolution.approvedOps : []) {
        if (!opIds.has(String(op?.opId || ''))) nestedOps.push(clone(op));
      }
      if (attempt?.resolution) {
        attempt.resolution.checks = nestedChecks;
        attempt.resolution.approvedOps = nestedOps;
        attempt.resolution.outcome = inferAttemptOutcome(
          resolution.ruling?.status,
          nestedChecks,
          nestedOps,
          attempt.intent
        );
      }
    }
    return actionSet;
  }

  function actionSetProjection(actionSet) {
    const attempts = Array.isArray(actionSet?.attempts) ? actionSet.attempts : [];
    const primary = attempts.find(attempt => attempt.attemptId === actionSet.primaryAttemptId) || null;
    return {
      primary,
      checks: attempts.flatMap(attempt => clone(attempt?.resolution?.checks || [])),
      approvedOps: attempts.flatMap(attempt => clone(attempt?.resolution?.approvedOps || []))
    };
  }

  function normalizeTurnResolution(value) {
    const resolution = clone(value || {});
    resolution.actionSet = normalizeTurnActionSet(resolution.actionSet, resolution);
    const projection = actionSetProjection(resolution.actionSet);
    resolution.checks = projection.checks;
    resolution.approvedOps = projection.approvedOps;
    if (projection.primary?.intent) resolution.intent = clone(projection.primary.intent);
    if (projection.primary?.assessment) resolution.assessment = clone(projection.primary.assessment);
    if (!resolution.semantics) {
      resolution.semantics = inferResolutionSemantics(
        resolution.ruling?.status,
        resolution.checks,
        resolution.approvedOps,
        resolution.intent,
        projection.primary?.resolution?.outcome
      );
      resolution.ruling = projectCompatibilityRuling(resolution.semantics, resolution.ruling?.reason);
    }
    return resolution;
  }

  function validateTurnResolutionConsistency(resolution) {
    const errors = [];
    const add = (path, message) => errors.push({
      path,
      keyword: 'semantics',
      code: 'turn-resolution-inconsistent',
      message
    });
    const semantics = resolution?.semantics || {};
    const checks = Array.isArray(resolution?.checks) ? resolution.checks : [];
    const approvedOps = Array.isArray(resolution?.approvedOps) ? resolution.approvedOps : [];
    const rulingStatus = resolution?.ruling?.status;
    const attempts = Array.isArray(resolution?.actionSet?.attempts) ? resolution.actionSet.attempts : [];
    const attemptIds = attempts.map(attempt => String(attempt?.attemptId || ''));
    const primaryAttempt = attempts.find(attempt => attempt.attemptId === resolution?.actionSet?.primaryAttemptId);
    const primaryOutcome = primaryAttempt?.resolution?.outcome;
    const primaryChecks = Array.isArray(primaryAttempt?.resolution?.checks) ? primaryAttempt.resolution.checks : [];
    const primaryApprovedOps = Array.isArray(primaryAttempt?.resolution?.approvedOps) ? primaryAttempt.resolution.approvedOps : [];
    if (!primaryAttempt) {
      add('TurnResolution.actionSet.primaryAttemptId', 'The primary Attempt must reference one Attempt in the ActionSet.');
    }
    if (new Set(attemptIds).size !== attemptIds.length) {
      add('TurnResolution.actionSet.attempts', 'Attempt IDs must be unique within a TurnActionSet.');
    }
    const associatedCheckIds = attempts.flatMap(attempt => (attempt?.resolution?.checks || []).map(check => String(check?.checkId || '')));
    const associatedOpIds = attempts.flatMap(attempt => (attempt?.resolution?.approvedOps || []).map(op => String(op?.opId || '')));
    if (new Set(associatedCheckIds).size !== associatedCheckIds.length) {
      add('TurnResolution.actionSet.attempts', 'Each Check must belong to exactly one Attempt.');
    }
    if (new Set(associatedOpIds).size !== associatedOpIds.length) {
      add('TurnResolution.actionSet.attempts', 'Each approved StateOp must belong to exactly one Attempt.');
    }
    for (const attempt of attempts) {
      if (String(attempt?.intent?.actorId || '') !== String(attempt?.actorId || '')) {
        add('TurnResolution.actionSet.attempts', 'Attempt actorId must match its TurnIntent actorId.');
      }
      const attemptCheckIds = new Set((attempt?.resolution?.checks || []).map(check => String(check?.checkId || '')));
      for (const check of attempt?.resolution?.checks || []) {
        if (check.actorId && String(check.actorId) !== String(attempt.actorId)) {
          add('TurnResolution.actionSet.attempts', 'A Check actorId must match the owning Attempt actorId.');
        }
      }
      for (const op of attempt?.resolution?.approvedOps || []) {
        if (op.kind === 'combat.damage' && !attemptCheckIds.has(String(op.checkId || ''))) {
          add('TurnResolution.actionSet.attempts', 'Combat Damage must reference a Check owned by the same Attempt.');
        }
        if (op.kind === 'combat.damage' && String(op.attackerId || '') !== String(attempt.actorId || '')) {
          add('TurnResolution.actionSet.attempts', 'Combat Damage attackerId must match the owning Attempt actorId.');
        }
      }
    }
    const projected = actionSetProjection(resolution.actionSet);
    if (JSON.stringify(projected.checks) !== JSON.stringify(checks)) {
      add('TurnResolution.checks', 'TurnResolution checks must be the ActionSet compatibility projection.');
    }
    if (JSON.stringify(projected.approvedOps) !== JSON.stringify(approvedOps)) {
      add('TurnResolution.approvedOps', 'TurnResolution approvedOps must be the ActionSet compatibility projection.');
    }
    if (primaryAttempt && JSON.stringify(primaryAttempt.intent) !== JSON.stringify(resolution.intent)) {
      add('TurnResolution.intent', 'TurnResolution intent must project from the primary Attempt.');
    }
    if (primaryAttempt && JSON.stringify(primaryAttempt.assessment || null) !== JSON.stringify(resolution.assessment || null)) {
      add('TurnResolution.assessment', 'TurnResolution assessment must project from the primary Attempt.');
    }

    if (primaryChecks.length && semantics.handling !== 'checked') {
      add('TurnResolution.semantics.handling', 'A resolution with checks must use checked handling.');
    }
    if (primaryChecks.length && semantics.outcome !== primaryOutcome) {
      add('TurnResolution.semantics.outcome', 'The semantic outcome must match the primary Attempt outcome.');
    }
    if (semantics.handling === 'checked' && semantics.execution === 'resolved' && !primaryChecks.length) {
      add('TurnResolution.checks', 'Resolved checked handling requires a resolved check.');
    }

    const clarification = semantics.execution === 'needs-clarification' || rulingStatus === 'needs-clarification';
    if (clarification) {
      if (semantics.execution !== 'needs-clarification' || rulingStatus !== 'needs-clarification') {
        add('TurnResolution.ruling.status', 'Clarification semantics and ruling must agree.');
      }
      if (semantics.handling !== 'narrative-only' || semantics.outcome !== 'none') {
        add('TurnResolution.semantics', 'Clarification must be narrative-only with no outcome.');
      }
      if (primaryChecks.length || approvedOps.length) {
        add('TurnResolution', 'Clarification cannot contain checks or approved StateOps.');
      }
    }

    if (semantics.execution === 'unsupported-resolution') {
      if (rulingStatus !== 'needs-check' || semantics.handling !== 'checked' || semantics.outcome !== 'none') {
        add('TurnResolution.semantics', 'An unsupported resolution must remain a pending checked ruling with no outcome.');
      }
      if (primaryChecks.length || approvedOps.length) {
        add('TurnResolution', 'A pending checked ruling cannot contain resolved checks or approved StateOps.');
      }
    } else if (rulingStatus === 'needs-check') {
      add('TurnResolution.ruling.status', 'A needs-check ruling requires unsupported-resolution semantics.');
    }

    const diegeticBlocked = semantics.handling === 'diegetic-blocked'
      || semantics.outcome === 'diegetic-blocked'
      || rulingStatus === 'blocked';
    if (diegeticBlocked && (
      semantics.execution !== 'resolved'
      || semantics.handling !== 'diegetic-blocked'
      || semantics.outcome !== 'diegetic-blocked'
      || rulingStatus !== 'blocked'
    )) {
      add('TurnResolution.semantics', 'A blocked ruling requires a fully consistent diegetic-blocked semantic state.');
    }
    if (semantics.handling === 'diegetic-blocked' && (primaryChecks.length || approvedOps.length)) {
      add('TurnResolution', 'A diegetic block cannot contain checks or approved StateOps.');
    }

    if (semantics.handling === 'narrative-only' && primaryApprovedOps.some(op => op?.source !== 'system')) {
      add('TurnResolution.approvedOps', 'Narrative-only handling cannot approve permanent StateOps.');
    }

    const partial = semantics.outcome === 'partial' || rulingStatus === 'partial';
    if (partial && (semantics.outcome !== 'partial' || rulingStatus !== 'partial')) {
      add('TurnResolution.ruling.status', 'Partial check outcomes and compatibility rulings must agree.');
    }

    if (
      semantics.handling === 'checked'
      && ['failure', 'critical-failure'].includes(semantics.outcome)
      && rulingStatus !== 'allowed'
    ) {
      add('TurnResolution.ruling.status', 'Resolved check failures use an allowed compatibility ruling; blocked is reserved for world obstacles.');
    }

    if (semantics.outcome === 'automatic-success' && semantics.handling !== 'deterministic') {
      add('TurnResolution.semantics.handling', 'Automatic success requires deterministic handling.');
    }

    return { ok: errors.length === 0, errors };
  }

  function validateTurnResolution(value, { normalize = true } = {}) {
    const resolution = normalize ? normalizeTurnResolution(value) : clone(value);
    if (!resolution.actionSet) {
      resolution.actionSet = buildSingleAttemptActionSet(resolution);
    }
    const validation = contracts.validateSchema(resolutionSchema, resolution, {
      schemas: {
        'turn-intent.schema.json': intentSchema,
        'turn-resolution.schema.json': resolutionSchema,
        'state-op.schema.json': stateOpSchema,
        'session-v2.schema.json': sessionSchema,
        'scene-event.schema.json': sceneEventSchema,
        'action-assessment.schema.json': actionAssessmentSchema
      }
    });
    if (!validation.ok) return { ...validation, resolution };
    const consistency = validateTurnResolutionConsistency(resolution);
    return {
      ok: consistency.ok,
      errors: consistency.errors,
      resolution
    };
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

  function extractSpeechHint(rawInput) {
    const rawText = String(rawInput ?? '');
    if (!rawText.trim()) return null;
    for (const [open, close] of SPEECH_QUOTES) {
      const escapedOpen = open.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedClose = close.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = rawText.match(new RegExp(`${escapedOpen}([\\s\\S]*?)${escapedClose}`));
      if (match?.[1]?.trim()) return { mode: 'direct', text: match[1].trim() };
    }
    return null;
  }

  function isPureDirectSpeech(rawInput) {
    const rawText = String(rawInput ?? '').trim();
    return SPEECH_QUOTES.some(([open, close]) => {
      if (!rawText.startsWith(open)
        || !rawText.endsWith(close)
        || rawText.length <= open.length + close.length) return false;
      const content = rawText.slice(open.length, -close.length);
      return !SPEECH_QUOTES.some(([nestedOpen, nestedClose]) => (
        content.includes(nestedOpen) || content.includes(nestedClose)
      ));
    });
  }

  function normalizeForbiddenOutcomeClaims(values) {
    const claims = Array.isArray(values) ? values : [values];
    const normalized = [];
    claims.forEach(value => {
      const claim = String(value ?? '').normalize('NFKC').trim();
      if (!claim || FORBIDDEN_PROSE_CLAIM.test(claim)) return;
      const categories = FORBIDDEN_CLAIM_ALIASES
        .filter(([, pattern]) => pattern.test(claim))
        .map(([category]) => category);
      normalized.push(...(categories.length ? categories : ['other permanent state change']));
    });
    return [...new Set(normalized)];
  }

  function consequenceGate(input, classification) {
    const intent = classification?.parsed?.intent || {};
    const rawText = String(intent.rawText || (typeof input === 'string' ? input : '')).trim();
    const speechHint = extractSpeechHint(rawText);
    if (!classification?.parsed?.ok) {
      return {
        requiresAssessment: false,
        narrativeOnly: false,
        reason: 'clarification-required',
        diagnostics: ['routing:clarification-required'],
        ...(speechHint ? { speechHint } : {})
      };
    }
    if (classification.deterministic) {
      return {
        requiresAssessment: false,
        narrativeOnly: false,
        reason: 'deterministic-intent',
        diagnostics: ['routing:deterministic-intent'],
        ...(speechHint ? { speechHint } : {})
      };
    }

    const safeNarrative = intent.kind === 'free-action' && isPureDirectSpeech(rawText);
    const reason = safeNarrative ? 'safe-narrative-fast-path' : 'freeform-semantic-assessment';
    return {
      requiresAssessment: !safeNarrative,
      narrativeOnly: safeNarrative,
      reason,
      diagnostics: [`routing:${reason}`],
      ...(speechHint ? { speechHint } : {})
    };
  }

  function seededRoll(seed) {
    let hash = 2166136261;
    for (const character of String(seed)) { hash ^= character.codePointAt(0); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0) % 20 + 1;
  }

  function classifyRawInput(rawText, context) {
    const normalized = String(rawText).normalize('NFKC').trim().toLocaleLowerCase('und');
    const matches = (context.intentCatalog || []).filter(entry => (entry.phrases || []).some(phrase => normalized === String(phrase).normalize('NFKC').trim().toLocaleLowerCase('und')));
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
    const gate = consequenceGate(input, classification, context);
    return { ...classification, ...gate };
  }

  function isFinitePositiveNumber(value) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0;
  }

  function readExplicitDamage(source) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) return { status: 'absent' };
    const candidates = [];
    const unsupported = [];
    const inspect = (container, path) => {
      if (!container || typeof container !== 'object' || Array.isArray(container) || !Object.prototype.hasOwnProperty.call(container, 'damage')) return;
      const value = container.damage;
      if (isFinitePositiveNumber(value)) candidates.push({ value, path });
      else if (value !== undefined && value !== null) unsupported.push({ path, valueType: Array.isArray(value) ? 'array' : typeof value });
    };
    inspect(source, 'damage');
    inspect(source.data, 'data.damage');
    const distinctValues = [...new Set(candidates.map(candidate => candidate.value))];
    if (unsupported.length || distinctValues.length > 1) {
      return { status: 'unsupported', paths: [...unsupported.map(entry => entry.path), ...(distinctValues.length > 1 ? candidates.map(entry => entry.path) : [])] };
    }
    if (distinctValues.length === 1) return { status: 'usable', value: distinctValues[0], path: candidates[0].path };
    return { status: 'absent' };
  }

  function resolveCombatDamagePolicy({ outcome, current, max, ability, item, abilityDamage, itemDamage, healthMax, currentHealth, damageMultiplier = 1 } = {}) {
    if (!DAMAGE_OUTCOMES.has(outcome)) return { amount: 0, source: null, baseDamage: null };
    const resolvedMax = max === undefined ? healthMax : max;
    const abilityDescriptor = readExplicitDamage(ability || (isFinitePositiveNumber(abilityDamage) ? { damage: abilityDamage } : null));
    const itemDescriptor = readExplicitDamage(item || (isFinitePositiveNumber(itemDamage) ? { damage: itemDamage } : null));
    const source = abilityDescriptor.status === 'usable'
      ? { kind: 'ability', value: abilityDescriptor.value }
      : itemDescriptor.status === 'usable'
        ? { kind: 'item', value: itemDescriptor.value }
        : Number.isFinite(resolvedMax) && resolvedMax > 0
          ? { kind: 'fallback', value: resolvedMax * 0.10 }
          : null;
    if (!source) return { amount: 0, source: null, baseDamage: null, abilityDamage: abilityDescriptor, itemDamage: itemDescriptor };
    const baseDamage = Math.max(1, Math.round(source.value));
    const rawDamage = Math.max(1, DAMAGE_FACTORS[outcome].round(baseDamage * (Number.isFinite(damageMultiplier) ? damageMultiplier : 1)));
    return {
      amount: rawDamage,
      source,
      baseDamage,
      abilityDamage: abilityDescriptor,
      itemDamage: itemDescriptor
    };
  }

  function armorMitigationRatio(armor) {
    return Math.min(0.90, Math.max(0, (Number(armor) || 0) / 1000));
  }

  function equippedArmor(session) {
    return equippedEffects(session)
      .filter(effect => effect.kind === 'stat' && effect.stat === 'armor')
      .reduce((sum, effect) => sum + (Number(effect.value) || 0), 0);
  }

  function mitigateIncomingDamage(baseDamage, armor) {
    const base = Number.isFinite(Number(baseDamage)) ? Math.max(0, Math.round(Number(baseDamage))) : 0;
    const ratio = armorMitigationRatio(armor);
    return {
      baseDamage: base,
      armor: Number.isFinite(Number(armor)) ? Number(armor) : 0,
      armorMitigationRatio: ratio,
      amount: Math.max(0, Math.round(base * (1 - ratio) + 1e-9))
    };
  }

  function assessmentRefId(ref) {
    return String(ref?.id || ref?.sourceRef || ref?.ref || ref || '').trim();
  }

  function boundAttackTarget(session, assessment) {
    const refs = Array.isArray(assessment?.targetRefs) ? assessment.targetRefs : [];
    const ids = [...new Set(refs.map(assessmentRefId).filter(Boolean))];
    const declaredIds = [
      assessment?.normalizedIntent?.targetId,
      assessment?.checkSpec?.targetId
    ].map(value => String(value || '').trim()).filter(Boolean);
    const allIds = [...new Set([...ids, ...declaredIds])];
    if (refs.some(ref => ref?.kind && ref.kind !== 'actor')) return { target: null, code: 'combat-target-non-actor' };
    if (ids.length !== 1 || allIds.length !== 1) return { target: null, code: ids.length > 1 || allIds.length > 1 ? 'combat-target-ambiguous' : 'combat-target-unresolved' };
    const targetId = allIds[0];
    const mechanics = resolveActorMechanics(session, targetId);
    return mechanics ? { target: mechanics.actor, targetId: mechanics.actorId, mechanics } : { target: null, code: 'combat-target-unresolved' };
  }

  function boundSource(session, refs, collection, kind) {
    const ids = [...new Set((Array.isArray(refs) ? refs : []).map(assessmentRefId).filter(Boolean))];
    if (!ids.length) return { source: null, code: null };
    if (ids.length > 1) return { source: null, code: `combat-${kind}-ambiguous` };
    const source = collection.find(entry => String(entry?.id || entry?.stackId || '') === ids[0]);
    return source ? { source, sourceRef: ids[0], code: null } : { source: null, code: `combat-${kind}-unresolved` };
  }

  function combatHealthAuthority(session, attacker, assessment) {
    if (!attacker.isPlayer && attacker.healthResources.length !== 1) return {
      ops: [],
      diagnostics: [{ policy: 'combat-damage', code: 'combat-attacker-health-authority-unavailable', attackerId: attacker.actorId }]
    };
    const targetBinding = boundAttackTarget(session, assessment);
    if (!targetBinding.target) return {
      ops: [],
      diagnostics: [{ policy: 'combat-damage', code: targetBinding.code }]
    };
    const healthResources = targetBinding.mechanics.healthResources;
    if (healthResources.length !== 1) return {
      ops: [],
      diagnostics: [{
        policy: 'combat-damage',
        code: healthResources.length ? 'combat-health-authority-ambiguous' : 'combat-health-authority-unavailable',
        targetActorId: targetBinding.targetId
      }]
    };
    const health = healthResources[0];
    if (!Number.isFinite(health.current)) return {
      ops: [],
      diagnostics: [{ policy: 'combat-damage', code: 'combat-health-authority-unavailable', targetActorId: targetBinding.targetId }]
    };
    if (!String(health.id || '').trim() || (health.min !== undefined && (typeof health.min !== 'number' || health.min > 0))) return {
      ops: [],
      diagnostics: [{
        policy: 'combat-damage',
        code: String(health.id || '').trim() ? 'combat-health-authority-conflict' : 'combat-health-authority-unavailable',
        targetActorId: targetBinding.targetId,
        ...(String(health.id || '').trim() ? { resourceId: health.id } : {})
      }]
    };
    return { targetBinding, health, diagnostics: [] };
  }

  function combatDamageOps(session, attempt, assessment, transactionId, reason) {
    const attackerId = String(attempt?.actorId || '').trim();
    const intent = attempt?.intent || {};
    const checks = Array.isArray(attempt?.resolution?.checks) ? attempt.resolution.checks : [];
    const matchingChecks = checks.filter(check => (
      check?.kind === 'attack'
      && String(check.actorId || '') === attackerId
      && (!assessment?.checkSpec?.targetId || String(check.targetId || '') === String(assessment.checkSpec.targetId))
    ));
    const check = matchingChecks.length === 1 ? matchingChecks[0] : null;
    const attacker = resolveActorMechanics(session, attackerId);
    if (
      String(intent?.kind || '') !== 'attack'
      || !attacker
      || attacker.available !== true
      || assessment?.consequenceFamily !== 'attack'
      || !check
      || !DAMAGE_OUTCOMES.has(check.outcome)
    ) return { ops: [], diagnostics: [] };

    const healthAuthority = combatHealthAuthority(session, attacker, assessment);
    if (healthAuthority.diagnostics.length) return healthAuthority;
    const { targetBinding, health } = healthAuthority;

    const abilityBinding = boundSource(session, assessment?.abilityRefs, attacker.abilities || [], 'ability');
    const itemBinding = boundSource(session, assessment?.itemRefs, attacker.inventory || [], 'item');
    const diagnostics = [];
    for (const [kind, descriptor, binding] of [
      ['ability', readExplicitDamage(abilityBinding.source), abilityBinding],
      ['item', readExplicitDamage(itemBinding.source), itemBinding]
    ]) {
      if (descriptor.status === 'unsupported') diagnostics.push({ policy: 'combat-damage', code: 'combat-damage-unsupported', source: kind, ...(binding.sourceRef ? { sourceRef: binding.sourceRef } : {}) });
      if (binding.code) diagnostics.push({ policy: 'combat-damage', code: binding.code });
    }
    if (abilityBinding.code || itemBinding.code) return { ops: [], diagnostics };
    const damageBonus = attacker.isPlayer
      ? equippedEffects(session).filter(effect => effect.kind === 'stat' && effect.stat === 'damage').reduce((sum, effect) => sum + effect.value, 0)
      : 0;
    const policy = resolveCombatDamagePolicy({
      outcome: check.outcome,
      current: health.current,
      max: health.max,
      ability: abilityBinding.source,
      item: itemBinding.source,
      damageMultiplier: 1 + damageBonus * 0.10
    });
    for (const [kind, descriptor, binding] of [
      ['ability', policy.abilityDamage, abilityBinding],
      ['item', policy.itemDamage, itemBinding]
    ]) {
      if (descriptor?.status === 'unsupported' && !diagnostics.some(entry => entry.code === 'combat-damage-unsupported' && entry.source === kind)) diagnostics.push({ policy: 'combat-damage', code: 'combat-damage-unsupported', source: kind, ...(binding.sourceRef ? { sourceRef: binding.sourceRef } : {}) });
    }
    if (!policy.amount) {
      if (!policy.source && !(Number.isFinite(health.current) && health.current <= 0)) {
        diagnostics.push({ policy: 'combat-damage', code: 'combat-damage-fallback-unavailable', targetActorId: targetBinding.targetId });
      }
      return { ops: [], diagnostics };
    }
    const armor = targetBinding.mechanics.isPlayer ? equippedArmor(session) : 0;
    const mitigated = targetBinding.mechanics.isPlayer
      ? mitigateIncomingDamage(policy.amount, armor)
      : { baseDamage: policy.amount, armor: 0, armorMitigationRatio: 0, amount: policy.amount };
    if (!mitigated.amount) {
      diagnostics.push({ policy: 'combat-damage', code: 'combat-damage-mitigated-to-zero', targetActorId: targetBinding.targetId, armor: mitigated.armor, armorMitigationRatio: mitigated.armorMitigationRatio, baseDamage: mitigated.baseDamage });
      return { ops: [], diagnostics };
    }
    const availableHealth = Math.max(0, Math.floor(health.current));
    const appliedAmount = Math.min(mitigated.amount, availableHealth);
    if (!appliedAmount) return { ops: [], diagnostics };
    const explicitBinding = policy.source?.kind === 'ability' ? abilityBinding : policy.source?.kind === 'item' ? itemBinding : null;
    const evidenceRefs = [...new Set([
      targetBinding.targetId,
      ...(explicitBinding?.sourceRef ? [explicitBinding.sourceRef] : []),
      check.checkId
    ])];
    const fields = {
      attackerId,
      targetActorId: targetBinding.targetId,
      resourceId: health.id,
      amount: appliedAmount,
      checkId: check.checkId,
      outcome: check.outcome,
      ...(explicitBinding?.sourceRef ? { sourceRef: explicitBinding.sourceRef } : {})
    };
    return {
      ops: [envelope(`${transactionId}:damage`, 'combat.damage', fields, reason || `Apply deterministic combat damage for the resolved ${check.outcome} attack.`, evidenceRefs)],
      diagnostics: [
        ...diagnostics,
        ...(targetBinding.mechanics.isPlayer ? [{ policy: 'combat-damage', code: 'combat-armor-mitigation', targetActorId: targetBinding.targetId, baseDamage: mitigated.baseDamage, armor: mitigated.armor, armorMitigationRatio: mitigated.armorMitigationRatio, finalDamage: appliedAmount }] : [])
      ]
    };
  }

  function authorityIndex(session, intent, context = {}) {
    const entries = new Map();
    const add = (id, kind, value = {}) => {
      const normalized = String(id || '').trim();
      if (normalized) entries.set(normalized, { id: normalized, kind, value });
    };
    add('input:player-action', 'input', { rawText: intent.rawText });
    add(session.player.id || 'player', 'actor', session.player);
    for (const skill of session.player.skills || []) add(skill.id, 'skill', skill);
    for (const attribute of session.player.attributes || []) add(attribute.id, 'attribute', attribute);
    for (const ability of session.player.abilities || []) add(ability.id, 'ability', ability);
    add(session.locationState?.currentLocationId, 'location', { current: true });
    add(session.locationState?.currentAreaId, 'area', { current: true });
    for (const actor of session.actorInstances || []) {
      add(actor.instanceId, 'actor', actor);
      add(actor.templateId, 'actor-template', actor);
      for (const skill of actor.skills || []) add(skill.id, 'skill', skill);
      for (const attribute of actor.attributes || []) add(attribute.id, 'attribute', attribute);
      for (const ability of actor.abilities || []) add(ability.id, 'ability', ability);
      for (const resource of actor.resources || []) add(`${actor.instanceId}:resource:${resource.id}`, 'resource', resource);
      for (const status of (actor.statuses || []).filter(status => statusLifecycle.isStatusActive(status, session.turn))) add(`${actor.instanceId}:status:${status.id || status}`, 'status', status);
      const isPhysical = actor.presence === 'present'
        && actor.locationId === session.locationState?.currentLocationId
        && actor.areaId === session.locationState?.currentAreaId
        && session.scene?.actorInstanceIds?.includes(actor.instanceId)
        && session.scene?.actorInteractionModes?.[actor.instanceId] === 'present';
      if (isPhysical) Object.entries(actor.controlledItems || {}).forEach(([controlledItemId, item]) => {
        const id = sessionV2?.controlledItemAuthorityId?.(actor.instanceId, controlledItemId);
        if (!id) return;
        add(id, 'item', {
          ...clone(item),
          itemTemplateId: sessionV2.controlledItemTemplateId(actor.instanceId, controlledItemId, item),
          ownerActorId: actor.instanceId,
          controlledItemId,
          source: 'controlled-items',
          locationId: actor.locationId,
          areaId: actor.areaId
        });
      });
    }
    for (const stack of session.player.inventory || []) {
      add(stack.stackId, 'item', stack);
      add(stack.itemTemplateId, 'item-template', stack);
    }
    for (const resource of session.player.resources || []) {
      add(resource.id, 'resource', resource);
      add(`player:resource:${resource.id}`, 'resource', resource);
    }
    for (const status of (session.player.statuses || []).filter(status => statusLifecycle.isStatusActive(status, session.turn))) add(status.id || status, 'status', status);
    for (const fact of session.canon?.facts || []) add(fact.id, 'fact', fact);
    for (const location of context.locationCatalog || []) {
      add(location.id, 'location', location);
      for (const area of location.areas || []) add(area.id, 'area', area);
    }
    for (const [id, value] of Object.entries(context.authoritativeEntities || {})) add(id, value.kind || 'world-entity', value);
    for (const [id, value] of Object.entries(context.hazards || {})) add(id.startsWith('hazard:') ? id : `hazard:${id}`, 'hazard', value);
    for (const binding of Object.values(context.turnLocalBindings || {})) {
      if (binding && typeof binding === 'object' && binding.kind === 'mechanics-source') {
        add(binding.id, 'mechanics-source', binding);
      }
    }
    return entries;
  }

  const GENERIC_RISK_DC = Object.freeze({ low: 8, moderate: 12, high: 16, extreme: 20 });

  function localCheckStat(session, actorId, requestedId, action, policy = {}) {
    const mechanics = resolveActorMechanics(session, actorId);
    const stats = [...(mechanics?.skills || []), ...(mechanics?.attributes || [])];
    const byId = new Map(stats.map(entry => [String(entry.id || ''), entry]).filter(([id]) => id));
    const requested = String(requestedId || '').trim();
    if (requested && byId.has(requested)) return requested;
    const aliases = {
      attack: ['skill:attack'],
      'hazardous-movement': ['skill:athletics'],
      climb: ['skill:athletics'],
      jump: ['skill:athletics'],
      escape: ['skill:athletics'],
      sneak: ['skill:stealth'],
      observe: ['skill:notice'],
      inspect: ['skill:notice'],
      search: ['skill:notice'],
      track: ['skill:notice'],
      persuade: ['skill:persuasion'],
      convince: ['skill:persuasion'],
      deceive: ['skill:deception'],
      cheat: ['skill:deception'],
      intimidate: ['skill:intimidation'],
      throw: ['skill:attack'],
      'force-item-use': ['skill:athletics']
    };
    const mapped = (aliases[action] || []).find(id => byId.has(id));
    if (mapped) return mapped;
    const localDefault = String(policy.defaultSkillId || '').trim();
    if (policy.allowUntrained && localDefault) return localDefault;
    return '';
  }

  function genericCheckAuthority(session, actorId, assessment, authority, context, action) {
    const candidate = assessment.checkSpec || {};
    const policy = context.genericCheckPolicy || {};
    const targetId = String(
      candidate.targetId
      || assessment.normalizedIntent?.targetId
      || assessment.targetRefs[0]?.id
      || session.locationState?.currentAreaId
      || ''
    ).trim();
    const target = authority.get(targetId);
    if (!target) return { targetId, targetState: 'unsupported', rule: null };
    const currentLocationId = session.locationState?.currentLocationId;
    const currentAreaId = session.locationState?.currentAreaId;
    const actorPresent = target.kind !== 'actor' || target.id === String(session.player?.id || '') || (
      target.value.presence === 'present'
      && (!target.value.locationId || target.value.locationId === currentLocationId)
      && (!target.value.areaId || target.value.areaId === currentAreaId)
    );
    const locallyReachable = target.kind === 'actor'
      || (target.kind === 'location' && targetId === currentLocationId)
      || (target.kind === 'area' && targetId === currentAreaId)
      || (target.kind === 'hazard' && target.value?.reachable !== false)
      || new Set([...(context.interactableIds || []), ...(policy.interactableIds || [])].map(String)).has(targetId);
    if (!actorPresent) return { targetId, targetState: 'absent', rule: null };
    if (!locallyReachable) return { targetId, targetState: 'unsupported', rule: null };
    const skillId = localCheckStat(session, actorId, candidate.skillId, action, policy);
    if (!skillId) return { targetId, targetState: 'unsupported', rule: null };
    const localRisk = String(policy.riskByAction?.[action] || policy.defaultRisk || (['attack', 'hazardous-movement'].includes(action) ? 'high' : 'moderate'));
    const baseDc = GENERIC_RISK_DC[localRisk] || GENERIC_RISK_DC.moderate;
    const environmentModifier = Number(policy.environmentModifier ?? context.environmentDifficultyModifier) || 0;
    const difficulty = Math.max(5, Math.min(25, baseDc + environmentModifier));
    return {
      targetId,
      targetState: 'present',
      rule: { id: `generic:${action || 'action'}`, kind: action || candidate.kind || 'simple-check', skillId, difficulty, generic: true }
    };
  }

  function buildActionScope(intent, assessment = null) {
    const boundRefs = [
      ...(assessment?.targetRefs || []),
      ...(assessment?.itemRefs || []),
      ...(assessment?.abilityRefs || [])
    ].map(ref => String(ref?.id || ref?.sourceRef || ref?.ref || '').trim()).filter(Boolean);
    const checked = assessment?.status === 'check-required' || Boolean(assessment?.checkSpec);
    return {
      originalAction: String(intent?.rawText || ''),
      normalizedIntent: clone(assessment?.normalizedIntent || {
        action: String(intent?.kind || 'free-action'),
        execution: 'execute',
        targetIds: clone(intent?.targetIds || [])
      }),
      confirmedFacts: [...new Set(boundRefs.map(ref => `authoritative-ref:${ref}`))],
      unsupportedClaims: [...new Set((assessment?.missingFacts || []).map(String).filter(Boolean))],
      allowedNarrativeScope: [checked
        ? 'describe only the Runtime-resolved check outcome and approved consequences'
        : 'describe the attempted action within confirmed scene facts'],
      forbiddenAuthoritativeOutcomes: normalizeForbiddenOutcomeClaims([
        checked ? 'outcome beyond the resolved check' : 'invented state change',
        ...(assessment?.missingFacts?.length ? unresolvedActionForbiddenOutcomes : [])
      ])
    };
  }

  function assessmentEvidenceRefs(assessment = null) {
    return [...new Set([
      ...(assessment?.targetRefs || []),
      ...(assessment?.itemRefs || []),
      ...(assessment?.abilityRefs || [])
    ].map(ref => String(ref?.id || ref?.sourceRef || ref?.ref || '').trim()).filter(Boolean))];
  }

  function resolveTurnLocalAssessmentRefs(value, bindings = {}) {
    const assessment = clone(value);
    const resolveId = raw => {
      const id = String(raw || '').trim();
      const binding = bindings?.[id];
      return String(binding?.id || binding || id).trim();
    };
    const resolveRef = ref => {
      const next = clone(ref || {});
      for (const key of ['id', 'sourceRef', 'ref']) {
        if (next[key]) next[key] = resolveId(next[key]);
      }
      return next;
    };
    assessment.targetRefs = (assessment.targetRefs || []).map(resolveRef);
    assessment.itemRefs = (assessment.itemRefs || []).map(resolveRef);
    if (Array.isArray(assessment.abilityRefs)) assessment.abilityRefs = assessment.abilityRefs.map(resolveRef);
    if (assessment.checkSpec) {
      assessment.checkSpec = { ...assessment.checkSpec };
      for (const key of ['skillId', 'targetId']) {
        if (assessment.checkSpec[key]) assessment.checkSpec[key] = resolveId(assessment.checkSpec[key]);
      }
    }
    if (assessment.normalizedIntent && typeof assessment.normalizedIntent === 'object') {
      assessment.normalizedIntent = { ...assessment.normalizedIntent };
      if (assessment.normalizedIntent.targetId) assessment.normalizedIntent.targetId = resolveId(assessment.normalizedIntent.targetId);
      for (const key of ['targetIds', 'targetPriorityIds', 'itemIds', 'abilityIds']) {
        if (Array.isArray(assessment.normalizedIntent[key])) assessment.normalizedIntent[key] = assessment.normalizedIntent[key].map(resolveId);
      }
    }
    if (assessment.mechanicalProposal && typeof assessment.mechanicalProposal === 'object') {
      const proposal = clone(assessment.mechanicalProposal);
      const resolveSourceRefs = entry => {
        if (!entry || typeof entry !== 'object') return entry;
        return {
          ...entry,
          ...(Array.isArray(entry.sourceRefs) ? { sourceRefs: entry.sourceRefs.map(resolveId) } : {})
        };
      };
      if (proposal.difficultyAdjustment) proposal.difficultyAdjustment = resolveSourceRefs(proposal.difficultyAdjustment);
      if (Array.isArray(proposal.resourceCosts)) proposal.resourceCosts = proposal.resourceCosts.map(cost => ({
        ...resolveSourceRefs(cost),
        ...(cost?.actorId ? { actorId: resolveId(cost.actorId) } : {}),
        ...(cost?.resourceId ? {
          resourceId: String(bindings?.[cost.resourceId]?.resourceId || resolveId(cost.resourceId)).trim()
        } : {})
      }));
      if (Array.isArray(proposal.statusApplications)) proposal.statusApplications = proposal.statusApplications.map(application => ({
        ...resolveSourceRefs(application),
        ...(application?.targetActorId ? { targetActorId: resolveId(application.targetActorId) } : {}),
        periodicResourceEffects: (application?.periodicResourceEffects || []).map(effect => ({
          ...effect,
          resourceId: String(bindings?.[effect?.resourceId]?.resourceId || resolveId(effect?.resourceId)).trim()
        }))
      }));
      if (Array.isArray(proposal.abilityCosts)) proposal.abilityCosts = proposal.abilityCosts.map(binding => {
        if (!binding || typeof binding !== 'object' || Array.isArray(binding)) return binding;
        return {
          ...binding,
          abilityId: resolveId(binding.abilityId),
          resourceCosts: Array.isArray(binding.resourceCosts) ? binding.resourceCosts.map(cost => {
            if (!cost || typeof cost !== 'object' || Array.isArray(cost)) return cost;
            return {
              ...resolveSourceRefs(cost),
              actorId: resolveId(cost.actorId),
              resourceId: String(bindings?.[cost.resourceId]?.resourceId || resolveId(cost.resourceId)).trim()
            };
          }) : binding.resourceCosts
        };
      });
      if (Array.isArray(proposal.reviewedTags)) proposal.reviewedTags = proposal.reviewedTags.map(resolveSourceRefs);
      assessment.mechanicalProposal = proposal;
    }
    return assessment;
  }

  const mechanicalDiagnostic = (code, details = {}) => ({ policy: 'mechanical-proposal', code, ...details });

  function normalizeMechanicalProposal(value) {
    const diagnostics = [];
    if (value === undefined) return { proposal: null, diagnostics };
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { proposal: null, diagnostics: [mechanicalDiagnostic('mechanical-proposal-invalid')] };
    }
    const sourceRefs = refs => Array.isArray(refs)
      && refs.length > 0
      && refs.length <= 8
      && refs.every(ref => typeof ref === 'string' && ref.trim())
      && new Set(refs.map(ref => ref.trim())).size === refs.length;
    const hasExactKeys = (entry, keys) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
      const actual = Object.keys(entry).sort();
      const expected = [...keys].sort();
      return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
    };
    const proposal = {};
    for (const key of Object.keys(value)) {
      if (!['difficultyAdjustment', 'resourceCosts', 'abilityCosts', 'statusApplications', 'reviewedTags'].includes(key)) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: key }));
      }
    }
    if (value.abilityCosts !== undefined) {
      if (!Array.isArray(value.abilityCosts) || value.abilityCosts.length > 8) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: 'abilityCosts' }));
      } else {
        proposal.abilityCosts = [];
        for (const [index, binding] of value.abilityCosts.entries()) {
          if (!hasExactKeys(binding, ['abilityId', 'mode', 'resourceCosts'])
            || !String(binding.abilityId || '').trim() || !['fixed', 'contextual'].includes(binding.mode)
            || !Array.isArray(binding.resourceCosts)) {
            diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: 'abilityCosts', bindingIndex: index }));
            continue;
          }
          const normalized = normalizeMechanicalProposal({ resourceCosts: binding.resourceCosts });
          if (normalized.diagnostics.length) {
            diagnostics.push(...normalized.diagnostics.map(entry => ({ ...entry, field: 'abilityCosts', bindingIndex: index })));
            continue;
          }
          proposal.abilityCosts.push({
            abilityId: String(binding.abilityId).trim(), mode: binding.mode,
            resourceCosts: normalized.proposal?.resourceCosts || []
          });
        }
      }
    }
    if (value.statusApplications !== undefined) {
      if (!Array.isArray(value.statusApplications)) diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: 'statusApplications' }));
      else {
        proposal.statusApplications = [];
        for (const [index, application] of value.statusApplications.slice(0, 8).entries()) {
          const effects = application?.periodicResourceEffects;
          const validEffects = Array.isArray(effects) && effects.length > 0 && effects.length <= 8 && effects.every(effect => (
            hasExactKeys(effect, ['resourceId', 'mode', 'amount', 'rounding'])
            && String(effect.resourceId || '').trim()
            && ['flat', 'fractionOfMax'].includes(effect.mode)
            && typeof effect.amount === 'number' && Number.isFinite(effect.amount) && effect.amount !== 0
            && (effect.mode === 'flat' || Math.abs(effect.amount) <= 1)
            && ['nearest', 'floor', 'ceil'].includes(effect.rounding)
          ));
          if (!hasExactKeys(application, ['targetActorId', 'statusName', 'timing', 'durationTurns', 'periodicResourceEffects', 'sourceRefs'])
            || !String(application.targetActorId || '').trim() || !String(application.statusName || '').trim()
            || String(application.statusName).length > 120 || application.timing !== 'success'
            || !Number.isInteger(application.durationTurns) || application.durationTurns < 1 || application.durationTurns > 1000
            || !validEffects || !sourceRefs(application.sourceRefs)) {
            diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: `statusApplications[${index}]` }));
            continue;
          }
          proposal.statusApplications.push(clone(application));
        }
        if (value.statusApplications.length > 8) diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: 'statusApplications', reason: 'too-many-applications' }));
        if (!proposal.statusApplications.length) delete proposal.statusApplications;
      }
    }
    if (value.difficultyAdjustment !== undefined) {
      const entry = value.difficultyAdjustment;
      if (
        hasExactKeys(entry, ['value', 'sourceRefs'])
        && Number.isInteger(entry.value) && entry.value >= -4 && entry.value <= 4
        && sourceRefs(entry.sourceRefs)
      ) {
        proposal.difficultyAdjustment = { value: entry.value, sourceRefs: entry.sourceRefs.map(ref => ref.trim()) };
      } else diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: 'difficultyAdjustment' }));
    }
    if (value.resourceCosts !== undefined) {
      if (!Array.isArray(value.resourceCosts)) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: 'resourceCosts' }));
      } else {
        proposal.resourceCosts = [];
        for (const [index, cost] of value.resourceCosts.slice(0, 8).entries()) {
          const amount = cost?.amount;
          if (!hasExactKeys(cost, ['actorId', 'resourceId', 'amount', 'timing', 'sourceRefs'])) {
            diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: `resourceCosts[${index}]` }));
          } else if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
            diagnostics.push(mechanicalDiagnostic('mechanical-proposal-amount-invalid', { costIndex: index }));
          } else if (!['attempt', 'success'].includes(cost.timing)) {
            diagnostics.push(mechanicalDiagnostic('mechanical-proposal-timing-unsupported', { costIndex: index }));
          } else if (!String(cost.actorId || '').trim() || !String(cost.resourceId || '').trim() || !sourceRefs(cost.sourceRefs)) {
            diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: `resourceCosts[${index}]` }));
          } else {
            proposal.resourceCosts.push({
              actorId: String(cost.actorId).trim(),
              resourceId: String(cost.resourceId).trim(),
              amount,
              timing: cost.timing,
              sourceRefs: cost.sourceRefs.map(ref => ref.trim())
            });
          }
        }
        if (value.resourceCosts.length > 8) diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: 'resourceCosts', reason: 'too-many-costs' }));
        if (!proposal.resourceCosts.length) delete proposal.resourceCosts;
      }
    }
    if (value.reviewedTags !== undefined) {
      if (!Array.isArray(value.reviewedTags)) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: 'reviewedTags' }));
      } else {
        proposal.reviewedTags = value.reviewedTags.slice(0, 8).flatMap((tag, index) => {
          const normalizedTag = String(tag?.tag || '').trim();
          if (!hasExactKeys(tag, ['tag', 'sourceRefs']) || !normalizedTag || normalizedTag.length > 80 || !sourceRefs(tag?.sourceRefs)) {
            diagnostics.push(mechanicalDiagnostic('mechanical-proposal-invalid', { field: `reviewedTags[${index}]` }));
            return [];
          }
          return [{ tag: normalizedTag, sourceRefs: tag.sourceRefs.map(ref => ref.trim()) }];
        });
        if (!proposal.reviewedTags.length) delete proposal.reviewedTags;
      }
    }
    return { proposal: Object.keys(proposal).length ? proposal : null, diagnostics };
  }

  function normalizeActionAssessment(value) {
    const assessment = clone(value || {});
    const mechanical = normalizeMechanicalProposal(assessment.mechanicalProposal);
    if (mechanical.proposal) assessment.mechanicalProposal = mechanical.proposal;
    else delete assessment.mechanicalProposal;
    return { assessment, diagnostics: mechanical.diagnostics };
  }


  function validAbilityCostBinding(ability, actorId = 'player') {
    const cached = ability?.costBinding;
    if (cached?.sourceText !== JSON.stringify({ description: ability?.description || '', cost: ability?.cost ?? null })
      || !Array.isArray(cached.resourceCosts)) return null;
    const normalized = normalizeMechanicalProposal({
      resourceCosts: cached.resourceCosts.map(cost => ({ ...cost, actorId }))
    });
    return normalized.diagnostics.length ? null : clone(cached);
  }

  function resolveAbilityCosts(session, intent, assessment) {
    const proposal = clone(assessment.mechanicalProposal || {});
    const bindings = {};
    const diagnostics = [];
    if (assessment.normalizedIntent?.execution !== 'execute'
      || !['automatic', 'allowed', 'check-required'].includes(assessment.status)) return { proposal, bindings, diagnostics };
    const mechanics = resolveActorMechanics(session, intent.actorId);
    const selected = [...new Set((assessment.abilityRefs || []).map(assessmentRefId))];
    const offered = proposal.abilityCosts || [];
    let costs = clone(proposal.resourceCosts || []);
    const signature = cost => JSON.stringify([cost.resourceId, cost.amount, cost.timing,
      [...new Set(cost.sourceRefs || [])].sort()]);
    const problem = (code, abilityId) => diagnostics.push(mechanicalDiagnostic(code, { field: 'abilityCosts', abilityId }));
    for (const entry of offered) {
      if (!selected.includes(entry.abilityId)) problem('ability-cost-unselected', entry.abilityId);
    }
    for (const abilityId of selected) {
      const owned = (mechanics?.abilities || []).filter(ability => ability.id === abilityId);
      if (owned.length !== 1) continue;
      const ability = owned[0];
      const sourceText = JSON.stringify({ description: ability.description || '', cost: ability.cost ?? null });
      const hasSource = Boolean(String(ability.description || '').trim() || ability.cost != null);
      const matches = offered.filter(entry => entry.abilityId === abilityId);
      const cached = validAbilityCostBinding(ability, mechanics.actorId);
      const cachedCosts = cached?.resourceCosts.map(cost => ({ ...cost, actorId: mechanics.actorId }));
      const validCached = Boolean(cached);
      if (matches.length > 1) { problem('ability-cost-ambiguous', abilityId); continue; }
      let declared = matches[0];
      if (validCached) {
        const stored = cachedCosts;
        if (declared && (declared.mode !== 'fixed'
          || JSON.stringify(declared.resourceCosts.map(signature).sort())
            !== JSON.stringify(stored.map(signature).sort()))) {
          problem('ability-cost-binding-conflict', abilityId);
          continue;
        }
        declared = { mode: 'fixed', resourceCosts: stored };
      } else if (!declared) {
        if (hasSource) problem('ability-cost-unresolved', abilityId);
        continue;
      }
      const boundCosts = declared.resourceCosts.map(cost => ({
        ...clone(cost), actorId: mechanics.actorId
      }));
      if (declared.resourceCosts.some(cost => resolveActorMechanics(session, cost.actorId)?.actorId !== mechanics.actorId)) {
        problem('ability-cost-actor-invalid', abilityId);
        continue;
      }
      const reconciled = [];
      for (const cost of costs) {
        const attributed = cost.sourceRefs?.includes(abilityId);
        const same = boundCosts.some(bound => cost.actorId === bound.actorId && signature(cost) === signature(bound));
        if (attributed && !same) problem('ability-cost-binding-conflict', abilityId);
        if (!same) reconciled.push(cost);
      }
      costs = [...reconciled, ...boundCosts];
      if (!validCached && declared.mode === 'fixed') {
        bindings[abilityId] = {
          sourceText,
          resourceCosts: boundCosts.map(({ actorId, ...cost }) => cost)
        };
      }
    }
    delete proposal.abilityCosts;
    if (costs.length) proposal.resourceCosts = costs;
    else delete proposal.resourceCosts;
    return { proposal, bindings, diagnostics };
  }

  function compileMechanicalProposal(session, intent, proposal, attemptId, context = {}, authoritativeTargetActorIds = new Set()) {
    const diagnostics = [];
    if (!proposal) return { proposal: null, difficultyAdjustment: 0, costs: [], statuses: [], diagnostics };
    const authority = authorityIndex(session, intent, context);
    const validateSources = refs => {
      const entries = (refs || []).map(ref => authority.get(String(ref || '')));
      return entries.length > 0
        && entries.every(entry => entry && ['mechanics-source', 'ability', 'item', 'resource', 'status'].includes(entry.kind))
        && entries.some(entry => entry.kind === 'mechanics-source');
    };
    const accepted = {};
    let difficultyAdjustment = 0;
    if (proposal.difficultyAdjustment) {
      if (validateSources(proposal.difficultyAdjustment.sourceRefs)) {
        accepted.difficultyAdjustment = clone(proposal.difficultyAdjustment);
        difficultyAdjustment = proposal.difficultyAdjustment.value;
      } else diagnostics.push(mechanicalDiagnostic('mechanical-proposal-source-invalid', { field: 'difficultyAdjustment' }));
    }
    const costs = [];
    const seen = new Set();
    const reserved = new Map();
    for (const [index, cost] of (proposal.resourceCosts || []).entries()) {
      const mechanics = resolveActorMechanics(session, cost.actorId);
      const canonicalAttemptActor = resolveActorMechanics(session, intent.actorId)?.actorId;
      if (!mechanics || mechanics.actorId !== canonicalAttemptActor) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-actor-invalid', { costIndex: index }));
        continue;
      }
      const resource = mechanics.resources.find(entry => String(entry?.id || '') === String(cost.resourceId || ''));
      if (!resource) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-resource-invalid', { costIndex: index }));
        continue;
      }
      if (!Number.isFinite(resource.current)) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-resource-nonnumeric', { costIndex: index }));
        continue;
      }
      if (!validateSources(cost.sourceRefs)) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-source-invalid', { costIndex: index }));
        continue;
      }
      const sourceKey = [...new Set(cost.sourceRefs)].sort().join('\u0000');
      const key = `${mechanics.actorId}\u0000${resource.id}\u0000${cost.timing}\u0000${cost.amount}\u0000${sourceKey}`;
      if (seen.has(key)) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-cost-duplicate', { costIndex: index }));
        continue;
      }
      const resourceKey = `${mechanics.actorId}\u0000${resource.id}`;
      const nextReserved = (reserved.get(resourceKey) || 0) + cost.amount;
      if (nextReserved > resource.current) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-cost-unaffordable', { costIndex: index }));
        continue;
      }
      seen.add(key);
      reserved.set(resourceKey, nextReserved);
      costs.push({ ...clone(cost), actorId: mechanics.actorId, resourceId: resource.id, costIndex: index });
    }
    if (costs.length) accepted.resourceCosts = costs.map(({ costIndex, ...cost }) => cost);
    const statuses = [];
    const seenStatusApplications = new Set();
    const reservedStatusNames = new Set(['dying', 'dead']);
    for (const [index, application] of (proposal.statusApplications || []).entries()) {
      const target = resolveActorMechanics(session, application.targetActorId);
      const targetName = String(application.statusName).trim().toLocaleLowerCase('en');
      if (!target || !target.available) diagnostics.push(mechanicalDiagnostic('mechanical-proposal-status-actor-invalid', { statusIndex: index }));
      else if (!authoritativeTargetActorIds.has(target.actorId)) diagnostics.push(mechanicalDiagnostic('mechanical-proposal-status-target-mismatch', { statusIndex: index }));
      else if (reservedStatusNames.has(targetName)) diagnostics.push(mechanicalDiagnostic('mechanical-proposal-status-reserved', { statusIndex: index }));
      else if (!validateSources(application.sourceRefs)) diagnostics.push(mechanicalDiagnostic('mechanical-proposal-source-invalid', { statusIndex: index }));
      else if (application.periodicResourceEffects.some(effect => !target.resources.some(resource => resource.id === effect.resourceId && Number.isFinite(resource.current)))) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-status-resource-invalid', { statusIndex: index }));
      } else if (target.statuses.some(status => statusLifecycle.isStatusActive(status, session.turn)
        && String(status?.name || status?.id || '').trim().toLocaleLowerCase('en') === targetName)) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-status-reapplication-unsupported', { statusIndex: index }));
      } else if (seenStatusApplications.has(`${target.actorId}\u0000${targetName}`)) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-status-reapplication-unsupported', { statusIndex: index }));
      } else {
        seenStatusApplications.add(`${target.actorId}\u0000${targetName}`);
        statuses.push({ ...clone(application), targetActorId: target.actorId, actorId: target.actorId, statusIndex: index });
      }
    }
    if (statuses.length) accepted.statusApplications = statuses.map(({ statusIndex, actorId, ...application }) => application);
    for (const [index, tag] of (proposal.reviewedTags || []).entries()) {
      if (!validateSources(tag.sourceRefs)) {
        diagnostics.push(mechanicalDiagnostic('mechanical-proposal-source-invalid', { tagIndex: index }));
        continue;
      }
      if (!accepted.reviewedTags) accepted.reviewedTags = [];
      accepted.reviewedTags.push(clone(tag));
      diagnostics.push(mechanicalDiagnostic('mechanical-proposal-tag-unsupported', { tagIndex: index, tag: tag.tag }));
    }
    return {
      proposal: Object.keys(accepted).length ? accepted : null,
      difficultyAdjustment,
      costs,
      statuses,
      diagnostics,
      attemptId
    };
  }

function validateAuthoritativeActionAssessment(session, intent, value, context = {}) {
    const assessmentInput = clone(value || {});
    [
      'requiredFacts', 'satisfiedFacts', 'authoritativeEvidence',
      'allowedOutcomeScope', 'forbiddenOutcomeClaims', 'riskCategory', 'stakesDescription'
    ].forEach(field => delete assessmentInput[field]);
    const schemaValidation = contracts.validateSchema(actionAssessmentSchema, assessmentInput);
    if (!schemaValidation.ok) return { ok: false, recoverable: true, code: 'action-assessment-schema-invalid', errors: schemaValidation.errors };
    const forbiddenResultFields = ['stateOps', 'approvedOps', 'roll', 'total', 'outcome', 'damage', 'death', 'itemChange', 'resourceChange', 'locationChange'];
    const forbiddenField = [assessmentInput.normalizedIntent, assessmentInput.checkSpec]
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

    const assessment = resolveTurnLocalAssessmentRefs(assessmentInput, context.turnLocalBindings);
    const authority = authorityIndex(session, intent, context);
    const actorMechanics = resolveActorMechanics(session, intent.actorId);
    const refId = ref => String(ref?.id || ref?.sourceRef || ref?.ref || ref || '').trim();
    const uniqueIds = values => [...new Set(values.map(refId).filter(Boolean))];
    const sameIdSet = (left, right) => (
      left.length === right.length
      && left.every(id => right.includes(id))
    );
    const bindingConflict = (role, representations) => {
      const populated = representations.filter(ids => ids.length);
      const formal = populated[0] || [];
      const narrowedTargetSets = populated.slice(1).filter(ids => !sameIdSet(formal, ids));
      const compatibleTargetSubset = role === 'target'
        && formal.length > 1
        && narrowedTargetSets.every(ids => ids.length === 1 && formal.includes(ids[0]))
        && narrowedTargetSets.slice(1).every(ids => sameIdSet(ids, narrowedTargetSets[0]));
      if (populated.length > 1 && !compatibleTargetSubset && populated.slice(1).some(ids => !sameIdSet(formal, ids))) {
        return {
          ok: false,
          recoverable: true,
          code: `action-assessment-${role}-binding-conflict`,
          errors: [{
            path: `ActionAssessment.${role}`,
            message: `Explicit ${role} fields contain contradictory authoritative bindings.`
          }]
        };
      }
      return null;
    };
    const convergeBindingRole = (role, formalField, explicitRepresentations, allowedKinds) => {
      const formalIds = uniqueIds(assessment[formalField] || []);
      const explicitSets = explicitRepresentations.map(uniqueIds).filter(ids => ids.length);
      const conflict = bindingConflict(role, [formalIds, ...explicitSets]);
      if (conflict) return conflict;
      if (!formalIds.length && explicitSets.length) {
        const entries = explicitSets[0].map(id => authority.get(id));
        if (entries.every(entry => entry && allowedKinds.includes(entry.kind))) {
          assessment[formalField] = entries.map(entry => ({ id: entry.id, kind: entry.kind }));
        }
      }
      return null;
    };
    const convergenceError = convergeBindingRole('target', 'targetRefs', [
      [assessment.normalizedIntent?.targetId],
      Array.isArray(assessment.normalizedIntent?.targetIds) ? assessment.normalizedIntent.targetIds : [],
      [assessment.checkSpec?.targetId]
    ], ['actor', 'hazard', 'location', 'area'])
      || convergeBindingRole('item', 'itemRefs', [
        Array.isArray(assessment.normalizedIntent?.itemIds) ? assessment.normalizedIntent.itemIds : []
      ], ['item'])
      || convergeBindingRole('ability', 'abilityRefs', [
        Array.isArray(assessment.normalizedIntent?.abilityIds) ? assessment.normalizedIntent.abilityIds : []
      ], ['ability']);
    if (convergenceError) return convergenceError;
    const requestedTargetRefs = clone(assessment.targetRefs);
    const requestedItemRefs = clone(assessment.itemRefs || []);
    const hasRequestedAbilityRefs = Object.prototype.hasOwnProperty.call(assessment, 'abilityRefs');
    const requestedAbilityRefs = clone(assessment.abilityRefs || []);
    const requestedSkillId = String(assessment.checkSpec?.skillId || '').trim();
    const requestedRuleId = String(assessment.checkSpec?.ruleId || '').trim();
    const requestedCheckKind = String(assessment.checkSpec?.kind || '').trim();
    const requestedCheckTargetId = String(assessment.checkSpec?.targetId || '').trim();
    const unknownRefs = [];
    if (Object.prototype.hasOwnProperty.call(assessment.checkSpec || {}, 'skillId')
      && (typeof assessment.checkSpec.skillId !== 'string' || !requestedSkillId)) {
      unknownRefs.push('invalid-check-skill');
    }
    assessment.targetRefs = assessment.targetRefs.filter(ref => {
      const id = String(ref?.id || ref?.sourceRef || '').trim();
      if (id && authority.has(id)) return true;
      if (id) unknownRefs.push(id);
      return false;
    });
    assessment.itemRefs = requestedItemRefs.filter(ref => {
      const id = String(ref?.id || ref?.sourceRef || '').trim();
      const entry = authority.get(id);
      if (id && entry?.kind === 'item') return true;
      if (id) unknownRefs.push(id);
      return false;
    });
    assessment.abilityRefs = requestedAbilityRefs.filter(ref => {
      const id = String(ref?.id || ref?.sourceRef || '').trim();
      const entry = authority.get(id);
      if (id && entry?.kind === 'ability' && actorMechanics?.abilities.filter(ability => ability.id === id).length === 1) return true;
      if (id) unknownRefs.push(id);
      return false;
    });
    if (!hasRequestedAbilityRefs) delete assessment.abilityRefs;
    const actorOwnsRequestedStat = actorMechanics && [
      ...actorMechanics.skills,
      ...actorMechanics.attributes
    ].some(stat => String(stat?.id || '') === requestedSkillId);
    const ownedStatCandidate = requestedSkillId && actorOwnsRequestedStat
      ? requestedSkillId
      : '';
    const genericSkillFallback = Boolean(context.genericCheckPolicy?.allowUntrained)
      && requestedSkillId === String(context.genericCheckPolicy?.defaultSkillId || '').trim();
    if (requestedSkillId && !ownedStatCandidate && !genericSkillFallback) unknownRefs.push(requestedSkillId);
    const authoritativeCheckTargetId = requestedCheckTargetId && authority.has(requestedCheckTargetId)
      ? requestedCheckTargetId
      : '';
    if (requestedCheckTargetId && !authoritativeCheckTargetId) unknownRefs.push(requestedCheckTargetId);
    assessment.method = String(assessment.method || assessment.normalizedIntent?.method || intent?.rawText || '').trim();
    assessment.normalizedIntent = {
      ...assessment.normalizedIntent,
      ...(assessment.itemRefs.length ? { itemIds: assessment.itemRefs.map(ref => String(ref.id || ref.sourceRef)) } : {}),
      ...(assessment.abilityRefs?.length ? { abilityIds: assessment.abilityRefs.map(ref => String(ref.id || ref.sourceRef)) } : {})
    };
    const candidateStatus = assessment.status;
    const missing = [...new Set([
      ...assessment.missingFacts.map(String),
      ...unknownRefs.map(ref => `unresolved-authority:${ref}`)
    ].filter(Boolean))];
    assessment.missingFacts = missing;

    const execution = String(assessment.normalizedIntent?.execution || assessment.normalizedIntent?.mode || '').trim();
    if (execution === 'consideration' || execution === 'hypothetical') {
      assessment.status = 'allowed';
      assessment.missingFacts = [];
      delete assessment.checkSpec;
      assessment.reason = 'The interpreted intent is non-executing; no authoritative consequence is permitted.';
      return { ok: true, assessment, checkRule: null };
    }
    const normalizedAction = String(assessment.normalizedIntent?.action || assessment.checkSpec?.kind || intent?.kind || '').trim();
    const consequenceFamily = String(assessment.consequenceFamily || '').trim();
    const formalActionKind = consequenceFamily === 'attack' ? 'attack' : normalizedAction;
    // Only an omitted stat receives the shared attack default. Explicit refs
    // retain the authority checks above; callers may override the local policy.
    if (formalActionKind === 'attack' && !Object.prototype.hasOwnProperty.call(assessment.checkSpec || {}, 'skillId')) {
      context = {
        ...context,
        genericCheckPolicy: {
          allowUntrained: true,
          defaultSkillId: 'skill:attack',
          defaultRisk: 'high',
          ...(context.genericCheckPolicy || {})
        }
      };
    }
    const mutatingActionKinds = new Set([
      'attack', 'hazardous-movement', 'climb', 'jump', 'sneak', 'escape',
      'deceive', 'cheat', 'intimidate', 'persuade', 'throw', 'force-item-use',
      'acquire-item', 'take-item', 'steal-item', 'loot-item',
      ...(context.mutatingActionKinds || []).map(String)
    ]);
    if (candidateStatus === 'check-required') mutatingActionKinds.add(formalActionKind);
    const requiredTargetKinds = consequenceFamily === 'attack' ? ['actor'] : [];
    const knownRequestedTargets = assessment.targetRefs
      .map(ref => authority.get(refId(ref)))
      .filter(Boolean);
    if (
      requiredTargetKinds.length
      && (
        !requestedTargetRefs.length
        || (knownRequestedTargets.length && !knownRequestedTargets.some(entry => requiredTargetKinds.includes(entry.kind)))
      )
    ) {
      return {
        ok: false,
        recoverable: true,
        code: 'action-assessment-target-binding-unresolved',
        errors: [{
          path: 'ActionAssessment.targetRefs',
          message: `${formalActionKind} requires an explicit authoritative target binding.`
        }]
      };
    }
    const requestedActorTargetIds = uniqueIds(assessment.targetRefs)
      .filter(id => authority.get(id)?.kind === 'actor');
    const targetDiagnostics = [];
    if (consequenceFamily === 'attack' && requestedActorTargetIds.length > 1) {
      const authoritativeOrder = [
        ...(session.scene?.actorInstanceIds || []).map(String),
        ...(session.actorInstances || []).map(actor => String(actor.instanceId || ''))
      ];
      const orderedCandidates = [...new Set(authoritativeOrder)]
        .filter(id => requestedActorTargetIds.includes(id));
      const preferredTargetId = String(assessment.normalizedIntent?.targetPriorityIds?.[0] || '').trim();
      const materiallyConsequential = new Set((context.materiallyConsequentialTargetIds || []).map(String));
      const requiresClarification = context.targetSelectionRequiresClarification === true
        || (requestedActorTargetIds.some(id => materiallyConsequential.has(id))
          && requestedActorTargetIds.some(id => !materiallyConsequential.has(id)));
      if (requiresClarification && !requestedActorTargetIds.includes(preferredTargetId)) {
        assessment.status = 'clarification-required';
        delete assessment.checkSpec;
        assessment.reason = 'Choosing among these targets would make a materially different player decision.';
        targetDiagnostics.push({ policy: 'action-target-selection', code: 'action-target-clarification-required', requestedTargetIds: requestedActorTargetIds });
        return { ok: true, assessment, checkRule: null, diagnostics: targetDiagnostics };
      }
      const effectiveTargetId = requestedActorTargetIds.includes(preferredTargetId)
        ? preferredTargetId
        : orderedCandidates[0];
      if (!effectiveTargetId) {
        return {
          ok: false,
          recoverable: true,
          code: 'action-assessment-target-binding-unresolved',
          errors: [{ path: 'ActionAssessment.targetRefs', message: 'No authoritative target ordering can safely constrain this action.' }]
        };
      }
      assessment.normalizedIntent = {
        ...assessment.normalizedIntent,
        targetIds: requestedActorTargetIds,
        targetId: effectiveTargetId
      };
      assessment.targetRefs = [{ id: effectiveTargetId, kind: 'actor' }];
      assessment.status = 'check-required';
      if (assessment.checkSpec) assessment.checkSpec.targetId = effectiveTargetId;
      targetDiagnostics.push({
        policy: 'action-target-selection',
        code: 'action-targets-constrained',
        requestedTargetIds: requestedActorTargetIds,
        effectiveTargetIds: [effectiveTargetId],
        authority: requestedActorTargetIds.includes(preferredTargetId) ? 'player-interpreted-priority' : 'scene-actor-authoritative-order'
      });
    }
    const candidateTargetId = String(
      assessment.checkSpec?.targetId
      || assessment.normalizedIntent?.targetId
      || requestedTargetRefs[0]?.id
      || requestedTargetRefs[0]?.sourceRef
      || intent?.targetIds?.[0]
      || ''
    ).trim();
    const candidateTarget = authority.get(candidateTargetId);
    const currentLocationId = session.locationState?.currentLocationId;
    const currentAreaId = session.locationState?.currentAreaId;
    const inventoryActions = new Set(['use-item', 'equip', 'unequip']);
    const itemRefId = String(requestedItemRefs[0]?.id || requestedItemRefs[0]?.sourceRef || '').trim();
    const itemEntry = authority.get(itemRefId);
    const controlledItemActions = new Set(['acquire-item', 'take-item', 'steal-item', 'loot-item']);
    const controlledItemAuthority = itemEntry?.kind === 'item' && itemEntry.value?.source === 'controlled-items'
      ? itemEntry.value
      : null;
    let controlledItemTransfer = null;
    const consequentialTarget = assessment.targetRefs
      .map(ref => authority.get(String(ref?.id || ref?.sourceRef || '').trim()))
      .find(entry => entry?.kind === 'actor' && entry.id !== session.player.id);
    let worldObstacle = null;
    const softProp = context.softPropAcquisition;
    if (softProp && !softPropAvailable(session, intent, assessment, softProp)) {
      worldObstacle = 'This soft prop cannot be acquired from its committed source here, or is already formal Inventory.';
    }

    if (controlledItemActions.has(formalActionKind) && requestedItemRefs.length > 1) {
      worldObstacle = 'The acquisition must bind exactly one authoritative controlled item.';
    } else if (controlledItemActions.has(formalActionKind) && itemRefId) {
      const requestedAmount = Number(assessment.normalizedIntent?.amount ?? assessment.normalizedIntent?.quantity ?? 1);
      if (!controlledItemAuthority) {
        worldObstacle = 'The requested item is not an exact controlled item in the current scene.';
      } else if (candidateTargetId !== controlledItemAuthority.ownerActorId) {
        worldObstacle = 'The requested controlled item is owned by a different actor than the selected target.';
      } else if (!Number.isInteger(requestedAmount) || requestedAmount <= 0) {
        worldObstacle = 'The requested controlled item quantity must be a positive integer.';
      } else if (!Number.isInteger(controlledItemAuthority.quantity) || requestedAmount > controlledItemAuthority.quantity) {
        worldObstacle = 'The requested controlled item quantity is not available.';
      } else {
        assessment.normalizedIntent = {
          ...assessment.normalizedIntent,
          itemId: itemRefId,
          amount: requestedAmount
        };
        controlledItemTransfer = {
          sourceActorId: controlledItemAuthority.ownerActorId,
          controlledItemId: controlledItemAuthority.controlledItemId,
          itemTemplateId: controlledItemAuthority.itemTemplateId || sessionV2.controlledItemTemplateId(
            controlledItemAuthority.ownerActorId,
            controlledItemAuthority.controlledItemId,
            controlledItemAuthority
          ),
          quantity: requestedAmount
        };
      }
    }

    if (candidateTarget?.kind === 'actor' && candidateTarget.id !== session.player.id) {
      const actor = candidateTarget.value;
      if (
        actor.presence !== 'present'
        || (actor.locationId && actor.locationId !== currentLocationId)
        || (actor.areaId && actor.areaId !== currentAreaId)
        || (consequenceFamily !== 'attack' && actor.capabilities?.canRespond === false)
      ) worldObstacle = 'The intended target is not present and able to respond here.';
    } else if (candidateTarget?.value?.reachable === false) {
      worldObstacle = 'The intended target cannot be reached from the current scene.';
    } else if (candidateTargetId && inventoryActions.has(formalActionKind) && !candidateTarget && !itemEntry) {
      worldObstacle = 'The requested item is not in the player\'s authoritative inventory.';
    } else if (
      candidateTargetId
      && Array.isArray(context.reachableTargetIds)
      && !context.reachableTargetIds.map(String).includes(candidateTargetId)
    ) {
      worldObstacle = 'The intended target cannot be reached from the current scene.';
    } else if (
      candidateTargetId
      && formalActionKind === 'interact'
      && Array.isArray(context.interactableIds)
      && !context.interactableIds.map(String).includes(candidateTargetId)
    ) {
      worldObstacle = 'The intended target cannot be reached or used here.';
    }
    const itemIsEquipped = itemEntry?.kind === 'item'
      && (session.player.equipment || []).some(entry => String(entry.stackId) === itemEntry.id);
    let preparatoryOps = [];
    if (!worldObstacle && consequenceFamily === 'attack' && itemEntry?.kind === 'item' && !itemIsEquipped) {
      const item = itemEntry.value || {};
      const variants = Array.isArray(item.data?.legacyVariants) ? item.data.legacyVariants : [];
      const legacySlots = [...new Set(variants.map(variant => variant?.slot ?? variant?.equipmentSlot).filter(value => value !== undefined && value !== null && value !== '').map(String))];
      const rawSlot = item.slot ?? item.equipmentSlot ?? item.data?.slot ?? item.data?.equipmentSlot;
      const slotId = rawSlot === null ? null : rawSlot !== undefined && rawSlot !== '' ? String(rawSlot) : legacySlots.length === 1 ? legacySlots[0] : null;
      const occupied = slotId === null ? [] : (session.player.equipment || []).filter(entry => String(entry.slotId) === slotId && String(entry.stackId) !== itemEntry.id);
      preparatoryOps = [
        ...occupied.map((entry, index) => envelope(`${context.transactionId}:ready:unequip:${index + 1}`, 'equipment.unequip', { stackId: String(entry.stackId) }, 'Ready the intended carried item for this action.')),
        envelope(`${context.transactionId}:ready:equip`, 'equipment.equip', { stackId: itemEntry.id, slotId, equippedAt: String(context.timestamp || session.updatedAt) }, 'Ready the intended carried item for this action.')
      ];
    }

    const coolingAbility = (assessment.abilityRefs || []).map(ref =>
      actorMechanics?.abilities.find(ability => ability.id === assessmentRefId(ref))
    ).find(ability => ability && !abilityCooldown.abilityCooldownState(ability, context.turn ?? session.turn + 1).ready);
    if (!worldObstacle && coolingAbility) worldObstacle = 'The bound Ability is still on cooldown.';
    const forbiddenActions = (actorMechanics?.statuses || []).flatMap(status =>
      Array.isArray(status?.data?.forbiddenActions) ? status.data.forbiddenActions.map(String) : []
    );
    if (!worldObstacle && forbiddenActions.includes(formalActionKind)) {
      worldObstacle = 'A current authoritative status prevents this action.';
    }

    const constrainToNarrative = reason => {
      assessment.status = 'allowed';
      delete assessment.checkSpec;
      assessment.reason = reason;
      return { ok: true, assessment, checkRule: null, diagnostics: targetDiagnostics };
    };

    if (worldObstacle) {
      assessment.status = 'blocked';
      delete assessment.checkSpec;
      assessment.reason = worldObstacle;
      return { ok: true, assessment, checkRule: null, diagnostics: targetDiagnostics };
    }
    if (missing.length) {
      return constrainToNarrative('Current authoritative facts do not resolve the target or prerequisite; narration may continue without a lasting result.');
    }
    if (context.dmAutomaticAction === true && formalActionKind === 'free-action' && candidateStatus === 'automatic') {
      assessment.status = 'automatic';
      delete assessment.checkSpec;
      return { ok: true, assessment, checkRule: null, automaticRule: { ops: [] } };
    }
    assessment.status = 'allowed';
    assessment.checkSpec = {
      ...(requestedRuleId ? { ruleId: requestedRuleId } : {}),
      ...(requestedCheckKind ? { kind: requestedCheckKind } : {}),
      ...(authoritativeCheckTargetId ? { targetId: authoritativeCheckTargetId } : {}),
      ...(ownedStatCandidate ? { skillId: ownedStatCandidate } : {})
    };
    if (!Object.keys(assessment.checkSpec).length) delete assessment.checkSpec;
    if (candidateStatus === 'blocked') {
      assessment.reason = 'No program-verifiable world obstacle supports the proposed block; narration may continue without a lasting result.';
    }

    if (formalActionKind === 'use-item' && itemEntry?.kind === 'item' && !consequentialTarget) {
      const itemRule = context.itemRules?.[itemEntry.id] || context.itemRules?.[itemEntry.value.itemTemplateId];
      if (!itemRule) {
        assessment.status = 'blocked';
        assessment.reason = 'The requested item has no usable effect in the current situation.';
        delete assessment.checkSpec;
        return { ok: true, assessment, checkRule: null };
      }
      assessment.status = 'automatic';
      delete assessment.checkSpec;
      assessment.reason = 'A formal local item rule authorizes deterministic use.';
      return {
        ok: true,
        assessment,
        checkRule: null,
        automaticRule: { kind: 'use-item', stackId: itemEntry.id, itemRule: clone(itemRule) }
      };
    }
    if (formalActionKind === 'equip' && itemEntry?.kind === 'item' && !consequentialTarget) {
      assessment.status = 'automatic';
      delete assessment.checkSpec;
      assessment.reason = 'Authoritative inventory and equipment rules authorize deterministic equip.';
      return {
        ok: true,
        assessment,
        checkRule: null,
        automaticRule: {
          kind: 'equip',
          stackId: itemEntry.id,
          slotId: assessment.normalizedIntent?.slotId ?? null
        }
      };
    }
    if (formalActionKind === 'unequip' && itemEntry?.kind === 'item' && !consequentialTarget) {
      const equipped = (session.player.equipment || []).some(entry => String(entry.stackId) === itemEntry.id);
      if (!equipped) {
        assessment.status = 'blocked';
        delete assessment.checkSpec;
        assessment.reason = 'The requested item is not currently equipped.';
        return { ok: true, assessment, checkRule: null };
      }
      assessment.status = 'automatic';
      delete assessment.checkSpec;
      assessment.reason = 'Authoritative inventory and equipment rules authorize deterministic unequip.';
      return {
        ok: true,
        assessment,
        checkRule: null,
        automaticRule: { kind: 'unequip', stackId: itemEntry.id }
      };
    }
    if (softProp) {
      const needsCheck = candidateStatus === 'check-required' || requestedRuleId || requestedCheckKind || requestedSkillId
        || consequentialTarget || context.checkRules?.[formalActionKind]
        || context.checkRules?.[candidateTargetId || currentAreaId || currentLocationId]
        || (context.mutatingActionKinds || []).includes(formalActionKind);
      if (!needsCheck) {
        assessment.status = 'automatic';
        delete assessment.checkSpec;
        assessment.reason = 'Acquire the single grounded ordinary prop from the current committed scene.';
        return { ok: true, assessment, checkRule: null, automaticRule: { ops: [] } };
      }
      assessment.status = 'check-required';
    }
    if (assessment.status === 'automatic') {
      const automaticRule = context.automaticRules?.[assessment.normalizedIntent?.ruleId];
      if (automaticRule) return { ok: true, assessment, checkRule: null, automaticRule: clone(automaticRule) };
      assessment.status = mutatingActionKinds.has(formalActionKind) ? 'check-required' : 'allowed';
      if (assessment.status === 'allowed') {
        delete assessment.checkSpec;
        assessment.reason = 'The action can continue as narration within the confirmed scene facts.';
        return { ok: true, assessment, checkRule: null, automaticRule: null };
      }
    }
    if (assessment.status === 'allowed' && mutatingActionKinds.has(formalActionKind)) {
      assessment.status = 'check-required';
    }
    if (assessment.status !== 'check-required') return { ok: true, assessment, checkRule: null };

    const candidate = assessment.checkSpec || {};
    const fallbackTargetId = currentAreaId || currentLocationId || '';
    const targetId = String(candidate.targetId || assessment.normalizedIntent?.targetId || assessment.targetRefs[0]?.id || fallbackTargetId).trim();
    const target = authority.get(targetId);
    const candidateRuleId = String(candidate.ruleId || '').trim();
    const candidateRule = candidateRuleId ? context.checkRules?.[candidateRuleId] : null;
    const candidateRuleKind = String(candidateRule?.kind || '').trim();
    const candidateRuleTargetId = String(candidateRule?.targetId || '').trim();
    const candidateRuleTarget = candidateRuleId ? authority.get(candidateRuleId) : null;
    const explicitRule = candidateRule
      && typeof candidateRule === 'object'
      && String(candidateRule.id || '').trim() === candidateRuleId
      && candidateRuleKind === formalActionKind
      && (consequenceFamily === 'attack' || !candidate.kind || candidateRuleKind === String(candidate.kind).trim())
      && (!candidateRuleTargetId || candidateRuleTargetId === targetId)
      && (!candidateRuleTarget || candidateRuleTarget.kind !== 'actor' || (candidateRuleTargetId || candidateRuleId) === targetId)
      ? candidateRule
      : null;
    if (consequenceFamily === 'attack' && candidateRule && !explicitRule) {
      targetDiagnostics.push({ policy: 'action-check-rule', code: 'action-check-rule-conflict', ruleId: candidateRuleId, targetId, formalActionKind });
      assessment.missingFacts.push(`check-rule-conflict:${candidateRuleId}`);
      return constrainToNarrative('The requested formal rule conflicts with the action or exact target; no check is authorized.');
    }
    let rule = explicitRule;
    if (!rule) rule = context.checkRules?.[targetId] || context.checkRules?.[formalActionKind];
    if (!rule && consequenceFamily === 'attack' && target?.kind === 'actor') rule = target.value?.combat?.checkRule;
    if (consequenceFamily === 'attack' && rule && (
      rule.kind !== formalActionKind || (rule.targetId && String(rule.targetId).trim() !== targetId)
    )) {
      targetDiagnostics.push({ policy: 'action-check-rule', code: 'action-check-rule-conflict', ruleId: String(rule.id || ''), targetId, formalActionKind });
      assessment.missingFacts.push(`check-rule-conflict:${String(rule.id || formalActionKind)}`);
      return constrainToNarrative('The local formal rule conflicts with the attack or exact target; no check is authorized.');
    }
    const generic = rule ? null : genericCheckAuthority(session, intent.actorId, assessment, authority, context, formalActionKind);
    if (!rule) rule = generic?.rule;
    const targetKindAllowed = consequenceFamily !== 'attack' || target?.kind === 'actor';
    if (!target || !targetKindAllowed || !rule) {
      return constrainToNarrative('Current authority cannot establish a supported local check; narration may continue without a lasting result.');
    }
    const skillId = String(rule?.skillId || '').trim();
    const knownStat = [...(actorMechanics?.skills || []), ...(actorMechanics?.attributes || [])].some(stat => stat.id === skillId);
    const locallyAllowedUntrained = Boolean(context.genericCheckPolicy?.allowUntrained)
      && skillId === String(context.genericCheckPolicy?.defaultSkillId || '').trim();
    if (!rule || !skillId || (!knownStat && !locallyAllowedUntrained) || !Number.isFinite(Number(rule.difficulty))) {
      return constrainToNarrative('The action can continue as narration within the confirmed scene facts.');
    }
    assessment.status = 'check-required';
    assessment.checkSpec = {
      ruleId: String(rule.id || targetId || formalActionKind),
      kind: consequenceFamily === 'attack' ? formalActionKind : String(rule.kind || candidate.kind || 'simple-check'),
      targetId,
      skillId,
      difficulty: Number(rule.difficulty)
    };
    assessment.reason = 'A locally resolved check is required before narrating the outcome.';
    return {
      ok: true,
      assessment,
      checkRule: clone(rule),
      preparatoryOps,
      diagnostics: targetDiagnostics,
      ...(controlledItemTransfer ? { controlledItemTransfer } : {})
    };
  }

  function checkedOutcomeBoundary(session, assessment, checks, approvedOps) {
    const consequenceFamily = String(assessment?.consequenceFamily || '').trim();
    if (!checks.length) return [];
    const targetId = String(
      assessment?.checkSpec?.targetId
      || assessment?.normalizedIntent?.targetId
      || assessment?.targetRefs?.[0]?.id
      || ''
    ).trim();
    const targetOps = approvedOps.filter(op => (
      op.actorId === targetId
      || op.actorInstanceId === targetId
      || op.targetActorId === targetId
    ));
    const damageAuthorized = targetOps.some(op => op.kind === 'combat.damage' && op.targetActorId === targetId);
    const woundAuthorized = damageAuthorized || targetOps.some(op => (
      op.kind === 'status.add'
      && /(?:wound|injur|bleed|受伤|伤口|流血)/iu.test(`${op.status?.id || ''} ${op.status?.name || ''}`)
    ));
    const deathAuthorized = targetOps.some(op => (
      (op.kind === 'actor.despawn' && ['dead', 'destroyed'].includes(String(op.finalState || '')))
      || (op.kind === 'actor.move' && ['dead', 'destroyed'].includes(String(op.presence || '')))
    ));
    const resourceChangeAuthorized = approvedOps.some(op => ['resource.adjust', 'combat.damage'].includes(op.kind));
    const statusChangeAuthorized = approvedOps.some(op => ['status.add', 'status.remove'].includes(op.kind));
    const inventoryChangeAuthorized = approvedOps.some(op => op.kind === 'inventory.adjust');
    const equipmentChangeAuthorized = approvedOps.some(op => ['equipment.equip', 'equipment.unequip'].includes(op.kind));
    const locationChangeAuthorized = approvedOps.some(op => ['player.move', 'actor.move'].includes(op.kind));
    const questChangeAuthorized = approvedOps.some(op => ['quest.create', 'quest.update'].includes(op.kind));
    const relationshipChangeAuthorized = approvedOps.some(op => op.kind === 'relationship.adjust');
    const actorStateAuthorized = approvedOps.some(op => ['actor.spawn', 'actor.move', 'actor.despawn'].includes(op.kind));
    const canonFactAuthorized = approvedOps.some(op => ['fact.assert', 'fact.retract', 'fact.inform'].includes(op.kind));
    const outcome = String(checks.at(-1)?.outcome || '');
    return [
      ...(consequenceFamily === 'attack' && ['failure', 'critical-failure'].includes(outcome) ? ['successful execution', 'confirmed hit'] : []),
      ...(!damageAuthorized ? ['damage'] : []),
      ...(!woundAuthorized ? ['wound'] : []),
      ...(!deathAuthorized ? ['death'] : []),
      ...(!resourceChangeAuthorized ? ['resource change'] : []),
      ...(!statusChangeAuthorized ? ['status change'] : []),
      ...(!inventoryChangeAuthorized ? ['inventory change'] : []),
      ...(!equipmentChangeAuthorized ? ['equipment change'] : []),
      ...(!locationChangeAuthorized ? ['Area or Location change'] : []),
      ...(!questChangeAuthorized ? ['Quest change'] : []),
      ...(!relationshipChangeAuthorized ? ['relationship change'] : []),
      ...(!actorStateAuthorized ? ['permanent Actor state change'] : []),
      ...(!canonFactAuthorized ? ['canon fact change'] : []),
      'other permanent state change beyond applied StateOps'
    ];
  }

  function resolveActorMechanics(session, actorId) {
    const requestedId = String(actorId || '').trim();
    const isPlayer = requestedId === 'player' || requestedId === String(session.player?.id || '');
    const actor = isPlayer
      ? session.player
      : (session.actorInstances || []).find(candidate => String(candidate?.instanceId || '') === requestedId);
    if (!actor) return null;
    const canonicalActorId = isPlayer ? String(session.player?.id || 'player') : String(actor.instanceId);
    const resources = Array.isArray(actor.resources) ? actor.resources : [];
    const statuses = (Array.isArray(actor.statuses) ? actor.statuses : []).filter(status => statusLifecycle.isStatusActive(status, session.turn));
    const healthResources = resources.filter(resource => resource?.resourceRole === 'health');
    const unavailablePresence = !isPlayer && ['offstage', 'departed', 'dead', 'destroyed'].includes(String(actor.presence || ''));
    const deadStatus = statuses.some(status => String(status?.id || status) === 'dead');
    return {
      actorId: canonicalActorId,
      actor,
      isPlayer,
      available: !unavailablePresence && !deadStatus,
      resources,
      statuses,
      attributes: Array.isArray(actor.attributes) ? actor.attributes : [],
      skills: Array.isArray(actor.skills) ? actor.skills : [],
      abilities: Array.isArray(actor.abilities) ? actor.abilities : [],
      inventory: isPlayer && Array.isArray(actor.inventory) ? actor.inventory : [],
      equipment: isPlayer && Array.isArray(actor.equipment) ? actor.equipment : [],
      healthResources,
      health: healthResources.length === 1 ? healthResources[0] : null
    };
  }

  function findResource(session, actorId, resourceId) {
    return resolveActorMechanics(session, actorId)?.resources.find(resource => resource.id === resourceId);
  }

  const canonicalItemModifiers = resourceAuthority.canonicalItemModifiers;
  const equippedEffects = resourceAuthority.equippedEffects;

  function checkModifier(session, actorId, skillId, effects = equippedEffects(session)) {
    const mechanics = resolveActorMechanics(session, actorId);
    const skill = mechanics?.skills.find(entry => entry.id === skillId);
    const attribute = mechanics?.attributes.find(entry => entry.id === skillId);
    const base = Number(skill?.modifier ?? attribute?.value ?? attribute?.modifier ?? 0) || 0;
    const equipment = mechanics?.isPlayer
      ? effects.reduce((total, effect) => {
        const target = String(effect.targetId || effect.skillId || effect.attributeId || effect.name || '').trim();
        return total + (target === skillId ? Number(effect.modifier ?? effect.value) || 0 : 0);
      }, 0)
      : 0;
    return base + equipment;
  }

  function resolveItemUse(session, actorId, stack, rule, transactionId, intensity) {
    const blocked = (code, reason) => ({
      status: 'blocked', reason, approvedOps: [],
      diagnostic: { policy: 'item-use', code, ...(stack ? { stackId: stack.stackId } : {}) }
    });
    if (!stack) return blocked('item-missing', "The requested item is not in the player's inventory.");
    if (!rule) return blocked('item-rule-missing', 'The requested item has no usable effect in the current situation.');
    if (rule.blockedReason) return blocked(rule.blockedReason, 'This item cannot be used safely here; it remains in your inventory.');
    const effects = Array.isArray(rule.effects) ? rule.effects : [{ resourceId: rule.resourceId, delta: rule.delta }];
    if (!effects.length) return blocked('item-effects-empty', 'Using this item would not change any of your reserves.');
    const reason = `Use ${stack.name} and apply its confirmed resource effects together.`;
    const approvedOps = [];
    const width = String(effects.length).length;
    for (const [index, effect] of effects.entries()) {
      if (!effect || !Number.isFinite(effect.delta) || (effect.kind !== undefined && effect.kind !== 'resource')) {
        return blocked('item-effect-invalid', 'This item cannot be used safely here; it remains in your inventory.');
      }
      const matches = (resolveActorMechanics(session, actorId)?.resources || []).filter(resource => resource.id === effect.resourceId);
      if (matches.length !== 1) return blocked(matches.length ? 'item-resource-ambiguous' : 'item-resource-missing', 'The item cannot be used because its required reserve is unavailable.');
      if (effect.delta === 0) continue;
      const delta = Math.sign(effect.delta) * Math.max(1, Math.round(Math.abs(effect.delta) / intensity.pressure));
      approvedOps.push(envelope(
        `${transactionId}:effect:${String(index + 1).padStart(width, '0')}`, 'resource.adjust',
        { actorId, resourceId: effect.resourceId, delta, clamp: effect.delta > 0 }, reason
      ));
    }
    if (!approvedOps.length) return blocked('item-effects-no-change', 'Using this item would not change any of your reserves.');
    const consumeQuantity = rule.consumeQuantity ?? 1;
    if (!Number.isInteger(consumeQuantity) || consumeQuantity < 0 || consumeQuantity > stack.quantity) return blocked('item-consumption-invalid', 'The item consumption cannot be applied.');
    if (consumeQuantity > 0) approvedOps.push(envelope(`${transactionId}:consume`, 'inventory.adjust', {
      actorId, itemTemplateId: stack.itemTemplateId, stackId: stack.stackId, quantityDelta: -consumeQuantity
    }, reason));
    if (!stateOps.validateStateOpBatch(approvedOps).ok) return blocked('item-effects-invalid-batch', 'This item cannot be used safely here; it remains in your inventory.');
    return { status: 'allowed', reason, approvedOps };
  }

  function softPropAvailable(session, intent, assessment, prop) {
    const provenance = prop?.data?.provenance;
    if (!provenance || provenance.kind !== 'soft-narrative-prop'
      || ![session.player.id, 'player'].includes(intent.actorId) || prop.actorId !== session.player.id
      || prop.quantity !== 1 || assessment?.normalizedIntent?.execution !== 'execute'
      || assessment.consequenceFamily !== 'utility'
      || !['acquire-item', 'take-item', 'steal-item', 'loot-item'].includes(assessment.normalizedIntent?.action)
      || (assessment.itemRefs || []).length || (assessment.abilityRefs || []).length
      || provenance.locationId !== session.locationState.currentLocationId
      || provenance.areaId !== session.locationState.currentAreaId) return false;
    if (provenance.softPropId) {
      const matches = (session.softProps || []).filter(entry => entry.id === provenance.softPropId);
      if (matches.length !== 1 || matches[0].acquisitionTransactionId
        || matches[0].locationId !== session.locationState.currentLocationId
        || matches[0].areaId !== session.locationState.currentAreaId) return false;
    }
    const label = prop.name.trim().toLocaleLowerCase('en');
    if (session.actorInstances.some(actor => Object.values(actor.controlledItems || {}).some(item =>
      String(item.name || '').trim().toLocaleLowerCase('en') === label))) return false;
    return !session.player.inventory.some(item => String(item.name || '').trim().toLocaleLowerCase('en') === label
      || item.stackId === prop.stackId
      || item.itemTemplateId === prop.itemTemplateId
      || item.data?.provenance?.kind === 'soft-narrative-prop'
        && (item.data.provenance.softPropId && provenance.softPropId
          ? item.data.provenance.softPropId === provenance.softPropId
          : item.data.provenance.sourceRecordId === provenance.sourceRecordId
            && item.data.provenance.sourceBlockId === provenance.sourceBlockId
            && (!item.data.provenance.sourceSpan || !provenance.sourceSpan
              || item.data.provenance.sourceSpan.start < provenance.sourceSpan.end
                && provenance.sourceSpan.start < item.data.provenance.sourceSpan.end)));
  }

  function resolveTurn(session, input, context = {}) {
    const parsed = parseTurnIntent(typeof input === 'string' ? classifyRawInput(input, context) : input, { actorId: session.player.id });
    const intent = parsed.intent;
    const transactionId = String(context.transactionId || '').trim();
    if (!transactionId) throw new Error('resolveTurn requires an explicit transactionId.');
    const attemptId = deterministicAttemptId(transactionId, 0);
    const actorMechanics = resolveActorMechanics(session, intent.actorId);
    const intensity = INTENSITY[session.settings.gameIntensity] || INTENSITY.standard;
    const equipmentEffects = equippedEffects(session);
    const diagnostics = [{ policy: 'game-intensity', value: session.settings.gameIntensity, dcModifier: intensity.dc, resourcePressure: intensity.pressure, failureSeverity: intensity.failureSeverity }];
    if (equipmentEffects.length) diagnostics.push({ policy: 'equipment-effects', effects: equipmentEffects });
    let status = 'allowed', reason = 'The action is locally possible.', checks = [], approvedOps = [], extraForbiddenFacts = [];
    let itemUse = null;
    let preparatoryOps = [];
    let controlledItemTransfer = null;
    let compiledMechanical = { proposal: null, difficultyAdjustment: 0, costs: [], statuses: [], diagnostics: [] };
    let effectiveIntent = effectiveSemanticIntent(intent);
    const semanticIntentDiagnostic = {
      policy: 'effective-semantic-intent',
      coarseKind: intent.kind,
      effectiveKind: effectiveIntent.kind,
      consequenceFamily: effectiveIntent.parameters.consequenceFamily,
      targetIds: clone(effectiveIntent.targetIds)
    };
    diagnostics.push(semanticIntentDiagnostic);
    let actionAssessment = context.actionAssessment || null;
    let authoritativeAssessment = null;
    if (actionAssessment) {
      const normalizedAssessment = normalizeActionAssessment(actionAssessment);
      actionAssessment = normalizedAssessment.assessment;
      authoritativeAssessment = validateAuthoritativeActionAssessment(session, intent, actionAssessment, context);
      authoritativeAssessment.diagnostics = [
        ...normalizedAssessment.diagnostics,
        ...(authoritativeAssessment.diagnostics || [])
      ];
      if (!authoritativeAssessment.ok) {
        if (authoritativeAssessment.recoverable !== true) {
          const error = new Error('ActionAssessment contains unsafe internal contract corruption.');
          error.code = authoritativeAssessment.code;
          error.validation = authoritativeAssessment.errors;
          throw error;
        }
        const error = new Error('ActionAssessment is invalid and cannot be used to resolve this action.');
        error.code = authoritativeAssessment.code;
        error.recoverable = true;
        error.validation = authoritativeAssessment.errors;
        if (context.actionAdjudicationAudit) error.audit = clone(context.actionAdjudicationAudit);
        throw error;
      }
    }

    if (context.actionAssessmentRequired && !actionAssessment) {
      const error = new Error('ActionAssessment is unavailable.');
      error.code = 'action-assessment-unavailable';
      error.recoverable = true;
      if (context.actionAdjudicationAudit) error.audit = clone(context.actionAdjudicationAudit);
      throw error;
    }

    if (!actorMechanics) {
      status = 'blocked';
      reason = 'The acting character has no authoritative mechanics record.';
      extraForbiddenFacts = ['successful execution', 'permanent state change'];
      diagnostics.push({ policy: 'actor-mechanics', code: 'actor-mechanics-unavailable', actorId: intent.actorId });
    } else if (!actorMechanics.available) {
      status = 'blocked';
      reason = actorMechanics.isPlayer
        ? 'The player is dead and cannot perform consequential gameplay actions.'
        : 'The acting character is not available for a consequential gameplay action.';
      extraForbiddenFacts = ['successful execution', 'permanent state change'];
      diagnostics.push({
        policy: actorMechanics.isPlayer ? 'player-mortality' : 'actor-mechanics',
        code: actorMechanics.isPlayer ? 'player-dead-action-blocked' : 'actor-action-unavailable',
        actorId: actorMechanics.actorId
      });
    } else if (!parsed.ok) {
      status = 'needs-clarification';
      reason = parsed.empty ? 'A player action is required.' : 'The action kind or target is unclear.';
    } else if (
      intent.targetIds.length > 1
      && (['use-item', 'travel', 'attack'].includes(intent.kind) || (intent.kind === 'interact' && intent.parameters?.consequential === true))
      && !context.adjudicated
      && !actionAssessment
    ) {
      status = 'needs-clarification'; reason = 'Choose one target for this action.';
    } else if (context.adjudicated || actionAssessment) {
      if (!actionAssessment) {
        const error = new Error('Adjudicated actions require one ActionAssessment before Resolver execution.');
        error.code = 'action-assessment-required';
        error.recoverable = true;
        throw error;
      }
      const validated = authoritativeAssessment;
      const assessment = validated.assessment;
      effectiveIntent = effectiveSemanticIntent(intent, assessment);
      const authoritativeTargetActorIds = new Set((assessment.targetRefs || [])
        .map(ref => resolveActorMechanics(session, String(ref?.id || ref?.sourceRef || ref?.ref || '').trim())?.actorId)
        .filter(Boolean));
      const abilityCosts = resolveAbilityCosts(session, intent, assessment);
      compiledMechanical = compileMechanicalProposal(
        session,
        intent,
        abilityCosts.proposal,
        attemptId,
        context,
        authoritativeTargetActorIds
      );
      compiledMechanical.costBindings = abilityCosts.bindings;
      compiledMechanical.diagnostics.push(...abilityCosts.diagnostics);
      if (compiledMechanical.proposal) assessment.mechanicalProposal = compiledMechanical.proposal;
      else delete assessment.mechanicalProposal;
      preparatoryOps = Array.isArray(validated.preparatoryOps) ? validated.preparatoryOps : [];
      controlledItemTransfer = validated.controlledItemTransfer || null;
      status = assessment.status === 'check-required' ? 'needs-check' : assessment.status === 'clarification-required' ? 'needs-clarification' : assessment.status === 'automatic' ? 'allowed' : assessment.status;
      reason = assessment.reason;
      diagnostics.push({ policy: 'action-assessment', assessment });
      diagnostics.push(...(validated.diagnostics || []));
      diagnostics.push(...compiledMechanical.diagnostics);
      extraForbiddenFacts = assessment.missingFacts?.length
        ? ['successful execution', 'other permanent state change']
        : [];
      const invalidCost = [...(validated.diagnostics || []), ...compiledMechanical.diagnostics].find(entry => (
        entry.policy === 'mechanical-proposal'
        && entry.code !== 'mechanical-proposal-cost-duplicate'
        && (Number.isInteger(entry.costIndex) || entry.field === 'resourceCosts' || entry.field === 'abilityCosts' || String(entry.field || '').startsWith('resourceCosts['))
      ));
      const healthAuthority = effectiveIntent.kind === 'attack'
        && assessment.consequenceFamily === 'attack'
        && assessment.checkSpec?.kind === 'attack'
        && assessment.status === 'check-required'
        ? combatHealthAuthority(session, actorMechanics, assessment)
        : null;
      if (healthAuthority) diagnostics.push(...healthAuthority.diagnostics);
      const attemptBlocked = Boolean(invalidCost || healthAuthority?.diagnostics.length);
      if (attemptBlocked) {
        status = 'blocked';
        reason = invalidCost
          ? (invalidCost.code === 'mechanical-proposal-cost-unaffordable'
            ? 'The acting character lacks the resources required for this action.'
            : 'The required resource cost cannot be established for this action.')
          : 'This attack cannot resolve because authoritative combat health is unavailable.';
        preparatoryOps = [];
        extraForbiddenFacts = ['successful execution', 'damage', 'other permanent state change'];
      }
      if (!attemptBlocked && assessment.status === 'automatic' && validated.automaticRule) {
        if (validated.automaticRule.kind === 'use-item') {
          const stack = session.player.inventory.find(item => item.stackId === validated.automaticRule.stackId);
          const rule = validated.automaticRule.itemRule;
          itemUse = resolveItemUse(session, intent.actorId, stack, rule, transactionId, intensity);
          ({ status, reason, approvedOps } = itemUse);
          if (itemUse.diagnostic) diagnostics.push(itemUse.diagnostic);
        } else if (validated.automaticRule.kind === 'equip') {
          const stack = session.player.inventory.find(item => item.stackId === validated.automaticRule.stackId);
          if (!stack) { status = 'blocked'; reason = 'The requested item is not in the player\'s inventory.'; }
          else {
            reason = `Equip ${stack.name}.`;
            approvedOps = [envelope(`${transactionId}:equip`, 'equipment.equip', {
              stackId: stack.stackId,
              slotId: validated.automaticRule.slotId,
              equippedAt: String(context.timestamp || session.updatedAt)
            }, reason)];
          }
        } else if (validated.automaticRule.kind === 'unequip') {
          const stack = session.player.inventory.find(item => item.stackId === validated.automaticRule.stackId);
          const equipped = session.player.equipment.some(entry => entry.stackId === validated.automaticRule.stackId);
          if (!stack || !equipped) { status = 'blocked'; reason = 'The requested item is not currently equipped.'; }
          else {
            reason = `Unequip ${stack.name}.`;
            approvedOps = [envelope(`${transactionId}:unequip`, 'equipment.unequip', { stackId: stack.stackId }, reason)];
          }
        } else {
          approvedOps = (validated.automaticRule.ops || []).map((op, index) => envelope(
            `${transactionId}:automatic:${index + 1}`,
            op.kind,
            clone(op.fields || {}),
            assessment.reason,
            assessmentEvidenceRefs(assessment)
          ));
        }
      }
      if (!attemptBlocked && assessment.status === 'check-required' && validated.checkRule) {
        const skillId = assessment.checkSpec.skillId;
        const difficulty = assessment.checkSpec.difficulty + intensity.dc + compiledMechanical.difficultyAdjustment;
        const modifier = checkModifier(session, intent.actorId, skillId, equipmentEffects);
        if (context.seed === undefined || context.seed === null || context.seed === '') {
          diagnostics.push({ policy: 'pending-check', checkId: `${transactionId}:check`, actorId: intent.actorId, skillId, difficulty });
        } else {
          const roll = seededRoll(context.seed);
          const total = roll + modifier;
          const outcome = roll === 1 ? 'critical-failure' : roll === 20 ? 'critical-success' : total >= difficulty + 5 ? 'critical-success' : total >= difficulty ? 'success' : total >= difficulty - 3 ? 'partial' : 'failure';
          checks = [{ checkId: `${transactionId}:check`, kind: assessment.checkSpec.kind, actorId: intent.actorId, targetId: assessment.checkSpec.targetId, skillId, difficulty, seed: String(context.seed), roll, total, outcome }];
          status = outcome === 'partial' ? 'partial' : outcome.includes('success') ? 'allowed' : 'blocked';
          reason = `The attempted action resolves as ${outcome}; the narration must show that outcome.`;
          const outcomeOps = validated.checkRule.outcomeOps?.[outcome];
          if (Array.isArray(outcomeOps)) {
            const targetId = String(assessment.checkSpec?.targetId || assessment.normalizedIntent?.targetId || assessment.targetRefs?.[0]?.id || '').trim();
            const filteredOutcomeOps = effectiveIntent.kind === 'attack'
              ? outcomeOps.filter(op => !(
                op.kind === 'combat.damage'
                || (op.kind === 'resource.adjust' && String(op.fields?.actorId || '').trim() === targetId && Number(op.fields?.delta) < 0)
              ))
              : outcomeOps;
            approvedOps = filteredOutcomeOps.map((op, index) => envelope(`${transactionId}:check:${index + 1}`, op.kind, clone(op.fields || {}), reason, assessmentEvidenceRefs(assessment)));
          }
          if (controlledItemTransfer && ['success', 'critical-success'].includes(outcome)) {
            approvedOps.push(envelope(`${transactionId}:controlled-item-transfer`, 'controlled-item.transfer', {
              sourceActorId: controlledItemTransfer.sourceActorId,
              controlledItemId: controlledItemTransfer.controlledItemId,
              itemTemplateId: controlledItemTransfer.itemTemplateId,
              quantity: controlledItemTransfer.quantity
            }, reason, assessmentEvidenceRefs(assessment)));
          }
        }
      }
    } else if (intent.kind === 'use-item') {
      const itemId = intent.targetIds[0];
      const exactStack = session.player.inventory.find(item => item.stackId === itemId);
      const candidates = session.player.inventory.filter(item => item.itemTemplateId === itemId);
      const stack = exactStack || (candidates.length === 1 ? candidates[0] : null);
      const rule = context.itemRules?.[stack?.stackId] || context.itemRules?.[itemId] || context.itemRules?.[stack?.itemTemplateId];
      if (!itemId) { status = 'needs-clarification'; reason = 'Choose an item to use.'; }
      else if (!exactStack && candidates.length > 1) {
        status = 'blocked'; reason = 'Choose the specific stack of this item to use.';
        diagnostics.push({ policy: 'item-use', code: 'item-stack-ambiguous' });
      } else {
        itemUse = resolveItemUse(session, intent.actorId, stack, rule, transactionId, intensity);
        ({ status, reason, approvedOps } = itemUse);
        if (itemUse.diagnostic) diagnostics.push(itemUse.diagnostic);
      }
    } else if (intent.kind === 'equip') {
      const stackId = intent.targetIds[0];
      const stack = session.player.inventory.find(item => item.stackId === stackId || item.itemTemplateId === stackId);
      const slotId = Object.prototype.hasOwnProperty.call(intent.parameters, 'slotId') && intent.parameters.slotId !== null
        ? String(intent.parameters.slotId).trim() || null
        : null;
      if (!stackId || !stack) { status = 'blocked'; reason = 'The requested item is not in the player\'s inventory.'; }
      else {
        reason = `Equip ${stack.name}.`;
        approvedOps = [envelope(`${transactionId}:equip`, 'equipment.equip', { stackId: stack.stackId, slotId, equippedAt: String(context.timestamp || session.updatedAt) }, reason)];
      }
    } else if (intent.kind === 'unequip') {
      const stackId = intent.targetIds[0];
      const stack = session.player.inventory.find(item => item.stackId === stackId);
      if (!stackId || !session.player.equipment.some(entry => entry.stackId === stackId)) { status = 'blocked'; reason = 'The requested item is not currently equipped.'; }
      else {
        reason = `Unequip ${stack?.name || 'the selected item'}.`;
        approvedOps = [envelope(`${transactionId}:unequip`, 'equipment.unequip', { stackId }, reason)];
      }
    } else if (['travel', 'move', 'teleport', 'fastTravel'].includes(intent.kind)) {
      const areaId = intent.targetIds[0];
      const locationMode = intent.parameters.travelMode === 'location' || ['teleport', 'fastTravel'].includes(intent.kind);
      if (!areaId) { status = 'needs-clarification'; reason = 'Choose a travel destination.'; }
      else if (locationMode) {
        const locationId = String(intent.parameters.locationId || areaId).trim();
        const destination = context.locationCatalog?.find(location => location.id === locationId);
        if (!destination) { status = 'blocked'; reason = 'That destination is not known or available.'; }
        else if (locationId === session.locationState.currentLocationId) { status = 'blocked'; reason = 'You are already at that destination.'; }
        else if (intent.kind === 'travel' && Array.isArray(context.reachableLocationIds) && !context.reachableLocationIds.includes(locationId)) { status = 'blocked'; reason = 'That destination cannot be reached directly from here.'; }
        else {
          const destinationAreaId = String(intent.parameters.areaId || destination.areaId || destination.areas?.[0]?.id || '').trim();
          const destinationName = String(destination.name || 'the chosen destination');
          reason = intent.kind === 'teleport' ? `Teleport to ${destinationName}.` : intent.kind === 'fastTravel' ? `Fast travel to ${destinationName}.` : `Travel to ${destinationName}.`;
          approvedOps = [envelope(`${transactionId}:travel`, 'player.move', { locationId, areaId: destinationAreaId }, reason)];
        }
      } else if (!Array.isArray(context.reachableAreaIds) || !context.reachableAreaIds.includes(areaId)) {
        status = 'blocked'; reason = 'That nearby destination cannot be reached from the current area.';
      } else {
        const locationId = String(intent.parameters.locationId || context.locationByArea?.[areaId] || '').trim();
        if (!locationId) { status = 'needs-clarification'; reason = 'The chosen nearby destination is ambiguous.'; }
        else { reason = 'Move to the chosen nearby area.'; approvedOps = [envelope(`${transactionId}:move`, 'player.move', { locationId, areaId }, reason)]; }
      }
    } else if (intent.kind === 'attack') {
      const targetId = intent.targetIds[0];
      if (!targetId) { status = 'needs-clarification'; reason = 'Choose an attack target.'; }
      else { status = 'needs-check'; reason = 'The attack requires a resolved check before any lasting consequence.'; diagnostics.push({ policy: 'intent-mapping', action: 'attack', outcome: 'needs-adjudication', targetId }); extraForbiddenFacts = ['The target is already wounded or dead.', 'The attack automatically succeeds.']; }
    } else if (intent.kind === 'interact') {
      const targetId = intent.targetIds[0];
      if (!targetId) { status = 'needs-clarification'; reason = 'Choose one interaction target.'; }
      else if (!context.interactableIds?.includes(targetId)) { status = 'blocked'; reason = 'The intended target cannot be reached or used here.'; }
    } else if (intent.kind === 'simple-check') {
      const baseDifficulty = Number.isFinite(Number(intent.parameters.difficulty)) ? Number(intent.parameters.difficulty) : 10;
      const difficulty = baseDifficulty + intensity.dc;
      const skillId = String(intent.parameters.skillId || 'untrained');
      const modifier = checkModifier(session, intent.actorId, skillId, equipmentEffects);
      if (context.seed === undefined || context.seed === null || context.seed === '') {
        status = 'needs-check'; reason = 'The attempt requires a resolved check.';
        diagnostics.push({ policy: 'pending-check', checkId: `${transactionId}:check`, actorId: intent.actorId, skillId, difficulty });
      } else {
        const roll = seededRoll(context.seed), total = roll + modifier;
        const outcome = roll === 1 ? 'critical-failure' : roll === 20 ? 'critical-success' : total >= difficulty + 5 ? 'critical-success' : total >= difficulty ? 'success' : total >= difficulty - 3 ? 'partial' : 'failure';
        checks = [{ checkId: `${transactionId}:check`, kind: 'simple-check', actorId: intent.actorId, skillId, difficulty, seed: String(context.seed), roll, total, outcome }];
        status = outcome === 'partial' ? 'partial' : outcome.includes('success') ? 'allowed' : 'blocked';
        reason = `The attempted action resolves as ${outcome}; the narration must show that outcome.`;
      }
    }

    const resolvedAssessment = diagnostics.find(entry => entry.policy === 'action-assessment')?.assessment;
    effectiveIntent = effectiveSemanticIntent(intent, resolvedAssessment);
    Object.assign(semanticIntentDiagnostic, {
      effectiveKind: effectiveIntent.kind,
      consequenceFamily: effectiveIntent.parameters.consequenceFamily,
      targetIds: clone(effectiveIntent.targetIds)
    });
    extraForbiddenFacts = normalizeForbiddenOutcomeClaims(extraForbiddenFacts);
    const combatDamage = combatDamageOps(session, {
      attemptId,
      actorId: effectiveIntent.actorId,
      intent: effectiveIntent,
      resolution: { checks }
    }, resolvedAssessment, transactionId, reason);
    diagnostics.push(...combatDamage.diagnostics);
    approvedOps.push(...combatDamage.ops);
    if (combatDamage.ops.length && resolvedAssessment) {
      extraForbiddenFacts = normalizeForbiddenOutcomeClaims(extraForbiddenFacts.filter(claim => claim !== 'damage'));
    }
    const resolvedOutcome = checks.length === 1
      ? String(checks[0].outcome || '')
      : (authoritativeAssessment?.assessment?.status === 'automatic' && status === 'allowed' ? 'automatic-success' : '');
    const attemptExecuted = Boolean(resolvedOutcome);
    const successfulAttempt = ['automatic-success', 'success', 'critical-success'].includes(resolvedOutcome);
    const costOps = attemptExecuted ? compiledMechanical.costs.flatMap((cost, index) => {
      if (cost.timing === 'success' && !successfulAttempt) return [];
      return [envelope(
        `${attemptId}:cost:${index + 1}`,
        'resource.adjust',
        { actorId: cost.actorId, resourceId: cost.resourceId, delta: -cost.amount },
        `Pay the validated ${cost.timing} cost for this Attempt.`,
        [...new Set([attemptId, ...cost.sourceRefs])]
      )];
    }) : [];
    const statusOps = successfulAttempt ? compiledMechanical.statuses.map((application, index) => {
      const slug = encodeURIComponent(String(application.statusName).trim().toLocaleLowerCase('en'));
      return envelope(`${attemptId}:status:${index + 1}:${slug}`, 'status.add', {
        actorId: application.actorId,
        status: {
          id: `status:${encodeURIComponent(attemptId)}:${index + 1}:${slug}`,
          name: application.statusName,
          source: 'mechanical-proposal',
          expiresAtTurn: (context.turn ?? session.turn + 1) + application.durationTurns,
          data: {
            periodicResourceEffects: clone(application.periodicResourceEffects),
            sourceRefs: clone(application.sourceRefs),
            sourceAttemptId: attemptId
          }
        }
      }, `Apply the validated source-bound Status ${application.statusName}.`, [...new Set([attemptId, ...application.sourceRefs])]);
    }) : [];
    const abilityUseOps = attemptExecuted ? [...new Set((resolvedAssessment?.abilityRefs || []).map(assessmentRefId))].flatMap(abilityId => {
      const owned = actorMechanics?.abilities.filter(ability => ability.id === abilityId) || [];
      const costBinding = compiledMechanical.costBindings?.[abilityId];
      if (owned.length !== 1 || (!costBinding && (!Number.isInteger(owned[0].cooldown) || owned[0].cooldown < 0))) return [];
      return [envelope(`${attemptId}:ability-use:${encodeURIComponent(abilityId)}`, 'ability.use',
        { actorId: actorMechanics.actorId, abilityId, usedTurn: context.turn ?? session.turn + 1, ...(costBinding ? { costBinding } : {}) },
        'Record this formal Ability attempt on the mechanical turn clock.', [abilityId])];
    }) : [];
    if (successfulAttempt && status === 'allowed' && context.softPropAcquisition
      && softPropAvailable(session, intent, resolvedAssessment, context.softPropAcquisition)) {
      const prop = context.softPropAcquisition;
      approvedOps.push(envelope(transactionId + ':soft-prop-grant', 'inventory.grant', clone(prop),
        'Acquire the ordinary prop proved by the prior committed narration.',
        [context.actualAttemptId || attemptId, prop.data.provenance.sourceRecordId, prop.data.provenance.sourceBlockId]));
    }
    approvedOps = [...preparatoryOps, ...costOps, ...approvedOps, ...statusOps, ...abilityUseOps];
    const opValidation = stateOps.validateStateOpBatch(approvedOps);
    if (!opValidation.ok) throw Object.assign(new Error('Resolver produced invalid StateOps.'), { code: 'resolver-invalid-state-ops', validation: opValidation });
    let settlementPreview = [];
    if (approvedOps.length) {
      const preview = reducer.applyStateOps(session, approvedOps, {
        transactionId: `preview:${transactionId}`,
        timestamp: String(context.timestamp || session.updatedAt),
        checks
      });
      if (!preview.ok) {
        const gameplayConstraintCodes = new Set([
          'resource-out-of-range', 'inventory-underflow', 'controlled-item-underflow', 'soft-prop-already-acquired',
          'controlled-item-source-not-present', 'unknown-controlled-item',
          'controlled-item-template-mismatch', 'controlled-item-invalid-quantity',
          'controlled-item-destination-invalid', 'stack-id-conflict', 'ambiguous-inventory-stack'
        ]);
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
      } else if (itemUse && !preview.operationTransitions.some(transition =>
        itemUse.approvedOps.some(op => op.kind === 'resource.adjust' && op.opId === transition.opId) && transition.delta !== 0
      )) {
        status = 'blocked';
        reason = 'Your reserves are already full or would remain unchanged; the item stays in your inventory.';
        approvedOps = [];
        diagnostics.push({ policy: 'item-use', code: 'item-effects-no-change' });
      } else {
        settlementPreview = projector.projectSettlements(session, preview.session, preview.appliedOps, {
          transitions: preview.operationTransitions
        });
      }
    }
    const opIds = approvedOps.map(op => op.opId);
    const checkedBoundary = checkedOutcomeBoundary(session, resolvedAssessment, checks, approvedOps);
    extraForbiddenFacts = [...new Set([...extraForbiddenFacts, ...checkedBoundary])];
    const semantics = inferResolutionSemantics(status, checks, approvedOps, effectiveIntent);
    const ruling = projectCompatibilityRuling(semantics, reason);
    const outcomeForbiddenFacts = semantics.outcome === 'failure' || semantics.outcome === 'critical-failure'
      ? ['The attempted action succeeds.', 'The check is described as a success.']
      : semantics.outcome === 'partial' ? ['The action succeeds without its ruled cost or complication.'] : [];
    const actionScope = buildActionScope(effectiveIntent, resolvedAssessment);
    actionScope.forbiddenAuthoritativeOutcomes = normalizeForbiddenOutcomeClaims([
      ...actionScope.forbiddenAuthoritativeOutcomes,
      ...checkedBoundary
    ]);
    const resolution = normalizeTurnResolution({
      contractVersion: 2, transactionId, baseRevision: session.revision,
      turn: Number.isInteger(context.turn) ? context.turn : Math.max(0, ...session.narrative.records.map(record => Number(record.turn) || 0)) + 1,
      intent: effectiveIntent, ruling, semantics, actionScope, checks, approvedOps, narrativeContract: narrative(session, ruling.status, reason, opIds, diagnostics, [...extraForbiddenFacts, ...outcomeForbiddenFacts]), settlementPreview,
      diagnostics,
      ...(diagnostics.some(entry => entry.policy === 'action-assessment')
        ? { assessment: diagnostics.find(entry => entry.policy === 'action-assessment').assessment }
        : {})
    });
    const validation = validateTurnResolution(resolution, { normalize: false });
    if (!validation.ok) throw Object.assign(new Error('Resolver produced an invalid TurnResolution.'), { code: 'resolver-invalid-resolution', validation });
    return resolution;
  }

  function isResolvedCheck(check) {
    return Boolean(resolutionSchema?.$defs?.check
      && contracts.validateSchema(resolutionSchema.$defs.check, check).ok
      && Number.isFinite(check?.roll) && Number.isFinite(check?.total));
  }

  function installRuleResolverSchemas(next = {}) {
    intentSchema = clone(next.intentSchema);
    resolutionSchema = clone(next.resolutionSchema);
    stateOpSchema = clone(next.stateOpSchema);
    sessionSchema = clone(next.sessionSchema);
    sceneEventSchema = clone(next.sceneEventSchema);
    actionAssessmentSchema = clone(next.actionAssessmentSchema || actionAssessmentSchema);
  }

  function validateActionAssessment(value) {
    const normalized = normalizeActionAssessment(value);
    const validation = contracts.validateSchema(actionAssessmentSchema, normalized.assessment);
    return {
      ...validation,
      assessment: normalized.assessment,
      diagnostics: normalized.diagnostics
    };
  }

  return Object.freeze({
    INTENSITY,
    classifyRawInput,
    checkModifier,
    checkedOutcomeBoundary,
    consequenceGate,
    equippedEffects,
    canonicalItemModifiers,
    armorMitigationRatio,
    equippedArmor,
    mitigateIncomingDamage,
    extractSpeechHint,
    installRuleResolverSchemas,
    isResolvedCheck,
    inferResolutionSemantics,
    isDeterministicIntent,
    normalizeTurnResolution,
    normalizeActionAssessment,
    validAbilityCostBinding,
    normalizeForbiddenOutcomeClaims,
    projectCompatibilityRuling,
    requiresActionAssessment,
    parseTurnIntent,
    resolveActorMechanics,
    resolveCombatDamagePolicy,
    resolveTurn,
    seededRoll,
    validateActionAssessment,
    validateAuthoritativeActionAssessment,
    validateTurnResolution
  });
});
