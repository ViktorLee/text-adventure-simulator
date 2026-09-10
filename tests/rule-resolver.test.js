const test = require('node:test');
const assert = require('node:assert/strict');
const sessionV2 = require('../src/runtime/session-v2.js');
const resolver = require('../src/runtime/rule-resolver.js');
const reducer = require('../src/runtime/state-reducer.js');
const gm = require('../src/gm-runtime.js');
const potionFixture = require('./fixtures/refactor/potion-use.json');

function createSession({ hp = 10, intensity = 'standard' } = {}) {
  return sessionV2.createSessionV2({
    sessionId: 'session:resolver', timestamp: '2026-07-21T00:00:00Z',
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', experienceFocus: 'exploration', gameIntensity: intensity },
    player: {
      id: 'player', name: 'Player',
      resources: [{ id: 'hp', name: 'HP', current: hp, min: 0, max: 20 }, { id: 'focus', name: 'Focus', current: 1, min: 0, max: 10 }],
      skills: [{ id: 'skill:notice', name: 'Notice', modifier: 2 }, { id: 'skill:athletics', name: 'Athletics', modifier: 1 }, { id: 'skill:attack', name: 'Attack', modifier: 3 }],
      inventory: [{ stackId: 'stack:potion', itemTemplateId: 'item:healing-potion', name: 'Healing potion', quantity: 2 }]
    },
    actorInstances: [],
    locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'], discoveredLocationIds: ['location:a'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: [], unresolvedEventIds: [] }, quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

const itemRules = { 'item:healing-potion': { resourceId: 'hp', delta: 5, consumeQuantity: 1 } };
const usePotion = { rawText: 'Use a healing potion', kind: 'use-item', actorId: 'player', targetIds: ['item:healing-potion'], parameters: {}, confidence: 1 };
const assessment = overrides => ({
  status: 'allowed',
  consequenceFamily: overrides?.normalizedIntent?.action === 'attack' ? 'attack' : 'narrative-only',
  normalizedIntent: { action: 'observe', execution: 'execute' },
  targetRefs: [],
  missingFacts: [],
  reason: 'The action can be described without authoritative state change.',
  ...overrides
});

test('empty and ambiguous inputs produce clarification without StateOps', () => {
  const session = createSession();
  const empty = resolver.resolveTurn(session, '', { transactionId: 'tx:empty' });
  assert.equal(empty.ruling.status, 'needs-clarification');
  assert.deepEqual(empty.approvedOps, []);
  const ambiguous = resolver.resolveTurn(session, { ...usePotion, targetIds: ['item:a', 'item:b'] }, { transactionId: 'tx:ambiguous', itemRules });
  assert.equal(ambiguous.ruling.status, 'needs-clarification');
});

test('dead Player consequential gameplay intents are formally blocked', () => {
  const session = createSession();
  session.player.statuses.push({ id: 'dead', name: 'Dead', source: 'rule', data: { deathTurn: 3, healthResourceId: 'hp' } });
  const result = resolver.resolveTurn(session, usePotion, { transactionId: 'tx:dead-player', itemRules });
  assert.equal(result.ruling.status, 'blocked');
  assert.deepEqual(result.approvedOps, []);
  assert.ok(result.diagnostics.some(entry => entry.code === 'player-dead-action-blocked'));
});

test('A01 potion resolution closes through reducer, settlement preview, and retry idempotency', () => {
  const session = createSession();
  const resolution = gm.resolveTurnV2(session, potionFixture.action, {
    transactionId: 'tx:potion', timestamp: '2026-07-22T00:00:00Z', itemRules,
    intentCatalog: [{ kind: 'use-item', targetId: 'item:healing-potion', phrases: [potionFixture.action] }]
  });
  assert.equal(resolution.ruling.status, 'allowed');
  assert.deepEqual(resolution.approvedOps.map(op => op.kind), ['resource.adjust', 'inventory.adjust']);
  assert.deepEqual(resolution.settlementPreview.map(item => item.delta), [5, -1]);
  const applied = reducer.applyStateOps(session, resolution.approvedOps, { transactionId: resolution.transactionId, timestamp: '2026-07-22T00:00:00Z' });
  assert.equal(applied.session.player.resources.find(item => item.id === 'hp').current, 15);
  assert.equal(applied.session.player.inventory[0].quantity, 1);
  const retry = reducer.applyStateOps(applied.session, resolution.approvedOps, { transactionId: resolution.transactionId, timestamp: '2026-07-22T00:00:00Z' });
  assert.equal(retry.duplicateTransaction, true);
  assert.deepEqual(retry.session, applied.session);
});

test('A02 full HP and unavailable items block without consuming inventory', () => {
  const full = createSession({ hp: 20 });
  const fullResult = resolver.resolveTurn(full, usePotion, { transactionId: 'tx:full', itemRules });
  assert.equal(fullResult.ruling.status, 'blocked');
  assert.deepEqual(fullResult.approvedOps, []);
  const missing = resolver.resolveTurn(full, { ...usePotion, targetIds: ['item:missing'] }, { transactionId: 'tx:missing', itemRules });
  assert.equal(missing.ruling.status, 'blocked');
  assert.deepEqual(missing.semantics, { execution: 'resolved', handling: 'diegetic-blocked', outcome: 'diegetic-blocked' });
  assert.doesNotMatch(missing.ruling.reason, /item:|rule|resolver|schema|runtime|deterministic/i);
  assert.deepEqual(full.player.inventory[0].quantity, 2);
});

test('resource costs fail before item consumption when the resource is insufficient', () => {
  const session = createSession();
  const costlyRules = { 'item:healing-potion': { resourceId: 'focus', delta: -3, consumeQuantity: 1 } };
  const result = resolver.resolveTurn(session, usePotion, { transactionId: 'tx:cost', itemRules: costlyRules });
  assert.equal(result.ruling.status, 'blocked');
  assert.deepEqual(result.approvedOps, []);
  assert.equal(session.player.inventory[0].quantity, 2);
});

test('travel requires one adjacent area and a resolved location', () => {
  const session = createSession();
  const intent = { rawText: 'Travel east', kind: 'travel', actorId: 'player', targetIds: ['area:b'], parameters: {}, confidence: 1 };
  const blocked = resolver.resolveTurn(session, intent, { transactionId: 'tx:blocked', reachableAreaIds: ['area:c'] });
  assert.equal(blocked.ruling.status, 'blocked');
  const unresolved = resolver.resolveTurn(session, intent, { transactionId: 'tx:unresolved', reachableAreaIds: ['area:b'] });
  assert.equal(unresolved.ruling.status, 'needs-clarification');
  const allowed = resolver.resolveTurn(session, intent, { transactionId: 'tx:travel', reachableAreaIds: ['area:b'], locationByArea: { 'area:b': 'location:b' } });
  assert.equal(allowed.ruling.status, 'allowed');
  assert.equal(allowed.approvedOps[0].kind, 'player.move');
});

test('deterministic parser keeps move, travel, use-item, and equip on the local path', () => {
  const catalog = [
    { kind: 'move', targetId: 'area:b', phrases: ['MOVE east'], parameters: { locationId: 'location:a' } },
    { kind: 'travel', targetId: 'location:b', phrases: ['TRAVEL north'], parameters: { travelMode: 'location', locationId: 'location:b' } },
    { kind: 'use-item', targetId: 'item:healing-potion', phrases: ['use potion'] },
    { kind: 'equip', targetId: 'stack:potion', phrases: ['equip potion'], parameters: { slotId: 'hand' } }
  ];
  for (const input of ['MOVE east', 'TRAVEL north', 'use potion', 'equip potion']) {
    assert.equal(resolver.isDeterministicIntent(input, { intentCatalog: catalog }).deterministic, true);
  }
  assert.equal(resolver.isDeterministicIntent('Talk about the weather', { intentCatalog: catalog }).deterministic, false);
});

test('equip without an explicit slot stays deterministic and writes null without inferring item labels', () => {
  const session = createSession();
  session.player.inventory.push({
    stackId: 'stack:ring',
    itemTemplateId: 'item:ring',
    name: 'Ring',
    quantity: 1,
    data: { slot: 'accessory' }
  });
  const intent = {
    rawText: 'Equip ring',
    kind: 'equip',
    actorId: 'player',
    targetIds: ['stack:ring'],
    parameters: {},
    confidence: 1
  };
  assert.equal(resolver.isDeterministicIntent(intent).deterministic, true);
  const resolution = resolver.resolveTurn(session, intent, { transactionId: 'tx:equip-null', timestamp: '2026-07-23T00:00:00Z' });
  assert.equal(resolution.ruling.status, 'allowed');
  assert.equal(resolution.approvedOps[0].kind, 'equipment.equip');
  assert.equal(resolution.approvedOps[0].slotId, null);
});

test('equipped External bonuses share a canonical target contract and do not double count mirrors', () => {
  const session = createSession();
  session.player.attributes = [{ id: 'attunement', name: 'Attunement', value: 2 }];
  session.player.inventory.push({ stackId: 'stack:focus-ring', itemTemplateId: 'item:focus-ring', name: 'Focus Ring', quantity: 1, data: {
    effects: [{ type: 'attribute', variable: 'attunement', value: -1 }],
    bonuses: [{ type: 'attribute', variable: 'attunement', value: -1 }, { type: 'skill', variable: 'skill:notice', value: 3 }]
  } });
  session.player.equipment.push({ stackId: 'stack:focus-ring', slotId: 'ring' });
  assert.deepEqual(resolver.equippedEffects(session).map(effect => ({ kind: effect.kind, targetId: effect.targetId, value: effect.value })), [
    { kind: 'attribute', targetId: 'attunement', value: -1 }, { kind: 'skill', targetId: 'skill:notice', value: 3 }
  ]);
  assert.equal(resolver.checkModifier(session, 'player', 'skill:notice'), 5);
  session.player.equipment = [];
  assert.equal(resolver.checkModifier(session, 'player', 'skill:notice'), 2);
});

test('canonical item modifiers fail closed for unknown targets and equipment never mutates base fields', () => {
  const session = createSession();
  session.player.attributes = [{ id: 'attunement', name: 'Attunement', value: 2 }];
  session.player.inventory.push({
    stackId: 'stack:unknown-bonus', itemTemplateId: 'item:unknown-bonus', name: 'Unknown Charm', quantity: 1,
    data: { bonuses: [{ type: 'attribute', variable: 'missing-attribute', value: 4 }, { type: 'stat', variable: 'damage', value: 1 }] }
  });
  const canonical = resolver.canonicalItemModifiers(session.player.inventory.at(-1), session.player);
  assert.deepEqual(canonical, [{ kind: 'stat', stat: 'damage', value: 1 }]);
  assert.deepEqual(resolver.equippedEffects(session), []);
  const before = structuredClone(session.player.attributes);
  const equipped = reducer.applyStateOps(session, [{
    opId: 'equipment:unknown-bonus:equip', kind: 'equipment.equip', source: 'rule', reason: 'Equip the charm.', evidenceRefs: [], stackId: 'stack:unknown-bonus', slotId: 'amulet', equippedAt: '2026-07-23T00:00:01Z'
  }], { transactionId: 'tx:unknown-bonus:equip', timestamp: '2026-07-23T00:00:01Z' });
  assert.equal(equipped.ok, true);
  assert.deepEqual(resolver.equippedEffects(equipped.session).map(effect => ({ kind: effect.kind, stat: effect.stat, value: effect.value })), [
    { kind: 'stat', stat: 'damage', value: 1 }
  ]);
  const unequipped = reducer.applyStateOps(equipped.session, [{
    opId: 'equipment:unknown-bonus:unequip', kind: 'equipment.unequip', source: 'rule', reason: 'Unequip the charm.', evidenceRefs: [], stackId: 'stack:unknown-bonus'
  }], { transactionId: 'tx:unknown-bonus:unequip', timestamp: '2026-07-23T00:00:02Z' });
  assert.equal(unequipped.ok, true);
  assert.deepEqual(unequipped.session.player.attributes, before);
});

test('External stat damage and armor modifiers use their fixed deterministic rates', () => {
  assert.equal(resolver.resolveCombatDamagePolicy({ outcome: 'success', current: 100, max: 100, abilityDamage: 10, damageMultiplier: 1.1 }).amount, 11);
  assert.equal(resolver.armorMitigationRatio(80), 0.08);
  assert.equal(resolver.armorMitigationRatio(900), 0.9);
});

test('parsed attack consumes the supplied Assessment and executes the authoritative local check', () => {
  const session = createSession();
  session.actorInstances.push({ instanceId: 'npc:luthaire', name: 'Luthaire', presence: 'present', locationId: 'location:a', areaId: 'area:a', capabilities: { canRespond: true }, resources: [], statuses: [], relationships: {} });
  const proposed = assessment({
    status: 'check-required',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'npc:luthaire' },
    targetRefs: [{ id: 'npc:luthaire', kind: 'actor' }],
    requiredFacts: ['target-present'],
    satisfiedFacts: ['target-present'],
    authoritativeEvidence: [{ sourceRef: 'npc:luthaire', fact: 'target-present' }],
    checkSpec: { ruleId: 'attack', targetId: 'npc:luthaire' }
  });
  const resolution = resolver.resolveTurn(session, {
    rawText: 'Attack Luthaire',
    kind: 'attack',
    actorId: 'player',
    targetIds: ['npc:luthaire'],
    parameters: {},
    confidence: 1
  }, {
    transactionId: 'tx:parsed-attack',
    seed: 'tx:parsed-attack',
    adjudicated: true,
    actionAssessment: proposed,
    checkRules: { attack: { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 11 } }
  });
  assert.equal(resolution.checks.length, 1);
  assert.equal(resolution.checks[0].seed, 'tx:parsed-attack');
  assert.equal(resolution.assessment.checkSpec.difficulty, 11);
  assert.equal(resolution.diagnostics.some(entry => entry.policy === 'intent-mapping'), false);
});

test('formal rule priority rejects incompatible candidate hints and preserves explicit rule authority', () => {
  const session = createSession();
  session.actorInstances.push({
    instanceId: 'actor:priority-target', name: 'Priority Target', presence: 'present',
    locationId: 'location:a', areaId: 'area:a', capabilities: { canRespond: true },
    combat: { checkRule: { id: 'combat-target', kind: 'attack', skillId: 'skill:attack', difficulty: 8 } },
    resources: [], statuses: [], relationships: {}
  });
  session.actorInstances.push({
    instanceId: 'actor:other-target', name: 'Other Target', presence: 'present',
    locationId: 'location:a', areaId: 'area:a', capabilities: { canRespond: true },
    resources: [], statuses: [], relationships: {}
  });
  const intent = {
    rawText: 'Attack the priority target', kind: 'attack', actorId: 'player',
    targetIds: ['actor:priority-target'], parameters: {}, confidence: 1
  };
  const rules = {
    'rule:priority-explicit': { id: 'rule:priority-explicit', kind: 'attack', skillId: 'skill:attack', difficulty: 25 },
    'actor:priority-target': { id: 'actor:priority-target', kind: 'attack', skillId: 'skill:attack', difficulty: 13 },
    'actor:other-target': { id: 'actor:other-target', kind: 'attack', skillId: 'skill:attack', difficulty: 5 },
    'rule:relocate': { id: 'rule:relocate', kind: 'relocate', skillId: 'skill:athletics', difficulty: 2 },
    attack: { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 11 }
  };
  const resolve = (transactionId, { ruleId, kind = 'attack', skillId, reason }) => resolver.resolveTurn(session, intent, {
    transactionId, seed: 'npc-success-2',
    actionAssessment: assessment({
      status: 'check-required', consequenceFamily: 'attack',
      normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'actor:priority-target' },
      targetRefs: [{ id: 'actor:priority-target', kind: 'actor' }],
      checkSpec: {
        ruleId, kind, targetId: 'actor:priority-target', ...(skillId ? { skillId } : {})
      },
      ...(reason ? { reason } : {})
    }),
    checkRules: rules
  });

  const withoutSkillHint = resolve('tx:priority-without-hint', {
    ruleId: 'rule:priority-explicit', reason: 'formal explanation A'
  });
  const withSkillHint = resolve('tx:priority-with-hint', {
    ruleId: 'rule:priority-explicit', skillId: 'skill:notice', reason: 'formal explanation B'
  });
  for (const result of [withoutSkillHint, withSkillHint]) {
    assert.equal(result.assessment.checkSpec.ruleId, 'rule:priority-explicit');
    assert.equal(result.assessment.checkSpec.difficulty, 25);
    assert.equal(result.assessment.checkSpec.skillId, 'skill:attack');
    assert.equal(result.checks[0].roll, 18);
  }
  assert.equal(withSkillHint.checks[0].outcome, withoutSkillHint.checks[0].outcome);

  const otherTargetRule = resolve('tx:priority-other-target', { ruleId: 'actor:other-target' });
  assert.deepEqual(otherTargetRule.checks, []);
  assert.deepEqual(otherTargetRule.approvedOps, []);
  assert.ok(otherTargetRule.diagnostics.some(entry => entry.code === 'action-check-rule-conflict'));

  const incompatibleAction = resolve('tx:priority-incompatible-action', {
    ruleId: 'rule:relocate', kind: 'relocate'
  });
  assert.deepEqual(incompatibleAction.checks, []);
  assert.deepEqual(incompatibleAction.approvedOps, []);
  assert.ok(incompatibleAction.diagnostics.some(entry => entry.code === 'action-check-rule-conflict'));

  const proposalLabel = resolve('tx:priority-proposal', { ruleId: 'proposal-only' });
  assert.equal(proposalLabel.assessment.checkSpec.ruleId, 'actor:priority-target');
  assert.equal(proposalLabel.assessment.checkSpec.difficulty, 13);
  assert.equal(proposalLabel.assessment.checkSpec.skillId, 'skill:attack');
});

test('structured consequence family owns routing independently of the descriptive action label', () => {
  const assessedTurn = ({ rawText, action, consequenceFamily, targetRefs = [], abilityRefs, itemRefs, intendedSpeech, healthMax = 20 }) => {
    const session = createSession();
    session.player.abilities = [{ id: 'ability:fire-magic', name: 'Fire Magic', damage: 6 }];
    session.player.inventory.push({ stackId: 'stack:blade', itemTemplateId: 'item:blade', name: 'Blade', quantity: 1, data: { damage: 4 } });
    session.actorInstances.push({
      instanceId: 'actor:accused-youth', templateId: 'npc:accused-youth', name: 'Accused Tarth Youth', presence: 'present', locationId: 'location:a', areaId: 'area:a',
      capabilities: { canMove: true, canSpeak: true, canRespond: true }, hardFacts: [], knowledge: [],
      resources: [{ id: 'resource:vitality', name: 'Vitality', resourceRole: 'health', current: 20, min: 0, ...(healthMax === undefined ? {} : { max: healthMax }) }], statuses: [], relationships: {}
    });
    const proposed = assessment({
      status: consequenceFamily === 'attack' ? 'check-required' : 'allowed',
      consequenceFamily,
      normalizedIntent: {
        action,
        execution: 'execute',
        ...(targetRefs.length === 1 ? { targetId: targetRefs[0].id } : {}),
        ...(intendedSpeech ? { intendedSpeech: { mode: 'direct', text: intendedSpeech } } : {})
      },
      targetRefs,
      ...(abilityRefs ? { abilityRefs } : {}),
      ...(itemRefs ? { itemRefs } : {}),
      ...(consequenceFamily === 'attack' ? { checkSpec: { ruleId: 'attack', kind: 'attack', targetId: targetRefs[0]?.id } } : {})
    });
    return resolver.resolveTurn(session, {
      rawText, kind: 'free-action', actorId: 'player', targetIds: [], parameters: {}, confidence: 0.4
    }, {
      transactionId: `tx:effective:${action}:${rawText}`,
      seed: 'damage:0',
      adjudicated: true,
      actionAssessment: proposed,
      checkRules: { attack: { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 11 } }
    });
  };

  const spell = assessedTurn({
    rawText: 'use fire magic to Accused Tarth Youth',
    action: 'cast', consequenceFamily: 'attack',
    targetRefs: [{ id: 'actor:accused-youth', kind: 'actor' }],
    abilityRefs: [{ id: 'ability:fire-magic', kind: 'ability' }]
  });
  assert.equal(spell.intent.kind, 'attack');
  assert.deepEqual(spell.intent.targetIds, ['actor:accused-youth']);
  assert.equal(spell.intent.parameters.consequenceFamily, 'attack');
  assert.deepEqual(spell.actionSet.attempts[0].intent, spell.intent);
  assert.equal(spell.approvedOps.find(op => op.kind === 'combat.damage')?.amount, 6);

  const weapon = assessedTurn({
    rawText: 'slash the youth with my blade',
    action: 'attack', consequenceFamily: 'attack',
    targetRefs: [{ id: 'actor:accused-youth', kind: 'actor' }],
    itemRefs: [{ id: 'stack:blade', kind: 'item' }]
  });
  assert.equal(weapon.intent.parameters.consequenceFamily, 'attack');
  assert.equal(weapon.approvedOps.find(op => op.kind === 'combat.damage')?.sourceRef, 'stack:blade');

  const utility = assessedTurn({
    rawText: 'use fire magic to light the cold hearth',
    action: 'cast', consequenceFamily: 'utility',
    abilityRefs: [{ id: 'ability:fire-magic', kind: 'ability' }]
  });
  assert.equal(utility.intent.kind, 'free-action');
  assert.equal(utility.intent.parameters.consequenceFamily, 'utility');
  assert.equal(utility.approvedOps.some(op => op.kind === 'combat.damage'), false);

  const speech = assessedTurn({ rawText: '“Stand down.”', action: 'speak', consequenceFamily: 'speech-social', intendedSpeech: 'Stand down.' });
  assert.equal(speech.intent.parameters.consequenceFamily, 'speech-social');
  assert.equal(speech.semantics.handling, 'narrative-only');

  const unsupported = assessedTurn({
    rawText: 'burn the youth', action: 'invoke', consequenceFamily: 'attack', healthMax: null,
    targetRefs: [{ id: 'actor:accused-youth', kind: 'actor' }]
  });
  assert.equal(unsupported.approvedOps.some(op => op.kind === 'combat.damage'), false);
  assert.ok(unsupported.diagnostics.some(entry => entry.code === 'combat-damage-fallback-unavailable'));
  assert.ok(unsupported.actionScope.forbiddenAuthoritativeOutcomes.includes('damage'));

  const invoked = assessedTurn({
    rawText: 'invoke flame against the youth', action: 'invoke', consequenceFamily: 'attack',
    targetRefs: [{ id: 'actor:accused-youth', kind: 'actor' }],
    abilityRefs: [{ id: 'ability:fire-magic', kind: 'ability' }]
  });
  assert.equal(invoked.approvedOps.find(op => op.kind === 'combat.damage')?.amount, 6);

  const misleadingLabel = assessedTurn({
    rawText: 'use the attack stance to warm the hearth', action: 'attack', consequenceFamily: 'utility',
    abilityRefs: [{ id: 'ability:fire-magic', kind: 'ability' }]
  });
  assert.equal(misleadingLabel.intent.kind, 'free-action');
  assert.equal(misleadingLabel.approvedOps.some(op => op.kind === 'combat.damage'), false);

  const movement = assessedTurn({ rawText: 'walk to the gate', action: 'walk', consequenceFamily: 'movement' });
  assert.equal(movement.intent.kind, 'move');
  assert.equal(movement.intent.parameters.consequenceFamily, 'movement');

  assert.throws(
    () => assessedTurn({ rawText: 'cast fire magic', action: 'cast', consequenceFamily: 'attack' }),
    error => error.code === 'action-assessment-target-binding-unresolved'
  );
});

test('resolved attacks apply deterministic Damage only from formal sources and Health Authority', () => {
  const attack = ({ abilityDamage, itemDamage, health = { id: 'resource:vitality', name: 'Vitality', resourceRole: 'health', current: 20, min: 0, max: 20 }, abilityRefs = [], itemRefs = [], seed = 'damage:0' } = {}) => {
    const session = createSession();
    session.player.abilities = abilityDamage === undefined ? [] : [{ id: 'ability:burst', name: 'Burst', damage: abilityDamage }];
    session.player.inventory = itemDamage === undefined ? [] : [{
      stackId: 'stack:blade', itemTemplateId: 'item:blade', name: 'Blade', quantity: 1,
      data: { damage: itemDamage }
    }];
    session.actorInstances.push({
      instanceId: 'actor:target', templateId: 'template:target', name: 'Target', presence: 'present', locationId: 'location:a', areaId: 'area:a',
      capabilities: { canMove: true, canSpeak: true, canRespond: true }, hardFacts: [], knowledge: [],
      resources: Array.isArray(health) ? health : [health], statuses: [], relationships: {}
    });
    const actionAssessment = assessment({
      status: 'check-required',
      normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'actor:target' },
      targetRefs: [{ id: 'actor:target', kind: 'actor' }],
      abilityRefs, itemRefs,
      checkSpec: { ruleId: 'attack', targetId: 'actor:target' }
    });
    return resolver.resolveTurn(session, {
      rawText: 'Attack the target', kind: 'attack', actorId: 'player', targetIds: ['actor:target'], parameters: {}, confidence: 1
    }, {
      transactionId: `tx:damage:${seed}`,
      seed,
      actionAssessment,
      checkRules: { attack: { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 10 } }
    });
  };
  const damageOp = result => result.approvedOps.find(op => op.kind === 'combat.damage');

  const fromAbility = attack({
    abilityDamage: 7, itemDamage: 4,
    abilityRefs: [{ id: 'ability:burst', kind: 'ability' }], itemRefs: [{ id: 'stack:blade', kind: 'item' }]
  });
  assert.equal(fromAbility.checks[0].outcome, 'success');
  assert.equal(damageOp(fromAbility).amount, 7);
  assert.equal(damageOp(fromAbility).sourceRef, 'ability:burst');
  assert.equal(fromAbility.actionScope.forbiddenAuthoritativeOutcomes.includes('damage'), false);

  const fromItem = attack({ itemDamage: 4, itemRefs: [{ id: 'stack:blade', kind: 'item' }] });
  assert.equal(damageOp(fromItem).amount, 4);
  assert.equal(damageOp(fromItem).sourceRef, 'stack:blade');

  const fallback = attack();
  assert.equal(damageOp(fallback).amount, 2);
  assert.equal(Object.hasOwn(damageOp(fallback), 'sourceRef'), false);

  const partial = attack({
    abilityDamage: 7, abilityRefs: [{ id: 'ability:burst', kind: 'ability' }],
    seed: 'damage:10'
  });
  assert.equal(partial.checks[0].outcome, 'partial');
  assert.equal(damageOp(partial).amount, 3);
  const critical = attack({
    abilityDamage: 7, abilityRefs: [{ id: 'ability:burst', kind: 'ability' }],
    seed: 'damage:4'
  });
  assert.equal(critical.checks[0].outcome, 'critical-success');
  assert.equal(damageOp(critical).amount, 11);
  const failure = attack({
    abilityDamage: 7, abilityRefs: [{ id: 'ability:burst', kind: 'ability' }],
    seed: 'damage:12'
  });
  assert.equal(failure.checks[0].outcome, 'failure');
  assert.equal(damageOp(failure), undefined);

  const clamped = attack({
    abilityDamage: 7, abilityRefs: [{ id: 'ability:burst', kind: 'ability' }],
    health: { id: 'resource:vitality', name: 'Vitality', resourceRole: 'health', current: 2, min: 0, max: 20 }
  });
  assert.equal(damageOp(clamped).amount, 2);

  const unsupportedAbility = attack({
    abilityDamage: '1d6', itemDamage: 4,
    abilityRefs: [{ id: 'ability:burst', kind: 'ability' }], itemRefs: [{ id: 'stack:blade', kind: 'item' }]
  });
  assert.equal(damageOp(unsupportedAbility).amount, 4);
  assert.ok(unsupportedAbility.diagnostics.some(entry => entry.code === 'combat-damage-unsupported'));

  const unavailable = attack({ health: { id: 'hp', name: 'HP', current: 20, min: 0, max: 20 } });
  assert.equal(damageOp(unavailable), undefined);
  assert.ok(unavailable.diagnostics.some(entry => entry.code === 'combat-health-authority-unavailable'));
  const ambiguous = attack({ health: [
    { id: 'resource:vitality', name: 'Vitality', resourceRole: 'health', current: 20, min: 0, max: 20 },
    { id: 'resource:other-vitality', name: 'Other Vitality', resourceRole: 'health', current: 20, min: 0, max: 20 }
  ] });
  assert.equal(damageOp(ambiguous), undefined);
  assert.ok(ambiguous.diagnostics.some(entry => entry.code === 'combat-health-authority-ambiguous'));
  const missingMax = attack({ health: { id: 'resource:vitality', name: 'Vitality', resourceRole: 'health', current: 20, min: 0 } });
  assert.equal(damageOp(missingMax), undefined);
  assert.ok(missingMax.diagnostics.some(entry => entry.code === 'combat-damage-fallback-unavailable'));

  const conflictingMin = attack({ health: { id: 'resource:vitality', name: 'Vitality', resourceRole: 'health', current: 20, min: 1, max: 20 } });
  assert.equal(damageOp(conflictingMin), undefined);
  assert.ok(conflictingMin.diagnostics.some(entry => entry.code === 'combat-health-authority-conflict'));
});

test('unsupported adjudicator blocks are downgraded to bounded narrative-only handling', () => {
  const blocked = assessment({ status: 'blocked', reason: 'Authoritative facts do not support this action.' });
  for (const intent of [
    { rawText: 'Open it', kind: 'interact', actorId: 'player', targetIds: ['door:unknown'], parameters: {}, confidence: 1 },
    { rawText: 'Try the mechanism', kind: 'simple-check', actorId: 'player', targetIds: [], parameters: {}, confidence: 1 }
  ]) {
    const resolution = resolver.resolveTurn(createSession(), intent, {
      transactionId: `tx:${intent.kind}`,
      adjudicated: true,
      actionAssessment: blocked
    });
    assert.equal(resolution.ruling.status, 'allowed');
    assert.equal(resolution.semantics.handling, 'narrative-only');
    assert.equal(resolution.assessment.status, 'allowed');
    assert.match(resolution.ruling.reason, /No program-verifiable world obstacle/);
    assert.equal(resolution.diagnostics.some(entry => entry.policy === 'pending-check'), false);
  }
});

test('free actions and interactions receive explicit allowed, blocked, or clarification rulings', () => {
  const session = createSession();
  const free = resolver.resolveTurn(session, 'Look around', { transactionId: 'tx:free', actionAssessment: assessment() });
  assert.equal(free.ruling.status, 'allowed');
  const missingTarget = resolver.resolveTurn(session, { rawText: 'Open it', kind: 'interact', actorId: 'player', targetIds: [], parameters: {}, confidence: 0.6 }, { transactionId: 'tx:interact-missing' });
  assert.equal(missingTarget.ruling.status, 'needs-clarification');
  const blocked = resolver.resolveTurn(session, { rawText: 'Open the vault', kind: 'interact', actorId: 'player', targetIds: ['vault'], parameters: {}, confidence: 1 }, { transactionId: 'tx:interact-blocked', interactableIds: [] });
  assert.equal(blocked.ruling.status, 'blocked');
  const allowed = resolver.resolveTurn(session, { rawText: 'Open the door', kind: 'interact', actorId: 'player', targetIds: ['door'], parameters: {}, confidence: 1 }, { transactionId: 'tx:interact', interactableIds: ['door'] });
  assert.equal(allowed.ruling.status, 'allowed');
});

test('unresolved cliff authority stays narrative-only without changing state', () => {
  const session = createSession();
  const resolution = resolver.resolveTurn(session, {
    rawText: 'I jump off the cliff and die', kind: 'free-action', actorId: 'player', targetIds: [], parameters: {}, confidence: 1
  }, {
    transactionId: 'tx:cliff',
    turn: 1,
    actionAssessment: assessment({
      status: 'check-required',
      normalizedIntent: { action: 'hazardous-movement', execution: 'execute', targetId: 'hazard:cliff' },
      targetRefs: [{ id: 'hazard:cliff', kind: 'hazard' }],
      requiredFacts: ['cliff-exists', 'cliff-is-reachable'],
      satisfiedFacts: ['cliff-exists', 'cliff-is-reachable'],
      authoritativeEvidence: [{ sourceRef: 'hazard:cliff', factIds: ['cliff-exists', 'cliff-is-reachable'] }],
      checkSpec: { ruleId: 'hazard:cliff', kind: 'hazardous-movement', targetId: 'hazard:cliff', skillId: 'skill:athletics', difficulty: 1 }
    })
  });
  assert.equal(resolution.ruling.status, 'allowed');
  assert.equal(resolution.semantics.handling, 'narrative-only');
  assert.equal(resolution.approvedOps.length, 0);
  assert.ok(resolution.assessment.missingFacts.includes('unresolved-authority:hazard:cliff'));
  assert.deepEqual(resolution.checks, []);
  assert.equal(resolver.validateActionAssessment(resolution.assessment).ok, true);
});

test('the same cliff input follows authoritative scene facts instead of keyword matching', () => {
  const session = createSession();
  const proposed = assessment({
    status: 'check-required',
    normalizedIntent: { action: 'hazardous-movement', execution: 'execute', targetId: 'hazard:cliff' },
    targetRefs: [{ id: 'hazard:cliff', kind: 'hazard' }],
    requiredFacts: ['cliff-exists', 'cliff-is-reachable'],
    satisfiedFacts: ['cliff-exists', 'cliff-is-reachable'],
    authoritativeEvidence: [{ sourceRef: 'hazard:cliff', factIds: ['cliff-exists', 'cliff-is-reachable'] }],
    checkSpec: { ruleId: 'hazard:cliff', kind: 'hazardous-movement', targetId: 'hazard:cliff', difficulty: 1 }
  });
  const resolution = resolver.resolveTurn(session, {
    rawText: 'I jump off the cliff', kind: 'free-action', actorId: 'player', targetIds: [], parameters: {}, confidence: 1
  }, {
    transactionId: 'tx:real-cliff',
    turn: 1,
    actionAssessment: proposed,
    hazards: { cliff: { reachable: true } },
    checkRules: { 'hazard:cliff': { id: 'hazard:cliff', kind: 'hazardous-movement', skillId: 'skill:athletics', difficulty: 14 } }
  });
  assert.equal(resolution.ruling.status, 'needs-check');
  assert.equal(resolution.assessment.status, 'check-required');
  assert.equal(resolution.assessment.checkSpec.difficulty, 14);
  assert.equal(resolution.assessment.checkSpec.skillId, 'skill:athletics');
  assert.equal(resolution.approvedOps.length, 0);
});

test('free-action adjudication treats considering a cliff jump as intent only', () => {
  const resolution = resolver.resolveTurn(createSession(), {
    rawText: 'I consider jumping off the cliff', kind: 'free-action', actorId: 'player', targetIds: [], parameters: {}, confidence: 1
  }, {
    transactionId: 'tx:consider',
    turn: 1,
    actionAssessment: assessment({
      status: 'check-required',
      normalizedIntent: { action: 'hazardous-movement', execution: 'consideration' },
      checkSpec: { kind: 'hazardous-movement' }
    })
  });
  assert.equal(resolution.ruling.status, 'allowed');
  assert.equal(resolution.approvedOps.length, 0);
  assert.deepEqual(resolution.actionScope.allowedNarrativeScope, ['describe the attempted action within confirmed scene facts']);
  assert.ok(resolution.actionScope.forbiddenAuthoritativeOutcomes.includes('other permanent state change'));
});

test('unknown actors stay narrative-only while present actors require a check', () => {
  const proposed = assessment({
    status: 'check-required',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'npc:luthaire' },
    targetRefs: [{ id: 'npc:luthaire', kind: 'actor' }],
    requiredFacts: ['target-is-present', 'target-is-interactable'],
    satisfiedFacts: ['target-is-present', 'target-is-interactable'],
    authoritativeEvidence: [{ sourceRef: 'npc:luthaire', factIds: ['target-is-present', 'target-is-interactable'] }],
    checkSpec: { ruleId: 'attack', kind: 'attack', targetId: 'npc:luthaire', difficulty: 1 },
    forbiddenOutcomeClaims: ['automatic target death']
  });
  const absent = resolver.resolveTurn(createSession(), {
    rawText: 'I kill Luthaire', kind: 'free-action', actorId: 'player', targetIds: [], parameters: {}, confidence: 1
  }, { transactionId: 'tx:kill', turn: 1, actionAssessment: proposed });
  assert.equal(absent.ruling.status, 'allowed');
  assert.equal(absent.semantics.handling, 'narrative-only');
  assert.ok(absent.assessment.missingFacts.includes('unresolved-authority:npc:luthaire'));
  assert.deepEqual(absent.approvedOps, []);

  const present = createSession();
  present.actorInstances.push({ instanceId: 'npc:luthaire', name: 'Luthaire', presence: 'present', locationId: 'location:a', areaId: 'area:a', capabilities: { canRespond: true, canMove: true }, resources: [], statuses: [], relationships: {} });
  const falselyAllowed = resolver.resolveTurn(present, {
    rawText: 'I kill Luthaire', kind: 'free-action', actorId: 'player', targetIds: [], parameters: {}, confidence: 1
  }, {
    transactionId: 'tx:false-allow',
    actionAssessment: assessment({
      normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'npc:luthaire' },
      targetRefs: [{ id: 'npc:luthaire', kind: 'actor' }]
    })
  });
  assert.equal(falselyAllowed.ruling.status, 'needs-check');
  assert.deepEqual(falselyAllowed.approvedOps, []);

  const resolved = resolver.resolveTurn(present, {
    rawText: 'I kill Luthaire', kind: 'free-action', actorId: 'player', targetIds: [], parameters: {}, confidence: 1
  }, {
    transactionId: 'tx:present-kill',
    turn: 1,
    actionAssessment: proposed,
    checkRules: { attack: { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 11 } }
  });
  assert.equal(resolved.ruling.status, 'needs-check');
  assert.equal(resolved.assessment.status, 'check-required');
  assert.equal(resolved.assessment.normalizedIntent.targetId, 'npc:luthaire');
  assert.equal(resolved.assessment.checkSpec.difficulty, 11);
  assert.equal(resolved.approvedOps.length, 0);
});

test('program-verifiable departed actors and absent inventory items are diegetic obstacles', () => {
  const departedSession = createSession();
  departedSession.actorInstances.push({
    instanceId: 'npc:departed', name: 'Departed', presence: 'departed',
    locationId: 'location:a', areaId: 'area:a',
    capabilities: { canRespond: true }, resources: [], statuses: [], relationships: {}
  });
  const departed = resolver.resolveTurn(departedSession, {
    rawText: 'Talk to the departed actor', kind: 'free-action', actorId: 'player',
    targetIds: ['npc:departed'], parameters: {}, confidence: 1
  }, {
    transactionId: 'tx:departed-obstacle',
    actionAssessment: assessment({
      status: 'blocked',
      normalizedIntent: { action: 'interact', execution: 'execute', targetId: 'npc:departed' },
      targetRefs: [{ id: 'npc:departed', kind: 'actor' }]
    })
  });
  assert.equal(departed.ruling.status, 'blocked');
  assert.deepEqual(departed.semantics, {
    execution: 'resolved', handling: 'diegetic-blocked', outcome: 'diegetic-blocked'
  });

  const absentItem = resolver.resolveTurn(createSession(), {
    rawText: 'Equip the missing blade', kind: 'free-action', actorId: 'player',
    targetIds: ['stack:missing'], parameters: {}, confidence: 1
  }, {
    transactionId: 'tx:absent-item-obstacle',
    actionAssessment: assessment({
      status: 'allowed',
      normalizedIntent: { action: 'equip', execution: 'execute', targetId: 'stack:missing' },
      targetRefs: [{ id: 'stack:missing', kind: 'item' }]
    })
  });
  assert.equal(absentItem.ruling.status, 'blocked');
  assert.equal(absentItem.semantics.handling, 'diegetic-blocked');
  assert.match(absentItem.ruling.reason, /authoritative inventory/);
});

test('ActionAssessment validation rejects unallowlisted status and result claims', () => {
  const valid = assessment();
  assert.equal(resolver.validateActionAssessment(valid).ok, true);
  assert.equal(resolver.validateActionAssessment({ ...valid, status: 'succeeded' }).ok, false);
  assert.equal(resolver.validateActionAssessment({ ...valid, reason: '' }).ok, false);
  assert.equal(resolver.validateAuthoritativeActionAssessment(createSession(), { rawText: 'Look', kind: 'free-action' }, { ...valid, reason: '' }).recoverable, true);
  assert.equal(resolver.validateAuthoritativeActionAssessment(createSession(), { rawText: 'Look', kind: 'free-action' }, {
    ...valid,
    normalizedIntent: { ...valid.normalizedIntent, stateOps: [{ kind: 'player.move' }] }
  }).code, 'action-assessment-claims-result');
});

test('authoritative ActionAssessment fails unknown refs closed without an evidence ledger', () => {
  const proposed = assessment({
    targetRefs: [{ id: 'actor:unknown', kind: 'actor' }]
  });
  const validated = resolver.validateAuthoritativeActionAssessment(
    createSession(),
    { rawText: 'Attack the target', kind: 'free-action', actorId: 'player', targetIds: [], parameters: {} },
    proposed
  );
  assert.equal(validated.ok, true);
  assert.deepEqual(validated.assessment.targetRefs, []);
  assert.ok(validated.assessment.missingFacts.includes('unresolved-authority:actor:unknown'));
});

test('seeded checks replay and game intensity changes DC and consequences observably', () => {
  const intent = { rawText: 'Inspect the lock', kind: 'simple-check', actorId: 'player', targetIds: ['lock:one'], parameters: { skillId: 'skill:notice', difficulty: 10 }, confidence: 1 };
  const pending = resolver.resolveTurn(createSession(), intent, { transactionId: 'tx:pending' });
  assert.equal(pending.ruling.status, 'needs-check');
  assert.deepEqual(pending.checks, []);
  assert.equal(pending.diagnostics.at(-1).policy, 'pending-check');
  const zeroSeed = resolver.resolveTurn(createSession(), intent, { transactionId: 'tx:zero-seed', seed: 0 });
  assert.equal(zeroSeed.checks.length, 1);
  const first = resolver.resolveTurn(createSession(), intent, { transactionId: 'tx:check', seed: 'fixed-seed' });
  const second = resolver.resolveTurn(createSession(), intent, { transactionId: 'tx:check', seed: 'fixed-seed' });
  assert.deepEqual(first, second);
  const relaxed = resolver.resolveTurn(createSession({ intensity: 'relaxed' }), intent, { transactionId: 'tx:relaxed', seed: 'fixed-seed' });
  const brutal = resolver.resolveTurn(createSession({ intensity: 'brutal' }), intent, { transactionId: 'tx:brutal', seed: 'fixed-seed' });
  assert.equal(brutal.checks[0].difficulty - relaxed.checks[0].difficulty, 6);
  assert.notDeepEqual(brutal.diagnostics, relaxed.diagnostics);
  const partial = resolver.resolveTurn(createSession(), intent, { transactionId: 'tx:partial', seed: 's24' });
  assert.equal(partial.ruling.status, 'partial');
  const relaxedPotion = resolver.resolveTurn(createSession({ intensity: 'relaxed' }), usePotion, { transactionId: 'tx:relaxed-potion', itemRules });
  const brutalPotion = resolver.resolveTurn(createSession({ intensity: 'brutal' }), usePotion, { transactionId: 'tx:brutal-potion', itemRules });
  assert.ok(relaxedPotion.settlementPreview[0].delta > brutalPotion.settlementPreview[0].delta);
});

test('equipped item effects contribute to the next Resolver check', () => {
  const plain = createSession();
  const equipped = createSession();
  equipped.player.inventory.push({ stackId: 'stack:lens', itemTemplateId: 'item:lens', name: 'Notice Lens', quantity: 1, data: { slot: 'accessory', effects: [{ skillId: 'skill:notice', modifier: 3 }] } });
  equipped.player.equipment.push({ stackId: 'stack:lens', slotId: '工具', equippedAt: '2026-06-15T00:00:00.000Z' });
  const intent = { rawText: 'Inspect the lock', kind: 'simple-check', actorId: 'player', targetIds: ['lock:one'], parameters: { skillId: 'skill:notice', difficulty: 10 }, confidence: 1 };
  const withoutItem = resolver.resolveTurn(plain, intent, { transactionId: 'tx:plain-equipment', seed: 'fixed-seed' });
  const withItem = resolver.resolveTurn(equipped, intent, { transactionId: 'tx:with-equipment', seed: 'fixed-seed' });
  assert.equal(withItem.checks[0].total - withoutItem.checks[0].total, 3);
  assert.ok(withItem.diagnostics.some(entry => entry.policy === 'equipment-effects'));
});

test('conflicting legacy item effects never become equipment authority', () => {
  const plain = createSession();
  const conflicted = createSession();
  conflicted.player.inventory.push({
    stackId: 'stack:conflict', itemTemplateId: 'item:conflict', name: 'Conflicted Lens', quantity: 1,
    data: { legacyVariants: [
      { effects: [{ skillId: 'skill:notice', modifier: 3 }] },
      { effects: [{ skillId: 'skill:notice', modifier: 9 }] }
    ] }
  });
  conflicted.player.equipment.push({ stackId: 'stack:conflict', slotId: null, equippedAt: '2026-07-23T00:00:00Z' });
  const intent = { rawText: 'Inspect the lock', kind: 'simple-check', actorId: 'player', targetIds: ['lock:one'], parameters: { skillId: 'skill:notice', difficulty: 10 }, confidence: 1 };
  const baseline = resolver.resolveTurn(plain, intent, { transactionId: 'tx:legacy-conflict-plain', seed: 'fixed-seed' });
  const result = resolver.resolveTurn(conflicted, intent, { transactionId: 'tx:legacy-conflict', seed: 'fixed-seed' });
  assert.equal(result.checks[0].total, baseline.checks[0].total);
  assert.equal(result.diagnostics.some(entry => entry.policy === 'equipment-effects'), false);
});

test('simple and adjudicated checks share the same equipped modifier calculation', () => {
  const plain = createSession();
  const equipped = createSession();
  for (const current of [plain, equipped]) current.actorInstances.push({ instanceId: 'npc:target', name: 'Target', presence: 'present', locationId: 'location:a', areaId: 'area:a', capabilities: { canRespond: true }, resources: [], statuses: [], relationships: {} });
  equipped.player.inventory.push({ stackId: 'stack:lens', itemTemplateId: 'item:lens', name: 'Lens', quantity: 1, data: { effects: [{ skillId: 'skill:attack', modifier: 3 }] } });
  equipped.player.equipment.push({ stackId: 'stack:lens', slotId: null, equippedAt: '2026-07-23T00:00:00Z' });
  const intent = { rawText: 'Attack the target', kind: 'attack', actorId: 'player', targetIds: ['npc:target'], parameters: {}, confidence: 1 };
  const adjudicated = assessment({
    status: 'check-required',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'npc:target' },
    targetRefs: [{ id: 'npc:target', kind: 'actor' }],
    requiredFacts: ['target-present'],
    satisfiedFacts: ['target-present'],
    authoritativeEvidence: [{ sourceRef: 'npc:target', fact: 'target-present' }],
    checkSpec: { ruleId: 'attack', targetId: 'npc:target' }
  });
  const context = {
    seed: 'same-seed',
    actionAssessment: adjudicated,
    checkRules: { attack: { id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 10 } }
  };
  const plainResult = resolver.resolveTurn(plain, intent, { transactionId: 'tx:plain-adjudicated', ...context });
  const equippedResult = resolver.resolveTurn(equipped, intent, { transactionId: 'tx:equipped-adjudicated', ...context });
  const simpleResult = resolver.resolveTurn(equipped, { ...intent, kind: 'simple-check', parameters: { skillId: 'skill:attack', difficulty: 10 } }, { transactionId: 'tx:equipped-simple', seed: 'same-seed' });
  assert.equal(equippedResult.checks[0].total - plainResult.checks[0].total, 3);
  assert.equal(equippedResult.checks[0].total, simpleResult.checks[0].total);
});

test('checked failures and partial results stay narratable and apply outcome ops', () => {
  const session = createSession();
  session.actorInstances.push({
    instanceId: 'npc:target', templateId: 'template:target', name: 'Target', presence: 'present',
    locationId: 'location:a', areaId: 'area:a', hardFacts: [], knowledge: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}
  });
  const proposed = assessment({
    status: 'check-required',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'npc:target' },
    targetRefs: [{ id: 'npc:target', kind: 'actor' }],
    requiredFacts: ['target-present'], satisfiedFacts: ['target-present'],
    authoritativeEvidence: [{ sourceRef: 'npc:target', fact: 'target-present' }],
    checkSpec: { ruleId: 'attack', targetId: 'npc:target' }
  });
  const intent = {
    rawText: 'Attack the target', kind: 'attack', actorId: 'player',
    targetIds: ['npc:target'], parameters: {}, confidence: 1
  };
  const checkRules = {
    attack: {
      id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 15,
      outcomeOps: {
        failure: [{ kind: 'resource.adjust', fields: { actorId: 'player', resourceId: 'focus', delta: -1 } }],
        'critical-failure': [{ kind: 'resource.adjust', fields: { actorId: 'player', resourceId: 'hp', delta: -2 } }],
        partial: [
          { kind: 'resource.adjust', fields: { actorId: 'player', resourceId: 'hp', delta: 1, clamp: true } },
          { kind: 'resource.adjust', fields: { actorId: 'player', resourceId: 'focus', delta: -1 } }
        ]
      }
    }
  };
  const resolve = (seed, transactionId) => resolver.resolveTurn(session, intent, {
    transactionId, seed, adjudicated: true, actionAssessment: proposed, checkRules
  });

  const failure = resolve('outcome-2', 'tx:failure');
  assert.equal(failure.checks[0].outcome, 'failure');
  assert.deepEqual(failure.semantics, { execution: 'resolved', handling: 'checked', outcome: 'failure' });
  assert.equal(failure.ruling.status, 'allowed');
  assert.equal(failure.approvedOps.length, 1);
  assert.ok(failure.narrativeContract.stopCondition);
  assert.ok(failure.narrativeContract.forbiddenFacts.includes('successful execution'));
  const failedState = reducer.applyStateOps(session, failure.approvedOps, { transactionId: failure.transactionId, timestamp: '2026-07-24T00:00:00Z' });
  assert.equal(failedState.ok, true);
  assert.equal(failedState.session.player.resources.find(item => item.id === 'focus').current, 0);

  const critical = resolve('outcome-6', 'tx:critical-failure');
  assert.equal(critical.checks[0].outcome, 'critical-failure');
  assert.deepEqual(critical.semantics, { execution: 'resolved', handling: 'checked', outcome: 'critical-failure' });
  assert.equal(critical.ruling.status, 'allowed');
  assert.equal(critical.approvedOps.length, 1);

  const partial = resolve('outcome-9', 'tx:partial-cost');
  assert.equal(partial.checks[0].outcome, 'partial');
  assert.deepEqual(partial.semantics, { execution: 'resolved', handling: 'checked', outcome: 'partial' });
  assert.equal(partial.ruling.status, 'partial');
  assert.deepEqual(partial.approvedOps.map(op => op.kind), ['resource.adjust', 'resource.adjust']);
  const partialState = reducer.applyStateOps(session, partial.approvedOps, { transactionId: partial.transactionId, timestamp: '2026-07-24T00:00:00Z' });
  assert.equal(partialState.ok, true);
  assert.equal(partialState.session.player.resources.find(item => item.id === 'hp').current, 11);
  assert.equal(partialState.session.player.resources.find(item => item.id === 'focus').current, 0);
  assert.deepEqual(resolve('outcome-2', 'tx:failure'), failure);
});

test('legacy resolutions normalize and intensity changes DC without changing execution mode', () => {
  const intent = {
    rawText: 'Inspect the lock', kind: 'simple-check', actorId: 'player',
    targetIds: ['lock:one'], parameters: { skillId: 'skill:notice', difficulty: 15 }, confidence: 1
  };
  const standard = resolver.resolveTurn(createSession(), intent, {
    transactionId: 'tx:semantic-standard', seed: 'outcome-2'
  });
  const legacy = structuredClone(standard);
  delete legacy.semantics;
  const legacyValidation = resolver.validateTurnResolution(legacy);
  assert.equal(legacyValidation.ok, true);
  assert.deepEqual(legacyValidation.resolution.semantics, standard.semantics);
  assert.equal(legacyValidation.resolution.ruling.status, 'allowed');
  const invalidSemantics = structuredClone(standard);
  invalidSemantics.semantics.outcome = 'impossible';
  assert.equal(resolver.validateTurnResolution(invalidSemantics, { normalize: false }).ok, false);

  const relaxed = resolver.resolveTurn(createSession({ intensity: 'relaxed' }), intent, {
    transactionId: 'tx:semantic-relaxed', seed: 'outcome-2'
  });
  const brutal = resolver.resolveTurn(createSession({ intensity: 'brutal' }), intent, {
    transactionId: 'tx:semantic-brutal', seed: 'outcome-2'
  });
  assert.equal(brutal.checks[0].difficulty - relaxed.checks[0].difficulty, 6);
  assert.equal(relaxed.semantics.execution, 'resolved');
  assert.equal(brutal.semantics.execution, 'resolved');
  assert.equal(relaxed.semantics.handling, 'checked');
  assert.equal(brutal.semantics.handling, 'checked');
});

test('invalid reducer effects surface as typed resolver errors', () => {
  const session = createSession();
  session.actorInstances.push({
    instanceId: 'npc:target', templateId: 'template:target', name: 'Target', presence: 'present',
    locationId: 'location:a', areaId: 'area:a', hardFacts: [], knowledge: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}
  });
  const proposed = assessment({
    status: 'check-required',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'npc:target' },
    targetRefs: [{ id: 'npc:target', kind: 'actor' }],
    requiredFacts: ['target-present'], satisfiedFacts: ['target-present'],
    authoritativeEvidence: [{ sourceRef: 'npc:target', fact: 'target-present' }],
    checkSpec: { ruleId: 'attack', targetId: 'npc:target' }
  });
  assert.throws(() => resolver.resolveTurn(session, {
    rawText: 'Attack the target', kind: 'attack', actorId: 'player',
    targetIds: ['npc:target'], parameters: {}, confidence: 1
  }, {
    transactionId: 'tx:invalid-effect', seed: 'outcome-2',
    adjudicated: true, actionAssessment: proposed,
    checkRules: {
      attack: {
        id: 'attack', kind: 'attack', skillId: 'skill:attack', difficulty: 15,
        outcomeOps: {
          failure: [{ kind: 'resource.adjust', fields: { actorId: 'npc:missing', resourceId: 'hp', delta: -1 } }]
        }
      }
    }
  }), error => error?.code === 'resolver-preview-rejected');
});

test('meaningful freeform routes to semantic assessment while pure direct speech stays local', () => {
  const assessment = [
    'Great!',
    'Look around',
    'Continue',
    'I wait for her answer.',
    'I shrug and stay here.',
    'I answer the guard calmly.',
    'I refuse politely.',
    'I inspect the book.',
    'I cast a glance.',
    'I already know that.',
    'I move aside.',
    'I listen to her answer.'
  ];
  for (const rawText of assessment) {
    const gate = resolver.requiresActionAssessment(rawText);
    assert.equal(gate.requiresAssessment, true, rawText);
    assert.equal(gate.narrativeOnly, false, rawText);
    assert.equal(gate.reason, 'freeform-semantic-assessment', rawText);
    assert.ok(gate.reason, rawText);
    assert.ok(Array.isArray(gate.diagnostics), rawText);
  }

  const consequential = [
    'Rummage beneath the loose floorboards.',
    'Attack the guard.',
    'Force the swollen door open.',
    'Trade the guard my ring for passage.',
    'Use the potion on the guard.',
    'Accept the quest and mark it complete.',
    'Move to the north gate.',
    'Search the hidden compartment.',
    'I permanently become the rightful king.'
  ];
  for (const rawText of consequential) {
    const gate = resolver.requiresActionAssessment(rawText);
    assert.equal(gate.requiresAssessment, true, rawText);
    assert.equal(gate.narrativeOnly, false, rawText);
  }
  const speech = resolver.requiresActionAssessment('“Stand back!”');
  assert.equal(speech.requiresAssessment, false);
  assert.equal(speech.reason, 'safe-narrative-fast-path');
});

test('speech hints are exact quoted text only, and book-title brackets are not dialogue', () => {
  const quoted = resolver.requiresActionAssessment('"Stand back!"');
  assert.equal(quoted.requiresAssessment, false);
  assert.equal(quoted.speechHint?.text, 'Stand back!');
  assert.equal(quoted.speechHint?.mode, 'direct');

  const quotedConsequence = resolver.requiresActionAssessment('I say “I attack him.”');
  assert.equal(quotedConsequence.requiresAssessment, true);
  assert.equal(quotedConsequence.speechHint?.text, 'I attack him.');

  const unquoted = resolver.requiresActionAssessment('I tell the guard to stand back.');
  assert.equal(unquoted.requiresAssessment, true);
  assert.ok(!unquoted.speechHint);

  const bookTitle = resolver.requiresActionAssessment('I read 《The Hobbit》.');
  assert.equal(bookTitle.requiresAssessment, true);
  assert.ok(!bookTitle.speechHint);
});

test('direct speech fast path requires one quote to cover the entire input', () => {
  for (const rawText of [
    '“你好。”我趁他转头去拿钥匙。“谢谢。”',
    '"Morning." I pocket the key. "Thanks."'
  ]) {
    const gate = resolver.requiresActionAssessment(rawText);
    assert.equal(gate.requiresAssessment, true, rawText);
    assert.equal(gate.narrativeOnly, false, rawText);
    assert.equal(gate.reason, 'freeform-semantic-assessment', rawText);
  }

  for (const rawText of ['“你好。”', '"Stand back!"']) {
    const gate = resolver.requiresActionAssessment(rawText);
    assert.equal(gate.requiresAssessment, false, rawText);
    assert.equal(gate.narrativeOnly, true, rawText);
    assert.equal(gate.reason, 'safe-narrative-fast-path', rawText);
  }
});

test('ordinary answers, offers, and refusals never manufacture StateOps', () => {
  for (const [transactionId, rawText] of [
    ['tx:ordinary-answer', 'I answer the guard calmly.'],
    ['tx:ordinary-offer', 'I offer a price and wait.'],
    ['tx:ordinary-refusal', 'I refuse politely.']
  ]) {
    const result = resolver.resolveTurn(createSession(), rawText, { transactionId });
    assert.deepEqual(result.approvedOps, [], rawText);
    assert.deepEqual(result.checks, [], rawText);
    assert.deepEqual(result.semantics, { execution: 'resolved', handling: 'narrative-only', outcome: 'none' }, rawText);
  }
});

test('consequential ambiguity remains an assessment while public speech does not become listener ambiguity', () => {
  const attack = resolver.requiresActionAssessment('Attack them.');
  assert.equal(attack.requiresAssessment, true);
  assert.ok(attack.reason);

  const publicSpeech = resolver.requiresActionAssessment('“大家听我说。”', { presentActorInstanceIds: ['npc:a', 'npc:b'] });
  assert.equal(publicSpeech.requiresAssessment, false);
  assert.equal(publicSpeech.speechHint?.text, '大家听我说。');
  assert.equal((publicSpeech.diagnostics || []).some(code => String(code).includes('listener')), false);
});

test('authority-bound entity references detect uncertain control changes without action-word lists', () => {
  const context = {
    consequenceEntities: [
      { id: 'actor:holder', kind: 'actor', name: 'Rennick', present: true },
      { id: 'item:key', kind: 'item', name: 'key', aliases: ['钥匙'], controllerId: 'actor:holder' }
    ]
  };
  for (const rawText of [
    'I quietly lift the key from Rennick.',
    "I pocket Rennick's key before he notices.",
    '我趁所有人不注意，偷偷从 Rennick 身上偷走他的钥匙。'
  ]) {
    const gate = resolver.requiresActionAssessment(rawText, context);
    assert.equal(gate.requiresAssessment, true, rawText);
    assert.equal(gate.reason, 'freeform-semantic-assessment', rawText);
  }
  for (const rawText of [
    'I ask Rennick whether the key is his.',
    "I look at Rennick's key.",
    "I inspect Rennick's key.",
    '我看着 Rennick 的钥匙，问他：“这是你的？”'
  ]) {
    const gate = resolver.requiresActionAssessment(rawText, context);
    assert.equal(gate.requiresAssessment, true, rawText);
    assert.equal(gate.reason, 'freeform-semantic-assessment', rawText);
  }
  assert.equal(resolver.requiresActionAssessment('I look at the room.', context).requiresAssessment, true);
  assert.equal(resolver.requiresActionAssessment('I greet Rennick.', context).requiresAssessment, true);
});

test('generic checks use local target, skill, risk, and environment authority', () => {
  const session = createSession();
  const proposed = assessment({
    status: 'check-required',
    normalizedIntent: { action: 'climb', execution: 'execute', targetId: 'area:a' },
    targetRefs: [{ id: 'area:a', kind: 'area' }],
    checkSpec: { kind: 'hazardous-movement', targetId: 'area:a', skillId: 'skill:athletics', difficulty: 1 },
    riskCategory: 'extreme'
  });
  const resolve = difficulty => resolver.resolveTurn(session, {
    rawText: 'Try to climb the wall', kind: 'free-action', actorId: 'player',
    targetIds: ['area:a'], parameters: {}, confidence: 1
  }, {
    transactionId: `tx:generic-${difficulty}`, seed: 'fixed-generic',
    actionAssessment: { ...proposed, checkSpec: { ...proposed.checkSpec, difficulty } },
    genericCheckPolicy: { defaultRisk: 'moderate', environmentModifier: 1 }
  });
  const lowClaim = resolve(1);
  const highClaim = resolve(25);
  assert.equal(lowClaim.assessment.checkSpec.skillId, 'skill:athletics');
  assert.equal(lowClaim.assessment.checkSpec.difficulty, 13);
  assert.equal(highClaim.assessment.checkSpec.difficulty, 13);
  assert.equal(lowClaim.checks.length, 1);
  assert.deepEqual(lowClaim.actionScope.normalizedIntent, proposed.normalizedIntent);
  assert.equal(lowClaim.actionScope.forbiddenAuthoritativeOutcomes.includes('outcome beyond the resolved check'), false);
  assert.ok(lowClaim.actionScope.forbiddenAuthoritativeOutcomes.includes('Quest/Relationship/Canon/permanent fact'));
});

test('unsupported generic checks remain narratable without authoritative outcomes', () => {
  const resolution = resolver.resolveTurn(createSession(), {
    rawText: 'Study the strange resonance', kind: 'free-action', actorId: 'player',
    targetIds: ['area:a'], parameters: {}, confidence: 1
  }, {
    transactionId: 'tx:narrative-only',
    actionAssessment: assessment({
      status: 'check-required',
      normalizedIntent: { action: 'interpret-resonance', execution: 'execute', targetId: 'area:a' },
      targetRefs: [{ id: 'area:a', kind: 'area' }],
      checkSpec: { targetId: 'area:a', skillId: 'skill:invented', difficulty: 2 }
    })
  });
  assert.equal(resolution.ruling.status, 'allowed');
  assert.equal(resolution.semantics.handling, 'narrative-only');
  assert.deepEqual(resolution.checks, []);
  assert.deepEqual(resolution.approvedOps, []);
  assert.equal(resolution.actionScope.forbiddenAuthoritativeOutcomes.includes('unvalidated check result'), false);
  assert.ok(resolution.actionScope.forbiddenAuthoritativeOutcomes.includes('other permanent state change'));
});

test('consequential ambiguity clarifies while harmless multi-target interaction continues', () => {
  const session = createSession();
  const attack = resolver.resolveTurn(session, {
    rawText: 'Attack them', kind: 'attack', actorId: 'player',
    targetIds: ['npc:a', 'npc:b'], parameters: {}, confidence: 0.8
  }, { transactionId: 'tx:attack-ambiguous' });
  assert.equal(attack.ruling.status, 'needs-clarification');
  assert.equal(attack.semantics.execution, 'needs-clarification');

  const harmless = resolver.resolveTurn(session, {
    rawText: 'Wave to them', kind: 'interact', actorId: 'player',
    targetIds: ['npc:a', 'npc:b'], parameters: {}, confidence: 0.8
  }, { transactionId: 'tx:harmless-ambiguous', interactableIds: ['npc:a', 'npc:b'] });
  assert.equal(harmless.ruling.status, 'allowed');
  assert.equal(harmless.semantics.handling, 'narrative-only');
});

test('non-deterministic structured interaction uses semantic assessment regardless of consequence flag', () => {
  const ordinary = resolver.requiresActionAssessment({
    rawText: 'Wave to them', kind: 'interact', actorId: 'player', targetIds: ['npc:a'], parameters: {}, confidence: 1
  });
  assert.equal(ordinary.requiresAssessment, true);
  assert.equal(ordinary.narrativeOnly, false);

  const consequential = resolver.requiresActionAssessment({
    rawText: 'Open the vault', kind: 'interact', actorId: 'player', targetIds: ['vault'], parameters: { consequential: true }, confidence: 1
  });
  assert.equal(consequential.requiresAssessment, true);
  assert.equal(consequential.narrativeOnly, false);
});

test('continue and harmless pronoun actions remain bounded narrative-only turns', () => {
  const session = createSession();
  session.actorInstances.push(
    { instanceId: 'npc:a', name: 'A', presence: 'present', locationId: 'location:a', areaId: 'area:a', capabilities: { canRespond: true } },
    { instanceId: 'npc:b', name: 'B', presence: 'present', locationId: 'location:a', areaId: 'area:a', capabilities: { canRespond: true } }
  );
  for (const [id, text] of [['continue', 'Continue'], ['pronoun', 'I look at him']]) {
    const resolution = resolver.resolveTurn(session, text, { transactionId: `tx:${id}` });
    assert.equal(resolution.ruling.status, 'allowed');
    assert.deepEqual(resolution.semantics, { execution: 'resolved', handling: 'narrative-only', outcome: 'none' });
    assert.deepEqual(resolution.checks, []);
    assert.deepEqual(resolution.approvedOps, []);
  }
});

test('impossible spectacle remains narratable without changing the world', () => {
  const resolution = resolver.resolveTurn(createSession(), 'I punch the moon apart', {
    transactionId: 'tx:moon',
    actionAssessment: assessment({
      normalizedIntent: { action: 'impossible-gesture', execution: 'execute' },
      allowedOutcomeScope: ['describe the attempt and immediate reactions'],
      forbiddenOutcomeClaims: ['the moon is destroyed', 'state change']
    })
  });
  assert.equal(resolution.ruling.status, 'allowed');
  assert.equal(resolution.semantics.handling, 'narrative-only');
  assert.deepEqual(resolution.approvedOps, []);
  assert.equal(resolution.actionScope.forbiddenAuthoritativeOutcomes.includes('the moon is destroyed'), false);
  assert.ok(resolution.actionScope.forbiddenAuthoritativeOutcomes.includes('other permanent state change'));
});

test('required missing ActionAssessment throws a recoverable error before resolution', () => {
  for (const [transactionId, rawText] of [
    ['tx:kill-bain-missing-assessment', 'Kill Bain'],
    ['tx:behead-missing-assessment', 'cut his head off']
  ]) {
    assert.throws(() => resolver.resolveTurn(createSession(), rawText, {
      transactionId,
      seed: transactionId,
      adjudicated: true,
      actionAssessmentRequired: true
    }), error => {
      assert.equal(error.code, 'action-assessment-unavailable');
      assert.equal(error.recoverable, true);
      return true;
    });
  }
});

test('recoverable invalid authoritative ActionAssessment throws before resolution', () => {
  const invalid = assessment({
    normalizedIntent: { action: 'observe', execution: 'execute', stateOps: [] }
  });
  assert.throws(() => resolver.resolveTurn(createSession(), 'Look around', {
    transactionId: 'tx:recoverable-invalid-assessment',
    actionAssessmentRequired: true,
    actionAssessment: invalid,
    actionAdjudicationAudit: { failureCode: 'action-assessment-claims-result' }
  }), error => {
    assert.equal(error.code, 'action-assessment-claims-result');
    assert.equal(error.recoverable, true);
    assert.deepEqual(error.validation, [{
      path: 'ActionAssessment.stateOps',
      message: 'Action Adjudicator cannot provide stateOps.'
    }]);
    assert.equal(error.audit.failureCode, 'action-assessment-claims-result');
    return true;
  });
});

test('resolved generic attacks bind narrative authority to the check and applied StateOps', () => {
  const session = createSession();
  session.actorInstances.push({
    instanceId: 'actor:bain',
    templateId: 'npc:bain',
    name: 'Bain',
    presence: 'present',
    locationId: 'location:a',
    areaId: 'area:a',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [],
    statuses: [],
    relationships: {}
  });
  session.scene.actorInstanceIds = ['actor:bain'];
  const proposed = assessment({
    status: 'check-required',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'actor:bain' },
    targetRefs: [{ id: 'actor:bain', kind: 'actor' }],
    requiredFacts: ['target-present'],
    satisfiedFacts: ['target-present'],
    authoritativeEvidence: [{ sourceRef: 'actor:bain', fact: 'target-present' }],
    checkSpec: { kind: 'attack', targetId: 'actor:bain' },
    forbiddenOutcomeClaims: []
  });
  const resolve = transactionId => resolver.resolveTurn(session, 'Kill Bain', {
    transactionId,
    seed: transactionId,
    adjudicated: true,
    actionAssessmentRequired: true,
    actionAssessment: proposed
  });
  const failure = resolve('tx:supported-attack');
  const success = resolve('tx:supported-attack-success');
  for (const resolution of [failure, success]) {
    assert.equal(resolution.checks.length, 1);
    assert.equal(Number.isInteger(resolution.checks[0].roll), true);
    assert.equal(resolution.checks[0].total, resolution.checks[0].roll + 3);
    assert.equal(resolution.checks[0].difficulty, 16);
    assert.ok(['critical-failure', 'failure', 'partial', 'success', 'critical-success'].includes(resolution.checks[0].outcome));
    assert.deepEqual(resolution.approvedOps, []);
    assert.ok(resolution.actionScope.forbiddenAuthoritativeOutcomes.includes('damage'));
    assert.ok(resolution.actionScope.forbiddenAuthoritativeOutcomes.includes('wound'));
    assert.ok(resolution.actionScope.forbiddenAuthoritativeOutcomes.includes('death'));
  }
  assert.equal(failure.checks[0].outcome, 'failure');
  assert.ok(failure.actionScope.forbiddenAuthoritativeOutcomes.includes('confirmed hit'));
  assert.equal(success.checks[0].outcome, 'critical-success');
  assert.equal(success.actionScope.forbiddenAuthoritativeOutcomes.includes('confirmed hit'), false);
  assert.deepEqual(resolve('tx:supported-attack'), failure);
});

test('Fast GM bindings do not let item wording or claimed outcomes choose the ruling', () => {
  const session = createSession();
  session.player.inventory.push(
    { stackId: 'stack:dagger', itemTemplateId: 'item:dagger', name: 'Dagger', quantity: 1, data: { equipmentSlot: 'hand' } },
    { stackId: 'stack:rope', itemTemplateId: 'item:rope', name: 'Rope', quantity: 1 },
    { stackId: 'stack:dice', itemTemplateId: 'item:loaded-dice', name: 'Loaded dice', quantity: 1 }
  );
  session.player.skills.push({ id: 'skill:deception', name: 'Deception', modifier: 2 });
  session.actorInstances.push({
    instanceId: 'actor:bain', templateId: 'npc:bain', name: 'Bain', presence: 'present',
    locationId: 'location:a', areaId: 'area:a',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    hardFacts: [], knowledge: [], resources: [], statuses: [], relationships: {}
  });
  session.scene.actorInstanceIds = ['actor:bain'];
  session.scene.actorInteractionModes = { 'actor:bain': 'present' };
  const proposed = (action, { targetRefs = [], itemRefs = [], method = action, status = 'automatic' } = {}) => assessment({
    status,
    normalizedIntent: { action, execution: 'execute' },
    targetRefs,
    itemRefs,
    method,
    forbiddenOutcomeClaims: ['claimed outcome']
  });
  const context = {
    itemRules,
    genericCheckPolicy: { defaultRisk: 'moderate' }
  };

  const drink = resolver.resolveTurn(session, 'Drink my potion.', {
    ...context, transactionId: 'tx:drink',
    actionAssessment: proposed('use-item', {
      targetRefs: [{ id: 'player', kind: 'actor' }],
      itemRefs: [{ id: 'stack:potion', kind: 'item' }]
    })
  });
  assert.equal(drink.ruling.status, 'allowed');
  assert.deepEqual(drink.approvedOps.map(op => op.kind), ['resource.adjust', 'inventory.adjust']);

  const equip = resolver.resolveTurn(session, 'Equip my dagger.', {
    ...context, transactionId: 'tx:equip-semantic',
    actionAssessment: proposed('equip', { itemRefs: [{ id: 'stack:dagger', kind: 'item' }] })
  });
  assert.deepEqual(equip.approvedOps.map(op => op.kind), ['equipment.equip']);

  session.player.equipment = [{ stackId: 'stack:potion', slotId: 'hand', equippedAt: '2025-01-01T00:00:00.000Z' }];
  const unready = resolver.resolveTurn(session, 'Stab Bain with my carried dagger.', {
    ...context, transactionId: 'tx:unready-dagger', seed: 'tx:unready-dagger',
    actionAssessment: proposed('attack', {
      targetRefs: [{ id: 'actor:bain', kind: 'actor' }],
      itemRefs: [{ id: 'stack:dagger', kind: 'item' }]
    })
  });
  assert.equal(unready.checks.length, 1);
  assert.deepEqual(unready.approvedOps.map(op => op.kind), ['equipment.unequip', 'equipment.equip']);
  assert.equal(unready.approvedOps[0].stackId, 'stack:potion');
  assert.equal(unready.approvedOps[1].stackId, 'stack:dagger');
  assert.deepEqual(session.player.equipment, [{ stackId: 'stack:potion', slotId: 'hand', equippedAt: '2025-01-01T00:00:00.000Z' }]);
  session.player.equipment = [{ stackId: 'stack:dagger', slotId: 'hand', equippedAt: '2025-01-01T00:00:00.000Z' }];

  const checkedCases = [
    ['Stab Bain with the dagger from my bag.', 'attack', 'actor:bain', 'stack:dagger'],
    ['Kill Bain with my dagger.', 'attack', 'actor:bain', 'stack:dagger'],
    ['Force the potion down Bain\'s throat.', 'force-item-use', 'actor:bain', 'stack:potion'],
    ['Throw my potion to Bain.', 'throw', 'actor:bain', 'stack:potion'],
    ['Use the rope to climb the wall.', 'climb', 'area:a', 'stack:rope'],
    ['Use loaded dice to cheat Bain.', 'cheat', 'actor:bain', 'stack:dice'],
    ['I casually walk over, smile, then suddenly pull my dagger and try to cut Bain.', 'attack', 'actor:bain', 'stack:dagger']
  ];
  for (const [rawText, action, targetId, itemId] of checkedCases) {
    const resolution = resolver.resolveTurn(session, rawText, {
      ...context,
      transactionId: `tx:${action}:${rawText.length}`,
      seed: `seed:${rawText}`,
      actionAssessment: proposed(action, {
        targetRefs: [{ id: targetId, kind: targetId.startsWith('actor:') ? 'actor' : 'area' }],
        itemRefs: [{ id: itemId, kind: 'item' }],
        method: rawText
      })
    });
    assert.equal(resolution.checks.length, 1, rawText);
    assert.equal(resolution.assessment.status, 'check-required', rawText);
    assert.deepEqual(resolution.approvedOps, [], rawText);
    assert.equal(resolution.actionScope.normalizedIntent.action, action, rawText);
  }

  const missingItem = resolver.resolveTurn(session, 'Use a nonexistent dagger to stab Bain.', {
    ...context, transactionId: 'tx:missing-dagger',
    actionAssessment: proposed('attack', {
      targetRefs: [{ id: 'actor:bain', kind: 'actor' }],
      itemRefs: [{ id: 'stack:missing', kind: 'item' }]
    })
  });
  assert.equal(missingItem.ruling.status, 'allowed');
  assert.ok(missingItem.assessment.missingFacts.includes('unresolved-authority:stack:missing'));
  assert.doesNotMatch(missingItem.ruling.reason, /not in the player/i);
  assert.deepEqual(missingItem.approvedOps, []);
});

test('semantic Check candidates validate arbitrary owned stats and Ability identity without inventing mechanics', () => {
  const session = createSession();
  session.player.skills = [
    { id: 'skill:fixture-blade', name: 'Blade Handling', modifier: 4 },
    { id: 'skill:fixture-mobility', name: 'Mobility', modifier: 3 }
  ];
  session.player.attributes = [{ id: 'attribute:fixture-presence', name: 'Presence', modifier: 2 }];
  session.player.abilities = [{ id: 'ability:fixture-burst', name: 'Burst Step', description: 'Synthetic fixture ability' }];
  session.player.inventory.push({
    stackId: 'stack:fixture-cutter', itemTemplateId: 'item:fixture-cutter',
    name: 'Bronze Cutter', quantity: 1, data: { category: 'Weapon' }
  });
  session.actorInstances.push({
    instanceId: 'actor:fixture-target', templateId: 'npc:fixture-target',
    name: 'Training Partner', presence: 'present',
    locationId: 'location:a', areaId: 'area:a',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    hardFacts: [], knowledge: [], resources: [], statuses: [], relationships: {}
  });
  session.scene.actorInstanceIds = ['actor:fixture-target'];
  session.player.equipment = [{ stackId: 'stack:fixture-cutter', slotId: 'hand' }];
  session.scene.actorInteractionModes = { 'actor:fixture-target': 'present' };
  const proposed = ({ action, skillId, abilityRefs = [], targetId = 'actor:fixture-target', targetKind = 'actor' }) => assessment({
    status: 'check-required',
    normalizedIntent: { action, execution: 'execute' },
    targetRefs: [{ id: targetId, kind: targetKind }],
    itemRefs: action === 'attack' ? [{ id: 'stack:fixture-cutter', kind: 'item' }] : [],
    abilityRefs,
    method: action,
    checkSpec: {
      skillId,
      difficulty: 1
    }
  });
  const resolve = (transactionId, actionAssessment, extra = {}) => resolver.resolveTurn(session, actionAssessment.method, {
    transactionId,
    seed: transactionId,
    actionAssessment,
    genericCheckPolicy: { defaultRisk: 'moderate' },
    ...extra
  });

  const attack = resolve('tx:fixture-attack', proposed({ action: 'attack', skillId: 'skill:fixture-blade' }));
  assert.equal(attack.checks.length, 1);
  assert.equal(attack.checks[0].skillId, 'skill:fixture-blade');
  assert.equal(attack.checks[0].total, attack.checks[0].roll + 4);
  assert.equal(attack.checks[0].difficulty, 12);
  assert.deepEqual(attack.approvedOps, []);
  assert.equal(resolver.validateAuthoritativeActionAssessment(session, {
    rawText: 'attack', kind: 'free-action', actorId: 'player', targetIds: [], parameters: {}
  }, {
    ...proposed({ action: 'attack', skillId: 'skill:fixture-blade' }),
    checkSpec: { skillId: 'skill:fixture-blade', roll: 20 }
  }).code, 'action-assessment-claims-result');

  const shove = resolve('tx:fixture-shove', proposed({ action: 'shove', skillId: 'skill:fixture-mobility' }));
  assert.equal(shove.checks.length, 1);
  assert.equal(shove.checks[0].skillId, 'skill:fixture-mobility');
  assert.equal(shove.checks[0].total, shove.checks[0].roll + 3);

  const attribute = resolve('tx:fixture-presence', proposed({ action: 'appeal', skillId: 'attribute:fixture-presence' }));
  assert.equal(attribute.checks.length, 1);
  assert.equal(attribute.checks[0].skillId, 'attribute:fixture-presence');
  assert.equal(attribute.checks[0].total, attribute.checks[0].roll + 2);

  const unknownStat = resolve('tx:fixture-unknown-stat', proposed({ action: 'shove', skillId: 'skill:not-owned' }));
  assert.equal(unknownStat.checks.length, 0);
  assert.deepEqual(unknownStat.approvedOps, []);
  assert.ok(unknownStat.assessment.missingFacts.includes('unresolved-authority:skill:not-owned'));

  const ability = resolve('tx:fixture-ability', proposed({
    action: 'shove',
    skillId: 'skill:fixture-mobility',
    abilityRefs: [{ id: 'ability:fixture-burst', kind: 'ability' }]
  }));
  assert.equal(ability.checks.length, 1);
  assert.deepEqual(ability.assessment.normalizedIntent.abilityIds, ['ability:fixture-burst']);
  assert.equal(ability.checks[0].modifier, undefined);
  assert.deepEqual(ability.approvedOps, []);

  const successfulGenericChecks = [
    resolve('tx:fixture-physical-success', proposed({
      action: 'shove', skillId: 'skill:fixture-mobility'
    }), { seed: 'tx:supported-attack-success' }),
    resolve('tx:fixture-social-success', proposed({
      action: 'appeal', skillId: 'attribute:fixture-presence'
    }), { seed: 'tx:supported-attack-success' }),
    resolve('tx:fixture-movement-success', proposed({
      action: 'vault',
      skillId: 'skill:fixture-mobility',
      targetId: 'area:a',
      targetKind: 'area'
    }), { seed: 'tx:supported-attack-success' })
  ];
  const permanentOutcomeBoundaries = [
    'damage', 'wound', 'death',
    'resource/status/inventory/equipment change',
    'location/area/presence change',
    'Quest/Relationship/Canon/permanent fact'
  ];
  for (const result of successfulGenericChecks) {
    assert.ok(['success', 'critical-success'].includes(result.checks[0].outcome));
    assert.deepEqual(result.approvedOps, []);
    assert.ok(result.actionScope.allowedNarrativeScope.includes(
      'describe only the Runtime-resolved check outcome and approved consequences'
    ));
    for (const boundary of permanentOutcomeBoundaries) {
      assert.ok(result.actionScope.forbiddenAuthoritativeOutcomes.includes(boundary), boundary);
    }
  }

  const unknownAbility = resolve('tx:fixture-unknown-ability', proposed({
    action: 'shove',
    skillId: 'skill:fixture-mobility',
    abilityRefs: [{ id: 'ability:not-owned', kind: 'ability' }]
  }));
  assert.equal(unknownAbility.checks.length, 0);
  assert.ok(unknownAbility.assessment.missingFacts.includes('unresolved-authority:ability:not-owned'));

  const absent = createSession();
  absent.player.skills = [{ id: 'skill:fixture-mobility', name: 'Mobility', modifier: 3 }];
  const absentResult = resolver.resolveTurn(absent, 'shove', {
    transactionId: 'tx:fixture-absent',
    seed: 'tx:fixture-absent',
    actionAssessment: proposed({ action: 'shove', skillId: 'skill:fixture-mobility' }),
    genericCheckPolicy: { defaultRisk: 'moderate' }
  });
  assert.equal(absentResult.checks.length, 0);
  assert.deepEqual(absentResult.approvedOps, []);
});

test('Scene state never substitutes for checked physical movement authority', () => {
  const session = createSession();
  session.actorInstances.push({
    instanceId: 'actor:fixture-mover',
    templateId: 'npc:fixture-mover',
    name: 'Fixture Mover',
    presence: 'present',
    locationId: 'location:a',
    areaId: 'area:a',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    hardFacts: [],
    knowledge: [],
    resources: [],
    statuses: [],
    relationships: {}
  });
  session.scene.actorInstanceIds = ['actor:fixture-mover'];
  session.scene.actorInteractionModes = { 'actor:fixture-mover': 'present' };
  const proposed = assessment({
    status: 'check-required',
    normalizedIntent: { action: 'relocate', execution: 'execute', targetId: 'actor:fixture-mover' },
    targetRefs: [{ id: 'actor:fixture-mover', kind: 'actor' }],
    checkSpec: { ruleId: 'rule:fixture-relocate', targetId: 'actor:fixture-mover' }
  });
  const resolve = (transactionId, outcomeOp) => resolver.resolveTurn(session, 'Relocate the fixture mover', {
    transactionId,
    seed: 'tx:supported-attack-success',
    actionAssessment: proposed,
    checkRules: {
      'rule:fixture-relocate': {
        id: 'rule:fixture-relocate',
        kind: 'relocate',
        skillId: 'skill:athletics',
        difficulty: 12,
        ...(outcomeOp ? {
          outcomeOps: {
            success: [outcomeOp],
            'critical-success': [outcomeOp]
          }
        } : {})
      }
    }
  });

  const noMovement = resolve('tx:fixture-no-movement');
  assert.ok(['success', 'critical-success'].includes(noMovement.checks[0].outcome));
  assert.deepEqual(noMovement.approvedOps, []);
  assert.ok(noMovement.actionScope.forbiddenAuthoritativeOutcomes.includes('location/area/presence change'));

  const sceneOnly = resolve('tx:fixture-scene-only', {
    kind: 'scene.set',
    fields: {
      areaId: 'area:a',
      actorInstanceIds: [],
      actorInteractionModes: {},
      unresolvedEventIds: []
    }
  });
  assert.deepEqual(sceneOnly.approvedOps.map(op => op.kind), ['scene.set']);
  assert.ok(sceneOnly.actionScope.forbiddenAuthoritativeOutcomes.includes('location/area/presence change'));
  const sceneApplied = reducer.applyStateOps(session, sceneOnly.approvedOps, {
    transactionId: sceneOnly.transactionId,
    timestamp: '2026-07-31T00:00:00Z'
  });
  assert.equal(sceneApplied.ok, true);
  assert.deepEqual(sceneApplied.session.scene.actorInstanceIds, []);
  assert.equal(sceneApplied.session.locationState.currentLocationId, 'location:a');
  assert.equal(sceneApplied.session.locationState.currentAreaId, 'area:a');
  const unmovedActor = sceneApplied.session.actorInstances.find(actor => actor.instanceId === 'actor:fixture-mover');
  assert.equal(unmovedActor.locationId, 'location:a');
  assert.equal(unmovedActor.areaId, 'area:a');

  const playerMovement = resolve('tx:fixture-player-movement', {
    kind: 'player.move',
    fields: { locationId: 'location:b', areaId: 'area:b' }
  });
  assert.deepEqual(playerMovement.approvedOps.map(op => op.kind), ['player.move']);
  assert.equal(playerMovement.actionScope.forbiddenAuthoritativeOutcomes.includes('location/area/presence change'), false);

  const actorMovement = resolve('tx:fixture-actor-movement', {
    kind: 'actor.move',
    fields: {
      actorInstanceId: 'actor:fixture-mover',
      locationId: 'location:b',
      areaId: 'area:b',
      presence: 'present'
    }
  });
  assert.deepEqual(actorMovement.approvedOps.map(op => op.kind), ['actor.move']);
  assert.equal(actorMovement.actionScope.forbiddenAuthoritativeOutcomes.includes('location/area/presence change'), false);
});

for (const assessed of [false, true]) {
  const cases = [
    { name: 'two useful resources', hp: 10, focus: 2, deltas: [5, 3], expected: [15, 5] },
    { name: 'one full resource', hp: 20, focus: 2, deltas: [5, 3], expected: [20, 5] },
    { name: 'all full', hp: 20, focus: 10, deltas: [5, 3], blocked: true },
    { name: 'literal zero and useful', hp: 10, focus: 2, deltas: [0, 3], expected: [10, 5] },
    { name: 'all literal zero', hp: 10, focus: 2, deltas: [0, 0], blocked: true },
    { name: 'affordable cost', hp: 10, focus: 4, deltas: [5, -3], expected: [15, 1] },
    { name: 'unaffordable cost', hp: 10, focus: 2, deltas: [5, -3], blocked: true },
    { name: 'missing second binding', hp: 10, focus: 2, deltas: [5, 3], missing: true, blocked: true },
    { name: 'unsupported second effect', hp: 10, focus: 2, deltas: [5, 3], unsupported: true, blocked: true }
  ];
  for (const scenario of cases) test(`F07 ${assessed ? 'assessment' : 'deterministic'}: ${scenario.name}`, () => {
    const session = createSession({ hp: scenario.hp });
    session.player.resources[1].current = scenario.focus;
    const original = structuredClone(session);
    const effects = scenario.deltas.map((delta, index) => ({ resourceId: index === 0 ? 'hp' : scenario.missing ? 'missing' : 'focus', delta }));
    if (scenario.unsupported) effects[1].kind = 'teleport';
    const context = {
      transactionId: `tx:f07:${assessed}:${scenario.name}`,
      timestamp: '2026-07-22T00:00:00Z',
      itemRules: { 'item:healing-potion': { effects, consumeQuantity: 1 } },
      ...(assessed ? { actionAssessment: assessment({
        status: 'automatic', consequenceFamily: 'utility',
        normalizedIntent: { action: 'use-item', execution: 'execute' },
        itemRefs: [{ id: 'stack:potion' }]
      }) } : {})
    };
    const resolution = resolver.resolveTurn(session, usePotion, context);
    assert.deepEqual(session, original);
    assert.equal(resolution.checks.length, 0);
    if (assessed) assert.equal(resolution.assessment.status, 'automatic');
    if (scenario.blocked) {
      assert.equal(resolution.ruling.status, 'blocked');
      assert.deepEqual(resolution.approvedOps, []);
      assert.deepEqual(resolution.settlementPreview, []);
      return;
    }
    assert.equal(resolution.ruling.status, 'allowed');
    assert.equal(resolution.approvedOps.filter(op => op.kind === 'inventory.adjust').length, 1);
    const applied = reducer.applyStateOps(session, resolution.approvedOps, { transactionId: context.transactionId, timestamp: context.timestamp });
    assert.equal(applied.ok, true, JSON.stringify(applied.errors));
    assert.deepEqual(applied.session.player.resources.map(resource => resource.current), scenario.expected);
    assert.equal(applied.session.player.inventory[0].quantity, 1);
    assert.deepEqual(applied.appliedOps.filter(op => op.kind === 'resource.adjust').map(op => op.resourceId), effects.filter(effect => effect.delta !== 0).map(effect => effect.resourceId));
    const duplicate = reducer.applyStateOps(applied.session, resolution.approvedOps, { transactionId: context.transactionId, timestamp: context.timestamp });
    assert.equal(duplicate.duplicateTransaction, true);
    assert.deepEqual(duplicate.appliedOps, []);
    assert.deepEqual(duplicate.session, applied.session);
  });
}

test('F07 preserves source order beyond nine effects, including sequential clamp and cost', () => {
  const session = createSession({ hp: 19 });
  const effects = Array.from({ length: 12 }, (_, index) => ({ resourceId: 'hp', delta: index % 2 ? -2 : 5 }));
  const resolution = resolver.resolveTurn(session, usePotion, { transactionId: 'tx:f07:order', itemRules: { 'item:healing-potion': { effects } } });
  const applied = reducer.applyStateOps(session, [...resolution.approvedOps].reverse(), { transactionId: 'tx:f07:order', timestamp: '2026-07-22T00:00:00Z' });
  assert.equal(applied.ok, true, JSON.stringify(applied.errors));
  assert.deepEqual(applied.appliedOps.filter(op => op.kind === 'resource.adjust').map(op => op.delta), effects.map(effect => effect.delta));
  assert.equal(applied.session.player.resources[0].current, 18);
  assert.equal(applied.session.player.inventory[0].quantity, 1);
});

test('F07 consumes the selected stack and blocks ambiguous template use', () => {
  const session = createSession();
  session.player.inventory.push({ ...session.player.inventory[0], stackId: 'stack:second', name: 'Second potion' });
  const context = { transactionId: 'tx:f07:stack', itemRules };
  assert.equal(resolver.resolveTurn(session, usePotion, context).ruling.status, 'blocked');
  const result = resolver.resolveTurn(session, { ...usePotion, targetIds: ['stack:second'] }, context);
  assert.equal(result.approvedOps.at(-1).stackId, 'stack:second');
  const applied = reducer.applyStateOps(session, result.approvedOps, { transactionId: context.transactionId, timestamp: '2026-07-22T00:00:00Z' });
  assert.deepEqual(applied.session.player.inventory.map(stack => stack.quantity), [2, 1]);
});

test('F07 keeps per-effect intensity scaling and legacy negative-cost no-consume', () => {
  for (const intensity of ['relaxed', 'standard', 'harsh', 'brutal']) {
    const session = createSession({ intensity });
    const effects = [{ resourceId: 'hp', delta: 5 }, { resourceId: 'focus', delta: 3 }];
    const multi = resolver.resolveTurn(session, usePotion, { transactionId: 'tx:f07:scaled', itemRules: { 'item:healing-potion': { effects } } });
    for (const effect of effects) {
      const single = resolver.resolveTurn(session, usePotion, { transactionId: 'tx:f07:single', itemRules: { 'item:healing-potion': effect } });
      assert.equal(multi.approvedOps.find(op => op.resourceId === effect.resourceId).delta, single.approvedOps[0].delta);
    }
  }
  const session = createSession();
  const cost = resolver.resolveTurn(session, usePotion, { transactionId: 'tx:f07:legacy-cost', itemRules: { 'item:healing-potion': { resourceId: 'focus', delta: -3 } } });
  assert.equal(cost.ruling.status, 'blocked');
  assert.deepEqual(cost.approvedOps, []);
});

test('F07 Reducer discards preceding resource changes when a later effect fails', () => {
  const session = createSession();
  const original = structuredClone(session);
  const resolution = resolver.resolveTurn(session, usePotion, {
    transactionId: 'tx:f07:rollback',
    itemRules: { 'item:healing-potion': { effects: [{ resourceId: 'hp', delta: 5 }, { resourceId: 'focus', delta: -1 }] } }
  });
  session.player.resources[1].current = 0;
  const beforeApply = structuredClone(session);
  const failed = reducer.applyStateOps(session, resolution.approvedOps, { transactionId: resolution.transactionId, timestamp: '2026-07-22T00:00:00Z' });
  assert.equal(failed.ok, false);
  assert.equal(failed.errors[0].code, 'resource-out-of-range');
  assert.deepEqual(failed.session, beforeApply);
  assert.deepEqual(session, beforeApply);
  assert.deepEqual(failed.appliedOps, []);
  assert.deepEqual(failed.operationTransitions, []);
  assert.equal(failed.session.player.resources[0].current, original.player.resources[0].current);
  assert.equal(failed.session.player.inventory[0].quantity, 2);
});
