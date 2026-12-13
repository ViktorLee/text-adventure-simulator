import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createBrowserSession } = require('./e2e/fixtures.cjs');
const resolver = require('../src/runtime/rule-resolver.js');
const reducer = require('../src/runtime/state-reducer.js');

// Execute the actual App compiler body; only the surrounding UI/world lookup is stubbed.
// The browser regression separately covers the action UI, persistence and reload.
const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const start = app.indexOf('  function buildSessionV2TurnContext(session) {');
assert.ok(start >= 0);
const end = app.indexOf('\n  }\n', start) + '\n  }'.length;
const buildContext = new Function('sessionRuntimeContext', 'sessionRuntime', 'window',
  app.slice(start, end) + '\nreturn buildSessionV2TurnContext;'
)(() => ({}), { locationGraph: () => ({ nodes: [], exits: [] }) }, { TextAdventureItemUseContext: require('../src/runtime/item-use-context.js'), TextAdventureWorldContinuity: require('../src/runtime/world-continuity.js') });

function fixture() {
  const session = createBrowserSession({ runtimeV2: true });
  session.settings.gameIntensity = 'standard';
  session.player.resources = [
    { id: 'hp', name: 'HP', current: 10, min: 0, max: 20 },
    { id: 'focus', name: 'Focus', current: 2, min: 0, max: 10 }
  ];
  session.player.inventory[0].data.effects = [
    { kind: 'resource', resourceId: 'hp', modifier: 5 },
    { kind: 'resource', resourceId: 'focus', modifier: 3 }
  ];
  return session;
}

const invalidCases = [
  ['wrong explicit ID', effect => Object.assign(effect, { resourceId: 'wrong', name: 'Focus' }), 'item-resource-missing'],
  ['numeric explicit ID', effect => Object.assign(effect, { resourceId: 1, name: 'Focus' }), 'item-resource-invalid-id'],
  ['missing binding', effect => { delete effect.resourceId; }, 'item-resource-missing'],
  ['unsupported effect', effect => { effect.kind = 'status'; }, 'item-effect-unsupported'],
  ['invalid modifier', effect => { effect.modifier = 'unlimited'; }, 'item-effect-invalid-delta'],
  ['null modifier', effect => { effect.modifier = null; }, 'item-effect-invalid-delta'],
  ['empty modifier', effect => { effect.modifier = ''; }, 'item-effect-invalid-delta']
];
for (const [name, mutate, code] of invalidCases) test(`F07 App compiler blocks entire use: ${name}`, () => {
  const session = fixture();
  mutate(session.player.inventory[0].data.effects[1]);
  const before = structuredClone(session);
  const context = buildContext(session).resolverContext;
  const resolution = resolver.resolveTurn(session, '使用 治疗药水', { ...context, transactionId: 'tx:f07:invalid' });
  assert.equal(resolution.ruling.status, 'blocked');
  assert.deepEqual(resolution.approvedOps, []);
  assert.deepEqual(resolution.settlementPreview, []);
  assert.ok(resolution.diagnostics.some(diagnostic => diagnostic.code === code));
  assert.deepEqual(session, before);
});

test('F07 App compiler preserves exact ID priority and supported numeric compatibility', () => {
  const session = fixture();
  const effects = session.player.inventory[0].data.effects;
  Object.assign(effects[0], { name: 'Focus', modifier: '5' });
  delete effects[1].resourceId;
  effects[1].name = 'focus';
  const context = buildContext(session).resolverContext;
  const result = resolver.resolveTurn(session, '使用 治疗药水', { ...context, transactionId: 'tx:f07:ids' });
  assert.deepEqual(result.approvedOps.filter(op => op.kind === 'resource.adjust').map(op => [op.resourceId, op.delta]), [['hp', 5], ['focus', 3]]);
});

test('F07 App compiler preserves passive effects and External bonuses without adding consumable rules', () => {
  for (const data of [
    { effects: [{ skillId: 'skill:notice', modifier: 2 }] },
    { bonuses: [{ type: 'resource', variable: 'hp', value: 5 }, { type: 'stat', variable: 'armor', value: 2 }] },
    { effects: [], legacyVariants: [{ effects: [{ kind: 'resource', resourceId: 'hp', modifier: 5 }] }] }
  ]) {
    const session = fixture();
    session.player.inventory[0].data = data;
    const before = structuredClone(session);
    const context = buildContext(session).resolverContext;
    assert.deepEqual(context.itemRules, {});
    assert.deepEqual(context.intentCatalog, []);
    assert.deepEqual(session, before);
  }
});

test('F07 App compiler keeps identical variants and diagnoses conflicts', () => {
  for (const conflict of [false, true]) {
    const session = fixture();
    const data = session.player.inventory[0].data;
    data.legacyVariants = [{ effects: data.effects }, { effects: conflict ? [data.effects[0]] : structuredClone(data.effects) }];
    delete data.effects;
    const context = buildContext(session).resolverContext;
    const result = resolver.resolveTurn(session, '使用 治疗药水', { ...context, transactionId: 'tx:f07:variants' });
    assert.equal(result.ruling.status, conflict ? 'blocked' : 'allowed');
    if (conflict) assert.ok(result.diagnostics.some(diagnostic => diagnostic.code === 'item-effects-conflicting-variants'));
    else assert.equal(result.approvedOps.filter(op => op.kind === 'resource.adjust').length, 2);
  }
});

test('F07 App compiler keeps different stacks of one template independently bound', () => {
  const session = fixture();
  const second = structuredClone(session.player.inventory[0]);
  second.stackId = 'stack:second';
  second.name = 'Second potion';
  second.data.effects = [{ kind: 'resource', resourceId: 'focus', modifier: 1 }];
  session.player.inventory.push(second);
  const context = buildContext(session).resolverContext;
  const result = resolver.resolveTurn(session, 'Use Second potion', { ...context, transactionId: 'tx:f07:second' });
  assert.deepEqual(result.approvedOps.filter(op => op.kind === 'resource.adjust').map(op => [op.resourceId, op.delta]), [['focus', 1]]);
  const applied = reducer.applyStateOps(session, result.approvedOps, { transactionId: result.transactionId, timestamp: session.updatedAt });
  assert.equal(applied.ok, true, JSON.stringify(applied.errors));
  assert.deepEqual(applied.session.player.inventory.map(stack => stack.quantity), [2, 1]);
});

test('F07 never borrows another stack resource rule for a passive stack of the same template', () => {
  const session = fixture();
  const passive = structuredClone(session.player.inventory[0]);
  passive.stackId = 'stack:passive';
  passive.name = 'Passive item';
  passive.data.effects = [{ skillId: 'skill:notice', modifier: 2 }];
  session.player.inventory.push(passive);
  const context = buildContext(session).resolverContext;
  const result = resolver.resolveTurn(session, {
    rawText: 'Use Passive item', kind: 'use-item', actorId: session.player.id, targetIds: [passive.stackId], parameters: {}, confidence: 1
  }, { ...context, transactionId: 'tx:f07:passive' });
  assert.equal(result.ruling.status, 'blocked');
  assert.deepEqual(result.approvedOps, []);
  assert.ok(result.diagnostics.some(diagnostic => diagnostic.code === 'item-rule-missing'));
});
