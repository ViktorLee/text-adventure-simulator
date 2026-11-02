const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sessionV2 = require('../src/runtime/session-v2.js');
const resolver = require('../src/runtime/rule-resolver.js');
const reducer = require('../src/runtime/state-reducer.js');

const authored = JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/external-reference/world-packages/official-world-larion-20260910.json'), 'utf8')).abilities['Let Fury Loose'];
const rule = { id: 'rule:fury-check', kind: 'simple-check', skillId: 'skill:notice', difficulty: 10 };
const bindings = {
  'ability@1': { id: 'ability:fury', kind: 'ability' },
  'actor@1': { id: 'player', kind: 'actor' },
  'resource@1': { id: 'player:resource:stamina', resourceId: 'stamina', actorId: 'player', kind: 'resource' },
  'mechanics@1': { id: 'world-mechanics:cost-test', kind: 'mechanics-source' }
};
function session(stamina = 15) {
  return sessionV2.createSessionV2({
    sessionId: 'session:fixed-cost', timestamp: '2026-11-02T00:00:00Z',
    worldRef: { id: 'world:larion-test', title: 'Larion', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Player', resources: [{ id: 'health', name: 'Health', resourceRole: 'health', current: 20, max: 20, min: 0 }, { id: 'stamina', name: 'Stamina', current: stamina, max: 20, min: 0 }],
      skills: [{ id: 'skill:notice', name: 'Notice', modifier: 2 }],
      abilities: [{ id: 'ability:fury', name: authored.name, description: authored.description }], inventory: [] },
    actorInstances: [], locationState: { currentLocationId: 'location:room', currentAreaId: 'area:room', visitedAreaIds: ['area:room'], discoveredLocationIds: ['location:room'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:room', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}
function cost(amount = 5, timing = 'attempt') {
  return { actorId: 'actor@1', resourceId: 'resource@1', amount, timing, sourceRefs: ['mechanics@1'] };
}
function recognition(resourceCosts = [cost()], mode = 'fixed') {
  return { abilityCosts: [{ abilityId: 'ability@1', mode, resourceCosts }] };
}
function resolve(live, mechanicalProposal, id = 'tx:first') {
  const assessment = {
    status: 'check-required', consequenceFamily: 'utility', normalizedIntent: { action: 'simple-check', execution: 'execute' },
    targetRefs: [], itemRefs: [], abilityRefs: [{ id: 'ability@1', kind: 'ability' }], method: 'Use Let Fury Loose.',
    missingFacts: [], checkSpec: { ruleId: rule.id, kind: rule.kind }, reason: 'Resolve the selected Ability.',
    ...(mechanicalProposal === undefined ? {} : { mechanicalProposal })
  };
  try { return resolver.resolveTurn(live, { rawText: 'Use Let Fury Loose', kind: 'simple-check', actorId: 'player', targetIds: [], parameters: {}, confidence: 1 }, {
    transactionId: id, seed: 'failure', adjudicated: true, actionAssessmentRequired: true, actionAssessment: assessment,
    turnLocalBindings: bindings, checkRules: { [rule.id]: rule }
  }); } catch (error) { error.message += JSON.stringify(error.validation || {}); throw error; }
}
function apply(live, result, transactionId) {
  const applied = reducer.applyStateOps(live, result.approvedOps, { transactionId, timestamp: '2026-11-02T00:01:00Z', checks: result.checks });
  assert.equal(applied.ok, true, JSON.stringify(applied.errors));
  return applied.session;
}
function payments(result) { return result.approvedOps.filter(op => op.kind === 'resource.adjust'); }

test('authored Larion fixed fee binds through local refs, persists without cooldown, and pays on the next turn without a proposal', () => {
  assert.match(authored.description, /Spend 5 stamina/);
  const live = session();
  const first = resolve(live, recognition());
  assert.equal(payments(first).length, 1);
  assert.equal(payments(first)[0].delta, -5);
  assert.equal(payments(first)[0].resourceId, 'stamina');
  const after = apply(live, first, 'tx:first');
  assert.equal(after.player.resources.find(resource => resource.id === 'stamina').current, 10);
  assert.equal(after.player.abilities[0].costBinding.resourceCosts[0].actorId, undefined);
  assert.ok(after.player.abilities[0].costBinding.sourceText.includes(authored.description));
  const reloaded = sessionV2.createSessionV2(JSON.parse(JSON.stringify(after)));
  const second = resolve(reloaded, undefined, 'tx:second');
  assert.equal(payments(second).length, 1);
  const final = apply(reloaded, second, 'tx:second');
  assert.equal(final.player.resources.find(resource => resource.id === 'stamina').current, 5);
});

test('unrecognized authored fee and changed source block the attempt without payment or use', () => {
  const live = session();
  const missing = resolve(live);
  assert.equal(missing.checks.length, 0);
  assert.equal(missing.ruling.status, 'blocked');
  assert.ok(missing.diagnostics.some(row => row.code === 'ability-cost-unresolved'));
  assert.equal(missing.approvedOps.some(op => op.kind === 'ability.use' || op.kind === 'resource.adjust'), false);
  const after = apply(live, resolve(live, recognition()), 'tx:first');
  after.player.abilities[0].description += ' Revised by the author.';
  const changed = resolve(after, undefined, 'tx:changed');
  assert.equal(changed.ruling.status, 'blocked');
  assert.ok(changed.diagnostics.some(row => row.code === 'ability-cost-unresolved'));
});

test('bound fixed fee reconciles the same proposal once and blocks a conflicting ability fee', () => {
  const live = session();
  const same = resolve(live, { ...recognition(), resourceCosts: [cost()] });
  assert.equal(payments(same).length, 1);
  const after = apply(live, same, 'tx:first');
  const conflict = resolve(after, recognition([cost(1)]), 'tx:conflict');
  assert.equal(conflict.ruling.status, 'blocked');
  assert.equal(payments(conflict).length, 0);
  assert.ok(conflict.diagnostics.some(row => row.code === 'ability-cost-binding-conflict'));
});

test('unaffordable fixed fee blocks the whole attempt and does not save a binding', () => {
  const result = resolve(session(4), recognition());
  assert.equal(result.ruling.status, 'blocked');
  assert.equal(result.checks.length, 0);
  assert.equal(result.approvedOps.some(op => op.kind === 'ability.use' || op.kind === 'resource.adjust'), false);
});

test('contextual costs require a fresh explicit choice and never become a fixed fee', () => {
  const live = session();
  const result = resolve(live, recognition([], 'contextual'));
  assert.equal(payments(result).length, 0);
  const after = apply(live, result, 'tx:first');
  assert.equal(after.player.abilities[0].costBinding, undefined);
  assert.equal(resolve(after, undefined, 'tx:second').ruling.status, 'blocked');
});

test('confirmed free ability stores an empty binding and permits later use without a new proposal', () => {
  const live = session();
  live.player.abilities[0].description = 'Enter a controlled stance at no resource cost.';
  const first = resolve(live, recognition([]));
  const after = apply(live, first, 'tx:first');
  assert.deepEqual(after.player.abilities[0].costBinding.resourceCosts, []);
  const second = resolve(after, undefined, 'tx:second');
  assert.notEqual(second.ruling.status, 'blocked');
  assert.equal(payments(second).length, 0);
});

test('malformed ability fee recognition stays a blocked diagnostic instead of throwing', () => {
  for (const abilityCosts of [null, [null], [{ abilityId: 'ability@1', mode: 'fixed', resourceCosts: {} }],
    [{ abilityId: 'ability@1', mode: 'fixed', resourceCosts: [null] }]]) {
    const result = resolve(session(), { abilityCosts });
    assert.equal(result.ruling.status, 'blocked');
    assert.equal(result.checks.length, 0);
    assert.ok(result.diagnostics.some(row => row.field === 'abilityCosts'));
  }
});

test('production Assessment exposes only an unchanged valid fee binding without its source snapshot', () => {
  const gm = require('../src/gm-runtime.js');
  const after = apply(session(), resolve(session(), recognition()), 'tx:first');
  const build = () => gm.buildActionAdjudicationRequestV2(after, {
    action: 'Use Let Fury Loose', transactionId: 'tx:assessment-projection'
  }, { world: {} });
  const first = build();
  const projected = first.authoritativeContext.playerCandidates.abilities[0];
  assert.deepEqual(projected.costBinding.resourceCosts, after.player.abilities[0].costBinding.resourceCosts);
  assert.equal(projected.costBinding.sourceText, undefined);
  assert.equal(first.bindingRefs[projected.id].id, 'ability:fury');
  after.player.abilities[0].description += ' New author text.';
  assert.equal(build().authoritativeContext.playerCandidates.abilities[0].costBinding, undefined);
});
