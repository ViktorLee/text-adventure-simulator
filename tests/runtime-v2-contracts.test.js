const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const contracts = require('../src/runtime/contract-runtime.js');

const root = path.resolve(__dirname, '..');
const schemaDirectory = path.join(root, 'schemas', 'runtime-v2');
const fixtureDirectory = path.join(__dirname, 'fixtures', 'refactor', 'contracts');
const schemaFiles = fs.readdirSync(schemaDirectory).filter(name => name.endsWith('.schema.json'));
const schemas = Object.fromEntries(schemaFiles.map(name => [name, JSON.parse(fs.readFileSync(path.join(schemaDirectory, name), 'utf8'))]));
const registry = JSON.parse(fs.readFileSync(path.join(schemaDirectory, 'contract-stability.json'), 'utf8'));
const migrationSpec = fs.readFileSync(path.join(root, 'docs', 'engineering', '04_SAVE_MIGRATION.md'), 'utf8');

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
