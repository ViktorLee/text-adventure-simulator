const assert = require('node:assert/strict');
const test = require('node:test');

const runtime = require('../src/session-runtime.js');
const sessionV2 = require('../src/runtime/session-v2.js');

function createSessionFixture() {
  return runtime.createSession({
    id: 'session-fixture',
    now: '2026-07-19T08:00:00.000Z',
    source: 'premade',
    world: {
      key: 'fixture-world',
      id: 'fixture-world',
      title: 'Fixture World',
      worldVersion: '1.2.3',
      sourceHash: 'abc123',
      language: 'en',
      cover: 'https://images.example.test/world.jpg',
      narrativePrompts: {
        initialStart: 'Begin with the old harbor saying.',
        narratorStyle: 'Use direct sentences.'
      },
      worldMap: {
        coordinateBasis: { regionSize: 120, min: -60, max: 60, positiveY: 'north' },
        regions: [{ id: 'region:Coast', name: 'Coast', realm: 'Surface', x: 2, y: -1, visibility: 'known', imageUrl: 'https://images.example.test/coast.jpg' }],
        locations: [{ id: 'location:Harbor', name: 'Harbor', region: 'Coast', x: 12, y: 34, radius: 6, visibility: 'known' }]
      }
    },
    character: {
      id: 'premade-character:mira',
      replacesNpc: 'npc:Mira',
      name: 'Mira',
      gender: 'female',
      description: 'A harbor scout.',
      goal: 'Find the missing ship.',
      traits: ['Scout', { name: 'Sailor' }],
      traitEntries: [{
        id: 'trait:Scout',
        name: 'Scout',
        description: 'Reads terrain and trouble.',
        effects: [{ kind: 'skill', name: 'navigation', modifier: 5 }]
      }],
      progression: { level: 1, xp: 25, nextLevelXp: 1000 },
      attributes: [{ id: 'attribute:dexterity', name: 'dexterity', value: 14, modifier: 4 }],
      resources: [{ id: 'resource:stamina', name: 'stamina', current: 34, max: 44, color: '#52DB48' }],
      statuses: ['Inspired'],
      skills: [{ id: 'skill:navigation', name: 'navigation', modifier: 5, level: 2, attribute: 'wisdom', description: 'Find a safe route.' }],
      abilities: [{ id: 'ability:Sea Legs', name: 'Sea Legs', level: 1, bonus: 5, cooldown: 3, description: 'Keep your footing.' }],
      items: [{ id: 'item-type:Compass', name: 'Compass', quantity: 1, category: 'Tool', quality: 'Fine', qualityKey: 'fine', qualityIndex: 1, qualityCount: 4, qualityColor: '#65c7bd', slot: 'hand', bonuses: [{ type: 'skill', variable: 'navigation', value: 2 }] }],
      portraitUrl: 'https://images.example.test/mira.jpg',
      portraitFocus: { x: 44, y: 22 }
    },
    storyStart: {
      id: 'story-start:arrival',
      name: 'Arrival',
      description: 'A storm reaches the harbor.',
      openingPrompt: 'Begin at the gate with Ilya present.',
      locations: [{
        id: 'location:Harbor',
        name: 'Harbor',
        region: 'Coast',
        x: 12,
        y: 34,
        radius: 6,
        areaId: 'area:Harbor::Gate',
        areaName: 'Gate',
        summary: 'A rain-soaked gate.',
        imageUrl: 'https://images.example.test/harbor.jpg',
        exits: [{ id: 'area:Harbor::Pier', name: 'Pier', summary: 'A timber pier.' }],
        areas: [{
          id: 'area:Harbor::Gate',
          name: 'Gate',
          summary: 'A rain-soaked gate.',
          source: 'world-package',
          exits: [{ id: 'area:Harbor::Pier', name: 'Pier', summary: 'A timber pier.' }],
          sceneCharacters: [{
            id: 'npc:Ilya',
            name: 'Ilya',
            summary: 'The harbor watch officer.',
            portraitUrl: 'https://images.example.test/ilya.jpg',
            vitals: { current: 17, max: 20 },
            source: 'session'
          }]
        }, {
          id: 'area:Harbor::Pier',
          name: 'Pier',
          summary: 'A timber pier.',
          source: 'world-package',
          exits: [{ id: 'area:Harbor::Gate', name: 'Gate', summary: 'A rain-soaked gate.' }],
          sceneCharacters: []
        }],
        sceneCharacters: [{ id: 'npc:Mira', name: 'Mira' }, {
          id: 'npc:Ilya',
          name: 'Ilya',
          summary: 'The harbor watch officer.',
          portraitUrl: 'https://images.example.test/ilya.jpg',
          vitals: { current: 17, max: 20 },
          source: 'session'
        }]
      }]
    }
  });
}

test('hydration prepares a private candidate and advances visible revision exactly once', () => {
  const session = createSessionFixture();
  session.gm.lastTransactionId = 'tx:previous';
  const before = runtime.snapshot(session);
  const prepared = runtime.prepareHydratedSession(session, {
    id: session.world.id,
    title: 'Refreshed Fixture World'
  }, { now: '2026-07-21T02:00:00.000Z' });
  assert.deepEqual(runtime.snapshot(session), before);
  assert.equal(prepared.changed, true);
  assert.equal(prepared.candidate.gm.revision, before.gm.revision + 1);
  assert.equal(prepared.candidate.turn, before.turn);
  assert.equal(prepared.candidate.updatedAt, '2026-07-21T02:00:00.000Z');
  assert.equal(prepared.candidate.gm.lastTransactionId, 'tx:previous');
  runtime.applyHydratedSession(session, prepared);
  assert.equal(session.world.title, 'Refreshed Fixture World');
  assert.equal(session.gm.revision, before.gm.revision + 1);
});

test('no-op hydration leaves revision and timestamp unchanged', () => {
  const session = createSessionFixture();
  const before = runtime.snapshot(session);
  const prepared = runtime.prepareHydratedSession(session, {}, { now: '2026-07-21T02:00:00.000Z' });
  assert.equal(prepared.changed, false);
  runtime.applyHydratedSession(session, prepared);
  assert.deepEqual(runtime.snapshot(session), before);
});

test('failed candidate hydration cannot contaminate the active session', () => {
  const session = createSessionFixture();
  const before = runtime.snapshot(session);
  const brokenWorld = {
    id: session.world.id,
    title: 'Partially Refreshed',
    get premadeCharacters() { throw new Error('broken package projection'); }
  };
  assert.throws(() => runtime.prepareHydratedSession(session, brokenWorld), /broken package projection/);
  assert.deepEqual(runtime.snapshot(session), before);
});

test('active session owns world identity, player, location, scene entities, objective, and overlays', () => {
  const session = createSessionFixture();
  assert.deepEqual(runtime.validateSession(session), []);
  assert.equal(session.format, 'tas-session');
  assert.equal(session.world.version, '1.2.3');
  assert.equal(session.world.hash, 'abc123');
  assert.equal(session.player.name, 'Mira');
  assert.equal(session.player.gender, 'female');
  assert.equal(session.player.pronouns, '');
  assert.equal(session.player.portraitFocus, '44% 22%');
  assert.equal(session.player.traitEntries[0].description, 'Reads terrain and trouble.');
  assert.deepEqual(session.player.traitEntries[0].effects, [{ kind: 'skill', name: 'navigation', modifier: 5 }]);
  assert.deepEqual(session.player.progression, { level: 1, xp: 25, nextLevelXp: 1000 });
  assert.equal(session.player.attributes[0].value, 14);
  assert.equal(session.player.resources[0].max, 44);
  assert.equal(session.player.resources[0].color, '#52DB48');
  assert.deepEqual(session.player.statuses, ['Inspired']);
  assert.equal(session.player.skills[0].modifier, 5);
  assert.equal(session.player.skills[0].level, 2);
  assert.equal(session.player.skills[0].attribute, 'wisdom');
  assert.equal(Object.hasOwn(session.player.skills[0], 'sources'), false);
  assert.equal(session.player.abilities[0].name, 'Sea Legs');
  assert.equal(session.player.abilities[0].bonus, 5);
  assert.equal(session.player.abilities[0].cooldown, 3);
  assert.equal(session.player.items[0].quantity, 1);
  assert.equal(session.player.items[0].quality, 'Fine');
  assert.equal(session.player.items[0].qualityCount, 4);
  assert.equal(session.player.items[0].bonuses[0].value, 2);
  assert.equal(session.currentLocation.areaId, 'area:Harbor::Gate');
  assert.equal(session.currentLocation.exits[0].summary, 'A timber pier.');
  assert.equal(session.currentLocation.areas.length, 2);
  assert.equal(session.world.map.locations[0].name, 'Harbor');
  assert.equal(session.world.map.locations[0].radius, 6);
  assert.equal(session.world.map.regions[0].name, 'Coast');
  assert.deepEqual(session.world.map.coordinateBasis, { regionSize: 120, min: -60, max: 60, positiveY: 'north' });
  assert.equal(session.currentLocation.region, 'Coast');
  assert.equal(session.world.narrativePrompts.initialStart, 'Begin with the old harbor saying.');
  assert.deepEqual(session.scene.characterIds, []);
  assert.equal(runtime.findCharacter(session, 'npc:Mira'), session.player);
  assert.equal(session.objective.currentStep, 'Find the missing ship.');
  assert.deepEqual(session.overlays, { world: {}, session: {} });
});

test('world map preserves explicit Region image presentation without guessing missing art', () => {
  const session = createSessionFixture();
  session.world.map.regions[0].imageFocus = '25% 70%';
  session.world.map.regions.push({
    id: 'region:Inland',
    name: 'Inland',
    realm: 'Surface',
    x: 3,
    y: 1,
    visibility: 'known'
  });

  const normalized = runtime.normalizeSession(runtime.snapshot(session));
  assert.equal(normalized.world.map.regions[0].imageUrl, 'https://images.example.test/coast.jpg');
  assert.equal(normalized.world.map.regions[0].imageFocus, '25% 70%');
  assert.equal(normalized.world.map.regions[1].imageUrl, '');
  assert.equal(normalized.world.map.regions[1].imageFocus, '50% 50%');
});

test('world presentation normalizes V36 nested Region, Location, and Area images', () => {
  const input = createSessionFixture();
  input.world.map.regions[0].imageUrl = '';
  delete input.world.map.regions[0].imageFocus;
  input.world.map.regions[0].images = { map: { imageUrl: 'https://images.example.test/v36-region.jpg', focus: { x: 30, y: 80 } } };
  input.world.map.locations[0].imageUrl = '';
  delete input.world.map.locations[0].imageFocus;
  input.world.map.locations[0].images = { establishingShot: { imageUrl: 'https://images.example.test/v36-location.jpg', focus: 'left top' } };
  input.world.map.locations[0].areas = [{ id: 'area:harbor::gate', name: 'Gate', images: { establishingShot: { imageUrl: 'https://images.example.test/v36-map-area.jpg', crop: { focus: { x: 35, y: 65 } } } } }];
  input.currentLocation.areas[0].images = { establishingShot: { imageUrl: 'https://images.example.test/v36-area.jpg', crop: { focus: { x: 55, y: 25 } } } };
  delete input.currentLocation.areas[0].imageFocus;
  const normalized = runtime.normalizeSession(input);
  assert.equal(normalized.world.map.regions[0].imageUrl, 'https://images.example.test/v36-region.jpg');
  assert.equal(normalized.world.map.regions[0].imageFocus, '30% 80%');
  assert.equal(normalized.world.map.locations[0].imageUrl, 'https://images.example.test/v36-location.jpg');
  assert.equal(normalized.currentLocation.areas[0].imageUrl, 'https://images.example.test/v36-area.jpg');
  assert.equal(normalized.currentLocation.areas[0].imageFocus, '55% 25%');
  assert.equal(normalized.world.map.locations[0].areas[0].imageUrl, 'https://images.example.test/v36-map-area.jpg');
  assert.equal(normalized.world.map.locations[0].areas[0].imageFocus, '35% 65%');
});

test('location candidates stay hidden until the narrative reveals them', () => {
  const session = createSessionFixture();
  assert.deepEqual(runtime.foregroundCharacters(session).map(character => character.id), ['premade-character:mira']);
  assert.deepEqual(runtime.sceneCharacterCandidates(session).map(character => character.id), ['npc:Ilya']);
  assert.deepEqual(runtime.revealSceneCharacters(session, ['npc:Ilya']).map(character => character.id), ['npc:Ilya']);
  assert.deepEqual(runtime.foregroundCharacters(session).map(character => character.id), ['premade-character:mira', 'npc:Ilya']);
  assert.equal(runtime.findCharacter(session, 'npc:Ilya').source, 'session');
  assert.equal(runtime.findCharacter(session, 'npc:missing'), null);
});

test('legacy character summaries become universal hard facts and capability limits', () => {
  const session = createSessionFixture();
  const area = session.currentLocation.areas.find(entry => entry.id === 'area:Harbor::Gate');
  area.sceneCharacters.push({
    id: 'npc:patient',
    name: 'Patient',
    role: 'High elf',
    summary: '被神经束固定在手术椅上，只有微弱反射，无法移动、说话或回应外界。'
  });

  const patient = runtime.sceneCharacterCandidates(session).find(character => character.id === 'npc:patient');
  assert.equal(patient.role, 'High elf');
  assert.match(patient.hardFacts[0], /无法移动、说话或回应外界/);
  assert.deepEqual(patient.capabilities, { canMove: false, canSpeak: false, canRespond: false });

  runtime.revealSceneCharacters(session, ['npc:patient']);
  const foreground = runtime.foregroundCharacters(session).find(character => character.id === 'npc:patient');
  assert.equal(foreground.role, 'High elf');
  assert.match(foreground.hardFacts[0], /无法移动、说话或回应外界/);
  assert.deepEqual(foreground.capabilities, { canMove: false, canSpeak: false, canRespond: false });

  const restored = runtime.normalizeSession(runtime.snapshot(session));
  assert.deepEqual(runtime.findCharacter(restored, 'npc:patient').capabilities, {
    canMove: false,
    canSpeak: false,
    canRespond: false
  });
});

test('committed narrative records round-trip through the unified save payload', () => {
  const session = createSessionFixture();
  runtime.recordNarrative(session, {
    turn: 0,
    kind: 'opening',
    text: 'Rain crosses the harbor gate.',
    blocks: [{ type: 'narration', text: 'Rain crosses the harbor gate.' }],
    createdAt: '2026-07-19T08:01:00.000Z'
  });
  runtime.recordNarrative(session, {
    turn: 1,
    action: 'Ask Ilya about the ship.',
    text: 'Ilya points toward the pier.',
    blocks: [{ type: 'dialogue', speakerId: 'npc:Ilya', text: 'Try the pier.' }],
    settlements: [{ id: 'settlement-1', kind: 'item', heading: 'Item gained · Harbor token', text: 'Harbor token ×1 was added.' }],
    createdAt: '2026-07-19T08:02:00.000Z'
  });
  const payload = runtime.buildSavePayload(session);
  assert.equal(payload.worldId, 'fixture-world');
  assert.equal(payload.worldVersion, '1.2.3');
  assert.equal(payload.worldHash, 'abc123');
  assert.equal(payload.currentTurn, 1);
  assert.equal(payload.currentLocationId, 'location:Harbor');
  assert.equal(payload.currentAreaId, 'area:Harbor::Gate');
  assert.equal(payload.state.narrative.records.length, 2);
  assert.equal(payload.state.narrative.records[1].blocks[0].speakerId, 'npc:Ilya');
  assert.equal(payload.state.narrative.records[1].settlements[0].kind, 'item');
  assert.deepEqual(runtime.validateSession(runtime.normalizeSession(payload.state)), []);
});

test('Session v2 save summaries keep Location and optional Area identities separate', () => {
  const session = sessionV2.createSessionV2({
    sessionId: 'session:v2-summary', timestamp: '2026-07-21T00:00:00Z',
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Player' }, actorInstances: [],
    locationState: { currentLocationId: 'location:harbor', currentAreaId: 'area:gate', visitedAreaIds: ['area:gate'], discoveredLocationIds: ['location:harbor'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:gate', actorInstanceIds: [], unresolvedEventIds: [] }, quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
  const nested = runtime.buildSavePayload(session);
  assert.equal(nested.currentLocationId, 'location:harbor');
  assert.equal(nested.currentAreaId, 'area:gate');

  session.locationState.currentLocationId = 'location:road';
  session.locationState.currentAreaId = '';
  session.scene.areaId = '';
  const simple = runtime.buildSavePayload(session);
  assert.equal(simple.currentLocationId, 'location:road');
  assert.equal(simple.currentAreaId, null);
});

test('legacy setup drafts migrate without restoring prototype state', () => {
  const migrated = runtime.normalizeSession({
    id: 'legacy-session',
    createdAt: '2026-07-19T07:00:00.000Z',
    turn: 2,
    world: { id: 'legacy-world', key: 'legacy-world', title: 'Legacy', worldVersion: '0.7.2', hash: 'legacy-hash' },
    character: { id: 'legacy-player', name: 'Rael', description: 'A traveling mage.' },
    storyStart: {
      id: 'story-start:legacy',
      name: 'Old Opening',
      locationNames: ['Hillhome'],
      locationAreaNames: ['Hearthhome']
    },
    narrativeTail: 'The kettle is warm.',
    history: [{ turn: 2, action: 'Open the door.', narrative: 'Rain waits outside.' }]
  });
  assert.equal(migrated.player.name, 'Rael');
  assert.equal(migrated.currentLocation.name, 'Hillhome');
  assert.equal(migrated.currentLocation.areaName, 'Hearthhome');
  assert.equal(migrated.narrative.records[0].text, 'Rain waits outside.');
  assert.deepEqual(runtime.validateSession(migrated), []);
});

test('installed world details hydrate older premade sessions and legacy gender values', () => {
  const raw = createSessionFixture();
  raw.player.gender = '';
  raw.player.pronouns = 'female';
  raw.player.traitEntries = [{ id: 'trait:Scout', name: 'Scout' }];
  raw.player.progression = null;
  raw.player.attributes = [];
  raw.player.resources = [];
  raw.player.skills = [];
  raw.player.abilities = [];
  raw.player.items = [];
  raw.currentLocation.exits[0].summary = '';
  const session = runtime.normalizeSession(raw);
  runtime.revealSceneCharacters(session, ['npc:Ilya']);
  runtime.hydrateSession(session, {
    id: 'fixture-world',
    title: 'Fixture World',
    worldVersion: '1.2.4',
    sourceHash: 'abc456',
    worldMap: {
      regions: [{ id: 'region:Coast', name: 'Coast', realm: 'Surface', x: 3, y: -2, visibility: 'known' }],
      locations: [{ id: 'location:Harbor', name: 'Harbor', region: 'Coast', x: 40, y: 50, radius: 8, visibility: 'known' }]
    },
    premadeCharacters: [{
      id: 'premade-character:mira',
      name: 'Mira',
      gender: 'female',
      traitEntries: [{
        id: 'trait:Scout',
        name: 'Scout',
        description: 'Reads terrain.',
        effects: [{ kind: 'skill', name: 'navigation', modifier: 5 }]
      }],
      progression: { level: 1, xp: 0, nextLevelXp: 1000 },
      attributes: [{ id: 'attribute:dexterity', name: 'dexterity', value: 14 }],
      resources: [{ id: 'resource:stamina', name: 'stamina', current: 44, max: 44 }],
      skills: [{ id: 'skill:navigation', name: 'navigation', modifier: 5 }],
      abilities: [{ id: 'ability:Sea Legs', name: 'Sea Legs' }],
      items: [{ id: 'item-type:Compass', name: 'Compass', quantity: 1 }]
    }],
    storyStarts: [{ locations: [{
      id: 'location:Harbor',
      areaId: 'area:Harbor::Gate',
      areaName: 'Gate',
      summary: 'The gate has been rebuilt.',
      exits: [{ id: 'area:Harbor::Pier', name: 'Pier', summary: 'A timber pier.' }],
      areas: [{
        id: 'area:Harbor::Gate',
        name: 'Gate',
        summary: 'The gate has been rebuilt.',
        source: 'world-package',
        exits: [{ id: 'area:Harbor::Pier', name: 'Pier', summary: 'A timber pier.' }],
        sceneCharacters: [{ id: 'npc:Watch', name: 'Watch', vitals: { current: 8, max: 10 }, source: 'current-area' }]
      }, {
        id: 'area:Harbor::Pier',
        name: 'Pier',
        summary: 'A timber pier.',
        source: 'world-package',
        exits: [{ id: 'area:Harbor::Gate', name: 'Gate' }],
        sceneCharacters: []
      }]
    }] }]
  });
  assert.equal(session.player.gender, 'female');
  assert.equal(session.player.pronouns, '');
  assert.equal(session.player.traitEntries[0].description, 'Reads terrain.');
  assert.deepEqual(session.player.traitEntries[0].effects, [{ kind: 'skill', name: 'navigation', modifier: 5 }]);
  assert.equal(session.player.skills[0].name, 'navigation');
  assert.equal(session.player.progression.nextLevelXp, 1000);
  assert.equal(session.player.attributes[0].value, 14);
  assert.equal(session.player.resources[0].current, 44);
  assert.equal(session.player.abilities[0].name, 'Sea Legs');
  assert.equal(session.player.items[0].name, 'Compass');
  assert.equal(session.currentLocation.exits[0].summary, 'A timber pier.');
  assert.equal(session.currentLocation.summary, 'The gate has been rebuilt.');
  assert.equal(session.world.version, '1.2.4');
  assert.equal(session.world.hash, 'abc456');
  assert.equal(session.world.map.locations[0].x, 40);
  assert.equal(session.world.map.locations[0].radius, 8);
  assert.equal(session.world.map.regions[0].x, 3);
  assert.deepEqual(session.scene.characterIds, ['npc:Ilya']);
  assert.equal(runtime.findCharacter(session, 'npc:Watch'), null);
});

test('local map follows package paths, travel, and session-created scenes without a static layout', () => {
  const session = createSessionFixture();
  let graph = runtime.locationGraph(session);
  assert.equal(graph.current.id, 'area:Harbor::Gate');
  assert.deepEqual(graph.edges, [{ from: 'area:Harbor::Gate', to: 'area:Harbor::Pier' }]);
  assert.deepEqual(graph.exits.map(area => area.id), ['area:Harbor::Pier']);

  const destination = runtime.travelToArea(session, 'area:Harbor::Pier', '2026-07-19T08:05:00.000Z');
  assert.equal(destination.name, 'Pier');
  assert.equal(session.currentLocation.areaName, 'Pier');
  assert.deepEqual(session.scene.characterIds, []);

  runtime.upsertLocationArea(session, {
    id: 'area:Harbor::Warehouse',
    name: 'Warehouse',
    summary: 'A warehouse discovered during play.',
    sceneCharacters: [{ id: 'npc:Clerk', name: 'Clerk', source: 'session' }]
  }, { connectFrom: 'area:Harbor::Pier' });
  graph = runtime.locationGraph(session);
  assert.ok(graph.nodes.some(area => area.id === 'area:Harbor::Warehouse'));
  assert.ok(graph.edges.some(edge => [edge.from, edge.to].includes('area:Harbor::Warehouse')));
  assert.deepEqual(graph.exits.map(area => area.id).sort(), ['area:Harbor::Gate', 'area:Harbor::Warehouse']);
  runtime.travelToArea(session, 'area:Harbor::Warehouse');
  assert.deepEqual(session.scene.characterIds, []);
  assert.deepEqual(runtime.sceneCharacterCandidates(session).map(character => character.id), ['npc:Clerk']);
  runtime.revealSceneCharacters(session, ['npc:Clerk']);
  assert.deepEqual(session.scene.characterIds, ['npc:Clerk']);

  const restored = runtime.normalizeSession(runtime.snapshot(session));
  assert.ok(runtime.locationGraph(restored).nodes.some(area => area.id === 'area:Harbor::Warehouse'));
  assert.deepEqual(restored.scene.characterIds, ['npc:Clerk']);
});

test('local map layout is deterministic, current-independent, and prefers canonical coordinates', () => {
  const graphNodes = [
    { id: 'area:a', name: 'A', exits: [{ id: 'area:b' }] },
    { id: 'area:b', name: 'B', exits: [{ id: 'area:a' }, { id: 'area:c' }] },
    { id: 'area:c', name: 'C', exits: [{ id: 'area:b' }] }
  ];
  const graphEdges = [{ from: 'area:a', to: 'area:b' }, { from: 'area:b', to: 'area:c' }];
  const first = runtime.stableAreaMapLayout(graphNodes, graphEdges, { rootId: 'area:a' });
  const reloaded = runtime.stableAreaMapLayout(
    JSON.parse(JSON.stringify(graphNodes)),
    JSON.parse(JSON.stringify(graphEdges)),
    { rootId: 'area:a' }
  );
  assert.deepEqual(reloaded, first);
  assert.deepEqual(first['area:a'], { x: 50, y: 50, source: 'graph' });

  const coordinates = runtime.stableAreaMapLayout([
    { id: 'area:left', name: 'Left', x: -2, y: 0 },
    { id: 'area:right', name: 'Right', x: 2, y: 0 }
  ], [], { rootId: 'area:right' });
  assert.equal(coordinates['area:left'].source, 'coordinates');
  assert.ok(coordinates['area:left'].x < coordinates['area:right'].x);
  assert.equal(coordinates['area:left'].y, coordinates['area:right'].y);
});

test('normalization drops package-inferred scene characters from affected local sessions', () => {
  const raw = createSessionFixture();
  raw.scene.characters.push({
    id: 'npc:guessed',
    name: 'Guessed NPC',
    source: 'story-start'
  });
  raw.scene.characterIds.push('npc:guessed');
  const normalized = runtime.normalizeSession(raw);
  assert.deepEqual(normalized.scene.characterIds, []);
  assert.equal(runtime.findCharacter(normalized, 'npc:guessed'), null);
});

test('normalization drops the leaked world-package instruction fallback', () => {
  const raw = createSessionFixture();
  raw.narrative = {
    tail: 'Mira已经来到Gate。MYSTERY: supervise the initiate. 请描述你准备做的第一件事。',
    records: [{
      id: 'record-0',
      turn: 0,
      kind: 'opening',
      text: 'Mira已经来到Gate。MYSTERY: supervise the initiate. 请描述你准备做的第一件事。'
    }]
  };
  const normalized = runtime.normalizeSession(raw);
  assert.deepEqual(normalized.narrative.records, []);
  assert.equal(normalized.narrative.tail, '');
});

test('portrait focus is constrained and world compatibility checks version and hash', () => {
  assert.equal(runtime.imageFocus('20% 30%'), '20% 30%');
  assert.equal(runtime.imageFocus({ x: 140, y: -20 }), '100% 0%');
  assert.equal(runtime.imageFocus('url(javascript:alert(1))'), '50% 35%');
  const session = createSessionFixture();
  assert.equal(runtime.checkWorldCompatibility(session, { id: 'fixture-world', worldVersion: '1.2.3', sourceHash: 'abc123' }).compatible, true);
  assert.equal(runtime.checkWorldCompatibility(session, { id: 'fixture-world', worldVersion: '1.2.3', sourceHash: 'changed' }).compatible, false);
  assert.equal(runtime.checkWorldCompatibility(session, { id: 'fixture-world', worldVersion: '2.0.0', sourceHash: 'abc123' }).compatible, false);
  assert.equal(runtime.checkWorldCompatibility(session, { id: 'fixture-world', worldVersion: '1.2.3' }).compatible, false);
});

test('an explicitly cleared objective stays cleared after normalization', () => {
  const session = createSessionFixture();
  session.objective = null;
  assert.equal(runtime.normalizeSession(session).objective, null);
});

function materializePlayer(character, timestamp = '2026-08-01T00:00:00.000Z') {
  return runtime.materializePlayerV2(character, { timestamp });
}

function v2SessionWithPlayer(player) {
  return runtime.createSessionV2({
    sessionId: 'session:materialized-player', timestamp: '2026-08-01T00:00:00.000Z',
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player, actorInstances: [],
    locationState: { currentLocationId: 'location:home', currentAreaId: 'area:home', visitedAreaIds: ['area:home'], discoveredLocationIds: ['location:home'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:home', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

test('materializePlayerV2 preserves a full premade player without inventing rule defaults', () => {
  const character = {
    id: 'premade:mira', templateId: 'premade:mira', replacesNpcId: 'npc:Mira', name: 'Mira', gender: 'female', pronouns: 'she/her', background: 'Scout', archetype: 'Ranger',
    traits: [{ id: 'trait:scout', name: 'Scout' }], attributes: [{ id: 'attribute:focus', name: 'Focus', value: 3 }], resources: [{ id: 'resource:health', name: 'Health', current: 8, min: 0, max: 10 }],
    skills: [{ id: 'skill:track', name: 'Track', level: 2 }], abilities: [{ id: 'ability:trail', name: 'Trail Sense' }], progression: { level: 2, xp: 10, nextLevelXp: 100 },
    inventory: [{ itemTemplateId: 'item-type:Compass', name: 'Compass', quantity: 1 }]
  };
  const result = materializePlayer(character);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.player.id, character.id);
  assert.equal(result.player.templateId, character.templateId);
  assert.equal(result.player.replacesNpcId, 'npc:Mira');
  assert.equal(result.player.gender, 'female');
  assert.equal(result.player.pronouns, 'she/her');
  assert.equal(result.player.background, 'Scout');
  assert.equal(result.player.archetype, 'Ranger');
  assert.deepEqual(result.player.traits, character.traits);
  assert.deepEqual(result.player.attributes, character.attributes);
  assert.deepEqual(result.player.resources, character.resources);
  assert.deepEqual(result.player.skills, character.skills);
  assert.deepEqual(result.player.abilities, character.abilities);
  assert.deepEqual(result.player.progression, character.progression);
  assert.notEqual(result.player.traits, character.traits);
});

test('materializePlayerV2 makes a custom empty player explicit without guessing template or progression', () => {
  const result = materializePlayer({ id: 'character:custom', name: 'Custom', archetype: 'Wanderer' });
  assert.equal(result.player.id, 'character:custom');
  assert.equal(result.player.name, 'Custom');
  assert.equal(result.player.archetype, 'Wanderer');
  assert.equal(Object.hasOwn(result.player, 'templateId'), false);
  assert.equal(Object.hasOwn(result.player, 'replacesNpcId'), false);
  assert.equal(result.player.progression, null);
  for (const key of ['traits', 'attributes', 'resources', 'skills', 'abilities', 'inventory', 'equipment']) assert.deepEqual(result.player[key], []);
});

test('materializePlayerV2 aggregates inventory with stable migration stack ids and shared metadata only', () => {
  const compassId = 'item-type:Compass';
  const first = {
    itemTemplateId: compassId, name: 'Compass', quantity: 1, description: 'Brass needle.', category: 'Tool', level: 5, rank: 'Veteran', quality: 'Fine', rarity: 'Rare', qualityKey: 'fine', qualityIndex: 1, qualityCount: 4, qualityColor: '#cc0',
    effects: [{ kind: 'navigation', value: 1 }], bonuses: [{ kind: 'skill', value: 1 }], armor: 0, damage: '1d4', sourceRefs: ['source:compass'], provenance: { source: 'library' }
  };
  const second = { ...structuredClone(first), quantity: 2 };
  const result = materializePlayer({ id: 'premade:mira', name: 'Mira', inventory: [first, second] });
  const stack = result.player.inventory[0];
  assert.equal(result.player.inventory.length, 1);
  assert.equal(stack.itemTemplateId, compassId);
  assert.equal(stack.quantity, 3);
  assert.equal(stack.stackId, 'stack:000069-000074-000065-00006d-00002d-000074-000079-000070-000065-00003a-000043-00006f-00006d-000070-000061-000073-000073');
  assert.equal(stack.data.quality, 'Fine');
  assert.equal(stack.data.level, 5);
  assert.equal(stack.data.rank, 'Veteran');
  assert.equal(stack.data.rarity, 'Rare');
  assert.equal(stack.data.armor, 0);
  assert.equal(stack.data.damage, '1d4');
  assert.deepEqual(stack.data.effects, first.effects);
  assert.deepEqual(stack.data.legacyVariants, [first, second]);
  assert.deepEqual(materializePlayer({ id: 'premade:mira', name: 'Mira', inventory: [structuredClone(first), structuredClone(second)] }).player.inventory, result.player.inventory);

  const conflicted = materializePlayer({ id: 'premade:mira', name: 'Mira', inventory: [first, { ...structuredClone(second), quality: 'Relic' }] }).player.inventory[0];
  assert.equal(Object.hasOwn(conflicted.data, 'quality'), false);
  const levelConflict = materializePlayer({ id: 'premade:mira', name: 'Mira', inventory: [first, { ...structuredClone(second), level: 6 }] }).player.inventory[0];
  assert.equal(Object.hasOwn(levelConflict.data, 'level'), false);
  assert.equal(conflicted.data.legacyVariants.length, 2);
  const conflictPlayer = materializePlayer({ id: 'premade:mira', name: 'Mira', inventory: [first, { ...structuredClone(second), quality: 'Relic' }] }).player;
  const projected = runtime.projectSessionV2ToLegacy(v2SessionWithPlayer(conflictPlayer));
  assert.equal(Object.hasOwn(projected.player.items[0], 'quality'), false);
});

test('materializePlayerV2 resolves explicit equipment once and warns on unresolved references', () => {
  const character = {
    id: 'premade:mira', name: 'Mira', inventory: [{ itemTemplateId: 'item-type:Compass', name: 'Compass', quantity: 1 }],
    equipment: [{ itemTemplateId: 'item-type:Compass', slotId: null }, { id: 'item:missing', slotId: 'hand' }]
  };
  const result = materializePlayer(character, '2026-08-01T00:05:00.000Z');
  assert.equal(result.player.equipment.length, 1);
  assert.equal(result.player.equipment[0].stackId, result.player.inventory[0].stackId);
  assert.equal(result.player.equipment[0].slotId, null);
  assert.equal(result.player.equipment[0].equippedAt, '2026-08-01T00:05:00.000Z');
  assert.ok(result.warnings.some(warning => warning.code === 'initial-equipment-unresolved'));
});

test('materializePlayerV2 does not auto-equip starting inventory and accepts legacy items fallback', () => {
  const result = materializePlayer({
    id: 'premade:mira', name: 'Mira',
    items: [{ entityId: 'item-type:Lantern', name: 'Lantern', quantity: 1, equipped: false }],
    inventory: [{ itemTemplateId: 'item-type:Compass', name: 'Compass', quantity: 1 }]
  });
  assert.equal(result.player.inventory.length, 1);
  assert.equal(result.player.inventory[0].itemTemplateId, 'item-type:Compass');
  assert.deepEqual(result.player.equipment, []);
});

test('a materialized player validates and preserves core data through v2 save and reload normalization', () => {
  const result = materializePlayer({
    id: 'premade:mira', templateId: 'premade:mira', replacesNpc: 'npc:Mira', name: 'Mira', traits: [{ id: 'trait:scout', name: 'Scout' }], progression: { level: 1, xp: 0, nextLevelXp: 10 },
    inventory: [{ itemTemplateId: 'item-type:Compass', name: 'Compass', quantity: 1, equipped: true, slotId: 'hand' }]
  });
  const session = v2SessionWithPlayer(result.player);
  assert.equal(runtime.validateSessionV2(session).ok, true);
  const reloaded = runtime.normalizeSessionV2(JSON.parse(JSON.stringify(session)));
  assert.deepEqual(reloaded.player, session.player);
});

test('explicit health resource roles survive scene normalization and Player/ActorInstance save reload', () => {
  const health = {
    id: 'resource:health', name: 'Health', resourceRole: 'health', current: 8, min: 0, max: 10,
    sourceRefs: ['source:health'], provenance: { source: 'saved-resource' }, customField: 'preserve-me'
  };
  const unclassifiedHealthNamed = { id: 'resource:health-like', name: 'Health', current: 3, max: 4 };
  const legacySession = createSessionFixture();
  const actor = { id: 'npc:HealthActor', name: 'Health Actor', source: 'session', resources: [health, unclassifiedHealthNamed] };
  legacySession.currentLocation.areas[0].sceneCharacters.push(actor);
  legacySession.scene.characters.push(actor);
  legacySession.scene.characterIds.push(actor.id);
  const restoredLegacy = runtime.normalizeSession(runtime.snapshot(legacySession));
  const restoredActor = runtime.findCharacter(restoredLegacy, actor.id);
  assert.deepEqual(restoredActor.resources, [health, unclassifiedHealthNamed]);
  assert.equal(restoredActor.resources[0].resourceRole, 'health');
  assert.equal(Object.hasOwn(restoredActor.resources[1], 'resourceRole'), false);

  const playerResult = materializePlayer({ id: 'premade:mira', name: 'Mira', resources: [health, unclassifiedHealthNamed] });
  const session = v2SessionWithPlayer(playerResult.player);
  session.actorInstances = [{
    instanceId: 'actor:health', templateId: 'npc:HealthActor', name: 'Health Actor', presence: 'present',
    locationId: 'location:home', areaId: 'area:home', hardFacts: [],
    capabilities: { canMove: true, canSpeak: true, canRespond: true }, resources: [health, unclassifiedHealthNamed],
    statuses: [], relationships: {}, knowledge: []
  }];
  session.scene.actorInstanceIds = ['actor:health'];
  const payload = runtime.buildSavePayload(session);
  const reloaded = runtime.normalizeSessionV2(JSON.parse(JSON.stringify(payload.state)));
  assert.deepEqual(reloaded.player.resources, [health, unclassifiedHealthNamed]);
  assert.deepEqual(reloaded.actorInstances[0].resources, [health, unclassifiedHealthNamed]);
  assert.equal(reloaded.player.resources[0].resourceRole, 'health');
  assert.equal(reloaded.actorInstances[0].resources[0].resourceRole, 'health');
});
