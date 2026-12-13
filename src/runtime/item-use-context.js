(function attachItemUseContext(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureItemUseContext = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createItemUseContext() {
  'use strict';
  function buildItemUseContext(session) {
    const itemRules = {};
    const intentCatalog = [];
    for (const stack of session.player.inventory || []) {
      const variants = Array.isArray(stack.data?.legacyVariants) ? stack.data.legacyVariants : [];
      const variantEffects = variants.map(item => item?.effects).filter(Array.isArray);
      const distinctEffects = [...new Set(variantEffects.map(value => JSON.stringify(value)))];
      const hasOwnEffects = Array.isArray(stack.data?.effects);
      const effects = hasOwnEffects ? stack.data.effects : distinctEffects.length === 1 ? variantEffects[0] : [];
      const conflictingEffects = !hasOwnEffects && distinctEffects.length > 1;
      const hasResource = values => values.some(entry => entry?.kind === 'resource');
      const use = stack.data?.use;
      const reusable = use?.reusable === true || use?.consumeQuantity === 0;
      if (!hasResource(effects) && !(conflictingEffects && variantEffects.some(hasResource)) && !reusable) continue;
      let blockedReason = conflictingEffects ? 'item-effects-conflicting-variants' : null;
      const resourceEffects = effects.map(effect => {
        if (effect?.kind !== 'resource') {
          blockedReason ||= 'item-effect-unsupported';
          return null;
        }
        const delta = Number(effect.modifier);
        if (!['number', 'string'].includes(typeof effect.modifier) || String(effect.modifier).trim() === '' || !Number.isFinite(delta)) {
          blockedReason ||= 'item-effect-invalid-delta';
          return null;
        }
        const hasExplicitId = effect.resourceId !== undefined && effect.resourceId !== null && effect.resourceId !== '';
        if (hasExplicitId && typeof effect.resourceId !== 'string') {
          blockedReason ||= 'item-resource-invalid-id';
          return null;
        }
        const explicitId = hasExplicitId && effect.resourceId.trim() ? effect.resourceId : null;
        const candidates = (session.player.resources || []).filter(resource => explicitId !== null
          ? resource.id === explicitId
          : typeof effect.name === 'string' && effect.name.length > 0 && (resource.id === effect.name || resource.name === effect.name));
        if (candidates.length !== 1) {
          blockedReason ||= candidates.length > 1 ? 'item-resource-ambiguous' : 'item-resource-missing';
          return null;
        }
        return { resourceId: candidates[0].id, delta };
      });
      const consumeQuantity = use?.consumeQuantity ?? (reusable ? 0 : 1);
      if (!Number.isInteger(consumeQuantity) || consumeQuantity < 0) blockedReason ||= 'item-consume-quantity-invalid';
      itemRules[stack.stackId] = { effects: resourceEffects, consumeQuantity, ...(blockedReason ? { blockedReason } : {}),
        ...(reusable && !effects.length ? { requiresDmAdjudication: true } : {}) };
      intentCatalog.push({ kind: 'use-item', targetId: stack.stackId,
        phrases: [`Use ${stack.name}`, `use ${stack.name}`, `使用${stack.name}`, `使用 ${stack.name}`] });
    }
    return { itemRules, intentCatalog };
  }
  return Object.freeze({ buildItemUseContext });
});
