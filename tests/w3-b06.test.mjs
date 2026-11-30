// Wave 3 Batch W3-B06 regression tests (WF-5 layout_ergonomics): W5-S3-05 modal touch-scroll overrides, sticky
// modal headers with a bottom scroll fade, and the Pack grid split into labeled Hotbar (slots 1-8) and Pack
// (slots 9-24) groups that keep whole hotbar rows (4x2 at <= 420 px, 8x1 above).
import { garden } from './helpers.mjs';

const packGeo = (page) => page.evaluate(() => {
  const grid = document.querySelector('#screen .grid');
  const r = (e) => e.getBoundingClientRect();
  const slots = [...grid.querySelectorAll('.slot')].map((s) => { const b = r(s); return { l: b.left, t: b.top, b: b.bottom, w: b.width, h: b.height }; });
  const heads = [...grid.querySelectorAll('.inv-h')].map((h) => ({ text: h.textContent.trim(), t: r(h).top, b: r(h).bottom }));
  return { cols: getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length, slots, heads, fits: grid.scrollWidth <= grid.clientWidth + 1, sw: document.documentElement.scrollWidth };
});

export const tests = [
  {
    name: 'W5-S3-05: Pack grid shows labeled Hotbar (slots 1-8, 4x2 at <= 420 px, 8x1 above) and Pack (slots 9-24) groups',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const sizes = t.viewport === 'mobile' ? [[390, 844], [320, 568], [420, 844], [421, 844], [430, 932], [600, 900], [844, 390]] : [[1280, 800]];
      for (const [w, h] of sizes) {
        if (t.viewport === 'mobile') await t.page.setViewportSize({ width: w, height: h });
        await t.game('scene', 'inventory');
        await t.waitFrames(2);
        const g = await packGeo(t.page);
        const want = w <= 420 ? 4 : 8;
        t.equal(g.heads.map((x) => x.text), ['Hotbar · slots 1–8', 'Pack · slots 9–24'], `${w}x${h} Hotbar and Pack group labels`);
        t.equal(g.slots.length, 24, `${w}x${h} 24 slots`);
        t.equal(g.cols, want, `${w}x${h} grid has ${want} columns`);
        const hbRows = new Set(g.slots.slice(0, 8).map((s) => Math.round(s.t))).size;
        t.equal(hbRows, 8 / want, `${w}x${h} hotbar slots 1-8 fill ${8 / want} whole row(s)`);
        const hbBottom = Math.max(...g.slots.slice(0, 8).map((s) => s.b));
        const pkTop = Math.min(...g.slots.slice(8).map((s) => s.t));
        t.expect(g.heads[0].b <= g.slots[0].t + 0.5, `${w}x${h} Hotbar label sits above slot 1`);
        t.expect(hbBottom <= g.heads[1].t + 0.5 && g.heads[1].b <= pkTop + 0.5, `${w}x${h} Pack label separates hotbar (bottom ${hbBottom.toFixed(1)}) from Pack slots (top ${pkTop.toFixed(1)})`);
        t.expect(Math.abs(g.slots[8].l - g.slots[0].l) < 0.5 && Math.abs(g.slots[want].l - g.slots[0].l) < 0.5, `${w}x${h} Pack columns line up under the hotbar columns`);
        const minW = Math.min(...g.slots.map((s) => s.w));
        t.expect(minW >= 40 && g.slots.every((s) => Math.abs(s.w - s.h) < 1), `${w}x${h} slots stay square and >= 40 px (min ${minW.toFixed(1)})`);
        t.expect(g.fits && g.sw <= w, `${w}x${h} grid fits its panel with no horizontal overflow`);
        if (t.viewport === 'mobile' && w === 390) {
          // Arrow keys cross the Pack label and keep the column: slot 6 (index 5) -> slot 10 (index 9).
          await t.page.focus('#screen .grid .slot[data-arg="5"]');
          await t.page.keyboard.press('ArrowDown');
          t.equal(await t.page.evaluate(() => document.activeElement?.dataset?.arg), '9', '390 px ArrowDown from slot 6 lands on Pack slot 10 in the same column');
          await t.shot('w3-b06-pack-390');
        }
        if (w === 430 || w === 1280) await t.shot(`w3-b06-pack-${w}`);
        if (w === 320) await t.checkLayout();
        await t.game('act', 'closeAll');
      }
      if (t.viewport === 'mobile') await t.page.setViewportSize({ width: 390, height: 844 });
    },
  },
  {
    name: 'W5-S3-05: modal panels pan vertically and contain overscroll, keep a sticky header, and show a bottom scroll fade',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      // Journal > Calendar in a short window, shortened further until its panel overflows.
      const w = t.viewport === 'mobile' ? 390 : 1280;
      let short = [w, 480];
      await t.game('scene', 'journal');
      await t.page.click('[data-act="jtab"][data-arg="calendar"]');
      for (const h of [480, 420, 360, 300]) {
        short = [w, h];
        await t.page.setViewportSize({ width: w, height: h });
        await t.waitFrames(2);
        if (await t.page.evaluate(() => { const p = document.querySelector('#screen .panel'); return p.scrollHeight > p.clientHeight + 4; })) break;
      }
      const css = await t.page.evaluate(() => {
        const s = document.getElementById('screen'), p = s.querySelector('.panel');
        const cs = (e) => getComputedStyle(e);
        return { sTouch: cs(s).touchAction, pTouch: cs(p).touchAction, sOver: cs(s).overscrollBehaviorY, pOver: cs(p).overscrollBehaviorY, bodyTouch: cs(document.body).touchAction, attach: cs(p).backgroundAttachment, scrolls: p.scrollHeight > p.clientHeight + 4 };
      });
      t.equal([css.sTouch, css.pTouch], ['pan-y', 'pan-y'], '#screen and .panel allow vertical touch panning (body stays touch-action: none)');
      t.equal(css.bodyTouch, 'none', 'game surface keeps touch-action: none');
      t.equal([css.sOver, css.pOver], ['contain', 'contain'], '#screen and .panel contain overscroll');
      t.expect(/^local, scroll/.test(css.attach), `.panel carries a local cover over a fixed bottom scroll shadow (${css.attach})`);
      t.expect(css.scrolls, `${short[0]}x${short[1]} Journal panel overflows, so it scrolls`);
      await t.shot('w3-b06-scroll-top');
      const stuck = await t.page.evaluate(() => {
        const p = document.querySelector('#screen .panel');
        p.scrollTop = p.scrollHeight;
        const row = p.querySelector(':scope > .row.spread:first-child'), close = row.querySelector('[data-act="close"]');
        const pr = p.getBoundingClientRect(), rr = row.getBoundingClientRect(), cr = close.getBoundingClientRect();
        const bt = parseFloat(getComputedStyle(p).borderTopWidth);
        return { scrolled: p.scrollTop, pTop: pr.top + bt, rowTop: rr.top, closeTop: cr.top, closeBottom: cr.bottom, pBottom: pr.bottom, pos: getComputedStyle(row).position, bg: getComputedStyle(row).backgroundColor };
      });
      t.expect(stuck.scrolled > 0, `Journal panel scrolled (${stuck.scrolled}px)`);
      t.equal(stuck.pos, 'sticky', 'modal header row is position: sticky');
      t.expect(stuck.rowTop >= stuck.pTop - 0.5 && stuck.closeTop >= stuck.pTop - 0.5 && stuck.closeBottom <= stuck.pBottom, `scrolled to the end, the header and Close stay in view (row ${stuck.rowTop.toFixed(1)}, panel ${stuck.pTop.toFixed(1)})`);
      t.expect(stuck.bg !== 'rgba(0, 0, 0, 0)', `sticky header is opaque (${stuck.bg})`);
      await t.shot('w3-b06-scroll-end');
      await t.game('act', 'closeAll');
      await t.page.setViewportSize(t.viewport === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    },
  },
];
