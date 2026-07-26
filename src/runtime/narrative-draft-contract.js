(function attachNarrativeDraftContract(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureNarrativeDraftContract = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createNarrativeDraftContract() {
  'use strict';

  const CONTRACT_VERSION = 1;
  const BLOCK_TYPES = Object.freeze(['narration', 'dialogue']);
  const CHARACTER_ACTION_KINDS = Object.freeze(['move', 'respond']);
  const HISTORY_REFERENCE_PATTERN = /(?:上次|以前|还记得|那件事|你又来了|曾经|last\s+time|remember\s+when|you(?:'|’)re\s+back)/iu;
  const MOVEMENT_PATTERN = /(?:\b(?:moves?|walks?|runs?|steps?|rises?|stands?|sits?|turns?|approaches?|leaves?|enters?)\b|走(?:向|到|进|出|开)?|跑(?:向|到|进|出|开)?|起身|站起|坐下|转身|靠近|离开|进入|上前|后退|移动)/iu;
  const RESPONSE_PATTERN = /(?:\b(?:responds?|reacts?|replies?|answers?|nods?|smiles?|laughs?|winces?)\b|回应|回答|应声|点头|摇头|微笑|笑了|皱眉|退缩)/iu;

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
        'Narration that explicitly describes an allowed character moving or responding must declare that action.',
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

  function validateImpliedCharacterActions(block, knownCharacters) {
    if (block.characterActions.length) return;
    const source = text(block.text);
    const namedCharacter = knownCharacters.some(character => {
      const names = [character.name, character.shortName, character.id, character.entityId]
        .map(text)
        .filter(value => value.length > 1);
      return names.some(name => source.includes(name));
    });
    const pronounCharacter = /(?:\b(?:he|she|they)\b|他|她)/iu.test(source);
    if (!namedCharacter && !pronounCharacter) return;
    if (MOVEMENT_PATTERN.test(source)) {
      throw new Error(`Narration block ${block.id} implies character movement but characterActions is empty.`);
    }
    if (RESPONSE_PATTERN.test(source)) {
      throw new Error(`Narration block ${block.id} implies a character response but characterActions is empty.`);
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

  function validateNarrativeDraft(draft, brief = {}) {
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
        validateImpliedCharacterActions(block, knownCharacters);
      }
    });

    const outputLanguage = text(brief.languageContext?.outputLanguage);
    if (/^zh(?:-|$)/i.test(outputLanguage)) {
      const literalPreserve = list(brief.languageContext?.literalPreserve).map(String);
      draft.blocks.forEach(block => {
        let candidate = block.text;
        literalPreserve.forEach(value => { candidate = candidate.split(value).join(''); });
        if (/[A-Za-z]+(?:[ \t]+[A-Za-z]+){4,}/u.test(candidate)) {
          throw new Error(`Block ${block.id} leaks an unlocalized source-language phrase.`);
        }
      });
    }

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

  return Object.freeze({
    BLOCK_TYPES,
    CHARACTER_ACTION_KINDS,
    CONTRACT_VERSION,
    buildNarrativeDraftContract,
    normalizeNarrativeDraftForValidation,
    validateNarrativeDraft
  });
});
