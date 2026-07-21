import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listWorlds } from '../library-manager.mjs';

const require = createRequire(import.meta.url);
const contextBuilder = require('../../src/runtime/context-builder.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const percentile = (values, portion) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * portion))];
const measure = (runs, operation) => Array.from({ length: runs }, () => {
  const started = performance.now();
  operation();
  return performance.now() - started;
});

const session = {
  sessionId: 'perf:session', revision: 100, player: { id: 'player', name: 'Player' }, actorInstances: [],
  locationState: { currentLocationId: 'location:500', currentAreaId: 'area:500' }, scene: { actorInstanceIds: [] },
  settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN' },
  canon: {
    facts: Array.from({ length: 1000 }, (_, index) => ({ id: `fact:${index}`, text: `Entity ${index} persistent fact`, status: 'active' })),
    events: [], unresolvedThreads: [], memorySummaries: []
  },
  narrative: { records: Array.from({ length: 100 }, (_, index) => ({ id: `record:${index}`, turn: index + 1, action: `Action ${index}`, text: `Long-session narrative ${index}` })) }
};
const worldContext = {
  entities: Array.from({ length: 1200 }, (_, index) => ({ id: `entity:${index}`, kind: 'location', name: `Entity ${index}`, content: { summary: `Grounding for entity ${index}` }, sourceRefs: [`source:${index}`] })),
  lore: Array.from({ length: 300 }, (_, index) => ({ id: `lore:${index}`, text: `Lore for entity ${index}` }))
};

contextBuilder.buildNarrativeContext({ session, action: 'Inspect entity 999', worldContext, maxTokens: 2000 });
const contextSamples = measure(25, () => contextBuilder.buildNarrativeContext({ session, action: 'Inspect entity 999', worldContext, maxTokens: 2000 }));
const librarySamples = measure(25, () => listWorlds(path.join(root, 'worlds')));
const result = {
  dataset: { entities: worldContext.entities.length, facts: session.canon.facts.length, turns: session.narrative.records.length },
  p95Ms: { context: Number(percentile(contextSamples, 0.95).toFixed(2)), libraryFirstScreen: Number(percentile(librarySamples, 0.95).toFixed(2)) },
  budgetsMs: { context: 250, libraryFirstScreen: 150 }
};
process.stdout.write(`${JSON.stringify(result)}\n`);
if (result.p95Ms.context > result.budgetsMs.context || result.p95Ms.libraryFirstScreen > result.budgetsMs.libraryFirstScreen) process.exit(1);
