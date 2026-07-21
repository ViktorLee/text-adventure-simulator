(function attachAtomicGuardRuntime(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureAtomicGuard = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createAtomicGuardRuntime() {
  'use strict';

  const CONTRACT_VERSION = 2;
  const GUARD_STATUSES = Object.freeze(['idle', 'active', 'recoverable-save-error', 'blocked']);
  const ERROR_PHASES = Object.freeze(['hydrate', 'plan', 'narrate', 'validate', 'commit', 'persist', 'present']);
  let tokenSequence = 0;

  function text(value, fallback = '') {
    const normalized = String(value ?? '').trim();
    return normalized || fallback;
  }

  function asError(value) {
    return value instanceof Error ? value : new Error(text(value, 'Unknown atomic turn error.'));
  }

  function phaseError(phase, value) {
    const error = asError(value);
    if (!ERROR_PHASES.includes(phase)) throw new Error(`Unknown atomic turn phase ${phase}.`);
    if (error.phase === phase) return error;
    const wrapped = new Error(error.message, { cause: error });
    wrapped.name = 'AtomicPhaseError';
    wrapped.phase = phase;
    if (error.code) wrapped.code = error.code;
    if (error.rollbackFailed) wrapped.rollbackFailed = true;
    if (error.rollbackErrors) wrapped.rollbackErrors = error.rollbackErrors;
    return wrapped;
  }

  function errorPayload(phase, value) {
    const error = phaseError(phase, value);
    return {
      code: text(error.code, `atomic-${phase}-error`),
      message: error.message,
      phase
    };
  }

  function createRejectedResult({ transactionId, baseRevision, phase, error, status = 'rejected' }) {
    return {
      contractVersion: CONTRACT_VERSION,
      transactionId: text(transactionId, 'unowned-transaction'),
      status,
      baseRevision: Math.max(0, Number(baseRevision) || 0),
      persistence: { status: 'not-attempted' },
      error: errorPayload(phase, error)
    };
  }

  function createRecoverableSaveResult({ transactionId, baseRevision, error }) {
    const revision = Math.max(0, Number(baseRevision) || 0);
    return {
      contractVersion: CONTRACT_VERSION,
      transactionId: text(transactionId, 'unowned-transaction'),
      status: 'recoverable-save-error',
      baseRevision: revision,
      nextRevision: revision + 1,
      persistence: { status: 'failed', retryable: true },
      error: errorPayload('persist', error)
    };
  }

  function createCommittedResult({ transactionId, baseRevision, saveId = '' }) {
    const revision = Math.max(0, Number(baseRevision) || 0);
    const persistence = { status: 'saved' };
    if (text(saveId)) persistence.saveId = text(saveId);
    return {
      contractVersion: CONTRACT_VERSION,
      transactionId: text(transactionId, 'unowned-transaction'),
      status: 'committed',
      baseRevision: revision,
      nextRevision: revision + 1,
      persistence
    };
  }

  function createPresentationOutcome(value = null) {
    if (!value) return { ok: true, error: null };
    return { ok: false, error: errorPayload('present', value) };
  }

  function defaultTokenFactory(sessionId) {
    tokenSequence += 1;
    return `${sessionId}:${Date.now().toString(36)}:${tokenSequence.toString(36)}`;
  }

  function createAtomicGuard({ tokenFactory = defaultTokenFactory } = {}) {
    const states = new Map();

    function owns(ownership) {
      if (!ownership?.sessionId || !ownership.token) return false;
      return states.get(ownership.sessionId)?.token === ownership.token;
    }

    function acquire(sessionId, { kind = 'turn' } = {}) {
      const id = text(sessionId);
      if (!id || states.has(id)) return null;
      const ownership = Object.freeze({ sessionId: id, token: text(tokenFactory(id), `${id}:token`) });
      states.set(id, {
        sessionId: id,
        token: ownership.token,
        kind: text(kind, 'turn'),
        status: 'active',
        phase: 'plan',
        transaction: null,
        staged: null,
        result: null
      });
      return ownership;
    }

    function update(ownership, patch = {}) {
      if (!owns(ownership)) return false;
      const state = states.get(ownership.sessionId);
      Object.assign(state, patch);
      return true;
    }

    function advance(ownership, phase, patch = {}) {
      if (!ERROR_PHASES.includes(phase) || !owns(ownership)) return false;
      return update(ownership, { ...patch, phase });
    }

    function retainRecoverable(ownership, { transaction, staged, result }) {
      if (!owns(ownership)) return false;
      return update(ownership, {
        status: 'recoverable-save-error',
        phase: 'persist',
        transaction,
        staged,
        result
      });
    }

    function retainBlocked(ownership, { transaction = null, staged = null, result = null, error = null } = {}) {
      if (!owns(ownership)) return false;
      return update(ownership, {
        status: 'blocked',
        phase: 'commit',
        transaction,
        staged,
        result,
        error
      });
    }

    function release(ownership) {
      if (!owns(ownership)) return false;
      const state = states.get(ownership.sessionId);
      if (state.status === 'recoverable-save-error' || state.status === 'blocked') return false;
      states.delete(ownership.sessionId);
      return true;
    }

    function status(sessionId) {
      const state = states.get(text(sessionId));
      return state ? { ...state } : { sessionId: text(sessionId), status: 'idle', phase: null };
    }

    return Object.freeze({ acquire, advance, owns, release, retainBlocked, retainRecoverable, status, update });
  }

  function assertSynchronous(value, label) {
    if (value && typeof value.then === 'function') throw new Error(`${label} must be synchronous.`);
    return value;
  }

  function persistStrictCandidate({ storage, key, candidate, serialize = JSON.stringify }) {
    if (!storage || !text(key)) throw new Error('Strict persistence requires a storage target and key.');
    const serialized = serialize(candidate);
    const previous = storage.getItem(key);
    storage.setItem(key, serialized);
    return () => {
      if (previous === null) storage.removeItem(key);
      else storage.setItem(key, previous);
    };
  }

  function rollbackFailure(primaryError, rollbackErrors) {
    const error = new Error(
      `Atomic rollback failed after ${asError(primaryError).message}: ${rollbackErrors.map(item => item.message).join('; ')}`,
      { cause: asError(primaryError) }
    );
    error.code = 'atomic-rollback-failed';
    error.rollbackFailed = true;
    error.rollbackErrors = rollbackErrors;
    return error;
  }

  function persistApplyCandidate({ candidate, persist, apply, snapshot, restore, isCurrent = () => true }) {
    if (typeof persist !== 'function' || typeof apply !== 'function'
      || typeof snapshot !== 'function' || typeof restore !== 'function') {
      throw new Error('Atomic persist/apply requires persist, apply, snapshot, and restore functions.');
    }
    if (!isCurrent()) throw phaseError('commit', new Error('The active session changed before persistence.'));
    const previousMemory = assertSynchronous(snapshot(), 'Active session snapshot');
    let rollbackPersistence = null;
    try {
      const persistence = assertSynchronous(persist(candidate), 'Candidate persistence');
      rollbackPersistence = typeof persistence === 'function' ? persistence : persistence?.rollback;
    } catch (error) {
      throw phaseError('persist', error);
    }
    if (typeof rollbackPersistence !== 'function') {
      throw phaseError('commit', rollbackFailure(
        new Error('Candidate persistence did not provide a rollback function.'),
        [new Error('Persistence rollback is unavailable.')]
      ));
    }

    if (!isCurrent()) {
      const error = new Error('The active session changed before apply.');
      const rollbackErrors = [];
      try {
        assertSynchronous(rollbackPersistence(), 'Persistence rollback');
      } catch (rollbackError) {
        rollbackErrors.push(asError(rollbackError));
      }
      throw phaseError('commit', rollbackErrors.length ? rollbackFailure(error, rollbackErrors) : error);
    }

    try {
      assertSynchronous(apply(candidate), 'Candidate apply');
    } catch (error) {
      const rollbackErrors = [];
      try {
        assertSynchronous(restore(previousMemory), 'Active session rollback');
      } catch (rollbackError) {
        rollbackErrors.push(asError(rollbackError));
      }
      try {
        assertSynchronous(rollbackPersistence(), 'Persistence rollback');
      } catch (rollbackError) {
        rollbackErrors.push(asError(rollbackError));
      }
      throw phaseError('commit', rollbackErrors.length ? rollbackFailure(error, rollbackErrors) : error);
    }
    return candidate;
  }

  function presentOwned({ guard, ownership, isCurrent, present, onError = null }) {
    try {
      if (!guard?.owns(ownership) || !isCurrent()) {
        throw new Error('The active session changed before presentation.');
      }
      assertSynchronous(present(), 'Committed turn presentation');
      const outcome = createPresentationOutcome();
      guard.update(ownership, { presentation: outcome });
      return outcome;
    } catch (error) {
      const outcome = createPresentationOutcome(error);
      guard?.update(ownership, { presentation: outcome });
      if (guard?.owns(ownership) && isCurrent() && typeof onError === 'function') onError(outcome);
      return outcome;
    }
  }

  function commitCandidate({ guard, ownership, transaction, staged, preflight, persist, apply, snapshot, restore, isCurrent }) {
    if (!guard?.owns(ownership)) {
      return createRejectedResult({
        transactionId: transaction?.id || ownership?.token,
        baseRevision: staged?.base?.revision,
        phase: 'commit',
        error: new Error('Atomic transaction ownership was lost.')
      });
    }
    const transactionId = staged?.transactionId || transaction?.id || ownership.token;
    const baseRevision = Math.max(0, Number(staged?.base?.revision) || 0);
    guard.update(ownership, { transaction, staged });
    guard.advance(ownership, 'commit');
    try {
      assertSynchronous(preflight(), 'Commit preflight');
    } catch (error) {
      return createRejectedResult({
        transactionId,
        baseRevision,
        phase: 'commit',
        error,
        status: /changed|stale|conflict/i.test(error.message) ? 'conflict' : 'rejected'
      });
    }

    guard.advance(ownership, 'persist');
    try {
      persistApplyCandidate({
        candidate: staged.nextSession,
        persist,
        apply,
        snapshot,
        restore,
        isCurrent
      });
    } catch (error) {
      if (error.phase !== 'persist') {
        const result = createRejectedResult({ transactionId, baseRevision, phase: 'commit', error });
        if (error.rollbackFailed) guard.retainBlocked(ownership, { transaction, staged, result, error: result.error });
        return result;
      }
      const result = createRecoverableSaveResult({ transactionId, baseRevision, error });
      guard.retainRecoverable(ownership, { transaction, staged, result });
      return result;
    }
    guard.advance(ownership, 'commit');
    const result = createCommittedResult({ transactionId, baseRevision });
    guard.update(ownership, { result });
    return result;
  }

  return Object.freeze({
    CONTRACT_VERSION,
    ERROR_PHASES,
    GUARD_STATUSES,
    commitCandidate,
    createAtomicGuard,
    createCommittedResult,
    createPresentationOutcome,
    createRecoverableSaveResult,
    createRejectedResult,
    phaseError,
    persistApplyCandidate,
    presentOwned,
    persistStrictCandidate
  });
});
