import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const required = [
  'docs/archive/runtime-v2/engineering/00A_RUNTIME_V2_AGENT_ADDENDUM.md',
  'docs/archive/runtime-v2/engineering/00_SPEC_AUTHORITY.md',
  'docs/archive/runtime-v2/engineering/02_TARGET_ARCHITECTURE.md',
  'schemas/runtime-v2/session-v2.schema.json',
  'schemas/runtime-v2/state-op.schema.json',
  'schemas/runtime-v2/turn-resolution.schema.json',
  'schemas/runtime-v2/turn-commit-result.schema.json',
  'schemas/runtime-v2/contract-stability.json',
  'schemas/runtime-v2/world-ir.schema.json',
  'docs/archive/runtime-v2/tasks/README.md'
];
const errors = [];
for (const rel of required) {
  if (!fs.existsSync(path.join(root, rel))) errors.push(`missing ${rel}`);
}

const schemaDir = path.join(root, 'schemas/runtime-v2');
const schemaFiles = fs.existsSync(schemaDir) ? fs.readdirSync(schemaDir).filter(name => name.endsWith('.schema.json')) : [];
const ids = new Map();
for (const name of schemaFiles) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(schemaDir, name), 'utf8'));
    if (!data.$schema || !data.$id || !data.title) errors.push(`${name}: missing $schema/$id/title`);
    if (ids.has(data.$id)) errors.push(`${name}: duplicate $id also in ${ids.get(data.$id)}`);
    ids.set(data.$id, name);
  } catch (error) {
    errors.push(`${name}: invalid JSON: ${error.message}`);
  }
}


const stabilityPath = path.join(root, 'schemas/runtime-v2/contract-stability.json');
if (fs.existsSync(stabilityPath)) {
  try {
    const registry = JSON.parse(fs.readFileSync(stabilityPath, 'utf8'));
    if (!Array.isArray(registry.entries) || registry.entries.length === 0) errors.push('contract-stability.json: missing entries');
  } catch (error) { errors.push(`contract-stability.json: invalid JSON: ${error.message}`); }
}

const fixtureDir = path.join(root, 'tests/fixtures/refactor');
if (fs.existsSync(fixtureDir)) {
  for (const name of fs.readdirSync(fixtureDir).filter(name => name.endsWith('.json'))) {
    try { JSON.parse(fs.readFileSync(path.join(fixtureDir, name), 'utf8')); }
    catch (error) { errors.push(`fixture ${name}: invalid JSON: ${error.message}`); }
  }
}

const managedRoots = [
  'docs/archive/runtime-v2/engineering', 'schemas/runtime-v2', 'docs/archive/runtime-v2/tasks',
  'tests/fixtures/refactor', 'scripts/spec', 'docs/archive/runtime-v2/templates'
];
const forbiddenNames = new Set(['.private', '.env.local', '.git', '.cache', 'saves', 'worlds']);
function walkManaged(dir) {
  for (const ent of fs.readdirSync(dir, {withFileTypes:true})) {
    const full = path.join(dir, ent.name);
    const rel = path.relative(root, full);
    if (forbiddenNames.has(ent.name)) errors.push(`forbidden path inside engineering spec: ${rel}`);
    if (ent.isDirectory()) walkManaged(full);
  }
}
for (const rel of managedRoots) {
  const full = path.join(root, rel);
  if (fs.existsSync(full)) walkManaged(full);
}

if (errors.length) {
  console.error(errors.map(e => `- ${e}`).join('\n'));
  process.exit(1);
}
console.log(`spec package ok: ${schemaFiles.length} schemas, ${required.length} required entries`);
