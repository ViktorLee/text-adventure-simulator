import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { getWorldSetup, getWorldStart } from '../scripts/library-manager.mjs';
import { buildSafeFallbackNarrative } from '../scripts/ai-bridge.mjs';
import { buildMessages, promptCompositionDiagnostics, scenarios } from '../scripts/ai-narrative-smoke.mjs';

const require = createRequire(import.meta.url);
const facade = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');
const contextBuilder = require('../src/runtime/context-builder.js');
const narrativePromptCompiler = require('../src/runtime/narrative-prompt-compiler.js');
const uiSelectors = require('../src/runtime/ui-selectors.js');
const stateReducer = require('../src/runtime/state-reducer.js');
const triggerRuntime = require('../src/runtime/trigger-runtime.js');

test('F19 production World Agency provider plan preserves exact owned means through final Narrator results', async () => {
  const { buildWorldAgencyMessages, normalizeWorldAgencyPlan } = await import('../scripts/ai-bridge.mjs');
  const actors = ['a', 'b'].map((suffix, index) => ({
    instanceId: `npc:${suffix}`, templateId: `template:${suffix}`, name: 'Twin', presence: 'present',
    locationId: 'location:home', areaId: 'area:home', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: `hp:${suffix}`, name: 'Health', resourceRole: 'health', current: 100, min: 0, max: 100 }],
    skills: [{ id: 'skill:attack', name: 'Attack', modifier: 30 }],
    abilities: [{ id: `ability:${suffix}`, name: 'Twin strike', damage: index ? 1000 : 1 }],
    statuses: [], relationships: {}, knowledge: []
  }));
  const live = baseSession({ actorInstances: actors, sceneIds: actors.map(actor => actor.instanceId) });
  live.scene.actorInteractionModes = { 'npc:a': 'present', 'npc:b': 'present' };
  live.player.resources[0].resourceRole = 'health';
  live.player.skills = [{ id: 'skill:attack', name: 'Attack', modifier: 30 }];
  live.player.abilities = [{ id: 'ability:player-only', name: 'Twin strike', damage: 1 }];
  const options = {
    action: 'Strike the first twin', transactionId: 'tx:f19-production', now: '2026-07-22T08:02:00Z',
    actionAssessmentRequired: true, deferWorldAgencyPlanning: true,
    agencyByAssessment: [[]], actionAssessment: {
      status: 'check-required', consequenceFamily: 'attack',
      normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'npc:a' },
      targetRefs: [{ id: 'npc:a', kind: 'actor' }], missingFacts: [], reason: 'Formal attack.',
      abilityRefs: [{ id: 'ability:player-only', kind: 'ability' }],
      checkSpec: { ruleId: 'attack', kind: 'attack', targetId: 'npc:a', skillId: 'skill:attack', difficulty: 10 }
    }
  };
  for (const suffix of ['a', 'b']) {
    const tx = gm.beginTurnV2(live, options, facade, {});
    const request = JSON.parse(buildWorldAgencyMessages(tx.worldAgencyPlanningRequest)[1].content);
    assert.deepEqual(request.npcCandidates.map(actor => actor.attackMeans), [
      [{ abilityRef: 'ability:a', name: 'Twin strike' }], [{ abilityRef: 'ability:b', name: 'Twin strike' }]
    ]);
    const plan = normalizeWorldAgencyPlan({ npcAction: {
      actorRef: `npc:${suffix}`, kind: 'attack', targetRefs: [{ id: 'player', kind: 'actor' }],
      abilityRef: `ability:${suffix}`, method: 'A plain description with no Ability name'
    } }).plan;
    gm.applyWorldAgencyPlanV2(tx, live, plan, {});
    const npcAttempt = tx.resolution.actionSet.attempts[1];
    assert.equal(npcAttempt.actorId, `npc:${suffix}`);
    assert.deepEqual(npcAttempt.assessment.abilityRefs, [{ id: `ability:${suffix}`, kind: 'ability' }]);
    const damage = npcAttempt.resolution.approvedOps.find(op => op.kind === 'combat.damage');
    assert.ok(damage, JSON.stringify({ checks: npcAttempt.resolution.checks, codes: tx.resolution.diagnostics.map(entry => entry.code) }));
    assert.equal(damage.sourceRef, `ability:${suffix}`);
    assert.equal(damage.amount, suffix === 'a' ? 2 : 5);
    const envelope = JSON.parse(buildMessages(tx.plan.narrativeBrief)[1].content);
    const results = envelope.resolvedResult.combat.combatResults;
    const runtimeResult = tx.plan.narrativeBrief.combat.combatResults[1];
    assert.equal(results.length, 2);
    assert.deepEqual(results[1].means, { abilityRef: `ability:${suffix}`, name: 'Twin strike' });
    assert.equal(results[1].harmOccurred, true);
    assert.equal(results[1].targetState, runtimeResult.formalDeath ? 'dead' : runtimeResult.enteredDying ? 'dying' : 'alive');
    assert.equal(results[1].appliedDamage, undefined);
    assert.equal(results[1].checkId, damage.checkId);
    assert.equal(results[1].attacker.ref, `npc:${suffix}`);
    assert.equal(results[1].target.ref, 'player');
  }
});

function baseSession({ actorInstances = [], sceneIds = [] } = {}) {
  return facade.createSessionV2({
    sessionId: 'session:production', timestamp: '2026-07-22T08:00:00Z', revision: 0,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player', name: 'Rael', archetypeId: 'archetype:seeker', archetypeName: 'Seeker', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, traits: [], attributes: [],
      resources: [{ id: 'hp', name: 'Health', current: 5, min: 0, max: 10 }], statuses: [], skills: [], abilities: [],
      inventory: [{ stackId: 'stack:potion', itemTemplateId: 'item:potion', name: 'Potion', quantity: 2, data: { legacyVariants: [{ effects: [{ kind: 'resource', name: 'Health', modifier: 5 }] }] } }]
    },
    actorInstances,
    locationState: { currentLocationId: 'location:home', currentAreaId: 'area:home', visitedAreaIds: ['area:home'], discoveredLocationIds: ['location:home'], sessionAreaOverlays: { 'area:home': { name: 'Home', locationName: 'Village', summary: 'A room.', exits: [] } } },
    scene: { areaId: 'area:home', actorInstanceIds: sceneIds, unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] },
    transactions: { lastTransactionId: null, appliedOpIds: [], auditRecords: [] }, migration: { fromVersion: null, warnings: [], conflicts: [] }
  });
}

function draftFor(transaction, {
  text = '事情已经发生。',
  enter = [],
  leave = [],
  majorEvent = null,
  actorProposals = undefined,
  afterScene = undefined,
  speakerId = '',
  characterActions = []
} = {}) {
  const blockId = 'block:1';
  const changed = [...enter, ...leave];
  return {
    turnPlan: { id: transaction.id }, renderedText: text,
    draft: {
      blocks: [speakerId
        ? { id: blockId, type: 'dialogue', speakerId, text }
        : { id: blockId, type: 'narration', characterActions, text }],
      ...(actorProposals ? { actorProposals: actorProposals.map(proposal => ({ participantKind: 'individual', ...proposal })) } : {}),
      ...(afterScene !== undefined ? { afterScene } : {}),
      sceneChanges: { enterCharacterIds: enter, leaveCharacterIds: leave, evidence: Object.fromEntries(changed.map(id => [id, [blockId]])) },
      majorEvent,
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, [blockId]]))
    }
  };
}

function freeOptions(action, now) {
  return {
    action,
    now,
    agencyByAssessment: [[]], actionAssessment: {
      status: 'allowed',
      consequenceFamily: 'narrative-only',
      normalizedIntent: { action: 'free-action', execution: 'execute' },
      targetRefs: [],
      requiredFacts: [],
      satisfiedFacts: [],
      missingFacts: [],
      authoritativeEvidence: [],
      allowedOutcomeScope: ['describe a non-mutating action'],
      forbiddenOutcomeClaims: ['unsubmitted state changes'],
      reason: 'The free action has no locally authorized state change.'
    }
  };
}

function mortalityStatus(resourceId, enteredTurn = 0, deathEligibleTurn = 1) {
  return {
    id: 'dying', name: 'Dying', source: 'rule',
    data: { healthResourceId: resourceId, enteredTurn, deathEligibleTurn, causedByOpId: 'damage:old' }
  };
}

function mortalityActor({ id, name, health = 0, statuses = [] }) {
  return {
    instanceId: id,
    templateId: `npc:${id.replace(/^actor:/u, '')}`,
    name,
    presence: 'present',
    locationId: 'location:home',
    areaId: 'area:home',
    hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: `health:${id}`, name: 'Health', resourceRole: 'health', current: health, min: -3, max: 10 }],
    statuses,
    relationships: {},
    knowledge: []
  };
}

function mortalitySession({ actors = [], playerHealth = 5, playerStatuses = [] } = {}) {
  const current = baseSession({ actorInstances: actors, sceneIds: actors.map(actor => actor.instanceId) });
  current.player.resources = [{ id: 'hp', name: 'Health', resourceRole: 'health', current: playerHealth, min: -3, max: 10 }];
  current.player.statuses = playerStatuses;
  return current;
}

function actorRef(transaction, stableId) {
  const ref = transaction.narratorActorRefs?.[stableId];
  assert.match(ref || '', /^actor@\d+$/u);
  return ref;
}

function movementRuntimeContext() {
  const locations = [{
    id: 'location:home',
    name: '河畔庄园',
    summary: '庄园沿河展开。',
    areaId: 'area:home',
    areas: [{
      id: 'area:home',
      name: '门厅',
      summary: '门厅里悬着一盏旧灯。',
      exits: [{ id: 'area:yard', name: '后院' }],
      sceneCharacters: []
    }, {
      id: 'area:yard',
      name: '后院',
      summary: '潮湿石板一直铺到河堤。',
      exits: [{ id: 'area:home', name: '门厅' }],
      sceneCharacters: []
    }]
  }, {
    id: 'location:city',
    name: '钟塔城',
    summary: '灰白城墙围着高耸钟塔。',
    areaId: 'area:square',
    areas: [{
      id: 'area:square',
      name: '钟塔广场',
      summary: '广场中央的日晷还留着雨水。',
      exits: [],
      sceneCharacters: []
    }]
  }];
  const locationByArea = {
    'area:home': 'location:home',
    'area:yard': 'location:home',
    'area:square': 'location:city'
  };
  return {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: { id: 'start', name: 'Arrival', description: 'The journey begins.', locations },
    locationCatalog: locations,
    locationByArea,
    resolverContext: {
      reachableAreaIds: ['area:yard'],
      reachableLocationIds: ['location:city'],
      locationCatalog: locations,
      locationByArea
    }
  };
}

test('browser entry loads the complete Runtime v2 dependency chain before the façade', () => {
  const html = fs.readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  const ordered = ['session-v2.js', 'migration-runtime.js', 'state-reducer.js', 'settlement-projector.js', 'story-start-compiler.js', 'rule-resolver.js', 'session-runtime.js', 'ai-task-registry.js', 'opening-quality-policy.js', 'narrative-prompt-compiler.js', 'gm-runtime.js'];
  const positions = ordered.map(name => html.indexOf(name));
  assert.equal(positions.every(position => position >= 0), true);
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
});

test('opening and ordinary briefs default to third-person with language-neutral soft length guidance', () => {
  const session = baseSession();
  const context = movementRuntimeContext();
  const opening = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:00:00Z' }, facade, context);
  const ordinary = gm.beginTurnV2(session, freeOptions('观察门厅', '2026-07-22T08:00:01Z'), facade, context);
  assert.equal(opening.plan.narrativeBrief.softValidation.perspective, 'third-person');
  assert.equal(ordinary.plan.narrativeBrief.softValidation.perspective, 'third-person');
  assert.match(opening.plan.narrativeBrief.targetCharacters, /Unicode characters/i);
  assert.match(ordinary.plan.narrativeBrief.targetCharacters, /Unicode characters/i);
  assert.doesNotMatch(opening.plan.narrativeBrief.targetCharacters, /中文字符/);
  assert.doesNotMatch(opening.plan.narrativeBrief.lengthUnit, /中文字符/);
});

test('production opening resolves Story Start quests from the hydrated world context', () => {
  const session = baseSession();
  const context = movementRuntimeContext();
  context.storyStart.initialQuestTemplateIds = ['quest-template:Road'];
  context.world.questTemplates = {
    'quest-template:Road': { title: 'Clear the road', steps: [{ id: 'step:one', title: 'Find the blockage' }] },
  };

  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:00:00Z' }, facade, context);
  const questOp = transaction.resolution.approvedOps.find(op => op.kind === 'quest.create');
  assert.equal(questOp.quest.templateId, 'quest-template:Road');
  assert.equal(questOp.quest.status, 'offered');
});

test('ordinary reading units are authoritative soft guidance while Turn 0 stays independent', () => {
  const context = movementRuntimeContext();
  const neutralSession = baseSession();
  const shortSession = baseSession();
  const longerSession = baseSession();
  const longSession = baseSession();
  shortSession.settings.readingUnitsOffset = -2;
  longerSession.settings.readingUnitsOffset = 3;
  longSession.settings.readingUnitsOffset = 4;

  const neutral = gm.beginTurnV2(neutralSession, freeOptions('观察门厅', '2026-07-22T08:00:01Z'), facade, context).plan.narrativeBrief;
  const short = gm.beginTurnV2(shortSession, freeOptions('观察门厅', '2026-07-22T08:00:02Z'), facade, context).plan.narrativeBrief;
  const longer = gm.beginTurnV2(longerSession, freeOptions('观察门厅', '2026-07-22T08:00:03Z'), facade, context).plan.narrativeBrief;
  const long = gm.beginTurnV2(longSession, freeOptions('观察门厅', '2026-07-22T08:00:03Z'), facade, context).plan.narrativeBrief;
  assert.deepEqual([
    short.softValidation.approximateNarrativeUnits,
    neutral.softValidation.approximateNarrativeUnits,
    longer.softValidation.approximateNarrativeUnits,
    long.softValidation.approximateNarrativeUnits
  ], [6, 8, 11, 12]);
  assert.deepEqual(neutral.softValidation.narrativeUnitsRange, { minimum: 6, maximum: 9 });
  assert.deepEqual([neutral.softValidation.minParagraphs, neutral.softValidation.maxParagraphs], [6, 9]);
  assert.match(short.softValidation.narrativeUnitsGuidance, /roughly 4–7 narrative units/i);
  assert.match(long.softValidation.narrativeUnitsGuidance, /roughly 10–13 narrative units/i);
  assert.equal(short.targetCharacters, '500–900 Unicode characters as flexible guidance');
  assert.equal(neutral.targetCharacters, '700–1100 Unicode characters as flexible guidance');
  assert.equal(longer.targetCharacters, '1000–1400 Unicode characters as flexible guidance');
  assert.equal(long.targetCharacters, '1100–1500 Unicode characters as flexible guidance');

  for (const [brief, characters, units] of [
    [short, '500–900 Unicode characters', '4–7 visible reading units'],
    [neutral, '700–1100 Unicode characters', '6–9 visible reading units'],
    [long, '1100–1500 Unicode characters', '10–13 visible reading units']
  ]) {
    assert.deepEqual(narrativePromptCompiler.compileNarratorPromptEnvelope(brief).outputSpec.presentationTarget, {
      targetCharacters: characters,
      targetNarrativeUnits: units,
      instruction: 'Complete a natural scene; exact counting is secondary.'
    });
  }

  const openingShort = gm.beginTurnV2(shortSession, { opening: true, now: '2026-07-22T08:00:04Z' }, facade, context).plan.narrativeBrief;
  const openingLong = gm.beginTurnV2(longSession, { opening: true, now: '2026-07-22T08:00:05Z' }, facade, context).plan.narrativeBrief;
  assert.equal(openingShort.targetCharacters, openingLong.targetCharacters);
  assert.equal(openingShort.lengthUnit, openingLong.lengthUnit);
  assert.deepEqual(openingShort.softValidation, openingLong.softValidation);
  assert.equal(openingShort.targetCharacters, '1600–2800 Unicode characters as flexible guidance');
  assert.deepEqual([openingShort.softValidation.minParagraphs, openingShort.softValidation.maxParagraphs], [14, 22]);
  assert.equal(openingShort.softValidation.openingQuality.characters, '1600–2800 Unicode characters');
  assert.equal(openingShort.softValidation.openingQuality.readableUnits, '14–22 visible reading units');
  assert.equal(Object.hasOwn(openingShort.softValidation, 'approximateNarrativeUnits'), false);
  assert.equal(Object.hasOwn(narrativePromptCompiler.compileNarratorPromptEnvelope(openingShort).outputSpec, 'presentationTarget'), false);
});

test('ordinary turns receive one authoritative-scene continuity capsule with bounded response guidance', () => {
  const actor = {
    instanceId: 'actor:guide', templateId: 'npc:guide', name: '门厅管家',
    role: '管家', summary: '他守着通往后院的门。', presence: 'present',
    locationId: 'location:home', areaId: 'area:home', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [], statuses: [], relationships: { player: 1 }, knowledge: []
  };
  const session = baseSession({ actorInstances: [actor], sceneIds: [actor.instanceId] });
  session.narrative.records.push({
    id: 'record:1', turn: 1, kind: 'turn', action: '询问后院的情况',
    text: '门厅管家扶着门框，话音刚落，雨水正从门檐滴到石阶上。',
    blocks: [{ id: 'block:old', type: 'dialogue', speakerId: actor.instanceId, text: '石板很滑。' }],
    createdAt: '2026-07-22T08:00:00Z'
  });
  const originalActor = structuredClone(session.actorInstances[0]);
  const transaction = gm.beginTurnV2(
    session,
    freeOptions('径直推开后院的门', '2026-07-22T08:01:00Z'),
    facade,
    movementRuntimeContext()
  );
  const brief = transaction.plan.narrativeBrief;
  assert.equal(brief.previousTail, 'Use softNarrativeContinuity as the single recent-scene prose capsule.');
  assert.deepEqual(brief.continuity, []);
  assert.deepEqual(brief.memoryContext.recentNarrative, []);
  assert.equal(brief.softNarrativeContinuity.lastRelevantSceneTail, session.narrative.records[0].text);
  assert.equal(brief.softNarrativeContinuity.previousPlayerAction, '询问后院的情况');
  assert.equal(Object.hasOwn(brief.softNarrativeContinuity, 'currentLocation'), false);
  assert.equal(Object.hasOwn(brief.softNarrativeContinuity, 'currentSceneActors'), false);
  assert.deepEqual(brief.hardScene.location, {
    id: 'location:home',
    name: '河畔庄园'
  });
  assert.deepEqual(brief.hardScene.area, {
    id: 'area:home',
    name: '门厅',
    summary: '门厅里悬着一盏旧灯。'
  });
  assert.deepEqual(brief.hardScene.presentActors, [{
    actorRef: actorRef(transaction, actor.instanceId),
    name: actor.name
  }]);
  assert.match(brief.hardScene.authority, /Trusted ordinary-turn scene authority.*override soft narrative continuity/is);
  assert.match(brief.softNarrativeContinuity.authority, /Soft narrative continuity only.*never overrides hardScene/is);
  assert.match(brief.softNarrativeContinuity.instruction, /Continue the last visible physical or social beat.*execute the current player intent.*direct result or response.*actionable situation/is);
  assert.doesNotMatch(brief.softNarrativeContinuity.instruction, /Do not invent the player’s emotion/i);
  assert.match(brief.softNarrativeContinuity.instruction, /brief.*low-stakes.*momentary.*reversible player bodily or emotional reaction.*may be added only when.*improves the immediate scene/is);
  assert.match(brief.softNarrativeContinuity.instruction, /Do not establish an enduring player emotion.*motive.*belief.*promise.*preference.*relationship commitment.*future plan.*permanent farewell.*major decision/is);
  assert.equal(brief.requiredFacts.some(fact => /player.*reaction|player.*emotion/i.test(String(fact?.fact || fact))), false);
  assert.match(brief.softNarrativeContinuity.responseGuidance, /Actors authorized by hardScene and narratorActors.*Do not require every Actor.*does not create a permanent emotion or relationship change/is);
  const narratorPayload = JSON.parse(buildMessages(brief)[1].content);
  const narratorPayloadText = JSON.stringify(narratorPayload);
  assert.doesNotMatch(narratorPayloadText, /庄园沿河展开/u);
  const localizedActorRef = actorRef(transaction, actor.instanceId);
  assert.equal(narratorPayload.before.actors.some(entry => entry.ref === localizedActorRef), true);
  assert.equal(narratorPayload.authorityBoundary.actorRefs.includes(localizedActorRef), true);
  assert.equal(Object.hasOwn(narratorPayload, 'foregroundCharacters'), false);
  assert.equal(Object.hasOwn(narratorPayload, 'availableCharacters'), false);
  assert.equal(Object.hasOwn(narratorPayload, 'characterContexts'), false);
  assert.equal(Object.hasOwn(narratorPayload, 'narratorActors'), false);
  assert.equal(Object.hasOwn(narratorPayload, 'hardScene'), false);
  assert.equal(Object.hasOwn(narratorPayload, 'actionAssessment'), false);
  assert.equal(narratorPayloadText.includes(actor.instanceId), false);
  assert.equal(narratorPayloadText.includes(actor.templateId), false);
  const stagedDialogue = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: '后院的石板还湿着。',
    speakerId: actorRef(transaction, actor.instanceId),
    afterScene: [{ actorId: actorRef(transaction, actor.instanceId), interactionMode: 'present' }]
  }), facade, session);
  const dialogueBlock = stagedDialogue.nextSession.narrative.records.at(-1).blocks[0];
  const selectedActor = uiSelectors.dialogueSpeaker(stagedDialogue.nextSession, dialogueBlock);
  assert.equal(dialogueBlock.speakerInstanceId, actor.instanceId);
  assert.equal(uiSelectors.actorId(selectedActor), actor.instanceId);
  assert.equal(selectedActor.name, actor.name);
  assert.equal(stagedDialogue.renderedText, `${actor.name}说“后院的石板还湿着。”`);
  assert.deepEqual(session.actorInstances[0], originalActor);

  const emptySession = baseSession();
  emptySession.narrative.records.push({
    id: 'record:empty', turn: 1, kind: 'turn', action: '观察空房间',
    text: '空房间里只有窗帘被风吹动。', blocks: [{ id: 'block:empty', type: 'narration', characterActions: [], text: '空房间里只有窗帘被风吹动。' }],
    createdAt: '2026-07-22T08:00:00Z'
  });
  const emptyBrief = gm.beginTurnV2(
    emptySession,
    freeOptions('敲一下桌面', '2026-07-22T08:01:01Z'),
    facade,
    movementRuntimeContext()
  ).plan.narrativeBrief;
  assert.deepEqual(emptyBrief.hardScene.presentActors, []);
  assert.match(emptyBrief.softNarrativeContinuity.responseGuidance, /environment or an already-authoritative crowd.*Do not invent an NPC/is);
});

test('V2 MOVE and TRAVEL briefs use resolver intent plus bounded authoritative before/after context', () => {
  const context = movementRuntimeContext();
  const guide = {
    instanceId: 'actor:guide',
    templateId: 'npc:guide',
    name: '门厅管家',
    role: '管家',
    summary: '他守着通往后院的门。',
    presence: 'present',
    locationId: 'location:home',
    areaId: 'area:home',
    hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [],
    statuses: [],
    relationships: {},
    knowledge: []
  };
  const yardKeeper = {
    ...structuredClone(guide),
    instanceId: 'actor:yard-keeper',
    templateId: 'npc:yard-keeper',
    name: '后院园丁',
    role: '园丁',
    summary: '她正在后院收拢沾雨的工具。',
    areaId: 'area:yard'
  };
  const runner = {
    ...structuredClone(guide),
    instanceId: 'actor:runner',
    templateId: 'npc:runner',
    name: '传令员',
    role: '传令员',
    summary: '他正准备从门厅赶去后院。'
  };
  const moveSession = baseSession({
    actorInstances: [guide, yardKeeper, runner],
    sceneIds: [guide.instanceId]
  });
  moveSession.narrative.records.push({
    id: 'record:2',
    turn: 2,
    kind: 'turn',
    action: '询问后院的情况',
    text: '门厅管家扶着门框，正向莱尔解释后院通往河堤的小路。',
    blocks: [{
      id: 'dialogue:guide',
      type: 'dialogue',
      speakerId: guide.instanceId,
      text: '沿着湿石板一直走就是河堤。'
    }],
    createdAt: '2026-07-22T08:09:00Z'
  });
  const move = gm.beginTurnV2(moveSession, {
    action: '前往后院',
    travelTargetId: 'area:yard',
    now: '2026-07-22T08:10:00Z'
  }, facade, context);
  move.resolution.approvedOps.push({
    opId: `${move.id}:actor-move:runner`,
    kind: 'actor.move',
    source: 'rule',
    reason: 'A fixture-authorized actor movement reaches the resolved destination.',
    evidenceRefs: ['fixture:runner-move'],
    actorInstanceId: runner.instanceId,
    locationId: 'location:home',
    areaId: 'area:yard',
    presence: 'present'
  });
  assert.equal(move.resolution.intent.kind, 'move');
  assert.equal(move.plan.kind, 'move');
  assert.equal(move.plan.intent.kind, 'move');
  assert.equal(move.plan.narrativeBrief.scene.mode, 'move');
  assert.equal(move.plan.narrativeBrief.movementContext.kind, 'move');
  assert.equal(move.plan.narrativeBrief.movementContext.before.locationId, 'location:home');
  assert.equal(move.plan.narrativeBrief.movementContext.before.areaId, 'area:home');
  assert.equal(move.plan.narrativeBrief.movementContext.before.areaName, '门厅');
  assert.equal(move.plan.narrativeBrief.movementContext.after.locationId, 'location:home');
  assert.equal(move.plan.narrativeBrief.movementContext.after.areaId, 'area:yard');
  assert.equal(move.plan.narrativeBrief.movementContext.after.areaName, '后院');
  assert.equal(move.plan.narrativeBrief.movementContext.after.areaSummary, '潮湿石板一直铺到河堤。');
  assert.equal(move.plan.narrativeBrief.movementContext.approvedOp.kind, 'player.move');
  assert.deepEqual(move.plan.narrativeBrief.movementContext.semanticOrder, [
    'Before: current Location, Area, scene Actors, and the last visible interaction.',
    'Player Intent: the submitted MOVE or TRAVEL choice.',
    'Resolved Result: only the approved player.move and fixedResolution.',
    'After: the supplied destination Location and Area, plus actorStatesAfter for every prior scene Actor.'
  ]);
  assert.equal(
    move.plan.narrativeBrief.movementContext.softContinuity.lastRelevantSceneTail,
    '门厅管家扶着门框，正向莱尔解释后院通往河堤的小路。'
  );
  assert.equal(move.plan.narrativeBrief.movementContext.softContinuity.previousPlayerAction, '询问后院的情况');
  assert.equal(Object.hasOwn(move.plan.narrativeBrief.movementContext.softContinuity, 'currentInteractionActorIds'), false);
  assert.match(move.plan.narrativeBrief.movementContext.softContinuity.authority, /Soft narrative continuity only/);
  assert.match(move.plan.narrativeBrief.movementContext.softContinuity.instruction, /momentary.*reversible player bodily or emotional reaction.*may be added only when/is);
  assert.match(move.plan.narrativeBrief.movementContext.softContinuity.instruction, /enduring player emotion.*motive.*belief.*promise.*preference.*relationship commitment.*future plan.*permanent farewell.*major decision/is);
  assert.match(move.plan.narrativeBrief.movementContext.departureGuidance, /social departure beat.*one or more relevant.*Do not force every Actor.*relationship change.*emotion/i);
  assert.match(move.plan.narrativeBrief.movementContext.guidance.join(' '), /social departure beat.*brief supported transition.*arrival/i);
  assert.match(move.plan.narrativeBrief.movementContext.qualityBoundary, /warning at most.*never authorize repair, fallback/i);
  assert.equal(move.plan.narrativeBrief.previousTail, 'Use movementContext.softContinuity as the single recent-scene narrative capsule.');
  assert.equal(Object.hasOwn(move.plan.narrativeBrief, 'softNarrativeContinuity'), false);
  assert.deepEqual(move.plan.narrativeBrief.continuity, []);
  assert.deepEqual(move.plan.narrativeBrief.memoryContext.recentNarrative, []);
  assert.deepEqual(move.plan.narrativeBrief.movementContext.currentSceneActorsBefore, [{
    actorRef: actorRef(move, 'actor:guide'),
    name: '门厅管家',
    role: '管家',
    summary: '他守着通往后院的门。',
    interactionMode: 'present',
    hardLocation: {
      locationId: 'location:home',
      areaId: 'area:home',
      presence: 'present'
    }
  }]);
  assert.deepEqual(move.plan.narrativeBrief.movementContext.actorStatesAfter, [{
    actorRef: actorRef(move, 'actor:guide'),
    name: '门厅管家',
    moved: false,
    travelsWithPlayer: false,
    hardLocation: {
      locationId: 'location:home',
      areaId: 'area:home',
      presence: 'present'
    }
  }]);
  assert.match(move.plan.narrativeBrief.movementContext.actorMovementBoundary, /only when.*actor\.move.*moved:false.*does not accompany/is);

  const moveCommitted = gm.stageTurnV2(move, draftFor(move, { text: '莱尔离开门厅，穿过短廊来到后院。' }), facade, moveSession);
  assert.equal(moveCommitted.nextSession.locationState.currentLocationId, 'location:home');
  assert.equal(moveCommitted.nextSession.locationState.currentAreaId, 'area:yard');
  assert.deepEqual(moveCommitted.nextSession.scene.actorInstanceIds, [yardKeeper.instanceId, runner.instanceId]);
  assert.equal(moveCommitted.nextSession.scene.actorInstanceIds.includes(guide.instanceId), false);
  assert.equal(moveCommitted.appliedOps.at(-1).kind, 'scene.set');
  assert.ok(moveCommitted.appliedOps.findIndex(op => op.kind === 'actor.move')
    < moveCommitted.appliedOps.findIndex(op => op.kind === 'player.move'));
  assert.ok(moveCommitted.appliedOps.findIndex(op => op.kind === 'player.move')
    < moveCommitted.appliedOps.findIndex(op => op.kind === 'scene.set'));
  const reloadedMove = JSON.parse(JSON.stringify(moveCommitted.nextSession));
  assert.equal(facade.validateSessionV2(reloadedMove).ok, true);
  assert.deepEqual(reloadedMove.scene.actorInstanceIds, [yardKeeper.instanceId, runner.instanceId]);
  assert.equal(moveCommitted.nextSession.canon.events.some(event => event.kind === 'location-visit'), false);
  assert.deepEqual(moveCommitted.nextSession.player.inventory, moveSession.player.inventory);
  assert.equal(
    moveCommitted.nextSession.transactions.auditRecords.at(-1).ops
      .every(op => ['actor.move', 'player.move', 'scene.set'].includes(op.kind)),
    true
  );

  const travelSession = baseSession();
  travelSession.canon.events.push({
    id: 'location-visit:initial',
    kind: 'location-visit',
    turn: 0,
    sequence: 1,
    stopIndex: 1,
    locationId: 'location:home',
    arrivalAreaId: 'area:home',
    previousLocationId: null,
    visitType: 'start',
    firstVisit: true,
    createdAt: '2026-07-22T08:00:00Z',
    sourceOpId: null,
    historyIncomplete: false
  });
  const travel = gm.beginTurnV2(travelSession, {
    action: '前往钟塔城',
    travelTargetId: 'location:city',
    now: '2026-07-22T08:11:00Z'
  }, facade, context);
  assert.equal(travel.resolution.intent.kind, 'travel');
  assert.equal(travel.plan.kind, 'travel');
  assert.equal(travel.plan.narrativeBrief.scene.mode, 'travel');
  assert.equal(travel.plan.narrativeBrief.movementContext.before.locationName, '河畔庄园');
  assert.equal(travel.plan.narrativeBrief.movementContext.after.locationId, 'location:city');
  assert.equal(travel.plan.narrativeBrief.movementContext.after.locationName, '钟塔城');
  assert.equal(travel.plan.narrativeBrief.movementContext.after.areaName, '钟塔广场');
  assert.match(travel.plan.narrativeBrief.movementContext.guidance.join(' '), /softContinuity.*leaving the current scene and Location.*journey or transition beat.*arrival/i);
  const travelCommitted = gm.stageTurnV2(travel, draftFor(travel, { text: '莱尔离开庄园，抵达钟塔城的广场。' }), facade, travelSession);
  const visits = travelCommitted.nextSession.canon.events.filter(event => event.kind === 'location-visit');
  assert.equal(visits.length, 2);
  assert.equal(visits.at(-1).locationId, 'location:city');
  assert.equal(visits.at(-1).visitType, 'arrival');
});

test('provider-failure movement fallback stays third-person and names only authoritative places', () => {
  const session = baseSession();
  const transaction = gm.beginTurnV2(session, {
    action: '前往后院',
    travelTargetId: 'area:yard',
    now: '2026-07-22T08:12:00Z'
  }, facade, movementRuntimeContext());
  const fallback = buildSafeFallbackNarrative(transaction.plan.narrativeBrief, 'fixture-provider-failure');
  assert.match(fallback.renderedText, /Rael/);
  assert.match(fallback.renderedText, /门厅/);
  assert.match(fallback.renderedText, /后院/);
  assert.match(fallback.renderedText, /潮湿石板一直铺到河堤/);
  assert.doesNotMatch(fallback.renderedText, /你|You\b/);
  assert.doesNotMatch(fallback.renderedText, /reward|danger|愤怒|讨厌/i);
});

test('ordinary Narrator majorEvent stays in prose and cannot create permanent Canon', () => {
  const context = { world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' }, storyStart: { id: 'start', name: 'Start', locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }] }] } };
  const session = baseSession();
  const ordinaryTx = gm.beginTurnV2(session, freeOptions('Look around', '2026-07-22T08:01:00Z'), facade, context);
  const ordinary = gm.stageTurnV2(ordinaryTx, draftFor(ordinaryTx), facade, session);
  assert.equal(ordinary.nextSession.canon.events.length, 0);
  assert.equal(ordinary.nextSession.narrative.records.length, 1);
  assert.deepEqual(ordinaryTx.resolution.semantics, { execution: 'resolved', handling: 'narrative-only', outcome: 'none' });
  assert.deepEqual(ordinaryTx.resolution.checks, []);
  assert.deepEqual(ordinaryTx.resolution.approvedOps, []);
  assert.equal(Object.hasOwn(ordinaryTx, 'actionAssessment'), true);
  const ordinaryAudit = ordinary.nextSession.transactions.auditRecords.at(-1);
  assert.equal(Object.hasOwn(ordinaryAudit, 'actionAssessment'), true);
  assert.equal(Object.hasOwn(ordinaryAudit, 'actionAdjudication'), true);
  const eventTx = gm.beginTurnV2(ordinary.nextSession, freeOptions('记录重大事件', '2026-07-22T08:02:00Z'), facade, context);
  const marked = gm.stageTurnV2(eventTx, draftFor(eventTx, { text: '村庄的命运已经改变。', majorEvent: { proposal: true, category: 'world', subtype: 'world-change', title: '村庄易主', details: '玩家的选择永久改变了村庄的统治。', relatedRefs: ['location:home'] } }), facade, ordinary.nextSession);
  assert.equal(marked.nextSession.canon.events.length, 0);
  assert.equal(marked.nextSession.narrative.records.at(-1).text, '村庄的命运已经改变。');
  assert.equal(marked.nextSession.narrative.records.at(-1).generationDiagnostics.authorityBlockedCodes.includes('major-event-proposal-blocked'), true);
  assert.equal(marked.nextSession.narrative.records.length, 2);
});

test('accepted V2 drafts bypass legacy staging while unaccepted drafts retain hard validation', () => {
  const session = baseSession();
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: { id: 'start', name: 'Start', locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }] }] }
  };
  const transaction = gm.beginTurnV2(session, freeOptions('Look around', '2026-07-22T08:01:30Z'), facade, context);
  const accepted = { ...draftFor(transaction, { text: 'Rael surveys the quiet room.' }), narrativeDraftAccepted: true };
  const v2OnlyFacade = {
    ...facade,
    recordNarrative() { throw new Error('legacy stageTurn must not run'); },
    sceneCharacterCandidates() { throw new Error('legacy scene staging must not run'); }
  };

  const staged = gm.stageTurnV2(transaction, accepted, v2OnlyFacade, session);
  assert.equal(staged.renderedText, 'Rael surveys the quiet room.');
  assert.equal(staged.nextSession.narrative.records.length, 1);
  assert.deepEqual(staged.resolution.approvedOps, []);
  assert.deepEqual(staged.settlements, []);

  const unsafeTransaction = gm.beginTurnV2(session, freeOptions('Look around', '2026-07-22T08:01:31Z'), facade, context);
  assert.throws(
    () => gm.stageTurnV2(unsafeTransaction, draftFor(unsafeTransaction, { text: 'Rael kills everyone in the room.' }), facade, session),
    /unapproved consequential player choice/i
  );
});

test('normal and opening turns materialize referenced actor proposals into stable scene actors', () => {
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: {
      id: 'start',
      name: 'Arrival',
      description: 'The journey begins.',
      locations: [{
        id: 'location:home',
        name: 'Village',
        areaId: 'area:home',
        areaName: 'Home',
        areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }]
      }]
    }
  };
  const proposal = {
    ref: 'local:newcomer',
    name: '米拉',
    role: '旅店信使',
    summary: '她把一封沾雨的信压在掌心。',
    speechGuidance: '说话简短，习惯先报时辰。',
    sceneParticipant: true
  };
  const cases = [
    {
      session: baseSession(),
      options: freeOptions('听她开口', '2026-07-22T08:05:00Z')
    },
    {
      session: baseSession(),
      options: { opening: true, now: '2026-07-22T08:06:00Z' }
    }
  ];
  for (const fixture of cases) {
    const transaction = gm.beginTurnV2(fixture.session, fixture.options, facade, context);
    const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
      text: '钟声刚过。给你的信。',
      actorProposals: [proposal],
      speakerId: proposal.ref
    }), facade, fixture.session);
    assert.equal(staged.nextSession.actorInstances.length, 1);
    const actor = staged.nextSession.actorInstances[0];
    assert.match(actor.instanceId, /^actor:generated:[0-9a-f]{16}$/);
    assert.match(actor.templateId, /^npc:generated:[0-9a-f]{16}$/);
    assert.equal(actor.name, '米拉');
    assert.equal(actor.role, '旅店信使');
    assert.equal(actor.summary, '她把一封沾雨的信压在掌心。');
    assert.equal(actor.speechGuidance, '说话简短，习惯先报时辰。');
    assert.deepEqual(actor.hardFacts, []);
    assert.deepEqual(actor.capabilities, { canMove: null, canSpeak: null, canRespond: null });
    assert.equal(staged.nextSession.scene.actorInstanceIds.includes(actor.instanceId), true);
    const dialogueBlock = staged.nextSession.narrative.records.at(-1).blocks[0];
    assert.equal(dialogueBlock.speakerInstanceId, actor.instanceId);
    assert.equal(uiSelectors.dialogueSpeaker(staged.nextSession, dialogueBlock).instanceId, actor.instanceId);
    assert.equal(uiSelectors.dialogueSpeaker(staged.nextSession, dialogueBlock).name, '米拉');
    assert.equal(staged.renderedText, '米拉说“钟声刚过。给你的信。”');
    assert.equal(staged.nextSession.narrative.records.at(-1).text, staged.renderedText);
    assert.doesNotMatch(staged.renderedText, /undefined|local:newcomer|actor:generated:/u);
    if (fixture.options.opening) {
      const event = staged.nextSession.canon.events[0];
      const record = staged.nextSession.narrative.records.at(-1);
      assert.notEqual(event.details, staged.renderedText);
      assert.deepEqual(event.narrativeRecordIds, [record.id]);
    }
    const appliedKinds = staged.nextSession.transactions.auditRecords.at(-1).ops.map(op => op.kind);
    assert.ok(appliedKinds.indexOf('actor.spawn') >= 0);
    assert.ok(appliedKinds.indexOf('actor.spawn') < appliedKinds.lastIndexOf('scene.set'));

    const reloaded = JSON.parse(JSON.stringify(staged.nextSession));
    assert.equal(facade.validateSessionV2(reloaded).ok, true);
    const nextContext = contextBuilder.buildNarrativeContext({ session: reloaded, action: '询问信的来历' });
    assert.equal(nextContext.characters.some(character => character.instanceId === actor.instanceId), true);
    const adjudicationRequest = gm.buildActionAdjudicationRequestV2(reloaded, {
      action: 'Attack Mira',
      transactionId: `${transaction.id}:next`
    }, {
      resolverContext: {
        presentActorInstanceIds: [actor.instanceId],
        intentCatalog: [{ kind: 'attack', targetId: actor.instanceId, phrases: ['Attack Mira'] }]
      }
    });
    const actorRef = Object.entries(adjudicationRequest.bindingRefs)
      .find(([, binding]) => binding.id === actor.instanceId && binding.kind === 'actor')?.[0];
    assert.ok(actorRef);
    assert.ok(adjudicationRequest.authoritativeContext.entities
      .some(entity => entity.id === actorRef && entity.kind === 'actor'));
  }
});

test('a valid actor proposal materializes without characterActions or afterScene evidence', () => {
  const session = baseSession();
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: {
      id: 'start',
      name: 'Arrival',
      locations: [{
        id: 'location:home',
        name: 'Village',
        areaId: 'area:home',
        areaName: 'Home',
        areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }]
      }]
    }
  };
  const transaction = gm.beginTurnV2(session, freeOptions('看向门边', '2026-07-22T08:06:30Z'), facade, context);
  const proposal = {
    ref: 'local:doorkeeper',
    name: '门房',
    role: '守门人',
    sceneParticipant: true
  };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: '门房从门后走出来，朝访客点头。',
    actorProposals: [proposal],
    characterActions: [{ characterId: proposal.ref, kind: 'respond' }]
  }), facade, session);
  const actor = staged.nextSession.actorInstances[0];
  const block = staged.nextSession.narrative.records.at(-1).blocks[0];
  assert.match(actor.instanceId, /^actor:generated:[0-9a-f]{16}$/);
  assert.equal(Object.hasOwn(block, 'characterActions'), false);
  assert.equal(staged.nextSession.scene.actorInstanceIds.includes(actor.instanceId), true);
});

test('Turn 0 empty scene can materialize a proposed participant without pre-authorized entries', () => {
  const session = baseSession();
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: {
      id: 'start',
      name: 'Arrival',
      locations: [{
        id: 'location:home',
        name: 'Village',
        areaId: 'area:home',
        areaName: 'Home',
        areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }]
      }]
    }
  };
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:07:00Z' }, facade, context);
  assert.deepEqual(transaction.plan.scenePolicy.currentCharacterIds, []);
  assert.deepEqual(transaction.plan.scenePolicy.allowedEnterCharacterIds, []);
  const proposal = { ref: 'proposal@1', name: 'Mara', role: '村民代表', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: '“这里不能久留。”',
    actorProposals: [proposal],
    speakerId: proposal.ref,
    afterScene: [{ actorId: proposal.ref, interactionMode: 'present' }]
  }), facade, session);
  const actor = staged.nextSession.actorInstances[0];
  assert.match(actor.instanceId, /^actor:generated:[0-9a-f]{16}$/);
  assert.match(actor.templateId, /^npc:generated:[0-9a-f]{16}$/);
  assert.equal(actor.presence, 'present');
  assert.equal(actor.locationId, 'location:home');
  assert.equal(actor.areaId, 'area:home');
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, [actor.instanceId]);
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, actor.instanceId);
  assert.equal(staged.appliedOps.some(op => op.kind === 'actor.spawn'), true);
  assert.equal(staged.appliedOps.some(op => op.kind === 'scene.set'), true);
});

test('Turn 0 materializes multiple descriptor-only participants with world Health and leaves background extras in prose', () => {
  const session = baseSession();
  const context = {
    world: {
      id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash',
      resourceSettings: {
        vitality: { name: 'Vitality', isHealth: true, initialValue: 11, maxValue: 17 }
      }
    },
    storyStart: {
      id: 'start',
      name: 'Arrival',
      locations: [{
        id: 'location:home',
        name: 'Village',
        areaId: 'area:home',
        areaName: 'Home',
        areas: [{
          id: 'area:home',
          name: 'Home',
          summary: 'A room.',
          exits: [],
          sceneCharacters: [{ id: 'background:crew', name: 'Distant crew' }]
        }]
      }]
    }
  };
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:07:30Z' }, facade, context);
  const lookout = { ref: 'local:lookout', name: 'Lookout', role: 'Deck lookout', sceneParticipant: true };
  const boarder = { ref: 'local:boarder', name: 'Boarder', role: 'Boarding raider', sceneParticipant: true };
  const result = draftFor(transaction, {
    text: 'The lookout points as the boarder reaches the rail.',
    actorProposals: [lookout, boarder],
    speakerId: lookout.ref
  });
  result.draft.blocks.push({
    id: 'block:2',
    type: 'narration',
    text: 'The boarder grips the rail while distant crew remain silhouettes.',
    characterActions: [{ characterId: boarder.ref, kind: 'respond' }]
  });

  const staged = gm.stageTurnV2(transaction, result, facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 2);
  assert.deepEqual(
    staged.nextSession.actorInstances
      .map(actor => ({ name: actor.name, role: actor.role }))
      .sort((left, right) => left.name.localeCompare(right.name)),
    [{ name: 'Boarder', role: 'Boarding raider' }, { name: 'Lookout', role: 'Deck lookout' }]
  );
  assert.deepEqual(
    staged.nextSession.actorInstances.map(actor => actor.resources),
    [
      [{ id: 'vitality', name: 'Vitality', current: 11, max: 17, min: 0, resourceRole: 'health' }],
      [{ id: 'vitality', name: 'Vitality', current: 11, max: 17, min: 0, resourceRole: 'health' }]
    ]
  );
  assert.deepEqual(
    [...staged.nextSession.scene.actorInstanceIds].sort(),
    staged.nextSession.actorInstances.map(actor => actor.instanceId).sort()
  );
  assert.equal(staged.nextSession.actorInstances.some(actor => actor.name === 'Distant crew'), false);
  assert.equal(Object.hasOwn(staged.nextSession.narrative.records.at(-1).blocks[1], 'characterActions'), false);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.spawn').length, 2);
});

test('same-role actionable raiders keep distinct ActorInstances while the background crowd stays prose-only', () => {
  const session = baseSession();
  const context = identityContext([]);
  context.world.resourceSettings = {
    vitality: { name: 'Vitality', isHealth: true, initialValue: 11, maxValue: 17 }
  };
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:07:30Z' }, facade, context);
  const raiders = ['a', 'b', 'c'].map(id => ({
    ref: `local:raider-${id}`,
    name: 'Feathered Fleet Boarder',
    role: 'Boarding raider',
    sceneParticipant: true
  }));
  const result = draftFor(transaction, {
    text: 'One boarder climbs aboard, another attacks, and a third blocks the door while many remain on the distant ship.',
    actorProposals: raiders,
    speakerId: raiders[0].ref
  });
  result.draft.blocks[0].characterActions = raiders.map((raider, index) => ({
    characterId: raider.ref,
    kind: index === 0 ? 'enter' : index === 1 ? 'attack' : 'block'
  }));
  const staged = gm.stageTurnV2(transaction, result, facade, session);
  const actors = staged.nextSession.actorInstances;
  assert.equal(actors.length, 3);
  assert.equal(new Set(actors.map(actor => actor.instanceId)).size, 3);
  assert.equal(actors.every(actor => actor.name === 'Feathered Fleet Boarder'), true);
  assert.equal(actors.every(actor => actor.resources.length === 1), true);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.spawn').length, 3);
  assert.equal(actors.some(actor => /distant ship/i.test(actor.name)), false);

  const nextTransaction = gm.beginTurnV2(staged.nextSession, freeOptions(
    'A fourth boarder enters and attacks.',
    '2026-07-22T08:07:31Z'
  ), facade, context);
  const newcomer = { ref: 'local:raider-d', name: 'Feathered Fleet Boarder', role: 'Boarding raider', sceneParticipant: true };
  const nextResult = draftFor(nextTransaction, {
    text: 'Another boarder vaults the rail and attacks.',
    actorProposals: [newcomer],
    speakerId: newcomer.ref
  });
  nextResult.draft.blocks[0].characterActions = [{ characterId: newcomer.ref, kind: 'attack' }];
  const nextStaged = gm.stageTurnV2(nextTransaction, nextResult, facade, staged.nextSession);
  assert.equal(nextStaged.nextSession.actorInstances.length, 4);
  assert.equal(new Set(nextStaged.nextSession.actorInstances.map(actor => actor.instanceId)).size, 4);
  assert.equal(nextStaged.appliedOps.filter(op => op.kind === 'actor.spawn').length, 1);
});

test('group-shaped actor proposal is authority-blocked while usable opening prose remains', () => {
  const session = baseSession();
  const context = identityContext([]);
  context.world.resourceSettings = {
    vitality: { name: 'Vitality', isHealth: true, initialValue: 11, maxValue: 17 }
  };
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:07:32Z' }, facade, context);
  const prose = 'Several raiders remain on the distant ship while the deck ropes strain in the wind.';
  const group = {
    ref: 'local:raider-group',
    name: 'Feathered Fleet Boarders',
    role: 'Boarding raiders',
    participantKind: 'group',
    sceneParticipant: true
  };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: prose,
    actorProposals: [group],
    speakerId: group.ref
  }), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 0);
  assert.equal(staged.appliedOps.some(op => op.kind === 'actor.spawn'), false);
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, []);
  assert.equal(staged.renderedText, prose);
  assert.ok(staged.nextSession.narrative.records.at(-1).generationDiagnostics.authorityBlockedCodes.includes('actor-proposal-blocked'));
});

test('explicit canonical template Health takes precedence over the world default', () => {
  const template = {
    id: 'npc:warden',
    entityId: 'npc:warden',
    templateId: 'npc:warden',
    name: 'Warden',
    role: 'Gate warden',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'template-health', name: 'Health', resourceRole: 'health', current: 3, max: 5, min: 0 }]
  };
  const session = baseSession();
  const context = identityContext([template]);
  context.world.resourceSettings = {
    vitality: { name: 'Vitality', isHealth: true, initialValue: 11, maxValue: 17 }
  };
  const transaction = gm.beginTurnV2(session, freeOptions('Ask the warden', '2026-07-22T08:07:31Z'), facade, context);
  const proposal = { ref: template.id, name: 'Warden', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: 'The gate is closed.', actorProposals: [proposal], speakerId: proposal.ref
  }), facade, session);
  assert.deepEqual(staged.nextSession.actorInstances[0].resources, template.resources);
  assert.equal(staged.nextSession.actorInstances[0].resources.some(resource => resource.id === 'vitality'), false);

  const unconfiguredTemplate = { ...template, id: 'npc:sentinel', entityId: 'npc:sentinel', templateId: 'npc:sentinel', name: 'Sentinel', resources: [] };
  const fallbackSession = baseSession();
  const fallbackContext = identityContext([unconfiguredTemplate]);
  fallbackContext.world.resourceSettings = context.world.resourceSettings;
  const fallbackTransaction = gm.beginTurnV2(fallbackSession, freeOptions('Ask the sentinel', '2026-07-22T08:07:33Z'), facade, fallbackContext);
  const fallback = gm.stageTurnV2(fallbackTransaction, draftFor(fallbackTransaction, {
    text: 'The path is clear.',
    actorProposals: [{ ref: 'local:sentinel', name: 'Sentinel', sceneParticipant: true }],
    speakerId: 'local:sentinel'
  }), facade, fallbackSession);
  assert.deepEqual(fallback.nextSession.actorInstances[0].resources, [
    { id: 'vitality', name: 'Vitality', current: 11, max: 17, min: 0, resourceRole: 'health' }
  ]);
});

test('ambiguous world Health remains unknown and carries a bounded authority diagnostic', () => {
  const session = baseSession();
  const context = identityContext([]);
  context.world.resourceSettings = {
    vitality: { name: 'Vitality', isHealth: true, initialValue: 11, maxValue: 17 },
    endurance: { name: 'Endurance', isHealth: true, initialValue: 9, maxValue: 12 }
  };
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:07:32Z' }, facade, context);
  assert.deepEqual(transaction.worldHealthAuthority, {
    resource: null,
    diagnosticCode: 'world-health-authority-ambiguous'
  });
  const proposal = { ref: 'local:visitor', name: 'Visitor', role: 'Witness', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: 'The visitor waits by the door.', actorProposals: [proposal], speakerId: proposal.ref
  }), facade, session);
  assert.deepEqual(staged.nextSession.actorInstances[0].resources, []);
  assert.equal(staged.nextSession.narrative.records.at(-1).generationDiagnostics?.authorityBlockedCodes
    ?.includes('world-health-authority-ambiguous') ?? false, true);
});

test('structured world actor references materialize one reusable authoritative ActorInstance', () => {
  const guide = {
    id: 'npc:guide', entityId: 'npc:guide', templateId: 'npc:guide',
    name: '伊芙', role: '村庄向导', summary: '她熟悉河岸与旧路。',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'hp', name: 'Health', current: 7, min: 0, max: 9 }],
    statuses: [{ id: 'status:alert', name: '警觉', source: 'world' }],
    knowledge: ['knows:old-road']
  };
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: {
      id: 'start',
      name: 'Arrival',
      locations: [{
        id: 'location:home',
        name: 'Village',
        areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [guide] }]
      }]
    }
  };
  const cases = [{ speakerId: guide.id, text: '旧路今天还能走。' }];
  for (const [index, draft] of cases.entries()) {
    const session = baseSession();
    const transaction = gm.beginTurnV2(
      session,
      freeOptions(index ? '看向河岸' : '询问旧路', `2026-07-22T08:08:0${index}Z`),
      facade,
      context
    );
    const guideRef = actorRef(transaction, guide.id);
    const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
      ...draft,
      speakerId: guideRef,
      enter: [guideRef]
    }), facade, session);
    assert.equal(staged.nextSession.actorInstances.length, 1);
    const actor = staged.nextSession.actorInstances[0];
    assert.equal(actor.templateId, guide.templateId);
    assert.equal(actor.name, guide.name);
    assert.equal(actor.role, guide.role);
    assert.deepEqual(actor.capabilities, guide.capabilities);
    assert.deepEqual(actor.resources, guide.resources);
    assert.deepEqual(actor.statuses, guide.statuses);
    assert.deepEqual(actor.knowledge, guide.knowledge);
    assert.equal(staged.nextSession.scene.actorInstanceIds.includes(actor.instanceId), true);
    const block = staged.nextSession.narrative.records.at(-1).blocks[0];
    assert.equal(block.speakerInstanceId, actor.instanceId);
    assert.equal(staged.renderedText, '伊芙说“旧路今天还能走。”');
    const reloaded = facade.normalizeSessionV2(JSON.parse(JSON.stringify(staged.nextSession)));
    const retry = gm.buildCommittedNarrativeRetryV2(reloaded);
    assert.equal(retry.actorBindings.find(binding => binding.ref === guideRef).actorInstanceId, actor.instanceId);
    const retried = gm.stageCommittedNarrativeRetryV2(reloaded, retry, { draft: { blocks: [{ id: 'retry-guide', type: 'dialogue', speakerId: guideRef, text: '沿旧路前行吧。' }] } });
    assert.equal(retried.draft.blocks[0].speakerId, actor.instanceId);
    assert.deepEqual(retried.nextSession.actorInstances, reloaded.actorInstances);

    const repeat = gm.beginTurnV2(
      staged.nextSession,
      freeOptions('继续听她说', `2026-07-22T08:09:0${index}Z`),
      facade,
      context
    );
    const repeated = gm.stageTurnV2(repeat, draftFor(repeat, {
      text: '她没有重复刚才的话。',
      speakerId: actorRef(repeat, actor.instanceId)
    }), facade, staged.nextSession);
    assert.equal(repeated.nextSession.actorInstances.length, 1);
    assert.equal(repeated.appliedOps.some(op => op.kind === 'actor.spawn'), false);
    assert.deepEqual(repeated.nextSession.actorInstances[0].resources, guide.resources);
  }
});

test('afterScene alone cannot materialize a silent authoritative Actor', () => {
  const guide = {
    id: 'npc:silent-guide', entityId: 'npc:silent-guide', templateId: 'npc:silent-guide',
    name: 'Silent Guide', role: 'guide', summary: 'Waits by the old door.'
  };
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: {
      id: 'start',
      name: 'Arrival',
      locations: [{
        id: 'location:home',
        name: 'Village',
        areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [guide] }]
      }]
    }
  };
  const session = baseSession();
  const transaction = gm.beginTurnV2(session, freeOptions('Wait', '2026-07-22T08:09:30Z'), facade, context);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: 'The old door settles in its frame.',
    afterScene: [{ actorId: actorRef(transaction, guide.id), interactionMode: 'present' }]
  }), facade, session);
  assert.deepEqual(staged.nextSession.actorInstances, []);
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, []);
  assert.equal(Object.hasOwn(staged.draft, 'afterScene'), false);
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].text, 'The old door settles in its frame.');
});

test('player.move reprojects formal present Actors and ignores Narrator reachable choreography', () => {
  const guide = {
    instanceId: 'actor:guide',
    templateId: 'npc:guide',
    name: '门厅管家',
    role: '管家',
    summary: '他守着通往后院的门。',
    presence: 'present',
    locationId: 'location:home',
    areaId: 'area:home',
    hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [],
    statuses: [],
    relationships: {},
    knowledge: []
  };
  const context = movementRuntimeContext();
  const session = baseSession({ actorInstances: [guide], sceneIds: [guide.instanceId] });
  const movement = gm.beginTurnV2(session, {
    action: '前往后院',
    travelTargetId: 'area:yard',
    now: '2026-07-22T08:09:40Z'
  }, facade, context);
  const staged = gm.stageTurnV2(movement, draftFor(movement, {
    text: '莱尔告别管家，沿短廊来到后院。',
    afterScene: [{ actorId: actorRef(movement, guide.instanceId), interactionMode: 'reachable' }]
  }), facade, session);
  const actor = staged.nextSession.actorInstances[0];
  assert.equal(actor.locationId, 'location:home');
  assert.equal(actor.areaId, 'area:home');
  assert.equal(actor.presence, 'present');
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, []);
  assert.deepEqual(staged.nextSession.scene.actorInteractionModes, {});
  assert.deepEqual(uiSelectors.sceneCharacters(staged.nextSession), []);

  const next = gm.beginTurnV2(
    staged.nextSession,
    freeOptions('询问管家是否听得见', '2026-07-22T08:09:41Z'),
    facade,
    context
  );
  assert.deepEqual(next.plan.narrativeBrief.hardScene.presentActors, []);
  assert.equal(next.plan.narrativeBrief.narratorActors.some(entry => entry.name === guide.name), false);

  const invalidMovement = gm.beginTurnV2(session, {
    action: '前往后院',
    travelTargetId: 'area:yard',
    now: '2026-07-22T08:09:42Z'
  }, facade, context);
  const invalid = gm.stageTurnV2(invalidMovement, draftFor(invalidMovement, {
    text: '莱尔来到后院，管家的声音留在门厅。',
    afterScene: [{ actorId: actorRef(invalidMovement, guide.instanceId), interactionMode: 'present' }]
  }), facade, session);
  assert.deepEqual(invalid.nextSession.scene.actorInstanceIds, []);
  assert.equal(Object.hasOwn(invalid.draft, 'afterScene'), false);
  assert.equal(invalid.renderedText, '莱尔来到后院，管家的声音留在门厅。');
});

test('world actor materialization reuses existing state and ignores prose-only names', () => {
  const existing = {
    instanceId: 'actor:guide:existing', templateId: 'npc:guide', name: '伊芙',
    role: '村庄向导', summary: '她已经在场.', presence: 'present',
    locationId: 'location:home', areaId: 'area:home', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'hp', name: 'Health', current: 3, min: 0, max: 9 }],
    statuses: [{ id: 'status:tired', name: '疲惫', source: 'world' }],
    relationships: { player: 2 },
    knowledge: ['knows:old-road'],
    controlledItems: {}
  };
  const guide = { id: 'npc:guide', entityId: 'npc:guide', templateId: 'npc:guide', name: '伊芙' };
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: {
      id: 'start',
      name: 'Arrival',
      locations: [{
        id: 'location:home',
        name: 'Village',
        areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [guide] }]
      }]
    }
  };
  const session = baseSession({ actorInstances: [existing], sceneIds: [existing.instanceId] });
  const transaction = gm.beginTurnV2(session, freeOptions('听伊芙说话', '2026-07-22T08:10:00Z'), facade, context);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: '别走河滩。',
    speakerId: guide.id,
    enter: [guide.id]
  }), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 1);
  assert.equal(staged.appliedOps.some(op => op.kind === 'actor.spawn'), false);
  assert.deepEqual(staged.nextSession.actorInstances[0], existing);

  const emptySession = baseSession();
  const proseOnly = gm.beginTurnV2(
    emptySession,
    freeOptions('想起伊芙的名字', '2026-07-22T08:11:00Z'),
    facade,
    context
  );
  const proseStaged = gm.stageTurnV2(proseOnly, draftFor(proseOnly, {
    text: '伊芙这个名字从记忆里一闪而过。'
  }), facade, emptySession);
  assert.equal(proseStaged.nextSession.actorInstances.length, 0);
  assert.equal(proseStaged.appliedOps.some(op => op.kind === 'actor.spawn'), false);

  const unknown = gm.beginTurnV2(
    emptySession,
    freeOptions('听陌生人说话', '2026-07-22T08:12:00Z'),
    facade,
    context
  );
  const unknownStaged = gm.stageTurnV2(unknown, draftFor(unknown, {
    text: '我从未被世界定义。',
    speakerId: 'actor@999',
    enter: ['actor@999']
  }), facade, emptySession);
  assert.equal(unknownStaged.nextSession.actorInstances.length, 0);
  assert.equal(unknownStaged.nextSession.narrative.records.at(-1).blocks[0].type, 'narration');
  assert.equal(unknownStaged.renderedText, '我从未被世界定义。');
  assert.equal(emptySession.actorInstances.length, 0);

  const genericContext = structuredClone(context);
  genericContext.storyStart.locations[0].areas[0].sceneCharacters = [{
    templateId: 'npc:generic-guard',
    name: '守卫模板'
  }];
  const generic = gm.beginTurnV2(
    emptySession,
    freeOptions('听守卫说话', '2026-07-22T08:13:00Z'),
    facade,
    genericContext
  );
  const genericStaged = gm.stageTurnV2(generic, draftFor(generic, {
    text: '这类模板没有单例身份契约。',
    speakerId: 'npc:generic-guard',
    enter: ['npc:generic-guard']
  }), facade, emptySession);
  assert.equal(genericStaged.nextSession.actorInstances.length, 0);
  assert.equal(genericStaged.nextSession.narrative.records.at(-1).blocks[0].type, 'narration');
});

test('a materialized generated actor remains available to the next movement-before context', () => {
  const session = baseSession();
  const context = movementRuntimeContext();
  const introduction = gm.beginTurnV2(session, freeOptions('听门边的人开口', '2026-07-22T08:06:40Z'), facade, context);
  const introduced = gm.stageTurnV2(introduction, draftFor(introduction, {
    text: '门房提醒莱尔，后院的石板刚淋过雨。',
    actorProposals: [{
      ref: 'local:doorkeeper',
      name: '门房',
      role: '守门人',
      summary: '他守在通往后院的门边。',
      sceneParticipant: true
    }],
    speakerId: 'local:doorkeeper'
  }), facade, session).nextSession;
  const actor = introduced.actorInstances[0];
  const movement = gm.beginTurnV2(introduced, {
    action: '前往后院',
    travelTargetId: 'area:yard',
    now: '2026-07-22T08:06:50Z'
  }, facade, context);
  assert.deepEqual(movement.plan.narrativeBrief.movementContext.currentSceneActorsBefore, [{
    actorRef: actorRef(movement, actor.instanceId),
    name: '门房',
    role: '守门人',
    summary: '他守在通往后院的门边。',
    interactionMode: 'present',
    hardLocation: {
      locationId: 'location:home',
      areaId: 'area:home',
      presence: 'present'
    }
  }]);
  assert.equal(Object.hasOwn(movement.plan.narrativeBrief.movementContext.softContinuity, 'currentInteractionActorIds'), false);
});

test('F09 same-name unbound proposal keeps existing ActorInstance and generates a new individual', () => {
  const existing = {
    instanceId: 'actor:existing',
    templateId: 'npc:existing',
    name: '米拉',
    role: '已有角色',
    summary: '已经存在于会话中的正式人物。',
    speechGuidance: '',
    presence: 'present',
    locationId: 'location:home',
    areaId: 'area:home',
    hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [],
    statuses: [],
    relationships: {},
    knowledge: []
  };
  const session = baseSession({ actorInstances: [existing], sceneIds: [existing.instanceId] });
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: {
      id: 'start',
      name: 'Arrival',
      locations: [{
        id: 'location:home',
        name: 'Village',
        areaId: 'area:home',
        areaName: 'Home',
        areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }]
      }]
    }
  };
  const transaction = gm.beginTurnV2(session, freeOptions('听她开口', '2026-07-22T08:07:00Z'), facade, context);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: '这封信迟到了。',
    actorProposals: [{
      ref: 'local:duplicate',
      name: '米拉',
      role: '另一个信使',
      sceneParticipant: true
    }],
    speakerId: 'local:duplicate'
  }), facade, session);
  assert.equal(staged.renderedText, '米拉说“这封信迟到了。”');
  assert.doesNotMatch(staged.renderedText, /undefined|local:duplicate|actor:generated:/u);
  const generated = staged.nextSession.actorInstances.filter(actor => actor.instanceId !== existing.instanceId);
  assert.equal(staged.nextSession.actorInstances.length, 2);
  assert.equal(existing.name, '米拉');
  assert.equal(generated.length, 1);
  assert.equal(generated[0].name, existing.name);
  assert.notEqual(generated[0].instanceId, existing.instanceId);
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, generated[0].instanceId);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.spawn').length, 1);
});

test('F09 staging keeps two same-name proposal refs as two generated Scene participants', () => {
  const existing = {
    instanceId: 'actor:existing-mira', templateId: 'npc:existing-mira', name: 'Mira', role: 'existing role',
    summary: 'Existing Mira.', presence: 'present', locationId: 'location:home', areaId: 'area:home',
    hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: []
  };
  const session = baseSession({ actorInstances: [existing], sceneIds: [existing.instanceId] });
  const context = identityContext([]);
  const transaction = gm.beginTurnV2(session, freeOptions('Meet the two Miras', '2026-08-20T08:14:10Z'), facade, context);
  const proposals = [
    { ref: 'local:mira-one', name: 'Mira', role: 'first individual', participantKind: 'individual', sceneParticipant: true },
    { ref: 'local:mira-two', name: 'Mira', role: 'second individual', participantKind: 'individual', sceneParticipant: true }
  ];
  const result = draftFor(transaction, { text: 'Mira greets Mira.', actorProposals: proposals, speakerId: proposals[0].ref });
  result.draft.blocks.push({ id: 'block:2', type: 'dialogue', speakerId: proposals[1].ref, text: 'Mira answers Mira.' });
  const staged = gm.stageTurnV2(transaction, result, facade, session);
  const actors = staged.nextSession.actorInstances;
  const generated = actors.filter(actor => actor.instanceId !== existing.instanceId);
  const blocks = staged.nextSession.narrative.records.at(-1).blocks;
  assert.equal(existing.instanceId, 'actor:existing-mira');
  assert.equal(actors.length, 3);
  assert.equal(generated.length, 2);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.spawn').length, 2);
  assert.equal(new Set(generated.map(actor => actor.instanceId)).size, 2);
  assert.deepEqual(generated.map(actor => actor.data.proposalRef).sort(), proposals.map(proposal => proposal.ref).sort());
  assert.deepEqual(blocks.map(block => block.speakerInstanceId), [generated.find(actor => actor.data.proposalRef === proposals[0].ref).instanceId, generated.find(actor => actor.data.proposalRef === proposals[1].ref).instanceId]);
  assert.equal(new Set(blocks.map(block => block.speakerInstanceId)).size, 2);
  assert.equal(blocks.every(block => block.speakerInstanceId !== existing.instanceId), true);
  assert.deepEqual(new Set(staged.nextSession.scene.actorInstanceIds), new Set(actors.map(actor => actor.instanceId)));
  assert.equal(identityDiagnostics(staged).some(code => /ambiguous|conflict/u.test(code)), false);
});

test('exact generated actor stable-ref collision remains blocked', () => {
  const existing = {
    instanceId: 'actor:existing-mira', templateId: 'npc:existing-mira', name: 'Mira', role: 'existing role',
    summary: 'Existing Mira.', presence: 'present', locationId: 'location:home', areaId: 'area:home',
    hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: []
  };
  const session = baseSession({ actorInstances: [existing], sceneIds: [existing.instanceId] });
  const transaction = gm.beginTurnV2(session, freeOptions('Reuse an occupied ref', '2026-08-20T08:14:10Z'), facade, identityContext([]));
  const proposal = { ref: existing.instanceId, name: 'A different Mira', participantKind: 'individual', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: 'The occupied ref is rejected.', actorProposals: [proposal], speakerId: proposal.ref
  }), facade, session);
  const block = staged.nextSession.narrative.records.at(-1).blocks[0];
  assert.equal(staged.nextSession.actorInstances.length, 1);
  assert.equal(staged.appliedOps.some(op => op.kind === 'actor.spawn'), false);
  assert.equal(block.type, 'narration');
  assert.ok(identityDiagnostics(staged).includes('generated-actor-identity-conflict'));
});

test('F09 unbound proposal with the Player name creates an independent Actor', () => {
  const session = baseSession();
  const transaction = gm.beginTurnV2(session, freeOptions('Meet Rael', '2026-08-20T08:14:11Z'), facade, identityContext([]));
  const proposal = { ref: 'local:rael-double', name: session.player.name, role: 'independent traveler', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: 'Another Rael steps into the room.', actorProposals: [proposal], speakerId: proposal.ref
  }), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 1);
  assert.equal(staged.nextSession.actorInstances[0].name, session.player.name);
  assert.notEqual(staged.nextSession.actorInstances[0].instanceId, session.player.id);
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, staged.nextSession.actorInstances[0].instanceId);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.spawn').length, 1);
});

function identityActor({ id = 'npc:healer', name = 'Healer', authoritativeAliases = [], ...overrides } = {}) {
  return {
    id,
    entityId: id,
    templateId: id,
    name,
    authoritativeAliases,
    role: 'official role',
    summary: 'official summary',
    speechGuidance: 'official guidance',
    hardFacts: ['official hard fact'],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [],
    statuses: [],
    relationships: {},
    knowledge: [],
    ...overrides
  };
}

function identityContext(actors, storyStart = {}) {
  return {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: {
      id: 'start:identity',
      name: 'Identity',
      locations: [{
        id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home',
        areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: actors }]
      }],
      ...storyStart
    }
  };
}

function identityInstance({ instanceId, presence = 'present', locationId = 'location:home', areaId = 'area:home', ...template } = {}) {
  const { id, entityId, authoritativeAliases, ...instance } = template;
  return { ...instance, instanceId, presence, locationId, areaId };
}

function identityDiagnostics(staged) {
  return staged.nextSession.narrative.records.at(-1).generationDiagnostics.authorityBlockedCodes;
}

test('F09 canonical normalized name does not grant existing authority', () => {
  const template = identityActor({ id: 'npc:full-guide', name: 'Ｆｕｌｌ Ｇｕｉｄｅ' });
  const session = baseSession();
  const transaction = gm.beginTurnV2(session, freeOptions('Ask the guide', '2026-07-22T08:14:00Z'), facade, identityContext([template]));
  const proposal = { ref: 'local:guide', name: 'full guide', role: 'untrusted role', summary: 'untrusted summary', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, { text: 'The remedy is ready.', actorProposals: [proposal], speakerId: proposal.ref }), facade, session);
  const actor = staged.nextSession.actorInstances[0];
  const block = staged.nextSession.narrative.records.at(-1).blocks[0];
  assert.equal(staged.nextSession.actorInstances.length, 1);
  assert.notEqual(actor.templateId, template.id);
  assert.equal(actor.name, proposal.name);
  assert.equal(actor.role, proposal.role);
  assert.equal(actor.summary, proposal.summary);
  assert.equal(block.speakerInstanceId, actor.instanceId);
  assert.match(actor.instanceId, /^actor:generated:/u);
  assert.match(actor.templateId, /^npc:generated:/u);

  const substringSession = baseSession();
  const substringTx = gm.beginTurnV2(substringSession, freeOptions('Ask the guide', '2026-07-22T08:14:00Z'), facade, identityContext([template]));
  const substringProposal = { ref: 'local:substring', name: 'Guide', sceneParticipant: true };
  const substring = gm.stageTurnV2(substringTx, draftFor(substringTx, { text: 'A stranger answers.', actorProposals: [substringProposal], speakerId: substringProposal.ref }), facade, substringSession);
  assert.notEqual(substring.nextSession.actorInstances[0].templateId, template.id);
  assert.match(substring.nextSession.actorInstances[0].templateId, /^npc:generated:/u);
});

test('F09 authoritative alias and display labels do not grant existing authority', () => {
  const template = identityActor({ authoritativeAliases: ['Medic'], summary: 'The word Surgeon appears only in prose.' });
  const session = baseSession();
  const proposal = { ref: 'local:medic', name: 'Medic', role: 'untrusted role', summary: 'Surgeon', gmSummary: 'Surgeon', sceneParticipant: true };
  const transaction = gm.beginTurnV2(session, freeOptions('Ask the medic', '2026-07-22T08:14:01Z'), facade, identityContext([template]));
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, { text: 'Use the clean bandage.', actorProposals: [proposal], speakerId: proposal.ref }), facade, session);
  const actor = staged.nextSession.actorInstances[0];
  assert.notEqual(actor.templateId, template.id);
  assert.equal(actor.name, proposal.name);
  assert.equal(actor.summary, proposal.summary);
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, actor.instanceId);

  const proseOnlySession = baseSession();
  const proseOnlyTx = gm.beginTurnV2(proseOnlySession, freeOptions('Ask the surgeon', '2026-07-22T08:14:01Z'), facade, identityContext([template]));
  const proseOnlyProposal = { ref: 'local:surgeon', name: 'Surgeon', sceneParticipant: true };
  const proseOnly = gm.stageTurnV2(proseOnlyTx, draftFor(proseOnlyTx, { text: 'The surgeon checks the lamp.', actorProposals: [proseOnlyProposal], speakerId: proseOnlyProposal.ref }), facade, proseOnlySession);
  assert.equal(proseOnly.nextSession.actorInstances.length, 1);
  assert.notEqual(proseOnly.nextSession.actorInstances[0].templateId, template.id);
  assert.match(proseOnly.nextSession.actorInstances[0].templateId, /^npc:generated:/u);
});

test('F09 same-name ambiguity does not block an unbound individual proposal', () => {
  const first = identityActor({ id: 'npc:first', name: 'Guide' });
  const second = identityActor({ id: 'npc:second', name: 'Courier', authoritativeAliases: ['Guide'] });
  const session = baseSession();
  const transaction = gm.beginTurnV2(session, freeOptions('Listen', '2026-07-22T08:14:02Z'), facade, identityContext([first, second]));
  const proposal = { ref: 'local:guide', name: 'Guide', role: 'untrusted', sceneParticipant: true };
  const result = draftFor(transaction, { text: 'A warning crosses the room.', actorProposals: [proposal], speakerId: proposal.ref, afterScene: [{ actorId: proposal.ref, interactionMode: 'present' }] });
  result.draft.blocks.push({ id: 'block:2', type: 'dialogue', speakerId: proposal.ref, text: 'The figure gestures toward the door.' });
  const staged = gm.stageTurnV2(transaction, result, facade, session);
  const blocks = staged.nextSession.narrative.records.at(-1).blocks;
  assert.equal(staged.nextSession.actorInstances.length, 1);
  const generated = staged.nextSession.actorInstances[0];
  assert.match(generated.instanceId, /^actor:generated:/u);
  assert.equal(blocks[0].speakerInstanceId, generated.instanceId);
  assert.equal(blocks[1].speakerInstanceId, generated.instanceId);
  assert.equal(staged.renderedText.includes('A warning crosses the room.'), true);
  assert.equal(staged.renderedText.includes('The figure gestures toward the door.'), true);
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, [generated.instanceId]);
  assert.equal(identityDiagnostics(staged).some(code => /ambiguous|conflict/u.test(code)), false);
});

test('F09 same-name remote Actor does not receive location authority from proposal text', () => {
  const template = identityActor();
  const remote = identityInstance({ ...identityActor(), instanceId: 'actor:healer', locationId: 'location:remote', areaId: 'area:remote' });
  const session = baseSession({ actorInstances: [remote], sceneIds: [] });
  const transaction = gm.beginTurnV2(session, freeOptions('Call for the healer', '2026-07-22T08:14:03Z'), facade, identityContext([template]));
  const proposal = { ref: 'local:healer', name: 'Healer', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, { text: 'The request carries through the hall.', actorProposals: [proposal], speakerId: proposal.ref, afterScene: [{ actorId: proposal.ref, interactionMode: 'present' }] }), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 2);
  const generated = staged.nextSession.actorInstances.find(actor => actor.instanceId !== remote.instanceId);
  assert.ok(generated);
  assert.equal(remote.areaId, 'area:remote');
  assert.equal(generated.areaId, 'area:home');
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, generated.instanceId);
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, [generated.instanceId]);
  assert.equal(identityDiagnostics(staged).some(code => /ambiguous|conflict/u.test(code)), false);
});

test('exact actor@N authority reuses the present ActorInstance without spawn', () => {
  const template = identityActor();
  const existing = identityInstance({ ...identityActor(), instanceId: 'actor:healer' });
  const session = baseSession({ actorInstances: [existing], sceneIds: [existing.instanceId] });
  const transaction = gm.beginTurnV2(session, freeOptions('Ask the healer', '2026-07-22T08:14:04Z'), facade, identityContext([template]));
  const proposal = { ref: actorRef(transaction, existing.instanceId), name: 'Healer', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, { text: 'The answer is brief.', actorProposals: [proposal], speakerId: proposal.ref }), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 1);
  assert.equal(staged.nextSession.actorInstances[0].instanceId, existing.instanceId);
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, existing.instanceId);
  assert.equal(staged.appliedOps.some(op => op.kind === 'actor.spawn'), false);
});

test('Story Start opening spawn is reused when a proposal names the required participant', () => {
  const template = identityActor({ id: 'npc:guide', name: 'Guide' });
  const session = baseSession();
  const context = identityContext([template], {
    participants: [{ actorTemplateId: template.id, presence: 'required', entryMode: 'already-present', sourceRefs: ['fixture:guide'] }],
    openingCharacters: [template],
    sceneCharacters: [template],
    beats: [{ id: 'beat:guide', kind: 'event', meaning: 'The guide arrives.' }]
  });
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:14:05Z' }, facade, context);
  const openingSpawn = transaction.plan.ruling.approvedOps.find(op => op.kind === 'actor.spawn');
  assert.ok(openingSpawn);
  const proposal = { ref: actorRef(transaction, openingSpawn.instance.instanceId), name: 'Guide', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, { text: 'Follow the lantern.', actorProposals: [proposal], speakerId: proposal.ref }), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 1);
  assert.equal(staged.nextSession.actorInstances[0].instanceId, openingSpawn.instance.instanceId);
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, openingSpawn.instance.instanceId);
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, [openingSpawn.instance.instanceId]);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.spawn' && op.instance.templateId === template.id).length, 1);
  assert.equal(new Set(staged.nextSession.scene.actorInstanceIds).size, staged.nextSession.scene.actorInstanceIds.length);
});

test('Story Start arrives-during-opening move is reused without a duplicate ActorInstance', () => {
  const template = identityActor({ id: 'npc:courier', name: 'Courier' });
  const remote = identityInstance({ ...identityActor({ id: template.id, name: template.name }), instanceId: 'actor:courier', locationId: 'location:remote', areaId: 'area:remote' });
  const session = baseSession({ actorInstances: [remote], sceneIds: [] });
  const context = identityContext([template], {
    participants: [{ actorTemplateId: template.id, presence: 'required', entryMode: 'arrives-during-opening', sourceRefs: ['fixture:courier'] }],
    openingCharacters: [template],
    sceneCharacters: [template],
    beats: [{ id: 'beat:courier', kind: 'event', meaning: 'The courier arrives.' }]
  });
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:14:06Z' }, facade, context);
  const openingMove = transaction.plan.ruling.approvedOps.find(op => op.kind === 'actor.move' && op.actorInstanceId === remote.instanceId);
  assert.ok(openingMove);
  const proposal = { ref: actorRef(transaction, remote.instanceId), name: 'Courier', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, { text: 'A sealed letter waits.', actorProposals: [proposal], speakerId: proposal.ref }), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 1);
  assert.equal(staged.nextSession.actorInstances[0].instanceId, remote.instanceId);
  assert.equal(staged.nextSession.actorInstances[0].areaId, 'area:home');
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, remote.instanceId);
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, [remote.instanceId]);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.spawn').length, 0);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.move' && op.actorInstanceId === remote.instanceId).length, 1);
});

test('generated actors use the resolver-approved post-movement destination', () => {
  const session = baseSession();
  session.locationState.sessionAreaOverlays['area:road'] = {
    name: 'Road',
    locationName: 'Crossroads',
    summary: 'A wet road.',
    exits: []
  };
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: {
      id: 'start',
      name: 'Arrival',
      locations: [{
        id: 'location:home',
        name: 'Village',
        areaId: 'area:home',
        areaName: 'Home',
        areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }]
      }]
    }
  };
  const transaction = gm.beginTurnV2(session, freeOptions('前往路口', '2026-07-22T08:08:00Z'), facade, context);
  transaction.resolution.approvedOps = [{
    opId: `${transaction.id}:move`,
    kind: 'player.move',
    source: 'rule',
    reason: 'Move to the resolved destination.',
    evidenceRefs: [],
    locationId: 'location:crossroads',
    areaId: 'area:road'
  }];
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: '路口往哪边走？',
    actorProposals: [{
      ref: 'local:traveler',
      name: '旅人',
      role: '问路者',
      sceneParticipant: true
    }],
    speakerId: 'local:traveler'
  }), facade, session);
  const actor = staged.nextSession.actorInstances[0];
  assert.equal(actor.locationId, 'location:crossroads');
  assert.equal(actor.areaId, 'area:road');
  assert.equal(staged.nextSession.locationState.currentAreaId, 'area:road');
  assert.equal(staged.nextSession.scene.areaId, 'area:road');
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, [actor.instanceId]);
});

test('movement catalog alone grants no entry while a structured actor proposal stages actor.spawn', () => {
  const session = baseSession();
  const context = movementRuntimeContext();
  const yardKeeper = {
    id: 'npc:yard-keeper',
    entityId: 'npc:yard-keeper',
    templateId: 'npc:yard-keeper',
    name: '后院园丁',
    role: '园丁',
    summary: '她正在收拢沾雨的工具。',
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: []
  };
  context.storyStart.locations[0].areas
    .find(area => area.id === 'area:yard').sceneCharacters = [yardKeeper];
  const transaction = gm.beginTurnV2(session, {
    action: '前往后院',
    travelTargetId: 'area:yard',
    now: '2026-07-22T08:09:00Z'
  }, facade, context);
  const yardKeeperRef = actorRef(transaction, yardKeeper.id);
  assert.ok(transaction.plan.narrativeBrief.narratorActors
    .some(character => character.id === yardKeeperRef && character.name === yardKeeper.name));
  assert.equal(transaction.plan.scenePolicy.allowedEnterCharacterIds.includes(yardKeeperRef), false);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: '石板很滑，慢些走。',
    speakerId: yardKeeperRef,
    enter: [yardKeeperRef]
  }), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 1);
  assert.equal(staged.nextSession.actorInstances[0].presence, 'present');
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, [staged.nextSession.actorInstances[0].instanceId]);
  assert.equal(staged.appliedOps.some(op => op.kind === 'actor.spawn'), true);
});

test('opening creates a deterministic adventure-start Major Event and ignores unapproved significance claims', () => {
  const session = baseSession();
  const context = { world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' }, storyStart: { id: 'start', name: 'Arrival', description: 'The journey begins.', locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }] }] } };
  const openingTx = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:00:00Z' }, facade, context);
  const longOpening = Array.from({ length: 24 }, (_, index) => `Opening scene passage ${index + 1} keeps the committed Turn 0 prose deliberately long for Journal regression coverage.`).join(' ');
  const openingResult = {
    ...draftFor(openingTx, { text: longOpening, majorEvent: { proposal: true, category: 'invalid', subtype: 'invalid', title: 'Model claim', details: 'Untrusted.' } }),
    narrativeGenerationOk: false,
    fallbackUsed: true,
    fallbackReason: 'fixture-hard-error',
    generationAttempts: [{
      kind: 'initial',
      requestedBackend: 'gemini',
      backend: 'gemini',
      errorCode: 'narrative-request-failed',
      result: { requestCompleted: false, parsed: false, structurallyValid: false, hardValidationPassed: false }
    }]
  };
  const opening = gm.stageTurnV2(openingTx, openingResult, facade, session);
  const event = opening.nextSession.canon.events[0];
  assert.equal(event.kind, 'major-event');
  assert.equal(event.category, 'adventure');
  assert.equal(event.subtype, 'adventure-start');
  assert.equal(event.turn, 0);
  assert.equal(event.sourceTransactionId, openingTx.id);
  assert.equal(event.title, 'Arrival');
  assert.equal(event.summary, '冒险已经开始。');
  assert.equal(event.authority, 'system');
  assert.equal(event.details, '开场已记录为系统事件。');
  const record = opening.nextSession.narrative.records.at(-1);
  assert.equal(record.text, opening.renderedText);
  assert.deepEqual(event.narrativeRecordIds, [record.id]);
  assert.notEqual(event.details, record.text);
  assert.ok(event.details.length < 200);
  assert.equal(event.details.includes(longOpening), false);
  assert.equal(opening.nextSession.narrative.records.at(-1).settlements.length, 1);
  assert.equal(opening.nextSession.narrative.records.at(-1).settlements[0].kind, 'location-confirmed');
  assert.equal(opening.nextSession.narrative.records.at(-1).settlements[0].heading, '开场位置已确认');
  assert.equal(opening.nextSession.narrative.records.at(-1).settlements[0].locationId, 'location:home');
  assert.equal(opening.nextSession.narrative.records.at(-1).settlements[0].areaId, 'area:home');
  const diagnostics = opening.nextSession.narrative.records.at(-1).generationDiagnostics;
  assert.equal(diagnostics.narrativeGenerationOk, false);
  assert.equal(diagnostics.fallbackUsed, true);
  assert.equal(diagnostics.fallbackReason, 'fixture-hard-error');
  assert.equal(diagnostics.requestedBackend, 'gemini');
  assert.equal(diagnostics.finalBackend, 'gemini');
  assert.ok(diagnostics.authorityBlockedCodes.includes('major-event-proposal-blocked'));
  assert.equal(diagnostics.attempts[0].requestedBackend, 'gemini');
  assert.equal(diagnostics.attempts[0].backend, 'gemini');
  assert.equal(Object.hasOwn(opening.nextSession.transactions.auditRecords[0], 'narrativeGenerationOk'), false);
});

test('Session v2 opening accepts unanswered dialogue and persists supplied generation diagnostics', () => {
  const session = baseSession();
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: {
      id: 'start',
      name: 'Arrival',
      locations: [{
        id: 'location:home',
        name: 'Village',
        areaId: 'area:home',
        areaName: 'Home',
        areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }]
      }]
    }
  };
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:00:00Z' }, facade, context);
  const playerLine = { id: 'player-line', type: 'dialogue', speakerId: 'player', text: 'What happens now?' };
  const result = blocks => ({
    turnPlan: { id: transaction.id },
    renderedText: blocks.map(block => block.text).join('\n'),
    draft: {
      blocks,
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, blocks.map(block => block.id)]))
    }
  });

  const unanswered = gm.stageTurnV2(transaction, result([playerLine]), facade, session);
  assert.equal(unanswered.draft.blocks[0].text, 'What happens now?');

  const staged = gm.stageTurnV2(transaction, {
    ...result([
      playerLine,
      {
        id: 'pressure',
        type: 'narration',
        characterActions: [],
        text: 'The guard slams the gate shut and blocks the only exit.'
      }
    ]),
    narrativeGenerationOk: true,
    repairTriggered: true,
    fallbackUsed: false,
    generationAttempts: [{
      kind: 'initial',
      requestedBackend: 'agent-platform',
      backend: 'agent-platform',
      model: 'fixture',
      finishReason: 'STOP',
      promptComposition: promptCompositionDiagnostics(scenarios.conversation),
      errorCode: 'opening-player-dialogue-unanswered',
      result: { requestCompleted: true, parsed: true, structurallyValid: true, hardValidationPassed: false }
    }, {
      kind: 'structural-repair',
      requestedBackend: 'agent-platform',
      backend: 'agent-platform',
      model: 'fixture',
      errorCode: null,
      result: { requestCompleted: true, parsed: true, structurallyValid: true, hardValidationPassed: true }
    }]
  }, facade, session);
  const diagnostics = staged.nextSession.narrative.records.at(-1).generationDiagnostics;
  assert.equal(diagnostics.repairTriggered, true);
  assert.equal(diagnostics.fallbackUsed, false);
  assert.equal(diagnostics.requestedBackend, 'agent-platform');
  assert.equal(diagnostics.finalBackend, 'agent-platform');
  assert.deepEqual(diagnostics.attempts.map(attempt => attempt.backend), ['agent-platform', 'agent-platform']);
  assert.equal(diagnostics.attempts[0].finishReason, 'STOP');
  assert.equal(Object.hasOwn(diagnostics.attempts[1], 'finishReason'), false);
  assert.equal(Number.isInteger(diagnostics.attempts[0].promptComposition.components.authority), true);
  assert.deepEqual(diagnostics.attempts.map(attempt => attempt.validationErrorCode), [
    'opening-player-dialogue-unanswered',
    null
  ]);
  assert.deepEqual(diagnostics.errorCodes, ['opening-player-dialogue-unanswered']);
  assert.equal(facade.validateSessionV2(JSON.parse(JSON.stringify(staged.nextSession))).ok, true);
});

test('English opening Major Event uses the Story Start title and English local fallback', () => {
  const session = baseSession();
  session.settings.narrativeLanguage = 'en';
  session.worldRef.narrativeLanguage = 'en';
  const context = { world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' }, storyStart: { id: 'start', name: 'Arrival', locations: [{ id: 'location:home', name: 'Village', areas: [{ id: 'area:home', name: 'Home' }] }] } };
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:00:00Z' }, facade, context);
  assert.equal(transaction.plan.narrativeBrief.languageContext.uiLanguage, 'zh-CN');
  assert.equal(transaction.plan.narrativeBrief.languageContext.outputLanguage, 'en');
  assert.deepEqual(transaction.plan.narrativeBrief.itemAuthority.inventory.map(item => item.stackId), ['stack:potion']);
  assert.deepEqual(transaction.plan.narrativeBrief.itemAuthority.equipment, []);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, { text: 'The room settles into silence.' }), facade, session);
  const event = staged.nextSession.canon.events[0];
  assert.equal(event.title, 'Arrival');
  assert.equal(event.summary, 'The adventure has begun.');
  assert.equal(event.details, 'The opening was recorded as a system event.');
  assert.notEqual(event.details, staged.renderedText);
  const reloaded = JSON.parse(JSON.stringify(staged.nextSession));
  const next = gm.beginTurnV2(reloaded, freeOptions('Look around', '2026-07-22T08:01:00Z'), facade, context);
  assert.equal(next.plan.narrativeBrief.languageContext.uiLanguage, 'zh-CN');
  assert.equal(next.plan.narrativeBrief.languageContext.outputLanguage, 'en');
});

test('committed equipment changes between visible turns are bridged into the next narrative brief', () => {
  const session = baseSession();
  const context = movementRuntimeContext();
  const first = gm.beginTurnV2(
    session,
    freeOptions('查看桌面', '2026-07-22T08:01:00Z'),
    facade,
    context
  );
  const narrated = gm.stageTurnV2(
    first,
    draftFor(first, { text: '莱尔看过桌面，屋里仍很安静。' }),
    facade,
    session
  ).nextSession;
  assert.equal(narrated.narrative.records.at(-1).sourceTransactionId, first.id);
  assert.equal(narrated.narrative.records.at(-1).stateRevision, narrated.revision);

  const equipped = stateReducer.applyStateOps(narrated, [{
    opId: 'op:ui:equip-potion',
    kind: 'equipment.equip',
    source: 'system',
    reason: 'The player equipped the carried item between narrative turns.',
    evidenceRefs: ['ui:equipment'],
    stackId: 'stack:potion',
    slotId: '随身物品',
    equippedAt: '2026-07-22T08:01:10Z'
  }], {
    transactionId: 'tx:ui:equip-potion',
    timestamp: '2026-07-22T08:01:10Z'
  });
  assert.equal(equipped.ok, true);

  const next = gm.beginTurnV2(
    equipped.session,
    freeOptions('走到门边', '2026-07-22T08:02:00Z'),
    facade,
    context
  );
  assert.deepEqual(next.plan.narrativeBrief.authoritativeChangesSinceLastNarrative.changes, [{
    transactionId: 'tx:ui:equip-potion',
    opId: 'op:ui:equip-potion',
    kind: 'equipment.equip',
    actorRef: next.plan.narrativeBrief.scenePolicy.playerId,
    stackId: 'stack:potion',
    itemTemplateId: 'item:potion',
    itemName: 'Potion',
    equipped: true,
    slotId: '随身物品'
  }]);
  assert.match(next.plan.narrativeBrief.authoritativeChangesSinceLastNarrative.instruction, /Bridge relevant visible changes naturally/i);
});

test('historical resource audit changes retain identity without inferred arithmetic or direction', () => {
  const session = baseSession();
  const context = movementRuntimeContext();
  const first = gm.beginTurnV2(session, freeOptions('查看桌面', '2026-07-22T08:01:00Z'), facade, context);
  const narrated = gm.stageTurnV2(first, draftFor(first, { text: '莱尔看过桌面。' }), facade, session).nextSession;
  narrated.player.resources[0].current = 10;
  narrated.transactions.auditRecords.push(
    { transactionId: 'tx:history:max', timestamp: '2026-07-22T08:01:10Z', ops: [{ opId: 'op:history:max', kind: 'resource.adjust', actorId: 'player', resourceId: 'hp', delta: 5 }] },
    { transactionId: 'tx:history:loss', timestamp: '2026-07-22T08:01:20Z', ops: [{ opId: 'op:history:loss', kind: 'resource.adjust', actorId: 'player', resourceId: 'hp', delta: -2 }] }
  );

  const next = gm.beginTurnV2(narrated, freeOptions('走到门边', '2026-07-22T08:02:00Z'), facade, context);
  const historical = next.plan.narrativeBrief.authoritativeChangesSinceLastNarrative.changes;
  assert.deepEqual(historical.map(change => ({ kind: change.kind, actorRef: change.actorRef, resourceId: change.resourceId, resourceName: change.resourceName })), [
    { kind: 'resource.adjust', actorRef: next.plan.narrativeBrief.scenePolicy.playerId, resourceId: 'hp', resourceName: 'Health' },
    { kind: 'resource.adjust', actorRef: next.plan.narrativeBrief.scenePolicy.playerId, resourceId: 'hp', resourceName: 'Health' }
  ]);
  const envelope = JSON.parse(buildMessages(next.plan.narrativeBrief)[1].content);
  for (const change of envelope.before.committedChanges.changes) {
    for (const field of ['delta', 'current', 'max', 'before', 'after', 'amount', 'direction']) assert.equal(change[field], undefined);
  }
});

test('English dialogue projection uses locale-aware attribution without Chinese delivery text', () => {
  const guide = {
    instanceId: 'actor:guide-en',
    templateId: 'npc:guide-en',
    name: 'Guide',
    presence: 'present',
    locationId: 'location:home',
    areaId: 'area:home',
    hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [],
    statuses: [],
    relationships: {},
    knowledge: []
  };
  const session = baseSession({ actorInstances: [guide], sceneIds: [guide.instanceId] });
  session.settings.narrativeLanguage = 'en';
  session.worldRef.narrativeLanguage = 'en';
  const transaction = gm.beginTurnV2(
    session,
    freeOptions('Ask whether the road is open', '2026-07-22T08:00:30Z'),
    facade,
    movementRuntimeContext()
  );
  const result = draftFor(transaction, { text: 'Keep moving.', speakerId: actorRef(transaction, guide.instanceId) });
  result.draft.blocks[0].delivery = 'quietly';
  const staged = gm.stageTurnV2(transaction, result, facade, session);
  assert.equal(staged.renderedText, 'Guide (quietly): “Keep moving.”');
  assert.doesNotMatch(staged.renderedText, /说|地说/u);
});

test('production v2 turn consumes a potion and commits the resource change atomically', () => {
  const session = baseSession();
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: { id: 'start', name: 'Start', locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }] }] },
    resolverContext: { itemRules: { 'item:potion': { resourceId: 'hp', delta: 5, consumeQuantity: 1 } }, intentCatalog: [{ kind: 'use-item', targetId: 'item:potion', phrases: ['Use Potion'] }] }
  };
  const transaction = gm.beginTurnV2(session, { action: 'Use Potion', now: '2026-07-22T08:01:00Z' }, facade, context);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction), facade, session);
  assert.equal(staged.nextSession.player.resources[0].current, 10);
  assert.equal(staged.nextSession.player.inventory[0].quantity, 1);
  assert.equal(staged.nextSession.revision, 1);
  assert.equal(staged.nextSession.narrative.records.length, 1);
});

test('checked turns persist one minimal readable display projection on their NarrativeRecord', () => {
  const session = baseSession();
  session.player.skills.push({ id: 'skill:notice', name: 'Notice' });
  const transaction = gm.beginTurnV2(session, {
    action: {
      rawText: 'Inspect the lock',
      kind: 'simple-check',
      actorId: 'player',
      targetIds: ['lock:one'],
      parameters: { skillId: 'skill:notice', difficulty: 14 },
      confidence: 1
    },
    transactionId: 'tx:display-check',
    now: '2026-07-22T08:01:00Z'
  }, facade, { resolverContext: { allowedCheckSkillIds: ['skill:notice'] } });
  const staged = gm.stageTurnV2(transaction, draftFor(transaction), facade, session);
  assert.equal(staged.checkResults.length, 1);
  assert.deepEqual(staged.nextSession.narrative.records[0].checkResults, staged.checkResults);
  assert.deepEqual(Object.keys(staged.checkResults[0]).sort(), ['dc', 'id', 'label', 'modifier', 'outcome', 'roll', 'total']);
  assert.equal(staged.checkResults[0].label, 'Notice');
  assert.equal(staged.checkResults[0].modifier, staged.checkResults[0].total - staged.checkResults[0].roll);
  assert.equal(Object.hasOwn(staged.nextSession.narrative.records[0], 'actionAssessment'), false);
  assert.equal(Object.hasOwn(staged.nextSession.narrative.records[0], 'resolution'), false);
  assert.equal(facade.validateSessionV2(JSON.parse(JSON.stringify(staged.nextSession))).ok, true);
});

test('production v2 carries multiple canonical mortality consequences through begin, stage, and commit', () => {
  const targetA = {
    instanceId: 'actor:target-a',
    templateId: 'npc:target-a',
    name: 'Target A',
    presence: 'present',
    locationId: 'location:home',
    areaId: 'area:home',
    hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'health:target-a', name: 'Health', resourceRole: 'health', current: 2, min: -4, max: 10 }],
    statuses: [],
    relationships: {},
    knowledge: []
  };
  const targetB = {
    instanceId: 'actor:deadline-b',
    templateId: 'npc:deadline-b',
    name: 'Deadline B',
    presence: 'present',
    locationId: 'location:home',
    areaId: 'area:home',
    hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'health:deadline-b', name: 'Health', resourceRole: 'health', current: 0, min: -2, max: 10 }],
    statuses: [{
      id: 'dying', name: 'Dying', source: 'rule',
      data: { healthResourceId: 'health:deadline-b', enteredTurn: 0, deathEligibleTurn: 1, causedByOpId: 'damage:old' }
    }],
    relationships: {},
    knowledge: []
  };
  const session = baseSession({ actorInstances: [targetA, targetB], sceneIds: [targetA.instanceId, targetB.instanceId] });
  session.player.skills.push({ id: 'skill:attack', name: 'Attack', modifier: 3 });
  session.player.abilities = [{ id: 'ability:blade', name: 'Blade', damage: 2 }];
  const assessment = {
    status: 'check-required',
    consequenceFamily: 'attack',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId: targetA.instanceId },
    targetRefs: [{ id: targetA.instanceId, kind: 'actor' }],
    abilityRefs: [{ id: 'ability:blade', kind: 'ability' }],
    itemRefs: [],
    method: 'Close the distance and strike once.',
    requiredFacts: ['target-present'],
    satisfiedFacts: ['target-present'],
    missingFacts: [],
    authoritativeEvidence: [{ sourceRef: targetA.instanceId, fact: 'target-present' }],
    checkSpec: { kind: 'attack', targetId: targetA.instanceId },
    allowedOutcomeScope: ['describe the locally resolved attack check'],
    forbiddenOutcomeClaims: [],
    reason: 'The present target and local attack stat support a check.'
  };
  const transaction = gm.beginTurnV2(session, {
    action: {
      rawText: 'Attack Target A',
      kind: 'attack',
      actorId: 'player',
      targetIds: [targetA.instanceId],
      parameters: {},
      confidence: 1
    },
    transactionId: 'tx:supported-attack-success',
    now: '2026-07-22T08:01:00Z',
    actionAssessmentRequired: true,
    agencyByAssessment: [[]], actionAssessment: assessment
  }, facade, {});
  const combat = transaction.plan.narrativeBrief.combat;
  assert.deepEqual(combat.target, { id: targetA.instanceId, name: targetA.name });
  assert.equal(combat.appliedDamage, 2, JSON.stringify({ intent: transaction.resolution.intent, checks: transaction.resolution.checks, approvedOps: transaction.resolution.approvedOps, diagnostics: transaction.resolution.diagnostics, combat }));
  assert.deepEqual(combat.healthTransition, {
    resourceId: targetA.resources[0].id,
    before: 2,
    after: 0,
    max: 10
  });
  assert.equal(combat.enteredDying, true);
  assert.equal(combat.formalDeath, false);
  assert.deepEqual(combat.mortalityConsequences.map(entry => entry.actor.id), [targetB.instanceId, targetA.instanceId].sort());
  assert.deepEqual(combat.mortalityConsequences.find(entry => entry.actor.id === targetA.instanceId), {
    actor: { id: targetA.instanceId, name: targetA.name },
    enteredDying: true,
    recoveredFromDying: false,
    formalDeath: false,
    appliedOpIds: [`${transaction.id}:damage`, `mortality:${transaction.id}:${targetA.instanceId}:dying-add`],
    healthTransition: { resourceId: targetA.resources[0].id, before: 2, after: 0 }
  });
  assert.deepEqual(combat.mortalityConsequences.find(entry => entry.actor.id === targetB.instanceId), {
    actor: { id: targetB.instanceId, name: targetB.name },
    enteredDying: false,
    recoveredFromDying: false,
    formalDeath: true,
    appliedOpIds: [
      `mortality:${transaction.id}:${targetB.instanceId}:dying-remove`,
      `mortality:${transaction.id}:${targetB.instanceId}:despawn-dead`
    ]
  });

  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: 'Rael strikes Target A as the room changes.'
  }), facade, session);
  const combatSettlements = staged.settlements.filter(record => record.kind === 'combat');
  assert.deepEqual([...new Set(combatSettlements.map(record => record.target.id))].sort(), [targetA.instanceId, targetB.instanceId].sort());
  assert.equal(combatSettlements.some(record => record.target.id === targetB.instanceId && record.formalDeath === true), true);
  assert.equal(combatSettlements.some(record => record.target.id === targetA.instanceId && record.enteredDying === true), true);
  assert.equal(staged.nextSession.actorInstances.find(actor => actor.instanceId === targetB.instanceId).presence, 'dead');
  assert.equal(staged.nextSession.actorInstances.find(actor => actor.instanceId === targetA.instanceId).resources[0].current, 0);

  gm.preflightTurnV2(session, staged);
  const committed = facade.replaceSession(session, staged.nextSession);
  assert.equal(committed.revision, 1);
  assert.equal(committed.narrative.records.at(-1).settlements.length, staged.settlements.length);
  assert.equal(committed.transactions.lastTransactionId, transaction.id);
});

test('ordinary turns retain every NPC formal death without borrowing an Action target', () => {
  const actorA = mortalityActor({ id: 'actor:ordinary-a', name: 'Ordinary A', statuses: [mortalityStatus('health:actor:ordinary-a')] });
  const actorB = mortalityActor({ id: 'actor:ordinary-b', name: 'Ordinary B', statuses: [mortalityStatus('health:actor:ordinary-b')] });
  const session = mortalitySession({ actors: [actorA, actorB] });
  const transaction = gm.beginTurnV2(
    session,
    freeOptions('Wait for the dust to settle.', '2026-07-22T08:02:00Z'),
    facade,
    {}
  );
  const combat = transaction.plan.narrativeBrief.combat;
  assert.equal(combat.target, null);
  assert.deepEqual(combat.mortalityConsequences.map(entry => entry.actor.id), [actorA.instanceId, actorB.instanceId].sort());
  assert.equal(combat.mortalityConsequences.every(entry => entry.formalDeath && !entry.recoveredFromDying), true);
  assert.equal(combat.mortalityConsequences.every(entry => entry.appliedOpIds.some(opId => opId.endsWith(':dying-remove'))), true);

  const staged = gm.stageTurnV2(transaction, draftFor(transaction, { text: 'The room grows still.' }), facade, session);
  gm.preflightTurnV2(session, staged);
  facade.replaceSession(session, staged.nextSession);
  assert.equal(session.actorInstances.every(actor => actor.presence === 'dead'), true);
});

test('production provider attributes Dying to the second same-target Attempt only', () => {
  const target = {
    instanceId: 'actor:example',
    templateId: 'npc:two-hit-target',
    name: 'Two-Hit Target',
    presence: 'present',
    locationId: 'location:home',
    areaId: 'area:home',
    hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'health:two-hit-target', name: 'Health', resourceRole: 'health', current: 4, min: 0, max: 4 }],
    statuses: [],
    relationships: {},
    knowledge: []
  };
  const session = baseSession({ actorInstances: [target], sceneIds: [target.instanceId] });
  session.player.skills.push({ id: 'skill:attack', name: 'Attack', modifier: 20 });
  session.player.abilities = [{ id: 'ability:one-damage', name: 'One Damage', damage: 1 }];
  const assessment = method => ({
    status: 'check-required',
    consequenceFamily: 'attack',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId: target.instanceId },
    targetRefs: [{ id: target.instanceId, kind: 'actor' }],
    abilityRefs: [{ id: 'ability:one-damage', kind: 'ability' }],
    itemRefs: [],
    method: `${method} Preserve literal actor:example in this method.`,
    requiredFacts: ['target-present'],
    satisfiedFacts: ['target-present'],
    missingFacts: [],
    authoritativeEvidence: [{ sourceRef: target.instanceId, fact: 'target-present' }],
    checkSpec: { kind: 'attack', targetId: target.instanceId, skillId: 'skill:attack', difficulty: 0 },
    allowedOutcomeScope: ['describe the locally resolved attack check'],
    forbiddenOutcomeClaims: [],
    reason: 'The present target and local attack stat support a formal attack check.'
  });
  const transaction = gm.beginTurnV2(session, {
    action: 'Strike the same target twice.',
    transactionId: 'tx:two-hit:actor:example',
    now: '2026-07-22T08:06:00Z',
    actionAssessmentRequired: true,
    agencyByAssessment: [['attack'], ['attack']], actionAssessment: {
      attempts: [assessment('Strike once.'), assessment('Strike again.')]
    }
  }, facade, {});
  const combat = transaction.plan.narrativeBrief.combat;
  const results = combat.combatResults;
  assert.equal(results.length, 2, JSON.stringify({ resolution: transaction.resolution, combat }));
  assert.deepEqual(results.map(result => result.appliedDamage), [2, 2]);
  assert.deepEqual(results.map(result => result.health), [
    { resourceId: target.resources[0].id, before: 4, after: 2, max: 4 },
    { resourceId: target.resources[0].id, before: 2, after: 0, max: 4 }
  ]);
  assert.deepEqual(results.map(result => result.enteredDying), [false, true]);
  assert.deepEqual(results.map(result => result.formalDeath), [false, false]);
  assert.deepEqual(results.map(result => result.attemptId), [
    `${transaction.id}:attempt:1`,
    `${transaction.id}:attempt:2`
  ]);
  assert.deepEqual(results.map(result => result.attacker?.ref), ['actor@1', 'actor@1']);
  assert.deepEqual(results.map(result => result.target?.ref), ['actor@2', 'actor@2']);
  const fixedAttempts = transaction.plan.narrativeBrief.fixedResolution.attempts;
  const expectedAttemptIds = results.map(result => result.attemptId);
  const expectedCheckIds = results.map(result => result.checkId);
  assert.deepEqual(fixedAttempts.map(attempt => attempt.actorRef), ['actor@1', 'actor@1']);
  assert.deepEqual(fixedAttempts.map(attempt => attempt.attemptId), expectedAttemptIds);
  assert.deepEqual(fixedAttempts.flatMap(attempt => attempt.resolution.checks.map(check => check.checkId)), expectedCheckIds);
  assert.equal(fixedAttempts[0].intent.rawText, 'Strike once. Preserve literal actor:example in this method.');
  assert.equal(fixedAttempts[0].assessment.method, 'Strike once. Preserve literal actor:example in this method.');
  const secondAttemptOps = fixedAttempts[1].resolution.approvedOps;
  const damageOp = secondAttemptOps.find(op => op.kind === 'combat.damage');
  const dyingOp = secondAttemptOps.find(op => op.kind === 'status.add' && op.status?.id === 'dying');
  assert.ok(damageOp && dyingOp, JSON.stringify(secondAttemptOps));
  const expectedDamageOpId = `${transaction.id}:attempt:2:damage`;
  assert.equal(damageOp.opId, expectedDamageOpId);
  const expectedDyingOpId = `mortality:${transaction.id}:${target.instanceId}:dying-add`;
  assert.equal(dyingOp.opId, expectedDyingOpId);
  assert.equal(dyingOp.status.data.causedByOpId, damageOp.opId);

  const providerEnvelope = JSON.parse(buildMessages({
    ...transaction.plan.narrativeBrief,
    targetCharacters: '700–1000 Unicode characters as flexible guidance'
  })[1].content);
  const providerResults = providerEnvelope.resolvedResult.combat.combatResults;
  assert.deepEqual(providerResults.map(result => result.enteredDying), [false, true]);
  assert.deepEqual(providerResults.map(result => result.harmOccurred), [true, true]);
  assert.deepEqual(providerResults.map(result => result.targetState), ['alive', 'dying']);
  assert.equal(providerResults.every(result => result.approvedDamage === undefined && result.appliedDamage === undefined && result.health === undefined), true);
  assert.deepEqual(providerResults.map(result => result.attemptId), results.map(result => result.attemptId));
  assert.deepEqual(providerResults.map(result => result.checkId), results.map(result => result.checkId));
  assert.deepEqual(providerResults.map(result => [result.attacker.ref, result.target.ref]), [
    ['actor@1', 'actor@2'],
    ['actor@1', 'actor@2']
  ]);
  const providerAttempts = providerEnvelope.resolvedResult.attempts;
  assert.deepEqual(providerAttempts.map(attempt => attempt.actorRef), ['actor@1', 'actor@1']);
  assert.deepEqual(providerAttempts.map(attempt => attempt.id), expectedAttemptIds);
  assert.deepEqual(providerAttempts.flatMap(attempt => attempt.checks.map(check => check.id)), expectedCheckIds);
  assert.equal(providerAttempts[0].method, 'Strike once. Preserve literal actor:example in this method.');
  assert.equal(providerAttempts[1].approvedConsequences.find(op => op.opId === expectedDamageOpId)?.opId, expectedDamageOpId);
  assert.equal(providerAttempts[1].approvedConsequences.find(op => op.opId === expectedDyingOpId)?.opId, expectedDyingOpId);
  assert.equal(providerResults.every(result => (
    /^actor@\d+$/u.test(result.attacker.ref) && /^actor@\d+$/u.test(result.target.ref)
  )), true);
});

test('turn-level deadline death remains separate from a same-turn combat result', () => {
  const target = mortalityActor({
    id: 'actor:deadline-attack-target',
    name: 'Deadline Target',
    health: 0,
    statuses: [mortalityStatus('health:actor:deadline-attack-target', 0, 1)]
  });
  const session = baseSession({ actorInstances: [target], sceneIds: [target.instanceId] });
  session.player.skills.push({ id: 'skill:attack', name: 'Attack', modifier: 20 });
  session.player.abilities = [{ id: 'ability:no-damage', name: 'No Damage Feint', damage: 0 }];
  const assessment = {
    status: 'check-required',
    consequenceFamily: 'attack',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId: target.instanceId },
    targetRefs: [{ id: target.instanceId, kind: 'actor' }],
    abilityRefs: [{ id: 'ability:no-damage', kind: 'ability' }],
    itemRefs: [],
    method: 'Feint at the Deadline Target.',
    requiredFacts: ['target-present'],
    satisfiedFacts: ['target-present'],
    missingFacts: [],
    authoritativeEvidence: [{ sourceRef: target.instanceId, fact: 'target-present' }],
    checkSpec: { kind: 'attack', targetId: target.instanceId, skillId: 'skill:attack', difficulty: 0 },
    allowedOutcomeScope: ['describe the locally resolved attack check'],
    forbiddenOutcomeClaims: [],
    reason: 'The target supports a formal check.'
  };
  const transaction = gm.beginTurnV2(session, {
    action: 'Feint at the deadline target.',
    transactionId: 'tx:deadline-separate-from-combat',
    now: '2026-07-22T08:07:00Z',
    actionAssessmentRequired: true,
    agencyByAssessment: [[]], actionAssessment: assessment
  }, facade, {});
  const combat = transaction.plan.narrativeBrief.combat;
  assert.equal(combat.combatResults.length, 1);
  assert.equal(combat.combatResults[0].formalDeath, false, JSON.stringify({ resolution: transaction.resolution, combat }));
  assert.equal(combat.mortalityConsequences.find(entry => entry.actor.id === target.instanceId).formalDeath, true);
  const providerEnvelope = JSON.parse(buildMessages({
    ...transaction.plan.narrativeBrief,
    targetCharacters: '700–1000 Unicode characters as flexible guidance'
  })[1].content);
  assert.equal(providerEnvelope.resolvedResult.combat.combatResults[0].formalDeath, false, JSON.stringify(providerEnvelope.resolvedResult));
  assert.equal(providerEnvelope.resolvedResult.combat.combatResults.every(result => (
    /^actor@\d+$/u.test(result.attacker.ref) && /^actor@\d+$/u.test(result.target.ref)
  )), true);
  assert.equal(providerEnvelope.resolvedResult.attempts.every(attempt => /^actor@\d+$/u.test(attempt.actorRef)), true);
});

test('one NPC recovers while another dies, and the same Actor never reports recovery with death', () => {
  const recovering = mortalityActor({
    id: 'actor:recover-a', name: 'Recover A', health: 2,
    statuses: [mortalityStatus('health:actor:recover-a', 0, 3)]
  });
  const dying = mortalityActor({
    id: 'actor:die-b', name: 'Die B', health: 0,
    statuses: [mortalityStatus('health:actor:die-b', 0, 1)]
  });
  const session = mortalitySession({ actors: [recovering, dying] });
  const transaction = gm.beginTurnV2(
    session,
    freeOptions('Wait for Recover A.', '2026-07-22T08:03:00Z'),
    facade,
    {}
  );
  const consequences = transaction.plan.narrativeBrief.combat.mortalityConsequences;
  const recovered = consequences.find(entry => entry.actor.id === recovering.instanceId);
  const dead = consequences.find(entry => entry.actor.id === dying.instanceId);
  assert.ok(recovered, JSON.stringify(consequences));
  assert.ok(dead, JSON.stringify(consequences));
  assert.equal(recovered.recoveredFromDying, true);
  assert.equal(recovered.formalDeath, false);
  assert.equal(Object.hasOwn(recovered, 'healthTransition'), false);
  assert.equal(dead.formalDeath, true);
  assert.equal(dead.recoveredFromDying, false);
});

test('Player recovery and NPC formal death are both projected from the same successful preview', () => {
  const npc = mortalityActor({ id: 'actor:player-recovery-npc', name: 'The Unreturned', statuses: [mortalityStatus('health:actor:player-recovery-npc')] });
  const session = mortalitySession({
    actors: [npc],
    playerHealth: 0,
    playerStatuses: [mortalityStatus('hp', 0, 3)]
  });
  const transaction = gm.beginTurnV2(session, {
    action: { rawText: 'Use Potion', kind: 'use-item', actorId: 'player', targetIds: ['item:potion'], parameters: {}, confidence: 1 },
    transactionId: 'tx:player-recovery-npc-death',
    now: '2026-07-22T08:04:00Z'
  }, facade, { resolverContext: {
    itemRules: { 'item:potion': { resourceId: 'hp', delta: 5, consumeQuantity: 1 } }
  } });
  const consequences = transaction.plan.narrativeBrief.combat?.mortalityConsequences;
  assert.ok(consequences, JSON.stringify({ resolution: transaction.resolution, combat: transaction.plan.narrativeBrief.combat }));
  const player = consequences.find(entry => entry.actor.id === 'player');
  const npcDeath = consequences.find(entry => entry.actor.id === npc.instanceId);
  assert.ok(player, JSON.stringify({ resolution: transaction.resolution, consequences }));
  assert.equal(player.recoveredFromDying, true);
  assert.equal(player.formalDeath, false);
  assert.equal(npcDeath.formalDeath, true);
  assert.equal(npcDeath.recoveredFromDying, false);
});

test('failed StateOp preview exposes no mortality consequence to Narrative context', () => {
  const session = mortalitySession({ playerHealth: 5 });
  const transaction = gm.beginTurnV2(session, {
    action: { rawText: 'Use the cursed potion', kind: 'use-item', actorId: 'player', targetIds: ['item:potion'], parameters: {}, confidence: 1 },
    transactionId: 'tx:failed-health-preview',
    now: '2026-07-22T08:05:00Z'
  }, facade, { resolverContext: {
    itemRules: { 'item:potion': { resourceId: 'hp', delta: -6, consumeQuantity: 1 } }
  } });
  assert.deepEqual(transaction.resolution.approvedOps, []);
  assert.equal(Object.hasOwn(transaction.plan.narrativeBrief, 'combat'), false);
});

test('supported attacks resolve one local check without inventing damage or death', () => {
  const bain = {
    instanceId: 'actor:bain',
    templateId: 'npc:bain',
    name: 'Bain',
    presence: 'present',
    locationId: 'location:home',
    areaId: 'area:home',
    hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [],
    statuses: [],
    relationships: {},
    knowledge: []
  };
  const assessment = {
    status: 'check-required',
    consequenceFamily: 'attack',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId: bain.instanceId },
    targetRefs: [{ id: bain.instanceId, kind: 'actor' }],
    method: 'Close the distance, feint, and strike once.',
    requiredFacts: ['target-present'],
    satisfiedFacts: ['target-present'],
    missingFacts: [],
    authoritativeEvidence: [{ sourceRef: bain.instanceId, fact: 'target-present' }],
    checkSpec: { kind: 'attack', targetId: bain.instanceId },
    allowedOutcomeScope: ['describe the locally resolved attack check'],
    forbiddenOutcomeClaims: [],
    reason: 'The present target and local attack stat support a check.'
  };
  const makeSession = () => {
    const session = baseSession({ actorInstances: [structuredClone(bain)], sceneIds: [bain.instanceId] });
    session.player.skills.push({ id: 'skill:attack', name: 'Attack', modifier: 3 });
    return session;
  };
  const begin = (session, transactionId) => gm.beginTurnV2(session, {
    action: 'Kill Bain',
    transactionId,
    now: '2026-07-22T08:01:00Z',
    actionAssessmentRequired: true,
    agencyByAssessment: [[]], actionAssessment: assessment
  }, facade, {});

  const missingHealth = makeSession();
  const unavailable = begin(missingHealth, 'tx:missing-health');
  assert.deepEqual(unavailable.resolution.checks, []);
  assert.deepEqual(unavailable.resolution.approvedOps, []);
  assert.ok(unavailable.resolution.diagnostics.some(d => d.code === 'combat-health-authority-unavailable'));

  // Authoritative current health permits a check. No max or damage rule is supplied.
  const health = {id:'resource:vitality', name:'Vitality', resourceRole:'health', current:20, min:0};
  const failedSession = makeSession();
  failedSession.actorInstances[0].resources.push({...health});
  const failed = begin(failedSession, 'tx:supported-attack');
  assert.equal(failed.resolution.checks.length, 1);
  assert.equal(failed.resolution.actionSet.attempts.length, 1);
  assert.equal(failed.resolution.checks[0].outcome, 'failure');
  assert.deepEqual(failed.resolution.approvedOps, []);
  assert.equal(failed.plan.narrativeBrief.actionPerformanceContext.validatedMethod, assessment.method);
  assert.equal(failed.plan.narrativeBrief.combat.check.outcome, 'failure');
  assert.equal(failed.plan.narrativeBrief.combat.appliedDamage, 0);
  assert.equal(failed.plan.narrativeBrief.combat.formalDeath, false);
  assert.deepEqual(failed.plan.narrativeBrief.actionPerformanceContext.targets, [{
    id: actorRef(failed, bain.instanceId),
    kind: 'actor',
    name: 'Bain'
  }]);
  assert.equal(failed.plan.narrativeBrief.actionPerformanceContext.primaryRuleAction.maximumCount, 1);
  assert.equal(
    failed.plan.narrativeBrief.actionPerformanceContext.primaryRuleAction.check.outcome,
    failed.resolution.checks[0].outcome
  );
  assert.match(failed.plan.narrativeBrief.actionPerformanceContext.enactmentOrder.join(' '), /physical method.*player-character.*Scene Actors.*return control/is);
  assert.match(failed.plan.narrativeBrief.actionPerformanceContext.beatBoundary, /several narrative beats.*must not add another check/is);
  assert.throws(
    () => gm.stageTurnV2(failed, draftFor(failed, { text: 'Rael successfully hits Bain and Bain is wounded.' }), facade, failedSession),
    error => /requires at least one block/i.test(error.message)
  );

  const successfulSession = makeSession();
  successfulSession.actorInstances[0].resources.push({...health});
  const successful = begin(successfulSession, 'tx:supported-attack-success');
  assert.equal(successful.resolution.checks.length, 1);
  assert.equal(successful.resolution.actionSet.attempts.length, 1);
  assert.equal(successful.resolution.checks[0].outcome, 'critical-success');
  assert.deepEqual(successful.resolution.approvedOps, []);
  assert.ok(successful.plan.narrativeBrief.fixedResolution.forbiddenNarrativeClaims.includes('damage'));
  assert.ok(successful.plan.narrativeBrief.fixedResolution.forbiddenNarrativeClaims.includes('death'));
  assert.throws(
    () => gm.stageTurnV2(successful, draftFor(successful, { text: 'Rael successfully hits Bain and cuts his throat. Bain dies.' }), facade, successfulSession),
    error => /requires at least one block/i.test(error.message)
  );

  const staged = gm.stageTurnV2(
    successful,
    draftFor(successful, { text: 'Rael closes the distance, feints, and forces a brief opening before both regain their footing.' }),
    facade,
    successfulSession
  );
  assert.equal(staged.checkResults.length, 1);
  assert.deepEqual(staged.nextSession.narrative.records[0].checkResults, staged.checkResults);
  assert.deepEqual(Object.keys(staged.checkResults[0]).sort(), ['dc', 'id', 'label', 'modifier', 'outcome', 'roll', 'total']);
  assert.equal(staged.checkResults[0].modifier, staged.checkResults[0].total - staged.checkResults[0].roll);
  assert.equal(staged.appliedOps.some(op => (
    op.kind === 'resource.adjust'
    || op.kind === 'status.add'
    || (op.kind === 'actor.despawn' && ['dead', 'destroyed'].includes(op.finalState))
  )), false);
  assert.equal(new Set(staged.appliedOps.map(op => op.opId)).size, staged.appliedOps.length);
  assert.deepEqual(staged.settlements, []);
  assert.equal(staged.nextSession.actorInstances[0].presence, 'present');
  assert.deepEqual(staged.nextSession.actorInstances[0].resources, [health]);
  assert.deepEqual(staged.nextSession.actorInstances[0].statuses, []);
});

test('absent attack targets cannot be narrated as successfully hit', () => {
  const session = baseSession();
  session.player.skills.push({ id: 'skill:attack', name: 'Attack', modifier: 3 });
  const assessment = {
    status: 'check-required',
    consequenceFamily: 'attack',
    normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'actor:bain' },
    targetRefs: [{ id: 'actor:bain', kind: 'actor' }],
    requiredFacts: ['target-present'],
    satisfiedFacts: ['target-present'],
    missingFacts: [],
    authoritativeEvidence: [{ sourceRef: 'actor:bain', fact: 'target-present' }],
    checkSpec: { kind: 'attack', targetId: 'actor:bain' },
    allowedOutcomeScope: ['describe the attempt'],
    forbiddenOutcomeClaims: [],
    reason: 'The model proposed an attack.'
  };
  const transaction = gm.beginTurnV2(session, {
    action: 'Kill Bain',
    transactionId: 'tx:absent-bain',
    actionAssessmentRequired: true,
    agencyByAssessment: [[]], actionAssessment: assessment
  }, facade, {});
  assert.deepEqual(transaction.resolution.checks, []);
  assert.deepEqual(transaction.resolution.approvedOps, []);
  assert.ok(transaction.resolution.actionScope.forbiddenAuthoritativeOutcomes.includes('confirmed hit'));
  assert.throws(
    () => gm.stageTurnV2(transaction, draftFor(transaction, { text: 'Rael hits Bain and kills him.' }), facade, session),
    error => /requires at least one block/i.test(error.message)
  );
});

test('committed NarrativeRecord is the single persisted source for generation diagnostics', () => {
  const session = baseSession();
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: { id: 'start', name: 'Start', locations: [{ id: 'location:home', name: 'Village', areas: [{ id: 'area:home', name: 'Home', sceneCharacters: [] }] }] }
  };
  const transaction = gm.beginTurnV2(session, freeOptions('Look around', '2026-07-22T08:01:00Z'), facade, context);
  const result = {
    ...draftFor(transaction, { text: 'The room remains quiet.' }),
    narrativeGenerationOk: false,
    repairTriggered: true,
    fallbackUsed: true,
    fallbackReason: 'narrative-structure-invalid',
    latencyMs: 18,
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    generationAttempts: [{
      kind: 'initial',
      requestedBackend: 'codex',
      backend: 'codex',
      requestedModel: 'gpt-5.6-terra',
      requestedReasoningEffort: 'low',
      model: 'gpt-5.6-terra',
      reasoningEffort: 'low',
      responseId: 'response:one',
      latencyMs: 7,
      usage: { total_tokens: 6 },
      promptComposition: {
        totalSerializedCharacters: 1234,
        components: { aiTask: 120, narrativeDraftContract: 480 },
        ignoredText: 'must not persist'
      },
      errorCode: 'hard-narrative-validation-failed',
      result: { requestCompleted: true, parsed: true, structurallyValid: true, hardValidationPassed: false }
    }, {
      kind: 'structural-repair',
      requestedBackend: 'codex',
      backend: 'codex',
      requestedModel: 'gpt-5.6-terra',
      requestedReasoningEffort: 'low',
      model: 'gpt-5.6-sol',
      reasoningEffort: 'low',
      responseId: 'response:two',
      latencyMs: 11,
      usage: { total_tokens: 9 },
      errorCode: 'narrative-structure-invalid',
      result: { requestCompleted: true, parsed: true, structurallyValid: false, hardValidationPassed: false }
    }],
    validationWarnings: [{ kind: 'narrator-label' }]
  };
  const staged = gm.stageTurnV2(transaction, result, facade, session);
  const record = staged.nextSession.narrative.records[0];
  assert.deepEqual(record.generationDiagnostics, {
    narrativeGenerationOk: false,
    requestedBackend: 'codex',
    finalBackend: 'codex',
    requestedModel: 'gpt-5.6-terra',
    requestedReasoningEffort: 'low',
    finalModel: 'gpt-5.6-sol',
    finalReasoningEffort: 'low',
    responseId: 'response:two',
    repairTriggered: true,
    fallbackUsed: true,
    fallbackReason: 'narrative-structure-invalid',
    attempts: [{
      kind: 'initial',
      requestedBackend: 'codex',
      backend: 'codex',
      model: 'gpt-5.6-terra',
      reasoningEffort: 'low',
      responseId: 'response:one',
      latencyMs: 7,
      usage: { promptTokens: null, completionTokens: null, totalTokens: 6 },
      promptComposition: {
        totalSerializedCharacters: 1234,
        components: { aiTask: 120, narrativeDraftContract: 480 }
      },
      result: { requestCompleted: true, parsed: true, structurallyValid: true, hardValidationPassed: false },
      validationErrorCode: 'hard-narrative-validation-failed'
    }, {
      kind: 'structural-repair',
      requestedBackend: 'codex',
      backend: 'codex',
      model: 'gpt-5.6-sol',
      reasoningEffort: 'low',
      responseId: 'response:two',
      latencyMs: 11,
      usage: { promptTokens: null, completionTokens: null, totalTokens: 9 },
      result: { requestCompleted: true, parsed: true, structurallyValid: false, hardValidationPassed: false },
      validationErrorCode: 'narrative-structure-invalid'
    }],
    warningCodes: ['narrator-label'],
    errorCodes: ['hard-narrative-validation-failed', 'narrative-structure-invalid', 'repair-failed', 'fallback-used'],
    totalLatencyMs: 18,
    totalUsage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 }
  });
  const audit = staged.nextSession.transactions.auditRecords.at(-1);
  assert.equal(Object.hasOwn(audit, 'narrativeGenerationOk'), false);
  assert.equal(Object.hasOwn(audit, 'fallbackUsed'), false);
  assert.equal(facade.validateSessionV2(JSON.parse(JSON.stringify(staged.nextSession))).ok, true);
});

test('official Bark opening exposes structured required/forbidden actors and commits them', () => {
  const barkTemplate = { id: 'npc:Bark Balewood', entityId: 'npc:Bark Balewood', templateId: 'npc:Bark Balewood', name: 'Bark Balewood', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true } };
  const storyStart = { id: 'story-start:hogs', name: 'Of Hogs and Halflings', startLocationId: 'location:home', startAreaId: 'area:home', requiredActorTemplateIds: ['npc:Bark Balewood'], forbiddenActorTemplateIds: ['npc:Ember'], openingCharacters: [barkTemplate], sceneCharacters: [barkTemplate], locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [barkTemplate] }] }] };
  const setup = { id: 'official-world-larion', title: 'Larion', worldVersion: '1', sourceHash: 'fixture-hash', storyStarts: [{ id: storyStart.id, name: storyStart.name }] };
  assert.deepEqual(storyStart.requiredActorTemplateIds, ['npc:Bark Balewood']);
  assert.equal(storyStart.forbiddenActorTemplateIds.includes('npc:Ember'), true);
  const session = baseSession();
  session.locationState.currentLocationId = storyStart.startLocationId;
  session.locationState.currentAreaId = storyStart.startAreaId;
  session.scene.areaId = storyStart.startAreaId;
  session.locationState.visitedAreaIds = [storyStart.startAreaId];
  session.locationState.discoveredLocationIds = [storyStart.startLocationId];
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:01:00Z' }, facade, { world: setup, storyStart });
  const implicit = gm.stageTurnV2(transaction, draftFor(transaction), facade, session);
  assert.equal(implicit.nextSession.actorInstances.some(actor => actor.templateId === 'npc:Bark Balewood'), true);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, { text: 'Bark Balewood 推门进入屋内。' }), facade, session);
  const bark = staged.nextSession.actorInstances.find(actor => actor.templateId === 'npc:Bark Balewood');
  assert.equal(bark?.presence, 'present');
  assert.equal(staged.nextSession.scene.actorInstanceIds.includes(bark.instanceId), true);
  assert.equal(staged.nextSession.actorInstances.some(actor => actor.templateId === 'npc:Ember'), false);
});

test('opening context reuses only existing actors in the selected Area', () => {
  const local = {
    instanceId: 'actor:local',
    templateId: 'npc:local',
    name: 'Local',
    presence: 'present',
    locationId: 'location:home',
    areaId: 'area:home',
    hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [],
    statuses: [],
    relationships: {},
    knowledge: []
  };
  const remote = { ...structuredClone(local), instanceId: 'actor:remote', templateId: 'npc:remote', name: 'Remote', locationId: 'location:remote', areaId: 'area:remote' };
  const session = baseSession({ actorInstances: [local, remote], sceneIds: [] });
  const storyStart = {
    id: 'story-start:ambient',
    name: 'Ambient opening',
    startLocationId: 'location:home',
    startAreaId: 'area:home',
    participants: [],
    beats: [{ id: 'beat:ambient', kind: 'event', meaning: 'The room wakes.' }],
    locations: [{ id: 'location:home', name: 'Village', areas: [{ id: 'area:home', name: 'Home', sceneCharacters: [] }] }]
  };
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-07-22T08:01:00Z' }, facade, {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart
  });
  assert.equal(transaction.plan.narrativeBrief.foregroundCharacters.some(actor => actor.id === local.instanceId), true);
  assert.equal(transaction.plan.narrativeBrief.foregroundCharacters.some(actor => actor.id === remote.instanceId), false);
  assert.equal(transaction.plan.scenePolicy.allowedEnterCharacterIds.includes(remote.templateId), false);
  assert.equal(transaction.plan.ruling.approvedOps.some(op => op.kind === 'actor.spawn'), false);
});

test('projected Narrator Scene excludes a present Actor whose Location changed while Area id stayed the same', () => {
  const remote = {
    instanceId: 'actor:remote', templateId: 'npc:remote', name: 'Remote', presence: 'present',
    locationId: 'location:remote', areaId: 'area:home', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: []
  };
  const session = baseSession({ actorInstances: [remote], sceneIds: [] });
  session.scene.actorInstanceIds = [remote.instanceId];
  session.scene.actorInteractionModes = { [remote.instanceId]: 'present' };
  const projected = facade.projectSessionV2ToLegacy(session, movementRuntimeContext());
  assert.deepEqual(projected.scene.characters, []);
});

test('ordinary narrative leave preserves Actor hard state and Scene roster', () => {
  const bark = { instanceId: 'actor:bark', templateId: 'npc:bark', name: 'Bark', presence: 'present', locationId: 'location:home', areaId: 'area:home', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [] };
  const session = baseSession({ actorInstances: [bark], sceneIds: [bark.instanceId] });
  const context = { world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' }, storyStart: { id: 'start', name: 'Start', locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [{ id: 'npc:bark', entityId: 'npc:bark', name: 'Bark' }] }] }] } };
  const transaction = gm.beginTurnV2(session, freeOptions('Leave Bark behind', '2026-07-22T08:01:00Z'), facade, context);
  const barkRef = actorRef(transaction, bark.instanceId);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: 'Bark leaves the room.',
    leave: [barkRef],
    afterScene: [],
    characterActions: [{ characterId: barkRef, action: 'leaves the room' }]
  }), facade, session);
  assert.deepEqual(staged.sceneChanges.leaveCharacterIds, []);
  assert.equal(staged.nextSession.actorInstances[0].presence, 'present');
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, [bark.instanceId]);
  assert.equal(staged.appliedOps.some(op => op.kind === 'scene.set'), false);
  assert.equal(staged.appliedOps.some(op => op.kind === 'actor.move'), false);
  const projected = facade.projectSessionV2ToLegacy(staged.nextSession, context);
  assert.equal(facade.sceneCharacterCandidates(projected).some(actor => actor.entityId === 'npc:bark'), false);
});

test('a silent existing Scene Actor remains present when another Actor alone receives this Turn spotlight', () => {
  const speaker = { instanceId: 'actor:speaker', templateId: 'npc:speaker', name: 'Speaker', presence: 'present', locationId: 'location:home', areaId: 'area:home', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [] };
  const silent = { instanceId: 'actor:silent', templateId: 'npc:silent', name: 'Silent Guard', presence: 'present', locationId: 'location:home', areaId: 'area:home', hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: [] };
  const session = baseSession({ actorInstances: [speaker, silent], sceneIds: [speaker.instanceId, silent.instanceId] });
  const context = { world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' }, storyStart: { id: 'start', name: 'Start', locations: [{ id: 'location:home', name: 'Village', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }] }] } };
  const transaction = gm.beginTurnV2(session, freeOptions('Ask the speaker', '2026-08-07T08:02:00Z'), facade, context);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
    text: 'The speaker answers quietly.',
    speakerId: speaker.instanceId,
    afterScene: [{ actorId: speaker.instanceId, interactionMode: 'present' }]
  }), facade, session);
  assert.deepEqual([...staged.nextSession.scene.actorInstanceIds].sort(), [silent.instanceId, speaker.instanceId].sort());
  assert.equal(staged.nextSession.actorInstances.find(actor => actor.instanceId === silent.instanceId)?.presence, 'present');
  assert.equal(staged.draft.blocks.some(block => block.speakerId === silent.instanceId), false);
  assert.equal(staged.draft.blocks.some(block => block.characterActions?.some(action => action.characterId === silent.instanceId)), false);
});

test('v2 production validation allows noncritical source-language wording and keeps custom archetype projection', () => {
  const session = baseSession();
  const context = { world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' }, storyStart: { id: 'start', name: 'Start', locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }] }] } };
  const projected = facade.projectSessionV2ToLegacy(session, context);
  assert.equal(projected.player.archetypeId, 'archetype:seeker');
  assert.equal(projected.player.archetypeName, 'Seeker');
  const transaction = gm.beginTurnV2(session, freeOptions('继续前进', '2026-07-22T08:01:00Z'), facade, context);
  const staged = gm.stageTurnV2(transaction, draftFor(transaction, { text: 'This ordinary English sentence remains usable.' }), facade, session);
  assert.equal(staged.nextSession.narrative.records[0].text, 'This ordinary English sentence remains usable.');
  assert.equal(session.revision, 0);
});

test('Story Start completes exactly once in the accepted Turn 0 transaction', () => {
  const session = baseSession();
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: { id: 'start', name: 'Start', locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }] }] }
  };
  const opening = gm.beginTurnV2(session, { opening: true, now: '2026-08-15T08:00:00Z' }, facade, context);
  const stagedOpening = gm.stageTurnV2(opening, draftFor(opening, { text: 'Rael arrives at the quiet room.' }), facade, session);
  assert.equal(stagedOpening.nextSession.sceneEvents[0].status, 'completed');
  assert.equal(stagedOpening.nextSession.sceneEvents[0].activeTurnCount, 1);
  assert.equal(stagedOpening.nextSession.sceneEvents[0].completedTurn, 0);
  assert.deepEqual(stagedOpening.nextSession.scene.unresolvedEventIds, []);
  facade.replaceSession(session, stagedOpening.nextSession);

  const ordinary = gm.beginTurnV2(session, freeOptions('Look around', '2026-08-15T08:01:00Z'), facade, context);
  const stagedOrdinary = gm.stageTurnV2(ordinary, draftFor(ordinary, { text: 'Rael studies the room.' }), facade, session);
  assert.equal(session.sceneEvents[0].status, 'completed');
  assert.equal(stagedOrdinary.nextSession.sceneEvents[0].status, 'completed');
  assert.equal(stagedOrdinary.nextSession.sceneEvents[0].completedTurn, 0);
  assert.deepEqual(stagedOrdinary.nextSession.scene.unresolvedEventIds, []);
  assert.deepEqual(stagedOrdinary.appliedOps.map(op => op.kind).filter(kind => kind.startsWith('scene-event.')), []);
});

test('State Trigger staging shares accepted-bound draft and the complete pre-trigger candidate with final staging', () => {
  const guide = {
    instanceId: 'actor:guide', templateId: 'npc:guide', name: 'Guide', role: 'guide', summary: 'A guide watches the road.',
    presence: 'present', locationId: 'location:home', areaId: 'area:home', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: []
  };
  const session = baseSession({ actorInstances: [guide], sceneIds: [guide.instanceId] });
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: { id: 'start', name: 'Start', locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }] }] }
  };
  const transaction = gm.beginTurnV2(session, freeOptions('Move to the yard', '2026-08-18T08:01:00Z'), facade, context);
  transaction.resolution.approvedOps.push({
    opId: `${transaction.id}:fixture-move`, kind: 'player.move', source: 'rule', reason: 'Fixture-authorized same-turn move.', evidenceRefs: ['fixture:move'],
    locationId: 'location:home', areaId: 'area:yard'
  });
  transaction.stateTriggers = [{
    id: 'trigger:yard-story', phase: 'state', runtimeStatus: 'active', recurring: false, sourceRefs: ['fixture:trigger'],
    conditions: [
      { id: 'trigger:yard-story:area', type: 'party-area', operator: 'equals', value: 'area:yard' },
      { id: 'trigger:yard-story:story', type: 'story', query: 'The accepted bound story is present.' }
    ],
    effects: [{ type: 'story', instruction: 'Keep the yard discovery concrete.' }]
  }];
  const result = draftFor(transaction, {
    text: 'The accepted bound story is present.', speakerId: actorRef(transaction, guide.instanceId),
    actorProposals: [{ ref: 'local:yard-scout', name: 'Yard Scout', role: 'scout', summary: 'A scout watches the yard.', sceneParticipant: true }]
  });
  const prepared = gm.prepareTurnV2Staging(transaction, result, session);
  assert.equal(prepared.acceptedBoundDraft.blocks[0].speakerId, guide.instanceId);
  assert.equal(prepared.candidateSession.locationState.currentAreaId, 'area:yard');
  assert.equal(prepared.preTriggerOps.some(op => op.kind === 'actor.spawn'), true);
  assert.equal(prepared.preTriggerOps.some(op => op.kind === 'scene.set'), true);
  const assessment = triggerRuntime.collectStateTriggerAssessment({
    session, structuralSession: prepared.candidateSession, triggers: transaction.stateTriggers, acceptedDraft: prepared.acceptedBoundDraft
  });
  assert.equal(assessment.request.currentStory, 'The accepted bound story is present.');
  assert.equal(assessment.request.conditions[0].conditionId, 'trigger:yard-story:story');
  const staged = gm.stageTurnV2(transaction, { ...result, triggerSemanticResponse: { results: [{ conditionId: 'trigger:yard-story:story', passed: true }] } }, facade, session, prepared);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.spawn').length, 1);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'player.move').length, 1);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'scene.set').length, 1);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'trigger.commit').length, 1);
  assert.equal(staged.nextSession.triggerState.firedTriggerIds.includes('trigger:yard-story'), true);
  assert.equal(staged.nextSession.locationState.currentAreaId, 'area:yard');
});

test('V2 staging reuses actor ref bindings after a JSON-safe recovery round-trip', () => {
  const guide = {
    instanceId: 'actor:guide', templateId: 'npc:guide', name: 'Guide', role: 'guide', summary: 'A guide watches the road.',
    presence: 'present', locationId: 'location:home', areaId: 'area:home', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: []
  };
  const session = baseSession({ actorInstances: [guide], sceneIds: [guide.instanceId] });
  const context = {
    world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
    storyStart: { id: 'start', name: 'Start', locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }] }] }
  };
  const transaction = gm.beginTurnV2(session, freeOptions('问问向导', '2026-08-19T08:01:00Z'), facade, context);
  const ref = actorRef(transaction, guide.instanceId);
  const recoveryEnvelope = {
    pipelineVersion: 'v2',
    transaction: {
      ...transaction,
      narratorActorBindings: {
        ...transaction.narratorActorBindings,
        actorIdsByRef: [...transaction.narratorActorBindings.actorIdsByRef.entries()].map(([actorRefId, actorInstanceId]) => ({ ref: actorRefId, actorInstanceId })),
        blockedRefs: [...transaction.narratorActorBindings.blockedRefs]
      }
    }
  };
  const recovered = JSON.parse(JSON.stringify(recoveryEnvelope)).transaction;
  recovered.narratorActorBindings.actorIdsByRef = new Map(
    recovered.narratorActorBindings.actorIdsByRef.map(binding => [binding.ref, binding.actorInstanceId])
  );
  recovered.narratorActorBindings.blockedRefs = new Set(recovered.narratorActorBindings.blockedRefs);
  const result = draftFor(recovered, { speakerId: ref, text: 'The guide answers from the same stable ActorInstance.' });
  const staged = gm.stageTurnV2(recovered, result, facade, session);
  assert.equal(staged.draft.blocks[0].speakerId, guide.instanceId);
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, guide.instanceId);
});

test('F18a committed turn-2 prose survives retained recall, final provider messages and normal save reload', async t => {
  const os = await import('node:os');
  const path = await import('node:path');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-f18a-'));
  const savePath = path.join(directory, 'session.json');
  t.after(() => { if (fs.existsSync(savePath)) fs.unlinkSync(savePath); fs.rmdirSync(directory); });
  const guide = mortalityActor({ id: 'actor:mira', name: '米拉', health: 10 });
  let session = baseSession({ actorInstances: [guide], sceneIds: [guide.instanceId] });
  const runtimeContext = movementRuntimeContext();
  const promise = '米拉坐在旧码头，手臂看起来受了伤。她说：“银鹭密钥藏在灯塔第三阶，我答应日落时把它交给你。”';
  let sourceId;
  for (let turn = 1; turn <= 40; turn += 1) {
    const now = new Date(Date.UTC(2026, 6, 22, 9, turn)).toISOString();
    const transaction = gm.beginTurnV2(session, freeOptions('听她说话', now), facade, runtimeContext);
    const prose = turn === 2 ? promise : '雨点落在窗沿，远处传来轻缓的脚步声。';
    const staged = gm.stageTurnV2(transaction, draftFor(transaction, {
      text: prose, speakerId: actorRef(transaction, guide.instanceId)
    }), facade, session);
    gm.preflightTurnV2(session, staged);
    fs.writeFileSync(savePath, JSON.stringify(facade.buildSavePayload(staged.nextSession)), 'utf8');
    session = facade.normalizeSession(JSON.parse(fs.readFileSync(savePath, 'utf8')).state);
    if (turn === 2) sourceId = session.narrative.records.at(-1).id;
  }
  assert.equal(session.narrative.records.length, 40);
  const source = session.narrative.records.find(record => record.id === sourceId);
  assert.equal(source.turn, 2);
  assert.equal(source.blocks[0].text, promise);
  assert.ok(source.text.includes(promise));
  assert.equal(source.blocks[0].speakerInstanceId, guide.instanceId);
  assert.equal(session.canon.facts.length, 0);
  const query = '询问米拉答应交付的银鹭密钥与灯塔第三阶';
  const before = structuredClone(session);
  const context = contextBuilder.buildNarrativeContext({ session, action: query });
  assert.equal(context.memory.olderNarrative[0].recordId, sourceId);
  assert.match(context.memory.olderNarrative[0].text, /银鹭密钥/u);
  assert.deepEqual(context.memory.recentNarrative.map(record => record.id), session.narrative.records.slice(-3).map(record => record.id));
  assert.equal(context.memory.recentNarrative.some(record => record.id === sourceId), false);
  assert.deepEqual(context.memory.olderNarrative[0].sourceSpeakerInstanceIds, [guide.instanceId]);
  const messagesFor = current => {
    const tx = gm.beginTurnV2(current, freeOptions(query, '2026-07-22T10:00:00Z'), facade, runtimeContext);
    return buildMessages(tx.plan.narrativeBrief);
  };
  const messages = messagesFor(session);
  assert.equal(messages.length, 2);
  const envelope = JSON.parse(messages[1].content);
  assert.equal(envelope.softOlderRecall.records[0].recordId, sourceId);
  assert.match(envelope.softOlderRecall.records[0].text, /银鹭密钥/u);
  assert.match(envelope.softOlderRecall.authority, /Current hard state.*take precedence/);
  assert.equal(envelope.before.location.id, 'location:home');
  assert.ok(envelope.softContinuity);
  assert.equal(Object.hasOwn(envelope.before.memory || {}, 'recentNarrative'), false);
  assert.equal(session.actorInstances[0].resources[0].current, 10);
  assert.deepEqual(session, before);

  fs.writeFileSync(savePath, JSON.stringify(facade.buildSavePayload(session)), 'utf8');
  const reloaded = facade.normalizeSession(JSON.parse(fs.readFileSync(savePath, 'utf8')).state);
  assert.equal(facade.validateSessionV2(reloaded).ok, true);
  assert.deepEqual(contextBuilder.buildNarrativeContext({ session: reloaded, action: query }).memory, context.memory);
  assert.deepEqual(JSON.parse(messagesFor(reloaded)[1].content).softOlderRecall, envelope.softOlderRecall);
});

test('committed narrative stores the request language and keeps it after later language changes', () => {
 const session = baseSession();
 Object.assign(session.settings, { narrativeLanguage: 'en', primaryDisplayLanguage: 'zh-CN', subtitleLanguage: 'zh-CN' });
 const context = { world: { id: 'world:test', title: 'Test', worldVersion: '1', sourceHash: 'hash' },
   storyStart: { id: 'start', name: 'Start', locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Home', areas: [{ id: 'area:home', name: 'Home', summary: 'A room.', exits: [], sceneCharacters: [] }] }] } };
 const transaction = gm.beginTurnV2(session, freeOptions('Look around', '2026-07-22T08:01:30Z'), facade, context);
 assert.equal(transaction.plan.narrativeBrief.languageContext.outputLanguage, 'zh-CN');
 const accepted = { ...draftFor(transaction, { text: '旅人环顾安静的房间。' }), narrativeDraftAccepted: true };
 const staged = gm.stageTurnV2(transaction, accepted, facade, session);
 const record = staged.nextSession.narrative.records.at(-1);
 assert.equal(record.sourceLanguage, 'zh-CN');
 assert.equal(record.translationLanguage, 'en');
 assert.equal(record.blocks[0].sourceLanguage, 'zh-CN');
 staged.nextSession.settings.narrativeLanguage = 'en';
 staged.nextSession.settings.primaryDisplayLanguage = 'en';
 const next = gm.beginTurnV2(staged.nextSession, freeOptions('Wait', '2026-07-22T08:02:30Z'), facade, context);
 assert.equal(next.plan.narrativeBrief.languageContext.outputLanguage, 'en');
 assert.equal(record.sourceLanguage, 'zh-CN');
 assert.equal(record.blocks[0].text, '旅人环顾安静的房间。');
});


function gmWithReductionCounter(onApply) {
  const runtimeRequire = createRequire(require.resolve('../src/gm-runtime.js'));
  const countedReducer = {
    ...stateReducer,
    applyStateOps(...args) { onApply(); return stateReducer.applyStateOps(...args); }
  };
  const loaded = { exports: {} };
  const load = new Function('require', 'module', 'exports', fs.readFileSync(require.resolve('../src/gm-runtime.js'), 'utf8'));
  load(name => name === './runtime/state-reducer.js' ? countedReducer : runtimeRequire(name), loaded, loaded.exports);
  return loaded.exports;
}

test('R08 unchanged State Trigger staging reuses one reduction and preserves transaction replay', () => {
  const session = baseSession();
  const transaction = gm.beginTurnV2(session, freeOptions('Look around', '2026-10-20T08:01:00Z'), facade, movementRuntimeContext());
  transaction.resolution.approvedOps.push({
    opId: transaction.id + ':focus', kind: 'resource.adjust', source: 'rule', reason: 'Fixture-authorized recovery.',
    evidenceRefs: ['fixture:recovery'], actorId: 'player', resourceId: 'hp', delta: 1
  });
  const result = draftFor(transaction, { text: 'The room remains quiet.' });
  const before = structuredClone(session);
  const apply = stateReducer.applyStateOps;
  let reductions = 0;
  const countedGm = gmWithReductionCounter(() => { reductions += 1; });
  const prepared = countedGm.prepareTurnV2Staging(transaction, result, session);
  const previewBefore = structuredClone(prepared.candidateSession);
  const staged = countedGm.stageTurnV2(transaction, result, facade, session, prepared);
  const repeated = countedGm.stageTurnV2(transaction, result, facade, session, prepared);
  assert.equal(reductions, 1);
  assert.notEqual(staged.nextSession, prepared.candidateSession);
  assert.deepEqual(prepared.candidateSession, previewBefore);
  assert.deepEqual(repeated.nextSession, staged.nextSession);
  assert.deepEqual(session, before);
  const expected = apply(session, prepared.preTriggerOps, {
    transactionId: transaction.id, timestamp: transaction.timestamp, checks: transaction.resolution.checks, expandDerivedOps: false
  });
  assert.equal(expected.ok, true, JSON.stringify(expected.errors));
  assert.deepEqual(staged.appliedOps, expected.appliedOps);
  assert.deepEqual(staged.nextSession.player, expected.session.player);
  assert.deepEqual(staged.nextSession.transactions.appliedOpIds, expected.session.transactions.appliedOpIds);
  assert.equal(staged.nextSession.transactions.lastTransactionId, expected.session.transactions.lastTransactionId);
  assert.deepEqual(staged.nextSession.transactions.auditRecords.map(record => record.ops), expected.session.transactions.auditRecords.map(record => record.ops));
  assert.equal(staged.nextSession.revision, expected.session.revision);
  assert.equal(staged.nextSession.narrative.records.length, 1);
  assert.equal(staged.nextSession.transactions.lastTransactionId, transaction.id);
  const replay = apply(staged.nextSession, prepared.preTriggerOps, {
    transactionId: transaction.id, timestamp: transaction.timestamp, checks: transaction.resolution.checks, expandDerivedOps: false
  });
  assert.equal(replay.duplicateTransaction, true);
  assert.deepEqual(replay.session, staged.nextSession);
  assert.deepEqual(replay.appliedOps, []);
});

test('R08 new State Trigger operations recompute from the original session without mutating its preview', () => {
  const session = baseSession();
  const transaction = gm.beginTurnV2(session, freeOptions('Look around', '2026-10-20T08:02:00Z'), facade, movementRuntimeContext());
  transaction.resolution.approvedOps.push({
    opId: transaction.id + ':focus', kind: 'resource.adjust', source: 'rule', reason: 'Fixture-authorized recovery.',
    evidenceRefs: ['fixture:recovery'], actorId: 'player', resourceId: 'hp', delta: 1
  });
  transaction.stateTriggers = [{
    id: 'trigger:r08', phase: 'state', runtimeStatus: 'active', recurring: false,
    sourceRefs: ['fixture:r08'], conditions: [{ id: 'condition:r08', type: 'party-area', operator: 'equals', value: 'area:home' }],
    effects: [{ type: 'story', instruction: 'The room stays quiet.' }]
  }];
  const result = draftFor(transaction, { text: 'The room remains quiet.' });
  const apply = stateReducer.applyStateOps;
  let reductions = 0;
  const countedGm = gmWithReductionCounter(() => { reductions += 1; });
  const prepared = countedGm.prepareTurnV2Staging(transaction, result, session);
  const previewBefore = structuredClone(prepared.candidateSession);
  const staged = countedGm.stageTurnV2(transaction, result, facade, session, prepared);
  assert.equal(reductions, 2);
  assert.notEqual(staged.nextSession, prepared.candidateSession);
  assert.deepEqual(prepared.candidateSession, previewBefore);
  assert.equal(session.player.resources[0].current, 5);
  assert.equal(staged.nextSession.player.resources[0].current, 6);
  assert.deepEqual(staged.nextSession.triggerState.firedTriggerIds, ['trigger:r08']);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'trigger.commit').length, 1);
  const expected = apply(session, staged.appliedOps, {
    transactionId: transaction.id, timestamp: transaction.timestamp, checks: transaction.resolution.checks, expandDerivedOps: false
  });
  assert.equal(expected.ok, true, JSON.stringify(expected.errors));
  assert.deepEqual(staged.nextSession.player, expected.session.player);
  assert.deepEqual(staged.nextSession.triggerState, expected.session.triggerState);
  assert.deepEqual(staged.nextSession.transactions.appliedOpIds, expected.session.transactions.appliedOpIds);
  assert.equal(staged.nextSession.transactions.lastTransactionId, expected.session.transactions.lastTransactionId);
  assert.deepEqual(staged.nextSession.transactions.auditRecords.map(record => record.ops), expected.session.transactions.auditRecords.map(record => record.ops));
  assert.equal(staged.nextSession.revision, expected.session.revision);
});
