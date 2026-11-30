// Wave 4 batch W4-B13 regression tests (WF-6 gameplay_systems).
// W6-P-N05: the three Children's Adventure Garden wading pools (world.pools, G.POND tiles at 60,26 / 61,27 / 62,30)
// are not the Pine Wind koi pond. gm.pondTiles leaves them out (sim.js rebuildWorld), so leaves on them never make a
// koi order; raking them credits the Children's rake order, never the koi order (garden.js careAt); and koi swim only
// in the real pond (scene.js waterFx draws splash ripples on the pools instead). Those three were built in efb930a
// (W1-S5-03) and eeae096 (W2-B15). The published build (main) still counts the pools as koi pond, so a save from it can
// hold a koi order sized for leaves on the pools; sim.attach() now sizes an open koi order to what is left on the real
// pond (paying it if the pond is already clear and some of it was done, dropping it if none was), so no order is stuck.
// Node checks are seeded and exact; the render check freezes the koi (reduced motion) and counts the koi bodies drawn.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { garden, yd } from './helpers.mjs';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'js', 'sim');
const load = async () => {
  const imp = (f) => import(pathToFileURL(path.join(SRC, f)).href);
  const [sim, orders, save] = await Promise.all(['sim.js', 'orders.js', 'save.js'].map(imp));
  return { sim, orders, save };
};
const xy = (k) => k.split(',').map(Number);
// Rake the tile (x, y) with the Tier-1 rake (one tile a swing), the way a player's Use does.
const rake = (sim, gm, k) => { const S = gm.S; S.tier = 1; S.sel = S.inv.findIndex((i) => i && i.id === 'rake'); const [x, y] = xy(k); return sim.useItemAt(gm, x, y); };
const koi = (S) => S.orders.find((o) => o.type === 'koi') || null;
const others = (S) => JSON.stringify(S.orders.filter((o) => o.type !== 'koi'));

export const tests = [
  {
    name: 'W6-P-N05: the wading pools are not the koi pond (pondTiles, koi orders, raking)',
    node: true,
    async run(t) {
      const { sim, orders } = await load();
      for (const seed of [3, 7, 11]) {
        const gm = sim.newGame({ seed, day: 30 }), pools = [...gm.world.pools];
        t.equal(pools, ['60,26', '61,27', '62,30'], `seed ${seed}: the three wading pools`);
        t.equal(pools.map((k) => gm.world.zoneId(...xy(k))), ['children', 'children', 'children'], `seed ${seed}: the pools lie in the Children's Adventure Garden`);
        t.equal(gm.pondTiles.filter((k) => gm.world.pools.has(k)), [], `seed ${seed}: pondTiles leaves out every wading pool`);
        t.equal([...new Set(gm.pondTiles.map((k) => gm.world.zoneId(...xy(k))))], ['pinewind'], `seed ${seed}: every pond tile is in the Garden of the Pine Wind`);
        t.equal(gm.pondTiles.length, 31, `seed ${seed}: the koi pond keeps its 31 tiles`);
      }
      const gm = sim.newGame({ seed: 7, day: 30 }), S = gm.S, pools = [...gm.world.pools], pond = gm.pondTiles;
      S.leaves = {}; for (const k of pools) S.leaves[k] = 2;
      t.equal(orders.generate(gm).filter((o) => o.type === 'koi'), [], 'leaves on the wading pools alone make no koi order');
      S.leaves = { [pond[3]]: 1, [pond[9]]: 1, [pools[2]]: 2 };
      const gen = orders.generate(gm).filter((o) => o.type === 'koi').map((o) => [o.id, o.n]);
      t.equal(gen, [['koi:pinewind', 2]], 'two leafy pond tiles make a koi order for 2 (the leafy pool is not counted)');
      // Raking the pool credits the Children's rake order; raking the real pond credits and finishes the koi order.
      S.orders = [
        { id: 'koi:pinewind', type: 'koi', zone: 'pinewind', n: 2, prog: 0, done: false, pay: 8, title: 'Skim koi pond', unit: 'tiles' },
        { id: 'rake:children', type: 'rake', zone: 'children', n: 3, prog: 0, done: false, pay: 8, title: 'Clear leaves', unit: 'tiles' },
      ];
      rake(sim, gm, pools[2]);
      t.equal([S.orders[0].prog, S.orders[1].prog, !!S.leaves[pools[2]]], [0, 1, false], 'raking a wading pool clears it and credits the Children\'s rake order, not the koi order');
      const m0 = S.money; rake(sim, gm, pond[3]); rake(sim, gm, pond[9]);
      t.equal([S.orders[0].prog, S.orders[0].done, S.money - m0 >= 8], [2, true, true], 'raking the two pond tiles finishes the koi order and pays it');
    },
  },
  {
    name: 'W6-P-N05: an older save with a koi order counted from the wading pools loads with an order that can be finished',
    node: true,
    async run(t) {
      const { sim, save } = await load();
      const base = sim.newGame({ seed: 7, day: 30 }), pools = [...base.world.pools], pond = base.pondTiles;
      const K = (n, prog, done = false) => ({ id: 'koi:pinewind', type: 'koi', zone: 'pinewind', n, prog, done, pay: 8, title: 'Skim leaves off the koi pond', unit: 'tiles' });
      // A save as the published build wrote it: same version, the koi order counted every leafy G.POND tile.
      const old = (koiOrder, leaves) => { const S = JSON.parse(JSON.stringify(base.S)); S.orders = [...S.orders.slice(0, 3), koiOrder]; S.leaves = leaves; S.daystats = { koi: 1 }; return save.serialize(S); };
      const reload = (text) => sim.attach(save.parse(text));
      const pre = JSON.parse(old(K(3, 0), {})).state;

      // 1) Three leafy tiles counted, one of them on the real pond: the order asks for the one tile that is there.
      let gm = reload(old(K(3, 0), { [pools[0]]: 1, [pools[1]]: 1, [pond[5]]: 1 }));
      t.equal([koi(gm.S).n, koi(gm.S).prog, koi(gm.S).done], [1, 0, false], 'n 3 with one leafy pond tile loads as 0/1, still open');
      t.equal(others(gm.S), JSON.stringify(pre.orders.slice(0, 3)), 'the other orders load unchanged');
      t.equal([gm.S.leaves[pools[0]], gm.S.leaves[pools[1]], gm.S.daystats.koi], [1, 1, 1], 'the leaves on the pools and the day\'s koi tally are kept');
      let m0 = gm.S.money; rake(sim, gm, pond[5]);
      t.equal([koi(gm.S).done, gm.S.money - m0 >= 8], [true, true], 'raking that pond tile finishes and pays the order');

      // 2) Only the pools were leafy: nothing on the koi pond to skim, nothing done, so the order leaves the board.
      gm = reload(old(K(2, 0), { [pools[0]]: 1, [pools[2]]: 3 }));
      t.equal(koi(gm.S), null, 'a koi order counted only from the pools is dropped');
      t.equal(others(gm.S), JSON.stringify(pre.orders.slice(0, 3)), 'and the other orders load unchanged');

      // 3) Two tiles already skimmed (some of them pools, under the old build) and the pond is clear: the order is done and paid once.
      const text = old(K(3, 2), { [pools[1]]: 1 }); m0 = JSON.parse(text).state.money;
      gm = reload(text);
      t.equal([koi(gm.S).n, koi(gm.S).prog, koi(gm.S).done, gm.S.money - m0], [2, 2, true, 8], 'n 3 at 2 done with a clear pond loads done at 2/2 and pays its $8');
      const again = reload(save.serialize(gm.S));
      t.equal([JSON.stringify(again.S.orders), again.S.money], [JSON.stringify(gm.S.orders), gm.S.money], 'saving and loading again changes nothing (paid once)');

      // 4) A save the fixed build wrote (or a koi order that still fits) loads exactly as saved.
      for (const [o, lv, label] of [[K(2, 1), { [pond[1]]: 1, [pond[2]]: 2 }, 'open 1/2, two leafy pond tiles'], [K(2, 0), { [pond[1]]: 1, [pond[2]]: 1 }, 'open 0/2, two leafy pond tiles'], [K(4, 1, true), {}, 'already done']]) {
        const tx = old(o, lv); gm = reload(tx);
        t.equal([JSON.stringify(gm.S.orders), gm.S.money], [JSON.stringify(JSON.parse(tx).state.orders), JSON.parse(tx).state.money], `a koi order that still fits loads unchanged (${label})`);
      }
    },
  },
  {
    name: 'W6-P-N05: koi swim in the Pine Wind pond and never in the wading pools',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 10), at: 'gate', time: 720, weather: 'clear' });
      await t.waitForStable();
      // Count, by tile, the koi bodies waterFx draws (the 0.105 x 0.044 tile ellipse in a koi colour) and the wading-pool
      // splash rings (#eef9ff). The ring branch is what keeps a pool out of the koi branch, so it must draw on the pool.
      const res = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene, P = CanvasRenderingContext2D.prototype, KOI = ['#f4f0ea', '#e8702a', '#f0b030'];
        const st = P.setTransform, el = P.ellipse, seen = {}, ring = {};
        P.setTransform = function (...a) { if (a.length === 6 && a[0] === 1 && a[3] === 1) this.__o = [a[4], a[5]]; return st.apply(this, a); };
        P.ellipse = function (x, y, rx, ry, ...a) {
          const u = sc.R.u, m = this.getTransform(), k = this.__o && Math.floor((m.a * x + m.c * y + m.e - this.__o[0]) / u) + ',' + Math.floor((m.b * x + m.d * y + m.f - this.__o[1]) / u);
          if (k && x === 0 && y === 0 && Math.abs(rx - u * 0.105) < 1e-6 && Math.abs(ry - u * 0.044) < 1e-6 && KOI.includes(this.fillStyle)) seen[k] = (seen[k] || 0) + 1;
          if (k && this.strokeStyle === '#eef9ff') ring[k] = (ring[k] || 0) + 1;
          return el.call(this, x, y, rx, ry, ...a);
        };
        const out = {}, prev = sc.R.reduced;
        try {
          sc.R.reduced = true;
          for (const [id, x, y] of [['pools', 61.5, 28.5], ['pond', 66.5, 64.5]]) {
            for (const o of [seen, ring]) for (const k in o) delete o[k];
            gm.S.player.x = x; gm.S.player.y = y; sc.snapCamera(gm); window.__game.act('render');
            out[id] = { ...seen }; out[id + 'Ring'] = { ...ring };
          }
        } finally { P.setTransform = st; P.ellipse = el; sc.R.reduced = prev; }
        return { out, pools: [...gm.world.pools].filter((k) => { const [x, y] = k.split(',').map(Number); return gm.world.g[y * 120 + x] === 6; }), pond: gm.pondTiles };
      });
      const pondKoi = Object.keys(res.out.pond), poolKoi = [...Object.keys(res.out.pools), ...pondKoi].filter((k) => res.pools.includes(k));
      t.log(`koi bodies: pond view ${JSON.stringify(res.out.pond)}, pools view ${JSON.stringify(res.out.pools)}; splash rings: pools view ${JSON.stringify(res.out.poolsRing)}, pond view ${JSON.stringify(res.out.pondRing)}; wading pools that are water: ${res.pools}`);
      t.expect(res.pools.length >= 1 && res.pools.every((k) => res.out.poolsRing[k] > 0), `every wading pool that is water draws its splash rings, not the koi branch (${JSON.stringify(res.out.poolsRing)})`);
      t.equal(Object.keys(res.out.pondRing), [], 'the koi pond draws no wading-pool splash rings');
      t.expect(pondKoi.length >= 3, `koi swim in the Pine Wind pond (${pondKoi.length} tiles with koi)`);
      t.equal(pondKoi.filter((k) => !res.pond.includes(k)), [], 'every koi drawn in the pond view swims on a koi-pond tile');
      t.equal(poolKoi, [], 'no koi swim in a wading pool');
      t.equal(Object.keys(res.out.pools).filter((k) => !res.pond.includes(k)), [], 'the pools view draws no koi off the koi pond');
    },
  },
];
