const test = require('node:test');
const assert = require('node:assert/strict');
const sessions = require('../src/runtime/session-v2.js');
const resolver = require('../src/runtime/rule-resolver.js');
const reducer = require('../src/runtime/state-reducer.js');
const { abilityCooldownState } = require('../src/runtime/ability-cooldown.js');

const timestamp = '2026-09-11T00:00:00Z';
function fixture() {
  return sessions.createSessionV2({
    sessionId: 'session:cooldown', timestamp, turn: 4,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Player', resources: [], skills: [{ id: 'skill:notice', name: 'Notice', modifier: 2 }],
      abilities: [{ id: 'ability:focus', name: 'Focus', cooldown: 3 }], inventory: [] },
    actorInstances: [],
    locationState: { currentLocationId: 'location:room', currentAreaId: 'area:room', visitedAreaIds: ['area:room'], discoveredLocationIds: ['location:room'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:room', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}
function resolve(session, overrides = {}, actorId = 'player') {
  return resolver.resolveTurn(session, {
    rawText: 'Use Focus to inspect the lock', kind: 'simple-check', actorId, targetIds: [], parameters: {}, confidence: 1
  }, {
    turn: session.turn + 1, transactionId: 'tx:cooldown:' + (session.turn + 1), timestamp, seed: 'failure',
    adjudicated: true, actionAssessmentRequired: true,
    actionAssessment: {
      status: 'check-required', consequenceFamily: 'utility',
      normalizedIntent: { action: 'simple-check', execution: 'execute' },
      targetRefs: [], itemRefs: [], abilityRefs: [{ id: 'ability:focus' }],
      method: 'Use Focus to inspect the lock.', missingFacts: [],
      checkSpec: { ruleId: 'rule:lock', kind: 'simple-check' },
      reason: 'A formal ability attempt.', ...overrides
    },
    checkRules: { 'rule:lock': { id: 'rule:lock', kind: 'simple-check', skillId: 'skill:notice', difficulty: 10 } }
  });
}
function useOps(result) { return result.approvedOps.filter(op => op.kind === 'ability.use'); }

test('formal failed use persists T5 once, cooldown blocks T6/T7 and permits T8 after save reload', () => {
  const base = fixture();
  const result = resolve(base);
  assert.equal(result.checks.length, 1);
  assert.match(result.checks[0].outcome, /failure/);
  assert.equal(useOps(result).length, 1);
  assert.equal(useOps(result)[0].usedTurn, 5);
  const options = { transactionId: 'tx:commit', timestamp, checks: result.checks };
  const applied = reducer.applyStateOps(base, result.approvedOps, options);
  assert.equal(applied.ok, true, JSON.stringify(applied.errors));
  assert.equal(applied.session.player.abilities[0].lastUsedTurn, 5);
  const duplicate = reducer.applyStateOps(applied.session, result.approvedOps, options);
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.appliedOps.length, 0);
  const reloaded = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(applied.session)));
  const saved = reloaded.session || reloaded;
  assert.equal(saved.player.abilities[0].lastUsedTurn, 5);
  for (const baseTurn of [5, 6]) {
    saved.turn = baseTurn;
    const blocked = resolve(saved);
    assert.equal(blocked.ruling.status, 'blocked');
    assert.equal(blocked.checks.length, 0);
    assert.equal(useOps(blocked).length, 0);
  }
  saved.turn = 7;
  assert.equal(useOps(resolve(saved)).length, 1);
  assert.deepEqual([6, 7, 8].map(turn => abilityCooldownState(saved.player.abilities[0], turn).remaining), [2, 1, 0]);
});

test('mention/consideration, missing or foreign ability refs do not start cooldown', () => {
  assert.equal(abilityCooldownState(fixture().player.abilities[0], 5).ready, true);
  for (const overrides of [
    { normalizedIntent: { action: 'simple-check', execution: 'consideration' } },
    { abilityRefs: [] },
    { abilityRefs: [{ id: 'ability:foreign' }] }
  ]) assert.equal(useOps(resolve(fixture(), overrides)).length, 0);
});

test('ability.use rejects foreign ownership and inconsistent turns atomically', () => {
  const base = fixture();
  const op = useOps(resolve(base))[0];
  for (const patch of [{ actorId: 'npc:foreign' }, { abilityId: 'ability:foreign' }, { usedTurn: 8 }]) {
    const result = reducer.applyStateOps(base, [{ ...op, ...patch }], { transactionId: 'tx:invalid', timestamp });
    assert.equal(result.ok, false);
    assert.equal(result.session.player.abilities[0].lastUsedTurn, undefined);
  }
});

test('shared NPC Resolver uses owned Ability cooldown and rejects another actor ability', () => {
  const live = fixture();
  live.actorInstances.push({
    instanceId: 'actor:guide', templateId: 'npc:guide', name: 'Guide', presence: 'present',
    locationId: 'location:room', areaId: 'area:room', hardFacts: [], knowledge: [], relationships: {},
    capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [],
    skills: [{ id: 'skill:notice', name: 'Notice', modifier: 2 }],
    abilities: [{ id: 'ability:npc-focus', name: 'NPC Focus', cooldown: 3 }]
  });
  live.scene.actorInstanceIds = ['actor:guide'];
  live.scene.actorInteractionModes = { 'actor:guide': 'present' };
  const result = resolve(live, { abilityRefs: [{ id: 'ability:npc-focus' }] }, 'actor:guide');
  assert.equal(useOps(result).length, 1);
  assert.equal(useOps(result)[0].actorId, 'actor:guide');
  const applied = reducer.applyStateOps(live, result.approvedOps, { transactionId: 'tx:npc', timestamp, checks: result.checks });
  assert.equal(applied.ok, true, JSON.stringify(applied.errors));
  assert.equal(applied.session.actorInstances[0].abilities[0].lastUsedTurn, 5);
  applied.session.turn = 5;
  assert.equal(useOps(resolve(applied.session, { abilityRefs: [{ id: 'ability:npc-focus' }] }, 'actor:guide')).length, 0);
  assert.equal(useOps(resolve(live, { abilityRefs: [{ id: 'ability:npc-focus' }] })).length, 0);
});

test('expired forbiddenActions no longer block a formal attempt; active ones still do', () => {
  const live = fixture();
  live.player.statuses = [{ id: 'status:lock', name: 'Lock', source: 'rule', expiresAtTurn: 5,
    data: { forbiddenActions: ['simple-check'] } }];
  assert.equal(resolve(live).ruling.status, 'blocked');
  live.turn = 5;
  assert.equal(resolve(live).checks.length, 1);
});

test('GM committed Narrative Retry retains the single persisted Ability use', () => {
  const gm = require('../src/gm-runtime.js');
  const facade = require('../src/session-runtime.js');
  const live = fixture();
  live.player.resources = [{ id: 'hp', name: 'Health', resourceRole: 'health', current: 10, max: 10, min: 0 }];
  live.player.abilities[0].damage = 1;
  const transaction = gm.beginTurnV2(live, {
    agencyByAssessment: [['attack']], action: 'Use Focus against myself', transactionId: 'tx:ability-gm', now: timestamp, seed: 'failure',
    actionAssessment: {
      status: 'check-required', consequenceFamily: 'attack',
      normalizedIntent: { action: 'attack', execution: 'execute' },
      targetRefs: [{ id: 'player', kind: 'actor' }], itemRefs: [],
      abilityRefs: [{ id: 'ability:focus', kind: 'ability' }],
      method: 'Use Focus against myself', missingFacts: [],
      checkSpec: { kind: 'attack', targetId: 'player' }, reason: 'A formal bound Ability attempt.'
    }
  }, facade, {});
  assert.equal(useOps(transaction.resolution).length, 1);
  const draft = tx => ({ turnPlan: { id: tx.id }, renderedText: 'The effort finishes.',
    draft: { blocks: [{ id: 'body', type: 'narration', text: 'The effort finishes.' }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }, evidence: {} } });
  const staged = gm.stageTurnV2(transaction, draft(transaction), facade, live);
  assert.equal(staged.nextSession.player.abilities[0].lastUsedTurn, 5);
  const reloaded = JSON.parse(JSON.stringify(staged.nextSession));
  const retry = gm.buildCommittedNarrativeRetryV2(reloaded);
  const retried = gm.stageCommittedNarrativeRetryV2(reloaded, retry, draft(retry), timestamp);
  assert.equal(retried.appliedOps.length, 0);
  assert.equal(retried.nextSession.player.abilities[0].lastUsedTurn, 5);
  assert.equal(retried.nextSession.turn, 5);
});
