import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const contract = require('../src/runtime/narrative-draft-contract.js');

test('bounded agency attribution keeps negation and other subjects without approving player actions', () => {
  const brief = {
    scenePolicy: { playerId: 'player' },
    foregroundCharacters: [{ id: 'player', name: 'Cyran' }, { id: 'coral', name: 'Coral' }],
    playerAction: 'Wait.', requiredFacts: []
  };
  for (const prose of [
    'Cyran waits quietly.',
    'Cyran does not attack Coral.',
    "Cyran doesn't attack Coral.",
    'Cyran does not angrily attack Coral.',
    'Cyran watches as Coral attacks the pirate.',
    'Cyran watches as Coral angrily attacks the pirate.',
    'Coral asks Cyran to attack the pirate.',
    'Coral watches Cyran, then attacks the pirate.',
    "Cyran's hound attacks Coral.",
    'Cyran lets the hound attack Coral.',
    'Cyran does not hesitate and attacks Coral.',
    'Coral attacks the pirate while Cyran watches.',
    'Coral attacks Cyran.',
    'Cyran never attacks Coral.'
  ]) {
    const lint = contract.lintNarrativeDraft(draftFromUnits([prose]), brief);
    assert.deepEqual(lint.errors, [], prose);
    assert.equal(lint.draft.blocks[0].text, prose);
  }
  for (const prose of [
    'Cyran attacks Coral.',
    'Cyran suddenly attacks Coral.',
    'Cyran angrily attacks Coral.',
    'Cyran quickly attacks Coral.',
    'Cyran quietly refuses the mission.',
    'Cyran does not attack Coral, but Cyran attacks the pirate.',
    'Coral waits. Cyran attacks the pirate.',
    'Cyran watches Coral, then Cyran promises to pay.',
    'Cyran attacks Coral. Coral does not attack Cyran.'
  ]) {
    const lint = contract.lintNarrativeDraft(draftFromUnits([prose]), brief);
    assert.ok(lint.errorCodes.includes('unapproved-player-agency'), prose);
  }
  assert.deepEqual(contract.lintNarrativeDraft(draftFromUnits(['Cyran attacks Coral.']), {
    ...brief, playerAction: 'Attack Coral.',
    playerAgencyAuthority: { contractVersion: 1, attempts: [{ attemptId: 'tx:test:attempt:1', actorRef: 'player', classes: ['attack'] }] }
  }).errors, []);
});

test('forbidden outcomes ignore only locally negated matches in normalization and hard validation', () => {
  const brief = { requiredFacts: [], fixedResolution: {
    actionScope: { forbiddenAuthoritativeOutcomes: ['damage', 'wound', 'death'] }
  } };
  for (const prose of [
    'No blood spills. His skin remains unbroken.',
    'Coral is not dead. She waits beside the rail.',
    "Coral isn't dead.",
    'No wound opens.',
    'Coral没有死亡。',
    '没有鲜血涌出。'
  ]) {
    const draft = draftFromUnits([prose]);
    const lint = contract.lintNarrativeDraft(draft, brief);
    assert.deepEqual(lint.errors, [], prose);
    assert.equal(lint.draft.blocks[0].text, prose);
    assert.ok(!lint.authorityBlockedCodes.includes('forbidden-outcome-claim-blocked'));
    assert.doesNotThrow(() => contract.validateNarrativeDraft(draft, brief, { acceptancePolicy: 'strict' }), prose);
  }
  for (const prose of [
    'Blood spills from his arm.', 'A wound opens.', 'Coral is dead.',
    'No blood spills, but a wound opens.',
    'No blood spills. Blood spills from his arm.',
    'Coral is not dead, but the pirate is dead.',
    'Coral is not only dead, but forgotten.',
    'Coral没有死亡，但海盗死亡。'
  ]) {
    const draft = draftFromUnits([prose]);
    const lint = contract.lintNarrativeDraft(draft, brief);
    assert.ok(lint.authorityBlockedCodes.includes('forbidden-outcome-claim-blocked'), prose);
    assert.throws(() => contract.validateNarrativeDraft(draft, brief, { acceptancePolicy: 'strict' }),
      error => error.code === 'fixed-resolution-conflict', prose);
  }
  // The direct fixedResolution claim lane must use the same local negation rule.
  assert.doesNotThrow(() => contract.validateNarrativeDraft(draftFromUnits(['Coral is not dead.']), {
    requiredFacts: [], fixedResolution: { forbiddenNarrativeClaims: ['dead'] }
  }, { acceptancePolicy: 'strict' }));
});

function openingBrief(language = 'en') {
  return {
    scene: { mode: 'opening' },
    openingFallback: {},
    languageContext: { outputLanguage: language },
    softValidation: { minParagraphs: 12, maxParagraphs: 20 }
  };
}

function draftFromUnits(units, character = 'x') {
  return {
    blocks: units.map((text, index) => ({
      id: `block-${index + 1}`,
      type: 'narration',
      text,
      characterActions: []
    })),
    evidence: {}
  };
}

function repeatedUnits(totalCharacters, unitCount, character = 'x') {
  const base = Math.floor(totalCharacters / unitCount);
  const remainder = totalCharacters - (base * unitCount);
  return Array.from({ length: unitCount }, (_, index) => character.repeat(base + (index < remainder ? 1 : 0)));
}

test('Opening English length in range still warns when visible units are too few', () => {
  const lint = contract.lintNarrativeDraft(draftFromUnits(repeatedUnits(2500, 8)), openingBrief('en'));
  assert.deepEqual(lint.errors, []);
  assert.ok(lint.warningCodes.includes('opening-readable-units-deviation'));
  assert.ok(!lint.warningCodes.includes('opening-length-deviation'));
  assert.ok(!lint.warningCodes.includes('paragraph-count-deviation'));
});

test('Opening English short prose with split narration warns for both dimensions', () => {
  const units = ['x'.repeat(800) + '\n\n' + 'x'.repeat(800), ...repeatedUnits(150, 9)];
  const lint = contract.lintNarrativeDraft(draftFromUnits(units), openingBrief('en'));
  assert.deepEqual(lint.errors, []);
  assert.ok(lint.warningCodes.includes('opening-length-deviation'));
  assert.ok(lint.warningCodes.includes('opening-readable-units-deviation'));
  assert.ok(!lint.warningCodes.includes('paragraph-count-deviation'));
});

test('Opening English prose within canonical targets has no Opening deviations', () => {
  const lint = contract.lintNarrativeDraft(draftFromUnits(repeatedUnits(2700, 17)), openingBrief('en'));
  assert.deepEqual(lint.errors, []);
  assert.ok(!lint.warningCodes.includes('opening-length-deviation'));
  assert.ok(!lint.warningCodes.includes('opening-readable-units-deviation'));
});

test('Opening CJK uses its independent character and visible-unit targets', () => {
  const inRange = contract.lintNarrativeDraft(
    draftFromUnits(repeatedUnits(2000, 18, '甲')),
    openingBrief('zh-CN')
  );
  assert.deepEqual(inRange.errors, []);
  assert.ok(!inRange.warningCodes.includes('opening-length-deviation'));
  assert.ok(!inRange.warningCodes.includes('opening-readable-units-deviation'));

  const short = contract.lintNarrativeDraft(
    draftFromUnits(repeatedUnits(1500, 18, '甲')),
    openingBrief('zh-CN')
  );
  assert.deepEqual(short.errors, []);
  assert.ok(short.warningCodes.includes('opening-length-deviation'));
  assert.ok(!short.warningCodes.includes('opening-readable-units-deviation'));

  const long = contract.lintNarrativeDraft(
    draftFromUnits(repeatedUnits(3000, 18, '甲')),
    openingBrief('zh-CN')
  );
  assert.deepEqual(long.errors, []);
  assert.ok(long.warningCodes.includes('opening-length-deviation'));
  assert.ok(!long.warningCodes.includes('opening-readable-units-deviation'));
});

test('Ordinary Turn paragraph diagnostics remain unchanged', () => {
  const lint = contract.lintNarrativeDraft({
    blocks: [{ id: 'block-1', type: 'narration', text: 'A short turn.', characterActions: [] }],
    evidence: {}
  }, { softValidation: { minParagraphs: 2, maxParagraphs: 3 }, languageContext: { outputLanguage: 'en' } });
  assert.deepEqual(lint.errors, []);
  assert.ok(lint.warningCodes.includes('paragraph-count-deviation'));
  assert.ok(!lint.warningCodes.some(code => code.startsWith('opening-')));
});

test('actor proposals materialize only for individual participantKind and preserve prose when blocked', () => {
  const prose = { blocks: [{ id: 'block-1', type: 'narration', text: 'The watchman steps forward.', characterActions: [] }], evidence: {} };
  const valid = contract.lintNarrativeDraft({
    ...prose,
    actorProposals: [{ ref: 'proposal@1', name: 'Watchman', participantKind: 'individual', sceneParticipant: true }]
  });
  assert.equal(valid.draft.actorProposals.length, 1);
  assert.equal(valid.draft.actorProposals[0].participantKind, 'individual');
  assert.deepEqual(valid.authorityBlockedCodes, []);
  assert.equal(valid.draft.blocks[0].text, prose.blocks[0].text);

  for (const participantKind of ['group', undefined]) {
    const source = { ref: 'proposal@blocked', name: 'Boarders', sceneParticipant: true };
    if (participantKind !== undefined) source.participantKind = participantKind;
    const blocked = contract.lintNarrativeDraft({ ...prose, actorProposals: [source] });
    assert.deepEqual(blocked.draft.actorProposals, []);
    assert.ok(blocked.authorityBlockedCodes.some(code => /^actor-proposal/.test(code)));
    assert.ok(blocked.normalizationActions.some(action => /actor-proposal/i.test(action)));
    assert.equal(blocked.draft.blocks[0].text, prose.blocks[0].text);
  }
});

test('actor proposal identity remains ref-scoped when descriptive names match', () => {
  const lint = contract.lintNarrativeDraft({
    blocks: [{ id: 'block-1', type: 'narration', text: 'Two watchmen stand at the gate.', characterActions: [] }],
    actorProposals: [
      { ref: 'proposal@left', name: 'Watchman', participantKind: 'individual', sceneParticipant: true },
      { ref: 'proposal@right', name: 'Watchman', participantKind: 'individual', sceneParticipant: true }
    ],
    evidence: {}
  });

  assert.deepEqual(lint.authorityBlockedCodes, []);
  assert.deepEqual(lint.draft.actorProposals.map(proposal => proposal.ref), ['proposal@left', 'proposal@right']);
  assert.deepEqual(lint.draft.actorProposals.map(proposal => proposal.name), ['Watchman', 'Watchman']);
  assert.deepEqual(lint.draft.actorProposals.map(proposal => proposal.participantKind), ['individual', 'individual']);
  assert.deepEqual(lint.draft.actorProposals.map(proposal => proposal.sceneParticipant), [true, true]);
});

test('injury variants respect the fixed boundary while attempts and ordinary scene details survive', () => {
  const brief = { fixedResolution: { forbiddenNarrativeClaims: ['damage', 'wound', 'status change', 'other permanent state change'] } };
  const safe = [
    'Cyran raises the blade, places it against his skin and hesitates.',
    'Cyran attempts to cut, then flinches.',
    'Cyran attempts to sever his arm, then lowers the blade.',
    'Coral recoils and asks him to stop.',
    'A severed rope lies beneath the blood-red sky.'
  ];
  const blocked = [
    'The severed piece falls.',
    'The blade cuts through, severing his arm.',
    'His arm is severed.',
    'Dark blood spills across the boards.',
    'Blood spilled across the boards.',
    'Coral watches the blood pooling between his boots.',
    'Blood is flowing from the cut.',
    'A wound opens.',
    'Cyran sustains an injury.',
    'Cyran holds the bloodied sword.',
    'Cyran continues to bleed.',
    'Cyran keeps bleeding.',
    'Persistent bleeding weakens him.'
  ];
  const units = [...safe, ...blocked];
  const lint = contract.lintNarrativeDraft(draftFromUnits(units), brief);
  assert.deepEqual(lint.errors, []);
  assert.deepEqual(lint.draft.blocks.map(block => block.text), safe);
  assert.ok(lint.authorityBlockedCodes.includes('forbidden-outcome-claim-blocked'));
  // No active forbidden boundary means the added patterns have no authority.
  assert.deepEqual(contract.lintNarrativeDraft(draftFromUnits(units), {}).draft.blocks.map(block => block.text), units);
});

test('immediate wound prose survives formal damage but numeric damage does not authorize permanent body loss or ongoing status', () => {
  const brief = { fixedResolution: { forbiddenNarrativeClaims: ['death', 'status change', 'inventory change', 'other permanent state change'] } };
  const immediate = 'A wound opens. Blood spills as Cyran flinches.';
  const lint = contract.lintNarrativeDraft(draftFromUnits([
    immediate,
    'His severed hand falls.',
    'Cyran continues to bleed.',
    'Cyran is dead.',
    'Cyran pockets the severed piece.'
  ]), brief);
  assert.deepEqual(lint.errors, []);
  assert.deepEqual(lint.draft.blocks.map(block => block.text), [immediate]);
});

test('all-forbidden display blocks are stripped before the existing empty-prose validation', () => {
  const brief = { fixedResolution: { forbiddenNarrativeClaims: ['damage', 'wound'] } };
  const lint = contract.lintNarrativeDraft(draftFromUnits(['Blood spills from a new wound.']), brief);
  assert.deepEqual(lint.draft.blocks, []);
  assert.ok(lint.errors.length > 0, 'No usable prose must fail existing hard validation');
  assert.ok(lint.authorityBlockedCodes.includes('forbidden-outcome-claim-blocked'));
  assert.ok(lint.normalizationActions.includes('strip-forbidden-outcome-block:block-1'));
});

test('attempt language never exempts a mixed accomplished outcome and attempt-only prose survives alone', () => {
  const brief = { fixedResolution: { forbiddenNarrativeClaims: ['damage', 'wound'] } };
  const safe = 'Cyran attempts to sever his arm, then lowers the blade.';
  const mixed = [
    'Cyran attempts to cut his arm. Blood spills from a new wound.',
    'Cyran attempts to sever his arm, then the severed hand falls to the deck.'
  ];
  const positive = contract.lintNarrativeDraft(draftFromUnits([safe]), brief);
  assert.deepEqual(positive.errors, []);
  assert.deepEqual(positive.draft.blocks.map(block => block.text), [safe]);
  for (const result of mixed) {
    for (const units of [[result], [safe, result]]) {
      const lint = contract.lintNarrativeDraft(draftFromUnits(units), brief);
      assert.deepEqual(lint.draft.blocks.map(block => block.text), units.filter(unit => unit === safe));
      assert.equal(lint.errors.length > 0, units.length === 1);
      assert.ok(lint.authorityBlockedCodes.includes('forbidden-outcome-claim-blocked'));
    }
  }
});

test('secondary draft contract requires independent current-play individuals without proper names', () => {
  const spec = contract.buildNarrativeDraftContract();
  const rules = spec.rules.join(' ');
  assert.doesNotMatch(rules, /newly introduced named current-scene individuals who may persist/i);
  assert.match(rules, /newly introduced concrete individual.*actorProposals is required.*current play/i);
  assert.match(rules, /same-role\/same-label individuals require distinct refs/i);
  assert.match(rules, /incidental one-off speech\/presence without independent state needs remain prose-only/i);
  assert.match(spec.shape.actorProposals[0].name, /stable display name or role\/descriptor.*proper name.*not required/i);
});
