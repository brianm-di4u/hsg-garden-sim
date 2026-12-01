// Wave 4 batch W4-B16 regression tests (WF-6 visual_world_clarity).
// W6-S4-05: the building footings are already soft elliptical / rounded AO (e455f2f W3-S2-02; tests/w2-b07 guards the
// snowy Garvan Pavilion). Built here: each painted peafowl image is drawn from the point its feet stand on
// (painted.js ANIMAL_FOOT), not from its centre-bottom, which on George's walking image is the tip of his trailing
// tail; so his feet stand on the blob shadow drawn at his position. Roosting birds keep their centre-bottom anchor.
import { garden, yd } from './helpers.mjs';

// Leg and toe pixels (opaque, warm grey-brown, not the green/blue/gold of the train) of an animal sprite near its anchor.
const feetAt = (t, kinds, roost = false) => t.page.evaluate(([kinds, roost]) => {
  const PA = window.__gwScene.painted, out = {};
  for (const k of kinds) {
    const sp = PA.animalSprite(k, 'right', 192, roost), c = sp.c, w = c.width, h = c.height, ax = -sp.ox, ay = -sp.oy;
    const d = c.getContext('2d').getImageData(0, 0, w, h).data, pts = [];
    for (let y = Math.max(0, Math.floor(ay - 0.1 * h)); y < Math.min(h, ay + 0.1 * h); y++) for (let x = Math.max(0, Math.floor(ax - 0.2 * w)); x < Math.min(w, ax + 0.2 * w); x++) {
      const i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
      if (d[i + 3] > 128 && r >= g && r > b + 15 && Math.max(r, g, b) - Math.min(r, g, b) < 90) pts.push([x, y]);
    }
    const toes = pts.filter(([, y]) => y <= ay + 0.03 * h), left = toes.filter(([x]) => x < ax).length;
    out[k] = { anchor: [+(ax / w).toFixed(3), +(ay / h).toFixed(3)], n: toes.length, leftShare: toes.length ? +(left / toes.length).toFixed(2) : 0, low: pts.length ? +((Math.max(...pts.map((p) => p[1])) - ay) / h).toFixed(3) : null };
  }
  return out;
}, [kinds, roost]);

export const tests = [
  {
    name: 'W6-S4-05: each peafowl image is anchored where its feet stand, so George stands on his shadow',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { day: yd('sp', 12), at: 'welcomeFront', time: 720, weather: 'clear' });
      await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded >= s.artTotal; }, null, { timeout: 20000 });
      const feet = await feetAt(t, ['peacock', 'peacock-fan', 'peahen']);
      t.log(JSON.stringify(feet));
      for (const [k, f] of Object.entries(feet)) {
        t.expect(f.n >= 150, `${k}: leg and toe pixels lie just above the anchor ${f.anchor} (${f.n})`);
        t.expect(f.leftShare >= 0.3 && f.leftShare <= 0.7, `${k}: the anchor sits between the two feet (${f.leftShare} of the toe pixels on its left)`);
        t.expect(f.low != null && f.low >= -0.01 && f.low <= 0.045, `${k}: the lowest toe is at the anchor, nothing of the feet hangs below it (${f.low} of the height)`);
      }
      const roost = await t.page.evaluate(() => { const PA = window.__gwScene.painted; return ['peacock', 'peahen'].map((k) => { const s = PA.animalSprite(k, 'left', 100, 1); return [+(-s.ox / s.c.width).toFixed(2), +(-s.oy / s.c.height).toFixed(2), s.flip]; }); });
      t.equal(roost, [[0.5, 1, true], [0.5, 1, true]], 'roosting birds keep the centre-bottom anchor on their tree');
      // George at noon on the plaza, standing and fanning: shadow and feet in one place (shots for the eye).
      for (const [mode, face] of [['idle', 'right'], ['fan', 'left']]) {
        const last = await t.page.evaluate(([mode, face]) => {
          const gm = window.__gwApp.gm, S = gm.S, g0 = S.peafowl.find((b) => b.id === 'george');
          for (const b of S.peafowl) if (b !== g0) { b.x = 1; b.y = 1; }
          Object.assign(g0, { x: 85.5, y: 49.6, mode, face, t: 99 }); window.__gwScene.snapCamera(gm); window.__game.act('render');
          return window.__gwScene.R.peafowlLast.george;
        }, [mode, face]);
        t.expect(last && last.painted, `George is drawn from his painted ${mode} image`);
        await t.shot(`w4-b16-george-${mode}`, { wait: false });
      }
    },
  },
];
