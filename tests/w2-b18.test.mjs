// Wave 2 Batch W2-B18 regression tests: W3-S1-03 (+ overlapping W4-S1-02) and W3-S1-04.
import { garden, yd } from './helpers.mjs';

export const tests = [
  {
    name: 'W3-S1-03 (+ W4-S1-02): calibrated animated painted peafowl (walk/peck/fan/shy-hop/painted roost), proportional George tags, 4-legged grounded dogs, and sinusoidal koi',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('sp', 8), at: 'welcomeFront', time: 720 });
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
        const savedRed = sc.R.reduced;
        const savedVis = gm.S.visitors;
        const savedPf = gm.S.peafowl.map((b) => ({ ...b }));
        const savedInBeds = { ...(gm.S.peafowlInBeds || {}) };

        try {
          sc.R.reduced = false;
          // 1) Calibrated 1H=1.50u scale in painted.js and ?art=0 garden.js fallback.
          const animalW = { ...PA.ANIMAL_W };
          const gWalk = GA.peafowlSprite({ sex: 'm', mode: 'walk', face: 'right' }, u, 0);
          const gFan = GA.peafowlSprite({ sex: 'm', mode: 'fan', face: 'right' }, u, 0);
          const gHen = GA.peafowlSprite({ sex: 'f', mode: 'walk', face: 'right' }, u, 0);

          // 2) Pure peafowlPose choreography across walk, peck, fan (crouch -> bloom -> shimmer), shy peahen hop, roost, and R.reduced.
          const baseT = 50000;
          const mBird = { id: '__chk_m', sex: 'm', x: 88, y: 49, face: 'right', mode: 'walk', shy: false };
          const w0 = sc.peafowlPose(mBird, baseT, false);
          mBird.x = 88.22;
          const w1 = sc.peafowlPose(mBird, baseT + 90, false);
          mBird.x = 88.44;
          const w2 = sc.peafowlPose(mBird, baseT + 180, false);
          const wRed = sc.peafowlPose(mBird, baseT + 180, true);

          // Peck: 140ms easeInQuad +22 deg dip -> twin tap -> recovery
          mBird.mode = 'peck';
          sc.peafowlPose(mBird, baseT + 300, false);
          const pkDip = sc.peafowlPose(mBird, baseT + 435, false);
          const pkTap = sc.peafowlPose(mBird, baseT + 500, false);
          const pkRec = sc.peafowlPose(mBird, baseT + 890, false);
          const pkRed = sc.peafowlPose(mBird, baseT + 435, true);

          // Fan: 180ms crouch -> 260ms easeOutBack bloom -> 6Hz shimmer
          mBird.mode = 'fan';
          sc.peafowlPose(mBird, baseT + 1000, false);
          const fanCrouch = sc.peafowlPose(mBird, baseT + 1140, false);
          const fanBloom = sc.peafowlPose(mBird, baseT + 1320, false);
          const fanShimA = sc.peafowlPose(mBird, baseT + 1600, false);
          const fanShimB = sc.peafowlPose(mBird, baseT + 1683, false);
          const fanRed = sc.peafowlPose(mBird, baseT + 1600, true);

          // Shy peahen recoil hop (~0.16u arc over 220ms)
          const fBird = { id: '__chk_f', sex: 'f', x: 89, y: 49, face: 'left', mode: 'walk', shy: false };
          sc.peafowlPose(fBird, baseT, false);
          fBird.shy = true;
          sc.peafowlPose(fBird, baseT + 20, false);
          const shyPeak = sc.peafowlPose(fBird, baseT + 130, false);
          const shyRed = sc.peafowlPose(fBird, baseT + 130, true);

          // Roost: tucked 1.06/0.86 + 4.2s sleep breath (static in R.reduced)
          mBird.mode = 'roost';
          const rstA = sc.peafowlPose(mBird, baseT + 2000, false);
          const rstB = sc.peafowlPose(mBird, baseT + 4100, false);
          const rstRed = sc.peafowlPose(mBird, baseT + 2000, true);

          // 3) Live render test: painted roost uses PA.animalSprite (zero vector fallback, zero GA.peafowlSprite pop),
          //    and live active painted peafowl emit non-zero canvas rotate/scale transforms while George tag/alert sit at b.y-1.15 / b.y-1.05.
          const george = gm.S.peafowl.find((b) => b.id === 'george');
          const hen = gm.S.peafowl.find((b) => b.id === 'hen1');
          gm.S.player.x = 89.2; gm.S.player.y = 50.6; gm.S.player.face = 'up';
          george.x = 89.5; george.y = 49.4; george.mode = 'walk'; george.face = 'right';
          hen.x = 91.0; hen.y = 49.5; hen.mode = 'roost'; hen.rx = 91; hen.ry = 50; hen.face = 'left';
          gm.S.peafowlInBeds = { george: true };
          sc.R.fallback.clear();
          sc.snapCamera(gm);

          // Spy on fillText('George', ...) and fillRect/rotate calls during render.
          const origFillText = CanvasRenderingContext2D.prototype.fillText;
          const origRotate = CanvasRenderingContext2D.prototype.rotate;
          let georgeTagY = null;
          let nonZeroRotates = 0;
          CanvasRenderingContext2D.prototype.fillText = function (txt, x, y, ...rest) {
            if (this.canvas === sc.R.canvas && txt === 'George') georgeTagY = y;
            return origFillText.call(this, txt, x, y, ...rest);
          };
          CanvasRenderingContext2D.prototype.rotate = function (ang) {
            if (this.canvas === sc.R.canvas && Math.abs(ang) > 0.002) nonZeroRotates++;
            return origRotate.call(this, ang);
          };
          let roostLast = null, georgeLast = null, fallbackAfterRoost = [];
          try {
            window.__game.act('render');
            roostLast = sc.R.peafowlLast.hen1;
            georgeLast = sc.R.peafowlLast.george;
            fallbackAfterRoost = [...sc.R.fallback];
          } finally {
            CanvasRenderingContext2D.prototype.fillText = origFillText;
            CanvasRenderingContext2D.prototype.rotate = origRotate;
          }
          // Tag baseline is y + h/2 + u*0.01 where y = (b.y - 1.15)*u and h = u*0.38 -> center = (b.y - 0.96)*u.
          const tagYTile = georgeTagY != null ? +((georgeTagY / sc.R.u) - george.y).toFixed(2) : null;

          // 4) 4-legged visitor dogs: separate walking trot from grounded idle tail-wag (0 bob when !moving),
          //    4 paws, arched quadraticCurveTo leash, warm-umber edge (zero #1a1612 black ink).
          const dWalkA = sc.dogPose({ id: 2, moving: true }, 1000, false);
          const dWalkB = sc.dogPose({ id: 2, moving: true }, 1130, false);
          const dIdleA = sc.dogPose({ id: 2, moving: false }, 1000, false);
          const dIdleB = sc.dogPose({ id: 2, moving: false }, 1100, false);
          const dRed = sc.dogPose({ id: 2, moving: true }, 1000, true);

          // Render a live visitor with a dog and spy on quadraticCurveTo (arched leash + tail) & paw strokes, plus verify 0 #1a1612 black ink.
          gm.S.visitors = [
            { id: 2, x: 87.5, y: 50.2, face: 'right', moving: true, dog: true, emoteT: 0, emote: '' },
            { id: 3, x: 88.2, y: 51.0, face: 'left', moving: false, dog: true, emoteT: 0, emote: '' },
          ];
          const origQuad = CanvasRenderingContext2D.prototype.quadraticCurveTo;
          const origEll = CanvasRenderingContext2D.prototype.ellipse;
          let quadCalls = 0, ellCalls = 0;
          CanvasRenderingContext2D.prototype.quadraticCurveTo = function (...a) {
            if (this.canvas === sc.R.canvas) quadCalls++;
            return origQuad.apply(this, a);
          };
          CanvasRenderingContext2D.prototype.ellipse = function (...a) {
            if (this.canvas === sc.R.canvas) ellCalls++;
            return origEll.apply(this, a);
          };
          try {
            window.__game.act('render');
          } finally {
            CanvasRenderingContext2D.prototype.quadraticCurveTo = origQuad;
            CanvasRenderingContext2D.prototype.ellipse = origEll;
          }
          // Sample dog #1 region (at v.x - 0.56 = 86.94, v.y + 0.04 = 50.24) for coat pixels and 0 #1a1612 black ink.
          const ctx = sc.R.canvas.getContext('2d');
          const sx = Math.round((86.94 - sc.R.cam.x) * sc.R.u - sc.R.u * 0.35);
          const sy = Math.round((50.24 - sc.R.cam.y) * sc.R.u - sc.R.u * 0.45);
          const dPx = ctx.getImageData(Math.max(0, sx), Math.max(0, sy), Math.round(sc.R.u * 0.7), Math.round(sc.R.u * 0.5)).data;
          let dogInk = 0;
          for (let i = 0; i < dPx.length; i += 4) {
            if (dPx[i + 3] >= 220 && dPx[i] <= 30 && dPx[i + 1] <= 26 && dPx[i + 2] <= 22) dogInk++;
          }

          // 5) Sinusoidal 2-segment koi tail in Pine Wind pond (static under R.reduced).
          gm.S.player.x = 66.5; gm.S.player.y = 64.5;
          sc.snapCamera(gm);
          let koiQuads = 0;
          CanvasRenderingContext2D.prototype.quadraticCurveTo = function (...a) {
            if (this.canvas === sc.R.canvas) koiQuads++;
            return origQuad.apply(this, a);
          };
          try {
            window.__game.act('render');
          } finally {
            CanvasRenderingContext2D.prototype.quadraticCurveTo = origQuad;
          }

          return {
            animalW,
            gWalkU: +(gWalk.c.width / u).toFixed(2),
            gFanU: +(gFan.c.width / u).toFixed(2),
            gHenU: +(gHen.c.width / u).toFixed(2),
            w0, w1, w2, wRed,
            pkDip, pkTap, pkRec, pkRed,
            fanCrouch, fanBloom, fanShimA, fanShimB, fanRed,
            shyPeak, shyRed,
            rstA, rstB, rstRed,
            roostLast, georgeLast, fallbackAfterRoost, tagYTile, nonZeroRotates,
            dWalkA, dWalkB, dIdleA, dIdleB, dRed,
            quadCalls, ellCalls, dogInk, koiQuads,
          };
        } finally {
          sc.R.reduced = savedRed;
          gm.S.visitors = savedVis;
          gm.S.peafowl = savedPf;
          gm.S.peafowlInBeds = savedInBeds;
        }
      });

      // 1) Scale calibration
      t.equal(res.animalW, { peacock: 1, 'peacock-fan': 1.45, peahen: 0.78 }, 'ANIMAL_W calibrated to 1H=1.50u');
      t.expect(Math.abs(res.gWalkU - 1.0) <= 0.03 && Math.abs(res.gFanU - 1.45) <= 0.03 && Math.abs(res.gHenU - 0.78) <= 0.03,
        `?art=0 peafowl fallback matches calibrated scale (${res.gWalkU}/${res.gFanU}/${res.gHenU})`);

      // 2) Peafowl animation choreography (walk / peck / fan / shy hop / roost / reduced-motion)
      t.expect(Math.max(res.w0.dy, res.w1.dy, res.w2.dy) > 0.01 && Math.abs(res.w1.rot - res.w0.rot) > 0.005,
        `painted peacock walk animates strut bob and pitch rock (${JSON.stringify([res.w0, res.w1])})`);
      t.equal(res.wRed, { dy: 0, rot: 0, sx: 1, sy: 1, useFan: false }, 'walk pose collapses to neutral under R.reduced');
      t.expect(res.pkDip.rot > 0.3 && Math.abs(res.pkTap.rot - res.pkDip.rot) > 0.005 && Math.abs(res.pkRec.rot) < 0.05,
        `peck dips ~+22 deg, twin-taps, and recovers (${res.pkDip.rot.toFixed(3)} -> ${res.pkTap.rot.toFixed(3)} -> ${res.pkRec.rot.toFixed(3)})`);
      t.equal(res.pkRed.rot, 0, 'peck pitch collapses to 0 under R.reduced');
      t.expect(res.fanCrouch.useFan === false && res.fanCrouch.sx > 1.04 && res.fanCrouch.sy < 0.94,
        `fan anticipates with 180ms crouch before swapping sprite (${JSON.stringify(res.fanCrouch)})`);
      t.expect(res.fanBloom.useFan === true && res.fanBloom.sx > 0.85,
        `fan blooms via easeOutBack into animal-peacock-fan (${JSON.stringify(res.fanBloom)})`);
      t.expect(res.fanShimA.useFan && res.fanShimB.useFan && Math.abs(res.fanShimA.rot - res.fanShimB.rot) > 0.01,
        `full fan shimmers smoothly at ~6 Hz (${res.fanShimA.rot.toFixed(3)} vs ${res.fanShimB.rot.toFixed(3)})`);
      t.equal(res.fanRed, { dy: 0, rot: 0, sx: 1, sy: 1, useFan: true }, 'fan pose holds static animal-peacock-fan under R.reduced');
      t.expect(res.shyPeak.dy >= 0.14 && res.shyRed.dy === 0,
        `shy peahen executes ~0.16u recoil hop (peak=${res.shyPeak.dy.toFixed(3)}, reduced=${res.shyRed.dy})`);
      t.expect(res.rstA.sx > 1.03 && res.rstA.sy < 0.89 && Math.abs(res.rstA.sx - res.rstB.sx) > 0.01 && res.rstRed.sx === 1.06 && res.rstRed.sy === 0.86,
        `roost tucks at 1.06/0.86 with 4.2s sleep breath (A=${res.rstA.sx.toFixed(3)}, B=${res.rstB.sx.toFixed(3)})`);

      // 3) Live painted roosting + George tag anchor
      t.equal(res.roostLast?.painted, true, 'roosting peafowl renders painted PA.animalSprite (zero cartoon vector roost pop)');
      t.equal(res.georgeLast?.painted, true, 'active George renders painted PA.animalSprite');
      t.equal(res.fallbackAfterRoost.includes('animal-peahen'), false, 'roosting peahen emits zero vectorFallback telemetry');
      t.expect(res.nonZeroRotates >= 1, `active painted peafowl apply live canvas rotation transforms (${res.nonZeroRotates})`);
      t.expect(res.tagYTile != null && res.tagYTile > -1.1 && res.tagYTile < -0.85,
        `George name tag sits proportionally at lowered b.y - 1.15 anchor (center offset=${res.tagYTile}u)`);

      // 4) 4-legged grounded dogs
      t.equal(res.dWalkA.paws, 4, 'visitor dog renders 4 distinct paws');
      t.expect(res.dWalkA.bob > 0 || res.dWalkB.bob > 0, 'moving dog trots with bob');
      t.expect(Math.abs(res.dWalkA.stride - res.dWalkB.stride) > 0.2, 'moving dog alternates striding legs');
      t.equal(res.dIdleA.bob, 0, 'idle dog stays grounded with 0 bob when !v.moving');
      t.equal(res.dIdleA.stride, 0, 'idle dog plants all 4 paws with 0 stride when !v.moving');
      t.expect(Math.abs(res.dIdleA.wag - res.dIdleB.wag) > 0.2, `idle dog wags tail smoothly (~5 Hz: ${res.dIdleA.wag.toFixed(2)} vs ${res.dIdleB.wag.toFixed(2)})`);
      t.equal(res.dRed.bob, 0, 'dog bob is 0 under R.reduced');
      t.equal(res.dRed.wag, 0, 'dog tail wag is 0 under R.reduced');
      t.expect(res.quadCalls >= 4, `leashed dogs draw arched quadraticCurveTo slack leash and curved wagging tail (${res.quadCalls} curves)`);
      t.equal(res.dogInk, 0, 'leashed dog uses warm-umber edge with zero #1a1612 black ink');

      // 5) Sinusoidal 2-segment koi tail
      t.expect(res.koiQuads >= 2, `Pine Wind koi draw 2-segment sinusoidal tail fins (${res.koiQuads} curves)`);

      // Capture visual inspection shot on desktop: George fanning, roosting peahen, and 2 leashed 4-legged dogs.
      if (t.viewport === 'desktop') {
        await t.page.evaluate(() => {
          const gm = window.__gwApp.gm, sc = window.__gwScene;
          gm.S.player.x = 89.2; gm.S.player.y = 51.0; gm.S.player.face = 'up';
          const george = gm.S.peafowl.find((b) => b.id === 'george');
          const hen = gm.S.peafowl.find((b) => b.id === 'hen1');
          george.x = 89.6; george.y = 49.6; george.mode = 'fan'; george.face = 'right';
          hen.x = 91.2; hen.y = 49.7; hen.mode = 'walk'; hen.face = 'left';
          gm.S.visitors = [
            { id: 0, x: 87.6, y: 50.0, face: 'right', moving: true, dog: true, emoteT: 0, emote: '' },
            { id: 1, x: 90.8, y: 50.5, face: 'left', moving: false, dog: true, emoteT: 0, emote: '' },
          ];
          sc.snapCamera(gm);
          window.__game.act('render');
        });
        await t.shot('w2-b18-peafowl-and-dogs');
      }
    },
  },
];
