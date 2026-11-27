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
];
