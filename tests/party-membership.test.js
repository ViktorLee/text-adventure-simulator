const test = require('node:test');
const assert = require('node:assert/strict');
const sessionV2 = require('../src/runtime/session-v2.js');
const reducer = require('../src/runtime/state-reducer.js');
const selectors = require('../src/runtime/ui-selectors.js');
const npcPlanner = require('../src/runtime/npc-turn-planner.js');

const timestamp = '2026-08-21T01:00:00Z';
const op = (opId, kind, actorInstanceId) => ({ opId, kind, source: 'system', reason: kind, evidenceRefs: [], actorInstanceId });

function createSession({ recruitable = true, memberIds = [], canMove = true } = {}) {
  return sessionV2.createSessionV2({
    sessionId: 'session:party', timestamp,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Player', resources: [], inventory: [], equipment: [] },
    actorInstances: [
      { instanceId: 'actor:companion', templateId: 'npc:companion', name: 'Companion', presence: 'present', locationId: 'location:a', areaId: 'area:a', hardFacts: [], capabilities: { canMove, canSpeak: true, canRespond: true, recruitable }, resources: [], statuses: [], relationships: {}, knowledge: [] },
      { instanceId: 'actor:bystander', templateId: 'npc:bystander', name: 'Bystander', presence: 'present', locationId: 'location:a', areaId: 'area:a', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [] }
    ],
    party: { memberActorIds: memberIds },
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'], discoveredLocationIds: ['location:a'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: ['actor:companion', 'actor:bystander'], actorInteractionModes: { 'actor:companion': 'present', 'actor:bystander': 'present' }, unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

test('old saves normalize empty Party and only explicit recruitable Actors can join', () => {
  const old = createSession(); delete old.party;
  assert.deepEqual(sessionV2.normalizeSessionV2(old).party, { memberActorIds: [] });
  const blocked = createSession({ recruitable: false });
  const rejection = reducer.applyStateOps(blocked, [op('join:blocked', 'party.join', 'actor:companion')], { transactionId: 'tx:blocked', timestamp });
  assert.equal(rejection.ok, false);
  assert.equal(rejection.errors[0].code, 'party-actor-not-recruitable');
});

test('Party join and leave preserve ActorInstance identity and reject duplicate transitions', () => {
  const base = createSession();
  const joined = reducer.applyStateOps(base, [op('join', 'party.join', 'actor:companion')], { transactionId: 'tx:join', timestamp });
  assert.equal(joined.ok, true);
  assert.deepEqual(joined.session.party.memberActorIds, ['actor:companion']);
  assert.equal(joined.session.actorInstances.length, 2);
  assert.equal(reducer.applyStateOps(joined.session, [op('join:again', 'party.join', 'actor:companion')], { transactionId: 'tx:again', timestamp: '2026-08-21T01:00:01Z' }).errors[0].code, 'party-already-member');
  const left = reducer.applyStateOps(joined.session, [op('leave', 'party.leave', 'actor:companion')], { transactionId: 'tx:leave', timestamp: '2026-08-21T01:00:02Z' });
  assert.equal(left.ok, true);
  assert.deepEqual(left.session.party.memberActorIds, []);
  assert.equal(reducer.applyStateOps(left.session, [op('leave:again', 'party.leave', 'actor:companion')], { transactionId: 'tx:leave-again', timestamp: '2026-08-21T01:00:03Z' }).errors[0].code, 'party-not-member');
});

test('co-located movable members follow with explicit actor.move while blocked and separated members stay', () => {
  const base = createSession({ memberIds: ['actor:companion'] });
  const move = { opId: 'move', kind: 'player.move', source: 'rule', reason: 'move', evidenceRefs: [], locationId: 'location:b', areaId: 'area:b' };
  const followed = reducer.applyStateOps(base, [move], { transactionId: 'tx:move', timestamp });
  assert.equal(followed.ok, true);
  assert.ok(followed.appliedOps.some(entry => entry.kind === 'actor.move' && entry.actorInstanceId === 'actor:companion'));
  assert.equal(followed.session.actorInstances[0].locationId, 'location:b');
  const blocked = createSession({ memberIds: ['actor:companion'], canMove: false });
  const stayed = reducer.applyStateOps(blocked, [move], { transactionId: 'tx:blocked-move', timestamp });
  assert.equal(stayed.ok, true);
  assert.equal(stayed.session.actorInstances[0].locationId, 'location:a');
  assert.deepEqual(stayed.session.party.memberActorIds, ['actor:companion']);
  const separated = createSession({ memberIds: ['actor:companion'] });
  separated.actorInstances[0].areaId = 'area:elsewhere';
  separated.actorInstances[0].presence = 'offstage';
  separated.scene.actorInstanceIds = ['actor:bystander'];
  delete separated.scene.actorInteractionModes['actor:companion'];
  const noTeleport = reducer.applyStateOps(separated, [move], { transactionId: 'tx:separated', timestamp });
  assert.equal(noTeleport.ok, true);
  assert.equal(noTeleport.session.actorInstances[0].areaId, 'area:elsewhere');
});

test('pre-expanded Party follow ops remain single when the final Reducer applies the exact batch', () => {
  const base = createSession({ memberIds: ['actor:companion'] });
  const move = { opId: 'player:move:expanded', kind: 'player.move', source: 'rule', reason: 'move', evidenceRefs: [], locationId: 'location:b', areaId: 'area:b' };
  const expanded = reducer.expandStateOps(base, [move], { transactionId: 'tx:expanded-follow' });
  assert.equal(expanded.filter(entry => entry.kind === 'actor.move' && entry.actorInstanceId === 'actor:companion').length, 1);
  const applied = reducer.applyStateOps(base, expanded, { transactionId: 'tx:expanded-follow:commit', timestamp, expandDerivedOps: false });
  assert.equal(applied.ok, true);
  assert.equal(applied.appliedOps.filter(entry => entry.kind === 'actor.move' && entry.actorInstanceId === 'actor:companion').length, 1);
});

test('Party projection persists off-screen, excludes Scene bystanders, and blocks normal NPC attack candidacy', () => {
  const base = createSession({ memberIds: ['actor:companion'] });
  base.actorInstances[0].presence = 'offstage';
  base.actorInstances[0].locationId = 'location:b';
  base.actorInstances[0].areaId = 'area:b';
  base.scene.actorInstanceIds = ['actor:bystander'];
  delete base.scene.actorInteractionModes['actor:companion'];
  const reload = sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(base)));
  assert.deepEqual(reload.party.memberActorIds, ['actor:companion']);
  assert.deepEqual(selectors.partyMembers(reload).map(actor => [actor.instanceId, actor.partyPresence]), [['actor:companion', 'away']]);
  assert.deepEqual(selectors.sceneCharacters(reload).map(actor => actor.instanceId), ['actor:bystander']);
  const present = createSession({ memberIds: ['actor:companion'] });
  assert.deepEqual(npcPlanner.eligibleCurrentSceneActors(present, { candidateSession: present, playerId: 'player' }).map(actor => actor.instanceId), ['actor:bystander']);
});
