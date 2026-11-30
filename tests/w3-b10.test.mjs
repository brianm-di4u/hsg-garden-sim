// Wave 3 Batch W3-B10 regression tests (WF-4 VFX readability):
// - W4-P-N04: waterFx() sun-glints scale by max(0, 1 - 1.2 x darkness) * weatherSunFactor * 0.42 (none at night or in storms,
//   < 25% of water tiles); weather() snow is batched (one fill per depth pass, <= 0.52 alpha) with camera parallax,
//   storm streaks are capped at 140 at 0.42 alpha, and reduced-motion snow is a soft top frost edge plus <= 12 faint
//   flakes at the side edges (no frozen centre dots); compact().particles reads scene.activeParticleCount()
// - W4-S3-04: under reduced motion every addFx() verb leaves a static 180-220 ms contact read and nothing flies;
//   contact rings keep finite tile coordinates through a render
// Rendering is captured by wrapping CanvasRenderingContext2D methods for one synchronous render; performance.now is
// pinned for the parallax check so nothing waits on the wall clock.
import { garden, yd, standBy } from './helpers.mjs';

// Tool and world verbs whose reduced-motion contact read W4-S3-04 checks.
const KINDS = ['dirt', 'water', 'chip', 'spark', 'leaf', 'grass', 'straw', 'pick'];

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
];
