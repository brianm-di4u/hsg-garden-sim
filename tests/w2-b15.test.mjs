// Wave 2 Batch W2-B15 regression tests: W2-S3-03, W2-S5-11 (plus W6-P-N05 overlap), and W2-S1-07 verification.
import { garden, yd, holdKey } from './helpers.mjs';

export const tests = [
  {
    name: 'W2-S3-03: orthogonal CELEBRATION_WALK & KOI_WALK (zero isolated stone blobs), Promenade y=48 puddle cleared, enclosed Maintenance Yard with 3-tile north/west gates, and physical east edge fence + shortleaf pines',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 1, day: yd('sp', 12), at: 'board', time: 720 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      // 1) Topology checks: zero isolated 1-tile G.STONE blobs, connected orthogonal CELEBRATION_WALK & KOI_WALK, zero Promenade y=48 G.PATH puddle, and east edge shortleaf pines framing Arkridge Road.
      const topo = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, w = gm.world, W = 120, H = 90;
        const at = (x, y) => w.g[y * W + x];
        const isolatedStone = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (at(x, y) === 14 && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy) === 14)) {
            isolatedStone.push(`${x},${y}`);
          }
        }
        // CELEBRATION_WALK connects CHAPEL_WALK (106,40) orthogonally to brides front (100,40) and north to Celebration ring (100,36)
        const celebTiles = [[106, 40], [105, 40], [104, 40], [103, 40], [102, 40], [101, 40], [100, 40], [102, 39], [102, 38], [102, 37], [102, 36], [101, 36], [100, 36]];
        const celebOk = celebTiles.every(([x, y]) => at(x, y) === 14);
        // KOI_WALK connects LOOP (72,58) orthogonally across Sunrise Bridge (73,64) to places.koi (74,65)
        const koiTiles = [[72, 58], [72, 59], [72, 60], [72, 61], [72, 62], [73, 62], [73, 63], [73, 65], [74, 65]];
        const koiOk = koiTiles.every(([x, y]) => at(x, y) === 14) && at(73, 64) === 8;
        // Promenade y=48 north edge (x=59..83) has zero orphaned G.PATH (2) gravel puddle
        const puddle48 = [];
        for (let x = 59; x <= 83; x++) if (at(x, 48) === 2) puddle48.push(x);
        // East mainland edge x=119 densely lined with shortleaf pines (excluding ROAD_IN y=48..49) + framing pines at x=118 flanking Arkridge Road
        const eastPines119 = [];
        for (let y = 2; y <= H - 3; y++) {
          if (y === 48 || y === 49) continue;
          const o = gm.S.objs[`119,${y}`];
          if (o && o.t === 'tree' && o.k === 'pine') eastPines119.push(y);
        }
        const roadFramePines = [[118, 46], [118, 47], [118, 50], [118, 51]].every(([x, y]) => gm.S.objs[`${x},${y}`]?.k === 'pine');
        const roadOpen = at(118, 48) === 3 && at(118, 49) === 3;
        return { isolatedStone, celebOk, koiOk, puddle48, eastPines119: eastPines119.length, roadFramePines, roadOpen };
      });
      t.equal(topo.isolatedStone, [], 'zero isolated 1-tile G.STONE blobs remain across the peninsula');
      t.equal(topo.celebOk, true, 'CELEBRATION_WALK connects CHAPEL_WALK orthogonally to Bride\'s Hall front and Celebration Garden');
      t.equal(topo.koiOk, true, 'KOI_WALK connects LOOP orthogonally across Sunrise Bridge (73,64) to Koi Meadow (74,65)');
      t.equal(topo.puddle48, [], 'Dierks Promenade y=48 north curb has zero orphaned G.PATH puddle');
      t.expect(topo.eastPines119 >= 80, `east mainland edge x=119 densely lined with shortleaf pines (${topo.eastPines119}/84)`);
      t.equal(topo.roadFramePines, true, 'shortleaf pines frame Arkridge Road (ROAD_IN) on x=118');
      t.equal(topo.roadOpen, true, 'Arkridge Road (x=118, y=48..49) remains G.ROAD');

      // 2) Physical Maintenance Yard split-rail perimeter collision + open 3-tile north (SERVICE) & west (SERVICE_WEST) gates.
      // Try walking north through north fence at x=103 (must block at y>=59.2)
      await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 103.5; window.__gwApp.gm.S.player.y = 59.6; });
      await holdKey(t, 'ArrowUp', 30);
      const yNorthFence = (await t.state()).player.y;
      t.expect(yNorthFence >= 59.15, `Maintenance Yard north split-rail fence blocks walking through wall (y=${yNorthFence.toFixed(3)} >= 59.15)`);

      // Walking north through 3-tile SERVICE gate (x=106.5) succeeds cleanly!
      await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 106.5; window.__gwApp.gm.S.player.y = 59.6; });
      await holdKey(t, 'ArrowUp', 30);
      const yNorthGate = (await t.state()).player.y;
      t.expect(yNorthGate < 58.6, `Maintenance Yard 3-tile north SERVICE gate opens cleanly (y=${yNorthGate.toFixed(3)} < 58.6)`);

      // Try walking west through west fence at y=63 (must block at x>=102.2)
      await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 102.6; window.__gwApp.gm.S.player.y = 63.5; });
      await holdKey(t, 'ArrowLeft', 30);
      const xWestFence = (await t.state()).player.x;
      t.expect(xWestFence >= 102.2, `Maintenance Yard west split-rail fence blocks walking through wall (x=${xWestFence.toFixed(3)} >= 102.2)`);

      // Walking west through 3-tile SERVICE_WEST gate (y=67.5) succeeds cleanly!
      await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 102.6; window.__gwApp.gm.S.player.y = 67.5; });
      await holdKey(t, 'ArrowLeft', 30);
      const xWestGate = (await t.state()).player.x;
      t.expect(xWestGate < 101.6, `Maintenance Yard 3-tile west SERVICE_WEST gate opens cleanly (x=${xWestGate.toFixed(3)} < 101.6)`);

      // 3) East mainland boundary: walking east on grass (y=36) AND on Arkridge Road (y=48.5) stops physically at x<=118.8 before x=119 clamp.
      await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 117.5; window.__gwApp.gm.S.player.y = 36.5; });
      await holdKey(t, 'ArrowRight', 35);
      const xEastGrass = (await t.state()).player.x;
      t.expect(xEastGrass <= 118.8, `east split-rail fence + pine treeline stops player before x=119 clamp on grass (x=${xEastGrass.toFixed(3)} <= 118.8)`);

      await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 117.5; window.__gwApp.gm.S.player.y = 48.8; });
      await holdKey(t, 'ArrowRight', 35);
      const xEastRoad = (await t.state()).player.x;
      t.expect(xEastRoad <= 118.8, `Arkridge Road entrance gate stops player physically before x=119 clamp (x=${xEastRoad.toFixed(3)} <= 118.8)`);

      if (t.viewport === 'desktop') {
        await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 116.5; window.__gwApp.gm.S.player.y = 48.8; window.__gwScene.snapCamera(window.__gwApp.gm); window.__game.act('render'); });
        await t.shot('w2-b15-east-edge-road');
        await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 103.5; window.__gwApp.gm.S.player.y = 39.5; window.__gwScene.snapCamera(window.__gwApp.gm); window.__game.act('render'); });
        await t.shot('w2-b15-celebration-walk');
        await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 72.5; window.__gwApp.gm.S.player.y = 62.5; window.__gwScene.snapCamera(window.__gwApp.gm); window.__game.act('render'); });
        await t.shot('w2-b15-koi-walk');
        await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 63.5; window.__gwApp.gm.S.player.y = 49.5; window.__gwScene.snapCamera(window.__gwApp.gm); window.__game.act('render'); });
        await t.shot('w2-b15-promenade-clean');
      }
    },
  },
  {
    name: 'W2-S5-11 (plus W6-P-N05): Pine Wind arched bridge reflections, Canopy Bridge pier caps + deep gorge shadow, wading-pool splash ripples (no koi), year-round TULIP_BEDS border, and G.RAIL / utility-cart envelopes',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Millsap Canopy Bridge: deep gorge drop-shadow + beveled sandstone pier caps at x%3===1 (x=43, 46, 49).
      await garden(t, { seed: 1, day: yd('su', 8), at: 'canopy', time: 760 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const canopyRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        gm.S.player.x = 46.5; gm.S.player.y = 31.0;
        sc.snapCamera(gm);
        window.__game.act('render');
        const CHUNK = 16, u = sc.R.cu;
        const sampleLum = (wx, wy) => {
          const cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK);
          const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|0'));
          const ch = key ? sc.R.chunks.get(key) : null;
          if (!ch) return null;
          const px = Math.max(1, Math.min(ch.width - 2, Math.round((wx - cx * CHUNK) * u)));
          const py = Math.max(1, Math.min(ch.height - 2, Math.round((wy - cy * CHUNK) * u)));
          const d = ch.getContext('2d').getImageData(px - 1, py - 1, 3, 3).data;
          let s = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
          return +(s / n).toFixed(1);
        };
        // Pier cap at x=46 (46%3===1), top bevel at y=32.02 (x=46.5); deep gorge drop-shadow on gorge rock at x=44.2 (y=32.15 near, y=32.45 deep vs open gorge y=33.5) and over stream at x=45.5 (y=32.12 vs y=33.5)
        const pierCapBevel = sampleLum(46.5, 32.02);
        const pierCapOverhang = sampleLum(46.22, 32.03);
        const gorgeShadowNear = sampleLum(44.2, 32.12);
        const gorgeShadowDeep = sampleLum(44.2, 32.42);
        const gorgeOpen = sampleLum(44.2, 33.5);
        const streamShadow = sampleLum(45.5, 32.12);
        const streamOpen = sampleLum(45.5, 33.5);
        return { pierCapBevel, pierCapOverhang, gorgeShadowNear, gorgeShadowDeep, gorgeOpen, streamShadow, streamOpen };
      });
      t.expect(canopyRes.pierCapBevel > canopyRes.gorgeShadowNear + 60,
        `Millsap Canopy Bridge renders sunlit sandstone pier caps (${canopyRes.pierCapBevel} > shadow ${canopyRes.gorgeShadowNear})`);
      t.expect(canopyRes.pierCapOverhang > canopyRes.gorgeShadowNear + 50,
        `stone pier cap overhangs pier shaft cleanly (${canopyRes.pierCapOverhang} > shadow ${canopyRes.gorgeShadowNear})`);
      t.expect(canopyRes.gorgeShadowNear < canopyRes.gorgeOpen - 10 && canopyRes.gorgeShadowDeep < canopyRes.gorgeOpen - 4 && canopyRes.streamShadow < canopyRes.streamOpen - 15,
        `deep gorge drop-shadow extends beneath Canopy Bridge (gorge near=${canopyRes.gorgeShadowNear}, deep=${canopyRes.gorgeShadowDeep}, open=${canopyRes.gorgeOpen}; stream shadow=${canopyRes.streamShadow} < ${canopyRes.streamOpen})`);
      if (t.viewport === 'desktop') await t.shot('w2-b15-canopy-piers');

      // 2) Pine Wind arched bridges: Full Moon (68,59), Sunrise (73,64), and Floating Cloud (60,72) render distinct arched railings AND water reflections.
      await garden(t, { seed: 1, day: yd('sp', 12), tx: 60, ty: 72, time: 720 });
      await t.waitForStable();
      const brRef = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        const CHUNK = 16, u = sc.R.cu;
        const sample = (wx, wy) => {
          gm.S.player.x = wx; gm.S.player.y = wy; sc.snapCamera(gm); window.__game.act('render');
          const cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK);
          const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|0'));
          const ch = key ? sc.R.chunks.get(key) : null;
          if (!ch) return null;
          const x0 = Math.max(0, Math.round((wx - cx * CHUNK) * u)), y0 = Math.max(0, Math.round((wy - cy * CHUNK) * u));
          const d = ch.getContext('2d').getImageData(Math.max(0, x0 - 2), Math.max(0, y0 - 2), 5, 5).data;
          let r = 0, g = 0, b = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
          return { r: +(r / n).toFixed(1), g: +(g / n).toFixed(1), b: +(b / n).toFixed(1), lum: +((r * 0.3 + g * 0.59 + b * 0.11) / n).toFixed(1) };
        };
        // Floating Cloud (60,72): water arch reflection at (60.5, 73.12) vs plain stream south at (60.5, 73.8)
        const cloudRefl = sample(60.5, 73.12);
        const cloudStream = sample(60.5, 73.85);
        // Sunrise Bridge (73,64): warm cedar-vermilion stream reflection at (72.86, 64.5) vs plain stream west at (72.15, 64.5)
        const sunriseRefl = sample(72.86, 64.5);
        const sunriseStream = sample(72.15, 64.5);
        return { cloudRefl, cloudStream, sunriseRefl, sunriseStream };
      });
      t.expect(brRef.cloudRefl && brRef.cloudStream && Math.abs(brRef.cloudRefl.lum - brRef.cloudStream.lum) > 10,
        `Floating Cloud Bridge casts arch water reflection on south stream (${JSON.stringify(brRef.cloudRefl)} vs stream ${JSON.stringify(brRef.cloudStream)})`);
      t.expect(brRef.sunriseRefl && brRef.sunriseStream && (brRef.sunriseRefl.r - brRef.sunriseRefl.b) > (brRef.sunriseStream.r - brRef.sunriseStream.b) + 12,
        `Sunrise Bridge casts warm cedar water reflection on adjacent stream (${JSON.stringify(brRef.sunriseRefl)} vs stream ${JSON.stringify(brRef.sunriseStream)})`);

      // 3) Children's Adventure Garden wading pools: excluded from koi rendering/orders AND render bright shallow splash ripples.
      await garden(t, { seed: 1, day: yd('su', 10), tx: 61, ty: 28, time: 720 });
      await t.waitForStable();
      const poolRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        gm.S.player.x = 61.5; gm.S.player.y = 29.5;
        sc.snapCamera(gm);
        const prevRed = sc.R.reduced;
        sc.R.reduced = true;
        window.__game.act('render');
        sc.R.reduced = prevRed;
        const c = sc.R.canvas, ctx = c.getContext('2d'), u = sc.R.u;
        // Sample wading pool tile (62, 30) for bright shallow cyan-white splash ripple pixels and zero orange/gold koi pixels
        const x0 = Math.max(0, Math.round((62 - sc.R.cam.x) * u));
        const y0 = Math.max(0, Math.round((30 - sc.R.cam.y) * u));
        const d = ctx.getImageData(x0, y0, Math.round(u), Math.round(u)).data;
        let brightRipple = 0, koiOrange = 0;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (b > 210 && g > 205 && r > 140) brightRipple++;
          if (r > 215 && g > 95 && g < 185 && b < 70) koiOrange++;
        }
        const overlap = [...gm.world.pools].filter((k) => gm.pondTiles.includes(k));
        return { brightRipple, koiOrange, overlap, poolCount: gm.world.pools.size };
      });
      t.equal(poolRes.poolCount, 3, 'Children\'s Adventure Garden has 3 wading pools');
      t.equal(poolRes.overlap, [], 'gm.pondTiles excludes all 3 wading pools');
      t.equal(poolRes.koiOrange, 0, 'wading pools render zero orange/gold koi fish');
      t.expect(poolRes.brightRipple >= 18, `wading pools render bright shallow splash ripples (${poolRes.brightRipple} px)`);
      if (t.viewport === 'desktop') await t.shot('w2-b15-wading-pools');

      // 4) Subtle year-round low stone/timber border edging the 6 seasonal TULIP_BEDS (distinct from plain SHRUB_BEDS) + G.RAIL & utility-cart envelopes.
      await garden(t, { seed: 1, day: yd('sp', 12), at: 'gate', time: 720 });
      await t.waitForStable();
      const bedAndEnv = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        gm.S.player.x = 91.5; gm.S.player.y = 50.5;
        sc.snapCamera(gm);
        window.__game.act('render');
        const CHUNK = 16, u = sc.R.cu;
        const sampleEdge = (wx, wy) => {
          const cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK);
          const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|0'));
          const ch = key ? sc.R.chunks.get(key) : null;
          if (!ch) return null;
          const x0 = Math.max(0, Math.round((wx - cx * CHUNK) * u)), y0 = Math.max(0, Math.round((wy - cy * CHUNK) * u));
          const d = ch.getContext('2d').getImageData(Math.max(0, x0 - 2), Math.max(0, y0 - 2), 5, 5).data;
          let s = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
          return +(s / n).toFixed(1);
        };
        // Welcome gate TULIP_BED south edge (x=90.5, y=55.0, BED->GRASS) vs adjacent SHRUB_BED west edge (x=96.0, y=46.5, BED->GRASS)
        const tulipCurbLum = sampleEdge(90.5, 55.0);
        const shrubEdgeLum = sampleEdge(96.0, 46.5);
        // G.RAIL clearance: zero blocking objects on rail loop (77..83, 32..36) and interior (78..82, 33..35)
        let railBlocked = 0, railInteriorObjs = 0;
        for (let y = 32; y <= 36; y++) for (let x = 77; x <= 83; x++) {
          if (y === 32 || y === 36 || x === 77 || x === 83) {
            if (window.__game.act('blocked', x, y)) railBlocked++;
          } else if (gm.S.objs[`${x},${y}`]) railInteriorObjs++;
        }
        // Utility cart active on paved path (Tier 2) and dismounts on soft grass
        gm.S.tier = 2;
        gm.S.player.x = 76.5; gm.S.player.y = 49.5;
        window.__game.act('render');
        const cartOnPaved = !!sc.R.onCart;
        gm.S.player.x = 64.5; gm.S.player.y = 42.5;
        window.__game.act('render');
        const cartOnLawn = !!sc.R.onCart;
        return { tulipBeds: gm.world.beds.length, tulipCurbLum, shrubEdgeLum, railBlocked, railInteriorObjs, cartOnPaved, cartOnLawn };
      });
      t.equal(bedAndEnv.tulipBeds, 6, 'all 6 seasonal TULIP_BEDS present');
      t.expect(bedAndEnv.tulipCurbLum > bedAndEnv.shrubEdgeLum + 18,
        `seasonal TULIP_BEDS carry distinct lighter low stone/timber curb border vs plain SHRUB_BEDS (tulip edge ${bedAndEnv.tulipCurbLum} > shrub edge ${bedAndEnv.shrubEdgeLum})`);
      t.equal(bedAndEnv.railBlocked, 0, '1-tile G.RAIL perimeter stays 100% clear of blocking objects');
      t.equal(bedAndEnv.railInteriorObjs, 0, 'Sugg Train loop interior stays clear');
      t.equal(bedAndEnv.cartOnPaved, true, 'utility cart silhouette active on paved paths');
      t.equal(bedAndEnv.cartOnLawn, false, 'utility cart dismounts cleanly off paved paths');
      if (t.viewport === 'desktop') {
        await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 91.5; window.__gwApp.gm.S.player.y = 50.5; window.__gwScene.snapCamera(window.__gwApp.gm); window.__game.act('render'); });
        await t.shot('w2-b15-tulip-bed-border');
      }
    },
  },
];
