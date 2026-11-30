// Wave 4 batch W4-B07 regression tests (WF-3 env_storytelling_scale).
// W3-S3-05: restrained ground storytelling from the existing drawing primitives and the W4-B06 tables: a pale-stone
// wheel stop at the head of each parking stall (terrain.js wheelStops, SURFACE_SHADER_CONFIG.terrain.stop), a
// darkened damp sheen on rock and gorge tiles beside the streams and their two waterfalls (terrain.damp; not under
// snow), and sparse fallen petals under blooming dogwoods, redbuds and azaleas in spring (the fallen-leaf decal,
// garden.js drawLeaves, in the bloom colour; SURFACE_SHADER_CONFIG.petals). The winter snow tufts and the 2px meadow
// wildflowers (CD-WF2-02) are left exactly as they were.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { garden, yd } from './helpers.mjs';
import { pageSize } from './page-guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (d, f) => import(pathToFileURL(path.join(ROOT, 'src', 'js', d, f)).href);
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

// CD-WF2-02: the source of the meadow decals (2px wildflowers) and of the snow pass (tex-snow tufts) before this batch.
const DECALS_SHA = '592a88fb23286865', SNOW_SHA = '509a1ada0be74ef2';
const decalsSrc = (s) => s.slice(s.indexOf('const BLOOM={sp:'), s.indexOf('let lowC=null;'));
const snowSrc = (s) => s.slice(s.indexOf('if(opts.snow){const snow=R('), s.indexOf('function straw('));

// Render one frame of the paused game with every terrain chunk re-baked, recording the canvas calls a check names.
const recordFrame = (t, spec) => t.page.evaluate((spec) => {
  const sc = window.__gwScene, R = sc.R, P = CanvasRenderingContext2D.prototype, o = { fillRect: P.fillRect, ellipse: P.ellipse }, rec = { stops: [], damp: 0, petals: [] };
  const norm = (c) => String(c).toLowerCase();
  P.fillRect = function (x, y, w, h) {
    if (this.canvas !== R.canvas) {
      const cu = R.cu;
      if (norm(this.fillStyle) === spec.stop && Math.abs(w / cu - spec.stopW) < 1e-6) rec.stops.push([+(x / cu + spec.stopW / 2).toFixed(3), +(y / cu).toFixed(3)]);
      if (this.globalCompositeOperation === 'multiply' && norm(this.fillStyle) === spec.damp) rec.damp++;
    }
    return o.fillRect.call(this, x, y, w, h);
  };
  P.ellipse = function (x, y, rx, ry, ...r) {
    if (this.canvas === R.canvas && Math.abs(rx - R.u * 0.07) < 1e-6 && Math.abs(ry - R.u * 0.035) < 1e-6) rec.petals.push([Math.floor(x / R.u), Math.floor(y / R.u), norm(this.fillStyle)]);
    return o.ellipse.call(this, x, y, rx, ry, ...r);
  };
  try { R.chunks.clear(); window.__game.act('render'); } finally { P.fillRect = o.fillRect; P.ellipse = o.ellipse; }
  return rec;
}, spec);

export const tests = [
  {
    name: 'W3-S3-05: the tables hold the wheel stop, damp sheen and petal settings; the CD-WF2-02 snow tufts and meadow wildflowers are untouched (node)',
    node: true,
    async run(t) {
      const P = await imp('render', 'palette.js');
      const T = P.SURFACE_SHADER_CONFIG.terrain, F = P.SURFACE_SHADER_CONFIG.petals;
      t.expect(Object.isFrozen(T.stop) && Object.isFrozen(T.damp) && Object.isFrozen(F), 'the three new entries are frozen with the rest of the table');
      t.equal([T.stop.col, T.stop.w, T.stop.h, T.stop.y[44], T.stop.y[53]], ['#d8d2c4', 0.9, 0.13, -0.36, 0.62], 'wheel stop: pale stone, 0.9 x 0.13 tile, at the head of the north (row 44) and south (row 53) stalls');
      t.equal([T.damp.reach, T.damp.tint, T.damp.alpha], [[2, 1], '#5c6870', 0.6], 'damp sheen: rock within 2 tiles and gorge within 1 tile of a stream, multiplied cool-dark');
      t.equal([F.kinds, F.rate, F.spots.length], [['dogwood', 'redbud', 'azalea'], 0.3, 6], 'petals: dogwood, redbud and azalea, about 3 in 10 of the 6 tiles under and beside each');
      const terrain = fs.readFileSync(path.join(ROOT, 'src', 'js', 'render', 'terrain.js'), 'utf8');
      t.equal([sha(decalsSrc(terrain)), sha(snowSrc(terrain))], [DECALS_SHA, SNOW_SHA], 'terrain.js meadow decals (2px wildflowers) and tex-snow pass are byte-identical to before W4-B07 (CD-WF2-02)');
      t.expect(/if\(!opts\.snow&&dampIn\(/.test(terrain), 'the damp sheen is skipped on snow days, so snow scenes bake as before');
    },
  },
  {
    name: 'W3-S3-05: a pale-stone wheel stop heads every parking stall, between its two lines',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 6), at: 'gate', time: 720, weather: 'clear' });
      await t.game('act', 'teleport', 105, 48, 'down');
      await t.page.evaluate(() => window.__gwScene.snapCamera(window.__gwApp.gm));
      await t.waitForStable();
      const rec = await recordFrame(t, { stop: '#d8d2c4', stopW: 0.9, damp: '#5c6870' });
      const want = await t.page.evaluate(() => {
        const g = window.__gwApp.gm.world.g, PK = 16, P = (x, y) => g[y * 120 + x] === PK, out = [];
        for (const y of [44, 53]) for (let x = 2; x < 120; x += 2) if (P(x, y) && P(x - 1, y) && P(x - 2, y)) out.push([+(x - 0.05).toFixed(3), +(y + (y === 44 ? -0.36 : 0.62)).toFixed(3)]);
        return out;
      });
      const got = [...new Set(rec.stops.map((s) => s.join(',')))].sort();
      t.equal(got, want.map((s) => s.join(',')).sort(), `one stop per stall on rows 44 and 53 (${want.length} stalls)`);
      t.expect(want.length >= 12, `the lot has its stalls (${want.length})`);
      // As seen: the stop is pale against the asphalt beside it.
      const lum = await t.page.evaluate(([x, y]) => {
        const sc = window.__gwScene, R = sc.R, c = R.canvas.getContext('2d'), d = R.dpr || 1;
        const L = (wx, wy) => { const p = sc.tileToScreen(wx, wy), px = c.getImageData(Math.round(p.x * d), Math.round(p.y * d), 1, 1).data; return 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]; };
        return { stop: L(x, y + 0.065), asphalt: L(x, y + 0.5) };
      }, [want[2][0], want[2][1]]);
      t.log(`luminance: wheel stop ${lum.stop.toFixed(0)}, asphalt ${lum.asphalt.toFixed(0)}`);
      t.expect(lum.stop - lum.asphalt > 60, `the stop reads pale on the asphalt (luminance ${lum.stop.toFixed(0)} vs ${lum.asphalt.toFixed(0)})`);
      await t.shot('w4-b07-wheel-stops');
    },
  },
  {
    name: 'W3-S3-05: rock and gorge beside the streams and waterfalls read damp (darker), dry rock does not, and snow days skip it',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 6), at: 'gate', time: 720, weather: 'clear' });
      const tiles = await t.page.evaluate(() => {
        const g = window.__gwApp.gm.world.g, W = 120, H = 90, ROCK = 10, GORGE = 17, STREAM = 7, near = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < W && yy < H && g[yy * W + xx] === STREAM) return true; } return false; };
        const damp = [], dry = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = g[y * W + x]; if (v === ROCK) (near(x, y, 2) ? damp : dry).push([x, y]); else if (v === GORGE && near(x, y, 1)) damp.push([x, y]); }
        return { damp, dry };
      });
      t.expect(tiles.damp.length >= 20, `${tiles.damp.length} rock and gorge tiles sit by a stream`);
      // Pine Wind: the falls at (71,54) with damp rock at (67,56) and (73,56); dry rock at (75,60) is more than 2 tiles from any stream.
      const lumAt = (pts) => t.page.evaluate((pts) => {
        const sc = window.__gwScene, R = sc.R, c = R.canvas.getContext('2d'), d = R.dpr || 1;
        return pts.map(([x, y]) => { const p = sc.tileToScreen(x + 0.3, y + 0.3), s = Math.round(R.ts * 0.4 * d), px = c.getImageData(Math.round(p.x * d), Math.round(p.y * d), s, s).data; let L = 0; for (let i = 0; i < px.length; i += 4) L += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; return L / (px.length / 4); });
      }, pts);
      const has = (a, x, y) => a.some((p) => p[0] === x && p[1] === y);
      t.expect(has(tiles.damp, 67, 56) && has(tiles.damp, 73, 56) && has(tiles.dry, 75, 60), 'Pine Wind: (67,56) and (73,56) are damp rock, (75,60) dry rock');
      await t.game('act', 'teleport', 71, 58, 'down');
      await t.page.evaluate(() => window.__gwScene.snapCamera(window.__gwApp.gm));
      await t.waitForStable();
      const rec = await recordFrame(t, { stop: '#d8d2c4', stopW: 0.9, damp: '#5c6870' });
      t.expect(rec.damp > 0, `the damp sheen is drawn in the chunks by the falls (${rec.damp} multiply fills)`);
      const [l1, l2, ld] = await lumAt([[67, 56], [73, 56], [75, 60]]);
      t.log(`mean luminance: damp (67,56) ${l1.toFixed(1)}, damp (73,56) ${l2.toFixed(1)}, dry (75,60) ${ld.toFixed(1)}`);
      t.expect(l1 < ld * 0.7 && l2 < ld * 0.7, `damp rock is clearly darker than dry rock (under 0.7 of it) (${l1.toFixed(0)}, ${l2.toFixed(0)} vs ${ld.toFixed(0)})`);
      await t.shot('w4-b07-damp-rock');
      // Snow: the damp pass is skipped, so the snow veil over rock bakes exactly as before.
      await garden(t, { seed: 7, day: yd('wi', 15), at: 'gate', time: 720, weather: 'snow' });
      await t.game('act', 'teleport', 71, 58, 'down');
      await t.page.evaluate(() => window.__gwScene.snapCamera(window.__gwApp.gm));
      await t.waitForStable();
      t.equal((await recordFrame(t, { stop: '#d8d2c4', stopW: 0.9, damp: '#5c6870' })).damp, 0, 'snow day: no damp sheen under the snow');
    },
  },
  {
    name: 'W3-S3-05: sparse fallen petals lie under blooming dogwoods, redbuds and azaleas in spring, in their bloom colour, on turf and paths only',
    viewports: ['desktop'],
    async run(t) {
      const look = async (day, at, label) => {
        await garden(t, { seed: 7, day, at: 'gate', time: 720, weather: 'clear' });
        await t.game('setState', { leaves: {} });
        await t.game('act', 'teleport', at[0], at[1], 'down');
        await t.page.evaluate(() => window.__gwScene.snapCamera(window.__gwApp.gm));
        await t.waitForStable();
        const rec = await recordFrame(t, { stop: '#d8d2c4', stopW: 0.9, damp: '#5c6870' });
        const src = await t.page.evaluate(() => {
          const gm = window.__gwApp.gm, out = {};
          for (const [k, o] of Object.entries(gm.S.objs)) if (['dogwood', 'redbud', 'azalea'].includes(o.k)) out[k] = o.k;
          return { objs: out, g: [...gm.world.g] };
        });
        return { rec, src, label };
      };
      // Spring 17: azaleas and dogwoods in bloom around the Welcome Center.
      const sp = await look(yd('sp', 17), [89, 52], 'spring');
      const tiles = [...new Set(sp.rec.petals.map((p) => p[0] + ',' + p[1]))];
      t.expect(sp.rec.petals.length >= 8 && sp.rec.petals.length % 4 === 0, `petals are drawn, 4 to a tile (${sp.rec.petals.length} petals on ${tiles.length} tiles)`);
      const OK = [0, 13, 2, 14, 18, 1]; // grass, lawn, path, stone, gravel, forest
      const spots = [[0, 0], [-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1]];
      const bad = tiles.filter((k) => { const [x, y] = k.split(',').map(Number); return !OK.includes(sp.src.g[y * 120 + x]) || !spots.some(([dx, dy]) => sp.src.objs[(x - dx) + ',' + (y - dy)]); });
      t.equal(bad, [], 'every petal tile is turf or path, under or beside a dogwood, redbud or azalea');
      const cols = [...new Set(sp.rec.petals.map((p) => p[2]))];
      t.expect(cols.every((c) => /^#[0-9a-f]{6}$/.test(c)) && cols.some((c) => ['#e85a8a', '#f4f0f2', '#f07a5a', '#c84a9a', '#f8f4ec', '#d86ab8'].includes(c)), `petals take the bloom colours (${cols.join(' ')})`);
      await t.shot('w4-b07-petals-spring');
      // Summer, after the bloom (spring 25) and winter: none.
      for (const [day, label] of [[yd('su', 6), 'summer'], [yd('sp', 25), 'spring 25, bloom over'], [yd('wi', 10), 'winter']]) {
        const r = await look(day, [89, 52], label);
        t.equal(r.rec.petals.length, 0, `${label}: no fallen petals`);
      }
      await pageSize(t, 'in play');
    },
  },
];
