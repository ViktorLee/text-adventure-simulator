'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const demo = require('./fixtures/demo-world.js');

const {
  PLAYER_ID,
  createInitialState,
  buildOpeningDraft,
  deriveActionPool,
  planTurn,
  commitTurn,
  deriveSceneCast,
  getTrackedQuest,
  getOpenQuestOffer,
  validateTurnDraft,
  validateDefinitions,
  clone,
} = demo;

const ROUTE_TO_KILN_OFFER = [
  'investigate_dry_pipe',
  'ask_meiko_about_canal',
  'travel_to_canal',
  'observe_canal_foot',
  'follow_kiln_tapping',
  'enter_old_kiln',
];

const ROUTE_TO_RESCUE = [
  ...ROUTE_TO_KILN_OFFER,
  'accept_kiln_rescue',
];

function availableIds(state) {
  return deriveActionPool(state).map(action => action.id);
}

function requireAction(state, actionId) {
  const action = deriveActionPool(state).find(candidate => candidate.id === actionId);
  assert.ok(
    action,
    `Expected action ${actionId} to be available; got: ${availableIds(state).join(', ')}`,
  );
  return action;
}

function takeAction(state, actionId) {
  const action = requireAction(state, actionId);
  const draft = planTurn(state, actionId);
  return { action, draft, state: commitTurn(state, draft) };
}

function runActions(state, actionIds) {
  return actionIds.reduce((current, actionId) => takeAction(current, actionId).state, state);
}

function openedState() {
  const initial = createInitialState();
  return commitTurn(initial, buildOpeningDraft(initial));
}

function stateAtKilnOffer() {
  return runActions(openedState(), ROUTE_TO_KILN_OFFER);
}

function stateWithAcceptedRescue() {
  return runActions(openedState(), ROUTE_TO_RESCUE);
}

function stateAfterRescue() {
  return takeAction(stateWithAcceptedRescue(), 'rescue_with_ward').state;
}

function stateAtWillowConversation() {
  let state = stateAfterRescue();
  state = takeAction(state, 'go_to_willow_slope').state;
  state = takeAction(state, 'talk_resha_willow').state;
  return state;
}

function stateAtCombat() {
  let state = stateAfterRescue();
  state = takeAction(state, 'go_to_willow_slope').state;
  state = takeAction(state, 'level_learn_draw_flow').state;
  state = takeAction(state, 'travel_to_sluice').state;
  state = takeAction(state, 'enter_sluice_yard').state;
  state = takeAction(state, 'start_combat').state;
  return state;
}

test('opening supports free play while the quest ledger remains empty', () => {
  let state = openedState();

  assert.deepEqual(state.quests, {});
  assert.deepEqual(state.questOffers, {});
  assert.equal(getTrackedQuest(state), null);
  assert.equal(getOpenQuestOffer(state), null);
  assert.deepEqual(deriveSceneCast(state), ['resha', 'imor']);

  const pool = availableIds(state);
  assert.ok(pool.includes('talk_resha_breakfast'));
  assert.ok(pool.includes('help_imor_with_breakfast'));
  assert.ok(pool.includes('buy_cooling_salve'));
  assert.ok(pool.includes('practice_breath_with_resha'));

  state = takeAction(state, 'talk_resha_breakfast').state;
  assert.deepEqual(state.quests, {});
  assert.deepEqual(state.questOffers, {});
});

test('planning is immutable and all world data waits for commit', () => {
  const state = openedState();
  const before = clone(state);
  const draft = planTurn(state, 'investigate_dry_pipe');

  assert.deepEqual(state, before);
  assert.equal(state.revision, before.revision);
  assert.equal(state.flags.includes('water-visible'), false);
  assert.equal(state.knownCharacterIds.includes('meiko'), false);
  assert.ok(draft.ops.some(op => op.type === 'flag' && op.flag === 'water-visible'));
  assert.ok(draft.ops.some(op => op.type === 'discoverCharacters' && op.characterIds.includes('meiko')));

  const committed = commitTurn(state, draft);
  assert.equal(committed.revision, state.revision + 1);
  assert.equal(committed.flags.includes('water-visible'), true);
  assert.equal(committed.knownCharacterIds.includes('meiko'), true);
  assert.deepEqual(state, before, 'the source snapshot must remain untouched after commit');
});

test('travel fills one turn, commits afterward, and does not preload unseen occupants', () => {
  let state = openedState();
  state = takeAction(state, 'investigate_dry_pipe').state;
  const before = clone(state);
  const draft = planTurn(state, 'travel_to_canal');
  const sceneOp = draft.ops.find(op => op.type === 'setScene');

  assert.ok(['travel-complete', 'scene-transition'].includes(draft.stopReason));
  assert.equal(state.scene.areaId, 'inn');
  assert.deepEqual(state, before);
  assert.deepEqual(sceneOp.presentCharacterIds, []);

  state = commitTurn(state, draft);
  assert.equal(state.scene.locationId, 'canal');
  assert.equal(state.scene.areaId, 'canalFoot');
  assert.deepEqual(deriveSceneCast(state), []);
  assert.equal(state.knownCharacterIds.includes('paluo'), false);
  assert.equal(state.knownCharacterIds.includes('duranya'), false);
  assert.deepEqual(state.questOffers, {});
});

test('travel prose establishes departure, journey, and destination in sight without an arrival hard stop', () => {
  let state = openedState();
  state = takeAction(state, 'investigate_dry_pipe').state;
  const before = clone(state);
  const draft = planTurn(state, 'travel_to_canal');
  const prose = draft.beats.map(beat => beat.text).join('');

  assert.equal(draft.stopReason, 'travel-complete');
  assert.match(prose, /沿镇北的红苔坡上行/);
  assert.match(prose, /越往高处|维护路/);
  assert.match(prose, /七槽渠脚的石拱出现在前方/);
  assert.deepEqual(state, before, 'the location must remain unchanged while travel prose is playing');
  assert.equal(draft.ops.some(op => op.type === 'discoverCharacters'), false);
  assert.equal(draft.ops.some(op => op.type === 'questOffer'), false);
  assert.equal(draft.ops.some(op => op.type === 'damage'), false);
});

test('travelling from the canal foot to Willow Slope does not invent an undiscovered kiln clue', () => {
  let state = openedState();
  state = takeAction(state, 'investigate_dry_pipe').state;
  state = takeAction(state, 'travel_to_canal').state;
  assert.equal(state.flags.includes('kiln-tapping-heard'), false);

  const draft = planTurn(state, 'go_to_willow_slope');
  const prose = draft.beats.map(beat => beat.text).join('');
  assert.doesNotMatch(prose, /旧窑|敲击|帕洛/);
  assert.match(prose, /离开渠脚|维护棚/);
  assert.match(prose, /柳桥坡/);
});

test('leaving an unresolved interior confrontation includes an on-screen withdrawal before travel', () => {
  let state = openedState();
  state = runActions(state, [
    'investigate_dry_pipe',
    'ask_meiko_about_canal',
    'travel_to_sluice',
    'enter_sluice_yard',
  ]);
  assert.equal(state.scene.areaId, 'pumpRoom');
  assert.equal(state.encounters.sluice.stage, 'confrontation');

  const draft = planTurn(state, 'travel_to_town');
  const prose = draft.beats.map(beat => beat.text).join('');
  assert.match(prose, /退过泵室门槛/);
  assert.match(prose, /杜兰娅/);
  assert.match(prose, /铜雨镇层层屋顶/);

  state = commitTurn(state, draft);
  assert.equal(state.scene.areaId, 'townGate');
  assert.equal(state.encounters.sluice.stage, 'confrontation');
  assert.deepEqual(deriveSceneCast(state), []);
});

test('speaker metadata cannot reveal an unnamed character or preload a scene card', () => {
  const state = openedState();
  const illegal = {
    id: 'draft-illegal-speaker-reveal',
    baseRevision: state.revision,
    actionId: 'illegal',
    actionText: '',
    turnNumber: state.turn + 1,
    beats: [{ id: 'guard-line', type: 'dialogue', speakerId: 'sorn', text: '别动。', delivery: '从门边说道' }],
    ops: [
      { type: 'discoverCharacters', characterIds: ['sorn'], evidenceRefs: ['guard-line'] },
      { type: 'setSceneCast', presentCharacterIds: ['resha', 'imor', 'sorn'], evidenceRefs: ['guard-line'] },
    ],
    settlements: [],
    stopReason: 'conversation',
  };

  assert.throws(() => validateTurnDraft(state, illegal), /must be named in discovery evidence/);
  const corruptedProjection = clone(state);
  corruptedProjection.scene.presentCharacterIds.push('sorn');
  assert.equal(deriveSceneCast(corruptedProjection).includes('sorn'), false);
});

test('a revealed request stays an offer until explicit acceptance and shares one exact objective', () => {
  let state = stateAtKilnOffer();

  assert.equal(state.scene.areaId, 'kilnInterior');
  assert.deepEqual(Object.keys(state.quests), []);
  assert.equal(state.questOffers.kilnRescue.status, 'available');
  assert.equal(getOpenQuestOffer(state).questId, 'kilnRescue');
  assert.ok(deriveSceneCast(state).includes('paluo'));

  const acceptance = planTurn(state, 'accept_kiln_rescue');
  assert.equal(state.quests.kilnRescue, undefined, 'planning acceptance must not create a quest');
  assert.equal(acceptance.stopReason, 'quest-accepted');
  assert.equal(
    acceptance.ops.find(op => op.type === 'questAccept').objective,
    '把帕洛带离漏汽和坍塌范围',
  );

  state = commitTurn(state, acceptance);
  const tracked = getTrackedQuest(state);
  assert.equal(tracked.status, 'active');
  assert.equal(tracked.currentObjective, '把帕洛带离漏汽和坍塌范围');
  assert.equal(state.questOffers.kilnRescue.status, 'accepted');
});

test('the optional rescue closes once and grants its item, XP, and level-up eligibility', () => {
  const state = stateWithAcceptedRescue();
  const before = clone(state);
  const draft = planTurn(state, 'rescue_with_ward');

  assert.equal(before.quests.kilnRescue.status, 'active');
  assert.equal(before.inventory[PLAYER_ID].doublePulley, undefined);
  assert.equal(before.characters[PLAYER_ID].progression.xp, 90);
  assert.equal(draft.settlements.filter(entry => entry.kind === 'quest-completed').length, 1);
  assert.equal(
    draft.settlements.some(entry => /任务步骤完成/.test(entry.heading)),
    false,
  );

  const committed = commitTurn(state, draft);
  assert.equal(committed.quests.kilnRescue.status, 'closed');
  assert.equal(committed.quests.kilnRescue.outcome, '帕洛安全离开旧窑');
  assert.equal(committed.inventory[PLAYER_ID].doublePulley, 1);
  assert.equal(committed.characters[PLAYER_ID].progression.xp, 100);
  assert.equal(committed.characters[PLAYER_ID].progression.levelUpPending, true);
  assert.equal(committed.rewardSources.filter(id => id === 'quest-kiln-rescue').length, 1);
});

test('level-up is an explicit safe-scene choice that learns exactly one selected skill', () => {
  let state = stateAfterRescue();
  state = takeAction(state, 'go_to_willow_slope').state;
  const before = clone(state);
  const draft = planTurn(state, 'level_learn_draw_flow');

  assert.equal(before.characters[PLAYER_ID].progression.level, 1);
  assert.equal(before.characters[PLAYER_ID].abilities.includes('drawFlow'), false);
  assert.equal(before.characters[PLAYER_ID].abilities.includes('unweightStep'), false);
  assert.ok(draft.ops.some(op => op.type === 'levelUp' && op.newLevel === 2));
  assert.ok(draft.ops.some(op => op.type === 'learnSkill' && op.skillId === 'drawFlow'));

  state = commitTurn(state, draft);
  const player = state.characters[PLAYER_ID];
  assert.equal(player.progression.level, 2);
  assert.equal(player.progression.levelUpPending, false);
  assert.equal(player.progression.nextLevelXp, 240);
  assert.equal(player.abilities.includes('drawFlow'), true);
  assert.equal(player.abilities.includes('unweightStep'), false);
  assert.equal(player.vitals.max, 32);
  assert.equal(player.resources.focus.max, 14);
});

test('consumable item use is contextual and decrements exactly once', () => {
  let state = openedState();
  state = takeAction(state, 'buy_cooling_salve').state;
  state.characters[PLAYER_ID].vitals.current = 15;
  state.characters[PLAYER_ID].vitals.status = '轻度灼伤';

  const action = requireAction(state, 'use_cooling_salve');
  assert.deepEqual(action.uses, { kind: 'items', id: 'coolingSalve' });
  assert.equal(state.inventory[PLAYER_ID].coolingSalve, 1);

  const draft = planTurn(state, action.id);
  assert.equal(state.inventory[PLAYER_ID].coolingSalve, 1, 'playback draft must not consume inventory');
  state = commitTurn(state, draft);

  assert.equal(state.inventory[PLAYER_ID].coolingSalve, undefined);
  assert.equal(state.characters[PLAYER_ID].vitals.current, 21);
  assert.equal(availableIds(state).includes('use_cooling_salve'), false);
});

test('learned skills and durable tools expose contextual combat actions with correct costs', () => {
  const combat = stateAtCombat();
  const pool = deriveActionPool(combat);
  const skillAction = pool.find(action => action.id === 'combat_draw_flow');
  const toolAction = pool.find(action => action.id === 'combat_use_pulley');

  assert.deepEqual(skillAction.uses, { kind: 'abilities', id: 'drawFlow' });
  assert.deepEqual(toolAction.uses, { kind: 'items', id: 'doublePulley' });

  const skillStart = clone(combat);
  const focusBefore = skillStart.characters[PLAYER_ID].resources.focus.current;
  const afterSkill = commitTurn(skillStart, planTurn(skillStart, skillAction.id));
  assert.equal(afterSkill.characters[PLAYER_ID].resources.focus.current, focusBefore - 3);
  assert.equal(afterSkill.encounters.sluice.stage, 'advantage');

  const toolStart = clone(combat);
  const quantityBefore = toolStart.inventory[PLAYER_ID].doublePulley;
  const afterTool = commitTurn(toolStart, planTurn(toolStart, toolAction.id));
  assert.equal(afterTool.inventory[PLAYER_ID].doublePulley, quantityBefore);
  assert.equal(afterTool.encounters.sluice.stage, 'advantage');
});

test('combat can be abandoned without resolving the encounter or awarding victory XP', () => {
  const state = stateAtCombat();
  const hpBefore = state.characters[PLAYER_ID].vitals.current;
  const xpBefore = state.characters[PLAYER_ID].progression.xp;
  const rewardSourcesBefore = [...state.rewardSources];

  const draft = planTurn(state, 'retreat_from_sluice_combat');
  const committed = commitTurn(state, draft);

  assert.equal(committed.scene.areaId, 'sluiceExterior');
  assert.equal(committed.encounters.sluice.stage, 'confrontation');
  assert.equal(committed.characters[PLAYER_ID].vitals.current, hpBefore - 2);
  assert.equal(committed.characters[PLAYER_ID].progression.xp, xpBefore);
  assert.deepEqual(committed.rewardSources, rewardSourcesBefore);
  assert.deepEqual(deriveSceneCast(committed), []);
});

test('death requires explicit evidence and an identified corpse persists after leaving and returning', () => {
  let state = stateAtCombat();
  state = takeAction(state, 'combat_use_pulley').state;
  const lethal = planTurn(state, 'finish_combat_lethal');

  assert.equal(validateTurnDraft(state, lethal), true);
  const evidenceTags = new Set(lethal.beats.flatMap(beat => beat.tags || []));
  assert.ok(evidenceTags.has('fatalContact'));
  assert.ok(evidenceTags.has('bodyFall'));
  assert.ok(evidenceTags.has('deathConfirmed'));

  const invalid = clone(lethal);
  invalid.beats.forEach(beat => {
    beat.tags = (beat.tags || []).filter(tag => tag !== 'deathConfirmed');
  });
  assert.throws(() => validateTurnDraft(state, invalid));

  state = commitTurn(state, lethal);
  assert.equal(state.characters.sorn.vitals.current, 0);
  assert.equal(state.characters.sorn.vitals.status, '死亡');
  assert.deepEqual(state.corpses['corpse-sorn'], {
    id: 'corpse-sorn',
    characterId: 'sorn',
    areaId: 'pumpRoom',
    identified: true,
    state: 'present',
    createdTurn: lethal.turnNumber,
  });
  assert.ok(deriveSceneCast(state).includes('sorn'));

  state = takeAction(state, 'travel_to_town').state;
  assert.equal(state.corpses['corpse-sorn'].state, 'present');
  state = takeAction(state, 'travel_to_sluice').state;
  assert.deepEqual(deriveSceneCast(state), [], 'the completed journey must not preload the pump-room corpse');

  const approach = deriveActionPool(state).find(action => (
    !action.id.startsWith('travel_')
    && (/sluice|pump|yard|闸院|泵室/.test(`${action.id} ${action.label}`))
  ));
  assert.ok(approach, `Expected a reachable return-to-pump-room action; got: ${availableIds(state).join(', ')}`);
  state = takeAction(state, approach.id).state;

  assert.equal(state.scene.areaId, 'pumpRoom');
  assert.equal(state.corpses['corpse-sorn'].state, 'present');
  assert.ok(deriveSceneCast(state).includes('sorn'));
});

test('declining or stopping intimacy carries no relationship penalty and clears scoped grants', () => {
  const conversation = stateAtWillowConversation();
  const invited = takeAction(conversation, 'ask_resha_for_privacy').state;
  const beforeDecline = clone(invited.relationships.resha);
  const declined = takeAction(invited, 'decline_resha_privacy').state;

  assert.equal(declined.relationships.resha.trust, beforeDecline.trust);
  assert.equal(declined.relationships.resha.affection, beforeDecline.affection);
  assert.equal(declined.relationships.resha.intimacy.stage, 'declined');
  assert.deepEqual(declined.relationships.resha.intimacy.grants, { noran: [], resha: [] });
  assert.deepEqual(declined.quests, conversation.quests);

  const invitedAgain = takeAction(stateAtWillowConversation(), 'ask_resha_for_privacy').state;
  const kissing = takeAction(invitedAgain, 'accept_resha_kiss').state;
  assert.deepEqual(kissing.relationships.resha.intimacy.grants, {
    noran: ['kissing'],
    resha: ['kissing'],
  });
  const beforeStop = clone(kissing.relationships.resha);
  const stopped = takeAction(kissing, 'stop_intimacy').state;

  assert.equal(stopped.relationships.resha.trust, beforeStop.trust);
  assert.equal(stopped.relationships.resha.affection, beforeStop.affection);
  assert.deepEqual(stopped.relationships.resha.intimacy.grants, { noran: [], resha: [] });
  assert.ok(['stopped', 'closed'].includes(stopped.relationships.resha.intimacy.stage));
  assert.deepEqual(stopped.quests, kissing.quests);

  const scopedInvite = takeAction(stateAtWillowConversation(), 'ask_resha_for_privacy').state;
  const scopedKiss = takeAction(scopedInvite, 'accept_resha_kiss').state;
  const beforeLeaving = clone(scopedKiss.relationships.resha);
  const afterLeaving = takeAction(scopedKiss, 'travel_to_sluice').state;
  assert.equal(afterLeaving.relationships.resha.trust, beforeLeaving.trust);
  assert.equal(afterLeaving.relationships.resha.affection, beforeLeaving.affection);
  assert.equal(afterLeaving.relationships.resha.intimacy.stage, 'ended');
  assert.equal(afterLeaving.relationships.resha.intimacy.sceneAreaId, null);
  assert.deepEqual(afterLeaving.relationships.resha.intimacy.grants, { noran: [], resha: [] });
  assert.equal(afterLeaving.relationships.resha.intimacy.lastChoice, 'left-scene');
});

test('committing the same draft twice is idempotent', () => {
  const state = openedState();
  const draft = planTurn(state, 'help_imor_with_breakfast');
  const once = commitTurn(state, draft);
  const twice = commitTurn(once, draft);

  assert.deepEqual(twice, once);
  assert.equal(twice.history.filter(entry => entry.commitId === draft.id).length, 1);
});

test('each planned turn begins with a player-action recap in the narrative', () => {
  const state = openedState();
  const draft = planTurn(state, 'buy_cooling_salve');

  assert.equal(draft.beats[0].type, 'narration');
  assert.deepEqual(draft.beats[0].tags, ['playerActionRecap']);
  assert.equal(draft.beats[0].text, '诺岚走到门外的药摊前，买下一罐凉灰膏。');
  assert.equal(draft.beats[1].id, 'buy-salve-1');
});

test('all static demo definitions and action references validate', () => {
  assert.equal(validateDefinitions(), true);
});
