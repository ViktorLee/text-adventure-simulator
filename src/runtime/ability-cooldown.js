(function attachAbilityCooldown(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureAbilityCooldown = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createAbilityCooldownRuntime() {
  'use strict';
  function abilityCooldownState(ability, targetTurn) {
    const cooldown = Number.isInteger(ability?.cooldown) && ability.cooldown > 0 ? ability.cooldown : 0;
    const lastUsedTurn = Number.isInteger(ability?.lastUsedTurn) && ability.lastUsedTurn >= 0 ? ability.lastUsedTurn : null;
    const remaining = lastUsedTurn === null || !Number.isInteger(targetTurn) ? 0 : Math.max(0, cooldown - (targetTurn - lastUsedTurn));
    return { cooldown, lastUsedTurn, remaining, ready: remaining === 0 };
  }
  return Object.freeze({ abilityCooldownState });
});
