import test from 'node:test';
import assert from 'node:assert/strict';
import runtime from '../src/runtime/encounter-runtime.js';
import lifecycle from '../src/runtime/status-lifecycle.js';

const clone = value => JSON.parse(JSON.stringify(value));

function makeSession(guardCount = 2) {
  const actor = (id, name) => ({
    instanceId: id, templateId: 'template:' + id, name, presence: 'present',
    locationId: 'location:archive', areaId: 'area:records',
    capabilities: { canMove: true, canRespond: true },
    resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 12, max: 12, min: 0 }],
    statuses: [], skills: [], abilities: []
  });
  return {
    turn: 5,
    player: { id: 'player:hero', name: 'Hero', capabilities: { canRespond: true },
      resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 12, max: 12, min: 0 }],
      statuses: [], skills: [], abilities: [], inventory: [], equipment: [] },
    actorInstances: [actor('actor:companion', 'Companion'),
      ...Array.from({ length: guardCount }, (_, index) => actor('actor:guard:' + (index + 1), 'Guard ' + (index + 1)))],
    party: { memberActorIds: ['actor:companion'] },
    locationState: { currentLocationId: 'location:archive', currentAreaId: 'area:records' }
  };
}

function start(session) {
  return runtime.createEncounter(session, {
    id: 'encounter:ledger', objective: 'Retrieve the ledger and withdraw.',
    participants: [
      { actorId: session.player.id, side: 'player' },
      { actorId: 'actor:companion', side: 'ally', goal: 'Take the ledger.' },
      ...session.actorInstances.filter(actor => actor.instanceId !== 'actor:companion')
        .map(actor => ({ actorId: actor.instanceId, side: 'opponent', goal: 'Protect the archive.' }))
    ]
  });
}

function act(session, encounter, receipt, extra = {}) {
  return runtime.advanceEncounter(session, encounter, {
    actorId: encounter.order[encounter.cursor], actionToken: encounter.actionToken,
    transactionId: 'tx:' + encounter.round + ':' + encounter.cursor, receipt, ...extra
  });
}

test('a round offers one action to Player, DM companion and both guards, then one lifecycle boundary', () => {
  const session = makeSession();
  const original = clone(session);
  let encounter = start(session);
  const actors = [];
  let boundaries = 0;
  do {
    actors.push(runtime.currentActor(session, encounter).id || runtime.currentActor(session, encounter).instanceId);
    const next = act(session, encounter, { summary: actors.length === 2 ? 'Companion takes the ledger.' : 'An action resolves.' });
    boundaries += Number(next.lifecycleRequired);
    encounter = next.encounter;
  } while (encounter.round === 1);
  assert.deepEqual(actors, ['player:hero', 'actor:companion', 'actor:guard:1', 'actor:guard:2']);
  assert.equal(boundaries, 1);
  assert.equal(encounter.round, 2);
  assert.equal(encounter.cursor, 0);
  assert.equal(session.turn, 5);
  assert.deepEqual(session, original);
  const projection = runtime.projectEncounter(session, encounter);
  assert.deepEqual(projection.participants.map(participant => participant.controller), ['player', 'dm', 'dm', 'dm']);
});

test('same action receipt replays without permission advancement or repeated lifecycle', () => {
  const session = makeSession();
  const encounter = start(session);
  const action = { actorId: session.player.id, actionToken: encounter.actionToken,
    transactionId: 'tx:player', receipt: { kind: 'cover', summary: 'Kick a desk in front of the guards.' } };
  const first = runtime.advanceEncounter(session, encounter, action);
  const replay = runtime.advanceEncounter(session, first.encounter, clone(action));
  assert.equal(replay.replayed, true);
  assert.equal(replay.lifecycleRequired, false);
  assert.deepEqual(replay.encounter, first.encounter);
  const saved = clone(first.encounter);
  assert.throws(() => runtime.advanceEncounter(session, first.encounter, { ...action, transactionId: 'tx:other' }),
    { code: 'encounter-action-conflict' });
  assert.throws(() => runtime.advanceEncounter(session, first.encounter, {
    ...action, actorId: 'actor:companion', actionToken: first.encounter.actionToken + ':old'
  }), { code: 'encounter-action-stale' });
  assert.deepEqual(first.encounter, saved);
});

test('save and reopen preserves the exact companion action permission and committed player result', () => {
  const session = makeSession();
  const first = act(session, start(session), { summary: 'The Player creates cover.' }).encounter;
  const reopened = JSON.parse(JSON.stringify({ ...session, encounter: first }));
  assert.equal(runtime.currentActor(reopened, reopened.encounter).instanceId, 'actor:companion');
  assert.deepEqual(runtime.validateActionToken(reopened.encounter, {
    actorId: 'actor:companion', actionToken: first.actionToken
  }), { actorId: 'actor:companion', actionToken: first.actionToken, round: 1 });
  assert.equal(reopened.encounter.receipts[0].result.summary, 'The Player creates cover.');
  const ended = act(reopened, reopened.encounter, { summary: 'The companion escapes with the ledger.' },
    { outcome: 'The party recovered the ledger and withdrew.' }).encounter;
  assert.equal(ended.status, 'resolved');
  assert.equal(runtime.currentActor(reopened, ended), null);
  assert.throws(() => runtime.validateActionToken(ended, {
    actorId: 'actor:guard:1', actionToken: ended.actionToken
  }), { code: 'encounter-resolved' });
});

test('new incapacitation is skipped and a dead Actor cannot spend a saved token', () => {
  const session = makeSession();
  let encounter = act(session, start(session), { summary: 'Player attacks.' }).encounter;
  session.actorInstances[0].capabilities.canRespond = false;
  const synchronized = runtime.syncEncounter(session, encounter);
  encounter = synchronized.encounter;
  assert.equal(runtime.currentActor(session, encounter).instanceId, 'actor:guard:1');
  assert.equal(synchronized.lifecycleRequired, false);
  session.actorInstances[1].resources[0].current = 0;
  const unchanged = clone(encounter);
  assert.throws(() => act(session, encounter, {}), { code: 'encounter-actor-unavailable' });
  assert.deepEqual(encounter, unchanged);
  encounter = runtime.syncEncounter(session, encounter).encounter;
  assert.equal(runtime.currentActor(session, encounter).instanceId, 'actor:guard:2');
});

test('two or three guards produce exactly one poison pulse and expiry per round', () => {
  const results = [2, 3].map(guardCount => {
    const session = makeSession(guardCount);
    session.player.statuses = [{
      id: 'status:poison', name: 'Poison', source: 'rule', expiresAtTurn: 6,
      data: { periodicResourceEffects: [{ resourceId: 'hp', mode: 'flat', amount: -2 }] }
    }];
    let encounter = start(session);
    const ops = [];
    let calls = 0;
    while (encounter.round === 1) {
      const result = act(session, encounter, {});
      encounter = result.encounter;
      if (result.lifecycleRequired) {
        calls += 1;
        const planned = lifecycle.planStatusLifecycleOps({ session, turn: session.turn + 1, transactionId: 'tx:round' });
        assert.deepEqual(planned.diagnostics, []);
        ops.push(...planned.ops);
      }
    }
    const replayAction = encounter.receipts.at(-1);
    const replay = runtime.advanceEncounter(session, encounter, {
      actorId: replayAction.actorId, actionToken: replayAction.actionToken,
      transactionId: replayAction.transactionId, receipt: replayAction.result
    });
    assert.equal(replay.lifecycleRequired, false);
    return { calls, ops: ops.map(op => ({ kind: op.kind, actorId: op.actorId, delta: op.delta, statusId: op.statusId })) };
  });
  assert.deepEqual(results[0], results[1]);
  assert.deepEqual(results[0], {
    calls: 1, ops: [
      { kind: 'resource.adjust', actorId: 'player:hero', delta: -2, statusId: undefined },
      { kind: 'status.remove', actorId: 'player:hero', delta: undefined, statusId: 'status:poison' }
    ]
  });
});

test('receipts retain only the current and previous round; duplicate audit belongs to transactions', () => {
  const session = makeSession();
  let encounter = start(session);
  while (encounter.round < 6) encounter = act(session, encounter, {}).encounter;
  assert.equal(encounter.receipts.length, encounter.order.length);
  assert.ok(encounter.receipts.every(receipt => receipt.round === 5));
});

test('foreign, duplicate or remote participants cannot create a physical encounter', () => {
  const session = makeSession();
  const original = clone(session);
  assert.throws(() => runtime.createEncounter(session, {
    id: 'bad', participants: [{ actorId: session.player.id, side: 'player' }, { actorId: 'missing', side: 'opponent' }]
  }), { code: 'encounter-actor-missing' });
  session.actorInstances[0].locationId = 'location:elsewhere';
  assert.throws(() => start(session), { code: 'encounter-actor-not-present' });
  session.actorInstances[0].locationId = original.actorInstances[0].locationId;
  assert.deepEqual(session, original);
});

test('post-action candidate skips a downed opponent while preserving the acting Actor permission', () => {
  const before = makeSession();
  const encounter = start(before);
  const candidate = clone(before);
  candidate.player.resources[0].current = 0;
  candidate.actorInstances[1].resources[0].current = 0;
  const result = act(before, encounter, { summary: 'The Player takes a risk and falls after disabling a guard.' },
    { candidateSession: candidate });
  assert.equal(runtime.currentActor(candidate, result.encounter).instanceId, 'actor:companion');
  const companionResult = act(candidate, result.encounter, { summary: 'The companion retreats toward the exit.' });
  assert.equal(runtime.currentActor(candidate, companionResult.encounter).instanceId, 'actor:guard:2');
  assert.equal(before.player.resources[0].current, 12);
  assert.equal(before.actorInstances[1].resources[0].current, 12);
});

test('replaying a resolved receipt cannot replace the agreed encounter outcome', () => {
  const session = makeSession();
  const encounter = start(session);
  const action = { actorId: session.player.id, actionToken: encounter.actionToken,
    transactionId: 'tx:withdraw', receipt: { summary: 'The Player withdraws.' }, outcome: 'The party escaped.' };
  const ended = runtime.advanceEncounter(session, encounter, action).encounter;
  const replay = runtime.advanceEncounter(session, ended, clone(action));
  assert.equal(replay.replayed, true);
  assert.throws(() => runtime.advanceEncounter(session, ended, { ...action, outcome: 'All guards were killed.' }),
    { code: 'encounter-action-conflict' });
});
