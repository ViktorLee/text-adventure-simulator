const test = require('node:test');
const assert = require('node:assert/strict');
const openingPlan = require('../src/runtime/opening-plan.js');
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
  assert.equal(plan.scenePhases.some(phase => phase.beatId === 'beat:arrival'), true);
  assert.equal(plan.cast.sceneParticipants.some(actor => actor.ref === 'actor:guide'), true);
  assert.equal(plan.cast.backgroundGroups.length, 1);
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
