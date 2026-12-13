import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const facade = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');
const promptCompiler = require('../src/runtime/narrative-prompt-compiler.js');

const NOW = '2026-08-07T10:00:00.000Z';

function actorTemplate({ id, name, role }) {
  return {
    id,
    entityId: id,
    templateId: id,
    name,
    role,
    summary: `${name} is a current-scene participant.`,
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [],
    statuses: [],
    relationships: {},
    knowledge: []
  };
}

function actorInstance(template, { instanceId, locationId = 'location:current', areaId = 'area:current' } = {}) {
  const { id: _id, entityId: _entityId, ...instanceTemplate } = template;
  return {
    ...instanceTemplate,
    instanceId,
    presence: 'present',
    locationId,
    areaId,
    hardFacts: [],
    data: {}
  };
}

function fixture({ withPassenger = false, withSceneActors = false } = {}) {
  const passenger = actorTemplate({ id: 'npc:passenger', name: 'Friendly Passenger', role: 'traveller' });
  const lookout = actorTemplate({ id: 'npc:lookout', name: 'Lookout', role: 'watcher' });
  const raider = actorTemplate({ id: 'npc:raider', name: 'Raider', role: 'boarder' });
  const sceneActors = withSceneActors
    ? [actorTemplate({ id: 'npc:alpha', name: 'Actor A', role: 'speaker' }), actorTemplate({ id: 'npc:beta', name: 'Actor B', role: 'silent companion' })]
    : [passenger];
  const passengerInstance = actorInstance(passenger, { instanceId: 'actor:passenger' });
  const alpha = actorInstance(sceneActors[0], { instanceId: 'actor:alpha' });
  const beta = actorInstance(sceneActors[1] || sceneActors[0], { instanceId: 'actor:beta' });
  const actors = withPassenger ? [passengerInstance] : (withSceneActors ? [alpha, beta] : []);
  const sceneIds = actors.map(actor => actor.instanceId);
  const session = facade.createSessionV2({
    sessionId: 'session:turn-zero-fixture',
    timestamp: NOW,
    revision: 0,
    worldRef: { id: 'world:fixture', title: 'Fixture World', version: '1', hash: 'fixture-hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player:canonical',
      name: 'Player Character',
      archetypeId: 'archetype:traveller',
      archetypeName: 'Traveller',
      hardFacts: [],
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      traits: [],
      attributes: [],
      resources: [{ id: 'player-health', name: 'Health', resourceRole: 'health', current: 10, min: 0, max: 10 }],
      statuses: [],
      skills: [],
      abilities: [],
      inventory: []
    },
    actorInstances: actors,
    locationState: {
      currentLocationId: 'location:current',
      currentAreaId: 'area:current',
      visitedAreaIds: ['area:current'],
      discoveredAreaIds: ['area:current'],
      discoveredLocationIds: ['location:current'],
      sessionAreaOverlays: { 'area:current': { name: 'Current Space', locationName: 'Current Location', summary: 'A bounded opening space.', exits: [] } }
    },
    scene: { areaId: 'area:current', actorInstanceIds: sceneIds, actorInteractionModes: Object.fromEntries(sceneIds.map(id => [id, 'present'])), unresolvedEventIds: [] },
    quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] },
    transactions: { lastTransactionId: null, appliedOpIds: [], auditRecords: [] },
    migration: { fromVersion: null, warnings: [], conflicts: [] }
  });
  const context = {
    world: {
      id: 'world:fixture',
      title: 'Fixture World',
      worldVersion: '1',
      sourceHash: 'fixture-hash',
      resourceSettings: { vitality: { name: 'Vitality', isHealth: true, initialValue: 11, maxValue: 17 } }
    },
    storyStart: {
      id: 'story-start:fixture',
      name: 'Current Arrival',
      description: 'The current space settles around the player.',
      locations: [{
        id: 'location:current',
        name: 'Current Location',
        areaId: 'area:current',
        areaName: 'Current Space',
        areas: [{
          id: 'area:current',
          name: 'Current Space',
          summary: 'A bounded opening space.',
          exits: [],
          sceneCharacters: sceneActors
        }]
      }],
      ...(withPassenger ? {
        participants: [{ actorTemplateId: passenger.id, presence: 'required', entryMode: 'already-present', sourceRefs: ['fixture:passenger'] }],
        openingCharacters: [passenger]
      } : {})
    }
  };
  return { session, context, passengerInstance };
}

function requiredOpeningParticipant(actorTemplateId, sourceRef) {
  return {
    actorTemplateId,
    presence: 'required',
    entryMode: 'already-present',
    sourceRefs: [sourceRef]
  };
}

function openingRequirement(ref, name, sourceRef, extra = {}) {
  return { ref, name, sourceRefs: [sourceRef], ...extra };
}

function hardIndividualFixture() {
  const base = fixture();
  const king = actorTemplate({ id: 'npc:king', name: 'King', role: 'sovereign' });
  king.sourceRefs = ['fixture:king'];
  base.context.storyStart.participants = [requiredOpeningParticipant(king.id, 'fixture:king')];
  base.context.storyStart.beats = [{ id: 'beat:king', kind: 'event', actorTemplateId: king.id, meaning: 'The King is present at the opening.' }];
  base.context.storyStart.locations[0].areas[0].sceneCharacters = [king];
  return { ...base, king };
}

function classifiedOpeningFixture() {
  const base = fixture();
  const king = actorTemplate({ id: 'npc:king', name: 'King', role: 'sovereign' });
  const queen = actorTemplate({ id: 'npc:queen', name: 'Queen', role: 'sovereign' });
  const market = actorTemplate({ id: 'group:market', name: 'Market crowd', role: 'background population' });
  const mentioned = actorTemplate({ id: 'npc:mentioned', name: 'Mentioned captain', role: 'offstage captain' });
  const characters = [king, queen, market, mentioned];
  base.context.storyStart.participants = [
    requiredOpeningParticipant(king.id, 'fixture:king'),
    requiredOpeningParticipant(queen.id, 'fixture:queen')
  ];
  base.context.storyStart.backgroundGroups = [openingRequirement(market.id, market.name, 'fixture:market', { role: market.role })];
  base.context.storyStart.mentionedOnly = [openingRequirement(mentioned.id, mentioned.name, 'fixture:mentioned', { role: mentioned.role })];
  base.context.storyStart.beats = [
    { id: 'beat:king', kind: 'event', actorTemplateId: king.id, meaning: 'The King stands at the center of the opening.' },
    { id: 'beat:queen', kind: 'event', actorTemplateId: queen.id, meaning: 'The Queen watches the gathering.' },
    { id: 'beat:market', kind: 'event', meaning: 'The market group remains a background presence.' },
    { id: 'beat:mentioned', kind: 'event', meaning: 'The absent captain is mentioned in passing.' }
  ];
  base.context.storyStart.locations[0].areas[0].sceneCharacters = characters;
  return { ...base, king, queen, market, mentioned };
}

function optionalGeneratedParticipants(count) {
  return Array.from({ length: count }, (_, index) => ({
    ref: `planned:optional-${index + 1}`,
    bindingKind: 'generated',
    name: `Optional ${index + 1}`,
    role: 'opening witness',
    participantKind: 'individual'
  }));
}

function openingDraft(transaction, { actorProposals = [], blocks, afterScene = [] } = {}) {
  const defaultBlocks = [{ id: 'block:opening', type: 'narration', text: 'The opening scene takes shape.', characterActions: [] }];
  const usedBlocks = blocks || defaultBlocks;
  return {
    turnPlan: { id: transaction.id },
    renderedText: usedBlocks.map(block => block.text).join('\n\n'),
    draft: {
      blocks: usedBlocks,
      ...(actorProposals.length ? { actorProposals: actorProposals.map(proposal => ({ participantKind: 'individual', ...proposal })) } : {}),
      ...(afterScene.length ? { afterScene } : {}),
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, usedBlocks.map(block => block.id)]))
    }
  };
}

function narrativeOnlyAssessment() {
  return {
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
    reason: 'The fixture action has no locally authorized state change.'
  };
}

function ordinaryOptions(action, now) {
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
      reason: 'Fixture free action.'
    }
  };
}

test('Turn 0 materializes a formal Lookout and actionable First Raider while preserving an existing Friendly Passenger', () => {
  const { session, context, passengerInstance } = fixture({ withPassenger: true });
  const transaction = gm.beginTurnV2(session, { opening: true, now: NOW }, facade, context);
  const playerRef = transaction.narratorActorRefs['player:canonical'];
  assert.match(playerRef, /^actor@\d+$/u);
  assert.equal(transaction.plan.scenePolicy.playerId, playerRef);
  const playerNarratorActor = transaction.plan.narrativeBrief.narratorActors.find(actor => actor.id === playerRef);
  assert.equal(playerNarratorActor.name, 'Player Character');
  assert.equal(playerNarratorActor.authority, 'canonical-player');
  assert.equal(playerNarratorActor.interactionMode, 'present');

  const lookout = { ref: 'proposal:lookout', name: 'Lookout', role: 'watcher', sceneParticipant: true };
  const raider = { ref: 'proposal:raider', name: 'First Raider', role: 'boarder', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, openingDraft(transaction, {
    actorProposals: [lookout, raider],
    blocks: [
      { id: 'block:player', type: 'dialogue', speakerId: playerRef, text: 'Where are we?' },
      { id: 'block:lookout', type: 'dialogue', speakerId: lookout.ref, text: 'Keep low.' },
      { id: 'block:raider', type: 'narration', text: 'The First Raider steps into the current space.', characterActions: [{ characterId: raider.ref, kind: 'enter' }] }
    ],
    afterScene: [{ actorId: lookout.ref, interactionMode: 'present' }, { actorId: raider.ref, interactionMode: 'present' }]
  }), facade, session);

  const generated = staged.nextSession.actorInstances.filter(actor => actor.instanceId !== passengerInstance.instanceId);
  assert.equal(generated.length, 2);
  assert.equal(new Set(generated.map(actor => actor.instanceId)).size, 2);
  generated.forEach(actor => {
    assert.match(actor.instanceId, /^actor:generated:[0-9a-f]{16}$/u);
    assert.equal(actor.locationId, 'location:current');
    assert.equal(actor.areaId, 'area:current');
    assert.deepEqual(actor.resources, [{ id: 'vitality', name: 'Vitality', current: 11, max: 17, min: 0, resourceRole: 'health' }]);
    assert.ok(staged.nextSession.scene.actorInstanceIds.includes(actor.instanceId));
  });
  assert.ok(staged.nextSession.scene.actorInstanceIds.includes(passengerInstance.instanceId));
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks.find(block => block.id === 'block:lookout').speakerInstanceId,
    generated.find(actor => actor.name === 'Lookout').instanceId);
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks.find(block => block.id === 'block:player').speakerInstanceId, 'player:canonical');

  const forbiddenOpeningKinds = staged.appliedOps.map(op => op.kind).filter(kind => /attack|damage|quest\.accept|promise|relationship/i.test(kind));
  assert.deepEqual(forbiddenOpeningKinds, []);
});

test('Turn 0 protects one hard individual before sixteen valid optional generated individuals and stays within MAX_CAST', () => {
  const { session, context, king } = hardIndividualFixture();
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:00:30.000Z' }, facade, context);
  const optionals = optionalGeneratedParticipants(16);

  assert.equal(transaction.openingSourceCapsule.hardSource.actorCandidates.some(candidate => candidate.actorTemplateId === king.id), true);
  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: { sceneParticipants: optionals, mentionedOnly: [], backgroundGroups: [] },
    scenePhases: [{ id: 'phase:optional-cast', purpose: 'Develop the bounded opening situation.' }]
  }, session);

  const participants = transaction.openingPlan.cast.sceneParticipants;
  assert.equal(transaction.openingPlan.mode, 'directed');
  assert.equal(participants.length, 16);
  assert.equal(participants.some(participant => (
    participant.ref === king.id
      || participant.candidateRef === king.id
      || participant.name === king.name
      || participant.sourceRef === 'fixture:king'
  )), true, JSON.stringify(participants));
  assert.equal(participants.filter(participant => participant.name.startsWith('Optional ')).length, 15);
  assert.ok(participants.every(participant => participant.participantKind === 'individual'));
  assert.equal(transaction.pendingOpeningActorOps.length, 15);

  const staged = gm.stageTurnV2(transaction, openingDraft(transaction), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 16);
  assert.ok(staged.nextSession.actorInstances.some(actor => actor.name === king.name));
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.spawn').length, 16);
});

test('Turn 0 carries a late hard Story Start participant through event context and capsule priority', () => {
  const base = fixture();
  const required = actorTemplate({ id: 'npc:required-late', name: 'Late Required', role: 'required witness' });
  const optionals = Array.from({ length: 16 }, (_, index) => actorTemplate({
    id: `npc:optional-late-${index + 1}`,
    name: `Late Optional ${index + 1}`,
    role: 'optional witness'
  }));
  base.context.storyStart.participants = [
    ...optionals.map((actor, index) => ({
      actorTemplateId: actor.id,
      presence: 'optional',
      entryMode: 'already-present',
      sourceRefs: [`fixture:optional-late-${index + 1}`]
    })),
    requiredOpeningParticipant(required.id, 'fixture:required-late')
  ];
  base.context.storyStart.beats = [{
    id: 'beat:required-late',
    kind: 'event',
    actorTemplateId: required.id,
    meaning: 'The late required witness is present at the opening.'
  }];
  base.context.storyStart.locations[0].areas[0].sceneCharacters = [required, ...optionals];

  const { session, context } = base;
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:01:30.000Z' }, facade, context);
  assert.equal(transaction.sceneEventContext.participantRequirements.length, 17);
  assert.equal(transaction.sceneEventContext.participantRequirements.at(-1).actorTemplateId, required.id);

  const capsuleParticipants = transaction.openingSourceCapsule.hardSource.participants;
  assert.equal(capsuleParticipants.length, 16);
  assert.equal(capsuleParticipants[0].actorTemplateId, required.id);
  assert.deepEqual(capsuleParticipants.filter(participant => participant.presence === 'optional').map(participant => participant.actorTemplateId), optionals.slice(0, 15).map(actor => actor.id));

  const optionalCandidateRefs = optionals
    .map(actor => transaction.openingSourceCapsule.hardSource.actorCandidates.find(candidate => candidate.actorTemplateId === actor.id)?.ref)
    .filter(Boolean);
  assert.equal(optionalCandidateRefs.length, 16);
  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: {
      sceneParticipants: optionalCandidateRefs.map((ref, index) => ({
        ref,
        candidateRef: ref,
        bindingKind: 'candidate',
        name: `Late Optional ${index + 1}`,
        participantKind: 'individual'
      })),
      mentionedOnly: [],
      backgroundGroups: []
    },
    scenePhases: [{ id: 'phase:late-required', purpose: 'Develop the bounded late-required opening.' }]
  }, session);

  const plannedParticipants = transaction.openingPlan.cast.sceneParticipants;
  assert.equal(plannedParticipants.length, 16);
  assert.equal(plannedParticipants.some(participant => (
    participant.candidateRef === required.id
      || participant.ref === required.id
      || participant.sourceRef === 'fixture:required-late'
  )), true, JSON.stringify(plannedParticipants));
  assert.equal(plannedParticipants.filter(participant => participant.name.startsWith('Late Optional ')).length, 15);
  assert.deepEqual(plannedParticipants.filter(participant => participant.name.startsWith('Late Optional ')).map(participant => participant.name), optionals.slice(0, 15).map(actor => actor.name));
  assert.equal(transaction.pendingOpeningActorOps.length, 15);

  const staged = gm.stageTurnV2(transaction, openingDraft(transaction), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 16);
  assert.equal(staged.nextSession.actorInstances.some(actor => actor.name === required.name), true);
  assert.equal(staged.nextSession.actorInstances.filter(actor => actor.name.startsWith('Late Optional ')).length, 15);
});

test('distant undifferentiated raiders remain prose-only without a group Actor or quota', () => {
  const { session, context } = fixture();
  const transaction = gm.beginTurnV2(session, { opening: true, now: NOW }, facade, context);
  const staged = gm.stageTurnV2(transaction, openingDraft(transaction, {
    blocks: [{ id: 'block:scene', type: 'narration', text: 'Distant raiders remain silhouettes beyond the current space.', characterActions: [] }]
  }), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 0);
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, []);
  assert.equal(staged.appliedOps.some(op => op.kind === 'actor.spawn'), false);
  assert.equal(staged.nextSession.actorInstances.some(actor => /raider|group|quota/i.test(`${actor.name} ${actor.role} ${actor.templateId}`)), false);
});

test('an empty opening materializes one proposal through proposal evidence plus afterScene presence', () => {
  const { session, context } = fixture();
  context.storyStart.locations[0].areas[0].sceneCharacters = [];
  const transaction = gm.beginTurnV2(session, { opening: true, now: NOW }, facade, context);
  assert.deepEqual(transaction.plan.scenePolicy.currentCharacterIds, []);
  assert.deepEqual(transaction.plan.scenePolicy.allowedEnterCharacterIds, []);
  const proposal = { ref: 'proposal:visitor', name: 'Visitor', role: 'witness', sceneParticipant: true };
  const staged = gm.stageTurnV2(transaction, openingDraft(transaction, {
    actorProposals: [proposal],
    blocks: [{ id: 'block:visitor', type: 'narration', text: 'A Visitor waits in the current space.', characterActions: [] }],
    afterScene: [{ actorId: proposal.ref, interactionMode: 'present' }]
  }), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 1);
  const actor = staged.nextSession.actorInstances[0];
  assert.match(actor.instanceId, /^actor:generated:[0-9a-f]{16}$/u);
  assert.equal(actor.name, 'Visitor');
  assert.deepEqual(staged.nextSession.scene.actorInstanceIds, [actor.instanceId]);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.spawn').length, 1);
});

test('Turn 0 prompt carries a bounded canonical current Location and Area signature', () => {
  const { session, context } = fixture();
  context.storyStart.locations[0] = {
    id: 'location:current',
    name: 'Deepwater Hollow',
    summary: 'A vast underground cavern surrounds a black lake.',
    details: ['A waterfall drops from the unseen ceiling.', 'A counterweighted lift climbs the cavern wall.'],
    areas: [{
      id: 'area:current',
      name: 'Stone Landing',
      summary: 'Wet stone piers reach into the cavern lake.',
      details: ['Lift chains hum above the mooring posts.'],
      exits: [],
      sceneCharacters: []
    }]
  };
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:00:05.000Z' }, facade, context);
  const signature = transaction.plan.narrativeBrief.currentLocationSignature;
  assert.equal(signature.location.name, 'Deepwater Hollow');
  assert.equal(signature.area.name, 'Stone Landing');
  assert.ok(signature.details.length >= 2 && signature.details.length <= 4);
  const envelope = promptCompiler.compileNarratorPromptEnvelope(transaction.plan.narrativeBrief);
  assert.deepEqual(envelope.before.location.canonicalDetails, signature.details);
  assert.match(envelope.narrativeGuidance.opening.composition.join(' '), /Location\/Area.*2–4 canonical details/);
  assert.doesNotMatch(JSON.stringify(envelope.before.location), /future quest|historical prose/i);
});

test('firstQuestContext reaches the Turn 0 Opening guidance without creating a formal Quest offer', async () => {
  const { session, context } = fixture();
  const guidance = 'Investigate the Missing Villagers';
  context.storyStart.firstQuestContext = guidance;
  context.questTemplates = {
    'quest-template:missing-villagers': { title: guidance, steps: [{ id: 'step:one', title: 'Find a lead' }] }
  };
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:00:04.000Z' }, facade, context);
  assert.equal(transaction.sceneEventContext.openingGuidance.includes(guidance), true);
  assert.equal(transaction.openingSourceCapsule.narrativeSource.narratorGuidance.includes(guidance), true);
  assert.equal(transaction.resolution.approvedOps.some(op => op.kind === 'quest.create'), false);
  const smoke = await import('../scripts/ai-narrative-smoke.mjs');
  const directorEnvelope = smoke.buildMessages(transaction.openingSourceCapsule, { kind: 'opening-director' })[1].content;
  assert.match(directorEnvelope, new RegExp(guidance.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('silent existing Scene Actor B remains present when only Actor A speaks and acts without formal leave', () => {
  const { session, context } = fixture({ withSceneActors: true });
  const transaction = gm.beginTurnV2(session, ordinaryOptions('Listen to Actor A', '2026-08-07T10:01:00.000Z'), facade, context);
  const alphaRef = transaction.narratorActorRefs['actor:alpha'];
  assert.match(alphaRef, /^actor@\d+$/u);
  const staged = gm.stageTurnV2(transaction, {
    turnPlan: { id: transaction.id },
    renderedText: 'Actor A answers.',
    draft: {
      blocks: [
        { id: 'block:a', type: 'dialogue', speakerId: alphaRef, text: 'I am here.' },
        { id: 'block:a-action', type: 'narration', text: 'Actor A gestures toward the exit.', characterActions: [{ characterId: alphaRef, kind: 'point' }] }
      ],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: {}
    }
  }, facade, session);
  assert.deepEqual(new Set(staged.nextSession.scene.actorInstanceIds), new Set(['actor:alpha', 'actor:beta']));
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, 'actor:alpha');
});

test('directed opening binds complete planned cast before narration and strips Narrator actor authority', () => {
  const { session, context } = fixture({ withPassenger: true });
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:02:00.000Z' }, facade, context);
  const passengerRef = transaction.narratorActorRefs['actor:passenger'];
  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: {
      sceneParticipants: [
        { ref: passengerRef, candidateRef: passengerRef, bindingKind: 'candidate', name: 'Friendly Passenger', participantKind: 'individual' },
        { ref: 'planned:lookout', bindingKind: 'generated', name: 'Lookout', role: 'watcher', participantKind: 'individual' },
        { ref: 'planned:raider-a', bindingKind: 'generated', name: 'Raider', role: 'boarder', participantKind: 'individual' },
        { ref: 'planned:raider-b', bindingKind: 'generated', name: 'Raider', role: 'boarder', participantKind: 'individual' },
        { ref: 'planned:crew', name: 'Crew', participantKind: 'group' }
      ],
      mentionedOnly: [{ ref: 'offstage:captain', name: 'Captain' }],
      backgroundGroups: [{ ref: 'background:attackers', name: 'Distant attackers' }]
    },
    scenePhases: [{ id: 'phase:arrival', purpose: 'Establish pressure', actorRefs: [passengerRef, 'planned:lookout', 'planned:raider-a', 'planned:raider-b'] }]
  }, session);
  assert.equal(transaction.openingPlan.mode, 'directed');
  assert.equal(transaction.openingPlan.provenance.sceneEventId, transaction.sceneEventContext.event.id);
  assert.equal(transaction.openingPlan.cast.sceneParticipants.length, 4);
  assert.equal(transaction.pendingOpeningActorOps.length, 3);
  assert.equal(transaction.plan.narrativeBrief.openingPlan.guidance.allowLegacyActorProposals, false);
  const outputSpec = promptCompiler.compileCompactNarrativeOutputSpec(transaction.plan.narrativeBrief);
  assert.equal('actorProposals' in outputSpec, false);
  assert.equal('afterScene' in outputSpec, false);

  const staged = gm.stageTurnV2(transaction, openingDraft(transaction, {
    actorProposals: [{ ref: 'proposal:intruder', name: 'Intruder', sceneParticipant: true }],
    afterScene: [{ actorId: 'proposal:intruder', interactionMode: 'present' }],
    blocks: [
      { id: 'block:lookout', type: 'dialogue', speakerId: 'planned:lookout', text: 'Down!' },
      { id: 'block:raiders', type: 'narration', text: 'Two raiders cross the rail separately.', characterActions: [
        { characterId: 'planned:raider-a', kind: 'move' },
        { characterId: 'planned:raider-b', kind: 'move' }
      ] }
    ]
  }), facade, session);
  const generated = staged.nextSession.actorInstances.filter(actor => actor.data?.source === 'opening-plan');
  assert.equal(generated.length, 3);
  assert.deepEqual(staged.nextSession.sceneEvents.map(event => event.id), [transaction.sceneEventContext.event.id]);
  assert.equal(staged.nextSession.sceneEvents[0].status, 'completed');
  assert.equal(staged.nextSession.sceneEvents[0].completedTurn, 0);
  assert.deepEqual(staged.nextSession.scene.unresolvedEventIds, []);
  assert.equal(new Set(generated.map(actor => actor.instanceId)).size, 3);
  assert.equal(generated.some(actor => actor.name === 'Crew' || actor.name === 'Captain'), false);
  assert.equal(staged.nextSession.actorInstances.some(actor => actor.name === 'Intruder'), false);
  assert.equal(staged.nextSession.narrative.records.at(-1).generationDiagnostics.authorityBlockedCodes.includes('directed-opening-actor-proposal-blocked'), true);
});

test('Turn 0 classifies mixed hard King/Queen/group/mentioned source entries before optional cast capacity', () => {
  const { session, context, king, queen, market, mentioned } = classifiedOpeningFixture();
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:03:30.000Z' }, facade, context);
  const optionals = optionalGeneratedParticipants(16);
  const hardParticipants = transaction.openingSourceCapsule.hardSource.participants;

  assert.deepEqual(hardParticipants.map(participant => participant.actorTemplateId), [king.id, queen.id]);
  assert.deepEqual(transaction.openingSourceCapsule.hardSource.backgroundGroups.map(entry => entry.ref), [market.id]);
  assert.deepEqual(transaction.openingSourceCapsule.hardSource.mentionedOnly.map(entry => entry.ref), [mentioned.id]);
  assert.equal(transaction.openingSourceCapsule.hardSource.actorCandidates.some(candidate => candidate.actorTemplateId === market.id), false);
  assert.equal(transaction.openingSourceCapsule.hardSource.actorCandidates.some(candidate => candidate.actorTemplateId === mentioned.id), false);

  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: { sceneParticipants: optionals, mentionedOnly: [], backgroundGroups: [] },
    scenePhases: [{ id: 'phase:optional-cast', purpose: 'Develop the bounded mixed opening.' }]
  }, session);

  const planParticipants = transaction.openingPlan.cast.sceneParticipants;
  assert.equal(transaction.openingPlan.mode, 'directed');
  assert.equal(planParticipants.length, 16);
  assert.deepEqual(planParticipants.slice(0, 2).map(participant => participant.sourceRef), ['fixture:king', 'fixture:queen']);
  assert.equal(planParticipants.filter(participant => participant.name.startsWith('Optional ')).length, 14);
  assert.equal(transaction.openingPlan.cast.backgroundGroups.some(entry => entry.ref === market.id || entry.actorTemplateId === market.id), true);
  assert.equal(transaction.openingPlan.cast.mentionedOnly.some(entry => entry.ref === mentioned.id || entry.actorTemplateId === mentioned.id), true);
  assert.equal(planParticipants.some(participant => participant.name === market.name || participant.name === mentioned.name), false);
  assert.equal(transaction.pendingOpeningActorOps.length, 14);

  const staged = gm.stageTurnV2(transaction, openingDraft(transaction), facade, session);
  assert.equal(staged.nextSession.actorInstances.length, 16);
  assert.ok(staged.nextSession.actorInstances.some(actor => actor.name === king.name));
  assert.ok(staged.nextSession.actorInstances.some(actor => actor.name === queen.name));
  assert.equal(staged.nextSession.actorInstances.some(actor => actor.name === market.name || actor.name === mentioned.name), false);
  assert.equal(staged.appliedOps.filter(op => op.kind === 'actor.spawn').length, 16);
});

test('malformed or unusable Director fallback preserves all hard arrays and non-Actor categories', () => {
  const { session, context, king, queen, market, mentioned } = classifiedOpeningFixture();
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:04:00.000Z' }, facade, context);
  gm.resolveOpeningPlanV2(transaction, { malformed: true }, session);

  const plan = transaction.openingPlan;
  assert.equal(plan.mode, 'fallback');
  assert.equal(plan.provenance.fallbackUsed, true);
  assert.deepEqual(plan.constraints.requiredParticipants.map(participant => participant.actorTemplateId), [king.id, queen.id]);
  assert.deepEqual(plan.constraints.requiredBeats.map(beat => beat.id), [
    'beat:king', 'beat:queen', 'beat:market', 'beat:mentioned'
  ]);
  assert.deepEqual(plan.cast.sceneParticipants.map(participant => participant.sourceRef), ['fixture:king', 'fixture:queen']);
  assert.equal(plan.cast.backgroundGroups.some(entry => entry.ref === market.id || entry.actorTemplateId === market.id), true);
  assert.equal(plan.cast.mentionedOnly.some(entry => entry.ref === mentioned.id || entry.actorTemplateId === mentioned.id), true);
  assert.equal(plan.cast.sceneParticipants.some(participant => participant.name === market.name || participant.name === mentioned.name), false);
  assert.equal(transaction.pendingOpeningActorOps.length, 0);

  const staged = gm.stageTurnV2(transaction, openingDraft(transaction), facade, session);
  assert.equal(staged.nextSession.actorInstances.some(actor => actor.name === market.name || actor.name === mentioned.name), false);
  assert.equal(staged.nextSession.actorInstances.filter(actor => actor.name === king.name || actor.name === queen.name).length, 2);
});

test('committed opening Narrative Retry reuses plan, source task, and stable Actors without StateOps', async () => {
  const { session, context } = fixture();
  const marker = 'RETRY-WORLD-OPENING-TASK-XYZ';
  context.world.aiTaskRegistry = [{
    taskName: 'generateInitialStart',
    rawContent: { custom: `Preserve ${marker} during the opening.` },
    source: 'world-package',
    sourceRef: 'external-v35#/aiInstructions/generateInitialStart',
    sourceHash: 'retry-world-opening-task-hash',
    validationStatus: 'valid',
    diagnostics: []
  }];
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:03:00.000Z' }, facade, context);
  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: { sceneParticipants: [{ ref: 'planned:witness', bindingKind: 'generated', name: 'Witness', participantKind: 'individual' }], mentionedOnly: [], backgroundGroups: [] },
    scenePhases: [{ id: 'phase:witness', purpose: 'The witness addresses the Player.', actorRefs: ['planned:witness'] }]
  }, session);
  const first = gm.stageTurnV2(transaction, openingDraft(transaction, {
    blocks: [{ id: 'block:first', type: 'dialogue', speakerId: 'planned:witness', text: 'First telling.' }]
  }), facade, session);
  const committed = first.nextSession;
  assert.equal(committed.sceneEvents.length, 1);
  assert.equal(committed.sceneEvents[0].status, 'completed');
  assert.equal(committed.sceneEvents[0].completedTurn, 0);
  const stableActorIds = committed.actorInstances.map(actor => actor.instanceId);
  const historical = structuredClone(committed);
  const historicalPlan = historical.narrative.records.at(-1).openingPlanSnapshot.plan;
  historicalPlan.constraints.requiredBeats = [{
    id: 'historical:adaptable-theme',
    kind: 'event',
    meaning: 'Adaptable Story Start theme: preserve this committed historical snapshot.'
  }];
  const historicalRetry = gm.buildCommittedNarrativeRetryV2(historical, { sourceTask: transaction.plan.narrativeBrief.aiTask });
  assert.match(historicalRetry.plan.narrativeBrief.requiredFacts[0].text, /Adaptable Story Start theme:/);
  assert.equal(historical.narrative.records.at(-1).openingPlanSnapshot.plan.constraints.requiredBeats[0].meaning, 'Adaptable Story Start theme: preserve this committed historical snapshot.');
  const retry = gm.buildCommittedNarrativeRetryV2(committed, { sourceTask: transaction.plan.narrativeBrief.aiTask });
  assert.deepEqual(retry.openingPlan, transaction.openingPlan);
  const smoke = await import('../scripts/ai-narrative-smoke.mjs');
  const retryEnvelope = JSON.parse(smoke.buildMessages(retry.plan.narrativeBrief, { kind: 'initial' })[1].content);
  assert.equal(retryEnvelope.task.taskName, 'generateInitialStart');
  assert.match(retryEnvelope.task.policy.custom, new RegExp(marker));
  assert.match(retryEnvelope.narrativeGuidance.opening.directedPlan.runtimeOverlay, /already resolved/i);
  const retried = gm.stageCommittedNarrativeRetryV2(committed, retry, {
    draft: {
      blocks: [{ id: 'block:retry', type: 'dialogue', speakerId: 'planned:witness', text: 'Second telling.' }],
      evidence: {},
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }
    }
  }, '2026-08-07T10:04:00.000Z');
  assert.deepEqual(retried.appliedOps, []);
  assert.deepEqual(retried.nextSession.actorInstances.map(actor => actor.instanceId), stableActorIds);
  assert.deepEqual(retried.nextSession.sceneEvents, committed.sceneEvents);
  assert.deepEqual(retried.nextSession.narrative.records.at(-1).openingPlanSnapshot.plan, transaction.openingPlan);
  assert.equal(retried.nextSession.narrative.records.at(-1).text.includes('Second telling.'), true);
  assert.equal(retried.nextSession.transactions.auditRecords.at(-1).opIds.length, 0);
});

test('ordinary committed Narrative Retry reuses the original bounded authority and replaces prose only', () => {
  const { session, context } = fixture();
  const opening = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:03:00.000Z' }, facade, context);
  gm.resolveOpeningPlanV2(opening, null, session);
  const opened = gm.stageTurnV2(opening, openingDraft(opening), facade, session).nextSession;
  const transaction = gm.beginTurnV2(opened, { action: '"Hello?"', now: '2026-08-07T10:04:00.000Z' }, facade, context);
  const committed = gm.stageTurnV2(transaction, openingDraft(transaction, {
    blocks: [{ id: 'block:ordinary', type: 'narration', text: 'The doorway stays quiet.' }]
  }), facade, opened).nextSession;
  const before = structuredClone(committed);
  const eligibility = gm.committedNarrativeRetryEligibilityV2(committed);
  assert.equal(eligibility.eligible, true);
  assert.equal(eligibility.kind, 'turn');
  const retry = gm.buildCommittedNarrativeRetryV2(committed);
      assert.equal(retry.plan.kind, transaction.plan.kind);
  assert.deepEqual(retry.plan.narrativeBrief.fixedResolution, transaction.plan.narrativeBrief.fixedResolution);
  const retried = gm.stageCommittedNarrativeRetryV2(committed, retry, {
    draft: {
      blocks: [{ id: 'block:retry', type: 'narration', text: 'Silence holds at the doorway.' }],
      evidence: {}, sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }
    },
    generation: { provider: 'current-provider', model: 'current-model' }
  }, '2026-08-07T10:05:00.000Z');
  assert.equal(retried.nextSession.turn, before.turn);
  assert.deepEqual(retried.appliedOps, []);
  assert.deepEqual(retried.nextSession.player, before.player);
  assert.deepEqual(retried.nextSession.actorInstances, before.actorInstances);
  assert.deepEqual(retried.nextSession.quests, before.quests);
  assert.deepEqual(retried.nextSession.sceneEvents, before.sceneEvents);
  assert.deepEqual(retried.nextSession.narrative.records.at(-1).checkResults, before.narrative.records.at(-1).checkResults);
  assert.deepEqual(retried.nextSession.narrative.records.at(-1).settlements, before.narrative.records.at(-1).settlements);
  assert.equal(retried.nextSession.narrative.records.at(-1).text.includes('Silence holds'), true);
  assert.equal(retried.nextSession.transactions.auditRecords.at(-1).kind, 'narrative-retry');
  assert.deepEqual(retried.nextSession.transactions.auditRecords.at(-1).ops, []);
  assert.throws(() => gm.stageCommittedNarrativeRetryV2(retried.nextSession,
    gm.buildCommittedNarrativeRetryV2(retried.nextSession), { draft: { blocks: [] } }), /usable|Narrative|block/i);
  assert.equal(retried.nextSession.narrative.records.at(-1).text.includes('Silence holds'), true);
  const repeated = gm.buildCommittedNarrativeRetryV2(retried.nextSession);
  assert.deepEqual(repeated.plan.narrativeBrief.fixedResolution, transaction.plan.narrativeBrief.fixedResolution);
  assert.equal(repeated.plan.narrativeBrief.fixedResolution?.text?.includes?.('Silence holds') || false, false);
  const reloaded = JSON.parse(JSON.stringify(retried.nextSession));
  assert.equal(gm.committedNarrativeRetryEligibilityV2(reloaded).eligible, true);
  assert.deepEqual(gm.buildCommittedNarrativeRetryV2(reloaded).plan.narrativeBrief.fixedResolution,
    transaction.plan.narrativeBrief.fixedResolution);
});

test('subtitle-only prose stays out of primary continuity and memory projections after commit', () => {
  const { session, context } = fixture();
  const marker = 'SUBTITLE_ONLY_MARKER';
  session.settings.subtitleLanguage = 'zh-CN';
  const opening = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:06:00.000Z' }, facade, context);
  gm.resolveOpeningPlanV2(opening, null, session);
  const opened = gm.stageTurnV2(opening, openingDraft(opening), facade, session).nextSession;
  const transaction = gm.beginTurnV2(opened, { action: 'Look toward the doorway.', agencyByAssessment: [[]], actionAssessment: narrativeOnlyAssessment(), now: '2026-08-07T10:07:00.000Z' }, facade, context);
  const committed = gm.stageTurnV2(transaction, openingDraft(transaction, {
    blocks: [{ id: 'block:subtitle-only', type: 'narration', text: 'The doorway remains quiet.', subtitleText: marker }]
  }), facade, opened).nextSession;
  const record = committed.narrative.records.at(-1);
  assert.equal(record.blocks.at(-1).subtitleText, marker);
  assert.equal(record.primaryText || record.text, 'The doorway remains quiet.');
  assert.equal(record.text, 'The doorway remains quiet.');
  assert.doesNotMatch(record.primaryText || record.text, new RegExp(marker));

  const next = gm.beginTurnV2(committed, { action: 'Listen.', agencyByAssessment: [[]], actionAssessment: narrativeOnlyAssessment(), now: '2026-08-07T10:08:00.000Z' }, facade, context);
  assert.doesNotMatch(JSON.stringify(next.plan.narrativeBrief.softNarrativeContinuity), new RegExp(marker));
  assert.doesNotMatch(JSON.stringify(next.plan.narrativeBrief.memoryContext), new RegExp(marker));
  const projected = gm.buildNarrativeContextV2({ session: committed, action: 'Listen.', worldContext: context.world });
  assert.doesNotMatch(JSON.stringify(projected.memory), new RegExp(marker));
});

test('bilingual Narrative Retry preserves language context, replaces prose only, and keeps historical single-language retry valid', () => {
  const { session, context } = fixture();
  session.settings.subtitleLanguage = 'zh-CN';
  const opening = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:09:00.000Z' }, facade, context);
  gm.resolveOpeningPlanV2(opening, null, session);
  const opened = gm.stageTurnV2(opening, openingDraft(opening), facade, session).nextSession;
  const transaction = gm.beginTurnV2(opened, { action: 'Ask what waits beyond the door.', agencyByAssessment: [[]], actionAssessment: narrativeOnlyAssessment(), now: '2026-08-07T10:10:00.000Z' }, facade, context);
  const committed = gm.stageTurnV2(transaction, openingDraft(transaction, {
    blocks: [{ id: 'block:bilingual-original', type: 'narration', text: 'The door gives a quiet answer.', subtitleText: '旧字幕正文。' }]
  }), facade, opened).nextSession;
  const before = structuredClone(committed);
  const retry = gm.buildCommittedNarrativeRetryV2(committed);
  assert.equal(retry.plan.narrativeBrief.languageContext.uiLanguage, 'en');
  assert.equal(retry.plan.narrativeBrief.languageContext.narrativeLanguage, 'en');
  assert.equal(retry.plan.narrativeBrief.languageContext.outputLanguage, 'en');
  assert.equal(retry.plan.narrativeBrief.languageContext.subtitleLanguage, 'zh-CN');
  const retried = gm.stageCommittedNarrativeRetryV2(committed, retry, {
    draft: {
      blocks: [{ id: 'block:bilingual-retry', type: 'narration', text: 'The door opens a fraction.', subtitleText: '新字幕正文。' }],
      evidence: {}, sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }
    },
    generation: { provider: 'fixture-provider', model: 'fixture-model' }
  }, '2026-08-07T10:11:00.000Z');
  const retriedRecord = retried.nextSession.narrative.records.at(-1);
  assert.equal(retried.appliedOps.length, 0);
  assert.equal(retriedRecord.blocks.at(-1).text, 'The door opens a fraction.');
  assert.equal(retriedRecord.blocks.at(-1).subtitleText, '新字幕正文。');
  assert.equal(retriedRecord.primaryText || retriedRecord.text, 'The door opens a fraction.');
  assert.equal(retriedRecord.text, 'The door opens a fraction.');
  assert.deepEqual(retried.nextSession.player, before.player);
  assert.deepEqual(retried.nextSession.actorInstances, before.actorInstances);
  assert.deepEqual(retried.nextSession.quests, before.quests);
  assert.deepEqual(retried.nextSession.sceneEvents, before.sceneEvents);
  assert.deepEqual(retriedRecord.checkResults, before.narrative.records.at(-1).checkResults);
  assert.deepEqual(retriedRecord.settlements, before.narrative.records.at(-1).settlements);

  const { session: historical, context: historicalContext } = fixture();
  const historicalOpening = gm.beginTurnV2(historical, { opening: true, now: '2026-08-07T10:12:00.000Z' }, facade, historicalContext);
  gm.resolveOpeningPlanV2(historicalOpening, null, historical);
  const historicalOpened = gm.stageTurnV2(historicalOpening, openingDraft(historicalOpening), facade, historical).nextSession;
  const historicalTransaction = gm.beginTurnV2(historicalOpened, {
    action: 'Ask a historical single-language question.', agencyByAssessment: [[]], actionAssessment: narrativeOnlyAssessment(), now: '2026-08-07T10:13:00.000Z'
  }, facade, historicalContext);
  const historicalCommitted = gm.stageTurnV2(historicalTransaction, openingDraft(historicalTransaction, {
    blocks: [{ id: 'block:historical-original', type: 'narration', text: 'The historical language remains stable.' }]
  }), facade, historicalOpened).nextSession;
  const historicalRetry = gm.buildCommittedNarrativeRetryV2(historicalCommitted);
  assert.equal(Object.hasOwn(historicalRetry.plan.narrativeBrief.languageContext, 'subtitleLanguage'), false);
  const historicalResult = gm.stageCommittedNarrativeRetryV2(historicalCommitted, historicalRetry, {
    draft: {
      blocks: [{ id: 'block:historical-retry', type: 'narration', text: 'The historical retelling remains valid.' }],
      evidence: {}, sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }
    }
  }, '2026-08-07T10:12:00.000Z');
  assert.equal(historicalResult.nextSession.narrative.records.at(-1).text, 'The historical retelling remains valid.');
  assert.equal(historicalResult.appliedOps.length, 0);
});

test('committed Narrative Retry eligibility rejects legacy ordinary records without an authority snapshot', () => {
  const { session } = fixture();
  session.narrative.records.push({ id: 'record:legacy', kind: 'turn', turn: 1, text: 'Legacy prose.' });
  const eligibility = gm.committedNarrativeRetryEligibilityV2(session);
  assert.deepEqual(eligibility, { eligible: false, reason: 'authority-snapshot-missing', recordId: 'record:legacy' });
});

test('Opening Director envelope remains smaller than the full Narrator envelope', async () => {
  const { session, context } = fixture({ withPassenger: true });
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:05:00.000Z' }, facade, context);
  const { buildMessages } = await import('../scripts/ai-narrative-smoke.mjs');
  const directorMessages = buildMessages(transaction.openingSourceCapsule, { kind: 'opening-director' });
  gm.resolveOpeningPlanV2(transaction, null, session, [{ code: 'fixture-fallback', message: 'fallback' }]);
  const narratorMessages = buildMessages(transaction.plan.narrativeBrief, { kind: 'initial' });
  assert.ok(directorMessages[1].content.length < narratorMessages[1].content.length);
  const narratorEnvelope = JSON.parse(narratorMessages[1].content);
  assert.equal(narratorEnvelope.task.taskName, 'generateInitialStart');
  assert.match(narratorEnvelope.task.policy.policy, /Compatibility fallback/i);
});

test('generated Opening participant binds through candidate Session and atomic commit', () => {
  const { session, context } = fixture();
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:06:00.000Z' }, facade, context);
  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: {
      sceneParticipants: [{
        ref: 'opening-actor@accused-youth', bindingKind: 'generated', sourceRef: 'story-start:accused-youth',
        name: 'Accused Tarth Youth', role: 'accused youth', currentDesire: 'Answer the accusation.', participantKind: 'individual'
      }],
      mentionedOnly: [{ ref: 'offstage:antagonist', name: 'Offstage antagonist' }],
      backgroundGroups: [{ ref: 'group:crew', name: 'Crew' }]
    },
    scenePhases: [{ id: 'phase:accused', purpose: 'The accused youth speaks.', actorRefs: ['opening-actor@accused-youth'] }]
  }, session);
  assert.equal(transaction.openingPlan.cast.sceneParticipants[0].bindingKind, 'generated');
  assert.equal(transaction.openingPlan.cast.sceneParticipants[0].sourceRef, 'story-start:accused-youth');
  assert.equal(transaction.pendingOpeningActorOps.length, 1);
  const actorId = transaction.narratorActorBindings.actorIdsByRef.get('opening-actor@accused-youth');
  assert.ok(actorId);
  assert.equal(transaction.pendingOpeningActorOps[0].instance.instanceId, actorId);
  assert.equal(transaction.plan.narrativeBrief.narratorActors.some(actor => actor.id === 'opening-actor@accused-youth'), true);
  assert.equal(transaction.openingPlan.diagnostics.some(item => item.code === 'opening-plan-unknown-source-ref-stripped'), false);
  const result = openingDraft(transaction, {
    blocks: [{ id: 'block:accused', type: 'dialogue', speakerId: 'opening-actor@accused-youth', text: 'I did not do it.' }]
  });
  const prepared = gm.prepareTurnV2Staging(transaction, result, session);
  assert.equal(prepared.acceptedBoundDraft.blocks[0].speakerId, actorId);
  assert.equal(prepared.candidateSession.actorInstances.length, 1);
  assert.equal(prepared.candidateSession.actorInstances[0].instanceId, actorId);
  assert.equal(prepared.candidateSession.scene.actorInstanceIds.includes(actorId), true);
  const staged = gm.stageTurnV2(transaction, result, facade, session, prepared);
  const generated = staged.nextSession.actorInstances.filter(actor => actor.data?.source === 'opening-plan');
  assert.equal(generated.length, 1);
  assert.equal(generated[0].name, 'Accused Tarth Youth');
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, actorId);
  assert.match(staged.renderedText, /Accused Tarth Youth/);
  assert.doesNotMatch(staged.renderedText, /undefined/);
});

test('existing candidate binding reuses the authoritative Actor and excludes Player from the NPC cast', () => {
  const { session, context } = fixture({ withPassenger: true });
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:07:00.000Z' }, facade, context);
  const passengerRef = transaction.narratorActorRefs['actor:passenger'];
  const playerRef = transaction.plan.scenePolicy.playerId;
  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: {
      sceneParticipants: [
        { ref: passengerRef, bindingKind: 'candidate', candidateRef: passengerRef, sourceRef: 'fixture:passenger', name: 'Friendly Passenger', participantKind: 'individual' },
        { ref: playerRef, bindingKind: 'candidate', candidateRef: playerRef, name: 'Player Character', participantKind: 'individual' }
      ],
      mentionedOnly: [{ ref: 'mentioned:captain', name: 'Mentioned captain' }],
      backgroundGroups: [{ ref: 'group:harbor', name: 'Harbor crowd' }]
    },
    scenePhases: [{ id: 'phase:passenger', actorRefs: [passengerRef, playerRef], purpose: 'The passenger addresses the Player.' }]
  }, session);
  assert.deepEqual(transaction.openingPlan.cast.sceneParticipants.map(actor => actor.ref), [passengerRef]);
  assert.deepEqual(transaction.plan.narrativeBrief.narratorActors.map(actor => actor.id), [playerRef, passengerRef]);
  assert.equal(transaction.pendingOpeningActorOps.length, 0);
  assert.equal(transaction.openingPlan.scenePhases.find(phase => phase.id === 'phase:passenger').actorRefs.includes(playerRef), true);
  assert.equal(transaction.openingPlan.diagnostics.some(item => item.code === 'opening-plan-player-in-scene-cast-stripped'), true);
  assert.deepEqual(transaction.openingPlan.cast.mentionedOnly.map(entry => entry.ref), ['mentioned:captain']);
  assert.deepEqual(transaction.openingPlan.cast.backgroundGroups.map(entry => entry.ref), ['group:harbor']);
  const staged = gm.stageTurnV2(transaction, openingDraft(transaction, {
    blocks: [{ id: 'block:passenger', type: 'dialogue', speakerId: passengerRef, text: 'The passenger waits.' }]
  }), facade, session);
  assert.equal(staged.nextSession.actorInstances.filter(actor => actor.instanceId === 'actor:passenger').length, 1);
  assert.equal(staged.appliedOps.some(op => op.kind === 'actor.spawn'), false);
  assert.deepEqual(staged.nextSession.actorInstances.map(actor => actor.instanceId), ['actor:passenger']);
});

test('Opening Director can bind a canonical actor authored in another Area of the selected Location', () => {
  const { session, context } = fixture();
  const bark = actorTemplate({ id: 'npc:bark-balewood', name: 'Bark Balewood', role: 'debt collector' });
  bark.summary = 'A canonical halfling debt collector with a sealed writ.';
  bark.hardFacts = ['Bark carries the original sealed writ.'];
  bark.sourceRefs = ['fixture:canonical-bark'];
  bark.data = { sourceProvenance: 'fixture:canonical-bark' };
  context.storyStart.locations[0].areas.push({
    id: 'area:other-hearth', name: 'Other Hearth', summary: 'Another room in the same inn.', exits: [], sceneCharacters: [bark]
  });
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:07:30.000Z' }, facade, context);
  const candidate = transaction.openingSourceCapsule.hardSource.actorCandidates
    .find(actor => actor.actorTemplateId === bark.id);
  assert.ok(candidate);
  assert.equal(candidate.authoredLocationId, 'location:current');
  assert.equal(candidate.authoredAreaId, 'area:other-hearth');
  assert.ok(transaction.openingSourceCapsule.hardSource.actorCandidates.length <= 32);

  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: { sceneParticipants: [{
      ref: candidate.ref, candidateRef: candidate.ref, bindingKind: 'candidate',
      name: bark.name, participantKind: 'individual'
    }] },
    scenePhases: [{ id: 'phase:bark', purpose: 'Bark presents the writ.', actorRefs: [candidate.ref] }]
  }, session);
  assert.equal(transaction.pendingOpeningActorOps.length, 1);
  const pending = transaction.pendingOpeningActorOps[0].instance;
  const actorId = transaction.narratorActorBindings.actorIdsByRef.get(candidate.ref);
  assert.equal(actorId, pending.instanceId);
  assert.equal(pending.templateId, bark.id);
  assert.equal(pending.locationId, 'location:current');
  assert.equal(pending.areaId, 'area:current');
  assert.equal(pending.name, bark.name);
  assert.equal(pending.role, bark.role);
  assert.equal(pending.summary, bark.summary);
  assert.deepEqual(pending.hardFacts, bark.hardFacts);
  assert.equal(pending.data.sourceProvenance, 'fixture:canonical-bark');
  assert.deepEqual(pending.data.sourceRefs, bark.sourceRefs);

  const result = openingDraft(transaction, {
    blocks: [{ id: 'block:bark', type: 'dialogue', speakerId: candidate.ref, text: 'The writ is due.' }]
  });
  const prepared = gm.prepareTurnV2Staging(transaction, result, session);
  assert.equal(prepared.acceptedBoundDraft.blocks[0].speakerId, actorId);
  assert.equal(prepared.candidateSession.actorInstances.filter(actor => actor.templateId === bark.id).length, 1);
  const staged = gm.stageTurnV2(transaction, result, facade, session, prepared);
  const committed = staged.nextSession.actorInstances.filter(actor => actor.templateId === bark.id);
  assert.equal(committed.length, 1);
  assert.equal(committed[0].areaId, 'area:current');
  assert.equal(staged.nextSession.narrative.records.at(-1).blocks[0].speakerInstanceId, actorId);
  assert.match(staged.renderedText, /Bark Balewood/);
  assert.doesNotMatch(staged.renderedText, /undefined/);
  assert.equal(staged.nextSession.actorInstances.some(actor => actor.templateId.startsWith('npc:generated:') && actor.name === bark.name), false);
});

test('unknown phase refs are stripped without guessing or materializing an Actor', () => {
  const { session, context } = fixture();
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:08:00.000Z' }, facade, context);
  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: { sceneParticipants: [{ ref: 'opening-actor@one', bindingKind: 'generated', name: 'One', participantKind: 'individual' }] },
    scenePhases: [{ id: 'phase:unknown', actorRefs: ['actor:missing'], purpose: 'Unknown identity must not be inferred.' }]
  }, session);
  assert.equal(transaction.openingPlan.scenePhases.some(phase => phase.id === 'phase:unknown'), false);
  assert.equal(transaction.pendingOpeningActorOps.length, 1);
  assert.equal(transaction.plan.narrativeBrief.narratorActors.some(actor => actor.id === 'actor:missing'), false);
  assert.equal(transaction.openingPlan.diagnostics.some(item => item.code === 'opening-plan-unknown-actor-ref-stripped'), true);
});

test('Runtime binding falls back atomically when planned cast and actor phases collapse behind a hard beat', () => {
  const { session, context } = fixture();
  context.storyStart.beats = [{ id: 'beat:required', kind: 'establish-fact', meaning: 'Keep the authoritative pressure visible.' }];
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:08:30.000Z' }, facade, context);
  transaction.openingSourceCapsule.hardSource.actorCandidates.push({ ref: 'candidate:unbound', name: 'Unbound Candidate' });
  const initialBindings = [...transaction.narratorActorBindings.actorIdsByRef.entries()];
  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: { sceneParticipants: [{ ref: 'planned:unbound', bindingKind: 'candidate', candidateRef: 'candidate:unbound', name: 'Unbound Candidate', participantKind: 'individual' }] },
    scenePhases: [{ id: 'phase:unbound', actorRefs: ['planned:unbound'], purpose: 'The candidate addresses the Player.' }]
  }, session);
  assert.equal(transaction.openingPlan.mode, 'fallback');
  assert.equal(transaction.pendingOpeningActorOps.length, 0);
  assert.deepEqual([...transaction.narratorActorBindings.actorIdsByRef.entries()], initialBindings);
  assert.deepEqual(transaction.openingPlan.scenePhases.filter(phase => phase.required).map(phase => phase.beatId), ['beat:required']);
  assert.equal(transaction.openingPlan.diagnostics.some(item => item.code === 'opening-plan-runtime-structural-invalid-fallback'), true);
});

test('canonical location details, late source constraints, and plan-driven narrator envelope survive the full opening path', async () => {
  const { session, context } = fixture({ withPassenger: true });
  const details = ['Steam rises from the unfrozen lake.', 'Snow surrounds the town.', 'Steep roofs shed snow.', 'Winter-market goods crowd the stalls.'];
  const lateConstraint = 'SOURCE-CONSTRAINT-XYZ: keep public activity as background and do not invent a crisis.';
  context.storyStart.locations[0].details = details.slice(0, 2);
  context.storyStart.locations[0].areas[0].details = details.slice(2);
  context.storyStart.openingPrompt = `${'Ordinary public activity continues. '.repeat(80)}${lateConstraint}`;
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:09:00.000Z' }, facade, context);
  const directorEnvelope = (await import('../scripts/ai-narrative-smoke.mjs')).buildMessages(transaction.openingSourceCapsule, { kind: 'opening-director' })[1].content;
  assert.equal((directorEnvelope.match(/SOURCE-CONSTRAINT-XYZ/g) || []).length, 1, directorEnvelope);
  assert.equal(directorEnvelope.includes(transaction.sceneEventContext.event.id), true);
  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: {
      sceneParticipants: [{
        ref: transaction.narratorActorRefs['actor:passenger'],
        bindingKind: 'candidate',
        candidateRef: transaction.narratorActorRefs['actor:passenger'],
        name: 'Friendly Passenger',
        participantKind: 'individual'
      }],
      mentionedOnly: [],
      backgroundGroups: []
    },
    scenePhases: []
  }, session);
  const smoke = await import('../scripts/ai-narrative-smoke.mjs');
  const narratorMessages = smoke.buildMessages(transaction.plan.narrativeBrief, { kind: 'initial' });
  const narratorEnvelope = JSON.parse(narratorMessages[1].content);
  const finalSerialized = narratorMessages[1].content;
  assert.deepEqual(transaction.openingSourceCapsule.locationFrame.details, details);
  assert.deepEqual(transaction.openingPlan.locationFrame.details, details);
  assert.equal(details.every(detail => directorEnvelope.includes(detail)), true);
  assert.equal(details.every(detail => finalSerialized.includes(detail)), true);
  assert.equal(finalSerialized.includes(lateConstraint), true);
  assert.ok((finalSerialized.match(/SOURCE-CONSTRAINT-XYZ/g) || []).length <= 2);
  assert.equal(finalSerialized.includes('generateInitialStart'), true);
  assert.equal(narratorEnvelope.task.taskName, 'generateInitialStart');
  assert.equal(narratorEnvelope.narrativeGuidance.opening.directedPlan.locationFrame.details.length, 4);
  const diagnostics = smoke.promptCompositionDiagnostics(transaction.plan.narrativeBrief);
  assert.equal(diagnostics.budgetExceeded, 0);
  assert.ok(diagnostics.components.task < diagnostics.components.guidance);
  assert.ok(diagnostics.components.guidance > 280);
});

test('world opening task reaches Director and the final directed Narrator without replacement', async () => {
  const { session, context } = fixture();
  const marker = 'WORLD-OPENING-TASK-XYZ';
  context.world.aiTaskRegistry = [{
    taskName: 'generateInitialStart',
    rawContent: { custom: `Plan the opening around ${marker}.` },
    source: 'world-package',
    sourceRef: 'external-v35#/aiInstructions/generateInitialStart',
    sourceHash: 'world-opening-task-hash',
    taskVersion: '',
    validationStatus: 'valid',
    diagnostics: []
  }];
  context.storyStart.openingPrompt = `Plan the opening around ${marker}.`;
  const transaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:10:00.000Z' }, facade, context);
  const smoke = await import('../scripts/ai-narrative-smoke.mjs');
  const directorEnvelope = smoke.buildMessages(transaction.openingSourceCapsule, { kind: 'opening-director' })[1].content;
  assert.equal(transaction.plan.narrativeBrief.aiTask.rawContent.custom.includes(marker), true);
  assert.equal(transaction.sceneEventContext.openingTask.rawContent.includes(marker), true);
  assert.equal(directorEnvelope.includes(marker), true);

  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: { sceneParticipants: [], mentionedOnly: [], backgroundGroups: [] },
    scenePhases: [{ id: 'phase:world-policy', purpose: 'Develop the bounded source situation.', actorRefs: [transaction.plan.narrativeBrief.scenePolicy.playerId] }]
  }, session);
  assert.equal(transaction.openingPlan.mode, 'directed');
  const narratorEnvelope = JSON.parse(smoke.buildMessages(transaction.plan.narrativeBrief, { kind: 'initial' })[1].content);
  assert.equal(narratorEnvelope.task.taskName, 'generateInitialStart');
  assert.match(narratorEnvelope.task.policy.custom, new RegExp(marker));
  assert.equal(narratorEnvelope.diagnostics, undefined);
  assert.match(JSON.stringify(narratorEnvelope.narrativeGuidance.opening.directedPlan.runtimeOverlay), /already resolved/i);
  assert.match(JSON.stringify(narratorEnvelope.narrativeGuidance.opening.directedPlan.specificityPrecedence), /specific Story Start.*override.*general world generateInitialStart/i);
  assert.match(JSON.stringify(narratorEnvelope.narrativeGuidance.opening.directedPlan.specificityPrecedence), /Runtime overlay.*never replaces/i);
  const diagnostics = smoke.promptCompositionDiagnostics(transaction.plan.narrativeBrief);
  assert.deepEqual(diagnostics.selectedTaskModules, ['custom']);
  assert.ok(diagnostics.components.task > marker.length);
  assert.ok(diagnostics.components.guidance > 0);
});

test('SceneEventContext guidance dedupe preserves unique prefixes and removes exact beat duplicates', () => {
  const { session, context } = fixture();
  context.storyStart.beats = [{ id: 'beat:tail', kind: 'establish-fact', meaning: 'COMMON-TAIL' }];
  context.storyStart.openingPrompt = 'UNIQUE-PREFIX-XYZ ... COMMON-TAIL';
  const uniqueTransaction = gm.beginTurnV2(session, { opening: true, now: '2026-08-07T10:11:00.000Z' }, facade, context);
  assert.equal(uniqueTransaction.sceneEventContext.openingGuidance.some(value => value.includes('UNIQUE-PREFIX-XYZ')), true);

  const duplicateFixture = fixture();
  duplicateFixture.context.storyStart.beats = [{ id: 'beat:exact', kind: 'establish-fact', meaning: 'COMMON-TAIL' }];
  duplicateFixture.context.storyStart.openingPrompt = 'COMMON-TAIL';
  const duplicateTransaction = gm.beginTurnV2(duplicateFixture.session, { opening: true, now: '2026-08-07T10:12:00.000Z' }, facade, duplicateFixture.context);
  assert.deepEqual(duplicateTransaction.sceneEventContext.openingGuidance, []);
});

test('late silent enemy cast survives opening commit, reload and visible character projection', async () => {
  const { session, context } = fixture();
  const transaction = gm.beginTurnV2(session, { opening: true, now: NOW }, facade, context);
  const smoke = await import('../scripts/ai-narrative-smoke.mjs');
  const messages = smoke.buildMessages(transaction.openingSourceCapsule, { kind: 'opening-director' });
  assert.match(messages[0].content, /ENTIRE opening through the Player handoff/);
  assert.match(messages[0].content, /silent and unnamed enemies/);
  assert.match(messages[0].content, /collective remainder without independent actions or targeting/);
  const participants = ['axe', 'blade'].map(weapon => ({
    ref: 'opening-actor@' + weapon, bindingKind: 'generated', participantKind: 'individual',
    name: 'Boarder', role: weapon + '-bearing boarder'
  }));
  gm.resolveOpeningPlanV2(transaction, {
    contractVersion: 1,
    cast: {
      sceneParticipants: participants,
      mentionedOnly: [{ ref: 'mentioned@captain', name: 'Offstage captain' }],
      backgroundGroups: [{ ref: 'background@crew', name: 'Remaining raiders' }]
    },
    scenePhases: [{ id: 'phase:boarding', purpose: 'Two silent boarders enter at the handoff.',
      actorRefs: participants.map(actor => actor.ref) }]
  }, session);
  const result = openingDraft(transaction, {
    blocks: [{ id: 'boarding', type: 'narration',
      text: 'One boarder crosses the rail with an axe. A second blocks the passage with a blade.' }]
  });
  const staged = gm.stageTurnV2(transaction, result, facade, session);
  gm.preflightTurnV2(session, staged);
  const reloaded = facade.normalizeSession(JSON.parse(JSON.stringify(facade.buildSavePayload(staged.nextSession))).state);
  const selectors = require('../src/runtime/ui-selectors.js');
  const visibleIds = selectors.visibleCharacters(reloaded).map(selectors.actorId);
  assert.equal(reloaded.actorInstances.length, 2);
  assert.equal(new Set(reloaded.actorInstances.map(actor => actor.instanceId)).size, 2);
  for (const actor of reloaded.actorInstances) {
    assert.equal(actor.presence, 'present');
    assert.ok(reloaded.scene.actorInstanceIds.includes(actor.instanceId));
    assert.ok(visibleIds.includes(actor.instanceId));
  }
  const next = gm.beginTurnV2(reloaded, { action: 'Look at the boarders.', agencyByAssessment: [[]],
    actionAssessment: narrativeOnlyAssessment(), now: '2026-08-07T10:01:00.000Z' }, facade, context);
  const envelope = promptCompiler.compileNarratorPromptEnvelope(next.plan.narrativeBrief);
  assert.match(envelope.authorityBoundary.dynamicActorProposal, /Propose unbound active individuals, including prior prose-only or silent enemies/);
});

test('Chinese primary language generates Chinese prose with optional English subtitles through opening and retry', () => {
  const { session, context } = fixture();
  Object.assign(session.settings, { narrativeLanguage: 'en', subtitleLanguage: 'zh-CN',
    primaryDisplayLanguage: 'zh-CN', bilingualSubtitles: true });
  const tx = gm.beginTurnV2(session, { opening: true, now: NOW }, facade, context);
  gm.resolveOpeningPlanV2(tx, {
    contractVersion: 1,
    cast: { sceneParticipants: [{ ref: 'planned:witness', bindingKind: 'generated', name: 'Witness', participantKind: 'individual' }], mentionedOnly: [], backgroundGroups: [] },
    scenePhases: [{ id: 'phase:witness', purpose: 'The witness waits by the door.', actorRefs: ['planned:witness'] }]
  }, session);
  const envelope = promptCompiler.compileNarratorPromptEnvelope(tx.plan.narrativeBrief);
  assert.equal(envelope.narrativeGuidance.language, 'zh-CN');
  assert.match(envelope.outputSpec.blocks.narration.text, /in zh-CN/);
  assert.match(envelope.outputSpec.blocks.narration.subtitleText, /in en/);
  const staged = gm.stageTurnV2(tx, openingDraft(tx, {
    blocks: [{ id: 'reading-source', type: 'narration', text: '门开了。', subtitleText: 'The door opens.' }]
  }), facade, session);
  const loaded = facade.normalizeSession(JSON.parse(JSON.stringify(facade.buildSavePayload(staged.nextSession))).state);
  assert.deepEqual(facade.validateSession(loaded), []);
  assert.equal(loaded.settings.primaryDisplayLanguage, 'zh-CN');
  assert.equal(loaded.narrative.records[0].blocks[0].text, '门开了。');
  assert.equal(loaded.narrative.records[0].blocks[0].subtitleText, 'The door opens.');
  const retry = gm.buildCommittedNarrativeRetryV2(loaded);
  assert.equal(retry.plan.narrativeBrief.languageContext.outputLanguage, 'zh-CN');
  assert.equal(retry.plan.narrativeBrief.languageContext.subtitleLanguage, 'en');
  const next = gm.beginTurnV2(loaded, { action: 'Look around.', agencyByAssessment: [[]],
    actionAssessment: narrativeOnlyAssessment(), now: '2026-08-07T10:01:00.000Z' }, facade, context);
  assert.equal(next.plan.narrativeBrief.languageContext.outputLanguage, 'zh-CN');
  assert.equal(next.plan.narrativeBrief.languageContext.subtitleLanguage, 'en');
});


test('large opening cast retains every formal binding through commit and retry reload', () => {
  const { session, context } = fixture();
  const actors = Array.from({ length: 40 }, (_, i) => actorInstance(actorTemplate({ id: 'npc:crowded-' + i, name: 'Witness ' + i, role: 'witness' }), { instanceId: 'actor:crowded-' + i }));
  context.storyStart.locations[0].areas[0].sceneCharacters = actors;
  session.actorInstances = actors;
  session.scene.actorInstanceIds = actors.map(actor => actor.instanceId);
  session.scene.actorInteractionModes = Object.fromEntries(actors.map(actor => [actor.instanceId, 'present']));
  const transaction = gm.beginTurnV2(session, { opening: true, now: NOW }, facade, context);
  assert.ok(transaction.narratorActorBindings.actorIdsByRef.size > 32);
  gm.resolveOpeningPlanV2(transaction, null, session);
  const staged = gm.stageTurnV2(transaction, openingDraft(transaction), facade, session);
  const saved = facade.normalizeSession(JSON.parse(JSON.stringify(facade.buildSavePayload(staged.nextSession))).state);
  assert.equal(facade.validateSessionV2(saved).ok, true);
  const record = saved.narrative.records.at(-1);
  for (const snapshot of [record.openingPlanSnapshot, record.narrativeRetrySnapshot]) {
    const retained = new Set(snapshot.actorBindings.map(binding => binding.actorInstanceId));
    for (const actor of actors) assert.ok(retained.has(actor.instanceId), actor.instanceId);
    assert.ok(retained.has(session.player.id));
  }
  assert.equal(gm.committedNarrativeRetryEligibilityV2(saved).eligible, true);
  const retry = gm.buildCommittedNarrativeRetryV2(saved);
  const last = record.openingPlanSnapshot.actorBindings.find(binding => binding.actorInstanceId === actors.at(-1).instanceId);
  const retried = gm.stageCommittedNarrativeRetryV2(saved, retry, { draft: {
    blocks: [{ id: 'crowded-retry', type: 'dialogue', speakerId: last.ref, text: 'The last witness answers.' }], evidence: {}
  } }, '2026-08-07T10:01:00.000Z');
  assert.deepEqual(retried.appliedOps, []);
  assert.equal(retried.draft.blocks[0].speakerId, actors.at(-1).instanceId);
  for (const key of ['openingPlanSnapshot', 'narrativeRetrySnapshot']) {
    const invalid = structuredClone(saved);
    const rows = invalid.narrative.records.at(-1)[key].actorBindings;
    rows.push(structuredClone(rows[0]));
    assert.equal(facade.validateSessionV2(invalid).ok, false, 'duplicate binding remains invalid');
    rows[rows.length - 1] = { ref: 'invalid', actorInstanceId: '' };
    assert.equal(facade.validateSessionV2(invalid).ok, false, 'empty identity remains invalid');
  }
});
