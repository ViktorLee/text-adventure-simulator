import fs from "node:fs";
import path from "node:path";

import { convertExternalWorld, validateWorldPackage } from "./import-external-world.mjs";
import { WorldPackage } from "./world-package.mjs";

const SAVE_FORMAT = "tas-save";
const SAVE_FORMAT_VERSION = 1;
const MAX_IMPORT_CHARACTERS = 48 * 1024 * 1024;

export class LibraryError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = "LibraryError";
    this.statusCode = statusCode;
  }
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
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
  const safeId = sanitizeLibraryId(id);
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
    return {
      key: directoryName,
      id: manifest.id || directoryName,
      title: manifest.title || directoryName,
      worldVersion: manifest.worldVersion || "—",
      language: manifest.language || "und",
      packageFormatVersion: manifest.packageFormatVersion ?? null,
      sourceFormat: manifest.source?.format || "unknown",
      counts: manifest.counts || {},
      status: ready ? "ready" : "review",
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
  const worlds = fs.readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith("."))
    .map(entry => summarizeWorldDirectory(path.join(root, entry.name), entry.name))
    .filter(Boolean)
    .sort((left, right) => left.title.localeCompare(right.title, "en"));
  return { root, worlds };
}

export function getWorldDetails(worldsRoot, worldId) {
  const { key, target } = resolveWorldDirectory(worldsRoot, worldId);
  try {
    const world = new WorldPackage(target);
    const kinds = Object.entries(world.idsByKind)
      .map(([kind, ids]) => ({ kind, count: ids.length }))
      .sort((left, right) => right.count - left.count || left.kind.localeCompare(right.kind, "en"));
    const storyStarts = (world.manifest.entryPoints?.storyStartIds || [])
      .map(storyId => world.getEntity(storyId))
      .filter(Boolean)
      .map(entity => ({ id: entity.id, name: entity.name }));
    const namedRealm = world.searchEntities(world.manifest.title || world.manifest.id || "", { kinds: ["realm"], limit: 10 })
      .find((entity) => String(entity.name).toLocaleLowerCase("en") === String(world.manifest.title || world.manifest.id).toLocaleLowerCase("en"));
    const fallbackRealmId = world.idsByKind.realm?.[0];
    const descriptionEntity = namedRealm || (fallbackRealmId ? world.getEntity(fallbackRealmId) : null);
    return {
      ...summarizeWorldDirectory(target, key),
      manifest: world.manifest,
      description: descriptionEntity?.content?.publicSummary || "",
      cover: null,
      kinds,
      storyStarts
    };
  } catch (error) {
    if (error instanceof LibraryError) throw error;
    throw new LibraryError(422, `Unable to open world ${worldId}: ${error.message}`);
  }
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
  return { key, id: result.manifest?.id || key, ok: result.ok, errors: result.errors, manifest: result.manifest || null };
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
  if (typeof sourceText !== "string" || !sourceText.trim()) throw new LibraryError(400, "A External JSON file is required.");
  if (sourceText.length > MAX_IMPORT_CHARACTERS) throw new LibraryError(413, "External source is too large for the local importer.");
  let source;
  try { source = JSON.parse(sourceText); }
  catch { throw new LibraryError(400, "The selected file is not valid JSON."); }
  if (!Number.isInteger(source?.heroesVersion)) throw new LibraryError(400, "External source must contain an integer heroesVersion.");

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
  fs.mkdirSync(importDirectory, { recursive: true });
  fs.writeFileSync(sourcePath, sourceText, "utf8");
  try {
    const converted = convertExternalWorld({
      sourcePath,
      outputPath: target,
      id: safeId,
      title: resolvedTitle,
      worldVersion: String(worldVersion || "0.1.0").trim(),
      language: String(language || "en").trim(),
      refresh: Boolean(refresh),
      allowOutside: true
    });
    const validation = validateWorldPackage(target, { allowOutside: true });
    if (!validation.ok) throw new LibraryError(422, `Converted world failed validation: ${validation.errors.join("; ")}`);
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
      currentTurn: metadata.currentTurn ?? metadata.turn ?? null,
      currentLocationId: metadata.currentLocationId || metadata.location?.id || null,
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

export function writeSaveSnapshot(savesRoot, {
  id,
  title,
  worldId,
  worldVersion = null,
  currentTurn = null,
  currentLocationId = null,
  state
}) {
  if (!state || typeof state !== "object" || Array.isArray(state)) throw new LibraryError(400, "Save state must be an object.");
  const targetInfo = directChild(savesRoot, id || "current-save");
  const metadataPath = path.join(targetInfo.target, "save.json");
  let previous = null;
  if (fs.existsSync(metadataPath)) {
    try { previous = readJson(metadataPath); }
    catch { throw new LibraryError(422, `Existing save ${targetInfo.id} has invalid metadata.`); }
  }
  const now = new Date().toISOString();
  const resolvedTitle = String(title || previous?.title || targetInfo.id).trim() || targetInfo.id;
  const resolvedTurn = currentTurn === null || currentTurn === undefined || currentTurn === ""
    ? null
    : Number.isFinite(Number(currentTurn)) ? Number(currentTurn) : null;
  const metadata = {
    format: SAVE_FORMAT,
    formatVersion: SAVE_FORMAT_VERSION,
    id: targetInfo.id,
    title: resolvedTitle,
    world: { id: String(worldId || previous?.world?.id || "unknown-world"), version: worldVersion || previous?.world?.version || null },
    currentTurn: resolvedTurn,
    currentLocationId: currentLocationId ? String(currentLocationId) : null,
    createdAt: previous?.createdAt || now,
    updatedAt: now
  };
  writeJson(path.join(targetInfo.target, "state", "game-state.json"), state);
  writeJson(metadataPath, metadata);
  return summarizeSave(targetInfo.target, targetInfo.id);
}

export function readSaveSnapshot(savesRoot, saveId) {
  const { id, target } = directChild(savesRoot, saveId);
  const metadataPath = path.join(target, "save.json");
  const statePath = path.join(target, "state", "game-state.json");
  if (!fs.existsSync(metadataPath) || !fs.existsSync(statePath)) throw new LibraryError(404, `Unknown or incomplete save: ${id}`);
  return { metadata: readJson(metadataPath), state: readJson(statePath) };
}

function uniqueChildId(root, baseId) {
  let candidate = sanitizeLibraryId(baseId);
  let suffix = 2;
  while (fs.existsSync(path.join(root, candidate))) candidate = `${sanitizeLibraryId(baseId).slice(0, 58)}-${suffix++}`;
  return candidate;
}

export function duplicateSave(savesRoot, saveId, { title = "" } = {}) {
  const { id, root, target } = directChild(savesRoot, saveId);
  const sourceMetadataPath = path.join(target, "save.json");
  if (!fs.existsSync(sourceMetadataPath)) throw new LibraryError(404, `Unknown save: ${id}`);
  const sourceMetadata = readJson(sourceMetadataPath);
  const copyId = uniqueChildId(root, `${id}-copy`);
  const destination = path.join(root, copyId);
  fs.cpSync(target, destination, { recursive: true, errorOnExist: true });
  const now = new Date().toISOString();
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
  writeJson(path.join(destination, "save.json"), {
    ...metadata,
    id: restoredId,
    updatedAt: new Date().toISOString()
  });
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
      saves: saveResult.saves.length,
      trash: saveResult.trash.length
    }
  };
}
