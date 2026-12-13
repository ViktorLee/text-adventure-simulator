(function attachTurnController(root, factory) {
  const runtime = factory(typeof module === 'object' && module.exports ? require('./atomic-guard.js') : root?.TextAdventureAtomicGuard);
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureTurnController = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createTurnControllerRuntime(atomic) {
  'use strict';

  const text = (value, fallback = '') => String(value ?? '').trim() || fallback;
  const hasOwn = (value, key) => Boolean(value && Object.prototype.hasOwnProperty.call(value, key));
  const RECOVERY_STATUSES = new Set(['recoverable-save-error', 'awaiting-narrative-retry', 'awaiting-presentation-retry']);
  const recoveryError = (code, message) => {
    const error = new Error(message);
    error.code = code;
    return error;
  };
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const serializeActorBindings = (serialized, source) => {
    if (!source || !source.narratorActorBindings) return serialized;
    const bindings = source.narratorActorBindings;
    serialized.narratorActorBindings = {
      ...(serialized.narratorActorBindings || {}),
      ...(bindings.actorIdsByRef instanceof Map
        ? { actorIdsByRef: [...bindings.actorIdsByRef.entries()].map(([ref, actorInstanceId]) => ({ ref, actorInstanceId })) }
        : {}),
      ...(bindings.blockedRefs instanceof Set ? { blockedRefs: [...bindings.blockedRefs] } : {})
    };
    return serialized;
  };
  const serializeRecoveryValue = value => {
    const serialized = clone(value);
    if (!value || typeof value !== 'object') return serialized;
    serializeActorBindings(serialized, value);
    if (value.resolution && serialized.resolution) serializeActorBindings(serialized.resolution, value.resolution);
    return serialized;
  };
  const restoreActorBindings = target => {
    const bindings = target?.narratorActorBindings;
    if (!bindings || typeof bindings !== 'object') return target;
    if (Array.isArray(bindings.actorIdsByRef)) {
      bindings.actorIdsByRef = new Map(bindings.actorIdsByRef
        .map(entry => Array.isArray(entry) ? { ref: entry[0], actorInstanceId: entry[1] } : entry)
        .map(entry => [text(entry?.ref), text(entry?.actorInstanceId)])
        .filter(([ref, actorInstanceId]) => ref && actorInstanceId));
    }
    if (Array.isArray(bindings.blockedRefs)) bindings.blockedRefs = new Set(bindings.blockedRefs.map(value => text(value)).filter(Boolean));
    return target;
  };
  const restoreRecoveryValue = value => {
    const restored = clone(value);
    if (!restored || typeof restored !== 'object') return restored;
    restoreActorBindings(restored);
    if (restored.resolution) restoreActorBindings(restored.resolution);
    return restored;
  };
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
      pipelineVersion: record.pipelineVersion,
      status: record.status, phase: record.phase, baseRevision: record.baseRevision,
      narrativeAttempts: record.narrativeAttempts, presented: record.presented, committed: record.committed,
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
      const reuseDraft = record.retryStoryReview && record.draft != null;
      record.retryStoryReview = false;
      try {
        if (!reuseDraft) {
          record.narrativeAttempts += 1;
          record.draft = await invoke(record, 'awaiting-narrative', record.adapters.narrate, record.resolution);
        }
        record.staged = await invoke(record, 'validating-narrative', record.adapters.validate, record.resolution, record.draft);
        return true;
      } catch (error) {
        if (!current(record)) return false;
        record.error = error;
        const errorPhase = record.phase === 'awaiting-narrative' ? 'narrate' : 'validate';
        record.retryStoryReview = errorPhase === 'validate' && error?.retryStoryReview === true;
        transition(record, record.phase, 'awaiting-narrative-retry');
        record.result = rejected(record, errorPhase, error);
        return false;
      }
    }

    async function present(record) {
      try {
        await invoke(record, 'presenting', record.adapters.present, record.staged);
        record.presented = true;
        return true;
      } catch (error) {
        if (!current(record)) return false;
        record.error = error;
        record.presentationOutcome = atomic.createPresentationOutcome(error);
        transition(record, 'presenting', 'awaiting-presentation-retry');
        return false;
      }
    }

    async function persistAndApply(record) {
      try {
        assertCurrent(record);
        transition(record, 'committing', 'running');
        const preflight = () => {
          if (!record.adapters.preflight) return;
          const result = record.adapters.preflight(record.staged, { signal: record.abortController.signal, transactionId: record.transactionId });
          if (result && typeof result.then === 'function') throw new Error('Commit preflight must be synchronous.');
        };
        preflight();
        transition(record, 'persisting', 'running');
        if (record.adapters.preparePersistence) {
          try {
            await record.adapters.preparePersistence(record.staged, {
              signal: record.abortController.signal, transactionId: record.transactionId
            });
          } catch (error) {
            const failure = new Error(error?.message || String(error), { cause: error });
            failure.code = text(error?.code, 'persistence-preparation-failed');
            failure.phase = 'persist';
            throw failure;
          }
          assertCurrent(record);
          preflight();
        }
        const candidate = typeof record.adapters.candidate === 'function' ? record.adapters.candidate(record.staged) : record.staged?.nextSession;
        atomic.persistApplyCandidate({
          candidate,
          persist: record.adapters.persist,
          apply: record.adapters.apply,
          snapshot: record.adapters.snapshot,
          restore: record.adapters.restore,
          isCurrent: () => current(record) && (!record.adapters.isCurrent || record.adapters.isCurrent())
        });
        record.committed = true;
        record.result = atomic.createCommittedResult({ transactionId: record.transactionId, baseRevision: record.baseRevision });
        completed.set(`${record.sessionId}\u0000${record.transactionId}`, clone(record.result));
        return record.result;
      } catch (error) {
        if (!current(record)) return rejected(record, 'commit', error, 'conflict');
        record.error = error;
        if (error.phase === 'persist') {
          const result = atomic.createRecoverableSaveResult({ transactionId: record.transactionId, baseRevision: record.baseRevision, error });
          record.result = result;
          transition(record, 'persisting', 'recoverable-save-error');
          return result;
        }
        return finish(record, error.rollbackFailed ? 'blocked' : 'rejected', rejected(record, 'commit', error, /changed|stale|conflict|superseded/i.test(error.message) ? 'conflict' : 'rejected'));
      }
    }

    function finishCommitted(record) {
      transition(record, 'finalizing', 'running');
      try {
        if (record.adapters.finalize) record.adapters.finalize(record.staged, record.result);
      } catch (error) {
        record.error = error;
        record.presentationOutcome = atomic.createPresentationOutcome(error);
      }
      return finish(record, 'committed', record.result);
    }

    async function commitAndPresent(record) {
      if (!record.committed) await persistAndApply(record);
      if (!record.committed || !await present(record)) return record.result;
      return finishCommitted(record);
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
        pipelineVersion: text(adapters.pipelineVersion, 'legacy'),
        status: 'running', phase: adapters.hydrate ? 'hydrating' : 'planning', baseRevision: Math.max(0, Number(adapters.baseRevision) || 0), narrativeAttempts: 0,
        adapters, abortController: new AbortController(), resolution: null, draft: null, staged: null, presented: false,
        committed: false, result: null, error: null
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
        return commitAndPresent(record);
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
      return commitAndPresent(record);
    }

    async function retryPresentation(sessionId) {
      const record = active.get(text(sessionId));
      if (!record || record.status !== 'awaiting-presentation-retry') return { accepted: false, status: record?.status || 'idle' };
      record.error = null;
      return commitAndPresent(record);
    }

    async function retrySave(sessionId) {
      const record = active.get(text(sessionId));
      if (!record || record.status !== 'recoverable-save-error') return { accepted: false, status: record?.status || 'idle' };
      record.error = null;
      return commitAndPresent(record);
    }

    function abort(sessionId, reason = 'Transaction abandoned.') {
      const record = active.get(text(sessionId));
      if (!record) return false;
      record.abortController.abort(reason);
      if (record.committed) {
        finishCommitted(record);
        return true;
      }
      const error = new Error(reason);
      error.code = 'turn-aborted';
      finish(record, 'aborted', rejected(record, 'commit', error));
      return true;
    }

    function switchSession(nextSessionId) {
      for (const sessionId of [...active.keys()]) if (sessionId !== text(nextSessionId)) abort(sessionId, `Session switched to ${text(nextSessionId, 'none')}.`);
    }

    function getState(sessionId) {
      return publicState(active.get(text(sessionId))) || { sessionId: text(sessionId), transactionId: null, kind: null, status: 'idle', phase: null, baseRevision: null, narrativeAttempts: 0, presented: false, committed: false, error: null };
    }
    function getRecovery(sessionId) {
      const record = active.get(text(sessionId));
      if (!record || !RECOVERY_STATUSES.has(record.status)) return null;
      return {
        contractVersion: 1,
        recoveryContractVersion: 2,
        ...publicState(record),
        resolution: serializeRecoveryValue(record.resolution),
        draft: clone(record.draft),
        staged: serializeRecoveryValue(record.staged)
      };
    }
    function restoreRecovery(snapshot, adapters = {}) {
      if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
        throw recoveryError('recovery-payload-invalid', 'Recovery snapshot payload is invalid.');
      }
      if (snapshot.contractVersion !== 1) {
        throw recoveryError('recovery-contract-version-unsupported', `Unsupported recovery contract version: ${String(snapshot.contractVersion)}.`);
      }
      const adapterPipeline = text(adapters.pipelineVersion, 'legacy');
      const hasRecoveryContractVersion = hasOwn(snapshot, 'recoveryContractVersion');
      const hasSnapshotPipeline = hasOwn(snapshot, 'pipelineVersion');
      let pipelineVersion;
      if (!hasRecoveryContractVersion && !hasSnapshotPipeline) {
        if (adapterPipeline !== 'legacy') {
          throw recoveryError('recovery-envelope-version-unsupported', 'This legacy recovery snapshot cannot safely restore a Session v2 turn.');
        }
        pipelineVersion = 'legacy';
      } else {
        if (!hasRecoveryContractVersion || snapshot.recoveryContractVersion !== 2) {
          throw recoveryError('recovery-envelope-version-unsupported', `Unsupported recovery envelope version: ${String(snapshot.recoveryContractVersion)}.`);
        }
        if (!hasSnapshotPipeline || !['legacy', 'v2'].includes(snapshot.pipelineVersion)) {
          throw recoveryError('recovery-pipeline-unsupported', `Unsupported recovery pipeline: ${String(snapshot.pipelineVersion)}.`);
        }
        pipelineVersion = snapshot.pipelineVersion;
      }
      if (!RECOVERY_STATUSES.has(snapshot.status)) {
        throw recoveryError('recovery-status-unsupported', `Unsupported recovery status: ${String(snapshot.status)}.`);
      }
      const sessionId = text(snapshot?.sessionId || adapters.sessionId);
      const transactionId = text(snapshot?.transactionId);
      const status = snapshot.status;
      const committed = snapshot.committed === true;
      if (committed && status !== 'awaiting-presentation-retry') {
        throw recoveryError('recovery-status-unsupported', 'A committed recovery can only replay its presentation.');
      }
      const hasRequiredPayload = status === 'awaiting-narrative-retry' ? snapshot?.resolution : snapshot?.staged?.nextSession;
      if (!sessionId || !transactionId || !hasRequiredPayload) {
        throw recoveryError('recovery-payload-invalid', 'Recovery snapshot is missing the payload required for its retry status.');
      }
      if (active.has(sessionId)) return false;
      const resolution = restoreRecoveryValue(snapshot.resolution);
      if (pipelineVersion === 'v2' && (!resolution?.narratorActorBindings
        || !(resolution.narratorActorBindings.actorIdsByRef instanceof Map)
        || !(resolution.narratorActorBindings.blockedRefs instanceof Set))) {
        throw recoveryError('recovery-v2-actor-bindings-missing', 'Session v2 recovery actor bindings are unavailable.');
      }
      const record = {
        sessionId, transactionId, kind: text(snapshot.kind, 'turn'), pipelineVersion, status, phase: text(snapshot.phase, 'persisting'),
        baseRevision: Math.max(0, Number(snapshot.baseRevision) || 0), narrativeAttempts: Math.max(0, Number(snapshot.narrativeAttempts) || 0),
        adapters, abortController: new AbortController(), resolution, draft: clone(snapshot.draft), staged: restoreRecoveryValue(snapshot.staged),
        presented: false, committed,
        result: committed ? atomic.createCommittedResult({ transactionId, baseRevision: snapshot.baseRevision }) : null, error: null
      };
      active.set(sessionId, record);
      if (committed) completed.set(`${sessionId}\u0000${transactionId}`, clone(record.result));
      emit(record);
      return true;
    }
    function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
    function getAudit() { return clone(audit); }

    return Object.freeze({ abort, execute, getAudit, getRecovery, getState, restoreRecovery, retryNarrative, retryPresentation, retrySave, subscribe, switchSession });
  }

  return Object.freeze({ createTurnController });
});
