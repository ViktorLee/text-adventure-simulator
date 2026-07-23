import crypto from 'node:crypto';

const CORE_TASK_NAMES = new Set(['generateStory', 'generateInitialStart']);

const FRAMEWORK_FALLBACK_CONTENT = Object.freeze({
  generateStory: Object.freeze({
    policy: 'Compatibility fallback for a missing generateStory task. Write only the already-authorized turn using the supplied NarrativeBrief.'
  }),
  generateInitialStart: Object.freeze({
    policy: 'Compatibility fallback for a missing generateInitialStart task. Establish the supplied opening facts and stop at the first actionable pressure.'
  })
});

function clone(value) {
  return value === undefined ? undefined : structuredClone(value);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.keys(value).sort((a, b) => a.localeCompare(b, 'en')).map(key => [key, stableValue(value[key])]));
  }
  return value;
}

export function canonicalTaskContent(value) {
  return JSON.stringify(stableValue(value));
}

export function taskContentHash(value) {
  return crypto.createHash('sha256').update(canonicalTaskContent(value), 'utf8').digest('hex');
}

export function validateAiTaskContent(value) {
  if (value === null || value === undefined || Array.isArray(value)) {
    return { ok: false, diagnostics: ['Task content must be a non-null object or string.'] };
  }
  if (!isPlainObject(value) && typeof value !== 'string') {
    return { ok: false, diagnostics: ['Task content must be a non-null object or string.'] };
  }
  return { ok: true, diagnostics: [] };
}

function sourceRefFor(taskName, sourceVersion) {
  return `external-v${sourceVersion ?? 'unknown'}#/aiInstructions/${encodeURIComponent(taskName)}`;
}

export function createAiTaskRegistry(source = {}, { sourceVersion = source.heroesVersion } = {}) {
  const tasks = Object.entries(isPlainObject(source.aiInstructions) ? source.aiInstructions : {}).map(([taskName, rawContent]) => {
    const validation = validateAiTaskContent(rawContent);
    return {
      taskName,
      rawContent: clone(rawContent),
      source: 'world-package',
      sourceRef: sourceRefFor(taskName, sourceVersion),
      sourceHash: taskContentHash(rawContent),
      taskVersion: isPlainObject(rawContent) ? String(rawContent.taskVersion ?? rawContent.version ?? '') : '',
      validationStatus: validation.ok ? 'valid' : 'invalid',
      diagnostics: validation.diagnostics
    };
  });
  return { schemaVersion: 1, tasks };
}

function fallbackEntry(taskName) {
  const rawContent = FRAMEWORK_FALLBACK_CONTENT[taskName];
  if (!rawContent) return null;
  return {
    taskName,
    rawContent: clone(rawContent),
    source: 'framework-fallback',
    sourceRef: `tas:framework-fallback/${taskName}`,
    sourceHash: taskContentHash(rawContent),
    taskVersion: '1',
    validationStatus: 'valid',
    diagnostics: []
  };
}

export function normalizeAiTaskRegistry(value) {
  const tasks = Array.isArray(value) ? value : value?.tasks;
  return {
    schemaVersion: Number(value?.schemaVersion) || 1,
    tasks: Array.isArray(tasks) ? tasks.filter(task => isPlainObject(task)).map(task => ({
      taskName: String(task.taskName || '').trim(),
      rawContent: clone(task.rawContent),
      source: task.source === 'framework-fallback' ? 'framework-fallback' : 'world-package',
      sourceRef: String(task.sourceRef || '').trim(),
      sourceHash: String(task.sourceHash || '').trim(),
      taskVersion: String(task.taskVersion || ''),
      validationStatus: task.validationStatus === 'invalid' ? 'invalid' : 'valid',
      diagnostics: Array.isArray(task.diagnostics) ? task.diagnostics.map(String) : []
    })).filter(task => task.taskName) : []
  };
}

export function resolveEffectiveAiTask(worldPackage, taskName) {
  const normalizedTaskName = String(taskName || '').trim();
  const registry = normalizeAiTaskRegistry(worldPackage?.aiTaskRegistry || worldPackage);
  const worldTask = registry.tasks.find(task => task.taskName === normalizedTaskName);
  if (worldTask) {
    const validation = validateAiTaskContent(worldTask.rawContent);
    if (worldTask.validationStatus === 'invalid' || !validation.ok) {
      return {
        ok: false,
        task: clone(worldTask),
        diagnostics: [...worldTask.diagnostics, ...validation.diagnostics],
        blocking: CORE_TASK_NAMES.has(normalizedTaskName)
      };
    }
    return { ok: true, task: clone(worldTask), diagnostics: [], blocking: false };
  }
  const fallback = fallbackEntry(normalizedTaskName);
  if (fallback) return { ok: true, task: fallback, diagnostics: [`${normalizedTaskName} is absent from the world package; framework compatibility fallback selected.`], blocking: false };
  return {
    ok: false,
    task: null,
    diagnostics: [`No world-package Task or framework fallback exists for ${normalizedTaskName}.`],
    blocking: false
  };
}

export { CORE_TASK_NAMES };
