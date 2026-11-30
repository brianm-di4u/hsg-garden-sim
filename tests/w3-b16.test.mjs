// Wave 3 follow-up W3-B16-hotfix regression tests.
// Ruling 7 part 1 (Owner Decision 170): this repo's checkLayout() accepts a control past the viewport edge only
// inside an on-screen strip that scrolls sideways; every other off-screen control still fails.
import { garden, yd } from './helpers.mjs';

// Run checkLayout() and collect its failures instead of failing the test, so a test can expect a failure.
async function layoutIssues(t) {
  const caught = [], fail = t.fail;
  t.fail = (m) => caught.push(m);
  try { await t.checkLayout(); } finally { t.fail = fail; }
  return caught;
}

// Fixtures on top of the running game. Each control's label starts with its case name, so the test reads
// only the issues its own fixtures raise.
function addFixtures(page, which) {
  return page.evaluate((which) => {
    const W = innerWidth, wide = Math.ceil(W / 3) + 20; // 6 buttons of W/3+20 run well past the right edge
    const host = document.createElement('div');
    host.id = 'b16-fixtures';
    host.style.cssText = 'position:fixed;inset:0;z-index:999;pointer-events:none';
    const strip = (name, css, n = 6) => {
      const s = document.createElement('div');
      s.style.cssText = `position:absolute;top:${40 + 60 * host.children.length}px;display:flex;flex-wrap:nowrap;gap:4px;${css}`;
      for (let i = 0; i < n; i++) {
        const b = document.createElement('button');
        b.textContent = `${name}-${i}`;
        b.style.cssText = `flex:0 0 ${wide}px;height:44px`;
        s.append(b);
      }
      host.append(s);
      return s;
    };
    if (which === 'ok') strip('ok', `left:8px;width:${W - 16}px;overflow-x:auto`);
    if (which === 'okscrolled') strip('okscrolled', `left:8px;width:${W - 16}px;overflow-x:scroll`).scrollLeft = 99999;
    if (which === 'bare') {
      const b = document.createElement('button');
      b.textContent = 'bare-0';
      b.style.cssText = `position:absolute;top:40px;left:${W + 50}px;width:80px;height:44px`;
      host.append(b);
    }
    if (which === 'stripoff') strip('stripoff', `left:${Math.round(W / 2)}px;width:${W}px;overflow-x:auto`);
    if (which === 'stripleft') strip('stripleft', `left:-60px;width:${W - 16}px;overflow-x:auto`);
    if (which === 'noscroll') strip('noscroll', `left:8px;width:${W - 16}px;overflow-x:visible`);
    if (which === 'hidden') strip('hidden', `left:8px;width:${W - 16}px;overflow-x:hidden`);
    if (which === 'nooverflow') strip('nooverflow', `left:${W - 40}px;width:${wide * 2 + 8}px;overflow-x:auto`, 2);
    if (which === 'fixedin') {
      const s = strip('fixedin', `left:8px;width:${W - 16}px;overflow-x:auto`);
      const b = document.createElement('button');
      b.textContent = 'fixedin-x';
      b.style.cssText = `position:fixed;top:200px;left:${W + 50}px;width:80px;height:44px`;
      s.append(b);
    }
    if (which === 'clipped') {
      // A clipped wrapper's content adds nothing to the strip's scroll area, so this control sits outside it.
      const s = strip('clipped', `left:8px;width:${W - 16}px;overflow-x:auto`);
      const c = document.createElement('div');
      c.style.cssText = 'flex:none;width:10px;height:44px;position:relative;overflow:clip';
      const b = document.createElement('button');
      b.textContent = 'clipped-x';
      b.style.cssText = `position:absolute;top:0;left:${W * 5}px;width:80px;height:44px`;
      c.append(b);
      s.append(c);
    }
    document.body.append(host);
    const s = host.querySelector('div');
    return s ? { sw: s.scrollWidth, cw: s.clientWidth } : null;
  }, which);
}

export const tests = [
  {
    name: 'Ruling 7 part 1: checkLayout accepts only controls inside an on-screen sideways-scrolling strip',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const sizes = t.viewport === 'mobile' ? [[390, 844], [320, 568]] : [[1280, 800]];
      for (const [w, h] of sizes) {
        if (t.viewport === 'mobile') await t.page.setViewportSize({ width: w, height: h });
        await t.waitFrames(2);
        const before = await layoutIssues(t);
        t.equal(before, [], `${w}x${h} the game screen has no layout issues before the fixtures`);
        const cases = {
          // Accepted: the strip scrolls sideways, is fully on screen, and holds the control in its scroll area.
          ok: 0, okscrolled: 0,
          // Rejected: no strip at all; a strip that is itself partly off screen (right or left); a strip that
          // does not scroll (overflow visible or hidden); a strip with no horizontal overflow that sits past
          // the edge; and, inside a good strip, a fixed control and a control beyond the strip's scroll area.
          bare: 1, stripoff: 'some', stripleft: 'some', noscroll: 'some', hidden: 'some', nooverflow: 'some', fixedin: 1, clipped: 1,
        };
        for (const [which, want] of Object.entries(cases)) {
          const dims = await addFixtures(t.page, which);
          if (which === 'nooverflow') t.expect(dims && dims.sw <= dims.cw, `${w}x${h} nooverflow fixture really has no horizontal overflow (${JSON.stringify(dims)})`);
          if (which === 'ok' || which === 'okscrolled') t.expect(dims && dims.sw > dims.cw, `${w}x${h} ${which} fixture really overflows sideways (${JSON.stringify(dims)})`);
          const past = await t.page.evaluate(() => [...document.querySelectorAll('#b16-fixtures button')].filter((b) => { const r = b.getBoundingClientRect(); return r.right < 0 || r.left > innerWidth + 1 || r.right > innerWidth + 1; }).length);
          t.expect(past > 0, `${w}x${h} ${which}: at least one fixture control sits past the viewport edge (${past})`);
          const mine = (await layoutIssues(t)).filter((m) => m.includes(`"${which}-`));
          if (want === 'some') t.expect(mine.length > 0 && mine.length === past, `${w}x${h} ${which}: every off-screen control fails (${mine.length} of ${past})`);
          else t.equal(mine.length, want, `${w}x${h} ${which}: off-screen controls reported (${mine.join(' | ')})`);
          await t.page.evaluate(() => document.getElementById('b16-fixtures').remove());
        }
      }
      if (t.viewport === 'mobile') await t.page.setViewportSize({ width: 390, height: 844 });
    },
  },
  {
    name: 'W4-S3-01: rake/blower swath is a 3-tile line at Tier 2 and a 3x2 cone at Tier 3; the Tier 3 hose adds a 2-tile mist fan',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 6), time: 720, weather: 'clear' });
      const res = await t.page.evaluate(() => {
        const sc = window.__gwScene, R = sc.R, keep = R.reduced, out = {};
        // Ring offsets from the target tile's contact point: [along the facing, across it, width].
        const rings = (kind, face, tr) => {
          R.particles.length = 0; sc.addFx(kind, 10, 10, face, tr);
          const [dx, dy] = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] }[face];
          return R.particles.filter((p) => p.ring).map((p) => [+((p.x - 10.5) * dx + (p.y - 10.62) * dy).toFixed(2), +Math.abs((p.x - 10.5) * dy + (p.y - 10.62) * dx).toFixed(2), p.g || 'ring', p.w])
            .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        };
        try {
          for (const red of [false, true]) {
            R.reduced = red;
            const k = red ? 'reduced' : 'full';
            out[k] = {};
            for (const face of ['right', 'down', 'left']) out[k][face] = { leaf1: rings('leaf', face, 1), leaf2: rings('leaf', face, 2), leaf3: rings('leaf', face, 3), water2: rings('water', face, 2), water3: rings('water', face, 3) };
          }
          R.reduced = false; R.particles.length = 0;
          for (let i = 0; i < 6; i++) sc.addFx('leaf', 10, 10, 'right', 3);
          out.slots = R.particles.length;
        } finally { R.particles.length = 0; R.reduced = keep; }
        return out;
      });
      for (const k of ['full', 'reduced']) for (const face of ['right', 'down', 'left']) {
        const r = res[k][face], tag = `${k} ${face}`;
        const glyphAt = (a) => a.filter((x) => x[2] === 'a').map((x) => [x[0], x[1]]);
        t.equal(glyphAt(r.leaf1), [[0, 0]], `${tag} Tier 1 rake: one crescent on the target tile`);
        t.equal(glyphAt(r.leaf2), [[0, 0], [1, 0], [2, 0]], `${tag} Tier 2 blower: a 3-tile line along the facing`);
        t.equal(glyphAt(r.leaf3), [[0, 0], [0, 1], [0, 1], [1, 0], [1, 1], [1, 1]], `${tag} Tier 3 blower: a 3x2 cone (3 across, 2 deep)`);
        t.equal(r.water2.filter((x) => x[2] === 'a').length, 0, `${tag} Tier 2 hose: no fan`);
        const fan = r.water3.filter((x) => x[2] === 'a');
        t.expect(fan.length === 2 && fan[0][0] > 0 && fan[1][0] >= 1 && fan[1][3] > fan[0][3] && fan[0][3] > 1, `${tag} Tier 3 hose: a mist fan widening over the next 2 tiles (${JSON.stringify(fan)})`);
        t.equal(r.water3.filter((x) => x[2] === 'ring').length, 2, `${tag} Tier 3 hose keeps its twin ripple`);
      }
      t.expect(res.slots <= 80, `six Tier 3 sweeps stay inside the Tier-2 particle budget (${res.slots})`);
      // Visual: hold the Tier 2 line, the Tier 3 cone and the Tier 3 hose fan beside the keeper.
      await t.page.evaluate(() => {
        const sc = window.__gwScene, R = sc.R, p = window.__gwApp.gm.S.player, x = Math.floor(p.x), y = Math.floor(p.y);
        window.__game.pause(); R.reduced = false; R.particles.length = 0;
        sc.addFx('leaf', x + 1, y - 3, 'right', 2); sc.addFx('leaf', x + 1, y, 'right', 3); sc.addFx('water', x - 3, y + 2, 'left', 3);
        for (const q of R.particles) if (q.ring) { q.max = 600; q.life = 520; } else q.life = 0;
        window.__game.act('render');
      });
      await t.shot('w3-b16-swaths');
      await t.page.evaluate(() => { window.__gwScene.R.particles.length = 0; });
    },
  },
  {
    name: 'W4-S3-02: rake/blower and mower reads ease as a directional sweep, water reads as a liquid splash; other rings keep easeOutCubic',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 6), time: 720, weather: 'clear' });
      const res = await t.page.evaluate(() => {
        const sc = window.__gwScene, R = sc.R, P = CanvasRenderingContext2D.prototype, oE = P.ellipse, keep = R.reduced, rx = [];
        P.ellipse = function (x, y, a, ...r) { if (this.canvas === R.canvas && this.strokeStyle === '#123457' && Math.abs(x - 10.5 * R.u) < 1e-6) rx.push(a); return oE.call(this, x, y, a, ...r); };
        const out = { curve: {}, z: {} };
        try {
          R.reduced = false;
          // Ring radius at eight ages for each curve id, matched by colour and centre (as the W3-B10 ring test does).
          for (const z of [undefined, 1, 2]) {
            const r = [];
            for (let k = 0; k <= 8; k++) {
              R.particles.length = 0; R.particles.push({ ring: true, z, x: 10.5, y: 10.6, life: 23.5 - k * 2.9, max: 24, col: '#123457' });
              rx.length = 0; R.lastT = performance.now(); window.__game.act('render');
              r.push(rx.length ? +(rx[0] / R.u).toFixed(4) : null);
            }
            out.curve[String(z)] = r;
          }
          for (const k of ['leaf', 'grass', 'water', 'dirt', 'chip', 'snip']) { R.particles.length = 0; sc.addFx(k, 10, 10, 'right', 1); out.z[k] = [...new Set(R.particles.filter((p) => p.ring).map((p) => p.z ?? null))]; }
          R.particles.length = 0; sc.addFx('leaf', 10, 10, 'right', 3); sc.addFx('water', 12, 10, 'right', 3);
          out.swathZ = [...new Set(R.particles.filter((p) => p.ring).map((p) => p.z ?? null))];
        } finally { P.ellipse = oE; R.particles.length = 0; R.reduced = keep; }
        return out;
      });
      const c = res.curve, grow = (r, a, b) => r[b] - r[a];
      t.expect(Object.values(c).every((r) => r.every((x) => x != null)), `ring drawn at every sampled age (${JSON.stringify(c)})`);
      // easeOutCubic (unchanged default): most of the growth in the first quarter.
      t.expect(grow(c.undefined, 0, 2) > grow(c.undefined, 6, 8) * 4, `default rings still ease out (${c.undefined})`);
      // directional_sweep: eases in and out, so the middle moves fastest and both ends are slow.
      const s = c['1'];
      t.expect(grow(s, 3, 5) > grow(s, 0, 2) * 3 && grow(s, 3, 5) > grow(s, 6, 8) * 3, `directional_sweep eases in and out (${s})`);
      // liquid_splash: overshoots its final size, then settles back.
      const l = c['2'];
      t.expect(Math.max(...l) > l[8] + 0.01 && l.indexOf(Math.max(...l)) < 8, `liquid_splash overshoots then settles (${l})`);
      t.expect(JSON.stringify(s) !== JSON.stringify(c.undefined) && JSON.stringify(l) !== JSON.stringify(c.undefined) && JSON.stringify(s) !== JSON.stringify(l), 'three distinct curves');
      t.equal(res.z, { leaf: [1], grass: [1], water: [2], dirt: [null], chip: [null], snip: [null] }, 'rake/blower and mower use the sweep, water the splash, other verbs keep the default');
      t.equal(res.swathZ.sort(), [1, 2], 'the Tier 3 swath and hose fan rings use the same curves');
    },
  },
  {
    name: 'Ruling 7 part 2 (W5-S3-05): Journal tabs are one sideways-scrolling row on phones and short screens; the selected tab scrolls into view',
    viewports: ['mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const geo = () => t.page.evaluate(() => {
        const s = document.querySelector('#screen [role=tablist][aria-label="Journal sections"]'), o = s.querySelector('[aria-selected=true]');
        const a = o.getBoundingClientRect(), b = s.getBoundingClientRect(), tops = new Set([...s.children].map((x) => Math.round(x.getBoundingClientRect().top)));
        return { rows: tops.size, h: Math.round(b.height), ox: getComputedStyle(s).overflowX, sw: s.scrollWidth, cw: s.clientWidth, sel: o.id, seen: a.left >= b.left - 0.5 && a.right <= b.right + 0.5, sl: Math.round(s.scrollLeft) };
      });
      const seen = (id) => t.page.waitForFunction((id) => {
        const s = document.querySelector('#screen [role=tablist]'), o = document.getElementById(id);
        if (!s || !o || o.getAttribute('aria-selected') !== 'true') return false;
        const a = o.getBoundingClientRect(), b = s.getBoundingClientRect();
        return a.left >= b.left - 0.5 && a.right <= b.right + 0.5;
      }, id, { timeout: 3000 }).then(() => true, () => false);
      for (const [w, h] of [[390, 844], [320, 568], [844, 390]]) {
        await t.page.setViewportSize({ width: w, height: h });
        await t.page.evaluate(() => { window.__gwApp.ui.jTab = 'notes'; });
        await t.game('scene', 'journal');
        await t.waitFrames(2);
        const g = await geo();
        t.equal(g.rows, 1, `${w}x${h} the 7 Journal tabs sit on one row (${JSON.stringify(g)})`);
        t.expect(g.ox === 'auto' && g.h <= 60, `${w}x${h} the strip scrolls sideways and stays one tab high (${JSON.stringify(g)})`);
        if (w < 700) t.expect(g.sw > g.cw, `${w}x${h} the row is wider than the panel, so it scrolls (${g.sw} > ${g.cw})`);
        t.expect(await seen('jtab-notes'), `${w}x${h} opening the Journal on Notes shows the Notes tab in full`);
        await t.checkLayout();
        await t.shot(`w3-b16-journal-tabs-${w}x${h}`);
        // Keyboard: Home selects Orders at the far left, End goes back to Notes at the far right.
        await t.page.focus('#jtab-notes');
        await t.page.keyboard.press('Home');
        t.expect(await seen('jtab-orders'), `${w}x${h} Home selects Orders and scrolls it into view`);
        await t.page.keyboard.press('End');
        t.expect(await seen('jtab-notes'), `${w}x${h} End selects Notes and scrolls it into view`);
        // A click on a tab scrolls it in too.
        await t.page.click('#jtab-orders');
        t.expect(await seen('jtab-orders'), `${w}x${h} clicking Orders keeps it in view`);
        // Reduced motion: the strip jumps there at once (no smooth scroll), so the tab is in view right after the press.
        await t.page.emulateMedia({ reducedMotion: 'reduce' });
        await t.page.waitForFunction(() => document.body.classList.contains('reduced'));
        await t.page.focus('#jtab-orders');
        await t.page.keyboard.press('End');
        const r = await t.page.evaluate(() => { const s = document.querySelector('#screen [role=tablist]'), o = document.getElementById('jtab-notes'); const a = o.getBoundingClientRect(), b = s.getBoundingClientRect(); return { seen: a.left >= b.left - 0.5 && a.right <= b.right + 0.5, sb: getComputedStyle(s).scrollBehavior }; });
        t.expect(r.seen, `${w}x${h} reduced motion: Notes is in view straight after End, with no smooth scroll (${JSON.stringify(r)})`);
        await t.page.emulateMedia({ reducedMotion: 'no-preference' });
        await t.page.waitForFunction(() => !document.body.classList.contains('reduced'));
        await t.game('act', 'closeAll');
      }
      await t.page.setViewportSize({ width: 390, height: 844 });
    },
  },
];
