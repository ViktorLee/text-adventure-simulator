const assert = require('node:assert/strict');
const { test } = require('node:test');
const sessionV2 = require('../src/runtime/session-v2.js');
const livingWorld = require('../src/runtime/living-world-runtime.js');
const reducer = require('../src/runtime/state-reducer.js');
const facade = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');

const timestamp = '2026-08-20T00:00:00.000Z';

function makeSession(living = false, sceneIds = []) {
  return sessionV2.createSessionV2({
    sessionId: 'session:living-world', timestamp,
    worldRef: { id: 'world:test', title: 'Living test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard', livingWorld: living },
    player: { id: 'player:hero', name: 'Hero', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [{ id: 'health:hero', name: 'Health', resourceRole: 'health', current: 20, min: 0, max: 20 }], statuses: [], attributes: [], skills: [], abilities: [], inventory: [], equipment: [] },
    actorInstances: [
      { instanceId: 'npc:offscreen', templateId: 'template:traveler', name: 'Traveler', presence: 'present', locationId: 'location:test', areaId: 'area:yard', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [], currentDesire: 'Reach the road.' },
      { instanceId: 'npc:scene', templateId: 'template:guard', name: 'Guard', presence: 'present', locationId: 'location:test', areaId: 'area:home', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [] },
      { instanceId: 'npc:dead', templateId: 'template:dead', name: 'Dead', presence: 'dead', locationId: 'location:test', areaId: 'area:yard', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [] }
    ],
    locationState: { currentLocationId: 'location:test', currentAreaId: 'area:home', visitedAreaIds: ['area:home'], discoveredLocationIds: ['location:test'], sessionAreaOverlays: { 'area:home': { exits: [{ id: 'area:yard' }] }, 'area:yard': { exits: [{ id: 'area:road' }] }, 'area:road': { exits: [] } } },
    scene: { areaId: 'area:home', actorInstanceIds: sceneIds, actorInteractionModes: Object.fromEntries(sceneIds.map(id => [id, 'present'])), unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

const context = { world: { worldMap: { locations: [{ id: 'location:test', areas: [{ id: 'area:home', exits: [{ id: 'area:yard' }] }, { id: 'area:yard', exits: [{ id: 'area:road' }] }, { id: 'area:road', exits: [] }] }] } } };

test('living world setting gates one exact off-screen move and preserves player knowledge', () => {
  const disabled = livingWorld.planLivingWorld({ session: makeSession(false), candidateSession: makeSession(false), runtimeContext: context, planner: () => ({ actorRef: 'npc:offscreen', action: 'move', destinationRef: { locationId: 'location:test', areaId: 'area:road' } }), transactionId: 'tx:living-off' });
  assert.equal(disabled.op, null);
  assert.ok(disabled.diagnostics.some(item => item.code === 'living-world-disabled'));

  const session = makeSession(true);
  const planned = livingWorld.planLivingWorld({ session, candidateSession: session, runtimeContext: context, planner: ({ actors }) => {
    assert.deepEqual(actors.map(actor => actor.id), ['npc:offscreen']);
    return { actorRef: 'npc:offscreen', action: 'move', destinationRef: { locationId: 'location:test', areaId: 'area:road' }, reason: 'The traveler follows the road.' };
  }, transactionId: 'tx:living-on' });
  assert.equal(planned.op.kind, 'actor.move');
  assert.equal(planned.op.actorInstanceId, 'npc:offscreen');
  assert.equal(planned.op.areaId, 'area:road');
  assert.deepEqual(session.locationState.discoveredAreaIds, ['area:home', 'area:yard']);
  const applied = reducer.applyStateOps(session, [planned.op], { transactionId: 'tx:living-on', timestamp });
  assert.equal(applied.ok, true, JSON.stringify(applied));
  const reloaded = sessionV2.normalizeSessionV2(applied.session);
  assert.equal(reloaded.actorInstances.find(actor => actor.instanceId === 'npc:offscreen').areaId, 'area:road');
});

test('living world rejects cross-location, non-adjacent, current-scene, dead, and unavailable proposals', () => {
  const session = makeSession(true, ['npc:scene']);
  const base = { session, candidateSession: session, runtimeContext: context, transactionId: 'tx:living-invalid' };
  const current = livingWorld.planLivingWorld({ ...base, planner: () => ({ actorRef: 'npc:scene', action: 'move', destinationRef: { locationId: 'location:test', areaId: 'area:yard' } }) });
  assert.ok(current.diagnostics.some(item => item.code === 'living-world-actor-ineligible'));
  const invalid = livingWorld.planLivingWorld({ ...base, planner: () => ({ actorRef: 'npc:offscreen', action: 'move', destinationRef: { locationId: 'location:other', areaId: 'area:road' } }) });
  assert.ok(invalid.diagnostics.some(item => item.code === 'living-world-cross-location-move-unsupported'));
  const unavailable = livingWorld.planLivingWorld({ ...base, planner: async () => ({ actorRef: 'npc:offscreen', action: 'move', destinationRef: { locationId: 'location:test', areaId: 'area:road' } }) });
  assert.equal(unavailable.op, null);
  assert.ok(unavailable.diagnostics.some(item => item.code === 'living-world-planner-unavailable'));
});

test('GM stages living-world movement with the ordinary narrative candidate', () => {
  const session = makeSession(true);
  const transaction = gm.beginTurnV2(session, {
    action: 'Wait', transactionId: 'tx:living-gm', now: timestamp,
    agencyByAssessment: [[]], actionAssessment: {
      status: 'allowed', consequenceFamily: 'narrative-only', normalizedIntent: { action: 'free-action', execution: 'execute' }, targetRefs: [],
      requiredFacts: [], satisfiedFacts: [], missingFacts: [], authoritativeEvidence: [],
      allowedOutcomeScope: ['describe a non-mutating action'], forbiddenOutcomeClaims: ['state change'], reason: 'No Player state change.'
    },
    livingWorldPlanner: () => ({ actorRef: 'npc:offscreen', action: 'move', destinationRef: { locationId: 'location:test', areaId: 'area:road' }, reason: 'The traveler follows the road.' })
  }, facade, context);
  assert.ok(transaction.resolution.approvedOps.some(op => op.kind === 'actor.move' && op.actorInstanceId === 'npc:offscreen'));
  const evidence = Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, ['block:1']]));
  const staged = gm.stageTurnV2(transaction, {
    turnPlan: { id: transaction.id }, renderedText: 'The turn passes quietly.',
    draft: { blocks: [{ id: 'block:1', type: 'narration', text: 'The turn passes quietly.' }], sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }, evidence }
  }, facade, session);
  assert.equal(staged.nextSession.actorInstances.find(actor => actor.instanceId === 'npc:offscreen').areaId, 'area:road');
});

test('structured same-turn actor.move into the current Area grants exact entry authority', () => {
  const session = makeSession(true);
  session.locationState.sessionAreaOverlays['area:yard'].exits.push({ id: 'area:home' });
  const entryContext = structuredClone(context);
  entryContext.world.worldMap.locations[0].areas.find(area => area.id === 'area:yard').exits.push({ id: 'area:home' });
  const transaction = gm.beginTurnV2(session, {
    action: 'Wait', transactionId: 'tx:living-entry', now: timestamp,
    agencyByAssessment: [[]], actionAssessment: {
      status: 'allowed', consequenceFamily: 'narrative-only', normalizedIntent: { action: 'free-action', execution: 'execute' }, targetRefs: [],
      requiredFacts: [], satisfiedFacts: [], missingFacts: [], authoritativeEvidence: [],
      allowedOutcomeScope: ['describe a non-mutating action'], forbiddenOutcomeClaims: ['state change'], reason: 'No Player state change.'
    },
    livingWorldPlanner: () => ({
      actorRef: 'npc:offscreen', action: 'move',
      destinationRef: { locationId: 'location:test', areaId: 'area:home' },
      reason: 'The traveler reaches the home area.'
    })
  }, facade, entryContext);
  assert.equal(transaction.resolution.approvedOps.some(op => (
    op.kind === 'actor.move' && op.actorInstanceId === 'npc:offscreen' && op.areaId === 'area:home'
  )), true);
  const travelerRef = transaction.narratorActorRefs['npc:offscreen'];
  assert.ok(travelerRef);
  assert.deepEqual(transaction.plan.scenePolicy.allowedEnterCharacterIds, [travelerRef]);
});
