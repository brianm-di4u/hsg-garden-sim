// Wave 2 Batch W2-B08 regression tests: W3-P-N05, W3-S3-03, W3-S3-01, W3-S3-02.
import { garden, yd } from './helpers.mjs';

export const tests = [
  {
    name: 'W3-P-N05: sprite-bounds building culling keeps tall spires (bld-carillon, bld-chapel) visible when walking north',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('sp', 10), at: 'chapel', time: 720 });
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
        const vh = sc.R.cssH / sc.R.ts;
        const checkSpire = (id) => {
          const b = gm.world.buildings.find((x) => x.id === id);
          const bb = PA.buildingBounds(b, u);
          const visTop = bb.y / u;
          // Position player north of the landmark so the top 0.45 tiles of its spire sit inside the bottom viewport
          // while its footprint north edge b.y sits completely below the bottom edge of the viewport.
          const wantCamY = Math.max(0, visTop + 0.45 - vh);
          const targetPy = wantCamY + vh / 2 + 0.75 + sc.R.offsetY / sc.R.ts;
          gm.S.player.x = b.x + b.w / 2;
          gm.S.player.y = Math.max(1.5, targetPy);
          sc.snapCamera(gm);
          window.__game.act('render');
          const viewBottom = sc.R.cam.y + vh;
          return {
            id,
            bY: b.y,
            visTop: +visTop.toFixed(2),
            viewBottom: +viewBottom.toFixed(2),
            footprintBelowView: b.y > viewBottom + 0.1,
            spireInView: visTop < viewBottom - 0.15,
            drawn: (sc.R.drawnBuildings || []).includes(id),
          };
        };
        const carillon = checkSpire('carillon');
        const chapel = checkSpire('chapel');

        // Also confirm a far-away building (restroom at x=17) IS still culled, and walking further north culls carillon once its spire leaves view.
        const restroomDrawn = (sc.R.drawnBuildings || []).includes('restroom');
        const bCar = gm.world.buildings.find((x) => x.id === 'carillon');
        const bbCar = PA.buildingBounds(bCar, u);
        gm.S.player.x = bCar.x + bCar.w / 2;
        gm.S.player.y = Math.max(1.5, (bbCar.y / u - 1.5 - vh) + vh / 2 + 0.75 + sc.R.offsetY / sc.R.ts);
        sc.snapCamera(gm);
        window.__game.act('render');
        const carillonOffscreen = (sc.R.drawnBuildings || []).includes('carillon');
        return { carillon, chapel, restroomDrawn, carillonOffscreen };
      });

      t.equal(res.carillon.footprintBelowView, true, `bld-carillon footprint b.y=${res.carillon.bY} sits below viewport bottom (${res.carillon.viewBottom})`);
      t.equal(res.carillon.spireInView, true, `bld-carillon spire top (${res.carillon.visTop}) is inside viewport bottom (${res.carillon.viewBottom})`);
      t.equal(res.carillon.drawn, true, 'bld-carillon stays drawn via sprite-bounds culling when walking north');

      t.equal(res.chapel.footprintBelowView, true, `bld-chapel footprint b.y=${res.chapel.bY} sits below viewport bottom (${res.chapel.viewBottom})`);
      t.equal(res.chapel.spireInView, true, `bld-chapel spire top (${res.chapel.visTop}) is inside viewport bottom (${res.chapel.viewBottom})`);
      t.equal(res.chapel.drawn, true, 'bld-chapel stays drawn via sprite-bounds culling when walking north');

      t.equal(res.restroomDrawn, false, 'off-screen far-west bld-restroom remains culled');
      t.equal(res.carillonOffscreen, false, 'bld-carillon culls cleanly once its sprite top exits the viewport');
    },
  },
];
