// Wave 3 Batch W3-B10 regression tests (WF-4 VFX readability):
// - W4-P-N04: waterFx() sun-glints scale by max(0, 1 - 1.2 x darkness) * weatherSunFactor * 0.42 (none at night or in storms,
//   < 25% of water tiles); weather() snow is batched (one fill per depth pass, <= 0.52 alpha) with camera parallax,
//   storm streaks are capped at 140 at 0.42 alpha, and reduced-motion snow is a soft top frost edge plus <= 12 faint
//   flakes at the side edges (no frozen centre dots); compact().particles reads scene.activeParticleCount()
// - W4-S3-04: under reduced motion every addFx() verb leaves a static 180-220 ms contact read and nothing flies;
//   contact rings keep finite tile coordinates through a render
// - W4-S3-01: Three-Read grammar: one contact glyph per verb (star, V-snip, wedge, linen wave, coral ! crackle,
//   wind crescent, deck bar, twin ripple), a facing-aligned tier-scaled swath, <= 6 accent specks; a dead strand
//   test reads as a fault
// - W4-S3-02: easeOutCubic contact rings that hold then snap out; themed reads on can refill, feeders and the
//   Fairy Village; Holiday Lights halos breathe (2400 ms sine; Rose Tree from audio.getRoseBeatPhase()) instead of
//   stepping colours every 400 ms, and hold still under reduced motion
// Rendering is captured by wrapping CanvasRenderingContext2D methods for one synchronous render; performance.now is
// pinned for the parallax check so nothing waits on the wall clock.
import { garden, yd, standBy } from './helpers.mjs';

// Tool and world verbs whose reduced-motion contact read W4-S3-04 checks.
const KINDS = ['dirt', 'water', 'chip', 'spark', 'leaf', 'grass', 'straw', 'pick', 'snip', 'cloth', 'fail', 'seed', 'moss', 'feather'];

// One synchronous render with the 2D context instrumented: water glint fills (white, closed 4-point path), white
// flake fills (rgba(255,255,255,...)), rain/storm streak strokes and their moveTo counts, and arc centres.
async function capture(t, o = {}) {
  return t.page.evaluate((o) => {
    const sc = window.__gwScene, R = sc.R, gm = window.__gwApp.gm, P = CanvasRenderingContext2D.prototype;
    const keep = { reduced: R.reduced, now: performance.now };
    const out = { glints: [], flakeFills: [], streaks: [], arcs: 0, arcX: [], w: R.canvas.width, cam: null };
    const orig = { fill: P.fill, stroke: P.stroke, moveTo: P.moveTo, arc: P.arc, beginPath: P.beginPath, closePath: P.closePath };
    let moves = 0, arcsInPath = [], closed = false;
    P.beginPath = function () { if (this.canvas === R.canvas) { moves = 0; arcsInPath = []; closed = false; } return orig.beginPath.call(this); };
    P.closePath = function () { if (this.canvas === R.canvas) closed = true; return orig.closePath.call(this); };
    P.moveTo = function (x, y) { if (this.canvas === R.canvas) moves++; return orig.moveTo.call(this, x, y); };
    P.arc = function (x, y, ...r) { if (this.canvas === R.canvas) arcsInPath.push(x); return orig.arc.call(this, x, y, ...r); };
    P.fill = function (...a) {
      if (this.canvas === R.canvas) {
        const fs = String(this.fillStyle);
        if (fs === '#ffffff' && closed && !arcsInPath.length) out.glints.push(+this.globalAlpha.toFixed(4));
        if (/^rgba\(255, ?255, ?255/.test(fs) && arcsInPath.length) { out.flakeFills.push({ style: fs, n: arcsInPath.length }); out.arcX.push(...arcsInPath); }
      }
      return orig.fill.apply(this, a);
    };
    P.stroke = function (...a) {
      if (this.canvas === R.canvas && /215, ?230, ?255/.test(String(this.strokeStyle))) out.streaks.push({ style: String(this.strokeStyle), n: moves });
      return orig.stroke.apply(this, a);
    };
    try {
      R.reduced = !!o.reduced;
      if (o.now != null) performance.now = () => o.now;
      if (o.camShift) R.cam.x += o.camShift;
      sc.draw(gm, { showTarget: false });
      out.cam = { ...R.cam };
    } finally {
      Object.assign(P, orig);
      R.reduced = keep.reduced; performance.now = keep.now;
      if (o.now != null) { R.lastT = 0; R.camT = 0; }
    }
    return out;
  }, o);
}

// The middle of the largest open-water patch, so the viewport is mostly water.
async function lakeSpot(t) {
  return t.page.evaluate(() => {
    const g = window.__gwApp.gm.world.g, W = 120, H = 90;
    let best = null;
    for (let y = 6; y < H - 6; y++) for (let x = 6; x < W - 6; x++) {
      if (g[y * W + x] !== 4 && g[y * W + x] !== 5) continue;
      let n = 0;
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) { const v = g[(y + dy) * W + x + dx]; if (v === 4 || v === 5) n++; }
      if (!best || n > best.n) best = { x, y, n };
    }
    return best;
  });
}

export const tests = [
  {
    name: 'W4-P-N04: sun-glints fade with darkness and weather; batched parallax snow; storm cap; reduced-motion frost edge; activeParticleCount',
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 6), time: 720, weather: 'clear' });
      const lake = await lakeSpot(t);
      t.expect(!!lake && lake.n >= 60, `found an open-water patch (${JSON.stringify(lake)})`);
      const put = (time, weather) => t.page.evaluate(([x, y, time, weather]) => {
        const gm = window.__gwApp.gm, S = gm.S; S.player.x = x; S.player.y = y; S.time = time; S.weather = weather; window.__gwScene.snapCamera(gm);
      }, [lake.x, lake.y, time, weather]);

      // 1) Sun-glints: present and restrained at noon, none at midnight, none in a storm.
      await put(720, 'clear');
      const noon = await capture(t);
      await t.shot('w3-b10-noon-water');
      await put(1430, 'clear'); // darkness 0.88
      const midnight = await capture(t);
      await put(720, 'storm');
      const storm = await capture(t);
      t.expect(noon.glints.length > 0, `noon water shows sun-glints (${noon.glints.length})`);
      t.expect(Math.max(...noon.glints) <= 0.315 + 1e-6, `glint alpha peaks at <= 0.75 x 0.42 = 0.315 (${Math.max(...noon.glints)})`);
      const visWater = await t.page.evaluate(() => {
        const R = window.__gwScene.R, g = window.__gwApp.gm.world.g, W = 120, H = 90; let n = 0;
        for (let y = Math.max(0, Math.floor(R.cam.y)); y <= Math.min(H - 1, Math.ceil(R.cam.y + R.cssH / R.ts)); y++)
          for (let x = Math.max(0, Math.floor(R.cam.x)); x <= Math.min(W - 1, Math.ceil(R.cam.x + R.cssW / R.ts)); x++) { const v = g[y * W + x]; if (v === 4 || v === 5) n++; }
        return n;
      });
      t.expect(noon.glints.length < visWater * 0.25, `glints on < 25% of visible open-water tiles (${noon.glints.length}/${visWater})`);
      t.equal(midnight.glints.length, 0, 'no sun-glints at midnight');
      t.equal(storm.glints.length, 0, 'no sun-glints in a storm');

      // 2) Storm: <= 140 streaks in one stroke at 0.42 alpha.
      t.expect(storm.streaks.length === 1 && storm.streaks[0].n <= 140, `storm streaks batched and capped (${JSON.stringify(storm.streaks)})`);
      t.expect(/0\.42\)$/.test(storm.streaks[0].style), `storm streak alpha 0.42 (${storm.streaks[0].style})`);

      // 3) Snow: two batched fills (far + near), <= 0.52 alpha, and the near layer moves with the camera.
      await put(720, 'snow');
      const snowA = await capture(t, { now: 50000 });
      const snowB = await capture(t, { now: 50000, camShift: 3 });
      t.expect(snowA.flakeFills.length === 2 && snowA.flakeFills.reduce((a, f) => a + f.n, 0) === 110, `snow drawn in 2 batched fills of 110 flakes (${JSON.stringify(snowA.flakeFills)})`);
      const alphas = snowA.flakeFills.map((f) => +f.style.match(/,\s*([\d.]+)\)$/)[1]);
      t.expect(Math.max(...alphas) <= 0.52, `snow alpha <= 0.52 (${alphas})`);
      const moved = snowA.arcX.filter((x, i) => Math.abs(x - snowB.arcX[i]) > 0.5).length;
      t.expect(moved >= 100, `flakes shift with the camera (parallax) (${moved}/110 moved)`);
      await t.shot('w3-b10-snow');

      // 4) Reduced motion: <= 12 faint flakes, all at the left/right 12% edges; no centre dots.
      const red = await capture(t, { reduced: true });
      const n = red.flakeFills.reduce((a, f) => a + f.n, 0);
      t.expect(n > 0 && n <= 12, `reduced-motion snow keeps <= 12 flakes (${n})`);
      t.expect(red.arcX.every((x) => x <= red.w * 0.1 + 1 || x >= red.w * 0.9 - 1), `reduced-motion flakes stay at the side edges (${red.arcX.map((x) => Math.round(x / red.w * 100) + '%')})`);
      await t.page.evaluate(() => { window.__gwScene.R.reduced = true; });
      await t.game('act', 'render');
      await t.shot('w3-b10-snow-reduced');
      await t.page.evaluate(() => { window.__gwScene.R.reduced = false; });

      // 5) compact().particles reads activeParticleCount().
      const pc = await t.page.evaluate(() => {
        const sc = window.__gwScene; sc.R.particles.length = 0;
        const a = [sc.activeParticleCount(), window.__game.getState().particles];
        sc.addFx('water', 10, 10);
        const b = [sc.activeParticleCount(), window.__game.getState().particles];
        sc.R.particles.length = 0;
        return { a, b, type: typeof sc.activeParticleCount };
      });
      t.equal(pc.type, 'function', 'scene exports activeParticleCount()');
      t.equal(pc.a, [0, 0], 'idle: 0 active particles');
      t.expect(pc.b[0] > 0 && pc.b[0] === pc.b[1], `compact().particles matches activeParticleCount() (${pc.b})`);
    },
  },
  {
    name: 'W4-S3-04: under reduced motion every tool verb leaves a static <= 220 ms contact read, nothing flies; contact rings stay on their tile',
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 6), time: 720, weather: 'clear' });
      const res = await t.page.evaluate((kinds) => {
        const sc = window.__gwScene, R = sc.R, keep = R.reduced, out = { kinds: {} };
        try {
          R.reduced = true;
          for (const k of kinds) {
            R.particles.length = 0; sc.addFx(k, 10, 10, 'right', 1);
            out.kinds[k] = { rings: R.particles.filter((p) => p.ring).length, moving: R.particles.filter((p) => !p.ring).length, life: Math.max(...R.particles.map((p) => p.max || 0)) };
          }
          R.particles.length = 0; sc.addFx('gold', 10, 10); out.gold = R.particles.length;
          // Full motion: a contact ring keeps finite coordinates on its tile through a render (rings carry no velocity).
          R.reduced = false; R.particles.length = 0; sc.addFx('dirt', 10, 10, 'right', 1);
          window.__game.act('render');
          out.after = R.particles.filter((p) => p.ring).map((p) => [p.x, p.y]);
        } finally { R.particles.length = 0; R.reduced = keep; }
        return out;
      }, KINDS);
      for (const k of KINDS) {
        const r = res.kinds[k];
        t.expect(r.rings >= 1 && r.moving === 0, `${k}: reduced motion shows a contact read and nothing flies (${JSON.stringify(r)})`);
        t.expect(r.life * 1000 / 60 <= 220 && r.life * 1000 / 60 >= 180, `${k}: contact read lasts 180-220 ms (${(r.life * 1000 / 60).toFixed(0)} ms)`);
      }
      t.equal(res.gold, 0, 'payout gold adds nothing extra under reduced motion (addPop keeps its one ring)');
      t.expect(res.after.length >= 1 && res.after.every(([x, y]) => x === 10.5 && Number.isFinite(y)), `contact rings stay on their tile after a render (${JSON.stringify(res.after)})`);
    },
  },
  {
    name: 'W4-S3-01: Three-Read VFX grammar: a distinct contact glyph per verb, facing-aligned tier-scaled swath, <= 6 accent specks; a dead strand test reads as a fault',
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 6), time: 720, weather: 'clear' });
      const res = await t.page.evaluate(() => {
        const sc = window.__gwScene, R = sc.R, keep = R.reduced, out = { glyph: {}, specks: {} };
        const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
        try {
          R.reduced = false;
          for (const k of ['pick', 'spark', 'snip', 'chip', 'cloth', 'fail', 'leaf', 'grass', 'water', 'dirt', 'straw']) {
            R.particles.length = 0; sc.addFx(k, 10, 10, 'right', 1);
            const g = R.particles.filter((p) => p.ring);
            out.glyph[k] = g.map((p) => (p.g || 'ring') + ' ' + p.col);
            out.specks[k] = R.particles.filter((p) => !p.ring && !p.fl).length;
            if (k === 'fail') out.fail = { smoke: R.particles.filter((p) => p.fl).length, down: R.particles.filter((p) => !p.ring && !p.fl).every((p) => p.vy > 0) };
          }
          // Secondary read follows the keeper's facing.
          const vx = (face) => { R.particles.length = 0; for (let i = 0; i < 20; i++) sc.addFx('leaf', 10, 10, face, 1); return mean(R.particles.filter((p) => !p.ring).map((p) => p.vx)); };
          out.vxRight = vx('right'); out.vxLeft = vx('left');
          // Tier 2/3 reach: wider mower deck glyph and a longer swath.
          const sp = (tr) => { R.particles.length = 0; for (let i = 0; i < 25; i++) sc.addFx('grass', 10, 10, 'down', tr); return { w: R.particles.find((p) => p.ring).w, v: mean(R.particles.filter((p) => !p.ring).map((p) => Math.hypot(p.vx, p.vy))) }; };
          out.t1 = sp(1); out.t2 = sp(2);
          // Glyphs draw on the canvas (one render with a glyph alive).
          R.particles.length = 0; sc.addFx('fail', 10, 10, 'down', 1); sc.addFx('pick', 11, 10, 'down', 1);
          window.__game.act('render');
        } finally { R.particles.length = 0; R.reduced = keep; }
        return out;
      });
      const G = res.glyph;
      t.equal(G.pick, ['star #ffd860'], 'grabber: 4-point gold star');
      t.equal(G.spark, ['star #ffd860'], 'lights OK / repair: 4-point gold star (no pink)');
      t.equal(G.snip, ['v #92c468'], 'pruners: V-snip');
      t.equal(G.chip, ['wedge #e0b878'], 'saw: amber wedge');
      t.equal(G.cloth, ['w #e8eef2'], 'frost cloth: pale-linen wave (not pine straw)');
      t.equal(G.fail, ['bang #ff5a4a'], 'dead strand: coral ! crackle');
      t.equal(G.leaf, ['a #c89642'], 'rake: wind crescent');
      t.equal(G.grass, ['bar #6ab24a'], 'mower: deck swath bar');
      t.equal(G.water, ['ring #56c4f5', 'ring #56c4f5'], 'can: twin sky-cyan ripple rings');
      t.equal(G.dirt, ['ring #8a6440'], 'trowel: loam contact ring');
      t.expect(new Set(['pick', 'snip', 'chip', 'cloth', 'fail', 'leaf', 'grass'].map((k) => G[k][0].split(' ')[0])).size === 7, 'seven distinct contact shapes across the seven verbs (grabber and lights share the star)');
      t.expect(Object.entries(res.specks).every(([, n]) => n <= 6), `tertiary accent specks <= 6 per verb (${JSON.stringify(res.specks)})`);
      t.expect(res.fail.smoke === 1 && res.fail.down, `dead strand: one dark smoke puff and downward fizzles (${JSON.stringify(res.fail)})`);
      t.expect(res.vxRight > 0.01 && res.vxLeft < -0.01, `rake swath follows the facing (right ${res.vxRight.toFixed(3)}, left ${res.vxLeft.toFixed(3)})`);
      t.expect(res.t1.w === 1 && res.t2.w === 3 && res.t2.v > res.t1.v * 1.3, `Tier 2/3 mower: 3-wide deck and a longer swath (${JSON.stringify(res)})`);
      // Visual: hold one of each contact read beside the keeper for the screenshot.
      await t.page.evaluate(() => {
        const sc = window.__gwScene, R = sc.R, p = window.__gwApp.gm.S.player, x = Math.floor(p.x), y = Math.floor(p.y);
        R.reduced = false; R.particles.length = 0;
        [['pick', -3, 1], ['snip', -2, 1], ['chip', -1, 1], ['cloth', 0, 2], ['fail', 1, 1], ['leaf', 2, 1], ['grass', 3, 1], ['water', 0, -2], ['dirt', -2, -1], ['straw', 2, -1]]
          .forEach(([k, dx, dy]) => sc.addFx(k, x + dx, y + dy, 'right', k === 'grass' ? 2 : 1));
        for (const q of R.particles) if (q.ring) { q.max = 600; q.life = 520; }
        window.__game.act('render');
      });
      await t.shot('w3-b10-glyphs');
      await t.page.evaluate(() => { window.__gwScene.R.particles.length = 0; });

      // Through the game: test a stake until one strand comes up dark; its read is the fault, an OK test the star.
      await garden(t, { seed: 7, day: yd('fa', 20), at: 'lawnEast', time: 600 });
      const markers = await t.game('act', 'markers');
      const m = markers.find((x) => x.show === 'hl' && !x.wrap);
      await standBy(t, m.x, m.y);
      await t.game('act', 'selectItem', 'reel');
      const seen = {};
      for (let i = 0; i < 120 && !(seen.dark && seen.ok); i++) {
        const r = await t.page.evaluate(([id, x, y, i]) => {
          const S = window.__gwApp.gm.S, R = window.__gwScene.R;
          S.disp[id] = { st: 'set' }; S.time = 600 + i; S.energy = S.maxEnergy; R.particles.length = 0;
          window.__game.act('useAt', x, y);
          return { st: S.disp[id].st, g: R.particles.filter((p) => p.ring).map((p) => p.g) };
        }, [m.id, m.x, m.y, i]);
        if (!seen[r.st]) seen[r.st] = r.g;
      }
      t.equal(seen.dark, ['bang'], `a dead strand test shows the fault glyph (${JSON.stringify(seen)})`);
      t.equal(seen.ok, ['star'], 'a passing test shows the gold star');
    },
  },
  {
    name: 'W4-S3-02: eased (non-linear) contact rings, themed reads on can refill, feeders, Fairy Village, wedding setup and peafowl; Holiday Lights breathe instead of strobing',
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 6), time: 720, weather: 'clear' });
      // 1) Ring expansion is easeOutCubic (fast start, slow settle), not linear; the read snaps out at the end.
      const ring = await t.page.evaluate(() => {
        const sc = window.__gwScene, R = sc.R, P = CanvasRenderingContext2D.prototype, oE = P.ellipse, keep = R.reduced, rx = [];
        P.ellipse = function (x, y, a, ...r) { if (this.canvas === R.canvas && this.strokeStyle === '#123457' && Math.abs(x - 10.5 * R.u) < 1e-6) rx.push({ a, alpha: this.globalAlpha }); return oE.call(this, x, y, a, ...r); };
        try {
          R.reduced = false; const u = R.u; const out = [];
          for (const life of [22, 16.5, 11, 5.5]) {
            R.particles.length = 0; R.particles.push({ ring: true, x: 10.5, y: 10.6, life: life + 1e-6, max: 22, col: '#123457' }); // matched by colour and centre: canvas state carries strokeStyle into later fills
            rx.length = 0; R.lastT = performance.now(); window.__game.act('render');
            const hit = rx[0];
            out.push(hit ? { r: +(hit.a / u).toFixed(3), alpha: +hit.alpha.toFixed(3) } : null);
          }
          return out;
        } finally { P.ellipse = oE; R.particles.length = 0; R.reduced = keep; }
      });
      t.expect(ring.every(Boolean), `ring drawn at each sampled age (${JSON.stringify(ring)})`);
      const g1 = ring[1].r - ring[0].r, g3 = ring[3].r - ring[2].r;
      t.expect(g1 > g3 * 2, `ring expansion eases out: first quarter grows ${g1.toFixed(3)}u vs last ${g3.toFixed(3)}u`);
      t.expect(ring[0].alpha >= 0.85 && ring[1].alpha >= 0.85 && ring[3].alpha < 0.5, `ring holds then snaps out (${ring.map((x) => x.alpha)})`);

      // 2) Themed reads on world verbs.
      const fxOf = () => t.page.evaluate(() => window.__gwScene.R.particles.filter((p) => p.ring).map((p) => (p.g || 'ring') + ' ' + p.col));
      const clear = () => t.page.evaluate(() => { window.__gwScene.R.particles.length = 0; window.__gwScene.R.reduced = false; });
      // Can refill at the water's edge.
      await garden(t, { seed: 7, day: yd('su', 6), time: 720, weather: 'clear' });
      const lakeEdge = await t.page.evaluate(() => {
        const g = window.__gwApp.gm.world.g, W = 120;
        for (let y = 6; y < 84; y++) for (let x = 6; x < 114; x++) if (g[y * W + x] === 4 && !window.__game.act('blocked', x, y + 1)) return { x, y };
        return null;
      });
      await standBy(t, lakeEdge.x, lakeEdge.y);
      await t.page.evaluate(() => { window.__gwApp.gm.S.can = 0; });
      await t.game('act', 'selectItem', 'can');
      await clear();
      await t.game('act', 'useAt', lakeEdge.x, lakeEdge.y);
      const refill = await fxOf();
      t.expect(refill.includes('ring #56c4f5'), `can refill shows the water read (${refill})`);
      // Feeder.
      await garden(t, { seed: 7, day: 10, at: 'hixson', time: 600 });
      await t.game('act', 'fill', [['seed', 3], ['decor', 1]]);
      const f0 = await t.page.evaluate(() => { const f = window.__gwApp.gm.feeders[0]; return { x: f.x, y: f.y }; });
      await standBy(t, f0.x, f0.y);
      await clear();
      await t.game('act', 'interact');
      const feed = await fxOf();
      t.equal(feed, ['v #3a3430', 'v #3a3430'], 'feeder fill: two chickadee wing silhouettes over the seed scatter');
      // Fairy Village decor.
      const fairy = await t.page.evaluate(() => { const f = window.__gwApp.gm.world.fixed.find((x) => x.t === 'fairy'); return f ? { x: f.x, y: f.y } : null; });
      t.expect(!!fairy, 'Fairy Village fixture found');
      await standBy(t, fairy.x, fairy.y);
      await clear();
      await t.game('act', 'interact');
      const fairyFx = await fxOf();
      t.expect(fairyFx.includes('star #c8b850'), `Fairy Village decor: moss-gold glint (${fairyFx})`);

      // 3) Holiday Lights: no 400 ms colour stepping; general fixtures breathe on a 2400 ms sine, the Rose Tree pulses
      //    from audio.getRoseBeatPhase(), and everything holds still under reduced motion.
      await garden(t, { day: yd('fa', 26), at: 'lawnEast', time: 1140 });
      const hl = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene, R = sc.R, P = CanvasRenderingContext2D.prototype, oD = P.drawImage, keep = { r: R.reduced, now: performance.now };
        const disp = {}; gm.world.markers.filter((m) => m.show === 'hl').forEach((m) => { disp[m.id] = { st: 'ok' }; }); gm.S.disp = disp; gm.switchOn = null;
        R.particles.length = 0; // pinned clocks below must not age live particles
        const shot = (now, reduced) => {
          const out = []; R.reduced = reduced; performance.now = () => now;
          P.drawImage = function (img, ...a) { if (this.canvas === R.canvas && this.globalCompositeOperation === 'screen') out.push([img, +this.globalAlpha.toFixed(4)]); return oD.call(this, img, ...a); };
          try { sc.draw(gm, { showTarget: false }); } finally { P.drawImage = oD; performance.now = keep.now; R.reduced = keep.r; }
          return out;
        };
        const T = 382 * Math.PI * Math.ceil((keep.now.call(performance) + 5000) / (382 * Math.PI)), a = shot(T, false), b = shot(T + 400, false), c = shot(T + 600, false), r1 = shot(T, true), r2 = shot(T + 600, true);
        const u = R.u, GA = sc.garden;
        return {
          n: a.length, sameN: a.length === b.length && a.length === c.length,
          colourStep: a.filter((x, i) => b[i] && x[0] !== b[i][0]).length,
          breath: a.filter((x, i) => c[i] && Math.abs(x[1] - c[i][1]) > 0.01).length,
          reducedStill: r1.length === r2.length && r1.every((x, i) => x[0] === r2[i][0] && x[1] === r2[i][1]),
          restore: (R.lastT = 0, R.camT = 0),
          spriteStill: GA.pieceSprite('hl:rose', u, 1, 0, T).c === GA.pieceSprite('hl:rose', u, 1, 0, T + 400).c && GA.pieceSprite('hl:arch', u, 1, 0, T).c === GA.pieceSprite('hl:arch', u, 1, 0, T + 400).c,
        };
      });
      t.expect(hl.n > 0 && hl.sameN, `Holiday Lights halos drawn (${hl.n})`);
      t.equal(hl.colourStep, 0, 'no halo changes colour on a 400 ms step');
      t.expect(hl.breath > 0, `halos breathe smoothly over time (${hl.breath} of ${hl.n} changed between t and t + 600 ms)`);
      t.equal(hl.reducedStill, true, 'reduced motion: halos hold still');
      t.equal(hl.spriteStill, true, 'lit piece sprites no longer cycle bulb colours every 400 ms');
      await t.shot('w3-b10-lights');
    },
  },
];
