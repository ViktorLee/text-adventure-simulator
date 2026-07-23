(function attachAiTaskRegistry(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureAiTasks = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createAiTaskRegistryRuntime() {
  'use strict';

  const CORE_TASK_NAMES = new Set(['generateStory', 'generateInitialStart', 'generateActionInfo']);
  const FRAMEWORK_FALLBACK_CONTENT = Object.freeze({
    generateStory: Object.freeze({
      policy: 'Compatibility fallback for a missing generateStory task. Write only the already-authorized turn using the supplied NarrativeBrief.'
    }),
    generateInitialStart: Object.freeze({
      policy: 'Compatibility fallback for a missing generateInitialStart task. Establish the supplied opening facts and stop at the first actionable pressure.'
    }),
    generateActionInfo: Object.freeze({
      policy: 'Compatibility fallback for a missing generateActionInfo task. Interpret only the submitted player intent and identify facts or a candidate check needed for local adjudication.'
    })
  });
  const SHA256_CONSTANTS = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function clone(value) {
    if (value === undefined) return undefined;
    if (typeof structuredClone === 'function') return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function stableValue(value) {
    if (Array.isArray(value)) return value.map(stableValue);
    if (isPlainObject(value)) {
      return Object.fromEntries(Object.keys(value).sort((left, right) => left.localeCompare(right, 'en'))
        .map(key => [key, stableValue(value[key])]));
    }
    return value;
  }

  function canonicalTaskContent(value) {
    return JSON.stringify(stableValue(value));
  }

  function rotateRight(value, amount) {
    return (value >>> amount) | (value << (32 - amount));
  }

  function sha256Text(value) {
    const bytes = new TextEncoder().encode(String(value));
    const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLength);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const view = new DataView(padded.buffer);
    const bitLength = bytes.length * 8;
    view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000), false);
    view.setUint32(paddedLength - 4, bitLength >>> 0, false);

    const hash = new Uint32Array([
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ]);
    const words = new Uint32Array(64);
    for (let offset = 0; offset < paddedLength; offset += 64) {
      for (let index = 0; index < 16; index += 1) words[index] = view.getUint32(offset + index * 4, false);
      for (let index = 16; index < 64; index += 1) {
        const s0 = rotateRight(words[index - 15], 7) ^ rotateRight(words[index - 15], 18) ^ (words[index - 15] >>> 3);
        const s1 = rotateRight(words[index - 2], 17) ^ rotateRight(words[index - 2], 19) ^ (words[index - 2] >>> 10);
        words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = hash;
      for (let index = 0; index < 64; index += 1) {
        const sum1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
        const choice = (e & f) ^ (~e & g);
        const temporary1 = (h + sum1 + choice + SHA256_CONSTANTS[index] + words[index]) >>> 0;
        const sum0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
        const majority = (a & b) ^ (a & c) ^ (b & c);
        const temporary2 = (sum0 + majority) >>> 0;
        h = g;
        g = f;
        f = e;
        e = (d + temporary1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temporary1 + temporary2) >>> 0;
      }
      hash[0] = (hash[0] + a) >>> 0;
      hash[1] = (hash[1] + b) >>> 0;
      hash[2] = (hash[2] + c) >>> 0;
      hash[3] = (hash[3] + d) >>> 0;
      hash[4] = (hash[4] + e) >>> 0;
      hash[5] = (hash[5] + f) >>> 0;
      hash[6] = (hash[6] + g) >>> 0;
      hash[7] = (hash[7] + h) >>> 0;
    }
    return Array.from(hash, word => word.toString(16).padStart(8, '0')).join('');
  }

  function taskContentHash(value) {
    return sha256Text(canonicalTaskContent(value));
  }

  function validateAiTaskContent(value) {
    if (value === null || value === undefined || Array.isArray(value)) {
      return { ok: false, diagnostics: ['Task content must be a non-null object or string.'] };
    }
    if (!isPlainObject(value) && typeof value !== 'string') {
      return { ok: false, diagnostics: ['Task content must be a non-null object or string.'] };
    }
    return { ok: true, diagnostics: [] };
  }

  function normalizeAiTaskRegistry(value) {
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

  function resolveEffectiveAiTask(worldPackage, taskName) {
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
    if (fallback) {
      return {
        ok: true,
        task: fallback,
        diagnostics: [`${normalizedTaskName} is absent from the world package; framework compatibility fallback selected.`],
        blocking: false
      };
    }
    return {
      ok: false,
      task: null,
      diagnostics: [`No world-package Task or framework fallback exists for ${normalizedTaskName}.`],
      blocking: false
    };
  }

  return {
    CORE_TASK_NAMES,
    FRAMEWORK_FALLBACK_CONTENT,
    canonicalTaskContent,
    clone,
    isPlainObject,
    normalizeAiTaskRegistry,
    resolveEffectiveAiTask,
    sha256Text,
    taskContentHash,
    validateAiTaskContent
  };
});
