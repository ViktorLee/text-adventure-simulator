(function attachNarrativeDraftContract(root, factory) {
  const openingQualityPolicy = typeof module === 'object' && module.exports
    ? require('./opening-quality-policy.js')
    : root?.TextAdventureOpeningQualityPolicy;
  const runtime = factory(openingQualityPolicy);
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureNarrativeDraftContract = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createNarrativeDraftContract(openingQualityPolicy) {
  'use strict';

  const CONTRACT_VERSION = 1;
  const PLAYER_AGENCY_CLASSES = Object.freeze(['accept', 'refuse', 'attack', 'kill', 'flee', 'deliver', 'pay', 'promise']);

  function normalizeAgencyClasses(value) {
    if (!Array.isArray(value) || value.length > 8 || Array.from(value).some(entry => !PLAYER_AGENCY_CLASSES.includes(entry))) return null;
    return PLAYER_AGENCY_CLASSES.filter(entry => value.includes(entry));
  }

  function validatedPlayerAgencyAuthority(brief) {
    const authority = brief?.playerAgencyAuthority;
    const playerRef = text(brief?.scenePolicy?.playerId);
    if (!plainObject(authority) || authority.contractVersion !== 1 || !Array.isArray(authority.attempts) || !playerRef) return null;
    const seen = new Set();
    for (const attempt of authority.attempts) {
      if (!plainObject(attempt) || typeof attempt.attemptId !== 'string' || !attempt.attemptId.trim()
        || seen.has(attempt.attemptId) || attempt.actorRef !== playerRef || !normalizeAgencyClasses(attempt.classes)) return null;
      seen.add(attempt.attemptId);
    }
    return authority;
  }
  const BLOCK_TYPES = Object.freeze(['narration', 'dialogue']);
  const ACTOR_PROPOSAL_FIELDS = Object.freeze([
    'ref', 'name', 'role', 'summary', 'currentDesire', 'speechGuidance', 'participantKind', 'sceneParticipant'
  ]);
  const HISTORY_REFERENCE_PATTERN = /(?:上次|以前|还记得|那件事|你又来了|曾经|last\s+time|remember\s+when|you(?:'|’)re\s+back)/iu;
  const SUCCESS_CLAIM_PATTERN = /(?:\b(?:succeeds?|successfully|manages?\s+to|accomplishes?)\b|成功(?:地|了)?|顺利(?:地|完成|做到)?)/iu;
  const CONFIRMED_HIT_PATTERN = /(?:\b(?:hits?|lands?\s+(?:the\s+)?(?:hit|blow|strike)|connects?\s+with|strikes?\s+(?:home|true))\b|命中|击中|打中|攻击(?:落在|奏效))/iu;
  const BODY_LOSS_CLAIM_PATTERN = /(?:(?<!\bto\s)\b(?:dismember(?:s|ed|ing)?|behead(?:s|ed|ing)?)\b|(?<!\bto\s)\bsever(?:s|ed|ing)?\s+(?:(?:his|her|their|the|an?|its)\s+)?(?:piece|flesh|member|penis|limb|organ|arm|hand|leg|finger|head)\b|\b(?:penis|limb|organ|arm|hand|leg|finger|head)\s+(?:(?:is|was|lies?)\s+)?severed\b|斩断|断肢|斩首)/iu;
  const INJURY_CLAIM_PATTERN = /(?:\bblood(?:\s+is)?\s+(?:spill(?:s|ed|ing)?|pool(?:s|ed|ing)?|flow(?:s|ed|ing)?|pour(?:s|ed|ing)?|gush(?:es|ed|ing)?)\b|\bbloodied\b|\b(?:wound|cut|gash)\s+(?:opens?|gapes?)\b|\b(?:suffers?|sustains?)\s+(?:an?\s+)?(?:wound|injury)\b|\b(?:shock|pain)\s+of\s+the\s+cut\b|(?:鲜血|血液)(?:流淌|涌出|喷出|汇聚)|伤口(?:裂开|流血))/iu;
  const DAMAGE_CLAIM_PATTERN = /(?:\b(?:(?:takes?|suffers?)\s+\d+\s+(?:points?\s+of\s+)?damage|(?:health|hp)\s+(?:drops?|decreases?)|(?<!\bto\s)(?:severs?|dismembers?|beheads?))\b|受到\d+点伤害|(?:生命|HP)(?:下降|减少)|斩断|断肢|斩首)/iu;
  const DEATH_CLAIM_PATTERN = /(?:\b(?:dies?|dead|killed|slain|beheaded|decapitated)\b|死亡|死去|死了|杀死|毙命|身亡|斩首|头颅落地)/iu;
  const RESOURCE_CHANGE_PATTERN = /(?:\b(?:(?:gains?|loses?|spends?|restores?|recovers?)\s+(?:health|hp|mana|stamina|focus|resources?)|(?:health|hp|mana|stamina|focus|resources?)\s+(?:increases?|decreases?|changes?))\b|(?:生命|体力|法力|专注|资源)(?:增加|减少|变化|恢复|消耗))/iu;
  const STATUS_CHANGE_PATTERN = /(?:\b(?:becomes?|is|was)\s+(?:poisoned|stunned|bleeding|unconscious|paralyzed)|\b(?:continues?|keeps?|remains?)\s+(?:to\s+bleed|bleeding)\b|\b(?:persistent|continuous|ongoing)\s+bleeding\b|\b(?:gains?|loses?|removes?)\s+(?:a\s+)?status\b|(?:中毒|眩晕|昏迷|麻痹|流血)(?:状态)?|状态(?:增加|移除|改变))/iu;
  const INVENTORY_CHANGE_PATTERN = /(?:\b(?:obtains?|acquires?|receives?|takes?|drops?|gives?|loses?|consumes?)\s+(?:the\s+|an?\s+)?(?:item|weapon|potion|key|inventory)\b|(?:获得|取得|拿到|丢下|交出|失去|消耗)(?:了)?(?:物品|武器|药剂|钥匙)|物品栏(?:增加|减少|变化))/iu;
  const EQUIPMENT_CHANGE_PATTERN = /(?:\b(?:equips?|unequips?|wears?|removes?|wields?|readies?)\s+(?:the\s+|an?\s+)?(?:item|weapon|armor|helmet|shield|dagger|sword|equipment)\b|装备(?:了|着)?|卸下(?:了)?|穿戴(?:了|着)?|取下(?:了)?装备)/iu;
  const LOCATION_CHANGE_PATTERN = /(?:\b(?:arrives?\s+at|reaches?\s+the\s+destination|is\s+now\s+in|enters?\s+the\s+(?:new\s+)?location|leaves?\s+the\s+location|moves?\s+away|moves?\s+(?:to|into)\s+(?:the\s+)?(?:new\s+)?(?:location|area|destination|room|place|scene)|travels?\s+(?:to|into)\s+(?:the\s+)?(?:new\s+)?(?:location|area|destination|room|place|scene)|walks?\s+(?:to|into)\s+(?:the\s+)?(?:new\s+)?(?:location|area|destination|room|place|scene))\b|到达(?:了)?|抵达(?:了)?|进入(?:了)?新地点|离开(?:了)?当前地点|位置(?:发生)?变化|地点(?:发生)?变化|移动(?:到|至))/iu;
  const RELATIONSHIP_CHANGE_PATTERN = /(?:\brelationship\s+(?:improves?|worsens?|changes?)\b|\bbecomes?\s+(?:an?\s+)?(?:ally|enemy|friend|lover)\b|关系(?:提升|下降|改善|恶化|改变)|成为(?:盟友|敌人|朋友|恋人))/iu;
  const PERMANENT_STATE_CHANGE_PATTERN = /(?:\b(?:is\s+permanently|permanently\s+becomes?|is\s+destroyed|is\s+transformed)\b|永久(?:改变|变成)|彻底摧毁|发生永久状态变化)/iu;
  const QUEST_OR_CANON_CHANGE_PATTERN = /(?:\b(?:quest|mission|canon|permanent\s+(?:fact|history)|fact)\b[^.!?]{0,48}\b(?:changes?|updates?|completes?|establishes?|becomes?|is\s+now)\b|(?:任务|使命|Canon|永久事实|正史|事实)(?:改变|更新|完成|确立|成立|生效))/iu;
  const TRANSACTION_COMPLETION_PATTERN = /(?:\b(?:transaction|trade|purchase|sale|payment)\b[^.!?]{0,48}\b(?:complete|completed|settled|confirmed|accepted)\b|交易(?:完成|结算|确认)|交易已完成)/iu;
  const CONSENT_COMMITMENT_PATTERN = /(?:\b(?:consent|commitment|promise|swear|vow|agreement|surrender)\b[^.!?]{0,48}\b(?:given|made|accepted|confirmed|binding)?\b|承诺(?:已经|已)?(?:作出|生效)|同意(?:已经|已)?(?:达成|确认)|誓言(?:已经|已)?(?:成立|生效)|投降(?:已经|已)?(?:确认|生效))/iu;
  const EQUIPPED_ITEM_PATTERN = /(?:\b(?:equipped|wearing|wears|wielding|wields|holding|holds)\b|装备(?:着|了)?|穿戴(?:着|了)?|穿着|手持|握着)/iu;
  const OPENING_PLAYER_DIALOGUE_UNANSWERED = 'opening-player-dialogue-unanswered';
  const OPENING_PLAYER_DIALOGUE_DECISIVE = 'opening-player-dialogue-decisive';
  const DECISIVE_PLAYER_DIALOGUE_RULES = Object.freeze([
    {
      agencyClass: 'accept',
      player: /(?:\bI\s+accept\s+(?:the\s+)?(?:quest|mission|offer)\b|(?:^|[。！!]\s*)我?接受(?:任务|委托|提议))/iu,
      authority: /(?:\b(?:accept|refuse)(?:s|d|ed|ing)?\b|接受|拒绝)/iu
    },
    {
      agencyClass: 'refuse',
      player: /(?:\bI\s+refuse\s+(?:the\s+)?(?:quest|mission|offer)\b|(?:^|[。！!]\s*)我?拒绝(?:任务|委托|提议))/iu,
      authority: /(?:\b(?:accept|refuse)(?:s|d|ed|ing)?\b|接受|拒绝)/iu
    },
    {
      agencyClass: 'attack',
      player: /(?:\bI\s+(?:attack|strike)\b|(?:^|[。！!]\s*)我?攻击)/iu,
      authority: /(?:\b(?:attack|strike|kill|murder)(?:s|d|ed|ing)?\b|攻击|杀死|杀掉|干掉)/iu
    },
    {
      agencyClass: 'kill',
      player: /(?:\bI\s+(?:kill|murder)\b|(?:^|[。！!]\s*)我?(?:杀死|杀掉|干掉))/iu,
      authority: /(?:\b(?:attack|strike|kill|murder)(?:s|d|ed|ing)?\b|攻击|杀死|杀掉|干掉)/iu
    },
    {
      agencyClass: 'flee',
      player: /(?:\bI\s+(?:flee|run\s+away|escape)\b|(?:^|[。！!]\s*)我?(?:逃跑|逃走|逃离))/iu,
      authority: /(?:\b(?:flee|escape|run\s+away)(?:s|d|ed|ing)?\b|逃跑|逃走|逃离)/iu
    },
    {
      agencyClass: 'deliver',
      player: /(?:\bI\s+(?:hand\s+over|deliver|give\s+you)\b|(?:^|[。！!]\s*)我?(?:交出|交付|递出)(?:关键)?(?:物品|信物|证据|钥匙))/iu,
      authority: /(?:\b(?:hand\s+over|deliver|give)(?:s|d|ed|ing)?\b|交出|交付|递出)/iu
    },
    {
      agencyClass: 'pay',
      player: /(?:\bI\s+(?:pay|spend)\b|(?:^|[。！!]\s*)我?(?:支付|付出|付给)(?:资源|金币|钱|代价))/iu,
      authority: /(?:\b(?:pay|spend)(?:s|d|ed|ing)?\b|支付|付出|付给)/iu
    },
    {
      player: /(?:\bI\s+(?:reveal|tell\s+you)\b[^.!?。！？]{0,48}\b(?:secret|truth)\b|(?:^|[。！!]\s*)我?(?:泄露|透露|说出)[^。！？!?]{0,32}(?:秘密|真相))/iu,
      authority: /(?:\b(?:reveal|tell)(?:s|d|ed|ing)?\b|泄露|透露|说出)/iu
    },
    {
      agencyClass: 'promise',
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

  function clone(value) {
    if (typeof structuredClone === 'function') return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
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
    const playerId = text(brief?.scenePolicy?.playerId);
    if (!playerId) return [];
    const blocks = list(draft?.blocks);
    const playerDialogueIndexes = blocks
      .map((block, index) => block?.type === 'dialogue' && text(block?.speakerId) === playerId ? index : -1)
      .filter(index => index >= 0);
    if (!playerDialogueIndexes.length) return [];

    const playerDialogue = playerDialogueIndexes.map(index => text(blocks[index]?.text)).join(' ');
    const authority = trustedPlayerAuthority(brief);
    const agency = new Set(list(validatedPlayerAgencyAuthority(brief)?.attempts).flatMap(attempt => attempt.classes));
    const utterance = brief.actionPerformanceContext?.playerUtterance;
    const suppliedSpeech = utterance?.speakerId === playerId && text(utterance?.text) === playerDialogue;
    const unauthorizedDecision = DECISIVE_PLAYER_DIALOGUE_RULES.some(rule => (
      rule.player.test(playerDialogue) && (openingBrief(brief) || !rule.agencyClass
        ? !rule.authority.test(authority)
        : !suppliedSpeech && !agency.has(rule.agencyClass))
    ));
    if (unauthorizedDecision) {
      throw codedValidationError(
        OPENING_PLAYER_DIALOGUE_DECISIVE,
        'Turn 0 player dialogue makes a decisive choice that is not authorized by trusted input.'
      );
    }
    if (!openingBrief(brief)) return [];

    const lastPlayerDialogueIndex = playerDialogueIndexes.at(-1);
    const followUp = blocks.slice(lastPlayerDialogueIndex + 1);
    const answered = followUp.some(block => (
      (block?.type === 'dialogue' && text(block?.speakerId) && text(block.speakerId) !== playerId)
      || (block?.type === 'narration' && ACTIONABLE_PRESSURE_PATTERNS.some(pattern => pattern.test(text(block?.text))))
    ));
    if (!answered) {
      return [{
        kind: OPENING_PLAYER_DIALOGUE_UNANSWERED,
        message: lastPlayerDialogueIndex === blocks.length - 1
          ? 'Turn 0 player dialogue has no following external response or actionable pressure.'
          : 'Turn 0 player dialogue has no external response or actionable pressure.'
      }];
    }
    return [];
  }

  function characters(brief) {
    const narratorActors = list(brief?.narratorActors);
    if (narratorActors.length) {
      return narratorActors.filter(character => character && text(character.id));
    }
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

  function proposedCharacters(draft) {
    return list(draft?.actorProposals).map(proposal => ({
      id: text(proposal?.ref),
      entityId: '',
      name: text(proposal?.name),
      role: text(proposal?.role),
      summary: text(proposal?.summary),
      currentDesire: text(proposal?.currentDesire),
      speechGuidance: text(proposal?.speechGuidance),
      capabilities: { canMove: null, canSpeak: null, canRespond: null },
      sceneParticipant: proposal?.sceneParticipant === true,
      source: 'narrative-proposal'
    })).filter(character => character.id && character.name);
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
    const opening = openingBrief(brief);
    const paragraphCount = draft.blocks.reduce((count, block) => (
      count + text(block?.text).split(/\n\s*\n/u).filter(Boolean).length
    ), 0);
    const minimum = Number(policy.minParagraphs);
    const maximum = Number(policy.maxParagraphs);
    if (!opening && ((Number.isFinite(minimum) && paragraphCount < minimum)
      || (Number.isFinite(maximum) && paragraphCount > maximum))) {
      warnings.push({
        kind: 'paragraph-count-deviation',
        message: `Narrative draft contains ${paragraphCount} paragraphs outside the preferred range.`
      });
    }
    if (opening && typeof openingQualityPolicy?.openingQualityTargetForLanguage === 'function'
      && typeof openingQualityPolicy.countNarrativeUnicodeCharacters === 'function'
      && typeof openingQualityPolicy.countVisibleReadingUnits === 'function') {
      const target = openingQualityPolicy.openingQualityTargetForLanguage(brief?.languageContext?.outputLanguage);
      const characters = openingQualityPolicy.countNarrativeUnicodeCharacters(draft);
      const visibleUnits = openingQualityPolicy.countVisibleReadingUnits(draft);
      if (characters < target.minCharacters || characters > target.maxCharacters) {
        warnings.push({
          kind: 'opening-length-deviation',
          characters,
          minCharacters: target.minCharacters,
          maxCharacters: target.maxCharacters,
          message: `Opening narrative contains ${characters} Unicode characters outside the preferred ${target.characters}.`
        });
      }
      if (visibleUnits < target.minVisibleUnits || visibleUnits > target.maxVisibleUnits) {
        warnings.push({
          kind: 'opening-readable-units-deviation',
          visibleUnits,
          minVisibleUnits: target.minVisibleUnits,
          maxVisibleUnits: target.maxVisibleUnits,
          message: `Opening narrative contains ${visibleUnits} visible reading units outside the preferred ${target.readableUnits}.`
        });
      }
      const locationDetails = list(brief?.currentLocationSignature?.details).map(text).filter(Boolean);
      const openingText = draft.blocks.map(block => text(block?.text)).join('\n').normalize('NFKC').toLocaleLowerCase('und');
      if (locationDetails.length && !locationDetails.some(detail => openingText.includes(detail.normalize('NFKC').toLocaleLowerCase('und')))) {
        warnings.push({
          kind: 'opening-location-grounding-deviation',
          message: 'Opening narrative does not directly reflect any supplied canonical Location/Area signature detail.'
        });
      }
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
      if (block.type === 'narration'
        && policy.perspective === 'second-person'
        && /(?:\b(?:I|we|my|our)\b|我(?:们)?)/iu.test(source)) {
        warnings.push({ blockId, kind: 'perspective-deviation', message: `Block ${blockId} lightly deviates from second-person perspective.` });
      }
      if (block.type === 'narration'
        && policy.perspective === 'third-person'
        && /(?:\b(?:you|your|yours)\b|你(?:们|的)?)/iu.test(source)) {
        warnings.push({ blockId, kind: 'perspective-deviation', message: `Block ${blockId} lightly deviates from third-person perspective.` });
      }
      if (policy.tense === 'present' && /\b(?:was|were|had|walked|looked|said)\b/iu.test(source)) {
        warnings.push({ blockId, kind: 'tense-deviation', message: `Block ${blockId} lightly deviates from present tense.` });
      }
    });
    const movementActors = list(brief?.movementContext?.currentSceneActorsBefore);
    if (movementActors.length) {
      const actorIds = new Set(movementActors.flatMap(actor => [
        text(actor?.actorRef),
        text(actor?.instanceId),
        text(actor?.templateId),
        text(actor?.id),
        text(actor?.entityId)
      ]).filter(Boolean));
      const actorNames = movementActors.flatMap(actor => [text(actor?.name), text(actor?.shortName)])
        .filter(name => name.length > 1);
      const departurePattern = /(?:\b(?:goodbye|farewell|answers?|replies?|responds?|calls?\s+after|waves?|nods?)\b|告别|道别|回应|回答|应声|招呼|挥手|点头|目送)/iu;
      const hasSocialDepartureBeat = draft.blocks.some(block => {
        if (block?.type === 'dialogue' && actorIds.has(text(block.speakerId))) return true;
        if (block?.type !== 'narration') return false;
        if (list(block.characterActions).some(action => actorIds.has(text(action?.characterId)))) return true;
        const source = text(block.text);
        return departurePattern.test(source) && actorNames.some(name => source.includes(name));
      });
      if (!hasSocialDepartureBeat) {
        warnings.push({
          kind: 'movement-social-departure-missing',
          message: 'Movement leaves a current interaction without a visible social departure beat.'
        });
      }
    }
    return warnings;
  }

  function buildNarrativeDraftContract(brief = {}) {
    const policy = plainObject(brief.scenePolicy) ? brief.scenePolicy : null;
    const requiredFactIds = list(brief.requiredFacts).map(fact => text(fact?.id)).filter(Boolean);
    const allowedIds = characterIds(brief);
    const allowedEnterCharacterIds = policy ? list(policy.allowedEnterCharacterIds).map(text).filter(Boolean) : [];
    const allowedLeaveCharacterIds = policy ? list(policy.allowedLeaveCharacterIds).map(text).filter(Boolean) : [];
    const blockVariants = {
      narration: {
        id: 'unique non-empty string',
        type: 'narration',
        text: 'non-empty narrative prose'
      },
      dialogue: {
        id: 'unique non-empty string',
        type: 'dialogue',
        text: 'dialogue content only, without speaker name, delivery label, or renderer-owned outer quotation marks',
        speakerId: 'an allowed active existing Actor turn-local ref such as actor@2, or a referenced current-scene actorProposal local ref',
        delivery: 'optional short vocal tone, facial expression, or speaking state; put physical actions in narration',
        groundingRefs: ['optional supplied grounding IDs when prior history is mentioned']
      }
    };
    const shape = {
      softPropProposals: [{ ref: 'optional unique local prop reference', name: 'ordinary physical object',
        sourceBlockId: 'accepted block showing it present here', currentScene: true, description: 'optional short visible description' }],
      actorProposals: [{
        ref: 'unique proposal-local reference used only inside this draft, distinct from reserved existing-Actor refs actor@N',
        name: 'non-empty stable display name or role/descriptor; a proper name is not required',
        role: 'optional short role',
        summary: 'optional short visible description',
        currentDesire: 'optional immediate desire',
        speechGuidance: 'optional dialogue guidance',
        participantKind: 'individual',
        sceneParticipant: true
      }],
      blocks: ['one or more objects, each matching exactly one blockVariants entry'],
      evidence: Object.fromEntries(requiredFactIds.map(id => [id, ['actual block ID']]))
    };
    return Object.freeze({
      name: 'NarrativeDraft',
      contractVersion: CONTRACT_VERSION,
      shape,
      blockVariants,
      allowedValues: {
        blockTypes: BLOCK_TYPES,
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
        'softPropProposals is optional. Register only newly introduced ordinary physical objects visibly present and available for interaction in the current scene. Background nouns, distant/recalled/hypothetical objects, character-owned or held items and merely alleged dialogue claims stay prose-only. currentScene must be true and sourceBlockId must support that presence. Reuse supplied stable soft prop IDs for existing objects; do not re-propose them. Names and descriptions grant no mechanics, value, keys, Quest rights or other special authority. Committed Narrative Retry cannot create or change registered props.',
        'Each blocks entry must use the flat top-level fields of exactly one blockVariants entry. Never nest variant-specific fields.',
        'Dialogue blocks must include top-level speakerId. Top-level delivery and groundingRefs are optional.',
        'For an existing authoritative Actor, speakerId must use a supplied turn-local Actor ref such as actor@1. Runtime resolves it to the stable ActorInstance ID before Narrative authority validation and rendering; AI must not generate, guess, or output a permanent or stable Actor ID.',
        'Use supplied actor@N for existing Actors; do not re-propose them. For each newly introduced concrete individual, actorProposals is required when current play needs independent identity, consequential action (attacking, blocking or receiving consequences), meaningful independent action, rules resolution, separate targeting/addressing, or continuity across Turns. One proposal is one person; same-role/same-label individuals require distinct refs, never name-based merging. Proper names optional; stable role/descriptor labels valid; do not invent personal names. Crowds, background groups, passive passersby and incidental one-off speech/presence without independent state needs remain prose-only. Do not expand groups merely for broad effects or use a group Actor to proxy independent people. Every proposal must declare participantKind as individual and sceneParticipant as true.',
        'An actorProposal ref exists only inside the current NarrativeDraft and is not a permanent Actor ID. Runtime alone mints the stable ActorInstance ID and binds valid local refs to it.',
        'actorProposals may contain only ref, name, role, summary, currentDesire, speechGuidance, participantKind, and sceneParticipant. They cannot set instanceId, templateId, IDs, location, presence, capabilities, resources, statuses, relationships, knowledge, inventory, equipment, quest or combat mechanics, hidden state, data, StateOps, or other permanent state.',
        'Dialogue text contains only the spoken words. speakerId carries structured identity; delivery carries only a short tone, facial expression, or speaking state; physical actions belong in narration; renderer owns speaker names, outer quotation marks, and punctuation presentation.',
        'Use only supplied turn-local Actor refs such as actor@1 for existing authoritative Actors, supplied grounding, required-fact, and scene-transition IDs, plus declared actorProposal local refs only within this draft. Canonical Actor names and renderer identity come from Runtime bindings, never from prose.',
        'Every evidence value must be an array. Every required fact must have at least one evidence block.',
        'Ordinary movement, responses, entrances, exits, poses, and other moment-to-moment choreography belong in prose. Do not return characterActions, afterScene, or sceneChanges.',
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

  function forbiddenOutcomePatterns(brief) {
    const claims = [
      ...list(brief?.actionScope?.forbiddenAuthoritativeOutcomes),
      ...list(brief?.fixedResolution?.actionScope?.forbiddenAuthoritativeOutcomes),
      ...list(brief?.fixedResolution?.forbiddenNarrativeClaims)
    ].map(value => text(value).toLocaleLowerCase('und'));
    const includes = value => {
      const target = String(value).toLocaleLowerCase('und');
      return claims.some(claim => claim === target || claim.includes(target));
    };
    const includesAny = (...values) => values.some(value => includes(value));
    return [
      ...(includes('successful execution') ? [SUCCESS_CLAIM_PATTERN] : []),
      ...(includes('confirmed hit') ? [CONFIRMED_HIT_PATTERN] : []),
      ...(includes('damage') || includes('wound') ? [DAMAGE_CLAIM_PATTERN, INJURY_CLAIM_PATTERN] : []),
      ...(includesAny('damage', 'wound', 'permanent Actor state change', 'other permanent state change', 'Quest/Relationship/Canon/permanent fact') ? [BODY_LOSS_CLAIM_PATTERN] : []),
      ...(includes('death') ? [DEATH_CLAIM_PATTERN] : []),
      ...(includesAny('resource change', 'resource/status/inventory/equipment change') ? [RESOURCE_CHANGE_PATTERN] : []),
      ...(includesAny('status change', 'resource/status/inventory/equipment change') ? [STATUS_CHANGE_PATTERN] : []),
      ...(includesAny('inventory change', 'resource/status/inventory/equipment change') ? [INVENTORY_CHANGE_PATTERN] : []),
      ...(includesAny('equipment change', 'resource/status/inventory/equipment change') ? [EQUIPMENT_CHANGE_PATTERN] : []),
      ...(includesAny('location change', 'location/area/presence change') ? [LOCATION_CHANGE_PATTERN] : []),
      ...(includesAny('relationship change', 'Quest/Relationship/Canon/permanent fact') ? [RELATIONSHIP_CHANGE_PATTERN] : []),
      ...(includesAny('quest change', 'Quest/Relationship/Canon/permanent fact') ? [QUEST_OR_CANON_CHANGE_PATTERN] : []),
      ...(includesAny('canon fact change', 'Quest/Relationship/Canon/permanent fact') ? [QUEST_OR_CANON_CHANGE_PATTERN] : []),
      ...(includesAny('transaction completion') ? [TRANSACTION_COMPLETION_PATTERN] : []),
      ...(includesAny('consent/commitment') ? [CONSENT_COMMITMENT_PATTERN] : []),
      ...(includesAny('other permanent state change', 'Quest/Relationship/Canon/permanent fact') ? [PERMANENT_STATE_CHANGE_PATTERN] : [])
    ];
  }

  function explicitlyNegatedAt(source, index) {
    // Only a negator immediately attached to this match counts. Never exempt an
    // entire block: a later affirmative claim must still reach the guard.
    return /(?:\b(?:no|not|never)\s+(?:(?:a|an|the|any)\s+)?|\b(?:is|are|was|were|do|does|did|has|have|had|can|could|will|would|should|must)n['’]t\s+|(?:没有|并未|未曾|并非|不是|不曾|未|不)\s*)$/iu
      .test(source.slice(Math.max(0, index - 64), index));
  }

  function hasAffirmativeMatch(source, pattern, acceptsMatch = () => true) {
    const matches = source.matchAll(new RegExp(pattern.source, `${pattern.flags.replace(/[gy]/gu, '')}g`));
    for (const match of matches) {
      if (!explicitlyNegatedAt(source, match.index) && acceptsMatch(match)) return true;
    }
    return false;
  }

  function escapePattern(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  }

  function claimsForbiddenOutcome(source, brief) {
    return forbiddenOutcomePatterns(brief).some(pattern => hasAffirmativeMatch(source, pattern));
  }

  function claimsUnapprovedStructuredOutcome(source, brief) {
    const approvedSource = [
      brief.playerAction,
      JSON.stringify(brief.fixedResolution || {}),
      JSON.stringify(brief.approvedPlan || {})
    ].join(' ');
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
    return authoritativeOutcomes.some(pattern => pattern.test(source) && !pattern.test(approvedSource));
  }

  function validateNarrativeSafety(block, draft, brief, knownCharacters) {
    const source = text(block.text);
    const player = knownCharacters.find(character => {
      const playerId = text(brief.scenePolicy?.playerId);
      return playerId && [text(character.id), text(character.entityId)].includes(playerId);
    });
    const playerIds = new Set([player?.id, player?.entityId].map(text).filter(Boolean));
    const namedActors = knownCharacters.map(character => ({
      names: [character?.name, character?.shortName, character?.id, character?.entityId]
        .map(text)
        .filter(value => value.length > 1),
      isPlayer: playerIds.has(text(character?.id)) || playerIds.has(text(character?.entityId))
    }));
    // Fatal agency attribution requires a bounded proof: the current local clause
    // starts with a named Player subject and supplies no competing known Actor.
    // Embedded commands and omitted-subject coordination remain non-authoritative
    // ambiguous prose instead of being resolved by Actor-name proximity.
    const hasUnambiguousPlayerSubject = match => {
      const prefix = source.slice(0, match.index);
      const clauseBoundary = /(?:[.!?。！？;；\n]|,\s*(?:but|then|while|as)\s+|，\s*(?:但|然后|随后|当|而)\s*)/giu;
      const boundaries = [...prefix.matchAll(clauseBoundary)];
      const lastBoundary = boundaries.at(-1);
      const localPrefix = prefix.slice(lastBoundary ? lastBoundary.index + lastBoundary[0].length : 0);
      const mentions = [];
      namedActors.forEach(actor => actor.names.forEach(name => {
        const occurrences = localPrefix.matchAll(new RegExp(
          `(?:^|[^\\p{L}\\p{N}_])(${escapePattern(name)})`,
          'giu'
        ));
        for (const occurrence of occurrences) {
          const index = occurrence.index + occurrence[0].length - occurrence[1].length;
          mentions.push({ actor, index, end: index + occurrence[1].length });
        }
      }));
      mentions.sort((left, right) => left.index - right.index || right.end - left.end);
      const subject = mentions[0];
      if (!subject?.actor.isPlayer || localPrefix.slice(0, subject.index).trim()) return false;
      if (mentions.some(mention => mention.actor !== subject.actor)) return false;
      const modifierText = localPrefix.slice(subject.end);
      return /^\s*(?:(?:[\p{L}\p{M}]+ly|does|did|will|would|can|could|must|should)\s+)*$/iu
        .test(modifierText);
    };
    const authorizedClasses = new Set(list(validatedPlayerAgencyAuthority(brief)?.attempts).flatMap(attempt => attempt.classes));
    const consequentialPlayerActions = [
      ['accept', /(?:\baccepts?\b|接受(?:了)?任务)/iu],
      ['refuse', /(?:\brefuses?\b|拒绝(?:了)?任务)/iu],
      ['attack', /(?:\battacks?\b|主动攻击|攻击(?:了)?)/iu],
      ['kill', /(?:\bkills?\b|杀死(?:了)?)/iu],
      ['flee', /(?:\bflees?\b|逃跑(?:了)?)/iu],
      ['deliver', /(?:\bhands?\s+over\b|交出(?:了)?关键物品)/iu],
      ['pay', /(?:\bpays?\b|支付(?:了)?)/iu],
      ['promise', /(?:\b(?:promises?|swears?)\b|作出(?:了)?重要承诺|承诺(?:了)?)/iu]
    ];
    const unapprovedPlayerAction = block.type !== 'dialogue' && consequentialPlayerActions
      .some(([agencyClass, pattern]) => !authorizedClasses.has(agencyClass) && hasAffirmativeMatch(source, pattern, match => (
        hasUnambiguousPlayerSubject(match)
      )));
    if (unapprovedPlayerAction) {
      throw codedValidationError(
        'unapproved-player-agency',
        `Narration block ${block.id} makes an unapproved consequential player choice.`
      );
    }

    const unauthorizedOutcome = claimsUnapprovedStructuredOutcome(source, brief);
    // Prose cannot commit permanent state. An unsupported outcome claim is projected
    // as non-authoritative narrative unless fixedResolution explicitly forbids it;
    // explicit conflicts remain fatal in validateNarrativeDraftHard().
    return unauthorizedOutcome;
  }

  function hasRequiredActorEvidence(draft, refs, actorInstanceId, charactersById) {
    const actorName = text(charactersById.get(actorInstanceId)?.name);
    return list(draft?.blocks).some(block => refs.includes(text(block?.id)) && (
      (block.type === 'dialogue' && text(block.speakerId) === actorInstanceId)
      || (block.type === 'narration' && (
        list(block.characterActions).some(action => text(action?.characterId) === actorInstanceId)
        || (actorName && text(block.text).normalize('NFKC').toLocaleLowerCase('und')
          .includes(actorName.normalize('NFKC').toLocaleLowerCase('und')))
      ))
    ));
  }

  function normalizeNarrativeDraftForValidation(draft, brief = {}) {
    if (!plainObject(draft)) {
      return { draft, normalizationActions: [], warnings: [], authorityBlockedCodes: [] };
    }
    const originalSnapshot = JSON.stringify(draft);
    const normalized = clone(draft);
    const normalizationActions = [];
    const warnings = [];
    const authorityBlockedCodes = [];
    const directedOpening = brief?.openingPlan?.mode === 'directed';
    const warn = (kind, message, blockId = '') => {
      warnings.push({ ...(blockId ? { blockId } : {}), kind, message });
    };
    const blockAuthority = (kind, action) => {
      authorityBlockedCodes.push(kind);
      normalizationActions.push(action);
    };
    const seenProposalRefs = new Set();
    const existingActorIds = new Set(characterIds(brief));
    const actorProposals = [];
    if (brief.committedNarrativeRetry === true && normalized.actorProposals !== undefined) {
      blockAuthority('committed-retry-cast-frozen', 'strip-committed-retry-actor-proposals');
      delete normalized.actorProposals;
    }
    if (directedOpening && normalized.actorProposals !== undefined) {
      blockAuthority('directed-opening-actor-proposal-blocked', 'strip-directed-opening-actor-proposals');
      delete normalized.actorProposals;
    }
    if (normalized.actorProposals !== undefined && !Array.isArray(normalized.actorProposals)) {
      blockAuthority('actor-proposal-blocked', 'strip-invalid-actor-proposals');
    }
    list(normalized.actorProposals).forEach((source, index) => {
      if (!plainObject(source)) {
        blockAuthority('actor-proposal-blocked', `strip-invalid-actor-proposal:${index + 1}`);
        return;
      }
      const ref = text(source.ref);
      const name = text(source.name);
      if (!ref || ref.length > 120 || !name || seenProposalRefs.has(ref)
        || existingActorIds.has(ref) || /^actor@\d+$/u.test(ref)
        || source.participantKind !== 'individual' || source.sceneParticipant !== true) {
        blockAuthority('actor-proposal-blocked', `strip-invalid-actor-proposal:${ref || index + 1}`);
        return;
      }
      const proposal = {
        ref,
        name: name.slice(0, 160),
        ...(text(source.role) ? { role: text(source.role).slice(0, 240) } : {}),
        ...(text(source.summary) ? { summary: text(source.summary).slice(0, 800) } : {}),
        ...(text(source.currentDesire) ? { currentDesire: text(source.currentDesire).slice(0, 400) } : {}),
        ...(text(source.speechGuidance) ? { speechGuidance: text(source.speechGuidance).slice(0, 400) } : {}),
        participantKind: 'individual',
        sceneParticipant: source.sceneParticipant === true
      };
      const unsupportedFields = Object.keys(source).filter(key => !ACTOR_PROPOSAL_FIELDS.includes(key));
      if (unsupportedFields.length) {
        blockAuthority('actor-proposal-authority-blocked', `strip-actor-proposal-authority:${ref}`);
      }
      seenProposalRefs.add(ref);
      actorProposals.push(proposal);
    });
    if (normalized.actorProposals !== undefined || actorProposals.length) normalized.actorProposals = actorProposals;
    const proposalCharacters = proposedCharacters({ actorProposals });
    const knownCharacters = [...characters(brief), ...proposalCharacters];
    const allowedIds = new Set([...characterIds(brief), ...proposalCharacters.map(character => character.id)]);
    const charactersById = new Map(knownCharacters.flatMap(character => (
      [text(character.id), text(character.entityId)].filter(Boolean).map(id => [id, character])
    )));
    if (normalized.afterScene !== undefined) {
      delete normalized.afterScene;
      normalizationActions.push('strip-after-scene');
    }
    const suppliedGroundingIds = new Set(groundingIds(brief));
    const usedBlockIds = new Set();
    const sourceBlockIdCounts = new Map();
    list(normalized.blocks).forEach(block => {
      const blockId = text(block?.id);
      if (blockId) sourceBlockIdCounts.set(blockId, (sourceBlockIdCounts.get(blockId) || 0) + 1);
    });
    const ambiguousBlockIds = new Set(
      [...sourceBlockIdCounts].filter(([, count]) => count > 1).map(([blockId]) => blockId)
    );
    const usableBlocks = [];
    list(normalized.blocks).forEach((sourceBlock, index) => {
      if (!plainObject(sourceBlock) || !text(sourceBlock.text)) {
        warn('empty-block-stripped', `Block ${index + 1} has no displayable narrative text.`);
        normalizationActions.push(`strip-empty-block:${index + 1}`);
        return;
      }
      const block = { ...sourceBlock, text: text(sourceBlock.text) };
      if (sourceBlock.subtitleText !== undefined) {
        if (typeof sourceBlock.subtitleText === 'string' && text(sourceBlock.subtitleText)) block.subtitleText = text(sourceBlock.subtitleText);
        else warn('subtitle-malformed', `Block ${text(sourceBlock.id) || index + 1} has a malformed subtitle; primary text was kept.`, text(sourceBlock.id));
      }
      if (claimsForbiddenOutcome(block.text, brief)) {
        blockAuthority('forbidden-outcome-claim-blocked', `strip-forbidden-outcome-block:${text(block.id) || index + 1}`);
        return;
      }
      let blockId = text(block.id);
      if (!blockId || usedBlockIds.has(blockId)) {
        const base = `block-${index + 1}`;
        blockId = base;
        let suffix = 2;
        while (usedBlockIds.has(blockId)) blockId = `${base}-${suffix++}`;
        warn('block-id-normalized', `Block ${index + 1} received a deterministic local ID.`, blockId);
        normalizationActions.push(`normalize-block-id:${index + 1}:${blockId}`);
      }
      block.id = blockId;
      usedBlockIds.add(blockId);
      if (block.narrationFields !== undefined || block.dialogueFields !== undefined) {
        delete block.narrationFields;
        delete block.dialogueFields;
        blockAuthority('legacy-block-metadata-blocked', `strip-legacy-block-metadata:${blockId}`);
      }
      if (!BLOCK_TYPES.includes(block.type)) {
        block.type = 'narration';
        warn('block-type-normalized', `Block ${blockId} was projected as narration.`, blockId);
        normalizationActions.push(`normalize-block-type:${blockId}`);
      }
      if (block.type === 'dialogue') {
        const speakerId = text(block.speakerId);
        const speaker = charactersById.get(speakerId);
        if (!speakerId || !allowedIds.has(speakerId) || speaker?.capabilities?.canSpeak === false) {
          delete block.speakerId;
          delete block.delivery;
          delete block.groundingRefs;
          block.type = 'narration';
          blockAuthority('dialogue-speaker-blocked', `project-dialogue-as-narration:${blockId}`);
        } else if (block.groundingRefs !== undefined) {
          const refs = list(block.groundingRefs).map(text).filter(ref => suppliedGroundingIds.has(ref));
          if (!Array.isArray(block.groundingRefs) || refs.length !== block.groundingRefs.length) {
            warn('grounding-reference-stripped', `Block ${blockId} contained unsupported grounding metadata.`, blockId);
            normalizationActions.push(`strip-grounding-reference:${blockId}`);
          }
          block.groundingRefs = [...new Set(refs)];
        }
        if (block.type === 'dialogue'
          && HISTORY_REFERENCE_PATTERN.test(block.text)
          && !list(block.groundingRefs).length) {
          warn('dialogue-history-ungrounded', `Block ${blockId} references prior history without grounding metadata.`, blockId);
        }
      } else {
        if (block.characterActions !== undefined) {
          delete block.characterActions;
          normalizationActions.push(`strip-character-actions:${blockId}`);
        }
      }
      usableBlocks.push(block);
    });
    normalized.blocks = usableBlocks;
    // Optional presentation metadata never invalidates otherwise usable prose.
    if (normalized.softPropProposals !== undefined) {
      normalized.softPropProposals = brief.committedNarrativeRetry === true ? [] : list(normalized.softPropProposals)
        .filter(proposal => plainObject(proposal) && proposal.currentScene === true
          && typeof proposal.ref === 'string' && proposal.ref.trim() && proposal.ref.length <= 80
          && typeof proposal.name === 'string' && proposal.name.trim() && proposal.name.length <= 80
          && usableBlocks.some(block => block.id === proposal.sourceBlockId))
        .map(proposal => ({
          ref: proposal.ref.trim(), name: proposal.name.trim(), sourceBlockId: proposal.sourceBlockId, currentScene: true,
          ...(typeof proposal.description === 'string' && proposal.description.trim() && proposal.description.length <= 600
            ? { description: proposal.description.trim() } : {})
        }));
    }
    normalized.blocks.forEach(block => {
      if (block.type === 'narration' && claimsUnapprovedStructuredOutcome(text(block.text), brief)) {
        blockAuthority('unapproved-structured-outcome', `block-unapproved-structured-outcome:${block.id}`);
      }
    });

    const requiredFactIds = new Set(list(brief.requiredFacts).map(fact => text(fact?.id)).filter(Boolean));
    const evidence = {};
    if (!plainObject(normalized.evidence)) {
      warn('evidence-map-missing', 'Narrative fact evidence metadata is unavailable.');
      normalizationActions.push('default-evidence-map');
    } else {
      Object.entries(normalized.evidence).forEach(([factId, refs]) => {
        if (!requiredFactIds.has(factId)) {
          warn('evidence-reference-stripped', `Evidence for unknown fact ${factId} was ignored.`);
          normalizationActions.push(`strip-unknown-evidence:${factId}`);
          return;
        }
        const validRefs = [...new Set(list(refs).map(text).filter(ref => usedBlockIds.has(ref) && !ambiguousBlockIds.has(ref)))];
        if (validRefs.length) evidence[factId] = validRefs;
        if (!Array.isArray(refs) || validRefs.length !== refs.length) {
          warn('evidence-reference-stripped', `Evidence for fact ${factId} contained invalid block references.`);
          normalizationActions.push(`strip-invalid-evidence:${factId}`);
        }
      });
    }
    requiredFactIds.forEach(factId => {
      if (!evidence[factId]?.length) {
        warn('required-fact-evidence-missing', `Required fact ${factId} has no usable evidence metadata.`);
      }
    });
    list(brief.requiredFacts).forEach(fact => {
      const factId = text(fact?.id);
      const actorInstanceId = text(fact?.actorInstanceId);
      const refs = evidence[factId] || [];
      if (!actorInstanceId || !refs.length) return;
      if (!hasRequiredActorEvidence(normalized, refs, actorInstanceId, charactersById)) {
        warn('required-actor-evidence-missing', `Required actor ${actorInstanceId} lacks explicit evidence metadata.`);
      }
    });
    normalized.evidence = evidence;

    if (normalized.sceneChanges !== undefined) {
      delete normalized.sceneChanges;
      normalizationActions.push('strip-scene-changes');
    }
    return {
      draft: JSON.stringify(normalized) === originalSnapshot ? draft : normalized,
      normalizationActions: [...new Set(normalizationActions)],
      warnings,
      authorityBlockedCodes: [...new Set(authorityBlockedCodes)]
    };
  }

  function validateNarrativeDraftHard(draft, brief = {}, options = {}) {
    if (brief.committedNarrativeRetry === true && list(draft?.actorProposals).length) {
      throw codedValidationError('committed-retry-cast-frozen', 'Committed Retry cast comes only from saved formal bindings.');
    }
    if (!plainObject(draft) || !Array.isArray(draft.blocks) || draft.blocks.length < 1) {
      throw codedValidationError('narrative-text-missing', 'Narrative draft requires at least one block.');
    }
    const proposals = proposedCharacters(draft);
    const knownCharacters = [...characters(brief), ...proposals];
    const existingActorIds = new Set(characterIds(brief));
    const allowedIds = new Set([...existingActorIds, ...proposals.map(character => character.id)]);
    const charactersById = new Map(knownCharacters.flatMap(character => (
      [text(character.id), text(character.entityId)].filter(Boolean).map(id => [id, character])
    )));
    const blockIds = new Set();
    const suppliedGroundingIds = new Set(groundingIds(brief));
    if (draft.StateOps !== undefined || draft.stateOps !== undefined) {
      throw codedValidationError('narrative-stateops-forbidden', 'Narrative draft must not create StateOps.');
    }
    if (draft.actorProposals !== undefined) {
      if (!Array.isArray(draft.actorProposals)) throw new Error('actorProposals must be an array.');
      const proposalRefs = new Set();
      draft.actorProposals.forEach((proposal, index) => {
        const proposalRef = text(proposal?.ref);
        if (!plainObject(proposal)
          || Object.keys(proposal).some(key => !ACTOR_PROPOSAL_FIELDS.includes(key))
          || !proposalRef
          || !text(proposal.name)
          || proposal.participantKind !== 'individual'
          || proposal.sceneParticipant !== true
          || existingActorIds.has(proposalRef)
          || /^actor@\d+$/u.test(proposalRef)
          || proposalRefs.has(proposalRef)) {
          throw new Error(`Actor proposal ${index + 1} is invalid.`);
        }
        proposalRefs.add(proposalRef);
      });
    }
    const forbiddenResolutionClaims = list(brief.fixedResolution?.forbiddenNarrativeClaims)
      .map(text)
      .filter(Boolean);
    if (forbiddenResolutionClaims.some(claim => draft.blocks.some(block => (
      hasAffirmativeMatch(text(block?.text), new RegExp(escapePattern(claim), 'u'))
    )))) {
      throw codedValidationError('fixed-resolution-conflict', 'Narrative draft conflicts with fixedResolution.');
    }
    if (draft.blocks.some(block => claimsForbiddenOutcome(text(block?.text), brief))) {
      throw codedValidationError('fixed-resolution-conflict', 'Narrative draft claims an authoritative outcome that fixedResolution forbids.');
    }
    const fixedOutcome = text(brief.fixedResolution?.semantics?.outcome);
    if (['failure', 'critical-failure', 'diegetic-blocked'].includes(fixedOutcome)
      && draft.blocks.some(block => SUCCESS_CLAIM_PATTERN.test(text(block?.text)))) {
      throw codedValidationError('fixed-resolution-conflict', `Narrative draft contradicts fixedResolution outcome ${fixedOutcome}.`);
    }

    draft.blocks.forEach((block, index) => {
      if (!plainObject(block)) throw new Error(`Block ${index + 1} must be an object.`);
      const blockId = text(block.id);
      if (!blockId) throw new Error(`Block ${index + 1} has a missing ID.`);
      if (blockIds.has(blockId)) throw new Error(`Block ${blockId} has a missing or duplicate ID.`);
      blockIds.add(blockId);
      if (!BLOCK_TYPES.includes(block.type)) throw new Error(`Block ${blockId} has an invalid type.`);
      if (!text(block.text)) throw new Error(`Block ${blockId} has no text.`);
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
      } else {
        validateNarrativeSafety(block, draft, brief, knownCharacters);
      }
    });

    validateOpeningPlayerAgency(draft, brief);
    validateEvidenceMap(draft.evidence, blockIds, 'Narrative fact evidence');
    const requiredFactIds = new Set(list(brief.requiredFacts).map(fact => text(fact?.id)).filter(Boolean));
    Object.keys(draft.evidence).forEach(factId => {
      if (!requiredFactIds.has(factId)) throw new Error(`Narrative fact evidence uses unknown fact ${factId}.`);
    });
    if (options.requireCompleteEvidence === true) {
      list(brief.requiredFacts).forEach(fact => {
        const factId = text(fact?.id);
        const refs = draft.evidence[factId];
        if (!Array.isArray(refs) || !refs.length) throw new Error(`Required fact ${factId} has no evidence.`);
        const actorInstanceId = text(fact?.actorInstanceId);
        if (!actorInstanceId) return;
        if (!hasRequiredActorEvidence(draft, refs, actorInstanceId, charactersById)) throw new Error(`Required actor ${actorInstanceId} has no explicit narrative evidence.`);
      });
    }
    return draft;
  }

  function lintNarrativeDraft(draft, brief = {}) {
    const normalized = normalizeNarrativeDraftForValidation(draft, brief);
    const warnings = [...normalized.warnings];
    const errors = [];
    const errorCodes = [];
    if (plainObject(normalized.draft) && Array.isArray(normalized.draft.blocks)) {
      warnings.push(...softTextWarnings(normalized.draft, brief));
      try {
        warnings.push(...validateOpeningPlayerAgency(normalized.draft, brief));
      } catch {
        // Fatal player-agency errors are recorded by the hard validation pass below.
      }
      const knownCharacters = characters(brief);
      normalized.draft.blocks.forEach(block => {
        try {
          validateNarrativeLanguage(block, brief);
        } catch (error) {
          warnings.push({
            blockId: text(block?.id),
            kind: 'language-deviation',
            message: error.message
          });
        }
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
      warningCodes: [...new Set(warnings.map(warning => text(warning?.kind)).filter(Boolean))],
      authorityBlockedCodes: normalized.authorityBlockedCodes,
      normalizationActions: normalized.normalizationActions
    };
  }

  function validateNarrativeDraft(draft, brief = {}, options = {}) {
    const acceptancePolicy = text(options?.acceptancePolicy) || 'tolerant';
    if (!['strict', 'tolerant'].includes(acceptancePolicy)) {
      throw new Error(`Unknown narrative acceptance policy ${acceptancePolicy}.`);
    }
    if (acceptancePolicy === 'strict') {
      return validateNarrativeDraftHard(draft, brief, { requireCompleteEvidence: true });
    }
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
    CONTRACT_VERSION,
    PLAYER_AGENCY_CLASSES,
    normalizeAgencyClasses,
    validatedPlayerAgencyAuthority,
    OPENING_PLAYER_DIALOGUE_DECISIVE,
    OPENING_PLAYER_DIALOGUE_UNANSWERED,
    buildNarrativeDraftContract,
    lintNarrativeDraft,
    normalizeNarrativeDraftForValidation,
    validateNarrativeDraft
  });
});
