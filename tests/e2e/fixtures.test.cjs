const test = require('node:test');
const assert = require('node:assert/strict');
const { browserSessionMetadata, createBrowserSession } = require('./fixtures.cjs');

test('browserSessionMetadata adapts the default v1 fixture without undefined routing fields', () => {
  const session = createBrowserSession();
  const metadata = browserSessionMetadata(session);

  assert.deepEqual(metadata, {
    sessionId: 'session:e2e',
    worldId: 'fixture-world',
    playerName: '莱尔',
    currentTurn: 0,
    updatedAt: '2026-07-22T08:00:00.000Z'
  });
  assert.equal(`/library/saves/${encodeURIComponent(metadata.sessionId)}`.includes('undefined'), false);
  assert.equal(`/library/worlds/${encodeURIComponent(metadata.worldId)}`.includes('undefined'), false);
});

test('browserSessionMetadata adapts a runtime v2 fixture and derives a missing turn from narrative records', () => {
  const session = createBrowserSession({ runtimeV2: true });
  delete session.turn;
  session.narrative.records = [{ turn: 2 }, { turn: 7 }, { turn: 'ignored' }];
  delete session.updatedAt;

  assert.deepEqual(browserSessionMetadata(session), {
    sessionId: 'session:e2e',
    worldId: 'fixture-world',
    playerName: '莱尔',
    currentTurn: 7,
    updatedAt: '2026-07-22T08:00:00.000Z'
  });
});

test('browserSessionMetadata defaults currentTurn to zero when no narrative records exist', () => {
  const session = createBrowserSession();
  delete session.turn;
  session.narrative.records = [];
  assert.equal(browserSessionMetadata(session).currentTurn, 0);
});

test('browserSessionMetadata fails clearly when both Session identities are missing', () => {
  assert.throws(() => browserSessionMetadata({ world: { id: 'fixture-world' } }), {
    message: 'Browser session fixture is missing a v1 id or v2 sessionId.'
  });
});
