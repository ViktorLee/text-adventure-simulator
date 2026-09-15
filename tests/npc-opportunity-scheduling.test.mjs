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
  return gm.beginTurnV2(live, { action: 'Wait.', transactionId: 'tx:wait:' + live.revision, now, deferWorldAgencyPlanning: true, ...extra }, facade, {});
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
  const live = session();
  const tx = gm.beginTurnV2(live, { action: '"Hold there."', transactionId: 'tx:unassessed', now,
    npcPlanner: () => proposal() }, facade, {});
  // Wave A tests persistence independently of the scheduling seam.
  const checked = attack(live).resolution.checks;
  tx.resolution.checks = structuredClone(checked);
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
    { roll: undefined }, { total: null }, { difficulty: '10' }]) {
    audit.checks = [{ ...base, ...patch }];
    assert.equal(evidence(live), null, JSON.stringify(patch));
  }
  delete audit.checks;
  assert.equal(evidence(live), null);
});
