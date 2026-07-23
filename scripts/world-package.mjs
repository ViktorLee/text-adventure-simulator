import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { readLayeredWorldFile, validateWorldPackage } from "./import-external-world.mjs";

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function clone(value) {
  return structuredClone(value);
}

function loadLegacyAiTaskRegistry(root, promptCatalog) {
  const diagnostics = [
    "Legacy Markdown compatibility snapshot loaded from prompts/index.json; original structured Task content was not reconstructed."
  ];
  const tasks = promptCatalog
    .filter((entry) => entry?.taskName && entry?.path && (
      String(entry.id || "").startsWith("ai-task:")
      || String(entry.path).replaceAll("\\", "/").startsWith("prompts/ai-tasks/")
    ))
    .map((entry) => {
      const sourceRef = String(entry.path).replaceAll("\\", "/");
      const promptPath = path.resolve(root, ...sourceRef.split("/"));
      if (!promptPath.startsWith(`${path.resolve(root)}${path.sep}`)) {
        throw new Error(`Legacy AI Task prompt escapes the world package: ${sourceRef}`);
      }
      const sourceBytes = fs.readFileSync(promptPath);
      const rawContent = sourceBytes.toString("utf8");
      return {
        taskName: String(entry.taskName).trim(),
        rawContent,
        source: "world-package",
        sourceRef,
        sourceHash: crypto.createHash("sha256").update(sourceBytes).digest("hex"),
        taskVersion: "",
        validationStatus: "valid",
        diagnostics: [...diagnostics],
      };
    })
    .filter((task) => task.taskName);
  return { schemaVersion: 1, tasks };
}

export class WorldPackage {
  constructor(worldPath, { validate = false, allowOutside = false } = {}) {
    this.root = path.resolve(worldPath);
    if (validate) {
      const result = validateWorldPackage(this.root, { allowOutside });
      if (!result.ok) throw new Error(`Invalid world package:\n${result.errors.join("\n")}`);
    }
    this.manifest = readJson(path.join(this.root, "manifest.json"));
    this.entityCatalog = readJson(path.join(this.root, this.manifest.catalogs.entities));
    this.entityById = new Map(this.entityCatalog.map((entry) => [entry.id, entry]));
    this.idsByKind = readJson(path.join(this.root, this.manifest.catalogs.byKind));
    this.loreCatalog = readJson(path.join(this.root, this.manifest.catalogs.lore));
    this.loreById = new Map(this.loreCatalog.map((entry) => [entry.id, entry]));
    this.promptCatalog = readJson(path.join(this.root, this.manifest.catalogs.prompts));
    this.promptById = new Map(this.promptCatalog.map((entry) => [entry.id, entry]));
    const aiTaskRegistryPath = this.manifest.catalogs?.aiTaskRegistry || "reports/ai-task-registry.json";
    this.aiTaskRegistry = fs.existsSync(path.join(this.root, aiTaskRegistryPath))
      ? readJson(path.join(this.root, aiTaskRegistryPath))
      : loadLegacyAiTaskRegistry(this.root, this.promptCatalog);
  }

  getEntity(id, { view = "gm" } = {}) {
    const entry = this.entityById.get(id);
    if (!entry) return null;
    const entity = JSON.parse(readLayeredWorldFile(this.root, entry.path));
    if (view === "public") {
      if (entity.visibility?.initial === "hidden") return null;
      const projected = clone(entity);
      if (projected.content) delete projected.content.gmSummary;
      return projected;
    }
    return entity;
  }

  listByKind(kind, { view = "gm" } = {}) {
    return (this.idsByKind[kind] ?? [])
      .map((id) => this.getEntity(id, { view }))
      .filter(Boolean);
  }

  searchEntities(query, { kinds = null, limit = 20, offset = 0, includeTotal = false, view = "gm" } = {}) {
    const normalizedQuery = String(query ?? "").trim().toLocaleLowerCase("en");
    const allowedKinds = kinds ? new Set(kinds) : null;
    const scored = [];

    for (const entry of this.entityCatalog) {
      if (allowedKinds && !allowedKinds.has(entry.kind)) continue;
      const id = entry.id.toLocaleLowerCase("en");
      const name = entry.name.toLocaleLowerCase("en");
      const sourceId = entry.source.sourceId.toLocaleLowerCase("en");
      let score = 0;
      if (!normalizedQuery) score = 1;
      else if (id === normalizedQuery || name === normalizedQuery || sourceId === normalizedQuery) score = 100;
      else if (name.startsWith(normalizedQuery) || sourceId.startsWith(normalizedQuery)) score = 60;
      else if (name.includes(normalizedQuery) || sourceId.includes(normalizedQuery) || id.includes(normalizedQuery)) score = 30;
      if (score) scored.push({ score, entry });
    }

    const ordered = scored
      .sort((left, right) => right.score - left.score || left.entry.name.localeCompare(right.entry.name, "en"));
    const boundedOffset = Math.max(0, Number(offset) || 0);
    const entities = ordered
      .slice(boundedOffset, boundedOffset + limit)
      .map(({ entry }) => this.getEntity(entry.id, { view }))
      .filter(Boolean);
    return includeTotal ? { entities, total: ordered.length } : entities;
  }

  relatedEntityIds(ids, { depth = 1 } = {}) {
    const visited = new Set(ids);
    let frontier = [...ids];
    for (let level = 0; level < depth; level += 1) {
      const next = [];
      for (const id of frontier) {
        const catalogEntry = this.entityById.get(id);
        for (const reference of catalogEntry?.references ?? []) {
          if (visited.has(reference.targetId)) continue;
          visited.add(reference.targetId);
          next.push(reference.targetId);
        }
      }
      frontier = next;
      if (!frontier.length) break;
    }
    return [...visited];
  }

  getLore(id) {
    const entry = this.loreById.get(id);
    if (!entry) return null;
    return {
      ...entry,
      text: readLayeredWorldFile(this.root, entry.path),
    };
  }

  getPrompt(id) {
    const entry = this.promptById.get(id);
    if (!entry) return null;
    return {
      ...entry,
      text: readLayeredWorldFile(this.root, entry.path),
    };
  }

  getAiTaskRegistry() {
    return clone(this.aiTaskRegistry);
  }

  buildGmContext({ entityIds = [], relatedDepth = 1, loreIds = [], promptIds = [] } = {}) {
    const expandedEntityIds = this.relatedEntityIds(entityIds, { depth: relatedDepth });
    return {
      world: {
        id: this.manifest.id,
        title: this.manifest.title,
        worldVersion: this.manifest.worldVersion,
        language: this.manifest.language,
      },
      entities: expandedEntityIds.map((id) => this.getEntity(id)).filter(Boolean),
      lore: loreIds.map((id) => this.getLore(id)).filter(Boolean),
      prompts: promptIds.map((id) => this.getPrompt(id)).filter(Boolean),
    };
  }
}

function parseArguments(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    if (!argv[index].startsWith("--")) continue;
    result[argv[index].slice(2)] = argv[index + 1];
    index += 1;
  }
  return result;
}

function printUsage() {
  console.log(`Usage:\n` +
    `  node scripts/world-package.mjs inspect --world <dir> --query <text> [--kind <kind>] [--limit <number>]\n` +
    `  node scripts/world-package.mjs context --world <dir> --entities <id,id> [--depth <number>] [--lore <id,id>] [--prompts <id,id>]`);
}

function splitList(value) {
  return String(value ?? "").split(",").map((entry) => entry.trim()).filter(Boolean);
}

function runCli() {
  const [command, ...rest] = process.argv.slice(2);
  const args = parseArguments(rest);
  if (!args.world) {
    printUsage();
    process.exitCode = 1;
    return;
  }
  const world = new WorldPackage(args.world);
  if (command === "inspect") {
    const entities = world.searchEntities(args.query ?? "", {
      kinds: args.kind ? [args.kind] : null,
      limit: Number(args.limit ?? 20),
    });
    console.log(JSON.stringify(entities, null, 2));
    return;
  }
  if (command === "context") {
    const context = world.buildGmContext({
      entityIds: splitList(args.entities),
      relatedDepth: Number(args.depth ?? 1),
      loreIds: splitList(args.lore),
      promptIds: splitList(args.prompts),
    });
    console.log(JSON.stringify(context, null, 2));
    return;
  }
  printUsage();
  process.exitCode = 1;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  try {
    runCli();
  } catch (error) {
    console.error(error.stack ?? error.message);
    process.exitCode = 1;
  }
}
