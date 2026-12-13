import { provenanceFile } from './source-layout.mjs';
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compileExternalWorldIR, isMapReference, validateWorldIRArtifacts } from "./external/world-ir-compiler.mjs";
import { createAiTaskRegistry } from "./ai-task-registry.mjs";

export const IMPORTER_VERSION = "1.1.0";
export const PACKAGE_FORMAT_VERSION = 1;

const ENTITY_SECTIONS = {
  itemTypes: ["item-type", "mechanics/item-types"],
  realms: ["realm", "geography/realms"],
  regions: ["region", "geography/regions"],
  locations: ["location", "geography/locations"],
  factions: ["faction", "world/factions"],
  npcs: ["npc", "actors/npcs"],
  npcTypes: ["npc-type", "actors/npc-types"],
  triggers: ["trigger", "automation/triggers"],
  quests: ["quest-template", "narrative/quest-templates"],
  questTriggers: ["quest-trigger", "automation/quest-triggers"],
  arcs: ["arc", "narrative/arcs"],
  narrativeEvents: ["narrative-event", "narrative/events"],
  resourceSettings: ["resource", "mechanics/resources"],
  skills: ["skill", "mechanics/skills"],
  abilities: ["ability", "mechanics/abilities"],
  storyStarts: ["story-start", "narrative/story-starts"],
  gameModes: ["game-mode", "generation/game-modes"],
  encounterElements: ["encounter-element", "generation/encounter-elements"],
  traits: ["trait", "mechanics/traits"],
  traitCategories: ["trait-category", "mechanics/trait-categories"],
  premadeCharacters: ["premade-character", "actors/premade-characters"],
  relationshipStages: ["relationship-stage", "mechanics/relationship-stages"],
  endGame: ["end-rule", "rules/end-game"],
  nameFilterSettings: ["name-filter", "generation/name-filters"],
  authorSeeds: ["author-seed", "generation/author-seeds"],
  characterArchetypes: ["character-archetype", "generation/character-archetypes"],
  locationArchetypes: ["location-archetype", "generation/location-archetypes"],
  regionArchetypes: ["region-archetype", "generation/region-archetypes"],
};

const SINGLETON_SECTIONS = {
  mods: "metadata/external-mods.json",
  skillSettings: "rules/skill-settings.json",
  attributeSettings: "rules/attribute-settings.json",
  combatSettings: "rules/combat-settings.json",
  locationSettings: "rules/location-settings.json",
  itemSettings: "rules/item-settings.json",
  otherSettings: "rules/other-settings.json",
  progressionSettings: "rules/progression-settings.json",
  tipSettings: "rules/tip-settings.json",
  randomNames: "generation/random-names.json",
  death: "rules/death.json",
  imagePromptConfiguration: "generation/image-prompt-configuration.json",
  characterCreationSettings: "generation/character-creation-settings.json",
};

const SPECIAL_SECTIONS = new Set([
  "heroesVersion",
  "worldLore",
  "aiInstructions",
  "storySettings",
  "narratorStyle",
  "characterCreationMusic",
]);

const WINDOWS_RENAME_RETRY_CODES = new Set(["EACCES", "EBUSY", "EPERM"]);

function waitSynchronously(milliseconds) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

export function publishDirectory(source, destination, {
  rename = fs.renameSync,
  copy = fs.cpSync,
  remove = fs.rmSync,
  wait = waitSynchronously,
  retryDelays = [40, 80, 160, 320],
} = {}) {
  let renameError;
  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    try {
      rename(source, destination);
      return { method: "rename", retries: attempt };
    } catch (error) {
      renameError = error;
      if (!WINDOWS_RENAME_RETRY_CODES.has(error?.code) || attempt === retryDelays.length) break;
      wait(retryDelays[attempt]);
    }
  }

  if (!WINDOWS_RENAME_RETRY_CODES.has(renameError?.code)) throw renameError;
  if (fs.existsSync(destination)) throw renameError;

  try {
    copy(source, destination, { recursive: true, errorOnExist: true, force: false });
    remove(source, { recursive: true, force: true });
    return { method: "copy", retries: retryDelays.length };
  } catch (copyError) {
    if (fs.existsSync(destination)) remove(destination, { recursive: true, force: true });
    copyError.cause = renameError;
    throw copyError;
  }
}

export function replacePublishedDirectory(source, destination, {
  publish = publishDirectory,
  rename = fs.renameSync,
  remove = fs.rmSync,
  exists = fs.existsSync,
  backup = `${destination}.replacing-${process.pid}`,
} = {}) {
  if (!exists(destination)) return { ...publish(source, destination), replaced: false };
  if (exists(backup)) throw Object.assign(new Error(`Replacement backup already exists: ${backup}`), { code: "EEXIST", recoveryPath: backup });
  rename(destination, backup);
  try {
    const result = publish(source, destination);
    try {
      remove(backup, { recursive: true, force: true });
      return { ...result, replaced: true };
    } catch (cleanupError) {
      return { ...result, replaced: true, recoveryPath: backup, warning: { code: "replacement-backup-cleanup-failed", message: cleanupError.message } };
    }
  } catch (error) {
    let destinationCleanupError;
    if (exists(destination)) {
      try { remove(destination, { recursive: true, force: true }); }
      catch (cleanupError) { destinationCleanupError = cleanupError; }
    }
    try {
      rename(backup, destination);
    } catch (rollbackError) {
      error.rollbackError = rollbackError;
      error.recoveryPath = backup;
    }
    if (destinationCleanupError) {
      error.destinationCleanupError = destinationCleanupError;
      error.recoveryPath = backup;
    }
    throw error;
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sortForCanonicalJson(value) {
  if (Array.isArray(value)) return value.map(sortForCanonicalJson);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort((left, right) => left.localeCompare(right, "en"))
      .map((key) => [key, sortForCanonicalJson(value[key])]),
  );
}

export function canonicalJson(value) {
  return JSON.stringify(sortForCanonicalJson(value));
}

export function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function canonicalHash(value) {
  return sha256(canonicalJson(value));
}

export function migrateExternalSource(input) {
  if (!isPlainObject(input) || !Number.isInteger(input.heroesVersion) || input.heroesVersion < 1) {
    throw Object.assign(new Error("World source must contain a positive integer heroesVersion"), { code: "SRC-001", compatibilityStatus: "rejected" });
  }
  const source = structuredClone(input);
  return {
    source,
    inputVersion: source.heroesVersion,
    outputVersion: source.heroesVersion,
    migrations: []
  };
}

function toPosix(filePath) {
  return filePath.split(path.sep).join("/");
}

function cleanSlug(value, fallback = "entry") {
  const slug = String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56);
  return slug || fallback;
}

function entityFileName(name, sourceId, extension = "json") {
  return `${cleanSlug(name)}--${sha256(String(sourceId)).slice(0, 10)}.${extension}`;
}

function ensureDirectory(directory) {
  fs.mkdirSync(directory, { recursive: true });
}

function writeText(root, relativePath, content) {
  const target = path.join(root, relativePath);
  ensureDirectory(path.dirname(target));
  fs.writeFileSync(target, content, "utf8");
  return toPosix(relativePath);
}

function writeJson(root, relativePath, value) {
  return writeText(root, relativePath, `${JSON.stringify(value, null, 2)}\n`);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function countEntries(value) {
  if (Array.isArray(value)) return value.length;
  if (isPlainObject(value)) return Object.keys(value).length;
  return value === undefined ? 0 : 1;
}

function assertSafeOutput(outputPath, allowOutside = false) {
  const resolved = path.resolve(outputPath);
  const root = path.resolve(process.cwd());
  if (resolved === path.parse(resolved).root || resolved === root) {
    throw new Error(`Refusing unsafe output path: ${resolved}`);
  }
  const relative = path.relative(root, resolved);
  if (!allowOutside && (relative.startsWith("..") || path.isAbsolute(relative))) {
    throw new Error(`Output must stay inside the repository: ${resolved}`);
  }
  return resolved;
}

function copyDirectory(source, destination) {
  if (!fs.existsSync(source)) return;
  fs.cpSync(source, destination, { recursive: true, force: true });
}

function describeSource(section, sourceId, version = 35) {
  return {
    format: "external",
    version,
    section,
    sourceId: String(sourceId),
  };
}

function descriptorId(kind, sourceId) {
  return `${kind}:${String(sourceId)}`;
}

function buildDescriptors(source) {
  const descriptors = [];
  const traitCategoriesByName = new Map();

  for (const [sourceId, payload] of Object.entries(source.traitCategories ?? {})) {
    const categoryName = String(payload?.name ?? sourceId);
    for (const traitName of Array.isArray(payload?.traits) ? payload.traits : []) {
      const key = String(traitName).toLocaleLowerCase("en");
      const categories = traitCategoriesByName.get(key) ?? [];
      categories.push({
        id: descriptorId("trait-category", sourceId),
        name: categoryName,
      });
      traitCategoriesByName.set(key, categories);
    }
  }

  for (const [section, [kind, directory]] of Object.entries(ENTITY_SECTIONS)) {
    const collection = source[section];
    if (collection === undefined || collection === null) continue;
    const entries = Array.isArray(collection)
      ? collection.map((value, index) => [String(index), value])
      : Object.entries(collection);

    for (const [sourceId, payload] of entries) {
      const objectPayload = isPlainObject(payload) ? payload : { value: payload };
      const name = objectPayload.name ?? objectPayload.title ?? sourceId;
      const descriptor = {
        section,
        sourceVersion: source.heroesVersion,
        sourceId,
        id: descriptorId(kind, sourceId),
        kind,
        directory: `content/${directory}`,
        name: String(name),
        payload: objectPayload,
      };
      if (kind === "trait") {
        descriptor.traitCategories = traitCategoriesByName.get(String(sourceId).toLocaleLowerCase("en"))
          ?? traitCategoriesByName.get(String(name).toLocaleLowerCase("en"))
          ?? [];
      }
      descriptors.push(descriptor);

      if (section === "locations" && isPlainObject(objectPayload.areas)) {
        for (const [areaName, areaPayload] of Object.entries(objectPayload.areas)) {
          const areaSourceId = `${sourceId}::${areaName}`;
          descriptors.push({
            section: "locationAreas",
            sourceVersion: source.heroesVersion,
            sourceId: areaSourceId,
            sourceParentId: sourceId,
            id: descriptorId("area", areaSourceId),
            kind: "area",
            directory: "content/geography/areas",
            name: areaName,
            payload: isPlainObject(areaPayload) ? areaPayload : { value: areaPayload },
          });
        }
      }
    }
  }

  return descriptors;
}

function buildReferenceLookup(descriptors) {
  const lookup = new Map();
  for (const descriptor of descriptors) {
    const keys = new Set([descriptor.sourceId, descriptor.name]);
    if (descriptor.kind === "area") {
      keys.add(descriptor.name);
      keys.add(descriptor.sourceId.split("::").at(-1));
    }
    for (const key of keys) {
      if (!key) continue;
      const list = lookup.get(String(key)) ?? [];
      list.push(descriptor);
      lookup.set(String(key), list);
    }
  }
  return lookup;
}

function collectExactStringReferences(value, lookup, selfId, trail = [], output = []) {
  if (typeof value === "string") {
    const matches = lookup.get(value) ?? [];
    for (const match of matches) {
      if (match.id === selfId) continue;
      output.push({
        targetId: match.id,
        targetKind: match.kind,
        relation: "source-value",
        via: trail.join("."),
      });
    }
    return output;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) =>
      collectExactStringReferences(entry, lookup, selfId, [...trail, String(index)], output),
    );
    return output;
  }
  if (isPlainObject(value)) {
    for (const [key, entry] of Object.entries(value)) {
      collectExactStringReferences(entry, lookup, selfId, [...trail, key], output);
    }
  }
  return output;
}

function collectExternalAssets(value, trail = [], output = new Map()) {
  if (typeof value === "string" && /^https?:\/\//i.test(value)) {
    const entry = output.get(value) ?? {
      id: `external-asset:${sha256(value).slice(0, 16)}`,
      url: value,
      sourcePaths: [],
    };
    entry.sourcePaths.push(trail.join("."));
    output.set(value, entry);
    return output;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => collectExternalAssets(entry, [...trail, String(index)], output));
    return output;
  }
  if (isPlainObject(value)) {
    for (const [key, entry] of Object.entries(value)) {
      collectExternalAssets(entry, [...trail, key], output);
    }
  }
  return output;
}

function uniqueReferences(references) {
  const seen = new Set();
  return references.filter((reference) => {
    const key = `${reference.targetId}|${reference.relation}|${reference.via}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeEntity(descriptor, lookup) {
  const data = structuredClone(descriptor.payload);
  const publicSummary = typeof data.basicInfo === "string"
    ? data.basicInfo
    : typeof data.description === "string"
      ? data.description
      : null;
  const gmSummary = typeof data.hiddenInfo === "string" ? data.hiddenInfo : null;
  const initialVisibility = typeof data.known === "boolean"
    ? data.known ? "known" : "hidden"
    : "unspecified";

  delete data.name;
  delete data.title;
  delete data.basicInfo;
  delete data.description;
  delete data.hiddenInfo;
  delete data.known;

  const references = collectExactStringReferences(descriptor.payload, lookup, descriptor.id);

  if (descriptor.kind === "location" && isPlainObject(data.areas)) {
    data.areaIds = Object.keys(data.areas).map((areaName) =>
      descriptorId("area", `${descriptor.sourceId}::${areaName}`),
    );
    for (const areaId of data.areaIds) {
      references.push({ targetId: areaId, targetKind: "area", relation: "contains", via: "areas" });
    }
    delete data.areas;
  }

  if (descriptor.kind === "area" && descriptor.sourceParentId) {
    const parentId = descriptorId("location", descriptor.sourceParentId);
    data.parentLocationId = parentId;
    references.push({ targetId: parentId, targetKind: "location", relation: "inside", via: "parentLocationId" });
    if (Array.isArray(data.paths)) {
      for (const targetAreaName of data.paths) {
        const targetAreaId = descriptorId("area", `${descriptor.sourceParentId}::${targetAreaName}`);
        references.push({ targetId: targetAreaId, targetKind: "area", relation: "path", via: "paths" });
      }
    }
  }

  if (descriptor.kind === "trait" && descriptor.traitCategories?.length) {
    data.categories = [
      ...new Set([
        ...(Array.isArray(data.categories) ? data.categories : []),
        ...descriptor.traitCategories.map((category) => category.name),
      ]),
    ];
    data.categoryIds = [
      ...new Set([
        ...(Array.isArray(data.categoryIds) ? data.categoryIds : []),
        ...descriptor.traitCategories.map((category) => category.id),
      ]),
    ];
    for (const category of descriptor.traitCategories) {
      references.push({
        targetId: category.id,
        targetKind: "trait-category",
        relation: "belongs-to",
        via: "categoryIds",
      });
    }
  }

  const content = {};
  if (publicSummary !== null) content.publicSummary = publicSummary;
  if (gmSummary !== null) content.gmSummary = gmSummary;

  return {
    $schema: "https://text-adventure-simulator.local/schemas/world-entity-v1.schema.json",
    schemaVersion: 1,
    id: descriptor.id,
    kind: descriptor.kind,
    name: descriptor.name,
    source: describeSource(descriptor.section, descriptor.sourceId, descriptor.sourceVersion),
    visibility: { initial: initialVisibility },
    content,
    data,
    references: uniqueReferences(references).sort((left, right) =>
      `${left.targetId}|${left.via}`.localeCompare(`${right.targetId}|${right.via}`, "en"),
    ),
  };
}

function instructionMarkdown(taskName, value) {
  const lines = [`# ${taskName}`, "", "Imported world instruction. Platform rules and current project constraints take precedence.", ""];
  if (typeof value === "string") {
    lines.push(value);
  } else if (isPlainObject(value)) {
    for (const [key, entry] of Object.entries(value)) {
      lines.push(`## ${key}`, "");
      lines.push(typeof entry === "string" ? entry : `\`\`\`json\n${JSON.stringify(entry, null, 2)}\n\`\`\``);
      lines.push("");
    }
  } else {
    lines.push("```json", JSON.stringify(value, null, 2), "```");
  }
  return lines.join("\n");
}

function buildPackageReadme({ title, id, worldVersion, counts, sourceRevision }) {
  return `# ${title}\n\n` +
    `This directory is a Text Adventure Simulator world package generated from an imported world definition.\n\n` +
    `- World ID: \`${id}\`\n` +
    `- World version: \`${worldVersion}\`\n` +
    `- Source revision: \`${sourceRevision ?? "unknown"}\`\n` +
    `- Normalized entities: ${counts.entities}\n` +
    `- Lore documents: ${counts.loreDocuments}\n` +
    `- AI instruction documents: ${counts.promptDocuments}\n` +
    `- External asset references: ${counts.externalAssets}\n\n` +
    `## Editing\n\n` +
    `Generated base content lives under \`content/\`, \`lore/\`, and \`prompts/\`. Put durable local changes under \`overrides/\` using the same relative path. JSON overrides use JSON Merge Patch semantics; Markdown and other text overrides replace the base file. The importer preserves \`overrides/\` during \`--refresh\`.\n\n` +
    `Source scripts are preserved as declarative source data. They are never executed directly.\n`;
}

function buildOverridesReadme() {
  return `# World overrides\n\n` +
    `Files in this directory survive source refreshes. Mirror a base file's relative path below this directory.\n\n` +
    `- JSON files are applied as RFC 7396 JSON Merge Patches.\n` +
    `- Markdown and other text files replace the corresponding base file.\n` +
    `- New files add local world content.\n`;
}

function listFiles(root, current = root, output = []) {
  if (!fs.existsSync(current)) return output;
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    const absolute = path.join(current, entry.name);
    if (entry.isDirectory()) listFiles(root, absolute, output);
    else output.push(toPosix(path.relative(root, absolute)));
  }
  return output;
}

function buildFileIndex(root) {
  return listFiles(root)
    .filter((relativePath) => relativePath !== "indexes/files.json" && !relativePath.startsWith("overrides/"))
    .sort((left, right) => left.localeCompare(right, "en"))
    .map((relativePath) => {
      const buffer = fs.readFileSync(path.join(root, relativePath));
      return { path: relativePath, bytes: buffer.length, sha256: sha256(buffer) };
    });
}

function sourceType(value) {
  if (Array.isArray(value)) return "array";
  if (value === null) return "null";
  return typeof value;
}

function fallbackCompatibilityFile(section) {
  return `content/compat/${cleanSlug(section)}--${sha256(section).slice(0, 10)}.json`;
}

export function applyMergePatch(target, patch) {
  if (!isPlainObject(patch)) return structuredClone(patch);
  const result = isPlainObject(target) ? structuredClone(target) : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete result[key];
    else result[key] = isPlainObject(value) ? applyMergePatch(result[key], value) : structuredClone(value);
  }
  return result;
}

export function readLayeredWorldFile(worldRoot, relativePath) {
  const basePath = path.join(worldRoot, relativePath);
  const overridePath = path.join(worldRoot, "overrides", relativePath);
  if (!fs.existsSync(basePath) && !fs.existsSync(overridePath)) {
    throw new Error(`World file does not exist: ${relativePath}`);
  }
  if (!fs.existsSync(overridePath)) return fs.readFileSync(basePath, "utf8");
  if (!relativePath.endsWith(".json")) return fs.readFileSync(overridePath, "utf8");
  const base = fs.existsSync(basePath) ? readJson(basePath) : {};
  return `${JSON.stringify(applyMergePatch(base, readJson(overridePath)), null, 2)}\n`;
}

import { coverage } from './external/coverage.mjs';
import { adaptWorld } from './external/definition.mjs';
import { copyLocalLayers, publishWorld } from './world-versions.mjs';

export function convertExternalWorld({
  externalDefinition,
  sourcePath,
  outputPath,
  id,
  title,
  worldVersion = "0.1.0",
  language = "en",
  generatedAt = "1970-01-01T00:00:00Z",
  interpretations = {},
  refresh = false,
  allowOutside = false,
}) {
  if (!sourcePath || !outputPath || !id || !title) {
    throw new Error("sourcePath, outputPath, id, and title are required");
  }

  const sourceFile = path.resolve(sourcePath);
  const outputRoot = assertSafeOutput(outputPath, allowOutside);
  if (!fs.existsSync(sourceFile)) throw new Error(`Source file does not exist: ${sourceFile}`);
  const sourceBytes = fs.readFileSync(sourceFile);
  const decoded = JSON.parse(sourceBytes.toString("utf8"));
  if (decoded?.entities && !decoded.locations) externalDefinition = adaptWorld(decoded);
  const inputSource = externalDefinition?.source || decoded;
  const migration = migrateExternalSource(inputSource);
  const source = migration.source;

  if (fs.existsSync(outputRoot) && !refresh) {
    throw new Error(`Output already exists. Use --refresh to rebuild while preserving overrides: ${outputRoot}`);
  }
  const previous = refresh && fs.existsSync(path.join(outputRoot,'manifest.json'))
    ? readJson(path.join(outputRoot,'manifest.json')) : null;

  const temporaryRoot = `${outputRoot}.importing-${process.pid}`;
  assertSafeOutput(temporaryRoot, allowOutside);
  if (fs.existsSync(temporaryRoot)) fs.rmSync(temporaryRoot, { recursive: true, force: true });
  ensureDirectory(temporaryRoot);

  const sectionReports = [];
  const provenanceSections = [];
  const normalizedSectionRoots = new Map();
  const compatibilitySections = [];

  try {
    if (externalDefinition?.definition) {
      writeJson(temporaryRoot,'provenance/world-definition.json',externalDefinition.definition);
      writeJson(temporaryRoot,'indexes/external-identities.json',externalDefinition.registry);
    }
    if (migration.migrations.length) {
      writeJson(temporaryRoot, "provenance/original-source.json", inputSource);
    }
    Object.entries(source).forEach(([section, value], index) => {
      const relativePath = `provenance/external-v${source.heroesVersion}/sections/${String(index).padStart(2, "0")}-${cleanSlug(section)}.json`;
      writeJson(temporaryRoot, relativePath, value);
      provenanceSections.push({
        order: index,
        section,
        path: relativePath,
        canonicalSha256: canonicalHash(value),
      });
    });

    const descriptors = buildDescriptors(source);
    const lookup = buildReferenceLookup(descriptors);
    const entityCatalog = [];
    const normalizedEntities = [];
    const byKind = {};

    for (const descriptor of descriptors) {
      const normalized = normalizeEntity(descriptor, lookup);
      normalizedEntities.push(normalized);
      const relativePath = `${descriptor.directory}/${entityFileName(descriptor.name, descriptor.sourceId)}`;
      writeJson(temporaryRoot, relativePath, normalized);
      entityCatalog.push({
        id: normalized.id,
        kind: normalized.kind,
        name: normalized.name,
        path: relativePath,
        source: normalized.source,
        references: normalized.references,
      });
      (byKind[normalized.kind] ??= []).push(normalized.id);
      normalizedSectionRoots.set(descriptor.section === "locationAreas" ? "locations" : descriptor.section, descriptor.directory);
    }

    entityCatalog.sort((left, right) => left.id.localeCompare(right.id, "en"));
    for (const ids of Object.values(byKind)) ids.sort((left, right) => left.localeCompare(right, "en"));
    writeJson(temporaryRoot, "indexes/entities.json", entityCatalog);
    writeJson(temporaryRoot, "indexes/by-kind.json", byKind);
    const externalAssets = [...collectExternalAssets(source).values()]
      .map((entry) => ({ ...entry, sourcePaths: [...new Set(entry.sourcePaths)].sort((left, right) => left.localeCompare(right, "en")) }))
      .sort((left, right) => left.id.localeCompare(right.id, "en"));
    writeJson(temporaryRoot, "indexes/external-assets.json", externalAssets);

    const loreIndex = [];
    for (const [sourceId, payload] of Object.entries(source.worldLore ?? {})) {
      const text = typeof payload === "string" ? payload : String(payload?.text ?? "");
      const relativePath = `lore/entries/${entityFileName(sourceId, sourceId, "md")}`;
      writeText(temporaryRoot, relativePath, text);
      loreIndex.push({
        id: descriptorId("lore", sourceId),
        sourceId,
        path: relativePath,
        sha256: sha256(text),
      });
    }
    loreIndex.sort((left, right) => left.id.localeCompare(right.id, "en"));
    writeJson(temporaryRoot, "lore/index.json", loreIndex);

    const promptIndex = [];
    for (const [taskName, value] of Object.entries(source.aiInstructions ?? {})) {
      const markdown = instructionMarkdown(taskName, value);
      const relativePath = `prompts/ai-tasks/${entityFileName(taskName, taskName, "md")}`;
      writeText(temporaryRoot, relativePath, markdown);
      promptIndex.push({ id: descriptorId("ai-task", taskName), taskName, path: relativePath, sha256: sha256(markdown) });
    }

    if (source.narratorStyle !== undefined) {
      const relativePath = writeText(temporaryRoot, "prompts/narrator-style.md", String(source.narratorStyle));
      promptIndex.push({ id: "prompt:narrator-style", taskName: "narrator-style", path: relativePath, sha256: sha256(String(source.narratorStyle)) });
    }
    if (isPlainObject(source.storySettings)) {
      for (const [key, value] of Object.entries(source.storySettings)) {
        const relativePath = writeText(temporaryRoot, `prompts/story/${cleanSlug(key)}.md`, String(value));
        promptIndex.push({ id: descriptorId("story-prompt", key), taskName: key, path: relativePath, sha256: sha256(String(value)) });
      }
    }
    if (source.characterCreationMusic !== undefined) {
      writeText(temporaryRoot, "content/generation/character-creation-music.txt", String(source.characterCreationMusic));
    }
    promptIndex.sort((left, right) => left.id.localeCompare(right.id, "en"));
    writeJson(temporaryRoot, "prompts/index.json", promptIndex);
    const aiTaskRegistry = createAiTaskRegistry(source);
    writeJson(temporaryRoot, "reports/ai-task-registry.json", aiTaskRegistry);

    for (const [section, relativePath] of Object.entries(SINGLETON_SECTIONS)) {
      if (source[section] === undefined) continue;
      writeJson(temporaryRoot, `content/${relativePath}`, {
        schemaVersion: 1,
        id: `settings:${section}`,
        kind: "settings",
        source: describeSource(section, section, source.heroesVersion),
        data: source[section],
      });
      normalizedSectionRoots.set(section, `content/${relativePath}`);
    }

    const handledSections = new Set([
      ...Object.keys(ENTITY_SECTIONS),
      ...Object.keys(SINGLETON_SECTIONS),
      ...SPECIAL_SECTIONS,
    ]);
    for (const [section, value] of Object.entries(source)) {
      if (handledSections.has(section)) continue;
      const relativePath = fallbackCompatibilityFile(section);
      writeJson(temporaryRoot, relativePath, {
        schemaVersion: 1,
        id: `compat:${section}`,
        kind: "external-compatibility-section",
        source: describeSource(section, section, source.heroesVersion),
        data: value,
      });
      normalizedSectionRoots.set(section, relativePath);
      compatibilitySections.push(section);
    }

    for (const [section, value] of Object.entries(source)) {
      let strategy = "source-only";
      let normalizedRoot = null;
      if (ENTITY_SECTIONS[section]) {
        strategy = "entity-collection";
        normalizedRoot = normalizedSectionRoots.get(section) ?? null;
      } else if (SINGLETON_SECTIONS[section]) {
        strategy = "settings-document";
        normalizedRoot = normalizedSectionRoots.get(section) ?? null;
      } else if (section === "worldLore") {
        strategy = "markdown-collection";
        normalizedRoot = "lore/entries";
      } else if (["aiInstructions", "storySettings", "narratorStyle"].includes(section)) {
        strategy = "prompt-markdown";
        normalizedRoot = "prompts";
      } else if (section === "characterCreationMusic") {
        strategy = "text-document";
        normalizedRoot = "content/generation/character-creation-music.txt";
      } else if (section === "heroesVersion") {
        strategy = "manifest-field";
        normalizedRoot = "manifest.json";
      } else if (compatibilitySections.includes(section)) {
        strategy = "compatibility-json";
        normalizedRoot = normalizedSectionRoots.get(section) ?? null;
      }
      sectionReports.push({
        section,
        sourceType: sourceType(value),
        sourceCount: countEntries(value),
        strategy,
        normalizedRoot,
        canonicalSha256: canonicalHash(value),
      });
    }

    const sourceRevision = Array.isArray(source.mods) && source.mods.length === 1 ? source.mods[0]?.version : null;
    const defaultStoryStart = Object.entries(source.storyStarts ?? {}).find(([, value]) => value?.isDefault)?.[0] ?? null;
    const counts = {
      entities: entityCatalog.length,
      areas: byKind.area?.length ?? 0,
      loreDocuments: loreIndex.length,
      promptDocuments: promptIndex.length,
      externalAssets: externalAssets.length,
      sourceSections: Object.keys(source).length,
    };

    const manifest = {
      $schema: "https://text-adventure-simulator.local/schemas/world-package-manifest-v1.schema.json",
      packageFormat: "tas-world",
      packageFormatVersion: PACKAGE_FORMAT_VERSION,
      id,
      title,
      worldVersion,
      language,
      importer: { name: "external-world-importer", version: IMPORTER_VERSION },
      source: {
        format: "external",
        heroesVersion: source.heroesVersion,
        inputHeroesVersion: migration.inputVersion,
        sourceFile: path.basename(sourceFile),
        byteSha256: sha256(sourceBytes),
        inputCanonicalSha256: canonicalHash(inputSource),
        canonicalSha256: canonicalHash(source),
        migrations: migration.migrations,
        mod: Array.isArray(source.mods) ? source.mods : [],
      },
      layers: {
        base: ["content", "lore", "prompts"],
        overrides: "overrides",
        jsonOverrideFormat: "rfc7396",
        textOverrideFormat: "replacement",
      },
      entryPoints: {
        defaultStoryStartId: defaultStoryStart ? descriptorId("story-start", defaultStoryStart) : null,
        storyStartIds: (byKind["story-start"] ?? []),
      },
      catalogs: {
        entities: "indexes/entities.json",
        byKind: "indexes/by-kind.json",
        lore: "lore/index.json",
        prompts: "prompts/index.json",
        externalAssets: "indexes/external-assets.json",
        files: "indexes/files.json",
        aiTaskRegistry: "reports/ai-task-registry.json",
      },
      counts,
      contentPolicy: {
        externalScriptsExecutable: false,
        activeQuestDefinitionsRequireRuntimeValidation: true,
        platformInstructionsOverrideWorldInstructions: true,
      },
    };

    const reassembled = Object.fromEntries(
      provenanceSections
        .sort((left, right) => left.order - right.order)
        .map((entry) => [entry.section, readJson(path.join(temporaryRoot, entry.path))]),
    );
    const losslessReassembly = canonicalHash(reassembled) === canonicalHash(source);
    if (!losslessReassembly) throw new Error("Lossless source reassembly check failed");

    const unaccountedSections = Object.keys(source).filter((section) => !sectionReports.some((entry) => entry.section === section));
    const compilation = compileExternalWorldIR({
      source,
      metadata: { id, title, worldVersion, language },
      normalizedEntities,
      canonicalHash: canonicalHash(source),
      originalHash: migration.migrations.length ? canonicalHash(inputSource) : undefined,
      losslessReassembly,
      unaccountedSections,
      compatibilitySections,
      generatedAt,
      interpretations,
    });
    writeJson(temporaryRoot, "reports/world-ir.json", compilation.worldIR);
    writeJson(temporaryRoot,'reports/external-coverage.json',coverage(source,compilation.worldIR,externalDefinition));
    writeJson(temporaryRoot, "reports/compatibility-report.json", compilation.compatibilityReport);
    manifest.compatibility = {
      status: compilation.compatibilityReport.status,
      worldIr: "reports/world-ir.json",
      report: "reports/compatibility-report.json",
      mountable: validateWorldIRArtifacts(compilation.worldIR, compilation.compatibilityReport).mountable,
    };
    manifest.catalogs.worldIr = "reports/world-ir.json";
    manifest.catalogs.compatibility = "reports/compatibility-report.json";

    writeJson(temporaryRoot, "manifest.json", manifest);
    writeJson(temporaryRoot, `provenance/external-v${source.heroesVersion}/manifest.json`, {
      sourceFile: path.basename(sourceFile),
      byteSha256: sha256(sourceBytes),
      canonicalSha256: canonicalHash(source),
      sections: provenanceSections,
      losslessReassembly,
    });

    const report = {
      schemaVersion: 1,
      importerVersion: IMPORTER_VERSION,
      worldId: id,
      source: manifest.source,
      result: {
        losslessReassembly,
        migrations: migration.migrations,
        sourceSectionCount: Object.keys(source).length,
        accountedSectionCount: sectionReports.length,
        normalizedEntityCount: entityCatalog.length,
        loreDocumentCount: loreIndex.length,
        promptDocumentCount: promptIndex.length,
        externalAssetCount: externalAssets.length,
        compatibilitySections,
        unaccountedSections,
        compatibilityStatus: compilation.compatibilityReport.status,
      },
      sections: sectionReports,
      warnings: [
        "Imported quests are templates and must pass the local quest lifecycle validator before activation.",
        "Imported trigger scripts are retained as data and are never executed directly.",
        "Imported prose remains in its source language until an explicit localization pass is performed.",
        "External image and audio URLs are indexed but are not downloaded into the package.",
      ],
    };
    writeJson(temporaryRoot, "reports/conversion-report.json", report);
    writeText(
      temporaryRoot,
      "reports/conversion-report.md",
      `# ${title} conversion report\n\n` +
        `- Source sections accounted for: ${report.result.accountedSectionCount}/${report.result.sourceSectionCount}\n` +
        `- Lossless structural reassembly: ${losslessReassembly ? "passed" : "failed"}\n` +
        `- Normalized entities: ${entityCatalog.length}\n` +
        `- Lore documents: ${loreIndex.length}\n` +
        `- Prompt documents: ${promptIndex.length}\n` +
        `- External asset references: ${externalAssets.length}\n` +
        `- Compatibility fallback sections: ${compatibilitySections.length}\n` +
        `- Unaccounted sections: ${report.result.unaccountedSections.length}\n` +
        `- Runtime compatibility: ${report.result.compatibilityStatus}\n`,
    );
    writeText(temporaryRoot, "README.md", buildPackageReadme({ title, id, worldVersion, counts, sourceRevision }));
    writeText(temporaryRoot, "overrides/README.md", buildOverridesReadme());

    if (refresh && fs.existsSync(path.join(outputRoot, "overrides"))) {
      copyDirectory(path.join(outputRoot, "overrides"), path.join(temporaryRoot, "overrides"));
    }

    writeJson(temporaryRoot, "indexes/files.json", buildFileIndex(temporaryRoot));

    const verification = validateWorldPackage(temporaryRoot, { allowOutside });
    if (!verification.ok) throw Object.assign(new Error(`Generated world package failed pre-publish verification: ${verification.errors.join("; ")}`), { code: "PACKAGE-VERIFY-FAILED", validation: verification });
    ensureDirectory(path.dirname(outputRoot));
    let publication;
    if (previous?.packageFormat==='tas-world') {
      if (previous.compatibility?.mountable && !manifest.compatibility.mountable) throw Error('Updated world cannot be mounted.');
      copyLocalLayers(outputRoot,temporaryRoot);
      publication={replaced:true,recoveryPath:publishWorld(temporaryRoot,outputRoot,previous)};
    } else publication = replacePublishedDirectory(temporaryRoot, outputRoot);
    return { outputRoot, manifest, report, worldIR: compilation.worldIR, compatibilityReport: compilation.compatibilityReport, publication };
  } catch (error) {
    if (fs.existsSync(temporaryRoot)) fs.rmSync(temporaryRoot, { recursive: true, force: true });
    throw error;
  }
}

export function validateWorldPackage(worldPath, { allowOutside = false } = {}) {
  const root = assertSafeOutput(worldPath, allowOutside);
  const errors = [];
  const warnings = [];
  const manifestPath = path.join(root, "manifest.json");
  if (!fs.existsSync(manifestPath)) return { ok: false, errors: ["manifest.json is missing"] };
  const manifest = readJson(manifestPath);

  if (manifest.source?.migrations?.length) {
    const originalSourcePath = path.join(root, "provenance", "original-source.json");
    if (!fs.existsSync(originalSourcePath)) errors.push("Original world source is missing");
    else if (canonicalHash(readJson(originalSourcePath)) !== manifest.source?.inputCanonicalSha256) {
      errors.push("Original world source hash mismatch");
    }
  }

  const filesIndexPath = path.join(root, manifest.catalogs?.files ?? "indexes/files.json");
  if (!fs.existsSync(filesIndexPath)) errors.push("indexes/files.json is missing");
  else {
    for (const entry of readJson(filesIndexPath)) {
      const target = path.join(root, entry.path);
      if (!fs.existsSync(target)) errors.push(`Indexed file is missing: ${entry.path}`);
      else if (sha256(fs.readFileSync(target)) !== entry.sha256) errors.push(`File hash mismatch: ${entry.path}`);
    }
  }

  const provenancePath = provenanceFile(root, manifest.source);
  if (!fs.existsSync(provenancePath)) errors.push("World provenance manifest is missing");
  else {
    const provenance = readJson(provenancePath);
    const reassembled = {};
    for (const section of [...provenance.sections].sort((left, right) => left.order - right.order)) {
      const target = path.join(root, section.path);
      if (!fs.existsSync(target)) {
        errors.push(`Provenance section is missing: ${section.section}`);
        continue;
      }
      const value = readJson(target);
      if (canonicalHash(value) !== section.canonicalSha256) errors.push(`Provenance hash mismatch: ${section.section}`);
      reassembled[section.section] = value;
    }
    if (canonicalHash(reassembled) !== manifest.source?.canonicalSha256) errors.push("Reassembled world source hash mismatch");
  }

  const entitiesPath = path.join(root, manifest.catalogs?.entities ?? "indexes/entities.json");
  if (!fs.existsSync(entitiesPath)) errors.push("Entity catalog is missing");
  else {
    const entities = readJson(entitiesPath);
    const ids = new Set(entities.map((entry) => entry.id));
    if (ids.size !== entities.length) errors.push("Entity IDs are not unique");
    if (entities.length !== manifest.counts?.entities) errors.push("Entity count does not match manifest");
    for (const entity of entities) {
      if (!fs.existsSync(path.join(root, entity.path))) errors.push(`Entity file is missing: ${entity.path}`);
      for (const reference of entity.references ?? []) {
        if (!ids.has(reference.targetId)) {
          const message = `Broken reference from ${entity.id} to ${reference.targetId}`;
          if (isMapReference(reference)) warnings.push(message);
          else errors.push(message);
        }
      }
    }
  }

  const reportPath = path.join(root, "reports/conversion-report.json");
  if (!fs.existsSync(reportPath)) errors.push("Conversion report is missing");
  else {
    const report = readJson(reportPath);
    if (!report.result?.losslessReassembly) errors.push("Conversion report does not confirm lossless reassembly");
    if (report.result?.unaccountedSections?.length) errors.push("Conversion report contains unaccounted source sections");
  }

  const worldIrPath = path.join(root, manifest.compatibility?.worldIr ?? "reports/world-ir.json");
  const compatibilityPath = path.join(root, manifest.compatibility?.report ?? "reports/compatibility-report.json");
  if (!fs.existsSync(worldIrPath)) errors.push("WorldIR report is missing");
  if (!fs.existsSync(compatibilityPath)) errors.push("Compatibility report is missing");
  if (fs.existsSync(worldIrPath) && fs.existsSync(compatibilityPath)) {
    const artifacts = validateWorldIRArtifacts(readJson(worldIrPath), readJson(compatibilityPath));
    errors.push(...artifacts.errors);
    if (Boolean(manifest.compatibility?.mountable) !== artifacts.mountable) errors.push("Manifest mountable state does not match the compatibility gate");
  }

  return { ok: errors.length === 0, errors, warnings, manifest };
}

export function validatePlayableWorldPackage(worldPath, options = {}) {
  const validation = validateWorldPackage(worldPath, options);
  if (!validation.ok) return { ...validation, mountable: false };
  if (validation.manifest.compatibility?.mountable !== true) return { ...validation, ok: false, mountable: false, errors: [...validation.errors, `World compatibility status is ${validation.manifest.compatibility?.status || "imported"}; unresolved runtime blockers remain.`] };
  return { ...validation, mountable: true };
}

function parseArguments(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    if (["refresh"].includes(key)) values[key] = true;
    else values[key] = argv[++index];
  }
  return values;
}

function printUsage() {
  console.log(`Usage:\n` +
    `  node scripts/import-external-world.mjs import --source <json> --output <dir> --id <id> --title <title> [--world-version <semver>] [--language <code>] [--interpretations <json>] [--generated-at <rfc3339>] [--refresh]\n` +
    `  node scripts/import-external-world.mjs validate --world <dir>`);
}

async function runCli() {
  const [command, ...rest] = process.argv.slice(2);
  const args = parseArguments(rest);
  if (command === "import") {
    const result = convertExternalWorld({
      sourcePath: args.source,
      outputPath: args.output,
      id: args.id,
      title: args.title,
      worldVersion: args["world-version"] ?? "0.1.0",
      language: args.language ?? "en",
      generatedAt: args["generated-at"] ?? "1970-01-01T00:00:00Z",
      interpretations: args.interpretations ? readJson(path.resolve(args.interpretations)) : {},
      refresh: Boolean(args.refresh),
    });
    console.log(JSON.stringify({
      ok: true,
      output: result.outputRoot,
      counts: result.manifest.counts,
      losslessReassembly: result.report.result.losslessReassembly,
      unaccountedSections: result.report.result.unaccountedSections,
      compatibilityStatus: result.compatibilityReport.status,
      mountable: result.manifest.compatibility.mountable,
    }, null, 2));
    return;
  }
  if (command === "validate") {
    const result = validateWorldPackage(args.world);
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
    return;
  }
  printUsage();
  process.exitCode = 1;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) runCli().catch((error) => {
  console.error(error.stack ?? error.message);
  process.exitCode = 1;
});
