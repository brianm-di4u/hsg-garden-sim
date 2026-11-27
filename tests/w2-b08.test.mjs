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
  {
    name: 'W3-S3-03: SIGN_ANCHOR direct signboard lettering (welcome/cafe/storage), high-eave plaques (greenhouse/barn), and swept flagstone door mats',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Check Maintenance Yard: barn & greenhouse carry high-eave carved pine plaques clear of doors,
      //    storage letters directly onto its blank painted signboard (bg: null), and all 3 operational doors get swept flagstone mats.
      await garden(t, { day: yd('sp', 8), at: 'board', time: 720 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const yardRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const PA = sc.painted;
        // Center on Maintenance Yard so barn, greenhouse, and storage are all visible.
        gm.S.player.x = 109.5; gm.S.player.y = 68.5;
        sc.snapCamera(gm);
        window.__game.act('render');

        const signs = (sc.R.signs || []).slice();
        const anchors = PA.SIGN_ANCHOR;
        // Sample baked chunk luminance right in front of barn door (flagstone mat) vs adjacent gravel.
        const CHUNK = 16, u = sc.R.cu;
        const sampleChunk = (wx, wy) => {
          const cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK);
          const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|0'));
          const ch = key ? sc.R.chunks.get(key) : null;
          if (!ch) return null;
          const px = Math.max(2, Math.min(ch.width - 3, Math.round((wx - cx * CHUNK) * u)));
          const py = Math.max(2, Math.min(ch.height - 3, Math.round((wy - cy * CHUNK) * u)));
          const d = ch.getContext('2d').getImageData(px - 2, py - 2, 5, 5).data;
          let r = 0, g = 0, b = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
          return { r: r / n, g: g / n, b: b / n, lum: (r * 0.3 + g * 0.59 + b * 0.11) / n };
        };
        const barn = gm.world.buildings.find((b) => b.id === 'barn');
        const gh = gm.world.buildings.find((b) => b.id === 'greenhouse');
        const st = gm.world.buildings.find((b) => b.id === 'storage');
        const barnMat = sampleChunk(barn.x + barn.w * 0.5, barn.y + barn.h + 0.25);
        const ghMat = sampleChunk(gh.x + gh.w * 0.5, gh.y + gh.h + 0.25);
        const stMat = sampleChunk(st.x + st.w * 0.41, st.y + st.h + 0.25);
        const openGravel = sampleChunk(103.5, 67.5);
        return { anchors, signs, doorMats: sc.SURFACE_SHADER.footing.doorMats, barnMat, ghMat, stMat, openGravel };
      });

      t.equal(yardRes.anchors.welcome.bg, null, 'WELCOME CENTER letters directly onto painted blank signboard (bg: null)');
      t.equal(yardRes.anchors.cafe.bg, null, 'CHIPMUNK CAFE letters directly onto painted blank signboard (bg: null)');
      t.equal(yardRes.anchors.storage.bg, null, 'LIGHTS STORAGE letters directly onto painted blank signboard (bg: null)');
      t.equal(yardRes.anchors.welcome.fg, '#2c1d12', 'WELCOME CENTER uses dark incised umber lettering');
      t.equal(yardRes.anchors.cafe.fg, '#2c1d12', 'CHIPMUNK CAFE uses dark incised umber lettering');
      t.equal(yardRes.anchors.storage.fg, '#2c1d12', 'LIGHTS STORAGE uses dark incised umber lettering');
      t.expect(yardRes.anchors.greenhouse.bg === '#1f3326' && yardRes.anchors.greenhouse.fy <= 0.4,
        `GREENHOUSE uses high-eave dark-pine plaque clear of glass door (fy=${yardRes.anchors.greenhouse.fy})`);
      t.expect(yardRes.anchors.barn.bg === '#1f3326' && yardRes.anchors.barn.fy <= 0.5,
        `MAINTENANCE shed uses high-eave dark-pine plaque clear of bay doors (fy=${yardRes.anchors.barn.fy})`);
      t.expect(yardRes.doorMats.includes('barn') && yardRes.doorMats.includes('greenhouse') && yardRes.doorMats.includes('storage') && yardRes.doorMats.includes('cafe') && yardRes.doorMats.includes('welcome'),
        `all 5 enclosed operational doors have swept flagstone entrance mats (${yardRes.doorMats.join(', ')})`);
      t.expect(yardRes.barnMat.lum > yardRes.openGravel.lum + 12,
        `barn flagstone entrance mat contrasts warmly against yard gravel (${yardRes.barnMat.lum.toFixed(1)} > ${yardRes.openGravel.lum.toFixed(1)})`);
      t.expect(yardRes.ghMat.lum > yardRes.openGravel.lum + 12,
        `greenhouse flagstone entrance mat contrasts warmly against yard gravel (${yardRes.ghMat.lum.toFixed(1)} > ${yardRes.openGravel.lum.toFixed(1)})`);
      t.expect(yardRes.stMat.lum > yardRes.openGravel.lum + 12,
        `storage flagstone entrance mat contrasts warmly against yard gravel (${yardRes.stMat.lum.toFixed(1)} > ${yardRes.openGravel.lum.toFixed(1)})`);
      if (t.viewport === 'desktop') await t.shot('w2-b08-yard-signs');

      // 2) Check Welcome Center & Chipmunk Cafe: zero dark-green #2f4a34 mid-facade bar pixels stamped onto their painted blank signboards.
      await garden(t, { day: yd('sp', 8), at: 'gate', time: 720 });
      await t.waitForStable();
      const wcRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        gm.S.player.x = 87.5; gm.S.player.y = 43.8;
        sc.snapCamera(gm);
        window.__game.act('render');
        const c = sc.R.canvas, ctx = c.getContext('2d');
        const checkSignBox = (id) => {
          const s = (sc.R.signs || []).find((x) => x.id === id);
          if (!s) return null;
          const sx = Math.max(0, Math.round(s.x - sc.R.cam.x * sc.R.u));
          const sy = Math.max(0, Math.round(s.y - sc.R.cam.y * sc.R.u));
          const w = Math.min(c.width - sx, Math.round(s.w));
          const h = Math.min(c.height - sy, Math.round(s.h));
          const d = ctx.getImageData(sx, sy, Math.max(1, w), Math.max(1, h)).data;
          let legacyGreenBar = 0, warmBoard = 0;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            // Legacy #2f4a34 (47, 74, 52) bar
            if (Math.abs(r - 47) <= 10 && Math.abs(g - 74) <= 10 && Math.abs(b - 52) <= 10) legacyGreenBar++;
            if (r > 170 && g > 130 && b > 80) warmBoard++;
          }
          return { bg: s.bg, fx: s.fx, fy: s.fy, rot: s.rot, legacyGreenBar, warmBoard };
        };
        return { welcome: checkSignBox('welcome'), cafe: checkSignBox('cafe') };
      });
      t.expect(wcRes.welcome && wcRes.welcome.bg === null && wcRes.welcome.legacyGreenBar < 5 && wcRes.welcome.warmBoard > 30,
        `WELCOME CENTER renders incised umber text directly on warm painted signboard (${JSON.stringify(wcRes.welcome)})`);
      t.expect(wcRes.cafe && wcRes.cafe.bg === null && wcRes.cafe.legacyGreenBar < 5 && wcRes.cafe.warmBoard > 30 && wcRes.cafe.rot > 0.1,
        `CHIPMUNK CAFE renders tilted incised umber text directly on right painted signboard (${JSON.stringify(wcRes.cafe)})`);
      if (t.viewport === 'desktop') await t.shot('w2-b08-welcome-cafe-signs');
    },
  },
];
