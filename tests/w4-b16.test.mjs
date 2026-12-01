// Wave 4 batch W4-B16 regression tests (WF-6 visual_world_clarity).
// W6-S4-05: the building footings are already soft elliptical / rounded AO (e455f2f W3-S2-02; tests/w2-b07 guards the
// snowy Garvan Pavilion). Built here: each painted peafowl image is drawn from the point its feet stand on
// (painted.js ANIMAL_FOOT), not from its centre-bottom, which on George's walking image is the tip of his trailing
// tail; so his feet stand on the blob shadow drawn at his position. Roosting birds keep their centre-bottom anchor.
// W6-S4-07: pine straw, gravel and forest floor step back: each texture is pulled toward its own mean colour
// (SURFACE_SHADER_CONFIG.terrain.<ground>.calm, under the tint, skipped where snow covers the forest and beds), so its
// local contrast drops by about a third; fallen leaves and paper litter get a soft grounding
// shadow (weeds and dog mess already had shadows and outlines, W2-B13); tulips sit at deterministic per-tile offsets of the 5-flower
// layout (5 layouts, picked by noise(x, y)), so the beds stop repeating one tile. CD-WF2-02 (meadow wildflowers, snow
// tufts) is untouched: tests/w4-b07 hashes their source, and the evidence fingerprints show the frames unchanged.
// W6-S4-06: the subtitle already sat in a dark-pine ribbon (e2259b5 W3-B07, >= 7:1, tests/w3-b07). Built here: a deeper,
// wider soft scrim behind the wordmark and a tight dark halo in its text-shadow, so the letters separate from the
// sunlit chapel lattice, sky and foliage at every size (a little deeper below 385 px wide or 521 px tall, where the
// block hugs the letters), while the chapel stays visible around the brand block.
import { garden, yd } from './helpers.mjs';

// Leg and toe pixels (opaque, warm grey-brown, not the green, blue or gold of the tail) of an animal sprite near its anchor.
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

// The ground before this batch (84dcb14, same tiles, same measure): colour spread of a bare tile (RMS CIE76 to its mean)
// and, per task, its contrast energy: the CIE76 of every pixel the task changes against the same pixel of the bare tile,
// summed, divided by that spread and the tile's pixel count (x100), so a grounding shadow counts and a busy ground weighs.
const BEFORE = { BED: { std: 8.69, weed: 52.7, leaves: 13.94, dog: 28.28, paper: 14.7 }, GRAVEL: { std: 6.29, weed: 65.05, leaves: 43.12, dog: 30.32, paper: 15.7 }, FOREST: { std: 9, weed: 42.57, leaves: 28.17, dog: 20.86, paper: 12.4 } };
// In-page: tiles whose 8 neighbours share the ground (no tulip bed among them). The tile's terrain is copied from its baked
// chunk (no sprites, no canopy) and each task is drawn on a copy with the game's own garden.js drawers.
const GROUND_FN = ({ grounds, per }) => {
  const gm = window.__gwApp.gm, S = gm.S, sc = window.__gwScene, R = sc.R, GA = sc.garden, W = 120, g = gm.world.g;
  const lab = (r, gg, b) => { const f = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; const R0 = f(r), G0 = f(gg), B0 = f(b); const X = (0.4124 * R0 + 0.3576 * G0 + 0.1805 * B0) / 0.95047, Y = 0.2126 * R0 + 0.7152 * G0 + 0.0722 * B0, Z = (0.0193 * R0 + 0.1192 * G0 + 0.9505 * B0) / 1.08883; const q = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); return [116 * q(Y) - 16, 500 * (q(X) - q(Y)), 200 * (q(Y) - q(Z))]; };
  const free = (x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].every(([i, j]) => { const k = (x + i) + ',' + (y + j); return !S.beds[k] && !gm.tulipTiles.includes(k) && g[(y + j) * W + x + i] === g[y * W + x]; });
  const FALL = ['#c8642a', '#d8a040', '#9a4a2a', '#b8782a'];
  const TASKS = { weed: (c, x, y, u) => GA.drawWeeds(c, x, y, 1, u), leaves: (c, x, y, u) => GA.drawLeaves(c, x, y, 1, u, 'fa'), leavesFlat: (c, x, y, u) => GA.drawLeaves(c, x, y, 1, u, 'fa', FALL), dog: (c, x, y, u) => GA.drawLitter(c, x, y, 'dog', u), paper: (c, x, y, u) => GA.drawLitter(c, x, y, 'cup', u) };
  const out = {};
  for (const [nm, v] of Object.entries(grounds)) {
    const list = []; for (let y = 4; y < 86 && list.length < per; y++) for (let x = 4; x < 116 && list.length < per; x++) if (g[y * W + x] === v && free(x, y) && list.every(([a, b]) => Math.abs(a - x) + Math.abs(b - y) > 5)) list.push([x, y]);
    const acc = { tiles: list.length, std: 0 }; for (const k of Object.keys(TASKS)) acc[k] = 0;
    for (const [x, y] of list) {
      window.__game.act('teleport', x, y, 'down'); sc.snapCamera(gm); window.__game.act('render');
      const cx = Math.floor(x / 16), cy = Math.floor(y / 16), u = R.cu, key = [...R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|${u}|`) && k.endsWith('|0'));
      const n = Math.round(u), base = R.chunks.get(key).getContext('2d').getImageData(Math.round((x - cx * 16) * u), Math.round((y - cy * 16) * u), n, n);
      const gl = []; for (let i = 0; i < base.data.length; i += 4) gl.push(lab(base.data[i], base.data[i + 1], base.data[i + 2]));
      const m = [0, 1, 2].map((c) => gl.reduce((s, q) => s + q[c], 0) / gl.length);
      const std = Math.sqrt(gl.reduce((s, q) => s + (q[0] - m[0]) ** 2 + (q[1] - m[1]) ** 2 + (q[2] - m[2]) ** 2, 0) / gl.length); acc.std += std / list.length;
      for (const [task, draw] of Object.entries(TASKS)) {
        const c = document.createElement('canvas'); c.width = c.height = n; const cg = c.getContext('2d'); cg.putImageData(base, 0, 0);
        cg.save(); cg.beginPath(); cg.rect(0, 0, n, n); cg.clip(); cg.translate(-x * u, -y * u); draw(cg, x, y, u); cg.restore();
        const d = cg.getImageData(0, 0, n, n).data; let sum = 0, cnt = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - base.data[i]) + Math.abs(d[i + 1] - base.data[i + 1]) + Math.abs(d[i + 2] - base.data[i + 2]) > 18) { const q = lab(d[i], d[i + 1], d[i + 2]), o = gl[i / 4]; sum += Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]); cnt++; }
        acc[task] += sum / (std * n * n) * 100 / list.length;
      }
    }
    for (const k of Object.keys(acc)) acc[k] = +acc[k].toFixed(2);
    out[nm] = acc;
  }
  // Paper litter's own grounding shadow: soft dark translucent pixels round 6 pieces drawn on a clear canvas.
  { const u = Math.round(R.cu), c = document.createElement('canvas'); c.width = c.height = u; const cg = c.getContext('2d'); let sh = 0;
    for (let k = 0; k < 6; k++) { cg.clearRect(0, 0, u, u); cg.save(); cg.translate(-k * u, -k * u); GA.drawLitter(cg, k, k, 'cup', u); cg.restore();
      const d = cg.getImageData(0, 0, u, u).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 45 && d[i + 3] < 160 && d[i] <= 40 && d[i + 1] <= 40 && d[i + 2] <= 40) sh++; }
    out.paperShadow = sh; }
  return out;
};

// The Title's wordmark and subtitle against what is behind them. Three screenshots: as shown; text and its shadow
// hidden (the backdrop: vista, scrim, ribbon); text in magenta without shadow (the glyph mask). under = the glyph
// colour against the backdrop pixel under each glyph pixel; halo = against the pixels 2 CSS px outside the glyphs as
// shown (the scrim plus the text-shadow halo, which is what separates each letter from the chapel and sky).
// dark = share of the viewport the brand block darkens by more than 8 levels (scrim and ribbon on vs off).
async function titleLegibility(t) {
  const snap = async () => t.page.evaluate(async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); window.__w4b16 = window.__w4b16 || []; window.__w4b16.push(x.getImageData(0, 0, c.width, c.height)); return window.__w4b16.length - 1; }, (await t.page.screenshot()).toString('base64'));
  const css = (s) => t.page.evaluate((s) => { let e = document.getElementById('w4b16css'); if (!e) { e = document.createElement('style'); e.id = 'w4b16css'; document.head.appendChild(e); } e.textContent = s; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, s);
  await t.page.evaluate(() => { window.__w4b16 = []; });
  const hide = '.title-wrap h1,.title-wrap .sub{color:transparent!important;text-shadow:none!important}';
  await css(''); await snap();
  await css(hide); await snap();
  await css('.title-wrap h1,.title-wrap .sub{color:#ff00ff!important;text-shadow:none!important}'); await snap();
  await css(hide + '.title-wrap .brand,.title-wrap .sub{background:none!important;box-shadow:none!important;border-color:transparent!important}'); await snap();
  await css('');
  return t.page.evaluate(() => {
    const [norm, back, mag, bare] = window.__w4b16, W = back.width, H = back.height, k = W / innerWidth;
    const lum = (r, g, b) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const inM = (x, y) => { const i = (y * W + x) * 4, m = mag.data, b = back.data; return m[i] > 200 && m[i + 1] < 90 && m[i + 2] > 200 && Math.abs(m[i] - b[i]) + Math.abs(m[i + 1] - b[i + 1]) + Math.abs(m[i + 2] - b[i + 2]) > 120; };
    const near = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < W && yy < H && inM(xx, yy)) return true; } return false; };
    const pct = (a, p) => +(a[Math.floor(a.length * p)] || 0).toFixed(2);
    const measure = (sel) => {
      const el = document.querySelector(sel), r = el.getBoundingClientRect(), L = lum(...getComputedStyle(el).color.match(/[\d.]+/g).map(Number));
      const x0 = Math.max(0, Math.floor(r.left * k)), y0 = Math.max(0, Math.floor(r.top * k)), x1 = Math.min(W, Math.ceil(r.right * k)), y1 = Math.min(H, Math.ceil(r.bottom * k)), rr = Math.max(2, Math.round(2 * k));
      const under = [], halo = [];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (y * W + x) * 4;
        if (inM(x, y)) { under.push(ratio(L, lum(back.data[i], back.data[i + 1], back.data[i + 2]))); continue; }
        const m = mag.data; if (m[i] > 120 && m[i + 2] > 120 && m[i + 1] < 160) continue;
        if (near(x, y, rr - 1) || !near(x, y, rr + 1)) continue;
        halo.push(ratio(L, lum(norm.data[i], norm.data[i + 1], norm.data[i + 2])));
      }
      under.sort((a, b) => a - b); halo.sort((a, b) => a - b);
      return { glyphPx: under.length, underP1: pct(under, 0.01), underMedian: pct(under, 0.5), haloPx: halo.length, haloP1: pct(halo, 0.01), haloP5: pct(halo, 0.05), haloWorst: pct(halo, 0) };
    };
    let dark = 0; for (let i = 0; i < back.data.length; i += 4) if ((bare.data[i] + bare.data[i + 1] + bare.data[i + 2]) - (back.data[i] + back.data[i + 1] + back.data[i + 2]) > 24) dark++;
    delete window.__w4b16;
    return { h1: measure('.title-wrap h1'), sub: measure('.title-wrap .sub'), dark: +(dark / (W * H)).toFixed(3) };
  });
}

// Measured before this batch (84dcb14), 99th percentile: the ring round the wordmark 1.27-2.48:1, under its letters
// 1.03-1.64:1 (5 of the 6 sizes under 1.6). After: 3.31-6.35:1 and 2.20-3.31:1; the brand block darkens 4-17% of the screen.
const TITLE_MIN = { halo: 3, bigHalo: 4, under: 2, dark: 0.2 };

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
  {
    name: 'W6-S4-07: pine straw, gravel and forest floor are calmer, and weeds, leaves and litter stand out more against them',
    viewports: ['desktop'],
    async run(t) {
      const cfg = await t.page.evaluate(() => { const T = window.__gwScene.SURFACE_SHADER.terrain; return { bed: T.bed.calm, gravel: T.gravel.calm, forest: T.forest.calm }; });
      t.equal(cfg, { bed: ['#a4572e', 0.35, 1], gravel: ['#958571', 0.3], forest: ['#70532a', 0.3, 1] }, 'calm: each texture eased toward its own mean colour (from the W4-B06 table); forest and beds skip it under snow');
      await garden(t, { day: yd('fa', 10), at: 'gate', time: 720, weather: 'clear' });
      await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded >= s.artTotal; }, null, { timeout: 20000 });
      const r = await t.page.evaluate(GROUND_FN, { grounds: { BED: 15, GRAVEL: 18, FOREST: 1 }, per: 6 });
      t.log(JSON.stringify(r));
      t.expect(r.paperShadow >= 60, `paper litter casts a soft grounding shadow (${r.paperShadow} shadow pixels round 6 pieces)`);
      for (const [nm, b] of Object.entries(BEFORE)) {
        const a = r[nm];
        t.expect(a.tiles >= 2, `${nm}: ${a.tiles} bare tiles measured`);
        t.expect(a.std <= b.std * 0.8, `${nm}: local contrast of the ground drops by at least a fifth (${b.std} -> ${a.std})`);
        for (const k of ['weed', 'dog', 'paper', 'leaves']) t.expect(a[k] >= b[k] * 1.2, `${nm}: ${k} stands out at least 1.2x more against the ground (${b[k]} -> ${a[k]})`);
        t.expect(a.leaves >= a.leavesFlat * 1.05, `${nm}: the leaf shadow adds separation on the same ground (${a.leavesFlat} flat -> ${a.leaves})`);
      }
    },
  },
  {
    name: 'W6-S4-07: tulips sit at deterministic per-tile offsets of the old 5-flower layout; the string-line colours do not move',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { day: yd('sp', 6), at: 'gate', time: 720, weather: 'clear' });
      await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded >= s.artTotal; }, null, { timeout: 20000 });
      const r = await t.page.evaluate(() => {
        const GA = window.__gwScene.garden, u = 120, L = { stage: 'bloom', col: '#ff00ff' }, base = [[0.2, 0.35], [0.55, 0.32], [0.8, 0.38], [0.35, 0.7], [0.7, 0.72]];
        // Each flower's magenta cup centroid, in tile units, for a tile's sprite (sprite top is 1.05u above the tile's bottom).
        const cups = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, pts = [];
          for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if (d[i + 3] > 200 && d[i] > 200 && d[i + 1] < 60 && d[i + 2] > 200) pts.push([x, y]); }
          const cl = base.map(() => [0, 0, 0]); for (const [x, y] of pts) { let bi = 0, bd = 1e9; base.forEach(([bx, by], k) => { const e = (x / u - bx) ** 2 + (y / u - (1.05 - 0.08 - (1 - by) * 0.55 - 0.13)) ** 2; if (e < bd) { bd = e; bi = k; } }); cl[bi][0] += x; cl[bi][1] += y; cl[bi][2]++; }
          return cl.map(([sx, sy, n]) => (n ? [+(sx / n / u).toFixed(3), +(sy / n / u).toFixed(3)] : null)); };
        const gm = window.__gwApp.gm, tiles = gm.tulipTiles.map((k) => k.split(',').map(Number));
        const sig = new Map(); let same = true, maxOff = 0, missing = 0;
        const ref = cups(GA.bedSprite({ stage: 'bloom', col: '#ff00ff' }, u, -1000, -1000).c);
        for (const [x, y] of tiles) {
          const a = GA.bedSprite(L, u, x, y), b = GA.bedSprite(L, u, x, y);
          if (a.c !== b.c) same = false;
          const p = cups(a.c); if (p.some((q) => !q)) { missing++; continue; }
          sig.set(JSON.stringify(p), (sig.get(JSON.stringify(p)) || 0) + 1);
        }
        // offsets of every variant against the layout's mean position of each flower
        const all = [...sig.keys()].map((k) => JSON.parse(k)); const mean = base.map((_, k) => [0, 1].map((c) => all.reduce((s, p) => s + p[k][c], 0) / all.length));
        for (const p of all) p.forEach((q, k) => { maxOff = Math.max(maxOff, Math.hypot(q[0] - mean[k][0], q[1] - mean[k][1])); });
        // order of the five flowers kept: three back, two front, left to right
        const order = all.every((p) => p[0][0] < p[1][0] && p[1][0] < p[2][0] && p[3][0] < p[4][0] && Math.max(p[0][1], p[1][1], p[2][1]) < Math.min(p[3][1], p[4][1]));
        return { tiles: tiles.length, variants: sig.size, same, missing, maxOff: +maxOff.toFixed(3), order, ref };
      });
      t.log(JSON.stringify(r));
      t.expect(r.same, 'a tile always gets the same cached sprite (deterministic)');
      t.equal(r.missing, 0, 'every variant still draws all five tulips');
      t.expect(r.variants >= 4, `bed tiles show ${r.variants} different tulip layouts, not one repeated tile (${r.tiles} tiles)`);
      t.expect(r.maxOff > 0.02 && r.maxOff <= 0.12, `each tulip moves at most an eighth of a tile from its place (${r.maxOff})`);
      t.expect(r.order, 'every layout keeps three tulips behind and two in front, left to right, so the rows still read');
      await t.shot('w4-b16-tulips-y1', { wait: false });
    },
  },
  {
    name: 'W6-S4-06: the Title wordmark and subtitle read over the brightest chapel, sky and foliage pixels at every size',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const sizes = t.viewport === 'mobile' ? [[390, 844], [844, 390], [320, 568]] : [[1280, 800], [1920, 1080], [2560, 1080]];
      for (const [w, h] of sizes) {
        await t.page.setViewportSize({ width: w, height: h });
        await t.page.waitForFunction(([w2]) => { const a = window.__gwApp, v = document.getElementById('view'); return a && a.lastRenderTitle && a.titleArt && Math.abs(v.getBoundingClientRect().width - w2) < 1 && document.querySelector('.title-wrap h1'); }, [w], { timeout: 10000 });
        await t.page.evaluate(() => document.fonts.ready); await t.waitFrames(3);
        const r = await titleLegibility(t);
        t.log(`${w}x${h}: ${JSON.stringify(r)}`);
        const big = (w >= 390 && h >= 800) || w >= 1280;
        t.expect(r.h1.glyphPx > 2000 && r.h1.haloPx > 2000, `${w}x${h}: wordmark glyphs and their surround measured (${r.h1.glyphPx}, ${r.h1.haloPx})`);
        t.expect(r.h1.haloP1 >= (big ? TITLE_MIN.bigHalo : TITLE_MIN.halo), `${w}x${h}: the wordmark against its surround: 99% of the ring 2 px around the letters is >= ${big ? TITLE_MIN.bigHalo : TITLE_MIN.halo}:1 (${r.h1.haloP1}, worst ${r.h1.haloWorst})`);
        t.expect(r.h1.underP1 >= TITLE_MIN.under, `${w}x${h}: the scrim under the letters keeps 99% of them >= ${TITLE_MIN.under}:1 over the brightest vista pixels (${r.h1.underP1})`);
        t.expect(r.sub.underP1 >= 7 && r.sub.haloP1 >= 7, `${w}x${h}: the subtitle ribbon still keeps >= 7:1 (${r.sub.underP1}, halo ${r.sub.haloP1})`);
        t.expect(r.dark <= TITLE_MIN.dark, `${w}x${h}: the brand block darkens ${Math.round(r.dark * 100)}% of the screen (<= ${Math.round(TITLE_MIN.dark * 100)}%), so the chapel stays in view`);
        if (w === 390 || w === 844 || w === 320 || w === 1280) await t.shot(`w4-b16-title-${w}x${h}`, { wait: false });
      }
    },
  },
];
