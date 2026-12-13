(function installTextAdventureDisplayView(global) {
  'use strict';

  if (!global || !global.document) return;

  const LANGUAGE = 'zh-CN';
  const MAX_ROOT_SELECTORS = 64;
  const MAX_ROOT_ELEMENTS = 128;
  const MAX_TEXT_NODES = 5000;
  const MAX_TEXT_NODES_PER_SLICE = 96;
  // Cache projection performs no layout reads or network work; cover the supported surface before paint.
  const MAX_FAST_PROJECTIONS_PER_BATCH = MAX_TEXT_NODES;
  const MAX_PENDING_WORK_ITEMS = 512;
  const EXCLUDED_SELECTOR = [
    'input',
    'textarea',
    'select',
    'option',
    'script',
    'style',
    'svg',
    'code',
    'pre',
    '[contenteditable]',
    '[data-i18n]',
    '[data-display-original]',
    '[data-portrait-initial]',
    '[data-surface="narrative-record"]'
  ].join(',');
  const NAME_IDS = new Set([
    'profileName',
    'profileRace',
    'profileRole',
    'detailSheetTitle',
    'quickSheetKicker'
  ]);
  const ROOT_ATTRIBUTE_FILTER = [
    'hidden',
    'aria-hidden',
    'class',
    'style',
    'data-state',
    'data-open',
    'open',
    'data-display-kind',
    'data-display-lookup-source',
    'data-entity-id',
    'data-i18n',
    'data-display-original',
    'data-portrait-initial',
    'contenteditable'
  ];
  const BODY_ATTRIBUTE_FILTER = [
    'hidden',
    'aria-hidden',
    'class',
    'style',
    'data-state',
    'data-open',
    'open'
  ];

  function create(options) {
    const config = options || {};
    const service = config.service;
    const rootSelectors = Array.isArray(config.roots)
      ? config.roots.filter(selector => typeof selector === 'string' && selector.trim()).slice(0, MAX_ROOT_SELECTORS)
      : [];
    const languageFor = typeof config.getLanguage === 'function' ? config.getLanguage : () => LANGUAGE;
    const getScope = typeof config.getScope === 'function' ? config.getScope : () => '';
    const isEnabled = typeof config.isEnabled === 'function' ? config.isEnabled : () => true;
    const onStatus = typeof config.onStatus === 'function' ? config.onStatus : null;
    const doc = global.document;

    if (!service || typeof service.lookup !== 'function') {
      throw new TypeError('TextAdventureDisplayView requires a service.lookup function.');
    }

    const records = new WeakMap();
    const activeNodes = new Set();
    const internalWrites = new WeakMap();
    const rootObservers = new Map();
    const reportedErrors = new Set();
    const dirtyTargets = new Set();
    const forceVisibilityTargets = new Set();
    const fastTextNodes = new Set();
    const fastSubtrees = new Set();
    const scanJobs = [];
    const lastRootVisibility = new WeakMap();
    let bodyObserver = null;
    let refreshScheduled = false;
    let fullScanRequested = false;
    let rootRefreshRequested = true;
    let scanVisitedTotal = 0;
    let fastProjectionScheduled = false;
    let scanTimer = null;
    let scrollTimer = null;
    let pendingFlush = false;
    let visiblePriority = 0;
    let destroyed = false;
    let limitReported = false;

    function reportStatus(status) {
      if (!onStatus) return;
      try {
        onStatus(status);
      } catch (_error) {
        // A status callback must never interrupt rendering.
      }
    }

    function reportError(error, phase) {
      const message = error && error.message ? error.message : String(error);
      const key = phase + ':' + message;
      if (reportedErrors.has(key)) return;
      reportedErrors.add(key);
      reportStatus({ type: 'error', phase, message, error });
    }

    function enabledNow() {
      try {
        return isEnabled() === true;
      } catch (error) {
        reportError(error, 'isEnabled');
        return false;
      }
    }

    function scopeFor(node) {
      try {
        const scope = getScope(node, { kind: kindFor(node) });
        return typeof scope === 'string' && scope.trim() ? scope : '';
      } catch (error) {
        reportError(error, 'getScope');
        return '';
      }
    }

    function rememberInternalWrite(node, oldValue) {
      let writes = internalWrites.get(node);
      if (!writes) {
        writes = [];
        internalWrites.set(node, writes);
      }
      writes.push(oldValue);
    }

    function writeNodeValue(node, value) {
      const nextValue = String(value);
      const previousValue = node.nodeValue == null ? '' : node.nodeValue;
      if (previousValue === nextValue) return;
      rememberInternalWrite(node, previousValue);
      node.nodeValue = nextValue;
    }

    function consumeInternalWrite(record) {
      const writes = internalWrites.get(record.target);
      if (!writes || !writes.length) return false;
      const index = writes.indexOf(record.oldValue);
      if (index < 0) return false;
      writes.splice(index, 1);
      if (writes.length === 0) internalWrites.delete(record.target);
      return true;
    }

    function removeInjectedTitle(record) {
      const target = record.titleTarget;
      if (!target) return;
      if (!record.hadTitle && target.getAttribute('title') === record.injectedTitle) {
        target.removeAttribute('title');
      }
    }

    function releaseRecord(node, record, restoreSource) {
      if (!record) return;
      if (restoreSource && node.nodeValue === record.rendered) {
        writeNodeValue(node, record.source);
      }
      removeInjectedTitle(record);
      records.delete(node);
      activeNodes.delete(node);
    }

    function restoreAll() {
      for (const node of Array.from(activeNodes)) {
        const record = records.get(node);
        if (record) releaseRecord(node, record, true);
        else activeNodes.delete(node);
      }
    }

    function rootElements() {
      const roots = [];
      const seen = new Set();
      let limitReached = false;

      for (const selector of rootSelectors) {
        let matches;
        try {
          matches = doc.querySelectorAll(selector);
        } catch (error) {
          reportError(error, 'rootSelector');
          continue;
        }

        for (const element of matches) {
          if (seen.has(element)) continue;
          seen.add(element);
          roots.push(element);
          if (roots.length >= MAX_ROOT_ELEMENTS) {
            limitReached = true;
            break;
          }
        }
        if (limitReached) break;
      }

      if (limitReached && !limitReported) {
        limitReported = true;
        reportStatus({ type: 'scan-limit', limit: MAX_ROOT_ELEMENTS, unit: 'roots' });
      }
      return roots;
    }

    function bindBodyObserver() {
      if (bodyObserver || !doc.body || typeof global.MutationObserver !== 'function') return;
      bodyObserver = new global.MutationObserver(recordsList => {
        let changed = false;
        const visibilityCache = new WeakMap();
        const trackedRoots = Array.from(rootObservers.keys());

        for (const mutation of recordsList) {
          if (mutation.type === 'attributes') {
            const name = mutation.attributeName;
            if (!BODY_ATTRIBUTE_FILTER.includes(name)) continue;
            for (const root of trackedRoots) {
              if (mutation.target !== root && !mutation.target.contains(root)) continue;
              const before = lastRootVisibility.get(root);
              const after = isRootVisible(root, visibilityCache);
              lastRootVisibility.set(root, after);
              if (before !== after) {
                dirtyTargets.add(root);
                forceVisibilityTargets.add(root);
                fastSubtrees.add(root);
                changed = true;
              }
            }
            continue;
          }

          if (mutation.type !== 'childList') continue;
          if (isInsideObservedRoot(mutation.target)) continue;
          cleanupDetachedNodes();
          for (const added of mutation.addedNodes) {
            if (added.nodeType !== 1) continue;
            for (const root of explicitRootsIn(added)) {
              dirtyTargets.add(root);
                forceVisibilityTargets.add(root);
              fastSubtrees.add(root);
              rootRefreshRequested = true;
              changed = true;
            }
          }
        }

        if (changed) {
          scheduleFastProjection();
          scheduleScan();
        }
      });
      bodyObserver.observe(doc.body, {
        attributes: true,
        attributeFilter: BODY_ATTRIBUTE_FILTER,
        childList: true,
        subtree: true
      });
    }

    function isInsideObservedRoot(node) {
      for (const root of rootObservers.keys()) {
        if (root === node || root.contains(node)) return true;
      }
      return false;
    }

    function explicitRootsIn(element) {
      const matches = new Set();
      for (const selector of rootSelectors) {
        try {
          if (element.matches(selector)) matches.add(element);
          for (const match of element.querySelectorAll(selector)) {
            matches.add(match);
            if (matches.size >= MAX_ROOT_ELEMENTS) break;
          }
        } catch (error) {
          reportError(error, 'rootSelector');
        }
        if (matches.size >= MAX_ROOT_ELEMENTS) break;
      }
      return Array.from(matches);
    }

    function cleanupDetachedNodes() {
      for (const node of Array.from(activeNodes)) {
        if (node.isConnected) continue;
        const record = records.get(node);
        if (record) releaseRecord(node, record, true);
        else activeNodes.delete(node);
      }
    }

    function isRootVisible(root, visibilityCache) {
      const cache = visibilityCache || new WeakMap();
      for (let element = root; element; element = element.parentElement) {
        if (!elementVisible(element, cache)) return false;
      }
      return true;
    }

    function updateRootObservers(roots) {
      if (typeof global.MutationObserver !== 'function') return;
      bindBodyObserver();
      const currentRoots = new Set(roots);
      const visibilityCache = new WeakMap();

      for (const [element, observer] of rootObservers) {
        if (!currentRoots.has(element) || !element.isConnected) {
          observer.disconnect();
          rootObservers.delete(element);
          lastRootVisibility.delete(element);
        }
      }

      for (const root of roots) {
        lastRootVisibility.set(root, isRootVisible(root, visibilityCache));
        if (rootObservers.has(root)) continue;
        const observer = new global.MutationObserver(recordsList => {
          let changed = false;
          for (const mutation of recordsList) {
            if (mutation.type === 'characterData') {
              if (consumeInternalWrite(mutation)) continue;
              fastTextNodes.add(mutation.target);
              dirtyTargets.add(mutation.target);

              changed = true;
              continue;
            }

            dirtyTargets.add(mutation.target);
            if (mutation.type === 'attributes') forceVisibilityTargets.add(mutation.target);
            if (mutation.type === 'childList') cleanupDetachedNodes();
            if (mutation.target.nodeType === 1) fastSubtrees.add(mutation.target);
            changed = true;
          }

          if (changed) {
            scheduleFastProjection();
            scheduleScan();
          }
        });
        observer.observe(root, {
          attributes: true,
          attributeFilter: ROOT_ATTRIBUTE_FILTER,
          characterData: true,
          characterDataOldValue: true,
          childList: true,
          subtree: true
        });
        rootObservers.set(root, observer);
      }
    }

    function elementVisible(element, visibilityCache) {
      const cached = visibilityCache.get(element);
      if (typeof cached === 'boolean') return cached;

      let visible = true;
      if (element.hasAttribute('hidden')) visible = false;
      if ((element.getAttribute('aria-hidden') || '').toLowerCase() === 'true') visible = false;
      if ((element.getAttribute('data-state') || '').toLowerCase() === 'closed') visible = false;
      if ((element.getAttribute('data-open') || '').toLowerCase() === 'false') visible = false;
      if (element.classList && element.classList.contains('is-closed')) visible = false;

      const tagName = element.tagName;
      if (tagName === 'DIALOG' && !element.open) visible = false;
      if (typeof global.getComputedStyle === 'function') {
        const style = global.getComputedStyle(element);
        if (style.display === 'none') visible = false;
        if (style.visibility === 'hidden' || style.visibility === 'collapse') visible = false;
        if (style.opacity === '0') visible = false;
        if (style.contentVisibility === 'hidden') visible = false;
      }

      visibilityCache.set(element, visible);
      return visible;
    }

    function isVisibleTextNode(node, visibilityCache) {
      const parent = node && node.parentElement;
      if (!parent) return false;

      try {
        if (parent.closest(EXCLUDED_SELECTOR)) return false;
      } catch (_error) {
        return false;
      }

      const cache = visibilityCache || new WeakMap();
      for (let element = parent; element; element = element.parentElement) {
        if (!elementVisible(element, cache)) return false;
        if (element.tagName === 'DETAILS' && !element.open) {
          const summary = element.querySelector(':scope > summary');
          if (!summary || !summary.contains(parent)) return false;
        }
      }
      return true;
    }

    function kindFor(node) {
      const parent = node.parentElement;
      if (!parent) return 'text';

      const explicit = parent.closest('[data-display-kind]');
      if (explicit) {
        const value = (explicit.getAttribute('data-display-kind') || '').trim().toLowerCase();
        if (value === 'name' || value === 'text') return value;
      }

      for (let element = parent; element; element = element.parentElement) {
        if (NAME_IDS.has(element.id)) return 'name';
        if (/^H[1-6]$/.test(element.tagName) || element.tagName === 'STRONG' || element.tagName === 'DT') {
          return 'name';
        }
        if (element.tagName === 'LI' && element.hasAttribute('data-entity-id')) return 'name';
      }
      return 'text';
    }

    function titleTargetFor(node) {
      const parent = node.parentElement;
      if (parent?.closest('[data-no-original-tooltip], #characterHoverCard')) return null;
      if (!parent || parent.childNodes.length !== 1 || parent.firstChild !== node) return null;
      return parent;
    }

    function lookupSourceFor(node, source) {
      return node.parentElement?.getAttribute('data-display-lookup-source') || source;
    }

    function applyTranslation(node, source, translation, scope, existingRecord) {
      let record = existingRecord;
      if (!record) {
        const titleTarget = titleTargetFor(node);
        const hadTitle = Boolean(titleTarget && titleTarget.hasAttribute('title'));
        const injectedTitle = hadTitle ? null : source;
        record = {
          source,
          rendered: translation,
          scope,
          titleTarget: hadTitle ? null : titleTarget,
          hadTitle,
          injectedTitle
        };
        records.set(node, record);
        activeNodes.add(node);
        if (titleTarget && !hadTitle && config.showOriginalOnHover?.() !== false) titleTarget.setAttribute('title', source);
      } else {
        record.scope = scope;
        if (record.rendered !== translation) record.rendered = translation;
      }

      record.language = languageFor(node);
      record.lookupSource = lookupSourceFor(node, source);
      writeNodeValue(node, translation);
    }

    function isExcludedTextNode(node) {
      const parent = node && node.parentElement;
      if (!parent) return true;
      try {
        if (parent.closest(EXCLUDED_SELECTOR)) return true;
      } catch (_error) {
        return true;
      }
      return false;
    }

    function fastProjectTextNode(node) {
      if (destroyed || !enabledNow() || !node || node.nodeType !== 3 || !node.isConnected) return;
      let record = records.get(node);
      let source = node.nodeValue == null ? '' : node.nodeValue;
      if (record && source === record.rendered) {
        const currentScope = scopeFor(node);
        if (currentScope === record.scope && record.language === languageFor(node)
            && record.lookupSource === lookupSourceFor(node, record.source)) return;
        source = record.source;
        releaseRecord(node, record, true);
        record = null;
      } else if (record) {
        releaseRecord(node, record, false);
        record = null;
      }
      if (isExcludedTextNode(node)) {
        if (record) releaseRecord(node, record, true);
        return;
      }

      const scope = scopeFor(node);
      if (!scope || !source.trim() || typeof service.peek !== 'function') return;
      const lookupSource = lookupSourceFor(node, source);
      let translation;
      try {
        translation = service.peek({
          scope,
          source: lookupSource,
          kind: kindFor(node),
          language: languageFor(node)
        });
      } catch (error) {
        reportError(error, 'peek');
        return;
      }
      if (typeof translation === 'string' && translation && translation !== lookupSource && translation !== source) {
        applyTranslation(node, source, translation, scope, record);
      }
    }

    function fastProjectSubtree(root, budget) {
      if (!root || root.nodeType !== 1 || !root.isConnected || budget <= 0) return 0;
      const walker = doc.createTreeWalker(root, global.NodeFilter.SHOW_TEXT);
      let count = 0;
      let node;
      while (count < budget && (node = walker.nextNode())) {
        fastProjectTextNode(node);
        count += 1;
      }
      return count;
    }

    function fastTargetPriority(element) {
      const identity = ((element.id || '') + ' ' + (element.className || '')).toLowerCase();
      if (/detail|sheet|selected|active/.test(identity)) return 0;
      try {
        if (element.matches('[aria-selected="true"],[aria-current="true"],[data-selected="true"]')) return 0;
      } catch (_error) {
        // Invalid selector support should not affect display rendering.
      }
      return 1;
    }

    function scheduleFastProjection() {
      if (destroyed || fastProjectionScheduled) return;
      fastProjectionScheduled = true;
      global.queueMicrotask(() => {
        fastProjectionScheduled = false;
        if (destroyed) return;
        if (!enabledNow()) {
          restoreAll();
          return;
        }

        let remaining = MAX_FAST_PROJECTIONS_PER_BATCH;
        const textNodes = Array.from(fastTextNodes);
        fastTextNodes.clear();
        for (const node of textNodes) {
          if (remaining <= 0) break;
          fastProjectTextNode(node);
          remaining -= 1;
        }

        const subtrees = Array.from(fastSubtrees).sort((left, right) => fastTargetPriority(left) - fastTargetPriority(right));
        fastSubtrees.clear();
        for (const subtree of subtrees) {
          if (remaining <= 0) break;
          remaining -= fastProjectSubtree(subtree, remaining);
        }
      });
    }

    function isNearViewport(node, viewportCache) {
      const parent = node && node.parentElement;
      if (!parent) return false;

      const cache = viewportCache || new WeakMap();
      const cached = cache.get(parent);
      if (typeof cached === 'boolean') return cached;
      const clips = cache.clips || (cache.clips = new WeakMap());
      const viewport = { top: -24, left: -24,
        right: (global.innerWidth || doc.documentElement.clientWidth) + 24,
        bottom: (global.innerHeight || doc.documentElement.clientHeight) + 24 };
      function clippedBounds(element) {
        if (!element || element === doc.documentElement) return viewport;
        if (clips.has(element)) return clips.get(element);
        const bounds = { ...clippedBounds(element.parentElement) };
        const style = global.getComputedStyle(element);
        const clipX = /auto|scroll|hidden|clip/.test(style.overflowX);
        const clipY = /auto|scroll|hidden|clip/.test(style.overflowY);
        if (clipX || clipY) {
          const rect = element.getBoundingClientRect();
          if (clipX) { bounds.left = Math.max(bounds.left, rect.left); bounds.right = Math.min(bounds.right, rect.right); }
          if (clipY) { bounds.top = Math.max(bounds.top, rect.top); bounds.bottom = Math.min(bounds.bottom, rect.bottom); }
        }
        clips.set(element, bounds);
        return bounds;
      }
      const rect = parent.getBoundingClientRect();
      const bounds = clippedBounds(parent.parentElement);
      const near = rect.bottom > bounds.top && rect.top < bounds.bottom && rect.right > bounds.left && rect.left < bounds.right;
      cache.set(parent, near);
      return near;
    }

    function processTextNode(node, visibilityCache, forceVisibilityCheck, viewportCache) {
      const currentValue = node.nodeValue == null ? '' : node.nodeValue;
      let record = records.get(node);
      let source = currentValue;
      let scope = '';

      if (record && currentValue === record.rendered) {
        scope = scopeFor(node);
        if (scope === record.scope && record.language === languageFor(node) && !forceVisibilityCheck
            && record.lookupSource === lookupSourceFor(node, record.source)) return;
        source = record.source;
      } else if (record) {
        releaseRecord(node, record, false);
        record = null;
      }

      if (!isVisibleTextNode(node, visibilityCache)) {
        if (record && (isExcludedTextNode(node) || scopeFor(node) !== record.scope || record.language !== languageFor(node))) releaseRecord(node, record, true);
        return;
      }

      if (!scope) scope = scopeFor(node);
      if (!scope) {
        if (record) releaseRecord(node, record, true);
        return;
      }

      if (record && (record.scope !== scope || record.language !== languageFor(node)
          || record.lookupSource !== lookupSourceFor(node, record.source))) {
        releaseRecord(node, record, true);
        record = null;
        source = node.nodeValue == null ? '' : node.nodeValue;
      }
      if (record && record.scope === scope && node.nodeValue === record.rendered) return;
      if (!source || !source.trim()) {
        if (record) releaseRecord(node, record, true);
        return;
      }

      const nearViewport = isNearViewport(node, viewportCache);
      const lookupSource = lookupSourceFor(node, source);

      let translation;
      try {
        pendingFlush = true;
        translation = service.lookup({
          scope,
          source: lookupSource,
          kind: kindFor(node),
          language: languageFor(node),
          priority: nearViewport ? visiblePriority : 100
        });
      } catch (error) {
        reportError(error, 'lookup');
        if (record) releaseRecord(node, record, true);
        return;
      }

      if (typeof translation !== 'string') {
        reportError(new TypeError('service.lookup must return a string.'), 'lookup');
        if (record) releaseRecord(node, record, true);
        return;
      }

      if (!translation || translation === lookupSource || translation === source) {
        if (record) releaseRecord(node, record, true);
        return;
      }

      applyTranslation(node, source, translation, scope, record);
    }

    function flushQueue() {
      if (typeof service.flush !== 'function') {
        reportError(new TypeError('service.flush must be a function.'), 'flush');
        return;
      }
      try {
        void Promise.resolve(service.flush()).catch(error => reportError(error, 'flush'));
      } catch (error) {
        reportError(error, 'flush');
      }
    }

    function enqueueScanTarget(target, forceVisibilityCheck) {
      if (!target) return;
      if (target.nodeType === 3) {
        scanJobs.push({ textNode: target, forceVisibilityCheck: !!forceVisibilityCheck });
        return;
      }
      if (target.nodeType !== 1 || !target.isConnected) return;
      scanJobs.push({
        walker: doc.createTreeWalker(target, global.NodeFilter.SHOW_TEXT),
        forceVisibilityCheck: !!forceVisibilityCheck
      });
    }

    function rootScanPriority(root) {
      const identity = ((root.id || '') + ' ' + (root.className || '')).toLowerCase();
      if (/detail|sheet|scene|party|profile|selected|active/.test(identity)) return -2;
      const active = doc.activeElement;
      if (active && root.contains(active)) return -1;
      try {
        const rect = root.getBoundingClientRect();
        const width = global.innerWidth || doc.documentElement.clientWidth || 0;
        const height = global.innerHeight || doc.documentElement.clientHeight || 0;
        if (rect.bottom > 0 && rect.right > 0 && rect.top < height && rect.left < width) return 0;
      } catch (_error) {
        // Keep a deterministic DOM order when layout metrics are unavailable.
      }
      return 1;
    }

    function scan() {
      refreshScheduled = false;
      scanTimer = null;
      if (destroyed) return;
      if (!enabledNow()) {
        restoreAll();
        scanJobs.length = 0;
        dirtyTargets.clear();
        forceVisibilityTargets.clear();
        fullScanRequested = false;
        return;
      }

      if (rootRefreshRequested || fullScanRequested) {
        const roots = rootElements();
        updateRootObservers(roots);
        rootRefreshRequested = false;
        if (fullScanRequested) {
          fullScanRequested = false;
          scanJobs.length = 0;
          scanVisitedTotal = 0;
          dirtyTargets.clear();
          forceVisibilityTargets.clear();
          const visibleRoots = roots.filter(root => lastRootVisibility.get(root) !== false);
          visibleRoots.sort((left, right) => rootScanPriority(left) - rootScanPriority(right));
          for (const root of visibleRoots) enqueueScanTarget(root, false);
        }
      }

      if (dirtyTargets.size) {
        let queued = 0;
        for (const target of dirtyTargets) {
          if (queued >= MAX_PENDING_WORK_ITEMS) {
            fullScanRequested = true;
            break;
          }
          enqueueScanTarget(target, forceVisibilityTargets.has(target));
          queued += 1;
        }
        dirtyTargets.clear();
        forceVisibilityTargets.clear();
      }

      visiblePriority -= 1;
      const visibilityCache = new WeakMap();
      const viewportCache = new WeakMap();
      let visitedThisSlice = 0;
      let limitReached = false;
      while (scanJobs.length && visitedThisSlice < MAX_TEXT_NODES_PER_SLICE) {
        const job = scanJobs[0];
        let node;
        if (job.textNode) {
          node = job.textNode;
          scanJobs.shift();
        } else {
          node = job.walker.nextNode();
          if (!node) {
            scanJobs.shift();
            continue;
          }
        }

        if (node.isConnected) processTextNode(node, visibilityCache, job.forceVisibilityCheck, viewportCache);
        visitedThisSlice += 1;
        scanVisitedTotal += 1;
        if (scanVisitedTotal > MAX_TEXT_NODES) {
          limitReached = true;
          scanJobs.length = 0;
          break;
        }
      }

      if (limitReached && !limitReported) {
        limitReported = true;
        reportStatus({ type: 'scan-limit', limit: MAX_TEXT_NODES, unit: 'text-nodes' });
      }

      if (scanJobs.length === 0) scanVisitedTotal = 0;

      if (pendingFlush) {
        pendingFlush = false;
        flushQueue();
      }
      if (scanJobs.length || dirtyTargets.size || rootRefreshRequested || fullScanRequested) {
        scheduleScan(0);
      }
    }

    function scheduleScan(delay) {
      if (destroyed || refreshScheduled) return;
      refreshScheduled = true;
      scanTimer = global.setTimeout(scan, Number.isFinite(delay) ? delay : 80);
    }

    function scheduleRefresh(target) {
      if (destroyed) return;
      if (target) {
        if (dirtyTargets.size >= MAX_PENDING_WORK_ITEMS && !dirtyTargets.has(target)) {
          dirtyTargets.clear();
          forceVisibilityTargets.clear();
          fullScanRequested = true;
          rootRefreshRequested = true;
        } else {
          dirtyTargets.add(target);
        }
      } else {
        fullScanRequested = true;
        rootRefreshRequested = true;
      }
      scheduleScan();
    }

    function restoreStaleTranslations() {
      for (const node of Array.from(activeNodes)) {
        const record = records.get(node);
        if (!record) {
          activeNodes.delete(node);
          continue;
        }
        if (node.nodeValue !== record.rendered) {
          releaseRecord(node, record, false);
          continue;
        }
        if (!node.isConnected || scopeFor(node) !== record.scope) {
          releaseRecord(node, record, true);
        }
      }
    }

    function handleScroll() {
      if (destroyed || !enabledNow()) return;
      if (scrollTimer !== null) global.clearTimeout(scrollTimer);
      scrollTimer = global.setTimeout(() => {
        scrollTimer = null;
        const height = global.innerHeight || doc.documentElement.clientHeight || 0;
        const width = global.innerWidth || doc.documentElement.clientWidth || 0;
        for (const root of rootObservers.keys()) {
          if (!root.isConnected) continue;
          try {
            const rect = root.getBoundingClientRect();
            if (rect.bottom > 0 && rect.right > 0 && rect.top < height && rect.left < width) {
              scheduleRefresh(root);
            }
          } catch (_error) {
            scheduleRefresh(root);
          }
        }
      }, 100);
    }

    if (typeof global.addEventListener === 'function') {
      global.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    }

    function refresh() {
      if (destroyed) return;
      for (const node of activeNodes) {
        const record = records.get(node);
        const target = record?.titleTarget;
        if (!target || record.hadTitle) continue;
        if (config.showOriginalOnHover?.() === false) {
          if (target.getAttribute('title') === record.injectedTitle) target.removeAttribute('title');
        } else if (!target.hasAttribute('title')) {
          target.setAttribute('title', record.injectedTitle);
        }
      }
      if (!enabledNow()) {
        refreshScheduled = false;
        if (scanTimer !== null) global.clearTimeout(scanTimer);
        scanTimer = null;
        fullScanRequested = false;
        rootRefreshRequested = false;
        scanJobs.length = 0;
        dirtyTargets.clear();
        forceVisibilityTargets.clear();
        fastTextNodes.clear();
        fastSubtrees.clear();
        restoreAll();
        return;
      }
      restoreStaleTranslations();
      for (const root of rootElements()) fastSubtrees.add(root);
      scheduleFastProjection();
      scheduleRefresh();
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      refreshScheduled = false;
      if (scanTimer !== null) global.clearTimeout(scanTimer);
      if (scrollTimer !== null) global.clearTimeout(scrollTimer);
      scanTimer = null;
      scrollTimer = null;
      if (typeof global.removeEventListener === 'function') {
        global.removeEventListener('scroll', handleScroll, true);
      }
      if (bodyObserver) bodyObserver.disconnect();
      bodyObserver = null;
      for (const observer of rootObservers.values()) observer.disconnect();
      rootObservers.clear();
      scanJobs.length = 0;
      dirtyTargets.clear();
      forceVisibilityTargets.clear();
      fastTextNodes.clear();
      fastSubtrees.clear();
      restoreAll();
    }

    bindBodyObserver();
    refresh();

    return { refresh, destroy, resetProjection() { restoreAll(); refresh(); } };
  }

  global.TextAdventureDisplayView = { create };
})(typeof window !== 'undefined' ? window : null);
