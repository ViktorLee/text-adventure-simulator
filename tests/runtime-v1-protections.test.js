const test = require('node:test');
const assert = require('node:assert/strict');
const sessionRuntime = require('../src/session-runtime.js');
const gmRuntime = require('../src/gm-runtime.js');
const hydrationFixture = require('./fixtures/refactor/location-hydration.json');

function createSession() {
  return sessionRuntime.createSession({
    id: 'runtime-v1-protection-session',
    now: '2026-07-21T00:00:00.000Z',
    world: {
      id: 'world:protection',
      title: 'Protection Fixture',
      version: '1.0.0',
      hash: 'protection-fixture-hash'
    },
    character: {
      id: 'player:protection',
      name: '测试玩家'
    },
    storyStart: {
      id: 'story:protection',
      name: '保护测试',
      locations: [{
        id: 'location:protection',
        name: '测试地点',
        areaId: 'area:a',
        areaName: '区域 A',
        summary: '区域 A。',
        areas: [{
          id: 'area:a',
          name: '区域 A',
          summary: '区域 A。',
          exits: [{ id: 'area:b', name: '区域 B' }],
          sceneCharacters: [{
            id: 'npc:observer',
            name: '观察者',
            role: '守卫',
            summary: '保持警惕。'
          }, {
            id: 'npc:bound',
            name: '受缚者',
            role: '伤员',
            summary: '无法移动、说话或回应外界。'
          }]
        }, {
          id: 'area:b',
          name: '区域 B',
          summary: '区域 B。',
          exits: [{ id: 'area:a', name: '区域 A' }],
          sceneCharacters: []
        }]
      }]
    }
  });
}

function resultFor(transaction, {
  enter = [],
  leave = [],
  blocks = [{ id: 'b1', type: 'narration', text: '测试正文。', characterActions: [] }],
  evidence = true
} = {}) {
  const blockId = blocks[0]?.id || 'b1';
  return {
    turnPlan: { id: transaction.id },
    draft: {
      blocks,
      sceneChanges: {
        enterCharacterIds: enter,
        leaveCharacterIds: leave,
        evidence: Object.fromEntries([...enter, ...leave].map(id => [id, [blockId]]))
      },
      evidence: evidence
        ? Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, [blockId]]))
        : undefined
    }
  };
}

test('frozen v0.8.0 beginTurn protects live state and rejects empty actions', () => {
  const session = createSession();
  const before = sessionRuntime.snapshot(session);
  assert.throws(() => gmRuntime.beginTurn(session, { action: '   ' }, sessionRuntime), /action is required/i);
  assert.deepEqual(sessionRuntime.snapshot(session), before);

  const transaction = gmRuntime.beginTurn(session, {
    action: '前往区域 B',
    travelTargetId: 'area:b'
  }, sessionRuntime);
  assert.notEqual(transaction.workingSession, session);
  assert.equal(session.currentLocation.areaId, 'area:a');
  assert.equal(transaction.workingSession.currentLocation.areaId, 'area:b');
  assert.deepEqual(sessionRuntime.snapshot(session), before);
});

test('frozen v0.8.0 stageTurn rejects mismatched plans and missing evidence without mutation', () => {
  const session = createSession();
  const before = sessionRuntime.snapshot(session);
  const transaction = gmRuntime.beginTurn(session, { action: '观察四周' }, sessionRuntime);
  const wrongPlan = resultFor(transaction);
  wrongPlan.turnPlan.id = 'tx:wrong';
  assert.throws(() => gmRuntime.stageTurn(transaction, wrongPlan, sessionRuntime), /different turn plan/i);
  assert.throws(() => gmRuntime.stageTurn(transaction, resultFor(transaction, { evidence: false }), sessionRuntime), /fact evidence/i);
  assert.deepEqual(sessionRuntime.snapshot(session), before);
});

test('frozen v0.8.0 stageTurn rejects duplicate blocks and incapable speakers without granting Scene authority', () => {
  const session = createSession();
  const transaction = gmRuntime.beginTurn(session, { action: '检查现场' }, sessionRuntime);
  assert.throws(() => gmRuntime.stageTurn(transaction, resultFor(transaction, {
    blocks: [
      { id: 'duplicate', type: 'narration', text: '第一段。', characterActions: [] },
      { id: 'duplicate', type: 'narration', text: '第二段。', characterActions: [] }
    ]
  }), sessionRuntime), /missing or duplicate ID/i);

  const knownSpeaker = gmRuntime.stageTurn(transaction, resultFor(transaction, {
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'npc:observer', text: '站住。' }]
  }), sessionRuntime);
  assert.deepEqual(knownSpeaker.nextSession.scene.characterIds, []);

  assert.throws(() => gmRuntime.stageTurn(transaction, resultFor(transaction, {
    enter: ['npc:bound'],
    blocks: [{ id: 'b1', type: 'dialogue', speakerId: 'npc:bound', text: 'I can speak.' }]
  }), sessionRuntime), /cannot speak/i);
});

test('frozen v0.8.0 stage and commit preserve atomic visibility and reject stale commits', () => {
  const session = createSession();
  const first = gmRuntime.beginTurn(session, { action: '第一项行动' }, sessionRuntime);
  const second = gmRuntime.beginTurn(session, { action: '第二项行动' }, sessionRuntime);
  const firstStage = gmRuntime.stageTurn(first, resultFor(first), sessionRuntime);
  const secondStage = gmRuntime.stageTurn(second, resultFor(second), sessionRuntime);

  assert.equal(session.turn, 0);
  assert.equal(session.gm.revision, 0);
  assert.equal(firstStage.nextSession.turn, 1);
  assert.equal(firstStage.nextSession.gm.revision, 1);

  gmRuntime.commitTurn(session, firstStage);
  const committed = sessionRuntime.snapshot(session);
  assert.throws(() => gmRuntime.commitTurn(session, secondStage), /session changed/i);
  assert.deepEqual(sessionRuntime.snapshot(session), committed);
});

test('visible hydration revision rejects a transaction created from the stale session', () => {
  const session = createSession();
  const stale = gmRuntime.beginTurn(session, { action: '观察旧场景' }, sessionRuntime);
  const staged = gmRuntime.stageTurn(stale, resultFor(stale), sessionRuntime);
  const prepared = sessionRuntime.prepareHydratedSession(session, {
    id: session.world.id,
    title: 'Refreshed Protection Fixture'
  }, { now: '2026-07-21T03:00:00.000Z' });
  sessionRuntime.applyHydratedSession(session, prepared);
  assert.equal(session.gm.revision, stale.base.revision + 1);
  assert.throws(() => gmRuntime.commitTurn(session, staged), /session changed/i);
  assert.equal(hydrationFixture.expected.staleCommitRejected, true);
});
