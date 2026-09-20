(function attachSessionRuntime(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./runtime/session-v2.js') : root?.TextAdventureSessionV2,
    typeof module === 'object' && module.exports ? require('./runtime/migration-runtime.js') : root?.TextAdventureMigration,
    typeof module === 'object' && module.exports ? require('./runtime/presentation-resolver.js') : root?.TextAdventurePresentationResolver
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureSession = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createSessionRuntime(sessionV2Runtime, migrationRuntime, presentationResolver) {
  'use strict';

  const SESSION_FORMAT = 'tas-session';
  const SESSION_VERSION = 1;
  const MAX_NARRATIVE_RECORDS = 80;
  let fallbackSessionIdentitySequence = 0;

  function text(value, fallback = '') {
    const normalized = String(value ?? '').trim();
    return normalized || fallback;
  }

  function list(value) {
    return Array.isArray(value) ? value.filter(entry => entry !== null && entry !== undefined) : [];
  }

  function copyValue(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }

  function createSessionId({
    cryptoApi = typeof globalThis === 'object' ? globalThis.crypto : null,
    now = () => Date.now()
  } = {}) {
    let uuid = '';
    try {
      uuid = typeof cryptoApi?.randomUUID === 'function'
        ? String(cryptoApi.randomUUID()).toLocaleLowerCase('en')
        : '';
    } catch {
      uuid = '';
    }
    if (/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(uuid)) {
      return `session-${uuid}`;
    }

    fallbackSessionIdentitySequence += 1;
    const timestamp = Math.max(0, Number(typeof now === 'function' ? now() : now) || 0).toString(36);
    let entropy = '';
    try {
      if (typeof cryptoApi?.getRandomValues === 'function') {
        const values = cryptoApi.getRandomValues(new Uint32Array(2));
        entropy = Array.from(values, value => Number(value).toString(16).padStart(8, '0')).join('');
      }
    } catch {
      entropy = '';
    }
    return ['session', timestamp, entropy, fallbackSessionIdentitySequence.toString(36)]
      .filter(Boolean)
      .join('-')
      .slice(0, 64)
      .replace(/-+$/g, '');
  }

  function remoteUrl(value) {
    const url = text(value);
    return /^https?:\/\//i.test(url) ? url : '';
  }

  function portraitAsset(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const key = text(value.key);
    const mimeType = text(value.mimeType).toLocaleLowerCase('en');
    if (key !== 'player-portrait' || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(mimeType)) return null;
    return { key, mimeType };
  }

  function clampPercent(value) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? Math.max(0, Math.min(100, numeric)) : null;
  }

  function imageFocus(value, fallback = '50% 35%') {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const x = clampPercent(value.x ?? value.left);
      const y = clampPercent(value.y ?? value.top);
      if (x !== null && y !== null) return `${x}% ${y}%`;
    }
    const candidate = text(value);
    if (!candidate) return fallback;
    if (/^(?:left|center|right)(?:\s+(?:top|center|bottom))?$/i.test(candidate)) return candidate.toLowerCase();
    const match = candidate.match(/^(\d{1,3}(?:\.\d+)?)%\s+(\d{1,3}(?:\.\d+)?)%$/);
    if (!match) return fallback;
    const x = clampPercent(match[1]);
    const y = clampPercent(match[2]);
    return `${x}% ${y}%`;
  }

  function copyTraits(value) {
    return list(value).map(trait => {
      if (typeof trait === 'string') return trait.trim();
      if (!trait || typeof trait !== 'object') return '';
      return text(trait.name || trait.displayName || trait.id);
    }).filter(Boolean);
  }

  function copyRulesEntries(value, kind) {
    return list(value).map((entry, index) => {
      if (typeof entry === 'string') {
        const name = text(entry);
        return name ? { id: `${kind}:${name}`, name } : null;
      }
      if (!entry || typeof entry !== 'object') return null;
      const name = text(entry.name || entry.displayName || entry.id);
      if (!name) return null;
      return {
        ...copyValue(entry),
        id: text(entry.id, `${kind}:${name || index + 1}`),
        name
      };
    }).filter(Boolean);
  }

  function normalizeProgression(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (!['level', 'xp', 'nextLevelXp'].every(key => Object.hasOwn(value, key) && Number.isFinite(Number(value[key])))) return null;
    return { ...copyValue(value), level: Number(value.level), xp: Number(value.xp), nextLevelXp: Number(value.nextLevelXp) };
  }

  function inventoryToken(value) {
    return [...text(value, 'unknown')]
      .map(character => character.codePointAt(0).toString(16).padStart(6, '0'))
      .join('-');
  }

  function commonInventoryValue(entries, variants, key) {
    const direct = entries.map(entry => entry?.[key]).filter(value => value !== undefined && value !== null && value !== '');
    const candidates = direct.length ? direct : variants.map(entry => entry?.[key]).filter(value => value !== undefined && value !== null && value !== '');
    if (!candidates.length) return undefined;
    const serialized = [...new Set(candidates.map(value => JSON.stringify(value)))];
    return serialized.length === 1 ? copyValue(candidates[0]) : undefined;
  }

  function materializePlayerV2(character = {}, { timestamp } = {}) {
    const warnings = [];
    const inventorySource = Array.isArray(character.inventory) ? character.inventory : list(character.items);
    const groups = new Map();
    inventorySource.forEach((entry, index) => {
      if (!entry || typeof entry !== 'object') return;
      const itemTemplateId = text(entry.itemTemplateId || entry.entityId || entry.id);
      const name = text(entry.name);
      const quantity = Number(entry.quantity);
      if (!itemTemplateId || !name || !Number.isInteger(quantity) || quantity <= 0) {
        warnings.push({ code: 'initial-inventory-entry-invalid', index, itemTemplateId: itemTemplateId || null });
        return;
      }
      const group = groups.get(itemTemplateId) || { entries: [], quantity: 0, aliases: new Set() };
      group.entries.push(copyValue(entry));
      group.quantity += quantity;
      [entry.stackId, entry.itemTemplateId, entry.entityId, entry.id, itemTemplateId].map(value => text(value)).filter(Boolean).forEach(value => group.aliases.add(value));
      groups.set(itemTemplateId, group);
    });
    const aliases = new Map();
    const metadataKeys = ['description', 'category', 'level', 'rank', 'quality', 'rarity', 'qualityKey', 'qualityIndex', 'qualityCount', 'qualityColor', 'effects', 'bonuses', 'armor', 'damage', 'slot', 'source', 'provenance'];
    const inventory = [...groups.entries()].map(([itemTemplateId, group]) => {
      const stackId = `stack:${inventoryToken(itemTemplateId)}`;
      const variants = group.entries.flatMap(entry => Array.isArray(entry.legacyVariants) && entry.legacyVariants.length
        ? entry.legacyVariants.map(copyValue)
        : [copyValue(entry)]);
      const sourceRefs = [...new Set(group.entries.flatMap(entry => [
        ...list(entry.sourceRefs),
        ...list(entry.data?.sourceRefs),
        ...list(entry.provenance?.sourceRefs),
        ...list(entry.legacyVariants).flatMap(variant => list(variant?.sourceRefs))
      ]).map(value => text(value)).filter(Boolean))];
      const data = { legacyVariants: variants };
      metadataKeys.forEach(key => {
        const value = commonInventoryValue(group.entries, variants, key);
        if (value !== undefined) data[key] = value;
      });
      if (sourceRefs.length) data.sourceRefs = sourceRefs;
      group.aliases.add(stackId);
      group.aliases.forEach(value => aliases.set(value, stackId));
      return { stackId, itemTemplateId, name: text(group.entries[0]?.name), quantity: group.quantity, data };
    });
    const explicitEquipment = [
      ...list(character.equipment),
      ...inventorySource.filter(entry => entry?.equipped === true)
    ];
    const equipped = new Set();
    const equipment = explicitEquipment.map(entry => {
      const references = [entry?.stackId, entry?.itemTemplateId, entry?.entityId, entry?.id].map(value => text(value)).filter(Boolean);
      const stackId = references.map(reference => aliases.get(reference)).find(Boolean);
      if (!stackId) {
        warnings.push({ code: 'initial-equipment-unresolved', reference: references[0] || null, supportedReferenceFields: ['stackId', 'itemTemplateId', 'entityId', 'id'] });
        return null;
      }
      if (equipped.has(stackId)) return null;
      equipped.add(stackId);
      return {
        stackId,
        slotId: entry?.slotId == null ? null : text(entry.slotId),
        equippedAt: text(entry?.equippedAt, text(timestamp))
      };
    }).filter(Boolean);
    const player = {
      id: text(character.id, 'player'),
      ...(text(character.templateId) ? { templateId: text(character.templateId) } : {}),
      ...(text(character.replacesNpcId || character.replacesNpc) ? { replacesNpcId: text(character.replacesNpcId || character.replacesNpc) } : {}),
      name: text(character.name, 'Player'),
      ...Object.fromEntries(['gender', 'pronouns', 'archetypeId', 'archetypeName', 'archetype', 'background', 'goal', 'portraitUrl', 'portraitFocus']
        .filter(key => text(character[key]))
        .map(key => [key, text(character[key])])),
      ...(portraitAsset(character.portraitAsset) ? { portraitAsset: portraitAsset(character.portraitAsset) } : {}),
      ...(character.creation ? { creation: copyValue(character.creation) } : {}),
      hardFacts: copyHardFacts(character.hardFacts),
      capabilities: {
        canMove: typeof character.capabilities?.canMove === 'boolean' ? character.capabilities.canMove : null,
        canSpeak: typeof character.capabilities?.canSpeak === 'boolean' ? character.capabilities.canSpeak : null,
        canRespond: typeof character.capabilities?.canRespond === 'boolean' ? character.capabilities.canRespond : null
      },
      traits: copyRulesEntries(character.traitEntries || character.traits, 'trait'),
      progression: normalizeProgression(character.progression),
      attributes: copyRulesEntries(character.attributes, 'attribute'),
      resources: copyRulesEntries(character.resources, 'resource'),
      statuses: list(character.statuses)
        .filter(status => status && typeof status === 'object' && text(status.id) && text(status.name) && text(status.source))
        .map(copyValue),
      skills: copyRulesEntries(character.skills, 'skill'),
      abilities: copyRulesEntries(character.abilities, 'ability'),
      inventory,
      equipment
    };
    return { player, warnings };
  }

  function copyHardFacts(value, fallback = '') {
    const entries = Array.isArray(value) ? list(value) : (value === null || value === undefined ? [] : [value]);
    const facts = entries.map(entry => {
      if (typeof entry === 'string') return text(entry);
      if (!entry || typeof entry !== 'object') return '';
      return text(entry.fact || entry.text || entry.summary || entry.description);
    });
    if (text(fallback)) facts.push(text(fallback));
    return [...new Set(facts.filter(Boolean))].slice(0, 12);
  }

  function explicitCapability(raw, key, aliases = []) {
    const sources = [raw?.capabilities, raw];
    for (const source of sources) {
      if (!source || typeof source !== 'object') continue;
      for (const candidate of [key, ...aliases]) {
        if (typeof source[candidate] === 'boolean') return source[candidate];
      }
    }
    return null;
  }

  function inferRestrictedCapability(facts, chineseTerms, englishTerms) {
    const source = list(facts).join('\n');
    if (!source) return null;
    const chinese = new RegExp(`(?:无法|不能|不可|无力|失去能力)[^。！？!?\\n]{0,28}(?:${chineseTerms.join('|')})`, 'u');
    const english = new RegExp(`\\b(?:cannot|can't|unable to|incapable of)[^.!?\\n]{0,48}\\b(?:${englishTerms.join('|')})\\b`, 'i');
    return chinese.test(source) || english.test(source) ? false : null;
  }

  function normalizeCharacterCapabilities(raw, hardFacts) {
    const canMove = explicitCapability(raw, 'canMove', ['move', 'movement']);
    const canSpeak = explicitCapability(raw, 'canSpeak', ['speak', 'speech']);
    const canRespond = explicitCapability(raw, 'canRespond', ['respond', 'response']);
    return {
      canMove: canMove ?? inferRestrictedCapability(hardFacts,
        ['移动', '行动', '动弹', '起身', '行走', '自主运动'],
        ['move', 'walk', 'act', 'stand', 'rise', 'turn']),
      canSpeak: canSpeak ?? inferRestrictedCapability(hardFacts,
        ['说话', '发声', '开口', '讲话', '言语交流'],
        ['speak', 'talk', 'utter', 'vocalize', 'communicate']),
      canRespond: canRespond ?? inferRestrictedCapability(hardFacts,
        ['回应', '响应', '作出反应', '交流', '沟通'],
        ['respond', 'react', 'answer', 'communicate'])
    };
  }

  function normalizeCharacter(raw = {}, fallbackId = 'player') {
    const id = text(raw.id, fallbackId);
    const name = text(raw.name || raw.displayName, 'Traveler');
    const background = text(raw.background || raw.description || raw.summary);
    const hardFacts = copyHardFacts(raw.hardFacts || raw.knownFacts || raw.facts, background);
    const suppliedGender = text(raw.gender);
    const suppliedPronouns = text(raw.pronouns);
    const legacyGender = !suppliedGender && /^(?:female|male|non-?binary)$/i.test(suppliedPronouns)
      ? suppliedPronouns
      : '';
    return {
      id,
      entityId: text(raw.entityId || raw.replacesNpcId || raw.replacesNpc),
      templateId: text(raw.templateId),
      replacesNpcId: text(raw.replacesNpcId || raw.replacesNpc || raw.entityId),
      name,
      gender: suppliedGender || legacyGender,
      pronouns: legacyGender ? '' : suppliedPronouns,
      archetypeId: text(raw.archetypeId),
      archetypeName: text(raw.archetypeName || raw.role || raw.type),
      background,
      hardFacts,
      capabilities: normalizeCharacterCapabilities(raw, hardFacts),
      goal: text(raw.goal),
      traits: copyTraits(raw.traits),
      traitEntries: copyRulesEntries(raw.traitEntries || raw.traits, 'trait'),
      progression: normalizeProgression(raw.progression),
      attributes: copyRulesEntries(raw.attributes, 'attribute'),
      resources: copyRulesEntries(raw.resources, 'resource'),
      statuses: list(raw.statuses).map(status => text(status)).filter(Boolean),
      skills: copyRulesEntries(raw.skills, 'skill'),
      abilities: copyRulesEntries(raw.abilities, 'ability'),
      items: copyRulesEntries(raw.items || raw.gear, 'item'),
      portraitUrl: remoteUrl(raw.portraitUrl),
      portraitFocus: imageFocus(raw.portraitFocus || raw.objectPosition),
      ...(portraitAsset(raw.portraitAsset) ? { portraitAsset: portraitAsset(raw.portraitAsset) } : {}),
      color: text(raw.color, '#d9a657')
    };
  }

  function normalizeSceneCharacter(raw = {}) {
    const id = text(raw.id || raw.entityId);
    const name = text(raw.name || raw.displayName);
    if (!id || !name) return null;
    const maxHealth = Number(raw.vitals?.max ?? raw.hpMax);
    const currentHealth = Number(raw.vitals?.current ?? raw.hpCurrent);
    const summary = text(raw.summary || raw.description || raw.publicSummary);
    const hardFacts = copyHardFacts(raw.hardFacts || raw.knownFacts || raw.facts, summary);
    const mechanics = {
      ...(raw.attributes === undefined ? {} : { attributes: copyRulesEntries(raw.attributes, 'attribute') }),
      ...(raw.skills === undefined ? {} : { skills: copyRulesEntries(raw.skills, 'skill') }),
      ...(raw.abilities === undefined ? {} : { abilities: copyRulesEntries(raw.abilities, 'ability') })
    };
    return {
      id,
      entityId: text(raw.entityId, id),
      kind: text(raw.kind, 'npc'),
      name,
      summary,
      hardFacts,
      capabilities: normalizeCharacterCapabilities(raw, hardFacts),
      resources: copyRulesEntries(raw.resources, 'resource'),
      ...mechanics,
      role: text(raw.role || raw.type),
      currentDesire: text(raw.currentDesire || raw.desire),
      speechGuidance: text(raw.speechGuidance),
      personality: list(raw.personality).map(entry => copyValue(entry)),
      relationships: raw.relationships && typeof raw.relationships === 'object' && !Array.isArray(raw.relationships) ? copyValue(raw.relationships) : {},
      knowledge: copyHardFacts(raw.knowledge),
      gmSummary: text(raw.gmSummary),
      gender: text(raw.gender),
      portraitUrl: remoteUrl(raw.portraitUrl),
      portraitFocus: imageFocus(raw.portraitFocus || raw.objectPosition),
      color: text(raw.color, '#65c7bd'),
      vitals: Number.isFinite(maxHealth) && maxHealth > 0 ? {
        current: Number.isFinite(currentHealth) ? Math.max(0, Math.min(maxHealth, currentHealth)) : maxHealth,
        max: maxHealth
      } : null,
      source: text(raw.source, 'world-package')
    };
  }

  function uniqueCharacters(value, player) {
    const seen = new Set([player?.id, player?.entityId].filter(Boolean));
    return list(value).map(normalizeSceneCharacter).filter(character => {
      if (!character || seen.has(character.id)) return false;
      seen.add(character.id);
      return true;
    });
  }

  function normalizeExit(raw, locationName) {
    if (typeof raw === 'string') {
      const name = text(raw);
      return name ? { id: `area:${locationName}::${name}`, name, summary: '' } : null;
    }
    const id = text(raw?.id || raw?.areaId);
    const name = text(raw?.name || raw?.displayName);
    return id && name ? { id, name, summary: text(raw?.summary || raw?.description || raw?.publicSummary) } : null;
  }

  function normalizeArea(raw = {}, locationName = '') {
    const name = text(raw.name || raw.displayName);
    const id = text(raw.id || raw.areaId, name ? `area:${locationName}::${name}` : '');
    if (!id || !name) return null;
    const visual = presentationResolver?.worldVisual(raw, { kind: 'area' }) || {};
    return {
      id,
      name,
      summary: text(raw.summary || raw.description || raw.publicSummary),
      exits: list(raw.exits || raw.paths).map(entry => normalizeExit(entry, locationName)).filter(Boolean),
      sceneCharacters: uniqueCharacters(raw.sceneCharacters || raw.characters),
      imageUrl: remoteUrl(visual.url),
      imageFocus: imageFocus(visual.focus, '50% 50%'),
      ...(raw.x !== null && raw.x !== undefined && text(raw.x) && Number.isFinite(Number(raw.x)) ? { x: Number(raw.x) } : {}),
      ...(raw.y !== null && raw.y !== undefined && text(raw.y) && Number.isFinite(Number(raw.y)) ? { y: Number(raw.y) } : {}),
      source: text(raw.source, 'session')
    };
  }

  function normalizeLocation(raw = {}, storyStart = {}) {
    const oldName = list(storyStart.locationNames)[0] || storyStart.name;
    const legacyLocationId = list(storyStart.locationNames)[0] ? `location:${list(storyStart.locationNames)[0]}` : '';
    const fallbackId = text(storyStart.startLocationId, text(list(storyStart.locationImages)[0]?.id, legacyLocationId));
    const explicitId = text(raw.id || raw.locationId || fallbackId);
    const name = text(raw.name || raw.displayName, explicitId ? text(oldName, 'Unknown location') : '');
    const id = text(raw.id || raw.locationId, fallbackId);
    const candidate = list(storyStart.locations).find(entry => (typeof entry === 'string' ? entry : entry?.id) === id) || (list(storyStart.locations).length === 1 ? list(storyStart.locations)[0] : {});
    const candidateAreaName = typeof candidate === 'object' ? candidate.areaName || candidate.currentArea : '';
    const areaName = id ? text(raw.areaName || raw.currentArea || candidateAreaName, list(storyStart.locations).length === 1 || list(storyStart.locationNames).length > 0 ? text(list(storyStart.locationAreaNames)[0]) : '') : '';
    const areaId = text(raw.areaId, areaName ? `area:${name}::${areaName}` : '');
    const image = raw.image || list(storyStart.locationImages)[0] || {};
    const visual = presentationResolver?.worldVisual(raw, { kind: 'location' }) || {};
    const exits = list(raw.exits || raw.paths).map(entry => normalizeExit(entry, name)).filter(Boolean);
    const areas = list(raw.areas || raw.scenes).map(entry => normalizeArea(entry, name)).filter(Boolean);
    const currentAreaIndex = areas.findIndex(entry => entry.id === areaId);
    if (areaId && areaName && currentAreaIndex < 0) {
      areas.unshift(normalizeArea({
        id: areaId,
        name: areaName,
        summary: raw.summary || raw.description,
        exits,
        sceneCharacters: raw.sceneCharacters,
        source: raw.source || 'world-package'
      }, name));
    } else if (currentAreaIndex >= 0) {
      const currentArea = areas[currentAreaIndex];
      areas[currentAreaIndex] = {
        ...currentArea,
        summary: currentArea.summary || text(raw.summary || raw.description),
        exits: currentArea.exits.length ? currentArea.exits : exits,
        sceneCharacters: currentArea.sceneCharacters.length
          ? currentArea.sceneCharacters
          : uniqueCharacters(raw.sceneCharacters)
      };
    }
    const currentArea = areas.find(entry => entry.id === areaId);
    return {
      id,
      name,
      region: text(raw.region),
      realm: text(raw.realm),
      x: Number.isFinite(Number(raw.x)) ? Number(raw.x) : null,
      y: Number.isFinite(Number(raw.y)) ? Number(raw.y) : null,
      radius: Number.isFinite(Number(raw.radius)) ? Number(raw.radius) : null,
      areaId,
      areaName,
      summary: text(raw.summary || raw.description),
      imageUrl: remoteUrl(visual.url || image.url),
      imageFocus: imageFocus(visual.focus || image.focus, '50% 50%'),
      exits: currentArea?.exits?.length ? currentArea.exits : exits,
      areas
    };
  }

  function normalizeWorldMapLocation(raw = {}) {
    const id = text(raw.id || raw.locationId);
    const name = text(raw.name || raw.displayName);
    if (!id || !name) return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    const visual = presentationResolver?.worldVisual(raw, { kind: 'location' }) || {};
    return {
      id,
      name,
      summary: text(raw.summary || raw.description || raw.publicSummary),
      region: text(raw.region),
      realm: text(raw.realm),
      x: Number.isFinite(x) ? x : null,
      y: Number.isFinite(y) ? y : null,
      radius: Number.isFinite(Number(raw.radius)) ? Number(raw.radius) : null,
      visibility: text(raw.visibility, 'known'),
      known: raw.known === undefined ? text(raw.visibility, 'known') === 'known' : raw.known === true,
      imageUrl: remoteUrl(visual.url || raw.imageUrl),
      imageFocus: imageFocus(visual.focus || raw.imageFocus || raw.objectPosition, '50% 50%'),
      areas: list(raw.areas).map(area => {
        const visual = presentationResolver?.worldVisual(area, { kind: 'area' }) || {};
        return {
          id: text(area?.id),
          name: text(area?.name || area?.id),
          summary: text(area?.summary || area?.description || area?.publicSummary),
          imageUrl: remoteUrl(visual.url || area?.imageUrl),
          imageFocus: imageFocus(visual.focus || area?.imageFocus || area?.objectPosition, '50% 50%'),
          exits: list(area?.exits).map(exit => ({
            id: text(exit?.id),
            name: text(exit?.name || exit?.id),
            summary: text(exit?.summary || exit?.description)
          })).filter(exit => exit.id)
        };
      }).filter(area => area.id)
    };
  }

  function normalizeWorldMapRegion(raw = {}) {
    const id = text(raw.id || raw.regionId);
    const name = text(raw.name || raw.displayName);
    if (!id || !name) return null;
    const x = Number(raw.x);
    const y = Number(raw.y);
    const visual = presentationResolver?.worldVisual(raw, { kind: 'region' }) || {};
    return {
      id,
      name,
      summary: text(raw.summary || raw.description || raw.publicSummary),
      realm: text(raw.realm),
      x: Number.isFinite(x) ? x : null,
      y: Number.isFinite(y) ? y : null,
      visibility: text(raw.visibility, 'known'),
      known: raw.known === undefined ? text(raw.visibility, 'known') === 'known' : raw.known === true,
      imageUrl: remoteUrl(visual.url || raw.imageUrl),
      imageFocus: imageFocus(visual.focus || raw.imageFocus || raw.objectPosition, '50% 50%')
    };
  }

  function normalizeWorld(raw = {}) {
    const manifest = raw.manifest || {};
    return {
      key: text(raw.key || raw.packageKey || raw.id),
      id: text(raw.id || manifest.id || raw.key),
      title: text(raw.title || manifest.title || raw.id || raw.key, 'Untitled world'),
      version: text(raw.version || raw.worldVersion || manifest.worldVersion),
      hash: text(raw.hash || raw.sourceHash || manifest.source?.canonicalSha256 || manifest.source?.byteSha256),
      packageFormatVersion: raw.packageFormatVersion ?? manifest.packageFormatVersion ?? null,
      language: text(raw.language || manifest.language, 'und'),
      sourceLanguage: text(raw.sourceLanguage || raw.language || manifest.language, 'und'),
      coverUrl: remoteUrl(raw.coverUrl || raw.cover),
      sourceFormat: text(raw.sourceFormat || manifest.source?.format),
      ...(raw.itemSettings && typeof raw.itemSettings === 'object' && !Array.isArray(raw.itemSettings)
        ? { itemSettings: copyValue(raw.itemSettings) }
        : {}),
      aiTaskRegistry: list(raw.aiTaskRegistry?.tasks || raw.aiTaskRegistry)
        .filter(task => task && typeof task === 'object' && !Array.isArray(task))
        .map(task => copyValue(task)),
      narrativePolicies: list(raw.narrativePolicies).filter(policy => policy && typeof policy === 'object').map(policy => copyValue(policy)),
      triggers: list(raw.triggers).filter(trigger => trigger && typeof trigger === 'object').map(trigger => copyValue(trigger)),
      questTemplates: raw.questTemplates && typeof raw.questTemplates === 'object' && !Array.isArray(raw.questTemplates) ? copyValue(raw.questTemplates) : {},
      narrativeEventTemplates: raw.narrativeEventTemplates && typeof raw.narrativeEventTemplates === 'object' && !Array.isArray(raw.narrativeEventTemplates) ? copyValue(raw.narrativeEventTemplates) : {},
      localization: raw.localization && typeof raw.localization === 'object' && !Array.isArray(raw.localization) ? copyValue(raw.localization) : {},
      narrativePrompts: {
        initialStart: text(raw.narrativePrompts?.initialStart),
        narratorStyle: text(raw.narrativePrompts?.narratorStyle)
      },
      map: {
        coordinateBasis: (() => {
          const basis = raw.worldMap?.coordinateBasis || raw.map?.coordinateBasis || {};
          const regionSize = Number(basis.regionSize);
          if (!Number.isFinite(regionSize) || regionSize <= 0) return null;
          return {
            regionSize,
            min: Number.isFinite(Number(basis.min)) ? Number(basis.min) : -regionSize / 2,
            max: Number.isFinite(Number(basis.max)) ? Number(basis.max) : regionSize / 2,
            positiveY: text(basis.positiveY, 'north')
          };
        })(),
        realms: list(raw.worldMap?.realms || raw.map?.realms)
          .map(entry => ({
            id: text(entry?.id || entry?.realmId),
            name: text(entry?.name || entry?.displayName),
            summary: text(entry?.summary || entry?.description || entry?.publicSummary),
            visibility: text(entry?.visibility, 'known'),
            known: entry?.known === undefined ? text(entry?.visibility, 'known') === 'known' : entry.known === true
          }))
          .filter(entry => entry.id && entry.name),
        regions: list(raw.worldMap?.regions || raw.map?.regions)
          .map(normalizeWorldMapRegion)
          .filter(Boolean),
        locations: list(raw.worldMap?.locations || raw.map?.locations)
          .map(normalizeWorldMapLocation)
          .filter(Boolean)
      }
    };
  }

  function normalizeStoryStart(raw = {}) {
    return {
      id: text(raw.id),
      name: text(raw.name, 'Story opening'),
      description: text(raw.description || raw.summary),
      openingPrompt: text(raw.openingPrompt || raw.storyStart),
      firstQuestContext: text(raw.firstQuestContext || raw.firstQuest),
      ...(Array.isArray(raw.locations) ? { locations: copyValue(raw.locations) } : {}),
      ...(Array.isArray(raw.locationAreas) ? { locationAreas: copyValue(raw.locationAreas) } : {}),
      ...(text(raw.startLocationId) ? { startLocationId: text(raw.startLocationId) } : {}),
      ...(text(raw.startAreaId) ? { startAreaId: text(raw.startAreaId) } : {})
    };
  }

  function createSession({ id, now, source = 'created', world, character, storyStart } = {}) {
    const timestamp = text(now, new Date().toISOString());
    const player = normalizeCharacter(character);
    const opening = normalizeStoryStart(storyStart);
    const locationCandidate = storyStart?.currentLocation || list(storyStart?.locations)[0] || (text(storyStart?.startLocationId) ? { id: storyStart.startLocationId, areaId: storyStart.startAreaId } : {});
    const currentLocation = normalizeLocation(locationCandidate, storyStart);
    const personalGoal = text(player.goal);
    return {
      format: SESSION_FORMAT,
      formatVersion: SESSION_VERSION,
      id: text(id, `session-${Date.now().toString(36)}`),
      source: text(source, 'created'),
      createdAt: timestamp,
      updatedAt: timestamp,
      world: normalizeWorld(world),
      player,
      storyStart: opening,
      currentLocation,
      scene: {
        characterIds: [],
        characters: []
      },
      turn: 0,
      gm: {
        contractVersion: 1,
        revision: 0,
        lastTransactionId: '',
        records: []
      },
      narrative: { tail: '', records: [] },
      objective: personalGoal ? {
        id: `personal-goal:${player.id}`,
        title: personalGoal,
        currentStep: personalGoal,
        status: 'active',
        source: 'character'
      } : null,
      overlays: { world: {}, session: {} }
    };
  }

  function isLegacyPreparedOpeningFallback(record) {
    if (record.kind !== 'opening') return false;
    return /(?:Describe the first thing you want to do\.|请描述你准备做的第一件事。)\s*$/.test(record.text);
  }

  function normalizeNarrative(raw = {}) {
    const mappedRecords = list(raw.narrative?.records || raw.history).map((record, index) => ({
      id: text(record.id, `record-${index + 1}`),
      turn: Number.isFinite(Number(record.turn)) ? Number(record.turn) : index,
      kind: text(record.kind, record.action ? 'turn' : 'opening'),
      action: text(record.action),
      text: text(record.text || record.narrative),
      blocks: list(record.blocks),
      settlements: list(record.settlements)
        .filter(settlement => settlement && typeof settlement === 'object')
        .map(settlement => ({ ...settlement })),
      createdAt: text(record.createdAt)
    }));
    const records = mappedRecords.filter(record => !isLegacyPreparedOpeningFallback(record)).slice(-MAX_NARRATIVE_RECORDS);
    const removedLegacyOpening = records.length !== mappedRecords.length;
    return {
      tail: removedLegacyOpening
        ? text(records.at(-1)?.text)
        : text(raw.narrative?.tail || raw.narrativeTail || records.at(-1)?.text),
      records
    };
  }

  function normalizeSession(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (sessionV2Runtime?.isSessionV2?.(raw)) return sessionV2Runtime.normalizeSessionV2(raw);
    const sceneCharacters = list(raw.scene?.characters).filter(character => {
      const source = text(character?.source, 'world-package');
      return !['world-package', 'story-start', 'current-area'].includes(source);
    });
    const storedLocation = raw.currentLocation && typeof raw.currentLocation === 'object'
      ? {
          ...raw.currentLocation,
          areas: list(raw.currentLocation.areas).map(area => ({
            ...area,
            sceneCharacters: list(area?.sceneCharacters).filter(character => {
              const source = text(character?.source, 'world-package');
              return !['world-package', 'story-start', 'current-area'].includes(source);
            })
          }))
        }
      : raw.currentLocation;
    const seed = createSession({
      id: raw.id,
      now: raw.createdAt,
      source: raw.source,
      world: raw.world,
      character: raw.player || raw.character,
      storyStart: {
        ...(raw.storyStart || {}),
        currentLocation: storedLocation,
        sceneCharacters
      }
    });
    const committedSceneCharacters = uniqueCharacters(sceneCharacters, seed.player);
    seed.scene = {
      characterIds: committedSceneCharacters.map(character => character.id),
      characters: committedSceneCharacters
    };
    seed.createdAt = text(raw.createdAt, seed.createdAt);
    seed.updatedAt = text(raw.updatedAt, seed.createdAt);
    seed.turn = Math.max(0, Number.isFinite(Number(raw.turn)) ? Number(raw.turn) : 0);
    seed.gm = {
      contractVersion: Math.max(1, Number(raw.gm?.contractVersion) || 1),
      revision: Math.max(0, Number(raw.gm?.revision) || 0),
      lastTransactionId: text(raw.gm?.lastTransactionId),
      records: list(raw.gm?.records)
        .filter(record => record && typeof record === 'object')
        .slice(-MAX_NARRATIVE_RECORDS)
        .map(record => ({ ...record }))
    };
    seed.narrative = normalizeNarrative(raw);
    if (Object.prototype.hasOwnProperty.call(raw, 'objective')) {
      seed.objective = raw.objective && typeof raw.objective === 'object'
        ? {
            id: text(raw.objective.id, `objective:${seed.id}`),
            title: text(raw.objective.title || raw.objective.currentStep),
            currentStep: text(raw.objective.currentStep || raw.objective.title),
            status: text(raw.objective.status, 'active'),
            source: text(raw.objective.source, 'session')
          }
        : null;
    }
    seed.overlays = {
      world: raw.overlays?.world && typeof raw.overlays.world === 'object' ? raw.overlays.world : {},
      session: raw.overlays?.session && typeof raw.overlays.session === 'object' ? raw.overlays.session : {}
    };
    return seed;
  }

  function validateSession(session) {
    if (sessionV2Runtime?.isSessionV2?.(session)) {
      const result = sessionV2Runtime.validateSessionV2(session);
      return result.ok ? [] : result.errors.map(error => `${error.path}: ${error.message}`);
    }
    const errors = [];
    if (!session || typeof session !== 'object') return ['Session is missing.'];
    if (session.format !== SESSION_FORMAT) errors.push('Session format is invalid.');
    if (session.formatVersion !== SESSION_VERSION) errors.push('Session format version is unsupported.');
    if (!text(session.id)) errors.push('Session ID is missing.');
    if (!text(session.world?.id)) errors.push('World ID is missing.');
    if (!text(session.world?.version)) errors.push('World version is missing.');
    if (!text(session.world?.hash)) errors.push('World hash is missing.');
    if (!text(session.player?.id) || !text(session.player?.name)) errors.push('Player character is incomplete.');
    if (!text(session.storyStart?.id)) errors.push('Story start ID is missing.');
    if (!text(session.currentLocation?.id)) errors.push('Current location ID is missing.');
    const sceneCharacters = list(session.scene?.characters);
    const sceneIds = sceneCharacters.map(character => text(character?.id)).filter(Boolean);
    if (new Set(sceneIds).size !== sceneIds.length) errors.push('Scene character IDs must be unique.');
    const playerIds = new Set([session.player?.id, session.player?.entityId].filter(Boolean));
    if (sceneCharacters.some(character => playerIds.has(character?.id) || playerIds.has(character?.entityId))) {
      errors.push('Player cannot be duplicated in scene characters.');
    }
    return errors;
  }

  function snapshot(session) {
    return JSON.parse(JSON.stringify(session));
  }

  function replaceSession(session, candidate) {
    if (!session || !candidate) throw new Error('A target session and replacement candidate are required.');
    const replacement = snapshot(candidate);
    Object.keys(session).forEach(key => { delete session[key]; });
    Object.assign(session, replacement);
    return session;
  }

  function hydrationVisibleState(session) {
    return {
      world: session?.world || null,
      player: session?.player || null,
      currentLocation: session?.currentLocation || null,
      scene: session?.scene || null
    };
  }

  function prepareHydratedSession(session, worldDetails = {}, { now } = {}) {
    if (!session) throw new Error('A session is required for hydration.');
    if (sessionV2Runtime?.isSessionV2?.(session)) {
      return { base: { revision: session.revision, turn: list(session.narrative?.records).reduce((value, record) => Math.max(value, Number(record.turn) || 0), 0), updatedAt: text(session.updatedAt) }, candidate: snapshot(session), changed: false };
    }
    const base = {
      revision: Math.max(0, Number(session.gm?.revision) || 0),
      turn: Math.max(0, Number(session.turn) || 0),
      updatedAt: text(session.updatedAt)
    };
    const before = JSON.stringify(hydrationVisibleState(session));
    const candidate = snapshot(session);
    hydrateSession(candidate, worldDetails);
    const changed = JSON.stringify(hydrationVisibleState(candidate)) !== before;
    if (changed) {
      candidate.gm = {
        ...candidate.gm,
        revision: base.revision + 1
      };
      candidate.updatedAt = text(now, new Date().toISOString());
    }
    return { base, candidate, changed };
  }

  function applyHydratedSession(session, prepared) {
    if (!session || !prepared?.candidate || !prepared.base) throw new Error('A prepared hydration candidate is required.');
    const currentRevision = Math.max(0, Number(session.gm?.revision) || 0);
    const currentTurn = Math.max(0, Number(session.turn) || 0);
    if (currentRevision !== prepared.base.revision
      || currentTurn !== prepared.base.turn
      || text(session.updatedAt) !== prepared.base.updatedAt) {
      throw new Error('The session changed while hydration was being prepared.');
    }
    if (!prepared.changed) return session;
    return replaceSession(session, prepared.candidate);
  }

  function mergeLocationAreas(packageAreas, sessionAreas) {
    const merged = new Map(list(packageAreas).map(area => [area.id, area]));
    for (const area of list(sessionAreas)) {
      if (!area?.id) continue;
      if (area.source === 'world-package' && merged.has(area.id)) continue;
      merged.set(area.id, area);
    }
    return [...merged.values()];
  }

  function activeLocationArea(session) {
    return list(session?.currentLocation?.areas)
      .find(area => area.id === session.currentLocation.areaId) || null;
  }

  function hydrateSession(session, worldDetails = {}) {
    if (!session?.player) return session;
    if (sessionV2Runtime?.isSessionV2?.(session)) return session;
    const refreshedWorld = normalizeWorld(worldDetails);
    if (refreshedWorld.id && refreshedWorld.id === session.world.id) {
      session.world = {
        ...session.world,
        ...refreshedWorld,
        key: refreshedWorld.key || session.world.key,
        coverUrl: refreshedWorld.coverUrl || session.world.coverUrl,
        narrativePrompts: {
          initialStart: refreshedWorld.narrativePrompts.initialStart || session.world.narrativePrompts?.initialStart || '',
          narratorStyle: refreshedWorld.narrativePrompts.narratorStyle || session.world.narrativePrompts?.narratorStyle || ''
        },
        aiTaskRegistry: refreshedWorld.aiTaskRegistry.length ? refreshedWorld.aiTaskRegistry : session.world.aiTaskRegistry || [],
        map: refreshedWorld.map.locations.length ? refreshedWorld.map : session.world.map
      };
    }
    const premades = list(worldDetails.premadeCharacters);
    const premade = premades.find(character => character.id === session.player.id)
      || premades.find(character => character.replacesNpc && character.replacesNpc === session.player.entityId)
      || premades.find(character => text(character.name).toLocaleLowerCase('en') === session.player.name.toLocaleLowerCase('en'));
    if (premade) {
      const current = session.player;
      session.player = normalizeCharacter({
        ...premade,
        ...current,
        gender: current.gender || premade.gender,
        pronouns: current.pronouns,
        traitEntries: premade.traitEntries?.length ? premade.traitEntries : current.traitEntries,
        progression: current.progression || premade.progression,
        attributes: current.attributes?.length ? current.attributes : premade.attributes,
        resources: current.resources?.length ? current.resources : premade.resources,
        skills: current.skills?.length ? current.skills : premade.skills,
        abilities: current.abilities?.length ? current.abilities : premade.abilities,
        items: current.items?.length ? current.items : premade.items
      }, current.id);
    }
    const packageLocation = list(worldDetails.storyStarts)
      .flatMap(storyStart => list(storyStart.locations))
      .find(location => location.areaId === session.currentLocation?.areaId || location.id === session.currentLocation?.id);
    if (packageLocation) {
      const current = session.currentLocation;
      const currentArea = activeLocationArea(session);
      const areas = mergeLocationAreas(packageLocation.areas, current.areas);
      session.currentLocation = normalizeLocation({
        ...packageLocation,
        ...current,
        summary: currentArea?.source === 'session' ? current.summary : packageLocation.summary || current.summary,
        imageUrl: packageLocation.imageUrl || current.imageUrl,
        imageFocus: packageLocation.imageFocus || current.imageFocus,
        areas
      }, session.storyStart);
      const committedCharacters = list(session.scene?.characters)
        .filter(character => !['world-package', 'story-start', 'current-area'].includes(text(character?.source, 'world-package')));
      const sceneCharacters = uniqueCharacters(committedCharacters, session.player);
      session.scene = {
        characterIds: sceneCharacters.map(character => character.id),
        characters: sceneCharacters
      };
    }
    return session;
  }

  function locationGraph(session) {
    const location = sessionV2Runtime?.isSessionV2?.(session)
      ? {
          id: session.locationState.currentLocationId,
          name: session.worldRef.title,
          areaId: session.locationState.currentAreaId,
          areaName: session.locationState.sessionAreaOverlays?.[session.locationState.currentAreaId]?.name,
          summary: session.locationState.sessionAreaOverlays?.[session.locationState.currentAreaId]?.summary,
          exits: session.locationState.sessionAreaOverlays?.[session.locationState.currentAreaId]?.exits || [],
          areas: Object.entries(session.locationState.sessionAreaOverlays || {}).map(([id, area]) => ({ id, ...area, source: 'session' }))
        }
      : session?.currentLocation;
    if (!location) return { current: null, nodes: [], edges: [], exits: [] };
    const nodesById = new Map(list(location.areas).map(area => [area.id, area]));
    if (location.areaId && !nodesById.has(location.areaId)) {
      const fallback = normalizeArea({
        id: location.areaId,
        name: location.areaName || location.name,
        summary: location.summary,
        exits: location.exits,
        sceneCharacters: session.scene?.characters,
        source: 'session'
      }, location.name);
      if (fallback) nodesById.set(fallback.id, fallback);
    }
    for (const node of [...nodesById.values()]) {
      for (const exit of list(node.exits)) {
        if (!exit?.id || nodesById.has(exit.id)) continue;
        const stub = normalizeArea({ ...exit, source: 'world-package' }, location.name);
        if (stub) nodesById.set(stub.id, stub);
      }
    }
    const edges = [];
    const seenEdges = new Set();
    for (const node of nodesById.values()) {
      for (const exit of list(node.exits)) {
        if (!nodesById.has(exit.id)) continue;
        const key = [node.id, exit.id].sort().join('\u0000');
        if (seenEdges.has(key)) continue;
        seenEdges.add(key);
        edges.push({ from: node.id, to: exit.id });
      }
    }
    const current = nodesById.get(location.areaId) || null;
    const exits = list(current?.exits).map(exit => nodesById.get(exit.id) || exit).filter(Boolean);
    return { current, nodes: [...nodesById.values()], edges, exits };
  }

  function stableAreaMapLayout(rawNodes = [], rawEdges = [], { rootId = '' } = {}) {
    const nodes = list(rawNodes).filter(node => text(node?.id));
    const nodeIds = new Set(nodes.map(node => text(node.id)));
    const adjacency = new Map(nodes.map(node => [text(node.id), []]));
    list(rawEdges).forEach(edge => {
      const from = text(edge?.from);
      const to = text(edge?.to);
      if (!nodeIds.has(from) || !nodeIds.has(to) || from === to) return;
      adjacency.get(from).push(to);
      adjacency.get(to).push(from);
    });
    adjacency.forEach(neighbors => neighbors.sort((left, right) => left.localeCompare(right, 'en')));
    const canonicalRootId = nodeIds.has(text(rootId))
      ? text(rootId)
      : [...nodeIds].sort((left, right) => left.localeCompare(right, 'en'))[0] || '';
    const depths = new Map(canonicalRootId ? [[canonicalRootId, 0]] : []);
    const queue = canonicalRootId ? [canonicalRootId] : [];
    while (queue.length) {
      const id = queue.shift();
      for (const next of adjacency.get(id) || []) {
        if (depths.has(next)) continue;
        depths.set(next, depths.get(id) + 1);
        queue.push(next);
      }
    }
    const maxConnectedDepth = Math.max(0, ...depths.values());
    nodes.forEach(node => {
      if (!depths.has(node.id)) depths.set(node.id, maxConnectedDepth + 1);
    });
    const levels = new Map();
    nodes.forEach(node => {
      const depth = depths.get(node.id);
      const entries = levels.get(depth) || [];
      entries.push(node);
      levels.set(depth, entries);
    });
    const positions = {};
    [...levels.entries()].sort(([left], [right]) => left - right).forEach(([depth, entries]) => {
      const stableNodes = [...entries].sort((left, right) => (
        text(left.id).localeCompare(text(right.id), 'en')
        || text(left.name).localeCompare(text(right.name), 'en')
      ));
      if (depth === 0) {
        stableNodes.forEach(node => { positions[node.id] = { x: 50, y: 50, source: 'graph' }; });
        return;
      }
      const radius = Math.min(41, 19 + (depth - 1) * 10);
      const startAngle = -Math.PI / 2 + depth * .38;
      stableNodes.forEach((node, index) => {
        const angle = stableNodes.length === 2
          ? [-Math.PI * 5 / 6, -Math.PI / 6][index]
          : startAngle + (Math.PI * 2 * index) / Math.max(1, stableNodes.length);
        positions[node.id] = {
          x: 50 + Math.cos(angle) * radius,
          y: 50 + Math.sin(angle) * radius * .86,
          source: 'graph'
        };
      });
    });
    const coordinateNodes = nodes.filter(node => (
      node.x !== null && node.x !== undefined && text(node.x) && Number.isFinite(Number(node.x))
      && node.y !== null && node.y !== undefined && text(node.y) && Number.isFinite(Number(node.y))
    ));
    if (coordinateNodes.length) {
      const xs = coordinateNodes.map(node => Number(node.x));
      const ys = coordinateNodes.map(node => Number(node.y));
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      coordinateNodes.forEach(node => {
        positions[node.id] = {
          x: maxX === minX ? 50 : 12 + (Number(node.x) - minX) / (maxX - minX) * 76,
          y: maxY === minY ? 50 : 88 - (Number(node.y) - minY) / (maxY - minY) * 76,
          source: 'coordinates'
        };
      });
    }
    return positions;
  }

  function upsertLocationArea(session, rawArea, { connectFrom = '' } = {}) {
    if (!session?.currentLocation) return null;
    const area = normalizeArea({ ...rawArea, source: 'session' }, session.currentLocation.name);
    if (!area) return null;
    const areas = new Map(list(session.currentLocation.areas).map(entry => [entry.id, entry]));
    areas.set(area.id, area);
    if (connectFrom && areas.has(connectFrom)) {
      const origin = areas.get(connectFrom);
      if (!origin.exits.some(exit => exit.id === area.id)) {
        origin.exits.push({ id: area.id, name: area.name, summary: area.summary });
      }
      if (!area.exits.some(exit => exit.id === origin.id)) {
        area.exits.push({ id: origin.id, name: origin.name, summary: origin.summary });
      }
    }
    session.currentLocation.areas = [...areas.values()];
    const current = areas.get(session.currentLocation.areaId);
    if (current) session.currentLocation.exits = current.exits;
    return area;
  }

  function travelToArea(session, areaId, updatedAt) {
    const graph = locationGraph(session);
    if (!session?.currentLocation || !graph.current) return null;
    const target = graph.exits.find(area => area.id === areaId);
    if (!target) return null;
    session.currentLocation.areaId = target.id;
    session.currentLocation.areaName = target.name;
    session.currentLocation.summary = target.summary;
    session.currentLocation.exits = list(target.exits);
    session.scene = {
      characterIds: [],
      characters: []
    };
    session.updatedAt = text(updatedAt, new Date().toISOString());
    return target;
  }

  function buildSavePayload(rawSession) {
    if (sessionV2Runtime?.isSessionV2?.(rawSession)) {
      const session = sessionV2Runtime.normalizeSessionV2(rawSession);
      const validation = sessionV2Runtime.validateSessionV2(session);
      if (!validation.ok) throw new Error(validation.errors.map(error => `${error.path}: ${error.message}`).join(' '));
      const turn = list(session.narrative?.records).reduce((value, record) => Math.max(value, Number(record.turn) || 0), 0);
      return {
        id: session.sessionId,
        title: `${session.player.name} · ${session.worldRef.title}`,
        worldId: session.worldRef.id || session.worldRef.key,
        worldVersion: session.worldRef.version,
        worldHash: session.worldRef.hash,
        currentTurn: turn,
        currentLocationId: session.locationState.currentLocationId || null,
        currentAreaId: session.locationState.currentAreaId || null,
        state: snapshot(session)
      };
    }
    const session = normalizeSession(rawSession);
    const errors = validateSession(session);
    if (errors.length) throw new Error(errors.join(' '));
    session.updatedAt = new Date().toISOString();
    return {
      id: session.id,
      title: `${session.player.name} · ${session.world.title}`,
      worldId: session.world.id || session.world.key,
      worldVersion: session.world.version,
      worldHash: session.world.hash,
      currentTurn: session.turn,
      currentLocationId: session.currentLocation.id || null,
      currentAreaId: session.currentLocation.areaId || null,
      state: snapshot(session)
    };
  }

  function findCharacter(session, characterId) {
    if (!session || !characterId) return null;
    if (sessionV2Runtime?.isSessionV2?.(session)) {
      if (session.player?.id === characterId || characterId === 'player') return session.player;
      return list(session.actorInstances).find(character => character.instanceId === characterId || character.templateId === characterId) || null;
    }
    if (session.player?.id === characterId || session.player?.entityId === characterId) return session.player;
    return list(session.scene?.characters).find(character => character.id === characterId || character.entityId === characterId) || null;
  }

  function sceneCharacterCandidates(session) {
    const committedIds = new Set(list(session?.scene?.characters)
      .flatMap(character => [character?.id, character?.entityId])
      .filter(Boolean));
    return uniqueCharacters(activeLocationArea(session)?.sceneCharacters, session?.player)
      .filter(character => !committedIds.has(character.id) && !committedIds.has(character.entityId));
  }

  function revealSceneCharacters(session, characterIds = []) {
    if (!session) return [];
    const requested = new Set(list(characterIds).map(characterId => text(characterId)).filter(Boolean));
    const revealed = sceneCharacterCandidates(session)
      .filter(character => requested.has(character.id) || requested.has(character.entityId))
      .map(character => ({ ...character, source: 'session' }));
    if (!revealed.length) return [];
    const sceneCharacters = uniqueCharacters([
      ...list(session.scene?.characters),
      ...revealed
    ], session.player);
    session.scene = {
      characterIds: sceneCharacters.map(character => character.id),
      characters: sceneCharacters
    };
    return revealed;
  }

  function foregroundCharacters(session) {
    if (!session) return [];
    if (sessionV2Runtime?.isSessionV2?.(session)) {
      const activeIds = new Set(list(session.scene?.actorInstanceIds));
      const modes = session.scene?.actorInteractionModes || {};
      const currentLocationId = text(session.locationState?.currentLocationId);
      const currentAreaId = text(session.locationState?.currentAreaId);
      return [session.player, ...list(session.actorInstances).filter(actor => {
        if (!activeIds.has(actor.instanceId)) return false;
        const mode = text(modes[actor.instanceId], 'present');
        if (mode === 'reachable') return actor.presence !== 'destroyed';
        return mode === 'present' && actor.presence === 'present'
          && actor.locationId === currentLocationId && actor.areaId === currentAreaId;
      })].map(character => ({
        ...snapshot(character),
        id: character.instanceId || character.id,
        entityId: character.templateId,
        desire: text(character.currentDesire || character.goal),
        personality: list(character.personality || character.traits),
        gmSummary: text(character.gmSummary || character.summary)
      }));
    }
    return [session.player, ...list(session.scene?.characters)].filter(Boolean).map(character => ({
      id: character.id,
      name: character.name,
      role: character.id === session.player.id ? text(character.archetypeName) : text(character.role),
      desire: character.id === session.player.id
        ? text(character.goal, 'Understand the immediate situation and protect their own interests.')
        : text(character.currentDesire || character.role, 'Continue their present activity and respond consistently to the player.'),
      currentDesire: text(character.currentDesire || character.desire || character.goal),
      speechGuidance: text(character.speechGuidance),
      personality: list(character.personality).map(entry => copyValue(entry)),
      relationships: character.relationships && typeof character.relationships === 'object' ? copyValue(character.relationships) : {},
      knowledge: copyHardFacts(character.knowledge),
      gmSummary: text(character.gmSummary),
      hardFacts: copyHardFacts(character.hardFacts, character.id === session.player.id ? character.background : character.summary),
      capabilities: normalizeCharacterCapabilities(character, character.hardFacts)
    }));
  }

  function recordNarrative(session, { turn, kind, action, text: narrativeText, blocks, settlements, generationDiagnostics, createdAt } = {}) {
    if (!session) return null;
    const currentTurn = sessionV2Runtime?.isSessionV2?.(session)
      ? list(session.narrative?.records).reduce((value, entry) => Math.max(value, Number(entry.turn) || 0), 0)
      : Number(session.turn) || 0;
    const recordTurn = Math.max(0, Number.isFinite(Number(turn)) ? Number(turn) : currentTurn);
    const record = {
      id: `record-${recordTurn}-${Date.now().toString(36)}`,
      turn: recordTurn,
      kind: text(kind, action ? 'turn' : 'opening'),
      action: text(action),
      text: text(narrativeText),
      blocks: list(blocks),
      settlements: list(settlements)
        .filter(settlement => settlement && typeof settlement === 'object')
        .map(settlement => ({ ...settlement })),
      ...(generationDiagnostics && typeof generationDiagnostics === 'object'
        ? { generationDiagnostics: copyValue(generationDiagnostics) }
        : {}),
      createdAt: text(createdAt, new Date().toISOString())
    };
    if (!sessionV2Runtime?.isSessionV2?.(session)) session.turn = Math.max(Number(session.turn) || 0, recordTurn);
    session.narrative = session.narrative || { tail: '', records: [] };
    if (!sessionV2Runtime?.isSessionV2?.(session)) session.narrative.tail = record.text;
    session.narrative.records = [...list(session.narrative.records), record].slice(-MAX_NARRATIVE_RECORDS);
    session.updatedAt = record.createdAt;
    return record;
  }

  function checkWorldCompatibility(session, world) {
    const expected = normalizeWorld(world);
    const saved = sessionV2Runtime?.isSessionV2?.(session) ? session.worldRef : session?.world;
    if (!saved?.id || !expected.id) return { compatible: false, reason: 'World identity is missing.' };
    if (saved.id !== expected.id) return { compatible: false, reason: `Save expects world ${saved.id}.` };
    if (!expected.version) return { compatible: false, reason: 'The installed world package has no version metadata.' };
    if (!expected.hash) return { compatible: false, reason: 'The installed world package has no source hash.' };
    if (saved.hash && expected.hash && saved.hash !== expected.hash) {
      return { compatible: false, reason: 'The installed world package hash differs from this save.' };
    }
    if (saved.version && expected.version && saved.version !== expected.version) {
      return { compatible: false, reason: `Save expects world version ${saved.version}.` };
    }
    return { compatible: true, reason: '' };
  }

  function projectSessionV2ToLegacy(session, { world = {}, storyStart = {} } = {}) {
    if (!sessionV2Runtime?.isSessionV2?.(session)) return snapshot(session);
    const areaId = text(session.locationState?.currentAreaId || session.scene?.areaId);
    const locationId = text(session.locationState?.currentLocationId);
    const locations = list(storyStart.locations);
    const packageLocations = list(world.worldMap?.locations || world.map?.locations);
    const location = locations.find(entry => entry.id === locationId)
      || packageLocations.find(entry => entry.id === locationId)
      || locations[0]
      || {};
    const area = list(location.areas).find(entry => entry.id === areaId) || {};
    const overlays = session.locationState?.sessionAreaOverlays || {};
    const overlay = overlays[areaId] || {};
    const actorIds = new Set(list(session.scene?.actorInstanceIds));
    const interactionModes = session.scene?.actorInteractionModes || {};
    const projectActor = actor => ({
      ...snapshot(actor), id: actor.instanceId, entityId: actor.templateId,
      interactionMode: interactionModes[actor.instanceId] || 'present',
      personality: list(actor.personality), source: 'session'
    });
    const currentLocationId = text(session.locationState?.currentLocationId);
    const currentAreaId = text(session.locationState?.currentAreaId);
    const characters = list(session.actorInstances)
      .filter(actor => {
        if (!actorIds.has(actor.instanceId) || !interactionModes[actor.instanceId]) return false;
        const mode = interactionModes[actor.instanceId];
        if (mode === 'reachable') return actor.presence !== 'destroyed';
        return mode === 'present' && actor.presence === 'present'
          && actor.locationId === currentLocationId && actor.areaId === currentAreaId;
      })
      .map(projectActor);
    const instantiatedTemplates = new Set(list(session.actorInstances).map(actor => actor.templateId));
    const candidates = [...list(area.sceneCharacters || location.sceneCharacters || storyStart.sceneCharacters), ...list(storyStart.openingCharacters)]
      .filter(actor => !instantiatedTemplates.has(text(actor.templateId || actor.entityId || actor.id)));
    const player = {
      ...snapshot(session.player),
      ...(text(session.player?.replacesNpcId) ? { entityId: text(session.player.replacesNpcId), replacesNpc: text(session.player.replacesNpcId) } : {}),
      traitEntries: snapshot(session.player.traits || []),
      items: list(session.player.inventory).map(stack => {
        const legacy = stack.data?.legacyVariants?.[0] || {};
        const projected = snapshot(legacy);
        for (const key of ['description', 'category', 'effects', 'bonuses', 'quality', 'qualityKey', 'qualityIndex', 'qualityCount', 'qualityColor', 'slot']) {
          delete projected[key];
          if (stack.data?.[key] !== undefined) projected[key] = snapshot(stack.data[key]);
        }
        return { ...projected, id: stack.itemTemplateId, itemTemplateId: stack.itemTemplateId, stackId: stack.stackId, name: stack.name, quantity: stack.quantity };
      })
    };
    const currentLocation = {
      ...snapshot(location), id: locationId, areaId,
      name: text(location.name || overlay.locationName, locationId),
      areaName: text(area.name || overlay.name),
      summary: text(area.summary || overlay.summary || location.summary),
      exits: snapshot(area.exits || overlay.exits || location.exits || []),
      areas: list(location.areas).map(entry => ({ ...snapshot(entry), sceneCharacters: entry.id === areaId ? candidates : list(entry.sceneCharacters) }))
    };
    const records = snapshot(session.narrative?.records || []);
    const activeQuest = list(session.quests).find(quest => quest.status === 'active') || list(session.quests)[0] || null;
    return {
      format: SESSION_FORMAT, formatVersion: SESSION_VERSION, id: session.sessionId, source: session.source,
      createdAt: session.createdAt, updatedAt: session.updatedAt,
      settings: snapshot(session.settings),
      world: normalizeWorld({ ...world, id: session.worldRef.id, key: session.worldRef.key, title: session.worldRef.title, worldVersion: session.worldRef.version, sourceHash: session.worldRef.hash, language: session.worldRef.sourceLanguage }),
      player, storyStart: snapshot(storyStart), currentLocation,
      scene: { characterIds: characters.map(character => character.id), characters },
      turn: records.reduce((value, record) => Math.max(value, Number(record.turn) || 0), 0),
      gm: { contractVersion: 2, revision: session.revision, lastTransactionId: text(session.transactions?.lastTransactionId), records: snapshot(session.transactions?.auditRecords || []) },
      narrative: { tail: text(records.at(-1)?.text), records },
      objective: activeQuest ? { id: activeQuest.id, title: activeQuest.title, currentStep: text(list(activeQuest.steps).find(step => step.id === activeQuest.currentStepId)?.title || activeQuest.title), status: activeQuest.status, source: activeQuest.source } : null,
      overlays: { world: {}, session: {} }
    };
  }

  return Object.freeze({
    SESSION_FORMAT,
    SESSION_VERSION,
    applyHydratedSession,
    buildSavePayload,
    cloneSessionV2: sessionV2Runtime?.cloneSessionV2,
    checkWorldCompatibility,
    createSession,
    createSessionId,
    createSessionV2: sessionV2Runtime?.createSessionV2,
    findCharacter,
    foregroundCharacters,
    hydrateSession,
    imageFocus,
    installSessionV2Schema: sessionV2Runtime?.installSessionV2Schema,
    isSessionV2: sessionV2Runtime?.isSessionV2,
    locationGraph,
    loadSessionV2Schema: sessionV2Runtime?.loadSessionV2Schema,
    materializePlayerV2,
    migrateSessionV1ToV2: migrationRuntime?.migrateSessionV1ToV2,
    normalizeSession,
    normalizeSessionV2: sessionV2Runtime?.normalizeSessionV2,
    prepareHydratedSession,
    projectSessionV2ToLegacy,
    stableAreaMapLayout,
    replaceSession,
    recordNarrative,
    remoteUrl,
    revealSceneCharacters,
    sceneCharacterCandidates,
    snapshot,
    travelToArea,
    upsertLocationArea,
    validateSession,
    validateSessionV2: sessionV2Runtime?.validateSessionV2
  });
});
