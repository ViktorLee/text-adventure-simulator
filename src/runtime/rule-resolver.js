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
    typeof module === 'object' && module.exports ? require('../../schemas/runtime-v2/action-assessment.schema.json') : root?.TextAdventureRuntimeSchemas?.actionAssessment
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureRuleResolver = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createRuleResolver(contracts, stateOps, reducer, projector, intentSchema, resolutionSchema, stateOpSchema, sessionSchema, sceneEventSchema, actionAssessmentSchema) {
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
  const CONSEQUENCE_GATE_RULES = Object.freeze([
    ['combat-or-coercion', /攻击|袭击|伤害|强迫|按倒|控制|威胁|拔剑|冲过去|挡在|趴下|撞开|战斗|杀|砍|刺|割下|砍下|斩首|攀爬|翻越|跳过|潜行|逃跑|force|\battack\b|\bdamage\b|threaten|intimidat|restrain|\bfight\b|\bkill\b|break\s+(?:the\s+)?(?:door|gate|lock|box)|smash|cast\s+(?:a\s+)?(?:spell|hex|curse)|throw|\bstab\b|behead|decapitat|cut.{0,16}(?:head|off)|\bclimb\b|\bjump\b|\bsneak\b|\bescape\b|\bswim\b/iu],
    ['item-resource-or-transaction', /使用|消耗|装备|卸下|拿起|拿走|取出|放下|交给|递给|金币|药水|技能|能力|资源|买下|购买|交易|出售|换取|用钱|\buse\b|consume|equip|unequip|\bgive\b|\bhand\b|\bbuy\b|purchase|trade|sell/iu],
    ['movement-or-presence', /走进|进入|离开|前往|旅行|移动|传送|走到|跟着.{0,12}离开|正式移动|\bmove\s+(?:to|into|toward)\b|\btravel\s+(?:to|into|toward|through)\b|\benter\s+(?:the\s+)?(?:room|area|location|scene|building|town|city|house|gate)\b|\bleave\s+(?:the\s+)?(?:room|area|location|scene|building|town|city|house|gate)\b|go\s+to|follow.{0,24}(?:out|away)|teleport/iu],
    ['quest-or-commitment', /接受(?:这个)?任务|拒绝(?:这个)?任务|完成(?:这个)?任务|推进任务|承诺|答应|发誓|效忠|投降|正式协议|同意结婚|永远跟随|说服|劝服|欺骗|offer.{0,24}(?:bargain|trade|gold|coins|money|potion|item)|(?:give|hand).{0,24}(?:gold|coins|money|potion|item)|accept.{0,12}quest|reject.{0,12}quest|promise|swear|surrender|contract|consent|commit|agree\s+to|persuade|convince|deceive/iu],
    ['authority-object-change', /(?:打开|关闭|解锁|锁上|破坏|打碎|点燃)[^。！？]{0,12}(?:门|箱|柜|锁|盒|窗|栅栏)|推开.{0,8}(?:门|箱|柜)|open\s+(?:the\s+)?(?:door|chest|box|cabinet|lock|window)|close\s+(?:the\s+)?(?:door|chest|box|cabinet|window)|unlock\s+(?:the\s+)?(?:door|box|lock)|break\s+(?:the\s+)?(?:door|box|lock)|smash\s+(?:the\s+)?(?:door|box)|light\s+(?:the\s+)?(?:fire|torch)/iu],
    ['hidden-information', /搜查|搜索|寻找|调查|侦查|检查|侧耳听|偷听|门后有没有|隐藏机关|秘密|线索|跟踪|rummage|search|investigate|inspect\s+(?:the\s+)?(?:lock|door|hidden|secret|clue|mark|mechanism|compartment|trail|tracks|rune|window|carving)|listen\s+(?:at|for|behind|through)|overhear|hidden|secret|clue|track/iu],
    ['claimed-permanent-result', /我(?:已|已经|成功)(?:获得|拿到|得到|失去|完成|打开|关闭|击中|命中|造成|杀死|杀了)|已经(?:获得|拿到|得到|失去|完成|打开|关闭|击中|命中|造成|杀死)|永久|从此|已成为|已经成为|already\s+(?:obtained|got|lost|completed|opened|closed|hit|killed)|succeeded|obtained|got|lost|completed|opened|closed|hit|killed|permanent|canon/iu],
    ['important-ambiguity', /其中(?:一个|之一)|哪个目标|哪一个目标|choose\s+(?:one|a target)|which\s+(?:one|target)|not sure which/iu]
  ]);
  const CONTROLLED_CONSEQUENCE_KINDS = new Set(['item', 'item-template', 'equipment', 'resource', 'status', 'quest', 'relationship', 'location', 'area', 'object', 'world-entity']);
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
    const lastOutcome = checks.at(-1)?.outcome;

    if (checks.length && semantics.handling !== 'checked') {
      add('TurnResolution.semantics.handling', 'A resolution with checks must use checked handling.');
    }
    if (checks.length && semantics.outcome !== lastOutcome) {
      add('TurnResolution.semantics.outcome', 'The semantic outcome must match the final resolved check.');
    }
    if (semantics.handling === 'checked' && semantics.execution === 'resolved' && !checks.length) {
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
      if (checks.length || approvedOps.length) {
        add('TurnResolution', 'Clarification cannot contain checks or approved StateOps.');
      }
    }

    if (semantics.execution === 'unsupported-resolution') {
      if (rulingStatus !== 'needs-check' || semantics.handling !== 'checked' || semantics.outcome !== 'none') {
        add('TurnResolution.semantics', 'An unsupported resolution must remain a pending checked ruling with no outcome.');
      }
      if (checks.length || approvedOps.length) {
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
    if (semantics.handling === 'diegetic-blocked' && (checks.length || approvedOps.length)) {
      add('TurnResolution', 'A diegetic block cannot contain checks or approved StateOps.');
    }

    if (semantics.handling === 'narrative-only' && approvedOps.length) {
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

  function stripSpeechSegments(rawInput) {
    let rawText = String(rawInput ?? '');
    SPEECH_QUOTES.forEach(([open, close]) => {
      const escapedOpen = open.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedClose = close.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      rawText = rawText.replace(new RegExp(`${escapedOpen}[\\s\\S]*?${escapedClose}`, 'g'), ' ');
    });
    return rawText;
  }

  function normalizedReferenceText(value) {
    return String(value ?? '').normalize('NFKC').trim().toLocaleLowerCase('und');
  }

  function referenceNameMatches(rawText, name) {
    const normalizedText = normalizedReferenceText(rawText);
    const normalizedName = normalizedReferenceText(name);
    if (!normalizedText || !normalizedName || normalizedName.length < 2) return false;
    const index = normalizedText.indexOf(normalizedName);
    if (index < 0) return false;
    const latinWord = /^[\p{L}\p{N}_-]+$/u.test(normalizedName) && !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(normalizedName);
    if (!latinWord) return true;
    const before = normalizedText[index - 1] || '';
    const after = normalizedText[index + normalizedName.length] || '';
    return !/[\p{L}\p{N}_-]/u.test(before) && !/[\p{L}\p{N}_-]/u.test(after);
  }

  function consequenceEntityNames(entity) {
    return [
      entity?.name,
      entity?.displayName,
      entity?.title,
      ...(Array.isArray(entity?.names) ? entity.names : []),
      ...(Array.isArray(entity?.aliases) ? entity.aliases : [])
    ].map(normalizedReferenceText).filter(name => name.length >= 2);
  }

  function authorityReferenceCategories(rawText, intent, context = {}) {
    const entities = [
      ...(Array.isArray(context.consequenceEntities) ? context.consequenceEntities : []),
      ...Object.entries(context.authoritativeEntities || {}).map(([id, value]) => ({ id, ...(value && typeof value === 'object' ? value : {}) })),
      ...(Array.isArray(context.presentActorEntities) ? context.presentActorEntities : [])
    ];
    if (!entities.length) return { consequenceCategories: [], ambiguityCategories: [] };
    const referenced = entities.filter(entity => consequenceEntityNames(entity).some(name => referenceNameMatches(rawText, name)));
    if (!referenced.length) return { consequenceCategories: [], ambiguityCategories: [] };
    const actorId = String(intent?.actorId || 'player').trim();
    const presentActors = referenced.filter(entity => (
      String(entity?.kind || '').trim() === 'actor'
      && String(entity?.id || '').trim()
      && String(entity.id).trim() !== actorId
      && entity.present !== false
      && entity.current !== false
    ));
    if (!presentActors.length) return { consequenceCategories: [], ambiguityCategories: [] };
    const presentActorIds = new Set(presentActors.map(entity => String(entity.id).trim()));
    const controlled = referenced.find(entity => {
      const kind = String(entity?.kind || '').trim();
      const controllerId = String(
        entity?.controllerId
        || entity?.ownerId
        || entity?.holderId
        || entity?.controlledBy
        || ''
      ).trim();
      return CONTROLLED_CONSEQUENCE_KINDS.has(kind) && controllerId && presentActorIds.has(controllerId);
    });
    return controlled
      ? {
          consequenceCategories: [],
          ambiguityCategories: [`authority-reference:${String(controlled.kind).trim()}`]
        }
      : { consequenceCategories: [], ambiguityCategories: [] };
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

  function consequenceGate(input, classification, context = {}) {
    const intent = classification?.parsed?.intent || {};
    const rawText = String(intent.rawText || (typeof input === 'string' ? input : '')).trim();
    const speechHint = extractSpeechHint(rawText);
    const consequenceText = stripSpeechSegments(rawText);
    if (!classification?.parsed?.ok) {
      return {
        requiresAssessment: false,
        narrativeOnly: false,
        reason: 'clarification-required',
        diagnostics: ['consequence-gate:clarification-required'],
        consequenceCategories: [],
        ambiguityCategories: [],
        ...(speechHint ? { speechHint } : {})
      };
    }
    if (classification.deterministic) {
      return {
        requiresAssessment: false,
        narrativeOnly: false,
        reason: 'deterministic-intent',
        diagnostics: ['consequence-gate:deterministic-intent'],
        consequenceCategories: [],
        ambiguityCategories: [],
        ...(speechHint ? { speechHint } : {})
      };
    }

    const categories = [];
    if (intent.kind && intent.kind !== 'free-action'
      && (intent.kind !== 'interact' || intent.parameters?.consequential === true)) {
      categories.push(`intent:${intent.kind}`);
    }
    if (intent.parameters?.consequential === true) categories.push('explicit-consequence');
    CONSEQUENCE_GATE_RULES.forEach(([category, pattern]) => {
      if (pattern.test(consequenceText)) categories.push(category);
    });
    const authorityReferences = authorityReferenceCategories(consequenceText, intent, context);
    const uniqueCategories = [...new Set(categories)];
    const ambiguityCategories = [...new Set(authorityReferences.ambiguityCategories || [])];
    const requiresAssessment = uniqueCategories.length > 0 || ambiguityCategories.length > 0;
    const reason = uniqueCategories.length
      ? `authoritative-consequence:${uniqueCategories[0]}`
      : ambiguityCategories.length
        ? 'semantic-ambiguity'
        : 'ordinary-expression';
    return {
      requiresAssessment,
      narrativeOnly: !requiresAssessment,
      reason,
      diagnostics: [`consequence-gate:${reason}`],
      consequenceCategories: uniqueCategories.slice(0, 4),
      ambiguityCategories: ambiguityCategories.slice(0, 4),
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

  function resolveCombatDamagePolicy({ outcome, current, max, ability, item, abilityDamage, itemDamage, healthMax, currentHealth } = {}) {
    if (!DAMAGE_OUTCOMES.has(outcome)) return { amount: 0, source: null, baseDamage: null };
    const resolvedCurrent = current === undefined ? currentHealth : current;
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
    const rawDamage = Math.max(1, DAMAGE_FACTORS[outcome].round(baseDamage));
    const available = Number.isFinite(resolvedCurrent) ? Math.max(0, Math.floor(resolvedCurrent)) : 0;
    const amount = Math.min(rawDamage, available);
    return {
      amount: Number.isInteger(amount) ? amount : Math.floor(amount),
      source,
      baseDamage,
      abilityDamage: abilityDescriptor,
      itemDamage: itemDescriptor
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
    if (targetId === 'player' || targetId === String(session.player.id || '')) return { target: null, code: 'combat-target-player' };
    const target = session.actorInstances.find(actor => actor.instanceId === targetId);
    return target ? { target, targetId } : { target: null, code: 'combat-target-unresolved' };
  }

  function boundSource(session, refs, collection, kind) {
    const ids = [...new Set((Array.isArray(refs) ? refs : []).map(assessmentRefId).filter(Boolean))];
    if (!ids.length) return { source: null, code: null };
    if (ids.length > 1) return { source: null, code: `combat-${kind}-ambiguous` };
    const source = collection.find(entry => String(entry?.id || entry?.stackId || '') === ids[0]);
    return source ? { source, sourceRef: ids[0], code: null } : { source: null, code: `combat-${kind}-unresolved` };
  }

  function combatDamageOps(session, intent, assessment, checks, transactionId, reason) {
    const check = Array.isArray(checks) ? checks.at(-1) : null;
    const attackerId = String(intent?.actorId || '').trim();
    if (
      String(intent?.kind || '') !== 'attack'
      || !['player', String(session.player.id || '')].includes(attackerId)
      || String(assessment?.normalizedIntent?.action || assessment?.checkSpec?.kind || '') !== 'attack'
      || !Array.isArray(checks)
      || checks.length !== 1
      || !check
      || check.kind !== 'attack'
      || check.actorId !== attackerId
      || !DAMAGE_OUTCOMES.has(check.outcome)
    ) return { ops: [], diagnostics: [] };

    const targetBinding = boundAttackTarget(session, assessment);
    if (!targetBinding.target) return {
      ops: [],
      diagnostics: [{ policy: 'combat-damage', code: targetBinding.code }]
    };
    const healthResources = Array.isArray(targetBinding.target.resources)
      ? targetBinding.target.resources.filter(resource => resource?.resourceRole === 'health')
      : [];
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

    const abilityBinding = boundSource(session, assessment?.abilityRefs, session.player.abilities || [], 'ability');
    const itemBinding = boundSource(session, assessment?.itemRefs, session.player.inventory || [], 'item');
    const diagnostics = [];
    for (const [kind, descriptor, binding] of [
      ['ability', readExplicitDamage(abilityBinding.source), abilityBinding],
      ['item', readExplicitDamage(itemBinding.source), itemBinding]
    ]) {
      if (descriptor.status === 'unsupported') diagnostics.push({ policy: 'combat-damage', code: 'combat-damage-unsupported', source: kind, ...(binding.sourceRef ? { sourceRef: binding.sourceRef } : {}) });
      if (binding.code) diagnostics.push({ policy: 'combat-damage', code: binding.code });
    }
    if (abilityBinding.code || itemBinding.code) return { ops: [], diagnostics };
    const policy = resolveCombatDamagePolicy({
      outcome: check.outcome,
      current: health.current,
      max: health.max,
      ability: abilityBinding.source,
      item: itemBinding.source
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
    const explicitBinding = policy.source?.kind === 'ability' ? abilityBinding : policy.source?.kind === 'item' ? itemBinding : null;
    const evidenceRefs = [...new Set([
      ...((assessment.authoritativeEvidence || []).map(evidence => String(evidence?.sourceRef || evidence?.id || evidence?.ref || '').trim()).filter(Boolean)),
      targetBinding.targetId,
      ...(explicitBinding?.sourceRef ? [explicitBinding.sourceRef] : []),
      check.checkId
    ])];
    const fields = {
      attackerId,
      targetActorId: targetBinding.targetId,
      resourceId: health.id,
      amount: policy.amount,
      checkId: check.checkId,
      outcome: check.outcome,
      ...(explicitBinding?.sourceRef ? { sourceRef: explicitBinding.sourceRef } : {})
    };
    return {
      ops: [envelope(`${transactionId}:damage`, 'combat.damage', fields, reason || `Apply deterministic combat damage for the resolved ${check.outcome} attack.`, evidenceRefs)],
      diagnostics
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


  const GENERIC_RISK_DC = Object.freeze({ low: 8, moderate: 12, high: 16, extreme: 20 });

  function localCheckStat(session, requestedId, action, policy = {}) {
    const stats = [...(session.player.skills || []), ...(session.player.attributes || [])];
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

  function genericCheckAuthority(session, assessment, authority, context, action) {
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
    const actorPresent = target.kind !== 'actor' || (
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
    const skillId = localCheckStat(session, candidate.skillId, action, policy);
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
    return {
      originalAction: String(intent?.rawText || ''),
      normalizedIntent: clone(assessment?.normalizedIntent || {
        action: String(intent?.kind || 'free-action'),
        execution: 'execute',
        targetIds: clone(intent?.targetIds || [])
      }),
      confirmedFacts: [...new Set((assessment?.satisfiedFacts || []).map(String).filter(Boolean))],
      unsupportedClaims: [...new Set((assessment?.missingFacts || []).map(String).filter(Boolean))],
      allowedNarrativeScope: [...new Set((assessment?.allowedOutcomeScope || ['describe the action within confirmed scene facts']).map(String).filter(Boolean))],
      forbiddenAuthoritativeOutcomes: normalizeForbiddenOutcomeClaims(assessment?.forbiddenOutcomeClaims || ['invented state change'])
    };
  }

  function unresolvedActionScope(intent) {
    return {
      originalAction: String(intent?.rawText || ''),
      normalizedIntent: {
        action: String(intent?.kind || 'free-action'),
        execution: 'attempt',
        targetIds: clone(intent?.targetIds || [])
      },
      confirmedFacts: [],
      unsupportedClaims: ['action-assessment-unavailable'],
      allowedNarrativeScope: [
        'describe only the attempt, preparation, visible intent, or current obstacle without asserting a result'
      ],
      forbiddenAuthoritativeOutcomes: [...unresolvedActionForbiddenOutcomes]
    };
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
    assessment.authoritativeEvidence = (assessment.authoritativeEvidence || []).map(resolveRef);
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
    return assessment;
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

    const assessment = resolveTurnLocalAssessmentRefs(value, context.turnLocalBindings);
    const authority = authorityIndex(session, intent, context);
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
    const requestedCheckTargetId = String(assessment.checkSpec?.targetId || '').trim();
    const unknownRefs = [];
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
      if (id && entry?.kind === 'ability') return true;
      if (id) unknownRefs.push(id);
      return false;
    });
    if (!hasRequestedAbilityRefs) delete assessment.abilityRefs;
    const requestedStat = authority.get(requestedSkillId);
    const ownedStatCandidate = requestedSkillId && ['skill', 'attribute'].includes(requestedStat?.kind)
      ? requestedSkillId
      : '';
    if (requestedSkillId && !ownedStatCandidate) unknownRefs.push(requestedSkillId);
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
    const normalizedAction = String(assessment.normalizedIntent?.action || assessment.checkSpec?.kind || intent?.kind || '').trim();
    const mutatingActionKinds = new Set([
      'attack', 'hazardous-movement', 'climb', 'jump', 'sneak', 'escape',
      'deceive', 'cheat', 'intimidate', 'persuade', 'throw', 'force-item-use',
      ...(context.mutatingActionKinds || []).map(String)
    ]);
    if (candidateStatus === 'check-required') mutatingActionKinds.add(normalizedAction);
    const requiredTargetKinds = normalizedAction === 'attack' ? ['actor'] : [];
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
          message: `${normalizedAction} requires an explicit authoritative target binding.`
        }]
      };
    }
    const requestedActorTargetIds = uniqueIds(assessment.targetRefs)
      .filter(id => authority.get(id)?.kind === 'actor');
    const targetDiagnostics = [];
    if (normalizedAction === 'attack' && requestedActorTargetIds.length > 1) {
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
      assessment.allowedOutcomeScope = [...new Set([
        ...assessment.allowedOutcomeScope,
        `describe the attempted multi-target action while applying formal effects only to ${effectiveTargetId}`
      ])];
      assessment.forbiddenOutcomeClaims = [...new Set([
        ...assessment.forbiddenOutcomeClaims,
        'damage, status, resource, or mortality effects on unselected requested targets'
      ])];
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
    const consequentialTarget = assessment.targetRefs
      .map(ref => authority.get(String(ref?.id || ref?.sourceRef || '').trim()))
      .find(entry => entry?.kind === 'actor' && entry.id !== session.player.id);
    let worldObstacle = null;

    if (candidateTarget?.kind === 'actor' && candidateTarget.id !== session.player.id) {
      const actor = candidateTarget.value;
      if (
        actor.presence !== 'present'
        || (actor.locationId && actor.locationId !== currentLocationId)
        || (actor.areaId && actor.areaId !== currentAreaId)
        || actor.capabilities?.canRespond === false
      ) worldObstacle = 'The intended target is not present and able to respond here.';
    } else if (candidateTarget?.value?.reachable === false) {
      worldObstacle = 'The intended target cannot be reached from the current scene.';
    } else if (candidateTargetId && inventoryActions.has(normalizedAction) && !candidateTarget && !itemEntry) {
      worldObstacle = 'The requested item is not in the player\'s authoritative inventory.';
    } else if (
      candidateTargetId
      && Array.isArray(context.reachableTargetIds)
      && !context.reachableTargetIds.map(String).includes(candidateTargetId)
    ) {
      worldObstacle = 'The intended target cannot be reached from the current scene.';
    } else if (
      candidateTargetId
      && normalizedAction === 'interact'
      && Array.isArray(context.interactableIds)
      && !context.interactableIds.map(String).includes(candidateTargetId)
    ) {
      worldObstacle = 'The intended target cannot be reached or used here.';
    }
    const itemIsEquipped = itemEntry?.kind === 'item'
      && (session.player.equipment || []).some(entry => String(entry.stackId) === itemEntry.id);
    let preparatoryOps = [];
    if (!worldObstacle && normalizedAction === 'attack' && itemEntry?.kind === 'item' && !itemIsEquipped) {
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

    const forbiddenActions = (session.player.statuses || []).flatMap(status =>
      Array.isArray(status?.data?.forbiddenActions) ? status.data.forbiddenActions.map(String) : []
    );
    if (!worldObstacle && forbiddenActions.includes(normalizedAction)) {
      worldObstacle = 'A current authoritative status prevents this action.';
    }

    const constrainToNarrative = reason => {
      assessment.status = 'allowed';
      delete assessment.checkSpec;
      assessment.allowedOutcomeScope = [...new Set([
        ...assessment.allowedOutcomeScope,
        'describe the attempt within confirmed scene facts without asserting an authoritative result'
      ])];
      assessment.forbiddenOutcomeClaims = [...new Set([
        ...assessment.forbiddenOutcomeClaims,
        'unverified prerequisite',
        'unvalidated check result',
        'successful execution',
        'confirmed hit',
        'damage',
        'wound',
        'death',
        'inventory change',
        'resource change',
        'status change',
        'location change',
        'relationship change',
        'other permanent state change'
      ])];
      assessment.reason = reason;
      return { ok: true, assessment, checkRule: null, diagnostics: targetDiagnostics };
    };

    if (worldObstacle) {
      assessment.status = 'blocked';
      delete assessment.checkSpec;
      assessment.allowedOutcomeScope = ['describe the immediate in-world obstacle'];
      assessment.forbiddenOutcomeClaims = [...new Set([...assessment.forbiddenOutcomeClaims, 'successful execution', 'damage', 'death', 'state change'])];
      assessment.reason = worldObstacle;
      return { ok: true, assessment, checkRule: null, diagnostics: targetDiagnostics };
    }
    if (missing.length) {
      return constrainToNarrative('Current authoritative facts do not resolve the target or prerequisite; narration may continue without a lasting result.');
    }
    assessment.status = 'allowed';
    assessment.checkSpec = {
      ...(requestedRuleId ? { ruleId: requestedRuleId } : {}),
      ...(authoritativeCheckTargetId ? { targetId: authoritativeCheckTargetId } : {}),
      ...(ownedStatCandidate ? { skillId: ownedStatCandidate } : {})
    };
    if (!Object.keys(assessment.checkSpec).length) delete assessment.checkSpec;
    if (candidateStatus === 'blocked') {
      assessment.reason = 'No program-verifiable world obstacle supports the proposed block; narration may continue without a lasting result.';
    }

    if (normalizedAction === 'use-item' && itemEntry?.kind === 'item' && !consequentialTarget) {
      const itemRule = context.itemRules?.[itemEntry.value.itemTemplateId] || context.itemRules?.[itemEntry.id];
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
    if (normalizedAction === 'equip' && itemEntry?.kind === 'item' && !consequentialTarget) {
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
    if (assessment.status === 'automatic') {
      const automaticRule = context.automaticRules?.[assessment.normalizedIntent?.ruleId];
      if (automaticRule) return { ok: true, assessment, checkRule: null, automaticRule: clone(automaticRule) };
      assessment.status = mutatingActionKinds.has(normalizedAction) ? 'check-required' : 'allowed';
      assessment.forbiddenOutcomeClaims = [...new Set([...assessment.forbiddenOutcomeClaims, 'automatic state change'])];
      if (assessment.status === 'allowed') {
        delete assessment.checkSpec;
        assessment.reason = 'The action can continue as narration within the confirmed scene facts.';
        return { ok: true, assessment, checkRule: null, automaticRule: null };
      }
    }
    if (assessment.status === 'allowed' && mutatingActionKinds.has(normalizedAction)) {
      assessment.status = 'check-required';
      assessment.forbiddenOutcomeClaims = [...new Set([...assessment.forbiddenOutcomeClaims, 'direct result', 'damage', 'death', 'state change'])];
    }
    if (assessment.status !== 'check-required') return { ok: true, assessment, checkRule: null };

    const candidate = assessment.checkSpec || {};
    const fallbackTargetId = currentAreaId || currentLocationId || '';
    const targetId = String(candidate.targetId || assessment.normalizedIntent?.targetId || assessment.targetRefs[0]?.id || fallbackTargetId).trim();
    const target = authority.get(targetId);
    const explicitGeneric = candidate.skillId
      ? genericCheckAuthority(session, assessment, authority, context, normalizedAction)
      : null;
    let rule = explicitGeneric?.rule;
    if (!rule) rule = context.checkRules?.[candidate.ruleId] || context.checkRules?.[targetId] || context.checkRules?.[normalizedAction];
    if (!rule && normalizedAction === 'attack' && target?.kind === 'actor') rule = target.value?.combat?.checkRule;
    const generic = rule ? null : genericCheckAuthority(session, assessment, authority, context, normalizedAction);
    if (!rule) rule = generic?.rule;
    const targetKindAllowed = normalizedAction !== 'attack' || target?.kind === 'actor';
    if (!target || !targetKindAllowed || !rule) {
      return constrainToNarrative('Current authority cannot establish a supported local check; narration may continue without a lasting result.');
    }
    const skillId = String(rule?.skillId || '').trim();
    const knownStat = [...(session.player.skills || []), ...(session.player.attributes || [])].some(stat => stat.id === skillId);
    const locallyAllowedUntrained = Boolean(context.genericCheckPolicy?.allowUntrained)
      && skillId === String(context.genericCheckPolicy?.defaultSkillId || '').trim();
    if (!rule || !skillId || (!knownStat && !locallyAllowedUntrained) || !Number.isFinite(Number(rule.difficulty))) {
      return constrainToNarrative('The action can continue as narration within the confirmed scene facts.');
    }
    assessment.status = 'check-required';
    assessment.checkSpec = {
      ruleId: String(rule.id || targetId || normalizedAction),
      kind: String(rule.kind || candidate.kind || 'simple-check'),
      targetId,
      skillId,
      difficulty: Number(rule.difficulty)
    };
    assessment.allowedOutcomeScope = [...new Set([
      ...assessment.allowedOutcomeScope,
      'describe the immediate locally resolved check outcome without asserting permanent state'
    ])];
    assessment.forbiddenOutcomeClaims = [...new Set([...assessment.forbiddenOutcomeClaims, 'outcome beyond the resolved check', 'unauthorized state change'])];
    assessment.reason = 'A locally resolved check is required before narrating the outcome.';
    return { ok: true, assessment, checkRule: clone(rule), preparatoryOps, diagnostics: targetDiagnostics };
  }

  function checkedOutcomeBoundary(session, assessment, checks, approvedOps) {
    const action = String(assessment?.normalizedIntent?.action || assessment?.checkSpec?.kind || '').trim();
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
    const canonFactAuthorized = approvedOps.some(op => ['fact.assert', 'fact.retract'].includes(op.kind));
    const outcome = String(checks.at(-1)?.outcome || '');
    return [
      ...(action === 'attack' && ['failure', 'critical-failure'].includes(outcome) ? ['successful execution', 'confirmed hit'] : []),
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
      const variantEffects = variants.map(item => item?.effects).filter(Array.isArray);
      const distinctEffects = [...new Set(variantEffects.map(value => JSON.stringify(value)))];
      const effects = Array.isArray(stack.data?.effects)
        ? stack.data.effects
        : distinctEffects.length === 1 ? variantEffects[0] : [];
      return effects.map(effect => ({ ...clone(effect), slotId: entry.slotId, stackId: entry.stackId, itemName: stack.name }));
    });
  }

  function checkModifier(session, actorId, skillId, effects = equippedEffects(session)) {
    const owner = actorId === session.player.id || actorId === 'player'
      ? session.player
      : session.actorInstances.find(actor => actor.instanceId === actorId);
    const skill = owner?.skills?.find(entry => entry.id === skillId);
    const attribute = owner?.attributes?.find(entry => entry.id === skillId);
    const base = Number(skill?.modifier ?? attribute?.value ?? attribute?.modifier ?? 0) || 0;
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
    let preparatoryOps = [];
    let actionScopeOverride = null;
    let actionAssessment = context.actionAssessment || null;
    let authoritativeAssessment = null;
    let actionAssessmentRecoveryUsed = false;
    let actionAssessmentFailureCode = String(context.actionAssessmentFailureCode || 'action-assessment-unavailable');
    if (actionAssessment) {
      authoritativeAssessment = validateAuthoritativeActionAssessment(session, intent, actionAssessment, context);
      if (!authoritativeAssessment.ok) {
        if (authoritativeAssessment.recoverable !== true) {
          const error = new Error('ActionAssessment contains unsafe internal contract corruption.');
          error.code = authoritativeAssessment.code;
          error.validation = authoritativeAssessment.errors;
          throw error;
        }
        actionAssessmentFailureCode = authoritativeAssessment.code;
        actionAssessment = null;
        actionAssessmentRecoveryUsed = true;
        diagnostics.push({
          policy: 'action-assessment-recovery',
          code: 'action-assessment-recovered',
          cause: authoritativeAssessment.code
        });
      }
    }

    if ((session.player.statuses || []).some(entry => entry?.id === 'dead')) {
      status = 'blocked';
      reason = 'The player is dead and cannot perform consequential gameplay actions.';
      extraForbiddenFacts = ['successful execution', 'permanent state change'];
      diagnostics.push({ policy: 'player-mortality', code: 'player-dead-action-blocked' });
    } else if (!parsed.ok) {
      status = 'needs-clarification';
      reason = parsed.empty ? 'A player action is required.' : 'The action kind or target is unclear.';
    } else if ((context.actionAssessmentRequired || actionAssessmentRecoveryUsed) && !actionAssessment) {
      status = 'allowed';
      reason = 'The submitted action remains an unresolved attempt; no authoritative result is confirmed.';
      actionScopeOverride = unresolvedActionScope(intent);
      extraForbiddenFacts = [...unresolvedActionForbiddenOutcomes];
      diagnostics.push({
        policy: 'action-assessment-unavailable',
        code: actionAssessmentFailureCode
      });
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
      preparatoryOps = Array.isArray(validated.preparatoryOps) ? validated.preparatoryOps : [];
      status = assessment.status === 'check-required' ? 'needs-check' : assessment.status === 'clarification-required' ? 'needs-clarification' : assessment.status === 'automatic' ? 'allowed' : assessment.status;
      reason = assessment.reason;
      diagnostics.push({ policy: 'action-assessment', assessment });
      diagnostics.push(...(validated.diagnostics || []));
      extraForbiddenFacts = assessment.forbiddenOutcomeClaims;
      if (assessment.status === 'automatic' && validated.automaticRule) {
        if (validated.automaticRule.kind === 'use-item') {
          const stack = session.player.inventory.find(item => item.stackId === validated.automaticRule.stackId);
          const rule = validated.automaticRule.itemRule;
          const resource = findResource(session, intent.actorId, rule.resourceId);
          if (!stack) { status = 'blocked'; reason = 'The requested item is not in the player\'s inventory.'; }
          else if (!resource) { status = 'blocked'; reason = 'The item cannot be used because its required reserve is unavailable.'; }
          else if (rule.delta > 0 && typeof resource.max === 'number' && resource.current >= resource.max) {
            status = 'blocked'; reason = `${resource.name || 'That reserve'} is already full.`;
          } else {
            const effect = Math.sign(rule.delta) * Math.max(1, Math.round(Math.abs(rule.delta) / intensity.pressure));
            reason = `Use ${stack.name} and apply only its confirmed effect.`;
            approvedOps = [
              envelope(`${transactionId}:effect`, 'resource.adjust', { actorId: intent.actorId, resourceId: rule.resourceId, delta: effect, clamp: rule.delta > 0 }, reason),
              envelope(`${transactionId}:consume`, 'inventory.adjust', { actorId: intent.actorId, itemTemplateId: stack.itemTemplateId, stackId: stack.stackId, quantityDelta: -(rule.consumeQuantity || 1) }, reason)
            ];
          }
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
        } else {
          approvedOps = (validated.automaticRule.ops || []).map((op, index) => envelope(
            `${transactionId}:automatic:${index + 1}`,
            op.kind,
            clone(op.fields || {}),
            assessment.reason,
            assessment.authoritativeEvidence.map(evidence => String(evidence.sourceRef || evidence.id || '')).filter(Boolean)
          ));
        }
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
          checks = [{ checkId: `${transactionId}:check`, kind: assessment.checkSpec.kind, actorId: intent.actorId, targetId: assessment.checkSpec.targetId, skillId, difficulty, seed: String(context.seed), roll, total, outcome }];
          status = outcome === 'partial' ? 'partial' : outcome.includes('success') ? 'allowed' : 'blocked';
          reason = `The attempted action resolves as ${outcome}; the narration must show that outcome.`;
          const outcomeOps = validated.checkRule.outcomeOps?.[outcome];
          if (Array.isArray(outcomeOps)) {
            const targetId = String(assessment.checkSpec?.targetId || assessment.normalizedIntent?.targetId || assessment.targetRefs?.[0]?.id || '').trim();
            const filteredOutcomeOps = intent.kind === 'attack'
              ? outcomeOps.filter(op => !(
                op.kind === 'combat.damage'
                || (op.kind === 'resource.adjust' && String(op.fields?.actorId || '').trim() === targetId && Number(op.fields?.delta) < 0)
              ))
              : outcomeOps;
            approvedOps = filteredOutcomeOps.map((op, index) => envelope(`${transactionId}:check:${index + 1}`, op.kind, clone(op.fields || {}), reason, assessment.authoritativeEvidence.map(evidence => String(evidence.sourceRef || evidence.id || '')).filter(Boolean)));
          }
        }
      }
    } else if (intent.kind === 'use-item') {
      const itemId = intent.targetIds[0];
      const stack = session.player.inventory.find(item => item.itemTemplateId === itemId || item.stackId === itemId);
      const rule = context.itemRules?.[itemId] || context.itemRules?.[stack?.itemTemplateId];
      if (!itemId) { status = 'needs-clarification'; reason = 'Choose an item to use.'; }
      else if (!stack) { status = 'blocked'; reason = 'The requested item is not in the player\'s inventory.'; }
      else if (!rule) { status = 'blocked'; reason = 'The requested item has no usable effect in the current situation.'; }
      else {
        const resource = findResource(session, intent.actorId, rule.resourceId);
        if (!resource) { status = 'blocked'; reason = 'The item cannot be used because its required reserve is unavailable.'; }
        else if (rule.delta > 0 && typeof resource.max === 'number' && resource.current >= resource.max) { status = 'blocked'; reason = `${resource.name || 'That reserve'} is already full.`; }
        else {
          const effect = Math.sign(rule.delta) * Math.max(1, Math.round(Math.abs(rule.delta) / intensity.pressure));
          approvedOps = [
            envelope(`${transactionId}:effect`, 'resource.adjust', { actorId: intent.actorId, resourceId: rule.resourceId, delta: effect, clamp: rule.delta > 0 }, reason),
            envelope(`${transactionId}:consume`, 'inventory.adjust', { actorId: intent.actorId, itemTemplateId: stack.itemTemplateId, stackId: stack.stackId, quantityDelta: -(rule.consumeQuantity || 1) }, reason)
          ];
          reason = `Use ${stack.name} and apply only its confirmed effect.`;
          approvedOps.forEach(op => { op.reason = reason; });
        }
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
    if (resolvedAssessment) {
      resolvedAssessment.forbiddenOutcomeClaims = normalizeForbiddenOutcomeClaims(resolvedAssessment.forbiddenOutcomeClaims);
    }
    extraForbiddenFacts = normalizeForbiddenOutcomeClaims(extraForbiddenFacts);
    const combatDamage = combatDamageOps(session, intent, resolvedAssessment, checks, transactionId, reason);
    diagnostics.push(...combatDamage.diagnostics);
    approvedOps.push(...combatDamage.ops);
    if (combatDamage.ops.length && resolvedAssessment) {
      resolvedAssessment.forbiddenOutcomeClaims = normalizeForbiddenOutcomeClaims(resolvedAssessment.forbiddenOutcomeClaims.filter(claim => claim !== 'damage'));
      extraForbiddenFacts = normalizeForbiddenOutcomeClaims(extraForbiddenFacts.filter(claim => claim !== 'damage'));
    }
    approvedOps = [...preparatoryOps, ...approvedOps];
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
    const checkedBoundary = checkedOutcomeBoundary(session, resolvedAssessment, checks, approvedOps);
    extraForbiddenFacts = [...new Set([...extraForbiddenFacts, ...checkedBoundary])];
    const semantics = inferResolutionSemantics(status, checks, approvedOps, intent);
    const ruling = projectCompatibilityRuling(semantics, reason);
    const outcomeForbiddenFacts = semantics.outcome === 'failure' || semantics.outcome === 'critical-failure'
      ? ['The attempted action succeeds.', 'The check is described as a success.']
      : semantics.outcome === 'partial' ? ['The action succeeds without its ruled cost or complication.'] : [];
    const actionScope = actionScopeOverride || buildActionScope(intent, resolvedAssessment);
    actionScope.forbiddenAuthoritativeOutcomes = normalizeForbiddenOutcomeClaims([
      ...actionScope.forbiddenAuthoritativeOutcomes,
      ...checkedBoundary
    ]);
    const resolution = normalizeTurnResolution({
      contractVersion: 2, transactionId, baseRevision: session.revision,
      turn: Number.isInteger(context.turn) ? context.turn : Math.max(0, ...session.narrative.records.map(record => Number(record.turn) || 0)) + 1,
      intent, ruling, semantics, actionScope, checks, approvedOps, narrativeContract: narrative(session, ruling.status, reason, opIds, diagnostics, [...extraForbiddenFacts, ...outcomeForbiddenFacts]), settlementPreview,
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
    sceneEventSchema = clone(next.sceneEventSchema);
    actionAssessmentSchema = clone(next.actionAssessmentSchema || actionAssessmentSchema);
  }

  function validateActionAssessment(value) {
    return contracts.validateSchema(actionAssessmentSchema, value);
  }

  return Object.freeze({
    INTENSITY,
    classifyRawInput,
    checkModifier,
    consequenceGate,
    equippedEffects,
    extractSpeechHint,
    installRuleResolverSchemas,
    inferResolutionSemantics,
    isDeterministicIntent,
    normalizeTurnResolution,
    normalizeForbiddenOutcomeClaims,
    projectCompatibilityRuling,
    requiresActionAssessment,
    parseTurnIntent,
    resolveCombatDamagePolicy,
    resolveTurn,
    seededRoll,
    validateActionAssessment,
    validateAuthoritativeActionAssessment,
    validateTurnResolution
  });
});
