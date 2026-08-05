const sessionRuntime = require('../../src/session-runtime.js');

function browserSessionMetadata(session) {
  const sessionId = String(session?.sessionId || session?.id || '').trim();
  if (!sessionId) throw new Error('Browser session fixture is missing a v1 id or v2 sessionId.');
  const worldId = String(session?.worldRef?.id || session?.world?.id || '').trim();
  if (!worldId) throw new Error(`Browser session fixture ${sessionId} is missing a world id.`);
  const playerName = String(session?.player?.name ?? session?.character?.name ?? '').trim();
  const explicitTurn = session?.turn;
  const recordTurns = Array.isArray(session?.narrative?.records)
    ? session.narrative.records.map(record => Number(record?.turn)).filter(Number.isFinite)
    : [];
  const currentTurn = Number.isInteger(explicitTurn) && explicitTurn >= 0
    ? explicitTurn
    : (recordTurns.length ? Math.max(0, ...recordTurns) : 0);
  const updatedAt = String(session?.updatedAt || session?.createdAt || '').trim();
  return { sessionId, worldId, playerName, currentTurn, updatedAt };
}

function createBrowserSession({ objectiveStatus = 'offered', runtimeV2 = false, equippable = false } = {}) {
  const session = sessionRuntime.createSession({
    id: 'session:e2e',
    now: '2026-07-22T08:00:00.000Z',
    source: 'premade',
    world: {
      key: 'fixture-world', id: 'fixture-world', title: '测试世界', worldVersion: '1.0.0',
      sourceHash: 'fixture-hash', language: 'en',
      worldMap: {
        regions: [{ id: 'region:coast', name: '海岸', realm: '地表', x: 0, y: 0, visibility: 'known' }],
        locations: [{ id: 'location:harbor', name: '港镇', region: '海岸', x: 0, y: 0, radius: 1, visibility: 'known' }]
      }
    },
    character: {
      id: 'player:rael', name: '莱尔', gender: 'nonbinary', description: '一名谨慎的旅人。',
      goal: '找到失踪的信使。', traits: ['侦察员'],
      resources: [{ id: 'resource:health', name: 'health', current: 10, max: 20, color: '#d7263d' }],
      items: [{
        id: 'item:healing-potion', name: '治疗药水', quantity: 2, category: '消耗品',
        description: '恢复五点生命。', effects: [{ kind: 'resource', name: 'health', modifier: 5 }]
      }]
    },
    storyStart: {
      id: 'story-start:e2e', name: '炉边来客', description: '巴克冲进炉边屋。',
      openingPrompt: '巴克冲进炉边屋，带来一项请求。',
      locations: [{
        id: 'location:harbor', name: '港镇', region: '海岸', areaId: 'area:hearth', areaName: '炉边屋',
        summary: '圆窗旁燃着一炉安静的火。',
        exits: [{ id: 'area:pier', name: '木码头', summary: '潮水拍打着旧木桩。' }],
        areas: [{
          id: 'area:hearth', name: '炉边屋', summary: '圆窗旁燃着一炉安静的火。', source: 'world-package',
          exits: [{ id: 'area:pier', name: '木码头', summary: '潮水拍打着旧木桩。' }],
          sceneCharacters: [{ id: 'npc:bark', name: '巴克', summary: '气喘吁吁的信使。', source: 'session' }]
        }, {
          id: 'area:pier', name: '木码头', summary: '潮水拍打着旧木桩。', source: 'world-package',
          exits: [{ id: 'area:hearth', name: '炉边屋', summary: '圆窗旁燃着一炉安静的火。' }],
          sceneCharacters: []
        }],
        sceneCharacters: [{ id: 'npc:bark', name: '巴克', summary: '气喘吁吁的信使。', source: 'session' }]
      }]
    }
  });
  session.settings = {
    uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN',
    experienceFocus: 'balanced', gameIntensity: 'standard'
  };
  session.objective = {
    id: 'quest:missing-messenger', title: '失踪的信使', currentStep: '决定是否帮助巴克',
    status: objectiveStatus, source: 'story-start'
  };
  const bark = session.currentLocation.areas[0].sceneCharacters[0];
  session.scene = { characterIds: [bark.id], characters: [bark] };
  session.narrative = {
    tail: '巴克推开炉边屋的门，说信使在木码头失踪了。',
    records: [{
      id: 'record:opening', turn: 0, kind: 'opening', action: '',
      text: '巴克推开炉边屋的门，说信使在木码头失踪了。',
      blocks: [
        { id: 'opening-1', type: 'narration', characterActions: [], text: '巴克推开炉边屋的门。' },
        { id: 'opening-2', type: 'dialogue', speakerId: 'npc:bark', delivery: '喘着气', text: '信使在木码头失踪了。' }
      ], settlements: [], createdAt: '2026-07-22T08:00:00.000Z'
    }]
  };
  if (equippable) session.player.items.push({ id: 'item:test-ring', name: '试炼戒指', quantity: 1, category: 'ring', slot: 'accessory', description: '让察觉检定获得加值。', effects: [{ skillId: 'skill:notice', modifier: 2 }] });
  if (!runtimeV2) return session;
  const migrated = sessionRuntime.migrateSessionV1ToV2(session, {
    timestamp: '2026-07-22T08:00:00.000Z', sourceHash: 'fixture-hash',
    knownAreaIds: ['area:hearth', 'area:pier'],
    sessionAreaOverlays: {
      'area:hearth': { name: '炉边屋', locationName: '港镇', summary: '圆窗旁燃着一炉安静的火。', exits: [{ id: 'area:pier', name: '木码头', summary: '潮水拍打着旧木桩。' }] },
      'area:pier': { name: '木码头', locationName: '港镇', summary: '潮水拍打着旧木桩。', exits: [{ id: 'area:hearth', name: '炉边屋' }] }
    }
  }).session;
  if (runtimeV2) migrated.player.skills.push({ id: 'skill:notice', name: 'Notice', modifier: 2 });
  return migrated;
}

module.exports = { browserSessionMetadata, createBrowserSession };
