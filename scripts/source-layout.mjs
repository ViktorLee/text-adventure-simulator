import fs from 'node:fs';
import path from 'node:path';

// Older imports retain their original namespace in the manifest.
export function sourceName(source) {
  const name = source?.format;
  return typeof name === 'string' && /^[a-z][a-z0-9_-]{0,48}$/i.test(name) ? name : 'external';
}

export function provenanceFile(root, source) {
  const version = Number(source?.heroesVersion);
  return path.join(root, 'provenance', sourceName(source) + '-v' + version, 'manifest.json');
}

export function importedAsset(folder, suffix) {
  const current = path.join(folder, 'external' + suffix);
  if (fs.existsSync(current) || !fs.existsSync(folder)) return current;
  const matches = fs.readdirSync(folder, {withFileTypes:true})
    .filter(entry => entry.isFile() && entry.name.endsWith(suffix));
  return matches.length === 1 ? path.join(folder, matches[0].name) : current;
}
