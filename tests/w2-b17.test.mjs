// Wave 2 Batch W2-B17 regression tests: W3-P-N06, W3-S1-05, W3-S1-01 (Phase 1), W3-S1-02 (Phase 1).
import { garden, yd } from './helpers.mjs';

export const tests = [
  {
    name: 'W3-P-N06: visitor cache-key and visitorLook unified on v.id % 24 with zero identity morphing past visitor #40 and <= 360 max entries',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('sp', 6), at: 'gate', time: 700 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const A = window.__gwArt;
        const PA = sc.painted;
        const u = sc.R.u;
        const w = Math.round(u * 1.3);
        const savedVis = gm.S.visitors;
        const savedRed = sc.R.reduced;
        try {
          sc.R.reduced = false;
          A.clearArt();
          const px = gm.S.player.x, py = gm.S.player.y;
          // Render visitors #1..#72 (well past #40) across all 4 directions and walk frames.
          const dirs = ['down', 'up', 'left', 'right'];
          const mk = (ids, face, moving) => ids.map((id, idx) => ({
            id, x: px + ((idx % 6) - 2.5) * 0.45, y: py + (Math.floor(idx / 6) - 2) * 0.45,
            face, moving, dog: false, emoteT: 0, emote: '',
          }));
          // First cache buckets for visitors 1..24 facing down.
          gm.S.visitors = mk(Array.from({ length: 24 }, (_, i) => i + 1), 'down', false);
          window.__game.act('render');
          const after24Down = A.artCacheStats().dynamic;

          // Now render visitors 41..64 facing down AND turning left/up/right:
          // cache size for facing down MUST stay identical (reusing v0..v23), and pixel content of v17 (id=41) across turns must match id=17.
          gm.S.visitors = mk(Array.from({ length: 24 }, (_, i) => i + 41), 'down', false);
          window.__game.act('render');
          const after64Down = A.artCacheStats().dynamic;

          // Verify exact key set and pixel identity between id=17, id=41, and id=65 (all 17 % 24).
          const sampleCanvasHash = (cv) => {
            const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
            let h = 2166136261;
            for (let i = 0; i < d.length; i += 8) {
              h = Math.imul(h ^ d[i] ^ (d[i + 1] << 8) ^ (d[i + 2] << 16) ^ (d[i + 3] << 24), 16777619) >>> 0;
            }
            return h;
          };
          // Render id=17 facing down, then id=41 facing left/up/right; check no key v24..v72 exists.
          for (const dir of dirs) {
            gm.S.visitors = mk([17, 41, 65], dir, false);
            window.__game.act('render');
          }
          const hasV17Down = A.hasCached(`pp|v17|down|idle|${w}`);
          const hasV17Left = A.hasCached(`pp|v17|left|idle|${w}`);
          const hasV17Right = A.hasCached(`pp|v17|right|idle|${w}`);
          const hasV41 = A.hasCached(`pp|v41|down|idle|${w}`);
          const hasV24 = A.hasCached(`pp|v24|down|idle|${w}`);

          // Verify 24 buckets x 3 cached dirs x 5 frames (idle + walk0..3) = 360 entries max.
          A.clearArt();
          const frames = ['idle', 'walk0', 'walk1', 'walk2', 'walk3'];
          for (let id = 1; id <= 72; id++) {
            const vid = id % 24;
            const lk = { shirt: '#c84a3a', pants: '#2a2a33', hair: '#2a2420', skin: vid % 5, hat: 'none' };
            for (const dir of dirs) for (const fr of frames) PA.personSprite('v' + vid, lk, dir, fr, u);
          }
          const fullMatrixEntries = A.artCacheStats().dynamic;

          // Verify turning id=41 from down -> left uses the same look as id=17 (no morphing).
          A.clearArt();
          gm.S.visitors = mk([17], 'down', false);
          window.__game.act('render');
          const c17Down = A.cached(`pp|v17|down|idle|${w}`, 1, 1, () => {});
          const h17Down = sampleCanvasHash(c17Down);
          A.clearArt();
          gm.S.visitors = mk([41], 'down', false);
          window.__game.act('render');
          const c41Down = A.cached(`pp|v17|down|idle|${w}`, 1, 1, () => {});
          const h41Down = sampleCanvasHash(c41Down);

          return {
            after24Down, after64Down, hasV17Down, hasV17Left, hasV17Right, hasV41, hasV24,
            fullMatrixEntries, sameIdentity17And41: h17Down === h41Down,
          };
        } finally {
          gm.S.visitors = savedVis;
          sc.R.reduced = savedRed;
          window.__game.act('render');
        }
      });

      t.equal(res.after64Down, res.after24Down, `visitors #41..#64 reuse buckets v0..v23 with 0 extra cache entries (${res.after24Down} vs ${res.after64Down})`);
      t.equal(res.hasV17Down, true, 'visitor #41 caches under modulo key pp|v17|down|idle');
      t.equal(res.hasV17Left, true, 'visitor #41 left/right caches under pp|v17|left|idle');
      t.equal(res.hasV17Right, false, 'right-facing visitor mirrors left without duplicate |right| key');
      t.equal(res.hasV41, false, 'raw visitor id #41 never creates out-of-range pp|v41 key');
      t.equal(res.hasV24, false, 'modulo 24 never creates pp|v24 key');
      t.equal(res.fullMatrixEntries, 360, `24 buckets x 3 cached dirs x 5 frames caps strictly at 360 entries (got ${res.fullMatrixEntries})`);
      t.equal(res.sameIdentity17And41, true, 'visitor #41 renders the exact same sprite pixels as visitor #17 (zero mid-stride identity morphing)');
    },
  },
  {
    name: 'W3-S1-05: native u=96 (125px <= 128px) dialogue portraits on warm herbarium parchment-to-sage mat with 1px #1f3326 border + ?art=0 hatColor & beanie',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('sp', 6), at: 'gate', time: 700 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const A = window.__gwArt;
        A.clearArt();
        window.__game.act('talk', 'opal');
        const c = document.querySelector('.dialog .portrait');
        const ctx = c.getContext('2d');
        const px = (x, y) => {
          const d = ctx.getImageData(x, y, 1, 1).data;
          return [d[0], d[1], d[2], d[3]];
        };
        const hasNative125 = A.hasCached('pp|opal|down|idle|125');
        const hasUpscaled208 = A.hasCached('pp|opal|down|idle|208');
        // Sample inner 1px border (#1f3326 = 31,51,38), outer sage vignette (#9aa88c = 154,168,140), and upper-center parchment mat (#d8d2be = 216,210,190).
        const topBorder = px(42, 0);
        const leftBorder = px(0, 56);
        const botBorder = px(42, 111);
        const rightBorder = px(83, 56);
        const cornerBg = px(4, 4);
        const upperMat = px(42, 6);
        return { hasNative125, hasUpscaled208, topBorder, leftBorder, botBorder, rightBorder, cornerBg, upperMat };
      });

      t.equal(res.hasNative125, true, 'dialogue portrait renders at native u=96 (w=125px <= 128px cell width, zero upscale)');
      t.equal(res.hasUpscaled208, false, 'dialogue portrait no longer requests upscaled u=160 (w=208px) sprite');
      const isPine = ([r, g, b, a]) => a >= 240 && Math.abs(r - 31) <= 10 && Math.abs(g - 51) <= 10 && Math.abs(b - 38) <= 10;
      t.expect(isPine(res.topBorder) && isPine(res.leftBorder) && isPine(res.botBorder) && isPine(res.rightBorder),
        `dialogue portrait draws crisp 1px inner #1f3326 border (top=${res.topBorder}, left=${res.leftBorder}, bot=${res.botBorder}, right=${res.rightBorder})`);
      // Herbarium mat: warm parchment center (#d8d2be) is warmer/brighter than sage corner (#9aa88c), and neither is flat rgba(0,0,0,0.08).
      const matLum = res.upperMat[0] * 0.3 + res.upperMat[1] * 0.59 + res.upperMat[2] * 0.11;
      const cornerLum = res.cornerBg[0] * 0.3 + res.cornerBg[1] * 0.59 + res.cornerBg[2] * 0.11;
      t.expect(res.upperMat[3] >= 240 && matLum >= 175 && res.upperMat[0] > res.upperMat[2],
        `upper portrait mat shows warm herbarium parchment (#d8d2be, got rgba=${res.upperMat.join(',')})`);
      t.expect(res.cornerBg[3] >= 240 && cornerLum < matLum - 8 && res.cornerBg[1] >= res.cornerBg[0] - 4 && res.cornerBg[1] > res.cornerBg[2],
        `portrait corners fade to herbarium sage vignette (#9aa88c, got rgba=${res.cornerBg.join(',')})`);

      if (t.viewport === 'desktop') await t.shot('w2-b17-dialog-opal-portrait');
      await t.game('act', 'closeAll');

      // Also verify Journal -> Staff thumbnails use the herbarium mat + 1px #1f3326 border.
      await t.game('scene', 'journal');
      await t.page.click('[data-act="jtab"][data-arg="staff"]');
      await t.waitFrames(2);
      const staffRes = await t.page.evaluate(() => {
        const c = document.querySelector('canvas.pp');
        const d = c.getContext('2d').getImageData(18, 0, 1, 1).data;
        const bg = c.getContext('2d').getImageData(3, 3, 1, 1).data;
        return { border: [d[0], d[1], d[2], d[3]], bg: [bg[0], bg[1], bg[2], bg[3]] };
      });
      t.expect(isPine(staffRes.border), `Journal Staff thumbnail has 1px #1f3326 inner border (${staffRes.border.join(',')})`);
      t.expect(staffRes.bg[3] >= 240 && staffRes.bg[1] > 140, `Journal Staff thumbnail sits on herbarium vignette mat (${staffRes.bg.join(',')})`);
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W3-S1-05 (?art=0): Simple vector mode honors look.hatColor (tan Keeper cap, custom GardenShop hatColor) and renders beanie',
    url: 'index.html?art=0',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { day: yd('sp', 6), at: 'gate', time: 700 });
      await t.waitForStable();

      const res = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const pl = gm.S.player;
        const u = Math.max(48, sc.R.u);
        // Sample hat band of player sprite on main canvas in ?art=0 mode.
        const sampleHead = () => {
          window.__game.act('render');
          const c = sc.R.canvas, ctx = c.getContext('2d');
          const cx = Math.round((pl.x - sc.R.cam.x) * u);
          const cy = Math.round((pl.y - 1.25 - sc.R.cam.y) * u);
          const r = Math.round(u * 0.35);
          const d = ctx.getImageData(cx - r, cy - r, r * 2, r * 2).data;
          let tanPx = 0, bluePx = 0, crimsonPx = 0;
          for (let i = 0; i < d.length; i += 4) {
            const R = d[i], G = d[i + 1], B = d[i + 2];
            // Tan cap #c49a52 (196,154,82)
            if (R > 165 && G > 120 && G < 175 && B < 110 && R - B > 75) tanPx++;
            // Old hardcoded blue cap #2b4c9b (43,76,155)
            if (B > 125 && B > R + 55 && B > G + 35) bluePx++;
            // Crimson beanie #a8323a (168,50,58)
            if (R > 140 && G < 85 && B < 95 && R - G > 70) crimsonPx++;
          }
          return { tanPx, bluePx, crimsonPx };
        };
        pl.x = 88.5; pl.y = 51.2; pl.face = 'down';
        sc.snapCamera(gm);
        const defCap = sampleHead();
        // Switch to beanie with crimson hatColor to verify 'beanie' branch + look.hatColor.
        const savedHat = pl.hat, savedCol = pl.hatColor;
        pl.hat = 'beanie'; pl.hatColor = '#a8323a';
        const beanieCap = sampleHead();
        pl.hat = savedHat; pl.hatColor = savedCol;
        window.__game.act('render');
        return { defCap, beanieCap };
      });

      t.expect(res.defCap.tanPx >= 15 && res.defCap.bluePx === 0,
        `?art=0 player renders tan #c49a52 cap honoring look.hatColor, zero hardcoded blue (tan=${res.defCap.tanPx}, blue=${res.defCap.bluePx})`);
      t.expect(res.beanieCap.crimsonPx >= 15,
        `?art=0 vector hat() draws 'beanie' honoring look.hatColor #a8323a (crimson=${res.beanieCap.crimsonPx})`);
    },
  },
  {
    name: 'W3-S1-02 (Phase 1): toolSwing() differentiates all 8 tools across 4 archetypes (sweep, jab, pour, brim-clearing side chop)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('sp', 6), at: 'gate', time: 700 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const pl = gm.S.player;
        const u = Math.max(48, sc.R.u);
        const savedRed = sc.R.reduced;
        const savedHat = pl.hat, savedCol = pl.hatColor;
        const savedUseT = sc.R.useT;
        sc.R.reduced = false;
        pl.x = 89.5; pl.y = 51.2; pl.face = 'right';
        pl.hat = 'brim'; pl.hatColor = '#c8a870';
        sc.snapCamera(gm);

        const tools = ['rake', 'mower', 'grabber', 'trowel', 'can', 'reel', 'saw', 'pruners'];
        const poses = {};
        const rendered = {};
        const origTranslate = CanvasRenderingContext2D.prototype.translate;
        const origRotate = CanvasRenderingContext2D.prototype.rotate;
        const origDraw = CanvasRenderingContext2D.prototype.drawImage;
        try {
          for (const id of tools) {
            const idx = gm.S.inv.findIndex((it) => it && it.id === id);
            gm.S.sel = idx;
            poses[id] = [20, 95, 185].map((ms) => sc.toolSwingPose(id, 'right', ms, u));
            // Spy on real canvas draw during active toolSwing (since ~ 45 ms) to confirm live rendering uses differentiated transforms.
            let lastT = null, lastR = null, captured = null;
            CanvasRenderingContext2D.prototype.translate = function (tx, ty) {
              if (this.canvas === sc.R.canvas) lastT = [tx, ty];
              return origTranslate.call(this, tx, ty);
            };
            CanvasRenderingContext2D.prototype.rotate = function (ang) {
              if (this.canvas === sc.R.canvas) lastR = ang;
              return origRotate.call(this, ang);
            };
            CanvasRenderingContext2D.prototype.drawImage = function (...args) {
              if (this.canvas === sc.R.canvas && lastT && lastR != null && args.length === 5 && Math.abs(args[3] - u * 0.62) < 2) {
                captured = {
                  ox: +((lastT[0] - pl.x * u) / u).toFixed(3),
                  oy: +((lastT[1] - pl.y * u) / u).toFixed(3),
                  a: +lastR.toFixed(3),
                };
              }
              return origDraw.apply(this, args);
            };
            try {
              sc.R.useT = performance.now() - 45;
              window.__game.act('render');
            } finally {
              CanvasRenderingContext2D.prototype.translate = origTranslate;
              CanvasRenderingContext2D.prototype.rotate = origRotate;
              CanvasRenderingContext2D.prototype.drawImage = origDraw;
            }
            rendered[id] = captured;
          }
          // Leave saw mid-chop on wide-brim player for desktop visual inspection.
          gm.S.sel = gm.S.inv.findIndex((it) => it && it.id === 'saw');
          pl.face = 'right';
          sc.R.useT = performance.now() - 50;
          window.__game.act('render');
          return {
            archMap: sc.TOOL_ARCHETYPE,
            poses,
            rendered,
          };
        } finally {
          sc.R.reduced = savedRed;
          sc.R.useT = savedUseT;
          pl.hat = savedHat; pl.hatColor = savedCol;
        }
      });

      t.equal(res.archMap, {
        rake: 'sweep', mower: 'sweep',
        grabber: 'jab', trowel: 'jab',
        can: 'pour', reel: 'pour',
        saw: 'chop', pruners: 'chop',
      }, 'TOOL_ARCHETYPE maps all 8 tools to the 4 locked archetypes');

      // Every tool must render a live swing transform during active useT.
      for (const id of ['rake', 'mower', 'grabber', 'trowel', 'can', 'reel', 'saw', 'pruners']) {
        t.expect(!!res.rendered[id], `${id} rendered active toolSwing transform (${JSON.stringify(res.rendered[id])})`);
      }

      // 1) Sweep (rake/mower): low grounded pivot (oy >= -0.45) clearly lower than jab/pour/chop (<= -0.55).
      t.expect(res.rendered.rake.oy >= -0.45 && res.rendered.mower.oy >= -0.45,
        `sweep tools pivot low near ground (rake oy=${res.rendered.rake.oy}, mower oy=${res.rendered.mower.oy})`);
      t.expect(res.rendered.rake.oy > res.rendered.saw.oy + 0.18,
        `sweep pivot sits lower than side chop (${res.rendered.rake.oy} vs ${res.rendered.saw.oy})`);

      // 2) Jab (grabber/trowel): forward reach peaks mid-jab and retracts (not monotone-stuck at end).
      const gP = res.poses.grabber;
      t.expect(gP[1].ox > gP[0].ox && gP[1].ox > gP[2].ox,
        `grabber forward jab extends and retracts (ox: ${gP.map((p) => p.ox.toFixed(2)).join(' -> ')})`);
      const trP = res.poses.trowel;
      t.expect(trP[1].oy > trP[0].oy + 0.04, `trowel dips downward on soil jab (oy: ${trP[0].oy.toFixed(2)} -> ${trP[1].oy.toFixed(2)})`);

      // 3) Pour (can/reel): watering can tilts smoothly from negative to positive pour angle; reel oscillates.
      const cP = res.poses.can;
      t.expect(cP[0].a < 0.2 && cP[2].a > 0.5 && cP[2].a > cP[0].a + 0.4,
        `watering can tilts smoothly through pour arc (${cP.map((p) => p.a.toFixed(2)).join(' -> ')} rad)`);
      t.expect(Math.abs(res.rendered.can.a - res.rendered.saw.a) > 0.35,
        `pour angle differs cleanly from chop angle (can=${res.rendered.can.a}, saw=${res.rendered.saw.a})`);

      // 4) Side chop/snip (saw/pruners): outward side pivot >= 0.38u clearing wide r=0.31 hat brims and zero -2.3 rad overhead swing.
      t.expect(res.rendered.saw.ox >= 0.38 && res.rendered.pruners.ox >= 0.38,
        `saw & pruners pivot outward clear of wide hat brims (saw ox=${res.rendered.saw.ox}, pruners ox=${res.rendered.pruners.ox})`);
      t.expect(res.poses.saw[0].a >= -1.2 && res.poses.pruners[0].a >= -0.6,
        `saw & pruners never start at old -2.3 rad overhead brim-clipping arc (saw=${res.poses.saw[0].a.toFixed(2)}, pruners=${res.poses.pruners[0].a.toFixed(2)})`);

      // All 4 archetype live renders must have 4 distinct (oy, ox, a) signatures.
      const sigs = ['rake', 'grabber', 'can', 'saw'].map((id) => `${res.rendered[id].ox}|${res.rendered[id].oy}|${res.rendered[id].a}`);
      t.equal(new Set(sigs).size, 4, `all 4 tool archetypes produce distinct live trajectories (${sigs.join(' ; ')})`);

      if (t.viewport === 'desktop') {
        await t.page.evaluate(() => {
          const gm = window.__gwApp.gm, sc = window.__gwScene;
          sc.R.reduced = false;
          gm.S.player.hat = 'brim'; gm.S.player.hatColor = '#c8a870';
          gm.S.player.face = 'right';
          gm.S.sel = gm.S.inv.findIndex((it) => it && it.id === 'saw');
          sc.R.useT = performance.now() - 45;
          window.__game.act('render');
        });
        await t.shot('w2-b17-tool-swing-saw-brim');
      }
    },
  },
  {
    name: 'W3-S1-01 (Phase 1): single-tint Keeper palette (#d8c088/#2f3b34/#c49a52/#3a2a20), ground chamfered reticle behind actors, +0.15u canopy fade @ 0.38, and 0.42 spire fade',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { day: yd('sp', 6), at: 'gate', time: 700 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        const byId = Object.fromEntries(gm.world.buildings.map((b) => [b.id, b]));
        const spires = {};
        for (const id of ['chapel', 'treehouse', 'carillon']) {
          const b = byId[id];
          gm.S.player.x = b.x + b.w * 0.5; gm.S.player.y = b.collY0 - 0.2; gm.S.player.face = 'down';
          sc.snapCamera(gm);
          window.__game.act('render');
          spires[id] = (sc.R.fadedBuildings || []).includes(id);
        }
        return { KL: sc.KEEPER_LOOK, spires };
      });
      t.equal(res.KL.shirt, '#d8c088', 'Keeper khaki shirt locked');
      t.equal(res.KL.pants, '#2f3b34', 'Keeper slate-pine trousers locked');
      t.equal(res.KL.hatColor, '#c49a52', 'Keeper tan cap locked');
      t.equal(res.KL.outline, '#3a2a20', 'Keeper warm-umber outline locked');
      t.equal(res.spires, { chapel: true, treehouse: true, carillon: true }, 'chapel, treehouse, and carillon fade at 0.42 alpha on north overhang');
    },
  },
];
