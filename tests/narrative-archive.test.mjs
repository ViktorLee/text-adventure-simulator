import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import history from '../src/runtime/history-runtime.js';
import contexts from '../src/runtime/context-builder.js';
import { readNarrativeMemories } from '../scripts/narrative-archive.mjs';
import { listSaves } from '../scripts/library-manager.mjs';
import { assertNarrativeHistoryHead, prepareNarrativeHistory, queryNarrativeHistory } from '../scripts/narrative-archive.mjs';

const fixture = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tas-narrative-archive-'));
const initial = (id = 'save-a') => ({ sessionId: id, revision: 0, narrative: { records: [] } });
function nextTurn(previous, turn, prose = 'Road detail ' + turn) {
  const candidate = structuredClone(previous);
  candidate.revision += 1;
  const transactionId = 'turn:' + turn + ':' + previous.sessionId;
  candidate.narrative.records = [...candidate.narrative.records, {
    id: 'record:' + turn, sourceTransactionId: transactionId, stateRevision: candidate.revision, turn,
    action: 'Listen', text: prose, primaryText: prose,
    relatedRefs: turn === 2 ? ['quest:promise'] : [],
    blocks: turn === 2 ? [{ speakerInstanceId: 'actor:ember', text: prose }] : []
  }].slice(-80);
  const prepared = history.prepareHistorySegment(previous, candidate, { transactionId });
  candidate.narrative.history = structuredClone(prepared.descriptor);
  return { candidate, ...prepared };
}
function commit(root, previous, turn, prose) {
  const prepared = nextTurn(previous, turn, prose);
  prepareNarrativeHistory(root, previous.sessionId, prepared.segment);
  return prepared.candidate;
}
function files(root, saveId) {
  const directory = path.join(root, saveId, 'history', 'segments');
  return fs.readdirSync(directory).filter(file => file.endsWith('.json')).map(file => path.join(directory, file));
}

test('turn-2 original remains queryable beyond eighty records after reopening; references and saves stay isolated', async () => {
  const root = fixture();
  try {
    let current = initial();
    const promise = 'Rain. '.repeat(70) + 'Ember promised to return the Silverheron brass key.' + 'Wind. '.repeat(230);
    for (let turn = 1; turn <= 86; turn += 1) current = commit(root, current, turn, turn === 2 ? promise : undefined);
    current = JSON.parse(JSON.stringify(current));
    assert.equal(current.narrative.records.length, 80);
    assert.equal(current.narrative.records.some(record => record.id === 'record:2'), false);
    const descriptor = current.narrative.history;
    const exact = queryNarrativeHistory(root, current.sessionId, { descriptor, recordId: 'record:2' });
    assert.match(exact.records[0].primaryText, /Silverheron brass key/);
    assert.equal(exact.complete, true);
    const byActor = queryNarrativeHistory(root, current.sessionId, { descriptor, relatedRefs: ['actor:ember'] });
    assert.equal(byActor.records[0].id, 'record:2');
    assert.equal(queryNarrativeHistory(root, current.sessionId, { descriptor, relatedRefs: ['quest:promise'], query: 'Silverheron' }).records[0].id, 'record:2');
    assert.equal(queryNarrativeHistory(root, current.sessionId, { descriptor, relatedRefs: [exact.records[0].sourceTransactionId] }).records[0].id, 'record:2');
    assert.equal(assertNarrativeHistoryHead(root, current.sessionId, descriptor).recordCount, 86);
    current.formatVersion = 2;
    current.canon = { memorySummaries: [{ id: 'legacy', summary: 'Earlier manual note' }] };
    const page = await readNarrativeMemories(root, current.sessionId, descriptor);
    assert.equal(page.complete, true);
    const old = structuredClone(page.memories.find(m => m.recordId === 'record:2'));
    delete old.digestVersion;
    old.summary = 'Rain. … Wind.';
    current.canon.memorySummaries.push(old);
    history.updateMemories(current, current.narrative.records.slice(0, -1), page.memories);
    const recovered = structuredClone(current.canon.memorySummaries);
    assert.equal(recovered.length, 86); // 85 sealed turns plus a pre-existing note
    assert.equal(recovered[0].id, 'legacy');
    const memory = contexts.selectCanonMemory(current, 'Silverheron', { viewer: 'dm' });
    assert.equal(memory.memorySummaries[0].recordId, 'record:2');
    assert.match(memory.memorySummaries[0].summary, /brass key/);
    history.updateMemories(current, current.narrative.records.slice(0, -1), page.memories);
    assert.deepEqual(current.canon.memorySummaries, recovered);
    const other = queryNarrativeHistory(root, 'save-b', { descriptor });
    assert.equal(other.records.length, 0);
    assert.equal(other.complete, false);
    assert.equal(other.incomplete.code, 'history-segment-missing');
    assert.deepEqual(listSaves(root).saves, []);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('prepared but uncommitted segment stays invisible; lost acknowledgement retry is idempotent and conflicting content rejects', () => {
  const root = fixture();
  try {
    const previous = commit(root, initial(), 1);
    const staged = nextTurn(previous, 2, 'Uncommitted promise');
    const first = prepareNarrativeHistory(root, previous.sessionId, staged.segment);
    assert.equal(first.reused, false);
    assert.deepEqual(queryNarrativeHistory(root, previous.sessionId, { descriptor: previous.narrative.history, recordId: 'record:2' }).records, []);
    const retry = prepareNarrativeHistory(root, previous.sessionId, JSON.parse(JSON.stringify(staged.segment)));
    assert.equal(retry.reused, true);
    assert.deepEqual(retry.descriptor, first.descriptor);
    assert.equal(files(root, previous.sessionId).length, 2);
    const conflict = structuredClone(staged.segment);
    conflict.recordUpserts[0].text = 'Different outcome';
    assert.throws(() => prepareNarrativeHistory(root, previous.sessionId, conflict), error => error.code === 'history-segment-conflict' && error.statusCode === 409);
    assert.equal(queryNarrativeHistory(root, previous.sessionId, { descriptor: staged.descriptor, recordId: 'record:2' }).records[0].text, 'Uncommitted promise');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('archive installation failure leaves no accepted segment and exact same candidate can be retried', () => {
  const root = fixture();
  const originalLink = fs.linkSync;
  try {
    const staged = nextTurn(initial(), 1, 'One result');
    fs.linkSync = () => { throw new Error('Injected archive install failure'); };
    assert.throws(() => prepareNarrativeHistory(root, 'save-a', staged.segment), /Injected archive install failure/);
    fs.linkSync = originalLink;
    assert.equal(files(root, 'save-a').length, 0);
    assert.equal(prepareNarrativeHistory(root, 'save-a', staged.segment).reused, false);
    assert.equal(files(root, 'save-a').length, 1);
    assert.equal(fs.readdirSync(path.dirname(files(root, 'save-a')[0])).some(file => file.endsWith('.tmp')), false);
  } finally { fs.linkSync = originalLink; fs.rmSync(root, { recursive: true, force: true }); }
});

test('rewrite replaces the same record without duplicate original text, including across paged filters', () => {
  const root = fixture();
  try {
    const original = commit(root, initial(), 1, 'Original keyword was silver');
    const rewritten = structuredClone(original);
    rewritten.revision += 1;
    const source = rewritten.narrative.records[0];
    source.text = source.primaryText = 'Rewritten keyword is copper';
    source.stateRevision = rewritten.revision;
    const prepared = history.prepareHistorySegment(original, rewritten, { transactionId: 'prose-retry:1' });
    prepareNarrativeHistory(root, original.sessionId, prepared.segment);
    const latest = queryNarrativeHistory(root, original.sessionId, { descriptor: prepared.descriptor, recordId: source.id, limit: 1 });
    assert.equal(latest.records.length, 1);
    assert.equal(latest.records[0].text, 'Rewritten keyword is copper');
    assert.equal(latest.records[0].sourceTransactionId, original.narrative.records[0].sourceTransactionId);
    const tail = queryNarrativeHistory(root, original.sessionId, { descriptor: prepared.descriptor, recordId: source.id, limit: 1, cursor: latest.nextCursor });
    assert.deepEqual(tail.records, []);
    assert.equal(tail.complete, true);
    assert.deepEqual(queryNarrativeHistory(root, original.sessionId, { descriptor: prepared.descriptor, query: 'silver' }).records, []);
    assert.equal(queryNarrativeHistory(root, original.sessionId, { descriptor: original.narrative.history, query: 'silver' }).records.length, 1);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('missing or corrupt parents report incomplete history and prevent dependent preparation', () => {
  const root = fixture();
  try {
    const first = commit(root, initial(), 1);
    const second = commit(root, first, 2);
    const firstFile = files(root, 'save-a').find(file => JSON.parse(fs.readFileSync(file)).head === first.narrative.history.head);
    const original = fs.readFileSync(firstFile, 'utf8');
    fs.rmSync(firstFile);
    const missing = queryNarrativeHistory(root, 'save-a', { descriptor: second.narrative.history });
    assert.equal(missing.complete, false);
    assert.equal(missing.incomplete.code, 'history-segment-missing');
    assert.equal(missing.nextCursor, null);
    assert.throws(() => prepareNarrativeHistory(root, 'save-a', nextTurn(first, 3).segment), error => error.code === 'history-segment-missing');
    fs.writeFileSync(firstFile, '{broken');
    const corrupt = queryNarrativeHistory(root, 'save-a', { descriptor: second.narrative.history });
    assert.equal(corrupt.incomplete.code, 'history-segment-corrupt');
    fs.writeFileSync(firstFile, original);
    assert.equal(queryNarrativeHistory(root, 'save-a', { descriptor: second.narrative.history }).complete, true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('copied save inherits earlier history while later branches and cursors remain isolated', () => {
  const root = fixture();
  try {
    const original = commit(root, initial(), 1, 'Shared earlier history');
    fs.cpSync(path.join(root, 'save-a'), path.join(root, 'save-b'), { recursive: true });
    const copied = { ...structuredClone(original), sessionId: 'save-b' };
    const left = commit(root, original, 2, 'LEFT-BRANCH-ONLY');
    const right = commit(root, copied, 2, 'RIGHT-BRANCH-ONLY');
    assert.equal(queryNarrativeHistory(root, 'save-b', { descriptor: right.narrative.history, query: 'Shared earlier history' }).records.length, 1);
    assert.deepEqual(queryNarrativeHistory(root, 'save-b', { descriptor: right.narrative.history, query: 'LEFT-BRANCH-ONLY' }).records, []);
    const page = queryNarrativeHistory(root, 'save-a', { descriptor: left.narrative.history, limit: 1 });
    assert.throws(() => queryNarrativeHistory(root, 'save-b', { descriptor: right.narrative.history, limit: 1, cursor: page.nextCursor }), error => error.code === 'history-cursor-invalid');
    const [payload, signature] = page.nextCursor.split('.');
    const decoded = JSON.parse(Buffer.from(payload, 'base64url'));
    decoded.nextHead = 'orphan-head';
    const tampered = Buffer.from(JSON.stringify(decoded)).toString('base64url') + '.' + signature;
    assert.throws(() => queryNarrativeHistory(root, 'save-a', { descriptor: left.narrative.history, cursor: tampered }), error => error.code === 'history-cursor-invalid');
    assert.throws(() => queryNarrativeHistory(root, '../save-a', { descriptor: left.narrative.history }), /save ID/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('large query scan is bounded and continuation reaches older history without silent truncation', () => {
  const root = fixture();
  try {
    let current = initial();
    for (let turn = 1; turn <= 205; turn += 1) current = commit(root, current, turn);
    const options = { descriptor: current.narrative.history, recordId: 'record:1' };
    const first = queryNarrativeHistory(root, 'save-a', options);
    assert.equal(first.scannedSegments, 200);
    assert.deepEqual(first.records, []);
    assert.equal(first.complete, false);
    assert.ok(first.nextCursor);
    const next = queryNarrativeHistory(root, 'save-a', { ...options, cursor: first.nextCursor });
    assert.equal(next.records[0].id, 'record:1');
    assert.equal(next.complete, true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
