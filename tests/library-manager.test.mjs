import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { createAiBridge } from "../scripts/ai-bridge.mjs";
import sessionRuntime from "../src/session-runtime.js";
import {
  duplicateSave,
  getWorldDetails,
  getWorldMap,
  getWorldSetup,
  getWorldStart,
  importExternalWorld,
  libraryStatus,
  listSaves,
  listWorlds,
  migrateSaveSnapshotV1ToV2,
  paginateWorldEntities,
  readSavePortraitAsset,
  readSaveSnapshot,
  resolveEffectiveAiTask,
  restoreSave,
  restoreWorld,
  SaveMigrationError,
  searchWorldEntities,
  trashSave,
  trashWorld,
  validateInstalledWorld,
  worldDependencySummary,
  writeSaveSnapshot,
} from "../scripts/library-manager.mjs";

const require = createRequire(import.meta.url);
const gmRuntime = require("../src/gm-runtime.js");

const v1Fixture = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "refactor", "session-v1-minimal.json"), "utf8"));

function createExternalFixture() {
  return {
    heroesVersion: 35,
    locationSettings: { regionSize: 120 },
    mods: [{ shortId: "library-fixture", version: 1 }],
    realms: {
      Coast: { name: "The Coast", basicInfo: "A stormy coast", known: true },
    },
    regions: {
      "Harbor Coast": {
        name: "Harbor Coast",
        realm: "Coast",
        known: true,
        basicInfo: "Rain-dark cliffs and crowded inlets.",
        imageUrl: "https://images.example.test/coast.jpg",
        x: 2,
        y: -1,
      },
      "V36 Reach": {
        name: "V36 Reach", realm: "Coast", known: true, basicInfo: "A nested-art region.", x: 3, y: 2,
        images: { map: { imageUrl: "https://images.example.test/v36-region.jpg", crop: { focus: { x: 61, y: 29 }, zoom: 125 } } },
      },
      "Broken Reach": {
        name: "Broken Reach", realm: "Coast", known: true, x: 4, y: 2,
        images: { map: { imageUrl: "javascript:alert(1)", crop: { focus: { x: 999, y: -3 } } } },
      },
    },
    locations: {
      Harbor: {
        name: "Harbor",
        realm: "Coast",
        region: "Harbor Coast",
        known: true,
        basicInfo: "A crowded harbor",
        images: { establishingShot: { imageUrl: "https://images.example.test/harbor.jpg", crop: { focus: { x: 44, y: 23 }, zoom: 110 } } },
        x: 12,
        y: 34,
        radius: 6,
        areas: {
          Gate: { description: "The rain-soaked gate", paths: ["Pier"], images: { establishingShot: { imageUrl: "https://images.example.test/gate.jpg", crop: { focus: { x: 37, y: 64 } } } } },
          Pier: { description: "A timber pier", paths: ["Gate"] },
        },
      },
    },
    npcs: {
      Ilya: {
        name: "Ilya",
        description: "The harbor watch officer waits at the gate.",
        known: true,
        currentLocation: "Harbor",
        currentArea: "Gate",
        type: "watch officer",
        authoritativeAliases: ["  Healer Qiao  ", "Healer Qiao", "Qiao", "   ", 7],
        properName: "Doctor Q.",
        aliases: ["Gate doctor"],
        nicknames: ["Raincoat"],
        titles: ["Harbor physician"],
        currentDesire: "Keep the gate calm.",
        speechGuidance: "Plainspoken and observant.",
        personality: ["patient"],
        relationships: { "player:trust": 2 },
        knowledge: ["The west pier closes at dusk."],
        gender: "female",
        portraitUrl: "https://images.example.test/ilya.png",
        portraitFocus: { x: 46, y: 24 },
        hpCurrent: 18,
        hpMax: 24,
      },
    },
    storyStarts: {
      Arrival: {
        name: "Arrival",
        description: "Enter the harbor.",
        storyStart: "The ship reaches the harbor. Ilya waits at the gate.",
        locations: ["Harbor"],
        locationAreas: ["Gate"],
        participants: [{
          actorTemplateId: "npc:Ilya",
          presence: "required",
          entryMode: "arrives-during-opening",
          sourceRefs: ["review:opening"],
        }],
        isDefault: true,
      },
    },
    premadeCharacters: {
      scout: {
        name: "Mira",
        description: "A harbor scout who knows every tide path.",
        gender: "female",
        traits: ["Sailor", "Scout"],
        portraitUrl: "https://images.example.test/mira.png",
        portraitFocus: "42% 18%",
      },
    },
    attributeSettings: {
      attributeNames: ["strength", "dexterity"],
      startingAttributeValue: 10,
      attributeStatModifiers: {
        strength: { type: "characterResources", amount: 1, variable: "health" },
        dexterity: { type: "characterResources", amount: 1, variable: "stamina" },
      },
    },
    progressionSettings: { startingCharacterLevelUpRequirement: 1000 },
    resourceSettings: {
      health: { name: "health", initialValue: 20, maxValue: 20, color: "#cc3344", isHealth: true },
      stamina: { name: "stamina", initialValue: 10, maxValue: 10, color: "#44cc66", isHealth: false },
    },
    itemSettings: {
      itemSlots: [{ slot: "Consumable", category: "Consumable", quantity: 3 }],
      itemQualities: {
        Plain: { value: "plain" },
        Fine: { value: "fine", colorHex: "#65c7bd" },
        Masterwork: { value: "masterwork" },
        Relic: { value: "relic" },
      },
    },
    traits: {
      Sailor: {
        name: "Sailor",
        description: "At home on decks and docks.",
        attributes: [{ attribute: "dexterity", modifier: 2 }],
        resources: [{ resource: "stamina", modifier: 5 }],
        skills: [{ skill: "navigation", modifier: 5 }],
        startingItems: [{ item: "Brass Compass", quantity: 1 }],
        abilities: ["Sea Legs"],
      },
      Scout: { name: "Scout", description: "Reads terrain and trouble." },
    },
    traitCategories: {
      Background: { name: "Background", maxSelections: 2, traits: ["Sailor", "Scout"] },
    },
    skills: {
      navigation: { name: "navigation", description: "Find a safe route.", type: "exploration", attribute: "wisdom" },
    },
    abilities: {
      "Sea Legs": { name: "Sea Legs", description: "Keep your footing on a moving deck.", bonus: 5, cooldown: 3 },
    },
    itemTypes: {
      "Brass Compass": { name: "Brass Compass", description: "A weathered but reliable compass.", category: "Tool", quality: "fine" },
    },
    characterArchetypes: {
      Wayfinder: { name: "Wayfinder", description: "A traveler who reads roads and weather." },
    },
    worldLore: {
      tides: { text: "The tide turns twice each day." },
    },
    aiInstructions: {
      generateStory: { custom: "Keep the harbor active." },
      generateInitialStart: { custom: "Always begin with the old harbor saying before introducing the player." },
    },
    narratorStyle: "Use direct, concrete sentences.",
  };
}

function createRoots(prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  return {
    root,
    worldsRoot: path.join(root, "worlds"),
    savesRoot: path.join(root, "saves"),
  };
}

test("local library imports, lists, searches, and fully validates a External world without a model call", () => {
  const roots = createRoots("tas-library-world-");
  try {
    const imported = importExternalWorld({
      worldsRoot: roots.worldsRoot,
      sourceText: JSON.stringify(createExternalFixture()),
      fileName: "Fixture World.json",
      id: "fixture-world",
      title: "Fixture World",
      worldVersion: "0.1.0",
      language: "en",
    });

    assert.equal(imported.validation.ok, true);
    assert.equal(imported.world.id, "fixture-world");
    assert.equal(imported.world.sourceFormat, "external");
    const manifestPath = path.join(roots.worldsRoot, "fixture-world", "manifest.json");
    const manifest = readJson(manifestPath);
    assert.equal(manifest.source.sourceFile, "Fixture World.json");
    manifest.recommendedContentRating = "teen";
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    assert.equal(getWorldSetup(roots.worldsRoot, "fixture-world").manifest.recommendedContentRating, "teen");

    const listed = listWorlds(roots.worldsRoot);
    assert.equal(listed.worlds.length, 1);
    assert.equal(listed.worlds[0].status, "ready");
    assert.equal(listed.worlds[0].compatibilityStatus, "needs-review");
    assert.equal(listed.worlds[0].mountable, true);
    assert.deepEqual(listed.worlds[0].storyStartSummary, { total: 1, playable: 1, blocked: 0 });

    const details = getWorldDetails(roots.worldsRoot, "fixture-world");
    assert.equal(details.manifest.recommendedContentRating, "teen");
    delete manifest.recommendedContentRating;
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    assert.equal(details.storyStarts[0].name, "Arrival");
    assert.equal(details.storyStarts[0].description, "Enter the harbor.");
    assert.equal(details.storyStarts[0].playable, true);
    assert.deepEqual(details.storyStarts[0].unavailableCodes, []);
    assert.deepEqual(details.storyStartSummary, { total: 1, playable: 1, blocked: 0 });
    assert.equal(details.storyStarts[0].locationImages[0].url, "https://images.example.test/harbor.jpg");
    assert.equal(details.storyStarts[0].locationImages[0].focus, "44% 23%");
    assert.equal(details.storyStarts[0].locations[0].areas[0].imageUrl, "https://images.example.test/gate.jpg");
    assert.equal(details.storyStarts[0].locations[0].areas[0].imageFocus, "37% 64%");
    assert.equal(details.worldMap.regions.find(region => region.id === "region:V36 Reach").imageUrl, "https://images.example.test/v36-region.jpg");
    assert.equal(details.worldMap.regions.find(region => region.id === "region:V36 Reach").imageFocus, "61% 29%");
    assert.equal(details.worldMap.regions.find(region => region.id === "region:Broken Reach").imageUrl, null);
    assert.equal(details.art.characters.find(character => character.id === "npc:Ilya").url, "https://images.example.test/ilya.png");
    assert.equal(details.storyStarts[0].locations[0].areaId, "area:Harbor::Gate");
    assert.deepEqual(details.storyStarts[0].locations[0].exits, [{
      id: "area:Harbor::Pier",
      name: "Pier",
      summary: "A timber pier",
    }]);
    assert.deepEqual(details.storyStarts[0].sceneCharacters.map(character => character.id), ["npc:Ilya"]);
    assert.deepEqual(details.storyStarts[0].sceneCharacters[0].authoritativeAliases, ["Healer Qiao", "Qiao"]);
    assert.equal(details.storyStarts[0].sceneCharacters[0].authoritativeAliases.includes("Doctor Q."), false);
    assert.deepEqual(details.storyStarts[0].sceneCharacters[0].vitals, { current: 18, max: 24 });
    assert.equal(details.storyStarts[0].sceneCharacters[0].currentDesire, "Keep the gate calm.");
    assert.equal(details.storyStarts[0].sceneCharacters[0].speechGuidance, "Plainspoken and observant.");
    assert.deepEqual(details.storyStarts[0].sceneCharacters[0].personality, ["patient"]);
    assert.equal(details.storyStarts[0].sceneCharacters[0].relationships["player:trust"], 2);
    assert.deepEqual(details.storyStarts[0].sceneCharacters[0].knowledge, ["The west pier closes at dusk."]);
    assert.equal(details.storyStarts[0].locations[0].areas.length, 2);
    assert.equal(details.storyStarts[0].locations[0].areas[0].name, "Gate");
    assert.deepEqual(details.storyStarts[0].locations[0].areas[0].sceneCharacters.map(character => character.id), ["npc:Ilya"]);
    assert.deepEqual(details.storyStarts[0].locations[0].areas[0].sceneCharacters[0].authoritativeAliases, ["Healer Qiao", "Qiao"]);
    assert.deepEqual(details.storyStarts[0].locations[0].areas[1].exits.map(exit => exit.id), ["area:Harbor::Gate"]);
    assert.equal(details.storyStarts[0].openingPrompt, "The ship reaches the harbor. Ilya waits at the gate.");
    assert.deepEqual(details.storyStarts[0].participants, [{
      actorTemplateId: "npc:Ilya",
      presence: "required",
      entryMode: "arrives-during-opening",
      sourceRefs: ["review:opening"],
    }]);
    assert.deepEqual(details.storyStarts[0].openingCharacters[0].authoritativeAliases, ["Healer Qiao", "Qiao"]);
    assert.equal(details.narrativePrompts.initialStart, "");
    assert.equal(details.narrativePrompts.narratorStyle, "Use direct, concrete sentences.");
    const storyTask = details.aiTaskRegistry.tasks.find(task => task.taskName === "generateStory");
    assert.deepEqual(storyTask.rawContent, { custom: "Keep the harbor active." });
    assert.equal(storyTask.source, "world-package");
    assert.equal(storyTask.validationStatus, "valid");
    assert.match(storyTask.sourceHash, /^[0-9a-f]{64}$/);
    assert.equal(details.description, "A stormy coast");
    assert.equal(details.cover, "https://images.example.test/harbor.jpg");
    assert.equal(details.premadeCharacters[0].name, "Mira");
    assert.equal(details.premadeCharacters[0].portraitUrl, "https://images.example.test/mira.png");
    assert.equal(details.premadeCharacters[0].portraitFocus, "42% 18%");
    assert.deepEqual(details.premadeCharacters[0].traits, ["Sailor", "Scout"]);
    assert.equal(details.premadeCharacters[0].traitEntries[0].description, "At home on decks and docks.");
    assert.equal(details.premadeCharacters[0].traitEntries[0].category, "Background");
    assert.deepEqual(details.premadeCharacters[0].traitEntries[0].effects, [
      { kind: "attribute", name: "dexterity", modifier: 2 },
      { kind: "resource", name: "stamina", modifier: 5 },
      { kind: "skill", name: "navigation", modifier: 5 },
    ]);
    assert.match(details.premadeCharacters[0].traitEntries[0].sourceRefs[0], /^external-v35#\/traits\/Sailor$/);
    assert.equal(details.premadeCharacters[0].traitEntries[0].provenance.entityId, "trait:Sailor");
    assert.deepEqual(details.premadeCharacters[0].progression, {
      level: 1,
      xp: 0,
      nextLevelXp: 1000,
      sourceRefs: ["external-v35#/progressionSettings/progressionSettings"],
      provenance: {
        entityId: "",
        grantEntityIds: [],
        sourceRefs: ["external-v35#/progressionSettings/progressionSettings"],
      },
    });
    assert.equal(details.premadeCharacters[0].attributes.find(entry => entry.name === "dexterity").value, 12);
    assert.equal(details.premadeCharacters[0].resources.find(entry => entry.name === "health").max, 30);
    assert.equal(details.premadeCharacters[0].resources.find(entry => entry.name === "stamina").max, 27);
    assert.equal(details.premadeCharacters[0].resources.find(entry => entry.name === "health").resourceRole, "health");
    assert.equal(Object.hasOwn(details.premadeCharacters[0].resources.find(entry => entry.name === "stamina"), "resourceRole"), false);
    assert.equal(details.premadeCharacters[0].skills[0].name, "navigation");
    assert.equal(details.premadeCharacters[0].skills[0].modifier, 5);
    assert.equal(Object.hasOwn(details.premadeCharacters[0].skills[0], "level"), false);
    assert.equal(details.premadeCharacters[0].skills[0].attribute, "wisdom");
    assert.match(details.premadeCharacters[0].skills[0].sourceRefs[0], /^external-v35#\/skills\/navigation$/);
    assert.equal(details.premadeCharacters[0].abilities[0].name, "Sea Legs");
    assert.equal(details.premadeCharacters[0].abilities[0].bonus, 5);
    assert.equal(details.premadeCharacters[0].abilities[0].cooldown, 3);
    assert.equal(details.premadeCharacters[0].items[0].name, "Brass Compass");
    assert.equal(details.premadeCharacters[0].items[0].quantity, 1);
    assert.equal(details.premadeCharacters[0].items[0].quality, "fine");
    assert.deepEqual(details.premadeCharacters[0].startingItems, details.premadeCharacters[0].items);
    assert.deepEqual(details.premadeCharacters[0].inventory, details.premadeCharacters[0].items);
    assert.deepEqual(details.premadeCharacters[0].equipment, []);
    assert.equal(details.characterArchetypes[0].name, "Wayfinder");
    assert.ok(details.art.locations.some(entry => entry.url === "https://images.example.test/harbor.jpg"));
    const harborRegion = details.worldMap.regions.find(region => region.id === "region:Harbor Coast");
    assert.equal(harborRegion.x, 2);
    assert.equal(harborRegion.imageUrl, "https://images.example.test/coast.jpg");
    assert.equal(details.worldMap.locations[0].id, "location:Harbor");
    assert.equal(details.worldMap.locations[0].region, "Harbor Coast");
    assert.equal(details.worldMap.locations[0].radius, 6);
    assert.equal(details.worldMap.locations[0].areas.length, 2);
    assert.deepEqual(details.worldMap.locations[0].areas[0].exits.map(exit => exit.id), ["area:Harbor::Pier"]);
    assert.deepEqual(details.worldMap.coordinateBasis, {
      regionSize: 120,
      min: -60,
      max: 60,
      positiveY: "north",
    });
    assert.ok(details.kinds.some(entry => entry.kind === "location"));
    assert.match(details.sourceHash, /^[a-f0-9]{64}$/);
    const setup = getWorldSetup(roots.worldsRoot, "fixture-world");
    assert.deepEqual(Object.keys(setup.worldMap),['regions']);
    assert.ok(setup.worldMap.regions.some(r=>r.id==='region:V36 Reach'));
    assert.equal(Object.hasOwn(setup, "art"), false);
    assert.equal(setup.storyStarts[0].locations[0].id,'location:Harbor');
    assert.equal(Object.hasOwn(setup.storyStarts[0].locations[0],'areas'),false);
    assert.equal(setup.storyStarts[0].playable, true);
    assert.deepEqual(setup.storyStartSummary, { total: 1, playable: 1, blocked: 0 });
    assert.equal(getWorldStart(roots.worldsRoot, "fixture-world", setup.storyStarts[0].id).name, "Arrival");
    const start = getWorldStart(roots.worldsRoot, "fixture-world", setup.storyStarts[0].id);
    assert.deepEqual(start.participants, details.storyStarts[0].participants);
    assert.deepEqual(start.openingCharacters[0].authoritativeAliases, ["Healer Qiao", "Qiao"]);
    assert.equal(getWorldMap(roots.worldsRoot, "fixture-world").locations[0].id, "location:Harbor");

    const entities = searchWorldEntities(roots.worldsRoot, "fixture-world", { query: "harbor", kind: "location" });
    assert.equal(entities.length, 1);
    assert.equal(entities[0].id, "location:Harbor");
    const sailorCatalogEntry = readJson(path.join(roots.worldsRoot, "fixture-world", "indexes", "entities.json"))
      .find(entry => entry.id === "trait:Sailor");
    const sailor = readJson(path.join(roots.worldsRoot, "fixture-world", sailorCatalogEntry.path));
    assert.deepEqual(sailor.data.categories, ["Background"]);
    assert.ok(sailor.references.some(reference => reference.targetId === "trait-category:Background" && reference.relation === "belongs-to"));
    const secondPage = paginateWorldEntities(roots.worldsRoot, "fixture-world", { limit: 1, page: 2 });
    assert.equal(secondPage.page, 2);
    assert.equal(secondPage.pageSize, 1);
    assert.ok(secondPage.total > 1);
    assert.equal(secondPage.entities.length, 1);
    const validation = validateInstalledWorld(roots.worldsRoot, "fixture-world");
    assert.equal(validation.ok, true);
    assert.equal(validation.mountable, true);
    assert.equal(validation.packageValid, true);
    assert.equal(validation.worldMountable, true);
    assert.deepEqual(validation.storyStartSummary, { total: 1, playable: 1, blocked: 0 });

    const renamedDirectory = "Renamed World 世界包";
    fs.renameSync(path.join(roots.worldsRoot, "fixture-world"), path.join(roots.worldsRoot, renamedDirectory));
    const renamedList = listWorlds(roots.worldsRoot);
    assert.equal(renamedList.worlds[0].key, renamedDirectory);
    assert.equal(renamedList.worlds[0].id, "fixture-world");
    assert.equal(getWorldDetails(roots.worldsRoot, renamedDirectory).id, "fixture-world");
    assert.equal(getWorldDetails(roots.worldsRoot, "fixture-world").key, renamedDirectory);
    assert.equal(searchWorldEntities(roots.worldsRoot, renamedDirectory, { query: "harbor", kind: "location" }).length, 1);
    assert.equal(validateInstalledWorld(roots.worldsRoot, renamedDirectory).ok, true);
    assert.equal(validateInstalledWorld(roots.worldsRoot, renamedDirectory).mountable, true);

    const trashedWorld = trashWorld(roots.worldsRoot, renamedDirectory);
    assert.equal(trashedWorld.originalKey, renamedDirectory);
    assert.equal(trashedWorld.trashed, true);
    assert.equal(listWorlds(roots.worldsRoot).worlds.length, 0);
    assert.equal(listWorlds(roots.worldsRoot).trash.length, 1);
    assert.equal(fs.existsSync(path.join(roots.worldsRoot, ".trash", trashedWorld.key, "manifest.json")), true);
    const restoredWorld = restoreWorld(roots.worldsRoot, trashedWorld.key);
    assert.equal(restoredWorld.key, renamedDirectory);
    assert.equal(listWorlds(roots.worldsRoot).trash.length, 0);

    const status = libraryStatus(roots);
    assert.equal(status.deterministic, true);
    assert.deepEqual(status.roots, { worlds: "worlds/", saves: "saves/" });
    assert.deepEqual(status.counts, { worlds: 1, worldTrash: 0, saves: 0, trash: 0 });
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("scene character aliases require an authoritativeAliases array", () => {
  const roots = createRoots("tas-library-authoritative-aliases-");
  try {
    const source = createExternalFixture();
    source.npcs.Ilya.authoritativeAliases = "Doctor Q.";
    importExternalWorld({
      worldsRoot: roots.worldsRoot,
      sourceText: JSON.stringify(source),
      fileName: "Invalid Alias Fixture.json",
      id: "invalid-alias-fixture",
      title: "Invalid Alias Fixture",
      worldVersion: "0.1.0",
      language: "en",
    });

    const start = getWorldStart(roots.worldsRoot, "invalid-alias-fixture", "story-start:Arrival");
    assert.deepEqual(start.sceneCharacters[0].authoritativeAliases, []);
    assert.deepEqual(start.openingCharacters[0].authoritativeAliases, []);
    assert.deepEqual(start.locations[0].areas[0].sceneCharacters[0].authoritativeAliases, []);
    assert.equal(start.sceneCharacters[0].authoritativeAliases.includes("Doctor Q."), false);
    assert.equal(start.sceneCharacters[0].authoritativeAliases.includes("Gate doctor"), false);
    assert.equal(start.sceneCharacters[0].authoritativeAliases.includes("Raincoat"), false);
    assert.equal(start.sceneCharacters[0].authoritativeAliases.includes("Harbor physician"), false);
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("health resource roles follow explicit settings for Player and scene Actor projections", () => {
  const cases = [
    {
      name: "sparse",
      resourceSettings: { health: { name: "health", initialValue: 20, maxValue: 20, color: "#cc3344" } },
      expected: [],
    },
    {
      name: "false",
      resourceSettings: {
        health: { name: "health", initialValue: 20, maxValue: 20, isHealth: false },
        stamina: { name: "stamina", initialValue: 10, maxValue: 10, isHealth: false },
      },
      expected: [],
    },
    {
      name: "one",
      resourceSettings: {
        health: { name: "health", initialValue: 20, maxValue: 20, isHealth: true },
        stamina: { name: "stamina", initialValue: 10, maxValue: 10, isHealth: false },
      },
      expected: ["health"],
    },
    {
      name: "multiple",
      resourceSettings: {
        health: { name: "health", initialValue: 20, maxValue: 20, isHealth: true },
        stamina: { name: "stamina", initialValue: 10, maxValue: 10, isHealth: true },
      },
      expected: ["health", "stamina"],
    },
  ];

  for (const entry of cases) {
    const roots = createRoots(`tas-library-health-${entry.name}-`);
    try {
      const source = createExternalFixture();
      source.resourceSettings = entry.resourceSettings;
      source.npcs.Ilya.resources = [
        { id: "resource:health", name: "health", current: 18, max: 24, sourceRefs: ["raw:actor-health"], provenance: { rawMarker: "actor-health" } },
        { id: "resource:stamina", name: "stamina", current: 8, max: 10, sourceRefs: ["raw:actor-stamina"], provenance: { rawMarker: "actor-stamina" } },
      ];
      importExternalWorld({
        worldsRoot: roots.worldsRoot,
        sourceText: JSON.stringify(source),
        fileName: `${entry.name}.json`,
        id: `health-${entry.name}`,
        title: `Health ${entry.name}`,
        worldVersion: "0.1.0",
        language: "en",
      });

      const details = getWorldDetails(roots.worldsRoot, `health-${entry.name}`);
      assert.deepEqual(details.resourceSettings, Object.fromEntries(Object.entries(entry.resourceSettings).map(([key, setting]) => [key, {
        name: setting.name,
        initialValue: setting.initialValue,
        maxValue: setting.maxValue,
        ...(Object.hasOwn(setting, "isHealth") ? { isHealth: setting.isHealth === true } : {})
      }])));
      assert.equal(Object.values(details.resourceSettings).some(setting => Object.hasOwn(setting, "usageInstructions")), false);
      assert.equal(JSON.stringify(details.resourceSettings).includes("rawMarker"), false);
      const playerResources = details.premadeCharacters[0].resources;
      const playerRoles = playerResources.filter(resource => resource.resourceRole === "health").map(resource => resource.name);
      assert.deepEqual(playerRoles, entry.expected, entry.name);
      assert.equal(playerResources.find(resource => resource.name === "health")?.color, entry.resourceSettings.health.color || undefined);
      assert.equal(playerResources.find(resource => resource.name === "health")?.provenance.entityId, "resource:health");
      assert.equal(playerResources.some(resource => resource.resourceRole && !entry.expected.includes(resource.name)), false);

      const actorResources = getWorldStart(roots.worldsRoot, `health-${entry.name}`, "story-start:Arrival").sceneCharacters[0].resources;
      const actorRoles = actorResources.filter(resource => resource.resourceRole === "health").map(resource => resource.name);
      assert.deepEqual(actorRoles, entry.expected, entry.name);
      assert.deepEqual(actorResources.find(resource => resource.name === "health")?.sourceRefs, ["raw:actor-health"]);
      assert.deepEqual(actorResources.find(resource => resource.name === "health")?.provenance, { rawMarker: "actor-health" });
    } finally {
      fs.rmSync(roots.root, { recursive: true, force: true });
    }
  }
});

test("Library resource projection reaches generated Scene Actor Health through the production GM path", () => {
  const roots = createRoots("tas-library-runtime-health-");
  try {
    const source = createExternalFixture();
    source.resourceSettings = {
      vitality: { name: "Vitality", initialValue: 11, maxValue: 17, isHealth: true },
      focus: { name: "Focus", initialValue: 4, maxValue: 9, isHealth: false, usageInstructions: "Do not project this text." }
    };
    importExternalWorld({
      worldsRoot: roots.worldsRoot,
      sourceText: JSON.stringify(source),
      fileName: "runtime-health.json",
      id: "runtime-health",
      title: "Runtime Health",
      worldVersion: "0.1.0",
      language: "en"
    });
    const world = getWorldDetails(roots.worldsRoot, "runtime-health");
    assert.deepEqual(world.resourceSettings, {
      vitality: { name: "Vitality", initialValue: 11, maxValue: 17, isHealth: true },
      focus: { name: "Focus", initialValue: 4, maxValue: 9, isHealth: false }
    });
    const session = sessionRuntime.createSessionV2({
      sessionId: "session:library-runtime-health",
      timestamp: "2026-08-07T08:00:00Z",
      worldRef: { id: "runtime-health", title: "Runtime Health", version: "0.1.0", hash: world.sourceHash, sourceLanguage: "en", narrativeLanguage: "en" },
      settings: { uiLanguage: "en", narrativeLanguage: "en", experienceFocus: "balanced", gameIntensity: "standard" },
      player: { id: "player", name: "Player", hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true }, traits: [], attributes: [], resources: [], statuses: [], skills: [], abilities: [], inventory: [] },
      actorInstances: [],
      locationState: { currentLocationId: "location:home", currentAreaId: "area:home", visitedAreaIds: ["area:home"], discoveredLocationIds: ["location:home"], sessionAreaOverlays: { "area:home": { name: "Home", locationName: "Home", summary: "A test area.", exits: [] } } },
      scene: { areaId: "area:home", actorInstanceIds: [], unresolvedEventIds: [] },
      quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
    });
    const context = {
      world,
      storyStart: {
        id: "story-start:test", name: "Test Opening", description: "A sentry enters the room.",
        startLocationId: "location:home", startAreaId: "area:home",
        locations: [{ id: "location:home", name: "Home", areas: [{ id: "area:home", name: "Home", sceneCharacters: [] }] }]
      }
    };
    const transaction = gmRuntime.beginTurnV2(session, { opening: true, now: "2026-08-07T08:00:01Z" }, sessionRuntime, context);
    const proposal = { ref: "proposal@sentry", name: "Sentry", role: "Door sentry", participantKind: "individual", sceneParticipant: true };
    const blockId = "block:1";
    const staged = gmRuntime.stageTurnV2(transaction, {
      turnPlan: { id: transaction.id }, renderedText: "The sentry steps through the doorway.",
      draft: {
        blocks: [{ id: blockId, type: "narration", text: "The sentry steps through the doorway.", characterActions: [{ characterId: proposal.ref, action: "enters the room" }] }],
        actorProposals: [proposal],
        afterScene: [{ actorId: proposal.ref, interactionMode: "present" }],
        sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
        evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, [blockId]]))
      }
    }, sessionRuntime, session);
    const actor = staged.nextSession.actorInstances.find(entry => entry.name === "Sentry");
    assert.ok(actor);
    assert.deepEqual(actor.resources, [{ id: "vitality", name: "Vitality", current: 11, max: 17, min: 0, resourceRole: "health" }]);
    assert.equal(staged.nextSession.scene.actorInstanceIds.includes(actor.instanceId), true);
    assert.equal(actor.resources.some(resource => resource.id === "focus"), false);
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("saved explicit health roles survive source settings without health metadata", () => {
  const roots = createRoots("tas-library-health-saved-");
  try {
    const source = createExternalFixture();
    source.resourceSettings = {
      health: { name: "health", initialValue: 20, maxValue: 20, isHealth: false },
      stamina: { name: "stamina", initialValue: 10, maxValue: 10 },
    };
    source.premadeCharacters.scout.resources = [{
      name: "health",
      resourceRole: "health",
      current: 7,
      max: 20,
      sourceRefs: ["save:player-health"],
      provenance: { saved: true },
    }];
    source.npcs.Ilya.resources = [{
      name: "health",
      resourceRole: "health",
      current: 6,
      max: 24,
      sourceRefs: ["save:actor-health"],
      provenance: { saved: true },
    }];
    importExternalWorld({
      worldsRoot: roots.worldsRoot,
      sourceText: JSON.stringify(source),
      fileName: "Saved Health.json",
      id: "saved-health",
      title: "Saved Health",
      worldVersion: "0.1.0",
      language: "en",
    });

    const details = getWorldDetails(roots.worldsRoot, "saved-health");
    const playerHealth = details.premadeCharacters[0].resources.find(resource => resource.name === "health");
    assert.equal(playerHealth.resourceRole, "health");
    const actorHealth = getWorldStart(roots.worldsRoot, "saved-health", "story-start:Arrival").sceneCharacters[0].resources[0];
    assert.equal(actorHealth.resourceRole, "health");
    assert.deepEqual(actorHealth.sourceRefs, ["save:actor-health"]);
    assert.deepEqual(actorHealth.provenance, { saved: true });
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("Library character materialization keeps only sourced rules and leaves conflicts unresolved", () => {
  const roots = createRoots("tas-library-character-authority-");
  try {
    const source = createExternalFixture();
    source.attributeSettings.attributeNames = ["strength", "dexterity"];
    source.resourceSettings.resolve = { name: "resolve", initialValue: 0, maxValue: 0 };
    source.traits.Sailor.startingItems[0].quality = "fine";
    source.traits.Scout = {
      name: "Scout", description: "Reads terrain and trouble.",
      skills: [{ skill: "stealth", modifier: 3 }], abilities: ["Trail Sense"],
      startingItems: [{ item: "Lantern", quantity: 1, quality: "plain" }],
    };
    source.skills.stealth = { name: "stealth", description: "Move unseen.", type: "exploration", attribute: "dexterity" };
    source.abilities["Trail Sense"] = { name: "Trail Sense", description: "Notice disturbed ground." };
    source.itemTypes.Lantern = { name: "Lantern", description: "A shuttered lamp.", category: "Tool", quality: "plain", slot: "hands" };
    source.skillSettings = { startingXPToLevelUpSkill: 100 };
    source.traitCategories.Class = { name: "Class", maxSelections: 1, traits: ["Scout"] };
    Object.assign(source.progressionSettings, { startingCharacterLevel: 2, startingCharacterXp: 5, startingCharacterLevelUpRequirement: 50 });
    Object.assign(source.premadeCharacters.scout, {
      pronouns: "she/her",
      attributes: [{ name: "dexterity", base: 11, modifier: 1 }],
      resources: [{ name: "resolve", initial: 0, max: 0 }],
      skills: [{ skill: "navigation", modifier: 1, level: 2 }, { skill: "unknown", level: 9 }],
      abilities: [{ ability: "Trail Sense" }],
      startingItems: [{ item: "Brass Compass", quantity: 1, quality: "relic" }, { item: "Lantern", quantity: 1, quality: "plain" }],
      inventory: [{ item: "Lantern", quantity: 1, quality: "plain", equipped: true, slotId: null }],
    });
    importExternalWorld({ worldsRoot: roots.worldsRoot, sourceText: JSON.stringify(source), fileName: "Authority.json", id: "authority", title: "Authority", worldVersion: "0.1.0", language: "en" });
    const premade = getWorldDetails(roots.worldsRoot, "authority").premadeCharacters[0];
    assert.equal(premade.templateId, "premade-character:scout");
    assert.equal(premade.pronouns, "she/her");
    assert.equal(premade.traitEntries.length, 2);
    assert.equal(premade.attributes.find(entry => entry.name === "dexterity").value, 14);
    assert.equal(premade.resources.find(entry => entry.name === "resolve").current, 0);
    assert.equal(premade.resources.find(entry => entry.name === "resolve").max, 0);
    assert.deepEqual(premade.progression.level, 2);
    assert.equal(premade.archetypeName, "Scout");
    assert.equal(premade.skills.find(entry => entry.name === "navigation").modifier, 6);
    assert.equal(premade.skills.find(entry => entry.name === "navigation").level, 2);
    assert.equal(premade.skills.find(entry => entry.name === "navigation").xp, 0);
    assert.equal(premade.skills.find(entry => entry.name === "navigation").nextLevelXp, 100);
    assert.equal(premade.skills.some(entry => entry.name === "unknown"), false);
    assert.equal(premade.skills.find(entry => entry.name === "stealth").level, 3);
    assert.equal(premade.skills.find(entry => entry.name === "stealth").xp, 0);
    assert.equal(premade.skills.find(entry => entry.name === "stealth").nextLevelXp, 100);
    assert.equal(Object.hasOwn(premade.abilities.find(entry => entry.name === "Trail Sense"), "level"), false);
    assert.equal(Object.hasOwn(premade.abilities.find(entry => entry.name === "Trail Sense"), "cooldown"), false);
    const compass = premade.inventory.find(entry => entry.itemTemplateId === "item-type:Brass Compass");
    assert.equal(compass.quantity, 2);
    assert.equal(Object.hasOwn(compass, "quality"), false);
    assert.deepEqual(new Set(compass.legacyVariants.map(variant => variant.quality)), new Set(["fine", "relic"]));
    const lantern = premade.inventory.find(entry => entry.itemTemplateId === "item-type:Lantern");
    assert.equal(lantern.quantity, 3);
    assert.equal(lantern.quality, "plain");
    assert.equal(lantern.slot, "hands");
    assert.ok(lantern.sourceRefs.some(ref => ref.includes("/itemTypes/Lantern")));
    assert.ok(lantern.provenance.grantEntityIds.includes("premade-character:scout"));
    assert.equal(premade.equipment.length, 1);
    assert.equal(premade.equipment[0].itemTemplateId, "item-type:Lantern");
    assert.equal(premade.equipment[0].slotId, null);
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("Library leaves Attribute value and progression absent when their complete sources are missing", () => {
  const roots = createRoots("tas-library-character-absent-");
  try {
    const source = createExternalFixture();
    delete source.attributeSettings.startingAttributeValue;
    importExternalWorld({ worldsRoot: roots.worldsRoot, sourceText: JSON.stringify(source), fileName: "Absent.json", id: "absent", title: "Absent", worldVersion: "0.1.0", language: "en" });
    const premade = getWorldDetails(roots.worldsRoot, "absent").premadeCharacters[0];
    const dexterity = premade.attributes.find(entry => entry.name === "dexterity");
    assert.equal(dexterity.modifier, 2);
    assert.equal(Object.hasOwn(dexterity, "base"), false);
    assert.equal(Object.hasOwn(dexterity, "value"), false);
    assert.equal(premade.progression.level, 1);
    assert.equal(premade.progression.xp, 0);
    assert.equal(premade.progression.nextLevelXp, 1000);
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("Library hydrates premade progression and skill state from imported External character snapshots", () => {
  const roots = createRoots("tas-library-character-snapshot-");
  try {
    const source = createExternalFixture();
    source.skillSettings = { startingXPToLevelUpSkill: 100, additionalXPRequiredPerSkillLevel: 40 };
    source.characters = {
      Mira: {
        characterName: "Mira",
        characterLevel: 3,
        characterXP: 25,
        characterXPToNextLevel: 1000,
        skills: {
          navigation: { level: 7, xp: 12, xpToNextLevel: 321 },
        },
      },
    };
    importExternalWorld({ worldsRoot: roots.worldsRoot, sourceText: JSON.stringify(source), fileName: "Snapshot.json", id: "snapshot", title: "Snapshot", worldVersion: "0.1.0", language: "en" });
    const premade = getWorldDetails(roots.worldsRoot, "snapshot").premadeCharacters[0];
    assert.deepEqual(premade.progression.level, 3);
    assert.deepEqual(premade.progression.xp, 25);
    assert.deepEqual(premade.progression.nextLevelXp, 1000);
    const navigation = premade.skills.find(entry => entry.name === "navigation");
    assert.equal(navigation.level, 7);
    assert.equal(navigation.xp, 12);
    assert.equal(navigation.nextLevelXp, 321);
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("Library projects partial Story Start availability and rejects a blocked default opening", () => {
  const roots = createRoots("tas-library-partial-start-");
  try {
    const source = createExternalFixture();
    source.storyStarts = {
      Broken: {
        name: "Broken Default",
        description: "Missing its formal placement.",
        storyStart: "Wait in the dark.",
        isDefault: true,
      },
      Arrival: {
        name: "Valid Start",
        description: "Enter the harbor.",
        storyStart: "The ship reaches the harbor.",
        locations: ["Harbor"],
        locationAreas: ["Gate"],
      },
    };
    importExternalWorld({
      worldsRoot: roots.worldsRoot,
      sourceText: JSON.stringify(source),
      fileName: "Partial Starts.json",
      id: "partial-starts",
      title: "Partial Starts",
      worldVersion: "0.1.0",
      language: "en",
    });

    const listed = listWorlds(roots.worldsRoot).worlds[0];
    assert.equal(listed.mountable, true);
    assert.deepEqual(listed.storyStartSummary, { total: 2, playable: 1, blocked: 1 });

    const setup = getWorldSetup(roots.worldsRoot, "partial-starts");
    assert.equal(setup.manifest.entryPoints.defaultStoryStartId, "story-start:Broken");
    assert.deepEqual(setup.storyStartSummary, { total: 2, playable: 1, blocked: 1 });
    assert.deepEqual(setup.storyStarts.map((start) => [start.id, start.playable]).sort(), [
      ["story-start:Arrival", true],
      ["story-start:Broken", false],
    ]);
    const blocked = setup.storyStarts.find((start) => start.id === "story-start:Broken");
    assert.deepEqual(blocked.unavailableCodes, ["START-002"]);
    assert.match(blocked.unavailableReasons[0], /no resolvable Location candidates/);

    assert.equal(getWorldStart(roots.worldsRoot, "partial-starts", "story-start:Arrival").name, "Valid Start");
    assert.throws(
      () => getWorldStart(roots.worldsRoot, "partial-starts", "story-start:Broken"),
      (error) => error.statusCode === 422 && /Broken Default.*START-002.*no resolvable Location candidates/.test(error.message),
    );

    const validation = validateInstalledWorld(roots.worldsRoot, "partial-starts");
    assert.equal(validation.packageValid, true);
    assert.equal(validation.worldMountable, true);
    assert.deepEqual(validation.storyStartSummary, { total: 2, playable: 1, blocked: 1 });
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("Story Start presentation never infers Ember or another participant from prompt substrings", () => {
  const roots = createRoots("tas-library-story-authority-");
  try {
    const source = createExternalFixture();
    source.locations.Hillhome = {
      name: "Hillhome",
      realm: "Coast",
      region: "Harbor Coast",
      known: true,
      basicInfo: "A hillside village.",
      areas: { Hearthhome: { description: "A warm family hearth." } }
    };
    source.npcs = {
      Ember: {
        name: "Ember",
        description: "A local dog.",
        currentLocation: "Hillhome",
        currentArea: "Hearthhome",
        known: true
      }
    };
    source.storyStarts.Arrival = {
      name: "Homecoming",
      description: "Return to a village.",
      storyStart: "Each party member returns to a randomly chosen village, where a dog remembers them.",
      locations: ["Harbor", "Hillhome"],
      locationAreas: ["Gate", "Hearthhome"],
      isDefault: true
    };
    importExternalWorld({
      worldsRoot: roots.worldsRoot,
      sourceText: JSON.stringify(source),
      fileName: "Story Authority.json",
      id: "story-authority",
      title: "Story Authority",
      worldVersion: "0.1.0",
      language: "en"
    });
    const start = getWorldDetails(roots.worldsRoot, "story-authority").storyStarts[0];
    assert.deepEqual(start.participants, []);
    assert.deepEqual(start.requiredActorTemplateIds, []);
    assert.deepEqual(start.openingCharacters, []);
    assert.equal(start.startLocationId, "");
    assert.equal(start.startAreaId, "");
    assert.equal(start.locations.find(location => location.id === "location:Hillhome")
      .areas.find(area => area.id === "area:Hillhome::Hearthhome")
      .sceneCharacters[0].id, "npc:Ember");
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("Story Start presentation preserves authored starting Party and Quest authority", () => {
  const roots = createRoots("tas-library-opening-authority-");
  try {
    const source = createExternalFixture();
    source.quests = {
      Road: {
        name: "Clear the road",
        questSource: "Harbor Watch",
        questLocation: "Harbor",
        questStatement: "Inspect the blocked road and establish what stopped traffic.",
        mainObjective: "Restore safe passage",
        steps: [{ id: "step:one", title: "Inspect the blockage" }]
      },
    };
    source.storyStarts.Arrival.startingPartyNPCs = ["Ilya"];
    source.storyStarts.Arrival.startingQuests = ["Road"];
    importExternalWorld({
      worldsRoot: roots.worldsRoot,
      sourceText: JSON.stringify(source),
      fileName: "Opening Authority.json",
      id: "opening-authority",
      title: "Opening Authority",
      worldVersion: "0.1.0",
      language: "en",
    });

    const start = getWorldStart(roots.worldsRoot, "opening-authority", "story-start:Arrival");
    assert.deepEqual(start.initialPartyActorTemplateIds, ["npc:Ilya"]);
    assert.deepEqual(start.initialQuestTemplateIds, ["quest-template:Road"]);
    const template = getWorldDetails(roots.worldsRoot, "opening-authority").questTemplates['quest-template:Road'];
    assert.equal(template.data.questSource, "Harbor Watch");
    assert.equal(template.data.questLocation, "Harbor");
    assert.equal(template.data.questLocationId, "location:Harbor");
    assert.equal(template.data.questStatement, "Inspect the blocked road and establish what stopped traffic.");
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("legacy installed worlds load AI Tasks from Markdown when the Registry report is absent", () => {
  const roots = createRoots("tas-library-legacy-ai-task-");
  try {
    importExternalWorld({
      worldsRoot: roots.worldsRoot,
      sourceText: JSON.stringify(createExternalFixture()),
      fileName: "Legacy World.json",
      id: "legacy-world",
      title: "Legacy World",
      worldVersion: "0.1.0",
      language: "en",
    });

    const worldRoot = path.join(roots.worldsRoot, "legacy-world");
    const manifestPath = path.join(worldRoot, "manifest.json");
    const manifest = readJson(manifestPath);
    delete manifest.catalogs.aiTaskRegistry;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
    fs.rmSync(path.join(worldRoot, "reports", "ai-task-registry.json"));

    const promptIndex = readJson(path.join(worldRoot, "prompts", "index.json"));
    const promptEntry = promptIndex.find(entry => entry.taskName === "generateStory");
    const promptPath = path.join(worldRoot, ...promptEntry.path.split("/"));
    const markdown = fs.readFileSync(promptPath, "utf8");
    const unchangedFiles = new Map([
      [manifestPath, fs.readFileSync(manifestPath)],
      [path.join(worldRoot, "prompts", "index.json"), fs.readFileSync(path.join(worldRoot, "prompts", "index.json"))],
      [promptPath, fs.readFileSync(promptPath)],
    ]);
    const details = getWorldDetails(roots.worldsRoot, "legacy-world");
    const resolution = resolveEffectiveAiTask(details, "generateStory");

    assert.equal(resolution.ok, true);
    assert.equal(resolution.task.source, "world-package");
    assert.equal(resolution.task.sourceRef, promptEntry.path);
    assert.equal(resolution.task.rawContent, markdown);
    assert.equal(resolution.task.sourceHash, crypto.createHash("sha256").update(fs.readFileSync(promptPath)).digest("hex"));
    assert.match(resolution.task.diagnostics.join("\n"), /legacy Markdown compatibility snapshot/i);
    assert.notEqual(resolution.task.source, "framework-fallback");
    for (const [filePath, bytes] of unchangedFiles) assert.deepEqual(fs.readFileSync(filePath), bytes);
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("world restore preserves trash on conflicts and detail cache invalidates by version/hash", () => {
  const roots = createRoots("tas-library-world-restore-");
  try {
    importExternalWorld({
      worldsRoot: roots.worldsRoot, sourceText: JSON.stringify(createExternalFixture()), fileName: "fixture.json",
      id: "fixture-world", title: "Fixture World", worldVersion: "0.1.0", language: "en"
    });
    writeSaveSnapshot(roots.savesRoot, { id: "dependent-save", title: "Dependent", worldId: "fixture-world", worldVersion: "0.1.0", worldHash: "hash", state: { turn: 0 } });
    assert.equal(worldDependencySummary(roots.worldsRoot, roots.savesRoot, "fixture-world").dependentSaveCount, 1);
    const before = getWorldDetails(roots.worldsRoot, "fixture-world");
    const manifestPath = path.join(roots.worldsRoot, "fixture-world", "manifest.json");
    const manifest = readJson(manifestPath);
    manifest.worldVersion = "0.1.1";
    manifest.source.canonicalSha256 = "f".repeat(64);
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    const after = getWorldDetails(roots.worldsRoot, "fixture-world");
    assert.equal(before.worldVersion, "0.1.0");
    assert.equal(after.worldVersion, "0.1.1");
    assert.equal(after.sourceHash, "f".repeat(64));

    const trashed = trashWorld(roots.worldsRoot, "fixture-world", { savesRoot: roots.savesRoot });
    assert.equal(trashed.dependentSaveCount, 1);
    fs.mkdirSync(path.join(roots.worldsRoot, "fixture-world"), { recursive: true });
    assert.throws(() => restoreWorld(roots.worldsRoot, trashed.key), error => error.statusCode === 409);
    assert.equal(fs.existsSync(path.join(roots.worldsRoot, ".trash", trashed.key, "manifest.json")), true);
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("External source versions remain provenance while structurally compatible worlds import", () => {
  const roots = createRoots("tas-library-external-provenance-");
  try {
    const fixture = { ...createExternalFixture(), configVersion: 34, heroesVersion: 34 };
    const imported = importExternalWorld({
      worldsRoot: roots.worldsRoot,
      sourceText: JSON.stringify(fixture),
      fileName: "legacy-world.json",
      id: "legacy-world",
      title: "Legacy World",
    });
    const manifest = readJson(path.join(roots.worldsRoot, "legacy-world", "manifest.json"));
    assert.equal(imported.validation.ok, true);
    assert.equal(manifest.source.heroesVersion, 34);
    assert.equal(manifest.source.inputHeroesVersion, 34);
    assert.deepEqual(manifest.source.migrations, []);
    assert.equal(validateInstalledWorld(roots.worldsRoot, "legacy-world").mountable, true);

    const future = importExternalWorld({
      worldsRoot: roots.worldsRoot,
      sourceText: JSON.stringify({ ...fixture, heroesVersion: 999 }),
      fileName: "future-world.json",
      id: "future-world",
      title: "Future World",
    });
    const futureManifest = readJson(path.join(roots.worldsRoot, "future-world", "manifest.json"));
    assert.equal(future.validation.ok, true);
    assert.equal(futureManifest.source.heroesVersion, 999);
    assert.deepEqual(futureManifest.source.migrations, []);
    assert.equal(validateInstalledWorld(roots.worldsRoot, "future-world").mountable, true);
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

test("save manager copies, trashes, and restores file-based saves", () => {
  const roots = createRoots("tas-library-save-");
  try {
    writeSaveSnapshot(roots.savesRoot, {
      id: "slot-one",
      title: "Harbor Arrival",
      worldId: "fixture-world",
      worldVersion: "0.1.0",
      worldHash: "fixture-hash",
      currentTurn: 3,
      currentLocationId: "location:Harbor",
      currentAreaId: "area:Harbor::Gate",
      state: { turn: 3, scene: { areaId: "area:Harbor::Gate" } },
    });
    const snapshot = readSaveSnapshot(roots.savesRoot, "slot-one");
    assert.equal(snapshot.state.scene.areaId, "area:Harbor::Gate");
    assert.equal(snapshot.metadata.world.hash, "fixture-hash");

    let listed = listSaves(roots.savesRoot);
    assert.equal(listed.saves.length, 1);
    assert.equal(listed.saves[0].currentTurn, 3);
    assert.equal(listed.saves[0].worldHash, "fixture-hash");
    assert.equal(listed.saves[0].currentLocationId, "location:Harbor");
    assert.equal(listed.saves[0].currentAreaId, "area:Harbor::Gate");
    const legacyMetadataPath = path.join(roots.savesRoot, "slot-one", "save.json");
    const legacyMetadata = readJson(legacyMetadataPath);
    delete legacyMetadata.currentAreaId;
    fs.writeFileSync(legacyMetadataPath, `${JSON.stringify(legacyMetadata, null, 2)}\n`, "utf8");
    assert.equal(listSaves(roots.savesRoot).saves[0].currentAreaId, null);

    const copy = duplicateSave(roots.savesRoot, "slot-one", { title: "Harbor Arrival Copy" });
    assert.equal(copy.id, "slot-one-copy");
    assert.equal(readSaveSnapshot(roots.savesRoot, copy.id).state.turn, 3);

    const trashed = trashSave(roots.savesRoot, "slot-one");
    listed = listSaves(roots.savesRoot);
    assert.equal(listed.saves.length, 1);
    assert.equal(listed.trash.length, 1);

    const restored = restoreSave(roots.savesRoot, trashed.directoryId);
    assert.equal(restored.id, "slot-one");
    listed = listSaves(roots.savesRoot);
    assert.equal(listed.saves.length, 2);
    assert.equal(listed.trash.length, 0);
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("a newly generated Session v2 identity round-trips through its exact save directory", () => {
  const roots = createRoots("tas-library-session-identity-");
  const sessionId = sessionRuntime.createSessionId({
    cryptoApi: { randomUUID: () => "123e4567-e89b-12d3-a456-426614174000" }
  });
  const state = sessionRuntime.createSessionV2({
    sessionId,
    timestamp: "2026-07-28T08:00:00Z",
    worldRef: {
      id: "fixture-world",
      title: "Fixture World",
      version: "1.0.0",
      hash: "world-hash",
      sourceLanguage: "en",
      narrativeLanguage: "zh-CN"
    },
    settings: {
      uiLanguage: "zh-CN",
      narrativeLanguage: "zh-CN",
      experienceFocus: "balanced",
      gameIntensity: "standard"
    },
    player: { id: "player", name: "Player" },
    actorInstances: [],
    locationState: {
      currentLocationId: "location:home",
      currentAreaId: "area:home",
      visitedAreaIds: [],
      discoveredLocationIds: [],
      sessionAreaOverlays: {}
    },
    scene: { areaId: "area:home", actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] }
  });
  try {
    writeSaveSnapshot(roots.savesRoot, {
      id: sessionId,
      worldId: "fixture-world",
      worldVersion: "1.0.0",
      worldHash: "world-hash",
      state
    });
    const directory = path.join(roots.savesRoot, sessionId);
    assert.equal(path.basename(directory), state.sessionId);
    assert.equal(readJson(path.join(directory, "save.json")).id, state.sessionId);
    assert.equal(readSaveSnapshot(roots.savesRoot, sessionId).state.sessionId, state.sessionId);
    assert.throws(() => writeSaveSnapshot(roots.savesRoot, {
      id: `${sessionId}-different`,
      worldId: "fixture-world",
      worldVersion: "1.0.0",
      worldHash: "world-hash",
      state
    }), /save ID/i);
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("managed Player portraits survive save lifecycle operations and reject unsafe asset inputs", () => {
  const roots = createRoots("tas-library-portrait-");
  const sessionId = "session-portrait";
  const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const state = sessionRuntime.createSessionV2({
    sessionId,
    timestamp: "2026-07-28T08:00:00Z",
    worldRef: { id: "fixture-world", title: "Fixture World", version: "1.0.0", hash: "world-hash", sourceLanguage: "en", narrativeLanguage: "zh-CN" },
    settings: { uiLanguage: "zh-CN", narrativeLanguage: "zh-CN", experienceFocus: "balanced", gameIntensity: "standard" },
    player: { id: "player", name: "Player" },
    actorInstances: [],
    locationState: { currentLocationId: "location:home", currentAreaId: "area:home", visitedAreaIds: [], discoveredLocationIds: [], sessionAreaOverlays: {} },
    scene: { areaId: "area:home", actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [], canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
  try {
    writeSaveSnapshot(roots.savesRoot, {
      id: sessionId, worldId: "fixture-world", worldVersion: "1.0.0", worldHash: "world-hash", state,
      portraitAsset: { action: "set", mimeType: "image/png", dataBase64: pngBase64 }
    });
    const saved = readSaveSnapshot(roots.savesRoot, sessionId);
    assert.deepEqual(saved.state.player.portraitAsset, { key: "player-portrait", mimeType: "image/png" });
    assert.equal(Object.hasOwn(saved.state.player, "portraitUrl"), false);
    const asset = readSavePortraitAsset(roots.savesRoot, sessionId);
    assert.equal(asset.mimeType, "image/png");
    assert.equal(asset.body.toString("base64"), pngBase64);
    assert.throws(() => readSavePortraitAsset(roots.savesRoot, "../outside"), /ID must contain|Invalid library path/i);
    assert.equal(fs.existsSync(path.join(roots.savesRoot, sessionId, "assets", "player-portrait")), true);
    const serialized = fs.readFileSync(path.join(roots.savesRoot, sessionId, "state", "game-state.json"), "utf8");
    assert.doesNotMatch(serialized, /(?:file:|blob:|[A-Za-z]:\\|\/[^\n"]*player-portrait)/i);

    const copy = duplicateSave(roots.savesRoot, sessionId);
    assert.equal(readSavePortraitAsset(roots.savesRoot, copy.id).body.toString("base64"), pngBase64);
    const trashed = trashSave(roots.savesRoot, sessionId);
    assert.equal(fs.readFileSync(path.join(roots.savesRoot, ".trash", trashed.directoryId, "assets", "player-portrait")).toString("base64"), pngBase64);
    const restored = restoreSave(roots.savesRoot, trashed.directoryId);
    assert.equal(restored.id, sessionId);
    assert.equal(readSavePortraitAsset(roots.savesRoot, sessionId).body.toString("base64"), pngBase64);
    fs.writeFileSync(path.join(roots.savesRoot, sessionId, "assets", "player-portrait"), Buffer.from("corrupt"));
    assert.throws(() => readSavePortraitAsset(roots.savesRoot, sessionId), /portrait asset/i);
    writeSaveSnapshot(roots.savesRoot, {
      id: sessionId, worldId: "fixture-world", worldVersion: "1.0.0", worldHash: "world-hash", state,
      portraitAsset: { action: "set", mimeType: "image/png", dataBase64: pngBase64 }
    });
    assert.equal(readSavePortraitAsset(roots.savesRoot, copy.id).body.toString("base64"), pngBase64);

    const remoteState = readSaveSnapshot(roots.savesRoot, sessionId).state;
    remoteState.player.portraitUrl = "https://images.example.test/player.png";
    writeSaveSnapshot(roots.savesRoot, {
      id: sessionId, worldId: "fixture-world", worldVersion: "1.0.0", worldHash: "world-hash", state: remoteState,
      portraitAsset: { action: "remote" }
    });
    assert.throws(() => readSavePortraitAsset(roots.savesRoot, sessionId), /portrait asset/i);
    assert.equal(readSaveSnapshot(roots.savesRoot, sessionId).state.player.portraitUrl, "https://images.example.test/player.png");

    assert.throws(() => writeSaveSnapshot(roots.savesRoot, {
      id: sessionId, worldId: "fixture-world", worldVersion: "1.0.0", worldHash: "world-hash", state: remoteState,
      portraitAsset: { action: "set", mimeType: "image/svg+xml", dataBase64: pngBase64 }
    }), /format is not supported/i);
    assert.throws(() => writeSaveSnapshot(roots.savesRoot, {
      id: sessionId, worldId: "fixture-world", worldVersion: "1.0.0", worldHash: "world-hash", state: remoteState,
      portraitAsset: { action: "set", mimeType: "image/png", dataBase64: Buffer.from("<svg/>").toString("base64") }
    }), /content does not match/i);
    const oversizedPng = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(8 * 1024 * 1024)]).toString("base64");
    assert.throws(() => writeSaveSnapshot(roots.savesRoot, {
      id: sessionId, worldId: "fixture-world", worldVersion: "1.0.0", worldHash: "world-hash", state: remoteState,
      portraitAsset: { action: "set", mimeType: "image/png", dataBase64: oversizedPng }
    }), /too large/i);
    const unsafeState = structuredClone(remoteState);
    unsafeState.player.portraitAsset = { key: "../outside", mimeType: "image/png" };
    assert.throws(() => writeSaveSnapshot(roots.savesRoot, {
      id: sessionId, worldId: "fixture-world", worldVersion: "1.0.0", worldHash: "world-hash", state: unsafeState
    }), /Session v2 state is invalid/i);

    writeSaveSnapshot(roots.savesRoot, {
      id: sessionId, worldId: "fixture-world", worldVersion: "1.0.0", worldHash: "world-hash", state: remoteState,
      portraitAsset: { action: "remove" }
    });
    assert.equal(Object.hasOwn(readSaveSnapshot(roots.savesRoot, sessionId).state.player, "portraitAsset"), false);
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("session snapshots persist a matching world hash and remain readable after overwrite", () => {
  const roots = createRoots("tas-session-save-");
  const state = {
    format: "tas-session",
    formatVersion: 1,
    id: "session-one",
    world: { id: "fixture-world", version: "1.0.0", hash: "world-hash" },
    player: { id: "player:one", name: "Mira" },
    storyStart: { id: "story-start:Arrival", name: "Arrival" },
    currentLocation: { id: "location:Harbor", areaId: "area:Harbor::Gate" },
    scene: { characterIds: [], characters: [] },
    turn: 1,
    narrative: { tail: "The gate opens.", records: [] },
    objective: null,
    overlays: { world: {}, session: {} },
  };
  try {
    writeSaveSnapshot(roots.savesRoot, {
      id: "session-one",
      title: "Mira · Fixture World",
      worldId: "fixture-world",
      worldVersion: "1.0.0",
      worldHash: "world-hash",
      currentTurn: 1,
      currentLocationId: "location:Harbor",
      currentAreaId: "area:Harbor::Gate",
      state,
    });
    state.turn = 2;
    state.narrative.tail = "The pier is visible.";
    writeSaveSnapshot(roots.savesRoot, {
      id: "session-one",
      title: "Mira · Fixture World",
      worldId: "fixture-world",
      worldVersion: "1.0.0",
      worldHash: "world-hash",
      currentTurn: 2,
      currentLocationId: "location:Harbor",
      currentAreaId: "area:Harbor::Gate",
      state,
    });
    const snapshot = readSaveSnapshot(roots.savesRoot, "session-one");
    assert.equal(snapshot.metadata.world.hash, "world-hash");
    assert.equal(snapshot.metadata.currentTurn, 2);
    assert.equal(snapshot.metadata.currentLocationId, "location:Harbor");
    assert.equal(snapshot.metadata.currentAreaId, "area:Harbor::Gate");
    assert.equal(snapshot.state.narrative.tail, "The pier is visible.");
    const copy = duplicateSave(roots.savesRoot, "session-one");
    const copySnapshot = readSaveSnapshot(roots.savesRoot, copy.id);
    assert.equal(copySnapshot.metadata.id, "session-one-copy");
    assert.equal(copySnapshot.state.id, "session-one-copy");
    assert.throws(() => writeSaveSnapshot(roots.savesRoot, {
      id: "different-session-id",
      worldId: "fixture-world",
      worldVersion: "1.0.0",
      worldHash: "world-hash",
      state,
    }), /save ID/i);
    assert.throws(() => writeSaveSnapshot(roots.savesRoot, {
      id: "session-one",
      worldId: "fixture-world",
      worldVersion: "1.0.0",
      worldHash: "different-hash",
      state,
    }), /metadata must match/i);
    const trashed = trashSave(roots.savesRoot, "session-one");
    writeSaveSnapshot(roots.savesRoot, {
      id: "session-one",
      worldId: "fixture-world",
      worldVersion: "1.0.0",
      worldHash: "world-hash",
      state,
    });
    const restored = restoreSave(roots.savesRoot, trashed.directoryId);
    assert.equal(restored.id, "session-one-restored");
    assert.equal(readSaveSnapshot(roots.savesRoot, restored.id).state.id, "session-one-restored");
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("Session v1 files migrate through backup, verified temp, save, and reload", () => {
  const roots = createRoots("tas-library-migrate-");
  try {
    writeSaveSnapshot(roots.savesRoot, { id: "session-v1", worldId: "world:test", worldVersion: "1.0.0", worldHash: "hash", state: structuredClone(v1Fixture) });
    const result = migrateSaveSnapshotV1ToV2(roots.savesRoot, "session-v1", { timestamp: "2026-07-21T13:14:01Z" });
    assert.match(result.migrationReport.sourceHash, /^[a-f0-9]{64}$/);
    const saveDirectory = path.join(roots.savesRoot, "session-v1");
    assert.equal(fs.existsSync(path.join(saveDirectory, "state", result.migrationReport.backupPath)), true);
    const migrated = readSaveSnapshot(roots.savesRoot, "session-v1");
    assert.equal(migrated.state.formatVersion, 2);
    assert.equal(migrated.metadata.stateFormat, "tas-session");
    assert.equal(migrated.metadata.stateFormatVersion, 2);
    assert.equal(migrated.metadata.currentLocationId, result.session.locationState.currentLocationId);
    assert.equal(migrated.metadata.currentAreaId, result.session.locationState.currentAreaId || null);
    assert.equal(migrated.metadata.updatedAt, result.session.updatedAt);
    assert.equal(result.migrationReport.outputPath, "game-state.json");
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(saveDirectory, "migration-report.json"), "utf8")), result.migrationReport);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(saveDirectory, "compatibility-report.json"), "utf8")), result.compatibilityReport);
    writeSaveSnapshot(roots.savesRoot, { id: "session-v1", worldId: "world:test", worldVersion: "1.0.0", worldHash: "hash", state: result.session });
    assert.deepEqual(readSaveSnapshot(roots.savesRoot, "session-v1").state, result.session);
  } finally { fs.rmSync(roots.root, { recursive: true, force: true }); }
});

test("migration rename failure preserves the original and backup", () => {
  const roots = createRoots("tas-library-migrate-rollback-");
  try {
    writeSaveSnapshot(roots.savesRoot, { id: "session-v1", worldId: "world:test", worldVersion: "1.0.0", worldHash: "hash", state: structuredClone(v1Fixture) });
    const original = readSaveSnapshot(roots.savesRoot, "session-v1").state;
    const operations = new Proxy(fs, { get(target, key) {
      if (key === "renameSync") return (source, destination) => {
        if (String(source).endsWith("diagnostic-tmp") && String(destination).endsWith("game-state.json")) throw new Error("injected rename failure");
        return target.renameSync(source, destination);
      };
      const value = target[key]; return typeof value === "function" ? value.bind(target) : value;
    } });
    assert.throws(
      () => migrateSaveSnapshotV1ToV2(roots.savesRoot, "session-v1", { timestamp: "2026-07-21T13:14:02Z" }, operations),
      error => error instanceof SaveMigrationError && error.phase === "commit-replacement" && error.commitState === "not-committed"
    );
    assert.deepEqual(readSaveSnapshot(roots.savesRoot, "session-v1").state, original);
    const stateDirectory = path.join(roots.savesRoot, "session-v1", "state");
    assert.ok(fs.readdirSync(stateDirectory).some(name => name.includes("v1-backup")));
    assert.ok(fs.readdirSync(stateDirectory).some(name => name.endsWith("diagnostic-tmp")));
  } finally { fs.rmSync(roots.root, { recursive: true, force: true }); }
});

test("failed temp verification never replaces the original", () => {
  const roots = createRoots("tas-library-migrate-verify-");
  try {
    writeSaveSnapshot(roots.savesRoot, { id: "session-v1", worldId: "world:test", worldVersion: "1.0.0", worldHash: "hash", state: structuredClone(v1Fixture) });
    const original = readSaveSnapshot(roots.savesRoot, "session-v1").state;
    const operations = new Proxy(fs, { get(target, key) {
      if (key === "readFileSync") return (file, ...args) => String(file).endsWith("diagnostic-tmp") ? "{}" : target.readFileSync(file, ...args);
      const value = target[key]; return typeof value === "function" ? value.bind(target) : value;
    } });
    assert.throws(
      () => migrateSaveSnapshotV1ToV2(roots.savesRoot, "session-v1", { timestamp: "2026-07-21T13:14:03Z" }, operations),
      error => error instanceof SaveMigrationError && error.phase === "prepare" && error.commitState === "not-committed"
    );
    assert.deepEqual(readSaveSnapshot(roots.savesRoot, "session-v1").state, original);
  } finally { fs.rmSync(roots.root, { recursive: true, force: true }); }
});

test("migration reports committed state when rollback cleanup fails", () => {
  const roots = createRoots("tas-library-migrate-cleanup-");
  try {
    writeSaveSnapshot(roots.savesRoot, { id: "session-v1", worldId: "world:test", worldVersion: "1.0.0", worldHash: "hash", state: structuredClone(v1Fixture) });
    const operations = new Proxy(fs, { get(target, key) {
      if (key === "rmSync") return (file, options) => {
        if (String(file).endsWith("rollback-v1")) throw new Error("injected cleanup failure");
        return target.rmSync(file, options);
      };
      const value = target[key]; return typeof value === "function" ? value.bind(target) : value;
    } });
    const result = migrateSaveSnapshotV1ToV2(roots.savesRoot, "session-v1", { timestamp: "2026-07-21T13:14:04Z" }, operations);
    assert.equal(result.fileStatus.commitState, "committed");
    assert.ok(result.fileStatus.warnings.some(warning => warning.code === "rollback-cleanup-failed" && warning.committed === true));
    assert.equal(readSaveSnapshot(roots.savesRoot, "session-v1").state.formatVersion, 2);
  } finally { fs.rmSync(roots.root, { recursive: true, force: true }); }
});

test("migration keeps committed-state reporting when old metadata is unreadable", () => {
  const roots = createRoots("tas-library-migrate-metadata-");
  try {
    writeSaveSnapshot(roots.savesRoot, { id: "session-v1", worldId: "world:test", worldVersion: "1.0.0", worldHash: "hash", state: structuredClone(v1Fixture) });
    fs.writeFileSync(path.join(roots.savesRoot, "session-v1", "save.json"), "{broken", "utf8");
    const result = migrateSaveSnapshotV1ToV2(roots.savesRoot, "session-v1", { timestamp: "2026-07-21T13:14:07Z" });
    assert.equal(result.fileStatus.commitState, "committed");
    assert.ok(result.fileStatus.warnings.some(warning => warning.code === "metadata-read-failed" && warning.committed === true));
    assert.equal(readSaveSnapshot(roots.savesRoot, "session-v1").state.formatVersion, 2);
  } finally { fs.rmSync(roots.root, { recursive: true, force: true }); }
});

test("migration exposes recovery paths when replacement and rollback both fail", () => {
  const roots = createRoots("tas-library-migrate-manual-");
  try {
    writeSaveSnapshot(roots.savesRoot, { id: "session-v1", worldId: "world:test", worldVersion: "1.0.0", worldHash: "hash", state: structuredClone(v1Fixture) });
    const operations = new Proxy(fs, { get(target, key) {
      if (key === "renameSync") return (source, destination) => {
        if (String(source).endsWith("diagnostic-tmp") || String(source).endsWith("rollback-v1")) throw new Error("injected commit and rollback failure");
        return target.renameSync(source, destination);
      };
      const value = target[key]; return typeof value === "function" ? value.bind(target) : value;
    } });
    assert.throws(
      () => migrateSaveSnapshotV1ToV2(roots.savesRoot, "session-v1", { timestamp: "2026-07-21T13:14:05Z" }, operations),
      error => error instanceof SaveMigrationError
        && error.phase === "rollback"
        && error.commitState === "rollback-required"
        && error.recoveryPaths.some(file => file.endsWith("rollback-v1"))
        && error.recoveryPaths.some(file => file.includes("v1-backup"))
    );
  } finally { fs.rmSync(roots.root, { recursive: true, force: true }); }
});

test("migration classifies a colliding deterministic backup as not committed", () => {
  const roots = createRoots("tas-library-migrate-retry-");
  try {
    writeSaveSnapshot(roots.savesRoot, { id: "session-v1", worldId: "world:test", worldVersion: "1.0.0", worldHash: "hash", state: structuredClone(v1Fixture) });
    migrateSaveSnapshotV1ToV2(roots.savesRoot, "session-v1", { timestamp: "2026-07-21T13:14:06Z" });
    assert.throws(
      () => migrateSaveSnapshotV1ToV2(roots.savesRoot, "session-v1", { timestamp: "2026-07-21T13:14:06Z" }),
      error => error instanceof SaveMigrationError && error.phase === "backup" && error.commitState === "not-committed"
    );
  } finally { fs.rmSync(roots.root, { recursive: true, force: true }); }
});

test("unified local service exposes functional library routes", async () => {
  const roots = createRoots("tas-library-api-");
  const fetchedMapAssets = [];
  const bridge = createAiBridge({
    port: 0,
    staticRoot: null,
    worldsRoot: roots.worldsRoot,
    savesRoot: roots.savesRoot,
    fetchAsset: async (url, options) => {
      fetchedMapAssets.push({ url, options });
      return new Response(Uint8Array.from([137, 80, 78, 71]), { status: 200, headers: { 'content-type': 'image/png' } });
    }
  });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const initial = await fetch(`${baseUrl}/library/status`).then(response => response.json());
    assert.deepEqual(initial.counts, { worlds: 0, worldTrash: 0, saves: 0, trash: 0 });

    const savedResponse = await fetch(`${baseUrl}/library/saves`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: "api-save", title: "API Save", worldId: "api-fixture", currentTurn: 2, state: { turn: 2 } }),
    });
    assert.equal(savedResponse.status, 201);
    const savedSnapshot = await fetch(`${baseUrl}/library/saves/api-save`).then(response => response.json());
    assert.equal(savedSnapshot.save.state.turn, 2);

    const longNarrative = "x".repeat(300 * 1024);
    const sessionState = {
      format: "tas-session",
      formatVersion: 1,
      id: "api-session",
      world: { id: "api-fixture", version: "0.1.0", hash: "api-world-hash" },
      player: { id: "player:api", name: "Mira" },
      storyStart: { id: "story-start:Arrival", name: "Arrival" },
      currentLocation: { id: "location:Harbor", areaId: "area:Harbor::Gate" },
      scene: { characterIds: [], characters: [] },
      turn: 4,
      narrative: { tail: longNarrative, records: [] },
      objective: null,
      overlays: { world: {}, session: {} },
    };
    const sessionResponse = await fetch(`${baseUrl}/library/saves`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: "api-session",
        worldId: "api-fixture",
        worldVersion: "0.1.0",
        worldHash: "api-world-hash",
        currentTurn: 4,
        state: sessionState,
      }),
    });
    assert.equal(sessionResponse.status, 201);
    const sessionSnapshot = await fetch(`${baseUrl}/library/saves/api-session`).then(response => response.json());
    assert.equal(sessionSnapshot.save.state.narrative.tail.length, longNarrative.length);
    const portraitBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const portraitSaveResponse = await fetch(`${baseUrl}/library/saves`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: "api-session", worldId: "api-fixture", worldVersion: "0.1.0", worldHash: "api-world-hash", currentTurn: 4,
        state: sessionSnapshot.save.state,
        portraitAsset: { action: "set", mimeType: "image/png", dataBase64: portraitBase64 }
      })
    });
    assert.equal(portraitSaveResponse.status, 201);
    const portraitResponse = await fetch(`${baseUrl}/library/saves/api-session/assets/player-portrait`);
    assert.equal(portraitResponse.status, 200);
    assert.equal(portraitResponse.headers.get("content-type"), "image/png");
    assert.equal(Buffer.from(await portraitResponse.arrayBuffer()).toString("base64"), portraitBase64);
    const duplicateResponse = await fetch(`${baseUrl}/library/saves/api-session/duplicate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "API Session Copy" }),
    });
    assert.equal(duplicateResponse.status, 201);
    const duplicatePayload = await duplicateResponse.json();
    const duplicateSnapshot = await fetch(`${baseUrl}/library/saves/${duplicatePayload.save.id}`).then(response => response.json());
    assert.equal(duplicateSnapshot.save.state.id, duplicatePayload.save.id);

    const importedResponse = await fetch(`${baseUrl}/library/worlds/import`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sourceText: JSON.stringify(createExternalFixture()),
        fileName: "api-fixture.json",
        id: "api-fixture",
        title: "API Fixture",
        worldVersion: "0.1.0",
        language: "en",
      }),
    });
    assert.equal(importedResponse.status, 201);
    assert.equal((await importedResponse.json()).world.id, "api-fixture");

    const migrationResponse = await fetch(`${baseUrl}/library/saves/api-session/migrate-v2`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ timestamp: "2026-07-22T09:00:00Z", knownAreaIds: ["area:Harbor::Gate"] }),
    });
    assert.equal(migrationResponse.status, 200);
    const migratedPayload = await migrationResponse.json();
    assert.equal(migratedPayload.save.state.formatVersion, 2);
    assert.notEqual(migratedPayload.migrationReport.status, "blocked");
    assert.equal(fs.readdirSync(roots.savesRoot, { recursive: true }).some(name => String(name).includes("v1-backup")), true);

    const worlds = await fetch(`${baseUrl}/library/worlds`).then(response => response.json());
    assert.equal(worlds.worlds.length, 1);
    const worldDetails = await fetch(`${baseUrl}/library/worlds/api-fixture`).then(response => response.json());
    assert.equal(worldDetails.world.cover, "https://images.example.test/harbor.jpg");
    assert.equal(worldDetails.world.worldMap.regions.find(region => region.id === "region:V36 Reach").imageUrl, "https://images.example.test/v36-region.jpg");
    assert.equal(worldDetails.world.worldMap.locations[0].areas.find(area => area.id === "area:Harbor::Gate").imageUrl, "https://images.example.test/gate.jpg");
    assert.equal(worldDetails.world.art.characters.find(character => character.id === "npc:Ilya").url, "https://images.example.test/ilya.png");
    assert.deepEqual(worldDetails.world.itemSettings.itemSlots, [{ slot: "Consumable", category: "Consumable", quantity: 3 }]);
    assert.equal(worldDetails.world.premadeCharacters[0].name, "Mira");
    assert.equal(worldDetails.world.characterArchetypes[0].name, "Wayfinder");
    const worldSetup = await fetch(`${baseUrl}/library/worlds/api-fixture/setup`).then(response => response.json());
    assert.equal(worldSetup.world.storyStarts[0].name, "Arrival");
    assert.deepEqual(Object.keys(worldSetup.world.worldMap),['regions']);
    assert.equal(worldSetup.world.storyStarts[0].locations[0].id,'location:Harbor');
    const worldStart = await fetch(`${baseUrl}/library/worlds/api-fixture/start/${encodeURIComponent(worldSetup.world.storyStarts[0].id)}`).then(response => response.json());
    assert.equal(worldStart.start.name, "Arrival");
    const worldMap = await fetch(`${baseUrl}/library/worlds/api-fixture/map`).then(response => response.json());
    assert.equal(worldMap.map.locations[0].id, "location:Harbor");
    const mapImageResponse = await fetch(`${baseUrl}/library/worlds/api-fixture/map-image?url=${encodeURIComponent('https://images.example.test/coast.jpg')}`);
    assert.equal(mapImageResponse.status, 200);
    assert.equal(mapImageResponse.headers.get('content-type'), 'image/png');
    assert.equal(fetchedMapAssets[0].url, 'https://images.example.test/coast.jpg');
    assert.equal(fetchedMapAssets[0].options.redirect, 'error');
    const unknownMapImageResponse = await fetch(`${baseUrl}/library/worlds/api-fixture/map-image?url=${encodeURIComponent('https://untrusted.example.test/guess.png')}`);
    assert.equal(unknownMapImageResponse.status, 404);
    assert.equal(fetchedMapAssets.length, 1);
    const entities = await fetch(`${baseUrl}/library/worlds/api-fixture/entities?query=harbor&kind=location&page=1&limit=1`).then(response => response.json());
    assert.equal(entities.entities[0].id, "location:Harbor");
    assert.equal(entities.page, 1);
    assert.equal(entities.pageSize, 1);
    assert.equal(entities.total, 1);
    const validation = await fetch(`${baseUrl}/library/worlds/api-fixture/validate`, { method: "POST" }).then(response => response.json());
    assert.equal(validation.validation.ok, true);
    const trashedWorldResponse = await fetch(`${baseUrl}/library/worlds/api-fixture/trash`, { method: "POST" });
    assert.equal(trashedWorldResponse.status, 200);
    const trashedWorldPayload = await trashedWorldResponse.json();
    assert.equal(trashedWorldPayload.world.originalKey, "api-fixture");
    const trashedList = await fetch(`${baseUrl}/library/worlds`).then(response => response.json());
    assert.equal(trashedList.worlds.length, 0);
    assert.equal(trashedList.trash.length, 1);
    const restoreWorldResponse = await fetch(`${baseUrl}/library/worlds/restore`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ trashKey: trashedWorldPayload.world.key })
    });
    assert.equal(restoreWorldResponse.status, 200);
    assert.equal((await fetch(`${baseUrl}/library/worlds`).then(response => response.json())).worlds.length, 1);
  } finally {
    await bridge.close();
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("library start route fails closed for a known unavailable Story Start", async () => {
  const roots = createRoots("tas-library-blocked-start-api-");
  const source = createExternalFixture();
  source.storyStarts.Broken = { name: "Broken Opening", storyStart: "Wait." };
  importExternalWorld({
    worldsRoot: roots.worldsRoot,
    sourceText: JSON.stringify(source),
    fileName: "Blocked Opening.json",
    id: "blocked-opening-api",
    title: "Blocked Opening API",
    worldVersion: "0.1.0",
    language: "en",
  });
  const bridge = createAiBridge({ port: 0, staticRoot: null, worldsRoot: roots.worldsRoot, savesRoot: roots.savesRoot });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const setup = await fetch(`${baseUrl}/library/worlds/blocked-opening-api/setup`).then((response) => response.json());
    assert.deepEqual(setup.world.storyStartSummary, { total: 2, playable: 1, blocked: 1 });
    const blockedResponse = await fetch(`${baseUrl}/library/worlds/blocked-opening-api/start/${encodeURIComponent("story-start:Broken")}`);
    assert.equal(blockedResponse.status, 422);
    assert.match((await blockedResponse.json()).error, /Broken Opening.*START-002.*no resolvable Location candidates/);
    const validResponse = await fetch(`${baseUrl}/library/worlds/blocked-opening-api/start/${encodeURIComponent("story-start:Arrival")}`);
    assert.equal(validResponse.status, 200);
  } finally {
    await bridge.close();
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("main menu contains the bilingual library module with four local views", () => {
  const html = fs.readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  const gm = fs.readFileSync(new URL("../src/gm-runtime.js", import.meta.url), "utf8");
  const styles = fs.readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

  assert.match(html, /id="mainMenu"/);
  assert.match(html, /<title>叙界 · 本地文字冒险<\/title>/);
  assert.match(html, /id="i-story-mark"/);
  assert.equal((html.match(/href="#i-story-mark"/g) || []).length, 2);
  assert.doesNotMatch(html, /class="(?:main-menu-mark|brand-mark)">叙<\/span>/);
  assert.match(html, /id="appShell" hidden aria-hidden="true"/);
  assert.doesNotMatch(html, /远航纪事|External Chronicle/);
  assert.match(html, /data-main-menu-page="library"/);
  assert.doesNotMatch(html, /data-settings-tab="library"/);
  assert.doesNotMatch(html, /id="settingsPageLibrary"/);
  assert.deepEqual([...html.matchAll(/data-library-view="([^"]+)"/g)].map(match => match[1]), ["overview", "worlds", "import", "saves"]);
  assert.match(html, /id="openMainLibrary"/);
  assert.match(app, /'menu\.library': 'Library'/);
  assert.match(app, /fetchLibraryJson\('\/library\/status'\)/);
  assert.match(app, /initializeLibraryUi/);
  assert.match(html, /data-main-menu-page="world-select"/);
  assert.match(html, /data-main-menu-page="character-select"/);
  assert.match(html, /data-main-menu-page="character-create"/);
  assert.match(app, /id="openCharacterCreator"/);
  assert.match(html, /data-preparation-tab="story"/);
  assert.match(html, /data-preparation-tab="mode"/);
  assert.match(html, /data-preparation-tab="character"/);
  assert.match(html, /id="storyStartList"/);
  assert.match(html, /id="storyStartDetail"/);
  assert.match(html, /id="startAdventure"/);
  assert.match(app, /data-open-character-creator/);
  assert.match(app, /data-creator-field="name"/);
  assert.match(app, /data-creator-attribute=/);
  assert.match(app, /data-creator-trait=/);
  assert.doesNotMatch(app, /id="premadeStoryStart"|id="customStoryStart"|id="customCharacterArchetype"/);
  assert.match(html, /id="characterCreationForm"/);
  assert.match(app, /function enterGame\(\)\s*\{\s*beginNewGameSetup\(\);\s*\}/);
  assert.doesNotMatch(app, /function enterGame\(\)[\s\S]*?startStory\(\)/);
  assert.match(app, /document\.body\.dataset\.runtime = 'world'/);
  const assetVersion=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
  assert.ok(html.includes(`<script src="gm-runtime.js?v=${assetVersion}"></script>`));
  assert.ok(html.includes(`<script src="runtime/turn-controller.js?v=${assetVersion}"></script>`));
  assert.match(app, /requestGmTurn\(\{ turnPlan: transaction\.plan \}, \{ signal: context\.signal \}\)/);
  assert.match(gm, /worldInstructions:\s*\{/);
  assert.match(gm, /adapter\.sceneCharacterCandidates\(workingSession\)/);
  assert.match(gm, /不要总结局面、列举行动、暗示选择或邀请玩家回应/);
  assert.match(app, /character\.dataset\.characterId = profile\.id/);
  assert.doesNotMatch(app, /storyStage\.innerHTML = '<section class="session-ready">/);
  assert.match(app, /function openCharacterSelection\(\)[\s\S]*?renderPremadeCharacterList\(\)/);
  assert.match(app, /const createCard = [\s\S]*?data-open-character-creator/);
  assert.match(app, /list\.innerHTML = createCard \+ customCards \+ characters\.map/);
  assert.match(app, /layout\?\.classList\.toggle\('has-character-selection', Boolean\(character \|\| draft\)\)/);
  assert.match(app, /has-character-selection[^\n]+\s+pane\.hidden = false/);
  assert.match(html, /id="premadeCharacterDetail"/);
  assert.match(app, /data-remote-art/);
  assert.match(app, /showMainMenu\('home'\)/);
  assert.ok(html.includes(`session-runtime.js?v=${assetVersion}`));
  assert.doesNotMatch(html, /data-character-id="(?:noran|resha)"/);
  assert.match(styles, /\.library-subnav/);
  assert.match(styles, /\.main-menu-library/);
  assert.doesNotMatch(styles, /body\[data-runtime="world"\] \.action-stack/);
  assert.match(styles, /\.action-stack\s*\{[\s\S]*?position:\s*absolute/);
  assert.match(html, /id="worldDetailLayer"/);
  assert.match(styles, /\.world-detail-modal/);
  assert.match(styles, /\.world-cover-placeholder[^}]*aspect-ratio:\s*16\/9/);
  assert.match(styles, /\.world-detail-modal[^}]*width:\s*min\(1480px,calc\(100vw - 32px\)\)/);
  assert.match(app, /data-world-detail-tab="overview"/);
  assert.match(app, /data-world-detail-tab="content"/);
  assert.match(app, /world-detail-overview-layout/);
  assert.match(app, /world-detail-index-page/);
  assert.match(app, /world-detail-sidebar/);
  assert.match(app, /library-entity-pagination/);
  assert.match(app, /page: String\(libraryEntityPage\)/);
  assert.match(app, /tab === 'content' && !libraryWorldEntitiesLoaded/);
  assert.match(app, /data-library-action="trash-world"/);
  assert.doesNotMatch(html, /library-world-layout/);
  assert.doesNotMatch(app, /world-detail-content-grid/);
  assert.doesNotMatch(app, /world\.heroesVersion/);
});


test("installed world validation scans the package once and still rejects damaged files", () => {
  const roots = createRoots("tas-library-validation-");
  const originalRead = fs.readFileSync;
  try {
    importExternalWorld({ worldsRoot: roots.worldsRoot, sourceText: JSON.stringify(createExternalFixture()),
      fileName: "fixture.json", id: "fixture-world", title: "Fixture", worldVersion: "0.1.0", language: "en" });
    const worldRoot = path.join(roots.worldsRoot, "fixture-world");
    const indexPath = path.join(worldRoot, "indexes", "files.json");
    let scans = 0;
    fs.readFileSync = function (file, ...args) {
      if (String(file) === indexPath) scans += 1;
      return originalRead.call(this, file, ...args);
    };
    const valid = validateInstalledWorld(roots.worldsRoot, "fixture-world");
    assert.equal(scans, 1);
    assert.equal(valid.packageValid, true);
    assert.equal(valid.mountable, true);
    fs.readFileSync = originalRead;
    const indexed = readJson(indexPath)[0];
    assert.ok(indexed);
    fs.appendFileSync(path.join(worldRoot, indexed.path), " ");
    const damaged = validateInstalledWorld(roots.worldsRoot, "fixture-world");
    assert.equal(damaged.packageValid, false);
    assert.equal(damaged.mountable, false);
    assert.ok(damaged.errors.some(error => error.includes("File hash mismatch")));
  } finally {
    fs.readFileSync = originalRead;
    const target = path.resolve(roots.root);
    if (!target.startsWith(path.resolve(os.tmpdir()) + path.sep) || !path.basename(target).startsWith("tas-library-validation-")) throw new Error("Unexpected test cleanup path");
    fs.rmSync(target, { recursive: true, force: true });
  }
});
