import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import { listCodexGenerationModels, normalizeCodexModelCatalog } from '../scripts/codex-model-catalog.mjs';

test('Codex catalog keeps visible text models and their own reasoning levels', () => {
  const catalog = normalizeCodexModelCatalog([
    { id: 'gpt-6-sol', model: 'gpt-6-sol', displayName: 'GPT-6 Sol', isDefault: true,
      supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'max' }] },
    { id: 'gpt-6-luna', displayName: 'GPT-6 Luna',
      supportedReasoningEfforts: [{ reasoningEffort: 'minimal' }, { reasoningEffort: 'medium' }],
      defaultReasoningEffort: 'medium' },
    { id: 'hidden', hidden: true, supportedReasoningEfforts: [{ reasoningEffort: 'low' }] },
    { id: 'image-only', inputModalities: ['image'], supportedReasoningEfforts: [{ reasoningEffort: 'low' }] }
  ]);
  assert.deepEqual(catalog.models.map(model => model.id), ['gpt-6-sol', 'gpt-6-luna']);
  assert.deepEqual(catalog.models[0].reasoningEfforts, ['low', 'max']);
  assert.equal(catalog.models[1].defaultReasoningEffort, 'medium');
  assert.equal(catalog.defaultModel, 'gpt-6-sol');
  assert.equal(catalog.auxiliaryDefaultModel, 'gpt-6-luna');
});

test('Codex app-server listing initializes once and follows model pages', async () => {
  const requests = [];
  let child;
  const spawnProcess = (_command, args) => {
    assert.deepEqual(args, ['app-server']);
    child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => { child.emit('close', 0); };
    child.stdin = new Writable({ write(chunk, _encoding, done) {
      const request = JSON.parse(String(chunk));
      requests.push(request);
      if (request.method === 'initialize') queueMicrotask(() => child.stdout.write(JSON.stringify({ id: request.id, result: {} }) + '\n'));
      if (request.method === 'model/list') {
        const second = Boolean(request.params.cursor);
        queueMicrotask(() => child.stdout.write(JSON.stringify({ id: request.id, result: {
          data: [{ id: second ? 'gpt-6-luna' : 'gpt-6-sol',
            supportedReasoningEfforts: [{ reasoningEffort: 'medium' }] }],
          nextCursor: second ? null : 'page-2'
        } }) + '\n'));
      }
      done();
    } });
    return child;
  };
  const catalog = await listCodexGenerationModels({ executable: 'mock-codex', spawnProcess, timeoutMs: 1000 });
  assert.deepEqual(catalog.models.map(model => model.id), ['gpt-6-sol', 'gpt-6-luna']);
  assert.deepEqual(requests.map(request => request.method), ['initialize', 'initialized', 'model/list', 'model/list']);
  assert.equal(requests[3].params.cursor, 'page-2');
});
