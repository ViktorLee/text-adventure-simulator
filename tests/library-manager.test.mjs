import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { createAiBridge } from "../scripts/ai-bridge.mjs";
import {
  duplicateSave,
  getWorldDetails,
  importExternalWorld,
  libraryStatus,
  listSaves,
  listWorlds,
  paginateWorldEntities,
  readSaveSnapshot,
  restoreSave,
  searchWorldEntities,
  trashSave,
  validateInstalledWorld,
  writeSaveSnapshot,
} from "../scripts/library-manager.mjs";

function createExternalFixture() {
  return {
    heroesVersion: 35,
    mods: [{ shortId: "library-fixture", version: 1 }],
    realms: {
      Coast: { name: "The Coast", basicInfo: "A stormy coast", known: true },
    },
    locations: {
      Harbor: {
        name: "Harbor",
        realm: "Coast",
        known: true,
        basicInfo: "A crowded harbor",
        areas: {
          Gate: { description: "The rain-soaked gate", paths: ["Pier"] },
          Pier: { description: "A timber pier", paths: ["Gate"] },
        },
      },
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
    worldLore: {
      tides: { text: "The tide turns twice each day." },
    },
    aiInstructions: {
      Story: { custom: "Keep the harbor active." },
    },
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
    assert.equal(readJson(path.join(roots.worldsRoot, "fixture-world", "manifest.json")).source.sourceFile, "Fixture World.json");

    const listed = listWorlds(roots.worldsRoot);
    assert.equal(listed.worlds.length, 1);
    assert.equal(listed.worlds[0].status, "ready");

    const details = getWorldDetails(roots.worldsRoot, "fixture-world");
    assert.equal(details.storyStarts[0].name, "Arrival");
    assert.equal(details.description, "A stormy coast");
    assert.ok(details.kinds.some(entry => entry.kind === "location"));

    const entities = searchWorldEntities(roots.worldsRoot, "fixture-world", { query: "harbor", kind: "location" });
    assert.equal(entities.length, 1);
    assert.equal(entities[0].id, "location:Harbor");
    const secondPage = paginateWorldEntities(roots.worldsRoot, "fixture-world", { limit: 1, page: 2 });
    assert.equal(secondPage.page, 2);
    assert.equal(secondPage.pageSize, 1);
    assert.ok(secondPage.total > 1);
    assert.equal(secondPage.entities.length, 1);
    assert.equal(validateInstalledWorld(roots.worldsRoot, "fixture-world").ok, true);

    const renamedDirectory = "Renamed World 世界包";
    fs.renameSync(path.join(roots.worldsRoot, "fixture-world"), path.join(roots.worldsRoot, renamedDirectory));
    const renamedList = listWorlds(roots.worldsRoot);
    assert.equal(renamedList.worlds[0].key, renamedDirectory);
    assert.equal(renamedList.worlds[0].id, "fixture-world");
    assert.equal(getWorldDetails(roots.worldsRoot, renamedDirectory).id, "fixture-world");
    assert.equal(getWorldDetails(roots.worldsRoot, "fixture-world").key, renamedDirectory);
    assert.equal(searchWorldEntities(roots.worldsRoot, renamedDirectory, { query: "harbor", kind: "location" }).length, 1);
    assert.equal(validateInstalledWorld(roots.worldsRoot, renamedDirectory).ok, true);

    const status = libraryStatus(roots);
    assert.equal(status.deterministic, true);
    assert.deepEqual(status.roots, { worlds: "worlds/", saves: "saves/" });
    assert.deepEqual(status.counts, { worlds: 1, saves: 0, trash: 0 });
  } finally {
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("External V34 imports migrate deterministically to the current format while retaining original provenance", () => {
  const roots = createRoots("tas-library-v34-");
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
    assert.equal(manifest.source.heroesVersion, 35);
    assert.equal(manifest.source.inputHeroesVersion, 34);
    assert.deepEqual(manifest.source.migrations, [{ from: 34, to: 35 }]);
    assert.equal(readJson(path.join(roots.worldsRoot, "legacy-world", "provenance", "original-source.json")).heroesVersion, 34);
    assert.equal(validateInstalledWorld(roots.worldsRoot, "legacy-world").ok, true);

    assert.throws(() => importExternalWorld({
      worldsRoot: roots.worldsRoot,
      sourceText: JSON.stringify({ ...fixture, heroesVersion: 36 }),
      fileName: "future-world.json",
      id: "future-world",
      title: "Future World",
    }), /newer than the supported format/i);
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
      currentTurn: 3,
      currentLocationId: "area:Harbor::Gate",
      state: { turn: 3, scene: { areaId: "area:Harbor::Gate" } },
    });
    const snapshot = readSaveSnapshot(roots.savesRoot, "slot-one");
    assert.equal(snapshot.state.scene.areaId, "area:Harbor::Gate");

    let listed = listSaves(roots.savesRoot);
    assert.equal(listed.saves.length, 1);
    assert.equal(listed.saves[0].currentTurn, 3);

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

test("unified local service exposes functional library routes", async () => {
  const roots = createRoots("tas-library-api-");
  const bridge = createAiBridge({ port: 0, staticRoot: null, worldsRoot: roots.worldsRoot, savesRoot: roots.savesRoot });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    const initial = await fetch(`${baseUrl}/library/status`).then(response => response.json());
    assert.deepEqual(initial.counts, { worlds: 0, saves: 0, trash: 0 });

    const savedResponse = await fetch(`${baseUrl}/library/saves`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: "api-save", title: "API Save", worldId: "api-fixture", currentTurn: 2, state: { turn: 2 } }),
    });
    assert.equal(savedResponse.status, 201);
    const savedSnapshot = await fetch(`${baseUrl}/library/saves/api-save`).then(response => response.json());
    assert.equal(savedSnapshot.save.state.turn, 2);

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

    const worlds = await fetch(`${baseUrl}/library/worlds`).then(response => response.json());
    assert.equal(worlds.worlds.length, 1);
    const entities = await fetch(`${baseUrl}/library/worlds/api-fixture/entities?query=harbor&kind=location&page=1&limit=1`).then(response => response.json());
    assert.equal(entities.entities[0].id, "location:Harbor");
    assert.equal(entities.page, 1);
    assert.equal(entities.pageSize, 1);
    assert.equal(entities.total, 1);
    const validation = await fetch(`${baseUrl}/library/worlds/api-fixture/validate`, { method: "POST" }).then(response => response.json());
    assert.equal(validation.validation.ok, true);
  } finally {
    await bridge.close();
    fs.rmSync(roots.root, { recursive: true, force: true });
  }
});

test("main menu contains the bilingual library module with four local views", () => {
  const html = fs.readFileSync(new URL("../src/index.html", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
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
  assert.match(app, /function enterGame\(\)[\s\S]*?startStory\(\)/);
  assert.match(app, /showMainMenu\('home'\)/);
  assert.match(styles, /\.library-subnav/);
  assert.match(styles, /\.main-menu-library/);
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
  assert.doesNotMatch(html, /library-world-layout/);
  assert.doesNotMatch(app, /world-detail-content-grid/);
  assert.doesNotMatch(app, /world\.heroesVersion/);
});
