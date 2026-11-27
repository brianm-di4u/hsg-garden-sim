// Wave 2 Batch W2-B13 regression tests: W2-P-N03
// Visual-noise & micro-contrast: Ozark cedar hl:cocoa kiosk with warm amber string lights & steam,
// readable 0.14u dog litter with warm light-stone contrast rim & shadow on gravel,
// jagged pale-yellow/chartreuse weed rosettes with dark contact shadow,
// fuller tall grass with sunlit tip highlights, and off-door buildingLabel anchors.
import { garden, yd } from './helpers.mjs';

export const tests = [
  {
    name: 'W2-P-N03: cedar hl:cocoa warm amber string lights, 0.14u rimmed dog litter on gravel, chartreuse weed rosettes, sunlit tall grass tips, and off-door building labels',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Sprite & micro-contrast unit checks on neutral/textured backing + live world scenes.
      await garden(t, { day: yd('sp', 12), at: 'board', time: 720 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const unit = await t.page.evaluate(() => {
        const sc = window.__gwScene;
        const GA = sc.garden;
        const PA = sc.painted;
        const u = Math.max(48, sc.R.u);

        const countInk = (cv) => {
          const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
          let n = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 220 && d[i] <= 32 && d[i + 1] <= 28 && d[i + 2] <= 24) n++;
          return n;
        };

        // A) hl:cocoa: cedar timber, standing-seam roof, rising steam, warm amber string lights across t=0,400,800,1200 (zero carnival red, zero rainbow strobing, dark fault bulbs).
        let cocoaInk = 0, carnivalRed = 0, rainbowBulbPx = 0, minAmberPx = 1e9, slateRoof = 0, steamPx = 0;
        for (const ts of [0, 400, 800, 1200]) {
          const cv = GA.pieceSprite('hl:cocoa', u, 1, 0, ts).c;
          cocoaInk += countInk(cv);
          const ctx = cv.getContext('2d');
          const W = cv.width, H = cv.height;
          const all = ctx.getImageData(0, 0, W, H).data;
          let amber = 0;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4;
            if (all[i + 3] < 160) continue;
            const r = all[i], g = all[i + 1], b = all[i + 2];
            if (y < H * 0.45 && r > 180 && g < 75 && b < 75) carnivalRed++;
            if (ts === 0 && y < H * 0.42 && r >= 60 && r <= 115 && g >= 70 && g <= 125 && b >= 72 && b <= 130 && Math.abs(r - b) < 25) slateRoof++;
            // Eave string-light band (y in 0.25..0.44 * H)
            if (y >= H * 0.26 && y <= H * 0.44) {
              if (r >= 225 && g >= 185 && b <= 215 && r > b + 25) amber++;
              // Reject cyan (#6ae0ff), neon green (#8aff8a), or magenta/pink (#ff8ae0 / #ff5a6a) rainbow strobe on cocoa eave
              if ((b > 210 && r < 140) || (g > 220 && r < 160) || (r > 220 && b > 195 && g < 165) || (r > 220 && g < 115 && b < 130)) rainbowBulbPx++;
            }
            // Steam wisps above mugs (center band, mid-height)
            if (ts === 0 && y >= H * 0.35 && y <= H * 0.56 && x >= W * 0.3 && x <= W * 0.7 && r > 220 && g > 215 && b > 200) steamPx++;
          }
          if (amber < minAmberPx) minAmberPx = amber;
        }
        const cocoaDark = GA.pieceSprite('hl:cocoa', u, 0, 1, 0).c;
        const dd = cocoaDark.getContext('2d').getImageData(0, Math.floor(cocoaDark.height * 0.26), cocoaDark.width, Math.floor(cocoaDark.height * 0.18)).data;
        let darkBulbs = 0;
        for (let i = 0; i < dd.length; i += 4) if (dd[i + 3] >= 200 && Math.abs(dd[i] - 61) <= 8 && Math.abs(dd[i + 1] - 58) <= 8 && Math.abs(dd[i + 2] - 54) <= 8) darkBulbs++;

        // B) Dog litter: readable 0.14u silhouette with warm light-stone contrast rim + dark contact shadow on gravel.
        const dogCv = document.createElement('canvas'); dogCv.width = u; dogCv.height = u;
        const dg = dogCv.getContext('2d');
        GA.drawLitter(dg, 0, 0, 'dog', u);
        const dogInk = countInk(dogCv);
        const dpx = dg.getImageData(0, 0, u, u).data;
        let minX = u, maxX = -1, minY = u, maxY = -1, rimPx = 0, corePx = 0, shadowPx = 0;
        for (let y = 0; y < u; y++) for (let x = 0; x < u; x++) {
          const i = (y * u + x) * 4;
          const r = dpx[i], g = dpx[i + 1], b = dpx[i + 2], a = dpx[i + 3];
          if (a >= 180) {
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
            if (r >= 220 && g >= 210 && b >= 185) rimPx++;
            if (r >= 70 && r <= 135 && g >= 42 && g <= 95 && b >= 20 && b <= 60) corePx++;
          } else if (a >= 45 && a < 160 && r <= 40 && g <= 35 && b <= 25) {
            shadowPx++;
          }
        }
        const dogW = maxX >= minX ? (maxX - minX + 1) / u : 0;
        const dogH = maxY >= minY ? (maxY - minY + 1) / u : 0;

        // C) Weeds: distinct jagged chartreuse/pale-yellow rosettes with soft dark contact shadow even at v=1.
        const weedCv = document.createElement('canvas'); weedCv.width = u; weedCv.height = u;
        const wg = weedCv.getContext('2d');
        GA.drawWeeds(wg, 0, 0, 1, u);
        const weedInk = countInk(weedCv);
        const wpx = wg.getImageData(0, 0, u, u).data;
        let chartreusePx = 0, paleYellowPx = 0, weedShadowPx = 0;
        for (let i = 0; i < wpx.length; i += 4) {
          const r = wpx[i], g = wpx[i + 1], b = wpx[i + 2], a = wpx[i + 3];
          if (a >= 180) {
            if (g >= 180 && r >= 145 && b <= 110) chartreusePx++;
            if (r >= 215 && g >= 210 && b <= 145) paleYellowPx++;
          } else if (a >= 45 && a < 160 && r <= 40 && g <= 35 && b <= 25) {
            weedShadowPx++;
          }
        }

        // D) Tall grass: fuller sunlit tip highlights brighter than base lawn + shaded lower blades.
        const lawnBg = '#62a84a'; // lum ~140
        const grassCv = document.createElement('canvas'); grassCv.width = u; grassCv.height = u;
        const gg = grassCv.getContext('2d');
        gg.fillStyle = lawnBg; gg.fillRect(0, 0, u, u);
        GA.drawTallGrass(gg, 0, 0, 2, u, lawnBg);
        const grassInk = countInk(grassCv);
        const gpx = gg.getImageData(0, 0, u, u).data;
        const baseLum = 0x62 * 0.3 + 0xa8 * 0.59 + 0x4a * 0.11;
        let sunlitTipPx = 0, shadedBladePx = 0;
        for (let i = 0; i < gpx.length; i += 4) {
          const lum = gpx[i] * 0.3 + gpx[i + 1] * 0.59 + gpx[i + 2] * 0.11;
          if (lum > baseLum + 35) sunlitTipPx++;
          else if (lum < baseLum - 22) shadedBladePx++;
        }

        // E) Building label anchors (verifying W2-B08 SIGN_ANCHOR keeps all 5 labeled facades off doors/glass).
        const anchors = PA.SIGN_ANCHOR;
        return {
          cocoa: { cocoaInk, carnivalRed, rainbowBulbPx, minAmberPx, slateRoof, steamPx, darkBulbs },
          dog: { dogInk, dogW: +dogW.toFixed(3), dogH: +dogH.toFixed(3), rimPx, corePx, shadowPx },
          weeds: { weedInk, chartreusePx, paleYellowPx, weedShadowPx },
          grass: { grassInk, sunlitTipPx, shadedBladePx },
          anchors,
        };
      });

      // Assert hl:cocoa
      t.equal(unit.cocoa.cocoaInk, 0, 'hl:cocoa uses zero #1a1612 black ink');
      t.equal(unit.cocoa.carnivalRed, 0, 'hl:cocoa has zero red carnival stripes (CD-WF2-01)');
      t.expect(unit.cocoa.slateRoof >= 25, `hl:cocoa renders standing-seam roof (${unit.cocoa.slateRoof} px)`);
      t.expect(unit.cocoa.steamPx >= 8, `hl:cocoa renders rising steam above mugs (${unit.cocoa.steamPx} px)`);
      t.expect(unit.cocoa.minAmberPx >= 20, `hl:cocoa glows warm amber string lights at all t (${unit.cocoa.minAmberPx} px min)`);
      t.equal(unit.cocoa.rainbowBulbPx, 0, `hl:cocoa eave string lights stay warm amber without rainbow strobing (${unit.cocoa.rainbowBulbPx} px)`);
      t.expect(unit.cocoa.darkBulbs >= 4, `hl:cocoa dark fault state visibly dims dead bulbs (${unit.cocoa.darkBulbs} px)`);

      // Assert dog litter
      t.equal(unit.dog.dogInk, 0, 'dog litter uses zero #1a1612 black ink');
      t.expect(unit.dog.dogW >= 0.28 && unit.dog.dogH >= 0.19, `dog litter reaches >=0.14u radius silhouette (${unit.dog.dogW}u x ${unit.dog.dogH}u)`);
      t.expect(unit.dog.rimPx >= 25, `dog litter includes warm light-stone contrast rim (${unit.dog.rimPx} px)`);
      t.expect(unit.dog.corePx >= 25, `dog litter renders shaded brown core (${unit.dog.corePx} px)`);
      t.expect(unit.dog.shadowPx >= 15, `dog litter grounds on gravel with soft contact shadow (${unit.dog.shadowPx} px)`);

      // Assert weeds
      t.equal(unit.weeds.weedInk, 0, 'weeds use zero #1a1612 black ink');
      t.expect(unit.weeds.chartreusePx >= 45, `stage-1 weeds render distinct chartreuse rosette silhouettes (${unit.weeds.chartreusePx} px)`);
      t.expect(unit.weeds.paleYellowPx >= 10, `stage-1 weeds carry pale-yellow sunlit inner highlights & buds (${unit.weeds.paleYellowPx} px)`);
      t.expect(unit.weeds.weedShadowPx >= 20, `stage-1 weeds render soft dark contact shadows (${unit.weeds.weedShadowPx} px)`);

      // Assert tall grass
      t.equal(unit.grass.grassInk, 0, 'tall grass uses zero #1a1612 black ink');
      t.expect(unit.grass.sunlitTipPx >= 40, `tall grass draws fuller sunlit tip highlights brighter than mown lawn (${unit.grass.sunlitTipPx} px)`);
      t.expect(unit.grass.shadedBladePx >= 40, `tall grass pairs sunlit tips with shaded lower blades (${unit.grass.shadedBladePx} px)`);

      // Assert buildingLabel anchors off doors/glass
      t.equal(unit.anchors.welcome.bg, null, 'WELCOME CENTER letters directly onto painted blank signboard');
      t.equal(unit.anchors.cafe.bg, null, 'CHIPMUNK CAFE letters directly onto painted blank signboard');
      t.equal(unit.anchors.storage.bg, null, 'LIGHTS STORAGE letters directly onto painted blank signboard');
      t.expect(unit.anchors.greenhouse.fy <= 0.4, `GREENHOUSE plaque anchors on upper eave clear of glass door (fy=${unit.anchors.greenhouse.fy})`);
      t.expect(unit.anchors.barn.fy <= 0.5, `MAINTENANCE plaque anchors on upper eave clear of bay doors (fy=${unit.anchors.barn.fy})`);

      // 2) Live world contrast checks on Maintenance Yard gravel (dog litter) and Great Lawn / Promenade bed (weeds + tall grass).
      const live = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const sampleTile = (tx, ty) => {
          const c = sc.R.canvas, ctx = c.getContext('2d'), u = sc.R.u;
          const x0 = Math.max(0, Math.round((tx - sc.R.cam.x) * u));
          const y0 = Math.max(0, Math.round((ty - sc.R.cam.y) * u));
          const w = Math.min(c.width - x0, u), h = Math.min(c.height - y0, u);
          const d = ctx.getImageData(x0, y0, w, h).data;
          let minL = 255, maxL = 0, brightRim = 0, chartreuse = 0, brightTips = 0;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            const lum = r * 0.3 + g * 0.59 + b * 0.11;
            if (lum < minL) minL = lum;
            if (lum > maxL) maxL = lum;
            if (r >= 218 && g >= 208 && b >= 184) brightRim++;
            if (g >= 185 && r >= 150 && b <= 120) chartreuse++;
            if (lum >= 180 && g > b + 25) brightTips++;
          }
          return { minL, maxL, spread: maxL - minL, brightRim, chartreuse, brightTips };
        };

        // Place dog litter on Maintenance Yard gravel (105,67) and compare against bare gravel (105,68).
        delete gm.S.litter['105,67']; delete gm.S.litter['105,68'];
        gm.S.player.x = 108.5; gm.S.player.y = 68.5;
        sc.snapCamera(gm);
        window.__game.act('render');
        const bareGravel = sampleTile(105, 67);
        gm.S.litter['105,67'] = 'dog';
        gm.S.litter['106,68'] = 'dog';
        window.__game.act('render');
        const dogOnGravel = sampleTile(105, 67);

        // Place weeds on pine-straw bed (62,51) and tall grass on Great Lawn (62,46).
        gm.S.player.x = 64.5; gm.S.player.y = 48.5;
        delete gm.S.weeds['62,51']; delete gm.S.beds['62,51']; delete gm.S.grass['62,46'];
        sc.snapCamera(gm);
        window.__game.act('render');
        const bareBed = sampleTile(62, 51);
        const bareLawn = sampleTile(62, 46);

        gm.S.weeds['62,51'] = 1; gm.S.weeds['63,51'] = 2;
        gm.S.grass['62,46'] = 2; gm.S.grass['63,46'] = 3;
        gm.S.litter['62,49'] = 'dog';
        window.__game.act('render');
        const weedOnBed = sampleTile(62, 51);
        const tallOnLawn = sampleTile(62, 46);
        return { bareGravel, dogOnGravel, bareBed, weedOnBed, bareLawn, tallOnLawn };
      });

      t.expect(live.dogOnGravel.brightRim >= live.bareGravel.brightRim + 15 && live.dogOnGravel.spread >= 90,
        `dog litter visibly pops off Maintenance Yard gravel (rim ${live.bareGravel.brightRim}->${live.dogOnGravel.brightRim}, spread ${live.dogOnGravel.spread.toFixed(0)})`);
      t.expect(live.weedOnBed.chartreuse >= live.bareBed.chartreuse + 30,
        `stage-1 weeds visibly pop off pine-straw bed (${live.bareBed.chartreuse}->${live.weedOnBed.chartreuse} chartreuse px)`);
      t.expect(live.tallOnLawn.brightTips >= live.bareLawn.brightTips + 25,
        `tall grass sunlit tips visibly stand out on Great Lawn (${live.bareLawn.brightTips}->${live.tallOnLawn.brightTips} sunlit tip px)`);

      if (t.viewport === 'desktop') await t.shot('w2-b13-upkeep-lawn-bed');

      // Capture Maintenance Yard gravel with dog litter & off-door building labels.
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        gm.S.player.x = 108.5; gm.S.player.y = 68.5;
        sc.snapCamera(gm);
        window.__game.act('render');
      });
      if (t.viewport === 'desktop') await t.shot('w2-b13-yard-gravel-dog');

      // 3) Evening Holiday Lights screenshot showing cedar hl:cocoa kiosk with warm amber string lights & steam.
      await garden(t, { day: yd('fa', 27), at: 'lawnEast', time: 1120 });
      await t.waitForStable();
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const cm = gm.world.markers.find((m) => m.item === 'hl:cocoa');
        if (cm) {
          gm.S.disp[cm.id] = { st: 'ok' };
          gm.S.player.x = cm.x + 0.5; gm.S.player.y = cm.y + 2.1; gm.S.player.face = 'up';
          sc.snapCamera(gm);
          window.__game.act('render');
        }
      });
      if (t.viewport === 'desktop') await t.shot('w2-b13-cocoa-kiosk');
    },
  },
];
