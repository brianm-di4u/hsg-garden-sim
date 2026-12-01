// Wave 2 Batch W2-B07 regression tests: W3-S2-02
// Surface-material unity: zero #1a1612 outlines in garden/flora/falls, upper-left gouache shading,
// Ozark cedar hl:cocoa kiosk, layered foaming waterfalls, plank-varied Canopy Boardwalk & arched stone bridges,
// subtle sunShadow-modulated sh contact shadows on shrubs & displays, and footprint-matched elliptical/rounded AO footing.
import { garden, yd } from './helpers.mjs';

export const tests = [
  {
    name: 'W3-S2-02: gouache flora (zero #1a1612), cedar hl:cocoa, foaming waterfalls, bridges/boardwalk, shrub/display shadows, and elliptical Pavilion AO on snow',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Spring flora & sprite-level gouache material checks (zero #1a1612 ink, upper-left lighting, cedar hl:cocoa, foaming falls).
      await garden(t, { day: yd('sp', 15), at: 'gate', time: 700 });
      await t.waitForStable();
      const matRes = await t.page.evaluate(() => {
        const sc = window.__gwScene;
        const GA = sc.garden;
        const A = sc.art;
        const F = sc.SURFACE_SHADER.flora;
        const u = Math.max(48, sc.R.u);

        const countInk = (canvas) => {
          const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
          let ink = 0;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] >= 220 && d[i] <= 32 && d[i + 1] <= 28 && d[i + 2] <= 24) ink++;
          }
          return ink;
        };

        const quadrantLum = (canvas, y0f = 0.08, y1f = 0.85) => {
          const ctx = canvas.getContext('2d');
          const W = canvas.width, H = canvas.height;
          const d = ctx.getImageData(0, 0, W, H).data;
          const y0 = Math.floor(H * y0f), y1 = Math.floor(H * y1f), ym = Math.floor((y0 + y1) / 2), xm = Math.floor(W / 2);
          let tlSum = 0, tlN = 0, brSum = 0, brN = 0;
          for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
            const idx = (y * W + x) * 4;
            if (d[idx + 3] < 180) continue;
            const lum = d[idx] * 0.3 + d[idx + 1] * 0.59 + d[idx + 2] * 0.11;
            if (x < xm && y < ym) { tlSum += lum; tlN++; }
            else if (x >= xm && y >= ym) { brSum += lum; brN++; }
          }
          return { tl: tlN ? tlSum / tlN : 0, br: brN ? brSum / brN : 0 };
        };

        const azalea = GA.plantSprite({ t: 'plant', k: 'azalea', c: 0, hp: 100 }, { leaf: '#3f6e34', bloom: null, bare: false, sick: false, shaggy: false }, u, 10, 10).c;
        const cloud = GA.plantSprite({ t: 'plant', k: 'azalea', c: 1, hp: 100, cloud: true }, { leaf: '#3f6e34', bloom: null, bare: false, sick: false, shaggy: false }, u, 11, 10).c;
        const conifer = GA.plantSprite({ t: 'plant', k: 'conifer', c: 0, hp: 100 }, { leaf: '#2a5a48', bloom: null, bare: false, sick: false, shaggy: false }, u, 12, 10).c;
        const bonsai = GA.plantSprite({ t: 'plant', k: 'bonsai', c: 0, hp: 100 }, { leaf: '#3a5a2a', bloom: null, bare: false, sick: false, shaggy: false }, u, 13, 10).c;
        const fern = GA.plantSprite({ t: 'plant', k: 'fern', c: 0, hp: 100 }, { leaf: '#4a8a3a', bloom: null, bare: false, sick: false, shaggy: false }, u, 14, 10).c;
        const tulip = GA.bedSprite({ stage: 'bloom', col: '#e03444', tulip: true }, u, 10, 10).c;
        const mums = GA.pieceSprite('fd:mums', u, 0, 0, 0).c;
        const pumpkins = GA.pieceSprite('fd:pumpkins', u, 0, 0, 0).c;
        const cocoa = GA.pieceSprite('hl:cocoa', u, 1, 0, 0).c;
        const rose = GA.pieceSprite('hl:rose', u, 1, 0, 0).c;
        const peafowl = GA.peafowlSprite({ id: 'george', sex: 'm', mode: 'walk', face: 'right' }, u, 0).c;
        const vecTree = A.treeSprite('oak', { sea: 'sp', oak: '#5a8a3a', pine: '#2f5a32' }, u, { leaf: '#5a8a3a' });
        const falls = A.objSprite({ t: 'falls' }, { sea: 'sp' }, u);

        // Inspect hl:cocoa roof band for zero red carnival stripes (r > 180 && g < 75 && b < 75).
        const cd = cocoa.getContext('2d').getImageData(0, 0, cocoa.width, Math.floor(cocoa.height * 0.45)).data;
        let carnivalRed = 0, slateRoof = 0;
        for (let i = 0; i < cd.length; i += 4) {
          if (cd[i + 3] < 160) continue;
          const r = cd[i], g = cd[i + 1], b = cd[i + 2];
          if (r > 180 && g < 75 && b < 75) carnivalRed++;
          if (r >= 60 && r <= 115 && g >= 70 && g <= 125 && b >= 72 && b <= 130 && Math.abs(r - b) < 25) slateRoof++;
        }

        // Inspect waterfall for layered foaming ribbons + mossy sandstone ledges.
        const fd = falls.getContext('2d').getImageData(0, 0, falls.width, falls.height).data;
        let mossPx = 0, foamPx = 0, waterPx = 0;
        for (let i = 0; i < fd.length; i += 4) {
          if (fd[i + 3] < 160) continue;
          const r = fd[i], g = fd[i + 1], b = fd[i + 2];
          if (g > r + 10 && g > b + 12 && r < 140) mossPx++;
          if (r > 232 && g > 240 && b > 245) foamPx++;
          if (b > r + 25 && b > 140 && g > 130) waterPx++;
        }

        return {
          floraCfg: F,
          ink: {
            azalea: countInk(azalea), cloud: countInk(cloud), conifer: countInk(conifer), bonsai: countInk(bonsai),
            fern: countInk(fern), tulip: countInk(tulip), mums: countInk(mums), pumpkins: countInk(pumpkins),
            cocoa: countInk(cocoa), rose: countInk(rose), peafowl: countInk(peafowl), vecTree: countInk(vecTree), falls: countInk(falls),
          },
          light: {
            azalea: quadrantLum(azalea, 0.2, 0.9),
            conifer: quadrantLum(conifer, 0.1, 0.85),
            bonsai: quadrantLum(bonsai, 0.2, 0.65),
            vecTree: quadrantLum(vecTree, 0.15, 0.72),
          },
          carnivalRed,
          slateRoof,
          falls: { mossPx, foamPx, waterPx },
        };
      });

      t.equal(matRes.floraCfg.contour, '#423124', 'SURFACE_SHADER_CONFIG.flora uses warm-umber #423124 contour glaze');
      t.expect(matRes.floraCfg.contourAlpha > 0 && matRes.floraCfg.contourAlpha <= 0.32,
        `contour glaze alpha (${matRes.floraCfg.contourAlpha}) stays <= 0.32`);
      for (const [name, px] of Object.entries(matRes.ink)) {
        t.equal(px, 0, `${name} sprite has zero #1a1612 black-ink outline pixels (saw ${px})`);
      }
      t.expect(matRes.light.azalea.tl > matRes.light.azalea.br + 6,
        `azalea upper-left lit (${matRes.light.azalea.tl.toFixed(1)} > BR ${matRes.light.azalea.br.toFixed(1)})`);
      t.expect(matRes.light.conifer.tl > matRes.light.conifer.br + 6,
        `conifer upper-left lit (${matRes.light.conifer.tl.toFixed(1)} > BR ${matRes.light.conifer.br.toFixed(1)})`);
      t.expect(matRes.light.bonsai.tl > matRes.light.bonsai.br + 4,
        `bonsai canopy upper-left lit (${matRes.light.bonsai.tl.toFixed(1)} > BR ${matRes.light.bonsai.br.toFixed(1)})`);
      t.expect(matRes.light.vecTree.tl > matRes.light.vecTree.br + 6,
        `?art=0 vector oak upper-left lit (${matRes.light.vecTree.tl.toFixed(1)} > BR ${matRes.light.vecTree.br.toFixed(1)})`);
      t.equal(matRes.carnivalRed, 0, 'hl:cocoa removes red carnival stripes (CD-WF2-01)');
      t.expect(matRes.slateRoof >= 25, `hl:cocoa renders standing-seam bronze/slate gable roof (${matRes.slateRoof} px)`);
      t.expect(matRes.falls.mossPx >= 15 && matRes.falls.waterPx >= 40 && matRes.falls.foamPx >= 25,
        `waterfall renders mossy sandstone ledges, cascading water & layered foam (${JSON.stringify(matRes.falls)})`);

      if (t.viewport === 'desktop') await t.shot('w2-b07-spring-flora');

      // 2) Subtle sunShadow-modulated sh contact shadows on shrubs and display pieces.
      await garden(t, { day: yd('fa', 10), at: 'lawnEast', time: 720 });
      await t.waitForStable();
      const shRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const disp = {};
        for (const m of gm.world.markers) if (!m.wrap) disp[m.id] = { st: 'ok' };
        gm.S.disp = disp;
        // Place a shrub and a display right in view on open lawn.
        gm.S.objs['66,44'] = { t: 'plant', k: 'azalea', c: 0, hp: 100 };
        gm.S.player.x = 66.5; gm.S.player.y = 46.5;
        sc.snapCamera(gm);
        window.__game.act('render');
        const noon = { ...sc.R.lastShadows };

        // Sample ground pixel just under the shrub at noon vs midnight (when sunA === 0).
        const sampleGroundUnder = (wx, wy) => {
          const c = sc.R.canvas, ctx = c.getContext('2d'), u = sc.R.u;
          const px = Math.round((wx - sc.R.cam.x) * u), py = Math.round((wy - sc.R.cam.y) * u);
          const d = ctx.getImageData(px - 2, py - 2, 5, 5).data;
          let sum = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
          return sum / n;
        };
        const withPlant = sampleGroundUnder(66.5, 44.9);
        const savedObj = gm.S.objs['66,44'];
        delete gm.S.objs['66,44'];
        window.__game.act('render');
        const bareGrass = sampleGroundUnder(66.5, 44.9);
        gm.S.objs['66,44'] = savedObj;

        // Rainy weather attenuates sunShadow (0.3x).
        gm.S.weather = 'rain';
        window.__game.act('render');
        const rain = { ...sc.R.lastShadows };
        gm.S.weather = 'sun';
        window.__game.act('render');
        return { noon, rain, withPlant, bareGrass };
      });
      t.expect(shRes.noon.plants > 0, `shrubs emit sunShadow-modulated sh contact shadows (${shRes.noon.plants} in view)`);
      t.expect(shRes.noon.displays > 0, `display pieces emit sunShadow-modulated sh contact shadows (${shRes.noon.displays} in view)`);
      t.expect(shRes.noon.sunA > shRes.rain.sunA * 2, `shrub/display shadow strength modulates with sunShadow (sun ${shRes.noon.sunA} > rain ${shRes.rain.sunA})`);
      t.expect(shRes.withPlant < shRes.bareGrass - 4, `shrub contact shadow visibly grounds base onto lawn (${shRes.withPlant.toFixed(1)} < bare ${shRes.bareGrass.toFixed(1)})`);
      if (t.viewport === 'desktop') await t.shot('w2-b07-holiday-displays');

      // 3) Footprint-matched elliptical AO shadow under Garvan Pavilion on winter snow (zero rectangular corner box).
      await garden(t, { day: yd('wi', 15), at: 'pavilionFront', time: 700, weather: 'snow' });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });
      const footRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const pav = gm.world.buildings.find((b) => b.id === 'pavilion');
        const CHUNK = 16;
        const u = sc.R.cu;
        // Sample directly from the baked snow chunk canvas (which holds terrain + footing() without the building sprite on top).
        const sampleChunkLum = (wx, wy) => {
          const cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK);
          const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|1'));
          const ch = key ? sc.R.chunks.get(key) : null;
          if (!ch) return null;
          const px = Math.max(2, Math.min(ch.width - 3, Math.round((wx - cx * CHUNK) * u)));
          const py = Math.max(2, Math.min(ch.height - 3, Math.round((wy - cy * CHUNK) * u)));
          const d = ch.getContext('2d').getImageData(px - 2, py - 2, 5, 5).data;
          let s = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
          return s / n;
        };
        const cornerBL = sampleChunkLum(pav.x + 0.25, pav.y + pav.h - 0.12);
        const cornerBR = sampleChunkLum(pav.x + pav.w - 0.25, pav.y + pav.h - 0.12);
        const centerAO = sampleChunkLum(pav.x + pav.w * 0.5, pav.y + pav.h - 0.34);
        const openSnow = sampleChunkLum(pav.x + pav.w + 0.6, pav.y + 2.5);
        return {
          circular: sc.SURFACE_SHADER.footing.circular,
          cornerBL, cornerBR, centerAO, openSnow,
        };
      });
      t.expect(footRes.circular.includes('pavilion') && footRes.circular.includes('treehouse'),
        `circular AO footprints registered for pavilion & treehouse (${footRes.circular.join(', ')})`);
      t.expect(footRes.cornerBL != null && footRes.centerAO != null, 'sampled baked snow chunk beneath Garvan Pavilion');
      t.expect(footRes.centerAO < footRes.openSnow - 10,
        `elliptical AO shadow grounds center of Pavilion on snow (center ${footRes.centerAO.toFixed(1)} < snow ${footRes.openSnow.toFixed(1)})`);
      t.expect(footRes.cornerBL > footRes.openSnow - 12 && footRes.cornerBR > footRes.openSnow - 12 && footRes.cornerBL > footRes.centerAO + 10 && footRes.cornerBR > footRes.centerAO + 10,
        `outer Pavilion bounding corners stay un-darkened snow with zero protruding rectangular footing box (BL ${footRes.cornerBL.toFixed(1)}, BR ${footRes.cornerBR.toFixed(1)}, snow ${footRes.openSnow.toFixed(1)}, center ${footRes.centerAO.toFixed(1)})`);
      if (t.viewport === 'desktop') await t.shot('w2-b07-snow-pavilion');

      // 4) Plank-varied weathered cedar Canopy Boardwalk (gorge drop-shadow + bevel rails) & arched stone Pine Wind bridges.
      await garden(t, { day: yd('su', 8), at: 'canopy', time: 760 });
      await t.waitForStable();
      const bwRes = await t.page.evaluate(() => {
        const sc = window.__gwScene;
        const CHUNK = 16, u = sc.R.cu;
        const getChunk = (wx, wy) => {
          const cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK);
          const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|0'));
          return key ? { ch: sc.R.chunks.get(key), cx, cy } : null;
        };
        const lumAt = (wx, wy) => {
          const info = getChunk(wx, wy);
          if (!info) return null;
          const px = Math.max(1, Math.min(info.ch.width - 2, Math.round((wx - info.cx * CHUNK) * u)));
          const py = Math.max(1, Math.min(info.ch.height - 2, Math.round((wy - info.cy * CHUNK) * u)));
          const d = info.ch.getContext('2d').getImageData(px - 1, py - 1, 3, 3).data;
          let s = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
          return s / n;
        };
        // Sample 7 cedar planks across boardwalk tile (45, 30) and measure plank-to-plank variation.
        const planks = [];
        for (let i = 0; i < 7; i++) planks.push(lumAt(45 + (i + 0.5) / 7, 30.5));
        const minP = Math.min(...planks), maxP = Math.max(...planks);
        // Sample north rail bevel highlight at y = 30.02 vs shaded rail underside at y = 30.11.
        const railBevel = lumAt(45.5, 30.02);
        const railShadow = lumAt(45.5, 30.11);
        // Gorge drop-shadow just below south edge (y = 32.1) vs open gorge further south (y = 33.4).
        const gorgeShadow = lumAt(45.5, 32.1);
        const gorgeOpen = lumAt(45.5, 33.4);
        return { minP, maxP, spread: maxP - minP, railBevel, railShadow, gorgeShadow, gorgeOpen };
      });
      t.expect(bwRes.spread >= 4, `Canopy Boardwalk cedar planks show plank-to-plank tonal variation (spread ${bwRes.spread.toFixed(1)})`);
      t.expect(bwRes.railBevel > bwRes.railShadow + 18,
        `Canopy Boardwalk north rail carries sunlit upper-left bevel highlight (${bwRes.railBevel.toFixed(1)} > underside ${bwRes.railShadow.toFixed(1)})`);
      t.expect(bwRes.gorgeShadow < bwRes.gorgeOpen - 5,
        `Canopy Boardwalk casts drop-shadow onto gorge below (${bwRes.gorgeShadow.toFixed(1)} < open gorge ${bwRes.gorgeOpen.toFixed(1)})`);
      if (t.viewport === 'desktop') await t.shot('w2-b07-canopy-boardwalk');

      // 5) Pine Wind arched stone Full Moon Bridge & waterfall scene.
      await garden(t, { day: yd('sp', 15), at: 'pinewindPath', time: 700 });
      await t.waitForStable();
      const brRes = await t.page.evaluate(() => {
        const sc = window.__gwScene;
        const CHUNK = 16, u = sc.R.cu;
        const cx = Math.floor(68 / CHUNK), cy = Math.floor(58 / CHUNK);
        const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|0'));
        const ch = key ? sc.R.chunks.get(key) : null;
        if (!ch) return null;
        const sample = (wx, wy) => {
          const px = Math.max(1, Math.min(ch.width - 2, Math.round((wx - cx * CHUNK) * u)));
          const py = Math.max(1, Math.min(ch.height - 2, Math.round((wy - cy * CHUNK) * u)));
          const d = ch.getContext('2d').getImageData(px - 1, py - 1, 3, 3).data;
          let s = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
          return s / n;
        };
        // Full Moon Bridge at (68, 58..59): upper-left sunlit stone deck vs lower-right shaded stone deck + sunlit parapet bevel.
        const deckTL = sample(68.2, 58.25);
        const deckBR = sample(68.8, 59.75);
        const parapetBevel = sample(68.5, 58.02);
        return { deckTL, deckBR, parapetBevel };
      });
      t.expect(brRes != null, 'sampled Pine Wind Full Moon Bridge chunk');
      t.expect(brRes.deckTL > brRes.deckBR + 5,
        `arched stone Full Moon Bridge responds to upper-left light (TL ${brRes.deckTL.toFixed(1)} > BR ${brRes.deckBR.toFixed(1)})`);
      t.expect(brRes.parapetBevel > 155, `Full Moon Bridge stone parapet carries bright bevel highlight (${brRes.parapetBevel.toFixed(1)})`);
      if (t.viewport === 'desktop') await t.shot('w2-b07-pinewind-bridges');
    },
  },
];
