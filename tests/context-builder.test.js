const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sessionV2 = require('../src/runtime/session-v2.js');
const contextBuilder = require('../src/runtime/context-builder.js');

function createSession() {
  return sessionV2.createSessionV2({
    sessionId: 'session:context', timestamp: '2026-07-22T00:00:00Z',
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'zh-CN', experienceFocus: 'story', gameIntensity: 'standard' },
    player: {
      id: 'player', name: 'Nora', background: 'A road scholar.', goal: 'Understand the old promise.',
      traits: [{ id: 'trait:patient', name: 'Patient' }], attributes: [{ id: 'wisdom', name: 'Wisdom', modifier: 2 }],
      resources: [{ id: 'focus', name: 'Focus', current: 4, max: 6 }], skills: [{ id: 'history', name: 'History', modifier: 3 }],
      abilities: [{ id: 'recall', name: 'Recall' }]
    },
    actorInstances: [{
      instanceId: 'actor:ember', templateId: 'npc:ember', name: 'Ember', role: 'guide', summary: 'A guarded courier.', currentDesire: 'Learn whether Nora kept her word.',
      speechGuidance: 'Direct, dry, and concise.', presence: 'present', locationId: 'location:road', areaId: 'area:gate',
      hardFacts: ['Ember never removes her red glove.'], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [],
      relationships: { 'player:trust': 3 }, knowledge: ['Nora promised to return the brass key.'], data: { personality: ['watchful'], gmSummary: 'She suspects the gatekeeper.' }
    }],
    locationState: { currentLocationId: 'location:road', currentAreaId: 'area:gate', visitedAreaIds: ['area:gate'], discoveredLocationIds: ['location:road'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:gate', actorInstanceIds: ['actor:ember'], unresolvedEventIds: [] }, quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

test('A10 custom prototype mechanics remain available to Context Builder', () => {
  const context = contextBuilder.buildNarrativeContext({ session: createSession(), action: 'Recall the road history.' });
  const player = context.characters.find(character => character.instanceId === 'player');
  assert.deepEqual(player.mechanics.traits.map(item => item.id), ['trait:patient']);
  assert.equal(player.mechanics.resources[0].current, 4);
  assert.equal(player.mechanics.skills[0].modifier, 3);
  assert.equal(context.authority.revision, 0);
});

test('confirmed combat context merge preserves canonical results and does not mutate its inputs', () => {
  const context = contextBuilder.buildNarrativeContext({ session: createSession(), action: 'Strike Ember.' });
  const original = structuredClone(context);
  const confirmed = {
    attacker: { id: 'player', name: 'Nora' },
    target: { id: 'actor:ember', name: 'Ember' },
    check: { checkId: 'check:attack', outcome: 'success' },
    approvedDamage: 5,
    appliedDamage: 5,
    healthTransition: { resourceId: 'health', before: 10, after: 5, max: 20 },
    enteredDying: false,
    recoveredFromDying: false,
    formalDeath: false,
    mortalityConsequences: [{
      actor: { id: 'actor:ember', name: 'Ember' },
      enteredDying: true,
      recoveredFromDying: false,
      formalDeath: false,
      appliedOpIds: ['op:damage', 'op:dying'],
      healthTransition: { resourceId: 'health', before: 2, after: 0 }
    }],
    forbiddenOutcomes: ['death']
  };
  const merged = contextBuilder.mergeConfirmedCombatContext(context, confirmed);

  assert.deepEqual(merged.combat.attacker, confirmed.attacker);
  assert.deepEqual(merged.combat.target, confirmed.target);
  assert.deepEqual(merged.combat.check, confirmed.check);
  assert.equal(merged.combat.checkOutcome, 'success');
  assert.equal(merged.combat.approvedDamage, 5);
  assert.equal(merged.combat.appliedDamage, 5);
  assert.deepEqual(merged.combat.healthTransition, confirmed.healthTransition);
  assert.equal(merged.combat.formalDeath, false);
  assert.deepEqual(merged.combat.mortalityConsequences, confirmed.mortalityConsequences);
  assert.deepEqual(merged.combat.forbiddenOutcomes, ['death']);
  assert.deepEqual(context, original);

  confirmed.target.name = 'Changed by caller';
  assert.equal(merged.combat.target.name, 'Ember');
  confirmed.mortalityConsequences[0].actor.name = 'Changed by caller';
  assert.equal(merged.combat.mortalityConsequences[0].actor.name, 'Ember');
});

test('confirmed combat context does not invent an empty mortality consequence array', () => {
  const context = contextBuilder.mergeConfirmedCombatContext(
    { action: 'Look around' },
    { attacker: null, target: null, appliedDamage: 0, formalDeath: false }
  );
  assert.equal(Object.hasOwn(context.combat, 'mortalityConsequences'), false);
});

test('unavailable or ambiguous Health authority adds forbidden combat outcomes', () => {
  const context = { action: 'Strike Ember.', memory: { facts: [] } };
  const missing = contextBuilder.mergeConfirmedCombatContext(context, { healthAuthority: null });
  const unavailable = contextBuilder.mergeConfirmedCombatContext(context, { healthAuthority: 'unavailable' });
  const ambiguous = contextBuilder.mergeConfirmedCombatContext(context, {
    healthAuthority: { status: 'ambiguous' },
    forbiddenOutcomes: ['damage']
  });

  assert.deepEqual(missing.combat.forbiddenOutcomes, ['damage', 'wound', 'dying', 'death']);
  assert.deepEqual(unavailable.combat.forbiddenOutcomes, ['damage', 'wound', 'dying', 'death']);
  assert.deepEqual(ambiguous.combat.forbiddenOutcomes, ['damage', 'wound', 'dying', 'death']);
  assert.deepEqual(context, { action: 'Strike Ember.', memory: { facts: [] } });
});

test('full character context preserves desire, personality, relationships, speech, knowledge, and hard facts', () => {
  const context = contextBuilder.buildNarrativeContext({ session: createSession(), action: 'Ask Ember about the brass key.' });
  const ember = context.characters.find(character => character.instanceId === 'actor:ember');
  assert.equal(ember.currentDesire, 'Learn whether Nora kept her word.');
  assert.deepEqual(ember.personality, ['watchful']);
  assert.equal(ember.relationshipToPlayer['player:trust'], 3);
  assert.equal(ember.speechGuidance, 'Direct, dry, and concise.');
  assert.deepEqual(ember.knownRelevantFacts, ['Nora promised to return the brass key.']);
  assert.deepEqual(ember.hardFacts, ['Ember never removes her red glove.']);
});

test('Context Builder drops a corrupt present Scene actor outside the current Location/Area pair', () => {
  const session = createSession();
  const remote = { ...structuredClone(session.actorInstances[0]), instanceId: 'actor:remote', templateId: 'npc:remote', name: 'Remote', locationId: 'location:other', areaId: 'area:gate' };
  session.actorInstances.push(remote);
  session.scene.actorInstanceIds = [remote.instanceId];
  session.scene.actorInteractionModes = { [remote.instanceId]: 'present' };
  const context = contextBuilder.buildNarrativeContext({ session, action: 'Look around.' });
  assert.equal(context.characters.some(actor => actor.instanceId === remote.instanceId), false);
});

test('A13 retrieves a turn-2 promise after 50 turns without relying on the recent tail', () => {
  const session = createSession();
  session.canon.facts.push({ id: 'fact:promise', text: 'Ember promised at turn 2 to wait by the north gate.', status: 'active', sourceRefs: ['turn:2'], createdTurn: 2, tags: ['promise', 'ember'] });
  for (let turn = 1; turn <= 50; turn += 1) session.narrative.records.push({ id: `record:${turn}`, turn, kind: 'turn', text: `Unrelated road detail ${turn}.`, blocks: [], createdAt: '2026-07-22T00:00:00Z' });
  const context = contextBuilder.buildNarrativeContext({ session, action: 'Ask Ember about her promise at the north gate.' });
  assert.equal(context.memory.facts.some(fact => fact.id === 'fact:promise'), true);
  assert.deepEqual(context.memory.recentNarrative.map(record => record.turn), [48, 49, 50]);
  assert.equal(context.memory.recentNarrative.some(record => /promise/i.test(record.text)), false);
  assert.equal(context.groundingIds.includes('fact:promise'), true);
});

test('A04 separates UI, narrative, and source languages and exposes only approved literal phrases', () => {
  const session = createSession();
  const context = contextBuilder.buildNarrativeContext({
    session, action: '开始故事', worldContext: { localization: { terminology: { Larion: '拉瑞昂' } }, narrativePolicies: [
      { id: 'semantic', scope: 'narration', form: 'semantic', languagePolicy: 'translate', interpretationStatus: 'explicit', text: 'Long ago in Larion' },
      { id: 'literal', scope: 'dialogue', form: 'literal', languagePolicy: 'preserve', interpretationStatus: 'explicit', text: 'Ad astra' },
      { id: 'unknown', scope: 'unknown', form: 'literal', languagePolicy: 'preserve', interpretationStatus: 'unresolved', text: 'Do not leak' }
    ] }
  });
  assert.deepEqual({ ui: context.language.uiLanguage, narrative: context.language.narrativeLanguage, source: context.language.worldSourceLanguage }, { ui: 'en', narrative: 'zh-CN', source: 'en' });
  assert.deepEqual(context.language.literalPreserve, ['Ad astra']);
  assert.equal(context.language.terminology.Larion, '拉瑞昂');
  assert.equal(context.language.policies.some(policy => policy.id === 'unknown'), false);
});

test('action relevance selects bounded entities and lore within the character budget', () => {
  const worldContext = {
    entities: Array.from({ length: 40 }, (_, index) => ({ id: `entity:${index}`, kind: 'lore-object', name: index === 27 ? 'Brass key archive' : `Unrelated ${index}`, content: { summary: 'x'.repeat(300) }, data: {}, sourceRefs: [`source:${index}`] })),
    lore: Array.from({ length: 30 }, (_, index) => ({ id: `lore:${index}`, text: index === 14 ? 'The brass key opens the north gate.' : `Weather record ${index} ${'y'.repeat(300)}` }))
  };
  const context = contextBuilder.buildNarrativeContext({ session: createSession(), action: 'Inspect the brass key at the north gate.', worldContext, maxCharacters: 5000 });
  assert.equal(context.world.entities.some(entity => entity.id === 'entity:27'), true);
  assert.equal(context.world.lore.some(entry => entry.id === 'lore:14'), true);
  const bounded = contextBuilder.buildNarrativeContext({ session: createSession(), action: 'Inspect the brass key at the north gate.', worldContext, maxCharacters: 2400 });
  assert.equal(Array.from(JSON.stringify(bounded)).length <= 2400, true);
  assert.equal(bounded.budget.truncated, true);
  assert.equal(bounded.budget.estimatedTokens <= bounded.budget.maxEstimatedTokens, true);
  const tokenBounded = contextBuilder.buildNarrativeContext({ session: createSession(), action: 'Inspect the brass key.', worldContext, maxCharacters: 8000, maxTokens: 600 });
  assert.equal(Array.from(JSON.stringify(tokenBounded)).length <= 2400, true);
  assert.equal(tokenBounded.budget.maxEstimatedTokens, 600);
});

test('content policy is bounded, rating-specific, authority-safe, and retained under budget pressure', () => {
  const presentations = new Set();
  for (const rating of ['everyone', 'teen', 'mature', 'unrated']) {
    const session = createSession();
    session.settings.contentRating = rating;
    const context = contextBuilder.buildNarrativeContext({
      session,
      action: 'Continue.',
      worldContext: { lore: Array.from({ length: 20 }, (_, index) => ({ id: `lore:${index}`, text: 'x'.repeat(500) })) },
      maxCharacters: 1600
    });
    assert.equal(context.contentPolicy.rating, rating);
    assert.ok(context.contentPolicy.presentation.length < 320);
    assert.ok(context.contentPolicy.hardRules.some(rule => /consent/i.test(rule)));
    assert.ok(context.contentPolicy.hardRules.some(rule => /StateOps/i.test(rule)));
    assert.equal(JSON.stringify(context.contentPolicy).includes('recommendedContentRating'), false);
    presentations.add(context.contentPolicy.presentation);
  }
  assert.equal(presentations.size, 4);
});

test('browser runtime exposes the same bounded Context Builder entry point', () => {
  const browser = {};
  vm.createContext(browser);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'runtime', 'context-builder.js'), 'utf8'), browser);
  const context = browser.TextAdventureContextBuilder.buildNarrativeContext({ session: createSession(), action: 'Ask about the promise.' });
  assert.equal(context.characters.some(character => character.instanceId === 'actor:ember'), true);
  assert.equal(context.language.outputLanguage, 'zh-CN');
});

test('hard Canon memory excludes narrative details while recent narrative preserves soft continuity', () => {
  const session = {
    canon: {
      facts: [],
      events: [
        { id: 'event:system', title: 'System event', details: 'Committed.', authority: 'system' },
        { id: 'event:projection', title: 'Narrative proposal', details: 'Untrusted.', authority: 'narrative-projection' }
      ],
      unresolvedThreads: [],
      memorySummaries: []
    },
    narrative: {
      records: [{ id: 'record:1', turn: 1, action: 'Look around', text: 'Committed narrative detail remains soft continuity.' }]
    }
  };
  const memory = contextBuilder.selectCanonMemory(session, 'event');
  assert.deepEqual(memory.events.map(event => event.id), ['event:system']);
  assert.equal(Object.hasOwn(memory.events[0], 'details'), false);
  assert.equal(memory.recentNarrative[0].text, 'Committed narrative detail remains soft continuity.');
});

test('current location signature is bounded to authoritative Location and Area context', () => {
  const worldContext = {
    currentLocation: {
      id: 'location:glassharbor', name: 'Glassharbor', summary: 'A salt-stained port beneath watchtowers.',
      details: ['Tide bells mark the harbor gates.', 'Lanterns burn blue along the piers.'],
      futureQuest: 'Unrelated future quest prose should stay out of the signature.'
    },
    currentArea: {
      id: 'area:customs-yard', name: 'Customs Yard', summary: 'Crates and wet rope crowd the inspection stones.',
      details: ['A chain barrier divides the yard.', 'Rain gathers in the wheel ruts.'],
      history: 'Historical prose should stay out of the signature.'
    },
    lore: [{ id: 'lore:unrelated', text: 'Whole-world lore should stay out of the current location signature.' }]
  };
  const context = contextBuilder.buildNarrativeContext({
    session: createSession(), action: 'Look around the customs yard.', worldContext, maxCharacters: 2400
  });
  const signature = context.currentLocationSignature;
  assert.ok(signature);
  assert.match(JSON.stringify(signature), /Glassharbor/);
  assert.match(JSON.stringify(signature), /Customs Yard/);
  const details = signature.details || signature.canonicalDetails || signature.context;
  assert.ok(Array.isArray(details));
  assert.ok(details.length >= 2 && details.length <= 4);
  assert.match(JSON.stringify(details), /chain barrier|wheel ruts|Crates and wet rope/i);
  assert.doesNotMatch(JSON.stringify(details), /Tide bells|Lanterns burn blue|salt-stained port/i);
  assert.doesNotMatch(JSON.stringify(signature), /future quest|Historical prose|Whole-world lore/i);
  assert.ok(Array.from(JSON.stringify(signature)).length <= 1200);

  const fallback = contextBuilder.buildNarrativeContext({
    session: createSession(), action: 'Look around.',
    worldContext: { currentLocation: worldContext.currentLocation, currentArea: { id: 'area:empty', name: 'Empty Area' } }
  }).currentLocationSignature;
  assert.match(JSON.stringify(fallback.details), /Tide bells|Lanterns burn blue|salt-stained port/i);
});

test('F18a older recall is bounded, deterministic and favors exact stored provenance', () => {
  const session = createSession();
  session.narrative.records = Array.from({ length: 80 }, (_, index) => ({
    id: 'record:' + index, turn: index, action: 'Listen',
    text: 'Rain on the window. '.repeat(80) + 'Silverheron promise ' + index,
    blocks: index === 2 ? [{ speakerInstanceId: 'actor:old-speaker' }] : []
  }));
  const before = structuredClone(session);
  const first = contextBuilder.selectCanonMemory(session, 'Silverheron promise actor:old-speaker');
  assert.equal(first.olderNarrative.length, 3);
  assert.equal(first.olderNarrative[0].recordId, 'record:2');
  assert.deepEqual(first.olderNarrative[0].sourceSpeakerInstanceIds, ['actor:old-speaker']);
  assert.deepEqual(contextBuilder.selectCanonMemory(session, 'Silverheron promise actor:old-speaker'), first);
  for (const record of first.olderNarrative) {
    assert.ok(Array.from(record.text).length <= 600);
    assert.match(record.text, /Silverheron/);
    assert.equal(first.recentNarrative.some(recent => recent.id === record.recordId), false);
  }
  assert.equal(contextBuilder.selectCanonMemory(session, 'record:1').olderNarrative[0].recordId, 'record:1');
  assert.equal(contextBuilder.selectCanonMemory(session, 'unrelated-quartz').olderNarrative.length, 0);
  const configured = contextBuilder.selectCanonMemory(session, 'Silverheron', { recentRecordLimit: 5 });
  assert.equal(configured.recentNarrative.length, 5);
  assert.ok(configured.olderNarrative.every(record => record.turn < 75));
  assert.deepEqual(session, before);
});

test('budget pressure drops earlier turns first and preserves the last speaker and ending', () => {
  const session = createSession();
  const line = '阿绫，等我回来。';
  session.narrative.records = Array.from({ length: 3 }, (_, index) => ({
    id: 'r' + index, turn: index, action: '告别',
    text: '晚风🌊吹过渡口。'.repeat(600) + '\n' + line,
    blocks: [{ id: 'last', type: 'dialogue', text: line, speakerInstanceId: 'actor:ember' }]
  }));
  const context = contextBuilder.buildNarrativeContext({ session, action: '我点头', maxCharacters: 4200 });
  assert.equal(context.budget.truncated, true);
  assert.ok(context.budget.usedCharacters <= 4200);
  const last = context.memory.recentNarrative.at(-1);
  assert.equal(last.id, 'r2');
  assert.ok(last.text.endsWith(line));
  assert.equal(last.speakers[0].speakerInstanceId, 'actor:ember');
});

test('F18a budget drops lower-value recall before recent continuity and hard facts', () => {
  const session = createSession();
  session.canon.facts = [{ id: 'fact:promise', text: 'The gate remains closed.' }];
  session.narrative.records = Array.from({ length: 10 }, (_, index) => ({
    id: 'record:' + index, turn: index, action: 'Listen',
    text: index < 7 ? 'Silverheron promise '.repeat(60) : 'Rain falls.'
  }));
  const baseline = structuredClone(session);
  baseline.narrative.records = baseline.narrative.records.slice(-3);
  const base = contextBuilder.buildNarrativeContext({ session: baseline, action: 'Silverheron promise', maxCharacters: 20000 });
  const context = contextBuilder.buildNarrativeContext({ session, action: 'Silverheron promise', maxCharacters: base.budget.usedCharacters + 150 });
  assert.equal(context.memory.olderNarrative.length, 0);
  assert.deepEqual(context.memory.recentNarrative, base.memory.recentNarrative);
  assert.deepEqual(context.memory.facts, base.memory.facts);
  assert.deepEqual(context.authority, base.authority);
  assert.equal(context.budget.truncated, true);
});

test('GM revisiting the inn recalls early episodes, distinct links and only live facts', () => {
  const links = ['loc:inn', 'area:hall', 'actor:lin'];
  const records = Array.from({ length: 106 }, (_, index) => {
    const turn = index + 1;
    return { id: 'r:' + turn, turn, text: turn === 12 ? '借钱' : turn === 38 ? '争吵' : '雨声',
      relatedRefs: turn === 45 ? ['quest:key', 'area:hall'] : turn === 12 || turn >= 38 ? links : [] };
  });
  const session = {
    locationState: { currentLocationId: links[0], currentAreaId: links[1] },
    scene: { actorInstanceIds: [links[2]] }, quests: [{ id: 'quest:key', status: 'active', relatedRefs: [links[0]] }],
    narrative: { records },
    canon: {
      memorySummaries: records.map(r => ({ authority: 'soft-narrative-memory', recordId: r.id, summary: r.text, relatedRefs: r.relatedRefs })),
      facts: [{ id: 'due', relatedRefs: links, knownToActorIds: ['actor:lin'] },
        { id: 'void', relatedRefs: links, status: 'retracted' },
        ...records.slice(-40).map(r => ({ id: r.id, text: r.text }))]
    }
  };
  const memory = contextBuilder.selectCanonMemory(session, '我推门进去', { viewer: 'dm', factLimit: 1 });
  assert.deepEqual(memory.facts.map(f => f.id), ['due']);
  assert.deepEqual(memory.olderNarrative, [], 'do not duplicate scene-only matches already in summaries');
  const focused = contextBuilder.selectCanonMemory(session, '借钱', { viewer: 'dm' });
  assert.equal(focused.olderNarrative[0].turn, 12);
  const legacy = contextBuilder.selectCanonMemory({ ...session, canon: {} }, '我推门进去', { viewer: 'dm' });
  assert.deepEqual(legacy.olderNarrative.map(r => r.turn).sort(), [12, 38, 45]);
  assert.deepEqual(memory.memorySummaries.map(r => r.recordId).sort(), ['r:103', 'r:12', 'r:38', 'r:45']);
  const actor = contextBuilder.selectCanonMemory(session, 'due', { viewer: 'actor', actorId: 'other' });
  assert.ok(!actor.facts.some(f => ['due', 'void'].includes(f.id)));
  assert.deepEqual([...actor.memorySummaries, ...actor.olderNarrative, ...actor.recentNarrative], []);
});

test('explicit English and Chinese names outrank the previous interlocutor', () => {
  const session = {
    actorInstances: [{ instanceId: 'a', name: 'Mira' }, { instanceId: 'b', name: '小林' }],
    narrative: { records: [{ id: 'last', text: 'Hello', blocks: [{ type: 'dialogue', speakerInstanceId: 'c' }] }] },
    canon: { memorySummaries: ['a', 'b', 'c'].map(id => ({ recordId: id, relatedRefs: [id], summary: 'Past' })) }
  };
  const first = query => contextBuilder.selectCanonMemory(session, query, { viewer: 'dm', summaryLimit: 1 }).memorySummaries[0].recordId;
  assert.equal(first('Continue'), 'c');
  assert.equal(first('Ask MIRA'), 'a');
  assert.equal(first('我找小林'), 'b');
  session.narrative.records[0].blocks = [{type:'narration', text:'小林说：“我在。”', speakerInstanceId:'b'}];
  assert.equal(first('Continue'), 'b');
  assert.equal(first('Ask MIRA'), 'a');
});
