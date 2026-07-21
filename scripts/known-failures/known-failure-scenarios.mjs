import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const sessionRuntime = require('../../src/session-runtime.js');
const gmRuntime = require('../../src/gm-runtime.js');
const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(repositoryRoot, relativePath), 'utf8'));
}

function createRuntimeSession({
  id = 'known-failure-session',
  initialStart = '从当前场景开始。',
  narratorStyle = '第三人称。',
  openingPrompt = '',
  player = {},
  sceneCharacters = []
} = {}) {
  return sessionRuntime.createSession({
    id,
    now: '2026-07-21T00:00:00.000Z',
    world: {
      id: 'world:known-failure',
      title: 'Known Failure World',
      version: '1.0.0',
      hash: 'known-failure-world-hash',
      narrativePrompts: { initialStart, narratorStyle }
    },
    character: {
      id: 'player:known-failure',
      name: '测试玩家',
      goal: '完成当前测试',
      background: '用于确定性回归测试。',
      ...player
    },
    storyStart: {
      id: 'story:known-failure',
      name: '冻结开场',
      description: openingPrompt,
      openingPrompt,
      locations: [{
        id: 'location:known-failure',
        name: '冻结地点',
        areaId: 'area:a',
        areaName: '区域 A',
        summary: '区域 A 的摘要。',
        areas: [{
          id: 'area:a',
          name: '区域 A',
          summary: '区域 A 的摘要。',
          exits: [],
          sceneCharacters
        }]
      }]
    }
  });
}

function narrativeResult(transaction, {
  text = '测试正文。',
  enter = [],
  leave = [],
  settlements = [],
  blocks
} = {}) {
  const narrativeBlocks = blocks || [{
    id: 'b1',
    type: 'narration',
    text,
    characterActions: []
  }];
  const evidenceBlockId = narrativeBlocks[0].id;
  return {
    turnPlan: { id: transaction.id },
    renderedText: narrativeBlocks.map(block => block.text).join('\n\n'),
    draft: {
      blocks: narrativeBlocks,
      settlements,
      sceneChanges: {
        enterCharacterIds: enter,
        leaveCharacterIds: leave,
        evidence: Object.fromEntries([...enter, ...leave].map(id => [id, [evidenceBlockId]]))
      },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, [evidenceBlockId]]))
    }
  };
}

function sorted(values) {
  return [...values].sort((left, right) => left.localeCompare(right, 'en'));
}

function outcome(code, stage, sideEffects, evidence = {}) {
  return { code, stage, sideEffects: sorted(sideEffects), evidence };
}

function passed(stage, evidence = {}) {
  return outcome('PASS', stage, [], evidence);
}

function extractNamedFunction(source, functionName) {
  const marker = `function ${functionName}(`;
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`Cannot find function ${functionName}.`);
  const signatureEnd = source.indexOf(') {', start + marker.length);
  const bodyStart = signatureEnd < 0 ? -1 : signatureEnd + 2;
  if (bodyStart < 0) throw new Error(`Cannot find body for function ${functionName}.`);
  let depth = 0;
  let quote = '';
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let index = bodyStart; index < source.length; index += 1) {
    const character = source[index];
    const next = source[index + 1];
    if (lineComment) {
      if (character === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (character === '*' && next === '/') {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === quote) quote = '';
      continue;
    }
    if (character === '/' && next === '/') {
      lineComment = true;
      index += 1;
      continue;
    }
    if (character === '/' && next === '*') {
      blockComment = true;
      index += 1;
      continue;
    }
    if (character === '\'' || character === '"' || character === '`') {
      quote = character;
      continue;
    }
    if (character === '{') depth += 1;
    if (character === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(bodyStart, index + 1);
    }
  }
  throw new Error(`Unterminated body for function ${functionName}.`);
}

function runPotionUse(entry) {
  const fixture = readJson(entry.fixture);
  const session = createRuntimeSession({
    id: 'known-failure-potion',
    player: {
      resources: [{ id: 'resource:health', name: '生命', current: fixture.session.playerHp.current, max: fixture.session.playerHp.max }],
      items: [{ id: 'item:healing-potion', name: '治疗药水', quantity: fixture.session.inventory['item:healing-potion'] }]
    }
  });
  const beforeTurn = session.turn;
  const beforeRevision = session.gm.revision;
  const transaction = gmRuntime.beginTurn(session, { action: fixture.action }, sessionRuntime);
  const staged = gmRuntime.stageTurn(transaction, narrativeResult(transaction, {
    text: '玩家喝下治疗药水，感觉好多了。',
    settlements: [
      { kind: 'resource', resourceId: 'resource:health', delta: fixture.expected.resourceDelta },
      { kind: 'inventory', itemId: 'item:healing-potion', delta: fixture.expected.inventoryDelta }
    ]
  }), sessionRuntime);
  gmRuntime.commitTurn(session, staged);
  const restored = sessionRuntime.normalizeSession(sessionRuntime.snapshot(session));
  const health = restored.player.resources.find(entry => entry.id === 'resource:health');
  const potion = restored.player.items.find(entry => entry.id === 'item:healing-potion');
  const unchanged = health?.current === fixture.session.playerHp.current
    && potion?.quantity === fixture.session.inventory['item:healing-potion'];
  if (!unchanged) return passed(entry.expectedStage, { health: health?.current, quantity: potion?.quantity });
  return outcome(entry.expectedCode, entry.expectedStage, [
    'inventory-unchanged',
    'resource-unchanged',
    ...(session.turn === beforeTurn + 1 ? ['turn-advanced'] : []),
    ...(session.gm.revision === beforeRevision + 1 ? ['revision-advanced'] : []),
    ...(restored.narrative.records[0]?.settlements?.length === 2 ? ['settlement-recorded'] : [])
  ], { health: health.current, quantity: potion.quantity });
}

function runBarkOpening(entry) {
  const fixture = readJson(entry.fixture);
  const barkId = fixture.storyStart.requiredActorTemplateId;
  const forbiddenId = fixture.storyStart.forbiddenActorTemplateIds[0];
  const session = createRuntimeSession({
    id: 'known-failure-bark',
    openingPrompt: fixture.storyStart.beat,
    sceneCharacters: [{
      id: forbiddenId,
      name: 'Ember',
      role: '炉火精灵',
      summary: '住在当前区域。'
    }]
  });
  const transaction = gmRuntime.beginTurn(session, { opening: true }, sessionRuntime);
  const allowed = transaction.plan.scenePolicy.allowedEnterCharacterIds;
  const requiredExcluded = !allowed.includes(barkId);
  const forbiddenAllowed = allowed.includes(forbiddenId);
  if (!requiredExcluded && !forbiddenAllowed) return passed(entry.expectedStage, { allowed });
  return outcome(entry.expectedCode, entry.expectedStage, [
    ...(requiredExcluded ? ['required-actor-excluded'] : []),
    ...(forbiddenAllowed ? ['forbidden-home-actor-allowed'] : [])
  ], { allowed });
}

function runChineseNarrative(entry) {
  const fixture = readJson(entry.fixture);
  const session = createRuntimeSession({
    id: 'known-failure-language',
    initialStart: fixture.sourceOpeningPhrase,
    openingPrompt: fixture.sourceOpeningPhrase
  });
  const before = sessionRuntime.snapshot(session);
  const transaction = gmRuntime.beginTurn(session, { opening: true }, sessionRuntime);
  let staged;
  try {
    staged = gmRuntime.stageTurn(transaction, narrativeResult(transaction, {
      text: `${fixture.sourceOpeningPhrase}, 测试故事开始。`
    }), sessionRuntime);
  } catch (error) {
    return passed(entry.expectedStage, { rejected: error.message });
  }
  const stagedForbiddenLiteral = staged.renderedText.includes(fixture.sourceOpeningPhrase);
  const liveUnchanged = JSON.stringify(sessionRuntime.snapshot(session)) === JSON.stringify(before);
  if (!stagedForbiddenLiteral) return passed(entry.expectedStage, { renderedText: staged.renderedText });
  return outcome(entry.expectedCode, entry.expectedStage, [
    'forbidden-literal-staged',
    ...(liveUnchanged ? ['live-session-unchanged'] : [])
  ], { renderedText: staged.renderedText });
}

function runHydrationOverwrite(entry) {
  readJson(entry.fixture);
  const session = createRuntimeSession({
    id: 'known-failure-hydration',
    narratorStyle: 'old-style-marker'
  });
  const transaction = gmRuntime.beginTurn(session, { action: '继续观察' }, sessionRuntime);
  sessionRuntime.hydrateSession(session, {
    id: session.world.id,
    title: session.world.title,
    version: session.world.version,
    hash: session.world.hash,
    narrativePrompts: {
      initialStart: 'hydrated-opening-marker',
      narratorStyle: 'hydrated-style-marker'
    }
  });
  const hydrationApplied = session.world.narrativePrompts.narratorStyle === 'hydrated-style-marker';
  const staged = gmRuntime.stageTurn(transaction, narrativeResult(transaction), sessionRuntime);
  let staleCommitAccepted = false;
  try {
    gmRuntime.commitTurn(session, staged);
    staleCommitAccepted = true;
  } catch {
    return passed(entry.expectedStage, { hydrationApplied, staleCommitAccepted: false });
  }
  const hydrationLost = session.world.narrativePrompts.narratorStyle !== 'hydrated-style-marker';
  if (!hydrationLost) return passed(entry.expectedStage, { hydrationApplied, staleCommitAccepted });
  return outcome(entry.expectedCode, entry.expectedStage, [
    ...(hydrationApplied ? ['hydration-applied'] : []),
    ...(hydrationLost ? ['hydration-lost'] : []),
    ...(staleCommitAccepted ? ['stale-commit-accepted'] : [])
  ], { narratorStyle: session.world.narrativePrompts.narratorStyle });
}

function runNpcDeparture(entry) {
  const fixture = readJson(entry.fixture);
  const session = createRuntimeSession({
    id: 'known-failure-npc-departure',
    sceneCharacters: [{
      id: fixture.actorTemplateId,
      name: '旅人',
      role: '过路人',
      summary: '当前位于区域 A。'
    }]
  });
  const enterTransaction = gmRuntime.beginTurn(session, { action: '与旅人交谈' }, sessionRuntime);
  const enterStage = gmRuntime.stageTurn(enterTransaction, narrativeResult(enterTransaction, {
    enter: [fixture.actorTemplateId]
  }), sessionRuntime);
  gmRuntime.commitTurn(session, enterStage);
  const actorEntered = session.scene.characterIds.includes(fixture.actorTemplateId);
  const leaveTransaction = gmRuntime.beginTurn(session, { action: '目送旅人离开' }, sessionRuntime);
  const leaveStage = gmRuntime.stageTurn(leaveTransaction, narrativeResult(leaveTransaction, {
    leave: [fixture.actorTemplateId]
  }), sessionRuntime);
  gmRuntime.commitTurn(session, leaveStage);
  const actorLeft = !session.scene.characterIds.includes(fixture.actorTemplateId);
  const nextTransaction = gmRuntime.beginTurn(session, { action: '环顾四周' }, sessionRuntime);
  const templateReoffered = nextTransaction.plan.scenePolicy.allowedEnterCharacterIds.includes(fixture.actorTemplateId);
  if (!templateReoffered) return passed(entry.expectedStage, { actorEntered, actorLeft });
  return outcome(entry.expectedCode, entry.expectedStage, [
    ...(actorEntered ? ['actor-entered'] : []),
    ...(actorLeft ? ['actor-left'] : []),
    'template-reoffered'
  ], { allowedEnterCharacterIds: nextTransaction.plan.scenePolicy.allowedEnterCharacterIds });
}

function runSaveFailure(entry) {
  readJson(entry.fixture);
  const source = fs.readFileSync(path.join(repositoryRoot, 'src/app.js'), 'utf8');
  const body = extractNamedFunction(source, 'playPreparedSessionAction');
  const commitIndex = body.indexOf('gmRuntime.commitTurn(session, staged)');
  const persistIndex = body.indexOf('persistActiveSession()');
  const commitPrecedesPersist = commitIndex >= 0 && persistIndex >= 0 && commitIndex < persistIndex;
  if (!commitPrecedesPersist) return passed(entry.expectedStage, { commitIndex, persistIndex });
  return outcome(entry.expectedCode, entry.expectedStage, [
    'commit-precedes-persist',
    'structural-evidence-only'
  ], { commitIndex, persistIndex });
}

function runCustomArchetype(entry) {
  const fixture = readJson(entry.fixture);
  const source = fs.readFileSync(path.join(repositoryRoot, 'src/app.js'), 'utf8');
  const body = extractNamedFunction(source, 'submitCharacterCreation');
  const projectedFields = fixture.expectedFields.filter(field => body.includes(`archetype.${field}`));
  const projectionFieldsOmitted = projectedFields.length !== fixture.expectedFields.length;
  const session = createRuntimeSession({
    id: 'known-failure-archetype',
    player: {
      archetypeId: fixture.archetype.id,
      archetypeName: fixture.archetype.name,
      traits: []
    }
  });
  const restored = sessionRuntime.normalizeSession(sessionRuntime.snapshot(session));
  const roundtripStableLoss = !('drive' in restored.player)
    && !('personality' in restored.player)
    && restored.player.traits.length === 0
    && restored.player.resources.length === 0
    && restored.player.skills.length === 0;
  if (!projectionFieldsOmitted || !roundtripStableLoss) {
    return passed(entry.expectedStage, { projectedFields, player: restored.player });
  }
  return outcome(entry.expectedCode, entry.expectedStage, [
    'projection-fields-omitted',
    'roundtrip-stable-loss',
    'structural-evidence'
  ], { projectedFields });
}

const scenarioRunners = Object.freeze({
  'potion-use': runPotionUse,
  'bark-opening': runBarkOpening,
  'chinese-narrative': runChineseNarrative,
  'location-hydration': runHydrationOverwrite,
  'npc-departure': runNpcDeparture,
  'save-failure': runSaveFailure,
  'custom-archetype': runCustomArchetype
});

export function runKnownFailureScenario(entry) {
  const runner = scenarioRunners[entry.id];
  if (!runner) throw new Error(`No known-failure runner for ${entry.id}.`);
  return runner(entry);
}

export function loadKnownFailureManifest(relativePath = 'tests/known-failures/runtime-v2-red-baseline.json') {
  return readJson(relativePath);
}

export function compareKnownFailure(entry, actual) {
  const errors = [];
  if (actual.code !== entry.expectedCode) errors.push(`code ${actual.code} != ${entry.expectedCode}`);
  if (actual.stage !== entry.expectedStage) errors.push(`stage ${actual.stage} != ${entry.expectedStage}`);
  const actualSideEffects = sorted(actual.sideEffects || []);
  const expectedSideEffects = sorted(entry.expectedSideEffects || []);
  if (JSON.stringify(actualSideEffects) !== JSON.stringify(expectedSideEffects)) {
    errors.push(`side effects ${JSON.stringify(actualSideEffects)} != ${JSON.stringify(expectedSideEffects)}`);
  }
  return errors;
}
