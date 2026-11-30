// Wave 4 Batch W4-B11 regression tests (WF-5 ui_ecosystem).
// W5-S2-05: modal panels take their width and layout from shared classes in main.css instead of inline styles
// (.panel--sm 26rem for Pause, the confirms and Clock out; .panel--md 36rem for signs, story cards, the day report and
// fingerposts; the 46rem default is .panel--lg; .stack for button columns; .row.end and .row.mt for button rows). The
// Garvan landmark plaques (signs, .panel--plaque) and the story postcards (cards, .panel--postcard) carry brass corner
// ticks that operational screens do not, and stay at the panel's corners while it scrolls. A header with a Close button
// rules the full width up to its buttons, like the headers without one.
// W5-S5-11 (the core built under the page budget): every game minute stamps the zone the keeper stands in (S.zv, saved,
// [] for older saves); the Journal Map legend counts Explorer stamps n/14 and each visited zone's chip carries the day
// report's check-mark badge (role=img, "stamped"). Notes shows the tour-bonus steps (15/30/42) as three pips with an
// accessible name. While Help is open, a key held down lights every key chip that names it, and letting go clears it.
import { garden, standBy, contrastReport } from './helpers.mjs';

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
    return pts.map(([sx, sy, dx, dy]) => { const X = Math.floor(sx > 0 ? r.l + dx : r.r - dx), Y = Math.floor(sy > 0 ? r.t + dy : r.b - dy); const d = x.getImageData(X, Y, 1, 1).data; return [d[0], d[1], d[2]]; });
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
      // On a 320x568 screen with its Source open the postcard scrolls; scrolled half way and to its end, the ticks are
      // still at the panel's four corners (scroll-attached background, not content), and the bottom cover leaves them.
      await t.page.setViewportSize({ width: 320, height: 568 });
      await t.page.evaluate(() => document.querySelector('#screen .panel details')?.setAttribute('open', ''));
      await t.waitIdle();
      for (const f of [0.5, 1]) {
        const sc = await t.page.evaluate((f) => { const p = document.querySelector('#screen .panel'); p.scrollTop = Math.round((p.scrollHeight - p.clientHeight) * f); return { top: p.scrollTop, max: p.scrollHeight - p.clientHeight }; }, f);
        t.expect(sc.max > 40, `at 320x568 the open postcard scrolls (${sc.max}px)`);
        await t.waitIdle();
        k = await ticks(t);
        t.expect(allTicks(k), `scrolled ${sc.top}/${sc.max}px, the ticks stay in the four corners (${k.map((c) => `${+c.armV}${+c.armH}${+c.inner}`).join(' ')})`);
      }
      await t.shot('w5-s2-05-postcard-scrolled-320');
      // High contrast keeps its own background layers and the ticks.
      await t.page.evaluate(() => document.body.classList.add('hc'));
      k = await ticks(t);
      const bg = await t.page.evaluate(() => (getComputedStyle(document.querySelector('#screen .panel')).backgroundImage.match(/gradient\(/g) || []).length);
      t.expect(allTicks(k) && bg === 6, `high contrast: ticks kept (4 corner tick layers + fade + shadow = 6 gradients) (${bg})`);
      await t.page.evaluate(() => document.body.classList.remove('hc'));
      await t.checkLayout();
    },
  },
  {
    name: "W5-S5-11: Explorer stamps: the keeper's zone is stamped each game minute, saved, counted n/14 on the Map and badged on its chip",
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      const zv = () => t.page.evaluate(() => [...(window.__gwApp.gm.S.zv || [])]);
      t.equal(await zv(), [], 'a new game starts with no stamps');
      const tpm = (await t.state()).ticksPerMin;
      await t.game('step', tpm);
      const z0 = (await t.state()).zone;
      t.equal(await zv(), [z0], `one game minute stamps the zone the keeper stands in (${z0})`);
      await t.game('step', tpm * 3);
      t.equal(await zv(), [z0], 'standing still adds no second stamp');
      await t.game('act', 'goto', 'chapelFront');
      await t.game('step', tpm);
      const z1 = (await t.state()).zone;
      t.expect(z1 !== z0, `chapelFront is another zone (${z1})`);
      t.equal(await zv(), [z0, z1], 'walking into a new zone stamps it');
      await t.game('scene', 'journal'); await t.waitIdle();
      await t.page.click('[data-act="jtab"][data-arg="map"]'); await t.waitIdle();
      const m = await t.page.evaluate(() => ({ leg: document.querySelector('#screen .map-leg')?.textContent || '',
        chips: [...document.querySelectorAll('#screen .map-zbtn')].map((b) => ({ z: b.dataset.arg, stamp: !!b.querySelector('.sb.ok[role="img"][aria-label="stamped"]') })) }));
      t.expect(/✓ Explorer stamps 2\/14/.test(m.leg), `the map legend counts 2/14 Explorer stamps (${m.leg})`);
      t.equal(m.chips.length, 14, '14 zone chips');
      t.equal(m.chips.filter((c) => c.stamp).map((c) => c.z).sort(), [z0, z1].sort(), 'exactly the two visited zone chips carry the stamp badge');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'the stamped Map tab passes WCAG contrast');
      await t.shot('w5-s5-11-map-stamps');
      await t.checkLayout();
      await t.game('scene', 'game');
      // Saved and loaded; an older save without zv loads with no stamps and starts stamping.
      await t.game('act', 'save');
      const raw = await t.game('act', 'rawSave');
      t.expect(JSON.parse(raw).state.zv?.length === 2, 'the save holds the stamps');
      // Load and pause in one page task, so no real-time minute runs before the read.
      const load = (r) => t.page.evaluate((r) => { const ok = window.__game.act('loadRaw', r); window.__game.pause(); return { ok, zv: [...(window.__gwApp.gm.S.zv || ['missing'])] }; }, r);
      t.equal(await load(raw), { ok: true, zv: [z0, z1] }, 'the save loads with its stamps');
      const old = JSON.parse(raw); delete old.state.zv;
      t.equal(await load(JSON.stringify(old)), { ok: true, zv: [] }, 'an older save without stamps loads with none');
      await t.game('step', tpm);
      t.equal((await zv()).length, 1, 'and stamps on its next game minute');
    },
  },
  {
    name: 'W5-S5-11: Notes shows the 15/30/42 tour-bonus steps as named pips',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      const ids = await t.page.evaluate(() => FACTS.facts.map((f) => f.id));
      t.equal(ids.length, 42, 'data/facts.json holds 42 verified notes');
      for (const [n, k, pips] of [[0, 0, '◇◇◇'], [15, 1, '◆◇◇'], [29, 1, '◆◇◇'], [30, 2, '◆◆◇'], [42, 3, '◆◆◆']]) {
        await t.page.evaluate((a) => { window.__gwApp.gm.S.almanac = a; }, ids.slice(0, n));
        await t.game('scene', 'journal'); await t.page.click('[data-act="jtab"][data-arg="notes"]'); await t.waitIdle();
        const p = await t.page.evaluate(() => { const e = document.querySelector('#jpanel-notes [role="img"][aria-label$="tour bonus steps"]'); return e ? { name: e.getAttribute('aria-label'), txt: e.textContent } : null; });
        t.equal(p, { name: `${k} of 3 tour bonus steps`, txt: pips }, `${n} notes: ${pips}`);
        await t.game('scene', 'game');
      }
    },
  },
  {
    name: 'W5-S5-11: while Help is open, a held key lights its key chips and letting go clears them',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      await t.game('scene', 'help'); await t.waitIdle();
      const lit = () => t.page.evaluate(() => [...document.querySelectorAll('#screen .kbd.lit')].map((k) => k.textContent));
      t.equal(await lit(), [], 'no chip is lit at first');
      await t.page.keyboard.down('w');
      const w = await lit();
      t.expect(w.length >= 1 && w.every((x) => x === 'W'), `holding W lights the W chip(s) (${w})`);
      const look = await t.page.evaluate(() => { const k = document.querySelector('#screen .kbd.lit'), cs = getComputedStyle(k); return { bg: cs.backgroundColor, anim: cs.animationName }; });
      t.expect(look.bg !== 'rgba(0, 0, 0, 0)', `the lit chip is filled (${look.bg})`);
      t.equal(look.anim, 'none', 'no animation on the lit chip (reduced-motion safe)');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Help with a lit chip passes WCAG contrast');
      await t.shot('w5-s5-11-help-lit-w');
      await t.page.keyboard.up('w');
      t.equal(await lit(), [], 'letting go of W clears it');
      await t.page.keyboard.down('1');
      t.equal(await lit(), ['1'], 'holding 1 lights the hotbar 1 chip');
      await t.page.keyboard.up('1');
      await t.page.keyboard.down('ArrowDown');
      t.expect((await lit()).length >= 1, 'a second binding (ArrowDown) lights its chip too');
      await t.page.keyboard.up('ArrowDown');
      t.equal((await t.state()).modal, 'help', 'Help stays open');
      await t.game('scene', 'settings'); await t.waitIdle();
      await t.page.keyboard.down('w');
      t.equal(await lit(), [], 'Settings lights no chip');
      await t.page.keyboard.up('w');
    },
  },
];
