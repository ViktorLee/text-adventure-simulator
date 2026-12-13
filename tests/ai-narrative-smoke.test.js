const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

test('AI smoke scenarios build bounded narrator messages', async () => {
  const { buildCodexPrompt, buildMessages, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  for (const scenario of Object.values(scenarios)) {
    const messages = buildMessages(scenario);
    assert.equal(messages.length, 2);
    assert.equal(messages[0].role, 'system');
    assert.match(messages[0].content, /compact prompt envelope/i);
    assert.match(messages[0].content, /outputSpec/);
    assert.match(messages[0].content, /Present Actors may answer or react/i);
    assert.doesNotMatch(messages[0].content, /third person present tense/i);
    assert.equal(messages[1].role, 'user');
    assert.ok(messages[1].content.includes(scenario.playerAction));
    assert.ok(messages[1].content.includes(scenario.stopCondition));
    const payload = JSON.parse(messages[1].content);
    assert.deepEqual(Object.keys(payload), [
      'task', 'before', 'playerIntent', 'resolvedResult', 'after',
      'softContinuity', 'narrativeGuidance', 'authorityBoundary', 'outputSpec'
    ]);
    assert.equal(payload.task.taskName, 'generateStory');
    assert.deepEqual(payload.task.policy, {});
    assert.equal(payload.outputSpec.format, 'Return exactly one JSON object.');
    assert.ok(Object.hasOwn(payload.outputSpec.blocks, 'narration'));
    assert.ok(Object.hasOwn(payload.outputSpec.blocks, 'dialogue'));
    assert.ok(payload.narrativeGuidance.beat.length > 0);
    assert.equal(Object.hasOwn(payload, 'narrativeDraftContract'), false);
    assert.equal(Object.hasOwn(payload, 'effectiveAiTask'), false);
    assert.equal(Object.hasOwn(payload, 'sourceHash'), false);
    assert.equal(payload.playerIntent.source, 'free-text');
    const codexPrompt = buildCodexPrompt(scenario);
    assert.ok(codexPrompt.includes('不要调用工具'));
    assert.ok(codexPrompt.includes(scenario.playerAction));
  }
});

test('Narrator system prompt separates Player speech source from output-language rendering', async () => {
  const { narratorSystemPrompt } = await import('../scripts/ai-narrative-smoke.mjs');
  assert.match(narratorSystemPrompt, /Player speech source text is trusted Player intent evidence/i);
  assert.match(narratorSystemPrompt, /narrativeGuidance\.language.*requested output language/i);
  assert.match(narratorSystemPrompt, /narrativeGuidance\.literalPreserve/i);
  assert.match(narratorSystemPrompt, /spoken claim.*Canon authority/i);
  assert.doesNotMatch(narratorSystemPrompt, /Player speech may be performed exactly/i);
});

test('Narrator contract uses turn-local Actor refs and reserves proposal refs separately', async () => {
  const { buildMessages, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const messages = buildMessages(scenarios.shopping);
  const requestText = messages.map(message => message.content).join('\n');
  const payload = JSON.parse(messages[1].content);
  assert.deepEqual(payload.outputSpec.actorRefs, ['nolan', 'vendor']);
  assert.deepEqual(payload.authorityBoundary.actorRefs, ['nolan', 'vendor']);
  assert.match(payload.authorityBoundary.dynamicActorProposal, /independent identity\/action/i);
  assert.match(payload.authorityBoundary.dynamicActorProposal, /separate targeting\/addressing/i);
  assert.doesNotMatch(payload.authorityBoundary.dynamicActorProposal, /Do not add Actor proposals/);
  assert.match(requestText, /actor ref or proposal ref/);
  assert.doesNotMatch(requestText, /sourceHash|sourceRef|validationStatus|aiTaskRegistry/);
});

test('Narrator receives authoritative continuity and ordered action performance guidance', async () => {
  const { buildMessages, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const authoritativeChangesSinceLastNarrative = {
    changes: [{ kind: 'equipment.equip', itemName: 'Dagger', equipped: true }]
  };
  const actionPerformanceContext = {
    validatedMethod: 'Draw, close distance, and strike once.',
    primaryRuleAction: { maximumCount: 1, outcome: 'success' },
    enactmentOrder: ['physical method', 'authority boundary', 'momentary reaction', 'concrete situation']
  };
  const messages = buildMessages({
    ...scenarios.combat,
    authoritativeChangesSinceLastNarrative,
    actionPerformanceContext
  });
  const payload = JSON.parse(messages[1].content);
  assert.deepEqual(payload.before.committedChanges, {
    changes: [{ kind: 'equipment.equip', itemName: 'Dagger', equipped: true }],
    instruction: ''
  });
  assert.equal(payload.playerIntent.method, actionPerformanceContext.validatedMethod);
  assert.equal(payload.resolvedResult.outcome.outcome, 'success');
  assert.match(payload.authorityBoundary.permanentState, /resolved result and Reducer/i);
  assert.match(payload.authorityBoundary.actorResponse, /may answer or react/i);
  assert.equal(payload.narrativeGuidance.beat.length, scenarios.combat.requiredFacts.length);
});

test('prompt composition diagnostics contain numeric sizes without prompt content', async () => {
  const { promptCompositionDiagnostics, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const marker = 'PRIVATE_PROMPT_MARKER';
  const diagnostics = promptCompositionDiagnostics({
    ...scenarios.shopping,
    worldInstructions: { custom: marker }
  });
  assert.equal(Number.isInteger(diagnostics.totalSerializedCharacters), true);
  assert.equal(Number.isInteger(diagnostics.systemCharacters), true);
  assert.equal(Number.isInteger(diagnostics.userCharacters), true);
  assert.equal(Object.values(diagnostics.components).every(Number.isInteger), true);
  assert.equal(JSON.stringify(diagnostics).includes(marker), false);
});

test('Narrator prompt composition keeps one Actor view, one hard Scene, and one performed-action view', async () => {
  const { promptCompositionDiagnostics, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const stableActor = {
    id: 'actor:stable:guide',
    entityId: 'npc:guide',
    name: 'Guide',
    role: 'Keeper of the old road',
    summary: 'A trusted guide with a deliberately repeated descriptive payload for prompt-size comparison.'.repeat(4),
    currentDesire: 'Keep the traveler away from the flooded crossing.'
  };
  const legacy = {
    ...scenarios.conversation,
    foregroundCharacters: [stableActor],
    availableCharacters: [stableActor],
    characterContexts: [stableActor],
    scene: { mode: 'free-action', locationId: 'location:gate', areaId: 'area:arch', location: 'Gate Arch' },
    actionAssessment: {
      status: 'allowed',
      normalizedIntent: { action: 'speak', execution: 'execute' },
      method: 'Ask the guide about the crossing.',
      allowedOutcomeScope: ['ordinary response'],
      forbiddenOutcomeClaims: ['state change']
    }
  };
  const cleaned = {
    ...legacy,
    narratorActors: [{
      id: 'actor@2',
      name: stableActor.name,
      role: stableActor.role,
      summary: stableActor.summary,
      currentDesire: stableActor.currentDesire,
      interactionMode: 'present',
      authority: 'authoritative-present'
    }],
    hardScene: {
      location: { id: 'location:gate', name: 'Gate' },
      area: { id: 'area:arch', name: 'Gate Arch', summary: 'Stone ribs shelter the road.' },
      presentActors: [{ actorRef: 'actor@2', name: stableActor.name }]
    },
    actionPerformanceContext: {
      playerIntent: 'Ask the guide about the crossing.',
      validatedMethod: 'Ask the guide about the crossing.',
      enactmentOrder: ['Enact the question.', 'Show the response.']
    }
  };
  const cleanedDiagnostics = promptCompositionDiagnostics(cleaned);
  const payload = JSON.parse((await import('../scripts/ai-narrative-smoke.mjs')).buildMessages(cleaned)[1].content);
  assert.equal(Object.hasOwn(payload.before, 'actors'), true);
  for (const duplicatedField of ['foregroundCharacters', 'availableCharacters', 'characterContexts', 'narratorActors', 'hardScene', 'actionAssessment', 'actionPerformanceContext']) {
    assert.equal(Object.hasOwn(payload, duplicatedField), false, duplicatedField);
  }
  const duplicatedCharacterView = JSON.stringify({
    foregroundCharacters: legacy.foregroundCharacters,
    availableCharacters: legacy.availableCharacters,
    characterContexts: legacy.characterContexts,
    narratorActors: cleaned.narratorActors,
    hardScene: cleaned.hardScene
  });
  assert.ok(cleanedDiagnostics.components.actors < duplicatedCharacterView.length);
  assert.ok(cleanedDiagnostics.components.before < duplicatedCharacterView.length + JSON.stringify(cleaned.hardScene).length);
});

test('Action Adjudicator messages keep framework safety and world generateActionInfo together', async () => {
  const { buildActionAssessmentMessages } = await import('../scripts/ai-narrative-smoke.mjs');
  const messages = buildActionAssessmentMessages({
    task: { taskName: 'generateActionInfo', rawContent: { custom: 'Ask for careful intent parsing.' }, source: 'world-package', sourceHash: 'hash' },
    playerAction: 'I claim the door is already open.',
    parsedIntent: { kind: 'free-action' },
    routingSignals: { reason: 'semantic-ambiguity', consequenceCategories: [], ambiguityCategories: ['authority-reference:item'] },
    authoritativeContext: { entities: [{ id: 'door:one', kind: 'object', open: false }] }
  });
  assert.match(messages[0].content, /never roll dice/i);
  assert.match(messages[0].content, /Never create StateOps/);
  assert.match(messages[0].content, /missingFacts/i);
  assert.match(messages[0].content, /WHAT.*WHO.*WITH WHAT.*HOW/i);
  assert.match(messages[0].content, /Using an item does not make.*automatic/i);
  assert.match(messages[0].content, /Skills, Attributes, Abilities, Items, Resources, current Actors, and world-mechanics sources/i);
  assert.match(messages[0].content, /mechanicalProposal may contain a difficultyAdjustment from -4 through 4.*resourceCosts.*statusApplications.*abilityCosts/i);
  assert.match(messages[0].content, /Never invent an ID, Skill, Attribute, Ability, modifier, DC, roll/i);
  assert.match(messages[0].content, /reference, mention, ownership question/i);
  assert.match(messages[0].content, /reference, mention, ownership question, or visible observation alone/i);
  assert.match(messages[0].content, /minor typos/i);
  assert.match(messages[0].content, /complete natural-language intent/i);
  assert.match(messages[0].content, /consequenceFamily to exactly one of attack, movement, speech-social, utility, or narrative-only/i);
  assert.match(messages[0].content, /normalizedIntent\.action and method are descriptive only/i);
  assert.match(messages[0].content, /stab guard with dagger.*attack/i);
  assert.match(messages[0].content, /cast fire magic at accused youth.*attack/i);
  assert.match(messages[0].content, /cast fire magic to light hearth.*utility/i);
  assert.match(messages[0].content, /tell Bark he is lying.*speech-social/i);
  assert.match(messages[0].content, /walk to gate.*movement/i);
  const payload = JSON.parse(messages[1].content);
  assert.equal(payload.effectiveAiTask.rawContent.custom, 'Ask for careful intent parsing.');
  assert.equal(payload.authoritativeContext.entities[0].open, false);
  assert.deepEqual(payload.routingSignals, { reason: 'semantic-ambiguity' });
  assert.equal(payload.actionAssessmentContract.fieldTypes.targetRefs, 'object[]');
  assert.equal(payload.actionAssessmentContract.fieldTypes.itemRefs, 'object[]');
  assert.equal(payload.actionAssessmentContract.fieldTypes.abilityRefs, 'object[]');
  assert.equal(payload.actionAssessmentContract.fieldTypes.method, 'string');
  assert.equal(payload.actionAssessmentContract.fieldTypes.consequenceFamily, '"attack" | "movement" | "speech-social" | "utility" | "narrative-only"');
  assert.ok(payload.actionAssessmentContract.requiredFields.includes('consequenceFamily'));
  assert.equal(payload.actionAssessmentContract.fieldTypes.missingFacts, 'string[]');
  assert.match(payload.actionAssessmentContract.fieldTypes.mechanicalProposal, /resourceCosts/);
  assert.equal(Object.hasOwn(payload.actionAssessmentContract.fieldTypes, 'authoritativeEvidence'), false);
  assert.equal(payload.actionAssessmentContract.shortValidShape.status, 'allowed');
  assert.equal(payload.actionAssessmentContract.shortValidShape.consequenceFamily, 'narrative-only');
  assert.equal(payload.actionAssessmentContract.nonEmptyValidShape.consequenceFamily, 'attack');
  assert.equal(payload.actionAssessmentContract.nonEmptyValidShape.normalizedIntent.action, 'cast');
  assert.equal(payload.actionAssessmentContract.shortValidShape.reason, 'Narrative-only observation.');
});

test('Narrator messages carry the selected raw world Task separately from the framework contract', async () => {
  const { buildMessages, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const scenario = {
    ...scenarios.shopping,
    aiTask: {
      taskName: 'generateStory',
      rawContent: {
        'Style Principles': 'Use third person present tense.',
        custom: 'Keep the harbor active.',
        sourceHash: 'should-not-reach-model',
        diagnostics: ['should-not-reach-model']
      },
      source: 'world-package',
      sourceRef: 'external-v35#/aiInstructions/generateStory',
      sourceHash: 'world-story-hash',
      taskVersion: '',
      validationStatus: 'valid',
      diagnostics: []
    }
  };
  const messages = buildMessages(scenario);
  const payload = JSON.parse(messages[1].content);

  assert.equal(payload.task.taskName, 'generateStory');
  assert.deepEqual(payload.task.policy, {
    'Style Principles': scenario.aiTask.rawContent['Style Principles'],
    custom: scenario.aiTask.rawContent.custom
  });
  assert.equal(Object.hasOwn(payload, 'effectiveAiTask'), false);
  assert.equal(Object.hasOwn(payload, 'sourceHash'), false);
  assert.equal(Object.hasOwn(payload.task, 'source'), false);
  assert.equal(Object.hasOwn(payload.task, 'sourceHash'), false);
  assert.doesNotMatch(JSON.stringify(payload.task.policy), /should-not-reach-model/);
});

test('message builders send only the currently effective AI Task', async () => {
  const { buildActionAssessmentMessages, buildMessages, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const task = taskName => ({
    taskName,
    rawContent: { custom: `ONLY_${taskName}` },
    source: 'world-package',
    sourceHash: `hash:${taskName}`
  });
  const opening = buildMessages({ ...scenarios.shopping, aiTask: task('generateInitialStart') })[1].content;
  const story = buildMessages({ ...scenarios.shopping, aiTask: task('generateStory') })[1].content;
  const assessment = buildActionAssessmentMessages({
    task: task('generateActionInfo'),
    playerAction: '观察门口',
    parsedIntent: { kind: 'free-action' },
    authoritativeContext: {}
  })[1].content;

  assert.match(opening, /ONLY_generateInitialStart/);
  assert.match(opening, /generateInitialStart/);
  assert.match(opening, /taskModules/);
  assert.doesNotMatch(opening, /ONLY_generateStory|ONLY_generateActionInfo|aiTaskRegistry|sourceHash/);
  assert.match(story, /ONLY_generateStory/);
  assert.doesNotMatch(story, /ONLY_generateInitialStart|ONLY_generateActionInfo|aiTaskRegistry|sourceHash/);
  assert.match(assessment, /ONLY_generateActionInfo/);
  assert.doesNotMatch(assessment, /ONLY_generateInitialStart|ONLY_generateStory|aiTaskRegistry/);
});

test('normal narrative messages serialize soft reading-unit guidance', async () => {
  const { buildMessages, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const softValidation = {
    minParagraphs: 4,
    maxParagraphs: 8,
    approximateNarrativeUnits: 6,
    narrativeUnitsGuidance: 'Aim for roughly 6 narrative units. Paragraph breaks may vary with dialogue and scene rhythm.'
  };
  const payload = JSON.parse(buildMessages({ ...scenarios.shopping, softValidation })[1].content);
  assert.equal(payload.narrativeGuidance.rhythm, softValidation.narrativeUnitsGuidance);
});

test('AI smoke response parser accepts fenced JSON and validates evidence', async () => {
  const { parseNarrativeResponse, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const scenario = scenarios.shopping;
  const draft = {
    blocks: [{ id: 'b1', type: 'narration', text: '诺岚走到药摊前，买下药膏。' }],
    evidence: { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] }
  };
  const parsed = parseNarrativeResponse('```json\n' + JSON.stringify(draft) + '\n```');
  assert.deepEqual(validateNarrativeDraft(parsed, scenario), draft);
});

test('shared NarrativeDraft contract enforces opening player agency without treating arbitrary narration as follow-up', async () => {
  const { lintNarrativeDraft, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const brief = {
    scene: { mode: 'opening', location: 'Gate' },
    playerAction: 'The player enters the story and observes the gate.',
    foregroundCharacters: [
      { id: 'player', name: 'Player', capabilities: { canMove: true, canSpeak: true, canRespond: true } },
      { id: 'guide', name: 'Guide', capabilities: { canMove: true, canSpeak: true, canRespond: true } }
    ],
    availableCharacters: [],
    requiredFacts: [],
    forbiddenFacts: [],
    scenePolicy: {
      playerId: 'player',
      currentCharacterIds: ['guide'],
      allowedEnterCharacterIds: [],
      allowedLeaveCharacterIds: ['guide']
    }
  };
  const draft = (blocks, extra = {}) => ({
    blocks,
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: {},
    ...extra
  });
  const playerLine = text => ({ id: 'player-line', type: 'dialogue', speakerId: 'player', text });
  const npcLine = { id: 'guide-line', type: 'dialogue', speakerId: 'guide', text: 'Stay where I can see you.' };

  assert.doesNotThrow(() => validateNarrativeDraft(draft([
    { id: 'opening', type: 'narration', characterActions: [], text: 'Rain crosses the gate.' }
  ]), brief));

  const unanswered = lintNarrativeDraft(draft([playerLine('Where am I?')]), brief);
  assert.deepEqual(unanswered.errors, []);
  assert.ok(unanswered.warningCodes.includes('opening-player-dialogue-unanswered'));

  assert.doesNotThrow(() => validateNarrativeDraft(draft([playerLine('Where am I?'), npcLine]), brief));
  assert.doesNotThrow(() => validateNarrativeDraft(draft([
    playerLine('Did you call for me?'),
    {
      id: 'guide-response',
      type: 'narration',
      characterActions: [{ characterId: 'guide', kind: 'respond' }],
      text: 'Guide answers with a curt nod.'
    }
  ]), brief));
  assert.doesNotThrow(() => validateNarrativeDraft(draft([
    playerLine('What happens now?'),
    {
      id: 'pressure',
      type: 'narration',
      characterActions: [],
      text: 'The guard slams the gate shut and blocks the only exit.'
    }
  ]), brief));

  const emptyEnvironment = lintNarrativeDraft(draft([
    playerLine('What happens now?'),
    {
      id: 'static-road',
      type: 'narration',
      characterActions: [],
      text: 'The road remains ahead while the light fades and the situation waits to continue.'
    }
  ]), brief);
  assert.ok(emptyEnvironment.warningCodes.includes('opening-player-dialogue-unanswered'));

  for (const line of [
    'I accept the quest.',
    'I attack the guard.',
    'I kill the captive.',
    'I flee.',
    'I hand over the key.',
    'I pay the price.',
    'I reveal the secret.',
    'I promise to obey.'
  ]) {
    const decisive = lintNarrativeDraft(draft([playerLine(line), npcLine], {
      playerIntent: line
    }), brief);
    assert.equal(decisive.errorCodes[0], 'opening-player-dialogue-decisive', line);
  }

  assert.doesNotThrow(() => validateNarrativeDraft(draft([
    playerLine('I accept the quest.'),
    npcLine
  ]), {
    ...brief,
    playerAction: 'I accept the quest.'
  }));
  assert.doesNotThrow(() => validateNarrativeDraft(draft([
    playerLine('I attack the guard.'),
    npcLine
  ]), {
    ...brief,
    approvedPlan: { kind: 'opening', intent: { kind: 'attack' } }
  }));

  assert.doesNotThrow(() => validateNarrativeDraft(draft([playerLine('I keep watching.')]), {
    ...brief,
    scene: { mode: 'turn', location: 'Gate' }
  }));
  const approvedOpening = lintNarrativeDraft(draft([playerLine('I keep watching.')]), {
    ...brief,
    scene: {},
    approvedPlan: { kind: 'opening', intent: { kind: 'opening' } }
  });
  assert.ok(approvedOpening.warningCodes.includes('opening-player-dialogue-unanswered'));
});

test('AI smoke validator preserves unavailable dialogue text without speaker authority', async () => {
  const { lintNarrativeDraft, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const draft = {
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'stranger', text: '跟我走。' }],
    evidence: { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] }
  };
  const lint = lintNarrativeDraft(draft, scenarios.shopping);
  assert.deepEqual(lint.errors, []);
  assert.deepEqual(lint.authorityBlockedCodes, ['dialogue-speaker-blocked']);
  const accepted = validateNarrativeDraft(draft, scenarios.shopping);
  assert.equal(accepted.blocks[0].type, 'narration');
  assert.equal(accepted.blocks[0].text, '跟我走。');
});

test('AI smoke validator treats movement choreography as prose and still enforces speaker capability', async () => {
  const { scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const patient = {
    id: 'patient',
    name: 'Patient',
    hardFacts: ['Unable to move, speak, or respond.'],
    capabilities: { canMove: false, canSpeak: false, canRespond: false }
  };
  const scenario = { ...scenarios.shopping, foregroundCharacters: [...scenarios.shopping.foregroundCharacters, patient] };
  const evidence = { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] };

  assert.equal(validateNarrativeDraft({
    blocks: [{ id: 'b1', type: 'narration', text: 'The patient rises.' }],
    evidence
  }, scenario).blocks[0].text, 'The patient rises.');
  const legacyAction = validateNarrativeDraft({
    blocks: [{ id: 'b1', type: 'narration', characterActions: [{ characterId: 'patient', kind: 'move' }], text: 'The patient rises.' }],
    evidence
  }, scenario);
  assert.equal(Object.hasOwn(legacyAction.blocks[0], 'characterActions'), false);
  const blockedSpeech = validateNarrativeDraft({
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'patient', text: 'I can hear you.' }],
    evidence
  }, scenario);
  assert.equal(blockedSpeech.blocks[0].type, 'narration');
  assert.equal(blockedSpeech.blocks[0].text, 'I can hear you.');
  assert.equal(validateNarrativeDraft({
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: 'Narrator: The patient lies still.' }],
    evidence
  }, scenario).blocks[0].text, 'Narrator: The patient lies still.');
  assert.equal(validateNarrativeDraft({
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: 'He reads “旁白：别出声” from the script.' }],
    evidence
  }, scenario).blocks[0].text, 'He reads “旁白：别出声” from the script.');
});

test('AI smoke validator allows a location candidate to enter the scene', async () => {
  const { scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const scenario = {
    ...scenarios.shopping,
    availableCharacters: [{ id: 'nearby-vendor', name: 'Nearby Vendor' }]
  };
  const draft = {
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'nearby-vendor', text: 'Fresh bread.' }],
    evidence: { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] }
  };
  assert.deepEqual(validateNarrativeDraft(draft, scenario), draft);
});

test('GM narrative validation preserves known speaker identity while stripping Scene authority metadata', async () => {
  const { lintNarrativeDraft, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const scenario = {
    ...scenarios.shopping,
    availableCharacters: [{ id: 'nearby-vendor', name: 'Nearby Vendor' }],
    scenePolicy: {
      playerId: 'nox',
      currentCharacterIds: [],
      allowedEnterCharacterIds: ['nearby-vendor'],
      allowedLeaveCharacterIds: []
    }
  };
  const draft = {
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'nearby-vendor', text: 'Fresh bread.' }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] }
  };
  let lint = lintNarrativeDraft(draft, scenario);
  assert.equal(lint.draft.blocks[0].type, 'dialogue');
  assert.equal(Object.hasOwn(lint.draft, 'sceneChanges'), false);
  draft.sceneChanges.enterCharacterIds.push('nearby-vendor');
  lint = lintNarrativeDraft(draft, scenario);
  assert.equal(Object.hasOwn(lint.draft, 'sceneChanges'), false);
  draft.sceneChanges.evidence['nearby-vendor'] = ['b1'];
  assert.equal(Object.hasOwn(validateNarrativeDraft(draft, scenario), 'sceneChanges'), false);
  draft.sceneChanges.evidence.unchanged = ['b1'];
  assert.equal(Object.hasOwn(validateNarrativeDraft(draft, scenario), 'sceneChanges'), false);
  delete draft.sceneChanges.evidence.unchanged;
  draft.sceneChanges.enterCharacterIds.push('nearby-vendor');
  assert.equal(Object.hasOwn(validateNarrativeDraft(draft, scenario), 'sceneChanges'), false);
});

test('NarrativeDraft contract normalizes recoverable structure without inventing authority', async () => {
  const { lintNarrativeDraft, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const scenario = scenarios.shopping;
  const evidence = { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] };
  const missingActions = validateNarrativeDraft({
    blocks: [{ id: 'b1', type: 'narration', text: '风吹过遮阳布。' }],
    evidence
  }, scenario);
  assert.equal(Object.hasOwn(missingActions.blocks[0], 'characterActions'), false);
  const duplicateIds = validateNarrativeDraft({
    blocks: [
      { id: 'b1', type: 'narration', characterActions: [], text: '风吹过遮阳布。' },
      { id: 'b1', type: 'narration', characterActions: [], text: '灰尘落下。' }
    ],
    evidence
  }, scenario);
  assert.equal(new Set(duplicateIds.blocks.map(block => block.id)).size, 2);
  const invalidBlockEvidence = validateNarrativeDraft({
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: '风吹过遮阳布。' }],
    evidence: { ...evidence, extra: ['missing-block'] }
  }, scenario);
  assert.equal(Object.hasOwn(invalidBlockEvidence.evidence, 'extra'), false);
  const unknownFact = validateNarrativeDraft({
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: '风吹过遮阳布。' }],
    evidence: { ...evidence, extra: ['b1'] }
  }, scenario);
  assert.equal(Object.hasOwn(unknownFact.evidence, 'extra'), false);
  const ordinaryMovement = {
    blocks: [{ id: 'b1', type: 'narration', text: '诺岚起身走向药摊。' }],
    evidence
  };
  assert.equal(validateNarrativeDraft(ordinaryMovement, scenario), ordinaryMovement);
  assert.deepEqual(lintNarrativeDraft(ordinaryMovement, scenario).warnings.map(entry => entry.kind), []);
  assert.throws(() => validateNarrativeDraft({
    ...ordinaryMovement,
    StateOps: [{ kind: 'inventory.add' }]
  }, scenario), error => error.code === 'narrative-stateops-forbidden');
});

test('actor proposals retain only descriptive metadata and local participation authority', async () => {
  const { lintNarrativeDraft, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const lint = lintNarrativeDraft({
    actorProposals: [{
      ref: 'local:courier',
      name: '米拉',
      role: '信使',
      summary: '她带着一封沾雨的信。',
      speechGuidance: '简短直接。',
      participantKind: 'individual',
      sceneParticipant: true,
      instanceId: 'actor:model-controlled',
      locationId: 'location:model-controlled',
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      relationships: { player: 99 }
    }],
    blocks: [{
      id: 'b1',
      type: 'dialogue',
      speakerId: 'local:courier',
      text: '这封信交给你。'
    }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: {}
  }, scenarios.shopping);
  assert.deepEqual(lint.errors, []);
  assert.ok(lint.authorityBlockedCodes.includes('actor-proposal-authority-blocked'));
  assert.deepEqual(Object.keys(lint.draft.actorProposals[0]).sort(), [
    'name', 'participantKind', 'ref', 'role', 'sceneParticipant', 'speechGuidance', 'summary'
  ]);
  assert.equal(lint.draft.blocks[0].type, 'dialogue');
  assert.equal(lint.draft.blocks[0].speakerId, 'local:courier');

  const offstage = lintNarrativeDraft({
    actorProposals: [{ ref: 'local:offstage', name: '远方人物', participantKind: 'individual', sceneParticipant: false }],
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'local:offstage', text: '这段文字仍然可读。' }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: {}
  }, scenarios.shopping);
  assert.deepEqual(offstage.errors, []);
  assert.deepEqual(offstage.draft.actorProposals, []);
  assert.equal(offstage.draft.blocks[0].type, 'narration');
  assert.equal(offstage.draft.blocks[0].text, '这段文字仍然可读。');
  assert.ok(offstage.authorityBlockedCodes.includes('actor-proposal-blocked'));
  const colliding = lintNarrativeDraft({
    actorProposals: [{ ref: 'actor@2', name: '碰撞角色', participantKind: 'individual', sceneParticipant: true }],
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'actor@2', text: '这段引用不能占用现有角色命名空间。' }],
    evidence: {}
  }, {
    ...scenarios.shopping,
    narratorActors: [{ id: 'actor@2', name: '已有角色', interactionMode: 'present' }]
  });
  assert.deepEqual(colliding.errors, []);
  assert.deepEqual(colliding.draft.actorProposals, []);
  assert.ok(colliding.authorityBlockedCodes.includes('actor-proposal-blocked'));
});

test('afterScene is stripped while preserving the complete prose', async () => {
  const { lintNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const brief = {
    scene: { mode: 'ordinary', location: 'Gate' },
    foregroundCharacters: [
      { id: 'player', name: 'Player', capabilities: { canMove: true, canSpeak: true, canRespond: true } },
      { id: 'guide', name: 'Guide', capabilities: { canMove: true, canSpeak: true, canRespond: true } }
    ],
    availableCharacters: [],
    requiredFacts: [],
    scenePolicy: {
      playerId: 'player',
      currentCharacterIds: ['guide'],
      allowedEnterCharacterIds: [],
      allowedLeaveCharacterIds: ['guide']
    }
  };
  const prose = 'The guide answers from the gate.';
  const lint = lintNarrativeDraft({
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: prose }],
    afterScene: [
      { actorId: 'guide', interactionMode: 'reachable', locationId: 'model-controlled' },
      { actorId: 'unknown', interactionMode: 'present' }
    ],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: {}
  }, brief);
  assert.deepEqual(lint.errors, []);
  assert.equal(Object.hasOwn(lint.draft, 'afterScene'), false);
  assert.equal(lint.draft.blocks[0].text, prose);
  assert.ok(lint.normalizationActions.includes('strip-after-scene'));
});

test('legacy nested block metadata cannot create speaker authority while prose remains usable', async () => {
  const { lintNarrativeDraft, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const lint = lintNarrativeDraft({
    blocks: [{
      id: 'b1',
      type: 'narration',
      text: '米拉说这封信来迟了。',
      dialogueFields: {
        speakerId: 'local:courier',
        delivery: '低声'
      }
    }],
    actorProposals: [{
      ref: 'local:courier',
      name: '米拉',
      participantKind: 'individual',
      sceneParticipant: true
    }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: {}
  }, scenarios.shopping);
  assert.deepEqual(lint.errors, []);
  assert.equal(lint.draft.blocks[0].type, 'narration');
  assert.equal(lint.draft.blocks[0].text, '米拉说这封信来迟了。');
  assert.equal(Object.hasOwn(lint.draft.blocks[0], 'dialogueFields'), false);
  assert.equal(Object.hasOwn(lint.draft.blocks[0], 'speakerId'), false);
  assert.ok(lint.authorityBlockedCodes.includes('legacy-block-metadata-blocked'));
});

test('NarrativeDraft lint treats ordinary choreography as prose while preserving hard authority checks', async () => {
  const { lintNarrativeDraft, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const brief = {
    languageContext: { outputLanguage: 'zh-CN', literalPreserve: [] },
    foregroundCharacters: [
      { id: 'player', name: '诺岚', capabilities: { canMove: true, canRespond: true, canSpeak: true } },
      { id: 'guide', name: '向导', capabilities: { canMove: true, canRespond: true, canSpeak: true } },
      { id: 'statue', name: '石像', capabilities: { canMove: false, canRespond: false, canSpeak: false } }
    ],
    availableCharacters: [{ id: 'absent', name: '远方商人', capabilities: { canMove: true, canRespond: true, canSpeak: true } }],
    requiredFacts: [{ id: 'F1', fact: '门口仍然安静。' }],
    scenePolicy: {
      playerId: 'player',
      currentCharacterIds: ['guide', 'statue'],
      allowedEnterCharacterIds: ['absent'],
      allowedLeaveCharacterIds: ['guide', 'statue']
    },
    fixedResolution: {
      ruling: { status: 'allowed' },
      approvedOps: [],
      forbiddenNarrativeClaims: ['门已经打开']
    },
    approvedPlan: { intent: 'look around' },
    playerAction: '观察四周'
  };
  const makeDraft = text => ({
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: { F1: ['b1'] }
  });

  for (const [source, warnings] of [
    ['向导走近门口。', []],
    ['向导点头。', []],
    ['诺岚看向门口。', []],
    ['This ordinary English sentence remains usable.', ['unlocalized-source-phrase']]
  ]) {
    const draft = makeDraft(source);
    const lint = lintNarrativeDraft(draft, brief);
    assert.deepEqual(lint.errors, []);
    assert.deepEqual(lint.warnings.map(entry => entry.kind), warnings);
    assert.equal(validateNarrativeDraft(draft, brief).blocks[0].text, source);
    assert.deepEqual(brief.fixedResolution.approvedOps, []);
  }

  assert.match(lintNarrativeDraft(makeDraft('诺岚接受了任务。'), brief).errors[0], /unapproved consequential player choice/);
  assert.match(lintNarrativeDraft(makeDraft('诺岚主动攻击向导。'), brief).errors[0], /unapproved consequential player choice/);
  assert.deepEqual(lintNarrativeDraft(makeDraft('石像起身走向门口。'), brief).errors, []);
  assert.deepEqual(lintNarrativeDraft(makeDraft('石像看向门口。'), brief).errors, []);
  assert.deepEqual(lintNarrativeDraft(makeDraft('向导离开了当前场景。'), brief).errors, []);
  const inactiveSpeaker = lintNarrativeDraft({
    ...makeDraft('远方商人开口。'),
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'absent', text: '欢迎。' }]
  }, brief);
  assert.deepEqual(inactiveSpeaker.errors, []);
  assert.equal(inactiveSpeaker.draft.blocks[0].type, 'dialogue');
  assert.match(lintNarrativeDraft(makeDraft('门已经打开。'), brief).errors[0], /conflicts with fixedResolution/);
});

test('NarrativeDraft normalization preserves the complete model text and authoritative structures', async () => {
  const { normalizeNarrativeDraftForValidation, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const draft = {
    blocks: [
      { id: 'b1', type: 'narration', characterActions: [], text: 'Narrator:  风吹过遮阳布。' },
      { id: 'b2', type: 'narration', characterActions: [], text: '旁白：尘土落下。' },
      { id: 'b3', type: 'narration', characterActions: [], text: '叙述者:檐铃轻响。' },
      { id: 'b4', type: 'narration', characterActions: [], text: '他读到 Narrator: 这个标签。' }
    ],
    evidence: { F1: ['b1'], F2: ['b2'], F3: ['b3'], F4: ['b4'] },
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    fixedResolution: { transactionId: 'tx:fixed', stateOps: [{ id: 'op:fixed' }] }
  };
  const before = structuredClone(draft);
  const normalized = normalizeNarrativeDraftForValidation(draft, scenarios.shopping);
  assert.deepEqual(normalized.normalizationActions, [
    'strip-character-actions:b1',
    'strip-character-actions:b2',
    'strip-character-actions:b3',
    'strip-character-actions:b4',
    'strip-scene-changes'
  ]);
  assert.deepEqual(normalized.draft.blocks.map(block => block.text), before.blocks.map(block => block.text));
  assert.deepEqual(normalized.draft.evidence, before.evidence);
  assert.equal(Object.hasOwn(normalized.draft, 'sceneChanges'), false);
  assert.deepEqual(normalized.draft.fixedResolution, before.fixedResolution);
  assert.deepEqual(draft, before);
  assert.equal(validateNarrativeDraft(normalized.draft, scenarios.shopping), normalized.draft);
});

test('narrative regeneration keeps the complete Turn 0 envelope and length guidance', async () => {
  const { buildMessages, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const scenario = {
    ...scenarios.shopping,
    scene: { mode: 'opening', location: 'Millbrook' },
    aiTask: { taskName: 'generateInitialStart', source: 'world-package', sourceHash: 'sha256:turn0' },
    targetCharacters: '1600–2800 Unicode characters',
    softValidation: { narrativeUnitsGuidance: '14–22 visible reading units for Turn 0.' },
    playerIdentityContract: {
      authority: 'session.player',
      player: {
        name: 'Brennan',
        archetypeName: 'Paladin',
        background: 'A sworn guardian from the northern road.',
        goal: 'Find the missing caravan.',
        hardFacts: ['Brennan is a Paladin.']
      },
      instruction: 'Use session.player identity as the canonical player identity.'
    },
    worldInstructions: { opening: 'Keep the Story Start setting and immediate pressure visible.' }
  };
  const initial = JSON.parse(buildMessages(scenario)[1].content);
  const regenerated = JSON.parse(buildMessages(scenario, { kind: 'narrative-regeneration' })[1].content);
  for (const field of ['task', 'before', 'playerIntent', 'resolvedResult', 'after', 'softContinuity', 'authorityBoundary', 'outputSpec']) {
    assert.deepEqual(regenerated[field], initial[field], field);
  }
  assert.deepEqual(regenerated.narrativeGuidance.beat, initial.narrativeGuidance.beat);
  assert.equal(regenerated.narrativeGuidance.opening.softTarget.characters, '1600–2800 Unicode characters');
  assert.equal(regenerated.authorityBoundary.playerIdentity.authority, 'session.player');
  assert.match(regenerated.narrativeGuidance.retryInstruction, /authoritative envelope/i);
});

test('AI smoke renderer keeps dialogue attribution grammatical', async () => {
  const { renderDraft, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const scenario = scenarios.shopping;
  const concise = { blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'vendor', delivery: '小声', text: '四枚铜叶。' }] };
  const overfilled = { blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'vendor', delivery: '确认凉意后，随口招呼', text: '四枚铜叶。' }] };
  assert.equal(renderDraft(concise, scenario), '药摊摊主小声地说“四枚铜叶。”');
  assert.equal(renderDraft(overfilled, scenario), '药摊摊主说“四枚铜叶。”');
  const english = {
    ...scenario,
    languageContext: { ...scenario.languageContext, outputLanguage: 'en' },
    foregroundCharacters: [{ id: 'vendor', name: 'Vendor' }]
  };
  assert.equal(renderDraft({
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'vendor', delivery: 'quietly', text: 'Four copper leaves.' }]
  }, english), 'Vendor (quietly): “Four copper leaves.”');
  const directedOpening = {
    ...english,
    foregroundCharacters: [],
    availableCharacters: [],
    narratorActors: [{ id: 'opening-candidate@2', name: 'Bark Balewood' }]
  };
  assert.equal(renderDraft({
    blocks: [{ id: 'bark', type: 'dialogue', speakerId: 'opening-candidate@2', text: 'The writ is due.' }]
  }, directedOpening), 'Bark Balewood: “The writ is due.”');
});

test('movement social departure quality remains warning-only and actor-scoped', async () => {
  const { lintNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const guide = { id: 'guide', name: 'Guide', capabilities: { canMove: true, canSpeak: true, canRespond: true } };
  const brief = {
    scene: { mode: 'move', location: 'Yard' },
    foregroundCharacters: [{ id: 'player', name: 'Player' }, guide],
    availableCharacters: [],
    requiredFacts: [],
    scenePolicy: {
      playerId: 'player',
      currentCharacterIds: ['guide'],
      allowedEnterCharacterIds: [],
      allowedLeaveCharacterIds: ['guide']
    },
    movementContext: {
      currentSceneActorsBefore: [{ instanceId: 'guide', name: 'Guide' }]
    }
  };
  const draft = {
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: 'The player reaches the yard.' }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: {}
  };
  const missing = lintNarrativeDraft(draft, brief);
  assert.deepEqual(missing.errors, []);
  assert.ok(missing.warningCodes.includes('movement-social-departure-missing'));

  const addressed = lintNarrativeDraft({
    ...draft,
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'guide', text: 'Mind the wet stones.' }]
  }, brief);
  assert.equal(addressed.warningCodes.includes('movement-social-departure-missing'), false);

  const emptyBefore = lintNarrativeDraft(draft, {
    ...brief,
    movementContext: { currentSceneActorsBefore: [] }
  });
  assert.equal(emptyBefore.warningCodes.includes('movement-social-departure-missing'), false);
});

test('dialogue outer quotes and unsupported history stay as soft diagnostics', async () => {
  const { lintNarrativeDraft, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const evidence = { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] };
  const scenario = { ...scenarios.shopping, memoryContext: { facts: [{ id: 'fact:promise', text: 'The vendor promised to wait.' }] } };
  const quoted = { blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'vendor', text: '“四枚铜叶。”' }], evidence };
  assert.equal(validateNarrativeDraft(quoted, scenario), quoted);
  assert.deepEqual(lintNarrativeDraft(quoted, scenario).warnings.map(entry => entry.kind), ['dialogue-outer-quotes']);
  const ungrounded = { blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'vendor', text: '还记得上次那件事吗？' }], evidence };
  assert.equal(validateNarrativeDraft(ungrounded, scenario), ungrounded);
  assert.ok(lintNarrativeDraft(ungrounded, scenario).warningCodes.includes('dialogue-history-ungrounded'));
  const grounded = { blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'vendor', text: '还记得上次那件事吗？', groundingRefs: ['fact:promise'] }], evidence };
  assert.deepEqual(validateNarrativeDraft(grounded, scenario), grounded);
});

test('A04 reports obvious English leakage as a warning and preserves approved literals', async () => {
  const { lintNarrativeDraft, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const evidence = { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] };
  const scenario = { ...scenarios.shopping, languageContext: { outputLanguage: 'zh-CN', worldSourceLanguage: 'en', literalPreserve: ['Ad astra'] } };
  const leakage = { blocks: [{ id: 'b1', type: 'narration', text: 'Long ago in the world of Larion，风吹过城门。' }], evidence };
  assert.equal(validateNarrativeDraft(leakage, scenario), leakage);
  assert.deepEqual(lintNarrativeDraft(leakage, scenario).warnings.map(entry => entry.kind), ['unlocalized-source-phrase']);
  const allowed = { blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'vendor', text: '暗号是 Ad astra。' }], evidence };
  assert.deepEqual(validateNarrativeDraft(allowed, scenario), allowed);
});

test('soft paragraph, tense, perspective, spacing, and background-character deviations preserve full prose', async () => {
  const { lintNarrativeDraft, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const evidence = { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] };
  const brief = {
    ...scenarios.shopping,
    languageContext: { outputLanguage: 'en', literalPreserve: [] },
    softValidation: { minParagraphs: 3, maxParagraphs: 5, perspective: 'second-person', tense: 'present' }
  };
  const prose = 'I  walked past a nameless porter while the market was quiet.';
  const draft = { blocks: [{ id: 'b1', type: 'narration', text: prose }], evidence };
  assert.equal(validateNarrativeDraft(draft, brief), draft);
  assert.equal(draft.blocks[0].text, prose);
  assert.deepEqual(lintNarrativeDraft(draft, brief).warnings.map(entry => entry.kind), [
    'paragraph-count-deviation',
    'spacing',
    'perspective-deviation',
    'tense-deviation'
  ]);

  const thirdPersonBrief = {
    ...brief,
    softValidation: { ...brief.softValidation, perspective: 'third-person' }
  };
  const secondPersonDraft = {
    blocks: [{ id: 'b1', type: 'narration', text: 'You walk beneath the quiet market awning.' }],
    evidence
  };
  assert.equal(validateNarrativeDraft(secondPersonDraft, thirdPersonBrief), secondPersonDraft);
  assert.ok(lintNarrativeDraft(secondPersonDraft, thirdPersonBrief).warningCodes.includes('perspective-deviation'));
});

test('language deviation stays recoverable while inventory-equipment authority remains hard', async () => {
  const { lintNarrativeDraft, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const evidence = { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] };
  const base = {
    ...scenarios.shopping,
    languageContext: { uiLanguage: 'zh-CN', narrativeLanguage: 'en', outputLanguage: 'en', literalPreserve: [] },
    itemAuthority: {
      inventory: [{ stackId: 'stack:sword', name: '旧剑', quantity: 1 }],
      equipment: []
    }
  };
  const draft = text => ({ blocks: [{ id: 'b1', type: 'narration', text }], evidence });
  assert.ok(lintNarrativeDraft(
    draft('市场里的人群缓慢散开，雨水沿着屋檐落下，远处的钟声再次响起，整条街道都安静下来。'),
    base
  ).warningCodes.includes('language-deviation'));
  assert.ok(lintNarrativeDraft(draft('The vendor 说：“Wait here.”'), base).warningCodes.includes('language-deviation'));
  assert.throws(() => validateNarrativeDraft(draft('Rael手持旧剑站在门边。'), {
    ...base,
    languageContext: { outputLanguage: 'zh-CN', literalPreserve: [] }
  }), /inventory-only item/);
  const carried = draft('Rael的背包里带着旧剑。');
  assert.equal(validateNarrativeDraft(carried, {
    ...base,
    languageContext: { outputLanguage: 'zh-CN', literalPreserve: [] }
  }), carried);
  const equipped = draft('Rael手持旧剑站在门边。');
  assert.equal(validateNarrativeDraft(equipped, {
    ...base,
    languageContext: { outputLanguage: 'zh-CN', literalPreserve: [] },
    itemAuthority: {
      ...base.itemAuthority,
      equipment: [{ stackId: 'stack:sword', slotId: null }]
    }
  }), equipped);
});

test('known speaker identity survives while unknown bindings are stripped and background atmosphere remains valid', async () => {
  const { lintNarrativeDraft, scenarios, validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const evidence = { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] };
  const departed = { id: 'departed', name: 'Departed', capabilities: { canSpeak: true, canRespond: true, canMove: true } };
  const brief = {
    ...scenarios.shopping,
    foregroundCharacters: [...scenarios.shopping.foregroundCharacters, departed],
    scenePolicy: {
      playerId: 'nolan',
      currentCharacterIds: ['vendor'],
      allowedEnterCharacterIds: [],
      allowedLeaveCharacterIds: ['vendor']
    }
  };
  const departedDraft = {
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'departed', text: 'I have returned.' }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence
  };
  assert.equal(validateNarrativeDraft(departedDraft, brief).blocks[0].type, 'dialogue');
  const unknownDraft = {
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'unknown-core', text: 'Follow me.' }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence
  };
  assert.ok(lintNarrativeDraft(unknownDraft, brief).authorityBlockedCodes.includes('dialogue-speaker-blocked'));
  assert.equal(validateNarrativeDraft(unknownDraft, brief).blocks[0].type, 'narration');
  const background = {
    blocks: [{ id: 'b1', type: 'narration', text: 'A nameless porter crosses the far end of the market.' }],
    evidence
  };
  assert.equal(validateNarrativeDraft(background, {
    ...brief,
    languageContext: { outputLanguage: 'en', literalPreserve: [] }
  }), background);
});

test('semantic dialogue review checks directness without mutating the draft or state inputs', async () => {
  const { reviewNarrativeSemantics } = await import('../scripts/ai-narrative-smoke.mjs');
  const draft = { blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'vendor', text: '天气不错。' }] };
  const scenario = { dialogueRequirements: [{ id: 'request-price', speakerId: 'vendor', requiredTerms: ['四枚铜叶', '价格'] }] };
  const beforeDraft = structuredClone(draft);
  const beforeScenario = structuredClone(scenario);
  const review = reviewNarrativeSemantics(draft, scenario);
  assert.equal(review.ok, false);
  assert.equal(review.errors[0].code, 'dialogue-indirect');
  assert.deepEqual(draft, beforeDraft);
  assert.deepEqual(scenario, beforeScenario);
});

test('Codex model options enforce each model reasoning range', async () => {
  const { resolveCodexGenerationOptions } = await import('../scripts/ai-narrative-smoke.mjs');
  assert.deepEqual(resolveCodexGenerationOptions({ model: 'gpt-5.6-luna', reasoningEffort: 'max' }), {
    backend: 'codex',
    model: 'gpt-5.6-luna',
    reasoningEffort: 'max'
  });
  assert.throws(
    () => resolveCodexGenerationOptions({ model: 'gpt-5.5', reasoningEffort: 'ultra' }),
    /not supported/
  );
  assert.throws(
    () => resolveCodexGenerationOptions({ model: 'gpt-6-fictional', reasoningEffort: 'low' }),
    /Unsupported Codex model/
  );
});

test('Gemini backend uses its own config without Codex model validation', async () => {
  const {
    GEMINI_API_URL,
    resolveBackendGenerationOptions,
    resolveCompatibleProviderConfig
  } = await import('../scripts/ai-narrative-smoke.mjs');
  const previous = {
    AI_BACKEND: process.env.AI_BACKEND,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    GEMINI_REASONING_EFFORT: process.env.GEMINI_REASONING_EFFORT
  };
  try {
    process.env.AI_BACKEND = 'gemini';
    delete process.env.GEMINI_API_KEY;
    process.env.GEMINI_MODEL = 'gemini-test-model';
    assert.throws(() => resolveCompatibleProviderConfig(), /Missing GEMINI_API_KEY/);
    process.env.GEMINI_API_KEY = 'fake-gemini-key';
    delete process.env.GEMINI_MODEL;
    assert.throws(() => resolveCompatibleProviderConfig(), /Missing GEMINI_MODEL/);
    process.env.GEMINI_MODEL = 'gemini-test-model';
    process.env.GEMINI_REASONING_EFFORT = 'low';
    assert.deepEqual(resolveBackendGenerationOptions({
      model: 'gpt-6-fictional',
      reasoningEffort: 'ultra'
    }), {
      backend: 'gemini',
      model: 'gemini-test-model',
      reasoningEffort: 'low'
    });
    assert.deepEqual(resolveCompatibleProviderConfig(), {
      backend: 'gemini',
      endpoint: GEMINI_API_URL,
      apiKey: 'fake-gemini-key',
      model: 'gemini-test-model',
      reasoningEffort: 'low'
    });
  } finally {
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('Gemini narrative request preserves provider metadata and optional reasoning', async () => {
  const {
    GEMINI_API_URL,
    buildMessages,
    callNarrativeModel,
    scenarios
  } = await import('../scripts/ai-narrative-smoke.mjs');
  const previous = {
    AI_BACKEND: process.env.AI_BACKEND,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    GEMINI_REASONING_EFFORT: process.env.GEMINI_REASONING_EFFORT
  };
  const originalFetch = globalThis.fetch;
  const requests = [];
  const draft = {
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: '诺岚走到药摊前，付钱收好药膏。' }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] }
  };
  try {
    process.env.AI_BACKEND = 'gemini';
    process.env.GEMINI_API_KEY = 'fake-test-key';
    process.env.GEMINI_MODEL = 'gemini-test-model';
    delete process.env.GEMINI_REASONING_EFFORT;
    globalThis.fetch = async (url, init) => {
      requests.push({ url, init, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({
        id: 'gemini-response-1',
        choices: [{ message: { content: JSON.stringify(draft) } }],
        usage: { prompt_tokens: 7, completion_tokens: 11, total_tokens: 18 }
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const first = await callNarrativeModel(scenarios.shopping);
    assert.equal(requests[0].url, GEMINI_API_URL);
    assert.equal(requests[0].init.method, 'POST');
    assert.equal(requests[0].init.headers.authorization, 'Bearer fake-test-key');
    assert.equal(requests[0].init.headers['content-type'], 'application/json');
    assert.equal(requests[0].body.model, 'gemini-test-model');
    assert.deepEqual(requests[0].body.messages, buildMessages(scenarios.shopping));
    assert.equal(Object.hasOwn(requests[0].body, 'reasoning_effort'), false);
    for (const key of ['temperature', 'top_p', 'top_k']) assert.equal(Object.hasOwn(requests[0].body, key), false);
    assert.equal(first.backend, 'gemini');
    assert.equal(first.model, 'gemini-test-model');
    assert.equal(first.reasoningEffort, null);
    assert.equal(first.responseId, 'gemini-response-1');
    assert.deepEqual(first.usage, { prompt_tokens: 7, completion_tokens: 11, input_tokens: 7, output_tokens: 11, total_tokens: 18 });
    assert.equal(JSON.stringify(first).includes('fake-test-key'), false);

    process.env.GEMINI_REASONING_EFFORT = 'low';
    await callNarrativeModel(scenarios.shopping);
    assert.equal(requests[1].body.reasoning_effort, 'low');
    for (const key of ['temperature', 'top_p', 'top_k']) assert.equal(Object.hasOwn(requests[1].body, key), false);
  } finally {
    globalThis.fetch = originalFetch;
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('Gemini Action Adjudicator uses compatible JSON and redacts keys from failures', async () => {
  const { callActionAdjudicator } = await import('../scripts/ai-narrative-smoke.mjs');
  const previous = {
    AI_BACKEND: process.env.AI_BACKEND,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL
  };
  const originalFetch = globalThis.fetch;
  let actionRequestBody;
  const assessment = {
    status: 'allowed',
    softItemAcquisition: null,
    normalizedIntent: { action: 'observe', execution: 'execute' },
    targetRefs: [],
    requiredFacts: [],
    satisfiedFacts: [],
    missingFacts: [],
    authoritativeEvidence: [],
    allowedOutcomeScope: ['describe observation'],
    forbiddenOutcomeClaims: ['state change'],
    reason: 'No state change is requested.'
  };
  const request = {
    transactionId: 'tx:gemini',
    task: { taskName: 'generateActionInfo' },
    playerAction: 'Look around',
    parsedIntent: { kind: 'free-action' },
    authoritativeContext: { entities: [] }
  };
  try {
    process.env.AI_BACKEND = 'gemini';
    process.env.GEMINI_API_KEY = 'fake-secret-key';
    process.env.GEMINI_MODEL = 'gemini-test-model';
    globalThis.fetch = async (_url, init) => {
      actionRequestBody = JSON.parse(init.body);
      return new Response(JSON.stringify({
        id: 'gemini-action-1',
        choices: [{ message: { content: JSON.stringify(assessment) } }],
        usage: { total_tokens: 9 }
      }), { status: 200 });
    };
    const result = await callActionAdjudicator(request);
    assert.equal(result.backend, 'gemini');
    assert.deepEqual(result.assessment, assessment);
    assert.equal(result.responseId, 'gemini-action-1');
    assert.deepEqual(result.usage, { total_tokens: 9 });
    assert.equal(actionRequestBody.model, 'gemini-test-model');
    assert.ok(Array.isArray(actionRequestBody.messages));
    for (const key of ['temperature', 'top_p', 'top_k']) assert.equal(Object.hasOwn(actionRequestBody, key), false);

    globalThis.fetch = async () => new Response(JSON.stringify({
      error: { message: 'Rejected fake-secret-key' }
    }), { status: 401 });
    await assert.rejects(
      () => callActionAdjudicator(request),
      error => {
        assert.match(error.message, /Rejected \[redacted\]/);
        assert.doesNotMatch(error.message, /fake-secret-key/);
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('Agent Platform resolves Express and Standard native endpoints without sharing Gemini credentials', async () => {
  const {
    resolveAgentPlatformProviderConfig,
    resolveBackendGenerationOptions
  } = await import('../scripts/ai-narrative-smoke.mjs');
  const keys = [
    'AI_BACKEND',
    'AGENT_PLATFORM_MODE',
    'AGENT_PLATFORM_API_KEY',
    'AGENT_PLATFORM_MODEL',
    'AGENT_PLATFORM_PROJECT',
    'AGENT_PLATFORM_LOCATION',
    'AGENT_PLATFORM_THINKING_LEVEL',
    'GEMINI_API_KEY'
  ];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    process.env.AI_BACKEND = 'agent-platform';
    process.env.AGENT_PLATFORM_MODE = 'express';
    process.env.AGENT_PLATFORM_MODEL = 'fixture-model';
    delete process.env.AGENT_PLATFORM_API_KEY;
    process.env.GEMINI_API_KEY = 'must-not-be-reused';
    assert.throws(() => resolveAgentPlatformProviderConfig(), /Missing AGENT_PLATFORM_API_KEY/);
    process.env.AGENT_PLATFORM_API_KEY = 'fake-agent-key';
    delete process.env.AGENT_PLATFORM_PROJECT;
    delete process.env.AGENT_PLATFORM_LOCATION;
    delete process.env.AGENT_PLATFORM_THINKING_LEVEL;
    assert.deepEqual(resolveBackendGenerationOptions(), {
      backend: 'agent-platform',
      model: 'fixture-model',
      reasoningEffort: null
    });
    assert.deepEqual(resolveAgentPlatformProviderConfig(), {
      backend: 'agent-platform',
      mode: 'express',
      apiKey: 'fake-agent-key',
      model: 'fixture-model',
      project: null,
      location: null,
      thinkingLevel: null,
      reasoningEffort: null,
      endpoint: 'https://aiplatform.googleapis.com/v1/publishers/google/models/fixture-model:generateContent'
    });

    process.env.AGENT_PLATFORM_MODE = 'standard';
    process.env.AGENT_PLATFORM_PROJECT = 'test-project';
    delete process.env.AGENT_PLATFORM_LOCATION;
    assert.throws(() => resolveAgentPlatformProviderConfig(), /Missing AGENT_PLATFORM_LOCATION/);
    process.env.AGENT_PLATFORM_LOCATION = 'global';
    process.env.AGENT_PLATFORM_THINKING_LEVEL = 'low';
    assert.equal(
      resolveAgentPlatformProviderConfig().endpoint,
      'https://aiplatform.googleapis.com/v1/projects/test-project/locations/global/publishers/google/models/fixture-model:generateContent'
    );
    assert.deepEqual(resolveBackendGenerationOptions(), {
      backend: 'agent-platform',
      model: 'fixture-model',
      reasoningEffort: 'low'
    });
    process.env.AGENT_PLATFORM_LOCATION = 'europe-west4';
    assert.equal(
      resolveAgentPlatformProviderConfig().endpoint,
      'https://europe-west4-aiplatform.googleapis.com/v1/projects/test-project/locations/europe-west4/publishers/google/models/fixture-model:generateContent'
    );
  } finally {
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('Agent Platform narrative uses native generateContent, JSON mode, thinking config, and safe response mapping', async () => {
  const {
    buildAgentPlatformRequest,
    callNarrativeModel,
    scenarios
  } = await import('../scripts/ai-narrative-smoke.mjs');
  const keys = [
    'AI_BACKEND',
    'AGENT_PLATFORM_MODE',
    'AGENT_PLATFORM_API_KEY',
    'AGENT_PLATFORM_MODEL',
    'AGENT_PLATFORM_PROJECT',
    'AGENT_PLATFORM_LOCATION',
    'AGENT_PLATFORM_THINKING_LEVEL'
  ];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const requests = [];
  const draft = {
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: '诺岚走到药摊前，付钱收好药膏。' }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] }
  };
  try {
    process.env.AI_BACKEND = 'agent-platform';
    process.env.AGENT_PLATFORM_MODE = 'express';
    process.env.AGENT_PLATFORM_API_KEY = 'fake-agent-key';
    process.env.AGENT_PLATFORM_MODEL = 'gemini-fixture';
    process.env.AGENT_PLATFORM_THINKING_LEVEL = 'low';
    globalThis.fetch = async (url, init) => {
      requests.push({ url, init, body: JSON.parse(init.body) });
      const serialized = JSON.stringify(draft);
      return new Response(JSON.stringify({
        responseId: 'agent-response-1',
        candidates: [{
          content: {
            parts: [
              { text: serialized.slice(0, 20) },
              { thought: true, text: 'private reasoning that must be ignored' },
              { text: serialized.slice(20) }
            ]
          }
        }],
        usageMetadata: {
          promptTokenCount: 7,
          candidatesTokenCount: 11,
          thoughtsTokenCount: 5,
          totalTokenCount: 23
        }
      }), { status: 200 });
    };
    const result = await callNarrativeModel(scenarios.shopping);
    const request = requests[0];
    assert.equal(request.url, 'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-fixture:generateContent');
    assert.equal(request.url.includes('fake-agent-key'), false);
    assert.equal(request.init.headers['x-goog-api-key'], 'fake-agent-key');
    assert.equal(Object.hasOwn(request.init.headers, 'authorization'), false);
    assert.deepEqual(request.body.generationConfig, {
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingLevel: 'LOW' }
    });
    assert.ok(request.body.systemInstruction.parts[0].text);
    assert.deepEqual(request.body.contents.map(content => content.role), ['user']);
    for (const key of ['temperature', 'topP', 'topK', 'seed', 'reasoning_effort', 'tools']) {
      assert.equal(Object.hasOwn(request.body, key), false);
    }
    assert.equal(JSON.stringify(request.body).includes('fake-agent-key'), false);
    assert.equal(result.backend, 'agent-platform');
    assert.equal(result.model, 'gemini-fixture');
    assert.equal(result.reasoningEffort, 'low');
    assert.equal(result.responseId, 'agent-response-1');
    assert.deepEqual(result.usage, { prompt_tokens: 7, completion_tokens: 11, input_tokens: 7, output_tokens: 16, reasoning_output_tokens: 5, total_tokens: 23 });
    assert.deepEqual(result.draft, draft);
    assert.equal(JSON.stringify(result).includes('private reasoning'), false);
    assert.equal(JSON.stringify(result).includes('fake-agent-key'), false);

    const converted = buildAgentPlatformRequest([
      { role: 'system', content: 'first' },
      { role: 'developer', content: 'second' },
      { role: 'user', content: 'question' },
      { role: 'assistant', content: 'answer' }
    ]);
    assert.equal(converted.systemInstruction.parts[0].text, 'first\n\nsecond');
    assert.deepEqual(converted.contents, [
      { role: 'user', parts: [{ text: 'question' }] },
      { role: 'model', parts: [{ text: 'answer' }] }
    ]);
    assert.deepEqual(converted.generationConfig, { responseMimeType: 'application/json' });

    process.env.AGENT_PLATFORM_MODE = 'standard';
    process.env.AGENT_PLATFORM_PROJECT = 'test-project';
    process.env.AGENT_PLATFORM_LOCATION = 'global';
    await callNarrativeModel(scenarios.shopping);
    assert.equal(
      requests[1].url,
      'https://aiplatform.googleapis.com/v1/projects/test-project/locations/global/publishers/google/models/gemini-fixture:generateContent'
    );
    process.env.AGENT_PLATFORM_LOCATION = 'europe-west4';
    await callNarrativeModel(scenarios.shopping);
    assert.equal(
      requests[2].url,
      'https://europe-west4-aiplatform.googleapis.com/v1/projects/test-project/locations/europe-west4/publishers/google/models/gemini-fixture:generateContent'
    );
  } finally {
    globalThis.fetch = originalFetch;
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('Agent Platform Action Adjudicator reuses native transport and redacts provider failures', async () => {
  const { callActionAdjudicator } = await import('../scripts/ai-narrative-smoke.mjs');
  const keys = ['AI_BACKEND', 'AGENT_PLATFORM_MODE', 'AGENT_PLATFORM_API_KEY', 'AGENT_PLATFORM_MODEL'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const assessment = {
    status: 'allowed',
    softItemAcquisition: null,
    normalizedIntent: { action: 'observe', execution: 'execute' },
    targetRefs: [],
    requiredFacts: [],
    satisfiedFacts: [],
    missingFacts: [],
    authoritativeEvidence: [],
    allowedOutcomeScope: ['describe observation'],
    forbiddenOutcomeClaims: ['state change'],
    reason: 'No state change is requested.'
  };
  const request = {
    transactionId: 'tx:agent-platform',
    task: { taskName: 'generateActionInfo' },
    playerAction: 'Look around',
    parsedIntent: { kind: 'free-action' },
    authoritativeContext: { entities: [] }
  };
  try {
    process.env.AI_BACKEND = 'agent-platform';
    process.env.AGENT_PLATFORM_MODE = 'express';
    process.env.AGENT_PLATFORM_API_KEY = 'fake-agent-secret';
    process.env.AGENT_PLATFORM_MODEL = 'agent-action-model';
    globalThis.fetch = async (_url, init) => {
      const body = JSON.parse(init.body);
      assert.equal(body.contents[0].role, 'user');
      return new Response(JSON.stringify({
        responseId: 'agent-action-1',
        candidates: [{ content: { parts: [{ text: JSON.stringify(assessment) }] } }],
        usageMetadata: { totalTokenCount: 9 }
      }), { status: 200 });
    };
    const result = await callActionAdjudicator(request);
    assert.equal(result.backend, 'agent-platform');
    assert.deepEqual(result.assessment, assessment);
    assert.equal(result.responseId, 'agent-action-1');
    assert.deepEqual(result.usage, { total_tokens: 9 });

    globalThis.fetch = async () => new Response(JSON.stringify({
      error: { message: 'Rejected fake-agent-secret' }
    }), { status: 401 });
    await assert.rejects(
      () => callActionAdjudicator(request),
      error => {
        assert.match(error.message, /Rejected \[redacted\]/);
        assert.doesNotMatch(error.message, /fake-agent-secret/);
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('generic compatible API keeps its existing URL, key, and model contract', async () => {
  const { callNarrativeModel, resolveBackendGenerationOptions, scenarios } = await import('../scripts/ai-narrative-smoke.mjs');
  const previous = {
    AI_BACKEND: process.env.AI_BACKEND,
    AI_API_URL: process.env.AI_API_URL,
    AI_API_KEY: process.env.AI_API_KEY,
    AI_MODEL: process.env.AI_MODEL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL
  };
  const originalFetch = globalThis.fetch;
  let captured;
  try {
    process.env.AI_BACKEND = 'api';
    process.env.AI_API_URL = 'https://compatible.example.test/chat/completions';
    process.env.AI_API_KEY = 'fake-compatible-key';
    process.env.AI_MODEL = 'compatible-test-model';
    process.env.GEMINI_API_KEY = 'unused-gemini-key';
    process.env.GEMINI_MODEL = 'unused-gemini-model';
    globalThis.fetch = async (url, init) => {
      captured = { url, init, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({
          blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: '兼容接口返回正文。' }],
          sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
          evidence: {}
        }) } }]
      }), { status: 200 });
    };
    const result = await callNarrativeModel(scenarios.shopping);
    assert.deepEqual(resolveBackendGenerationOptions(), {
      backend: 'api',
      model: 'compatible-test-model',
      reasoningEffort: null
    });
    assert.equal(captured.url, 'https://compatible.example.test/chat/completions');
    assert.equal(captured.init.headers.authorization, 'Bearer fake-compatible-key');
    assert.equal(captured.body.model, 'compatible-test-model');
    assert.equal(captured.body.temperature, 0.75);
    assert.equal(Object.hasOwn(captured.body, 'top_p'), false);
    assert.equal(Object.hasOwn(captured.body, 'top_k'), false);
    assert.equal(result.backend, 'api');
    assert.equal(result.model, 'compatible-test-model');
    assert.equal(JSON.stringify(captured).includes('unused-gemini-key'), false);
    assert.equal(JSON.stringify(captured).includes('unused-gemini-model'), false);
  } finally {
    globalThis.fetch = originalFetch;
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('Codex executable resolution never selects the sandbox command shim', async () => {
  const { resolveCodexExecutable } = await import('../scripts/ai-narrative-smoke.mjs');
  const winRoot = ['C', ':'].join('');
  const installedPath = `${winRoot}\\Program Files\\Codex\\codex.exe`;
  const probe = async candidate => ({ ok: candidate === installedPath, reason: candidate === installedPath ? '' : 'rejected' });
  assert.equal(await resolveCodexExecutable(
    { AI_CODEX_PATH: installedPath, PATH: '', USERPROFILE: `${winRoot}\\Users\\player` },
    probe
  ), installedPath);
  assert.equal(
    await resolveCodexExecutable(
      { AI_CODEX_PATH: `  ${winRoot}\\Tools\\codex.exe  `, PATH: '', USERPROFILE: `${winRoot}\\Users\\player` },
      async candidate => ({ ok: candidate === `${winRoot}\\Tools\\codex.exe`, reason: 'explicit path rejected' })
    ),
    `${winRoot}\\Tools\\codex.exe`
  );
  await assert.rejects(
    () => resolveCodexExecutable(
      { AI_CODEX_PATH: `${winRoot}\\Program Files\\WindowsApps\\Codex\\codex.exe`, PATH: '' },
      async () => ({ ok: false, reason: 'rejected' })
    ),
    /private or WindowsApps path/
  );
});

test('managed runtime is discovered before project standalone and PATH', async () => {
  const { inspectCodexRuntime, resolveCodexExecutable } = await import('../scripts/ai-narrative-smoke.mjs');
  const localAppData = process.platform === 'win32'
    ? ['C', ':', '\\Users\\player\\AppData\\Local'].join('')
    : ['', 'tmp', 'player-local'].join('/');
  const managed = path.join(localAppData, 'TextAdventureSimulator', 'runtime', 'codex', process.platform === 'win32' ? 'codex.exe' : 'codex');
  const env = { LOCALAPPDATA: localAppData, PATH: process.platform === 'win32' ? ['C', ':', '\\Tools'].join('') : ['', 'tools'].join('/') };
  const probed = [];
  const probe = async candidate => {
    probed.push(candidate);
    return { ok: true, version: 'codex 0.145.0', reason: '' };
  };
  const status = await inspectCodexRuntime(env, probe, { checkLogin: false });
  assert.equal(status.source, 'managed runtime');
  assert.equal(status.path, managed);
  assert.equal(await resolveCodexExecutable(env, probe), managed);
  assert.deepEqual(probed, [managed, managed]);
});

test('global npm Codex CLI is selected before an older project standalone CLI', async () => {
  const { inspectCodexRuntime } = await import('../scripts/ai-narrative-smoke.mjs');
  if (process.platform !== 'win32') return;
  const appData = path.join('C:', 'Users', 'player', 'AppData', 'Roaming');
  const globalCli = path.join(appData, 'npm', 'node_modules', '@openai', 'codex', 'node_modules', '@openai', 'codex-win32-x64', 'vendor', 'x86_64-pc-windows-msvc', 'bin', 'codex.exe');
  const result = await inspectCodexRuntime({ APPDATA: appData, PATH: '' },
    async candidate => ({ ok: candidate === globalCli, version: candidate === globalCli ? 'codex-cli 0.156.1' : '', reason: 'missing' }),
    { checkLogin: false });
  assert.equal(result.source, 'global npm Codex CLI');
  assert.equal(result.path, globalCli);
});

test('explicit AI_CODEX_PATH wins over an available managed runtime', async () => {
  const { inspectCodexRuntime, resolveCodexExecutable } = await import('../scripts/ai-narrative-smoke.mjs');
  const localAppData = process.platform === 'win32'
    ? ['C', ':', '\\Users\\player\\AppData\\Local'].join('')
    : ['', 'tmp', 'player-local'].join('/');
  const explicit = process.platform === 'win32'
    ? ['C', ':', '\\Tools\\codex.exe'].join('')
    : ['', 'tools', 'codex'].join('/');
  const managed = path.join(localAppData, 'TextAdventureSimulator', 'runtime', 'codex', process.platform === 'win32' ? 'codex.exe' : 'codex');
  const env = { AI_CODEX_PATH: explicit, LOCALAPPDATA: localAppData, PATH: '' };
  const probed = [];
  const probe = async candidate => {
    probed.push(candidate);
    return { ok: candidate === explicit || candidate === managed, version: 'codex 0.145.0', reason: '' };
  };
  const status = await inspectCodexRuntime(env, probe, { checkLogin: false });
  assert.equal(status.source, 'AI_CODEX_PATH');
  assert.equal(status.path, explicit);
  assert.equal(await resolveCodexExecutable(env, probe), explicit);
  assert.deepEqual(probed, [explicit, explicit]);
});

test('a managed install is the executable selected for subsequent Narrator calls', async () => {
  const { createCodexRuntimeManager } = await import('../scripts/codex-runtime-manager.mjs');
  const { resolveCodexExecutable } = await import('../scripts/ai-narrative-smoke.mjs');
  const localAppData = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-managed-discovery-'));
  const managedRoot = path.join(localAppData, 'TextAdventureSimulator', 'runtime', 'codex');
  const asset = path.join(localAppData, 'candidate.exe');
  fs.writeFileSync(asset, 'managed-codex');
  const manager = createCodexRuntimeManager({ rootPath: managedRoot, probe: async () => ({ ok: true, stdout: 'codex 0.145.0', code: 0 }) });
  const installed = await manager.install({ assetPath: asset, version: '0.145.0' });
  const selected = await resolveCodexExecutable(
    { LOCALAPPDATA: localAppData, PATH: '' },
    async candidate => ({ ok: candidate === installed.path, version: candidate === installed.path ? 'codex 0.145.0' : '', reason: 'missing' })
  );
  assert.equal(selected, installed.path);
});

test('local launcher leaves Codex executable discovery to the AI bridge', () => {
  const launcher = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'start-local-game.ps1'), 'utf8');
  assert.doesNotMatch(launcher, /\$env:AI_CODEX_PATH\s*=/);
  assert.doesNotMatch(launcher, /standaloneCodexPath|Get-Command codex(?:\.exe)?|codex-path\.txt/);
});

test('local launcher cannot overwrite an existing AI_CODEX_PATH', () => {
  const launcher = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'start-local-game.ps1'), 'utf8');
  assert.doesNotMatch(launcher, /(?:Set-Item|Remove-Item)\s+(?:-Path\s+)?Env:AI_CODEX_PATH|\$env:AI_CODEX_PATH\s*=/i);
});

test('Codex CLI arguments are shared by narrative and localization calls', async () => {
  const { buildCodexCliArgs } = await import('../scripts/ai-narrative-smoke.mjs');
  const runtimeDir = ['C', ':', '\\tmp\\codex'].join('');
  assert.deepEqual(buildCodexCliArgs(runtimeDir, { model: 'gpt-5.6-sol', reasoningEffort: 'low' }), [
    'exec', '--json', '--ephemeral', '--sandbox', 'read-only', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check',
    '--color', 'never', '--cd', runtimeDir, '--model', 'gpt-5.6-sol', '-c', 'model_reasoning_effort="low"', '-'
  ]);
});

test('Codex process receives a complete prompt and stdin EOF', async () => {
  const os = await import('node:os');
  const { runCodexProcess } = await import('../scripts/ai-narrative-smoke.mjs');
  const result = await runCodexProcess(
    process.execPath,
    ['-e', "let input='';process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>input+=chunk);process.stdin.on('end',()=>process.stdout.write(input));"],
    'prompt payload',
    os.tmpdir(),
    5000
  );
  assert.equal(result.stdout, 'prompt payload');
});

test('Codex process failures expose stable public codes without persisting stderr details', async () => {
  const { runCodexProcess } = await import('../scripts/ai-narrative-smoke.mjs');
  const cwd = os.tmpdir();
  const expectCode = async (promise, code) => {
    await assert.rejects(promise, error => {
      assert.equal(error.publicCode, code);
      assert.ok(error.publicDetail);
      assert.doesNotMatch(error.publicDetail, /PRIVATE_STDERR_MARKER/);
      return true;
    });
  };

  await expectCode(
    runCodexProcess(
      process.execPath,
      ['-e', "process.stderr.write('stream disconnected PRIVATE_STDERR_MARKER');process.exit(7)"],
      '',
      cwd,
      5000
    ),
    'codex-stream-disconnected'
  );
  await expectCode(
    runCodexProcess(
      process.execPath,
      ['-e', "process.stderr.write('PRIVATE_STDERR_MARKER');process.exit(9)"],
      '',
      cwd,
      5000
    ),
    'codex-process-exit-nonzero'
  );
  await expectCode(
    runCodexProcess(
      process.execPath,
      ['-e', 'setInterval(() => {}, 1000)'],
      '',
      cwd,
      30
    ),
    'codex-process-timeout'
  );
  await expectCode(
    runCodexProcess(
      path.join(cwd, `missing-codex-${process.pid}-${Date.now()}`),
      [],
      '',
      cwd,
      5000
    ),
    'codex-process-start-failed'
  );
});

test('empty Codex output retains only bounded generation metadata', async () => {
  const { assertCodexNarrativeOutput } = await import('../scripts/ai-narrative-smoke.mjs');
  const generationResult = {
    backend: 'codex',
    model: 'gpt-5.6-terra',
    reasoningEffort: 'low',
    latencyMs: 12,
    usage: null,
    responseId: null
  };
  assert.throws(
    () => assertCodexNarrativeOutput({ stdout: ' \n' }, generationResult),
    error => {
      assert.equal(error.publicCode, 'codex-empty-output');
      assert.deepEqual(error.generationResult, generationResult);
      assert.equal(Object.hasOwn(error.generationResult, 'rawResponse'), false);
      return true;
    }
  );
});
