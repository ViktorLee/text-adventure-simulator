import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createBrowserSession } = require('./e2e/fixtures.cjs');
const sessionRuntime = require('../src/session-runtime.js');
const sessions = require('../src/runtime/session-v2.js');
const gm = require('../src/gm-runtime.js');
const reducer = require('../src/runtime/state-reducer.js');
const encounters = require('../src/runtime/encounter-runtime.js');

const now = '2026-11-02T12:00:00.000Z';
const actorId = actor => actor?.instanceId || actor?.id || actor?.actorId;
const health = actor => actor.resources.find(resource => resource.resourceRole === 'health');

function fixture({ poisonEveryone = false } = {}) {
  const session = createBrowserSession({ runtimeV2: true });
  session.settings.uiLanguage = 'en';
  session.settings.narrativeLanguage = 'en';
  session.quests = [];
  session.player.resources = [{ id: 'health', name: 'Health', resourceRole: 'health', current: 10, min: 0, max: 10 }];
  session.player.statuses = [];
  const place = session.locationState;
  const npc = (id, name) => ({
    instanceId: id, templateId: 'template:' + id, name, presence: 'present',
    locationId: place.currentLocationId, areaId: place.currentAreaId,
    hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'health', name: 'Health', resourceRole: 'health', current: 10, min: 0, max: 10 }],
    skills: [], abilities: [], statuses: [], controlledItems: {}, knowledge: [], relationships: {}
  });
  session.actorInstances = [
    npc('actor:companion', 'Companion'),
    npc('actor:guard:1', 'First Guard'),
    npc('actor:guard:2', 'Second Guard')
  ];
  session.scene.actorInstanceIds = session.actorInstances.map(actor => actor.instanceId);
  session.scene.actorInteractionModes = Object.fromEntries(session.scene.actorInstanceIds.map(id => [id, 'present']));
  session.party.memberActorIds = ['actor:companion'];
  const poisoned = poisonEveryone ? [session.player, ...session.actorInstances] : [session.player];
  for (const actor of poisoned) {
    health(actor).current = 1;
    actor.statuses = [{
      id: 'status:poison', name: 'Poison', source: 'world:injury',
      data: { periodicResourceEffects: [{ resourceId: health(actor).id, mode: 'flat', amount: -1 }] }
    }];
  }
  session.encounter = encounters.createEncounter(session, {
    id: 'encounter:lifecycle', objective: 'Hold the archive doorway.',
    participants: [
      { actorId: session.player.id, side: 'player' },
      { actorId: 'actor:companion', side: 'ally' },
      { actorId: 'actor:guard:1', side: 'opponent' },
      { actorId: 'actor:guard:2', side: 'opponent' }
    ]
  });
  assert.equal(sessions.validateSessionV2(session).ok, true);
  return session;
}

function begin(source, suffix, actions) {
  const before = structuredClone(source);
  const transaction = gm.beginDmTurnV2(source, {
    action: 'Hold position while the confrontation continues.',
    transactionId: 'tx:encounter-lifecycle:' + suffix, dmDecision: { actions }, now
  }, sessionRuntime, {});
  assert.deepEqual(source, before);
  return transaction;
}

function position(actorId) {
  return { type: 'effects', actorId, description: 'Hold a position near the doorway.', effects: [] };
}

function stage(source, transaction) {
  const before = structuredClone(source);
  const staged = gm.stageTurnV2(transaction, {
    turnPlan: { id: transaction.id },
    draft: {
      blocks: [{ id: 'lifecycle-b1', type: 'narration', text: 'The room grows quiet between exchanges.', characterActions: [] }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, ['lifecycle-b1']]))
    }
  }, sessionRuntime, source);
  assert.deepEqual(source, before);
  assert.equal(sessions.validateSessionV2(staged.nextSession).ok, true);
  return staged;
}

test('round-end poison realigns the saved next permission after GM staging without another pulse or action', () => {
  const source = fixture();
  const originalToken = source.encounter.actionToken;
  const order = [...source.encounter.order];
  const transaction = begin(source, 'poison-round', order.map(position));
  assert.equal(transaction.dmReceipt.roundCompleted, true);
  assert.ok(transaction.dmReceipt.steps.every(step => step.status === 'applied'), JSON.stringify(transaction.dmReceipt));

  assert.equal(transaction.plan.narrativeBrief.dmExecution.encounter.currentActorId, 'actor:companion', 'Narrator must receive the permission after the actual end-of-round effects.');
  const staged = stage(source, transaction);
  const candidate = staged.nextSession;
  const pulses = staged.appliedOps.filter(op => op.kind === 'resource.adjust'
    && op.actorId === source.player.id && op.resourceId === health(source.player).id && op.timing === 'end-of-turn');
  assert.equal(pulses.length, 1);
  assert.equal(pulses[0].delta, -1);
  assert.equal(candidate.turn, source.turn + 1);
  assert.equal(candidate.encounter.round, source.encounter.round + 1);
  assert.equal(health(candidate.player).current, 0);
  assert.equal(candidate.player.statuses.filter(status => status.id === 'dying').length, 1);
  assert.equal(actorId(encounters.currentActor(candidate, candidate.encounter)), 'actor:companion');
  assert.equal(candidate.encounter.cursor, 1);
  assert.deepEqual(candidate.encounter.receipts.map(receipt => receipt.actorId), order);
  assert.ok(candidate.encounter.receipts.every(receipt => receipt.round === source.encounter.round));

  const saved = sessionRuntime.buildSavePayload(candidate);
  const reopened = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(saved.state)));
  assert.equal(actorId(encounters.currentActor(reopened, reopened.encounter)), 'actor:companion');
  assert.equal(reopened.turn, source.turn + 1);
  assert.equal(health(reopened.player).current, 0);
  const beforeReplay = structuredClone(reopened);
  assert.throws(() => encounters.validateActionToken(reopened.encounter, {
    actorId: source.player.id, actionToken: originalToken
  }), { code: 'encounter-action-stale' });
  const stale = reducer.applyStateOps(reopened, [{
    opId: 'stale:advance', kind: 'encounter.advance', source: 'system', reason: 'Replay an old action.',
    evidenceRefs: [], actorId: source.player.id, actionToken: originalToken
  }], { transactionId: 'tx:stale-lifecycle-token', timestamp: now });
  assert.equal(stale.ok, false);
  assert.equal(stale.errors[0].code, 'encounter-action-conflict');
  assert.deepEqual(reopened, beforeReplay);
  assert.deepEqual(stale.session, beforeReplay);

  const followup = begin(reopened, 'companion-next', [position('actor:companion')]);
  assert.equal(followup.dmReceipt.steps[0].status, 'applied', JSON.stringify(followup.dmReceipt));
  const next = stage(reopened, followup);
  assert.equal(actorId(encounters.currentActor(next.nextSession, next.nextSession.encounter)), 'actor:guard:1');
  assert.equal(next.nextSession.turn, reopened.turn);
  assert.equal(health(next.nextSession.player).current, 0);
  assert.equal(next.appliedOps.filter(op => op.timing === 'end-of-turn' && op.kind === 'resource.adjust').length, 0);
});

test('ordinary DM action previews keep permission until the acting character receipt is written', () => {
  const source = fixture();
  source.player.statuses = [];
  const resourceId = health(source.player).id;
  const rawPreview = reducer.applyStateOps(source, [{
    opId: 'self-injury:preview', kind: 'resource.adjust', source: 'rule', reason: 'A dangerous exertion.',
    evidenceRefs: [], actorId: source.player.id, resourceId, delta: -1, clamp: true
  }], { transactionId: 'tx:self-injury-preview', timestamp: now });
  assert.equal(rawPreview.ok, true, JSON.stringify(rawPreview.errors));
  assert.equal(health(rawPreview.session.player).current, 0);
  assert.equal(rawPreview.session.encounter.actionToken, source.encounter.actionToken);
  assert.equal(rawPreview.session.encounter.cursor, 0);
  assert.equal(rawPreview.session.encounter.receipts.length, 0);

  const transaction = begin(source, 'self-injury', [{
    type: 'effects', actorId: source.player.id, description: 'Make a dangerous exertion.',
    effects: [{ kind: 'resource.adjust', actorId: source.player.id, resourceId, delta: -1, clamp: true }]
  }]);
  assert.equal(transaction.dmReceipt.steps[0].status, 'applied', JSON.stringify(transaction.dmReceipt));
  assert.equal(transaction.resolution.approvedOps.filter(op => op.kind === 'encounter.advance').length, 1);
  const staged = stage(source, transaction);
  assert.equal(staged.nextSession.encounter.receipts.length, 1);
  assert.equal(staged.nextSession.encounter.receipts[0].actorId, source.player.id);
  assert.equal(actorId(encounters.currentActor(staged.nextSession, staged.nextSession.encounter)), 'actor:companion');
  assert.equal(staged.nextSession.turn, source.turn);
  assert.equal(staged.appliedOps.filter(op => op.timing === 'end-of-turn').length, 0);
});

test('round-end incapacitation of everyone preserves the encounter for an explicit outcome', () => {
  const source = fixture({ poisonEveryone: true });
  const transaction = begin(source, 'all-poisoned', source.encounter.order.map(position));
  assert.ok(transaction.dmReceipt.steps.every(step => step.status === 'applied'), JSON.stringify(transaction.dmReceipt));
  const staged = stage(source, transaction);
  const candidate = staged.nextSession;
  assert.equal(candidate.turn, source.turn + 1);
  assert.equal(candidate.encounter.round, source.encounter.round + 1);
  assert.equal(candidate.encounter.status, 'active');
  assert.equal(candidate.encounter.outcome, undefined);
  assert.equal(candidate.encounter.receipts.length, source.encounter.order.length);
  assert.equal(encounters.currentActor(candidate, candidate.encounter), null);
  assert.ok([candidate.player, ...candidate.actorInstances].every(actor => health(actor).current === 0));
  assert.equal(staged.appliedOps.filter(op => op.timing === 'end-of-turn' && op.kind === 'resource.adjust').length, source.encounter.order.length);
  const saved = sessionRuntime.buildSavePayload(candidate);
  const reopened = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(saved.state)));
  assert.equal(reopened.encounter.status, 'active');
  assert.equal(encounters.currentActor(reopened, reopened.encounter), null);
  assert.deepEqual(reopened.encounter.receipts, candidate.encounter.receipts);
});
