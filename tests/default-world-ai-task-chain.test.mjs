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
    const sourcePath = path.join(repositoryRoot, 'docs', 'voyage-reference', 'source-samples', 'V35 Default.json');
    const source = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
    source.locations = { TestLocation: { name: 'Test Location', areas: { TestArea: { description: 'A test area.' } } } };
    source.storyStarts.Random.locations = ['TestLocation'];
    source.storyStarts.Random.locationAreas = ['TestArea'];
    const sourceText = JSON.stringify(source);
    importVoyageWorld({
      worldsRoot,
      sourceText,
      fileName: 'V35 Default.json',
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
    const openingTaskText = JSON.stringify(openingPayload.aiTask.rawContent);
    const ordinaryTaskText = JSON.stringify(ordinaryPayload.aiTask.rawContent);
    const openingWorldInstructions = JSON.stringify(openingPayload.worldInstructions);
    const ordinaryWorldInstructions = JSON.stringify(ordinaryPayload.worldInstructions);

    assert.equal(openingPayload.aiTask.taskName, 'generateInitialStart');
    assert.equal(openingPayload.aiTask.source, 'world-package');
    assert.match(openingTaskText, /Opening Structure/);
    assert.doesNotMatch(openingTaskText, /Compatibility fallback/);
    assert.doesNotMatch(openingTaskText, /third person present tense/i);

    assert.equal(ordinaryPayload.aiTask.taskName, 'generateStory');
    assert.equal(ordinaryPayload.aiTask.source, 'world-package');
    assert.match(ordinaryTaskText, /third person present tense/i);
    assert.doesNotMatch(ordinaryTaskText, /Opening Structure/);
    assert.doesNotMatch(ordinaryTaskText, /Compatibility fallback/);

    assert.ok(actionInfo);
    assert.equal(actionInfo.source, 'world-package');
    assert.notEqual(openingPayload.aiTask.taskName, actionInfo.taskName);
    assert.notEqual(ordinaryPayload.aiTask.taskName, actionInfo.taskName);

    assert.equal(openingPayload.worldInstructions.narratorStyle, '');
    assert.equal(ordinaryPayload.worldInstructions.narratorStyle, '');
    assert.equal(openingPayload.worldInstructions.opening, storyStart.openingPrompt);
    assert.equal(ordinaryPayload.worldInstructions.opening, '');
    assert.doesNotMatch(openingWorldInstructions, /Opening Structure|third person present tense/i);
    assert.doesNotMatch(ordinaryWorldInstructions, /Opening Structure|third person present tense/i);
    assert.doesNotMatch(JSON.stringify(openingPayload.requiredFacts), /worldInstructions\.opening/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
