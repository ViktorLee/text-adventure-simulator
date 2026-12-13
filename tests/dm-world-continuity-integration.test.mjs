import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runDmTurn } from '../scripts/dm-director.mjs';

const require = createRequire(import.meta.url);
const { createBrowserSession } = require('./e2e/fixtures.cjs');
const sessionRuntime = require('../src/session-runtime.js');
const sessions = require('../src/runtime/session-v2.js');
const gm = require('../src/gm-runtime.js');
const dm = require('../src/runtime/dm-runtime.js');
const world = require('../src/runtime/world-continuity.js');
const contexts = require('../src/runtime/context-builder.js');

const now = '2026-11-02T10:00:00.000Z';
const baseLocations = [{
  id: 'location:harbor', name: 'Harbor', areas: [
    { id: 'area:hearth', name: 'Hearth', exits: [{ id: 'area:pier' }] },
    { id: 'area:pier', name: 'Pier', exits: [{ id: 'area:hearth' }] }
  ]
}];
const effects = (...rows) => ({ type: 'effects', effects: rows });

function fixture() {
  const session = createBrowserSession({ runtimeV2: true });
  session.settings.uiLanguage = 'en';
  session.settings.narrativeLanguage = 'en';
  session.quests = [];
  return session;
}
function actor(session, id, name, canMove = true) {
  return {
    instanceId: id, templateId: 'template:' + id, name, presence: 'present',
    locationId: session.locationState.currentLocationId, areaId: session.locationState.currentAreaId,
    hardFacts: [], capabilities: { canMove, canSpeak: true, canRespond: true },
    resources: [], skills: [], abilities: [], statuses: [], controlledItems: {}, knowledge: [], relationships: {}
  };
}
function context(session) {
  const catalog = world.locationCatalog(session, baseLocations);
  const graph = sessionRuntime.locationGraph(session);
  const locationByArea = Object.fromEntries(graph.nodes.map(area => [area.id, session.locationState.currentLocationId]));
  for (const location of catalog) for (const area of location.areas || []) locationByArea[area.id] = location.id;
  return {
    locationCatalog: baseLocations,
    world: { worldMap: { locations: baseLocations } },
    resolverContext: {
      locationCatalog: catalog, locationByArea,
      reachableLocationIds: catalog.map(location => location.id),
      reachableAreaIds: graph.exits.map(area => area.id)
    }
  };
}
function begin(session, suffix, actions, action = 'I continue the journey.') {
  const before = structuredClone(session);
  const transaction = gm.beginDmTurnV2(session, {
    action, transactionId: 'tx:continuity:' + suffix, dmDecision: { actions }, now
  }, sessionRuntime, context(session));
  assert.deepEqual(session, before, 'DM execution must not mutate the saved source.');
  return transaction;
}
function stage(session, transaction, text = 'The journey continues.') {
  const before = structuredClone(session);
  const result = {
    turnPlan: { id: transaction.id },
    draft: {
      blocks: [{ id: 'continuity-b1', type: 'narration', characterActions: [], text }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, ['continuity-b1']]))
    }
  };
  const staged = gm.stageTurnV2(transaction, result, sessionRuntime, session);
  assert.deepEqual(session, before, 'GM staging must leave the prior committed session untouched.');
  const validation = sessions.validateSessionV2(staged.nextSession);
  assert.equal(validation.ok, true, JSON.stringify(validation.errors));
  return staged;
}
function reopen(session) {
  const saved = sessionRuntime.buildSavePayload(session);
  const restored = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(saved.state)));
  const validation = sessions.validateSessionV2(restored);
  assert.equal(validation.ok, true, JSON.stringify(validation.errors));
  return restored;
}
function stepApplied(transaction, index = 0) {
  assert.equal(transaction.dmReceipt.steps[index]?.status, 'applied', JSON.stringify(transaction.dmReceipt));
}

test('an interrupted trip records elapsed world time and the obstruction without arriving', () => {
  const session = fixture();
  const beforeLocation = structuredClone(session.locationState);
  const transaction = begin(session, 'interrupted', [effects(
    { kind: 'time.advance', amount: 45, unit: 'minute' },
    { kind: 'fact.assert', fact: { id: 'fact:road-blocked', text: 'A fallen tree blocks the road.', visibility: 'public' } }
  )], 'I begin the trip, but the road is blocked before arrival.');
  stepApplied(transaction);
  assert.ok(!transaction.resolution.approvedOps.some(op => op.kind === 'player.move'));
  const next = stage(session, transaction, 'A fallen tree blocks the road before the destination.').nextSession;
  assert.equal(next.locationState.currentLocationId, beforeLocation.currentLocationId);
  assert.equal(next.locationState.currentAreaId, beforeLocation.currentAreaId);
  assert.equal(next.worldClock.elapsedMinutes, 45);
  assert.ok(next.canon.events.some(event => event.kind === 'time-advance' && event.amount === 45 && event.unit === 'minute'));
  assert.ok(next.canon.facts.some(fact => fact.id === 'fact:road-blocked'));
  const saved = reopen(next);
  assert.equal(saved.locationState.currentLocationId, beforeLocation.currentLocationId);
  assert.equal(saved.worldClock.elapsedMinutes, 45);
});

test('new location is queryable after save, then formal travel reaches it and survives another reopen', () => {
  let session = fixture();
  const destination = {
    id: 'location:cliff', name: 'Cliff Archive',
    areas: [{ id: 'area:cliff', name: 'Archive Door', summary: 'A narrow entrance.', exits: [{ id: 'area:hearth' }] }]
  };
  const creation = begin(session, 'create-location', [effects({
    kind: 'location.create', sourceRefs: ['record:map-clue'], location: destination
  })], 'I record the archive marked on the map.');
  stepApplied(creation);
  session = reopen(stage(session, creation, 'The map marks the Cliff Archive.').nextSession);
  assert.equal(session.locationState.currentLocationId, 'location:harbor');
  const available = dm.queryContext(session, { locationCatalog: baseLocations }, { kind: 'locations' });
  assert.deepEqual(available.find(location => location.id === destination.id), destination);
  const travel = begin(session, 'travel-to-created', [{
    type: 'travel', targetIds: [destination.id],
    parameters: { travelMode: 'location', locationId: destination.id, areaId: 'area:cliff' },
    description: 'Travel to the Cliff Archive.'
  }], 'I travel to the Cliff Archive.');
  stepApplied(travel);
  assert.ok(travel.resolution.approvedOps.some(op => op.kind === 'player.move' && op.locationId === destination.id));
  session = reopen(stage(session, travel, 'The traveler arrives at the Cliff Archive.').nextSession);
  assert.equal(session.locationState.currentLocationId, destination.id);
  assert.equal(session.locationState.currentAreaId, 'area:cliff');
  assert.deepEqual(dm.queryContext(session, { locationCatalog: baseLocations }, { kind: 'locations' }).find(location => location.id === destination.id), destination);
});

test('stay duty and an immobile companion stay behind while a following companion moves', () => {
  let session = fixture();
  const companions = [
    actor(session, 'actor:stay', 'Staying'),
    actor(session, 'actor:follow', 'Following'),
    actor(session, 'actor:trapped', 'Trapped', false)
  ];
  companions[1].data = { partyDuty: 'stay' };
  session.actorInstances = companions;
  session.scene.actorInstanceIds = companions.map(item => item.instanceId);
  session.scene.actorInteractionModes = Object.fromEntries(companions.map(item => [item.instanceId, 'present']));
  session.party.memberActorIds = companions.map(item => item.instanceId);
  const transaction = begin(session, 'party-duty', [
    effects(
      { kind: 'actor.stay', actorId: 'actor:stay', staying: true },
      { kind: 'actor.stay', actorId: 'actor:follow', staying: false }
    ),
    { type: 'move', targetIds: ['area:pier'], parameters: { locationId: 'location:harbor' }, description: 'Walk to the pier.' }
  ], 'I ask one companion to stay, then walk to the pier.');
  stepApplied(transaction, 0);
  stepApplied(transaction, 1);
  session = reopen(stage(session, transaction, 'One companion follows; the others remain by the hearth.').nextSession);
  const positions = Object.fromEntries(session.actorInstances.map(item => [item.instanceId, item.areaId]));
  assert.equal(session.locationState.currentAreaId, 'area:pier');
  assert.deepEqual(positions, { 'actor:stay': 'area:hearth', 'actor:follow': 'area:pier', 'actor:trapped': 'area:hearth' });
  assert.equal(session.actorInstances.find(item => item.instanceId === 'actor:stay').data.partyDuty, 'stay');
  assert.equal(session.actorInstances.find(item => item.instanceId === 'actor:follow').data.partyDuty, 'follow');
  const request = dm.buildDmRequest(session, { action: 'Look around.', transactionId: 'tx:party-query' }, context(session));
  assert.ok(request.actors.some(item => item.id === 'actor:follow'));
  assert.ok(!request.actors.some(item => ['actor:stay', 'actor:trapped'].includes(item.id)));
});

test('DM move accepts an area destination in parameters and reopens with the following companion', () => {
  let session = fixture();
  const companion = actor(session, 'actor:escape-companion', 'Companion');
  session.actorInstances = [companion];
  session.scene.actorInstanceIds = [companion.instanceId];
  session.scene.actorInteractionModes = { [companion.instanceId]: 'present' };
  session.party.memberActorIds = [companion.instanceId];
  const transaction = begin(session, 'parameter-move', [{
    type: 'move', parameters: { locationId: 'location:harbor', areaId: 'area:pier' },
    description: 'Escape through the rear door with the companion.',
    effects: [{ kind: 'fact.assert', fact: { id: 'fact:escaped-together', text: 'Both travelers reached the pier.', visibility: 'public' } }]
  }], 'I escape to the pier with my companion.');
  stepApplied(transaction);
  assert.ok(transaction.resolution.approvedOps.some(op => op.kind === 'player.move' && op.areaId === 'area:pier'));
  session = reopen(stage(session, transaction, 'Both travelers reach the pier.').nextSession);
  assert.equal(session.locationState.currentAreaId, 'area:pier');
  assert.equal(session.actorInstances[0].areaId, 'area:pier');
  assert.ok(session.canon.facts.some(fact => fact.id === 'fact:escaped-together'));

  const explicit = begin(fixture(), 'explicit-move-target', [{
    type: 'move', targetIds: ['area:pier'],
    parameters: { locationId: 'location:harbor', areaId: 'area:hearth' },
    description: 'Walk to the explicitly selected pier.'
  }], 'I walk to the pier.');
  stepApplied(explicit);
  assert.ok(explicit.resolution.approvedOps.some(op => op.kind === 'player.move' && op.areaId === 'area:pier'));
});

test('DM travel accepts a location destination in parameters after the location is created', () => {
  let session = fixture();
  const destination = { id: 'location:parameter-cliff', name: 'Cliff',
    areas: [{ id: 'area:parameter-cliff', name: 'Cliff Door', exits: [] }] };
  session = reopen(stage(session, begin(session, 'parameter-location', [
    effects({ kind: 'location.create', location: destination })
  ])).nextSession);
  const transaction = begin(session, 'parameter-travel', [{
    type: 'travel', parameters: { locationId: destination.id, areaId: destination.areas[0].id },
    description: 'Travel to the cliff.'
  }], 'I travel to the cliff.');
  stepApplied(transaction);
  session = reopen(stage(session, transaction, 'The traveler reaches the cliff.').nextSession);
  assert.equal(session.locationState.currentLocationId, destination.id);
  assert.equal(session.locationState.currentAreaId, destination.areas[0].id);
});

test('DM movement without a destination blocks companion movement and arrival facts in the same action', () => {
  const session = fixture();
  const companion = actor(session, 'actor:unmoved-companion', 'Companion');
  session.actorInstances = [companion];
  session.scene.actorInstanceIds = [companion.instanceId];
  session.scene.actorInteractionModes = { [companion.instanceId]: 'present' };
  const transaction = begin(session, 'missing-destination', [{
    type: 'move', description: 'Escape together.',
    effects: [
      { kind: 'actor.move', actorInstanceId: companion.instanceId, locationId: 'location:harbor', areaId: 'area:pier' },
      { kind: 'fact.assert', fact: { id: 'fact:unexecuted-arrival', text: 'Both travelers arrived.', visibility: 'public' } }
    ]
  }], 'I escape with my companion.');
  assert.equal(transaction.dmReceipt.steps[0].status, 'blocked');
  assert.equal(transaction.dmReceipt.steps[0].problems[0].code, 'dm-action-unresolved');
  assert.deepEqual(transaction.resolution.approvedOps, []);
  assert.equal(session.actorInstances[0].areaId, 'area:hearth');
  assert.ok(!session.canon.facts.some(fact => fact.id === 'fact:unexecuted-arrival'));
});

test('private attributed claims remain known only to the DM and named NPC; retractions stay historical', () => {
  let session = fixture();
  const mentor = actor(session, 'actor:mentor', 'Mentor');
  const stranger = actor(session, 'actor:stranger', 'Stranger');
  session.actorInstances = [mentor, stranger];
  session.scene.actorInstanceIds = [mentor.instanceId, stranger.instanceId];
  session.scene.actorInteractionModes = { [mentor.instanceId]: 'present', [stranger.instanceId]: 'present' };
  const secret = 'The sealed archive conceals an impostor.';
  const learned = begin(session, 'secret-claim', [effects(
    { kind: 'fact.assert', fact: {
      id: 'fact:secret-claim', text: secret, visibility: 'private', knownToActorIds: [mentor.instanceId],
      assertionType: 'claim', claimantActorId: mentor.instanceId
    } },
    { kind: 'fact.assert', fact: { id: 'fact:retracted', text: 'The public route is safe.', visibility: 'public' } }
  )], 'The mentor shares a private claim.');
  stepApplied(learned);
  session = reopen(stage(session, learned, 'The mentor speaks quietly.').nextSession);
  const claim = session.canon.facts.find(fact => fact.id === 'fact:secret-claim');
  assert.equal(claim.assertionType, 'claim');
  assert.equal(claim.claimantActorId, mentor.instanceId);
  const dmFacts = dm.queryContext(session, context(session), { kind: 'facts', query: secret }).facts;
  assert.ok(dmFacts.some(fact => fact.id === claim.id && fact.assertionType === 'claim'));
  assert.ok(dm.queryContext(session, context(session), { kind: 'actor', id: mentor.instanceId }).knownFacts.some(fact => fact.id === claim.id));
  assert.ok(!dm.queryContext(session, context(session), { kind: 'actor', id: stranger.instanceId }).knownFacts.some(fact => fact.id === claim.id));
  assert.ok(!contexts.selectCanonMemory(session, secret, { viewer: 'player', actorId: session.player.id }).facts.some(fact => fact.id === claim.id));
  const retraction = begin(session, 'retract', [effects({ kind: 'fact.retract', factId: 'fact:retracted' })], 'The public route report proves wrong.');
  stepApplied(retraction);
  session = reopen(stage(session, retraction, 'The route report is withdrawn.').nextSession);
  assert.equal(session.canon.facts.find(fact => fact.id === 'fact:retracted').status, 'retracted');
  const historical = dm.queryContext(session, context(session), { kind: 'facts', id: 'fact:retracted' });
  assert.equal(historical.length, 1);
  assert.equal(historical[0].status, 'retracted');
  assert.ok(!dm.queryContext(session, context(session), { kind: 'facts', query: 'public route' }).facts.some(fact => fact.id === 'fact:retracted'));
  assert.equal(session.canon.facts.find(fact => fact.id === claim.id).assertionType, 'claim');
});

test('Director queries connect staying behind, travel, a paid lesson and a learned check after reopening', async () => {
  let session = fixture();
  session.player.resources.push({ id: 'coin', name: 'Coin', current: 5, min: 0, max: 100 });
  const destination = { id: 'location:mentor', name: 'Mentor House',
    areas: [{ id: 'area:lesson', name: 'Lesson Room', exits: [{ id: 'area:hearth' }] }] };
  const companion = actor(session, 'actor:waiting', 'Ilya');
  const mentor = { ...actor(session, 'actor:tutor', 'Tutor'), locationId: destination.id, areaId: 'area:lesson' };
  session.actorInstances = [companion, mentor];
  session.scene.actorInstanceIds = [companion.instanceId];
  session.scene.actorInteractionModes = { [companion.instanceId]: 'present' };
  session.party.memberActorIds = [companion.instanceId];
  const creation = begin(session, 'director-destination', [effects({ kind: 'location.create', location: destination })]);
  stepApplied(creation);
  session = reopen(stage(session, creation).nextSession);

  async function directed(suffix, action, respond) {
    const source = structuredClone(session);
    let calls = 0;
    const generated = await runDmTurn({
      session, action, transactionId: 'tx:continuity:' + suffix,
      runtimeContext: { ...context(session), timestamp: now }
    }, async messages => {
      calls++;
      return { value: respond(JSON.parse(messages.at(-1).content), calls),
        model: 'controlled-director', backend: 'codex', usage: { total_tokens: 1 }, latencyMs: 1 };
    });
    assert.deepEqual(session, source);
    assert.equal(calls, 3);
    const transaction = begin(session, suffix, generated.decision.actions, action);
    assert.deepEqual(transaction.resolution.checks, generated.resolution.checks);
    assert.ok(transaction.dmReceipt.steps.every(step => step.status !== 'blocked'), JSON.stringify(transaction.dmReceipt));
    session = reopen(stage(session, transaction).nextSession);
    return transaction;
  }

  await directed('director-travel', 'I ask Ilya to wait here, then travel to the tutor.', (message, call) => {
    if (call === 1) return { kind: 'query', queries: [{ kind: 'locations' }, { kind: 'actor', id: mentor.instanceId }] };
    if (call === 2) {
      const place = message.queryResults[0].result.find(location => location.id === destination.id);
      const tutor = message.queryResults[1].result;
      assert.equal(tutor.locationId, place.id);
      return { kind: 'execute', actions: [
        effects({ kind: 'actor.stay', actorId: companion.instanceId, staying: true }),
        { type: 'travel', targetIds: [place.id], parameters: { travelMode: 'location', locationId: place.id, areaId: place.areas[0].id }, description: 'Travel to the tutor.' }
      ] };
    }
    return { kind: 'finish', presentation: 'The tutor welcomes the traveler; Ilya waits at the harbor.' };
  });
  assert.equal(session.locationState.currentLocationId, destination.id);
  assert.equal(session.actorInstances.find(entry => entry.instanceId === companion.instanceId).areaId, 'area:hearth');
  assert.equal(session.actorInstances.find(entry => entry.instanceId === companion.instanceId).data.partyDuty, 'stay');
  assert.ok(session.scene.actorInstanceIds.includes(mentor.instanceId));

  await directed('director-lesson', 'I pay three coins to learn Quiet Step from the tutor.', (message, call) => {
    if (call === 1) return { kind: 'query', queries: [{ kind: 'actor', id: mentor.instanceId }, { kind: 'actor', id: session.player.id }] };
    if (call === 2) {
      const tutor = message.queryResults[0].result;
      const player = message.queryResults[1].result;
      assert.equal(tutor.areaId, session.locationState.currentAreaId);
      assert.equal(player.resources.find(resource => resource.id === 'coin').current, 5);
      return { kind: 'execute', actions: [{
        type: 'effects', costs: [{ actorId: player.id, resourceId: 'coin', amount: 3, timing: 'attempt', sourceRefs: ['world-mechanics:dm'] }],
        effects: [{ kind: 'actor.learn', actorId: player.id, entryKind: 'skill',
          entry: { id: 'skill:quiet-step', name: 'Quiet Step', modifier: 7 }, sourceRefs: [tutor.id, 'world:lesson'] }]
      }] };
    }
    return { kind: 'finish', presentation: 'The tutor teaches a careful step in exchange for three coins.' };
  });
  assert.equal(session.player.resources.find(resource => resource.id === 'coin').current, 2);
  assert.ok(session.player.skills.find(skill => skill.id === 'skill:quiet-step').sourceRefs.includes(mentor.instanceId));

  const attempt = await directed('director-learned-check', 'I try the Quiet Step I just learned.', (message, call) => {
    if (call === 1) return { kind: 'query', queries: [{ kind: 'actor', id: session.player.id }] };
    if (call === 2) {
      const learned = message.queryResults[0].result.skills.find(skill => skill.id === 'skill:quiet-step');
      assert.equal(learned.modifier, 7);
      return { kind: 'execute', actions: [{ type: 'check', skillId: learned.id, difficulty: 1, description: 'Try the learned quiet step.' }] };
    }
    return { kind: 'finish', presentation: 'The traveler tries the technique learned from the tutor.' };
  });
  assert.equal(attempt.resolution.checks.length, 1);
  assert.equal(attempt.resolution.checks[0].total - attempt.resolution.checks[0].roll, 7);
  assert.equal(session.player.resources.find(resource => resource.id === 'coin').current, 2);
});

test('a paid lesson survives save and its skill modifier is used by the next actual DM check', () => {
  let session = fixture();
  session.player.resources.push({ id: 'coin', name: 'Coin', current: 5, min: 0, max: 100 });
  const lesson = begin(session, 'paid-lesson', [effects(
    { kind: 'resource.adjust', actorId: session.player.id, resourceId: 'coin', delta: -3, sourceRefs: ['world:lesson-price'] },
    { kind: 'actor.learn', actorId: session.player.id, entryKind: 'skill',
      entry: { id: 'skill:quiet-step', name: 'Quiet Step', modifier: 7 }, sourceRefs: ['npc:mentor', 'world:lesson'] }
  )], 'I pay for a lesson in quiet movement.');
  stepApplied(lesson);
  session = reopen(stage(session, lesson, 'The tutor teaches a careful step.').nextSession);
  assert.equal(session.player.resources.find(item => item.id === 'coin').current, 2);
  const skill = session.player.skills.find(item => item.id === 'skill:quiet-step');
  assert.equal(skill.modifier, 7);
  assert.ok(skill.sourceRefs.includes('world:lesson'));
  const attempt = begin(session, 'learned-check', [{
    type: 'check', skillId: skill.id, difficulty: 10, description: 'Step quietly across the room.'
  }], 'I step quietly across the room.');
  assert.equal(attempt.resolution.checks.length, 1, JSON.stringify(attempt.dmReceipt));
  const check = attempt.resolution.checks[0];
  assert.equal(check.skillId, skill.id);
  assert.equal(check.total - check.roll, 7);
  const next = reopen(stage(session, attempt, 'The traveler tries the newly learned step.').nextSession);
  assert.equal(next.player.skills.find(item => item.id === skill.id).modifier, 7);
  assert.equal(next.player.resources.find(item => item.id === 'coin').current, 2);
});

test('a long world-time advance does not accelerate the separate mechanical cooldown', () => {
  let session = fixture();
  session.player.abilities.push({ id: 'ability:watchful', name: 'Watchful', cooldown: 3, lastUsedTurn: session.turn });
  const initialTurn = session.turn;
  const initialUse = session.player.abilities.find(item => item.id === 'ability:watchful').lastUsedTurn;
  const passage = begin(session, 'long-time', [effects({ kind: 'time.advance', amount: 5000, unit: 'minute' })], 'Many hours pass.');
  stepApplied(passage);
  session = reopen(stage(session, passage, 'Many hours pass at the hearth.').nextSession);
  assert.equal(session.worldClock.elapsedMinutes, 5000);
  assert.equal(session.turn, initialTurn + 1);
  const blocked = begin(session, 'cooldown-before-ready', [{
    type: 'check', skillId: 'skill:notice', abilityId: 'ability:watchful', difficulty: 10, description: 'Use Watchful.'
  }], 'I try to use Watchful again.');
  assert.equal(blocked.dmReceipt.steps[0].status, 'blocked', JSON.stringify(blocked.dmReceipt));
  assert.ok(!blocked.resolution.approvedOps.some(op => op.kind === 'ability.use'));
  session = reopen(stage(session, blocked, 'The ability is still recovering.').nextSession);
  assert.equal(session.player.abilities.find(item => item.id === 'ability:watchful').lastUsedTurn, initialUse);
  assert.equal(session.worldClock.elapsedMinutes, 5000);
  assert.equal(session.turn, initialTurn + 2);
  const ready = begin(session, 'cooldown-ready', [{
    type: 'check', skillId: 'skill:notice', abilityId: 'ability:watchful', difficulty: 10, description: 'Use Watchful.'
  }], 'I use Watchful once it has recovered.');
  assert.ok(ready.resolution.approvedOps.some(op => op.kind === 'ability.use' && op.usedTurn === initialTurn + 3), JSON.stringify(ready.dmReceipt));
  session = reopen(stage(session, ready, 'Watchful is ready again.').nextSession);
  assert.equal(session.player.abilities.find(item => item.id === 'ability:watchful').lastUsedTurn, initialTurn + 3);
  assert.equal(session.worldClock.elapsedMinutes, 5000);
});

for (const affordable of [true, false]) test('paid travel ' + (affordable ? 'charges once and arrives' : 'rejects atomically when funds are insufficient'), () => {
  let session = fixture();
  const startingCoin = affordable ? 5 : 2;
  session.player.resources.push({ id: 'coin', name: 'Coin', current: startingCoin, min: 0, max: 100 });
  const destination = {
    id: 'location:fare', name: 'Waystation',
    areas: [{ id: 'area:fare', name: 'Waystation Gate', exits: [{ id: 'area:hearth' }] }]
  };
  const preparation = begin(session, 'fare-map:' + affordable, [effects({
    kind: 'location.create', sourceRefs: ['world:waystation'], location: destination
  })], 'I find the waystation on the map.');
  stepApplied(preparation);
  session = reopen(stage(session, preparation, 'The waystation is marked on the map.').nextSession);
  const travel = begin(session, 'paid-travel:' + affordable, [{
    type: 'travel', targetIds: [destination.id],
    parameters: { travelMode: 'location', locationId: destination.id, areaId: 'area:fare' },
    costs: [{ actorId: session.player.id, resourceId: 'coin', amount: 3, timing: 'attempt', sourceRefs: ['world-mechanics:dm'] }],
    description: 'Pay the fare and travel to the waystation.'
  }], 'I pay the fare and travel to the waystation.');
  const movement = travel.resolution.approvedOps.filter(op => op.kind === 'player.move');
  const charges = travel.resolution.approvedOps.filter(op => op.kind === 'resource.adjust' && op.resourceId === 'coin');
  if (affordable) {
    stepApplied(travel);
    assert.equal(movement.length, 1, JSON.stringify(travel.dmReceipt));
    assert.equal(charges.length, 1, JSON.stringify(travel.dmReceipt));
    assert.equal(charges[0].delta, -3);
    assert.equal(charges[0].actionOrder, movement[0].actionOrder);
  } else {
    assert.equal(travel.dmReceipt.steps[0].status, 'blocked', JSON.stringify(travel.dmReceipt));
    assert.ok(travel.dmReceipt.steps[0].problems.some(problem => problem.code === 'mechanical-proposal-cost-unaffordable'), JSON.stringify(travel.dmReceipt));
    assert.equal(movement.length, 0);
    assert.equal(charges.length, 0);
  }
  session = reopen(stage(session, travel, affordable
    ? 'The fare is paid and the traveler reaches the waystation.'
    : 'The fare cannot be paid, and the traveler remains at the hearth.').nextSession);
  assert.equal(session.player.resources.find(item => item.id === 'coin').current, affordable ? 2 : startingCoin);
  assert.equal(session.locationState.currentLocationId, affordable ? destination.id : 'location:harbor');
  assert.equal(session.locationState.currentAreaId, affordable ? 'area:fare' : 'area:hearth');
});

test('DM-declared lesson cost is source-bound and charged once while a later free lesson remains free', () => {
  let session = fixture();
  session.player.resources.push({ id: 'coin', name: 'Coin', current: 5, min: 0, max: 100 });
  const mentorId = session.actorInstances[0].instanceId;
  const transaction = begin(session, 'model-lesson-cost', [
    {
      type: 'effects', description: 'Pay for the mentor\'s lesson.',
      costs: [{ actorId: session.player.id, resourceId: 'coin', amount: 3, timing: 'attempt', sourceRefs: ['world-mechanics:dm'] }],
      effects: [{ kind: 'actor.learn', actorId: session.player.id, entryKind: 'skill',
        entry: { id: 'skill:paid-lesson', name: 'Paid Lesson', modifier: 4 }, sourceRefs: [mentorId, 'world:paid-lesson'] }]
    },
    effects({ kind: 'actor.learn', actorId: session.player.id, entryKind: 'skill',
      entry: { id: 'skill:free-lesson', name: 'Free Lesson', modifier: 1 }, sourceRefs: [mentorId, 'world:free-lesson'] })
  ], 'I pay the mentor, then learn another lesson offered for free.');
  stepApplied(transaction, 0);
  stepApplied(transaction, 1);
  const charges = transaction.resolution.approvedOps.filter(op => op.kind === 'resource.adjust' && op.resourceId === 'coin');
  assert.equal(charges.length, 1, JSON.stringify(transaction.dmReceipt));
  assert.equal(charges[0].delta, -3);
  assert.equal(charges[0].actionOrder, 0);
  assert.ok(charges[0].evidenceRefs.includes('world-mechanics:dm'));
  const lessons = transaction.resolution.approvedOps.filter(op => op.kind === 'actor.learn');
  assert.equal(lessons.length, 2);
  assert.ok(lessons[0].sourceRefs.includes(mentorId));
  assert.ok(lessons[0].sourceRefs.includes('world:paid-lesson'));
  session = reopen(stage(session, transaction, 'The mentor teaches the paid and free lessons.').nextSession);
  assert.equal(session.player.resources.find(item => item.id === 'coin').current, 2);
  assert.equal(session.player.skills.find(item => item.id === 'skill:paid-lesson').modifier, 4);
  assert.equal(session.player.skills.find(item => item.id === 'skill:free-lesson').modifier, 1);
  assert.ok(session.player.skills.find(item => item.id === 'skill:paid-lesson').sourceRefs.includes('world:paid-lesson'));
});
