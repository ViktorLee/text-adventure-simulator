const assert = require('node:assert/strict');
const test = require('node:test');
const atomic = require('../src/runtime/atomic-guard.js');
const contracts = require('../src/runtime/contract-runtime.js');
const saveFailureFixture = require('./fixtures/refactor/save-failure.json');

function stagedFixture() {
  return {
    transactionId: saveFailureFixture.transactionId,
    base: { revision: saveFailureFixture.baseRevision, turn: 2, updatedAt: '2026-07-21T01:00:00.000Z' },
    nextSession: { id: 'session:atomic', gm: { revision: saveFailureFixture.baseRevision + 1 }, turn: 3 }
  };
}

test('per-session ownership guards double opening and submit acquisition', () => {
  let token = 0;
  const guard = atomic.createAtomicGuard({ tokenFactory: id => `${id}:token:${++token}` });
  const opening = guard.acquire('session:atomic', { kind: 'opening' });
  assert.ok(opening);
  assert.equal(guard.acquire('session:atomic', { kind: 'opening' }), null);
  assert.equal(guard.acquire('session:atomic', { kind: 'turn' }), null);
  assert.equal(guard.status('session:atomic').status, 'active');
});

test('an old finally cannot release a newer transaction ownership token', () => {
  let token = 0;
  const guard = atomic.createAtomicGuard({ tokenFactory: id => `${id}:token:${++token}` });
  const first = guard.acquire('session:atomic');
  assert.equal(guard.release(first), true);
  const second = guard.acquire('session:atomic');
  assert.ok(second);
  assert.equal(guard.release(first), false);
  assert.equal(guard.status('session:atomic').token, second.token);
  assert.equal(guard.status('session:atomic').status, 'active');
});

test('commit candidate executes preflight, persistence, and apply synchronously in order', () => {
  const guard = atomic.createAtomicGuard({ tokenFactory: () => 'owner:success' });
  const ownership = guard.acquire('session:atomic');
  const staged = stagedFixture();
  const order = [];
  let active = { revision: 4 };
  let stored = { revision: 4 };
  const result = atomic.commitCandidate({
    guard,
    ownership,
    transaction: { id: staged.transactionId },
    staged,
    preflight: () => { order.push('preflight'); },
    persist: candidate => {
      order.push('persist');
      const previous = stored;
      stored = candidate;
      return () => { stored = previous; };
    },
    apply: candidate => {
      order.push('apply');
      active = candidate;
    },
    snapshot: () => active,
    restore: previous => { active = previous; },
    isCurrent: () => true
  });
  assert.deepEqual(order, ['preflight', 'persist', 'apply']);
  assert.equal(active, staged.nextSession);
  assert.equal(stored, staged.nextSession);
  assert.equal(result.status, 'committed');
  assert.equal(contracts.validateContract('turnCommitResult', result).ok, true);
});

test('save failure preserves old memory and storage and retains a recoverable candidate', () => {
  const guard = atomic.createAtomicGuard({ tokenFactory: () => 'owner:recoverable' });
  const ownership = guard.acquire('session:atomic');
  const staged = stagedFixture();
  const oldActive = { revision: 4 };
  const oldStored = '{"revision":4}';
  let active = oldActive;
  let stored = oldStored;
  const result = atomic.commitCandidate({
    guard,
    ownership,
    transaction: { id: staged.transactionId },
    staged,
    preflight: () => true,
    persist: () => {
      stored = oldStored;
      throw new Error('quota denied');
    },
    apply: candidate => { active = candidate; },
    snapshot: () => active,
    restore: previous => { active = previous; },
    isCurrent: () => true
  });
  assert.equal(active, oldActive);
  assert.equal(stored, oldStored);
  assert.equal(result.status, 'recoverable-save-error');
  assert.equal(contracts.validateContract('turnCommitResult', result).ok, true);
  const state = guard.status('session:atomic');
  assert.equal(state.status, 'recoverable-save-error');
  assert.equal(state.staged, staged);
  assert.equal(state.transaction.id, staged.transactionId);
  assert.equal(guard.release(ownership), false);
  assert.equal(guard.acquire('session:atomic'), null);
  assert.equal(saveFailureFixture.expected.uiState, state.status);
  assert.equal(saveFailureFixture.expected.turnNotAvailableForNextInput, true);
});

test('strict storage persistence leaves the previous value intact when setItem fails', () => {
  let stored = '{"revision":4}';
  const storage = {
    getItem: () => stored,
    setItem: () => { throw new Error('quota denied'); },
    removeItem: () => { stored = null; }
  };
  assert.throws(() => atomic.persistStrictCandidate({
    storage,
    key: 'session',
    candidate: { revision: 5 }
  }), /quota denied/);
  assert.equal(stored, '{"revision":4}');
});

test('partial apply failure restores both active memory and persisted authority', () => {
  const guard = atomic.createAtomicGuard({ tokenFactory: () => 'owner:apply-failure' });
  const ownership = guard.acquire('session:atomic');
  const staged = stagedFixture();
  const oldActive = { revision: 4, nested: { value: 'old' } };
  const oldStored = JSON.stringify(oldActive);
  const active = structuredClone(oldActive);
  let stored = oldStored;
  const result = atomic.commitCandidate({
    guard,
    ownership,
    transaction: { id: staged.transactionId },
    staged,
    preflight: () => true,
    persist: candidate => {
      const previous = stored;
      stored = JSON.stringify(candidate);
      return () => { stored = previous; };
    },
    apply: () => {
      active.revision = 5;
      active.nested.value = 'polluted';
      throw new Error('apply exploded after mutation');
    },
    snapshot: () => structuredClone(active),
    restore: previous => {
      Object.keys(active).forEach(key => { delete active[key]; });
      Object.assign(active, structuredClone(previous));
    },
    isCurrent: () => true
  });
  assert.equal(result.status, 'rejected');
  assert.equal(result.error.phase, 'commit');
  assert.deepEqual(active, oldActive);
  assert.equal(stored, oldStored);
  assert.equal(guard.status('session:atomic').status, 'active');
  assert.equal(guard.release(ownership), true);
});

test('rollback failure retains an explicit blocking guard state', () => {
  const guard = atomic.createAtomicGuard({ tokenFactory: () => 'owner:rollback-failure' });
  const ownership = guard.acquire('session:atomic');
  const staged = stagedFixture();
  let stored = 'old';
  const result = atomic.commitCandidate({
    guard,
    ownership,
    transaction: { id: staged.transactionId },
    staged,
    preflight: () => true,
    persist: () => {
      stored = 'candidate';
      return () => { stored = 'old'; };
    },
    apply: () => { throw new Error('partial apply'); },
    snapshot: () => ({ revision: 4 }),
    restore: () => { throw new Error('memory rollback denied'); },
    isCurrent: () => true
  });
  assert.equal(stored, 'old');
  assert.equal(result.status, 'rejected');
  assert.equal(result.error.code, 'atomic-rollback-failed');
  assert.equal(guard.status('session:atomic').status, 'blocked');
  assert.equal(guard.release(ownership), false);
  assert.equal(guard.acquire('session:atomic'), null);
});

test('hydration persistence failure leaves the active session untouched and never applies', () => {
  const oldActive = { revision: 4, world: { title: 'Old' } };
  const active = structuredClone(oldActive);
  let applied = false;
  assert.throws(() => atomic.persistApplyCandidate({
    candidate: { revision: 5, world: { title: 'Hydrated' } },
    persist: () => { throw new Error('quota denied'); },
    apply: () => { applied = true; },
    snapshot: () => structuredClone(active),
    restore: previous => Object.assign(active, previous),
    isCurrent: () => true
  }), error => error.phase === 'persist' && /quota denied/.test(error.message));
  assert.deepEqual(active, oldActive);
  assert.equal(applied, false);
});

test('session switch after persistence rolls storage back and prevents apply', () => {
  let current = true;
  let stored = 'old';
  let applied = false;
  assert.throws(() => atomic.persistApplyCandidate({
    candidate: { revision: 5 },
    persist: () => {
      stored = 'candidate';
      current = false;
      return () => { stored = 'old'; };
    },
    apply: () => { applied = true; },
    snapshot: () => ({ revision: 4 }),
    restore: () => {},
    isCurrent: () => current
  }), error => error.phase === 'commit' && /changed before apply/.test(error.message));
  assert.equal(stored, 'old');
  assert.equal(applied, false);
});

test('commit conflicts and all deterministic error phases remain classified', () => {
  const guard = atomic.createAtomicGuard({ tokenFactory: () => 'owner:conflict' });
  const ownership = guard.acquire('session:atomic');
  const staged = stagedFixture();
  const conflict = atomic.commitCandidate({
    guard,
    ownership,
    transaction: { id: staged.transactionId },
    staged,
    preflight: () => { throw new Error('The session changed while this turn was being generated.'); },
    persist: () => { throw new Error('must not persist'); },
    apply: () => { throw new Error('must not apply'); }
  });
  assert.equal(conflict.status, 'conflict');
  assert.equal(conflict.error.phase, 'commit');
  assert.equal(contracts.validateContract('turnCommitResult', conflict).ok, true);

  for (const phase of ['hydrate', 'plan', 'narrate', 'validate', 'commit', 'present']) {
    const rejected = atomic.createRejectedResult({
      transactionId: `tx:${phase}`,
      baseRevision: 4,
      phase,
      error: new Error(`${phase} failed`)
    });
    assert.equal(rejected.error.phase, phase);
    assert.equal(contracts.validateContract('turnCommitResult', rejected).ok, true);
  }
});

test('presentation failure stays separate from an already committed result', () => {
  const committed = atomic.createCommittedResult({ transactionId: 'tx:present', baseRevision: 9 });
  const presentation = atomic.createPresentationOutcome(new Error('render exploded'));
  assert.equal(committed.status, 'committed');
  assert.equal(committed.persistence.status, 'saved');
  assert.equal(contracts.validateContract('turnCommitResult', committed).ok, true);
  assert.equal(presentation.ok, false);
  assert.equal(presentation.error.phase, 'present');
  assert.equal(Object.hasOwn(committed, 'error'), false);
});

test('owned presentation reports render failure without fallback and ignores superseded sessions', () => {
  const guard = atomic.createAtomicGuard({ tokenFactory: () => 'owner:present' });
  const ownership = guard.acquire('session:atomic');
  let current = true;
  let presented = 0;
  let fallback = 0;
  const failed = atomic.presentOwned({
    guard,
    ownership,
    isCurrent: () => current,
    present: () => {
      presented += 1;
      throw new Error('render exploded');
    },
    onError: () => { fallback += 1; }
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.error.phase, 'present');
  assert.equal(presented, 1);
  assert.equal(fallback, 1);

  current = false;
  const superseded = atomic.presentOwned({
    guard,
    ownership,
    isCurrent: () => current,
    present: () => { presented += 1; },
    onError: () => { fallback += 1; }
  });
  assert.equal(superseded.ok, false);
  assert.equal(presented, 1);
  assert.equal(fallback, 1);
});
