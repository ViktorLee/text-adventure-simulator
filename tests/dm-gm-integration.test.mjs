import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { buildMessages, buildStateTriggerAssessmentMessages } from '../scripts/ai-narrative-smoke.mjs';
const require = createRequire(import.meta.url);
const { createBrowserSession } = require('./e2e/fixtures.cjs');
const sessionRuntime = require('../src/session-runtime.js');
const sessions = require('../src/runtime/session-v2.js');
const gm = require('../src/gm-runtime.js');
const dm = require('../src/runtime/dm-runtime.js');
const lifecycle = require('../src/runtime/quest-lifecycle.js');
const objects = require('../src/runtime/object-runtime.js');
const encounters = require('../src/runtime/encounter-runtime.js');
const resolver = require('../src/runtime/rule-resolver.js');
const now = '2026-11-02T10:00:00.000Z';
const effects = (...rows) => ({ type: 'effects', effects: rows });
function fixture() {
  const session = createBrowserSession({ runtimeV2: true });
  session.settings.uiLanguage = 'en';
  session.settings.narrativeLanguage = 'en';
  session.quests = [];
  return session;
}
function begin(session, suffix, actions, action = 'I respond to the situation.') {
  const before = structuredClone(session);
  const transaction = gm.beginDmTurnV2(session, {
    action, transactionId: 'tx:gm-dm:' + suffix, dmDecision: { actions }, now
  }, sessionRuntime, {});
  assert.deepEqual(session, before, 'GM begin must leave the committed source untouched.');
  assert.ok(transaction.resolution);
  return transaction;
}
function narrative(transaction, text = 'The room settles as the exchange draws to a close.') {
  return {
    turnPlan: { id: transaction.id },
    draft: {
      blocks: [{ id: 'dm-b1', type: 'narration', characterActions: [], text }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, ['dm-b1']]))
    }
  };
}
function stage(session, transaction, text) {
  const before = structuredClone(session);
  const staged = gm.stageTurnV2(transaction, narrative(transaction, text), sessionRuntime, session);
  assert.deepEqual(session, before, 'GM stage must leave the source untouched until its candidate is committed.');
  assert.ok(staged.nextSession);
  assert.equal(sessions.validateSessionV2(staged.nextSession).ok, true);
  return staged;
}
function primaryResource(session) { return session.player.resources.find(resource => resource.resourceRole === 'health') || session.player.resources[0]; }

test('a direct scratch can continue in prose while zero HP keeps mortality context', () => {
  const session = fixture();
  const hp = primaryResource(session);
  Object.assign(hp, {resourceRole:'health', current:5, max:5, min:0});
  const briefFor = delta => gm.beginDmTurnV2(session, {
    transactionId:'tx:scratch', now, action:'I check my hand.',
    dmDecision:{ actions:[effects({kind:'health.adjust', actorId:session.player.id, delta})],
      scene:{beats:['My hand bleeds.'], stop:'I see the cut.'} }
  }, sessionRuntime, {}).plan.narrativeBrief;
  const minor = briefFor(-1);
  assert.ok(minor.writerScene && !minor.combat);
  assert.equal(minor.fixedResolution.approvedOps.find(op => op.kind === 'resource.adjust').delta, -1);
  const critical = briefFor(-5);
  assert.ok(critical.combat && !critical.writerScene);
});

test('DM can create a present NPC, hand them an object, and later change both profiles without replacing IDs', () => {
  const session = fixture();
  const actorId = 'actor:ferryman', objectId = 'letter:1', owner = { kind: 'actor', actorId };
  const tx = begin(session, 'ferryman', [effects(
    { kind: 'actor.create', actor: { instanceId: actorId, name: 'Ferryman' } },
    { kind: 'object.create', object: { objectId, name: 'Envelope', quantity: 1 }, owner }
  )]);
  assert.equal(tx.dmReceipt.steps[0].status, 'applied', JSON.stringify(tx.dmReceipt.steps));
  const first = stage(session, tx, 'A ferryman waits with an envelope.').nextSession;
  assert.ok(first.scene.actorInstanceIds.includes(actorId));
  assert.equal(objects.findObject(first, objectId).owner.actorId, actorId);
  const changed = begin(first, 'unseal', [effects(
    { kind: 'actor.update', actorInstanceId: actorId, changes: { name: 'Mira', role: 'Guide' } },
    { kind: 'object.update', objectId, owner, changes: { name: 'Letter', description: 'The seal is broken.' } },
    { kind: 'object.transfer', objectId, from: owner, to: { kind: 'player' }, quantity: 1 }
  )]);
  assert.equal(changed.dmReceipt.steps[0].status, 'applied', JSON.stringify(changed.dmReceipt.steps));
  const next = stage(first, changed, 'Mira hands me the unsealed letter.').nextSession;
  const loaded = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(next)));
  assert.equal(loaded.actorInstances.find(a => a.instanceId === actorId).name, 'Mira');
  assert.equal(objects.findObject(loaded, objectId).data.description, 'The seal is broken.');
  assert.equal(objects.findObject(loaded, objectId).owner.kind, 'player');
  assert.ok(loaded.narrative.records.at(-1).settlements.some(s => s.kind === 'inventory' && s.delta === 1 && s.heading.includes('Letter')));
  const collision = begin(loaded, 'wrong-owner', [effects(
    { kind: 'object.update', objectId, owner, changes: { name: 'Bad update' } }
  )]);
  assert.equal(collision.dmReceipt.steps[0].status, 'blocked');
});

test('review reconciles a present character, injury and item with cited prose before saving, with no replay on retry', () => {
  const session = fixture();
  const hp = primaryResource(session);
  hp.resourceRole = 'health';
  const tx = gm.beginDmTurnV2(session, { action: 'I listen.', transactionId: 'tx:gm-dm:review', now,
    dmDecision: {actions: [], scene: {beats: ['Mira arrives.'], stop: 'She waits.'}}
  }, sessionRuntime, {});
  const prompt = buildMessages(tx.plan.narrativeBrief)[1].content;
  assert.match(prompt, /Mira arrives\./);
  assert.doesNotMatch(prompt, /reviewBlocks/);
  const prose = 'Mira walks in. I lose 2 HP and receive a brass bell.';
  const result = narrative(tx, prose);
  const prepared = gm.prepareTurnV2Staging(tx, result, session);
  const review = prepared.storyReview;
  assert.ok(review);
  const messages = buildStateTriggerAssessmentMessages({ conditions: [], storyReview: review });
  assert.equal(JSON.parse(messages[1].content).storyReview.blocks[0].text, prose);
  const observations = [
    { kind: 'arrival', name: 'Mira', quote: 'Mira walks in' },
    { kind: 'health', actorId: session.player.id, delta: -2, quote: 'lose 2 HP' },
    { kind: 'newItem', name: 'brass bell', quantity: 1, to: session.player.id, quote: 'receive a brass bell' }
  ].map(r => ({ ...r, blockId: 'dm-b1' }));
  const apply = changes => gm.stageTurnV2(tx, { ...result, triggerSemanticResponse: { results: [], observations: changes } }, sessionRuntime, session, prepared).nextSession;
  assert.throws(() => apply([{ ...observations[1], quote: 'invented text' }]), /reported change/);
  const next = apply([...observations, ...observations]);
  assert.equal(primaryResource(next).current, hp.current - 2);
  assert.equal(next.actorInstances.filter(a => a.name === 'Mira').length, 1);
  assert.equal(next.player.inventory.filter(i => i.name === 'brass bell').length, 1);
  assert.ok(next.narrative.records.at(-1).settlements.some(s => s.delta === -2));
  const saved = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(next)));
  const retry = gm.buildCommittedNarrativeRetryV2(saved);
  assert.ok(retry.plan.narrativeBrief.narratorActors.some(a => a.name === 'Mira'));
  assert.ok(retry.plan.narrativeBrief.dmExecution.confirmedOnReview.some(c => c.name === 'brass bell'));
  assert.ok(buildMessages(retry.plan.narrativeBrief)[1].content.includes('brass bell · 1 · to ' + session.player.name));
  const after = gm.stageCommittedNarrativeRetryV2(saved, retry, result).nextSession;
  assert.deepEqual(after.player, saved.player);
  assert.deepEqual(after.actorInstances, saved.actorInstances);
  assert.equal(primaryResource(session).current, hp.current);
});

test('prose-backed transfer and consumption use the real stack while dialogue alone stays uncommitted', () => {
  const base = fixture();
  const id = 'object:oranges';
  const session = stage(base, begin(base, 'fruit', [effects({
    kind: 'object.create', object: { objectId: id, name: 'Orange', quantity: 3 },
    owner: { kind: 'location', locationId: base.locationState.currentLocationId, areaId: base.locationState.currentAreaId }
  })])).nextSession;
  const tx = begin(session, 'pickup', []);
  const quote = 'I pick up all three oranges.';
  const result = narrative(tx, quote);
  result.triggerSemanticResponse = { observations: [
    { kind: 'handoff', objectId: id, quantity: 3, to: session.player.id, blockId: 'dm-b1', quote }
  ] };
  const taken = gm.stageTurnV2(tx, result, sessionRuntime, session).nextSession;
  assert.equal(objects.findObject(taken, id).owner.kind, 'player');
  const eat = begin(taken, 'eat', []);
  const consumed = narrative(eat, 'I eat one orange.');
  const observation = { kind: 'consume', objectId: id, quantity: 1, blockId: 'dm-b1', quote: 'I eat one orange.' };
  consumed.triggerSemanticResponse = { observations: [observation] };
  const next = gm.stageTurnV2(eat, consumed, sessionRuntime, taken).nextSession;
  assert.equal(objects.findObject(next, id).quantity, 2);
  assert.equal(objects.findObject(next, id).stackId, objects.findObject(taken, id).stackId);
  assert.ok(next.narrative.records.at(-1).settlements.some(s => s.delta === -1));
  const fake = { blocks: [{ type: 'dialogue', id: 'dm-b1', text: observation.quote }] };
  const review = dm.storyReview(next, fake, []);
  assert.throws(() => dm.planStoryCorrections(next, review, [observation], { priorOps: [] }), /reported change/);
});

test('review cannot repeat an applied health change or award an already received object twice', () => {
  const session = fixture();
  const hp = primaryResource(session);
  hp.resourceRole = 'health';
  const tx = begin(session, 'paid', [effects(
    { kind: 'health.adjust', actorId: session.player.id, delta: -2 },
    { kind: 'object.create', object: { name: 'Bell', quantity: 1 }, owner: { kind: 'player' } }
  )]);
  assert.equal(tx.dmReceipt.steps[0].status, 'applied', JSON.stringify(tx.dmReceipt.steps));
  const quote = 'A Bell arrives. I lose 2 HP.';
  const result = narrative(tx, quote);
  result.triggerSemanticResponse = { observations: [
    { blockId: 'dm-b1', quote, kind: 'health', actorId: session.player.id, delta: -2 },
    { blockId: 'dm-b1', quote, kind: 'newItem', name: 'Bell', to: session.player.id, quantity: 1 }
  ] };
  const next = gm.stageTurnV2(tx, result, sessionRuntime, session).nextSession;
  assert.equal(primaryResource(next).current, hp.current - 2);
  assert.equal(next.player.inventory.filter(i => i.name === 'Bell').length, 1);
});

test('V2 seals the accepted prose only, preserves its note on reload and recalls it in both prompts after eviction', () => {
  const session = fixture();
  const tx = begin(session, 'private-line', [], 'I listen.');
  const prompt = JSON.parse(buildMessages(tx.plan.narrativeBrief)[1].content);
  assert.ok(prompt.outputSpec.memoryNote?.blockIds);
  const result = narrative(tx, 'The ferryman says the old road is open.');
  result.draft.memoryNote = { summary: 'Discarded ferry story.', blockIds: ['dm-b1'] };
  const first = gm.stageTurnV2(tx, result, sessionRuntime, session).nextSession;
  assert.equal(first.narrative.records.at(-1).memoryNote.summary, 'Discarded ferry story.');
  const retry = gm.buildCommittedNarrativeRetryV2(first);
  const redraft = narrative(tx, 'The guide whispers to me about a bell, possibly stolen.');
  redraft.draft.memoryNote = { summary: 'The guide privately reported a possibly stolen Moonbell.', blockIds: ['dm-b1'] };
  const rewritten = gm.stageCommittedNarrativeRetryV2(first, retry, redraft).nextSession;
  assert.deepEqual(first.canon, rewritten.canon);
  const second = stage(rewritten, begin(rewritten, 'leave', []));
  const saved = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(second.nextSession)));
  assert.ok(saved.narrative.records.at(-1).narrativeRetrySnapshot);
  assert.ok(saved.narrative.records.slice(0, -1).every(record => !record.narrativeRetrySnapshot && !record.openingPlanSnapshot));
  const sourceId = first.narrative.records.at(-1).id;
  const notes = saved.canon.memorySummaries.filter(m => m.recordId === sourceId);
  assert.equal(notes.length, 1);
  assert.deepEqual(notes[0].blockIds, ['dm-b1']);
  assert.equal(notes[0].method, 'narrator');
  assert.equal(notes[0].summary, redraft.draft.memoryNote.summary);
  assert.doesNotMatch(JSON.stringify(rewritten.narrative.records.at(-1)), /Discarded ferry/);
  assert.deepEqual(saved.canon.facts, first.canon.facts);
  // Exercise the same memory path after the rolling prose window has moved past the turn.
  saved.narrative.records = saved.narrative.records.slice(-1);
  const action = 'Who told me about the Moonbell?';
  const director = dm.buildDmRequest(saved, { action });
  const narrator = JSON.parse(buildMessages(begin(saved, 'ask', [], action).plan.narrativeBrief)[1].content);
  for (const view of [director.memory.memorySummaries, narrator.before.memory.summaries]) {
    assert.equal(view[0].recordId, sourceId);
    assert.equal(view[0].summary, notes[0].summary);
    assert.doesNotMatch(JSON.stringify(view), /Discarded ferry/);
  }
});
function makeActor(session, id, name) {
  const place = session.locationState;
  return {
    instanceId: id, templateId: 'template:' + id, name, presence: 'present',
    locationId: place.currentLocationId, areaId: place.currentAreaId,
    hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'health', name: 'Health', resourceRole: 'health', current: 20, min: 0, max: 20 }],
    skills: [{ id: 'skill:attack', name: 'Attack', modifier: 100 }], abilities: [], statuses: [], controlledItems: {}, knowledge: [], relationships: {}
  };
}
function encounterFixture() {
  const session = fixture();
  const companion = makeActor(session, 'actor:companion', 'Companion');
  const guards = [makeActor(session, 'actor:guard:1', 'Guard One'), makeActor(session, 'actor:guard:2', 'Guard Two')];
  session.actorInstances = [companion, ...guards];
  session.scene.actorInstanceIds = session.actorInstances.map(actor => actor.instanceId);
  session.scene.actorInteractionModes = Object.fromEntries(session.actorInstances.map(actor => [actor.instanceId, 'present']));
  session.party.memberActorIds = [companion.instanceId];
  const health = primaryResource(session);
  session.player.statuses = [{ id: 'status:bleeding', name: 'Bleeding', source: 'world:test-injury',
    data: { periodicResourceEffects: [{ resourceId: health.id, mode: 'flat', amount: -1 }] } }];
  session.encounter = encounters.createEncounter(session, {
    id: 'encounter:gm-dm', objective: 'Retrieve the ledger and leave.',
    participants: [{ actorId: session.player.id, side: 'player' }, { actorId: companion.instanceId, side: 'ally' },
      ...guards.map(actor => ({ actorId: actor.instanceId, side: 'opponent' }))]
  });
  const valid = sessions.validateSessionV2(session);
  assert.equal(valid.ok, true, JSON.stringify(valid.errors));
  return session;
}
function positionAction(actorId, index) {
  return { type: 'effects', actorId, description: 'Take a position near the table.', effects: [{
    kind: 'fact.assert', fact: { id: 'fact:position:' + index, text: actorId + ' took a position near the table.', visibility: 'public' }
  }] };
}
function actorId(actor) { return actor?.instanceId || actor?.id || actor?.actorId; }

for (const freed of [true, false]) test('formal GM pipeline preserves a sourced offer through acceptance and truthful ' + (freed ? 'fulfillment' : 'changed ending'), () => {
  let session = fixture();
  const originalPromise = 'Overthrow the tyrant and free the people; the patron promises an ash amulet.';
  const offered = begin(session, 'offer:' + freed, [effects({
    kind: 'quest.offer', templateId: 'template:gm-dm:freedom', sourceRefs: ['world:firstQuest:unresolved'],
    template: { title: 'The chained city', description: originalPromise }
  })]);
  assert.equal(offered.dmReceipt.steps[0].status, 'applied', JSON.stringify(offered.dmReceipt));
  session = stage(session, offered, 'The patron offers work: overthrow the tyrant and free the people.').nextSession;
  const questId = session.quests[0].id;
  assert.equal(session.quests[0].status, 'offered');
  assert.ok(session.quests[0].data.sourceRefs.includes('world:firstQuest:unresolved'));
  const accepted = lifecycle.executeQuestCommand(session, {
    kind: 'accept', questId, commandId: 'command:gm-dm:accept:' + freed,
    transactionId: 'tx:gm-dm:accept:' + freed, timestamp: now
  });
  assert.equal(accepted.ok, true, JSON.stringify(accepted.errors));
  session = accepted.session;
  const objective = begin(session, 'objective:' + freed, [effects({
    kind: 'quest.update', questId, currentObjective: { id: 'step:free', title: 'Confront the tyrant and decide the city\'s future' }
  })]);
  session = stage(session, objective, 'The city waits for the confrontation.').nextSession;
  const journalText = freed ? 'I overthrew the tyrant and freed the people.' : 'I overthrew the tyrant, took his throne, and kept the people in chains.';
  const outcome = begin(session, 'outcome:' + freed, [effects({
    kind: 'quest.update', questId, status: 'completed',
    ...(freed ? { completedStepIds: ['step:free'] } : { skippedStepIds: ['step:free'] }),
    outcome: { text: freed ? 'The people are free.' : 'I rule the chained city.', sourceRefs: ['dm:city-outcome'] },
    journal: { text: journalText, sourceRefs: ['dm:city-outcome'] }
  })]);
  assert.equal(outcome.plan.narrativeBrief.dmExecution.quests.find(quest => quest.id === questId).journal.text, journalText);
  const messages = JSON.stringify(buildMessages(outcome.plan.narrativeBrief));
  assert.ok(messages.includes(journalText), 'The actual Narrator messages must receive the truthful completed journal.');
  session = stage(session, outcome, journalText).nextSession;
  assert.equal(session.quests[0].mainObjective, originalPromise);
  assert.equal(session.quests[0].data.questStatement, originalPromise);
  assert.equal(session.quests[0].steps[0].status, freed ? 'completed' : 'skipped');
  assert.equal(session.quests[0].data.journal.text, journalText);
});

test('formal GM staging commits actual object transfer, rejects an invalid action atomically and tells Narrator the executor result', () => {
  const session = fixture();
  const patron = session.actorInstances[0];
  const objectId = 'object:gm-dm:amulet';
  const transaction = begin(session, 'objects', [
    effects({ kind: 'object.create', object: { objectId, name: 'Ash amulet', quantity: 1, description: 'Warm ash sealed in glass.', data: { unique: true } },
      owner: { kind: 'actor', actorId: patron.instanceId } }),
    effects({ kind: 'object.transfer', objectId, from: { kind: 'actor', actorId: patron.instanceId }, to: { kind: 'player' }, quantity: 1 }),
    effects({ kind: 'object.create', object: { objectId: 'object:gm-dm:failed-reward', name: 'False reward', quantity: 1 }, owner: { kind: 'player' } },
      { kind: 'quest.update', questId: 'quest:missing', completedStepIds: ['step:missing'] })
  ]);
  assert.deepEqual(transaction.dmReceipt.steps.map(step => step.status), ['applied', 'applied', 'blocked'], JSON.stringify(transaction.dmReceipt));
  const brief = transaction.plan.narrativeBrief;
  assert.deepEqual(brief.dmExecution.steps.map(step => step.status), ['applied', 'applied', 'blocked']);
  const formal = JSON.stringify(buildMessages(brief));
  assert.ok(formal.includes('object.transfer'), 'Narrator must receive the actual object transfer.');
  assert.ok(formal.includes('dmExecution'), 'The formal Narrator payload must carry executor receipts.');
  assert.ok(formal.includes('unknown-quest'), 'The formal Narrator payload must carry the actual rejected action reason.');
  const candidate = stage(session, transaction, 'The ash amulet is handed over. The additional request produces no reward.').nextSession;
  assert.equal(objects.findObject(candidate, objectId).owner.kind, 'player');
  assert.equal(objects.findObject(candidate, objectId).data.description, 'Warm ash sealed in glass.');
  assert.equal(objects.findObject(candidate, 'object:gm-dm:failed-reward'), null);
  assert.equal(session.player.inventory.some(stack => stack.data?.objectId === objectId), false);
});

test('four-character encounter through GM stage advances one mechanical turn and one lifecycle pulse', () => {
  const session = encounterFixture();
  const healthBefore = primaryResource(session).current;
  const order = session.encounter.order;
  const transaction = begin(session, 'full-round', order.map(positionAction));
  assert.ok(transaction.dmReceipt.steps.every(step => step.status === 'applied'), JSON.stringify(transaction.dmReceipt));
  assert.equal(transaction.dmReceipt.roundCompleted, true);
  const staged = stage(session, transaction, 'The four participants reposition around the table.');
  assert.equal(staged.nextSession.turn, session.turn + 1);
  assert.equal(staged.nextSession.encounter.round, session.encounter.round + 1);
  assert.equal(primaryResource(staged.nextSession).current, healthBefore - 1);
  const pulses = staged.appliedOps.filter(op => op.kind === 'resource.adjust' && op.actorId === session.player.id && op.resourceId === primaryResource(session).id && op.delta === -1 && op.timing === 'end-of-turn');
  assert.equal(pulses.length, 1, JSON.stringify(staged.appliedOps));
});

test('a completed encounter round can record its ending without permitting another action or lifecycle pulse', () => {
  const session = encounterFixture();
  const health = primaryResource(session);
  const outcome = 'Both parties agree to stand down and return to the negotiation.';
  const ending = { kind: 'encounter.end', outcome };
  const transaction = begin(session, 'round-ending', [
    ...session.encounter.order.map(positionAction),
    effects(ending, { kind: 'fact.assert', fact: { id: 'fact:extra-ending', text: 'An extra consequence.' } }),
    { type: 'effects', costs: [{ resourceId: health.id, amount: 1, timing: 'attempt', sourceRefs: ['world-mechanics:dm'] }], effects: [ending] },
    effects({ ...ending, when: 'failure' }),
    effects(ending),
    positionAction(session.player.id, 'after-ending')
  ]);
  const boundarySteps = transaction.dmReceipt.steps.slice(session.encounter.order.length);
  assert.deepEqual(boundarySteps.map(step => step.status), ['blocked', 'blocked', 'blocked', 'applied', 'blocked'], JSON.stringify(boundarySteps));
  for (const step of boundarySteps.filter(step => step.status === 'blocked')) {
    assert.ok(step.problems.some(problem => problem.code === 'dm-round-complete'), JSON.stringify(step));
    assert.deepEqual(step.changes, []);
  }
  assert.equal(transaction.dmReceipt.roundCompleted, true);
  assert.equal(transaction.dmReceipt.encounter.status, 'resolved');
  assert.equal(transaction.resolution.approvedOps.filter(op => op.kind === 'encounter.advance').length, session.encounter.order.length);
  assert.equal(transaction.resolution.approvedOps.filter(op => op.kind === 'encounter.end').length, 1);
  const staged = stage(session, transaction, outcome);
  assert.equal(staged.nextSession.turn, session.turn + 1);
  assert.equal(staged.nextSession.encounter.status, 'resolved');
  assert.equal(staged.nextSession.encounter.outcome, outcome);
  assert.equal(primaryResource(staged.nextSession).current, health.current - 1);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'resource.adjust' && op.timing === 'end-of-turn' && op.actorId === session.player.id && op.resourceId === health.id && op.delta === -1).length, 1);
  assert.ok(!staged.nextSession.canon.facts.some(fact => ['fact:extra-ending', 'fact:position:after-ending'].includes(fact.id)));
});

test('save and reopen between encounter actors retains next actor and prevents replayed player action', () => {
  const source = encounterFixture();
  const playerId = source.player.id;
  const healthBefore = primaryResource(source).current;
  const first = begin(source, 'first-actor', [positionAction(playerId, 0)]);
  let session = stage(source, first, 'The traveler moves into position.').nextSession;
  assert.equal(session.turn, source.turn);
  assert.equal(primaryResource(session).current, healthBefore);
  const nextActor = actorId(encounters.currentActor(session, session.encounter));
  assert.equal(nextActor, 'actor:companion');
  const saved = sessionRuntime.buildSavePayload(session);
  session = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(saved.state)));
  assert.equal(actorId(encounters.currentActor(session, session.encounter)), nextActor);
  const repeated = begin(session, 'repeated-player', [positionAction(playerId, 'duplicate')]);
  assert.equal(repeated.dmReceipt.steps[0].status, 'blocked', JSON.stringify(repeated.dmReceipt));
  session = stage(session, repeated, 'The traveler waits while the others act.').nextSession;
  assert.equal(actorId(encounters.currentActor(session, session.encounter)), nextActor);
  assert.equal(session.turn, source.turn);
  assert.equal(primaryResource(session).current, healthBefore);
  assert.ok(!session.canon.facts.some(fact => fact.id === 'fact:position:duplicate'));
  const remainingOrder = session.encounter.order.slice(session.encounter.cursor);
  const rest = begin(session, 'remaining-actors', remainingOrder.map((id, index) => positionAction(id, index + 1)));
  session = stage(session, rest, 'The companion and guards complete their moves.').nextSession;
  assert.equal(session.encounter.round, source.encounter.round + 1);
  assert.equal(session.turn, source.turn + 1);
  assert.equal(primaryResource(session).current, healthBefore - 1);
  assert.equal(actorId(encounters.currentActor(session, session.encounter)), playerId);
});

test('NPC attack in formal GM pipeline uses shared Resolver and pays only its source-bound ability cost', () => {
  const session = fixture();
  primaryResource(session).resourceRole = 'health';
  const patronId = session.actorInstances[0].instanceId;
  const patron = makeActor(session, patronId, 'Patron');
  patron.resources.push({ id: 'focus', name: 'Focus', current: 5, min: 0, max: 10 });
  const ability = { id: 'ability:focused-strike', name: 'Focused strike', description: 'Spend 2 Focus to make a focused strike.' };
  ability.costBinding = { sourceText: JSON.stringify({ description: ability.description, cost: null }),
    resourceCosts: [{ resourceId: 'focus', amount: 2, timing: 'attempt', sourceRefs: ['world-mechanics:dm'] }] };
  patron.abilities = [ability];
  session.actorInstances = [patron];
  session.scene.actorInstanceIds = [patronId];
  session.scene.actorInteractionModes = { [patronId]: 'present' };
  assert.ok(resolver.validAbilityCostBinding(ability, patronId));
  const action = { type: 'attack', actorId: patronId, targetIds: [session.player.id],
    skillId: 'skill:attack', difficulty: 1, abilityId: ability.id, description: 'The patron lunges with a focused strike.' };
  const transaction = begin(session, 'npc-attack', [action], 'I stand my ground.');
  assert.equal(transaction.dmReceipt.steps[0].status, 'applied', JSON.stringify(transaction.dmReceipt.steps[0].problems.filter(problem => problem.code)));
  assert.equal(transaction.resolution.checks[0].actorId, patronId);
  assert.equal(transaction.resolution.checks[0].targetId, session.player.id);
  assert.equal(transaction.resolution.checks[0].kind, 'attack');
  assert.equal(transaction.resolution.approvedOps.filter(op => op.kind === 'resource.adjust' && op.actorId === patronId && op.resourceId === 'focus' && op.delta === -2).length, 1);
  const committed = stage(session, transaction, 'The patron commits to the strike and spends his focus.').nextSession;
  assert.equal(committed.actorInstances[0].resources.find(resource => resource.id === 'focus').current, 3);
  assert.ok(primaryResource(committed).current < primaryResource(session).current, 'The resolved NPC hit must apply actual player damage.');
  const staleSource = structuredClone(session);
  staleSource.actorInstances[0].abilities[0].description = 'Spend 5 Focus to make a focused strike.';
  assert.equal(resolver.validAbilityCostBinding(staleSource.actorInstances[0].abilities[0], patronId), null);
  const rejected = begin(staleSource, 'npc-stale-cost', [action], 'I keep watching the patron.');
  assert.equal(rejected.dmReceipt.steps[0].status, 'blocked', JSON.stringify(rejected.dmReceipt));
  const after = stage(staleSource, rejected, 'The patron hesitates.').nextSession;
  assert.equal(after.actorInstances[0].resources.find(resource => resource.id === 'focus').current, 5);
  assert.equal(primaryResource(after).current, primaryResource(staleSource).current);
});

test('formal reusable-key use commits a contextual consequence while retaining the same key', () => {
  const session = fixture();
  const key = { stackId: 'stack:gm-key', itemTemplateId: 'item:gm-key', name: 'Brass key', quantity: 1,
    data: { objectId: 'object:gm-key', description: 'Fits the archive gate.', use: { consumeQuantity: 0 } } };
  session.player.inventory.push(key);
  const transaction = begin(session, 'reusable-key', [{
    type: 'use-item', targetIds: [key.stackId], description: 'Unlock the archive gate with the brass key.',
    effects: [{ kind: 'fact.assert', fact: { id: 'fact:archive-gate-open', text: 'The archive gate is unlocked.', visibility: 'public' } }]
  }], 'I unlock the archive gate with my brass key.');
  assert.equal(transaction.dmReceipt.steps[0].status, 'applied', JSON.stringify(transaction.dmReceipt));
  assert.ok(!transaction.resolution.approvedOps.some(op => op.kind === 'inventory.adjust'));
  const candidate = stage(session, transaction, 'The brass key turns and the archive gate unlocks.').nextSession;
  assert.deepEqual(candidate.player.inventory.find(stack => stack.stackId === key.stackId), key);
  assert.ok(candidate.canon.facts.some(fact => fact.id === 'fact:archive-gate-open'));
});

test('ordered damage then Resolver unequip produces the same clamped resource in DM preview and GM candidate', () => {
  const session = fixture();
  session.player.resources = [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 10, min: 0, max: 5 }];
  session.player.inventory.push({ stackId: 'stack:gm-ring', itemTemplateId: 'item:gm-ring', name: 'Vitality ring', quantity: 1,
    data: { effects: [{ type: 'resource', variable: 'hp', value: 5 }] } });
  session.player.equipment.push({ stackId: 'stack:gm-ring', slotId: null, equippedAt: now });
  const actions = [
    effects({ kind: 'resource.adjust', actorId: session.player.id, resourceId: 'hp', delta: -4 }),
    { type: 'unequip', targetIds: ['stack:gm-ring'], description: 'Remove the vitality ring.' }
  ];
  const preview = require('../src/runtime/dm-runtime.js').resolveDmPlan(session, { actions }, {
    action: 'I remove the ring after the impact.', transactionId: 'tx:gm-dm:damage-unequip', timestamp: now
  });
  assert.ok(preview.receipt.steps.every(step => step.status === 'applied'), JSON.stringify(preview.receipt));
  assert.equal(preview.candidateSession.player.resources[0].current, 5, JSON.stringify({ ops: preview.resolution.approvedOps, equipment: preview.candidateSession.player.equipment, resources: preview.candidateSession.player.resources }));
  const transaction = begin(session, 'damage-unequip', actions, 'I remove the ring after the impact.');
  const staged = stage(session, transaction, 'The impact weakens the traveler before the vitality ring is removed.');
  assert.deepEqual(staged.nextSession.player.resources, preview.candidateSession.player.resources);
  assert.deepEqual(staged.nextSession.player.equipment, preview.candidateSession.player.equipment);
  assert.equal(staged.nextSession.player.resources[0].current, 5);
  const clamps = staged.appliedOps.filter(op => op.kind === 'resource.adjust' && op.actorId === session.player.id && op.resourceId === 'hp' && op.clamp === true);
  assert.equal(clamps.length, 1, JSON.stringify(staged.appliedOps));
  assert.equal(clamps[0].delta, -1);
  assert.equal(clamps[0].actionOrder, 1);
});

test('private fact persists this turn while its unique marker is absent from formal Narrator messages', () => {
  const session = fixture();
  const patronId = session.actorInstances[0].instanceId;
  const secretMarker = 'GM_PRIVATE_FACT_MARKER_8c4f6e';
  const publicMarker = 'GM_PUBLIC_FACT_MARKER_3d7b2a';
  const transaction = begin(session, 'fact-visibility', [effects(
    { kind: 'fact.assert', reason: 'Preserve hidden knowledge: ' + secretMarker,
      fact: { id: 'fact:gm-private', text: 'The patron secretly bears ' + secretMarker + '.',
        relatedRefs: [patronId], knownToActorIds: [patronId], visibility: 'private', assertionType: 'fact' } },
    { kind: 'fact.assert', fact: { id: 'fact:gm-public', text: 'The visible seal bears ' + publicMarker + '.', visibility: 'public', assertionType: 'fact' } }
  )], 'I examine the seal.');
  assert.equal(transaction.dmReceipt.steps[0].status, 'applied', JSON.stringify(transaction.dmReceipt));
  assert.ok(JSON.stringify(transaction.dmReceipt).includes(secretMarker), 'The internal receipt must retain the actual private fact.');
  const messages = JSON.stringify(buildMessages(transaction.plan.narrativeBrief));
  assert.ok(!messages.includes(secretMarker), 'A private fact marker must never enter the final Narrator messages.');
  assert.ok(messages.includes(publicMarker), 'The public result must remain available to Narrator.');
  const candidate = stage(session, transaction, 'The seal lies in plain view.').nextSession;
  const saved = candidate.canon.facts.find(fact => fact.id === 'fact:gm-private');
  assert.ok(saved.text.includes(secretMarker));
  assert.equal(saved.visibility, 'private');
  assert.deepEqual(saved.knownToActorIds, [patronId]);
});
