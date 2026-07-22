(function (root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureLocalization = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const text = value => String(value ?? '').trim();
  const protectedKeys = new Set(['id', 'instanceId', 'templateId', 'entityId', 'groundingRefs', 'sourceRefs', 'evidenceRefs']);
  const narrativeKeys = new Set(['text', 'title', 'summary', 'content', 'dialogue', 'narration', 'description', 'renderedText', 'stageDirection']);

  function cacheKey(sourceHash, targetLanguage) {
    if (!text(sourceHash) || !text(targetLanguage)) throw new Error('Localization cache requires sourceHash and targetLanguage.');
    return `tas-localization-overlay:${text(sourceHash)}:${text(targetLanguage).toLowerCase()}`;
  }

  function terminologyEntries(terminology = {}) {
    const rows = Array.isArray(terminology) ? terminology : Object.entries(terminology).map(([source, value]) => typeof value === 'string' ? { source, canonical: value } : { source, ...value });
    return rows.map(row => ({ source: text(row.source || row.originalName || row.name), aliases: [...new Set([row.source, row.originalName, ...(Array.isArray(row.aliases) ? row.aliases : [])].map(text).filter(Boolean))], canonical: text(row.canonical || row.localizedName || row.target) })).filter(row => row.source && row.canonical);
  }

  function normalizeText(value, terminology) {
    let output = String(value ?? '');
    const replacements = terminologyEntries(terminology).flatMap(row => row.aliases.map(alias => ({ alias, canonical: row.canonical }))).sort((a, b) => b.alias.length - a.alias.length || a.alias.localeCompare(b.alias, 'en'));
    for (const entry of replacements) {
      const escaped = entry.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = /^[\x00-\x7F]+$/.test(entry.alias) ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])` : escaped;
      output = output.replace(new RegExp(pattern, 'gu'), entry.canonical);
    }
    return output;
  }

  function normalizeNarrativeFields(value, terminology, key = '') {
    if (Array.isArray(value)) return value.map(entry => normalizeNarrativeFields(entry, terminology, key));
    if (!value || typeof value !== 'object') return narrativeKeys.has(key) && typeof value === 'string' ? normalizeText(value, terminology) : value;
    return Object.fromEntries(Object.entries(value).map(([childKey, child]) => [childKey, protectedKeys.has(childKey) ? clone(child) : normalizeNarrativeFields(child, terminology, childKey)]));
  }

  function createOverlay({ sourceHash, sourceLanguage, targetLanguage, terminology = {}, display = {} }) {
    return { sourceHash: text(sourceHash), sourceLanguage: text(sourceLanguage), targetLanguage: text(targetLanguage), terminology: terminologyEntries(terminology), display: clone(display), createdAt: new Date().toISOString() };
  }

  return Object.freeze({ cacheKey, createOverlay, normalizeText, normalizeNarrativeFields, terminologyEntries });
});
