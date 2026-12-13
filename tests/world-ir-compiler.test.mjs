import assert from 'node:assert/strict';
import test from 'node:test';

import { compatibilityAllowsMount, questTemplates, compileExternalWorldIR, validateWorldIRArtifacts } from '../scripts/external/world-ir-compiler.mjs';
import sessionV2 from '../src/runtime/session-v2.js';
import reducer from '../src/runtime/state-reducer.js';
import storyStartCompiler from '../src/runtime/story-start-compiler.js';
import npcPlanner from '../src/runtime/npc-turn-planner.js';

const generatedAt = '2026-07-22T00:00:00Z';

function entity(id, kind, section, sourceId, data = {}, references = []) {
  return { id, kind, name: sourceId, content: {}, data, references, source: { format: 'external', version: 35, section, sourceId } };
}

function cleanFixture(extraSource = {}, extraEntities = []) {
  const source = {
    heroesVersion: 35,
    locations: { Start: { name: 'Start', areas: { Gate: { description: 'A gate.' } } } },
    storyStarts: { Arrival: { name: 'Arrival', storyStart: 'The road opens ahead.', locations: ['Start'], locationAreas: ['Gate'], isDefault: true } },
    ...extraSource
  };
  const normalizedEntities = [
    entity('location:Start', 'location', 'locations', 'Start', { areaIds: ['area:Start::Gate'] }, [{ targetId: 'area:Start::Gate' }]),
    entity('area:Start::Gate', 'area', 'locationAreas', 'Start::Gate', { parentLocationId: 'location:Start' }, [{ targetId: 'location:Start' }]),
    entity('story-start:Arrival', 'story-start', 'storyStarts', 'Arrival'),
    ...extraEntities
  ];
  return { source, normalizedEntities };
}

function compile(fixture, interpretations = {}) {
  return compileExternalWorldIR({
    ...fixture,
    metadata: { id: 'world:test', title: 'Test World', worldVersion: '1.0.0', language: 'en' },
    canonicalHash: 'canonical-hash', losslessReassembly: true, unaccountedSections: [], generatedAt, interpretations
  });
}

const confirmedOpening = {
  storyStarts: {
    Arrival: { reviewStatus: 'confirmed', value: { participants: [], beats: [{ id: 'beat:arrival', kind: 'event', meaning: 'Establish the road.', sourceRefs: ['review:arrival'] }] } }
  }
};

test('WorldIR sourceRefs round-trip exact External section and source identities', () => {
  const result = compile(cleanFixture());
  assert.equal(result.worldIR.entities.find(item => item.id === 'location:Start').sourceRefs[0], 'external-v35#/locations/Start');
  assert.equal(result.worldIR.storyStarts[0].sourceRefs[0], 'external-v35#/storyStarts/Arrival');
  assert.equal(result.compatibilityReport.status, 'needs-review');
  assert.equal(result.compatibilityReport.diagnostics.some(item => item.code === 'START-ANALYSIS-001'), true);
});

test('world AI Tasks remain exact registry snapshots instead of ambiguous narrative policies', () => {
  const taskContent = { custom: 'Keep the roads active.' };
  const fixture = cleanFixture({ aiInstructions: { generateStory: taskContent } });
  const result = compile(fixture, confirmedOpening);
  const task = result.worldIR.aiTaskRegistry.tasks.find(item => item.taskName === 'generateStory');
  assert.deepEqual(task.rawContent, taskContent);
  assert.equal(task.validationStatus, 'valid');
  assert.equal(result.worldIR.narrativePolicies.some(item => item.id === 'ai-task:generateStory'), false);
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), true);
});

test('resolvable static NPC locations become non-blocking template defaults', () => {
  const fixture = cleanFixture({ npcs: { Guide: { name: 'Guide', currentLocation: 'Start', currentArea: 'Gate' } } }, [
    entity('npc:Guide', 'npc', 'npcs', 'Guide', { currentLocation: 'Start', currentArea: 'Gate' })
  ]);
  const result = compile(fixture, confirmedOpening);
  const guide = result.worldIR.entities.find(item => item.id === 'npc:Guide');
  assert.equal(guide.data.locationInterpretation.defaultLocationId, 'location:Start');
  assert.equal(guide.data.locationInterpretation.defaultAreaId, 'area:Start::Gate');
  assert.equal(guide.data.locationInterpretation.runtimeRole, 'template-default');
  assert.equal(result.worldIR.unresolvedMappings.some(item => item.code === 'REF-LOCATION-001'), false);
  assert.equal(result.compatibilityReport.status, 'needs-review');
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), true);
});

test('WorldIR resolves exact Story Start party NPCs and item grants with imported metadata', () => {
  const fixture = cleanFixture({
    npcs: { Guide: { name: 'Guide', currentLocation: 'Start', currentArea: 'Gate', hpCurrent: 13, hpMax: 13 } },
    itemTypes: { Torch: { name: 'Torch', description: 'A steady light.', category: 'Tool', slot: 'Consumable' } },
    storyStarts: {
      Arrival: {
        name: 'Arrival', storyStart: 'Begin.', locations: ['Start'], locationAreas: ['Gate'],
        startingPartyNPCs: ['Guide'], startingItems: [{ item: 'Torch', quantity: 2 }], isDefault: true
      }
    }
  }, [
    entity('npc:Guide', 'npc', 'npcs', 'Guide', { currentLocation: 'Start', currentArea: 'Gate', hpCurrent: 13, hpMax: 13 }),
    entity('item-type:Torch', 'item-type', 'itemTypes', 'Torch', { description: 'A steady light.', category: 'Tool', slot: 'Consumable' })
  ]);
  const result = compile(fixture, confirmedOpening);
  const opening = result.worldIR.storyStarts[0];
  assert.deepEqual(opening.initialPartyActorTemplateIds, ['npc:Guide']);
  assert.deepEqual(opening.participants.map(({ actorTemplateId, presence, entryMode }) => ({ actorTemplateId, presence, entryMode })), [
    { actorTemplateId: 'npc:Guide', presence: 'required', entryMode: 'already-present' }
  ]);
  assert.deepEqual(opening.initialItemGrants.map(({ itemTemplateId, quantity, name }) => ({ itemTemplateId, quantity, name })), [
    { itemTemplateId: 'item-type:Torch', quantity: 2, name: 'Torch' }
  ]);
  assert.equal(opening.initialItemGrants[0].data.description, 'A steady light.');
  assert.equal(opening.initialItemGrants[0].data.category, 'Tool');
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Arrival').status, 'passed');
});

test('WorldIR preserves explicit mentioned-only and background-group categories while startingPartyNPCs stays actionable', () => {
  const mentionedOnly = [{ ref: 'offstage:guide', name: 'Guide', reason: 'mentioned-only source content' }];
  const backgroundGroups = [{ ref: 'group:harbor-crowd', name: 'Guide', label: 'Harbor crowd' }];
  const fixture = cleanFixture({
    npcs: { Guide: { name: 'Guide', currentLocation: 'Start', currentArea: 'Gate' } },
    storyStarts: {
      Arrival: {
        name: 'Guide and Harbor Crowd', storyStart: 'Guide addresses the Harbor Crowd.', locations: ['Start'], locationAreas: ['Gate'],
        startingPartyNPCs: ['Guide'], isDefault: true
      }
    }
  }, [
    entity('npc:Guide', 'npc', 'npcs', 'Guide', { currentLocation: 'Start', currentArea: 'Gate' })
  ]);
  const result = compile(fixture, {
    storyStarts: {
      Arrival: {
        reviewStatus: 'confirmed',
        value: {
          participants: [], mentionedOnly, backgroundGroups,
          beats: [{ id: 'beat:arrival', kind: 'event', meaning: 'Guide addresses the Harbor Crowd.', sourceRefs: ['review:arrival'] }]
        }
      }
    }
  });

  const opening = result.worldIR.storyStarts[0];
  assert.deepEqual(opening.mentionedOnly.map(({ ref, name, reason }) => ({ ref, name, reason })), mentionedOnly);
  assert.deepEqual(opening.backgroundGroups.map(({ ref, name, label }) => ({ ref, name, label })), backgroundGroups);
  assert.deepEqual(opening.mentionedOnly[0].sourceRefs, ['external-v35#/storyStarts/Arrival']);
  assert.deepEqual(opening.backgroundGroups[0].sourceRefs, ['external-v35#/storyStarts/Arrival']);
  assert.deepEqual(opening.participants.map(({ actorTemplateId, presence, entryMode }) => ({ actorTemplateId, presence, entryMode })), [
    { actorTemplateId: 'npc:Guide', presence: 'required', entryMode: 'already-present' }
  ]);
  assert.deepEqual(opening.participants.some(participant => participant.actorTemplateId === 'offstage:guide'), false);
  assert.deepEqual(opening.participants.some(participant => participant.actorTemplateId === 'group:harbor-crowd'), false);
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Arrival').status, 'passed');
});

test('WorldIR leaves legacy Story Start names and prose without inferred hard cast categories', () => {
  const result = compile(cleanFixture({
    storyStarts: {
      Arrival: { name: 'Guide and Harbor Crowd', storyStart: 'Guide speaks while the Harbor Crowd watches.', locations: ['Start'], locationAreas: ['Gate'] }
    }
  }), confirmedOpening);
  const opening = result.worldIR.storyStarts[0];

  assert.deepEqual(opening.participants, []);
  assert.equal(Object.hasOwn(opening, 'mentionedOnly'), false);
  assert.equal(Object.hasOwn(opening, 'backgroundGroups'), false);
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Arrival').status, 'passed');
});

test('imported Story Start party authority binds the same ActorInstance through opening, reload, and World Agency', () => {
  const fixture = cleanFixture({
    npcs: { Guide: { name: 'Guide', currentLocation: 'Start', currentArea: 'Gate' } },
    storyStarts: {
      Arrival: {
        name: 'Arrival', storyStart: 'Begin.', locations: ['Start'], locationAreas: ['Gate'],
        startingPartyNPCs: ['Guide'], isDefault: true
      }
    }
  }, [
    entity('npc:Guide', 'npc', 'npcs', 'Guide', { currentLocation: 'Start', currentArea: 'Gate' })
  ]);
  const result = compile(fixture, confirmedOpening);
  const opening = result.worldIR.storyStarts[0];
  const session = sessionV2.createSessionV2({
    sessionId: 'session:imported-party', timestamp: generatedAt,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Player', resources: [], inventory: [], equipment: [] },
    actorInstances: [{
      instanceId: 'actor:bystander', templateId: 'npc:Bystander', name: 'Bystander', presence: 'present',
      locationId: 'location:Start', areaId: 'area:Start::Gate', hardFacts: [],
      capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [], statuses: [], relationships: {}, knowledge: []
    }],
    locationState: { currentLocationId: 'location:old', currentAreaId: 'area:old', visitedAreaIds: [], discoveredLocationIds: [], sessionAreaOverlays: {} },
    scene: { areaId: 'area:old', actorInstanceIds: [], unresolvedEventIds: [] }, quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
  const compiled = storyStartCompiler.compileStoryStart(opening, {
    session,
    transactionId: 'tx:imported-party',
    actorTemplates: { 'npc:Guide': { name: 'Guide', capabilities: { canMove: true, canSpeak: true, canRespond: true } } }
  });
  assert.equal(compiled.playable, true);
  const committed = reducer.applyStateOps(session, compiled.resolution.approvedOps, { transactionId: 'tx:imported-party', timestamp: generatedAt });
  assert.equal(committed.ok, true);
  const guide = committed.session.actorInstances.find(actor => actor.templateId === 'npc:Guide');
  assert.ok(guide);
  assert.deepEqual(committed.session.party.memberActorIds, [guide.instanceId]);
  assert.equal(guide.capabilities.recruitable, true);
  const reload = sessionV2.normalizeSessionV2(JSON.parse(JSON.stringify(committed.session)));
  assert.deepEqual(reload.party.memberActorIds, [guide.instanceId]);
  const candidates = npcPlanner.eligibleCurrentSceneActors(reload, { candidateSession: reload, playerId: 'player' });
  assert.equal(candidates.some(actor => actor.instanceId === guide.instanceId), false);
  assert.equal(candidates.some(actor => actor.instanceId === 'actor:bystander'), true);
});

test('ambiguous or unresolved startingPartyNPCs remain blocking and never emit initial Party authority', () => {
  const unresolved = compile(cleanFixture({
    storyStarts: { Arrival: { name: 'Arrival', storyStart: 'Begin.', locations: ['Start'], locationAreas: ['Gate'], startingPartyNPCs: ['Missing'] } }
  }), confirmedOpening);
  const unresolvedOpening = unresolved.worldIR.storyStarts[0];
  assert.equal(Object.hasOwn(unresolvedOpening, 'initialPartyActorTemplateIds'), false);
  assert.equal(unresolvedOpening.diagnostics.some(item => item.code === 'START-PARTY-NPC-001'), true);
  assert.equal(unresolved.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Arrival').status, 'failed');

  const ambiguous = compile(cleanFixture({
    npcs: { GuideA: { name: 'Guide' }, GuideB: { name: 'Guide' } },
    storyStarts: { Arrival: { name: 'Arrival', storyStart: 'Begin.', locations: ['Start'], locationAreas: ['Gate'], startingPartyNPCs: ['Guide'] } }
  }, [
    entity('npc:GuideA', 'npc', 'npcs', 'GuideA'),
    entity('npc:GuideB', 'npc', 'npcs', 'GuideB')
  ]), confirmedOpening);
  const ambiguousOpening = ambiguous.worldIR.storyStarts[0];
  assert.equal(Object.hasOwn(ambiguousOpening, 'initialPartyActorTemplateIds'), false);
  assert.equal(ambiguousOpening.diagnostics.some(item => item.code === 'START-PARTY-NPC-003'), true);
  assert.equal(ambiguous.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Arrival').status, 'failed');
});

test('invalid Story Start item references block only the corresponding opening', () => {
  const fixture = cleanFixture({
    storyStarts: {
      Arrival: { name: 'Healthy', storyStart: 'Begin.', locations: ['Start'], locationAreas: ['Gate'], isDefault: true },
      Broken: { name: 'Broken', storyStart: 'Wait.', locations: ['Start'], locationAreas: ['Gate'], startingItems: [{ item: 'Missing', quantity: 1 }] }
    }
  });
  const result = compile(fixture, {
    storyStarts: {
      Arrival: confirmedOpening.storyStarts.Arrival,
      Broken: confirmedOpening.storyStarts.Arrival
    }
  });
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Arrival').status, 'passed');
  const broken = result.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Broken');
  assert.equal(broken.status, 'failed');
  assert.match(broken.message, /START-ITEM-001/u);
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), true);
});

test('a sole Story Start with no placement candidates blocks mounting without inventing a fixed start', () => {
  const fixture = cleanFixture({ storyStarts: { Arrival: { name: 'Arrival', storyStart: 'Begin.' } } });
  const result = compile(fixture);
  assert.equal(result.worldIR.storyStarts[0].locations.length, 0);
  assert.equal(result.worldIR.storyStarts[0].startLocationId, '');
  assert.equal(result.compatibilityReport.diagnostics.some(item => item.code === 'START-002' && !item.blocksPlayable), true);
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening-simulation').blocksPlayable, true);
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), false);
});

test('one unavailable optional Story Start does not block another playable opening', () => {
  const fixture = cleanFixture({
    storyStarts: {
      Arrival: { name: 'Valid Start', storyStart: 'Begin.', locations: ['Start'], locationAreas: ['Gate'], isDefault: true },
      Broken: { name: 'Broken Optional Start', storyStart: 'Wait.' }
    }
  });
  const result = compile(fixture, {
    storyStarts: {
      Arrival: confirmedOpening.storyStarts.Arrival,
      Broken: { reviewStatus: 'confirmed', value: confirmedOpening.storyStarts.Arrival.value }
    }
  });
  const brokenDiagnostic = result.compatibilityReport.diagnostics.find(item => item.code === 'START-002');
  assert.equal(brokenDiagnostic.blocksPlayable, false);
  assert.deepEqual(brokenDiagnostic.sourceRefs, ['external-v35#/storyStarts/Broken']);
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Arrival').status, 'passed');
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Broken').status, 'not-run');
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening-simulation').status, 'passed');
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening-simulation').message, '1/2 openings simulated successfully.');
  assert.equal(result.compatibilityReport.status, 'needs-review');
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), true);
});

test('an unavailable default Story Start does not silently block another playable opening', () => {
  const fixture = cleanFixture({
    storyStarts: {
      Broken: { name: 'Broken Default', storyStart: 'Wait.', isDefault: true },
      Arrival: { name: 'Valid Start', storyStart: 'Begin.', locations: ['Start'], locationAreas: ['Gate'] }
    }
  });
  const result = compile(fixture, confirmedOpening);
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Broken').status, 'not-run');
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Arrival').status, 'passed');
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), true);
});

test('all unavailable Story Starts and zero Story Starts block mounting through the aggregate check', () => {
  const allBroken = compile(cleanFixture({
    storyStarts: {
      First: { name: 'First Broken', storyStart: 'Wait.' },
      Second: { name: 'Second Broken', storyStart: 'Wait.' }
    }
  }));
  const allBrokenAggregate = allBroken.compatibilityReport.checks.find(item => item.id === 'opening-simulation');
  assert.equal(allBrokenAggregate.status, 'failed');
  assert.equal(allBrokenAggregate.blocksPlayable, true);
  assert.equal(compatibilityAllowsMount(allBroken.compatibilityReport), false);

  const empty = compile(cleanFixture({ storyStarts: {} }));
  const emptyAggregate = empty.compatibilityReport.checks.find(item => item.id === 'opening-simulation');
  assert.equal(emptyAggregate.status, 'failed');
  assert.equal(emptyAggregate.blocksPlayable, true);
  assert.equal(compatibilityAllowsMount(empty.compatibilityReport), false);
});

test('WorldIR preserves multiple Story Start placements as candidates without fixing the first pair', () => {
  const fixture = cleanFixture({
    locations: {
      Start: { name: 'Start', areas: { Gate: { description: 'A gate.' } } },
      Hill: { name: 'Hill', areas: { Hearth: { description: 'A hearth.' } } }
    },
    storyStarts: {
      Arrival: {
        name: 'Arrival',
        storyStart: 'Return to one of the villages.',
        locations: ['Start', 'Hill'],
        locationAreas: ['Gate', 'Hearth'],
        isDefault: true
      }
    }
  }, [
    entity('location:Hill', 'location', 'locations', 'Hill', { areaIds: ['area:Hill::Hearth'] }, [{ targetId: 'area:Hill::Hearth' }]),
    entity('area:Hill::Hearth', 'area', 'locationAreas', 'Hill::Hearth', { parentLocationId: 'location:Hill' }, [{ targetId: 'location:Hill' }])
  ]);
  const result = compile(fixture, confirmedOpening);
  const opening = result.worldIR.storyStarts[0];
  assert.deepEqual(opening.locations.map(location => location.id), ['location:Start', 'location:Hill']);
  assert.deepEqual(opening.locationAreas.map(area => [area.locationId, area.id]), [
    ['location:Start', 'area:Start::Gate'],
    ['location:Hill', 'area:Hill::Hearth']
  ]);
  assert.equal(opening.startLocationId, '');
  assert.equal(opening.startAreaId, '');
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Arrival').status, 'passed');
});

test('External scripts remain inactive review data without blocking test play', () => {
  const fixture = cleanFixture({ triggers: { Storm: { name: 'Storm', script: 'spawnLightning()' } } }, [
    entity('trigger:Storm', 'trigger', 'triggers', 'Storm', { script: 'spawnLightning()' })
  ]);
  const result = compile(fixture, confirmedOpening);
  assert.equal(result.worldIR.unsupportedFeatures.some(item => item.code === 'CAP-006'), true);
  assert.equal(result.compatibilityReport.diagnostics.some(item => item.code === 'CAP-006' && item.severity === 'warning' && !item.blocksPlayable), true);
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), true);
});

test('confirmed literal policy emits a source-language warning', () => {
  const fixture = cleanFixture({ storySettings: { Exact: 'Keep this phrase.' } });
  const result = compile(fixture, {
    ...confirmedOpening,
    prompts: { 'story-prompt:Exact': { reviewStatus: 'confirmed', scope: 'dialogue', strength: 'hard', form: 'literal', languagePolicy: 'preserve' } }
  });
  assert.equal(result.compatibilityReport.diagnostics.some(item => item.code === 'LANG-004' && item.severity === 'warning'), true);
  assert.equal(result.compatibilityReport.status, 'needs-review');
});

test('dangling map references remain source diagnostics but do not block a playable projection', () => {
  const fixture = cleanFixture({}, [
    entity('area:Start::Broken', 'area', 'locationAreas', 'Start::Broken', { parentLocationId: 'location:Start' }, [
      { targetId: 'location:Start', targetKind: 'location', relation: 'inside' },
      { targetId: 'area:Start::Missing', targetKind: 'area', relation: 'path' },
    ])
  ]);
  const result = compile(fixture, confirmedOpening);
  const refDiagnostic = result.compatibilityReport.diagnostics.find(item => item.code === 'REF-001');
  assert.equal(refDiagnostic.severity, 'warning');
  assert.equal(refDiagnostic.blocksPlayable, false);
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'entity-references').blocksPlayable, false);
  assert.equal(result.worldIR.entities.find(item => item.id === 'area:Start::Broken').references.includes('area:Start::Missing'), false);
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), true);
});

test('dangling non-map references remain a compatibility blocker', () => {
  const fixture = cleanFixture({}, [
    entity('npc:Guide', 'npc', 'npcs', 'Guide', {}, [
      { targetId: 'item-type:Missing', targetKind: 'item-type', relation: 'carries' },
    ])
  ]);
  const result = compile(fixture, confirmedOpening);
  const refDiagnostic = result.compatibilityReport.diagnostics.find(item => item.code === 'REF-001');
  assert.equal(refDiagnostic.severity, 'error');
  assert.equal(refDiagnostic.blocksPlayable, true);
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'entity-references').blocksPlayable, true);
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), false);
});

test('dangling map containment references remain blocking', () => {
  const fixture = cleanFixture({}, [
    entity('area:Start::Orphan', 'area', 'locationAreas', 'Start::Orphan', {}, [
      { targetId: 'location:Missing', targetKind: 'location', relation: 'inside' },
    ])
  ]);
  const result = compile(fixture, confirmedOpening);
  const refDiagnostic = result.compatibilityReport.diagnostics.find(item => item.code === 'REF-001');
  assert.equal(refDiagnostic.severity, 'error');
  assert.equal(refDiagnostic.blocksPlayable, true);
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'entity-references').blocksPlayable, true);
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), false);
});

test('Playable requires clean artifacts and a successful opening simulation', () => {
  const result = compile(cleanFixture(), confirmedOpening);
  assert.equal(result.compatibilityReport.status, 'playable');
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening-simulation').status, 'passed');
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), true);
  assert.deepEqual(validateWorldIRArtifacts(result.worldIR, result.compatibilityReport), { ok: true, errors: [], mountable: true });

  const tampered = structuredClone(result.compatibilityReport);
  tampered.checks.find(item => item.id === 'opening-simulation').status = 'failed';
  assert.equal(validateWorldIRArtifacts(result.worldIR, tampered).ok, false);
  assert.equal(compatibilityAllowsMount(tampered), false);
});

test('explicit starting quest references compile as offered quest templates', () => {
  const fixture = cleanFixture({
    quests: { Road: { name: 'Clear the road', steps: [{ id: 'step:one', title: 'Inspect the blockage' }] } },
    storyStarts: { Arrival: { name: 'Arrival', storyStart: 'The road opens ahead.', locations: ['Start'], locationAreas: ['Gate'], startingQuests: ['Road'] } }
  }, [entity('quest-template:Road', 'quest-template', 'quests', 'Road', { steps: [{ id: 'step:one', title: 'Inspect the blockage' }] })]);
  const result = compile(fixture, confirmedOpening);
  assert.deepEqual(result.worldIR.storyStarts[0].initialQuestTemplateIds, ['quest-template:Road']);
  assert.equal(result.compatibilityReport.status, 'playable');
  assert.equal(result.compatibilityReport.checks.find(item => item.id === 'opening:story-start:Arrival').status, 'passed');
});

test('firstQuest is preserved as opening guidance and never resolved as a formal Quest', () => {
  const guidance = 'Investigate the Missing Villagers';
  const fixture = cleanFixture({
    quests: { MissingVillagers: { name: guidance, steps: [{ id: 'step:one', title: 'Find a lead' }] } },
    storyStarts: { Arrival: { name: 'Arrival', storyStart: 'The road opens ahead.', firstQuest: guidance, locations: ['Start'], locationAreas: ['Gate'] } }
  }, [entity('quest-template:MissingVillagers', 'quest-template', 'quests', 'MissingVillagers', { steps: [{ id: 'step:one', title: 'Find a lead' }] })]);
  const result = compile(fixture, confirmedOpening);
  const opening = result.worldIR.storyStarts[0];
  assert.equal(opening.firstQuestContext, guidance);
  assert.equal(Object.hasOwn(opening, 'initialQuestTemplateIds'), false);
  assert.equal(result.worldIR.unresolvedMappings.some(item => item.code === 'QUEST-003'), false);
});

test('firstQuest guidance and startingQuests remain independent in WorldIR', () => {
  const guidance = 'Open with growing concern about the missing villagers.';
  const fixture = cleanFixture({
    quests: { MissingVillagers: { name: 'Investigate the Missing Villagers', steps: [{ id: 'step:one', title: 'Find a lead' }] } },
    storyStarts: {
      Arrival: {
        name: 'Arrival', storyStart: 'The road opens ahead.', firstQuest: guidance,
        startingQuests: ['MissingVillagers'], locations: ['Start'], locationAreas: ['Gate']
      }
    }
  }, [entity('quest-template:MissingVillagers', 'quest-template', 'quests', 'MissingVillagers', { steps: [{ id: 'step:one', title: 'Find a lead' }] })]);
  const result = compile(fixture, confirmedOpening);
  const opening = result.worldIR.storyStarts[0];
  assert.equal(opening.firstQuestContext, guidance);
  assert.deepEqual(opening.initialQuestTemplateIds, ['quest-template:MissingVillagers']);
  assert.equal(result.worldIR.unresolvedMappings.some(item => item.code === 'QUEST-003'), false);
});

test('unresolved startingQuests remain diagnostic while firstQuest prose is ignored for formal resolution', () => {
  const fixture = cleanFixture({
    storyStarts: {
      Arrival: {
        name: 'Arrival', storyStart: 'The road opens ahead.', firstQuest: 'Any prose guidance.',
        startingQuests: ['Missing Quest Template'], locations: ['Start'], locationAreas: ['Gate']
      }
    }
  });
  const result = compile(fixture, confirmedOpening);
  const questDiagnostics = result.worldIR.unresolvedMappings.filter(item => item.code === 'QUEST-003');
  assert.equal(questDiagnostics.length, 1);
  assert.match(questDiagnostics[0].message, /Missing Quest Template/u);
  assert.doesNotMatch(questDiagnostics[0].message, /Any prose guidance/u);
  assert.equal(result.worldIR.storyStarts[0].firstQuestContext, 'Any prose guidance.');
});

test('WorldIR projects Narrative Events with bounded beats and only safe onComplete effects', () => {
  const fixture = cleanFixture({
    quests: { Road: { name: 'Road', completionCondition: { type: 'story', query: 'The road is secure.' } } },
    narrativeEvents: {
      Ambush: {
        name: 'Ambush', beats: 'Bandits challenge the party, and the conflict reaches a durable outcome.', targetTurns: 3,
        onCompleteEffects: [
          { type: 'quest-init', value: 'Road' },
          { type: 'write-boolean', key: 'ambushResolved', value: true },
          { type: 'player-resource', resourceId: 'hp', amount: -1 }
        ]
      }
    }
  }, [
    entity('quest-template:Road', 'quest-template', 'quests', 'Road', { completionCondition: { type: 'story', query: 'The road is secure.' } }),
    entity('narrative-event:Ambush', 'narrative-event', 'narrativeEvents', 'Ambush', { beats: 'Bandits challenge the party.' })
  ]);
  const result = compile(fixture, confirmedOpening);
  const event = result.worldIR.narrativeEvents[0];
  assert.equal(event.id, 'narrative-event:Ambush');
  assert.deepEqual(event.beats, ['Bandits challenge the party, and the conflict reaches a durable outcome.']);
  assert.equal(event.targetTurns, 3);
  assert.deepEqual(event.onCompleteEffects.map(effect => effect.type), ['quest-init', 'write-boolean']);
  assert.equal(event.onCompleteEffects[0].questTemplateId, 'quest-template:Road');
  assert.equal(event.runtimeStatus, 'active');
  assert.equal(event.diagnostics[0].code, 'progression-effect-unsupported');
  assert.equal(result.compatibilityReport.status, 'needs-review');
  assert.equal(compatibilityAllowsMount(result.compatibilityReport), true);
});

test('WorldIR compiles exact progression references and semantic trigger phases without regex authority', () => {
  const fixture = cleanFixture({
    quests: { Road: { name: 'Clear the road' } },
    narrativeEvents: { Ambush: { name: 'Ambush', beats: 'Resolve the ambush.' } },
    triggers: {
      Plan: { name: 'Plan', conditions: [{ type: 'action', query: 'The player challenges the bandit leader.' }], effects: [{ type: 'story', instruction: 'Bring the leader forward.' }] },
      Status: {
        name: 'Status',
        conditions: [
          { type: 'quest-status', questId: 'Road', operator: 'equals', value: 'active' },
          { type: 'narrative-event-status', eventId: 'Ambush', operator: 'equals', value: 'completed' }
        ],
        effects: [{ type: 'narrative-event-start', eventId: 'Ambush' }]
      },
      Regex: { name: 'Regex', conditions: [{ type: 'action-text', value: 'attack.*', operator: 'regex' }], effects: [{ type: 'story', instruction: 'Unsafe.' }] }
    }
  }, [
    entity('quest-template:Road', 'quest-template', 'quests', 'Road'),
    entity('narrative-event:Ambush', 'narrative-event', 'narrativeEvents', 'Ambush')
  ]);
  const result = compile(fixture, confirmedOpening);
  const plan = result.worldIR.triggers.find(trigger => trigger.id === 'trigger:Plan');
  const status = result.worldIR.triggers.find(trigger => trigger.id === 'trigger:Status');
  const regex = result.worldIR.triggers.find(trigger => trigger.id === 'trigger:Regex');
  assert.equal(plan.phase, 'planning');
  assert.equal(status.phase, 'state');
  assert.equal(status.conditions[0].questTemplateId, 'quest-template:Road');
  assert.equal(status.conditions[1].narrativeEventTemplateId, 'narrative-event:Ambush');
  assert.equal(status.effects[0].narrativeEventTemplateId, 'narrative-event:Ambush');
  assert.equal(regex.runtimeStatus, 'inactive');
});

test('authored Quest completionCondition creates one synthetic terminal rule only without an exact authored terminal trigger', () => {
  const fixture = cleanFixture({
    quests: {
      Road: { name: 'Road', completionCondition: { type: 'story', query: 'The blockade is resolved.' } },
      Bridge: { name: 'Bridge', completionCondition: { type: 'story', query: 'The bridge is safe.' } }
    },
    questTriggers: {
      BridgeDone: { name: 'BridgeDone', conditions: [{ type: 'story', query: 'The bridge is safe.' }], effects: [{ type: 'quest-progress', questId: 'Bridge' }] }
    }
  }, [
    entity('quest-template:Road', 'quest-template', 'quests', 'Road', { completionCondition: { type: 'story', query: 'The blockade is resolved.' } }),
    entity('quest-template:Bridge', 'quest-template', 'quests', 'Bridge', { completionCondition: { type: 'story', query: 'The bridge is safe.' } })
  ]);
  const result = compile(fixture, confirmedOpening);
  const synthetic = result.worldIR.triggers.filter(trigger => trigger.sourceKind === 'synthetic-quest-completion');
  assert.deepEqual(synthetic.map(trigger => trigger.id), ['quest-completion:Road']);
  assert.equal(synthetic[0].effects[0].progressionKind, 'terminal');
  assert.equal(result.worldIR.triggers.find(trigger => trigger.id === 'quest-trigger:BridgeDone').effects[0].questTemplateId, 'quest-template:Bridge');
});

test('quest location is retained and bound only to an exact unique source location', () => {
  const result = compile(cleanFixture({}, [
    entity('quest-template:Road', 'quest-template', 'quests', 'Road', {
      questLocation: 'Start', mainObjective: 'Report in', questStatement: 'Visit the hall.'
    })
  ]));
  const template = questTemplates(result.worldIR.entities)['quest-template:Road'];
  assert.equal(template.data.questLocation, 'Start');
  assert.equal(template.data.questLocationId, 'location:Start');
  assert.deepEqual(template.steps, []);
});
