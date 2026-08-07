import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const facade = require('../src/session-runtime.js');
const gm = require('../src/gm-runtime.js');

const firstBlood = () => ({
  id: 'story-start:First Blood',
  name: 'First Blood',
  openingPrompt: 'The player is an Initiate of the Black Tower. Approach Millbrook at dusk to investigate a fledgling vampire. This is your case; your call how to handle it.',
  locations: [{
    id: 'location:millbrook',
    name: 'Millbrook',
    areas: [{ id: 'area:millbrook', name: 'Village Common', summary: 'A village common.', exits: [] }]
  }],
  startLocationId: 'location:millbrook',
  startAreaId: 'area:millbrook'
});

function player(overrides = {}) {
  return {
    id: 'player:brennan',
    name: 'Brennan',
    archetypeName: 'Galard Paladin',
    background: 'A sworn Galard paladin who protects the innocent.',
    goal: 'Keep the vulnerable safe.',
    hardFacts: ['Bears a Galard oath.'],
    capabilities: { canMove: true, canSpeak: true, canRespond: true },
    ...overrides
  };
}

function session(character) {
  return facade.createSessionV2({
    sessionId: 'session:turn0-identity',
    timestamp: '2026-08-07T00:00:00Z',
    worldRef: {
      id: 'world:larion', title: 'Larion', version: '20260806', hash: 'world-hash',
      sourceLanguage: 'en', narrativeLanguage: 'en'
    },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: character,
    actorInstances: [],
    locationState: {
      currentLocationId: 'location:millbrook',
      currentAreaId: 'area:millbrook',
      visitedAreaIds: [],
      discoveredLocationIds: [],
      sessionAreaOverlays: {
        'area:millbrook': {
          name: 'Village Common', locationName: 'Millbrook', summary: 'A village common.', exits: []
        }
      }
    },
    scene: { areaId: 'area:millbrook', actorInstanceIds: [], unresolvedEventIds: [] },
    quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] },
    narrative: { records: [] }
  });
}

function openingDraft(transaction, text = 'Brennan reaches the village common as dusk settles over Millbrook.') {
  const blockId = 'opening:1';
  return {
    turnPlan: { id: transaction.id },
    renderedText: text,
    narrativeGenerationOk: true,
    fallbackUsed: false,
    draft: {
      blocks: [{ id: blockId, type: 'narration', characterActions: [], text }],
      sceneChanges: { enterCharacterIds: [], leaveCharacterIds: [], evidence: {} },
      evidence: Object.fromEntries(transaction.plan.requiredFacts.map(fact => [fact.id, [blockId]]))
    }
  };
}

test('Turn 0 adapts a conflicting Story Start to the canonical Brennan identity', () => {
  const adapted = gm.adaptStoryStartForPlayerV2(firstBlood(), player());
  assert.equal(adapted.id, 'story-start:First Blood');
  assert.match(adapted.openingPrompt, /Millbrook/);
  assert.match(adapted.openingPrompt, /fledgling vampire/);

  const contract = adapted.playerIdentityContract;
  assert.ok(contract && typeof contract === 'object');
  assert.equal(contract.authority, 'session.player');
  assert.equal(contract.player.name, 'Brennan');
  assert.equal(contract.player.archetypeName, 'Galard Paladin');
  assert.equal(contract.player.background, 'A sworn Galard paladin who protects the innocent.');
  assert.match(JSON.stringify(contract), /background|role|hard.?fact/i);
  assert.match(JSON.stringify(contract), /session\.player|canonical.*identity|identity.*priority/i);
});

test('mismatched First Blood opening brief keeps its theme without treating Black Tower identity as a player fact', () => {
  const current = session(player());
  const transaction = gm.beginTurnV2(
    current,
    { opening: true, now: '2026-08-07T00:00:01Z' },
    facade,
    { storyStart: firstBlood() }
  );
  const brief = transaction.plan.narrativeBrief;
  assert.equal(brief.playerIdentityContract.authority, 'session.player');
  assert.equal(brief.playerIdentityContract.player.name, 'Brennan');
  assert.equal(brief.playerIdentityContract.player.archetypeName, 'Galard Paladin');
  assert.match(brief.worldInstructions.opening, /Millbrook/);
  assert.match(brief.worldInstructions.opening, /fledgling vampire/);

  const requiredText = JSON.stringify(brief.requiredFacts);
  assert.match(requiredText, /Millbrook|fledgling vampire/);
  assert.doesNotMatch(requiredText, /The player is an Initiate of the Black Tower/i);
  assert.match(JSON.stringify(brief.playerIdentityContract), /conflict|adapt|theme|priority/i);
});

test('structured and implicit Story Start identity claims are adapted without losing the scene pressure', () => {
  const structuredStart = firstBlood();
  structuredStart.beats = [{
    id: 'beat:pressure',
    kind: 'event',
    meaning: 'The player is an Initiate of the Black Tower and faces a fledgling vampire.'
  }];
  structuredStart.openingPrompt = 'The player bears the Mark of Rhadan. This is their one qualifying field case: Tarain advises, but the Initiate leads. The crowd surrounds a fledgling vampire in Millbrook.';
  const transaction = gm.beginTurnV2(
    session(player()),
    { opening: true, now: '2026-08-07T00:00:01Z' },
    facade,
    { storyStart: structuredStart }
  );
  const requiredText = JSON.stringify(transaction.plan.narrativeBrief.requiredFacts);
  assert.match(requiredText, /fledgling vampire|Millbrook/i);
  assert.doesNotMatch(requiredText, /Initiate|Mark of Rhadan|qualifying field case/i);
});

test('ordinary movement wording survives while Chinese identity and choice claims are removed', () => {
  const adapted = gm.adaptStoryStartForPlayerV2({
    id: 'story-start:zh',
    name: '中文开场',
    openingPrompt: '玩家是黑塔学徒。你已经进入米尔布鲁克。你必须调查村庄。'
  }, player());
  assert.match(adapted.openingPrompt, /你已经进入米尔布鲁克/);
  assert.doesNotMatch(adapted.openingPrompt, /黑塔学徒|必须调查/);
});

test('an all-identity opening falls back to a safe premise instead of restoring the raw claim', () => {
  const adapted = gm.adaptStoryStartForPlayerV2({
    id: 'story-start:identity-only',
    name: 'Identity Only',
    openingPrompt: 'The player is an Initiate of the Black Tower.'
  }, player());
  assert.doesNotMatch(adapted.openingPrompt, /Initiate|Black Tower/i);
  assert.match(adapted.openingPrompt, /canonical session player identity/i);
});

test('a matching Black Tower identity preserves the First Blood opening theme and can commit Turn 0', () => {
  const initiate = player({
    archetypeName: 'Black Tower Initiate',
    background: 'An accepted Initiate of the Black Tower sent to investigate supernatural threats.',
    goal: 'Complete the supervised field trial.',
    hardFacts: ['Bears the Mark of Rhadan.', 'Has not yet become a full Inquisitor.']
  });
  const current = session(initiate);
  const transaction = gm.beginTurnV2(
    current,
    { opening: true, now: '2026-08-07T00:00:01Z' },
    facade,
    { storyStart: firstBlood() }
  );
  const brief = transaction.plan.narrativeBrief;
  assert.equal(brief.playerIdentityContract.player.name, 'Brennan');
  assert.equal(brief.playerIdentityContract.player.archetypeName, 'Black Tower Initiate');
  assert.match(JSON.stringify(brief.requiredFacts), /Black Tower|fledgling vampire/i);

  const staged = gm.stageTurnV2(transaction, openingDraft(transaction), facade, current);
  assert.equal(staged.nextSession.turn, 0);
  assert.equal(staged.nextSession.narrative.records.at(-1).kind, 'opening');
});
