import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { getWorldDetails, getWorldSetup, getWorldStart, importVoyageWorld, listWorlds, validateInstalledWorld } from '../../scripts/library-manager.mjs';
import { migrateVoyageSource, validateWorldPackage } from '../../scripts/import-voyage-world.mjs';
import { buildMessages } from '../../scripts/ai-narrative-smoke.mjs';

const require = createRequire(import.meta.url);
const sessionRuntime = require('../../src/session-runtime.js');
const uiSelectors = require('../../src/runtime/ui-selectors.js');
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'docs/tas/TAS_ACCEPTANCE_CORPUS.json'), 'utf8'));
const storageKey = 'text-adventure-current-session-v2';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function sourceCounts(value, counts = { damage: 0, reward: 0, rewards: 0 }) {
  if (!value || typeof value !== 'object') return counts;
  for (const [key, child] of Object.entries(value)) {
    if (Object.hasOwn(counts, key)) counts[key]++;
    sourceCounts(child, counts);
  }
  return counts;
}

async function storedSession(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null'), storageKey);
}

async function finishPresentation(page, field, expected) {
  await expect.poll(async () => {
    if (await page.locator('#dialogueLayer').isVisible()) await page.locator('#dialogueNext').click();
    return (await storedSession(page))?.[field];
  }, { timeout: 30_000 }).toBe(expected);
}

function hardState(session) {
  const { revision, updatedAt, narrative, transactions, ...state } = session;
  return { ...state, appliedOpIds: transactions.appliedOpIds };
}

for (const entry of manifest.entries) {
  const fileName = path.basename(entry.repositoryPath);
  test(`repair evidence: ${fileName}`, async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-repair-evidence-'));
    const id = path.basename(fileName, '.json');
    const sourcePath = path.join(repoRoot, entry.repositoryPath);
    const bytes = fs.readFileSync(sourcePath);
    const evidence = { source: entry, modelLane: 'deterministic-provider-fixture', turns: [], providerEnvelopes: [] };
    try {
      assert.equal(path.posix.dirname(entry.repositoryPath), 'docs/voyage-reference/world-packages');
      assert.equal(hash(bytes), entry.sha256);
      const source = JSON.parse(bytes.toString('utf8'));
      evidence.sourceFields = sourceCounts(source);
      assert.deepEqual(evidence.sourceFields, { damage: 0, reward: 0, rewards: 0 });
      const migration = migrateVoyageSource(source);
      assert.equal(migration.inputVersion, source.heroesVersion);
      assert.equal(migration.outputVersion, source.heroesVersion);
      const imported = importVoyageWorld({ worldsRoot: root, sourceText: bytes.toString('utf8'), fileName, id });
      const installed = validateInstalledWorld(root, id);
      assert.equal(validateWorldPackage(path.join(root, id), { allowOutside: true }).ok, true);
      assert.equal(installed.packageValid, true);
      assert.equal(imported.report.source.byteSha256, entry.sha256);
      assert.equal(imported.report.result.losslessReassembly, true);
      const world = getWorldDetails(root, id);
      const setup = getWorldSetup(root, id);
      const playable = setup.storyStarts.filter(start => start.playable);
      evidence.import = { packageValid: installed.packageValid, mountable: installed.worldMountable, validation: installed, sourceVersion: source.heroesVersion, warnings: imported.report.warnings, storyStarts: setup.storyStarts.length, playableStarts: playable.length, setupStarts: setup.storyStarts };
      if (fileName.startsWith('default-')) {
        // Authored defaults are structurally valid reference packages with no
        // playable Story Start. Library must retain that explicit boundary.
        assert.equal(setup.storyStarts.length, 1);
        assert.equal(installed.manifest.counts.areas, 0);
        assert.ok(setup.storyStarts.every(start => start.playable === false && start.unavailableCodes.length > 0));
        assert.equal(playable.length, 0);
        assert.equal(installed.worldMountable, false);
        assert.equal(imported.world.mountable, false);
        evidence.gameplay = 'NO_PLAYABLE_CONTENT';
        return;
      }
      assert.equal(installed.worldMountable, true);
      assert.equal(imported.world.mountable, true);
      assert.ok(playable.length > 0);
      assert.ok(setup.premadeCharacters.length > 0);
      // Supply actual Library results to the existing isolated App; no authored
      // source or gameplay state is invented to satisfy the browser flow.
      await page.route(url => url.pathname.startsWith('/library/worlds'), async route => {
        const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
        let payload;
        if (pathname === '/library/worlds') payload = listWorlds(root);
        else if (pathname === `/library/worlds/${id}/setup`) payload = { world: setup };
        else if (pathname === `/library/worlds/${id}/validate`) payload = { validation: installed };
        else if (pathname.startsWith(`/library/worlds/${id}/start/`)) payload = { start: getWorldStart(root, id, pathname.split('/start/')[1]) };
        else if (pathname === `/library/worlds/${id}/map`) payload = { map: world.worldMap };
        else if (pathname === `/library/worlds/${id}`) payload = { world };
        else throw new Error(`Uncovered isolated world route: ${pathname}`);
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...payload }) });
      });
      let assessmentCalls = 0;
      page.on('request', request => { if (new URL(request.url()).pathname === '/gm/action-assessment') assessmentCalls++; });
      let narratorCalls = 0;
      await page.route(url => url.pathname === '/gm/turn', async route => {
        const request = route.request().postDataJSON();
        const plan = request.turnPlan;
        narratorCalls++;
        evidence.providerEnvelopes.push({ request, messages: buildMessages(plan.narrativeBrief) });
        const blockId = `evidence:${narratorCalls}`;
        const text = `REPAIR_EVIDENCE_${narratorCalls}: ${plan.narrativeBrief.playerAction || 'The opening scene is ready.'}`;
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
          ok: true, turnPlan: { id: plan.id }, renderedText: text,
          draft: { blocks: [{ id: blockId, type: 'narration', text, characterActions: [] }], evidence: Object.fromEntries((plan.requiredFacts || []).map(fact => [fact.id, [blockId]])), sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} } },
          generation: { provider: 'fixture', model: 'deterministic-repair-evidence' }
        }) });
      });
      await page.goto('/index.html?e2e=repair-evidence');
      await page.locator('#enterGame').click();
      await page.locator('#continueWorldSelection').click();
      await page.locator('[data-narrative-language="en"]').click();
      await page.locator('#continueLanguageSelection').click();
      await page.locator('[data-premade-character]').first().click();
      await page.locator('#startWithPremade').click();
      await finishPresentation(page, 'revision', 1);
      let session = await storedSession(page);
      assert.equal(session.formatVersion, 2);
      assert.equal(session.turn, 0);
      assert.deepEqual(sessionRuntime.validateSession(session), []);
      evidence.start = { player: session.player.name, location: session.locationState, opening: session.narrative.records[0] };

      for (let turn = 1; turn <= 3; turn++) {
        await page.locator('#actionInput').fill(`"Hello. This is my spoken question ${turn}."`);
        await page.locator('#sendAction').click();
        await finishPresentation(page, 'turn', turn);
        session = await storedSession(page);
        assert.deepEqual(sessionRuntime.validateSession(session), []);
        evidence.turns.push({ turn, record: session.narrative.records.at(-1), audit: session.transactions.auditRecords.at(-1) });
      }
      // Literal direct speech uses the production dialogue fast path.
      assert.equal(assessmentCalls, 0);
      const saveResponse = page.waitForResponse(response => response.url().endsWith('/library/saves') && response.request().method() === 'POST');
      await page.locator('#quickSave').click();
      assert.equal((await saveResponse).ok(), true);
      const beforeReload = await storedSession(page);
      const diskResponse = await page.request.get(`/library/saves/${encodeURIComponent(beforeReload.sessionId)}`);
      assert.equal(diskResponse.ok(), true);
      const disk = (await diskResponse.json()).save;
      const normalizedDisk = sessionRuntime.normalizeSessionV2(disk.state);
      assert.deepEqual(sessionRuntime.validateSession(normalizedDisk), []);
      assert.deepEqual(hardState(normalizedDisk), hardState(beforeReload));
      evidence.save = { metadata: disk.metadata, reloadedState: normalizedDisk };
      await page.reload();
      await page.locator('#continueSession').click();
      await expect(page.locator('#mainMenu')).toBeHidden();
      assert.deepEqual(hardState(await storedSession(page)), hardState(beforeReload));
      await page.locator('#actionInput').fill('"Hello again after reloading."');
      await page.locator('#sendAction').click();
      await finishPresentation(page, 'turn', 4);
      const beforeRetry = await storedSession(page);
      assert.equal(beforeRetry.turn, 4);
      assert.equal(uiSelectors.turn(beforeRetry), beforeRetry.turn);
      await expect(page.locator('#sceneTime')).toHaveText(new RegExp(`^(?:Turn ${uiSelectors.turn(beforeRetry)}|第 ${uiSelectors.turn(beforeRetry)} 回合)$`));
      const callsBeforeRetry = { assessment: assessmentCalls, narrator: narratorCalls };
      await page.locator('#retryCommittedNarrative').click();
      await finishPresentation(page, 'revision', beforeRetry.revision + 1);
      const retried = await storedSession(page);
      assert.equal(retried.turn, beforeRetry.turn);
      assert.equal(uiSelectors.turn(retried), beforeRetry.turn);
      await expect(page.locator('#sceneTime')).toHaveText(new RegExp(`^(?:Turn ${uiSelectors.turn(retried)}|第 ${uiSelectors.turn(retried)} 回合)$`));
      assert.equal(assessmentCalls, callsBeforeRetry.assessment);
      assert.equal(narratorCalls, callsBeforeRetry.narrator + 1);
      assert.deepEqual(hardState(retried), hardState(beforeRetry));
      assert.equal(retried.narrative.records.at(-1).id, beforeRetry.narrative.records.at(-1).id);
      assert.deepEqual(retried.transactions.auditRecords.at(-1).ops, []);
      assert.deepEqual(retried.transactions.auditRecords.at(-1).opIds, []);
      assert.deepEqual(sessionRuntime.validateSession(retried), []);
      await expect(page.locator('#storyFeed')).toContainText(`REPAIR_EVIDENCE_${narratorCalls}`);
      const playerCard = page.locator('.party-rail .party-member').first();
      assert.ok((await playerCard.getAttribute('title')).includes(retried.player.name));
      await expect(playerCard).toHaveAttribute('data-character-id', retried.player.id);
      const mortality = uiSelectors.mortalityState(retried.player);
      const cardClasses = await playerCard.getAttribute('class');
      assert.equal(cardClasses.includes('is-dead'), mortality === 'dead');
      assert.equal(cardClasses.includes('is-dying'), mortality === 'dying');
      evidence.playerDisplay = { name: retried.player.name, mortality, cardText: await playerCard.innerText(), cardClasses };
      evidence.retry = { callsBeforeRetry, assessmentCalls, narratorCalls, before: beforeRetry, after: retried };
      evidence.gameplay = 'EXECUTED';
      await page.screenshot({ path: testInfo.outputPath('player-after-retry.png'), fullPage: false });
    } finally {
      assert.equal(hash(fs.readFileSync(sourcePath)), entry.sha256);
      const evidencePath = testInfo.outputPath('repair-evidence.json');
      fs.writeFileSync(evidencePath, JSON.stringify(evidence, null, 2));
      await testInfo.attach('repair-evidence.json', { path: evidencePath, contentType: 'application/json' });
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
}
