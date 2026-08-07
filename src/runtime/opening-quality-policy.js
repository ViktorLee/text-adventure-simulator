(function attachOpeningQualityPolicy(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureOpeningQualityPolicy = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createOpeningQualityPolicy() {
  'use strict';

  const TARGETS = Object.freeze({
    cjk: Object.freeze({
      languageFamily: 'cjk',
      minCharacters: 1600,
      maxCharacters: 2800,
      minVisibleUnits: 14,
      maxVisibleUnits: 22,
      characters: '1600–2800 Unicode characters',
      readableUnits: '14–22 visible reading units'
    }),
    whitespaceDominant: Object.freeze({
      languageFamily: 'whitespace-dominant',
      minCharacters: 2400,
      maxCharacters: 3800,
      minVisibleUnits: 16,
      maxVisibleUnits: 24,
      characters: '2400–3800 Unicode characters',
      readableUnits: '16–24 visible reading units'
    })
  });

  const text = value => String(value ?? '').trim();
  const list = value => Array.isArray(value) ? value : [];

  function isOpeningBrief(brief) {
    return brief?.scene?.mode === 'opening' || Boolean(brief?.openingFallback);
  }

  function openingQualityTargetForLanguage(language) {
    const normalized = text(language || 'zh-CN').toLocaleLowerCase('en');
    return /^(?:zh|ja|ko)(?:[-_]|$)/u.test(normalized)
      ? TARGETS.cjk
      : TARGETS.whitespaceDominant;
  }

  function visibleNarrativeText(draft) {
    return list(draft?.blocks).map(block => text(block?.text)).filter(Boolean);
  }

  function countNarrativeUnicodeCharacters(draft) {
    return visibleNarrativeText(draft).reduce((count, value) => count + Array.from(value).length, 0);
  }

  function countVisibleReadingUnits(draft) {
    return list(draft?.blocks).reduce((count, block) => {
      const source = text(block?.text);
      if (!source) return count;
      if (block?.type === 'dialogue') return count + 1;
      return count + source.split(/\n\s*\n/u).map(text).filter(Boolean).length;
    }, 0);
  }

  return Object.freeze({
    OPENING_QUALITY_TARGETS: TARGETS,
    countNarrativeUnicodeCharacters,
    countVisibleReadingUnits,
    isOpeningBrief,
    openingQualityTargetForLanguage
  });
});
