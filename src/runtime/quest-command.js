(function(root, factory) {
  const runtime = factory(
    typeof module === 'object' && module.exports ? require('./quest-lifecycle.js') : root?.TextAdventureQuestLifecycle,
    typeof module === 'object' && module.exports ? require('./atomic-guard.js') : root?.TextAdventureAtomicGuard
  );
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureQuestCommand = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createQuestCommand(questLifecycle, atomicRuntime) {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));

  function persistQuestCommandResult(session, result, persistence = {}) {
    if (!result?.ok) return result;
    try {
      atomicRuntime.persistApplyCandidate({
        candidate: result.session,
        persist: persistence.persist,
        apply: persistence.apply,
        snapshot: persistence.snapshot,
        restore: persistence.restore,
        isCurrent: persistence.isCurrent
      });
      return { ...result, persisted: true };
    } catch (error) {
      return {
        ok: false,
        session: clone(session),
        code: 'quest-persistence-failed',
        errors: [{ code: 'quest-persistence-failed', phase: error?.phase || 'persist', message: error?.message || String(error) }],
        settlements: []
      };
    }
  }

  return Object.freeze({ persistQuestCommandResult });
});
