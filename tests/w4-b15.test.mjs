// Wave 4 batch W4-B15 regression tests (WF-6 vision_cohesion).
// W6-S6-15: the farm-sim era CSS (the --disp-frontier / --disp-mid / --font-serif-victorian font stacks, .ic-seed and
// .ic-crop) and painted.js seedCrop() were already pruned (c1bdd47, 3559b58, 03d66cb); this file guards that they stay
// gone from src/ and the built page and that every CSS custom property main.css defines is read somewhere. SAMPLES.md
// now describes the game as built (no farm mechanics), records where each shipped painted image came from (by
// art-src/PROMPTS.md section) and keeps the attribution and licence of every surveyed source.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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
        const missing = g.names.filter((n) => !g.sections.some((s) => sections[s] && sections[s].includes(srcOf[n])));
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
];
