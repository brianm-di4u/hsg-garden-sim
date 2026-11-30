// Wave 4 batch W4-B06 regression tests (WF-3 materials_lighting).
// W3-S2-05: the material and lighting constants that scene.js, terrain.js, painted.js and garden.js held as their own
// literals now live in two frozen tables in palette.js: SURFACE_SHADER_CONFIG (terrain tints, blend strengths and edge
// strokes, snow-roof wash, seasonal tree tints and autumn glazes, rock moss, footing tints) and LIGHTING_CONFIG
// (time-of-day ramps, weather washes, fog, pre-dawn night, sun-shadow attenuation and colour, water glint, Holiday Lights
// glow sets). The renderers read the tables; the pictures they draw are unchanged (the batch report holds the before/after
// fingerprints of 50 frames in painted and Simple mode). Every check here is deterministic: the tables themselves, the
// sources, and frames rendered from a paused game at fixed times.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { garden, yd } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (f) => fs.readFileSync(path.join(ROOT, 'src', 'js', 'render', f), 'utf8');
const palette = () => import(pathToFileURL(path.join(ROOT, 'src', 'js', 'render', 'palette.js')).href);

// The pre-change time-of-day ramp (scene.js todTint before W4-B06), kept here as the reference the table must reproduce.
const oldTod = (t, ls) => {
  if (t < 450) return ['#ff9a7a', 0.2 * (450 - t) / 90];
  if (ls) return t < 930 ? null : t < 1010 ? ['#ffa848', 0.24 * (t - 930) / 80] : t < 1065 ? ['#9a5a9a', 0.14 * (1065 - t) / 55] : null;
  return t < 960 ? null : t < 1110 ? ['#ffa848', 0.3 * (t - 960) / 150] : t < 1220 ? [t < 1160 ? '#e8806a' : '#9a5a9a', 0.15] : null;
};

export const tests = [
  {
    name: 'W3-S2-05: palette.js holds frozen SURFACE_SHADER_CONFIG and LIGHTING_CONFIG tables, complete and well formed',
    node: true,
    async run(t) {
      const P = await palette();
      const S = P.SURFACE_SHADER_CONFIG, L = P.LIGHTING_CONFIG;
      const deepFrozen = (o, at, bad) => { if (!Object.isFrozen(o)) bad.push(at); for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') deepFrozen(v, at + '.' + k, bad); return bad; };
      for (const [name, tbl] of [['SURFACE_SHADER_CONFIG', S], ['LIGHTING_CONFIG', L]]) {
        const bad = tbl ? deepFrozen(tbl, name, []) : [name];
        t.equal(bad, [], `${name} and every table inside it are frozen`);
      }
      let threw = false;
      try { S.terrain.lake.alpha = 1; } catch { threw = true; }
      t.expect(threw && S.terrain.lake.alpha === 0.45, 'writing to a frozen entry throws and leaves the value alone');
      // terrain: every surface the baker paints, with its texture, tint, alpha and edge strokes
      const T = S.terrain, pal = P.palette('sp');
      for (const k of ['stone', 'path', 'gravel', 'rail', 'forest', 'lawn', 'sand', 'rock', 'gorge', 'road', 'lake', 'creek', 'bed']) t.expect(T[k] && /^tex-/.test(T[k].tex), `terrain.${k} names its texture (${T[k] && T[k].tex})`);
      for (const k of ['forest', 'lawn', 'grass']) t.expect(Array.isArray(T[k].alpha) && T[k].alpha.length === 2, `terrain.${k}.alpha is [other seasons, winter] (${T[k].alpha})`);
      t.equal([T.path.tex, T.path.tint, T.gravel.tex], ['tex-path', '#d6c8ad', 'tex-gravel'], 'path and gravel keep their textures and the limestone path glaze');
      const edgeStrings = [];
      for (const [k, v] of Object.entries(T)) for (const f of ['edge', 'hi', 'snow', 'foam']) if (typeof v[f] === 'string') edgeStrings.push([`terrain.${k}.${f}`, v[f]]);
      t.expect(edgeStrings.length >= 13, `${edgeStrings.length} edge stroke sets in the table`);
      for (const [at, s] of edgeStrings) for (const e of s.split('|')) {
        const [c, w, a, k] = e.split(' ');
        const colourOk = /^#[0-9a-f]{6}$/.test(c) || /^rgba\(\d+,\d+,\d+,[\d.]+\)$/.test(c) || (k != null && typeof pal[c] === 'string');
        t.expect(colourOk && Number.isFinite(+w) && +w > 0 && (a == null || (+a > 0 && +a <= 1)) && (k == null || Number.isFinite(+k)) && e.split(' ').length <= 4, `${at}: '${e}' is colour, width, alpha[, shade]`);
      }
      for (const k of ['tint', 'alpha']) t.expect(Object.values(T).filter((v) => v[k] != null).every((v) => k === 'alpha' ? [].concat(v.alpha).every((x) => x > 0 && x <= 1) : typeof v.tint === 'string' && (v.tint[0] === '#' || typeof pal[v.tint] === 'string')), `every terrain ${k} is a palette key or colour / an alpha in (0, 1]`);
      t.equal(Object.keys(S.treeTint), ['tree-oak-su', 'tree-oak-sp'], 'seasonal oak tints');
      t.equal(Object.keys(S.fallGlaze), ['tree-jmaple-fa', 'tree-oak-fa', 'tree-dogwood-fa'], 'three autumn glaze sets');
      t.expect(Object.values(S.fallGlaze).every((g) => g.length === 3 && g[1] === null), 'each autumn glaze set is [cool, none, warm]');
      t.expect(S.snowWash && S.snowWash.mid > 0 && S.snowWash.depth > 0 && S.snowRoof.default === 0.85, 'snow-roof wash and weights');
      t.equal(S.footing.rgb, ['16,20,14', '28,38,52'], 'footing shade tints [ground, snow]');
      // lighting
      for (const k of ['tod', 'wash', 'fog', 'night', 'sun', 'hlGlow', 'lamp', 'windows', 'beacons']) t.expect(L[k], `LIGHTING_CONFIG.${k} is there`);
      t.expect(!('LIGHT' in P) && !('NIGHT' in P) && !('WINDOW_ANCHORS' in P), 'the lamp, night and window tables live only inside LIGHTING_CONFIG (no second copy)');
      t.expect(L.windows.barn.dawn && L.windows.greenhouse.dawn && L.windows.chapel.pts.length === 5, 'window anchors: barn and greenhouse light at dawn, five chapel windows');
      for (const k of ['rain', 'storm', 'snow', 'ice', 'heat']) t.expect(/^rgba\(/.test(L.wash[k]), `weather wash for ${k}`);
      t.equal(Object.keys(L.sun.wx).sort(), ['fog', 'ice', 'rain', 'snow', 'storm'], 'sun shadows dim in rain, storm, snow, ice and fog');
      t.equal(Object.keys(L.hlGlow), ['w', 'i', 'j'], 'warm, ice and jewel Holiday Lights glow sets');
      for (const k of ['dawn', 'lights', 'day']) t.expect(L.tod[k].every((s, i, a) => i === 0 || s[0] > a[i - 1][0]), `tod.${k} keyframes are in time order`);
    },
  },
  {
    name: 'W3-S2-05: the renderers read the tables instead of holding their own copies',
    node: true,
    async run(t) {
      const terrain = src('terrain.js'), painted = src('painted.js'), scene = src('scene.js'), gardenJs = src('garden.js'), pal = src('palette.js');
      const gone = {
        'terrain.js': [terrain, ['winter?.62:.42', 'winter?.45:.28', 'winter?.6:.55', 'winter?.3:.1', "'#8a847a'", "'#4a463e'", "'#0e100c'", "'#3a2c1e'", "'#b9aa90'", "'#e6decb'", "'#6a5034'", "'#cfe8e0'", "'#f2ede0'", "'#5a5246'", "'#d8d2c4'", "'#e8dcc0'", "'#9a9080'", "'#4a3622'", 'rgba(20,16,12', "'#f4f6f8'", "'tex-forest',P.forest", "'tex-asphalt','#5a5a60'", "'tex-creek','#3a7a7a'"]],
        'painted.js': [painted, ["'#3f7a2a'", "'#7cc048'", 'FALL_GLAZE', '235,240,248', '225,232,242', "'#5a6e38'", "'#7c1a18'"]],
        'scene.js': [scene, ["'#ff9a7a'", "'#ffa848'", "'#9a5a9a'", 'rgba(40,52,72', 'rgba(214,226,240', 'rgba(255,220,150', '232,238,240', '.26*day', "'#0c1410'", 'WINDOW_ANCHORS', 'LIGHT.led', 'NIGHT', 'fog:.35}', "'#ff8ae0'", "'#7ae0ff'", "rgba('#423124'", 'flora.contour', "'28,38,52'", '[[.006,.55,0]', 'd*.55']],
        'garden.js': [gardenJs, ["'#8aff8a'", "'#ff8ae0'"]],
      };
      for (const [f, [code, lits]] of Object.entries(gone)) {
        const left = lits.filter((l) => code.includes(l));
        t.equal(left, [], `${f} no longer holds its own copy of ${lits.length} table values`);
      }
      t.expect(/SURFACE_SHADER_CONFIG\.terrain/.test(terrain) && /\blay\(R\(is\(G\.ROCK\)/.test(terrain) && /edges\(tbed\.edge,T\.tulip\.edge\)/.test(terrain), 'terrain.js fills and strokes from SURFACE_SHADER_CONFIG.terrain');
      t.expect(['SC.treeTint', 'SC.fallGlaze', 'SC.snowWash', 'SC.rockMoss', 'SC.snowRoof'].every((s) => painted.includes(s)), 'painted.js reads treeTint, fallGlaze, snowWash, rockMoss and snowRoof');
      t.expect(['LIGHTING.tod', 'LIGHTING.wash', 'LIGHTING.fog', 'LIGHTING.night', 'LIGHTING.sun', 'LIGHTING.lamp', 'LIGHTING_CONFIG.windows', 'LIGHTING.hlGlow', 'SURFACE_SHADER.footing', 'GA.glz('].every((s) => scene.includes(s)), 'scene.js reads tod, wash, fog, night, sun, lamp, windows, hlGlow and footing, and the garden glaze helper');
      t.expect(/LIGHTING_CONFIG\.hlGlow\.j/.test(gardenJs) && /^export const glz=/m.test(gardenJs), 'garden.js takes its jewel lights from hlGlow and exports the flora glaze');
      for (const v of ["'#ff9a7a'", "'#ff8ae0'", "'#3f7a2a'", "'#0e100c'"]) t.equal(pal.split(v).length - 1, 1, `palette.js holds ${v} once`);
      // what ships: the built page carries the same tables
      const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
      t.expect(html.includes("const SURFACE_SHADER_CONFIG=fz({terrain:") && html.includes('const LIGHTING_CONFIG=fz({') && !html.includes('const FALL_GLAZE='), 'index.html is built from these sources');
    },
  },
  {
    name: 'W3-S2-05: time-of-day ramps, sun shadows and weather washes come from LIGHTING_CONFIG with the values they had',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('sp', 3), at: 'lawnEast', time: 720 });
      await t.waitForStable();
      // 1) the ramp, minute by minute, with and without Holiday Lights
      const tod = await t.page.evaluate(() => { const sc = window.__gwScene, out = []; for (let m = 300; m <= 1440; m++) out.push([sc.todTint(m, false), sc.todTint(m, true)]); return { out, frozen: Object.isFrozen(sc.LIGHTING) && Object.isFrozen(sc.LIGHTING.tod.day[1]) }; });
      let bad = 0;
      tod.out.forEach(([a, b], i) => { const m = 300 + i; if (JSON.stringify(a) !== JSON.stringify(oldTod(m, false)) || JSON.stringify(b) !== JSON.stringify(oldTod(m, true))) bad++; });
      t.equal(bad, 0, `todTint matches the pre-change ramp on all ${tod.out.length} minutes 05:00-24:00, with and without Holiday Lights`);
      t.expect(tod.frozen, 'the page renders from the frozen table');
      // 2) sun-shadow strength at noon (darkness 0): 0.26, dimmed 0.3x in rain/storm/snow/ice and 0.45x in fog
      const sun = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene, out = {};
        for (const w of ['clear', 'heat', 'rain', 'storm', 'snow', 'ice', 'fog']) { gm.S.weather = w; gm.S.time = 720; window.__game.act('render'); out[w] = { sunA: sc.R.lastShadows.sunA, dark: sc.R.lastNight.darkness }; }
        gm.S.weather = 'clear'; window.__game.act('render');
        return out;
      });
      const want = { clear: 0.26, heat: 0.26, rain: 0.078, storm: 0.078, snow: 0.078, ice: 0.078, fog: 0.117 };
      for (const [w, v] of Object.entries(want)) t.equal(sun[w].sunA, v, `noon ${w}: sun-shadow alpha ${v} (darkness ${sun[w].dark})`);
      // 3) the weather wash on #nightfx at noon (no time-of-day tint, no night): the colours the pre-change code painted
      const wash = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, out = {};
        for (const w of ['clear', 'rain', 'storm', 'snow', 'ice', 'heat']) {
          gm.S.weather = w; gm.S.time = 720; window.__game.act('render');
          const c = document.getElementById('nightfx'), d = c.getContext('2d').getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
          out[w] = [d[0], d[1], d[2], d[3]];
        }
        gm.S.weather = 'clear'; window.__game.act('render');
        return out;
      });
      const old = { rain: [40, 52, 72, 0.22], storm: [40, 52, 72, 0.22], snow: [214, 226, 240, 0.14], ice: [214, 226, 240, 0.14], heat: [255, 220, 150, 0.08] };
      t.equal(wash.clear[3], 0, 'clear noon: #nightfx is empty');
      for (const [w, [r, g, b, a]] of Object.entries(old)) {
        const p = wash[w], close = Math.abs(p[0] - r) <= 3 && Math.abs(p[1] - g) <= 3 && Math.abs(p[2] - b) <= 3 && Math.abs(p[3] - Math.round(a * 255)) <= 1;
        t.expect(close, `noon ${w}: #nightfx wash rgba(${p.join(',')}) is the old rgba(${r},${g},${b},${a})`);
      }
    },
  },
];
