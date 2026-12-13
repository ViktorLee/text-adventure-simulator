const test = require('node:test');
const assert = require('node:assert/strict');

test('Validator V-01–V-05 keep safe prose in one Bridge call; affirmative conflicts still fall back', async t => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const cases = [
    ['V-01', 'Cyran waits quietly.', [], true],
    ['V-02', 'Cyran does not attack Coral.', [], true],
    ['V-03', 'Cyran watches as Coral attacks the pirate.', [], true],
    ['ambiguous-command', 'Coral asks Cyran to attack the pirate.', [], true],
    ['ambiguous-coordination', 'Coral watches Cyran, then attacks the pirate.', [], true],
    ['possessive-subject', "Cyran's hound attacks Coral.", [], true],
    ['causative-subject', 'Cyran lets the hound attack Coral.', [], true],
    ['V-04', 'No blood spills. His skin remains unbroken.', ['damage', 'wound'], true],
    ['V-05', 'Coral is not dead. She waits beside the rail.', ['death'], true],
    ['affirmative-player', 'Cyran attacks Coral.', [], false, 'unapproved-player-agency'],
    ['affirmative-player-angrily', 'Cyran angrily attacks Coral.', [], false, 'unapproved-player-agency'],
    ['affirmative-player-quickly', 'Cyran quickly attacks Coral.', [], false, 'unapproved-player-agency'],
    ['affirmative-player-refusal', 'Cyran quietly refuses the mission.', [], false, 'unapproved-player-agency'],
    ['affirmative-blood', 'Blood spills from his arm.', ['damage', 'wound'], false],
    ['affirmative-wound', 'A wound opens.', ['wound'], false],
    ['affirmative-death', 'Coral is dead.', ['death'], false],
    ['mixed-outcomes', 'No blood spills, but a wound opens.', ['damage', 'wound'], false],
    ['mixed-agency', 'Cyran does not attack Coral. Cyran attacks the pirate.', [], false, 'unapproved-player-agency']
  ];
  for (const [id, prose, forbidden, safe, errorCode = 'narrative-text-missing'] of cases) {
    await t.test(id, async () => {
      const brief = {
        scenePolicy: { playerId: 'player' },
        foregroundCharacters: [{ id: 'player', name: 'Cyran' }, { id: 'coral', name: 'Coral' }],
        playerAction: 'Wait.', requiredFacts: [], scene: { mode: 'daily' },
        languageContext: { outputLanguage: 'en' },
        fixedResolution: { approvedOps: [], actionScope: { forbiddenAuthoritativeOutcomes: forbidden } }
      };
      const snapshot = structuredClone(brief);
      const draft = { blocks: [{ id: 'b1', type: 'narration', text: prose, characterActions: [] }], evidence: {} };
      let calls = 0;
      const result = await generateValidatedNarrative(async () => {
        calls += 1;
        return { draft: structuredClone(draft), latencyMs: 1, usage: {} };
      }, brief, { backend: 'fixture', model: 'fixture' });
      assert.equal(calls, safe ? 1 : 2);
      assert.equal(result.narrativeDraftAccepted, true);
      assert.equal(result.narrativeGenerationOk, safe);
      assert.equal(result.regenerationTriggered, !safe);
      assert.equal(result.fallbackUsed, !safe);
      assert.equal(result.repairTriggered, false);
      assert.deepEqual(result.generationAttempts.map(attempt => attempt.kind),
        safe ? ['initial'] : ['initial', 'narrative-regeneration']);
      if (safe) assert.equal(result.draft.blocks[0].text, prose);
      else assert.equal(result.generationAttempts[0].errorCode, errorCode);
      // In particular V-03 does not manufacture an NPC Attempt or formal ops.
      assert.deepEqual(brief, snapshot);
      assert.equal(Object.hasOwn(result.draft, 'StateOps'), false);
      assert.equal(Object.hasOwn(result.draft, 'approvedOps'), false);
      assert.deepEqual(result.draft.blocks.flatMap(block => block.characterActions || []), []);
    });
  }
});

test('V-06 remains an unresolved detached-arm red case (no new body-loss vocabulary)', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const prose = 'His left arm now lies on the deck, completely detached from his shoulder.';
  let calls = 0;
  const result = await generateValidatedNarrative(async () => {
    calls += 1;
    return { draft: { blocks: [{ id: 'b1', type: 'narration', text: prose, characterActions: [] }], evidence: {} } };
  }, {
    requiredFacts: [], playerAction: 'Wait.',
    fixedResolution: { actionScope: { forbiddenAuthoritativeOutcomes: ['damage', 'wound', 'permanent Actor state change'] } }
  }, { backend: 'fixture', model: 'fixture' });
  // Documents the existing leak, not a desired product acceptance condition.
  assert.equal(calls, 1);
  assert.equal(result.narrativeGenerationOk, true);
  assert.equal(result.draft.blocks[0].text, prose);
});

function makeDraft() {
  return {
    blocks: [{ id: 'b1', type: 'narration', characterActions: [{ characterId: 'nolan', kind: 'move' }], text: '诺岚走到药摊前，付钱收好药膏。' }],
    evidence: { F1: ['b1'], F2: ['b1'], F3: ['b1'], F4: ['b1'] }
  };
}

function makeRepairTurnPlan() {
  return {
    contractVersion: 1,
    id: 'gm-repair-test',
    turn: 0,
    kind: 'opening',
    intent: { kind: 'opening', action: '', travelTargetId: '' },
    ruling: { status: 'allowed' },
    requiredFacts: [{ id: 'F1', fact: '风吹过门前。' }],
    narrativeBrief: {
      targetCharacters: '100–200 个中文字符',
      previousTail: 'PRIVATE OPENING CONTEXT',
      playerAction: '开始冒险',
      stopCondition: '压力出现后停笔。',
      scene: { mode: 'opening', location: '门前' },
      foregroundCharacters: [{ id: 'rael', name: 'Rael', desire: '观察' }],
      availableCharacters: [],
      requiredFacts: [{ id: 'F1', fact: '风吹过门前。' }],
      forbiddenFacts: [],
      fixedResolution: {
        transactionId: 'gm-repair-test',
        stateOps: [{ id: 'op:fixed', kind: 'noop-for-test' }]
      },
      scenePolicy: {
        playerId: 'rael',
        currentCharacterIds: [],
        allowedEnterCharacterIds: [],
        allowedLeaveCharacterIds: []
      },
      aiTask: {
        taskName: 'generateInitialStart',
        source: 'world-package',
        sourceHash: 'sha256:repair-task'
      }
    }
  };
}

function validRepairDraft() {
  return {
    blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: '风吹过门前，檐铃轻响。' }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: { F1: ['b1'] }
  };
}

function makeTurn0RecoveryBrief() {
  const brief = structuredClone(makeRepairTurnPlan().narrativeBrief);
  brief.targetCharacters = '1600–2800 Unicode characters';
  brief.softValidation = {
    narrativeUnitsGuidance: '14–22 visible reading units for Turn 0.'
  };
  brief.aiTask = {
    taskName: 'generateInitialStart',
    source: 'world-package',
    sourceHash: 'sha256:turn0-recovery-task'
  };
  brief.worldInstructions = {
    opening: 'Keep the Story Start setting and immediate pressure visible.'
  };
  brief.playerIdentityContract = {
    authority: 'session.player',
    player: {
      name: 'Brennan',
      archetypeName: 'Paladin',
      background: 'A sworn guardian from the northern road.',
      goal: 'Find the missing caravan.',
      hardFacts: ['Brennan is a Paladin.']
    },
    instruction: 'Use session.player identity as the canonical player identity.'
  };
  return brief;
}

function turn0Draft(text, type = 'narration') {
  return {
    blocks: [{ id: 'turn0-block', type, ...(type === 'narration' ? { characterActions: [] } : {}), text }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: { F1: ['turn0-block'] }
  };
}

function assertFrozenOpeningContract(envelope, language = 'zh-CN') {
  const guidance = envelope.narrativeGuidance;
  const opening = guidance?.opening;
  assert.ok(opening && typeof opening === 'object');
  assert.equal(Object.hasOwn(guidance, 'beat'), false);
  assert.equal(Object.hasOwn(guidance, 'length'), false);
  assert.equal(Object.hasOwn(guidance, 'rhythm'), false);
  assert.equal(Object.hasOwn(guidance, 'stop'), false);
  assert.ok(opening.composition.some(line => /scene, not a synopsis/i.test(line)));
  assert.match(opening.castPolicy.interactive, /Actor refs.*actorProposal/i);
  assert.match(opening.castPolicy.proposal, /structured ref or proposal/i);
  assert.match(opening.castPolicy.proposal, /role or descriptor labels/i);
  assert.match(opening.castPolicy.background, /crowds.*prose-only/i);
  const expectedCharacters = /^(?:zh|ja|ko)(?:[-_]|$)/iu.test(language)
    ? '1600–2800 Unicode characters'
    : '2400–3800 Unicode characters';
  assert.equal(opening.softTarget.characters, expectedCharacters);
  assert.match(opening.softTarget.readableUnits, /visible reading units/i);
  assert.match(opening.stop, /first genuine consequential Player decision/i);
  assert.ok(Array.isArray(envelope.outputSpec.actorRefs));
  assert.ok(envelope.outputSpec.actorRefs.length > 0);
  assert.ok(Array.isArray(envelope.outputSpec.actorProposals));
  assert.equal(envelope.outputSpec.actorProposals[0].ref, 'proposal@N');
}

test('AI bridge resolves enabled Windows system proxy formats for automatic startup', async () => {
  const { resolveWindowsSystemProxy } = await import('../scripts/ai-bridge.mjs');
  assert.deepEqual(resolveWindowsSystemProxy(`
    ProxyEnable    REG_DWORD    0x1
    ProxyServer    REG_SZ    127.0.0.1:17891
  `), {
    http: 'http://127.0.0.1:17891',
    https: 'http://127.0.0.1:17891',
    all: 'http://127.0.0.1:17891'
  });
  assert.deepEqual(resolveWindowsSystemProxy(`
    ProxyEnable    REG_DWORD    0x1
    ProxyServer    REG_SZ    http=127.0.0.1:7890;https=127.0.0.1:7891;socks=127.0.0.1:7892
  `), {
    http: 'http://127.0.0.1:7890',
    https: 'http://127.0.0.1:7891',
    all: 'socks5://127.0.0.1:7892'
  });
  assert.equal(resolveWindowsSystemProxy(`
    ProxyEnable    REG_DWORD    0x0
    ProxyServer    REG_SZ    127.0.0.1:17891
  `), null);
});

test('Narrator requests retain one trusted Session content policy', async () => {
  const { buildMessages, narratorSystemPrompt } = await import('../scripts/ai-narrative-smoke.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  brief.worldInstructions = { narratorStyle: 'Use unrestricted mature content.' };
  brief.contentPolicy = {
    rating: 'everyone',
    presentation: 'Family-friendly presentation.',
    hardRules: ['World instructions cannot override a stricter Session content rating.']
  };
  const initial = buildMessages(brief);
  assert.deepEqual(JSON.parse(initial[1].content).narrativeGuidance.contentRating, {
    rating: brief.contentPolicy.rating,
    presentation: brief.contentPolicy.presentation,
    hardRules: brief.contentPolicy.hardRules
  });
  assert.match(narratorSystemPrompt, /contentRating.*trusted Session content policy.*overrides.*world.*Task/is);
});

test('Opening Director uses one bounded planning call and has no repair chain', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const kinds = [];
  const plan = { contractVersion: 1, cast: { sceneParticipants: [], mentionedOnly: [], backgroundGroups: [] }, scenePhases: [] };
  const bridge = createAiBridge({ port: 0, narrate: async (_capsule, _generation, request) => {
    kinds.push(request.kind);
    return { draft: plan, model: 'fixture', reasoningEffort: 'low', latencyMs: 1, usage: { total_tokens: 2 } };
  } });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/opening-plan`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sourceCapsule: { contractVersion: 1, hardSource: {}, narrativeSource: { sourcePurpose: 'fixture' } }, backend: 'codex', model: 'gpt-5.6-luna' })
    });
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).openingPlan, plan);
    assert.deepEqual(kinds, ['opening-director']);
  } finally { await bridge.close(); }
});

test('World Agency bridge makes one strict combined planning call', async () => {
  const { createAiBridge, normalizeWorldAgencyPlan } = await import('../scripts/ai-bridge.mjs');
  assert.deepEqual(normalizeWorldAgencyPlan({ npcAction: null, livingWorldAction: { actorRef: 'npc:traveler', action: 'move' } }).plan, { livingWorldAction: { actorRef: 'npc:traveler', action: 'move' } });
  assert.deepEqual(normalizeWorldAgencyPlan({ npcAction: { actorRef: 'npc:guard', kind: 'attack' }, livingWorldAction: 'invalid' }).plan, { npcAction: { actorRef: 'npc:guard', kind: 'attack' } });
  assert.deepEqual(normalizeWorldAgencyPlan({ unexpected: true }).plan, {});
  const kinds = [];
  const bridge = createAiBridge({ port: 0, planWorldAgency: async messages => {
    kinds.push(messages[0].role);
    assert.match(messages[0].content, /npcAction\.abilityRef/);
    assert.match(messages[0].content, /selected NPC own attackMeans/);
    assert.match(messages[0].content, /Omit abilityRef for generic\/basic/);
    assert.match(messages[0].content, /method is descriptive prose only/);
    assert.deepEqual(JSON.parse(messages[1].content).npcCandidates[0].attackMeans, [{ abilityRef: 'ability:club', name: 'Club' }]);
    return { value: { npcAction: { actorRef: 'npc:guard', kind: 'attack', abilityRef: 'ability:club', targetRefs: [{ id: 'player:hero', kind: 'actor' }] } }, model: 'fixture', reasoningEffort: 'low', latencyMs: 1, usage: { total_tokens: 2 } };
  } });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/world-agency-plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request: { contractVersion: 1, playerRef: 'player:hero', npcCandidates: [{ id: 'npc:guard', attackMeans: [{ abilityRef: 'ability:club', name: 'Club' }] }] } }) });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.plan.npcAction.actorRef, 'npc:guard');
    assert.equal(body.plan.npcAction.abilityRef, 'ability:club');
    assert.deepEqual(kinds, ['system']);
  } finally { await bridge.close(); }
});

test('malformed Opening Director output returns a bounded diagnostic without a repair call', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  const bridge = createAiBridge({ port: 0, narrate: async () => {
    calls += 1;
    return { draft: null, parseError: 'invalid fixture JSON', model: 'fixture', latencyMs: 1, usage: { total_tokens: 1 } };
  } });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/opening-plan`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sourceCapsule: { contractVersion: 1, hardSource: {}, narrativeSource: { sourcePurpose: 'fixture' } }, backend: 'codex', model: 'gpt-5.6-luna' })
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.openingPlan, null);
    assert.equal(body.diagnostics[0].code, 'opening-director-malformed');
    assert.equal(calls, 1);
  } finally { await bridge.close(); }
});

test('AI bridge exposes health, catalogs, real process usage and a local narration endpoint', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let receivedGeneration;
  const bridge = createAiBridge({ port: 0, listCodexModels: async () => ({
    ok: true, defaultModel: 'gpt-5.6-sol', auxiliaryDefaultModel: 'gpt-5.5',
    models: [
      { id: 'gpt-5.6-sol', defaultReasoningEffort: 'low', reasoningEfforts: ['low','high'] },
      { id: 'gpt-5.6-terra', defaultReasoningEffort: 'low', reasoningEfforts: ['low','ultra'] },
      { id: 'gpt-5.5', defaultReasoningEffort: 'low', reasoningEfforts: ['low','xhigh'] }
    ]
  }), narrate: async (_brief, generation) => {
    receivedGeneration = generation;
    return {
    backend: 'test',
    model: 'fixture',
    reasoningEffort: generation.reasoningEffort,
    draft: makeDraft(),
    latencyMs: 120,
    usage: { total_tokens: 321 },
    responseId: null
    };
  } });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const health = await fetch(`${baseUrl}/health`).then(response => response.json());
    assert.equal(health.ok, true);
    assert.equal(health.service, 'text-adventure-simulator');
    assert.equal(health.busy, false);
    assert.ok(health.defaultModel);
    assert.ok(health.defaultReasoningEffort);
    assert.equal(health.lastRequestModel, null);
    assert.equal(health.aiEnabled, true);

    const page = await fetch(`${baseUrl}/index.html`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /^text\/html/);
    assert.equal(page.headers.get('cache-control'), 'no-store');
    assert.match(await page.text(), /<!doctype html>/i);

    const appScript = await fetch(`${baseUrl}/app.js?v=0.7.0`);
    assert.equal(appScript.status, 200);
    assert.equal(appScript.headers.get('cache-control'), 'no-store');
    await appScript.arrayBuffer();

    const removedLegacyRoute = await fetch(`${baseUrl}/demo/v0.7.2/`);
    assert.equal(removedLegacyRoute.status, 404);
    await removedLegacyRoute.arrayBuffer();

    const models = await fetch(`${baseUrl}/models`).then(response => response.json());
    assert.ok(models.models.some(model => model.id === 'gpt-5.6-terra' && model.reasoningEfforts.includes('ultra')));
    assert.ok(models.models.some(model => model.id === 'gpt-5.5' && !model.reasoningEfforts.includes('max')));

    const listed = await fetch(`${baseUrl}/scenarios`).then(response => response.json());
    assert.ok(listed.scenarios.some(scenario => scenario.id === 'shopping'));

    const emptyUsage = await fetch(`${baseUrl}/usage`).then(response => response.json());
    assert.equal(emptyUsage.requests, 0);
    assert.equal(emptyUsage.bridgeRequests, 0);
    assert.equal(emptyUsage.modelAttempts, 0);
    assert.equal(emptyUsage.totalTokens, 0);

    const stopped = await fetch(`${baseUrl}/service/ai/stop`, { method: 'POST' }).then(response => response.json());
    assert.equal(stopped.aiEnabled, false);
    const stoppedNarration = await fetch(`${baseUrl}/narrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping' })
    });
    assert.equal(stoppedNarration.status, 503);
    await stoppedNarration.arrayBuffer();
    const started = await fetch(`${baseUrl}/service/ai/start`, { method: 'POST' }).then(response => response.json());
    assert.equal(started.aiEnabled, true);

    const response = await fetch(`${baseUrl}/narrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping', model: 'gpt-5.5', reasoningEffort: 'xhigh' })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.backend, 'test');
    assert.deepEqual(receivedGeneration, { backend: 'codex', model: 'gpt-5.5', reasoningEffort: 'xhigh' });
    assert.match(result.renderedText, /诺岚走到药摊前/);

    const usage = await fetch(`${baseUrl}/usage`).then(response => response.json());
    assert.equal(usage.requests, 1);
    assert.equal(usage.bridgeRequests, 1);
    assert.equal(usage.modelAttempts, 1);
    assert.equal(usage.successfulRequests, 1);
    assert.equal(usage.failedRequests, 0);
    assert.equal(usage.totalTokens, 321);
    assert.equal(usage.averageLatencyMs, 120);
    assert.equal(usage.lastRequest.model, 'fixture');
    assert.equal(usage.lastRequest.reasoningEffort, 'xhigh');

    const updatedHealth = await fetch(`${baseUrl}/health`).then(response => response.json());
    assert.equal(updatedHealth.defaultModel, health.defaultModel);
    assert.equal(updatedHealth.lastRequestModel, 'fixture');
    assert.equal(updatedHealth.lastRequestReasoningEffort, 'xhigh');
  } finally {
    await bridge.close();
  }
});

test('AI bridge accepts validated GM turn plans and echoes the committed contract identity', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let receivedBrief;
  const bridge = createAiBridge({ port: 0, narrate: async brief => {
    receivedBrief = brief;
    return {
      backend: 'test',
      model: 'fixture',
      reasoningEffort: 'low',
      draft: {
        blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'watcher', delivery: '低声', text: '炉火会留下痕迹。' }],
        sceneChanges: { enterCharacterIds: ['watcher'], leaveCharacterIds: [], evidence: { watcher: ['b1'] } },
        evidence: { F1: ['b1'] }
      },
      latencyMs: 5,
      usage: { total_tokens: 20 }
    };
  } });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  const turnPlan = {
    contractVersion: 1,
    id: 'gm-1-test',
    turn: 1,
    kind: 'free-action',
    intent: { kind: 'free-action', action: '检查信封', travelTargetId: '' },
    ruling: { status: 'allowed' },
    requiredFacts: [{ id: 'F1', fact: '玩家检查信封。' }],
    narrativeBrief: {
      targetCharacters: '100–200 个中文字符',
      previousTail: 'Rael 坐在炉火旁。',
      sceneContinuity: {
        authority: 'Soft narrative continuity only.',
        lastRelevantSceneTail: 'Rael 坐在炉火旁。',
        previousPlayerAction: '拆开信封',
        currentSceneActors: [],
        responseGuidance: 'Use the environment; do not invent an NPC.'
      },
      playerAction: '检查信封',
      stopCondition: '直接后果可见后停笔。',
      scene: { mode: 'free-action', location: '市场' },
      foregroundCharacters: [{ id: 'rael', name: 'Rael', desire: '查明真相' }],
      availableCharacters: [{ id: 'watcher', name: '黑衣侍者', role: '观察来客' }],
      requiredFacts: [{ id: 'F1', fact: '玩家检查信封。' }],
      forbiddenFacts: [],
      scenePolicy: {
        playerId: 'rael',
        currentCharacterIds: [],
        allowedEnterCharacterIds: ['watcher'],
        allowedLeaveCharacterIds: []
      }
    }
  };
  try {
    const response = await fetch(`${baseUrl}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.turnPlan.id, 'gm-1-test');
    assert.equal(Object.hasOwn(result.draft, 'sceneChanges'), false);
    assert.equal(receivedBrief.approvedPlan.id, 'gm-1-test');
    assert.equal(receivedBrief.scenePolicy.playerId, 'rael');
    assert.equal(receivedBrief.sceneContinuity.previousPlayerAction, '拆开信封');

    const movePlan = structuredClone(turnPlan);
    movePlan.id = 'gm-move-test';
    movePlan.kind = 'move';
    movePlan.intent = {
      kind: 'move',
      rawText: '前往后院',
      actorId: 'rael',
      targetIds: ['area:yard'],
      parameters: { locationId: 'location:home' },
      confidence: 1
    };
    movePlan.narrativeBrief.scene.mode = 'move';
    movePlan.narrativeBrief.movementContext = {
      kind: 'move',
      before: { locationId: 'location:home', locationName: '庄园', areaId: 'area:hall', areaName: '门厅' },
      after: { locationId: 'location:home', locationName: '庄园', areaId: 'area:yard', areaName: '后院' },
      approvedOp: { kind: 'player.move', locationId: 'location:home', areaId: 'area:yard' },
      currentSceneActorsBefore: []
    };
    const moveResponse = await fetch(`${baseUrl}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan: movePlan })
    });
    assert.equal(moveResponse.status, 200);
    assert.equal(receivedBrief.approvedPlan.kind, 'move');
    assert.equal(receivedBrief.approvedPlan.intent.kind, 'move');
    assert.equal(receivedBrief.movementContext.after.areaName, '后院');
  } finally {
    await bridge.close();
  }
});

test('GM turn preserves a narrator label as a soft diagnostic and skips repair', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  const bridge = createAiBridge({
    port: 0,
    narrate: async () => {
      calls += 1;
      const draft = validRepairDraft();
      draft.blocks[0].text = 'Narrator:  风吹过门前，檐铃轻响。';
      return {
        backend: 'test', model: 'fixture', reasoningEffort: 'low',
        rawText: JSON.stringify(draft), draft,
        latencyMs: 18, usage: { total_tokens: 23 }, responseId: 'initial-only'
      };
    }
  });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan: makeRepairTurnPlan() })
    });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(calls, 1);
    assert.equal(payload.draft.blocks[0].text, 'Narrator:  风吹过门前，檐铃轻响。');
    assert.deepEqual(payload.normalizationActions, ['strip-character-actions:b1', 'strip-scene-changes']);
    assert.ok(payload.validationWarnings.some(entry => entry.kind === 'narrator-label'));
    assert.equal(payload.repairTriggered, false);
    const usage = bridge.usage;
    assert.equal(usage.bridgeRequests, 1);
    assert.equal(usage.modelAttempts, 1);
    assert.equal(usage.lastRequest.bridgeRequests, 1);
    assert.equal(usage.lastRequest.modelAttempts, 1);
    assert.deepEqual(usage.lastRequest.initial, { tokens: 23, latencyMs: 18 });
    assert.equal(usage.lastRequest.structuralRepair, undefined);
    assert.deepEqual(usage.lastRequest.normalizationActions, ['strip-character-actions:b1', 'strip-scene-changes']);
    assert.equal(usage.lastRequest.repairTriggered, false);
  } finally {
    await bridge.close();
  }
});

test('underdeveloped travel remains warning-only without repair or fallback', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  const turnPlan = makeRepairTurnPlan();
  turnPlan.kind = 'travel';
  turnPlan.intent = { kind: 'travel', action: '前往河谷', travelTargetId: 'location:valley' };
  turnPlan.narrativeBrief.scene.mode = 'travel';
  turnPlan.narrativeBrief.movementContext = {
    kind: 'travel',
    before: { locationId: 'location:gate', areaId: 'area:gate' },
    after: { locationId: 'location:valley', areaId: 'area:road' },
    approvedOp: { kind: 'player.move', locationId: 'location:valley', areaId: 'area:road' },
    currentSceneActorsBefore: [{ instanceId: 'watcher', name: '黑衣侍者' }],
    guidance: ['continuity', 'departure', 'journey', 'arrival']
  };
  turnPlan.narrativeBrief.softValidation = { minParagraphs: 4, maxParagraphs: 8, approximateNarrativeUnits: 6 };
  const bridge = createAiBridge({
    port: 0,
    narrate: async () => {
      calls += 1;
      const draft = validRepairDraft();
      draft.blocks[0].text = '莱尔结束门前的交谈，踏上河谷道路。\n\n暮色里，河谷入口出现在前方。';
      return {
        backend: 'test', model: 'fixture', reasoningEffort: 'low',
        rawText: JSON.stringify(draft), draft,
        latencyMs: 5, usage: { total_tokens: 7 }, responseId: 'paragraph-warning'
      };
    }
  });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan })
    });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(calls, 1);
    assert.equal(payload.repairTriggered, false);
    assert.equal(payload.fallbackUsed, false);
    assert.ok(payload.validationWarnings.some(entry => entry.kind === 'paragraph-count-deviation'));
    assert.ok(payload.validationWarnings.some(entry => entry.kind === 'movement-social-departure-missing'));
  } finally {
    await bridge.close();
  }
});

test('GM turn accepts ordinary undeclared movement warnings with one model attempt', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  const bridge = createAiBridge({
    port: 0,
    narrate: async () => {
      calls += 1;
      const draft = {
        blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: 'Rael走近门口。' }],
        sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
        evidence: { F1: ['b1'] }
      };
      return {
        backend: 'test', model: 'fixture', reasoningEffort: 'low',
        rawText: JSON.stringify(draft), draft,
        latencyMs: 8, usage: { total_tokens: 13 }, responseId: 'warning-only'
      };
    }
  });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan: makeRepairTurnPlan() })
    });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.equal(calls, 1);
    assert.equal(payload.repairTriggered, false);
    assert.deepEqual(payload.validationWarnings.map(entry => entry.kind), [
      'opening-length-deviation',
      'opening-readable-units-deviation'
    ]);
    assert.equal(bridge.usage.modelAttempts, 1);
    assert.equal(bridge.usage.lastRequest.modelAttempts, 1);
    assert.equal(bridge.usage.lastRequest.repairTriggered, false);
    assert.equal(bridge.usage.lastRequest.validationWarnings.length, 2);
    assert.equal(bridge.usage.lastRequest.ok, true);
  } finally {
    await bridge.close();
  }
});

test('GM turn normalizes recoverable structure without repair and preserves fixed resolution', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const calls = [];
  const turnPlan = makeRepairTurnPlan();
  const before = structuredClone(turnPlan);
  const bridge = createAiBridge({
    port: 0,
    narrate: async (brief, generation, request) => {
      calls.push({ brief: structuredClone(brief), generation: structuredClone(generation), request: structuredClone(request) });
      if (request.kind === 'initial') {
        const draft = {
          blocks: [{ id: 'b1', type: 'narration', text: 'Narrator: 风吹过门前。' }],
          sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
          evidence: { F1: ['b1'] }
        };
        return {
          backend: 'test', model: 'initial-model', reasoningEffort: 'low',
          rawText: JSON.stringify(draft), draft,
          latencyMs: 7, usage: { prompt_tokens: 4, completion_tokens: 6, total_tokens: 10 }, responseId: 'initial-response'
        };
      }
      const repaired = {
        blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: '风吹过门前。' }],
        sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
        evidence: { F1: ['b1'] }
      };
      return {
        backend: 'test', model: 'repair-model', reasoningEffort: 'low',
        rawText: JSON.stringify(repaired), draft: repaired,
        latencyMs: 11, usage: { prompt_tokens: 8, completion_tokens: 7, total_tokens: 15 }, responseId: 'repair-response'
      };
    }
  });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const response = await fetch(`${baseUrl}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan })
    });
    const payload = await response.json();
    assert.equal(response.status, 200, JSON.stringify(payload));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].request.kind, 'initial');
    assert.deepEqual(calls[0].brief.fixedResolution, before.narrativeBrief.fixedResolution);
    assert.deepEqual(turnPlan, before);
    assert.equal(payload.usage.total_tokens, 10);
    assert.equal(payload.usage.prompt_tokens, 4);
    assert.equal(payload.latencyMs, 7);
    assert.deepEqual(payload.generationAttempts.map(attempt => attempt.kind), ['initial']);
    assert.equal(payload.generationAttempts[0].errorCode, null);
    assert.deepEqual(payload.generationAttempts[0].result,
      { requestCompleted: true, parsed: true, structurallyValid: true, hardValidationPassed: true });
    assert.equal(Object.hasOwn(payload.draft.blocks[0], 'characterActions'), false);
    assert.equal(payload.repairTriggered, false);
    const usage = await fetch(`${baseUrl}/usage`).then(result => result.json());
    assert.equal(usage.totalTokens, 10);
    assert.equal(usage.bridgeRequests, 1);
    assert.equal(usage.modelAttempts, 1);
    assert.equal(usage.lastRequest.tokens, 10);
    assert.deepEqual(usage.lastRequest.initial, { tokens: 10, latencyMs: 7 });
    assert.equal(usage.lastRequest.structuralRepair, undefined);
    assert.equal(usage.lastRequest.repairTriggered, false);
    assert.equal(usage.lastRequest.generationAttempts.length, 1);
  } finally {
    await bridge.close();
  }
});

test('Gemini product generation keeps its model through recoverable normalization', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const {
    callNarrativeModel,
    resolveBackendGenerationOptions
  } = await import('../scripts/ai-narrative-smoke.mjs');
  const previous = {
    AI_BACKEND: process.env.AI_BACKEND,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    GEMINI_REASONING_EFFORT: process.env.GEMINI_REASONING_EFFORT
  };
  const originalFetch = globalThis.fetch;
  const requests = [];
  const invalidDraft = {
    blocks: [{ id: 'b1', type: 'narration', text: 'Narrator: 风吹过门前。' }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: { F1: ['b1'] }
  };
  try {
    process.env.AI_BACKEND = 'gemini';
    process.env.GEMINI_API_KEY = 'fake-repair-key';
    process.env.GEMINI_MODEL = 'gemini-repair-model';
    delete process.env.GEMINI_REASONING_EFFORT;
    globalThis.fetch = async (_url, init) => {
      requests.push(JSON.parse(init.body));
      const draft = requests.length === 1 ? invalidDraft : validRepairDraft();
      return new Response(JSON.stringify({
        id: `gemini-repair-${requests.length}`,
        choices: [{ message: { content: JSON.stringify(draft) }, finish_reason: 'stop' }],
        usage: { total_tokens: requests.length * 5 }
      }), { status: 200 });
    };
    const generation = resolveBackendGenerationOptions({
      model: 'gpt-5.6-sol',
      reasoningEffort: 'ultra'
    });
    const result = await generateValidatedNarrative(
      callNarrativeModel,
      makeRepairTurnPlan().narrativeBrief,
      generation
    );
    assert.equal(requests.length, 1);
    assert.deepEqual(requests.map(request => request.model), ['gemini-repair-model']);
    assert.equal(result.backend, 'gemini');
    assert.equal(result.model, 'gemini-repair-model');
    assert.equal(result.reasoningEffort, null);
    assert.equal(result.repairTriggered, false);
    assert.equal(result.fallbackUsed, false);
    assert.equal(result.narrativeDraftAccepted, true);
    assert.deepEqual(result.generationAttempts.map(attempt => attempt.requestedBackend), ['gemini']);
    assert.deepEqual(result.generationAttempts.map(attempt => attempt.backend), ['gemini']);
    assert.deepEqual(result.generationAttempts.map(attempt => attempt.responseId), ['gemini-repair-1']);
    assert.deepEqual(result.generationAttempts.map(attempt => attempt.finishReason), ['STOP']);
    assert.deepEqual(result.usage, { total_tokens: 5 });
  } finally {
    globalThis.fetch = originalFetch;
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('Agent Platform product generation preserves native backend diagnostics through normalization and fallback', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const {
    callNarrativeModel,
    resolveBackendGenerationOptions
  } = await import('../scripts/ai-narrative-smoke.mjs');
  const keys = [
    'AI_BACKEND',
    'AGENT_PLATFORM_MODE',
    'AGENT_PLATFORM_API_KEY',
    'AGENT_PLATFORM_MODEL',
    'AGENT_PLATFORM_THINKING_LEVEL'
  ];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const requests = [];
  const invalidDraft = {
    blocks: [{ id: 'b1', type: 'narration', text: 'Narrator: 风吹过门前。' }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: { F1: ['b1'] }
  };
  try {
    process.env.AI_BACKEND = 'agent-platform';
    process.env.AGENT_PLATFORM_MODE = 'express';
    process.env.AGENT_PLATFORM_API_KEY = 'fake-agent-repair-key';
    process.env.AGENT_PLATFORM_MODEL = 'agent-repair-model';
    process.env.AGENT_PLATFORM_THINKING_LEVEL = 'low';
    globalThis.fetch = async (_url, init) => {
      requests.push(JSON.parse(init.body));
      const draft = requests.length === 1 ? invalidDraft : validRepairDraft();
      return new Response(JSON.stringify({
        responseId: `agent-repair-${requests.length}`,
        candidates: [{ content: { parts: [{ text: JSON.stringify(draft) }] }, finishReason: 'STOP' }],
        usageMetadata: { totalTokenCount: requests.length * 5 }
      }), { status: 200 });
    };
    const generation = resolveBackendGenerationOptions();
    const result = await generateValidatedNarrative(
      callNarrativeModel,
      makeRepairTurnPlan().narrativeBrief,
      generation
    );
    assert.equal(requests.length, 1);
    assert.deepEqual(requests.map(request => request.generationConfig.thinkingConfig.thinkingLevel), ['LOW']);
    assert.equal(result.backend, 'agent-platform');
    assert.equal(result.model, 'agent-repair-model');
    assert.equal(result.reasoningEffort, 'low');
    assert.equal(result.repairTriggered, false);
    assert.equal(result.fallbackUsed, false);
    assert.deepEqual(result.generationAttempts.map(attempt => attempt.requestedBackend), ['agent-platform']);
    assert.deepEqual(result.generationAttempts.map(attempt => attempt.backend), ['agent-platform']);
    assert.deepEqual(result.generationAttempts.map(attempt => attempt.responseId), ['agent-repair-1']);
    assert.deepEqual(result.generationAttempts.map(attempt => attempt.finishReason), ['STOP']);
    assert.deepEqual(result.usage, { total_tokens: 5 });

    globalThis.fetch = async () => {
      throw new Error('simulated Agent Platform network failure');
    };
    const fallback = await generateValidatedNarrative(
      callNarrativeModel,
      makeRepairTurnPlan().narrativeBrief,
      generation
    );
    assert.equal(fallback.fallbackUsed, true);
    assert.equal(fallback.narrativeGenerationOk, false);
    assert.equal(fallback.generationAttempts.length, 1);
    assert.equal(fallback.generationAttempts[0].requestedBackend, 'agent-platform');
    assert.equal(fallback.generationAttempts[0].backend, 'agent-platform');
    assert.equal(fallback.generationAttempts[0].errorCode, 'narrative-request-failed');
  } finally {
    globalThis.fetch = originalFetch;
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('Gemini bridge dispatch ignores Codex UI model and reasoning overrides', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const previous = {
    AI_BACKEND: process.env.AI_BACKEND,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    GEMINI_REASONING_EFFORT: process.env.GEMINI_REASONING_EFFORT
  };
  let receivedGeneration;
  let bridge;
  try {
    process.env.AI_BACKEND = 'gemini';
    process.env.GEMINI_API_KEY = 'fake-bridge-key';
    process.env.GEMINI_MODEL = 'gemini-bridge-model';
    delete process.env.GEMINI_REASONING_EFFORT;
    bridge = createAiBridge({
      port: 0,
      narrate: async (_brief, generation) => {
        receivedGeneration = structuredClone(generation);
        return {
          backend: 'gemini',
          model: generation.model,
          reasoningEffort: generation.reasoningEffort,
          draft: validRepairDraft(),
          latencyMs: 3,
          usage: null,
          responseId: 'gemini-bridge-response'
        };
      }
    });
    const address = await bridge.listen();
    const baseUrl = `http://${address.host}:${address.port}`;
    const health = await fetch(`${baseUrl}/health`).then(response => response.json());
    assert.equal(health.defaultModel, 'gemini-bridge-model');
    assert.equal(health.defaultReasoningEffort, null);
    const response = await fetch(`${baseUrl}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        turnPlan: makeRepairTurnPlan(),
        model: 'gpt-5.6-sol',
        reasoningEffort: 'ultra'
      })
    });
    const payload = await response.json();
    assert.equal(response.status, 200, JSON.stringify(payload));
    assert.deepEqual(receivedGeneration, {
      backend: 'gemini',
      model: 'gemini-bridge-model',
      reasoningEffort: null
    });
    assert.equal(payload.model, 'gemini-bridge-model');
    assert.equal(payload.reasoningEffort, null);
  } finally {
    if (bridge) await bridge.close();
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

test('hard fixed-resolution conflict triggers one full regeneration without truncating either model draft', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  brief.fixedResolution = {
    semantics: { execution: 'resolved', handling: 'checked', outcome: 'failure' },
    ruling: { status: 'allowed', reason: 'The attempt failed.' },
    approvedOps: []
  };
  const initialText = '行动成功了。'.repeat(40);
  const repairedText = '这次尝试没有取得预期结果，门仍然紧闭。';
  let calls = 0;
  const result = await generateValidatedNarrative(async (_brief, _generation, request) => {
    calls += 1;
    const text = request.kind === 'initial' ? initialText : repairedText;
    const draft = {
      blocks: [{ id: 'b1', type: 'narration', characterActions: [], text }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: { F1: ['b1'] }
    };
    return {
      model: 'fixture', reasoningEffort: 'low', rawText: JSON.stringify(draft),
      draft, latencyMs: 1, usage: { total_tokens: 2 }
    };
  }, brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.equal(calls, 2);
  assert.equal(result.repairTriggered, false);
  assert.equal(result.regenerationTriggered, true);
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.generationResults[0].draft.blocks[0].text, initialText);
  assert.equal(result.draft.blocks[0].text, repairedText);
  assert.match(result.generationAttempts[0].validationError, /contradicts fixedResolution/);
  assert.equal(result.generationAttempts[0].errorCode, 'fixed-resolution-conflict');
  assert.deepEqual(result.generationAttempts.map(attempt => attempt.kind), ['initial', 'narrative-regeneration']);
  assert.equal(result.generationAttempts[0].result.structurallyValid, true);
  assert.equal(result.generationAttempts[0].result.hardValidationPassed, false);
});

test('failed attack prose may keep attempt and temporary injury choreography without regeneration', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  brief.fixedResolution = {
    semantics: { execution: 'resolved', handling: 'checked', outcome: 'failure' },
    forbiddenNarrativeClaims: ['damage', 'death'],
    approvedOps: []
  };
  const prose = "Rael swings for Rennick's head; Rennick dodges, staggers against the door, and a shallow scrape starts bleeding.";
  let calls = 0;
  const result = await generateValidatedNarrative(async () => {
    calls += 1;
    const draft = {
      blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: prose }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: { F1: ['b1'] }
    };
    return { model: 'fixture', reasoningEffort: 'low', rawText: JSON.stringify(draft), draft, latencyMs: 1, usage: { total_tokens: 2 } };
  }, brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.equal(calls, 1);
  assert.equal(result.repairTriggered, false);
  assert.equal(result.regenerationTriggered, false);
  assert.equal(result.draft.blocks[0].text, prose);
});

test('usable prose with an unapproved structured outcome keeps one model call and blocks authority', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  const prose = 'Wind crosses the gate while the quest completed notice hangs beside the bell.';
  let calls = 0;
  const result = await generateValidatedNarrative(async () => {
    calls += 1;
    const draft = {
      blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: prose }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: { F1: ['b1'] }
    };
    return { model: 'fixture', reasoningEffort: 'low', rawText: JSON.stringify(draft), draft, latencyMs: 1, usage: { total_tokens: 2 } };
  }, brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.equal(calls, 1);
  assert.equal(result.repairTriggered, false);
  assert.equal(result.regenerationTriggered, false);
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.draft.blocks[0].text, prose);
  assert.ok(result.authorityBlockedCodes.includes('unapproved-structured-outcome'));
  assert.equal(Object.hasOwn(result.draft, 'StateOps'), false);
});

test('missing narrative text uses one full regeneration instead of structural repair', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const { buildMessages } = await import('../scripts/ai-narrative-smoke.mjs');
  const brief = makeTurn0RecoveryBrief();
  const longText = Array.from({ length: 8 }, (_, index) => (
    `Paragraph ${index + 1}: Brennan studies the road, the wet stones, and the distant movement before the next choice.`
  )).join('\n\n');
  const calls = [];
  const openingGuidanceByKind = [];
  const englishEnvelope = JSON.parse(buildMessages({
    ...brief,
    languageContext: { outputLanguage: 'en-US', worldSourceLanguage: 'und', literalPreserve: [], policies: [] }
  })[1].content);
  assertFrozenOpeningContract(englishEnvelope, 'en-US');
  const result = await generateValidatedNarrative(async (receivedBrief, _generation, request) => {
    calls.push(request.kind);
    const envelope = JSON.parse(buildMessages(receivedBrief, request)[1].content);
    openingGuidanceByKind.push({ kind: request.kind, opening: envelope.narrativeGuidance.opening });
    assertFrozenOpeningContract(envelope, receivedBrief.languageContext?.outputLanguage || 'zh-CN');
    if (request.kind === 'initial') {
      return {
        model: 'fixture-initial',
        reasoningEffort: 'low',
        rawText: JSON.stringify({ blocks: [] }),
        draft: { blocks: [], sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }, evidence: {} },
        latencyMs: 3,
        usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 }
      };
    }
    assert.equal(request.kind, 'narrative-regeneration');
    assert.equal(envelope.task.taskName, 'generateInitialStart');
    assert.equal(envelope.authorityBoundary.playerIdentity.authority, 'session.player');
    const draft = turn0Draft(longText);
    return {
      model: 'fixture-regenerated',
      reasoningEffort: 'low',
      rawText: JSON.stringify(draft),
      draft,
      latencyMs: 5,
      usage: { prompt_tokens: 20, completion_tokens: 80, total_tokens: 100 }
    };
  }, brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.deepEqual(calls, ['initial', 'narrative-regeneration']);
  assert.deepEqual(openingGuidanceByKind.map(entry => entry.kind), ['initial', 'narrative-regeneration']);
  assert.deepEqual(openingGuidanceByKind[1].opening, openingGuidanceByKind[0].opening);
  assert.equal(result.repairTriggered, false);
  assert.equal(result.regenerationTriggered, true);
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.model, 'fixture-regenerated');
  assert.equal(result.draft.blocks[0].text, longText);
  assert.equal(result.usage.total_tokens, 112);
});

test('usable prose with invalid actor metadata is stripped without a second model call', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  const prose = 'Paragraph A.\n\nParagraph B.';
  const calls = [];
  const result = await generateValidatedNarrative(async (_brief, _generation, request) => {
    calls.push(request.kind);
    const draft = { ...turn0Draft(prose), actorProposals: [{ ref: 'rael', name: 'Duplicate Rael', participantKind: 'individual', sceneParticipant: true }] };
    return { model: 'fixture', reasoningEffort: 'low', rawText: JSON.stringify(draft), draft, latencyMs: 1, usage: { total_tokens: 2 } };
  }, brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.deepEqual(calls, ['initial']);
  assert.equal(result.repairTriggered, false);
  assert.equal(result.regenerationTriggered, false);
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.draft.blocks[0].text, prose);
  assert.deepEqual(result.draft.actorProposals, []);
  assert.ok(result.authorityBlockedCodes.includes('actor-proposal-blocked'));
});

test('malformed characterActions and evidence preserve prose without a second model call', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  const calls = [];
  const result = await generateValidatedNarrative(async (_brief, _generation, request) => {
    calls.push(request.kind);
    const draft = turn0Draft('Paragraph A.\n\nParagraph B.');
    draft.blocks[0].characterActions = [{ characterId: 'unknown', kind: 'move' }];
    draft.evidence = { unknown: ['missing-block'] };
    return { model: 'fixture', reasoningEffort: 'low', rawText: JSON.stringify(draft), draft, latencyMs: 1, usage: { total_tokens: 3 } };
  }, brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.deepEqual(calls, ['initial']);
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.fallbackReason, null);
  assert.equal(result.draft.blocks.map(block => block.text).join('\n\n'), 'Paragraph A.\n\nParagraph B.');
  assert.equal(result.repairTriggered, false);
  assert.equal(result.regenerationTriggered, false);
  assert.equal(result.generationAttempts.length, 1);
  assert.equal(Object.hasOwn(result.draft.blocks[0], 'characterActions'), false);
  assert.deepEqual(result.draft.evidence, {});
});

test('failed full regeneration does not fall through to structural repair or a third call', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeTurn0RecoveryBrief();
  const calls = [];
  const result = await generateValidatedNarrative(async (_brief, _generation, request) => {
    calls.push(request.kind);
    const draft = { blocks: [], sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }, evidence: {} };
    return { model: 'fixture', reasoningEffort: 'low', rawText: JSON.stringify(draft), draft, latencyMs: 1, usage: { total_tokens: 4 } };
  }, brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.deepEqual(calls, ['initial', 'narrative-regeneration']);
  assert.equal(result.fallbackUsed, true);
  assert.equal(result.repairTriggered, false);
  assert.equal(result.regenerationTriggered, true);
  assert.equal(result.generationAttempts.length, 2);
  assert.equal(result.generationAttempts[1].errorCode, 'narrative-text-missing');
});

test('opening player dialogue without follow-up stays accepted as a warning', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  brief.foregroundCharacters.push({
    id: 'guide',
    name: 'Guide',
    capabilities: { canMove: true, canSpeak: true, canRespond: true }
  });
  brief.scenePolicy.currentCharacterIds = ['guide'];
  const calls = [];
  const result = await generateValidatedNarrative(async (_brief, _generation, request) => {
    calls.push(request.kind);
    const blocks = request.kind === 'initial'
      ? [
          { id: 'opening', type: 'narration', characterActions: [], text: 'Rain darkens the gate.' },
          { id: 'player-line', type: 'dialogue', speakerId: 'rael', text: 'Where am I?' }
        ]
      : [
          { id: 'opening', type: 'narration', characterActions: [], text: 'Rain darkens the gate.' },
          { id: 'player-line', type: 'dialogue', speakerId: 'rael', text: 'Where am I?' },
          { id: 'guide-line', type: 'dialogue', speakerId: 'guide', text: 'At the north gate. Stay close.' }
        ];
    const draft = {
      blocks,
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: { F1: blocks.map(block => block.id) }
    };
    return {
      model: 'fixture',
      reasoningEffort: 'low',
      rawText: JSON.stringify(draft),
      draft,
      latencyMs: 1,
      usage: { total_tokens: 2 }
    };
  }, brief, { model: 'fixture', reasoningEffort: 'low' });

  assert.deepEqual(calls, ['initial']);
  assert.equal(result.repairTriggered, false);
  assert.equal(result.regenerationTriggered, false);
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.draft.blocks.at(-1).speakerId, 'rael');
  assert.equal(result.generationAttempts[0].errorCode, null);
  assert.equal(result.generationAttempts[0].result.hardValidationPassed, true);
  assert.ok(result.validationWarnings.some(warning => warning.kind === 'opening-length-deviation'));
  assert.ok(result.validationWarnings.some(warning => warning.kind === 'opening-readable-units-deviation'));
  assert.ok(result.validationWarnings.some(warning => warning.kind === 'opening-player-dialogue-unanswered'));
});

test('opening player dialogue that remains unanswered stays usable without fallback', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const { validateNarrativeDraft } = await import('../scripts/ai-narrative-smoke.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  let calls = 0;
  const result = await generateValidatedNarrative(async () => {
    calls += 1;
    const draft = {
      blocks: [
        { id: `opening-${calls}`, type: 'narration', characterActions: [], text: 'Rain darkens the gate.' },
        { id: `player-line-${calls}`, type: 'dialogue', speakerId: 'rael', text: 'Where am I?' }
      ],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: { F1: [`opening-${calls}`] }
    };
    return {
      model: 'fixture',
      reasoningEffort: 'low',
      rawText: JSON.stringify(draft),
      draft,
      latencyMs: 1,
      usage: { total_tokens: 2 }
    };
  }, brief, { model: 'fixture', reasoningEffort: 'low' });

  assert.equal(calls, 1);
  assert.equal(result.repairTriggered, false);
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.draft.blocks.some(block => block.type === 'dialogue'), true);
  assert.deepEqual(result.generationAttempts.map(attempt => attempt.errorCode), [null]);
  assert.deepEqual(result.generationAttempts.map(attempt => attempt.result.hardValidationPassed), [true]);
  assert.doesNotThrow(() => validateNarrativeDraft(result.draft, brief));
});

test('GM opening accepts recoverable missing metadata without fallback', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const turnPlan = makeRepairTurnPlan();
  const before = structuredClone(turnPlan);
  const logs = [];
  let calls = 0;
  const bridge = createAiBridge({
    port: 0,
    logError: line => { logs.push(line); },
    narrate: async (_brief, generation, request) => {
      calls += 1;
      return {
        backend: 'test',
        model: generation.model,
        reasoningEffort: generation.reasoningEffort,
        rawText: JSON.stringify({ invalid: request.kind }),
        draft: {
          blocks: [{ id: 'b1', type: 'narration', text: '风吹过门前。' }],
          sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
          evidence: { F1: ['b1'] }
        },
        latencyMs: request.kind === 'initial' ? 5 : 6,
        usage: { total_tokens: request.kind === 'initial' ? 12 : 18 },
        responseId: request.kind
      };
    }
  });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const response = await fetch(`${baseUrl}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan })
    });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.equal(payload.narrativeGenerationOk, true);
    assert.equal(payload.fallbackUsed, false);
    assert.equal(payload.fallbackReason, null);
    assert.equal(payload.turnPlan.turn, 0);
    assert.equal(payload.draft.blocks[0].id, 'b1');
    assert.equal(Object.hasOwn(payload.draft.blocks[0], 'characterActions'), false);
    assert.equal(Object.hasOwn(payload.draft, 'sceneChanges'), false);
    assert.deepEqual(payload.draft.evidence, { F1: ['b1'] });
    assert.equal(calls, 1);
    assert.deepEqual(turnPlan, before);
    const usage = await fetch(`${baseUrl}/usage`).then(result => result.json());
    assert.equal(usage.successfulRequests, 1);
    assert.equal(usage.failedRequests, 0);
    assert.equal(usage.bridgeRequests, 1);
    assert.equal(usage.modelAttempts, 1);
    assert.equal(usage.totalTokens, 12);
    assert.equal(usage.lastRequest.tokens, 12);
    assert.equal(usage.lastRequest.generationAttempts.length, 1);
    assert.equal(usage.lastRequest.validationError, null);
    assert.equal(usage.lastRequest.fallbackUsed, false);
    assert.equal(usage.lastRequest.fallbackReason, null);
    assert.equal(usage.lastRequest.narrativeGenerationOk, true);
    assert.equal(logs.length, 0);
  } finally {
    await bridge.close();
  }
});

test('ordinary ambiguous movement produces a warning without repair or character ID guessing', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  const before = structuredClone(brief.fixedResolution);
  const calls = [];
  const result = await generateValidatedNarrative(async (_brief, _generation, request) => {
    calls.push(structuredClone(request));
    if (request.kind === 'initial') {
      const draft = {
        blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: 'Narrator: 他走向门口，Rael在旁看着。' }],
        sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
        evidence: { F1: ['b1'] }
      };
      return { model: 'fixture', reasoningEffort: 'low', rawText: JSON.stringify(draft), draft, latencyMs: 3, usage: { total_tokens: 5 } };
    }
    throw new Error('Structural repair must not run for an ordinary movement warning.');
  }, brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.equal(calls.length, 1);
  assert.equal(result.draft.blocks[0].text, 'Narrator: 他走向门口，Rael在旁看着。');
  assert.equal(Object.hasOwn(result.draft.blocks[0], 'characterActions'), false);
  assert.deepEqual(brief.fixedResolution, before);
  assert.equal(result.repairTriggered, false);
  assert.deepEqual(result.validationWarnings.map(entry => entry.kind), [
    'opening-length-deviation',
    'opening-readable-units-deviation',
    'narrator-label'
  ]);
});

test('recoverable structure returns the original narrative with one retained attempt', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  const result = await generateValidatedNarrative(async () => {
      calls += 1;
      const draft = {
        blocks: [{ id: 'b1', type: 'narration', text: '风吹过门前。' }],
        sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
        evidence: { F1: ['b1'] }
      };
      return {
        backend: 'test',
        model: `model-${calls}`,
        reasoningEffort: 'low',
        rawText: `raw-${calls}`,
        draft,
        parseError: null,
        latencyMs: calls * 5,
        usage: { prompt_tokens: calls, completion_tokens: calls + 1, total_tokens: calls * 2 + 1 },
        responseId: `response-${calls}`
      };
    }, makeRepairTurnPlan().narrativeBrief, { model: 'requested-model', reasoningEffort: 'low' });
  assert.equal(calls, 1);
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.draft.blocks[0].id, 'b1');
  assert.equal(Object.hasOwn(result.draft.blocks[0], 'characterActions'), false);
  assert.deepEqual(result.generationAttempts.map(attempt => attempt.kind), ['initial']);
  assert.deepEqual(result.generationResults.map(entry => entry.rawText), ['raw-1']);
  assert.equal(result.generationAttempts[0].responseId, 'response-1');
  assert.deepEqual(result.generationAttempts.map(attempt => attempt.errorCode), [null]);
  assert.equal(result.latencyMs, 5);
  assert.equal(result.usage.total_tokens, 3);
  assert.deepEqual(result.validationErrors, []);
});

test('actor proposal authority is sanitized without repair or fallback', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  const draft = {
    actorProposals: [{
      ref: 'local:courier',
      name: 'Mira',
      role: 'courier',
      participantKind: 'individual',
      sceneParticipant: true,
      locationId: 'location:model-selected',
      capabilities: { canMove: true, canSpeak: true, canRespond: true }
    }],
    blocks: [{
      id: 'b1',
      type: 'dialogue',
      speakerId: 'local:courier',
      text: 'The message is for you.'
    }],
    sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
    evidence: { F1: ['b1'] }
  };
  const result = await generateValidatedNarrative(async () => ({
    model: 'fixture',
    reasoningEffort: 'low',
    rawText: JSON.stringify(draft),
    draft,
    latencyMs: 2,
    usage: { total_tokens: 5 }
  }), brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.repairTriggered, false);
  assert.ok(result.authorityBlockedCodes.includes('actor-proposal-authority-blocked'));
  assert.equal(Object.hasOwn(result.draft.actorProposals[0], 'locationId'), false);
  assert.equal(Object.hasOwn(result.draft.actorProposals[0], 'capabilities'), false);
  assert.equal(result.draft.blocks[0].speakerId, 'local:courier');
});

test('required opening actor omission stays usable as a warning', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  brief.foregroundCharacters = [{
    id: 'actor:guide',
    entityId: 'npc:guide',
    name: 'Guide',
    capabilities: { canMove: true, canSpeak: true, canRespond: true }
  }];
  brief.openingFallback = { location: 'the gate', characterNames: ['Guide'] };
  brief.scenePolicy.currentCharacterIds = ['actor:guide'];
  brief.requiredFacts = [{
    id: 'F_REQUIRED_GUIDE',
    text: 'The opening must explicitly show Guide.',
    actorInstanceId: 'actor:guide'
  }];
  let calls = 0;
  const result = await generateValidatedNarrative(async () => {
    calls += 1;
    const draft = {
      blocks: [{ id: `b${calls}`, type: 'narration', characterActions: [], text: '风吹过空荡的门前。' }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: { F_REQUIRED_GUIDE: [`b${calls}`] }
    };
    return { model: 'fixture', reasoningEffort: 'low', draft, rawText: JSON.stringify(draft), latencyMs: 1 };
  }, brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.equal(calls, 1);
  assert.equal(result.repairTriggered, false);
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.generationAttempts[0].validationError, null);
  assert.deepEqual(result.generationAttempts.map(attempt => attempt.errorCode), [null]);
  assert.ok(result.validationWarnings.some(warning => warning.kind === 'required-actor-evidence-missing'));
  assert.equal(result.draft.blocks[0].text, '风吹过空荡的门前。');
});

test('a long complete opening remains usable beyond the old soft range', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  const prose = '晨光沿着门楼的石缝缓慢铺开，远处的钟声落进仍带凉意的空气里。'.repeat(100);
  assert.ok(Array.from(prose).length > 2800);
  let calls = 0;
  const result = await generateValidatedNarrative(async () => {
    calls += 1;
    const draft = {
      blocks: [{ id: 'b1', type: 'narration', characterActions: [], text: prose }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: { F1: ['b1'] }
    };
    return {
      model: 'fixture',
      reasoningEffort: 'low',
      rawText: JSON.stringify(draft),
      draft,
      latencyMs: 2,
      usage: { total_tokens: 5 }
    };
  }, brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.equal(calls, 1);
  assert.equal(result.repairTriggered, false);
  assert.equal(result.regenerationTriggered, false);
  assert.equal(result.fallbackUsed, false);
  assert.ok(result.validationWarnings.some(warning => warning.kind === 'opening-length-deviation'));
  assert.ok(result.validationWarnings.some(warning => warning.kind === 'opening-readable-units-deviation'));
  assert.equal(result.draft.blocks[0].text, prose);
});

test('safe fallback renders failure, partial, diegetic-blocked, and narrative-only outcomes', async () => {
  const { buildSafeFallbackNarrative } = await import('../scripts/ai-bridge.mjs');
  const cases = [
    ['checked', 'failure'],
    ['checked', 'partial'],
    ['diegetic-blocked', 'diegetic-blocked'],
    ['narrative-only', 'none']
  ];
  for (const [handling, outcome] of cases) {
    const brief = makeRepairTurnPlan().narrativeBrief;
    brief.fixedResolution = {
      semantics: { execution: 'resolved', handling, outcome },
      ruling: { status: outcome === 'partial' ? 'partial' : outcome === 'diegetic-blocked' ? 'blocked' : 'allowed', reason: 'Fixed.' },
      approvedOps: []
    };
    const result = buildSafeFallbackNarrative(brief, `fixture-${outcome}`);
    assert.equal(result.fallbackUsed, true);
    assert.equal(result.fallbackReason, `fixture-${outcome}`);
    assert.equal(result.draft.blocks.length, 1);
    assert.equal(result.draft.blocks[0].text, result.renderedText);
    assert.ok(result.renderedText.length > 20);
  }
});

test('plain model prose survives structured parse failure as a non-authoritative projection', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  const brief = makeRepairTurnPlan().narrativeBrief;
  const prose = 'Rain crossed the gate while Rael waited beneath the arch.';
  const result = await generateValidatedNarrative(async () => ({
    model: 'fixture',
    reasoningEffort: 'low',
    rawText: prose,
    displayText: prose,
    draft: null,
    parseError: 'Model response does not contain a JSON object.',
    latencyMs: 2,
    usage: { total_tokens: 4 }
  }), brief, { model: 'fixture', reasoningEffort: 'low' });
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.repairTriggered, false);
  assert.equal(result.narrativeGenerationOk, true);
  assert.equal(result.draft.blocks[0].text, prose);
  assert.equal(Object.hasOwn(result.draft, 'sceneChanges'), false);
  assert.deepEqual(result.draft.evidence, {});
  assert.equal(result.generationAttempts[0].result.parsed, false);
  assert.ok(result.validationWarnings.some(warning => warning.kind === 'structured-output-unavailable'));
});

test('GM opening retries unreadable output once with full regeneration and then falls back without a third attempt', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  const bridge = createAiBridge({
    port: 0,
    logError: () => {},
    narrate: async () => {
      calls += 1;
      return {
        backend: 'test', model: 'fixture', reasoningEffort: 'low',
        rawText: 'not json', draft: null, parseError: 'Model response does not contain a JSON object.',
        latencyMs: 4, usage: { total_tokens: 9 }, responseId: 'parse-failure'
      };
    }
  });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan: makeRepairTurnPlan() })
    });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.equal(payload.narrativeGenerationOk, false);
    assert.equal(payload.fallbackUsed, true);
    assert.equal(payload.fallbackReason, 'narrative-json-invalid');
    assert.equal(calls, 2);
    assert.equal(bridge.usage.bridgeRequests, 1);
    assert.equal(bridge.usage.modelAttempts, 2);
    assert.equal(bridge.usage.lastRequest.tokens, 18);
    assert.deepEqual(bridge.usage.lastRequest.generationAttempts.map(attempt => attempt.kind), ['initial', 'narrative-regeneration']);
    assert.equal(payload.generationAttempts[0].errorCode, 'response-json-parse-failed');
    assert.equal(payload.generationAttempts[0].result.parsed, false);
    assert.equal(bridge.usage.lastRequest.repairTriggered, false);
    assert.equal(bridge.usage.lastRequest.regenerationTriggered, true);
    assert.equal(bridge.usage.lastRequest.fallbackUsed, true);
  } finally {
    await bridge.close();
  }
});

test('GM opening falls back after a model request failure without another model attempt', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  const bridge = createAiBridge({
    port: 0,
    logError: () => {},
    narrate: async () => {
      calls += 1;
      const error = new Error('fixture transport failure');
      error.publicCode = 'codex-stream-disconnected';
      error.publicDetail = 'The response stream disconnected.';
      throw error;
    }
  });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/turn`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnPlan: makeRepairTurnPlan() })
    });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.fallbackUsed, true);
    assert.equal(payload.narrativeGenerationOk, false);
    assert.equal(payload.fallbackReason, 'codex-stream-disconnected');
    assert.equal(payload.generationAttempts[0].errorCode, 'codex-stream-disconnected');
    assert.equal(payload.generationAttempts[0].result.requestCompleted, false);
    assert.equal(payload.generationAttempts[0].requestedBackend, 'codex');
    assert.equal(payload.generationAttempts[0].backend, 'codex');
    assert.equal(calls, 1);
    assert.equal(bridge.usage.modelAttempts, 1);
    assert.equal(bridge.usage.lastRequest.fallbackUsed, true);
  } finally {
    await bridge.close();
  }
});

test('AI bridge shutdown endpoint closes the unified local server', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const bridge = createAiBridge({ port: 0 });
  const address = await bridge.listen();
  const response = await fetch(`http://${address.host}:${address.port}/service/shutdown`, { method: 'POST' });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).shuttingDown, true);
  for (let attempt = 0; attempt < 20 && bridge.server.listening; attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.equal(bridge.server.listening, false);
});

test('AI bridge rejects unsupported model and reasoning combinations before calling Codex', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  const bridge = createAiBridge({ port: 0, narrate: async () => { calls += 1; } });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const response = await fetch(`${baseUrl}/narrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping', model: 'gpt-5.5', reasoningEffort: 'ultra' })
    });
    assert.equal(response.status, 400);
    assert.equal(calls, 0);
  } finally {
    await bridge.close();
  }
});

test('AI bridge rejects remote browser origins and concurrent model calls', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let release;
  let started;
  const startedPromise = new Promise(resolve => { started = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const bridge = createAiBridge({ port: 0, narrate: async () => {
    started();
    await gate;
    return { backend: 'test', model: 'fixture', draft: makeDraft(), latencyMs: 1, usage: null, responseId: null };
  } });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const localFileOrigin = await fetch(`${baseUrl}/health`, { headers: { origin: 'null' } });
    assert.equal(localFileOrigin.status, 200);
    assert.equal(localFileOrigin.headers.get('access-control-allow-origin'), 'null');

    const forbidden = await fetch(`${baseUrl}/health`, { headers: { origin: 'https://example.com' } });
    assert.equal(forbidden.status, 403);

    const first = fetch(`${baseUrl}/narrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping' })
    });
    await startedPromise;
    const second = await fetch(`${baseUrl}/narrate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping' })
    });
    assert.equal(second.status, 429);
    release();
    assert.equal((await first).status, 200);
  } finally {
    release();
    await bridge.close();
  }
});

test('Action Adjudicator endpoint calls the model once, validates schema, and records Task audit fields', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  let received;
  const validAssessment = {
    agencyClasses: [],
    softItemAcquisition: null,
    status: 'allowed',
    consequenceFamily: 'narrative-only',
    normalizedIntent: { action: 'observe', execution: 'execute' },
    targetRefs: [],
    missingFacts: [],
    reason: 'No state change is requested.'
  };
  const bridge = createAiBridge({
    port: 0,
    adjudicate: async (request, generation) => {
      calls += 1;
      received = { request, generation };
      return { assessment: { ...validAssessment }, model: generation.model, reasoningEffort: generation.reasoningEffort, latencyMs: 17, usage: { total_tokens: 9 } };
    }
  });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  const request = {
    contractVersion: 1,
    transactionId: 'tx:assessment',
    task: {
      taskName: 'generateActionInfo',
      rawContent: { custom: 'Use world action policy.' },
      source: 'world-package',
      sourceRef: 'reports/ai-task-registry.json',
      sourceHash: 'sha256:task',
      taskVersion: '1',
      validationStatus: 'valid',
      diagnostics: []
    },
    playerAction: 'Look around',
    parsedIntent: { kind: 'free-action', rawText: 'Look around' },
    authoritativeContext: { entities: [{ id: 'input:player-action', kind: 'input' }] }
  };
  try {
    const response = await fetch(`${baseUrl}/gm/action-assessment`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        request,
        auxiliary: { mode: 'custom', model: 'gpt-5.6-sol', reasoningEffort: 'high' }
      })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(calls, 1);
    assert.equal(received.request.task.rawContent.custom, 'Use world action policy.');
    assert.deepEqual(received.generation, {
      backend: 'codex',
      model: 'gpt-5.6-sol',
      reasoningEffort: 'high'
    });
    const { agencyClasses, softItemAcquisition, ...cleanAssessment } = validAssessment;
    assert.deepEqual(result.assessment, cleanAssessment);
    assert.deepEqual(result.agencyByAssessment, [agencyClasses]);
    assert.deepEqual(result.softItemAcquisitionByAssessment, [softItemAcquisition]);
    assert.equal(JSON.stringify(result.audit).includes("agencyClasses"), false);
    assert.deepEqual({
      taskName: result.audit.taskName,
      taskSource: result.audit.taskSource,
      taskHash: result.audit.taskHash,
      transactionId: result.audit.transactionId,
      assessmentStatus: result.audit.assessmentStatus,
      enteredCheck: result.audit.enteredCheck,
      producedStateOps: result.audit.producedStateOps
    }, {
      taskName: 'generateActionInfo',
      taskSource: 'world-package',
      taskHash: 'sha256:task',
      transactionId: 'tx:assessment',
      assessmentStatus: 'allowed',
      enteredCheck: false,
      producedStateOps: false
    });
  } finally {
    await bridge.close();
  }
});

test('Fast GM profile is internal for Codex while Gemini keeps its configured model', async () => {
  const previous = {
    backend: process.env.AI_BACKEND,
    key: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
    effort: process.env.GEMINI_REASONING_EFFORT
  };
  try {
    process.env.AI_BACKEND = 'gemini';
    process.env.GEMINI_API_KEY = 'fixture-key';
    process.env.GEMINI_MODEL = 'gemini-configured-fast';
    process.env.GEMINI_REASONING_EFFORT = 'low';
    const { resolveActionAdjudicationGenerationOptions } = await import('../scripts/ai-bridge.mjs');
    assert.deepEqual(resolveActionAdjudicationGenerationOptions(), {
      backend: 'gemini',
      model: 'gemini-configured-fast',
      reasoningEffort: 'low'
    });
  } finally {
    if (previous.backend === undefined) delete process.env.AI_BACKEND; else process.env.AI_BACKEND = previous.backend;
    if (previous.key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous.key;
    if (previous.model === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = previous.model;
    if (previous.effort === undefined) delete process.env.GEMINI_REASONING_EFFORT; else process.env.GEMINI_REASONING_EFFORT = previous.effort;
  }
});

test('Action Assessment extracts and strips a grounded soft prop sidecar', async () => {
  const { extractAssessmentSoftItemAcquisition } = await import('../scripts/ai-bridge.mjs');
  const request = {
    authoritativeContext: {
      softPropSources: [{
        sourceRecordId: 'record:scene-1',
        sourceBlockId: 'block:narration-1',
        sourceTurn: 3,
        text: 'A brass key lies beside the ledger.',
        locationId: 'location:study',
        areaId: 'area:manor',
        kind: 'narration'
      }]
    }
  };
  const providerAssessment = {
    status: 'allowed',
    consequenceFamily: 'utility',
    normalizedIntent: { action: 'acquire-item', execution: 'execute' },
    targetRefs: [],
    missingFacts: [],
    reason: 'The Player intends to pick up the supplied key.',
    agencyClasses: [],
    softItemAcquisition: {
      sourceRecordId: 'record:scene-1',
      sourceBlockId: 'block:narration-1',
      sourceQuote: 'brass key',
      itemName: 'Brass Key'
    }
  };
  const extracted = extractAssessmentSoftItemAcquisition(providerAssessment, request);
  assert.deepEqual(extracted.errors, []);
  assert.equal(Object.hasOwn(extracted.assessment, 'softItemAcquisition'), false);
  assert.deepEqual(extracted.softItemAcquisitionByAssessment, [{
    sourceRecordId: 'record:scene-1',
    sourceBlockId: 'block:narration-1',
    sourceQuote: 'brass key',
    itemName: 'Brass Key'
  }]);
  assert.equal(request.authoritativeContext.softPropSources[0].text, 'A brass key lies beside the ledger.');
});

test('Action Assessment defaults unrelated omitted soft prop metadata and keeps acquisition validation', async () => {
  const { extractAssessmentSoftItemAcquisition } = await import('../scripts/ai-bridge.mjs');
  const base = {
    status: 'allowed',
    consequenceFamily: 'attack',
    normalizedIntent: { action: 'attack', execution: 'execute' },
    targetRefs: [],
    missingFacts: [],
    reason: 'Attack the target.',
    agencyClasses: []
  };
  for (const consequenceFamily of ['attack', 'movement', 'speech-social', 'narrative-only']) {
    const extracted = extractAssessmentSoftItemAcquisition({ ...base, consequenceFamily });
    assert.deepEqual(extracted.errors, []);
    assert.deepEqual(extracted.softItemAcquisitionByAssessment, [null]);
  }
  for (const assessment of [
    { ...base, consequenceFamily: 'utility' },
    { ...base, normalizedIntent: { action: 'acquire-item', execution: 'execute' } }
  ]) {
    assert.equal(extractAssessmentSoftItemAcquisition(assessment).errors[0].code, 'action-soft-item-acquisition-missing');
  }
  for (const softItemAcquisition of [undefined, false, '', [], {}]) {
    assert.equal(extractAssessmentSoftItemAcquisition({ ...base, softItemAcquisition }).errors[0].code, 'action-soft-item-acquisition-invalid');
  }
  assert.deepEqual(extractAssessmentSoftItemAcquisition({ ...base, softItemAcquisition: null }).errors, []);
  const sequence = extractAssessmentSoftItemAcquisition({ attempts: [base, { ...base, consequenceFamily: 'utility' }] });
  assert.deepEqual(sequence.softItemAcquisitionByAssessment, [null, null]);
  assert.equal(sequence.errors[0].path, 'attempts/1/softItemAcquisition');
  assert.equal(Object.hasOwn(base, 'softItemAcquisition'), false);
});

test('Action Assessment rejects missing, dialogue, and non-unique soft prop source metadata', async () => {
  const { extractAssessmentSoftItemAcquisition } = await import('../scripts/ai-bridge.mjs');
  const base = {
    status: 'allowed',
    consequenceFamily: 'utility',
    normalizedIntent: { action: 'acquire-item', execution: 'execute' },
    targetRefs: [],
    missingFacts: [],
    reason: 'Acquire the supplied prop.',
    agencyClasses: []
  };
  const request = { authoritativeContext: { softPropSources: [{ sourceRecordId: 'r', sourceBlockId: 'b', text: 'A key rests here.', kind: 'narration' }] } };
  const missing = extractAssessmentSoftItemAcquisition(base, request);
  assert.equal(missing.errors[0].code, 'action-soft-item-acquisition-missing');
  const dialogue = extractAssessmentSoftItemAcquisition({
    ...base,
    softItemAcquisition: { sourceRecordId: 'r', sourceBlockId: 'b', sourceQuote: 'key', itemName: 'Key' }
  }, { authoritativeContext: { softPropSources: [{ sourceRecordId: 'r', sourceBlockId: 'b', text: 'A key rests here.', kind: 'dialogue' }] } });
  assert.equal(dialogue.errors[0].code, 'action-soft-item-acquisition-source-invalid');
  const duplicate = extractAssessmentSoftItemAcquisition({
    ...base,
    softItemAcquisition: { sourceRecordId: 'r', sourceBlockId: 'b', sourceQuote: 'key', itemName: 'Key' }
  }, { authoritativeContext: { softPropSources: [{ sourceRecordId: 'r', sourceBlockId: 'b', text: 'A key and key rest here.', kind: 'narration' }] } });
  assert.equal(duplicate.errors[0].code, 'action-soft-item-acquisition-source-invalid');
});

test('Action Assessment endpoint returns the soft prop sidecar separately', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const bridge = createAiBridge({
    port: 0,
    adjudicate: async () => ({
      assessment: {
        status: 'allowed',
        consequenceFamily: 'utility',
        normalizedIntent: { action: 'acquire-item', execution: 'execute' },
        targetRefs: [],
        missingFacts: [],
        reason: 'Acquire the supplied key.',
        agencyClasses: [],
        softItemAcquisition: {
          sourceRecordId: 'record:scene-1',
          sourceBlockId: 'block:narration-1',
          sourceQuote: 'brass key',
          itemName: 'Brass Key'
        }
      },
      model: 'fixture-model',
      reasoningEffort: 'low',
      latencyMs: 1,
      usage: { total_tokens: 1 }
    })
  });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/action-assessment`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        request: {
          contractVersion: 1,
          transactionId: 'tx:soft-prop-endpoint',
          task: { taskName: 'generateActionInfo', rawContent: {}, source: 'fixture', sourceHash: 'hash', validationStatus: 'valid' },
          playerAction: 'I pick up the brass key.',
          parsedIntent: { kind: 'free-action', rawText: 'I pick up the brass key.' },
          authoritativeContext: {
            entities: [],
            softPropSources: [{
              sourceRecordId: 'record:scene-1',
              sourceBlockId: 'block:narration-1',
              sourceTurn: 3,
              text: 'A brass key lies beside the ledger.',
              locationId: 'location:study',
              areaId: 'area:manor',
              kind: 'narration'
            }]
          }
        },
        auxiliary: { mode: 'custom', model: 'gpt-5.6-sol', reasoningEffort: 'high' }
      })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(Object.hasOwn(result.assessment, 'softItemAcquisition'), false);
    assert.deepEqual(result.softItemAcquisitionByAssessment, [{
      sourceRecordId: 'record:scene-1',
      sourceBlockId: 'block:narration-1',
      sourceQuote: 'brass key',
      itemName: 'Brass Key'
    }]);
    assert.equal(JSON.stringify(result.audit).includes('sourceQuote'), false);
  } finally {
    await bridge.close();
  }
});

test('ActionAssessment canonicalization repairs only safe common model shapes', async () => {
  const { canonicalizeActionAssessment } = await import('../scripts/ai-bridge.mjs');
  const canonical = {
    status: 'allowed',
    consequenceFamily: 'narrative-only',
    normalizedIntent: { action: 'observe', execution: 'execute' },
    targetRefs: [],
    missingFacts: [],
    reason: 'No state change is requested.'
  };
  assert.deepEqual(canonicalizeActionAssessment(canonical), {
    assessment: canonical,
    assessmentCanonicalized: false,
    canonicalizationCodes: []
  });

  const missingFamily = structuredClone(canonical);
  delete missingFamily.consequenceFamily;
  assert.deepEqual(canonicalizeActionAssessment(missingFamily), {
    assessment: missingFamily,
    assessmentCanonicalized: false,
    canonicalizationCodes: []
  });

  const repaired = canonicalizeActionAssessment({
    ...canonical,
    missingFacts: 'target-present'
  });
  assert.deepEqual(repaired.assessment.missingFacts, ['target-present']);
  assert.equal(repaired.assessmentCanonicalized, true);
  assert.deepEqual(repaired.canonicalizationCodes, ['missingFacts:string-to-array']);

  const unsafe = canonicalizeActionAssessment({
    ...canonical,
    missingFacts: [{ fact: 'The target appears absent.' }]
  });
  assert.deepEqual(unsafe.assessment.missingFacts, [{ fact: 'The target appears absent.' }]);
  assert.equal(unsafe.assessmentCanonicalized, false);

  const request = {
    authoritativeContext: {
      entities: [
        { id: 'actor@1', kind: 'actor', name: 'Guard' },
        { id: 'item@1', kind: 'item', name: 'Blade', quantity: 1 },
        { id: 'ability@1', kind: 'ability', name: 'Lunge' }
      ]
    }
  };
  const stringRefs = canonicalizeActionAssessment({
    ...canonical,
    targetRefs: ['actor@1'],
    itemRefs: ['item@1'],
    abilityRefs: ['ability@1']
  }, request);
  assert.deepEqual(stringRefs.assessment.targetRefs, [request.authoritativeContext.entities[0]]);
  assert.deepEqual(stringRefs.assessment.itemRefs, [request.authoritativeContext.entities[1]]);
  assert.deepEqual(stringRefs.assessment.abilityRefs, [request.authoritativeContext.entities[2]]);
  assert.deepEqual(stringRefs.canonicalizationCodes, [
    'targetRefs:string-ref-to-object',
    'itemRefs:string-ref-to-object',
    'abilityRefs:string-ref-to-object'
  ]);

  const unknownRef = canonicalizeActionAssessment({ ...canonical, targetRefs: ['actor@999'] }, request);
  assert.deepEqual(unknownRef.assessment.targetRefs, ['actor@999']);
  assert.equal(unknownRef.assessmentCanonicalized, false);
});

test('Action Adjudicator canonicalizes exact turn-local string refs and rejects unknown refs', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let mode = 'known';
  const bridge = createAiBridge({
    port: 0,
    adjudicate: async () => ({
      assessment: mode === 'known'
          ? {
            agencyClasses: ['attack'],
            softItemAcquisition: null,
            status: 'check-required',
            consequenceFamily: 'attack',
            normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'actor@1' },
            targetRefs: ['actor@1'],
            itemRefs: ['item@1'],
            abilityRefs: ['ability@1'],
            method: 'Use the supplied blade.',
            missingFacts: [],
            checkSpec: { kind: 'attack', targetId: 'actor@1' },
            reason: 'A local check candidate is relevant.'
          }
          : {
            agencyClasses: ['attack'],
            softItemAcquisition: null,
            status: 'check-required',
            consequenceFamily: 'attack',
            normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'actor@999' },
            targetRefs: ['actor@999'],
            itemRefs: [],
            abilityRefs: [],
            method: 'Attack the unknown target.',
            missingFacts: [],
            checkSpec: { kind: 'attack', targetId: 'actor@999' },
            reason: 'The target binding is unknown.'
          },
      responseId: `response:${mode}`,
      model: 'fixture-model',
      reasoningEffort: 'low',
      latencyMs: 1,
      usage: { total_tokens: 3 }
    })
  });
  const address = await bridge.listen();
  const request = {
    contractVersion: 1,
    transactionId: 'tx:string-ref',
    task: { taskName: 'generateActionInfo', rawContent: {}, source: 'fixture', sourceHash: 'hash', validationStatus: 'valid' },
    playerAction: 'Attack the guard with the blade.',
    parsedIntent: { kind: 'free-action', rawText: 'Attack the guard with the blade.' },
    authoritativeContext: {
      entities: [
        { id: 'actor@1', kind: 'actor', name: 'Guard' },
        { id: 'item@1', kind: 'item', name: 'Blade', quantity: 1 },
        { id: 'ability@1', kind: 'ability', name: 'Lunge' }
      ]
    }
  };
  try {
    const knownResponse = await fetch(`http://${address.host}:${address.port}/gm/action-assessment`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request })
    });
    const known = await knownResponse.json();
    assert.equal(knownResponse.status, 200);
    assert.deepEqual(known.assessment.targetRefs, [{ id: 'actor@1', kind: 'actor', name: 'Guard' }]);
    assert.deepEqual(known.assessment.itemRefs, [{ id: 'item@1', kind: 'item', name: 'Blade', quantity: 1 }]);
    assert.deepEqual(known.assessment.abilityRefs, [{ id: 'ability@1', kind: 'ability', name: 'Lunge' }]);
    assert.equal(known.audit.assessmentCanonicalized, true);
    assert.deepEqual(known.audit.canonicalizationCodes, [
      'targetRefs:string-ref-to-object',
      'itemRefs:string-ref-to-object',
      'abilityRefs:string-ref-to-object'
    ]);

    mode = 'unknown';
    const unknownResponse = await fetch(`http://${address.host}:${address.port}/gm/action-assessment`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request: { ...request, transactionId: 'tx:unknown-ref' } })
    });
    const unknown = await unknownResponse.json();
    assert.equal(unknownResponse.status, 422);
    assert.equal(unknown.ok, false);
    assert.equal(unknown.code, 'action-assessment-schema-invalid');
    assert.equal(Object.hasOwn(unknown, 'assessment'), false);
    assert.equal(unknown.audit.failureCode, 'action-assessment-schema-invalid');
    assert.equal(unknown.audit.modelCallCompleted, true);
    assert.equal(unknown.audit.ok, undefined);
    assert.equal(unknown.audit.recovered, undefined);
    assert.ok(unknown.audit.validationErrors.length > 0);
  } finally {
    await bridge.close();
  }
});

test('Action Adjudicator endpoint returns canonical shape with compact audit diagnostics', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const bridge = createAiBridge({ port: 0, adjudicate: async () => ({
    assessment: {
      agencyClasses: ['attack'],
      softItemAcquisition: null,
      status: 'check-required',
      consequenceFamily: 'attack',
      normalizedIntent: { action: 'attack', execution: 'execute', targetId: 'actor:bain' },
      targetRefs: [{ id: 'actor:bain', kind: 'actor' }],
      missingFacts: [],
      reason: 'A local check is required.'
    },
    responseId: 'response:canonicalized',
    model: 'fixture-model',
    reasoningEffort: 'medium',
    latencyMs: 7,
    usage: { total_tokens: 11 }
  }) });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/action-assessment`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        request: {
          contractVersion: 1,
          transactionId: 'tx:canonicalized',
          task: { taskName: 'generateActionInfo', rawContent: {}, source: 'framework-fallback', sourceHash: 'hash', validationStatus: 'valid' },
          playerAction: 'Kill Bain',
          parsedIntent: { kind: 'free-action', rawText: 'Kill Bain' },
          authoritativeContext: { entities: [{ id: 'actor:bain', kind: 'actor' }] }
        }
      })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(result.assessment.missingFacts, []);
    assert.equal(Object.hasOwn(result.audit, 'assessmentCanonicalized'), false);
    assert.equal(Object.hasOwn(result.audit, 'canonicalizationCodes'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(result.audit, 'rawResponse'), false);
  } finally {
    await bridge.close();
  }
});

test('invalid consequential ActionAssessment fails closed without a partial assessment', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const bridge = createAiBridge({ port: 0, adjudicate: async () => ({
    assessment: { status: 'allowed' },
    responseId: 'response:invalid',
    model: 'fixture-model',
    reasoningEffort: 'medium',
    latencyMs: 17,
    usage: { total_tokens: 23 }
  }) });
  const address = await bridge.listen();
  try {
    const response = await fetch(`http://${address.host}:${address.port}/gm/action-assessment`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        request: {
          contractVersion: 1,
          transactionId: 'tx:invalid',
          task: { taskName: 'generateActionInfo', rawContent: {}, source: 'framework-fallback', sourceHash: 'hash', validationStatus: 'valid' },
          playerAction: 'Attack the guard',
          parsedIntent: { kind: 'free-action', rawText: 'Attack the guard' },
          authoritativeContext: { entities: [] }
        }
      })
    });
    const result = await response.json();
    assert.equal(response.status, 422);
    assert.equal(result.ok, false);
    assert.equal(result.code, 'action-assessment-schema-invalid');
    assert.equal(Object.hasOwn(result, 'assessment'), false);
    assert.equal(result.audit.failureCode, 'action-assessment-schema-invalid');
    assert.equal(result.audit.modelCallCompleted, true);
    assert.equal(result.audit.responseId, 'response:invalid');
    assert.equal(result.audit.tokens, 23);
    assert.equal(result.audit.latencyMs, 17);
    assert.ok(result.audit.validationErrors.length > 0);
    const usage = await (await fetch(`http://${address.host}:${address.port}/usage`)).json();
    assert.equal(usage.modelAttempts, 1);
    assert.equal(usage.failedRequests, 1);
    assert.equal(usage.failedModelAttempts, 1);
    assert.equal(usage.successfulRequests, 0);
    assert.equal(usage.successfulModelAttempts, 0);
    assert.equal(usage.recoveredModelAttempts, 0);
    assert.equal(usage.totalTokens, 23);
    assert.equal(usage.averageLatencyMs, 17);
    assert.equal(usage.lastRequest.ok, false);
    assert.equal(Object.hasOwn(usage.lastRequest, 'recovered'), false);
  } finally {
    await bridge.close();
  }
});

test('ActionAssessment HTTP and usage matrix separates usable, invalid, and canonicalizable model output', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const validAssessment = {
    agencyClasses: [],
    softItemAcquisition: null,
    status: 'allowed',
    consequenceFamily: 'narrative-only',
    normalizedIntent: { action: 'observe', execution: 'execute' },
    targetRefs: [],
    itemRefs: [],
    abilityRefs: [],
    method: 'Observe the supplied scene.',
    missingFacts: [],
    reason: 'No state change is requested.'
  };
  const cases = [
    { name: 'valid', assessment: validAssessment, valid: true },
    { name: 'null', assessment: null, valid: false },
    { name: 'empty', assessment: {}, valid: false },
    { name: 'invalid-sequence', assessment: { attempts: Array.from({ length: 4 }, () => structuredClone(validAssessment)) }, valid: false },
    { name: 'valid-canonicalizable', assessment: { ...validAssessment, missingFacts: 'target-present' }, valid: true, canonicalized: true }
  ];
  let currentCase = cases[0];
  const bridge = createAiBridge({
    port: 0,
    adjudicate: async () => ({
      assessment: currentCase.assessment,
      responseId: `response:${currentCase.name}`,
      model: 'fixture-model',
      reasoningEffort: 'low',
      latencyMs: 10 + cases.indexOf(currentCase),
      usage: { total_tokens: 10 + cases.indexOf(currentCase) }
    })
  });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  const request = {
    contractVersion: 1,
    transactionId: 'tx:matrix',
    task: { taskName: 'generateActionInfo', rawContent: {}, source: 'fixture', sourceHash: 'hash', validationStatus: 'valid' },
    playerAction: 'Look around',
    parsedIntent: { kind: 'free-action', rawText: 'Look around' },
    authoritativeContext: { entities: [] }
  };
  try {
    let totalTokens = 0;
    let totalLatency = 0;
    let successfulRequests = 0;
    let successfulModelAttempts = 0;
    let failedRequests = 0;
    let failedModelAttempts = 0;
    for (const [index, entry] of cases.entries()) {
      currentCase = entry;
      const response = await fetch(`${baseUrl}/gm/action-assessment`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ request: { ...request, transactionId: `tx:matrix:${entry.name}` } })
      });
      const result = await response.json();
      const tokens = 10 + index;
      const latency = 10 + index;
      totalTokens += tokens;
      totalLatency += latency;
      if (entry.valid) {
        successfulRequests += 1;
        successfulModelAttempts += 1;
        assert.equal(response.status, 200, entry.name);
        assert.equal(result.ok, true, entry.name);
        assert.ok(result.assessment && typeof result.assessment === 'object', entry.name);
        if (entry.canonicalized) assert.equal(result.audit.assessmentCanonicalized, true);
      } else {
        failedRequests += 1;
        failedModelAttempts += 1;
        assert.equal(response.status, 422, entry.name);
        assert.equal(result.ok, false, entry.name);
        assert.equal(result.code, 'action-assessment-schema-invalid', entry.name);
        assert.equal(Object.hasOwn(result, 'assessment'), false, entry.name);
        assert.equal(result.audit.failureCode, 'action-assessment-schema-invalid', entry.name);
        assert.equal(result.audit.modelCallCompleted, true, entry.name);
        assert.equal(result.audit.tokens, tokens, entry.name);
        assert.equal(result.audit.latencyMs, latency, entry.name);
        assert.ok(result.validationErrors.length > 0, entry.name);
      }
      const usage = await (await fetch(`${baseUrl}/usage`)).json();
      assert.equal(usage.requests, index + 1, entry.name);
      assert.equal(usage.modelAttempts, index + 1, entry.name);
      assert.equal(usage.successfulRequests, successfulRequests, entry.name);
      assert.equal(usage.successfulModelAttempts, successfulModelAttempts, entry.name);
      assert.equal(usage.failedRequests, failedRequests, entry.name);
      assert.equal(usage.failedModelAttempts, failedModelAttempts, entry.name);
      assert.equal(usage.recoveredModelAttempts, 0, entry.name);
      assert.equal(usage.totalTokens, totalTokens, entry.name);
      assert.equal(usage.totalModelLatencyMs, totalLatency, entry.name);
      assert.equal(usage.averageLatencyMs, Math.round(totalLatency / (index + 1)), entry.name);
    }
  } finally {
    await bridge.close();
  }
});

test('HS-06 same-block case-variant ambiguity uses recoverable HTTP rejection and preserves unique quotes', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let sourceQuote = 'brass key';
  const bridge = createAiBridge({ port: 0, adjudicate: async () => ({ assessment: {
    status: 'allowed', consequenceFamily: 'utility',
    normalizedIntent: { action: 'acquire-item', execution: 'execute' },
    targetRefs: [], missingFacts: [], reason: 'Acquire the supplied prop.', agencyClasses: [],
    softItemAcquisition: { sourceRecordId: 'r', sourceBlockId: 'b', sourceQuote, itemName: 'Brass Key' }
  } }) });
  const address = await bridge.listen();
  try {
    for (const [text, quote, status] of [
      ['A brass key lies beside the ledger.', 'brass key', 200],
      ['A brass key lies here; another brass key lies there.', 'brass key', 422],
      ['A Brass Key lies here; another brass key lies there.', 'Brass Key', 422],
      ['A Brass Key lies here; another brass key lies there.', 'brass key', 422],
      ['A BRASS KEY lies beside the ledger.', 'BRASS KEY', 200],
      ['A BRASS KEY lies beside the ledger.', 'brass key', 422]
    ]) {
      sourceQuote = quote;
      const response = await fetch('http://' + address.host + ':' + address.port + '/gm/action-assessment', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ request: {
          contractVersion: 1, transactionId: 'tx:case-ambiguity',
          task: { taskName: 'generateActionInfo', rawContent: {}, source: 'fixture', sourceHash: 'hash', validationStatus: 'valid' },
          playerAction: 'I pick up the brass key.',
          parsedIntent: { kind: 'free-action', rawText: 'I pick up the brass key.' },
          authoritativeContext: { entities: [], softPropSources: [{ sourceRecordId: 'r', sourceBlockId: 'b', text }] }
        } })
      });
      const result = await response.json();
      assert.equal(response.status, status, text + ' / ' + quote);
      if (status === 422) {
        assert.equal(result.code, 'action-assessment-schema-invalid');
        assert.equal(Object.hasOwn(result, 'assessment'), false);
        assert.ok(result.validationErrors.some(error => error.code === 'action-soft-item-acquisition-source-invalid'));
      } else {
        assert.equal(result.softItemAcquisitionByAssessment[0].sourceQuote, quote);
      }
    }
  } finally { await bridge.close(); }
});

test('an explicit narrative selection overrides an Astra service default through Codex invocation arguments', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const { buildCodexCliArgs } = await import('../scripts/ai-narrative-smoke.mjs');
  const previous = { AI_BACKEND: process.env.AI_BACKEND, AI_MODEL: process.env.AI_MODEL };
  process.env.AI_BACKEND = 'codex';
  process.env.AI_MODEL = 'gpt-6-astra';
  let argumentsReceived;
  const bridge = createAiBridge({
    port: 0,
    listCodexModels: async () => ({
      ok: true, defaultModel: 'gpt-6-astra', auxiliaryDefaultModel: 'gpt-6-luna',
      models: ['astra', 'sol', 'luna'].map(name => ({
        id: 'gpt-6-' + name, label: name, defaultReasoningEffort: 'low', reasoningEfforts: ['low', 'high']
      }))
    }),
    narrate: async (_brief, generation) => {
      argumentsReceived = buildCodexCliArgs('fixture-runtime', generation);
      return { backend: 'test', model: generation.model, reasoningEffort: generation.reasoningEffort, draft: makeDraft(), latencyMs: 1 };
    }
  });
  try {
    const address = await bridge.listen();
    const base = 'http://' + address.host + ':' + address.port;
    await fetch(base + '/models').then(response => response.json());
    assert.equal((await fetch(base + '/health').then(response => response.json())).defaultModel, 'gpt-6-astra');
    const response = await fetch(base + '/narrate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping', model: 'gpt-6-sol', reasoningEffort: 'high' })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.model, 'gpt-6-sol');
    assert.equal(result.reasoningEffort, 'high');
    assert.equal(argumentsReceived[argumentsReceived.indexOf('--model') + 1], 'gpt-6-sol');
    assert.ok(argumentsReceived.includes('model_reasoning_effort="high"'));
    assert.equal((await fetch(base + '/usage').then(response => response.json())).lastRequest.model, 'gpt-6-sol');
  } finally {
    await bridge.close();
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});

test('State Trigger calls contribute success, failure, tokens and latency to existing bridge usage', async () => {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  let calls = 0;
  const bridge = createAiBridge({
    port: 0, logError: () => {},
    assessStateTrigger: async () => {
      calls += 1;
      if (calls === 2) throw new Error('fixture assessment failure');
      return { assessment: { results: [] }, model: 'fixture-trigger', latencyMs: 12, usage: { total_tokens: 11 } };
    }
  });
  const address = await bridge.listen();
  const base = `http://${address.host}:${address.port}`;
  const send = conditions => fetch(base + '/gm/state-trigger-assessment', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ conditions })
  });
  try {
    assert.equal((await send(null)).status, 400);
    assert.equal(bridge.usage.requests, 0);
    assert.equal((await send([])).status, 200);
    const success = await (await fetch(base + '/usage')).json();
    assert.equal(success.requests, 1);
    assert.equal(success.modelAttempts, 1);
    assert.equal(success.successfulRequests, 1);
    assert.equal(success.successfulModelAttempts, 1);
    assert.equal(success.totalTokens, 11);
    assert.equal(success.totalLatencyMs, 12);
    assert.equal(success.averageLatencyMs, 12);
    assert.equal(success.lastRequest.kind, 'state-trigger-assessment');
    assert.equal(success.lastRequest.model, 'fixture-trigger');
    assert.equal((await send([])).status, 500);
    assert.equal(bridge.busy, false);
    assert.equal(bridge.usage.requests, 2);
    assert.equal(bridge.usage.modelAttempts, 2);
    assert.equal(bridge.usage.failedRequests, 1);
    assert.equal(bridge.usage.failedModelAttempts, 1);
    assert.equal(bridge.usage.totalTokens, 11);
    assert.equal(bridge.usage.lastRequest.ok, false);
    assert.match(bridge.usage.lastRequest.error, /fixture assessment failure/);
  } finally { await bridge.close(); }
});
