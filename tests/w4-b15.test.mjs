// Wave 4 batch W4-B15 regression tests (WF-6 vision_cohesion).
// W6-S6-15: the farm-sim era CSS (the --disp-frontier / --disp-mid / --font-serif-victorian font stacks, .ic-seed and
// .ic-crop) and painted.js seedCrop() were already pruned (c1bdd47, 3559b58, 03d66cb); this file guards that they stay
// gone from src/ and the built page and that every CSS custom property main.css defines is read somewhere. SAMPLES.md
// now describes the game as built (no farm mechanics), records where each shipped painted image came from (by
// art-src/PROMPTS.md section) and keeps the attribution and licence of every surveyed source.
// W6-S3-10: the café rules already matched Tomás's lines (W1-P-N04 and W1-S5-03, efb930a): the grill runs 10:00-15:00,
// on Holiday Lights nights the café is open late with hot chocolate, his 3-heart "next sandwich is on me" is the day's
// first sandwich free (shared with the hot chocolate stand), and rain/storm mornings water what the rain reaches
// (garden.hydrateForRain in startDay). Built here: the café's comp note names hot chocolate only when the café pours it.
// The rest of this file guards those rules, the forecast they follow, the can, the night after, and older saves.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { garden, yd } from './helpers.mjs';

const GAME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SIM = path.join(GAME_DIR, 'src', 'js', 'sim');
const load = async () => {
  const [sim, save, cal, D, gardenSim] = await Promise.all(['sim.js', 'save.js', 'calendar.js', 'data.js', 'garden.js'].map((f) => import(pathToFileURL(path.join(SIM, f)).href)));
  return { sim, save, cal, D, garden: gardenSim };
};
const read = (...p) => fs.readFileSync(path.join(GAME_DIR, ...p), 'utf8');
const jsFiles = (dir) => fs.readdirSync(path.join(GAME_DIR, dir), { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? jsFiles(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []));

// The shipped painted images by the art-src/PROMPTS.md section that generated them (art.json names).
const ART_BY_SECTION = {
  prototype: { sections: ['1', '3', '4', '11'], names: ['tree-oak-su', 'tex-grass', 'tree-oak-sp', 'tree-oak-fa', 'tree-oak-wi', 'tree-pine', 'tree-magnolia', 'rock', 'sign',
    'tex-forest', 'tex-path', 'tex-gravel', 'tex-asphalt', 'tex-flagstone', 'tex-sand', 'tex-creek', 'tex-lake', 'tex-snow', 'tex-rock', 'street-bench'] },
  garvan: { sections: ['15'], names: ['bld-chapel', 'bld-carillon', 'bld-welcome', 'bld-pavilion', 'bld-cafe', 'bld-treehouse', 'bld-greenhouse', 'bld-storage', 'bld-brides', 'bld-restroom',
    'tree-jmaple', 'tree-jmaple-fa', 'tree-jmaple-wi', 'tree-dogwood', 'tree-dogwood-sp', 'tree-dogwood-fa', 'tree-dogwood-wi', 'tree-redbud-sp', 'tree-redbud', 'tree-cypress',
    'animal-peacock', 'animal-peacock-fan', 'animal-peahen', 'tex-pinestraw', 'vista-garvan'] },
  shed: { sections: ['16'], names: ['bld-barn'] },
};

export const tests = [
  {
    name: 'W6-S6-15: no farm-era font stacks, seed/crop icon CSS or seedCrop() in src/ or the built page; every CSS custom property is read',
    node: true,
    async run(t) {
      const css = read('src', 'styles', 'main.css');
      const js = jsFiles(path.join('src', 'js')).map((f) => read(f)).join('\n');
      const page = read('index.html');
      for (const dead of ['--disp-frontier', '--disp-mid', '--font-serif-victorian', '.ic-seed', '.ic-crop', 'ic-seed', 'ic-crop', 'seedCrop']) {
        t.expect(!css.includes(dead) && !js.includes(dead) && !page.includes(dead), `"${dead}" is gone from main.css, src/js and index.html`);
      }
      const defined = [...new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))];
      const unread = defined.filter((v) => !css.includes(`var(${v})`) && !css.includes(`var(${v},`) && !js.includes(v));
      t.equal(unread, [], `every custom property main.css defines is read (${defined.length} defined)`);
    },
  },
  {
    name: 'W6-S6-15: SAMPLES.md describes the game as built, credits each painted image to its prompt section, and keeps every attribution',
    node: true,
    async run(t) {
      const samples = read('SAMPLES.md');
      const prompts = read('art-src', 'PROMPTS.md');
      const art = JSON.parse(read('art-src', 'art.json')).items;

      // Farm mechanics the garden game does not have are no longer described as part of it.
      const farm = samples.match(/\b(crops?|tilling|crafting|craft|recipes?|forage|harvest|villagers?)\b/gi) || [];
      t.equal(farm, [], 'SAMPLES.md names no farm mechanics (crops, tilling, crafting, recipes, forage, harvest, villagers)');
      t.expect(!samples.includes('`games/farm-sim/reference-samples/`):'), 'the downloaded samples are listed under this repository\'s reference-samples/');
      t.expect(/^### As built \(Woodland Gardens Keeper\)$/m.test(samples), 'SAMPLES.md has an As built section');
      for (const f of ['src/js/sim/path.js', 'src/js/main.js', 'src/js/sim/rng.js', 'src/js/sim/core.js', 'src/js/sim/calendar.js', 'src/js/render/scene.js']) {
        t.expect(samples.includes('`' + f + '`') && fs.existsSync(path.join(GAME_DIR, f)), `As built names ${f}, which exists`);
      }
      // The As built facts that the code pins: BFS (no A*) in path.js, 24 Pack slots, 18 ticks a game minute, 16-tile chunks.
      const pathJs = read('src', 'js', 'sim', 'path.js'), core = read('src', 'js', 'sim', 'core.js'), data = read('src', 'js', 'sim', 'data.js'), scene = read('src', 'js', 'render', 'scene.js');
      t.expect(/Int32Array/.test(pathJs) && !/heap|astar|a\*/i.test(pathJs), 'path.js is a flat-array search with no A* or heap, as SAMPLES.md says');
      t.expect(/INV_SIZE=24\b/.test(core) && /24 slots/.test(samples), 'Pack: 24 slots in core.js and SAMPLES.md');
      t.expect(/TICKS_PER_MIN=18\b/.test(data) && /18 ticks at 60 Hz/.test(samples), 'a game minute is 18 ticks in data.js and SAMPLES.md');
      t.expect(/CHUNK=16\b/.test(scene) && /CHUNK_CACHE=24\b/.test(scene) && /16×16-tile chunk canvases/.test(samples) && /24-chunk/.test(samples), 'chunk size and cache match scene.js');

      // Art provenance: each shipped painted image is named in the PROMPTS.md section SAMPLES.md credits it to.
      const sections = {};
      for (const part of prompts.split(/^## (?=\d+\. )/m).slice(1)) sections[part.match(/^(\d+)\./)[1]] = part;
      const painted = art.filter((a) => !a.name.startsWith('chars-'));
      const srcOf = Object.fromEntries(art.map((a) => [a.name, a.src]));
      const grouped = Object.values(ART_BY_SECTION).flatMap((g) => g.names);
      t.equal([...grouped].sort(), painted.map((a) => a.name).sort(), 'the three provenance groups cover every painted image in art.json exactly once');
      for (const [group, g] of Object.entries(ART_BY_SECTION)) {
        const missing = g.names.filter((n) => !g.sections.some((s) => sections[s] && (sections[s].includes(srcOf[n]) || sections[s].includes(`${n}.webp`))));
        t.equal(missing, [], `${group}: every image's source file is in PROMPTS.md section ${g.sections.join('/')}`);
      }
      const row = (samples.split(/^## Art provenance/m)[1] || '').split('\n').find((l) => l.startsWith('| Painted images')) || '';
      const n = (re) => Number((row.match(re) || [])[1]);
      t.equal([n(/(\d+) WebP files/), n(/for (\d+) of them/), n(/(\d+) from the 2026-10-29/), n(/(\d+) from the 2026-11-01/)],
        [painted.length, painted.length - 1, ART_BY_SECTION.prototype.names.length, ART_BY_SECTION.garvan.names.length], 'the Painted images row gives 46 in all, 45 Codex: 20 prototype + 25 Garvan');
      t.expect(/sections 1, 3, 4 and 11/.test(row) && /section 15/.test(row) && /section 16/.test(row) && /`bld-barn\.webp`/.test(row) && /Gemini/.test(row) && /OpenAI Codex CLI/.test(row),
        'the row names the PROMPTS.md sections, the Codex CLI and the Gemini shed');

      // Attribution and licences of every surveyed source are kept (licences: MIT, Apache-2.0, public domain/MIT; MPL is reference only).
      for (const s of ['https://github.com/bryc/code/blob/88c1317ea6f9b25c153afa9c369c365fed11b482/jshash/PRNGs.md', 'Public domain (MIT fallback, Copyright (c) 2024 bryc)',
        'mulberry32 PRNG (Tommy Ettinger)', '**MIT** (`LICENSE.txt`, Copyright (C) 2016 Isaac Sukin)', 'Apache v2.0, Copyright 2014 Red Blob Games',
        '**MIT** (`LICENSE.md`, Copyright (c) 2017 inkle Ltd. and inkjs contributors)', 'Repo: **MPL-2.0**', 'SIL Open Font License 1.1']) {
        t.expect(samples.includes(s), `SAMPLES.md keeps "${s}"`);
      }
      t.expect(/function rnd\(o\)\{o\.rs=\(o\.rs\+0x6D2B79F5\)\|0;/.test(read('src', 'js', 'sim', 'rng.js')) && /This is the code in `src\/js\/sim\/rng\.js`/.test(samples),
        'the verbatim mulberry32 is the one in rng.js, and SAMPLES.md says the attribution is recorded there');
    },
  },
  {
    name: 'W6-S3-10: the café keeps Tomás\'s word: grill ten to three, and on every Holiday Lights night it is open late and pours hot chocolate',
    node: true,
    async run(t) {
      const { sim, cal, D } = await load();
      const line = D.PEOPLE.tomas.lines.find((l) => l.h === 0).t;
      t.equal([/Grill opens at ten, closes at three\./.test(line), D.SHOPS.cafe.open], [true, [600, 900]], 'Tomás\'s "ten to three" is the café\'s grill hours (10:00 to 15:00)');
      t.expect(/Holiday Lights nights we stay open late and pour hot chocolate/.test(line), 'Tomás promises late Holiday Lights nights with hot chocolate');
      const nights = [], missing = [];
      for (let d = D.yd('fa', 26); d <= D.yd('wi', 10); d++) {
        const gm = sim.newGame({ seed: 7, day: d }), S = gm.S;
        if (cal.hours(S).mode !== 'lights') continue;
        for (const time of [1020, 1260]) {
          S.time = time; nights.push(d);
          const cocoa = sim.shopList(S, 'cafe').find((e) => e.id === 'cocoa');
          if (!cal.shopOpen(S, 'cafe') || !cocoa || cocoa.price !== 4) missing.push(`${cal.dateLabel(S)} ${time}`);
        }
      }
      t.equal(new Set(nights).size, 11, 'all 11 open Holiday Lights nights checked (Fall 26 to Winter 10, less Thanksgiving and Christmas)');
      t.equal(missing, [], 'on every Holiday Lights night the café is open at 5:00 PM and 9:00 PM with hot chocolate at $4 (the stand\'s price)');
      for (const d of [D.yd('sp', 10), D.yd('su', 10), D.yd('fa', 10)]) {
        const S = sim.newGame({ seed: 7, day: d }).S; S.time = 660;
        t.expect(cal.shopOpen(S, 'cafe') && !sim.shopList(S, 'cafe').some((e) => e.id === 'cocoa'), `${cal.dateLabel(S)}: the grill is open, no hot chocolate on the menu`);
      }
    },
  },
  {
    name: 'W6-S3-10: "Next sandwich is on me": at 3 hearts the day\'s first sandwich is free, every day, also for an older save without flags',
    node: true,
    async run(t) {
      const { sim, save, D } = await load();
      const gm = sim.newGame({ seed: 7, day: D.yd('sp', 10) }), S = gm.S;
      S.time = 660; S.money = 0; S.npcs.tomas.pts = 60;
      t.expect(/Next sandwich is on me/.test(D.PEOPLE.tomas.lines.find((l) => l.h === 3).t), 'Tomás\'s 3-heart line promises the sandwich');
      t.equal([sim.buy(gm, 'cafe', 'sandwich', 1), S.money, S.inv.some((i) => i && i.id === 'sandwich')], [true, 0, true], 'the first sandwich of the day is free at $0');
      t.equal([sim.hasTomasComp(S), sim.buy(gm, 'cafe', 'sandwich', 1)], [false, false], 'the second is not');
      sim.sleep(gm); S.time = 660;
      t.equal(sim.hasTomasComp(gm.S), true, 'the next day it is on the house again');
      // An older save: no flags at all, or flags without tomasCompDay.
      for (const drop of [(o) => { delete o.flags; }, (o) => { o.flags = {}; }]) {
        const raw = JSON.parse(JSON.stringify(gm.S)); drop(raw);
        const v = save.parse(save.serialize(raw));
        t.expect(sim.hasTomasComp(v), `an older save at 3 hearts (flags ${JSON.stringify(raw.flags)}) still gets the free sandwich`);
      }
      const low = sim.newGame({ seed: 7, day: D.yd('sp', 10) }); low.S.npcs.tomas.pts = 0;
      t.equal(sim.hasTomasComp(low.S), false, 'below 3 hearts there is no free sandwich');
    },
  },
  {
    name: 'W6-S3-10: at 3 hearts the café\'s note offers hot chocolate only when the café pours it',
    viewports: ['desktop'],
    async run(t) {
      const note = async (o) => {
        await garden(t, { seed: 7, at: 'cafeDoor', money: 50, ...o });
        await t.game('setState', { npcs: { tomas: { pts: 60 } } });
        await t.game('act', 'interact');
        t.equal((await t.state()).modal, 'shop', `the café opens (${o.label})`);
        const txt = await t.page.textContent('#screen');
        await t.game('act', 'closeAll');
        return { comp: (txt.match(/Tomás waves from the grill:[^.]*\./) || [''])[0], cocoa: /Hot chocolate/.test(txt) };
      };
      let r = await note({ day: yd('sp', 10), time: 660, label: 'Spring 10, 11:00' });
      t.equal(r, { comp: 'Tomás waves from the grill: today\'s first sandwich is on the house.', cocoa: false }, 'spring: the note offers the sandwich, and the menu has no hot chocolate');
      r = await note({ day: yd('wi', 3), time: 1080, label: 'Holiday Lights, Winter 3, 18:00' });
      t.equal(r, { comp: 'Tomás waves from the grill: today\'s first sandwich or hot chocolate is on the house.', cocoa: true }, 'Holiday Lights night: the note offers the sandwich or hot chocolate, and hot chocolate is on the menu');
    },
  },
  {
    name: 'W6-S3-10: rain and storm mornings water what the rain reaches, as forecast; the can does not count it again, and the night adds +8 once',
    node: true,
    async run(t) {
      const { sim, garden: G, D } = await load();
      const thirsty = (gm) => Object.entries(gm.S.objs).filter(([, o]) => o.t === 'plant' && D.PLANTS[o.k] && D.PLANTS[o.k].thirsty && !D.PLANTS[o.k].invasive);
      // Seed 7: Summer 4 (day 31) -> Summer 5 storm -> Summer 6 rain -> Summer 7 clear.
      const gm = sim.newGame({ seed: 7, day: 31 }), S = gm.S;
      for (const [, o] of thirsty(gm)) o.hp = 30;
      const tk = gm.tulipTiles[0]; S.beds[tk] = { p: 'annual', c: 0, dry: true };
      const seen = sim.forecast(S, 3).map((f) => f.weather);
      t.equal(seen, ['storm', 'rain', 'clear'], 'Summer 4\'s forecast: storm, rain, then clear');
      for (const [i, wx] of [[0, 'storm'], [1, 'rain']]) {
        sim.sleep(gm);
        t.equal(S.weather, seen[i], `the morning's weather is the forecast's (${wx})`);
        const th = thirsty(gm), out = th.filter(([, o]) => o.k !== 'bonsai'), bonsai = th.filter(([, o]) => o.k === 'bonsai');
        t.expect(out.length > 20 && out.every(([k, o]) => S.watered[k] && o.hp >= 60), `${wx}: all ${out.length} thirsty outdoor plantings are rain-watered (hp >= 60)`);
        t.expect(S.watered[tk] && !S.beds[tk].dry, `${wx}: the annual bed is rain-watered`);
        t.expect(bonsai.length > 0 && bonsai.every(([k]) => !S.watered[k]), `${wx}: the sheltered bonsai still need the can`);
        t.equal(S.orders.some((o) => o.type === 'water'), false, `${wx}: no watering order`);
        const [x, y] = out[0][0].split(',').map(Number), before = [S.can, S.energy, out[0][1].hp];
        const r = G.careAt(gm, x, y, 'can', () => { throw new Error('recorded a watering'); });
        t.equal([r, [S.can, S.energy, out[0][1].hp]], [{ none: true }, before], `${wx}: the can on a rain-watered plant spends no water or energy and adds no health`);
      }
      const hp = Object.fromEntries(thirsty(gm).map(([k, o]) => [k, o.hp]));
      sim.sleep(gm);
      t.equal(S.weather, 'clear', 'Summer 7 is clear, as forecast');
      t.equal(Object.keys(S.watered).length, 0, 'a clear morning waters nothing');
      const off = thirsty(gm).filter(([k, o]) => o.k !== 'bonsai' && o.hp !== Math.min(100, hp[k] + 8));
      t.equal(off.length, 0, 'the night after the rain adds +8 health once to each rain-watered planting');
    },
  },
  {
    name: 'W6-S3-10 (Decision 184): sheltered bonsai stay dry on rain and storm nights unless watered; only sheltered tiles change',
    node: true,
    async run(t) {
      const { sim, garden: G } = await load();
      for (const wx of ['rain', 'storm']) {
        const gm = sim.newGame({ seed: 7, day: 50 }), S = gm.S;
        S.weather = wx;
        G.hydrateForRain(gm);
        const bonsai = Object.entries(S.objs).filter(([, o]) => o.t === 'plant' && o.k === 'bonsai');
        t.expect(bonsai.length >= 2, `${wx}: found ${bonsai.length} sheltered bonsai`);
        for (const [k, o] of bonsai) { o.hp = 60; delete S.watered[k]; }
        // Water only the first bonsai by hand; leave the rest unwatered.
        const [wk, wo] = bonsai[0];
        S.watered[wk] = 1;
        const outdoor = Object.entries(S.objs).filter(([, o]) => o.t === 'plant' && o.k === 'hydrangea');
        for (const [k, o] of outdoor) { o.hp = 60; delete S.watered[k]; }
        G.overnight(gm, {});
        t.equal(wo.hp, 68, `${wx}: hand-watered bonsai gains +8 overnight (60 -> ${wo.hp})`);
        const dryOff = bonsai.slice(1).filter(([, o]) => o.hp !== 51);
        t.equal(dryOff.length, 0, `${wx}: every unwatered sheltered bonsai dries by -9 overnight (60 -> 51, got ${bonsai.slice(1).map(([, o]) => o.hp).join(',')})`);
        const outOff = outdoor.filter(([, o]) => o.hp !== 68);
        t.equal(outOff.length, 0, `${wx}: outdoor thirsty plantings still get +8 from the rain (60 -> 68)`);
      }
    },
  },
];
