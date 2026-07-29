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
  const SUCCESS_CLAIM_PATTERN = /(?:\b(?:succeeds?|successfully|manages?\s+to|accomplishes?)\b|成功(?:地|了)?|顺利(?:地|完成|做到)?)/iu;
  const EQUIPPED_ITEM_PATTERN = /(?:\b(?:equipped|wearing|wears|wielding|wields|holding|holds)\b|装备(?:着|了)?|穿戴(?:着|了)?|穿着|手持|握着)/iu;
  const OPENING_PLAYER_DIALOGUE_UNANSWERED = 'opening-player-dialogue-unanswered';
  const OPENING_PLAYER_DIALOGUE_DECISIVE = 'opening-player-dialogue-decisive';
  const DECISIVE_PLAYER_DIALOGUE_RULES = Object.freeze([
    {
      player: /(?:\bI\s+(?:accept|refuse)\s+(?:the\s+)?(?:quest|mission|offer)\b|(?:^|[。！!]\s*)我?(?:接受|拒绝)(?:任务|委托|提议))/iu,
      authority: /(?:\b(?:accept|refuse)(?:s|d|ed|ing)?\b|接受|拒绝)/iu
    },
    {
      player: /(?:\bI\s+(?:attack|strike|kill|murder)\b|(?:^|[。！!]\s*)我?(?:攻击|杀死|杀掉|干掉))/iu,
      authority: /(?:\b(?:attack|strike|kill|murder)(?:s|d|ed|ing)?\b|攻击|杀死|杀掉|干掉)/iu
    },
    {
      player: /(?:\bI\s+(?:flee|run\s+away|escape)\b|(?:^|[。！!]\s*)我?(?:逃跑|逃走|逃离))/iu,
      authority: /(?:\b(?:flee|escape|run\s+away)(?:s|d|ed|ing)?\b|逃跑|逃走|逃离)/iu
    },
    {
      player: /(?:\bI\s+(?:hand\s+over|deliver|give\s+you)\b|(?:^|[。！!]\s*)我?(?:交出|交付|递出)(?:关键)?(?:物品|信物|证据|钥匙))/iu,
      authority: /(?:\b(?:hand\s+over|deliver|give)(?:s|d|ed|ing)?\b|交出|交付|递出)/iu
    },
    {
      player: /(?:\bI\s+(?:pay|spend)\b|(?:^|[。！!]\s*)我?(?:支付|付出|付给)(?:资源|金币|钱|代价))/iu,
      authority: /(?:\b(?:pay|spend)(?:s|d|ed|ing)?\b|支付|付出|付给)/iu
    },
    {
      player: /(?:\bI\s+(?:reveal|tell\s+you)\b[^.!?。！？]{0,48}\b(?:secret|truth)\b|(?:^|[。！!]\s*)我?(?:泄露|透露|说出)[^。！？!?]{0,32}(?:秘密|真相))/iu,
      authority: /(?:\b(?:reveal|tell)(?:s|d|ed|ing)?\b|泄露|透露|说出)/iu
    },
    {
      player: /(?:\bI\s+(?:promise|swear|vow)\b|(?:^|[。！!]\s*)我?(?:承诺|发誓|保证))/iu,
      authority: /(?:\b(?:promise|swear|vow)(?:s|d|ed|ing)?\b|承诺|发誓|保证)/iu
    }
  ]);
  const ACTIONABLE_PRESSURE_PATTERNS = Object.freeze([
    /\b(?:the\s+)?(?:door|gate|exit|path|road|way)\s+(?:slams?\s+shut|locks?|is\s+(?:blocked|sealed))\b/iu,
    /\b(?:a\s+|the\s+)?(?:guard|stranger|attacker|creature|figure)\b[^.!?]{0,64}\b(?:draws?|raises?|aims?|blocks?|charges?|lunges?|closes?\s+in)\b/iu,
    /(?:守卫|陌生人|袭击者|对方|人影)[^。！？!?]{0,32}(?:拔出|举起|瞄准|逼近|冲向|扑向|堵住|拦住)/u,
    /(?:出口|去路|道路|门口|大门)[^。！？!?]{0,20}(?:堵住|封死|封锁|锁住|截断)/u,
    /(?:警报|警铃)[^。！？!?]{0,12}(?:响起|骤响|大作)/u
  ]);

  function list(value) {
    return Array.isArray(value) ? value : [];
  }

  function text(value) {
    return String(value ?? '').trim();
  }

  function plainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function codedValidationError(code, message) {
    return Object.assign(new Error(message), { code });
  }

  function openingBrief(brief) {
    return text(brief?.scene?.mode).toLowerCase() === 'opening'
      || text(brief?.approvedPlan?.kind).toLowerCase() === 'opening';
  }

  function trustedPlayerAuthority(brief) {
    return [
      text(brief?.playerAction),
      JSON.stringify(brief?.fixedResolution || {}),
      JSON.stringify(brief?.approvedPlan?.intent || {})
    ].join(' ');
  }

  function validateOpeningPlayerAgency(draft, brief) {
    if (!openingBrief(brief)) return;
    const playerId = text(brief?.scenePolicy?.playerId);
    if (!playerId) return;
    const blocks = list(draft?.blocks);
    const playerDialogueIndexes = blocks
      .map((block, index) => block?.type === 'dialogue' && text(block?.speakerId) === playerId ? index : -1)
      .filter(index => index >= 0);
    if (!playerDialogueIndexes.length) return;

    const playerDialogue = playerDialogueIndexes.map(index => text(blocks[index]?.text)).join(' ');
    const authority = trustedPlayerAuthority(brief);
    const unauthorizedDecision = DECISIVE_PLAYER_DIALOGUE_RULES.some(rule => (
      rule.player.test(playerDialogue) && !rule.authority.test(authority)
    ));
    if (unauthorizedDecision) {
      throw codedValidationError(
        OPENING_PLAYER_DIALOGUE_DECISIVE,
        'Turn 0 player dialogue makes a decisive choice that is not authorized by trusted input.'
      );
    }

    const lastPlayerDialogueIndex = playerDialogueIndexes.at(-1);
    const followUp = blocks.slice(lastPlayerDialogueIndex + 1);
    const answered = followUp.some(block => (
      (block?.type === 'dialogue' && text(block?.speakerId) && text(block.speakerId) !== playerId)
      || (block?.type === 'narration' && list(block?.characterActions).some(action => (
        text(action?.kind) === 'respond'
        && text(action?.characterId)
        && text(action.characterId) !== playerId
      )))
      || (block?.type === 'narration' && ACTIONABLE_PRESSURE_PATTERNS.some(pattern => pattern.test(text(block?.text))))
    ));
    if (!answered) {
      throw codedValidationError(
        OPENING_PLAYER_DIALOGUE_UNANSWERED,
        lastPlayerDialogueIndex === blocks.length - 1
          ? 'Turn 0 player dialogue must be followed by an external response or actionable pressure.'
          : 'Turn 0 player dialogue requires an external response or actionable pressure.'
      );
    }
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

  function narrativeLiterals(brief) {
    return [...new Set([
      ...list(brief?.languageContext?.literalPreserve).map(text),
      ...characters(brief).flatMap(character => [text(character.name), text(character.shortName)]),
      ...list(brief?.itemAuthority?.inventory).map(item => text(item?.name)),
      ...list(brief?.openingFallback?.characterNames).map(text),
      text(brief?.openingFallback?.location)
    ].filter(Boolean))];
  }

  function languageCheckedText(value, brief) {
    let source = text(value);
    narrativeLiterals(brief).forEach(literal => { source = source.split(literal).join(''); });
    return source;
  }

  function validateNarrativeLanguage(block, brief) {
    const outputLanguage = text(brief?.languageContext?.outputLanguage).toLowerCase();
    if (!outputLanguage) return;
    const source = languageCheckedText(block.text, brief);
    const latinCount = (source.match(/[A-Za-z]/g) || []).length;
    const cjkCount = (source.match(/[\u3400-\u9fff]/g) || []).length;
    if (outputLanguage.startsWith('zh') && latinCount >= 80 && latinCount > cjkCount * 2) {
      throw new Error(`Block ${text(block.id)} conflicts with persisted narrative language ${outputLanguage}.`);
    }
    if (outputLanguage.startsWith('en') && cjkCount >= 24) {
      throw new Error(`Block ${text(block.id)} conflicts with persisted narrative language ${outputLanguage}.`);
    }
    if (outputLanguage.startsWith('en') && /(?:说[：:]?|说道|说着)/u.test(source)) {
      throw new Error(`Block ${text(block.id)} contains a Chinese dialogue template in English narrative output.`);
    }
  }

  function validateEquipmentNarration(block, brief) {
    const source = text(block.text);
    if (!EQUIPPED_ITEM_PATTERN.test(source)) return;
    const inventory = list(brief?.itemAuthority?.inventory);
    const equippedIds = new Set(list(brief?.itemAuthority?.equipment).map(item => text(item?.stackId)).filter(Boolean));
    const inventoryOnly = inventory.find(item => {
      const name = text(item?.name);
      return name && source.includes(name) && !equippedIds.has(text(item?.stackId));
    });
    if (inventoryOnly) {
      throw new Error(`Narrative block ${text(block.id)} describes inventory-only item ${text(inventoryOnly.name)} as equipped.`);
    }
  }

  function softTextWarnings(draft, brief) {
    if (!plainObject(draft) || !Array.isArray(draft.blocks)) return [];
    const warnings = [];
    const policy = plainObject(brief?.softValidation) ? brief.softValidation : {};
    const paragraphCount = draft.blocks.reduce((count, block) => (
      count + text(block?.text).split(/\n\s*\n/u).filter(Boolean).length
    ), 0);
    const minimum = Number(policy.minParagraphs);
    const maximum = Number(policy.maxParagraphs);
    if ((Number.isFinite(minimum) && paragraphCount < minimum)
      || (Number.isFinite(maximum) && paragraphCount > maximum)) {
      warnings.push({
        kind: 'paragraph-count-deviation',
        message: `Narrative draft contains ${paragraphCount} paragraphs outside the preferred range.`
      });
    }
    draft.blocks.forEach(block => {
      const source = text(block?.text);
      const blockId = text(block?.id);
      if (/^(?:Narrator|旁白|叙述者)\s*[:：]/iu.test(source)) {
        warnings.push({ blockId, kind: 'narrator-label', message: `Block ${blockId} contains a nonstandard narrator label.` });
      }
      if (/[^\S\r\n]{2,}/u.test(String(block?.text || ''))) {
        warnings.push({ blockId, kind: 'spacing', message: `Block ${blockId} contains recoverable spacing variation.` });
      }
      if (block?.type === 'dialogue' && /^(?:[“「『"])[\s\S]*(?:[”」』"])$/u.test(source)) {
        warnings.push({ blockId, kind: 'dialogue-outer-quotes', message: `Block ${blockId} includes renderer-owned dialogue quotes.` });
      }
      if (block?.type === 'dialogue' && block.delivery !== undefined
        && (typeof block.delivery !== 'string' || text(block.delivery).length > 48)) {
        warnings.push({ blockId, kind: 'nonstandard-delivery', message: `Block ${blockId} contains a nonstandard delivery label.` });
      }
      if (policy.perspective === 'second-person' && /(?:\b(?:I|we|my|our)\b|我(?:们)?)/iu.test(source)) {
        warnings.push({ blockId, kind: 'perspective-deviation', message: `Block ${blockId} lightly deviates from second-person perspective.` });
      }
      if (policy.tense === 'present' && /\b(?:was|were|had|walked|looked|said)\b/iu.test(source)) {
        warnings.push({ blockId, kind: 'tense-deviation', message: `Block ${blockId} lightly deviates from present tense.` });
      }
    });
    return warnings;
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
        'Opening player dialogue must remain non-decisive unless trusted input authorizes it, and the last player dialogue must be followed by an external response or concrete actionable pressure.',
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
    return { draft, normalizationActions: [] };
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
    const fixedOutcome = text(brief.fixedResolution?.semantics?.outcome);
    if (['failure', 'critical-failure', 'diegetic-blocked'].includes(fixedOutcome)
      && draft.blocks.some(block => SUCCESS_CLAIM_PATTERN.test(text(block?.text)))) {
      throw new Error(`Narrative draft contradicts fixedResolution outcome ${fixedOutcome}.`);
    }

    draft.blocks.forEach((block, index) => {
      if (!plainObject(block)) throw new Error(`Block ${index + 1} must be an object.`);
      const blockId = text(block.id);
      if (!blockId) throw new Error(`Block ${index + 1} has a missing ID.`);
      if (blockIds.has(blockId)) throw new Error(`Block ${blockId} has a missing or duplicate ID.`);
      blockIds.add(blockId);
      if (!BLOCK_TYPES.includes(block.type)) throw new Error(`Block ${blockId} has an invalid type.`);
      if (!text(block.text)) throw new Error(`Block ${blockId} has no text.`);
      validateNarrativeLanguage(block, brief);
      validateEquipmentNarration(block, brief);
      if (block.type === 'dialogue') {
        const speakerId = text(block.speakerId);
        if (!speakerId) throw new Error(`Dialogue block ${blockId} requires speakerId.`);
        if (!allowedIds.has(speakerId)) throw new Error(`Dialogue block ${blockId} uses an unavailable speaker.`);
        if (charactersById.get(speakerId)?.capabilities?.canSpeak === false) {
          throw new Error(`Dialogue block ${blockId} uses a character who cannot speak.`);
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

    validateOpeningPlayerAgency(draft, brief);
    validateEvidenceMap(draft.evidence, blockIds, 'Narrative fact evidence');
    const requiredFactIds = new Set(list(brief.requiredFacts).map(fact => text(fact?.id)).filter(Boolean));
    Object.keys(draft.evidence).forEach(factId => {
      if (!requiredFactIds.has(factId)) throw new Error(`Narrative fact evidence uses unknown fact ${factId}.`);
    });
    list(brief.requiredFacts).forEach(fact => {
      const factId = text(fact?.id);
      const refs = draft.evidence[factId];
      if (!Array.isArray(refs) || !refs.length) throw new Error(`Required fact ${factId} has no evidence.`);
      const actorInstanceId = text(fact?.actorInstanceId);
      if (actorInstanceId) {
        const character = charactersById.get(actorInstanceId);
        const actorName = text(character?.name);
        const actorAppears = draft.blocks.some(block => refs.includes(text(block?.id)) && (
          (block.type === 'dialogue' && text(block.speakerId) === actorInstanceId)
          || (block.type === 'narration' && (
            list(block.characterActions).some(action => text(action?.characterId) === actorInstanceId)
            || (actorName && text(block.text).normalize('NFKC').toLocaleLowerCase('und').includes(actorName.normalize('NFKC').toLocaleLowerCase('und')))
          ))
        ));
        if (!actorAppears) throw new Error(`Required actor ${actorInstanceId} has no explicit narrative evidence.`);
      }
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
    const errorCodes = [];
    if (plainObject(normalized.draft) && Array.isArray(normalized.draft.blocks)) {
      warnings.push(...softTextWarnings(normalized.draft, brief));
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
      errorCodes.push(text(error?.code) || null);
    }
    return {
      draft: normalized.draft,
      errors,
      errorCodes,
      warnings,
      normalizationActions: normalized.normalizationActions
    };
  }

  function validateNarrativeDraft(draft, brief = {}) {
    const lint = lintNarrativeDraft(draft, brief);
    if (lint.errors.length) {
      throw Object.assign(new Error(lint.errors[0]), {
        ...(lint.errorCodes[0] ? { code: lint.errorCodes[0] } : {})
      });
    }
    return lint.draft;
  }

  return Object.freeze({
    BLOCK_TYPES,
    CHARACTER_ACTION_KINDS,
    CONTRACT_VERSION,
    OPENING_PLAYER_DIALOGUE_DECISIVE,
    OPENING_PLAYER_DIALOGUE_UNANSWERED,
    buildNarrativeDraftContract,
    lintNarrativeDraft,
    normalizeNarrativeDraftForValidation,
    validateNarrativeDraft
  });
});
