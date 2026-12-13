import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const sessions = require('../src/runtime/session-v2.js');
const dm = require('../src/runtime/dm-runtime.js');
const reducer = require('../src/runtime/state-reducer.js');
const objects = require('../src/runtime/object-runtime.js');
const quests = require('../src/runtime/quest-lifecycle.js');
const timestamp = '2026-11-02T09:00:00Z';

test('first GM view includes nearby exits without stale routes after movement', () => {
  const session = fixture();
  const { currentLocationId: id, currentAreaId } = session.locationState;
  const context = { originAreaId: currentAreaId, resolverContext: { reachableAreaIds: ['stairs'] },
    locationCatalog: [{ id, areas: [{ id: currentAreaId, name: 'Hall' }, { id: 'stairs', name: 'Stairs' },
      { id: 'hidden', name: 'Secret' }] }] };
  session.locationState.sessionAreaOverlays = {};
  const local = () => dm.buildDmRequest(session, { action: 'Go downstairs.' }, context).currentLocation.area;
  assert.deepEqual(local(), { name: 'Hall', exits: [{ id: 'stairs', name: 'Stairs' }] });
  session.locationState.currentAreaId = 'stairs';
  assert.deepEqual(local(), { name: 'Stairs' });
});

function fixture() {
  return sessions.createSessionV2({
    sessionId: 'session:dm-integration', timestamp,
    worldRef: { id: 'world:dm-integration', title: 'DM integration', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Traveler',
      resources: [
        { id: 'hp', name: 'Health', resourceRole: 'health', current: 18, min: 0, max: 20 },
        { id: 'coin', name: 'Coin', current: 5, min: 0, max: 100 }
      ],
      skills: [{ id: 'skill:notice', name: 'Notice', modifier: 100 }],
      inventory: [], equipment: [], abilities: [], statuses: [] },
    actorInstances: [{ instanceId: 'actor:patron', templateId: 'npc:patron', name: 'Patron', presence: 'present',
      locationId: 'location:hall', areaId: 'area:table', controlledItems: {},
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 10, min: 0, max: 10 }],
      skills: [], statuses: [], abilities: [] }],
    locationState: { currentLocationId: 'location:hall', currentAreaId: 'area:table',
      visitedAreaIds: ['area:table'], discoveredLocationIds: ['location:hall'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:table', actorInstanceIds: ['actor:patron'], actorInteractionModes: { 'actor:patron': 'present' }, unresolvedEventIds: [] },
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}
function context(suffix, extra = {}) {
  return { action: 'I act on the situation.', transactionId: 'tx:dm:' + suffix, timestamp, ...extra };
}
const effects = (...changes) => ({ type: 'effects', effects: changes });
test('superseding an agreement preserves witnesses and history without making old terms current', () => {
  const session = fixture();
  const id = 'actor:patron';
  const prior = { id: 'fact:debt', text: 'Patron owes ten.', relatedRefs: [id], knownToActorIds: [id], visibility: 'private' };
  const opened = resolve(session, 'loan', [effects({ kind:'fact.assert', fact:prior })]).candidateSession;
  const payment = effects({ kind:'fact.assert', supersedes:prior.id, fact:{ text:'Paid in full.' } });
  const result = resolve(opened, 'payment', [payment]);
  assert.equal(result.receipt.steps[0].status, 'applied', JSON.stringify(result.receipt.steps));
  const saved = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(result.candidateSession)));
  const [old, current] = saved.canon.facts;
  assert.equal(old.status, 'retracted');
  assert.equal(old.replacedBy, current.id);
  assert.deepEqual(current.knownToActorIds, [id]);
  assert.equal(current.visibility, 'private');
  assert.deepEqual(dm.queryContext(saved, {}, {kind:'actor', id}).knownFacts, [current]);
  assert.deepEqual(dm.queryContext(saved, {}, {kind:'actor', id:session.player.id}).knownFacts, []);
  assert.equal(resolve(saved, 'duplicate', [payment]).receipt.steps[0].status, 'blocked');
});
test('a private correction leaves only uninformed witnesses with a prior belief after reload', () => {
  const session = fixture();
  const id = 'actor:patron';
  const old = { id: 'fact:price', text: 'Ten coins.', visibility: 'private', knownToActorIds: [id, 'player'] };
  const opened = resolve(session, 'price', [effects({ kind: 'fact.assert', fact: old })]).candidateSession;
  const changed = resolve(opened, 'discount', [effects({ kind: 'fact.assert', supersedes: old.id,
    fact: { text: 'Secret discount.', knownToActorIds: ['player'] } })]).candidateSession;
  const saved = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(changed)));
  const before = structuredClone(saved);
  const request = dm.buildDmRequest(saved, { action: 'Ask the price.' });
  const view = dm.queryContext(saved, {}, { kind: 'actor', id });
  assert.deepEqual(view.knownFacts, []);
  assert.equal(view.priorBeliefs.length, 1);
  assert.equal(view.priorBeliefs[0].text, old.text);
  assert.deepEqual(request.actors[0].priorBeliefs, view.priorBeliefs);
  assert.equal('priorBeliefs' in request.player, false);
  assert.equal('priorBeliefs' in dm.queryContext(saved, {}, { kind: 'actor', id: 'player' }), false);
  assert.deepEqual(saved, before);
  const inform = {kind:'fact.inform', factId:changed.canon.facts.at(-1).id, listenerId:id};
  assert.deepEqual(dm.queryContext(saved, {}, {kind:'facts', includeRetracted:true,
    relatedRefs:[id, inform.factId], query:'Where did the price change?'}).map(f => f.id), [old.id, inform.factId]);
  const guess = {...effects({...inform, listenerId:'player'}), actorId:id};
  assert.equal(resolve(saved, 'guess', [guess]).receipt.steps[0].status, 'blocked');
  const told = resolve(saved, 'tell', [effects(inform)]);
  assert.equal(told.receipt.steps[0].status, 'applied', JSON.stringify(told.receipt.steps[0]));
  const after = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(told.candidateSession)));
  const heard = dm.queryContext(after, {}, {kind:'actor', id});
  assert.deepEqual(heard.priorBeliefs, []);
  assert.equal(heard.knownFacts[0].text, 'Secret discount.');
  assert.equal(resolve(saved, 'stale', [effects({...inform, factId:old.id})]).receipt.steps[0].status, 'blocked');
  assert.equal(resolve(saved, 'absent', [effects({...inform, listenerId:'actor:absent'})]).receipt.steps[0].status, 'blocked');
});

test('each NPC recalls only their last explicit version, even outside the scene', () => {
  const session = fixture();
  const id = 'actor:patron';
  const other = 'actor:other';
  session.actorInstances.push({ ...session.actorInstances[0], instanceId: other, areaId: 'elsewhere' });
  const first = { id: 'a', status: 'retracted', replacedBy: 'b', text: 'First', visibility: 'private', knownToActorIds: [id, other] };
  const second = { ...first, id: 'b', replacedBy: 'c', text: 'Second', knownToActorIds: [id],
    assertionType: 'claim', claimantActorId: 'player', relatedRefs: ['private'] };
  const last = { id: 'c', text: 'Secret', visibility: 'private', knownToActorIds: ['player'] };
  session.canon.facts = [last, first, second];
  const beliefs = actorId => dm.queryContext(session, {}, { kind: 'actor', id: actorId }).priorBeliefs;
  assert.deepEqual(beliefs(id), [{ text: 'Second', assertionType: 'claim', claimantActorId: 'player' }]);
  assert.deepEqual(beliefs(other), [{ text: 'First' }]);
  second.visibility = 'public';
  assert.deepEqual(beliefs(other), [{ text: 'First' }], 'an explicit audience takes precedence');
  delete second.knownToActorIds;
  assert.deepEqual(beliefs(other), []);
  last.knownToActorIds.push(id);
  assert.deepEqual(beliefs(id), []);
});

test('no prior belief from a broken chain, bare withdrawal, cycle, alias or inferred acquaintance', () => {
  const session = fixture();
  const id = 'actor:patron';
  const old = { id: 'a', status: 'retracted', text: 'Old', knownToActorIds: [id], visibility: 'private' };
  const current = { id: 'b', text: 'New', visibility: 'private', knownToActorIds: ['player'] };
  for (const facts of [[old], [{ ...old, replacedBy: 'missing' }],
    [{ ...old, replacedBy: 'b' }, { ...old, id: 'b', replacedBy: 'a' }],
    [{ ...old, replacedBy: 'b', knownToActorIds: ['npc:patron'], relatedRefs: [id] }, current],
    [{ ...old, replacedBy: 'b', knownToActorIds: [], visibility: 'public' }, current]]) {
    session.canon.facts = facts;
    assert.deepEqual(dm.queryContext(session, {}, { kind: 'actor', id }).priorBeliefs, []);
  }
});

function resolve(session, suffix, actions, extra = {}) {
  const before = structuredClone(session);
  const result = dm.resolveDmPlan(session, { actions }, context(suffix, extra));
  assert.deepEqual(session, before, 'Planning must leave the committed source session untouched.');
  assert.equal(result.receipt.committed, false);
  assert.equal(result.receipt.baseRevision, session.revision);
  return result;
}
function commit(source, result, suffix) {
  const output = reducer.applyStateOps(source, result.resolution.approvedOps, {
    transactionId: context(suffix).transactionId, timestamp, checks: result.resolution.checks
  });
  assert.equal(output.ok, true, JSON.stringify(output.errors));
  return output.session;
}
const promise = 'Find the missing courier; the patron promises the ash amulet.';
const offer = { kind: 'quest.offer', templateId: 'quest-template:dm:courier', sourceRefs: ['world:firstQuest:unresolved'],
  template: { title: 'The missing courier', description: promise } };
function activateQuest(session) {
  const result = quests.executeQuestCommand(session, { kind: 'accept', questId: session.quests[0].id,
    commandId: 'command:dm:accept', transactionId: 'tx:dm:accept', timestamp });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  return result.session;
}

test('DM request retains unresolved firstQuest source and actual dynamic offer remains offered until accepted', () => {
  const session = fixture();
  const firstQuestContext = { text: promise, sourceRefs: ['world:firstQuest:unresolved'] };
  const request = dm.buildDmRequest(session, { action: 'Ask the patron about work.', transactionId: 'tx:dm:offer' },
    { world: { firstQuestContext } });
  assert.deepEqual(request.firstQuestContext, firstQuestContext);
  const result = resolve(session, 'offer', [effects(offer)]);
  assert.equal(result.receipt.steps[0].status, 'applied', JSON.stringify(result.receipt));
  assert.equal(result.receipt.steps[0].changes[0].kind, 'quest.create');
  const committed = commit(session, result, 'offer');
  const quest = committed.quests[0];
  assert.equal(quest.status, 'offered');
  assert.equal(quest.mainObjective, promise);
  assert.equal(quest.data.questStatement, promise);
  assert.ok(quest.data.sourceRefs.includes('world:firstQuest:unresolved'));
  assert.ok(quest.data.sourceRefs.includes('transaction:tx:dm:offer'));
  assert.equal(dm.queryContext(committed, {}, { kind: 'quest', id: quest.id })[0].status, 'offered');
  const accepted = activateQuest(committed);
  assert.equal(accepted.quests[0].status, 'active');
});

for (const liberated of [true, false]) test('DM quest ending records ' + (liberated ? 'liberation' : 'new tyranny') + ' without inventing fulfilled promises', () => {
  let session = fixture();
  session.quests = [{ id: 'quest:city', templateId: 'template:city', title: 'The chained city', status: 'active',
    mainObjective: 'Defeat the tyrant and free the people.', currentStepId: 'step:tyrant', rewardApplied: false,
    steps: [{ id: 'step:tyrant', title: 'Defeat the tyrant', status: 'active' },
      { id: 'step:freedom', title: 'Free the people', status: 'locked' }],
    data: { questStatement: 'I promised to free the city.' } }];
  const journalText = liberated ? 'I defeated the tyrant and freed the city.' : 'I defeated the tyrant and claimed his throne, keeping the people in chains.';
  const result = resolve(session, 'ending:' + liberated, [effects({
    kind: 'quest.update', questId: 'quest:city', status: 'completed',
    completedStepIds: liberated ? ['step:tyrant', 'step:freedom'] : ['step:tyrant'],
    skippedStepIds: liberated ? [] : ['step:freedom'],
    outcome: { text: liberated ? 'The people are free.' : 'I rule in the tyrant\'s place.', sourceRefs: ['dm:city-ending'] },
    journal: { text: journalText, sourceRefs: ['dm:city-ending'] }
  })]);
  assert.equal(result.receipt.steps[0].status, 'applied', JSON.stringify(result.receipt));
  session = commit(session, result, 'ending:' + liberated);
  assert.equal(session.quests[0].mainObjective, 'Defeat the tyrant and free the people.');
  assert.equal(session.quests[0].data.questStatement, 'I promised to free the city.');
  assert.equal(session.quests[0].steps[1].status, liberated ? 'completed' : 'skipped');
  assert.equal(quests.questProjection(session, 'quest:city').details.journal.text, journalText);
});

test('DM ordered creation and acquisition use the actual new object, with stable metadata and source state', () => {
  const session = fixture();
  const object = { objectId: 'object:dm:ash-amulet', name: 'Ash amulet', quantity: 1, description: 'Warm ash is sealed inside glass.',
    data: { unique: true, use: { consumeQuantity: 0 }, provenance: { sourceRefs: ['world:patron-promise'] } } };
  const result = resolve(session, 'amulet', [
    effects({ kind: 'object.create', object, owner: { kind: 'actor', actorId: 'actor:patron' } }),
    effects({ kind: 'object.transfer', objectId: object.objectId, from: { kind: 'actor', actorId: 'actor:patron' }, to: { kind: 'player' }, quantity: 1 })
  ]);
  assert.deepEqual(result.receipt.steps.map(step => step.status), ['applied', 'applied'], JSON.stringify(result.receipt));
  assert.deepEqual(result.resolution.approvedOps.filter(op => op.kind.startsWith('object.')).map(op => op.actionOrder), [0, 1]);
  const committed = commit(session, result, 'amulet');
  assert.equal(objects.findObject(committed, object.objectId).owner.kind, 'player');
  assert.equal(objects.findObject(committed, object.objectId).data.description, object.description);
  assert.deepEqual(objects.findObject(committed, object.objectId).data.use, { consumeQuantity: 0 });
  assert.equal(Object.keys(committed.actorInstances[0].controlledItems).length, 0);
  assert.equal(session.player.inventory.length, 0);
});

test('DM item actions resolve held object IDs after a save and respect transfers', () => {
  let session = fixture();
  session.player.resources[0].current = 3;
  const definitions = [
    { objectId: 'object:potion', name: 'Potion', quantity: 2, data: { effects: [{ kind: 'resource', resourceId: 'hp', modifier: 5 }] } },
    { objectId: 'object:key', name: 'Key', quantity: 1, data: { use: { consumeQuantity: 0 } } },
    { objectId: 'object:ring', name: 'Ring', quantity: 1 }
  ];
  let result = resolve(session, 'items-create', [effects(...definitions.map(object => ({ kind: 'object.create', object, owner: { kind: 'player' } })))]);
  assert.equal(result.receipt.steps[0].status, 'applied', JSON.stringify(result.receipt));
  session = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(commit(session, result, 'items-create'))));
  const potion = objects.findObject(session, 'object:potion');
  assert.ok(potion.stackId);
  const byStack = resolve(session, 'potion-stack-use', [{ type: 'use-item', targetIds: [potion.stackId] }]);
  assert.equal(byStack.receipt.steps[0].status, 'applied', JSON.stringify(byStack.receipt));
  assert.equal(commit(session, byStack, 'potion-stack-use').player.resources[0].current, 8);
  result = resolve(session, 'potion-use', [{ type: 'use-item', targetIds: [potion.objectId] }]);
  assert.equal(result.receipt.steps[0].status, 'applied', JSON.stringify(result.receipt));
  session = commit(session, result, 'potion-use');
  assert.equal(session.player.resources[0].current, 8);
  assert.equal(objects.findObject(session, potion.objectId).quantity, 1);

  result = resolve(session, 'key-use', [{ type: 'use-item', targetIds: ['object:key'], effects: [
    { kind: 'fact.assert', fact: { id: 'fact:gate-open', text: 'The gate is open.', visibility: 'public' } }
  ] }]);
  assert.equal(result.receipt.steps[0].status, 'applied', JSON.stringify(result.receipt));
  session = commit(session, result, 'key-use');
  assert.equal(objects.findObject(session, 'object:key').quantity, 1);
  assert.ok(session.canon.facts.some(fact => fact.id === 'fact:gate-open'));

  const ring = objects.findObject(session, 'object:ring');
  result = resolve(session, 'ring-equip', [{ type: 'equip', targetIds: [ring.objectId] }]);
  assert.equal(result.receipt.steps[0].status, 'applied', JSON.stringify(result.receipt));
  session = commit(session, result, 'ring-equip');
  assert.ok(session.player.equipment.some(entry => entry.stackId === ring.stackId));
  result = resolve(session, 'ring-unequip', [{ type: 'unequip', targetIds: [ring.objectId] }]);
  assert.equal(result.receipt.steps[0].status, 'applied', JSON.stringify(result.receipt));
  session = commit(session, result, 'ring-unequip');
  assert.ok(!session.player.equipment.some(entry => entry.stackId === ring.stackId));

  for (const [suffix, to] of [['gift', { kind: 'actor', actorId: 'actor:patron' }],
    ['drop', { kind: 'location', locationId: 'location:hall', areaId: 'area:table' }]]) {
    let held = session;
    result = resolve(held, suffix, [effects({ kind: 'object.transfer', objectId: potion.objectId, from: { kind: 'player' }, to, quantity: 1 })]);
    assert.equal(result.receipt.steps[0].status, 'applied', JSON.stringify(result.receipt));
    held = commit(held, result, suffix);
    assert.equal(objects.findObject(held, potion.objectId).stackId, undefined);
    result = resolve(held, suffix + '-use', [{ type: 'use-item', targetIds: [potion.objectId], effects: [
      { kind: 'fact.assert', fact: { id: 'fact:forbidden', text: 'Forbidden effect.', visibility: 'public' } }
    ] }]);
    assert.equal(result.receipt.steps[0].status, 'blocked', JSON.stringify(result.receipt));
    assert.deepEqual(result.receipt.steps[0].changes, []);
    assert.deepEqual(result.candidateSession, held);
  }
});

test('invalid quest step atomically rejects its entire action and permits a later independent action', () => {
  const session = fixture();
  session.quests = [{ id: 'quest:invalid', templateId: 'template:invalid', title: 'A task', status: 'active',
    steps: [{ id: 'step:known', title: 'Speak to the patron', status: 'active' }], currentStepId: 'step:known', rewardApplied: false }];
  const result = resolve(session, 'invalid-step', [
    effects(
      { kind: 'object.create', object: { objectId: 'object:must-not-exist', name: 'False reward', quantity: 1 }, owner: { kind: 'player' } },
      { kind: 'quest.update', questId: 'quest:invalid', completedStepIds: ['step:missing'] }
    ),
    effects({ kind: 'fact.assert', fact: { id: 'fact:still-here', text: 'The patron remains by the table.', visibility: 'public' } })
  ]);
  assert.deepEqual(result.receipt.steps.map(step => step.status), ['blocked', 'applied'], JSON.stringify(result.receipt));
  assert.deepEqual(result.receipt.steps[0].changes, []);
  assert.ok(result.receipt.steps[0].problems.some(problem => problem.code === 'unknown-quest-step'), JSON.stringify(result.receipt));
  assert.equal(objects.findObject(result.candidateSession, 'object:must-not-exist'), null);
  const committed = commit(session, result, 'invalid-step');
  assert.equal(committed.player.inventory.length, 0);
  assert.equal(committed.quests[0].steps[0].status, 'active');
  assert.ok(committed.canon.facts.some(fact => fact.id === 'fact:still-here'));
});

for (const successful of [true, false]) test('check effects follow actual ' + (successful ? 'success' : 'failure') + ' in DM receipts and committed facts', () => {
  const session = fixture();
  const checkSuffix = successful ? 'check:success' : 'check:false';
  const result = resolve(session, checkSuffix, [{
    type: 'check', description: 'Examine the damaged seal.', skillId: 'skill:notice', difficulty: successful ? 1 : 1000,
    effects: [
      { kind: 'fact.assert', when: 'success', fact: { id: 'fact:success', text: 'I identified the broken seal.', visibility: 'public' } },
      { kind: 'fact.assert', when: 'failure', fact: { id: 'fact:failure', text: 'I could not identify the seal.', visibility: 'public' } },
      { kind: 'fact.assert', when: 'always', fact: { id: 'fact:attempt', text: 'I examined the seal.', visibility: 'public' } }
    ]
  }]);
  assert.equal(result.resolution.checks.length, 1, JSON.stringify(result.receipt));
  assert.ok((successful ? ['success', 'critical-success'] : ['failure', 'critical-failure']).includes(result.resolution.checks[0].outcome), JSON.stringify(result.receipt));
  assert.equal(result.receipt.steps[0].status, successful ? 'applied' : 'failed', JSON.stringify(result.receipt));
  const committed = commit(session, result, checkSuffix);
  assert.deepEqual(committed.canon.facts.map(fact => fact.id).sort(), ['fact:attempt', successful ? 'fact:success' : 'fact:failure'].sort());
});

test('unaffordable negative learning cost leaves both learned skill and resources unchanged', () => {
  const session = fixture();
  const result = resolve(session, 'learning-insufficient', [effects(
    { kind: 'actor.learn', actorId: 'player', entryKind: 'skill', entry: { id: 'skill:quiet-step', name: 'Quiet Step', modifier: 2 }, sourceRefs: ['actor:patron', 'world:lesson'] },
    { kind: 'resource.adjust', actorId: 'player', resourceId: 'coin', delta: -10, sourceRefs: ['world:lesson-price'] }
  )]);
  assert.equal(result.receipt.steps[0].status, 'blocked', JSON.stringify(result.receipt));
  assert.ok(result.receipt.steps[0].problems.some(problem => problem.code === 'dm-resource-unavailable'));
  assert.deepEqual(result.resolution.approvedOps, []);
  assert.equal(result.candidateSession.player.resources.find(resource => resource.id === 'coin').current, 5);
  assert.ok(!result.candidateSession.player.skills.some(skill => skill.id === 'skill:quiet-step'));
});

for (const healFirst of [false, true]) test('DM actionOrder preserves ' + (healFirst ? 'healing before injury' : 'injury before healing') + ' across final reducer commit', () => {
  const session = fixture();
  const damage = effects({ kind: 'resource.adjust', actorId: 'player', resourceId: 'hp', delta: -10 });
  const heal = effects({ kind: 'resource.adjust', actorId: 'player', resourceId: 'hp', delta: 15, clamp: true });
  const suffix = 'ordered-health:' + healFirst;
  const result = resolve(session, suffix, healFirst ? [heal, damage] : [damage, heal]);
  assert.deepEqual(result.receipt.steps.map(step => step.status), ['applied', 'applied'], JSON.stringify(result.receipt));
  const committed = commit(session, result, suffix);
  const expected = healFirst ? 10 : 20;
  assert.equal(result.candidateSession.player.resources.find(resource => resource.id === 'hp').current, expected);
  assert.equal(committed.player.resources.find(resource => resource.id === 'hp').current, expected);
});

test('DM encounter plan executes player and NPC in shared order and reaches one round boundary', () => {
  const initial = fixture();
  const start = resolve(initial, 'encounter-start', [effects({ kind: 'encounter.start', encounter: {
    id: 'encounter:hall', objective: 'Resolve the confrontation.', participants: [
      { actorId: 'player', side: 'player' }, { actorId: 'actor:patron', side: 'opponent' }
    ]
  } })]);
  assert.equal(start.receipt.steps[0].status, 'applied', JSON.stringify(start.receipt));
  let session = commit(initial, start, 'encounter-start');
  assert.equal(session.encounter.cursor, 1, 'Starting the encounter already consumed the initiating player action.');
  const remainder = resolve(session, 'encounter-start-remainder', [{ type: 'effects', actorId: 'actor:patron', effects: [] }]);
  assert.equal(remainder.receipt.roundCompleted, true);
  session = commit(session, remainder, 'encounter-start-remainder');
  assert.equal(session.encounter.cursor, 0);
  const order = session.encounter.order;
  assert.equal(order.length, 2);
  const scheduled = [...order.slice(session.encounter.cursor), ...order.slice(0, session.encounter.cursor)];
  const result = resolve(session, 'encounter-round', scheduled.map(actorId => ({
    type: 'effects', actorId, description: actorId === 'player' ? 'Move into cover.' : 'The patron circles the table.',
    effects: [{ kind: 'fact.assert', fact: { id: 'fact:encounter:' + actorId, text: actorId + ' completed a position change.', visibility: 'public' } }]
  })));
  assert.deepEqual(result.receipt.steps.map(step => step.actorId), scheduled, JSON.stringify(result.receipt));
  assert.ok(result.receipt.steps.every(step => step.status === 'applied'), JSON.stringify(result.receipt));
  assert.equal(result.receipt.roundCompleted, true);
  const committed = commit(session, result, 'encounter-round');
  assert.equal(committed.encounter.round, session.encounter.round + 1);
  assert.deepEqual(committed.encounter.order, order);
  assert.equal(committed.canon.facts.filter(fact => fact.id.startsWith('fact:encounter:')).length, 2);
});

test('critical failure triggers failure effects and never success effects in DM execution', () => {
  const session = fixture();
  const result = resolve(session, 'check:true', [{
    type: 'check', description: 'Examine the damaged seal.', skillId: 'skill:notice', difficulty: 1,
    effects: [
      { kind: 'fact.assert', when: 'success', fact: { id: 'fact:critical-wrong', text: 'I identified the seal.', visibility: 'public' } },
      { kind: 'fact.assert', when: 'failure', fact: { id: 'fact:critical-failed', text: 'My examination went badly.', visibility: 'public' } }
    ]
  }]);
  assert.equal(result.resolution.checks[0]?.outcome, 'critical-failure', JSON.stringify(result.receipt));
  assert.equal(result.receipt.steps[0].status, 'failed', JSON.stringify(result.receipt));
  const committed = commit(session, result, 'check:true');
  assert.deepEqual(committed.canon.facts.map(fact => fact.id), ['fact:critical-failed']);
});

test('DM paid learning commits the actual lesson source together with its paid resource cost', () => {
  const session = fixture();
  const result = resolve(session, 'learning-paid', [effects(
    { kind: 'resource.adjust', actorId: 'player', resourceId: 'coin', delta: -3, sourceRefs: ['world:lesson-price'] },
    { kind: 'actor.learn', actorId: 'player', entryKind: 'skill', entry: { id: 'skill:quiet-step', name: 'Quiet Step', modifier: 2 },
      sourceRefs: ['actor:patron', 'world:lesson'] }
  )]);
  assert.equal(result.receipt.steps[0].status, 'applied', JSON.stringify(result.receipt));
  const committed = commit(session, result, 'learning-paid');
  assert.equal(committed.player.resources.find(resource => resource.id === 'coin').current, 2);
  const learned = committed.player.skills.find(skill => skill.id === 'skill:quiet-step');
  assert.equal(learned.modifier, 2);
  assert.ok(learned.sourceRefs.includes('actor:patron'));
  assert.ok(learned.sourceRefs.includes('world:lesson'));
  assert.ok(learned.sourceRefs.includes('transaction:tx:dm:learning-paid'));
});

test('partial checks keep partial consequences distinct from success effects and success-only payment', () => {
  const session = fixture();
  const suffix = 'partial-paid';
  const probe = resolve(session, suffix, [{ type: 'check', skillId: 'skill:notice', difficulty: 10, description: 'Try the mechanism.' }]);
  const check = probe.resolution.checks[0];
  assert.ok(check.roll > 1 && check.roll < 20, 'The fixed fixture seed must produce an ordinary roll.');
  const result = resolve(session, suffix, [{
    type: 'check', skillId: 'skill:notice', difficulty: check.total + 1, description: 'Try the mechanism.',
    costs: [{ actorId: 'player', resourceId: 'coin', amount: 3, timing: 'success', sourceRefs: ['world-mechanics:dm'] }],
    effects: [
      { kind: 'fact.assert', when: 'success', fact: { id: 'fact:partial-full', text: 'The mechanism opens.' } },
      { kind: 'fact.assert', when: 'failure', fact: { id: 'fact:partial-failed', text: 'The mechanism is destroyed.' } },
      { kind: 'fact.assert', when: 'partial', fact: { id: 'fact:partial-only', text: 'The mechanism moves, but remains locked.' } }
    ]
  }]);
  assert.equal(result.resolution.checks[0].outcome, 'partial');
  assert.equal(result.receipt.steps[0].status, 'partial');
  const committed = commit(session, result, suffix);
  assert.deepEqual(committed.canon.facts.map(fact => fact.id), ['fact:partial-only']);
  assert.equal(committed.player.resources.find(resource => resource.id === 'coin').current, 5);
});

test('one input cannot silently execute another NPC round after the encounter round completes', () => {
  const session = fixture();
  session.encounter = require('../src/runtime/encounter-runtime.js').createEncounter(session, {
    id: 'encounter:one-input', objective: 'Hold the room',
    participants: [{ actorId: 'player', side: 'player' }, { actorId: 'actor:patron', side: 'opponent' }]
  });
  const result = resolve(session, 'one-round-only', [
    { type: 'effects', actorId: 'player', effects: [] },
    { type: 'effects', actorId: 'actor:patron', effects: [] },
    { type: 'effects', actorId: 'actor:patron', effects: [{ kind: 'fact.assert', fact: { id: 'fact:extra-round', text: 'Another NPC action occurred.' } }] }
  ]);
  assert.equal(result.receipt.roundCompleted, true);
  assert.equal(result.resolution.turn, session.turn + 1);
  assert.equal(result.receipt.steps[2].status, 'blocked');
  assert.equal(result.receipt.steps[2].actorId, 'actor:patron');
  assert.ok(result.receipt.steps[2].problems.some(problem => problem.code === 'dm-round-complete'));
  assert.ok(!result.resolution.approvedOps.some(op => op.fact?.id === 'fact:extra-round'));
});

test('an NPC agreement can enable the existing recruitability and party commands with exact actor-instance fields', () => {
  const session = fixture();
  const joined = resolve(session, 'party-invitation', [effects(
    { kind: 'actor.recruitability', actorInstanceId: 'actor:patron', recruitable: true, sourceRefs: ['record:invitation'] },
    { kind: 'party.join', actorInstanceId: 'actor:patron', sourceRefs: ['record:invitation'] }
  )], { action: 'I invite the patron to join me.' });
  assert.equal(joined.receipt.steps[0].status, 'applied', JSON.stringify(joined.receipt));
  const committed = commit(session, joined, 'party-invitation');
  assert.ok(committed.party.memberActorIds.includes('actor:patron'));
  const leaving = resolve(committed, 'party-leaving', [effects({ kind: 'party.leave', actorInstanceId: 'actor:patron' })]);
  assert.equal(leaving.receipt.steps[0].status, 'applied', JSON.stringify(leaving.receipt));
  assert.ok(!commit(committed, leaving, 'party-leaving').party.memberActorIds.includes('actor:patron'));
});

test('an encounter with no actionable participants can record its outcome without inventing an actor action', () => {
  const session = fixture();
  session.encounter = require('../src/runtime/encounter-runtime.js').createEncounter(session, {
    id: 'encounter:incapacitated', objective: 'Survive',
    participants: [{ actorId: 'player', side: 'player' }, { actorId: 'actor:patron', side: 'opponent' }]
  });
  session.player.resources.find(resource => resource.id === 'hp').current = 0;
  session.actorInstances[0].resources.find(resource => resource.id === 'hp').current = 0;
  const result = resolve(session, 'incapacitated-outcome', [effects({ kind: 'encounter.end', outcome: 'The survivors are carried from the ruined room.' })]);
  assert.equal(result.receipt.steps[0].status, 'applied', JSON.stringify(result.receipt));
  const committed = commit(session, result, 'incapacitated-outcome');
  assert.equal(committed.encounter.status, 'resolved');
  assert.equal(committed.encounter.receipts.length, 0);
  assert.equal(committed.player.resources.find(resource => resource.id === 'hp').current, 0);
});
