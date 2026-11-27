// Wave 2 Batch W2-B04 regression tests: W3-P-N02, W3-S5-03, W3-P-N01, W3-S5-04.
import { garden } from './helpers.mjs';

export const tests = [
  {
    name: 'W3-P-N02: exact-weight font preloading (including Title families) and non-faux-bold Outfit building signs',
    viewports: ['desktop', 'mobile'],
    initScript: () => {
      window.__fontLoadCalls = [];
      if (document.fonts && typeof document.fonts.load === 'function') {
        const orig = document.fonts.load.bind(document.fonts);
        document.fonts.load = (font, text) => {
          window.__fontLoadCalls.push(String(font));
          return orig(font, text);
        };
      }
    },
    async run(t) {
      await t.waitForStable();
      const loadCalls = await t.page.evaluate(() => window.__fontLoadCalls || []);
      const wantLoads = [
        '700 20px "Playfair Display"',
        '700 20px "Josefin Sans"',
        '600 20px "Outfit"',
        '400 20px "Nunito Sans"',
        '700 20px "Nunito Sans"',
      ];
      for (const spec of wantLoads) {
        t.expect(loadCalls.includes(spec), `boot() preloads exact font spec ${spec} (got: ${loadCalls.join(', ')})`);
      }
      t.expect(!loadCalls.some((s) => /700\s+20px\s+"Outfit"|Alegreya|IM Fell|Righteous/.test(s)),
        `boot() does not request wrong Outfit 700 or legacy farm-sim fonts (got: ${loadCalls.join(', ')})`);

      const loaded = await t.page.evaluate(() => {
        const expected = [
          [700, 'Playfair Display'],
          [700, 'Josefin Sans'],
          [600, 'Outfit'],
          [400, 'Nunito Sans'],
          [700, 'Nunito Sans'],
        ];
        const faces = [...document.fonts].map((f) => ({
          family: f.family.replace(/^["']|["']$/g, ''),
          weight: String(f.weight),
          status: f.status,
        }));
        return expected.map(([w, fam]) => ({
          spec: `${w} ${fam}`,
          check: document.fonts.check(`${w} 20px "${fam}"`),
          loaded: faces.some((f) => f.family === fam && f.weight === String(w) && f.status === 'loaded'),
        }));
      });
      for (const r of loaded) {
        t.expect(r.check, `document.fonts.check passes for ${r.spec}`);
        t.expect(r.loaded, `font face ${r.spec} is loaded at boot (no Title FOUT)`);
      }

      // Spy on CanvasRenderingContext2D.prototype.font while building sign labels render.
      await garden(t, { at: 'gate', time: 660 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });
      const outfitFonts = await t.page.evaluate(() => {
        const seen = [];
        const desc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
        Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', {
          configurable: true,
          get: desc.get,
          set(v) {
            if (/Outfit/.test(String(v))) seen.push(String(v));
            return desc.set.call(this, v);
          },
        });
        try {
          window.__gwScene.invalidateChunks();
          // Force sign label redraw by triggering a resize/clearArt equivalent or rendering after clearing cached labels.
          const prevTs = window.__gwScene.R.ts;
          window.__gwScene.R.ts = 0;
          window.__gwScene.resize();
          window.__game.act('render');
          if (window.__gwScene.R.ts === 0) window.__gwScene.R.ts = prevTs;
        } finally {
          Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', desc);
        }
        return seen;
      });
      t.expect(outfitFonts.length > 0, `observed Outfit building sign font calls (${outfitFonts.length})`);
      t.expect(outfitFonts.every((f) => /^600\b/.test(f) && !/\bbold\b|^700\b/i.test(f)),
        `Outfit signs render at exact weight 600 without faux-bold (saw: ${outfitFonts.slice(0, 4).join(' | ')})`);
      if (t.viewport === 'desktop') await t.shot('w2-b04-signs');
    },
  },
];
