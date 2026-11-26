// Wave 1 Batch W1-B02 regression tests: W5-S3-01 (mobile portrait HUD 2-row grid & order visibility)
import { garden, click, contrastReport } from './helpers.mjs';

export const tests = [
  {
    name: 'W5-S3-01: mobile portrait HUD uses a 2-row grid (<=134px) and shows top 2 active work orders with tap-to-expand',
    viewports: ['mobile'],
    async run(t) {
      const s = await garden(t, { seed: 7, day: 0, at: 'start', time: 600 });
      t.expect(s.orders.length >= 3, `at least 3 active orders seeded (${s.orders.length})`);
      await t.waitForStable();

      const m = await t.page.evaluate(() => {
        const hud = document.getElementById('hud');
        const hudL = hud.querySelector('.hud-l');
        const hStats = hud.querySelector('.h-stats');
        const btns = [...hud.querySelectorAll('.hbtn')];
        const quest = document.getElementById('h-quest');
        const qList = quest.querySelector('.q-list');
        const qs = qList ? [...qList.querySelectorAll('.q')] : [];
        const visibleQs = qs.filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0);
        const hiddenQs = qs.filter((el) => getComputedStyle(el).display === 'none');
        const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
        const minFont = Math.min(...[...hud.querySelectorAll('*')].filter((e) => e.childNodes.length && e.textContent.trim()).map((e) => parseFloat(getComputedStyle(e).fontSize)));
        return {
          hudDisplay: getComputedStyle(hud).display,
          hud: rect(hud),
          hudL: rect(hudL),
          hStats: rect(hStats),
          btns: btns.map((b) => ({ rect: rect(b), hasSvg: !!b.querySelector('svg'), text: b.textContent.trim() })),
          quest: rect(quest),
          hasQList: !!qList,
          directQCount: [...quest.children].filter((c) => c.classList.contains('q')).length,
          totalQs: qs.length,
          visibleCount: visibleQs.length,
          hiddenCount: hiddenQs.length,
          expanded: quest.getAttribute('aria-expanded'),
          minFont,
        };
      });

      t.equal(m.hudDisplay, 'grid', 'mobile #hud uses CSS Grid');
      t.equal(m.hasQList, true, '#h-quest wraps orders inside .q-list');
      t.equal(m.directQCount, 0, '.q items are not direct children of #h-quest');
      t.equal(m.visibleCount, 2, `top 2 active work orders are visible on 390x844 (got ${m.visibleCount})`);
      t.equal(m.hiddenCount, m.totalQs - 2, '3rd+ orders are collapsed until expanded');
      t.equal(m.expanded, 'false', '#h-quest starts collapsed');

      // Row 1 alignment: hud-l, h-stats, and all 3 hbtn share Row 1 with zero horizontal overlap.
      t.expect(Math.abs(m.hudL.top - m.hStats.top) <= 4, `hud-l and h-stats share Row 1 (${m.hudL.top} vs ${m.hStats.top})`);
      t.expect(m.hudL.right <= m.hStats.left + 1, `hud-l does not overlap h-stats (${m.hudL.right} <= ${m.hStats.left})`);
      t.equal(m.btns.length, 3, '3 HUD buttons present');
      for (const [i, b] of m.btns.entries()) {
        t.expect(b.hasSvg && b.text === '', `HUD button ${i + 1} uses inline SVG (no emoji text "${b.text}")`);
        t.expect(b.rect.width >= 44 && b.rect.height >= 44, `HUD button ${i + 1} >= 44x44 (${b.rect.width}x${b.rect.height})`);
        t.expect(Math.abs(b.rect.top - m.hudL.top) <= 4, `HUD button ${i + 1} sits on Row 1 (${b.rect.top} vs ${m.hudL.top})`);
        t.expect(b.rect.right <= 390.5, `HUD button ${i + 1} stays within 390px viewport (${b.rect.right})`);
      }
      t.expect(m.hStats.right <= m.btns[0].rect.left + 1, `h-stats does not overlap HUD buttons (${m.hStats.right} <= ${m.btns[0].rect.left})`);

      // Row 2: #h-quest sits cleanly beneath Row 1; total #hud height <= 134px; font floor >= 11px.
      const row1Bottom = Math.max(m.hudL.bottom, m.hStats.bottom, ...m.btns.map((b) => b.rect.bottom));
      t.expect(m.quest.top >= row1Bottom - 1, `#h-quest sits on Row 2 below Row 1 (${m.quest.top} >= ${row1Bottom})`);
      t.expect(m.hud.height <= 134, `mobile portrait #hud height ${m.hud.height.toFixed(1)}px <= 134px`);
      t.expect(m.minFont >= 11, `HUD text font floor ${m.minFont}px >= 11px`);

      await t.checkLayout();
      const cr = await contrastReport(t.page);
      t.equal(cr.fails.length, 0, `HUD passes WCAG contrast (${cr.fails.map((f) => f.text).join(', ')})`);
      await t.shot('w1-b02-portrait-hud');

      // Tap-to-expand reveals all active orders, tapping again collapses back to 2.
      await t.page.click('#h-quest');
      const expanded = await t.page.evaluate(() => {
        const q = document.getElementById('h-quest');
        const qs = [...q.querySelectorAll('.q-list .q')];
        return {
          attr: q.getAttribute('aria-expanded'),
          visible: qs.filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0).length,
          total: qs.length,
        };
      });
      t.equal(expanded.attr, 'true', 'tapping #h-quest expands work orders');
      t.equal(expanded.visible, expanded.total, `all ${expanded.total} active orders visible when expanded`);
      await t.shot('w1-b02-portrait-hud-expanded');

      await t.page.click('#h-quest');
      const collapsed = await t.page.evaluate(() => {
        const q = document.getElementById('h-quest');
        const qs = [...q.querySelectorAll('.q-list .q')];
        return {
          attr: q.getAttribute('aria-expanded'),
          visible: qs.filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0).length,
        };
      });
      t.equal(collapsed.attr, 'false', 'tapping #h-quest again collapses work orders');
      t.equal(collapsed.visible, 2, 'collapsing restores top 2 active orders');

      // 150% text size on mobile portrait keeps strict 2-row grid <= 134px and >= 11px font floor.
      await t.game('scene', 'settings');
      await click(t, 'text', '1.5');
      await t.game('act', 'closeAll');
      await t.waitForStable();
      const big = await t.page.evaluate(() => {
        const hud = document.getElementById('hud');
        const qs = [...hud.querySelectorAll('.q-list .q')].filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0);
        const minFont = Math.min(...[...hud.querySelectorAll('*')].filter((e) => e.childNodes.length && e.textContent.trim()).map((e) => parseFloat(getComputedStyle(e).fontSize)));
        return { height: hud.getBoundingClientRect().height, visibleQs: qs.length, minFont };
      });
      t.expect(big.height <= 134, `150% mobile #hud height ${big.height.toFixed(1)}px <= 134px`);
      t.expect(big.visibleQs >= 1, `150% mobile shows at least 1 active order (${big.visibleQs})`);
      t.expect(big.minFont >= 11, `150% mobile HUD font floor ${big.minFont}px >= 11px`);
      await t.checkLayout();
      await t.game('scene', 'settings');
      await click(t, 'text', '1');
      await t.game('act', 'closeAll');
    },
  },
];
