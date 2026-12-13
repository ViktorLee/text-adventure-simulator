import { createRequire } from 'node:module';
import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const require = createRequire(import.meta.url);
const { browserSessionMetadata, createBrowserSession } = require('./fixtures.cjs');
const sessionRuntime = require('../../src/session-runtime.js');
const sessionStorageKey = 'text-adventure-current-session-v2';

async function attachVisualEvidence(page, testInfo, name) {
  await page.waitForTimeout(350);
  const body = await page.screenshot({ fullPage: false });
  const directory = process.env.TAS_VISUAL_EVIDENCE_DIR;
  if (directory) {
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(`${directory}/${name}.png`, body);
  }
  await testInfo.attach(name, { body, contentType: 'image/png' });
}

async function readFixtureSession(page, fallback) {
  try {
    return await page.evaluate(key => {
      try { return JSON.parse(localStorage.getItem(key) || 'null'); }
      catch { return null; }
    }, sessionStorageKey) || fallback;
  } catch {
    return fallback;
  }
}

async function prepareSessionPage(page, options = {}) {
  const session = options.session || createBrowserSession(options);
  const sourceSession = options.legacySession || options.sessionSource || session;
  const metadata = browserSessionMetadata(session);
  const worldRoutePath = `/library/worlds/${encodeURIComponent(metadata.worldId)}`;
  const worldValidateRoutePath = `${worldRoutePath}/validate`;
  const worldMapImageRoutePath = `${worldRoutePath}/map-image`;
  const resolverContext = {
    ...(options.resolverContext || {}),
    ...(options.localCheck ? {
      checkRules: {
        ...(options.resolverContext?.checkRules || {}),
        'check:window-carving': {
          id: 'check:window-carving',
          kind: 'simple-check',
          skillId: 'skill:notice',
          difficulty: 10
        }
      },
      authoritativeEntities: {
        ...(options.resolverContext?.authoritativeEntities || {}),
        'object:window-carving': { id: 'object:window-carving', kind: 'object', name: 'Window carving' }
      }
    } : {})
  };
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(storageKey, storageValue) {
      if (window.__e2eFailSessionSave && storageKey === key) throw new DOMException('Fixture storage failure', 'QuotaExceededError');
      return originalSetItem.call(this, storageKey, storageValue);
    };
  }, { key: sessionStorageKey, value: session });
  await page.route(url => url.pathname === worldRoutePath, async route => {
    const routeSession = await readFixtureSession(page, session);
    const legacyWorld = routeSession.world || sourceSession.world || session.world || {};
    const routeWorld = routeSession.worldRef || legacyWorld;
    const storyStart = routeSession.storyStart || sourceSession.storyStart || session.storyStart || null;
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, world: { ...legacyWorld, ...routeWorld, ...(options.worldPresentation || {}), id: metadata.worldId, key: metadata.worldId, title: routeWorld.title || '测试世界', worldVersion: routeWorld.version || routeWorld.worldVersion || '1.0.0', sourceHash: routeWorld.hash || routeWorld.sourceHash || 'fixture-hash', resolverContext, storyStarts: storyStart ? [storyStart] : [] } })
    });
  });
  await page.route(url => url.pathname === worldValidateRoutePath, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, validation: { ok: true, mountable: true, packageValid: true, errors: [], warnings: [] } })
  }));
  await page.route('**/library/saves', route => route.request().method() === 'GET'
    ? route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, saves: [{ id: metadata.sessionId, title: metadata.playerName, worldId: metadata.worldId, currentTurn: metadata.currentTurn, updatedAt: metadata.updatedAt, status: 'ready' }], trash: [] })
      })
    : route.fallback());
  await page.route(url => url.pathname === `/library/saves/${encodeURIComponent(metadata.sessionId)}`, async route => {
    const routeSession = await readFixtureSession(page, session);
    const routeMetadata = browserSessionMetadata(routeSession);
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, save: { metadata: { id: routeMetadata.sessionId, updatedAt: routeMetadata.updatedAt }, state: routeSession } })
    });
  });
  await page.route(url => url.pathname === `/library/saves/${encodeURIComponent(metadata.sessionId)}/migrate-v2`, async route => {
    const storedSession = await readFixtureSession(page, session);
    const routeSession = storedSession.formatVersion === 1
      ? storedSession
      : (sourceSession.formatVersion === 1 ? sourceSession : session);
    if (routeSession.formatVersion !== 1) return route.fallback();
    const routeMetadata = browserSessionMetadata(routeSession);
    const sessionAreaOverlays = Object.fromEntries((routeSession.currentLocation?.areas || []).map(area => [area.id, {
      ...area,
      locationName: routeSession.currentLocation?.name || ''
    }]));
    const migrated = sessionRuntime.migrateSessionV1ToV2(routeSession, {
      timestamp: routeMetadata.updatedAt,
      sourceHash: routeSession.world?.sourceHash || 'fixture-hash',
      knownAreaIds: Object.keys(sessionAreaOverlays),
      sessionAreaOverlays
    }).session;
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, save: { metadata: { id: routeMetadata.sessionId, updatedAt: migrated.updatedAt }, state: migrated } })
    });
  });
  await page.route(url => url.hostname === 'assets.example.test', route => {
    if (route.request().url().includes('missing-region')) return route.fulfill({ status: 404, body: '' });
    const vertical = route.request().url().includes('vertical-location');
    return route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: vertical
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="120"><rect width="90" height="120" fill="#3f6f78"/><circle cx="45" cy="35" r="18" fill="#d8c181"/></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80"><rect width="240" height="80" fill="#6a8452"/></svg>'
    });
  });
  await page.route(url => url.pathname === worldMapImageRoutePath, route => {
    const remoteUrl = new URL(route.request().url()).searchParams.get('url') || '';
    if (remoteUrl.includes('missing-region')) return route.fulfill({ status: 404, body: '' });
    const nonSquare = remoteUrl.includes('non-square-region');
    return route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: nonSquare
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80"><rect width="240" height="80" fill="#6a8452"/></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#6a8452"/></svg>'
    });
  });
  await page.goto('/index.html?e2e=task11');
  await expect(page.getByRole('button', { name: /继续当前会话|Continue current session/ })).toBeEnabled();
}

async function enterSession(page, options = {}) {
  const preparedOptions = { ...options };
  if (!options.keepQuestOffer) {
    preparedOptions.session = sessionWithoutOfferedQuest(options.session || createBrowserSession(options));
  }
  await prepareSessionPage(page, preparedOptions);
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#mainMenu')).toBeHidden();
  await expect(page.locator('#sceneName')).toHaveText(options.expectedSceneName || '港镇 — 炉边屋');
  await expect(page.locator('#turnStatus')).toContainText('可以行动');
}

function sessionWithoutOfferedQuest(source) {
  const session = JSON.parse(JSON.stringify(source));
  if (session.objective?.status === 'offered') session.objective.status = 'declined';
  for (const quest of session.quests || []) {
    if (quest.status === 'offered') quest.status = 'declined';
  }
  return session;
}

async function finishPresentation(page) {
  await expect.poll(async () => await page.locator('#dialogueLayer').isVisible()
    || ['idle', 'error'].includes(await page.locator('#turnStatus').getAttribute('data-state'))).toBe(true);
  if (await page.locator('#dialogueLayer').isVisible()) {
    await page.locator('#dialogueNext').click();
    await expect(page.locator('#dialogueLayer')).toBeHidden();
  }
  await expect.poll(async () => await page.locator('#turnStatus').getAttribute('data-state')).not.toBe('busy');
}

async function routeOpeningWorld(page, {
  worldId = 'opening-world',
  sourceLanguage = 'en',
  premadeCharacter = null,
  openingPrompt = 'Establish external pressure without deciding the player response.',
  openingCharacters = [],
  onGmTurn
} = {}) {
  const character = premadeCharacter || {
    id: 'actor:starter',
    name: 'Starter',
    gender: 'non-binary',
    description: 'A patient traveler.',
    items: [],
    equipment: []
  };
  const startId = 'start:opening';
  const world = {
    key: worldId,
    id: worldId,
    title: 'Opening World',
    worldVersion: '1.0.0',
    sourceHash: `hash:${worldId}`,
    sourceLanguage,
    language: sourceLanguage,
    mountable: true,
    description: 'A compact opening fixture.',
    manifest: { entryPoints: { defaultStoryStartId: startId } },
    kinds: [],
    premadeCharacters: [character],
    characterArchetypes: [],
    storyStartSummary: { total: 1, playable: 1, blocked: 0 },
    storyStarts: [{ id: startId, name: 'Arrival', description: 'A quiet arrival.', playable: true, unavailableCodes: [], unavailableReasons: [] }],
    characterCreation: { enabled: true, categories: [], traits: [], attributeSettings: { attributeNames: [], startingAttributeValue: 0 }, defaultSelection: { presetId: null, selectedTraitIds: [], attributeValues: {} } },
    worldMap: { regions: [], locations: [{ id: 'location:home', name: 'Village', region: '', visibility: 'known' }] }
  };
  const start = {
    id: startId,
    name: 'Arrival',
    description: 'A quiet arrival.',
    openingPrompt,
    beat: 'Rain taps the window.',
    startLocationId: 'location:home',
    startAreaId: 'area:home',
    requiredActorTemplateIds: openingCharacters.map(character => character.id),
    forbiddenActorTemplateIds: [],
    openingCharacters,
    sceneCharacters: openingCharacters,
    locations: [{
      id: 'location:home',
      name: 'Village',
      areaId: 'area:home',
      areaName: 'Room',
      summary: 'A quiet room.',
      exits: [],
      areas: [{ id: 'area:home', name: 'Room', summary: 'A quiet room.', exits: [], sceneCharacters: openingCharacters }]
    }]
  };
  await page.route(url => url.pathname === '/library/worlds', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, worlds: [world], trash: [] })
  }));
  await page.route(url => url.pathname === `/library/worlds/${worldId}/setup`, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, world })
  }));
  await page.route(url => url.pathname === `/library/worlds/${worldId}/validate`, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, validation: { ok: true, mountable: true } })
  }));
  await page.route(url => url.pathname === `/library/worlds/${worldId}/start/${startId}`
    || url.pathname === `/library/worlds/${worldId}/start/${encodeURIComponent(startId)}`, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, start })
  }));
  await page.route(url => url.pathname === `/library/worlds/${worldId}`, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, world: { ...world, storyStarts: [start] } })
  }));
  if (onGmTurn) await page.route(url => url.pathname === '/gm/turn', onGmTurn);
  return { world, start, character };
}

async function startPremadeOpening(page, { uiLanguage = 'zh-CN', narrativeLanguage = 'en', beforeStart = null } = {}) {
  await page.goto('/index.html?e2e=opening-recovery');
  if (uiLanguage === 'en') {
    await page.locator('#openMenuSettings').click();
    await page.locator('#settingsTabDisplay').click();
    await page.locator('[data-ui-language="en"]').click();
    await page.locator('#settingsPanel .close-panel').click();
  }
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator(`[data-narrative-language="${narrativeLanguage}"]`).click();
  await page.locator('#continueLanguageSelection').click();
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-premade-character]').first().click();
  if (beforeStart) await beforeStart(page);
  await page.locator('#startWithPremade').click();
  await page.locator('#openJourneyReview').click();
  await expect(page.locator('[data-main-menu-page="journey-review"]')).toBeVisible();
  await page.locator('#startAdventure').click();
}

async function openJourneyReview(page) {
  await page.locator('#openJourneyReview').click();
  await expect(page.locator('[data-main-menu-page="journey-review"]')).toBeVisible();
}

function boxesOverlap(left, right) {
  return left.x < right.x + right.width
    && left.x + left.width > right.x
    && left.y < right.y + right.height
    && left.y + left.height > right.y;
}

function sourceValues(value) {
  return Array.isArray(value) ? value : Object.values(value || {});
}

function createLarionMapSession() {
  const source = JSON.parse(fs.readFileSync(new URL('../../docs/external-reference/archived-world-packages/custom-world-larion-20260810.json', import.meta.url), 'utf8'));
  const regions = sourceValues(source.regions).map((region, index) => ({
    id: `region:larion:${index}`,
    name: region.name,
    realm: region.realm || 'Larion',
    summary: region.basicInfo || '',
    x: Number(region.x),
    y: Number(region.y),
    known: region.known !== false,
    visibility: region.known === false ? 'unknown' : 'known',
    imageUrl: region.imageUrl || null
  }));
  const locations = sourceValues(source.locations).map((location, index) => ({
    id: `location:larion:${index}`,
    name: location.name,
    realm: 'Larion',
    region: location.region,
    summary: location.basicInfo || '',
    x: Number(location.x),
    y: Number(location.y),
    radius: Number(location.radius),
    known: location.known !== false,
    visibility: location.known === false ? 'unknown' : 'known',
    imageUrl: location.imageUrl || null
  }));
  const current = locations.find(location => location.name === 'Black Tower')
    || locations.find(location => location.known)
    || locations[0];
  const session = createBrowserSession();
  const worldMap = {
    coordinateBasis: { regionSize: Number(source.locationSettings.regionSize), min: -50, max: 50, positiveY: 'north' },
    realms: [{ id: 'Larion', name: 'Larion' }],
    regions,
    locations
  };
  session.world.title = 'Larion';
  session.world.worldMap = worldMap;
  session.world.map = worldMap;
  session.currentLocation = {
    ...session.currentLocation,
    id: current.id,
    name: current.name,
    region: current.region,
    realm: current.realm,
    summary: current.summary
  };
  session.storyStart.locations[0] = {
    ...session.storyStart.locations[0],
    id: current.id,
    name: current.name,
    region: current.region,
    realm: current.realm,
    summary: current.summary
  };
  return { session, current, regions, locations };
}

function createGreenmeadowAreaSession() {
  const source = JSON.parse(fs.readFileSync(new URL('../../docs/external-reference/archived-world-packages/custom-world-larion-20260810.json', import.meta.url), 'utf8'));
  const greenmeadow = source.locations.Greenmeadow;
  const areaEntries = Object.entries(greenmeadow.areas);
  const areaIds = new Map(areaEntries.map(([name], index) => [name, `area:greenmeadow:${index}`]));
  const areas = areaEntries.map(([name, area]) => ({
    id: areaIds.get(name),
    name,
    summary: area.description,
    exits: (area.paths || []).filter(path => areaIds.has(path)).map(path => ({
      id: areaIds.get(path),
      name: path,
      summary: greenmeadow.areas[path]?.description || ''
    })),
    sceneCharacters: []
  }));
  const elder = areas.find(area => area.name === "The Elder's House");
  const location = {
    id: 'location:larion:greenmeadow',
    name: greenmeadow.name,
    region: greenmeadow.region,
    realm: 'Larion',
    summary: greenmeadow.basicInfo,
    imageUrl: greenmeadow.imageUrl,
    areaId: elder.id,
    areaName: elder.name,
    exits: elder.exits,
    areas,
    sceneCharacters: []
  };
  const session = createBrowserSession();
  session.world.title = 'Larion';
  const worldMap = {
    coordinateBasis: { regionSize: 100, min: -50, max: 50, positiveY: 'north' },
    regions: [{ id: 'region:larion:silvervale', name: greenmeadow.region, realm: 'Larion', x: 0, y: 0, visibility: 'known' }],
    locations: [{
      id: location.id,
      name: location.name,
      region: location.region,
      realm: location.realm,
      summary: location.summary,
      imageUrl: greenmeadow.imageUrl,
      x: Number(greenmeadow.x),
      y: Number(greenmeadow.y),
      radius: Number(greenmeadow.radius),
      visibility: 'known'
    }]
  };
  session.world.worldMap = worldMap;
  session.world.map = worldMap;
  session.currentLocation = structuredClone(location);
  session.storyStart.locations = [structuredClone(location)];
  session.scene = { characterIds: [], characters: [] };
  return {
    session,
    location,
    current: elder,
    villageGreen: areas.find(area => area.name === 'The Village Green'),
    forestEdge: areas.find(area => area.name === 'The Forest Edge')
  };
}

function createGenericMapSession() {
  const regions = [
    { id: 'region:synthetic:origin', name: 'Origin', realm: 'Synthetic Realm', x: 0, y: 0, visibility: 'known' },
    { id: 'region:synthetic:east-1', name: 'East One', realm: 'Synthetic Realm', x: 10, y: 0, visibility: 'known' },
    {
      id: 'region:synthetic:east-2',
      name: 'East Two',
      realm: 'Synthetic Realm',
      x: 20,
      y: 0,
      visibility: 'known',
      imageUrl: 'https://assets.example.test/non-square-region.svg',
      imageFocus: '25% 70%'
    },
    { id: 'region:synthetic:failed', name: 'Failed Image', realm: 'Synthetic Realm', x: 30, y: 10, visibility: 'known', imageUrl: 'https://assets.example.test/missing-region.svg' },
    { id: 'region:synthetic:east-4', name: 'East Four', realm: 'Synthetic Realm', x: 40, y: 0, visibility: 'known' },
    { id: 'region:synthetic:north-1', name: 'North One', realm: 'Synthetic Realm', x: 0, y: 10, visibility: 'known' },
    { id: 'region:synthetic:north-2', name: 'North Two', realm: 'Synthetic Realm', x: 0, y: 20, visibility: 'known' },
    { id: 'region:synthetic:unplaced', name: 'Unplaced', realm: 'Synthetic Realm', x: null, y: null, visibility: 'known' }
  ];
  const exitNames = [
    'Amber Hall',
    'Blue Workshop',
    'Cedar Court',
    'A Very Long Gallery Name That Must Wrap',
    'Eastern Archive',
    'Foundry Walk'
  ];
  const exitAreas = exitNames.map((name, index) => ({
    id: `area:synthetic:exit-${index}`,
    name,
    summary: `${name} summary.`,
    exits: [{ id: 'area:synthetic:center', name: 'Central Chamber' }],
    sceneCharacters: []
  }));
  const center = {
    id: 'area:synthetic:center',
    name: 'Central Chamber',
    summary: 'A central chamber.',
    exits: exitAreas.map(area => ({ id: area.id, name: area.name, summary: area.summary })),
    sceneCharacters: []
  };
  const location = {
    id: 'location:synthetic:hub',
    name: 'Synthetic Hub',
    region: 'region:synthetic:origin',
    realm: 'Synthetic Realm',
    summary: 'A generated regression location.',
    areaId: center.id,
    areaName: center.name,
    exits: center.exits,
    areas: [center, ...exitAreas],
    sceneCharacters: []
  };
  const worldMap = {
    coordinateBasis: { regionSize: 100, min: -50, max: 50, positiveY: 'north' },
    realms: [{ id: 'Synthetic Realm', name: 'Synthetic Realm' }],
    regions,
    locations: [{
      id: location.id,
      name: location.name,
      region: location.region,
      realm: location.realm,
      summary: location.summary,
      imageUrl: 'https://assets.example.test/vertical-location.svg',
      x: 0,
      y: 0,
      radius: 1,
      visibility: 'known'
    }, {
      id: 'location:synthetic:remote',
      name: 'Remote Observatory',
      region: location.region,
      realm: location.realm,
      summary: 'A quiet observatory with a complete public description for detail-sheet verification.',
      areaId: 'area:synthetic:observatory',
      areaName: 'Observation Deck',
      areas: [{
        id: 'area:synthetic:observatory',
        name: 'Observation Deck',
        summary: 'A circular deck beneath the open sky.',
        exits: [],
        sceneCharacters: []
      }],
      exits: [],
      x: 28,
      y: -22,
      radius: 1,
      visibility: 'known'
    }, {
      id: 'location:synthetic:unlocated',
      name: 'Unlocated Refuge',
      region: location.region,
      realm: location.realm,
      summary: 'A known place whose formal local coordinates are unavailable.',
      visibility: 'known'
    }]
  };
  const session = createBrowserSession();
  session.world.title = 'Synthetic World';
  session.world.worldMap = worldMap;
  session.world.map = worldMap;
  session.currentLocation = structuredClone(location);
  session.storyStart.locations = [
    structuredClone(location),
    structuredClone({
      ...worldMap.locations[1],
      sceneCharacters: []
    })
  ];
  session.scene = { characterIds: [], characters: [] };
  return {
    session,
    regions,
    location,
    center,
    exitAreas,
    remoteLocation: worldMap.locations[1],
    unlocatedLocation: worldMap.locations[2]
  };
}

function createAreaCountSession(exitCount, { simple = false } = {}) {
  const fixture = createGenericMapSession();
  const exits = fixture.exitAreas.slice(0, exitCount);
  fixture.center.exits = exits.map(area => ({ id: area.id, name: area.name, summary: area.summary }));
  fixture.location.exits = fixture.center.exits;
  fixture.location.areas = simple ? [] : [fixture.center, ...exits];
  fixture.location.areaId = simple ? '' : fixture.center.id;
  fixture.location.areaName = simple ? '' : fixture.center.name;
  fixture.session.id = `session:area-count:${simple ? 'simple' : exitCount}`;
  fixture.session.currentLocation = structuredClone(fixture.location);
  fixture.session.storyStart.locations = [structuredClone(fixture.location)];
  return fixture;
}

function addLocationSettlements(session, settlements, { turn = 1 } = {}) {
  session.narrative.records.push({
    id: `record:settlement:${turn}`,
    turn,
    kind: 'turn',
    action: 'Inspect location settlement navigation.',
    text: 'The map record settles into place.',
    blocks: [{
      id: `settlement:${turn}`,
      type: 'narration',
      characterActions: [],
      text: 'The map record settles into place.'
    }],
    settlements,
    createdAt: '2026-07-26T10:00:00.000Z'
  });
}

function createSettlementNavigationSession() {
  const fixture = createGenericMapSession();
  const longDescription = 'The central chamber preserves a deliberately long public description so the settlement card must keep a stable height while the complete wording remains available in the shared detail sheet. '.repeat(4).trim();
  fixture.location.summary = longDescription;
  fixture.session.currentLocation.summary = longDescription;
  fixture.session.storyStart.locations[0].summary = longDescription;
  fixture.session.world.worldMap.locations[0].summary = longDescription;
  fixture.session.world.map.locations[0].summary = longDescription;
  const legacySession = structuredClone(fixture.session);
  const areas = fixture.location.areas.map(area => area.id);
  fixture.session = sessionRuntime.migrateSessionV1ToV2(fixture.session, {
    timestamp: fixture.session.createdAt,
    sourceHash: 'fixture-hash',
    knownAreaIds: areas,
    sessionAreaOverlays: Object.fromEntries(fixture.location.areas.map(area => [area.id, {
      ...area,
      locationName: fixture.location.name
    }]))
  }).session;
  addLocationSettlements(fixture.session, [{
    kind: 'location-changed',
    locationId: fixture.location.id,
    areaId: fixture.center.id
  }, {
    kind: 'location-changed',
    locationId: fixture.remoteLocation.id,
    areaId: fixture.remoteLocation.areaId
  }]);
  return { ...fixture, legacySession, longDescription };
}

function pngDimensions(buffer) {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

async function worldMapGeometry(page) {
  return page.evaluate(() => {
    const viewport = document.querySelector('#mapViewport').getBoundingClientRect();
    const intersect = rect => rect.right > viewport.left && rect.left < viewport.right
      && rect.bottom > viewport.top && rect.top < viewport.bottom;
    const project = node => {
      const rect = node.getBoundingClientRect();
      return {
        id: node.dataset.location,
        name: node.querySelector('strong')?.textContent || '',
        worldX: Number(node.dataset.worldX),
        worldY: Number(node.dataset.worldY),
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        right: rect.right,
        bottom: rect.bottom,
        visible: intersect(rect)
      };
    };
    return {
      window: { width: window.innerWidth, height: window.innerHeight, devicePixelRatio: window.devicePixelRatio },
      viewport: { x: viewport.x, y: viewport.y, width: viewport.width, height: viewport.height, right: viewport.right, bottom: viewport.bottom },
      regions: [...document.querySelectorAll('.map-region-tile')].map(project),
      locations: [...document.querySelectorAll('.session-world-location')].map(project)
    };
  });
}

function tileGap(left, right, axis) {
  if (axis === 'x') return right.x - (left.x + left.width);
  return right.y - (left.y + left.height);
}

function tileOverlap(left, right, axis) {
  return Math.max(0, -tileGap(left, right, axis));
}

async function stableBoundingBox(locator) {
  let previous = null;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const current = await locator.boundingBox();
    if (!current) {
      await locator.page().waitForTimeout(100);
      continue;
    }
    if (previous && ['x', 'y', 'width', 'height'].every(key => Math.abs(current[key] - previous[key]) < .1)) return current;
    previous = current;
    await locator.page().waitForTimeout(100);
  }
  return previous;
}

async function localAreaGeometry(page) {
  return page.evaluate(() => {
    const point = (x, y, matrix) => new DOMPoint(x, y).matrixTransform(matrix);
    const dots = [...document.querySelectorAll('.session-map-node')].map(node => {
      const rect = node.querySelector('i').getBoundingClientRect();
      const label = node.querySelector('span').getBoundingClientRect();
      return {
        id: node.dataset.location,
        name: node.querySelector('strong')?.textContent || '',
        x: rect.x + rect.width / 2,
        y: rect.y + rect.height / 2,
        radius: rect.width / 2,
        label: { x: label.x, y: label.y, width: label.width, height: label.height }
      };
    });
    const edges = [...document.querySelectorAll('.session-map-links line')].map(line => {
      const matrix = line.getScreenCTM();
      const start = point(line.getPointAtLength(0).x, line.getPointAtLength(0).y, matrix);
      const finishPoint = line.getPointAtLength(line.getTotalLength());
      const end = point(finishPoint.x, finishPoint.y, matrix);
      return { from: line.dataset.from, to: line.dataset.to, x1: start.x, y1: start.y, x2: end.x, y2: end.y };
    });
    return {
      window: { width: window.innerWidth, height: window.innerHeight, devicePixelRatio: window.devicePixelRatio },
      canvasTransform: getComputedStyle(document.querySelector('#mapCanvas')).transform,
      dots,
      edges
    };
  });
}

function pointDistance(left, right) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function localEdgeErrors(geometry) {
  const dots = new Map(geometry.dots.map(dot => [dot.id, dot]));
  return geometry.edges.map(edge => ({
    ...edge,
    startError: pointDistance({ x: edge.x1, y: edge.y1 }, dots.get(edge.from)),
    endError: pointDistance({ x: edge.x2, y: edge.y2 }, dots.get(edge.to))
  }));
}

function severeOverlapCount(nodes) {
  let count = 0;
  const visible = nodes.filter(node => node.visible);
  for (let leftIndex = 0; leftIndex < visible.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < visible.length; rightIndex += 1) {
      const left = visible[leftIndex];
      const right = visible[rightIndex];
      const width = Math.max(0, Math.min(left.right, right.right) - Math.max(left.x, right.x));
      const height = Math.max(0, Math.min(left.bottom, right.bottom) - Math.max(left.y, right.y));
      const overlap = width * height;
      const smaller = Math.min(left.width * left.height, right.width * right.height);
      if (smaller > 0 && overlap / smaller > 0.35) count += 1;
    }
  }
  return count;
}

function mapCameraSnapshot(node) {
  return node.dataset.worldCamera
    ? JSON.stringify([...node.querySelectorAll('.map-region-tile:not([hidden])')].map(tile => [tile.dataset.location, tile.style.left, tile.style.top, tile.style.width]))
    : getComputedStyle(node).transform;
}

async function panNodeIntoView(page, locator) {
  const viewportLocator = page.locator('#mapViewport');
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const viewport = await viewportLocator.boundingBox();
    const target = await locator.boundingBox() || await locator.evaluate(node => {
      const canvas = node.closest('[data-world-camera]');
      const reference = canvas?.querySelector('.map-region-tile:not([hidden])');
      if (!reference) return null;
      const viewport = canvas.getBoundingClientRect();
      const tile = reference.getBoundingClientRect();
      const side = parseFloat(canvas.style.getPropertyValue('--region-tile-side'));
      const scale = tile.width / side;
      const centerX = tile.x + tile.width / 2;
      const centerY = tile.y + tile.height / 2;
      const x = centerX + (parseFloat(node.style.getPropertyValue('--x')) - parseFloat(reference.style.getPropertyValue('--x'))) / 100 * viewport.width * scale;
      const y = centerY + (parseFloat(node.style.getPropertyValue('--y')) - parseFloat(reference.style.getPropertyValue('--y'))) / 100 * viewport.height * scale;
      const size = node.classList.contains('map-region-tile') ? tile.width : 32;
      return { x: x - size / 2, y: y - size / 2, width: size, height: size };
    });
    if (!viewport || !target) {
      await page.waitForTimeout(100);
      continue;
    }
    if (target.x >= viewport.x
      && target.x + target.width <= viewport.x + viewport.width
      && target.y >= viewport.y
      && target.y + target.height <= viewport.y + viewport.height) return true;
    const horizontal = viewport.x + viewport.width / 2 - (target.x + target.width / 2);
    const vertical = viewport.y + viewport.height / 2 - (target.y + target.height / 2);
    const start = await page.evaluate(({ viewport, horizontal, vertical }) => {
      const { x, y, width, height } = viewport;
      const horizontalStart = horizontal >= 0 ? 0.2 : 0.8;
      const verticalStart = vertical >= 0 ? 0.2 : 0.8;
      const candidates = [
        [horizontalStart, verticalStart],
        [horizontalStart, 0.5],
        [0.5, verticalStart],
        [horizontalStart, verticalStart === 0.2 ? 0.8 : 0.2]
      ];
      for (let top = 0.05; top <= 0.95; top += 0.05) {
        for (let left = 0.05; left <= 0.95; left += 0.05) candidates.push([left, top]);
      }
      const point = candidates.find(([left, top]) => {
        const target = document.elementFromPoint(x + width * left, y + height * top);
        return target && !target.closest('[data-location], .map-zoom-hint');
      }) || candidates[0];
      return { x: x + width * point[0], y: y + height * point[1] };
    }, { viewport, horizontal, vertical });
    const end = {
      x: Math.max(viewport.x + 4, Math.min(viewport.x + viewport.width - 4, start.x + Math.sign(horizontal) * viewport.width * 0.48)),
      y: Math.max(viewport.y + 4, Math.min(viewport.y + viewport.height - 4, start.y + Math.sign(vertical) * viewport.height * 0.48))
    };
    await page.mouse.move(start.x, start.y);
    const button = await page.locator('[data-map-mode="world"]').evaluate(node => node.classList.contains('active') ? 'middle' : 'left');
    await page.mouse.down({ button });
    await page.mouse.move(end.x, end.y, { steps: 8 });
    await page.mouse.up({ button });
    await page.waitForTimeout(180);
  }
  const viewport = await viewportLocator.boundingBox();
  const target = await locator.boundingBox();
  return Boolean(viewport && target
    && target.x >= viewport.x
    && target.x + target.width <= viewport.x + viewport.width
    && target.y >= viewport.y
    && target.y + target.height <= viewport.y + viewport.height);
}

test('Larion Region tiles form a square contiguous grid in wide and desktop viewports', async ({ page }, testInfo) => {
  const fixture = createLarionMapSession();
  const evidenceRoot = 'test-results/world-map-spatial';
  fs.mkdirSync(evidenceRoot, { recursive: true });
  const results = [];
  for (const [index, viewport] of [
    { name: 'wide', width: 3768, height: 1869 },
    { name: 'desktop', width: 1600, height: 900 }
  ].entries()) {
    await page.setViewportSize(viewport);
    if (index === 0) {
      await enterSession(page, {
        session: fixture.session,
        expectedSceneName: `${fixture.current.name} — 炉边屋`
      });
    } else {
      await page.reload();
      await page.getByRole('button', { name: /继续当前会话/ }).click();
      await expect(page.locator('#sceneName')).toHaveText(`${fixture.current.name} — 炉边屋`);
    }
    await page.locator('[data-panel="mapPanel"]').click();
    await page.locator('[data-map-mode="world"]').click();
    await page.waitForTimeout(1000);
    await expect(page.locator('.map-region-tile')).toHaveCount(25);
    await expect(page.locator('.map-zoom-hint')).toBeHidden();

    const geometry = await worldMapGeometry(page);
    const byName = name => geometry.regions.find(region => region.name === name);
    const horizontal = [byName('Duchy of Drusavia'), byName('Dunelands')].sort((left, right) => left.x - right.x);
    const vertical = [byName('Duchy of Drusavia'), byName('Silvervale')].sort((top, bottom) => top.y - bottom.y);
    const currentNeighbor = [byName('Whitecliff Downs'), byName('Duchy of Drusavia')].sort((left, right) => left.x - right.x);
    const missingGrid = [byName('Sanctuary Vale'), byName('Reedmoot Fens')].sort((top, bottom) => top.y - bottom.y);
    for (const region of geometry.regions) expect(Math.abs(region.width - region.height), region.name).toBeLessThanOrEqual(1);
    expect(Math.abs(tileGap(...horizontal, 'x'))).toBeLessThanOrEqual(1);
    expect(tileOverlap(...horizontal, 'x')).toBeLessThanOrEqual(1);
    expect(Math.abs(tileGap(...vertical, 'y'))).toBeLessThanOrEqual(1);
    expect(tileOverlap(...vertical, 'y')).toBeLessThanOrEqual(1);
    expect(Math.abs(tileGap(...currentNeighbor, 'x'))).toBeLessThanOrEqual(1);
    expect(tileGap(...missingGrid, 'y')).toBeGreaterThan(missingGrid[0].height * 1.9);

    const selectedNode = page.locator('.map-region-tile', { hasText: 'Whitecliff Downs' });
    await page.mouse.move(0, 0);
    const before = await stableBoundingBox(selectedNode);
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    expect(await stableBoundingBox(selectedNode)).toEqual(before);
    await page.mouse.click(before.x + before.width / 2, before.y + before.height / 2);
    expect(await stableBoundingBox(selectedNode)).toEqual(before);
    await expect(selectedNode).toHaveClass(/selected/);
    const selectedBox = await selectedNode.boundingBox();
    const locationCenters = await page.locator(`.session-world-location[data-region="${await selectedNode.getAttribute('data-location')}"]`).evaluateAll(nodes => nodes.map(node => {
      const rect = node.querySelector('i').getBoundingClientRect();
      return { id: node.dataset.location, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    }));
    expect(locationCenters.length).toBeGreaterThan(0);
    expect(locationCenters.every(point => point.x >= selectedBox.x && point.x <= selectedBox.x + selectedBox.width
      && point.y >= selectedBox.y && point.y <= selectedBox.y + selectedBox.height)).toBe(true);

    const screenshotPath = `${evidenceRoot}/${viewport.name}-contiguous-regions.png`;
    const image = await page.screenshot({ path: screenshotPath, fullPage: false });
    const result = {
      requestedViewport: { width: viewport.width, height: viewport.height },
      actualWindow: geometry.window,
      screenshot: pngDimensions(image),
      horizontal,
      horizontalGap: tileGap(...horizontal, 'x'),
      horizontalOverlap: tileOverlap(...horizontal, 'x'),
      vertical,
      verticalGap: tileGap(...vertical, 'y'),
      verticalOverlap: tileOverlap(...vertical, 'y'),
      currentNeighbor,
      currentNeighborGap: tileGap(...currentNeighbor, 'x'),
      missingGrid,
      missingGridGap: tileGap(...missingGrid, 'y'),
      selectedBox,
      locationCenters
    };
    results.push(result);
    await testInfo.attach(`${viewport.name}-contiguous-regions`, { body: image, contentType: 'image/png' });
    if (index === 0) await page.locator('#mapPanel .close-panel').click();
  }
  fs.writeFileSync(`${evidenceRoot}/contiguous-region-geometry.json`, JSON.stringify(results, null, 2));
});

test('Greenmeadow Local Area has one exit surface, stable radial nodes, and aligned edges', async ({ page }, testInfo) => {
  const fixture = createGreenmeadowAreaSession();
  const evidenceRoot = 'test-results/local-area-map';
  fs.mkdirSync(evidenceRoot, { recursive: true });
  const results = [];
  for (const [index, viewport] of [
    { name: 'wide', width: 3768, height: 1869 },
    { name: 'desktop', width: 1600, height: 900 }
  ].entries()) {
    await page.setViewportSize(viewport);
    if (index === 0) {
      await enterSession(page, {
        session: fixture.session,
        expectedSceneName: `${fixture.location.name} — ${fixture.current.name}`
      });
    } else {
      await page.reload();
      await page.getByRole('button', { name: /继续当前会话/ }).click();
      await expect(page.locator('#sceneName')).toHaveText(`${fixture.location.name} — ${fixture.current.name}`);
    }
    await page.locator('[data-panel="mapPanel"]').click();
    await page.locator('[data-map-mode="location"]').click();
    await page.waitForTimeout(550);
    await expect(page.locator('.session-map-node')).toHaveCount(3);
    await expect(page.locator('.session-map-links line')).toHaveCount(2);
    await expect(page.locator('#mapDetail h3')).toHaveText(fixture.location.name);
    await expect(page.locator('#mapDetail .session-map-exits span')).toHaveCount(0);
    await expect(page.locator('#mapDetail .session-map-exits')).toBeHidden();
    await expect(page.locator('.map-zoom-hint')).toHaveCount(0);

    const geometry = await localAreaGeometry(page);
    const errors = localEdgeErrors(geometry);
    expect(errors.every(edge => edge.startError <= 2 && edge.endError <= 2)).toBe(true);
    const current = geometry.dots.find(dot => dot.id === fixture.current.id);
    const village = geometry.dots.find(dot => dot.id === fixture.villageGreen.id);
    const forest = geometry.dots.find(dot => dot.id === fixture.forestEdge.id);
    const triangleArea = Math.abs((village.x - current.x) * (forest.y - current.y)
      - (village.y - current.y) * (forest.x - current.x));
    expect(triangleArea).toBeGreaterThan(100);
    expect(geometry.dots.every(dot => {
      const nearestX = Math.max(dot.label.x, Math.min(dot.x, dot.label.x + dot.label.width));
      const nearestY = Math.max(dot.label.y, Math.min(dot.y, dot.label.y + dot.label.height));
      return Math.hypot(dot.x - nearestX, dot.y - nearestY) >= dot.radius - 1;
    })).toBe(true);
    const screenshotPath = `${evidenceRoot}/${viewport.name}-local-area.png`;
    const image = await page.screenshot({ path: screenshotPath, fullPage: false });
    await testInfo.attach(`${viewport.name}-local-area`, { body: image, contentType: 'image/png' });

    for (const target of [fixture.villageGreen, fixture.forestEdge]) {
      const node = page.locator(`.session-map-node[data-location="${target.id}"]`);
      const dot = await node.locator('i').boundingBox();
      await page.mouse.click(dot.x + dot.width / 2, dot.y + dot.height / 2);
      await expect(node).toHaveClass(/selected/);
      await expect(page.locator('#mapSelectionCard h3')).toHaveText(target.name);
      expect(await node.getAttribute('data-location')).toBe(target.id);
      await expect(page.locator('.map-travel-button')).toBeVisible();
    }

    let zoomed = geometry;
    if (viewport.name === 'desktop') {
      const currentDot = await page.locator(`.session-map-node[data-location="${fixture.current.id}"] i`).boundingBox();
      await page.mouse.move(currentDot.x + currentDot.width / 2, currentDot.y + currentDot.height / 2);
      await page.mouse.wheel(0, -100);
      await page.waitForTimeout(200);
      zoomed = await localAreaGeometry(page);
      expect(zoomed.canvasTransform).not.toBe(geometry.canvasTransform);
    }
    const zoomedErrors = localEdgeErrors(zoomed);
    expect(zoomedErrors.every(edge => edge.startError <= 2 && edge.endError <= 2)).toBe(true);
    results.push({
      requestedViewport: { width: viewport.width, height: viewport.height },
      actualWindow: geometry.window,
      screenshot: pngDimensions(image),
      currentArea: fixture.current,
      nodes: geometry.dots,
      edges: errors,
      triangleArea,
      zoomedTransform: zoomed.canvasTransform,
      zoomedEdges: zoomedErrors
    });
    if (index === 0) await page.locator('#mapPanel .close-panel').click();
  }
  fs.writeFileSync(`${evidenceRoot}/local-area-geometry.json`, JSON.stringify(results, null, 2));
});

test('generic non-unit Region grid and multi-exit Local Area preserve data geometry', async ({ page }) => {
  const fixture = createGenericMapSession();
  const regionImageRequests = [];
  page.on('request', request => {
    if (request.url().includes('non-square-region.svg')) regionImageRequests.push(request.url());
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  await enterSession(page, {
    session: fixture.session,
    expectedSceneName: `${fixture.location.name} — ${fixture.center.name}`
  });
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="world"]').click();
  await page.waitForTimeout(550);
  const geometry = await worldMapGeometry(page);
  const byId = id => geometry.regions.find(region => region.id === id);
  const origin = byId('region:synthetic:origin');
  const eastOne = byId('region:synthetic:east-1');
  const eastTwo = byId('region:synthetic:east-2');
  const eastFour = byId('region:synthetic:east-4');
  const unplaced = byId('region:synthetic:unplaced');
  expect(Math.abs(origin.width - origin.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(tileGap(origin, eastOne, 'x'))).toBeLessThanOrEqual(1);
  expect(Math.abs(tileGap(eastOne, eastTwo, 'x'))).toBeLessThanOrEqual(1);
  expect(eastFour.worldX - eastTwo.worldX).toBe(20);
  // The distant tile is culled; verify its actual painted gap after panning it into view.
  expect(await panNodeIntoView(page, page.locator('[data-location="region:synthetic:east-4"]'))).toBe(true);
  const panned = await worldMapGeometry(page);
  expect(tileGap(panned.regions.find(r => r.id === eastTwo.id), panned.regions.find(r => r.id === eastFour.id), 'x')).toBeGreaterThan(eastTwo.width * .9);
  expect(Math.abs(unplaced.width - unplaced.height)).toBeLessThanOrEqual(1);
  await expect(page.locator('[data-location="region:synthetic:east-1"]')).toHaveClass(/no-image/);
  await expect(page.locator('[data-location="region:synthetic:east-1"] .map-region-image')).toHaveCount(0);
  expect(await page.locator('[data-location="region:synthetic:east-2"]').getAttribute('data-location')).toBe('region:synthetic:east-2');
  await expect.poll(() => page.locator('[data-location="region:synthetic:east-2"] .map-region-image').evaluate(image =>
    [image.naturalWidth, image.naturalHeight])).toEqual([240, 80]);
  await expect(page.locator('[data-location="region:synthetic:east-2"]')).toHaveClass(/image-loaded/);
  await expect(page.locator('[data-location="region:synthetic:east-2"] .map-region-image')).toHaveCSS('object-position', '25% 70%');
  expect(regionImageRequests).toHaveLength(1);
  const failedRegion = page.locator('[data-location="region:synthetic:failed"]');
  await expect(failedRegion).toHaveClass(/image-failed/);
  await expect(failedRegion.locator('.map-region-image')).toHaveCount(0);
  await expect(failedRegion).toHaveCount(1);
  await expect(page.locator(`[data-location="${fixture.location.id}"] i img`)).toHaveCount(1);
  await expect(page.locator(`[data-location="${fixture.remoteLocation.id}"] i img`)).toHaveCount(0);
  await expect(page.locator(`[data-location="${fixture.unlocatedLocation.id}"]`)).toHaveClass(/unlocated-location/);

  await page.locator('[data-map-mode="location"]').click();
  await page.waitForTimeout(150);
  await expect(page.locator('.session-map-node')).toHaveCount(7);
  await expect(page.locator('.session-map-links line')).toHaveCount(6);
  const first = await localAreaGeometry(page);
  expect(localEdgeErrors(first).every(edge => edge.startError <= 2 && edge.endError <= 2)).toBe(true);
  expect(first.dots.map(dot => dot.id).sort()).toEqual([fixture.center.id, ...fixture.exitAreas.map(area => area.id)].sort());
  const firstRelative = first.dots.map(dot => ({
    id: dot.id,
    x: Number((dot.x - first.dots.find(entry => entry.id === fixture.center.id).x).toFixed(2)),
    y: Number((dot.y - first.dots.find(entry => entry.id === fixture.center.id).y).toFixed(2))
  })).sort((left, right) => left.id.localeCompare(right.id));
  await page.locator('#mapPanel .close-panel').click();
  await page.locator('[data-panel="mapPanel"]').click();
  await page.waitForTimeout(550);
  const reopened = await localAreaGeometry(page);
  const reopenedCenter = reopened.dots.find(dot => dot.id === fixture.center.id);
  const reopenedRelative = reopened.dots.map(dot => ({
    id: dot.id,
    x: Number((dot.x - reopenedCenter.x).toFixed(2)),
    y: Number((dot.y - reopenedCenter.y).toFixed(2))
  })).sort((left, right) => left.id.localeCompare(right.id));
  expect(reopenedRelative).toEqual(firstRelative);
  await expect(page.locator('.session-map-node', { hasText: 'A Very Long Gallery Name That Must Wrap' }).locator('strong'))
    .toHaveCSS('white-space', 'normal');
});

test('Local Area supports zero, one, three, six, and simple-location exit sets', async ({ page }) => {
  const cases = [
    { count: 0 },
    { count: 1 },
    { count: 3 },
    { count: 6 },
    { count: 3, simple: true }
  ];
  await page.setViewportSize({ width: 1600, height: 900 });
  for (const [index, entry] of cases.entries()) {
    const fixture = createAreaCountSession(entry.count, { simple: entry.simple });
    const session = sessionWithoutOfferedQuest(fixture.session);
    if (index === 0) {
      await prepareSessionPage(page, { session });
    } else {
      await page.evaluate(({ key, session }) => localStorage.setItem(key, JSON.stringify(session)), {
        key: sessionStorageKey,
        session
      });
      await page.reload();
    }
    await page.getByRole('button', { name: /继续当前会话/ }).click();
    await page.locator('[data-panel="mapPanel"]').click();
    await page.locator('[data-map-mode="location"]').click();
    await page.waitForTimeout(150);
    if (entry.simple) {
      await expect(page.locator('.session-map-node')).toHaveCount(0);
      await expect(page.locator('.session-map-links line')).toHaveCount(0);
      await expect(page.locator('#mapDetail .session-map-exits span')).toHaveCount(entry.count);
      await expect(page.locator('#mapDetail h3')).toHaveText(fixture.location.name);
    } else {
      await expect(page.locator('.session-map-node')).toHaveCount(entry.count + 1);
      await expect(page.locator('.session-map-links line')).toHaveCount(entry.count);
      await expect(page.locator('#mapDetail .session-map-exits span')).toHaveCount(0);
      const geometry = await localAreaGeometry(page);
      expect(localEdgeErrors(geometry).every(edge => edge.startError <= 2 && edge.endError <= 2)).toBe(true);
      const centers = new Set(geometry.dots.map(dot => `${dot.x.toFixed(2)}:${dot.y.toFixed(2)}`));
      expect(centers.size).toBe(entry.count + 1);
    }
  }
});

for (const viewport of [{ width: 1366, height: 768 }, { width: 1440, height: 900 }, { width: 1600, height: 900 }, { width: 1920, height: 1080 }]) {
  test(`desktop UI contracts stay inside ${viewport.width}x${viewport.height}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await enterSession(page);
    await expect(page.locator('#ambientWorldName')).toHaveCount(0);
    await expect(page.locator('#ambientWorldStatus')).toHaveCount(0);
    await expect(page.locator('#ambientThreadsCard')).toBeHidden();
    for (const selector of ['.topbar', '.layout-slot-left', '#storyStage', '.layout-slot-right', '.action-dock']) {
      const box = await page.locator(selector).boundingBox();
      expect(box, selector).toBeTruthy();
      expect(box.x, selector).toBeGreaterThanOrEqual(0);
      expect(box.y, selector).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, selector).toBeLessThanOrEqual(viewport.width + 1);
      expect(box.y + box.height, selector).toBeLessThanOrEqual(viewport.height + 1);
    }
    fs.mkdirSync('test-results/ui-contracts', { recursive: true });
    const screenshotPath = `test-results/ui-contracts/desktop-${viewport.width}x${viewport.height}.png`;
    const image = await page.screenshot({ path: screenshotPath, fullPage: false });
    await testInfo.attach(`desktop-${viewport.width}x${viewport.height}`, { body: image, contentType: 'image/png' });
  });
}

test('mobile action composer stays operable inside 390x844', async ({ page }) => {
  const viewport = { width: 390, height: 844 };
  await page.setViewportSize(viewport);
  await enterSession(page);
  const deferQuest = page.getByRole('button', { name: /稍后决定/ });
  if (await deferQuest.count()) await deferQuest.click();

  for (const selector of ['.topbar', '#storyStage', '.action-dock', '.action-stack', '#actionInput', '#sendAction']) {
    const box = await page.locator(selector).boundingBox();
    expect(box, selector).toBeTruthy();
    expect(box.x, selector).toBeGreaterThanOrEqual(0);
    expect(box.y, selector).toBeGreaterThanOrEqual(0);
    expect(box.width, selector).toBeGreaterThan(0);
    expect(box.height, selector).toBeGreaterThan(0);
    expect(box.x + box.width, selector).toBeLessThanOrEqual(viewport.width + 1);
    expect(box.y + box.height, selector).toBeLessThanOrEqual(viewport.height + 1);
  }

  await page.locator('#actionInput').fill('检查移动端输入');
  await expect(page.locator('#sendAction')).toBeEnabled();
});

for (const viewport of [
  { name: 'wide', width: 3768, height: 1869 },
  { name: 'desktop', width: 1600, height: 900 }
]) {
  test(`Larion world map keeps spatial Region scale in the ${viewport.name} viewport`, async ({ page }, testInfo) => {
    const fixture = createLarionMapSession();
    const currentRegion = fixture.regions.find(region => region.name === fixture.current.region);
    const expectedRegions = fixture.regions.filter(region => region.visibility !== 'hidden'
      && (region.known !== false || region.id === currentRegion?.id)
      && (!currentRegion?.realm || region.realm === currentRegion.realm));
    const expectedRegionKeys = new Set(expectedRegions.flatMap(region => [region.id, region.name]));
    const expectedLocations = fixture.locations.filter(location => location.visibility !== 'hidden'
      && location.known !== false
      && expectedRegionKeys.has(location.region));
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await enterSession(page, {
      session: fixture.session,
      expectedSceneName: `${fixture.current.name} — 炉边屋`
    });
    await page.locator('[data-panel="mapPanel"]').click();
    await page.locator('[data-map-mode="world"]').click();
    await expect(page.locator('.map-region-tile')).toHaveCount(expectedRegions.length);
    await expect(page.locator('.session-world-location')).toHaveCount(expectedLocations.length);
    await expect.poll(async () => (await worldMapGeometry(page)).regions.some(region => region.visible)).toBe(true);

    const geometry = await worldMapGeometry(page);
    const visibleRegions = geometry.regions.filter(region => region.visible);
    const visibleLocations = geometry.locations.filter(location => location.visible);
    const currentRegionBox = geometry.regions.find(region => region.id === currentRegion.id);
    expect(visibleRegions.length).toBeGreaterThan(0);
    expect(visibleRegions.length).toBeLessThan(geometry.regions.length);
    expect(visibleLocations.length).toBeLessThanOrEqual(expectedLocations.length);
    expect(severeOverlapCount(geometry.regions)).toBe(0);
    expect(Math.abs(currentRegionBox.x + currentRegionBox.width / 2 - (geometry.viewport.x + geometry.viewport.width / 2)))
      .toBeLessThan(geometry.viewport.width * 0.22);
    expect(Math.abs(currentRegionBox.y + currentRegionBox.height / 2 - (geometry.viewport.y + geometry.viewport.height / 2)))
      .toBeLessThan(geometry.viewport.height * 0.22);
    const visibleLabels = await page.locator('.map-region-tile span, .session-world-location span').evaluateAll(labels =>
      labels.filter(label => getComputedStyle(label).visibility !== 'hidden' || Number(getComputedStyle(label).opacity) !== 0)
        .map(label => ({ text: label.textContent, parentClass: label.parentElement?.className }))
    );
    expect(visibleLabels).toEqual([]);

    fs.mkdirSync('test-results/world-map-spatial', { recursive: true });
    const screenshotPath = `test-results/world-map-spatial/${viewport.name}-initial.png`;
    const image = await page.screenshot({ path: screenshotPath, fullPage: false });
    const evidence = {
      requestedViewport: { width: viewport.width, height: viewport.height },
      actualWindow: geometry.window,
      screenshot: pngDimensions(image),
      viewport: geometry.viewport,
      totalRegions: geometry.regions.length,
      visibleRegions: visibleRegions.length,
      totalLocations: geometry.locations.length,
      visibleLocations: visibleLocations.length,
      severeRegionOverlaps: severeOverlapCount(geometry.regions),
      currentRegion: currentRegionBox
    };
    fs.writeFileSync(`test-results/world-map-spatial/${viewport.name}-geometry.json`, JSON.stringify(evidence, null, 2));
    await testInfo.attach(`${viewport.name}-world-map`, { body: image, contentType: 'image/png' });
  });
}

test('Larion world map pans to a remote Region, layers Locations, reveals labels, and cancels formal travel', async ({ page }, testInfo) => {
  const fixture = createLarionMapSession();
  fs.mkdirSync('test-results/world-map-spatial', { recursive: true });
  await page.setViewportSize({ width: 3768, height: 1869 });
  await enterSession(page, {
    session: fixture.session,
    expectedSceneName: `${fixture.current.name} — 炉边屋`
  });
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="world"]').click();
  const initial = await worldMapGeometry(page);
  const viewportCenter = {
    x: initial.viewport.x + initial.viewport.width / 2,
    y: initial.viewport.y + initial.viewport.height / 2
  };
  const remote = initial.regions
    .filter(region => !region.visible)
    .sort((left, right) => Math.hypot(left.x - viewportCenter.x, left.y - viewportCenter.y)
      - Math.hypot(right.x - viewportCenter.x, right.y - viewportCenter.y))[0];
  expect(remote).toBeTruthy();
  const remoteRegion = fixture.regions.find(region => region.id === remote.id);
  const remoteNode = page.locator(`.map-region-tile[data-location="${remote.id}"]`);
  expect(await panNodeIntoView(page, remoteNode)).toBe(true);

  const pannedTransform = await page.locator('#mapCanvas').evaluate(mapCameraSnapshot);
  await remoteNode.hover();
  await expect(remoteNode.locator('span')).toHaveCount(0);
  await page.locator('#mapDetail').hover();
  await expect(remoteNode.locator('span')).toHaveCount(0);
  await remoteNode.focus();
  await expect(remoteNode.locator('span')).toHaveCount(0);
  await remoteNode.click();
  await expect(remoteNode).toHaveClass(/selected/);
  await expect(page.locator('#mapSelectionCard')).toBeHidden();
  await expect(page.locator('#mapDetail h3')).toHaveText(remoteRegion.name);
  const description = remoteRegion.summary || remoteRegion.publicDescription || remoteRegion.description;
  if (description) await expect(page.locator('#mapDetail .map-detail-summary')).toHaveText(description);
  await page.locator('#mapDetail .map-detail-open').click();
  await expect(page.locator('#detailSheetTitle')).toHaveText(remoteRegion.name);
  await page.locator('#detailSheet button[data-close-detail]').click();

  await expect(remoteNode.locator('span')).toHaveCount(0);
  expect(await page.locator('#mapCanvas').evaluate(mapCameraSnapshot)).toBe(pannedTransform);

  const expectedRemoteLocations = fixture.locations.filter(location => location.visibility !== 'hidden'
    && location.known !== false
    && (location.region === remoteRegion.id || location.region === remoteRegion.name));
  await expect(page.locator(`.session-world-location[data-region="${remoteRegion.id}"], .session-world-location[data-region="${remoteRegion.name}"]`))
    .toHaveCount(expectedRemoteLocations.length);
  const remoteGeometry = await worldMapGeometry(page);
  const currentRegion = fixture.regions.find(region => region.name === fixture.current.region);
  const renderedRegionKeys = new Set(fixture.regions
    .filter(region => region.visibility !== 'hidden'
      && region.known !== false
      && (!currentRegion?.realm || region.realm === currentRegion.realm))
    .flatMap(region => [region.id, region.name]));
  expect(remoteGeometry.locations.length).toBe(fixture.locations.filter(location => location.visibility !== 'hidden'
    && location.known !== false
    && renderedRegionKeys.has(location.region)).length);
  const remoteScreenshot = await page.screenshot({
    path: 'test-results/world-map-spatial/wide-remote-region.png',
    fullPage: false
  });
  await testInfo.attach('remote-region', { body: remoteScreenshot, contentType: 'image/png' });

  await expect(page.locator('#mapSelectionCard')).toBeHidden();
  const visibleDestinationId = await page.evaluate(() => {
    const viewport = document.querySelector('#mapViewport').getBoundingClientRect();
    return [...document.querySelectorAll('.session-world-location:not(.current):not(.inactive-region)')].find(node => {
      const rect = node.querySelector('i').getBoundingClientRect();
      return rect.right > viewport.left && rect.left < viewport.right
        && rect.bottom > viewport.top && rect.top < viewport.bottom;
    })?.dataset.location || '';
  });
  expect(visibleDestinationId).toMatch(/^location:/);
  const destination = page.locator(`.session-world-location[data-location="${visibleDestinationId}"]`);
  await expect(destination).toBeVisible();
  await expect(destination.locator('span')).toHaveCSS('visibility', 'hidden');
  await destination.locator('i').hover();
  await expect(destination.locator('span')).toHaveCSS('visibility', 'visible');
  await page.locator('#mapDetail').hover();
  await expect(destination.locator('span')).toHaveCSS('visibility', 'hidden');
  const destinationId = await destination.getAttribute('data-location');
  expect(destinationId).toMatch(/^location:/);
  await destination.click();
  await expect(destination).toHaveClass(/selected/);
  await expect(page.locator('#mapDetail h3')).toHaveText(remoteRegion.name);
  await expect(page.locator('#mapSelectionCard')).toBeVisible();
  await expect(page.locator('.map-travel-button')).toHaveText(/Go here|前往此处/);
  const beforeLocation = await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return session.locationState?.currentLocationId || session.currentLocation?.id;
  }, sessionStorageKey);
  await page.locator('.map-travel-button').click();
  await expect(page.locator('[data-map-confirm]')).toBeVisible();
  await expect(page.locator('#mapSelectionCard')).toContainText(await destination.locator('strong').textContent());
  await page.locator('[data-map-cancel]').click();
  expect(await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return session.locationState?.currentLocationId || session.currentLocation?.id;
  }, sessionStorageKey)).toBe(beforeLocation);

  const selectedScreenshot = await page.screenshot({
    path: 'test-results/world-map-spatial/wide-selected-location.png',
    fullPage: false
  });
  await testInfo.attach('selected-location', { body: selectedScreenshot, contentType: 'image/png' });
});

test('Silvervale Locations use the fixed Region coordinate basis and stable marker layers', async ({ page }, testInfo) => {
  const fixture = createLarionMapSession();
  const placeholderLocation = {
    id: 'location:larion:placeholder',
    name: 'Unillustrated test marker',
    realm: 'Larion',
    region: 'Silvervale',
    summary: 'A deliberate no-image marker used only by this browser fixture.',
    x: 42,
    y: -42,
    radius: 1,
    known: true,
    visibility: 'known',
    imageUrl: null
  };
  fixture.locations.push(placeholderLocation);
  await page.setViewportSize({ width: 1600, height: 900 });
  await enterSession(page, {
    session: fixture.session,
    expectedSceneName: `${fixture.current.name} — 炉边屋`
  });
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="world"]').click();
  const silvervale = fixture.regions.find(region => region.name === 'Silvervale');
  const regionNode = page.locator(`.map-region-tile[data-location="${silvervale.id}"]`);
  const initialViewport = await page.locator('#mapViewport').boundingBox();
  await page.mouse.move(initialViewport.x + initialViewport.width / 2, initialViewport.y + initialViewport.height / 2);
  for (let index = 0; index < 10; index += 1) await page.mouse.wheel(0, 100);
  await page.waitForTimeout(300);
  expect(await panNodeIntoView(page, regionNode)).toBe(true);
  await regionNode.focus();
  await regionNode.press('Enter');
  await expect(regionNode).toHaveClass(/selected/);
  const tile = await stableBoundingBox(regionNode);
  await expect.poll(() => regionNode.locator('.map-region-image').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  const regionImage = await regionNode.locator('.map-region-image').evaluate(image => ({
    naturalWidth: image.naturalWidth,
    naturalHeight: image.naturalHeight
  }));
  const focusParts = String(silvervale.imageFocus || '50% 50%').match(/-?\d+(?:\.\d+)?/g) || [];
  const focus = {
    x: Number(focusParts[0] ?? 50) / 100,
    y: Number(focusParts[1] ?? 50) / 100
  };
  const coverScale = Math.max(tile.width / regionImage.naturalWidth, tile.height / regionImage.naturalHeight);
  const cover = {
    width: regionImage.naturalWidth * coverScale,
    height: regionImage.naturalHeight * coverScale
  };
  const crop = {
    x: (cover.width - tile.width) * focus.x,
    y: (cover.height - tile.height) * focus.y
  };
  const names = ["Gallows Wood", "The Crossroads Inn", "Ardan's Watch", "Muckside", "Greenmeadow"];
  const evidence = [];
  for (const name of names) {
    const source = fixture.locations.find(location => location.name === name);
    const marker = page.locator(`.session-world-location[data-location="${source.id}"] i`);
    const box = await stableBoundingBox(marker);
    const actual = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const expected = {
      x: tile.x + ((source.x + 50) / 100) * cover.width - crop.x,
      y: tile.y + ((50 - source.y) / 100) * cover.height - crop.y
    };
    const error = Math.hypot(actual.x - expected.x, actual.y - expected.y);
    expect(error, `${name}: ${JSON.stringify({ expected, actual, tile, marker: box })}`).toBeLessThanOrEqual(2);
    evidence.push({ id: source.id, name, source: { x: source.x, y: source.y }, expected, actual, error });
  }
  const visibleRegionKeys = new Set(fixture.regions
    .filter(region => region.visibility !== 'hidden'
      && region.known !== false
      && (!silvervale.realm || region.realm === silvervale.realm))
    .flatMap(region => [region.id, region.name]));
  const allKnownLocations = fixture.locations.filter(location => location.visibility !== 'hidden'
    && location.known !== false
    && visibleRegionKeys.has(location.region));
  await expect(page.locator('.session-world-location')).toHaveCount(allKnownLocations.length);
  const inactive = page.locator('.session-world-location.inactive-region').first();
  const inactiveLocationId = await inactive.getAttribute('data-location');
  const fixedInactive = page.locator(`.session-world-location[data-location="${inactiveLocationId}"]`);
  await expect(fixedInactive).toHaveCSS('opacity', '0.28');
  await expect(fixedInactive.locator('i')).toHaveCSS('pointer-events', 'auto');
  const inactiveRegionId = await fixedInactive.getAttribute('data-region');
  const inactiveRegion = page.locator(`.map-region-tile[data-location="${inactiveRegionId}"]`);
  const cameraBeforePreview = await page.locator('#mapCanvas').evaluate(mapCameraSnapshot);
  await inactiveRegion.dispatchEvent('pointerenter', { pointerType: 'mouse' });
  await expect(fixedInactive).toHaveCSS('opacity', '1');
  expect(await page.locator('#mapCanvas').evaluate(mapCameraSnapshot)).toBe(cameraBeforePreview);
  await inactiveRegion.dispatchEvent('pointerleave', { pointerType: 'mouse' });
  await expect(fixedInactive).toHaveCSS('opacity', '0.28');
  const silvervaleMarkers = page.locator(`.session-world-location[data-region="${silvervale.id}"]`);
  expect(await silvervaleMarkers.count()).toBeGreaterThanOrEqual(5);
  await expect(silvervaleMarkers.first()).toHaveCSS('opacity', '1');

  const imageMarker = page.locator(`.session-world-location[data-location="${fixture.locations.find(location => location.name === "Ardan's Watch").id}"]`);
  const placeholderMarker = page.locator(`.session-world-location[data-location="${placeholderLocation.id}"]`);
  await expect(imageMarker.locator('i img')).toHaveCSS('opacity', '0');
  const markerAnchor = await imageMarker.locator('i').boundingBox();
  await page.mouse.move(markerAnchor.x + markerAnchor.width / 2, markerAnchor.y + markerAnchor.height / 2);
  for (let index = 0; index < 24; index += 1) await page.mouse.wheel(0, -100);
  await expect(imageMarker.locator('i img')).toHaveCSS('opacity', '1');
  await expect(placeholderMarker.locator('i img')).toHaveCount(0);

  fs.mkdirSync('test-results/world-map-spatial', { recursive: true });
  const screenshotPath = 'test-results/world-map-spatial/desktop-silvervale-coordinate-basis.png';
  const image = await page.screenshot({ path: screenshotPath, fullPage: false });
  fs.writeFileSync('test-results/world-map-spatial/desktop-silvervale-coordinate-errors.json', JSON.stringify(evidence, null, 2));
  await testInfo.attach('silvervale-coordinate-basis', { body: image, contentType: 'image/png' });
});

test('world markers scale within readable bounds while node drags and world-local cameras stay independent', async ({ page }, testInfo) => {
  const fixture = createGreenmeadowAreaSession();
  await page.setViewportSize({ width: 1600, height: 900 });
  await enterSession(page, {
    session: fixture.session,
    expectedSceneName: `${fixture.location.name} — ${fixture.current.name}`
  });
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="world"]').click();
  const viewport = page.locator('#mapViewport');
  const centerPoint = async locator => {
    const box = await locator.boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const scaleSamples = [];
  const worldMarker = page.locator(`.session-world-location[data-location="${fixture.location.id}"] i`);
  const regionTitle = page.locator('#mapDetail h3');
  await page.locator('.map-region-tile.current-region').focus();
  const setScaleByWheel = async (delta, count) => {
    const box = await viewport.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let index = 0; index < count; index += 1) await page.mouse.wheel(0, delta);
    await page.waitForTimeout(600);
  };
  await setScaleByWheel(100, 10);
  for (const [label, delta, count] of [
    ['0.55', 0, 0],
    ['1', -100, 4],
    ['2', -100, 9],
    ['3', -100, 9]
  ]) {
    if (count) await setScaleByWheel(delta, count);
    const marker = await stableBoundingBox(worldMarker);
    const title = await stableBoundingBox(regionTitle);
    scaleSamples.push({ label, marker: marker.width, title: title.height });
  }
  const worldMarkerSizes = scaleSamples.map(entry => entry.marker);
  expect(Math.min(...worldMarkerSizes)).toBeGreaterThanOrEqual(7.9);
  expect(Math.max(...worldMarkerSizes)).toBeLessThanOrEqual(32.1);
  expect(worldMarkerSizes[0]).toBeLessThan(worldMarkerSizes[1]);
  expect(worldMarkerSizes[1]).toBeLessThan(worldMarkerSizes[2]);
  expect(worldMarkerSizes[2]).toBeCloseTo(worldMarkerSizes[3], 0);
  expect(Math.max(...scaleSamples.map(entry => entry.title)) - Math.min(...scaleSamples.map(entry => entry.title))).toBeLessThanOrEqual(1);
  await setScaleByWheel(100, 24);
  const worldNodeAtOverview = page.locator(`.session-world-location[data-location="${fixture.location.id}"]`);
  const overviewLabelBorder = await worldNodeAtOverview.locator('span').evaluate(node => getComputedStyle(node).borderColor);
  await worldNodeAtOverview.locator('i').hover();
  const overviewMarker = await stableBoundingBox(worldNodeAtOverview.locator('i'));
  const overviewLabel = await stableBoundingBox(worldNodeAtOverview.locator('span'));
  expect(overviewLabel.x - (overviewMarker.x + overviewMarker.width)).toBeGreaterThanOrEqual(6);
  await expect(worldNodeAtOverview.locator('span')).toHaveCSS('border-color', overviewLabelBorder);
  await expect(worldNodeAtOverview.locator('span')).toHaveCSS('box-shadow', 'none');

  const dragAndAssert = async (target, distance = 100, offset = null) => {
    const beforeTransform = await page.locator('#mapCanvas').evaluate(mapCameraSnapshot);
    const box = await target.boundingBox();
    const viewportBox = await viewport.boundingBox();
    const start = offset
      ? {
          x: Math.min(viewportBox.x + viewportBox.width - 8, Math.max(viewportBox.x + 8, box.x + offset.x)),
          y: Math.min(viewportBox.y + viewportBox.height - 8, Math.max(viewportBox.y + 8, box.y + offset.y))
        }
      : await centerPoint(target);
    await page.mouse.move(start.x, start.y);
    const button = await target.evaluate(node => node.closest('.map-region-tile, .session-world-location') ? 'middle' : 'left');
    await page.mouse.down({ button });
    await page.mouse.move(start.x + distance, start.y, { steps: 8 });
    await page.mouse.up({ button });
    await page.waitForTimeout(180);
    const afterTransform = await page.locator('#mapCanvas').evaluate(mapCameraSnapshot);
    expect(afterTransform).not.toBe(beforeTransform);
  };
  const worldRegion = page.locator('.map-region-tile.current-region');
  const selectedBeforeRegionDrag = await worldRegion.evaluate(node => node.classList.contains('selected'));
  await dragAndAssert(worldRegion, 100, { x: 8, y: 8 });
  expect(await worldRegion.evaluate(node => node.classList.contains('selected'))).toBe(selectedBeforeRegionDrag);
  const worldNode = page.locator(`.session-world-location[data-location="${fixture.location.id}"]`);
  const selectedBeforeWorldDrag = await worldNode.evaluate(node => node.classList.contains('selected'));
  await dragAndAssert(worldMarker);
  expect(await worldNode.evaluate(node => node.classList.contains('selected'))).toBe(selectedBeforeWorldDrag);
  await worldMarker.click();
  await expect(worldNode).toHaveClass(/selected/);
  const worldCamera = await page.locator('#mapCanvas').evaluate(mapCameraSnapshot);
  const worldCenter = await centerPoint(worldMarker);

  await page.locator('[data-map-mode="location"]').click();
  const currentArea = page.locator(`.session-map-node[data-location="${fixture.current.id}"]`);
  const localScaleSamples = [];
  await setScaleByWheel(100, 10);
  for (const [label, delta, count] of [
    ['0.55', 0, 0],
    ['1', -100, 4],
    ['2', -100, 9],
    ['3', -100, 9]
  ]) {
    if (count) await setScaleByWheel(delta, count);
    const dot = await stableBoundingBox(currentArea.locator('i'));
    localScaleSamples.push({ label, dot: dot.width });
  }
  expect(Math.max(...localScaleSamples.map(entry => entry.dot)) - Math.min(...localScaleSamples.map(entry => entry.dot))).toBeLessThanOrEqual(1);
  const selectedBeforeLocalDrag = await currentArea.evaluate(node => node.classList.contains('selected'));
  await panNodeIntoView(page, currentArea.locator('i'));
  await dragAndAssert(currentArea.locator('i'));
  expect(await currentArea.evaluate(node => node.classList.contains('selected'))).toBe(selectedBeforeLocalDrag);
  const neighbor = page.locator(`.session-map-node[data-location="${fixture.villageGreen.id}"]`);
  const neighborPoint = await centerPoint(neighbor.locator('i'));
  await page.mouse.move(neighborPoint.x, neighborPoint.y);
  await page.mouse.down();
  await page.mouse.move(neighborPoint.x + 2, neighborPoint.y);
  await page.mouse.up();
  await expect(neighbor).toHaveClass(/selected/);
  await setScaleByWheel(-100, 5);
  const localCamera = await page.locator('#mapCanvas').evaluate(mapCameraSnapshot);
  const localCenter = await centerPoint(currentArea.locator('i'));

  await page.locator('[data-map-mode="world"]').click();
  await page.waitForTimeout(180);
  expect(await page.locator('#mapCanvas').evaluate(mapCameraSnapshot)).toBe(worldCamera);
  const restoredWorldCenter = await centerPoint(worldMarker);
  expect(Math.hypot(restoredWorldCenter.x - worldCenter.x, restoredWorldCenter.y - worldCenter.y)).toBeLessThanOrEqual(1);

  await page.locator('[data-map-mode="location"]').click();
  await page.waitForTimeout(180);
  expect(await page.locator('#mapCanvas').evaluate(mapCameraSnapshot)).toBe(localCamera);
  const restoredLocalCenter = await centerPoint(currentArea.locator('i'));
  expect(Math.hypot(restoredLocalCenter.x - localCenter.x, restoredLocalCenter.y - localCenter.y)).toBeLessThanOrEqual(1);

  fs.mkdirSync('test-results/map-interaction', { recursive: true });
  const screenshotPath = 'test-results/map-interaction/desktop-independent-camera.png';
  const image = await page.screenshot({ path: screenshotPath, fullPage: false });
  fs.writeFileSync('test-results/map-interaction/constrained-screen-size.json', JSON.stringify({
    world: scaleSamples,
    local: localScaleSamples
  }, null, 2));
  await testInfo.attach('independent-camera', { body: image, contentType: 'image/png' });
});

test('Greenmeadow Local Area labels, summary details, and MOVE confirmation stay distinct', async ({ page }, testInfo) => {
  const fixture = createGreenmeadowAreaSession();
  const turnRequests = [];
  await page.route(url => url.pathname === '/gm/turn', async route => {
    const request = route.request().postDataJSON();
    turnRequests.push(request);
    const blockId = `map-move:${turnRequests.length}`;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        turnPlan: { id: request.turnPlan.id },
        renderedText: 'You cross into the neighboring area.',
        draft: {
          blocks: [{ id: blockId, type: 'narration', characterActions: [], text: 'You cross into the neighboring area.' }],
          sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
          evidence: Object.fromEntries(request.turnPlan.requiredFacts.map(fact => [fact.id, [blockId]]))
        }
      })
    });
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  await enterSession(page, {
    session: fixture.session,
    expectedSceneName: `${fixture.location.name} — ${fixture.current.name}`
  });
  await page.locator('[data-panel="mapPanel"]').click();
  const current = page.locator(`.session-local-node[data-location="${fixture.current.id}"]`);
  const village = page.locator(`.session-local-node[data-location="${fixture.villageGreen.id}"]`);
  const forest = page.locator(`.session-local-node[data-location="${fixture.forestEdge.id}"]`);
  await expect(current).not.toHaveClass(/label-visible/);
  await expect(village).not.toHaveClass(/label-visible/);
  await expect(forest).not.toHaveClass(/label-visible/);
  await expect(page.locator('#mapDetail .session-map-exits')).toBeHidden();

  await village.locator('i').hover();
  await expect(village).toHaveClass(/label-visible/);
  await expect(current).not.toHaveClass(/label-visible/);
  await page.locator('#mapDetail').hover();
  await expect(current).not.toHaveClass(/label-visible/);
  await expect(village).not.toHaveClass(/label-visible/);
  await village.focus();
  await expect(village).toHaveClass(/label-visible/);
  await expect(current).not.toHaveClass(/label-visible/);
  await page.locator('#mapDetail .map-detail-open').focus();
  await expect(current).not.toHaveClass(/label-visible/);

  await village.locator('i').click();
  await expect(village).toHaveClass(/selected/);
  await expect(village.locator('span')).toHaveCSS('visibility', 'hidden');
  await page.locator('#mapDetail').hover();
  await expect(village).not.toHaveClass(/label-visible/);
  await expect(current).not.toHaveClass(/label-visible/);
  await expect(page.locator('#mapDetail .session-map-exits')).toBeHidden();
  await expect(page.locator('#mapSelectionCard .map-travel-button')).toHaveText('前往此处');
  await expect(page.locator('#mapDetail .section-kicker, #mapDetail .map-detail-hierarchy, #mapDetail .map-detail-area')).toHaveCount(0);
  expect(await page.locator('#mapDetail .map-detail-summary').textContent()).not.toContain('\n');
  await expect(page.locator('#mapDetail .map-detail-summary')).toHaveCSS('-webkit-line-clamp', '3');
  const detailChromeBeforeHover = await page.locator('#mapDetail').evaluate(node => {
    const style = getComputedStyle(node);
    return { borderColor: style.borderColor, backgroundColor: style.backgroundColor };
  });
  await page.locator('#mapDetail .map-detail-open').hover();
  expect(await page.locator('#mapDetail').evaluate(node => {
    const style = getComputedStyle(node);
    return { borderColor: style.borderColor, backgroundColor: style.backgroundColor };
  })).toEqual(detailChromeBeforeHover);
  await expect(page.locator('#mapDetail .map-detail-open')).toHaveCSS('box-shadow', 'none');
  await page.locator('#mapSelectionCard .map-travel-button').focus();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#mapSelectionCard [data-map-action="view"]')).toBeFocused();

  const viewport = await page.locator('#mapViewport').boundingBox();
  await page.mouse.click(viewport.x + 6, viewport.y + 6);
  await expect(current).not.toHaveClass(/label-visible/);
  await expect(village).not.toHaveClass(/label-visible/);

  const cameraBeforeDetail = await page.locator('#mapCanvas').evaluate(mapCameraSnapshot);
  await page.locator('#mapDetail .map-detail-open').click();
  await expect(page.locator('#detailSheet')).toBeVisible();
  await expect(page.locator('#detailSheetTitle')).toHaveText(fixture.location.name);
  await expect(page.locator('#detailSheetBody .map-travel-button')).toHaveCount(0);
  await expect(page.locator('#detailSheetBody')).toContainText('区域');
  await expect(page.locator('#detailSheetBody .map-entity-detail-image img')).toHaveCount(1);
  expect(await page.locator('#mapCanvas').evaluate(mapCameraSnapshot)).toBe(cameraBeforeDetail);
  await page.locator('#detailSheet button[data-close-detail]').click();
  expect(await page.locator('#mapCanvas').evaluate(mapCameraSnapshot)).toBe(cameraBeforeDetail);

  await village.locator('i').click();
  const action = page.locator('#mapSelectionCard .map-travel-button');
  expect(await action.evaluate(node => {
    const style = getComputedStyle(node);
    return { display: style.display, alignItems: style.alignItems, justifyContent: style.justifyContent, lineHeight: style.lineHeight, fontStyle: style.fontStyle };
  })).toEqual({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: '10px',
    fontStyle: 'normal'
  });
  await action.click();
  await expect(page.locator('#detailSheet')).toBeHidden();
  await expect(page.locator('#mapSelectionCard .section-kicker')).toHaveText('移动确认');
  await expect(page.locator('[data-map-confirm]')).toHaveText('确认移动');
  await expect(page.locator('#mapSelectionCard')).toHaveAttribute('data-action-kind', 'move');
  await page.locator('[data-map-cancel]').click();
  await expect(page.locator('#mapSelectionCard')).toContainText(fixture.villageGreen.name);

  fs.mkdirSync('test-results/map-detail', { recursive: true });
  const image = await page.screenshot({ path: 'test-results/map-detail/desktop-local-summary.png', fullPage: false });
  await testInfo.attach('local-summary', { body: image, contentType: 'image/png' });
  await page.locator('#mapSelectionCard [data-map-action="view"]').click();
  await page.locator('#detailSheet .map-travel-button').click();
  await page.locator('#detailSheet [data-map-confirm]').click();
  await finishPresentation(page);
  const moved = await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return {
      locationId: session.locationState?.currentLocationId || session.currentLocation?.id,
      areaId: session.locationState?.currentAreaId || session.currentLocation?.areaId
    };
  }, sessionStorageKey);
  expect(moved).toEqual({ locationId: fixture.location.id, areaId: fixture.villageGreen.id });
  expect(turnRequests).toHaveLength(1);
});

test('synthetic world Location details and TRAVEL confirmation reuse the shared sheet', async ({ page }, testInfo) => {
  const fixture = createGenericMapSession();
  await page.setViewportSize({ width: 1600, height: 900 });
  await enterSession(page, {
    session: fixture.session,
    expectedSceneName: `${fixture.location.name} — ${fixture.center.name}`
  });
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="world"]').click();
  const destination = page.locator(`.session-world-location[data-location="${fixture.remoteLocation.id}"]`);
  await destination.locator('i').click();
  await expect(destination).toHaveClass(/selected/);
  await expect(page.locator('#mapSelectionCard .map-travel-button')).toHaveText('前往此处');
  await expect(page.locator('#mapDetail .section-kicker, #mapDetail .map-detail-hierarchy, #mapDetail .map-detail-area')).toHaveCount(0);
  const cameraBeforeDetail = await page.locator('#mapCanvas').evaluate(mapCameraSnapshot);
  await page.locator('#mapSelectionCard [data-map-action="view"]').press('Enter');
  await expect(page.locator('#detailSheet')).toBeVisible();
  await expect(page.locator('#detailSheetTitle')).toHaveText(fixture.remoteLocation.name);
  await expect(page.locator('#detailSheetBody')).toContainText(fixture.remoteLocation.summary);
  await expect(page.locator('#detailSheetKicker')).toHaveText('地点详情');
  expect(await page.locator('#mapCanvas').evaluate(mapCameraSnapshot)).toBe(cameraBeforeDetail);
  const image = await page.screenshot({ path: 'test-results/map-detail/desktop-world-detail.png', fullPage: false });
  await testInfo.attach('world-detail', { body: image, contentType: 'image/png' });
  await page.locator('#detailSheet button[data-close-detail]').click();

  await page.locator('#mapSelectionCard .map-travel-button').click();
  await expect(page.locator('#mapSelectionCard .section-kicker')).toHaveText('旅行确认');
  await expect(page.locator('[data-map-confirm]')).toHaveText('确认旅行');
  await expect(page.locator('#mapSelectionCard')).toHaveAttribute('data-action-kind', 'travel');
  await expect(page.locator('#detailSheet')).toBeHidden();
  await page.locator('[data-map-cancel]').click();
  await expect(destination).toHaveAttribute('data-location', fixture.remoteLocation.id);
});

test('simple Location fallback keeps text exits while graphical Area selections do not', async ({ page }) => {
  const fixture = createAreaCountSession(2, { simple: true });
  await page.setViewportSize({ width: 1600, height: 900 });
  await enterSession(page, {
    session: fixture.session,
    expectedSceneName: fixture.location.name
  });
  await page.locator('[data-panel="mapPanel"]').click();
  await expect(page.locator('#mapDetail .session-map-exits span')).toHaveCount(2);
  await expect(page.getByRole('button', { name: `查看${fixture.location.name}详情` })).toBeVisible();
});

for (const viewport of [
  { name: 'wide', width: 3768, height: 1869 },
  { name: 'desktop', width: 1600, height: 900 }
]) {
  test(`location settlement cards keep fixed media and copy bounds in the ${viewport.name} viewport`, async ({ page }, testInfo) => {
    const fixture = createSettlementNavigationSession();
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await enterSession(page, {
      session: fixture.session,
      legacySession: fixture.legacySession,
      expectedSceneName: `${fixture.location.name} — ${fixture.center.name}`
    });
    const cards = page.locator('.location-settlement-record');
    await expect(cards).toHaveCount(2);
    const card = page.locator(`.location-settlement-record[data-location-id="${fixture.location.id}"]`);
    const historical = page.locator(`.location-settlement-record[data-location-id="${fixture.remoteLocation.id}"]`);
    await expect(card).toBeVisible();
    await expect(historical).toBeVisible();
    const cardBox = await card.boundingBox();
    const historicalBox = await historical.boundingBox();
    expect(cardBox.height).toBeCloseTo(108, 0);
    expect(historicalBox.height).toBeCloseTo(108, 0);
    await expect(card.locator('.location-settlement-copy p')).toHaveCSS('-webkit-line-clamp', '2');
    await expect(card.locator('.location-settlement-copy strong')).toHaveCSS('white-space', 'nowrap');
    await expect(card.locator('.location-settlement-image')).toHaveCSS('object-fit', 'contain');
    const imageBox = await card.locator('.location-settlement-image').boundingBox();
    expect(imageBox.width / imageBox.height).toBeCloseTo(.75, 2);
    await expect(historical.locator('.location-settlement-image')).toHaveCount(0);
    await expect(historical.locator('.location-settlement-icon')).toBeVisible();
    fs.mkdirSync('test-results/settlement-navigation', { recursive: true });
    const image = await page.screenshot({
      path: `test-results/settlement-navigation/${viewport.name}-fixed-cards.png`,
      fullPage: false
    });
    fs.writeFileSync(`test-results/settlement-navigation/${viewport.name}-card-bounds.json`, JSON.stringify({
      requestedViewport: viewport,
      current: cardBox,
      historical: historicalBox,
      image: imageBox
    }, null, 2));
    await testInfo.attach(`${viewport.name}-settlements`, { body: image, contentType: 'image/png' });
  });
}

test('current settlement opens its formal Local Area while historical settlement stays read-only', async ({ page }) => {
  const fixture = createSettlementNavigationSession();
  await page.setViewportSize({ width: 1600, height: 900 });
  await enterSession(page, {
    session: fixture.session,
    legacySession: fixture.legacySession,
    expectedSceneName: `${fixture.location.name} — ${fixture.center.name}`
  });
  const currentCard = page.locator(`.location-settlement-record[data-location-id="${fixture.location.id}"]`);
  const historical = page.locator(`.location-settlement-record[data-location-id="${fixture.remoteLocation.id}"]`);
  await expect(currentCard).toHaveAttribute('data-area-id', fixture.center.id);
  await expect(historical).toHaveAttribute('data-area-id', fixture.remoteLocation.areaId);
  const before = await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return {
      turn: session.turn,
      locationId: session.locationState?.currentLocationId || session.currentLocation?.id,
      areaId: session.locationState?.currentAreaId || session.currentLocation?.areaId
    };
  }, sessionStorageKey);

  await historical.click();
  await expect(page.locator('#detailSheet')).toBeVisible();
  await expect(page.locator('#detailSheetKicker')).toHaveText('历史地点');
  await expect(page.locator('#detailSheetTitle')).toHaveText('Observation Deck');
  await expect(page.locator('#detailSheetBody')).toContainText(fixture.remoteLocation.areas[0].summary);
  await expect(page.locator('#mapPanel')).not.toHaveClass(/is-open/);
  await page.locator('#detailSheet button[data-close-detail]').click();
  expect(await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return {
      turn: session.turn,
      locationId: session.locationState?.currentLocationId || session.currentLocation?.id,
      areaId: session.locationState?.currentAreaId || session.currentLocation?.areaId
    };
  }, sessionStorageKey)).toEqual(before);

  await currentCard.focus();
  await currentCard.press('Enter');
  await expect(page.locator('#mapPanel')).toHaveClass(/is-open/);
  await expect(page.locator('[data-map-mode="location"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator(`.session-local-node[data-location="${fixture.center.id}"]`)).toHaveClass(/selected/);
  await expect(page.locator('#mapDetail h3')).toHaveText(fixture.location.name);
  await expect(page.locator('.turn-settlement').last()).toHaveClass(/is-open/);
  expect(await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return {
      turn: session.turn,
      locationId: session.locationState?.currentLocationId || session.currentLocation?.id,
      areaId: session.locationState?.currentAreaId || session.currentLocation?.areaId
    };
  }, sessionStorageKey)).toEqual(before);
  await page.locator('#mapDetail .map-detail-open').click();
  await expect(page.locator('#detailSheet')).toBeVisible();
  await expect(page.locator('#detailSheetTitle')).toHaveText(fixture.location.name);
});

test('simple Location settlement opens the Local fallback without a MOVE or TRAVEL', async ({ page }) => {
  const fixture = createAreaCountSession(0, { simple: true });
  const legacySession = structuredClone(fixture.session);
  fixture.session = sessionRuntime.migrateSessionV1ToV2(fixture.session, {
    timestamp: fixture.session.createdAt,
    sourceHash: 'fixture-hash',
    knownAreaIds: [],
    sessionAreaOverlays: {}
  }).session;
  addLocationSettlements(fixture.session, [{
    kind: 'location-update',
    locationId: fixture.location.id
  }]);
  await page.setViewportSize({ width: 1600, height: 900 });
  await enterSession(page, {
    session: fixture.session,
    legacySession,
    expectedSceneName: fixture.location.name
  });
  const before = await page.evaluate(key => JSON.stringify(JSON.parse(localStorage.getItem(key)).currentLocation), sessionStorageKey);
  const card = page.locator(`.location-settlement-record[data-location-id="${fixture.location.id}"]`);
  await card.click();
  await expect(page.locator('#mapPanel')).toHaveClass(/is-open/);
  await expect(page.locator('[data-map-mode="location"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.session-local-node')).toHaveCount(0);
  await expect(page.locator('#mapDetail h3')).toHaveText(fixture.location.name);
  expect(await page.evaluate(key => JSON.stringify(JSON.parse(localStorage.getItem(key)).currentLocation), sessionStorageKey)).toBe(before);
});

test('standard journal cards disclose details while opening prose stays out of major events', async ({ page }) => {
  await enterSession(page);
  await page.getByRole('button', { name: /日志/ }).click();
  await page.locator('[data-tabs="journal"] [data-tab="timeline"]').click();
  await expect(page.locator('#journalContent .timeline-entry')).toHaveCount(0);
  await expect(page.locator('#journalContent')).not.toContainText('信使');
  await page.locator('[data-tabs="journal"] [data-tab="entries"]').click();
  await expect(page.locator('[data-tabs="journal"] [role="tab"]')).toHaveCount(3);
  await expect(page.locator('[data-tabs="journal"] [data-tab="people"]')).toHaveCount(0);
  await expect(page.locator('[data-tabs="journal"] [data-tab="places"]')).toHaveCount(0);
  await expect(page.locator('#journalContent [data-entry-category="major-events"]')).toHaveCount(1);
  await expect(page.locator('#journalContent [data-entry-category="people"]')).toHaveCount(1);
  await expect(page.locator('#journalContent [data-entry-category="places"]')).toHaveCount(1);
  await expect(page.locator('.journal-person-card')).toHaveCount(2);
  await page.locator('.journal-person-card').last().click();
  await expect(page.locator('#characterPanel')).toBeVisible();
  await page.locator('#characterPanel .close-panel').click();
  await expect(page.locator('.journal-place-card')).toHaveCount(1);
  await page.locator('.journal-place-card').first().click();
  await expect(page.locator('#mapPanel')).toBeVisible();
});

test('F11a keeps long opening Major Events concise and opens the referenced original turn', async ({ page }) => {
  const session = createBrowserSession({ runtimeV2: true });
  const longOpening = Array.from({ length: 18 }, (_, index) => `Opening passage ${index + 1} remains in the committed Turn 0 record for Journal access.`).join(' ');
  const record = session.narrative.records.at(-1);
  record.text = longOpening;
  record.blocks = [{ id: 'opening-long', type: 'narration', characterActions: [], text: longOpening }];
  session.canon.events = [{
    id: 'event:opening-f11a',
    kind: 'major-event',
    category: 'adventure',
    subtype: 'adventure-start',
    turn: 0,
    title: '炉边来客',
    summary: '冒险已经开始。',
    summarySource: 'runtime-fallback',
    authority: 'system',
    details: '开场已记录为系统事件。',
    narrativeRecordIds: [record.id],
    relatedRefs: [],
    createdAt: record.createdAt,
    sourceTransactionId: 'tx:opening-f11a',
    sourceOpIds: []
  }];
  let gmRequests = 0;
  page.on('request', request => { if (request.url().includes('/gm/')) gmRequests += 1; });

  await enterSession(page, { session });
  const openMajorEvents = async () => {
    await page.locator('[data-panel="journalPanel"]').click();
    await page.locator('[data-tabs="journal"] [data-tab="entries"]').click();
  };
  await openMajorEvents();
  const card = page.locator('#journalContent .timeline-entry').first();
  await expect(card).toBeVisible();
  await expect(card.locator('[data-field="details"]')).toHaveText('开场已记录为系统事件。');
  await expect(card).not.toContainText(longOpening);
  await card.locator('.timeline-overview').click();
  const originalTurn = card.locator('[data-action="view-original-turn"]');
  await expect(originalTurn).toBeVisible();
  await expect(originalTurn).toHaveText('查看原回合');
  await originalTurn.click();
  await expect(page.locator('#detailSheet')).toBeVisible();
  await expect(page.locator('#detailSheet .narrative-record-text')).toHaveText(longOpening);
  expect(gmRequests).toBe(0);
  await page.locator('#detailSheet button[data-close-detail]').click();
  await expect(page.locator('#detailSheet')).toBeHidden();
  await expect(card).toBeVisible();

  const persistedLink = await page.evaluate(key => {
    const current = JSON.parse(localStorage.getItem(key));
    const event = current.canon.events.find(entry => entry.kind === 'major-event');
    return { recordId: current.narrative.records[0].id, linkedId: event.narrativeRecordIds[0], text: current.narrative.records[0].text };
  }, sessionStorageKey);
  expect(persistedLink).toEqual({ recordId: record.id, linkedId: record.id, text: longOpening });

  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await openMajorEvents();
  const reloadedCard = page.locator('#journalContent .timeline-entry').first();
  await reloadedCard.locator('.timeline-overview').click();
  await expect(reloadedCard.locator('[data-action="view-original-turn"]')).toBeVisible();
  await reloadedCard.locator('[data-action="view-original-turn"]').click();
  await expect(page.locator('#detailSheet .narrative-record-text')).toHaveText(longOpening);
  await page.locator('#detailSheet button[data-close-detail]').click();

  await page.evaluate(key => {
    const current = JSON.parse(localStorage.getItem(key));
    current.narrative.records = [];
    localStorage.setItem(key, JSON.stringify(current));
  }, sessionStorageKey);
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await openMajorEvents();
  const missingRecordCard = page.locator('#journalContent .timeline-entry').first();
  await expect(missingRecordCard).toBeVisible();
  await missingRecordCard.locator('.timeline-overview').click();
  await expect(missingRecordCard.locator('[data-field="details"]')).toHaveText('开场已记录为系统事件。');
  await expect(missingRecordCard.locator('[data-action="view-original-turn"]')).toHaveCount(0);
});

test('Location mode renders the finalized Local Area graph and detail card', async ({ page }) => {
  await enterSession(page);
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="location"]').click();
  await expect(page.locator('#mapDetail .map-detail-open')).toBeVisible();
  await expect(page.locator('#mapCanvas .session-local-node.current')).toBeVisible();
  await expect(page.locator('#mapCanvas .session-world-node')).toHaveCount(0);
});

test('invalid map coordinates fall back to the non-spatial world list after reload', async ({ page }) => {
  const session = createBrowserSession();
  const map = session.world.map || session.world.worldMap;
  for (const region of map.regions || []) {
      region.x = 'missing';
      region.y = 'missing';
  }
  for (const location of map.locations || []) {
      location.x = 'missing';
      location.y = 'missing';
  }
  await enterSession(page, { session });
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="world"]').click();
  await expect(page.locator('.map-non-spatial-list')).toBeVisible();
  await expect(page.locator('.map-non-spatial-list .map-list-entry')).toHaveCount(2);
  await expect(page.locator('#mapCanvas .session-map-links')).toHaveCount(0);
});

test('Active Threads hides when there is no authoritative unresolved thread', async ({ page }) => {
  await enterSession(page);
  await expect(page.locator('#ambientThreadsCard')).toBeHidden();
});

test('session rule settings commit and survive refresh', async ({ page }) => {
  await enterSession(page, { runtimeV2: true });
  await page.locator('#openSettings').click();
  await page.locator('#gameModeSetting').selectOption('combat');
  await page.locator('#difficultySetting').selectOption('harsh');
  await page.locator('#readingUnitsSetting').evaluate(input => {
    input.value = '3';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).settings, sessionStorageKey)).toMatchObject({ experienceFocus: 'combat', gameIntensity: 'harsh', readingUnitsOffset: 3 });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('text-adventure-simulator.preferences.v1')))).toMatchObject({ experienceFocusDefault: 'combat', gameIntensityDefault: 'harsh', readingUnitsOffsetDefault: 3 });
  await expect(page.locator('#sessionRulePreview')).toContainText(/已保存|Saved/);
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await page.locator('#openSettings').click();
  await expect(page.locator('#gameModeSetting')).toHaveValue('combat');
  await expect(page.locator('#difficultySetting')).toHaveValue('harsh');
  await expect(page.locator('#readingUnitsSetting')).toHaveValue('3');
  await expect(page.locator('#readingUnitsValue')).toContainText(/\+3.*9/);
});

test('active Session rules win over local defaults while the local defaults remain for future sessions', async ({ page }) => {
  const session = createBrowserSession({ runtimeV2: true });
  session.settings = { ...session.settings, experienceFocus: 'combat', gameIntensity: 'harsh', readingUnitsOffset: 4 };
  await page.addInitScript(() => localStorage.setItem('text-adventure-simulator.preferences.v1', JSON.stringify({
    experienceFocusDefault: 'story', gameIntensityDefault: 'relaxed', readingUnitsOffsetDefault: -2, contentRatingDefault: 'teen'
  })));
  await enterSession(page, { session, runtimeV2: true });
  await page.locator('#openSettings').click();
  await expect(page.locator('#gameModeSetting')).toHaveValue('combat');
  await expect(page.locator('#difficultySetting')).toHaveValue('harsh');
  await expect(page.locator('#readingUnitsSetting')).toHaveValue('4');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('text-adventure-simulator.preferences.v1')))).toMatchObject({
    experienceFocusDefault: 'story', gameIntensityDefault: 'relaxed', readingUnitsOffsetDefault: -2
  });
});

test('localStorage preference failure does not roll back an active Session setting', async ({ page }) => {
  await enterSession(page, { runtimeV2: true });
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(key, value) {
      if (key === 'text-adventure-simulator.preferences.v1') throw new DOMException('Fixture preference storage failure', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.locator('#openSettings').click();
  await page.locator('#gameModeSetting').selectOption('combat');
  await expect(page.locator('#gameModeSetting')).toHaveValue('combat');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).settings.experienceFocus, sessionStorageKey)).toBe('combat');
  await expect(page.locator('#sessionRulePreview')).toContainText(/已保存|Saved/);
});

test('Ability rows project unbounded visual tiers without exposing power markers', async ({ page }) => {
  const session = createBrowserSession({ runtimeV2: true });
  const tierCases = [
    [0, 1], [5, 1], [6, 2], [10, 2], [11, 3], [14, 3], [16, 4], [19, 4], [25, 5],
    [26, 6], [30, 6], [31, 7], [36, 8], [60, 12]
  ];
  session.player.abilities = tierCases.map(([bonus], index) => ({
    id: `ability:tier-${index}`,
    name: `Tier Ability ${String.fromCharCode(65 + index)}`,
    bonus,
    cooldown: 3
  }));
  session.player.abilities.push(
    { id: 'ability:explicit', name: 'Explicit Tier Ability', power: 'II', bonus: 36, cooldown: 3 },
    { id: 'ability:explicit-numeric', name: 'Explicit Numeric Tier Ability', power: 4, bonus: 60, cooldown: 3 },
    { id: 'ability:legacy-zero', name: 'Legacy Power Ability', power: 0, cooldown: 3 },
    { id: 'ability:missing', name: 'Missing Tier Ability', cooldown: 3 },
    { id: 'ability:invalid', name: 'Invalid Tier Ability', bonus: 'unknown', cooldown: 3 }
  );

  await enterSession(page, { session });
  await page.getByRole('button', { name: /角色|Character/ }).click();
  await page.locator('[data-tabs="character"] [data-tab="abilities"]').click();

  const entries = page.locator('#characterTabContent .character-ability-entry');
  await expect(entries).toHaveCount(tierCases.length + 5);
  for (const [index, [, expectedTier]] of tierCases.entries()) {
    const entry = entries.nth(index);
    const expectedClass = expectedTier >= 7 ? 'ability-tier-rainbow' : `ability-tier-${expectedTier}`;
    await expect(entry).toHaveAttribute('data-ability-tier', String(expectedTier));
    await expect(entry.locator('.game-entry-copy strong')).toHaveClass(new RegExp(`\\b${expectedClass}\\b`));
  }
  const fixedTierClasses = await entries.locator('.game-entry-copy strong').evaluateAll(nodes => [...new Set(
    nodes.flatMap(node => [...node.classList].filter(className => /^ability-tier-[1-6]$/.test(className)))
  )]);
  expect(new Set(fixedTierClasses)).toEqual(new Set([
    'ability-tier-1', 'ability-tier-2', 'ability-tier-3', 'ability-tier-4', 'ability-tier-5', 'ability-tier-6'
  ]));
  const fixedColors = await entries.locator('.game-entry-copy strong').evaluateAll(nodes => Object.fromEntries(nodes.flatMap(node => {
    const tierClass = [...node.classList].find(className => /^ability-tier-[1-6]$/.test(className));
    return tierClass ? [[tierClass, getComputedStyle(node).color]] : [];
  })));
  expect(Object.keys(fixedColors)).toHaveLength(6);
  expect(new Set(Object.values(fixedColors)).size).toBe(6);
  const rainbowStyle = await entries.nth(11).locator('.game-entry-copy strong').evaluate(node => {
    const style = getComputedStyle(node);
    return { animationName: style.animationName, backgroundImage: style.backgroundImage };
  });
  expect(rainbowStyle.animationName).toBe('ability-tier-rainbow-shift');
  expect(rainbowStyle.backgroundImage).toContain('gradient');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedRainbowStyle = await entries.nth(11).locator('.game-entry-copy strong').evaluate(node => {
    const style = getComputedStyle(node);
    return { animationName: style.animationName, backgroundImage: style.backgroundImage };
  });
  expect(reducedRainbowStyle.animationName).toBe('none');
  expect(reducedRainbowStyle.backgroundImage).toContain('gradient');

  const explicit = entries.filter({ hasText: 'Explicit Tier Ability' });
  await expect(explicit).toHaveAttribute('data-ability-tier', '2');
  await expect(explicit.locator('.game-entry-copy strong')).toHaveClass(/\bability-tier-2\b/);
  const explicitNumeric = entries.filter({ hasText: 'Explicit Numeric Tier Ability' });
  await expect(explicitNumeric).toHaveAttribute('data-ability-tier', '4');
  await expect(explicitNumeric.locator('.game-entry-copy strong')).toHaveClass(/\bability-tier-4\b/);

  for (const name of ['Legacy Power Ability', 'Missing Tier Ability', 'Invalid Tier Ability']) {
    const entry = entries.filter({ hasText: name });
    expect(await entry.getAttribute('data-ability-tier')).toBeNull();
    await expect(entry.locator('.game-entry-copy strong')).not.toHaveClass(/ability-tier-/);
  }

  const summaryText = await entries.locator('summary').allTextContents();
  expect(summaryText.join(' ')).not.toMatch(/[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]/);
  expect(summaryText.join(' ')).not.toMatch(/\b(?:0|14|19|36)\b/);
  await expect(page.locator('.ability-power-tier')).toHaveCount(0);
});

test('five-tab character panel projects specialized authoritative surfaces and quick sheets', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const session = createBrowserSession({ runtimeV2: true });
  session.player.pronouns = 'they / them';
  session.player.archetypeName = 'Warden';
  session.player.background = 'A patient watcher of the harbor road.';
  session.player.progression = { level: 7, xp: 40, nextLevelXp: 100 };
  session.player.attributes = [{ id: 'attribute:resolve', name: 'Resolve', value: 0, base: 2, modifier: -2 }];
  session.player.resources = [
    { id: 'resource:focus', name: 'Focus', current: 0, max: 10, color: '#65c7bd' },
    { id: 'resource:tarnish', name: 'tarnish', current: 20, max: 100, color: '#7A8378' }
  ];
  session.player.statuses = [{ id: 'status:marked', name: 'Marked', stacks: 1, expiresAtTurn: 0, data: { description: 'Visible to the watcher.' } }];
  session.player.skills = [
    { id: 'skill:notice', name: 'Notice', category: 'Awareness', attribute: 'Resolve', level: 5, xp: 20, nextLevelXp: 50, modifier: 2 },
    { id: 'skill:lore', name: 'Lore', category: 'Knowledge', attribute: 'Mind', level: 10 },
    { id: 'skill:stillness', name: 'Stillness', category: 'Discipline', attribute: 'Resolve', level: 0, modifier: 0 },
    { id: 'skill:unranked', name: 'Unranked', category: 'Practice' }
  ];
  session.player.traits = [{ id: 'trait:human', name: 'Human', category: 'Race' }, { id: 'trait:steady', name: 'Steady Hands', category: 'Training', description: 'Fine control.', effects: [{ name: 'Precision', modifier: 2 }, { name: 'Speed', modifier: -1 }] }, { id: 'trait:plain', name: 'Plainspoken' }];
  session.player.abilities = [
    { id: 'ability:ward', name: 'Harbor Ward', level: 0, power: 0, cost: 2, cooldown: 3, damage: '1d6' },
    { id: 'ability:signal', name: 'Signal Flare', bonus: 10, cooldown: 4, description: 'A bright warning over the harbor.' }
  ];
  session.player.inventory = [{
    stackId: 'stack:field-kit', itemTemplateId: 'item:field-kit', name: 'Field Kit', quantity: 2,
    data: { category: 'Tool', level: 4, quality: 'Fine', description: 'A compact kit for roadside work.', effects: [{ type: 'stat', variable: 'armor', value: 15 }] }
  }, { stackId: 'stack:ring-a', itemTemplateId: 'item:ring-a', name: 'Signal Ring', quantity: 1, data: { level: 2, quality: 'Rare' } }, { stackId: 'stack:ring-b', itemTemplateId: 'item:ring-b', name: 'Echo Ring', quantity: 1, data: { quality: 'Rare' } }, { stackId: 'stack:charm', itemTemplateId: 'item:charm', name: 'Loose Charm', quantity: 1, data: {} }, { stackId: 'stack:boots', itemTemplateId: 'item:boots', name: 'Trail Boots', quantity: 1, data: { category: 'Armor', legacyVariants: [{ slot: 'feet' }] } }, { stackId: 'stack:jerkin', itemTemplateId: 'item:jerkin', name: 'Spare Jerkin', quantity: 1, data: { category: 'Armor', legacyVariants: [{ slot: 'body' }] } }, { stackId: 'stack:blade', itemTemplateId: 'item:blade', name: 'Harbor Blade', quantity: 1, data: { category: 'Weapon', slot: 'Weapon' } }];
  session.player.equipment = [{ stackId: 'stack:ring-a', slotId: 'ring', equippedAt: '2026-08-02T01:00:00Z' }, { stackId: 'stack:ring-b', slotId: 'ring', equippedAt: '2026-08-02T01:01:00Z' }, { stackId: 'stack:charm', slotId: null, equippedAt: '2026-08-02T01:02:00Z' }, { stackId: 'stack:boots', slotId: null, equippedAt: '2026-08-02T01:03:00Z' }, { stackId: 'stack:blade', slotId: 'weapon 1', equippedAt: '2026-08-02T01:04:00Z' }];

  await enterSession(page, { session });
  await expect(page.locator('.tool-stack [data-sheet]')).toHaveCount(3);
  const topbarButtons = page.locator('.topbar .icon-button');
  await expect(topbarButtons).toHaveCount(5);
  const topbarGeometry = await topbarButtons.evaluateAll(buttons => buttons.map(button => ({
    height: button.getBoundingClientRect().height,
    radius: getComputedStyle(button).borderRadius,
    overflows: button.scrollWidth > button.clientWidth
  })));
  expect(new Set(topbarGeometry.map(entry => entry.height)).size).toBe(1);
  expect(new Set(topbarGeometry.map(entry => entry.radius)).size).toBe(1);
  expect(topbarGeometry.every(entry => !entry.overflows)).toBe(true);
  const characterButtonBox = await page.locator('.top-panel-actions [data-panel="characterPanel"]').boundingBox();
  const mapButtonBox = await page.locator('.top-actions [data-panel="mapPanel"]').boundingBox();
  expect(characterButtonBox.x).toBeLessThan(mapButtonBox.x);
  await page.locator('[data-panel="characterPanel"]').click();
  await expect(page.locator('#characterPanel')).toBeVisible();
  await expect(page.locator('#profileRace')).toHaveText('Human');
  await expect(page.locator('#profileRole')).toHaveText('Warden');
  await expect(page.locator('#profileLevel')).toContainText(/Level 7|等级 7/);
  await expect(page.locator('#profileXpValue')).toHaveText('40 / 100 XP');
  await page.waitForTimeout(450);
  const closeBox = await page.locator('#characterPanel .close-panel').boundingBox();
  const panelBox = await page.locator('#characterPanel').boundingBox();
  expect(closeBox.x + closeBox.width).toBeGreaterThan(panelBox.x + panelBox.width - 54);
  await page.locator('#characterPanel .close-panel').click();
  await page.getByRole('button', { name: /日志|Journal/ }).click();
  await expect(page.locator('#journalPanel')).toBeVisible();
  await page.waitForTimeout(450);
  const journalCloseBox = await page.locator('#journalPanel > header .close-panel').boundingBox();
  expect(Math.abs(journalCloseBox.x - closeBox.x)).toBeLessThan(0.5);
  expect(Math.abs(journalCloseBox.y - closeBox.y)).toBeLessThan(0.5);
  await page.locator('#journalPanel > header .close-panel').click();
  await page.getByRole('button', { name: /角色|Character/ }).click();
  await expect(page.locator('#characterPanel')).toBeVisible();
  const tabs = page.locator('[data-tabs="character"] [data-tab]');
  await expect(tabs).toHaveCount(5);
  await expect(tabs.evaluateAll(nodes => nodes.map(node => node.dataset.tab))).resolves.toEqual(['stats', 'inventory', 'traits', 'skills', 'abilities']);
  await expect(page.locator('[data-tab="overview"]')).toHaveCount(0);
  await expect(page.locator('[data-tab="stats"]')).toHaveClass(/active/);
  await expect(page.locator('.character-progression-strip')).toBeVisible();
  await expect(page.locator('.character-progression-strip')).toContainText('40 / 100 XP');
  const focusResource = page.locator('#profileResourceSummary .resource-meter-row').filter({ hasText: 'Focus' });
  await expect(focusResource).toHaveAttribute('aria-label', /Focus/);
  await expect(focusResource.locator('.resource-meter-icon')).not.toBeEmpty();
  await focusResource.focus();
  await expect(focusResource.locator('.resource-name-tooltip')).toHaveText('Focus');
  const tarnishResource = page.locator('#profileResourceSummary .resource-meter-row').filter({ hasText: 'tarnish' });
  await expect(tarnishResource).toHaveClass(/resource-corruption/);
  const tarnishIconStyle = await tarnishResource.locator('.resource-meter-icon').evaluate(node => {
    const style = getComputedStyle(node, '::before');
    return { clipPath: style.clipPath, width: style.width, height: style.height };
  });
  expect(tarnishIconStyle.clipPath).toMatch(/polygon/);
  expect(tarnishIconStyle.width).toBe('16px');
  expect(tarnishIconStyle.height).toBe('16px');
  await expect(page.locator('#characterTabContent .character-identity-summary')).toHaveCount(0);
  await expect(page.locator('#characterTabContent .character-progression-summary')).toHaveCount(0);
  await expect(page.locator('#characterTabContent')).toContainText(/Focus[\s\S]*0\s*\/\s*10/);
  await expect(page.locator('#characterTabContent')).toContainText(/Resolve[\s\S]*0/);
  await expect(page.locator('#characterTabContent')).toContainText(/Marked[\s\S]*(层数 1|Stacks 1)/);
  await expect(page.locator('#characterTabContent')).toContainText('A patient watcher of the harbor road.');

  await page.locator('[data-tab="inventory"]').click();
  await expect(page.locator('[data-inventory-page]')).toHaveCount(2);
  await expect(page.locator('[data-inventory-page="inventory"]')).toHaveClass(/active/);
  await expect(page.locator('#characterTabContent')).toContainText(/Field Kit[\s\S]*Tool ×2/);
  await expect(page.locator('#characterTabContent')).toContainText(/等级\s*4|Level\s*4/);
  await expect(page.locator('#characterTabContent')).toContainText(/Fine/);
  const fieldKitEntry = page.locator('#characterTabContent .character-inventory-entry').first();
  expect((await fieldKitEntry.locator('summary').boundingBox()).height).toBeLessThanOrEqual(80);
  await expect(fieldKitEntry.locator('summary .item-effect-list')).toContainText(/护甲 \+15|Armor \+15/);
  const equippedInventoryLabel = page.locator('#characterTabContent .character-inventory-entry', { hasText: 'Trail Boots' }).locator('.item-equipment-label');
  await expect(equippedInventoryLabel).toBeVisible();
  await expect(equippedInventoryLabel).toContainText(/已装备|Equipped/);
  await fieldKitEntry.locator('summary').click();
  await expect(fieldKitEntry.locator('.game-entry-detail .trait-effect-list')).toHaveCount(0);
  await expect(fieldKitEntry.locator('.character-field-list')).not.toContainText(/数量|Quantity|槽位|Slot|装备时间|Equipped at/);
  await page.locator('[data-inventory-page="equipped"]').click();
  await expect(page.locator('#characterTabContent')).toContainText('Signal Ring');
  await expect(page.locator('#characterTabContent')).toContainText('Echo Ring');
  await expect(page.locator('#characterTabContent')).toContainText(/未指定槽位|Unslotted/);
  await expect(page.locator('#characterTabContent .equipment-empty-slot')).toHaveCount(11);
  await expect(page.locator('#characterTabContent .character-equipped-entry', { hasText: 'Trail Boots' })).toContainText('FEET');
  await expect(page.locator('#characterTabContent .character-equipped-entry', { hasText: 'Harbor Blade' })).toContainText('WEAPON 1');
  await expect(page.locator('#characterTabContent button.equipment-empty-slot', { hasText: 'WEAPON 2' })).toHaveCount(0);
  await expect(page.locator('#characterTabContent .equipment-empty-slot', { hasText: 'WEAPON 2' })).toContainText(/空|Empty/);
  await expect(page.locator('#characterTabContent .equipment-empty-slot', { hasText: 'HEAD' })).toContainText(/空|Empty/);
  const bodySlot = page.locator('#characterTabContent button.equipment-empty-slot', { hasText: 'BODY' });
  await expect(bodySlot).toContainText(/Equip|装备/);
  await bodySlot.click();
  await expect(page.locator('[data-inventory-page="inventory"]')).toHaveClass(/active/);
  await expect(page.locator('#characterTabContent .inventory-slot-picker')).toContainText('body');
  const spareJerkin = page.locator('#characterTabContent .character-inventory-entry', { hasText: 'Spare Jerkin' });
  await expect(spareJerkin).toHaveAttribute('open', '');
  await spareJerkin.locator('.item-equipment-action').click();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).player.equipment, sessionStorageKey)).toEqual(expect.arrayContaining([expect.objectContaining({ stackId: 'stack:jerkin', slotId: 'body' })]));
  const equippedJerkin = page.locator('#characterTabContent .character-inventory-entry', { hasText: 'Spare Jerkin' });
  await expect(equippedJerkin.locator('.item-equipment-action')).toHaveText(/Unequip|卸下/);
  await page.locator('[data-inventory-page="equipped"]').click();
  const ringGroup = page.locator('#characterTabContent .session-rules-section', { has: page.locator('h4', { hasText: 'ring' }) });
  await expect(ringGroup).toHaveCount(1);
  await expect(ringGroup).toContainText('Signal Ring');
  await expect(ringGroup).toContainText('Echo Ring');
  const equippedRingEntry = page.locator('#characterTabContent .character-equipped-entry').first();
  await equippedRingEntry.locator('summary').click();
  await expect(equippedRingEntry.locator('.character-field-list')).not.toContainText(/数量|Quantity|槽位|Slot|装备时间|Equipped at/);

  await page.locator('[data-tab="skills"]').click();
  await expect(page.locator('#characterTabContent')).toContainText(/Notice[\s\S]*(等级 5|Level 5)/);
  await expect(page.locator('#characterTabContent')).toContainText(/Lore[\s\S]*(等级 10|Level 10)/);
  await expect(page.locator('#characterTabContent')).toContainText(/Stillness[\s\S]*(等级 0|Level 0)/);
  await expect(page.locator('#characterTabContent')).toContainText(/20\s*\/\s*50/);
  const skillEntry = page.locator('#characterTabContent .character-skill-entry').first();
  expect((await skillEntry.locator('summary').boundingBox()).height).toBeLessThanOrEqual(72);
  await expect(skillEntry.locator('.game-entry-use')).toBeHidden();
  await skillEntry.locator('summary').click();
  await expect(skillEntry.locator('.game-entry-use')).toHaveText(/^(Use|使用)$/);
  await expect(skillEntry.locator('.game-entry-use')).not.toContainText(/Notice|使用技能/);
  await page.locator('[data-tab="traits"]').click();
  await expect(page.locator('#characterTabContent')).toContainText('Precision +2');
  await expect(page.locator('#characterTabContent')).toContainText('Speed -1');
  expect((await page.locator('#characterTabContent .character-trait-entry', { hasText: 'Steady Hands' }).locator('summary').boundingBox()).height).toBeLessThanOrEqual(80);
  await page.locator('[data-tab="abilities"]').click();
  await expect(page.locator('#characterTabContent .character-ability-entry').first().locator('.ability-power-tier')).toHaveCount(0);
  await expect(page.locator('#characterTabContent .character-ability-entry').first()).not.toHaveAttribute('data-ability-tier');
  await expect(page.locator('#characterTabContent')).toContainText(/冷却\s*3|Cooldown\s*3/);
  expect((await page.locator('#characterTabContent .character-ability-entry').first().locator('summary').boundingBox()).height).toBeLessThanOrEqual(72);
  await page.locator('#characterPanel .close-panel').click();

  await page.locator('[data-sheet="skills"]').click();
  await expect(page.locator('#quickSheet')).toBeVisible();
  await expect(page.locator('#quickSheet')).toContainText('Notice');
  await page.locator('#quickSheet [data-close-sheet]').last().click();
  await expect(page.locator('#quickSheet')).toBeHidden();
  await page.locator('[data-sheet="skills"]').click();
  await expect(page.locator('#quickSheet')).toContainText('Notice');
  await page.locator('#quickSheet [data-close-sheet]').last().click();

  await page.locator('[data-sheet="abilities"]').click();
  await expect(page.locator('#quickSheet')).toBeVisible();
  await expect(page.locator('#quickSheet')).toContainText('Harbor Ward');
  await page.locator('#quickSheet [data-close-sheet]').last().click();

  await page.locator('[data-sheet="items"]').click();
  await expect(page.locator('#quickSheet')).toBeVisible();
  await expect(page.locator('#quickSheet')).toContainText('Field Kit');
  await expect(page.locator('#quickSheet')).toContainText(/Tool ×2/);
  await page.locator('#quickSheet [data-close-sheet]').last().click();
  await expect(page.locator('#quickSheet')).toBeHidden();
  await page.locator('[data-sheet="items"]').click();
  await expect(page.locator('#quickSheet')).toContainText('Field Kit');
  await page.locator('#quickSheet [data-close-sheet]').last().click();
  await page.getByRole('button', { name: /角色|Character/ }).click();
  await page.locator('[data-tabs="character"] [data-tab="abilities"]').click();
  const signalAbility = page.locator('#characterTabContent .character-ability-entry').filter({ hasText: 'Signal Flare' });
  await expect(signalAbility).toHaveAttribute('data-ability-tier', '2');
  await expect(signalAbility.locator('.game-entry-copy strong')).toHaveClass(/\bability-tier-2\b/);
  await expect(signalAbility.locator('summary')).not.toContainText('Ⅱ');
  await expect(signalAbility.locator('.game-entry-use')).toBeHidden();
  await signalAbility.locator('summary').click();
  await expect(signalAbility.locator('.game-entry-use')).toHaveText(/^(Use|使用)$/);
  await page.getByRole('button', { name: /巴克/ }).click();
  await expect(page.locator('[data-tabs="character"]')).toBeHidden();
  await expect(page.locator('#characterOverview')).toBeVisible();
  await page.locator('#characterPanel .close-panel').click();
  expect(pageErrors).toEqual([]);
});

test('v2 Health authority projects canonical bars and keeps non-canonical Scene Actors unknown', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  const session = createBrowserSession({ runtimeV2: true });
  session.sessionId = 'session:e2e-health-projection';
  session.player.resources = [{ id: 'resource:player-health', name: 'Vitality', resourceRole: 'health', current: 0, max: 20 }];

  const sourceActor = session.actorInstances[0];
  const sceneActors = [
    { id: 'actor:canonical-health', name: 'Canonical Health', resources: [{ id: 'resource:canonical-health', name: 'Vitality', resourceRole: 'health', current: 7, max: 20 }] },
    { id: 'actor:health-name-only', name: 'Health Name Only', resources: [{ id: 'resource:health-name-only', name: 'health', current: 10, max: 20 }] },
    { id: 'actor:no-health', name: 'No Canonical Health', resources: [{ id: 'resource:stamina', name: 'Stamina', current: 3, max: 5 }] },
    { id: 'actor:canonical-health-2', name: 'Second Canonical', resources: [{ id: 'resource:canonical-health-2', name: 'HP', resourceRole: 'health', current: 15, max: 30 }] },
    { id: 'actor:canonical-health-3', name: 'Third Canonical', resources: [{ id: 'resource:canonical-health-3', name: 'Health', resourceRole: 'health', current: 20, max: 20 }] },
    { id: 'actor:unknown-empty', name: 'Unknown Empty', resources: [] }
  ].map(({ id, name, resources }) => ({
    ...sourceActor,
    instanceId: id,
    templateId: id,
    name,
    resources,
    presence: 'present',
    locationId: session.locationState.currentLocationId,
    areaId: session.scene.areaId
  }));
  session.actorInstances = sceneActors;
  session.scene.actorInstanceIds = sceneActors.map(actor => actor.instanceId);
  session.scene.actorInteractionModes = Object.fromEntries(sceneActors.map(actor => [actor.instanceId, 'present']));

  await enterSession(page, { session });

  const sceneCards = page.locator('#sceneCast .party-member');
  await expect(sceneCards).toHaveCount(6);
  await expect(page.locator('.party-rail .party-member')).toHaveCount(1);

  const playerHealth = page.locator('.party-rail .party-health');
  await expect(playerHealth).toHaveAttribute('role', 'progressbar');
  await expect(playerHealth).toHaveAttribute('aria-valuenow', '0');
  await expect(playerHealth).toHaveAttribute('aria-label', /生命 0 \/ 20|Health 0 \/ 20/);

  const canonicalHealth = page.locator('#sceneCast .party-member[data-character-id="actor:canonical-health"] .party-health');
  await expect(canonicalHealth).toHaveAttribute('role', 'progressbar');
  await expect(canonicalHealth).toHaveAttribute('aria-valuenow', '35');
  await expect(canonicalHealth).toHaveAttribute('aria-label', /生命 7 \/ 20|Health 7 \/ 20/);

  for (const name of ['Health Name Only', 'No Canonical Health', 'Unknown Empty']) {
    const health = sceneCards.filter({ hasText: name }).locator('.party-health');
    await expect(health).toHaveClass(/is-unknown/);
    await expect(health).not.toHaveAttribute('role', 'progressbar');
    await expect(health).toHaveAttribute('aria-label', /生命未知|Health unknown/);
  }

  const geometry = await sceneCards.evaluateAll(cards => cards.map(card => {
    const rect = card.getBoundingClientRect();
    return { width: rect.width, height: rect.height, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
  }));
  expect(geometry).toHaveLength(6);
  expect(geometry.every(rect => rect.width > 0 && rect.height > 0 && rect.left >= -1 && rect.right <= 1281)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('Chinese mortality card projects zero Health as Dying and returns to Alive after formal recovery', async ({ page }, testInfo) => {
  const session = createBrowserSession({ runtimeV2: true });
  session.sessionId = 'session:e2e-mortality-zh';
  session.settings.uiLanguage = 'zh-CN';
  session.player.resources = [{ id: 'resource:player-health', name: 'Vitality', resourceRole: 'health', current: 0, max: 20 }];
  session.player.statuses = [];

  await enterSession(page, { session });
  const card = page.locator('.party-rail .party-member').first();
  await expect(card).toHaveClass(/is-dying/);
  await expect(card).not.toHaveClass(/is-dead/);
  await expect(card.locator('.party-status')).toBeVisible();
  await expect(card.locator('.party-status')).toHaveText('濒死');
  await expect(card.locator('.party-health')).toHaveAttribute('aria-label', /生命 0 \/ 20/);
  await expect(card).toHaveAttribute('aria-label', /濒死/);
  await expect(card).toHaveAttribute('title', /濒死/);

  await page.evaluate(key => {
    const stored = JSON.parse(localStorage.getItem(key));
    stored.player.resources[0].current = 8;
    stored.player.statuses = [];
    localStorage.setItem(key, JSON.stringify(stored));
  }, sessionStorageKey);
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#mainMenu')).toBeHidden();
  const healed = page.locator('.party-rail .party-member').first();
  await expect(healed).not.toHaveClass(/is-dying/);
  await expect(healed).not.toHaveClass(/is-dead/);
  await expect(healed.locator('.party-status')).toBeHidden();
  await expect(healed).not.toContainText('濒死');
  await expect(healed.locator('.party-health')).toHaveAttribute('aria-label', /生命 8 \/ 20/);
  await attachVisualEvidence(page, testInfo, 'mortality-zh-healed');
});

test('English mortality card keeps formal Dead above positive Health and preserves Health unknown', async ({ page }, testInfo) => {
  const session = createBrowserSession({ runtimeV2: true });
  session.sessionId = 'session:e2e-mortality-en';
  session.settings.uiLanguage = 'en';
  session.player.resources = [{ id: 'resource:player-health', name: 'Vitality', resourceRole: 'health', current: 12, max: 20 }];
  session.player.statuses = [{ id: 'dead', name: 'Still Standing' }];

  await page.addInitScript(() => localStorage.setItem('text-adventure-simulator.preferences.v1', JSON.stringify({ uiLocale: 'en' })));
  await prepareSessionPage(page, { session: sessionWithoutOfferedQuest(session) });
  await page.locator('#continueSession').click();
  await expect(page.locator('#mainMenu')).toBeHidden();
  await expect(page.locator('#sceneName')).toHaveText('港镇 — 炉边屋');
  await expect(page.locator('#turnStatus')).toContainText(/可以行动|Ready for your action/);
  const card = page.locator('.party-rail .party-member').first();
  await expect(card).toHaveClass(/is-dead/);
  await expect(card).not.toHaveClass(/is-dying/);
  await expect(card.locator('.party-status')).toBeVisible();
  await expect(card.locator('.party-status')).toHaveText('Dead');
  await expect(card.locator('.party-health')).toHaveAttribute('aria-label', /Health 12 \/ 20/);
  await expect(card).toHaveAttribute('aria-label', /Dead/);
  await expect(card).toHaveAttribute('title', /Dead/);

  await page.evaluate(key => {
    const stored = JSON.parse(localStorage.getItem(key));
    stored.player.resources = [];
    stored.player.statuses = [];
    localStorage.setItem(key, JSON.stringify(stored));
  }, sessionStorageKey);
  await page.reload();
  await page.getByRole('button', { name: /Continue current session/ }).click();
  await expect(page.locator('#mainMenu')).toBeHidden();
  const unknown = page.locator('.party-rail .party-member').first();
  await expect(unknown).not.toHaveClass(/is-dying/);
  await expect(unknown).not.toHaveClass(/is-dead/);
  await expect(unknown.locator('.party-status')).toBeHidden();
  await expect(unknown.locator('.party-health')).toHaveClass(/is-unknown/);
  await expect(unknown.locator('.party-health')).toHaveAttribute('aria-label', 'Health unknown');
  await expect(unknown).toHaveAttribute('aria-label', /Health unknown/);
  await expect(unknown).not.toHaveAttribute('aria-label', /Dead|Dying/);
  await attachVisualEvidence(page, testInfo, 'mortality-en-unknown');
});

test('Player portrait editor previews failures, persists managed local assets, and restores focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const session = createBrowserSession({ runtimeV2: true });
  session.sessionId = 'session-e2e-portrait';
  await enterSession(page, { session });
  await page.locator('[data-panel="characterPanel"]').click();
  const portrait = page.locator('#profilePortrait');
  await expect(portrait).toHaveAttribute('aria-disabled', 'false');
  const profileCopyBox = await page.locator('.character-profile-copy').boundingBox();
  const profileNameBox = await page.locator('#profileName').boundingBox();
  expect(profileNameBox.x).toBeLessThan(profileCopyBox.x + profileCopyBox.width / 2);
  const partyCard = page.locator('.party-rail .party-member').first();
  const partyCardBox = await partyCard.boundingBox();
  const partyPortraitBox = await partyCard.locator('.party-portrait').boundingBox();
  const partyNameBox = await partyCard.locator('.party-member-name').boundingBox();
  const partyHealthBox = await partyCard.locator('.party-health').boundingBox();
  const partyInitialBox = await partyCard.locator('.party-initial').boundingBox();
  expect(partyPortraitBox.width).toBeGreaterThan(partyCardBox.width - 10);
  expect(partyPortraitBox.height).toBeGreaterThan(partyCardBox.height - 10);
  expect(partyNameBox.y).toBeLessThan(partyPortraitBox.y + partyPortraitBox.height);
  expect(partyHealthBox.y).toBeLessThan(partyPortraitBox.y + 16);
  expect(Math.abs((partyInitialBox.x + partyInitialBox.width / 2) - (partyPortraitBox.x + partyPortraitBox.width / 2))).toBeLessThan(2);
  await portrait.click();
  await expect(page.locator('#portraitEditorLayer')).toBeVisible();
  await expect(page.locator('#portraitEditorUrl')).toBeFocused();

  await page.locator('#portraitEditorUrl').fill('https://assets.example.test/missing-region.png');
  await expect(page.locator('#portraitEditorPreview')).toHaveClass(/is-broken/);
  await expect(page.locator('#portraitEditorPreviewStatus')).toContainText(/图片无法载入|Image could not load/);
  await expect(page.locator('#portraitEditorUrl')).toHaveValue('https://assets.example.test/missing-region.png');
  await page.locator('#portraitEditorCancel').click();
  await expect(page.locator('#portraitEditorLayer')).toBeHidden();
  const beforeSave = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(beforeSave.player.portraitAsset).toBeUndefined();
  expect(page.url()).toContain('/index.html');

  await portrait.click();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  await page.locator('#portraitEditorFile').setInputFiles({ name: 'player.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('#portraitEditorPreview')).toHaveClass(/is-loaded/);
  await page.locator('#portraitEditorSave').click();
  await expect(page.locator('#portraitEditorLayer')).toBeHidden();
  await expect.poll(async () => (await page.evaluate(key => JSON.parse(localStorage.getItem(key))?.player?.portraitAsset, sessionStorageKey))?.key).toBe('player-portrait');
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  const serialized = JSON.stringify(saved);
  expect(serialized).not.toMatch(/(?:file:|blob:|[A-Za-z]:\\)/i);

  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await page.locator('[data-panel="characterPanel"]').click();
  await expect(page.locator('#profilePortrait')).toHaveClass(/is-loaded/);
  await page.locator('#profilePortrait').click();
  await page.locator('#portraitEditorRemove').click();
  await page.locator('#portraitEditorSave').click();
  await expect(page.locator('#portraitEditorLayer')).toBeHidden();
  await expect.poll(async () => await page.evaluate(key => JSON.parse(localStorage.getItem(key))?.player?.portraitAsset, sessionStorageKey)).toBeUndefined();
  await expect(portrait).toBeFocused();
});

test('player equipment commits through StateOps and NPC profiles expose no equipment controls', async ({ page }) => {
  await enterSession(page, { runtimeV2: true, equippable: true });
  await page.getByRole('button', { name: /莱尔/ }).click();
  await page.locator('[data-tabs="character"] [data-tab="inventory"]').click();
  const inventoryEntry = page.locator('#characterTabContent .character-inventory-entry').first();
  await expect(inventoryEntry.locator('.item-use-action')).toBeHidden();
  await expect(inventoryEntry.locator('.item-equipment-action')).toBeHidden();
  await inventoryEntry.locator('summary').click();
  await expect(inventoryEntry.locator('.item-use-action')).toHaveText(/^(Use|使用)$/);
  await expect(inventoryEntry.locator('.item-equipment-action')).toHaveText(/^(Equip|装备)$/);
  await inventoryEntry.locator('.item-equipment-action').click();
  let stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.player.equipment).toEqual(expect.arrayContaining([expect.objectContaining({ stackId: expect.any(String), slotId: null })]));
  await page.locator('[data-inventory-page="equipped"]').click();
  const equippedEntry = page.locator('#characterTabContent .character-equipped-entry').first();
  await expect(equippedEntry.locator('.item-use-action')).toBeHidden();
  await expect(equippedEntry.locator('.item-equipment-action')).toBeHidden();
  await expect(equippedEntry.locator('.item-equipment-label')).toBeHidden();
  await equippedEntry.locator('summary').click();
  await expect(equippedEntry.locator('.item-use-action')).toHaveText(/^(Use|使用)$/);
  await expect(equippedEntry.locator('.item-equipment-action')).toHaveText(/^(Unequip|卸下)$/);
  await equippedEntry.locator('.item-equipment-action').click();
  await expect(page.locator('[data-inventory-page="equipped"]')).toHaveClass(/active/);
  await expect(page.locator('#characterTabContent .equipment-empty-slot')).toHaveCount(13);
  await page.locator('#characterPanel .close-panel').click();
  await page.getByRole('button', { name: /巴克/ }).click();
  await expect(page.locator('[data-tabs="character"]')).toBeHidden();
  await expect(page.locator('#characterPanel .game-entry-use')).toHaveCount(0);
});

test('new-game first screen fetches one summary list and only the selected world setup', async ({ page }) => {
  const requests = [];
  const summaries = Array.from({ length: 8 }, (_, index) => ({
    key: `world-${index}`, id: `world-${index}`, title: `World ${index}`, worldVersion: '1.0.0',
    language: 'en', sourceHash: `hash-${index}`, counts: { entities: 1200 }, status: 'ready'
  }));
  await page.route(url => url.pathname === '/library/worlds', async route => {
    requests.push(route.request().url());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, worlds: summaries, trash: [] }) });
  });
  await page.route(url => url.pathname === '/library/worlds/world-0/setup', async route => {
    requests.push(route.request().url());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      ok: true,
      world: { ...summaries[0], description: 'Lazy setup', sourceHash: 'hash-0', manifest: { entryPoints: { defaultStoryStartId: 'start:0' } }, kinds: [{ kind: 'location', count: 1000 }], storyStartSummary: { total: 1, playable: 1, blocked: 0 }, storyStarts: [{ id: 'start:0', name: 'Start 0', playable: true, unavailableCodes: [], unavailableReasons: [] }], premadeCharacters: [], characterArchetypes: [{ id: 'archetype:0', name: 'Traveler' }] }
    }) });
  });
  await page.goto('/index.html?e2e=task13');
  await page.locator('#enterGame').click();
  await expect(page.locator('#newGameWorldCount')).toHaveText('8');
  await expect(page.locator('#continueWorldSelection')).toBeEnabled();
  expect(requests.map(value => new URL(value).pathname)).toEqual(['/library/worlds', '/library/worlds/world-0/setup']);
});

test('new-game retrying the same world clears a stale setup error and restores Continue', async ({ page }) => {
  const worldKey = 'retry-world';
  const summary = {
    key: worldKey,
    id: worldKey,
    title: 'Retry World',
    worldVersion: '1.0.0',
    sourceHash: 'summary-hash',
    language: 'en',
    description: 'Summary description',
    counts: { entities: 1200 },
    status: 'ready'
  };
  const recoveredWorld = {
    ...summary,
    worldVersion: '2.0.0',
    sourceHash: 'recovered-hash',
    description: 'Recovered setup description',
    manifest: { entryPoints: { defaultStoryStartId: 'start:recovered' } },
    kinds: [{ kind: 'location', count: 1000 }],
    storyStartSummary: { total: 1, playable: 1, blocked: 0 },
    storyStarts: [{ id: 'start:recovered', name: 'Recovered opening', playable: true, unavailableCodes: [], unavailableReasons: [] }],
    premadeCharacters: [],
    characterArchetypes: [{ id: 'archetype:traveler', name: 'Traveler' }]
  };
  let setupAttempts = 0;
  await page.route(url => url.pathname === '/library/worlds', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, worlds: [summary], trash: [] })
  }));
  await page.route(url => url.pathname === `/library/worlds/${worldKey}/setup`, route => {
    setupAttempts += 1;
    return route.fulfill(setupAttempts === 1
      ? { status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Controlled setup failure' }) }
      : { status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, world: recoveredWorld }) });
  });

  await page.goto('/index.html?e2e=f14a-retry');
  await page.locator('#enterGame').click();
  const worldCard = page.locator(`[data-new-game-world="${worldKey}"]`);
  await expect(worldCard).toHaveClass(/is-unavailable/);
  await expect(page.locator('#newGameWorldSummary')).toContainText('Controlled setup failure');
  await expect(page.locator('#continueWorldSelection')).toBeDisabled();
  expect(await page.evaluate(key => localStorage.getItem(key), sessionStorageKey)).toBeNull();

  await worldCard.click();
  await expect(worldCard).not.toHaveClass(/is-unavailable/);
  await expect(page.locator('#newGameWorldList')).toContainText('Recovered setup description');
  await expect(page.locator('#newGameWorldSummary')).toContainText('Recovered setup description');
  await expect(page.locator('#continueWorldSelection')).toBeEnabled();
  expect(setupAttempts).toBe(2);

  await page.locator('#continueWorldSelection').click();
  await expect(page.locator('[data-main-menu-page="language-select"]')).toHaveClass(/active/);
  expect(await page.evaluate(key => localStorage.getItem(key), sessionStorageKey)).toBeNull();
});

test('new-game keeps successful setup responses with missing source metadata unavailable', async ({ page }) => {
  const createWorld = (key, title) => ({
    key,
    id: key,
    title,
    worldVersion: '1.0.0',
    sourceHash: `${key}-summary-hash`,
    language: 'en',
    description: `${title} summary`,
    manifest: { entryPoints: { defaultStoryStartId: `start:${key}` } },
    kinds: [{ kind: 'location', count: 1 }],
    storyStartSummary: { total: 1, playable: 1, blocked: 0 },
    storyStarts: [{ id: `start:${key}`, name: 'Opening', playable: true, unavailableCodes: [], unavailableReasons: [] }],
    premadeCharacters: [],
    characterArchetypes: []
  });
  const missingHash = createWorld('missing-hash', 'Missing Hash');
  const missingVersion = createWorld('missing-version', 'Missing Version');
  await page.route(url => url.pathname === '/library/worlds', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, worlds: [missingHash, missingVersion], trash: [] })
  }));
  await page.route(url => url.pathname === '/library/worlds/missing-hash/setup', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, world: { ...missingHash, sourceHash: '' } })
  }));
  await page.route(url => url.pathname === '/library/worlds/missing-version/setup', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, world: { ...missingVersion, worldVersion: '' } })
  }));

  await page.goto('/index.html?e2e=f14a-validation');
  await page.locator('#enterGame').click();
  await expect(page.locator('[data-new-game-world="missing-hash"]')).toHaveClass(/is-unavailable/);
  await expect(page.locator('#newGameWorldSummary')).toContainText(/World package source hash is missing|世界包缺少来源哈希/);
  await expect(page.locator('#continueWorldSelection')).toBeDisabled();

  await page.locator('[data-new-game-world="missing-version"]').click();
  await expect(page.locator('[data-new-game-world="missing-version"]')).toHaveClass(/is-unavailable/);
  await expect(page.locator('#newGameWorldSummary')).toContainText(/World package version is missing|世界包缺少版本信息/);
  await expect(page.locator('#continueWorldSelection')).toBeDisabled();
});

test('new game keeps a blocked default opening visible and requires an explicit playable selection', async ({ page }) => {
  const world = {
    key: 'partial-world', id: 'partial-world', title: '部分开场世界', worldVersion: '1.0.0', sourceHash: 'partial-hash', sourceLanguage: 'zh-CN', language: 'zh-CN', description: '一个开场可用，一个开场缺少地点。',
    manifest: { entryPoints: { defaultStoryStartId: 'story-start:blocked' } }, kinds: [],
    storyStartSummary: { total: 2, playable: 1, blocked: 1 },
    storyStarts: [
      { id: 'story-start:blocked', name: '随机归客', playable: false, unavailableCodes: ['START-002'], unavailableReasons: ['No resolvable Location candidates.'] },
      { id: 'story-start:valid', name: '最后归客', playable: true, unavailableCodes: [], unavailableReasons: [] },
    ],
    premadeCharacters: [{ id: 'actor:traveler', name: '归客', description: '一名旅人。', traits: [] }], characterArchetypes: [],
  };
  await page.route(url => url.pathname === '/library/worlds', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, worlds: [world], trash: [] }) }));
  await page.route(url => url.pathname === '/library/worlds/partial-world/setup', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, world }) }));
  await page.goto('/index.html?e2e=partial-story-starts');
  await page.locator('#enterGame').click();
  await expect(page.locator('#newGameWorldSummary')).toContainText('1 / 2');
  await expect(page.locator('#continueWorldSelection')).toBeEnabled();
  await page.locator('#continueWorldSelection').click();
  await page.locator('#continueLanguageSelection').click();
  await expect(page.locator('[data-preparation-tab="story"]')).toHaveAttribute('aria-selected', 'true');
  const storyList = page.locator('#storyStartList');
  const blockedOption = storyList.locator('[data-story-start="story-start:blocked"]');
  await expect(blockedOption).toBeEnabled();
  await expect(blockedOption).not.toContainText('缺少起始地点');
  await expect(page.locator('#storyStartDetail')).toContainText('请选择故事开场');
  await blockedOption.click();
  await expect(blockedOption).toHaveClass(/unavailable/);
  await expect(page.locator('#storyStartDetail')).toContainText('缺少起始地点');
  await openJourneyReview(page);
  await expect(page.locator('#startAdventure')).toBeDisabled();
  await page.locator('.journey-edit-character').click();
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-premade-character]').click();
  await openJourneyReview(page);
  await expect(page.locator('#startAdventure')).toBeDisabled();
  await page.locator('#journeyReviewNotice').click();
  await page.locator('#backToLanguageSelection').click();
  await page.locator('#continueLanguageSelection').click();
  await expect(blockedOption).toHaveAttribute('aria-selected', 'true');
  await openJourneyReview(page);
  await expect(page.locator('#startAdventure')).toBeDisabled();
  await page.locator('#journeyReviewNotice').click();
  await page.locator('[data-story-start="story-start:valid"]').click();
  await page.locator('[data-preparation-tab="character"]').click();
  await openJourneyReview(page);
  await expect(page.locator('#startAdventure')).toBeEnabled();
});

test('premade start preserves role, character progression, and skill progression', async ({ page }) => {
  await routeOpeningWorld(page, {
    premadeCharacter: {
      id: 'actor:warden',
      name: 'Warden',
      gender: 'female',
      description: 'A watchful warden.',
      archetypeName: 'Ranger',
      progression: { level: 1, xp: 0, nextLevelXp: 1000 },
      skills: [{ id: 'skill:tracking', name: 'Tracking', level: 1, xp: 0, nextLevelXp: 100, modifier: 5 }],
      items: [],
      equipment: []
    }
  });
  await startPremadeOpening(page);
  await finishPresentation(page);
  const player = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).player, sessionStorageKey);
  expect(player).toMatchObject({ archetypeName: 'Ranger', progression: { level: 1, xp: 0, nextLevelXp: 1000 } });
  expect(player.skills[0]).toMatchObject({ name: 'Tracking', level: 1, xp: 0, nextLevelXp: 100 });
});

test('future new Session initializes from local rule defaults', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('text-adventure-simulator.preferences.v1', JSON.stringify({
    experienceFocusDefault: 'combat', gameIntensityDefault: 'harsh', readingUnitsOffsetDefault: 4, contentRatingDefault: 'teen'
  })));
  await routeOpeningWorld(page, { worldId: 'local-defaults-world' });
  await startPremadeOpening(page);
  await finishPresentation(page);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.settings).toMatchObject({ experienceFocus: 'combat', gameIntensity: 'harsh', readingUnitsOffset: 4, contentRating: 'teen' });
});

test('main-menu display settings persist the future subtitle default without a Session', async ({ page }) => {
  const preferencesKey = 'text-adventure-simulator.preferences.v1';
  await page.addInitScript(({ key }) => localStorage.setItem(key, JSON.stringify({ subtitleLanguageDefault: '' })), { key: preferencesKey });
  await page.goto('/index.html?e2e=subtitle-default');
  await page.locator('#openMenuSettings').click();
  await page.locator('#settingsTabDisplay').click();

  const display = page.locator('#settingsPageDisplay');
  await expect(display).toBeVisible();
  await expect(display.locator('select#subtitleLanguageSetting')).toHaveCount(0);
  await expect(display.locator('[data-subtitle-language]')).toHaveCount(2);
  await expect(page.locator('#bilingualSubtitlesSetting')).not.toBeDisabled();
  await expect(page.locator('#subtitleSettingsScope')).toHaveText('用作新游戏的默认字幕设置');

  await page.locator('#bilingualSubtitlesSetting').check();
  await page.locator('[data-subtitle-language="en"]').click();
  await expect.poll(async () => await page.evaluate(key => JSON.parse(localStorage.getItem(key)).subtitleLanguageDefault, preferencesKey)).toBe('en');
  expect(await page.evaluate(key => localStorage.getItem(key), sessionStorageKey)).toBeNull();

  await page.locator('[data-close-settings]').last().click();
  await page.locator('#openMenuSettings').click();
  await page.locator('#settingsTabDisplay').click();
  await expect(page.locator('#bilingualSubtitlesSetting')).toBeChecked();
  await expect(page.locator('[data-subtitle-language="en"]')).toHaveClass(/active/);
  await expect(page.locator('#subtitleSettingsScope')).toHaveText('用作新游戏的默认字幕设置');
});

test('new-game language page inherits subtitles, reconciles primary collisions, and seeds the Session', async ({ page }) => {
  const preferencesKey = 'text-adventure-simulator.preferences.v1';
  const localizationRequests = [];
  await page.addInitScript(({ key }) => localStorage.setItem(key, JSON.stringify({ subtitleLanguageDefault: 'en' })), { key: preferencesKey });
  await routeOpeningWorld(page, { worldId: 'subtitle-setup-world', sourceLanguage: 'en' });
  await page.route(url => url.pathname === '/localize-world', route => {
    localizationRequests.push(route.request().postDataJSON());
    return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'unexpected localization request' }) });
  });
  await page.goto('/index.html?e2e=subtitle-setup');
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await expect(page.locator('[data-main-menu-page="language-select"]')).toBeVisible();
  await expect(page.locator('#newGameBilingualSubtitles')).toBeChecked();
  await expect(page.locator('[data-new-game-subtitle-language="en"]')).toHaveClass(/active/);
  await expect(page.locator('[data-new-game-subtitle-language]')).toHaveCount(2);

  await page.locator('[data-narrative-language="en"]').click();
  await expect(page.locator('[data-new-game-subtitle-language="zh-CN"]')).toHaveClass(/active/);
  await expect(page.locator('[data-new-game-subtitle-language="en"]')).not.toHaveClass(/active/);
  await page.locator('[data-narrative-language="zh-CN"]').click();
  await expect(page.locator('[data-new-game-subtitle-language="en"]')).toHaveClass(/active/);
  await expect(page.locator('#newGameBilingualSubtitles')).toBeChecked();

  await page.locator('#continueLanguageSelection').click();
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-premade-character]').first().click();
  await page.locator('#startWithPremade').click();
  await openJourneyReview(page);
  await page.locator('#startAdventure').click();
  await finishPresentation(page);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  const preferences = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), preferencesKey);
  expect(stored.settings).toMatchObject({ narrativeLanguage: 'en', subtitleLanguage: 'zh-CN', primaryDisplayLanguage: 'zh-CN', bilingualSubtitles: true });
  expect(preferences.subtitleLanguageDefault).toBe('en');
  expect(localizationRequests).toHaveLength(0);
});

test('new-game subtitle override stays temporary when primary language changes', async ({ page }) => {
  const preferencesKey = 'text-adventure-simulator.preferences.v1';
  await page.addInitScript(({ key }) => localStorage.setItem(key, JSON.stringify({ subtitleLanguageDefault: 'en' })), { key: preferencesKey });
  await routeOpeningWorld(page, { worldId: 'subtitle-override-world', sourceLanguage: 'en' });
  await page.goto('/index.html?e2e=subtitle-override');
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('[data-narrative-language="en"]').click();
  await expect(page.locator('#newGameBilingualSubtitles')).toBeChecked();
  await expect(page.locator('[data-new-game-subtitle-language="zh-CN"]')).toHaveClass(/active/);
  await page.locator('#continueLanguageSelection').click();
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-premade-character]').first().click();
  await page.locator('#startWithPremade').click();
  await openJourneyReview(page);
  await page.locator('#startAdventure').click();
  await finishPresentation(page);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  const preferences = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), preferencesKey);
  expect(stored.settings).toMatchObject({ narrativeLanguage: 'en', subtitleLanguage: 'zh-CN' });
  expect(preferences.subtitleLanguageDefault).toBe('en');
});

test('character selection keeps card copy visible and supports clear, repeat-click, and Escape cancellation', async ({ page }) => {
  const premadeCharacters = Array.from({ length: 6 }, (_, index) => ({ id: `actor:${index}`, name: index === 5 ? '一位名字很长但不会撑坏卡片的旅行者' : `角色 ${index + 1}`, description: '预设角色简介', gender: '旅行者' }));
  const world = { key: 'visual-world', id: 'visual-world', title: '选人页视觉世界', worldVersion: '1.0.0', sourceHash: 'visual-hash', sourceLanguage: 'zh-CN', language: 'zh-CN', description: '用于桌面尺寸验收。', manifest: { entryPoints: { defaultStoryStartId: 'start:visual' } }, kinds: [], storyStartSummary: { total: 1, playable: 1, blocked: 0 }, storyStarts: [{ id: 'start:visual', name: '启程', description: '短开场', playable: true, unavailableCodes: [], unavailableReasons: [] }], premadeCharacters, characterArchetypes: [] };
  await page.route(url => url.pathname === '/library/worlds', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, worlds: [world], trash: [] }) }));
  await page.route(url => url.pathname === '/library/worlds/visual-world/setup', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, world }) }));
  await page.goto('/index.html?e2e=character-selection');
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('#continueLanguageSelection').click();
  await page.locator('[data-preparation-tab="character"]').click();
  await page.setViewportSize({ width: 1600, height: 900 });
  await expect(page.locator('[data-preparation-tab="character"]')).toHaveAttribute('aria-selected', 'true');
  const layout = page.locator('.preparation-character-layout');
  const choice = page.locator('.preparation-character-layout > .new-game-choice-pane');
  const detail = page.locator('#premadeCharacterDetail');
  await expect(detail).toBeHidden();
  const assertAllNamesVisible = async () => {
    const names = page.locator('.premade-character-name');
    const genders = page.locator('.premade-character-gender');
    await expect(names).toHaveCount(premadeCharacters.length + 1);
    await expect(genders).toHaveCount(premadeCharacters.length + 1);
    for (let index = 0; index < premadeCharacters.length + 1; index += 1) {
      const name = names.nth(index);
      const gender = genders.nth(index);
      await expect(name).toBeVisible();
      await expect(gender).toBeVisible();
      const nameBox = await name.boundingBox();
      const genderBox = await gender.boundingBox();
      expect(nameBox.width).toBeGreaterThan(0);
      expect(nameBox.height).toBeGreaterThan(0);
      expect(genderBox.width).toBeGreaterThan(0);
      expect(genderBox.height).toBeGreaterThan(0);
    }
    const cardHeights = await page.locator('[data-premade-character]').evaluateAll(cards => cards.map(card => ({
      clientHeight: card.clientHeight,
      scrollHeight: card.scrollHeight
    })));
    cardHeights.forEach(({ clientHeight, scrollHeight }) => expect(clientHeight + 1).toBeGreaterThanOrEqual(scrollHeight));
  };
  await assertAllNamesVisible();

  await page.locator('[data-premade-character]').first().click();
  await expect(layout).toHaveClass(/has-character-selection/);
  await expect(detail).toBeVisible();
  await assertAllNamesVisible();
  const selectedChoiceBox = await choice.boundingBox();
  const detailBox = await detail.boundingBox();
  expect(boxesOverlap(selectedChoiceBox, detailBox)).toBe(false);

  await page.getByRole('button', { name: '取消选择' }).click();
  await expect(layout).not.toHaveClass(/has-character-selection/);
  await expect(detail).toBeHidden();
  await expect(page.locator('[data-premade-character]').first()).toBeFocused();
  const layoutBox = await layout.boundingBox();
  const fullChoiceBox = await choice.boundingBox();
  const layoutHorizontalPadding = await layout.evaluate(node => {
    const style = getComputedStyle(node);
    return parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  });
  expect(fullChoiceBox.width).toBeGreaterThanOrEqual(layoutBox.width - layoutHorizontalPadding - 1);

  await page.locator('[data-premade-character]').first().click();
  await page.locator('[data-premade-character]').first().click();
  await expect(detail).toBeHidden();
  await expect(layout).not.toHaveClass(/has-character-selection/);

  await page.locator('[data-premade-character]').first().click();
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();
  await expect(layout).not.toHaveClass(/has-character-selection/);
  await expect(page.locator('[data-main-menu-page="character-select"]')).toHaveClass(/active/);
});

test('new game creates, saves, and reloads through the real Session v2 browser path', async ({ page, request }) => {
  const world = {
    key: 'world-v2', id: 'world-v2', title: 'Runtime v2', worldVersion: '1.0.0', sourceHash: 'hash-v2', sourceLanguage: 'en', mountable: true,
    manifest: { entryPoints: { defaultStoryStartId: 'start:v2' } }, kinds: [], premadeCharacters: [], characterArchetypes: [{ id: 'archetype:npc', name: 'NPC only' }],
    characterCreation: { enabled: true, categories: [{ id: 'class', name: 'Class', traitIds: ['trait:seeker'], maxSelections: 1 }], traits: [{ id: 'trait:seeker', name: 'Seeker' }], attributeSettings: { attributeNames: [], startingAttributeValue: 0 }, defaultSelection: { presetId: null, selectedTraitIds: [], attributeValues: {} } },
    storyStartSummary: { total: 1, playable: 1, blocked: 0 }, storyStarts: [{ id: 'start:v2', name: 'Arrival', description: 'A quiet arrival.', playable: true, unavailableCodes: [], unavailableReasons: [] }], worldMap: { regions: [], locations: [{ id: 'location:home', name: 'Village', region: '', visibility: 'known' }] }
  };
  const start = {
    id: 'start:v2', name: 'Arrival', description: 'A quiet arrival.', openingPrompt: 'Establish the player in the room.', beat: 'The player arrives.',
    startLocationId: 'location:home', startAreaId: 'area:home', requiredActorTemplateIds: [], forbiddenActorTemplateIds: [], openingCharacters: [], sceneCharacters: [],
    locations: [{ id: 'location:home', name: 'Village', areaId: 'area:home', areaName: 'Room', summary: 'A quiet room.', exits: [], areas: [{ id: 'area:home', name: 'Room', summary: 'A quiet room.', exits: [], sceneCharacters: [] }] }]
  };
  await page.route(url => url.pathname === '/library/worlds', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, worlds: [world], trash: [] }) }));
  await page.route(url => url.pathname === '/library/worlds/world-v2/setup', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, world }) }));
  await page.route(url => url.pathname === '/library/worlds/world-v2/validate', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, validation: { ok: true, mountable: true } }) }));
  await page.route(url => url.pathname === '/library/worlds/world-v2/start/start%3Av2' || url.pathname === '/library/worlds/world-v2/start/start:v2', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, start }) }));
  await page.route(url => url.pathname === '/library/worlds/world-v2', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, world: { ...world, storyStarts: [start] } }) }));
  await page.route(url => url.pathname === '/library/worlds/world-v2/character-preview', route => {
    const { identity, selection } = route.request().postDataJSON();
    return route.fulfill({ json: { ok: true, character: { id: 'created:rael', ...identity, traits: selection.selectedTraitIds.map(id => ({ id, name: 'Seeker' })), attributes: [], resources: [], skills: [], abilities: [], inventory: [], equipment: [], creation: selection }, validation: { valid: true, issues: [] }, optionStates: {} } });
  });
  await page.route(url => url.pathname === '/gm/turn', async route => {
    const payload = route.request().postDataJSON();
    const blockId = 'opening:v2';
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      ok: true, turnPlan: { id: payload.turnPlan.id }, renderedText: '玩家走进安静的房间。',
      draft: { blocks: [{ id: blockId, type: 'narration', characterActions: [], text: '玩家走进安静的房间。' }], sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }, evidence: Object.fromEntries(payload.turnPlan.requiredFacts.map(fact => [fact.id, [blockId]])) }
    }) });
  });
  await page.goto('/index.html?e2e=v2-cutover');
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('[data-narrative-language="en"]').click();
  await page.locator('#continueLanguageSelection').click();
  await openCharacterCreatorCard(page);
  await page.locator('[data-creator-field="name"]').fill('Rael');
  await page.locator('[data-character-editor-tab="category:class"]').click();
  await page.locator('[data-creator-trait="trait:seeker"]').check();
  await page.locator('#saveCharacterDraft').click();
  await expect(page.locator('[data-main-menu-page="character-select"]')).toBeVisible();
  await openJourneyReview(page);
  await page.locator('#startAdventure').click();
  await finishPresentation(page);
  await expect(page.locator('#storyFeed')).toContainText('玩家走进安静的房间。');
  await expect(page.locator('.location-settlement-record')).toHaveCount(1);
  await expect(page.locator('.location-settlement-record b')).toHaveText('开场位置已确认');
  await expect(page.locator('.location-settlement-record strong')).toHaveText('Village — Room');
  await expect(page.locator('.action-waiting')).toHaveText(/等待你的行动/);
  expect(await page.evaluate(() => {
    const settlement = document.querySelector('.turn-settlement');
    const waiting = document.querySelector('.action-waiting');
    return Boolean(settlement.compareDocumentPosition(waiting) & Node.DOCUMENT_POSITION_FOLLOWING);
  })).toBe(true);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.formatVersion).toBe(2);
  expect(stored.revision).toBe(1);
  expect(stored.narrative.records).toHaveLength(1);
  expect(stored.narrative.records[0].settlements).toHaveLength(1);
  expect(stored.narrative.records[0].settlements[0]).toEqual(expect.objectContaining({
    kind: 'location-confirmed',
    heading: '开场位置已确认',
    locationId: 'location:home',
    areaId: 'area:home'
  }));
  expect(stored.sessionId).toMatch(/^session-[a-z0-9-]+$/);
  expect(stored.sessionId).not.toContain(':');
  expect(stored.sessionId.length).toBeLessThanOrEqual(64);
  const saveResponsePromise = page.waitForResponse(response => (
    response.url().endsWith('/library/saves')
    && response.request().method() === 'POST'
  ));
  await page.locator('#quickSave').click();
  const saveResponse = await saveResponsePromise;
  expect(saveResponse.status()).toBe(201);
  expect((await saveResponse.json()).save.id).toBe(stored.sessionId);
  await expect(page.locator('#toastRegion')).not.toContainText('Session save ID must match its save directory ID');
  const saveList = await request.get('/library/saves').then(response => response.json());
  expect(saveList.saves.find(save => save.id === stored.sessionId)).toEqual(expect.objectContaining({
    id: stored.sessionId,
    directoryId: stored.sessionId
  }));
  const savedSnapshot = await request.get(`/library/saves/${encodeURIComponent(stored.sessionId)}`).then(response => response.json());
  expect(savedSnapshot.save.metadata.id).toBe(stored.sessionId);
  expect(savedSnapshot.save.state.sessionId).toBe(stored.sessionId);
  const visits = stored.canon.events.filter(event => event.kind === 'location-visit');
  expect(visits).toHaveLength(1);
  expect(visits[0]).toEqual(expect.objectContaining({
    turn: 0,
    visitType: 'start',
    firstVisit: true,
    historyIncomplete: false,
    source: 'story-start'
  }));
  const visibleSettlements = stored.narrative.records.flatMap(record => record.settlements || []);
  expect(JSON.stringify(visibleSettlements)).not.toMatch(/Set the opening scene|scene\.set|opId|reason/);
  expect(JSON.stringify(stored.transactions.auditRecords)).toMatch(/scene\.set/);
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).sessionId, sessionStorageKey)).toBe(stored.sessionId);
  await expect(page.locator('#storyFeed')).toContainText('玩家走进安静的房间。');
  await expect(page.locator('.location-settlement-record')).toHaveCount(1);
  await expect(page.locator('.location-settlement-record b')).toHaveText('开场位置已确认');
});

test('real Turn 0 opening accepts unanswered player dialogue without recovery controls', async ({ page }) => {
  await routeOpeningWorld(page, {
    worldId: 'opening-agency-repair-world',
    openingPrompt: 'E2E_OPENING_AGENCY_REPAIR_SUCCESS',
    openingCharacters: [{
      id: 'actor:guide',
      name: 'Guide',
      role: 'Gate guide',
      summary: 'Waits beside the gate.',
      hardFacts: [],
      capabilities: { canMove: true, canSpeak: true, canRespond: true }
    }]
  });
  await startPremadeOpening(page);
  await finishPresentation(page);

  await expect(page.locator('.turn-recovery-controls')).toHaveCount(0);
  await expect(page.locator('#storyFeed')).toContainText('Where am I?');
  await expect(page.locator('.location-settlement-record')).toHaveCount(1);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  const diagnostics = stored.narrative.records[0].generationDiagnostics;
  expect(stored.revision).toBe(1);
  expect(stored.narrative.records).toHaveLength(1);
  expect(diagnostics.repairTriggered).toBe(false);
  expect(diagnostics.fallbackUsed).toBe(false);
  expect(diagnostics.attempts).toHaveLength(1);
  expect(diagnostics.attempts.map(attempt => attempt.validationErrorCode)).toEqual([
    null
  ]);
  expect(diagnostics.warningCodes).toEqual(expect.arrayContaining([
    'opening-player-dialogue-unanswered',
    'required-actor-evidence-missing',
    'opening-length-deviation',
    'opening-readable-units-deviation'
  ]));
  expect(diagnostics.errorCodes).toEqual([]);

  const saveResponsePromise = page.waitForResponse(response => (
    response.url().endsWith('/library/saves')
    && response.request().method() === 'POST'
  ));
  await page.locator('#quickSave').click();
  expect((await saveResponsePromise).status()).toBe(201);

  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#storyFeed')).toContainText('Where am I?');
  await expect(page.locator('.location-settlement-record')).toHaveCount(1);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).narrative.records.length, sessionStorageKey)).toBe(1);
});

test('real Turn 0 opening falls back after one bounded regeneration failure without recovery controls', async ({ page }) => {
  await routeOpeningWorld(page, {
    worldId: 'opening-agency-fallback-world',
    openingPrompt: 'E2E_OPENING_AGENCY_REPAIR_FAILURE',
    openingCharacters: [{
      id: 'actor:guide',
      name: 'Guide',
      role: 'Gate guide',
      summary: 'Waits beside the gate.',
      hardFacts: [],
      capabilities: { canMove: true, canSpeak: true, canRespond: true }
    }]
  });
  await startPremadeOpening(page);
  await finishPresentation(page);

  await expect(page.locator('.turn-recovery-controls')).toHaveCount(0);
  await expect(page.locator('#storyFeed')).toContainText('Starter arrives at');
  await expect(page.locator('.location-settlement-record')).toHaveCount(1);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  const diagnostics = stored.narrative.records[0].generationDiagnostics;
  expect(stored.revision).toBe(1);
  expect(stored.narrative.records).toHaveLength(1);
  expect(diagnostics.repairTriggered).toBe(false);
  expect(diagnostics.fallbackUsed).toBe(true);
  expect(diagnostics.attempts).toHaveLength(2);
  expect(diagnostics.attempts.map(attempt => attempt.validationErrorCode)).toEqual([
    'narrative-text-missing',
    'narrative-text-missing'
  ]);
  expect(diagnostics.errorCodes).toEqual(expect.arrayContaining([
    'narrative-text-missing',
    'fallback-used'
  ]));

  const saveResponsePromise = page.waitForResponse(response => (
    response.url().endsWith('/library/saves')
    && response.request().method() === 'POST'
  ));
  await page.locator('#quickSave').click();
  expect((await saveResponsePromise).status()).toBe(201);

  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#storyFeed')).toContainText('Starter arrives at');
  await expect(page.locator('.location-settlement-record')).toHaveCount(1);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).narrative.records.length, sessionStorageKey)).toBe(1);
});

test('Turn 0 save failure rolls back its opening settlement and retry restores it once', async ({ page }) => {
  let narratorRequests = 0;
  await page.addInitScript(key => {
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(storageKey, storageValue) {
      if (window.__e2eFailOpeningSave && storageKey === key) {
        throw new DOMException('Fixture opening storage failure', 'QuotaExceededError');
      }
      return originalSetItem.call(this, storageKey, storageValue);
    };
  }, sessionStorageKey);
  await routeOpeningWorld(page, {
    worldId: 'opening-save-failure-world',
    onGmTurn: async route => {
      narratorRequests += 1;
      const request = route.request().postDataJSON();
      const blockId = 'opening:save-failure';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          turnPlan: { id: request.turnPlan.id },
          renderedText: 'Rain marks the beginning.',
          draft: {
            blocks: [{ id: blockId, type: 'narration', characterActions: [], text: 'Rain marks the beginning.' }],
            sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
            evidence: Object.fromEntries(request.turnPlan.requiredFacts.map(fact => [fact.id, [blockId]]))
          }
        })
      });
    }
  });
  await startPremadeOpening(page, {
    beforeStart: target => target.evaluate(() => { window.__e2eFailOpeningSave = true; })
  });
  await finishPresentation(page);
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  await expect(page.locator('.turn-settlement')).toHaveCount(0);
  await expect(page.locator('.action-waiting')).toHaveCount(0);
  expect(await page.evaluate(key => {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw).narrative.records.length : 0;
  }, sessionStorageKey)).toBe(0);

  await page.evaluate(() => { window.__e2eFailOpeningSave = false; });
  await page.locator('.turn-recovery-controls button').first().click();
  await finishPresentation(page);
  expect(narratorRequests).toBe(1);
  await expect(page.locator('.location-settlement-record')).toHaveCount(1);
  await expect(page.locator('.location-settlement-record b')).toHaveText('开场位置已确认');
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.narrative.records).toHaveLength(1);
  expect(stored.narrative.records[0].settlements).toHaveLength(1);
  const openingEvents = stored.canon.events.filter(event => event.kind === 'major-event' && event.subtype === 'adventure-start');
  expect(openingEvents).toHaveLength(1);
  expect(openingEvents[0].narrativeRecordIds).toEqual([stored.narrative.records[0].id]);
  expect(openingEvents[0].details).not.toBe(stored.narrative.records[0].text);

  const reloadMetadata = browserSessionMetadata(stored);
  await page.route('**/library/saves', route => route.request().method() === 'GET'
    ? route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, saves: [{ id: reloadMetadata.sessionId, title: reloadMetadata.playerName, worldId: reloadMetadata.worldId, currentTurn: reloadMetadata.currentTurn, updatedAt: reloadMetadata.updatedAt, status: 'ready' }], trash: [] })
      })
    : route.fallback());
  await page.route(url => url.pathname === `/library/saves/${encodeURIComponent(reloadMetadata.sessionId)}`, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, save: { metadata: { id: reloadMetadata.sessionId, updatedAt: reloadMetadata.updatedAt }, state: stored } })
  }));
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('.location-settlement-record')).toHaveCount(1);
  await expect(page.locator('.location-settlement-record b')).toHaveText('开场位置已确认');
  const reloadedOpening = await page.evaluate(key => {
    const current = JSON.parse(localStorage.getItem(key));
    const event = current.canon.events.find(entry => entry.kind === 'major-event' && entry.subtype === 'adventure-start');
    return { eventCount: current.canon.events.filter(entry => entry.kind === 'major-event' && entry.subtype === 'adventure-start').length, recordId: current.narrative.records[0].id, linkedId: event?.narrativeRecordIds?.[0] };
  }, sessionStorageKey);
  expect(reloadedOpening).toEqual({ eventCount: 1, recordId: stored.narrative.records[0].id, linkedId: stored.narrative.records[0].id });
});

test('new preset session equips only stable references and preserves duplicate or null explicit slots', async ({ page }) => {
  const premadeCharacter = {
    id: 'actor:equipped',
    name: 'Equipped Starter',
    gender: 'female',
    description: 'Carries a deliberately unusual loadout.',
    items: [
      { id: 'item:blade', itemTemplateId: 'item:blade', name: 'Shared Name', quantity: 1, equipped: true, slotId: 'custom:hand' },
      { id: 'item:shield', itemTemplateId: 'item:shield', name: 'Shield', quantity: 1, equipped: true, slotId: 'custom:hand' },
      { id: 'item:ring', itemTemplateId: 'item:ring', name: 'Ring', quantity: 1, equipped: true }
    ],
    equipment: [
      { itemTemplateId: 'item:blade', slotId: 'custom:hand' },
      { entityId: 'item:shield', slotId: 'custom:hand' },
      { id: 'item:ring' },
      { name: 'Shared Name', slot: 'guessed-slot' }
    ]
  };
  await routeOpeningWorld(page, {
    worldId: 'equipment-world',
    premadeCharacter,
    onGmTurn: async route => {
      const request = route.request().postDataJSON();
      const blockId = 'opening:equipment';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          turnPlan: { id: request.turnPlan.id },
          renderedText: 'Rain taps the window.',
          draft: {
            blocks: [{ id: blockId, type: 'narration', characterActions: [], text: 'Rain taps the window.' }],
            sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
            evidence: Object.fromEntries(request.turnPlan.requiredFacts.map(fact => [fact.id, [blockId]]))
          }
        })
      });
    }
  });
  await startPremadeOpening(page);
  await finishPresentation(page);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.player.equipment).toHaveLength(3);
  expect(stored.player.equipment.map(entry => entry.slotId)).toEqual(['custom:hand', 'custom:hand', null]);
  expect(new Set(stored.player.equipment.map(entry => entry.stackId)).size).toBe(3);
  expect(stored.player.equipment.every(entry => stored.player.inventory.some(stack => stack.stackId === entry.stackId))).toBe(true);
  expect(stored.migration.warnings).toEqual(expect.arrayContaining([
    expect.objectContaining({ code: 'initial-equipment-unresolved', reference: null })
  ]));
  expect(stored.player.equipment.some(entry => entry.slotId === 'guessed-slot')).toBe(false);
});

test('Chinese Turn 0 recovery stays localized with English narrative and Retry reuses one transaction', async ({ page }) => {
  const requests = [];
  let assessmentCalls = 0;
  let releaseRetry;
  const retryGate = new Promise(resolve => { releaseRetry = resolve; });
  await page.route(url => url.pathname === '/gm/action-assessment', route => {
    assessmentCalls += 1;
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
  });
  await routeOpeningWorld(page, {
    worldId: 'retry-world',
    onGmTurn: async route => {
      const request = route.request().postDataJSON();
      requests.push(structuredClone(request.turnPlan));
      if (requests.length === 1) {
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: false,
            error: 'The narrative draft still failed structural validation.',
            detail: 'The narrative draft still failed structural validation after one repair attempt.',
            code: 'narrative-structure-invalid'
          })
        });
        return;
      }
      await retryGate;
      const blockId = 'opening:retry';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          turnPlan: { id: request.turnPlan.id },
          renderedText: 'Rain taps the window.',
          draft: {
            blocks: [{ id: blockId, type: 'narration', characterActions: [], text: 'Rain taps the window.' }],
            sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
            evidence: Object.fromEntries(request.turnPlan.requiredFacts.map(fact => [fact.id, [blockId]]))
          }
        })
      });
    }
  });
  await startPremadeOpening(page);
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('#turnStatus')).toContainText('本回合需要处理');
  await expect(page.locator('#toastRegion')).toContainText('回合验证失败');
  await expect(page.locator('#storyFeed')).toContainText('第 00 回合');
  await expect(page.locator('.turn-recovery-controls')).toContainText('叙事结构校验失败');
  await expect(page.locator('.turn-recovery-controls button').first()).toHaveText('重试开场');
  await expect(page.locator('.turn-recovery-controls button').nth(1)).toHaveText('放弃开场');
  await expect(page.locator('#actionInput')).toBeDisabled();

  const pendingStored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  const reloadMetadata = browserSessionMetadata(pendingStored);
  await page.route('**/library/saves', route => route.request().method() === 'GET'
    ? route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, saves: [{ id: reloadMetadata.sessionId, title: reloadMetadata.playerName, worldId: reloadMetadata.worldId, currentTurn: reloadMetadata.currentTurn, updatedAt: reloadMetadata.updatedAt, status: 'ready' }], trash: [] })
      })
    : route.fallback());
  await page.route(url => url.pathname === `/library/saves/${encodeURIComponent(reloadMetadata.sessionId)}`, route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, save: { metadata: { id: reloadMetadata.sessionId, updatedAt: reloadMetadata.updatedAt }, state: pendingStored } })
  }));
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  await expect(page.locator('.turn-recovery-controls button').first()).toHaveText('重试开场');
  await page.locator('.turn-recovery-controls button').first().click();
  await expect.poll(() => requests.length).toBe(2);
  await expect(page.locator('.turn-recovery-controls button').first()).toBeDisabled();
  await expect(page.locator('.turn-recovery-controls button').nth(1)).toBeDisabled();
  expect(requests[1]).toEqual(requests[0]);
  releaseRetry();
  await finishPresentation(page);
  expect(assessmentCalls).toBe(0);
  await expect(page.locator('.turn-check-result')).toHaveCount(0);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.revision).toBe(1);
  expect(stored.narrative.records).toHaveLength(1);
  expect(stored.transactions.lastTransactionId).toBe(requests[0].id);
});

test('English Turn 0 failure controls use English and abandoning returns to unstarted character selection', async ({ page }) => {
  let requests = 0;
  await routeOpeningWorld(page, {
    worldId: 'abandon-world',
    onGmTurn: async route => {
      requests += 1;
      await route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: false,
          error: 'The narrative draft still failed structural validation.',
          detail: 'The narrative draft still failed structural validation after one repair attempt.',
          code: 'narrative-structure-invalid'
        })
      });
    }
  });
  await startPremadeOpening(page, { uiLanguage: 'en' });
  await expect(page.locator('#turnStatus')).toContainText('This turn needs attention');
  await expect(page.locator('#toastRegion')).toContainText('Turn validation failed');
  await expect(page.locator('.turn-recovery-controls')).toContainText('one repair attempt');
  await expect(page.locator('.turn-recovery-controls button').first()).toHaveText('Retry opening');
  await expect(page.locator('.turn-recovery-controls button').nth(1)).toHaveText('Abandon opening');
  await page.locator('.turn-recovery-controls button').nth(1).click();
  expect(requests).toBe(1);
  await expect(page.locator('[data-main-menu-page="character-select"]')).toBeVisible();
  await expect(page.locator('#appShell')).toBeHidden();
  await expect(page.locator('#premadeCharacterDetail')).toBeVisible();
  await expect(page.locator('#storyFeed')).not.toContainText('Rain taps the window.');
  expect(await page.evaluate(key => localStorage.getItem(key), sessionStorageKey)).toBeNull();
});

test('A03/A04/A11 project the compiled opening, Chinese narrative, and offered quest', async ({ page }, testInfo) => {
  const session = createBrowserSession({ runtimeV2: true });
  session.quests[0].data = { ...(session.quests[0].data || {}), questSource: '暗影审判', questStatement: '在导师监督下解决一宗暗影审判案件，证明自己具备受印者的资格。' };
  await enterSession(page, { session, keepQuestOffer: true });
  await expect(page.getByRole('button', { name: '巴克' })).toBeVisible();
  await expect(page.locator('#storyFeed')).toContainText('信使在木码头失踪了');
  await expect(page.locator('#storyFeed')).not.toContainText('Long ago, in the world of LARION');
  await expect(page.locator('#storyFeed')).not.toContainText('““');

  await expect(page.locator('#questOfferLayer')).toHaveCount(0);
  await page.locator('[data-panel="journalPanel"]').click();
  const available = page.locator('#journalContent .quest-presentation-card').filter({ hasText: '失踪的信使' });
  await expect(available).toBeVisible();
  await expect(available).toContainText(/新任务|待决定|Available/i);
  await expect(available).not.toContainText('migration');
  await expect(available).toContainText('暗影审判');
  await expect(available).toContainText('在导师监督下解决一宗暗影审判案件');
  await expect(available.locator('.quest-card-objective-marker')).toBeVisible();
  await expect(available.getByRole('button')).toHaveCount(3);
  const verticalOrder = await available.evaluate(card => ['.quest-card-status', 'h3', '.quest-card-source:not([hidden])', '.quest-card-objective']
    .map(selector => card.querySelector(selector))
    .filter(Boolean)
    .map(element => element.getBoundingClientRect().top));
  expect(verticalOrder.every((top, index) => index === 0 || top > verticalOrder[index - 1])).toBe(true);
  await attachVisualEvidence(page, testInfo, 'offered-quest-journal');
});

test('offered quest accepts through the browser command path', async ({ page }, testInfo) => {
  const session = createBrowserSession({ runtimeV2: true });
  session.quests[0].mainObjective = '找到失踪的信使并把他安全带回';
  session.quests[0].steps = [{ id: 'step:missing-messenger', title: '前往木码头', status: 'locked' }];
  session.narrative.records[0].settlements = [{
    kind: 'quest', heading: '新任务', text: '巴克请求帮助。',
    quest: { ...session.quests[0] }
  }];
  await enterSession(page, { session, keepQuestOffer: true });
  const settlement = page.locator('#storyFeed .quest-presentation-card.is-settlement').filter({ hasText: '失踪的信使' });
  await expect(settlement).toContainText('待决定');
  await expect(settlement.getByRole('button', { name: '接受' })).toBeVisible();
  await page.locator('[data-panel="journalPanel"]').click();
  const offered = page.locator('#journalContent .quest-presentation-card').filter({ hasText: '失踪的信使' });
  await offered.getByRole('button', { name: /^接受$/ }).click();
  await expect(offered).toContainText('进行中');
  await expect(offered.locator('.quest-card-objective-marker')).toHaveCount(2);
  expect(await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    const quest = session.quests.find(entry => entry.templateId === 'quest:missing-messenger');
    return { status: quest.status, currentStepId: quest.currentStepId };
  }, sessionStorageKey)).toEqual({ status: 'active', currentStepId: 'step:missing-messenger' });
  await expect(offered.getByRole('button', { name: '放弃' })).toBeVisible();
  await expect(offered.getByRole('button', { name: '清除激活' })).toBeVisible();
  await expect(settlement).toHaveClass(/is-compact-settlement/);
  await expect(settlement.locator('.quest-card-status')).toHaveText('任务已接受');
  await expect(settlement.locator('h3')).toHaveText('失踪的信使');
  await expect(settlement.locator(':scope > :not(header)')).toHaveCount(0);
  await expect(settlement.getByRole('button')).toHaveCount(0);
  await offered.getByRole('button', { name: '清除激活' }).click();
  await expect(offered.getByRole('button', { name: '设为激活' })).toBeVisible();
  await expect(page.locator('#openActiveQuest')).toHaveAttribute('data-state', 'empty');
  await offered.getByRole('button', { name: '设为激活' }).click();
  await expect(offered.getByRole('button', { name: '清除激活' })).toBeVisible();
  await attachVisualEvidence(page, testInfo, 'active-quest-journal');
});

test('completed objective dims independently while its active quest and later objective remain active', async ({ page }) => {
  const session = createBrowserSession({ objectiveStatus: 'active', runtimeV2: true });
  session.quests[0].status = 'active';
  session.quests[0].tracked = true;
  session.quests[0].mainObjective = '完成受监督的入门案件';
  session.quests[0].currentStepId = 'step:report';
  session.quests[0].steps = [
    { id: 'step:travel', title: '前往哈兰的住处', status: 'completed' },
    { id: 'step:report', title: '向导师汇报调查结果', status: 'active' }
  ];
  await enterSession(page, { session, keepQuestOffer: true });
  await page.locator('[data-panel="journalPanel"]').click();
  const quest = page.locator('#journalContent .quest-presentation-card.status-active').filter({ hasText: '失踪的信使' });
  await expect(quest.locator('.quest-card-objective-list strong')).toHaveCount(3);
  await expect(quest.locator('.quest-card-objective-list strong.status-completed .quest-card-objective-text')).toHaveText('前往哈兰的住处');
  await expect(quest.locator('.quest-card-objective-list strong.status-completed .quest-card-objective-text')).toHaveCSS('text-decoration-line', 'line-through');
  await expect(quest.locator('.quest-card-objective-list strong.status-active')).toHaveCount(2);
  await expect(quest.getByRole('button', { name: '清除激活' })).toBeVisible();
});

test('active zero-step authored quest separates its completion condition from the overall objective', async ({ page }) => {
  const session = createBrowserSession({ objectiveStatus: 'active', runtimeV2: true });
  session.quests[0].status = 'active';
  session.quests[0].tracked = true;
  session.quests[0].mainObjective = '完成一宗受监督的入门案件并获得结合仪式授权';
  session.quests[0].steps = [];
  session.quests[0].data = {
    completionCondition: { type: 'story', query: '在导师监督下彻底解决获指派的暗影审判案件。' }
  };
  delete session.quests[0].currentStepId;
  await enterSession(page, { session, keepQuestOffer: true });
  await page.locator('[data-panel="journalPanel"]').click();
  const quest = page.locator('#journalContent .quest-presentation-card.status-active').filter({ hasText: '失踪的信使' });
  await expect(quest.locator('.quest-card-objective-list strong')).toHaveCount(1);
  await expect(quest.locator('.quest-card-objective-list')).not.toContainText('在导师监督下彻底解决获指派的暗影审判案件');
  await expect(quest.locator('.quest-card-objective-list')).toContainText('完成一宗受监督的入门案件并获得结合仪式授权');
  await expect(quest.getByRole('button', { name: '放弃' })).toBeVisible();
  await expect(quest.getByRole('button', { name: '清除激活' })).toBeVisible();
  const alignment = await quest.locator('.quest-card-objective-list strong').first().evaluate(row => {
    const marker = row.querySelector('.quest-card-objective-marker').getBoundingClientRect();
    const textNode = row.querySelector('.quest-card-objective-text').firstChild;
    const range = document.createRange();
    range.selectNodeContents(textNode);
    const firstLine = range.getClientRects()[0];
    return Math.abs((marker.top + marker.height / 2) - (firstLine.top + firstLine.height / 2));
  });
  expect(alignment).toBeLessThanOrEqual(1.5);
  const shortcutLayout = await page.locator('#openActiveQuest').evaluate(element => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const dock = element.closest('.action-dock').getBoundingClientRect();
    return { backgroundColor: style.backgroundColor, backgroundImage: style.backgroundImage, boxShadow: style.boxShadow, leftInset: rect.left - dock.left };
  });
  expect(shortcutLayout).toMatchObject({ backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', boxShadow: 'none' });
  expect(shortcutLayout.leftInset).toBeGreaterThanOrEqual(8);
});

test('historical quest settlement follows live state and never resurrects offer actions', async ({ page }, testInfo) => {
  const session = createBrowserSession({ objectiveStatus: 'active', runtimeV2: true });
  session.quests[0].status = 'active';
  session.quests[0].mainObjective = '前往木码头寻找线索';
  session.narrative.records[0].settlements = [{
    kind: 'quest', heading: '新任务', text: '巴克请求帮助。',
    quest: { ...session.quests[0], status: 'offered', mainObjective: '前往木码头寻找线索' }
  }];
  await enterSession(page, { session, keepQuestOffer: true });
  const settlement = page.locator('#storyFeed .quest-presentation-card.is-settlement').filter({ hasText: '失踪的信使' });
  await expect(settlement).toHaveClass(/is-compact-settlement/);
  await expect(settlement).toHaveCSS('border-radius', '8px');
  await expect(settlement).toHaveCSS('background-image', /linear-gradient/);
  await expect(settlement.locator('.quest-card-status')).toHaveText('任务已接受');
  await expect(settlement.locator('h3')).toHaveText('失踪的信使');
  await expect(settlement.locator(':scope > :not(header)')).toHaveCount(0);
  await expect(settlement.getByRole('button')).toHaveCount(0);
  await page.locator('[data-panel="journalPanel"]').click();
  const journal = page.locator('#journalContent .quest-presentation-card.is-journal').filter({ hasText: '失踪的信使' });
  await expect(journal).toContainText('前往木码头寻找线索');
  await expect(journal).toContainText('进行中');
  await page.locator('#journalPanel .close-panel').click();
  await attachVisualEvidence(page, testInfo, 'active-quest-historical-settlement');
});

test('untracked quest uses accepted styling and the objective shortcut sits flat in the dock', async ({ page }) => {
  const session = createBrowserSession({ objectiveStatus: 'active', runtimeV2: true });
  session.quests[0].status = 'active';
  session.quests[0].tracked = false;
  await enterSession(page, { session, keepQuestOffer: true });
  await page.locator('[data-panel="journalPanel"]').click();
  const quest = page.locator('#journalContent .quest-presentation-card.is-untracked').filter({ hasText: '失踪的信使' });
  await expect(quest.locator('.quest-card-status')).toHaveText('已接受');
  await expect(quest.locator('.quest-card-objective-marker').first()).toHaveCSS('animation-name', 'none');
  await expect(quest.getByRole('button', { name: '设为激活' })).toBeVisible();

  const shortcut = page.locator('#openActiveQuest');
  await expect(shortcut).toHaveAttribute('data-state', 'empty');
  await expect(shortcut).toHaveCSS('box-shadow', 'none');
});

test('completed journal quest dims and strikes its objective', async ({ page }, testInfo) => {
  const session = createBrowserSession({ runtimeV2: true });
  session.quests[0].status = 'completed';
  session.quests[0].mainObjective = '前往木码头寻找线索';
  await enterSession(page, { session, keepQuestOffer: true });
  await page.locator('[data-panel="journalPanel"]').click();
  const completed = page.locator('#journalContent .quest-presentation-card.status-completed').filter({ hasText: '失踪的信使' });
  await expect(completed.locator('.quest-card-objective')).toHaveCSS('opacity', '0.62');
  await expect(completed.locator('.quest-card-objective-text')).toHaveCSS('text-decoration-line', 'line-through');
  await expect(completed.getByRole('button')).toHaveCount(0);
  await attachVisualEvidence(page, testInfo, 'completed-quest-journal');
});

test('ordinary ActorInstance portrait resolves from world art catalog', async ({ page }, testInfo) => {
  const session = createBrowserSession({ runtimeV2: true });
  const actor = session.actorInstances[0];
  const longLine = 'A long spoken passage keeps the portrait at the top of its rail. '.repeat(12);
  const shortLine = 'A short spoken passage keeps the full portrait.';
  session.narrative.records[0].blocks = [
    { id: 'portrait-dialogue', type: 'dialogue', speakerId: actor.instanceId,
      speakerInstanceId: actor.instanceId, text: longLine },
    { id: 'short-portrait-dialogue', type: 'dialogue', speakerId: actor.instanceId,
      speakerInstanceId: actor.instanceId, text: shortLine },
    { id: 'placeholder-dialogue', type: 'dialogue', speakerId: session.player.instanceId || session.player.id,
      text: 'An unillustrated speaker needs the same long rail. '.repeat(12) }
  ];
  await page.route('**/bark-portrait.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="240"><rect width="160" height="240" fill="#8b4d32"/></svg>'
  }));
  await enterSession(page, {
    session,
    worldPresentation: { art: { characters: [{ id: actor.templateId, url: 'https://assets.example.test/bark-portrait.svg', focus: '42% 24%' }] } }
  });
  const card = page.locator('.scene-npc-card').filter({ hasText: '巴克' });
  await expect(card).toHaveClass(/has-portrait/);
  await expect(card).toHaveCSS('--portrait-focus', '42% 24%');
  const historyDialogue = page.locator('.speech-cue').filter({ hasText: longLine });
  const historyPortrait = historyDialogue.locator('.mini-avatar');
  await expect(historyPortrait).toHaveClass(/is-loaded/);
  await expect(historyPortrait).not.toHaveClass(/portrait-placeholder/);
  await expect(historyPortrait).toHaveCSS('--portrait-focus', '42% 24%');
  await expect.poll(() => card.evaluate(node => node.style.getPropertyValue('--character-color'))).toMatch(/^rgb\(/);
  const sampledColor = await card.evaluate(node => node.style.getPropertyValue('--character-color'));
  await expect(historyDialogue).toHaveCSS('--character-color', sampledColor);
  await expect(historyDialogue).toHaveCSS('--character-text-color',
    await card.evaluate(node => getComputedStyle(node).getPropertyValue('--character-text-color').trim()));
  const portraitSize = await historyPortrait.evaluate(node => ({
    rail: node.getBoundingClientRect().height,
    image: node.querySelector('img[data-portrait-image]').getBoundingClientRect().height,
    mask: getComputedStyle(node.querySelector('img[data-portrait-image]')).maskImage,
    background: getComputedStyle(node).backgroundColor
  }));
  const shortPortrait = page.locator('.speech-cue').filter({ hasText: shortLine }).locator('.mini-avatar');
  await expect(shortPortrait).toHaveClass(/is-loaded/);
  const shortSize = await shortPortrait.evaluate(node => ({
    rail: node.getBoundingClientRect().height,
    image: node.querySelector('img[data-portrait-image]').getBoundingClientRect().height
  }));
  expect(portraitSize.rail).toBeGreaterThan(160);
  expect(portraitSize.image).toBe(160);
  expect(shortSize.rail).toBeGreaterThanOrEqual(160);
  expect(shortSize.image).toBe(portraitSize.image);
  expect(portraitSize.mask).toContain('148px');
  expect(portraitSize.background).toBe('rgb(11, 11, 13)');
  const placeholder = page.locator('.speech-cue').filter({ hasText: 'An unillustrated speaker' }).locator('.mini-avatar');
  await expect(placeholder).toHaveClass(/portrait-placeholder/);
  const silhouette = await placeholder.evaluate(node => {
    const head = getComputedStyle(node, '::before');
    const shoulders = getComputedStyle(node, '::after');
    return { rail: node.getBoundingClientRect().height,
      headBottom: parseFloat(head.top) + parseFloat(head.width), shoulderTop: parseFloat(shoulders.top) };
  });
  expect(silhouette.rail).toBeGreaterThan(160);
  expect(silhouette.shoulderTop).toBeLessThan(65);
  expect(silhouette.shoulderTop - silhouette.headBottom).toBeLessThan(3);
  await attachVisualEvidence(page, testInfo, 'ordinary-npc-world-portrait');
});

test('A01 exposes potion and health state through the real item and character panels', async ({ page }) => {
  await enterSession(page);
  await page.getByRole('button', { name: '物品' }).click();
  await expect(page.locator('#quickSheet')).toBeVisible();
  await expect(page.locator('#quickSheet')).toContainText('治疗药水');
  await expect(page.locator('#quickSheet')).toContainText('2');
  await page.getByRole('button', { name: '关闭' }).click();

  await page.getByRole('button', { name: '莱尔' }).click();
  await expect(page.locator('#characterPanel')).toContainText(/10\s*\/\s*20/);
});

test('A05 travels through the map and keeps every visible area projection aligned', async ({ page }) => {
  await enterSession(page, { runtimeV2: true });
  const locationStopCount = await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return (session.canon?.events || []).filter(event => event.kind === 'location-visit').length;
  }, sessionStorageKey);
  await page.locator('[data-panel="mapPanel"]').click();
  await expect(page.locator('#mapDetail .map-detail-open')).toBeVisible();
  await expect(page.locator('#mapCanvas .session-local-node.current')).toContainText('炉边屋');
  const pier = page.locator('.session-local-node[data-location="area:pier"]');
  await pier.locator('i').click();
  await expect(pier).toHaveClass(/selected/);
  await expect(page.locator('#mapSelectionCard h3')).toHaveText('木码头');
  await page.locator('#mapSelectionCard .map-travel-button').click();
  await page.locator('[data-map-confirm]').click();
  await finishPresentation(page);
  await expect(page.locator('#sceneName')).toHaveText('港镇 — 木码头');
  await expect(page.locator('#sceneTime')).toHaveText('第 1 回合');
  await expect(page.locator('.session-local-node.current')).toContainText('木码头');
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  expect(await page.evaluate(({ key, priorStops }) => {
    const session = JSON.parse(localStorage.getItem(key));
    return {
      locationId: session.locationState.currentLocationId,
      areaId: session.locationState.currentAreaId,
      stops: (session.canon?.events || []).filter(event => event.kind === 'location-visit').length,
      priorStops
    };
  }, { key: sessionStorageKey, priorStops: locationStopCount })).toEqual({
    locationId: 'location:harbor',
    areaId: 'area:pier',
    stops: locationStopCount,
    priorStops: locationStopCount
  });
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#sceneName')).toHaveText('港镇 — 木码头');
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  await page.locator('[data-panel="mapPanel"]').click();
  await expect(page.locator('.session-local-node.current')).toContainText('木码头');
});

test('invalid narrative regenerates then commits one safe fallback without duplicate StateOps', async ({ page }) => {
  await enterSession(page, { runtimeV2: true });
  const before = await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return {
      revision: session.revision,
      recordCount: session.narrative.records.length,
      auditCount: session.transactions.auditRecords.length
    };
  }, sessionStorageKey);
  await page.locator('#actionInput').fill('触发无效叙事');
  await page.locator('#actionInput').press('Enter');
  await finishPresentation(page);
  await expect(page.locator('.turn-recovery-controls')).toHaveCount(0);
  await expect(page.locator('#actionInput')).toBeEnabled();
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  expect(await page.evaluate(({ key, beforeState }) => {
    const session = JSON.parse(localStorage.getItem(key));
    const audit = session.transactions.auditRecords.at(-1);
    const diagnostics = session.narrative.records.at(-1).generationDiagnostics;
    return {
      turn: Math.max(...session.narrative.records.map(record => Number(record.turn) || 0)),
      revisionDelta: session.revision - beforeState.revision,
      recordDelta: session.narrative.records.length - beforeState.recordCount,
      auditDelta: session.transactions.auditRecords.length - beforeState.auditCount,
      generationOk: diagnostics.narrativeGenerationOk,
      repairTriggered: diagnostics.repairTriggered,
      fallbackUsed: diagnostics.fallbackUsed,
      attempts: diagnostics.attempts.length,
      validationCodes: diagnostics.attempts.map(attempt => attempt.validationErrorCode),
      auditHasDiagnostics: Object.hasOwn(audit, 'narrativeGenerationOk')
    };
  }, { key: sessionStorageKey, beforeState: before })).toEqual({
    turn: 1,
    revisionDelta: 1,
    recordDelta: 1,
    auditDelta: 1,
    generationOk: false,
    repairTriggered: false,
    fallbackUsed: true,
    attempts: 2,
    validationCodes: ['narrative-text-missing', 'narrative-text-missing'],
    auditHasDiagnostics: false
  });
});

test('malformed Narrator JSON remains recoverable and leaves persisted turn unchanged', async ({ page }) => {
  await page.route('**/gm/turn', route => route.fulfill({
    status: 200, contentType: 'application/json', body: '{malformed-json'
  }));
  await enterSession(page);
  await page.locator('#actionInput').fill('检查门锁');
  await page.locator('#sendAction').click();
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).turn, sessionStorageKey)).toBe(0);
});

test('A08 recovers a presented turn after deterministic storage failure', async ({ page }) => {
  let assessmentRequests = 0;
  let narratorRequests = 0;
  await page.route(url => url.pathname === '/gm/action-assessment', async route => {
    assessmentRequests += 1;
    await route.continue();
  });
  await page.route(url => url.pathname === '/gm/turn', async route => {
    narratorRequests += 1;
    await route.continue();
  });
  await enterSession(page, { runtimeV2: true, localCheck: true });
  const beforeRecords = await page.evaluate(
    key => {
      const records = JSON.parse(localStorage.getItem(key)).narrative.records;
      return {
        recordCount: records.length,
        diagnosticCount: records.filter(record => record.generationDiagnostics).length
      };
    },
    sessionStorageKey
  );
  await page.evaluate(() => { window.__e2eFailSessionSave = true; });
  await page.locator('#actionInput').fill('仔细检查窗边的刻痕');
  await page.locator('#sendAction').click();
  await finishPresentation(page);
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  await expect(page.locator('#actionInput')).toBeDisabled();
  await expect(page.locator('.turn-check-result')).toHaveCount(1);
  expect(await page.evaluate(() => {
    const recovery = JSON.parse(sessionStorage.getItem('text-adventure-turn-recovery-v1'));
    return {
      pipelineVersion: recovery.pipelineVersion,
      actorBindings: recovery.resolution.narratorActorBindings.actorIdsByRef,
      blockedRefs: recovery.resolution.narratorActorBindings.blockedRefs
    };
  })).toEqual(expect.objectContaining({
    pipelineVersion: 'v2',
    actorBindings: expect.any(Array),
    blockedRefs: expect.any(Array)
  }));
  expect(assessmentRequests).toBe(1);
  expect(narratorRequests).toBe(1);
  expect(await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return {
      recordCount: session.narrative.records.length,
      diagnosticCount: session.narrative.records.filter(record => record.generationDiagnostics).length
    };
  }, sessionStorageKey)).toEqual({
    recordCount: beforeRecords.recordCount,
    diagnosticCount: beforeRecords.diagnosticCount
  });

  const pendingOrder = await page.locator('#storyFeed > *').evaluateAll(nodes => nodes.map(node => node.className));
  const checkIndex = pendingOrder.indexOf('turn-check-reveal');
  const narrativeIndex = pendingOrder.findIndex((value, index) => index > checkIndex && ['narration', 'speech-cue', 'event-card'].includes(value));
  expect(pendingOrder.indexOf('player-action')).toBeLessThan(checkIndex);
  expect(checkIndex).toBeGreaterThan(-1);
  expect(checkIndex).toBeLessThan(narrativeIndex);

  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#turnStatus')).toContainText('可以行动');
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  await expect(page.locator('.turn-check-result')).toHaveCount(1);
  expect(assessmentRequests).toBe(1);
  expect(narratorRequests).toBe(1);
  expect(await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    const records = session.narrative.records;
    return {
      recordCount: records.length,
      finalDiagnostics: Boolean(records.at(-1).generationDiagnostics),
      diagnosticCount: records.filter(record => record.generationDiagnostics).length
    };
  }, sessionStorageKey)).toEqual({
    recordCount: beforeRecords.recordCount + 1,
    finalDiagnostics: true,
    diagnosticCount: beforeRecords.diagnosticCount + 1
  });
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  await expect(page.locator('.turn-check-result')).toHaveCount(1);
  expect(await page.evaluate(key => {
    const records = JSON.parse(localStorage.getItem(key)).narrative.records;
    return {
      recordCount: records.length,
      diagnosticCount: records.filter(record => record.generationDiagnostics).length
    };
  }, sessionStorageKey)).toEqual({
    recordCount: beforeRecords.recordCount + 1,
    diagnosticCount: beforeRecords.diagnosticCount + 1
  });
});

test('F13 V2 narrative recovery reloads one fixed check and reuses the actor-bound resolution', async ({ page }) => {
  let assessmentRequests = 0;
  let narratorRequests = 0;
  let failNarrator = true;
  await page.route(url => url.pathname === '/gm/action-assessment', async route => {
    assessmentRequests += 1;
    await route.continue();
  });
  await page.route(url => url.pathname === '/gm/turn', async route => {
    narratorRequests += 1;
    if (failNarrator) {
      failNarrator = false;
      return route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, error: 'Narrator unavailable.', code: 'narrative-request-failed' })
      });
    }
    return route.continue();
  });
  await enterSession(page, { runtimeV2: true, localCheck: true });
  const beforeRecordCount = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).narrative.records.length, sessionStorageKey);
  await page.locator('#actionInput').fill('仔细检查窗边的刻痕');
  await page.locator('#sendAction').click();
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  const pending = await page.evaluate(() => {
    const recovery = JSON.parse(sessionStorage.getItem('text-adventure-turn-recovery-v1'));
    return {
      pipelineVersion: recovery.pipelineVersion,
      transactionId: recovery.transactionId,
      checks: recovery.resolution.resolution.checks,
      actorBindings: recovery.resolution.narratorActorBindings.actorIdsByRef,
      blockedRefs: recovery.resolution.narratorActorBindings.blockedRefs,
      staged: recovery.staged
    };
  });
  expect(pending.pipelineVersion).toBe('v2');
  expect(pending.checks).toHaveLength(1);
  expect(pending.actorBindings).toEqual(expect.any(Array));
  expect(pending.blockedRefs).toEqual(expect.any(Array));
  expect(pending.staged).toBeNull();
  expect(assessmentRequests).toBe(1);
  expect(narratorRequests).toBe(1);

  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  await page.locator('.turn-recovery-controls button').first().click();
  await finishPresentation(page);
  await expect(page.locator('.turn-recovery-controls')).toHaveCount(0);
  await expect(page.locator('.turn-check-result')).toHaveCount(1);
  expect(assessmentRequests).toBe(1);
  expect(narratorRequests).toBe(2);
  const committed = await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    const record = session.narrative.records.at(-1);
    const audit = session.transactions.auditRecords.at(-1);
    return {
      transactionId: session.transactions.lastTransactionId,
      checks: record.checkResults,
      auditChecks: audit.checks,
      revision: session.revision,
      recordCount: session.narrative.records.length
    };
  }, sessionStorageKey);
  expect(committed.transactionId).toBe(pending.transactionId);
  expect(committed.auditChecks).toEqual(pending.checks);
  expect(committed.checks).toHaveLength(1);
  expect(committed.checks[0]).toEqual(expect.objectContaining({
    roll: pending.checks[0].roll,
    total: pending.checks[0].total,
    outcome: pending.checks[0].outcome
  }));
  expect(committed.revision).toBe(1);
  expect(committed.recordCount).toBe(beforeRecordCount + 1);
});

test('F13 App recovery wrapper rolls back uncommitted presentation on save failure and abandon', async ({ page }) => {
  let narratorRequests = 0;
  let failNarrator = true;
  await page.route(url => url.pathname === '/gm/turn', async route => {
    narratorRequests += 1;
    if (failNarrator) {
      failNarrator = false;
      return route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, error: 'Narrator unavailable.', code: 'narrative-request-failed' })
      });
    }
    return route.continue();
  });
  await enterSession(page, { runtimeV2: true, localCheck: true });
  const before = await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return {
      revision: session.revision,
      turn: session.turn,
      recordCount: session.narrative.records.length,
      storyText: document.querySelector('#storyFeed')?.innerText || '',
      actionCount: document.querySelectorAll('#storyFeed .player-action').length,
      checkCount: document.querySelectorAll('#storyFeed .turn-check-result').length
    };
  }, sessionStorageKey);
  await page.locator('#actionInput').fill('仔细检查窗边的刻痕');
  await page.locator('#sendAction').click();
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();

  await page.evaluate(() => { window.__e2eFailSessionSave = true; });
  await page.locator('.turn-recovery-controls button').first().click();
  await finishPresentation(page);
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('.turn-check-result')).toHaveCount(1);
  await expect(page.locator('#storyFeed')).toContainText('仔细检查窗边的刻痕');
  await expect(page.locator('#storyFeed')).toContainText('莱尔完成行动：仔细检查窗边的刻痕。');
  expect(narratorRequests).toBe(2);
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('text-adventure-turn-recovery-v1')).status)).toBe('recoverable-save-error');

  const pending = await page.evaluate(() => ({
    actions: document.querySelectorAll('#storyFeed .player-action').length,
    checks: document.querySelectorAll('#storyFeed .turn-check-result').length,
    narratives: [...document.querySelectorAll('#storyFeed .narration')].filter(node => node.textContent.includes('仔细检查窗边的刻痕')).length
  }));
  expect(pending.actions).toBe(before.actionCount + 1);
  expect(pending.checks).toBe(before.checkCount + 1);
  expect(pending.narratives).toBe(1);

  await page.locator('.turn-recovery-controls button').last().click();
  await expect(page.locator('.turn-recovery-controls')).toHaveCount(0);
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'idle');
  await expect(page.locator('#actionInput')).toBeEnabled();
  const after = await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return {
      revision: session.revision,
      turn: session.turn,
      recordCount: session.narrative.records.length,
      storyText: document.querySelector('#storyFeed')?.innerText || '',
      actions: document.querySelectorAll('#storyFeed .player-action').length,
      checks: document.querySelectorAll('#storyFeed .turn-check-result').length,
      narratives: [...document.querySelectorAll('#storyFeed .narration')].filter(node => node.textContent.includes('仔细检查窗边的刻痕')).length,
      recovery: sessionStorage.getItem('text-adventure-turn-recovery-v1')
    };
  }, sessionStorageKey);
  expect(after.revision).toBe(before.revision);
  expect(after.turn).toBe(before.turn);
  expect(after.recordCount).toBe(before.recordCount);
  expect(after.storyText).toContain(before.storyText.trim().split('\n').find(value => value.trim().length > 3)?.trim() || '');
  expect(after.actions).toBe(before.actionCount);
  expect(after.checks).toBe(before.checkCount);
  expect(after.narratives).toBe(0);
  expect(after.recovery).toBeNull();
});

test('F13 malformed or incompatible recovery remains until explicit discard', async ({ page }) => {
  await enterSession(page, { runtimeV2: true });
  const before = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  const sessionId = before.id || before.sessionId;
  const cases = [
    { raw: '{malformed-json', code: 'recovery-format-invalid' },
    { raw: JSON.stringify({ contractVersion: 999, sessionId, transactionId: 'tx:bad-contract', status: 'awaiting-narrative-retry' }), code: 'recovery-contract-version-unsupported' },
    { raw: JSON.stringify({
      contractVersion: 1,
      recoveryContractVersion: 2,
      pipelineVersion: 'legacy',
      sessionId,
      transactionId: 'tx:pipeline-mismatch',
      status: 'awaiting-narrative-retry',
      resolution: { id: 'tx:pipeline-mismatch' }
    }), code: 'recovery-pipeline-mismatch' },
    { raw: JSON.stringify({
      contractVersion: 1,
      recoveryContractVersion: 2,
      pipelineVersion: 'v2',
      sessionId,
      transactionId: 'tx:status-unsupported',
      status: 'future-status',
      resolution: { id: 'tx:status-unsupported' }
    }), code: 'recovery-status-unsupported' },
    { raw: JSON.stringify({
      contractVersion: 1,
      recoveryContractVersion: 2,
      pipelineVersion: 'v2',
      sessionId,
      transactionId: 'tx:transaction-mismatch',
      status: 'awaiting-narrative-retry',
      resolution: {
        id: 'tx:other',
        narratorActorBindings: { actorIdsByRef: [], blockedRefs: [] }
      }
    }), code: 'recovery-transaction-mismatch' },
    { raw: JSON.stringify({
      contractVersion: 1,
      recoveryContractVersion: 2,
      pipelineVersion: 'v2',
      sessionId,
      transactionId: 'tx:missing-bindings',
      status: 'awaiting-narrative-retry',
      baseRevision: before.revision,
      narrativeAttempts: 1,
      resolution: { id: 'tx:missing-bindings' },
      staged: null
    }), code: 'recovery-v2-actor-bindings-missing' }
  ];
  for (const entry of cases) {
    await page.evaluate(({ key, raw }) => sessionStorage.setItem(key, raw), { key: 'text-adventure-turn-recovery-v1', raw: entry.raw });
    await page.reload();
    await page.getByRole('button', { name: /继续当前会话/ }).click();
    await expect(page.locator('.turn-recovery-controls')).toBeVisible();
    await expect(page.locator('.turn-recovery-controls')).toHaveAttribute('data-recovery-mode', 'unusable');
    await expect(page.locator('.turn-recovery-controls')).toHaveAttribute('data-recovery-error-code', entry.code);
    await expect(page.locator('#turnStatusDetail')).not.toContainText('会话状态已经变化');
    expect(await page.evaluate(() => sessionStorage.getItem('text-adventure-turn-recovery-v1'))).toBe(entry.raw);
    const unchanged = await page.evaluate(key => {
      const session = JSON.parse(localStorage.getItem(key));
      return { revision: session.revision, turn: session.turn, recordCount: session.narrative.records.length };
    }, sessionStorageKey);
    expect(unchanged).toEqual({ revision: before.revision, turn: before.turn, recordCount: before.narrative.records.length });
    await page.locator('.turn-recovery-controls button.recovery-discard').click();
    await expect(page.locator('.turn-recovery-controls')).toHaveCount(0);
    await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'idle');
    await expect(page.locator('#actionInput')).toBeEnabled();
    expect(await page.evaluate(() => sessionStorage.getItem('text-adventure-turn-recovery-v1'))).toBeNull();
  }
});

test('F13 V2 stale recovery is discarded without applying its candidate', async ({ page }) => {
  let narratorRequests = 0;
  await page.route(url => url.pathname === '/gm/turn', async route => {
    narratorRequests += 1;
    await route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, error: 'Narrator unavailable.', code: 'narrative-request-failed' })
    });
  });
  await enterSession(page, { runtimeV2: true });
  const before = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  await page.locator('#actionInput').fill('检查门锁');
  await page.locator('#sendAction').click();
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    session.revision += 1;
    session.updatedAt = '2099-01-01T00:00:00.000Z';
    localStorage.setItem(key, JSON.stringify(session));
  }, sessionStorageKey);

  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#toastRegion')).toContainText('会话状态已经变化');
  expect(await page.evaluate(() => sessionStorage.getItem('text-adventure-turn-recovery-v1'))).toBeNull();
  expect(narratorRequests).toBe(1);
  expect(await page.evaluate(key => {
    const session = JSON.parse(localStorage.getItem(key));
    return { revision: session.revision, updatedAt: session.updatedAt, recordCount: session.narrative.records.length };
  }, sessionStorageKey)).toEqual({
    revision: before.revision + 1,
    updatedAt: '2099-01-01T00:00:00.000Z',
    recordCount: before.narrative.records.length
  });
});

test('A09 click and Enter in the same deterministic event turn create one submit and one turn', async ({ page, request }) => {
  await enterSession(page, { runtimeV2: true });
  const beforeUsage = await request.get('/usage').then(response => response.json());
  await page.locator('#actionInput').fill('使用治疗药水');
  await page.evaluate(() => {
    document.querySelector('#sendAction').click();
    document.querySelector('#actionInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    document.querySelector('#sendAction').click();
  });
  await finishPresentation(page);
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  await expect(page.locator('#storyFeed')).not.toContainText('第 02 回合');
  const usage = await request.get('/usage').then(response => response.json());
  expect(usage.requests - beforeUsage.requests).toBe(2);
});

test('Session v2 deterministic item action calls agency and Narrator without Action Assessment', async ({ page, request }) => {
  await enterSession(page, { runtimeV2: true });
  await page.evaluate(() => {
    window.__turnPhases = [];
    document.addEventListener('tas:turn-phase', event => {
      if (window.__turnPhases.at(-1) !== event.detail.phase) window.__turnPhases.push(event.detail.phase);
    });
  });
  const beforeUsage = await request.get('/usage').then(response => response.json());
  await page.locator('#actionInput').fill('使用治疗药水');
  await page.locator('#sendAction').click();
  await finishPresentation(page);
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  const usage = await request.get('/usage').then(response => response.json());
  expect(usage.requests - beforeUsage.requests).toBe(2);
  const audit = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).transactions.auditRecords.at(-1), sessionStorageKey);
  expect(audit.actionAssessment).toBeUndefined();
  expect(audit.actionAdjudication).toBeUndefined();
  const phases = await page.evaluate(() => window.__turnPhases);
  expect(phases).toContain('understanding');
  expect(phases).toContain('narrating');
  expect(phases).toContain('validating');
  expect(phases).toContain('persisting');
  expect(phases).toContain('adjudicating');
  await expect(page.locator('.turn-check-result')).toHaveCount(0);
});

test('Session v2 product path executes one authoritative seeded check and audits its transaction identity', async ({ page, request }) => {
  await enterSession(page, { runtimeV2: true, localCheck: true });
  await page.evaluate(() => {
    window.__turnPhases = [];
    document.addEventListener('tas:turn-phase', event => {
      if (window.__turnPhases.at(-1) !== event.detail.phase) window.__turnPhases.push(event.detail.phase);
    });
  });
  const beforeUsage = await request.get('/usage').then(response => response.json());
  await page.locator('#actionInput').fill('仔细检查窗边的刻痕');
  await page.locator('#sendAction').click();
  await finishPresentation(page);
  await expect(page.locator('#storyFeed')).toContainText('第 01 回合');
  const usage = await request.get('/usage').then(response => response.json());
  expect(usage.requests - beforeUsage.requests).toBe(3);
  const audit = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).transactions.auditRecords.at(-1), sessionStorageKey);
  expect(audit.actionAssessment.status).toBe('check-required');
  expect(audit.actionAdjudication.enteredCheck).toBe(true);
  expect(audit.actionAdjudication.transactionId).toBe(audit.transactionId);
  expect(audit.checks).toHaveLength(1);
  expect(audit.checks[0].seed).toBe(audit.transactionId);
  const phases = await page.evaluate(() => window.__turnPhases);
  expect(phases.indexOf('understanding')).toBeLessThan(phases.indexOf('adjudicating'));
  expect(phases.indexOf('adjudicating')).toBeLessThan(phases.indexOf('narrating'));
  await expect(page.locator('.turn-check-result')).toHaveCount(1);
  const storedCheck = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).narrative.records.at(-1).checkResults[0], sessionStorageKey);
  await expect(page.locator('.turn-check-result b')).toHaveText('检定');
  await expect(page.locator('.turn-check-formula')).toContainText(`掷骰 ${storedCheck.roll}`);
  await expect(page.locator('.turn-check-formula')).toContainText(`总值 ${storedCheck.total}`);
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('.turn-check-result')).toHaveCount(1);
});

test('Session v2 clarification is transient and bypasses Narrator and persistence', async ({ page }) => {
  const session = createBrowserSession({ runtimeV2: true });
  await enterSession(page, {
    session,
    resolverContext: { materiallyConsequentialTargetIds: [session.actorInstances[0].instanceId] }
  });
  await page.evaluate(() => {
    window.__turnPhases = [];
    document.addEventListener('tas:turn-phase', event => {
      if (window.__turnPhases.at(-1) !== event.detail.phase) window.__turnPhases.push(event.detail.phase);
    });
  });
  const before = await page.evaluate(key => localStorage.getItem(key), sessionStorageKey);
  const markerCount = await page.locator('.turn-marker').count();
  let narratorCalls = 0;
  await page.route(url => url.pathname === '/gm/action-assessment', async route => {
    const body = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        assessment: {
          status: 'clarification-required',
          consequenceFamily: 'attack',
          normalizedIntent: { action: 'attack', execution: 'execute', rawText: body.request.playerAction },
          targetRefs: [{ id: 'actor@1', kind: 'actor' }, { id: 'actor@2', kind: 'actor' }],
          requiredFacts: [],
          satisfiedFacts: [],
          missingFacts: [],
          authoritativeEvidence: [],
          allowedOutcomeScope: ['ask the player to choose one target'],
          forbiddenOutcomeClaims: ['attack result', 'damage', 'state change'],
          reason: 'More than one consequential target is possible.'
        },
        audit: {
          taskName: 'generateActionInfo',
          taskSource: 'framework-fallback',
          taskHash: 'fixture',
          transactionId: body.request.transactionId,
          assessmentStatus: 'clarification-required',
          enteredCheck: false,
          producedStateOps: false
        }
      })
    });
  });
  await page.route(url => url.pathname === '/gm/turn', async route => {
    narratorCalls += 1;
    await route.continue();
  });

  await page.locator('#actionInput').fill('攻击他');
  await page.locator('#sendAction').click();
  await expect(page.locator('.turn-clarification')).toContainText('你要攻击谁');
  await expect(page.locator('#actionInput')).toHaveValue('攻击他');
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'idle');
  expect(await page.locator('.turn-marker').count()).toBe(markerCount);
  expect(await page.evaluate(key => localStorage.getItem(key), sessionStorageKey)).toBe(before);
  expect(narratorCalls).toBe(0);
  const phases = await page.evaluate(() => window.__turnPhases);
  expect(phases).toContain('understanding');
  expect(phases).toContain('adjudicating');
  expect(phases).not.toContain('narrating');
  expect(phases).not.toContain('persisting');
  await expect(page.locator('.turn-check-result')).toHaveCount(0);
});

test('legacy 200 plus null ActionAssessment stops before Narrator, checks, and persistence', async ({ page }) => {
  const session = createBrowserSession({ runtimeV2: true });
  let assessmentCalls = 0;
  let narratorCalls = 0;
  await enterSession(page, {
    session,
    runtimeV2: true,
    resolverContext: { materiallyConsequentialTargetIds: [session.actorInstances[0].instanceId] }
  });
  await page.evaluate(() => {
    window.__turnPhases = [];
    document.addEventListener('tas:turn-phase', event => {
      if (window.__turnPhases.at(-1) !== event.detail.phase) window.__turnPhases.push(event.detail.phase);
    });
  });
  const before = await page.evaluate(key => localStorage.getItem(key), sessionStorageKey);
  const markerCount = await page.locator('.turn-marker').count();
  await page.route(url => url.pathname === '/gm/action-assessment', async route => {
    assessmentCalls += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, assessment: null, audit: { assessmentFallbackUsed: true, failureCode: 'action-assessment-schema-invalid' } })
    });
  });
  await page.route(url => url.pathname === '/gm/turn', async route => {
    narratorCalls += 1;
    await route.continue();
  });
  await page.locator('#actionInput').fill('攻击在场的人');
  await page.locator('#sendAction').click();
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('#turnStatusDetail')).toContainText(/本次行动尚未完成裁定|This action could not be adjudicated/);
  await expect(page.locator('#actionInput')).toHaveValue('攻击在场的人');
  await expect(page.locator('#retryTurnSurface')).toBeVisible();
  await expect.poll(() => assessmentCalls).toBe(1);
  expect(narratorCalls).toBe(0);
  expect(await page.locator('.turn-marker').count()).toBe(markerCount);
  expect(await page.evaluate(key => localStorage.getItem(key), sessionStorageKey)).toBe(before);
  const phases = await page.evaluate(() => window.__turnPhases);
  expect(phases).toContain('adjudicating');
  expect(phases).not.toContain('narrating');
  expect(phases).not.toContain('persisting');
  await expect(page.locator('.turn-check-result')).toHaveCount(0);
});

test('HTTP 422 ActionAssessment schema failure stops before Narrator, checks, and persistence', async ({ page }) => {
  const session = createBrowserSession({ runtimeV2: true });
  let assessmentCalls = 0;
  let narratorCalls = 0;
  await enterSession(page, {
    session,
    runtimeV2: true,
    resolverContext: { materiallyConsequentialTargetIds: [session.actorInstances[0].instanceId] }
  });
  await page.evaluate(() => {
    window.__turnPhases = [];
    document.addEventListener('tas:turn-phase', event => {
      if (window.__turnPhases.at(-1) !== event.detail.phase) window.__turnPhases.push(event.detail.phase);
    });
  });
  const before = await page.evaluate(key => localStorage.getItem(key), sessionStorageKey);
  const markerCount = await page.locator('.turn-marker').count();
  await page.route(url => url.pathname === '/gm/action-assessment', async route => {
    assessmentCalls += 1;
    await route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: false,
        code: 'action-assessment-schema-invalid',
        error: 'The ActionAssessment response did not pass schema validation.',
        audit: {
          assessmentStatus: 'schema-invalid',
          modelCallCompleted: true,
          failureCode: 'action-assessment-schema-invalid'
        },
        validationErrors: [{ instancePath: '/resolutionMode', message: 'must be equal to one of the allowed values' }]
      })
    });
  });
  await page.route(url => url.pathname === '/gm/turn', async route => {
    narratorCalls += 1;
    await route.continue();
  });
  await page.locator('#actionInput').fill('攻击在场的人');
  await page.locator('#sendAction').click();
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('#turnStatusDetail')).toContainText(/本次行动尚未完成裁定|This action could not be adjudicated/);
  await expect(page.locator('#actionInput')).toHaveValue('攻击在场的人');
  await expect(page.locator('#retryTurnSurface')).toBeVisible();
  await expect.poll(() => assessmentCalls).toBe(1);
  expect(narratorCalls).toBe(0);
  expect(await page.locator('.turn-marker').count()).toBe(markerCount);
  expect(await page.evaluate(key => localStorage.getItem(key), sessionStorageKey)).toBe(before);
  const phases = await page.evaluate(() => window.__turnPhases);
  expect(phases).toContain('adjudicating');
  expect(phases).not.toContain('narrating');
  expect(phases).not.toContain('persisting');
  await expect(page.locator('.turn-check-result')).toHaveCount(0);
});

test('persisted check outcomes use UI locale and precede applied settlements', async ({ page }) => {
  const session = createBrowserSession({ runtimeV2: true });
  session.settings.uiLanguage = 'zh-CN';
  session.narrative.records = [{
    id: 'record:older-checks',
    turn: 1,
    kind: 'turn',
    action: '较早判定',
    text: '较早的判定已经完成。',
    blocks: [{ id: 'block:older-checks', type: 'narration', text: '较早的判定已经完成。' }],
    checkResults: [{ id: 'check:older', label: 'Notice', roll: 10, modifier: 2, total: 12, dc: 10, outcome: 'success' }],
    settlements: [{ kind: 'location-confirmed', heading: '较早位置', locationId: 'location:harbor', areaId: 'area:hearth' }],
    createdAt: '2026-07-22T08:00:30Z'
  }, {
    id: 'record:checks',
    turn: 2,
    kind: 'turn',
    action: '测试判定',
    text: '所有判定已经完成。',
    blocks: [{ id: 'block:checks', type: 'narration', text: '所有判定已经完成。' }],
    checkResults: [
      { id: 'check:success', label: 'Athletics', roll: 14, modifier: 2, total: 16, dc: 12, outcome: 'success' },
      { id: 'check:critical-success', label: 'Athletics', roll: 20, modifier: 2, total: 22, dc: 12, outcome: 'critical-success' },
      { id: 'check:partial', label: 'Athletics', roll: 10, modifier: 2, total: 12, dc: 14, outcome: 'partial' },
      { id: 'check:failure', label: 'Athletics', roll: 8, modifier: 2, total: 10, dc: 14, outcome: 'failure' },
      { id: 'check:critical-failure', label: 'Athletics', roll: 1, modifier: 2, total: 3, dc: 14, outcome: 'critical-failure' }
    ],
    settlements: [{ kind: 'location-confirmed', heading: '当前位置', locationId: 'location:harbor', areaId: 'area:pier' }],
    createdAt: '2026-07-22T08:01:00Z'
  }];
  await enterSession(page, { session, runtimeV2: true });
  await expect(page.locator('.turn-check-result')).toHaveCount(6);
  await expect(page.locator('.turn-check-result strong')).toHaveText(['成功', '成功', '大成功', '部分成功', '失败', '大失败']);
  await expect(page.locator('.turn-check-result[data-outcome="failure"]')).not.toHaveAttribute('data-state', 'error');
  await expect(page.locator('.turn-settlement')).toHaveCount(2);
  await expect(page.locator('.turn-settlement').first()).not.toHaveClass(/is-open/);
  await expect(page.locator('.turn-settlement').last()).toHaveClass(/is-open/);
  await expect(page.locator('.turn-check-reveal')).toHaveCount(2);
  await expect(page.locator('.turn-check-reveal').first().locator('.turn-check-result')).toHaveCount(1);
  await expect(page.locator('.turn-check-reveal').last().locator('.turn-check-result')).toHaveCount(5);
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('.turn-settlement')).toHaveCount(2);
  await expect(page.locator('.turn-settlement').first()).not.toHaveClass(/is-open/);
  await expect(page.locator('.turn-settlement').last()).toHaveClass(/is-open/);
  await expect(page.locator('.turn-check-result')).toHaveCount(6);
});

test('generation can be cancelled without advancing the turn', async ({ page }) => {
  await enterSession(page);
  await page.locator('#actionInput').fill('触发延迟叙事');
  await page.locator('#sendAction').click();
  await expect(page.locator('#cancelTurn')).toBeVisible();
  await page.locator('#cancelTurn').click();
  await expect(page.locator('#actionInput')).toBeEnabled();
  await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'idle');
  await expect(page.locator('#storyFeed')).not.toContainText('第 01 回合');
});

test('settings modal manages focus, Escape, aria-live, and serious accessibility checks', async ({ page }) => {
  await enterSession(page);
  const deferQuest = page.getByRole('button', { name: /稍后决定/ });
  if (await deferQuest.count()) await deferQuest.click();
  await expect(page.locator('#turnStatus')).toHaveAttribute('aria-live', 'polite');
  const trigger = page.getByRole('button', { name: '设置' });
  await trigger.click();
  await expect(page.getByRole('dialog', { name: '游戏' })).toBeVisible();
  await expect(page.locator('#settingsTabGame')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.querySelector('#settingsPanel').contains(document.activeElement))).toBe(true);
  const modalResults = await new AxeBuilder({ page }).analyze();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: '游戏' })).toBeHidden();
  await expect(trigger).toBeFocused();

  const results = await new AxeBuilder({ page }).analyze();
  const serious = [...modalResults.violations, ...results.violations].filter(item => ['serious', 'critical'].includes(item.impact));
  expect(serious, serious.map(item => `${item.id}: ${item.help}`).join('\n')).toEqual([]);
});

test('bilingual subtitles commit in the UI, persist, render all narrative surfaces, and toggle without regeneration', async ({ page }) => {
  const session = createBrowserSession({ runtimeV2: true });
  session.settings.subtitleLanguage = '';
  const preferencesKey = 'text-adventure-simulator.preferences.v1';
  await page.addInitScript(({ key }) => localStorage.setItem(key, JSON.stringify({ subtitleLanguageDefault: 'zh-CN' })), { key: preferencesKey });
  const bark = session.actorInstances.find(actor => actor.templateId === 'npc:bark');
  const featureRecord = structuredClone(session.narrative.records[0]);
  featureRecord.id = 'record:subtitle-feature';
  featureRecord.turn = 1;
  featureRecord.action = 'Subtitle rendering fixture';
  featureRecord.primaryText = 'EQUAL_PRIMARY_ONE\n\nEQUAL_PRIMARY_TWO\n\nMISMATCH_PRIMARY_ONE\n\nMISMATCH_PRIMARY_TWO\n\nHISTORY_DIALOGUE_PRIMARY';
  featureRecord.text = featureRecord.primaryText;
  featureRecord.blocks = [
    {
      id: 'feature-equal', type: 'narration', characterActions: [],
      text: 'EQUAL_PRIMARY_ONE\n\nEQUAL_PRIMARY_TWO',
      subtitleText: 'EQUAL_SUBTITLE_ONE\n\nEQUAL_SUBTITLE_TWO'
    },
    {
      id: 'feature-mismatch', type: 'narration', characterActions: [],
      text: 'MISMATCH_PRIMARY_ONE\n\nMISMATCH_PRIMARY_TWO',
      subtitleText: 'MISMATCH_SUBTITLE_BLOCK'
    },
    {
      id: 'feature-dialogue', type: 'dialogue', speakerId: 'npc:bark', speakerInstanceId: bark.instanceId,
      delivery: '平静地', text: 'HISTORY_DIALOGUE_PRIMARY', subtitleText: 'HISTORY_DIALOGUE_SUBTITLE'
    }
  ];
  session.narrative.records.push(featureRecord);

  await enterSession(page, { session });
  await page.locator('#openSettings').click();
  await page.locator('#settingsTabDisplay').click();
  await expect(page.locator('#bilingualSubtitlesSetting')).not.toBeChecked();
  await page.locator('#bilingualSubtitlesSetting').check();
  await expect.poll(async () => await page.evaluate(key => JSON.parse(localStorage.getItem(key)).settings.subtitleLanguage, sessionStorageKey)).toBe('en');
  await expect.poll(async () => await page.evaluate(key => JSON.parse(localStorage.getItem(key)).subtitleLanguageDefault, preferencesKey)).toBe('zh-CN');
  await page.locator('[data-close-settings]').last().click();
  await expect(page.locator('#settingsLayer')).toBeHidden();

  await page.locator('#openSettings').click();
  await page.locator('#settingsTabDisplay').click();
  await expect(page.locator('#bilingualSubtitlesSetting')).toBeChecked();
  await expect(page.locator('[data-subtitle-language="en"]')).toHaveClass(/active/);
  await page.locator('[data-close-settings]').last().click();

  const saveResponse = page.waitForResponse(response => response.url().endsWith('/library/saves') && response.request().method() === 'POST');
  await page.locator('#quickSave').click();
  await saveResponse;
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect(page.locator('#mainMenu')).toBeHidden();
  await expect(page.locator('#turnStatus')).toContainText('可以行动');
  await page.locator('#openSettings').click();
  await page.locator('#settingsTabDisplay').click();
  await expect(page.locator('#bilingualSubtitlesSetting')).toBeChecked();
  await expect(page.locator('[data-subtitle-language="en"]')).toHaveClass(/active/);
  await page.locator('[data-close-settings]').last().click();

  const equalFirstNarration = page.locator('.narration').filter({ hasText: 'EQUAL_PRIMARY_ONE' });
  const equalSecondNarration = page.locator('.narration').filter({ hasText: 'EQUAL_PRIMARY_TWO' });
  await expect(equalFirstNarration).toHaveCount(1);
  await expect(equalSecondNarration).toHaveCount(1);
  await expect(equalFirstNarration.locator('.narrative-subtitle')).toHaveText('EQUAL_SUBTITLE_ONE');
  await expect(equalSecondNarration.locator('.narrative-subtitle')).toHaveText('EQUAL_SUBTITLE_TWO');
  const mismatchedNarration = page.locator('.narration').filter({ hasText: 'MISMATCH_PRIMARY_ONE' });
  await expect(mismatchedNarration).toHaveCount(1);
  await expect(mismatchedNarration).toContainText('MISMATCH_PRIMARY_TWO');
  await expect(mismatchedNarration.locator('.narrative-subtitle')).toHaveCount(1);
  await expect(mismatchedNarration.locator('.narrative-subtitle')).toHaveText('MISMATCH_SUBTITLE_BLOCK');
  const historyDialogue = page.locator('.speech-cue').filter({ hasText: 'HISTORY_DIALOGUE_PRIMARY' });
  await expect(historyDialogue).toHaveCount(1);
  await expect(historyDialogue.locator('.narrative-subtitle')).toHaveText('HISTORY_DIALOGUE_SUBTITLE');

  const narrativeRequests = [];
  await page.route(url => url.pathname === '/gm/turn', async route => {
    const payload = route.request().postDataJSON();
    narrativeRequests.push(payload);
    const brief = payload.turnPlan.narrativeBrief;
    const playerId = payload.turnPlan.scenePolicy.playerId;
    const speaker = brief.narratorActors.find(actor => actor.id !== playerId && actor.authority !== 'canonical-player') || brief.narratorActors[0];
    const blockId = 'active:subtitle-dialogue';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        turnPlan: { id: payload.turnPlan.id },
        renderedText: 'ACTIVE_DIALOGUE_PRIMARY',
        draft: {
          blocks: [{ id: blockId, type: 'dialogue', speakerId: speaker.id, delivery: 'calmly', text: 'ACTIVE_DIALOGUE_PRIMARY', subtitleText: 'ACTIVE_DIALOGUE_SUBTITLE' }],
          sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
          evidence: Object.fromEntries((payload.turnPlan.requiredFacts || []).map(fact => [fact.id, [blockId]]))
        },
        generation: { provider: 'fixture', model: 'fixture' }, usage: { total_tokens: 8 }
      })
    });
  });
  await page.locator('#actionInput').fill('“你好。”');
  await page.locator('#sendAction').click();
  await expect(page.locator('#dialogueLayer')).toBeVisible();
  await expect(page.locator('#dialogueText')).toHaveText('ACTIVE_DIALOGUE_PRIMARY');
  await expect(page.locator('#dialogueSubtitle')).toHaveText('ACTIVE_DIALOGUE_SUBTITLE');
  await page.locator('#dialogueNext').click({ force: true });
  await expect(page.locator('#dialogueLayer')).toBeHidden();
  await expect.poll(() => narrativeRequests.length).toBe(1);
  const storedAfterTurn = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(storedAfterTurn.narrative.records.at(-1).blocks.at(-1).subtitleText).toBe('ACTIVE_DIALOGUE_SUBTITLE');
  expect(storedAfterTurn.narrative.records.at(-1).text).not.toContain('ACTIVE_DIALOGUE_SUBTITLE');
  await expect(page.locator('#retryCommittedNarrative')).toBeVisible();
  await page.locator('#retryCommittedNarrative').click();
  await expect.poll(() => narrativeRequests.length).toBe(2);
  expect(narrativeRequests[1].turnPlan.narrativeBrief.languageContext.subtitleLanguage).toBe('en');
  await expect(page.locator('#retryCommittedNarrative')).toBeVisible();
  const storedAfterRetry = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(storedAfterRetry.turn).toBe(storedAfterTurn.turn);
  expect(storedAfterRetry.narrative.records.at(-1).text).toContain('ACTIVE_DIALOGUE_PRIMARY');
  expect(storedAfterRetry.narrative.records.at(-1).text).not.toContain('ACTIVE_DIALOGUE_SUBTITLE');
  expect(storedAfterRetry.narrative.records.at(-1).blocks.at(-1).subtitleText).toBe('ACTIVE_DIALOGUE_SUBTITLE');

  await page.locator('#openSettings').click();
  await page.locator('#settingsTabDisplay').click();
  await page.locator('#bilingualSubtitlesSetting').uncheck();
  await expect.poll(async () => await page.evaluate(key => JSON.parse(localStorage.getItem(key)).settings.subtitleLanguage, sessionStorageKey)).toBe('');
  await page.locator('[data-close-settings]').last().click();
  await expect(page.locator('body')).toHaveClass(/subtitles-disabled/);
  await expect(historyDialogue.locator('.narrative-subtitle')).toBeHidden();
  const storedWhileDisabled = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(storedWhileDisabled.narrative.records.at(-2).blocks.find(block => block.id === 'feature-dialogue').subtitleText).toBe('HISTORY_DIALOGUE_SUBTITLE');

  await page.locator('#openSettings').click();
  await page.locator('#settingsTabDisplay').click();
  await page.locator('#bilingualSubtitlesSetting').check();
  await expect.poll(async () => await page.evaluate(key => JSON.parse(localStorage.getItem(key)).settings.subtitleLanguage, sessionStorageKey)).toBe('en');
  await page.locator('[data-close-settings]').last().click();
  await expect(page.locator('body')).not.toHaveClass(/subtitles-disabled/);
  await expect(historyDialogue.locator('.narrative-subtitle')).toBeVisible();
  expect(narrativeRequests).toHaveLength(2);
});

for (const viewport of [
  { width: 1024, height: 720 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 }
]) {
  test(`layout smoke has no horizontal page overflow at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await enterSession(page);
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      dockBottom: document.querySelector('.action-dock').getBoundingClientRect().bottom,
      viewportHeight: window.innerHeight,
      overflow: [...document.querySelectorAll('body *')].map(node => {
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return { node: node.id ? `#${node.id}` : `.${String(node.className || '').split(' ').filter(Boolean).join('.')}`, left: rect.left, right: rect.right, display: style.display, visibility: style.visibility };
      }).filter(item => item.display !== 'none' && item.visibility !== 'hidden' && (item.right > innerWidth + 1 || item.left < -1)).slice(0, 12)
    }));
    expect(dimensions.document, JSON.stringify(dimensions.overflow)).toBeLessThanOrEqual(dimensions.viewport);
    expect(dimensions.dockBottom).toBeLessThanOrEqual(dimensions.viewportHeight + 1);
  });
}

function f07Session() {
  const session = createBrowserSession({ runtimeV2: true });
  session.settings.gameIntensity = 'standard';
  session.player.resources = [
    { id: 'resource:health', name: 'health', current: 10, min: 0, max: 20 },
    { id: 'resource:focus', name: 'Focus', current: 2, min: 0, max: 10 }
  ];
  session.player.inventory[0].data.effects = [
    { kind: 'resource', resourceId: 'resource:health', modifier: 5 },
    { kind: 'resource', resourceId: 'resource:focus', modifier: 3 }
  ];
  return session;
}

async function f07Stored(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
}

for (const saveFailure of [false, true]) test(`F07 real item action applies both resources once${saveFailure ? ' across save failure and retry' : ' and reload'}`, async ({ page }) => {
  let assessmentRequests = 0;
  let narratorRequests = 0;
  await page.route(url => url.pathname === '/gm/action-assessment', async route => { assessmentRequests++; await route.continue(); });
  await page.route(url => url.pathname === '/gm/turn', async route => { narratorRequests++; await route.continue(); });
  await enterSession(page, { session: f07Session() });
  const original = await f07Stored(page);
  await page.evaluate(({ key, fail }) => {
    window.__f07SaveCandidates = [];
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(storageKey, value) {
      if (storageKey === key) window.__f07SaveCandidates.push(value);
      return setItem.call(this, storageKey, value);
    };
    window.__e2eFailSessionSave = fail;
  }, { key: sessionStorageKey, fail: saveFailure });
  await page.getByRole('button', { name: '莱尔' }).click();
  await page.locator('#characterPanel [data-tab="inventory"]').click();
  await page.locator('#characterPanel .game-entry').filter({ hasText: '治疗药水' }).first().click();
  await page.locator('#characterPanel .item-use-action').first().click();
  await page.getByRole('button', { name: '关闭' }).click();
  await page.locator('#sendAction').click();
  await finishPresentation(page);
  let pendingResolution;
  if (saveFailure) {
    await expect(page.locator('#turnStatus')).toHaveAttribute('data-state', 'error');
    expect(await f07Stored(page)).toEqual(original);
    const pending = await page.evaluate(() => JSON.parse(sessionStorage.getItem('text-adventure-turn-recovery-v1')));
    expect(pending.status).toBe('recoverable-save-error');
    pendingResolution = pending.resolution.resolution;
    expect(pendingResolution.approvedOps.filter(op => op.kind === 'resource.adjust').map(op => op.resourceId)).toEqual(['resource:health', 'resource:focus']);
    expect(pendingResolution.settlementPreview.map(item => item.delta)).toEqual([5, 3, -1]);
    // The live character projection must still show the original formal resources.
    await page.getByRole('button', { name: '莱尔' }).click();
    await expect(page.locator('#characterPanel')).toContainText(/10\s*\/\s*20/);
    await expect(page.locator('#characterPanel')).toContainText(/2\s*\/\s*10/);
    await page.getByRole('button', { name: '关闭' }).click();
    await page.evaluate(() => { window.__e2eFailSessionSave = false; });
    await page.locator('.turn-recovery-controls button').first().click();
    await expect(page.locator('#turnStatus')).toContainText('可以行动');
    const candidates = await page.evaluate(() => window.__f07SaveCandidates);
    expect(candidates).toHaveLength(2);
    expect(candidates[1]).toBe(candidates[0]);
  }
  const committed = await f07Stored(page);
  expect(committed.player.resources.map(resource => resource.current)).toEqual([15, 5]);
  expect(committed.player.inventory[0].quantity).toBe(1);
  expect(committed.revision).toBe(original.revision + 1);
  expect(committed.transactions.auditRecords).toHaveLength(original.transactions.auditRecords.length + 1);
  const audit = committed.transactions.auditRecords.at(-1);
  const resourceOps = audit.ops.filter(op => op.kind === 'resource.adjust');
  expect(resourceOps.map(op => op.resourceId)).toEqual(['resource:health', 'resource:focus']);
  expect(resourceOps.map(op => op.delta)).toEqual([5, 3]);
  expect(audit.ops.filter(op => op.kind === 'inventory.adjust')).toHaveLength(1);
  expect(audit.ops.find(op => op.kind === 'inventory.adjust').stackId).toBe(original.player.inventory[0].stackId);
  if (pendingResolution) expect(audit.ops.filter(op => ['resource.adjust', 'inventory.adjust'].includes(op.kind))).toEqual(pendingResolution.approvedOps);
  expect(assessmentRequests).toBe(0);
  expect(narratorRequests).toBe(1);
  const validation = await page.evaluate(session => {
    const replay = window.TextAdventureStateReducer.applyStateOps(session, session.transactions.auditRecords.at(-1).ops, {
      transactionId: session.transactions.auditRecords.at(-1).transactionId, timestamp: session.updatedAt
    });
    return { valid: window.TextAdventureSessionV2.validateSessionV2(session).ok, duplicate: replay.duplicateTransaction, unchanged: JSON.stringify(replay.session) === JSON.stringify(session), applied: replay.appliedOps.length };
  }, committed);
  expect(validation).toEqual({ valid: true, duplicate: true, unchanged: true, applied: 0 });
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  expect(await f07Stored(page)).toEqual(committed);
});

const f07SourceCases = [
  { name: 'one full target', mutate: session => { session.player.resources[0].current = 20; }, expected: [20, 5], quantity: 1 },
  { name: 'all full targets', mutate: session => { session.player.resources[0].current = 20; session.player.resources[1].current = 10; }, expected: [20, 10], quantity: 2 },
  { name: 'wrong explicit ID never falls back to name', mutate: session => { Object.assign(session.player.inventory[0].data.effects[1], { resourceId: 'missing', name: 'Focus' }); }, expected: [10, 2], quantity: 2 },
  { name: 'ambiguous legacy name', mutate: session => { session.player.resources[0].name = 'Focus'; delete session.player.inventory[0].data.effects[1].resourceId; session.player.inventory[0].data.effects[1].name = 'Focus'; }, expected: [10, 2], quantity: 2 },
  { name: 'unique legacy name', mutate: session => { delete session.player.inventory[0].data.effects[1].resourceId; session.player.inventory[0].data.effects[1].name = 'Focus'; }, expected: [15, 5], quantity: 1 },
  { name: 'unsupported mixed effect', mutate: session => { session.player.inventory[0].data.effects.push({ kind: 'teleport', areaId: 'area:pier' }); }, expected: [10, 2], quantity: 2 },
  { name: 'conflicting legacy variants', mutate: session => { const data = session.player.inventory[0].data; data.legacyVariants = [{ effects: data.effects }, { effects: [data.effects[0]] }]; delete data.effects; }, expected: [10, 2], quantity: 2 },
  { name: 'identical legacy variants', mutate: session => { const data = session.player.inventory[0].data; data.legacyVariants = [{ effects: data.effects }, { effects: structuredClone(data.effects) }]; delete data.effects; }, expected: [15, 5], quantity: 1 },
  { name: 'own effects override conflicting variants', mutate: session => { const data = session.player.inventory[0].data; data.legacyVariants = [{ effects: [{ kind: 'resource', name: 'missing', modifier: 9 }] }, { effects: [] }]; }, expected: [15, 5], quantity: 1 },
  { name: 'negative second effect fails atomically', mutate: session => { session.player.inventory[0].data.effects[1].modifier = -3; }, expected: [10, 2], quantity: 2 }
];
for (const scenario of f07SourceCases) test(`F07 App source binding: ${scenario.name}`, async ({ page }) => {
  const session = f07Session();
  scenario.mutate(session);
  let assessmentRequests = 0;
  await page.route(url => url.pathname === '/gm/action-assessment', async route => { assessmentRequests++; await route.continue(); });
  await enterSession(page, { session });
  await page.locator('#actionInput').fill('使用 治疗药水');
  await page.locator('#sendAction').click();
  await finishPresentation(page);
  await expect(page.locator('#turnStatus')).toContainText('可以行动');
  const committed = await f07Stored(page);
  expect(committed.player.resources.map(resource => resource.current)).toEqual(scenario.expected);
  expect(committed.player.inventory[0].quantity).toBe(scenario.quantity);
  expect(assessmentRequests).toBe(0);
  const itemOps = committed.transactions.auditRecords.at(-1)?.ops.filter(op => ['resource.adjust', 'inventory.adjust'].includes(op.kind)) || [];
  expect(itemOps.filter(op => op.kind === 'inventory.adjust')).toHaveLength(scenario.quantity === 1 ? 1 : 0);
  if (scenario.quantity === 2) expect(itemOps).toEqual([]);
});


function f15SetupWorld(key, language = 'zh-CN') {
  const archetypes = [1, 2].map(index => ({ id: key + ':archetype:' + index, name: key + ' archetype ' + index }));
  const creationTraits = [
    { id: key + ':trait:seeker', name: key + ' seeker' },
    { id: key + ':trait:scholar', name: key + ' scholar' }
  ];
  return {
    key, id: key, title: key, worldVersion: '1.0.0', sourceHash: 'hash:' + key,
    language, sourceLanguage: language, description: 'F15 controlled setup world.',
    manifest: { entryPoints: { defaultStoryStartId: key + ':start:1' } }, kinds: [],
    storyStartSummary: { total: 2, playable: 2, blocked: 0 },
    storyStarts: [1, 2].map(index => ({ id: key + ':start:' + index, name: key + ' opening ' + index, playable: true })),
    premadeCharacters: [1, 2].map(index => ({ id: key + ':actor:' + index, name: key + ' traveler ' + index, description: 'A traveler.', traits: [] })),
    characterArchetypes: archetypes,
    characterCreation: {
      enabled: true,
      categories: [{ id: 'class', name: 'Class', traitIds: creationTraits.map(entry => entry.id), maxSelections: 1 }],
      traits: creationTraits,
      attributeSettings: { attributeNames: [], startingAttributeValue: 0 },
      defaultSelection: { presetId: null, selectedTraitIds: [], attributeValues: {} }
    }
  };
}

async function routeF15Setup(page, worlds) {
  const setupRequests = [];
  let worldListRequests = 0;
  const sessionRequests = [];
  await page.route(url => url.pathname === '/library/worlds', route => {
    worldListRequests += 1;
    return route.fulfill({ json: { ok: true, worlds, trash: [] } });
  });
  for (const world of worlds) {
    await page.route(url => url.pathname === '/library/worlds/' + world.key + '/setup', route => {
      setupRequests.push(world.key);
      return route.fulfill({ json: { ok: true, world } });
    });
    await page.route(url => url.pathname === '/library/worlds/' + world.key + '/character-preview', async route => {
      const payload = route.request().postDataJSON() || {};
      const identity = payload.identity || {};
      const selection = payload.selection || {};
      const traits = Array.isArray(world.characterCreation?.traits) ? world.characterCreation.traits : [];
      const selectedTraitIds = Array.isArray(selection.selectedTraitIds) ? selection.selectedTraitIds : [];
      const selectedTraits = selectedTraitIds
        .map(id => traits.find(trait => trait.id === id))
        .filter(Boolean);
      const valid = Boolean(String(identity.name || '').trim())
        && selectedTraitIds.length <= 1
        && selectedTraits.length === selectedTraitIds.length;
      const character = {
        id: world.key + ':created-character',
        templateId: world.key + ':created-character',
        name: String(identity.name || ''),
        gender: String(identity.gender || ''),
        pronouns: String(identity.pronouns || ''),
        background: String(identity.background || ''),
        goal: String(identity.goal || ''),
        traits: selectedTraits,
        attributes: [], resources: [], skills: [], abilities: [], items: [], inventory: [], equipment: [],
        creation: { presetId: selection.presetId || null, selectedTraitIds, attributeValues: { ...(selection.attributeValues || {}) } }
      };
      await route.fulfill({ json: { ok: true, character, validation: { valid, issues: valid ? [] : [{ message: 'Name and one valid class trait are required.' }] }, optionStates: {} } });
    });
  }
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname;
    if ((pathname === '/library/saves' && request.method() === 'POST')
      || pathname === '/gm/turn' || pathname.includes('/start/')) sessionRequests.push(pathname);
  });
  return {
    setupRequests,
    get worldListRequests() { return worldListRequests; },
    async expectNoSession() {
      expect(sessionRequests).toEqual([]);
      expect(await page.evaluate(key => localStorage.getItem(key), sessionStorageKey)).toBeNull();
    }
  };
}

async function expectF15Step(page, route, index, locale) {
  const panel = page.locator('[data-main-menu-page="' + route + '"]');
  await expect(panel).toBeVisible();
  const text = (locale === 'en' ? 'New adventure' : '新冒险') + ' · ' + index + ' / 4';
  await expect(panel.locator('[data-setup-step]')).toHaveText(text);
  await expect(panel.getByRole('status', { name: text, exact: true })).toBeVisible();
  const progress = await panel.evaluate(node => ({
    value: parseFloat(getComputedStyle(node).getPropertyValue('--setup-progress')),
    line: getComputedStyle(node.querySelector('.new-game-header')).backgroundImage
  }));
  expect(progress.value).toBeCloseTo(index / 4 * 100, 2);
  expect(progress.line).toContain('linear-gradient');
  expect(progress.line).toMatch(new RegExp(index === 1 ? '25%' : index === 2 ? '50%' : index === 3 ? '75%' : '100%'));
  const focus = { 'world-select': '#backFromWorldSelect', 'language-select': '#continueLanguageSelection',
    'character-select': '[data-preparation-tab].active', 'character-create': '[data-creator-field="name"]', 'journey-review': '#startAdventure' };
  await expect(page.locator(focus[route])).toBeFocused();
}

async function fillF15Creator(page, key) {
  await page.locator('[data-character-editor-tab="identity"]').click();
  await page.locator('[data-creator-field="name"]').fill('Draft traveler');
  await page.locator('[data-creator-field="pronouns"]').fill('they / 她');
  await page.locator('[data-creator-field="goal"]').fill('Find the eastern road.');
  await page.locator('[data-character-editor-tab="background"]').click();
  await page.locator('[data-creator-field="background"]').fill('A remembered background.');
  await page.locator('[data-character-editor-tab="category:class"]').click();
  await page.locator('[data-creator-trait="' + key + ':trait:scholar"]').check();
}

async function expectF15Creator(page, key) {
  await page.locator('[data-character-editor-tab="identity"]').click();
  await expect(page.locator('[data-creator-field="name"]')).toHaveValue('Draft traveler');
  await expect(page.locator('[data-creator-field="pronouns"]')).toHaveValue('they / 她');
  await expect(page.locator('[data-creator-field="goal"]')).toHaveValue('Find the eastern road.');
  await page.locator('[data-character-editor-tab="background"]').click();
  await expect(page.locator('[data-creator-field="background"]')).toHaveValue('A remembered background.');
  await page.locator('[data-character-editor-tab="category:class"]').click();
  await expect(page.locator('[data-creator-trait="' + key + ':trait:scholar"]')).toBeChecked();
}

async function chooseStoryStart(page, id) {
  await page.locator('[data-preparation-tab="story"]').click();
  await page.locator('[data-story-start="' + id + '"]').click();
  await page.locator('[data-preparation-tab="character"]').click();
}

async function openCharacterCreatorCard(page) {
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-open-character-creator]').click();
}

for (const locale of ['zh-CN', 'en']) {
  test('F15 truthful progress and same-world premade creator retry round trips in ' + locale, async ({ page }, testInfo) => {
    const key = 'f15-a';
    const fixture = await routeF15Setup(page, [f15SetupWorld(key, locale)]);
    await page.goto('/index.html?e2e=f15');
    if (locale === 'en') {
      await page.locator('#openMenuSettings').click();
      await page.locator('#settingsTabDisplay').click();
      await page.locator('[data-ui-language="en"]').click();
      await page.locator('#settingsPanel .close-panel').click();
    }
    await page.locator('#enterGame').click();
    await expectF15Step(page, 'world-select', 1, locale);
    await page.locator('#continueWorldSelection').click();
    await expectF15Step(page, 'language-select', 2, locale);
    const subtitle = locale === 'en' ? 'zh-CN' : 'en';
    await page.locator('#newGameBilingualSubtitles').check();
    await page.locator('[data-new-game-subtitle-language="' + subtitle + '"]').click();
    await page.locator('#continueLanguageSelection').click();
    await expectF15Step(page, 'character-select', 3, locale);
    await page.locator('[data-preparation-tab="character"]').click();
    await page.locator('[data-premade-character="' + key + ':actor:2"]').click();
    await chooseStoryStart(page, key + ':start:2');
    await expect(page.locator('#backToLanguageSelection')).toHaveAccessibleName(locale === 'en' ? 'Back to language' : '返回选择游戏语言');
    await page.locator('#backToLanguageSelection').click();
    await expectF15Step(page, 'language-select', 2, locale);
    await expect(page.locator('[data-narrative-language="' + locale + '"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#newGameBilingualSubtitles')).toBeChecked();
    await expect(page.locator('[data-new-game-subtitle-language="' + subtitle + '"]')).toHaveAttribute('aria-checked', 'true');
    await page.locator('#continueLanguageSelection').click();
    await page.locator('[data-preparation-tab="character"]').click();
    await expect(page.locator('[data-premade-character="' + key + ':actor:2"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-story-start="' + key + ':start:2"]')).toHaveAttribute('aria-selected', 'true');
    await openJourneyReview(page);
    await expectF15Step(page, 'journey-review', 4, locale);
    await expect(page.locator('#reviewCharacterName')).toContainText(key + ' traveler 2');
    await page.locator('#backFromJourneyReview').click();
    await expectF15Step(page, 'character-select', 3, locale);
    await fixture.expectNoSession();
    await openCharacterCreatorCard(page);
    await expectF15Step(page, 'character-create', 3, locale);
    await fillF15Creator(page, key);
    await expect(page.locator('#backFromCharacterCreator')).toHaveAccessibleName(locale === 'en' ? 'Back to character' : '返回选择角色');
    await page.locator('#backFromCharacterCreator').click();
    await expectF15Step(page, 'character-select', 3, locale);
    await openCharacterCreatorCard(page);
    await expectF15Creator(page, key);
    await fixture.expectNoSession();
    await page.locator('#backFromCharacterCreator').click();
    await page.locator('#backToLanguageSelection').click();
    await expect(page.locator('#backToLanguageWorld')).toHaveAccessibleName(locale === 'en' ? 'Back to world' : '返回选择世界');
    await page.locator('#backToLanguageWorld').click();
    await expectF15Step(page, 'world-select', 1, locale);
    await page.locator('[data-new-game-world="' + key + '"]').click();
    expect(fixture.setupRequests).toHaveLength(1);
    await expect(page.locator('#continueWorldSelection')).toBeEnabled();
    await page.locator('#continueWorldSelection').click();
    await expect(page.locator('#newGameBilingualSubtitles')).toBeChecked();
    await expect(page.locator('[data-narrative-language="' + locale + '"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#continueLanguageSelection').click();
    await page.locator('[data-preparation-tab="character"]').click();
    await expect(page.locator('[data-story-start="' + key + ':start:2"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-premade-character="' + key + ':actor:2"]')).toHaveAttribute('aria-pressed', 'true');
    await openCharacterCreatorCard(page);
    await expectF15Creator(page, key);
    await attachVisualEvidence(page, testInfo, 'f15-creator-' + locale);
    await fixture.expectNoSession();
    // Escape follows the same setup route, retaining its existing clear-selection behavior.
    await page.locator('#backFromCharacterCreator').focus();
    await page.keyboard.press('Escape');
    await expectF15Step(page, 'character-select', 3, locale);
    await page.keyboard.press('Escape');
    await expect(page.locator('#premadeCharacterDetail')).toBeVisible();
    await page.keyboard.press('Escape');
    await expectF15Step(page, 'language-select', 2, locale);
    await page.locator('#newGameBilingualSubtitles').uncheck();
    await page.locator('#continueLanguageSelection').click();
    await page.locator('#backToLanguageSelection').click();
    await expect(page.locator('#newGameBilingualSubtitles')).not.toBeChecked();
    await page.keyboard.press('Escape');
    await expectF15Step(page, 'world-select', 1, locale);
    await page.locator('#backFromWorldSelect').click();
    await page.locator('#enterGame').click();
    await expectF15Step(page, 'world-select', 1, locale);
    expect(fixture.worldListRequests).toBe(1);
    expect(fixture.setupRequests).toHaveLength(1);
    await fixture.expectNoSession();
  });
}

test('F15 world changes preserve language preferences and source text without package translation', async ({ page }) => {
  const a = f15SetupWorld('f15-a');
  const { world: b } = await routeOpeningWorld(page, { worldId: 'f15-b', sourceLanguage: 'en' });
  b.characterArchetypes = [{ id: 'b:archetype', name: 'B archetype' }];
  b.characterCreation.categories = [{ id: 'class', name: 'Class', traitIds: ['b:trait:seeker'], maxSelections: 1 }];
  b.characterCreation.traits = [{ id: 'b:trait:seeker', name: 'B seeker' }];
  const fixture = await routeF15Setup(page, [a, b]);
  const localizations = [];
  await page.route(url => url.pathname === '/localize-world', route => {
    localizations.push(route.request().postDataJSON());
    return route.fulfill({ json: { overlay: { worldId: a.id, sourceHash: a.sourceHash, targetLanguage: 'en',
      display: { title: 'Localized World A', premadeCharacters: { 'f15-a:actor:2': { name: 'Localized A traveler' } } } } } });
  });
  await page.goto('/index.html?e2e=f15-world-change');
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('[data-narrative-language="en"]').click();
  await page.locator('#newGameBilingualSubtitles').check();
  await page.locator('#continueLanguageSelection').click();
  await expect(page.locator('#characterSelectWorldName')).toContainText(a.title);
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-premade-character="f15-a:actor:2"]').click();
  await chooseStoryStart(page, 'f15-a:start:2');
  await openCharacterCreatorCard(page);
  await fillF15Creator(page, a.key);
  await page.locator('#backFromCharacterCreator').click();
  await page.locator('#backToLanguageSelection').click();
  await page.locator('#continueLanguageSelection').click();
  await page.locator('[data-preparation-tab="character"]').click();
  await expect(page.locator('[data-story-start="f15-a:start:2"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#premadeCharacterDetail')).toContainText(a.premadeCharacters.find(actor => actor.id === 'f15-a:actor:2').name);
  await openCharacterCreatorCard(page);
  await expectF15Creator(page, a.key);
  await page.locator('#backFromCharacterCreator').click();
  await page.locator('#backToLanguageSelection').click();
  await page.locator('#backToLanguageWorld').click();
  await page.locator('[data-new-game-world="f15-b"]').click();
  await expect.poll(() => fixture.setupRequests).toEqual(['f15-a', 'f15-b']);
  await page.locator('#continueWorldSelection').click();
  await expect(page.locator('[data-narrative-language="en"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-new-game-subtitle-language="zh-CN"]')).toHaveAttribute('aria-checked', 'true');
  await page.locator('#continueLanguageSelection').click();
  await page.locator('[data-preparation-tab="character"]').click();
  await expect(page.locator('#premadeCharacterDetail')).toBeHidden();
  await expect(page.locator('#characterSelectWorldName')).toContainText('Opening World');
  await expect(page.locator('[data-premade-character]')).toHaveCount(1);
  await openCharacterCreatorCard(page);
  await page.locator('[data-character-editor-tab="identity"]').click();
  for (const field of ['name', 'pronouns', 'goal']) await expect(page.locator('[data-creator-field="' + field + '"]')).toHaveValue('');
  await page.locator('[data-character-editor-tab="background"]').click();
  await expect(page.locator('[data-creator-field="background"]')).toHaveValue('');
  await page.locator('[data-character-editor-tab="category:class"]').click();
  await expect(page.locator('[data-creator-trait="b:trait:seeker"]')).not.toBeChecked();
  await fixture.expectNoSession();
  expect(localizations).toHaveLength(0);
  await expect(page.locator('#localizationConfirm')).toHaveCount(0);
  await page.locator('#backFromCharacterCreator').click();
  await page.locator('[data-preparation-tab="story"]').click();
  await page.locator('[data-story-start="start:opening"]').click();
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-premade-character]').click();
  await page.locator('#startWithPremade').click();
  await openJourneyReview(page);
  await page.locator('#startAdventure').click();
  await finishPresentation(page);
  const session = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(session.worldRef.id).toBe(b.id);
  expect(session.settings).toMatchObject({ narrativeLanguage: 'en', subtitleLanguage: 'zh-CN' });
  expect(JSON.stringify(session)).not.toContain('Localized A traveler');
  expect(JSON.stringify(session)).not.toContain('Localized World A');
});

test('F15 revalidates removed same-world options and resets the creator on a new setup', async ({ page }) => {
  const world = f15SetupWorld('f15-a');
  const fixture = await routeF15Setup(page, [world]);
  await page.goto('/index.html?e2e=f15-invalid-options');
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('#continueLanguageSelection').click();
  await page.locator('[data-preparation-tab="character"]').click();
  await page.locator('[data-premade-character="f15-a:actor:2"]').click();
  await chooseStoryStart(page, 'f15-a:start:2');
  await openCharacterCreatorCard(page);
  await fillF15Creator(page, world.key);
  await page.locator('#backFromCharacterCreator').click();
  await page.locator('#backToLanguageSelection').click();
  await page.locator('#backToLanguageWorld').click();
  world.storyStarts[1].playable = false;
  world.characterArchetypes.pop();
  world.characterCreation.traits = world.characterCreation.traits.slice(0, 1);
  world.characterCreation.categories[0].traitIds = [world.characterCreation.traits[0].id];
  world.premadeCharacters.pop();
  const reloaded = page.waitForResponse(response => response.url().endsWith('/f15-a/setup'));
  await page.locator('[data-new-game-world="f15-a"]').click();
  await reloaded;
  await page.locator('#continueWorldSelection').click();
  await page.locator('#continueLanguageSelection').click();
  await page.locator('[data-preparation-tab="character"]').click();
  await expect(page.locator('#premadeCharacterDetail')).toBeVisible();
  await openCharacterCreatorCard(page);
  await page.locator('[data-character-editor-tab="identity"]').click();
  await expect(page.locator('[data-creator-field="name"]')).toHaveValue('Draft traveler');
  await page.locator('[data-character-editor-tab="category:class"]').click();
  await expect(page.locator('[data-creator-trait="f15-a:trait:seeker"]')).not.toBeChecked();
  await expect(page.locator('[data-creator-trait="f15-a:trait:scholar"]')).toHaveCount(0);
  await page.locator('#backFromCharacterCreator').click();
  await page.locator('[data-preparation-tab="story"]').click();
  await expect(page.locator('[data-story-start="f15-a:start:2"]')).toHaveAttribute('aria-selected', 'true');
  await openJourneyReview(page);
  await expect(page.locator('#startAdventure')).toBeDisabled();
  await page.locator('#journeyReviewNotice').click();
  await page.locator('#backToLanguageSelection').click();
  await page.locator('#backToLanguageWorld').click();
  await page.locator('#backFromWorldSelect').click();
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('#continueLanguageSelection').click();
  await openCharacterCreatorCard(page);
  await page.locator('[data-character-editor-tab="identity"]').click();
  await expect(page.locator('[data-creator-field="name"]')).toHaveValue('');
  await fixture.expectNoSession();
});

test('preparation long opening descriptions scroll while navigation and start stay reachable', async ({ page }, testInfo) => {
  const world = f15SetupWorld('long-opening');
  world.storyStarts[0].description = Array.from({ length: 24 }, (_, index) => `Chapter ${index + 1}: The river leads beyond the old city walls. A traveler waits at the gate, carrying a letter whose seal is still intact.`).join('\n\n');
  await routeF15Setup(page, [world]);
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto('/index.html?e2e=long-opening');
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('#continueLanguageSelection').click();
  const detail = page.locator('#storyStartDetail');
  await expect(detail).toContainText(world.storyStarts[0].description);
  expect(await detail.evaluate(node => node.scrollHeight - node.clientHeight)).toBeGreaterThan(0);
  const before = await page.locator('#openJourneyReview').boundingBox();
  const headingBefore = await detail.locator('h4').boundingBox();
  await detail.hover();
  await page.mouse.wheel(0, 10000);
  await expect.poll(async () => (await detail.locator('h4').boundingBox()).y).toBeLessThan(headingBefore.y);
  const after = await page.locator('#openJourneyReview').boundingBox();
  expect(after).toEqual(before);
  await expect(page.locator('[data-preparation-tab="character"]')).toBeInViewport();
  await openJourneyReview(page);
  await expect(page.locator('#startAdventure')).toBeDisabled();
  await page.locator('#journeyReviewNotice').click();
  await expect(page.locator('[data-preparation-tab="character"]')).toHaveAttribute('aria-selected', 'true');
  await attachVisualEvidence(page, testInfo, 'preparation-long-opening-scroll');
});

test('F15 desktop selected and unselected layouts keep their existing bounds', async ({ page }, testInfo) => {
  const world = f15SetupWorld('f15-layout');
  world.premadeCharacters = Array.from({ length: 6 }, (_, index) => ({
    id: 'layout:actor:' + index, name: index === 5 ? '一位名字很长但不会撑坏卡片的旅行者' : 'Traveler ' + index,
    gender: '旅行者', description: 'A traveler in the controlled layout fixture.'
  }));
  const fixture = await routeF15Setup(page, [world]);
  await page.goto('/index.html?e2e=f15-layout');
  await page.locator('#enterGame').click();
  await page.locator('#continueWorldSelection').click();
  await page.locator('#continueLanguageSelection').click();
  await page.locator('[data-preparation-tab="character"]').click();
  for (const viewport of [{ width: 1600, height: 900 }, { width: 1920, height: 1080 }, { width: 2560, height: 1280 }]) {
    await page.setViewportSize(viewport);
    for (const selected of [false, true]) {
      if (selected) await page.locator('[data-premade-character]').first().click();
      const layout = page.locator('.preparation-character-layout');
      const detail = page.locator('#premadeCharacterDetail');
      const choice = page.locator('.preparation-character-layout > .new-game-choice-pane');
      await expect(page.locator('[data-preparation-tab="character"]')).toHaveAttribute('aria-selected', 'true');
      if (selected) {
        await expect(layout).toHaveClass(/has-character-selection/);
        await expect(detail).toBeVisible();
        expect(boxesOverlap(await choice.boundingBox(), await detail.boundingBox())).toBe(false);
      } else {
        await expect(layout).not.toHaveClass(/has-character-selection/);
        await expect(detail).toBeHidden();
        const parentWidth = await layout.evaluate(node => node.clientWidth - parseFloat(getComputedStyle(node).paddingLeft) - parseFloat(getComputedStyle(node).paddingRight));
        expect((await choice.boundingBox()).width).toBeCloseTo(parentWidth, 0);
      }
      for (const node of await page.locator('.premade-character-name, .premade-character-gender').all()) await expect(node).toBeVisible();
      const bounds = await page.locator('[data-main-menu-page="character-select"], .preparation-layout > .setup-side-tabs, .preparation-character-layout, #premadeCharacterDetail').evaluateAll(nodes => nodes.map(node => ({
        width: node.clientWidth, scrollWidth: node.scrollWidth, height: node.clientHeight, scrollHeight: node.scrollHeight,
        right: node.getBoundingClientRect().right, bottom: node.getBoundingClientRect().bottom
      })));
      for (const box of bounds) {
        expect(box.scrollWidth).toBeLessThanOrEqual(box.width + 1);
        expect(box.scrollHeight).toBeLessThanOrEqual(box.height + 1);
        expect(box.right).toBeLessThanOrEqual(viewport.width);
        expect(box.bottom).toBeLessThanOrEqual(viewport.height);
      }
      const lastCard = page.locator('[data-premade-character]').last();
      await lastCard.scrollIntoViewIfNeeded();
      await expect(lastCard).toBeInViewport();
      expect(await lastCard.evaluate(node => {
        const rect = node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      })).toBe(true);
      await attachVisualEvidence(page, testInfo, 'f15-layout-' + viewport.width + '-' + (selected ? 'selected' : 'unselected'));
    }
    await page.locator('#clearPremadeCharacterSelection').click();
  }
  await fixture.expectNoSession();
});

test('world zoom keeps region names crisp and bounds raster work to the viewport', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  const fixture = createLarionMapSession();
  await page.setViewportSize({ width: 1600, height: 1000 });
  await enterSession(page, { session: fixture.session, expectedSceneName: `${fixture.current.name} — 炉边屋` });
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="world"]').click();
  await expect(page.locator('.map-region-tile')).toHaveCount(25);
  // Use generated local raster art, not the tiny SVG network placeholders or Owner's session.
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1536;
    const ctx = canvas.getContext('2d');
    for (let y = 0; y < 1536; y += 8) {
      for (let x = 0; x < 1536; x += 8) {
        ctx.fillStyle = `hsl(${(x * 13 + y * 7) % 360} 35% ${25 + (x + y) % 40}%)`;
        ctx.fillRect(x, y, 8, 8);
      }
    }
    const url = canvas.toDataURL('image/png');
    await Promise.all([...document.querySelectorAll('.map-region-image, .session-world-location img')].map(async image => {
      image.src = url;
      await image.decode();
    }));
  });
  const viewport = page.locator('#mapViewport');
  const box = await viewport.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let index = 0; index < 10; index += 1) await page.mouse.wheel(0, 100);
  await page.waitForTimeout(700);
  await page.locator('.session-world-location.current').press('Enter');
  const metrics = await page.evaluate(async () => {
    const viewport = document.querySelector('#mapViewport');
    const bounds = viewport.getBoundingClientRect();
    const frames = [];
    let last = performance.now();
    // Continuous input crosses both the marker-image blend and upper zoom range.
    for (let i = 0; i < 100; i += 1) {
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      frames.push(now - last);
      last = now;
      viewport.dispatchEvent(new WheelEvent('wheel', {
        deltaY: i < 50 ? -28 : 28,
        clientX: bounds.x + bounds.width / 2,
        clientY: bounds.y + bounds.height / 2,
        bubbles: true, cancelable: true
      }));
    }
    frames.sort((a, b) => a - b);
    return {
      frameP95: frames[Math.floor(frames.length * .95)],
      frameMax: frames.at(-1),
      framesOver50ms: frames.filter(ms => ms > 50).length,
      regionCount: document.querySelectorAll('.map-region-tile').length,
      locationCount: document.querySelectorAll('.session-world-location').length
    };
  });
  console.log('WORLD_ZOOM_METRICS', JSON.stringify(metrics));
  await testInfo.attach('world-zoom-metrics', { body: JSON.stringify(metrics, null, 2), contentType: 'application/json' });
  await page.waitForTimeout(700);
  for (let index = 0; index < 8; index += 1) await page.mouse.wheel(0, -100);
  await page.waitForTimeout(700);
  await page.mouse.move(box.x, box.y - 30);
  const region = page.locator('.map-region-tile.current-region');
  await region.focus();
  await expect(region.locator('span')).toHaveCount(0);
  await expect(page.locator('#mapDetail h3')).toBeVisible();
  await expect(page.locator('#mapCanvas')).toHaveCSS('transform', 'none');
  expect(metrics.frameP95).toBeLessThan(100);
  await testInfo.attach('world-zoom-label', { body: await page.screenshot({ path: 'test-results/world-zoom-label.png' }), contentType: 'image/png' });
});

test('map context stays current, sheet offers travel, and remote marker hover settles', async ({ page }) => {
  const fixture = createGenericMapSession();
  const remote = fixture.session.world.worldMap.locations[1];
  remote.region = fixture.regions[1].id;
  remote.x = 0;
  remote.y = 0;
  remote.imageUrl = 'https://assets.example.test/remote-art.svg';
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1600, height: 900 });
  await enterSession(page, { session: fixture.session, expectedSceneName: fixture.location.name + ' — ' + fixture.center.name });
  await page.locator('[data-panel="mapPanel"]').click();
  await expect(page.locator('#mapDetail h3')).toHaveText(fixture.location.name);
  await expect(page.locator('#mapDetail .map-detail-summary')).toHaveText(fixture.location.summary);
  await page.locator('[data-map-mode="world"]').click();
  await expect(page.locator('#mapDetail h3')).toHaveText(fixture.regions[0].name);
  await page.locator('#mapDetail .map-detail-open').click();
  await expect(page.locator('#detailSheetTitle')).toHaveText(fixture.regions[0].name);
  await expect(page.locator('#detailSheet .map-travel-button')).toHaveCount(0);
  await page.locator('#detailSheet button[data-close-detail]').click();
  const destination = page.locator('.session-world-location[data-location="' + remote.id + '"]');
  expect(await panNodeIntoView(page, destination)).toBe(true);
  await page.locator('#mapDetail').hover();
  await expect(destination).toHaveClass(/inactive-region/);
  await destination.evaluate(node => {
    window.mapHoverEvents = 0;
    for (const name of ['pointerenter', 'pointerleave']) node.addEventListener(name, () => window.mapHoverEvents++);
  });
  await destination.locator('i').hover();
  await page.waitForTimeout(100);
  const before = await page.evaluate(() => window.mapHoverEvents);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.mapHoverEvents)).toBe(before);
  await expect(destination).toHaveClass(/region-preview/);
  await expect(destination.locator('i')).toHaveCSS('pointer-events', 'auto');
  await destination.locator('i').click();
  await expect(page.locator('#mapDetail h3')).toHaveText(fixture.regions[0].name);
  await expect(page.locator('.map-region-tile > span')).toHaveCount(0);
  const card = page.locator('#mapSelectionCard');
  await expect(card.locator('h3')).toHaveText(remote.name);
  await expect(destination.locator('span')).toHaveCSS('visibility', 'hidden');
  expect(await card.evaluate(node => {
    const box = node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(box.x + 15, box.y + 15));
  })).toBe(true);
  await card.locator('[data-map-action="view"]').click();
  await expect(page.locator('#detailSheetTitle')).toHaveText(remote.name);
  await expect(page.locator('#detailSheet .map-entity-detail-image img')).toBeVisible();
  await page.locator('#detailSheet .map-travel-button').click();
  await expect(page.locator('#detailSheet [data-map-confirm]')).toBeVisible();
  await expect(page.locator('#mapDetail h3')).toHaveText(fixture.regions[0].name);
  await page.locator('#detailSheet [data-map-cancel]').click();
  await expect(page.locator('#detailSheet .map-travel-button')).toBeVisible();
  await page.screenshot({ path: 'test-results/map-selection-sheet.png' });
  await page.locator('#detailSheet button[data-close-detail]').click();
  await page.locator('[data-map-mode="location"]').click();
  await expect(page.locator('#mapDetail h3')).toHaveText(fixture.location.name);
  expect(errors).toEqual([]);
});

for (const failed of [false, true]) {
  test('local map artwork ' + (failed ? 'falls back on load failure' : 'replaces the striped placeholder'), async ({ page }) => {
    const fixture = createGenericMapSession();
    const url = 'https://assets.example.test/current-map.svg';
    for (const location of [fixture.session.currentLocation, fixture.session.world.worldMap.locations[0], fixture.session.storyStart.locations[0]]) location.imageUrl = url;
    await prepareSessionPage(page, { session: fixture.session });
    await page.route(url, route => failed ? route.abort() : route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="#345650"/></svg>'
    }));
    await page.getByRole('button', { name: /继续当前会话/ }).click();
    await page.locator('[data-panel="mapPanel"]').click();
    const viewport = page.locator('#mapViewport');
    if (failed) {
      await expect(page.locator('.session-local-map-image')).toHaveCount(0);
      await expect(viewport).not.toHaveClass(/has-local-map-image/);
    } else {
      await expect(viewport).toHaveClass(/has-local-map-image/);
      await expect(viewport).toHaveCSS('background-image', 'none');

      const art = page.locator('.session-local-map-image');
      await expect(art).toBeVisible();
      await expect(art).toHaveCSS('object-fit', 'cover');
      expect(await art.evaluate(node => node.parentElement.id)).toBe('mapViewport');
      const before = await stableBoundingBox(art);
      const bounds = await viewport.boundingBox();
      await page.mouse.move(bounds.x + 25, bounds.y + 25);
      await page.mouse.down();
      await page.mouse.move(bounds.x + 100, bounds.y + 65, { steps: 5 });
      await page.mouse.up();
      await page.mouse.wheel(0, -200);
      await page.waitForTimeout(500);
      expect(await art.boundingBox()).toEqual(before);
      await expect(page.locator('.session-local-node.label-visible')).toHaveCount(0);

      await page.locator('.session-local-node').last().locator('i').click();
      await expect(page.locator('#mapDetail h3')).toHaveText(fixture.location.name);
      await expect(page.locator('#mapSelectionCard')).toBeVisible();
      await page.screenshot({ path: 'test-results/local-map-artwork.png' });
      await page.locator('[data-map-mode="world"]').click();
      await expect(viewport).not.toHaveClass(/has-local-map-image/);
    }
  });
}

test('world overview titles fade away and zoom extends beyond the old limit', async ({ page }) => {
  const fixture = createGenericMapSession();
  await enterSession(page, { session: fixture.session, expectedSceneName: fixture.location.name + ' — ' + fixture.center.name });
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="world"]').click();
  const title = page.locator('.map-region-tile.current-region .map-region-title');
  const viewport = page.locator('#mapViewport');
  const box = await viewport.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 150);
  await expect(title).toHaveCSS('opacity', '1');
  const smallWidth = await page.locator('.map-region-tile.current-region').evaluate(node => parseFloat(node.style.width));
  for (let i = 0; i < 25; i++) await page.mouse.wheel(0, -150);
  await page.waitForTimeout(700);
  await expect(title).toHaveCSS('opacity', '0');
  const largeWidth = await page.locator('.map-region-tile.current-region').evaluate(node => parseFloat(node.style.width));
  expect(largeWidth / smallWidth).toBeCloseTo(6.4 / .55, 1);
});

test('map background prose scrolls independently only when it overflows', async ({ page }) => {
  const fixture = createGenericMapSession();
  fixture.regions[0].summary = 'Long region description. '.repeat(400);
  fixture.regions[0].imageUrl = 'https://example.test/region.svg';
  await page.route('https://example.test/region.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#145673"/></svg>' }));
  await enterSession(page, { session: fixture.session, expectedSceneName: fixture.location.name + ' — ' + fixture.center.name });
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="world"]').click();
  await page.locator('#mapDetail .map-detail-open').click();
  const prose = page.locator('#detailSheet .map-entity-detail-description');
  await expect(page.locator('#detailSheet .map-entity-detail-image')).toBeVisible();
  await expect(prose).toHaveCSS('overflow-y', 'auto');
  expect(await prose.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
  await expect(page.locator('#detailSheetBody')).toHaveCSS('overflow-y', 'hidden');
  for (const viewport of [{ width: 1600, height: 1000 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(viewport);
    await prose.evaluate(node => { node.textContent = '大西洋海底诸国拥有漫长历史，已知地点仍应完整可见。'.repeat(300); });
    const geometry = await page.locator('#detailSheetBody').evaluate(node => ({ height: node.clientHeight, scrollHeight: node.scrollHeight }));
    expect(geometry.scrollHeight).toBeLessThanOrEqual(geometry.height + 1);
    expect(await prose.evaluate(node => node.clientHeight)).toBeGreaterThan(0);
  }
  await page.screenshot({ path: '.cache/map-detail-fixed-layout.png' });
  const outerBefore = await page.locator('#detailSheetBody').evaluate(node => node.scrollTop);
  await prose.hover();
  await page.mouse.wheel(0, 400);
  await expect.poll(() => prose.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
  expect(await page.locator('#detailSheetBody').evaluate(node => node.scrollTop)).toBe(outerBefore);
  await prose.evaluate(node => { node.scrollTop = node.scrollHeight; });
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(200);
  expect(await page.locator('#detailSheetBody').evaluate(node => node.scrollTop)).toBe(outerBefore);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => prose.evaluate(node => node.scrollTop < node.scrollHeight - node.clientHeight)).toBe(true);
  await prose.evaluate(node => { node.textContent = 'Short description.'; });
  expect(await prose.evaluate(node => node.scrollHeight === node.clientHeight)).toBe(true);
});

test('Chinese reading preference displays translations first and preserves English save text across reload', async ({ page }) => {
  const session = createBrowserSession({ runtimeV2: true });
  Object.assign(session.settings, { narrativeLanguage: 'en', subtitleLanguage: 'zh-CN',
    primaryDisplayLanguage: 'zh-CN', bilingualSubtitles: true });
  session.worldRef.sourceLanguage = 'en';
  const bark = session.actorInstances.find(actor => actor.templateId === 'npc:bark');
  const record = session.narrative.records[0];
  record.blocks = [
    { id: 'reading-narration', type: 'narration', text: 'The door opens.', subtitleText: '门开了。' },
    { id: 'reading-dialogue', type: 'dialogue', speakerId: bark.instanceId,
      text: 'Welcome inside.', subtitleText: '欢迎进来。' },
    { id: 'reading-duplicate', type: 'narration', text: 'Repeated source.', subtitleText: 'Repeated source.' }
  ];
  record.text = 'The door opens. Welcome inside. Repeated source.';
  delete record.sourceLanguage;
  delete record.translationLanguage;
  await enterSession(page, { session });
  const checkOrder = async () => {
    const narration = page.locator('.narration').filter({ hasText: '门开了。' });
    await expect(narration).toHaveCount(1);
    await expect(narration.locator('.narrative-subtitle')).toHaveText('The door opens.');
    await expect(narration.locator('.narrative-subtitle')).toHaveAttribute('lang', 'en');
    const dialogue = page.locator('.speech-cue').filter({ hasText: '欢迎进来。' });
    await expect(dialogue.locator('q')).toHaveText('欢迎进来。');
    await expect(dialogue.locator('.narrative-subtitle')).toHaveText('Welcome inside.');
    await expect(page.locator('.narration').filter({ hasText: 'Repeated source.' }).locator('.narrative-subtitle')).toHaveCount(0);
  };
  await checkOrder();
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await checkOrder();
  await page.locator('#openSettings').click();
  await page.locator('#settingsTabDisplay').click();
  await expect(page.locator('#sessionNarrativeLanguage')).toContainText('中文');
  await expect(page.locator('[data-subtitle-language="en"]')).toHaveClass(/active/);
  await page.locator('#bilingualSubtitlesSetting').uncheck();
  await page.locator('[data-close-settings]').last().click();
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  const chineseOnly = page.locator('.narration').filter({ hasText: '门开了。' });
  await expect(chineseOnly).toHaveCount(1);
  await expect(chineseOnly.locator('.narrative-subtitle')).toHaveCount(0);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.narrative.records[0].blocks[0]).toMatchObject({ text: 'The door opens.', subtitleText: '门开了。' });
  expect(stored.settings).toMatchObject({ narrativeLanguage: 'en', subtitleLanguage: 'zh-CN', bilingualSubtitles: false });
});

test('offered quest details show public description and reached destination without internal queries', async ({ page }) => {
  const session = createBrowserSession({ objectiveStatus: 'active', runtimeV2: true });
  const quest = session.quests[0];
  quest.status = 'offered';
  quest.steps = [];
  quest.mainObjective = 'Earn recognized standing';
  quest.data = { questStatement: 'Report three completed deeds to the officer.',
    questLocation: 'Current Town', questLocationId: session.locationState.currentLocationId,
    completionCondition: { query: 'PRIVATE: Do not match accepting work.' } };
  delete quest.currentStepId;
  await enterSession(page, { session, keepQuestOffer: true });
  await page.locator('[data-panel="journalPanel"]').click();
  const card = page.locator('#journalContent .quest-presentation-card.status-offered');
  await expect(card).toContainText('Report three completed deeds');
  await expect(card.locator('.status-completed')).toContainText('Current Town');
  await expect(card).not.toContainText('PRIVATE');
  await card.getByRole('button', { name: '查看详情' }).click();
  const detail = page.locator('.quest-detail-summary');
  await expect(detail).toContainText('Report three completed deeds');
  await expect(detail).toContainText('Earn recognized standing');
  await expect(detail).toContainText('Current Town');
  await expect(detail).not.toContainText('PRIVATE');
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.quests[0].status).toBe('offered');
  expect(stored.quests[0].steps).toEqual([]);
});

test('reading language switches preserve mixed originals and translate visible history from its source', async ({ page }) => {
 const session = createBrowserSession({ runtimeV2: true });
 Object.assign(session.settings, { narrativeLanguage: 'zh-CN', primaryDisplayLanguage: 'zh-CN', subtitleLanguage: '', bilingualSubtitles: false });
 session.narrative.records = [
   { id: 'record:english', turn: 0, kind: 'opening', text: 'The old gate opens.', createdAt: session.createdAt,
     sourceLanguage: 'en', translationLanguage: 'zh-CN', blocks: [{ id: 'old', type: 'narration', text: 'The old gate opens.', subtitleText: '旧城门打开。', sourceLanguage: 'en', translationLanguage: 'zh-CN' }] },
   { id: 'record:chinese', turn: 1, kind: 'turn', text: '新旅人走进庭院。', createdAt: session.createdAt,
     sourceLanguage: 'zh-CN', translationLanguage: '', blocks: [{ id: 'new', type: 'narration', text: '新旅人走进庭院。', sourceLanguage: 'zh-CN', translationLanguage: '' }] }
 ];
 const batches = [];
 await page.route('**/translate-display', route => {
   const body = route.request().postDataJSON(); batches.push(body);
   return route.fulfill({ json: { translations: body.entries.map(entry => ({ id: entry.id,
     text: entry.source === '新旅人走进庭院。' ? 'The new traveller enters the courtyard.' : 'Translated reference' })) } });
 });
 await enterSession(page, { session });
 await expect(page.locator('#storyFeed')).toContainText('新旅人走进庭院。');
 await page.locator('#openSettings').click();
 await page.locator('#settingsTabDisplay').click();
 await page.evaluate(() => { window.__e2eFailSessionSave = true; });
 await page.locator('#sessionNarrativeLanguage').selectOption('en');
 await expect(page.locator('#sessionNarrativeLanguage')).toHaveValue('zh-CN');
 expect((await readFixtureSession(page, session)).settings.narrativeLanguage).toBe('zh-CN');
 await page.evaluate(() => { window.__e2eFailSessionSave = false; });
 await page.locator('#sessionNarrativeLanguage').selectOption('en');
 await expect(page.locator('#storyFeed')).toContainText('The new traveller enters the courtyard.');
 const saved = await readFixtureSession(page, session);
 await page.screenshot({ path: '.cache/language-switch-settings.png' });
 expect(saved.settings.narrativeLanguage).toBe('en');
 expect(saved.narrative.records[1].blocks[0].text).toBe('新旅人走进庭院。');
 expect(saved.narrative.records[1].blocks[0].sourceLanguage).toBe('zh-CN');
 expect(saved.narrative.records[0].blocks[0].text).toBe('The old gate opens.');
 expect(batches.some(batch => batch.language === 'en' && batch.entries.some(entry => entry.source === '新旅人走进庭院。'))).toBe(true);
 await page.locator('#sessionNarrativeLanguage').selectOption('zh-CN');
 await expect(page.locator('#storyFeed')).toContainText('旧城门打开。');
 await expect(page.locator('#storyFeed')).toContainText('新旅人走进庭院。');
 expect(batches.flatMap(batch => batch.entries).some(entry => entry.source === 'The new traveller enters the courtyard.')).toBe(false);
});

test('a pending narrative request keeps its language and rejects a mid-turn language switch', async ({ page }) => {
 let held;
 await routeOpeningWorld(page, { sourceLanguage: 'en', onGmTurn: route => { held = route; } });
 await startPremadeOpening(page, { narrativeLanguage: 'zh-CN' });
 await expect.poll(() => Boolean(held)).toBe(true);
 const request = held.request().postDataJSON();
 expect(request.turnPlan.narrativeBrief.languageContext.outputLanguage).toBe('zh-CN');
 await page.locator('#openSettings').click();
 await page.locator('#settingsTabDisplay').click();
 await page.locator('#sessionNarrativeLanguage').selectOption('en');
 await expect(page.locator('#sessionNarrativeLanguage')).toHaveValue('zh-CN');
 const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
 expect(saved.settings.narrativeLanguage).toBe('zh-CN');
 expect(saved.worldRef.sourceLanguage).toBe('en');
 await held.fulfill({ status: 503, json: { error: 'Fixture request ended' } });
});

test('regular DM turns keep the saved writer separate from GM and triggers', async ({ page }) => {
  const gm = { backend: 'codex', model: 'gm-model', reasoningEffort: 'high' };
  const writer = { backend: 'codex', model: 'prose-model', reasoningEffort: 'low' };
  const auxiliary = { backend: 'codex', model: 'review-model', reasoningEffort: 'medium' };
  await page.route('**/settings/ai', route => route.fulfill({ json: { ok: true, backend: 'codex', gemini: {}, agentPlatform: {} } }));
  await page.route('**/models*', route => route.fulfill({ json: {
    defaultModel: gm.model, auxiliaryDefaultModel: auxiliary.model,
    models: [gm, writer, auxiliary].map(({ model, reasoningEffort }) => ({
      id: model, label: model, defaultReasoningEffort: reasoningEffort, reasoningEfforts: ['low', 'medium', 'high']
    }))
  } }));
  let directed, written;
  await page.route('**/gm/dm-turn', route => {
    directed = route.request().postDataJSON();
    return route.fulfill({ json: { ok: true, configuration: gm, narratorConfiguration: writer,
      auxiliaryConfiguration: auxiliary, decision: { actions: [], scene: { beats: ['门外有人轻轻敲门。'], stop: '等玩家回应。' } } } });
  });
  await page.route('**/gm/turn', route => {
    written = route.request().postDataJSON();
    return route.fulfill({ status: 503, json: { error: 'Stop after inspecting the writer request.' } });
  });
  await prepareSessionPage(page, { runtimeV2: true });
  await page.locator('#openMenuSettings').click();
  await page.locator('#settingsTabAi').click();
  await expect(page.locator('#aiNarratorModel')).toHaveValue('');
  await page.locator('#aiModelSetting').selectOption(gm.model);
  await page.locator('#aiReasoningSetting').selectOption(gm.reasoningEffort);
  await page.locator('#aiNarratorModel').selectOption(writer.model);
  await page.locator('#aiNarratorReasoning').selectOption(writer.reasoningEffort);
  await expect.poll(async () => (await (await page.request.get('/settings/game')).json()).settings.preferences)
    .toMatchObject({ aiCodexNarratorModel: writer.model, aiCodexNarratorEffort: writer.reasoningEffort });
  await page.reload();
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await page.locator('#actionInput').fill('我看向门边。');
  await page.locator('#sendAction').click();
  await expect.poll(() => written?.configuration).toEqual(writer);
  expect(directed.configuration).toEqual(gm);
  expect(directed.narratorConfiguration).toEqual(writer);
  expect(written.turnPlan).toMatchObject({ gmGenerationConfiguration: gm, generationConfiguration: writer,
    triggerGenerationConfiguration: auxiliary, narrativeBrief: { generationConfiguration: writer } });
});

test('DM story reconciliation commits an arrival, injury and possession together', async ({ page }) => {
  let reviews = 0, drafts = 0;
  const keys = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().includes('/gm/')) keys.push(request.headers()['x-tas-turn']);
  });
  const session = createBrowserSession({ runtimeV2: true });
  session.player.resources[0].resourceRole = 'health';
  const text = '阿绫走进屋来。莱尔失去两点生命值，接过一枚铜铃。';
  const scene = { beats: [text], stop: '铜铃已交给莱尔。' };
  await page.route('**/gm/dm-turn', route => route.fulfill({ json: { ok: true, decision: { actions: [], scene } } }));
  await page.route('**/gm/turn', route => {
    drafts++;
    const plan = route.request().postDataJSON().turnPlan;
    expect(plan.narrativeBrief.writerScene).toEqual(scene);
    expect(plan.narrativeBrief.softNarrativeContinuity.tail).toContain('失踪');
    return route.fulfill({ json: { ok: true, turnPlan: { id: plan.id }, renderedText: text,
      draft: { blocks: [{ id: 'b', type: 'narration', text, characterActions: [] }], reviewBlocks: ['b'],
        evidence: Object.fromEntries((plan.requiredFacts || []).map(fact => [fact.id, ['b']])) },
      generation: { provider: 'fixture', model: 'fixture' } } });
  });
  await page.route('**/gm/state-trigger-assessment', route => {
    const request = route.request().postDataJSON();
    if (request.storyReview && ++reviews === 1) return route.fulfill({ status: 503, json: { error: 'review offline' } });
    const observations = request.storyReview ? [
      { blockId: 'b', kind: 'arrival', name: '阿绫', quote: '阿绫走进屋来' },
      { blockId: 'b', kind: 'health', actorId: session.player.id, delta: -2, quote: '失去两点生命值' },
      { blockId: 'b', kind: 'newItem', name: '铜铃', quantity: 1, to: session.player.id, quote: '接过一枚铜铃' }
    ] : [];
    return route.fulfill({ json: { ok: true, assessment: { results: [], observations } } });
  });
  await prepareSessionPage(page, { session });
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await page.locator('#actionInput').fill('我看向门边。');
  await page.locator('#sendAction').click();
  await expect(page.locator('.turn-recovery-controls')).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).player.resources[0].current, sessionStorageKey)).toBe(10);
  await page.locator('.turn-recovery-controls button').first().click();
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)).player.resources[0].current, sessionStorageKey),
    { timeout: 8000 }).toBe(8);
  expect([drafts, reviews]).toEqual([1, 2]);
  expect(keys.length).toBeGreaterThanOrEqual(4);
  expect(new Set(keys).size).toBe(1);
  expect(keys[0]).toMatch(/:turn:\d+$/);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(stored.player.inventory.filter(row => row.name === '铜铃')).toHaveLength(1);
  expect(stored.scene.actorInstanceIds).toContain(stored.actorInstances.find(a => a.name === '阿绫').instanceId);
  expect(stored.narrative.records.at(-1).text).toBe(text);
});

test('AI DM presentation loads completed journal and session-created location', async ({ page }) => {
  const session = createBrowserSession({ runtimeV2: true });
  session.quests[0].status = 'completed';
  session.quests[0].data = { ...session.quests[0].data, questStatement: 'Find the messenger.',
    outcome: { text: 'The messenger returned.', sourceRefs: ['record:opening'] },
    journal: { text: 'We followed the tide and brought him home.', sourceRefs: ['record:opening'] } };
  session.locationState.sessionLocations = [{ id: 'location:new', name: 'New Cove', areas: [{ id: 'area:new', name: 'Cove', exits: [] }] }];
  session.locationState.sessionAreaOverlays['area:new'] = { name: 'Cove', locationId: 'location:new', locationName: 'New Cove', exits: [] };
  session.locationState.discoveredLocationIds.push('location:new');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/gm/dm-turn', route => route.fulfill({ json: { ok: true, decision: { actions: [] } } }));
  await page.route('**/history/prepare', route => route.fulfill({ json: { ok: true } }));
  await page.route('**/gm/turn', route => {
    const plan = route.request().postDataJSON().turnPlan;
    const speaker = plan.narrativeBrief.narratorActors.find(actor => actor.id !== plan.scenePolicy.playerId);
    const blocks = [
      { id: 'fixture:narration', type: 'narration', text: 'The rain falls.', characterActions: [] },
      { id: 'fixture:dialogue', type: 'dialogue', speakerId: speaker.id, text: 'We should go.', delivery: 'quietly', characterActions: [] }
    ];
    return route.fulfill({ json: { ok: true, turnPlan: { id: plan.id }, renderedText: 'The rain falls.\nWe should go.',
      draft: { blocks, reviewBlocks: [], sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
        evidence: Object.fromEntries((plan.requiredFacts || []).map(fact => [fact.id, ['fixture:narration']])) },
      generation: { provider: 'fixture', model: 'fixture' }, usage: { total_tokens: 8 } } });
  });
  await prepareSessionPage(page, { session });
  const validation = await page.evaluate(value => window.TextAdventureSessionV2.validateSessionV2(value), session);
  expect(validation.ok, JSON.stringify(validation)).toBe(true);
  await page.getByRole('button', { name: /继续当前会话/ }).click();
  await expect.poll(() => errors).toEqual([]);
  await expect(page.locator('#mainMenu')).toBeHidden();
  expect(await page.evaluate(() => Boolean(window.TextAdventureAdventureView && window.TextAdventureEncounterRuntime && window.TextAdventureDmRuntime))).toBe(true);
  await page.locator('[data-panel="journalPanel"]').click();
  const card = page.locator('#journalContent .quest-presentation-card.status-completed');
  await expect(card).toContainText('Find the messenger.');
  await card.getByRole('button', { name: /查看经历|View journal/ }).click();
  await expect(page.locator('#detailSheetBody')).toContainText('The messenger returned.');
  await expect(page.locator('#detailSheetBody')).toContainText('We followed the tide and brought him home.');
  await page.locator('#detailSheet button[data-close-detail]').click();
  await page.locator('[data-panel="mapPanel"]').click();
  await page.locator('[data-map-mode="world"]').click();
  expect(errors, errors.join(' | ')).toEqual([]);
  await expect(page.locator('#mapCanvas').getByRole('button', { name: /New Cove/ })).toBeVisible();
  await page.locator('#mapPanel .close-panel').click();
  await page.locator('#actionInput').fill('I look outside.');
  await page.locator('#sendAction').click();
  await expect(page.locator('#narratorContent')).toBeVisible();
  await expect(page.locator('#narratorText')).toHaveText('The rain falls.');
  await page.keyboard.press('Space');
  await expect(page.locator('#dialogueSpeaker')).toHaveText('巴克');
  await expect(page.locator('#dialogueText')).toHaveText('We should go.');
  await page.locator('#dialogueNext').click({ force: true });
  await expect(page.locator('#dialogueLayer')).toBeHidden();
  await expect(page.locator('#retryCommittedNarrative')).toBeVisible();
  const committed = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  await page.locator('#retryCommittedNarrative').click();
  await expect(page.locator('#retryCommittedNarrative')).toBeVisible();
  const retried = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionStorageKey);
  expect(retried.turn).toBe(committed.turn);
  expect(retried.transactions.auditRecords.slice(0, committed.transactions.auditRecords.length)).toEqual(committed.transactions.auditRecords);
  expect(retried.transactions.auditRecords.slice(committed.transactions.auditRecords.length).flatMap(record => record.ops)).toEqual([]);
  expect(errors).toEqual([]);
});
