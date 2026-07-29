const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MANAGED_KEYS = [
  'AI_BACKEND',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'GEMINI_REASONING_EFFORT',
  'AI_API_URL',
  'AI_API_KEY',
  'AI_MODEL'
];

async function withSettingsBridge(initialSource, run, options = {}) {
  const { createAiBridge } = await import('../scripts/ai-bridge.mjs');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-ai-settings-'));
  const envLocalPath = path.join(directory, '.env.local');
  if (initialSource != null) fs.writeFileSync(envLocalPath, initialSource, 'utf8');
  const previousEnv = Object.fromEntries(MANAGED_KEYS.map(key => [key, process.env[key]]));
  Object.assign(process.env, options.initialEnv || {});
  const bridge = createAiBridge({
    port: 0,
    envLocalPath,
    settingsFileOps: options.settingsFileOps
  });
  const address = await bridge.listen();
  const baseUrl = `http://${address.host}:${address.port}`;
  try {
    await run({ baseUrl, envLocalPath });
  } finally {
    await bridge.close();
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value == null) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

async function postSettings(baseUrl, payload) {
  const response = await fetch(`${baseUrl}/settings/ai`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return { response, body: await response.json() };
}

test('GET AI settings returns safe provider configuration without secrets', async () => {
  await withSettingsBridge('', async ({ baseUrl }) => {
    const body = await fetch(`${baseUrl}/settings/ai`).then(response => response.json());
    assert.deepEqual(body, {
      ok: true,
      backend: 'gemini',
      gemini: {
        apiKeyConfigured: true,
        model: 'gemini-test-model',
        reasoningEffort: 'test-effort'
      },
      genericApiConfigured: true
    });
    assert.doesNotMatch(JSON.stringify(body), /fixture-secret|generic-secret/);
  }, {
    initialEnv: {
      AI_BACKEND: 'gemini',
      GEMINI_API_KEY: 'fixture-secret',
      GEMINI_MODEL: 'gemini-test-model',
      GEMINI_REASONING_EFFORT: 'test-effort',
      AI_API_URL: 'https://example.invalid',
      AI_API_KEY: 'generic-secret',
      AI_MODEL: 'generic-model'
    }
  });
});

test('POST Gemini with a new key persists settings, preserves unrelated lines, and applies immediately', async () => {
  const source = '# keep this comment\r\nAI_BACKEND=codex\r\nAI_CODEX_PATH=C:\\\\codex.exe\r\nAI_API_URL=https://example.invalid\r\nCUSTOM_VALUE=keep-me\r\n';
  await withSettingsBridge(source, async ({ baseUrl, envLocalPath }) => {
    const { response, body } = await postSettings(baseUrl, {
      backend: 'gemini',
      gemini: { apiKey: 'fixed-fake-key', model: 'gemini-new', reasoningEffort: 'custom' }
    });
    assert.equal(response.status, 200);
    assert.equal(body.backend, 'gemini');
    assert.equal(body.gemini.apiKeyConfigured, true);
    assert.doesNotMatch(JSON.stringify(body), /fixed-fake-key/);
    assert.equal(process.env.AI_BACKEND, 'gemini');
    assert.equal(process.env.GEMINI_API_KEY, 'fixed-fake-key');
    assert.equal(process.env.GEMINI_MODEL, 'gemini-new');
    assert.equal(process.env.GEMINI_REASONING_EFFORT, 'custom');
    const saved = fs.readFileSync(envLocalPath, 'utf8');
    assert.match(saved, /^# keep this comment\r\n/);
    assert.match(saved, /AI_CODEX_PATH=C:\\\\codex\.exe\r\n/);
    assert.match(saved, /AI_API_URL=https:\/\/example\.invalid\r\n/);
    assert.match(saved, /CUSTOM_VALUE=keep-me\r\n/);
    assert.match(saved, /AI_BACKEND=gemini\r\n/);
    assert.match(saved, /GEMINI_API_KEY=fixed-fake-key\r\n/);
  }, { initialEnv: { AI_BACKEND: 'codex' } });
});

test('POST Gemini retains an existing key when apiKey is omitted', async () => {
  await withSettingsBridge('AI_BACKEND=codex\nGEMINI_API_KEY=fixed-existing-key\nGEMINI_MODEL=old-model\n', async ({ baseUrl, envLocalPath }) => {
    const { response } = await postSettings(baseUrl, {
      backend: 'gemini',
      gemini: { model: 'new-model', reasoningEffort: '' }
    });
    assert.equal(response.status, 200);
    assert.match(fs.readFileSync(envLocalPath, 'utf8'), /GEMINI_API_KEY=fixed-existing-key/);
    assert.equal(process.env.GEMINI_API_KEY, 'fixed-existing-key');
    assert.equal(process.env.GEMINI_REASONING_EFFORT, undefined);
  }, { initialEnv: { AI_BACKEND: 'codex' } });
});

test('POST Gemini without a saved or new key returns 400 and keeps backend unchanged', async () => {
  await withSettingsBridge('AI_BACKEND=codex\n', async ({ baseUrl, envLocalPath }) => {
    const before = fs.readFileSync(envLocalPath, 'utf8');
    const { response, body } = await postSettings(baseUrl, {
      backend: 'gemini',
      gemini: { model: 'gemini-test', reasoningEffort: '' }
    });
    assert.equal(response.status, 400);
    assert.match(body.error, /API key is required/);
    assert.equal(fs.readFileSync(envLocalPath, 'utf8'), before);
    assert.equal(process.env.AI_BACKEND, 'codex');
  }, { initialEnv: { AI_BACKEND: 'codex', GEMINI_API_KEY: '' } });
});

test('a non-Gemini active backend can clear the saved key without returning it', async () => {
  await withSettingsBridge('AI_BACKEND=codex\nGEMINI_API_KEY=fixed-clear-key\nGEMINI_MODEL=gemini-test\n', async ({ baseUrl, envLocalPath }) => {
    const { response, body } = await postSettings(baseUrl, {
      backend: 'codex',
      gemini: { clearApiKey: true }
    });
    assert.equal(response.status, 200);
    assert.equal(body.gemini.apiKeyConfigured, false);
    assert.doesNotMatch(JSON.stringify(body), /fixed-clear-key/);
    assert.doesNotMatch(fs.readFileSync(envLocalPath, 'utf8'), /GEMINI_API_KEY/);
    assert.equal(process.env.GEMINI_API_KEY, undefined);
    assert.equal(process.env.AI_BACKEND, 'codex');
  });
});

test('active Gemini rejects clear-only atomically and never returns its key', async () => {
  const source = 'AI_BACKEND=gemini\nGEMINI_API_KEY=fixed-existing-key\nGEMINI_MODEL=gemini-test\n';
  await withSettingsBridge(source, async ({ baseUrl, envLocalPath }) => {
    const before = fs.readFileSync(envLocalPath, 'utf8');
    const { response, body } = await postSettings(baseUrl, {
      backend: 'gemini',
      gemini: { clearApiKey: true, model: 'gemini-test', reasoningEffort: '' }
    });
    assert.equal(response.status, 400);
    assert.match(body.error, /API key is required while Gemini is the active backend/);
    assert.doesNotMatch(JSON.stringify(body), /fixed-existing-key/);
    assert.equal(fs.readFileSync(envLocalPath, 'utf8'), before);
    assert.equal(process.env.AI_BACKEND, 'gemini');
    assert.equal(process.env.GEMINI_API_KEY, 'fixed-existing-key');
    assert.equal(process.env.GEMINI_MODEL, 'gemini-test');
  }, {
    initialEnv: {
      AI_BACKEND: 'gemini',
      GEMINI_API_KEY: 'fixed-existing-key',
      GEMINI_MODEL: 'gemini-test'
    }
  });
});

test('switching to Codex changes only the backend and preserves Gemini configuration', async () => {
  const source = 'AI_BACKEND=gemini\nGEMINI_API_KEY=fixed-preserved-key\nGEMINI_MODEL=gemini-preserved\nGEMINI_REASONING_EFFORT=preserved\n';
  await withSettingsBridge(source, async ({ baseUrl, envLocalPath }) => {
    const { response } = await postSettings(baseUrl, { backend: 'codex' });
    assert.equal(response.status, 200);
    assert.equal(process.env.AI_BACKEND, 'codex');
    const saved = fs.readFileSync(envLocalPath, 'utf8');
    assert.match(saved, /AI_BACKEND=codex/);
    assert.match(saved, /GEMINI_API_KEY=fixed-preserved-key/);
    assert.match(saved, /GEMINI_MODEL=gemini-preserved/);
    assert.match(saved, /GEMINI_REASONING_EFFORT=preserved/);
  });
});

test('failed atomic replacement leaves the original file and process environment intact', async () => {
  const source = '# original\nAI_BACKEND=codex\nGEMINI_API_KEY=fixed-old-key\nGEMINI_MODEL=old-model\n';
  const failingOps = Object.create(fs.promises);
  failingOps.rename = async () => {
    const error = new Error('simulated durable write failure');
    error.code = 'EACCES';
    throw error;
  };
  await withSettingsBridge(source, async ({ baseUrl, envLocalPath }) => {
    const { response, body } = await postSettings(baseUrl, {
      backend: 'gemini',
      gemini: { apiKey: 'fixed-new-key', model: 'new-model', reasoningEffort: '' }
    });
    assert.equal(response.status, 500);
    assert.doesNotMatch(JSON.stringify(body), /fixed-new-key|fixed-old-key/);
    assert.equal(fs.readFileSync(envLocalPath, 'utf8'), source);
    assert.equal(process.env.AI_BACKEND, 'codex');
    assert.equal(process.env.GEMINI_API_KEY, 'fixed-old-key');
    assert.deepEqual(fs.readdirSync(path.dirname(envLocalPath)), ['.env.local']);
  }, {
    initialEnv: {
      AI_BACKEND: 'codex',
      GEMINI_API_KEY: 'fixed-old-key',
      GEMINI_MODEL: 'old-model'
    },
    settingsFileOps: failingOps
  });
});
