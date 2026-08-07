const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const contracts = require('../src/runtime/contract-runtime.js');
const resolver = require('../src/runtime/rule-resolver.js');

const root = path.resolve(__dirname, '..');
const schemaDirectory = path.join(root, 'schemas', 'runtime-v2');
const fixtureDirectory = path.join(__dirname, 'fixtures', 'refactor', 'contracts');
const schemaFiles = fs.readdirSync(schemaDirectory).filter(name => name.endsWith('.schema.json'));
const schemas = Object.fromEntries(schemaFiles.map(name => [name, JSON.parse(fs.readFileSync(path.join(schemaDirectory, name), 'utf8'))]));
const registry = JSON.parse(fs.readFileSync(path.join(schemaDirectory, 'contract-stability.json'), 'utf8'));
const migrationSpec = fs.readFileSync(path.join(root, 'docs', 'archive', 'runtime-v2', 'engineering', '04_SAVE_MIGRATION.md'), 'utf8');

const fixtureFiles = [
  'session-envelope.json',
  'state-op.json',
  'turn-intent.json',
  'turn-resolution.json',
  'turn-commit-result.json'
];

function fixture(name) {
  return JSON.parse(fs.readFileSync(path.join(fixtureDirectory, name), 'utf8'));
}

function errorCodes(validation) {
  return validation.errors.map(entry => entry.code);
}

function fullResolution(overrides = {}) {
  return {
    contractVersion: 2,
    transactionId: 'tx:semantics',
    baseRevision: 0,
    turn: 1,
    intent: {
      contractVersion: 1,
      rawText: 'Look around',
      kind: 'free-action',
      actorId: 'player',
      targetIds: [],
      parameters: {},
      confidence: 1
    },
    ruling: { status: 'allowed', reason: 'The action stays within confirmed facts.' },
    semantics: { execution: 'resolved', handling: 'narrative-only', outcome: 'none' },
    checks: [],
    approvedOps: [],
    narrativeContract: {
      language: 'zh-CN',
      requiredFacts: [],
      forbiddenFacts: [],
      allowedSpeakerInstanceIds: [],
      requiredEvidenceIds: [],
      stopCondition: 'Stop after the direct consequence.'
    },
    settlementPreview: [],
    ...overrides
  };
}

test('stable contract fixtures accept valid values and reject invalid and unknown-property values', () => {
  for (const file of fixtureFiles) {
    const group = fixture(file);
    for (const sample of group.valid) {
      const before = JSON.stringify(sample.value);
      const validation = contracts.validateContract(group.contract, sample.value);
      assert.equal(validation.ok, true, `${file}: ${sample.name}\n${JSON.stringify(validation.errors, null, 2)}`);
      assert.equal(JSON.stringify(sample.value), before, `${file}: ${sample.name} was mutated`);
    }
    for (const sample of group.invalid) {
      const validation = contracts.validateContract(group.contract, sample.value);
      assert.equal(validation.ok, false, `${file}: ${sample.name} should fail`);
      assert.ok(errorCodes(validation).includes(sample.expectedCode), `${file}: ${sample.name} returned ${errorCodes(validation).join(', ')}`);
    }
    const unknown = group.unknownProperty;
    const validation = contracts.validateContract(group.contract, unknown.value);
    assert.equal(validation.ok, false, `${file}: ${unknown.name} should fail`);
    assert.ok(errorCodes(validation).includes(unknown.expectedCode), `${file}: ${unknown.name} returned ${errorCodes(validation).join(', ')}`);
  }
});

test('stable StateOp validation rejects empty identifiers, zero deltas, unknown kinds, and arbitrary fields', () => {
  const baseResource = {
    opId: 'op:1', kind: 'resource.adjust', source: 'rule', reason: 'Adjust.', evidenceRefs: [],
    actorId: 'player', resourceId: 'resource:health', delta: 1
  };
  const mutations = [
    { ...baseResource, opId: '' },
    { ...baseResource, actorId: '' },
    { ...baseResource, resourceId: '' },
    { ...baseResource, kind: 'resource.set' },
    { ...baseResource, patch: { current: 10 } },
    {
      opId: 'op:2', kind: 'inventory.adjust', source: 'rule', reason: 'Adjust.', evidenceRefs: [],
      actorId: 'player', itemTemplateId: '', quantityDelta: -1
    },
    {
      opId: 'op:3', kind: 'inventory.adjust', source: 'rule', reason: 'Adjust.', evidenceRefs: [],
      actorId: 'player', itemTemplateId: 'item:potion', quantityDelta: 0
    }
  ];
  mutations.forEach(value => assert.equal(contracts.validateContract('state-op', value).ok, false));
});

test('TurnCommitResult validates commit, persistence, revision, and error-stage combinations', () => {
  const group = fixture('turn-commit-result.json');
  group.valid.forEach(sample => assert.equal(contracts.validateContract(group.contract, sample.value).ok, true, sample.name));
  const wrongRevision = structuredClone(group.valid[0].value);
  wrongRevision.nextRevision = wrongRevision.baseRevision + 2;
  assert.ok(errorCodes(contracts.validateContract(group.contract, wrongRevision)).includes('commit-revision'));
  const conflictWithSave = structuredClone(group.valid[2].value);
  conflictWithSave.persistence.status = 'saved';
  conflictWithSave.persistence.saveId = 'save:bad';
  assert.ok(errorCodes(contracts.validateContract(group.contract, conflictWithSave)).includes('failed-commit-persistence'));
  const clarification = {
    contractVersion: 2,
    transactionId: 'tx:clarification',
    status: 'clarification',
    baseRevision: 4,
    persistence: { status: 'not-attempted' },
    clarification: { prompt: 'Which target?' }
  };
  assert.equal(contracts.validateContract(group.contract, clarification).ok, true);
  const committedClarification = { ...clarification, nextRevision: 5 };
  assert.ok(errorCodes(contracts.validateContract(group.contract, committedClarification)).includes('clarification-revision'));
});

test('stable schemas use only the explicitly supported keyword subset', () => {
  const targets = [
    schemas['session-v2.schema.json'].$defs.stableCore,
    schemas['state-op.schema.json'].$defs.stableCore,
    schemas['state-op.schema.json'].$defs.resourceAdjust,
    schemas['state-op.schema.json'].$defs.inventoryAdjust,
    schemas['turn-intent.schema.json'],
    schemas['turn-resolution.schema.json'].$defs.stableCore,
    schemas['turn-resolution.schema.json'].$defs.narrativeContract,
    schemas['turn-resolution.schema.json'].$defs.requiredFact,
    schemas['turn-commit-result.schema.json']
  ];
  targets.forEach((schema, index) => {
    const audit = contracts.auditSchemaKeywords(schema);
    assert.equal(audit.ok, true, `stable schema target ${index}: ${JSON.stringify(audit.errors)}`);
  });
  const unsupported = contracts.auditSchemaKeywords({ type: 'string', pattern: '^x$' });
  assert.equal(unsupported.ok, false);
  assert.equal(unsupported.errors[0].code, 'unsupported-keyword');
  const referencedUnsupported = contracts.validateSchema(
    { $ref: 'unsupported.schema.json' },
    'x',
    { schemas: { 'unsupported.schema.json': { $id: 'unsupported.schema.json', type: 'string', pattern: '^x$' } } }
  );
  assert.equal(referencedUnsupported.ok, false);
  assert.ok(errorCodes(referencedUnsupported).includes('unsupported-keyword'));
});

test('date-time format validation is deterministic and rejects unsupported declarations', () => {
  const schema = { type: 'string', format: 'date-time' };
  assert.equal(contracts.auditSchemaKeywords(schema).ok, true);
  for (const value of [
    '2026-07-21T13:14:01Z',
    '2026-07-21t13:14:01z',
    '2026-07-21T13:14:01.123Z',
    '2026-07-21T13:14:01+08:00',
    '2024-02-29T00:00:00Z'
  ]) assert.equal(contracts.validateSchema(schema, value).ok, true, value);
  for (const value of [
    '2026-07-21',
    '2026-07-21T13:14:01',
    '2026-13-21T13:14:01Z',
    '2026-02-29T13:14:01Z',
    '2026-04-31T13:14:01Z',
    '2026-07-21T24:00:00Z',
    '2026-07-21T13:60:00Z',
    '2026-07-21T13:14:01+25:00',
    'ordinary text'
  ]) {
    const validation = contracts.validateSchema(schema, value);
    assert.equal(validation.ok, false, value);
    assert.deepEqual(validation.errors[0], {
      code: 'invalid-date-time', path: '$', keyword: 'format',
      message: 'String must be a valid RFC 3339 date-time.', schemaPath: '#/format'
    });
  }
  assert.ok(errorCodes(contracts.auditSchemaKeywords({ type: 'string', format: 'email' })).includes('unsupported-format'));
  assert.ok(errorCodes(contracts.auditSchemaKeywords({ type: 'string', format: 1 })).includes('invalid-format-declaration'));
});

test('full Session v2 and compatibility schemas validate their date-time fields', () => {
  assert.equal(contracts.auditSchemaKeywords(schemas['session-v2.schema.json']).ok, true);
  assert.equal(contracts.auditSchemaKeywords(schemas['compatibility-report.schema.json']).ok, true);
  const session = {
    format: 'tas-session', formatVersion: 2, sessionId: 'session:test',
    createdAt: '2026-07-21T13:14:01Z', updatedAt: '2026-07-21T13:14:01+08:00', revision: 0, turn: 0,
    worldRef: { id: 'world:test', title: 'Test', version: '1', hash: 'hash', sourceLanguage: 'en', narrativeLanguage: 'zh-CN' },
    settings: { uiLanguage: 'zh-CN', narrativeLanguage: 'zh-CN', experienceFocus: 'balanced', gameIntensity: 'standard', contentRating: 'mature' },
    player: { id: 'player', name: 'Player', hardFacts: [], capabilities: { canMove: null, canSpeak: null, canRespond: null }, traits: [], attributes: [], resources: [], statuses: [], skills: [], abilities: [], inventory: [], equipment: [] },
    actorInstances: [], locationState: { currentLocationId: 'location:a', currentAreaId: 'area:a', visitedAreaIds: [], discoveredAreaIds: [], discoveredLocationIds: [], sessionAreaOverlays: {} },
    scene: { areaId: 'area:a', actorInstanceIds: [], actorInteractionModes: {}, unresolvedEventIds: [] }, quests: [],
    canon: { facts: [], events: [], unresolvedThreads: [], memorySummaries: [] }, narrative: { records: [] },
    transactions: { lastTransactionId: null, appliedOpIds: [], auditRecords: [] }, migration: { fromVersion: null, warnings: [], conflicts: [] }
  };
  assert.equal(contracts.validateSchema(schemas['session-v2.schema.json'], session).ok, true);
  session.updatedAt = '2026-02-29T13:14:01Z';
  const invalidSession = contracts.validateSchema(schemas['session-v2.schema.json'], session);
  assert.equal(invalidSession.ok, false);
  assert.ok(invalidSession.errors.some(entry => entry.code === 'invalid-date-time' && entry.path === '$/updatedAt' && entry.schemaPath === '#/properties/updatedAt/format'));
  const compatibility = {
    contractVersion: 1, worldId: 'world:test', status: 'playable', generatedAt: '2026-07-21T13:14:01Z', sourceHash: 'hash',
    summary: { errors: 0, warnings: 0 }, diagnostics: [], checks: []
  };
  assert.equal(contracts.validateSchema(schemas['compatibility-report.schema.json'], compatibility).ok, true);
});

test('all runtime v2 schemas have IDs, registry versions and resolvable refs and JSON Pointers', () => {
  for (const [name, schema] of Object.entries(schemas)) assert.equal(typeof schema.$id, 'string', `${name} lacks $id`);
  assert.equal(registry.registryVersion, 2);
  assert.equal(registry.entries.length, schemaFiles.length);
  for (const entry of registry.entries) {
    assert.ok(schemas[entry.schema], `${entry.schema} is missing`);
    assert.ok(Number.isInteger(entry.contractVersion) && entry.contractVersion > 0, `${entry.schema} lacks contractVersion metadata`);
    assert.equal(typeof entry.owner, 'string', `${entry.schema} lacks owner`);
    assert.ok(Array.isArray(entry.promotionConditions), `${entry.schema} lacks promotionConditions`);
  }
  const refs = contracts.auditSchemaReferences(schemas);
  assert.equal(refs.ok, true, JSON.stringify(refs.errors, null, 2));
});

test('fixtures validate through their corresponding stable-core schema paths', () => {
  const targets = {
    'session-envelope.json': ['session-v2.schema.json', schemas['session-v2.schema.json'].$defs.stableCore],
    'state-op.json': ['state-op.schema.json', schemas['state-op.schema.json'].$defs.stableCore],
    'turn-intent.json': ['turn-intent.schema.json', schemas['turn-intent.schema.json']],
    'turn-resolution.json': ['turn-resolution.schema.json', schemas['turn-resolution.schema.json'].$defs.stableCore],
    'turn-commit-result.json': ['turn-commit-result.schema.json', schemas['turn-commit-result.schema.json']]
  };
  for (const [file, [schemaName, schema]] of Object.entries(targets)) {
    const document = schemas[schemaName];
    const group = fixture(file);
    for (const sample of group.valid) {
      const validation = contracts.validateSchema(schema, sample.value, { schemas, rootSchema: document, baseId: document.$id });
      assert.equal(validation.ok, true, `${file}: ${sample.name}\n${JSON.stringify(validation.errors, null, 2)}`);
    }
    for (const sample of [...group.invalid, group.unknownProperty]) {
      const validation = contracts.validateSchema(schema, sample.value, { schemas, rootSchema: document, baseId: document.$id });
      assert.equal(validation.ok, false, `${file}: ${sample.name} should fail its stable-core schema path`);
    }
  }
});

test('Playable compatibility reports use one deterministic gate', () => {
  const valid = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'refactor', 'compatibility-report-playable-valid.json'), 'utf8'));
  const blocked = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'refactor', 'compatibility-report-playable-blocked.json'), 'utf8'));
  assert.equal(contracts.computeCompatibilityStatus(valid), 'playable');
  assert.equal(contracts.assertPlayableCompatibilityReport(valid).ok, true);
  assert.equal(contracts.computeCompatibilityStatus(blocked), 'needs-review');
  const validation = contracts.assertPlayableCompatibilityReport(blocked);
  assert.equal(validation.ok, false);
  assert.ok(errorCodes(validation).includes('playable-blocked'));
  assert.ok(errorCodes(validation).includes('status-mismatch'));
  const wrongSummary = structuredClone(valid);
  wrongSummary.summary.errors = 1;
  assert.ok(errorCodes(contracts.assertPlayableCompatibilityReport(wrongSummary)).includes('summary-mismatch'));
  assert.equal(contracts.assertPlayableCompatibilityReport({ status: 'playable' }).ok, false);
});

test('browser global and CommonJS expose identical deterministic validation', () => {
  const source = fs.readFileSync(path.join(root, 'src', 'runtime', 'contract-runtime.js'), 'utf8');
  const browser = {};
  vm.createContext(browser);
  vm.runInContext(source, browser, { filename: 'contract-runtime.js' });
  const samples = fixtureFiles.flatMap(file => {
    const group = fixture(file);
    return [...group.valid, ...group.invalid, group.unknownProperty].map(sample => [group.contract, sample.value]);
  });
  for (const [name, value] of samples) {
    assert.deepEqual(
      JSON.parse(JSON.stringify(browser.TextAdventureContracts.validateContract(name, value))),
      contracts.validateContract(name, value)
    );
  }
});

test('migration specification maps legacy revision to the sole top-level authority', () => {
  assert.match(migrationSpec, /`gm\.revision` \| (?:顶层 )?`session\.revision`/);
  assert.match(migrationSpec, /`session\.revision` 是迁移后的唯一权威 revision/);
  assert.match(migrationSpec, /禁止创建或恢复 `transactions\.revision`/);
  assert.doesNotMatch(migrationSpec, /`gm\.revision` \| `transactions\.revision`/);
});

test('TurnResolution rejects contradictory check, narrative-only, and clarification semantics', () => {
  const check = {
    checkId: 'check:1',
    kind: 'attack',
    actorId: 'player',
    skillId: 'skill:attack',
    difficulty: 12,
    outcome: 'failure'
  };
  const mismatchedCheck = resolver.validateTurnResolution(fullResolution({
    semantics: { execution: 'resolved', handling: 'checked', outcome: 'success' },
    checks: [check]
  }), { normalize: false });
  assert.equal(mismatchedCheck.ok, false);
  assert.ok(errorCodes(mismatchedCheck).includes('turn-resolution-inconsistent'));

  const op = {
    opId: 'op:move',
    kind: 'player.move',
    source: 'rule',
    reason: 'Move.',
    evidenceRefs: [],
    locationId: 'location:b',
    areaId: 'area:b'
  };
  const narrativeWithOp = resolver.validateTurnResolution(fullResolution({
    approvedOps: [op]
  }), { normalize: false });
  assert.equal(narrativeWithOp.ok, false);

  const clarificationWithOp = resolver.validateTurnResolution(fullResolution({
    ruling: { status: 'needs-clarification', reason: 'Choose one target.' },
    semantics: { execution: 'needs-clarification', handling: 'narrative-only', outcome: 'none' },
    approvedOps: [op]
  }), { normalize: false });
  assert.equal(clarificationWithOp.ok, false);
});

test('TurnResolution accepts checked failures as allowed and normalizes legacy semantics', () => {
  const failure = resolver.validateTurnResolution(fullResolution({
    semantics: { execution: 'resolved', handling: 'checked', outcome: 'failure' },
    checks: [{
      checkId: 'check:failure',
      kind: 'attack',
      actorId: 'player',
      skillId: 'skill:attack',
      difficulty: 12,
      outcome: 'failure'
    }]
  }), { normalize: false });
  assert.equal(failure.ok, true, JSON.stringify(failure.errors));

  const legacy = fullResolution();
  delete legacy.semantics;
  const normalized = resolver.validateTurnResolution(legacy);
  assert.equal(normalized.ok, true, JSON.stringify(normalized.errors));
  assert.deepEqual(normalized.resolution.semantics, {
    execution: 'resolved',
    handling: 'narrative-only',
    outcome: 'none'
  });
});
