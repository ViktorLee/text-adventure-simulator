(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TextAdventureDisplayLocalization = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'text-adventure-display-localization-v1';
  const DEFAULT_LANGUAGE = 'zh-CN';
  const MAX_BATCH_ENTRIES = 64;
  const MAX_BATCH_CHARS = 10000;
  const MAX_SOURCE_CHARS = 12000;
  const MAX_BACKLOG_ENTRIES = 1024;
  const MAX_TERMINOLOGY_CHARS = 8000;
  const MAX_TERMINOLOGY_ROWS = 48;
  const MAX_TERM_SOURCE_CHARS = 1024;
  const MAX_TERM_TARGET_CHARS = 1024;

  const BUILTINS = Object.freeze({
    CONSTITUTION: '体质', CON: '体质',
    STRENGTH: '力量', STR: '力量',
    DEXTERITY: '敏捷', DEX: '敏捷',
    INTELLIGENCE: '智力', INT: '智力',
    WISDOM: '感知', WIS: '感知',
    CHARISMA: '魅力', CHA: '魅力',
    ATTUNEMENT: '调谐',
    AGILITY: '敏捷', ENDURANCE: '耐力', STAMINA: '耐力', HEALTH: '生命值',
    ENERGY: '能量', FOCUS: '专注', PRESENCE: '气场', WILLPOWER: '意志力', INTELLECT: '智力',
    POWER_CONTROL: '能力控制', 'POWER CONTROL': '能力控制',
    MELEE: '近战', ACROBATICS: '杂技', ATHLETICS: '运动', BRAWLING: '格斗',
    MARTIAL_ARTS: '武术', 'MARTIAL ARTS': '武术', PERCEPTION: '察觉',
    STEALTH: '潜行', FIREARMS: '枪械', INTIMIDATION: '威吓',
    INVESTIGATION: '调查', SCIENCE: '科学', SURVIVAL: '生存',
    HUMAN: '人类', ELF: '精灵', DWARF: '矮人', HALFLING: '半身人',
    GNOME: '侏儒', ORC: '兽人', 'HALF-ORC': '半兽人', 'HALF-ELF': '半精灵',
    TIEFLING: '提夫林', DRAGONBORN: '龙裔',
    PALADIN: '圣武士', FIGHTER: '战士', WARRIOR: '战士', CLERIC: '牧师',
    WIZARD: '法师', MAGE: '法师', SORCERER: '术士', WARLOCK: '邪术师',
    ROGUE: '游荡者', RANGER: '游侠', DRUID: '德鲁伊', BARD: '吟游诗人',
    MONK: '武僧', BARBARIAN: '野蛮人',
    XP: '经验', EXPERIENCE: '经验', LEVEL: '等级',
    'HIT POINT': '生命值', 'HIT POINTS': '生命值', HP: '生命值',
    ARMOR: '护甲', 'ARMOR CLASS': '护甲等级', AC: '护甲等级',
    INVENTORY: '物品栏', EQUIPMENT: '装备', DAMAGE: '伤害',
    DEFENSE: '防御', INITIATIVE: '先攻', SPEED: '速度'
  });

  function stableValue(value, seen) {
    if (value === null) return 'null';
    if (value === undefined) return '"undefined"';
    if (typeof value === 'string') return JSON.stringify(value);
    if (typeof value === 'number') return Number.isFinite(value) ? String(value) : JSON.stringify(String(value));
    if (typeof value === 'boolean') return String(value);
    if (typeof value === 'bigint') return JSON.stringify(String(value));
    if (typeof value !== 'object') return JSON.stringify(String(value));
    if (seen.has(value)) return '"[Circular]"';
    seen.add(value);
    let result;
    if (Array.isArray(value)) {
      result = '[' + value.map(item => stableValue(item, seen)).join(',') + ']';
    } else {
      const fields = Object.keys(value).sort().filter(key => value[key] !== undefined);
      result = '{' + fields.map(key => JSON.stringify(key) + ':' + stableValue(value[key], seen)).join(',') + '}';
    }
    seen.delete(value);
    return result;
  }

  function normalizeLanguage(language) {
    const raw = String(language == null ? DEFAULT_LANGUAGE : language).trim().replace(/_/g, '-');
    if (!raw) return DEFAULT_LANGUAGE;
    return raw.split('-').filter(Boolean).map((part, index) => {
      if (index === 0) return part.toLowerCase();
      if (/^[a-z]{2}$/i.test(part) || /^\d{3}$/.test(part)) return part.toUpperCase();
      if (/^[a-z]{4}$/i.test(part)) return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
      return part.toLowerCase();
    }).join('-');
  }

  function hashText(text) {
    let first = 0x811c9dc5;
    let second = 0x9e3779b9;
    for (let index = 0; index < text.length; index += 1) {
      const code = text.charCodeAt(index);
      first ^= code;
      first = Math.imul(first, 0x01000193) >>> 0;
      second ^= code + ((index + 1) & 0xff);
      second = Math.imul(second, 0x85ebca6b) >>> 0;
    }
    return first.toString(16).padStart(8, '0') + second.toString(16).padStart(8, '0');
  }

  function identityFrom(scopeKey, language, source, kind) {
    const input = JSON.stringify([
      scopeKey,
      normalizeLanguage(language),
      String(kind == null || kind === '' ? 'text' : kind),
      String(source == null ? '' : source)
    ]);
    return 'display-v1-' + hashText(input);
  }

  function cacheIdentity(scope, language, source, kind) {
    return identityFrom(stableValue(scope, new Set()), language, source, kind);
  }

  function codePointLength(text) {
    return Array.from(text).length;
  }

  function isOpaqueDisplayToken(value) {
    if (/^(?:https?:\/\/|ftp:\/\/|www\.)/i.test(value)) return true;
    if (/^(?:[a-z]:[\\/]|\/|\.{1,2}[\\/]|\\\\)/i.test(value)) return true;
    if (!/\s/u.test(value) && /[\\/]/.test(value)) return true;
    if (!/\s/u.test(value) && /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/\S*)?$/i.test(value)) return true;

    if (/^(?:[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}|[a-f\d]{16,})$/i.test(value) && /\d/.test(value)) return true;
    if (!/\s/u.test(value) && /^(?:[a-z0-9_-]+:)?[a-z0-9_.:-]*\d[a-z0-9_.:-]*$/i.test(value)) return true;
    if (!/\s/u.test(value) && /^[a-z0-9_-]+:[a-z0-9_-]+$/i.test(value)) return true;
    return false;
  }

  function needsTranslation(text, language = DEFAULT_LANGUAGE) {
    if (typeof text !== 'string') return false;
    const value = text.trim();
    if (!value || isOpaqueDisplayToken(value)) return false;
    if (normalizeLanguage(language) === 'en') return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Cyrillic}]/u.test(value);
    const latinWords = value.match(/\p{Script=Latin}[\p{Script=Latin}\p{M}]*/gu) || [];
    if (latinWords.some(word => Array.from(word).length >= 2)) return true;
    if (/\p{Script=Han}/u.test(value)) return false;
    return /\p{L}{2,}/u.test(value);
  }

  function builtin(text) {
    if (typeof text !== 'string') return null;
    const key = text.trim().replace(/\s+/g, ' ').toUpperCase();
    return Object.prototype.hasOwnProperty.call(BUILTINS, key) ? BUILTINS[key] : null;
  }

  function utf8Bytes(text) {
    if (typeof TextEncoder === 'function') return new TextEncoder().encode(text).length;
    return unescape(encodeURIComponent(text)).length;
  }

  function createService(options) {
    const config = options || {};
    const storageKey = config.storageKey || STORAGE_KEY;
    const translate = typeof config.translate === 'function' ? config.translate : null;
    const canTranslate = typeof config.canTranslate === 'function' ? config.canTranslate : () => true;
    const onChange = typeof config.onChange === 'function' ? config.onChange : null;
    const maxEntries = Number.isFinite(config.maxEntries) ? Math.max(0, Math.floor(config.maxEntries)) : 5000;
    const maxBytes = Number.isFinite(config.maxBytes) ? Math.max(0, Math.floor(config.maxBytes)) : 3 * 1024 * 1024;
    const cache = new Map();
    const dictionaryArchive = new Map();
    const pending = new Map();
    const entryVersions = new Map();
    const removedEntries = new Map();
    const failed = new Map();
    const inFlight = new Map();
    let active = 0;
    let paused = false;
    let batchController = null;
    let currentEntries = [];
    let completed = 0;
    let cancelled = 0;
    let storageFailed = false;
    let generation = 0;
    let queueEpoch = 0;
    let flushPromise = null;
    let usageClock = 0;
    let revision = 0;
    let storage = config.storage;

    if (storage === undefined || storage === null) {
      try {
        storage = typeof window === 'object' && window ? window.localStorage : null;
      } catch (error) {
        storageFailed = true;
        storage = null;
      }
    }

    function status() {
      return { pending: pending.size, active, failed: failed.size, cached: cache.size, storageFailed, revision, paused, completed, cancelled, total: completed + cancelled + pending.size + active + failed.size, current: currentEntries.map(entry => ({ source: entry.source, kind: entry.kind })) };
    }

    function notify() {
      if (!onChange) return;
      try {
        onChange(status());
      } catch (error) {
        // Observer errors must not interrupt translation work.
      }
    }

    function priorityValue(value) {
      return typeof value === 'number' && Number.isFinite(value) ? value : 0;
    }

    function makePendingRoom(priority) {
      if (pending.size < MAX_BACKLOG_ENTRIES) return true;
      let worst = null;
      for (const entry of pending.values()) {
        if (!worst || entry.priority > worst.priority ||
            (entry.priority === worst.priority && entry.queuedAt > worst.queuedAt)) worst = entry;
      }
      if (!worst || priority >= worst.priority) return false;
      pending.delete(worst.key);
      return true;
    }

    function recordFailure(entry, permanent) {
      failed.set(entry.key, Object.assign({}, entry, { permanent }));
      if (failed.size <= MAX_BACKLOG_ENTRIES) return failed.has(entry.key);
      let worst = null;
      for (const candidate of failed.values()) {
        if (!worst || candidate.priority > worst.priority ||
            (candidate.priority === worst.priority && candidate.queuedAt > worst.queuedAt)) worst = candidate;
      }
      if (worst) failed.delete(worst.key);
      return failed.has(entry.key);
    }

    function cacheSnapshot() {
      return new Map(Array.from(cache, ([key, entry]) => [key, entry.text]));
    }

    function cacheChangedSince(snapshot) {
      if (cache.size !== snapshot.size) return true;
      for (const [key, text] of snapshot) {
        const entry = cache.get(key);
        if (!entry || entry.text !== text) return true;
      }
      return false;
    }

    function canTranslateNow() {
      try {
        return Boolean(canTranslate());
      } catch (error) {
        return false;
      }
    }

    function descriptorInfo(descriptor) {
      if (!descriptor || typeof descriptor !== 'object' || typeof descriptor.source !== 'string') return null;
      const scopeKey = stableValue(descriptor.scope, new Set());
      const language = normalizeLanguage(descriptor.language);
      const kind = String(descriptor.kind == null || descriptor.kind === '' ? 'text' : descriptor.kind);
      const source = descriptor.source;
      const key = JSON.stringify([scopeKey, language, kind, source]);
      return { key, id: identityFrom(scopeKey, language, source, kind), scopeKey, language, kind, source };
    }

    function persistedRows() {
      return Array.from(cache.values()).map(entry => ({
        id: entry.id, scope: entry.scopeKey, language: entry.language,
        kind: entry.kind, source: entry.source, text: entry.text, used: entry.used
      }));
    }

    function storagePayload(entries) {
      return JSON.stringify({ version: 1, entries });
    }

    function oldestEntry(entries) {
      let oldest = null;
      for (const entry of entries) if (!oldest || entry.used < oldest.used) oldest = entry;
      return oldest;
    }

    function enforceCacheLimits() {
      while (cache.size > maxEntries || utf8Bytes(storagePayload(persistedRows())) > maxBytes) {
        const oldest = oldestEntry(cache.values());
        if (!oldest) break;
        cache.delete(oldest.key);
      }
    }

    function persistCache() {
      if (!storage || typeof storage.setItem !== 'function') return;
      let rows = persistedRows().sort((left, right) => right.used - left.used);
      while (rows.length > 0 && utf8Bytes(storagePayload(rows)) > maxBytes) rows.pop();
      if (utf8Bytes(storagePayload(rows)) > maxBytes) {
        if (typeof storage.removeItem === 'function') {
          try {
            storage.removeItem(storageKey);
            storageFailed = false;
          } catch (error) {
            storageFailed = true;
          }
        }
        return;
      }

      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          storage.setItem(storageKey, storagePayload(rows));
          storageFailed = false;
          return;
        } catch (error) {
          storageFailed = true;
          const errorText = String((error && error.name) || '') + ' ' + String((error && error.message) || error);
          if (!/quota|storage.?full|not.?enough.?space/i.test(errorText) || rows.length === 0) return;
          rows = rows.slice(0, Math.floor(rows.length / 2));
        }
      }

      if (typeof storage.removeItem === 'function') {
        try {
          storage.removeItem(storageKey);
        } catch (error) {
          storageFailed = true;
        }
      }
    }

    function loadCache() {
      if (!storage || typeof storage.getItem !== 'function') return;
      let raw;
      try {
        raw = storage.getItem(storageKey);
      } catch (error) {
        storageFailed = true;
        return;
      }
      if (raw == null || raw === '') return;

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (error) {
        storageFailed = true;
        if (typeof storage.removeItem === 'function') {
          try { storage.removeItem(storageKey); } catch (removeError) { storageFailed = true; }
        }
        return;
      }
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.entries)) {
        storageFailed = true;
        return;
      }

      for (const row of parsed.entries) {
        if (!row || typeof row.scope !== 'string' || typeof row.language !== 'string' ||
            typeof row.kind !== 'string' || typeof row.source !== 'string' ||
            typeof row.text !== 'string' || row.text.trim().length === 0 ||
            codePointLength(row.text) > 24000 || typeof row.id !== 'string') {
          storageFailed = true;
          continue;
        }
        const language = normalizeLanguage(row.language);
        const id = identityFrom(row.scope, language, row.source, row.kind);
        if (row.id !== id || codePointLength(row.source) > MAX_SOURCE_CHARS) {
          storageFailed = true;
          continue;
        }
        const key = JSON.stringify([row.scope, language, row.kind, row.source]);
        const entry = {
          key, id, scopeKey: row.scope, language, kind: row.kind,
          source: row.source, text: row.text,
          used: Number.isFinite(row.used) ? row.used : ++usageClock
        };
        usageClock = Math.max(usageClock, entry.used);
        cache.set(key, entry);
      }
      enforceCacheLimits();
    }

    function repairDisplayTerms(value, info) {
      if (info.language !== 'zh-CN') return value;
      return value.replace(/(?<![\w/:.\-])[a-z]+(?:_[a-z]+)+(?![\w/:.\-])/gi, token => {
        const fixed = builtin(token);
        if (fixed) return fixed;
        for (const entry of cache.values()) {
          if (entry.scopeKey === info.scopeKey && entry.language === info.language && entry.kind === 'name'
              && entry.source.toLowerCase() === token.toLowerCase() && entry.text !== token) return entry.text;
        }
        return token;
      });
    }

    function cacheValue(info) {
      const entry = cache.get(info.key);
      if (!entry || entry.id !== info.id || entry.scopeKey !== info.scopeKey ||
          entry.language !== info.language || entry.kind !== info.kind || entry.source !== info.source) return null;
      entry.used = ++usageClock;
      return repairDisplayTerms(entry.text, info);
    }

    function referenceCacheValue(info) {
      const local = cacheValue(info);
      if (local !== null || removedEntries.has(info.key)) return local;
      const scope = JSON.parse(info.scopeKey);
      if (typeof scope !== 'string' || !scope.startsWith('world:') || !scope.includes(':session:')) return null;
      const worldInfo = descriptorInfo({ scope: scope.slice(0, scope.indexOf(':session:')), source: info.source, kind: info.kind, language: info.language });
      // Exact original text and field type are required; never borrow another session's content.
      if (!worldInfo || removedEntries.has(worldInfo.key)) return null;
      return cacheValue(worldInfo);
    }

    function saveTranslation(info, text) {
      dictionaryArchive.set(info.key, { ...info, text });
      cache.set(info.key, {
        key: info.key, id: info.id, scopeKey: info.scopeKey, language: info.language,
        kind: info.kind, source: info.source, text, used: ++usageClock
      });

    }

    function lookup(descriptor) {
      const info = descriptorInfo(descriptor);
      if (!info) return descriptor && typeof descriptor.source === 'string' ? descriptor.source : '';
      if (!needsTranslation(info.source, info.language)) return info.source;
      const common = info.language === 'zh-CN' ? builtin(info.source) : null;
      if (common !== null) return common;
      const translated = referenceCacheValue(info);
      if (translated !== null) return translated;
      if (config.canQueue && !config.canQueue(descriptor)) return info.source;
      if (paused || removedEntries.has(info.key)) return info.source;
      const priority = priorityValue(descriptor.priority);
      const queued = pending.get(info.key);
      if (queued) {
        if (priority < queued.priority) {
          queued.priority = priority;
          notify();
        }
        return info.source;
      }
      if (inFlight.has(info.key) || failed.has(info.key)) return info.source;

      const entry = Object.assign({ queuedAt: ++usageClock, priority }, info);
      if (codePointLength(info.source) > MAX_SOURCE_CHARS) {
        if (recordFailure(entry, true)) notify();
        return info.source;
      }
      if (!makePendingRoom(priority)) return info.source;
      pending.set(info.key, entry);
      notify();
      return info.source;
    }

    function peek(descriptor) {
      const info = descriptorInfo(descriptor);
      if (!info) return descriptor && typeof descriptor.source === 'string' ? descriptor.source : '';
      if (!needsTranslation(info.source, info.language)) return info.source;
      const common = info.language === 'zh-CN' ? builtin(info.source) : null;
      if (common !== null) return common;
      return referenceCacheValue(info) ?? info.source;
    }

    function sameQueueGroup(left, right) {
      return left.scopeKey === right.scopeKey && left.language === right.language;
    }

    function selectBatch() {
      let first = null;
      for (const entry of pending.values()) {
        if (!first || entry.priority < first.priority ||
            (entry.priority === first.priority && entry.queuedAt < first.queuedAt)) first = entry;
      }
      if (!first) return [];
      const candidates = Array.from(pending.values())
        .filter(entry => sameQueueGroup(entry, first));
      candidates.sort((left, right) => {
        return left.priority - right.priority || left.queuedAt - right.queuedAt;
      });

      const batch = [];
      let chars = 0;
      for (const entry of candidates) {
        if (batch.length >= MAX_BATCH_ENTRIES) break;
        const size = codePointLength(entry.source);
        if (chars + size <= MAX_BATCH_CHARS) {
          batch.push(entry);
          chars += size;
        } else if (batch.length === 0 && size <= MAX_SOURCE_CHARS) {
          // A single 10,001–12,000 character source is the only bounded exception.
          batch.push(entry);
          chars += size;
        }
      }
      return batch;
    }

    function terminologyFor(scopeKey, language) {
      const rows = Array.from(cache.values())
        .filter(entry => entry.scopeKey === scopeKey && entry.language === language && entry.kind === 'name')
        .sort((left, right) => right.used - left.used);
      const result = [];
      let chars = 0;
      for (const entry of rows) {
        if (result.length >= MAX_TERMINOLOGY_ROWS) break;
        if (codePointLength(entry.source) > MAX_TERM_SOURCE_CHARS ||
            codePointLength(entry.text) > MAX_TERM_TARGET_CHARS) continue;
        const size = codePointLength(entry.source) + codePointLength(entry.text);
        if (chars + size > MAX_TERMINOLOGY_CHARS) continue;
        result.push({ source: entry.source, target: entry.text });
        chars += size;
      }
      return result;
    }

    function providerRows(batch) {
      const seen = new Map();
      const ids = new Map();
      const rows = batch.map(entry => {
        let id = entry.id;
        const count = (seen.get(id) || 0) + 1;
        seen.set(id, count);
        if (count > 1) id = id + '~' + count;
        ids.set(id, entry);
        return { id, source: entry.source, kind: entry.kind };
      });
      return { rows, ids };
    }

    function retireCachedWork() {
      for (const collection of [pending, failed]) {
        for (const [key, entry] of collection) {
          if (referenceCacheValue(entry) === null) continue;
          collection.delete(key);
          completed += 1;
        }
      }
    }

    async function drainQueue() {
      while (pending.size > 0) {
        if (paused || !canTranslateNow()) break;
        retireCachedWork();
        const batch = selectBatch();
        if (!batch.length) break;
        const versions = new Map(batch.map(entry => [entry.key, entryVersions.get(entry.key) || 0]));
        const startedAtGeneration = generation;
        const startedAtQueueEpoch = queueEpoch;
        const flightToken = { generation: startedAtGeneration };
        for (const entry of batch) {
          pending.delete(entry.key);
          inFlight.set(entry.key, flightToken);
        }
        const controller = new AbortController();
        batchController = controller;
        currentEntries = batch;
        active += batch.length;
        notify();
        const first = batch[0];
        const request = providerRows(batch);
        try {
          if (!translate) throw new Error('Display translation provider is unavailable.');
          const result = await translate({
            scope: JSON.parse(first.scopeKey),
            language: first.language,
            entries: request.rows,
            terminology: terminologyFor(first.scopeKey, first.language)
          }, { signal: controller.signal });
          if (startedAtGeneration !== generation) return;
          const returned = new Map();
          if (result && Array.isArray(result.translations)) {
            for (const row of result.translations) {
              if (!row || typeof row.id !== 'string') continue;
              if (!returned.has(row.id)) returned.set(row.id, []);
              returned.get(row.id).push(row);
            }
          }
          const cacheBefore = cacheSnapshot();
          let cacheChanged = false;
          for (const [id, entry] of request.ids) {
            if ((entryVersions.get(entry.key) || 0) !== versions.get(entry.key)) continue;
            const matches = returned.get(id) || [];
            if (matches.length === 1 && typeof matches[0].text === 'string' &&
                matches[0].text.trim().length > 0 && codePointLength(matches[0].text) <= 24000) {
              failed.delete(entry.key);
              saveTranslation(entry, matches[0].text);
              completed += 1;
              cacheChanged = true;
            } else if (startedAtQueueEpoch === queueEpoch) {
              recordFailure(entry, false);
            }
          }
          if (cacheChanged) {
            if (config.persistEntries) await config.persistEntries(batch.filter(entry => cache.has(entry.key) && (entryVersions.get(entry.key) || 0) === versions.get(entry.key)).map(entry => { const row = cache.get(entry.key); return { ...row, scope: row.scopeKey }; }));
            enforceCacheLimits();
            if (cacheChangedSince(cacheBefore)) revision += 1;
            persistCache();
          }
        } catch (error) {
          if (startedAtGeneration === generation && startedAtQueueEpoch === queueEpoch) {
            for (const entry of batch) {
              if ((entryVersions.get(entry.key) || 0) === versions.get(entry.key)) recordFailure(entry, false);
            }
          }
        } finally {
          for (const entry of batch) {
            if (inFlight.get(entry.key) === flightToken) inFlight.delete(entry.key);
          }
          if (batchController === controller) {
            batchController = null;
            currentEntries = [];
            active = 0;
          }
          notify();
        }
        if (startedAtGeneration !== generation) return;
      }
    }

    function flush() {
      if (flushPromise) return flushPromise;
      const run = drainQueue().finally(() => {
        if (flushPromise === run) flushPromise = null;
      });
      flushPromise = run;
      return run;
    }

    function retry() {
      paused = false;
      cancelled = 0;
      let changed = false;
      const candidates = Array.from(failed.entries())
        .filter(([, entry]) => !entry.permanent)
        .sort((left, right) => left[1].priority - right[1].priority || left[1].queuedAt - right[1].queuedAt);
      for (const [key, entry] of candidates) {
        if (!makePendingRoom(entry.priority)) continue;
        failed.delete(key);
        pending.set(key, entry);
        changed = true;
      }
      if (changed) notify();
      return flush();
    }

    function discardPending() {
      queueEpoch += 1;
      const changed = pending.size > 0 || failed.size > 0;
      pending.clear();
      failed.clear();
      if (changed) notify();
    }

    function stop() {
      cancelled += pending.size + active;
      paused = true;
      generation += 1;
      queueEpoch += 1;
      batchController?.abort();
      batchController = null;
      flushPromise = null;
      currentEntries = [];
      active = 0;
      pending.clear();
      inFlight.clear();
      notify();
    }

    function resetProgress() {
      completed = 0;
      cancelled = 0;
      notify();
    }

    function listEntries(scope) {
      const rows = new Map();
      for (const [entries, state] of [[dictionaryArchive.values(), 'translated'], [removedEntries.values(), 'removed'], [cache.values(), 'translated'], [failed.values(), 'failed'], [pending.values(), 'queued'], [currentEntries, 'translating']]) {
        for (const entry of entries) {
          const entryScope = JSON.parse(entry.scopeKey);
          if (entryScope !== scope && !(typeof entryScope === 'string' && entryScope.startsWith(scope + ':session:'))) continue;
          if (state === 'translating' && (removedEntries.has(entry.key) || pending.has(entry.key))) continue;
          rows.set(entry.id, { id: entry.id, source: entry.source, text: (cache.get(entry.key) || dictionaryArchive.get(entry.key)) ? repairDisplayTerms((cache.get(entry.key) || dictionaryArchive.get(entry.key)).text, entry) : '',
            kind: entry.kind, language: entry.language, state });
        }
      }
      return [...rows.values()];
    }

    function manageEntries(scope, ids, action) {
      if (!['remove', 'retry'].includes(action)) return 0;
      const allowed = new Set(listEntries(scope).filter(row => ids.includes(row.id)).map(row => row.id));
      const entries = new Map([...dictionaryArchive, ...removedEntries, ...cache, ...failed, ...pending, ...currentEntries.map(entry => [entry.key, entry])]);
      let count = 0;
      for (const entry of entries.values()) {
        if (!allowed.has(entry.id)) continue;
        entryVersions.set(entry.key, (entryVersions.get(entry.key) || 0) + 1);
        dictionaryArchive.delete(entry.key);
        cache.delete(entry.key); pending.delete(entry.key); failed.delete(entry.key);
        removedEntries.set(entry.key, entry);
        if (action === 'retry') {
          if (!makePendingRoom(-1000000)) continue;
          removedEntries.delete(entry.key);
          pending.set(entry.key, { ...entry, priority: -1000000, queuedAt: ++usageClock });
          paused = false;
        }
        count += 1;
      }
      if (count) { revision += 1; persistCache(); notify(); }
      if (action === 'retry') void flush();
      return count;
    }

    function clear() {
      stop();
      paused = false;
      completed = 0;
      cancelled = 0;
      generation += 1;
      revision += 1;
      pending.clear();
      failed.clear();
      inFlight.clear();
      cache.clear();
      dictionaryArchive.clear();
      removedEntries.clear();
      if (storage && typeof storage.removeItem === 'function') {
        try {
          storage.removeItem(storageKey);
          storageFailed = false;
        } catch (error) {
          storageFailed = true;
        }
      }
      notify();
    }

    function importEntries(rows) {
      for (const row of rows || []) {
        let scope;
        try { scope = JSON.parse(row.scope); } catch { continue; }
        const info = descriptorInfo({ ...row, scope });
        if (!info || info.id !== row.id || typeof row.text !== 'string') continue;
        saveTranslation(info, row.text);
        entryVersions.set(info.key, (entryVersions.get(info.key) || 0) + 1);
      }
      retireCachedWork();
      revision += 1;
      persistCache();
      notify();
    }
    function replaceEntries(scope, rows) {
      for (const [key, entry] of [...dictionaryArchive, ...cache]) {
        const value = JSON.parse(entry.scopeKey);
        if (value === scope || (typeof value === 'string' && value.startsWith(scope + ':session:'))) { cache.delete(key); dictionaryArchive.delete(key); }
      }
      importEntries(rows);
    }
    loadCache();
    return Object.freeze({ lookup, peek, flush, retry, stop, resetProgress, discardPending, status, clear, listEntries, manageEntries, exportEntries: persistedRows, importEntries, replaceEntries });
  }

  return Object.freeze({ createService, needsTranslation, builtin, cacheIdentity });
});
