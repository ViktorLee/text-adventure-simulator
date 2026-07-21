(function attachAtomicGuardRuntime(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureAtomicGuard = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createAtomicGuardRuntime() {
  'use strict';

  const CONTRACT_VERSION = 2;
  const GUARD_STATUSES = Object.freeze(['idle', 'active', 'recoverable-save-error']);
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

    function release(ownership) {
      if (!owns(ownership)) return false;
      const state = states.get(ownership.sessionId);
      if (state.status === 'recoverable-save-error') return false;
      states.delete(ownership.sessionId);
      return true;
    }

    function status(sessionId) {
      const state = states.get(text(sessionId));
      return state ? { ...state } : { sessionId: text(sessionId), status: 'idle', phase: null };
    }

    return Object.freeze({ acquire, advance, owns, release, retainRecoverable, status, update });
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

  function commitCandidate({ guard, ownership, transaction, staged, preflight, persist, apply }) {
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

    let rollbackPersistence = null;
    guard.advance(ownership, 'persist');
    try {
      const persistence = assertSynchronous(persist(staged.nextSession), 'Candidate persistence');
      rollbackPersistence = typeof persistence === 'function' ? persistence : persistence?.rollback;
    } catch (error) {
      const result = createRecoverableSaveResult({ transactionId, baseRevision, error });
      guard.retainRecoverable(ownership, { transaction, staged, result });
      return result;
    }

    guard.advance(ownership, 'commit');
    try {
      assertSynchronous(apply(staged.nextSession), 'Candidate apply');
    } catch (error) {
      try {
        if (typeof rollbackPersistence === 'function') rollbackPersistence();
      } catch {}
      return createRejectedResult({ transactionId, baseRevision, phase: 'commit', error });
    }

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
    persistStrictCandidate
  });
});
