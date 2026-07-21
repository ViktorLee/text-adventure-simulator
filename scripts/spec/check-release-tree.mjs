import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const forbiddenNames = new Set([
  '.git', '.cache', '.private', '.vite', '__pycache__', 'dist',
  'node_modules', 'saves', 'sessions', 'worlds'
]);
const forbiddenExtensions = new Set(['.bak', '.log', '.tmp', '.zip']);
const textExtensions = new Set([
  '.bat', '.cjs', '.css', '.html', '.js', '.json', '.md', '.mjs',
  '.ps1', '.txt', '.yaml', '.yml'
]);
const absolutePathPatterns = [
  {
    label: 'Windows drive path',
    pattern: /(?<![A-Z0-9])[A-Z]:\\(?!\\)[^\s"'`<>|]+/im,
    excludeExtensions: ['.json']
  },
  { label: 'Windows drive path', pattern: /(?<![A-Z0-9])[A-Z]:\/(?!\/)[^\s"'`<>|]+/im },
  {
    label: 'Windows drive path',
    pattern: /(?<![A-Z0-9])[A-Z]:\\\\(?!\\)(?:(?:[^\\\s"'`<>|/:]+\\\\)+[^\\\s"'`<>|/:]+|[^\\\s"'`<>|/:]+\.[A-Z0-9]{1,16})(?=$|[\s"'`),;\]}])/im
  },
  {
    label: 'Windows drive path',
    pattern: /(?<![A-Z0-9])[A-Z]:\\\\(?!\\)[^\\\s"'`<>|/:]+(?=$|[\s"'`),;\]}])/im,
    extensions: ['.json']
  },
  { label: 'UNC path', pattern: /(?:^|[\s"'`(=:])\\\\[A-Z0-9][^\\\s"'`<>|]*\\[A-Z0-9][^\\\s"'`<>|]*(?:\\[^\s"'`<>|]+)*/im },
  { label: 'Unix private path', pattern: /\/(?:tmp|home|Users)(?:\/[^\s"'`<>]+)+/ }
];
const privateAttachmentPattern = /\.private[\\/][^\s"'`]+\.(?:gif|jpe?g|pdf|png|webp)/i;

function normalizeRelative(relativePath) {
  return relativePath.split(path.sep).join('/');
}

export function scanReleaseTree(rootDirectory) {
  const root = path.resolve(rootDirectory);
  const errors = [];

  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    return [`release root is not a directory: ${root}`];
  }

  function walk(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      const relativePath = normalizeRelative(path.relative(root, fullPath));
      const lowerName = entry.name.toLowerCase();

      if (entry.isSymbolicLink()) {
        errors.push(`symbolic link: ${relativePath}`);
        continue;
      }
      if (forbiddenNames.has(lowerName)) errors.push(`forbidden path: ${relativePath}`);
      if (lowerName.startsWith('.env')) errors.push(`environment file: ${relativePath}`);
      if (!entry.isDirectory() && forbiddenExtensions.has(path.extname(lowerName))) {
        errors.push(`generated artifact: ${relativePath}`);
      }
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!textExtensions.has(path.extname(lowerName))) continue;

      const content = fs.readFileSync(fullPath, 'utf8');
      for (const { label, pattern, extensions, excludeExtensions } of absolutePathPatterns) {
        if (extensions && !extensions.includes(path.extname(lowerName))) continue;
        if (excludeExtensions?.includes(path.extname(lowerName))) continue;
        if (pattern.test(content)) errors.push(`${label}: ${relativePath}`);
      }
      if (privateAttachmentPattern.test(content)) {
        errors.push(`private attachment reference: ${relativePath}`);
      }
    }
  }

  walk(root);
  return [...new Set(errors)].sort();
}

export function assertReleaseTree(rootDirectory) {
  const errors = scanReleaseTree(rootDirectory);
  if (errors.length) throw new Error(errors.map(error => `- ${error}`).join('\n'));
}

const invokedDirectly = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  const root = path.resolve(process.argv[2] || '.');
  try {
    assertReleaseTree(root);
    console.log(`release tree passes privacy scan: ${root}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
