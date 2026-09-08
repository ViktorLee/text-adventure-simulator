const test = require('node:test');
const assert = require('node:assert/strict');
const openingPlan = require('../src/runtime/opening-plan.js');
const storyStartCompiler = require('../src/runtime/story-start-compiler.js');
const contracts = require('../src/runtime/contract-runtime.js');
const openingPlanSchema = require('../schemas/runtime-v2/opening-plan.schema.json');

function capsuleInput(overrides = {}) {
  return {
    storyStart: {
      id: 'story-start:harbor',
      name: 'Harbor Arrival',
      startLocationId: 'location:harbor',
      startAreaId: 'area:pier',
      participants: [
        { actorTemplateId: 'npc:guide', presence: 'required', entryMode: 'already-present', sourceRefs: ['opening:guide'] },
        { actorTemplateId: 'npc:guard', presence: 'optional', entryMode: 'already-present', sourceRefs: ['opening:guard'] },
        { actorTemplateId: 'npc:offstage', presence: 'forbidden', entryMode: 'offstage', sourceRefs: ['opening:offstage'] }
      ],
      beats: [
        { id: 'beat:arrival', kind: 'establish-fact', meaning: 'The harbor is under watch.', sourceRefs: ['opening:scene'] },
        { id: 'beat:warning', kind: 'dialogue-intent', actorTemplateId: 'npc:guide', meaning: 'The guide gives a warning.', sourceRefs: ['opening:guide'] }
      ],
      openingPhrase: { form: 'literal', text: 'Rain needles the harbor.', languagePolicy: 'preserve' },
      initialQuestTemplateIds: ['quest:harbor'],
      stopCondition: 'Stop when the player can choose what to do next.',
      sourceRefs: ['opening:scene']
    },
    player: { id: 'player:canonical', name: 'Mira', role: 'traveller' },
    actorCandidates: [
      { ref: 'actor:guide', sourceRef: 'opening:guide', actorTemplateId: 'npc:guide', name: 'Guide', role: 'warden', summary: 'A wary guide.' },
      { ref: 'actor:guard', sourceRef: 'opening:guard', actorTemplateId: 'npc:guard', name: 'Guard', role: 'watcher' },
      { ref: 'actor:offstage', sourceRef: 'opening:offstage', actorTemplateId: 'npc:offstage', name: 'Offstage' }
    ],
    sourcePurpose: 'Plan a playable opening scene.',
    generateInitialStart: { rawContent: 'Generate the initial start from the bounded source.' },
    narratorGuidance: ['Keep the harbor active.', 'End at a meaningful choice.'],
    ...overrides
  };
}

test('capsule is deterministic, bounded, and separates hard/narrative source', () => {
  const first = openingPlan.buildOpeningSourceCapsule(capsuleInput());
  const second = openingPlan.buildOpeningSourceCapsule(capsuleInput());
  assert.deepEqual(first, second);
  assert.equal(first.contractVersion, 1);
  assert.equal(first.hardSource.storyStart.id, 'story-start:harbor');
  assert.equal(first.hardSource.canonicalLocation.signature, 'location:harbor/area:pier');
  assert.equal(first.hardSource.player.ref, 'player:canonical');
  assert.equal(first.narrativeSource.generateInitialStart.rawContent.includes('bounded'), true);
  assert.equal('session' in first.hardSource, false);
  assert.equal('actorCandidates' in first.narrativeSource, false);
});

test('capsule preserves late opening guidance with a dedicated deterministic bound', () => {
  const lateProhibition = 'Do not create a major quest or invent a crisis; public activity remains background.';
  const longGuidance = `${'Ordinary harbor activity continues without escalation. '.repeat(9)}${lateProhibition}`;
  assert.ok(longGuidance.indexOf(lateProhibition) > 280);
  const input = capsuleInput({ narratorGuidance: [longGuidance], session: { secret: 'must-not-leak' }, world: { dump: 'must-not-leak' } });
  const first = openingPlan.buildOpeningSourceCapsule(input);
  const second = openingPlan.buildOpeningSourceCapsule(input);
  const envelope = openingPlan.buildOpeningDirectorEnvelope(first);
  assert.deepEqual(first, second);
  assert.equal(first.narrativeSource.narratorGuidance[0].includes(lateProhibition), true);
  assert.equal(envelope.narrativeSource.narratorGuidance[0].includes(lateProhibition), true);
  assert.ok(first.narrativeSource.narratorGuidance[0].length <= 1800);
  assert.ok(first.narrativeSource.narratorGuidance.join('').length <= 3600);
  assert.equal(JSON.stringify(envelope).includes('must-not-leak'), false);
});

test('capsule projects structured generateInitialStart content deterministically', () => {
  const rawContent = {
    style: 'Build the relationship through observable behavior.',
    constraints: ['Keep the gathering social.', 'Do not create a quest.'],
    policy: 'Preserve the player handoff.'
  };
  const first = openingPlan.buildOpeningSourceCapsule(capsuleInput({ generateInitialStart: { rawContent } }));
  const second = openingPlan.buildOpeningSourceCapsule(capsuleInput({ generateInitialStart: { rawContent } }));
  const projected = first.narrativeSource.generateInitialStart.rawContent;
  assert.deepEqual(first, second);
  assert.equal(projected.includes('[object Object]'), false);
  assert.equal(projected.includes('Keep the gathering social.'), true);
  assert.equal(projected.includes('Build the relationship through observable behavior.'), true);
  assert.equal(projected.includes('Preserve the player handoff.'), true);
  assert.ok(projected.indexOf('constraints') < projected.indexOf('policy'));
  assert.ok(projected.indexOf('policy') < projected.indexOf('style'));
  assert.ok(projected.length <= 1600);
});

test('directed plan overlays hard source facts and keeps one focal actor plus background', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput());
  const plan = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    cast: {
      sceneParticipants: [{ ref: 'actor:guide', sourceRef: 'opening:guide', name: 'Guide', role: 'focal' }],
      mentionedOnly: [{ ref: 'actor:guard', name: 'Guard' }],
      backgroundGroups: [{ ref: 'group:harbor', name: 'Harbor crowd' }]
    },
    scenePhases: [{ beatId: 'beat:warning', kind: 'dialogue-intent' }],
    guidance: { tone: 'tense' }
  }, capsule);
  assert.equal(plan.mode, 'directed');
  assert.equal(plan.guidance.allowLegacyActorProposals, false);
  assert.deepEqual(plan.constraints.initialQuestTemplateIds, ['quest:harbor']);
  assert.equal(plan.handoff.canonicalLocation.signature, 'location:harbor/area:pier');
  assert.deepEqual(plan.scenePhases.filter(phase => phase.required).map(phase => phase.beatId), ['beat:arrival', 'beat:warning']);
  assert.equal(plan.cast.sceneParticipants.some(actor => actor.ref === 'actor:guide'), true);
  assert.equal(plan.cast.backgroundGroups.length, 1);
});

test('resolved plans preserve hard beat source order around deterministic Director-only phases', () => {
  const beatCapsule = ids => openingPlan.buildOpeningSourceCapsule(capsuleInput({
    storyStart: {
      id: 'story-start:ordered',
      name: 'Ordered source',
      startLocationId: 'location:harbor',
      startAreaId: 'area:pier',
      beats: ids.map(id => ({ id, kind: 'source-beat', meaning: `Required ${id}` })),
      sourceRefs: ['opening:ordered']
    }
  }));
  const hardOrder = plan => plan.scenePhases.filter(phase => phase.required).map(phase => phase.beatId);

  const missingEarly = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    scenePhases: [{ beatId: 'warning', purpose: 'Develop the warning.' }]
  }, beatCapsule(['arrival', 'warning']));
  assert.deepEqual(hardOrder(missingEarly), ['arrival', 'warning']);
  assert.equal(missingEarly.scenePhases[1].purpose, 'Develop the warning.');

  const scrambled = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    scenePhases: [
      { id: 'X', purpose: 'Optional X' },
      { beatId: 'C', purpose: 'Develop C' },
      { id: 'Y', purpose: 'Optional Y' },
      { beatId: 'A', purpose: 'Develop A' },
      { id: 'Z', purpose: 'Optional Z' },
      { beatId: 'B', purpose: 'Develop B' }
    ]
  }, beatCapsule(['A', 'B', 'C']));
  assert.deepEqual(hardOrder(scrambled), ['A', 'B', 'C']);
  assert.deepEqual(scrambled.scenePhases.filter(phase => !phase.required).map(phase => phase.id), ['X', 'Y', 'Z']);
  assert.equal(scrambled.scenePhases.find(phase => phase.beatId === 'C').purpose, 'Develop C');

  const duplicate = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    scenePhases: [{ beatId: 'B', purpose: 'First B' }, { beatId: 'B', purpose: 'Duplicate B' }]
  }, beatCapsule(['A', 'B', 'C']));
  assert.deepEqual(hardOrder(duplicate), ['A', 'B', 'C']);
  assert.equal(duplicate.scenePhases.filter(phase => phase.beatId === 'B').length, 1);
  assert.equal(duplicate.scenePhases.find(phase => phase.beatId === 'B').purpose, 'First B');
});

test('hard beats take phase-bound priority over optional Director phases', () => {
  const beats = Array.from({ length: 8 }, (_, index) => ({ id: `hard:${index + 1}`, kind: 'source-beat', meaning: `Hard ${index + 1}` }));
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput({
    storyStart: {
      id: 'story-start:bounded', name: 'Bounded source', startLocationId: 'location:harbor', startAreaId: 'area:pier', beats
    }
  }));
  const plan = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    scenePhases: Array.from({ length: 8 }, (_, index) => ({ id: `optional:${index + 1}`, purpose: 'Optional development.' }))
  }, capsule);
  assert.deepEqual(plan.scenePhases.map(phase => phase.beatId), beats.map(beat => beat.id));
  assert.equal(plan.diagnostics.some(item => item.code === 'opening-plan-phase-bound'), true);

  const overflowCapsule = openingPlan.buildOpeningSourceCapsule(capsuleInput({
    storyStart: {
      id: 'story-start:overflow', name: 'Overflow source', startLocationId: 'location:harbor', startAreaId: 'area:pier',
      beats: [...beats, { id: 'hard:9', kind: 'source-beat', meaning: 'Hard 9' }]
    }
  }));
  const overflow = openingPlan.resolveOpeningPlan({ contractVersion: 1 }, overflowCapsule);
  assert.equal(overflow.scenePhases.length, 8);
  assert.deepEqual(overflow.scenePhases.flatMap(phase => phase.sourceBeatIds), [...beats, { id: 'hard:9' }].map(beat => beat.id));
  const fallback = openingPlan.createFallbackOpeningPlan(overflowCapsule);
  assert.equal(fallback.scenePhases.length, 8);
  assert.deepEqual(fallback.scenePhases.flatMap(phase => phase.sourceBeatIds), [...beats, { id: 'hard:9' }].map(beat => beat.id));
});

test('capsule prioritizes late required and forbidden participant constraints before MAX_CAST', () => {
  const input = capsuleInput();
  input.storyStart.participants = [
    ...Array.from({ length: 16 }, (_, index) => ({
      actorTemplateId: `npc:optional-${index + 1}`,
      presence: 'optional',
      entryMode: 'already-present',
      sourceRefs: [`opening:optional-${index + 1}`]
    })),
    { actorTemplateId: 'npc:forbidden-late', presence: 'forbidden', entryMode: 'offstage', sourceRefs: ['opening:forbidden-late'] },
    { actorTemplateId: 'npc:required-late', presence: 'required', entryMode: 'already-present', sourceRefs: ['opening:required-late'] }
  ];

  const capsule = openingPlan.buildOpeningSourceCapsule(input);
  assert.equal(capsule.hardSource.participants.length, 16);
  assert.deepEqual(capsule.hardSource.participants.slice(0, 2).map(participant => participant.actorTemplateId), [
    'npc:forbidden-late', 'npc:required-late'
  ]);
  assert.deepEqual(capsule.hardSource.participants.slice(2).map(participant => participant.actorTemplateId), [
    ...Array.from({ length: 14 }, (_, index) => `npc:optional-${index + 1}`)
  ]);
  assert.equal(capsule.hardSource.participants.some(participant => participant.actorTemplateId === 'npc:optional-16'), false);

  const fallback = openingPlan.createFallbackOpeningPlan(capsule);
  assert.deepEqual(fallback.cast.sceneParticipants.map(participant => participant.candidateRef), ['npc:required-late']);
  assert.equal(fallback.cast.sceneParticipants.some(participant => participant.candidateRef === 'npc:forbidden-late'), false);
});

test('bounded fallback phases cover every ordered source beat without owning source prose', () => {
  const beats = Array.from({ length: 16 }, (_, index) => ({ id: `source:${index + 1}`, kind: 'source-segment', meaning: `Authored segment ${index + 1}` }));
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput({ storyStart: {
    id: 'story-start:segmented', name: 'Segmented', startLocationId: 'location:harbor', startAreaId: 'area:pier', beats
  } }));
  const fallback = openingPlan.createFallbackOpeningPlan(capsule);
  assert.equal(fallback.constraints.requiredBeats.length, 16);
  assert.deepEqual(fallback.scenePhases.flatMap(phase => phase.sourceBeatIds), beats.map(beat => beat.id));
  assert.equal(fallback.scenePhases.some(phase => 'meaning' in phase || 'literalText' in phase), false);
});

test('event cast keeps distinct same-name refs and does not promote mentioned/background entries', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput({ actorCandidates: [
    { ref: 'actor:one', sourceRef: 'opening:one', name: 'Alex' },
    { ref: 'actor:two', sourceRef: 'opening:two', name: 'Alex' }
  ] }));
  const plan = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    cast: {
      sceneParticipants: [
        { ref: 'actor:one', sourceRef: 'opening:one', name: 'Alex' },
        { ref: 'actor:two', sourceRef: 'opening:two', name: 'Alex' },
        { ref: 'group:extras', participantKind: 'group', name: 'Extras' }
      ],
      mentionedOnly: [{ ref: 'actor:two', name: 'Alex' }],
      backgroundGroups: ['market crowd']
    }
  }, capsule);
  assert.deepEqual(plan.cast.sceneParticipants.filter(actor => actor.name === 'Alex').map(actor => actor.ref), ['actor:one', 'actor:two']);
  assert.equal(plan.cast.sceneParticipants.some(actor => actor.ref === 'group:extras'), false);
  assert.equal(plan.cast.mentionedOnly.length, 1);
  assert.equal(plan.cast.backgroundGroups.length, 1);
  assert.equal(plan.diagnostics.some(item => item.code === 'opening-plan-group-participant-stripped'), true);
});

test('malformed proposal falls back while preserving forbidden exclusion and hard facts', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput());
  const plan = openingPlan.resolveOpeningPlan({ nope: true }, capsule);
  assert.equal(plan.mode, 'fallback');
  assert.equal(plan.provenance.fallbackUsed, true);
  assert.equal(plan.guidance.allowLegacyActorProposals, true);
  assert.equal(plan.cast.sceneParticipants.some(actor => actor.ref === 'actor:offstage'), false);
  assert.equal(plan.constraints.stopCondition, 'Stop when the player can choose what to do next.');
});

test('unknown refs, duplicate refs, and groups are stripped; bounds stay finite', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput());
  const sceneParticipants = Array.from({ length: 40 }, (_, index) => ({ ref: `actor:${index}`, sourceRef: 'opening:unknown', name: `N${index}` }));
  sceneParticipants.push({ ref: 'actor:guide', sourceRef: 'opening:guide', name: 'Guide' });
  sceneParticipants.push({ ref: 'actor:guide', sourceRef: 'opening:guide', name: 'Guide duplicate' });
  const scenePhases = Array.from({ length: 20 }, (_, index) => ({ id: `phase:${index}`, kind: 'event' }));
  const plan = openingPlan.resolveOpeningPlan({ contractVersion: 1, cast: { sceneParticipants }, scenePhases }, capsule);
  assert.ok(plan.cast.sceneParticipants.length <= 16);
  assert.ok(plan.cast.mentionedOnly.length <= 16);
  assert.ok(plan.cast.backgroundGroups.length <= 16);
  assert.ok(plan.scenePhases.length <= 8);
  assert.equal(new Set(plan.cast.sceneParticipants.map(actor => actor.ref)).size, plan.cast.sceneParticipants.length);
  assert.equal(plan.cast.sceneParticipants.some(actor => actor.ref === 'actor:guide'), true);
});

test('structurally empty Director plans fail soft to a deterministic fallback', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput({
    actorCandidates: [],
    storyStart: {
      id: 'story-start:empty-plan', name: 'Empty plan source', startLocationId: 'location:harbor', startAreaId: 'area:pier',
      beats: []
    }
  }));
  const plan = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    cast: { sceneParticipants: [{ ref: 'candidate:missing', bindingKind: 'candidate', candidateRef: 'candidate:missing', name: 'Missing' }] },
    scenePhases: [{ id: 'phase:missing', actorRefs: ['candidate:missing'], purpose: 'Unresolvable.' }]
  }, capsule);
  assert.equal(plan.mode, 'fallback');
  assert.equal(plan.scenePhases.length, 1);
  assert.equal(plan.diagnostics.some(item => item.code === 'opening-plan-structural-invalid-fallback'), true);
});

test('REAL-FAILURE-SHAPE hard source cannot mask collapsed Director actor phases', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput({
    actorCandidates: [],
    storyStart: {
      id: 'story-start:hard-source-collapse',
      name: 'Hard source collapse',
      startLocationId: 'location:harbor',
      startAreaId: 'area:pier',
      participants: [],
      beats: [{ id: 'beat:required', kind: 'required', meaning: 'Preserve this authoritative opening fact.' }],
      stopCondition: 'Stop when the Player must decide what to do next.'
    }
  }));
  const plan = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    cast: { sceneParticipants: [] },
    scenePhases: [
      { id: 'phase:companion', actorRefs: ['opening-actor@companion'], purpose: 'The companion speaks to the Player.' },
      { id: 'phase:watcher', actorRefs: ['opening-actor@watcher'], purpose: 'The watcher raises an alarm.' }
    ]
  }, capsule);

  assert.equal(plan.mode, 'fallback');
  assert.equal(plan.provenance.fallbackUsed, true);
  assert.equal(plan.cast.sceneParticipants.length, 0);
  assert.deepEqual(plan.scenePhases.filter(phase => phase.required).map(phase => phase.beatId), ['beat:required']);
  assert.equal(plan.scenePhases.some(phase => phase.id === 'phase:companion' || phase.id === 'phase:watcher'), false);
  assert.equal(plan.diagnostics.some(item => item.code === 'opening-plan-structural-invalid-fallback'), true);
});

test('actorless solitary Director phases remain a usable directed contribution', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput({
    actorCandidates: [],
    storyStart: {
      id: 'story-start:solitary', name: 'Solitary opening', startLocationId: 'location:harbor', startAreaId: 'area:pier',
      participants: [], beats: [{ id: 'beat:weather', kind: 'required', meaning: 'Weather changes around the Player.' }]
    }
  }));
  const plan = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    cast: { sceneParticipants: [] },
    scenePhases: [
      { id: 'phase:grounding', purpose: 'Ground the solitary Player in the environment.' },
      { id: 'phase:discovery', purpose: 'Develop an environmental discovery.' }
    ]
  }, capsule);
  assert.equal(plan.mode, 'directed');
  assert.deepEqual(plan.scenePhases.filter(phase => !phase.required).map(phase => phase.id), ['phase:grounding', 'phase:discovery']);
});

test('a partially invalid actor ref is stripped while the usable Director phase survives', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput({ actorCandidates: [] }));
  const plan = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    cast: { sceneParticipants: [{ ref: 'opening-actor@companion', bindingKind: 'generated', name: 'Companion', participantKind: 'individual' }] },
    scenePhases: [{ id: 'phase:mixed', purpose: 'The companion responds.', actorRefs: ['opening-actor@companion', 'opening-actor@missing'] }]
  }, capsule);
  assert.equal(plan.mode, 'directed');
  assert.deepEqual(plan.scenePhases.find(phase => phase.id === 'phase:mixed').actorRefs, ['opening-actor@companion']);
  assert.equal(plan.diagnostics.some(item => item.code === 'opening-plan-unknown-actor-ref-stripped'), true);
});

test('Director envelope exposes one shared machine-readable proposal contract', () => {
  const envelope = openingPlan.buildOpeningDirectorEnvelope(openingPlan.buildOpeningSourceCapsule(capsuleInput()));
  assert.equal(envelope.proposalContract.contractVersion, 1);
  assert.ok(envelope.proposalContract.cast.sceneParticipants);
  assert.ok(envelope.proposalContract.cast.mentionedOnly);
  assert.ok(envelope.proposalContract.cast.backgroundGroups);
  assert.ok(envelope.proposalContract.scenePhases[0].actorRefs);
});

test('capsule and plans do not claim stable generated IDs', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput());
  const plan = openingPlan.createFallbackOpeningPlan(capsule);
  const serialized = JSON.stringify({ capsule, plan });
  assert.equal(/plan[-_:](?:id|instance)|generated[-_:]?id/i.test(serialized), false);
  assert.equal(Object.prototype.hasOwnProperty.call(plan, 'planId'), false);
});

test('directed and fallback plans validate against the experimental contract', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput());
  const directed = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    cast: { sceneParticipants: [{ ref: 'actor:guide', sourceRef: 'opening:guide', name: 'Guide', participantKind: 'individual' }] },
    scenePhases: [{ id: 'phase:one', purpose: 'Establish the current relationship.', actorRefs: ['actor:guide'] }]
  }, capsule);
  assert.equal(contracts.auditSchemaKeywords(openingPlanSchema).ok, true);
  assert.equal(contracts.validateSchema(openingPlanSchema, directed).ok, true);
  assert.equal(contracts.validateSchema(openingPlanSchema, openingPlan.createFallbackOpeningPlan(capsule)).ok, true);
});

test('generated binding keeps provenance separate from candidate identity', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput({
    actorCandidates: [],
    storyStart: {
      id: 'story-start:social',
      name: 'Social opening',
      startLocationId: 'location:harbor',
      startAreaId: 'area:pier',
      sourceRefs: ['opening:social'],
      beats: [{ id: 'beat:contact', kind: 'contact', meaning: 'A new individual establishes contact.' }]
    }
  }));
  const plan = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    cast: {
      sceneParticipants: [{
        ref: 'opening-actor@focal',
        bindingKind: 'generated',
        sourceRef: 'story-start:narrative-requirement',
        name: 'Focal contact',
        role: 'local mediator',
        currentDesire: 'Find a safe introduction.',
        participantKind: 'individual'
      }]
    },
    scenePhases: [{ id: 'phase:contact', actorRefs: ['opening-actor@focal'], purpose: 'The focal contact addresses the Player.' }]
  }, capsule);
  const participant = plan.cast.sceneParticipants.find(entry => entry.ref === 'opening-actor@focal');
  assert.equal(participant.bindingKind, 'generated');
  assert.equal(participant.sourceRef, 'story-start:narrative-requirement');
  assert.equal('candidateRef' in participant, false);
  assert.equal(plan.scenePhases.find(phase => phase.id === 'phase:contact').actorRefs[0], 'opening-actor@focal');
  assert.equal(plan.diagnostics.some(item => item.code === 'opening-plan-unknown-source-ref-stripped'), false);
});

test('Player is never normalized into sceneParticipants and unknown phase refs are structural diagnostics', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput({
    player: { ref: 'actor:player', name: 'Player' },
    actorCandidates: [{ ref: 'actor:player', name: 'Player' }]
  }));
  const plan = openingPlan.resolveOpeningPlan({
    contractVersion: 1,
    cast: {
      sceneParticipants: [{ ref: 'actor:player', bindingKind: 'candidate', candidateRef: 'actor:player', name: 'Player', participantKind: 'individual' }]
    },
    scenePhases: [{ id: 'phase:missing', actorRefs: ['actor:missing'], purpose: 'Cannot identify this individual structurally.' }]
  }, capsule);
  assert.equal(plan.cast.sceneParticipants.some(entry => entry.ref === 'actor:player'), false);
  assert.equal(plan.scenePhases.some(phase => phase.id === 'phase:missing'), false);
  assert.equal(plan.diagnostics.some(item => item.code === 'opening-plan-player-in-scene-cast-stripped'), true);
  assert.equal(plan.diagnostics.some(item => item.code === 'opening-plan-unknown-actor-ref-stripped'), true);
});

test('location frame and long hard beats preserve canonical details and late source clauses', () => {
  const lateClause = 'LATE-HARD-BEAT-CONSTRAINT-XYZ';
  const longBeat = `${'The harbor remains ordinary. '.repeat(70)}${lateClause}`;
  const capsule = openingPlan.buildOpeningSourceCapsule({
    storyStart: {
      id: 'story-start:location', name: 'Location source', startLocationId: 'location:harbor', startAreaId: 'area:pier',
      locations: [{
        id: 'location:harbor', name: 'Harbor', details: ['Steam rises from the unfrozen lake.', 'Snow surrounds the town.'],
        areas: [{ id: 'area:pier', name: 'Winter market pier', details: ['Steep roofs shed snow.', 'Winter-market goods crowd the stalls.'] }]
      }],
      beats: [{ id: 'beat:long', kind: 'required', literalText: longBeat }]
    },
    currentLocationSignature: { location: { id: 'location:harbor', name: 'Harbor' }, area: { id: 'area:pier', name: 'Winter market pier' }, details: ['Steam rises from the unfrozen lake.'] }
  });
  const plan = openingPlan.resolveOpeningPlan({ contractVersion: 1 }, capsule);
  const envelope = openingPlan.buildOpeningDirectorEnvelope(capsule);
  assert.deepEqual(capsule.locationFrame.details, [
    'Steam rises from the unfrozen lake.', 'Snow surrounds the town.', 'Steep roofs shed snow.', 'Winter-market goods crowd the stalls.'
  ]);
  assert.deepEqual(plan.locationFrame.details, capsule.locationFrame.details);
  assert.deepEqual(envelope.locationFrame.details, capsule.locationFrame.details);
  assert.equal(plan.constraints.requiredBeats[0].literalText.includes(lateClause), true);
});

test('long required beat survives Story Start IR into the resolved OpeningPlan', () => {
  const lateClause = 'LATE-IR-CLAUSE-XYZ: public activity stays background.';
  const literalText = `${'The opening remains grounded and social. '.repeat(40)}${lateClause}`;
  const storyStart = storyStartCompiler.compileStoryStartIR({
    id: 'story-start:ir-preservation',
    name: 'IR preservation',
    locations: [{ id: 'location:current', name: 'Current location', areas: [{ id: 'area:current', name: 'Current area' }] }],
    startLocationId: 'location:current',
    startAreaId: 'area:current',
    beats: [{ id: 'beat:long', kind: 'required', literalText }]
  });
  const capsule = openingPlan.buildOpeningSourceCapsule({ storyStart });
  const plan = openingPlan.resolveOpeningPlan({ contractVersion: 1 }, capsule);
  assert.equal(storyStart.beats[0].literalText.includes(lateClause), true);
  assert.equal(capsule.hardSource.requiredBeats[0].literalText.includes(lateClause), true);
  assert.equal(plan.constraints.requiredBeats[0].literalText.includes(lateClause), true);
});

test('hard source categories survive malformed Director fallback without entering the Actor candidate path', () => {
  const capsule = openingPlan.buildOpeningSourceCapsule(capsuleInput({
    storyStart: {
      id: 'story-start:hard-categories',
      name: 'Hard category source',
      startLocationId: 'location:harbor',
      startAreaId: 'area:pier',
      participants: [
        { ref: 'hard:king', actorTemplateId: 'npc:king', presence: 'required', entryMode: 'already-present', sourceRefs: ['hard:king'] }
      ],
      mentionedOnly: [{ ref: 'hard:mentioned', name: 'Mentioned captain', reason: 'Hard offstage reference', sourceRefs: ['hard:mentioned'] }],
      backgroundGroups: [{ ref: 'hard:market', name: 'Market crowd', label: 'Background population', sourceRefs: ['hard:market'] }],
      beats: [
        { id: 'beat:king', kind: 'event', actorTemplateId: 'npc:king', meaning: 'The King stands at the center of the opening.' },
        { id: 'beat:market', kind: 'event', meaning: 'The market group remains a background presence.' },
        { id: 'beat:mentioned', kind: 'event', meaning: 'The absent captain is mentioned in passing.' }
      ],
      stopCondition: 'Stop when the player can choose what to do next.',
      sourceRefs: ['opening:hard-categories']
    },
    actorCandidates: [
      { ref: 'hard:king', actorTemplateId: 'npc:king', participantKind: 'individual', name: 'King' },
      { ref: 'hard:market', actorTemplateId: 'group:market', participantKind: 'group', background: true, name: 'Market crowd' },
      { ref: 'hard:mentioned', actorTemplateId: 'npc:mentioned', participantKind: 'mentioned-only', mentionedOnly: true, name: 'Mentioned captain' }
    ]
  }));

  assert.deepEqual(capsule.hardSource.participants.map(participant => participant.actorTemplateId), ['npc:king']);
  assert.deepEqual(capsule.hardSource.mentionedOnly.map(entry => entry.ref), ['hard:mentioned']);
  assert.deepEqual(capsule.hardSource.backgroundGroups.map(entry => entry.ref), ['hard:market']);
  assert.equal(capsule.hardSource.actorCandidates.some(candidate => candidate.ref === 'hard:market'), false);
  assert.equal(capsule.hardSource.actorCandidates.some(candidate => candidate.ref === 'hard:mentioned'), false);

  const plan = openingPlan.resolveOpeningPlan({ malformed: true }, capsule);
  assert.equal(plan.mode, 'fallback');
  assert.deepEqual(plan.constraints.requiredParticipants.map(participant => participant.actorTemplateId), ['npc:king']);
  assert.deepEqual(plan.cast.sceneParticipants.map(participant => participant.ref), ['hard:king']);
  assert.deepEqual(plan.cast.backgroundGroups.map(entry => entry.ref), ['hard:market']);
  assert.deepEqual(plan.cast.mentionedOnly.map(entry => entry.ref), ['hard:mentioned']);
  assert.deepEqual(plan.constraints.requiredBeats.map(beat => beat.id), ['beat:king', 'beat:market', 'beat:mentioned']);
});
