import { importedAsset } from './source-layout.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const manifest = dir => JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
const folder = root => path.join(root,'.versions');
export const isRevisionKey = key => /^tas-ver-[a-f0-9-]{36}$/.test(key);

export function revisionDirectory(root, key) {
  if (!isRevisionKey(key)) return null;
  const parent = folder(root);
  const target = path.join(parent,key);
  if (!fs.existsSync(target)) return null;
  if (fs.lstatSync(parent).isSymbolicLink() || fs.lstatSync(target).isSymbolicLink()) throw Error('Invalid world revision directory.');
  return target;
}

export function identity(m) {
  return {id:m.id,version:String(m.worldVersion),hash:m.source?.canonicalSha256 || m.source?.byteSha256};
}

function matches(m, ref) {
  const actual = identity(m);
  return actual.id === ref.id && actual.version === ref.version && actual.hash === ref.hash;
}

// Only a matching, installed world can select one of its own previous revisions.
export function pinnedKey(root, key, ref) {
  if (!ref?.id || !ref.version || !ref.hash || isRevisionKey(key) || path.basename(key)!==key || key.startsWith('.')) return key;
  const current = path.join(root,key);
  if (!fs.existsSync(path.join(current,'manifest.json'))) return key;
  const active = manifest(current);
  if (active.id !== ref.id || matches(active,ref)) return key;
  const parent = folder(root);
  if (!fs.existsSync(parent)) return key;
  for (const name of fs.readdirSync(parent)) {
    const dir = revisionDirectory(root,name);
    if (!dir) continue;
    try {
      if (matches(manifest(dir),ref)) return name;
    } catch { /* Ignore incomplete revisions. The caller still checks identity. */ }
  }
  return key;
}

export function copyLocalLayers(current, staged) {
  for (const name of ['overrides','translations','presentation']) {
    const from = path.join(current,name);
    if (fs.existsSync(from)) fs.cpSync(from,path.join(staged,name),{recursive:true});
  }
}

// Staging and the installed package share a volume. Never destroy a previous release.
export function publishWorld(staged,target,expected) {
  const root = path.dirname(target);
  const lock = path.join(root,'.world-update.lock');
  const fd = fs.openSync(lock,'wx');
  try {
    if (!expected) {
      if (fs.existsSync(target)) throw Error('World already exists. Reload before updating.');
      fs.renameSync(staged,target);
      return null;
    }
    if (fs.lstatSync(target).isSymbolicLink() || !matches(manifest(target),identity(expected)) || manifest(staged).id !== expected.id)
      throw Error('World changed during conversion. Reload and retry.');
    const parent = folder(root);
    fs.mkdirSync(parent,{recursive:true});
    if (fs.lstatSync(parent).isSymbolicLink()) throw Error('Invalid revision storage.');
    const backup = path.join(parent,'tas-ver-'+randomUUID());
    fs.renameSync(target,backup);
    try { fs.renameSync(staged,target); }
    catch (error) {
      if (!fs.existsSync(target)) fs.renameSync(backup,target);
      throw error;
    }
    return backup;
  } finally { fs.closeSync(fd); fs.unlinkSync(lock); }
}

function catalog(dir) {
  const read = name=>JSON.parse(fs.readFileSync(path.join(dir,'indexes',name),'utf8'));
  const ids=new Set(Object.values(read('by-kind.json')).flat());
  const file = path.basename(importedAsset(path.join(dir, 'indexes'), '-identities.json'));
  const rows=fs.existsSync(path.join(dir,'indexes',file)) ? read(file) : [];
  const labels=new Map(rows.map(r=>[r.id,r.key]));
  const kinds={locations:'location',regions:'region',realms:'realm',npcs:'npc',quests:'quest-template',
    storyStarts:'story-start',areas:'area',skills:'skill',abilities:'ability',traits:'trait',
    narrativeEvents:'narrative-event',itemTypes:'item-type',triggers:'trigger',questTriggers:'quest-trigger',resourceSettings:'resource',
    factions:'faction',npcTypes:'npc-type',gameModes:'game-mode',traitCategories:'trait-category'};
  const original = new Map();
  for (const r of rows) {
    if (!Object.hasOwn(kinds,r.section)) continue;
    const key = kinds[r.section]+':'+(r.parent ? labels.get(r.parent)+'::' : '')+r.key;
    original.set(key,r.id);
  }
  return {ids,original};
}

// Check references in live state only. Audit receipts, prior prose and memories stay historical.
export function assessWorldUpgrade(state, from, to) {
  const old=catalog(from), next=catalog(to);
  const target=manifest(to);
  const conflicts=new Set();
  if (!target.compatibility?.mountable) conflicts.add('目标世界暂时无法载入');
  if (!matches(manifest(from),state.worldRef) || target.id!==state.worldRef.id) conflicts.add('找不到匹配的来源版本');
  if (state.encounter?.status==='active') conflicts.add('请在遭遇结束后迁移');
  function check(id) {
    if (!id || !old.ids.has(id)) return;
    if (!next.ids.has(id)) conflicts.add(id);
    else if (old.original.has(id) && next.original.has(id) && old.original.get(id)!==next.original.get(id))
      conflicts.add(id+' (来源身份变化)');
  }
  function visit(value) {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value!=='object') return;
    for (const [key,item] of Object.entries(value)) {
      if (typeof item==='string' && /id$|Ref$/i.test(key)) check(item);
      else if (Array.isArray(item) && (/Ids$/.test(key) || key==='worldGrants')) item.forEach(check);
      else if (typeof item==='object') visit(item);
    }
  }
  check(state.worldRef.storyStartId);
  for (const key of Object.keys(state.locationState?.sessionAreaOverlays || {})) check(key);
  for (const [key,value] of Object.entries(state.triggerState?.storage || {})) {
    if (value===true && key.startsWith('tas:known:npc:')) check(key.slice('tas:known:'.length));
  }
  for (const part of ['player','actorInstances','party','groundItems','softProps','locationState','scene','triggerState','quests','sceneEvents']) visit(state[part]);
  const missing = [...conflicts];
  return {from:identity(manifest(from)),to:identity(target),title:target.title,compatible:!missing.length,
    missing:missing.slice(0,20),conflictCount:missing.length,added:[...next.ids].filter(id=>!old.ids.has(id)).length};
}
