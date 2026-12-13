import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
test('compact names stay on one line and preview retains identity and health', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 650 });
  await page.setContent(`<button class="party-member scene-npc-card" style="position:relative;width:70px;height:100px"><small class="party-member-name">伊莉奥拉</small></button>
    <aside id="characterHoverCard" style="left:100px;top:30px"><strong>蒙面者伊莉奥拉</strong><span class="character-hover-role">奥术施法者</span><div class="resource-meter-row"><span class="resource-meter-label"><span>生命值</span><b>101 / 101</b></span><i><em style="width:100%;background:#43c97a"></em></i></div></aside>
    <section id="characterPanel"><h2 id="profileName" style="width:120px"><span>蒙面者</span><span>伊莉奥拉</span></h2></section>`);
  await page.addStyleTag({ path: fileURLToPath(new URL('../../src/styles.css', import.meta.url)) });
  const label = page.locator('.party-member-name');
  await expect(label).toHaveCSS('white-space', 'nowrap');
  await expect(label).toHaveCSS('bottom', '3px');
  await expect(page.locator('#characterHoverCard')).toHaveCSS('border-radius', '16px');
  await expect(page.locator('#characterHoverCard')).toContainText('奥术施法者');
  await expect(page.locator('#characterHoverCard')).toContainText('101 / 101');
  await expect(page.locator('#profileName')).toHaveCSS('white-space', 'normal');
  await expect(page.locator('#profileName span').last()).toHaveCSS('white-space', 'nowrap');
  const pieces = await page.locator('#profileName span').evaluateAll(nodes => nodes.map(node => ({ top: node.getBoundingClientRect().top, height: node.getBoundingClientRect().height })));
  expect(pieces[1].top).toBeGreaterThan(pieces[0].top);
  await page.screenshot({ path: '.cache/character-hover-layout.png' });
});
