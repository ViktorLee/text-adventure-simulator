import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import promptCompiler from '../src/runtime/narrative-prompt-compiler.js';

const preferenceKeys = new Set('uiLocale theme autoplay aiModel aiReasoningEffort aiAuxiliaryModel aiAuxiliaryReasoningEffort aiCodexNarratorModel aiCodexNarratorEffort aiGeminiNarratorModel aiGeminiNarratorEffort aiAgentPlatformNarratorModel aiAgentPlatformNarratorEffort aiTimeoutSeconds stageDirections characterColors guidance reducedMotion highContrast fontSize lineHeight measure lastCheckpointAt experienceFocusDefault gameIntensityDefault readingUnitsOffsetDefault livingWorldDefault subtitleLanguageDefault contentRatingDefault'.split(' '));
export function normalizeGameSettings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid game settings.');
  const preferences = {};
  for (const [key, item] of Object.entries(value.preferences || {})) {
    if (Object.hasOwn(promptCompiler.writingLimits, key)) {
      if (item != null && (typeof item !== 'string' || item.length > promptCompiler.writingLimits[key])) throw new Error('Invalid setting: ' + key);
      preferences[key] = item?.trim() || '';
      continue;
    }
    if (!preferenceKeys.has(key)) continue;
    if (!['string', 'number', 'boolean'].includes(typeof item) || (typeof item === 'string' && item.length > 200)) throw new Error('Invalid setting: ' + key);
    preferences[key] = item;
  }
  const translation = {};
  for (const key of ['enabled', 'originalOnHover', 'progressPanel']) {
    if (value.translation?.[key] !== undefined) {
      if (typeof value.translation[key] !== 'boolean') throw new Error('Invalid translation setting.');
      translation[key] = value.translation[key];
    }
  }
  return { version: 1, preferences, translation };
}

export function createGameSettingsStore(filePath) {
  let pending = Promise.resolve();
  // A reload can read while the last setting is still being replaced on disk.
  function enqueue(task) {
    const operation = pending.then(task);
    pending = operation.catch(() => {});
    return operation;
  }
  async function readFile() {
    try {
      const value = JSON.parse(await fs.readFile(filePath, 'utf8'));
      if (value.version !== 1) throw new Error('Unsupported settings.json version.');
      return normalizeGameSettings(value);
    } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  }
  function write(value, initialize = false) {
    const normalized = normalizeGameSettings(value);
    return enqueue(async () => {
      const current = await readFile();
      if (initialize && current) return current;
      const result = { version: 1, preferences: { ...current?.preferences, ...normalized.preferences }, translation: { ...current?.translation, ...normalized.translation } };
      const temporary = path.join(path.dirname(filePath), `.settings-${randomUUID()}.tmp`);
      try {
        await fs.writeFile(temporary, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
        await fs.rename(temporary, filePath);
      } finally { await fs.rm(temporary, { force: true }); }
      return result;
    });
  }
  return { read: () => enqueue(readFile), write };
}
