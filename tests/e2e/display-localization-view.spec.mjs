import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const viewScriptPath = fileURLToPath(new URL('../../src/display-localization-view.js', import.meta.url));

function key(scope, kind, source) {
  return [scope, kind, source].join('\u0000');
}

async function installView(page, { html, dictionary = {}, enabled = true, roots = ['#world'] }) {
  await page.setContent('<main id="world" data-scope="world">' + html + '</main>');
  await page.addScriptTag({ path: viewScriptPath });
  await page.evaluate(({ roots, dictionary, enabled }) => {
    window.displayDictionary = { ...dictionary };
    window.displayCacheAvailable = true;
    window.displayCalls = [];
    window.displayPeekCalls = [];
    window.displayFlushCalls = [];
    window.scopeNodeTypes = [];
    window.displayEnabled = enabled;
    window.displayService = {
      lookup(request) {
        window.displayCalls.push({ ...request });
        const entryKey = [request.scope, request.kind, request.source].join('\u0000');
        if (window.displayCacheAvailable === false) return request.source;
        return Object.prototype.hasOwnProperty.call(window.displayDictionary, entryKey)
          ? window.displayDictionary[entryKey]
          : request.source;
      },
      peek(request) {
        window.displayPeekCalls.push({ ...request });
        const entryKey = [request.scope, request.kind, request.source].join('\u0000');
        if (window.displayCacheAvailable === false) return request.source;
        return Object.prototype.hasOwnProperty.call(window.displayDictionary, entryKey)
          ? window.displayDictionary[entryKey]
          : request.source;
      },
      flush() {
        window.displayFlushCalls.push(Date.now());
        return Promise.resolve();
      }
    };
    window.displayView = window.TextAdventureDisplayView.create({
      service: window.displayService,
      roots,
      getScope(node) {
        window.scopeNodeTypes.push(node && node.nodeType);
        const surface = node && node.parentElement && node.parentElement.closest('[data-scope]');
        return surface ? surface.getAttribute('data-scope') : '';
      },
      isEnabled: () => window.displayEnabled
    });
  }, { roots, dictionary, enabled });
  await page.waitForTimeout(130);
}

test('short names and aliases keep distinct translations alongside the full name', async ({ page }) => {
  await installView(page, {
    html: '<p><span id="actor" data-display-kind="name">Veska</span><span id="full" data-display-kind="name">Veska Blackthorn</span><span id="alias" data-display-kind="name">Little Thorn</span></p>',
    dictionary: { [key('world', 'name', 'Veska Blackthorn')]: '维斯卡·黑棘', [key('world', 'name', 'Veska')]: '维斯卡', [key('world', 'name', 'Little Thorn')]: '小棘' }
  });
  await expect(page.locator('#actor')).toHaveText('维斯卡');
  await expect(page.locator('#full')).toHaveText('维斯卡·黑棘');
  await expect(page.locator('#alias')).toHaveText('小棘');
  await expect(page.locator('#actor')).toHaveAttribute('title', 'Veska');
  expect(await page.evaluate(() => window.displayPeekCalls.some(row => row.source === 'Veska Blackthorn' && row.kind === 'name'))).toBe(true);
  await page.evaluate(() => { window.displayEnabled = false; window.displayView.refresh(); });
  await expect(page.locator('#actor')).toHaveText('Veska');
  await page.evaluate(() => { window.displayEnabled = true; window.displayView.refresh(); });
  await expect(page.locator('#actor')).toHaveText('维斯卡');
  await expect(page.locator('#alias')).toHaveText('小棘');
});

test('only translates visible public text nodes and keeps form and hidden text intact', async ({ page }) => {
  await installView(page, {
    html: `
      <p id="visible">Hello</p>
      <p id="hidden" hidden>Hidden copy</p>
      <p id="ariaHidden" aria-hidden="true">Aria copy</p>
      <div id="closedPanel" style="display:none"><span>Closed copy</span></div>
      <input id="input" value="Input copy">
      <textarea id="textarea">Textarea copy</textarea>
      <select id="select"><option>Option copy</option></select>
      <button id="button">Action</button>
      <code>Code copy</code>
      <pre>Pre copy</pre>
      <svg><text>Vector copy</text></svg>
      <div contenteditable="true">Editor copy</div>
      <span data-i18n>Static i18n copy</span>
      <span data-display-original>Original hint copy</span>
      <span data-portrait-initial>Portrait initial copy</span>
      <details id="details">
        <summary id="detailsTitle">Details title</summary>
        <p id="detailsBody">Closed details body</p>
      </details>
      <div style="position:absolute;left:-10000px"><span id="offscreen">Offscreen story</span></div>
    `,
    dictionary: {
      [key('world', 'text', 'Hello')]: '你好',
      [key('world', 'text', 'Action')]: '行动',
      [key('world', 'text', 'Details title')]: '详情标题',
      [key('world', 'text', 'Offscreen story')]: '屏幕外条目'
    }
  });

  expect(await page.locator('#visible').textContent()).toBe('你好');
  expect(await page.locator('#button').textContent()).toBe('行动');
  expect(await page.locator('#detailsTitle').textContent()).toBe('详情标题');
  expect(await page.locator('#detailsBody').textContent()).toBe('Closed details body');
  expect(await page.locator('#offscreen').textContent()).toBe('屏幕外条目');

  for (const selector of [
    '#hidden',
    '#ariaHidden',
    '#closedPanel',
    'code',
    'pre',
    'svg',
    '[contenteditable]',
    '[data-i18n]',
    '[data-display-original]',
    '[data-portrait-initial]'
  ]) {
    const node = page.locator(selector).first();
    expect(await node.textContent()).not.toContain('译');
  }

  expect(await page.locator('#input').inputValue()).toBe('Input copy');
  expect(await page.locator('#textarea').inputValue()).toBe('Textarea copy');
  expect(await page.locator('#select').inputValue()).toBe('Option copy');
  const calls = await page.evaluate(() => window.displayCalls);
  expect(await page.evaluate(() => window.displayPeekCalls)).toContainEqual(expect.objectContaining({ source: 'Hello', kind: 'text' }));
  expect(calls.some(call => call.source === 'Hidden copy')).toBe(false);
  expect(calls.some(call => call.source === 'Closed details body')).toBe(false);
});

test('uses name kinds for names and gives translated leaves an original title', async ({ page }) => {
  await installView(page, {
    html: `
      <h1 id="heading">Foggy Gate</h1>
      <strong id="strongName">The Warden</strong>
      <dl><dt id="race">Ashborn</dt></dl>
      <span id="profileName">Mira</span>
      <span id="detailSheetTitle">North Tower</span>
      <span id="explicitName" data-display-kind="name">Explicit name</span>
      <strong id="explicitText" data-display-kind="text">Forced prose</strong>
      <p id="narrativeRecord" data-surface="narrative-record">Existing narrative source</p>
      <li id="location" data-entity-id="north-gate">North Gate</li>
      <p id="description">A cold wind rises.</p>
      <span id="preserveTitle" title="Keep this title">Old Harbor</span>
    `,
    dictionary: {
      [key('world', 'name', 'Foggy Gate')]: '雾门',
      [key('world', 'name', 'The Warden')]: '守望者',
      [key('world', 'name', 'Ashborn')]: '灰裔',
      [key('world', 'name', 'Mira')]: '米拉',
      [key('world', 'name', 'North Tower')]: '北塔',
      [key('world', 'name', 'Explicit name')]: '显式名称',
      [key('world', 'text', 'Forced prose')]: '强调正文',
      [key('world', 'text', 'Existing narrative source')]: '应当排除',
      [key('world', 'name', 'North Gate')]: '北门',
      [key('world', 'text', 'A cold wind rises.')]: '寒风升起。',
      [key('world', 'name', 'Old Harbor')]: '旧港'
    }
  });

  expect(await page.locator('#heading').textContent()).toBe('雾门');
  expect(await page.locator('#strongName').textContent()).toBe('守望者');
  expect(await page.locator('#race').textContent()).toBe('灰裔');
  expect(await page.locator('#profileName').textContent()).toBe('米拉');
  expect(await page.locator('#detailSheetTitle').textContent()).toBe('北塔');
  expect(await page.locator('#explicitName').textContent()).toBe('显式名称');
  expect(await page.locator('#explicitText').textContent()).toBe('强调正文');
  expect(await page.locator('#narrativeRecord').textContent()).toBe('Existing narrative source');
  expect(await page.locator('#location').textContent()).toBe('北门');
  expect(await page.locator('#description').textContent()).toBe('寒风升起。');
  expect(await page.locator('#heading').getAttribute('title')).toBe('Foggy Gate');
  expect(await page.locator('#preserveTitle').getAttribute('title')).toBe('Keep this title');
  const calls = await page.evaluate(() => window.displayCalls);
  const projections = await page.evaluate(() => [...window.displayCalls, ...window.displayPeekCalls]);
  expect(projections).toContainEqual(expect.objectContaining({ source: 'Foggy Gate', kind: 'name' }));
  expect(projections).toContainEqual(expect.objectContaining({ source: 'North Gate', kind: 'name' }));
  expect(projections).toContainEqual(expect.objectContaining({ source: 'Explicit name', kind: 'name' }));
  expect(projections).toContainEqual(expect.objectContaining({ source: 'Forced prose', kind: 'text' }));
  expect(calls.some(call => call.source === 'Existing narrative source')).toBe(false);
  expect(projections).toContainEqual(expect.objectContaining({ source: 'A cold wind rises.', kind: 'text' }));
});

test('restores original text and removes only its own title as soon as disabled', async ({ page }) => {
  await installView(page, {
    html: '<p id="line">Before the storm</p>',
    dictionary: {
      [key('world', 'text', 'Before the storm')]: '风暴来临前'
    }
  });

  expect(await page.locator('#line').textContent()).toBe('风暴来临前');
  expect(await page.locator('#line').getAttribute('title')).toBe('Before the storm');
  await page.evaluate(() => {
    window.displayEnabled = false;
    window.displayView.refresh();
  });

  expect(await page.locator('#line').textContent()).toBe('Before the storm');
  expect(await page.locator('#line').getAttribute('title')).toBeNull();
});

test('detects app text rewrites and translates the new source', async ({ page }) => {
  await installView(page, {
    html: '<p id="line">First source</p>',
    dictionary: {
      [key('world', 'text', 'First source')]: '第一条',
      [key('world', 'text', 'Second source')]: '第二条'
    }
  });

  await page.evaluate(() => {
    document.querySelector('#line').firstChild.nodeValue = 'Second source';
  });
  await expect(page.locator('#line')).toHaveText('第二条');
  expect(await page.locator('#line').getAttribute('title')).toBe('Second source');
  const calls = await page.evaluate(() => window.displayCalls);
  expect(await page.evaluate(() => [...window.displayCalls, ...window.displayPeekCalls]
    .some(call => call.source === 'Second source'))).toBe(true);
});

test('uses the current node scope after a world switch and ignores late old-scope changes', async ({ page }) => {
  await installView(page, {
    html: '<p id="line">Shared label</p>',
    dictionary: {
      [key('world', 'text', 'Shared label')]: '旧世界译文'
    }
  });

  expect(await page.locator('#line').textContent()).toBe('旧世界译文');
  await page.evaluate(() => {
    document.querySelector('#world').setAttribute('data-scope', 'session');
    window.displayDictionary[[ 'session', 'text', 'Shared label' ].join('\u0000')] = '会话译文';
    window.displayView.refresh();
  });
  await expect(page.locator('#line')).toHaveText('会话译文');

  await page.evaluate(() => {
    window.displayDictionary[[ 'world', 'text', 'Shared label' ].join('\u0000')] = '迟到的旧译文';
    window.displayView.refresh();
  });
  expect(await page.locator('#line').textContent()).toBe('会话译文');
  expect(await page.evaluate(() => window.scopeNodeTypes.every(type => type === 3))).toBe(true);
  const scopes = await page.evaluate(() => [...window.displayCalls, ...window.displayPeekCalls].map(call => call.scope));
  expect(scopes).toContain('world');
  expect(scopes).toContain('session');
});

test('renders service output as text so translation strings cannot create markup', async ({ page }) => {
  const injected = '<img src=x onerror="window.xssRan=true">危险文本';
  await installView(page, {
    html: '<p id="line">Markup source</p>',
    dictionary: {
      [key('world', 'text', 'Markup source')]: injected
    }
  });

  expect(await page.locator('#line').textContent()).toBe(injected);
  expect(await page.locator('#line img').count()).toBe(0);
  expect(await page.evaluate(() => window.xssRan || false)).toBe(false);
});

test('does not schedule repeated scans from its own Text node projection', async ({ page }) => {
  await installView(page, {
    html: '<p id="line">Stable source</p>',
    dictionary: {
      [key('world', 'text', 'Stable source')]: '稳定文本'
    }
  });

  const stableCallCount = await page.evaluate(() => window.displayCalls.length);
  const stableFlushCount = await page.evaluate(() => window.displayFlushCalls.length);
  expect(await page.locator('#line').textContent()).toBe('稳定文本');
  expect(await page.evaluate(() => window.displayPeekCalls.length)).toBeGreaterThan(0);
  await page.waitForTimeout(260);
  expect(await page.evaluate(() => window.displayCalls.length)).toBe(stableCallCount);
  expect(await page.evaluate(() => window.displayFlushCalls.length)).toBe(stableFlushCount);
});

test('restores removed translations and stops tracking detached nodes', async ({ page }) => {
  await installView(page, {
    html: '<p id="line">Source before redraw</p>',
    dictionary: {
      [key('world', 'text', 'Source before redraw')]: '重绘前'
    }
  });

  const wasRemoved = await page.evaluate(() => {
    window.detachedTextNode = document.querySelector('#line').firstChild;
    document.querySelector('#world').replaceChildren(document.createElement('div'));
    return window.detachedTextNode.nodeValue;
  });
  expect(wasRemoved).toBe('重绘前');
  await page.waitForTimeout(130);
  expect(await page.evaluate(() => window.detachedTextNode.nodeValue)).toBe('Source before redraw');

  await page.evaluate(() => {
    window.detachedTextNode.nodeValue = 'Detached app value';
    window.displayView.destroy();
  });
  expect(await page.evaluate(() => window.detachedTextNode.nodeValue)).toBe('Detached app value');
});

test('keeps an existing projection when its source entry is evicted from the service cache', async ({ page }) => {
  await installView(page, {
    html: '<p id="line">Cached label</p>',
    dictionary: {
      [key('world', 'text', 'Cached label')]: '已缓存译文'
    }
  });

  const callsBeforeEviction = await page.evaluate(() => window.displayCalls.length);
  await page.evaluate(() => {
    window.displayCacheAvailable = false;
    window.displayView.refresh();
  });
  await page.waitForTimeout(130);

  expect(await page.locator('#line').textContent()).toBe('已缓存译文');
  expect(await page.evaluate(() => window.displayCalls.length)).toBe(callsBeforeEviction);
});

test('cached translations survive rerenders before the next painted frame', async ({ page }) => {
  await installView(page, {
    html: '<p id="description">A cold wind rises.</p>',
    dictionary: { [key('world', 'text', 'A cold wind rises.')]: '寒风渐起。' }
  });
  const frames = await page.evaluate(async () => {
    const samples = [];
    const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => {
      samples.push(document.querySelector('#description').textContent);
      resolve();
    }));
    // Render from source data, as selecting a card or changing a tab does.
    document.querySelector('#world').innerHTML = '<p id="description">A cold wind rises.</p>';
    await nextFrame();
    document.querySelector('#description').firstChild.nodeValue = 'A cold wind rises.';
    await nextFrame();
    // Hidden panels retain their translated text when reopened.
    document.querySelector('#world').hidden = true;
    await nextFrame();
    document.querySelector('#world').hidden = false;
    await nextFrame();
    return [samples[0], samples[1], samples[3]];
  });
  expect(frames).toEqual(['寒风渐起。', '寒风渐起。', '寒风渐起。']);
});


test('projects a changed detail before paint while bounding cached work for a large list', async ({ page }) => {
  await installView(page, {
    html: '<ul id="storyStartList"></ul><p id="storyStartDetail" class="selected">Previous detail</p>',
    roots: ['#storyStartList', '#storyStartDetail'],
    dictionary: {
      [key('world', 'text', 'Previous detail')]: '旧详情',
      [key('world', 'text', 'North Gate')]: '北门',
      [key('world', 'text', 'Story 0')]: '故事零'
    }
  });

  const firstFrame = await page.evaluate(() => new Promise(resolve => {
    const list = document.querySelector('#storyStartList');
    const detail = document.querySelector('#storyStartDetail').firstChild;
    detail.nodeValue = 'North Gate';

    const fragment = document.createDocumentFragment();
    for (let index = 0; index < 1200; index += 1) {
      const item = document.createElement('li');
      item.textContent = 'Story ' + index;
      fragment.appendChild(item);
    }
    list.replaceChildren(fragment);

    requestAnimationFrame(() => resolve({
      detail: document.querySelector('#storyStartDetail').textContent,
      firstItem: list.firstElementChild.textContent
    }));
  }));

  expect(firstFrame.detail).toBe('北门');
  expect(firstFrame.firstItem).toBe('故事零');
  expect(await page.evaluate(() => window.displayPeekCalls.some(call => call.source === 'North Gate'))).toBe(true);
});

test('keeps mutation work local for repeated clicks in a large panel', async ({ page }) => {
  const rows = Array.from({ length: 1400 }, (_, index) => '<li>Row ' + index + '</li>').join('');
  await installView(page, {
    html: '<button id="toggle">Stable label</button><ul id="bulk" style="height:120px;overflow:auto">' +
      rows + '</ul>',
    dictionary: {
      [key('world', 'text', 'Stable label')]: '稳定标签'
    }
  });
  await page.waitForTimeout(250);

  const before = await page.evaluate(() => {
    const originalGetComputedStyle = window.getComputedStyle.bind(window);
    const originalRect = Element.prototype.getBoundingClientRect;
    const originalClientRects = Range.prototype.getClientRects;
    window.localizationMetrics = { styleReads: 0, rectReads: 0, rangeReads: 0 };
    window.getComputedStyle = (...args) => {
      window.localizationMetrics.styleReads += 1;
      return originalGetComputedStyle(...args);
    };
    Element.prototype.getBoundingClientRect = function () {
      window.localizationMetrics.rectReads += 1;
      return originalRect.call(this);
    };
    Range.prototype.getClientRects = function () {
      window.localizationMetrics.rangeReads += 1;
      return originalClientRects.call(this);
    };
    return {
      lookups: window.displayCalls.length,
      flushes: window.displayFlushCalls.length
    };
  });

  for (let index = 0; index < 8; index += 1) {
    await page.evaluate(index => {
      const button = document.querySelector('#toggle');
      button.classList.toggle('unrelated-' + (index % 2));
    }, index);
    await page.waitForTimeout(15);
  }
  await page.waitForTimeout(130);

  const after = await page.evaluate(() => ({
    lookups: window.displayCalls.length,
    flushes: window.displayFlushCalls.length,
    ...window.localizationMetrics
  }));
  expect(await page.locator('#toggle').textContent()).toBe('稳定标签');
  expect(after.lookups).toBe(before.lookups);
  expect(after.flushes).toBe(before.flushes);
  expect(after.rangeReads).toBe(0);
  expect(after.rectReads).toBe(0);
  expect(after.styleReads).toBeLessThan(40);
});

test('cached lower list rows and hidden panels stay localized in the first frame without new requests', async ({ page }) => {
  const dictionary = Object.fromEntries(Array.from({ length: 1200 }, (_, i) => [key('world', 'text', 'Cached row ' + i), '已译条目 ' + i]));
  await installView(page, { html: '<ul id="list" style="height:120px;overflow:auto"></ul>', dictionary });
  const result = await page.evaluate(async () => {
    const list = document.querySelector('#list');
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    list.innerHTML = Array.from({ length: 1200 }, (_, i) => '<li>Cached row ' + i + '</li>').join('');
    list.scrollTop = list.scrollHeight;
    await frame();
    const samples = [list.lastElementChild.textContent];
    document.querySelector('#world').hidden = true;
    await new Promise(resolve => setTimeout(resolve, 160));
    samples.push(list.lastElementChild.textContent);
    document.querySelector('#world').hidden = false;
    await frame();
    samples.push(list.lastElementChild.textContent);
    list.innerHTML = '<li>Cached row 1199</li>';
    await frame();
    samples.push(list.firstElementChild.textContent);
    return { samples, calls: window.displayCalls.length };
  });
  expect(result.samples).toEqual(Array(4).fill('已译条目 1199'));
  expect(result.calls).toBe(0);
  await page.evaluate(() => { window.displayEnabled = false; window.displayView.refresh(); });
  await expect(page.locator('#list li')).toHaveText('Cached row 1199');
});


test('creator page queues offscreen cards behind visible text and promotes newly viewed text', async ({ page }) => {
  const cards = Array.from({ length: 400 }, (_, i) => '<label style="display:block;height:180px"><strong>Background title ' + i + '</strong><p>Background description ' + i + '</p><small>strength +1 health +5 bonus ' + i + '</small></label>').join('');
  await installView(page, { html: '<div id="creator" style="height:380px;overflow:auto"><div class="character-editor-options">' + cards + '</div></div>' });
  const before = await page.evaluate(() => window.displayCalls);
  expect(before.some(row => row.source === 'Background description 0')).toBe(true);
  expect(before.some(row => row.source === 'strength +1 health +5 bonus 0')).toBe(true);
  await expect.poll(() => page.evaluate(() => window.displayCalls.some(row => row.source === 'Background title 399'))).toBe(true);
  expect(before.find(row => row.source === 'Background title 20').priority).toBeGreaterThan(before[0].priority);
  await page.locator('#creator').evaluate(node => { node.scrollTop = 180 * 200; });
  await expect.poll(() => page.evaluate(() => window.displayCalls.some(row => row.source === 'Background description 200'))).toBe(true);
  const after = await page.evaluate(() => window.displayCalls);
  await expect.poll(() => page.evaluate(() => Math.min(...window.displayCalls.filter(row => row.source === 'Background description 200').map(row => row.priority)))).toBeLessThan(before[0].priority);
});
