import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { renderBeat } = createRequire(import.meta.url)('../src/runtime/adventure-view.js');

function element(text = '') {
  return {
    textContent: text, childNodes: [], hidden: false, lang: '', scrollTop: 1,
    replaceChildren(...nodes) { this.childNodes = nodes; },
    cloneNode() { return { ...this, dataset: { ...this.dataset } }; }
  };
}

test('narrator and character beats project identities, subtitles and encounter status', () => {
  const narrator = element(), narratorText = element(), narratorSubtitle = element();
  const characterContent = element(), portrait = element(), status = element();
  const dialogueText = element(), dialogueSubtitle = element('A translated line');
  dialogueSubtitle.lang = 'en';
  dialogueText.childNodes = [{ textContent: 'Ari', dataset: { characterId: 'actor-1' },
    cloneNode() { return { textContent: this.textContent, dataset: { ...this.dataset } }; } }];
  const document = { createElement: () => element() };
  status.ownerDocument = document;
  const refs = { narrator, narratorText, narratorSubtitle, dialogueText, dialogueSubtitle,
    characterContent, portrait, status, document };

  renderBeat({ beat: { type: 'narration' }, encounter: {
    round: 'Round 2', objective: 'Retrieve the ledger', nextActor: 'Ari'
  } }, refs);
  assert.equal(narrator.hidden, false);
  assert.equal(characterContent.hidden, true);
  assert.equal(portrait.hidden, true);
  assert.deepEqual(narratorText.childNodes[0].dataset, { characterId: 'actor-1' });
  assert.equal(narratorSubtitle.textContent, 'A translated line');
  assert.equal(narratorSubtitle.lang, 'en');
  assert.equal(narratorSubtitle.hidden, false);
  assert.deepEqual(status.childNodes.map(node => node.textContent), ['Round 2', 'Retrieve the ledger', 'Ari']);

  dialogueSubtitle.hidden = true;
  renderBeat({ beat: { type: 'dialogue', characterId: 'actor-1' } }, refs);
  assert.equal(narrator.hidden, true);
  assert.equal(characterContent.hidden, false);
  assert.equal(portrait.hidden, false);
  assert.equal(narratorSubtitle.hidden, true);
  assert.equal(status.hidden, true);

  renderBeat({ beat: { type: 'event' } }, refs);
  assert.equal(narrator.hidden, true);
  assert.equal(characterContent.hidden, false);
});
