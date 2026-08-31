import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { buildMessages } from '../scripts/ai-narrative-smoke.mjs';
import {
  getWorldDetails,
  getWorldSetup,
  getWorldStart,
  importVoyageWorld
} from '../scripts/library-manager.mjs';

const require = createRequire(import.meta.url);
const sessionRuntime = require('../src/session-runtime.js');
const gmRuntime = require('../src/gm-runtime.js');
const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('V35 Default follows the installed world AI Task chain without fallback or duplicate prompt injection', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-default-world-task-chain-'));
  const worldsRoot = path.join(root, 'worlds');
  try {
    const sourcePath = path.join(repositoryRoot, 'docs', 'voyage-reference', 'archived-world-packages', 'historical-default-v35-export.json');
    const source = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
    source.locations = { TestLocation: { name: 'Test Location', areas: { TestArea: { description: 'A test area.' } } } };
    source.storyStarts.Random.locations = ['TestLocation'];
    source.storyStarts.Random.locationAreas = ['TestArea'];
    const sourceText = JSON.stringify(source);
    importVoyageWorld({
      worldsRoot,
      sourceText,
      fileName: 'historical-default-v35-export.json',
      id: 'v35-default',
      title: 'V35 Default',
      worldVersion: '0.1.0',
      language: 'en'
    });

    const details = getWorldDetails(worldsRoot, 'v35-default');
    const setup = getWorldSetup(worldsRoot, 'v35-default');
    const playableStart = setup.storyStarts.find(start => start.playable);
    assert.ok(playableStart);
    const storyStart = getWorldStart(worldsRoot, 'v35-default', playableStart.id);
    const actionInfo = details.aiTaskRegistry.tasks.find(task => task.taskName === 'generateActionInfo');
    const session = sessionRuntime.createSession({
      id: 'default-world-ai-task-chain',
      now: '2026-07-23T00:00:00.000Z',
      world: details,
      character: {
        id: 'player',
        name: 'Test Player',
        background: 'A traveler with no predetermined quest.',
        goal: 'Learn what is happening nearby.'
      },
      storyStart
    });

    const opening = gmRuntime.beginTurn(
      session,
      { opening: true, now: '2026-07-23T00:00:01.000Z' },
      sessionRuntime
    );
    const ordinary = gmRuntime.beginTurn(
      session,
      { action: 'Look around the immediate area.', now: '2026-07-23T00:00:02.000Z' },
      sessionRuntime
    );
    const openingPayload = JSON.parse(buildMessages(opening.plan.narrativeBrief)[1].content);
    const ordinaryPayload = JSON.parse(buildMessages(ordinary.plan.narrativeBrief)[1].content);
    const openingTaskText = JSON.stringify(openingPayload.task.policy);
    const ordinaryTaskText = JSON.stringify(ordinaryPayload.task.policy);
    const openingGuidanceText = JSON.stringify(openingPayload.narrativeGuidance);
    const ordinaryGuidanceText = JSON.stringify(ordinaryPayload.narrativeGuidance);

    assert.equal(openingPayload.task.taskName, 'generateInitialStart');
    assert.equal(Object.hasOwn(openingPayload.task, 'source'), false);
    assert.match(openingTaskText, /Opening Structure/);
    assert.doesNotMatch(openingTaskText, /Compatibility fallback/);
    assert.doesNotMatch(openingTaskText, /third person present tense/i);

    assert.equal(ordinaryPayload.task.taskName, 'generateStory');
    assert.equal(Object.hasOwn(ordinaryPayload.task, 'source'), false);
    assert.match(ordinaryTaskText, /third person present tense/i);
    assert.doesNotMatch(ordinaryTaskText, /Opening Structure/);
    assert.doesNotMatch(ordinaryTaskText, /Compatibility fallback/);

    assert.ok(actionInfo);
    assert.equal(actionInfo.source, 'world-package');
    assert.notEqual(openingPayload.task.taskName, actionInfo.taskName);
    assert.notEqual(ordinaryPayload.task.taskName, actionInfo.taskName);

    assert.match(openingGuidanceText, new RegExp(storyStart.openingPrompt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.doesNotMatch(openingGuidanceText, /third person present tense/i);
    assert.doesNotMatch(ordinaryGuidanceText, /Opening Structure|third person present tense/i);
    assert.doesNotMatch(JSON.stringify(openingPayload), /sourceHash|sourceRef|aiTaskRegistry|worldInstructions/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
