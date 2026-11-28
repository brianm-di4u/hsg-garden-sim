// Wave 2 Batch W2-B20 regression tests: W2-S2-01 (Locked WF-2 Narrow Garvan Mood Board &
// Three Pre-Pen Constraints, cedar Grounds Operations Shed bld-barn.webp, flipped cool-slate
// grooms alias, warm-umber #423124 multi-lobe Canvas 2D flora, and herbarium linen mat portrait framing).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { garden, yd } from './helpers.mjs';

const GAME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const tests = [
  {
    name: 'W2-S2-01: art-src/PROMPTS.md locks WF-2 Three Pre-Pen Constraints, Narrow Garvan Mood Board, archival farm-sim guard, and CD-WF0-03 provenance',
    node: true,
    async run(t) {
      const prompts = fs.readFileSync(path.join(GAME_DIR, 'art-src', 'PROMPTS.md'), 'utf8');
      const samples = fs.readFileSync(path.join(GAME_DIR, 'SAMPLES.md'), 'utf8');
      const uiSrc = fs.readFileSync(path.join(GAME_DIR, 'src', 'js', 'ui.js'), 'utf8');
      const gardenSrc = fs.readFileSync(path.join(GAME_DIR, 'src', 'js', 'render', 'garden.js'), 'utf8');
      const sceneSrc = fs.readFileSync(path.join(GAME_DIR, 'src', 'js', 'render', 'scene.js'), 'utf8');

      // 1) Locked WF-2 Three Pre-Pen Constraints & Narrow Garvan Mood Board in art-src/PROMPTS.md.
      t.expect(/Three Pre-Pen(?: Concept)? Constraints/i.test(prompts), 'art-src/PROMPTS.md locks WF-2 Three Pre-Pen Constraints (G02-P01)');
      t.expect(/Narrow Garvan Mood Board.*Ozark Botanical Field-Guide Gouache/i.test(prompts), 'art-src/PROMPTS.md locks Narrow Garvan Mood Board: Ozark Botanical Field-Guide Gouache (G02-P02)');
      t.expect(/Thematic Constraint/i.test(prompts) && /Perspective & Camera Constraint/i.test(prompts) && /Mechanical-to-Visual Hooks/i.test(prompts),
        'art-src/PROMPTS.md codifies all 3 Pre-Pen Constraints (Thematic, Perspective & Camera, Mechanical-to-Visual Hooks)');
      t.expect(/Archived Legacy Prompts.*Batches 1–14.*Superseded/i.test(prompts) && /DO NOT reuse for Garvan art/i.test(prompts),
        'art-src/PROMPTS.md marks legacy 1807-2026 farm-sim Batches 1-14 as archived/superseded off-limits provenance (CD-WF2-01)');
      t.expect(/Active Garvan Woodland Gardens Prompts \(Batches 15–16\)/i.test(prompts) && /Wave 2 Grounds Operations Shed replacement/i.test(prompts),
        'art-src/PROMPTS.md separates active Garvan prompts (Batches 15-16) including cedar Grounds Operations Shed');
      t.expect(/#423124/.test(prompts) && /#1f3326/.test(prompts) && /#f2efe4/.test(prompts) && /#d8d2be/.test(prompts) && /#5a6d7e/.test(prompts),
        'art-src/PROMPTS.md locks Ozark Botanical Field-Guide Gouache palette anchors');

      // 2) Verbatim historical provenance preserved & CD-WF0-03 AI-art disclosure intact.
      t.expect(/## 1\. Pilot: painted style set \(2026-10-29\)/.test(prompts) && /## 15\. Garvan batch:/.test(prompts),
        'art-src/PROMPTS.md retains verbatim historical prompt batches for provenance');
      t.expect(/painted art generated for the Hot Springs Games collection with AI image tools from prompts kept in the repository, and Blender character renders/.test(uiSrc) && !/finished by hand/i.test(uiSrc),
        'src/js/ui.js carries the CD-WF0-03 AI-art disclosure as amended by Owner Decision 136 (generic "AI image tools")');
      t.expect(/OpenAI Codex CLI/.test(samples) && /bld-barn\.webp/.test(samples) && !/finished by hand/i.test(samples),
        'SAMPLES.md preserves CD-WF0-03 provenance wording');

      // 3) Zero #1a1612 cartoon ink outlines in render/garden.js and render/scene.js (CD-WF2-01, CD-WF6-02).
      t.expect(!/#1a1612/i.test(gardenSrc), 'src/js/render/garden.js has zero #1a1612 black outlines');
      t.expect(!/#1a1612/i.test(sceneSrc), 'src/js/render/scene.js has zero #1a1612 black outlines');
    },
  },
  {
    name: 'W2-S2-01: cedar bld-barn.webp (aspect >= 0.67, zero carnival red), flipped cool-slate grooms alias, warm-umber #423124 multi-lobe flora, and linen-mat portrait framing',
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

        // 1) Cedar Grounds Operations Shed bld-barn.webp: 640px wide, aspect >= 0.67, zero carnival red awning pixels.
        const barn = gm.world.buildings.find((b) => b.id === 'barn');
        const barnMan = typeof ART_MANIFEST !== 'undefined' ? ART_MANIFEST['bld-barn'] : null;
        const barnSp = PA.buildingSprite(barn, u, false);
        const bd = barnSp.c.getContext('2d').getImageData(0, 0, barnSp.c.width, barnSp.c.height).data;
        let barnRedCarnival = 0, barnCedar = 0;
        for (let i = 0; i < bd.length; i += 4) {
          if (bd[i + 3] < 180) continue;
          const r = bd[i], g = bd[i + 1], b = bd[i + 2];
          if (r > 180 && g < 70 && b < 65) barnRedCarnival++;
          if (r > 110 && g > 70 && r > g + 15 && g > b + 15) barnCedar++;
        }

        // 2) Groom's Quarters alias in painted.js: horizontally flipped + cool-slate (#5a6d7e @ 0.24) tinted bld-brides.webp.
        const brides = gm.world.buildings.find((b) => b.id === 'brides');
        const grooms = gm.world.buildings.find((b) => b.id === 'grooms');
        const groomsArt = PA.buildingArt(grooms);
        const bSp = PA.buildingSprite(brides, u, false);
        const gSp = PA.buildingSprite(grooms, u, false);
        const avgBR = (cv) => {
          const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
          let r = 0, b = 0, n = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 128) { r += d[i]; b += d[i + 2]; n++; }
          return (b - r) / Math.max(1, n);
        };
        const groomsCoolDelta = avgBR(gSp.c) - avgBR(bSp.c);

        // 3) Warm-umber (#423124) multi-lobe Canvas 2D brushwork across flora templates (zero #1a1612 black ink pixels).
        const floraCfg = sc.SURFACE_SHADER.flora;
        const tpls = Object.keys(GA.CANOPY_TEMPLATES || {});
        let floraInkPx = 0;
        for (const k of ['azalea', 'camellia', 'hydrangea', 'conifer', 'fern', 'bonsai']) {
          const cv = GA.plantSprite({ t: 'plant', k, c: 0, hp: 100 }, { leaf: '#4b7a38', bloom: '#e88aa8', bare: false, sick: false, shaggy: false }, u, 12, 12).c;
          const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] >= 220 && d[i] <= 32 && d[i + 1] <= 28 && d[i + 2] <= 24) floraInkPx++;
          }
        }

        // 4) Softened Blender portrait framing with warm linen/parchment-to-sage mat & 1px #1f3326 border in ui.js.
        window.__game.act('talk', 'opal');
        const pc = document.querySelector('.dialog .portrait');
        const pctx = pc.getContext('2d');
        const px = (x, y) => [...pctx.getImageData(x, y, 1, 1).data];
        const borderTop = px(Math.floor(pc.width / 2), 0);
        const upperMat = px(Math.floor(pc.width / 2), 6);
        const cornerMat = px(4, 4);
        window.__game.act('talk', 'ruth');

        return {
          barnW: barnMan?.w || 0,
          barnAspect: barnMan ? +(barnMan.h / barnMan.w).toFixed(3) : 0,
          barnRedCarnival,
          barnCedar,
          groomsArt,
          groomsCoolDelta: +groomsCoolDelta.toFixed(2),
          floraContour: floraCfg.contour,
          floraAlpha: floraCfg.contourAlpha,
          tplCount: tpls.length,
          floraInkPx,
          borderTop,
          upperMat,
          cornerMat,
        };
      });

      t.expect(res.barnW <= 640 && res.barnW > 0, `bld-barn.webp width <= 640px (got ${res.barnW})`);
      t.expect(res.barnAspect >= 0.67, `bld-barn.webp aspect >= 0.67 (got ${res.barnAspect})`);
      t.equal(res.barnRedCarnival, 0, 'bld-barn.webp has zero 1950s red carnival-barn pixels');
      t.expect(res.barnCedar >= 200, `bld-barn.webp displays authentic warm Arkansas cedar siding (${res.barnCedar} px)`);
      t.equal(res.groomsArt, { name: 'bld-brides', flip: true, tint: ['#5a6d7e', 0.24] }, 'grooms aliases flipped + cool-slate tinted bld-brides.webp');
      t.expect(res.groomsCoolDelta > 3, `grooms alias shifts noticeably cooler than brides (+${res.groomsCoolDelta} b-r)`);
      t.equal(res.floraContour, '#423124', 'SURFACE_SHADER_CONFIG.flora.contour locked to warm-umber #423124');
      t.expect(res.floraAlpha <= 0.45 && res.floraAlpha > 0, `flora warm-umber glaze alpha <= 0.45 (got ${res.floraAlpha})`);
      t.equal(res.tplCount, 4, 'garden.js exposes all 4 multi-lobe Canvas 2D botanical canopy templates');
      t.equal(res.floraInkPx, 0, 'all Canvas 2D botanical flora sprites emit zero #1a1612 black ink pixels');
      t.expect(res.borderTop[3] >= 240 && Math.abs(res.borderTop[0] - 31) <= 10 && Math.abs(res.borderTop[1] - 51) <= 10 && Math.abs(res.borderTop[2] - 38) <= 10,
        `dialogue portrait renders 1px #1f3326 mat frame (top=${res.borderTop.join(',')})`);
      t.expect(res.upperMat[3] >= 240 && res.upperMat[0] > res.upperMat[2] && res.upperMat[0] >= 180,
        `dialogue portrait sits on warm herbarium linen/parchment mat (${res.upperMat.join(',')})`);
      t.expect(res.cornerMat[3] >= 240 && res.cornerMat[1] > res.cornerMat[2],
        `dialogue portrait corners vignette to herbarium sage (${res.cornerMat.join(',')})`);

      if (t.viewport === 'desktop') {
        await t.shot('w2-b20-portrait-and-shed');
      }
      await t.game('act', 'closeAll');
    },
  },
];
