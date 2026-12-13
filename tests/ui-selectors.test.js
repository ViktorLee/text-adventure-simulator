const assert = require('node:assert/strict');
const test = require('node:test');
const selectors = require('../src/runtime/ui-selectors.js');
const sessionV2 = require('../src/runtime/session-v2.js');

function fixture() {
  return sessionV2.createSessionV2({
    sessionId: 'session:ui', timestamp: '2026-07-22T00:00:00Z', revision: 4,
    worldRef: { id: 'world:test', title: 'A very long world name', version: '1', hash: 'sha256:test', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'zh-CN', experienceFocus: 'exploration', gameIntensity: 'harsh' },
    player: { id: 'player', name: 'Player', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, traits: [], attributes: [], resources: [], statuses: [], skills: [], abilities: [], inventory: [] },
    actorInstances: [{ instanceId: 'actor:present', templateId: 'npc:present', name: 'Present', presence: 'present', locationId: 'loc:a', areaId: 'area:a', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [] }, { instanceId: 'actor:away', templateId: 'npc:away', name: 'Away', presence: 'offstage', locationId: 'loc:b', areaId: 'area:b', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [] }],
    locationState: { currentLocationId: 'loc:a', currentAreaId: 'area:a', visitedAreaIds: ['area:a'], discoveredLocationIds: ['loc:a'], sessionAreaOverlays: { 'area:a': { name: 'Shared Area', locationName: 'Location A', summary: 'One projected summary.', exits: [] } } },
    scene: { areaId: 'area:a', actorInstanceIds: ['actor:present'], unresolvedEventIds: [] },
    quests: [{ id: 'quest:dynamic', templateId: 'quest:test', title: 'Dynamic quest', status: 'active', currentStepId: 'step:2', steps: [{ id: 'step:1', title: 'Done', status: 'completed' }, { id: 'step:2', title: 'Current step', status: 'active' }], rewardApplied: false }],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [{ id: 'record:1', turn: 3, kind: 'turn', text: 'Text', blocks: [], createdAt: '2026-07-22T00:00:00Z' }] },
    transactions: { lastTransactionId: null, appliedOpIds: [], auditRecords: [] },
    migration: { fromVersion: null, warnings: [], conflicts: [] }
  });
}

test('Session v2 UI selectors project one area, current actors, settings, and dynamic quests', () => {
  const session = fixture();
  const view = selectors.view(session);
  assert.equal(view.id, 'session:ui');
  assert.equal(view.revision, 4);
  assert.equal(view.area.id, 'area:a');
  assert.equal(view.area.name, 'Shared Area');
  assert.deepEqual(view.characters.map(character => selectors.actorId(character)), ['player', 'actor:present']);
  assert.deepEqual(session.scene.actorInteractionModes, { 'actor:present': 'present' });
  assert.equal(view.activeQuest.id, 'quest:dynamic');
  assert.equal(selectors.currentQuestStep(view.activeQuest), 'Current step');
  assert.equal(view.settings.experienceFocus, 'exploration');
  assert.equal(view.settings.gameIntensity, 'harsh');
  assert.equal(view.settings.contentRating, 'mature');
  assert.equal(view.turn, 3);
});

test('UI selector projects a Quest-level objective when an active Quest has no explicit steps', () => {
  const session = fixture();
  const objective = 'Complete one supervised Initiate case and earn authorization for the Rite of Bonding';
  session.quests[0] = {
    id: 'quest:larion:initiate', templateId: 'quest-template:Complete Your Initiate Trial',
    title: 'Complete Your Initiate Trial', status: 'active', mainObjective: objective, steps: [], rewardApplied: false
  };
  assert.equal(selectors.currentQuestStep(session.quests[0]), objective);
  assert.deepEqual(selectors.trackedQuests(session).map(quest => quest.id), ['quest:larion:initiate']);
});

test('offered quest projection stays separate from tracked Journal projection in authoritative order', () => {
  const session = fixture();
  session.quests.push(
    { id: 'quest:offered-one', templateId: 'quest:one', title: 'First offer', status: 'offered', steps: [{ id: 'step:one', title: 'Hear the request', status: 'locked' }], rewardApplied: false },
    { id: 'quest:declined', templateId: 'quest:declined', title: 'Declined quest', status: 'declined', steps: [], rewardApplied: false },
    { id: 'quest:offered-two', templateId: 'quest:two', title: 'Second offer', status: 'offered', steps: [{ id: 'step:two', title: 'Follow the trail', status: 'locked' }], rewardApplied: false }
  );
  assert.deepEqual(selectors.offeredQuests(session).map(quest => quest.id), ['quest:offered-one', 'quest:offered-two']);
  assert.deepEqual(selectors.trackedQuests(session).map(quest => quest.id), ['quest:dynamic']);
  assert.equal(selectors.activeQuest(session).id, 'quest:dynamic');
});

test('reachable scene actors remain selectable without being projected as physically present', () => {
  const session = fixture();
  const away = session.actorInstances.find(actor => actor.instanceId === 'actor:away');
  session.scene.actorInstanceIds = [away.instanceId];
  session.scene.actorInteractionModes = { [away.instanceId]: 'reachable' };
  const characters = selectors.sceneCharacters(session);
  assert.equal(characters.length, 1);
  assert.equal(characters[0].instanceId, away.instanceId);
  assert.equal(characters[0].interactionMode, 'reachable');
  assert.equal(selectors.dialogueSpeaker(session, { type: 'dialogue', speakerInstanceId: away.instanceId }).instanceId, away.instanceId);
});

test('formal Party membership exclusively owns the compact card while Scene presence remains intact', () => {
  const session = fixture();
  const actor = session.actorInstances.find(entry => entry.instanceId === 'actor:present');
  session.scene.actorInstanceIds = [actor.instanceId];
  session.party.memberActorIds = [actor.instanceId];
  assert.deepEqual(selectors.partyMembers(session).map(entry => entry.instanceId), [actor.instanceId]);
  assert.deepEqual(selectors.sceneCharacters(session), []);
  assert.deepEqual(session.scene.actorInstanceIds, [actor.instanceId]);
  session.party.memberActorIds = [];
  assert.deepEqual(selectors.sceneCharacters(session).map(entry => entry.instanceId), [actor.instanceId]);
});

test('present Scene actors with a reused Area id still require the current Location', () => {
  const session = fixture();
  const remote = session.actorInstances.find(actor => actor.instanceId === 'actor:away');
  remote.presence = 'present';
  remote.locationId = 'loc:b';
  remote.areaId = 'area:a';
  session.scene.actorInstanceIds = [remote.instanceId];
  session.scene.actorInteractionModes = { [remote.instanceId]: 'present' };
  assert.deepEqual(selectors.sceneCharacters(session), []);
});

test('structured dialogue resolves exact canonical actor identity without parsing prose', () => {
  const session = fixture();
  session.actorInstances.push({
    ...structuredClone(session.actorInstances[0]),
    instanceId: 'actor:generated:1234',
    templateId: 'npc:present',
    name: 'Canonical Courier'
  });
  session.scene.actorInstanceIds.push('actor:generated:1234');

  const predefined = selectors.dialogueSpeaker(session, {
    type: 'dialogue',
    speakerInstanceId: 'actor:present',
    speakerId: 'npc:wrong',
    delivery: 'quietly',
    text: 'P r e s e n t · : this spelling has no authority.'
  });
  assert.equal(predefined.name, 'Present');
  session.party.memberActorIds.push('actor:present');
  assert.equal(selectors.sceneCharacters(session).some(actor => actor.instanceId === 'actor:present'), false);
  assert.equal(selectors.dialogueSpeaker(session, { type: 'dialogue', speakerInstanceId: 'actor:present' }).name, 'Present');

  const generated = selectors.dialogueSpeaker(session, {
    type: 'dialogue',
    speakerInstanceId: 'actor:generated:1234',
    speakerId: 'local:model-proposal',
    text: 'Courier：provisional model formatting is irrelevant.'
  });
  assert.equal(generated.instanceId, 'actor:generated:1234');
  assert.equal(generated.name, 'Canonical Courier');
  assert.equal(selectors.dialogueSpeaker(session, { type: 'narration', speakerInstanceId: 'actor:present', text: 'Present crosses the room.' }), null);
});

test('compatibility façade sessions produce the same UI view contract without fixed legacy IDs', () => {
  const session = {
    format: 'tas-session', formatVersion: 1, id: 'legacy-session', gm: { revision: 2 }, turn: 7,
    world: { id: 'world:legacy', title: 'Legacy World', version: '1', hash: 'hash' },
    player: { id: 'custom-player', name: 'A'.repeat(120) }, scene: { characters: [] },
    currentLocation: { id: 'loc', areaId: 'area', areaName: 'A'.repeat(180), name: 'Long Place', summary: 'B'.repeat(1200), exits: [] },
    objective: { id: 'personal:custom', title: 'No fixed quest', currentStep: 'Choose freely', status: 'active' },
    narrative: { records: [] }
  };
  const view = selectors.view(session);
  assert.equal(view.id, 'legacy-session');
  assert.equal(view.area.id, 'area');
  assert.equal(view.activeQuest.id, 'personal:custom');
  assert.equal(selectors.currentQuestStep(view.activeQuest), 'Choose freely');
  assert.equal(view.turn, 7);
  assert.equal(view.settings.editable, false);
});

test('mortality selector projects zero Health as dying and keeps formal lifecycle read-only', () => {
  const character = {
    resources: [{ id: 'health', resourceRole: 'health', current: 0, max: 20 }],
    statuses: []
  };
  assert.equal(selectors.mortalityState(character), 'dying');
  assert.deepEqual(character.statuses, []);
});

test('formal dying status takes precedence over positive Health until the status is removed', () => {
  const character = {
    resources: [{ id: 'health', resourceRole: 'health', current: 12, max: 20 }],
    statuses: [{ id: 'dying', name: 'Dying' }]
  };
  assert.equal(selectors.mortalityState(character), 'dying');
  character.statuses = [];
  assert.equal(selectors.mortalityState(character), 'alive');
});

test('formal dead status and NPC presence stay dead even when Health is positive', () => {
  const player = {
    resources: [{ id: 'health', resourceRole: 'health', current: 20, max: 20 }],
    statuses: [{ id: 'dead', name: 'Still Standing' }]
  };
  assert.equal(selectors.mortalityState(player), 'dead');
  assert.equal(selectors.mortalityState({ resources: [{ resourceRole: 'health', current: 20, max: 20 }], statuses: [], presence: 'dead' }), 'dead');
  assert.equal(selectors.mortalityState({ resources: [{ resourceRole: 'health', current: 20, max: 20 }], statuses: [], presence: 'destroyed' }), 'dead');
});

test('status display names and localized strings have no mortality authority', () => {
  assert.equal(selectors.mortalityState({
    resources: [{ resourceRole: 'health', current: 20, max: 20 }],
    statuses: [{ id: 'fatigued', name: 'Dead' }]
  }), 'alive');
  assert.equal(selectors.mortalityState({
    resources: [{ resourceRole: 'health', current: 20, max: 20 }],
    statuses: [{ id: 'dead', name: 'Still Standing' }]
  }), 'dead');
  assert.equal(selectors.mortalityState({
    resources: [{ resourceRole: 'health', current: 20, max: 20 }],
    statuses: ['dead']
  }), 'alive');
});

test('missing, ambiguous, invalid, and negative Health authority project unknown', () => {
  assert.equal(selectors.mortalityState({ resources: [], statuses: [] }), 'unknown');
  assert.equal(selectors.mortalityState({ resources: [{ resourceRole: 'stamina', current: 3, max: 5 }], statuses: [] }), 'unknown');
  assert.equal(selectors.mortalityState({
    resources: [
      { resourceRole: 'health', current: 4, max: 20 },
      { resourceRole: 'health', current: 4, max: 20 }
    ],
    statuses: []
  }), 'unknown');
  assert.equal(selectors.mortalityState({ resources: [{ resourceRole: 'health', current: '0', max: 20 }], statuses: [] }), 'unknown');
  assert.equal(selectors.mortalityState({ resources: [{ resourceRole: 'health', current: -1, max: 20 }], statuses: [] }), 'unknown');
});

test('formal mortality precedence is dead, dying, then Health projection', () => {
  const character = {
    resources: [{ resourceRole: 'health', current: 20, max: 20 }],
    statuses: [{ id: 'dead' }, { id: 'dying' }]
  };
  assert.equal(selectors.mortalityState(character), 'dead');
  character.statuses = [{ id: 'dying' }];
  assert.equal(selectors.mortalityState(character), 'dying');
  character.statuses = [];
  assert.equal(selectors.mortalityState(character), 'alive');
});

test('preferred reading language swaps bilingual presentation without changing canonical prose', () => {
  const session = fixture();
  Object.assign(session.settings, { narrativeLanguage: 'en', subtitleLanguage: 'zh-CN',
    primaryDisplayLanguage: 'zh-CN', bilingualSubtitles: true });
  for (const type of ['narration', 'dialogue']) {
    const block = { type, text: 'The door opens.', subtitleText: '门开了。' };
    assert.deepEqual(selectors.narrativePresentation(session, block), {
      type, text: '门开了。', subtitleText: 'The door opens.', subtitleDisplayLanguage: 'en',
      originalText: 'The door opens.', sourceLanguage: 'en', translationLanguage: 'zh-CN'
    });
    assert.equal(block.text, 'The door opens.');
    session.settings.bilingualSubtitles = false;
    assert.equal(selectors.narrativePresentation(session, block).text, '门开了。');
    assert.equal(selectors.narrativePresentation(session, block).subtitleText, '');
    session.settings.bilingualSubtitles = true;
  }
  session.settings.primaryDisplayLanguage = 'en';
  assert.equal(selectors.narrativePresentation(session, { text: 'Original', subtitleText: '译文' }).text, 'Original');
  assert.equal(selectors.narrativePresentation(session, { text: 'Duplicate', subtitleText: 'Duplicate' }).subtitleText, '');
  delete session.settings.primaryDisplayLanguage;
  assert.equal(selectors.narrativePresentation(session, { text: 'Legacy', subtitleText: '旧译文' }).text, 'Legacy');
});

test('quest presentation exposes one current objective and completed journal without future steps', () => {
  const session = fixture();
  const quest = { status: 'active', currentStepId: 'now', steps: [
    { id: 'done', title: 'Completed step', status: 'completed' },
    { id: 'now', title: 'Current step', status: 'active' },
    { id: 'later', title: 'Secret step', status: 'locked' }
  ], mainObjective: 'Earn standing',
    data: { questStatement: 'Report three deeds.', questLocation: 'Start', questLocationId: 'loc:a',
      completionCondition: { query: 'PRIVATE MATCH INSTRUCTION' },
      outcome: { text: 'They succeeded.', sourceRefs: ['record:1'] },
      journal: { text: 'A short account.', sourceRefs: ['record:1'] } } };
  const before = JSON.stringify(quest);
  const content = selectors.questPresentation(session, quest);
  assert.equal(content.initialDescription, 'Report three deeds.');
  assert.equal(content.currentObjective, 'Current step');
  assert.deepEqual(content.objectives, [{ text: 'Current step', status: 'active' }]);
  assert.equal(content.journal, null);
  assert.equal(JSON.stringify(quest), before);
  assert.doesNotMatch(JSON.stringify(content), /PRIVATE|Secret step/);
  quest.status = 'completed';
  const completed = selectors.questPresentation(session, quest);
  assert.deepEqual(completed.objectives, []);
  assert.equal(completed.outcome.text, 'They succeeded.');
  assert.equal(completed.journal.text, 'A short account.');
  quest.status = 'active'; quest.steps = [];
  assert.deepEqual(selectors.questPresentation(session, quest).objectives,
    [{ kind: 'travel', destination: 'Start', destinationId: 'loc:a', status: 'active' }]);
});

test('mixed-language history selects each original and its own translation after switching twice', () => {
 const session = fixture();
 session.settings = { narrativeLanguage: 'zh-CN', primaryDisplayLanguage: 'zh-CN', subtitleLanguage: 'en', bilingualSubtitles: false };
 const old = { text: 'Old original', subtitleText: '旧译文', sourceLanguage: 'en', translationLanguage: 'zh-CN' };
 const recent = { text: '新的中文原文', sourceLanguage: 'zh-CN', translationLanguage: '' };
 assert.equal(selectors.narrativePresentation(session, old).text, '旧译文');
 assert.equal(selectors.narrativePresentation(session, recent).pendingTranslationLanguage, undefined);
 session.settings.narrativeLanguage = session.settings.primaryDisplayLanguage = 'en';
 assert.equal(selectors.narrativePresentation(session, old).text, 'Old original');
 const awaiting = selectors.narrativePresentation(session, recent);
 assert.equal(awaiting.originalText, '新的中文原文');
 assert.equal(awaiting.pendingTranslationLanguage, 'en');
 assert.equal(awaiting.sourceLanguage, 'zh-CN');
 assert.deepEqual(recent, { text: '新的中文原文', sourceLanguage: 'zh-CN', translationLanguage: '' });
});
