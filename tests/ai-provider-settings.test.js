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
  'AGENT_PLATFORM_MODE',
  'AGENT_PLATFORM_API_KEY',
  'AGENT_PLATFORM_MODEL',
  'AGENT_PLATFORM_PROJECT',
  'AGENT_PLATFORM_LOCATION',
  'AGENT_PLATFORM_THINKING_LEVEL',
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
      agentPlatform: {
        mode: 'standard',
        apiKeyConfigured: true,
        model: 'agent-test-model',
        project: 'fixture-project',
        location: 'global',
        thinkingLevel: 'low'
      },
      genericApiConfigured: true
    });
    assert.doesNotMatch(JSON.stringify(body), /fixture-secret|agent-secret|generic-secret/);
  }, {
    initialEnv: {
      AI_BACKEND: 'gemini',
      GEMINI_API_KEY: 'fixture-secret',
      GEMINI_MODEL: 'gemini-test-model',
      GEMINI_REASONING_EFFORT: 'test-effort',
      AGENT_PLATFORM_MODE: 'standard',
      AGENT_PLATFORM_API_KEY: 'agent-secret',
      AGENT_PLATFORM_MODEL: 'agent-test-model',
      AGENT_PLATFORM_PROJECT: 'fixture-project',
      AGENT_PLATFORM_LOCATION: 'global',
      AGENT_PLATFORM_THINKING_LEVEL: 'low',
      AI_API_URL: 'https://example.invalid',
      AI_API_KEY: 'generic-secret',
      AI_MODEL: 'generic-model'
    }
  });
});

test('POST Gemini with a new key persists settings, preserves unrelated lines, and applies immediately', async () => {
  const codexPath = ['C:', '\\\\codex.exe'].join('');
  const source = `# keep this comment\r\nAI_BACKEND=codex\r\nAI_CODEX_PATH=${codexPath}\r\nAI_API_URL=https://example.invalid\r\nCUSTOM_VALUE=keep-me\r\n`;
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

test('POST Agent Platform Express persists native settings and preserves hidden Standard values', async () => {
  const source = '# keep agent comment\r\nAI_BACKEND=codex\r\nAGENT_PLATFORM_PROJECT=old-project\r\nAGENT_PLATFORM_LOCATION=europe-west4\r\nCUSTOM_VALUE=keep-me\r\n';
  await withSettingsBridge(source, async ({ baseUrl, envLocalPath }) => {
    const { response, body } = await postSettings(baseUrl, {
      backend: 'agent-platform',
      agentPlatform: {
        mode: 'express',
        apiKey: 'fixed-agent-key',
        model: 'gemini-2.5-flash',
        project: '',
        location: '',
        thinkingLevel: ''
      }
    });
    assert.equal(response.status, 200);
    assert.equal(body.backend, 'agent-platform');
    assert.deepEqual(body.agentPlatform, {
      mode: 'express',
      apiKeyConfigured: true,
      model: 'gemini-2.5-flash',
      project: 'old-project',
      location: 'europe-west4',
      thinkingLevel: null
    });
    assert.doesNotMatch(JSON.stringify(body), /fixed-agent-key/);
    assert.equal(process.env.AGENT_PLATFORM_API_KEY, 'fixed-agent-key');
    const saved = fs.readFileSync(envLocalPath, 'utf8');
    assert.match(saved, /^# keep agent comment\r\n/);
    assert.match(saved, /CUSTOM_VALUE=keep-me\r\n/);
    assert.match(saved, /AGENT_PLATFORM_PROJECT=old-project\r\n/);
    assert.match(saved, /AGENT_PLATFORM_LOCATION=europe-west4\r\n/);
    assert.match(saved, /AGENT_PLATFORM_MODE=express\r\n/);
    assert.match(saved, /AGENT_PLATFORM_MODEL=gemini-2\.5-flash\r\n/);
  }, { initialEnv: { AI_BACKEND: 'codex' } });
});

test('POST Agent Platform Standard persists project, location, model, and thinking level', async () => {
  await withSettingsBridge('AI_BACKEND=codex\n', async ({ baseUrl, envLocalPath }) => {
    const { response, body } = await postSettings(baseUrl, {
      backend: 'agent-platform',
      agentPlatform: {
        mode: 'standard',
        apiKey: 'fixed-standard-key',
        model: 'gemini-3-flash-preview',
        project: 'test-project',
        location: 'global',
        thinkingLevel: 'medium'
      }
    });
    assert.equal(response.status, 200);
    assert.equal(body.agentPlatform.mode, 'standard');
    assert.equal(body.agentPlatform.project, 'test-project');
    assert.equal(body.agentPlatform.location, 'global');
    assert.equal(body.agentPlatform.thinkingLevel, 'medium');
    const saved = fs.readFileSync(envLocalPath, 'utf8');
    for (const line of [
      'AGENT_PLATFORM_MODE=standard',
      'AGENT_PLATFORM_MODEL=gemini-3-flash-preview',
      'AGENT_PLATFORM_PROJECT=test-project',
      'AGENT_PLATFORM_LOCATION=global',
      'AGENT_PLATFORM_THINKING_LEVEL=medium'
    ]) assert.match(saved, new RegExp(line));
  }, { initialEnv: { AI_BACKEND: 'codex' } });
});

test('invalid active Agent Platform settings fail atomically without changing backend or secrets', async () => {
  const source = 'AI_BACKEND=codex\nAGENT_PLATFORM_API_KEY=fixed-old-agent-key\nAGENT_PLATFORM_MODEL=old-model\n';
  await withSettingsBridge(source, async ({ baseUrl, envLocalPath }) => {
    const beforeEnv = Object.fromEntries(MANAGED_KEYS.map(key => [key, process.env[key]]));
    const missingLocation = await postSettings(baseUrl, {
      backend: 'agent-platform',
      agentPlatform: {
        mode: 'standard',
        model: 'new-model',
        project: 'new-project',
        location: '',
        thinkingLevel: ''
      }
    });
    assert.equal(missingLocation.response.status, 400);
    assert.match(missingLocation.body.error, /requires a project and location/);
    assert.equal(fs.readFileSync(envLocalPath, 'utf8'), source);
    assert.deepEqual(Object.fromEntries(MANAGED_KEYS.map(key => [key, process.env[key]])), beforeEnv);
  }, {
    initialEnv: {
      AI_BACKEND: 'codex',
      AGENT_PLATFORM_API_KEY: 'fixed-old-agent-key',
      AGENT_PLATFORM_MODEL: 'old-model'
    }
  });

  await withSettingsBridge('AI_BACKEND=codex\n', async ({ baseUrl, envLocalPath }) => {
    const before = fs.readFileSync(envLocalPath, 'utf8');
    const { response, body } = await postSettings(baseUrl, {
      backend: 'agent-platform',
      agentPlatform: { mode: 'express', model: 'new-model', thinkingLevel: '' }
    });
    assert.equal(response.status, 400);
    assert.match(body.error, /API key is required/);
    assert.equal(fs.readFileSync(envLocalPath, 'utf8'), before);
    assert.equal(process.env.AI_BACKEND, 'codex');
  }, { initialEnv: { AI_BACKEND: 'codex', AGENT_PLATFORM_API_KEY: '' } });
});

test('Agent Platform key clearing follows active-provider credential invariants', async () => {
  const source = 'AI_BACKEND=agent-platform\nAGENT_PLATFORM_MODE=express\nAGENT_PLATFORM_API_KEY=fixed-active-agent-key\nAGENT_PLATFORM_MODEL=agent-model\n';
  await withSettingsBridge(source, async ({ baseUrl, envLocalPath }) => {
    const before = fs.readFileSync(envLocalPath, 'utf8');
    const active = await postSettings(baseUrl, {
      backend: 'agent-platform',
      agentPlatform: {
        clearApiKey: true,
        mode: 'express',
        model: 'agent-model',
        thinkingLevel: ''
      }
    });
    assert.equal(active.response.status, 400);
    assert.match(active.body.error, /API key is required while Agent Platform is the active backend/);
    assert.doesNotMatch(JSON.stringify(active.body), /fixed-active-agent-key/);
    assert.equal(fs.readFileSync(envLocalPath, 'utf8'), before);
  }, {
    initialEnv: {
      AI_BACKEND: 'agent-platform',
      AGENT_PLATFORM_MODE: 'express',
      AGENT_PLATFORM_API_KEY: 'fixed-active-agent-key',
      AGENT_PLATFORM_MODEL: 'agent-model'
    }
  });

  await withSettingsBridge('AI_BACKEND=codex\nAGENT_PLATFORM_API_KEY=fixed-inactive-agent-key\nAGENT_PLATFORM_MODEL=agent-model\n', async ({ baseUrl, envLocalPath }) => {
    const inactive = await postSettings(baseUrl, {
      backend: 'codex',
      agentPlatform: { clearApiKey: true }
    });
    assert.equal(inactive.response.status, 200);
    assert.equal(inactive.body.agentPlatform.apiKeyConfigured, false);
    assert.doesNotMatch(fs.readFileSync(envLocalPath, 'utf8'), /AGENT_PLATFORM_API_KEY/);
    assert.equal(process.env.AGENT_PLATFORM_API_KEY, undefined);
  });
});

test('switching among Codex and Gemini preserves Agent Platform configuration', async () => {
  const source = [
    'AI_BACKEND=agent-platform',
    'AGENT_PLATFORM_MODE=standard',
    'AGENT_PLATFORM_API_KEY=fixed-preserved-agent-key',
    'AGENT_PLATFORM_MODEL=agent-preserved',
    'AGENT_PLATFORM_PROJECT=preserved-project',
    'AGENT_PLATFORM_LOCATION=global',
    'AGENT_PLATFORM_THINKING_LEVEL=high',
    'GEMINI_API_KEY=fixed-gemini-key',
    'GEMINI_MODEL=gemini-preserved',
    ''
  ].join('\n');
  await withSettingsBridge(source, async ({ baseUrl, envLocalPath }) => {
    const codex = await postSettings(baseUrl, { backend: 'codex' });
    assert.equal(codex.response.status, 200);
    const gemini = await postSettings(baseUrl, {
      backend: 'gemini',
      gemini: { model: 'gemini-preserved', reasoningEffort: '' }
    });
    assert.equal(gemini.response.status, 200);
    const saved = fs.readFileSync(envLocalPath, 'utf8');
    for (const line of [
      'AGENT_PLATFORM_API_KEY=fixed-preserved-agent-key',
      'AGENT_PLATFORM_MODEL=agent-preserved',
      'AGENT_PLATFORM_PROJECT=preserved-project',
      'AGENT_PLATFORM_LOCATION=global',
      'AGENT_PLATFORM_THINKING_LEVEL=high'
    ]) assert.match(saved, new RegExp(line));
  }, {
    initialEnv: {
      AI_BACKEND: 'agent-platform',
      AGENT_PLATFORM_MODE: 'standard',
      AGENT_PLATFORM_API_KEY: 'fixed-preserved-agent-key',
      AGENT_PLATFORM_MODEL: 'agent-preserved',
      AGENT_PLATFORM_PROJECT: 'preserved-project',
      AGENT_PLATFORM_LOCATION: 'global',
      AGENT_PLATFORM_THINKING_LEVEL: 'high',
      GEMINI_API_KEY: 'fixed-gemini-key',
      GEMINI_MODEL: 'gemini-preserved'
    }
  });
});

test('current generic API backend remains valid during inactive credential actions', async () => {
  const source = 'AI_BACKEND=api\nAI_API_URL=https://example.invalid\nAI_API_KEY=fixed-generic-key\nAI_MODEL=generic-model\nAGENT_PLATFORM_API_KEY=fixed-agent-key\n';
  await withSettingsBridge(source, async ({ baseUrl, envLocalPath }) => {
    const cleared = await postSettings(baseUrl, {
      backend: 'api',
      agentPlatform: { clearApiKey: true }
    });
    assert.equal(cleared.response.status, 200);
    assert.equal(cleared.body.backend, 'api');
    assert.doesNotMatch(fs.readFileSync(envLocalPath, 'utf8'), /AGENT_PLATFORM_API_KEY/);
    assert.match(fs.readFileSync(envLocalPath, 'utf8'), /AI_API_KEY=fixed-generic-key/);
  }, {
    initialEnv: {
      AI_BACKEND: 'api',
      AI_API_URL: 'https://example.invalid',
      AI_API_KEY: 'fixed-generic-key',
      AI_MODEL: 'generic-model',
      AGENT_PLATFORM_API_KEY: 'fixed-agent-key'
    }
  });

  await withSettingsBridge('AI_BACKEND=codex\n', async ({ baseUrl, envLocalPath }) => {
    const before = fs.readFileSync(envLocalPath, 'utf8');
    const invalid = await postSettings(baseUrl, { backend: 'api' });
    assert.equal(invalid.response.status, 400);
    assert.match(invalid.body.error, /requires AI_API_URL/);
    assert.equal(fs.readFileSync(envLocalPath, 'utf8'), before);
    assert.equal(process.env.AI_BACKEND, 'codex');
  }, { initialEnv: { AI_BACKEND: 'codex', AI_API_URL: '', AI_API_KEY: '', AI_MODEL: '' } });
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
