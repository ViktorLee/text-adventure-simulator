import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const sessions = require('../src/runtime/session-v2.js');
const reducer = require('../src/runtime/state-reducer.js');
const quests = require('../src/runtime/quest-lifecycle.js');
const selectors = require('../src/runtime/ui-selectors.js');
const objects = require('../src/runtime/object-runtime.js');
const items = require('../src/runtime/item-use-context.js');
const resolver = require('../src/runtime/rule-resolver.js');
const timestamp = '2026-11-02T08:00:00Z';
function fixture() {
  return sessions.createSessionV2({
    sessionId: 'session:dm-quests-items', timestamp,
    worldRef: { id: 'world:dm', title: 'DM', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'en' },
    settings: { uiLanguage: 'en', narrativeLanguage: 'en', experienceFocus: 'balanced', gameIntensity: 'standard' },
    player: { id: 'player', name: 'Traveler', inventory: [], resources: [{ id: 'hp', name: 'Health', current: 3, min: 0, max: 20 }] },
    actorInstances: [{ instanceId: 'actor:patron', templateId: 'npc:patron', name: 'Patron', presence: 'present',
      locationId: 'location:hall', areaId: 'area:table', controlledItems: {} }],
    locationState: { currentLocationId: 'location:hall', currentAreaId: 'area:table',
      visitedAreaIds: ['area:table'], discoveredLocationIds: ['location:hall'], sessionAreaOverlays: {} },
    scene: { areaId: 'area:table', actorInstanceIds: ['actor:patron'], actorInteractionModes: { 'actor:patron': 'present' }, unresolvedEventIds: [] },
    quests: [{ id: 'quest:freedom', templateId: 'template:freedom', title: 'The chained city', status: 'active',
      mainObjective: 'Overthrow the tyrant and free the people.', currentStepId: 'step:tyrant',
      steps: [{ id: 'step:tyrant', title: 'Confront the tyrant', status: 'active' },
        { id: 'step:liberate', title: 'Free the people', status: 'locked' },
        { id: 'step:secret', title: 'Discover the patron is a demon', status: 'locked' }],
      rewardApplied: false, data: { questStatement: 'I promised to overthrow the tyrant and free the people.' } }],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] }
  });
}
function apply(session, suffix, fields) {
  const opId = `op:${suffix}`;
  const op = { opId, source: 'rule', reason: 'DM adjudicated an actual world change.', evidenceRefs: ['dm:turn'], ...fields };
  return reducer.applyStateOps(session, [op], { transactionId: `tx:${suffix}`, timestamp });
}
function committed(session, suffix, fields) {
  const result = apply(session, suffix, fields);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  return result.session;
}
const player = { kind: 'player' };
const patron = { kind: 'actor', actorId: 'actor:patron' };
const floor = { kind: 'location', locationId: 'location:hall', areaId: 'area:table' };

test('quest player projections reveal only current step and retain the initial promise', () => {
  const session = fixture();
  for (const projection of [quests.questProjection(session, 'quest:freedom'), selectors.quests(session)[0]]) {
    assert.ok(!JSON.stringify(projection).includes('patron is a demon'));
    assert.ok(!JSON.stringify(projection).includes('step:liberate'));
  }
  assert.equal(quests.questProjection(session, 'quest:freedom').details.steps.length, 1);
  assert.match(quests.questProjection(session, 'quest:freedom').initialDescription, /I promised/);
});
for (const liberate of [true, false]) test(`actual quest outcome: ${liberate ? 'liberation' : 'new tyranny'}`, () => {
  const session = fixture();
  const journalText = liberate ? 'I defeated the tyrant and freed the people as promised.' : 'I defeated the tyrant, then kept the people in chains and took his throne.';
  const planned = quests.planQuestTerminalProgression(session, {
    transactionId: `tx:outcome:${liberate}`, questTemplateId: 'template:freedom', evidenceRefs: ['dm:turn'],
    completedStepIds: liberate ? ['step:tyrant', 'step:liberate'] : ['step:tyrant'],
    skippedStepIds: liberate ? [] : ['step:liberate'],
    outcome: { text: liberate ? 'The city is free.' : 'I rule the city.', sourceRefs: ['dm:turn'] },
    journal: { text: journalText, sourceRefs: ['dm:turn'] }
  });
  assert.equal(planned.ok, true);
  const result = reducer.applyStateOps(session, planned.ops, { transactionId: `tx:outcome:${liberate}`, timestamp });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const quest = result.session.quests[0];
  assert.equal(quest.status, 'completed');
  assert.equal(quest.mainObjective, session.quests[0].mainObjective);
  assert.equal(quest.data.questStatement, session.quests[0].data.questStatement);
  assert.equal(quest.steps[1].status, liberate ? 'completed' : 'skipped');
  assert.equal(quest.steps[2].status, 'locked');
  assert.equal(quests.questProjection(result.session, quest.id).details.journal.text, journalText);
  assert.ok(!JSON.stringify(selectors.quests(result.session)).includes('patron is a demon'));
});

test('zero-step quests gain a revealed current objective while offered quests still await acceptance', () => {
  let session = fixture();
  session.quests[0].steps = [];
  delete session.quests[0].currentStepId;
  session = committed(session, 'objective', { kind: 'quest.update', questId: 'quest:freedom',
    currentObjective: { id: 'step:negotiate', title: 'Speak with the guard captain' } });
  assert.equal(quests.questProjection(session, 'quest:freedom').currentObjective, 'Speak with the guard captain');
  session.quests[0].status = 'offered';
  const plan = quests.planQuestTerminalProgression(session, { transactionId: 'tx:offered', questTemplateId: 'template:freedom', evidenceRefs: ['dm:turn'] });
  assert.equal(plan.code, 'quest-offered-not-accepted');
  assert.deepEqual(plan.ops, []);
});

test('dynamic unique object keeps identity and metadata through drop, pickup, gift, return and save roundtrip', () => {
  let session = fixture();
  const definition = { objectId: 'object:amulet', name: 'Ash amulet', quantity: 1, description: 'A warm black stone.',
    data: { unique: true, use: { reusable: true }, effects: [], provenance: { questId: 'quest:freedom' } } };
  session = committed(session, 'create', { kind: 'object.create', object: definition, owner: patron });
  session = committed(session, 'take', { kind: 'object.transfer', objectId: definition.objectId, from: patron, to: player, quantity: 1 });
  const initial = objects.findObject(session, definition.objectId);
  session = committed(session, 'drop', { kind: 'object.transfer', objectId: definition.objectId, from: player, to: floor, quantity: 1 });
  session = sessions.normalizeSessionV2(JSON.parse(JSON.stringify(session)));
  session = committed(session, 'pickup', { kind: 'object.transfer', objectId: definition.objectId, from: floor, to: player, quantity: 1 });
  session = committed(session, 'gift', { kind: 'object.transfer', objectId: definition.objectId, from: player, to: patron, quantity: 1 });
  session = committed(session, 'return', { kind: 'object.transfer', objectId: definition.objectId, from: patron, to: player, quantity: 1 });
  assert.deepEqual(objects.findObject(session, definition.objectId), initial);
  assert.equal(objects.projectObjects(session).filter(object => object.objectId === definition.objectId).length, 1);
  assert.equal(session.groundItems.length, 0);
  const duplicate = apply(session, 'reward-duplicate', { kind: 'object.create', object: definition, owner: player });
  assert.equal(duplicate.ok, false);
  assert.deepEqual(duplicate.session, session);
});

test('partial fungible transfer conserves quantity with deterministic split identity', () => {
  let session = fixture();
  session = committed(session, 'coins', { kind: 'object.create', object: { objectId: 'object:coins', name: 'Silver coins', quantity: 5 }, owner: player });
  session = committed(session, 'split', { kind: 'object.transfer', objectId: 'object:coins', from: player, to: patron, quantity: 2 });
  const rows = objects.projectObjects(session);
  assert.equal(rows.reduce((sum, row) => sum + row.quantity, 0), 5);
  assert.equal(objects.findObject(session, 'object:coins').quantity, 3);
  const split = rows.find(row => row.owner.kind === 'actor');
  assert.equal(split.objectId, objects.legacyObjectId('split', 'object:coins', 'op:split'));
  assert.equal(split.data.originObjectId, 'object:coins');
});

test('object transfer rejects stale holder and remote living or dead actor atomically', () => {
  let session = fixture();
  session = committed(session, 'remote-object', { kind: 'object.create', object: { objectId: 'object:ring', name: 'Ring', quantity: 1 }, owner: patron });
  const wrongHolder = apply(session, 'wrong-holder', { kind: 'object.transfer', objectId: 'object:ring', from: player, to: floor, quantity: 1 });
  assert.equal(wrongHolder.ok, false);
  assert.deepEqual(wrongHolder.session, session);
  for (const presence of ['present', 'dead']) {
    const remote = structuredClone(session);
    remote.actorInstances[0].presence = presence;
    remote.actorInstances[0].locationId = 'location:far-away';
    remote.scene.actorInstanceIds = [];
    remote.scene.actorInteractionModes = {};
    const result = apply(remote, `remote:${presence}`, { kind: 'object.transfer', objectId: 'object:ring', from: patron, to: player, quantity: 1 });
    assert.equal(result.ok, false);
    assert.deepEqual(result.session, remote);
  }
  session.actorInstances[0].presence = 'dead';
  session.scene.actorInstanceIds = [];
  session.scene.actorInteractionModes = {};
  session = committed(session, 'local-corpse', { kind: 'object.transfer', objectId: 'object:ring', from: patron, to: player, quantity: 1 });
  assert.equal(objects.findObject(session, 'object:ring').owner.kind, 'player');
});

test('shared item context preserves resource potions and identifies reusable tools', () => {
  let session = fixture();
  session.player.inventory = [
    { stackId: 'stack:potion', itemTemplateId: 'item:potion', name: 'Potion', quantity: 2, data: { effects: [{ kind: 'resource', resourceId: 'hp', modifier: 5 }] } },
    { stackId: 'stack:key', itemTemplateId: 'item:key', name: 'Key', quantity: 1, data: { description: 'Fits the gate.', use: { consumeQuantity: 0 } } }
  ];
  const context = items.buildItemUseContext(session);
  assert.equal(context.itemRules['stack:key'].consumeQuantity, 0);
  assert.equal(context.itemRules['stack:key'].requiresDmAdjudication, true);
  const resolution = resolver.resolveTurn(session, 'Use Potion', { ...context, transactionId: 'tx:potion' });
  assert.equal(resolution.ruling.status, 'allowed', JSON.stringify(resolution.diagnostics));
  const result = reducer.applyStateOps(session, resolution.approvedOps, { transactionId: 'tx:potion', timestamp });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.session.player.inventory.find(stack => stack.stackId === 'stack:potion').quantity, 1);
  assert.equal(result.session.player.inventory.find(stack => stack.stackId === 'stack:key').quantity, 1);
  assert.equal(result.session.player.resources[0].current, 8);
  const retry = reducer.applyStateOps(result.session, resolution.approvedOps, { transactionId: 'tx:potion', timestamp });
  assert.equal(retry.ok, true);
  assert.equal(retry.session.player.inventory.find(stack => stack.stackId === 'stack:potion').quantity, 1);
});

test('legacy controlled and soft-prop objects retain stable IDs after adoption and reacquisition', () => {
  let session = fixture();
  session.actorInstances[0].controlledItems.ring = { itemTypeId: 'item:ring', name: 'Old ring', quantity: 1,
    description: 'A copper seal.', data: { effects: [{ skillId: 'notice', modifier: 2 }] } };
  const ringId = objects.legacyObjectId('actor', 'actor:patron', 'ring');
  session = committed(session, 'legacy-take', { kind: 'object.transfer', objectId: ringId, from: patron, to: player, quantity: 1 });
  assert.deepEqual(objects.findObject(session, ringId).data.effects, [{ skillId: 'notice', modifier: 2 }]);
  session.softProps = [{ id: 'prop:key', name: 'Dusty key', locationId: floor.locationId, areaId: floor.areaId,
    provenance: { kind: 'soft-narrative-prop', sourceRecordId: 'record:old', sourceBlockId: 'block:old', sourceTurn: 0 } }];
  const keyId = objects.legacyObjectId('soft-prop', 'prop:key');
  session = committed(session, 'legacy-key', { kind: 'object.transfer', objectId: keyId, from: floor, to: player, quantity: 1 });
  assert.equal(session.softProps[0].acquisitionTransactionId, 'op:legacy-key');
  session = committed(session, 'legacy-key-drop', { kind: 'object.transfer', objectId: keyId, from: player, to: floor, quantity: 1 });
  session = committed(session, 'legacy-key-reacquire', { kind: 'object.transfer', objectId: keyId, from: floor, to: player, quantity: 1 });
  assert.equal(objects.projectObjects(session).filter(object => object.objectId === keyId).length, 1);
});

test('explicit reusable resource tool applies its effect without consuming the held tool', () => {
  const session = fixture();
  session.player.inventory = [{ stackId: 'stack:fountain', itemTemplateId: 'item:cup', name: 'Healing cup', quantity: 1,
    data: { use: { consumeQuantity: 0 }, effects: [{ kind: 'resource', resourceId: 'hp', modifier: 2 }] } }];
  const resolution = resolver.resolveTurn(session, 'Use Healing cup', { ...items.buildItemUseContext(session), transactionId: 'tx:cup' });
  assert.equal(resolution.ruling.status, 'allowed', JSON.stringify(resolution.diagnostics));
  assert.equal(resolution.approvedOps.some(op => op.kind === 'inventory.adjust'), false);
  const result = reducer.applyStateOps(session, resolution.approvedOps, { transactionId: 'tx:cup', timestamp });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.session.player.resources[0].current, 5);
  assert.equal(result.session.player.inventory[0].quantity, 1);
});

test('complete command allows a changed ending and rejects a retry with a rewritten journal', () => {
  const session = fixture();
  const command = { kind: 'complete', questId: 'quest:freedom', commandId: 'command:changed-ending',
    transactionId: 'tx:changed-ending', timestamp, completedStepIds: ['step:tyrant'], skippedStepIds: ['step:liberate'],
    journal: { text: 'I took the throne and kept the people in chains.', sourceRefs: ['dm:turn'] } };
  const result = quests.executeQuestCommand(session, command);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.session.quests[0].steps[1].status, 'skipped');
  const retry = quests.executeQuestCommand(result.session, { ...command,
    journal: { text: 'I freed everyone.', sourceRefs: ['dm:turn'] } });
  assert.equal(retry.ok, false);
  assert.equal(retry.code, 'transaction-id-conflict');
});
