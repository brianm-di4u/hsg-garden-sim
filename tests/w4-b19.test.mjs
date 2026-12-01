// Wave 4 batch W4-B19 regression tests (WF-2 spatial_blockout).
// W2-S4-14: 2-wide entry flare pads (world.js TRAIL_PADS) where the 1-tile side trails leave the walks: the Koi Walk off
// the loop at Pine Wind (stone, like the walk), the American Camellia Trail at both ends (the loop by the West Peninsula
// fingerpost, and the loop below the Canopy Bridge), the Shore Trail at both ends (Perry plaza by the restroom, and the
// Pine Wind outlet bridge), and Birdsong where it leaves the Tree House walk. Each pad is one of the trail's own path
// tiles laid beside the trail's first single-width tiles, on turf only: a seeded boulder keeps its tile. They are laid
// with the W4-B07 entrance spurs, so gardenPlantings and the seeded daily spawns read the ground as it was and nothing
// outside the pad tiles moves. Storm and ice limbs never land on a pad or within one tile of it, so the trail mouths
// stay open. The 120x90 layout, the SE Maintenance Yard hub, the clock and the 1-tile choke exclusion are untouched.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { garden, yd, holdKey } from './helpers.mjs';
import { pageSize } from './page-guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (f) => import(pathToFileURL(path.join(ROOT, 'src', 'js', 'sim', f)).href);
const load = async () => {
  const [Wm, sim, garden, C, D, save] = await Promise.all(['world.js', 'sim.js', 'garden.js', 'core.js', 'data.js', 'save.js'].map(imp));
  return { Wm, sim, garden, C, D, save, W: Wm.W, G: Wm.G };
};

// Trailhead -> the pad tiles and the cross-sections of its mouth (tiles in a line across the trail): after the change
// each cross-section has at least 2 paved tiles; before it had at most 1.
const HEADS = {
  'Koi Walk (loop at Pine Wind)': { pads: [[71, 60], [71, 61]], cuts: [[[70, 60], [71, 60], [72, 60], [73, 60]], [[70, 61], [71, 61], [72, 61], [73, 61]]], walk: [71, 59] },
  'Camellia Trail south (West Peninsula loop)': { pads: [[39, 48], [36, 46]], cuts: [[[37, 48], [38, 48], [39, 48], [40, 48]], [[35, 46], [36, 46], [37, 46], [38, 46]]], walk: [38, 49] },
  'Camellia Trail north (loop below the Canopy Bridge)': { pads: [[35, 32], [35, 33]], cuts: [[[33, 32], [34, 32], [35, 32], [36, 32]], [[33, 33], [34, 33], [35, 33], [36, 33]]], walk: [35, 31] },
  'Shore Trail west (Perry plaza)': { pads: [[15, 49], [16, 50]], cuts: [[[14, 49], [15, 49], [16, 49], [17, 49]]], walk: [14, 46] },
  'Shore Trail east (Pine Wind outlet bridge)': { pads: [[58, 72], [59, 72]], cuts: [[[56, 72], [57, 72], [58, 72], [59, 72]]], walk: [60, 72] },
  'Birdsong (Tree House walk)': { pads: [[62, 23], [63, 23]], cuts: [[[63, 21], [63, 22], [63, 23], [63, 24], [63, 25]]], walk: [61, 23] },
};
const PAD_LIST = Object.values(HEADS).flatMap((h) => h.pads);
const STONE_PADS = new Set(['71,60', '71,61']);

// The same world with the pads taken out again: their old ground back, and spurPre without them.
const noPads = (w) => {
  const g = Uint8Array.from(w.g), pre = new Map(w.spurPre);
  for (const [x, y, v] of w.pads) { g[y * w.W + x] = v; pre.delete(y * w.W + x); }
  return { ...w, g, pads: [], spurPre: pre };
};
// garden.js choke(), verbatim, over core.js blocked/railBlocks (it is internal to garden.js).
const RING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const mkChoke = (C) => (gm, x, y) => { const P = RING.map(([a, b]) => [x + a, y + b]), o = P.map((p) => !C.blocked(gm, ...p)), e = (i) => o[i] && o[(i + 7) % 8] && !C.railBlocks(gm, ...P[(i + 7) % 8], ...P[i]); let s = 0; while (s < 8 && e(s)) s++; if (s > 7) return false; for (let k = 0, id = 0, f = -1; k < 8; k++) { const i = (s + k) % 8; if (!e(i)) id++; if (!(i & 1) && o[i] && !C.railBlocks(gm, x, y, ...P[i])) { if (f < 0) f = id; else if (f !== id) return true; } } return false; };

export const tests = [
  {
    name: 'W2-S4-14: six trailheads get 2-wide flare pads of the trail\'s own path on turf, joined to trail and walk; the 120x90 map, the yard hub and the spurs are kept (node)',
    node: true,
    async run(t) {
      const { Wm, sim, C, W, G } = await load();
      t.equal(Wm.TRAIL_PADS, [[71, 60, G.STONE], [71, 61, G.STONE], [39, 48], [36, 46], [35, 32], [35, 33], [15, 49], [16, 50], [58, 72], [59, 72], [62, 23], [63, 23]], 'TRAIL_PADS: Koi Walk stone (71,60-61); Camellia (39,48),(36,46) and (35,32-33); Shore (15,49),(16,50) and (58-59,72); Birdsong (62-63,23)');
      t.equal([Wm.W, Wm.H], [120, 90], 'the map stays 120 x 90');
      t.equal(Wm.ENTRANCE_SPURS.length, 4, 'the W4-B07 entrance spurs are unchanged');
      const unlaid = [];
      for (let seed = 1; seed <= 60; seed++) {
        const w = Wm.buildWorld(seed), laid = new Set(w.pads.map(([x, y]) => x + ',' + y));
        t.equal(w.spurs.length, 4, `seed ${seed}: world.spurs still holds only the 4 entrance spurs`);
        for (const [x, y] of PAD_LIST) {
          const k = x + ',' + y, was = w.spurPre.get(y * W + x) ?? w.g[y * W + x];
          if (!laid.has(k)) { unlaid.push(`${seed}:${k}:${was}`); continue; }
          if (![G.GRASS, G.FOREST, G.LAWN].includes(was) || w.g[y * W + x] !== (STONE_PADS.has(k) ? G.STONE : G.PATH)) t.expect(false, `seed ${seed}: pad ${k} was turf (${was}) and is the trail's path (${w.g[y * W + x]})`);
        }
      }
      // A pad is only skipped where the seeded boulders (world.js 'boulders' stream, x 60-79, y 55-70) put a rock.
      t.equal(unlaid, ['4:71,61:10', '27:71,60:10', '36:71,61:10', '38:71,60:10', '58:71,61:10', '59:71,61:10', '60:71,60:10', '60:71,61:10'], 'seeds 1-60: every pad is laid except on 8 Koi Walk tiles where a boulder stands (the rock keeps its tile)');
      for (const seed of [3, 7, 11]) {
        const w = Wm.buildWorld(seed), w0 = noPads(w), gm = sim.newGame({ seed, day: 0 });
        const paved = (g, x, y) => Wm.isPaved(g[y * W + x]);
        const fixed = new Set(w.fixed.map((f) => f.x + ',' + f.y)), marks = new Set(w.markers.map((m) => m.x + ',' + m.y)), places = new Set(Object.values(w.places).map((p) => p.x + ',' + p.y));
        for (const [name, h] of Object.entries(HEADS)) {
          for (const [x, y] of h.pads) {
            const k = x + ',' + y;
            t.expect(!fixed.has(k) && !marks.has(k) && !places.has(k) && gm.bmap[y * W + x] < 0 && !Wm.isWater(w.g[y * W + x]) && w.g[y * W + x] !== G.BED, `seed ${seed} ${name}: pad ${k} is off every fixed object, display marker, NPC place, building, bed and water tile`);
            t.equal(C.blocked(gm, x, y), false, `seed ${seed} ${name}: pad ${k} is walkable`);
            // Joined over paved tiles to the walk it opens onto.
            const seen = new Set([k]), q = [[x, y]]; let ok = false;
            while (q.length && !ok) { const [a, b] = q.shift(); if (a === h.walk[0] && b === h.walk[1]) ok = true; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const kk = (a + dx) + ',' + (b + dy); if (!seen.has(kk) && paved(w.g, a + dx, b + dy)) { seen.add(kk); q.push([a + dx, b + dy]); } } }
            t.expect(ok, `seed ${seed} ${name}: pad ${k} joins (${h.walk}) over paved tiles`);
          }
          for (const cut of h.cuts) {
            const n = (g) => cut.filter(([x, y]) => paved(g, x, y)).length;
            t.expect(n(w.g) >= 2 && n(w0.g) <= 1, `seed ${seed} ${name}: the mouth across ${JSON.stringify(cut[0])}..${JSON.stringify(cut[cut.length - 1])} is ${n(w.g)} paved tiles wide (was ${n(w0.g)})`);
          }
        }
        // The yard hub: the keeper still starts in the SE Maintenance Yard.
        t.equal([w.places.start, w.zoneId(w.places.start.x, w.places.start.y)], [{ x: 107, y: 67 }, 'yard'], `seed ${seed}: the keeper's start stays in the SE Maintenance Yard`);
      }
      // The Shore Trail's east end now meets its bridge edge to edge (it met it only corner to corner).
      const w7 = Wm.buildWorld(7);
      t.expect(Wm.isPaved(w7.g[72 * W + 59]) && w7.g[72 * W + 60] === G.BRIDGE && !Wm.isPaved(noPads(w7).g[72 * W + 59]), 'the Shore Trail meets the outlet bridge (60,72) over the pad (59,72)');
    },
  },
  {
    name: 'W2-S4-14: plantings outside the pads are unchanged for seeds 1-60, none sits on a pad, and an older save keeps a shrub that grew on a pad tile (node)',
    node: true,
    async run(t) {
      const { Wm, sim, C, save, W } = await load();
      const PK = new Set(PAD_LIST.map(([x, y]) => x + ',' + y)), displaced = [];
      let same = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const w = Wm.buildWorld(seed), a = Wm.gardenPlantings(w, seed), b = Wm.gardenPlantings(noPads(w), seed);
        const out = (o) => JSON.stringify(Object.entries(o).filter(([k]) => !PK.has(k)).sort());
        if (out(a) === out(b)) same++;
        for (const k of Object.keys(a)) if (PK.has(k)) t.expect(false, `seed ${seed}: a planting sits on pad ${k}`);
        for (const k of Object.keys(b)) if (PK.has(k)) displaced.push(`${seed}:${k}:${b[k].k}`);
      }
      t.equal(same, 60, 'seeds 1-60: every planting off the pad tiles is identical to the world without pads');
      t.log(`plantings that the world without pads grows on a pad tile (seeds 1-60): ${displaced.length}: ${displaced.join(' ')}`);
      t.equal(displaced.length, 27, 'seeds 1-60: 27 of the 720 seed-pad tiles would hold a planting without the pads (1 trailside camellia or meadow plant each)');
      t.expect(displaced.every((s) => /:(camellia|fern|wildflower)$/.test(s)), 'only the random trailside camellias, ferns and Perry wildflowers; no fixed planting (camellia flanks, clouds, maples, bonsai) touches a pad');
      // An older save from a build without pads: its world is rebuilt (pads appear), its objects are kept as saved.
      const gm = sim.newGame({ seed: 1, day: 3 });
      gm.S.objs['39,48'] = { t: 'plant', k: 'camellia', c: 1, hp: 90 };
      const S2 = save.parse(save.serialize(gm.S)), gm2 = sim.attach(S2);
      t.equal([gm2.S.objs['39,48']?.k, gm2.world.g[48 * W + 39], C.blocked(gm2, 38, 48)], ['camellia', Wm.G.PATH, false], 'an older save keeps its camellia at (39,48) on the rebuilt pad, and the trail mouth (38,48) stays open');
    },
  },
  {
    name: 'W2-S4-14: storm and ice limbs stay off the trail mouths; choke changes only where a pad replaced a trailside camellia, all inside the limb-free mouths (node)',
    node: true,
    async run(t) {
      const { Wm, sim, garden, C, D, W } = await load();
      const choke = mkChoke(C);
      let nights = 0, limbs = 0;
      const near = [];
      for (let seed = 1; seed <= 250; seed++) for (const [wx, day] of [['ice', D.yd('wi', 2 + (seed % 20))], ['storm', 112 + D.yd('sp', 1 + (seed % 27))]]) {
        const gm = sim.newGame({ seed }), S = gm.S; S.day = day; S.weather = wx;
        for (const k of Object.keys(S.objs)) if (S.objs[k].t === 'limb') delete S.objs[k];
        garden.overnight(gm, {}); nights++;
        for (const k of Object.keys(S.objs)) if (S.objs[k].t === 'limb') { limbs++; const [x, y] = k.split(',').map(Number); if (gm.world.pads.some(([a, b]) => Math.abs(a - x) < 2 && Math.abs(b - y) < 2)) near.push(`${seed}:${wx}:${k}`); }
      }
      t.log(`${nights} storm and ice nights, ${limbs} limbs`);
      t.equal(near, [], 'no limb lands on a pad or within one tile of it (the trail mouth and its pad stay open)');
      // Choke tiles with and without the pads, same objects plus whatever the pad-free world grows on a pad tile.
      const changed = [];
      for (let seed = 1; seed <= 60; seed++) {
        const gm = sim.newGame({ seed, day: 0 }), w0 = noPads(gm.world), b = Wm.gardenPlantings(w0, seed);
        const gm0 = { ...gm, world: w0, S: { ...gm.S, objs: { ...gm.S.objs } } };
        for (const [x, y] of gm.world.pads) { const k = x + ',' + y; if (b[k]) gm0.S.objs[k] = b[k]; }
        for (let y = 1; y < 89; y++) for (let x = 1; x < 119; x++) {
          const a0 = !C.blocked(gm0, x, y) && choke(gm0, x, y), a1 = !C.blocked(gm, x, y) && choke(gm, x, y);
          if (a0 !== a1) changed.push({ seed, k: x + ',' + y, was: a0, now: a1, mouth: gm.world.pads.some(([p, q]) => Math.abs(p - x) < 2 && Math.abs(q - y) < 2) });
        }
      }
      t.log(`choke changes (seed:tile was->now): ${changed.map((c) => `${c.seed}:${c.k}:${c.was ? 1 : 0}->${c.now ? 1 : 0}`).join(' ')}`);
      t.expect(changed.every((c) => c.mouth), 'every tile whose 1-tile-choke status changes lies on or beside a pad, where no limb falls either way');
      t.expect(changed.every((c) => [1, 12, 22, 23, 28, 37, 50, 54, 58].includes(c.seed)), 'choke status only changes on seeds where a pad replaced a trailside camellia (1, 12, 22, 23, 28, 37, 50, 54, 58)');
    },
  },
  {
    name: 'W2-S4-14: visitors, peafowl, NPCs, crowd RNG, leaves, litter, weeds, grass and limbs run as without the pads outside those tiles (node)',
    node: true,
    async run(t) {
      const { sim, D, W } = await load();
      const PK = new Set(PAD_LIST.map(([x, y]) => x + ',' + y));
      const drop = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !PK.has(k)).sort());
      const snap = (S) => JSON.stringify([S.day, S.time, S.crs.rs, S.weather, S.visitors.map((v) => [v.id, v.x.toFixed(3), v.y.toFixed(3)]), S.peafowl.map((b) => [b.id, b.mode, b.x.toFixed(3), b.y.toFixed(3)]),
        Object.entries(S.npcs).map(([id, n]) => [id, n.place, (+n.x).toFixed(3), (+n.y).toFixed(3)]), drop(S.leaves), drop(S.litter), drop(S.weeds), drop(S.grass), drop(S.objs)]);
      // Fall 12 to 18 (Celebrate Fall's walkway leaves, leaf season from fall 16) and spring 1 to 7.
      const run = (seed, day0, keepPads) => {
        const gm = sim.newGame({ seed, day: day0 });
        if (!keepPads) { for (const [x, y, v] of gm.world.pads) gm.world.g[y * W + x] = v; gm.navVersion++; }
        const S = gm.S; let acc = '';
        for (let day = 0; day < 6; day++) {
          for (let i = 0; i < 480 * D.TICKS_PER_MIN; i++) { sim.tick(gm, {}); if (S.tick === 0 && S.time % 30 === 0) acc += snap(S); }
          sim.sleep(gm); acc += snap(S);
        }
        return acc;
      };
      for (const [seed, day0, label] of [[3, yd('fa', 12), 'fall 12-18'], [7, yd('fa', 12), 'fall 12-18'], [11, yd('sp', 1), 'spring 1-7']]) {
        const a = run(seed, day0, true), b = run(seed, day0, false);
        t.expect(a.length > 1000 && a === b, `seed ${seed}, ${label}: the seeded day matches the world with the pad tiles' old ground every 30 game minutes and after each night (${a.length} chars)`);
      }
    },
  },
  {
    name: 'W2-S4-14: in the game the pads are paved and walkable, the keeper walks from the loop onto the Koi Walk pad, and each trailhead is shot',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 6), at: 'gate', time: 720, weather: 'clear' });
      const got = await t.page.evaluate((pads) => { const g = window.__gwApp.gm.world.g; return pads.map(([x, y]) => [g[y * 120 + x], window.__game.act('blocked', x, y)]); }, PAD_LIST);
      t.equal(got, PAD_LIST.map(([x, y]) => [STONE_PADS.has(x + ',' + y) ? 14 : 2, false]), 'seed 7: the Koi Walk pads are stone, the other ten trail path, and all twelve are walkable');
      const shots = [['koi', 72, 61], ['camellia-south', 38, 47], ['camellia-north', 34, 33], ['shore-west', 16, 49], ['shore-east', 59, 72], ['birdsong', 63, 24]];
      for (const [name, x, y] of shots) {
        await t.game('act', 'teleport', x, y, 'down');
        await t.page.evaluate(() => window.__gwScene.snapCamera(window.__gwApp.gm));
        await t.waitForStable();
        await t.shot(`w4-b19-trailhead-${name}`);
      }
      // From the loop at (71,59) the keeper steps south onto the stone pad at (71,60).
      await t.game('act', 'teleport', 71, 59, 'down');
      await holdKey(t, 'ArrowDown', 20);
      const p = (await t.state()).player;
      t.expect(p.tx === 71 && p.ty >= 60, `the keeper walks from the loop onto the Koi Walk pad (${p.x},${p.y})`);
      await pageSize(t, 'in play');
    },
  },
];
