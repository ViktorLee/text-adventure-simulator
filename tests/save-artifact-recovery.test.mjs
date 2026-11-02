import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readSaveSnapshot, writeSaveSnapshot } from '../scripts/library-manager.mjs';

for (const mode of ['success', 'install-failure', 'double-failure']) {
  test(`save artifact transaction preserves recoverable bytes: ${mode}`, t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tas-save-artifacts-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const input = { id: 'fixture-slot', worldId: 'world:fixture', title: 'Old save', state: { turn: 1 } };
    writeSaveSnapshot(root, input);
    const directory = path.join(root, input.id);
    const statePath = path.join(directory, 'state', 'game-state.json');
    const metadataPath = path.join(directory, 'save.json');
    const originalState = fs.readFileSync(statePath);
    const originalMetadata = fs.readFileSync(metadataPath);
    const rename = fs.renameSync;
    let installFailed = false;
    let restoreFailed = false;
    if (mode !== 'success') {
      t.mock.method(fs, 'renameSync', (source, target) => {
        if (target === metadataPath && !String(source).endsWith('.rollback')) {
          installFailed = true;
          throw new Error('injected metadata installation failure');
        }
        if (mode === 'double-failure' && target === statePath && String(source).endsWith('.rollback')) {
          restoreFailed = true;
          throw new Error('injected state recovery failure');
        }
        return rename(source, target);
      });
    }
    let failure;
    try {
      writeSaveSnapshot(root, { ...input, title: 'New save', state: { turn: 2 } });
    } catch (error) { failure = error; }
    finally { t.mock.restoreAll(); }

    if (mode === 'success') {
      assert.equal(failure, undefined);
      assert.equal(readSaveSnapshot(root, input.id).state.turn, 2);
      assert.equal(readSaveSnapshot(root, input.id).metadata.title, 'New save');
    } else {
      assert.equal(installFailed, true);
      assert.match(failure.message, /metadata installation failure/);
      assert.deepEqual(fs.readFileSync(metadataPath), originalMetadata);
      if (mode === 'double-failure') {
        assert.equal(restoreFailed, true);
        assert.match(failure.message, /state recovery failure/);
        assert.equal(failure.recoveryFailures.length, 1);
        const retained = failure.recoveryFailures[0];
        assert.equal(retained.targetPath, statePath);
        assert.ok(failure.publicDetail.includes(retained.recoveryPath));
        assert.deepEqual(fs.readFileSync(retained.recoveryPath), originalState);
        assert.equal(fs.existsSync(statePath), false);
        // The path reported to the caller actually restores a readable old pair.
        fs.renameSync(retained.recoveryPath, statePath);
      } else {
        assert.deepEqual(failure.recoveryFailures, []);
      }
      assert.deepEqual(fs.readFileSync(statePath), originalState);
      assert.equal(readSaveSnapshot(root, input.id).state.turn, 1);
    }
    for (const folder of [directory, path.dirname(statePath)]) {
      assert.equal(fs.readdirSync(folder).some(name => /\.rollback$|\.tmp$/.test(name)), false);
    }
  });
}
