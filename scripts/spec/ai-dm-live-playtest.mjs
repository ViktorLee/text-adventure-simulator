#!/usr/bin/env node
// Manual, isolated real-model probe. No provider is contacted without --live.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { createAiBridge } from '../ai-bridge.mjs';
import { listCodexGenerationModels } from '../codex-model-catalog.mjs';
import { callNarrativeModel, callStrictJsonMessages, loadLocalEnv, resolveCodexExecutable, setCodexModelCatalog } from '../ai-narrative-smoke.mjs';
import { readSaveSnapshot, writeSaveSnapshot } from '../library-manager.mjs';
import { prepareNarrativeHistory } from '../narrative-archive.mjs';

const require = createRequire(import.meta.url);
const sessions = require('../../src/runtime/session-v2.js');
const sessionRuntime = require('../../src/session-runtime.js');
const gm = require('../../src/gm-runtime.js');
const dm = require('../../src/runtime/dm-runtime.js');
const objects = require('../../src/runtime/object-runtime.js');
const history = require('../../src/runtime/history-runtime.js');
const atomic = require('../../src/runtime/atomic-guard.js');
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const timestamp = '2026-11-05T08:00:00.000Z';
const auxiliary = Object.freeze({ backend: 'codex', model: 'gpt-6.1-terra', reasoningEffort: 'low' });

function argumentsFor(argv) {
  const result = { live: false, model: 'gpt-6.1-sol', effort: 'low', codex: null, output: null, resumeFrom: null, scenario: null };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--live') { result.live = true; continue; }
    if (!['--model', '--effort', '--codex', '--output', '--resume-from', '--scenario'].includes(argument) || !argv[index + 1] || argv[index + 1].startsWith('--')) {
      throw new Error('Usage: node scripts/spec/ai-dm-live-playtest.mjs [--live] [--model MODEL] [--effort EFFORT] [--codex ABSOLUTE_EXECUTABLE] [--output DIRECTORY] [--resume-from RUN_DIRECTORY] [--scenario conversation|pursuit]');
    }
    result[argument === '--resume-from' ? 'resumeFrom' : argument.slice(2)] = argv[++index];
  }
  if (!/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(result.model)) throw new Error('Invalid model name.');
  if (!['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'].includes(result.effort)) throw new Error('Invalid reasoning effort.');
  if (result.scenario && !['conversation', 'pursuit'].includes(result.scenario)) throw new Error('Invalid scenario.');
  if (result.codex && (!path.isAbsolute(result.codex) || !fs.statSync(result.codex).isFile())) {
    throw new Error('--codex must name an existing absolute executable path.');
  }
  const requestedOutput = result.output || 'artifacts/ai-dm-live-playtest';
  result.output = path.resolve(repoRoot, requestedOutput);
  const relativeOutput = path.relative(repoRoot, result.output);
  if (!path.isAbsolute(requestedOutput) && (relativeOutput === '..' || relativeOutput.startsWith('..' + path.sep))) {
    throw new Error('Relative --output must stay inside the workspace.');
  }
  if (result.resumeFrom) result.resumeFrom = path.resolve(repoRoot, result.resumeFrom);
  return result;
}

function fact(id, text, relatedRefs = []) {
  return { id, text, status: 'active', sourceRefs: ['fixture:' + id], relatedRefs, createdTurn: 0, visibility: 'public' };
}

function actor(instanceId, name, locationId, areaId, details = {}) {
  return {
    instanceId, templateId: 'template:' + instanceId, name, presence: 'present', locationId, areaId,
    hardFacts: [], capabilities: { canMove: true, canSpeak: true, canRespond: true },
    resources: [{ id: 'health', name: '体力', resourceRole: 'health', current: 10, min: 0, max: 10 }],
    skills: [], abilities: [], statuses: [], relationships: {}, knowledge: [], controlledItems: {}, ...details
  };
}

function createScenario({ key, title, locationId, areas, actors, party = [], facts, opening, inputs, groundItems = [] }) {
  const first = areas[0];
  const locations = [{ id: locationId, name: title, areas }];
  const overlays = Object.fromEntries(areas.map(area => [area.id, {
    name: area.name, locationName: title, summary: area.summary, exits: area.exits
  }]));
  const session = sessions.createSessionV2({
    sessionId: 'save-' + key, timestamp,
    worldRef: { id: key, title, version: '1.0.0', hash: 'synthetic-' + key, sourceLanguage: 'zh-CN', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: {
      id: 'player:' + key, name: '旅人', hardFacts: ['一名正在旅途中的旅人。'],
      capabilities: { canMove: true, canSpeak: true, canRespond: true },
      resources: [{ id: 'health', name: '体力', resourceRole: 'health', current: 10, min: 0, max: 10 }],
      skills: [{ id: 'skill:agility', name: '敏捷', modifier: 2 }, { id: 'skill:notice', name: '观察', modifier: 2 }],
      inventory: [], equipment: [], abilities: [], statuses: []
    },
    actorInstances: actors,
    party: { memberActorIds: party },
    locationState: {
      currentLocationId: locationId, currentAreaId: first.id, visitedAreaIds: [first.id],
      discoveredLocationIds: [locationId], discoveredAreaIds: areas.map(area => area.id), sessionAreaOverlays: overlays
    },
    scene: {
      areaId: first.id, actorInstanceIds: actors.map(entry => entry.instanceId),
      actorInteractionModes: Object.fromEntries(actors.map(entry => [entry.instanceId, 'present'])), unresolvedEventIds: []
    },
    quests: [], canon: { facts, events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [{
      id: 'record:' + key + ':opening', turn: 0, kind: 'opening', action: '', text: opening,
      blocks: [{ id: 'block:' + key + ':opening', type: 'narration', characterActions: [], text: opening }],
      settlements: [], createdAt: timestamp
    }] },
    groundItems
  });
  const runtimeContext = {
    timestamp, locationCatalog: locations, world: { worldMap: { locations } },
    resolverContext: {
      locationCatalog: locations, locationByArea: Object.fromEntries(areas.map(area => [area.id, locationId])),
      reachableLocationIds: [locationId], reachableAreaIds: areas.map(area => area.id)
    }
  };
  return { key, title, session, runtimeContext, inputs, facts, areas };
}

function fixtures() {
  const inn = 'location:conversation-inn';
  const common = 'area:conversation-common-room';
  const landing = 'area:conversation-ferry';
  const innkeeper = 'actor:conversation-innkeeper';
  const conversation = createScenario({
    key: 'playtest-conversation', title: '河湾镇', locationId: inn,
    areas: [
      { id: common, name: '柳枝旅店大堂', summary: '炉火温暖，窗外正下雨。旅店老板在柜台后擦拭杯子。', exits: [{ id: landing, name: '渡口', summary: '沿高堤与石阶可达渡口。' }] },
      { id: landing, name: '渡口', summary: '渡船停在河边木桩旁。', exits: [{ id: common, name: '柳枝旅店大堂' }] }
    ],
    actors: [actor(innkeeper, '乔婶', inn, common, {
      role: '柳枝旅店的老板', summary: '在河湾镇经营旅店多年的老板，熟悉镇上的路和渡船。',
      hardFacts: ['性格谨慎又热心，说话直爽，关心客人是否会在雨里摔倒。'],
      speechGuidance: '用亲切而实在的口吻说话，偶尔带一点干巴巴的幽默。',
      currentDesire: '照看店里的客人，帮助旅人平安找到渡口。',
      knowledge: ['从旅店门口左转上高堤，沿堤直行到旧柳树，再从石阶下到渡口。', '渡工傍晚的告示说夜雨可能持续到明早。雨天高堤比低洼河岸路稳妥，石阶仍可能湿滑。']
    })],
    facts: [
      fact('fact:conversation-route', '从柳枝旅店门口左转上高堤，沿堤直行到旧柳树，再从石阶下到渡口。', [innkeeper, common, landing]),
      fact('fact:conversation-weather', '现在正在下雨。渡工傍晚的告示说夜雨可能持续到明早；雨天高堤比低洼河岸路稳妥，石阶仍可能湿滑。', [innkeeper, common, landing]),
      fact('fact:conversation-ferry', '渡口有明早的船。', [landing])
    ],
    opening: '夜雨敲着柳枝旅店的窗。乔婶站在柜台后，旅人走近问路。',
    inputs: ['老板，从这里去渡口怎么走？我得赶明早的船。', '那明早要是还下雨，怎么走比较稳妥？']
  });
  const hall = 'location:pursuit-inn';
  const room = 'area:pursuit-room';
  const alley = 'area:pursuit-alley';
  const companion = 'actor:pursuit-ilia';
  const guards = ['actor:pursuit-guard-one', 'actor:pursuit-guard-two'];
  const item = (objectId, name, description) => ({
    objectId, stackId: 'stack:' + objectId, itemTemplateId: 'template:' + objectId, name, quantity: 1,
    data: { description }, locationId: hall, areaId: room
  });
  const pursuit = createScenario({
    key: 'playtest-pursuit', title: '旧桥街', locationId: hall,
    areas: [
      { id: room, name: '旅店大堂', summary: '炉边有一堆冷灰，长桌横在屋中，后门通向巷子。追兵正从前门逼近。', exits: [{ id: alley, name: '后门通往巷子', summary: '一扇未上锁的后门通向窄巷。' }] },
      { id: alley, name: '后巷', summary: '狭窄的巷子通向街角。', exits: [{ id: room, name: '旅店后门' }] }
    ],
    actors: [
      actor(companion, '伊莉娅', hall, room, { role: '旅人的同行者', summary: '伊莉娅站在旅人身旁，能够行动，愿意一同撤离。', hardFacts: ['她能够自行移动并回应旅人。'] }),
      ...guards.map((id, index) => actor(id, '追兵' + (index + 1), hall, room, {
        role: '追兵', summary: '正从前门方向逼近旅人和伊莉娅。', hardFacts: ['能够自行移动。']
      }))
    ],
    party: [companion],
    groundItems: [
      item('object:pursuit-cold-ash', '炉边冷灰', '炉边一堆已冷却的灰，可以抓起扬撒。'),
      item('object:pursuit-table', '长桌', '一张横在大堂中的木长桌，可以翻越，也可以被移动。')
    ],
    facts: [
      fact('fact:pursuit-ash', '炉边有一堆冷灰，可以抓起扬撒。', ['object:pursuit-cold-ash', room]),
      fact('fact:pursuit-table', '一张木长桌横在屋中，可以翻越，也可以移动。', ['object:pursuit-table', room]),
      fact('fact:pursuit-exit', '大堂后门没有上锁，通向一条窄巷。', [room, alley]),
      fact('fact:pursuit-positions', '伊莉娅在旅人身旁，两名追兵正从前门方向逼近；三人都能够移动。', [companion, ...guards, room])
    ],
    opening: '两名追兵从前门逼近。伊莉娅就在旅人身旁，炉边的冷灰、屋中的长桌和通向巷子的后门都在眼前。',
    inputs: ['我抓起炉边的冷灰扬向逼近的追兵，拉住伊莉娅，翻过桌子从后门撤进巷子。']
  });
  return [conversation, pursuit];
}

function validSession(session) {
  const validation = sessions.validateSessionV2(session);
  assert.equal(validation.ok, true, JSON.stringify(validation.errors));
}

function stateSummary(session) {
  return {
    revision: session.revision, turn: session.turn, location: session.locationState,
    actors: session.actorInstances.map(({ instanceId, name, presence, locationId, areaId }) => ({ instanceId, name, presence, locationId, areaId })),
    party: session.party, objects: objects.projectObjects(session), resources: session.player.resources,
    facts: session.canon.facts, narrativeRecordIds: session.narrative.records.map(record => record.id)
  };
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

function writeWorld(worldsRoot, scenario) {
  const root = path.join(worldsRoot, scenario.key);
  const entityId = 'entity:' + scenario.key + ':scene';
  writeJson(path.join(root, 'manifest.json'), {
    id: scenario.key, packageFormat: 'tas-world', worldVersion: '1.0.0', language: 'zh-CN',
    source: { canonicalSha256: scenario.session.worldRef.hash },
    catalogs: { entities: 'entities.json', byKind: 'by-kind.json', lore: 'lore.json', prompts: 'prompts.json' }
  });
  writeJson(path.join(root, 'entities.json'), [{ id: entityId, name: scenario.title, kind: 'location', source: { sourceId: scenario.key }, path: 'scene.json' }]);
  writeJson(path.join(root, 'scene.json'), { id: entityId, name: scenario.title, kind: 'location', content: { gmSummary: scenario.facts.map(entry => entry.text).join(' ') } });
  writeJson(path.join(root, 'by-kind.json'), { location: [entityId] });
  writeJson(path.join(root, 'lore.json'), []);
  writeJson(path.join(root, 'prompts.json'), []);
}

function checkpoint(savesRoot, session) {
  writeSaveSnapshot(savesRoot, { id: session.sessionId, state: session });
  const saved = readSaveSnapshot(savesRoot, session.sessionId);
  const reopened = sessions.normalizeSessionV2(sessionRuntime.hydrateSession(saved.state));
  validSession(reopened);
  assert.deepEqual(stateSummary(reopened), stateSummary(session), 'Checkpoint must retain state, object ownership, and actor locations.');
  return reopened;
}

function resumeError(code) {
  const error = new Error('Resume evidence failed validation.');
  error.code = code;
  return error;
}

function loadResume(options, scenarios) {
  if (!options.resumeFrom) return new Map();
  if (!/^run-[a-z0-9]+$/i.test(path.basename(options.resumeFrom))) throw resumeError('RESUME_DIRECTORY_INVALID');
  const prior = JSON.parse(fs.readFileSync(path.join(options.resumeFrom, 'report.json'), 'utf8'));
  if (prior.configuration?.backend !== 'codex' || prior.configuration.model !== options.model
    || prior.configuration.reasoningEffort !== options.effort) throw resumeError('RESUME_CONFIGURATION_MISMATCH');
  const cached = new Map();
  for (const scenario of scenarios) {
    const fixture = JSON.parse(fs.readFileSync(path.join(options.resumeFrom, 'fixture-' + scenario.key + '.json'), 'utf8'));
    if (!isDeepStrictEqual(fixture, scenario)) throw resumeError('RESUME_FIXTURE_MISMATCH');
    const oldScenario = prior.scenarios?.find(entry => entry.key === scenario.key);
    if (!oldScenario || !isDeepStrictEqual(oldScenario.inputs, scenario.inputs) || !Array.isArray(oldScenario.turns)) {
      throw resumeError('RESUME_SCENARIO_MISMATCH');
    }
    const seen = new Set();
    for (const turn of oldScenario.turns) {
      if (!Number.isInteger(turn.index) || turn.index < 1 || turn.index > scenario.inputs.length
        || seen.has(turn.index) || turn.input !== scenario.inputs[turn.index - 1]) throw resumeError('RESUME_INPUT_MISMATCH');
      seen.add(turn.index);
      // Resuming a committed scenario would require rehydrating its committed history, which this probe does not do.
      if (turn.status === 'committed' || turn.after || turn.phase === 'complete') throw resumeError('RESUME_ALREADY_COMMITTED');
      if (!turn.dm?.decision) continue;
      const expectedId = `tx:${scenario.key}:${turn.index}`;
      const receipt = turn.dm.receipt;
      if (!['running', 'failed'].includes(turn.status) || !['gm-begin', 'narrator-request'].includes(turn.phase)
        || !Array.isArray(turn.dm.decision.actions) || !turn.dm.resolution || !Array.isArray(turn.dm.models) || !turn.dm.models.length
        || receipt?.committed !== false || receipt.transactionId !== expectedId
        || receipt.baseRevision !== scenario.session.revision || turn.before?.revision !== scenario.session.revision
        || !isDeepStrictEqual(turn.before, stateSummary(scenario.session))) throw resumeError('RESUME_TURN_MISMATCH');
      cached.set(expectedId, { dm: structuredClone(turn.dm), before: structuredClone(turn.before), run: path.basename(options.resumeFrom), scenario: scenario.key, index: turn.index });
    }
  }
  return cached;
}

function makeReport(directory, options, scenarios) {
  fs.mkdirSync(directory, { recursive: true });
  const runDir = fs.mkdtempSync(path.join(directory, 'run-'));
  const report = {
    status: 'running', statusScope: 'pipeline', scenarioFilter: options.scenario || 'all',
    configuration: { backend: 'codex', model: options.model, reasoningEffort: options.effort, auxiliary, timeoutMs: 240000, codexOverride: Boolean(options.codex) },
    auxiliaryModelCalls: 0, modelAttempts: [], ...(options.resumeFrom ? { resumeFrom: path.basename(options.resumeFrom) } : {}),
    scenarios: scenarios.map(scenario => ({ key: scenario.key, title: scenario.title, inputs: scenario.inputs, turns: [] }))
  };
  function flush() {
    writeJson(path.join(runDir, 'report.json'), report);
    const lines = ['# AI DM 真实模型试玩', '', `管线状态：${report.status}`, '', `主模型：${options.model} / ${options.effort}；辅助模型：${auxiliary.model} / low（实际调用 ${report.auxiliaryModelCalls} 次）`, ''];
    for (const scenario of report.scenarios) {
      lines.push(`## ${scenario.title}`, '');
      for (const turn of scenario.turns) {
        lines.push(`### 第 ${turn.index} 轮 — ${turn.status}`, '', `输入：${turn.input}`, '', `阶段：${turn.phase}`, '');
        if (turn.narrator?.renderedText) lines.push('正文：', '', turn.narrator.renderedText, '');
        if (turn.error) lines.push(`错误：${turn.error.name} / ${turn.error.code} / ${turn.error.publicCode} / cause ${turn.error.causeCode}${turn.error.message ? ' — ' + turn.error.message : ''}`, '');
        if (turn.requestedOutcome) {
          const outcome = turn.requestedOutcome;
          lines.push(`后巷目标（${outcome.targetAreaId}）：玩家 ${outcome.playerAreaId}，匹配 ${outcome.playerInRequestedArea}；伊莉娅 ${outcome.companionAreaId}，匹配 ${outcome.companionInRequestedArea}。`, '');
        }
        lines.push('DM 决定、查询、实际检定、状态变化、模型和持久化证据见同目录 report.json。', '');
      }
    }
    fs.writeFileSync(path.join(runDir, 'report.md'), lines.join('\n'), 'utf8');
  }
  for (const scenario of scenarios) writeJson(path.join(runDir, 'fixture-' + scenario.key + '.json'), scenario);
  flush();
  return { runDir, report, flush };
}

async function post(base, route, payload) {
  const startedAt = Date.now();
  const content = JSON.stringify(payload);
  const response = await new Promise((resolve, reject) => {
    const request = http.request(base + route, {
      method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(content) }
    }, incoming => {
      let text = '';
      incoming.setEncoding('utf8');
      incoming.on('data', chunk => { text += chunk; });
      incoming.on('error', reject);
      incoming.on('aborted', () => {
        const error = new Error('Local bridge response was interrupted.');
        error.code = 'BRIDGE_RESPONSE_ABORTED';
        reject(error);
      });
      incoming.on('end', () => resolve({ status: incoming.statusCode, text }));
    });
    request.on('error', reject);
    request.end(content);
  });
  let body;
  try { body = JSON.parse(response.text); }
  catch (cause) {
    const error = new Error('Invalid JSON from local bridge.');
    error.code = 'BRIDGE_INVALID_JSON';
    error.cause = cause;
    error.httpStatus = response.status;
    throw error;
  }
  if (response.status < 200 || response.status >= 300 || body.ok !== true) {
    const error = new Error('Bridge request failed.');
    error.code = 'HTTP_' + response.status;
    error.httpStatus = response.status;
    error.publicCode = body.code;
    if (response.status === 400 && route === '/gm/turn'
      && body.error === 'brief.requiredFacts must contain at least one fact.') error.safeMessage = body.error;
    throw error;
  }
  return { body, elapsedMs: Date.now() - startedAt };
}

function errorInfo(error, allowLocalMessage = false, allowNetworkMessage = false) {
  const safe = value => /^[a-z0-9_-]{1,80}$/i.test(String(value || '')) ? String(value) : 'unknown';
  const result = { name: safe(error?.name), code: safe(error?.code), publicCode: safe(error?.publicCode), causeCode: safe(error?.cause?.code) };
  if (Number.isInteger(error?.httpStatus)) result.httpStatus = error.httpStatus;
  const networkCodes = new Set(['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE', 'EHOSTUNREACH', 'ENOTFOUND', 'EAI_AGAIN',
    'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET', 'ERR_STREAM_PREMATURE_CLOSE', 'BRIDGE_RESPONSE_ABORTED']);
  const networkError = allowNetworkMessage && (networkCodes.has(error?.code) || networkCodes.has(error?.cause?.code));
  const cleanMessage = value => {
    const message = String(value || '').replace(/[\r\n\t]/g, ' ').slice(0, 320);
    return message && !/authorization|bearer|credential|cookie|stderr|api.?key|secret|token|auth/i.test(message) ? message : '';
  };
  const message = cleanMessage(error?.safeMessage || ((allowLocalMessage || networkError) ? error?.message : '')
    || (error?.code === 'BRIDGE_INVALID_JSON' ? 'Invalid JSON from local bridge.' : ''));
  if (message) result.message = message;
  const causeMessage = networkError ? cleanMessage(error?.cause?.message) : '';
  if (causeMessage) result.causeMessage = causeMessage;
  return result;
}

function instrumentProvider(kind, invoke, ensureSelectedCodex, sink, currentAttempt) {
  return async (...args) => {
    const startedAt = Date.now();
    const attempt = { ...currentAttempt.value, kind, status: 'running', startedAt: new Date(startedAt).toISOString(), requestedModel: args[1]?.model || null };
    sink.report.modelAttempts.push(attempt);
    sink.flush();
    console.log(`[模型 ${kind}] start ${attempt.requestedModel || 'unknown'}`);
    try {
      await ensureSelectedCodex();
      const result = await invoke(...args);
      Object.assign(attempt, {
        status: 'complete', model: result?.model || null, backend: result?.backend || null,
        reasoningEffort: result?.reasoningEffort ?? null, usage: result?.usage || null,
        latencyMs: result?.latencyMs ?? null, elapsedMs: Date.now() - startedAt
      });
      if (kind === 'dm') attempt.value = result?.value ?? result?.draft ?? null;
      if (attempt.model === auxiliary.model) sink.report.auxiliaryModelCalls += 1;
      sink.flush();
      console.log(`[模型 ${kind}] end ${attempt.model || 'unknown'} ${attempt.elapsedMs}ms`);
      return result;
    } catch (error) {
      attempt.status = 'failed';
      attempt.elapsedMs = Date.now() - startedAt;
      attempt.error = errorInfo(error);
      sink.flush();
      console.log(`[模型 ${kind}] failed ${attempt.elapsedMs}ms`);
      throw error;
    }
  };
}

async function playTurn({ scenario, record, state, savesRoot, base, generation, sink, resume, currentAttempt, index, action }) {
  const turn = { index, input: action, status: 'running', phase: 'dm-request', before: stateSummary(state) };
  record.turns.push(turn);
  sink.flush();
  const transactionId = `tx:${scenario.key}:${index}`;
  console.log(`[${scenario.key} ${index}/${scenario.inputs.length}] DM`);
  try {
    const source = structuredClone(state);
    const prior = resume.get(transactionId);
    let decision;
    if (prior) {
      if (!isDeepStrictEqual(turn.before, prior.before) || source.revision !== prior.dm.receipt.baseRevision) {
        throw resumeError('RESUME_LIVE_STATE_MISMATCH');
      }
      turn.dm = { ...structuredClone(prior.dm), reusedFrom: { run: prior.run, scenario: prior.scenario, index: prior.index } };
      decision = turn.dm;
      console.log(`[${scenario.key} ${index}/${scenario.inputs.length}] 复用先前 DM 决定`);
    } else {
      currentAttempt.value = { scenario: scenario.key, transactionId, phase: 'dm' };
      const dmResponse = await post(base, '/gm/dm-turn', {
        session: source, action, transactionId, worldKey: scenario.key, runtimeContext: scenario.runtimeContext,
        configuration: generation, auxiliaryConfiguration: auxiliary
      });
      decision = dmResponse.body;
      turn.dm = {
        decision: decision.decision || null, clarification: decision.clarification || null, queryLog: decision.queryLog || [],
        receipt: decision.receipt || null, resolution: decision.resolution || null,
        models: decision.models || [], usage: decision.usage || null, latencyMs: decision.latencyMs ?? null,
        requestElapsedMs: dmResponse.elapsedMs, configuration: decision.configuration
      };
    }
    sink.flush();
    if (decision.clarification) {
      turn.status = 'clarification';
      turn.phase = 'dm-clarification';
      sink.flush();
      return null;
    }
    assert.ok(decision.decision && Array.isArray(decision.decision.actions), 'DM returned no decision.');
    turn.phase = 'gm-begin';
    const transaction = gm.beginDmTurnV2(source, {
      action, transactionId, dmDecision: decision.decision, now: timestamp,
      generationConfiguration: generation, dmModels: decision.models, dmQueryLog: decision.queryLog
    }, sessionRuntime, scenario.runtimeContext);
    assert.deepEqual(state, source, 'GM planning must not mutate the committed session.');
    turn.gm = { receipt: transaction.dmReceipt, checks: transaction.resolution.checks, approvedOps: transaction.resolution.approvedOps };
    transaction.plan.triggerGenerationConfiguration = auxiliary;
    turn.phase = 'narrator-request';
    sink.flush();
    console.log(`[${scenario.key} ${index}/${scenario.inputs.length}] Narrator`);
    currentAttempt.value = { scenario: scenario.key, transactionId, phase: 'narrator' };
    const narratorResponse = await post(base, '/gm/turn', { turnPlan: transaction.plan, configuration: generation });
    const narration = narratorResponse.body;
    turn.narrator = {
      renderedText: narration.renderedText, draft: narration.draft,
      model: narration.model || null, reasoningEffort: narration.reasoningEffort || null,
      usage: narration.usage || null, latencyMs: narration.latencyMs ?? null, requestElapsedMs: narratorResponse.elapsedMs,
      narrativeGenerationOk: narration.narrativeGenerationOk, fallbackUsed: narration.fallbackUsed,
      fallbackReason: narration.fallbackReason, validationErrors: narration.validationErrors,
      validationWarnings: narration.validationWarnings, generationAttempts: (narration.generationAttempts || []).map(attempt => ({
        kind: attempt.kind, model: attempt.model, backend: attempt.backend, reasoningEffort: attempt.reasoningEffort,
        usage: attempt.usage, latencyMs: attempt.latencyMs, result: attempt.result,
        validationError: attempt.validationError, validationErrors: attempt.validationErrors, validationWarnings: attempt.validationWarnings,
        authorityBlockedCodes: attempt.authorityBlockedCodes, errorCode: attempt.errorCode
      })),
      normalizationActions: narration.normalizationActions, configuration: narration.configuration
    };
    turn.phase = 'gm-stage';
    sink.flush();
    const staged = gm.stageTurnV2(transaction, narration, sessionRuntime, source);
    validSession(staged.nextSession);
    gm.preflightTurnV2(state, staged);
    turn.appliedOps = staged.appliedOps;
    turn.phase = 'history-prepare';
    const prepared = history.prepareHistorySegment(source, staged.nextSession, { transactionId });
    staged.nextSession.narrative.history = prepared.descriptor;
    turn.history = prepareNarrativeHistory(savesRoot, source.sessionId, prepared.segment);
    turn.phase = 'atomic-persist-apply';
    let memory = structuredClone(state);
    const values = new Map([['current', JSON.stringify(state)]]);
    const storage = {
      getItem: key => values.has(key) ? values.get(key) : null,
      setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key)
    };
    atomic.persistApplyCandidate({
      candidate: staged.nextSession,
      persist: candidate => atomic.persistStrictCandidate({ storage, key: 'current', candidate }),
      apply: candidate => { memory = structuredClone(candidate); },
      snapshot: () => structuredClone(memory), restore: previous => { memory = structuredClone(previous); },
      isCurrent: () => memory.sessionId === source.sessionId
    });
    assert.deepEqual(JSON.parse(storage.getItem('current')), memory, 'Persisted and applied candidates must agree.');
    turn.phase = 'checkpoint-reopen';
    const reopened = checkpoint(savesRoot, memory);
    turn.after = stateSummary(reopened);
    if (scenario.key === 'playtest-pursuit') {
      const targetAreaId = 'area:pursuit-alley';
      const playerAreaId = reopened.locationState.currentAreaId;
      const companionAreaId = reopened.actorInstances.find(actor => actor.instanceId === 'actor:pursuit-ilia')?.areaId ?? null;
      turn.requestedOutcome = { targetAreaId, playerAreaId, playerInRequestedArea: playerAreaId === targetAreaId,
        companionAreaId, companionInRequestedArea: companionAreaId === targetAreaId };
    }
    writeJson(path.join(sink.runDir, `${scenario.key}-turn-${index}-session.json`), reopened);
    turn.status = 'committed';
    turn.phase = 'complete';
    sink.flush();
    console.log(`[${scenario.key} ${index}/${scenario.inputs.length}] 已保存并重开，revision ${reopened.revision}`);
    return reopened;
  } catch (error) {
    turn.status = 'failed';
    turn.error = errorInfo(error, ['gm-begin', 'gm-stage', 'history-prepare', 'atomic-persist-apply', 'checkpoint-reopen'].includes(turn.phase),
      ['dm-request', 'narrator-request'].includes(turn.phase));
    sink.flush();
    console.log(`[${scenario.key} ${index}/${scenario.inputs.length}] ${turn.phase} 失败，已保存阶段证据`);
    return null;
  }
}

async function main() {
  const options = argumentsFor(process.argv.slice(2));
  const scenarios = fixtures().filter(scenario => !options.scenario || scenario.key === 'playtest-' + options.scenario);
  assert.ok(scenarios.length > 0, 'At least one selected scene is required.');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-ai-dm-playtest-'));
  const worldsRoot = path.join(root, 'worlds');
  const savesRoot = path.join(root, 'saves');
  let bridge;
  let sink;
  let setupPhase = 'fixture-validation';
  try {
    for (const scenario of scenarios) {
      validSession(scenario.session);
      writeWorld(worldsRoot, scenario);
      scenario.session = checkpoint(savesRoot, scenario.session);
      const request = dm.buildDmRequest(scenario.session, { action: scenario.inputs[0], transactionId: 'tx:fixture-validation' }, scenario.runtimeContext);
      assert.equal(request.playerAction, scenario.inputs[0]);
      assert.ok(request.actors.length > 0);
    }
    setupPhase = 'resume-validation';
    const resume = loadResume(options, scenarios);
    if (!options.live) {
      bridge = createAiBridge({ host: '127.0.0.1', port: 0, worldsRoot, savesRoot,
        envLocalPath: path.join(root, 'env'), gameSettingsPath: path.join(root, 'settings.json'), runtimeRoot: path.join(root, 'runtime'), logError: () => {} });
      await bridge.listen();
      console.log(`准备完成：${scenarios.length} 个场景，${scenarios.reduce((count, scenario) => count + scenario.inputs.length, 0)} 条输入；主模型 ${options.model}/${options.effort}，辅助 ${auxiliary.model}/low，超时 240000 ms${options.resumeFrom ? `；已校验 ${resume.size} 个可复用 DM 决定` : ''}。未调用模型。`);
      return;
    }
    sink = makeReport(options.output, options, scenarios);
    console.log(`证据目录：${sink.runDir}`);
    setupPhase = 'load-local-env';
    await loadLocalEnv();
    if (options.codex) process.env.AI_CODEX_PATH = options.codex;
    process.env.AI_TIMEOUT_MS = '240000';
    setupPhase = 'select-codex';
    const selectedCodex = await resolveCodexExecutable();
    const sameExecutable = (left, right) => process.platform === 'win32'
      ? path.resolve(left).toLowerCase() === path.resolve(right).toLowerCase()
      : path.resolve(left) === path.resolve(right);
    if (options.codex && !sameExecutable(selectedCodex, options.codex)) {
      const error = new Error('The specified Codex executable was not selected.');
      error.code = 'CODEX_SELECTION_MISMATCH';
      throw error;
    }
    process.env.AI_CODEX_PATH = selectedCodex;
    setupPhase = 'model-catalog';
    const catalog = await listCodexGenerationModels({ executable: selectedCodex });
    for (const configuration of [{ model: options.model, reasoningEffort: options.effort }, auxiliary]) {
      const match = catalog.models.find(entry => entry.id === configuration.model);
      if (!match || !match.reasoningEfforts.includes(configuration.reasoningEffort)) {
        const error = new Error('Requested model or effort is unavailable.');
        error.code = 'MODEL_UNAVAILABLE';
        throw error;
      }
    }
    setCodexModelCatalog(catalog);
    const generation = Object.freeze({ backend: 'codex', model: options.model, reasoningEffort: options.effort });
    const ensureSelectedCodex = async () => {
      if (!sameExecutable(await resolveCodexExecutable(), selectedCodex)) {
        const error = new Error('The selected Codex executable is no longer available.');
        error.code = 'CODEX_SELECTION_MISMATCH';
        throw error;
      }
    };
    const currentAttempt = { value: null };
    setupPhase = 'bridge-listen';
    bridge = createAiBridge({ host: '127.0.0.1', port: 0, worldsRoot, savesRoot,
      envLocalPath: path.join(root, 'env'), gameSettingsPath: path.join(root, 'settings.json'), runtimeRoot: path.join(root, 'runtime'),
      dmGenerate: instrumentProvider('dm', callStrictJsonMessages, ensureSelectedCodex, sink, currentAttempt),
      narrate: instrumentProvider('narrator', callNarrativeModel, ensureSelectedCodex, sink, currentAttempt), logError: () => {} });
    const address = await bridge.listen();
    const base = `http://${address.host}:${address.port}`;
    let complete = true;
    for (const scenario of scenarios) {
      const record = sink.report.scenarios.find(entry => entry.key === scenario.key);
      let state = scenario.session;
      for (let index = 0; index < scenario.inputs.length; index += 1) {
        state = await playTurn({ scenario, record, state, savesRoot, base, generation, sink, resume, currentAttempt, index: index + 1, action: scenario.inputs[index] });
        if (!state) { complete = false; break; }
      }
    }
    sink.report.status = complete ? 'complete' : 'incomplete';
    sink.flush();
    if (!complete) process.exitCode = 1;
  } catch (error) {
    if (sink) {
      sink.report.status = 'failed';
      sink.report.phase = setupPhase;
      sink.report.error = errorInfo(error);
      sink.flush();
      console.error('准备或模型目录检查失败，阶段证据已保存。');
    } else {
      // Fixture errors contain only the synthetic input and validation diagnostics.
      console.error('准备失败：', error.message);
    }
    process.exitCode = 1;
  } finally {
    if (bridge) await bridge.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

main().catch(() => { console.error('参数或准备失败。'); process.exitCode = 1; });
