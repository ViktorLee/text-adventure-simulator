import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sessionV2 from '../src/runtime/session-v2.js';
import historyRuntime from '../src/runtime/history-runtime.js';
import gm from '../src/gm-runtime.js';
import sessionRuntime from '../src/session-runtime.js';
import { createAiBridge, resolveGenerationOptions, resolveAuxiliaryGenerationOptions,
  selectAuxiliaryGenerationOptions, openDmWorldPackage } from '../scripts/ai-bridge.mjs';
import { callStrictJsonMessages, callActionAdjudicator, callStateTriggerAssessment,
  callNarrativeModel, resolveBackendGenerationOptions, buildMessages } from '../scripts/ai-narrative-smoke.mjs';

const timestamp = '2026-11-02T00:00:00Z';

function withEnv(values, run) {
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  Object.entries(values).forEach(([key, value]) => {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  });
  return Promise.resolve().then(run).finally(() => Object.entries(previous).forEach(([key, value]) => {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }));
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

function makeWorld(root, key = 'archive-world', id = 'world:archive') {
  const target = path.join(root, key);
  writeJson(path.join(target, 'manifest.json'), {
    id, packageFormat: 'tas-world', worldVersion: '1', language: 'en', source: { canonicalSha256: 'fixture' },
    catalogs: { entities: 'entities.json', byKind: 'by-kind.json', lore: 'lore.json', prompts: 'prompts.json' }
  });
  writeJson(path.join(target, 'entities.json'), [
    { id: 'location:archive', name: 'Archive', kind: 'location', source: { sourceId: 'archive' }, path: 'archive.json' }
  ]);
  writeJson(path.join(target, 'archive.json'), { id: 'location:archive', name: 'Archive', kind: 'location', content: { gmSummary: 'The north cabinet holds a ledger.' } });
  writeJson(path.join(target, 'by-kind.json'), { location: ['location:archive'] });
  writeJson(path.join(target, 'lore.json'), []);
  writeJson(path.join(target, 'prompts.json'), []);
  return target;
}

function makeSession() {
  return sessionV2.createSessionV2({
    sessionId: 'session-dm-route', timestamp,
    worldRef: { id: 'world:archive', title: 'Archive', version: '1', hash: 'fixture',
      sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Cyran', resources: [], inventory: [], equipment: [] },
    actorInstances: [], quests: [],
    locationState: { currentLocationId: 'location:archive', currentAreaId: 'area:hall',
      visitedAreaIds: ['area:hall'], discoveredLocationIds: ['location:archive'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:hall', actorInstanceIds: [], actorInteractionModes: {}, unresolvedEventIds: [] },
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}

async function withBridge(options, run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-dm-bridge-'));
  const worldsRoot = path.join(root, 'worlds');
  const savesRoot = path.join(root, 'saves');
  makeWorld(worldsRoot);
  const bridge = createAiBridge({ port: 0, worldsRoot, savesRoot, logError: () => {}, ...options });
  const address = await bridge.listen();
  const base = 'http://' + address.host + ':' + address.port;
  const post = async (route, payload) => {
    const response = await fetch(base + route, { method: 'POST',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    return { status: response.status, body: await response.json() };
  };
  try { await run({ root, worldsRoot, savesRoot, bridge, post }); }
  finally { await bridge.close(); fs.rmSync(root, { recursive: true, force: true }); }
}

test('ordinary DM conversations with no required facts reach the Narrator HTTP route and stage without artificial effects', async () => {
  let calls = 0;
  await withBridge({ narrate: async brief => {
    calls++;
    assert.deepEqual(brief.requiredFacts, []);
    return { model: 'gpt-5.6-sol', reasoningEffort: 'low', latencyMs: 1,
      usage: { total_tokens: 1 }, draft: {
        blocks: [{ id: 'conversation-b1', type: 'narration', text: 'The innkeeper points toward the road.', characterActions: [] }],
        sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }, evidence: {}
      } };
  } }, async ({ post }) => {
    const session = makeSession();
    session.actorInstances = [{ instanceId: 'actor:innkeeper', templateId: 'template:innkeeper', name: 'Innkeeper',
      presence: 'present', locationId: 'location:archive', areaId: 'area:hall',
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      resources: [], skills: [], abilities: [], statuses: [], controlledItems: {}, hardFacts: [], relationships: {}, knowledge: [] }];
    session.scene.actorInstanceIds = ['actor:innkeeper'];
    session.scene.actorInteractionModes = { 'actor:innkeeper': 'present' };
    session.narrative.records = [{ id: 'record:inn-opening', turn: 0, kind: 'opening',
      action: '', text: 'The traveler stands beside the innkeeper.', blocks: [], createdAt: timestamp }];
    assert.equal(sessionV2.validateSessionV2(session).ok, true);
    const source = structuredClone(session);
    const transaction = gm.beginDmTurnV2(session, {
      action: 'Ask the innkeeper for directions.', transactionId: 'tx:dm-conversation',
      dmDecision: { actions: [], reason: 'The innkeeper explains the route.' }, now: timestamp
    }, sessionRuntime, {});
    assert.deepEqual(transaction.plan.narrativeBrief.requiredFacts, []);
    assert.deepEqual(transaction.resolution.approvedOps, []);
    const response = await post('/gm/turn', { turnPlan: transaction.plan,
      configuration: { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'low' } });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.fallbackUsed, false);
    assert.equal(calls, 1);
    const staged = gm.stageTurnV2(transaction, response.body, sessionRuntime, session);
    assert.equal(sessionV2.validateSessionV2(staged.nextSession).ok, true);
    assert.deepEqual(staged.appliedOps, []);
    assert.ok(staged.nextSession.narrative.records.at(-1).text.includes('The innkeeper points toward the road.'));
    assert.deepEqual(session, source);

    for (const invalid of [undefined, {}, 'not-an-array']) {
      const plan = structuredClone(transaction.plan);
      plan.narrativeBrief.requiredFacts = invalid;
      assert.equal((await post('/gm/turn', { turnPlan: plan,
        configuration: { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'low' } })).status, 400);
    }
    assert.equal(calls, 1, 'Malformed requiredFacts must be rejected before the provider is called.');
  });
});

test('DM route queries the installed WorldPackage and committed history, projects prose and freezes every model call', async () => {
  await withEnv({ AI_BACKEND: 'codex', AI_MODEL: 'gpt-5.6-sol', AI_REASONING_EFFORT: 'low' }, async () => {
    const calls = [];
    let expectedHistory;
    await withBridge({
      dmGenerate: async (messages, options) => {
        calls.push({ messages: structuredClone(messages), configuration: {
          backend: options.backend, model: options.model, reasoningEffort: options.reasoningEffort
        } });
        assert.ok(options.signal instanceof AbortSignal);
        if (calls.length === 1) {
          process.env.AI_BACKEND = 'gemini';
          process.env.AI_MODEL = 'mutated-model';
          process.env.AI_REASONING_EFFORT = 'high';
          return { value: { kind: 'query', queries: [
            { kind: 'entity', id: 'location:archive' },
            { kind: 'history', descriptor: { lineageId: 'wrong', head: 'wrong' } }
          ] }, usage: { total_tokens: 3 }, latencyMs: 2 };
        }
        const queried = JSON.parse(messages.at(-1).content).queryResults;
        assert.equal(queried[0].result.content.gmSummary, 'The north cabinet holds a ledger.');
        assert.equal(queried[1].result.descriptor.head, expectedHistory.head);
        assert.deepEqual(queried[1].result.records.map(record => record.id), ['record:promise']);
        assert.equal(queried[1].result.records[0].privateAudit, undefined);
        assert.equal(queried[1].result.records[0].receipt, undefined);
        return { value: { kind: 'finish', presentation: 'The old promise is remembered.' },
          usage: { total_tokens: 5 }, latencyMs: 4 };
      }
    }, async ({ post, bridge }) => {
      const segment = {
        format: 'tas-narrative-history', formatVersion: 1, lineageId: 'lineage:route',
        transactionId: 'tx:history', baseRevision: 0, revision: 1,
        head: historyRuntime.historyHead('tx:history', 1), parentHead: null, recordCount: 1,
        recordUpserts: [{ id: 'record:promise', turn: 1, action: 'Promise to return.',
          text: 'Cyran promised to return at dawn.', blocks: [], privateAudit: { hidden: true }, receipt: { secret: true } }],
        replacedRecordIds: []
      };
      const prepared = await post('/library/saves/session-dm-route/history/prepare', { segment });
      assert.equal(prepared.status, 200, JSON.stringify(prepared.body));
      expectedHistory = prepared.body.descriptor;
      const repeated = await post('/library/saves/session-dm-route/history/prepare', { segment });
      assert.equal(repeated.body.reused, true);
      const orphan = { ...segment, transactionId: 'tx:orphan', baseRevision: 1, revision: 2,
        head: historyRuntime.historyHead('tx:orphan', 2), parentHead: segment.head, recordCount: 2,
        recordUpserts: [{ id: 'record:orphan', text: 'Uncommitted secret.', turn: 2 }], replacedRecordIds: [] };
      assert.equal((await post('/library/saves/session-dm-route/history/prepare', { segment: orphan })).status, 200);
      const session = makeSession();
      session.revision = 1;
      session.narrative.history = expectedHistory;
      const response = await post('/gm/dm-turn', {
        session, action: 'Remember our promise.', transactionId: 'tx:dm-route', worldKey: 'archive-world', runtimeContext: {}
      });
      assert.equal(response.status, 200, JSON.stringify(response.body));
      assert.equal(response.body.ok, true);
      assert.deepEqual(response.body.configuration, { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'low' });
      assert.deepEqual(response.body.narratorConfiguration, response.body.configuration);
      assert.deepEqual(calls.map(call => call.configuration), [response.body.configuration, response.body.configuration]);
      assert.equal(bridge.usage.requests, 1);
      assert.equal(bridge.usage.modelAttempts, 2);
      assert.equal(bridge.usage.successfulModelAttempts, 2);
      assert.equal(bridge.usage.totalTokens, 8);
      assert.equal(JSON.stringify(response.body.configuration).includes('apiKey'), false);
      const query = await post('/library/saves/session-dm-route/history/query', { descriptor: expectedHistory });
      assert.equal(query.status, 200);
      assert.deepEqual(query.body.records.map(record => record.id), ['record:promise']);
    });
  });
});

test('DM route rejects invalid Session/world paths before a model call and counts actual failed calls', async () => {
  await withEnv({ AI_BACKEND: 'codex', AI_MODEL: 'gpt-5.6-sol', AI_REASONING_EFFORT: 'low' }, async () => {
    let calls = 0;
    await withBridge({ dmGenerate: async () => { calls += 1; throw new Error('Fixture provider interruption'); } }, async ({ post, bridge }) => {
      const body = { session: makeSession(), action: 'Wait.', transactionId: 'tx:bad', worldKey: '../outside' };
      assert.equal((await post('/gm/dm-turn', body)).status, 400);
      assert.equal((await post('/gm/dm-turn', null)).status, 400);
      assert.equal((await post('/library/saves/session-dm-route/history/query', null)).status, 400);
      assert.equal((await post('/gm/dm-turn', { ...body, session: {} })).status, 400);
      assert.equal(calls, 0);
      assert.equal((await post('/gm/dm-turn', { ...body, worldKey: 'archive-world' })).status, 500);
      assert.equal(calls, 1);
      assert.equal(bridge.usage.modelAttempts, 1);
      assert.equal(bridge.usage.failedModelAttempts, 1);
      assert.equal(bridge.usage.failedRequests, 1);
    });
  });
});

test('Narrator accepts the returned turn configuration even after mutable defaults change', async () => {
  await withEnv({ AI_BACKEND: 'gemini', GEMINI_API_KEY: 'fixture-key', GEMINI_MODEL: 'later-default' }, async () => {
    const captured = [];
    await withBridge({ narrate: async (brief, options) => {
      captured.push({ backend: options.backend, model: options.model, reasoningEffort: options.reasoningEffort });
      return { draft: { blocks: [{ id: 'b1', type: 'narration', text: 'Cyran waits quietly.', characterActions: [] }],
        evidence: { F1: ['b1'] } }, usage: { total_tokens: 1 }, latencyMs: 1 };
    } }, async ({ post }) => {
      const configuration = { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'low' };
      const response = await post('/narrate', {
        configuration,
        brief: { targetCharacters: 'Cyran', previousTail: 'Cyran stands in the hall.', playerAction: 'Wait.',
          stopCondition: 'After a quiet pause.', scene: { mode: 'daily' },
          foregroundCharacters: [{ id: 'player', name: 'Cyran' }], scenePolicy: { playerId: 'player' },
          requiredFacts: [{ id: 'F1', fact: 'Cyran waits quietly.' }], forbiddenFacts: [],
          languageContext: { outputLanguage: 'en' } }
      });
      assert.equal(response.status, 200, JSON.stringify(response.body));
      assert.deepEqual(response.body.configuration, configuration);
      assert.ok(captured.length >= 1);
      assert.ok(captured.every(value => JSON.stringify(value) === JSON.stringify(configuration)));
    });
  });
});

test('all model helpers honor explicit backend/model and an explicitly empty reasoning setting', async () => {
  await withEnv({ AI_BACKEND: 'gemini', AI_API_URL: 'https://fixture.invalid/chat',
    AI_API_KEY: 'fixture-secret', AI_MODEL: 'mutable-default',
    GEMINI_API_KEY: 'fixture-gemini-secret', GEMINI_MODEL: 'mutable-gemini', GEMINI_REASONING_EFFORT: 'high' }, async () => {
    const originalFetch = globalThis.fetch;
    const requests = [];
    globalThis.fetch = async (url, options) => {
      requests.push({ url: String(url), body: JSON.parse(options.body) });
      return new Response(JSON.stringify({
        id: 'fixture-response', choices: [{ message: { content: '{"blocks":[{"id":"b1","type":"narration","text":"A quiet pause.","characterActions":[]}],"evidence":{}}' }, finish_reason: 'stop' }],
        usage: { total_tokens: 1 }
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    try {
      const configuration = { backend: 'api', model: 'frozen-model', reasoningEffort: null };
      const messages = [{ role: 'user', content: 'Return JSON.' }];
      assert.deepEqual(resolveGenerationOptions({ configuration }), configuration);
      assert.deepEqual(resolveBackendGenerationOptions(configuration), configuration);
      await callStrictJsonMessages(messages, configuration);
      await callActionAdjudicator({ playerAction: 'Wait.', authoritativeContext: { entities: [] } }, configuration);
      await callStateTriggerAssessment({ conditions: [] }, configuration);
      await callNarrativeModel({ playerAction: 'Wait.', requiredFacts: [], foregroundCharacters: [], scene: {} }, configuration);
      assert.equal(requests.length, 4);
      assert.ok(requests.every(request => request.url === 'https://fixture.invalid/chat'));
      assert.ok(requests.every(request => request.body.model === 'frozen-model'));
      assert.ok(requests.every(request => !Object.hasOwn(request.body, 'reasoning_effort')));
      requests.length = 0;
      await callStrictJsonMessages(messages, { backend: 'gemini', model: 'frozen-gemini', reasoningEffort: null });
      assert.equal(requests[0].body.model, 'frozen-gemini');
      assert.equal(Object.hasOwn(requests[0].body, 'reasoning_effort'), false);
    } finally { globalThis.fetch = originalFetch; }
  });
});

test('world package directory resolution keeps paths contained and rejects mismatched identities', async () => {
  await withBridge({}, async ({ worldsRoot }) => {
    assert.equal(openDmWorldPackage(worldsRoot, undefined, { id: 'world:archive', version: '1', hash: 'fixture' }).manifest.id, 'world:archive');
    assert.throws(() => openDmWorldPackage(worldsRoot, '../outside', { id: 'world:archive' }), { statusCode: 400 });
    assert.throws(() => openDmWorldPackage(worldsRoot, 'archive-world', { id: 'world:other' }), { statusCode: 409 });
  });
});

test('formal Narrator messages retain public DM receipts and retry configuration aliases stay fixed', async () => {
  await withEnv({ AI_BACKEND: 'gemini', GEMINI_API_KEY: 'fixture-key', GEMINI_MODEL: 'later-model' }, async () => {
    const configuration = { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'low' };
    for (const payload of [
      { generationConfiguration: configuration },
      { brief: { generationConfiguration: configuration } },
      { turnPlan: { generationConfiguration: configuration } },
      { turnPlan: { narrativeBrief: { generationConfiguration: configuration } } }
    ]) assert.deepEqual(resolveGenerationOptions(payload), configuration);
    const dmExecution = { steps: [{ actorId: 'player', status: 'applied', description: 'Recovered the ledger.' }],
      quests: [{ id: 'quest:ledger', outcome: { text: 'The ledger was recovered.' }, journal: { text: 'Recovered and returned the ledger.' } }],
      encounter: { id: 'encounter:ledger', status: 'resolved', outcome: 'The party withdrew.' } };
    const scenario = { playerAction: 'Retrieve the ledger.', scene: {}, foregroundCharacters: [], requiredFacts: [],
      dmExecution, generationConfiguration: { ...configuration, apiKey: 'must-not-pass' } };
    const messages = buildMessages(scenario);
    const envelope = JSON.parse(messages[1].content);
    assert.deepEqual(envelope.resolvedResult.dmExecution, dmExecution);
    assert.equal(messages[1].content.includes('must-not-pass'), false);
  });
});

test('noncanonical history request IDs share the checkpoint directory and DM queries without rewriting Session identity', async () => {
  await withEnv({ AI_BACKEND: 'codex', AI_MODEL: 'gpt-5.6-sol', AI_REASONING_EFFORT: 'low' }, async () => {
    let calls = 0;
    await withBridge({ dmGenerate: async messages => {
      calls += 1;
      if (calls === 1) return { value: { kind: 'query', queries: [{ kind: 'history' }] }, usage: { total_tokens: 1 } };
      const results = JSON.parse(messages.at(-1).content).queryResults;
      assert.deepEqual(results[0].result.records.map(record => record.id), ['record:mapped-promise']);
      assert.equal(results[0].result.records[0].text, 'The mentor promised another lesson.');
      return { value: { kind: 'finish', presentation: 'The mentor recalls the promise.' }, usage: { total_tokens: 1 } };
    } }, async ({ savesRoot, post }) => {
      const rawId = 'My:Save É';
      const canonicalId = 'my-save-e';
      const route = '/library/saves/' + encodeURIComponent(rawId) + '/history/';
      const segment = {
        format: 'tas-narrative-history', formatVersion: 1, lineageId: 'lineage:mapped',
        transactionId: 'tx:mapped', baseRevision: 0, revision: 1,
        head: historyRuntime.historyHead('tx:mapped', 1), parentHead: null, recordCount: 1,
        recordUpserts: [{ id: 'record:mapped-promise', turn: 1, text: 'The mentor promised another lesson.', blocks: [] }],
        replacedRecordIds: []
      };
      const prepared = await post(route + 'prepare', { segment });
      assert.equal(prepared.status, 200, JSON.stringify(prepared.body));
      const descriptor = prepared.body.descriptor;
      const queried = await post(route + 'query', { descriptor });
      assert.equal(queried.status, 200, JSON.stringify(queried.body));
      assert.equal(queried.body.records[0].id, 'record:mapped-promise');
      const restored = await post(route + 'memories', { descriptor });
      assert.equal(restored.status, 200);
      assert.equal(restored.body.memories[0].recordId, 'record:mapped-promise');
      assert.match(restored.body.memories[0].summary, /another lesson/);
      assert.equal(restored.body.memories[0].authority, 'soft-narrative-memory');

      const session = makeSession();
      session.sessionId = canonicalId;
      session.revision = 1;
      session.turn = 1;
      session.narrative.history = descriptor;
      const checkpoint = await post('/library/saves', { id: rawId, state: session });
      assert.equal(checkpoint.status, 201, JSON.stringify(checkpoint.body));
      assert.equal(checkpoint.body.save.id, canonicalId);
      const stored = JSON.parse(fs.readFileSync(path.join(savesRoot, canonicalId, 'state', 'game-state.json'), 'utf8'));
      assert.equal(stored.sessionId, canonicalId);
      assert.deepEqual(stored.narrative.history, descriptor);
      assert.equal(fs.existsSync(path.join(savesRoot, canonicalId, 'history', 'segments')), true);
      assert.deepEqual(fs.readdirSync(savesRoot), [canonicalId]);

      const rawSession = structuredClone(session);
      rawSession.sessionId = rawId;
      const dm = await post('/gm/dm-turn', {
        session: rawSession, action: 'Recall the promised lesson.', transactionId: 'tx:mapped-dm', worldKey: 'archive-world'
      });
      assert.equal(dm.status, 200, JSON.stringify(dm.body));
      assert.equal(calls, 2);
      assert.equal(rawSession.sessionId, rawId);
      assert.equal((await post('/library/saves', { id: rawId, state: rawSession })).status, 400);
      assert.equal(JSON.parse(fs.readFileSync(path.join(savesRoot, canonicalId, 'state', 'game-state.json'), 'utf8')).sessionId, canonicalId);

      for (const unsafe of ['../outside', '..\\outside', '\u0000bad']) {
        const unsafeRoute = '/library/saves/' + encodeURIComponent(unsafe) + '/history/';
        assert.equal((await post(unsafeRoute + 'prepare', { segment })).status, 400);
        assert.equal((await post(unsafeRoute + 'query', { descriptor })).status, 400);
      }
      assert.deepEqual(fs.readdirSync(savesRoot), [canonicalId]);
    });
  });
});

test('DM rejects changed source/version and missing identity before a model call while accepting the production source hash fallback', async () => {
  await withEnv({ AI_BACKEND: 'codex', AI_MODEL: 'gpt-5.6-sol', AI_REASONING_EFFORT: 'low' }, async () => {
    let calls = 0;
    await withBridge({ dmGenerate: async () => {
      calls += 1;
      return { value: { kind: 'finish', presentation: 'The hall remains quiet.' }, usage: { total_tokens: 1 } };
    } }, async ({ worldsRoot, post }) => {
      const manifestPath = path.join(worldsRoot, 'archive-world', 'manifest.json');
      const original = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const payload = { session: makeSession(), action: 'Wait.', transactionId: 'tx:world-identity', worldKey: 'archive-world' };
      writeJson(manifestPath, { ...original, source: { canonicalSha256: 'changed-source', byteSha256: 'fixture' } });
      const changedSource = await post('/gm/dm-turn', payload);
      assert.equal(changedSource.status, 409);
      assert.equal(changedSource.body.code, 'dm-world-source-conflict');
      writeJson(manifestPath, { ...original, worldVersion: '2' });
      const changedVersion = await post('/gm/dm-turn', payload);
      assert.equal(changedVersion.status, 409);
      assert.equal(changedVersion.body.code, 'dm-world-version-conflict');
      writeJson(manifestPath, { ...original, source: {} });
      const missing = await post('/gm/dm-turn', payload);
      assert.equal(missing.status, 409);
      assert.equal(missing.body.code, 'dm-world-identity-missing');
      assert.match(missing.body.error, /installed world source hash/);
      assert.equal(calls, 0);

      writeJson(manifestPath, original);
      const emptySessionHash = structuredClone(payload);
      emptySessionHash.session.worldRef.hash = '';
      const emptyIdentity = await post('/gm/dm-turn', emptySessionHash);
      assert.equal(emptyIdentity.status, 409);
      assert.equal(emptyIdentity.body.code, 'dm-world-identity-missing');
      assert.match(emptyIdentity.body.error, /Session world source hash/);
      assert.equal(calls, 0);

      writeJson(manifestPath, { ...original, source: { byteSha256: 'fixture' } });
      const matchingByteSource = await post('/gm/dm-turn', payload);
      assert.equal(matchingByteSource.status, 200, JSON.stringify(matchingByteSource.body));
      assert.equal(calls, 1);
      writeJson(manifestPath, original);
      const matchingCanonicalSource = await post('/gm/dm-turn', { ...payload, transactionId: 'tx:canonical-source' });
      assert.equal(matchingCanonicalSource.status, 200, JSON.stringify(matchingCanonicalSource.body));
      assert.equal(calls, 2);
    });
  });
});

function auxiliaryTurnPlan(auxiliary, triggerGenerationConfiguration) {
  return {
    contractVersion: 1, id: 'turn:auxiliary-fast-path', turn: 1, kind: 'free-action',
    triggerRequestOptions: { backend: 'codex', auxiliary },
    ...(triggerGenerationConfiguration ? { triggerGenerationConfiguration } : {}),
    requiredFacts: [{ id: 'F1', fact: 'Cyran waits quietly.' }],
    narrativeBrief: {
      targetCharacters: 'Cyran', previousTail: 'Cyran stands in the hall.', playerAction: 'Wait.',
      stopCondition: 'After a quiet pause.', scene: { mode: 'daily' },
      foregroundCharacters: [{ id: 'player', name: 'Cyran' }],
      scenePolicy: { playerId: 'player', currentCharacterIds: ['player'], allowedEnterCharacterIds: [], allowedLeaveCharacterIds: [] },
      requiredFacts: [{ id: 'F1', fact: 'Cyran waits quietly.' }], forbiddenFacts: [],
      languageContext: { outputLanguage: 'en' }
    }
  };
}

function quietNarrative(options) {
  return { backend: options.backend, model: options.model, reasoningEffort: options.reasoningEffort,
    draft: { blocks: [{ id: 'b1', type: 'narration', text: 'Cyran waits quietly.', characterActions: [] }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} }, evidence: { F1: ['b1'] } },
    usage: { total_tokens: 1 }, latencyMs: 1 };
}

test('a separate writer is validated before DM work and never drives automatic trigger selection on retry', async () => {
  const primary = { backend: 'codex', model: 'gpt-5.6-terra', reasoningEffort: 'high' };
  const writer = { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'low' };
  const auxiliary = { mode: 'auto', profile: 'action-assessment' };
  const calls = [];
  await withBridge({
    dmGenerate: async (_messages, options) => {
      calls.push(['gm', options.model, options.reasoningEffort]);
      return { value: { kind: 'finish', scene: { beats: ['Cyran waits quietly.'], stop: 'After a pause.' } } };
    },
    narrate: async (_brief, options) => {
      calls.push(['writer', options.model, options.reasoningEffort]);
      return quietNarrative(options);
    }
  }, async ({ post }) => {
    const request = { session: makeSession(), action: 'Wait.', transactionId: 'tx:separate-writer',
      worldKey: 'archive-world', configuration: primary, auxiliary };
    const bad = await post('/gm/dm-turn', { ...request, narratorConfiguration: { ...writer, model: 'missing-writer' } });
    assert.equal(bad.status, 400);
    assert.deepEqual(calls, []);
    const dm = await post('/gm/dm-turn', { ...request, narratorConfiguration: { ...writer, apiKey: 'discard' } });
    assert.equal(dm.status, 200, JSON.stringify(dm.body));
    assert.deepEqual(dm.body.configuration, primary);
    assert.deepEqual(dm.body.narratorConfiguration, writer);
    const turnPlan = { ...auxiliaryTurnPlan(auxiliary), gmGenerationConfiguration: dm.body.configuration,
      generationConfiguration: dm.body.narratorConfiguration };
    const result = await post('/gm/turn', { turnPlan });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.deepEqual(result.body.configuration, writer);
    assert.deepEqual(result.body.auxiliaryConfiguration, dm.body.auxiliaryConfiguration);
    assert.equal(result.body.auxiliaryConfiguration.reasoningEffort, 'high');
    assert.deepEqual(calls, [['gm', primary.model, 'high'], ['writer', writer.model, 'low']]);
  });
});

test('DM and state-trigger HTTP retain a custom Auxiliary choice distinct from primary through changed defaults and UI', async () => {
  await withEnv({ AI_BACKEND: 'codex', AI_MODEL: 'gpt-5.6-sol', AI_REASONING_EFFORT: 'low' }, async () => {
    const primary = { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'low' };
    const custom = { mode: 'custom', model: 'gpt-5.6-terra', reasoningEffort: 'high', profile: 'utility' };
    const expectedAuxiliary = { backend: 'codex', model: custom.model, reasoningEffort: custom.reasoningEffort };
    const dmCalls = [];
    const auxiliaryCalls = [];
    await withBridge({
      dmGenerate: async (_messages, options) => {
        dmCalls.push({ backend: options.backend, model: options.model, reasoningEffort: options.reasoningEffort });
        return { value: { kind: 'finish', presentation: 'Cyran pauses.' }, usage: { total_tokens: 1 } };
      },
      assessStateTrigger: async (_request, options) => {
        auxiliaryCalls.push({ backend: options.backend, model: options.model, reasoningEffort: options.reasoningEffort });
        return { backend: options.backend, model: options.model, reasoningEffort: options.reasoningEffort,
          assessment: { conditions: [] }, usage: { total_tokens: 1 } };
      }
    }, async ({ post }) => {
      const first = await post('/gm/dm-turn', {
        session: makeSession(), action: 'Wait.', transactionId: 'tx:primary-custom-aux',
        worldKey: 'archive-world', configuration: primary, auxiliary: custom
      });
      assert.equal(first.status, 200, JSON.stringify(first.body));
      assert.deepEqual(first.body.configuration, primary);
      assert.deepEqual(first.body.auxiliaryConfiguration, expectedAuxiliary);

      process.env.AI_BACKEND = 'gemini';
      process.env.AI_MODEL = 'changed-default';
      const changedUi = { mode: 'custom', model: 'gpt-5.6-luna', reasoningEffort: 'max', profile: 'utility' };
      const assessed = await post('/gm/state-trigger-assessment', {
        backend: 'gemini', configuration: first.body.auxiliaryConfiguration,
        auxiliary: changedUi, conditions: []
      });
      assert.equal(assessed.status, 200, JSON.stringify(assessed.body));
      assert.deepEqual(assessed.body.configuration, expectedAuxiliary);
      assert.deepEqual(auxiliaryCalls, [expectedAuxiliary]);
      const resumed = await post('/gm/dm-turn', {
        session: makeSession(), action: 'Wait again.', transactionId: 'tx:primary-custom-aux-resumed',
        worldKey: 'archive-world', configuration: first.body.configuration,
        auxiliaryConfiguration: first.body.auxiliaryConfiguration, auxiliary: changedUi
      });
      assert.equal(resumed.status, 200, JSON.stringify(resumed.body));
      assert.deepEqual(resumed.body.configuration, primary);
      assert.deepEqual(resumed.body.auxiliaryConfiguration, expectedAuxiliary);
      assert.deepEqual(dmCalls, [primary, primary]);
    });
  });
});

test('GM fast-path freezes custom Auxiliary before Narrator runs and reuses the plan snapshot for later assessment and retry', async () => {
  await withEnv({ AI_BACKEND: 'codex', AI_MODEL: 'gpt-5.6-sol', AI_REASONING_EFFORT: 'low' }, async () => {
    const primary = { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'low' };
    const custom = { mode: 'custom', model: 'gpt-5.6-terra', reasoningEffort: 'high', profile: 'utility' };
    const expectedAuxiliary = { backend: 'codex', model: custom.model, reasoningEffort: custom.reasoningEffort };
    const auxiliaryCalls = [];
    const narrativeCalls = [];
    await withBridge({
      narrate: async (_brief, options) => {
        narrativeCalls.push({ backend: options.backend, model: options.model, reasoningEffort: options.reasoningEffort });
        process.env.AI_BACKEND = 'gemini';
        process.env.AI_MODEL = 'later-ui-model';
        return quietNarrative(options);
      },
      assessStateTrigger: async (_request, options) => {
        auxiliaryCalls.push({ backend: options.backend, model: options.model, reasoningEffort: options.reasoningEffort });
        return { backend: options.backend, model: options.model, reasoningEffort: options.reasoningEffort,
          assessment: { conditions: [] }, usage: { total_tokens: 1 } };
      }
    }, async ({ post }) => {
      const first = await post('/gm/turn', { configuration: primary, turnPlan: auxiliaryTurnPlan(custom) });
      assert.equal(first.status, 200, JSON.stringify(first.body));
      assert.deepEqual(first.body.configuration, primary);
      assert.deepEqual(first.body.auxiliaryConfiguration, expectedAuxiliary);
      const assessed = await post('/gm/state-trigger-assessment', {
        configuration: first.body.auxiliaryConfiguration,
        auxiliary: { mode: 'custom', model: 'gpt-5.6-luna', reasoningEffort: 'max' }, conditions: []
      });
      assert.equal(assessed.status, 200, JSON.stringify(assessed.body));
      assert.deepEqual(assessed.body.configuration, expectedAuxiliary);
      const retried = await post('/gm/turn', {
        configuration: primary,
        turnPlan: auxiliaryTurnPlan({ mode: 'custom', model: 'gpt-5.6-luna', reasoningEffort: 'max' }, assessed.body.configuration)
      });
      assert.equal(retried.status, 200, JSON.stringify(retried.body));
      assert.deepEqual(retried.body.auxiliaryConfiguration, expectedAuxiliary);
      assert.deepEqual(auxiliaryCalls, [expectedAuxiliary]);
      assert.deepEqual(narrativeCalls, [primary, primary]);
    });
  });
});

test('explicit Auxiliary backend overrides mutable defaults while auto HTTP choices follow the existing selector', async () => {
  await withEnv({
    AI_BACKEND: 'gemini', AI_MODEL: 'mutable-api-default', GEMINI_API_KEY: 'fixture-gemini-key',
    GEMINI_MODEL: 'gemini-primary-default', GEMINI_AUXILIARY_MODEL: 'gemini-auxiliary-default',
    GEMINI_REASONING_EFFORT: 'low', AI_API_URL: 'https://fixture.invalid/chat', AI_API_KEY: 'fixture-api-key'
  }, async () => {
    const primary = { backend: 'codex', model: 'gpt-5.6-sol', reasoningEffort: 'ultra' };
    const auxiliary = { mode: 'auto', profile: 'high-risk-structured-mechanics' };
    const expectedAuto = selectAuxiliaryGenerationOptions({
      ...auxiliary, narrativeModel: primary.model, narrativeReasoningEffort: primary.reasoningEffort
    });
    assert.notEqual(expectedAuto.model, primary.model);
    assert.deepEqual(resolveAuxiliaryGenerationOptions({
      backend: 'codex', auxiliary, model: primary.model, reasoningEffort: primary.reasoningEffort
    }), expectedAuto);
    assert.deepEqual(resolveAuxiliaryGenerationOptions({}), {
      backend: 'gemini', model: 'gemini-auxiliary-default', reasoningEffort: 'low'
    });
    assert.deepEqual(resolveAuxiliaryGenerationOptions({
      backend: 'api', auxiliary: { mode: 'custom', model: 'api-custom-aux', reasoningEffort: null }
    }), { backend: 'api', model: 'api-custom-aux', reasoningEffort: null });
    const calls = [];
    await withBridge({
      dmGenerate: async () => ({ value: { kind: 'finish' }, usage: { total_tokens: 1 } }),
      assessStateTrigger: async (_request, options) => {
        calls.push({ backend: options.backend, model: options.model, reasoningEffort: options.reasoningEffort });
        return { backend: options.backend, model: options.model, reasoningEffort: options.reasoningEffort,
          assessment: { conditions: [] }, usage: { total_tokens: 1 } };
      }
    }, async ({ post }) => {
      const directed = await post('/gm/dm-turn', {
        session: makeSession(), action: 'Wait.', transactionId: 'tx:auto-aux',
        worldKey: 'archive-world', configuration: primary, auxiliary
      });
      assert.equal(directed.status, 200, JSON.stringify(directed.body));
      assert.deepEqual(directed.body.auxiliaryConfiguration, expectedAuto);
      const assessed = await post('/gm/state-trigger-assessment', {
        backend: primary.backend, auxiliary, model: primary.model, reasoningEffort: primary.reasoningEffort, conditions: []
      });
      assert.equal(assessed.status, 200, JSON.stringify(assessed.body));
      assert.deepEqual(assessed.body.configuration, expectedAuto);
      assert.deepEqual(calls, [expectedAuto]);
    });
  });
});
