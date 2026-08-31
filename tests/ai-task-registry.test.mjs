import fs from 'node:fs';
import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import aiTaskRuntime from '../src/runtime/ai-task-registry.js';

import {
  createAiTaskRegistry,
  resolveEffectiveAiTask,
  taskContentHash,
  validateAiTaskContent
} from '../scripts/ai-task-registry.mjs';

test('shared browser and Node Task semantics compute fallback hashes from rawContent', () => {
  const nodeResolution = resolveEffectiveAiTask({ schemaVersion: 1, tasks: [] }, 'generateStory');
  const browserResolution = aiTaskRuntime.resolveEffectiveAiTask({ schemaVersion: 1, tasks: [] }, 'generateStory');
  const expectedHash = crypto.createHash('sha256')
    .update(aiTaskRuntime.canonicalTaskContent(nodeResolution.task.rawContent), 'utf8')
    .digest('hex');

  assert.deepEqual(browserResolution, nodeResolution);
  assert.equal(nodeResolution.task.sourceHash, expectedHash);
});

test('AI Task Registry preserves the raw aiInstructions object and audit metadata', () => {
  const rawTask = {
    'Style Principles': 'Use third person present tense.',
    custom: 'Keep the harbor active.'
  };
  const registry = createAiTaskRegistry({ heroesVersion: 35, aiInstructions: { generateStory: rawTask } });
  const entry = registry.tasks[0];

  assert.deepEqual(entry.rawContent, rawTask);
  assert.equal(entry.source, 'world-package');
  assert.match(entry.sourceRef, /external-v35.*aiInstructions/);
  assert.equal(entry.sourceHash, taskContentHash(rawTask));
  assert.equal(entry.validationStatus, 'valid');
  assert.deepEqual(entry.diagnostics, []);
});

test('effective Task resolution uses a complete world snapshot without merging fallback content', () => {
  const rawTask = { custom: 'World-authored policy.' };
  const registry = createAiTaskRegistry({ heroesVersion: 35, aiInstructions: { generateStory: rawTask } });
  const result = resolveEffectiveAiTask(registry, 'generateStory');

  assert.equal(result.ok, true);
  assert.equal(result.task.source, 'world-package');
  assert.deepEqual(result.task.rawContent, rawTask);
  assert.equal(result.task.rawContent.policy, undefined);
  assert.deepEqual(result.diagnostics, []);
});

test('effective Task resolution falls back per missing Task only', () => {
  const result = resolveEffectiveAiTask({ schemaVersion: 1, tasks: [] }, 'generateStory');

  assert.equal(result.ok, true);
  assert.equal(result.task.source, 'framework-fallback');
  assert.equal(result.task.taskName, 'generateStory');
  assert.notEqual(result.task.sourceHash, '');
  assert.match(result.diagnostics[0], /absent/);
});

test('malformed core Task produces a blocking diagnostic instead of fallback', () => {
  const registry = createAiTaskRegistry({ heroesVersion: 35, aiInstructions: { generateInitialStart: [] } });
  const result = resolveEffectiveAiTask(registry, 'generateInitialStart');

  assert.equal(validateAiTaskContent([]).ok, false);
  assert.equal(result.ok, false);
  assert.equal(result.blocking, true);
  assert.equal(result.task.source, 'world-package');
  assert.equal(result.task.validationStatus, 'invalid');
  assert.equal(result.task.rawContent.length, 0);
});

test('malformed generateActionInfo is blocking and is not silently replaced', () => {
  const registry = createAiTaskRegistry({ heroesVersion: 35, aiInstructions: { generateActionInfo: [] } });
  const result = resolveEffectiveAiTask(registry, 'generateActionInfo');

  assert.equal(result.ok, false);
  assert.equal(result.blocking, true);
  assert.equal(result.task.source, 'world-package');
  assert.equal(result.task.rawContent.length, 0);
});

test('missing generateActionInfo uses its own compatibility fallback', () => {
  const result = resolveEffectiveAiTask({ schemaVersion: 1, tasks: [] }, 'generateActionInfo');
  assert.equal(result.ok, true);
  assert.equal(result.task.taskName, 'generateActionInfo');
  assert.equal(result.task.source, 'framework-fallback');
  assert.match(result.task.rawContent.policy, /Interpret only the submitted player intent/);
});

test('V35 Default world preserves the exported Task set and narratorStyle separately', () => {
  const source = JSON.parse(fs.readFileSync('docs/external-reference/archived-world-packages/historical-default-v35-export.json', 'utf8'));
  const registry = createAiTaskRegistry(source);
  const story = registry.tasks.find(task => task.taskName === 'generateStory');
  const initialStart = registry.tasks.find(task => task.taskName === 'generateInitialStart');
  const actionInfo = registry.tasks.find(task => task.taskName === 'generateActionInfo');

  assert.ok(story);
  assert.match(story.rawContent['Style Principles'], /third person present tense/i);
  assert.ok(initialStart);
  assert.ok(initialStart.rawContent['Opening Structure']);
  assert.ok(actionInfo);
  assert.equal(typeof source.narratorStyle, 'string');
  assert.equal(Object.prototype.hasOwnProperty.call(story.rawContent, 'narratorStyle'), false);
});
