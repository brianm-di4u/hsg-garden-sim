// Wave 4 batch W4-B02 regression tests (WF-1 opposition pacing). Node-only: they run the real sim modules over
// many seeds, the way tools/balance.mjs does. Every roll is seeded, so each check gives the same answer every run
// (no chance failures); the counts are logged.
// W1-P-N06: storm limbs never block a 1-tile trail: a limb only lands where its open neighbours still meet without
// it, never on an NPC place, so BFS from the gate still reaches every tile it reached before the storm. Ice storms
// drop 6-10 limbs of hp 2 (were 8-16 of hp 3); storms keep 5-11 of hp 2.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'js', 'sim');
const load = async () => {
  const imp = (f) => import(pathToFileURL(path.join(SRC, f)).href);
  const [sim, garden, C, D, world] = await Promise.all(['sim.js', 'garden.js', 'core.js', 'data.js', 'world.js'].map(imp));
  return { sim, garden, C, D, W: world.W, H: world.H };
};
const SEEDS = 250;

export const tests = [
  {
    name: 'W1-P-N06: storm limbs skip 1-tile trails and NPC places, BFS reaches everything; ice storms drop 6-10 limbs of hp 2',
    node: true,
    async run(t) {
      const { sim, garden, C, D, W, H } = await load();
      const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      // Tiles reachable from (sx, sy), moving the way the NPC BFS does (blocked() tiles and rail edges stop it).
      const reach = (gm, sx, sy) => {
        const seen = new Uint8Array(W * H), q = [sy * W + sx]; seen[q[0]] = 1;
        for (let i = 0; i < q.length; i++) {
          const c = q[i], x = c % W, y = (c / W) | 0;
          for (const [dx, dy] of DIRS) {
            const nx = x + dx, ny = y + dy, n = ny * W + nx;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[n] || C.blocked(gm, nx, ny) || C.railBlocks(gm, x, y, nx, ny)) continue;
            seen[n] = 1; q.push(n);
          }
        }
        return seen;
      };
      // A limb sits in a 1-tile corridor when two of its open neighbours cannot meet inside its 3x3 box without it.
      const corridor = (gm, lx, ly) => {
        const open = (x, y) => !(x === lx && y === ly) && Math.abs(x - lx) <= 1 && Math.abs(y - ly) <= 1 && !C.blocked(gm, x, y);
        const nb = DIRS.map(([dx, dy]) => [lx + dx, ly + dy]).filter(([x, y]) => open(x, y) && !C.railBlocks(gm, lx, ly, x, y));
        if (nb.length < 2) return false;
        const seen = new Set([nb[0].join()]), q = [nb[0]];
        while (q.length) {
          const [x, y] = q.pop();
          for (const [dx, dy] of DIRS) {
            const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
            if (seen.has(k) || !open(nx, ny) || C.railBlocks(gm, x, y, nx, ny)) continue;
            seen.add(k); q.push([nx, ny]);
          }
        }
        return nb.some((p) => !seen.has(p.join()));
      };
      const stat = { ice: { nights: 0, min: 1e9, max: 0 }, storm: { nights: 0, min: 1e9, max: 0 } };
      let badHp = 0, onPlace = 0, inCorridor = 0, cutTiles = 0, cutPlaces = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        for (const [wx, day] of [['ice', D.yd('wi', 2 + (seed % 20))], ['storm', 112 + D.yd('sp', 1 + (seed % 27))]]) {
          const gm = sim.newGame({ seed }), S = gm.S;
          S.day = day; S.weather = wx;
          for (const k of Object.keys(S.objs)) if (S.objs[k].t === 'limb') delete S.objs[k];
          garden.overnight(gm, {});
          const limbs = Object.keys(S.objs).filter((k) => S.objs[k].t === 'limb');
          const st = stat[wx]; st.nights++; st.min = Math.min(st.min, limbs.length); st.max = Math.max(st.max, limbs.length);
          badHp += limbs.filter((k) => S.objs[k].hp !== 2).length;
          const places = Object.values(gm.world.places), placeKeys = new Set(places.map((p) => p.x + ',' + p.y));
          onPlace += limbs.filter((k) => placeKeys.has(k)).length;
          inCorridor += limbs.filter((k) => corridor(gm, ...k.split(',').map(Number))).length;
          // Reachability from the gate with tonight's limbs, then with them lifted out again.
          const g = gm.world.places.gate, after = reach(gm, g.x, g.y), held = limbs.map((k) => [k, S.objs[k]]);
          for (const [k] of held) delete S.objs[k];
          const before = reach(gm, g.x, g.y);
          for (const [k, o] of held) S.objs[k] = o;
          const limbIdx = new Set(limbs.map((k) => { const [x, y] = k.split(',').map(Number); return y * W + x; }));
          for (let i = 0; i < W * H; i++) if (before[i] && !after[i] && !limbIdx.has(i)) cutTiles++;
          cutPlaces += places.filter((p) => before[p.y * W + p.x] && !after[p.y * W + p.x]).length;
        }
      }
      t.log(`${SEEDS} seeds: ice nights ${stat.ice.nights} (${stat.ice.min}-${stat.ice.max} limbs), storm nights ${stat.storm.nights} (${stat.storm.min}-${stat.storm.max} limbs)`);
      t.expect(stat.ice.max <= 10 && stat.ice.min >= 6, `an ice storm drops 6-10 limbs (saw ${stat.ice.min}-${stat.ice.max})`);
      t.expect(stat.storm.max <= 11, `a storm still drops at most 11 limbs (saw ${stat.storm.min}-${stat.storm.max})`);
      t.equal(badHp, 0, 'every new storm or ice limb has hp 2 (2 pruning-saw cuts)');
      t.equal(onPlace, 0, 'no limb lands on an NPC place tile');
      t.equal(inCorridor, 0, 'no limb sits in a 1-tile corridor (its open neighbours always meet around it)');
      t.equal(cutTiles, 0, 'BFS from the gate reaches every tile it reached before the storm (limb tiles aside)');
      t.equal(cutPlaces, 0, 'BFS from the gate reaches every NPC place it reached before the storm');
    },
  },
];
