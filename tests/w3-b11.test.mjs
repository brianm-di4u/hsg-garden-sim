// Wave 3 Batch W3-B11 regression tests (WF-4 VFX readability, W4-S3-03):
// - one 160-slot particle pool with three tier budgets: Tier 1 Ambient <= 48 slots at <= 0.35 alpha, Tier 2 Action
//   <= 80 slots at <= 0.85 alpha, Tier 3 Urgent/Climax <= 32 protected slots at 1.0 alpha. Each tier evicts its own
//   oldest record; Tier 1 and Tier 2 floods never take a Tier 3 slot.
// - every producer goes through the pool with its tier: tool verbs and hearts are Tier 2; the payout gold, the
//   dead-strand fault crackle and wedding petals are Tier 3; train steam, cocoa steam and cart dust are Tier 1 and
//   spawn nothing under reduced motion.
// - the per-frame update keeps the same array and the same records (compacted in place, no filter/map/slice/concat/
//   splice on the pool), so a frame allocates nothing for particles.
// - Holiday Lights halos come from analogous groups: warm amber for hl:cocoa / hl:set (and the other fixtures),
//   ice blue for hl:arch, and jewel accents only for hl:rose and Color Blossoms; Tier 3 reads get a night cutout.
// Everything is driven synchronously inside page.evaluate (renders via act('render')), so nothing waits on time.
import { garden, yd, standBy } from './helpers.mjs';

const JEWEL = ['#ff5a6a', '#ffd860', '#6ae0ff', '#8aff8a', '#ff8ae0'];
const WARM = ['#ffd860', '#ffae42', '#fff2cc'];
const ICE = ['#7ae0ff', '#c4f0ff', '#ffffff'];

export const tests = [
  {
    name: 'W4-S3-03: 160-slot tiered pool (48/80/32), Tier 3 protected, alpha caps, producers tiered, no per-frame allocation',
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 6), time: 720, weather: 'clear' });
      const res = await t.page.evaluate(() => {
        const sc = window.__gwScene, R = sc.R, keep = R.reduced, P = CanvasRenderingContext2D.prototype;
        const tiers = () => { const c = [0, 0, 0, 0]; for (const p of R.particles) c[p.t || 2]++; return c; };
        const mk = (t, id, col) => sc.pushParticle({ x: 10, y: 10, vx: 0, vy: 0, life: 999, col, s: 0.2, round: true, fl: 1, id }, t);
        const out = {}, gm = window.__gwApp.gm;
        if (gm.train) gm.train.speed = 0; gm.S.player.moving = false; // no ambient spawns while the pool is under test
        try {
          R.reduced = false; R.particles.length = 0;
          // 1) Fill each tier past its cap.
          for (let i = 0; i < 70; i++) mk(1, 'a' + i, '#010101');
          for (let i = 0; i < 120; i++) mk(2, 'b' + i, '#020202');
          out.beforeT3 = tiers();
          for (let i = 0; i < 50; i++) mk(3, 'c' + i, '#030303');
          out.full = tiers(); out.total = R.particles.length; out.cap = sc.PARTICLE_CAP;
          out.count = [sc.activeParticleCount(), window.__game.getState().particles];
          // Tier 1 and Tier 2 floods after Tier 3 is full must not take Tier 3 slots.
          const t3 = R.particles.filter((p) => p.t === 3);
          for (let i = 0; i < 200; i++) { mk(1, 'A' + i, '#010101'); mk(2, 'B' + i, '#020202'); }
          out.afterFlood = tiers();
          out.t3Kept = R.particles.filter((p) => p.t === 3).every((p, i) => p === t3[i]);
          // FIFO within a tier: the newest records survive, oldest go first.
          out.t2ids = R.particles.filter((p) => p.t === 2).map((p) => p.id);
          out.t3ids = R.particles.filter((p) => p.t === 3).map((p) => p.id);
          out.tail = R.particles[R.particles.length - 1].id;

          // 2) Alpha caps per tier, read at draw time.
          const oF = P.fill, alpha = {};
          P.fill = function (...a) { if (this.canvas === R.canvas) { const k = String(this.fillStyle); alpha[k] = Math.max(alpha[k] || 0, this.globalAlpha); } return oF.apply(this, a); };
          try { R.lastT = performance.now(); window.__game.act('render'); } finally { P.fill = oF; }
          out.alpha = [alpha['#010101'], alpha['#020202'], alpha['#030303']].map((x) => +(x ?? -1).toFixed(3));

          // 3) No per-frame allocation for particles: same array and same records across frames, compacted in place.
          const arr = R.particles, recs = arr.slice(), AP = Array.prototype, names = ['filter', 'map', 'slice', 'concat', 'splice'], orig = {}, calls = {};
          for (const n of names) { orig[n] = AP[n]; calls[n] = 0; AP[n] = function (...a) { if (this === arr) calls[n]++; return orig[n].apply(this, a); }; }
          let sameArr = true, sameRecs = true;
          try {
            for (let f = 0; f < 30; f++) { window.__game.act('render'); if (R.particles !== arr) sameArr = false; }
            sameRecs = arr.length === recs.length && arr.every((p, i) => p === recs[i]);
            // Expire a few records: they leave in place, the array stays the same object.
            for (let i = 0; i < 10; i++) arr[i * 7].life = 1e-9;
            window.__game.act('render');
            out.expired = { len: arr.length, same: R.particles === arr };
          } finally { for (const n of names) AP[n] = orig[n]; }
          out.alloc = { sameArr, sameRecs, calls };

          // 4) Real producers carry their tier.
          const tierOf = (fn) => { R.particles.length = 0; R.pops.length = 0; fn(); return [...new Set(R.particles.map((p) => p.t))].sort(); };
          out.prod = {
            water: tierOf(() => sc.addFx('water', 10, 10, 'right', 1)),
            leaf: tierOf(() => sc.addFx('leaf', 10, 10, 'right', 2)),
            hearts: tierOf(() => sc.addHearts(10, 10)),
            fail: tierOf(() => sc.addFx('fail', 10, 10, 'down', 1)),
            payout: tierOf(() => sc.addPop(10, 10, '$', 5)),
            petal: tierOf(() => sc.addFx('petal', 10, 10)),
          };
          // A fault crackle survives a flood of tool bursts.
          R.particles.length = 0; sc.addFx('fail', 10, 10, 'down', 1);
          const bang = R.particles.find((p) => p.g === 'bang');
          for (let i = 0; i < 40; i++) sc.addFx('water', 11, 10, 'right', 1);
          out.bang = { kept: R.particles.includes(bang), tiers: tiers() };
          // Reduced motion: tool verbs still leave their static Tier-2 contact read.
          R.reduced = true; R.particles.length = 0; sc.addFx('dirt', 10, 10, 'right', 1);
          out.reducedRead = R.particles.map((p) => p.t);
        } finally { R.particles.length = 0; R.pops.length = 0; R.reduced = keep; }
        return out;
      });
      t.log(`pool: ${JSON.stringify({ beforeT3: res.beforeT3, full: res.full, afterFlood: res.afterFlood, alpha: res.alpha, alloc: res.alloc, expired: res.expired, prod: res.prod })}`);
      t.equal(res.cap, 160, 'PARTICLE_CAP stays 160');
      t.equal(res.beforeT3, [0, 48, 80, 0], `Tier 1 holds 48 and Tier 2 holds 80 when flooded (${res.beforeT3})`);
      t.equal(res.full, [0, 48, 80, 32], `Tier 3 still gets its 32 slots with Tiers 1 and 2 full (${res.full})`);
      t.equal(res.total, 160, 'a full pool is exactly 160 records');
      t.equal(res.count, [160, 160], 'activeParticleCount() and compact().particles report the active slots');
      t.equal(res.afterFlood, [0, 48, 80, 32], `Tier 1/2 floods leave Tier 3 untouched (${res.afterFlood})`);
      t.equal(res.t3Kept, true, 'the Tier 3 records are the same ones after the flood (protected)');
      t.equal(res.t2ids[0], 'B120', `Tier 2 evicts its oldest first (oldest left ${res.t2ids[0]})`);
      t.equal(res.t2ids[79], 'B199', 'newest Tier 2 record is kept');
      t.equal(res.t3ids[0], 'c18', `Tier 3 evicts its own oldest when over 32 (oldest left ${res.t3ids[0]})`);
      t.equal(res.tail, 'B199', 'the newest record is at the tail');
      t.equal(res.alpha, [0.35, 0.85, 1], `draw alpha capped per tier: T1 0.35, T2 0.85, T3 1.0 (${res.alpha})`);
      t.equal(res.alloc.sameArr, true, 'the pool array is never replaced during 30 frames');
      t.equal(res.alloc.sameRecs, true, 'live records are reused as-is across frames (no copies)');
      t.equal(res.alloc.calls, { filter: 0, map: 0, slice: 0, concat: 0, splice: 0 }, `no allocating array call on the pool per frame (${JSON.stringify(res.alloc.calls)})`);
      t.equal(res.expired, { len: 150, same: true }, `expired records leave in place (${JSON.stringify(res.expired)})`);
      t.equal(res.prod.water, [2], 'can burst is Tier 2');
      t.equal(res.prod.leaf, [2], 'rake swath is Tier 2');
      t.equal(res.prod.hearts, [2], 'hearts are Tier 2');
      t.equal(res.prod.fail, [3], 'dead-strand fault crackle is Tier 3');
      t.equal(res.prod.payout, [3], 'payout ring and gold are Tier 3');
      t.equal(res.prod.petal, [3], 'wedding petals are Tier 3');
      t.expect(res.bang.kept && res.bang.tiers[2] === 80, `the fault glyph survives 40 can bursts (${JSON.stringify(res.bang)})`);
      t.equal(res.reducedRead, [2], 'reduced motion still leaves one static Tier 2 contact read');
    },
  },
  {
    name: 'W4-S3-03: Tier 1 train steam, cocoa steam and cart dust (0 under reduced motion); analogous Holiday Lights halos; Tier 3 night cutout',
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 6), time: 720, weather: 'clear' });
      const ambient = (mode) => t.page.evaluate((mode) => {
        const gm = window.__gwApp.gm, sc = window.__gwScene, R = sc.R, keep = R.reduced, P = CanvasRenderingContext2D.prototype, oF = P.fill;
        const out = {};
        for (const red of [false, true]) {
          R.reduced = red; R.particles.length = 0;
          let maxA = 0;
          P.fill = function (...a) { if (this.canvas === R.canvas && /^#(f6f4ec|c8b898)$/.test(String(this.fillStyle))) maxA = Math.max(maxA, this.globalAlpha); return oF.apply(this, a); };
          try { for (let f = 0; f < 18; f++) { if (mode === 'cart') gm.S.player.moving = true; window.__game.act('render'); } } finally { P.fill = oF; }
          const amb = R.particles.filter((p) => p.t === 1);
          out[red ? 'reduced' : 'full'] = { n: amb.length, cols: [...new Set(amb.map((p) => p.col))], maxA: +maxA.toFixed(3), other: R.particles.length - amb.length };
        }
        R.reduced = keep; R.particles.length = 0;
        return out;
      }, mode);

      // Train steam.
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm; gm.S.leaves = {}; gm.train.speed = 0.032; gm.S.player.x = 80.5; gm.S.player.y = 35.5; window.__gwScene.snapCamera(gm);
      });
      const train = await ambient('train');
      t.expect(train.full.n >= 2 && train.full.cols.join() === '#f6f4ec', `running train trails Tier 1 steam (${JSON.stringify(train.full)})`);
      t.expect(train.full.maxA > 0 && train.full.maxA <= 0.35, `train steam alpha <= 0.35 (${train.full.maxA})`);
      t.equal(train.reduced.n, 0, 'reduced motion: no train steam particles');

      // Cart dust on a paved path at Tier 2.
      await garden(t, { seed: 7, day: 5, tx: 76, ty: 49, time: 720 });
      await t.game('setState', { tier: 2 });
      const cart = await ambient('cart');
      t.expect(cart.full.n >= 2 && cart.full.cols.includes('#c8b898'), `moving utility cart kicks up Tier 1 dust (${JSON.stringify(cart.full)})`);
      t.expect(cart.full.maxA <= 0.35, `cart dust alpha <= 0.35 (${cart.full.maxA})`);
      t.equal(cart.reduced.n, 0, 'reduced motion: no cart dust');
      await t.page.evaluate(() => { window.__gwApp.gm.S.player.moving = false; });

      // Holiday Lights at night: cocoa steam, analogous halo groups, Tier 3 cutout.
      await garden(t, { day: yd('fa', 26), at: 'lawnEast', time: 1140 });
      const cocoa = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, disp = {}; gm.world.markers.filter((m) => m.show === 'hl').forEach((m) => { disp[m.id] = { st: 'ok' }; }); gm.S.disp = disp; gm.switchOn = null;
        const m = gm.world.markers.find((x) => x.item === 'hl:cocoa' && !x.wrap); return { x: m.x, y: m.y };
      });
      await standBy(t, cocoa.x, cocoa.y);
      await t.page.evaluate(() => window.__gwScene.snapCamera(window.__gwApp.gm));
      const steam = await ambient('cocoa');
      t.expect(steam.full.n >= 1 && steam.full.cols.join() === '#f6f4ec', `lit cocoa stand steams (Tier 1) at night (${JSON.stringify(steam.full)})`);
      t.expect(steam.full.maxA <= 0.35, `cocoa steam alpha <= 0.35 (${steam.full.maxA})`);
      t.equal(steam.reduced.n, 0, 'reduced motion: no cocoa steam');

      const hl = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene, R = sc.R, g = {};
        for (const m of gm.world.markers.filter((x) => x.show === 'hl')) { const k = m.item + (m.wrap ? ':wrap' : ''); (g[k] = g[k] || new Set()).add(sc.hlCol(m)); }
        const groups = Object.fromEntries(Object.entries(g).map(([k, v]) => [k, [...v]]));
        // Tier 3 read at night: one more night cutout than without it.
        const P = CanvasRenderingContext2D.prototype, oD = P.drawImage; let cuts = 0;
        const count = () => { cuts = 0; P.drawImage = function (...a) { if (this.canvas !== R.canvas && this.globalCompositeOperation === 'destination-out') cuts++; return oD.apply(this, a); }; try { R.lastT = performance.now(); window.__game.act('render'); } finally { P.drawImage = oD; } return cuts; };
        R.particles.length = 0; const base = count();
        const pl = gm.S.player; sc.addFx('fail', Math.floor(pl.x), Math.floor(pl.y), 'down', 1);
        const withT3 = count();
        R.particles.length = 0;
        return { groups, base, withT3, glows: R.lastNight && R.lastNight.hlGlows };
      });
      t.log(`ambient: ${JSON.stringify({ train, cart, cocoa: steam })}`);
      t.log(`holiday: ${JSON.stringify(hl)}`);
      const G = hl.groups, inSet = (k, set) => (G[k] || []).every((c) => set.includes(c));
      t.expect(G['hl:cocoa'] && inSet('hl:cocoa', WARM), `hl:cocoa halos warm amber (${G['hl:cocoa']})`);
      t.expect(G['hl:set'] && inSet('hl:set', WARM), `hl:set halos warm amber (${G['hl:set']})`);
      t.expect(G['hl:arch'] && inSet('hl:arch', ICE), `hl:arch halos ice blue (${G['hl:arch']})`);
      t.expect(G['hl:rose'] && inSet('hl:rose', JEWEL) && inSet('hl:blossom', JEWEL), `hl:rose and Color Blossoms carry the jewel accents (${G['hl:rose']} / ${G['hl:blossom']})`);
      const others = Object.entries(G).filter(([k]) => !/rose|blos/.test(k)).flatMap(([, v]) => v);
      t.expect(others.every((c) => !['#ff5a6a', '#6ae0ff', '#8aff8a', '#ff8ae0'].includes(c)), `no jewel colour outside the Rose Tree and Color Blossoms (${[...new Set(others)]})`);
      t.expect(hl.glows > 0, `halos still drawn (${hl.glows})`);
      t.expect(hl.withT3 > hl.base, `a Tier 3 fault read cuts the night overlay (${hl.base} -> ${hl.withT3})`);
      await t.shot('w3-b11-holiday-night');
    },
  },
];
