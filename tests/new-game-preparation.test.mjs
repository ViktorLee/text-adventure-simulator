import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { importVoyageWorld, getWorldSetup, getWorldStart, prepareWorldCharacter } from '../scripts/library-manager.mjs';
import { createAiBridge } from '../scripts/ai-bridge.mjs';
import facade from '../src/session-runtime.js';
import gm from '../src/gm-runtime.js';
import compiler from '../src/runtime/narrative-prompt-compiler.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-preparation-'));
const worlds = new Map();
test.after(() => { assert.equal(path.dirname(root), os.tmpdir()); fs.rmSync(root, { recursive: true, force: true }); });
test.before(() => {
  for (const [id, file] of [['larion', 'official-world-larion-20260910.json'], ['dnd', 'custom-world-dnd-de-20260917.json']]) {
    const sourceText = fs.readFileSync(new URL('../docs/voyage-reference/world-packages/' + file, import.meta.url), 'utf8');
    importVoyageWorld({ worldsRoot: root, sourceText, fileName: file, id, title: id, worldVersion: '1.0.0' });
    worlds.set(id, { setup: getWorldSetup(root, id), source: JSON.parse(sourceText) });
  }
});
const prepare = (id, selectedTraitIds = [], changes = {}) => {
  const { setup } = worlds.get(id);
  return prepareWorldCharacter(root, id, { sourceHash: setup.sourceHash,
    selection: { ...structuredClone(setup.characterCreation.defaultSelection), selectedTraitIds, ...changes },
    identity: { name: 'Traveler', background: 'A remembered life.', portraitUrl: 'https://example.test/portrait.png' } });
};

test('real packages preserve authored mode descriptions, instructions, category order and optional limits', () => {
  for (const { setup, source } of worlds.values()) {
    assert.deepEqual(setup.storyStarts.map(start => start.name), Object.values(source.storyStarts).map(start => start.name));
    assert.deepEqual(setup.characterCreation.categories.map(c => c.name), Object.values(source.traitCategories).map(c => c.name));
    assert.deepEqual(setup.characterCreation.categories.map(c => c.maxSelections), Object.values(source.traitCategories).map(c => c.maxSelections));
    assert.ok(setup.characterCreation.categories.every(c => c.minSelections === undefined));
    assert.deepEqual(setup.gameModes.map(m => [m.name, m.description, m.instructions, m.difficulty]),
      Object.values(source.gameModes).map(m => [m.name, m.description, m.instructions, m.difficulty]));
    assert.equal(setup.characterCreation.categories.some(c => c.name === 'Character Archetype'), false);
    assert.deepEqual(setup.characterCreation.attributeSettings, source.attributeSettings);
  }
  assert.equal(worlds.get('dnd').setup.premadeCharacters.length, 0);
  const dndSetup = worlds.get('dnd').setup;
  const mappedStart = dndSetup.storyStarts.find(start => start.playable && start.locations.some(location => location.region));
  assert.ok(mappedStart);
  assert.ok(mappedStart.locations.length > 0);
  assert.ok(dndSetup.worldMap.regions.some(region => region.name === mappedStart.locations[0].region && region.imageUrl));
  assert.deepEqual(Object.keys(dndSetup.worldMap).sort(), ['regions']);
  assert.equal(prepare('dnd').validation.valid, true);
});

test('custom choices produce actual grants once; edits rebuild from original base', () => {
  const ids = ['trait:Human', 'trait:Wizard', 'trait:School of Abjuration', 'trait:Commoner Gear'];
  const result = prepare('dnd', ids);
  assert.equal(result.validation.valid, true, JSON.stringify(result.validation));
  assert.ok(result.character.abilities.length > 0);
  assert.ok(result.character.skills.length > 0);
  assert.equal(result.character.inventory.find(i => i.name === 'Rations').quantity, 3);
  assert.equal(result.character.inventory.find(i => i.name === 'gold piece').quantity, 10);
  assert.equal(result.character.attributes.find(a => a.name === 'charisma').value, 9);
  assert.deepEqual(prepare('dnd', ids).character, result.character);
  const edited = prepare('dnd', ['trait:Human', 'trait:Fighter', 'trait:Commoner Gear']);
  assert.equal(edited.validation.valid, true, JSON.stringify(edited.validation));
  assert.equal(edited.character.inventory.find(i => i.name === 'Rations').quantity, 3);
  assert.ok(!edited.character.abilities.some(a => a.name === 'Arcane Recovery'));
});

test('real DND opening candidates retain legal Location and Area pairs across session selections', () => {
  const start = getWorldStart(root, 'dnd', 'story-start:Backstory Focus (Faerun)');
  const visited = new Set();
  for (let index = 0; index < 32; index++) {
    const compiled = gm.compileStoryStartIRV2(start, { selectionKey: 'candidate-' + index });
    const location = start.locations.find(entry => entry.id === compiled.startLocationId);
    assert.ok(location, compiled.startLocationId);
    assert.ok(location.areas.some(area => area.id === compiled.startAreaId), compiled.startAreaId);
    assert.ok(start.locationAreaNames.includes(location.areas.find(area => area.id === compiled.startAreaId).name));
    visited.add(location.id);
  }
  assert.ok(visited.size > 1);
});

test('limits, unlocks, exclusions, level requirements and attribute budget are enforced using source fields', () => {
  assert.equal(prepare('larion', ['trait:Human','trait:Dwarf']).validation.valid, false);
  assert.equal(prepare('larion', ['trait:Strong']).validation.valid, true);
  assert.equal(prepare('dnd', ['trait:School of Abjuration']).validation.valid, false);
  assert.equal(prepare('dnd', ['trait:Wizard','trait:School of Abjuration']).validation.valid, true);
  assert.equal(prepare('dnd', ['trait:Wizard','trait:Fighter']).validation.valid, false);
  assert.equal(prepare('larion', ['trait:Sword']).validation.valid, false);
  assert.equal(prepare('dnd', ['trait:made-up']).validation.valid, false);
  assert.equal(prepare('dnd', [], {attributeValues:{strength:17}}).validation.valid, false);
  assert.equal(prepare('dnd', [], {attributeValues:{strength:16,dexterity:16,constitution:9}}).validation.valid, false);
  assert.equal(prepare('dnd', [], {attributeValues:{strength:16,dexterity:16}}).validation.valid, true);
  const result=prepare('dnd');
  assert.equal(result.optionStates['trait:School of Abjuration'].available, false);
  assert.equal(prepare('dnd',['trait:Wizard']).optionStates['trait:School of Abjuration'].available, true);
  const setup=worlds.get('dnd').setup;
  assert.throws(() => prepareWorldCharacter(root,'dnd',{sourceHash:'stale',selection:setup.characterCreation.defaultSelection}), /World source changed/);
});

test('preset editing preserves authoritative source grants without accumulating projected data', () => {
  const setup=worlds.get('larion').setup;
  for (const preset of setup.premadeCharacters) {
    const result=prepareWorldCharacter(root,'larion',{sourceHash:setup.sourceHash,selection:preset.creation,identity:{name:preset.name,background:preset.description}});
    assert.equal(result.validation.valid,true,preset.name+': '+JSON.stringify(result.validation));
    for (const field of ['attributes','resources','skills','abilities','inventory']) assert.deepEqual(result.character[field],preset[field],preset.name+' '+field);
    const repeated=prepareWorldCharacter(root,'larion',{sourceHash:setup.sourceHash,selection:result.character.creation,identity:{name:preset.name,background:'Changed'}});
    assert.deepEqual(repeated.character.inventory,result.character.inventory);
  }
});

test('mode, manual identity, avatar and creation choices survive materialization, normalization and final narrative prompt', () => {
  const {setup}=worlds.get('dnd');
  const character=prepare('dnd',['trait:Human','trait:Wizard']).character;
  const mode=setup.gameModes[0];
  const session=facade.createSessionV2({
    sessionId:'session-preparation',timestamp:'2026-09-19T00:00:00Z',
    worldRef:{id:'dnd',title:'DND',version:'1',hash:setup.sourceHash,sourceLanguage:'en',narrativeLanguage:'en'},
    settings:{uiLanguage:'en',narrativeLanguage:'en',experienceFocus:'balanced',gameIntensity:'standard',worldGameMode:mode},
    player:facade.materializePlayerV2(character).player,
    locationState:{currentLocationId:'location:home',currentAreaId:'area:home',visitedAreaIds:['area:home'],discoveredLocationIds:['location:home'],sessionAreaOverlays:{'area:home':{name:'Home',summary:'A quiet room.',exits:[]}}},
    scene:{areaId:'area:home',actorInstanceIds:[],unresolvedEventIds:[]}
  });
  const reloaded=facade.normalizeSession(JSON.parse(JSON.stringify(facade.snapshot(session))));
  assert.deepEqual(facade.validateSession(reloaded),[]);
  assert.deepEqual(reloaded.settings.worldGameMode,mode);
  assert.deepEqual(reloaded.player.creation,character.creation);
  assert.equal(reloaded.player.background,character.background);
  assert.equal(reloaded.player.portraitUrl,character.portraitUrl);
  assert.equal(reloaded.settings.gameIntensity,'standard');
  const transaction=gm.beginTurnV2(reloaded,{action:'Wait quietly', agencyByAssessment:[[]], actionAssessment:{status:'allowed',consequenceFamily:'narrative-only',normalizedIntent:{action:'free-action',execution:'execute'},targetRefs:[],requiredFacts:[],satisfiedFacts:[],missingFacts:[],authoritativeEvidence:[],allowedOutcomeScope:['describe a non-mutating action'],forbiddenOutcomeClaims:['unsubmitted state changes'],reason:'No state change.'},transactionId:'tx:preparation',now:'2026-09-19T00:01:00Z'},facade,{world:setup,storyStart:{name:'Arrival',locations:[]}});
  const brief=transaction.plan.narrativeBrief;
  assert.deepEqual(brief.worldInstructions.gameMode,mode);
  const envelope=compiler.compileNarratorPromptEnvelope(brief);
  assert.equal(envelope.narrativeGuidance.gameMode.instructions,mode.instructions);
});

test('character preview HTTP endpoint uses source validation and never writes a save', async () => {
  const savesRoot=path.join(root,'preview-saves');
  const bridge=createAiBridge({port:0,worldsRoot:root,savesRoot,envLocalPath:path.join(root,'missing.env'),runtimeRoot:path.join(root,'runtime')});
  await bridge.listen();
  try {
    const address=bridge.server.address();
    const base='http://127.0.0.1:'+address.port;
    const setup=worlds.get('dnd').setup;
    const response=await fetch(base+'/library/worlds/dnd/character-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sourceHash:setup.sourceHash,selection:setup.characterCreation.defaultSelection,identity:{name:'HTTP traveler'}})});
    assert.equal(response.status,200);
    const payload=await response.json();
    assert.equal(payload.validation.valid,true);
    assert.equal(payload.character.name,'HTTP traveler');
    assert.equal(payload.character.attributes.length,6);
    const saves=await fetch(base+'/library/saves').then(response=>response.json());
    assert.equal(saves.saves.length,0);
  } finally { await bridge.close(); }
});
