import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createAiBridge } from '../scripts/ai-bridge.mjs';
import { runCodexProcess, callStrictJsonMessages } from '../scripts/ai-narrative-smoke.mjs';

test('shutdown cancels an active narrative instead of waiting for generation', async () => {
  let ready;
  let cancelled = false;
  const started = new Promise(resolve => { ready = resolve; });
  const bridge = createAiBridge({ port: 0, logError: () => {},
    narrate: (_brief, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => { cancelled = true; reject(signal.reason); }, { once: true });
      ready();
    })
  });
  const address = await bridge.listen();
  const base = 'http://' + address.host + ':' + address.port;
  try {
    const request = fetch(base + '/narrate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenarioId: 'shopping' })
    });
    await started;
    assert.equal((await fetch(base + '/service/shutdown', { method: 'POST' })).status, 200);
    assert.equal(cancelled, true);
    const response = await request;
    assert.equal(response.status, 499);
    const result = await response.json();
    assert.equal(result.ok, false);
    assert.equal(result.code, 'request-cancelled');
    assert.equal(result.narrativeDraftAccepted, undefined);
    assert.equal(result.draft, undefined);
  } finally { await bridge.close(); }
});

test('provider HTTP request receives cancellation through strict JSON generation', async () => {
  const names = ['AI_BACKEND', 'AI_API_URL', 'AI_API_KEY', 'AI_MODEL'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  let ready;
  let disconnected;
  const started = new Promise(resolve => { ready = resolve; });
  const closed = new Promise(resolve => { disconnected = resolve; });
  const server = http.createServer((request, response) => {
    request.resume();
    response.on('close', disconnected);
    ready();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  Object.assign(process.env, { AI_BACKEND: 'api', AI_API_URL: 'http://127.0.0.1:' + server.address().port,
    AI_API_KEY: 'test-only', AI_MODEL: 'fixture' });
  try {
    const controller = new AbortController();
    const pending = callStrictJsonMessages([{ role: 'user', content: 'fixture' }], { signal: controller.signal });
    const rejected = assert.rejects(pending, { name: 'AbortError' });
    await started;
    controller.abort();
    await rejected;
    await closed;
  } finally {
    for (const name of names) { if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name]; }
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('Codex cancellation terminates the owned process and its child process', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'tas-cancel-'));
  const pidFile = path.join(directory, 'child.json');
  const controller = new AbortController();
  const script = [
    "const {spawn}=require('node:child_process');",
    "const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{windowsHide:true,stdio:'ignore'});",
    "require('node:fs').writeFileSync(process.argv[1],JSON.stringify({parent:process.pid,child:child.pid}));",
    "process.stdin.resume();setInterval(()=>{},1000);"
  ].join('');
  let pids;
  try {
    const pending = runCodexProcess(process.execPath, ['-e', script, pidFile], '', directory, 10000, controller.signal);
    const rejected = assert.rejects(pending, { name: 'AbortError' });
    for (let attempt = 0; attempt < 200; attempt += 1) {
      try { pids = JSON.parse(await fs.readFile(pidFile, 'utf8')); break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.ok(pids, 'process fixture started');
    controller.abort();
    await rejected;
    for (const pid of Object.values(pids)) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  } finally {
    controller.abort();
    await fs.rm(pidFile, { force: true });
    await fs.rmdir(directory);
  }
});

test('immediate cancellation handles a prompt pipe closing during process startup', async () => {
  const controller = new AbortController();
  const pending = runCodexProcess(process.execPath, ['-e', 'setInterval(()=>{},1000)'], 'prompt'.repeat(100000), os.tmpdir(), 10000, controller.signal);
  const rejected = assert.rejects(pending, { name: 'AbortError' });
  controller.abort();
  await rejected;
});

test('Narrator cancellation rejects before a usable fallback or regeneration can be returned', async () => {
  const { generateValidatedNarrative } = await import('../scripts/ai-bridge.mjs');
  for (const mode of ['before-start', 'in-flight', 'late-result', 'regeneration', 'provider-abort']) {
    const controller = new AbortController();
    const reason = new Error('fixture turn cancelled');
    let calls = 0;
    if (mode === 'before-start') controller.abort(reason);
    const pending = generateValidatedNarrative(async () => {
      calls += 1;
      if (mode === 'provider-abort') throw new DOMException('provider cancelled', 'AbortError');
      if (mode === 'in-flight') {
        controller.abort(reason);
        throw reason;
      }
      if (mode === 'regeneration' && calls === 1) return { draft: { blocks: [], evidence: {} } };
      controller.abort(reason);
      return { draft: { blocks: [{ id: 'b1', type: 'narration', text: 'The door remains closed.', characterActions: [] }], evidence: {} } };
    }, {}, { signal: controller.signal });
    await assert.rejects(pending, mode === 'provider-abort' ? { name: 'AbortError' } : error => error === reason);
    assert.equal(calls, mode === 'before-start' ? 0 : mode === 'regeneration' ? 2 : 1);
  }
});
