// Wave 4 batch W4-B21 regression tests (WF-3 modular_economy).
// W3-S4-02: horizontal flips are applied when a sprite is drawn (ctx.scale(-1, 1) in scene.js drawSp/silShadow), never
// baked into a second cached bitmap. Flipped trees, flipped rocks and benches, right-facing people and left-facing
// peafowl share the canvas (and the sun-shadow silhouette) of their unflipped twin; d28ea00 (W2-B16, W3-P-N03) built
// that and tests/w2-b16 pins it per sprite. This batch removes the last pre-mirrored bitmap code: sprites.js composeCell()
// no longer bakes a mirrored copy for face 'right' (no game path asked for one since d28ea00; personSprite composes the
// left cell and mirrors it at draw time). clearArt() also empties the icon data-URL cache (7410a4e), and the HUD's icons
// come back the same when it is rebuilt.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { garden, yd } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artReady = (t) => t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded >= s.artTotal; }, null, { timeout: 20000 });

// In-page: stands the keeper (facing right) where the most flipped trees and props are in view, puts 16 visitors round
// him facing every way and two peafowl of one kind facing left and right, then renders one frame from an empty art cache while
// recording every canvas the game creates and every negative ctx.scale() (a draw-time mirror). Then it looks for a
// baked mirror: two created bitmaps of one size where one is the other flipped left to right but not the same image.
const MIRROR_FN = () => {
  const gm = window.__gwApp.gm, S = gm.S, sc = window.__gwScene, R = sc.R, A = window.__gwArt, PA = sc.painted, W = 120;
  const flipped = (o, x, y) => (o.t === 'tree' ? (Math.abs(x * 5 + y * 3) & 1) === 1 : (o.t === 'rock' ? PA.rockTransform(x, y).flip : o.t === 'bench' && (Math.abs(x + y) & 1) === 1));
  const things = [...Object.entries(S.objs)].map(([k, o]) => { const [x, y] = k.split(',').map(Number); return { o, x, y }; })
    .concat(gm.world.fixed.map((f) => ({ o: f, x: f.x, y: f.y }))).filter(({ o }) => o && (o.t === 'tree' || o.t === 'rock' || o.t === 'bench'));
  let best = null;
  for (let y = 6; y < 84; y++) for (let x = 6; x < 114; x++) {
    if (window.__game.act('blocked', x, y)) continue;
    let tr = 0, pr = 0;
    for (const { o, x: ox, y: oy } of things) if (Math.abs(ox - x) <= 6 && Math.abs(oy - y) <= 3 && flipped(o, ox, oy)) { if (o.t === 'tree') tr++; else pr++; }
    const sc0 = Math.min(tr, 6) + Math.min(pr, 3) * 2;
    if (!best || sc0 > best.s) best = { x, y, s: sc0, tr, pr };
  }
  window.__game.act('teleport', best.x, best.y, 'right');
  const px = S.player.x, py = S.player.y, dirs = ['down', 'up', 'left', 'right'];
  S.visitors = Array.from({ length: 16 }, (_, i) => ({ id: i, x: px + ((i % 4) - 1.5) * 0.9, y: py + (Math.floor(i / 4) - 1.5) * 0.7, face: dirs[i % 4], moving: false, dog: false, emoteT: 0, emote: '' }));
  // Two birds of one kind (the same image) facing opposite ways: a baked flip would leave a mirrored twin.
  S.peafowl.slice(0, 2).forEach((b, i) => { b.x = px + (i ? 2.2 : -2.2); b.y = py + 0.6; b.mode = 'walk'; b.sex = S.peafowl[0].sex; b.face = i ? 'right' : 'left'; });
  sc.snapCamera(gm);
  const made = [], ce = Document.prototype.createElement, P = CanvasRenderingContext2D.prototype, scale0 = P.scale;
  let neg = 0;
  document.createElement = function (tag, ...a) { const el = ce.call(this, tag, ...a); if (String(tag).toLowerCase() === 'canvas') made.push(el); return el; };
  P.scale = function (x, y) { if (x < 0) neg++; return scale0.call(this, x, y); };
  try { A.clearArt(); R.chunks.clear(); window.__game.act('render'); } finally { delete document.createElement; P.scale = scale0; }
  // What the frame shows: flipped trees and props in view, right-facing visitors, the left-facing peafowl.
  const v = document.getElementById('view').getBoundingClientRect(), vw = v.width / R.ts, vh = v.height / R.ts;
  const inView = (x, y) => x >= R.cam.x - 1 && x <= R.cam.x + vw + 1 && y >= R.cam.y - 1 && y <= R.cam.y + vh + 2;
  const shown = { trees: 0, flippedTrees: 0, flippedProps: 0 };
  for (const { o, x, y } of things) if (inView(x, y)) { if (o.t === 'tree') { shown.trees++; if (flipped(o, x, y)) shown.flippedTrees++; } else if (flipped(o, x, y)) shown.flippedProps++; }
  shown.rightVisitors = S.visitors.filter((p) => p.face === 'right' && inView(p.x, p.y)).length;
  shown.leftPeafowl = S.peafowl.filter((b) => b.face === 'left' && inView(b.x, b.y)).length;
  shown.rightPeafowl = S.peafowl.filter((b) => b.face === 'right' && b.sex === S.peafowl[0].sex && inView(b.x, b.y)).length;
  // Baked mirrors among the bitmaps created for this frame (the terrain chunks are left out: same size, never mirrored).
  const info = made.filter((c) => c.width > 2 && c.height > 2 && c.width * c.height <= 300000).map((c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, col = new Float64Array(c.width);
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) col[x] += d[(y * c.width + x) * 4 + 3];
    return { w: c.width, h: c.height, d, col };
  });
  const groups = new Map();
  for (const it of info) { const k = it.w + 'x' + it.h; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
  const diff = (a, b, w, h, mirror) => { let s = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, j = (y * w + (mirror ? w - 1 - x : x)) * 4; s += Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]) + Math.abs(a[i + 3] - b[j + 3]); } return s / (w * h * 4); };
  const pairs = [];
  for (const list of groups.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], w = a.w, h = a.h; let s = 0, tot = 0;
    for (let x = 0; x < w; x++) { s += Math.abs(a.col[x] - b.col[w - 1 - x]); tot += a.col[x]; }
    if (!tot || s / tot > 0.05) continue;
    const m = diff(a.d, b.d, w, h, true); if (m > 1.5) continue;
    const same = diff(a.d, b.d, w, h, false); if (same < 4) continue;
    pairs.push(`${w}x${h} (mirror diff ${m.toFixed(2)}, plain diff ${same.toFixed(2)})`);
  }
  return { at: best, shown, created: made.length, compared: info.length, cache: A.artCacheStats(), neg, pairs };
};

export const tests = [
  {
    name: 'W3-S4-02: composeCell() bakes no mirrored copy for a right-facing cell; the caller mirrors the left cell when it draws',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { day: yd('su', 6), at: 'gate', time: 700 });
      await artReady(t);
      // The game's own sprites.js (the bundle keeps composeCell private), run on the atlases the page has loaded.
      const src = fs.readFileSync(path.join(ROOT, 'src', 'js', 'render', 'sprites.js'), 'utf8').replace(/^export /gm, '');
      const r = await t.page.evaluate((src) => {
        const composeCell = new Function(src + '\nreturn composeCell;')();
        const I = window.__gwScene.artState.imgs, imgs = { trousers: I.get('chars-trousers'), dress: I.get('chars-dress'), overlay: I.get('chars-overlay') };
        const look = window.__gwScene.KEEPER_LOOK, skin = '#c58c5a';
        const ce = Document.prototype.createElement; let n = 0;
        document.createElement = function (tag, ...a) { if (String(tag).toLowerCase() === 'canvas') n++; return ce.call(this, tag, ...a); };
        const out = {};
        try {
          composeCell(imgs, look, skin, 'down', 'idle');
          for (const face of ['left', 'right']) { n = 0; const c = composeCell(imgs, look, skin, face, 'walk1'); out[face] = { n, w: c.width, h: c.height, d: Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data) }; }
        } finally { delete document.createElement; }
        let same = 0, ink = 0; const L = out.left.d, Rr = out.right.d;
        for (let i = 0; i < L.length; i++) if (L[i] === Rr[i]) same++;
        for (let i = 3; i < L.length; i += 4) if (L[i] > 0) ink++;
        return { left: out.left.n, right: out.right.n, same, len: L.length, ink, size: [out.right.w, out.right.h] };
      }, src);
      t.expect(r.ink > 1000, `the composed cell has the keeper on it (${r.ink} opaque pixels)`);
      t.equal(r.left, 2, `a left-facing cell creates 2 canvases (layers and outline), got ${r.left}`);
      t.equal(r.right, r.left, `a right-facing cell creates no extra mirrored canvas (${r.right} vs ${r.left})`);
      t.equal(r.same, r.len, `the right-facing cell is the left cell, pixel for pixel (${r.same}/${r.len} bytes equal); it is mirrored when drawn`);
      t.equal(r.size, [128, 192], 'cell size stays 128x192');
    },
  },
  {
    name: 'W3-S4-02: a frame with flipped trees, flipped props, right-facing people and peafowl draws its mirrors at draw time and caches no mirrored bitmap',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('su', 6), at: 'gate', time: 700, weather: 'clear' });
      await artReady(t);
      const savedVis = await t.page.evaluate(() => JSON.stringify(window.__gwApp.gm.S.visitors));
      const r = await t.page.evaluate(MIRROR_FN);
      await t.page.evaluate((v) => { window.__gwApp.gm.S.visitors = JSON.parse(v); window.__game.act('render'); }, savedVis);
      t.log(`keeper at ${r.at.x},${r.at.y}; in view ${JSON.stringify(r.shown)}; ${r.created} canvases created, ${r.compared} compared; cache ${JSON.stringify(r.cache)}; ${r.neg} draw-time mirrors`);
      t.expect(r.shown.flippedTrees >= 2 && r.shown.trees >= 4, `the frame shows flipped and unflipped painted trees (${r.shown.flippedTrees} of ${r.shown.trees} flipped)`);
      t.expect(r.shown.flippedProps >= 1, `the frame shows a flipped rock or bench (${r.shown.flippedProps})`);
      t.expect(r.shown.rightVisitors >= 2 && r.shown.leftPeafowl >= 1, `right-facing visitors (${r.shown.rightVisitors}) and a left-facing peafowl (${r.shown.leftPeafowl}) are in view`);
      t.expect(r.shown.rightPeafowl >= 1, `a right-facing peafowl of the same kind is in view too (${r.shown.rightPeafowl})`);
      t.expect(r.neg >= r.shown.rightVisitors + r.shown.leftPeafowl + 1, `mirrors are drawn with a negative ctx.scale (${r.neg} calls)`);
      t.expect(r.compared >= 40, `the check saw the frame's bitmaps (${r.compared})`);
      t.equal(r.pairs, [], 'no cached bitmap is a left-right mirror of another (one bitmap per flipped and unflipped twin)');
    },
  },
  {
    name: 'W3-S4-02: clearArt() empties the icon data-URL cache and the hotbar gets the same icons back when it is rebuilt',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('su', 6), at: 'gate', time: 700 });
      await artReady(t);
      await t.game('step', 0);
      const before = await t.page.evaluate(() => ({ srcs: [...document.querySelectorAll('#hotbar img')].map((i) => i.getAttribute('src')), urls: window.__gwArt.artCacheStats().urls, trowel: window.__gwArt.iconURL('trowel') }));
      const cleared = await t.page.evaluate(() => { window.__gwArt.clearArt(); return window.__gwArt.artCacheStats(); });
      // setState() resets the HUD (ui.resetHud) and renders, so the hotbar is rebuilt from iconURL().
      await t.game('setState', {});
      const after = await t.page.evaluate(() => ({ srcs: [...document.querySelectorAll('#hotbar img')].map((i) => i.getAttribute('src')), urls: window.__gwArt.artCacheStats().urls, trowel: window.__gwArt.iconURL('trowel') }));
      t.expect(before.srcs.length >= 4 && before.srcs.every((s) => s && s.startsWith('data:image/png')), `the hotbar shows data-URL icons (${before.srcs.length})`);
      t.equal(cleared.urls, 0, `clearArt() empties the icon URL cache (${before.urls} -> ${cleared.urls})`);
      t.equal(cleared.total, 0, 'clearArt() empties both bitmap tiers');
      t.expect(after.urls >= before.srcs.length, `the rebuilt hotbar refills the cache (${after.urls} URLs)`);
      t.equal(after.srcs, before.srcs, 'every hotbar icon comes back byte-identical');
      t.equal(after.trowel, before.trowel, 'iconURL() regenerates the same data URL after the clear');
    },
  },
];
