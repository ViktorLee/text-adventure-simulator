import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  applyMergePatch,
  canonicalHash,
  convertExternalWorld,
  migrateExternalSource,
  publishDirectory,
  replacePublishedDirectory,
  readLayeredWorldFile,
  validatePlayableWorldPackage,
  validateWorldPackage,
} from "../scripts/import-external-world.mjs";
import { WorldPackage } from "../scripts/world-package.mjs";

function createFixture() {
  return {
    heroesVersion: 35,
    mods: [{ shortId: "fixture", version: 7 }],
    realms: {
      Coast: { name: "The Coast", basicInfo: "Windy coast", known: true },
    },
    regions: {
      "Harbor District": { name: "Harbor District", basicInfo: "The coast's main port", realm: "Coast", known: true },
    },
    locations: {
      Harbor: {
        name: "Harbor",
        region: "Harbor District",
        known: true,
        basicInfo: "A working harbor",
        hiddenInfo: "A smuggler owns the west pier",
        areas: {
          Gate: { description: "The harbor gate", paths: ["Pier"] },
          Pier: { description: "The west pier", paths: ["Gate"] },
        },
      },
    },
    npcs: {
      Guide: { name: "Guide", currentLocation: "Harbor", currentArea: "Gate" },
    },
    worldLore: {
      tides: { text: "The tide turns twice each day." },
    },
    storyStarts: {
      Arrival: {
        name: "Arrival",
        description: "Enter the harbor.",
        storyStart: "The ship reaches the harbor.",
        locations: ["Harbor"],
        locationAreas: ["Gate"],
        isDefault: true,
      },
    },
    storySettings: {
      worldBackground: "A maritime test world.",
      questGenerationGuidance: "Use local consequences.",
    },
    narratorStyle: "Write concrete scenes.",
    aiInstructions: {
      Story: { custom: "Keep the harbor active." },
    },
    futureExternalField: {
      retained: true,
    },
  };
}

test("External source versions are exact positive provenance metadata", () => {
  for (const heroesVersion of [35, 36, 999]) {
    const source = { heroesVersion, worldVoices: { narrator: { enabled: true } } };
    const migrated = migrateExternalSource(source);
    assert.equal(migrated.inputVersion, heroesVersion);
    assert.equal(migrated.outputVersion, heroesVersion);
    assert.deepEqual(migrated.migrations, []);
    assert.deepEqual(migrated.source, source);
  }

  for (const heroesVersion of [undefined, 0, -1, 35.5, "36"]) {
    assert.throws(() => migrateExternalSource({ heroesVersion }), (error) => {
      assert.equal(error.code, "SRC-001");
      assert.equal(error.compatibilityStatus, "rejected");
      return true;
    });
  }
});

test("directory publishing falls back to a verified copy when Windows keeps rejecting rename", () => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tas-publish-fallback-"));
  const source = path.join(temporaryRoot, "world.importing-1");
  const destination = path.join(temporaryRoot, "world");
  fs.mkdirSync(source);
  fs.writeFileSync(path.join(source, "manifest.json"), "{}", "utf8");
  let attempts = 0;

  try {
    const result = publishDirectory(source, destination, {
      rename() {
        attempts += 1;
        const error = new Error("operation not permitted");
        error.code = "EPERM";
        throw error;
      },
      wait() {},
      retryDelays: [0, 0],
    });

    assert.deepEqual(result, { method: "copy", retries: 2 });
    assert.equal(attempts, 3);
    assert.equal(fs.existsSync(source), false);
    assert.equal(fs.readFileSync(path.join(destination, "manifest.json"), "utf8"), "{}");
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("failed world replacement restores the previously published directory", () => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tas-publish-rollback-"));
  const source = path.join(temporaryRoot, "world.importing-1");
  const destination = path.join(temporaryRoot, "world");
  fs.mkdirSync(source);
  fs.mkdirSync(destination);
  fs.writeFileSync(path.join(source, "manifest.json"), "new", "utf8");
  fs.writeFileSync(path.join(destination, "manifest.json"), "old", "utf8");
  try {
    assert.throws(() => replacePublishedDirectory(source, destination, {
      backup: path.join(temporaryRoot, "world.backup"),
      publish() { throw new Error("publish failed"); }
    }), /publish failed/);
    assert.equal(fs.readFileSync(path.join(destination, "manifest.json"), "utf8"), "old");
    assert.equal(fs.readFileSync(path.join(source, "manifest.json"), "utf8"), "new");
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("External converter accounts for every section and preserves a lossless source reconstruction", () => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tas-external-import-"));
  const sourcePath = path.join(temporaryRoot, "fixture.json");
  const outputPath = path.join(temporaryRoot, "world");
  const source = createFixture();
  fs.writeFileSync(sourcePath, JSON.stringify(source), "utf8");

  try {
    const converted = convertExternalWorld({
      sourcePath,
      outputPath,
      id: "fixture-world",
      title: "Fixture World",
      worldVersion: "0.1.0",
      allowOutside: true,
    });

    assert.equal(converted.report.result.losslessReassembly, true);
    assert.deepEqual(converted.report.result.unaccountedSections, []);
    assert.deepEqual(converted.report.result.compatibilitySections, ["futureExternalField"]);
    assert.equal(converted.manifest.entryPoints.defaultStoryStartId, "story-start:Arrival");
    assert.equal(converted.manifest.counts.areas, 2);
    assert.equal(converted.manifest.source.canonicalSha256, canonicalHash(source));
    assert.equal(converted.manifest.compatibility.status, "needs-review");
    assert.equal(converted.manifest.compatibility.mountable, true);
    assert.equal(Object.hasOwn(converted.manifest, "recommendedContentRating"), false);
    assert.equal(fs.existsSync(path.join(outputPath, "reports", "world-ir.json")), true);
    assert.equal(fs.existsSync(path.join(outputPath, "reports", "compatibility-report.json")), true);
    assert.equal(converted.worldIR.entities.every((entity) => entity.sourceRefs.length > 0), true);
    const entityCatalog = JSON.parse(fs.readFileSync(path.join(outputPath, "indexes", "entities.json"), "utf8"));
    const guideCatalog = entityCatalog.find((entity) => entity.id === "npc:Guide");
    const guide = JSON.parse(fs.readFileSync(path.join(outputPath, guideCatalog.path), "utf8"));
    assert.deepEqual({ currentLocation: guide.data.currentLocation, currentArea: guide.data.currentArea }, { currentLocation: "Harbor", currentArea: "Gate" });
    assert.equal(guide.references.some((reference) => reference.relation === "current-area"), false);
    const projectedGuide = converted.worldIR.entities.find((entity) => entity.id === "npc:Guide");
    assert.equal(projectedGuide.data.locationInterpretation.defaultLocationId, "location:Harbor");
    assert.equal(projectedGuide.data.locationInterpretation.defaultAreaId, "area:Harbor::Gate");
    assert.equal(converted.worldIR.unresolvedMappings.some((mapping) => mapping.code === "REF-LOCATION-001"), false);

    const validation = validateWorldPackage(outputPath, { allowOutside: true });
    assert.equal(validation.ok, true, validation.errors.join("\n"));
    const playable = validatePlayableWorldPackage(outputPath, { allowOutside: true });
    assert.equal(playable.ok, true, playable.errors.join("\n"));
    assert.equal(playable.mountable, true);
    const manifestPath = path.join(outputPath, "manifest.json");
    const invalidManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    invalidManifest.recommendedContentRating = "adults-only";
    fs.writeFileSync(manifestPath, JSON.stringify(invalidManifest, null, 2), "utf8");
    assert.equal(validateWorldPackage(outputPath, { allowOutside: true }).ok, false);
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("2026-07-22 External V35 shape preserves character creation settings and stays mountable with review warnings", () => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tas-external-v35-regression-"));
  const sourcePath = path.join("tests", "fixtures", "refactor", "external-v35-20260722-anonymized.json");
  const outputPath = path.join(temporaryRoot, "world");
  try {
    const converted = convertExternalWorld({ sourcePath, outputPath, id: "v35-regression", title: "V35 Regression", worldVersion: "0.1.0", allowOutside: true });
    assert.equal(converted.manifest.source.heroesVersion, 35);
    assert.equal(converted.report.result.compatibilitySections.includes("characterCreationSettings"), false);
    assert.equal(fs.existsSync(path.join(outputPath, "content", "generation", "character-creation-settings.json")), true);
    const settings = JSON.parse(fs.readFileSync(path.join(outputPath, "content", "generation", "character-creation-settings.json"), "utf8"));
    assert.deepEqual(settings.data, { customizationEnabled: true });
    assert.equal(converted.compatibilityReport.status, "needs-review");
    assert.equal(converted.manifest.compatibility.mountable, true);
    assert.equal(converted.compatibilityReport.diagnostics.some(item => item.code === "SRC-UNKNOWN-SECTION" && item.sourceRefs.some(ref => ref.includes("characterCreationSettings"))), false);
    assert.equal(validatePlayableWorldPackage(outputPath, { allowOutside: true }).mountable, true);
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("dangling area path links remain warnings while source provenance and library package validation stay intact", () => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tas-external-map-tolerance-"));
  const sourcePath = path.join(temporaryRoot, "fixture.json");
  const outputPath = path.join(temporaryRoot, "world");
  const source = {
    heroesVersion: 35,
    locations: { Start: { name: "Start", areas: { Gate: { description: "A gate.", paths: ["Missing Gate"] } } } },
    storyStarts: { Arrival: { name: "Arrival", storyStart: "Begin.", locations: ["Start"], locationAreas: ["Gate"], isDefault: true } },
  };
  fs.writeFileSync(sourcePath, JSON.stringify(source), "utf8");
  try {
    const converted = convertExternalWorld({
      sourcePath, outputPath, id: "map-tolerance", title: "Map Tolerance", worldVersion: "1.0.0", allowOutside: true,
      interpretations: { storyStarts: { Arrival: { reviewStatus: "confirmed", value: { participants: [], beats: [{ id: "beat:arrival", kind: "event", meaning: "Establish the gate." }] } } } },
    });
    assert.equal(converted.manifest.source.canonicalSha256, canonicalHash(source));
    assert.equal(converted.manifest.compatibility.mountable, true);
    assert.equal(converted.compatibilityReport.diagnostics.some(item => item.code === "REF-001" && item.severity === "warning" && !item.blocksPlayable), true);
    const validation = validateWorldPackage(outputPath, { allowOutside: true });
    assert.equal(validation.ok, true, validation.errors.join("\n"));
    assert.equal(validation.warnings.some(message => message.includes("area:Start::Missing Gate")), true);
    assert.equal(validatePlayableWorldPackage(outputPath, { allowOutside: true }).mountable, true);
    const world = new WorldPackage(outputPath, { validate: true, allowOutside: true });
    assert.equal(world.getEntity("area:Start::Gate").id, "area:Start::Gate");
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("confirmed clean WorldIR compiles to a mountable Playable package", () => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tas-external-playable-"));
  const sourcePath = path.join(temporaryRoot, "fixture.json");
  const outputPath = path.join(temporaryRoot, "world");
  const source = {
    heroesVersion: 35,
    locations: { Start: { name: "Start", areas: { Gate: { description: "A gate." } } } },
    storyStarts: { Arrival: { name: "Arrival", storyStart: "The road opens ahead.", locations: ["Start"], locationAreas: ["Gate"], isDefault: true } },
  };
  fs.writeFileSync(sourcePath, JSON.stringify(source), "utf8");
  try {
    const converted = convertExternalWorld({
      sourcePath, outputPath, id: "playable-world", title: "Playable World", worldVersion: "1.0.0", allowOutside: true,
      generatedAt: "2026-07-22T00:00:00Z",
      interpretations: { storyStarts: { Arrival: { reviewStatus: "confirmed", value: { participants: [], beats: [{ id: "beat:arrival", kind: "event", meaning: "Establish the road." }] } } } },
    });
    assert.equal(converted.compatibilityReport.status, "playable");
    assert.equal(converted.manifest.compatibility.mountable, true);
    const validation = validatePlayableWorldPackage(outputPath, { allowOutside: true });
    assert.equal(validation.ok, true, validation.errors.join("\n"));
    assert.equal(validation.mountable, true);
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("refresh preserves overrides and keeps generated base files deterministic", () => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tas-external-refresh-"));
  const sourcePath = path.join(temporaryRoot, "fixture.json");
  const outputPath = path.join(temporaryRoot, "world");
  fs.writeFileSync(sourcePath, JSON.stringify(createFixture()), "utf8");

  const options = {
    sourcePath,
    outputPath,
    id: "fixture-world",
    title: "Fixture World",
    worldVersion: "0.1.0",
    allowOutside: true,
  };

  try {
    convertExternalWorld(options);
    const firstFileIndex = fs.readFileSync(path.join(outputPath, "indexes/files.json"), "utf8");
    const entities = JSON.parse(fs.readFileSync(path.join(outputPath, "indexes/entities.json"), "utf8"));
    const realm = entities.find((entry) => entry.id === "realm:Coast");
    assert.ok(realm);

    const overridePath = path.join(outputPath, "overrides", realm.path);
    fs.mkdirSync(path.dirname(overridePath), { recursive: true });
    fs.writeFileSync(overridePath, JSON.stringify({ content: { publicSummary: "Changed by an override" } }, null, 2), "utf8");

    const layered = JSON.parse(readLayeredWorldFile(outputPath, realm.path));
    assert.equal(layered.content.publicSummary, "Changed by an override");
    assert.equal(layered.name, "The Coast");

    convertExternalWorld({ ...options, refresh: true });
    assert.equal(fs.existsSync(overridePath), true);
    assert.equal(fs.readFileSync(path.join(outputPath, "indexes/files.json"), "utf8"), firstFileIndex);

    const validation = validateWorldPackage(outputPath, { allowOutside: true });
    assert.equal(validation.ok, true, validation.errors.join("\n"));
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("JSON Merge Patch supports replacement, deletion, and nested updates", () => {
  assert.deepEqual(
    applyMergePatch(
      { keep: 1, remove: 2, nested: { old: true, keep: "yes" } },
      { remove: null, nested: { old: false, added: 3 } },
    ),
    { keep: 1, nested: { old: false, keep: "yes", added: 3 } },
  );
});

test("world package reader searches entities and builds a bounded GM context slice", () => {
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tas-world-reader-"));
  const sourcePath = path.join(temporaryRoot, "fixture.json");
  const outputPath = path.join(temporaryRoot, "world");
  fs.writeFileSync(sourcePath, JSON.stringify(createFixture()), "utf8");

  try {
    convertExternalWorld({
      sourcePath,
      outputPath,
      id: "fixture-world",
      title: "Fixture World",
      allowOutside: true,
    });
    const world = new WorldPackage(outputPath, { validate: true, allowOutside: true });
    const search = world.searchEntities("harbor", { kinds: ["location"] });
    assert.equal(search.length, 1);
    assert.equal(search[0].id, "location:Harbor");
    assert.equal(search[0].content.gmSummary, "A smuggler owns the west pier");

    const context = world.buildGmContext({
      entityIds: ["location:Harbor"],
      relatedDepth: 1,
      loreIds: ["lore:tides"],
      promptIds: ["ai-task:Story"],
    });
    assert.deepEqual(new Set(context.entities.map((entry) => entry.id)), new Set([
      "location:Harbor",
      "region:Harbor District",
      "area:Harbor::Gate",
      "area:Harbor::Pier",
    ]));
    assert.equal(context.lore[0].text, "The tide turns twice each day.");
    assert.match(context.prompts[0].text, /Keep the harbor active/);
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});
