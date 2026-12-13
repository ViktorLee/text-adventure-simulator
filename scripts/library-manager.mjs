import { sourceName, provenanceFile, importedAsset } from './source-layout.mjs';
import { questTemplates } from './external/world-ir-compiler.mjs';
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";

import { convertExternalWorld, publishDirectory, validateWorldPackage } from "./import-external-world.mjs";
import { WorldPackage } from "./world-package.mjs";
import { pinnedKey, revisionDirectory, publishWorld, copyLocalLayers, assessWorldUpgrade } from "./world-versions.mjs";
import historyRuntime from '../src/runtime/history-runtime.js';
import { normalizeAiTaskRegistry, resolveEffectiveAiTask } from "./ai-task-registry.mjs";
import { assertNarrativeHistoryHead } from "./narrative-archive.mjs";

const require = createRequire(import.meta.url);
const SessionV2 = require("../src/runtime/session-v2.js");
const MigrationRuntime = require("../src/runtime/migration-runtime.js");
const Contracts = require("../src/runtime/contract-runtime.js");
const migrationReportSchema = require("../schemas/runtime-v2/migration-report.schema.json");
const compatibilityReportSchema = require("../schemas/runtime-v2/compatibility-report.schema.json");

const SAVE_FORMAT = "tas-save";
const SAVE_FORMAT_VERSION = 1;
const MAX_IMPORT_CHARACTERS = 48 * 1024 * 1024;
export const PORTRAIT_ASSET_KEY = "player-portrait";
export const MAX_PORTRAIT_BYTES = 8 * 1024 * 1024;
const PORTRAIT_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const WORLD_DETAILS_CACHE_LIMIT = 8;
const WORLD_DETAILS_DISK_CACHE_VERSION = 4;
const worldDetailsCache = new Map();
const worldListCache = new Map();

function worldDirectoryInventorySignature(root) {
  const entries = [];
  for (const container of [root, path.join(root, ".trash")]) {
    if (!fs.existsSync(container)) continue;
    for (const entry of fs.readdirSync(container, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const manifestPath = path.join(container, entry.name, "manifest.json");
      if (!fs.existsSync(manifestPath)) continue;
      const manifest = fs.statSync(manifestPath);
      const reportPath = path.join(container, entry.name, "reports", "conversion-report.json");
      const report = fs.existsSync(reportPath) ? fs.statSync(reportPath) : null;
      entries.push(`${path.relative(root, manifestPath)}:${manifest.mtimeMs}:${manifest.size}:${report?.mtimeMs || 0}:${report?.size || 0}`);
    }
  }
  return entries.sort().join("|");
}

function worldDetailsDiskCachePath(worldsRoot, target) {
  const cacheRoot = path.join(path.dirname(worldsRoot), ".cache", "library-world-details");
  const name = crypto.createHash("sha256").update(path.resolve(target)).digest("hex") + ".json";
  return path.join(cacheRoot, name);
}

function readWorldDetailsDiskCache(cachePath, cacheKey) {
  try {
    const cached = readJson(cachePath);
    return cached.version === WORLD_DETAILS_DISK_CACHE_VERSION && cached.cacheKey === cacheKey && cached.details
      ? cached.details
      : null;
  } catch {
    return null;
  }
}

function writeWorldDetailsDiskCache(cachePath, cacheKey, details) {
  const cacheRoot = path.dirname(cachePath);
  fs.mkdirSync(cacheRoot, { recursive: true });
  const temporary = cachePath + `.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(temporary, JSON.stringify({ version: WORLD_DETAILS_DISK_CACHE_VERSION, cacheKey, details }), "utf8");
    fs.renameSync(temporary, cachePath);
  } finally {
    if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
  }
}

export class LibraryError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = "LibraryError";
    this.statusCode = statusCode;
  }
}

export { resolveEffectiveAiTask };

export class SaveMigrationError extends LibraryError {
  constructor(message, { phase, commitState = "not-committed", recoveryPaths = [] } = {}) {
    super(422, message);
    this.name = "SaveMigrationError";
    this.phase = phase;
    this.commitState = commitState;
    this.recoveryPaths = recoveryPaths;
  }
}

function writeJsonArtifact(filePath, value, operations, suffix) {
  const serialized = `${JSON.stringify(value, null, 2)}\n`;
  const temporaryPath = `${filePath}.${suffix}.artifact-tmp`;
  const rollbackPath = `${filePath}.${suffix}.artifact-rollback`;
  operations.mkdirSync(path.dirname(filePath), { recursive: true });
  const handle = operations.openSync(temporaryPath, "wx");
  try { operations.writeFileSync(handle, serialized, "utf8"); operations.fsyncSync(handle); }
  finally { operations.closeSync(handle); }
  if (operations.readFileSync(temporaryPath, "utf8") !== serialized) throw new Error(`Artifact verification failed for ${path.basename(filePath)}.`);
  let moved = false;
  if (operations.existsSync(filePath)) { operations.renameSync(filePath, rollbackPath); moved = true; }
  try { operations.renameSync(temporaryPath, filePath); }
  catch (error) {
    if (moved) operations.renameSync(rollbackPath, filePath);
    throw error;
  }
  if (moved) {
    try { operations.rmSync(rollbackPath, { force: true }); }
    catch (error) { return { code: "artifact-rollback-cleanup-failed", message: error.message, committed: true, recoveryFile: path.basename(rollbackPath) }; }
  }
  return null;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readCompatibilityReport(directory, manifest) {
  const relativePath = manifest.catalogs?.compatibility || manifest.compatibility?.report;
  if (!relativePath) return null;
  const reportPath = path.join(directory, relativePath);
  return fs.existsSync(reportPath) ? readJson(reportPath) : null;
}

function projectStoryStartAvailability(storyStarts, compatibilityReport) {
  const checks = Array.isArray(compatibilityReport?.checks) ? compatibilityReport.checks : [];
  const diagnostics = Array.isArray(compatibilityReport?.diagnostics) ? compatibilityReport.diagnostics : [];
  const projected = storyStarts.map((storyStart) => {
    const sourceRefs = new Set(Array.isArray(storyStart.sourceRefs) ? storyStart.sourceRefs : []);
    const check = checks.find((entry) => entry.id === `opening:${storyStart.id}`) || null;
    for (const sourceRef of Array.isArray(check?.sourceRefs) ? check.sourceRefs : []) sourceRefs.add(sourceRef);
    const unavailableDiagnostics = diagnostics.filter((entry) => {
      if (!(entry?.severity === "error" || entry?.blocksPlayable === true || entry?.code === "START-002")) return false;
      return (entry.sourceRefs || []).some((sourceRef) => sourceRefs.has(sourceRef));
    });
    const playable = check?.status === "passed";
    const unavailableCodes = playable ? [] : [...new Set(unavailableDiagnostics.map((entry) => entry.code).filter(Boolean))];
    const unavailableReasons = playable ? [] : [...new Set([
      ...unavailableDiagnostics.map((entry) => entry.message).filter(Boolean),
      ...(unavailableDiagnostics.length ? [] : [check?.message || "Opening compatibility has not passed."])
    ])];
    return { id: storyStart.id, playable, unavailableCodes, unavailableReasons };
  });
  return {
    storyStarts: projected,
    summary: {
      total: projected.length,
      playable: projected.filter((entry) => entry.playable).length,
      blocked: projected.filter((entry) => !entry.playable).length,
    },
  };
}

function readStoryStartAvailability(directory, manifest, storyStarts = null) {
  let starts = storyStarts;
  if (!starts) {
    starts = (manifest.entryPoints?.storyStartIds || []).map((id) => ({ id, sourceRefs: [] }));
  }
  return projectStoryStartAvailability(starts, readCompatibilityReport(directory, manifest));
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
    fs.renameSync(temporaryPath, filePath);
  } finally {
    if (fs.existsSync(temporaryPath)) fs.rmSync(temporaryPath, { force: true });
  }
}

function ensureRoot(root) {
  const resolved = path.resolve(root);
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

export function sanitizeLibraryId(value, fallback = "") {
  const normalized = String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  const result = normalized || fallback;
  if (!result || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(result)) {
    throw new LibraryError(400, "ID must contain Latin letters, numbers, or hyphens.");
  }
  return result;
}

function directChild(root, id) {
  const rawId = String(id ?? "");
  if (!rawId || rawId === "." || rawId === ".." || rawId !== path.basename(rawId) || /[\\/\u0000]/.test(rawId)) {
    throw new LibraryError(400, "Invalid library path.");
  }
  const safeId = sanitizeLibraryId(rawId);
  const resolvedRoot = ensureRoot(root);
  const target = path.resolve(resolvedRoot, safeId);
  if (path.dirname(target) !== resolvedRoot) throw new LibraryError(400, "Invalid library path.");
  return { id: safeId, root: resolvedRoot, target };
}

function directDirectoryChild(root, directoryName) {
  const name = String(directoryName ?? "");
  const resolvedRoot = ensureRoot(root);
  if (!name || name === "." || name === ".." || name.startsWith(".") || /[\\/\u0000]/.test(name)) {
    throw new LibraryError(400, "Invalid world directory name.");
  }
  const target = path.resolve(resolvedRoot, name);
  if (path.dirname(target) !== resolvedRoot) throw new LibraryError(400, "Invalid world directory path.");
  return { key: name, root: resolvedRoot, target };
}

function resolveWorldDirectory(worldsRoot, reference) {
  const root = ensureRoot(worldsRoot);
  const revision = revisionDirectory(root,reference);
  if (revision) return { key:reference, target:revision, root };
  const direct = directDirectoryChild(root, reference);
  if (fs.existsSync(path.join(direct.target, "manifest.json"))) return direct;

  const matches = fs.readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .filter((entry) => {
      const manifestPath = path.join(root, entry.name, "manifest.json");
      if (!fs.existsSync(manifestPath)) return false;
      try { return readJson(manifestPath).id === reference; }
      catch { return false; }
    });
  if (matches.length > 1) throw new LibraryError(409, `World ID is duplicated across ${matches.length} folders: ${reference}`);
  if (matches.length === 1) return directDirectoryChild(root, matches[0].name);
  throw new LibraryError(404, `Unknown world: ${reference}`);
}

function summarizeWorldDirectory(directory, directoryName) {
  const manifestPath = path.join(directory, "manifest.json");
  if (!fs.existsSync(manifestPath)) return null;
  try {
    const manifest = readJson(manifestPath);
    const reportPath = path.join(directory, "reports", "conversion-report.json");
    const report = fs.existsSync(reportPath) ? readJson(reportPath) : null;
    const stat = fs.statSync(manifestPath);
    const ready = manifest.packageFormat === "tas-world"
      && report?.result?.losslessReassembly === true
      && !(report?.result?.unaccountedSections?.length);
    const storyStartAvailability = readStoryStartAvailability(directory, manifest);
    return {
      key: directoryName,
      id: manifest.id || directoryName,
      title: manifest.title || directoryName,
      worldVersion: manifest.worldVersion || "—",
      language: manifest.language || "und",
      packageFormatVersion: manifest.packageFormatVersion ?? null,
      sourceFormat: manifest.source?.format || "unknown",
      sourceHash: manifest.source?.canonicalSha256 || manifest.source?.byteSha256 || null,
      counts: manifest.counts || {},
      status: ready ? "ready" : "review",
      compatibilityStatus: manifest.compatibility?.status || "imported",
      mountable: manifest.compatibility?.mountable === true,
      storyStartSummary: storyStartAvailability.summary,
      modifiedAt: stat.mtime.toISOString()
    };
  } catch (error) {
    return {
      key: directoryName,
      id: directoryName,
      title: directoryName,
      worldVersion: "—",
      language: "und",
      counts: {},
      status: "invalid",
      error: error.message,
      modifiedAt: fs.statSync(manifestPath).mtime.toISOString()
    };
  }
}

export function listWorlds(worldsRoot) {
  const root = ensureRoot(worldsRoot);
  const trashRoot = path.join(root, ".trash");
  fs.mkdirSync(trashRoot, { recursive: true });
  const signature = worldDirectoryInventorySignature(root);
  const cached = worldListCache.get(root);
  if (cached?.signature === signature) return structuredClone(cached.value);
  const worlds = fs.readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith("."))
    .map(entry => summarizeWorldDirectory(path.join(root, entry.name), entry.name))
    .filter(Boolean)
    .sort((left, right) => left.title.localeCompare(right.title, "en"));
  const trash = fs.readdirSync(trashRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith("."))
    .map(entry => {
      const summary = summarizeWorldDirectory(path.join(trashRoot, entry.name), entry.name);
      if (!summary) return null;
      return { ...summary, originalKey: entry.name.replace(/--\d+(?:-\d+)?$/, ""), trashed: true };
    })
    .filter(Boolean)
    .sort((left, right) => left.title.localeCompare(right.title, "en"));
  const value = { root, worlds, trash };
  worldListCache.set(root, { signature, value: structuredClone(value) });
  return value;
}

export function worldDependencySummary(worldsRoot, savesRoot, worldReference) {
  const { key, target } = resolveWorldDirectory(worldsRoot, worldReference);
  const manifest = readJson(path.join(target, "manifest.json"));
  const worldIds = new Set([key, manifest.id].filter(Boolean));
  const saves = listSaves(savesRoot, { includeTrash: false }).saves.filter(save => worldIds.has(save.worldId));
  return { worldKey: key, worldId: manifest.id || key, dependentSaveCount: saves.length, activeSaveIds: saves.map(save => save.id) };
}

export function trashWorld(worldsRoot, worldReference, { savesRoot } = {}) {
  if (revisionDirectory(worldsRoot,worldReference)) throw new LibraryError(409, 'World revision belongs to existing saves.');
  const { key, root, target } = resolveWorldDirectory(worldsRoot, worldReference);
  const manifestPath = path.join(target, "manifest.json");
  if (!fs.existsSync(manifestPath)) throw new LibraryError(404, `Unknown world: ${key}`);
  const trashRoot = path.join(root, ".trash");
  fs.mkdirSync(trashRoot, { recursive: true });
  let trashKey = `${key}--${Date.now()}`;
  let destination = path.join(trashRoot, trashKey);
  let suffix = 2;
  while (fs.existsSync(destination)) {
    trashKey = `${key}--${Date.now()}-${suffix}`;
    destination = path.join(trashRoot, trashKey);
    suffix += 1;
  }
  publishDirectory(target, destination);
  return {
    ...summarizeWorldDirectory(destination, trashKey),
    originalKey: key,
    ...(savesRoot ? worldDependencySummaryFromTrash(destination, savesRoot, key) : {}),
    trashed: true
  };
}

function worldDependencySummaryFromTrash(worldDirectory, savesRoot, originalKey) {
  const manifest = readJson(path.join(worldDirectory, "manifest.json"));
  const ids = new Set([originalKey, manifest.id].filter(Boolean));
  const saves = listSaves(savesRoot, { includeTrash: false }).saves.filter(save => ids.has(save.worldId));
  return { dependentSaveCount: saves.length, activeSaveIds: saves.map(save => save.id) };
}

export function restoreWorld(worldsRoot, trashKey) {
  const root = ensureRoot(worldsRoot);
  const trashRoot = path.join(root, ".trash");
  const safeTrashKey = path.basename(String(trashKey || ""));
  if (!safeTrashKey || safeTrashKey !== String(trashKey) || safeTrashKey.startsWith(".") || /[\\/\u0000]/.test(safeTrashKey)) throw new LibraryError(400, "Invalid world trash entry.");
  const source = path.join(trashRoot, safeTrashKey);
  if (!fs.existsSync(path.join(source, "manifest.json"))) throw new LibraryError(404, `Unknown world trash entry: ${safeTrashKey}`);
  const originalKey = safeTrashKey.replace(/--\d+(?:-\d+)?$/, "");
  const destination = path.join(root, originalKey);
  if (fs.existsSync(destination)) throw new LibraryError(409, `Cannot restore ${originalKey}: an installed world already uses that directory.`);
  publishDirectory(source, destination);
  return { ...summarizeWorldDirectory(destination, originalKey), restored: true };
}

function safeExternalImageUrl(value) {
  const url = String(value ?? "").trim();
  return /^https?:\/\//i.test(url) ? url : null;
}

function safeImageFocus(value, fallback = "50% 50%") {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const x = Math.max(0, Math.min(100, Number(value.x ?? value.left)));
    const y = Math.max(0, Math.min(100, Number(value.y ?? value.top)));
    if (Number.isFinite(x) && Number.isFinite(y)) return `${x}% ${y}%`;
  }
  const candidate = String(value ?? "").trim();
  if (!candidate) return fallback;
  if (/^(?:left|center|right)(?:\s+(?:top|center|bottom))?$/i.test(candidate)) return candidate.toLocaleLowerCase("en");
  const match = candidate.match(/^(\d{1,3}(?:\.\d+)?)%\s+(\d{1,3}(?:\.\d+)?)%$/);
  if (!match) return fallback;
  const x = Math.max(0, Math.min(100, Number(match[1])));
  const y = Math.max(0, Math.min(100, Number(match[2])));
  return `${x}% ${y}%`;
}

function entitiesByKind(world, kind) {
  return (world.idsByKind[kind] || [])
    .map((id) => world.getEntity(id))
    .filter(Boolean);
}

function presentRuntimeResourceSettings(world) {
  return Object.fromEntries(entitiesByKind(world, "resource").map((entity) => {
    const key = String(entity.source?.sourceId || entity.id).trim();
    const data = entity.data || {};
    return [key, {
      name: entity.name,
      ...(hasFiniteOwn(data, "initialValue") ? { initialValue: Number(data.initialValue) } : {}),
      ...(hasFiniteOwn(data, "maxValue") ? { maxValue: Number(data.maxValue) } : {}),
      ...(Object.hasOwn(data, "isHealth") ? { isHealth: data.isHealth === true } : {})
    }];
  }).filter(([key]) => key));
}

function presentWorldArtEntity(entity, preferredField = "imageUrl") {
  const data = entity?.data || {};
  const nested = preferredField === "portraitUrl"
    ? null
    : entity?.kind === "region"
      ? data.images?.map
      : data.images?.establishingShot;
  const url = safeExternalImageUrl(data[preferredField] || nested?.imageUrl || nested?.url);
  if (!url) return null;
  const focusField = preferredField === "portraitUrl" ? "portraitFocus" : "imageFocus";
  return {
    id: entity.id,
    kind: entity.kind,
    name: entity.name,
    url,
    focus: safeImageFocus(
      data[focusField]
      ?? data.objectPosition
      ?? nested?.focus
      ?? nested?.imageFocus
      ?? nested?.objectPosition
      ?? nested?.crop?.focus,
      preferredField === "portraitUrl" ? "50% 35%" : "50% 50%",
    ),
  };
}

function presentWorldCoordinateBasis(world) {
  if (!world.manifest.source?.format) return null;
  const heroesVersion = Number(world.manifest.source?.heroesVersion);
  if (!Number.isFinite(heroesVersion)) return null;
  const provenanceManifestPath = provenanceFile(world.root, world.manifest.source);
  if (!fs.existsSync(provenanceManifestPath)) return null;
  const provenanceManifest = readJson(provenanceManifestPath);
  const locationSettingsEntry = (provenanceManifest.sections || [])
    .find((entry) => entry.section === "locationSettings" && entry.path);
  if (!locationSettingsEntry) return null;
  const locationSettingsPath = path.join(world.root, locationSettingsEntry.path);
  if (!fs.existsSync(locationSettingsPath)) return null;
  const regionSize = Number(readJson(locationSettingsPath).regionSize);
  if (!Number.isFinite(regionSize) || regionSize <= 0) return null;
  return {
    regionSize,
    min: -regionSize / 2,
    max: regionSize / 2,
    positiveY: "north",
  };
}

function worldEntityByName(world, kind, name) {
  const normalizedName = String(name ?? "").trim();
  if (!normalizedName) return null;
  const direct = world.getEntity(`${kind}:${normalizedName}`);
  if (direct) return direct;
  return world.searchEntities(normalizedName, { kinds: [kind], limit: 20 })
    .find((entity) => String(entity.name).toLocaleLowerCase("en") === normalizedName.toLocaleLowerCase("en")) || null;
}

function presentRulesEntry(entity, extra = {}) {
  return {
    id: entity?.id || extra.id || "",
    name: entity?.name || extra.name || "",
    description: entity?.content?.publicSummary || "",
    category: entity?.data?.type || entity?.data?.category || "",
    attribute: entity?.data?.attribute || "",
    bonus: Number.isFinite(Number(entity?.data?.bonus)) ? Number(entity.data.bonus) : 0,
    cooldown: Number.isFinite(Number(entity?.data?.cooldown)) ? Number(entity.data.cooldown) : 0,
    slot: entity?.data?.slot || "",
    bonuses: Array.isArray(entity?.data?.bonuses) ? structuredClone(entity.data.bonuses) : [],
    requirements: Array.isArray(entity?.data?.requirements) ? structuredClone(entity.data.requirements) : [],
    ...extra,
  };
}

function readWorldRuleSettings(world, fileName) {
  const filePath = path.join(world.root, "content", "rules", fileName);
  if (!fs.existsSync(filePath)) return {};
  const rule = readJson(filePath);
  return rule?.data && typeof rule.data === "object" ? rule.data : rule;
}

function readWorldRuntimeCharacterStates(world) {
  const compatibilityRoot = path.join(world.root, "content", "compat");
  if (!fs.existsSync(compatibilityRoot)) return new Map();
  const fileName = fs.readdirSync(compatibilityRoot)
    .find((entry) => /^characters--[a-f0-9]+\.json$/i.test(entry));
  if (!fileName) return new Map();
  try {
    const document = readJson(path.join(compatibilityRoot, fileName));
    const collection = document?.data && typeof document.data === "object" ? document.data : document;
    if (!collection || typeof collection !== "object" || Array.isArray(collection)) return new Map();
    const states = new Map();
    for (const [key, state] of Object.entries(collection)) {
      if (!state || typeof state !== "object" || Array.isArray(state)) continue;
      for (const candidate of [key, state.characterName, state.name]) {
        const normalized = String(candidate || "").trim().toLocaleLowerCase("en");
        if (normalized) states.set(normalized, state);
      }
    }
    return states;
  } catch {
    return new Map();
  }
}

function itemQualityValue(data = {}) {
  return data.rarity ?? data.quality ?? data.qualityTier ?? data.rarityTier ?? data.tier ?? data.rank ?? null;
}

function presentItemQualityScale(world) {
  const settings = readWorldRuleSettings(world, "item-settings.json");
  const settingKeys = ["itemQualities", "qualities", "qualityTiers", "itemRarities", "rarities", "rarityTiers"];
  let values = [];
  for (const key of settingKeys) {
    const candidate = settings[key];
    if (Array.isArray(candidate) && candidate.length) {
      values = candidate.map((entry, index) => ({ sourceKey: String(index), entry }));
      break;
    }
    if (candidate && typeof candidate === "object" && Object.keys(candidate).length) {
      values = Object.entries(candidate).map(([sourceKey, entry]) => ({ sourceKey, entry }));
      break;
    }
  }
  if (!values.length) {
    const seen = new Set();
    values = entitiesByKind(world, "item-type")
      .map((entity) => itemQualityValue(entity.data))
      .filter((value) => value !== null && value !== undefined && String(value).trim())
      .filter((value) => {
        const key = String(value).toLocaleLowerCase("en");
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((left, right) => Number.isFinite(Number(left)) && Number.isFinite(Number(right)) ? Number(left) - Number(right) : 0)
      .map((entry, index) => ({ sourceKey: String(index), entry }));
  }
  if (!values.length) values = [{ sourceKey: "common", entry: { id: "common", name: "", value: "common" } }];
  return values.map(({ sourceKey, entry }, index) => {
    const objectEntry = entry && typeof entry === "object" ? entry : {};
    const rawValue = objectEntry.value ?? objectEntry.id ?? objectEntry.key ?? entry ?? sourceKey;
    const sourceName = /^\d+$/.test(sourceKey) ? "" : sourceKey;
    return {
      key: String(objectEntry.id ?? objectEntry.key ?? sourceKey),
      value: rawValue,
      name: String(objectEntry.name ?? objectEntry.label ?? (typeof entry === "string" ? entry : sourceName)),
      color: String(objectEntry.color ?? objectEntry.colour ?? objectEntry.colorHex ?? objectEntry.colourHex ?? objectEntry.hex ?? ""),
      index,
      count: values.length,
    };
  });
}

function presentTraitEffects(trait) {
  if (!trait) return [];
  const groups = [
    [trait.data?.attributes, "attribute", "attribute"],
    [trait.data?.resources, "resource", "resource"],
    [trait.data?.skills, "skill", "skill"],
  ];
  return groups.flatMap(([entries, kind, field]) => (Array.isArray(entries) ? entries : [])
    .map((entry) => {
      const name = String(entry?.[field] ?? entry?.name ?? "").trim();
      const modifier = Number(entry?.modifier);
      if (!name || !Number.isFinite(modifier) || modifier === 0) return null;
      return { kind, name, modifier };
    })
    .filter(Boolean));
}

function hasFiniteOwn(object, key) {
  return Object.hasOwn(object || {}, key) && Number.isFinite(Number(object[key]));
}

function entitySourceRefs(entity) {
  const refs = [...(Array.isArray(entity?.sourceRefs) ? entity.sourceRefs : []), ...(Array.isArray(entity?.data?.sourceRefs) ? entity.data.sourceRefs : [])];
  const source = entity?.source;
  if (source?.format && Number.isFinite(Number(source.version)) && source.section !== undefined && source.sourceId !== undefined) {
    const escape = (value) => String(value).replace(/~/g, "~0").replace(/\//g, "~1");
    refs.push(`${sourceName(source)}-v${source.version}#/${escape(source.section)}/${escape(source.sourceId)}`);
  }
  return [...new Set(refs.filter((value) => typeof value === "string" && value.trim()).map((value) => value.trim()))];
}

function ruleProvenance(entity, grantEntities = [], sourceRefs = []) {
  return {
    entityId: entity?.id || "",
    grantEntityIds: [...new Set(grantEntities.map((entry) => entry?.id).filter(Boolean))],
    sourceRefs: [...new Set([...entitySourceRefs(entity), ...sourceRefs])],
  };
}


function orderedSetupEntities(world, kind, section) {
  const entities = entitiesByKind(world, kind);
  const provenancePath = provenanceFile(world.root, world.manifest.source);
  if (!fs.existsSync(provenancePath)) return entities;
  const record = readJson(provenancePath).sections?.find(entry => entry.section === section);
  if (!record?.path) return entities;
  const sourcePath = path.resolve(world.root, record.path);
  if (!sourcePath.startsWith(path.resolve(world.root) + path.sep) || !fs.existsSync(sourcePath)) return entities;
  // Catalog indexes sort IDs; the retained source section preserves the author's UI order.
  const order = new Map(Object.keys(readJson(sourcePath)).map((key, index) => [key, index]));
  return entities.sort((a, b) => (order.get(String(a.source?.sourceId)) ?? Infinity) - (order.get(String(b.source?.sourceId)) ?? Infinity));
}

function setupTraitReference(world, reference) {
  const value = typeof reference === "object" ? reference?.id || reference?.trait || reference?.name : reference;
  const text = String(value || "").trim();
  const direct = world.getEntity(text.startsWith("trait:") ? text : "trait:" + text);
  return direct?.kind === "trait" ? direct : worldEntityByName(world, "trait", text);
}

function characterCreationSelection(world, traitNames = [], characterData = {}, presetId = null) {
  const settings = readWorldRuleSettings(world, "attribute-settings.json");
  const attributeValues = Object.fromEntries((settings.attributeNames || []).flatMap(name =>
    hasFiniteOwn(settings, "startingAttributeValue") ? [[name, Number(settings.startingAttributeValue)]] : []));
  const entries = Array.isArray(characterData.attributes) ? characterData.attributes
    : Object.entries(characterData.attributes || {}).map(([name, entry]) => typeof entry === "object" ? { name, ...entry } : { name, value: entry });
  for (const raw of entries) {
    const name = Object.keys(attributeValues).find(name => name.toLowerCase() === String(raw.attribute || raw.name || raw.id || "").replace(/^attribute:/, "").toLowerCase());
    if (name && (hasFiniteOwn(raw, "base") || hasFiniteOwn(raw, "value"))) attributeValues[name] = Number(raw.base ?? raw.value);
  }
  return { presetId, selectedTraitIds: [...new Set(traitNames.map(name => setupTraitReference(world, name)?.id).filter(Boolean))], attributeValues };
}

function presentCharacterCreation(world) {
  const settingsPath = path.join(world.root, "content", "generation", "character-creation-settings.json");
  const settingsRecord = fs.existsSync(settingsPath) ? readJson(settingsPath) : {};
  const settings = settingsRecord.data || settingsRecord;
  const traits = entitiesByKind(world, "trait").map(entity => ({
    id: entity.id, name: entity.name, description: String(entity.data?.description || entity.content?.publicSummary || ""),
    effects: presentTraitEffects(entity),
    unlockedBy: (entity.data?.unlockedBy || []).map(ref => setupTraitReference(world, ref)?.id || "unresolved:" + String(ref)),
    excludedBy: (entity.data?.excludedBy || []).map(ref => setupTraitReference(world, ref)?.id || "unresolved:" + String(ref)),
    requirements: structuredClone(entity.data?.requirements || []),
    grants: { skills: structuredClone(entity.data?.skills || []), abilities: structuredClone(entity.data?.abilities || []), items: structuredClone(entity.data?.startingItems || []) }
  }));
  const categories = orderedSetupEntities(world, "trait-category", "traitCategories").map(entity => ({
    id: entity.id, name: entity.name, description: String(entity.data?.description || entity.content?.publicSummary || ""),
    ...(Number.isInteger(entity.data?.maxSelections) ? { maxSelections: entity.data.maxSelections } : {}),
    ...(Number.isInteger(entity.data?.minSelections) ? { minSelections: entity.data.minSelections } : {}),
    traitIds: [...new Set((entity.data?.traits || []).map(ref => setupTraitReference(world, ref)?.id).filter(Boolean))]
  }));
  return { enabled: settings.customizationEnabled !== false, categories, traits,
    attributeSettings: structuredClone(readWorldRuleSettings(world, "attribute-settings.json")),
    defaultSelection: characterCreationSelection(world) };
}

function presentGameModes(world) {
  return orderedSetupEntities(world, "game-mode", "gameModes").map(entity => ({
    id: entity.id, name: entity.name,
    description: String(entity.content?.publicSummary || ""),
    instructions: String(entity.data?.instructions || ""),
    ...(["string", "number"].includes(typeof entity.data?.difficulty) ? { difficulty: entity.data.difficulty } : {})
  }));
}

export function prepareWorldCharacter(worldsRoot, worldId, request = {}) {
  const details = getWorldSetup(worldsRoot, worldId);
  if (request.sourceHash !== details.sourceHash) throw new LibraryError(409, "World source changed; reload this world before editing.");
  const { target } = resolveWorldDirectory(worldsRoot, worldId);
  const world = new WorldPackage(target);
  const creation = details.characterCreation;
  if (!creation.enabled) throw new LibraryError(422, "Character customization is disabled by this world.");
  const supplied = request.selection || {};
  const preset = supplied.presetId ? world.getEntity(String(supplied.presetId)) : null;
  if (supplied.presetId && preset?.kind !== "premade-character") throw new LibraryError(422, "Unknown preset character.");
  const runtimeState = preset ? readWorldRuntimeCharacterStates(world).get(String(preset.name).trim().toLocaleLowerCase("en")) : null;
  const base = preset ? { ...structuredClone(preset.data || {}), ...structuredClone(runtimeState || {}), traits: preset.data?.traits || [] } : {};
  const baseline = characterCreationSelection(world, base.traits || [], base, preset?.id || null);
  const selectedTraitIds = Array.isArray(supplied.selectedTraitIds) ? [...new Set(supplied.selectedTraitIds)] : baseline.selectedTraitIds;
  const attributeValues = { ...baseline.attributeValues, ...(supplied.attributeValues || {}) };
  const selection = { presetId: preset?.id || null, selectedTraitIds, attributeValues };
  const issues = [];
  const add = (message, extra = {}) => issues.push({ message, ...extra });
  const traitMap = new Map(creation.traits.map(trait => [trait.id, trait]));
  const selectable = new Set(creation.categories.flatMap(category => category.traitIds));
  const inherited = new Set(baseline.selectedTraitIds);
  for (const id of selectedTraitIds) if (!traitMap.has(id) || (!selectable.has(id) && !inherited.has(id))) add("Unknown character option: " + id, { field: "traits", traitId: id });
  // Authored presets may intentionally exceed new-character limits; preserve them until edited.
  const unchangedTraits = selectedTraitIds.length === inherited.size && selectedTraitIds.every(id => inherited.has(id));
  const level = presentCharacterRules(world, [], base, preset).progression?.level;
  const optionReasons = (trait, selected) => {
    const reasons = [];
    if (trait.unlockedBy.length && !trait.unlockedBy.some(id => selected.has(id))) reasons.push("Requires one of: " + trait.unlockedBy.map(id => traitMap.get(id)?.name || id).join(", "));
    const exclusions = creation.traits.filter(other => other.id !== trait.id && selected.has(other.id)
      && (trait.excludedBy.includes(other.id) || other.excludedBy.includes(trait.id)));
    if (exclusions.length) reasons.push("Conflicts with: " + exclusions.map(other => other.name).join(", "));
    for (const rule of trait.requirements) {
      if (rule?.type === "characterLevel" && Number.isFinite(Number(rule.amount))) {
        if (!Number.isFinite(level) || level < Number(rule.amount)) reasons.push("Requires character level " + rule.amount);
      } else reasons.push("This option has an unsupported prerequisite.");
    }
    return reasons;
  };
  const selected = new Set(selectedTraitIds);
  if (!unchangedTraits || !preset) for (const id of selectedTraitIds) {
    const trait = traitMap.get(id);
    if (trait) for (const message of optionReasons(trait, selected)) add(message, { field: "traits", traitId: id });
  }
  for (const category of creation.categories) {
    const count = category.traitIds.filter(id => selected.has(id)).length;
    const inheritedCount = category.traitIds.filter(id => inherited.has(id)).length;
    if (Number.isInteger(category.maxSelections) && count > Math.max(category.maxSelections, inheritedCount)) add(category.name + ": choose at most " + category.maxSelections, { field: "traits", categoryId: category.id });
    if (Number.isInteger(category.minSelections) && count < category.minSelections && !(preset && unchangedTraits)) add(category.name + ": choose at least " + category.minSelections, { field: "traits", categoryId: category.id });
  }
  const attrs = creation.attributeSettings;
  const names = attrs.attributeNames || [];
  let spent = 0;
  for (const [name, value] of Object.entries(attributeValues)) {
    if (!names.includes(name) || !Number.isInteger(value)) { add("Invalid attribute: " + name, { field: "attributes" }); continue; }
    const floor = hasFiniteOwn(attrs, "startingAttributeValue") ? Number(attrs.startingAttributeValue) : baseline.attributeValues[name];
    const baseValue = baseline.attributeValues[name];
    if (Number.isFinite(floor) && value < Math.min(floor, baseValue ?? floor)) add(name + ": below starting value", { field: "attributes" });
    if (hasFiniteOwn(attrs, "maxStartingAttribute") && value > Math.max(Number(attrs.maxStartingAttribute), baseValue ?? -Infinity)) add(name + ": exceeds starting maximum", { field: "attributes" });
    if (Number.isFinite(floor)) spent += Math.max(0, value - floor);
  }
  const baselineSpent = Object.values(baseline.attributeValues).reduce((sum, value) => sum + Math.max(0, value - Number(attrs.startingAttributeValue || 0)), 0);
  if (hasFiniteOwn(attrs, "startingAttributePoints") && spent > Math.max(Number(attrs.startingAttributePoints), preset ? baselineSpent : 0)) add("Not enough attribute points.", { field: "attributes" });
  const optionStates = Object.fromEntries(creation.traits.map(trait => {
    const candidate = new Set(selected);
    for (const category of creation.categories.filter(category => category.maxSelections === 1 && category.traitIds.includes(trait.id))) {
      for (const id of category.traitIds) candidate.delete(id);
    }
    candidate.add(trait.id);
    const reasons = optionReasons(trait, candidate);
    return [trait.id, { available: reasons.length === 0, reasons }];
  }));
  // Rebuild from source data on every preview, never from a previous projected character.
  const characterData = { ...base };
  const changedAttributes = Object.entries(attributeValues).filter(([name, value]) => value !== baseline.attributeValues[name]);
  if (changedAttributes.length) {
    const originals = Array.isArray(base.attributes) ? base.attributes
      : Object.entries(base.attributes || {}).map(([name, value]) => typeof value === "object" ? { name, ...value } : { name, value });
    const changedNames = new Set(changedAttributes.map(([name]) => name.toLowerCase()));
    characterData.attributes = [
      ...originals.filter(raw => !changedNames.has(String(raw.attribute || raw.name || raw.id || "").replace(/^attribute:/, "").toLowerCase())),
      ...changedAttributes.map(([name, value]) => ({ name, base: value }))
    ];
  }
  const computed = presentCharacterRules(world, selectedTraitIds.filter(id => traitMap.has(id)), characterData, preset);
  const identity = request.identity || {};
  const character = { ...computed, id: String(identity.id || preset?.id || "player"), ...(preset ? { templateId: preset.id, replacesNpcId: String(preset.data?.replacesNpc || "") } : {}),
    name: String(identity.name ?? preset?.name ?? "").trim(), gender: String(identity.gender ?? base.gender ?? ""),
    pronouns: String(identity.pronouns ?? base.pronouns ?? ""), background: String(identity.background ?? preset?.content?.publicSummary ?? ""),
    goal: String(identity.goal ?? ""), portraitUrl: safeExternalImageUrl(identity.portraitUrl ?? base.portraitUrl) || "",
    portraitFocus: safeImageFocus(identity.portraitFocus ?? base.portraitFocus, "50% 35%"),
    traits: computed.traitEntries.map(entry => entry.name), creation: selection };
  return { character, validation: { valid: issues.length === 0, issues }, optionStates };
}


function presentCharacterRules(world, traitNames, characterData = {}, characterEntity = null) {
  const traitEntries = [], skills = new Map(), abilities = new Map(), items = new Map();
  const attributeSettings = readWorldRuleSettings(world, "attribute-settings.json");
  const progressionSettings = readWorldRuleSettings(world, "progression-settings.json");
  const skillSettings = readWorldRuleSettings(world, "skill-settings.json");
  const version = Number(world.manifest.source?.heroesVersion);
  const settingsRefs = section => Number.isFinite(version) ? [`${sourceName(world.manifest.source)}-v${version}#/${section}/${section}`] : [];
  const characterRefs = entitySourceRefs(characterEntity);
  const characterGrant = characterEntity ? [characterEntity] : [];
  const addRefs = (...groups) => [...new Set(groups.flat().filter((value) => typeof value === "string" && value.trim()))];
  const resolveEntity = (kind, raw, fields = []) => {
    const object = raw && typeof raw === "object" ? raw : {};
    const explicitId = String(object.itemTemplateId ?? object.entityId ?? object.id ?? "").trim();
    if (explicitId) {
      const direct = world.getEntity(explicitId);
      if (direct?.kind === kind) return direct;
    }
    const reference = fields.map(field => object[field]).find(value => value !== undefined && value !== null)
      ?? (typeof raw === "string" || typeof raw === "number" ? raw : "");
    const normalized = String(reference || "").trim();
    if (!normalized) return null;
    const direct = world.getEntity(normalized.startsWith(`${kind}:`) ? normalized : `${kind}:${normalized}`);
    return direct || worldEntityByName(world, kind, normalized.replace(new RegExp(`^${kind}:`), ""));
  };
  const asEntries = value => Array.isArray(value) ? value : value && typeof value === "object"
    ? Object.entries(value).map(([name, entry]) => entry && typeof entry === "object" ? { name, ...entry } : { name, value: entry })
    : [];
  const startingAttributeValue = hasFiniteOwn(attributeSettings, "startingAttributeValue") ? Number(attributeSettings.startingAttributeValue) : null;
  const attributeRef = settingsRefs("attributeSettings");
  const attributes = new Map((Array.isArray(attributeSettings.attributeNames) ? attributeSettings.attributeNames : []).map(rawName => {
    const name = String(rawName || "").trim();
    const entry = { id: `attribute:${name}`, name, ...(startingAttributeValue === null ? {} : { base: startingAttributeValue, value: startingAttributeValue }), modifier: 0, sourceRefs: attributeRef };
    entry.provenance = { entityId: "settings:attributeSettings", grantEntityIds: [], sourceRefs: entry.sourceRefs };
    return [name.toLocaleLowerCase("en"), entry];
  }));
  const resources = new Map(entitiesByKind(world, "resource").map(entity => {
    const initial = hasFiniteOwn(entity.data, "initialValue") ? Number(entity.data.initialValue) : null;
    const maximum = hasFiniteOwn(entity.data, "maxValue") ? Number(entity.data.maxValue) : null;
    const entry = {
      id: entity.id, name: entity.name, description: entity.content?.publicSummary || "", modifier: 0,
      ...(initial === null ? {} : { baseCurrent: initial, current: initial }),
      ...(maximum === null ? {} : { baseMax: maximum, max: maximum }),
      ...(hasFiniteOwn(entity.data, "minValue") ? { min: Number(entity.data.minValue) } : {}),
      ...(Object.hasOwn(entity.data || {}, "color") ? { color: entity.data.color } : {}),
      ...(entity.data?.isHealth === true ? { resourceRole: "health" } : {}),
      sourceRefs: entitySourceRefs(entity), provenance: ruleProvenance(entity)
    };
    return [entity.name.toLocaleLowerCase("en"), entry];
  }));
  const traitCategoriesByName = new Map();
  for (const category of entitiesByKind(world, "trait-category")) for (const rawName of Array.isArray(category.data?.traits) ? category.data.traits : []) {
    const key = String(rawName).toLocaleLowerCase("en"), categories = traitCategoriesByName.get(key) || [];
    if (!categories.includes(category.name)) categories.push(category.name);
    traitCategoriesByName.set(key, categories);
  }

  function addGrant(entry, entity, grantEntity) {
    entry.sourceRefs = addRefs(entry.sourceRefs, entitySourceRefs(entity), entitySourceRefs(grantEntity), characterRefs);
    const grants = addRefs(entry.provenance?.grantEntityIds, grantEntity?.id ? [grantEntity.id] : [], characterEntity?.id ? [characterEntity.id] : []);
    entry.provenance = { entityId: entity.id, grantEntityIds: grants, sourceRefs: entry.sourceRefs };
  }
  const explicitSkillFields = new Map();
  const skillStartingLevel = hasFiniteOwn(skillSettings, "startingSkillLevel") ? Number(skillSettings.startingSkillLevel) : 1;
  const skillStartingXp = hasFiniteOwn(skillSettings, "startingSkillXp") ? Number(skillSettings.startingSkillXp) : 0;
  const skillNextLevelXpForLevel = (level) => {
    if (!hasFiniteOwn(skillSettings, "startingXPToLevelUpSkill")) return null;
    const starting = Number(skillSettings.startingXPToLevelUpSkill);
    const additional = hasFiniteOwn(skillSettings, "additionalXPRequiredPerSkillLevel")
      ? Number(skillSettings.additionalXPRequiredPerSkillLevel)
      : 0;
    const normalizedLevel = Number.isFinite(Number(level)) ? Math.max(1, Number(level)) : 1;
    return Math.max(0, Math.round(starting + Math.max(0, normalizedLevel - 1) * additional));
  };
  function grantSkill(raw, grantEntity) {
    const entity = resolveEntity("skill", raw, ["skill", "name"]);
    if (!entity) return;
    const key = entity.id, entry = skills.get(key) || {
      id: entity.id,
      name: entity.name,
      description: entity.content?.publicSummary || "",
      ...(Object.hasOwn(entity.data || {}, "type") ? { category: entity.data.type } : {}),
      ...(Object.hasOwn(entity.data || {}, "attribute") ? { attribute: entity.data.attribute } : {}),
      modifier: 0,
      ...(Object.keys(skillSettings).length ? { level: skillStartingLevel, xp: skillStartingXp, ...(skillNextLevelXpForLevel(skillStartingLevel) === null ? {} : { nextLevelXp: skillNextLevelXpForLevel(skillStartingLevel) }) } : {}),
      sourceRefs: [],
      provenance: {}
    };
    if (raw && typeof raw === "object" && hasFiniteOwn(raw, "modifier")) entry.modifier += Number(raw.modifier);
    const explicit = explicitSkillFields.get(key) || {};
    if (raw && typeof raw === "object" && hasFiniteOwn(raw, "level")) {
      entry.level = Number(raw.level);
      explicit.level = true;
    }
    if (raw && typeof raw === "object" && hasFiniteOwn(raw, "xp")) {
      entry.xp = Number(raw.xp);
      explicit.xp = true;
    }
    const rawNextLevelXp = raw && typeof raw === "object"
      ? (hasFiniteOwn(raw, "nextLevelXp") ? raw.nextLevelXp : raw.xpToNextLevel)
      : undefined;
    if (rawNextLevelXp !== undefined && Number.isFinite(Number(rawNextLevelXp))) {
      entry.nextLevelXp = Number(rawNextLevelXp);
      explicit.nextLevelXp = true;
    }
    explicitSkillFields.set(key, explicit);
    if (Object.hasOwn(entity.data || {}, "effects")) entry.effects = structuredClone(entity.data.effects);
    addGrant(entry, entity, grantEntity); skills.set(key, entry);
  }
  function grantAbility(raw, grantEntity) {
    const entity = resolveEntity("ability", raw, ["ability", "name"]);
    if (!entity) return;
    const key = entity.id, entry = abilities.get(key) || { id: entity.id, name: entity.name, description: entity.content?.publicSummary || "", sourceRefs: [], provenance: {} };
    for (const field of ["effects", "bonus", "cooldown", "cost", "uses", "damage", "level"]) {
      if (raw && typeof raw === "object" && Object.hasOwn(raw, field)) entry[field] = structuredClone(raw[field]);
      else if (!Object.hasOwn(entry, field) && Object.hasOwn(entity.data || {}, field)) entry[field] = structuredClone(entity.data[field]);
    }
    addGrant(entry, entity, grantEntity); abilities.set(key, entry);
  }
  function addItem(raw, grantEntity = null) {
    const entity = resolveEntity("item-type", raw, ["item", "name"]);
    const quantity = raw && typeof raw === "object" && Object.hasOwn(raw, "quantity") ? Number(raw.quantity) : 1;
    if (!entity || !Number.isInteger(quantity) || quantity <= 0) return;
    const variant = raw && typeof raw === "object" ? structuredClone(raw) : { item: entity.name, quantity: 1 };
    variant.sourceRefs = addRefs(variant.sourceRefs, entitySourceRefs(grantEntity), characterRefs);
    const entry = items.get(entity.id) || { id: entity.id, itemTemplateId: entity.id, name: entity.name, quantity: 0, legacyVariants: [], sourceRefs: [], provenance: {} };
    entry.quantity += quantity; entry.legacyVariants.push(variant); addGrant(entry, entity, grantEntity);
    items.set(entity.id, entry);
  }

  for (const traitName of traitNames) {
    const trait = resolveEntity("trait", traitName, ["trait", "name"]); if (!trait) continue;
    const categories = Array.isArray(trait.data?.categories) && trait.data.categories.length ? trait.data.categories : traitCategoriesByName.get(trait.name.toLocaleLowerCase("en")) || [];
    const sourceRefs = addRefs(entitySourceRefs(trait), characterRefs);
    traitEntries.push({ id: trait.id, name: trait.name, description: trait.content?.publicSummary || "", category: categories.join(" · "), effects: presentTraitEffects(trait), sourceRefs, provenance: { entityId: trait.id, grantEntityIds: characterEntity?.id ? [characterEntity.id] : [], sourceRefs } });
    for (const raw of Array.isArray(trait.data?.attributes) ? trait.data.attributes : []) {
      const entry = attributes.get(String(raw?.attribute ?? raw?.name ?? "").trim().toLocaleLowerCase("en"));
      if (!entry || !hasFiniteOwn(raw, "modifier")) continue;
      entry.modifier += Number(raw.modifier); if (entry.base !== undefined) entry.value = entry.base + entry.modifier;
      addGrant(entry, { id: entry.id, sourceRefs: entry.sourceRefs }, trait);
    }
    for (const raw of Array.isArray(trait.data?.resources) ? trait.data.resources : []) {
      const entity = resolveEntity("resource", raw, ["resource", "name"]), entry = entity && resources.get(entity.name.toLocaleLowerCase("en"));
      if (!entry || !hasFiniteOwn(raw, "modifier")) continue;
      entry.modifier += Number(raw.modifier); if (entry.baseCurrent !== undefined) entry.current = entry.baseCurrent + entry.modifier; if (entry.baseMax !== undefined) entry.max = entry.baseMax + entry.modifier;
      addGrant(entry, entity, trait);
    }
    for (const raw of Array.isArray(trait.data?.skills) ? trait.data.skills : []) grantSkill(raw, trait);
    for (const raw of Array.isArray(trait.data?.abilities) ? trait.data.abilities : []) grantAbility(raw, trait);
    for (const raw of Array.isArray(trait.data?.startingItems) ? trait.data.startingItems : []) addItem(raw, trait);
  }

  for (const raw of asEntries(characterData.attributes)) {
    const entry = attributes.get(String(raw.attribute ?? raw.name ?? raw.id ?? "").replace(/^attribute:/, "").toLocaleLowerCase("en")); if (!entry) continue;
    const base = hasFiniteOwn(raw, "base") ? Number(raw.base) : hasFiniteOwn(raw, "value") ? Number(raw.value) : null;
    if (base !== null) entry.base = base;
    if (hasFiniteOwn(raw, "modifier")) entry.modifier += Number(raw.modifier);
    if (entry.base !== undefined) entry.value = entry.base + entry.modifier;
    entry.sourceRefs = addRefs(entry.sourceRefs, characterRefs); entry.provenance = { entityId: entry.id, grantEntityIds: addRefs(entry.provenance?.grantEntityIds, characterEntity?.id ? [characterEntity.id] : []), sourceRefs: entry.sourceRefs };
  }
  for (const raw of asEntries(characterData.resources)) {
    const entity = resolveEntity("resource", raw, ["resource", "name"]), entry = entity && resources.get(entity.name.toLocaleLowerCase("en")); if (!entry) continue;
    if (hasFiniteOwn(raw, "initial")) entry.baseCurrent = Number(raw.initial); else if (hasFiniteOwn(raw, "current")) entry.baseCurrent = Number(raw.current);
    if (hasFiniteOwn(raw, "max")) entry.baseMax = Number(raw.max); if (hasFiniteOwn(raw, "min")) entry.min = Number(raw.min); if (hasFiniteOwn(raw, "modifier")) entry.modifier += Number(raw.modifier);
    if (raw && typeof raw === "object" && raw.resourceRole === "health") entry.resourceRole = "health";
    if (entry.baseCurrent !== undefined) entry.current = entry.baseCurrent + entry.modifier; if (entry.baseMax !== undefined) entry.max = entry.baseMax + entry.modifier;
    addGrant(entry, entity, characterEntity);
  }
  for (const raw of asEntries(characterData.skills)) grantSkill(raw, characterEntity);
  for (const raw of asEntries(characterData.abilities)) grantAbility(raw, characterEntity);
  for (const [key, skill] of skills.entries()) {
    const explicit = explicitSkillFields.get(key) || {};
    if (Object.keys(skillSettings).length && !explicit.level && Number.isFinite(Number(skill.modifier))) {
      skill.level = Math.max(0, Math.round(Number(skill.modifier)));
    }
    if (!explicit.nextLevelXp) {
      const nextLevelXp = skillNextLevelXpForLevel(skill.level);
      if (nextLevelXp !== null) skill.nextLevelXp = nextLevelXp;
    }
  }
  for (const skill of skills.values()) {
    const entity = world.getEntity(skill.id);
    for (const raw of Array.isArray(entity?.data?.startingItems) ? entity.data.startingItems : []) addItem(raw, entity);
  }
  for (const raw of [...asEntries(characterData.startingItems), ...asEntries(characterData.inventory), ...asEntries(characterData.items)]) addItem(raw, characterEntity);

  for (const [attributeName, modifiers] of Object.entries(attributeSettings.attributeStatModifiers || {})) for (const rule of (Array.isArray(modifiers) ? modifiers : [modifiers])) {
    if (rule?.type !== undefined && rule.type !== "characterResources") continue;
    const attribute = attributes.get(attributeName.toLocaleLowerCase("en")), resource = resources.get(String(rule?.variable || "").toLocaleLowerCase("en"));
    if (!attribute || !resource || attribute.value === undefined || !hasFiniteOwn(rule, "amount")) continue;
    resource.modifier += attribute.value * Number(rule.amount); if (resource.baseCurrent !== undefined) resource.current = resource.baseCurrent + resource.modifier; if (resource.baseMax !== undefined) resource.max = resource.baseMax + resource.modifier;
    resource.sourceRefs = addRefs(resource.sourceRefs, attributeRef);
  }

  const qualityScale = presentItemQualityScale(world);
  for (const entry of items.values()) {
    const entity = world.getEntity(entry.itemTemplateId);
    const fields = ["description", "category", "effects", "bonuses", "slot"];
    const entityValues = { description: entity?.content?.publicSummary, category: entity?.data?.category, effects: entity?.data?.effects, bonuses: entity?.data?.bonuses, slot: entity?.data?.slot };
    for (const field of fields) {
      const values = entry.legacyVariants.map(variant => variant?.[field]).filter(value => value !== undefined && value !== null && value !== "");
      const unique = [...new Set(values.map(value => JSON.stringify(value)))];
      if (unique.length === 1) entry[field] = structuredClone(values[0]); else if (!values.length && entityValues[field] !== undefined) entry[field] = structuredClone(entityValues[field]);
    }
    const qualities = entry.legacyVariants.map(itemQualityValue).filter(value => value !== null && value !== undefined && String(value).trim());
    if (!qualities.length && itemQualityValue(entity?.data) !== null) qualities.push(itemQualityValue(entity.data));
    const uniqueQuality = [...new Set(qualities.map(value => JSON.stringify(value)))];
    if (uniqueQuality.length === 1) {
      entry.quality = structuredClone(qualities[0]);
      const scale = qualityScale.find(item => [item.key, item.value, item.name].some(value => String(value).toLocaleLowerCase("en") === String(entry.quality).toLocaleLowerCase("en")));
      if (scale) Object.assign(entry, { qualityKey: scale.key, qualityIndex: scale.index, qualityCount: scale.count, qualityColor: scale.color });
    }
  }
  const progressionFields = [
    ["level", "startingCharacterLevel", "startingLevel"],
    ["xp", "startingCharacterXp", "startingXp"],
    ["nextLevelXp", "startingCharacterLevelUpRequirement", "nextLevelXp"],
  ];
  const explicitProgression = characterData.progression && typeof characterData.progression === "object"
    ? characterData.progression
    : {
      level: characterData.characterLevel,
      xp: characterData.characterXP,
      nextLevelXp: characterData.characterXPToNextLevel,
    };
  const progression = ["level", "xp", "nextLevelXp"].every((key) => hasFiniteOwn(explicitProgression, key))
    ? { level: Number(explicitProgression.level), xp: Number(explicitProgression.xp), nextLevelXp: Number(explicitProgression.nextLevelXp), sourceRefs: entitySourceRefs(characterEntity), provenance: ruleProvenance(characterEntity) }
    : hasFiniteOwn(progressionSettings, "startingCharacterLevelUpRequirement")
      ? Object.fromEntries(progressionFields.map(([output, primary, alternative]) => [output, Number(
        hasFiniteOwn(progressionSettings, primary)
          ? progressionSettings[primary]
          : hasFiniteOwn(progressionSettings, alternative)
            ? progressionSettings[alternative]
            : output === "level" ? 1 : output === "xp" ? 0 : progressionSettings.startingCharacterLevelUpRequirement
      )]))
      : null;
  if (progression && !progression.sourceRefs) {
    const sourceRefs = Number.isFinite(version) ? [`${sourceName(world.manifest.source)}-v${version}#/progressionSettings/progressionSettings`] : [];
    progression.sourceRefs = sourceRefs;
    progression.provenance = { entityId: "", grantEntityIds: [], sourceRefs };
  }

  const classTrait = traitEntries.find(entry => String(entry.category || "").split(" · ").some(category => category.toLocaleLowerCase("en") === "class"));
  const archetypeName = String(characterData.archetypeName || characterData.archetype || characterData.role || classTrait?.name || "").trim();
  return {
    traitEntries,
    ...(archetypeName ? { archetypeName } : {}),
    progression,
    attributes: [...attributes.values()],
    resources: [...resources.values()],
    skills: [...skills.values()],
    abilities: [...abilities.values()],
    startingItems: structuredClone([...items.values()]), items: structuredClone([...items.values()]), inventory: structuredClone([...items.values()]),
    equipment: [...asEntries(characterData.equipment), ...[...items.values()].flatMap(entry => entry.legacyVariants.filter(variant => variant?.equipped === true).map(variant => ({ itemTemplateId: entry.itemTemplateId, slotId: variant.slotId ?? null, ...(variant.equippedAt ? { equippedAt: variant.equippedAt } : {}) })))],
  };
}

function sceneAreaKey(locationName, areaName) {
  return `${String(locationName || "").toLocaleLowerCase("en")}\u0000${String(areaName || "").toLocaleLowerCase("en")}`;
}

function resourceEntityForEntry(world, raw) {
  const object = raw && typeof raw === "object" ? raw : {};
  const explicitId = [object.resourceId, object.resourceTemplateId, object.entityId, object.id]
    .map(value => String(value ?? "").trim())
    .find(Boolean);
  if (explicitId) {
    const direct = world.getEntity(explicitId);
    if (direct?.kind === "resource") return direct;
  }
  const reference = object.resource ?? object.name ?? (typeof raw === "string" || typeof raw === "number" ? raw : "");
  const normalized = String(reference ?? "").trim();
  if (!normalized) return null;
  const direct = world.getEntity(normalized.startsWith("resource:") ? normalized : `resource:${normalized}`);
  return direct?.kind === "resource"
    ? direct
    : worldEntityByName(world, "resource", normalized.replace(/^resource:/, ""));
}

function projectSceneResource(world, raw) {
  if (!raw || typeof raw !== "object") return structuredClone(raw);
  const entry = structuredClone(raw);
  if (entry.resourceRole === "health") return entry;
  const entity = resourceEntityForEntry(world, raw);
  if (entity?.data?.isHealth === true) entry.resourceRole = "health";
  return entry;
}

function presentSceneCharacter(entity, world) {
  const max = Number(entity?.data?.hpMax);
  const current = Number(entity?.data?.hpCurrent);
  const authoritativeAliases = Array.isArray(entity?.data?.authoritativeAliases)
    ? [...new Set(entity.data.authoritativeAliases
      .filter((alias) => typeof alias === "string" && alias.trim())
      .map((alias) => alias.trim()))]
    : [];
  const hardFacts = Array.isArray(entity?.data?.hardFacts)
    ? entity.data.hardFacts.filter((fact) => typeof fact === "string" && fact.trim()).map((fact) => fact.trim())
    : [];
  const capabilities = entity?.data?.capabilities && typeof entity.data.capabilities === "object" && !Array.isArray(entity.data.capabilities)
    ? {
      canMove: typeof entity.data.capabilities.canMove === "boolean" ? entity.data.capabilities.canMove : null,
      canSpeak: typeof entity.data.capabilities.canSpeak === "boolean" ? entity.data.capabilities.canSpeak : null,
      canRespond: typeof entity.data.capabilities.canRespond === "boolean" ? entity.data.capabilities.canRespond : null,
    }
    : null;
  return {
    id: entity.id,
    entityId: entity.id,
    kind: entity.kind,
    name: entity.name,
    authoritativeAliases,
    summary: entity.content?.publicSummary || "",
    gmSummary: entity.content?.gmSummary || "",
    hardFacts,
    capabilities,
    role: entity.data?.type || "",
    currentDesire: entity.data?.currentDesire || entity.data?.motivation || "",
    speechGuidance: entity.data?.speechGuidance || entity.data?.speech || "",
    personality: Array.isArray(entity.data?.personality) ? structuredClone(entity.data.personality) : [],
    resources: Array.isArray(entity.data?.resources) ? entity.data.resources.map(resource => projectSceneResource(world, resource)) : [],
    statuses: Array.isArray(entity.data?.statuses) ? structuredClone(entity.data.statuses) : [],
    relationships: entity.data?.relationships && typeof entity.data.relationships === "object" ? structuredClone(entity.data.relationships) : {},
    knowledge: Array.isArray(entity.data?.knowledge) ? structuredClone(entity.data.knowledge) : [],
    sourceRefs: entitySourceRefs(entity),
    data: { sourceRefs: entitySourceRefs(entity) },
    gender: entity.data?.gender || "",
    portraitUrl: safeExternalImageUrl(entity.data?.portraitUrl),
    portraitFocus: safeImageFocus(entity.data?.portraitFocus ?? entity.data?.objectPosition, "50% 35%"),
    locationAuthority: entity.data?.locationInterpretation && typeof entity.data.locationInterpretation === "object"
      ? structuredClone(entity.data.locationInterpretation)
      : null,
    vitals: Number.isFinite(max) && max > 0 ? {
      current: Number.isFinite(current) ? Math.max(0, Math.min(max, current)) : max,
      max,
    } : null,
    source: "current-area",
  };
}

function presentLocationArea(world, locationName, area, sceneCharactersByArea) {
  const image = presentWorldArtEntity(area);
  const exits = (Array.isArray(area?.data?.paths) ? area.data.paths : [])
    .map((name) => world.getEntity(`area:${locationName}::${name}`))
    .filter(Boolean)
    .map((exit) => ({
      id: exit.id,
      name: exit.name,
      summary: exit.content?.publicSummary || "",
    }));
  return {
    id: area.id,
    name: area.name,
    summary: area.content?.publicSummary || "",
    imageUrl: image?.url || null,
    imageFocus: image?.focus || "50% 50%",
    exits,
    sceneCharacters: sceneCharactersByArea.get(sceneAreaKey(locationName, area.name)) || [],
    source: "world-package",
  };
}

function presentStoryStartLocation(world, storyStart, locationName, areaName, sceneCharactersByArea, areasByLocation) {
  const location = world.getEntity("location:" + locationName);
  const areaId = areaName ? `area:${locationName}::${areaName}` : null;
  const area = areaId ? world.getEntity(areaId) : null;
  const image = presentWorldArtEntity(location);
  const areaIds = Array.isArray(location?.data?.areaIds) ? location.data.areaIds : [];
  const declaredAreas = areaIds.map((id) => world.getEntity(id)).filter(Boolean);
  const discoveredAreas = areasByLocation.get(location?.id || `location:${locationName}`) || [];
  const areaEntities = [...new Map([...declaredAreas, ...discoveredAreas].map((entry) => [entry.id, entry])).values()];
  if (area && !areaEntities.some((entry) => entry.id === area.id)) areaEntities.unshift(area);
  const areas = areaEntities.map((entry) => presentLocationArea(world, locationName, entry, sceneCharactersByArea));
  const currentArea = areas.find((entry) => entry.id === area?.id) || null;
  return {
    id: location?.id || `location:${locationName}`,
    name: location?.name || locationName,
    region: location?.data?.region || "",
    x: Number.isFinite(Number(location?.data?.x)) ? Number(location.data.x) : null,
    y: Number.isFinite(Number(location?.data?.y)) ? Number(location.data.y) : null,
    radius: Number.isFinite(Number(location?.data?.radius)) ? Number(location.data.radius) : null,
    areaId: area?.id || null,
    areaName: area?.name || "",
    summary: area?.content?.publicSummary || location?.content?.publicSummary || "",
    imageUrl: image?.url || null,
    imageFocus: image?.focus || "50% 50%",
    exits: currentArea?.exits || [],
    areas,
    sceneCharacters: currentArea?.sceneCharacters || [],
  };
}

function presentStoryStart(world, entity, sceneCharactersByArea, areasByLocation, storyStartIR = null, actorsById = new Map(), availability = null) {
  const locationNames = Array.isArray(entity?.data?.locations) ? entity.data.locations : [];
  const locationAreaNames = Array.isArray(entity.data?.locationAreas) ? entity.data.locationAreas : [];
  const locationImages = locationNames
    .map((name) => world.getEntity("location:" + name))
    .map((location) => presentWorldArtEntity(location))
    .filter(Boolean);
  // Location and Area arrays are candidate sets, not positional pairs.
  const locations = locationNames.map((name) => presentStoryStartLocation(
    world,
    entity,
    name,
    locationNames.length === 1 && locationAreaNames.length === 1 ? locationAreaNames[0] : "",
    sceneCharactersByArea,
    areasByLocation,
  ));
  const openingPrompt = entity.data?.storyStart || "";
  const compiledStart = storyStartIR && typeof storyStartIR === "object" ? storyStartIR : {};
  const entityStart = entity.data && typeof entity.data === "object" ? entity.data : {};
  const formalStart = Object.keys(compiledStart).length ? compiledStart : entityStart;
  const participants = [];
  for (const participant of [
    ...(Array.isArray(compiledStart.participants) ? structuredClone(compiledStart.participants) : []),
    ...(Array.isArray(entityStart.participants) ? structuredClone(entityStart.participants) : []),
  ]) {
    if (!participants.some((entry) => entry.actorTemplateId === participant.actorTemplateId && entry.presence === participant.presence)) {
      participants.push(participant);
    }
  }
  const declaredParticipantKeys = new Set(participants.map((participant) => `${participant.actorTemplateId}\u0000${participant.presence}`));
  for (const declaration of [compiledStart, entityStart]) {
    for (const [field, presence, entryMode] of [
      ["requiredActorTemplateIds", "required", "already-present"],
      ["optionalActorTemplateIds", "optional", "already-present"],
      ["forbiddenActorTemplateIds", "forbidden", "offstage"],
    ]) {
      for (const actorTemplateId of Array.isArray(declaration[field]) ? declaration[field] : []) {
        const key = `${actorTemplateId}\u0000${presence}`;
        if (!declaredParticipantKeys.has(key)) {
          participants.push({ actorTemplateId, presence, entryMode, sourceRefs: declaration.sourceRefs || entity.sourceRefs || [entity.id] });
          declaredParticipantKeys.add(key);
        }
      }
    }
  }
  const participantIds = [...new Set(participants
    .filter((participant) => participant.presence !== "forbidden")
    .map((participant) => participant.actorTemplateId))];
  const openingCharacters = participantIds
    .map((id) => actorsById.get(id))
    .filter(Boolean)
    .map((actor) => presentSceneCharacter(actor, world));
  const requiredActorTemplateIds = participants
    .filter((participant) => participant.presence === "required")
    .map((participant) => participant.actorTemplateId);
  const optionalActorTemplateIds = participants
    .filter((participant) => participant.presence === "optional")
    .map((participant) => participant.actorTemplateId);
  const forbiddenActorTemplateIds = participants
    .filter((participant) => participant.presence === "forbidden")
    .map((participant) => participant.actorTemplateId);
  const startLocationId = String(compiledStart.startLocationId || entityStart.startLocationId || "");
  const startAreaId = String(compiledStart.startAreaId || entityStart.startAreaId || "");
  if (!startAreaId && locationAreaNames.length) {
    const candidateNames = new Set(locationAreaNames);
    for (const location of locations) location.areas = location.areas.filter(area => candidateNames.has(area.name));
  }
  const locationAreas = locations.flatMap((location) => (location.areas || []).map((area) => ({
    ...area,
    locationId: location.id,
  })));
  const selectedLocation = locations.find((location) => location.id === startLocationId) || null;
  return {
    id: entity.id,
    name: entity.name,
    description: entity.content?.publicSummary || "",
    playable: availability?.playable === true,
    unavailableCodes: availability?.unavailableCodes || [],
    unavailableReasons: availability?.unavailableReasons || [],
    openingPrompt,
    beat: openingPrompt,
    startLocationId,
    startAreaId,
    participants,
    initialPartyActorTemplateIds: Array.isArray(formalStart.initialPartyActorTemplateIds)
      ? structuredClone(formalStart.initialPartyActorTemplateIds)
      : [],
    initialQuestTemplateIds: Array.isArray(formalStart.initialQuestTemplateIds)
      ? structuredClone(formalStart.initialQuestTemplateIds)
      : [],
    initialItemGrants: Array.isArray(formalStart.initialItemGrants) ? structuredClone(formalStart.initialItemGrants) : [],
    requiredActorTemplateIds,
    optionalActorTemplateIds,
    forbiddenActorTemplateIds,
    openingCharacters,
    firstQuestContext: formalStart.firstQuestContext || entity.data?.firstQuest || "",
    locationNames,
    locationAreaNames,
    locationAreas,
    locationImages,
    locations,
    sceneCharacters: selectedLocation?.areas?.find((area) => area.id === startAreaId)?.sceneCharacters
      || selectedLocation?.sceneCharacters
      || [],
  };
}

export function readExternalCover(worldsRoot, key) {
  const {target} = resolveWorldDirectory(worldsRoot, key);
  const folder = path.join(target, 'presentation');
  const file = importedAsset(folder, '-cover');
  if (!fs.existsSync(file)) throw new LibraryError(404, 'Missing cover');
  const mimeType = readJson(path.join(folder, path.basename(file, '-cover') + '.json')).coverType;
  if (!/^image\/(jpeg|webp|png|gif|avif)$/.test(mimeType)) throw new LibraryError(422, 'Invalid cover type');
  return {mimeType, body: fs.readFileSync(file)};
}

function presentationMetadata(root) {
  const folder = path.join(root, 'presentation');
  const cover = importedAsset(folder, '-cover');
  const metadata = path.join(folder, path.basename(cover, '-cover') + '.json');
  return metadata;
}

function resolveWorldPresentation(world) {
  const storyStartIds = new Set(world.manifest.entryPoints?.storyStartIds || []);
  const storyStarts = orderedSetupEntities(world, "story-start", "storyStarts")
    .filter(entity => storyStartIds.has(entity.id));
  const defaultStoryStart = world.getEntity(world.manifest.entryPoints?.defaultStoryStartId)
    || storyStarts.find((entity) => entity.data?.isDefault)
    || storyStarts[0]
    || null;
  const namedRealm = world.searchEntities(world.manifest.title || world.manifest.id || "", { kinds: ["realm"], limit: 10 })
    .find((entity) => String(entity.name).toLocaleLowerCase("en") === String(world.manifest.title || world.manifest.id).toLocaleLowerCase("en"));
  const realms = entitiesByKind(world, "realm");
  const regions = entitiesByKind(world, "region");
  const locations = entitiesByKind(world, "location");
  const areas = entitiesByKind(world, "area");
  const npcs = entitiesByKind(world, "npc");
  const areasByLocation = new Map();
  for (const area of areas) {
    const parentLocationId = String(area.data?.parentLocationId || area.id.split("::")[0].replace(/^area:/, "location:"));
    const entries = areasByLocation.get(parentLocationId) || [];
    entries.push(area);
    areasByLocation.set(parentLocationId, entries);
  }
  const sceneCharactersByArea = new Map();
  for (const npc of npcs) {
    const locationName = String(npc.data?.currentLocation || "").trim();
    const areaName = String(npc.data?.currentArea || "").trim();
    if (!locationName || !areaName) continue;
    const key = sceneAreaKey(locationName, areaName);
    const characters = sceneCharactersByArea.get(key) || [];
    characters.push(presentSceneCharacter(npc, world));
    sceneCharactersByArea.set(key, characters);
  }
  const defaultStartLocations = (defaultStoryStart?.data?.locations || [])
    .map((name) => world.getEntity("location:" + name))
    .filter(Boolean);
  const cover = [namedRealm, ...defaultStartLocations, ...regions, ...locations, ...realms]
    .map((entity) => presentWorldArtEntity(entity))
    .find(Boolean)?.url || null;
  const externalPath = presentationMetadata(world.root);
  const external = fs.existsSync(externalPath) ? readJson(externalPath) : null;
  const descriptionEntity = namedRealm || (realms.length === 1 ? realms[0] : null);
  const runtimeCharacterStates = readWorldRuntimeCharacterStates(world);
  const premadeCharacters = entitiesByKind(world, "premade-character").map((entity) => {
    const traits = Array.isArray(entity.data?.traits) ? entity.data.traits : [];
    const runtimeState = runtimeCharacterStates.get(String(entity.name || "").trim().toLocaleLowerCase("en"));
    const characterData = runtimeState
      ? { ...(entity.data || {}), ...structuredClone(runtimeState), traits }
      : entity.data || {};
    return {
      id: entity.id,
      name: entity.name,
      description: entity.content?.publicSummary || "",
      gender: entity.data?.gender || "",
      traits,
      ...(Object.hasOwn(entity.data || {}, "pronouns") ? { pronouns: structuredClone(entity.data.pronouns) } : {}),
      templateId: entity.id,
      ...presentCharacterRules(world, traits, characterData, entity),
      creation: characterCreationSelection(world, traits, characterData, entity.id),
      portraitUrl: safeExternalImageUrl(entity.data?.portraitUrl),
      portraitFocus: safeImageFocus(entity.data?.portraitFocus ?? entity.data?.objectPosition, "50% 35%"),
      replacesNpc: entity.data?.replacesNpc || null,
    };
  });
  const characterArchetypes = entitiesByKind(world, "character-archetype").map((entity) => ({
    id: entity.id,
    name: entity.name,
    description: entity.content?.publicSummary || "",
  }));
  const itemSettings = readWorldRuleSettings(world, "item-settings.json");
  const progressionRuleSettings = readWorldRuleSettings(world, "progression-settings.json");
  const progressionDefaults = hasFiniteOwn(progressionRuleSettings, "startingCharacterLevelUpRequirement")
    ? {
      level: hasFiniteOwn(progressionRuleSettings, "startingCharacterLevel") ? Number(progressionRuleSettings.startingCharacterLevel) : 1,
      xp: hasFiniteOwn(progressionRuleSettings, "startingCharacterXp") ? Number(progressionRuleSettings.startingCharacterXp) : 0,
      nextLevelXp: Number(progressionRuleSettings.startingCharacterLevelUpRequirement),
    }
    : null;
  const locationArt = [...regions, ...locations, ...areas]
    .map((entity) => presentWorldArtEntity(entity))
    .filter(Boolean);
  const characterArt = npcs
    .map((entity) => presentWorldArtEntity(entity, "portraitUrl"))
    .filter(Boolean);
  const promptText = (taskName) => {
    const normalizedTaskName = String(taskName).toLocaleLowerCase("en");
    const entry = world.promptCatalog.find((prompt) => String(prompt.taskName).toLocaleLowerCase("en") === normalizedTaskName);
    return entry ? world.getPrompt(entry.id)?.text || "" : "";
  };
  let narrativePolicies = [];
  let localization = {};
  let compiledStoryStarts = [];
  let compiledTriggers = [];
  let compiledQuestTemplates = {};
  let compiledNarrativeEventTemplates = {};
  const worldIrPath = world.manifest.catalogs?.worldIr;
  if (worldIrPath && fs.existsSync(path.join(world.root, worldIrPath))) {
    const worldIR = readJson(path.join(world.root, worldIrPath));
    narrativePolicies = Array.isArray(worldIR.narrativePolicies) ? structuredClone(worldIR.narrativePolicies) : [];
    localization = worldIR.localization && typeof worldIR.localization === "object" ? structuredClone(worldIR.localization) : {};
    compiledStoryStarts = Array.isArray(worldIR.storyStarts) ? structuredClone(worldIR.storyStarts) : [];
    compiledTriggers = Array.isArray(worldIR.triggers) ? structuredClone(worldIR.triggers) : [];
    compiledQuestTemplates = questTemplates([
      ...(worldIR.entities || []).filter(entity => entity.kind !== 'quest-template'),
      ...(worldIR.quests || []).map(quest => ({ ...quest, kind: 'quest-template' }))
    ]);
    compiledNarrativeEventTemplates = Object.fromEntries((Array.isArray(worldIR.narrativeEvents) ? worldIR.narrativeEvents : []).map(event => [event.id, structuredClone(event)]));
  }
  const compiledStoryStartsById = new Map(compiledStoryStarts.map((storyStart) => [storyStart.id, storyStart]));
  const availability = readStoryStartAvailability(world.root, world.manifest, compiledStoryStarts);
  const availabilityById = new Map(availability.storyStarts.map((entry) => [entry.id, entry]));
  const actorsById = new Map(npcs.map((actor) => [actor.id, actor]));
  return {
    description: external?.description || descriptionEntity?.content?.publicSummary || "",
    cover: external?.coverType ? 'tas-cover:' + encodeURIComponent(path.basename(world.root)) : cover,
    sourceHash: world.manifest.source?.canonicalSha256 || world.manifest.source?.byteSha256 || null,
    compatibilityStatus: world.manifest.compatibility?.status || "imported",
    mountable: world.manifest.compatibility?.mountable === true,
    sourceLanguage: world.manifest.language || "und",
    narrativePolicies,
    aiTaskRegistry: normalizeAiTaskRegistry(world.getAiTaskRegistry()),
    localization,
    triggers: compiledTriggers,
    questTemplates: compiledQuestTemplates,
    itemTemplates: Object.fromEntries(entitiesByKind(world, "item-type").map(entity => [entity.id, {
      id: entity.id, name: entity.name,
      description: String(entity.content?.publicSummary || entity.data?.description || ""),
      data: structuredClone(entity.data || {}),
      sourceRefs: entitySourceRefs(entity)
    }])),
    narrativeEventTemplates: compiledNarrativeEventTemplates,
    storyStarts: storyStarts.map((entity) => presentStoryStart(
      world,
      entity,
      sceneCharactersByArea,
      areasByLocation,
      compiledStoryStartsById.get(entity.id),
      actorsById,
      availabilityById.get(entity.id),
    )),
    storyStartSummary: availability.summary,
    premadeCharacters,
    characterArchetypes,
    gameModes: presentGameModes(world),
    characterCreation: presentCharacterCreation(world),
    itemSettings: structuredClone(itemSettings),
    resourceSettings: presentRuntimeResourceSettings(world),
    resourceDescriptions: Object.fromEntries(entitiesByKind(world,'resource').map(entity=>[
      entity.source?.sourceId || entity.id,String(entity.data?.description || entity.data?.usageInstructions || '').trim().split(/\r?\n\s*\r?\n/)[0]
    ])),
    ...(progressionDefaults ? { progressionDefaults } : {}),
    worldMap: {
      coordinateBasis: presentWorldCoordinateBasis(world),
      realms: realms.map((entity) => ({
        id: entity.id,
        name: entity.name,
        summary: entity.content?.publicSummary || "",
        known: entity.visibility?.initial === "known",
        visibility: entity.visibility?.initial || "known",
      })),
      regions: regions.map((entity) => {
        const image = presentWorldArtEntity(entity);
        return {
          id: entity.id,
          name: entity.name,
          summary: entity.content?.publicSummary || "",
          realm: entity.data?.realm || "",
          x: Number.isFinite(Number(entity.data?.x)) ? Number(entity.data.x) : null,
          y: Number.isFinite(Number(entity.data?.y)) ? Number(entity.data.y) : null,
          visibility: entity.visibility?.initial || "known",
          known: entity.visibility?.initial === "known",
          imageUrl: image?.url || null,
          imageFocus: image?.focus || "50% 50%",
        };
      }),
      locations: locations.map((entity) => {
        const image = presentWorldArtEntity(entity);
        const locationAreas = areasByLocation.get(entity.id) || [];
        return {
          id: entity.id,
          name: entity.name,
          summary: entity.content?.publicSummary || "",
          region: entity.data?.region || "",
          realm: entity.data?.realm || "",
          x: Number.isFinite(Number(entity.data?.x)) ? Number(entity.data.x) : null,
          y: Number.isFinite(Number(entity.data?.y)) ? Number(entity.data.y) : null,
          radius: Number.isFinite(Number(entity.data?.radius)) ? Number(entity.data.radius) : null,
          visibility: entity.visibility?.initial || "known",
          known: entity.visibility?.initial === "known",
          imageUrl: image?.url || null,
          imageFocus: image?.focus || "50% 50%",
          areas: locationAreas.map((area) => presentLocationArea(world, entity.name, area, sceneCharactersByArea)),
        };
      }),
    },
    narrativePrompts: {
      initialStart: "",
      narratorStyle: promptText("narrator-style"),
    },
    art: { locations: locationArt, characters: characterArt },
  };
}

export function worldKeyForSave(worldsRoot, worldId, ref) {
  if (!ref?.hash || !ref.version) return worldId;
  const {key,root,target} = resolveWorldDirectory(worldsRoot,worldId);
  const active = readJson(path.join(target,'manifest.json'));
  return pinnedKey(root,key,{id:ref.id || active.id,version:ref.version,hash:ref.hash});
}

export function getWorldDetails(worldsRoot, worldId) {
  const { key, target } = resolveWorldDirectory(worldsRoot, worldId);
  try {
    const resolvedRoot = ensureRoot(worldsRoot);
    const manifestPath = path.join(target, "manifest.json");
    const manifestStat = fs.statSync(manifestPath);
    const manifest = readJson(manifestPath);
    const compatibilityPath = manifest.catalogs?.compatibility || manifest.compatibility?.report;
    const compatibilityStat = compatibilityPath && fs.existsSync(path.join(target, compatibilityPath))
      ? fs.statSync(path.join(target, compatibilityPath))
      : null;
    const compatibilitySignature = compatibilityStat ? `${compatibilityStat.mtimeMs}:${compatibilityStat.size}` : '';
    const sourceHash = manifest.source?.canonicalSha256 || manifest.source?.byteSha256 || '';
    const cacheKey = `${target}\u0000${sourceHash}\u0000${manifest.worldVersion || ''}\u0000${manifestStat.mtimeMs}:${manifestStat.size}\u0000${compatibilitySignature}`;
    if (worldDetailsCache.has(cacheKey)) {
      const cached = worldDetailsCache.get(cacheKey);
      worldDetailsCache.delete(cacheKey);
      worldDetailsCache.set(cacheKey, cached);
      return structuredClone(cached);
    }
    const diskCachePath = worldDetailsDiskCachePath(resolvedRoot, target);
    const diskCached = readWorldDetailsDiskCache(diskCachePath, cacheKey);
    if (diskCached) {
      worldDetailsCache.set(cacheKey, structuredClone(diskCached));
      while (worldDetailsCache.size > WORLD_DETAILS_CACHE_LIMIT) worldDetailsCache.delete(worldDetailsCache.keys().next().value);
      return structuredClone(diskCached);
    }
    const summary = summarizeWorldDirectory(target, key);
    const world = new WorldPackage(target);
    const kinds = Object.entries(world.idsByKind)
      .map(([kind, ids]) => ({ kind, count: ids.length }))
      .sort((left, right) => right.count - left.count || left.kind.localeCompare(right.kind, "en"));
    const coveragePath=importedAsset(path.join(target, 'reports'), '-coverage.json');
    const report=fs.existsSync(coveragePath) ? readJson(coveragePath) : null;
    const details = {
      ...summary,
      ...(report ? {ruleCoverage:{triggers:report.triggers,questTriggers:report.questTriggers,
        partialEvents:report.partialEvents,partialQuests:report.partialQuests,unknown:Object.keys(report.unknownComponents||{}).length}} : {}),
      manifest: world.manifest,
      ...resolveWorldPresentation(world),
      kinds,
    };
    worldDetailsCache.set(cacheKey, structuredClone(details));
    while (worldDetailsCache.size > WORLD_DETAILS_CACHE_LIMIT) worldDetailsCache.delete(worldDetailsCache.keys().next().value);
    writeWorldDetailsDiskCache(diskCachePath, cacheKey, details);
    return details;
  } catch (error) {
    if (error instanceof LibraryError) throw error;
    throw new LibraryError(422, "Unable to open world " + worldId + ": " + error.message);
  }
}

export function getWorldSetup(worldsRoot, worldId) {
  const details = getWorldDetails(worldsRoot, worldId);
  const { art, worldMap, ...setup } = details;
  return {
    ...setup,
    worldMap: {
      regions: (worldMap?.regions || []).map(region => ({
        id: region.id,
        name: region.name,
        imageUrl: region.imageUrl || null,
        imageFocus: region.imageFocus || "50% 50%",
      })),
    },
    storyStarts: setup.storyStarts.map(start => ({
      id: start.id,
      name: start.name,
      description: start.description || "",
      playable: start.playable === true,
      unavailableCodes: start.unavailableCodes || [],
      unavailableReasons: start.unavailableReasons || [],
      startLocationId: start.startLocationId || "",
      startAreaId: start.startAreaId || "",
      locations: (start.locations || []).map(location => ({
        id: location.id,
        name: location.name,
        region: location.region || "",
        summary: location.summary || "",
        imageUrl: location.imageUrl || null,
        imageFocus: location.imageFocus || "50% 50%",
      })),
    }))
  };
}

export function getWorldStart(worldsRoot, worldId, startId) {
  const details = getWorldDetails(worldsRoot, worldId);
  const start = details.storyStarts.find(entry => entry.id === startId);
  if (!start) throw new LibraryError(404, `Unknown story start: ${startId}`);
  if (!start.playable) {
    const reasons = start.unavailableCodes.map((code, index) => `${code} — ${start.unavailableReasons[index] || start.unavailableReasons[0] || "opening compatibility has not passed"}`);
    throw new LibraryError(422, `Story opening ${start.name} is unavailable: ${reasons.join("; ") || start.unavailableReasons.join("; ") || "opening compatibility has not passed"}`);
  }
  return start;
}

export function getWorldMap(worldsRoot, worldId) {
  const details = getWorldDetails(worldsRoot, worldId);
  return details.worldMap;
}

export function searchWorldEntities(worldsRoot, worldId, { query = "", kind = "", limit = 20 } = {}) {
  return paginateWorldEntities(worldsRoot, worldId, { query, kind, limit }).entities;
}

export function paginateWorldEntities(worldsRoot, worldId, { query = "", kind = "", limit = 20, page = 1 } = {}) {
  const { target } = resolveWorldDirectory(worldsRoot, worldId);
  const boundedLimit = Math.max(1, Math.min(50, Number(limit) || 20));
  const requestedPage = Math.max(1, Number(page) || 1);
  try {
    const world = new WorldPackage(target);
    let result = world.searchEntities(query, {
      kinds: kind ? [kind] : null,
      limit: boundedLimit,
      offset: (requestedPage - 1) * boundedLimit,
      includeTotal: true
    });
    const pageCount = Math.max(1, Math.ceil(result.total / boundedLimit));
    const currentPage = Math.min(requestedPage, pageCount);
    if (currentPage !== requestedPage) {
      result = world.searchEntities(query, {
        kinds: kind ? [kind] : null,
        limit: boundedLimit,
        offset: (currentPage - 1) * boundedLimit,
        includeTotal: true
      });
    }
    const entities = result.entities.map(entity => ({
      id: entity.id,
      kind: entity.kind,
      name: entity.name,
      visibility: entity.visibility?.initial || "unspecified",
      publicSummary: entity.content?.publicSummary || "",
      gmSummary: entity.content?.gmSummary || ""
    }));
    return { entities, total: result.total, page: currentPage, pageSize: boundedLimit, pageCount };
  } catch (error) {
    throw new LibraryError(422, `Unable to search world ${worldId}: ${error.message}`);
  }
}

export function validateInstalledWorld(worldsRoot, worldId) {
  const { key, target } = resolveWorldDirectory(worldsRoot, worldId);
  const result = validateWorldPackage(target, { allowOutside: true });
  // The playable gate uses the same full validation; do not read/hash the package twice.
  const mountable = result.ok && result.manifest?.compatibility?.mountable === true;
  const playableErrors = result.ok && !mountable
    ? [...result.errors, `World compatibility status is ${result.manifest.compatibility?.status || "imported"}; unresolved runtime blockers remain.`]
    : result.errors;
  let storyStartSummary = { total: 0, playable: 0, blocked: 0 };
  try {
    if (result.manifest) storyStartSummary = readStoryStartAvailability(target, result.manifest).summary;
  } catch {
    storyStartSummary = { total: result.manifest?.entryPoints?.storyStartIds?.length || 0, playable: 0, blocked: result.manifest?.entryPoints?.storyStartIds?.length || 0 };
  }
  return {
    key,
    id: result.manifest?.id || key,
    ok: result.ok,
    mountable,
    packageValid: result.ok,
    worldMountable: mountable,
    storyStartSummary,
    errors: result.errors,
    playableErrors,
    manifest: result.manifest || null,
  };
}

export function importExternalWorld({
  worldsRoot,
  sourceText,
  fileName = "external-world.json",
  id,
  title,
  worldVersion = "0.1.0",
  language = "en",
  refresh = false
}) {
  if (typeof sourceText !== "string" || !sourceText.trim()) throw new LibraryError(400, "A world JSON file is required.");
  if (sourceText.length > MAX_IMPORT_CHARACTERS) throw new LibraryError(413, "World source is too large for the local importer.");
  let source;
  try { source = JSON.parse(sourceText); }
  catch { throw new LibraryError(400, "The selected file is not valid JSON."); }
  if (!Number.isInteger(source?.heroesVersion)) throw new LibraryError(400, "World source must contain an integer heroesVersion.");

  const safeId = sanitizeLibraryId(id || path.basename(fileName, path.extname(fileName)), "imported-world");
  const resolvedTitle = String(title || source.title || safeId).trim();
  if (!resolvedTitle) throw new LibraryError(400, "World title is required.");
  const { root, target } = directChild(worldsRoot, safeId);
  if (fs.existsSync(target) && !refresh) throw new LibraryError(409, `World ${safeId} already exists. Enable refresh to rebuild it.`);

  const importRoot = path.join(path.dirname(root), ".cache", "library-imports");
  const importDirectory = path.join(importRoot, `${safeId}-${process.pid}-${Date.now()}`);
  const sourceFileName = path.basename(String(fileName || "external-world.json"))
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-") || "external-world.json";
  const sourcePath = path.join(importDirectory, sourceFileName);
  const previous = fs.existsSync(target) ? readJson(path.join(target,'manifest.json')) : null;
  const staged = path.join(importDirectory,'staged-world');
  fs.mkdirSync(importDirectory, { recursive: true });
  fs.writeFileSync(sourcePath, sourceText, "utf8");
  try {
    const converted = convertExternalWorld({
      sourcePath,
      outputPath: staged,
      id: safeId,
      title: resolvedTitle,
      worldVersion: String(worldVersion || "0.1.0").trim(),
      language: String(language || "en").trim(),
      refresh: Boolean(refresh),
      allowOutside: true
    });
    if (previous) {
      if (previous.compatibility?.mountable && !converted.manifest.compatibility?.mountable)
        throw new LibraryError(422,'Updated package cannot be mounted. Current version retained.');
      copyLocalLayers(target,staged);
    }
    publishWorld(staged,target,previous);
    return {
      world: summarizeWorldDirectory(target, safeId),
      report: converted.report,
      validation: { ok: true, errors: [] }
    };
  } catch (error) {
    if (error instanceof LibraryError) throw error;
    const statusCode = /already exists/i.test(error.message) ? 409 : 422;
    throw new LibraryError(statusCode, `World conversion failed: ${error.message}`);
  } finally {
    fs.rmSync(importDirectory, { recursive: true, force: true });
  }
}

function summarizeSave(directory, directoryId, { trashed = false } = {}) {
  const metadataPath = path.join(directory, "save.json");
  if (!fs.existsSync(metadataPath)) return null;
  try {
    const metadata = readJson(metadataPath);
    return {
      id: metadata.id || directoryId,
      directoryId,
      title: metadata.title || metadata.id || directoryId,
      worldId: metadata.world?.id || metadata.worldId || null,
      worldVersion: metadata.world?.version || metadata.worldVersion || null,
      worldHash: metadata.world?.hash || metadata.worldHash || null,
      currentTurn: metadata.currentTurn ?? metadata.turn ?? null,
      currentLocationId: metadata.currentLocationId || metadata.location?.id || null,
      currentAreaId: metadata.currentAreaId || metadata.location?.areaId || null,
      createdAt: metadata.createdAt || null,
      updatedAt: metadata.updatedAt || fs.statSync(metadataPath).mtime.toISOString(),
      trashed,
      status: "ready"
    };
  } catch (error) {
    return { id: directoryId, directoryId, title: directoryId, trashed, status: "invalid", error: error.message };
  }
}

function listSaveRoot(root, { trashed = false } = {}) {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith("."))
    .map(entry => summarizeSave(path.join(root, entry.name), entry.name, { trashed }))
    .filter(Boolean)
    .sort((left, right) => String(right.updatedAt || "").localeCompare(String(left.updatedAt || "")));
}

export function listSaves(savesRoot, { includeTrash = true } = {}) {
  const root = ensureRoot(savesRoot);
  const trashRoot = path.join(root, ".trash");
  fs.mkdirSync(trashRoot, { recursive: true });
  return {
    root,
    saves: listSaveRoot(root),
    trash: includeTrash ? listSaveRoot(trashRoot, { trashed: true }) : []
  };
}

function safePortraitReference(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const key = String(value.key || "").trim();
  const mimeType = String(value.mimeType || "").trim().toLocaleLowerCase("en");
  if (key !== PORTRAIT_ASSET_KEY || !PORTRAIT_MIME_TYPES.has(mimeType)) return null;
  return { key, mimeType };
}

function portraitSignatureMatches(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) return false;
  if (mimeType === "image/png") return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimeType === "image/jpeg") return buffer.length >= 3 && buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (mimeType === "image/gif") return buffer.length >= 6 && (buffer.subarray(0, 6).toString("ascii") === "GIF87a" || buffer.subarray(0, 6).toString("ascii") === "GIF89a");
  return mimeType === "image/webp"
    && buffer.length >= 12
    && buffer.subarray(0, 4).toString("ascii") === "RIFF"
    && buffer.subarray(8, 12).toString("ascii") === "WEBP";
}

function decodePortraitAssetInput(input) {
  const action = String(input?.action || "").trim().toLocaleLowerCase("en");
  if (action === "remove") return { action: "remove", reference: null, buffer: null };
  if (action === "remote") return { action: "remote", reference: null, buffer: null };
  if (action !== "set") throw new LibraryError(400, "Portrait asset action must be set, remote, or remove.");
  const mimeType = String(input?.mimeType || "").trim().toLocaleLowerCase("en");
  if (!PORTRAIT_MIME_TYPES.has(mimeType)) throw new LibraryError(415, "Portrait image format is not supported.");
  const encoded = String(input?.dataBase64 || "").trim();
  if (!encoded || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new LibraryError(400, "Portrait image data is invalid.");
  const buffer = Buffer.from(encoded, "base64");
  if (!buffer.length || buffer.length > MAX_PORTRAIT_BYTES) throw new LibraryError(413, "Portrait image is too large.");
  if (!portraitSignatureMatches(buffer, mimeType)) throw new LibraryError(415, "Portrait image content does not match its format.");
  return { action: "set", reference: { key: PORTRAIT_ASSET_KEY, mimeType }, buffer };
}

function writeVerifiedBufferTemporary(filePath, buffer, suffix) {
  const temporaryPath = `${filePath}.${suffix}.tmp`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const handle = fs.openSync(temporaryPath, "wx");
  try {
    fs.writeFileSync(handle, buffer);
    fs.fsyncSync(handle);
  } finally {
    fs.closeSync(handle);
  }
  const reread = fs.readFileSync(temporaryPath);
  if (!reread.equals(buffer)) {
    fs.rmSync(temporaryPath, { force: true });
    throw new LibraryError(500, "Portrait image verification failed.");
  }
  return temporaryPath;
}

function writeVerifiedJsonTemporary(filePath, value, suffix) {
  return writeVerifiedBufferTemporary(filePath, Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8"), suffix);
}

function commitSaveArtifacts({ target, state, metadata, assetAction = "preserve", assetBuffer = null }) {
  const statePath = path.join(target, "state", "game-state.json");
  const metadataPath = path.join(target, "save.json");
  const assetPath = path.join(target, "assets", PORTRAIT_ASSET_KEY);
  const suffix = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const records = [];
  const temporaryFiles = [];
  const rollbackFiles = [];
  let committed = false;
  try {
    const stateTemporary = writeVerifiedJsonTemporary(statePath, state, `${suffix}-state`);
    temporaryFiles.push(stateTemporary);
    const metadataTemporary = writeVerifiedJsonTemporary(metadataPath, metadata, `${suffix}-metadata`);
    temporaryFiles.push(metadataTemporary);
    records.push({ target: statePath, temporary: stateTemporary, rollback: `${statePath}.${suffix}.rollback` });
    records.push({ target: metadataPath, temporary: metadataTemporary, rollback: `${metadataPath}.${suffix}.rollback` });
    if (assetAction === "set") {
      const assetTemporary = writeVerifiedBufferTemporary(assetPath, assetBuffer, `${suffix}-asset`);
      temporaryFiles.push(assetTemporary);
      records.push({ target: assetPath, temporary: assetTemporary, rollback: `${assetPath}.${suffix}.rollback` });
    } else if (assetAction === "remove") {
      records.push({ target: assetPath, temporary: null, rollback: `${assetPath}.${suffix}.rollback` });
    }

    const touched = [];
    try {
      for (const record of records) {
        const entry = { ...record, existed: false, installed: false };
        touched.push(entry);
        const exists = fs.existsSync(record.target);
        if (exists) {
          fs.renameSync(record.target, record.rollback);
          rollbackFiles.push(record.rollback);
          entry.existed = true;
        }
        if (record.temporary) fs.renameSync(record.temporary, record.target);
        entry.installed = Boolean(record.temporary);
      }
    } catch (error) {
      const recoveryFailures = [];
      for (const record of [...touched].reverse()) {
        try {
          if (record.installed && fs.existsSync(record.target)) fs.rmSync(record.target, { force: true });
          if (record.existed) fs.renameSync(record.rollback, record.target);
        } catch (recoveryError) {
          recoveryFailures.push({
            targetPath: record.target,
            recoveryPath: record.existed ? record.rollback : null,
            message: recoveryError.message
          });
        }
      }
      const detail = recoveryFailures.map(failure =>
        `Recovery failed for ${failure.targetPath}: ${failure.message}.${failure.recoveryPath ? ` Recovery copy: ${failure.recoveryPath}` : ''}`
      ).join(' ');
      const failure = new LibraryError(500, `Save commit failed: ${error.message}${detail ? `. ${detail}` : ''}`);
      failure.cause = error;
      failure.recoveryFailures = recoveryFailures;
      if (recoveryFailures.length) failure.publicDetail = failure.message;
      throw failure;
    }
    committed = true;
    return { statePath, metadataPath, assetPath };
  } finally {
    // A failed restore must leave its only recovery copy available.
    for (const filePath of [...temporaryFiles, ...(committed ? rollbackFiles : [])]) {
      try { if (fs.existsSync(filePath)) fs.rmSync(filePath, { force: true }); } catch { /* cleanup is best effort after commit */ }
    }
  }
}

export function writeSaveSnapshot(savesRoot, {
  id,
  title,
  worldId,
  worldVersion = null,
  worldHash = null,
  currentTurn = null,
  currentLocationId,
  currentAreaId,
  portraitAsset,
  state
}) {
  if (!state || typeof state !== "object" || Array.isArray(state)) throw new LibraryError(400, "Save state must be an object.");
  const targetInfo = directChild(savesRoot, id || "current-save");
  const metadataPath = path.join(targetInfo.target, "save.json");
  const statePath = path.join(targetInfo.target, "state", "game-state.json");
  let previous = null;
  let previousState = null;
  if (fs.existsSync(metadataPath)) {
    try { previous = readJson(metadataPath); }
    catch { throw new LibraryError(422, `Existing save ${targetInfo.id} has invalid metadata.`); }
  }
  if (fs.existsSync(statePath)) {
    try { previousState = readJson(statePath); }
    catch { throw new LibraryError(422, `Existing save ${targetInfo.id} has invalid state.`); }
  }
  const stateCandidate = JSON.parse(JSON.stringify(state));
  let assetAction = "preserve";
  let assetBuffer = null;
  if (portraitAsset !== undefined) {
    const preparedAsset = decodePortraitAssetInput(portraitAsset);
    if (!stateCandidate.player || typeof stateCandidate.player !== "object" || Array.isArray(stateCandidate.player)) {
      throw new LibraryError(400, "Session player is required for a portrait asset.");
    }
    if (preparedAsset.action === "set") {
      stateCandidate.player.portraitAsset = preparedAsset.reference;
      delete stateCandidate.player.portraitUrl;
      assetAction = "set";
      assetBuffer = preparedAsset.buffer;
    } else if (preparedAsset.action === "remove") {
      delete stateCandidate.player.portraitAsset;
      delete stateCandidate.player.portraitUrl;
      assetAction = "remove";
    } else {
      delete stateCandidate.player.portraitAsset;
      assetAction = "remove";
    }
  }
  const previousPortrait = safePortraitReference(previousState?.player?.portraitAsset);
  const candidatePortrait = safePortraitReference(stateCandidate.player?.portraitAsset);
  if (portraitAsset === undefined && candidatePortrait && !previousPortrait) {
    if (!fs.existsSync(path.join(targetInfo.target, "assets", PORTRAIT_ASSET_KEY))) throw new LibraryError(422, "Managed portrait asset is missing.");
    assetAction = "verify";
  } else if (portraitAsset === undefined && !candidatePortrait && previousPortrait) {
    assetAction = "remove";
  }
  const now = new Date().toISOString();
  const resolvedTitle = String(title || previous?.title || targetInfo.id).trim() || targetInfo.id;
  const resolvedTurn = currentTurn === null || currentTurn === undefined || currentTurn === ""
    ? null
    : Number.isFinite(Number(currentTurn)) ? Number(currentTurn) : null;
  const stateWorld = stateCandidate.formatVersion === 2 ? stateCandidate.worldRef : stateCandidate.world;
  const resolvedWorldId = String(worldId || stateWorld?.id || previous?.world?.id || "unknown-world");
  const resolvedWorldVersion = worldVersion || stateWorld?.version || previous?.world?.version || null;
  const resolvedWorldHash = worldHash || stateWorld?.hash || previous?.world?.hash || null;
  const stateLocation = stateCandidate.formatVersion === 2 ? stateCandidate.locationState : stateCandidate.currentLocation;
  const resolvedLocationId = currentLocationId === undefined ? stateLocation?.currentLocationId || stateLocation?.id || previous?.currentLocationId || null : currentLocationId;
  const resolvedAreaId = currentAreaId === undefined ? stateLocation?.currentAreaId || stateLocation?.areaId || previous?.currentAreaId || null : currentAreaId;
  if (stateCandidate.format === "tas-session") {
    const stateId = stateCandidate.formatVersion === 2 ? stateCandidate.sessionId : stateCandidate.id;
    if (String(stateId || "") !== targetInfo.id) {
      throw new LibraryError(400, "Session save ID must match its save directory ID.");
    }
    if (!stateWorld?.id || !stateWorld?.version || !stateWorld?.hash) {
      throw new LibraryError(400, "Session saves require world ID, version, and hash.");
    }
    if (stateWorld.id !== resolvedWorldId || stateWorld.version !== resolvedWorldVersion || stateWorld.hash !== resolvedWorldHash) {
      throw new LibraryError(400, "Save metadata must match the session world identity.");
    }
    if (stateCandidate.player?.portraitUrl && !/^https?:\/\//i.test(String(stateCandidate.player.portraitUrl))) {
      throw new LibraryError(400, "Portrait URL must use http or https.");
    }
    if (stateCandidate.formatVersion === 2 && !SessionV2.validateSessionV2(stateCandidate).ok) throw new LibraryError(400, "Session v2 state is invalid.");
  }
  if (stateCandidate.narrative?.history !== undefined) {
    try { assertNarrativeHistoryHead(savesRoot, targetInfo.id, stateCandidate.narrative.history); }
    catch (error) { throw Object.assign(new LibraryError(error.statusCode || 422, error.message), { code: error.code }); }
  }
  const metadata = {
    format: SAVE_FORMAT,
    formatVersion: SAVE_FORMAT_VERSION,
    id: targetInfo.id,
    title: resolvedTitle,
    world: { id: resolvedWorldId, version: resolvedWorldVersion, hash: resolvedWorldHash },
    currentTurn: resolvedTurn,
    currentLocationId: resolvedLocationId ? String(resolvedLocationId) : null,
    currentAreaId: resolvedAreaId ? String(resolvedAreaId) : null,
    createdAt: previous?.createdAt || now,
    updatedAt: now
  };
  if (assetAction === "verify") assetAction = "preserve";
  commitSaveArtifacts({ target: targetInfo.target, state: stateCandidate, metadata, assetAction, assetBuffer });
  if (assetAction === "preserve" && !candidatePortrait && fs.existsSync(path.join(targetInfo.target, "assets", PORTRAIT_ASSET_KEY))) {
    try { fs.rmSync(path.join(targetInfo.target, "assets", PORTRAIT_ASSET_KEY), { force: true }); } catch { /* orphan cleanup is best effort */ }
  }
  return summarizeSave(targetInfo.target, targetInfo.id);
}

export function readSaveSnapshot(savesRoot, saveId) {
  const { id, target } = directChild(savesRoot, saveId);
  const metadataPath = path.join(target, "save.json");
  const statePath = path.join(target, "state", "game-state.json");
  if (!fs.existsSync(metadataPath) || !fs.existsSync(statePath)) throw new LibraryError(404, `Unknown or incomplete save: ${id}`);
  return { metadata: readJson(metadataPath), state: readJson(statePath) };
}

export function readSavePortraitAsset(savesRoot, saveId, assetKey = PORTRAIT_ASSET_KEY) {
  if (String(assetKey || "") !== PORTRAIT_ASSET_KEY) throw new LibraryError(404, "Unknown managed portrait asset.");
  const { id, target } = directChild(savesRoot, saveId);
  const statePath = path.join(target, "state", "game-state.json");
  if (!fs.existsSync(statePath)) throw new LibraryError(404, `Unknown or incomplete save: ${id}`);
  let state;
  try { state = readJson(statePath); } catch { throw new LibraryError(404, "Managed portrait asset is unavailable."); }
  const reference = safePortraitReference(state?.player?.portraitAsset);
  if (!reference) throw new LibraryError(404, "Managed portrait asset is unavailable.");
  const assetPath = path.join(target, "assets", PORTRAIT_ASSET_KEY);
  if (!fs.existsSync(assetPath)) throw new LibraryError(404, "Managed portrait asset is unavailable.");
  const body = fs.readFileSync(assetPath);
  if (!body.length || body.length > MAX_PORTRAIT_BYTES || !portraitSignatureMatches(body, reference.mimeType)) {
    throw new LibraryError(404, "Managed portrait asset is unavailable.");
  }
  return { id, key: reference.key, mimeType: reference.mimeType, body };
}

export function migrateSaveSnapshotV1ToV2(savesRoot, saveId, context = {}, operations = fs) {
  const { id, target } = directChild(savesRoot, saveId);
  const statePath = path.join(target, "state", "game-state.json");
  if (!operations.existsSync(statePath)) throw new LibraryError(404, `Unknown or incomplete save: ${id}`);
  const timestamp = String(context.timestamp || "").trim();
  if (!timestamp) throw new LibraryError(400, "Save migration requires an explicit timestamp.");
  const suffix = timestamp.replace(/[^0-9A-Za-z_-]/g, "-");
  const backupPath = `${statePath}.v1-backup-${suffix}`;
  const temporaryPath = `${statePath}.migration-${suffix}.diagnostic-tmp`;
  const rollbackPath = `${statePath}.migration-${suffix}.rollback-v1`;
  const sourceBytes = operations.readFileSync(statePath);
  const sourceHash = crypto.createHash("sha256").update(sourceBytes).digest("hex");
  const metadataPath = path.join(target, "save.json");
  const reportPath = path.join(target, "migration-report.json");
  const compatibilityPath = path.join(target, "compatibility-report.json");
  let source;
  try {
    operations.copyFileSync(statePath, backupPath, fs.constants.COPYFILE_EXCL);
  } catch (error) {
    throw new SaveMigrationError(`Save migration backup failed: ${error.message}`, { phase: "backup", recoveryPaths: [statePath] });
  }
  try { source = JSON.parse(sourceBytes.toString("utf8")); }
  catch (error) { throw new SaveMigrationError(`Save migration source parse failed: ${error.message}`, { phase: "parse", recoveryPaths: [statePath, backupPath] }); }
  let result;
  try {
    result = MigrationRuntime.migrateSessionV1ToV2(source, { ...context, timestamp, sourceHash, backupPath: path.basename(backupPath) });
    if (!SessionV2.validateSessionV2(result.session).ok) throw new Error("Migrated Session v2 failed validation.");
    if (!Contracts.validateSchema(compatibilityReportSchema, result.compatibilityReport).ok) throw new Error("Compatibility report failed validation.");
    if (Contracts.computeCompatibilityStatus(result.compatibilityReport) !== result.compatibilityReport.status) throw new Error("Compatibility report status is inconsistent.");
    const expected = `${JSON.stringify(result.session, null, 2)}\n`;
    const handle = operations.openSync(temporaryPath, "wx");
    try { operations.writeFileSync(handle, expected, "utf8"); operations.fsyncSync(handle); }
    finally { operations.closeSync(handle); }
    const reread = operations.readFileSync(temporaryPath, "utf8");
    const verified = JSON.parse(reread);
    if (reread !== expected || !SessionV2.validateSessionV2(verified).ok) throw new Error("Temporary migrated save verification failed.");
  } catch (error) {
    if (error instanceof SaveMigrationError) throw error;
    throw new SaveMigrationError(`Save migration preparation failed: ${error.message}`, { phase: "prepare", recoveryPaths: [statePath, backupPath, temporaryPath].filter(file => operations.existsSync(file)) });
  }
  try { operations.renameSync(statePath, rollbackPath); }
  catch (error) { throw new SaveMigrationError(`Save migration commit could not move the original: ${error.message}`, { phase: "commit-original", recoveryPaths: [statePath, backupPath, temporaryPath] }); }
  try { operations.renameSync(temporaryPath, statePath); }
  catch (error) {
    try { operations.renameSync(rollbackPath, statePath); }
    catch (rollbackError) {
      throw new SaveMigrationError(`Save migration rollback requires manual recovery: ${rollbackError.message}`, { phase: "rollback", commitState: "rollback-required", recoveryPaths: [backupPath, rollbackPath, temporaryPath] });
    }
    throw new SaveMigrationError(`Save migration replacement failed and the original was restored: ${error.message}`, { phase: "commit-replacement", recoveryPaths: [statePath, backupPath, temporaryPath] });
  }
  const fileWarnings = [];
  try { operations.rmSync(rollbackPath, { force: true }); }
  catch (error) { fileWarnings.push({ code: "rollback-cleanup-failed", message: error.message, committed: true, recoveryFile: path.basename(rollbackPath) }); }
  let priorMetadata = {};
  if (operations.existsSync(metadataPath)) {
    try { priorMetadata = JSON.parse(operations.readFileSync(metadataPath, "utf8")); }
    catch (error) { fileWarnings.push({ code: "metadata-read-failed", message: error.message, committed: true, recoveryFile: path.basename(metadataPath) }); }
  }
  const currentTurn = result.session.narrative.records.reduce((maximum, record) => Math.max(maximum, Number(record?.turn) || 0), 0);
  const metadata = { ...priorMetadata, world: { id: result.session.worldRef.id, version: result.session.worldRef.version, hash: result.session.worldRef.hash }, currentTurn, currentLocationId: result.session.locationState.currentLocationId || null, currentAreaId: result.session.locationState.currentAreaId || null, stateFormat: result.session.format, stateFormatVersion: result.session.formatVersion, updatedAt: result.session.updatedAt };
  try { const warning = writeJsonArtifact(metadataPath, metadata, operations, suffix); if (warning) fileWarnings.push({ ...warning, artifact: "metadata" }); }
  catch (error) { fileWarnings.push({ code: "metadata-update-failed", message: error.message, committed: true }); }
  let migrationReport = { ...result.migrationReport, outputPath: path.basename(statePath), warnings: [...result.migrationReport.warnings, ...fileWarnings] };
  if (migrationReport.status === "success" && migrationReport.warnings.length) migrationReport.status = "success-with-warnings";
  const reportValidation = Contracts.validateSchema(migrationReportSchema, migrationReport);
  if (!reportValidation.ok) throw new SaveMigrationError("Committed Session v2 has an invalid final migration report.", { phase: "report", commitState: "committed", recoveryPaths: [statePath, backupPath] });
  const persistenceWarnings = [];
  try { const warning = writeJsonArtifact(compatibilityPath, result.compatibilityReport, operations, suffix); if (warning) persistenceWarnings.push({ ...warning, artifact: "compatibility-report" }); }
  catch (error) { persistenceWarnings.push({ code: "compatibility-report-persist-failed", message: error.message, committed: true }); }
  if (persistenceWarnings.length) migrationReport = { ...migrationReport, status: "success-with-warnings", warnings: [...migrationReport.warnings, ...persistenceWarnings] };
  try { const warning = writeJsonArtifact(reportPath, migrationReport, operations, suffix); if (warning) persistenceWarnings.push({ ...warning, artifact: "migration-report" }); }
  catch (error) { persistenceWarnings.push({ code: "migration-report-persist-failed", message: error.message, committed: true }); }
  if (persistenceWarnings.some(warning => warning.code === "migration-report-persist-failed")) migrationReport = { ...migrationReport, status: "success-with-warnings", warnings: [...migrationReport.warnings, persistenceWarnings.at(-1)] };
  return { ...result, migrationReport, fileStatus: { commitState: "committed", warnings: [...fileWarnings, ...persistenceWarnings] } };
}

function uniqueChildId(root, baseId) {
  let candidate = sanitizeLibraryId(baseId);
  let suffix = 2;
  while (fs.existsSync(path.join(root, candidate))) candidate = `${sanitizeLibraryId(baseId).slice(0, 58)}-${suffix++}`;
  return candidate;
}

function rewriteSessionIdentity(directory, sessionId, updatedAt) {
  const statePath = path.join(directory, "state", "game-state.json");
  if (!fs.existsSync(statePath)) return;
  const state = readJson(statePath);
  if (state?.format !== "tas-session") return;
  writeJson(statePath, state.formatVersion === 2 ? { ...state, sessionId, updatedAt } : { ...state, id: sessionId, updatedAt });
}

export function upgradeWorldSave(worldsRoot,savesRoot,saveId,confirmation=null) {
  const {state,metadata}=readSaveSnapshot(savesRoot,saveId);
  if (!SessionV2.isSessionV2(state)) throw new LibraryError(409,'请先以原版载入并保存为当前格式。');
  const ref=state.worldRef;
  const current=resolveWorldDirectory(worldsRoot, ref.id);
  const previous=worldKeyForSave(worldsRoot,current.key,ref);
  if (current.key===previous) throw new LibraryError(409,'已使用当前版本，或找不到原来的世界版本。');
  const report=assessWorldUpgrade(state,resolveWorldDirectory(worldsRoot,previous).target,current.target);
  report.revision=state.revision;
  if (!confirmation) return {report};
  if (!report.compatible || confirmation.hash!==report.to.hash || confirmation.version!==report.to.version
    || confirmation.revision!==report.revision || confirmation.fromHash!==report.from.hash)
    throw new LibraryError(409,'世界或进度有变化，请重新检查兼容性。');
  if (state.narrative.history) assertNarrativeHistoryHead(savesRoot,saveId,state.narrative.history);
  const upgraded=structuredClone(state);
  upgraded.worldRef={...ref,...report.to,key:current.key,title:report.title};
  upgraded.narrative.records=upgraded.narrative.records.map(historyRuntime.withoutRetryPlan);
  if (!SessionV2.validateSessionV2(upgraded).ok) throw new LibraryError(422,'迁移副本未通过会话检查。');
  const save=duplicateSave(savesRoot,saveId,{title:metadata.title+' · '+report.to.version,upgraded});
  return {report,save};
}

export function duplicateSave(savesRoot, saveId, { title = "", upgraded } = {}) {
  const { id, root, target } = directChild(savesRoot, saveId);
  const sourceMetadataPath = path.join(target, "save.json");
  if (!fs.existsSync(sourceMetadataPath)) throw new LibraryError(404, `Unknown save: ${id}`);
  const sourceMetadata = readJson(sourceMetadataPath);
  const copyId = uniqueChildId(root, `${id}-copy`);
  const destination = path.join(root, copyId);
  fs.cpSync(target, destination, { recursive: true, errorOnExist: true });
  const now = new Date().toISOString();
  try {
    if (upgraded) {
      writeJson(path.join(destination,'state','game-state.json'),{...upgraded,sessionId:copyId,updatedAt:now});
      const {id,version,hash}=upgraded.worldRef;
      sourceMetadata.world={id,version,hash};
    } else rewriteSessionIdentity(destination, copyId, now);
    writeJson(path.join(destination, "save.json"), {
      ...sourceMetadata,
      format: sourceMetadata.format || SAVE_FORMAT,
      formatVersion: sourceMetadata.formatVersion || SAVE_FORMAT_VERSION,
      id: copyId,
      title: String(title || `${sourceMetadata.title || id} (copy)`).trim(),
      forkedFrom: sourceMetadata.id || id,
      createdAt: now,
      updatedAt: now
    });
  } catch (error) {
    fs.rmSync(destination, { recursive: true, force: true });
    throw error;
  }
  return summarizeSave(destination, copyId);
}

export function trashSave(savesRoot, saveId) {
  const { id, root, target } = directChild(savesRoot, saveId);
  if (!fs.existsSync(path.join(target, "save.json"))) throw new LibraryError(404, `Unknown save: ${id}`);
  const trashRoot = path.join(root, ".trash");
  fs.mkdirSync(trashRoot, { recursive: true });
  const trashId = `${id}--${Date.now()}`;
  const destination = path.join(trashRoot, trashId);
  fs.renameSync(target, destination);
  return { ...summarizeSave(destination, trashId, { trashed: true }), originalId: id };
}

export function restoreSave(savesRoot, trashId) {
  const root = ensureRoot(savesRoot);
  const trashRoot = path.join(root, ".trash");
  const safeTrashId = path.basename(String(trashId || ""));
  if (!safeTrashId || safeTrashId !== String(trashId) || safeTrashId.startsWith(".")) throw new LibraryError(400, "Invalid trash entry.");
  const source = path.join(trashRoot, safeTrashId);
  const metadataPath = path.join(source, "save.json");
  if (!fs.existsSync(metadataPath)) throw new LibraryError(404, `Unknown trash entry: ${safeTrashId}`);
  const metadata = readJson(metadataPath);
  const preferredId = sanitizeLibraryId(metadata.id || safeTrashId.split("--")[0], "restored-save");
  const restoredId = fs.existsSync(path.join(root, preferredId)) ? uniqueChildId(root, `${preferredId}-restored`) : preferredId;
  const destination = path.join(root, restoredId);
  fs.renameSync(source, destination);
  const now = new Date().toISOString();
  try {
    rewriteSessionIdentity(destination, restoredId, now);
    writeJson(path.join(destination, "save.json"), {
      ...metadata,
      id: restoredId,
      updatedAt: now
    });
  } catch (error) {
    if (fs.existsSync(destination) && !fs.existsSync(source)) fs.renameSync(destination, source);
    throw error;
  }
  return summarizeSave(destination, restoredId);
}

export function libraryStatus({ worldsRoot, savesRoot }) {
  const worldResult = listWorlds(worldsRoot);
  const saveResult = listSaves(savesRoot);
  return {
    ok: true,
    deterministic: true,
    roots: { worlds: "worlds/", saves: "saves/" },
    counts: {
      worlds: worldResult.worlds.length,
      worldTrash: worldResult.trash.length,
      saves: saveResult.saves.length,
      trash: saveResult.trash.length
    }
  };
}


export function readWorldTranslations(worldsRoot, reference) {
  const { target } = resolveWorldDirectory(worldsRoot, reference);
  const directory = path.join(target, 'translations');
  if (fs.existsSync(directory) && fs.lstatSync(directory).isSymbolicLink()) throw new LibraryError(400, 'Translation directory must be local.');
  const file = path.join(directory, 'dictionary.json');
  if (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink()) throw new LibraryError(400, 'Translation file must be local.');
  return fs.existsSync(file) ? { exists: true, ...readJson(file) } : { exists: false, version: 1, entries: [] };
}

export function updateWorldTranslations(worldsRoot, reference, payload) {
  const previous = readWorldTranslations(worldsRoot, reference);
  const entries = payload?.entries || [];
  const remove = payload?.remove || [];
  if (!Array.isArray(entries) || entries.length > 10000 || !Array.isArray(remove) || remove.length > 10000) throw new LibraryError(400, 'Invalid dictionary update.');
  const { target } = resolveWorldDirectory(worldsRoot, reference);
  const worldId = readJson(path.join(target, 'manifest.json')).id;
  const rows = new Map(previous.entries.map(row => [row.id, row]));
  for (const row of entries) {
    let scope;
    try { scope = JSON.parse(row.scope); } catch { throw new LibraryError(400, 'Invalid translation scope.'); }
    if (typeof scope !== 'string' || !['world:' + worldId, 'world:' + reference].some(base => scope === base || scope.startsWith(base + ':session:'))
      || typeof row.id !== 'string' || !['en', 'zh-CN'].includes(row.language) || !['name', 'text'].includes(row.kind)
      || typeof row.source !== 'string' || row.source.length > 24000 || typeof row.text !== 'string' || row.text.length > 48000) throw new LibraryError(400, 'Invalid translation entry.');
    rows.set(row.id, { id: row.id, scope: row.scope, language: row.language, kind: row.kind, source: row.source, text: row.text, used: Number(row.used) || 0 });
  }
  remove.forEach(id => rows.delete(id));
  const directory = path.join(target, 'translations');
  fs.mkdirSync(directory, { recursive: true });
  const temporary = path.join(directory, 'dictionary-' + crypto.randomUUID() + '.tmp');
  fs.writeFileSync(temporary, JSON.stringify({ version: 1, entries: [...rows.values()] }, null, 2), 'utf8');
  fs.renameSync(temporary, path.join(directory, 'dictionary.json'));
  return { count: rows.size };
}

export function resolveWorldResourceIcons(worldsRoot, reference) {
  const { target } = resolveWorldDirectory(worldsRoot, reference);
  const world = new WorldPackage(target);
  return {
    target, id: world.manifest.id,
    resources: entitiesByKind(world, 'resource').map(entity => ({
      id: String(entity.source?.sourceId || entity.id).trim().replace(/^resource:/, ''),
      name: String(entity.name || '').trim(),
      description: String(entity.data?.usageInstructions || entity.data?.description || '').trim()
    }))
  };
}
