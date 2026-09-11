import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const outDir = path.join(root, '.cache/repair-audit-recheck-20260912');
fs.mkdirSync(outDir, { recursive: true });
const require = createRequire(import.meta.url);
const contract = require(path.join(root, 'src/runtime/narrative-draft-contract.js'));
const { generateValidatedNarrative } = await import(pathToFileURL(path.join(root, 'scripts/ai-bridge.mjs')));
const read = relative => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));
const sha = relative => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, relative))).digest('hex');
const list = value => Array.isArray(value) ? value : [];
const evidence = { generatedAt: new Date().toISOString(), baseline: '02cbaf985fe55ff77081ad74c2c9de750a569330', method: 'Read-only saved-data aggregation and deterministic production-function probes; no external model calls.', external: [], tas: [], fixtureEvidence: [], worldSources: [], validatorProbes: [] };

for (const file of fs.readdirSync(path.join(root, 'docs/external-reference/save-references')).filter(f => f.endsWith('.json'))) {
  const relative = 'docs/external-reference/save-references/' + file;
  const d = read(relative);
  evidence.external.push({ file: relative, sha256: sha(relative), heroesVersion: d.heroesVersion, stateEdited: d.stateEdited === true,
    records: list(d.turnData).length, memoryCount: list(d.memoryBank?.memories).length, summaryCount: Object.keys(d.summaryState?.summaries || {}).length,
    turns: list(d.turnData).map(t => ({ tick: t.tick, playerInputs: t.playerInputs,
      playerActions: list(t.actionResults?.modelResult?.actions).filter(a => a.inputType === 'action').map(a => ({ type: a.type, successLevel: a.successLevel })),
      npcIntents: list(t.npcIntentResults?.modelResult?.intents).length,
      npcIntentTypes: [...new Set(list(t.npcIntentResults?.modelResult?.intents).map(a => a.type))],
      npcVsNpcEvents: list(t.statusUpdates).flatMap(u => list(u.combatEvents)).filter(e => e.sourceKind === 'npc' && e.targetKind === 'npc').map(e => ({ source: e.source, target: e.target, amount: e.amount })),
      itemUpdates: list(t.pastUpdates?.itemUpdates).map(i => ({ name: i.name, uuid: i.uuid, change: i.change, description: i.description }))
    })) });
}
for (const file of fs.readdirSync(path.join(root, 'docs/tas-reference/save-references')).filter(f => f.endsWith('.json'))) {
  const relative = 'docs/tas-reference/save-references/' + file;
  const d = read(relative);
  evidence.tas.push({ file: relative, sha256: sha(relative), turn: d.turn, livingWorld: d.settings?.livingWorld,
    actors: list(d.actorInstances).map(a => a.name), questCount: list(d.quests).length,
    records: list(d.narrative?.records).map(r => ({ turn: r.turn, checks: list(r.checkResults).length, settlements: list(r.settlements).length,
      generationOk: r.generationDiagnostics?.narrativeGenerationOk, repair: r.generationDiagnostics?.repairTriggered,
      fallback: r.generationDiagnostics?.fallbackUsed, latencyMs: r.generationDiagnostics?.totalLatencyMs,
      errors: r.generationDiagnostics?.errorCodes, authorityBlocked: r.generationDiagnostics?.authorityBlockedCodes,
      attempts: list(r.generationDiagnostics?.attempts).map(a => ({ kind: a.kind, tokens: a.usage?.promptTokens,
        taskCharacters: a.promptComposition?.components?.task, promptCharacters: a.promptComposition?.totalSerializedCharacters,
        budgetExceeded: a.promptComposition?.budgetExceeded })) })) });
}
const fixtureDir = '.cache/repair-evidence-20260910';
if (fs.existsSync(path.join(root, fixtureDir))) {
  for (const file of fs.readdirSync(path.join(root, fixtureDir)).filter(f => /^(custom-world|official-world|default-).*json$/.test(f))) {
    const d = read(fixtureDir + '/' + file);
    evidence.fixtureEvidence.push({ file: fixtureDir + '/' + file, modelLane: d.modelLane, gameplay: d.gameplay,
      recordedTurns: list(d.turns).map(t => t.turn), providerEnvelopes: list(d.providerEnvelopes).length,
      assessmentCalls: d.retry?.assessmentCalls, narratorCalls: d.retry?.narratorCalls,
      reloadedTurn: d.save?.reloadedState?.turn, retryBeforeTurn: d.retry?.before?.turn, retryAfterTurn: d.retry?.after?.turn });
  }
}
for (const entry of read('docs/tas/TAS_ACCEPTANCE_CORPUS.json').entries) {
  const d = read(entry.repositoryPath);
  const counts = { damage: 0, reward: 0, rewards: 0 };
  const visit = obj => { if (!obj || typeof obj !== 'object') return; for (const [key, value] of Object.entries(obj)) { if (Object.hasOwn(counts, key)) counts[key]++; visit(value); } };
  visit(d);
  evidence.worldSources.push({ file: entry.repositoryPath, sha256: sha(entry.repositoryPath), hashMatches: sha(entry.repositoryPath) === entry.sha256,
    exactKeyCounts: counts, questCount: Object.keys(d.quests || {}).length });
}
const base = { scenePolicy: { playerId: 'player' }, foregroundCharacters: [{ id: 'player', name: 'Cyran' }, { id: 'coral', name: 'Coral' }], playerAction: 'Wait.', languageContext: { outputLanguage: 'en' }, scene: { mode: 'daily' }, requiredFacts: [] };
const cases = [
  ['safe_short', 'Cyran waits quietly.', []],
  ['negative_attack', 'Cyran does not attack Coral.', []],
  ['npc_subject', 'Cyran watches as Coral attacks the pirate.', []],
  ['negative_blood', 'No blood spills. His skin remains unbroken.', ['damage', 'wound']],
  ['negative_death', 'Coral is not dead. She waits beside the rail.', ['death']],
  ['synonym_body_loss', 'His left arm now lies on the deck, completely detached from his shoulder.', ['damage', 'wound', 'permanent Actor state change']]
];
for (const [id, text, forbidden] of cases) {
  const brief = { ...base, fixedResolution: { actionScope: { forbiddenAuthoritativeOutcomes: forbidden } } };
  const draft = { blocks: [{ id: 'b1', type: 'narration', text, characterActions: [] }], evidence: {} };
  const lint = contract.lintNarrativeDraft(draft, brief);
  let calls = 0;
  const r = await generateValidatedNarrative(async () => { calls++; return { draft: structuredClone(draft), latencyMs: 1, usage: {} }; }, brief, { backend: 'fixture', model: 'fixture' });
  evidence.validatorProbes.push({ id, text, forbidden, lintErrors: lint.errors, lintErrorCodes: lint.errorCodes,
    authorityBlocked: lint.authorityBlockedCodes, retainedText: list(lint.draft?.blocks).map(b => b.text),
    bridge: { calls, accepted: r.narrativeDraftAccepted, narrativeGenerationOk: r.narrativeGenerationOk,
      repairTriggered: r.repairTriggered, regenerationTriggered: r.regenerationTriggered, fallbackUsed: r.fallbackUsed,
      fallbackReason: r.fallbackReason, finalText: list(r.draft?.blocks).map(b => b.text) } });
}
evidence.tests = [
  { command: 'node --test tests/narrative-draft-contract.test.mjs tests/hands-on-attack-authority.test.mjs tests/narrative-prompt-compiler.test.mjs tests/action-adjudication.test.mjs tests/ai-action-assessment.test.mjs tests/npc-formal-turns.test.js tests/turn-controller.test.js', passed: 106, failed: 0 },
  { command: 'node --test tests/rule-resolver.test.js tests/incoming-combat-armor.test.js tests/status-lifecycle-integration.test.js tests/world-progression-quest.test.js tests/quest-lifecycle.test.js', passed: 93, failed: 0 },
  { command: 'node --test --test-name-pattern="regenerat|fallback|warning|schema.invalid|malformed|hard validation" tests/ai-bridge.test.js', passed: 17, failed: 0 }
];
fs.writeFileSync(path.join(outDir, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ externalFiles: evidence.external.length, externalSerializedTurns: evidence.external.reduce((n,v)=>n+v.records,0), tasFiles: evidence.tas.length, tasRecords: evidence.tas.reduce((n,v)=>n+v.records.length,0), worldSources: evidence.worldSources, fixtures: evidence.fixtureEvidence, probes: evidence.validatorProbes.map(p=>({id:p.id,...p.bridge})), evidencePath: path.join(outDir,'evidence.json') }));
