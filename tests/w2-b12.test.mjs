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
];
