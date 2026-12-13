(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TextAdventureAdventureView = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // This is a presentation projection. Playback and committed encounter state stay
  // with the caller; the existing dialogue button and queue are never replaced.
  function renderBeat({ beat, encounter } = {}, refs = {}) {
    const doc = refs.document || (typeof document !== 'undefined' ? document : null);
    const get = (name, id) => refs[name] || doc?.getElementById(id);
    const narrator = get('narrator', 'narratorContent');
    const narratorText = get('narratorText', 'narratorText');
    const narratorSubtitle = get('narratorSubtitle', 'narratorSubtitle');
    const dialogueText = get('dialogueText', 'dialogueText');
    const dialogueSubtitle = get('dialogueSubtitle', 'dialogueSubtitle');
    const portrait = get('portrait', 'dialoguePortrait');
    const characterContent = refs.characterContent || dialogueText?.parentElement;
    const status = get('status', 'encounterStatus');
    const narration = beat?.type === 'narration';

    if (narrator) narrator.hidden = !narration;
    if (portrait) portrait.hidden = narration;
    if (characterContent) characterContent.hidden = narration;
    if (narration && narratorText && dialogueText) {
      narratorText.replaceChildren(...Array.from(dialogueText.childNodes, node => node.cloneNode(true)));
      narratorText.scrollTop = 0;
    }
    if (narratorSubtitle && dialogueSubtitle) {
      narratorSubtitle.textContent = dialogueSubtitle.textContent;
      narratorSubtitle.lang = dialogueSubtitle.lang;
      narratorSubtitle.hidden = dialogueSubtitle.hidden;
    }
    if (status) {
      const parts = [encounter?.round, encounter?.objective, encounter?.nextActor]
        .filter(value => value !== undefined && value !== null && String(value).trim() !== '');
      status.replaceChildren(...parts.map(value => {
        const item = (status.ownerDocument || doc).createElement('span');
        item.textContent = String(value);
        return item;
      }));
      status.hidden = !parts.length;
    }
  }

  return { renderBeat };
});
