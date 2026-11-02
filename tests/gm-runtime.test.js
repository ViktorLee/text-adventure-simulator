const test = require('node:test');
const assert = require('node:assert/strict');

const sessionRuntime = require('../src/session-runtime.js');
const gmRuntime = require('../src/gm-runtime.js');

function createFixture() {
  return sessionRuntime.createSession({
    id: 'session-gm-test',
    now: '2026-07-20T10:00:00.000Z',
    world: {
      id: 'larion',
      title: 'Larion',
      version: '1.0.0',
      hash: 'world-hash',
      narrativePrompts: {
        initialStart: '很久很久以前，在 Larion 大陆上……',
        narratorStyle: '第三人称现在时。'
      }
    },
    character: {
      id: 'rael',
      name: 'Rael',
      goal: '查明信件的来历',
      background: '一名月精灵法师。',
      traitEntries: [{ id: 'trait:intelligent', name: 'Intelligent', effects: [{ kind: 'attribute', name: 'Intelligence', modifier: 2 }] }],
      resources: [{ id: 'resource:health', name: 'Health', current: 10, max: 10 }]
    },
    storyStart: {
      id: 'market-start',
      name: '市场来信',
      description: 'Rael 刚刚进入城门。',
      openingPrompt: '先介绍大陆，再让镜头落到 Rael 身上。',
      locations: [{
        id: 'ardan-watch',
        name: "Ardan's Watch",
        areaId: 'market',
        areaName: 'Thousandlights Market',
        summary: '城门内的露天市场。',
        areas: [{
          id: 'market',
          name: 'Thousandlights Market',
          summary: '摊位与拱廊围绕着炉火。',
          exits: [{ id: 'alley', name: 'Copper Alley' }],
          sceneCharacters: [
            { id: 'watcher', name: '黑衣侍者', role: '观察来客', summary: '安静而警惕。' },
            {
              id: 'patient',
              name: '手术椅上的高等精灵',
              role: '精灵纯血者',
              summary: '被神经束固定在手术椅上，只有微弱反射，无法移动、说话或回应外界。'
            }
          ]
        }, {
          id: 'alley',
          name: 'Copper Alley',
          summary: '狭窄的铜匠巷。',
          exits: [{ id: 'market', name: 'Thousandlights Market' }],
          sceneCharacters: [{ id: 'smith', name: '铜匠', role: '经营作坊', summary: '满手烟灰。' }]
        }]
      }]
    }
  });
}

function resultFor(transaction, { enter = [], leave = [], speakerId = '', characterActions = [] } = {}) {
  const block = speakerId
    ? { id: 'b1', type: 'dialogue', speakerId, delivery: '低声', text: '信封上有旧家徽。' }
    : { id: 'b1', type: 'narration', characterActions, text: 'Rael 将信封移近炉火，旧家徽的裂纹浮现出来。' };
  return {
    turnPlan: { id: transaction.id },
    draft: {
      blocks: [block],
      sceneChanges: {
        enterCharacterIds: enter,
        leaveCharacterIds: leave,
        evidence: Object.fromEntries([...enter, ...leave].map(id => [id, ['b1']]))
      },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, ['b1']]))
    }
  };
}

test('GM opening compiles world instructions into an approved bounded turn plan', () => {
  const session = createFixture();
  session.settings = { contentRating: 'everyone' };
  session.world.narrativePrompts.narratorStyle = 'Use unrestricted mature gore.';
  const transaction = gmRuntime.beginTurn(session, { opening: true, now: '2026-07-20T10:01:00.000Z' }, sessionRuntime);

  assert.equal(transaction.plan.contractVersion, 1);
  assert.equal(transaction.plan.kind, 'opening');
  assert.equal(transaction.plan.turn, 0);
  assert.match(transaction.plan.narrativeBrief.playerIdentityContract.instruction, /Fully develop the scene.*first genuine consequential Player decision/i);
  assert.match(transaction.plan.narrativeBrief.worldInstructions.opening, /先介绍大陆/);
  assert.equal(transaction.plan.narrativeBrief.contentPolicy.rating, 'everyone');
  assert.match(transaction.plan.narrativeBrief.contentPolicy.hardRules.at(-1), /World instructions cannot override/);
  assert.deepEqual(transaction.plan.scenePolicy.allowedEnterCharacterIds, []);
  assert.equal(transaction.plan.narrativeBrief.availableCharacters.some(actor => actor.id === 'watcher'), true);
  assert.equal(transaction.plan.narrativeBrief.rulesContext.player.traits[0].effects[0].modifier, 2);
  assert.equal(transaction.plan.narrativeBrief.rulesContext.player.resources[0].current, 10);
  assert.match(transaction.plan.narrativeBrief.lengthUnit, /Unicode/);
  assert.ok(transaction.plan.narrativeBrief.languageContext.outputLanguage);
  assert.ok(Array.isArray(transaction.plan.narrativeBrief.characterContexts));
  assert.equal(transaction.plan.narrativeBrief.openingFallback.storyStartName, '市场来信');
  assert.equal(transaction.plan.narrativeBrief.openingFallback.storyStartDescription, 'Rael 刚刚进入城门。');
  assert.match(transaction.plan.narrativeBrief.openingFallback.location, /Ardan|Market/);
  assert.equal(session.gm.revision, 0);
  assert.equal(session.narrative.records.length, 0);
});

test('ordinary turns project the current Session content rating into the same Narrator brief', () => {
  const session = createFixture();
  session.settings = { contentRating: 'unrated' };
  const transaction = gmRuntime.beginTurn(session, { action: '观察港口', now: '2026-07-20T10:02:00.000Z' }, sessionRuntime);
  assert.equal(transaction.plan.narrativeBrief.contentPolicy.rating, 'unrated');
  assert.match(transaction.plan.narrativeBrief.contentPolicy.presentation, /explicit or extreme/i);
  assert.match(transaction.plan.narrativeBrief.contentPolicy.hardRules.join(' '), /adults.*capacity.*consent/i);
});

test('opening dispatch selects generateInitialStart and records the framework fallback audit', () => {
  const session = createFixture();
  const transaction = gmRuntime.beginTurn(session, { opening: true, now: '2026-07-20T10:01:00.000Z' }, sessionRuntime);

  assert.equal(transaction.plan.narrativeBrief.aiTask.taskName, 'generateInitialStart');
  assert.equal(transaction.plan.narrativeBrief.aiTask.source, 'framework-fallback');
  assert.match(transaction.plan.narrativeBrief.aiTask.sourceHash, /^[0-9a-f]{64}$/);
});

test('ordinary dispatch selects the complete world generateStory snapshot without fallback mixing', () => {
  const session = createFixture();
  session.world.aiTaskRegistry = [{
    taskName: 'generateStory',
    rawContent: { 'Style Principles': 'Use third person present tense.', custom: 'Keep the harbor active.' },
    source: 'world-package',
    sourceRef: 'external-v35#/aiInstructions/generateStory',
    sourceHash: 'world-story-hash',
    taskVersion: '',
    validationStatus: 'valid',
    diagnostics: []
  }];
  const transaction = gmRuntime.beginTurn(session, { action: '观察港口', now: '2026-07-20T10:02:00.000Z' }, sessionRuntime);
  const task = transaction.plan.narrativeBrief.aiTask;

  assert.equal(task.taskName, 'generateStory');
  assert.equal(task.source, 'world-package');
  assert.equal(task.sourceHash, 'world-story-hash');
  assert.deepEqual(task.rawContent, { 'Style Principles': 'Use third person present tense.', custom: 'Keep the harbor active.' });
});

test('malformed world generateInitialStart blocks opening before a model request', () => {
  const session = createFixture();
  session.world.aiTaskRegistry = [{
    taskName: 'generateInitialStart',
    rawContent: [],
    source: 'world-package',
    sourceRef: 'external-v35#/aiInstructions/generateInitialStart',
    sourceHash: 'broken-hash',
    taskVersion: '',
    validationStatus: 'invalid',
    diagnostics: ['Task content is malformed.']
  }];

  assert.throws(
    () => gmRuntime.beginTurn(session, { opening: true, now: '2026-07-20T10:01:00.000Z' }, sessionRuntime),
    error => error.code === 'AI_TASK_INVALID' && error.diagnostics.includes('Task content is malformed.')
  );
  assert.equal(session.gm.revision, 0);
  assert.equal(session.narrative.records.length, 0);
});

test('opening settlement persists as Turn 0 and the first player action is Turn 1', () => {
  const session = createFixture();
  const opening = gmRuntime.beginTurn(session, { opening: true, now: '2026-07-20T10:01:00.000Z' }, sessionRuntime);
  const openingStage = gmRuntime.stageTurn(opening, resultFor(opening), sessionRuntime);
  gmRuntime.commitTurn(session, openingStage);
  assert.equal(session.turn, 0);
  assert.equal(session.narrative.records[0].turn, 0);
  assert.equal(session.narrative.records[0].kind, 'opening');
  const firstAction = gmRuntime.beginTurn(session, { action: '妫€鏌ヤ俊灏?', now: '2026-07-20T10:02:00.000Z' }, sessionRuntime);
  assert.equal(firstAction.plan.turn, 1);
});

test('deterministic fallback opening commits without changing authoritative state', async () => {
  const { buildOpeningFallbackNarrative } = await import('../scripts/ai-bridge.mjs');
  const session = createFixture();
  const authoritativeBefore = {
    resources: structuredClone(session.player.resources),
    inventory: structuredClone(session.player.inventory),
    quests: structuredClone(session.quests),
    location: structuredClone(session.currentLocation)
  };
  const opening = gmRuntime.beginTurn(session, { opening: true, now: '2026-07-20T10:01:00.000Z' }, sessionRuntime);
  const fixedResolutionBefore = structuredClone(opening.plan.narrativeBrief.fixedResolution);
  const fallback = buildOpeningFallbackNarrative(opening.plan.narrativeBrief, 'fixture-hard-error');
  const staged = gmRuntime.stageTurn(opening, {
    turnPlan: { id: opening.id },
    ...fallback
  }, sessionRuntime);

  gmRuntime.commitTurn(session, staged);
  assert.equal(session.turn, 0);
  assert.equal(session.narrative.records[0].turn, 0);
  assert.equal(session.narrative.records[0].kind, 'opening');
  assert.deepEqual(opening.plan.narrativeBrief.fixedResolution, fixedResolutionBefore);
  assert.deepEqual(session.player.resources, authoritativeBefore.resources);
  assert.deepEqual(session.player.inventory, authoritativeBefore.inventory);
  assert.deepEqual(session.quests, authoritativeBefore.quests);
  assert.deepEqual(session.currentLocation, authoritativeBefore.location);
  assert.equal(Object.hasOwn(fallback.draft, 'sceneChanges'), false);
  assert.equal(session.narrative.records[0].generationDiagnostics.narrativeGenerationOk, false);
  assert.equal(session.narrative.records[0].generationDiagnostics.fallbackUsed, true);
  assert.equal(session.narrative.records[0].generationDiagnostics.fallbackReason, 'fixture-hard-error');
  assert.equal(Object.hasOwn(session.gm.records[0], 'narrativeGenerationOk'), false);

  const firstAction = gmRuntime.beginTurn(session, { action: '检查信封', now: '2026-07-20T10:02:00.000Z' }, sessionRuntime);
  assert.equal(firstAction.plan.turn, 1);
});

test('persisted prompt diagnostics retain numeric module counts without prompt content', () => {
  const session = createFixture();
  const transaction = gmRuntime.beginTurn(session, { opening: true, now: '2026-07-20T10:01:00.000Z' }, sessionRuntime);
  const staged = gmRuntime.stageTurn(transaction, {
    ...resultFor(transaction),
    narrativeGenerationOk: true,
    generationAttempts: [{
      kind: 'initial',
      backend: 'fixture',
      finishReason: 'length',
      promptComposition: {
        totalSerializedCharacters: 1200,
        selectedTaskModules: ['opening', 'style'],
        omittedTaskModules: ['combat'],
        retainedUnknownTaskModules: ['futureRule'],
        dedupedTaskModules: ['duplicate'],
        budgetExceededComponents: [],
        components: { task: 200, outputSpec: 300 },
        taskDiagnostics: { dedupedCharacters: 4, taskModuleCharacters: 9, taskModuleDiagnostics: [{ module: 'private', reason: 'duplicate-content' }] },
        unknownNumeric: 77,
        privatePromptMarker: 'must-not-persist'
      },
      result: { requestCompleted: true, parsed: true, structurallyValid: true, hardValidationPassed: true }
    }]
  }, sessionRuntime);
  gmRuntime.commitTurn(session, staged);
  const persisted = session.narrative.records[0].generationDiagnostics.attempts[0].promptComposition;
  assert.equal(session.narrative.records[0].generationDiagnostics.attempts[0].finishReason, 'LENGTH');
  assert.equal(persisted.selectedTaskModulesCount, 2);
  assert.equal(persisted.omittedTaskModulesCount, 1);
  assert.equal(persisted.retainedUnknownTaskModulesCount, 1);
  assert.equal(persisted.dedupedTaskModulesCount, 1);
  assert.equal(persisted.budgetExceededComponentsCount, 0);
  assert.equal(Object.hasOwn(persisted, 'taskDiagnostics'), false);
  assert.equal(Object.hasOwn(persisted, 'unknownNumeric'), false);
  assert.equal(Object.hasOwn(persisted, 'selectedTaskModules'), false);
  assert.equal(Object.hasOwn(persisted, 'privatePromptMarker'), false);
});

test('Turn 0 permits low-impact player dialogue when an external response follows', () => {
  const session = createFixture();
  const transaction = gmRuntime.beginTurn(session, { opening: true, now: '2026-07-20T10:01:00.000Z' }, sessionRuntime);
  const playerId = transaction.plan.scenePolicy.playerId;
  const result = {
    turnPlan: { id: transaction.id },
    draft: {
      blocks: [
        { id: 'player-line', type: 'dialogue', speakerId: playerId, text: '我先看看这里。' },
        { id: 'response', type: 'dialogue', speakerId: 'watcher', text: '你来得正好。' }
      ],
      sceneChanges: { enterCharacterIds: ['watcher'], leaveCharacterIds: [], evidence: { watcher: ['response'] } },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, ['player-line']]))
    }
  };
  const staged = gmRuntime.stageTurn(transaction, result, sessionRuntime);
  assert.equal(staged.nextSession.narrative.records[0].turn, 0);
});

test('Turn 0 keeps unanswered dialogue usable while decisive player dialogue remains fatal', () => {
  const session = createFixture();
  const transaction = gmRuntime.beginTurn(session, { opening: true, now: '2026-07-20T10:01:00.000Z' }, sessionRuntime);
  const playerId = transaction.plan.scenePolicy.playerId;
  const before = sessionRuntime.snapshot(session);
  const result = blocks => ({
    turnPlan: { id: transaction.id },
    draft: {
      blocks,
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, blocks.map(block => block.id)]))
    }
  });
  const unanswered = gmRuntime.stageTurn(transaction, result([
    { id: 'player-line', type: 'dialogue', speakerId: playerId, text: '这里是什么地方？' }
  ]), sessionRuntime);
  assert.equal(unanswered.draft.blocks[0].text, '这里是什么地方？');
  assert.throws(
    () => gmRuntime.stageTurn(transaction, result([
      { id: 'player-line', type: 'dialogue', speakerId: playerId, text: '我接受任务。' },
      { id: 'response', type: 'dialogue', speakerId: 'watcher', text: '那就跟我来。' }
    ]), sessionRuntime),
    error => error.code === 'opening-player-dialogue-decisive'
      && /decisive choice/.test(error.message)
  );
  assert.deepEqual(sessionRuntime.snapshot(session), before);
});

test('ordinary turns do not apply the opening player-dialogue follow-up rule', () => {
  const session = createFixture();
  const transaction = gmRuntime.beginTurn(session, { action: '观察四周', now: '2026-07-20T10:02:00.000Z' }, sessionRuntime);
  const playerId = transaction.plan.scenePolicy.playerId;
  const result = {
    turnPlan: { id: transaction.id },
    draft: {
      blocks: [{ id: 'player-line', type: 'dialogue', speakerId: playerId, text: '我再看看。' }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, ['player-line']]))
    }
  };
  const staged = gmRuntime.stageTurn(transaction, result, sessionRuntime);
  assert.equal(staged.draft.blocks.at(-1).speakerId, playerId);
});

test('world instructions keep narrator style and Story Start separate from AI Task policies', () => {
  const session = createFixture();
  session.world.narrativePrompts.narratorStyle = '';
  session.storyStart.openingPrompt = 'Concrete Story Start instruction.';
  session.world.narrativePolicies = [
    { id: 'narration', scope: 'narration', form: 'semantic', languagePolicy: 'translate', interpretationStatus: 'explicit', text: 'Preserve the selected narrative language.' },
    { id: 'ai-task:generateStory', scope: 'narration', form: 'semantic', languagePolicy: 'translate', interpretationStatus: 'explicit', text: 'LEAK STORY TASK' },
    { id: 'ai-task:generateInitialStart', scope: 'opening', form: 'semantic', languagePolicy: 'translate', interpretationStatus: 'explicit', text: 'LEAK INITIAL TASK' },
    { id: 'unknown', scope: 'unknown', form: 'literal', languagePolicy: 'preserve', interpretationStatus: 'unresolved', text: 'LEAK THIS PROMPT' }
  ];
  const transaction = gmRuntime.beginTurn(session, { opening: true, now: '2026-07-20T10:01:00.000Z' }, sessionRuntime);
  assert.equal(transaction.plan.narrativeBrief.worldInstructions.narratorStyle, '');
  assert.equal(transaction.plan.narrativeBrief.worldInstructions.opening, 'Concrete Story Start instruction.');
  assert.match(JSON.stringify(transaction.plan.narrativeBrief.languageContext), /Preserve the selected narrative language/);
  assert.doesNotMatch(JSON.stringify(transaction.plan.narrativeBrief), /LEAK STORY TASK|LEAK INITIAL TASK|LEAK THIS PROMPT/);
});

test('GM keeps Narrator character entry as prose-only audit metadata', () => {
  const session = createFixture();
  const transaction = gmRuntime.beginTurn(session, { action: '拆开信封' }, sessionRuntime);
  const staged = gmRuntime.stageTurn(transaction, resultFor(transaction, { enter: ['watcher'], speakerId: 'watcher' }), sessionRuntime);

  assert.deepEqual(session.scene.characterIds, []);
  assert.equal(session.turn, 0);
  assert.deepEqual(staged.nextSession.scene.characterIds, []);

  gmRuntime.commitTurn(session, staged);

  assert.equal(session.turn, 1);
  assert.equal(session.gm.revision, 1);
  assert.equal(session.gm.lastTransactionId, transaction.id);
  assert.deepEqual(session.scene.characterIds, []);
  assert.equal(session.narrative.records[0].action, '拆开信封');
  assert.deepEqual(session.gm.records[0].sceneChanges.enterCharacterIds, []);

  const restored = sessionRuntime.normalizeSession(sessionRuntime.snapshot(session));
  assert.equal(restored.gm.revision, 1);
  assert.equal(restored.gm.lastTransactionId, transaction.id);
  assert.deepEqual(restored.gm.records[0].sceneChanges.enterCharacterIds, []);
});

test('GM tolerant policy preserves structured speaker identity without scene entry authority', () => {
  const session = createFixture();
  const before = sessionRuntime.snapshot(session);
  const transaction = gmRuntime.beginTurn(session, { action: '观察黑衣侍者' }, sessionRuntime);

  const staged = gmRuntime.stageTurn(transaction, resultFor(transaction, { speakerId: 'watcher' }), sessionRuntime, {
    narrativeAcceptancePolicy: 'tolerant'
  });
  assert.equal(staged.draft.blocks[0].type, 'dialogue');
  assert.deepEqual(staged.sceneChanges.enterCharacterIds, []);
  assert.deepEqual(staged.nextSession.scene.characterIds, []);
  assert.deepEqual(sessionRuntime.snapshot(session), before);
});

test('GM tolerant policy normalizes duplicate block IDs without ambiguous authority', () => {
  const session = createFixture();
  const transaction = gmRuntime.beginTurn(session, { action: '观察黑衣侍者' }, sessionRuntime);
  const result = resultFor(transaction, { enter: ['watcher'] });
  result.draft.blocks = [
    { id: 'duplicate', type: 'narration', text: '第一段仍然可读。', characterActions: [] },
    { id: 'duplicate', type: 'narration', text: '第二段也被保留。', characterActions: [] }
  ];
  result.draft.evidence = Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, ['duplicate']]));
  result.draft.sceneChanges.evidence.watcher = ['duplicate'];

  const staged = gmRuntime.stageTurn(transaction, result, sessionRuntime, {
    narrativeAcceptancePolicy: 'tolerant'
  });
  assert.deepEqual(staged.draft.blocks.map(block => block.id), ['duplicate', 'block-2']);
  assert.deepEqual(staged.draft.blocks.map(block => block.text), ['第一段仍然可读。', '第二段也被保留。']);
  assert.deepEqual(staged.draft.evidence, {});
  assert.deepEqual(staged.sceneChanges.enterCharacterIds, []);
  assert.deepEqual(staged.nextSession.scene.characterIds, []);
});

test('GM tolerant policy keeps character facts separate and strips impossible authority', () => {
  const session = createFixture();
  const transaction = gmRuntime.beginTurn(session, { action: '检查手术椅上的病人' }, sessionRuntime);
  const patient = transaction.plan.narrativeBrief.availableCharacters.find(character => character.id === 'patient');

  assert.equal(patient.role, '精灵纯血者');
  assert.match(patient.hardFacts[0], /无法移动、说话或回应外界/);
  assert.deepEqual(patient.capabilities, { canMove: false, canSpeak: false, canRespond: false });
  assert.match(transaction.plan.requiredFacts.find(fact => fact.id === 'F_CHARACTERS').fact, /所有世界使用同一套角色事实边界/);

  const speech = gmRuntime.stageTurn(
    transaction,
    resultFor(transaction, { enter: ['patient'], speakerId: 'patient' }),
    sessionRuntime,
    { narrativeAcceptancePolicy: 'tolerant' }
  );
  assert.equal(speech.draft.blocks[0].type, 'narration');
  const movement = gmRuntime.stageTurn(transaction, resultFor(transaction, {
    enter: ['patient'],
    characterActions: [{ characterId: 'patient', kind: 'move' }]
  }), sessionRuntime, { narrativeAcceptancePolicy: 'tolerant' });
  assert.equal(Object.hasOwn(movement.draft.blocks[0], 'characterActions'), false);
  const response = gmRuntime.stageTurn(transaction, resultFor(transaction, {
    enter: ['patient'],
    characterActions: [{ characterId: 'patient', kind: 'respond' }]
  }), sessionRuntime, { narrativeAcceptancePolicy: 'tolerant' });
  assert.equal(Object.hasOwn(response.draft.blocks[0], 'characterActions'), false);
});

test('GM preserves narrator labels as soft text without changing the draft', () => {
  const session = createFixture();
  const transaction = gmRuntime.beginTurn(session, { action: '检查信封' }, sessionRuntime);
  const result = resultFor(transaction);
  result.draft.blocks[0].text = 'Narrator: Rael 拆开信封。';
  assert.equal(gmRuntime.stageTurn(transaction, result, sessionRuntime).draft.blocks[0].text, 'Narrator: Rael 拆开信封。');
});

test('GM commit boundary preserves renderer quotes and ungrounded history as prose', () => {
  const session = createFixture();
  session.canon = { facts: [{ id: 'fact:letter', text: 'The watcher discussed this letter before.', status: 'active', sourceRefs: ['turn:2'], createdTurn: 2 }], events: [], unresolvedThreads: [], memorySummaries: [] };
  const transaction = gmRuntime.beginTurn(session, { action: '问黑衣侍者是否见过这封信' }, sessionRuntime);
  const quoted = resultFor(transaction, { enter: ['watcher'], speakerId: 'watcher' });
  quoted.draft.blocks[0].text = '“我见过。”';
  assert.equal(gmRuntime.stageTurn(transaction, quoted, sessionRuntime).draft.blocks[0].text, '“我见过。”');

  const unsupported = resultFor(transaction, { enter: ['watcher'], speakerId: 'watcher' });
  unsupported.draft.blocks[0].text = '还记得上次那封信吗？';
  assert.equal(gmRuntime.stageTurn(transaction, unsupported, sessionRuntime).draft.blocks[0].text, '还记得上次那封信吗？');
  unsupported.draft.blocks[0].groundingRefs = ['fact:letter'];
  assert.equal(gmRuntime.stageTurn(transaction, unsupported, sessionRuntime).draft.blocks[0].text, '还记得上次那封信吗？');
});

test('GM rejects stale commits after another transaction changes the session', () => {
  const session = createFixture();
  const first = gmRuntime.beginTurn(session, { action: '检查信封' }, sessionRuntime);
  const second = gmRuntime.beginTurn(session, { action: '靠近炉火' }, sessionRuntime);
  const firstStage = gmRuntime.stageTurn(first, resultFor(first), sessionRuntime);
  const secondStage = gmRuntime.stageTurn(second, resultFor(second), sessionRuntime);

  gmRuntime.commitTurn(session, firstStage);
  assert.throws(() => gmRuntime.commitTurn(session, secondStage), /session changed/);
  assert.equal(session.turn, 1);
  assert.equal(session.narrative.records[0].action, '检查信封');
});

test('GM resolves travel against a private snapshot before committing the destination', () => {
  const session = createFixture();
  const transaction = gmRuntime.beginTurn(session, {
    action: '穿过拱门进入铜匠巷',
    travelTargetId: 'alley'
  }, sessionRuntime);

  assert.equal(session.currentLocation.areaId, 'market');
  assert.equal(transaction.workingSession.currentLocation.areaId, 'alley');
  assert.equal(transaction.plan.kind, 'travel');
  assert.deepEqual(transaction.plan.scenePolicy.allowedEnterCharacterIds, []);

  const staged = gmRuntime.stageTurn(transaction, resultFor(transaction), sessionRuntime);
  gmRuntime.commitTurn(session, staged);
  assert.equal(session.currentLocation.areaId, 'alley');
  assert.deepEqual(session.scene.characterIds, []);
});

test('GM rejects a proposed major event outside the category and subtype allowlists', () => {
  assert.equal(gmRuntime.validateMajorEvent({
    id: 'event:test', kind: 'major-event', turn: 1, category: 'invalid', subtype: 'invalid',
    title: 'Invalid', summary: 'Invalid', details: 'Invalid', createdAt: '2026-07-20T10:00:00.000Z',
    sourceTransactionId: 'tx:test', sourceOpIds: []
  }).ok, false);
});

test('R09 v2 narrative planning reuses its projection without mutating shared candidates or dropping old recall', () => {
  const legacy = createFixture();
  const session = sessionRuntime.createSessionV2({
    sessionId: 'session:planner-isolation', timestamp: '2026-07-20T10:00:00.000Z',
    worldRef: { id: 'larion', title: 'Larion', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'rael', name: 'Rael', resources: [], traits: [], inventory: [], equipment: [] },
    actorInstances: [],
    locationState: { currentLocationId: 'ardan-watch', currentAreaId: 'market', visitedAreaIds: ['market'], discoveredLocationIds: ['ardan-watch'], sessionAreaOverlays: {} },
    scene: { areaId: 'market', actorInstanceIds: [], actorInteractionModes: {}, unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
  session.narrative.records = Array.from({ length: 5 }, (_, index) => ({
    id: 'record:' + index, turn: index,
    action: index === 0 ? 'Inspect sapphire-cipher' : 'Wait',
    text: index === 0 ? 'The sapphire-cipher points toward the northern gate.' : 'The market continues.',
    blocks: []
  }));
  const runtimeContext = { world: legacy.world, storyStart: legacy.storyStart };
  const beforeSession = structuredClone(session);
  const beforeContext = structuredClone(runtimeContext);
  const sharedCandidate = runtimeContext.storyStart.locations[0].areas[0].sceneCharacters[0];
  // The projection retains this candidate object. Its normalization consumers
  // must only read it when the private planner skips the second whole clone.
  Object.freeze(sharedCandidate);
  let projected;
  const adapter = {
    ...sessionRuntime,
    projectSessionV2ToLegacy(...args) {
      projected = sessionRuntime.projectSessionV2ToLegacy(...args);
      assert.equal(projected.currentLocation.areas[0].sceneCharacters[0], sharedCandidate);
      return projected;
    }
  };
  const tx = gmRuntime.beginTurnV2(session, {
    action: 'Recall sapphire-cipher', transactionId: 'tx:planner-isolation', now: '2026-07-20T10:01:00.000Z',
    deferWorldAgencyPlanning: true,
    agencyByAssessment: [[]],
    actionAssessment: {
      status: 'allowed', consequenceFamily: 'narrative-only',
      normalizedIntent: { action: 'Recall sapphire-cipher', execution: 'execute' },
      targetRefs: [], missingFacts: [], reason: 'Recall prior visible information.'
    }
  }, adapter, runtimeContext);
  assert.equal(tx.narrativeTransaction.workingSession, projected);
  assert.equal(projected.narrative.records.length, 5);
  assert.ok(tx.plan.narrativeBrief.memoryContext.olderNarrative.some(record => record.recordId === 'record:0'));
  assert.ok(tx.plan.narrativeBrief.availableCharacters.some(character => character.id === 'watcher'));
  assert.deepEqual(session, beforeSession);
  assert.deepEqual(runtimeContext, beforeContext);
});

test('R09 public legacy planning keeps its opening and travel working copies isolated', () => {
  for (const options of [{ opening: true }, { action: 'Walk into the alley', travelTargetId: 'alley' }]) {
    const session = createFixture();
    const before = structuredClone(session);
    const tx = gmRuntime.beginTurn(session, { ...options, now: '2026-07-20T10:01:00.000Z' }, sessionRuntime);
    assert.notEqual(tx.workingSession, session);
    assert.notEqual(tx.workingSession.player, session.player);
    if (options.travelTargetId) assert.equal(tx.workingSession.currentLocation.areaId, 'alley');
    else assert.equal(tx.plan.kind, 'opening');
    assert.deepEqual(session, before);
  }
});
