import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createAiBridge, extractAssessmentAgency } from '../scripts/ai-bridge.mjs';
import { buildMessages, buildActionAssessmentMessages } from '../scripts/ai-narrative-smoke.mjs';

const require = createRequire(import.meta.url);
const gm = require('../src/gm-runtime.js');
const facade = require('../src/session-runtime.js');
const sessionV2 = require('../src/runtime/session-v2.js');
const contract = require('../src/runtime/narrative-draft-contract.js');
const questLifecycle = require('../src/runtime/quest-lifecycle.js');
const now = '2026-09-14T01:00:00Z';

function session() {
  return facade.createSessionV2({
    sessionId: 'session:agency', timestamp: now,
    worldRef: { id: 'world:agency', title: 'Agency', version: '1', hash: 'test', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'hero:root', name: 'Cyran', resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 10, min: 0, max: 10 }],
      skills: [{ id: 'skill:attack', name: 'Attack', modifier: -100 }], inventory: [], equipment: [], statuses: [], abilities: [] },
    actorInstances: [{ instanceId: 'actor:coral', templateId: 'npc:coral', name: 'Coral', presence: 'present',
      locationId: 'location:a', areaId: 'area:a', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
      resources: [{ id: 'coral:hp', name: 'Health', resourceRole: 'health', current: 10, min: 0, max: 10 }], statuses: [], relationships: {}, knowledge: [] }],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'], discoveredLocationIds: ['location:a'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: ['actor:coral'], actorInteractionModes: { 'actor:coral': 'present' }, unresolvedEventIds: [] },
    quests: [{ id: 'quest:offer', templateId: 'quest-template:offer', title: 'Find a lantern', status: 'offered', steps: [{ id: 'step:lantern', title: 'Find a lantern', status: 'locked' }], rewardApplied: false }],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

function assessment(classes = [], overrides = {}) {
  return { status: 'allowed', consequenceFamily: 'speech-social', normalizedIntent: { action: 'respond', execution: 'execute' },
    targetRefs: [], missingFacts: [], reason: 'Interpret the requested response.', agencyClasses: classes, ...overrides };
}

function begin(live, provider = assessment(), extra = {}) {
  const extracted = extractAssessmentAgency(provider);
  assert.deepEqual(extracted.errors, []);
  return gm.beginTurnV2(live, { action: 'Respond to Coral.', transactionId: `tx:agency:${live.turn}`, now,
    actionAssessment: extracted.assessment, agencyByAssessment: extracted.agencyByAssessment, ...extra }, facade, {});
}

const draft = prose => ({ blocks: [{ id: 'b1', type: 'narration', text: prose }] });
const authority = tx => tx.plan.narrativeBrief.playerAgencyAuthority;
const lint = (tx, prose) => contract.lintNarrativeDraft(draft(prose), tx.plan.narrativeBrief);
const attack = () => assessment(['attack'], { status: 'check-required', consequenceFamily: 'attack',
  normalizedIntent: { action: 'strike', execution: 'execute' }, targetRefs: [{ id: 'actor:coral', kind: 'actor' }],
  checkSpec: { kind: 'attack', targetId: 'actor:coral', skillId: 'skill:attack' } });

test('required provider agency contract reaches actual Assessment messages', () => {
  const messages = buildActionAssessmentMessages({ task: {}, playerAction: 'Respond.', authoritativeContext: {} });
  const payload = JSON.parse(messages[1].content);
  assert.ok(payload.actionAssessmentContract.requiredFields.includes('agencyClasses'));
  assert.deepEqual(payload.actionAssessmentContract.shortValidShape.agencyClasses, []);
  assert.match(messages[0].content, /positively requested/);
});

test('failed real attack keeps attempted agency but fixed result forbids hit, damage and death', () => {
  const tx = begin(session(), attack());
  assert.equal(tx.resolution.checks.length, 1);
  assert.ok(['failure', 'critical-failure'].includes(tx.resolution.actionSet.attempts[0].resolution.outcome));
  assert.deepEqual(authority(tx), { contractVersion: 1, attempts: [{ attemptId: tx.resolution.actionSet.primaryAttemptId, actorRef: 'actor@1', classes: ['attack'] }] });
  assert.deepEqual(lint(tx, 'Cyran attacks Coral.').errors, []);
  for (const prose of ['Cyran hits Coral.', 'Blood spills.', 'Coral is dead.']) {
    assert.ok(lint(tx, prose).authorityBlockedCodes.includes('forbidden-outcome-claim-blocked'), prose);
  }
});

for (const [action, execution] of [['Consider attacking Coral.', 'consideration'], ['If I attacked Coral...', 'hypothetical'], ['Do not attack Coral.', 'execute']]) {
  test(`zero protected enactments: ${action}`, () => {
    const tx = begin(session(), assessment([], { normalizedIntent: { action: 'attack', execution } }), { action });
    assert.deepEqual(authority(tx).attempts, []);
    assert.ok(lint(tx, 'Cyran attacks Coral.').errorCodes.includes('unapproved-player-agency'));
  });
}

test('direct speech fast path preserves utterance without physical attack authority', () => {
  const tx = gm.beginTurnV2(session(), { action: '"I will attack tomorrow."', transactionId: 'tx:speech', now }, facade, {});
  assert.deepEqual(authority(tx).attempts, []);
  assert.ok(tx.plan.narrativeBrief.actionPerformanceContext.playerUtterance);
  assert.ok(lint(tx, 'Cyran attacks Coral.').errorCodes.includes('unapproved-player-agency'));
  assert.deepEqual(contract.lintNarrativeDraft({ blocks: [{ id: 'speech', type: 'dialogue', speakerId: 'actor@1', text: 'I will attack tomorrow.' }] }, tx.plan.narrativeBrief).errors, []);
});

test('same respond label distinguishes refusal from ordinary answer and retains second Attempt', () => {
  const refusal = begin(session(), { attempts: [assessment(), assessment(['refuse'])] });
  assert.deepEqual(authority(refusal).attempts, [{ attemptId: 'tx:agency:0:attempt:2', actorRef: 'actor@1', classes: ['refuse'] }]);
  assert.deepEqual(lint(refusal, 'Cyran refuses the mission.').errors, []);
  const answer = begin(session());
  assert.ok(lint(answer, 'Cyran refuses the mission.').errorCodes.includes('unapproved-player-agency'));
});

test('early stop, blocked and hypothetical Attempts never grant protected authority', () => {
  for (const provider of [
    { attempts: [assessment(), assessment(['refuse'], { status: 'blocked' }), assessment(['attack'])] },
    assessment(['attack'], { status: 'blocked' }),
    assessment(['attack'], { normalizedIntent: { action: 'attack', execution: 'hypothetical' } })
  ]) {
    const tx = begin(session(), provider);
    assert.deepEqual(authority(tx).attempts, []);
  }
  const failed = begin(session(), { attempts: [attack(), assessment(['refuse'])] });
  assert.deepEqual(authority(failed).attempts.map(row => row.classes), [['attack']]);
});

test('deferred World Agency preserves Player authority and never grants NPC attack to Player', () => {
  const initial = session();
  const live = gm.stageTurnV2(begin(initial, attack()), { draft: draft('Cyran attacks Coral.') }, facade, initial).nextSession;
  const tx = begin(live, assessment(['refuse']), { deferWorldAgencyPlanning: true });
  gm.applyWorldAgencyPlanV2(tx, live, { npcAction: { actorRef: 'actor:coral', kind: 'attack', targetRefs: [{ id: live.player.id, kind: 'actor' }], method: 'Attack the Player.' } }, {});
  assert.equal(tx.resolution.actionSet.attempts.length, 2);
  assert.equal(tx.resolution.actionSet.attempts[1].actorId, 'actor:coral');
  assert.deepEqual(authority(tx).attempts.map(row => row.classes), [['refuse']]);
  assert.ok(lint(tx, 'Cyran attacks Coral.').errorCodes.includes('unapproved-player-agency'));
});

test('malformed authority fails closed and raw input or whole-object keywords never authorize', () => {
  const tx = begin(session());
  for (const value of [undefined, {}, { contractVersion: 2, attempts: [] },
    { contractVersion: 1, attempts: [{ attemptId: 'a', actorRef: 'actor@2', classes: ['attack'] }] },
    { contractVersion: 1, attempts: [{ attemptId: 'a', actorRef: 'actor@1', classes: ['unknown'] }] },
    { contractVersion: 1, attempts: Array(2).fill({ attemptId: 'a', actorRef: 'actor@1', classes: ['attack'] }) }]) {
    const brief = { ...tx.plan.narrativeBrief, playerAction: 'attack', approvedPlan: { unrelated: 'attack' }, fixedResolution: { unrelated: 'attack' }, playerAgencyAuthority: value };
    assert.ok(contract.lintNarrativeDraft(draft('Cyran attacks Coral.'), brief).errorCodes.includes('unapproved-player-agency'));
  }
});

for (const [agencyClass, prose] of [
  ['accept', 'Cyran accepts the mission.'], ['refuse', 'Cyran refuses the mission.'],
  ['attack', 'Cyran attacks Coral.'], ['kill', 'Cyran kills Coral.'], ['flee', 'Cyran flees.'],
  ['deliver', 'Cyran hands over the key.'], ['pay', 'Cyran pays the price.'], ['promise', 'Cyran promises to return.']
]) {
  test(`protected output class ${agencyClass} requires its own structured signal`, () => {
    const tx = begin(session(), assessment([agencyClass]));
    const brief = { ...tx.plan.narrativeBrief, fixedResolution: {}, forbiddenFacts: [], actionScope: {}, actionPerformanceContext: null };
    assert.equal(contract.lintNarrativeDraft(draft(prose), brief).errorCodes.includes('unapproved-player-agency'), false);
    brief.playerAgencyAuthority = { contractVersion: 1, attempts: [] };
    brief.playerAction = prose;
    brief.approvedPlan = { unrelated: prose };
    assert.ok(contract.lintNarrativeDraft(draft(prose), brief).errorCodes.includes('unapproved-player-agency'));
  });
}

test('ordinary decisive dialogue uses structured classes while exact supplied speech remains speech only', () => {
  const tx = begin(session(), assessment(['refuse']));
  const spoken = { blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'actor@1', text: 'I refuse the mission.' }] };
  assert.deepEqual(contract.lintNarrativeDraft(spoken, tx.plan.narrativeBrief).errors, []);
  const brief = { ...tx.plan.narrativeBrief, playerAction: 'I refuse the mission.', playerAgencyAuthority: { contractVersion: 1, attempts: [] } };
  assert.ok(contract.lintNarrativeDraft(spoken, brief).errors.length);
  const quoted = gm.beginTurnV2(session(), { action: '"I attack tomorrow."', transactionId: 'tx:quoted', now }, facade, {});
  assert.deepEqual(contract.lintNarrativeDraft({ blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'actor@1', text: 'I attack tomorrow.' }] }, quoted.plan.narrativeBrief).errors, []);
  assert.deepEqual(authority(quoted).attempts, []);
});

test('sidecar is normalized without mutating provider objects; Runtime missing and misaligned metadata is recoverable', () => {
  const original = assessment(['promise', 'attack', 'attack', 'accept']);
  const extracted = extractAssessmentAgency(original);
  assert.deepEqual(extracted.agencyByAssessment, [['accept', 'attack', 'promise']]);
  assert.deepEqual(original.agencyClasses, ['promise', 'attack', 'attack', 'accept']);
  assert.equal(Object.hasOwn(extracted.assessment, 'agencyClasses'), false);
  for (const sidecar of [undefined, [], [[], []], ['attack'], [['invalid']], [Array(9).fill('attack')]]) {
    assert.throws(() => gm.beginTurnV2(session(), { action: 'Respond.', actionAssessment: extracted.assessment, agencyByAssessment: sidecar }, facade, {}), error => error.recoverable === true && error.code === 'action-assessment-schema-invalid');
  }
});

test('real Assessment HTTP chain strips valid sidecar and returns recoverable 422 for invalid provider metadata', async () => {
  const live = session();
  const request = gm.buildActionAdjudicationRequestV2(live, { action: 'Respond to Coral.', transactionId: 'tx:http-agency' }, {});
  let provider = { ...assessment(['refuse']), softItemAcquisition: null };
  let calls = 0;
  const bridge = createAiBridge({ port: 0, adjudicate: async () => { calls++; return { assessment: provider, usage: { total_tokens: 1 } }; } });
  const address = await bridge.listen();
  const post = () => fetch(`http://${address.host}:${address.port}/gm/action-assessment`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request }) });
  try {
    const response = await post();
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(result.agencyByAssessment, [['refuse']]);
    assert.equal(JSON.stringify(result.assessment).includes('agencyClasses'), false);
    const tx = gm.beginTurnV2(live, { action: 'Respond to Coral.', transactionId: request.transactionId, now, actionAssessment: result.assessment, agencyByAssessment: result.agencyByAssessment, actionAdjudicationAudit: result.audit, actionBindingRefs: request.bindingRefs }, facade, {});
    const staged = gm.stageTurnV2(tx, { draft: draft('Cyran refuses the mission.') }, facade, live);
    assert.equal(JSON.stringify(staged.nextSession.transactions).includes('agencyClasses'), false);
    assert.equal(JSON.stringify(staged.nextSession.transactions).includes('agencyByAssessment'), false);
    const reload = sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(staged.nextSession)));
    assert.equal(sessionV2.validateSessionV2(reload).ok, true);
    const retry = gm.buildCommittedNarrativeRetryV2(reload);
    assert.deepEqual(retry.plan.narrativeBrief.playerAgencyAuthority, authority(tx));
    assert.deepEqual(JSON.parse(buildMessages(retry.plan.narrativeBrief)[1].content).authorityBoundary.playerAgencyAuthority, authority(tx));
    gm.stageCommittedNarrativeRetryV2(reload, retry, { draft: draft('Cyran quietly refuses the mission.') });
    assert.equal(calls, 1);
    const missing = assessment(); delete missing.agencyClasses;
    for (const invalid of [missing, assessment(['unknown']), assessment('attack'), assessment(Array(9).fill('attack')), { attempts: [assessment(), missing] }, { attempts: [assessment()], agencyClasses: [] }]) {
      provider = invalid;
      const failed = await post();
      assert.equal(failed.status, 422);
      const payload = await failed.json();
      assert.equal(payload.code, 'action-assessment-schema-invalid');
      assert.equal(payload.audit.enteredCheck, false);
    }
  } finally { await bridge.close(); }
});

test('final Actor binding survives JSON/reload and committed Retry freezes formal state and offered Quest', () => {
  const live = session();
  const tx = begin(live);
  const generated = { ref: 'proposal@1', name: 'Deckhand', role: 'sailor', summary: 'A sailor on deck.', participantKind: 'individual', sceneParticipant: true };
  const staged = gm.stageTurnV2(tx, { draft: { blocks: [{ id: 'b1', type: 'dialogue', speakerId: generated.ref, text: 'Steady now.' }], actorProposals: [generated] } }, facade, live);
  assert.doesNotThrow(() => gm.preflightTurnV2(live, staged));
  const saved = sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(staged.nextSession)));
  const record = saved.narrative.records.at(-1);
  const binding = record.narrativeRetrySnapshot.actorBindings.find(row => row.ref === generated.ref);
  assert.ok(saved.actorInstances.some(actor => actor.instanceId === binding.actorInstanceId));
  const retry = gm.buildCommittedNarrativeRetryV2(saved);
  assert.equal(retry.plan.narrativeBrief.narratorActors.find(actor => actor.id === generated.ref).name, 'Deckhand');
  const envelope = JSON.parse(buildMessages(retry.plan.narrativeBrief)[1].content);
  assert.match(envelope.authorityBoundary.committedRetry, /frozen/);
  assert.equal(envelope.outputSpec.actorProposals, undefined);
  assert.ok(envelope.outputSpec.actorRefs.includes(generated.ref));
  const redraft = { blocks: [{ id: 'b2', type: 'dialogue', speakerId: generated.ref, text: 'Keep steady.' }, { id: 'b3', type: 'dialogue', speakerId: 'proposal@2', text: 'An incidental voice.' }], actorProposals: [{ ...generated, ref: 'proposal@2', name: 'Replacement' }] };
  const updated = gm.stageCommittedNarrativeRetryV2(saved, retry, { draft: redraft }, '2026-09-14T01:01:00Z');
  assert.equal(updated.draft.blocks[0].speakerId, binding.actorInstanceId);
  assert.equal(updated.draft.blocks[1].speakerId, undefined);
  assert.equal(updated.draft.blocks[1].type, 'narration');
  const after = updated.nextSession;
  for (const key of Object.keys(saved).filter(key => !['revision', 'updatedAt', 'narrative', 'transactions'].includes(key))) assert.deepEqual(after[key], saved[key], key);
  assert.deepEqual(after.transactions.appliedOpIds, saved.transactions.appliedOpIds);
  assert.deepEqual(after.transactions.auditRecords.slice(0, -1), saved.transactions.auditRecords);
  assert.deepEqual(after.transactions.auditRecords.at(-1).ops, []);
  for (const key of ['checks', 'checkResults', 'settlements', 'narrativeRetrySnapshot', 'turn', 'action']) assert.deepEqual(after.narrative.records.at(-1)[key], record[key], key);
  assert.deepEqual(after.quests, live.quests);
  assert.deepEqual(updated.appliedOps, []);
  assert.equal(sessionV2.validateSessionV2(after).ok, true);
  let later = after;
  for (let turn = 0; turn < 3; turn++) {
    later = gm.stageTurnV2(begin(later), { draft: draft('The sea rolls quietly.') }, facade, later).nextSession;
    assert.deepEqual(later.quests, live.quests);
  }
  const accepted = questLifecycle.executeQuestCommand(later, { transactionId: 'tx:accept-later', commandId: 'command:accept-later', questId: 'quest:offer', kind: 'accept', timestamp: '2026-09-14T01:05:00Z' });
  assert.equal(accepted.ok, true, JSON.stringify(accepted.errors));
  assert.equal(accepted.session.quests[0].id, 'quest:offer');
  assert.equal(accepted.session.quests[0].status, 'active');
});

test('old ordinary snapshot stays readable and playable but Retry requires explicit structured authority', () => {
  const live = session();
  const staged = gm.stageTurnV2(begin(live), { draft: draft('The deck creaks.') }, facade, live);
  const saved = JSON.parse(JSON.stringify(staged.nextSession));
  assert.equal(gm.committedNarrativeRetryEligibilityV2(saved).eligible, true);
  delete saved.narrative.records.at(-1).narrativeRetrySnapshot.plan.narrativeBrief.playerAgencyAuthority;
  const old = sessionV2.normalizeSessionV2(saved);
  assert.equal(sessionV2.validateSessionV2(old).ok, true);
  assert.equal(gm.committedNarrativeRetryEligibilityV2(old).reason, 'structured-authority-insufficient');
  assert.throws(() => gm.buildCommittedNarrativeRetryV2(old), { code: 'structured-authority-insufficient' });
  assert.doesNotThrow(() => gm.stageTurnV2(begin(old), { draft: draft('The deck creaks again.') }, facade, old));
});

test('saved conflicting or nonexistent formal Actor targets make Retry ineligible', () => {
  const live = session();
  const saved = gm.stageTurnV2(begin(live), { draft: draft('The deck creaks.') }, facade, live).nextSession;
  for (const binding of [{ ref: 'actor@1', actorInstanceId: 'actor:coral' }, { ref: 'unsaved', actorInstanceId: 'actor:missing' }]) {
    const invalid = structuredClone(saved);
    invalid.narrative.records.at(-1).narrativeRetrySnapshot.actorBindings.push(binding);
    assert.equal(gm.committedNarrativeRetryEligibilityV2(invalid).reason, 'retry-actor-binding-invalid');
  }
});

test('ordinary staging rejects conflicting formal mappings and omits nonexistent binding targets', () => {
  const live = session();
  const tx = begin(live);
  tx.narratorActorBindings.actorIdsByRef.set('proposal@1', live.player.id);
  const result = { draft: { ...draft('A deckhand holds the railing.'), actorProposals: [{ ref: 'proposal@1', name: 'Deckhand', participantKind: 'individual', sceneParticipant: true }] } };
  assert.throws(() => gm.stageTurnV2(tx, result, facade, live), { code: 'retry-actor-binding-conflict' });
  assert.equal(live.actorInstances.length, 1);
  const valid = begin(live);
  valid.narratorActorBindings.actorIdsByRef.set('actor@99', 'actor:missing');
  const saved = gm.stageTurnV2(valid, { draft: draft('The deck creaks.') }, facade, live).nextSession;
  assert.equal(saved.narrative.records.at(-1).narrativeRetrySnapshot.actorBindings.some(row => row.ref === 'actor@99'), false);
});

test('committed checked combat Retry preserves actual checks, damage, settlements and all gameplay state', () => {
  const live = session();
  live.player.skills[0].modifier = 100;
  const tx = begin(live, attack());
  assert.ok(tx.resolution.approvedOps.some(op => op.kind === 'combat.damage'));
  const committed = gm.stageTurnV2(tx, { draft: draft('Cyran attacks Coral.') }, facade, live).nextSession;
  const before = sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(committed)));
  assert.ok(before.narrative.records.at(-1).checkResults.length);
  assert.ok(before.narrative.records.at(-1).settlements.length);
  const retry = gm.buildCommittedNarrativeRetryV2(before);
  const after = gm.stageCommittedNarrativeRetryV2(before, retry, { draft: draft('Cyran quickly attacks Coral.') }).nextSession;
  const stripPresentation = value => {
    const copy = structuredClone(value);
    delete copy.revision; delete copy.updatedAt;
    const record = copy.narrative.records.at(-1);
    for (const key of ['text', 'blocks', 'generationDiagnostics', 'narrativeRetry', 'stateRevision']) delete record[key];
    delete copy.transactions.lastTransactionId;
    copy.transactions.auditRecords = copy.transactions.auditRecords.filter(row => row.kind !== 'narrative-retry');
    return copy;
  };
  assert.deepEqual(stripPresentation(after), stripPresentation(before));
  assert.deepEqual(retry.plan.narrativeBrief.fixedResolution, before.narrative.records.at(-1).narrativeRetrySnapshot.plan.narrativeBrief.fixedResolution);
});

test('Opening Retry preserves the existing no-Player-Attempt path with explicit empty authority', () => {
  const live = session();
  const tx = gm.beginTurnV2(live, { opening: true, transactionId: 'tx:opening-retry', now }, facade, {
    storyStart: { id: 'start:a', startLocationId: 'location:a', startAreaId: 'area:a', locations: [{ id: 'location:a', name: 'Ship', areas: [{ id: 'area:a', name: 'Deck', exits: [] }] }] }
  });
  const committed = gm.stageTurnV2(tx, { draft: draft('The ship rests in quiet water.') }, facade, live).nextSession;
  const retry = gm.buildCommittedNarrativeRetryV2(sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(committed))));
  assert.deepEqual(retry.plan.narrativeBrief.playerAgencyAuthority, { contractVersion: 1, attempts: [] });
  const after = gm.stageCommittedNarrativeRetryV2(committed, retry, { draft: draft('The water laps against the quiet ship.') }).nextSession;
  assert.equal(after.turn, committed.turn);
  assert.deepEqual(after.actorInstances, committed.actorInstances);
});
