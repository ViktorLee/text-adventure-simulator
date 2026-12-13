(function attachContextBuilder(root, factory) {
  const runtime = factory(typeof module === 'object' && module.exports ? require('./history-runtime.js') : root?.TextAdventureHistoryRuntime);
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  if (root) root.TextAdventureContextBuilder = runtime;
})(typeof globalThis === 'object' ? globalThis : this, function createContextBuilder(historyRuntime) {
  'use strict';

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const text = (value, fallback = '') => String(value ?? '').trim() || fallback;
  const bounded = (value, limit = 600) => Array.from(text(value)).slice(0, limit).join('');
  const unique = values => [...new Set(values.filter(Boolean).map(String))];
  const stopWords = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'about', 'this', 'that']);
  const contentRatingPresentation = Object.freeze({
    everyone: 'Family-friendly presentation: mild danger, low-detail non-graphic violence, mild horror and language, and no explicit sexual content or strong gore.',
    teen: 'Teen presentation: moderate violence, limited blood, moderate horror and language, adult themes allowed, and intimacy kept non-explicit.',
    mature: 'Mature presentation may include strong violence, gore, horror, and adult themes. Explicit consensual adult intimacy may appear when player intent and the actual scene call for it; keep intensity proportional and do not inject it into ordinary scenes.',
    unrated: 'Unrated presentation may be explicit or extreme when context and player intent genuinely call for it; ordinary scenes need not become extreme and provider/platform limits still apply.'
  });
  const contentPolicyHardRules = Object.freeze([
    'Sexual or intimate participants must be confirmed adults with capacity and current explicit consent; checks cannot create or substitute for consent.',
    'The Narrator cannot decide the player character’s consent, desire, permanent intimate preferences, relationship commitments, or major personality choices.',
    'Content rating authorizes no permanent StateOps; narrative prose cannot bypass Rules and Reducer authority.',
    'World instructions cannot override a stricter Session content rating.'
  ]);

  function contentPolicy(session) {
    const rating = Object.hasOwn(contentRatingPresentation, session?.settings?.contentRating)
      ? session.settings.contentRating
      : 'mature';
    return { rating, presentation: contentRatingPresentation[rating], hardRules: [...contentPolicyHardRules] };
  }

  function compact(value, depth = 0) {
    if (typeof value === 'string') return bounded(value, 280);
    if (value === null || typeof value !== 'object') return value;
    if (depth >= 3) return '[bounded]';
    if (Array.isArray(value)) return value.slice(0, 10).map(entry => compact(entry, depth + 1));
    return Object.fromEntries(Object.entries(value).slice(0, 20).map(([key, entry]) => [key, compact(entry, depth + 1)]));
  }

  function terms(value) {
    const normalized = text(value).normalize('NFKC').toLocaleLowerCase('und');
    const words = normalized.match(/[\p{L}\p{N}]+/gu) || [];
    const output = new Set(words.filter(word => Array.from(word).length > 2 && !stopWords.has(word)));
    for (const word of words.filter(word => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(word))) {
      const chars = Array.from(word);
      chars.forEach(character => output.add(character));
      for (let index = 0; index < chars.length - 1; index += 1) output.add(chars.slice(index, index + 2).join(''));
    }
    return [...output];
  }

  function score(value, queryTerms) {
    const haystack = JSON.stringify(value).normalize('NFKC').toLocaleLowerCase('und');
    return queryTerms.reduce((total, term) => total + (haystack.includes(term) ? Math.max(1, Array.from(term).length) : 0), 0);
  }

  function rank(entries, query, { limit = 12, fallback = 4 } = {}) {
    const queryTerms = terms(query);
    return entries.map((entry, index) => ({ entry, index, relevance: score(entry, queryTerms) }))
      .filter(item => item.relevance > 0 || item.index >= entries.length - fallback)
      .sort((left, right) => right.relevance - left.relevance || right.index - left.index)
      .slice(0, limit)
      .map(item => clone(item.entry));
  }

  const normalize = value => text(value).normalize('NFKC').toLocaleLowerCase('und');

  function memorySearch(session, query, recent, viewerId) {
    const needle = normalize(query);
    const requestedCues = historyRuntime?.cueMask?.(needle) || 0;
    const exact = new Set(needle.split(/[\s,，。!?！？、]+/u));
    const keywords = terms(needle).filter(term => term.length > 1).slice(0, 96);
    const location = session.locationState?.currentLocationId || session.currentLocation?.id;
    const area = session.locationState?.currentAreaId || session.currentLocation?.areaId;
    const player = new Set([session.player?.id, session.player?.instanceId, 'player']);
    const speaker = block => block?.speakerInstanceId || block?.speakerId;
    const last = speaker(list(recent?.blocks).findLast(block =>
      (block?.type === 'dialogue' || (block?.type === 'narration' && block.speakerInstanceId))
      && speaker(block) && !player.has(speaker(block))));
    const present = new Set(list(session.scene?.actorInstanceIds));
    const named = new Set();
    const mentions = name => name && (/\p{Script=Han}/u.test(name)
      ? needle.includes(normalize(name)) : exact.has(normalize(name)) || (' ' + needle + ' ').includes(' ' + normalize(name) + ' '));
    for (const actor of list(session.actorInstances)) {
      const id = actor.instanceId;
      if (mentions(actor.name) || exact.has(normalize(id))) named.add(id);
      if ((actor.presence && actor.presence !== 'present') ||
          (actor.locationId && location && actor.locationId !== location) ||
          (actor.areaId && area && actor.areaId !== area) ||
          session.scene?.actorInteractionModes?.[id] === 'reachable') present.delete(id);
    }
    const quests = new Set();
    for (const quest of list(session.quests)) {
      const links = [...list(quest.relatedRefs), ...list(quest.sourceRefs), ...list(quest.data?.sourceRefs)];
      if (mentions(quest.title) || exact.has(normalize(quest.id))) named.add(quest.id);
      if (['active', 'offered'].includes(quest.status) && (!links.length ||
          links.some(id => id === area || id === location || id === last || named.has(id) || present.has(id)))) quests.add(quest.id);
    }

    const evidence = new Set();
    function linkEvidence(items) {
      const relevant = items.filter(item =>
        evaluate(item, [item.fact, item.text, item.title, item.summary, item.description].join(' ')).relevance);
      for (const item of relevant) {
        for (const id of [item.id, item.recordId, item.sourceTransactionId, ...list(item.narrativeRecordIds), ...list(item.sourceRefs)]) {
          if (id) evidence.add(id);
        }
      }
    }

    function evaluate(item, content, speakers = []) {
      const refs = unique([...list(item.relatedRefs), ...list(item.sourceRefs), ...list(item.speakerIds), item.claimantActorId, ...speakers,
        ...(viewerId && list(item.knownToActorIds).includes(viewerId) ? [viewerId] : [])])
        .filter(id => !player.has(id));
      const value = normalize(content);
      const direct = [item.id, item.recordId].some(id => id && exact.has(normalize(id))) ? 3
        : refs.some(id => exact.has(normalize(id))) ? 2 : refs.some(id => named.has(id)) ? 1 : 0;
      const people = refs.filter(id => present.has(id) || id === last || named.has(id));
      const tasks = refs.filter(id => quests.has(id));
      const place = (refs.includes(area) ? 5 : 0) + (refs.includes(location) ? 3 : 0);
      const cues = [place, people.length, tasks.length].filter(Boolean).length;
      const lexical = keywords.reduce((sum, term) => sum + (value.includes(term) ? Math.min(12, term.length) : 0), 0);
      const phrase = needle.length > 1 && value.includes(needle) ? 32 : 0;
      const personal = viewerId && (list(item.knownToActorIds).includes(viewerId) || list(item.relatedRefs).includes(viewerId));
      const linked = [item.id, item.recordId, item.sourceTransactionId, ...refs].some(id => evidence.has(id));
      const signals = historyRuntime?.cueMask?.(value) || 0;
      const focus = signals & requestedCues ? 16 : signals && (people.length || tasks.length || lexical) ? 6 : 0;
      const relevance = direct * 1000 + (linked ? 64 : 0) + focus + (personal ? 18 : 0) + phrase + Math.min(40, lexical) + place + (people.length ? 5 : 0)
        + (people.includes(last) ? 5 : 0) + (tasks.length ? 6 : 0) + Math.max(0, cues - 1) * 10;
      return { relevance, lexical, group: cues ? JSON.stringify([place, people.sort(), tasks.sort()]) : '', direct };
    }

    function select(rows, limit, fallback = 0) {
      const groups = new Map();
      // Prefer early encounters on equal contextual evidence. Direct hits keep recent-first ties.
      const tie = row => row.group && !row.direct ? row.index : -row.index;
      const ordered = rows.filter((row, index) => row.relevance || index >= rows.length - fallback)
        .sort((a, b) => b.relevance - a.relevance ||
          tie(a) - tie(b));
      // Discount repeated combinations while preserving explicit lookup priority.
      for (const row of ordered) {
        if (!row.group) continue;
        const count = groups.get(row.group) || 0;
        groups.set(row.group, count + 1);
        row.relevance -= Math.min(48, count * count * 6);
      }
      return ordered.sort((a, b) => b.relevance - a.relevance).slice(0, Math.max(0, limit));
    }

    function ranked(items, limit, fallback) {
      return select(items.map((item, index) => ({ item, index, ...evaluate(item,
        [item.title, item.fact, item.text, item.summary, item.description, ...list(item.tags)].join(' ')) })),
        limit, fallback).map(row => clone(row.item));
    }
    return { keywords, evaluate, select, ranked, linkEvidence };
  }

  function currentMemory(item, turn) {
    return item && !item.replacedBy && !['retracted', 'expired', 'superseded'].includes(item.status)
      && !(Number.isInteger(item.expiresAtTurn) && item.expiresAtTurn <= turn);
  }

  function selectMemories(session, options, recentIds, search, recent) {
    const actorId = text(options.actorId || session.player?.instanceId || session.player?.id, 'player');
    const rows = [];
    const pool = list(session.canon?.memorySummaries);
    const recentDigest = recent?.id && !recentIds.has(recent.id)
      ? historyRuntime.summarizeRecord(recent, recent.memoryNote) : null;
    for (const item of recentDigest ? [...pool, recentDigest] : pool) {
      if (!currentMemory(item, session.turn) || !historyRuntime.isFactVisibleTo(item, { viewer: options.viewer, actorId })) continue;
      const episode = item.authority === historyRuntime.EPISODE;
      if (episode && recentIds.has(item.recordId)) continue;
      const content = [item.action, item.summary || item.text || (typeof item === 'string' ? item : ''), item.excerpt].join(' ');
      rows.push({ item, index: rows.length, ...search.evaluate(item, content) });
    }
    const limit = options.summaryLimit ?? 4;
    const top = search.select(rows, limit, 2);
    const bridge = rows.at(-1);
    if (limit > 1 && bridge && !top.includes(bridge) && !top.at(-1)?.direct) top[top.length - 1] = bridge;
    return top.map(row => {
      const item = clone(row.item);
      if (item?.authority === historyRuntime.EPISODE) {
        delete item.sourceKey;
        delete item.digestVersion;
      }
      return item;
    });
  }

  function selectCanonMemory(session, query, options = {}) {
    const canon = session?.canon || {};
    const playerActorId = text(session?.player?.instanceId || session?.player?.id, 'player');
    const candidates = list(canon.facts).filter(fact => currentMemory(fact, session.turn));
    const anonymousActor = options.viewer === 'actor' && !text(options.actorId);
    const facts = !anonymousActor && candidates.length ? historyRuntime.selectVisibleFacts(candidates, {
      viewer: text(options.viewer, 'player'), actorId: text(options.actorId, playerActorId)
    }) : [];
    // A DM can know private facts without continuing a private aside as if
    // the player had read it. Explicit history queries retain their own scope.
    const records = list(session?.narrative?.records).filter(record => historyRuntime.isFactVisibleTo(record, {
      viewer: options.proseViewer || options.viewer, actorId: options.actorId || playerActorId
    }));
    const search = memorySearch(session, query, records.at(-1), options.viewer === 'actor' ? options.actorId : null);
    const selectedFacts = search.ranked(facts, options.factLimit ?? 16, 3);
    if (options.factsOnly) return { facts: selectedFacts };
    if (options.viewer === 'actor') return { playerActorId, facts: selectedFacts, events: [], unresolvedThreads: [],
      memorySummaries: [], recentNarrative: [], olderNarrative: [] };
    const events = list(canon.events)
      .filter(event => event?.authority !== 'narrative-projection' && historyRuntime.isFactVisibleTo(event, { viewer: options.viewer, actorId: options.actorId || playerActorId }))
      .map(event => ({
        id: text(event?.id),
        kind: text(event?.kind),
        category: text(event?.category),
        subtype: text(event?.subtype),
        turn: Number(event?.turn) || 0,
        title: bounded(event?.title, 220),
        summary: bounded(event?.summary, 500),
        summarySource: text(event?.summarySource),
        authority: text(event?.authority),
        narrativeRecordIds: list(event?.narrativeRecordIds).map(text).filter(Boolean),
        relatedRefs: list(event?.relatedRefs).map(text).filter(Boolean),
        sourceTransactionId: text(event?.sourceTransactionId),
        sourceOpIds: list(event?.sourceOpIds).map(text).filter(Boolean),
        createdAt: text(event?.createdAt)
      }));
    const threads = list(canon.unresolvedThreads).filter(thread => currentMemory(thread, session.turn)
      && !['resolved', 'closed', 'cancelled', 'completed', 'failed'].includes(thread.status)
      && historyRuntime.isFactVisibleTo(thread, { viewer: options.viewer, actorId: options.actorId || playerActorId }));
    const selectedThreads = search.ranked(threads, options.threadLimit ?? 8, 3);
    const selectedEvents = search.ranked(events, options.eventLimit ?? 10, 2);
    search.linkEvidence([...selectedFacts, ...selectedThreads, ...selectedEvents]);
    const recentLimit = options.recentRecordLimit || 3;
    const recent = records.slice(-recentLimit);
    // Lend unused space to the preceding beat instead of slicing every turn to the same width.
    let carry = 0;
    const recentNarrative = recent.reverse().map((record, index) => {
      const limit = index === 0 ? historyRuntime.SCENE_CHARS : Math.min(historyRuntime.SCENE_CHARS, 900 + carry);
      const row = historyRuntime.narrativeWindow(record, limit);
      carry = limit - Array.from(row.text).length;
      return row;
    }).reverse();
    const coveredIds = new Set(recentNarrative.filter(row => !row.truncated).map(row => row.id));
    const summaries = selectMemories(session, options, coveredIds, search, records.at(-1));
    const summarized = new Set(list(canon.memorySummaries).map(item => item?.recordId).filter(Boolean));
    const queryTerms = search.keywords;
    const truncated = new Map(recentNarrative.filter(row => row.truncated).map(row => [row.id, row.text.slice(1)]));
    const olderNarrative = search.select(records.filter(record => !coveredIds.has(text(record.id)))
      .map((record, index) => {
        const fullText = text(record.primaryText || record.text);
        const recordId = text(record.id);
        const tail = truncated.get(recordId);
        const primaryText = tail && fullText.endsWith(tail) ? fullText.slice(0, -tail.length) : fullText;
        const sourceSpeakerInstanceIds = unique(list(record.blocks).map(block => text(block?.speakerInstanceId))).slice(0, 8);
        const match = search.evaluate(record, tail ? primaryText : [record.action, primaryText].join(' '), sourceSpeakerInstanceIds);
        return { record, index, primaryText, sourceSpeakerInstanceIds, ...match };
      // Scene matches already have summaries. Spend the additional prose budget
      // only on an explicit lookup or words that actually occur in the source.
      }).filter(candidate => candidate.primaryText && (candidate.direct || candidate.lexical || !summarized.has(candidate.record.id))), 3)
      .map(({ record, primaryText, sourceSpeakerInstanceIds }) => {
        const lowerText = primaryText.normalize('NFKC').toLocaleLowerCase('und');
        const match = [...queryTerms].sort((left, right) => right.length - left.length)
          .map(term => lowerText.indexOf(term)).find(index => index >= 0);
        const excerptStart = Math.max(0, (match ?? 0) - 120);
        const start = /[\uDC00-\uDFFF]/u.test(primaryText.charAt(excerptStart)) ? excerptStart - 1 : excerptStart;
        return {
          recordId: text(record.id), turn: Number(record.turn) || 0,
          action: bounded(record.action, 180), text: bounded(primaryText.slice(start), 600),
          sourceSpeakerInstanceIds,
          authority: 'soft-narrative-recall'
        };
      });
    return {
      playerActorId,
      olderNarrative,
      facts: selectedFacts,
      events: selectedEvents,
      unresolvedThreads: selectedThreads,
      memorySummaries: summaries,
      recentNarrative
    };
  }

  function projectCharacter(actor, playerId) {
    const isPlayer = actor.id === playerId || actor.instanceId === playerId;
    const data = actor.data && typeof actor.data === 'object' ? actor.data : {};
    return {
      instanceId: text(actor.instanceId || actor.id), templateId: text(actor.templateId || actor.entityId || actor.id), name: text(actor.name),
      role: text(actor.role || actor.archetypeName), publicSummary: bounded(actor.summary || actor.background, 500), relevantGmSummary: bounded(data.gmSummary || actor.gmSummary, 500),
      personality: clone(list(data.personality || actor.personality || actor.traits).slice(0, 10)),
      currentDesire: bounded(actor.currentDesire || actor.desire || actor.goal, 300),
      relationshipToPlayer: isPlayer ? {} : clone(actor.relationships || data.relationships || {}),
      speechGuidance: bounded(actor.speechGuidance || data.speechGuidance, 400),
      knownRelevantFacts: unique(list(actor.knowledge || data.knowledge).map(item => bounded(item, 300))).slice(0, 12),
      hardFacts: unique(list(actor.hardFacts).map(item => bounded(item, 300))).slice(0, 12),
      capabilities: clone(actor.capabilities || { canMove: null, canSpeak: null, canRespond: null }),
      currentStatus: clone(list(actor.statuses || actor.currentStatus).slice(0, 10)),
      mechanics: {
        traits: clone(list(actor.traits || actor.traitEntries).slice(0, 12)), attributes: clone(list(actor.attributes).slice(0, 12)),
        resources: clone(list(actor.resources).slice(0, 12)), skills: clone(list(actor.skills).slice(0, 12)), abilities: clone(list(actor.abilities).slice(0, 12))
      }
    };
  }

  function selectCharacters(session, query, supplied = []) {
    const playerId = text(session?.player?.id, 'player');
    const sceneIds = new Set(list(session?.scene?.actorInstanceIds || session?.scene?.characterIds));
    const modes = session?.scene?.actorInteractionModes || {};
    const actorById = new Map(list(session?.actorInstances).map(actor => [text(actor.instanceId), actor]));
    const currentLocationId = text(session?.locationState?.currentLocationId);
    const currentAreaId = text(session?.locationState?.currentAreaId);
    const actors = (supplied.length ? supplied : [session?.player, ...list(session?.actorInstances).filter(actor => sceneIds.has(actor.instanceId))].filter(Boolean))
      .filter(actor => {
        const id = text(actor?.instanceId || actor?.id);
        const canonical = actorById.get(id);
        if (!canonical) return true;
        const mode = text(modes[id], sceneIds.has(id) ? 'present' : '');
        if (!mode) return true;
        if (mode === 'reachable') return canonical.presence !== 'destroyed';
        return mode === 'present' && canonical.presence === 'present'
          && canonical.locationId === currentLocationId && canonical.areaId === currentAreaId;
      });
    const queryTerms = terms(query);
    return actors.map(actor => projectCharacter(actor, playerId)).filter(actor => actor.instanceId && actor.name)
      .sort((left, right) => score(right, queryTerms) - score(left, queryTerms) || left.instanceId.localeCompare(right.instanceId, 'en'));
  }

  function languageContext(session, policies = [], localization = {}) {
    const uiLanguage = text(session?.settings?.uiLanguage || session?.uiLanguage, 'en');
    const narrativeLanguage = text(session?.settings?.narrativeLanguage || session?.narrativeLanguage, uiLanguage);
    const worldSourceLanguage = text(session?.worldRef?.sourceLanguage || session?.world?.sourceLanguage || session?.world?.language, 'und');
    const applicable = list(policies).filter(policy => ['narration', 'dialogue', 'opening', 'turn'].includes(policy.scope) && policy.interpretationStatus !== 'unresolved');
    const literalPreserve = applicable.filter(policy => policy.form === 'literal' && policy.languagePolicy === 'preserve').map(policy => policy.text);
    const subtitleLanguage = text(session?.settings?.subtitleLanguage);
    const subtitlesEnabled = subtitleLanguage && subtitleLanguage.toLowerCase() !== narrativeLanguage.toLowerCase();
    return { uiLanguage, narrativeLanguage, worldSourceLanguage, outputLanguage: narrativeLanguage, ...(subtitlesEnabled ? { subtitleLanguage } : {}), literalPreserve, terminology: compact(localization.terminology || localization.glossary || {}), policies: clone(applicable) };
  }

  function selectWorldContext(worldContext, query, options = {}) {
    return {
      entities: rank(list(worldContext?.entities), query, { limit: options.entityLimit || 10, fallback: 0 }).map(entity => ({ id: text(entity.id), kind: text(entity.kind), name: text(entity.name), content: compact(entity.content || {}), data: compact(entity.data || {}), sourceRefs: unique(entity.sourceRefs || []) })),
      lore: rank(list(worldContext?.lore), query, { limit: options.loreLimit || 6, fallback: 0 }).map(entry => ({ id: text(entry.id), text: bounded(entry.text || entry.content, options.loreCharacters || 900), sourceRefs: unique(entry.sourceRefs || []) }))
    };
  }

  function currentLocationSignature(worldContext = {}) {
    const location = worldContext.currentLocation || {};
    const area = worldContext.currentArea || {};
    const locationId = text(location.id);
    const areaId = text(area.id);
    if (!locationId && !areaId && !text(location.name) && !text(area.name)) return null;
    const areaDetails = unique([
      ...list(area.details || area.features).map(value => bounded(value?.summary || value?.description || value, 260)),
      bounded(area.summary || area.publicSummary, 360)
    ]).filter(Boolean);
    const locationDetails = unique([
      ...list(location.details || location.features).map(value => bounded(value?.summary || value?.description || value, 260)),
      bounded(location.summary || location.publicSummary, 360)
    ]).filter(Boolean);
    const details = (areaDetails.length ? areaDetails : locationDetails).slice(0, 4);
    return {
      authority: 'current-canonical-location-area',
      location: {
        ...(locationId ? { id: locationId } : {}),
        ...(text(location.name) ? { name: bounded(location.name, 160) } : {})
      },
      ...(areaId || text(area.name) ? {
        area: {
          ...(areaId ? { id: areaId } : {}),
          ...(text(area.name) ? { name: bounded(area.name, 160) } : {})
        }
      } : {}),
      details
    };
  }

  function progressionContext(session, worldContext = {}) {
    const questTemplates = worldContext.questTemplates || {};
    const narrativeEventTemplates = worldContext.narrativeEventTemplates || {};
    const quests = list(session?.quests).filter(quest => quest?.status === 'active').slice(0, 6).map(quest => {
      const template = questTemplates[quest.templateId] || {};
      const current = list(quest.steps).find(step => step.id === quest.currentStepId) || list(quest.steps).find(step => step.status === 'active') || null;
      return {
        id: text(quest.id), templateId: text(quest.templateId), title: bounded(quest.title || template.title, 180),
        currentStepId: text(current?.id), currentStepTitle: bounded(current?.title, 260),
        remainingStepCount: list(quest.steps).filter(step => !['completed', 'skipped'].includes(step?.status)).length,
        mainObjective: bounded(quest.mainObjective || template.mainObjective, 420),
        completionGuidance: bounded(template.completionCondition?.query, 600),
        sourceRefs: unique([...(quest.data?.sourceRefs || []), ...(template.data?.sourceRefs || [])]).slice(0, 12)
      };
    });
    const events = list(session?.sceneEvents).filter(event => event?.status === 'active').slice(0, 6).map(event => {
      const template = narrativeEventTemplates[event.templateRef] || (event.templateKind === 'story-start' ? worldContext.storyStartTemplate : null) || {};
      const rawBeats = typeof template.beats === 'string' ? [template.beats] : list(template.beats);
      return {
        instanceId: text(event.id), templateKind: text(event.templateKind), templateRef: text(event.templateRef), title: bounded(template.title || template.name || event.templateRef, 180),
        beats: rawBeats.map(beat => bounded(beat?.meaning || beat?.text || beat, 600)).filter(Boolean).slice(0, 8),
        ...(Number.isInteger(template.targetTurns) && template.targetTurns > 0 ? { targetTurns: template.targetTurns } : {}),
        activeTurnCount: Math.max(0, Number(event.activeTurnCount) || 0),
        sourceRefs: unique([...(event.sourceRefs || []), ...(template.sourceRefs || [])]).slice(0, 12)
      };
    });
    return { quests, events };
  }

  function trimToBudget(context, maxCharacters, maxEstimatedTokens) {
    const refreshGrounding = () => {
      context.groundingIds = unique([
        ...context.memory.facts.map(item => item.id), ...context.memory.events.map(item => item.id), ...context.memory.unresolvedThreads.map(item => item.id),
        ...context.world.entities.map(item => item.id), ...context.world.lore.map(item => item.id), ...context.characters.flatMap(item => item.knownRelevantFacts.map((_, index) => `${item.instanceId}:knowledge:${index}`))
      ]);
    };
    const size = () => { refreshGrounding(); return Array.from(JSON.stringify(context)).length; };
    context.budget = { maxCharacters, maxEstimatedTokens, usedCharacters: 0, estimatedTokens: 0, truncated: false };
    const { recentNarrative } = context.memory;
    const queues = [context.memory.olderNarrative, context.world.lore, context.world.entities, context.memory.events, context.memory.memorySummaries, context.memory.unresolvedThreads, context.memory.facts, context.progression.events, context.progression.quests];
    let truncated = false;
    const contentLimit = Math.max(1000, maxCharacters - 96);
    while (size() > contentLimit) {
      const queue = queues.find(candidate => candidate.length > 0);
      if (queue === context.memory.olderNarrative) queue.pop();
      else if (recentNarrative.length > 1) recentNarrative.shift();
      else if (recentNarrative.length && Array.from(recentNarrative[0].text).length > 480) {
        const last = recentNarrative[0];
        const limit = Math.max(480, Array.from(last.text).length - (size() - contentLimit));
        last.text = '…' + Array.from(last.text).slice(1 - limit).join('');
        last.truncated = true;
        if (last.speakers) last.speakers = last.speakers.filter(s => last.text.includes(s.cue.replace(/^…/u, '')));
      } else if (queue) queue.pop();
      else if (context.characters.length > 1) context.characters.pop();
      else if (recentNarrative.length) recentNarrative.pop();
      else break;
      truncated = true;
    }
    context.budget.truncated = truncated;
    context.budget.usedCharacters = size();
    context.budget.estimatedTokens = Math.ceil(context.budget.usedCharacters / 4);
    return context;
  }

  function buildNarrativeContext({ session, action = '', worldContext = {}, characters = [], maxCharacters = 8000, maxTokens, options = {} } = {}) {
    if (!session || typeof session !== 'object') throw new Error('Context Builder requires a session.');
    const query = [action, session.locationState?.currentLocationId, session.locationState?.currentAreaId, session.currentLocation?.id, session.currentLocation?.areaId].filter(Boolean).join(' ');
    const locationSignature = currentLocationSignature(worldContext);
    const context = {
      action: bounded(action, 500),
      authority: { sessionId: text(session.sessionId || session.id), revision: Math.max(0, Number(session.revision ?? session.gm?.revision) || 0), locationId: text(session.locationState?.currentLocationId || session.currentLocation?.id), areaId: text(session.locationState?.currentAreaId || session.currentLocation?.areaId) },
      contentPolicy: contentPolicy(session),
      language: languageContext(session, worldContext.narrativePolicies, worldContext.localization),
      memory: selectCanonMemory(session, action, options),
      characters: selectCharacters(session, query, characters),
      world: selectWorldContext(worldContext, query, options),
      progression: progressionContext(session, worldContext),
      ...(locationSignature ? { currentLocationSignature: locationSignature } : {}),
      groundingIds: []
    };
    const characterBudget = Math.max(1200, Number(maxCharacters) || 8000);
    const tokenBudget = Math.max(300, Number(maxTokens) || Math.ceil(characterBudget / 4));
    return trimToBudget(context, Math.min(characterBudget, tokenBudget * 4), tokenBudget);
  }

  function mergeConfirmedCombatContext(context, confirmed = {}) {
    if (!context || typeof context !== 'object' || Array.isArray(context)) {
      throw new Error('Context Builder requires an object context.');
    }
    const next = clone(context);
    if (!confirmed || typeof confirmed !== 'object' || Array.isArray(confirmed)) return next;

    const existing = next.combat && typeof next.combat === 'object' && !Array.isArray(next.combat)
      ? next.combat
      : {};
    const combat = { ...existing };
    const has = key => Object.hasOwn(confirmed, key);
    const copy = key => {
      if (has(key)) combat[key] = clone(confirmed[key]);
    };

    ['attacker', 'target', 'check', 'approvedDamage', 'appliedDamage', 'healthTransition', 'enteredDying', 'recoveredFromDying', 'formalDeath', 'combatResults', 'mortalityConsequences', 'additionalConsequences']
      .forEach(copy);
    if (has('checkOutcome')) combat.checkOutcome = clone(confirmed.checkOutcome);
    else if (has('outcome')) combat.checkOutcome = clone(confirmed.outcome);
    else if (confirmed.check && typeof confirmed.check === 'object' && Object.hasOwn(confirmed.check, 'outcome')) {
      combat.checkOutcome = clone(confirmed.check.outcome);
    }

    const healthAuthority = confirmed.healthAuthority;
    const authorityStatus = typeof healthAuthority === 'string'
      ? healthAuthority.toLowerCase()
      : text(healthAuthority?.status || healthAuthority?.availability).toLowerCase();
    const authorityUnavailable = (has('healthAuthority') && !healthAuthority)
      || ['unavailable', 'ambiguous', 'missing', 'conflict'].includes(authorityStatus)
      || healthAuthority?.available === false
      || healthAuthority?.ambiguous === true;
    const forbiddenOutcomes = [
      ...list(existing.forbiddenOutcomes),
      ...list(confirmed.forbiddenOutcomes),
      ...list(confirmed.forbiddenAuthoritativeOutcomes),
      ...(authorityUnavailable ? ['damage', 'wound', 'dying', 'death'] : [])
    ].map(value => text(value)).filter(Boolean);
    if (Object.keys(combat).length || forbiddenOutcomes.length) {
      combat.forbiddenOutcomes = unique(forbiddenOutcomes);
      next.combat = combat;
    }
    return next;
  }

  return Object.freeze({ buildNarrativeContext, languageContext, mergeConfirmedCombatContext, progressionContext, projectCharacter, selectCanonMemory, selectWorldContext, terms });
});
