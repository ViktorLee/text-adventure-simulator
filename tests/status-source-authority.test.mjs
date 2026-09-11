import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

import { createAiTaskRegistry } from '../scripts/ai-task-registry.mjs';

const require = createRequire(import.meta.url);
const sessionRuntime = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');

const sourcePath = new URL('../docs/voyage-reference/world-packages/official-world-larion-20260910.json', import.meta.url);
const sourceBytes = readFileSync(sourcePath);
const sourceHash = createHash('sha256').update(sourceBytes).digest('hex');

function larionSession(firstCut) {
  return sessionRuntime.createSessionV2({
    sessionId: 'session:larion-source-authority',
    timestamp: '2026-09-11T00:00:00Z',
    worldRef: { id: 'world:larion', title: 'LARION', version: '36', hash: sourceHash, sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player',
      name: 'Blood Dancer',
      traits: [{ id: 'trait:blood-dancer', name: 'Blood Dancer' }],
      resources: [{ id: 'health', name: 'Health', current: 20, min: 0, max: 20 }],
      skills: [{ id: 'skill:blood-magic', name: 'Blood Magic', modifier: 5 }],
      abilities: [firstCut],
      inventory: []
    },
    actorInstances: [],
    locationState: {
      currentLocationId: 'location:larion',
      currentAreaId: 'area:larion',
      visitedAreaIds: ['area:larion'],
      discoveredLocationIds: ['location:larion'],
      sessionAreaOverlays: { 'area:larion': { name: 'Larion', locationName: 'Larion', summary: 'A test area.', exits: [] } }
    },
    scene: { areaId: 'area:larion', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] }
  });
}

test('Larion Blood Dancer follow-up mechanics reach Action Assessment as distinct secondary evidence', () => {
  assert.equal(sourceHash, '70905616e2f8e72fd1c9167f0135b77d87449c655c5b6fb8caab5c3d8201e125');
  const world = JSON.parse(sourceBytes);
  const registry = createAiTaskRegistry(world);
  const runtimeContext = { world: { aiTaskRegistry: registry } };
  const firstCut = structuredClone(world.abilities['First Cut']);
  firstCut.id = 'ability:First Cut';
  const current = larionSession(firstCut);
  const request = gm.buildActionAdjudicationRequestV2(current, {
    action: 'Use First Cut on the living foe.',
    transactionId: 'tx:larion-source-authority'
  }, runtimeContext);

  assert.ok(request, 'The real Action Assessment path should request semantic adjudication.');
  assert.equal(request.task.source, 'world-package');
  assert.equal(request.task.sourceHash, registry.tasks.find(task => task.taskName === 'generateActionInfo').sourceHash);
  assert.equal(request.task.sourceRef, 'voyage-v36#/aiInstructions/generateActionInfo');
  assert.match(request.task.rawContent.blood_dancer, /## Blood Dancer/);
  assert.equal(request.authoritativeContext.playerCandidates.abilities[0].name, 'First Cut');
  assert.match(request.authoritativeContext.playerCandidates.abilities[0].description, /leave the target Bleeding through the next exchange/i);

  const actionSource = JSON.stringify(request.task.rawContent);
  assert.doesNotMatch(actionSource, /5%\s+of .*maximum health|follow-up pulse/i);

  const updates = registry.tasks.find(task => task.taskName === 'generateNPCUpdates');
  assert.match(updates.rawContent.custom, /one follow-up pulse of fresh harm/i);
  assert.match(updates.rawContent.custom, /5% of that NPC's maximum health, rounded to the nearest whole point/i);
  assert.match(updates.rawContent.custom, /Apply this once per target per application/i);

  assert.equal(request.authoritativeContext.mechanicsSourceRefs.length, 2);
  const [primary, secondary] = request.authoritativeContext.entities.filter(entry => entry.kind === 'mechanics-source');
  assert.equal(primary.id, 'mechanics@1');
  assert.equal(primary.name, 'generateActionInfo');
  assert.equal(primary.sourceRef, 'voyage-v36#/aiInstructions/generateActionInfo');
  assert.equal(secondary.id, 'mechanics@2');
  assert.equal(secondary.name, 'generateNPCUpdates.custom');
  assert.equal(secondary.content, updates.rawContent.custom);
  assert.equal(secondary.sourceRef, 'voyage-v36#/aiInstructions/generateNPCUpdates/custom');
  assert.notEqual(secondary.sourceHash, primary.sourceHash);
  assert.match(secondary.content, /5% of that NPC's maximum health, rounded to the nearest whole point/i);
});

test('Action Assessment stays unchanged when generateNPCUpdates.custom is absent', () => {
  const world = JSON.parse(sourceBytes);
  delete world.aiInstructions.generateNPCUpdates.custom;
  const registry = createAiTaskRegistry(world);
  const firstCut = structuredClone(world.abilities['First Cut']);
  firstCut.id = 'ability:First Cut';
  const request = gm.buildActionAdjudicationRequestV2(larionSession(firstCut), {
    action: 'Use First Cut on the living foe.', transactionId: 'tx:no-secondary-fragment'
  }, { world: { aiTaskRegistry: registry } });
  assert.deepEqual(request.authoritativeContext.mechanicsSourceRefs, ['mechanics@1']);
  assert.equal(request.authoritativeContext.entities.filter(entry => entry.kind === 'mechanics-source').length, 1);
});
