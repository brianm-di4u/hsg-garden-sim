// Wave 4 batch W4-B05 regression tests (WF-2 agency funnels).
// W2-S4-05: on Day 1 (S.day === 0) George the peacock starts on the Welcome Plaza's east edge (92,50, W2-B21
// ddeafc9), but the 06:00-06:40 roost rule walked him off to his roost tree (84,53) within the first game minutes,
// before a new keeper could leave the yard. Day 1's George now holds the plaza edge until 06:40, so he is there,
// in view, as the keeper clears the parking edge; Ruth's Day-1 line sends the keeper west past the fingerpost to
// him. Every other day, and Day 1's other birds and visitors before 06:40, run exactly as before (fingerprints of
// the pre-change build).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { garden } from './helpers.mjs';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'js', 'sim');
const imp = (f) => import(pathToFileURL(path.join(SRC, f)).href);
const pageChars = (t) => t.page.evaluate(() => document.documentElement.outerHTML.length);

// Is George drawn this frame, and is his body inside the canvas?
const georgeInView = (t) => t.page.evaluate(() => {
  const gm = window.__gwApp.gm, R = window.__gwScene.R, g = gm.S.peafowl.find((b) => b.id === 'george');
  window.__gwScene.snapCamera(gm);
  window.__game.act('render');
  const sx = (g.x - R.cam.x) * R.u, sy = (g.y - 0.5 - R.cam.y) * R.u;
  return { drawn: !!(R.peafowlLast && R.peafowlLast.george), onCanvas: sx > 0 && sx < R.cssW && sy > 0 && sy < R.cssH, at: [+g.x.toFixed(2), +g.y.toFixed(2)], mode: g.mode, w: R.cssW, h: R.cssH };
});

// Pre-change (pipeline/wave-4 at W4-B04, 1b87140) fingerprints of the crowd sim: every 20 game minutes the
// time, the crowd RNG state, each peafowl's mode and position and each visitor's position, hashed (FNV-1a).
const FNV = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
const BEFORE = { '3/1': '305b8e6f', '3/2': '305b8e6f', '3/6': '1ad1dc74', '3/33': 'd89e6d5d', '3/70': 'd89e6d5d', '7/1': '1c3be193', '7/2': '1c3be193', '7/6': 'd7aa32a1', '7/33': '7cc9608e', '7/70': '44b80202' };
const HENS_BEFORE_0640 = { 3: '186d0036', 7: '34d5ded6' };

export const tests = [
  {
    name: 'W2-S4-05: Day-1 George holds the Welcome Plaza east edge through the 06:00-06:40 roost window (node)',
    node: true,
    async run(t) {
      const [sim, D] = await Promise.all(['sim.js', 'data.js'].map(imp));
      for (const seed of [3, 7]) {
        const gm = sim.newGame({ seed, day: 0 }), S = gm.S, g = S.peafowl.find((b) => b.id === 'george');
        let off = 0, roosting = 0;
        while (S.time < 400) { sim.tick(gm, {}); if (Math.hypot(g.x - 92.5, g.y - 50.9) > 0.01) off++; if (g.mode === 'roost' || g.mode === 'toRoost') roosting++; }
        t.equal([off, roosting], [0, 0], `seed ${seed}: Day-1 George stays at (92.5,50.9), awake, from 06:00 to 06:40`);
        for (let i = 0; i < 60 * D.TICKS_PER_MIN; i++) sim.tick(gm, {});
        t.expect(g.mode !== 'roost' && Math.hypot(g.x - 89.5, g.y - 49.9) <= 8, `seed ${seed}: at 07:40 he is still around the Welcome Center (${g.x.toFixed(1)},${g.y.toFixed(1)} ${g.mode})`);
        // Any other day he still goes to roost before 06:40.
        const gm1 = sim.newGame({ seed, day: 1 }), g1 = gm1.S.peafowl.find((b) => b.id === 'george');
        for (let i = 0; i < 3 * D.TICKS_PER_MIN; i++) sim.tick(gm1, {});
        t.equal(g1.mode, 'toRoost', `seed ${seed}: on Day 2 George still heads to roost at 06:03`);
        // And so does Day 1's George in the evening.
        S.time = 1180; S.tick = 0;
        for (let i = 0; i < 6; i++) sim.tick(gm, {});
        t.expect(g.mode === 'toRoost' || g.mode === 'roost', `seed ${seed}: Day-1 George heads to roost at night (${g.mode})`);
      }
    },
  },
  {
    name: 'W2-S4-05: other days, and Day 1 before 06:40 for everyone but George, run exactly as before (node)',
    node: true,
    async run(t) {
      const [sim, D] = await Promise.all(['sim.js', 'data.js'].map(imp));
      const snap = (S) => JSON.stringify([S.time, S.crs.rs, S.peafowl.map((b) => [b.id, b.mode, b.x.toFixed(3), b.y.toFixed(3)]), S.visitors.map((v) => [v.id, v.x.toFixed(3), v.y.toFixed(3)])]);
      const run = (seed, day, mins, keep = () => true) => {
        const gm = sim.newGame({ seed, day }), S = gm.S; let acc = '';
        for (let i = 0; i < mins * D.TICKS_PER_MIN; i++) { sim.tick(gm, {}); if (S.tick === 0 && S.time % 20 === 0) acc += snap({ ...S, peafowl: S.peafowl.filter(keep) }); }
        return FNV(acc);
      };
      const got = {};
      for (const k of Object.keys(BEFORE)) { const [seed, day] = k.split('/').map(Number); got[k] = run(seed, day, 300); }
      t.equal(got, BEFORE, 'days 2, 3, 7, 34 and 71 (seeds 3 and 7, 06:00-11:00): crowd RNG, peafowl and visitors unchanged');
      // The pre-change Day-1 fingerprint to 06:39 included George; this one checks the hens, visitors and RNG alone.
      const hens = {};
      for (const seed of [3, 7]) hens[seed] = run(seed, 0, 39, (b) => b.id !== 'george');
      t.equal(hens, HENS_BEFORE_0640, 'Day 1 06:00-06:39: crowd RNG, peahens and visitors unchanged');
    },
  },
  {
    name: 'W2-S4-05: Day-1 George is on walkable plaza and in view as the keeper clears the parking edge (desktop, 390x844, 844x390)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 3, day: 0, at: 'start', time: 360 });
      await t.waitForStable();
      const tile = await t.page.evaluate(() => ({ blocked: window.__game.act('blocked', 92, 50), g: window.__gwApp.gm.world.g[50 * 120 + 92], zone: window.__gwApp.gm.world.zone[50 * 120 + 92] }));
      t.equal(tile.blocked, false, 'George\'s Day-1 tile (92,50) is walkable');
      t.equal(tile.g, 14, '(92,50) is Welcome Plaza stone');
      // The keeper takes a few game minutes to leave the yard; George must still be there when they arrive.
      let s = await t.game('step', 20 * 18);
      const g20 = s.peafowl.find((b) => b.id === 'george');
      t.equal([g20.x, g20.y, g20.mode === 'roost' || g20.mode === 'toRoost'], [92.5, 50.9, false], `at 06:20 George is still on the plaza edge (${g20.mode})`);
      const vps = t.viewport === 'mobile' ? [[390, 844], [844, 390]] : [[1280, 800]];
      for (const [w, h] of vps) {
        if (t.viewport === 'mobile') { await t.page.setViewportSize({ width: w, height: h }); await t.waitFrames(3); }
        await t.game('act', 'teleport', 96, 50, 'left'); // the parking lot's west edge, stepping onto the plaza
        const v = await georgeInView(t);
        t.expect(v.drawn && v.onCanvas, `${w}x${h}: George is drawn on screen from the parking edge (${JSON.stringify(v)})`);
        for (const [x, y, name] of [[100, 66, 'west gate'], [107, 59, 'north gate']]) {
          await t.game('act', 'teleport', x, y, 'left');
          t.log(`${w}x${h}: from the yard ${name} (${x},${y}) George drawn=${(await georgeInView(t)).drawn}`);
        }
        await t.game('act', 'teleport', 96, 50, 'left');
        await georgeInView(t);
        await t.shot(`w4-b05-george-${w}x${h}`);
      }
      if (t.viewport === 'mobile') { await t.page.setViewportSize({ width: 390, height: 844 }); await t.waitFrames(2); }
      await t.game('act', 'teleport', 107, 67, 'right');
      // Ruth's Day-1 line points west past the fingerpost to the tulips and George (WF-2 CONTRACT §5.1 #3).
      const rTalk = await t.game('act', 'talk', 'ruth');
      t.expect(rTalk.lines.some((l) => /west gate past the cedar fingerpost.*tulips.*George/.test(l)), `Ruth's Day-1 line sends the keeper west to George (${rTalk.lines.join(' | ')})`);
      await t.game('act', 'closeAll');
      const n = await pageChars(t);
      t.log(`outerHTML chars in game: ${n} (${665600 - n} left under 665,600)`);
    },
  },
];
