(function attachTurnController(root, factory) {
  const runtime = factory(typeof module === 'object' && module.exports ? require('./atomic-guard.js') : root?.TextAdventureAtomicGuard);
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureTurnController = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createTurnControllerRuntime(atomic) {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const text = (value, fallback = '') => String(value ?? '').trim() || fallback;
  const ACTIVE_STATUSES = new Set(['running', 'awaiting-narrative-retry', 'awaiting-presentation-retry', 'recoverable-save-error', 'blocked']);
  let sequence = 0;

  function defaultId(sessionId) {
    sequence += 1;
    return `turn:${sessionId}:${Date.now().toString(36)}:${sequence.toString(36)}`;
  }

  function createTurnController({ idFactory = defaultId } = {}) {
    if (!atomic?.persistApplyCandidate) throw new Error('Turn Controller requires atomic-guard.js.');
    const active = new Map();
    const audit = [];
    const completed = new Map();
    const listeners = new Set();

    const publicState = record => record ? {
      sessionId: record.sessionId, transactionId: record.transactionId, kind: record.kind,
      status: record.status, phase: record.phase, baseRevision: record.baseRevision,
      narrativeAttempts: record.narrativeAttempts, presented: record.presented,
      error: record.error ? { code: text(record.error.code, `turn-${record.phase}-error`), message: record.error.message, phase: record.phase } : null
    } : null;
    const emit = record => {
      const event = publicState(record);
      for (const listener of listeners) listener(event);
    };
    const transition = (record, phase, status = record.status) => {
      record.phase = phase;
      record.status = status;
      emit(record);
    };
    const current = record => active.get(record.sessionId) === record && !record.abortController.signal.aborted;
    const assertCurrent = record => {
      if (!current(record) || record.adapters.isCurrent && !record.adapters.isCurrent()) {
        const error = new Error('The active session changed or the transaction was aborted.');
        error.code = 'turn-superseded';
        throw error;
      }
    };
    const rollbackPresentation = record => {
      if (typeof record.presentationRollback !== 'function') return;
      const rollback = record.presentationRollback;
      record.presentationRollback = null;
      rollback();
      record.presented = false;
    };
    const finish = (record, status, result = null) => {
      record.status = status;
      record.result = result;
      if (status === 'committed') completed.set(`${record.sessionId}\u0000${record.transactionId}`, clone(result));
      audit.push({ ...publicState(record), completedAt: new Date().toISOString() });
      if (active.get(record.sessionId) === record) active.delete(record.sessionId);
      emit({ ...record, status });
      return result;
    };
    const finishTransient = (record, status, result) => {
      record.status = status;
      record.result = result;
      if (active.get(record.sessionId) === record) active.delete(record.sessionId);
      emit({ ...record, status });
      return result;
    };
    const rejected = (record, phase, error, status = 'rejected') => atomic.createRejectedResult({ transactionId: record.transactionId, baseRevision: record.baseRevision, phase, error, status });

    async function invoke(record, phase, callback, ...args) {
      assertCurrent(record);
      transition(record, phase, 'running');
      const result = typeof callback === 'function' ? await callback(...args, {
        signal: record.abortController.signal,
        transactionId: record.transactionId,
        setPhase(nextPhase) {
          assertCurrent(record);
          transition(record, text(nextPhase, phase), 'running');
        }
      }) : args[0];
      assertCurrent(record);
      return result;
    }

    async function narrateAndValidate(record) {
      record.narrativeAttempts += 1;
      try {
        record.draft = await invoke(record, 'awaiting-narrative', record.adapters.narrate, record.resolution);
        record.staged = await invoke(record, 'validating-narrative', record.adapters.validate, record.resolution, record.draft);
        return true;
      } catch (error) {
        if (!current(record)) return false;
        record.error = error;
        const errorPhase = record.phase === 'awaiting-narrative' ? 'narrate' : 'validate';
        transition(record, record.phase, 'awaiting-narrative-retry');
        record.result = rejected(record, errorPhase, error);
        return false;
      }
    }

    async function present(record) {
      try {
        if (record.adapters.preflight) await invoke(record, 'committing', record.adapters.preflight, record.staged);
        const presentation = await invoke(record, 'presenting', record.adapters.present, record.staged);
        record.presentationRollback = typeof presentation === 'function' ? presentation : presentation?.rollback;
        record.presented = true;
        return true;
      } catch (error) {
        if (!current(record)) return false;
        record.error = error;
        transition(record, 'presenting', 'awaiting-presentation-retry');
        record.result = rejected(record, 'present', error);
        return false;
      }
    }

    function persistAndApply(record) {
      try {
        assertCurrent(record);
        transition(record, 'committing', 'running');
        if (record.adapters.preflight) {
          const preflight = record.adapters.preflight(record.staged, { signal: record.abortController.signal, transactionId: record.transactionId });
          if (preflight && typeof preflight.then === 'function') throw new Error('Commit preflight must be synchronous after presentation.');
        }
        transition(record, 'persisting', 'running');
        const candidate = typeof record.adapters.candidate === 'function' ? record.adapters.candidate(record.staged) : record.staged?.nextSession;
        atomic.persistApplyCandidate({
          candidate,
          persist: record.adapters.persist,
          apply: record.adapters.apply,
          snapshot: record.adapters.snapshot,
          restore: record.adapters.restore,
          isCurrent: () => current(record) && (!record.adapters.isCurrent || record.adapters.isCurrent())
        });
        const result = atomic.createCommittedResult({ transactionId: record.transactionId, baseRevision: record.baseRevision });
        transition(record, 'finalizing', 'running');
        try {
          if (record.adapters.finalize) record.adapters.finalize(record.staged, result);
        } catch (error) {
          record.error = error;
          record.presentationOutcome = atomic.createPresentationOutcome(error);
        }
        return finish(record, 'committed', result);
      } catch (error) {
        if (!current(record)) return rejected(record, 'commit', error, 'conflict');
        record.error = error;
        if (error.phase === 'persist') {
          const result = atomic.createRecoverableSaveResult({ transactionId: record.transactionId, baseRevision: record.baseRevision, error });
          record.result = result;
          transition(record, 'persisting', 'recoverable-save-error');
          return result;
        }
        try { rollbackPresentation(record); } catch (rollbackError) { error.rollbackError = rollbackError; }
        return finish(record, error.rollbackFailed ? 'blocked' : 'rejected', rejected(record, 'commit', error, /changed|stale|conflict|superseded/i.test(error.message) ? 'conflict' : 'rejected'));
      }
    }

    async function execute(adapters = {}) {
      const sessionId = text(adapters.sessionId);
      if (!sessionId) throw new Error('Turn Controller requires sessionId.');
      const existing = active.get(sessionId);
      if (existing && ACTIVE_STATUSES.has(existing.status)) return { accepted: false, status: 'busy', transactionId: existing.transactionId };
      const requestedId = text(adapters.transactionId);
      if (requestedId && completed.has(`${sessionId}\u0000${requestedId}`)) return clone(completed.get(`${sessionId}\u0000${requestedId}`));
      const record = {
        sessionId, transactionId: text(adapters.transactionId, text(idFactory(sessionId))), kind: text(adapters.kind, 'turn'),
        status: 'running', phase: adapters.hydrate ? 'hydrating' : 'planning', baseRevision: Math.max(0, Number(adapters.baseRevision) || 0), narrativeAttempts: 0,
        adapters, abortController: new AbortController(), resolution: null, draft: null, staged: null, presented: false,
        presentationRollback: null, result: null, error: null
      };
      active.set(sessionId, record);
      emit(record);
      try {
        if (adapters.hydrate) await invoke(record, 'hydrating', adapters.hydrate);
        const plan = await invoke(record, 'planning', adapters.plan);
        record.resolution = adapters.resolve ? await invoke(record, 'resolving', adapters.resolve, plan) : plan;
        const resolvedId = text(record.resolution?.transactionId || record.resolution?.id);
        if (resolvedId) record.transactionId = resolvedId;
        const completedKey = `${sessionId}\u0000${record.transactionId}`;
        if (completed.has(completedKey)) {
          active.delete(sessionId);
          emit({ ...record, status: 'committed' });
          return clone(completed.get(completedKey));
        }
        const plannedResolution = record.resolution?.resolution || record.resolution;
        if (
          adapters.completeWithoutCommit
          && plannedResolution?.semantics?.execution === 'needs-clarification'
        ) {
          const completion = await invoke(record, 'clarifying', adapters.completeWithoutCommit, record.resolution);
          if (completion) {
            return finishTransient(record, 'clarification', {
              contractVersion: 2,
              status: 'clarification',
              transactionId: record.transactionId,
              baseRevision: record.baseRevision,
              persistence: { status: 'not-attempted' },
              ...clone(completion)
            });
          }
        }
        if (!await narrateAndValidate(record)) return record.result;
        if (!await present(record)) return record.result;
        return persistAndApply(record);
      } catch (error) {
        if (!current(record)) return record.result || rejected(record, 'commit', error);
        const phaseMap = { hydrating: 'hydrate', planning: 'plan', resolving: 'plan' };
        const phase = phaseMap[record.phase] || 'commit';
        record.error = error;
        return finish(record, 'rejected', rejected(record, phase, error));
      }
    }

    async function retryNarrative(sessionId) {
      const record = active.get(text(sessionId));
      if (!record || record.status !== 'awaiting-narrative-retry') return { accepted: false, status: record?.status || 'idle' };
      record.error = null;
      if (!await narrateAndValidate(record)) return record.result;
      if (!await present(record)) return record.result;
      return persistAndApply(record);
    }

    async function retryPresentation(sessionId) {
      const record = active.get(text(sessionId));
      if (!record || record.status !== 'awaiting-presentation-retry') return { accepted: false, status: record?.status || 'idle' };
      record.error = null;
      if (!await present(record)) return record.result;
      return persistAndApply(record);
    }

    function retrySave(sessionId) {
      const record = active.get(text(sessionId));
      if (!record || record.status !== 'recoverable-save-error') return { accepted: false, status: record?.status || 'idle' };
      record.error = null;
      return persistAndApply(record);
    }

    function abort(sessionId, reason = 'Transaction abandoned.') {
      const record = active.get(text(sessionId));
      if (!record) return false;
      record.abortController.abort(reason);
      try { rollbackPresentation(record); } catch (error) { record.error = error; }
      const error = new Error(reason);
      error.code = 'turn-aborted';
      finish(record, 'aborted', rejected(record, 'commit', error));
      return true;
    }

    function switchSession(nextSessionId) {
      for (const sessionId of [...active.keys()]) if (sessionId !== text(nextSessionId)) abort(sessionId, `Session switched to ${text(nextSessionId, 'none')}.`);
    }

    function getState(sessionId) {
      return publicState(active.get(text(sessionId))) || { sessionId: text(sessionId), transactionId: null, kind: null, status: 'idle', phase: null, baseRevision: null, narrativeAttempts: 0, presented: false, error: null };
    }
    function getRecovery(sessionId) {
      const record = active.get(text(sessionId));
      if (!record || !['recoverable-save-error', 'awaiting-narrative-retry', 'awaiting-presentation-retry'].includes(record.status)) return null;
      return clone({ contractVersion: 1, ...publicState(record), resolution: record.resolution, draft: record.draft, staged: record.staged });
    }
    function restoreRecovery(snapshot, adapters = {}) {
      const sessionId = text(snapshot?.sessionId || adapters.sessionId);
      const transactionId = text(snapshot?.transactionId);
      const status = ['recoverable-save-error', 'awaiting-narrative-retry', 'awaiting-presentation-retry'].includes(snapshot?.status) ? snapshot.status : 'recoverable-save-error';
      const hasRequiredPayload = status === 'awaiting-narrative-retry' ? snapshot?.resolution : snapshot?.staged?.nextSession;
      if (!sessionId || !transactionId || !hasRequiredPayload) throw new Error('Invalid recoverable turn snapshot.');
      if (active.has(sessionId)) return false;
      const record = {
        sessionId, transactionId, kind: text(snapshot.kind, 'turn'), status, phase: text(snapshot.phase, 'persisting'),
        baseRevision: Math.max(0, Number(snapshot.baseRevision) || 0), narrativeAttempts: Math.max(0, Number(snapshot.narrativeAttempts) || 0),
        adapters, abortController: new AbortController(), resolution: clone(snapshot.resolution), draft: clone(snapshot.draft), staged: clone(snapshot.staged),
        presented: false, presentationRollback: null, result: null, error: null
      };
      active.set(sessionId, record);
      emit(record);
      return true;
    }
    function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
    function getAudit() { return clone(audit); }

    return Object.freeze({ abort, execute, getAudit, getRecovery, getState, restoreRecovery, retryNarrative, retryPresentation, retrySave, subscribe, switchSession });
  }

  return Object.freeze({ createTurnController });
});
