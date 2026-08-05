import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createAiBridge } from '../../scripts/ai-bridge.mjs';

const savesRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-e2e-saves-'));
const narrationAttempts = new Map();

async function fakeNarrator(brief, generation, request = {}) {
  const action = String(brief.playerAction || '开场').trim();
  const openingInstruction = String(brief.worldInstructions?.opening || '');
  const agencyRepairSuccess = openingInstruction.includes('E2E_OPENING_AGENCY_REPAIR_SUCCESS');
  const agencyRepairFailure = openingInstruction.includes('E2E_OPENING_AGENCY_REPAIR_FAILURE');
  if (agencyRepairSuccess || agencyRepairFailure) {
    const key = `opening-agency:${openingInstruction}`;
    const attempt = (narrationAttempts.get(key) || 0) + 1;
    narrationAttempts.set(key, attempt);
    const foreground = Array.isArray(brief.foregroundCharacters) ? brief.foregroundCharacters : [];
    const narratorActors = Array.isArray(brief.narratorActors) ? brief.narratorActors : [];
    const player = narratorActors.find(character => character?.authority === 'canonical-player') || foreground[0];
    const playerId = String(player?.id || '');
    const responder = [...narratorActors].reverse().find(character => character?.id && character.id !== playerId)
      || [...foreground.slice(1), ...(brief.availableCharacters || [])]
        .find(character => String(character?.id || character?.entityId || '') !== playerId);
    const responderId = String(responder?.id || responder?.entityId || '');
    const responderName = String(responder?.name || 'The guide');
    if (agencyRepairFailure) {
      const blockId = `opening-invalid-${attempt}`;
      const draft = {
        blocks: [],
        evidence: Object.fromEntries((brief.requiredFacts || []).map(fact => [fact.id, [blockId]]))
      };
      return {
        backend: 'gemini',
        model: 'fixture',
        reasoningEffort: generation.reasoningEffort,
        latencyMs: 1,
        usage: { total_tokens: 8 },
        responseId: `opening-agency-failure-${attempt}`,
        rawText: JSON.stringify(draft),
        draft
      };
    }
    const blocks = [
      {
        id: `opening-context-${attempt}`,
        type: 'narration',
        characterActions: [],
        text: `${responderName} waits beside the rain-darkened gate.`
      },
      {
        id: `opening-player-${attempt}`,
        type: 'dialogue',
        speakerId: playerId,
        text: 'Where am I?'
      }
    ];
    if (agencyRepairSuccess && request.kind === 'structural-repair') {
      blocks.push({
        id: 'opening-response',
        type: 'narration',
        characterActions: [{ characterId: responderId, kind: 'respond' }],
        text: `${responderName} answers at once: the gate is closing behind you.`
      });
    }
    if (request.kind === 'structural-repair') narrationAttempts.delete(key);
    const blockIds = blocks.map(block => block.id);
    const draft = {
      blocks,
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: Object.fromEntries((brief.requiredFacts || []).map(fact => [fact.id, blockIds]))
    };
    return {
      backend: 'gemini',
      model: 'fixture',
      reasoningEffort: generation.reasoningEffort,
      latencyMs: 1,
      usage: { total_tokens: 8 },
      responseId: `opening-agency-${attempt}`,
      rawText: JSON.stringify(draft),
      draft
    };
  }
  const attempt = (narrationAttempts.get(action) || 0) + 1;
  narrationAttempts.set(action, attempt);
  if (action.includes('触发无效叙事') && attempt <= 2) {
    return {
      backend: 'gemini', model: 'fixture', reasoningEffort: generation.reasoningEffort,
      draft: { blocks: [{ id: 'invalid-1', type: 'narration', characterActions: [] }], evidence: {} }
    };
  }
  if (action.includes('触发无效叙事')) narrationAttempts.delete(action);
  if (action.includes('触发延迟叙事')) {
    await new Promise(resolve => setTimeout(resolve, 1_500));
  }
  const blockId = 'fixture-1';
  return {
    backend: 'gemini', model: 'fixture', reasoningEffort: generation.reasoningEffort,
    latencyMs: 1, usage: { total_tokens: 8 },
    draft: {
      blocks: [{ id: blockId, type: 'narration', characterActions: [], text: `莱尔完成行动：${action}。` }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      majorEvent: /重大事件|major event/i.test(action) ? { significant: true, title: 'A lasting change', summary: 'The choice changes the course of the session.', details: `Major event caused by: ${action}`, relatedRefs: [] } : null,
      evidence: Object.fromEntries((brief.requiredFacts || []).map(fact => [fact.id, [blockId]]))
    }
  };
}

async function fakeActionAdjudicator(request, generation) {
  const performsLocalCheck = String(request.playerAction || '').includes('检查窗边的刻痕');
  return {
    model: 'fixture',
    reasoningEffort: generation.reasoningEffort,
    latencyMs: 1,
    usage: { total_tokens: 4 },
    assessment: {
      status: performsLocalCheck ? 'check-required' : 'allowed',
      normalizedIntent: performsLocalCheck
        ? { action: 'inspect', execution: 'execute', targetId: 'object:window-carving', rawText: request.playerAction }
        : { action: 'free-action', execution: 'execute', rawText: request.playerAction },
      targetRefs: performsLocalCheck ? [{ id: 'object:window-carving' }] : [],
      requiredFacts: performsLocalCheck ? ['target-present'] : [],
      satisfiedFacts: performsLocalCheck ? ['target-present'] : [],
      missingFacts: [],
      authoritativeEvidence: performsLocalCheck
        ? [{ sourceRef: 'object:window-carving', factIds: ['target-present'] }]
        : [],
      ...(performsLocalCheck ? {
        checkSpec: {
          ruleId: 'check:window-carving',
          kind: 'simple-check',
          targetId: 'object:window-carving',
          skillId: 'skill:notice',
          difficulty: 10
        }
      } : {}),
      allowedOutcomeScope: performsLocalCheck ? ['inspect the carving'] : ['describe the submitted non-mutating action'],
      forbiddenOutcomeClaims: ['unsubmitted state changes'],
      reason: performsLocalCheck ? 'The authoritative local rule requires a check.' : 'The fixture action has no authoritative state change.'
    }
  };
}

const bridge = createAiBridge({ port: 4174, savesRoot, adjudicate: fakeActionAdjudicator, narrate: fakeNarrator });
await bridge.listen();
console.log('Task 11 E2E server listening on http://127.0.0.1:4174');

async function shutdown() {
  await bridge.close();
  fs.rmSync(savesRoot, { recursive: true, force: true });
}

process.once('SIGINT', () => void shutdown());
process.once('SIGTERM', () => void shutdown());
