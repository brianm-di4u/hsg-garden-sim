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
  {
    name: 'W3-S3-01: canonical 1H=1.50u scale table (peafowl, 0.95u copper bollard, bench, trees, carillon 1.55x7.10u, restroom 3.5u, 640px cedar bld-barn)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('sp', 8), at: 'board', time: 720 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const PA = sc.painted;
        const GA = sc.garden;
        const u = Math.max(48, sc.R.u);

        const carillon = gm.world.buildings.find((b) => b.id === 'carillon');
        const restroom = gm.world.buildings.find((b) => b.id === 'restroom');
        const barn = gm.world.buildings.find((b) => b.id === 'barn');
        const carBB = PA.buildingBounds(carillon, u);
        const restBB = PA.buildingBounds(restroom, u);
        const barnSp = PA.buildingSprite(barn, u, false);

        // Verify replacement bld-barn.webp has zero red carnival awning pixels in the bottom-left quadrant.
        const bd = barnSp.c.getContext('2d').getImageData(0, Math.floor(barnSp.c.height * 0.55), Math.floor(barnSp.c.width * 0.35), Math.floor(barnSp.c.height * 0.4)).data;
        let redCarnival = 0;
        for (let i = 0; i < bd.length; i += 4) if (bd[i + 3] >= 180 && bd[i] > 180 && bd[i + 1] < 70 && bd[i + 2] < 65) redCarnival++;

        // Verify procedural 0.95u Ozark copper path bollard (Decision 110; lamp-led.webp pruned).
        const bolDay = GA.bollardSprite(u, false);
        const bolNight = GA.bollardSprite(u, true);
        const countInk = (cv) => {
          const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
          let k = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 220 && d[i] <= 32 && d[i + 1] <= 28 && d[i + 2] <= 24) k++;
          return k;
        };

        // Verify ?art=0 peafowl scale matches painted ANIMAL_W.
        const pfWalk = GA.peafowlSprite({ sex: 'm', mode: 'walk', face: 'right' }, u, 0);
        const pfFan = GA.peafowlSprite({ sex: 'm', mode: 'fan', face: 'right' }, u, 0);
        const pfHen = GA.peafowlSprite({ sex: 'f', mode: 'walk', face: 'right' }, u, 0);

        return {
          animalW: PA.ANIMAL_W,
          prop: PA.PROP,
          tree: Object.fromEntries(Object.entries(PA.TREE).map(([k, v]) => [k, v.w])),
          bldVisual: PA.BLD_VISUAL,
          hasLampLed: PA.hasArt('lamp-led'),
          bollardH: bolDay.hUnits,
          bollardInk: countInk(bolDay.c) + countInk(bolNight.c),
          carW: +(carBB.w / u).toFixed(2),
          carH: +(carBB.h / u).toFixed(2),
          carCenterOff: +((carBB.x + carBB.w / 2) / u - (carillon.x + carillon.w / 2)).toFixed(3),
          restW: +(restBB.w / u).toFixed(2),
          restCenterOff: +((restBB.x + restBB.w / 2) / u - (restroom.x + restroom.w / 2)).toFixed(3),
          barnAspect: +(barnSp.h / barnSp.w).toFixed(3),
          redCarnival,
          pfWalkU: +(pfWalk.c.width / u).toFixed(2),
          pfFanU: +(pfFan.c.width / u).toFixed(2),
          pfHenU: +(pfHen.c.width / u).toFixed(2),
        };
      });

      t.equal(res.animalW, { peacock: 1.0, 'peacock-fan': 1.45, peahen: 0.78 }, 'ANIMAL_W matches canonical 1H=1.50u table');
      t.expect(Math.abs(res.pfWalkU - 1.0) <= 0.03, `?art=0 peacock walk width matches 1.00u (got ${res.pfWalkU})`);
      t.expect(Math.abs(res.pfFanU - 1.45) <= 0.03, `?art=0 peacock fan width matches 1.45u (got ${res.pfFanU})`);
      t.expect(Math.abs(res.pfHenU - 0.78) <= 0.03, `?art=0 peahen width matches 0.78u (got ${res.pfHenU})`);
      t.equal(res.prop.bench, 1.25, 'PROP.bench locked at 1.25u');
      t.equal(res.tree, { pine: 2.15, oak: 2.55, hickory: 2.45, cypress: 1.85, magnolia: 2.1, dogwood: 1.85, redbud: 1.85, jmaple: 1.75 }, 'TREE widths match canonical 1H=1.50u scale table');
      t.equal(res.hasLampLed, false, 'lamp-led.webp pruned per Owner Decision 110');
      t.equal(res.bollardH, 0.95, 'procedural Ozark copper path bollard locked at 0.95u');
      t.equal(res.bollardInk, 0, 'copper path bollard uses zero #1a1612 black ink');
      t.equal(res.carW, 1.55, 'bld-carillon visual width locked at 1.55u');
      t.expect(res.carH >= 7.05 && res.carH <= 7.15, `bld-carillon visual height is ~7.10u (got ${res.carH}u)`);
      t.equal(res.carCenterOff, 0, 'bld-carillon stays centered on its 1x3 footprint');
      t.equal(res.restW, 3.5, 'bld-restroom visual width locked at 3.5u');
      t.equal(res.restCenterOff, 0, 'bld-restroom stays centered on its 3x2 footprint');
      t.expect(res.barnAspect >= 0.67, `replacement cedar bld-barn.webp aspect >= 0.67 (got ${res.barnAspect})`);
      t.equal(res.redCarnival, 0, 'replacement bld-barn.webp has zero red carnival awning pixels (CD-WF2-01)');

      if (t.viewport === 'desktop') {
        await t.shot('w2-b08-cedar-grounds-shed');
        await t.game('act', 'goto', 'chapel', 'up');
        await t.waitForStable();
        await t.shot('w2-b08-chapel-carillon-scale');
      }
    },
  },
  {
    name: 'W3-S3-02: whole-environment Garvan vignettes (Yard fence/stone triangle/bales/ruts, Bonsai benches+apron, Train kiln/mill/culvert, stream-head falls, inlaid stone venues + aisle runner, Perry parapet + 2 benches)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Maintenance Yard: internal G.STONE Barn->Greenhouse->Storage walkway triangle + split-rail fence + bales + SERVICE_WEST ruts.
      await garden(t, { day: yd('sp', 12), at: 'board', time: 720 });
      await t.waitForStable();
      const v1 = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const gAt = (x, y) => gm.world.g[y * 120 + x];
        // Stone triangle tiles connecting Barn (107,66), Greenhouse (113,66), Storage (106,72).
        const stoneTriangle = [[107, 66], [110, 66], [113, 66], [110, 69], [106, 72]].every(([x, y]) => gAt(x, y) === 14);
        const yardGravelKept = gAt(106, 60) === 18;
        // Sample baked yard chunk for split-rail wood fence at (103.5, 59.15) & golden pine-straw bale at (102.9, 62.5).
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
          return { r: r / n, g: g / n, b: b / n };
        };
        const bale = sampleChunk(102.6, 62.55);
        const fence = sampleChunk(103.5, 59.15);
        return { stoneTriangle, yardGravelKept, bale, fence };
      });
      t.equal(v1.stoneTriangle, true, 'Maintenance Yard has internal G.STONE Barn->Greenhouse->Storage walkway triangle');
      t.equal(v1.yardGravelKept, true, 'Maintenance Yard retains surrounding G.GRAVEL');
      t.expect(v1.bale && (v1.bale.r - v1.bale.b) > 45, `Maintenance Yard renders warm golden pine-straw bale stacks (${JSON.stringify(v1.bale)})`);
      t.expect(v1.fence && v1.fence.r > v1.fence.b + 12, `Maintenance Yard perimeter renders cedar split-rail fence (${JSON.stringify(v1.fence)})`);
      if (t.viewport === 'desktop') await t.shot('w2-b08-yard-vignette');

      // 2) Weyerhaeuser Bonsai Garden: cedar slat display bench under bonsai pot + crushed-stone gravel apron.
      await garden(t, { day: yd('sp', 12), at: 'gate', time: 720 });
      await t.waitForStable();
      const v2 = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const u = Math.max(48, sc.R.u);
        const bonsaiCv = sc.garden.plantSprite({ t: 'plant', k: 'bonsai', c: 0, hp: 100 }, { leaf: '#3a5a2a', bloom: null, bare: false, sick: false, shaggy: false }, u, 80, 53).c;
        // Inspect bottom 28% of bonsai sprite for warm cedar bench pixels (r > g > b + 20) and zero #1a1612 black ink.
        const y0 = Math.floor(bonsaiCv.height * 0.72);
        const d = bonsaiCv.getContext('2d').getImageData(0, y0, bonsaiCv.width, bonsaiCv.height - y0).data;
        let cedarPx = 0, inkPx = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 160) continue;
          if (d[i] > d[i + 1] + 12 && d[i + 1] > d[i + 2] + 12 && d[i] > 110) cedarPx++;
          if (d[i + 3] >= 220 && d[i] <= 32 && d[i + 1] <= 28 && d[i + 2] <= 24) inkPx++;
        }
        const bonsaiCount = gm.bonsai.length;
        let strayApronTrees = 0;
        for (let y = 53; y <= 55; y++) for (let x = 80; x <= 83; x++) if (gm.S.objs[`${x},${y}`]?.t === 'tree') strayApronTrees++;
        // Move camera over Bonsai Garden (81, 54) and sample gravel apron pixel.
        gm.S.player.x = 81.5; gm.S.player.y = 54.5;
        sc.snapCamera(gm);
        window.__game.act('render');
        const CHUNK = 16, cu = sc.R.cu;
        const cx = Math.floor(81.5 / CHUNK), cy = Math.floor(54.5 / CHUNK);
        const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|0'));
        const ch = key ? sc.R.chunks.get(key) : null;
        const px = Math.round((81.5 - cx * CHUNK) * cu), py = Math.round((54.5 - cy * CHUNK) * cu);
        const ad = ch ? ch.getContext('2d').getImageData(px - 2, py - 2, 5, 5).data : [];
        let ar = 0, ag = 0, ab = 0, an = ad.length / 4;
        for (let i = 0; i < ad.length; i += 4) { ar += ad[i]; ag += ad[i + 1]; ab += ad[i + 2]; }
        return { bonsaiCount, strayApronTrees, cedarPx, inkPx, apron: an ? { r: ar / an, g: ag / an, b: ab / an } : null };
      });
      t.expect(v2.bonsaiCount >= 5, `Weyerhaeuser bonsai pots remain placed (${v2.bonsaiCount})`);
      t.equal(v2.strayApronTrees, 0, 'Bonsai gravel apron stays clear of random trees');
      t.expect(v2.cedarPx >= 40, `bonsai pots sit on low cedar slat display benches (${v2.cedarPx} cedar px)`);
      t.equal(v2.inkPx, 0, 'bonsai cedar bench uses zero #1a1612 black ink');
      t.expect(v2.apron && Math.abs(v2.apron.r - v2.apron.g) < 18 && v2.apron.r > 155,
        `bonsai benches rest over neutral crushed-stone gravel apron (${JSON.stringify(v2.apron)})`);
      if (t.viewport === 'desktop') await t.shot('w2-b08-bonsai-garden');

      // 3) Sugg Model Train Garden: reserved loop interior + miniature Malvern Brick & Tile kiln + Wisconsin-Arkansas Lumber mill + stone culvert.
      await garden(t, { day: yd('sp', 12), at: 'trainYard', time: 720 });
      await t.waitForStable();
      const v3 = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        let interiorObjs = 0;
        for (let y = 33; y <= 35; y++) for (let x = 78; x <= 82; x++) if (gm.S.objs[`${x},${y}`]) interiorObjs++;
        gm.S.player.x = 80.5; gm.S.player.y = 35.5;
        sc.snapCamera(gm);
        window.__game.act('render');
        const CHUNK = 16, cu = sc.R.cu;
        const countIn = (wx0, wy0, wx1, wy1, pred) => {
          const cx = Math.floor(wx0 / CHUNK), cy = Math.floor(wy0 / CHUNK);
          const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|0'));
          const ch = key ? sc.R.chunks.get(key) : null;
          if (!ch) return 0;
          const x0 = Math.max(0, Math.round((wx0 - cx * CHUNK) * cu)), y0 = Math.max(0, Math.round((wy0 - cy * CHUNK) * cu));
          const x1 = Math.min(ch.width, Math.round((wx1 - cx * CHUNK) * cu)), y1 = Math.min(ch.height, Math.round((wy1 - cy * CHUNK) * cu));
          const d = ch.getContext('2d').getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data;
          let k = 0;
          for (let i = 0; i < d.length; i += 4) if (pred(d[i], d[i + 1], d[i + 2])) k++;
          return k;
        };
        const kilnBrick = countIn(78.6, 33.4, 79.95, 35.1, (r, g, b) => r > 140 && r > g + 35 && g > b + 5);
        const millLumber = countIn(80.6, 33.5, 82.8, 35.3, (r, g, b) => r > 170 && g > 130 && b < 125 && r > b + 40);
        return { interiorObjs, kilnBrick, millLumber };
      });
      t.equal(v3.interiorObjs, 0, 'Sugg Model Train loop interior (78..82, 33..35) reserved clear of random flora');
      t.expect(v3.kilnBrick >= 40, `Sugg Train Garden renders miniature Malvern Brick & Tile kiln/chimney (${v3.kilnBrick} terracotta px)`);
      t.expect(v3.millLumber >= 30, `Sugg Train Garden renders miniature Wisconsin-Arkansas Lumber mill & stack (${v3.millLumber} lumber px)`);
      if (t.viewport === 'desktop') await t.shot('w2-b08-train-garden');

      // 4) Waterfalls anchored directly onto stream-head ledges + inlaid stone ceremony medallions + woven cream aisle runner.
      await garden(t, { day: yd('sp', 15), at: 'chapel', time: 720 });
      await t.waitForStable();
      const v4 = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const u = Math.max(48, sc.R.u);
        const falls = gm.world.fixed.filter((f) => f.t === 'falls').map((f) => ({ x: f.x, y: f.y, g: gm.world.g[f.y * 120 + f.x] }));
        // Verify venue sprite is an inlaid stone medallion (no stark white cafeteria table pixels r>238,g>234,b>228).
        const venueCv = sc.art.objSprite({ t: 'venue', k: 'chapel' }, { sea: 'sp' }, u);
        const vd = venueCv.getContext('2d').getImageData(0, 0, venueCv.width, venueCv.height).data;
        let whiteTablePx = 0, stoneMedallionPx = 0, inkPx = 0;
        for (let i = 0; i < vd.length; i += 4) {
          if (vd[i + 3] < 160) continue;
          const r = vd[i], g = vd[i + 1], b = vd[i + 2];
          if (r > 238 && g > 234 && b > 228) whiteTablePx++;
          if (r > 175 && r < 232 && g > 165 && g < 224 && b > 140 && b < 205) stoneMedallionPx++;
          if (vd[i + 3] >= 220 && r <= 32 && g <= 28 && b <= 24) inkPx++;
        }
        // Trigger an active wedding setup at Chapel venue and verify woven cream + gold aisle runner pixels appear on canvas.
        const chapVenue = gm.world.fixed.find((f) => f.t === 'venue' && f.k === 'chapel');
        gm.S.wedding = { venue: 'chapel', name: 'Anthony Chapel', at: 840, setup: true, struck: false };
        gm.S.player.x = chapVenue.x + 0.5; gm.S.player.y = chapVenue.y + 3.2;
        sc.snapCamera(gm);
        window.__game.act('render');
        const c = sc.R.canvas, ctx = c.getContext('2d'), ru = sc.R.u;
        const rx = Math.round((chapVenue.x + 0.16 - sc.R.cam.x) * ru);
        const ry = Math.round((chapVenue.y + 0.5 - sc.R.cam.y) * ru);
        const rd = ctx.getImageData(Math.max(0, rx), Math.max(0, ry), Math.round(ru * 0.68), Math.round(ru * 1.8)).data;
        let creamRunner = 0, goldTrim = 0;
        for (let i = 0; i < rd.length; i += 4) {
          const r = rd[i], g = rd[i + 1], b = rd[i + 2];
          if (r > 235 && g > 228 && b > 210) creamRunner++;
          if (r > 190 && g > 150 && b < 120 && r > b + 75) goldTrim++;
        }
        return { falls, whiteTablePx, stoneMedallionPx, inkPx, creamRunner, goldTrim };
      });
      t.equal(v4.falls.length, 2, 'world has 2 waterfalls');
      t.expect(v4.falls.every((f) => f.g === 7), `both waterfalls anchor directly onto G.STREAM heads (${JSON.stringify(v4.falls)})`);
      t.equal(v4.whiteTablePx, 0, 'empty wedding venue replaces floating white table with zero cafeteria-table pixels');
      t.expect(v4.stoneMedallionPx >= 80, `wedding venue renders inlaid Ouachita sandstone medallion (${v4.stoneMedallionPx} px)`);
      t.equal(v4.inkPx, 0, 'wedding medallion uses zero #1a1612 black ink');
      t.expect(v4.creamRunner >= 80 && v4.goldTrim >= 12, `wedding setup renders woven cream & gold-trimmed aisle runner (cream=${v4.creamRunner}, gold=${v4.goldTrim})`);
      if (t.viewport === 'desktop') await t.shot('w2-b08-chapel-wedding-runner');

      // 5) Perry Wildflower Overlook: west stone parapet (x=9, y=42..46) + 2 lake-facing benches ([10,43], [10,45]).
      await garden(t, { day: yd('su', 20), at: 'perry', time: 900 });
      await t.waitForStable();
      const v5 = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const perryBenches = gm.world.fixed.filter((f) => f.t === 'bench' && f.x <= 15 && f.y >= 41 && f.y <= 47).map((f) => [f.x, f.y]);
        const CHUNK = 16, cu = sc.R.cu;
        const cx = Math.floor(9 / CHUNK), cy = Math.floor(44 / CHUNK);
        const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|0'));
        const ch = key ? sc.R.chunks.get(key) : null;
        let parapetStone = 0;
        if (ch) {
          const x0 = Math.round((8.9 - cx * CHUNK) * cu), y0 = Math.round((42 - cy * CHUNK) * cu);
          const d = ch.getContext('2d').getImageData(x0, y0, Math.round(cu * 0.5), Math.round(cu * 4)).data;
          for (let i = 0; i < d.length; i += 4) if (d[i] > 155 && d[i + 1] > 145 && d[i + 2] > 125 && Math.abs(d[i] - d[i + 2]) < 36) parapetStone++;
        }
        return { perryBenches, parapetStone };
      });
      t.equal(v5.perryBenches.length, 2, `Perry Overlook has 2 lake-facing benches (${JSON.stringify(v5.perryBenches)})`);
      t.expect(v5.parapetStone >= 100, `Perry Overlook renders west Ouachita sandstone parapet (${v5.parapetStone} stone px)`);
      if (t.viewport === 'desktop') await t.shot('w2-b08-perry-overlook');
    },
  },
];
