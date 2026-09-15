import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createAiBridge, buildWorldAgencyMessages } from '../scripts/ai-bridge.mjs';
import { buildMessages } from '../scripts/ai-narrative-smoke.mjs';
const require = createRequire(import.meta.url);
const gm = require('../src/gm-runtime.js');
const facade = require('../src/session-runtime.js');
const v2 = require('../src/runtime/session-v2.js');
const npcPlanner = require('../src/runtime/npc-turn-planner.js');
const { createTurnController } = require('../src/runtime/turn-controller.js');
const now = '2026-09-16T00:00:00Z';
const playerId = 'player:hero', npcId = 'actor:guard-a', otherId = 'actor:guard-b';
function session() {
  return facade.createSessionV2({
    sessionId: 'session:opportunity', timestamp: now,
    worldRef: { id: 'world:test', title: 'Conflict', version: '1', hash: 'test', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard', livingWorld: false },
    player: { id: playerId, name: 'Hero', skills: [{ id: 'skill:attack', name: 'Attack', modifier: -100 }],
      resources: [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 100, min: 0, max: 100 }],
      abilities: [{ id: 'ability:player', name: 'Slash', damage: 1 }], inventory: [], equipment: [], statuses: [] },
    actorInstances: [npcId, otherId].map((id, index) => ({
      instanceId: id, templateId: 'template:' + index, name: 'Guard ' + index, presence: 'present',
      locationId: 'location:a', areaId: 'area:a', currentDesire: 'Attack the Player.',
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      skills: [{ id: 'skill:attack', name: 'Attack', modifier: -100 }],
      abilities: [{ id: 'ability:' + index, name: 'Club', damage: 5 }],
      resources: [{ id: 'hp:' + index, name: 'Health', resourceRole: 'health', current: 100, min: 0, max: 100 }],
      statuses: [], relationships: {}, knowledge: []
    })),
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'],
      discoveredAreaIds: ['area:a', 'area:b'], discoveredLocationIds: ['location:a'],
      sessionAreaOverlays: { 'area:a': { name: 'Courtyard', locationName: 'Keep', exits: [{ targetAreaId: 'area:b' }] }, 'area:b': { name: 'Road', locationName: 'Keep', exits: [] } } },
    scene: { areaId: 'area:a', actorInstanceIds: [npcId, otherId], actorInteractionModes: { [npcId]: 'present', [otherId]: 'present' }, unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}
const draft = { blocks: [{ id: 'b1', type: 'narration', text: 'The courtyard remains quiet.' }] };
function attack(live, extra = {}) {
  return gm.beginTurnV2(live, {
    action: 'Strike Guard 0.', transactionId: 'tx:attack:' + live.revision, now,
    actionAssessmentRequired: true, agencyByAssessment: [['attack']],
    actionAssessment: { status: 'check-required', consequenceFamily: 'attack',
      normalizedIntent: { action: 'attack', execution: 'execute', targetId: npcId },
      targetRefs: [{ id: npcId, kind: 'actor' }], missingFacts: [], reason: 'Resolve the attack.',
      checkSpec: { kind: 'attack', targetId: npcId, skillId: 'skill:attack', difficulty: 10 } },
    ...extra
  }, facade, {});
}
function wait(live, extra = {}) {
  const action = extra.action || 'Wait.';
  const assessmentOptions = action.startsWith('"') ? {} : {
    agencyByAssessment: [[]],
    actionAssessment: { status: 'allowed', consequenceFamily: 'narrative-only',
      normalizedIntent: { action: 'free-action', execution: 'execute' }, targetRefs: [],
      missingFacts: [], reason: 'No lasting state change requested.' }
  };
  return gm.beginTurnV2(live, { action, transactionId: 'tx:wait:' + live.revision, now,
    deferWorldAgencyPlanning: true, ...assessmentOptions, ...extra }, facade, {});
}
function commit(live, tx) {
  const staged = gm.stageTurnV2(tx, { draft }, facade, live);
  gm.preflightTurnV2(live, staged);
  assert.equal(v2.validateSessionV2(staged.nextSession).ok, true);
  return staged.nextSession;
}
const conflict = () => { const live = session(); return commit(live, attack(live)); };
const proposal = (actorRef = npcId, extra = {}) => ({ actorRef, kind: 'attack', targetRefs: [playerId], ...extra });
const evidence = live => gm.recentNpcConflictOpportunityV2(live);

test('A audit stores final Checks and preserves assessment, adjudication and transaction identity', () => {
  const live = session(), tx = attack(live, { actionAdjudicationAudit: { source: 'fixture' } });
  const saved = commit(live, tx), audit = saved.transactions.auditRecords.at(-1);
  assert.deepEqual(audit.checks, tx.resolution.checks);
  assert.deepEqual(audit.actionAssessment, tx.actionAssessment);
  assert.deepEqual(audit.actionAdjudication, tx.actionAdjudicationAudit);
  assert.equal(audit.transactionId, tx.id);
  assert.ok(evidence(saved), JSON.stringify(audit.checks));
  assert.equal(evidence(saved).sourceTransactionId, tx.id);
  assert.deepEqual(evidence(saved).actorIds, [npcId]);
  assert.equal(Object.hasOwn(live.transactions.auditRecords, 'checks'), false);
});

test('A audit also preserves NPC Checks without a Player Assessment', () => {
  const live = conflict();
  const tx = wait(live, { action: '"Hold there."' });
  gm.applyWorldAgencyPlanV2(tx, live, { npcAction: proposal() });
  assert.equal(tx.actionAssessment, undefined);
  assert.equal(tx.resolution.actionSet.attempts.length, 2);
  const checked = tx.resolution.checks;
  assert.equal(checked.length, 1);
  assert.equal(checked[0].actorId, npcId);
  const saved = commit(live, tx);
  assert.deepEqual(saved.transactions.auditRecords.at(-1).checks, checked);
  assert.equal(saved.transactions.auditRecords.at(-1).actionAssessment, undefined);
});

test('A latest gameplay boundary skips trailing explicit Retry only; no older fight search', () => {
  const live = conflict(), original = evidence(live);
  live.transactions.auditRecords.push({ kind: 'narrative-retry' }, { kind: 'narrative-retry' });
  assert.deepEqual(evidence(live), original);
  live.transactions.auditRecords.push({ transactionId: 'tx:noop', checks: [] });
  assert.equal(evidence(live), null);
  live.transactions.auditRecords.push({ kind: 'narrative-retry', checks: live.transactions.auditRecords[0].checks });
  assert.equal(evidence(live), null);
  live.transactions.auditRecords.push(null);
  assert.equal(evidence(live), null);
});

test('A resolved attack evidence is exact, unique, either direction and rejects malformed/non-player checks', () => {
  const live = conflict(), audit = live.transactions.auditRecords.at(-1), base = audit.checks[0];
  audit.checks = [base, base, { ...base, checkId: 'check:npc', actorId: otherId, targetId: playerId }];
  assert.deepEqual(evidence(live).actorIds, [npcId, otherId]);
  assert.deepEqual(evidence(live).sourceCheckIds, [base.checkId, 'check:npc']);
  for (const patch of [{ kind: 'Attack' }, { actorId: npcId, targetId: otherId }, { actorId: playerId, targetId: playerId },
    { targetId: 'missing' }, { actorId: '' }, { targetId: '' }, { checkId: '' }, { outcome: 'pending' },
    { roll: undefined }, { total: null }, { difficulty: '10' }, { inventedResult: true }]) {
    audit.checks = [{ ...base, ...patch }];
    assert.equal(evidence(live), null, JSON.stringify(patch));
  }
  delete audit.checks;
  assert.equal(evidence(live), null);
});

for (const action of ['Wait.', '"Good morning."', 'Watch.']) {
  test('A/B safe narrative action has no request or NPC even with injected planner: ' + action, () => {
    const live = session(), before = structuredClone(live);
    const tx = wait(live, { action });
    assert.equal(tx.resolution.semantics.handling, 'narrative-only');
    assert.equal(tx.worldAgencyPlanningRequest, null);
    gm.applyWorldAgencyPlanV2(tx, live, { npcAction: proposal() });
    assert.equal(tx.resolution.actionSet.attempts.length, 1);
    assert.deepEqual(tx.resolution.approvedOps, []);
    let calls = 0;
    wait(live, { action, transactionId: 'tx:sync', deferWorldAgencyPlanning: false, npcPlanner: () => { calls++; return proposal(); } });
    assert.equal(calls, 0);
    assert.deepEqual(live, before);
  });
}

test('C/E/T failed Player attack enables only conflict actor on wait with livingWorld false', () => {
  const live = conflict(), check = live.transactions.auditRecords.at(-1).checks[0];
  assert.equal(check.outcome, 'failure');
  assert.deepEqual(live.transactions.auditRecords.at(-1).ops, []);
  const tx = wait(live), request = tx.worldAgencyPlanningRequest;
  assert.deepEqual(request.npcCandidates.map(a => a.id), [npcId]);
  assert.deepEqual(request.npcCandidates[0].attackMeans, [{ abilityRef: 'ability:0', name: 'Club' }]);
  assert.equal(request.npcOpportunity.sourceTransactionId, live.transactions.auditRecords.at(-1).transactionId);
  assert.deepEqual(request.npcOpportunity.sourceCheckIds, [check.checkId]);
  const messages = buildWorldAgencyMessages(request);
  assert.deepEqual(JSON.parse(messages[1].content), request);
  assert.match(messages[0].content, /optional even when npcOpportunity/);
});

test('N apply revalidates conflict subset despite forged request; direct planner projection uses subset', () => {
  const live = conflict(), tx = wait(live), base = structuredClone(tx.resolution.actionSet);
  tx.worldAgencyPlanningRequest.npcCandidates.push(npcPlanner.projectCandidate(live.actorInstances[1]));
  gm.applyWorldAgencyPlanV2(tx, live, { npcAction: proposal(otherId) });
  assert.deepEqual(tx.resolution.actionSet, base);
  assert.ok(tx.npcPlanning.diagnostics.some(d => d.code === 'npc-proposal-actor-not-opportunity'));
  let observed;
  const planned = npcPlanner.planNpcTurn({ session: live, allowedActorIds: [npcId], planner: request => { observed = request; return proposal(otherId); } });
  assert.deepEqual(observed.actorRefs.map(a => a.id), [npcId]);
  assert.deepEqual(observed.actors.map(a => a.id), [npcId]);
  assert.equal(planned.proposal, null);
  const stale = wait(live);
  live.transactions.auditRecords.push({ transactionId: 'tx:intervening', checks: [] });
  gm.applyWorldAgencyPlanV2(stale, live, { npcAction: proposal() });
  assert.equal(stale.resolution.actionSet.attempts.length, 1);
});

test('O multiple qualifying actors produce at most one formal current-scene NPC Attempt', () => {
  const live = conflict(), audit = live.transactions.auditRecords.at(-1);
  audit.checks.push({ ...audit.checks[0], checkId: 'check:second', targetId: otherId });
  const tx = wait(live);
  assert.deepEqual(tx.worldAgencyPlanningRequest.npcCandidates.map(a => a.id), [npcId, otherId]);
  gm.applyWorldAgencyPlanV2(tx, live, { npcAction: { proposals: [proposal(), proposal(otherId)] } });
  assert.equal(tx.resolution.actionSet.attempts.length, 2);
  assert.equal(tx.resolution.actionSet.attempts[1].actorId, npcId);
  assert.equal(tx.resolution.checks.length, 1);
});

for (const [label, change] of [
  ['dead', live => { live.actorInstances[0].presence = 'dead'; }],
  ['destroyed', live => { live.actorInstances[0].presence = 'destroyed'; }],
  ['departed', live => { live.actorInstances[0].presence = 'departed'; }],
  ['offstage', live => { live.actorInstances[0].presence = 'offstage'; }],
  ['dead status', live => { live.actorInstances[0].statuses = [{ id: 'dead', name: 'Dead' }]; }],
  ['cannot respond', live => { live.actorInstances[0].capabilities.canRespond = false; }],
  ['Party', live => { live.party.memberActorIds = [npcId]; }],
  ['reachable mode', live => { live.scene.actorInteractionModes[npcId] = 'reachable'; }],
  ['absent scene', live => { live.scene.actorInstanceIds = [otherId]; }],
  ['other location', live => { live.actorInstances[0].locationId = 'location:elsewhere'; }],
  ['other area', live => { live.actorInstances[0].areaId = 'area:b'; }]
]) {
  test('K/L/M physical revalidation excludes ' + label, () => {
    const live = conflict(), earlier = wait(live);
    change(live);
    assert.equal(wait(live).worldAgencyPlanningRequest, null);
    gm.applyWorldAgencyPlanV2(earlier, live, { npcAction: proposal() });
    assert.equal(earlier.resolution.actionSet.attempts.length, 1);
  });
}

test('P/Q exact owned means and omitted fallback retain shared Resolver and Narrator outcome', () => {
  const live = conflict();
  live.actorInstances[0].skills[0].modifier = 100;
  const exact = wait(live);
  gm.applyWorldAgencyPlanV2(exact, live, { npcAction: proposal(npcId, { abilityRef: 'ability:0' }) });
  const npc = exact.resolution.actionSet.attempts[1];
  const damage = npc.resolution.approvedOps.find(op => op.kind === 'combat.damage');
  assert.ok(damage, JSON.stringify(npc));
  assert.equal(damage.sourceRef, 'ability:0');
  assert.deepEqual(npc.assessment.abilityRefs, [{ id: 'ability:0', kind: 'ability' }]);
  const result = JSON.parse(buildMessages(exact.plan.narrativeBrief)[1].content).resolvedResult.combat.combatResults[0];
  assert.equal(result.means.abilityRef, 'ability:0');
  assert.equal(result.harmOccurred, true);
  const generic = wait(live);
  gm.applyWorldAgencyPlanV2(generic, live, { npcAction: proposal() });
  assert.equal(generic.npcPlanning.proposal.fallbackReason, 'npc-attack-means-omitted');
  assert.equal(Object.hasOwn(generic.npcPlanning.proposal, 'abilityRef'), false);
  assert.equal(Object.hasOwn(generic.resolution.approvedOps.find(op => op.kind === 'combat.damage'), 'sourceRef'), false);
});

test('R malformed, foreign, unknown, unsupported means preserve the Player result', () => {
  const live = conflict();
  live.actorInstances[0].abilities.push({ id: 'ability:unsupported', name: 'Spell', damage: '1d6' });
  for (const [abilityRef, code] of [
    ['ability:1', 'npc-proposal-ability-not-owned'], ['ability:missing', 'npc-proposal-ability-unresolved'],
    ['ability:unsupported', 'npc-proposal-ability-unsupported'], [null, 'npc-proposal-ability-unresolved'],
    [{ id: 'ability:0' }, 'npc-proposal-ability-unresolved']
  ]) {
    const tx = wait(live), before = structuredClone(tx.resolution.actionSet);
    gm.applyWorldAgencyPlanV2(tx, live, { npcAction: proposal(npcId, { abilityRef }) });
    assert.deepEqual(tx.resolution.actionSet, before);
    assert.deepEqual(tx.resolution.approvedOps, []);
    assert.ok(tx.npcPlanning.diagnostics.some(d => d.code === code));
  }
});

test('S sync unavailable, throwing, Promise and malformed planners are bounded no-ops', () => {
  const live = conflict();
  for (const planner of [undefined, () => { throw new Error('unavailable'); }, () => Promise.resolve(proposal()), () => ({}), () => ({ actorRef: npcId, kind: 'heal', targetRefs: [playerId] })]) {
    let calls = 0;
    const tx = wait(live, { transactionId: 'tx:failure', deferWorldAgencyPlanning: false,
      npcPlanner: planner && (() => { calls++; return planner(); }) });
    assert.equal(tx.resolution.actionSet.attempts.length, 1);
    assert.deepEqual(tx.resolution.approvedOps, []);
    assert.equal(calls, planner ? 1 : 0);
    assert.ok(tx.npcPlanning.diagnostics.length);
  }
});

test('D/F/G/H/I multi-turn HTTP chain: attack, Retry, wait attack, reload speech no-op, expired wait', async () => {
  let live = session(), calls = 0, returned = { npcAction: proposal() };
  const bridge = createAiBridge({ port: 0, logError: () => {}, planWorldAgency: async messages => {
    calls++;
    const request = JSON.parse(messages[1].content);
    assert.deepEqual(request.npcCandidates.map(a => a.id), [npcId]);
    assert.equal(request.npcOpportunity.kind, 'recent-player-npc-conflict');
    return { value: returned };
  } });
  const address = await bridge.listen();
  const post = async tx => {
    const response = await fetch('http://' + address.host + ':' + address.port + '/gm/world-agency-plan', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request: tx.worldAgencyPlanningRequest })
    });
    assert.equal(response.status, 200);
    gm.applyWorldAgencyPlanV2(tx, live, (await response.json()).plan);
  };
  try {
    live = commit(live, attack(live));
    const originalAudit = structuredClone(live.transactions.auditRecords);
    const before = structuredClone(live);
    const retry = gm.buildCommittedNarrativeRetryV2(live);
    live = gm.stageCommittedNarrativeRetryV2(live, retry, { draft }).nextSession;
    assert.deepEqual(live.transactions.auditRecords.slice(0, -1), originalAudit);
    assert.equal(live.transactions.auditRecords.at(-1).kind, 'narrative-retry');
    assert.equal(live.transactions.auditRecords.at(-1).checks, undefined);
    for (const key of Object.keys(before).filter(k => !['revision', 'updatedAt', 'narrative', 'transactions'].includes(k))) {
      assert.deepEqual(live[key], before[key], key);
    }
    assert.deepEqual(evidence(live), evidence(before));
    const next = wait(live, { transactionId: 'tx:wait:1' });
    await post(next);
    assert.equal(next.resolution.actionSet.attempts.length, 2);
    assert.equal(next.resolution.actionSet.primaryAttemptId, next.resolution.actionSet.attempts[0].attemptId);
    assert.equal(next.resolution.checks.length, 1);
    assert.ok(['failure', 'critical-failure'].includes(next.resolution.checks[0].outcome));
    assert.deepEqual(next.resolution.approvedOps, []);
    const provider = JSON.parse(buildMessages(next.plan.narrativeBrief)[1].content);
    assert.equal(provider.resolvedResult.attempts.length, 2);
    assert.equal(provider.resolvedResult.combat.combatResults[0].harmOccurred, false);
    assert.equal(provider.resolvedResult.combat.combatResults[0].checkId, next.resolution.checks[0].checkId);
    live = v2.normalizeSessionV2(JSON.parse(JSON.stringify(commit(live, next))));
    assert.equal(v2.validateSessionV2(live).ok, true);
    assert.equal(evidence(live).sourceTransactionId, next.id);
    const speech = wait(live, { action: '"Stay back."' });
    assert.equal(speech.actionAssessment, undefined);
    assert.deepEqual(speech.worldAgencyPlanningRequest.npcCandidates.map(a => a.id), [npcId]);
    returned = {};
    await post(speech);
    live = commit(live, speech);
    assert.deepEqual(live.transactions.auditRecords.at(-1).checks, []);
    assert.equal(wait(live).worldAgencyPlanningRequest, null);
    assert.equal(calls, 2);
  } finally { await bridge.close(); }
});

test('W old saves without audit checks remain valid; narrative snapshot cannot create conflict', () => {
  let live = conflict();
  delete live.transactions.auditRecords.at(-1).checks;
  assert.ok(live.narrative.records.at(-1).narrativeRetrySnapshot);
  live = v2.normalizeSessionV2(JSON.parse(JSON.stringify(live)));
  assert.equal(v2.validateSessionV2(live).ok, true);
  assert.equal(wait(live).worldAgencyPlanningRequest, null);
  live = commit(live, attack(live));
  assert.deepEqual(wait(live).worldAgencyPlanningRequest.npcCandidates.map(a => a.id), [npcId]);
});

test('J post-Player formal move removes conflict candidates before request and apply', () => {
  const live = conflict();
  const planningTriggerPlan = { ops: [{ opId: 'op:move', kind: 'player.move', source: 'system',
    reason: 'The current gameplay transaction moves to the road.', evidenceRefs: [], locationId: 'location:a', areaId: 'area:b' }], diagnostics: [] };
  const tx = wait(live, { planningTriggerPlan });
  assert.equal(tx.worldAgencyPlanningRequest, null);
  gm.applyWorldAgencyPlanV2(tx, live, { npcAction: proposal() });
  assert.equal(tx.resolution.actionSet.attempts.length, 1);
  const saved = commit(live, tx);
  assert.equal(saved.locationState.currentAreaId, 'area:b');
  assert.equal(wait(saved).worldAgencyPlanningRequest, null);
});

test('U one current-scene attack and one independent off-screen move share a request', () => {
  const live = conflict();
  live.settings.livingWorld = true;
  const offscreen = { ...structuredClone(live.actorInstances[1]), instanceId: 'actor:offscreen', areaId: 'area:b' };
  live.actorInstances.push(offscreen);
  live.locationState.sessionAreaOverlays['area:b'].exits = [{ id: 'area:c' }];
  live.locationState.sessionAreaOverlays['area:c'] = { exits: [] };
  const tx = wait(live);
  assert.deepEqual(tx.worldAgencyPlanningRequest.npcCandidates.map(a => a.id), [npcId]);
  assert.deepEqual(tx.worldAgencyPlanningRequest.livingWorldCandidates.map(a => a.id), ['actor:offscreen']);
  const livingWorldAction = { actorRef: 'actor:offscreen', action: 'move', destinationRef: { locationId: 'location:a', areaId: 'area:c' } };
  gm.applyWorldAgencyPlanV2(tx, live, { npcAction: proposal(), livingWorldAction });
  assert.equal(tx.resolution.actionSet.attempts.length, 2);
  assert.equal(tx.resolution.checks.length, 1);
  assert.equal(tx.resolution.approvedOps.filter(op => op.kind === 'actor.move').length, 1);
  const saved = commit(live, tx);
  assert.equal(saved.actorInstances.find(a => a.instanceId === 'actor:offscreen').areaId, 'area:c');
  const invalid = wait(live);
  gm.applyWorldAgencyPlanV2(invalid, live, { npcAction: proposal('actor:offscreen'),
    livingWorldAction: { ...livingWorldAction, actorRef: npcId } });
  assert.equal(invalid.resolution.actionSet.attempts.length, 1);
  assert.deepEqual(invalid.resolution.approvedOps, []);
});

for (const phase of ['narrative', 'presentation', 'save']) {
  test('V pending ' + phase + ' recovery survives serialization with one NPC roll and one damage application', async () => {
    const original = conflict();
    original.actorInstances[0].skills[0].modifier = 100;
    let memory = structuredClone(original), disk = structuredClone(original), shouldFail = true;
    let planCalls = 0, npcCalls = 0, narrativeCalls = 0, applied = 0, fixed;
    const adapters = {
      sessionId: original.sessionId, transactionId: 'tx:wait:' + original.revision, kind: 'turn', pipelineVersion: 'v2',
      baseRevision: original.revision, isCurrent: () => true,
      plan: () => {
        planCalls++;
        const tx = wait(original);
        npcCalls++;
        gm.applyWorldAgencyPlanV2(tx, original, { npcAction: proposal(npcId, { abilityRef: 'ability:0' }) });
        fixed = structuredClone(tx.resolution);
        assert.equal(fixed.actionSet.attempts.length, 2);
        assert.equal(fixed.approvedOps.filter(op => op.kind === 'combat.damage').length, 1);
        return tx;
      },
      narrate: () => { narrativeCalls++; if (phase === 'narrative' && shouldFail) throw new Error('Narrative fixture failure'); return { draft }; },
      validate: (tx, result) => gm.stageTurnV2(tx, result, facade, original),
      preflight: staged => gm.preflightTurnV2(memory, staged),
      present: () => { if (phase === 'presentation' && shouldFail) throw new Error('Presentation fixture failure'); },
      persist: candidate => { if (phase === 'save' && shouldFail) throw new Error('Save fixture failure'); const previous = disk; disk = structuredClone(candidate); return () => { disk = previous; }; },
      apply: candidate => { applied++; memory = structuredClone(candidate); },
      snapshot: () => structuredClone(memory), restore: value => { memory = structuredClone(value); }
    };
    const first = createTurnController();
    await first.execute(adapters);
    assert.equal(first.getState(original.sessionId).status, { narrative: 'awaiting-narrative-retry', presentation: 'awaiting-presentation-retry', save: 'recoverable-save-error' }[phase]);
    assert.deepEqual(memory, original);
    const recovery = JSON.parse(JSON.stringify(first.getRecovery(original.sessionId)));
    const restored = createTurnController();
    assert.equal(restored.restoreRecovery(recovery, adapters), true);
    shouldFail = false;
    const result = await restored[{ narrative: 'retryNarrative', presentation: 'retryPresentation', save: 'retrySave' }[phase]](original.sessionId);
    assert.equal(result.status, 'committed', JSON.stringify(result));
    assert.equal(planCalls, 1); assert.equal(npcCalls, 1); assert.equal(applied, 1);
    assert.equal(narrativeCalls, phase === 'narrative' ? 2 : 1);
    assert.deepEqual(memory, disk);
    assert.deepEqual(memory.transactions.auditRecords.at(-1).checks, fixed.checks);
    assert.equal(memory.transactions.auditRecords.filter(a => a.transactionId === adapters.transactionId).length, 1);
    const damage = fixed.approvedOps.find(op => op.kind === 'combat.damage');
    assert.equal(memory.player.resources[0].current, original.player.resources[0].current - damage.amount);
    assert.equal(memory.transactions.auditRecords.at(-1).ops.filter(op => op.kind === 'combat.damage').length, 1);
    assert.deepEqual(wait(memory).worldAgencyPlanningRequest.npcCandidates.map(a => a.id), [npcId]);
  });
}

test('S HTTP provider failure and timeout return once; no-op application preserves committed Player turn', async () => {
  let calls = 0;
  const bridge = createAiBridge({ port: 0, logError: () => {}, planWorldAgency: async () => { calls++; throw Object.assign(new Error('Provider timeout'), { code: 'ETIMEDOUT' }); } });
  const address = await bridge.listen();
  try {
    const live = conflict(), tx = wait(live), before = structuredClone(tx.resolution.actionSet);
    const response = await fetch('http://' + address.host + ':' + address.port + '/gm/world-agency-plan', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request: tx.worldAgencyPlanningRequest })
    });
    assert.equal(response.ok, false);
    gm.applyWorldAgencyPlanV2(tx, live, {});
    assert.deepEqual(tx.resolution.actionSet, before);
    assert.equal(commit(live, tx).turn, live.turn + 1);
    assert.equal(calls, 1);
  } finally { await bridge.close(); }
});

test('X fixed Narrator projection and existing guard retain failed/no-op consequences', () => {
  const contract = require('../src/runtime/narrative-draft-contract.js');
  const live = conflict(), tx = wait(live);
  gm.applyWorldAgencyPlanV2(tx, live, { npcAction: proposal() });
  assert.ok(['failure', 'critical-failure'].includes(tx.resolution.checks[0].outcome));
  const envelope = JSON.parse(buildMessages(tx.plan.narrativeBrief)[1].content);
  assert.equal(envelope.resolvedResult.attempts.length, 2);
  assert.equal(envelope.resolvedResult.combat.combatResults.length, 1);
  assert.equal(envelope.resolvedResult.combat.combatResults[0].harmOccurred, false);
  for (const prose of ['Blood spills.', 'Hero is dead.']) {
    const lint = contract.lintNarrativeDraft({ blocks: [{ id: 'bad', type: 'narration', text: prose }] }, tx.plan.narrativeBrief);
    assert.ok(lint.authorityBlockedCodes.includes('forbidden-outcome-claim-blocked'), JSON.stringify(lint));
  }
  const noop = wait(live);
  gm.applyWorldAgencyPlanV2(noop, live, {});
  const noAction = JSON.parse(buildMessages(noop.plan.narrativeBrief)[1].content).resolvedResult;
  assert.equal(noAction.attempts.length, 1);
  assert.equal(noop.resolution.checks.length, 0);
  assert.deepEqual(noop.resolution.approvedOps, []);
});

test('browser Check validation uses late-installed Resolver schema', async () => {
  const { readFile } = await import('node:fs/promises');
  const vm = await import('node:vm');
  const context = vm.createContext({ console, TextAdventureResourceAuthority: require('../src/runtime/resource-authority.js') });
  vm.runInContext(await readFile(new URL('../src/runtime/contract-runtime.js', import.meta.url), 'utf8'), context);
  vm.runInContext(await readFile(new URL('../src/runtime/rule-resolver.js', import.meta.url), 'utf8'), context);
  const resolver = context.TextAdventureRuleResolver;
  const check = conflict().transactions.auditRecords.at(-1).checks[0];
  assert.equal(resolver.isResolvedCheck(check), false);
  resolver.installRuleResolverSchemas({ resolutionSchema: require('../schemas/runtime-v2/turn-resolution.schema.json') });
  assert.equal(resolver.isResolvedCheck(check), true);
  assert.equal(resolver.isResolvedCheck({ ...check, inventedResult: true }), false);
});
