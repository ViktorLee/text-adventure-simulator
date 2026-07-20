import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const forbiddenNames = new Set(['.git','.cache','.private','.env.local','node_modules']);
const forbiddenSegments = [path.sep + 'saves' + path.sep, path.sep + 'worlds' + path.sep];
const textExtensions = new Set(['.md','.txt','.json','.js','.mjs','.html','.css','.ps1','.bat','.yaml','.yml']);
const errors = [];

function walk(dir) {
  for (const ent of fs.readdirSync(dir,{withFileTypes:true})) {
    const full = path.join(dir,ent.name);
    const rel = path.relative(root,full);
    if (forbiddenNames.has(ent.name)) errors.push(`forbidden: ${rel}`);
    if (forbiddenSegments.some(s => (path.sep + rel + (ent.isDirectory()?path.sep:'')).includes(s))) errors.push(`local data: ${rel}`);
    if (ent.isDirectory()) { walk(full); continue; }
    if (textExtensions.has(path.extname(ent.name).toLowerCase())) {
      const content = fs.readFileSync(full,'utf8');
      if (/[A-Z]:\\(?:Users|Codex Projects)\\/i.test(content)) errors.push(`absolute Windows path: ${rel}`);
      if (/\.private\//i.test(content) && !rel.includes('engineering')) errors.push(`private path reference: ${rel}`);
    }
  }
}
walk(root);
if (errors.length) { console.error(errors.map(e=>`- ${e}`).join('\n')); process.exit(1); }
console.log('release tree passes forbidden-path scan.');
