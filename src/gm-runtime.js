(function attachGmRuntime(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./runtime/contract-runtime.js') : root?.TextAdventureContracts,
    typeof module === 'object' && module.exports ? require('./runtime/rule-resolver.js') : root?.TextAdventureRuleResolver,
    typeof module === 'object' && module.exports ? require('./runtime/story-start-compiler.js') : root?.TextAdventureStoryStartCompiler,
    typeof module === 'object' && module.exports ? require('./runtime/context-builder.js') : root?.TextAdventureContextBuilder,
    typeof module === 'object' && module.exports ? require('./runtime/state-reducer.js') : root?.TextAdventureStateReducer,
    typeof module === 'object' && module.exports ? require('./runtime/mortality-planner.js') : root?.TextAdventureMortalityPlanner,
    typeof module === 'object' && module.exports ? require('./runtime/session-v2.js') : root?.TextAdventureSessionV2,
    typeof module === 'object' && module.exports ? require('./runtime/settlement-projector.js') : root?.TextAdventureSettlementProjector,
    typeof module === 'object' && module.exports ? require('./runtime/ai-task-registry.js') : root?.TextAdventureAiTasks,
    typeof module === 'object' && module.exports ? require('./runtime/narrative-draft-contract.js') : root?.TextAdventureNarrativeDraftContract,
    typeof module === 'object' && module.exports ? require('./runtime/opening-quality-policy.js') : root?.TextAdventureOpeningQualityPolicy,
    typeof module === 'object' && module.exports ? require('./runtime/opening-plan.js') : root?.TextAdventureOpeningPlan,
    typeof module === 'object' && module.exports ? require('./runtime/trigger-runtime.js') : root?.TextAdventureTriggerRuntime,
    typeof module === 'object' && module.exports ? require('./runtime/npc-turn-planner.js') : root?.TextAdventureNpcTurnPlanner,
    typeof module === 'object' && module.exports ? require('./runtime/living-world-runtime.js') : root?.TextAdventureLivingWorld,
    typeof module === 'object' && module.exports ? require('./runtime/resource-authority.js') : root?.TextAdventureResourceAuthority,
    typeof module === 'object' && module.exports ? require('./runtime/status-lifecycle.js') : root?.TextAdventureStatusLifecycle,
    typeof module === 'object' && module.exports ? require('./runtime/dm-runtime.js') : root?.TextAdventureDmRuntime,
    typeof module === 'object' && module.exports ? require('./runtime/history-runtime.js') : root?.TextAdventureHistoryRuntime,
    typeof module === 'object' && module.exports ? require('./runtime/encounter-runtime.js') : root?.TextAdventureEncounterRuntime
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureGM = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createGmRuntime(contracts, ruleResolver, storyStartCompiler, contextBuilder, stateReducer, mortalityPlanner, sessionV2, settlementProjector, aiTaskRuntime, narrativeDraftContract, openingQualityPolicy, openingPlanRuntime, triggerRuntime, npcTurnPlanner, livingWorldRuntime, resourceAuthority, statusLifecycle, dmRuntime, historyRuntime, encounterRuntime) {
  'use strict';

  const locationHistory = settlementProjector;

  const CONTRACT_VERSION = 1;
  const MAX_AUDIT_RECORDS = 80;
  const MAJOR_EVENT_CATEGORIES = new Set(['adventure', 'quest', 'relationship', 'world', 'discovery', 'danger']);
  const MAJOR_EVENT_SUBTYPES = new Set(['adventure-start', 'quest-completed', 'relationship-shift', 'world-change', 'discovery', 'danger-escalation']);
  const majorEventSchema = typeof module === 'object' && module.exports ? require('../schemas/runtime-v2/major-event.schema.json') : globalThis?.TextAdventureRuntimeSchemas?.majorEvent;
  const resolveEffectiveAiTask = aiTaskRuntime?.resolveEffectiveAiTask;

  function text(value, fallback = '') {
    const normalized = String(value ?? '').trim();
    return normalized || fallback;
  }
  const deterministicAttemptId = (transactionId, index = 0) => `${text(transactionId)}:attempt:${index + 1}`;

  function list(value) {
    return Array.isArray(value) ? value.filter(entry => entry !== null && entry !== undefined) : [];
  }

  function clone(value) {
    if (typeof structuredClone === 'function') return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  function diagnosticCode(value, fallback = '') {
    const normalized = text(value)
      .normalize('NFKC')
      .toLocaleLowerCase('en')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return normalized || fallback;
  }

  function generationUsage(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const number = (...keys) => {
      const selected = keys.map(key => Number(value[key])).find(Number.isFinite);
      return selected === undefined ? null : selected;
    };
    const usage = {
      promptTokens: number('promptTokens', 'prompt_tokens', 'input_tokens'),
      completionTokens: number('completionTokens', 'completion_tokens', 'output_tokens'),
      totalTokens: number('totalTokens', 'total_tokens')
    };
    return Object.values(usage).some(Number.isFinite) ? usage : null;
  }

  function generationValidationCode(attempt) {
    if (attempt?.errorCode) return diagnosticCode(attempt.errorCode);
    if (attempt?.parseError) return 'response-json-parse-failed';
    const message = text(attempt?.validationError || list(attempt?.validationErrors)[0]);
    if (!message) return null;
    if (/requires at least one block|must be an object|missing or duplicate ID|invalid type|has no text|must declare characterActions|requires speakerId|requires explicit sceneChanges/i.test(message)) {
      return 'narrative-structure-invalid';
    }
    return 'hard-narrative-validation-failed';
  }

  function numericDiagnostics(value, depth = 0) {
    if (depth > 4 || !value || typeof value !== 'object' || Array.isArray(value)) return null;
    const entries = Object.entries(value).flatMap(([key, entry]) => {
      if (Number.isFinite(Number(entry))) return [[key, Number(entry)]];
      const nested = numericDiagnostics(entry, depth + 1);
      return nested && Object.keys(nested).length ? [[key, nested]] : [];
    });
    return entries.length ? Object.fromEntries(entries) : null;
  }

  function numericPromptCompositionDiagnostics(value) {
    const numeric = numericDiagnostics(value) || {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return Object.keys(numeric).length ? numeric : null;
    const allowedTopLevel = new Set([
      'totalSerializedCharacters', 'internalBriefCharacters', 'envelopeCharacters', 'systemCharacters', 'userCharacters',
      'estimatedInputTokens', 'selectedTaskModulesCount', 'omittedTaskModulesCount', 'retainedUnknownTaskModulesCount',
      'dedupedTaskModulesCount', 'dedupedCharacters', 'budgetExceeded', 'budgetExceededComponentsCount', 'components'
    ]);
    const allowedComponents = new Set([
      'task', 'before', 'playerIntent', 'resolvedResult', 'after', 'actors', 'memory', 'guidance', 'authority', 'outputSpec',
      'normalizedDraft', 'validationError', 'aiTask', 'worldInstructions', 'continuity', 'sceneAuthority', 'memoryContext',
      'characters', 'rulesContext', 'actionAuthority', 'narrativeDraftContract'
    ]);
    for (const key of Object.keys(numeric)) {
      if (!allowedTopLevel.has(key)) delete numeric[key];
    }
    if (numeric.components && typeof numeric.components === 'object' && !Array.isArray(numeric.components)) {
      for (const key of Object.keys(numeric.components)) {
        if (!allowedComponents.has(key)) delete numeric.components[key];
      }
      if (!Object.keys(numeric.components).length) delete numeric.components;
    }
    for (const key of ['selectedTaskModules', 'omittedTaskModules', 'retainedUnknownTaskModules', 'dedupedTaskModules', 'budgetExceededComponents']) {
      if (Array.isArray(value[key])) {
        delete numeric[key];
        numeric[`${key}Count`] = value[key].length;
      }
    }
    return Object.keys(numeric).length ? numeric : null;
  }

  function generationDiagnostics(result) {
    const rawAttempts = list(result?.generationAttempts);
    const hasDiagnostics = rawAttempts.length
      || ['narrativeGenerationOk', 'repairTriggered', 'fallbackUsed', 'fallbackReason', 'authorityBlockedCodes']
        .some(key => Object.hasOwn(result || {}, key));
    if (!hasDiagnostics) return null;
    const attempts = rawAttempts.map(attempt => {
      const errorCode = generationValidationCode(attempt);
      const requestCompleted = typeof attempt?.result?.requestCompleted === 'boolean'
        ? attempt.result.requestCompleted
        : !attempt?.invocationError;
      const parsed = typeof attempt?.result?.parsed === 'boolean'
        ? attempt.result.parsed
        : requestCompleted && !attempt?.parseError;
      const structurallyValid = typeof attempt?.result?.structurallyValid === 'boolean'
        ? attempt.result.structurallyValid
        : parsed && errorCode !== 'narrative-structure-invalid';
      const hardValidationPassed = typeof attempt?.result?.hardValidationPassed === 'boolean'
        ? attempt.result.hardValidationPassed
        : structurallyValid && !errorCode;
      const promptComposition = numericPromptCompositionDiagnostics(attempt?.promptComposition);
      const finishReason = text(attempt?.finishReason).toLocaleUpperCase('en');
      return {
        kind: text(attempt?.kind, 'initial'),
        ...(text(attempt?.requestedBackend || attempt?.backend) ? { requestedBackend: text(attempt.requestedBackend || attempt.backend) } : {}),
        ...(text(attempt?.backend || attempt?.requestedBackend) ? { backend: text(attempt.backend || attempt.requestedBackend) } : {}),
        ...(text(attempt?.model) ? { model: text(attempt.model) } : {}),
        ...(text(attempt?.reasoningEffort) ? { reasoningEffort: text(attempt.reasoningEffort) } : {}),
        responseId: text(attempt?.responseId) || null,
        ...(/^[A-Z][A-Z0-9_]{0,63}$/u.test(finishReason) ? { finishReason } : {}),
        latencyMs: Number.isFinite(Number(attempt?.latencyMs)) ? Number(attempt.latencyMs) : null,
        usage: generationUsage(attempt?.usage),
        ...(promptComposition ? { promptComposition } : {}),
        result: { requestCompleted, parsed, structurallyValid, hardValidationPassed },
        validationErrorCode: errorCode
      };
    });
    const warningCodes = uniqueDiagnosticCodes(list(result?.validationWarnings).map(entry => (
      typeof entry === 'string' ? entry : entry?.code || entry?.kind
    )));
    const authorityBlockedCodes = uniqueDiagnosticCodes(result?.authorityBlockedCodes || []);
    const errorCodes = uniqueDiagnosticCodes([
      ...attempts.map(attempt => attempt.validationErrorCode),
      ...(result?.repairTriggered && attempts.at(-1)?.validationErrorCode ? ['repair-failed'] : []),
      ...(result?.fallbackUsed ? ['fallback-used'] : [])
    ]);
    const firstAttempt = rawAttempts[0] || {};
    const lastAttempt = rawAttempts.at(-1) || {};
    const totalLatencyMs = Number.isFinite(Number(result?.latencyMs))
      ? Number(result.latencyMs)
      : attempts.reduce((sum, attempt) => sum + (Number(attempt.latencyMs) || 0), 0);
    return {
      narrativeGenerationOk: result?.narrativeGenerationOk !== false,
      ...(text(firstAttempt.requestedBackend || firstAttempt.backend) ? { requestedBackend: text(firstAttempt.requestedBackend || firstAttempt.backend) } : {}),
      ...(text(lastAttempt.backend || lastAttempt.requestedBackend || result?.backend) ? { finalBackend: text(lastAttempt.backend || lastAttempt.requestedBackend || result.backend) } : {}),
      ...(text(firstAttempt.requestedModel || firstAttempt.model) ? { requestedModel: text(firstAttempt.requestedModel || firstAttempt.model) } : {}),
      ...(text(firstAttempt.requestedReasoningEffort || firstAttempt.reasoningEffort) ? { requestedReasoningEffort: text(firstAttempt.requestedReasoningEffort || firstAttempt.reasoningEffort) } : {}),
      ...(text(lastAttempt.model || result?.model) ? { finalModel: text(lastAttempt.model || result.model) } : {}),
      ...(text(lastAttempt.reasoningEffort || result?.reasoningEffort) ? { finalReasoningEffort: text(lastAttempt.reasoningEffort || result.reasoningEffort) } : {}),
      responseId: text(lastAttempt.responseId || result?.responseId) || null,
      repairTriggered: result?.repairTriggered === true,
      fallbackUsed: result?.fallbackUsed === true,
      fallbackReason: text(result?.fallbackReason) || null,
      attempts,
      warningCodes,
      ...(authorityBlockedCodes.length ? { authorityBlockedCodes } : {}),
      errorCodes,
      totalLatencyMs,
      totalUsage: generationUsage(result?.usage)
    };
  }

  function uniqueDiagnosticCodes(values) {
    return [...new Set(values.map(value => diagnosticCode(value)).filter(Boolean))];
  }

  function revisionOf(session) {
    return Math.max(0, Number(session?.gm?.revision) || 0);
  }

  function transactionId(turn, revision, now) {
    const stamp = text(now, new Date().toISOString()).replace(/[^0-9A-Za-z]/g, '').slice(-18);
    return `gm-${turn}-${revision}-${stamp}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function assertSession(session) {
    if (!session || typeof session !== 'object' || !session.player || !session.world) {
      throw new Error('A normalized active session is required.');
    }
  }

  function assertAdapter(adapter) {
    ['foregroundCharacters', 'sceneCharacterCandidates', 'recordNarrative', 'travelToArea'].forEach(name => {
      if (typeof adapter?.[name] !== 'function') throw new Error(`GM runtime adapter is missing ${name}().`);
    });
  }

  function validateMajorEvent(event) {
    if (!MAJOR_EVENT_CATEGORIES.has(event?.category) || !MAJOR_EVENT_SUBTYPES.has(event?.subtype)) {
      return { ok: false, errors: [{ code: 'major-event-allowlist', message: 'Major event category and subtype are not allowlisted.' }] };
    }
    return contracts?.validateSchema && majorEventSchema
      ? contracts.validateSchema(majorEventSchema, event)
      : { ok: true, errors: [] };
  }

  function locationName(session) {
    return text(session.currentLocation?.areaName || session.currentLocation?.name, '当前地点');
  }

  function boundedLeadingText(value, maxCharacters = 520) {
    const characters = Array.from(text(value));
    if (characters.length <= maxCharacters) return characters.join('');
    return `${characters.slice(0, maxCharacters).join('')}…`;
  }

  function playerIdentityContract(player = {}) {
    const traits = list(player.traitEntries || player.traits).map(entry => text(entry?.name || entry?.id || entry)).filter(Boolean).slice(0, 8);
    const hardFacts = list(player.hardFacts || player.knownFacts || player.facts).map(entry => text(entry?.fact || entry?.text || entry)).filter(Boolean).slice(0, 8);
    const archetypeName = text(player.archetypeName || player.archetype || player.role);
    const background = boundedLeadingText(player.background || player.description || player.summary);
    const goal = boundedLeadingText(player.goal, 320);
    return {
      authority: 'session.player',
      player: {
        id: text(player.id, 'player'),
        name: text(player.name, 'Player'),
        ...(archetypeName ? { archetypeName } : {}),
        ...(background ? { background } : {}),
        ...(goal ? { goal } : {}),
        ...(traits.length ? { traits } : {}),
        ...(hardFacts.length ? { hardFacts } : {})
      },
      instruction: 'The canonical session.player identity has priority. Adapt the Story Start to these facts; any conflicting protagonist role, faction, rank, history, mentor, equipment, or motive is only source premise and must be rewritten or omitted. Preserve compatible setting, location, pressure, and non-player world events. Fully develop the scene before stopping at the first genuine consequential Player decision; do not invent one early.'
    };
  }

  function identityProfileText(player = {}) {
    return [
      player.name,
      player.archetypeName || player.archetype || player.role,
      player.background || player.description || player.summary,
      player.goal,
      ...list(player.traitEntries || player.traits),
      ...list(player.hardFacts || player.knownFacts || player.facts)
    ].map(entry => text(entry?.name || entry?.text || entry?.fact || entry)).filter(Boolean).join(' ').toLocaleLowerCase('en');
  }

  function roleMarkers(value) {
    const source = text(value).normalize('NFKC').toLocaleLowerCase('en');
    return [
      'initiate', 'inquisitor', 'paladin', 'knight', 'mage', 'wizard', 'ranger', 'cleric', 'rogue',
      'adept', 'apprentice', 'student', 'new-sworn', 'packmate', 'trial-hunter', 'shade', 'shade-bonded',
      'shade bonded', 'mark of', 'rite of', 'qualifying field', 'field trial',
      '学徒', '审判官', '圣骑士', '骑士', '法师', '游侠', '牧师', '盗贼', '侍从', '新誓者', '试炼', '印记', '仪式', '影契'
    ].filter(marker => source.includes(marker));
  }

  function storyStartSentencesForPlayer(storyStart = {}, player = {}) {
    const source = text(storyStart.openingPrompt || storyStart.description || storyStart.name);
    const sentences = source
      ? (source.match(/[^.!?。！？]+[.!?。！？]?/gu) || []).map(sentence => sentence.trim()).filter(Boolean)
      : [];
    const canonicalProfile = identityProfileText(player);
    const englishIdentityPattern = /\b(?:the\s+player(?:\s+character)?|you)\s+(?:(?:is|are|was|were)\s+(?!(?:at|in|on|near|inside|outside|under|over|by|from|toward|towards|approaching|standing|sitting|walking|running|entering|leaving|looking|watching|waiting|heading|moving|traveling|travelling|carrying|holding|wearing|ready|safe|alone|nearby)\b)(?:(?:an?|the)\s+)?(?:known\s+as|called|from|of|part\s+of|member\s+of|sworn|accepted|sent|bound|marked|\S+)|(?:belong(?:s)?\s+to|joined|swore|have\s+sworn|bears?|wears?|was\s+(?:accepted|sent|assigned)|has\s+been\s+(?:accepted|sent|assigned)))\b/iu;
    const cjkIdentityPattern = /(?:玩家(?:角色)?|你)(?:是|为|曾是|属于|加入|承担|带着|拥有|持有|接受|被派往|被召来|已加入|已被认定为)/u;
    const playerChoicePattern = /\b(?:your\s+(?:case|call|choice)|you\s+(?:must|should|need\s+to|have\s+to|decide|choose)|the\s+player\s+(?:must|should|leads?|chooses?|decides?))\b|(?:你的(?:案件|选择|决定)|你来决定|你(?:必须|应该|需要|得|决定|选择))/iu;
    const playerMotivePattern = /\b(?:the\s+player|you|their)\b[^.!?。！？]{0,100}\b(?:wants?|wanted|joined|came\s+here\s+because|has\s+come\s+here\s+because|seeks?|hopes?)\b/iu;
    const roleSubjectPattern = /\b(?:the|this|their|your)\s+(?:initiate|inquisitor|paladin|knight|mage|wizard|ranger|cleric|rogue|adept|apprentice|student|new-sworn|packmate|trial-hunter)\b\s+(?:leads?|has|is|was|must|can|will|should|needs?|chooses?|decides?)\b/iu;
    const rolePhrasePattern = /\b(?:mark\s+of|rite\s+of|qualifying\s+(?:field\s+)?case|field\s+trial|shade[-\s]?bonded)\b|(?:玩家|你|其|他们|他们的|你的)[^。！？]{0,80}(?:学徒|审判官|圣骑士|骑士|法师|游侠|牧师|盗贼|侍从|试炼|印记|仪式|影契)/iu;
    const playerReferencePattern = /\b(?:the\s+player(?:\s+character)?|you|their|your|they)\b|(?:玩家|你|其|他们|他们的|你的)/iu;
    const compatibleSentences = sentences.map(sentence => {
      const clauses = sentence.split(/\s+(?:(?:and|but|while|because|so|then)|(?:以及|但是|而且|因为|所以))\s+|:\s*/iu).map(clause => clause.trim()).filter(Boolean);
      const playerReferenced = playerReferencePattern.test(sentence);
      const safeClauses = clauses.filter(clause => {
        const markers = roleMarkers(clause);
        const explicitIdentity = englishIdentityPattern.test(clause) || cjkIdentityPattern.test(clause);
        if (explicitIdentity) {
          if (markers.length && markers.every(marker => canonicalProfile.includes(marker))) return true;
          return false;
        }
        if (playerChoicePattern.test(clause) || playerMotivePattern.test(clause)) return false;
        if (!markers.length) return true;
        const roleClaim = playerReferenced || roleSubjectPattern.test(clause) || rolePhrasePattern.test(clause);
        return !roleClaim || markers.every(marker => canonicalProfile.includes(marker));
      });
      return (safeClauses.length === clauses.length ? sentence : safeClauses.join(' ')).trim();
    }).filter(Boolean);
    return { source, compatibleSentences };
  }

  function sanitizedStoryStartPromptForPlayer(storyStart = {}, player = {}) {
    return storyStartSentencesForPlayer(storyStart, player).compatibleSentences.join(' ').trim();
  }

  function safeStoryStartFallback(storyStart = {}) {
    return `Preserve the selected Story Start setting and immediate pressure from ${text(storyStart.name, 'the selected Story Start')}; establish the protagonist from the canonical session player identity.`;
  }

  function authoritativeStoryStartSegments(storyStart = {}, player = {}) {
    const { compatibleSentences } = storyStartSentencesForPlayer(storyStart, player);
    const units = compatibleSentences.length ? compatibleSentences : [safeStoryStartFallback(storyStart)];
    const segments = [];
    const targetCharacters = 300;
    for (const unit of units) {
      const previous = segments.at(-1);
      const combined = previous ? `${previous} ${unit}` : unit;
      if (previous && Array.from(combined).length <= targetCharacters) segments[segments.length - 1] = combined;
      else segments.push(unit);
    }
    return segments;
  }

  function adaptStoryStartForPlayerV2(storyStart = {}, player = {}) {
    const source = storyStart && typeof storyStart === 'object' && !Array.isArray(storyStart) ? clone(storyStart) : {};
    const rawOpening = text(source.openingPrompt || source.description || source.name);
    const sanitizedOpening = sanitizedStoryStartPromptForPlayer({ openingPrompt: rawOpening }, player);
    const declaredBeat = text(source.beat);
    const openingPromptAlias = text(source.openingPrompt);
    const adaptedBeats = list(source.beats).map(beat => {
      const adaptedBeat = clone(beat);
      for (const field of ['meaning', 'literalText']) {
        if (!text(adaptedBeat[field])) continue;
        const safeText = sanitizedStoryStartPromptForPlayer({ openingPrompt: adaptedBeat[field] }, player);
        if (safeText) adaptedBeat[field] = safeText;
        else delete adaptedBeat[field];
      }
      return adaptedBeat;
    }).filter(beat => text(beat?.meaning || beat?.literalText) || text(beat?.actorTemplateId) || ['actor-enters', 'actor-leaves'].includes(text(beat?.kind)));
    const adaptedDeclaredBeat = declaredBeat && declaredBeat !== openingPromptAlias
      ? sanitizedStoryStartPromptForPlayer({ openingPrompt: declaredBeat }, player)
      : '';
    const hasStructuredBeats = list(source.beats).length > 0;
    const fallbackSource = adaptedDeclaredBeat || sanitizedOpening || safeStoryStartFallback(source);
    const sourceSegments = hasStructuredBeats
      ? []
      : authoritativeStoryStartSegments({ ...source, openingPrompt: fallbackSource }, player);
    const sourceRef = text(list(source.sourceRefs)[0] || source.id || source.name, 'story-start:unknown');
    const segmentedBeats = sourceSegments.map((meaning, index) => ({
      id: `${sourceRef}:source-segment:${index + 1}`,
      kind: 'source-segment',
      meaning,
      sourceRefs: list(source.sourceRefs).length ? clone(source.sourceRefs) : [sourceRef]
    }));
    const oversizedSegment = segmentedBeats.find(beat => Array.from(beat.meaning).length > 2400);
    const identity = playerIdentityContract(player);
    const adapted = {
      ...source,
      beats: hasStructuredBeats ? adaptedBeats : segmentedBeats,
      ...(hasStructuredBeats ? {} : { beat: fallbackSource }),
      ...(oversizedSegment ? {
        diagnostics: [
          ...list(source.diagnostics),
          {
            code: 'story-start-authoritative-source-bound',
            severity: 'warning',
            message: 'Authoritative Story Start source exceeds the safe per-segment opening contract; complete source fidelity cannot be represented without bounding.',
            sourceRefs: clone(oversizedSegment.sourceRefs)
          }
        ]
      } : {}),
      playerIdentityContract: identity
    };
    if (source.openingPrompt && sanitizedOpening !== text(source.openingPrompt)) {
      adapted.openingPrompt = sanitizedOpening || safeStoryStartFallback(source);
    }
    if (source.description) {
      const sanitizedDescription = sanitizedStoryStartPromptForPlayer({ openingPrompt: source.description }, player);
      if (sanitizedDescription !== text(source.description)) adapted.description = sanitizedDescription || safeStoryStartFallback(source);
    }
    if (rawOpening && !adapted.openingPrompt) adapted.openingPrompt = sanitizedOpening || safeStoryStartFallback(source);
    return adapted;
  }

  function characterContext(session) {
    const identity = playerIdentityContract(session.player).player;
    return [
      identity.archetypeName ? `角色身份：${identity.archetypeName}` : '',
      session.player.background ? `角色背景：${session.player.background}` : '',
      session.player.goal ? `当前目标：${session.player.goal}` : '',
      session.storyStart?.description ? `世界包开场简介：${session.storyStart.description}` : '',
      session.currentLocation?.summary ? `当前地点公开信息：${session.currentLocation.summary}` : ''
    ].filter(Boolean).join('\n');
  }

  function openingSourceContract(storyStart = {}) {
    const sourceIsProjectedAsRequiredBeats = list(storyStart.beats).some(beat => text(beat?.kind) === 'source-segment');
    const sourceGuidance = sourceIsProjectedAsRequiredBeats
      ? ''
      : boundedText(storyStart.openingPrompt || storyStart.storyStart, 3600);
    const purpose = boundedText(storyStart.description || storyStart.summary || storyStart.name, 720);
    const stopIntent = boundedText(storyStart.stopCondition, 420);
    const explicitProhibitions = list(
      storyStart.explicitProhibitions
      || storyStart.prohibitions
      || storyStart.forbiddenInventions
    ).map(value => boundedText(value?.text || value, 360)).filter(Boolean).slice(0, 8);
    if (!sourceGuidance && !purpose && !stopIntent && !explicitProhibitions.length) return null;
    return {
      authority: 'turn-local-story-start-source',
      ...(purpose ? { purpose } : {}),
      ...(sourceGuidance ? { sourceGuidance } : {}),
      ...(explicitProhibitions.length ? { explicitProhibitions } : {}),
      ...(stopIntent ? { stopIntent } : {}),
      materialFactsPolicy: {
        sourceAdaptation: 'Only source clauses that conflict with canonical Player identity may be removed or rewritten.',
        nonSubstitutable: 'Compatible Story Start material is authored source Authority. Preserve supplied proper names exactly unless a canonical localization or name overlay supplies a replacement. Preserve relationships, roles, immediate pressure, known causes, stakes, timing, objectives, items, destinations, and prohibitions. Paraphrase is allowed; replacement causal facts are not.',
        epistemicBoundary: 'Preserve the source epistemic state. A suspected, ambiguous, temporally suspicious, unknown, or unstated cause must remain unresolved; do not invent a concrete causal mechanism.',
        narrativeExpansion: 'Harmless sensory and choreographic connective detail may be added only when it does not replace, resolve, or contradict authored source material or create a new cause, relationship, objective, item, timing, destination, identity, or proper name.'
      },
      instruction: 'Treat compatible Story Start material as authored Opening source Authority. Source adaptation is limited to canonical Player identity conflicts; connective choreography is prose expansion, not permission to alter source facts.'
    };
  }

  function boundedText(value, maxCharacters = 500) {
    const characters = Array.from(text(value));
    if (characters.length <= maxCharacters) return characters.join('');
    return `…${characters.slice(-maxCharacters).join('')}`;
  }

  function compactRules(entries, limit = 12) {
    return list(entries).slice(0, limit).map(entry => ({
      id: text(entry.id),
      name: text(entry.name),
      modifier: Number.isFinite(Number(entry.modifier)) ? Number(entry.modifier) : 0,
      current: Number.isFinite(Number(entry.current)) ? Number(entry.current) : null,
      max: Number.isFinite(Number(entry.max)) ? Number(entry.max) : null,
      quantity: Number.isFinite(Number(entry.quantity)) ? Number(entry.quantity) : null,
      effects: list(entry.effects).slice(0, 8).map(effect => ({
        kind: text(effect.kind),
        name: text(effect.name),
        modifier: Number(effect.modifier) || 0
      }))
    })).filter(entry => entry.id || entry.name);
  }

  function compileRulesContext(session) {
    return {
      player: {
        id: text(session.player.id, 'player'),
        progression: session.player.progression ? { ...session.player.progression } : null,
        traits: compactRules(session.player.traitEntries),
        attributes: compactRules(session.player.attributes),
        resources: compactRules(session.player.resources),
        statuses: list(session.player.statuses).slice(0, 12).map(status => text(status)).filter(Boolean),
        skills: compactRules(session.player.skills),
        abilities: compactRules(session.player.abilities),
        items: compactRules(session.player.items)
      },
      instruction: '这些是已提交规则事实。Narrator 可以表现其直接、可见影响；不得自行修改数值、增删物品或创建状态。'
    };
  }

  function sceneContinuityCapsule(session, fallbackTail, currentSceneActors) {
    const lastRecord = list(session.narrative?.records).at(-1);
    const window = lastRecord && historyRuntime.narrativeWindow(lastRecord);
    const hasActors = list(currentSceneActors).length > 0;
    return {
      authority: 'Soft narrative continuity only. It preserves the visible prose beat and never overrides hardScene, movementContext, fixedResolution, or other trusted state.',
      lastRelevantSceneTail: window?.text || boundedText(fallbackTail, historyRuntime.SCENE_CHARS),
      previousPlayerAction: window?.action || '',
      ...(window?.id ? { recordId: window.id } : {}),
      ...(window?.speakers ? { speakers: window.speakers } : {}),
      ...(window?.truncated ? { truncated: true } : {}),
      instruction: 'Continue the last visible physical or social beat, execute the current player intent, show its direct result or response, and leave a concrete actionable situation. A brief, low-stakes, momentary, reversible player bodily or emotional reaction may be added only when it naturally follows from the visible beat and improves the immediate scene. Do not establish an enduring player emotion, motive, belief, promise, preference, relationship commitment, future plan, permanent farewell, or major decision.',
      responseGuidance: hasActors
        ? 'When the action is observable or directly meaningful, prioritize a specific character-consistent response from one or more relevant Actors authorized by hardScene and narratorActors. Do not require every Actor to respond. A prose reaction does not create a permanent emotion or relationship change.'
        : 'When the action is observable, the environment or an already-authoritative crowd may respond. Do not invent an NPC merely to provide a reaction.'
    };
  }

  function interpretationSpeakerLabel(session, speakerId, block) {
    const player = session?.player;
    const actor = text(player?.id) === speakerId
      ? player
      : list(session?.actorInstances).find(entry => text(entry?.instanceId) === speakerId);
    return text(actor?.name || block?.speakerLabel);
  }

  function boundedInterpretationText(value, maxCharacters) {
    const characters = Array.from(text(value));
    if (characters.length <= maxCharacters) return characters.join('');
    return `…${characters.slice(-(maxCharacters - 1)).join('')}`;
  }

  function committedInterpretationFragments(session, actorRefById) {
    const fragments = [];
    for (const record of list(session?.narrative?.records)) {
      const blocks = Array.isArray(record?.blocks) && record.blocks.length
        ? record.blocks
        : [{ type: 'narration', text: record?.text }];
      for (const block of blocks) {
        const kind = block?.type === 'dialogue' || block?.type === 'narration' ? block.type : '';
        const blockText = text(block?.text);
        if (!kind || !blockText) continue;
        const fragment = {
          recordId: text(record?.id),
          turn: Number.isFinite(Number(record?.turn)) ? Number(record.turn) : 0,
          kind,
          text: boundedInterpretationText(blockText, 600)
        };
        if (kind === 'dialogue') {
          const speakerId = text(block?.speakerInstanceId || block?.speakerId);
          const speakerRef = actorRefById?.get(speakerId);
          const speakerLabel = interpretationSpeakerLabel(session, speakerId, block);
          if (speakerRef) fragment.speakerRef = speakerRef;
          if (speakerLabel) {
            fragment.speakerLabel = speakerLabel;
            fragment.speakerLabelProvenance = 'speakerLabel is soft prose provenance, not an Actor binding.';
          }
        }
        fragments.push(fragment);
      }
    }
    return fragments.slice(-3);
  }

  function interpretationContext(session, runtimeContext, actorRefById) {
    const locationId = text(session?.locationState?.currentLocationId);
    const areaId = text(session?.locationState?.currentAreaId);
    const place = movementPlace(session, runtimeContext, locationId, areaId);
    const records = list(session?.narrative?.records);
    const lastRecord = records.at(-1);
    const previousAction = text(lastRecord?.action);
    return {
      authority: 'Soft interpretation context only. It may resolve conversational/reference meaning but never overrides authoritativeContext. Only exact refs from authoritativeContext may be returned as authoritative bindings.',
      instruction: 'Use this context only to understand short references, pronouns, conversational carry-over, and the immediately visible scene. If more than one current Actor remains possible, use existing clarification or missingFacts semantics; never choose by Actor array order or name similarity. Do not materialize an Actor, create a fact or relationship, or treat historical/offstage prose as current authority.',
      fragments: committedInterpretationFragments(session, actorRefById),
      previousPlayerAction: previousAction ? {
        recordId: text(lastRecord?.id),
        turn: Number.isFinite(Number(lastRecord?.turn)) ? Number(lastRecord.turn) : 0,
        text: boundedInterpretationText(previousAction, 180),
        provenance: 'Committed Session narrative record; soft interpretation evidence only.'
      } : null,
      currentPlace: {
        locationId: place.locationId,
        areaId: place.areaId,
        locationName: place.locationName,
        areaName: place.areaName,
        visibleSummary: boundedInterpretationText(place.areaSummary || place.locationSummary, 400)
      },
      budget: {
        selection: 'Last committed visible narrative fragments in chronological order.',
        maxFragments: 3,
        maxFragmentCharacters: 600,
        maxPreviousPlayerActionCharacters: 180,
        maxVisibleSummaryCharacters: 400,
        maxSoftProseCharacters: 2400
      }
    };
  }

  // HS-06 v1: only the latest ordinary committed record, with an unbroken
  // transaction chain proving that neither its turn nor a later commit moved.
  function eligibleSoftPropSources(session) {
    const record = list(session.narrative?.records).at(-1);
    const snapshot = record?.narrativeRetrySnapshot;
    const scene = snapshot?.plan?.narrativeBrief?.scene;
    if (!record || record.kind !== 'turn' || !text(record.id) || !text(record.sourceTransactionId)
      || record.id.length > 200 || !Number.isInteger(record.turn) || record.turn > session.turn
      || snapshot?.contractVersion !== 1 || snapshot.plan?.id !== record.sourceTransactionId
      || !text(scene?.locationId) || !text(scene?.areaId)
      || scene.locationId !== session.locationState?.currentLocationId
      || scene.areaId !== session.locationState?.currentAreaId) return [];
    const audits = list(session.transactions?.auditRecords);
    const matches = audits.filter(row => row.transactionId === record.sourceTransactionId);
    if (matches.length !== 1) return [];
    const index = audits.indexOf(matches[0]);
    let revision = matches[0].baseRevision;
    if (!Number.isInteger(revision)) return [];
    for (const row of audits.slice(index)) {
      if (row.baseRevision !== revision || row.nextRevision !== revision + 1
        || !Array.isArray(row.ops) || !Array.isArray(row.opIds)
        || row.ops.length !== row.opIds.length
        || row.ops.some(op => !row.opIds.includes(op.opId) || op.kind === 'player.move')) return [];
      revision = row.nextRevision;
    }
    if (revision !== session.revision || !Number.isInteger(record.stateRevision)
      || record.stateRevision < matches[0].nextRevision || record.stateRevision > revision) return [];
    const blocks = list(record.blocks);
    return blocks.filter(block => block.type === 'narration' && text(block.id)
      && block.id.length <= 200 && typeof block.text === 'string'
      && block.text.trim() && block.text.length <= 600
      && blocks.filter(other => other.id === block.id).length === 1).slice(-4).map(block => ({
        sourceRecordId: record.id, sourceBlockId: block.id, sourceTurn: record.turn,
        text: block.text, locationId: scene.locationId, areaId: scene.areaId
      }));
  }

  function narrativeRecordTransactionId(record) {
    const explicit = text(record?.sourceTransactionId);
    if (explicit) return explicit;
    const id = text(record?.id);
    return id.startsWith('record:') ? id.slice('record:'.length) : '';
  }

  function availableSoftProps(session) {
    return list(session.softProps).filter(prop => !prop.acquisitionTransactionId
      && prop.locationId === session.locationState?.currentLocationId
      && prop.areaId === session.locationState?.currentAreaId);
  }

  function registerNarrativeSoftProps(session, draft, record) {
    const proposals = list(draft?.softPropProposals);
    if (!proposals.length) return;
    const existing = list(session.softProps);
    const folded = value => text(value).toLocaleLowerCase('en');
    const registered = new Set(dmRuntime.projectObjects(session).filter(row =>
      row.owner.kind === 'player' || row.owner.kind === 'actor' && session.scene.actorInstanceIds.includes(row.owner.actorId)
      || row.owner.kind === 'location' && row.owner.areaId === session.locationState.currentAreaId
        && row.owner.locationId === session.locationState.currentLocationId).map(row => folded(row.name)));
    const added = [];
    for (const proposal of proposals) {
      // The accepted draft already normalized optional metadata. Same-label
      // proposals remain ambiguous and never modify an existing identity.
      if (registered.has(folded(proposal.name))
        || proposals.filter(other => other.ref === proposal.ref || folded(other.name) === folded(proposal.name)).length !== 1
        || existing.some(prop => prop.locationId === session.locationState.currentLocationId
          && prop.areaId === session.locationState.currentAreaId && folded(prop.name) === folded(proposal.name))) continue;
      const id = 'prop:' + encodeURIComponent(JSON.stringify([record.id, proposal.ref]));
      if (existing.some(prop => prop.id === id)) continue;
      added.push({
        id, name: proposal.name, ...(proposal.description ? { description: proposal.description } : {}),
        locationId: session.locationState.currentLocationId, areaId: session.locationState.currentAreaId,
        provenance: { kind: 'soft-narrative-prop', sourceRecordId: record.id,
          sourceBlockId: proposal.sourceBlockId, sourceTurn: record.turn }
      });
    }
    if (added.length) session.softProps = [...existing, ...added];
  }

  function softPropAcquisitionRows(session, options, runtimeContext, transactionId) {
    const assessments = options.actionAssessment?.attempts || (options.actionAssessment ? [options.actionAssessment] : []);
    const sidecar = options.softItemAcquisitionByAssessment;
    if (sidecar === undefined) return assessments.map(() => null);
    const invalid = () => { throw Object.assign(new Error('Invalid soft Item acquisition evidence.'), {
      code: 'action-assessment-schema-invalid', recoverable: true
    }); };
    if (!Array.isArray(sidecar) || sidecar.length !== assessments.length) invalid();
    const sources = eligibleSoftPropSources(session);
    return sidecar.map((metadata, index) => {
      if (metadata === null) return null;
      if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) invalid();
      let name, identity, provenance, description;
      if (Object.hasOwn(metadata, 'softPropId')) {
        if (Object.keys(metadata).some(key => !['softPropId', 'description'].includes(key))
          || typeof metadata.softPropId !== 'string') invalid();
        const matches = availableSoftProps(session).filter(prop => prop.id === metadata.softPropId);
        if (matches.length !== 1) return null;
        const prop = matches[0];
        name = prop.name;
        identity = encodeURIComponent(prop.id);
        provenance = { ...clone(prop.provenance), softPropId: prop.id,
          locationId: prop.locationId, areaId: prop.areaId, acquisitionTransactionId: transactionId };
        description = typeof metadata.description === 'string' && metadata.description.trim()
          && metadata.description.length <= 600 ? metadata.description.trim() : prop.description;
      } else {
        if (Object.keys(metadata).some(key => !['itemName', 'sourceBlockId', 'sourceQuote', 'sourceRecordId', 'description'].includes(key))
          || ['sourceRecordId', 'sourceBlockId', 'sourceQuote', 'itemName'].some(key =>
            typeof metadata[key] !== 'string' || !metadata[key].trim())
          || metadata.sourceRecordId.length > 200 || metadata.sourceBlockId.length > 200
          || metadata.sourceQuote.length > 160 || metadata.itemName.length > 80
          || metadata.itemName.trim().toLocaleLowerCase('en') !== metadata.sourceQuote.toLocaleLowerCase('en')) invalid();
        const source = sources.find(row => row.sourceRecordId === metadata.sourceRecordId && row.sourceBlockId === metadata.sourceBlockId);
        const start = source?.text.indexOf(metadata.sourceQuote) ?? -1;
        const foldedText = source?.text.toLocaleLowerCase('en') || '';
        const foldedQuote = metadata.sourceQuote.toLocaleLowerCase('en');
        if (!source || start < 0 || !foldedText.includes(foldedQuote) || foldedText.indexOf(foldedQuote) !== foldedText.lastIndexOf(foldedQuote)
          || sources.some(row => row !== source && row.text.toLocaleLowerCase('en').includes(foldedQuote))) invalid();
        const span = { start, end: start + metadata.sourceQuote.length };
        identity = encodeURIComponent(JSON.stringify([source.sourceRecordId, source.sourceBlockId, span.start, span.end]));
        name = metadata.itemName.trim();
        provenance = { kind: 'soft-narrative-prop', sourceRecordId: source.sourceRecordId, sourceBlockId: source.sourceBlockId,
          sourceTurn: source.sourceTurn, sourceQuote: metadata.sourceQuote, sourceSpan: span,
          locationId: source.locationId, areaId: source.areaId, acquisitionTransactionId: transactionId };
        description = typeof metadata.description === 'string' && metadata.description.trim()
          && metadata.description.length <= 600 ? metadata.description.trim() : undefined;
      }
      const assessment = assessments[index];
      if (!['allowed', 'automatic', 'check-required'].includes(assessment.status)
        || assessment.normalizedIntent?.execution !== 'execute'
        || !['acquire-item', 'take-item', 'steal-item', 'loot-item'].includes(assessment.normalizedIntent?.action)
        || assessment.consequenceFamily !== 'utility' || list(assessment.missingFacts).length
        || Number(assessment.normalizedIntent?.quantity ?? 1) !== 1
        || Number(assessment.normalizedIntent?.amount ?? 1) !== 1) return null;
      const known = [
        ...list(session.player.inventory),
        ...list(session.actorInstances).flatMap(actor => Object.values(actor.controlledItems || {})),
        ...Object.values(runtimeContext.resolverContext?.authoritativeEntities || {})
      ];
      const hasFormalRef = list(assessment.itemRefs).length
        || list(assessment.targetRefs).some(ref => ref.kind === 'item' || options.actionBindingRefs?.[ref.id || ref.ref]?.kind === 'item')
        || text(assessment.normalizedIntent?.itemId)
        || list(assessment.normalizedIntent?.itemIds).length || list(assessment.abilityRefs).length;
      if (hasFormalRef || known.some(item => text(item.name).toLocaleLowerCase('en') === name.toLocaleLowerCase('en'))) return null;
      return {
        actorId: session.player.id, itemTemplateId: 'item:soft-prop:' + identity,
        stackId: 'stack:soft-prop:' + identity, name, quantity: 1,
        data: { ...(description ? { description } : {}), provenance }
      };
    });
  }

  function authoritativeChangesSinceLastNarrative(session, runtimeContext = {}) {
    const auditRecords = list(session.transactions?.auditRecords);
    if (!auditRecords.length) return null;
    const lastNarrative = list(session.narrative?.records).at(-1);
    const lastNarrativeTransactionId = narrativeRecordTransactionId(lastNarrative);
    let boundary = lastNarrativeTransactionId
      ? auditRecords.findLastIndex(record => text(record?.transactionId) === lastNarrativeTransactionId)
      : -1;
    if (boundary < 0 && text(lastNarrative?.createdAt)) {
      boundary = auditRecords.findLastIndex(record => text(record?.timestamp) <= text(lastNarrative.createdAt));
    }
    const relevantKinds = new Set([
      'equipment.equip', 'equipment.unequip',
      'player.move', 'actor.move',
      'resource.adjust', 'status.add', 'status.remove'
    ]);
    const itemByStackId = new Map(list(session.player?.inventory).map(item => [text(item.stackId), item]));
    const actorById = new Map([
      [text(session.player?.id, 'player'), session.player],
      ['player', session.player],
      ...list(session.actorInstances).map(actor => [text(actor.instanceId), actor])
    ]);
    const changes = auditRecords.slice(boundary + 1).slice(-8).flatMap(record => (
      list(record?.ops).filter(op => relevantKinds.has(text(op?.kind))).map(op => {
        const base = {
          transactionId: text(record.transactionId),
          opId: text(op.opId),
          kind: text(op.kind)
        };
        if (op.kind === 'equipment.equip' || op.kind === 'equipment.unequip') {
          const item = itemByStackId.get(text(op.stackId));
          return {
            ...base,
            actorId: 'player',
            stackId: text(op.stackId),
            itemTemplateId: text(item?.itemTemplateId),
            itemName: text(item?.name, op.stackId),
            equipped: op.kind === 'equipment.equip',
            ...(op.kind === 'equipment.equip' ? { slotId: op.slotId === null ? null : text(op.slotId) } : {})
          };
        }
        if (op.kind === 'player.move') {
          return {
            ...base,
            actorId: text(session.player?.id, 'player'),
            actorName: text(session.player?.name),
            after: movementPlace(session, runtimeContext, op.locationId, op.areaId)
          };
        }
        if (op.kind === 'actor.move') {
          const actor = actorById.get(text(op.actorInstanceId));
          return {
            ...base,
            actorInstanceId: text(op.actorInstanceId),
            actorName: text(actor?.name, op.actorInstanceId),
            after: {
              ...movementPlace(session, runtimeContext, op.locationId, op.areaId),
              presence: text(op.presence, actor?.presence)
            }
          };
        }
        if (op.kind === 'resource.adjust') {
          const actor = actorById.get(text(op.actorId));
          const resource = list(actor?.resources).find(entry => text(entry.id) === text(op.resourceId));
          return {
            ...base,
            actorId: text(op.actorId),
            actorName: text(actor?.name, op.actorId),
            resourceId: text(op.resourceId),
            resourceName: text(resource?.name, op.resourceId)
          };
        }
        const actor = actorById.get(text(op.actorId));
        const statusId = text(op.status?.id || op.statusId);
        const currentStatus = list(actor?.statuses).find(status => text(status.id) === statusId);
        return {
          ...base,
          actorId: text(op.actorId),
          actorName: text(actor?.name, op.actorId),
          statusId,
          statusName: text(op.status?.name || currentStatus?.name, statusId),
          present: op.kind === 'status.add'
        };
      })
    )).slice(-16);
    if (!changes.length) return null;
    return {
      authority: 'Committed hard-state changes after the last visible narrative record. Treat every entry as already true at the start of this turn.',
      changes,
      instruction: 'Bridge relevant visible changes naturally before or during the current action. Do not replay hidden UI mechanics as a system log, reverse a committed change, or infer any additional StateOp.'
    };
  }

  function ordinaryTargetCharacters(readingUnitsOffset) {
    const minimum = 700 + (readingUnitsOffset * 100);
    const maximum = 1100 + (readingUnitsOffset * 100);
    return `${minimum}–${maximum} Unicode characters as flexible guidance`;
  }

  function characterConstraintFact(characters) {
    const entries = list(characters).map(character => {
      const facts = list(character.hardFacts).map(fact => boundedText(fact, 220)).filter(Boolean);
      const restrictions = [];
      if (character.capabilities?.canMove === false) restrictions.push('不能自主移动');
      if (character.capabilities?.canSpeak === false) restrictions.push('不能说话');
      if (character.capabilities?.canRespond === false) restrictions.push('不能作出有意回应');
      if (!facts.length && !restrictions.length) return '';
      return `${text(character.name, character.id)}（${character.id}）：${[...facts.slice(0, 4), ...restrictions].join('；')}`;
    }).filter(Boolean);
    if (!entries.length) return null;
    return {
      id: 'F_CHARACTERS',
      fact: `所有世界使用同一套角色事实边界。保持下列事实与能力限制；当前动作没有触及时无需在正文中复述：${entries.join('｜')}`
    };
  }

  function requiredFacts(session, intent, location, foreground) {
    const characterFact = characterConstraintFact(foreground);
    if (intent.kind === 'opening') {
      const facts = [
        { id: 'F1', fact: `建立${session.player.name}位于${location}的当前处境、为何此刻在这里及可感知环境，并只使用已提供的世界、角色、地点与 Story Start 事实。` },
        { id: 'F2', fact: '让当前普通活动、人际关系或局面先真实存在，再按 Story Start 的 meaningful sequence 展开变化、反应与具体压力；无需自动生成任务。' },
        { id: 'F3', fact: '完整展开 inciting change 与现场反应后，结尾停在动作、对白、事件或具体环境事实形成的自然可玩边界。' }
      ];
      if (characterFact) facts.splice(2, 0, characterFact);
      return facts;
    }
    const facts = [
      { id: 'F1', fact: `玩家行动“${intent.action}”必须在第一段自然进入场景并实际发生。` },
      { id: 'F2', fact: '环境或在场人物对该行动产生具体、可见且符合既有事实的反应。' },
      { id: 'F3', fact: '回合停在行动后已经形成的动作、对白、事件或具体环境事实。' }
    ];
    if (intent.kind === 'travel') {
      facts.splice(1, 0, { id: 'F_TRAVEL', fact: `本回合抵达${location}；只采用路线、目的地与既有事实能够支持的途中变化。` });
    }
    if (characterFact) facts.splice(facts.length - 1, 0, characterFact);
    return facts;
  }

  function compileContext(workingSession, intent, adapter) {
    const location = locationName(workingSession);
    const foreground = adapter.foregroundCharacters(workingSession).map(character => ({ ...character }));
    const locationCandidates = adapter.sceneCharacterCandidates(workingSession).map(character => ({
      id: text(character.id),
      entityId: text(character.entityId),
      name: text(character.name),
      role: text(character.role || character.summary),
      summary: text(character.summary),
      gmSummary: text(character.gmSummary),
      currentDesire: text(character.currentDesire || character.desire),
      personality: list(character.personality).map(entry => clone(entry)),
      relationships: character.relationships && typeof character.relationships === 'object' ? clone(character.relationships) : {},
      speechGuidance: text(character.speechGuidance),
      knowledge: list(character.knowledge).map(entry => text(entry)).filter(Boolean),
      hardFacts: list(character.hardFacts).map(fact => text(fact)).filter(Boolean),
      capabilities: character.capabilities && typeof character.capabilities === 'object'
        ? { ...character.capabilities }
        : { canMove: null, canSpeak: null, canRespond: null },
      source: text(character.source, 'world-package')
    })).filter(character => character.id && character.name);
    const candidates = intent.kind === 'travel' ? [] : locationCandidates;
    const currentSceneIds = list(workingSession.scene?.characters).map(character => text(character.id)).filter(Boolean);
    const facts = requiredFacts(workingSession, intent, location, foreground);
    const opening = intent.kind === 'opening';
    const openingQualityTarget = openingQualityPolicy?.openingQualityTargetForLanguage?.(
      workingSession.settings?.narrativeLanguage || workingSession.world?.language || 'zh-CN'
    );
    const readingUnitsOffset = Number.isInteger(workingSession.settings?.readingUnitsOffset)
      ? Math.min(4, Math.max(-2, workingSession.settings.readingUnitsOffset))
      : 0;
    const ordinaryNarrativeUnits = {
      minimum: 6 + readingUnitsOffset,
      maximum: 9 + readingUnitsOffset
    };
    const aiTaskResolution = resolveEffectiveAiTask(workingSession.world, opening ? 'generateInitialStart' : 'generateStory');
    if (!aiTaskResolution.ok && aiTaskResolution.blocking) {
      throw Object.assign(new Error(`AI Task ${opening ? 'generateInitialStart' : 'generateStory'} is invalid.`), {
        code: 'AI_TASK_INVALID',
        diagnostics: aiTaskResolution.diagnostics,
        aiTask: aiTaskResolution.task
      });
    }
    const runtimePolicies = list(workingSession.world?.narrativePolicies).filter(policy => {
      const id = text(policy?.id).toLocaleLowerCase('en');
      const taskName = text(policy?.taskName).toLocaleLowerCase('en');
      const sourceRefs = list(policy?.sourceRefs).map(ref => text(ref).toLocaleLowerCase('en'));
      if (id === 'prompt:narrator-style') return false;
      if (id.startsWith('ai-task:')) return false;
      if (['generatestory', 'generateinitialstart'].includes(taskName)) return false;
      return !sourceRefs.some(ref => ref.includes('/aiinstructions/generatestory') || ref.includes('/aiinstructions/generateinitialstart'));
    });
    const currentLocationId = text(workingSession.locationState?.currentLocationId || workingSession.currentLocation?.id);
    const currentAreaId = text(workingSession.locationState?.currentAreaId || workingSession.currentLocation?.areaId);
    const canonicalLocation = list(workingSession.storyStart?.locations)
      .find(entry => text(entry?.id) === currentLocationId) || {};
    const canonicalArea = list(canonicalLocation.areas)
      .find(entry => text(entry?.id) === currentAreaId) || {};
    const areaOverlay = workingSession.locationState?.sessionAreaOverlays?.[currentAreaId] || {};
    const richContext = contextBuilder?.buildNarrativeContext({
      session: workingSession,
      action: intent.action,
      characters: [workingSession.player, ...list(workingSession.scene?.characters), ...locationCandidates].filter(Boolean),
      worldContext: {
        narrativePolicies: runtimePolicies,
        localization: workingSession.world?.localization || {},
        questTemplates: workingSession.world?.questTemplates || {},
        narrativeEventTemplates: workingSession.world?.narrativeEventTemplates || {},
        storyStartTemplate: workingSession.storyStart || null,
        currentLocation: {
          id: currentLocationId,
          name: text(canonicalLocation.name || workingSession.currentLocation?.name || areaOverlay.locationName),
          summary: text(canonicalLocation.publicSummary || canonicalLocation.summary || workingSession.currentLocation?.summary),
          details: list(canonicalLocation.details || canonicalLocation.features)
        },
        currentArea: {
          id: currentAreaId,
          name: text(canonicalArea.name || workingSession.currentLocation?.areaName || areaOverlay.name),
          summary: text(canonicalArea.publicSummary || canonicalArea.summary || areaOverlay.summary),
          details: list(canonicalArea.details || canonicalArea.features)
        }
      },
      maxCharacters: 7000
    });
    const sourceContract = opening ? openingSourceContract(workingSession.storyStart) : null;
    const ordinarySceneActors = list(workingSession.scene?.characters);
    const ordinaryContinuity = opening ? null : sceneContinuityCapsule(
      workingSession,
      workingSession.narrative?.tail,
      ordinarySceneActors
    );
    const memoryContext = richContext?.memory || { facts: [], events: [], unresolvedThreads: [], memorySummaries: [], recentNarrative: [] };
    return {
      location,
      foreground,
      candidates,
      currentSceneIds,
      narrativeBrief: {
        contractVersion: CONTRACT_VERSION,
        title: `${workingSession.world.title} · ${workingSession.storyStart.name}`,
        targetCharacters: opening
          ? `${openingQualityTarget?.characters || '1600–2800 Unicode characters'} as flexible guidance`
          : ordinaryTargetCharacters(readingUnitsOffset),
        lengthUnit: 'Count narrative length by Unicode characters. A complete natural scene takes priority over the suggested range.',
        softValidation: {
          minParagraphs: opening ? (openingQualityTarget?.minVisibleUnits || 14) : ordinaryNarrativeUnits.minimum,
          maxParagraphs: opening ? (openingQualityTarget?.maxVisibleUnits || 22) : ordinaryNarrativeUnits.maximum,
          ...(opening ? {
            openingQuality: clone(openingQualityTarget || {}),
            narrativeUnitsGuidance: `Aim for ${openingQualityTarget?.readableUnits || '14–22 visible reading units'}; narration paragraphs and dialogue presentation units count by what the Player sees.`
          } : {
            approximateNarrativeUnits: Math.round((ordinaryNarrativeUnits.minimum + ordinaryNarrativeUnits.maximum) / 2),
            narrativeUnitsRange: clone(ordinaryNarrativeUnits),
            narrativeUnitsGuidance: `Aim for roughly ${ordinaryNarrativeUnits.minimum}–${ordinaryNarrativeUnits.maximum} narrative units. Paragraph breaks may vary with dialogue and scene rhythm.`
          }),
          perspective: 'third-person',
          tense: 'present'
        },
        worldInstructions: {
          ...(workingSession.settings?.worldGameMode ? { gameMode: clone(workingSession.settings.worldGameMode) } : {}),
          narratorStyle: text(workingSession.world.narrativePrompts?.narratorStyle),
          opening: opening ? text(workingSession.storyStart?.openingPrompt) : ''
        },
        ...(sourceContract ? { openingSourceContract: sourceContract } : {}),
        ...(opening ? { playerIdentityContract: playerIdentityContract(workingSession.player) } : {}),
        contentPolicy: richContext?.contentPolicy,
        previousTail: opening
          ? `这是新会话的 Turn 0。\n${characterContext(workingSession) || '请从当前世界、角色和地点建立开场。'}`
          : 'Use softNarrativeContinuity as the single recent-scene prose capsule.',
        continuity: [],
        memoryContext: opening ? memoryContext : { ...memoryContext, recentNarrative: [] },
        ...(ordinaryContinuity ? { softNarrativeContinuity: ordinaryContinuity } : {}),
        languageContext: richContext?.language || { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', worldSourceLanguage: workingSession.world?.language || 'und', outputLanguage: 'zh-CN', literalPreserve: [], policies: [] },
        characterContexts: richContext?.characters || [],
        ...(opening && richContext?.currentLocationSignature ? { currentLocationSignature: richContext.currentLocationSignature } : {}),
        groundingIds: richContext?.groundingIds || [],
        rulesContext: compileRulesContext(workingSession),
        scene: {
          mode: intent.kind,
          location,
          locationId: text(workingSession.currentLocation?.id),
          areaId: text(workingSession.currentLocation?.areaId),
          time: '当前时刻',
          weather: '只采用世界包与既有正文能够支持的环境信息',
          sensoryAnchor: '选择一至两项能影响当前行动的地点细节'
        },
        openingFallback: opening ? {
          storyStartName: text(workingSession.storyStart?.name),
          storyStartDescription: text(workingSession.storyStart?.description),
          location,
          characterNames: foreground.map(character => text(character.name)).filter(Boolean)
        } : null,
        playerInputSource: opening ? 'opening' : intent.travelTargetId ? 'typed-command' : 'free-text',
        playerAction: opening
          ? `${workingSession.player.name}在${location}进入故事；根据角色背景、地点公开信息与世界包开场指令，完整展开此刻正在发生的活动、人际连接、变化、反应与可玩压力。`
          : intent.action,
        aiTask: aiTaskResolution.task,
        aiTaskDiagnostics: aiTaskResolution.diagnostics,
        foregroundCharacters: foreground,
        availableCharacters: candidates.map(character => ({
          id: character.id,
          name: character.name,
          role: character.role,
          currentDesire: character.currentDesire || character.desire || '',
          personality: list(character.personality),
          relationships: character.relationships && typeof character.relationships === 'object' ? clone(character.relationships) : {},
          speechGuidance: text(character.speechGuidance),
          knowledge: list(character.knowledge),
          gmSummary: text(character.gmSummary),
          hardFacts: character.hardFacts,
          capabilities: character.capabilities
        })),
        requiredFacts: facts,
        forbiddenFacts: ['系统状态说明', '奖励或数值结算', '分支分析', '自动替玩家接受任务', '世界包与既有正文无法支持的重大正史事实', '正文外的行动建议或选择清单', 'Narrator 直接向玩家发问或用 meta 文案交接控制权；场景充分发展后的世界内 NPC 自然问句允许'],
        stopCondition: opening
          ? '先完整建立并按顺序展开 meaningful opening situation；consequential Player decision 只是在充分发展后的结束边界，不是尽快制造的目标。若来源没有明确选择，不要发明选择；在玩家理解局面并拥有清晰行动空间时自然停笔。'
          : '本次行动的直接后果已经可见后自然停笔；不要总结局面、列举行动、暗示选择或邀请玩家回应。',
        scenePolicy: {
          playerId: text(workingSession.player.id, 'player'),
          currentCharacterIds: currentSceneIds,
          allowedEnterCharacterIds: [],
          allowedLeaveCharacterIds: currentSceneIds
        }
      }
    };
  }

  function beginTurn(session, options = {}, adapter) {
    assertSession(session);
    assertAdapter(adapter);
    return planNarrativeTurn(clone(session), options, adapter);
  }

  function planNarrativeTurn(workingSession, { action = '', opening = false, travelTargetId = '', now, transactionId: requestedTransactionId = '' } = {}, adapter) {
    const normalizedAction = text(action);
    if (!opening && !normalizedAction) throw new Error('A player action is required.');
    const base = {
      revision: revisionOf(workingSession),
      turn: Math.max(0, Number(workingSession.turn) || 0),
      updatedAt: text(workingSession.updatedAt)
    };
    if (opening) workingSession.storyStart = adaptStoryStartForPlayerV2(workingSession.storyStart, workingSession.player);
    const intent = {
      kind: opening ? 'opening' : (text(travelTargetId) ? 'travel' : 'free-action'),
      action: opening ? '' : normalizedAction,
      travelTargetId: text(travelTargetId)
    };
    if (intent.kind === 'travel') {
      const destination = adapter.travelToArea(workingSession, intent.travelTargetId, base.updatedAt);
      if (!destination) throw new Error(`Travel target ${intent.travelTargetId} is no longer reachable.`);
    }
    const context = compileContext(workingSession, intent, adapter);
    const turn = opening ? 0 : base.turn + 1;
    const id = text(requestedTransactionId, transactionId(turn, base.revision, now));
    const plan = {
      contractVersion: CONTRACT_VERSION,
      id,
      turn,
      kind: intent.kind,
      intent,
      ruling: {
        status: 'allowed',
        scope: 'Resolve only direct, locally supportable consequences; numerical rules and persistent state remain owned by the GM runtime.'
      },
      scenePolicy: clone(context.narrativeBrief.scenePolicy),
      requiredFacts: clone(context.narrativeBrief.requiredFacts),
      narrativeBrief: context.narrativeBrief
    };
    return { id, base, intent, plan, workingSession, context };
  }

  function normalizeSceneChanges(draft) {
    return { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} };
  }

  function stageTurn(transaction, result, adapter, options = {}) {
    assertAdapter(adapter);
    if (!transaction?.plan || !transaction.workingSession) throw new Error('A live GM transaction is required.');
    if (result?.turnPlan?.id && result.turnPlan.id !== transaction.id) throw new Error('AI bridge returned a different turn plan.');
    let draft = result?.draft;
    if (!narrativeDraftContract?.validateNarrativeDraft) throw new Error('NarrativeDraft contract runtime is unavailable.');
    draft = narrativeDraftContract.validateNarrativeDraft(draft, transaction.plan.narrativeBrief, {
      acceptancePolicy: text(options?.narrativeAcceptancePolicy) || 'strict'
    });
    const changes = normalizeSceneChanges(draft);
    const policy = transaction.plan.scenePolicy;
    const activeIds = new Set(policy.currentCharacterIds);
    activeIds.add(policy.playerId);
    const proposedCharacters = list(draft.actorProposals)
      .filter(proposal => proposal?.sceneParticipant === true && text(proposal?.ref) && text(proposal?.name))
      .map(proposal => ({
        id: text(proposal.ref),
        name: text(proposal.name),
        capabilities: { canMove: null, canSpeak: null, canRespond: null },
        source: 'narrative-proposal'
      }));
    proposedCharacters.forEach(character => activeIds.add(character.id));
    const suppliedCharacters = list(transaction.plan.narrativeBrief.narratorActors).length
      ? list(transaction.plan.narrativeBrief.narratorActors)
      : [
          ...list(transaction.plan.narrativeBrief.foregroundCharacters),
          ...list(transaction.plan.narrativeBrief.availableCharacters)
        ];
    suppliedCharacters.forEach(character => {
      if (text(character?.id)) activeIds.add(text(character.id));
      if (text(character?.entityId)) activeIds.add(text(character.entityId));
    });
    const charactersById = new Map([
      ...suppliedCharacters,
      ...proposedCharacters
    ].flatMap(character => [character.id, character.entityId].filter(Boolean).map(id => [id, character])));
    const blockIds = new Set();
    list(draft.blocks).forEach((block, index) => {
      if (!block || !['narration', 'dialogue'].includes(block.type) || !text(block.text)) {
        throw new Error(`Narrative block ${index + 1} is invalid.`);
      }
      if (!text(block.id) || blockIds.has(block.id)) throw new Error(`Narrative block ${index + 1} has a missing or duplicate ID.`);
      blockIds.add(block.id);
      if (block.type === 'dialogue') {
        const speakerId = text(block.speakerId);
        if (!activeIds.has(speakerId)) {
          throw new Error(`Dialogue speaker ${text(speakerId, '(missing)')} is not active in the committed scene.`);
        }
        if (charactersById.get(speakerId)?.capabilities?.canSpeak === false) {
          throw new Error(`Character ${speakerId} cannot speak in the committed state.`);
        }
      }
    });
    if (!draft.evidence || typeof draft.evidence !== 'object' || Array.isArray(draft.evidence)) {
      throw new Error('Narrative draft requires fact evidence.');
    }
    const nextSession = clone(transaction.workingSession);

    const narrativeText = text(result.renderedText, list(draft.blocks).map(block => text(block.text)).filter(Boolean).join('\n\n'));
    const settlements = list(draft.settlements).filter(entry => entry && typeof entry === 'object').map(entry => ({ ...entry }));
    const record = adapter.recordNarrative(nextSession, {
      turn: transaction.plan.turn,
      kind: transaction.intent.kind === 'opening' ? 'opening' : 'turn',
      action: transaction.intent.action,
      text: narrativeText,
      blocks: draft.blocks,
      settlements,
      generationDiagnostics: generationDiagnostics(result)
    });
    const gmRecord = {
      id: transaction.id,
      turn: transaction.plan.turn,
      kind: transaction.intent.kind,
      action: transaction.intent.action,
      ruling: clone(transaction.plan.ruling),
      sceneChanges: changes,
      requiredFactIds: transaction.plan.requiredFacts.map(fact => fact.id),
      narrativeRecordId: record?.id || '',
      committedAt: text(record?.createdAt, new Date().toISOString())
    };
    nextSession.gm = {
      contractVersion: CONTRACT_VERSION,
      revision: transaction.base.revision + 1,
      lastTransactionId: transaction.id,
      records: [...list(nextSession.gm?.records), gmRecord].slice(-MAX_AUDIT_RECORDS)
    };
    return {
      transactionId: transaction.id,
      base: transaction.base,
      plan: transaction.plan,
      draft,
      renderedText: narrativeText,
      settlements,
      sceneChanges: changes,
      nextSession
    };
  }

  function turnInputV2(session, options, runtimeContext = {}) {
    const targetIsArea = Boolean(options.travelTargetId && runtimeContext.resolverContext?.reachableAreaIds?.includes(options.travelTargetId));
    const input = options.travelTargetId
      ? {
          rawText: text(options.action, `${targetIsArea ? 'Move to' : 'Travel to'} ${options.travelTargetId}`),
          kind: targetIsArea ? 'move' : 'travel', actorId: session.player.id, targetIds: [options.travelTargetId],
          parameters: targetIsArea
            ? { locationId: runtimeContext.locationByArea?.[options.travelTargetId] || session.locationState.currentLocationId }
            : { travelMode: 'location', locationId: options.travelTargetId },
          confidence: 1
        }
      : options.action;
    if (typeof input !== 'string') return input;
    const parsed = ruleResolver.parseTurnIntent(
      ruleResolver.classifyRawInput(input, runtimeContext.resolverContext || {})
    );
    return parsed.intent.kind !== 'free-action' || parsed.intent.targetIds.length
      ? parsed.intent
      : input;
  }

  function consequenceEntityDescriptors(session, runtimeContext = {}) {
    const resolverContext = runtimeContext.resolverContext || {};
    const currentLocationId = text(session.locationState?.currentLocationId);
    const currentAreaId = text(session.locationState?.currentAreaId || session.scene?.areaId);
    const sceneActorIds = new Set(list(session.scene?.actorInstanceIds));
    const physicalSceneActor = actor => actor?.presence === 'present'
      && actor.locationId === currentLocationId
      && actor.areaId === currentAreaId
      && sceneActorIds.has(actor.instanceId)
      && session.scene?.actorInteractionModes?.[actor.instanceId] === 'present';
    const descriptors = list(session.actorInstances).filter(actor => {
      return physicalSceneActor(actor);
    }).flatMap(actor => {
      const names = [actor.name, actor.displayName, actor.role, ...(Array.isArray(actor.aliases) ? actor.aliases : [])].map(entry => text(entry)).filter(Boolean);
      const actorItems = controlledItemDescriptorsForActor(session, actor);
      return [
        { id: actor.instanceId, kind: 'actor', names, present: true, current: true },
        ...actorItems
      ];
    });
    descriptors.push(...Object.entries(resolverContext.authoritativeEntities || {}).flatMap(([id, value]) => {
      if (value?.locationId && value.locationId !== currentLocationId) return [];
      if (value?.areaId && value.areaId !== currentAreaId) return [];
      return [{ id, ...(value && typeof value === 'object' ? clone(value) : {}), current: value?.current !== false, present: value?.presence === undefined || value.presence === 'present' }];
    }), ...list(resolverContext.consequenceEntities));
    const deduped = new Map();
    descriptors.forEach(entity => {
      const key = `${text(entity?.kind, 'world-entity')}:${text(entity?.id)}`;
      if (!text(entity?.id)) return;
      const previous = deduped.get(key);
      deduped.set(key, previous ? {
        ...previous,
        ...entity,
        ...(previous.names || entity.names ? { names: [...new Set([...(previous.names || []), ...(entity.names || [])])] } : {})
      } : entity);
    });
    return [...deduped.values()];
  }

  function controlledItemDescriptorsForActor(session, actor) {
    return Object.entries(actor?.controlledItems || {}).map(([controlledItemId, entry]) => ({
      id: sessionV2.controlledItemAuthorityId(actor.instanceId, controlledItemId),
      kind: 'item',
      name: text(entry?.name, text(entry?.itemTypeId, controlledItemId)),
      ...(text(entry?.description) ? { description: text(entry.description) } : {}),
      ...(text(entry?.itemTypeId) ? { itemTypeId: text(entry.itemTypeId) } : {}),
      itemTemplateId: sessionV2.controlledItemTemplateId(actor.instanceId, controlledItemId, entry),
      quantity: entry?.quantity,
      ownerActorId: actor.instanceId,
      controlledItemId,
      source: 'controlled-items'
    }));
  }

  function classifyTurnActionV2(session, options = {}, runtimeContext = {}) {
    const input = turnInputV2(session, options, runtimeContext);
    const gateContext = {
      ...(runtimeContext.resolverContext || {}),
      consequenceEntities: consequenceEntityDescriptors(session, runtimeContext)
    };
    const gate = ruleResolver.requiresActionAssessment(input, gateContext);
    const intent = clone(gate.parsed.intent);
    if (gate.speechHint) {
      intent.parameters = {
        ...(intent.parameters || {}),
        speechHint: clone(gate.speechHint)
      };
    }
    return {
      input,
      intent,
      gate,
      ...(gate.speechHint ? { speechHint: gate.speechHint } : {}),
      requiresActionAssessment: !options.opening && gate.requiresAssessment
    };
  }


  function projectItemMetadata(item) {
    const data = item?.data && typeof item.data === 'object' ? item.data : {};
    const variants = list(data.legacyVariants).filter(variant => variant && typeof variant === 'object');
    const project = key => {
      if (data[key] !== undefined && data[key] !== null && data[key] !== '') return clone(data[key]);
      const values = variants.map(variant => variant[key]).filter(value => value !== undefined && value !== null && value !== '');
      if (!values.length) return undefined;
      const serialized = [...new Set(values.map(value => JSON.stringify(value)))];
      return serialized.length === 1 ? clone(values[0]) : undefined;
    };
    const category = project('category');
    const description = project('description');
    const effects = project('effects');
    return {
      ...(category !== undefined ? { category } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(effects !== undefined ? { effects } : {})
    };
  }

  function turnLocalBindings(groups) {
    const bindings = {};
    const project = (prefix, entries) => list(entries).map((entry, index) => {
      const ref = `${prefix}@${index + 1}`;
      bindings[ref] = {
        id: text(entry.id),
        kind: text(entry.kind, prefix),
        ...(text(entry.actorId) ? { actorId: text(entry.actorId) } : {}),
        ...(text(entry.resourceId) ? { resourceId: text(entry.resourceId) } : {})
      };
      return { ...entry, id: ref };
    });
    return { bindings, project };
  }

  function buildActionAdjudicationRequestV2(session, options = {}, runtimeContext = {}) {
    if (!sessionV2?.isSessionV2?.(session)) throw new Error('A Session v2 instance is required.');
    const transactionIdValue = text(options.transactionId);
    if (!transactionIdValue) throw new Error('Action adjudication requires a transactionId.');
    const classification = classifyTurnActionV2(session, options, runtimeContext);
    if (!classification.requiresActionAssessment) return null;
    const taskResolution = resolveEffectiveAiTask(runtimeContext.world, 'generateActionInfo');
    if (!taskResolution?.ok) {
      const error = new Error(taskResolution?.diagnostics?.join(' ') || 'generateActionInfo is invalid.');
      error.code = 'generate-action-info-invalid';
      error.recoverable = true;
      error.task = taskResolution?.task || null;
      throw error;
    }
    const resolverContext = runtimeContext.resolverContext || {};
    const sceneActorIds = new Set(list(session.scene.actorInstanceIds));
    const currentLocationId = session.locationState.currentLocationId;
    const currentAreaId = session.locationState.currentAreaId;
    const boundedRuleEntries = (entries, kind) => list(entries).map(entry => {
      const binding = kind === 'ability' ? ruleResolver.validAbilityCostBinding(entry, session.player.id) : null;
      return {
        id: text(entry?.id),
        kind,
        name: text(entry?.name),
        ...(text(entry?.description) ? { description: text(entry.description) } : {}),
        ...(kind === 'ability' && entry.cost !== undefined ? { cost: clone(entry.cost) } : {}),
        ...(binding ? { costBinding: { resourceCosts: binding.resourceCosts } } : {}),
        ...(Number.isFinite(Number(entry?.modifier)) ? { modifier: Number(entry.modifier) } : {})
      };
    }).filter(entry => entry.id);
    const local = turnLocalBindings();
    const actorEntities = local.project('actor', [
      {
        id: session.player.id, kind: 'actor', name: session.player.name, current: true,
        statusIds: list(session.player.statuses).filter(status => statusLifecycle.isStatusActive(status, session.turn)).map(status => text(status.id || status))
      },
      ...(session.actorInstances || []).filter(actor => (
        actor.presence === 'present'
        && actor.locationId === currentLocationId
        && actor.areaId === currentAreaId
        && sceneActorIds.has(actor.instanceId)
      )).map(actor => ({
        id: actor.instanceId, kind: 'actor', name: actor.name,
        ...(text(actor.role) ? { role: boundedText(actor.role, 120) } : {}),
        ...(text(actor.summary) ? { summary: boundedText(actor.summary, 320) } : {}),
        presence: actor.presence, capabilities: clone(actor.capabilities || {}),
        statusIds: list(actor.statuses).filter(status => statusLifecycle.isStatusActive(status, session.turn)).map(status => text(status.id || status))
      }))
    ]);
    const actorRefById = new Map(Object.entries(local.bindings)
      .filter(([, binding]) => binding.kind === 'actor')
      .map(([ref, binding]) => [binding.id, ref]));
    const softInterpretationContext = interpretationContext(session, runtimeContext, actorRefById);
    const itemEntities = local.project('item', [
      ...list(session.player.inventory).map(item => ({
        id: item.stackId,
        kind: 'item',
        name: item.name,
        quantity: item.quantity,
        ...projectItemMetadata(item)
      })),
      ...(session.actorInstances || [])
        .filter(actor => actor.presence === 'present'
          && actor.locationId === currentLocationId
          && actor.areaId === currentAreaId
          && sceneActorIds.has(actor.instanceId)
          && session.scene?.actorInteractionModes?.[actor.instanceId] === 'present')
        .flatMap(actor => controlledItemDescriptorsForActor(session, actor))
    ]);
    const hazardEntities = local.project('hazard', Object.entries(resolverContext.hazards || {})
      .filter(([, value]) => value?.reachable !== false)
      .map(([id, value]) => ({ id: id.startsWith('hazard:') ? id : `hazard:${id}`, kind: 'hazard', ...clone(value) })));
    const skills = local.project('skill', boundedRuleEntries(session.player.skills, 'skill'));
    const attributes = local.project('attribute', boundedRuleEntries(session.player.attributes, 'attribute'));
    const abilities = local.project('ability', boundedRuleEntries(session.player.abilities, 'ability'))
      .map(({ modifier, ...ability }) => ability);
    const mechanicsSources = local.project('mechanics', [{
      id: `world-mechanics:${text(taskResolution.task?.sourceHash, taskResolution.task?.taskName)}`,
      kind: 'mechanics-source',
      name: text(taskResolution.task?.taskName, 'generateActionInfo'),
      sourceRef: text(taskResolution.task?.sourceRef),
      sourceHash: text(taskResolution.task?.sourceHash)
    }, ...(() => {
      const secondary = resolveEffectiveAiTask(runtimeContext.world, 'generateNPCUpdates');
      const custom = secondary?.ok && secondary.task?.rawContent && typeof secondary.task.rawContent === 'object'
        ? secondary.task.rawContent.custom
        : null;
      if (typeof custom !== 'string' || !custom.trim()) return [];
      const fragmentSourceRef = `${text(secondary.task.sourceRef)}/custom`;
      return [{
        id: `world-mechanics-fragment:${aiTaskRuntime.taskContentHash(custom)}`,
        kind: 'mechanics-source',
        name: 'generateNPCUpdates.custom',
        content: custom,
        sourceRef: fragmentSourceRef,
        sourceHash: aiTaskRuntime.taskContentHash(custom)
      }];
    })()]);
    const resources = local.project('resource', [
      ...list(session.player.resources).map(resource => ({
        id: `${session.player.id}:resource:${text(resource?.id)}`,
        resourceId: text(resource?.id),
        actorId: session.player.id,
        kind: 'resource',
        name: text(resource?.name, resource?.id),
        current: resource?.current,
        ...(Number.isFinite(resource?.max) ? { max: resourceAuthority.effectiveResourceMax(session, session.player.id, resource) } : {})
      })),
      ...list(session.actorInstances).filter(actor => actorRefById.has(actor.instanceId)).flatMap(actor => list(actor.resources).map(resource => ({
        id: `${actor.instanceId}:resource:${text(resource?.id)}`,
        resourceId: text(resource?.id),
        actorId: actor.instanceId,
        kind: 'resource',
        name: text(resource?.name, resource?.id),
        current: resource?.current,
        ...(Number.isFinite(resource?.max) ? { max: resource.max } : {})
      })))
    ].filter(resource => resource.resourceId)).map(resource => ({
      ...resource,
      actorId: actorRefById.get(resource.actorId),
      resourceId: resource.id
    }));
    const itemRefById = new Map(Object.entries(local.bindings)
      .filter(([, binding]) => binding.kind === 'item')
      .map(([ref, binding]) => [binding.id, ref]));
    const authoritativeEntities = [
      { id: 'input:player-action', kind: 'input', rawText: classification.intent.rawText },
      ...actorEntities,
      { id: currentLocationId, kind: 'location', current: true },
      { id: currentAreaId, kind: 'area', current: true },
      ...itemEntities,
      ...resources,
      ...mechanicsSources,
      ...Object.entries(resolverContext.authoritativeEntities || {})
        .filter(([, value]) => !value?.locationId || value.locationId === currentLocationId)
        .filter(([, value]) => !value?.areaId || value.areaId === currentAreaId)
        .map(([id, value]) => ({ id, ...clone(value) })),
      ...hazardEntities
    ].filter(entry => entry.id);
    return {
      contractVersion: 1,
      transactionId: transactionIdValue,
      task: taskResolution.task,
      taskDiagnostics: taskResolution.diagnostics,
      playerAction: classification.intent.rawText,
      planningGuidance: list(options.planningGuidance).map(value => boundedText(value, 900)).slice(0, 12),
      interpretationContext: softInterpretationContext,
      parsedIntent: classification.intent,
      routingSignals: {
        reason: text(classification.gate?.reason, 'freeform-semantic-assessment')
      },
      bindingRefs: local.bindings,
      authoritativeContext: {
        currentLocationId,
        currentAreaId,
        softPropSources: eligibleSoftPropSources(session),
        softProps: availableSoftProps(session).map(prop => clone(prop)),
        sceneActorRefs: list(session.scene.actorInstanceIds).map(id => actorRefById.get(text(id))).filter(Boolean),
        entities: authoritativeEntities,
        playerCandidates: { skills, attributes, abilities },
        mechanicsSourceRefs: mechanicsSources.map(source => source.id),
        equipment: list(session.player.equipment).map(entry => ({
          itemRef: itemRefById.get(text(entry.stackId)),
          slotId: text(entry.slotId)
        })).filter(entry => entry.itemRef)
      }
    };
  }

  function movementLocations(runtimeContext = {}) {
    const worldMap = runtimeContext.world?.worldMap || runtimeContext.world?.map || {};
    const sources = [
      ...list(runtimeContext.locationCatalog),
      ...list(runtimeContext.resolverContext?.locationCatalog),
      ...list(runtimeContext.storyStart?.locations),
      ...list(worldMap.locations)
    ].filter(location => location?.known !== false && location?.visibility !== 'hidden');
    const byId = new Map();
    sources.forEach(location => {
      const id = text(location?.id);
      if (id && !byId.has(id)) byId.set(id, location);
    });
    return [...byId.values()];
  }

  function movementPlace(session, runtimeContext, locationId, areaId) {
    const locations = movementLocations(runtimeContext);
    let location = locations.find(entry => text(entry?.id) === text(locationId)) || null;
    let area = location
      ? list(location.areas).find(entry => text(entry?.id) === text(areaId)) || null
      : null;
    if (!area && !location && text(areaId)) {
      for (const candidate of locations) {
        const match = list(candidate.areas).find(entry => text(entry?.id) === text(areaId));
        if (match) {
          area = match;
          if (!location) location = candidate;
          break;
        }
      }
    }
    const overlay = session.locationState?.sessionAreaOverlays?.[text(areaId)] || {};
    return {
      locationId: text(locationId),
      locationName: text(location?.name || overlay.locationName),
      locationSummary: boundedText(location?.publicSummary || location?.summary, 600),
      areaId: text(areaId),
      areaName: text(area?.name || overlay.name),
      areaSummary: boundedText(area?.publicSummary || area?.summary || overlay.summary, 600)
    };
  }

  function resolvedMovementContext(session, resolution, runtimeContext = {}, fallbackTail = '') {
    const approvedOp = [...list(resolution?.approvedOps)].reverse().find(op => op.kind === 'player.move');
    if (!approvedOp) return null;
    const movementKind = text(resolution?.intent?.kind);
    const actorIds = new Set(list(session.scene?.actorInstanceIds).map(text));
    const currentSceneActorsBefore = list(session.actorInstances)
      .filter(actor => actorIds.has(text(actor.instanceId)) && actor.presence !== 'destroyed')
      .map(actor => ({
        instanceId: text(actor.instanceId),
        templateId: text(actor.templateId),
        name: text(actor.name),
        role: text(actor.role),
        summary: boundedText(actor.summary, 320),
        interactionMode: text(session.scene?.actorInteractionModes?.[actor.instanceId], 'present'),
        hardLocation: {
          locationId: text(actor.locationId),
          areaId: text(actor.areaId),
          presence: text(actor.presence, 'present')
        }
      }));
    const before = movementPlace(
      session,
      runtimeContext,
      session.locationState.currentLocationId,
      session.locationState.currentAreaId
    );
    const after = movementPlace(session, runtimeContext, approvedOp.locationId, approvedOp.areaId);
    const actorMoveById = new Map(list(resolution?.approvedOps)
      .filter(op => op.kind === 'actor.move')
      .map(op => [text(op.actorInstanceId), op]));
    const actorStatesAfter = currentSceneActorsBefore.map(actor => {
      const move = actorMoveById.get(actor.instanceId);
      return {
        instanceId: actor.instanceId,
        name: actor.name,
        moved: Boolean(move),
        travelsWithPlayer: Boolean(move
          && text(move.locationId) === after.locationId
          && text(move.areaId) === after.areaId),
        hardLocation: move ? {
          locationId: text(move.locationId),
          areaId: text(move.areaId),
          presence: text(move.presence, actor.hardLocation.presence)
        } : clone(actor.hardLocation)
      };
    });
    const departurePlace = movementKind === 'travel'
      ? 'current scene and Location'
      : 'current Area';
    const departureGuidance = currentSceneActorsBefore.length
      ? 'Continue from softContinuity and include at least one natural social departure beat involving one or more relevant current interaction Actors before leaving. Do not force every Actor to respond, and do not invent a block, relationship change, emotion, promise, permanent farewell, or future plan.'
      : `Continue from softContinuity and show the player character concluding or leaving the ${departurePlace} without inventing an NPC solely to provide a social departure response.`;
    return {
      kind: movementKind,
      before,
      after,
      approvedOp: clone(approvedOp),
      currentSceneActorsBefore,
      actorStatesAfter,
      actorMovementBoundary: 'An Actor moves only when fixedResolution contains an actor.move for that Actor. Every Actor marked moved:false remains at the supplied hardLocation and does not accompany the player.',
      softContinuity: sceneContinuityCapsule(session, fallbackTail, currentSceneActorsBefore),
      semanticOrder: [
        'Before: current Location, Area, scene Actors, and the last visible interaction.',
        'Player Intent: the submitted MOVE or TRAVEL choice.',
        'Resolved Result: only the approved player.move and fixedResolution.',
        'After: the supplied destination Location and Area, plus actorStatesAfter for every prior scene Actor.'
      ],
      qualityBoundary: 'Departure, transition, journey, and arrival beats are soft generation targets. Missing or compressed beats may produce a warning at most; they never authorize repair, fallback, StateOps, or a whole-turn failure.',
      departureGuidance,
      guidance: movementKind === 'move'
        ? [
            departureGuidance,
            'Describe only a brief supported transition within the same Location.',
            'End with arrival in the destination Area and use its supplied public details.'
          ]
        : [
            departureGuidance,
            'Include at least one supported journey or transition beat using only facts supplied in this brief.',
            'End with arrival in the destination Location and use its supplied public details.'
          ]
    };
  }

  function confirmedCombatContext(session, resolution, timestamp, suppliedPreview = null) {
    const assessment = resolution?.assessment;
    const approvedOps = list(resolution?.approvedOps);
    const actorById = (state, id) => id === 'player' || id === state?.player?.id
      ? state?.player
      : list(state?.actorInstances).find(actor => actor.instanceId === id);
    const actorId = (state, id) => {
      const owner = actorById(state, id);
      return owner ? text(owner.id || owner.instanceId) : '';
    };
    const healthResourceId = owner => {
      const matches = list(owner?.resources).filter(resource => resource?.resourceRole === 'health');
      return matches.length === 1 ? text(matches[0].id) : '';
    };
    const mortalityActorId = op => {
      const rawId = op?.kind === 'combat.damage'
        ? op.targetActorId
        : op?.kind === 'actor.despawn' ? op.actorInstanceId : op.actorId;
      return actorId(session, rawId);
    };
    const isMortalityOperation = op => {
      if (op?.kind === 'combat.damage' || op?.kind === 'resource.adjust') {
        const owner = actorById(session, op.kind === 'combat.damage' ? op.targetActorId : op.actorId);
        return Boolean(owner) && healthResourceId(owner) === text(op.resourceId);
      }
      return (op?.kind === 'status.add' && ['dying', 'dead'].includes(op.status?.id))
        || (op?.kind === 'status.remove' && op.statusId === 'dying')
        || (op?.kind === 'actor.despawn' && op.finalState === 'dead');
    };
    const hasMortalityOp = approvedOps.some(isMortalityOperation);
    const attempts = list(resolution?.actionSet?.attempts).length
      ? list(resolution.actionSet.attempts)
      : [{
          attemptId: `${text(resolution?.transactionId)}:attempt:1`,
          actorId: text(resolution?.intent?.actorId, session.player.id),
          resolution: { checks: list(resolution?.checks), approvedOps }
        }];
    const attackChecks = attempts.flatMap(attempt => list(attempt?.resolution?.checks)
      .filter(entry => entry?.kind === 'attack'));
    const check = attackChecks[0] || null;
    if (!check && !hasMortalityOp) return null;
    const targetId = text(
      check?.targetId
      || assessment?.checkSpec?.targetId
      || assessment?.normalizedIntent?.targetId
      || assessment?.targetRefs?.[0]?.id
    );
    const target = actorById(session, targetId);
    const attacker = actorById(session, check?.actorId || resolution?.intent?.actorId);
    let appliedOps = [];
    let preview = suppliedPreview;
    if (approvedOps.length && !preview) {
      preview = stateReducer.applyStateOps(session, approvedOps, {
        transactionId: `narrative-preview:${resolution.transactionId}`,
        timestamp,
        checks: resolution.checks
      });
      if (!preview.ok) return null;
    }
    appliedOps = list(preview?.appliedOps);
    const operationTransitions = list(preview?.operationTransitions);
    const transitionByOpId = new Map(operationTransitions.map(transition => [transition?.opId, transition]));
    const healthEvidenceFor = (ownerId, resourceId = '') => {
      const matches = transition => (
        transition?.actorId === ownerId || transition?.targetActorId === ownerId
      ) && (!resourceId || transition.resourceId === resourceId || transition.health?.resourceId === resourceId)
        && ((Number.isFinite(transition.before) && Number.isFinite(transition.after))
          || (Number.isFinite(transition.health?.before) && Number.isFinite(transition.health?.after)));
      const direct = operationTransitions.filter(transition => matches(transition)
        && Number.isFinite(transition.before) && Number.isFinite(transition.after)).at(-1);
      const transition = direct || operationTransitions.filter(matches).at(-1);
      const source = transition && Number.isFinite(transition.before) && Number.isFinite(transition.after)
        ? transition
        : transition?.health;
      return transition
        ? {
            resourceId: text(source.resourceId || transition.resourceId), before: source.before, after: source.after,
            ...(Number.isFinite(source.max) ? { max: source.max } : {})
          }
        : null;
    };
    const diagnosticCode = list(resolution.diagnostics)
      .map(entry => text(entry?.code))
      .find(code => code.startsWith('combat-health-authority-'));
    const targetHealthAuthorities = list(target?.resources).filter(resource => resource?.resourceRole === 'health' && Number.isFinite(resource.current));
    const groups = new Map();
    for (const op of appliedOps) {
      if (!isMortalityOperation(op)) continue;
      const canonicalId = mortalityActorId(op);
      if (!canonicalId) continue;
      if (!groups.has(canonicalId)) groups.set(canonicalId, []);
      groups.get(canonicalId).push(op);
    }
    const mortalityConsequences = [...groups.entries()]
      .sort(([left], [right]) => left.localeCompare(right, 'en'))
      .map(([canonicalId, operations]) => {
        const canonical = actorById(session, canonicalId);
        if (!canonical) return null;
        const playerId = actorId(session, 'player');
        const formalDeath = operations.some(op => (
          canonicalId === playerId && op.kind === 'status.add' && op.status?.id === 'dead'
        ) || (
          canonicalId !== playerId && op.kind === 'actor.despawn' && op.finalState === 'dead'
        ));
        const enteredDying = operations.some(op => op.kind === 'status.add' && op.status?.id === 'dying');
        const ownerBefore = actorById(session, canonicalId);
        const healthId = operations.find(op => ['combat.damage', 'resource.adjust'].includes(op.kind))?.resourceId || healthResourceId(ownerBefore);
        const health = healthEvidenceFor(canonicalId, healthId);
        const recoveredFromDying = operations.some(op => op.kind === 'status.remove' && op.statusId === 'dying')
          && Number.isFinite(health?.after)
          && health.after > 0
          && !formalDeath;
        const consequence = {
          actor: { id: canonicalId, name: text(canonical.name) },
          enteredDying,
          recoveredFromDying,
          formalDeath,
          appliedOpIds: operations.map(op => text(op.opId)).filter(Boolean)
        };
        if (operations.some(op => ['combat.damage', 'resource.adjust'].includes(op.kind)) && health) {
          consequence.healthTransition = {
            resourceId: health.resourceId || healthId,
            before: health.before,
            after: health.after
          };
        }
        return enteredDying || recoveredFromDying || formalDeath ? consequence : null;
      })
      .filter(Boolean);
    const mortalityCauseOpId = op => text(op?.status?.data?.causedByOpId || op?.causedByOpId);
    const directMortalityOpsForAttempt = (attempt, targetActorId) => {
      const attemptOps = list(attempt?.resolution?.approvedOps);
      const attemptOpIds = new Set(attemptOps.map(op => text(op?.opId)).filter(Boolean));
      const localAppliedOpIds = new Set(appliedOps
        .filter(op => attemptOpIds.has(text(op?.opId)))
        .map(op => text(op?.opId)));
      return appliedOps.filter(op => {
        if (!isMortalityOperation(op) || mortalityActorId(op) !== targetActorId) return false;
        const isAttemptLocal = localAppliedOpIds.has(text(op?.opId));
        const isCauseBound = Boolean(mortalityCauseOpId(op) && attemptOpIds.has(mortalityCauseOpId(op)));
        if (!isAttemptLocal && !isCauseBound) return false;
        const formalDeath = (op.kind === 'status.add' && op.status?.id === 'dead')
          || (op.kind === 'actor.despawn' && op.finalState === 'dead');
        return !formalDeath || Boolean(mortalityCauseOpId(op));
      });
    };
    const combatResults = attempts.flatMap(attempt => list(attempt?.resolution?.checks)
      .filter(entry => entry?.kind === 'attack')
      .map(attackCheck => {
        const attackTargetId = text(attackCheck.targetId);
        const attackAttackerId = text(attackCheck.actorId, attempt.actorId);
        const attackAttacker = actorById(session, attackAttackerId);
        const attackTarget = actorById(session, attackTargetId);
        const attemptOps = list(attempt?.resolution?.approvedOps);
        const approved = attemptOps.find(op => op.kind === 'combat.damage' && op.checkId === attackCheck.checkId)
          || approvedOps.find(op => op.kind === 'combat.damage' && op.checkId === attackCheck.checkId);
        const applied = appliedOps.find(op => op.kind === 'combat.damage' && op.checkId === attackCheck.checkId);
        const sourceOp = attemptOps.find(op => op.kind === 'combat.damage' && op.checkId === attackCheck.checkId && op.attackerId === attackAttackerId && op.targetActorId === attackTargetId && op.sourceRef)
          || (applied?.attackerId === attackAttackerId && applied?.targetActorId === attackTargetId ? applied : null);
        const sourceAbility = sourceOp?.sourceRef && list(attackAttacker?.abilities).find(ability => ability?.id === sourceOp.sourceRef);
        const transition = transitionByOpId.get(applied?.opId);
        const health = transition && Number.isFinite(transition.before) && Number.isFinite(transition.after)
          ? {
              resourceId: text(transition.resourceId), before: transition.before, after: transition.after,
              ...(Number.isFinite(transition.max) ? { max: transition.max } : {})
            }
          : null;
        const attemptOpIds = new Set(attemptOps.map(op => text(op?.opId)).filter(Boolean));
        const directMortalityOps = directMortalityOpsForAttempt(attempt, attackTargetId);
        const enteredDying = directMortalityOps.some(op => op.kind === 'status.add' && op.status?.id === 'dying');
        const formalDeath = directMortalityOps.some(op => (
          op.kind === 'status.add' && op.status?.id === 'dead'
        ) || (
          op.kind === 'actor.despawn' && op.finalState === 'dead'
        ));
        const directHealth = directMortalityOps
          .map(op => transitionByOpId.get(text(op?.opId)))
          .filter(Boolean)
          .map(transition => transition && Number.isFinite(transition.before) && Number.isFinite(transition.after)
            ? transition
            : transition?.health)
          .find(Boolean);
        const recoveredFromDying = directMortalityOps.some(op => op.kind === 'status.remove' && op.statusId === 'dying')
          && Number.isFinite(directHealth?.after)
          && directHealth.after > 0
          && !formalDeath;
        const appliedDamage = Number.isFinite(transition?.appliedDamage)
          ? transition.appliedDamage
          : health ? Math.max(0, health.before - health.after) : 0;
        return {
          attemptId: text(attempt.attemptId),
          checkId: text(attackCheck.checkId),
          attacker: attackAttacker ? { id: text(attackAttacker.id || attackAttacker.instanceId), name: text(attackAttacker.name) } : null,
          target: attackTarget ? { id: attackTargetId, name: text(attackTarget.name) } : null,
          check: clone(attackCheck),
          outcome: text(attackCheck.outcome) || null,
          ...(sourceAbility ? { means: { abilityRef: sourceOp.sourceRef, name: boundedText(sourceAbility.name, 120) } } : {}),
          approvedDamage: Number.isFinite(approved?.amount) ? approved.amount : 0,
          appliedDamage,
          ...(health ? { health } : {}),
          enteredDying,
          recoveredFromDying,
          formalDeath
        };
      }));
    const primaryResult = combatResults[0] || null;
    const targetConsequence = mortalityConsequences.find(entry => entry.actor.id === actorId(session, targetId));
    const enteredDying = primaryResult ? primaryResult.enteredDying : Boolean(targetConsequence?.enteredDying);
    const recoveredFromDying = primaryResult ? primaryResult.recoveredFromDying : Boolean(targetConsequence?.recoveredFromDying);
    const formalDeath = primaryResult ? primaryResult.formalDeath : Boolean(targetConsequence?.formalDeath);
    const additionalConsequences = combatResults.slice(1).map(result => ({
      attacker: clone(result.attacker),
      target: clone(result.target),
      check: clone(result.check),
      approvedDamage: result.approvedDamage,
      appliedDamage: result.appliedDamage
    }));
    return {
      attacker: primaryResult?.attacker || (attacker ? { id: text(attacker.id || attacker.instanceId), name: text(attacker.name) } : null),
      target: primaryResult?.target || (target ? { id: targetId, name: text(target.name) } : null),
      ...(primaryResult?.check ? { check: clone(primaryResult.check) } : check ? { check: clone(check) } : {}),
      approvedDamage: primaryResult?.approvedDamage || 0,
      appliedDamage: primaryResult?.appliedDamage || 0,
      ...(primaryResult?.health ? { healthTransition: clone(primaryResult.health) } : {}),
      enteredDying,
      recoveredFromDying,
      formalDeath,
      ...(combatResults.length ? { combatResults: clone(combatResults) } : {}),
      ...(mortalityConsequences.length ? { mortalityConsequences } : {}),
      ...(additionalConsequences.length ? { additionalConsequences } : {}),
      healthAuthority: diagnosticCode
        ? diagnosticCode.replace('combat-health-authority-', '')
        : targetHealthAuthorities.length === 1
          ? 'available'
          : targetHealthAuthorities.length > 1 ? 'ambiguous' : 'unavailable'
    };
  }

  function bindResolutionToNarrative(transaction, resolution, session, runtimeContext = {}) {
    const resolvedKind = text(resolution?.intent?.kind, transaction.plan.kind);
    transaction.plan.intent = clone(resolution.intent);
    if (['move', 'travel'].includes(resolvedKind)) transaction.plan.kind = resolvedKind;
    transaction.intent = {
      ...transaction.intent,
      kind: resolvedKind,
      action: text(resolution?.intent?.rawText, transaction.intent.action)
    };
    transaction.plan.ruling = {
      status: resolution.ruling.status,
      reason: resolution.ruling.reason,
      semantics: clone(resolution.semantics),
      checks: clone(resolution.checks),
      approvedOps: clone(resolution.approvedOps)
    };
    const resolutionFacts = clone(resolution.narrativeContract.requiredFacts);
    const openingIdentity = resolvedKind === 'opening' ? transaction.plan.narrativeBrief.playerIdentityContract : null;
    const openingFacts = openingIdentity ? [
      {
        id: 'F_PLAYER_IDENTITY',
        text: `Use the canonical player identity for ${text(openingIdentity.player?.name, 'the player')}; adapt any conflicting Story Start protagonist identity to the supplied archetype, background, goal, traits, and hard facts.`,
        sourceRefs: ['session.player']
      },
      {
        id: 'F_OPENING_AGENCY',
        text: 'Fully establish and sequentially unfold the immediate opening situation. A genuine consequential Player decision is only the end boundary after sufficient scene development, never an early generation objective; do not invent one when the source has none.',
        sourceRefs: ['session.player']
      }
    ] : [];
    const requiredFacts = [...openingFacts, ...resolutionFacts.filter(fact => !openingFacts.some(entry => entry.id === fact.id))];
    transaction.plan.requiredFacts = requiredFacts;
    transaction.plan.narrativeBrief.requiredFacts = requiredFacts;
    const requiredActors = list(resolution.narrativeContract.requiredActors).map(actor => ({
      id: actor.instanceId,
      entityId: actor.templateId,
      name: actor.name,
      hardFacts: [],
      capabilities: clone(actor.capabilities || { canMove: null, canSpeak: null, canRespond: null }),
      source: 'story-start'
    }));
    const sceneActors = list(resolution.narrativeContract.sceneActors).map(actor => ({
      id: actor.instanceId,
      entityId: actor.templateId,
      name: actor.name,
      hardFacts: [],
      capabilities: clone(actor.capabilities || { canMove: null, canSpeak: null, canRespond: null }),
      source: 'session'
    }));
    const authorizedEntries = structuredSceneEntryActors(session, resolution);
    const availableById = new Map(list(transaction.plan.narrativeBrief.availableCharacters).map(actor => [text(actor.id || actor.instanceId), actor]));
    authorizedEntries.forEach(actor => availableById.set(text(actor.instanceId), {
      id: text(actor.instanceId),
      entityId: text(actor.templateId),
      name: text(actor.name),
      role: text(actor.role),
      summary: text(actor.summary),
      hardFacts: list(actor.hardFacts),
      capabilities: clone(actor.capabilities || {}),
      source: 'structured-scene-entry'
    }));
    transaction.plan.narrativeBrief.availableCharacters = [...availableById.values()];
    transaction.plan.scenePolicy.allowedEnterCharacterIds = authorizedEntries.map(actor => text(actor.instanceId));
    transaction.plan.narrativeBrief.scenePolicy.allowedEnterCharacterIds = clone(transaction.plan.scenePolicy.allowedEnterCharacterIds);
    const sceneOp = list(resolution.approvedOps).find(op => op.kind === 'scene.set');
    if (sceneOp || requiredActors.length || list(resolution.narrativeContract.forbiddenActorTemplateIds).length) {
      const requiredTemplateIds = new Set(requiredActors.map(actor => actor.entityId));
      const forbiddenTemplateIds = new Set(list(resolution.narrativeContract.forbiddenActorTemplateIds).map(text));
      const finalSceneIds = new Set(list(sceneOp?.actorInstanceIds).map(text));
      const foregroundById = new Map([
        ...list(transaction.plan.narrativeBrief.foregroundCharacters).filter(actor => (
          text(actor.id) === text(transaction.plan.scenePolicy.playerId)
          || finalSceneIds.has(text(actor.id))
        )),
        ...sceneActors,
        ...requiredActors
      ].map(actor => [text(actor.id), actor]));
      transaction.plan.narrativeBrief.foregroundCharacters = [...foregroundById.values()];
      transaction.plan.narrativeBrief.availableCharacters = list(transaction.plan.narrativeBrief.availableCharacters)
        .filter(actor => {
          const templateId = text(actor.entityId || actor.id);
          return !requiredTemplateIds.has(templateId) && !forbiddenTemplateIds.has(templateId);
        });
      if (sceneOp) {
        transaction.plan.scenePolicy.currentCharacterIds = clone(sceneOp.actorInstanceIds);
        transaction.plan.narrativeBrief.scenePolicy.currentCharacterIds = clone(sceneOp.actorInstanceIds);
      }
      transaction.plan.narrativeBrief.openingFallback = {
        ...(transaction.plan.narrativeBrief.openingFallback || {}),
        characterNames: requiredActors.map(actor => actor.name)
      };
    }
    transaction.plan.narrativeBrief.forbiddenFacts = [...new Set([
      ...list(transaction.plan.narrativeBrief.forbiddenFacts),
      ...list(resolution.narrativeContract.forbiddenFacts)
    ])];
    transaction.plan.narrativeBrief.actionAssessment = clone(resolution.assessment || null);
    transaction.plan.narrativeBrief.actionScope = clone(resolution.actionScope);
    const narrativePreview = list(resolution.approvedOps).length ? stateReducer.applyStateOps(session, resolution.approvedOps, {
      transactionId: `narrative-preview:${resolution.transactionId}`,
      timestamp: text(transaction.timestamp, session.updatedAt),
      checks: resolution.checks
    }) : null;
    const appliedDirectionByOpId = new Map(list(narrativePreview?.operationTransitions)
      .filter(transition => transition?.kind === 'resource.adjust' && Number.isFinite(transition.before) && Number.isFinite(transition.after))
      .map(transition => [transition.opId, transition.after < transition.before ? 'loss' : transition.after > transition.before ? 'gain' : 'unchanged']));
    const annotateDirections = ops => list(ops).map(op => appliedDirectionByOpId.has(op?.opId)
      ? { ...clone(op), appliedDirection: appliedDirectionByOpId.get(op.opId) }
      : clone(op));
    if (narrativePreview?.ok && narrativePreview.session.encounter) {
      transaction.plan.narrativeBrief.encounter = encounterRuntime.projectEncounter(narrativePreview.session);
    }
    const combatContext = confirmedCombatContext(session, resolution, text(transaction.timestamp, session.updatedAt), narrativePreview);
    if (combatContext) {
      transaction.plan.narrativeBrief = contextBuilder.mergeConfirmedCombatContext(
        transaction.plan.narrativeBrief,
        combatContext
      );
    }
    transaction.plan.narrativeBrief.scene = {
      ...transaction.plan.narrativeBrief.scene,
      mode: resolvedKind
    };
    if (['move', 'travel'].includes(resolvedKind)) {
      const movementContext = resolvedMovementContext(
        session,
        resolution,
        runtimeContext,
        transaction.plan.narrativeBrief.previousTail
      );
      const authoritativeScene = movementContext?.after || movementPlace(
        session,
        runtimeContext,
        session.locationState.currentLocationId,
        session.locationState.currentAreaId
      );
      transaction.plan.narrativeBrief.scene = {
        ...transaction.plan.narrativeBrief.scene,
        mode: resolvedKind,
        location: text(authoritativeScene.areaName || authoritativeScene.locationName),
        locationId: authoritativeScene.locationId,
        locationName: authoritativeScene.locationName,
        locationSummary: authoritativeScene.locationSummary,
        areaId: authoritativeScene.areaId,
        areaName: authoritativeScene.areaName,
        areaSummary: authoritativeScene.areaSummary
      };
      if (movementContext) {
        transaction.plan.narrativeBrief.movementContext = movementContext;
        delete transaction.plan.narrativeBrief.softNarrativeContinuity;
        transaction.plan.narrativeBrief.previousTail = 'Use movementContext.softContinuity as the single recent-scene narrative capsule.';
        transaction.plan.narrativeBrief.continuity = [];
        transaction.plan.narrativeBrief.memoryContext = {
          ...transaction.plan.narrativeBrief.memoryContext,
          recentNarrative: []
        };
      } else {
        delete transaction.plan.narrativeBrief.movementContext;
      }
    }
    transaction.plan.narrativeBrief.fixedResolution = {
      ruling: clone(resolution.ruling),
      semantics: clone(resolution.semantics),
      actionScope: clone(resolution.actionScope),
      checks: clone(resolution.checks),
      approvedOps: annotateDirections(resolution.approvedOps),
      attempts: list(resolution.actionSet?.attempts).map(attempt => ({
        ...clone(attempt),
        resolution: { ...clone(attempt?.resolution), approvedOps: annotateDirections(attempt?.resolution?.approvedOps) }
      })),
      forbiddenNarrativeClaims: clone(resolution.actionScope?.forbiddenAuthoritativeOutcomes || [])
    };
  }

  function actionPerformanceContext(session, resolution) {
    if (text(resolution?.intent?.kind) === 'opening') return null;
    const assessment = resolution?.assessment || null;
    const speechHint = resolution?.intent?.parameters?.speechHint;
    const intendedSpeech = assessment?.normalizedIntent?.intendedSpeech || (
      speechHint?.mode === 'direct'
        ? { mode: 'direct', text: typeof speechHint.text === 'string' ? speechHint.text : '' }
        : null
    );
    const exactSpeechText = typeof intendedSpeech?.text === 'string' ? intendedSpeech.text : '';
    const speechText = text(exactSpeechText);
    const rawPlayerAction = String(resolution?.intent?.rawText ?? '');
    const execution = text(assessment?.normalizedIntent?.execution, 'execute');
    const playerUtterance = intendedSpeech
      && typeof intendedSpeech === 'object'
      && !Array.isArray(intendedSpeech)
      && text(intendedSpeech.mode) === 'direct'
      && speechText
      && rawPlayerAction.includes(speechText)
      && !['consideration', 'hypothetical'].includes(execution)
      ? {
          speakerId: text(session.player?.id, 'player'),
          text: exactSpeechText,
          authority: 'Trusted Player behavior for this Turn: enact the Player’s intended utterance. The source text is evidence of what the Player says; render its communicative meaning in the narrative output language. The utterance content is a character claim only and creates no Canon, title, relationship, Quest, StateOp, or other permanent truth.'
        }
      : null;
    const actorById = new Map([
      [text(session.player?.id, 'player'), session.player],
      ['player', session.player],
      ...list(session.actorInstances).map(actor => [text(actor.instanceId), actor])
    ]);
    const itemById = new Map(list(session.player?.inventory).map(item => [text(item.stackId), item]));
    const abilityById = new Map(list(session.player?.abilities).map(ability => [text(ability.id), ability]));
    const equippedBefore = new Set(list(session.player?.equipment).map(entry => text(entry.stackId)));
    const projectedEquipment = new Set(equippedBefore);
    const preparation = list(resolution.approvedOps)
      .filter(op => op.kind === 'equipment.equip' || op.kind === 'equipment.unequip')
      .map(op => {
        const item = itemById.get(text(op.stackId));
        if (op.kind === 'equipment.equip') projectedEquipment.add(text(op.stackId));
        else projectedEquipment.delete(text(op.stackId));
        return {
          kind: op.kind,
          stackId: text(op.stackId),
          itemName: text(item?.name, op.stackId),
          ...(op.kind === 'equipment.equip' ? { slotId: op.slotId === null ? null : text(op.slotId) } : {})
        };
      });
    const targets = list(assessment?.targetRefs).map(ref => {
      const actor = actorById.get(text(ref?.id));
      return {
        id: text(ref?.id),
        kind: text(ref?.kind, actor ? 'actor' : 'target'),
        name: text(actor?.name, ref?.id)
      };
    }).filter(ref => ref.id);
    const items = list(assessment?.itemRefs).map(ref => {
      const id = text(ref?.id);
      const item = itemById.get(id);
      return {
        stackId: id,
        itemTemplateId: text(item?.itemTemplateId),
        name: text(item?.name, id),
        possessed: Boolean(item),
        readiedBefore: equippedBefore.has(id),
        readiedForAction: projectedEquipment.has(id)
      };
    }).filter(item => item.stackId);
    const abilities = list(assessment?.abilityRefs).map(ref => {
      const ability = abilityById.get(text(ref?.id));
      return {
        id: text(ref?.id),
        name: text(ability?.name, ref?.id)
      };
    }).filter(ability => ability.id);
    const check = list(resolution.checks)[0];
    const scope = resolution.actionScope || {};
    return {
      authority: 'Turn-local performance guide derived from validated bindings and the fixed Resolver result. It guides prose only and authorizes no extra check or StateOp.',
      playerIntent: text(resolution.intent?.rawText),
      normalizedAction: text(assessment?.normalizedIntent?.action || resolution.intent?.kind),
      validatedMethod: text(assessment?.method),
      ...(playerUtterance ? { playerUtterance } : {}),
      targets,
      items,
      abilities,
      preparation,
      primaryRuleAction: {
        maximumCount: 1,
        handling: text(resolution.semantics?.handling),
        outcome: text(resolution.semantics?.outcome),
        rulingStatus: text(resolution.ruling?.status),
        ...(check ? {
          check: {
            checkId: text(check.checkId),
            kind: text(check.kind),
            skillId: text(check.skillId),
            difficulty: Number(check.difficulty),
            roll: Number(check.roll),
            total: Number(check.total),
            outcome: text(check.outcome)
          }
        } : {}),
        ...(resolution.ruling?.status === 'blocked' ? { blocker: text(resolution.ruling.reason) } : {})
      },
      authorityBoundary: {
        allowedNarrativeScope: list(scope.allowedNarrativeScope).map(text).filter(Boolean),
        forbiddenAuthoritativeOutcomes: list(scope.forbiddenAuthoritativeOutcomes).map(text).filter(Boolean)
      },
      enactmentOrder: [
        ...(playerUtterance
          ? ['Enact playerUtterance first as the canonical Player Actor speaking the intended utterance. Preserve its communicative meaning in the narrative output language; the source text is Player intent evidence, and its content is a spoken claim rather than established world truth.']
          : ['Enact the validated physical method or supplied reversible player behavior first, then show the fixed result.']),
        'Apply the one fixed primary rule action and its supplied outcome or blocker.',
        'Show a brief, reversible player-character bodily or emotional reaction when it improves immediacy, without creating an enduring motive, belief, promise, plan, preference, or relationship state.',
        'Let relevant present Scene Actors react immediately when they can observe the action, without creating permanent state.',
        'End on the concrete situation that now exists and return control to the player.'
      ],
      beatBoundary: 'One primary rule action may unfold across several narrative beats. Those beats must not add another check, another rule action, or any StateOp beyond fixedResolution.'
    };
  }

  function readableRuleName(session, check) {
    const id = text(check.skillId || check.attributeId || check.kind);
    const entry = [...list(session.player?.skills), ...list(session.player?.attributes)]
      .find(item => text(item?.id) === id);
    if (text(entry?.name)) return text(entry.name);
    const suffix = id.includes(':') ? id.slice(id.lastIndexOf(':') + 1) : id;
    return suffix.replace(/[-_]+/g, ' ').replace(/\b\w/g, character => character.toUpperCase()) || 'Check';
  }

  function projectCheckResults(session, checks) {
    return list(checks).map(check => {
      const roll = Number(check.roll);
      const total = Number(check.total);
      return {
        id: text(check.checkId),
        label: readableRuleName(session, check),
        roll,
        modifier: total - roll,
        total,
        dc: Number(check.difficulty),
        outcome: text(check.outcome)
      };
    });
  }

  function authoritativeActorDefinitions(runtimeContext = {}, session) {
    const storyStart = runtimeContext.storyStart || {};
    const configuredTemplates = runtimeContext.actorTemplates || {};
    const definitions = new Map();
    const add = (character, locationId, areaId, source) => {
      const templateId = text(character?.templateId || character?.entityId || character?.id);
      if (!templateId || templateId === text(session?.player?.replacesNpcId)) return;
      const entry = definitions.get(templateId) || {
        templateId,
        template: { ...(configuredTemplates[templateId] || {}), ...clone(character) },
        singletonNamed: Boolean(text(character?.entityId || character?.id)),
        placements: []
      };
      entry.template = { ...(configuredTemplates[templateId] || {}), ...entry.template, ...clone(character) };
      entry.singletonNamed = entry.singletonNamed || Boolean(text(character?.entityId || character?.id));
      if (text(locationId) && text(areaId)) {
        const placement = { locationId: text(locationId), areaId: text(areaId), source };
        if (!entry.placements.some(item => item.locationId === placement.locationId && item.areaId === placement.areaId)) {
          entry.placements.push(placement);
        }
      }
      definitions.set(templateId, entry);
    };
    list(storyStart.locations).forEach(location => {
      list(location?.areas).forEach(area => {
        list(area?.sceneCharacters).forEach(character => add(character, location.id, area.id, 'world-area'));
      });
    });
    const startLocationId = text(storyStart.startLocationId || storyStart.locationId, session?.locationState?.currentLocationId);
    const startAreaId = text(storyStart.startAreaId || storyStart.areaId, session?.locationState?.currentAreaId);
    list(storyStart.sceneCharacters).forEach(character => add(character, startLocationId, startAreaId, 'story-start'));
    list(storyStart.openingCharacters).forEach(character => add(character, startLocationId, startAreaId, 'story-start'));
    return Object.fromEntries([...definitions.entries()]);
  }

  function openingActorCandidateCatalog(definitions, locationId, narratorActors, actorRefs) {
    const catalog = [];
    const seenTemplateIds = new Set();
    for (const actor of list(narratorActors)) {
      if (actor.authority === 'canonical-player') continue;
      const aliases = [...actorRefs.refsByActorId.entries()]
        .filter(([, ref]) => ref === actor.id).map(([alias]) => alias);
      const templateId = aliases.find(alias => definitions[alias]) || '';
      if (templateId) seenTemplateIds.add(templateId);
      catalog.push({ ...clone(actor), ref: actor.id, ...(templateId ? { actorTemplateId: templateId } : {}), bindingRefs: aliases.slice(0, 12) });
    }
    const eligible = Object.values(definitions)
      .filter(definition => definition?.singletonNamed === true
        && list(definition.placements).some(placement => placement.locationId === text(locationId)))
      .sort((left, right) => text(left.templateId).localeCompare(text(right.templateId), 'en'));
    for (const definition of eligible) {
      if (catalog.length >= 32 || seenTemplateIds.has(definition.templateId) || actorRefs.refsByActorId.has(definition.templateId)) continue;
      const placement = list(definition.placements).find(entry => entry.locationId === text(locationId));
      const ref = `opening-candidate@${catalog.length + 1}`;
      actorRefs.materialization.actorIdsByRef.set(ref, definition.templateId);
      actorRefs.refsByActorId.set(definition.templateId, ref);
      actorRefs.refs[definition.templateId] = ref;
      const template = definition.template || {};
      catalog.push({
        ref,
        actorTemplateId: definition.templateId,
        bindingRefs: [definition.templateId],
        name: text(template.name, definition.templateId),
        ...(text(template.role || template.archetypeName) ? { role: text(template.role || template.archetypeName) } : {}),
        ...(text(template.summary || template.gmSummary || template.background) ? { summary: boundedText(template.summary || template.gmSummary || template.background, 520) } : {}),
        authoredLocationId: placement.locationId,
        authoredAreaId: placement.areaId,
        sourceRefs: list(template.sourceRefs).slice(0, 12)
      });
      seenTemplateIds.add(definition.templateId);
    }
    return catalog;
  }

  function structuredSceneEntryActors(session, resolution) {
    const playerMove = [...list(resolution?.approvedOps)].reverse().find(op => op.kind === 'player.move');
    const locationId = text(playerMove?.locationId, session.locationState?.currentLocationId);
    const areaId = text(playerMove?.areaId, session.locationState?.currentAreaId);
    const byId = new Map(list(session.actorInstances).map(actor => [text(actor.instanceId), actor]));
    const entries = [];
    for (const op of list(resolution?.approvedOps)) {
      let actor = null;
      if (op.kind === 'actor.spawn' && op.instance?.presence === 'present'
        && text(op.instance.locationId) === locationId && text(op.instance.areaId) === areaId) {
        actor = clone(op.instance);
      } else if (op.kind === 'actor.move'
        && text(op.locationId) === locationId && text(op.areaId) === areaId) {
        const existing = byId.get(text(op.actorInstanceId));
        const presence = op.presence === undefined ? text(existing?.presence) : text(op.presence);
        if (existing && presence === 'present') actor = { ...clone(existing), locationId, areaId, presence };
      }
      if (actor && !entries.some(entry => text(entry.instanceId) === text(actor.instanceId))) entries.push(actor);
    }
    return entries;
  }

  function resolveActorProposalAuthorities(transaction, narrativeStaged, session) {
    const baseDefinitions = transaction.authoritativeActorDefinitions || {};
    const definitions = { ...baseDefinitions };
    const blockedRefs = new Set();
    const resolvedRefs = new Set();
    const authorityBlockedCodes = [];
    const proposals = list(narrativeStaged.draft?.actorProposals)
      .filter(proposal => proposal?.sceneParticipant === true && text(proposal?.ref) && text(proposal?.name));

    for (const proposal of proposals) {
      const ref = text(proposal.ref);
      if (definitions[ref]) {
        resolvedRefs.add(ref);
      }
    }
    return {
      definitions,
      resolvedRefs,
      blockedRefs,
      authorityBlockedCodes: [...new Set(authorityBlockedCodes)]
    };
  }

  function buildNarratorActorRefs(session, brief) {
    const playerId = text(session.player?.id, 'player');
    const actorsByInstanceId = new Map(list(session.actorInstances).map(actor => [text(actor.instanceId), actor]));
    const actorsByTemplateId = new Map();
    list(session.actorInstances).forEach(actor => {
      const templateId = text(actor.templateId);
      if (!templateId) return;
      if (!actorsByTemplateId.has(templateId)) actorsByTemplateId.set(templateId, []);
      actorsByTemplateId.get(templateId).push(actor);
    });
    const sceneModes = session.scene?.actorInteractionModes || {};
    const currentLocationId = text(session.locationState?.currentLocationId);
    const currentAreaId = text(session.locationState?.currentAreaId);
    const isAtCurrentPair = actor => actor?.presence === 'present'
      && text(actor.locationId) === currentLocationId
      && text(actor.areaId) === currentAreaId;
    const currentSceneIds = list(session.scene?.actorInstanceIds).map(text).filter(id => {
      const actor = actorsByInstanceId.get(id);
      if (!actor) return true;
      const mode = text(sceneModes[id], 'present');
      return mode === 'reachable' ? actor.presence !== 'destroyed' : mode === 'present' && isAtCurrentPair(actor);
    });
    const collected = new Map();
    const order = [];
    const add = (source, character = {}) => {
      const suppliedId = text(character.instanceId || character.id || character.entityId || character.templateId);
      if (!suppliedId) return;
      let stableId = suppliedId === playerId || suppliedId === 'player' ? playerId : suppliedId;
      const directActor = actorsByInstanceId.get(stableId);
      const templateMatches = actorsByTemplateId.get(text(character.templateId || character.entityId || character.id)) || [];
      if (!directActor && templateMatches.length === 1) stableId = text(templateMatches[0].instanceId);
      const canonicalActor = actorsByInstanceId.get(stableId);
      if (canonicalActor && text(sceneModes[stableId], currentSceneIds.includes(stableId) ? 'present' : '') === 'present' && !isAtCurrentPair(canonicalActor)) return;
      const existing = collected.get(stableId) || {
        stableId,
        aliases: new Set(),
        source,
        data: {}
      };
      [
        suppliedId,
        stableId,
        text(character.id),
        text(character.entityId),
        text(character.instanceId),
        text(character.templateId),
        text(canonicalActor?.instanceId),
        text(canonicalActor?.templateId)
      ].filter(Boolean).forEach(alias => existing.aliases.add(alias));
      existing.data = {
        ...existing.data,
        ...clone(character),
        ...(canonicalActor ? clone(canonicalActor) : {})
      };
      if (source === 'player' || existing.source !== 'player') existing.source = source;
      if (!collected.has(stableId)) order.push(stableId);
      collected.set(stableId, existing);
    };
    add('player', session.player);
    list(brief.foregroundCharacters).forEach(character => add('foreground', character));
    currentSceneIds.forEach(id => add('scene', actorsByInstanceId.get(id)));
    list(brief.availableCharacters).forEach(character => add('available', character));
    list(brief.characterContexts).forEach(character => add('context', character));

    const actorIdsByRef = new Map();
    const refsByActorId = new Map();
    const narratorActors = order.map((stableId, index) => {
      const collectedActor = collected.get(stableId);
      const actor = collectedActor.data;
      const ref = `actor@${index + 1}`;
      actorIdsByRef.set(ref, stableId);
      collectedActor.aliases.forEach(alias => refsByActorId.set(alias, ref));
      const interactionMode = stableId === playerId
        ? 'present'
        : text(sceneModes[stableId], currentSceneIds.includes(stableId) ? 'present' : 'available');
      return {
        id: ref,
        name: text(actor.name, stableId === playerId ? 'Player' : stableId),
        ...(text(actor.role || actor.archetypeName) ? { role: text(actor.role || actor.archetypeName) } : {}),
        ...(text(actor.summary || actor.gmSummary || actor.background) ? { summary: boundedText(actor.summary || actor.gmSummary || actor.background, 520) } : {}),
        ...(text(actor.currentDesire || actor.desire || actor.goal) ? { currentDesire: boundedText(actor.currentDesire || actor.desire || actor.goal, 320) } : {}),
        ...(text(actor.speechGuidance) ? { speechGuidance: boundedText(actor.speechGuidance, 320) } : {}),
        hardFacts: list(actor.hardFacts),
        capabilities: clone(actor.capabilities || { canMove: null, canSpeak: null, canRespond: null }),
        interactionMode,
        authority: stableId === playerId
          ? 'canonical-player'
          : interactionMode === 'present' ? 'authoritative-present'
            : interactionMode === 'reachable' ? 'authoritative-reachable'
              : 'authoritative-available'
      };
    });
    const localRef = id => refsByActorId.get(text(id))
      || (text(id) === 'player' ? refsByActorId.get(playerId) : '')
      || '';
    const localRefs = values => [...new Set(list(values).map(localRef).filter(Boolean))];
    const policy = brief.scenePolicy || {};
    brief.narratorActors = narratorActors;
    brief.scenePolicy = {
      playerId: localRef(policy.playerId || playerId),
      currentCharacterIds: localRefs(policy.currentCharacterIds),
      allowedEnterCharacterIds: localRefs(policy.allowedEnterCharacterIds),
      allowedLeaveCharacterIds: localRefs(policy.allowedLeaveCharacterIds)
    };
    const performance = brief.actionPerformanceContext;
    if (performance?.playerUtterance) {
      performance.playerUtterance.speakerId = localRef(performance.playerUtterance.speakerId || playerId);
    }
    if (Array.isArray(performance?.targets)) {
      performance.targets = performance.targets.map(target => (
        text(target?.kind) === 'actor' && localRef(target.id)
          ? { ...target, id: localRef(target.id) }
        : target
      ));
    }
    const localizeCombatParticipant = participant => {
      if (!participant || typeof participant !== 'object' || Array.isArray(participant)) return participant;
      const localized = clone(participant);
      const ref = localRef(localized.ref || localized.id);
      delete localized.id;
      delete localized.instanceId;
      return ref ? { ...localized, ref } : localized;
    };
    if (brief.combat && typeof brief.combat === 'object' && !Array.isArray(brief.combat)) {
      brief.combat.combatResults = list(brief.combat.combatResults).map(result => {
        const localized = clone(result);
        localized.attacker = localizeCombatParticipant(localized.attacker);
        localized.target = localizeCombatParticipant(localized.target);
        if (localized.check && typeof localized.check === 'object') {
          delete localized.check.actorId;
          delete localized.check.targetId;
        }
        return localized;
      });
    }
    if (brief.fixedResolution) {
      brief.fixedResolution.approvedOps = list(brief.fixedResolution.approvedOps).map(op => {
        const localized = clone(op);
        if (localRef(localized.actorInstanceId)) {
          localized.actorRef = localRef(localized.actorInstanceId);
          delete localized.actorInstanceId;
        }
        if (localRef(localized.actorId)) {
          localized.actorRef = localRef(localized.actorId);
          delete localized.actorId;
        }
        if (Array.isArray(localized.actorInstanceIds)) {
          localized.actorRefs = localRefs(localized.actorInstanceIds);
          delete localized.actorInstanceIds;
        }
        return localized;
      });
      brief.fixedResolution.attempts = list(brief.fixedResolution.attempts).map(attempt => {
        const localizedAttempt = clone(attempt);
        if (localRef(localizedAttempt.actorId)) {
          localizedAttempt.actorRef = localRef(localizedAttempt.actorId);
          delete localizedAttempt.actorId;
        }
        return {
          ...localizedAttempt,
          resolution: {
            ...localizedAttempt.resolution,
            approvedOps: list(localizedAttempt.resolution?.approvedOps).map(op => {
              const localized = clone(op);
              if (localRef(localized.actorInstanceId)) { localized.actorRef = localRef(localized.actorInstanceId); delete localized.actorInstanceId; }
              if (localRef(localized.actorId)) { localized.actorRef = localRef(localized.actorId); delete localized.actorId; }
              return localized;
            })
          }
        };
      });
    }
    const committedChanges = brief.authoritativeChangesSinceLastNarrative?.changes;
    if (Array.isArray(committedChanges)) {
      brief.authoritativeChangesSinceLastNarrative.changes = committedChanges.map(change => {
        const localized = clone(change);
        const ref = localRef(localized.actorInstanceId || localized.actorId);
        if (ref) {
          localized.actorRef = ref;
          delete localized.actorInstanceId;
          delete localized.actorId;
        }
        return localized;
      });
    }
    const movement = brief.movementContext;
    if (movement) {
      movement.currentSceneActorsBefore = list(movement.currentSceneActorsBefore).map(actor => ({
        actorRef: localRef(actor.instanceId || actor.actorId),
        name: text(actor.name),
        role: text(actor.role),
        summary: boundedText(actor.summary, 320),
        interactionMode: text(actor.interactionMode, 'present'),
        hardLocation: clone(actor.hardLocation)
      })).filter(actor => actor.actorRef);
      movement.actorStatesAfter = list(movement.actorStatesAfter).map(actor => ({
        actorRef: localRef(actor.instanceId || actor.actorId),
        name: text(actor.name),
        moved: Boolean(actor.moved),
        travelsWithPlayer: Boolean(actor.travelsWithPlayer),
        hardLocation: clone(actor.hardLocation)
      })).filter(actor => actor.actorRef);
    }
    return {
      materialization: {
        ops: [],
        actorIdsByRef,
        blockedRefs: new Set(),
        authorityBlockedCodes: []
      },
      refsByActorId,
      refs: Object.fromEntries(refsByActorId)
    };
  }

  function applyOrdinarySceneAuthority(session, brief, runtimeContext, refsByActorId) {
    if (brief.openingFallback || brief.movementContext) return;
    const place = movementPlace(
      session,
      runtimeContext,
      session.locationState.currentLocationId,
      session.locationState.currentAreaId
    );
    const modes = session.scene?.actorInteractionModes || {};
    const actorsById = new Map(list(session.actorInstances).map(actor => [text(actor.instanceId), actor]));
    const presentActors = list(session.scene?.actorInstanceIds).map(text).map(actorId => {
      const actor = actorsById.get(actorId);
      const actorRef = refsByActorId.get(actorId);
      const interactionMode = text(modes[actorId], 'present');
      const isPresent = interactionMode === 'present'
        && actor?.presence === 'present'
        && text(actor.locationId) === place.locationId
        && text(actor.areaId) === place.areaId;
      return isPresent && actorRef ? { actorRef, name: text(actor.name) } : null;
    }).filter(Boolean);
    brief.hardScene = {
      authority: 'Trusted ordinary-turn scene authority. Location, Area, and presentActors override soft narrative continuity.',
      location: {
        id: place.locationId,
        name: place.locationName,
        ...(!place.areaSummary && place.locationSummary ? { summary: place.locationSummary } : {})
      },
      area: {
        id: place.areaId,
        name: place.areaName,
        ...(place.areaSummary ? { summary: place.areaSummary } : {})
      },
      presentActors,
      instruction: 'Only presentActors may be described as physically present. Reachable Actors remain available for supported remote interaction through narratorActors.'
    };
  }

  function npcAttackAssessment(targetId, abilityRef, abilityCosts) {
    const id = text(targetId);
    return {
      status: 'check-required',
      consequenceFamily: 'attack',
      normalizedIntent: { action: 'attack', execution: 'execute', targetId: id },
      targetRefs: [{ id, kind: 'actor' }],
      ...(abilityRef ? { abilityRefs: [{ id: abilityRef, kind: 'ability' }] } : {}),
      ...(abilityCosts !== undefined ? { mechanicalProposal: { abilityCosts: clone(abilityCosts) } } : {}),
      missingFacts: [],
      reason: 'A formal NPC attack check is required.',
      checkSpec: {
        ruleId: 'attack',
        kind: 'attack',
        targetId: id,
        skillId: 'skill:attack',
        difficulty: 10
      }
    };
  }

  function appendAttemptToResolution(resolution, attempt) {
    const normalized = ruleResolver.normalizeTurnResolution(resolution);
    const actionSet = clone(normalized.actionSet);
    const attempts = list(actionSet.attempts);
    if (!attempt || !text(attempt.attemptId) || attempts.some(entry => text(entry?.attemptId) === text(attempt.attemptId))) {
      return normalized;
    }
    actionSet.attempts = [...attempts, clone(attempt)];
    return ruleResolver.normalizeTurnResolution({ ...normalized, actionSet });
  }

  function appendAttemptOps(resolution, attemptId, ops) {
    if (!ops.length) return resolution;
    const normalized = ruleResolver.normalizeTurnResolution(resolution);
    const actionSet = clone(normalized.actionSet);
    const attempt = list(actionSet.attempts).find(entry => text(entry?.attemptId) === text(attemptId));
    if (!attempt?.resolution) return normalized;
    const existing = new Set(list(attempt.resolution.approvedOps).map(op => text(op?.opId)));
    attempt.resolution.approvedOps = [
      ...list(attempt.resolution.approvedOps),
      ...ops.filter(op => !existing.has(text(op?.opId))).map(clone)
    ];
    attempt.resolution.outcome = attempt.resolution.outcome || 'none';
    return ruleResolver.normalizeTurnResolution({ ...normalized, actionSet });
  }

  function appendMortalityOps(resolution, ops) {
    let next = resolution;
    const normalized = ruleResolver.normalizeTurnResolution(resolution);
    const attempts = list(normalized.actionSet?.attempts);
    const primaryAttemptId = normalized.actionSet?.primaryAttemptId;
    for (const op of list(ops)) {
      const causedByOpId = text(op?.status?.data?.causedByOpId);
      const owner = causedByOpId
        ? attempts.find(attempt => list(attempt?.resolution?.approvedOps).some(entry => text(entry?.opId) === causedByOpId))
        : null;
      next = appendAttemptOps(next, owner?.attemptId || primaryAttemptId, [op]);
    }
    return next;
  }

  function previewTurnOps(session, ops, transactionId, timestamp, checks) {
    const preview = stateReducer.applyStateOps(session, ops, {
      transactionId,
      timestamp,
      checks
    });
    if (!preview.ok) return { session: null, appliedOps: [], diagnostics: preview.errors || [] };
    return { session: preview.session, appliedOps: clone(preview.appliedOps), diagnostics: [] };
  }

  function assessmentIntent(session, rawAction, assessment) {
    const normalized = assessment?.normalizedIntent || {};
    const action = text(normalized.action).toLocaleLowerCase('en');
    const supported = new Set(['use-item', 'equip', 'unequip', 'travel', 'move', 'teleport', 'fasttravel', 'attack', 'interact', 'simple-check', 'free-action']);
    const kind = supported.has(action) ? (action === 'fasttravel' ? 'fastTravel' : action) : 'free-action';
    return {
      rawText: text(assessment?.method, rawAction),
      kind,
      actorId: session.player.id,
      targetIds: [],
      parameters: {},
      confidence: 1
    };
  }

  function mergePlayerSequenceResolution(session, rawAction, assessments, resolverContext) {
    if (!Array.isArray(assessments) || assessments.length < 1 || assessments.length > 3) {
      const error = new Error('Compound Player actions require between one and three ordered Attempts.');
      error.code = 'action-sequence-count-invalid';
      error.recoverable = true;
      throw error;
    }
    let candidate = session;
    const attempts = [];
    const resolutions = [];
    const diagnostics = [];
    for (let index = 0; index < assessments.length; index += 1) {
      const assessmentStatus = text(assessments[index]?.status).toLocaleLowerCase('en');
      if (index > 0 && ['blocked', 'clarification-required', 'unsupported', 'unresolvable'].includes(assessmentStatus)) {
        diagnostics.push({ policy: 'compound-action', code: `attempt-${assessmentStatus}`, attemptIndex: index + 1 });
        break;
      }
      const attemptId = deterministicAttemptId(resolverContext.transactionId, index);
      let resolved;
      try {
        resolved = ruleResolver.normalizeTurnResolution(ruleResolver.resolveTurn(
          candidate,
          assessmentIntent(session, rawAction, assessments[index]),
          {
            ...resolverContext,
            transactionId: attemptId,
            actualAttemptId: attemptId,
            softPropAcquisition: resolutions.some(prior => list(prior.approvedOps).some(op => op.kind === 'player.move'))
              ? null : resolverContext.softPropAcquisitions?.[index] || null,
            seed: `${resolverContext.seed || resolverContext.transactionId}:attempt:${index + 1}`,
            actionAssessment: clone(assessments[index]),
            actionAssessmentRequired: true,
            adjudicated: true
          }
        ));
      } catch (error) {
        if (!attempts.length) throw error;
        diagnostics.push({ policy: 'compound-action', code: text(error?.code, 'attempt-unresolvable'), attemptIndex: index + 1 });
        break;
      }
      const candidateAttempt = clone(resolved.actionSet?.attempts?.[0]);
      if (!candidateAttempt) {
        if (!attempts.length) throw new Error('Resolver returned no Player Attempt.');
        diagnostics.push({ policy: 'compound-action', code: 'attempt-unresolvable', attemptIndex: index + 1 });
        break;
      }
      candidateAttempt.attemptId = attemptId;
      const preview = previewTurnOps(candidate, resolved.approvedOps, `${attemptId}:preview`, resolverContext.timestamp, resolved.checks);
      if (!preview.session) {
        if (!attempts.length) {
          const error = new Error(preview.diagnostics?.[0]?.message || 'Player Attempt preview failed.');
          error.code = preview.diagnostics?.[0]?.code || 'attempt-preview-rejected';
          throw error;
        }
        diagnostics.push({ policy: 'compound-action', code: 'attempt-preview-rejected', attemptIndex: index + 1 });
        break;
      }
      candidateAttempt.resolution = {
        ...candidateAttempt.resolution,
        approvedOps: clone(preview.appliedOps)
      };
      attempts.push(candidateAttempt);
      resolutions.push(resolved);
      candidate = preview.session;
      const outcome = text(candidateAttempt.resolution?.outcome);
      if (['failure', 'critical-failure', 'diegetic-blocked'].includes(outcome)
        || resolved.ruling?.status === 'blocked'
        || resolved.semantics?.handling === 'diegetic-blocked'
        || ['needs-clarification', 'unsupported-resolution'].includes(resolved.semantics?.execution)) break;
    }
    const first = resolutions[0];
    const last = resolutions.at(-1);
    const actionSet = { contractVersion: 1, primaryAttemptId: attempts[0].attemptId, attempts };
    const merged = ruleResolver.normalizeTurnResolution({
      ...clone(first),
      transactionId: resolverContext.transactionId,
      ruling: clone(last.ruling),
      semantics: clone(last.semantics),
      actionSet,
      diagnostics: [...resolutions.flatMap(resolution => list(resolution.diagnostics).map(clone)), ...diagnostics],
      narrativeContract: {
        ...clone(first.narrativeContract),
        requiredFacts: resolutions.flatMap(resolution => list(resolution.narrativeContract?.requiredFacts).map(clone)),
        forbiddenFacts: [...new Set(resolutions.flatMap(resolution => list(resolution.narrativeContract?.forbiddenFacts).map(text)).filter(Boolean))],
        requiredEvidenceIds: [...new Set(resolutions.flatMap(resolution => list(resolution.narrativeContract?.requiredEvidenceIds).map(text)).filter(Boolean))]
      }
    });
    return merged;
  }

  function expandPrimaryAttemptResolution(session, resolution, transactionId, timestamp) {
    const normalized = ruleResolver.normalizeTurnResolution(resolution);
    const actionSet = clone(normalized.actionSet);
    const primary = list(actionSet.attempts).find(attempt => text(attempt?.attemptId) === text(actionSet.primaryAttemptId));
    const rootOps = list(primary?.resolution?.approvedOps);
    if (!primary?.resolution || !rootOps.length) return normalized;
    const preview = previewTurnOps(session, rootOps, `${primary.attemptId}:preview`, timestamp, primary.resolution.checks);
    if (!preview.session) {
      const error = new Error(preview.diagnostics?.[0]?.message || 'Player Attempt preview failed.');
      error.code = preview.diagnostics?.[0]?.code || 'attempt-preview-rejected';
      throw error;
    }
    primary.resolution.approvedOps = clone(preview.appliedOps);
    actionSet.attempts = list(actionSet.attempts).map(attempt => attempt.attemptId === primary.attemptId ? primary : attempt);
    return ruleResolver.normalizeTurnResolution({ ...normalized, transactionId, actionSet });
  }

  function appendTurnLifecycle(resolution, session, planningTriggerOps, transactionId) {
    // Preliminary mortality informs NPC eligibility; recompute final mortality
    // from action consequences and the completed lifecycle together.
    const next = clone(ruleResolver.normalizeTurnResolution(resolution));
    const preliminary = new Set(list(next.approvedOps)
      .filter(op => text(op?.opId).startsWith(`mortality:${transactionId}:`)).map(op => op.opId));
    next.approvedOps = list(next.approvedOps).filter(op => !preliminary.has(op.opId));
    for (const attempt of list(next.actionSet?.attempts)) {
      attempt.resolution.approvedOps = list(attempt.resolution?.approvedOps).filter(op => !preliminary.has(op.opId));
    }
    let finalized = ruleResolver.normalizeTurnResolution(next);
    const lifecycle = statusLifecycle.planStatusLifecycleOps({
      session, turn: finalized.turn, transactionId,
      plannedOps: [...planningTriggerOps, ...list(finalized.approvedOps)]
    });
    if (lifecycle.ops.length) finalized = appendMortalityOps(finalized, lifecycle.ops);
    const mortalityOps = mortalityPlanner.planMortalityOps({
      session, turn: finalized.turn, transactionId,
      plannedOps: [...planningTriggerOps, ...list(finalized.approvedOps)]
    });
    if (mortalityOps.length) finalized = appendMortalityOps(finalized, mortalityOps);
    finalized.diagnostics = [...list(finalized.diagnostics), ...lifecycle.diagnostics];
    return finalized;
  }

  function planNpcAndLivingWorld(transaction, resolution, session, options, runtimeContext) {
    if (options?.opening
      || resolution?.semantics?.execution === 'needs-clarification'
      || resolution?.semantics?.execution === 'unsupported-resolution'
      || resolution?.semantics?.handling === 'diegetic-blocked') {
      return {
        resolution: options?.opening ? resolution : appendTurnLifecycle(resolution, session, list(options?.planningTriggerPlan?.ops), transaction.id),
        npcDiagnostics: [], livingWorldDiagnostics: [], npcProposal: null, livingWorldOp: null
      };
    }
    const timestamp = text(transaction.timestamp, session.updatedAt);
    const planningTriggerOps = list(options?.planningTriggerPlan?.ops);
    const baseOps = [...planningTriggerOps, ...list(resolution.approvedOps)];
    const basePreview = previewTurnOps(session, baseOps, `${transaction.id}:npc-preview`, timestamp, resolution.checks);
    if (!basePreview.session) {
      const diagnostics = [{ policy: 'npc-formal-turn', code: 'npc-preview-rejected' }];
      resolution.diagnostics = [...list(resolution.diagnostics), ...diagnostics];
      return { resolution, npcDiagnostics: diagnostics, livingWorldDiagnostics: [], npcProposal: null, livingWorldOp: null };
    }
    const { allowedActorIds } = currentSceneNpcOpportunity(session, basePreview.session, resolution);
    const npcPlan = npcTurnPlanner?.planNpcTurn?.({
      session,
      candidateSession: basePreview.session,
      playerId: session.player.id,
      allowedActorIds,
      planner: options?.npcPlanner
    }) || { proposal: null, diagnostics: [{ policy: 'npc-formal-turn', code: 'npc-planner-unavailable' }] };
    const npcDiagnostics = list(npcPlan.diagnostics);
    let nextResolution = resolution;
    let npcAttemptId = '';
    if (npcPlan.proposal) {
      const actorId = text(npcPlan.proposal.actorRef);
      const targetId = text(npcPlan.proposal.targetRefs?.[0]?.id);
      try {
        const npcTransactionId = `${transaction.id}:npc`;
        const npcResolution = ruleResolver.resolveTurn(basePreview.session, {
          rawText: text(npcPlan.proposal.method, `Attack ${targetId}`),
          kind: 'attack',
          actorId,
          targetIds: [targetId],
          parameters: {},
          confidence: 1
        }, {
          transactionId: npcTransactionId,
          timestamp,
          turn: resolution.turn,
          seed: `${npcTransactionId}:${actorId}`,
          actionAssessment: npcAttackAssessment(targetId, npcPlan.proposal.abilityRef, npcPlan.proposal.abilityCosts),
          authoritativeEntities: {
            [`npc-mechanics:${actorId}`]: { kind: 'mechanics-source' }
          },
          checkRules: { attack: { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 10 } },
          genericCheckPolicy: { allowUntrained: true, defaultSkillId: 'skill:attack', defaultRisk: 'high' }
        });
        const candidateAttempt = clone(npcResolution.actionSet?.attempts?.[0]);
        npcAttemptId = deterministicAttemptId(transaction.id, list(nextResolution.actionSet?.attempts).length);
        if (!candidateAttempt) throw new Error('NPC Resolver returned no Attempt.');
        candidateAttempt.attemptId = npcAttemptId;
        nextResolution = appendAttemptToResolution(nextResolution, candidateAttempt);
        nextResolution.narrativeContract = clone(nextResolution.narrativeContract || {});
        nextResolution.narrativeContract.requiredFacts = [
          ...list(nextResolution.narrativeContract.requiredFacts),
          {
            id: `npc-attempt:${actorId}`,
            text: `The current-scene NPC ${actorId} has one formal ${npcPlan.proposal.kind} Attempt resolved by Runtime; describe only its fixed Check and approved consequences.`,
            sourceRefs: [actorId, targetId]
          }
        ];
        nextResolution.diagnostics = [...list(nextResolution.diagnostics), ...list(npcResolution.diagnostics), ...npcDiagnostics];
      } catch (error) {
        npcDiagnostics.push({ policy: 'npc-formal-turn', code: text(error?.code, 'npc-resolver-failed') });
        nextResolution.diagnostics = [...list(nextResolution.diagnostics), ...npcDiagnostics];
      }
    } else {
      nextResolution.diagnostics = [...list(nextResolution.diagnostics), ...npcDiagnostics];
    }

    nextResolution = appendTurnLifecycle(nextResolution, session, planningTriggerOps, transaction.id);
    const combinedPreview = previewTurnOps(
      session,
      [...planningTriggerOps, ...list(nextResolution.approvedOps)],
      `${transaction.id}:living-world-preview`,
      timestamp,
      nextResolution.checks
    );
    if (!combinedPreview.session) {
      const diagnostics = [{ policy: 'living-world', code: 'living-world-preview-rejected' }];
      nextResolution.diagnostics = [...list(nextResolution.diagnostics), ...diagnostics];
      return { resolution: nextResolution, npcDiagnostics, livingWorldDiagnostics: diagnostics, npcProposal: npcPlan.proposal || null, livingWorldOp: null };
    }

    const livingPlan = session.settings?.livingWorld === true
      ? livingWorldRuntime?.planLivingWorld?.({
          session,
          candidateSession: combinedPreview.session,
          runtimeContext,
          planner: options?.livingWorldPlanner,
          transactionId: transaction.id
        })
      : { op: null, diagnostics: [{ policy: 'living-world', code: 'living-world-disabled' }] };
    const livingWorldDiagnostics = list(livingPlan?.diagnostics);
    if (livingPlan?.op) {
      nextResolution = appendAttemptOps(
        nextResolution,
        nextResolution.actionSet.primaryAttemptId,
        [livingPlan.op]
      );
    }
    nextResolution.diagnostics = [...list(nextResolution.diagnostics), ...livingWorldDiagnostics];
    if (resolution?.semantics?.handling === 'narrative-only' && npcAttemptId) {
      const npcAttempt = list(nextResolution.actionSet?.attempts).find(attempt => attempt.attemptId === npcAttemptId);
      nextResolution.actionScope.forbiddenAuthoritativeOutcomes = [...new Set([
        ...list(nextResolution.actionScope.forbiddenAuthoritativeOutcomes),
        ...ruleResolver.checkedOutcomeBoundary(session, npcAttempt.assessment, list(npcAttempt.resolution?.checks), list(nextResolution.approvedOps))
      ])];
    }
    return {
      resolution: ruleResolver.normalizeTurnResolution(nextResolution),
      npcDiagnostics,
      livingWorldDiagnostics,
      npcProposal: npcPlan.proposal || null,
      livingWorldOp: livingPlan?.op || null
    };
  }

  function compactPlayerAttempt(resolution) {
    const attempt = list(resolution?.actionSet?.attempts).find(entry => entry?.attemptId === resolution?.actionSet?.primaryAttemptId)
      || list(resolution?.actionSet?.attempts)[0];
    if (!attempt) return null;
    return {
      kind: text(attempt.intent?.kind || resolution?.intent?.kind),
      targetRefs: list(attempt.intent?.targetRefs || resolution?.intent?.targetRefs).slice(0, 8).map(clone),
      outcome: text(attempt.resolution?.ruling?.status || resolution?.ruling?.status),
      checks: list(attempt.resolution?.checks || resolution?.checks).slice(0, 4).map(check => ({
        id: text(check?.id), kind: text(check?.kind), outcome: text(check?.outcome), total: Number.isFinite(Number(check?.total)) ? Number(check.total) : null
      })),
      approvedOps: list(attempt.resolution?.approvedOps || resolution?.approvedOps).slice(0, 12).map(op => ({ kind: text(op?.kind), actorInstanceId: text(op?.actorInstanceId), targetActorId: text(op?.targetActorId), amount: Number.isFinite(Number(op?.amount)) ? Number(op.amount) : null }))
    };
  }

  // Only the immediately preceding gameplay transaction can carry conflict.
  // Committed prose retries are transparent; no other record is skipped.
  function recentNpcConflictOpportunityV2(session) {
    const records = Array.isArray(session?.transactions?.auditRecords) ? session.transactions.auditRecords : [];
    let index = records.length - 1;
    while (index >= 0 && records[index]?.kind === 'narrative-retry') index -= 1;
    const record = records[index];
    if (!record || typeof record.transactionId !== 'string' || !record.transactionId.trim()) return null;
    const playerId = session?.player?.id;
    if (typeof playerId !== 'string' || !playerId.trim()) return null;
    const isPlayer = id => id === playerId || id === 'player';
    const actors = new Set(list(session.actorInstances).map(actor => actor.instanceId));
    const actorIds = new Set();
    const sourceCheckIds = new Set();
    for (const check of list(record.checks)) {
      if (check?.kind !== 'attack' || typeof check.checkId !== 'string' || !check.checkId.trim()
        || typeof check.actorId !== 'string' || !check.actorId.trim()
        || typeof check.targetId !== 'string' || !check.targetId.trim()
        || !ruleResolver.isResolvedCheck(check)) continue;
      const actorId = isPlayer(check.actorId) ? check.targetId : isPlayer(check.targetId) ? check.actorId : null;
      if (!actorId || isPlayer(actorId) || !actors.has(actorId)) continue;
      actorIds.add(actorId);
      sourceCheckIds.add(check.checkId);
    }
    return actorIds.size ? {
      contractVersion: 1, kind: 'recent-player-npc-conflict',
      sourceTransactionId: record.transactionId,
      sourceCheckIds: [...sourceCheckIds], actorIds: [...actorIds]
    } : null;
  }

  function currentSceneNpcOpportunity(session, candidateSession, resolution) {
    const narrativeOnly = resolution?.semantics?.handling === 'narrative-only';
    const opportunity = narrativeOnly ? recentNpcConflictOpportunityV2(session) : null;
    const allowedActorIds = narrativeOnly ? list(opportunity?.actorIds) : undefined;
    const actors = list(npcTurnPlanner?.eligibleCurrentSceneActors?.(session, { candidateSession, playerId: session.player.id }))
      .filter(actor => allowedActorIds === undefined || allowedActorIds.includes(actor.instanceId));
    const selected = narrativeOnly ? actors.slice(0, 12) : actors;
    return { actors: selected, opportunity, allowedActorIds: narrativeOnly ? selected.map(actor => actor.instanceId) : undefined };
  }

  function buildWorldAgencyPlanningRequestV2(session, resolution, options = {}, runtimeContext = {}, transaction = {}) {
    if (options?.opening || resolution?.semantics?.execution === 'needs-clarification' || resolution?.semantics?.execution === 'unsupported-resolution' || resolution?.semantics?.handling === 'diegetic-blocked') return null;
    const timestamp = text(transaction.timestamp, session.updatedAt);
    const planningTriggerOps = list(options?.planningTriggerPlan?.ops);
    const preview = previewTurnOps(session, [...planningTriggerOps, ...list(resolution.approvedOps)], `${text(transaction.id)}:agency-request-preview`, timestamp, resolution.checks);
    if (!preview.session) return null;
    const candidateSession = preview.session;
    const { actors: npcActors, opportunity } = currentSceneNpcOpportunity(session, candidateSession, resolution);
    const livingActors = candidateSession.settings?.livingWorld === true
      ? list(livingWorldRuntime?.eligibleOffscreenActors?.(session, { candidateSession }))
      : [];
    if (!npcActors.length && !livingActors.length) return null;
    return {
      contractVersion: 1,
      playerRef: text(session.player.id),
      partyMemberActorIds: list(candidateSession.party?.memberActorIds).map(text).filter(Boolean).slice(0, 12),
      playerAttempt: compactPlayerAttempt(resolution),
      ...(npcActors.length && opportunity ? { npcOpportunity: {
        contractVersion: opportunity.contractVersion, kind: opportunity.kind,
        sourceTransactionId: opportunity.sourceTransactionId, sourceCheckIds: opportunity.sourceCheckIds
      } } : {}),
      ...(npcActors.length ? { npcCandidates: npcActors.slice(0, 12).map(actor => npcTurnPlanner.projectCandidate(actor)) } : {}),
      ...(livingActors.length ? { livingWorldCandidates: livingActors.slice(0, 12).map(actor => ({ id: text(actor.instanceId), role: text(actor.role), currentDesire: boundedText(actor.currentDesire, 240), locationId: text(actor.locationId), areaId: text(actor.areaId), topology: livingWorldRuntime.topologyAreas(candidateSession, runtimeContext, actor.locationId) })) } : {})
    };
  }

  function applyWorldAgencyPlanV2(transaction, session, plan, runtimeContext = {}) {
    if (!transaction?.worldAgencyBaseResolution) throw new Error('A deferred World Agency transaction is required.');
    const envelope = plan && typeof plan === 'object' && !Array.isArray(plan) ? plan : {};
    const worldTurn = planNpcAndLivingWorld(
      { id: transaction.id, timestamp: transaction.timestamp },
      clone(transaction.worldAgencyBaseResolution),
      session,
      {
        ...clone(transaction.worldAgencyOptions || {}),
        npcPlanner: () => envelope.npcAction || null,
        livingWorldPlanner: () => envelope.livingWorldAction || null
      },
      runtimeContext
    );
    transaction.resolution = worldTurn.resolution;
    transaction.npcPlanning = { proposal: clone(worldTurn.npcProposal), diagnostics: clone(worldTurn.npcDiagnostics) };
    transaction.livingWorldPlanning = { op: clone(worldTurn.livingWorldOp), diagnostics: clone(worldTurn.livingWorldDiagnostics) };
    const agencyAuthority = transaction.plan.narrativeBrief.playerAgencyAuthority;
    bindResolutionToNarrative(transaction.narrativeTransaction, transaction.resolution, session, runtimeContext);
    transaction.narrativeTransaction.plan.narrativeBrief.playerAgencyAuthority = retainedPlayerAgencyAuthority(
      session, transaction.resolution, agencyAuthority
    );
    transaction.plan = transaction.narrativeTransaction.plan;
    return transaction;
  }

  function bindDmGeneration(transaction, options) {
    // Only a validated continuation is ready for a prose-only model.
    const gm = options.gmGenerationConfiguration || options.generationConfiguration;
    const generation = transaction.plan.narrativeBrief.writerScene ? options.generationConfiguration || gm : gm;
    if (gm) transaction.plan.gmGenerationConfiguration = clone(gm);
    if (generation) {
      transaction.generationConfiguration = clone(generation);
      transaction.plan.generationConfiguration = clone(generation);
      transaction.plan.narrativeBrief.generationConfiguration = clone(generation);
    }
  }

  // Only direct noncombat effects with confirmed, positive HP on both sides.
  // Costs, attacks, checks and mortality transitions retain the full brief.
  function ordinaryHealthScene(transaction, session, candidate) {
    const actions = list(transaction.dmDecision.actions);
    const { combat } = transaction.plan.narrativeBrief;
    const { approvedOps, checks, actionSet } = transaction.resolution;
    if (!combat || combat.check || list(combat.combatResults).length || list(checks).length
      || list(actionSet?.attempts).some(a => list(a.resolution?.checks).length)
      || !actions.every(a => a.type === 'effects' && !list(a.costs).length)
      || transaction.dmReceipt.steps.some(step => step.status !== 'applied')) return false;
    const changes = list(approvedOps).filter(op => op.kind === 'resource.adjust');
    if (!changes.length || !list(approvedOps).every(op => ['resource.adjust', 'fact.assert', 'fact.inform', 'fact.retract'].includes(op.kind))) return false;
    const health = (state, op) => {
      const actor = op.actorId === state.player.id ? state.player : state.actorInstances.find(a => a.instanceId === op.actorId);
      if (!actor || list(actor.statuses).some(s => ['dead','dying'].includes(s.id))) return null;
      return list(actor.resources).find(r => r.resourceRole === 'health' && r.id === op.resourceId)?.current;
    };
    return new Set(changes.map(op => op.actorId)).size === changes.length && changes.every(op => {
      const before = health(session, op), after = health(candidate, op);
      return before > 0 && after > 0 && after - before === op.delta
        && list(actions[op.actionOrder]?.effects).some(effect => effect.kind === 'health.adjust' && effect.delta === op.delta
          && (effect.actorId === op.actorId || (effect.actorId === 'player' && op.actorId === session.player.id)));
    });
  }

  // Resolve only the endpoints the writer can place here. Keep these labels
  // separate from executable ops and use the item name at the time it moved.
  function writerHandoffs(ops, before, brief, bindings) {
    if (!brief.writerScene || !ops.some(op => op.kind === 'object.transfer' || op.kind === 'object.create')) return [];
    const here = brief.hardScene;
    const names = new Map(list(here?.presentActors).map(a => [bindings.get(a.actorRef), a.name]));
    const owner = value => {
      if (value?.kind === 'player') return before.player.name || 'Player';
      if (value?.kind === 'actor' && value.actorId) return names.get(value.actorId);
      if (value?.kind === 'location' && value.locationId === here?.location?.id && value.areaId === here?.area?.id)
        return here.area.name || 'here';
    };
    const items = new Map(dmRuntime.projectObjects(before).map(item => [item.objectId, item.name]));
    const labels = [];
    for (const op of ops) {
      if (op.kind === 'actor.spawn' && op.enterScene) names.set(op.instance.instanceId, op.instance.name);
      if (op.kind === 'object.update' && op.changes?.name) items.set(op.objectId, op.changes.name);
      if (op.kind === 'object.create') items.set(op.object.objectId, op.object.name);
      if (op.kind !== 'object.create' && op.kind !== 'object.transfer') continue;
      const from = owner(op.from);
      const to = owner(op.to || op.owner);
      const item = items.get(op.objectId || op.object?.objectId);
      if (op.opId && item && (from || to)) labels.push({ opId: op.opId, item, from, to });
    }
    return labels;
  }

  function beginDmTurnV2(session, options = {}, adapter, runtimeContext = {}) {
    const transactionId = text(options.transactionId);
    if (!transactionId) throw new Error('A DM turn requires a transaction identity.');
    const execution = dmRuntime.resolveDmPlan(session, options.dmDecision || { actions: [] }, {
      ...runtimeContext, transactionId, action: options.action, timestamp: options.now
    });
    const transaction = beginTurnV2(session, {
      ...options, dmResolution: execution.resolution, dmReceipt: execution.receipt, dmPlayerId: session.player.id,
      deferWorldAgencyPlanning: false
    }, adapter, runtimeContext);
    transaction.dmDecision = clone(options.dmDecision || { actions: [] });
    transaction.dmReceipt = clone(execution.receipt);
    transaction.dmModels = clone(options.dmModels || []);
    transaction.dmQueryLog = clone(options.dmQueryLog || []);
    const brief = transaction.plan.narrativeBrief;
    const visibleFacts = new Set(historyRuntime.selectVisibleFacts(execution.candidateSession.canon.facts, { viewer: 'player', actorId: session.player.id }).map(fact => fact.id));
    const visibleOperation = op => op.kind === 'fact.assert' ? visibleFacts.has(op.fact?.id)
      : !['fact.retract', 'fact.inform'].includes(op.kind) || visibleFacts.has(op.factId);
    const publicOperation = op => {
      const copy = clone(op);
      if (op.kind === 'fact.assert') copy.reason = 'An observable fact was established.';
      if (op.kind === 'fact.inform') copy.reason = 'A message was relayed.';
      if (op.kind === 'fact.retract') {
        copy.reason = 'A previous fact is no longer current.';
        if (!visibleFacts.has(copy.replacementFactId)) delete copy.replacementFactId;
      }
      return copy;
    };
    for (const fixed of [transaction.plan.ruling, brief.fixedResolution]) {
      if (!fixed) continue;
      fixed.approvedOps = list(fixed.approvedOps).filter(visibleOperation).map(publicOperation);
      if (fixed.ruling) fixed.ruling.reason = 'Use the executor results for this turn.';
      for (const attempt of list(fixed.attempts)) {
        attempt.resolution.approvedOps = list(attempt.resolution?.approvedOps).filter(visibleOperation).map(publicOperation);
      }
    }
    const scene = dmRuntime.visibleScene(options.dmDecision?.scene);
    // Only a complete scene can replace the legacy writing context. Snapshot it
    // before this turn, so a rewrite never sees the very prose it is replacing.
    const ordinaryScene = scene && session.encounter?.status !== 'active' && !brief.movementContext && !brief.encounter && !execution.receipt.encounter;
    if (ordinaryScene && ordinaryHealthScene(transaction, session, execution.candidateSession)) delete brief.combat;
    if (ordinaryScene && !brief.combat) {
      // Exclude private records before allocating the continuation window.
      const playerVisibleRecords = list(session.narrative?.records).filter(record =>
        historyRuntime.isFactVisibleTo(record, { viewer: 'player', actorId: session.player.id }));
      const previous = historyRuntime.continuationWindow(playerVisibleRecords);
      const refs = new Map(Array.from(transaction.narratorActorBindings?.actorIdsByRef || [], ([ref, id]) => [id, ref]));
      brief.writerScene = scene;
      brief.softNarrativeContinuity = {
        tail: previous.text, truncated: previous.truncated,
        speakers: previous.speakers.flatMap(({speakerInstanceId, cue}) => {
          const ref = refs.get(speakerInstanceId);
          return ref ? [{ ref, cue }] : [];
        })
      };
      // Only the ID is needed to filter newly asserted facts by their witnesses.
      brief.memoryContext = { playerActorId: session.player.id };
    } else {
      brief.memoryContext = narratorMemory(execution.candidateSession, options.action);
    }
    bindDmGeneration(transaction, options);
    for (const actor of list(brief.narratorActors)) {
      const id = transaction.narratorActorBindings?.actorIdsByRef?.get(actor.id);
      const current = list(execution.candidateSession.actorInstances).find(entry => entry.instanceId === id);
      if (!current) continue;
      for (const key of ['name', 'role', 'summary', 'currentDesire', 'speechGuidance']) {
        if (Object.hasOwn(current, key)) actor[key] = current[key];
      }
    }
    const handoffs = writerHandoffs(list(brief.fixedResolution?.approvedOps), session, brief,
      transaction.narratorActorBindings?.actorIdsByRef);
    brief.dmExecution = {
      committed: false,
      ...(handoffs.length ? { handoffs } : {}),
      presentation: boundedText(options.dmDecision?.reason, 1800),
      ...(scene && !brief.writerScene ? { scene } : {}),
      instruction: 'These consequences passed the executor and are staged for this turn. Narrate only player-visible consequences. This receipt does not authorize extra actions, rewards, travel, costs, or Player choices.',
      steps: execution.receipt.steps.map(step => ({
        order: step.order, actorId: step.actorId, status: step.status,
        ...(list(step.problems).length ? { problems: step.problems.map(problem => ({ code: problem.code, message: problem.message })) } : {})
      })),
      ...(brief.writerScene ? {} : { quests: list(execution.candidateSession.quests).filter(quest => quest.status !== 'hidden').slice(0, 16).map(quest => ({ id: quest.id, title: quest.title, status: quest.status, initialDescription: quest.data?.questStatement || quest.mainObjective, currentObjective: quest.steps?.find(step => step.id === quest.currentStepId)?.title, outcome: quest.data?.outcome, journal: quest.status === 'completed' ? quest.data?.journal : undefined })) }),
      ...(brief.encounter || execution.receipt.encounter ? { encounter: clone(brief.encounter || execution.receipt.encounter) } : {})
    };
    return transaction;
  }

  function narratorMemory(session, action) {
    // The latest prose is supplied exactly once by the scene/movement capsule.
    // Use the candidate for visibility and the full V2 Canon, not the legacy projection.
    const memory = contextBuilder.selectCanonMemory(session, text(action), { viewer: 'player', recentRecordLimit: 1 });
    return { ...memory, recentNarrative: [] };
  }

  function beginTurnV2(session, options = {}, adapter, runtimeContext = {}) {
    if (!sessionV2?.isSessionV2?.(session)) throw new Error('A Session v2 instance is required.');
    if (typeof adapter?.projectSessionV2ToLegacy !== 'function') throw new Error('GM runtime adapter is missing projectSessionV2ToLegacy().');
    const timestamp = text(options.now, new Date().toISOString());
    const openingStoryStart = options.opening
      ? adaptStoryStartForPlayerV2(runtimeContext.storyStart || session.storyStart, session.player)
      : null;
    const effectiveRuntimeContext = openingStoryStart
      ? { ...runtimeContext, storyStart: openingStoryStart }
      : runtimeContext;
    const legacySession = adapter.projectSessionV2ToLegacy(session, effectiveRuntimeContext);
    assertSession(legacySession);
    assertAdapter(adapter);
    const narrativeTransaction = planNarrativeTurn(legacySession, {
      ...options,
      travelTargetId: ''
    }, adapter);
    const transactionId = narrativeTransaction.id;
    const currentTurn = Math.max(0, Number(session.turn) || 0);
    let resolution;
    let compiledStoryStartIR = null;
    let classification = null;
    let actionAssessmentRequired = false;
    if (options.opening) {
      const storyStart = effectiveRuntimeContext.storyStart || {};
      const templates = Object.fromEntries([
        ...list(storyStart.sceneCharacters),
        ...list(storyStart.openingCharacters),
        ...list(storyStart.locations).flatMap(location => list(location.areas).flatMap(area => list(area.sceneCharacters)))
      ].map(character => [text(character.templateId || character.entityId || character.id), character]).filter(([id]) => id));
      const compiled = storyStartCompiler.compileStoryStart({
        ...storyStart,
        beat: storyStart.beat || storyStart.description
      }, {
        session,
        transactionId,
        timestamp,
        actorTemplates: { ...templates, ...(runtimeContext.actorTemplates || {}) },
        questTemplates: runtimeContext.questTemplates ?? runtimeContext.world?.questTemplates ?? {},
        resourceSettings: runtimeContext.world?.resourceSettings
      });
      if (!compiled.ok) throw Object.assign(new Error(compiled.diagnostics.map(entry => entry.message).join(' ')), { diagnostics: compiled.diagnostics });
      compiledStoryStartIR = clone(compiled.storyStartIR);
      resolution = ruleResolver.normalizeTurnResolution(compiled.resolution);
    } else if (options.dmResolution) {
      resolution = ruleResolver.normalizeTurnResolution(options.dmResolution);
      if (resolution.transactionId !== transactionId || resolution.baseRevision !== session.revision) {
        throw new Error('The DM execution belongs to another turn or revision.');
      }
    } else {
      classification = classifyTurnActionV2(session, options, runtimeContext);
      actionAssessmentRequired = classification.requiresActionAssessment === true;
      const softPropRows = softPropAcquisitionRows(session, options, runtimeContext, transactionId);
      const resolverContext = {
        ...(runtimeContext.resolverContext || {}),
        softPropAcquisition: softPropRows[0] || null,
        softPropAcquisitions: softPropRows,
        transactionId,
        seed: transactionId,
        timestamp,
        turn: currentTurn + 1,
        adjudicated: actionAssessmentRequired && Boolean(options.actionAssessment),
        actionAssessmentRequired,
        consequenceGate: {
          reason: text(classification.gate?.reason, 'freeform-semantic-assessment'),
          narrativeOnly: classification.gate?.narrativeOnly === true
        },
        ...(options.actionAdjudicationAudit ? { actionAdjudicationAudit: clone(options.actionAdjudicationAudit) } : {}),
        ...(options.actionAssessment && actionAssessmentRequired ? { actionAssessment: clone(options.actionAssessment) } : {}),
        ...(options.actionBindingRefs ? { turnLocalBindings: options.actionBindingRefs } : {})
      };
      const resolverInput = classification.speechHint || typeof classification.input !== 'string'
        ? classification.intent
        : classification.input;
      resolution = Array.isArray(options.actionAssessment?.attempts)
        ? mergePlayerSequenceResolution(session, classification.intent.rawText, options.actionAssessment.attempts, resolverContext)
        : ruleResolver.normalizeTurnResolution(ruleResolver.resolveTurn(session, resolverInput, resolverContext));
    }
    if (!options.opening && !options.dmResolution && !Array.isArray(options.actionAssessment?.attempts)) {
      resolution = expandPrimaryAttemptResolution(session, resolution, transactionId, timestamp);
    }
    const openingEventBootstrap = options.opening && triggerRuntime?.bootstrapStoryStartEvent
      ? triggerRuntime.bootstrapStoryStartEvent({ session, storyStart: compiledStoryStartIR, transactionId, opening: true })
      : null;
    if (openingEventBootstrap?.op || openingEventBootstrap?.completionOp) {
      resolution = ruleResolver.normalizeTurnResolution({
        ...resolution,
        approvedOps: [
          ...resolution.approvedOps,
          ...[openingEventBootstrap.op, openingEventBootstrap.completionOp].filter(Boolean)
        ]
      });
    }
    const mortalityOps = options.dmResolution ? [] : mortalityPlanner.planMortalityOps({
      session,
      plannedOps: [
        ...list(options.planningTriggerPlan?.ops),
        ...list(resolution.approvedOps)
      ],
      turn: resolution.turn,
      transactionId
    });
    if (mortalityOps.length) {
      resolution = ruleResolver.normalizeTurnResolution({
        ...resolution,
        approvedOps: [...resolution.approvedOps, ...mortalityOps]
      });
    }
    const agencyRows = playerAgencyRows(resolution, options);
    const worldAgencyBaseResolution = clone(resolution);
    const worldAgencyPlanningRequest = options.deferWorldAgencyPlanning === true
      ? buildWorldAgencyPlanningRequestV2(session, resolution, options, effectiveRuntimeContext, { id: transactionId, timestamp })
      : null;
    const worldTurn = options.dmResolution
      ? { resolution: resolution.turn > currentTurn ? appendTurnLifecycle(resolution, session, list(options.planningTriggerPlan?.ops), transactionId) : resolution,
          npcDiagnostics: [], livingWorldDiagnostics: [], npcProposal: null, livingWorldOp: null }
      : options.deferWorldAgencyPlanning === true
      ? { resolution, npcDiagnostics: [], livingWorldDiagnostics: [], npcProposal: null, livingWorldOp: null }
      : planNpcAndLivingWorld({ id: transactionId, timestamp }, resolution, session, options, effectiveRuntimeContext);
    resolution = worldTurn.resolution;
    bindResolutionToNarrative(narrativeTransaction, resolution, session, effectiveRuntimeContext);
    if (!options.dmResolution && resolution.intent?.kind !== 'opening') {
      narrativeTransaction.plan.narrativeBrief.memoryContext = narratorMemory(session, options.action);
    }
    narrativeTransaction.plan.narrativeBrief.collectMemory = true;
    const projectedTriggerStoryInstructionIds = list(session.triggerState?.pendingStoryInstructions).map(item => text(item?.id)).filter(Boolean).slice(0, 12);
    if (projectedTriggerStoryInstructionIds.length) {
      narrativeTransaction.plan.narrativeBrief.triggerGuidance = list(session.triggerState?.pendingStoryInstructions)
        .filter(item => projectedTriggerStoryInstructionIds.includes(text(item?.id)))
        .map(item => boundedText(item?.instruction, 900));
    }
    const planningGuidance = list(options.planningGuidance).map(value => boundedText(value, 900)).filter(Boolean).slice(0, 12);
    if (planningGuidance.length) {
      narrativeTransaction.plan.narrativeBrief.triggerGuidance = [
        ...list(narrativeTransaction.plan.narrativeBrief.triggerGuidance),
        ...planningGuidance
      ].slice(0, 12);
    }
    const committedContinuity = authoritativeChangesSinceLastNarrative(session, effectiveRuntimeContext);
    if (committedContinuity) {
      narrativeTransaction.plan.narrativeBrief.authoritativeChangesSinceLastNarrative = committedContinuity;
    }
    const narrativeLanguage = text(session.settings?.primaryDisplayLanguage || session.settings?.narrativeLanguage || session.worldRef?.narrativeLanguage, 'zh-CN');
    const storedSubtitle = text(session.settings?.subtitleLanguage);
    const subtitleLanguage = session.settings?.bilingualSubtitles === false ? ''
      : storedSubtitle === narrativeLanguage && text(session.settings?.narrativeLanguage) !== narrativeLanguage
        ? text(session.settings?.narrativeLanguage) : storedSubtitle;
    delete narrativeTransaction.plan.narrativeBrief.languageContext?.subtitleLanguage;
    narrativeTransaction.plan.narrativeBrief.languageContext = {
      ...(narrativeTransaction.plan.narrativeBrief.languageContext || {}),
      uiLanguage: text(session.settings?.uiLanguage, 'zh-CN'),
      narrativeLanguage,
      outputLanguage: narrativeLanguage,
      ...(subtitleLanguage && subtitleLanguage.toLowerCase() !== narrativeLanguage.toLowerCase()
        ? { subtitleLanguage }
        : {})
    };
    const projectedEquipment = new Map(list(session.player.equipment).map(entry => [text(entry.stackId), clone(entry)]));
    list(resolution.approvedOps).forEach(op => {
      if (op.kind === 'equipment.unequip') projectedEquipment.delete(text(op.stackId));
      if (op.kind === 'equipment.equip') {
        projectedEquipment.set(text(op.stackId), {
          stackId: text(op.stackId),
          slotId: op.slotId === null ? null : text(op.slotId)
        });
      }
    });
    narrativeTransaction.plan.narrativeBrief.itemAuthority = {
      softProps: availableSoftProps(session).map(prop => ({ id: prop.id, name: prop.name, ...(prop.description ? { description: prop.description } : {}) })),
      inventory: list(session.player.inventory).map(item => ({
        stackId: text(item.stackId),
        itemTemplateId: text(item.itemTemplateId),
        name: text(item.name),
        quantity: Number(item.quantity) || 0,
        possessed: true,
        readied: projectedEquipment.has(text(item.stackId)),
        ...projectItemMetadata(item)
      })),
      equipment: [...projectedEquipment.values()].map(entry => ({
        stackId: text(entry.stackId),
        slotId: entry.slotId === null ? null : text(entry.slotId),
        name: text(session.player.inventory.find(item => item.stackId === entry.stackId)?.name)
      }))
    };
    const performanceContext = actionPerformanceContext(session, resolution);
    if (performanceContext) {
      narrativeTransaction.plan.narrativeBrief.actionPerformanceContext = performanceContext;
    }
    const actorDefinitions = authoritativeActorDefinitions(effectiveRuntimeContext, session);
    const playerMove = [...list(resolution.approvedOps)].reverse().find(op => op.kind === 'player.move');
    if (playerMove) {
      const destinationCandidates = Object.values(actorDefinitions)
        .filter(definition => definition.singletonNamed
          && list(definition.placements).some(placement => (
            placement.locationId === playerMove.locationId && placement.areaId === playerMove.areaId
          )))
        .map(definition => ({
          id: definition.templateId,
          entityId: definition.templateId,
          name: text(definition.template?.name, definition.templateId),
          role: text(definition.template?.role),
          summary: text(definition.template?.summary),
          capabilities: {
            canMove: definition.template?.capabilities?.canMove ?? null,
            canSpeak: definition.template?.capabilities?.canSpeak ?? null,
            canRespond: definition.template?.capabilities?.canRespond ?? null,
            ...(typeof definition.template?.capabilities?.recruitable === 'boolean' ? { recruitable: definition.template.capabilities.recruitable } : {})
          },
          source: 'authoritative-destination'
        }));
      const available = list(narrativeTransaction.plan.narrativeBrief.availableCharacters);
      const availableIds = new Set(available.flatMap(character => [character.id, character.entityId].map(text)));
      narrativeTransaction.plan.narrativeBrief.availableCharacters = [
        ...available,
        ...destinationCandidates.filter(character => !availableIds.has(character.id))
      ];
      narrativeTransaction.plan.narrativeBrief.scenePolicy = clone(narrativeTransaction.plan.scenePolicy);
    }
    const narratorActorRefs = buildNarratorActorRefs(session, narrativeTransaction.plan.narrativeBrief);
    narrativeTransaction.plan.narrativeBrief.playerAgencyAuthority = retainedPlayerAgencyAuthority(session, resolution, {
      contractVersion: 1,
      attempts: agencyRows.map(row => ({ ...row, actorRef: narrativeTransaction.plan.narrativeBrief.scenePolicy.playerId }))
    });
    applyOrdinarySceneAuthority(
      session,
      narrativeTransaction.plan.narrativeBrief,
      effectiveRuntimeContext,
      narratorActorRefs.refsByActorId
    );
    narrativeTransaction.plan.scenePolicy = clone(narrativeTransaction.plan.narrativeBrief.scenePolicy);
    const sceneEventContext = openingEventBootstrap?.event && triggerRuntime?.buildStoryStartEventContext
      ? triggerRuntime.buildStoryStartEventContext({
          event: openingEventBootstrap.event,
          storyStart: compiledStoryStartIR,
          sourcePurpose: text(effectiveRuntimeContext.storyStart?.name, 'Generate the bounded opening scene plan.'),
          openingGuidance: [
            narrativeTransaction.plan.narrativeBrief.openingSourceContract?.sourceGuidance,
            compiledStoryStartIR?.firstQuestContext
          ].filter(Boolean),
          openingTask: openingPlanRuntime?.projectOpeningTask?.(
            narrativeTransaction.plan.narrativeBrief.aiTask
          ),
          locationFrame: clone(narrativeTransaction.plan.narrativeBrief.currentLocationSignature)
        })
      : null;
    const openingSourceCapsule = options.opening && sceneEventContext && openingPlanRuntime?.buildOpeningSourceCapsule
      ? openingPlanRuntime.buildOpeningSourceCapsule({
          sceneEventContext,
          outputLanguage: narrativeLanguage,
          player: {
            ref: text(narrativeTransaction.plan.narrativeBrief.scenePolicy?.playerId),
            name: text(session.player?.name),
            role: text(session.player?.role),
            summary: text(session.player?.summary)
          },
          currentLocationSignature: clone(narrativeTransaction.plan.narrativeBrief.currentLocationSignature),
          actorCandidates: openingActorCandidateCatalog(
            actorDefinitions,
            session.locationState?.currentLocationId,
            narrativeTransaction.plan.narrativeBrief.narratorActors,
            narratorActorRefs
          )
        })
      : null;
    return {
      id: transactionId,
      base: { revision: session.revision, turn: currentTurn, updatedAt: session.updatedAt },
      timestamp,
      resolution,
      ...(options.deferWorldAgencyPlanning === true ? {
        worldAgencyPlanningRequest,
        worldAgencyBaseResolution,
        worldAgencyOptions: { planningTriggerPlan: clone(options.planningTriggerPlan || null), planningGuidance: clone(options.planningGuidance || []) }
      } : {}),
      narrativeTransaction,
      plan: narrativeTransaction.plan,
      storyStartName: text(effectiveRuntimeContext.storyStart?.name),
      authoritativeActorDefinitions: actorDefinitions,
      narratorActorBindings: narratorActorRefs.materialization,
      narratorActorRefs: narratorActorRefs.refs,
      locationCatalog: clone(effectiveRuntimeContext.locationCatalog || []),
      stateTriggers: list(effectiveRuntimeContext.world?.triggers),
      triggerQuestTemplates: clone(effectiveRuntimeContext.questTemplates ?? effectiveRuntimeContext.world?.questTemplates ?? {}),
      triggerItemTemplates: clone(triggerRuntime?.collectStateTriggerAssessment?.({
        session,
        questTemplates: effectiveRuntimeContext.questTemplates ?? effectiveRuntimeContext.world?.questTemplates ?? {},
        itemTemplates: effectiveRuntimeContext.itemTemplates ?? effectiveRuntimeContext.world?.itemTemplates ?? {}
      })?.rewardItemTemplates || {}),
      triggerNarrativeEventTemplates: clone(effectiveRuntimeContext.world?.narrativeEventTemplates || {}),
      triggerStoryStartTemplate: clone(effectiveRuntimeContext.storyStart || null),
      planningTriggerOps: clone(options.planningTriggerPlan?.ops || []),
      planningTriggerDiagnostics: clone(options.planningTriggerPlan?.diagnostics || []),
      projectedTriggerStoryInstructionIds,
      ...(sceneEventContext ? { sceneEventContext } : {}),
      ...(openingSourceCapsule ? { openingSourceCapsule } : {}),
      worldHealthAuthority: storyStartCompiler.canonicalWorldHealthResource(effectiveRuntimeContext.world?.resourceSettings),
      npcPlanning: {
        proposal: clone(worldTurn.npcProposal),
        diagnostics: clone(worldTurn.npcDiagnostics)
      },
      livingWorldPlanning: {
        op: clone(worldTurn.livingWorldOp),
        diagnostics: clone(worldTurn.livingWorldDiagnostics)
      },
      ...((Array.isArray(options.actionAssessment?.attempts) || resolution.assessment) ? { actionAssessment: clone(options.actionAssessment?.attempts ? options.actionAssessment : resolution.assessment) } : {}),
      ...(resolution.assessment || actionAssessmentRequired ? {
        actionAdjudicationAudit: {
          ...(clone(options.actionAdjudicationAudit) || {}),
          assessmentStatus: Array.isArray(options.actionAssessment?.attempts) ? 'sequence' : resolution.assessment?.status || null,
          ...(Array.isArray(options.actionAssessment?.attempts) ? { attemptCount: options.actionAssessment.attempts.length } : {}),
          enteredCheck: resolution.checks.length > 0 || resolution.ruling.status === 'needs-check',
          producedStateOps: resolution.approvedOps.length > 0
        }
      } : {})
    };
  }

  function planAuthoritativeActors(transaction, narrativeStaged, session, identityResolution = null) {
    const definitions = identityResolution?.definitions || transaction.authoritativeActorDefinitions || {};
    const evidenceByRef = new Map();
    list(narrativeStaged.draft?.blocks).forEach(block => {
      const blockId = text(block?.id);
      const refs = (block?.type === 'dialogue' ? [text(block.speakerId)] : []).filter(ref => definitions[ref]);
      refs.forEach(ref => {
        if (!evidenceByRef.has(ref)) evidenceByRef.set(ref, new Set());
        evidenceByRef.get(ref).add(blockId);
      });
    });
    const actorIdsByRef = new Map();
    const blockedRefs = new Set(identityResolution?.blockedRefs || []);
    const authorityBlockedCodes = [...list(identityResolution?.authorityBlockedCodes)];
    const spawnOps = [];
    const approvedActorOps = list(transaction.resolution?.approvedOps)
      .filter(op => ['actor.spawn', 'actor.move', 'actor.despawn'].includes(op.kind));
    const approvedSpawnsByTemplateId = new Map();
    approvedActorOps.filter(op => op.kind === 'actor.spawn').forEach(op => {
      const templateId = text(op.instance?.templateId);
      if (!approvedSpawnsByTemplateId.has(templateId)) approvedSpawnsByTemplateId.set(templateId, []);
      approvedSpawnsByTemplateId.get(templateId).push(op.instance);
    });
    const plannedInstancesByTemplateId = new Map();
    const playerMove = [...list(transaction.resolution?.approvedOps)].reverse().find(op => op.kind === 'player.move');
    const approvedScene = [...list(transaction.resolution?.approvedOps)].reverse().find(op => op.kind === 'scene.set');
    const targetLocationId = text(playerMove?.locationId, session.locationState.currentLocationId);
    const targetAreaId = text(playerMove?.areaId || approvedScene?.areaId, session.locationState.currentAreaId);
    const safeSegment = value => text(value).normalize('NFKC').replace(/[^\p{L}\p{N}._:-]+/gu, '-');
    const effectiveActor = source => {
      const actor = clone(source);
      approvedActorOps.forEach(op => {
        const actorInstanceId = op.kind === 'actor.spawn' ? text(op.instance?.instanceId) : text(op.actorInstanceId);
        if (actorInstanceId !== actor.instanceId) return;
        if (op.kind === 'actor.move') {
          actor.locationId = text(op.locationId);
          actor.areaId = text(op.areaId);
          if (op.presence !== undefined) actor.presence = text(op.presence);
        } else if (op.kind === 'actor.despawn') actor.presence = text(op.finalState);
      });
      return actor;
    };
    const actorAvailable = (actor, requestedMode) => requestedMode === 'reachable'
      ? !['dead', 'destroyed'].includes(actor.presence)
      : actor.presence === 'present' && actor.locationId === targetLocationId && actor.areaId === targetAreaId;
    for (const [ref, evidence] of evidenceByRef) {
      if (blockedRefs.has(ref)) continue;
      const definition = definitions[ref];
      const requestedMode = 'present';
      const sessionMatches = list(session.actorInstances).filter(actor => (
        definition.preferredActorInstanceId
          ? actor.instanceId === definition.preferredActorInstanceId
          : actor.templateId === definition.templateId
      ));
      const approvedSpawns = approvedSpawnsByTemplateId.get(definition.templateId) || [];
      const planned = plannedInstancesByTemplateId.get(definition.templateId);
      const candidates = [
        ...sessionMatches.map(effectiveActor),
        ...approvedSpawns.map(effectiveActor),
        ...(planned ? [planned] : [])
      ];
      const uniqueCandidates = [...new Map(candidates.map(actor => [actor.instanceId, actor])).values()];
      if (uniqueCandidates.length > 1) {
        blockedRefs.add(ref);
        authorityBlockedCodes.push('world-actor-identity-ambiguous');
        continue;
      }
      if (uniqueCandidates.length === 1) {
        const actor = uniqueCandidates[0];
        if (!actorAvailable(actor, requestedMode)) {
          blockedRefs.add(ref);
          authorityBlockedCodes.push('world-actor-location-conflict');
          continue;
        }
        actorIdsByRef.set(ref, actor.instanceId);
        continue;
      }
      const targetPlacement = list(definition?.placements)
        .find(item => item.locationId === targetLocationId && item.areaId === targetAreaId);
      const placement = requestedMode === 'reachable'
        ? targetPlacement || [...list(definition?.placements)].sort((left, right) => (
            text(left.locationId).localeCompare(text(right.locationId), 'en')
            || text(left.areaId).localeCompare(text(right.areaId), 'en')
          ))[0]
        : targetPlacement;
      if (!placement) {
        blockedRefs.add(ref);
        authorityBlockedCodes.push('world-actor-location-conflict');
        continue;
      }
      if (!definition.singletonNamed) {
        blockedRefs.add(ref);
        authorityBlockedCodes.push('world-actor-cardinality-unknown');
        continue;
      }
      const instanceId = `actor:${safeSegment(session.sessionId)}:${safeSegment(definition.templateId)}:world`;
      if (list(session.actorInstances).some(actor => actor.instanceId === instanceId)) {
        blockedRefs.add(ref);
        authorityBlockedCodes.push('world-actor-identity-conflict');
        continue;
      }
      const instance = storyStartCompiler.materializeActorTemplate(definition.templateId, definition.template, {
        instanceId,
        locationId: placement.locationId,
        areaId: placement.areaId,
        presence: 'present',
        defaultHealthResource: transaction.worldHealthAuthority?.resource
      });
      actorIdsByRef.set(ref, instanceId);
      spawnOps.push({
        opId: `${transaction.id}:world-actor:${safeSegment(definition.templateId)}`,
        kind: 'actor.spawn',
        source: 'system',
        reason: 'Materialize an authoritatively defined world actor referenced by the structured narrative.',
        evidenceRefs: [...evidence].filter(Boolean),
        instance
      });
      if (!transaction.worldHealthAuthority?.resource && transaction.worldHealthAuthority?.diagnosticCode) {
        authorityBlockedCodes.push(transaction.worldHealthAuthority.diagnosticCode);
      }
      plannedInstancesByTemplateId.set(definition.templateId, instance);
    }
    return {
      ops: spawnOps,
      actorIdsByRef,
      blockedRefs,
      authorityBlockedCodes: [...new Set(authorityBlockedCodes)]
    };
  }

  function generatedActorToken(transactionId, proposalRef) {
    let left = 0x811c9dc5;
    let right = 0x9e3779b9;
    for (const character of `${text(transactionId)}\u0000${text(proposalRef)}`) {
      const point = character.codePointAt(0);
      left = Math.imul(left ^ point, 0x01000193) >>> 0;
      right = Math.imul(right ^ point, 0x85ebca6b) >>> 0;
    }
    return `${left.toString(16).padStart(8, '0')}${right.toString(16).padStart(8, '0')}`;
  }

  function resolveOpeningPlanV2(transaction, proposal, session, diagnostics = []) {
    if (!transaction?.openingSourceCapsule || !openingPlanRuntime?.resolveOpeningPlan) {
      throw new Error('A live opening transaction with an Opening Source Capsule is required.');
    }
    const resolved = openingPlanRuntime.resolveOpeningPlan(proposal, transaction.openingSourceCapsule, diagnostics);
    const plan = clone(resolved);
    transaction.openingPlan = plan;
    transaction.plan.narrativeBrief.openingPlan = plan;
    transaction.pendingOpeningActorOps = [];
    if (plan.mode !== 'directed') return transaction;

    const bindings = transaction.narratorActorBindings;
    const initialActorIdsByRef = bindings.actorIdsByRef instanceof Map ? bindings.actorIdsByRef : new Map();
    bindings.actorIdsByRef = new Map(initialActorIdsByRef);
    const localRefByAlias = transaction.narratorActorRefs || {};
    const availableActors = list(transaction.plan.narrativeBrief.narratorActors);
    const actorsByRef = new Map(availableActors.map(actor => [text(actor.id), actor]));
    const playerRef = text(transaction.plan.narrativeBrief.scenePolicy?.playerId);
    const playerActor = availableActors.find(actor => text(actor.id) === playerRef || actor.authority === 'canonical-player') || {
      id: playerRef,
      name: text(session.player?.name, 'Player'),
      role: text(session.player?.role),
      summary: text(session.player?.summary),
      capabilities: clone(session.player?.capabilities || { canMove: null, canSpeak: null, canRespond: null }),
      interactionMode: 'present',
      authority: 'canonical-player'
    };
    const refProjection = new Map();
    const boundActors = [];
    const boundRefs = new Set();
    const targetLocationId = text(session.locationState?.currentLocationId);
    const targetAreaId = text(session.locationState?.currentAreaId);
    const approvedOpeningSpawns = list(transaction.resolution?.approvedOps).filter(op => op.kind === 'actor.spawn').map(op => op.instance).filter(Boolean);
    const committedActorIds = new Set([text(session.player?.id), ...list(session.actorInstances).map(actor => text(actor.instanceId)), ...approvedOpeningSpawns.map(actor => text(actor.instanceId))]);
    const safeSegment = value => text(value).normalize('NFKC').replace(/[^\p{L}\p{N}._:-]+/gu, '-');
    const addDiagnostic = (code, message) => {
      plan.diagnostics = [...list(plan.diagnostics), { code, severity: 'warning', message }].slice(0, 32);
    };
    const rememberBoundActor = ref => {
      const actor = actorsByRef.get(ref);
      if (actor && !boundRefs.has(ref)) {
        boundRefs.add(ref);
        boundActors.push(actor);
      }
    };

    plan.cast.sceneParticipants = list(plan.cast?.sceneParticipants).map(participant => {
      const bindingKind = text(participant.bindingKind, 'candidate');
      const sourceRef = text(participant.sourceRef);
      const suppliedRef = text(participant.ref);
      const candidateRef = text(participant.candidateRef, bindingKind === 'candidate' ? suppliedRef : '');
      if ([suppliedRef, candidateRef, sourceRef].includes(playerRef)) {
        addDiagnostic('opening-plan-player-in-scene-cast-stripped', `Canonical Player ref ${playerRef} was removed from NPC cast.`);
        return null;
      }
      if (bindingKind === 'generated') {
        if (!suppliedRef || initialActorIdsByRef.has(suppliedRef) || localRefByAlias[suppliedRef]) {
          addDiagnostic('opening-plan-generated-ref-collision', `Generated participant ref ${suppliedRef || '(missing)'} collided with an existing Actor ref.`);
          return null;
        }
        const ref = suppliedRef;
        const token = generatedActorToken(transaction.id, ref);
        const instanceId = `actor:generated:${token}`;
        bindings.actorIdsByRef.set(ref, instanceId);
        refProjection.set(ref, ref);
        const actor = {
          id: ref,
          name: text(participant.name, ref),
          role: text(participant.role, 'scene participant'),
          summary: text(participant.summary, 'A participant planned for the opening scene.'),
          ...(text(participant.currentDesire) ? { currentDesire: text(participant.currentDesire) } : {}),
          ...(text(participant.speechGuidance) ? { speechGuidance: text(participant.speechGuidance) } : {}),
          hardFacts: [],
          capabilities: { canMove: null, canSpeak: null, canRespond: null },
          interactionMode: 'present',
          authority: 'opening-plan-pending'
        };
        actorsByRef.set(ref, actor);
        rememberBoundActor(ref);
        transaction.pendingOpeningActorOps.push({
          opId: `${transaction.id}:opening-actor:${token}`,
          kind: 'actor.spawn',
          source: 'system',
          reason: 'Materialize a runtime-resolved individual OpeningPlan participant.',
          evidenceRefs: [`opening-plan:${ref}`],
          instance: {
            instanceId,
            templateId: `npc:generated:${token}`,
            name: actor.name,
            role: actor.role,
            summary: actor.summary,
            ...(actor.currentDesire ? { currentDesire: actor.currentDesire } : {}),
            speechGuidance: text(actor.speechGuidance),
            presence: 'present',
            locationId: targetLocationId,
            areaId: targetAreaId,
            hardFacts: [],
            capabilities: { canMove: null, canSpeak: null, canRespond: null },
            resources: transaction.worldHealthAuthority?.resource ? [clone(transaction.worldHealthAuthority.resource)] : [],
            statuses: [], relationships: {}, knowledge: [],
            data: { source: 'opening-plan', sourceLanguage: text(transaction.plan?.narrativeBrief?.languageContext?.outputLanguage, session.settings.narrativeLanguage), sourceTransactionId: transaction.id, proposalRef: ref }
          }
        });
        return { ...participant, ref, bindingKind: 'generated' };
      }

      const existingLocalRef = initialActorIdsByRef.has(candidateRef)
        ? candidateRef
        : text(localRefByAlias[candidateRef] || localRefByAlias[suppliedRef]);
      if (!existingLocalRef || !initialActorIdsByRef.has(existingLocalRef)) {
        addDiagnostic('opening-plan-actor-binding-unresolved', `Candidate participant ${suppliedRef || candidateRef} could not be resolved.`);
        return null;
      }
      if (existingLocalRef === playerRef || text(initialActorIdsByRef.get(existingLocalRef)) === text(session.player?.id)) {
        addDiagnostic('opening-plan-player-in-scene-cast-stripped', `Canonical Player ref ${existingLocalRef} was removed from NPC cast.`);
        return null;
      }
      let stableId = text(initialActorIdsByRef.get(existingLocalRef));
      if (!committedActorIds.has(stableId)) {
        const approvedInstance = approvedOpeningSpawns.find(actor => text(actor.templateId) === stableId || text(actor.instanceId) === stableId);
        if (approvedInstance) {
          stableId = text(approvedInstance.instanceId);
          bindings.actorIdsByRef.set(existingLocalRef, stableId);
          committedActorIds.add(stableId);
        } else {
          const definitions = transaction.authoritativeActorDefinitions || {};
          const definition = definitions[candidateRef] || definitions[sourceRef] || definitions[suppliedRef]
            || Object.values(definitions).find(entry => text(entry?.templateId) === stableId);
          const placement = list(definition?.placements).find(entry => entry.locationId === targetLocationId);
          if (!definition?.singletonNamed || !placement) {
            addDiagnostic(definition ? 'opening-plan-world-actor-unavailable' : 'opening-plan-actor-binding-unresolved', `Planned participant ${suppliedRef || candidateRef} could not be bound at the current location.`);
            return null;
          }
          const instanceId = `actor:${safeSegment(session.sessionId)}:${safeSegment(definition.templateId)}:world`;
          const instance = storyStartCompiler.materializeActorTemplate(definition.templateId, definition.template, {
            instanceId, locationId: targetLocationId, areaId: targetAreaId, presence: 'present',
            defaultHealthResource: transaction.worldHealthAuthority?.resource
          });
          stableId = instanceId;
          bindings.actorIdsByRef.set(existingLocalRef, instanceId);
          committedActorIds.add(instanceId);
          transaction.pendingOpeningActorOps.push({
            opId: `${transaction.id}:opening-world-actor:${safeSegment(definition.templateId)}`,
            kind: 'actor.spawn', source: 'system',
            reason: 'Materialize a runtime-resolved authoritative World Actor for the OpeningPlan.',
            evidenceRefs: [`opening-plan:${existingLocalRef}`], instance
          });
          actorsByRef.set(existingLocalRef, {
            id: existingLocalRef,
            name: text(instance.name, definition.templateId),
            role: text(instance.role),
            summary: text(instance.summary),
            hardFacts: list(instance.hardFacts),
            capabilities: clone(instance.capabilities || { canMove: null, canSpeak: null, canRespond: null }),
            interactionMode: 'present',
            authority: 'opening-canonical-candidate'
          });
        }
      }
      refProjection.set(suppliedRef, existingLocalRef);
      refProjection.set(candidateRef, existingLocalRef);
      rememberBoundActor(existingLocalRef);
      return { ...participant, ref: existingLocalRef, bindingKind: 'candidate', candidateRef: existingLocalRef };
    }).filter(Boolean).filter((participant, index, all) => all.findIndex(entry => entry.ref === participant.ref) === index);

    const retainedActorIdsByRef = new Map();
    if (playerRef && initialActorIdsByRef.has(playerRef)) retainedActorIdsByRef.set(playerRef, initialActorIdsByRef.get(playerRef));
    plan.cast.sceneParticipants.forEach(participant => {
      const ref = text(participant.ref);
      if (ref && bindings.actorIdsByRef.has(ref)) retainedActorIdsByRef.set(ref, bindings.actorIdsByRef.get(ref));
    });
    bindings.actorIdsByRef = retainedActorIdsByRef;
    const allowedPhaseRefs = new Set([playerRef, ...plan.cast.sceneParticipants.map(participant => text(participant.ref))].filter(Boolean));
    plan.scenePhases = list(plan.scenePhases).map(phase => {
      const requested = Array.isArray(phase.actorRefs) ? [...new Set(phase.actorRefs.map(text).filter(Boolean))] : null;
      if (!requested) return phase;
      const actorRefs = requested.map(ref => refProjection.get(ref) || ref).filter(ref => allowedPhaseRefs.has(ref));
      requested.filter(ref => !allowedPhaseRefs.has(ref) && !refProjection.has(ref)).forEach(ref => {
        addDiagnostic('opening-plan-unknown-actor-ref-stripped', `Unknown phase actor ref ${ref} was stripped.`);
      });
      if (requested.length && !actorRefs.length && phase.required !== true) return null;
      return { ...phase, actorRefs: [...new Set(actorRefs)] };
    }).filter(Boolean);
    const directorContribution = plan.provenance?.directorContribution || {};
    const boundDirectorPhaseCount = list(plan.scenePhases).filter(phase => phase.required !== true).length
      + list(plan.scenePhases).filter(phase => phase.required === true && (
        phase.purpose || phase.developmentIntent || phase.objective || phase.transition
      )).length;
    const runtimeStructuralCollapse = Number(directorContribution.normalizedParticipants || 0) > 0
      && !plan.cast.sceneParticipants.length
      && boundDirectorPhaseCount === 0;
    if ((runtimeStructuralCollapse || (!plan.cast.sceneParticipants.length && !plan.scenePhases.length)) && openingPlanRuntime?.createFallbackOpeningPlan) {
      const fallback = openingPlanRuntime.createFallbackOpeningPlan(transaction.openingSourceCapsule, [
        ...list(plan.diagnostics),
        { code: 'opening-plan-runtime-structural-invalid-fallback', severity: 'warning', message: 'Runtime binding structurally collapsed the directed cast and phases; deterministic fallback was selected.' }
      ]);
      bindings.actorIdsByRef = new Map(initialActorIdsByRef);
      transaction.pendingOpeningActorOps = [];
      transaction.plan.narrativeBrief.openingPlan = clone(fallback);
      transaction.openingPlan = clone(fallback);
      return transaction;
    }
    transaction.plan.narrativeBrief.narratorActors = [playerActor, ...boundActors.filter(actor => text(actor.id) !== playerRef)];
    const plannedRefs = plan.cast.sceneParticipants.map(participant => text(participant.ref)).filter(Boolean);
    transaction.plan.narrativeBrief.scenePolicy = {
      playerId: playerRef,
      currentCharacterIds: [...new Set([playerRef, ...plannedRefs].filter(Boolean))],
      allowedEnterCharacterIds: [],
      allowedLeaveCharacterIds: []
    };
    transaction.plan.scenePolicy = clone(transaction.plan.narrativeBrief.scenePolicy);
    transaction.plan.narrativeBrief.openingPlan = clone(plan);
    transaction.openingPlan = clone(plan);
    return transaction;
  }

  function planGeneratedActors(transaction, narrativeStaged, session, identityResolution = null) {
    if (transaction.openingPlan?.mode === 'directed') {
      return { ops: [], actorIdsByRef: new Map(), blockedRefs: new Set(), authorityBlockedCodes: [] };
    }
    const proposals = list(narrativeStaged.draft?.actorProposals)
      .filter(proposal => proposal?.sceneParticipant === true
        && proposal?.participantKind === 'individual'
        && text(proposal?.ref)
        && text(proposal?.name)
        && !transaction.authoritativeActorDefinitions?.[text(proposal.ref)]
        && !identityResolution?.resolvedRefs?.has(text(proposal.ref))
        && !identityResolution?.blockedRefs?.has(text(proposal.ref)));
    if (!proposals.length) {
      return { ops: [], actorIdsByRef: new Map(), blockedRefs: new Set(), authorityBlockedCodes: [] };
    }
    const playerMove = [...list(transaction.resolution?.approvedOps)].reverse().find(op => op.kind === 'player.move');
    const approvedScene = [...list(transaction.resolution?.approvedOps)].reverse().find(op => op.kind === 'scene.set');
    const targetLocationId = text(playerMove?.locationId, session.locationState.currentLocationId);
    const targetAreaId = text(playerMove?.areaId || approvedScene?.areaId, session.locationState.currentAreaId);
    const existingActors = list(session.actorInstances);
    const actorIdsByRef = new Map();
    const blockedRefs = new Set();
    const authorityBlockedCodes = [];
    const spawnOps = [];

    proposals.forEach(proposal => {
      const ref = text(proposal.ref);
      const evidenceRefs = [`actor-proposal:${ref}`];
      const token = generatedActorToken(transaction.id, ref);
      const instanceId = `actor:generated:${token}`;
      const templateId = `npc:generated:${token}`;
      const existingByStableId = existingActors.find(actor => actor.instanceId === instanceId);
      const sameGeneratedIdentity = existingByStableId?.data?.sourceTransactionId === transaction.id
        && existingByStableId?.data?.proposalRef === ref;
      const exactIdentityCollision = existingActors.some(actor => (
        actor.instanceId === ref || actor.templateId === ref
      ));
      if ((existingByStableId && !sameGeneratedIdentity)
        || exactIdentityCollision) {
        blockedRefs.add(ref);
        authorityBlockedCodes.push('generated-actor-identity-conflict');
        return;
      }
      actorIdsByRef.set(ref, instanceId);
      spawnOps.push({
        opId: `${transaction.id}:generated-actor:${token}`,
        kind: 'actor.spawn',
        source: 'system',
        reason: 'Materialize a validated current-scene narrative actor proposal.',
        evidenceRefs,
        instance: {
          instanceId,
          templateId,
          name: text(proposal.name),
          role: text(proposal.role, 'scene participant'),
          summary: text(proposal.summary, 'A participant introduced in the current scene.'),
          ...(text(proposal.currentDesire) ? { currentDesire: text(proposal.currentDesire) } : {}),
          speechGuidance: text(proposal.speechGuidance),
          presence: 'present',
          locationId: targetLocationId,
          areaId: targetAreaId,
          hardFacts: [],
          capabilities: { canMove: null, canSpeak: null, canRespond: null },
          resources: transaction.worldHealthAuthority?.resource ? [clone(transaction.worldHealthAuthority.resource)] : [],
          statuses: [],
          relationships: {},
          knowledge: [],
          data: {
            source: 'narrative-actor-proposal',
            sourceLanguage: text(transaction.plan?.narrativeBrief?.languageContext?.outputLanguage, session.settings.narrativeLanguage),
            sourceTransactionId: transaction.id,
            proposalRef: ref
          }
        }
      });
      if (!transaction.worldHealthAuthority?.resource && transaction.worldHealthAuthority?.diagnosticCode) {
        authorityBlockedCodes.push(transaction.worldHealthAuthority.diagnosticCode);
      }
    });

    return {
      ops: spawnOps,
      actorIdsByRef,
      blockedRefs,
      authorityBlockedCodes: [...new Set(authorityBlockedCodes)]
    };
  }

  function finalSceneReconciliationOp(transaction, session, plannedOps) {
    const playerMove = [...plannedOps].reverse().find(op => op.kind === 'player.move');
    const approvedScene = [...plannedOps].reverse().find(op => op.kind === 'scene.set');
    const actorOps = plannedOps.filter(op => ['actor.spawn', 'actor.move', 'actor.despawn'].includes(op.kind));
    if (!playerMove && !actorOps.length) return { ops: [], authorityBlockedCodes: [] };
    const targetLocationId = text(playerMove?.locationId, session.locationState.currentLocationId);
    const targetAreaId = text(playerMove?.areaId || approvedScene?.areaId, session.locationState.currentAreaId);
    const actors = new Map(list(session.actorInstances).map(actor => [actor.instanceId, clone(actor)]));
    actorOps.filter(op => op.kind === 'actor.spawn').forEach(op => actors.set(op.instance.instanceId, clone(op.instance)));
    actorOps.filter(op => op.kind === 'actor.move').forEach(op => {
      const actor = actors.get(op.actorInstanceId);
      if (!actor) return;
      actor.locationId = op.locationId;
      actor.areaId = op.areaId;
      if (op.presence !== undefined) actor.presence = op.presence;
    });
    actorOps.filter(op => op.kind === 'actor.despawn').forEach(op => {
      const actor = actors.get(op.actorInstanceId);
      if (actor) actor.presence = op.finalState;
    });
    const availableAtTarget = actor => actor.presence === 'present'
      && actor.locationId === targetLocationId
      && actor.areaId === targetAreaId;
    const sceneActorIds = playerMove
      ? new Set([...actors.values()].filter(availableAtTarget).map(actor => actor.instanceId))
      : new Set(approvedScene
          ? list(approvedScene.actorInstanceIds).map(text)
          : list(session.scene?.actorInstanceIds).map(text));
    if (!playerMove) {
      for (const op of actorOps) {
        const actorId = op.kind === 'actor.spawn' ? op.instance.instanceId : op.actorInstanceId;
        const actor = actors.get(actorId);
        if (actor && availableAtTarget(actor)) sceneActorIds.add(actorId);
        else sceneActorIds.delete(actorId);
      }
    }
    const actorInstanceIds = [...sceneActorIds].filter(id => {
      const actor = actors.get(id);
      const mode = playerMove ? 'present' : text(approvedScene?.actorInteractionModes?.[id]
        || session.scene?.actorInteractionModes?.[id], 'present');
      return mode === 'reachable' ? actor?.presence !== 'destroyed' : availableAtTarget(actor || {});
    });
    const actorInteractionModes = Object.fromEntries(actorInstanceIds.map(id => [
      id,
      playerMove ? 'present' : text(approvedScene?.actorInteractionModes?.[id]
        || session.scene?.actorInteractionModes?.[id], 'present')
    ]));
    const evidenceRefs = [...new Set(plannedOps.flatMap(op => list(op.evidenceRefs)))];
    return {
      ops: [{
        opId: `${transaction.id}:zz:final-scene`,
        kind: 'scene.set',
        source: 'system',
        reason: 'Project the current Scene from authoritative Player and Actor hard state.',
        evidenceRefs: [...new Set(evidenceRefs)],
        areaId: targetAreaId,
        actorInstanceIds,
        actorInteractionModes,
        unresolvedEventIds: approvedScene
          ? list(approvedScene.unresolvedEventIds)
          : playerMove ? [] : list(session.scene?.unresolvedEventIds)
      }],
      authorityBlockedCodes: []
    };
  }

  function bindActorRefs(draft, materialization) {
    if (!materialization.actorIdsByRef.size && !materialization.blockedRefs.size) return draft;
    const bound = clone(draft);
    bound.blocks = list(bound.blocks).map(block => {
      if (block.type === 'dialogue') {
        const speakerRef = text(block.speakerId);
        if (materialization.actorIdsByRef.has(speakerRef)) {
          return { ...block, speakerId: materialization.actorIdsByRef.get(speakerRef) };
        }
        if (materialization.blockedRefs.has(speakerRef)) {
          return { id: block.id, type: 'narration', characterActions: [], text: block.text };
        }
      }
      if (block.type === 'narration') {
        return block;
      }
      return block;
    });
    return bound;
  }

  function recordSpeakerLinks(base, blocks, brief) {
    const refs = new Set(base);
    const speakers = new Set(blocks.filter(b => brief?.writerScene || b.type === 'dialogue')
      .map(b => b.speakerInstanceId).filter(id => id && !refs.has(id)));
    return { relatedRefs: [...refs, ...speakers],
      ...(brief?.writerScene ? { speechOnlyRefs: [...speakers] } : {}) };
  }

  function renderBoundDraft(draft, session) {
    const namesById = new Map();
    if (text(session?.player?.id) && text(session?.player?.name)) {
      namesById.set(text(session.player.id), text(session.player.name));
    }
    list(session?.actorInstances).forEach(actor => {
      const name = text(actor?.name);
      if (!name) return;
      if (text(actor?.instanceId)) namesById.set(text(actor.instanceId), name);
      if (text(actor?.templateId) && !namesById.has(text(actor.templateId))) {
        namesById.set(text(actor.templateId), name);
      }
    });
    const outputLanguage = text(
      session?.settings?.primaryDisplayLanguage
      || session?.settings?.narrativeLanguage
      || session?.worldRef?.narrativeLanguage
      || session?.worldRef?.sourceLanguage,
      'zh-CN'
    ).toLowerCase();
    const chinese = outputLanguage.startsWith('zh');
    return historyRuntime.renderBlocks(list(draft?.blocks), (block, index, blocks) => {
      if (block?.type !== 'dialogue') {
        const line = text(block?.text);
        return chinese && block?.type === 'narration' && blocks[index + 1]?.type === 'dialogue'
          ? line.replace(/([问答说笑喊叫]道)。$/u, '$1：') : line;
      }
      const speakerName = namesById.get(text(block.speakerId));
      if (!speakerName) return text(block.text);
      const delivery = text(block.delivery);
      if (!chinese) return `${speakerName}${delivery ? ` (${delivery})` : ''}: “${text(block.text)}”`;
      if (historyRuntime.hasSpeechLeadIn(blocks[index - 1], speakerName, namesById.values(), block.speakerId === session.player.id)) return `“${text(block.text)}”`;
      const readableDelivery = historyRuntime.chineseSpeechTag(delivery);
      return `${speakerName}${readableDelivery}“${text(block.text)}”`;
    });
  }

  function prepareTurnV2Staging(transaction, result, session) {
    if (!transaction?.resolution || !transaction.narrativeTransaction || !sessionV2?.isSessionV2?.(session)) throw new Error('A live Session v2 GM transaction is required.');
    const narrativeLint = result?.narrativeDraftAccepted === true
      ? { draft: result.draft, authorityBlockedCodes: [] }
      : narrativeDraftContract.lintNarrativeDraft(
          result?.draft,
          transaction.narrativeTransaction.plan.narrativeBrief
        );
    if (narrativeLint?.errors?.length) {
      throw Object.assign(new Error(narrativeLint.errors[0]), {
        ...(narrativeLint.errorCodes?.[0] ? { code: narrativeLint.errorCodes[0] } : {})
      });
    }
    if (!narrativeLint?.draft) throw new Error('An accepted NarrativeDraft is required.');
    const stagedResult = {
      ...result,
      draft: narrativeLint.draft,
      validationWarnings: list(result?.validationWarnings),
      authorityBlockedCodes: uniqueDiagnosticCodes([
        ...list(result?.authorityBlockedCodes),
        ...list(narrativeLint.authorityBlockedCodes)
      ])
    };
    const narrativeStaged = {
      draft: stagedResult.draft,
      sceneChanges: normalizeSceneChanges(stagedResult.draft)
    };
    narrativeStaged.draft = bindActorRefs(narrativeStaged.draft, transaction.narratorActorBindings);
    const identityResolution = resolveActorProposalAuthorities(transaction, narrativeStaged, session);
    const authoritativeActors = planAuthoritativeActors(transaction, narrativeStaged, session, identityResolution);
    const generatedActors = planGeneratedActors(transaction, narrativeStaged, session, identityResolution);
    narrativeStaged.draft = bindActorRefs(narrativeStaged.draft, authoritativeActors);
    narrativeStaged.draft = bindActorRefs(narrativeStaged.draft, generatedActors);
    narrativeStaged.sceneChanges = normalizeSceneChanges(narrativeStaged.draft);
    const plannedOps = [
      ...list(transaction.planningTriggerOps),
      ...list(transaction.resolution.approvedOps),
      ...list(transaction.pendingOpeningActorOps),
      ...authoritativeActors.ops,
      ...generatedActors.ops
    ];
    const sceneAssessment = finalSceneReconciliationOp(transaction, session, plannedOps);
    const plannedTurnOps = [
      ...plannedOps,
      ...sceneAssessment.ops.map(op => transaction.dmReceipt ? { ...op, actionOrder: Math.max(0, ...plannedOps.map(entry => entry.actionOrder || 0)) } : op)
    ];
    const ops = stateReducer.expandStateOps(session, plannedTurnOps, { transactionId: transaction.id, checks: transaction.resolution.checks, locationCatalog: transaction.locationCatalog });
    const preview = stateReducer.applyStateOps(session, ops, {
      transactionId: transaction.id,
      timestamp: transaction.timestamp,
      checks: transaction.resolution.checks,
      locationCatalog: transaction.locationCatalog,
      expandDerivedOps: false
    });
    if (!preview.ok) throw Object.assign(new Error(preview.errors[0]?.message || 'Session v2 pre-trigger StateOps failed.'), { validation: preview.errors });
    const candidateSession = preview.session;
    candidateSession.turn = Math.max(candidateSession.turn, transaction.resolution.turn);
    const reviewable = transaction.dmReceipt && !transaction.openingPlan && !transaction.resolution.checks.length
      && session.encounter?.status !== 'active' && candidateSession.encounter?.status !== 'active'
      && !transaction.dmReceipt.steps.some(step => step.status !== 'applied');
    return {
      transactionId: transaction.id,
      baseRevision: session.revision,
      stagedResult,
      narrativeStaged,
      acceptedBoundDraft: narrativeStaged.draft,
      authoritativeActors,
      generatedActors,
      sceneAssessment,
      preTriggerOps: ops,
      preTriggerReduction: preview,
      ...(reviewable ? { storyReview: dmRuntime.storyReview(candidateSession, narrativeStaged.draft, ops) } : {}),
      candidateSession
    };
  }

  function stageTurnV2(transaction, result, adapter, session, preparedStaging = null) {
    if (!transaction?.resolution || !transaction.narrativeTransaction || !sessionV2?.isSessionV2?.(session)) throw new Error('A live Session v2 GM transaction is required.');
    const staging = preparedStaging || prepareTurnV2Staging(transaction, result, session);
    if (staging.transactionId !== transaction.id || staging.baseRevision !== session.revision) throw new Error('The prepared Session v2 turn staging no longer matches the live transaction.');
    const { stagedResult, narrativeStaged, authoritativeActors, generatedActors, sceneAssessment } = staging;
    const rootOps = [...staging.preTriggerOps];
    const triggerPlan = triggerRuntime?.compileStateTriggerOps
      ? triggerRuntime.compileStateTriggerOps({
          session, structuralSession: staging.candidateSession, triggers: transaction.stateTriggers, acceptedDraft: staging.acceptedBoundDraft,
          semanticResponse: result?.triggerSemanticResponse,
          questTemplates: transaction.triggerQuestTemplates, itemTemplates: transaction.triggerItemTemplates,
          transactionId: transaction.id,
          narrativeEventTemplates: transaction.triggerNarrativeEventTemplates,
          storyStartTemplate: transaction.triggerStoryStartTemplate,
          turn: transaction.resolution.turn
        })
      : { ops: [], diagnostics: [] };
    if (list(transaction.projectedTriggerStoryInstructionIds).length) {
      rootOps.push({ opId: `${transaction.id}:trigger-story-consume`, kind: 'trigger.story.consume', source: 'system', reason: 'trigger-story-guidance-delivered', evidenceRefs: [], instructionIds: list(transaction.projectedTriggerStoryInstructionIds) });
    }
    const triggerActionOrder = Math.max(0, ...staging.preTriggerOps.map(op => op.actionOrder || 0)) + 1;
    rootOps.push(...list(triggerPlan.ops).map(op => transaction.dmReceipt ? { ...op, actionOrder: triggerActionOrder } : op));
    if (list(triggerPlan.ops).some(op=>op.kind==='resource.adjust')) {
      const extra = mortalityPlanner.planMortalityOps({session:staging.candidateSession,plannedOps:triggerPlan.ops,
        turn:transaction.resolution.turn,transactionId:transaction.id+':world'});
      rootOps.push(...extra.map(op=>({...op,actionOrder:triggerActionOrder})));
    }
    let corrections = [];
    if (staging.storyReview && result?.triggerSemanticResponse?.observations?.length) {
      corrections = dmRuntime.planStoryCorrections(staging.candidateSession, staging.storyReview,
        result.triggerSemanticResponse.observations, { transactionId: transaction.id, order: triggerActionOrder + 1,
          priorOps: rootOps, healthResource: transaction.worldHealthAuthority?.resource });
      rootOps.push(...corrections);
    }
    const hasAdditionalOps = rootOps.length > staging.preTriggerOps.length;
    const ops = hasAdditionalOps
      ? stateReducer.expandStateOps(session, rootOps, {
          transactionId: transaction.id, checks: transaction.resolution.checks, locationCatalog: transaction.locationCatalog,
          inputOpIds: [...(staging.preTriggerOps.inputOpIds || staging.preTriggerOps.map(op => op.opId)),
            ...rootOps.slice(staging.preTriggerOps.length).map(op => op.opId)]
        })
      : staging.preTriggerOps;
    const reduced = hasAdditionalOps
      ? stateReducer.applyStateOps(session, ops, {
          transactionId: transaction.id,
          timestamp: transaction.timestamp,
          checks: transaction.resolution.checks,
          locationCatalog: transaction.locationCatalog,
          expandDerivedOps: false
        })
      : staging.preTriggerReduction;
    if (!reduced.ok) throw Object.assign(new Error(reduced.errors[0]?.message || 'Session v2 StateOps failed.'), { validation: reduced.errors });
    const candidate = hasAdditionalOps ? reduced.session : clone(reduced.session);
    candidate.turn = Math.max(candidate.turn, transaction.resolution.turn);
    if (!ops.length) {
      candidate.revision = session.revision + 1;
      candidate.updatedAt = transaction.timestamp;
      candidate.transactions.lastTransactionId = transaction.id;
      candidate.transactions.auditRecords.push({ transactionId: transaction.id, baseRevision: session.revision, nextRevision: candidate.revision, timestamp: transaction.timestamp, opIds: [], ops: [] });
    }
    const renderedText = renderBoundDraft(narrativeStaged.draft, candidate);
    const auditRecord = [...candidate.transactions.auditRecords].reverse().find(record => record.transactionId === transaction.id);
    if (auditRecord) {
      auditRecord.checks = clone(transaction.resolution?.checks || []);
      if (transaction.dmReceipt) auditRecord.dmExecution = {
        configuration: clone(transaction.plan.gmGenerationConfiguration || transaction.generationConfiguration), models: clone(transaction.dmModels),
        queries: clone(transaction.dmQueryLog), steps: transaction.dmReceipt.steps.map(step => ({ order: step.order, actorId: step.actorId, status: step.status }))
      };
      if (transaction.actionAssessment || transaction.actionAdjudicationAudit) {
        if (transaction.actionAssessment) auditRecord.actionAssessment = clone(transaction.actionAssessment);
        auditRecord.actionAdjudication = clone(transaction.actionAdjudicationAudit || {});
      }
    }
    const appliedOps = list(reduced.appliedOps);
    const settlements = settlementProjector.projectSettlements(session, candidate, appliedOps, {
      locale: candidate.settings?.uiLanguage,
      transitions: reduced.operationTransitions
    });
    const checkResults = projectCheckResults(session, transaction.resolution.checks);
    const proposedEvent = narrativeStaged.draft?.majorEvent;
    const diagnostics = generationDiagnostics((proposedEvent?.proposal === true)
      || authoritativeActors.authorityBlockedCodes.length
      || generatedActors.authorityBlockedCodes.length
      || sceneAssessment.authorityBlockedCodes.length
      ? {
          ...stagedResult,
          authorityBlockedCodes: uniqueDiagnosticCodes([
            ...list(result?.authorityBlockedCodes),
            ...(proposedEvent?.proposal === true ? ['major-event-proposal-blocked'] : []),
            ...authoritativeActors.authorityBlockedCodes,
            ...generatedActors.authorityBlockedCodes,
            ...sceneAssessment.authorityBlockedCodes
          ])
        }
      : stagedResult);
    const visit = locationHistory?.projectVisit(session, candidate, appliedOps, {
      turn: transaction.resolution.turn,
      transactionId: transaction.id,
      timestamp: transaction.timestamp
    });
    locationHistory?.appendVisit(candidate, visit);
    const recordBlocks = historyRuntime.historyBlocks(list(narrativeStaged.draft?.blocks),
      transaction.plan.narrativeBrief, transaction.narratorActorBindings?.actorIdsByRef);
    const record = {
      id: `record:${transaction.id}`,
      sourceTransactionId: transaction.id,
      ...recordSpeakerLinks([candidate.locationState.currentLocationId, candidate.locationState.currentAreaId,
        ...list(transaction.dmReceipt?.relatedRefs),
        ...appliedOps.flatMap(op => [op.instance?.instanceId, op.actorInstanceId, op.object?.objectId, op.objectId, op.actorId, op.to?.actorId, op.from?.actorId]),
        session.player.id, ...list(transaction.resolution.actionSet?.attempts).flatMap(attempt => [attempt.actorId, ...list(attempt.intent?.targetIds)])].filter(Boolean),
        recordBlocks, transaction.plan.narrativeBrief),
      stateRevision: candidate.revision,
      turn: transaction.resolution.turn,
      kind: transaction.resolution.intent.kind === 'opening' ? 'opening' : 'turn',
      action: transaction.resolution.intent.kind === 'opening' ? '' : transaction.resolution.intent.rawText,
      text: renderedText,
      blocks: recordBlocks,
      checkResults: clone(checkResults),
      settlements: clone(settlements),
      ...(diagnostics ? { generationDiagnostics: diagnostics } : {}),
      ...(transaction.openingPlan ? {
        openingPlanSnapshot: {
          contractVersion: 1,
          plan: clone(transaction.openingPlan),
          actorBindings: [...(transaction.narratorActorBindings?.actorIdsByRef instanceof Map
            ? transaction.narratorActorBindings.actorIdsByRef.entries()
            : [])].map(([ref, actorInstanceId]) => ({ ref, actorInstanceId }))
        }
      } : {}),
      narrativeRetrySnapshot: finalizeNarrativeRetrySnapshot(transaction, candidate, authoritativeActors, generatedActors, corrections, staging.candidateSession),
      createdAt: transaction.timestamp
    };
    registerNarrativeSoftProps(candidate, narrativeStaged.draft, record);
    const languageContext = transaction.plan?.narrativeBrief?.languageContext || {};
    const stampedRecord = sessionV2.stampNarrativeRecord(record,
      text(languageContext.outputLanguage, session.settings.narrativeLanguage), text(languageContext.subtitleLanguage), true);
    historyRuntime.attachMemoryNote(stampedRecord, narrativeStaged.draft?.memoryNote);
    historyRuntime.updateMemories(candidate, list(candidate.narrative.records));
    candidate.narrative.records = [...list(candidate.narrative.records).slice(-79).map(historyRuntime.withoutRetryPlan), stampedRecord];
    const openingLanguage = text(languageContext.outputLanguage || candidate.settings?.narrativeLanguage || candidate.worldRef?.narrativeLanguage).toLowerCase();
    const openingDetails = openingLanguage.startsWith('zh')
      ? '开场已记录为系统事件。'
      : 'The opening was recorded as a system event.';
    const openingEvent = transaction.resolution.intent.kind === 'opening' ? {
      category: 'adventure', subtype: 'adventure-start',
      title: text(transaction.storyStartName, openingLanguage.startsWith('zh') ? '故事开始' : 'Adventure begins'),
      summary: openingLanguage.startsWith('zh') ? '冒险已经开始。' : 'The adventure has begun.',
      details: openingDetails
    } : null;
    if (openingEvent) {
      const details = text(openingEvent.details, openingDetails);
      const eventTitle = text(openingEvent.title, `Turn ${record.turn} major event`);
      const localSummary = openingLanguage.startsWith('zh')
        ? `${eventTitle}已作为系统事件记录。`
        : `${eventTitle} was recorded as a system event.`;
      const event = {
        id: `event:${transaction.id}`, kind: 'major-event', category: text(openingEvent.category), subtype: text(openingEvent.subtype), turn: record.turn,
        title: eventTitle, summary: text(openingEvent.summary, localSummary), summarySource: text(openingEvent.summarySource, 'runtime-fallback'), authority: 'system', details,
        narrativeRecordIds: [record.id], relatedRefs: list(openingEvent.relatedRefs).map(String).filter(Boolean), createdAt: transaction.timestamp,
        sourceTransactionId: transaction.id, sourceOpIds: appliedOps.map(op => op.opId)
      };
      if (openingEvent.summarySource) event.summarySource = text(openingEvent.summarySource);
      const eventValidation = validateMajorEvent(event);
      if (!eventValidation.ok) throw Object.assign(new Error('Major event proposal failed validation.'), { validation: eventValidation });
      candidate.canon.events = [event, ...list(candidate.canon.events)];
    }
    const validation = sessionV2.validateSessionV2(candidate);
    if (!validation.ok) throw Object.assign(new Error(validation.errors?.[0]?.message || 'Session v2 turn produced an invalid candidate.'), { validation });
    return { transactionId: transaction.id, base: transaction.base, plan: transaction.plan, resolution: transaction.resolution, draft: narrativeStaged.draft, renderedText, checkResults, settlements, appliedOps, triggerDiagnostics: list(triggerPlan.diagnostics), locationVisit: visit, sceneChanges: narrativeStaged.sceneChanges, nextSession: candidate };
  }

  function playerAgencyRows(resolution, options) {
    if (options.dmResolution) return list(options.dmDecision?.actions).flatMap((action, index) => {
      const step = options.dmReceipt?.steps?.[index];
      if (!step || step.status === 'blocked' || step.actorId !== options.dmPlayerId && step.actorId !== 'player') return [];
      const classes = narrativeDraftContract.normalizeAgencyClasses(action.agencyClasses || (action.type === 'attack' ? ['attack'] : []));
      if (classes === null) throw Object.assign(new Error('DM Player agency metadata is invalid.'), { code: 'dm-agency-invalid' });
      return classes.length ? [{ attemptId: deterministicAttemptId(resolution.transactionId, index), classes }] : [];
    });
    if (options.opening || !resolution.assessment && !Array.isArray(options.actionAssessment?.attempts)) return [];
    const assessments = Array.isArray(options.actionAssessment?.attempts) ? options.actionAssessment.attempts : [resolution.assessment];
    const sidecar = options.agencyByAssessment;
    if (!Array.isArray(sidecar) || sidecar.length !== assessments.length
      || sidecar.some(classes => narrativeDraftContract.normalizeAgencyClasses(classes) === null)) {
      throw Object.assign(new Error('Action Assessment requires aligned structured Player agency metadata.'), {
        code: 'action-assessment-schema-invalid', recoverable: true
      });
    }
    return assessments.flatMap((assessment, index) => {
      const source = Array.isArray(options.actionAssessment?.attempts) ? assessment : options.actionAssessment || assessment;
      if (['blocked', 'unsupported', 'unresolvable', 'clarification-required'].includes(text(source?.status))
        || ['consideration', 'hypothetical'].includes(text(source?.normalizedIntent?.execution))) return [];
      const attemptId = Array.isArray(options.actionAssessment?.attempts)
        ? deterministicAttemptId(resolution.transactionId, index)
        : resolution.actionSet?.primaryAttemptId;
      const classes = narrativeDraftContract.normalizeAgencyClasses(sidecar[index]);
      return classes.length ? [{ attemptId, classes }] : [];
    });
  }

  function retainedPlayerAgencyAuthority(session, resolution, authority) {
    const effective = new Set(list(resolution.actionSet?.attempts).filter(attempt => {
      const assessment = attempt.assessment;
      return [text(session.player.id), 'player'].includes(text(attempt.actorId))
        && !['blocked', 'unsupported', 'unresolvable', 'clarification-required'].includes(text(assessment?.status))
        && !['consideration', 'hypothetical'].includes(text(assessment?.normalizedIntent?.execution))
        && !['diegetic-blocked', 'needs-clarification', 'unsupported-resolution'].includes(text(attempt.resolution?.outcome));
    }).map(attempt => attempt.attemptId));
    return { contractVersion: 1, attempts: list(authority?.attempts).filter(row => effective.has(row.attemptId)).map(clone) };
  }

  function finalizeNarrativeRetrySnapshot(transaction, candidate, authoritativeActors, generatedActors, corrections, beforeReview) {
    const formalActors = new Map([
      [text(candidate.player.id), candidate.player],
      ...list(candidate.actorInstances).map(actor => [text(actor.instanceId), actor])
    ]);
    const bindings = new Map();
    for (const source of [transaction.narratorActorBindings, authoritativeActors, generatedActors]) {
      for (const [ref, targetId] of source?.actorIdsByRef instanceof Map ? source.actorIdsByRef : []) {
        // Existing local refs may still target a world template. Resolve that
        // exact structural binding through the successful materialization map.
        const actorId = formalActors.has(targetId) ? targetId
          : authoritativeActors?.actorIdsByRef?.get(targetId) || generatedActors?.actorIdsByRef?.get(targetId);
        if (!text(ref) || !formalActors.has(actorId) || source?.blockedRefs?.has(ref)) continue;
        if (bindings.has(ref) && bindings.get(ref) !== actorId) {
          throw Object.assign(new Error('Conflicting formal Actor identities in Narrative Retry authority.'), { code: 'retry-actor-binding-conflict' });
        }
        bindings.set(ref, actorId);
      }
    }
    const plan = clone(transaction.plan);
    if (corrections.length) {
      const confirmed = [];
      const handoffs = writerHandoffs(corrections, beforeReview, plan.narrativeBrief, bindings);
      for (const op of corrections) {
        if (op.kind === 'actor.spawn') {
          let i = bindings.size + 1;
          while (bindings.has('actor@' + i)) i++;
          const ref = 'actor@' + i;
          bindings.set(ref, op.instance.instanceId);
          plan.narrativeBrief.scenePolicy.currentCharacterIds.push(ref);
          confirmed.push({ kind: op.kind, ref, name: op.instance.name });
        } else if (op.kind === 'resource.adjust') {
          confirmed.push({ kind: op.kind, actor: formalActors.get(op.actorId)?.name, direction: op.delta < 0 ? 'loss' : 'gain' });
        } else if (op.kind === 'object.create') {
          confirmed.push({ opId: op.opId, kind: op.kind, name: op.object.name, owner: op.owner, quantity: op.object.quantity });
        } else if (op.kind === 'object.transfer' || op.kind === 'inventory.adjust') {
          confirmed.push({ opId: op.opId, kind: op.kind, objectId: op.objectId, from: op.from, to: op.to,
            itemTemplateId: op.itemTemplateId, quantity: op.quantity || -op.quantityDelta });
        }
      }
      plan.narrativeBrief.dmExecution.confirmedOnReview = confirmed;
      if (handoffs.length) plan.narrativeBrief.dmExecution.handoffs = [
        ...list(plan.narrativeBrief.dmExecution.handoffs), ...handoffs
      ];
    }
    const savedDescriptors = new Map(list(plan.narrativeBrief.narratorActors).map(actor => [actor.id, actor]));
    plan.narrativeBrief.narratorActors = [...bindings].map(([ref, actorId]) => {
      const actor = formalActors.get(actorId);
      return {
        ...(savedDescriptors.get(ref) || {}), id: ref, name: text(actor.name, actorId),
        role: text(actor.role), summary: boundedText(actor.summary, 520),
        currentDesire: boundedText(actor.currentDesire, 320), speechGuidance: boundedText(actor.speechGuidance, 320),
        hardFacts: clone(actor.hardFacts || []), capabilities: clone(actor.capabilities || {}),
        authority: actorId === candidate.player.id ? 'canonical-player' : 'authoritative-present'
      };
    });
    return { contractVersion: 1, plan, actorBindings: [...bindings].map(([ref, actorInstanceId]) => ({ ref, actorInstanceId })) };
  }

  function committedNarrativeRetryEligibilityV2(session) {
    if (!sessionV2?.isSessionV2?.(session)) return { eligible: false, reason: 'session-v2-required' };
    if (session.readOnly === true || session.incompatible === true || session.blocked === true) {
      return { eligible: false, reason: 'session-unavailable' };
    }
    const record = list(session.narrative?.records).at(-1);
    if (!record) return { eligible: false, reason: 'narrative-missing' };
    const snapshot = record.kind === 'opening'
      ? (record.openingPlanSnapshot || record.narrativeRetrySnapshot)
      : record.narrativeRetrySnapshot;
    if (!snapshot?.plan || !Array.isArray(snapshot.actorBindings)) {
      return { eligible: false, reason: 'authority-snapshot-missing', recordId: record.id };
    }
    if (record.kind !== 'opening' && !narrativeDraftContract.validatedPlayerAgencyAuthority(snapshot.plan.narrativeBrief)) {
      return { eligible: false, reason: 'structured-authority-insufficient', recordId: record.id };
    }
    const bindings = new Map();
    const formalIds = new Set([session.player.id, ...list(session.actorInstances).map(actor => actor.instanceId)]);
    for (const binding of snapshot.actorBindings) {
      if (!text(binding?.ref) || !formalIds.has(binding?.actorInstanceId)
        || bindings.has(binding.ref) && bindings.get(binding.ref) !== binding.actorInstanceId) {
        return { eligible: false, reason: 'retry-actor-binding-invalid', recordId: record.id };
      }
      bindings.set(binding.ref, binding.actorInstanceId);
    }
    if (record.kind !== 'opening' && bindings.get(snapshot.plan.narrativeBrief.scenePolicy?.playerId) !== session.player.id) {
      return { eligible: false, reason: 'retry-player-binding-invalid', recordId: record.id };
    }
    if (record.kind !== 'opening' && list(snapshot.plan.narrativeBrief.narratorActors).some(actor => !bindings.has(actor?.id))) {
      return { eligible: false, reason: 'retry-cast-binding-invalid', recordId: record.id };
    }
    return { eligible: true, reason: 'eligible', recordId: record.id, turn: record.turn, kind: record.kind };
  }

  function buildCommittedNarrativeRetryV2(session, { sourceTask = null } = {}) {
    if (!sessionV2?.isSessionV2?.(session)) throw new Error('A Session v2 instance is required.');
    const record = list(session.narrative?.records).at(-1);
    const eligibility = committedNarrativeRetryEligibilityV2(session);
    if (!eligibility.eligible) {
      const error = new Error('The latest committed narrative has no reusable authority snapshot.');
      error.code = eligibility.reason;
      throw error;
    }
    const snapshot = record.kind === 'opening'
      ? (record.openingPlanSnapshot || record.narrativeRetrySnapshot)
      : record.narrativeRetrySnapshot;
    if (record.kind !== 'opening') {
      const plan = clone(snapshot.plan);
      plan.narrativeBrief.committedNarrativeRetry = true;
      plan.narrativeBrief.collectMemory = true;
      if (sourceTask && typeof sourceTask === 'object') plan.narrativeBrief.aiTask = clone(sourceTask);
      return {
        contractVersion: 1,
        id: `retry:${record.id}:${session.revision + 1}`,
        recordId: record.id,
        base: { revision: session.revision, updatedAt: session.updatedAt },
        actorBindings: clone(snapshot.actorBindings),
        plan: {
          ...plan,
          id: `retry:${record.id}:${session.revision + 1}`,
          turn: record.turn,
        }
      };
    }
    const actorsById = new Map(list(session.actorInstances).map(actor => [text(actor.instanceId), actor]));
    const narratorActors = snapshot.actorBindings.map(binding => {
      const actorId = text(binding.actorInstanceId);
      const actor = actorId === text(session.player?.id) ? session.player : actorsById.get(actorId);
      if (!actor) return null;
      return {
        id: text(binding.ref), name: text(actor.name, actorId), role: text(actor.role), summary: boundedText(actor.summary, 520),
        hardFacts: list(actor.hardFacts), capabilities: clone(actor.capabilities || { canMove: null, canSpeak: null, canRespond: null }),
        interactionMode: 'present', authority: actorId === text(session.player?.id) ? 'canonical-player' : 'authoritative-present'
      };
    }).filter(Boolean);
    const playerBinding = snapshot.actorBindings.find(binding => text(binding.actorInstanceId) === text(session.player?.id));
    const plan = clone(snapshot.plan);
    const currentCharacterIds = [...new Set([
      text(playerBinding?.ref),
      ...list(plan.cast?.sceneParticipants).map(participant => text(participant.ref))
    ].filter(Boolean))];
    const retryTask = sourceTask && typeof sourceTask === 'object'
      ? clone(sourceTask)
      : resolveEffectiveAiTask({}, 'generateInitialStart')?.task;
    const narrativeBrief = {
      contractVersion: 1,
      collectMemory: true,
      committedNarrativeRetry: true,
      playerAgencyAuthority: { contractVersion: 1, attempts: [] },
      aiTask: retryTask || { taskName: 'generateInitialStart', source: 'framework-fallback', rawContent: {} },
      languageContext: {
        uiLanguage: text(session.settings?.uiLanguage, 'zh-CN'),
        narrativeLanguage: text(record.sourceLanguage || session.settings?.narrativeLanguage || session.worldRef?.narrativeLanguage, 'zh-CN'),
        outputLanguage: text(record.sourceLanguage || session.settings?.narrativeLanguage || session.worldRef?.narrativeLanguage, 'zh-CN'),
        ...(text(record.translationLanguage ?? session.settings?.subtitleLanguage) && text(record.translationLanguage ?? session.settings.subtitleLanguage).toLowerCase() !== text(record.sourceLanguage || session.settings?.narrativeLanguage || session.worldRef?.narrativeLanguage, 'zh-CN').toLowerCase()
          ? { subtitleLanguage: text(record.translationLanguage ?? session.settings.subtitleLanguage) }
          : {})
      },
      narratorActors,
      scenePolicy: { playerId: text(playerBinding?.ref), currentCharacterIds, allowedEnterCharacterIds: [], allowedLeaveCharacterIds: [] },
      openingPlan: plan,
      requiredFacts: list(plan.constraints?.requiredBeats).map((beat, index) => ({ id: text(beat.id || beat.beatId, `opening-beat-${index + 1}`), text: text(beat.meaning || beat.literalText || beat.kind) })),
      forbiddenFacts: [],
      groundingIds: [],
      currentLocationSignature: {
        locationId: text(session.locationState?.currentLocationId),
        areaId: text(session.locationState?.currentAreaId)
      },
      softValidation: { openingQuality: 'warning-only' }
    };
    return {
      contractVersion: 1,
      id: `retry:${record.id}:${session.revision + 1}`,
      recordId: record.id,
      base: { revision: session.revision, updatedAt: session.updatedAt },
      actorBindings: clone(snapshot.actorBindings),
      openingPlan: plan,
      plan: {
        contractVersion: 1,
        id: `retry:${record.id}:${session.revision + 1}`,
        turn: record.turn,
        kind: 'opening',
        scenePolicy: clone(narrativeBrief.scenePolicy),
        narrativeBrief
      }
    };
  }

  function stageCommittedNarrativeRetryV2(session, retry, result, timestamp = new Date().toISOString()) {
    if (!sessionV2?.isSessionV2?.(session) || retry?.base?.revision !== session.revision || text(retry?.base?.updatedAt) !== text(session.updatedAt)) {
      throw new Error('The Session v2 state changed before Narrative Retry could commit.');
    }
    const index = list(session.narrative?.records).findIndex(record => record.id === retry.recordId);
    if (index < 0 || index !== list(session.narrative?.records).length - 1) throw new Error('Narrative Retry may replace only the latest committed record.');
    const lint = narrativeDraftContract.lintNarrativeDraft(result?.draft, retry.plan.narrativeBrief);
    if (lint.errors.length) throw Object.assign(new Error(lint.errors[0]), { validation: lint.errors });
    const actorIdsByRef = new Map(list(retry.actorBindings).map(binding => [text(binding.ref), text(binding.actorInstanceId)]));
    const boundDraft = bindActorRefs(lint.draft, { actorIdsByRef, blockedRefs: new Set(), authorityBlockedCodes: [] });
    const candidate = clone(session);
    const source = candidate.narrative.records[index];
    const renderedText = renderBoundDraft(boundDraft, candidate);
    candidate.revision = session.revision + 1;
    candidate.updatedAt = text(timestamp, new Date().toISOString());
    const retryGeneration = generationDiagnostics({
      ...result,
      validationWarnings: [...list(result?.validationWarnings), ...lint.warnings],
      authorityBlockedCodes: [...list(result?.authorityBlockedCodes), ...lint.authorityBlockedCodes]
    });
    const priorRetry = source.narrativeRetry && typeof source.narrativeRetry === 'object' ? source.narrativeRetry : {};
    const blocks = historyRuntime.historyBlocks(list(boundDraft.blocks), retry.plan.narrativeBrief, actorIdsByRef);
    candidate.narrative.records[index] = {
      ...source,
      stateRevision: candidate.revision,
      text: renderedText,
      blocks,
      ...(retry.plan.narrativeBrief.writerScene ? recordSpeakerLinks(
        list(source.relatedRefs).filter(ref => !list(source.speechOnlyRefs).includes(ref)), blocks, retry.plan.narrativeBrief) : {}),
      generationDiagnostics: retryGeneration,
      narrativeRetry: {
        contractVersion: 1,
        ...((priorRetry.originalGeneration || source.generationDiagnostics) ? { originalGeneration: clone(priorRetry.originalGeneration || source.generationDiagnostics) } : {}),
        generations: [...list(priorRetry.generations), {
          retriedAt: candidate.updatedAt,
          ...(retryGeneration ? { generationDiagnostics: clone(retryGeneration) } : {})
        }].slice(-12),
        retriedAt: candidate.updatedAt
      }
    };
    candidate.narrative.records[index] = sessionV2.stampNarrativeRecord(candidate.narrative.records[index],
      retry.plan.narrativeBrief.languageContext.outputLanguage, retry.plan.narrativeBrief.languageContext.subtitleLanguage || '', true);
    const replacement = candidate.narrative.records[index];
    if (Object.hasOwn(replacement, 'primaryText')) replacement.primaryText = renderedText;
    historyRuntime.attachMemoryNote(replacement, boundDraft.memoryNote);
    candidate.transactions.lastTransactionId = retry.id;
    candidate.transactions.auditRecords = [...list(candidate.transactions.auditRecords), {
      transactionId: retry.id, baseRevision: session.revision, nextRevision: candidate.revision,
      timestamp: candidate.updatedAt, opIds: [], ops: [], kind: 'narrative-retry'
    }].slice(-MAX_AUDIT_RECORDS);
    const validation = sessionV2.validateSessionV2(candidate);
    if (!validation.ok) throw Object.assign(new Error(validation.errors?.[0]?.message || 'Narrative Retry produced an invalid Session v2 candidate.'), { validation });
    return { transactionId: retry.id, base: retry.base, plan: retry.plan, draft: boundDraft, renderedText, appliedOps: [], nextSession: candidate };
  }

  function preflightTurnV2(session, staged) {
    if (!sessionV2?.isSessionV2?.(session) || !staged?.nextSession || !staged.base) throw new Error('A validated Session v2 staged turn is required.');
    if (session.revision !== staged.base.revision || text(session.updatedAt) !== text(staged.base.updatedAt)) throw new Error('The Session v2 state changed while this turn was being generated.');
    return true;
  }

  function preflightTurn(session, staged) {
    assertSession(session);
    if (!staged?.nextSession || !staged.base) throw new Error('A validated staged turn is required.');
    if (revisionOf(session) !== staged.base.revision
      || Math.max(0, Number(session.turn) || 0) !== staged.base.turn
      || text(session.updatedAt) !== staged.base.updatedAt) {
      throw new Error('The session changed while this turn was being generated.');
    }
    return true;
  }

  function applyTurn(session, staged) {
    assertSession(session);
    if (!staged?.nextSession || !staged.base) throw new Error('A validated staged turn is required.');
    const replacement = clone(staged.nextSession);
    Object.keys(session).forEach(key => { delete session[key]; });
    Object.assign(session, replacement);
    return session;
  }

  function commitTurn(session, staged) {
    preflightTurn(session, staged);
    return applyTurn(session, staged);
  }

  return Object.freeze({
    CONTRACT_VERSION,
    applyTurn,
    adaptStoryStartForPlayerV2,
    beginTurn,
    beginTurnV2,
    beginDmTurnV2,
    recentNpcConflictOpportunityV2,
    buildWorldAgencyPlanningRequestV2,
    buildActionAdjudicationRequestV2,
    buildCommittedNarrativeRetryV2,
    committedNarrativeRetryEligibilityV2,
    classifyTurnActionV2,
    commitTurn,
    preflightTurn,
    preflightTurnV2,
    extractSpeechHint: ruleResolver?.extractSpeechHint,
    compileStoryStartV2: storyStartCompiler?.compileStoryStart,
    compileStoryStartIRV2: storyStartCompiler?.compileStoryStartIR,
    buildNarrativeContextV2: contextBuilder?.buildNarrativeContext,
    resolveEffectiveAiTask,
    parseTurnIntentV2: ruleResolver?.parseTurnIntent,
    resolveTurnV2: ruleResolver?.resolveTurn,
    resolveOpeningPlanV2,
    prepareTurnV2Staging,
    applyWorldAgencyPlanV2,
    stageCommittedNarrativeRetryV2,
    stageTurn,
    stageTurnV2,
    validateMajorEvent
  });
});
