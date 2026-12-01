// Wave 4 batch W4-B18 regression tests (WF-1 emergent_systems).
// W1-S5-18: two small world-space payoffs.
// (1) Mariana's promise (data.js PEOPLE.mariana, 3-heart line: "Keep that path spotless on wedding days and I'll owe
//     you"). When a wedding begins (set up on time, at its start minute; or rescued Just in Time, at the rescue) and the
//     Garden of the Pine Wind, where the Full Moon Bridge path runs, is tidy (zoneStats tidy >= 85), Mariana thanks the
//     keeper: +5 friendship points and +2 to the day's rating bonus, once for that wedding. A wedding that is missed
//     earns nothing. Both amounts live in the save (S.npcs.mariana.pts, S.rateBonus) and the wedding's checked flag
//     stops a second payoff after a reload.
// (2) The Sugg model train running on leaf-free rails: each visitor who comes within 8 tiles of the Train Garden
//     (the radius the train's restart cheer already uses) smiles once, with the existing heart bubble, and gets a
//     +2 satisfaction lift (the per-visitor delight bonus, capped at 8 as before). The smile is the visitor's own
//     timer v.tr (121, counting down to 1, which also marks "already smiled"), so it never touches v.emote/v.emoteT and
//     the crowd's random stream is consumed exactly as before.
// The seeded day changes only through these payoffs: fingerprints of everything else, taken from the pre-change build
// (bf73add), are unchanged.
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { garden } from './helpers.mjs';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'js', 'sim');
const load = async () => {
  const imp = (f) => import(pathToFileURL(path.join(SRC, f)).href);
  const [sim, save, garden, world, cal] = await Promise.all(['sim.js', 'save.js', 'garden.js', 'world.js', 'calendar.js'].map(imp));
  return { sim, save, garden, world, cal };
};
const THANKS = 'Mariana: The Full Moon Bridge path was spotless for the photos. I owe you!';
const thanksCount = (gm) => gm.events.filter((e) => e.type === 'toast' && e.text === THANKS).length;

// A game on a wedding day: day - 1 slept through, so startDay draws the day's wedding (the first day of a new game has none).
function weddingDay(m, seed, day) {
  const gm = m.sim.newGame({ seed, day: day - 1 }); m.sim.sleep(gm, {}); gm.events.length = 0;
  if (!gm.S.wedding) throw new Error(`seed ${seed} day ${day} has no wedding`);
  return gm;
}
const pwTiles = (m, gm) => { const z = m.world.ZONE_INDEX.pinewind; const out = []; for (let y = 0; y < m.world.H; y++) for (let x = 0; x < m.world.W; x++) if (gm.world.zone[y * m.world.W + x] === z) out.push(x + ',' + y); return out; };
const tidyOf = (m, gm) => { gm.zcache = null; return m.garden.zoneStats(gm)[m.world.ZONE_INDEX.pinewind].tidy; };
// Clears the Pine Wind (litter, weeds, leaves, long grass) and freshens its mulch: the keeper kept it spotless.
function spotless(m, gm) {
  const S = gm.S, inPW = new Set(pwTiles(m, gm));
  for (const o of [S.litter, S.weeds, S.leaves, S.grass]) for (const k of Object.keys(o)) if (inPW.has(k)) delete o[k];
  for (const k of gm.bedTiles) if (inPW.has(k)) S.mulch[k] = S.day;
  return tidyOf(m, gm);
}
// Paper litter on the first n walkable Pine Wind tiles (each one costs the zone about 7 tidy points / its size).
function litter(m, gm, n) {
  const S = gm.S; let k = 0;
  for (const t of pwTiles(m, gm)) { if (k >= n) break; const [x, y] = t.split(',').map(Number); if (m.sim.blocked(gm, x, y) || S.litter[t]) continue; S.litter[t] = 'litter'; k++; }
  return tidyOf(m, gm);
}
const runTo = (m, gm, time) => { while (gm.S.time < time) m.sim.tick(gm, {}); };

// Everything a seeded day holds except the payoff fields (visitors' tr and photoBonus, friendship points, the rating
// sum and bonus, toasts). tidy: the keeper keeps the Pine Wind spotless and sets the wedding up a minute early.
export async function fingerprintDay(seed, day, tidy) {
  const m = await load();
  const gm = day ? weddingDayOrPlain(m, seed, day) : m.sim.newGame({ seed, day }), S = gm.S, w = S.wedding, h = m.cal.hours(S);
  while (S.time < Math.max(h.close, 1020) + 40) {
    if (tidy && w && S.time === w.at - 1 && S.tick === 0) { w.setup = true; spotless(m, gm); }
    m.sim.tick(gm, {}); if (S.day !== day) break;
  }
  const vis = S.visitors.map(({ tr, photoBonus, ...v }) => v);
  const npcs = Object.fromEntries(Object.entries(S.npcs).map(([id, { pts, ...n }]) => [id, n]));
  const rest = { crs: S.crs, vseq: S.vseq, vis, litter: S.litter, leaves: S.leaves, weeds: S.weeds, grass: S.grass, peafowl: S.peafowl, npcs, orders: S.orders, train: gm.train, wedding: S.wedding, ys: S.ys, rateN: S.rate.n, time: S.time };
  return { fp: crypto.createHash('sha1').update(JSON.stringify(rest)).digest('hex').slice(0, 16), rateBonus: S.rateBonus, mariana: S.npcs.mariana.pts, photo: S.visitors.reduce((a, v) => a + (v.photoBonus || 0), 0) };
}
function weddingDayOrPlain(m, seed, day) { const gm = m.sim.newGame({ seed, day: day - 1 }); m.sim.sleep(gm, {}); gm.events.length = 0; return gm; }

// Measured on the pre-change build (bf73add, this file's fingerprintDay run against its src/): fp, end-of-day rateBonus
// and Mariana's points (the delight bonus was 0 for every visitor left on these five days).
const BEFORE = [
  { seed: 7, day: 0, tidy: false, fp: '90b4f11acf13c179', rateBonus: 0, mariana: 0 },
  { seed: 7, day: 3, tidy: true, fp: 'beeab0a68390680d', rateBonus: 0, mariana: 0 },
  { seed: 7, day: 75, tidy: true, fp: 'e26d80f8f3cf6c9d', rateBonus: 0, mariana: 0 },
  { seed: 11, day: 6, tidy: true, fp: 'be583cd45ced2f80', rateBonus: 0, mariana: 0 },
  { seed: 3, day: 40, tidy: false, fp: '0eea14efbd2789ba', rateBonus: 0, mariana: 0 },
];

export const tests = [
  {
    name: 'W1-S5-18: a spotless Pine Wind when the wedding begins earns Mariana\'s thanks: +5 points and +2 rating bonus, once',
    node: true,
    async run(t) {
      const m = await load();
      // Seed 7, day 3: Anthony Chapel at 2:00 PM. Set up on time; the ceremony begins at 840.
      const run = (prep) => {
        const gm = weddingDay(m, 7, 3), S = gm.S, w = S.wedding;
        runTo(m, gm, w.at - 1); w.setup = true; const tidy = prep(gm);
        const before = { pts: S.npcs.mariana.pts, bonus: S.rateBonus };
        runTo(m, gm, w.at);
        const at = { pts: S.npcs.mariana.pts - before.pts, bonus: S.rateBonus - before.bonus, thanks: thanksCount(gm), checked: w.checked };
        runTo(m, gm, w.at + 240);
        return { gm, tidy, at, later: { pts: S.npcs.mariana.pts - before.pts, bonus: S.rateBonus - before.bonus, thanks: thanksCount(gm) } };
      };
      const clean = run((gm) => spotless(m, gm));
      t.expect(clean.tidy >= 85, `the swept Pine Wind is tidy (${clean.tidy})`);
      t.equal([clean.at.pts, clean.at.bonus, clean.at.thanks, clean.at.checked], [5, 2, 1, true], 'the ceremony begins: Mariana +5 points, rating bonus +2, one thank-you toast');
      t.equal([clean.later.pts, clean.later.bonus, clean.later.thanks], [5, 2, 1], 'four hours later it has still paid once');
      t.expect(clean.gm.events.some((e) => e.type === 'toast' && /A wedding is under way at Anthony Chapel/.test(e.text)), 'the usual under-way toast still fires');

      // The threshold: litter added one piece at a time until the Pine Wind drops under 85.
      let n = 0, tidyN = 100;
      for (; n < 80; n++) { const gm = weddingDay(m, 7, 3); spotless(m, gm); tidyN = litter(m, gm, n + 1); if (tidyN < 85) break; }
      const at85 = run((gm) => { spotless(m, gm); return litter(m, gm, n); });
      const under = run((gm) => { spotless(m, gm); return litter(m, gm, n + 1); });
      t.expect(at85.tidy >= 85 && under.tidy < 85, `${n} pieces leave it at ${at85.tidy}, ${n + 1} at ${under.tidy}`);
      t.equal([at85.at.pts, at85.at.bonus, at85.at.thanks], [5, 2, 1], `tidy ${at85.tidy} (>= 85): thanked`);
      t.equal([under.later.pts, under.later.bonus, under.later.thanks], [0, 0, 0], `tidy ${under.tidy} (< 85): no thanks, no points, no bonus`);

      // A wedding nobody set up is missed (rating bonus -6 as before) and earns no thanks however tidy the path.
      const gm = weddingDay(m, 7, 3), S = gm.S, w = S.wedding; spotless(m, gm);
      runTo(m, gm, w.at + 40);
      t.equal([w.checked, w.setup, S.ys.weddingsMissed, S.rateBonus, S.npcs.mariana.pts, thanksCount(gm)], [true, false, 1, -6, 0, 0], 'a missed wedding: -6 as before, no thanks');
    },
  },
  {
    name: 'W1-S5-18: a wedding rescued Just in Time thanks Mariana at the rescue; a late setup after the grace does not',
    node: true,
    async run(t) {
      const m = await load();
      const rescue = (late, prep) => {
        const gm = weddingDay(m, 7, 3), S = gm.S, w = S.wedding;
        S.inv[9] = { id: 'kit', n: 1 }; S.sel = 9;
        runTo(m, gm, w.at + late); const tidy = prep(gm);
        const before = { pts: S.npcs.mariana.pts, bonus: S.rateBonus }; gm.events.length = 0;
        const f = gm.world.fixed.find((x) => x.t === 'venue' && x.k === w.venue);
        m.sim.interactAt(gm, f.x, f.y);
        const toasts = gm.events.filter((e) => e.type === 'toast').map((e) => e.text);
        runTo(m, gm, w.at + 120);
        return { tidy, w, toasts, pts: S.npcs.mariana.pts - before.pts, bonus: S.rateBonus - before.bonus, thanks: thanksCount(gm) };
      };
      const clean = rescue(5, (gm) => spotless(m, gm));
      t.equal([clean.w.setup, clean.w.rescued], [true, true], 'set up 5 minutes late: rescued');
      t.expect(clean.toasts.indexOf(THANKS) > clean.toasts.findIndex((x) => /Just in Time!/.test(x)), 'the thanks follows the Just in Time toast');
      // Rescue itself costs -1 and completes the order; the thanks adds +2 on top, compared with an untidy rescue.
      const dirty = rescue(5, (gm) => { spotless(m, gm); return litter(m, gm, 40); });
      t.expect(dirty.tidy < 85, `littered Pine Wind (${dirty.tidy})`);
      t.equal([clean.pts - dirty.pts, clean.bonus - dirty.bonus, clean.thanks, dirty.thanks], [5, 2, 1, 0], 'tidy rescue: +5 points and +2 bonus more than an untidy one, thanked once');
      const late = rescue(30, (gm) => spotless(m, gm));
      t.equal([late.w.setup, !!late.w.rescued, late.thanks], [true, false, 0], 'set up after the grace ("Set up, but late"): no thanks');
    },
  },
  {
    name: 'W1-S5-18: the thanks is kept in the save and never paid twice; a save from before the ceremony pays once',
    node: true,
    async run(t) {
      const m = await load();
      const gm = weddingDay(m, 7, 3), S = gm.S, w = S.wedding;
      runTo(m, gm, w.at - 1); w.setup = true; spotless(m, gm);
      // A save taken a minute before the ceremony (the format is unchanged: nothing new is stored for the wedding).
      const pre = m.save.serialize(S);
      runTo(m, gm, w.at + 1);
      const after = m.save.parse(m.save.serialize(S));
      t.equal([after.npcs.mariana.pts, after.rateBonus, after.wedding.checked], [S.npcs.mariana.pts, S.rateBonus, true], 'points, bonus and the checked wedding survive a save');
      const g2 = m.sim.attach(after); runTo(m, g2, w.at + 120);
      t.equal([g2.S.npcs.mariana.pts, g2.S.rateBonus, thanksCount(g2)], [S.npcs.mariana.pts, S.rateBonus, 0], 'reloaded after the ceremony: no second payoff');
      const g3 = m.sim.attach(m.save.parse(pre)), p0 = g3.S.npcs.mariana.pts, b0 = g3.S.rateBonus;
      runTo(m, g3, w.at + 120);
      t.equal([g3.S.npcs.mariana.pts - p0, g3.S.rateBonus - b0, thanksCount(g3)], [5, 2, 1], 'reloaded before the ceremony: paid once');
      // The day's rating counts the +2 like any earned bonus (Fuse-Box Rescue's +2 goes the same way).
      const sum = m.sim.sleep(g3, {});
      t.expect(sum.breakdown && sum.rating != null, 'the day closes with a rating');
    },
  },
  {
    name: 'W1-S5-18: visitors passing the running, leaf-free train smile once and get +2 satisfaction; a halted train gives none',
    node: true,
    async run(t) {
      const m = await load();
      // Seed 7, Spring 1: clear rails, the train runs; visitors on the loop pass within 8 tiles of the Train Garden.
      const gm = m.sim.newGame({ seed: 7, day: 0 }), S = gm.S;
      const near = (v) => Math.hypot(v.x - 80.5, v.y - 35) < 8;
      let first = null, firstTick = 0, ticks = 0;
      while (!first && S.time < 1100) { m.sim.tick(gm, {}); ticks++; first = S.visitors.find((v) => v.tr); }
      t.expect(!!first, `a visitor reached the Train Garden (${S.time})`);
      if (!first) return;
      t.equal([gm.train.leaves, gm.train.speed > 0, near(first), first.tr, first.photoBonus], [0, true, true, 121, 2], 'on reaching it: smile timer 121, +2 satisfaction');
      firstTick = ticks;
      const id = first.id;
      for (let k = 0; k < 400; k++) m.sim.tick(gm, {});
      const v = S.visitors.find((x) => x.id === id);
      if (v) t.equal([v.tr, v.photoBonus], [1, 2], '400 ticks on: the smile has run down to the once-only mark 1 and the lift is still +2');
      t.expect(S.visitors.every((x) => !x.tr || x.photoBonus >= 2), 'every smiling visitor carries the lift');
      t.expect(S.visitors.every((x) => (x.photoBonus || 0) <= 8), 'the delight bonus keeps its cap of 8');
      t.expect(firstTick > 0, 'fired during play');

      // Two leaves on G.RAIL halt the train: nobody new smiles while it stands.
      const g2 = m.sim.newGame({ seed: 7, day: 0 }), S2 = g2.S;
      for (const k of g2.railTiles.slice(0, 2)) S2.leaves[k] = 2;
      let met = 0;
      while (S2.time < 1100) { m.sim.tick(g2, {}); for (const x of S2.visitors) if (near(x)) met++; }
      t.expect(met > 0 && g2.train.speed === 0, `visitors passed the halted train (${met} visitor-ticks in range)`);
      t.equal(S2.visitors.filter((x) => x.tr).length, 0, 'no smile, no lift from a halted train');

      // An older save's visitors (no tr field) smile like anyone else; the timer is saved.
      const g3 = m.sim.newGame({ seed: 7, day: 0 });
      runTo(m, g3, 700);
      for (const x of g3.S.visitors) { delete x.tr; delete x.photoBonus; }
      const g4 = m.sim.attach(m.save.parse(m.save.serialize(g3.S)));
      let f4 = null; while (!f4 && g4.S.time < 1100) { m.sim.tick(g4, {}); f4 = g4.S.visitors.find((x) => x.tr); }
      t.expect(!!f4 && f4.photoBonus >= 2, 'an older save\'s visitor smiles at the train');
      const back = m.save.parse(m.save.serialize(g4.S)).visitors.find((x) => x.id === f4.id);
      t.equal([back.tr > 1, back.photoBonus], [true, f4.photoBonus], 'the smile timer and the lift are saved');
    },
  },
  {
    name: 'W1-S5-18: the seeded day changes only through the two payoffs (fingerprints of the pre-change build)',
    node: true,
    async run(t) {
      for (const b of BEFORE) {
        const a = await fingerprintDay(b.seed, b.day, b.tidy);
        t.equal(a.fp, b.fp, `seed ${b.seed} day ${b.day}${b.tidy ? ' (spotless wedding)' : ''}: everything but the payoffs is unchanged`);
        t.equal([a.rateBonus - b.rateBonus, a.mariana - b.mariana], b.tidy ? [2, 5] : [0, 0], `seed ${b.seed} day ${b.day}: rating bonus and Mariana's points move only by the thanks`);
      }
    },
  },
  {
    name: 'W1-S5-18: the train smile draws the existing heart bubble and stops when its timer runs down',
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'trainYard', time: 600 });
      // Wait on state: step until a visitor near the Train Garden is smiling.
      let ok = false;
      for (let i = 0; i < 300 && !ok; i++) { await t.game('step', 36); ok = await t.page.evaluate(() => window.__gwApp.gm.S.visitors.some((v) => v.tr > 1)); }
      t.expect(ok, 'a visitor smiles at the running train');
      if (!ok) return;
      const r = await t.page.evaluate(() => {
        const sc = window.__gwScene, gm = window.__gwApp.gm, v = gm.S.visitors.find((x) => x.tr > 1);
        const pink = (fake) => { const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); const k0 = sc.emote(g, fake, 64, 1000); g.clearRect(0, 0, 96, 96); const k = sc.emote(g, fake, 64, 1400);
          const d = g.getImageData(0, 0, 96, 96).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.abs(d[i] - 0xf2) + Math.abs(d[i + 1] - 0x88) + Math.abs(d[i + 2] - 0xa4) < 30) n++; return { k0, k, n }; };
        return { real: { tr: v.tr, emoteT: v.emoteT }, smiling: pink({ x: 0.3, y: 2.5, tr: 100, emoteT: 0, emote: null }), done: pink({ x: 0.3, y: 2.5, tr: 1, emoteT: 0, emote: null }), flower: pink({ x: 0.3, y: 2.5, tr: 100, emoteT: 50, emote: '…' }) };
      });
      t.expect(r.smiling.k > 0.9 && r.smiling.n > 30, `tr 100: the heart bubble is drawn (k ${r.smiling.k}, ${r.smiling.n} heart-pink px)`);
      t.equal([r.done.k, r.done.n], [0, 0], 'tr 1 (smile over): no bubble');
      t.expect(r.flower.k > 0.9 && r.flower.n === 0, `a live emote of its own ('…') takes precedence over the train smile (${r.flower.n} heart px)`);
      await t.shot('w4-b18-train-smile');
    },
  },
];
