// Wave 4 batch W4-B04 regression tests (WF-2 concept constraints).
// W2-S2-03: the Sugg model train halted by leaves on G.RAIL shows a marigold inspection pennant ('?', the WF-2
// §3.2 #2 inspection grammar) over its locomotive while leaves are still on the rails; a running train shows none.
// W2-S2-02: the 55-degree two-tone silhouette test sheet. The keeper's single-tint khaki shirt and dark trousers
// (built in W2-B12, c82cbe7) stay apart from Ruth Okafor's #3a6a3a uniform and from spring grass, pine straw and
// snow, measured as CIE76 colour differences against what the game really renders around the keeper.
// W2-S5-14 / W2-S5-15 guards: no OS emoji on the HUD buttons (each keeps its accessible name), and only the four
// active font families are bundled.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { garden, yd } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (f) => import(pathToFileURL(path.join(ROOT, 'src', 'js', f)).href);

// sRGB hex or [r,g,b] -> CIE L*a*b* (D65), and the CIE76 difference.
const toRgb = (c) => (Array.isArray(c) ? c : [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
function lab(c) {
  const [r, g, b] = toRgb(c).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), Y = f(r * 0.2126 + g * 0.7152 + b * 0.0722), Z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
const dE = (a, b) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };

// Marigold (#f4c542, LIGHTING_CONFIG.beacons.inspectFill) pixels in a box around the halted locomotive's pennant.
const pennantPixels = (t) => t.page.evaluate(() => {
  const gm = window.__gwApp.gm, sc = window.__gwScene, R = sc.R, tr = gm.train;
  const p = ((tr.pos % 20) + 20) % 20; // sim.trainPoint(tr.pos)
  const h = p < 6 ? { x: 77.5 + p, y: 32.5 } : p < 10 ? { x: 83.5, y: 32.5 + (p - 6) } : p < 16 ? { x: 83.5 - (p - 10), y: 36.5 } : { x: 77.5, y: 36.5 - (p - 16) };
  window.__game.act('render');
  const cx = Math.round((h.x + 0.5 - R.cam.x) * R.u), cy = Math.round((h.y - 0.85 - R.cam.y) * R.u), r = Math.ceil(R.u * 0.4);
  const d = R.canvas.getContext('2d').getImageData(cx - r, cy - r, 2 * r, 2 * r).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 244) + Math.abs(d[i + 1] - 197) + Math.abs(d[i + 2] - 66) < 30) n++;
  return { n, box: 4 * r * r, blocked: tr.blocked, leaves: tr.leaves, speed: tr.speed };
});

// A tile of ground type `gv` whose neighbourhood (5x6, or 3x4 for the narrow beds) is all that type (so only that ground, and what grows on it, is
// around the keeper), the keeper placed on it facing down, Ruth Okafor one tile to the east, everyone else away.
const stage = (t, gv, rr = 2) => t.page.evaluate(([gv, rr]) => {
  const gm = window.__gwApp.gm, w = gm.world, S = gm.S, Wd = 120;
  let spot = null;
  for (let y = 8; y < 84 && !spot; y++) for (let x = 6; x < 112 && !spot; x++) {
    let ok = true;
    for (let dy = -rr; dy <= rr && ok; dy++) for (let dx = -rr; dx <= rr + 1 && ok; dx++) if (w.g[(y + dy) * Wd + x + dx] !== gv) ok = false;
    if (ok) spot = { x, y };
  }
  if (!spot) return null;
  S.player.x = spot.x + 0.5; S.player.y = spot.y + 0.9; S.player.face = 'down'; S.player.moving = false;
  for (const [id, n] of Object.entries(S.npcs)) { if (id === 'ruth') { n.hidden = false; n.x = spot.x + 1.5; n.y = spot.y + 0.9; n.face = 'down'; } else { n.x = 2; n.y = 2; } }
  S.visitors.length = 0; S.peafowl.forEach((b) => { b.x = 3; b.y = 3; });
  window.__gwScene.R.hover = null;
  window.__gwScene.snapCamera(gm);
  window.__game.act('render');
  // Mean colour of the ground west of the keeper (a ring segment 0.75..1.4 tiles from the keeper's middle).
  const R = window.__gwScene.R, u = R.u, px = (S.player.x - R.cam.x) * u, py = (S.player.y - 0.6 - R.cam.y) * u;
  const d = R.canvas.getContext('2d').getImageData(0, 0, R.canvas.width, R.canvas.height).data, Wc = R.canvas.width;
  let r = 0, g = 0, b = 0, n = 0;
  for (let yy = Math.round(py - 1.4 * u); yy <= py + 1.4 * u; yy += 2) for (let xx = Math.round(px - 1.4 * u); xx <= px; xx += 2) {
    const dd = Math.hypot(xx - px, yy - py);
    if (dd < 0.75 * u || dd > 1.4 * u) continue;
    const i = (Math.round(yy) * Wc + Math.round(xx)) * 4;
    r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
  }
  return { spot, bg: [Math.round(r / n), Math.round(g / n), Math.round(b / n)], n, look: window.__gwScene.KEEPER_LOOK, hat: S.player.hatColor };
}, [gv, rr]);

export const tests = [
  {
    name: 'W2-S2-03: a model train halted by rail leaves shows a marigold inspection pennant; a running or cleared train shows none',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 5, at: 'trainYard', time: 720 });
      await t.waitForStable();
      await t.game('setState', { leaves: {} });
      await t.game('step', 20);
      const run0 = await pennantPixels(t);
      t.expect(!run0.blocked && run0.speed > 0.02, `the train runs on clear rails (speed ${run0.speed})`);
      t.equal(run0.n, 0, 'a running train has no pennant');

      await t.game('setState', { leaves: { '80,36': 2, '81,36': 2 } });
      for (let i = 0; i < 40; i++) if ((await t.game('step', 2)).train.speed === 0) break; // paused game: wait on state
      const halt = await pennantPixels(t);
      t.log(`halted: ${halt.n} marigold px of ${halt.box} in the pennant box (leaves on rails ${halt.leaves})`);
      t.expect(halt.blocked && halt.leaves > 0, 'leaves on G.RAIL halt the train');
      t.expect(halt.n >= 12, `the halted train shows the marigold inspection pennant (${halt.n} px)`);
      await t.shot('w4-b04-train-halted');

      // Same frame and camera, leaves gone but the block not yet lifted (the closed-hours case): no pennant.
      await t.page.evaluate(() => { const gm = window.__gwApp.gm; gm.S.leaves = {}; gm.train.leaves = 0; });
      const cleared = await pennantPixels(t);
      t.equal(cleared.n, 0, 'no pennant once the rails are clear, even before the train restarts');
    },
  },
  {
    name: "W2-S2-02: two-tone silhouette sheet, the keeper's khaki and slate stay apart from Ruth's #3a6a3a uniform and from grass, pine straw and snow",
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const { PEOPLE } = await imp('sim/data.js');
      const ruth = PEOPLE.ruth.look;
      const sheet = [];
      for (const [label, day, weather, gv, rr] of [['spring lawn', yd('sp', 10), undefined, 13, 2], ['pine-straw bed', yd('su', 6), undefined, 15, 1], ['snow', yd('wi', 4), 'snow', 13, 2]]) {
        await garden(t, { seed: 7, day, time: 720, weather, at: 'gate' });
        await t.waitForStable();
        await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded >= s.artTotal; }, null, { timeout: 20000 });
        const st = await stage(t, gv, rr);
        t.expect(!!st, `found an open ${label} patch to stand on`);
        if (!st) continue;
        const L = st.look;
        const row = { label, bg: st.bg, shirt: dE(L.shirt, st.bg), pants: dE(L.pants, st.bg) };
        sheet.push(row);
        t.log(`${label} @${st.spot.x},${st.spot.y}: ground rgb(${st.bg}) · ΔE76 shirt ${row.shirt.toFixed(1)} · trousers ${row.pants.toFixed(1)}`);
        // Two tones: at least one of the keeper's two big areas stands well clear of the ground (ΔE76 >= 40),
        // and the other is no camouflage (>= 15).
        t.expect(Math.max(row.shirt, row.pants) >= 40 && Math.min(row.shirt, row.pants) >= 15, `keeper reads on ${label} (shirt ${row.shirt.toFixed(1)}, trousers ${row.pants.toFixed(1)})`);
        await t.shot(`w4-b04-silhouette-${label.replace(/\W+/g, '-')}`);
      }
      const look = await t.page.evaluate(() => window.__gwScene.KEEPER_LOOK);
      const dRuth = dE(look.shirt, ruth.shirt), dTwo = dE(look.shirt, look.pants);
      t.log(`keeper shirt ${look.shirt} vs Ruth ${ruth.shirt}: ΔE76 ${dRuth.toFixed(1)}; shirt vs trousers ${look.pants}: ΔE76 ${dTwo.toFixed(1)}; cap ${look.hatColor} vs Ruth's brim hat ${ruth.hatColor}: ΔE76 ${dE(look.hatColor, ruth.hatColor).toFixed(1)}`);
      t.expect(dRuth >= 40, `keeper shirt is clearly not Ruth's uniform (ΔE76 ${dRuth.toFixed(1)} >= 40)`);
      t.expect(dTwo >= 40, `shirt and trousers are two distinct tones (ΔE76 ${dTwo.toFixed(1)} >= 40)`);
      t.expect(look.hat !== ruth.hat, `keeper's ${look.hat} and Ruth's ${ruth.hat} differ in silhouette`);
      const { newGame } = await imp('sim/sim.js');
      const hc = newGame({ seed: 7 }).S.player.hatColor;
      t.expect(dE(hc, ruth.shirt) >= 40, `a new game's cap ${hc} is not Ruth's green (ΔE76 ${dE(hc, ruth.shirt).toFixed(1)})`);
    },
  },
  {
    name: 'W2-S5-14 guard: the HUD buttons carry no OS emoji and keep their accessible names',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 5, at: 'gate', time: 720 });
      await t.waitForStable();
      const btns = await t.page.evaluate(() => [...document.querySelectorAll('#hud .hbtn')].map((b) => ({ text: b.textContent, name: b.getAttribute('aria-label'), title: b.title, svg: !!b.querySelector('svg[aria-hidden="true"]') })));
      t.equal(btns.length, 3, 'three HUD buttons (Journal, Pack, Menu)');
      for (const b of btns) {
        t.expect(!/\p{Extended_Pictographic}|☰/u.test(b.text), `HUD button "${b.name}" has no OS emoji (text "${b.text}")`);
        t.expect(b.svg, `HUD button "${b.name}" draws its icon as a hidden inline SVG`);
        t.expect(!!b.name && !!b.title, `HUD button keeps its accessible name "${b.name}" and title "${b.title}"`);
      }
    },
  },
  {
    name: 'W2-S5-15 guard: only the four active font families ship (no IM Fell English, Righteous or Alegreya)',
    node: true,
    async run(t) {
      const css = fs.readFileSync(path.join(ROOT, 'assets', 'fonts.css'), 'utf8');
      const fams = [...new Set([...css.matchAll(/font-family:"([^"]+)"/g)].map((m) => m[1]))].sort();
      t.equal(fams, ['Josefin Sans', 'Nunito Sans', 'Outfit', 'Playfair Display'], 'fonts.css bundles exactly the four active families');
      const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
      t.expect(!/IM Fell|Righteous|Alegreya/.test(html), 'the built page names no legacy farm-sim font');
      const tool = fs.readFileSync(path.join(ROOT, 'tools', 'check-file-url.mjs'), 'utf8');
      t.expect(/4 families/.test(tool) && !/IM Fell|Righteous|Alegreya/.test(tool), 'tools/check-file-url.mjs checks the four active families only');
    },
  },
];
