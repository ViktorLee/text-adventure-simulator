import aiTaskRuntime from '../src/runtime/ai-task-registry.js';

const {
  CORE_TASK_NAMES,
  canonicalTaskContent,
  clone,
  isPlainObject,
  normalizeAiTaskRegistry,
  resolveEffectiveAiTask,
  sha256Text,
  taskContentHash,
  validateAiTaskContent
} = aiTaskRuntime;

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

export {
  CORE_TASK_NAMES,
  canonicalTaskContent,
  normalizeAiTaskRegistry,
  resolveEffectiveAiTask,
  sha256Text,
  taskContentHash,
  validateAiTaskContent
};
