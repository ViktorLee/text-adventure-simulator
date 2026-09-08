const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sessionV2 = require('../src/runtime/session-v2.js');
const reducer = require('../src/runtime/state-reducer.js');
const compiler = require('../src/runtime/story-start-compiler.js');
const narrativeDraftContract = require('../src/runtime/narrative-draft-contract.js');
const gm = require('../src/gm-runtime.js');
const fixture = require('./fixtures/refactor/bark-opening.json');

function createSession(actorInstances = [], sessionId = 'session:opening', player = { id: 'player', name: 'Player' }) {
  return sessionV2.createSessionV2({
    sessionId, timestamp: '2026-07-22T00:00:00Z',
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', experienceFocus: 'story', gameIntensity: 'standard' },
    player, actorInstances,
    locationState: { currentLocationId: 'location:old', currentAreaId: 'area:old', visitedAreaIds: [], discoveredLocationIds: [], sessionAreaOverlays: {} },
    scene: { areaId: 'area:old', actorInstanceIds: [], unresolvedEventIds: [] }, quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

function actor(templateId, areaId = 'area:old', overrides = {}) {
  return {
    instanceId: `actor:${templateId}`, templateId, name: templateId, presence: 'present', locationId: 'location:old', areaId,
    hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [], ...overrides
  };
}

function story(overrides = {}) {
  return {
    id: 'story-start:test', name: 'Arrival', startLocationId: 'location:start', startAreaId: 'area:start',
    participants: [{ actorTemplateId: 'npc:guide', presence: 'required', entryMode: 'arrives-during-opening', sourceRefs: ['source:opening'] }],
    beats: [{ id: 'beat:entry', kind: 'dialogue-intent', actorTemplateId: 'npc:guide', meaning: 'The guide warns the player.', sourceRefs: ['source:opening'] }],
    stopCondition: 'Stop after the warning.', sourceRefs: ['source:opening'], ...overrides
  };
}

const guideTemplate = { name: 'Guide', homeAreaId: 'area:home', hardFacts: ['Knows the road.'], capabilities: { canMove: true, canSpeak: true, canRespond: true } };

test('world Health canonicalization accepts one valid definition and leaves uncertain authority unknown', () => {
  assert.deepEqual(
    compiler.canonicalWorldHealthResource({ vitality: { name: 'Vitality', isHealth: true, initialValue: 11, maxValue: 17 } }),
    { resource: { id: 'vitality', name: 'Vitality', current: 11, max: 17, min: 0, resourceRole: 'health' }, diagnosticCode: null }
  );
  assert.equal(compiler.canonicalWorldHealthResource(undefined).diagnosticCode, 'world-health-authority-missing');
  assert.equal(compiler.canonicalWorldHealthResource({
    vitality: { isHealth: true, initialValue: 11, maxValue: 17 },
    endurance: { isHealth: true, initialValue: 9, maxValue: 12 }
  }).diagnosticCode, 'world-health-authority-ambiguous');
  assert.equal(compiler.canonicalWorldHealthResource({ vitality: { isHealth: true, initialValue: 11, maxValue: 0 } }).diagnosticCode, 'world-health-authority-invalid');
});

test('materialized Story Start actors inherit world Health only when their template lacks canonical Health', () => {
  const defaultHealth = { id: 'vitality', name: 'Vitality', current: 11, max: 17, min: 0, resourceRole: 'health' };
  const generated = compiler.materializeActorTemplate('npc:scout', { name: 'Scout' }, {
    instanceId: 'actor:scout', locationId: 'location:start', areaId: 'area:start', defaultHealthResource: defaultHealth
  });
  assert.deepEqual(generated.resources, [defaultHealth]);

  const explicitHealth = compiler.materializeActorTemplate('npc:warden', {
    name: 'Warden',
    resources: [{ id: 'template-health', name: 'Health', resourceRole: 'health', current: 3, max: 5, min: 0 }]
  }, {
    instanceId: 'actor:warden', locationId: 'location:start', areaId: 'area:start', defaultHealthResource: defaultHealth
  });
  assert.deepEqual(explicitHealth.resources, [{ id: 'template-health', name: 'Health', resourceRole: 'health', current: 3, max: 5, min: 0 }]);
});

test('authored NPC HP overlays canonical world Health only when no valid actor-local Health exists', () => {
  const defaultHealth = { id: 'vitality', name: 'Vitality', current: 11, max: 17, min: 0, resourceRole: 'health' };
  const authored = compiler.materializeActorTemplate('npc:rook', { name: 'Rook', hpCurrent: 130, hpMax: 130 }, {
    instanceId: 'actor:rook', locationId: 'location:start', areaId: 'area:start', defaultHealthResource: defaultHealth
  });
  assert.deepEqual(authored.resources, [{ ...defaultHealth, current: 130, max: 130, min: 0 }]);

  const invalidAuthored = compiler.materializeActorTemplate('npc:tarain', { name: 'Tarain', hpCurrent: -1, hpMax: 0 }, {
    instanceId: 'actor:tarain', locationId: 'location:start', areaId: 'area:start', defaultHealthResource: defaultHealth
  });
  assert.deepEqual(invalidAuthored.resources, [defaultHealth]);

  const localWins = compiler.materializeActorTemplate('npc:warden', {
    name: 'Warden', hpCurrent: 99, hpMax: 99,
    resources: [{ id: 'template-health', name: 'Health', resourceRole: 'health', current: 3, max: 5, min: 0 }]
  }, {
    instanceId: 'actor:warden-authored', locationId: 'location:start', areaId: 'area:start', defaultHealthResource: defaultHealth
  });
  assert.deepEqual(localWins.resources, [{ id: 'template-health', name: 'Health', resourceRole: 'health', current: 3, max: 5, min: 0 }]);
});

test('Story Start item grants preserve metadata, stay unequipped, and retry idempotently', () => {
  const result = compiler.compileStoryStart(story({
    initialItemGrants: [{
      itemTemplateId: 'item:crossbow', quantity: 1, name: 'Crossbow',
      data: { description: 'A warded crossbow', category: 'Weapon', legacyVariants: [{ item: 'Crossbow' }] },
      sourceRefs: ['source:item']
    }]
  }), {
    session: createSession(), transactionId: 'tx:item-grant', actorTemplates: { 'npc:guide': guideTemplate }
  });
  assert.equal(result.playable, true);
  const grant = result.resolution.approvedOps.find(op => op.kind === 'inventory.grant');
  assert.deepEqual({ itemTemplateId: grant.itemTemplateId, quantity: grant.quantity, name: grant.name }, { itemTemplateId: 'item:crossbow', quantity: 1, name: 'Crossbow' });
  const session = createSession();
  const applied = reducer.applyStateOps(session, result.resolution.approvedOps, { transactionId: result.resolution.transactionId, timestamp: '2026-07-22T00:01:00Z' });
  assert.equal(applied.ok, true, JSON.stringify(applied.errors));
  assert.deepEqual(applied.session.player.inventory.find(item => item.itemTemplateId === 'item:crossbow'), {
    stackId: 'stack:000069-000074-000065-00006d-00003a-000063-000072-00006f-000073-000073-000062-00006f-000077',
    itemTemplateId: 'item:crossbow', name: 'Crossbow', quantity: 1,
    data: { description: 'A warded crossbow', category: 'Weapon', legacyVariants: [{ item: 'Crossbow' }] }
  });
  assert.deepEqual(applied.session.player.equipment, []);
  const retry = reducer.applyStateOps(applied.session, result.resolution.approvedOps, { transactionId: result.resolution.transactionId, timestamp: '2026-07-22T00:01:00Z' });
  assert.equal(retry.ok, true);
  assert.equal(retry.duplicateTransaction, true);
  assert.equal(retry.session.player.inventory.find(item => item.itemTemplateId === 'item:crossbow').quantity, 1);
});

test('A03 compiles a required actor entry without changing template home data', () => {
  const source = {
    id: 'story-start:fixture', name: fixture.name, startLocationId: 'location:hearthhome',
    ...fixture.storyStart, templates: structuredClone(fixture.templates), sourceRefs: ['fixture:bark-opening']
  };
  const before = structuredClone(source.templates);
  const result = gm.compileStoryStartV2(source, { session: createSession([actor('npc:ember', fixture.storyStart.startAreaId)]), transactionId: 'tx:a03', timestamp: '2026-07-22T00:01:00Z' });
  assert.equal(result.playable, true);
  assert.equal(result.resolution.approvedOps.some(op => op.kind === 'actor.spawn' && op.instance.templateId === fixture.storyStart.requiredActorTemplateId), true);
  assert.deepEqual(source.templates, before);
  const applied = reducer.applyStateOps(createSession([actor('npc:ember', fixture.storyStart.startAreaId)]), result.resolution.approvedOps, { transactionId: result.resolution.transactionId, timestamp: '2026-07-22T00:01:00Z' });
  assert.equal(applied.ok, true);
  const required = applied.session.actorInstances.find(item => item.templateId === fixture.storyStart.requiredActorTemplateId);
  assert.equal(required.areaId, fixture.storyStart.startAreaId);
  assert.equal(applied.session.scene.actorInstanceIds.includes(required.instanceId), true);
  assert.equal(applied.session.scene.actorInstanceIds.some(id => applied.session.actorInstances.find(item => item.instanceId === id)?.templateId === 'npc:ember'), false);
});

test('required and forbidden declarations produce START-008 and no opening ops', () => {
  const result = compiler.compileStoryStart(story({
    participants: [
      { actorTemplateId: 'npc:guide', presence: 'required', entryMode: 'already-present' },
      { actorTemplateId: 'npc:guide', presence: 'forbidden', entryMode: 'offstage' }
    ]
  }), { session: createSession(), transactionId: 'tx:conflict', actorTemplates: { 'npc:guide': guideTemplate } });
  assert.equal(result.playable, false);
  assert.equal(result.diagnostics.some(item => item.code === 'START-008'), true);
  assert.deepEqual(result.resolution.approvedOps, []);
});

test('legacy required and forbidden fields preserve their conflict', () => {
  const result = compiler.compileStoryStart({
    id: 'story-start:legacy-conflict', name: 'Conflict', startLocationId: 'location:start', startAreaId: 'area:start',
    requiredActorTemplateId: 'npc:guide', forbiddenActorTemplateIds: ['npc:guide'], beat: 'The guide enters.', sourceRefs: ['source:legacy']
  }, { session: createSession(), transactionId: 'tx:legacy-conflict', actorTemplates: { 'npc:guide': guideTemplate } });
  assert.equal(result.diagnostics.some(item => item.code === 'START-008'), true);
  assert.equal(result.playable, false);
});

test('Story Start candidates normalize a simple Location without requiring an Area', () => {
  const result = compiler.compileStoryStart({
    id: 'story-start:simple', name: 'Plain arrival', startLocationId: '', startAreaId: '',
    locations: [{ id: 'location:plain', name: 'Plain', complexityType: 'simple', areas: [] }],
    locationAreas: [], participants: [], beats: [{ id: 'beat:plain', kind: 'event', meaning: 'The place is established.' }],
    sourceRefs: ['source:simple']
  }, { session: createSession(), transactionId: 'tx:simple' });
  assert.equal(result.playable, true);
  const move = result.resolution.approvedOps.find(op => op.kind === 'player.move');
  assert.deepEqual({ locationId: move.locationId, areaId: move.areaId }, { locationId: 'location:plain', areaId: '' });
});

test('missing required actor template blocks before runtime', () => {
  const result = compiler.compileStoryStart(story(), { session: createSession(), transactionId: 'tx:missing' });
  assert.equal(result.playable, false);
  assert.equal(result.diagnostics.some(item => item.code === 'START-011'), true);
  assert.equal(result.resolution.ruling.status, 'blocked');
});

test('a premade player replacing an opening NPC suppresses the duplicate ActorInstance', () => {
  const session = createSession([], 'session:replacement', { id: 'premade:guide', templateId: 'premade:guide', replacesNpcId: 'npc:guide', name: 'Guide' });
  const result = compiler.compileStoryStart(story(), { session, transactionId: 'tx:replacement', actorTemplates: { 'npc:guide': guideTemplate } });
  assert.equal(result.playable, true);
  assert.equal(result.resolution.approvedOps.some(op => op.kind === 'actor.spawn' || op.kind === 'actor.move'), false);
  assert.deepEqual(result.resolution.approvedOps.find(op => op.kind === 'scene.set').actorInstanceIds, []);
  assert.deepEqual(result.resolution.narrativeContract.requiredActors, []);
});

test('explicit initial Party authority binds the exact opening ActorInstance and survives leave/rejoin', () => {
  const session = createSession([actor('npc:bystander', 'area:start', { locationId: 'location:start' })]);
  const result = compiler.compileStoryStart(story({
    initialPartyActorTemplateIds: ['npc:guide'],
    participants: [
      { actorTemplateId: 'npc:guide', presence: 'required', entryMode: 'arrives-during-opening', sourceRefs: ['source:opening'] },
      { actorTemplateId: 'npc:bystander', presence: 'required', entryMode: 'already-present', sourceRefs: ['source:opening'] }
    ],
    beats: [{ id: 'beat:entry', kind: 'event', meaning: 'The guide and bystander are present.', sourceRefs: ['source:opening'] }]
  }), { session, transactionId: 'tx:starting-party', actorTemplates: { 'npc:guide': guideTemplate } });
  assert.equal(result.playable, true);
  const openingCommit = reducer.applyStateOps(session, result.resolution.approvedOps, { transactionId: 'tx:starting-party', timestamp: '2026-07-22T00:00:00Z' });
  assert.equal(openingCommit.ok, true);
  const guide = openingCommit.session.actorInstances.find(item => item.templateId === 'npc:guide');
  const bystander = openingCommit.session.actorInstances.find(item => item.templateId === 'npc:bystander');
  assert.ok(guide);
  assert.equal(guide.capabilities.recruitable, true);
  assert.deepEqual(openingCommit.session.party.memberActorIds, [guide.instanceId]);
  assert.equal(openingCommit.session.party.memberActorIds.includes(bystander.instanceId), false);

  const reload = sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(openingCommit.session)));
  assert.deepEqual(reload.party.memberActorIds, [guide.instanceId]);
  const left = reducer.applyStateOps(reload, [{ opId: 'party:leave', kind: 'party.leave', source: 'system', reason: 'Leave the Party.', evidenceRefs: [], actorInstanceId: guide.instanceId }], { transactionId: 'tx:starting-party:leave', timestamp: '2026-07-22T00:00:01Z' });
  assert.equal(left.ok, true);
  const rejoined = reducer.applyStateOps(left.session, [{ opId: 'party:rejoin', kind: 'party.join', source: 'system', reason: 'Rejoin the Party.', evidenceRefs: [], actorInstanceId: guide.instanceId }], { transactionId: 'tx:starting-party:rejoin', timestamp: '2026-07-22T00:00:02Z' });
  assert.equal(rejoined.ok, true);
  assert.deepEqual(rejoined.session.party.memberActorIds, [guide.instanceId]);
});

test('ActorInstance materialization retains structured template sourceRefs', () => {
  const template = { ...guideTemplate, sourceRefs: ['external-v35#/npcs/Guide'], data: { sourceRefs: ['review:guide'] } };
  const result = compiler.compileStoryStart(story(), { session: createSession(), transactionId: 'tx:actor-provenance', actorTemplates: { 'npc:guide': template } });
  const spawn = result.resolution.approvedOps.find(op => op.kind === 'actor.spawn');
  assert.deepEqual(spawn.instance.data.sourceRefs, ['external-v35#/npcs/Guide', 'review:guide']);
});

test('terminal required actors and deterministic identity collisions become compatibility errors', () => {
  const dead = actor('npc:guide', 'area:home', { presence: 'dead' });
  const terminal = compiler.compileStoryStart(story(), { session: createSession([dead]), transactionId: 'tx:dead', actorTemplates: { 'npc:guide': guideTemplate } });
  assert.equal(terminal.diagnostics.some(item => item.code === 'START-014'), true);
  assert.deepEqual(terminal.resolution.approvedOps, []);

  const collision = actor('npc:other', 'area:old', { instanceId: 'actor:session:opening:npc:guide:opening' });
  const identity = compiler.compileStoryStart(story(), { session: createSession([collision]), transactionId: 'tx:identity', actorTemplates: { 'npc:guide': guideTemplate } });
  assert.equal(identity.diagnostics.some(item => item.code === 'START-013'), true);
});

test('exclusive participants implements no-other-characters without deleting actor templates or instances', () => {
  const ambient = actor('npc:ambient', 'area:start', { locationId: 'location:start' });
  const session = createSession([ambient]);
  const result = compiler.compileStoryStart(story({ exclusiveParticipants: true }), { session, transactionId: 'tx:exclusive', actorTemplates: { 'npc:guide': guideTemplate } });
  const scene = result.resolution.approvedOps.find(op => op.kind === 'scene.set');
  assert.equal(scene.actorInstanceIds.includes(ambient.instanceId), false);
  assert.equal(session.actorInstances.some(item => item.instanceId === ambient.instanceId), true);
  assert.equal(Object.hasOwn(guideTemplate, 'presence'), false);
});

test('story entry overrides runtime position while template home remains source metadata', () => {
  const existing = actor('npc:guide', 'area:home');
  const session = createSession([existing]);
  const templateBefore = structuredClone(guideTemplate);
  const result = compiler.compileStoryStart(story(), { session, transactionId: 'tx:move', actorTemplates: { 'npc:guide': guideTemplate } });
  const move = result.resolution.approvedOps.find(op => op.kind === 'actor.move');
  assert.deepEqual({ locationId: move.locationId, areaId: move.areaId, presence: move.presence }, { locationId: 'location:start', areaId: 'area:start', presence: 'present' });
  assert.deepEqual(guideTemplate, templateBefore);
});

test('literal and semantic dialogue compile into explicit narrative policies', () => {
  const result = compiler.compileStoryStart(story({
    openingPhrase: { form: 'literal', text: 'Stay close.', languagePolicy: 'preserve' },
    beats: [
      { id: 'beat:literal', kind: 'literal-dialogue', actorTemplateId: 'npc:guide', literalText: 'Stay close.' },
      { id: 'beat:semantic', kind: 'dialogue-intent', actorTemplateId: 'npc:guide', meaning: 'Warn the player about the fog.' }
    ]
  }), { session: createSession(), transactionId: 'tx:dialogue', actorTemplates: { 'npc:guide': guideTemplate } });
  assert.equal(result.playable, true);
  assert.equal(result.resolution.narrativeContract.stylePolicies.some(item => item.policy === 'literal-dialogue' && item.value === 'Stay close.'), true);
  assert.equal(result.resolution.narrativeContract.requiredFacts.some(item => item.text === 'Warn the player about the fog.'), true);
});

test('opening quests are offered and stay inactive until player acceptance', () => {
  const result = compiler.compileStoryStart(story({ initialQuestTemplateIds: ['quest:road'] }), {
    session: createSession(), transactionId: 'tx:quest', actorTemplates: { 'npc:guide': guideTemplate },
    questTemplates: { 'quest:road': { title: 'Clear the road', steps: [{ id: 'step:one', title: 'Find the blockage' }] } }
  });
  const quest = result.resolution.approvedOps.find(op => op.kind === 'quest.create').quest;
  assert.equal(quest.status, 'offered');
  assert.equal(quest.steps[0].status, 'locked');
  assert.equal(quest.currentStepId, undefined);
});

test('opening Quest preserves a zero-step Quest-level objective without synthesizing a step', () => {
  const mainObjective = 'Complete one supervised Initiate case and earn authorization for the Rite of Bonding';
  const result = compiler.compileStoryStart(story({ initialQuestTemplateIds: ['quest-template:Complete Your Initiate Trial'] }), {
    session: createSession(), transactionId: 'tx:quest-level-objective', actorTemplates: { 'npc:guide': guideTemplate },
    questTemplates: {
      'quest-template:Complete Your Initiate Trial': {
        title: 'Complete Your Initiate Trial', mainObjective, steps: [],
        completionCondition: { type: 'story', query: 'Resolve the assigned case under a mentor.' },
        data: {
          questSource: 'Shadow Inquisition',
          questStatement: 'Prove yourself under a mentor\'s supervision.',
          sourceRefs: ['larion:quest:complete-your-initiate-trial']
        }
      }
    }
  });
  const quest = result.resolution.approvedOps.find(op => op.kind === 'quest.create').quest;
  assert.equal(quest.status, 'offered');
  assert.equal(quest.mainObjective, mainObjective);
  assert.deepEqual(quest.steps, []);
  assert.equal(quest.data.questSource, 'Shadow Inquisition');
  assert.equal(quest.data.questStatement, 'Prove yourself under a mentor\'s supervision.');
  assert.deepEqual(quest.data.completionCondition, { type: 'story', query: 'Resolve the assigned case under a mentor.' });
  assert.equal(Object.hasOwn(quest, 'currentStepId'), false);
});

test('free text without structured analysis blocks and statistics report only playable entries', () => {
  const blocked = compiler.compileStoryStart(story({ beats: [], openingPrompt: 'Someone arrives.' }), { session: createSession(), transactionId: 'tx:raw', actorTemplates: { 'npc:guide': guideTemplate } });
  const playable = compiler.compileStoryStart(story(), { session: createSession(), transactionId: 'tx:ready', actorTemplates: { 'npc:guide': guideTemplate } });
  assert.equal(blocked.diagnostics.some(item => item.code === 'START-ANALYSIS-001'), true);
  assert.deepEqual(compiler.compileStatistics([blocked, playable]), { total: 2, playable: 1, blocked: 1, diagnostics: { 'START-ANALYSIS-001': 1 } });
});

test('all 28 Larion openings compile to explicit compatibility statistics', () => {
  const source = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'external-reference', 'archived-world-packages', 'custom-world-larion-20260810.json'), 'utf8'));
  const results = Object.entries(source.storyStarts).map(([key, entry], index) => compiler.compileStoryStart({
    id: `story-start:larion:${index + 1}`, name: entry.name || key,
    startLocationId: `location:larion:${index + 1}`, startAreaId: `area:larion:${index + 1}`,
    openingPrompt: entry.storyStart, sourceRefs: [`external:storyStarts:${key}`]
  }, { session: createSession(), transactionId: `tx:larion:${index + 1}` }));
  const statistics = compiler.compileStatistics(results);
  assert.equal(statistics.total, 28);
  assert.equal(statistics.playable, 0);
  assert.equal(statistics.blocked, 28);
  assert.equal(statistics.diagnostics['START-ANALYSIS-001'], 28);
  assert.equal(results.every(result => result.resolution.ruling.status === 'blocked'), true);
});

test('Story Start resolves Location and Area candidates by explicit hierarchy instead of array index', () => {
  const ir = compiler.compileStoryStartIR({
    id: 'story-start:hierarchy', name: 'Hierarchy',
    locations: [
      { id: 'location:a', areas: [{ id: 'area:a' }] },
      { id: 'location:b', areas: [{ id: 'area:b2' }, { id: 'area:b1' }] }
    ],
    locationAreas: [
      { id: 'area:b1', locationId: 'location:b' },
      { id: 'area:a', locationId: 'location:a' },
      { id: 'area:b2', locationId: 'location:b' }
    ],
    startLocationId: 'location:b', startAreaId: 'area:b1',
    beats: [{ id: 'beat:one', kind: 'event', meaning: 'Begin.' }]
  });
  assert.equal(ir.startLocationId, 'location:b');
  assert.equal(ir.startAreaId, 'area:b1');
  assert.equal(ir.locationAreas.find(area => area.id === 'area:b1').locationId, 'location:b');
});

test('Story Start IR carries firstQuestContext as optional guidance without inventing a Quest offer', () => {
  const guidance = 'The first chapter should draw the player toward the disappearances.';
  const ir = compiler.compileStoryStartIR({
    id: 'story-start:first-quest-context', name: 'First chapter', firstQuestContext: guidance,
    locations: [{ id: 'location:start', areas: [] }], beats: [{ id: 'beat:first', kind: 'event', meaning: 'Begin.' }]
  });
  assert.equal(ir.firstQuestContext, guidance);
  assert.equal(Object.hasOwn(ir, 'initialQuestTemplateIds'), false);
  const empty = compiler.compileStoryStartIR({
    id: 'story-start:first-quest-empty', name: 'Empty guidance', firstQuestContext: '   ',
    locations: [{ id: 'location:start', areas: [] }], beats: [{ id: 'beat:first', kind: 'event', meaning: 'Begin.' }]
  });
  assert.equal(Object.hasOwn(empty, 'firstQuestContext'), false);
});

test('explicit Story Start cast categories survive IR and runtime compilation without prose classification', () => {
  const mentionedOnly = [{ ref: 'offstage:guide', name: 'Guide', reason: 'mentioned-only source content' }];
  const backgroundGroups = [{ ref: 'group:harbor-crowd', name: 'Guide', label: 'Harbor crowd' }];
  const input = story({
    name: 'Guide and Harbor Crowd',
    participants: [{ actorTemplateId: 'npc:guide', presence: 'required', entryMode: 'already-present', sourceRefs: ['source:actionable'] }],
    mentionedOnly,
    backgroundGroups,
    beats: [{ id: 'beat:classified', kind: 'event', meaning: 'Guide addresses the harbor crowd.', sourceRefs: ['source:opening'] }]
  });

  const ir = compiler.compileStoryStartIR(input);
  assert.deepEqual(ir.mentionedOnly.map(({ ref, name, reason }) => ({ ref, name, reason })), mentionedOnly);
  assert.deepEqual(ir.backgroundGroups.map(({ ref, name, label }) => ({ ref, name, label })), backgroundGroups);
  assert.deepEqual(ir.mentionedOnly[0].sourceRefs, ['source:opening']);
  assert.deepEqual(ir.backgroundGroups[0].sourceRefs, ['source:opening']);
  assert.deepEqual(ir.participants, input.participants);

  const result = compiler.compileStoryStart(input, {
    session: createSession(), transactionId: 'tx:explicit-cast-categories', actorTemplates: { 'npc:guide': guideTemplate }
  });
  assert.equal(result.playable, true);
  assert.deepEqual(result.storyStartIR.mentionedOnly.map(({ ref, name, reason }) => ({ ref, name, reason })), mentionedOnly);
  assert.deepEqual(result.storyStartIR.backgroundGroups.map(({ ref, name, label }) => ({ ref, name, label })), backgroundGroups);
  assert.deepEqual(result.resolution.approvedOps.filter(op => op.kind === 'actor.spawn').map(op => op.instance.templateId), ['npc:guide']);
});

test('legacy Story Start input keeps compatibility and never infers hard cast categories from names or prose', () => {
  const input = story({
    name: 'Guide and Harbor Crowd',
    participants: [],
    beats: [{ id: 'beat:legacy', kind: 'event', meaning: 'Guide speaks while the Harbor Crowd watches.' }]
  });

  const ir = compiler.compileStoryStartIR(input);
  assert.deepEqual(ir.participants, []);
  assert.equal(Object.hasOwn(ir, 'mentionedOnly'), false);
  assert.equal(Object.hasOwn(ir, 'backgroundGroups'), false);

  const result = compiler.compileStoryStart(input, { session: createSession(), transactionId: 'tx:legacy-cast-categories' });
  assert.equal(result.playable, true);
  assert.deepEqual(result.resolution.approvedOps.filter(op => op.kind === 'actor.spawn'), []);
  assert.equal(Object.hasOwn(result.storyStartIR, 'mentionedOnly'), false);
  assert.equal(Object.hasOwn(result.storyStartIR, 'backgroundGroups'), false);
});

test('mixed participant markers cannot promote a group into the Actor-oriented participants collection', () => {
  const ir = compiler.compileStoryStartIR(story({
    participants: [
      { actorTemplateId: 'npc:guide', presence: 'required', entryMode: 'already-present', participantKind: 'individual' },
      { actorTemplateId: 'group:harbor', presence: 'required', entryMode: 'already-present', participantKind: 'group', background: true }
    ],
    beats: [{ id: 'beat:guide', kind: 'event', actorTemplateId: 'npc:guide', meaning: 'The guide is present.' }]
  }));

  assert.deepEqual(ir.participants.map(participant => participant.actorTemplateId), ['npc:guide']);
  assert.equal(ir.participants.some(participant => participant.actorTemplateId === 'group:harbor'), false);
  assert.equal(Object.hasOwn(ir, 'backgroundGroups'), false);
});

test('Story Start permits a simple Location without Area and blocks an illegal combination', () => {
  const simple = compiler.compileStoryStart({
    id: 'story-start:simple', name: 'Simple', locations: [{ id: 'location:simple', areas: [] }],
    beats: [{ id: 'beat:simple', kind: 'event', meaning: 'Begin.' }]
  }, { session: createSession(), transactionId: 'tx:simple' });
  assert.equal(simple.playable, true);
  assert.equal(simple.storyStartIR.startAreaId, '');

  const blocked = compiler.compileStoryStart({
    id: 'story-start:invalid', name: 'Invalid',
    locations: [{ id: 'location:a', areas: [{ id: 'area:a' }] }, { id: 'location:b', areas: [{ id: 'area:b' }] }],
    locationAreas: [{ id: 'area:a', locationId: 'location:a' }, { id: 'area:b', locationId: 'location:b' }],
    startLocationId: 'location:a', startAreaId: 'area:b',
    beats: [{ id: 'beat:invalid', kind: 'event', meaning: 'Begin.' }]
  }, { session: createSession(), transactionId: 'tx:invalid' });
  assert.equal(blocked.playable, false);
  assert.equal(blocked.diagnostics.some(item => item.code === 'START-002'), true);
});

test('Area-only Story Start placement resolves its unique owning Location', () => {
  const ir = compiler.compileStoryStartIR({
    id: 'story-start:area-only-unique', name: 'Area only', startAreaId: 'area:x',
    locations: [
      { id: 'location:a', areas: [{ id: 'area:x' }] },
      { id: 'location:b', areas: [{ id: 'area:y' }] }
    ],
    locationAreas: [
      { id: 'area:x', locationId: 'location:a' },
      { id: 'area:y', locationId: 'location:b' }
    ],
    beats: [{ id: 'beat:area-only', kind: 'event', meaning: 'Begin.' }]
  }, { selectionKey: 'session:area-only-unique' });
  assert.deepEqual({ locationId: ir.startLocationId, areaId: ir.startAreaId }, { locationId: 'location:a', areaId: 'area:x' });
});

test('ambiguous Area-only Story Start placement blocks before StateOps are planned', () => {
  const result = compiler.compileStoryStart({
    id: 'story-start:area-only-ambiguous', name: 'Ambiguous area', startAreaId: 'area:x',
    locations: [
      { id: 'location:a', areas: [{ id: 'area:x' }] },
      { id: 'location:b', areas: [{ id: 'area:x' }] }
    ],
    locationAreas: [
      { id: 'area:x', locationId: 'location:a' },
      { id: 'area:x', locationId: 'location:b' }
    ],
    participants: [], beats: [{ id: 'beat:ambiguous', kind: 'event', meaning: 'Begin.' }]
  }, { session: createSession(), transactionId: 'tx:area-only-ambiguous', selectionKey: 'session:area-only-ambiguous' });
  assert.equal(result.playable, false);
  assert.equal(result.resolution.approvedOps.length, 0);
  assert.ok(result.diagnostics.some(item => item.code === 'START-004'));
});

test('unknown Area-only Story Start placement blocks without inventing a Location', () => {
  const result = compiler.compileStoryStart({
    id: 'story-start:area-only-unknown', name: 'Unknown area', startAreaId: 'area:missing',
    locations: [{ id: 'location:a', areas: [{ id: 'area:x' }] }],
    locationAreas: [{ id: 'area:x', locationId: 'location:a' }],
    participants: [], beats: [{ id: 'beat:unknown', kind: 'event', meaning: 'Begin.' }]
  }, { session: createSession(), transactionId: 'tx:area-only-unknown', selectionKey: 'session:area-only-unknown' });
  assert.equal(result.playable, false);
  assert.equal(result.resolution.approvedOps.length, 0);
  assert.equal(result.storyStartIR.startLocationId, '');
  assert.ok(result.diagnostics.some(item => item.code === 'START-003'));
});

test('multi-candidate Story Starts select deterministically by Session and ignore candidate order', () => {
  const input = {
    id: 'story-start:homecoming-style',
    name: 'Homecoming',
    locations: [
      { id: 'location:a', areas: [{ id: 'area:a' }] },
      { id: 'location:b', areas: [{ id: 'area:b' }] },
      { id: 'location:c', areas: [{ id: 'area:c' }] }
    ],
    locationAreas: [
      { id: 'area:a', locationId: 'location:a' },
      { id: 'area:b', locationId: 'location:b' },
      { id: 'area:c', locationId: 'location:c' }
    ],
    participants: [],
    beats: [{ id: 'beat:home', kind: 'event', meaning: 'The homecoming begins.' }],
    sourceRefs: ['source:homecoming']
  };
  const selections = new Set();
  for (let index = 1; index <= 16; index += 1) {
    const session = createSession([], `session:fixed:${index}`);
    const first = compiler.compileStoryStart(input, { session, transactionId: `tx:${index}` });
    const retry = compiler.compileStoryStart(input, { session, transactionId: `tx:${index}` });
    assert.equal(first.storyStartIR.startLocationId, retry.storyStartIR.startLocationId);
    assert.equal(first.storyStartIR.startAreaId, retry.storyStartIR.startAreaId);
    const selectedArea = input.locationAreas.find(area => area.id === first.storyStartIR.startAreaId);
    assert.equal(selectedArea.locationId, first.storyStartIR.startLocationId);
    selections.add(first.storyStartIR.startLocationId);
  }
  assert.ok(selections.size >= 2);

  const selectionKey = 'session:stable-order';
  const forward = compiler.compileStoryStartIR(input, { selectionKey });
  const reversed = compiler.compileStoryStartIR({
    ...input,
    locations: [...input.locations].reverse(),
    locationAreas: [...input.locationAreas].reverse()
  }, { selectionKey });
  assert.deepEqual(
    { locationId: forward.startLocationId, areaId: forward.startAreaId },
    { locationId: reversed.startLocationId, areaId: reversed.startAreaId }
  );
  assert.doesNotMatch(
    fs.readFileSync(path.join(__dirname, '..', 'src', 'runtime', 'story-start-compiler.js'), 'utf8'),
    /Math\.random\s*\(/
  );
});

test('explicit and single Story Start placement retain priority over deterministic selection', () => {
  const candidates = {
    id: 'story-start:placement',
    name: 'Placement',
    locations: [
      { id: 'location:a', areas: [{ id: 'area:a' }] },
      { id: 'location:b', areas: [{ id: 'area:b' }] }
    ],
    locationAreas: [
      { id: 'area:a', locationId: 'location:a' },
      { id: 'area:b', locationId: 'location:b' }
    ],
    participants: [],
    beats: [{ id: 'beat:placement', kind: 'event', meaning: 'Begin.' }]
  };
  const explicit = compiler.compileStoryStartIR({
    ...candidates,
    startLocationId: 'location:b',
    startAreaId: 'area:b'
  }, { selectionKey: 'session:any' });
  assert.deepEqual(
    { locationId: explicit.startLocationId, areaId: explicit.startAreaId },
    { locationId: 'location:b', areaId: 'area:b' }
  );
  const single = compiler.compileStoryStartIR({
    ...candidates,
    locations: [candidates.locations[0]],
    locationAreas: [candidates.locationAreas[0]]
  });
  assert.deepEqual(
    { locationId: single.startLocationId, areaId: single.startAreaId },
    { locationId: 'location:a', areaId: 'area:a' }
  );
});

test('opening actor authority excludes unrelated templates while template defaults yield to Story Start placement', () => {
  const noParticipants = compiler.compileStoryStart({
    id: 'story-start:empty-cast',
    name: 'Empty cast',
    startLocationId: 'location:start',
    startAreaId: 'area:start',
    participants: [],
    beats: [{ id: 'beat:empty', kind: 'event', meaning: 'The place wakes.' }],
    sourceRefs: ['source:empty']
  }, {
    session: createSession([actor('npc:remote', 'area:remote', { locationId: 'location:remote' })]),
    transactionId: 'tx:empty',
    actorTemplates: { 'npc:first': { name: 'First NPC' } }
  });
  assert.equal(noParticipants.resolution.approvedOps.some(op => op.kind === 'actor.spawn'), false);
  assert.deepEqual(noParticipants.resolution.approvedOps.find(op => op.kind === 'scene.set').actorInstanceIds, []);

  const locationBoundTemplate = {
    ...guideTemplate,
    locationAuthority: {
      defaultLocationId: 'location:home',
      defaultAreaId: 'area:home',
      runtimeRole: 'template-default'
    }
  };
  const templateDefault = compiler.compileStoryStart(story({
    participants: [{ actorTemplateId: 'npc:guide', presence: 'required', entryMode: 'already-present', sourceRefs: ['source:guide'] }]
  }), {
    session: createSession(),
    transactionId: 'tx:bound',
    actorTemplates: { 'npc:guide': locationBoundTemplate }
  });
  assert.equal(templateDefault.playable, true);
  assert.equal(templateDefault.diagnostics.some(item => item.code === 'START-015'), false);
  assert.equal(templateDefault.resolution.approvedOps.some(op => op.kind === 'actor.spawn'), true);

  const arriving = compiler.compileStoryStart(story(), {
    session: createSession(),
    transactionId: 'tx:arriving',
    actorTemplates: { 'npc:guide': locationBoundTemplate }
  });
  assert.equal(arriving.playable, true);
  assert.equal(arriving.resolution.approvedOps.some(op => op.kind === 'actor.spawn'), true);
  const firstCommit = reducer.applyStateOps(createSession(), arriving.resolution.approvedOps, {
    transactionId: arriving.resolution.transactionId,
    timestamp: '2026-07-22T00:01:00Z'
  });
  const retryCommit = reducer.applyStateOps(firstCommit.session, arriving.resolution.approvedOps, {
    transactionId: arriving.resolution.transactionId,
    timestamp: '2026-07-22T00:01:00Z'
  });
  assert.equal(retryCommit.ok, true);
  assert.equal(retryCommit.session.actorInstances.filter(actorEntry => actorEntry.templateId === 'npc:guide').length, 1);
});

test('required opening actor prose evidence warns while StateOps retain authority', () => {
  const session = createSession();
  const result = compiler.compileStoryStart(story(), {
    session,
    transactionId: 'tx:evidence',
    timestamp: '2026-07-22T00:01:00Z',
    actorTemplates: { 'npc:guide': guideTemplate }
  });
  const requiredActor = result.resolution.narrativeContract.requiredActors[0];
  const requiredFact = result.resolution.narrativeContract.requiredFacts.find(fact => fact.actorInstanceId === requiredActor.instanceId);
  const brief = {
    languageContext: { outputLanguage: 'en' },
    foregroundCharacters: [{ id: requiredActor.instanceId, entityId: requiredActor.templateId, name: requiredActor.name, capabilities: requiredActor.capabilities }],
    availableCharacters: [],
    requiredFacts: [requiredFact],
    forbiddenFacts: [],
    scenePolicy: {
      playerId: 'player',
      currentCharacterIds: [requiredActor.instanceId],
      allowedEnterCharacterIds: [],
      allowedLeaveCharacterIds: [requiredActor.instanceId]
    }
  };
  const missingActorProse = {
    blocks: [{ id: 'b1', type: 'narration', text: 'Rain crosses the empty road.', characterActions: [] }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: { [requiredFact.id]: ['b1'] }
  };
  const lint = narrativeDraftContract.lintNarrativeDraft(missingActorProse, brief);
  assert.deepEqual(lint.errors, []);
  assert.equal(lint.warningCodes.includes('required-actor-evidence-missing'), true);
  assert.equal(narrativeDraftContract.validateNarrativeDraft(missingActorProse, brief).blocks[0].text, missingActorProse.blocks[0].text);

  const actorSpawn = result.resolution.approvedOps.find(op => op.kind === 'actor.spawn' && op.instance.instanceId === requiredActor.instanceId);
  const sceneSet = result.resolution.approvedOps.find(op => op.kind === 'scene.set');
  assert.ok(actorSpawn);
  assert.equal(sceneSet.actorInstanceIds.includes(requiredActor.instanceId), true);
  const applied = reducer.applyStateOps(session, result.resolution.approvedOps, {
    transactionId: result.resolution.transactionId,
    timestamp: '2026-07-22T00:01:00Z'
  });
  assert.equal(applied.ok, true);
  assert.equal(applied.session.actorInstances.some(actorEntry => actorEntry.instanceId === requiredActor.instanceId), true);
  assert.equal(applied.session.scene.actorInstanceIds.includes(requiredActor.instanceId), true);

  assert.throws(() => narrativeDraftContract.validateNarrativeDraft({
    ...missingActorProse,
    StateOps: [{ kind: 'actor.move', actorInstanceId: requiredActor.instanceId }]
  }, brief), /must not create StateOps/i);
  const evidencedLint = narrativeDraftContract.lintNarrativeDraft({
    ...missingActorProse,
    blocks: [{ id: 'b1', type: 'narration', text: 'Guide steps into the rain.', characterActions: [] }]
  }, brief);
  assert.equal(evidencedLint.warningCodes.includes('required-actor-evidence-missing'), false);
  assert.match(requiredFact.text, /Guide/);
});
