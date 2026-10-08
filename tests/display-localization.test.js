const test = require('node:test');
const assert = require('node:assert/strict');
const displayLocalization = require('../src/runtime/display-localization.js');

function memoryStorage(initial) {
  const values = new Map(Object.entries(initial || {}));
  let writes = 0;
  return {
    values,
    get writes() { return writes; },
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { writes += 1; values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

function translator(prefix) {
  return async ({ entries }) => ({
    translations: entries.map(entry => ({ id: entry.id, text: prefix + entry.source }))
  });
}

test('identity follows stable scope, language, kind, and exact source', () => {
  const left = displayLocalization.cacheIdentity({ world: 'harbor', actor: 'mira' }, 'zh-CN', 'Silver Key', 'name');
  const reorderedScope = displayLocalization.cacheIdentity({ actor: 'mira', world: 'harbor' }, 'zh-cn', 'Silver Key', 'name');
  assert.equal(left, reorderedScope);
  assert.notEqual(left, displayLocalization.cacheIdentity({ world: 'harbor', actor: 'mira' }, 'en', 'Silver Key', 'name'));
  assert.notEqual(left, displayLocalization.cacheIdentity({ world: 'harbor', actor: 'mira' }, 'zh-CN', 'Silver Key', 'text'));
  assert.notEqual(left, displayLocalization.cacheIdentity({ world: 'harbor', actor: 'mira' }, 'zh-CN', 'silver Key', 'name'));
});

test('Chinese, numeric text, and builtins bypass the model', async () => {
  let calls = 0;
  const service = displayLocalization.createService({
    translate: async request => {
      calls += 1;
      return { translations: request.entries.map(entry => ({ id: entry.id, text: 'unexpected' })) };
    }
  });

  assert.equal(displayLocalization.needsTranslation('铁钥匙'), false);
  assert.equal(displayLocalization.needsTranslation('0042.5'), false);
  assert.equal(service.lookup({ scope: 'w', source: '体质' }), '体质');
  assert.equal(service.lookup({ scope: 'w', source: '42' }), '42');
  assert.equal(service.lookup({ scope: 'w', source: 'Paladin' }), '圣武士');
  assert.equal(service.lookup({ scope: 'w', source: 'ATTUNEMENT' }), '调谐');
  await service.flush();
  assert.equal(calls, 0);
  assert.equal(service.status().pending, 0);
});

test('source changes invalidate only their own entry and scope ignores package revisions', async () => {
  const storage = memoryStorage({ 'unrelated-user-data': 'keep' });
  const scope = { worldId: 'moon-harbor', actorId: 'mira' };
  const first = displayLocalization.createService({ translate: translator('zh:'), storage });
  const original = { scope, source: 'A silver key', kind: 'name' };
  assert.equal(first.lookup(original), original.source);
  await first.flush();
  assert.equal(first.peek(original), 'zh:A silver key');

  const second = displayLocalization.createService({ translate: translator('next:'), storage });
  assert.equal(second.peek({ scope: { actorId: 'mira', worldId: 'moon-harbor' }, source: original.source, kind: 'name' }), 'zh:A silver key');
  const changed = { scope, source: 'A silver key with a cracked bow', kind: 'name' };
  assert.equal(second.lookup(changed), changed.source);
  assert.equal(second.peek(original), 'zh:A silver key');
  assert.equal(second.status().pending, 1);
  assert.equal(storage.getItem('unrelated-user-data'), 'keep');

  await second.flush();
  assert.equal(second.peek(changed), 'next:A silver key with a cracked bow');
});

test('lookup deduplicates and flush respects batch count and character budget', async () => {
  const calls = [];
  const service = displayLocalization.createService({
    translate: async request => {
      calls.push(request);
      return { translations: request.entries.map(entry => ({ id: entry.id, text: '译:' + entry.source })) };
    }
  });

  for (let index = 0; index < 18; index += 1) {
    const source = 'Field ' + String(index).padStart(2, '0') + ' ' + 'x'.repeat(680);
    assert.equal(service.lookup({ scope: 'one', source }), source);
    assert.equal(service.lookup({ scope: 'one', source }), source);
  }
  assert.equal(service.status().pending, 18);
  await service.flush();

  assert.equal(calls.reduce((sum, call) => sum + call.entries.length, 0), 18);
  assert.ok(calls.every(call => call.entries.length <= 64));
  assert.ok(calls.every(call => call.entries.reduce((sum, entry) => sum + Array.from(entry.source).length, 0) <= 10000));
  assert.equal(service.status().pending, 0);
  assert.equal(service.status().cached, 18);
});

test('a 10,001 to 12,000 character source uses a single bounded request; longer text fails safely', async () => {
  const calls = [];
  const service = displayLocalization.createService({
    translate: async request => {
      calls.push(request);
      return { translations: request.entries.map(entry => ({ id: entry.id, text: 'long translation' })) };
    }
  });
  const bounded = 'A'.repeat(10001);
  const tooLong = 'B'.repeat(12001);

  assert.equal(service.lookup({ scope: 'w', source: bounded }), bounded);
  assert.equal(service.lookup({ scope: 'w', source: tooLong }), tooLong);
  assert.equal(service.status().pending, 1);
  assert.equal(service.status().failed, 1);
  await service.flush();

  assert.equal(calls.length, 1);
  assert.equal(calls[0].entries.length, 1);
  assert.equal(calls[0].entries[0].source.length, 10001);
  assert.equal(service.peek({ scope: 'w', source: bounded }), 'long translation');
  assert.equal(service.peek({ scope: 'w', source: tooLong }), tooLong);
});

test('cache survives service recreation under its dedicated storage key', async () => {
  const storage = memoryStorage({ 'text-adventure-display-localization-v1': '', 'real-session': '{"turn":4}' });
  const first = displayLocalization.createService({ translate: translator('本地化:'), storage });
  first.lookup({ scope: 'world-7', source: 'An old lighthouse', kind: 'text' });
  await first.flush();

  const saved = storage.getItem('text-adventure-display-localization-v1');
  assert.match(saved, /An old lighthouse/);
  assert.equal(storage.getItem('real-session'), '{"turn":4}');

  const second = displayLocalization.createService({ translate: translator('wrong:'), storage });
  assert.equal(second.peek({ scope: 'world-7', source: 'An old lighthouse', kind: 'text' }), '本地化:An old lighthouse');
  assert.equal(second.status().cached, 1);
});

test('entry and byte limits evict older cached translations', async () => {
  const storage = memoryStorage();
  const service = displayLocalization.createService({
    translate: translator('中:'),
    storage,
    maxEntries: 1,
    maxBytes: 4096
  });

  service.lookup({ scope: 'w', source: 'First field' });
  await service.flush();
  service.lookup({ scope: 'w', source: 'Second field' });
  await service.flush();

  assert.equal(service.status().cached, 1);
  assert.equal(service.peek({ scope: 'w', source: 'First field' }), 'First field');
  assert.equal(service.peek({ scope: 'w', source: 'Second field' }), '中:Second field');
  const persisted = JSON.parse(storage.getItem('text-adventure-display-localization-v1'));
  assert.equal(persisted.entries.length, 1);
  assert.equal(persisted.entries[0].source, 'Second field');

  const tiny = displayLocalization.createService({ translate: translator('中:'), storage: memoryStorage(), maxBytes: 16 });
  tiny.lookup({ scope: 'w', source: 'A long enough field' });
  await tiny.flush();
  assert.equal(tiny.status().cached, 0);
});

test('corrupt storage is ignored and storage exceptions do not block translation', async () => {
  const corrupt = memoryStorage({ 'text-adventure-display-localization-v1': '{broken' });
  const service = displayLocalization.createService({ translate: translator('中:'), storage: corrupt });
  assert.equal(service.status().storageFailed, true);
  assert.equal(service.status().cached, 0);
  service.lookup({ scope: 'w', source: 'Keep walking' });
  await service.flush();
  assert.equal(service.peek({ scope: 'w', source: 'Keep walking' }), '中:Keep walking');

  const blocked = {
    getItem() { throw new Error('storage unavailable'); },
    setItem() { throw new Error('quota exceeded'); },
    removeItem() { throw new Error('storage unavailable'); }
  };
  const resilient = displayLocalization.createService({ translate: translator('中:'), storage: blocked });
  resilient.lookup({ scope: 'w', source: 'Still usable' });
  await resilient.flush();
  assert.equal(resilient.peek({ scope: 'w', source: 'Still usable' }), '中:Still usable');
  assert.equal(resilient.status().storageFailed, true);
});

test('failed translations stay cooled down until explicit retry', async () => {
  let calls = 0;
  const service = displayLocalization.createService({
    translate: async request => {
      calls += 1;
      if (calls === 1) throw new Error('temporary provider error');
      return { translations: request.entries.map(entry => ({ id: entry.id, text: '重试成功' })) };
    }
  });

  service.lookup({ scope: 'w', source: 'An iron gate' });
  service.lookup({ scope: 'w', source: 'An iron gate' });
  await service.flush();
  assert.equal(calls, 1);
  assert.equal(service.status().failed, 1);
  assert.equal(service.lookup({ scope: 'w', source: 'An iron gate' }), 'An iron gate');
  assert.equal(service.status().pending, 0);
  await service.retry();
  assert.equal(calls, 2);
  assert.equal(service.status().failed, 0);
  assert.equal(service.peek({ scope: 'w', source: 'An iron gate' }), '重试成功');
});

test('clear invalidates an in-flight response and removes only the display cache', async () => {
  const storage = memoryStorage({ 'another-app-key': 'leave me' });
  let resolveTranslation;
  const service = displayLocalization.createService({
    storage,
    translate: request => new Promise(resolve => {
      resolveTranslation = () => resolve({
        translations: request.entries.map(entry => ({ id: entry.id, text: 'must not return' }))
      });
    })
  });

  service.lookup({ scope: 'w', source: 'In-flight phrase' });
  const flushing = service.flush();
  await Promise.resolve();
  assert.equal(service.status().active, 1);

  service.clear();
  assert.equal(service.status().cached, 0);
  assert.equal(service.status().pending, 0);
  assert.equal(storage.getItem('text-adventure-display-localization-v1'), null);
  assert.equal(storage.getItem('another-app-key'), 'leave me');
  resolveTranslation();
  await flushing;

  assert.equal(service.status().cached, 0);
  assert.equal(service.peek({ scope: 'w', source: 'In-flight phrase' }), 'In-flight phrase');
});

test('only unique string responses are cached; invalid rows fail individually', async () => {
  let calls = 0;
  const service = displayLocalization.createService({
    translate: async ({ entries }) => {
      calls += 1;
      if (calls > 1) return { translations: entries.map(entry => ({ id: entry.id, text: 'fixed' })) };
      return {
        translations: [
          { id: entries[0].id, text: 'valid' },
          { id: entries[1].id, text: 'duplicate A' },
          { id: entries[1].id, text: 'duplicate B' },
          { id: entries[2].id, text: 3 }
        ]
      };
    }
  });
  const rows = ['First phrase', 'Second phrase', 'Third phrase', 'Missing phrase'];
  for (const source of rows) service.lookup({ scope: 'w', source });
  await service.flush();

  assert.equal(service.status().cached, 1);
  assert.equal(service.status().failed, 3);
  assert.equal(service.peek({ scope: 'w', source: rows[0] }), 'valid');
  for (const source of rows.slice(1)) assert.equal(service.peek({ scope: 'w', source }), source);

  await service.retry();
  assert.equal(service.status().failed, 0);
  assert.equal(service.status().cached, 4);
});

test('same-source names are scope isolated and name translations feed later same-scope batches', async () => {
  const requests = [];
  const service = displayLocalization.createService({
    translate: async request => {
      requests.push(request);
      return {
        translations: request.entries.map(entry => ({
          id: entry.id,
          text: entry.kind === 'name' ? '阿登' : '译文'
        }))
      };
    }
  });

  service.lookup({ scope: 'world-a', source: 'Arden', kind: 'name' });
  await service.flush();
  service.lookup({ scope: 'world-a', source: 'Arden guards the bridge.', kind: 'text' });
  await service.flush();
  assert.deepEqual(requests[1].terminology, [{ source: 'Arden', target: '阿登' }]);

  service.lookup({ scope: 'world-b', source: 'Arden guards the bridge.', kind: 'text' });
  assert.equal(service.status().pending, 1);
  await service.flush();
  assert.deepEqual(requests[2].terminology, []);
  assert.equal(requests[2].entries[0].source, 'Arden guards the bridge.');
  assert.notEqual(
    displayLocalization.cacheIdentity('world-a', 'zh-CN', 'Arden', 'name'),
    displayLocalization.cacheIdentity('world-b', 'zh-CN', 'Arden', 'name')
  );
});

test('onChange reports state changes without firing for cache hits', async () => {
  let updates = 0;
  const service = displayLocalization.createService({
    translate: translator('中:'),
    onChange() { updates += 1; }
  });
  const descriptor = { scope: 'w', source: 'A quiet harbor' };

  service.lookup(descriptor);
  const afterQueue = updates;
  service.lookup(descriptor);
  assert.equal(updates, afterQueue);
  await service.flush();
  const afterFlush = updates;
  assert.equal(service.lookup(descriptor), '中:A quiet harbor');
  assert.equal(service.peek(descriptor), '中:A quiet harbor');
  assert.equal(updates, afterFlush);
});


test('mixed Chinese and English display text queues while pure Chinese and opaque tokens skip', async () => {
  const sent = [];
  const service = displayLocalization.createService({
    translate: async request => {
      sent.push(request);
      return { translations: request.entries.map(entry => ({ id: entry.id, text: '译:' + entry.source })) };
    }
  });
  const chinese = '在《Dungeons and Dragons》中准备冒险';
  const meta = 'Brennan · 当前可用';

  assert.equal(displayLocalization.needsTranslation('在港口准备冒险'), false);
  assert.equal(displayLocalization.needsTranslation('0042.5'), false);
  assert.equal(displayLocalization.needsTranslation('example.com'), false);
  assert.equal(displayLocalization.needsTranslation('src/runtime/display-localization.js'), false);
  assert.equal(displayLocalization.needsTranslation('player_42'), false);
  assert.equal(displayLocalization.needsTranslation(chinese), true);
  assert.equal(displayLocalization.needsTranslation(meta), true);
  assert.equal(service.lookup({ scope: 'ui', source: '在港口准备冒险' }), '在港口准备冒险');
  service.lookup({ scope: 'ui', source: chinese });
  service.lookup({ scope: 'ui', source: meta });
  assert.equal(service.status().pending, 2);
  await service.flush();
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].entries.map(entry => entry.source), [chinese, meta]);
});

test('one provider batch causes one persistent cache write', async () => {
  const storage = memoryStorage();
  const service = displayLocalization.createService({ translate: translator('中:'), storage });
  for (let index = 0; index < 10; index += 1) {
    service.lookup({ scope: 'w', source: 'Phrase ' + index });
  }
  await service.flush();
  assert.equal(service.status().cached, 10);
  assert.equal(storage.writes, 1);
});

test('lookup during an active request deduplicates even when onChange re-enters', async () => {
  const descriptor = { scope: 'w', source: 'The same phrase' };
  let service;
  let resolveRequest;
  let providerCalls = 0;
  let reentered = false;
  service = displayLocalization.createService({
    translate: request => {
      providerCalls += 1;
      return new Promise(resolve => {
        resolveRequest = () => resolve({
          translations: request.entries.map(entry => ({ id: entry.id, text: 'done' }))
        });
      });
    },
    onChange(status) {
      if (!reentered && status.active > 0) {
        reentered = true;
        service.lookup(descriptor);
      }
    }
  });

  service.lookup(descriptor);
  const flushing = service.flush();
  await Promise.resolve();
  assert.equal(providerCalls, 1);
  assert.equal(service.status().pending, 0);
  service.lookup(descriptor);
  assert.equal(service.status().pending, 0);
  resolveRequest();
  await flushing;
  assert.equal(providerCalls, 1);
  assert.equal(service.peek(descriptor), 'done');
});

test('clear lets the same descriptor queue again and blocks the old result', async () => {
  const descriptor = { scope: 'w', source: 'A phrase in flight' };
  const resolvers = [];
  let calls = 0;
  const service = displayLocalization.createService({
    translate: request => new Promise(resolve => {
      calls += 1;
      const text = calls === 1 ? 'stale' : 'fresh';
      resolvers.push(() => resolve({
        translations: request.entries.map(entry => ({ id: entry.id, text }))
      }));
    })
  });

  service.lookup(descriptor);
  const flushing = service.flush();
  await Promise.resolve();
  assert.equal(resolvers.length, 1);
  service.clear();
  service.lookup(descriptor);
  assert.equal(service.status().pending, 1);
  service.flush();
  resolvers[0]();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(resolvers.length, 2);
  resolvers[1]();
  await flushing;

  assert.equal(calls, 2);
  assert.equal(service.status().failed, 0);
  assert.equal(service.peek(descriptor), 'fresh');
});

test('blank and oversized provider strings are rejected without hiding the source', async () => {
  let calls = 0;
  const service = displayLocalization.createService({
    translate: async ({ entries }) => {
      calls += 1;
      if (calls === 1) {
        return {
          translations: [
            { id: entries[0].id, text: '   ' },
            { id: entries[1].id, text: 'x'.repeat(24001) }
          ]
        };
      }
      return { translations: entries.map(entry => ({ id: entry.id, text: 'fixed' })) };
    }
  });
  const blanks = ['Blank translation', 'Huge translation'];
  for (const source of blanks) service.lookup({ scope: 'w', source });
  await service.flush();

  assert.equal(service.status().cached, 0);
  assert.equal(service.status().failed, 2);
  assert.equal(service.peek({ scope: 'w', source: blanks[0] }), blanks[0]);
  assert.equal(service.peek({ scope: 'w', source: blanks[1] }), blanks[1]);
  await service.retry();
  assert.equal(service.status().cached, 2);
  assert.equal(service.status().failed, 0);
});


test('numeric priority orders batches and promotes an existing pending source', async () => {
  const calls = [];
  const service = displayLocalization.createService({
    translate: async request => {
      calls.push(request);
      return { translations: request.entries.map(entry => ({ id: entry.id, text: '译:' + entry.source })) };
    }
  });
  const promoted = { scope: 'stages', source: 'Create option' };
  service.lookup({ ...promoted, priority: 300 });
  service.lookup({ ...promoted, priority: 0 });
  service.lookup({ scope: 'stages', source: 'Game mode', priority: 200 });
  service.lookup({ scope: 'stages', source: 'Opening', priority: 100 });
  service.lookup({ scope: 'stages', source: 'Visible now' });
  assert.equal(service.status().pending, 4);

  await service.flush();
  assert.deepEqual(calls.map(request => request.entries.map(entry => entry.source)), [
    ['Create option', 'Visible now', 'Opening', 'Game mode'],
  ]);
});

test('canTranslate pauses flush without failing work and resumes on a later flush', async () => {
  let allowed = false;
  let calls = 0;
  const service = displayLocalization.createService({
    canTranslate: () => allowed,
    translate: async request => {
      calls += 1;
      return { translations: request.entries.map(entry => ({ id: entry.id, text: 'ready' })) };
    }
  });
  const descriptor = { scope: 'pause', source: 'Only when idle' };
  service.lookup(descriptor);
  await service.flush();

  assert.equal(calls, 0);
  assert.equal(service.status().pending, 1);
  assert.equal(service.status().failed, 0);
  assert.equal(service.status().revision, 0);

  allowed = true;
  await service.flush();
  assert.equal(calls, 1);
  assert.equal(service.status().pending, 0);
  assert.equal(service.status().failed, 0);
  assert.equal(service.status().revision, 1);
  assert.equal(service.peek(descriptor), 'ready');
});

test('discardPending drops queued and failed work while retaining cache and valid in-flight results', async () => {
  let calls = 0;
  const service = displayLocalization.createService({
    translate: async request => {
      calls += 1;
      if (request.entries.some(entry => entry.source === 'Fails once')) throw new Error('provider error');
      return { translations: request.entries.map(entry => ({ id: entry.id, text: 'cached:' + entry.source })) };
    }
  });
  const cached = { scope: 'w', source: 'Already translated' };
  service.lookup(cached);
  await service.flush();
  const revision = service.status().revision;

  service.lookup({ scope: 'failure', source: 'Fails once' });
  await service.flush();
  assert.equal(service.status().failed, 1);
  service.lookup({ scope: 'pending', source: 'Not sent yet' });
  assert.equal(service.status().pending, 1);

  service.discardPending();
  assert.equal(service.status().pending, 0);
  assert.equal(service.status().failed, 0);
  assert.equal(service.status().cached, 1);
  assert.equal(service.status().revision, revision);
  assert.equal(service.peek(cached), 'cached:Already translated');

  let resolveActive;
  const activeService = displayLocalization.createService({
    translate: request => new Promise(resolve => {
      resolveActive = () => resolve({
        translations: request.entries.map(entry => ({ id: entry.id, text: 'active result' }))
      });
    })
  });
  const activeDescriptor = { scope: 'w', source: 'Already running' };
  activeService.lookup(activeDescriptor);
  const flushing = activeService.flush();
  await Promise.resolve();
  activeService.discardPending();
  resolveActive();
  await flushing;
  assert.equal(activeService.status().failed, 0);
  assert.equal(activeService.status().cached, 1);
  assert.equal(activeService.peek(activeDescriptor), 'active result');
});

test('bounded queue lets a foreground descriptor replace the lowest-priority pending item', async () => {
  const calls = [];
  let allowed = false;
  const service = displayLocalization.createService({
    canTranslate: () => allowed,
    translate: async request => {
      calls.push(request);
      return { translations: request.entries.map(entry => ({ id: entry.id, text: 'visible' })) };
    }
  });

  for (let index = 0; index < 1024; index += 1) {
    service.lookup({ scope: 'setup', source: 'Create option ' + index, priority: 300 });
  }
  assert.equal(service.status().pending, 1024);
  service.lookup({ scope: 'setup', source: 'Visible now', priority: 0 });
  assert.equal(service.status().pending, 1024);

  allowed = true;
  const flushing = service.flush();
  service.discardPending();
  await flushing;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].entries[0].source, 'Visible now');
  assert.equal(calls[0].entries.length, 64);
  assert.equal(service.status().pending, 0);
  assert.equal(service.status().cached, 64);
  assert.equal(service.status().revision, 1);
});


test('discardPending does not restore a late in-flight failure', async () => {
  let rejectRequest;
  let calls = 0;
  const service = displayLocalization.createService({
    translate: () => {
      calls += 1;
      return new Promise((resolve, reject) => { rejectRequest = reject; });
    }
  });
  service.lookup({ scope: 'old-stage', source: 'Stale request' });
  const flushing = service.flush();
  await Promise.resolve();
  service.discardPending();
  assert.equal(service.status().pending, 0);
  assert.equal(service.status().failed, 0);

  rejectRequest(new Error('late provider failure'));
  await flushing;
  assert.equal(service.status().pending, 0);
  assert.equal(service.status().failed, 0);
  await service.retry();
  assert.equal(calls, 1);
});

test('stop aborts active translation, keeps cached text, blocks new work and ignores late results', async () => {
  let release;
  let observedSignal;
  let calls = 0;
  const service = displayLocalization.createService({
    translate: (request, { signal }) => {
      calls += 1;
      if (calls === 1) return Promise.resolve({ translations: request.entries.map(entry => ({ id: entry.id, text: '已完成' })) });
      observedSignal = signal;
      return new Promise(resolve => { release = () => resolve({ translations: request.entries.map(entry => ({ id: entry.id, text: '迟到结果' })) }); });
    }
  });
  const cached = { scope: 'w', source: 'Finished source' };
  const pending = { scope: 'w', source: 'Pending source' };
  service.lookup(cached);
  await service.flush();
  service.lookup(pending);
  const work = service.flush();
  assert.equal(service.status().completed, 1);
  assert.equal(service.status().current[0].source, pending.source);
  service.stop();
  assert.equal(observedSignal.aborted, true);
  assert.equal(service.status().active, 0);
  assert.equal(service.status().paused, true);
  assert.equal(service.status().total, 2);
  service.lookup({ scope: 'w', source: 'Newly rendered source' });
  await service.flush();
  assert.equal(calls, 2);
  release();
  await work;
  assert.equal(service.peek(pending), pending.source);
  assert.equal(service.peek(cached), '已完成');
  assert.equal(service.status().failed, 0);
  await service.retry();
  service.lookup(pending);
  assert.equal(service.status().pending, 1);
});

test('late cancellation cannot consume or corrupt a resumed batch', async () => {
  const requests = [];
  const service = displayLocalization.createService({
    translate: request => new Promise(resolve => requests.push({ request, resolve }))
  });
  service.lookup({ scope: 'w', source: 'Old batch' });
  const old = service.flush();
  service.stop();
  await service.retry();
  service.lookup({ scope: 'w', source: 'New batch' });
  const fresh = service.flush();
  requests[0].resolve({ translations: [] });
  await old;
  assert.equal(service.status().active, 1);
  assert.equal(service.status().current[0].source, 'New batch');
  requests[1].resolve({ translations: requests[1].request.entries.map(entry => ({ id: entry.id, text: '新译文' })) });
  await fresh;
  assert.equal(service.status().completed, 1);
  assert.equal(service.status().active, 0);
});

test('1200 short public fields use full batches and revisiting them makes no new calls', async () => {
  const calls = [];
  const storage = memoryStorage();
  const service = displayLocalization.createService({
    storage,
    translate: async request => {
      calls.push(request);
      return { translations: request.entries.map(entry => ({ id: entry.id, text: '译文' + entry.source })) };
    }
  });
  for (let start = 0; start < 1200; start += 64) {
    for (let i = start; i < Math.min(start + 64, 1200); i += 1) {
      service.lookup({ scope: 'world', source: 'Public field ' + i, priority: i < 400 ? 100 : i < 800 ? 200 : 300 });
    }
    await service.flush();
  }
  assert.equal(calls.length, 19);
  assert.ok(calls.every(call => call.entries.length <= 64));
  assert.equal(service.status().cached, 1200);
  const recreated = displayLocalization.createService({ storage, translate: async () => { throw new Error('cache miss'); } });
  for (let i = 0; i < 1200; i += 1) {
    assert.equal(recreated.lookup({ scope: 'world', source: 'Public field ' + i }), '译文Public field ' + i);
  }
  await recreated.flush();
  assert.equal(recreated.status().pending, 0);
  assert.equal(recreated.status().failed, 0);
});

test('world admission blocks uncached work while keeping cached translations readable', async () => {
  let allowed = true;
  let admissions = 0;
  const service = displayLocalization.createService({
    translate: translator('译：'),
    canQueue: () => { admissions += 1; return allowed; }
  });
  const entry = { scope: 'world:first', source: 'A silver tower', kind: 'text' };
  service.lookup(entry);
  await service.flush();
  allowed = false;
  const before = admissions;
  assert.equal(service.lookup(entry), '译：A silver tower');
  assert.equal(admissions, before);
  assert.equal(service.lookup({ ...entry, scope: 'world:second' }), entry.source);
  assert.equal(service.status().pending, 0);
  assert.equal(admissions, before + 1);
});

test('English projection uses Chinese originals and has separate language/cache namespaces', async () => {
 const storage = memoryStorage();
 const service = displayLocalization.createService({ storage, storageKey: 'history-test', translate: translator('English:') });
 const entry = { scope: 'record:1:zh-CN', source: '中文原文', kind: 'text', language: 'en' };
 service.lookup(entry); await service.flush();
 assert.equal(service.peek(entry), 'English:中文原文');
 assert.equal(service.peek({ ...entry, language: 'zh-CN' }), '中文原文');
 assert.equal(storage.getItem('text-adventure-display-localization-v1'), null);
 const loaded = displayLocalization.createService({ storage, storageKey: 'history-test' });
 assert.equal(loaded.peek(entry), 'English:中文原文');
});


test('visible description precedes later names and newly visible content overtakes old backlog', async () => {
 const sent = [];
 const service = displayLocalization.createService({ translate: async batch => {
   sent.push(...batch.entries.map(entry => entry.source));
   return { translations: batch.entries.map(entry => ({ id: entry.id, text: '译文' })) };
 } });
 service.lookup({ scope: 'world', source: 'Old queued title', kind: 'name', priority: -1 });
 service.lookup({ scope: 'world', source: 'Current card description', kind: 'text', priority: -2 });
 for (let i = 0; i < 90; i++) service.lookup({ scope: 'world', source: 'Later title ' + i, kind: 'name', priority: -2 });
 await service.flush();
 assert.equal(sent[0], 'Current card description');
 assert.equal(sent.at(-1), 'Old queued title');
});


test('repairs known and learned snake-case terms in cached Chinese prose while retaining original and English display', async () => {
 const storage = memoryStorage();
 const service = displayLocalization.createService({ storage, translate: async batch => ({ translations: batch.entries.map(entry => ({ id: entry.id, text: entry.source === 'astral_control' ? '星界控制' : '初始 power_control 为 30，astral_control 为 5。' })) }) });
 const prose = { scope: 'world', source: 'Starting power_control is 30 and astral_control is 5.', kind: 'text' };
 service.lookup(prose); await service.flush();
 assert.equal(service.peek(prose), '初始 能力控制 为 30，astral_control 为 5。');
 service.lookup({ scope: 'world', source: 'astral_control', kind: 'name' }); await service.flush();
 assert.equal(service.peek(prose), '初始 能力控制 为 30，星界控制 为 5。');
 const restored = displayLocalization.createService({ storage });
 assert.equal(restored.peek(prose), '初始 能力控制 为 30，星界控制 为 5。');
 assert.equal(restored.peek({ ...prose, language: 'en' }), prose.source);
});


test('dictionary bulk operations isolate worlds and discard deleted in-flight results', async () => {
 let release;
 const service = displayLocalization.createService({ translate: batch => new Promise(resolve => { release = () => resolve({ translations: batch.entries.map(row => ({ id: row.id, text: '译文' })) }); }) });
 service.lookup({ scope: 'world:first', source: 'First original' });
 const work = service.flush();
 const rows = service.listEntries('world:first');
 assert.equal(rows[0].state, 'translating');
 assert.equal(service.manageEntries('world:second', [rows[0].id], 'remove'), 0);
 assert.equal(service.manageEntries('world:first', [rows[0].id], 'remove'), 1);
 release(); await work;
 assert.equal(service.listEntries('world:first')[0].state, 'removed');
 assert.equal(service.peek({ scope: 'world:first', source: 'First original' }), 'First original');
 service.manageEntries('world:first', [rows[0].id], 'retry');
 release(); await service.flush();
 assert.equal(service.listEntries('world:first')[0].text, '译文');
});

test('session display borrows exact world fields without duplicating entries or leaking sessions', async () => {
  let calls = 0;
  const service = displayLocalization.createService({ translate: async request => { calls++; return translator('新译：')(request); } });
  const original = { scope: 'world:one', language: 'zh-CN', kind: 'text', source: 'An unchanged description.' };
  service.importEntries([{ ...original, scope: JSON.stringify(original.scope), id: displayLocalization.cacheIdentity(original.scope, original.language, original.source, original.kind), text: '已有说明。' }]);
  const live = { ...original, scope: 'world:one:session:a' };
  assert.equal(service.peek(live), '已有说明。');
  assert.equal(service.lookup(live), '已有说明。');
  await service.flush();
  assert.equal(calls, 0);
  assert.equal(service.listEntries('world:one').length, 1);
  assert.equal(service.peek({ ...live, source: 'A changed description.' }), 'A changed description.');
  assert.equal(service.peek({ ...live, kind: 'name' }), original.source);
  assert.equal(service.peek({ ...live, language: 'en' }), original.source);
  assert.equal(service.peek({ ...live, scope: 'world:two:session:a' }), original.source);
  service.lookup({ ...live, source: 'Session-only information.' });
  await service.flush();
  assert.equal(service.peek({ ...live, scope: 'world:one:session:b', source: 'Session-only information.' }), 'Session-only information.');
  service.manageEntries('world:one', [displayLocalization.cacheIdentity(original.scope, original.language, original.source, original.kind)], 'remove');
  assert.equal(service.peek(live), original.source);
});

test('loading a package dictionary retires work queued before disk hydration', async () => {
  let ready = false, calls = 0;
  const service = displayLocalization.createService({ canTranslate: () => ready, translate: async request => { calls++; return translator('重复：')(request); } });
  const source = 'Super Strength';
  const world = { scope: 'world:one', source, kind: 'name', language: 'zh-CN' };
  service.lookup(world);
  service.lookup({ ...world, scope: 'world:one:session:first' });
  assert.equal(service.status().pending, 2);
  service.importEntries([{ ...world, scope: JSON.stringify(world.scope), id: displayLocalization.cacheIdentity(world.scope, world.language, source, world.kind), text: '超级力量' }]);
  assert.equal(service.status().pending, 0);
  ready = true;
  await service.flush();
  assert.equal(calls, 0);
  assert.equal(service.status().completed, 2);
  assert.equal(service.listEntries('world:one').length, 1);
});
