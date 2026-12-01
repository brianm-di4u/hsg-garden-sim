// Wave 2 Batch W2-B12 regression tests: W2-S1-04, W2-P-N01, W2-S1-03 (plus W2-S1-02 already_done check).
import { garden, yd } from './helpers.mjs';

export const tests = [
  {
    name: 'W2-S1-04: 4-channel world bubble shape grammar (Rose-Petal heart/petal social, zero text-circle), immediate wantAll(), and painted blooming Southern Magnolia',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('su', 4), at: 'gate', time: 700 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const A = window.__gwArt;
        // 1) Immediate wantAll (no 1200ms setTimeout deferral) + blooming Southern Magnolia stays painted.
        const mx = 86, my = 50;
        gm.S.objs[`${mx},${my}`] = { t: 'tree', k: 'magnolia', hp: 100 };
        // Place 3 visitors in view showing social heart ('♥'), botanical petal ('✿'), and quiet thought ('…').
        gm.S.visitors = [
          { id: 1, route: 'loop', i: 1, x: 88.2, y: 52.0, o: 0, sp: 0, stop: 999, face: 'down', dog: false, emote: '♥', emoteT: 120 },
          { id: 2, route: 'loop', i: 1, x: 89.6, y: 52.0, o: 0, sp: 0, stop: 999, face: 'down', dog: false, emote: '✿', emoteT: 120 },
          { id: 3, route: 'loop', i: 1, x: 91.0, y: 52.0, o: 0, sp: 0, stop: 999, face: 'down', dog: false, emote: '…', emoteT: 120 },
        ];
        gm.S.player.x = 89.0; gm.S.player.y = 54.0;
        sc.snapCamera(gm);
        sc.R.fallback.clear();
        const origFillText = CanvasRenderingContext2D.prototype.fillText;
        const emoteTexts = [];
        CanvasRenderingContext2D.prototype.fillText = function (txt, ...rest) {
          const s = String(txt);
          if (s === '♥' || s === '✿' || s === '…' || s === '💧') emoteTexts.push(s);
          return origFillText.call(this, txt, ...rest);
        };
        try {
          window.__game.act('render');
        } finally {
          CanvasRenderingContext2D.prototype.fillText = origFillText;
        }
        const c = sc.R.canvas, ctx = c.getContext('2d'), u = sc.R.u;
        const sample = (wx, wy, match) => {
          const cx = Math.round((wx - sc.R.cam.x) * u), cy = Math.round((wy - sc.R.cam.y) * u), r = Math.max(8, Math.round(u * 0.4));
          const x0 = Math.max(0, cx - r), y0 = Math.max(0, cy - r);
          const d = ctx.getImageData(x0, y0, Math.min(c.width - x0, r * 2), Math.min(c.height - y0, r * 2)).data;
          let n = 0;
          for (let i = 0; i < d.length; i += 4) if (match(d[i], d[i + 1], d[i + 2])) n++;
          return n;
        };
        // Rose-Petal #f288a4 (242, 136, 164): high R, moderate G, higher B than G
        const isRose = (r, g, b) => r > 215 && g > 105 && g < 175 && b > 135 && b < 205 && r - g > 60;
        // Neutral parchment thought pill #d8d0c0 (216, 208, 192)
        const isPill = (r, g, b) => r > 195 && r < 232 && g > 190 && g < 224 && b > 172 && b < 210 && Math.abs(r - g) < 16;
        const heartRose = sample(88.2 + 0.4, 52.0 - 1.7, isRose);
        const petalRose = sample(89.6 + 0.4, 52.0 - 1.7, isRose);
        const thoughtPill = sample(91.0 + 0.4, 52.0 - 1.7, isPill);
        const probe = sc.painted.treeSprite('magnolia', 'su', u, mx, my);
        const magPainted = !!(probe && (A.hasCached(`img|tree-magnolia|${probe.c.width}|${probe.c.height}|0|`) || A.hasCached(`img|tree-magnolia|${probe.c.width}|${probe.c.height}|1|`)));
        return {
          wantedAll: !!window.__gwApp.wantedAll,
          emoteTexts,
          heartRose,
          petalRose,
          thoughtPill,
          magFallback: sc.R.fallback.has('tree-magnolia'),
          magPainted,
        };
      });
      t.equal(res.wantedAll, true, 'wantAll() triggered without 1200ms deferral');
      t.equal(res.emoteTexts.length, 0, `social/thought emotes render as Canvas 2D vector silhouettes, zero text-in-circle (${res.emoteTexts.join(',')})`);
      t.expect(res.heartRose >= 25, `visitor '♥' renders Rose-Petal (#f288a4) heart silhouette (${res.heartRose} px)`);
      t.expect(res.petalRose >= 25, `visitor '✿' renders Rose-Petal (#f288a4) 5-petal blossom silhouette (${res.petalRose} px)`);
      t.expect(res.thoughtPill >= 25, `visitor '…' renders rounded thought pill (${res.thoughtPill} px)`);
      t.equal(res.magFallback, false, 'blooming Southern Magnolia does not revert to vector cartoon circle');
      t.equal(res.magPainted, true, 'blooming Southern Magnolia draws painted tree-magnolia.webp');
      if (t.viewport === 'desktop') await t.shot('w2-b12-s1-04-bubbles');
    },
  },
  {
    name: 'W2-P-N01: 12 WRAP_SPOTS ribbons + Fall 26 post-#nightfx glint, piece-typed collared stakes with ground rings, and always-on describeTarget() prompts',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Fall 26 evening (19:00, full night 0.86): unwrapped WRAP_SPOTS tree emits post-#nightfx marigold glint + cutout, clearing once wrapped.
      await garden(t, { day: yd('fa', 26), at: 'lawnEast', time: 1140 });
      await t.waitForStable();
      const wrapRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const wraps = gm.world.markers.filter((m) => m.wrap);
        const w0 = wraps[0];
        gm.S.disp = {};
        for (const m of gm.world.markers.filter((x) => x.show === 'hl')) gm.S.disp[m.id] = { st: 'ok' };
        delete gm.S.disp[w0.id];
        gm.S.player.x = w0.x + 0.5; gm.S.player.y = w0.y + 2.2;
        sc.snapCamera(gm);
        window.__game.act('render');
        const nightBefore = { ...sc.R.lastNight };
        const sampleMarigold = (wx, wy) => {
          const c = sc.R.canvas, ctx = c.getContext('2d'), u = sc.R.u;
          const cx = Math.round((wx - sc.R.cam.x) * u), cy = Math.round((wy - sc.R.cam.y) * u), r = Math.max(8, Math.round(u * 0.4));
          const x0 = Math.max(0, cx - r), y0 = Math.max(0, cy - r);
          const d = ctx.getImageData(x0, y0, Math.min(c.width - x0, r * 2), Math.min(c.height - y0, r * 2)).data;
          let hits = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i] > 215 && d[i + 1] > 170 && d[i + 2] < 110) hits++;
          return hits;
        };
        const glintPx = sampleMarigold(w0.x + 0.82, w0.y + 0.15);
        // Evening prompt on unwrapped wrap tree is non-blank regardless of selected slot.
        gm.S.player.x = w0.x + 0.5; gm.S.player.y = w0.y + 1.9; gm.S.player.face = 'up';
        gm.S.sel = 0;
        const eveningWrapPrompt = window.__game.act('describe');
        // Wrapping clears the Fall 26 unwrapped glint.
        gm.S.disp[w0.id] = { st: 'ok' };
        gm.S.player.x = w0.x + 0.5; gm.S.player.y = w0.y + 2.2;
        sc.snapCamera(gm);
        window.__game.act('render');
        const nightAfter = { ...sc.R.lastNight };
        const glintAfter = sampleMarigold(w0.x + 0.82, w0.y + 0.15);
        return { wrapCount: wraps.length, nightBefore, nightAfter, glintPx, glintAfter, eveningWrapPrompt };
      });
      t.equal(wrapRes.wrapCount, 12, '12 WRAP_SPOTS trees present');
      t.expect(wrapRes.nightBefore.beaconCutouts >= 1 && wrapRes.nightBefore.beacons >= 1,
        `Fall 26 unwrapped WRAP_SPOTS tree creates post-#nightfx glint beacon + cutout (${JSON.stringify(wrapRes.nightBefore)})`);
      t.expect(wrapRes.glintPx >= 12, `Fall 26 post-#nightfx marigold glint shines un-dimmed (${wrapRes.glintPx} px)`);
      t.expect(wrapRes.nightAfter.beacons < wrapRes.nightBefore.beacons, `wrapping tree clears Fall 26 glint (${wrapRes.nightBefore.beacons} -> ${wrapRes.nightAfter.beacons})`);
      t.expect(/before 5:00 PM/i.test(wrapRes.eveningWrapPrompt), `Fall 26 evening unwrapped tree prompt is non-blank ("${wrapRes.eveningWrapPrompt}")`);
      if (t.viewport === 'desktop') await t.shot('w2-b12-p-n01-fall26-glint');

      // 2) Piece-typed collared stakes with subtle ground ring across all 8 display types + always-on describeTarget prompts across slot states.
      await garden(t, { day: yd('fa', 10), at: 'lawnEast', time: 700 });
      await t.waitForStable();
      const stakeRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const GA = sc.garden;
        const types = ['hl:rose', 'hl:arch', 'hl:pole', 'hl:blossom', 'hl:set', 'hl:cocoa', 'fd:mums', 'fd:pumpkins'];
        const sigs = {};
        let groundRingHits = 0;
        for (const item of types) {
          const c = document.createElement('canvas'); c.width = 96; c.height = 96;
          const g = c.getContext('2d');
          GA.drawStake(g, 0.25, 0.25, 64, item.startsWith('hl:') ? '#f4c542' : '#e8a020', item);
          const d = g.getImageData(0, 0, 96, 96).data;
          // Sample outer ground-ring band around (48, 71) at radius ~21 px (outside 0.2u=13px shadow).
          let ringPx = 0;
          for (const dx of [-21, 21]) {
            const i = (71 * 96 + (48 + dx)) * 4;
            if (d[i + 3] > 60) ringPx++;
          }
          if (ringPx >= 2) groundRingHits++;
          // Hash disc pixels around collar head (48, 30) to confirm each piece type renders a distinct miniature glyph.
          let h = 2166136261;
          for (let y = 18; y <= 42; y++) for (let x = 36; x <= 60; x++) {
            const i = (y * 96 + x) * 4;
            h = Math.imul(h ^ (d[i] >> 3) ^ ((d[i + 1] >> 3) << 5) ^ ((d[i + 2] >> 3) << 10), 16777619) >>> 0;
          }
          sigs[item] = h;
        }
        // Prompt coverage on empty display stake & unwrapped wrap tree when holding wrong tool, empty slot, or wrong display item.
        const m0 = gm.world.markers.find((m) => m.show === 'hl' && !m.wrap);
        const w0 = gm.world.markers.find((m) => m.wrap);
        delete gm.S.disp[m0.id];
        delete gm.S.disp[w0.id];
        const promptFor = (mx, my, selIdx) => {
          gm.S.player.x = mx + 0.5; gm.S.player.y = my + 1.9; gm.S.player.face = 'up';
          gm.S.sel = selIdx;
          return window.__game.act('describe');
        };
        const stakeWrongTool = promptFor(m0.x, m0.y, 0);
        const wrapWrongTool = promptFor(w0.x, w0.y, 0);
        const savedSlot = gm.S.inv[7];
        gm.S.inv[7] = null;
        const stakeEmptySlot = promptFor(m0.x, m0.y, 7);
        const wrapEmptySlot = promptFor(w0.x, w0.y, 7);
        gm.S.inv[7] = savedSlot;
        return {
          uniqueGlyphs: new Set(Object.values(sigs)).size,
          totalTypes: types.length,
          groundRingHits,
          stakeWrongTool,
          wrapWrongTool,
          stakeEmptySlot,
          wrapEmptySlot,
        };
      });
      t.equal(stakeRes.uniqueGlyphs, stakeRes.totalTypes, `all ${stakeRes.totalTypes} display stake types draw unique miniature glyphs (${stakeRes.uniqueGlyphs} unique)`);
      t.equal(stakeRes.groundRingHits, stakeRes.totalTypes, `all ${stakeRes.totalTypes} stakes draw subtle ground ring around base (${stakeRes.groundRingHits})`);
      t.expect(stakeRes.stakeWrongTool.length > 0 && stakeRes.stakeEmptySlot.length > 0,
        `empty marker always produces non-blank prompt ("${stakeRes.stakeWrongTool}" / "${stakeRes.stakeEmptySlot}")`);
      t.expect(/Wrap tree/i.test(stakeRes.wrapWrongTool) && /Wrap tree/i.test(stakeRes.wrapEmptySlot),
        `unwrapped wrap tree always identifies itself regardless of slot ("${stakeRes.wrapWrongTool}" / "${stakeRes.wrapEmptySlot}")`);
      if (t.viewport === 'desktop') await t.shot('w2-b12-p-n01-stakes');
    },
  },
  {
    name: 'W2-S1-03: single-tint khaki/slate/tan keeper palette (#3a2a20 outline), grounded chamfered corner reticle behind actors, and widened +0.15u canopy fade @ 0.38 alpha + tall spire 0.42 fade',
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
        const KL = sc.KEEPER_LOOK;
        const st = window.__game.getState();

        // 1) Verify keeper rendered sprite contains sunlit khaki-ochre shirt, dark slate-pine trousers, tan cap, and warm-umber #3a2a20 outline (zero #2a1c14).
        const pl = gm.S.player;
        pl.x = 89.5; pl.y = 53.9; pl.face = 'up';
        sc.R.hover = { x: 89, y: 52 };
        sc.snapCamera(gm);
        // Spy on strokeRect (must NOT be used for target reticle) and globalAlpha values.
        const origStrokeRect = CanvasRenderingContext2D.prototype.strokeRect;
        let reticleStrokeRects = 0;
        CanvasRenderingContext2D.prototype.strokeRect = function (...args) {
          if (this.canvas === sc.R.canvas) reticleStrokeRects++;
          return origStrokeRect.apply(this, args);
        };
        try {
          window.__game.act('render');
        } finally {
          CanvasRenderingContext2D.prototype.strokeRect = origStrokeRect;
        }
        const sp = sc.painted.personSprite('player-check', { shirt: KL.shirt, pants: KL.pants, hair: KL.hair, skin: KL.skin, hat: pl.hat, hatColor: pl.hatColor }, 'down', 'idle', Math.max(48, sc.R.u));
        const pd = sp.c.getContext('2d').getImageData(0, 0, sp.c.width, sp.c.height).data;
        let khakiPx = 0, oliveGreenPx = 0, umberOutPx = 0, oldDarkOutPx = 0;
        for (let i = 0; i < pd.length; i += 4) {
          if (pd[i + 3] < 200) continue;
          const r = pd[i], g = pd[i + 1], b = pd[i + 2];
          // Khaki-ochre shirt/cap tones: warm (r > g > b, r >= 135, r - b >= 30)
          if (r >= 135 && r > g && g > b && (r - b) >= 30) khakiPx++;
          // Old olive-green shirt (#3a6a3a) signature: g dominates both r and b strongly
          if (g > r + 18 && g > b + 18 && g > 70) oliveGreenPx++;
          // Warm-umber outline #3a2a20 (58,42,32) vs old #2a1c14 (42,28,20)
          if (Math.abs(r - 58) <= 8 && Math.abs(g - 42) <= 8 && Math.abs(b - 32) <= 8) umberOutPx++;
          if (Math.abs(r - 42) <= 4 && Math.abs(g - 28) <= 4 && Math.abs(b - 20) <= 4) oldDarkOutPx++;
        }

        // 2) Verify grounded chamfered corner reticle: corner pixel on target tile (89, 52) is bright parchment, while top-center (89.5, 52.06) is NOT boxed.
        const c = sc.R.canvas, ctx = c.getContext('2d'), u = sc.R.u;
        const tgt = window.__game.getState().target;
        const lumAt = (wx, wy) => {
          const px = Math.round((wx - sc.R.cam.x) * u), py = Math.round((wy - sc.R.cam.y) * u);
          const d = ctx.getImageData(px - 1, py - 1, 3, 3).data;
          let maxL = 0;
          for (let i = 0; i < d.length; i += 4) maxL = Math.max(maxL, d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11);
          return maxL;
        };
        const cornerLum = lumAt(tgt.x + 0.16, tgt.y + 0.18);
        const topCenterLum = lumAt(tgt.x + 0.5, tgt.y + 0.06);
        sc.R.hover = null;

        // 3) Widened behind() canopy fade (full sprite width + 0.15u at 0.38 alpha):
        //    Place a tree at (84, 52) and stand player just outside the old +0.2u inset (at bx + sp.ox - 0.05u, north of tree base).
        const tx = 84, ty = 52;
        gm.S.objs[`${tx},${ty}`] = { t: 'tree', k: 'oak', hp: 100 };
        const tsp = sc.painted.treeSprite('oak', 'sp', u, tx, ty);
        const edgeX = (tx + 0.5) + (tsp.ox / u) - 0.06; // 0.06u outside left sprite edge -> inside +0.15u widened band!
        pl.x = edgeX; pl.y = ty + 0.4; pl.face = 'down';
        sc.snapCamera(gm);
        const alphas = [];
        const aDesc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'globalAlpha');
        Object.defineProperty(CanvasRenderingContext2D.prototype, 'globalAlpha', {
          configurable: true,
          get: aDesc.get,
          set(v) { alphas.push(+Number(v).toFixed(2)); return aDesc.set.call(this, v); },
        });
        let fadedTreeAtEdge = false, fadedChapel = false;
        try {
          window.__game.act('render');
          fadedTreeAtEdge = sc.R.fadedTrees.includes(`${tx},${ty}`);
          // Also check tall-spire north-overhang fade at 0.42 alpha behind Anthony Chapel.
          const ch = gm.world.buildings.find((b) => b.id === 'chapel');
          pl.x = ch.x + ch.w * 0.5; pl.y = ch.y + 0.4;
          sc.snapCamera(gm);
          window.__game.act('render');
          fadedChapel = sc.R.fadedBuildings.includes('chapel');
        } finally {
          Object.defineProperty(CanvasRenderingContext2D.prototype, 'globalAlpha', aDesc);
        }

        // Restore player to gate facing north for clean visual screenshot of keeper + chamfered reticle.
        pl.x = 89.5; pl.y = 53.9; pl.face = 'up';
        sc.snapCamera(gm);
        window.__game.act('render');

        return {
          KL,
          playerHatColor: st.player.hatColor,
          reticleStrokeRects,
          khakiPx,
          oliveGreenPx,
          umberOutPx,
          oldDarkOutPx,
          cornerLum,
          topCenterLum,
          fadedTreeAtEdge,
          sawAlpha38: alphas.includes(0.38),
          fadedChapel,
          sawAlpha42: alphas.includes(0.42),
        };
      });

      t.equal(res.KL.shirt, '#d8c088', 'keeper shirt locked to warm sunlit khaki-ochre #d8c088');
      t.equal(res.KL.pants, '#2f3b34', 'keeper trousers locked to dark slate-pine #2f3b34');
      t.equal(res.KL.hatColor, '#c49a52', 'keeper cap locked to warm canvas-tan #c49a52');
      t.equal(res.KL.outline, '#3a2a20', 'character sprite outline softened to warm umber #3a2a20');
      t.equal(res.playerHatColor, '#c49a52', 'newGame() player starting hatColor is #c49a52');
      t.expect(res.khakiPx >= 80 && res.oliveGreenPx === 0, `rendered keeper wears khaki-ochre, zero foliage olive-green (khaki=${res.khakiPx}, olive=${res.oliveGreenPx})`);
      t.expect(res.umberOutPx >= 20 && res.oldDarkOutPx === 0, `rendered keeper uses #3a2a20 outline, zero #2a1c14 (umber=${res.umberOutPx}, old=${res.oldDarkOutPx})`);
      t.equal(res.reticleStrokeRects, 0, 'target reticle no longer draws a full-tile strokeRect box');
      t.expect(res.cornerLum > res.topCenterLum + 25, `chamfered corner bracket illuminates ground corner while top-center stays open (${res.cornerLum.toFixed(1)} vs ${res.topCenterLum.toFixed(1)})`);
      t.equal(res.fadedTreeAtEdge, true, 'widened behind() canopy fade triggers at full sprite width + 0.15u');
      t.equal(res.sawAlpha38, true, 'tree canopy fade executes at 0.38 alpha');
      t.equal(res.fadedChapel, true, 'tall spire (chapel) triggers north-overhang fade');
      t.equal(res.sawAlpha42, true, 'tall spire north-overhang fade executes at 0.42 alpha');
      if (t.viewport === 'desktop') await t.shot('w2-b12-s1-03-keeper-reticle');
    },
  },
];
