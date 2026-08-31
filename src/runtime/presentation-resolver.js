(function attachPresentationResolver(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventurePresentationResolver = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createPresentationResolver() {
  'use strict';

  const text = value => String(value ?? '').trim();
  const clamp = value => Number.isFinite(Number(value)) ? Math.max(0, Math.min(100, Number(value))) : null;

  function focus(value, fallback = '50% 50%') {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const x = clamp(value.x ?? value.left), y = clamp(value.y ?? value.top);
      if (x !== null && y !== null) return `${x}% ${y}%`;
    }
    const candidate = text(value);
    if (/^(?:left|center|right)(?:\s+(?:top|center|bottom))?$/i.test(candidate)) return candidate.toLowerCase();
    const match = candidate.match(/^(\d{1,3}(?:\.\d+)?)%\s+(\d{1,3}(?:\.\d+)?)%$/);
    if (!match) return fallback;
    const x = clamp(match[1]), y = clamp(match[2]);
    return x === null || y === null ? fallback : `${x}% ${y}%`;
  }

  function worldVisual(entity, { kind = '', fallbackFocus = '50% 50%' } = {}) {
    if (!entity || typeof entity !== 'object' || Array.isArray(entity)) return { url: '', focus: fallbackFocus };
    const preferred = kind === 'region' ? entity.images?.map : entity.images?.establishingShot;
    const nested = preferred && typeof preferred === 'object' && !Array.isArray(preferred) ? preferred : {};
    return {
      url: text(entity.imageUrl || nested.imageUrl || nested.url),
      focus: focus(entity.imageFocus || entity.objectPosition || nested.focus || nested.imageFocus || nested.objectPosition || nested.crop?.focus, fallbackFocus)
    };
  }

  function actorTemplate(actor, context = {}) {
    const ids = new Set([actor?.templateId, actor?.entityId].map(text).filter(Boolean));
    if (!ids.size) return null;
    const starts = [context.storyStart, ...(Array.isArray(context.world?.storyStarts) ? context.world.storyStarts : [])].filter(Boolean);
    const candidates = [
      ...(Array.isArray(context.world?.art?.characters) ? context.world.art.characters : []),
      ...starts.flatMap(start => [
      ...(Array.isArray(start.openingCharacters) ? start.openingCharacters : []),
      ...(Array.isArray(start.sceneCharacters) ? start.sceneCharacters : []),
      ...(Array.isArray(start.locations) ? start.locations.flatMap(location => [
        ...(Array.isArray(location.sceneCharacters) ? location.sceneCharacters : []),
        ...(Array.isArray(location.areas) ? location.areas.flatMap(area => Array.isArray(area.sceneCharacters) ? area.sceneCharacters : []) : [])
      ]) : [])
    ])];
    return candidates.find(candidate => ids.has(text(candidate?.id || candidate?.entityId || candidate?.templateId))) || null;
  }

  function actorPortrait(actor, context = {}) {
    const template = actorTemplate(actor, context);
    return {
      url: text(actor?.portraitUrl || template?.portraitUrl || template?.url),
      focus: focus(actor?.portraitFocus || actor?.objectPosition || template?.portraitFocus || template?.objectPosition || template?.focus, '50% 35%')
    };
  }

  function actorLabels(actor) {
    const full = text(actor?.name || actor?.displayName) || '•';
    const parts = full.split(/\s+/u);
    const personLike = /^[\p{Lu}][\p{L}\p{M}'’-]+\s+[\p{Lu}][\p{L}\p{M}'’-]+$/u.test(full)
      && !/[,:;()[\]{}]/u.test(full)
      && !/^(?:the|a|an)\s/i.test(full)
      && !/(?:guard|captain|doctor|merchant|embassy|guild|order|company|crew|stranger|traveler|warrior|mage|priest|king|queen|lord|lady|empty|unknown)$/iu.test(parts[1]);
    return { full, compact: personLike ? parts[0] : full };
  }

  const RESOURCE_FAMILIES = Object.freeze([
    { id: 'health', aliases: /(?:health|\bhp\b|life|vitality|生命|体力)/iu, glyph: '♥', color: '#43c97a' },
    { id: 'mana', aliases: /(?:mana|magic|arcana|法力|魔力)/iu, glyph: '◆', color: '#6672e8' },
    { id: 'stamina', aliases: /(?:stamina|endurance|energy|耐力|精力)/iu, glyph: 'ϟ', color: '#e6a23c' },
    { id: 'rage', aliases: /(?:rage|fury|怒气|狂怒)/iu, glyph: '♨', color: '#d85b42' },
    { id: 'sanity', aliases: /(?:sanity|mind|psyche|理智|心智)/iu, glyph: '◉', color: '#9b87d3' },
    { id: 'resolve', aliases: /(?:morale|resolve|will|士气|意志)/iu, glyph: '⬟', color: '#78a6c8' },
    { id: 'hunger', aliases: /(?:hunger|饥饿)/iu, glyph: '◒', color: '#bd8b57' },
    { id: 'thirst', aliases: /(?:thirst|hydration|口渴|水分)/iu, glyph: '◜', color: '#55a9cf' },
    { id: 'oxygen', aliases: /(?:oxygen|breath|氧气|呼吸)/iu, glyph: '≈', color: '#81bcc9' },
    { id: 'heat', aliases: /(?:heat|temperature|高温|温度)/iu, glyph: '☼', color: '#dd7a43' },
    { id: 'cold', aliases: /(?:cold|frost|寒冷|冰霜)/iu, glyph: '✣', color: '#76aeda' },
    { id: 'corruption', aliases: /(?:corruption|taint|tarnish|腐化|污染|锈蚀)/iu, glyph: '◍', color: '#98719c' },
    { id: 'faith', aliases: /(?:faith|divinity|信仰|神性)/iu, glyph: '✦', color: '#d6b85d' },
    { id: 'luck', aliases: /(?:luck|fortune|幸运|运气)/iu, glyph: '✧', color: '#72bd86' },
    { id: 'barrier', aliases: /(?:barrier|ward|护盾|结界)/iu, glyph: '⬢', color: '#5aa1b9' },
    { id: 'charges', aliases: /(?:charges?|ammo|弹药|充能)/iu, glyph: '▸', color: '#b4a27a' }
  ]);
  const FALLBACK_GLYPHS = Object.freeze(['●', '○', '◆', '⬢', '▲', '◐', '✦', '≈']);
  function stableHash(value) {
    let hash = 2166136261;
    for (const char of text(value)) { hash ^= char.codePointAt(0); hash = Math.imul(hash, 16777619); }
    return hash >>> 0;
  }
  function resourcePresentation(resource) {
    const identity = `${text(resource?.id)} ${text(resource?.name)}`.normalize('NFKC').toLocaleLowerCase('und');
    const family = RESOURCE_FAMILIES.find(entry => entry.aliases.test(identity));
    return family ? { family: family.id, glyph: family.glyph, color: text(resource?.color) || family.color, known: true }
      : { family: 'unknown-' + (stableHash(identity) % FALLBACK_GLYPHS.length), glyph: FALLBACK_GLYPHS[stableHash(identity) % FALLBACK_GLYPHS.length], color: text(resource?.color), known: false };
  }

  return Object.freeze({ actorLabels, actorPortrait, actorTemplate, focus, resourcePresentation, stableHash, worldVisual });
});
