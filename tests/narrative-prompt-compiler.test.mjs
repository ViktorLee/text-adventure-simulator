import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import narrativeDraftContract from '../src/runtime/narrative-draft-contract.js';
import narrativePromptCompiler from '../src/runtime/narrative-prompt-compiler.js';
import { buildMessages } from '../scripts/ai-narrative-smoke.mjs';

const { buildNarrativeDraftContract } = narrativeDraftContract;
const {
  DEFAULT_BUDGETS,
  compileNarratorPromptEnvelope,
  measureNarratorPromptEnvelope
} = narrativePromptCompiler;

const SYSTEM_PROMPT = 'TAS narrator test system prompt: return one JSON NarrativeDraft object.';
const compilerSource = readFileSync(new URL('../src/runtime/narrative-prompt-compiler.js', import.meta.url), 'utf8');

const chars = value => Array.from(JSON.stringify(value) || '').length;
const prettyChars = value => Array.from(JSON.stringify(value, null, 2) || '').length;
const clone = value => structuredClone(value);

test('subtitle contract preserves source voice while allowing natural target-language structure', () => {
  const envelope = compileNarratorPromptEnvelope(makeBrief({
    languageContext: { outputLanguage: 'en', narrativeLanguage: 'en', subtitleLanguage: 'zh-CN' }
  }));
  assert.match(envelope.outputSpec.subtitlePolicy, /Preserve the source voice, not the source syntax/);
  assert.match(envelope.outputSpec.subtitlePolicy, /Do not beautify beyond the source/);
  assert.match(envelope.outputSpec.subtitlePolicy, /same character naturally speaking/);
  assert.match(envelope.outputSpec.subtitlePolicy, /Natural target-language reordering, idiom substitution, and sentence restructuring are allowed/);
  assert.match(envelope.outputSpec.subtitlePolicy, /including authored fixed openings and verbatim passages/);
  assert.match(envelope.outputSpec.subtitlePolicy, /consistent Chinese transliterations/);
  assert.match(envelope.outputSpec.subtitlePolicy, /Primary text remains the only continuity and Authority source/);
  assert.doesNotMatch(envelope.outputSpec.subtitlePolicy, /faithfully translates|literal translation/i);
});

function actor(id, name, overrides = {}) {
  return {
    id,
    name,
    role: 'present actor',
    summary: `${name} is present in the turn-local scene and has a concrete immediate concern.`,
    currentDesire: `Keep ${name} focused on the current scene.`,
    speechGuidance: 'Use short, grounded replies when a response is warranted.',
    knownRelevantFacts: ['The immediate scene is already established.', 'No unapproved permanent change is implied.'],
    hardFacts: ['This actor is available for this turn.'],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    interactionMode: 'present',
    ...overrides
  };
}

function task(rawContent, taskName = 'generateStory') {
  return { taskName, rawContent };
}

function makeBrief(overrides = {}) {
  const defaults = {
    targetLength: '500–700 Unicode characters as flexible guidance',
    lengthUnit: 'characters',
    aiTask: null,
    worldInstructions: {
      narratorStyle: 'Grounded, sensory, restrained.',
      opening: 'Begin with an immediate concrete beat.',
      registry: 'registry:fixture-only',
      sourceHash: 'source-hash:fixture-only'
    },
    contentPolicy: { rating: 'PG-13', presentation: 'Keep danger concrete and readable.' },
    previousTail: 'The previous scene ended with a quiet physical detail at the edge of the current location.',
    continuity: [{ id: 'legacy-continuity', text: 'Legacy continuity collection is internal input only.' }],
    softNarrativeContinuity: {
      lastRelevantSceneTail: 'A single compact scene tail should be carried into this turn.',
      previousPlayerAction: 'The player finished the preceding local action.',
      instruction: 'Keep the next beat continuous with that tail.'
    },
    hardScene: {
      location: { id: 'loc:hearth', name: 'Hearth Room', summary: 'A narrow room with a worn table and a rain-dark window.' },
      environment: 'A kettle ticks beside the cold stove.'
    },
    movementContext: null,
    authoritativeChangesSinceLastNarrative: null,
    memoryContext: {
      facts: [{ id: 'memory:f1', fact: 'The room and its occupants are already known.' }],
      events: [{ id: 'memory:e1', kind: 'scene', summary: 'The last beat left the group in place.' }],
      unresolvedThreads: [{ id: 'memory:t1', summary: 'A small unanswered question remains local to the scene.' }],
      memorySummaries: ['Recent memory is deliberately compact.'],
      recentNarrative: [{ text: 'The previous scene ended here.', action: 'The player paused.' }]
    },
    languageContext: { outputLanguage: 'en', worldSourceLanguage: 'en', literalPreserve: [], policies: [] },
    softValidation: { narrativeUnitsGuidance: 'Use one or two focused beats and stop at the supplied condition.' },
    itemAuthority: { available: [{ id: 'item:lamp', name: 'lamp' }] },
    characterContexts: [{ id: 'context:discarded', sourceHash: 'must-not-reach-narrator' }],
    narratorActors: [],
    rulesContext: { player: { statuses: ['steady'], resources: [{ id: 'stamina', name: 'Stamina', current: 3, max: 3 }] } },
    scene: { mode: 'ordinary', location: 'Hearth Room', time: 'late afternoon', weather: 'dry', sensoryAnchor: 'dust and iron' },
    openingFallback: null,
    playerAction: 'The player considers the next small action.',
    foregroundCharacters: [],
    availableCharacters: [],
    approvedPlan: null,
    actionAssessment: null,
    actionPerformanceContext: null,
    fixedResolution: null,
    scenePolicy: null,
    requiredFacts: [{ id: 'F1', fact: 'Keep the immediate scene grounded in the supplied room.' }],
    forbiddenFacts: ['No new quest or permanent outcome.'],
    stopCondition: 'Stop after the next concrete scene beat.'
  };
  return {
    ...defaults,
    ...overrides,
    worldInstructions: { ...defaults.worldInstructions, ...(overrides.worldInstructions || {}) },
    memoryContext: { ...defaults.memoryContext, ...(overrides.memoryContext || {}) },
    languageContext: { ...defaults.languageContext, ...(overrides.languageContext || {}) },
    scene: { ...defaults.scene, ...(overrides.scene || {}) }
  };
}

test('resource operations expose only actual qualitative transition direction', () => {
  const compile = appliedDirection => compileNarratorPromptEnvelope(makeBrief({
    fixedResolution: {
      approvedOps: [{ opId: `op:${appliedDirection}`, kind: 'resource.adjust', actorId: 'player', resourceId: 'health', delta: appliedDirection === 'loss' ? -15 : 15, appliedDirection }]
    }
  })).resolvedResult.approvedConsequences[0];
  assert.equal(compile('loss').direction, 'loss');
  assert.equal(compile('gain').direction, 'gain');
  assert.equal(compile('unchanged').direction, undefined);
  for (const direction of ['loss', 'gain', 'unchanged']) {
    const payload = JSON.stringify(compile(direction));
    assert.doesNotMatch(payload, /15|before|after|current|max|delta|amount/);
  }
});

function makeDirectedLarionBrief({ storyStartName, sourceGuidance, worldTask, locationFrame, participants }) {
  const sceneParticipants = participants.map(participant => ({
    ref: participant.ref,
    bindingKind: 'candidate',
    candidateRef: participant.ref,
    name: participant.name,
    role: participant.role,
    participantKind: 'individual'
  }));
  const requiredBeat = { id: `beat:${storyStartName}`, kind: 'story-start', literalText: sourceGuidance };
  return makeBrief({
    scene: { mode: 'opening', location: locationFrame.locationName },
    aiTask: task({ custom: worldTask }, 'generateInitialStart'),
    worldInstructions: { opening: sourceGuidance },
    openingSourceContract: {
      purpose: storyStartName,
      sourceGuidance,
      requiredBeats: [sourceGuidance],
      stopIntent: 'Stop at the supplied Story Start handoff.'
    },
    openingPlan: {
      contractVersion: 1,
      mode: 'directed',
      sourcePurpose: storyStartName,
      locationFrame,
      cast: { sceneParticipants, mentionedOnly: [], backgroundGroups: [] },
      scenePhases: [{ id: 'phase:story-start', purpose: 'Develop the supplied Story Start.', actorRefs: ['player', ...participants.map(participant => participant.ref)] }],
      handoff: { stopCondition: 'Stop at the supplied Story Start handoff.' },
      constraints: { canonicalLocation: locationFrame, requiredBeats: [requiredBeat], stopCondition: 'Stop at the supplied Story Start handoff.' },
      guidance: { narratorGuidance: [sourceGuidance], explicitProhibitions: [] },
      provenance: { sourceRefs: [`story-start:${storyStartName}`], fallbackUsed: false },
      diagnostics: []
    },
    narratorActors: [
      actor('player', 'Larion Player', { authority: 'canonical-player' }),
      ...participants.map(participant => actor(participant.ref, participant.name, { role: participant.role }))
    ],
    scenePolicy: {
      playerId: 'player',
      currentCharacterIds: ['player', ...participants.map(participant => participant.ref)],
      allowedEnterCharacterIds: [],
      allowedLeaveCharacterIds: []
    },
    requiredFacts: [{ id: `fact:${storyStartName}`, fact: sourceGuidance }]
  });
}

const fixtures = [
  {
    name: 'opening-sparse-player',
    brief: makeBrief({
      aiTask: task({
        opening: 'Place the first arrival beat in the established room.',
        dialogue: 'Allow a present actor to answer an ordinary opening question.',
        combat: 'Combat-specific module should not apply to an opening.',
        futureTwist: 'Unknown module retained as task-local guidance.',
        sourceRef: 'source-ref:fixture',
        sourceHash: 'source-hash:fixture'
      }),
      scene: { mode: 'opening' },
      openingFallback: { storyStartDescription: 'The door opens onto the small hearth room.', entryMode: 'arrives-during-opening' },
      playerAction: '',
      narratorActors: [actor('player', 'Rin', { summary: 'A new arrival with no established personal history in this opening.' })],
      foregroundCharacters: [],
      requiredFacts: [{ id: 'F1', fact: 'The opening establishes the room and leaves the next choice to the player.' }]
    }),
    selected: ['opening', 'dialogue'],
    omitted: ['sourceRef', 'sourceHash', 'combat', 'futureTwist'],
    retainedUnknown: []
  },
  {
    name: 'direct-question-one-actor',
    brief: makeBrief({
      aiTask: task({
        dialogue: 'Answer the direct question through the one present actor.',
        movement: 'Movement module does not apply to this dialogue turn.',
        futureQuestion: 'Unknown question-handling guidance remains available.',
        source: 'source:fixture'
      }),
      scene: { mode: 'dialogue' },
      playerAction: 'Rin asks, “Did you hear the bell from the north road?”',
      narratorActors: [actor('warden', 'Warden', { currentDesire: 'Answer only from what the Warden knows.' })],
      foregroundCharacters: [],
      requiredFacts: [{ id: 'F1', fact: 'The Warden can answer the player question from current knowledge.' }]
    }),
    selected: ['dialogue'],
    omitted: ['source', 'movement', 'futureQuestion'],
    retainedUnknown: []
  },
  {
    name: 'ordinary-ambiguous-action',
    brief: makeBrief({
      aiTask: task({
        opening: 'Opening-only guidance should be omitted from an ordinary turn.',
        style: 'Keep prose plain and tactile.',
        futureRule: 'Unknown module retained for a future resolver extension.',
        validationStatus: 'metadata:fixture'
      }),
      scene: { mode: 'ordinary' },
      playerAction: 'Rin reaches toward the map, then hesitates.',
      actionAssessment: {
        normalizedIntent: { action: 'inspect map', execution: 'ambiguous' },
        method: 'The player has not committed to opening or moving the map.',
        forbiddenOutcomeClaims: ['The map is solved.']
      },
      narratorActors: [actor('player', 'Rin'), actor('guide', 'Guide', { currentDesire: 'Wait for Rin to clarify the gesture.' })],
      requiredFacts: [{ id: 'F1', fact: 'Keep the ambiguous gesture unresolved and invite a clear next choice.' }]
    }),
    selected: ['style'],
    omitted: ['validationStatus', 'opening', 'futureRule'],
    retainedUnknown: []
  },
  {
    name: 'move-or-travel',
    brief: makeBrief({
      aiTask: task({
        movement: 'Show the departure and one bounded travel beat.',
        combat: 'Combat guidance is omitted during travel.',
        futureRoute: 'Unknown route guidance is retained.',
        sourceHash: 'source-hash:fixture'
      }),
      scene: { mode: 'travel', time: 'near noon' },
      playerAction: 'Rin and Warden leave the hearth room for the old bridge.',
      movementContext: {
        kind: 'travel',
        before: { location: { id: 'loc:hearth', name: 'Hearth Room', summary: 'A narrow room.' }, area: { id: 'area:inside', name: 'Inside' } },
        after: { locationId: 'loc:bridge', locationName: 'Old Bridge', locationSummary: 'The bridge appears beyond the last row of houses.', areaId: 'area:approach', areaName: 'Bridge Approach', areaSummary: 'A gravel path slopes down toward the river.' },
        actorStatesAfter: [{ actorRef: 'player', name: 'Rin', moved: true, travelsWithPlayer: true }, { actorRef: 'warden', name: 'Warden', moved: true, travelsWithPlayer: true }],
        softContinuity: { lastRelevantSceneTail: 'The door shut behind them.', previousPlayerAction: 'Rin chose to leave.', instruction: 'Stop when the bridge first enters view.' }
      },
      softNarrativeContinuity: null,
      narratorActors: [actor('player', 'Rin'), actor('warden', 'Warden')],
      requiredFacts: [{ id: 'F1', fact: 'The pair leaves the room and sees only the outside approach to the bridge.' }]
    }),
    selected: ['movement'],
    omitted: ['sourceHash', 'combat', 'futureRoute'],
    retainedUnknown: []
  },
  {
    name: 'combat-fixed-result',
    brief: makeBrief({
      aiTask: task({
        combat: 'Render the immediate consequences of the resolved exchange.',
        movement: 'Movement module is omitted during combat.',
        futureTactic: 'Unknown tactic guidance remains task-local.',
        id: 'task:metadata-id'
      }),
      scene: { mode: 'combat', location: 'Pump Room', time: 'evening', weather: 'steam-filled' },
      playerAction: 'Rin draws a short blade and presses toward the locked gate.',
      actionPerformanceContext: {
        normalizedAction: 'draw blade and press toward gate',
        validatedMethod: 'Rin uses the short blade to threaten space without claiming a hit.',
        primaryRuleAction: {
          execution: 'attempt',
          handling: 'resolved',
          outcome: 'failure',
          blocker: 'The guard keeps the narrow gate closed.',
          check: { checkId: 'check:gate', kind: 'attack', skillId: 'close-combat', difficulty: 12, roll: 7, total: 9, outcome: 'failure' }
        },
        targets: [{ id: 'guard', name: 'Gate Guard', kind: 'actor' }],
        authorityBoundary: { forbiddenAuthoritativeOutcomes: ['The gate opens.', 'The guard is defeated.'] }
      },
      actionAssessment: { method: 'Use the blade to pressure the gate guard.', targetRefs: [{ id: 'guard', name: 'Gate Guard' }] },
      approvedPlan: { ruling: { status: 'resolved', reason: 'The attack fails against the guard position.' }, approvedOps: [{ opId: 'op:stagger', kind: 'status.add', actorRef: 'player', statusName: 'off-balance', delta: 1 }] },
      fixedResolution: {
        ruling: { status: 'resolved', reason: 'The guard holds the gate.' },
        semantics: { execution: 'attempt', handling: 'resolved', outcome: 'failure', blocker: 'The gate remains shut.' },
        checks: [{ checkId: 'check:gate', kind: 'attack', skillId: 'close-combat', difficulty: 12, roll: 7, total: 9, outcome: 'failure' }],
        approvedOps: [{ opId: 'op:stagger', kind: 'status.add', actorRef: 'player', statusName: 'off-balance', delta: 1 }],
        forbiddenNarrativeClaims: ['The gate opens.', 'The guard is defeated.']
      },
      narratorActors: [actor('player', 'Rin'), actor('guard', 'Gate Guard', { desire: 'Hold the gate.' }), actor('ally', 'Mara', { role: 'ally' })],
      requiredFacts: [{ id: 'F1', fact: 'The failed exchange leaves the gate shut and the combatants in position.' }],
      scenePolicy: { playerId: 'player', currentCharacterIds: ['player', 'guard', 'ally'], allowedEnterCharacterIds: [], allowedLeaveCharacterIds: [] }
    }),
    selected: ['combat'],
    omitted: ['id', 'movement', 'futureTactic'],
    retainedUnknown: []
  }
];

const MIN_REDUCTION = Object.freeze({
  'opening-sparse-player': 0.18,
  'direct-question-one-actor': 0.50,
  'ordinary-ambiguous-action': 0,
  'move-or-travel': 0.35,
  'combat-fixed-result': 0.30
});

function legacyPayload(brief) {
  return {
    narrativeBrief: clone(brief),
    narrativeDraftContract: buildNarrativeDraftContract(brief)
  };
}

function legacyPromptDiagnostics(brief) {
  const payload = legacyPayload(brief);
  const userCharacters = prettyChars(payload);
  const systemCharacters = Array.from(SYSTEM_PROMPT).length;
  return {
    internalBriefCharacters: chars(brief),
    userCharacters,
    systemCharacters,
    totalSerializedCharacters: systemCharacters + userCharacters,
    estimatedInputTokens: Math.ceil((systemCharacters + userCharacters) / 4)
  };
}

function messageScenario(brief) {
  return { ...clone(brief), targetCharacters: brief.targetLength };
}

test('task policy dedupes same-text style guidance in favor of custom content', () => {
  const brief = makeBrief({
    aiTask: task({ custom: 'Use the same bounded scene guidance.', style: 'Use the same bounded scene guidance.' })
  });
  const envelope = compileNarratorPromptEnvelope(brief);
  assert.deepEqual(envelope.diagnostics.selectedTaskModules, ['custom']);
  assert.deepEqual(envelope.diagnostics.dedupedTaskModules, ['style']);
  assert.deepEqual(envelope.diagnostics.taskDiagnostics.taskModuleDiagnostics, [
    { module: 'style', retained: 'custom', reason: 'duplicate-content' }
  ]);
  assert.deepEqual(envelope.task.policy, { custom: 'Use the same bounded scene guidance.' });
});

test('outputSpec omits evidence when no required facts are supplied', () => {
  const brief = makeBrief({ requiredFacts: [] });
  const envelope = compileNarratorPromptEnvelope(brief);
  assert.equal(Object.prototype.hasOwnProperty.call(envelope.outputSpec, 'evidence'), false);
});

test('outputSpec omits scene transition fields for a player-only scene policy', () => {
  const brief = makeBrief({ scenePolicy: { playerId: 'player' } });
  const envelope = compileNarratorPromptEnvelope(brief);
  assert.equal(Object.prototype.hasOwnProperty.call(envelope.outputSpec, 'sceneChanges'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(envelope.outputSpec, 'afterScene'), false);
});

test('empty scene keeps dynamic actor proposals available without enabling scene entry', () => {
  const envelope = compileNarratorPromptEnvelope(makeBrief({
    narratorActors: [],
    scenePolicy: {
      playerId: 'player',
      currentCharacterIds: [],
      allowedEnterCharacterIds: [],
      allowedLeaveCharacterIds: []
    }
  }));
  assert.ok(envelope.outputSpec.actorProposals);
  assert.deepEqual(envelope.outputSpec.actorProposals[0], {
    ref: 'proposal@N',
    name: 'label',
    role: 'optional',
    summary: 'optional',
      currentDesire: 'optional',
      speechGuidance: 'optional',
      participantKind: 'individual',
      sceneParticipant: true
  });
  assert.equal(Object.prototype.hasOwnProperty.call(envelope.outputSpec, 'sceneChanges'), false);
  assert.doesNotMatch(envelope.authorityBoundary.dynamicActorProposal, /Do not add Actor proposals in this turn/i);
  assert.match(envelope.authorityBoundary.dynamicActorProposal, /names optional.*role\/descriptor labels/i);
});

test('known actor entry remains Runtime-owned while dynamic actor proposals stay available', () => {
  const envelope = compileNarratorPromptEnvelope(makeBrief({
    scenePolicy: {
      playerId: 'player',
      currentCharacterIds: ['player'],
      allowedEnterCharacterIds: ['actor@2'],
      allowedLeaveCharacterIds: []
    }
  }));
  assert.equal(Object.hasOwn(envelope.outputSpec, 'sceneChanges'), false);
  assert.equal(Object.hasOwn(envelope.outputSpec, 'afterScene'), false);
  assert.ok(envelope.outputSpec.actorProposals);
});

test('authority and actor projection retain only current or turn-relevant references', () => {
  const brief = makeBrief({
    playerAction: 'Rin asks the guide about the crossing.',
    forbiddenFacts: ['Do not invent a new quest or permanent history.'],
    scenePolicy: { playerId: 'player', currentCharacterIds: ['player', 'guide'], allowedEnterCharacterIds: ['candidate'], allowedLeaveCharacterIds: [] },
    narratorActors: [
      actor('player', 'Rin'),
      actor('guide', 'Guide', { interactionMode: 'present' }),
      actor('candidate', 'Candidate', { interactionMode: 'available' }),
      actor('remote', 'Remote', { interactionMode: 'available' })
    ]
  });
  const envelope = compileNarratorPromptEnvelope(brief);
  assert.deepEqual(envelope.before.actors.map(entry => entry.ref), ['player', 'guide', 'candidate']);
  assert.deepEqual(envelope.outputSpec.actorRefs, ['player', 'guide', 'candidate']);
  assert.deepEqual(envelope.authorityBoundary.forbiddenClaims, [
    'Quest/Relationship/Canon/permanent fact',
    'other permanent state change'
  ]);
});

test('Turn 0 player identity contract survives the final Narrator authority envelope', () => {
  const playerIdentityContract = {
    authority: 'session.player',
    player: {
      id: 'player:brennan',
      name: 'Brennan',
      archetypeName: 'Galard Paladin',
      background: 'A sworn Galard paladin who protects the innocent.',
      goal: 'Keep the vulnerable safe.',
      hardFacts: ['Bears a Galard oath.']
    },
    instruction: 'The canonical session.player identity has priority over conflicting Story Start protagonist claims.'
  };
  const brief = makeBrief({
    scene: { mode: 'opening' },
    openingFallback: { storyStartDescription: 'A village common waits at dusk.' },
    playerIdentityContract,
    narratorActors: [actor('player', 'Brennan', {
      authority: 'canonical-player',
      summary: playerIdentityContract.player.background,
      hardFacts: playerIdentityContract.player.hardFacts
    })],
    scenePolicy: { playerId: 'player', currentCharacterIds: [], allowedEnterCharacterIds: [], allowedLeaveCharacterIds: [] }
  });

  const envelope = compileNarratorPromptEnvelope(brief);
  assert.equal(envelope.authorityBoundary.playerIdentity.authority, 'session.player');
  assert.deepEqual(envelope.authorityBoundary.playerIdentity.player, {
    id: 'player:brennan',
    name: 'Brennan',
    archetypeName: 'Galard Paladin',
    background: 'A sworn Galard paladin who protects the innocent.',
    goal: 'Keep the vulnerable safe.',
    hardFacts: ['Bears a Galard oath.']
  });
  assert.match(envelope.authorityBoundary.playerIdentity.instruction, /canonical session\.player identity has priority/i);

  const finalPayload = JSON.parse(buildMessages(messageScenario(brief))[1].content);
  assert.deepEqual(finalPayload.authorityBoundary.playerIdentity, envelope.authorityBoundary.playerIdentity);
  assert.equal(finalPayload.authorityBoundary.playerIdentity.player.name, 'Brennan');
  assert.equal(finalPayload.authorityBoundary.playerIdentity.player.archetypeName, 'Galard Paladin');
  assert.match(finalPayload.authorityBoundary.playerIdentity.instruction, /conflicting Story Start protagonist claims/i);
});

test('Turn 0 guidance projects a compact playable opening scene contract', () => {
  const brief = makeBrief({
    scene: { mode: 'opening', location: 'Merchant Galley' },
    openingFallback: {
      storyStartName: 'Boarding',
      storyStartDescription: 'A merchant galley cuts across gray water as grappling hooks bite the rail.'
    },
    languageContext: { outputLanguage: 'en-US' },
    narratorActors: [
      actor('player', 'Brennan', { authority: 'canonical-player' }),
      actor('lookout', 'Lookout', { role: 'lookout', interactionMode: 'present' })
    ],
    requiredFacts: [
      { id: 'F1', fact: 'The galley, boarding pressure, and active crew reactions are established.' },
      { id: 'F2', fact: 'The first consequential response remains Player-owned.' }
    ],
    scenePolicy: { playerId: 'player', currentCharacterIds: ['player', 'lookout'], allowedEnterCharacterIds: [], allowedLeaveCharacterIds: [] }
  });

  const envelope = compileNarratorPromptEnvelope(brief);
  const opening = envelope.narrativeGuidance.opening;
  assert.ok(opening);
  assert.equal(opening.premise, brief.openingFallback.storyStartDescription);
  assert.deepEqual(opening.requiredBeats, [
    { id: 'F1', goal: 'The galley, boarding pressure, and active crew reactions are established.' },
    { id: 'F2', goal: 'The first consequential response remains Player-owned.' }
  ]);
  assert.deepEqual(opening.softTarget, {
    characters: '2400–3800 Unicode characters',
    readableUnits: '16–24 visible reading units'
  });
  assert.match(opening.composition.join(' '), /scene, not a synopsis/i);
  assert.match(opening.composition.join(' '), /source events on screen/i);
  assert.match(opening.composition.join(' '), /sequential/i);
  assert.match(opening.castPolicy.proposal, /proper names are optional/i);
  assert.match(opening.castPolicy.background, /crowds.*prose-only/i);
  assert.match(opening.castPolicy.coverage, /every distinct individual.*actionable-participant threshold.*no others/i);
  assert.match(opening.castPolicy.coverage, /boarder.*attacker.*prose-only/i);
  assert.match(opening.stop, /first genuine consequential Player decision/i);
  assert.match(opening.stop, /never an early generation objective/i);
  assert.match(opening.stop, /NPC question/i);
  assert.match(opening.stop, /meta handoffs and choice lists/i);
  assert.ok(opening.forbiddenPlayerOutcomes.some(value => /accept a task/i.test(value)));
  assert.equal(Object.hasOwn(envelope.narrativeGuidance, 'beat'), false);
  assert.equal(Object.hasOwn(envelope.narrativeGuidance, 'length'), false);
  assert.equal(Object.hasOwn(envelope.narrativeGuidance, 'rhythm'), false);
  assert.equal(Object.hasOwn(envelope.narrativeGuidance, 'stop'), false);
  assert.equal(Object.hasOwn(opening, 'player'), false);
  assert.equal(Object.hasOwn(opening, 'location'), false);
  assert.equal(Object.hasOwn(opening, 'actors'), false);
  assert.deepEqual(envelope.before.actors.map(value => value.ref), ['player', 'lookout']);
  assert.match(envelope.authorityBoundary.dynamicActorProposal, /role\/descriptor labels/i);
  assert.equal(envelope.outputSpec.actorProposals[0].name, 'label');

  const cjk = compileNarratorPromptEnvelope({
    ...brief,
    languageContext: { outputLanguage: 'zh-CN' }
  });
  assert.deepEqual(cjk.narrativeGuidance.opening.softTarget, {
    characters: '1600–2800 Unicode characters',
    readableUnits: '14–22 visible reading units'
  });
  assert.equal(Object.hasOwn(envelope.outputSpec, 'sceneChanges'), false);
  assert.equal(Object.hasOwn(envelope.outputSpec, 'afterScene'), false);
});

test('opening premise keeps deterministic head and tail within the 3600-character bound', () => {
  const head = 'OPENING_HEAD_MARKER '.repeat(220);
  const tail = ' OPENING_TAIL_MARKER'.repeat(220);
  const premise = `${head}${'middle '.repeat(400)}${tail}`;
  const envelope = compileNarratorPromptEnvelope(makeBrief({
    scene: { mode: 'opening' },
    openingFallback: { storyStartDescription: premise },
    scenePolicy: { playerId: 'player', currentCharacterIds: [], allowedEnterCharacterIds: [], allowedLeaveCharacterIds: [] }
  }));
  const projected = envelope.narrativeGuidance.opening.premise;
  assert.equal(Array.from(projected).length, 3600);
  assert.match(projected, /^OPENING_HEAD_MARKER/);
  assert.match(projected, /OPENING_TAIL_MARKER$/);
});

test('opening source contract preserves social prohibitions as prompt-local high-priority guidance', () => {
  const brief = makeBrief({
    scene: { mode: 'opening' },
    openingSourceContract: {
      purpose: 'Establish a tense social arrival and let the Player meet the people already here.',
      sourceGuidance: 'A social opening at the ferry office; preserve the supplied arrival circumstances.',
      requiredBeats: ['A clerk notices the Player.', 'The room responds to the arrival.'],
      stopIntent: 'Stop at the first consequential response owned by the Player.',
      prohibitions: ['Do not invent a major quest.', 'Do not invent a crisis.', 'Do not make arrival compulsory.']
    },
    requiredFacts: [
      { id: 'social-1', fact: 'A clerk notices the Player.' },
      { id: 'social-2', fact: 'The room responds to the arrival.' }
    ],
    narratorActors: [actor('player', 'Rin', { authority: 'canonical-player' })]
  });
  const envelope = compileNarratorPromptEnvelope(brief);
  const opening = envelope.narrativeGuidance.opening;
  const source = opening.sourceContract;
  const sourceText = JSON.stringify(source);
  assert.equal(opening.premise, brief.openingSourceContract.purpose);
  assert.match(sourceText, /social opening/i);
  assert.deepEqual(opening.requiredBeats.map(beat => beat.goal), brief.requiredFacts.map(fact => fact.fact));
  assert.match(sourceText, /major quest/i);
  assert.match(sourceText, /crisis/i);
  assert.match(sourceText, /arrival compulsory/i);
  assert.match(source.materialFactsPolicy.nonSubstitutable, /names.*relationships.*roles.*pressure.*causes.*stakes.*timing.*objectives.*items.*destinations.*prohibitions/i);
  assert.match(source.materialFactsPolicy.nonSubstitutable, /replacement causal facts are not/i);
  assert.match(source.materialFactsPolicy.sourceAdaptation, /Player identity/i);
  assert.match(source.materialFactsPolicy.epistemicBoundary, /suspected.*unknown.*unresolved/i);
  assert.match(source.materialFactsPolicy.narrativeExpansion, /choreographic.*does not replace/i);
  assert.match(opening.stop, /first consequential response/i);
  const diagnostics = measureNarratorPromptEnvelope(envelope, SYSTEM_PROMPT);
  assert.equal(diagnostics.budgetExceeded, 0);
});

test('opening event source contract keeps ordered hard beats and full event development boundary', () => {
  const brief = makeBrief({
    scene: { mode: 'opening' },
    openingSourceContract: {
      purpose: 'Stage the supplied storm warning as the opening event.',
      sourceGuidance: 'Fully develop the source event through action and reaction before stopping.',
      requiredBeats: [
        { id: 'event-1', order: 1, goal: 'The warning bell sounds.' },
        { id: 'event-2', order: 2, goal: 'People secure the shutters.' },
        { id: 'event-3', order: 3, goal: 'The Player faces the first consequential response.' }
      ],
      stopIntent: 'Stop after the source event has developed; do not invent a second crisis.'
    },
    requiredFacts: [
      { id: 'event-1', fact: 'The warning bell sounds.' },
      { id: 'event-2', fact: 'People secure the shutters.' },
      { id: 'event-3', fact: 'The Player faces the first consequential response.' }
    ]
  });
  const opening = compileNarratorPromptEnvelope(brief).narrativeGuidance.opening;
  assert.deepEqual(opening.requiredBeats.map(beat => beat.id), ['event-1', 'event-2', 'event-3']);
  assert.match(`${opening.sourceContract.guidance} ${opening.sourceContract.instruction}`, /fully develop/i);
  assert.match(opening.stop, /second crisis/i);
});

test('opening player identity and capability anchor scene without invented motive or decision', () => {
  const brief = makeBrief({
    scene: { mode: 'opening' },
    playerIdentityContract: {
      player: { name: 'Rin', archetypeName: 'Courier', background: 'Raised on river routes.', capabilities: ['Can read tide marks.'] },
      instruction: 'Use identity, background, and capability as the sensory/spatial/relational anchor.'
    },
    openingSourceContract: {
      purpose: 'Ground the Player in the supplied place.',
      sourceGuidance: 'Use the Player as an anchor while preserving agency.',
      requiredBeats: [],
      stopIntent: 'Stop before a major Player decision.'
    }
  });
  const envelope = compileNarratorPromptEnvelope(brief);
  const payload = JSON.stringify(envelope.narrativeGuidance.opening);
  assert.match(payload, /sensory access|current space|how others face/i);
  assert.match(payload, /motive|emotional conclusion|major decision/i);
  assert.match(envelope.authorityBoundary.playerAgency, /personal history|major/i);
});

test('opening composition contract covers causal scene rhythm and restraint', () => {
  const composition = compileNarratorPromptEnvelope(makeBrief({ scene: { mode: 'opening' } }))
    .narrativeGuidance.opening.composition.join(' ');
  for (const phrase of [
    /scene, not a synopsis/i, /causal progression|sequential/i, /planning|field-by-field/i,
    /varied rhythm|natural/i, /environment.*active|causally active/i, /dialogue.*action/i,
    /exposition.*restraint|withhold.*exposition|lore.*dump/i, /develop.*sufficiently|sufficient.*develop/i
  ]) assert.match(composition, phrase);
});

test('directed opening phases reach Narrator with a soft natural readable-block contract', () => {
  const brief = makeBrief({
    scene: { mode: 'opening' },
    openingPlan: {
      mode: 'directed', sourcePurpose: 'Develop the opening.', cast: { sceneParticipants: [], mentionedOnly: [], backgroundGroups: [] },
      scenePhases: ['grounding', 'interaction', 'pressure', 'handoff'].map(id => ({ id: `phase:${id}`, purpose: id })),
      handoff: {}, constraints: {}, guidance: {}
    }
  });
  const opening = compileNarratorPromptEnvelope(brief).narrativeGuidance.opening.directedPlan;
  assert.deepEqual(opening.scenePhases.map(phase => phase.id), ['phase:grounding', 'phase:interaction', 'phase:pressure', 'phase:handoff']);
  assert.match(opening.instruction, /multiple natural narration and dialogue blocks/i);
  assert.match(opening.instruction, /need not map one-to-one|do not add filler/i);
});

test('ordinary Narrator prompts do not inherit opening-only world guidance', () => {
  const openingOnly = 'OPENING-ONLY-WORLD-TASK-SENTINEL';
  const envelope = compileNarratorPromptEnvelope(makeBrief({
    aiTask: task({ custom: 'Ordinary world writing policy.' }, 'generateStory'),
    worldInstructions: { opening: openingOnly },
    scene: { mode: 'ordinary' }
  }));
  assert.doesNotMatch(JSON.stringify(envelope), new RegExp(openingOnly));
});

test('Larion First Blood preserves the world opening task, resolved cast/location, and generic precedence contract', () => {
  const worldTask = '## Framing Language\n- ALWAYS begin with: NARRATOR: Long ago, in the world of LARION, [present tense beginning of story]\n\n## Scene Establishment\n- Ground the player in the supplied place and show only immediately relevant people and actions.';
  const sourceGuidance = 'Set the scene on the road approaching Millbrook at dusk. Tarain Rethford accompanies the Initiate. At the Village Common, an accused young man is held by an angry crowd beside a dead woman; Tarain identifies the real supernatural threat and leaves the case response to the Initiate.';
  const brief = makeDirectedLarionBrief({
    storyStartName: 'First Blood',
    sourceGuidance,
    worldTask,
    locationFrame: {
      locationId: 'location:millbrook',
      areaId: 'area:village-common',
      locationName: 'Millbrook',
      areaName: 'Village Common',
      details: ['Torchlight flickers at the gates.', 'An angry crowd fills the common.']
    },
    participants: [{ ref: 'npc:tarain', name: 'Tarain Rethford', role: 'mentor and blood mage' }]
  });
  brief.worldInstructions.narratorStyle = worldTask;
  const envelope = compileNarratorPromptEnvelope(brief);
  const opening = envelope.narrativeGuidance.opening;
  assert.equal(envelope.task.taskName, 'generateInitialStart');
  assert.equal(envelope.task.policy.custom, worldTask);
  assert.match(JSON.stringify(envelope), /Long ago, in the world of LARION/);
  assert.match(JSON.stringify(opening), /Tarain Rethford/);
  assert.match(JSON.stringify(opening.directedPlan.locationFrame), /Millbrook|Village Common/);
  assert.match(JSON.stringify(opening.directedPlan.specificityPrecedence), /Specific Story Start opening requirements override general world generateInitialStart guidance/i);
  assert.match(opening.directedPlan.runtimeOverlay, /already resolved/i);
  assert.doesNotMatch(JSON.stringify(envelope.task), /generateStory/);
});

test('Larion Return of the Dragon Queen preserves Story Start crawl precedence without adding a Larion branch', () => {
  const worldTask = 'ALWAYS begin with the general Larion framing language when the specific Story Start permits it.';
  const crawl = 'Begin with this crawl rendered VERBATIM: NARRATOR: Long ago, the great battles of Larion\'s Age of Heroes ended in peace. Do NOT prefix the scene with "Long ago, in the world of Larion"; the crawl serves that role. After the crawl, transition with "Meanwhile, in the Watchtower of Ardan\'s Watch..." and end with Rennick about to continue the briefing.';
  const brief = makeDirectedLarionBrief({
    storyStartName: 'Return of the Dragon Queen',
    sourceGuidance: crawl,
    worldTask,
    locationFrame: {
      locationId: 'location:ardan-watch',
      areaId: 'area:league-hall',
      locationName: "Ardan's Watch",
      areaName: 'Watchtower - League Hall',
      details: ['Damp cloaks crowd the briefing room.', 'Smoke rises beyond the high windows.']
    },
    participants: [
      { ref: 'npc:rennick', name: 'Captain Rennick Vale', role: 'League captain' },
      { ref: 'npc:alayne', name: 'Alayne Na-Belemial', role: 'watchful adventurer' }
    ]
  });
  const envelope = compileNarratorPromptEnvelope(brief);
  const opening = envelope.narrativeGuidance.opening;
  const serialized = JSON.stringify(envelope);
  assert.equal(envelope.task.taskName, 'generateInitialStart');
  assert.match(serialized, /Do NOT prefix the scene with/);
  assert.match(opening.directedPlan.sourceGuidance, /rendered VERBATIM/);
  assert.match(JSON.stringify(opening.directedPlan.specificityPrecedence), /specific Story Start opening requirements override/i);
  assert.doesNotMatch(opening.directedPlan.runtimeOverlay, /Long ago, in the world of Larion/i);
  assert.doesNotMatch(compilerSource, /Long ago, in the world of LARION|official-world-larion|Do NOT prefix the scene/i);
});

test('opening with empty authority exposes proposals without Narrative Scene authority', () => {
  const envelope = compileNarratorPromptEnvelope(makeBrief({
    scene: { mode: 'opening' },
    openingFallback: { storyStartDescription: 'A threshold waits in rain.' },
    narratorActors: [],
    scenePolicy: { playerId: 'player', currentCharacterIds: [], allowedEnterCharacterIds: [], allowedLeaveCharacterIds: [] }
  }));
  assert.ok(envelope.outputSpec.actorProposals);
  assert.equal(Object.hasOwn(envelope.outputSpec, 'sceneChanges'), false);
  assert.equal(Object.hasOwn(envelope.outputSpec, 'afterScene'), false);
});

test('opening does not project future quest or hidden arc fields outside the Story Start premise', () => {
  const envelope = compileNarratorPromptEnvelope(makeBrief({
    scene: { mode: 'opening' },
    openingFallback: { storyStartDescription: 'Rain gathers at the gate while the watch changes.' },
    firstQuest: { title: 'FUTURE_QUEST_MARKER', secret: 'HIDDEN_ARC_MARKER' },
    futureArc: 'LATER_EVENT_MARKER',
    scenePolicy: { playerId: 'player', currentCharacterIds: [], allowedEnterCharacterIds: [], allowedLeaveCharacterIds: [] }
  }));
  const serialized = JSON.stringify(envelope);
  assert.doesNotMatch(serialized, /FUTURE_QUEST_MARKER|HIDDEN_ARC_MARKER|LATER_EVENT_MARKER/u);
  assert.equal(envelope.narrativeGuidance.opening.premise, 'Rain gathers at the gate while the watch changes.');
});

test('forbidden outcome projection keeps canonical consequence categories and drops scene prose', () => {
  const envelope = compileNarratorPromptEnvelope(makeBrief({
    fixedResolution: {
      forbiddenNarrativeClaims: ['NPC answers with a refusal.', 'damage']
    },
    actionPerformanceContext: {
      authorityBoundary: { forbiddenAuthoritativeOutcomes: ['The guard hesitates.', 'resource change'] }
    }
  }));
  assert.deepEqual(envelope.resolvedResult.forbidden, [
    'damage',
    'resource/status/inventory/equipment change'
  ]);
  assert.equal(JSON.stringify(envelope).includes('NPC answers'), false);
  assert.equal(JSON.stringify(envelope).includes('guard hesitates'), false);
});

test('final Narrator envelope carries confirmed combat facts without replacing the resolved result', () => {
  const envelope = compileNarratorPromptEnvelope(makeBrief({
    scene: { mode: 'combat' },
    combat: {
      attacker: { id: 'player', name: 'Rin' },
      target: { id: 'actor:guard', name: 'Gate Guard' },
      check: { outcome: 'critical-success' },
      appliedDamage: 12,
      healthTransition: { resourceId: 'health:guard', before: 40, after: 28, max: 40 },
      enteredDying: false,
      recoveredFromDying: false,
      formalDeath: false
    },
    fixedResolution: {
      semantics: { execution: 'resolved', handling: 'checked', outcome: 'critical-success' },
      checks: [{ checkId: 'check:attack', kind: 'attack', outcome: 'critical-success' }]
    }
  }));
  assert.deepEqual(envelope.resolvedResult.combat, {
    attacker: { ref: 'player', name: 'Rin' },
    target: { ref: 'actor:guard', name: 'Gate Guard' },
    checkOutcome: 'critical-success',
    harmOccurred: true,
    targetState: 'alive',
    enteredDying: false,
    recoveredFromDying: false,
    formalDeath: false
  });
  assert.equal(envelope.resolvedResult.checks[0].outcome, 'critical-success');
});

test('final provider messages preserve every ordered combat result and localized participant ref', () => {
  const combatResults = [1, 2, 3, 4].map(index => ({
    attemptId: `turn:combat:attempt:${index}`,
    checkId: `check:combat:${index}`,
    attacker: { ref: index === 1 ? 'actor@1' : 'actor@2', name: index === 1 ? 'Rin' : 'Twin' },
    target: { ref: index % 2 ? 'actor@3' : 'actor@4', name: 'Twin' },
    outcome: index === 4 ? 'failure' : 'success',
    approvedDamage: index === 4 ? 0 : index,
    appliedDamage: index === 4 ? 0 : index,
    health: index === 4 ? null : { before: 20 - index, after: 19 - index, max: 20 },
    enteredDying: false,
    recoveredFromDying: false,
    formalDeath: false
  }));
  const brief = makeBrief({
    scene: { mode: 'combat' },
    combat: { combatResults },
    fixedResolution: {
      semantics: { execution: 'resolved', handling: 'checked', outcome: 'success' },
      checks: combatResults.map(result => ({ checkId: result.checkId, kind: 'attack', outcome: result.outcome }))
    }
  });
  const compiled = compileNarratorPromptEnvelope(brief);
  assert.equal(compiled.resolvedResult.combat.combatResults.length, 4);
  assert.deepEqual(compiled.resolvedResult.combat.combatResults.map(result => result.checkId), combatResults.map(result => result.checkId));
  assert.deepEqual(compiled.resolvedResult.combat.combatResults[3], {
    attemptId: 'turn:combat:attempt:4',
    checkId: 'check:combat:4',
    attacker: { ref: 'actor@2', name: 'Twin' },
    target: { ref: 'actor@4', name: 'Twin' },
    outcome: 'failure',
    harmOccurred: false,
    targetState: 'alive',
    enteredDying: false,
    recoveredFromDying: false,
    formalDeath: false
  });
  const finalEnvelope = JSON.parse(buildMessages(messageScenario(brief))[1].content);
  assert.equal(finalEnvelope.resolvedResult.combat.combatResults.length, 4);
  assert.equal(finalEnvelope.resolvedResult.combat.combatResults.every(result => (
    result.attemptId && result.checkId && result.attacker?.ref?.startsWith('actor@') && result.target?.ref?.startsWith('actor@')
  )), true);
  assert.equal(JSON.stringify(finalEnvelope.resolvedResult.combat.combatResults).includes('actor:stable'), false);
});

test('Narrator provider projection isolates mechanical resource numbers while preserving qualitative combat and diegetic item quantities', () => {
  const brief = makeBrief({
    scene: { mode: 'combat' },
    rulesContext: {
      player: {
        resources: [{ id: 'health:player', name: 'Health', current: 84, max: 99 }]
      }
    },
    authoritativeChangesSinceLastNarrative: {
      changes: [{
        kind: 'resource.adjust',
        actorRef: 'player',
        actorName: 'Rin',
        resourceId: 'health:player',
        resourceName: 'Health',
        delta: -15,
        current: 84,
        max: 99
      }],
      instruction: 'Bridge relevant visible changes naturally.'
    },
    combat: {
      attacker: { id: 'player', name: 'Rin' },
      target: { id: 'player', name: 'Rin' },
      check: { outcome: 'critical-success' },
      approvedDamage: 15,
      appliedDamage: 15,
      healthTransition: { resourceId: 'health:player', before: 99, after: 84, max: 99 },
      enteredDying: false,
      recoveredFromDying: false,
      formalDeath: false
    },
    fixedResolution: {
      semantics: { execution: 'resolved', handling: 'checked', outcome: 'critical-success' },
      approvedOps: [
        { opId: 'op:damage', kind: 'combat.damage', actorRef: 'player', targetRef: 'player', resourceId: 'health:player', amount: 15 },
        { opId: 'op:periodic', kind: 'resource.adjust', actorRef: 'player', resourceId: 'health:player', resourceName: 'Health', delta: -5, appliedDirection: 'loss', reason: 'Apply persisted periodic effect' },
        { opId: 'op:coins', kind: 'inventory.adjust', actorRef: 'player', itemRef: 'stack:coins', amount: 4 }
      ]
    }
  });
  const envelope = compileNarratorPromptEnvelope(brief);
  assert.deepEqual(envelope.before.player.resources, [{ id: 'health:player', name: 'Health' }]);
  assert.equal(envelope.before.committedChanges.changes[0].delta, undefined);
  assert.equal(envelope.before.committedChanges.changes[0].current, undefined);
  assert.equal(envelope.before.committedChanges.changes[0].max, undefined);
  assert.equal(envelope.before.committedChanges.changes[0].direction, undefined);
  assert.deepEqual(envelope.resolvedResult.combat, {
    attacker: { ref: 'player', name: 'Rin' },
    target: { ref: 'player', name: 'Rin' },
    checkOutcome: 'critical-success',
    harmOccurred: true,
    targetState: 'alive',
    enteredDying: false,
    recoveredFromDying: false,
    formalDeath: false
  });
  assert.equal(envelope.resolvedResult.approvedConsequences.find(op => op.kind === 'combat.damage').amount, undefined);
  const periodic = envelope.resolvedResult.approvedConsequences.find(op => op.kind === 'resource.adjust');
  assert.equal(periodic.direction, 'loss');
  assert.equal(periodic.delta, undefined);
  assert.equal(periodic.amount, undefined);
  assert.equal(envelope.resolvedResult.approvedConsequences.find(op => op.kind === 'inventory.adjust').amount, 4);
  const payload = JSON.stringify(buildMessages(messageScenario(brief)));
  assert.doesNotMatch(payload, /approvedDamage|appliedDamage|healthTransition/);
  assert.doesNotMatch(payload, /"before":99|"after":84|"max":99/);
  assert.doesNotMatch(payload, /"kind":"combat\.damage"[^}]*"amount":15/);
});

test('ordinary world Task content over 20k characters remains intact and is not truncated', () => {
  const tail = 'WORLD_TASK_TAIL_KEEP_ME';
  const longTask = `${'x'.repeat(22000)}${tail}`;
  const envelope = compileNarratorPromptEnvelope(makeBrief({
    aiTask: task({ custom: longTask }),
    scene: { mode: 'ordinary' },
    targetCharacters: '700–1100 Unicode characters as flexible guidance',
    softValidation: {
      narrativeUnitsRange: { minimum: 6, maximum: 9 },
      narrativeUnitsGuidance: 'Aim for roughly 6–9 narrative units.'
    }
  }));
  assert.equal(envelope.task.policy.custom, longTask);
  assert.match(JSON.stringify(envelope), new RegExp(tail));
  assert.deepEqual(envelope.outputSpec.presentationTarget, {
    targetCharacters: '700–1100 Unicode characters',
    targetNarrativeUnits: '6–9 visible reading units',
    instruction: 'Complete a natural scene; exact counting is secondary.'
  });
});

test('player speech envelope preserves source text while projecting faithful meaning into the output language', () => {
  const sourceText = '有谁亲眼看到这个男孩杀人了吗';
  const envelope = compileNarratorPromptEnvelope(makeBrief({
    playerAction: sourceText,
    languageContext: { outputLanguage: 'en', narrativeLanguage: 'en', literalPreserve: [] },
    actionPerformanceContext: {
      playerUtterance: { text: sourceText, speakerId: 'player' }
    }
  }));

  assert.equal(envelope.playerIntent.raw, sourceText);
  assert.deepEqual(envelope.playerIntent.speech, {
    sourceText,
    speakerRef: 'player',
    renderPolicy: 'faithful-meaning-in-output-language'
  });
  assert.equal(Object.hasOwn(envelope.playerIntent.speech, 'exact'), false);
  assert.equal(envelope.narrativeGuidance.language, 'en');
  assert.deepEqual(envelope.narrativeGuidance.literalPreserve, []);

  const literal = compileNarratorPromptEnvelope(makeBrief({
    languageContext: { outputLanguage: 'en', narrativeLanguage: 'en', literalPreserve: ['Ad astra'] },
    actionPerformanceContext: {
      playerUtterance: { text: sourceText, speakerId: 'player' }
    }
  }));
  assert.deepEqual(literal.narrativeGuidance.literalPreserve, ['Ad astra']);
});

function collectKeys(value, output = []) {
  if (Array.isArray(value)) {
    value.forEach(item => collectKeys(item, output));
    return output;
  }
  if (!value || typeof value !== 'object') return output;
  Object.entries(value).forEach(([key, child]) => {
    output.push(key);
    collectKeys(child, output);
  });
  return output;
}

for (const fixture of fixtures) {
  test(`narrative prompt compiler keeps ${fixture.name} within the compact contract`, () => {
    const scenario = messageScenario(fixture.brief);
    const envelope = compileNarratorPromptEnvelope(scenario, { systemPrompt: SYSTEM_PROMPT });
    const diagnostics = measureNarratorPromptEnvelope(envelope, SYSTEM_PROMPT);
    const legacyDiagnostics = legacyPromptDiagnostics(scenario);
    const legacyCharacters = legacyDiagnostics.userCharacters;
    const messages = buildMessages(scenario);
    const prettyEnvelope = JSON.stringify(envelope, null, 2);
    const prettyEnvelopeCharacters = Array.from(prettyEnvelope).length;
    const compiledCharacters = prettyEnvelopeCharacters;

    assert.deepEqual(Object.keys(envelope), [
      'task', 'before', 'playerIntent', 'resolvedResult', 'after', 'softContinuity',
      'narrativeGuidance', 'authorityBoundary', 'outputSpec'
    ]);
    assert.equal(Object.prototype.propertyIsEnumerable.call(envelope, 'diagnostics'), false);
    assert.deepEqual(diagnostics.selectedTaskModules, fixture.selected);
    assert.deepEqual(diagnostics.omittedTaskModules, fixture.omitted);
    assert.deepEqual(diagnostics.retainedUnknownTaskModules, fixture.retainedUnknown);
    assert.equal(envelope.task.policy.sourceRef, undefined);
    assert.equal(envelope.task.policy.sourceHash, undefined);
    assert.equal(envelope.task.policy.validationStatus, undefined);
    assert.equal(envelope.task.policy.id, undefined);

    const keys = collectKeys(envelope);
    for (const metadataKey of ['registry', 'sourceRef', 'sourceRefs', 'sourceHash', 'hash', 'validationStatus', 'schemaVersion']) {
      assert.equal(keys.includes(metadataKey), false, `${fixture.name} leaked ${metadataKey}`);
    }
    assert.equal(JSON.stringify(envelope).includes('registry:fixture-only'), false);
    assert.equal(JSON.stringify(envelope).includes('source-hash:fixture-only'), false);
    assert.equal(JSON.stringify(envelope).includes('source-hash:fixture'), false);

    const continuityKeys = Object.keys(envelope).filter(key => /continuity/iu.test(key));
    assert.deepEqual(continuityKeys, ['softContinuity']);
    assert.equal(envelope.softContinuity?.tail || null, fixture.brief.movementContext?.softContinuity?.lastRelevantSceneTail || fixture.brief.softNarrativeContinuity?.lastRelevantSceneTail || null);

    for (const key of ['internalBriefCharacters', 'envelopeCharacters', 'systemCharacters', 'userCharacters', 'totalSerializedCharacters', 'estimatedInputTokens', 'dedupedCharacters', 'budgetExceeded']) {
      assert.equal(typeof diagnostics[key], 'number', `${fixture.name} diagnostics.${key} must be numeric`);
    }
    for (const value of Object.values(diagnostics.components)) assert.equal(typeof value, 'number');
    assert.equal(diagnostics.internalBriefCharacters, legacyDiagnostics.internalBriefCharacters);
    assert.equal(diagnostics.systemCharacters, legacyDiagnostics.systemCharacters);
    assert.equal(diagnostics.budgetExceeded, 0, `${fixture.name} exceeded ${JSON.stringify(diagnostics.budgetExceededComponents)}`);
    assert.ok(diagnostics.systemCharacters <= DEFAULT_BUDGETS.system);
    assert.ok(diagnostics.components.task <= DEFAULT_BUDGETS.task);
    assert.ok(diagnostics.components.continuity <= DEFAULT_BUDGETS.continuity);
    assert.ok(diagnostics.components.actors <= DEFAULT_BUDGETS.actors);
    assert.ok(diagnostics.components.resolvedResult <= DEFAULT_BUDGETS.action);
    assert.ok(diagnostics.components.outputSpec <= DEFAULT_BUDGETS.outputSpec);
    assert.equal(diagnostics.userCharacters, compiledCharacters);
    assert.equal(diagnostics.totalSerializedCharacters, diagnostics.systemCharacters + diagnostics.userCharacters);
    assert.equal(diagnostics.envelopeCharacters, prettyEnvelopeCharacters);
    assert.equal(diagnostics.userCharacters, prettyEnvelopeCharacters);
    assert.equal(messages[1].content, prettyEnvelope);
    assert.equal(diagnostics.envelopeCharacters, Array.from(messages[1].content).length);
    assert.equal(diagnostics.userCharacters, Array.from(messages[1].content).length);
    assert.ok(diagnostics.userCharacters < legacyDiagnostics.userCharacters);
    assert.ok(diagnostics.totalSerializedCharacters < legacyDiagnostics.totalSerializedCharacters);
    assert.ok(compiledCharacters < legacyCharacters, `${fixture.name} did not reduce prompt size (${compiledCharacters} >= ${legacyCharacters})`);
    const reduction = 1 - (compiledCharacters / legacyCharacters);
    assert.ok(reduction >= MIN_REDUCTION[fixture.name], `${fixture.name} reduction ${(reduction * 100).toFixed(1)}% is below ${(MIN_REDUCTION[fixture.name] * 100).toFixed(1)}% (${compiledCharacters}/${legacyCharacters})`);

    assert.ok(envelope.outputSpec);
    assert.equal(envelope.outputSpec.rules, undefined);
    assert.equal(envelope.outputSpec.allowedValues, undefined);
    assert.equal(envelope.outputSpec.shape, undefined);
    assert.deepEqual(Object.keys(envelope.outputSpec).slice(0, 4), ['format', 'blocks', 'actorRefs', 'evidence']);
    assert.equal(envelope.outputSpec.format, 'Return exactly one JSON object.');
    assert.deepEqual(Object.keys(envelope.outputSpec.blocks), ['narration', 'dialogue']);

    if (fixture.name === 'combat-fixed-result') {
      assert.ok(envelope.resolvedResult);
       assert.deepEqual(Object.keys(envelope.resolvedResult), ['ruling', 'outcome', 'checks', 'approvedConsequences', 'forbidden', 'method', 'bindings']);
      assert.equal(envelope.resolvedResult.outcome.outcome, 'failure');
      assert.equal(envelope.resolvedResult.checks[0].id, 'check:gate');
      assert.equal(envelope.resolvedResult.approvedConsequences[0].opId, 'op:stagger');
       assert.deepEqual(envelope.resolvedResult.forbidden, ['other permanent state change']);
      assert.equal(envelope.approvedPlan, undefined);
      assert.equal(envelope.fixedResolution, undefined);
    }
  });
}

test('ordinary production messages require independent individual proposals and preserve incidental exceptions', () => {
  const brief = makeBrief({
    scene: { mode: 'ordinary' },
    playerAction: 'Watch the boarders.',
    scenePolicy: { playerId: 'player', currentCharacterIds: ['player'], allowedEnterCharacterIds: [], allowedLeaveCharacterIds: [] }
  });
  const messages = buildMessages(messageScenario(brief));
  const envelope = JSON.parse(messages.find(message => message.role === 'user').content);
  const policy = envelope.authorityBoundary.dynamicActorProposal;
  assert.match(policy, /actorProposals is required for unbound individuals/i);
  assert.match(policy, /attacking.*blocking.*receiving consequences/i);
  assert.match(policy, /rules resolution.*separate targeting\/addressing.*continuity across Turns/i);
  assert.match(policy, /one proposal per person/i);
  assert.match(policy, /same-label individuals need distinct refs/i);
  assert.match(policy, /proper names optional.*stable role\/descriptor labels valid/i);
  assert.match(policy, /incidental speech\/presence without independent state stay prose-only/i);
  assert.match(policy, /crowds.*background groups.*passive passersby/i);
  assert.match(policy, /supplied actor@N.*do not re-propose/i);
  assert.equal(envelope.outputSpec.actorProposals[0].participantKind, 'individual');
  assert.equal(envelope.outputSpec.actorProposals[0].sceneParticipant, true);
  for (const field of ['characterActions', 'afterScene', 'sceneChanges']) {
    assert.equal(Object.hasOwn(envelope.outputSpec, field), false);
    assert.equal(Object.hasOwn(envelope.outputSpec.blocks.narration, field), false);
  }
});

test('formal Narrator messages preserve bounded trigger guidance once across ordinary, opening and regeneration', () => {
  const marker = 'trigger-guidance-unique-provider-marker';
  for (const mode of ['ordinary', 'opening', 'regeneration']) {
    const brief = makeBrief({
      triggerGuidance: [marker, ...Array.from({ length: 15 }, () => 'x'.repeat(1100))],
      ...(mode === 'opening' ? { scene: { mode: 'opening' } } : {})
    });
    const messages = buildMessages(brief, mode === 'regeneration' ? { kind: 'narrative-regeneration' } : {});
    const envelope = JSON.parse(messages[1].content);
    assert.equal(envelope.narrativeGuidance.trigger[0], marker);
    assert.equal(envelope.narrativeGuidance.trigger.length, 12);
    assert.ok(envelope.narrativeGuidance.trigger.slice(1).every(value => value === '…' + 'x'.repeat(900)));
    assert.equal(messages.map(message => message.content).join('\n').split(marker).length - 1, 1);
  }
});
