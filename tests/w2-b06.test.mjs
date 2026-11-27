// Wave 2 Batch W2-B06 regression tests: W3-S2-03, W3-P-N04, W3-S2-04, W3-S2-01 (and W2-S1-02 overlap).
import { garden, yd } from './helpers.mjs';

export const tests = [
  {
    name: 'W3-S2-03: stale/fresh mulch glazes, hp<50 & daylily/dry-annual vector teardrops (zero emoji), 12 WRAP_SPOTS ribbons, collared stakes, and tex-path',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Stale (>60d) vs fresh (<=40d) mulch surface glaze on G.BED tiles (pixel check).
      await garden(t, { day: yd('sp', 6), at: 'gate', time: 700 });
      await t.waitForStable();
      const mulchRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const k = gm.tulipTiles.find((tk) => {
          const [x, y] = tk.split(',').map(Number);
          return !gm.S.beds[tk] && !gm.S.weeds[tk] && !gm.S.litter[tk] && x >= 86 && x <= 94 && y >= 52 && y <= 54;
        }) || gm.bedTiles[0];
        const [bx, by] = k.split(',').map(Number);
        delete gm.S.beds[k];
        delete gm.S.weeds[k];
        delete gm.S.litter[k];
        gm.S.player.x = bx + 0.5; gm.S.player.y = by - 0.5;
        sc.snapCamera(gm);

        const sampleTile = () => {
          window.__game.act('render');
          const c = sc.R.canvas;
          const ctx = c.getContext('2d');
          const px = Math.round((bx + 0.5 - sc.R.cam.x) * sc.R.u);
          const py = Math.round((by + 0.5 - sc.R.cam.y) * sc.R.u);
          const d = ctx.getImageData(px - 4, py - 4, 9, 9).data;
          let r = 0, g = 0, b = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
          return { r: r / n, g: g / n, b: b / n };
        };

        gm.S.mulch[k] = gm.S.day; // fresh (age = 0 <= 40)
        const fresh = sampleTile();
        gm.S.mulch[k] = gm.S.day - 50; // neutral (41..60)
        const neutral = sampleTile();
        gm.S.mulch[k] = gm.S.day - 90; // stale (age = 90 > 60)
        const stale = sampleTile();
        return { fresh, neutral, stale, cfg: sc.SURFACE_SHADER.mulch };
      });
      // Stale ash-grey glaze desaturates warm brown pine straw (r - b shrinks significantly vs fresh golden-russet sheen).
      const freshWarmth = mulchRes.fresh.r - mulchRes.fresh.b;
      const neutralWarmth = mulchRes.neutral.r - mulchRes.neutral.b;
      const staleWarmth = mulchRes.stale.r - mulchRes.stale.b;
      t.expect(freshWarmth > neutralWarmth + 1, `fresh mulch (<=40d) adds warm golden-russet sheen (warmth ${freshWarmth.toFixed(1)} > neutral ${neutralWarmth.toFixed(1)})`);
      t.expect(staleWarmth < neutralWarmth - 8, `stale mulch (>60d) applies weathered ash-grey wash (warmth ${staleWarmth.toFixed(1)} < neutral ${neutralWarmth.toFixed(1)})`);

      // 2) Thirst cues aligned to hp < 50 across BOTH shrubs and low daylilies plus dry annual beds, with zero OS emoji.
      const thirstRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const origFillText = CanvasRenderingContext2D.prototype.fillText;
        let sawDropEmoji = false;
        const cyanHits = (tx, ty) => {
          const c = sc.R.canvas;
          const ctx = c.getContext('2d');
          const x0 = Math.max(0, Math.round((tx - 0.1 - sc.R.cam.x) * sc.R.u));
          const y0 = Math.max(0, Math.round((ty - 0.9 - sc.R.cam.y) * sc.R.u));
          const w = Math.min(c.width - x0, Math.round(sc.R.u * 1.4));
          const h = Math.min(c.height - y0, Math.round(sc.R.u * 1.6));
          const data = ctx.getImageData(x0, y0, Math.max(1, w), Math.max(1, h)).data;
          let count = 0;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i], g = data[i + 1], b = data[i + 2];
            // Sky-Cyan #56c4f5 (86, 196, 245)
            if (b > 205 && g > 165 && r < 140 && (b - r) > 100) count++;
          }
          return count;
        };
        CanvasRenderingContext2D.prototype.fillText = function (txt, ...rest) {
          if (String(txt).includes('💧')) sawDropEmoji = true;
          return origFillText.call(this, txt, ...rest);
        };
        try {
          // Place a shrub (hydrangea) and low plant (daylily) at hp = 45 (in the 40..49 band) and a dry annual bed.
          const sx = 62, sy = 42, dx = 64, dy = 42, ax = 66, ay = 42;
          gm.S.objs[`${sx},${sy}`] = { t: 'plant', k: 'hydrangea', c: 0, hp: 45 };
          gm.S.objs[`${dx},${dy}`] = { t: 'plant', k: 'daylily', c: 0, hp: 45 };
          gm.S.beds[`${ax},${ay}`] = { p: 'annual', c: 0, dry: true };
          gm.S.player.x = 64.5; gm.S.player.y = 44.5;
          sc.snapCamera(gm);
          window.__game.act('render');
          const shrubCyan = cyanHits(sx, sy);
          const daylilyCyan = cyanHits(dx, dy);
          const annualCyan = cyanHits(ax, ay);

          // At hp = 55 and dry = false, teardrops disappear.
          gm.S.objs[`${sx},${sy}`].hp = 55;
          gm.S.objs[`${dx},${dy}`].hp = 55;
          gm.S.beds[`${ax},${ay}`].dry = false;
          window.__game.act('render');
          const shrubHealthy = cyanHits(sx, sy);
          const daylilyHealthy = cyanHits(dx, dy);
          const annualHealthy = cyanHits(ax, ay);

          return { sawDropEmoji, shrubCyan, daylilyCyan, annualCyan, shrubHealthy, daylilyHealthy, annualHealthy };
        } finally {
          CanvasRenderingContext2D.prototype.fillText = origFillText;
        }
      });
      t.equal(thirstRes.sawDropEmoji, false, 'zero OS teardrop emoji rendered on canvas (CD-WF2-02)');
      t.expect(thirstRes.shrubCyan >= 8 && thirstRes.shrubHealthy === 0, `shrub at hp=45 renders Sky-Cyan vector teardrop (45:${thirstRes.shrubCyan}, 55:${thirstRes.shrubHealthy})`);
      t.expect(thirstRes.daylilyCyan >= 8 && thirstRes.daylilyHealthy === 0, `low daylily at hp=45 renders Sky-Cyan vector teardrop (45:${thirstRes.daylilyCyan}, 55:${thirstRes.daylilyHealthy})`);
      t.expect(thirstRes.annualCyan >= 8 && thirstRes.annualHealthy === 0, `dry annual bed renders Sky-Cyan vector teardrop (dry:${thirstRes.annualCyan}, wet:${thirstRes.annualHealthy})`);

      // 3) All 12 unwrapped WRAP_SPOTS trees show marigold trunk-ribbon/spool markers during Holiday Lights install,
      //    and piece-typed collared stakes render on empty display markers.
      await garden(t, { day: yd('fa', 10), at: 'lawnEast', time: 700 });
      await t.waitForStable();
      const wrapAndStake = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const wraps = gm.world.markers.filter((m) => m.wrap);
        const w0 = wraps[0];
        const m0 = gm.world.markers.find((m) => !m.wrap && m.show === 'hl');
        delete gm.S.disp[w0.id];
        delete gm.S.disp[m0.id];

        const countMarigold = (tx, ty) => {
          gm.S.player.x = tx + 0.5; gm.S.player.y = ty + 2.2;
          sc.snapCamera(gm);
          window.__game.act('render');
          const c = sc.R.canvas;
          const ctx = c.getContext('2d');
          const x0 = Math.max(0, Math.round((tx - 0.1 - sc.R.cam.x) * sc.R.u));
          const y0 = Math.max(0, Math.round((ty - 0.4 - sc.R.cam.y) * sc.R.u));
          const w = Math.min(c.width - x0, Math.round(sc.R.u * 1.4));
          const h = Math.min(c.height - y0, Math.round(sc.R.u * 1.6));
          const data = ctx.getImageData(x0, y0, Math.max(1, w), Math.max(1, h)).data;
          let marigold = 0, darkPine = 0;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i], g = data[i + 1], b = data[i + 2];
            // Marigold #f4c542 (244, 197, 66)
            if (r > 215 && g > 170 && b < 110) marigold++;
            // Deep pine collar #1f3326 (31, 51, 38)
            if (r >= 20 && r <= 48 && g >= 38 && g <= 68 && b >= 26 && b <= 52) darkPine++;
          }
          return { marigold, darkPine };
        };

        const wrapUnwrapped = countMarigold(w0.x, w0.y);
        gm.S.disp[w0.id] = { st: 'ok' };
        const wrapAfter = countMarigold(w0.x, w0.y);
        const stakeEmpty = countMarigold(m0.x, m0.y);
        return { wrapCount: wraps.length, wrapUnwrapped, wrapAfter, stakeEmpty };
      });
      t.equal(wrapAndStake.wrapCount, 12, 'world has 12 WRAP_SPOTS trees');
      t.expect(wrapAndStake.wrapUnwrapped.marigold >= 18 && wrapAndStake.wrapUnwrapped.darkPine >= 12,
        `unwrapped WRAP_SPOTS tree renders marigold trunk ribbon + dark-pine spool marker (${JSON.stringify(wrapAndStake.wrapUnwrapped)})`);
      t.expect(wrapAndStake.wrapUnwrapped.marigold > wrapAndStake.wrapAfter.marigold,
        `marigold ribbon clears once tree is wrapped (${wrapAndStake.wrapUnwrapped.marigold} -> ${wrapAndStake.wrapAfter.marigold})`);
      t.expect(wrapAndStake.stakeEmpty.darkPine >= 15 && wrapAndStake.stakeEmpty.marigold >= 10,
        `display install marker renders dark-pine collared piece-typed stake (${JSON.stringify(wrapAndStake.stakeEmpty)})`);

      // 4) G.PATH routed onto tex-path.webp with warm limestone #d6c8ad glaze (distinct from G.GRAVEL tex-gravel).
      const pathCfg = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        // Sample a G.PATH tile vs a G.GRAVEL tile on screen.
        const sample = (tx, ty) => {
          gm.S.player.x = tx + 0.5; gm.S.player.y = ty + 2;
          sc.snapCamera(gm);
          window.__game.act('render');
          const c = sc.R.canvas;
          const ctx = c.getContext('2d');
          const px = Math.round((tx + 0.5 - sc.R.cam.x) * sc.R.u);
          const py = Math.round((ty + 0.5 - sc.R.cam.y) * sc.R.u);
          const d = ctx.getImageData(px - 6, py - 6, 13, 13).data;
          let r = 0, g = 0, b = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
          return { r: r / n, g: g / n, b: b / n };
        };
        const pathTile = sample(80, 52);    // G.PATH on visitor LOOP
        const gravelTile = sample(106, 60); // G.GRAVEL in Maintenance Yard
        return { cfg: sc.SURFACE_SHADER.terrain, pathTile, gravelTile };
      });
      t.equal(pathCfg.cfg.path.tex, 'tex-path', 'G.PATH routes to bundled tex-path.webp');
      t.equal(pathCfg.cfg.path.tint, '#d6c8ad', 'G.PATH uses warm limestone #d6c8ad glaze');
      t.equal(pathCfg.cfg.gravel.tex, 'tex-gravel', 'G.GRAVEL stays on tex-gravel.webp');
      const pathLum = pathCfg.pathTile.r * 0.3 + pathCfg.pathTile.g * 0.59 + pathCfg.pathTile.b * 0.11;
      const gravelLum = pathCfg.gravelTile.r * 0.3 + pathCfg.gravelTile.g * 0.59 + pathCfg.gravelTile.b * 0.11;
      t.expect(Math.abs(pathLum - gravelLum) > 2 || Math.abs((pathCfg.pathTile.r - pathCfg.pathTile.b) - (pathCfg.gravelTile.r - pathCfg.gravelTile.b)) > 3,
        `visitor G.PATH visually separates from service G.GRAVEL (path lum=${pathLum.toFixed(1)}, gravel lum=${gravelLum.toFixed(1)})`);
      if (t.viewport === 'desktop') await t.shot('w2-b06-surface-cues');
    },
  },
  {
    name: 'W3-P-N04: buildingSprite/snowy forward a.tint with tint in snow| cache key, and glass/spire snowRoof weights prevent bleach',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('wi', 15), at: 'lawnEast', time: 700, weather: 'snow' });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const PA = sc.painted;
        const u = sc.R.u;

        // 1) Verify SURFACE_SHADER_CONFIG.snowRoof weights.
        const sr = sc.SURFACE_SHADER.snowRoof;

        // 2) Verify a.tint / tint forwarding in both clear (scaled) and snowy() plus distinct cache entries.
        const brides = gm.world.buildings.find((b) => b.id === 'brides');
        const clearPlain = PA.buildingSprite(brides, u, false);
        const clearTint = PA.buildingSprite({ ...brides, tint: ['#5a6d7e', 0.24] }, u, false);
        const snowPlain = PA.buildingSprite(brides, u, true);
        const snowTint = PA.buildingSprite({ ...brides, tint: ['#5a6d7e', 0.24] }, u, true);

        const avgRgb = (canvas, y0Frac = 0, y1Frac = 1) => {
          const ctx = canvas.getContext('2d');
          const y0 = Math.floor(canvas.height * y0Frac), y1 = Math.max(y0 + 1, Math.floor(canvas.height * y1Frac));
          const d = ctx.getImageData(0, y0, canvas.width, y1 - y0).data;
          let r = 0, g = 0, b = 0, n = 0;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 128) continue;
            r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
          }
          return n ? { r: r / n, g: g / n, b: b / n, lum: (r * 0.3 + g * 0.59 + b * 0.11) / n } : { r: 0, g: 0, b: 0, lum: 0 };
        };

        const cp = avgRgb(clearPlain.c), ct = avgRgb(clearTint.c);
        const sp = avgRgb(snowPlain.c), st = avgRgb(snowTint.c);

        // 3) Verify glass roof (pavilion & greenhouse) and steep spire (chapel) snow lift is much lower than opaque 0.85 snow.
        const pav = gm.world.buildings.find((b) => b.id === 'pavilion');
        const gh = gm.world.buildings.find((b) => b.id === 'greenhouse');
        const ch = gm.world.buildings.find((b) => b.id === 'chapel');
        const barn = gm.world.buildings.find((b) => b.id === 'barn');

        const roofLift = (b) => {
          const base = PA.buildingSprite(b, u, false);
          const sn = PA.buildingSprite(b, u, true);
          return avgRgb(sn.c, 0.02, 0.32).lum - avgRgb(base.c, 0.02, 0.32).lum;
        };
        const pavSnowLift = roofLift(pav);
        const ghSnowLift = roofLift(gh);
        const chapelSnowLift = roofLift(ch);
        const barnSnowLift = roofLift(barn);
        const pavIfOpaqueLift = avgRgb(PA.snowy('bld-pavilion', pav.w * u, pav.w * u * (pav.h / pav.w), false, null, 0.85), 0.02, 0.32).lum
          - avgRgb(PA.buildingSprite(pav, u, false).c, 0.02, 0.32).lum;

        const wPx = Math.round(brides.w * u);
        const hasSnowPlainKey = window.__gwArt.hasCached(`snow|bld-brides|${wPx}|0||85`);
        const hasSnowTintKey = window.__gwArt.hasCached(`snow|bld-brides|${wPx}|0|#5a6d7e,0.24|85`);

        return {
          sr,
          clearSameCanvas: clearPlain.c === clearTint.c,
          snowSameCanvas: snowPlain.c === snowTint.c,
          hasSnowPlainKey,
          hasSnowTintKey,
          clearCoolShift: (ct.b - ct.r) - (cp.b - cp.r),
          snowCoolShift: (st.b - st.r) - (sp.b - sp.r),
          pavSnowLift,
          ghSnowLift,
          chapelSnowLift,
          barnSnowLift,
          pavIfOpaqueLift,
        };
      });

      t.equal(res.sr.default, 0.85, 'opaque snowRoof default weight is 0.85');
      t.equal(res.sr.pavilion, 0.28, 'pavilion translucent glass snowRoof weight is 0.28');
      t.equal(res.sr.greenhouse, 0.28, 'greenhouse translucent glass snowRoof weight is 0.28');
      t.equal(res.sr.chapel, 0.35, 'chapel steep spire snowRoof weight is 0.35');
      t.equal(res.sr.carillon, 0.35, 'carillon steep spire snowRoof weight is 0.35');

      t.equal(res.clearSameCanvas, false, 'tinted clear buildingSprite produces distinct canvas');
      t.equal(res.snowSameCanvas, false, 'tinted snowy buildingSprite produces distinct canvas');
      t.equal(res.hasSnowPlainKey, true, 'snow| cache key includes tint slot for untinted sprite');
      t.equal(res.hasSnowTintKey, true, 'snow| cache key encodes tint value for tinted sprite');
      t.expect(res.clearCoolShift > 3, `cool-slate tint shifts clear sprite cooler (+${res.clearCoolShift.toFixed(1)} b-r)`);
      t.expect(res.snowCoolShift > 2, `cool-slate tint survives snowy() roof pass (+${res.snowCoolShift.toFixed(1)} b-r)`);
      t.expect(res.pavSnowLift < res.pavIfOpaqueLift * 0.55,
        `pavilion glass roof snow lift (${res.pavSnowLift.toFixed(1)}) stays well below bleached 0.85 screen (${res.pavIfOpaqueLift.toFixed(1)})`);
      t.expect(res.ghSnowLift < res.barnSnowLift * 0.65,
        `greenhouse glass roof snow lift (${res.ghSnowLift.toFixed(1)}) stays well below opaque barn (${res.barnSnowLift.toFixed(1)})`);
      t.expect(res.chapelSnowLift < res.barnSnowLift * 0.75,
        `chapel steep roof snow lift (${res.chapelSnowLift.toFixed(1)}) stays softer than opaque barn (${res.barnSnowLift.toFixed(1)})`);

      if (t.viewport === 'desktop') {
        await t.game('act', 'goto', 'pavilionFront', 'up');
        await t.shot('w2-b06-snow-pavilion');
      }
    },
  },
  {
    name: 'W3-S2-04: immediate prioritized want() batches (terrain+buildings+chars before trees+props) and blooming tree-magnolia stays painted',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Immediately after vista-garvan decodes on Title, prioritized batches stream with zero 1200ms delay.
      await t.waitForStable();
      const streamInfo = await t.page.evaluate(() => {
        const app = window.__gwApp;
        const s = window.__game.getState();
        const b1 = app.wantBatches?.[0] || [];
        const b2 = app.wantBatches?.[1] || [];
        return {
          wantedAll: !!app.wantedAll,
          streaming: !!app.wantAllStreaming,
          artLoaded: s.artLoaded,
          artTotal: s.artTotal,
          artPending: s.artPending,
          b1Count: b1.length,
          b2Count: b2.length,
          b1HasTex: b1.some((n) => n.startsWith('tex-')),
          b1HasAllBlds: b1.includes('bld-chapel') && b1.includes('bld-welcome') && b1.includes('bld-pavilion') && b1.includes('bld-barn'),
          b1HasChars: b1.includes('chars-trousers') && b1.includes('chars-dress') && b1.includes('chars-overlay'),
          b1HasTrees: b1.some((n) => n.startsWith('tree-')),
          b2HasTrees: b2.some((n) => n.startsWith('tree-')),
          b2HasBlds: b2.some((n) => n.startsWith('bld-')),
        };
      });
      t.equal(streamInfo.wantedAll, true, 'wantAll() triggered immediately after vista-garvan');
      t.equal(streamInfo.streaming, false, 'both batches queued before isIdle() settled');
      t.equal(streamInfo.artPending, 0, 'all prioritized batches finished decoding');
      t.equal(streamInfo.artLoaded, streamInfo.artTotal, `all ${streamInfo.artTotal} assets decoded`);
      t.equal(streamInfo.b1HasTex && streamInfo.b1HasAllBlds && streamInfo.b1HasChars, true,
        'batch 1 prioritizes terrain + all buildings (including chapel/pavilion) + characters');
      t.equal(streamInfo.b1HasTrees, false, 'trees deferred to batch 2');
      t.equal(streamInfo.b2HasTrees && !streamInfo.b2HasBlds, true, 'batch 2 streams trees/props with zero buildings left behind');

      // 2) Southern Magnolia in bloom (Sp 24..Su 10) renders painted tree-magnolia.webp rather than vector circle fallback.
      await garden(t, { day: yd('su', 4), at: 'gate', time: 700 });
      await t.waitForStable();
      const magRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const A = window.__gwArt;
        // Find or place a magnolia in view during bloom (Su 4 is inside Sp 24..Su 10).
        const mx = 86, my = 50;
        gm.S.objs[`${mx},${my}`] = { t: 'tree', k: 'magnolia', hp: 100 };
        gm.S.player.x = mx + 0.5; gm.S.player.y = my + 2.2;
        sc.snapCamera(gm);
        // Compute expected painted sprite dimensions first, then wipe cache and test what render() actually draws.
        const probe = sc.painted.treeSprite('magnolia', 'su', sc.R.u, mx, my);
        const w = probe ? probe.c.width : 0;
        const h = probe ? probe.c.height : 0;
        sc.R.fallback.clear();
        A.clearArt();
        window.__game.act('render');
        const paintedCached = A.hasCached(`img|tree-magnolia|${w}|${h}|0|`) || A.hasCached(`img|tree-magnolia|${w}|${h}|1|`);
        const vectorFallback = sc.R.fallback.has('tree-magnolia');
        return { paintedCached, vectorFallback, w, h };
      });
      t.equal(magRes.vectorFallback, false, 'blooming Southern Magnolia does not fall back to vector cartoon circle');
      t.equal(magRes.paintedCached, true, `painted tree-magnolia.webp cached and drawn during bloom (${magRes.w}x${magRes.h})`);
      if (t.viewport === 'desktop') await t.shot('w2-b06-magnolia-bloom');
    },
  },
  {
    name: 'W3-S2-01: Holiday Lights twilight curve (fa 26..wi 10), lit @ 17:00, post-#nightfx fault/inspect/peafowl beacons + 0.75t cutouts, screen 3-stop glows, and dawn+night WINDOW_ANCHORS',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Holiday Lights twilight curve on Fall 26 Opening Night (16:30..17:45) and lit state at 17:00.
      await garden(t, { day: yd('fa', 26), at: 'lawnEast', time: 990 });
      await t.waitForStable();
      const curve = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const disp = {};
        const hl = gm.world.markers.filter((m) => m.show === 'hl');
        hl.forEach((m, i) => { disp[m.id] = { st: i === 0 ? 'dark' : i === 1 ? 'set' : 'ok' }; });
        gm.S.disp = disp;
        const sampleAt = (time) => {
          gm.S.time = time;
          window.__game.act('render');
          return { time, ...sc.R.lastNight };
        };
        const t1630 = sampleAt(990);
        const t1700 = sampleAt(1020);
        const t1745 = sampleAt(1065);
        const t1900 = sampleAt(1140);
        return { t1630, t1700, t1745, t1900 };
      });
      t.equal(curve.t1630.darkness, 0, 'Fall 26 at 16:30 starts dusk ramp at darkness 0');
      t.expect(curve.t1700.darkness >= 0.35 && curve.t1700.darkness < 0.6,
        `Fall 26 at 17:00 Opening Night reaches twilight darkness >= 0.35 (got ${curve.t1700.darkness})`);
      t.equal(curve.t1700.lit, true, 'Holiday Lights pieces are lit at 17:00 Opening Night');
      t.expect(curve.t1700.hlGlows > 0, `Holiday Lights emit incandescent screen halos at 17:00 (${curve.t1700.hlGlows})`);
      t.expect(curve.t1745.darkness >= 0.85 && curve.t1745.darkness <= 0.87,
        `Fall 26 reaches full 0.86 night by 17:45 (got ${curve.t1745.darkness})`);
      t.equal(curve.t1900.lit, true, 'Fall 26 at 19:00 stays fully lit');
      t.equal(curve.t1900.compositeMode, 'screen', '#nightfx halos composite with globalCompositeOperation = screen');

      // 2) Post-#nightfx urgent Coral '!' fault shield, Marigold '?' inspection pennant, and peafowl alert stay bright & un-dimmed at full night.
      const beaconRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const hl = gm.world.markers.filter((m) => m.show === 'hl' && !m.wrap);
        const mDark = hl[0], mSet = hl[1];
        gm.S.time = 1140; // 19:00 full night (darkness = 0.86)
        gm.S.disp = {};
        for (const m of gm.world.markers.filter((x) => x.show === 'hl')) gm.S.disp[m.id] = { st: 'ok' };
        gm.S.disp[mDark.id] = { st: 'dark' };
        gm.S.disp[mSet.id] = { st: 'set' };
        // Place George in a bed right next to the camera to verify peafowl alert beacon too.
        const g0 = gm.S.peafowl[0];
        g0.mode = 'peck'; g0.x = mDark.x - 1.5; g0.y = mDark.y + 0.5;
        gm.S.peafowlInBeds = { [g0.id]: 1 };
        gm.S.player.x = mDark.x + 0.5; gm.S.player.y = mDark.y + 2.5;
        sc.snapCamera(gm);

        // Spy on globalCompositeOperation to prove 'screen' is actually executed on #view.
        const modes = new Set();
        const desc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'globalCompositeOperation');
        Object.defineProperty(CanvasRenderingContext2D.prototype, 'globalCompositeOperation', {
          configurable: true,
          get: desc.get,
          set(v) { modes.add(v); return desc.set.call(this, v); },
        });
        try {
          window.__game.act('render');
        } finally {
          Object.defineProperty(CanvasRenderingContext2D.prototype, 'globalCompositeOperation', desc);
        }

        const c = sc.R.canvas, ctx = c.getContext('2d'), u = sc.R.u;
        const sampleBox = (wx, wy, match) => {
          const cx = Math.round((wx - sc.R.cam.x) * u);
          const cy = Math.round((wy - sc.R.cam.y) * u);
          const r = Math.max(8, Math.round(u * 0.45));
          const x0 = Math.max(0, cx - r), y0 = Math.max(0, cy - r);
          const d = ctx.getImageData(x0, y0, Math.min(c.width - x0, r * 2), Math.min(c.height - y0, r * 2)).data;
          let hits = 0;
          for (let i = 0; i < d.length; i += 4) if (match(d[i], d[i + 1], d[i + 2])) hits++;
          return hits;
        };
        // Un-dimmed Coral #ff5a4a (255,90,74): r > 220, g < 130, b < 115 (under 0.86 #0a1a30 it would drop to r < 60!)
        const darkCoral = sampleBox(mDark.x + 0.8, mDark.y - 0.55, (r, g, b) => r > 220 && g > 60 && g < 130 && b < 115);
        // Un-dimmed Marigold #f4c542 (244,197,66): r > 220, g > 175, b < 110
        const setMarigold = sampleBox(mSet.x + 0.8, mSet.y - 0.55, (r, g, b) => r > 220 && g > 175 && b < 110);
        const peafowlCoral = sampleBox(g0.x + 0.3, g0.y - 1.25, (r, g, b) => r > 220 && g > 60 && g < 130 && b < 115);

        return {
          usedScreen: modes.has('screen'),
          darkCoral,
          setMarigold,
          peafowlCoral,
          lastNight: sc.R.lastNight,
          cutoutTiles: sc.LIGHTING.beaconCutoutTiles,
        };
      });
      t.equal(beaconRes.usedScreen, true, '#nightfx incandescent glows execute globalCompositeOperation = screen on #view');
      t.equal(beaconRes.cutoutTiles, 0.75, 'beacon cutout radius locked at 0.75 tiles');
      t.expect(beaconRes.lastNight.beaconCutouts >= 2, `0.75-tile cutouts carved for urgent beacons (${beaconRes.lastNight.beaconCutouts})`);
      t.expect(beaconRes.darkCoral >= 15, `dark-strand Coral '!' shield stays bright & un-dimmed post-#nightfx (${beaconRes.darkCoral} px)`);
      t.expect(beaconRes.setMarigold >= 15, `untested Marigold '?' pennant stays bright & un-dimmed post-#nightfx (${beaconRes.setMarigold} px)`);
      t.expect(beaconRes.peafowlCoral >= 15, `peafowl bed-raid Coral '!' shield stays bright & un-dimmed post-#nightfx (${beaconRes.peafowlCoral} px)`);
      if (t.viewport === 'desktop') await t.shot('w2-b06-holiday-opening-night');

      // 3) Dawn (06:03 = 363) lights Barn + Greenhouse WINDOW_ANCHORS, and Dusk/Night lights Chapel/Welcome/Cafe deterministically.
      await garden(t, { day: yd('sp', 1), at: 'board', time: 363 });
      await t.waitForStable();
      const winRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const W = sc.WINDOWS;
        window.__game.act('render');
        const dawnYard = { ...sc.R.lastNight };

        // Move to Anthony Chapel at dusk/night (19:00 = 1140) on Fall 26
        gm.S.day = 81; // Fall 26
        gm.S.time = 1140;
        const ch = gm.world.places.chapelFront;
        gm.S.player.x = ch.x + 0.5; gm.S.player.y = ch.y + 0.9;
        sc.snapCamera(gm);
        window.__game.act('render');
        const nightChapel = { ...sc.R.lastNight };

        return {
          hasAllAnchors: ['barn', 'greenhouse', 'welcome', 'cafe', 'chapel'].every((id) => W[id] && W[id].pts.length >= 2),
          barnDawn: !!W.barn?.dawn,
          ghDawn: !!W.greenhouse?.dawn,
          dawnYard,
          nightChapel,
        };
      });
      t.equal(winRes.hasAllAnchors, true, 'deterministic WINDOW_ANCHORS defined for barn, greenhouse, welcome, cafe, and chapel');
      t.equal(winRes.barnDawn && winRes.ghDawn, true, 'Barn and Greenhouse WINDOW_ANCHORS activate at dawn (360..450)');
      t.expect(winRes.dawnYard.windowLights >= 2, `Maintenance Barn & Greenhouse windows glow at 06:03 dawn (${winRes.dawnYard.windowLights} lit anchors)`);
      t.expect(winRes.nightChapel.windowLights >= 4, `Anthony Chapel architectural glass windows glow at night (${winRes.nightChapel.windowLights} lit anchors)`);
      if (t.viewport === 'desktop') await t.shot('w2-b06-chapel-night');
    },
  },
];
