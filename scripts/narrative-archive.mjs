import fs from 'node:fs';
import path from 'node:path';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import historyRuntime from '../src/runtime/history-runtime.js';

const text = value => String(value ?? '').trim();
const clone = value => JSON.parse(JSON.stringify(value));
const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
const canonical = value => JSON.stringify(stable(value));
const digest = value => createHash('sha256').update(value).digest('hex');
const MAX_SEGMENT_BYTES = 16 * 1024 * 1024;
const MAX_SCAN_SEGMENTS = 200;
const cursorSecret = randomBytes(32);
const signCursor = value => createHmac('sha256', cursorSecret).update(value).digest('base64url');

export class NarrativeArchiveError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.name = 'NarrativeArchiveError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const fail = (code, message, status = 422) => new NarrativeArchiveError(status, code, message);
const validString = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 4096;
function archiveScope(savesRoot, saveId) {
  const id = text(saveId);
  if (!id || id === '.' || id === '..' || id !== path.basename(id) || /[\\/\u0000]/u.test(id)) {
    throw fail('history-save-id-invalid', 'Invalid narrative history save ID.', 400);
  }
  return path.join(path.resolve(savesRoot), id, 'history');
}

function validateDescriptor(descriptor) {
  if (!descriptor || !validString(descriptor.lineageId) || !validString(descriptor.head)) {
    throw fail('history-descriptor-invalid', 'Narrative history requires its committed lineage and head.', 400);
  }
  if (descriptor.recordCount !== undefined && (!Number.isSafeInteger(descriptor.recordCount) || descriptor.recordCount < 0)) {
    throw fail('history-descriptor-invalid', 'Narrative history record count is invalid.', 400);
  }
}

function validateSegment(segment) {
  validateDescriptor(segment);
  if (segment.format !== 'tas-narrative-history' || segment.formatVersion !== 1
    || !validString(segment.transactionId) || !Number.isSafeInteger(segment.baseRevision) || segment.baseRevision < 0
    || segment.revision !== segment.baseRevision + 1
    || segment.head !== historyRuntime.historyHead(segment.transactionId, segment.revision)
    || !(segment.parentHead === null || validString(segment.parentHead))
    || !Array.isArray(segment.recordUpserts) || segment.recordUpserts.length > 1000
    || !Array.isArray(segment.replacedRecordIds)) {
    throw fail('history-segment-invalid', 'Narrative history segment has an invalid format.');
  }
  const ids = new Set();
  for (const record of segment.recordUpserts) {
    if (!record || typeof record !== 'object' || Array.isArray(record) || !validString(record.id) || ids.has(record.id)) {
      throw fail('history-record-invalid', 'Narrative history records require distinct stable IDs.');
    }
    ids.add(record.id);
  }
  if (new Set(segment.replacedRecordIds).size !== segment.replacedRecordIds.length
    || segment.replacedRecordIds.some(id => !ids.has(id))) {
    throw fail('history-segment-invalid', 'Narrative history replacements must identify segment records.');
  }
  if (segment.parentHead === segment.head) throw fail('history-cycle', 'Narrative history cannot reference itself.');
}

function segmentPath(scope, lineageId, head) {
  return path.join(scope, 'segments', digest(canonical([lineageId, head])) + '.json');
}

function readSegment(scope, lineageId, head) {
  const file = segmentPath(scope, lineageId, head);
  let segment;
  try {
    if (fs.statSync(file).size > MAX_SEGMENT_BYTES) throw fail('history-segment-too-large', 'Narrative history segment exceeds its size limit.');
    segment = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error instanceof NarrativeArchiveError) throw error;
    throw fail(error.code === 'ENOENT' ? 'history-segment-missing' : 'history-segment-corrupt',
      `Narrative history segment ${head} is ${error.code === 'ENOENT' ? 'missing' : 'unreadable'}.`);
  }
  validateSegment(segment);
  if (segment.lineageId !== lineageId || segment.head !== head) throw fail('history-segment-mismatch', 'Narrative history segment identity does not match its reference.');
  return segment;
}

export function assertNarrativeHistoryHead(savesRoot, saveId, descriptor) {
  validateDescriptor(descriptor);
  const segment = readSegment(archiveScope(savesRoot, saveId), descriptor.lineageId, descriptor.head);
  if (descriptor.recordCount !== undefined && segment.recordCount !== descriptor.recordCount) {
    throw fail('history-record-count-mismatch', 'Narrative history head does not match its Session record count.');
  }
  return { lineageId: segment.lineageId, head: segment.head, revision: segment.revision,
    ...(segment.recordCount === undefined ? {} : { recordCount: segment.recordCount }) };
}

export function prepareNarrativeHistory(savesRoot, saveId, segment) {
  validateSegment(segment);
  const scope = archiveScope(savesRoot, saveId);
  const content = canonical(segment);
  if (Buffer.byteLength(content) > MAX_SEGMENT_BYTES) throw fail('history-segment-too-large', 'Narrative history segment exceeds its size limit.', 413);
  if (segment.parentHead) {
    const parent = readSegment(scope, segment.lineageId, segment.parentHead);
    if (parent.revision > segment.baseRevision) throw fail('history-parent-revision-conflict', 'Narrative history parent is newer than the candidate base.', 409);
  }
  const destination = segmentPath(scope, segment.lineageId, segment.head);
  const existing = () => {
    const saved = readSegment(scope, segment.lineageId, segment.head);
    if (canonical(saved) !== content) throw fail('history-segment-conflict', 'This narrative transaction already has different archived content.', 409);
    return { descriptor: { lineageId: saved.lineageId, head: saved.head,
      ...(saved.recordCount === undefined ? {} : { recordCount: saved.recordCount }) }, reused: true };
  };
  if (fs.existsSync(destination)) return existing();
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const temporary = destination + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temporary, content, { flag: 'wx', encoding: 'utf8' });
    // Exclusive installation makes a lost acknowledgement safe to retry without replacing prior content.
    try { fs.linkSync(temporary, destination); }
    catch (error) { if (error.code === 'EEXIST') return existing(); throw error; }
  } finally {
    fs.rmSync(temporary, { force: true });
  }
  return { descriptor: { lineageId: segment.lineageId, head: segment.head,
    ...(segment.recordCount === undefined ? {} : { recordCount: segment.recordCount }) }, reused: false };
}

function historyFilters(recordId, query, relatedRefs) {
  if (!Array.isArray(relatedRefs)) throw fail('history-query-invalid', 'Narrative history related references must be an array.', 400);
  return { recordId: text(recordId), query: text(query).normalize('NFKC').toLocaleLowerCase('und'),
    relatedRefs: [...new Set(relatedRefs.map(text).filter(Boolean))].sort() };
}

const pageSize = limit => Math.min(100, Math.max(1, Math.trunc(Number(limit) || 20)));

export function queryRetainedHistory(session, { recordId, query, relatedRefs = [], limit, cursor } = {}) {
  const filters = historyFilters(recordId, query, relatedRefs);
  const records = [...session.narrative.records].reverse().filter(r => historyRuntime.matchesRecord(r, filters));
  const key = signCursor(canonical([session.sessionId, session.revision, filters]));
  const start = cursor ? Number(String(cursor).split('.')[1]) : 0;
  if (cursor && (cursor !== key + '.' + start || !Number.isSafeInteger(start) || start < 0 || start >= records.length)) {
    throw fail('history-cursor-invalid', 'Invalid retained history cursor.', 400);
  }
  const end = start + pageSize(limit);
  const missing = !!session.narrative.history;
  return { records: records.slice(start, end), complete: end >= records.length && !missing,
    nextCursor: end < records.length ? key + '.' + end : null,
    ...(missing ? { incomplete: { code: 'history-reader-unavailable' } } : {}) };
}

// Opt-in during play only. The read does not rewrite the save; a successful
// subsequent turn persists these notes with its own candidate. Follow the
// current head, including supersession rules, never directory order.
export async function readNarrativeMemories(savesRoot, saveId, descriptor) {
  const memories = [];
  let cursor = null;
  do {
    const page = queryNarrativeHistory(savesRoot, saveId, { descriptor, limit: 32, cursor });
    for (const record of page.records) memories.push(historyRuntime.summarizeRecord(record, record.memoryNote));
    if (page.incomplete) return { memories, incomplete: page.incomplete };
    cursor = page.nextCursor;
    if (cursor) await new Promise(resolve => setImmediate(resolve));
  } while (cursor);
  return { memories, complete: true };
}

export function queryNarrativeHistory(savesRoot, saveId, { descriptor, recordId = '', query = '', relatedRefs = [], limit = 20, cursor = null } = {}) {
  validateDescriptor(descriptor);
  const scope = archiveScope(savesRoot, saveId);
  const filters = historyFilters(recordId, query, relatedRefs);
  const pageLimit = pageSize(limit);
  const scopeKey = digest(canonical([path.resolve(scope), descriptor.lineageId, descriptor.head, filters]));
  let nextHead = descriptor.head;
  let offset = 0;
  let superseded = new Set();
  let upperRevision = Infinity;
  if (cursor) {
    try {
      const [payload, signature, extra] = String(cursor).split('.');
      const expected = signCursor(payload || '');
      if (extra !== undefined || !signature || signature.length !== expected.length
        || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw new Error('Invalid cursor signature.');
      const saved = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (saved.scopeKey !== scopeKey || !validString(saved.nextHead) || !Number.isInteger(saved.offset) || saved.offset < 0
        || !Array.isArray(saved.superseded) || !saved.superseded.every(validString)
        || !Number.isSafeInteger(saved.upperRevision) || saved.upperRevision < 0) throw new Error('Invalid cursor.');
      nextHead = saved.nextHead; offset = saved.offset;
      superseded = new Set(saved.superseded); upperRevision = saved.upperRevision;
    } catch { throw fail('history-cursor-invalid', 'Narrative history cursor does not match this save, head and query.', 400); }
  }
  const records = [];
  const visited = new Set();
  let scannedSegments = 0;
  let incomplete = null;
  while (nextHead && records.length < pageLimit && scannedSegments < MAX_SCAN_SEGMENTS) {
    if (visited.has(nextHead)) { incomplete = { code: 'history-cycle', head: nextHead, message: 'Narrative history contains a cycle.' }; break; }
    visited.add(nextHead);
    let segment;
    try {
      segment = readSegment(scope, descriptor.lineageId, nextHead);
      if (segment.revision > upperRevision) throw fail('history-parent-revision-conflict', 'Narrative history parent revisions are inconsistent.');
      if (nextHead === descriptor.head && descriptor.recordCount !== undefined && descriptor.recordCount !== segment.recordCount) {
        throw fail('history-record-count-mismatch', 'Narrative history head does not match its Session record count.');
      }
      if (offset > segment.recordUpserts.length) throw fail('history-cursor-invalid', 'Narrative history cursor offset is invalid.', 400);
    } catch (error) {
      incomplete = { code: error.code || 'history-read-failed', head: nextHead, message: error.message };
      break;
    }
    scannedSegments += 1;
    const ordered = [...segment.recordUpserts].reverse();
    while (offset < ordered.length && records.length < pageLimit) {
      const record = ordered[offset++];
      if (!superseded.has(record.id) && historyRuntime.matchesRecord(record, filters)) records.push(clone(record));
    }
    if (offset < ordered.length) break;
    // A rewrite suppresses its old version even when the new prose did not match this query.
    segment.replacedRecordIds.forEach(id => superseded.add(id));
    nextHead = segment.parentHead;
    upperRevision = segment.baseRevision;
    offset = 0;
  }
  const cursorPayload = nextHead && !incomplete ? Buffer.from(JSON.stringify({
    scopeKey, nextHead, offset, superseded: [...superseded], upperRevision: Number.isFinite(upperRevision) ? upperRevision : Number.MAX_SAFE_INTEGER
  })).toString('base64url') : null;
  const nextCursor = cursorPayload ? cursorPayload + '.' + signCursor(cursorPayload) : null;
  return { descriptor: clone(descriptor), records, complete: !nextHead && !incomplete,
    nextCursor, scannedSegments, ...(incomplete ? { incomplete } : {}) };
}
