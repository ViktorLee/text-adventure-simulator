import test from 'node:test';
import assert from 'node:assert/strict';
import runtime from '../src/runtime/world-continuity.js';

const clone = value => JSON.parse(JSON.stringify(value));

function makeSession() {
  return {
    turn: 9,
    player: { id: 'player', name: 'Student', skills: [], abilities: [],
      resources: [{ id: 'coin', name: 'Coin', current: 5 }], statuses: [] },
    actorInstances: [{
      instanceId: 'actor:mentor', name: 'Mentor', locationId: 'location:town', areaId: 'area:inn',
      skills: [], abilities: [], data: { mood: 'patient' }
    }],
    party: { memberActorIds: ['actor:mentor'] },
    locationState: {
      currentLocationId: 'location:town', currentAreaId: 'area:inn',
      discoveredLocationIds: ['location:town'], visitedAreaIds: ['area:inn'], sessionAreaOverlays: {
        'area:inn': { name: 'Inn', locationId: 'location:town' }
      }
    },
    canon: { events: [] }
  };
}

function locationOp() {
  return {
    kind: 'location.create', evidenceRefs: ['record:map-clue'],
    location: {
      id: 'location:cellar', name: 'The Archive Cellar',
      areas: [
        { id: 'area:cellar-stair', name: 'Cellar Stairs', summary: 'Dusty stone steps.',
          exits: [{ id: 'area:cellar-records', name: 'Records Room' }, { id: 'area:inn', name: 'The Inn' }] },
        { id: 'area:cellar-records', name: 'Records Room', exits: [{ id: 'area:cellar-stair', name: 'Cellar Stairs' }] }
      ]
    }
  };
}

function learningOp() {
  return { kind: 'actor.learn', actorId: 'player', entryKind: 'skill',
    entry: { id: 'skill:quiet-step', name: 'Quiet Step', modifier: 2, description: 'Move quietly on loose gravel.' },
    sourceRefs: ['actor:mentor', 'record:lesson'] };
}

test('a sourced new location persists its graph and feeds the existing area overlays', () => {
  const session = makeSession();
  const result = runtime.applyLocationCreate(session, locationOp());
  assert.equal(result.id, 'location:cellar');
  assert.equal(session.locationState.currentLocationId, 'location:town');
  assert.deepEqual(session.locationState.discoveredLocationIds, ['location:town']);
  const reopened = JSON.parse(JSON.stringify(session));
  const catalog = runtime.locationCatalog(reopened, [{ id: 'location:town', name: 'Town', areas: [{ id: 'area:inn', name: 'Inn', exits: [] }] }]);
  assert.deepEqual(catalog.map(location => location.id), ['location:town', 'location:cellar']);
  const overlays = runtime.projectAreaOverlays(reopened);
  assert.equal(overlays['area:cellar-records'].name, 'Records Room');
  assert.equal(overlays['area:cellar-records'].locationName, 'The Archive Cellar');
  assert.equal(overlays['area:cellar-stair'].exits[0].id, 'area:cellar-records');
  result.areas[0].name = 'Changed return value';
  assert.equal(session.locationState.sessionLocations[0].areas[0].name, 'Cellar Stairs');
});

test('location/area collisions, unknown exits and unsafe keys reject before mutating the Session', () => {
  const cases = [
    ['location-id-conflict', op => { op.location.id = 'location:town'; }],
    ['location-area-id-conflict', op => { op.location.areas[0].id = 'area:inn'; }],
    ['location-area-id-conflict', op => { op.location.areas[1].id = op.location.areas[0].id; }],
    ['location-exit-invalid', op => { op.location.areas[0].exits[0].id = 'area:missing'; }],
    ['world-reference-invalid', op => { op.location.areas[0].id = '__proto__'; }],
    ['world-data-key-invalid', op => { op.location.areas[0].data = JSON.parse('{"__proto__":{"polluted":true}}'); }],
    ['location-source-required', op => { op.evidenceRefs = []; }]
  ];
  for (const [code, modify] of cases) {
    const session = makeSession();
    const before = clone(session);
    const op = locationOp();
    modify(op);
    assert.throws(() => runtime.applyLocationCreate(session, op), { code });
    assert.deepEqual(session, before);
  }
  assert.equal({}.polluted, undefined);
});

test('authored location and area identities are checked when their source catalog is supplied', () => {
  const session = makeSession();
  const before = clone(session);
  const base = [{ id: 'location:unseen', name: 'Unseen', areas: [{ id: 'area:cellar-records', name: 'Old Room', exits: [] }] }];
  assert.throws(() => runtime.applyLocationCreate(session, locationOp(), { locations: base }), { code: 'location-area-id-conflict' });
  assert.deepEqual(session, before);
  const op = locationOp();
  op.location.id = 'location:unseen';
  assert.throws(() => runtime.applyLocationCreate(session, op, { locations: base }), { code: 'location-id-conflict' });
  assert.deepEqual(session, before);
});

test('learning stores one sourced skill for later checks and retains it on reopen', () => {
  const session = makeSession();
  const learned = runtime.applyLearning(session, learningOp());
  assert.equal(learned.modifier, 2);
  assert.deepEqual(learned.sourceRefs, ['actor:mentor', 'record:lesson']);
  const reopened = JSON.parse(JSON.stringify(session));
  assert.deepEqual(reopened.player.skills, [learned]);
  const before = clone(session);
  assert.throws(() => runtime.applyLearning(session, learningOp()), { code: 'learning-entry-conflict' });
  assert.deepEqual(session, before);
  assert.equal(session.player.resources[0].current, 5);
  assert.equal(session.player.progression, undefined);
});

test('a companion can learn a sourced ability without changing the Player or inventing levels', () => {
  const session = makeSession();
  const op = {
    ...learningOp(), actorId: 'actor:mentor', entryKind: 'ability',
    entry: { id: 'ability:ward', name: 'Ward', damage: 3, cost: { resourceId: 'focus', amount: 1 } }
  };
  runtime.applyLearning(session, op);
  assert.equal(session.actorInstances[0].abilities[0].id, 'ability:ward');
  assert.deepEqual(session.player.skills, []);
  assert.equal(session.actorInstances[0].progression, undefined);
});

test('missing source, unknown Actor and malformed mechanical value leave no partial learning', () => {
  for (const [code, modify] of [
    ['learning-source-required', op => { op.sourceRefs = []; }],
    ['learning-actor-missing', op => { op.actorId = 'actor:missing'; }],
    ['learning-entry-invalid', op => { op.entry.modifier = 'many'; }],
    ['world-data-key-invalid', op => { op.entry.data = JSON.parse('{"constructor":{"prototype":{"polluted":true}}}'); }]
  ]) {
    const session = makeSession();
    const before = clone(session);
    const op = learningOp();
    modify(op);
    assert.throws(() => runtime.applyLearning(session, op), { code });
    assert.deepEqual(session, before);
  }
});

test('only explicit world minutes, hours and days change the world clock; turns retain mechanical meaning', () => {
  const session = makeSession();
  runtime.applyWorldTime(session, { amount: 30, unit: 'minute' });
  runtime.applyWorldTime(session, { amount: 2, unit: 'hour' });
  runtime.applyWorldTime(session, { amount: 1, unit: 'day' });
  assert.deepEqual(session.worldClock, { elapsedMinutes: 1590 });
  const before = clone(session);
  assert.deepEqual(runtime.applyWorldTime(session, { amount: 50, unit: 'turn' }), { elapsedMinutes: 1590, advancedMinutes: 0 });
  assert.deepEqual(session, before);
  assert.equal(session.turn, 9);
  const old = makeSession();
  runtime.applyWorldTime(old, { amount: 1, unit: 'turn' });
  assert.equal(old.worldClock, undefined);
});

test('world time rejects negative or overflowing input before changing clock or mechanical turn', () => {
  const session = makeSession();
  session.worldClock = { elapsedMinutes: Number.MAX_SAFE_INTEGER };
  const before = clone(session);
  assert.throws(() => runtime.applyWorldTime(session, { amount: 1, unit: 'minute' }), { code: 'world-clock-overflow' });
  assert.throws(() => runtime.applyWorldTime(session, { amount: -1, unit: 'hour' }), { code: 'world-time-invalid' });
  assert.deepEqual(session, before);
});

test('a companion staying duty is explicit and persists under the existing Actor data field', () => {
  const session = makeSession();
  assert.equal(runtime.applyPartyStay(session, { actorId: 'actor:mentor', staying: true }), 'stay');
  assert.deepEqual(session.actorInstances[0].data, { mood: 'patient', partyDuty: 'stay' });
  const reopened = JSON.parse(JSON.stringify(session));
  assert.equal(reopened.actorInstances[0].data.partyDuty, 'stay');
  assert.equal(reopened.actorInstances[0].locationId, 'location:town');
  assert.equal(runtime.applyPartyStay(session, { actorId: 'actor:mentor', staying: false }), 'follow');
  const before = clone(session);
  assert.throws(() => runtime.applyPartyStay(session, { actorId: 'player', staying: true }), { code: 'party-stay-actor-invalid' });
  assert.deepEqual(session, before);
});
