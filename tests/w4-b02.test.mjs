// Wave 4 batch W4-B02 regression tests (WF-1 opposition pacing). Node-only: they run the real sim modules over
// many seeds, the way tools/balance.mjs does. Every roll is seeded, so each check gives the same answer every run
// (no chance failures); the counts are logged.
// W1-P-N06: storm limbs never block a 1-tile trail: a limb only lands where its open neighbours still meet without
// it, never on an NPC place, so BFS from the gate still reaches every tile it reached before the storm. Ice storms
// drop 6-10 limbs of hp 2 (were 8-16 of hp 3); storms keep 5-11 of hp 2.
// W1-S3-06: hard freezes at least 5 days apart (S.lastFreezeDay, saved and defaulted for older saves), the 2-day
// forecast applies the same cooldown, and Fall 25 (the eve of Opening Night, per the WF-1 contract's Storm & Freeze
// Caps) is never a storm day. The Holiday Lights fault cap (<= 4 a night, <= 3 with Dale) is W2-B11's (dbe5278).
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
  {
    name: 'W1-S3-06: hard freezes at least 5 days apart (S.lastFreezeDay), the 2-day forecast agrees, and Fall 25 never storms',
    node: true,
    async run(t) {
      const { sim, garden, D } = await load();
      const YEARS = 3;
      let freezes = 0, close = 0, minGap = 1e9, fcWrong = 0, fa25 = 0, fa25Bad = 0, seedYears = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const gm = sim.newGame({ seed }), S = gm.S;
        let last = null, fc = null;
        for (let day = 1; day < 112 * YEARS; day++) {
          S.day = day; garden.rollWeather(gm, false);
          // What the 2-day forecast said yesterday about today must be what today rolled.
          if (fc && (fc.freezeTonight !== S.freezeTonight || fc.weather !== S.weather)) fcWrong++;
          fc = sim.forecast(S, 2)[0];
          if (S.freezeTonight) {
            freezes++;
            if (last != null) { minGap = Math.min(minGap, day - last); if (day - last <= 4) close++; }
            last = day;
          }
          if (day % 112 === D.yd('fa', 25)) { fa25++; if (S.weather === 'storm' || S.weather === 'ice') fa25Bad++; }
        }
        seedYears += YEARS;
      }
      t.log(`${SEEDS} seeds x ${YEARS} years: ${freezes} hard freezes (${(freezes / seedYears).toFixed(2)} a year), closest pair ${minGap} days apart; ${fa25} Fall 25 days`);
      t.equal(close, 0, 'no two hard freezes fall within 4 days of each other');
      t.expect(freezes / seedYears >= 1.5, `hard freezes still come (${(freezes / seedYears).toFixed(2)} a year)`);
      t.equal(fcWrong, 0, 'the 2-day forecast for tomorrow always matches what tomorrow rolls');
      t.equal(fa25Bad, 0, 'Fall 25 (the eve of Opening Night) is never a storm or ice day');
    },
  },
  {
    name: 'W1-S3-06: S.lastFreezeDay is saved, and an older save without it loads with the default',
    node: true,
    async run(t) {
      const { sim, garden } = await load();
      const save = await import(pathToFileURL(path.join(SRC, 'save.js')).href);
      const gm = sim.newGame({ seed: 7 }), S = gm.S;
      t.equal(S.lastFreezeDay, -9, 'a new game starts with lastFreezeDay -9 (no freeze yet)');
      let day = 1; for (; day < 112 * 2 && !S.freezeTonight; day++) { S.day = day; garden.rollWeather(gm, false); }
      t.expect(S.freezeTonight && S.lastFreezeDay === S.day, `a hard freeze records its day (${S.lastFreezeDay} on day ${S.day})`);
      const again = save.parse(save.serialize(S));
      t.equal(again.lastFreezeDay, S.day, 'lastFreezeDay survives a save and load');
      const old = JSON.parse(save.serialize(S)); delete old.state.lastFreezeDay;
      let loaded = null, err = null;
      try { loaded = save.parse(JSON.stringify(old)); sim.attach(loaded); } catch (e) { err = e.message; }
      t.expect(!err && loaded.lastFreezeDay === -9, `an older save without lastFreezeDay loads and defaults it to -9 (${err || loaded.lastFreezeDay})`);
      // With the default, the older save's next freeze is not held back by a cooldown it never had.
      loaded.day = S.day + 1; const f = garden.forecastDay(loaded.seed, loaded.day, loaded.lastFreezeDay), raw = garden.forecastDay(loaded.seed, loaded.day);
      t.equal(f.freezeTonight, raw.freezeTonight, 'the default never suppresses a freeze');
    },
  },
  {
    name: 'W1-S3-06: Holiday Lights faults stay <= 4 a night, <= 3 with Dale at 3 hearts, over every live night and many seeds',
    node: true,
    async run(t) {
      const { sim, D } = await load();
      const disp = await import(pathToFileURL(path.join(SRC, 'displays.js')).href);
      let nights = 0, maxBase = 0, maxDale = 0, totBase = 0, totDale = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const gm = sim.newGame({ seed }), S = gm.S, hl = gm.world.markers.filter((m) => m.show === 'hl');
        for (const wx of ['storm', 'ice', 'rain', 'clear']) for (const pts of [0, 60]) for (let d = D.yd('fa', 26); d <= D.yd('wi', 10); d++) {
          S.day = 112 * (seed % 3) + d; S.weather = wx; S.npcs.dale.pts = pts; S.disp = {};
          for (const m of hl) S.disp[m.id] = { st: 'ok' };
          const sum = {}; disp.nightly(gm, sum); const n = sum.dark || 0; nights++;
          if (pts) { maxDale = Math.max(maxDale, n); totDale += n; } else { maxBase = Math.max(maxBase, n); totBase += n; }
        }
      }
      t.log(`${nights} live nights with every piece lit: max ${maxBase} faults (${totBase} in all), with Dale max ${maxDale} (${totDale} in all)`);
      t.expect(maxBase <= 4, `never more than 4 Holiday Lights faults in a night (max ${maxBase})`);
      t.expect(maxDale <= 3, `never more than 3 with Dale's 3-heart perk (max ${maxDale})`);
      t.expect(totDale < totBase, `Dale's perk still means fewer faults (${totBase} -> ${totDale})`);
    },
  },
];
