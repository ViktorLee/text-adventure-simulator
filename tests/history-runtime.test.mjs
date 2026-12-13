import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const history = require('../src/runtime/history-runtime.js');
const contextBuilder = require('../src/runtime/context-builder.js');
const compiler = require('../src/runtime/narrative-prompt-compiler.js');
const { buildMessages } = await import('../scripts/ai-narrative-smoke.mjs');

const session = () => ({
  sessionId: 'save-history', revision: 0, player: { id: 'player', name: 'Nora' }, settings: {},
  canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
  narrative: { records: [] }, locationState: {}
});
const record = (id, text) => ({ id, text, primaryText: text, sourceTransactionId: 'tx:' + id, stateRevision: 1, blocks: [] });

test('only an advancing turn seals the latest rewrite, including after archive recovery', () => {
  const current = session();
  current.turn = 1;
  const first = { ...record('one', '旧稿'), turn: 1 };
  const recovered = [history.summarizeRecord(first)];
  for (const prose of ['旧稿', '定稿']) {
    current.narrative.records = [{ ...first, text: prose, primaryText: prose }];
    history.updateMemories(current, current.narrative.records, recovered);
    assert.deepEqual(current.canon.memorySummaries, []);
  }
  current.turn++;
  history.updateMemories(current, current.narrative.records);
  assert.deepEqual(current.canon.memorySummaries.map(m => m.summary), ['定稿']);
});

test('same-revision replacement refreshes evidence once and stale recovery preserves sealed notes', () => {
  const current = session();
  const manual = { summary: '手记', visibility: 'private' };
  current.canon.memorySummaries.push(manual);
  const original = { ...record('one', '旧稿'), knownToActorIds: [] };
  history.updateMemories(current, [original]);
  const stale = current.canon.memorySummaries[1];
  const revised = { ...record('one', '定稿'), relatedRefs: ['quest:key'] };
  history.updateMemories(current, [revised]);
  const sealed = current.canon.memorySummaries[1];
  assert.equal(sealed.summary, '定稿');
  assert.equal(sealed.sourceTransactionId, 'tx:one');
  assert.deepEqual(sealed.relatedRefs, ['quest:key']);
  assert.equal(history.isFactVisibleTo(sealed), false);
  history.updateMemories(current, [structuredClone(revised)], [stale]);
  history.updateMemories(current, [], [stale]);
  assert.deepEqual(current.canon.memorySummaries, [manual, sealed]);
  assert.equal(current.canon.memorySummaries[1], sealed);
});

test('long actions, inline dialogue and central narration retain original evidence', () => {
  const filler = '🌧'.repeat(3000);
  const line = { type: 'dialogue', id: 'quote', speakerInstanceId: 'boat', text: '我没有答应。' };
  const action = '询问' + filler + '归还钥匙';
  const single = history.summarizeRecord({ ...record('one', filler + '“我没有答应。”' + filler), action, blocks: [line] });
  assert.match(single.action, /^询问.*归还钥匙$/u);
  assert.match(single.summary, /我没有答应。/u);
  assert.deepEqual(single.speakerIds, ['boat']);
  const narration = (id, text) => ({ id, type: 'narration', text });
  const blocks = [narration('a', filler), line, narration('b', '铜钥匙仍在船上。'), narration('c', filler)];
  const multi = history.summarizeRecord({ ...record('two', blocks.map(b => b.text).join('')), blocks });
  assert.match(multi.summary, /我没有答应。.*铜钥匙仍在船上。/u);
  assert.ok(multi.blockIds.includes('b'));
  assert.ok(Array.from(multi.summary).length <= 320);
});

test('long prose keeps attributed denials and relationship cues without granting knowledge', () => {
  const current = session();
  const prose = '雨'.repeat(400) + '阿绫说：“我没有答应交出银铃。”' + '风'.repeat(800) +
    '她是我的师父。' + '雪'.repeat(600);
  const original = { ...record('bell', prose), knownToActorIds: ['lin'],
    blocks: [{ id: 'line', type: 'narration', text: prose }] };
  history.updateMemories(current, [original]);
  const dm = contextBuilder.selectCanonMemory(current, '当初的约定', { viewer: 'dm' });
  const [item] = dm.memorySummaries;
  assert.match(item.summary, /没有答应交出银铃.*她是我的师父/u);
  assert.ok(Array.from(item.summary).length <= 320);
  assert.deepEqual(item.blockIds, ['line']);
  assert.equal(item.authority, history.EPISODE);
  assert.deepEqual(current.canon.facts, []);
  assert.deepEqual(contextBuilder.selectCanonMemory(current, '银铃').memorySummaries, []);
  assert.deepEqual(contextBuilder.selectCanonMemory(current, '银铃', { viewer: 'actor', actorId: 'lin' }).memorySummaries, []);
});

test('current fact and open thread lead back to original evidence under a single-summary budget', () => {
  const current = session();
  current.turn = 20;
  current.canon.facts = [
    { id: 'live', fact: '渡口改约', sourceTransactionId: 'tx:one' },
    { id: 'old', fact: '渡口改约', replacedBy: 'live', status: 'retracted' },
    { id: 'expired', fact: '渡口改约', expiresAtTurn: 20 }
  ];
  current.canon.unresolvedThreads = [
    { id: 'due', summary: '账本未完', sourceRefs: ['two'] },
    { id: 'closed', summary: '账本未完', status: 'resolved' }
  ];
  history.updateMemories(current, [record('one', '改到北门。'), record('two', '还欠三枚。'),
    ...Array.from({ length: 10 }, (_, i) => record(String(i), '渡口改约，账本未完。'))]);
  const recall = query => contextBuilder.selectCanonMemory(current, query, { summaryLimit: 1 });
  assert.deepEqual(recall('渡口改约').facts.map(f => f.id), ['live']);
  assert.equal(recall('渡口改约').memorySummaries[0].recordId, 'one');
  assert.deepEqual(recall('账本未完').unresolvedThreads.map(t => t.id), ['due']);
  assert.equal(recall('账本未完').memorySummaries[0].recordId, 'two');
});

test('retiring retry plans preserves the archived original and creates no spurious replacement', () => {
  const previous = session();
  previous.revision = 1;
  previous.narrative.history = { head: 'history:1:first', lineageId: 'main', recordCount: 1 };
  const first = { ...record('first', 'First'), narrativeRetrySnapshot: { plan: { id: 'first' } } };
  previous.narrative.records.push(first);
  const current = structuredClone(previous);
  current.revision++;
  current.narrative.records = [history.withoutRetryPlan(first), record('second', 'Second')];
  const { segment } = history.prepareHistorySegment(previous, current, { transactionId: 'second' });
  assert.deepEqual(segment.replacedRecordIds, []);
  assert.deepEqual(segment.recordUpserts.map(r => r.id), ['second']);
  assert.ok(first.narrativeRetrySnapshot);
});

test('absent or invalid summary citations fall back to prose; actor recall and private notes stay scoped', () => {
  const current = session();
  current.actorInstances = [{ instanceId: 'actor:boat', name: '阿绫' }];
  const original = { ...record('boat', '阿绫说“等我爹好些再去。”'), blocks: [
    { type: 'dialogue', id: 'b1', text: '等我爹好些再去。', speakerInstanceId: 'actor:boat' }
  ] };
  history.attachMemoryNote(original, { blockIds: ['missing'], summary: 'UNSUPPORTED' });
  assert.equal(original.memoryNote, undefined);
  history.updateMemories(current, [original, ...Array.from({ length: 12 }, (_, i) => ({ ...record('r' + i, '雨停了。'), turn: i + 1 }))]);
  current.canon.memorySummaries.push({ visibility: 'private', summary: '阿绫的秘密' });
  const memory = contextBuilder.selectCanonMemory(current, '再去找阿绫');
  assert.equal(memory.memorySummaries[0].recordId, 'boat');
  assert.match(memory.memorySummaries[0].summary, /我爹/);
  assert.doesNotMatch(JSON.stringify(memory), /秘密|UNSUPPORTED/);
  assert.equal(contextBuilder.selectCanonMemory(current, '阿绫', { viewer: 'actor', actorId: 'other' }).memorySummaries.length, 0);
  const dm = contextBuilder.selectCanonMemory(current, '阿绫', { viewer: 'dm' });
  assert.match(JSON.stringify(dm), /秘密/);
  assert.doesNotMatch(JSON.stringify(buildMessages({ playerAction: '阿绫', memoryContext: dm })), /秘密/);
});

test('first segment seeds retained original records before recent projection cropping without mutating either Session', () => {
  const previous = session();
  previous.revision = 80;
  previous.narrative.records = Array.from({ length: 80 }, (_, index) => record('record:' + (index + 1), 'Original ' + index));
  const candidate = structuredClone(previous);
  candidate.revision += 1;
  candidate.narrative.records = [...candidate.narrative.records, record('record:81', 'New turn')].slice(-80);
  const before = structuredClone([previous, candidate]);
  const prepared = history.prepareHistorySegment(previous, candidate, { transactionId: 'turn:81' });
  assert.equal(prepared.segment.recordUpserts.length, 81);
  assert.equal(prepared.segment.recordUpserts[0].id, 'record:1');
  assert.equal(prepared.descriptor.recordCount, 81);
  assert.deepEqual([previous, candidate], before);
  assert.equal(Object.isFrozen(prepared.segment.recordUpserts[0]), true);
  assert.throws(() => { prepared.segment.recordUpserts[0].text = 'changed'; }, TypeError);
  assert.deepEqual(history.prepareHistorySegment(previous, candidate, { transactionId: 'turn:81' }), prepared);
});

test('later segments write deltas, and prose rewrite keeps record identity and original source transaction', () => {
  const previous = session();
  const candidate = structuredClone(previous);
  candidate.revision = 1;
  candidate.narrative.records.push(record('record:1', 'Old prose'));
  const first = history.prepareHistorySegment(previous, candidate, { transactionId: 'turn:1' });
  candidate.narrative.history = structuredClone(first.descriptor);
  const rewrite = structuredClone(candidate);
  rewrite.revision = 2;
  rewrite.narrative.records[0].text = rewrite.narrative.records[0].primaryText = 'Rewritten prose';
  rewrite.narrative.records[0].stateRevision = 2;
  const next = history.prepareHistorySegment(candidate, rewrite, { transactionId: 'retry:1' });
  assert.equal(next.segment.recordUpserts.length, 1);
  assert.equal(next.segment.recordUpserts[0].sourceTransactionId, 'tx:record:1');
  assert.deepEqual(next.segment.replacedRecordIds, ['record:1']);
  assert.equal(next.descriptor.recordCount, 1);
  assert.equal(next.segment.parentHead, first.descriptor.head);
  assert.throws(() => history.prepareHistorySegment(candidate, { ...rewrite, revision: 4 }, { transactionId: 'bad' }), /advance/);
  assert.throws(() => history.prepareHistorySegment(candidate, { ...rewrite, sessionId: 'another' }, { transactionId: 'bad' }), /different Session/);
});

test('visibility distinguishes legacy, explicit audiences, DM-only secrets and Actor knowledge', () => {
  const facts = [
    { id: 'legacy', text: 'Public legacy' },
    { id: 'public', text: 'Public new', visibility: 'public' },
    { id: 'dm', text: 'DM-only secret', visibility: 'private' },
    { id: 'ember', text: 'Ember-only secret', visibility: 'public', knownToActorIds: ['actor:ember'] },
    { id: 'player', text: 'Player secret', visibility: 'private', knownToActorIds: ['player'] },
    { id: 'nobody', text: 'No character knows', visibility: 'public', knownToActorIds: [] }
  ];
  assert.deepEqual(history.selectVisibleFacts(facts).map(fact => fact.id), ['legacy', 'public', 'player']);
  assert.deepEqual(history.selectVisibleFacts(facts, { viewer: 'actor', actorId: 'actor:ember' }).map(fact => fact.id), ['legacy', 'public', 'ember']);
  assert.deepEqual(history.selectVisibleFacts(facts, { viewer: 'dm' }), facts);
  const selected = history.selectVisibleFacts(facts, { viewer: 'dm' });
  selected[0].text = 'Mutated projection';
  assert.equal(facts[0].text, 'Public legacy');
});

test('most relevant newest Canon fact among sixteen survives context budget and final Narrator projection', () => {
  const current = session();
  current.canon.facts = Array.from({ length: 16 }, (_, index) => ({
    id: 'fact:' + index, text: 'Promise about a road ' + index, status: 'active', sourceRefs: [], createdTurn: index
  }));
  current.canon.facts[15].text = 'Silverheron promise: return the brass key at the north gate.';
  const context = contextBuilder.buildNarrativeContext({
    session: current, action: 'Remember the Silverheron promise and brass key.', maxCharacters: 2400
  });
  assert.equal(context.memory.facts[0].id, 'fact:15');
  const envelope = compiler.compileNarratorPromptEnvelope({ playerAction: 'Remember the promise.', memoryContext: context.memory });
  assert.ok(envelope.before.memory.facts.some(fact => fact.id === 'fact:15'));
  assert.match(JSON.stringify(envelope), /Silverheron promise/);
  const messages = buildMessages({ playerAction: 'Remember the promise.', memoryContext: context.memory });
  const formal = JSON.parse(messages.find(message => message.role === 'user').content);
  assert.ok(formal.before.memory.facts.some(fact => fact.id === 'fact:15'));
  assert.match(JSON.stringify(messages), /Silverheron promise/);
  assert.ok(context.budget.usedCharacters <= 2400);
});

test('DM selection keeps knowledge metadata while final Narrator strips hidden facts and retains claim status', () => {
  const current = session();
  current.canon.facts = [
    { id: 'fact:public', text: 'Ember claims she returned the key.', status: 'active', sourceRefs: ['record:2'], relatedRefs: ['actor:ember'], assertionType: 'claim', claimantActorId: 'actor:ember', visibility: 'public' },
    { id: 'fact:hidden', text: 'UNREVEALED-KEY-SECRET', status: 'active', sourceRefs: ['record:2'], visibility: 'private', knownToActorIds: ['actor:ember'] }
  ];
  const dm = contextBuilder.selectCanonMemory(current, 'key', { viewer: 'dm' });
  assert.equal(dm.facts.length, 2);
  assert.deepEqual(dm.facts.find(fact => fact.id === 'fact:hidden').knownToActorIds, ['actor:ember']);
  assert.deepEqual(contextBuilder.selectCanonMemory(current, 'key').facts.map(fact => fact.id), ['fact:public']);
  assert.equal(contextBuilder.selectCanonMemory(current, 'key', { viewer: 'actor', actorId: 'actor:ember' }).facts.length, 2);
  const envelope = compiler.compileNarratorPromptEnvelope({ playerAction: 'Ask about the key.', memoryContext: dm });
  assert.doesNotMatch(JSON.stringify(envelope), /UNREVEALED-KEY-SECRET/);
  assert.doesNotMatch(JSON.stringify(buildMessages({ playerAction: 'Ask about the key.', memoryContext: dm })), /UNREVEALED-KEY-SECRET/);
  const claim = envelope.before.memory.facts.find(fact => fact.id === 'fact:public');
  assert.equal(claim.assertionType, 'claim');
  assert.equal(claim.claimantActorId, 'actor:ember');
});

test('browser History runtime matches Node selection and preparation contracts', () => {
  const browser = {};
  vm.createContext(browser);
  vm.runInContext(fs.readFileSync(path.resolve('src/runtime/history-runtime.js'), 'utf8'), browser);
  const previous = session();
  const candidate = structuredClone(previous);
  candidate.revision = 1;
  candidate.narrative.records.push(record('record:1', 'A promise'));
  const browserResult = browser.TextAdventureHistoryRuntime.prepareHistorySegment(previous, candidate, { transactionId: 'turn:1' });
  assert.equal(JSON.stringify(browserResult), JSON.stringify(history.prepareHistorySegment(previous, candidate, { transactionId: 'turn:1' })));
  assert.equal(browser.TextAdventureHistoryRuntime.isFactVisibleTo({ visibility: 'private' }), false);
});
