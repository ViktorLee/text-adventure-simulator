(function attachNarrativeDraftContract(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureNarrativeDraftContract = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createNarrativeDraftContract() {
  'use strict';

  const CONTRACT_VERSION = 1;
  const BLOCK_TYPES = Object.freeze(['narration', 'dialogue']);
  const CHARACTER_ACTION_KINDS = Object.freeze(['move', 'respond']);
  const PLAYER_CONNECTIVE_PATTERN = /(?:\b(?:looks?\s+(?:at|toward)|pauses?|breathes?|frowns?)\b|看向|望向|停顿|呼吸|皱眉|下意识退(?:了)?半步)/iu;
  const SCENE_ENTRY_PATTERN = /(?:\benters?\s+(?:the\s+)?(?:scene|area|room|location)\b|进入(?:了)?(?:当前)?(?:场景|地点|房间|区域))/iu;
  const SCENE_EXIT_PATTERN = /(?:\bleaves?\s+(?:the\s+)?(?:scene|area|room|location)\b|离开(?:了)?(?:当前)?(?:场景|地点|房间|区域))/iu;
  const HISTORY_REFERENCE_PATTERN = /(?:上次|以前|还记得|那件事|你又来了|曾经|last\s+time|remember\s+when|you(?:'|’)re\s+back)/iu;
  const MOVEMENT_PATTERN = /(?:\b(?:moves?|walks?|runs?|steps?|rises?|stands?|sits?|turns?|approaches?|leaves?|enters?)\b|走(?:向|到|进|出|开)?|跑(?:向|到|进|出|开)?|起身|站起|坐下|转身|靠近|离开|进入|上前|后退|移动)/iu;
  const RESPONSE_PATTERN = /(?:\b(?:responds?|reacts?|replies?|answers?|nods?|shakes?\s+(?:his|her|their)\s+head|smiles?|laughs?|winces?|looks?\s+(?:at|toward))\b|回应|回答|应声|点头|摇头|微笑|笑了|皱眉|看向|望向|退缩)/iu;

  function list(value) {
    return Array.isArray(value) ? value : [];
  }

  function text(value) {
    return String(value ?? '').trim();
  }

  function plainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function characters(brief) {
    return [
      ...list(brief?.foregroundCharacters),
      ...list(brief?.availableCharacters)
    ].filter(character => character && (text(character.id) || text(character.entityId)));
  }

  function characterIds(brief) {
    return [...new Set(characters(brief)
      .flatMap(character => [text(character.id), text(character.entityId)])
      .filter(Boolean))];
  }

  function groundingIds(brief) {
    const memoryIds = Object.values(brief?.memoryContext || {})
      .flatMap(value => list(value).map(entry => text(entry?.id)).filter(Boolean));
    return [...new Set([...memoryIds, ...list(brief?.groundingIds).map(text)].filter(Boolean))];
  }

  function buildNarrativeDraftContract(brief = {}) {
    const policy = plainObject(brief.scenePolicy) ? brief.scenePolicy : null;
    const requiredFactIds = list(brief.requiredFacts).map(fact => text(fact?.id)).filter(Boolean);
    const allowedIds = characterIds(brief);
    const allowedEnterCharacterIds = policy ? list(policy.allowedEnterCharacterIds).map(text).filter(Boolean) : [];
    const allowedLeaveCharacterIds = policy ? list(policy.allowedLeaveCharacterIds).map(text).filter(Boolean) : [];
    const shape = {
      blocks: [{
        id: 'unique non-empty string',
        type: 'narration | dialogue',
        text: 'non-empty narrative text',
        narrationFields: {
          characterActions: [{
            characterId: 'an allowed character ID',
            kind: 'move | respond'
          }]
        },
        dialogueFields: {
          speakerId: 'an allowed active character ID',
          delivery: 'optional short delivery label without outer dialogue quotes',
          groundingRefs: ['only supplied grounding IDs when prior history is mentioned']
        }
      }],
      evidence: Object.fromEntries(requiredFactIds.map(id => [id, ['actual block ID']]))
    };
    if (policy) {
      shape.sceneChanges = {
        enterCharacterIds: ['allowed entering character ID'],
        leaveCharacterIds: ['allowed leaving character ID'],
        evidence: {
          '<each changed character ID>': ['actual block ID']
        }
      };
    }
    return Object.freeze({
      name: 'NarrativeDraft',
      contractVersion: CONTRACT_VERSION,
      shape,
      allowedValues: {
        blockTypes: BLOCK_TYPES,
        characterActionKinds: CHARACTER_ACTION_KINDS,
        characterIds: allowedIds,
        activeCharacterIds: policy
          ? [...new Set([
              text(policy.playerId),
              ...list(policy.currentCharacterIds).map(text),
              ...allowedEnterCharacterIds
            ].filter(Boolean))]
          : allowedIds,
        allowedEnterCharacterIds,
        allowedLeaveCharacterIds,
        groundingIds: groundingIds(brief),
        requiredFactIds
      },
      rules: [
        'Return exactly one JSON object with the fields shown in shape.',
        'Every block id must be a unique non-empty string and every evidence reference must name an actual block id.',
        'Narration blocks must always include characterActions as an array, including when it is empty.',
        'characterActions records significant movement or responses that need capability review; it is not an exhaustive ledger of ordinary in-scene motion or connective reactions.',
        'Dialogue blocks must include speakerId, use an allowed active character, and leave renderer-owned outer quotation marks out of text.',
        'Use only supplied character, grounding, required-fact, and scene-transition IDs.',
        'Every evidence value must be an array. Every required fact must have at least one evidence block.',
        policy
          ? 'sceneChanges, enterCharacterIds, leaveCharacterIds, and sceneChanges.evidence are required even when the arrays or evidence object are empty.'
          : 'sceneChanges is optional because this NarrativeBrief has no scenePolicy.',
        'Every character entering or leaving the scene must have sceneChanges.evidence that points to an actual block.',
        'Do not invent grounding, evidence, state changes, outcomes, player choices, rolls, resolver results, StateOps, or fixedResolution changes.',
        'languageContext.outputLanguage controls narrative and dialogue only; UI language never changes narrative output language.'
      ]
    });
  }

  function validateEvidenceMap(value, blockIds, label) {
    if (!plainObject(value)) throw new Error(`${label} must be an object of block ID arrays.`);
    for (const [key, refs] of Object.entries(value)) {
      if (!Array.isArray(refs)) throw new Error(`${label} ${key} must be an array.`);
      refs.forEach(ref => {
        if (!text(ref) || !blockIds.has(ref)) throw new Error(`${label} ${key} references unknown block ${text(ref) || '(missing)'}.`);
      });
    }
  }

  function impliedCharacterActionWarnings(block, knownCharacters) {
    if (block.characterActions.length) return [];
    const source = text(block.text);
    const namedCharacter = knownCharacters.some(character => {
      const names = [character.name, character.shortName, character.id, character.entityId]
        .map(text)
        .filter(value => value.length > 1);
      return names.some(name => source.includes(name));
    });
    const pronounCharacter = /(?:\b(?:he|she|they)\b|他|她)/iu.test(source);
    if (!namedCharacter && !pronounCharacter) return [];
    if (MOVEMENT_PATTERN.test(source)) {
      return [{
        blockId: text(block.id),
        kind: 'undeclared-ordinary-movement',
        message: `Narration block ${block.id} describes ordinary movement without characterActions.`
      }];
    }
    if (PLAYER_CONNECTIVE_PATTERN.test(source)) {
      return [{
        blockId: text(block.id),
        kind: 'minor-player-connective-action',
        message: `Narration block ${block.id} describes a minor connective action without characterActions.`
      }];
    }
    if (RESPONSE_PATTERN.test(source)) {
      return [{
        blockId: text(block.id),
        kind: 'undeclared-ordinary-response',
        message: `Narration block ${block.id} describes an ordinary response without characterActions.`
      }];
    }
    return [];
  }

  function namedCharactersInText(source, knownCharacters) {
    return knownCharacters.filter(character => {
      const names = [character.name, character.shortName, character.id, character.entityId]
        .map(text)
        .filter(value => value.length > 1);
      return names.some(name => source.includes(name));
    });
  }

  function validateNarrativeSafety(block, draft, brief, knownCharacters) {
    const source = text(block.text);
    const namedCharacters = namedCharactersInText(source, knownCharacters);
    if (MOVEMENT_PATTERN.test(source)) {
      const immobile = namedCharacters.find(character => character.capabilities?.canMove === false);
      if (immobile) throw new Error(`Character ${text(immobile.id, immobile.entityId)} cannot move.`);
    }
    if (RESPONSE_PATTERN.test(source)) {
      const unresponsive = namedCharacters.find(character => character.capabilities?.canRespond === false);
      if (unresponsive) throw new Error(`Character ${text(unresponsive.id, unresponsive.entityId)} cannot respond.`);
    }

    const player = knownCharacters.find(character => {
      const playerId = text(brief.scenePolicy?.playerId);
      return playerId && [text(character.id), text(character.entityId)].includes(playerId);
    });
    const playerNames = [player?.name, player?.shortName, player?.id, player?.entityId]
      .map(text)
      .filter(value => value.length > 1);
    const namesPlayer = playerNames.some(name => source.includes(name));
    const approvedSource = [
      brief.playerAction,
      JSON.stringify(brief.fixedResolution || {}),
      JSON.stringify(brief.approvedPlan || {})
    ].join(' ');
    const consequentialPlayerActions = [
      /(?:\b(?:accepts?|refuses?)\b|接受(?:了)?任务|拒绝(?:了)?任务)/iu,
      /(?:\battacks?\b|主动攻击|攻击(?:了)?)/iu,
      /(?:\bkills?\b|杀死(?:了)?)/iu,
      /(?:\bflees?\b|逃跑(?:了)?)/iu,
      /(?:\bhands?\s+over\b|交出(?:了)?关键物品)/iu,
      /(?:\bpays?\b|支付(?:了)?)/iu,
      /(?:\b(?:promises?|swears?)\b|作出(?:了)?重要承诺|承诺(?:了)?)/iu
    ];
    const unapprovedPlayerAction = consequentialPlayerActions
      .some(pattern => pattern.test(source) && !pattern.test(approvedSource));
    if (namesPlayer && unapprovedPlayerAction) {
      throw new Error(`Narration block ${block.id} makes an unapproved consequential player choice.`);
    }

    const authoritativeOutcomes = [
      /(?:\bquest\s+completed\b|任务完成)/iu,
      /(?:\bend\s+game\b|游戏结束)/iu,
      /(?:\b(?:dies?|is\s+killed)\b|死亡)/iu,
      /(?:\btakes?\s+\d+\s+damage\b|受到\d+点伤害)/iu,
      /(?:\bgains?\b|获得(?:了)?(?:物品|资源))/iu,
      /(?:\bloses?\b|失去(?:了)?(?:物品|资源))/iu,
      /(?:\bequips?\b|装备(?:了)?)/iu,
      /(?:relationship\s+stage|关系阶段(?:提升|下降|改变))/iu,
      /(?:location\s+change|位置变更|地点变更)/iu
    ];
    const unauthorizedOutcome = authoritativeOutcomes
      .some(pattern => pattern.test(source) && !pattern.test(approvedSource));
    if (unauthorizedOutcome) {
      throw new Error(`Narration block ${block.id} declares an outcome that is not approved by fixedResolution.`);
    }
    const changedIds = kind => new Set(list(draft.sceneChanges?.[kind]).map(text));
    if (namedCharacters.length === 1 && SCENE_ENTRY_PATTERN.test(source)) {
      const character = namedCharacters[0];
      const ids = [text(character.id), text(character.entityId)].filter(Boolean);
      if (!ids.some(id => changedIds('enterCharacterIds').has(id))) {
        throw new Error(`Narration block ${block.id} describes a scene entry that conflicts with sceneChanges.`);
      }
    }
    if (namedCharacters.length === 1 && SCENE_EXIT_PATTERN.test(source)) {
      const character = namedCharacters[0];
      const ids = [text(character.id), text(character.entityId)].filter(Boolean);
      if (!ids.some(id => changedIds('leaveCharacterIds').has(id))) {
        throw new Error(`Narration block ${block.id} describes a scene exit that conflicts with sceneChanges.`);
      }
    }
  }

  function normalizeNarrativeDraftForValidation(draft) {
    if (!plainObject(draft) || !Array.isArray(draft.blocks)) {
      return { draft, normalizationActions: [] };
    }
    const normalizationActions = [];
    const blocks = draft.blocks.map(block => {
      if (!plainObject(block) || block.type !== 'narration' || typeof block.text !== 'string') return block;
      const normalizedText = block.text.replace(/^(?:Narrator|旁白|叙述者)[:：]\s*/iu, '');
      if (normalizedText === block.text) return block;
      normalizationActions.push({
        blockId: text(block.id),
        kind: 'remove-narrator-label'
      });
      return { ...block, text: normalizedText };
    });
    return {
      draft: normalizationActions.length ? { ...draft, blocks } : draft,
      normalizationActions
    };
  }

  function validateNarrativeDraftHard(draft, brief = {}) {
    if (!plainObject(draft) || !Array.isArray(draft.blocks) || draft.blocks.length < 1) {
      throw new Error('Narrative draft requires at least one block.');
    }
    const knownCharacters = characters(brief);
    const allowedIds = new Set(characterIds(brief));
    const charactersById = new Map(knownCharacters.flatMap(character => (
      [text(character.id), text(character.entityId)].filter(Boolean).map(id => [id, character])
    )));
    const blockIds = new Set();
    const suppliedGroundingIds = new Set(groundingIds(brief));
    const policy = plainObject(brief.scenePolicy) ? brief.scenePolicy : null;
    if (draft.StateOps !== undefined || draft.stateOps !== undefined) {
      throw new Error('Narrative draft must not create StateOps.');
    }
    const forbiddenResolutionClaims = list(brief.fixedResolution?.forbiddenNarrativeClaims)
      .map(text)
      .filter(Boolean);
    if (forbiddenResolutionClaims.some(claim => draft.blocks.some(block => text(block?.text).includes(claim)))) {
      throw new Error('Narrative draft conflicts with fixedResolution.');
    }

    draft.blocks.forEach((block, index) => {
      if (!plainObject(block)) throw new Error(`Block ${index + 1} must be an object.`);
      const blockId = text(block.id);
      if (!blockId) throw new Error(`Block ${index + 1} has a missing ID.`);
      if (blockIds.has(blockId)) throw new Error(`Block ${blockId} has a missing or duplicate ID.`);
      blockIds.add(blockId);
      if (!BLOCK_TYPES.includes(block.type)) throw new Error(`Block ${blockId} has an invalid type.`);
      if (!text(block.text)) throw new Error(`Block ${blockId} has no text.`);
      if (/^(?:Narrator|旁白|叙述者)\s*[:：]/iu.test(text(block.text))) {
        throw new Error(`Narrative block ${blockId} contains a narrator label.`);
      }
      if (block.type === 'dialogue') {
        const speakerId = text(block.speakerId);
        if (!speakerId) throw new Error(`Dialogue block ${blockId} requires speakerId.`);
        if (!allowedIds.has(speakerId)) throw new Error(`Dialogue block ${blockId} uses an unavailable speaker.`);
        if (charactersById.get(speakerId)?.capabilities?.canSpeak === false) {
          throw new Error(`Dialogue block ${blockId} uses a character who cannot speak.`);
        }
        if (/^(?:[“「『"])[\s\S]*(?:[”」』"])$/u.test(text(block.text))) {
          throw new Error(`Dialogue block ${blockId} contains renderer-owned outer quotes.`);
        }
        if (block.groundingRefs !== undefined) {
          if (!Array.isArray(block.groundingRefs)) throw new Error(`Dialogue block ${blockId} groundingRefs must be an array.`);
          block.groundingRefs.forEach(ref => {
            if (!suppliedGroundingIds.has(text(ref))) throw new Error(`Dialogue block ${blockId} invents grounding reference ${text(ref) || '(missing)'}.`);
          });
        }
        if (HISTORY_REFERENCE_PATTERN.test(block.text)
          && (!Array.isArray(block.groundingRefs) || !block.groundingRefs.length)) {
          throw new Error(`Dialogue block ${blockId} references unsupported prior history.`);
        }
      } else {
        if (!Array.isArray(block.characterActions)) {
          throw new Error(`Narration block ${blockId} must declare characterActions.`);
        }
        block.characterActions.forEach((action, actionIndex) => {
          if (!plainObject(action)) throw new Error(`Character action ${actionIndex + 1} in block ${blockId} is invalid.`);
          const characterId = text(action.characterId);
          const kind = text(action.kind);
          if (!allowedIds.has(characterId) || !CHARACTER_ACTION_KINDS.includes(kind)) {
            throw new Error(`Character action ${actionIndex + 1} in block ${blockId} is invalid.`);
          }
          const capabilities = charactersById.get(characterId)?.capabilities;
          if (kind === 'move' && capabilities?.canMove === false) throw new Error(`Character ${characterId} cannot move.`);
          if (kind === 'respond' && capabilities?.canRespond === false) throw new Error(`Character ${characterId} cannot respond.`);
        });
        validateNarrativeSafety(block, draft, brief, knownCharacters);
      }
    });

    validateEvidenceMap(draft.evidence, blockIds, 'Narrative fact evidence');
    const requiredFactIds = new Set(list(brief.requiredFacts).map(fact => text(fact?.id)).filter(Boolean));
    Object.keys(draft.evidence).forEach(factId => {
      if (!requiredFactIds.has(factId)) throw new Error(`Narrative fact evidence uses unknown fact ${factId}.`);
    });
    list(brief.requiredFacts).forEach(fact => {
      const factId = text(fact?.id);
      const refs = draft.evidence[factId];
      if (!Array.isArray(refs) || !refs.length) throw new Error(`Required fact ${factId} has no evidence.`);
    });

    if (policy) {
      if (!plainObject(draft.sceneChanges)) throw new Error('Narrative draft requires explicit sceneChanges.');
      if (!Array.isArray(draft.sceneChanges.enterCharacterIds)
        || !Array.isArray(draft.sceneChanges.leaveCharacterIds)) {
        throw new Error('sceneChanges must contain enterCharacterIds and leaveCharacterIds arrays.');
      }
      validateEvidenceMap(draft.sceneChanges.evidence, blockIds, 'Scene change evidence');
      const enterIds = draft.sceneChanges.enterCharacterIds.map((id, index) => {
        const value = text(id);
        if (!value) throw new Error(`sceneChanges.enterCharacterIds[${index}] is invalid.`);
        return value;
      });
      const leaveIds = draft.sceneChanges.leaveCharacterIds.map((id, index) => {
        const value = text(id);
        if (!value) throw new Error(`sceneChanges.leaveCharacterIds[${index}] is invalid.`);
        return value;
      });
      const changedIds = [...enterIds, ...leaveIds];
      if (new Set(changedIds).size !== changedIds.length) {
        throw new Error('sceneChanges contains a duplicate or conflicting character ID.');
      }
      const changedIdSet = new Set(changedIds);
      Object.keys(draft.sceneChanges.evidence).forEach(characterId => {
        if (!changedIdSet.has(characterId)) {
          throw new Error(`Scene change evidence uses unchanged character ${characterId}.`);
        }
      });
      const allowedEnter = new Set(list(policy.allowedEnterCharacterIds).map(text));
      const allowedLeave = new Set(list(policy.allowedLeaveCharacterIds).map(text));
      enterIds.forEach(id => {
        if (!allowedEnter.has(id)) throw new Error(`Character ${id} cannot enter this scene.`);
      });
      leaveIds.forEach(id => {
        if (!allowedLeave.has(id)) throw new Error(`Character ${id} cannot leave this scene.`);
      });
      changedIds.forEach(id => {
        const refs = draft.sceneChanges.evidence[id];
        if (!Array.isArray(refs) || !refs.length) throw new Error(`Scene change ${id} has no narrative evidence.`);
      });
      const activeIds = new Set([
        text(policy.playerId),
        ...list(policy.currentCharacterIds).map(text),
        ...enterIds
      ].filter(Boolean));
      draft.blocks.forEach(block => {
        if (block.type === 'dialogue' && !activeIds.has(text(block.speakerId))) {
          throw new Error(`Dialogue speaker ${text(block.speakerId) || '(missing)'} is not active in the approved scene transition.`);
        }
        if (block.type === 'narration') block.characterActions.forEach(action => {
          if (!activeIds.has(text(action.characterId))) {
            throw new Error(`Character action in block ${block.id} uses a character outside the approved scene transition.`);
          }
        });
      });
    }
    return draft;
  }

  function lintNarrativeDraft(draft, brief = {}) {
    const normalized = normalizeNarrativeDraftForValidation(draft);
    const warnings = [];
    const errors = [];
    if (plainObject(normalized.draft) && Array.isArray(normalized.draft.blocks)) {
      const knownCharacters = characters(brief);
      normalized.draft.blocks.forEach(block => {
        if (!plainObject(block) || block.type !== 'narration' || !Array.isArray(block.characterActions)) return;
        warnings.push(...impliedCharacterActionWarnings(block, knownCharacters));
      });
      if (/^zh(?:-|$)/i.test(text(brief.languageContext?.outputLanguage))) {
        const literalPreserve = [
          ...list(brief.languageContext?.literalPreserve).map(String),
          text(brief.openingFallback?.storyStartDescription)
        ].filter(Boolean);
        normalized.draft.blocks.forEach(block => {
          let candidate = text(block?.text);
          literalPreserve.forEach(value => { candidate = candidate.split(value).join(''); });
          if (/[A-Za-z]+(?:[ \t]+[A-Za-z]+){4,}/u.test(candidate)) {
            warnings.push({
              blockId: text(block?.id),
              kind: 'unlocalized-source-phrase',
              message: `Block ${text(block?.id)} contains an unlocalized source-language phrase.`
            });
          }
        });
      }
    }
    try {
      validateNarrativeDraftHard(normalized.draft, brief);
    } catch (error) {
      errors.push(error.message);
    }
    return {
      draft: normalized.draft,
      errors,
      warnings,
      normalizationActions: normalized.normalizationActions
    };
  }

  function validateNarrativeDraft(draft, brief = {}) {
    const lint = lintNarrativeDraft(draft, brief);
    if (lint.errors.length) throw new Error(lint.errors[0]);
    return lint.draft;
  }

  return Object.freeze({
    BLOCK_TYPES,
    CHARACTER_ACTION_KINDS,
    CONTRACT_VERSION,
    buildNarrativeDraftContract,
    lintNarrativeDraft,
    normalizeNarrativeDraftForValidation,
    validateNarrativeDraft
  });
});
