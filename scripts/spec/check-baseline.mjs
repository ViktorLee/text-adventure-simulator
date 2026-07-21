import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

const root = path.resolve(process.argv[2] || '.');
const baselineTag = 'v0.8.0';
const frozenCommit = '4e78687fb03f558e5916b58f8cca274f3f6f4b20';
const hashes = {
  'src/app.js':'015feb26a43a233f47b3bdf9033e68fb576409d475ec3cacd618c5ba128eb835',
  'src/gm-runtime.js':'3c992a7c04f35244f798b4a391793d39c3ffa12c6832f0adb1a3cbf321c5c042',
  'src/session-runtime.js':'6563e619d69ee96815a8c0dadfd8038ef9a3ba5b201691d424267cfa008ef365'
};
const failures = [];

function git(args, options = {}) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: options.encoding ?? null,
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

try {
  const tagCommit = git(['rev-parse', `${baselineTag}^{commit}`], { encoding: 'utf8' }).trim();
  if (tagCommit !== frozenCommit) failures.push(`${baselineTag} points to ${tagCommit}, expected ${frozenCommit}`);
} catch (error) {
  failures.push(`cannot resolve ${baselineTag}: ${error.stderr?.toString('utf8').trim() || error.message}`);
}

const ancestry = spawnSync('git', ['merge-base', '--is-ancestor', frozenCommit, 'HEAD'], {
  cwd: root,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe']
});
if (ancestry.error) failures.push(`cannot check baseline ancestry: ${ancestry.error.message}`);
else if (ancestry.status !== 0) failures.push(`${frozenCommit} is not an ancestor of current HEAD`);

for (const [rel, expected] of Object.entries(hashes)) {
  try {
    const content = git(['show', `${frozenCommit}:${rel}`]);
    const actual = crypto.createHash('sha256').update(content).digest('hex');
    if (actual !== expected) failures.push(`${rel} baseline changed (${actual})`);
  } catch (error) {
    failures.push(`cannot read ${rel} from ${frozenCommit}: ${error.stderr?.toString('utf8').trim() || error.message}`);
  }
}
if (failures.length) {
  console.error('baseline mismatch:\n' + failures.map(x=>`- ${x}`).join('\n'));
  process.exit(1);
}
console.log(`${baselineTag} baseline tag, ancestry and protected source hashes match.`);
