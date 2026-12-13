(function attachHistoryRuntime(root, factory) {
  const runtime = factory();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureHistoryRuntime = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createHistoryRuntime() {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const text = value => String(value ?? '').trim();
  const hasOwn = (value, key) => Boolean(value && Object.prototype.hasOwnProperty.call(value, key));
  const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
  const canonical = value => JSON.stringify(stable(value));
  const freeze = value => {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };

  function isFactVisibleTo(fact, { viewer = 'player', actorId = 'player' } = {}) {
    if (viewer === 'dm') return true;
    if (hasOwn(fact, 'knownToActorIds')) return list(fact.knownToActorIds).includes(text(actorId));
    return fact?.visibility !== 'private';
  }

  function selectVisibleFacts(facts, options = {}) {
    return list(facts).filter(fact => fact && isFactVisibleTo(fact, options)).map(clone);
  }

  function historyHead(transactionId, revision) {
    if (!text(transactionId) || !Number.isSafeInteger(revision) || revision < 1) throw new Error('History requires a transaction ID and positive candidate revision.');
    return `history:${revision}:${text(transactionId)}`;
  }

  function withoutRetryPlan(record) {
    if (!record?.narrativeRetrySnapshot && !record?.openingPlanSnapshot) return record;
    const { narrativeRetrySnapshot, openingPlanSnapshot, ...prose } = record;
    return prose;
  }

  function prepareHistorySegment(previous, candidate, { transactionId } = {}) {
    const baseRevision = previous?.revision;
    const revision = candidate?.revision;
    if (!Number.isSafeInteger(baseRevision) || baseRevision < 0 || revision !== baseRevision + 1) {
      throw new Error('History candidate must advance the previous Session revision once.');
    }
    if (text(previous?.sessionId || previous?.id) !== text(candidate?.sessionId || candidate?.id)) {
      throw new Error('History candidate belongs to a different Session.');
    }
    const prior = previous?.narrative?.history;
    const lineageId = text(prior?.lineageId) || `lineage:${text(previous?.sessionId || previous?.id)}`;
    const parentHead = prior ? text(prior.head) : null;
    if (!lineageId || (prior && !parentHead)) throw new Error('The previous history descriptor is incomplete.');
    const head = historyHead(transactionId, revision);
    const oldRecords = list(previous?.narrative?.records);
    const candidateRecords = list(candidate?.narrative?.records);
    const oldById = new Map(oldRecords.map(record => [text(record?.id), record]));
    const upserts = new Map();
    const replacedRecordIds = [];
    // Seed retained originals once; later commits archive only additions and amendments.
    if (!prior) oldRecords.forEach(record => upserts.set(text(record?.id), record));
    candidateRecords.forEach(record => {
      const id = text(record?.id);
      if (!id) throw new Error('Archived narrative records require stable IDs.');
      // Retiring an obsolete retry plan does not supersede the archived prose.
      if (!oldById.has(id) || canonical(withoutRetryPlan(oldById.get(id))) !== canonical(withoutRetryPlan(record))) {
        upserts.set(id, record);
        if (prior && oldById.has(id)) replacedRecordIds.push(id);
      }
    });
    if (upserts.has('')) throw new Error('Archived narrative records require stable IDs.');
    const addedCount = candidateRecords.filter(record => !oldById.has(text(record?.id))).length;
    const recordCount = prior && Number.isSafeInteger(prior.recordCount)
      ? prior.recordCount + addedCount : prior ? undefined : upserts.size;
    const descriptor = { lineageId, head, ...(recordCount === undefined ? {} : { recordCount }) };
    const segment = {
      format: 'tas-narrative-history', formatVersion: 1, lineageId, head, parentHead,
      transactionId: text(transactionId), baseRevision, revision,
      ...(recordCount === undefined ? {} : { recordCount }),
      recordUpserts: [...upserts.values()].map(clone), replacedRecordIds
    };
    return freeze({ descriptor, segment });
  }

  // Derived from committed, player-visible prose only. Never a fact or an Actor's knowledge.
  const EPISODE = 'soft-narrative-memory';
  const DIGEST_VERSION = 2;
  const end = (value, limit) => {
    const chars = Array.from(text(value));
    return chars.length > limit ? '…' + chars.slice(1 - limit).join('') : chars.join('');
  };
  const speaker = block => text(block?.speakerInstanceId || block?.speakerId);
  const blocksOf = record => list(record?.blocks).filter(block =>
    ['dialogue', 'narration'].includes(block?.type) && text(block.text));
  const refs = values => [...new Set(values.map(text).filter(Boolean))];

  function renderBlocks(blocks, render) {
    let prose = '';
    blocks.forEach((block, index) => {
      const line = render(block, index, blocks);
      if (!line) return;
      const gap = block.separator;
      if (prose) prose += typeof gap === 'string' && /^\s+$/u.test(gap) ? gap : '\n\n';
      prose += line;
    });
    return prose;
  }

  // Only accept one complete quotation with a simple, named speech tag.
  // Resolve names through the GM's bindings, never through IDs in prose.
  function historyBlocks(blocks, brief, bindings) {
    return clone(blocks).map(block => {
      if (block.type === 'dialogue') return { ...block, speakerInstanceId: block.speakerId };
      if (!brief?.writerScene || block.type !== 'narration') return block;
      delete block.speakerId;
      delete block.speakerInstanceId;
      const quote = /^(?:([^“”]+)[：:]\s*“[^“”]+”|“[^“”]+”\s*([^“”]+)[。.])$/u.exec(block.text);
      if (!quote) return block;
      const tag = (quote[1] || quote[2]).trim();
      const actors = list(brief.narratorActors).filter(({ name }) => name && tag.startsWith(name) &&
        /^(?:(?:轻声|低声|笑着)?(?:说|问|答|喊)道?|\s+(?:said|asked|replied))$/u.test(tag.slice(name.length)));
      const actor = actors.length === 1 && actors[0];
      const id = actor && bindings?.get(actor.id);
      if (id && actor.capabilities?.canSpeak !== false) block.speakerInstanceId = id;
      return block;
    });
  }


  // A named speech lead-in already attributes the following line. Preserve
  // explicit names for ambiguous subjects and never change block bindings.
  function chineseSpeechTag(delivery) {
    const tag = text(delivery).replace(/地$/u, '');
    if (!tag || Array.from(tag).length > 6 || /[，。！？、；：,.!?;:]/u.test(tag)) return '说';
    if (/(?:说|问|答|喊|叫|招呼|[笑问答说道喊叫叹低轻]道)$/u.test(tag)) return tag;
    if (/(?:说|问|答|喊|叫|招呼|道)/u.test(tag)) return '说';
    return /[声着]$/u.test(tag) ? tag + '说' : tag + '地说';
  }

  function hasSpeechLeadIn(previous, speakerName, names, playerSpeaking = false) {
    if (!speakerName || previous?.type !== 'narration') return false;
    const clause = text(previous.text).replace(/([问答说笑喊叫]道)。$/u, '$1：').split(/[。！？\n]/u).at(-1);
    if (!/(?:说|道|问|答|喊|叫|招呼)[：:]$/u.test(clause)) return false;
    // In “你抬起头来，问沈婶道：” the name belongs to the listener.
    if (/^你(?!们)/u.test(clause)) {
      if (!playerSpeaking) return false;
      const others = Array.from(names).filter(name => name && name !== speakerName);
      const subject = others.reduce((line, name) =>
        line.replaceAll('问' + name, '问').replaceAll('对' + name, '对').replaceAll('向' + name, '向'),
        clause.replace(/(?:在|到|向)[她他]耳边/gu, ''));
      return !/[他她]/u.test(subject) && !others.some(name => subject.includes(name));
    }
    if (!clause.includes(speakerName)) return false;
    return !Array.from(names).some(name => name && name !== speakerName && clause.includes(name));
  }

  const SCENE_CHARS = 3600;
  function narrativeWindow(record, limit = SCENE_CHARS) {
    const blocks = blocksOf(record);
    const prose = text(record.primaryText || record.text) || blocks.map(b => text(b.text)).join('\n');
    // Keep the rendered version (including names). Prefer a paragraph boundary when
    // it costs little. A very long final paragraph must still include the final line.
    const chars = Array.from(prose);
    const truncated = chars.length > limit;
    let tail = truncated ? chars.slice(1 - limit).join('') : prose;
    if (truncated) {
      const boundary = tail.indexOf('\n');
      if (boundary >= 0 && boundary < limit / 3) tail = tail.slice(boundary + 1).trimStart();
    }
    const speakers = visibleSpeakers([{ prose, blocks }], tail.length);
    return { id: text(record.id), turn: Number(record.turn) || 0, action: end(record.action, 360),
      text: (truncated ? '…' : '') + tail, ...(truncated ? { truncated: true } : {}),
      ...(speakers.length ? { speakers } : {}) };
  }

  function continuationWindow(records, limit = SCENE_CHARS) {
    const budget = Math.max(0, Math.floor(limit) || 0);
    const turns = [];
    let size = 0;
    for (let i = list(records).length - 1; i >= 0; i--) {
      const record = records[i];
      const blocks = blocksOf(record);
      const prose = text(record?.primaryText) || text(record?.text) ||
        blocks.map(block => text(block.text)).join('\n');
      if (!prose) continue;
      size += Array.from(prose).length + (turns.length ? 2 : 0);
      turns.push({ prose, blocks });
      if (size > budget) break;
    }

    const truncated = size > budget;
    const joined = turns.map(turn => turn.prose).reverse().join('\n\n');
    const tail = !truncated ? joined : budget <= 1 ? '' :
      Array.from(joined).slice(1 - budget).join('').trimStart();
    return { text: (truncated && budget ? '…' : '') + tail,
      speakers: visibleSpeakers(turns, tail.length), truncated };
  }

  function visibleSpeakers(turns, remaining) {
    const speakers = [];
    // Match in the original turn so a cut inside a line keeps only its visible cue.
    // String offsets below use UTF-16 after the code-point cut.
    for (const { prose, blocks } of turns) {
      if (remaining <= 0 || speakers.length >= 12) break;
      const cut = Math.max(0, prose.length - remaining);
      let before = prose.length;
      for (let i = blocks.length - 1; i >= 0 && before > cut && speakers.length < 12; i--) {
        const block = blocks[i];
        const words = text(block.text);
        if (words.length > before) continue;
        const start = prose.lastIndexOf(words, before - words.length);
        if (start < 0) continue;
        before = start;
        if (!speaker(block)) continue;
        const inline = block.type === 'narration';
        const left = inline ? words.indexOf('“') + 1 : 0;
        const right = inline ? words.indexOf('”') : words.length;
        if ((inline && !left) || right <= left || start + right <= cut) continue;
        speakers.push({ blockId: text(block.id), speakerInstanceId: speaker(block),
          cue: end(prose.slice(Math.max(start + left, cut), start + right), 36) });
      }
      remaining -= prose.length + 2;
    }
    return speakers.reverse();
  }

  // Bound the displayed evidence, never the input used to detect a rewrite.
  function sample(value, limit) {
    const chars = Array.from(text(value));
    if (chars.length <= limit) return chars.join('');
    const size = Math.floor((limit - 2) / 3);
    const start = Math.floor((chars.length - size) / 2);
    return [chars.slice(0, size), chars.slice(start, start + size), chars.slice(-size)]
      .map(part => part.join('')).join('…');
  }

  function sourceKey(record, note) {
    const input = JSON.stringify([record.primaryText, record.text, record.action, record.turn,
      record.sourceTransactionId, record.sourceRefs, record.relatedRefs, record.visibility,
      record.knownToActorIds, blocksOf(record).map(b => [b.id, b.type, b.text, speaker(b)]),
      note?.summary, note?.blockIds]);
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) hash = Math.imul(hash ^ input.charCodeAt(i), 16777619);
    return input.length + ':' + (hash >>> 0).toString(36);
  }

  // Search hints only. Keep denials, conditions and corrections in the original voice.
  const cues = [
    /作废|取消约定|不再|改口|更正|撤回|已还清|已经兑现|\b(?:cancelled|canceled|corrected|no longer|paid back)\b/iu,
    /约定|说好|说定|承诺|答应|保证|发誓|一言为定|拉钩|保密|允诺|赴约|还给|归还|\b(?:promis\w*|vow\w*|pledged|agreed|swore|deal)\b/iu,
    /还欠|欠下|尚欠|尚未|还没|未完|待办|委托|别忘|记得把|明早|明晚|天亮前|下次见|\b(?:owes?|owed|pending|unfinished|still waiting|tomorrow|not yet)\b/iu,
    /关系|信任|信不过|恩人|师父|师傅|徒弟|师兄|师姐|兄妹|兄弟|姐妹|姐弟|亲人|朋友|挚友|旧识|恋人|仇人|背叛|\b(?:trust\w*|friends?|sister|brother|mentor|rival|betrayed)\b/iu
  ];

  function cueMask(value) {
    return cues.reduce((mask, cue, i) => cue.test(value) ? mask | (1 << i) : mask, 0);
  }

  function focusExcerpts(prose, summary) {
    const excerpts = [];
    for (const cue of cues) {
      const hit = cue.exec(prose);
      if (!hit) continue;
      const before = Array.from(prose.slice(Math.max(0, hit.index - 64), hit.index)).slice(-32).join('');
      const after = Array.from(prose.slice(hit.index, hit.index + 128)).slice(0, 64).join('');
      const index = hit.index - before.length;
      const value = before + after;
      if (summary.includes(value) || excerpts.some(part => hit.index < part.end && hit.index >= part.index)) continue;
      excerpts.push({ index, end: index + value.length });
      if (excerpts.length === 3) break;
    }
    const ranges = [];
    for (const part of excerpts.sort((a, b) => a.index - b.index)) {
      const last = ranges.at(-1);
      if (last && last.end >= part.index) last.end = Math.max(last.end, part.end);
      else ranges.push(part);
    }
    return ranges;
  }

  // One independently replaceable digest per turn. Never summarize a summary.
  // A narrator note is optional; missing/invalid citations fall back to verbatim excerpts.
  function summarizeRecord(record, note) {
    return digest(record, note, sourceKey(record, note));
  }

  function digest(record, note, key) {
    const blocks = blocksOf(record);
    const byId = new Map(blocks.filter(b => text(b.id)).map(b => [text(b.id), b]));
    const ids = refs(list(note?.blockIds));
    const supported = typeof note?.summary === 'string' && text(note.summary) &&
      ids.length > 0 && ids.length <= 6 && ids.every(id => byId.has(id));
    const cited = supported ? ids.map(id => byId.get(id)) : [];
    const prose = text(record.primaryText) || text(record.text) || blocks.map(b => text(b.text)).join('\n');
    const dialogue = blocks.filter(b => b.type === 'dialogue');
    const narration = blocks.filter(b => b.type === 'narration');
    const anchors = new Set([blocks[0], dialogue[0], dialogue.at(-1),
      narration[Math.floor(narration.length / 2)], blocks.at(-1)]);
    let selected = supported ? cited : blocks.filter(b => anchors.has(b));
    let summary = prose;
    if (supported) summary = sample(note.summary, 300);
    else if (Array.from(prose).length > 320) {
      // Prefer rendered lines: the historical name at the time of the quote
      // is more reliable than today's roster or a guess based on nearby text.
      const lines = prose.split(/\r?\n/u);
      const render = limit => {
        const budget = Math.floor((limit - 3 * (selected.length - 1)) / Math.max(1, selected.length));
        if (!selected.length) return sample(prose, limit);
        return selected.map(b => {
          if (b.type !== 'dialogue') return sample(b.text, budget);
          const matches = lines.filter(line => line.includes('“' + text(b.text) + '”'));
          if (matches.length === 1 && Array.from(matches[0]).length <= budget &&
            !selected.some(other => other !== b && matches[0].includes(text(other.text)))) return matches[0];
          return sample(b.text, budget);
        }).join(' … ');
      };
      summary = render(320);
      const focus = focusExcerpts(prose, summary);
      if (focus.length) {
        const evidence = focus.map(part => prose.slice(part.index, part.end)).join(' … ');
        const remaining = 320 - Array.from(evidence).length - 3;
        const keepAnchors = remaining >= 60;
        summary = keepAnchors ? evidence + ' … ' + render(remaining) : evidence;
        let offset = 0;
        selected = blocks.filter(b => {
          const words = text(b.text);
          const start = prose.indexOf(words, offset);
          if (start >= 0) offset = start + words.length;
          return (keepAnchors && anchors.has(b)) ||
            (start >= 0 && focus.some(part => start < part.end && offset > part.index));
        }).slice(0, 12);
      }
    }
    return {
      id: 'episode:' + record.id, authority: EPISODE, recordId: record.id,
      turn: Number(record.turn) || 0, stateRevision: Number(record.stateRevision) || 0,
      sourceKey: key, digestVersion: DIGEST_VERSION,
      ...(text(record.sourceTransactionId) ? { sourceTransactionId: text(record.sourceTransactionId) } : {}),
      ...(list(record.sourceRefs).length ? { sourceRefs: refs(record.sourceRefs) } : {}),
      ...(record.visibility ? { visibility: record.visibility } : {}),
      ...(hasOwn(record, 'knownToActorIds') ? { knownToActorIds: clone(list(record.knownToActorIds)) } : {}),
      action: sample(record.action, 180), summary, method: supported ? 'narrator' : 'excerpt',
      blockIds: refs(selected.map(b => b.id)), speakerIds: refs(blocks.map(speaker)).slice(0, 16),
      relatedRefs: refs(list(record.relatedRefs)).slice(0, 24),
      ...(supported ? { excerpt: cited.map(b => sample(b.text, Math.floor(100 / cited.length))).join(' … ') } : {})
    };
  }

  // Only the last turn is rewritable. Keep its proposed note beside the prose
  // until the next successful turn seals it, so retries never mutate Canon.
  function attachMemoryNote(record, note) {
    delete record.memoryNote;
    if (!note) return;
    const summary = summarizeRecord(record, note);
    if (summary.method === 'narrator') record.memoryNote = { summary: summary.summary, blockIds: summary.blockIds };
  }

  function needsDigestUpgrade(item) {
    return item?.authority === EPISODE && (item.digestVersion ?? 0) < DIGEST_VERSION;
  }

  // An upgrade of the same original must preserve local audience and retraction metadata.
  function upgradeDigest(saved, { summary, blockIds }) {
    return { ...saved, summary, blockIds, digestVersion: DIGEST_VERSION };
  }

  function updateMemories(session, records, recovered = []) {
    const existing = list(session.canon.memorySummaries);
    const episodes = new Map(existing.filter(m => m?.authority === EPISODE).map(m => [m.recordId, m]));
    const last = session.narrative?.records?.at(-1);
    const latest = last?.id;
    // GM advances the turn before sealing the previous record and appending the new one.
    const advancing = Number.isInteger(last?.turn) && session.turn > last.turn;
    if (!advancing) episodes.delete(latest);
    for (const item of recovered) {
      if (item?.authority !== EPISODE || !item.recordId || item.recordId === latest) continue;
      const saved = episodes.get(item.recordId);
      if (!saved) episodes.set(item.recordId, item);
      else if (needsDigestUpgrade(saved) && item.digestVersion === DIGEST_VERSION &&
          saved.sourceKey === item.sourceKey && saved.stateRevision === item.stateRevision) {
        episodes.set(item.recordId, upgradeDigest(saved, item));
      }
    }
    for (const record of records) {
      if (!record?.id || (record.id === latest && !advancing)) continue;
      const old = episodes.get(record.id);
      const revision = Number(record.stateRevision) || 0;
      if (old && old.stateRevision > revision) continue;
      const key = sourceKey(record, record.memoryNote);
      const sameSource = old && old.stateRevision === revision && old.sourceKey === key;
      if (sameSource && !needsDigestUpgrade(old)) continue;
      const next = digest(record, record.memoryNote, key);
      if (sameSource) {
        episodes.set(record.id, upgradeDigest(old, next));
        continue;
      }
      if (old && !hasOwn(record, 'visibility') && !hasOwn(record, 'knownToActorIds')) {
        if (old.visibility) next.visibility = old.visibility;
        if (hasOwn(old, 'knownToActorIds')) next.knownToActorIds = clone(old.knownToActorIds);
      }
      episodes.set(record.id, next);
    }
    const updated = [...existing.filter(m => m?.authority !== EPISODE),
      ...[...episodes.values()].sort((a, b) => a.turn - b.turn)];
    // Changed digests replace objects even when the number of sealed turns stays fixed.
    if (updated.length === existing.length && updated.every((item, i) => item === existing[i])) return false;
    session.canon.memorySummaries = updated;
    return true;
  }

  function matchesRecord(record, { recordId, query, relatedRefs }) {
    if (recordId && record.id !== recordId) return false;
    const links = [...list(record.sourceRefs), ...list(record.relatedRefs)];
    if (relatedRefs.length) {
      const available = new Set(refs([record.id, record.sourceTransactionId, ...links,
        ...list(record.blocks).flatMap(b => [b?.speakerInstanceId, b?.speakerId])]));
      if (!relatedRefs.some(ref => available.has(ref))) return false;
    }
    if (!query) return true;
    const haystack = canonical({ id: record.id, action: record.action, text: record.primaryText || record.text,
      blocks: record.blocks, sourceRefs: record.sourceRefs, relatedRefs: record.relatedRefs }).normalize('NFKC').toLocaleLowerCase('und');
    return query.split(/\s+/u).every(term => haystack.includes(term));
  }

  return Object.freeze({ historyHead, isFactVisibleTo, prepareHistorySegment, selectVisibleFacts, renderBlocks, historyBlocks,
    EPISODE, DIGEST_VERSION, needsDigestUpgrade, cueMask, SCENE_CHARS, narrativeWindow, continuationWindow, hasSpeechLeadIn, chineseSpeechTag, summarizeRecord, attachMemoryNote, updateMemories, matchesRecord, withoutRetryPlan });
});
