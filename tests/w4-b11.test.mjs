// Wave 4 Batch W4-B11 regression tests (WF-5 ui_ecosystem).
// W5-S2-05: modal panels take their width and layout from shared classes in main.css instead of inline styles
// (.panel--sm 26rem for Pause, the confirms and Clock out; .panel--md 36rem for signs, story cards, the day report and
// fingerposts; the 46rem default is .panel--lg; .stack for button columns; .row.end and .row.mt for button rows). The
// Garvan landmark plaques (signs, .panel--plaque) and the story postcards (cards, .panel--postcard) carry brass corner
// ticks that operational screens do not, and stay at the panel's corners while it scrolls. A header with a Close button
// rules the full width up to its buttons, like the headers without one.
import { garden, standBy } from './helpers.mjs';

const STATIC = /max-width|display:\s*grid|justify-content|margin-top|gap:/;
// Panel facts: classes, computed max-width in rem, inline static styles left in #screen, header rule geometry.
const panel = (t) => t.page.evaluate((src) => {
  const p = document.querySelector('#screen .panel'); if (!p) return null;
  const re = new RegExp(src), rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const inline = [...document.querySelectorAll('#screen [style]')].map((e) => e.getAttribute('style')).filter((s) => re.test(s));
  const head = p.querySelector(':scope>.row.spread:first-child'), h2 = head && head.querySelector(':scope>h2'), grp = head && head.querySelector(':scope>.row');
  const mw = getComputedStyle(p).maxWidth;
  return { cls: p.className, maxRem: mw === 'none' ? null : Math.round(parseFloat(mw) / rem * 10) / 10, inline,
    headGap: head ? Math.round(grp.getBoundingClientRect().left - h2.getBoundingClientRect().right) : null,
    h2Border: head ? getComputedStyle(h2).borderBottomWidth : null };
}, STATIC.source);

// Colour of CSS pixel (dx, dy) measured from the panel's padding-box corner given by (sx, sy) in {1,-1}.
async function px(t, pts) {
  const r = await t.page.evaluate(() => { const p = document.querySelector('#screen .panel'), b = p.getBoundingClientRect(), cs = getComputedStyle(p);
    return { l: b.left + parseFloat(cs.borderLeftWidth), t: b.top + parseFloat(cs.borderTopWidth), r: b.right - parseFloat(cs.borderRightWidth), b: b.bottom - parseFloat(cs.borderBottomWidth) }; });
  const buf = await t.page.screenshot({ scale: 'css', animations: 'disabled' });
  return t.page.evaluate(async ([b64, r, pts]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    return pts.map(([sx, sy, dx, dy]) => { const X = Math.floor(sx > 0 ? r.l + dx : r.r - 1 - dx), Y = Math.floor(sy > 0 ? r.t + dy : r.b - 1 - dy); const d = x.getImageData(X, Y, 1, 1).data; return [d[0], d[1], d[2]]; });
  }, [buf.toString('base64'), r, pts]);
}
const brass = ([r, g, b]) => r > 150 && g > 110 && b < 130 && r - b > 70;
// Each corner: a point on the tick's two arms (5 and 9 px in) and one inside the L (9, 9), for the four corners.
const CORNERS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const tickPts = CORNERS.flatMap(([sx, sy]) => [[sx, sy, 5, 9], [sx, sy, 9, 5], [sx, sy, 9, 9]]);
async function ticks(t) {
  const c = await px(t, tickPts); const out = [];
  for (let i = 0; i < 4; i++) out.push({ armV: brass(c[i * 3]), armH: brass(c[i * 3 + 1]), inner: brass(c[i * 3 + 2]), rgb: c.slice(i * 3, i * 3 + 3).map((v) => v.join(',')).join(' ') });
  return out;
}
const allTicks = (k) => k.every((c) => c.armV && c.armH && !c.inner);
const noTicks = (k) => k.every((c) => !c.armV && !c.armH);

async function openFingerpost(t) {
  const fp = await t.page.evaluate(() => { const f = window.__gwApp.gm.world.fixed.find((o) => o.id === 'fp_yard_west'); return { x: f.x, y: f.y }; });
  await standBy(t, fp.x, fp.y); await t.game('act', 'interact');
}

export const tests = [
  {
    name: 'W5-S2-05: modal panels use the shared size/stack/row classes, with no static inline layout styles',
    async run(t) {
      await garden(t, { seed: 7, day: 150, at: 'gate', time: 620 });
      const want = { pause: ['panel--sm', 26], confirmQuit: ['panel--sm', 26], confirmNewGame: ['panel--sm', 26], bed: ['panel--sm', 26], sign: ['panel--md panel--plaque', 36], summary: ['panel--md', 36],
        board: ['', null], supplies: ['', null], storage: ['', null], inventory: ['', null], shop: ['', null], settings: ['', null], help: ['', null], about: ['', null], journal: ['', null] };
      for (const [m, [cls, rem]] of Object.entries(want)) {
        await t.game('scene', m); await t.waitIdle();
        const p = await panel(t);
        t.equal((await t.state()).modal, m, `${m} is open`);
        if (cls) t.expect(cls.split(' ').every((c) => p.cls.split(' ').includes(c)), `${m} panel has ${cls} (${p.cls})`);
        t.equal(p.maxRem, rem, `${m} panel max-width is ${rem == null ? 'the 46rem default (none)' : rem + 'rem'}`);
        t.equal(p.inline, [], `${m} has no static inline layout style in #screen`);
        if (m === 'pause' || m === 'bed' || m === 'confirmQuit') {
          const s = await t.page.evaluate(() => { const g = document.querySelector('#screen .panel .stack'); return g ? getComputedStyle(g).display + ' ' + getComputedStyle(g).rowGap : null; });
          t.equal(s, 'grid 8px', `${m} buttons sit in a .stack column (grid, 8px gap)`);
        }
        if (m === 'sign') await t.shot('w5-s2-05-sign');
        await t.game('scene', 'game');
      }
      await t.game('scene', 'journal'); await t.waitIdle();
      for (const tab of ['orders', 'year', 'calendar', 'garden', 'map', 'staff', 'notes']) {
        await t.page.click(`[data-act="jtab"][data-arg="${tab}"]`); await t.waitIdle();
        t.equal((await panel(t)).inline, [], `Journal ${tab} has no static inline layout style`);
      }
      await t.game('scene', 'game');
      await openFingerpost(t); await t.waitIdle();
      const fp = await panel(t);
      t.equal((await t.state()).modal, 'fingerpost', 'the yard fingerpost is open');
      t.expect(fp.cls.includes('panel--md') && fp.maxRem === 36 && fp.inline.length === 0, `fingerpost panel is .panel--md with no inline layout style (${fp.cls}, ${fp.maxRem}rem, ${fp.inline})`);
      const end = await t.page.evaluate(() => { const r = document.querySelector('#screen .row.end'); return r ? getComputedStyle(r).justifyContent + ' ' + getComputedStyle(r).marginTop : null; });
      t.equal(end, 'flex-end 8px', 'the fingerpost button row is .row.end (flex-end, 8px above)');
      await t.game('scene', 'game');
      await t.game('scene', 'card'); await t.waitIdle();
      const cd = await panel(t);
      t.expect(cd.cls.includes('panel--md') && cd.cls.includes('panel--postcard') && cd.maxRem === 36 && cd.inline.length === 0, `the intro postcard is .panel--md.panel--postcard with no inline layout style (${cd.cls}, ${cd.maxRem}rem)`);
      await t.checkLayout();
    },
  },
  {
    name: 'W5-S2-05: plaques and postcards carry brass corner ticks that stay at the corners while scrolling; operational panels have none; header rules reach the buttons',
    async run(t) {
      await garden(t, { seed: 7, day: 150, at: 'gate', time: 620 });
      for (const m of ['pause', 'bed', 'summary', 'board', 'settings']) {
        await t.game('scene', m); await t.waitIdle();
        const k = await ticks(t);
        t.expect(noTicks(k), `${m} (operational) has no corner ticks (${k.map((c) => c.rgb).join(' | ')})`);
        await t.game('scene', 'game');
      }
      await t.game('scene', 'sign'); await t.waitIdle();
      let k = await ticks(t);
      t.expect(allTicks(k), `the chapel plaque has an L-shaped brass tick in all four corners (${k.map((c) => `${+c.armV}${+c.armH}${+c.inner} ${c.rgb}`).join(' | ')})`);
      const sp = await panel(t);
      t.expect(sp.headGap != null && sp.headGap <= 9 && sp.h2Border === '1px', `the plaque header rule runs to its Close button (gap ${sp.headGap}px, border ${sp.h2Border})`);
      for (const m of ['settings', 'help', 'journal', 'inventory', 'board']) {
        await t.game('scene', m); await t.waitIdle();
        const p = await panel(t);
        t.expect(p.headGap != null && p.headGap <= 9, `${m}: the header rule runs to the buttons (gap ${p.headGap}px)`);
        await t.game('scene', 'game');
      }
      await t.game('scene', 'card'); await t.waitIdle();
      k = await ticks(t);
      t.expect(allTicks(k), `the intro postcard has brass ticks in all four corners (${k.map((c) => `${+c.armV}${+c.armH}${+c.inner}`).join(' ')})`);
      await t.shot('w5-s2-05-postcard');
      // Scrolled to its end, the ticks are still at the panel's four corners (scroll-attached, not content).
      const sc = await t.page.evaluate(() => { const p = document.querySelector('#screen .panel'); p.querySelector('details')?.setAttribute('open', ''); p.scrollTop = p.scrollHeight; return p.scrollHeight - p.clientHeight; });
      await t.waitIdle();
      k = await ticks(t);
      t.expect(allTicks(k), `after scrolling the postcard ${sc}px the ticks stay in the four corners (${k.map((c) => `${+c.armV}${+c.armH}${+c.inner}`).join(' ')})`);
      if (sc > 0) await t.shot('w5-s2-05-postcard-scrolled');
      // High contrast keeps its own background layers and the ticks.
      await t.page.evaluate(() => document.body.classList.add('hc'));
      k = await ticks(t);
      const bg = await t.page.evaluate(() => (getComputedStyle(document.querySelector('#screen .panel')).backgroundImage.match(/gradient\(/g) || []).length);
      t.expect(allTicks(k) && bg === 4, `high contrast: ticks kept on its 2 gradient layers (2 tick layers + fade + shadow = 4 gradients) (${bg})`);
      await t.page.evaluate(() => document.body.classList.remove('hc'));
      await t.checkLayout();
    },
  },
];
