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
const stringLiteralExtensions = new Set(['.cjs', '.js', '.json', '.mjs']);
const allowedEscapedTextLookalikes = new Set([String.raw`T:\n-`]);
const regexPrefixKeywords = new Set([
  'await', 'case', 'delete', 'do', 'else', 'in', 'instanceof', 'new',
  'return', 'throw', 'typeof', 'void', 'yield'
]);
const rawAbsolutePathPattern = /(?<![A-Z0-9])(?:[A-Z]:[\\/](?![\\/])[^\s"'`<>|),;\]}]+|\\\\[A-Z0-9][^\\\s"'`<>|]*\\[A-Z0-9][^\s"'`<>|),;\]}]*|\/(?:tmp|home|Users)(?:\/[^\s"'`<>),;\]}]+)+)/gim;
const privateAttachmentPattern = /\.private[\\/][^\s"'`]+\.(?:gif|jpe?g|pdf|png|webp)/i;

function decodeStringLiteral(raw, quote) {
  let value = '';
  for (let index = 0; index < raw.length; index += 1) {
    const character = raw[index];
    if (character !== '\\' || index + 1 >= raw.length) {
      value += character;
      continue;
    }
    const escaped = raw[index + 1];
    index += 1;
    if (escaped === '\\' || escaped === quote || (quote === '`' && escaped === '`')) {
      value += escaped;
      continue;
    }
    const controls = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', 0: '\0' };
    if (Object.hasOwn(controls, escaped)) {
      value += controls[escaped];
      continue;
    }
    if (escaped === 'x' && /^[0-9a-f]{2}$/i.test(raw.slice(index + 1, index + 3))) {
      value += String.fromCodePoint(Number.parseInt(raw.slice(index + 1, index + 3), 16));
      index += 2;
      continue;
    }
    if (escaped === 'u' && /^[0-9a-f]{4}$/i.test(raw.slice(index + 1, index + 5))) {
      value += String.fromCodePoint(Number.parseInt(raw.slice(index + 1, index + 5), 16));
      index += 4;
      continue;
    }
    value += escaped;
  }
  return value;
}

export class LexicalAmbiguityError extends SyntaxError {
  constructor(kind, offset) {
    super(`lexical ambiguity: unterminated ${kind} at offset ${offset}`);
    this.name = 'LexicalAmbiguityError';
    this.code = 'LEXICAL_AMBIGUITY';
  }
}

function regexCanStartAfterWord(word) {
  return regexPrefixKeywords.has(word);
}

export function extractStringLiteralValues(content, extension = '.js') {
  const source = String(content ?? '');
  const values = [];
  const jsonMode = extension === '.json';
  let index = 0;

  function readQuotedString(quote) {
    const start = index;
    let raw = '';
    index += 1;
    while (index < source.length) {
      const character = source[index];
      if (character === '\\' && index + 1 < source.length) {
        raw += character + source[index + 1];
        index += 2;
        continue;
      }
      if (character === '\n' || character === '\r') {
        throw new LexicalAmbiguityError('string literal', start);
      }
      if (character === quote) {
        index += 1;
        values.push(decodeStringLiteral(raw, quote));
        return;
      }
      raw += character;
      index += 1;
    }
    throw new LexicalAmbiguityError('string literal', start);
  }

  function skipLineComment() {
    index += 2;
    while (index < source.length && source[index] !== '\n' && source[index] !== '\r') index += 1;
  }

  function skipBlockComment() {
    const start = index;
    const end = source.indexOf('*/', index + 2);
    if (end === -1) throw new LexicalAmbiguityError('block comment', start);
    index = end + 2;
  }

  function skipRegularExpression() {
    const start = index;
    let inCharacterClass = false;
    index += 1;
    while (index < source.length) {
      const character = source[index];
      if (character === '\n' || character === '\r') {
        throw new LexicalAmbiguityError('regular expression', start);
      }
      if (character === '\\') {
        if (index + 1 >= source.length) throw new LexicalAmbiguityError('regular expression', start);
        index += 2;
        continue;
      }
      if (character === '[') inCharacterClass = true;
      else if (character === ']') inCharacterClass = false;
      else if (character === '/' && !inCharacterClass) {
        index += 1;
        while (/[A-Z]/i.test(source[index] || '')) index += 1;
        return;
      }
      index += 1;
    }
    throw new LexicalAmbiguityError('regular expression', start);
  }

  function readTemplate() {
    const start = index;
    let raw = '';
    index += 1;
    while (index < source.length) {
      const character = source[index];
      if (character === '\\') {
        if (index + 1 >= source.length) throw new LexicalAmbiguityError('template literal', start);
        raw += character + source[index + 1];
        index += 2;
        continue;
      }
      if (character === '`') {
        values.push(decodeStringLiteral(raw, '`'));
        index += 1;
        return;
      }
      if (character === '$' && source[index + 1] === '{') {
        values.push(decodeStringLiteral(raw, '`'));
        raw = '';
        index += 2;
        scanCode(true);
        continue;
      }
      raw += character;
      index += 1;
    }
    throw new LexicalAmbiguityError('template literal', start);
  }

  function scanCode(stopAtTemplateBrace = false) {
    let expectExpression = true;
    let braceDepth = 0;
    while (index < source.length) {
      const character = source[index];
      if (/\s/.test(character)) {
        index += 1;
        continue;
      }
      if (character === '/' && source[index + 1] === '/') {
        skipLineComment();
        continue;
      }
      if (character === '/' && source[index + 1] === '*') {
        skipBlockComment();
        continue;
      }
      if (character === '"' || (!jsonMode && character === "'")) {
        readQuotedString(character);
        expectExpression = false;
        continue;
      }
      if (!jsonMode && character === '`') {
        readTemplate();
        expectExpression = false;
        continue;
      }
      if (!jsonMode && character === '/') {
        if (expectExpression) {
          skipRegularExpression();
          expectExpression = false;
        } else {
          index += source[index + 1] === '=' ? 2 : 1;
          expectExpression = true;
        }
        continue;
      }
      if (/[A-Z_$]/i.test(character)) {
        const start = index;
        while (/[A-Z0-9_$]/i.test(source[index] || '')) index += 1;
        expectExpression = regexCanStartAfterWord(source.slice(start, index));
        continue;
      }
      if (/[0-9]/.test(character)) {
        while (/[A-Z0-9_.]/i.test(source[index] || '')) index += 1;
        expectExpression = false;
        continue;
      }
      if (character === '{') {
        braceDepth += 1;
        expectExpression = true;
        index += 1;
        continue;
      }
      if (character === '}') {
        if (stopAtTemplateBrace && braceDepth === 0) {
          index += 1;
          return;
        }
        braceDepth = Math.max(0, braceDepth - 1);
        expectExpression = false;
        index += 1;
        continue;
      }
      if (character === ')' || character === ']') expectExpression = false;
      else if (character === '.' || (character === '+' && source[index + 1] === '+')
        || (character === '-' && source[index + 1] === '-')) expectExpression = false;
      else expectExpression = true;
      index += 1;
    }
    if (stopAtTemplateBrace) throw new LexicalAmbiguityError('template expression', index);
  }

  scanCode();
  return values;
}

export function extractRawAbsolutePathCandidates(content) {
  return [...String(content ?? '').matchAll(rawAbsolutePathPattern)].map(match => match[0]);
}

export function isDangerousAbsolutePath(candidate) {
  const value = String(candidate ?? '').trim();
  if (!value || allowedEscapedTextLookalikes.has(value)) return false;
  return /^[A-Z]:[\\/](?![\\/])[^\s"'`<>|]+$/i.test(value)
    || /^\\\\[^\\/\s]+\\[^\\/\s]+(?:\\[^\s"'`<>|]+)*$/.test(value)
    || /^\/(?:tmp|home|Users)(?:\/[^/\s"'`<>]+)+$/i.test(value);
}

export function findDangerousAbsolutePaths(content, extension = '') {
  const source = String(content ?? '');
  const stringValues = stringLiteralExtensions.has(extension)
    ? extractStringLiteralValues(source, extension)
    : [];
  const candidates = extractRawAbsolutePathCandidates(source);
  for (const value of stringValues) candidates.push(...extractRawAbsolutePathCandidates(value));
  return [...new Set(candidates.filter(isDangerousAbsolutePath))];
}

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
      let absolutePaths = [];
      try {
        absolutePaths = findDangerousAbsolutePaths(content, path.extname(lowerName));
      } catch (error) {
        if (error?.code !== 'LEXICAL_AMBIGUITY') throw error;
        errors.push(`${error.message}: ${relativePath}`);
      }
      for (const candidate of absolutePaths) {
        const label = candidate.startsWith('\\\\')
          ? 'UNC path'
          : candidate.startsWith('/') ? 'Unix private path' : 'Windows drive path';
        errors.push(`${label}: ${relativePath}`);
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
