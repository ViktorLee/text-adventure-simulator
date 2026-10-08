import { spawn } from 'node:child_process';
import os from 'node:os';
import readline from 'node:readline';
import { resolveCodexExecutable } from './ai-narrative-smoke.mjs';

const EFFORTS = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']);

export function normalizeCodexModelCatalog(entries) {
  const seen = new Set();
  const models = [];
  for (const entry of Array.isArray(entries) ? entries : []) {
    const id = String(entry?.model || entry?.id || '').trim();
    if (entry?.hidden || !/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(id) || seen.has(id)) continue;
    if (Array.isArray(entry.inputModalities) && !entry.inputModalities.includes('text')) continue;
    const reasoningEfforts = [...new Set((Array.isArray(entry.supportedReasoningEfforts) ? entry.supportedReasoningEfforts : [])
      .map(option => typeof option === 'string' ? option : option?.reasoningEffort)
      .filter(effort => EFFORTS.has(effort)))];
    if (!reasoningEfforts.length) continue;
    seen.add(id);
    models.push({
      id,
      label: String(entry.displayName || id).trim().slice(0, 100) || id,
      reasoningEfforts,
      defaultReasoningEffort: reasoningEfforts.includes(entry.defaultReasoningEffort)
        ? entry.defaultReasoningEffort : reasoningEfforts[0],
      isDefault: entry.isDefault === true
    });
  }
  if (!models.length) throw new Error('Codex did not return any selectable text generation models.');
  const defaultModel = models.find(model => model.isDefault)?.id || models[0].id;
  const auxiliaryDefaultModel = ['gpt-6-luna', 'gpt-5.6-luna', defaultModel]
    .find(id => models.some(model => model.id === id));
  return { ok: true, discovery: 'codex-app-server', defaultModel, auxiliaryDefaultModel, models };
}

export async function listCodexGenerationModels({
  executable = resolveCodexExecutable,
  spawnProcess = spawn,
  timeoutMs = 15000
} = {}) {
  const command = typeof executable === 'function' ? await executable() : executable;
  return new Promise((resolve, reject) => {
    const child = spawnProcess(command, ['app-server'], {
      cwd: os.tmpdir(),
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, NO_COLOR: '1' }
    });
    const output = readline.createInterface({ input: child.stdout });
    const entries = [];
    let settled = false;
    let requestId = 1;
    let pages = 0;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      output.close();
      child.kill();
      if (error) reject(error);
      else resolve(value);
    };
    const send = message => child.stdin.write(JSON.stringify(message) + '\n');
    const timer = setTimeout(() => finish(new Error('Codex model list timed out.')), timeoutMs);
    child.stderr?.resume();
    child.stdin?.on('error', error => finish(new Error('Codex app-server input failed: ' + error.message)));
    child.on('error', error => finish(new Error('Codex app-server could not start: ' + error.message)));
    child.on('close', () => finish(new Error('Codex app-server closed before returning models.')));
    output.on('line', line => {
      if (settled) return;
      if (line.length > 1024 * 1024) return finish(new Error('Codex model response was too large.'));
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message.id !== requestId) return;
      if (message.error) return finish(new Error('Codex model list failed: ' + String(message.error.message || 'unknown error')));
      if (requestId === 1) {
        send({ method: 'initialized', params: {} });
        requestId = 2;
        send({ method: 'model/list', id: requestId, params: { limit: 100, includeHidden: false } });
        return;
      }
      const result = message.result;
      if (!Array.isArray(result?.data)) return finish(new Error('Codex returned an invalid model list.'));
      entries.push(...result.data);
      if (result.nextCursor) {
        if (++pages >= 10) return finish(new Error('Codex model list exceeded the page limit.'));
        requestId += 1;
        send({ method: 'model/list', id: requestId, params: {
          limit: 100, includeHidden: false, cursor: result.nextCursor
        } });
      } else {
        try { finish(null, normalizeCodexModelCatalog(entries)); }
        catch (error) { finish(error); }
      }
    });
    send({ method: 'initialize', id: requestId, params: {
      clientInfo: { name: 'text_adventure_simulator', title: 'Text Adventure Simulator', version: '0.10.1' }
    } });
  });
}
