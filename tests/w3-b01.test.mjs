// Wave 3 Batch W3-B01 regression tests (WF-4 state-machine feel):
// - W4-P-N01: displacement-driven walk (no wall-push treadmill), stale auto-walk cleared by manual use/talk/modals,
//   touch pad reset on blur, continuous analog touch vectors, horizontal-preserving diagonal facing
// - W4-S2-04: dt-normalised camera damping + 0.35-tile look-ahead, inferred turn lean / cart bank, staff proximity look-at
// All checks step the paused game or read state; none waits on the wall clock.
import { garden } from './helpers.mjs';

const P = (t) => t.page.evaluate(() => { const p = window.__gwApp.gm.S.player; return { x: p.x, y: p.y, walk: p.walk, walkDist: p.walkDist || 0, moving: p.moving, face: p.face }; });

// Fixed spots in the (seed-independent) world, re-validated in-page before use:
// OPEN = centre of a 9x3 strip of one unblocked ground type; WALL = tile column blocked for rows y-2..y+2 with 2 free columns west.
const OPEN = { x: 102, y: 50 }, WALL = { x: 71, y: 40 };
async function openPatch(t) {
  const ok = await t.page.evaluate(([x, y]) => { const g = window.__game, g0 = g.act('ground', x, y); for (let dy = -1; dy <= 1; dy++) for (let dx = -4; dx <= 4; dx++) if (g.act('blocked', x + dx, y + dy) || g.act('ground', x + dx, y + dy) !== g0) return false; return true; }, [OPEN.x, OPEN.y]);
  return ok ? OPEN : null;
}
async function wallSpot(t) {
  const ok = await t.page.evaluate(([x, y]) => { const g = window.__game; for (let dy = -2; dy <= 2; dy++) if (!g.act('blocked', x, y + dy) || g.act('blocked', x - 1, y + dy) || g.act('blocked', x - 2, y + dy)) return false; return true; }, [WALL.x, WALL.y]);
  return ok ? WALL : null;
}

export const tests = [
  {
    name: 'W4-P-N01: wall push idles (0 walk advance), manual use/talk/modal clear stale auto-walk, diagonal facing keeps horizontal/prior',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, tx: 85, ty: 50, time: 620 });
      // 1) Wall push: walking into a straight wall stops the walk cycle once the keeper is pressed against it.
      const w = await wallSpot(t);
      t.expect(!!w, 'found a straight wall to push against');
      await t.game('act', 'teleport', w.x - 2, w.y, 'right');
      await t.page.keyboard.down('ArrowRight');
      await t.game('step', 60);                    // 60 ticks covers the <= 2 tiles to the wall at any speed
      const a = await P(t);
      await t.game('step', 40);                    // keep pushing for 40 more ticks
      const b = await P(t);
      await t.page.keyboard.up('ArrowRight');
      t.expect(a.walk > 0 && a.walkDist > 0.5, `walking toward the wall advanced the stride (walk ${a.walk.toFixed(1)}, ${a.walkDist.toFixed(2)} tiles)`);
      t.equal(+b.x.toFixed(4), +a.x.toFixed(4), 'keeper does not move while pushing the wall');
      t.equal(+b.walk.toFixed(4), +a.walk.toFixed(4), 'wall push adds 0 walk-cycle frames (no treadmill)');
      t.equal(+b.walkDist.toFixed(4), +a.walkDist.toFixed(4), 'wall push adds 0 walk distance (0 footsteps)');
      t.equal(b.moving, false, 'player.moving is false while pushing a wall');
      t.equal(b.face, 'right', 'keeper still faces the wall');

      // 2) Walk stride is proportional to distance: 20 ticks on open ground = dist / SPEED walk units.
      const o = await openPatch(t);
      t.expect(!!o, 'found an open patch');
      await t.game('act', 'teleport', o.x, o.y, 'down');
      const c0 = await P(t);
      await t.page.keyboard.down('ArrowLeft'); await t.game('step', 20); await t.page.keyboard.up('ArrowLeft');
      const c1 = await P(t);
      const moved = Math.hypot(c1.x - c0.x, c1.y - c0.y);
      t.expect(Math.abs((c1.walkDist - c0.walkDist) - moved) < 1e-6, `walkDist accumulates the real displacement (${moved.toFixed(3)} tiles)`);
      t.expect(Math.abs((c1.walk - c0.walk) - moved / (4.5 / 60)) < 1e-4, 'walk frames advance by distance / base speed');

      // 3) Equal-magnitude diagonals keep a matching prior facing, else face horizontally (never forced up/down).
      const diag = async (face, k1, k2) => {
        await t.game('act', 'teleport', o.x, o.y, face);
        await t.page.keyboard.down(k1); await t.page.keyboard.down(k2);
        await t.game('step', 8);
        await t.page.keyboard.up(k1); await t.page.keyboard.up(k2);
        return (await P(t)).face;
      };
      t.equal(await diag('left', 'ArrowLeft', 'ArrowUp'), 'left', 'up-left keeps prior left facing');
      t.equal(await diag('up', 'ArrowLeft', 'ArrowUp'), 'up', 'up-left keeps prior up facing');
      t.equal(await diag('down', 'ArrowRight', 'ArrowUp'), 'right', 'up-right from down faces right (horizontal), not up');
      t.equal(await diag('left', 'ArrowRight', 'ArrowDown'), 'right', 'down-right from left faces right (horizontal), not down');

      // 4) A stale auto-walk is cleared by a manual use (Space), a manual talk (E) and by opening a modal.
      const far = [{ x: o.x + 1, y: o.y }, { x: o.x + 2, y: o.y }, { x: o.x + 3, y: o.y }];
      for (const [key, label] of [['Space', 'manual use (Space)'], ['KeyE', 'manual talk (E)'], ['KeyI', 'opening the Pack']]) {
        await t.game('act', 'teleport', o.x, o.y, 'down');
        await t.game('setState', { autoPath: far, autoAct: { x: o.x + 4, y: o.y } });
        t.equal((await t.state()).autoPath, 3, `auto-walk primed before ${label}`);
        await t.page.keyboard.press(key);
        const s = await t.game('step', 2);
        t.equal(s.autoPath, 0, `${label} clears S.autoPath`);
        t.equal(s.autoAct, null, `${label} clears S.autoAct`);
        await t.game('act', 'closeAll');
      }
    },
  },
  {
    name: 'W4-P-N01: continuous analog touch pad (0.18 deadzone, 0.90 saturation, 0.45-1.0 speed) and pad reset on blur',
    viewports: ['mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, tx: 85, ty: 50, time: 620 });
      const v = await t.page.evaluate(() => {
        const f = window.__gwApp.padVector;
        const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
        return { dead: f(5, 0, 50), mid: f(30, 0, 50), sat: f(100 * c, 100 * s, 50), ang: f(40 * c, 40 * s, 50) };
      });
      t.equal([v.dead.x, v.dead.y], [0, 0], 'inside the 0.18 deadzone the pad is idle');
      t.expect(Math.abs(v.mid.x - (0.45 + 0.55 * (0.6 - 0.18) / 0.72)) < 1e-9 && v.mid.y === 0, `60% push gives a continuous ${v.mid.x.toFixed(3)} speed`);
      t.expect(Math.abs(Math.hypot(v.sat.x, v.sat.y) - 1) < 1e-9, 'beyond 0.90 the pad saturates at full speed');
      t.expect(Math.abs(Math.atan2(v.ang.y, v.ang.x) - Math.PI / 6) < 1e-9, '30 degree push keeps its 30 degree angle (no 8-way octant snap)');

      // Real pointer events on the on-screen pad.
      const ev = await t.page.evaluate(() => {
        const pad = document.getElementById('pad'), knob = pad.querySelector('.knob'), r = pad.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
        const fire = (type, dx, dy) => pad.dispatchEvent(new PointerEvent(type, { pointerId: 41, clientX: cx + dx, clientY: cy + dy, bubbles: true, cancelable: true }));
        fire('pointerdown', R * 0.7 * Math.cos(0.5), R * 0.7 * Math.sin(0.5));
        const held = { x: window.__gwApp.pad.x, y: window.__gwApp.pad.y, knob: knob.style.transform };
        window.dispatchEvent(new Event('blur'));
        const blurred = { x: window.__gwApp.pad.x, y: window.__gwApp.pad.y, knob: knob.style.transform };
        fire('pointermove', R * 0.7, 0);   // stale pointer after blur must be ignored
        const after = { x: window.__gwApp.pad.x, y: window.__gwApp.pad.y };
        return { held, blurred, after };
      });
      t.expect(Math.abs(Math.atan2(ev.held.y, ev.held.x) - 0.5) < 1e-6 && ev.held.knob !== '', `pad press at 0.5 rad drives an analog vector (${ev.held.x.toFixed(3)}, ${ev.held.y.toFixed(3)})`);
      t.equal([ev.blurred.x, ev.blurred.y, ev.blurred.knob], [0, 0, ''], 'blur clears app.pad and re-centres the knob');
      t.equal([ev.after.x, ev.after.y], [0, 0], 'blur forgets the pad pointer id (stale moves ignored)');

      // Analog magnitude scales walking speed: half push walks about half as far as a full push.
      const walkWith = async (k) => {
        const o = await openPatch(t);
        await t.game('act', 'teleport', o.x, o.y, 'down');
        const x0 = (await t.page.evaluate(() => window.__gwApp.gm.S.player.x));
        await t.page.evaluate((k) => { window.__gwApp.pad.x = -k; window.__gwApp.pad.y = 0; }, k);
        await t.game('step', 20);
        await t.page.evaluate(() => { window.__gwApp.pad.x = 0; window.__gwApp.pad.y = 0; });
        return x0 - (await t.page.evaluate(() => window.__gwApp.gm.S.player.x));
      };
      const full = await walkWith(1), half = await walkWith(0.5);
      t.expect(full > 0.5 && Math.abs(half / full - 0.5) < 0.02, `half analog push walks ${(half / full).toFixed(3)}x as far as a full push`);
    },
  },
  {
    name: 'W4-S2-04: dt-normalised camera damping + 0.35-tile look-ahead (0 in reduced motion) and inferred +/-2.5 deg walk lean / +/-4 deg cart bank',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, tx: OPEN.x, ty: OPEN.y, time: 620 });
      const cam = await t.page.evaluate(() => {
        const sc = window.__gwScene, R = sc.R, gm = window.__gwApp.gm, p = gm.S.player, keep = R.reduced;
        R.reduced = false; p.moving = false; sc.snapCamera(gm);
        const tx = R.cam.x;
        // One 50 ms frame closes 1 - e^-0.5 = 39% of a 2-tile gap (old fixed lerp: 25% per frame at any frame rate).
        R.cam.x = tx - 2; R.camT = performance.now() - 50; sc.camera(gm);
        const frac = (R.cam.x - (tx - 2)) / 2;
        // Two 120 Hz frames damp exactly like one 60 Hz frame: frame-rate independent.
        const k1 = sc.camK(1 / 60), k2 = sc.camK(1 / 120);
        const indep = Math.abs((1 - k2) * (1 - k2) - (1 - k1));
        // Look-ahead: moving east builds a forward offset toward +0.35 tiles; idle has none.
        sc.snapCamera(gm); const idleLA = { ...R.camLA };
        p.moving = true; R.camPX = p.x - 0.1; R.camPY = p.y; R.camT = performance.now() - 200; sc.camera(gm);
        const la = { ...R.camLA };
        R.reduced = true; R.camPX = p.x - 0.1; R.camPY = p.y; sc.camera(gm);
        const red = { ...R.camLA };
        R.reduced = keep; p.moving = false; sc.snapCamera(gm);
        return { frac, indep, idleLA, la, red };
      });
      t.expect(cam.frac > 0.37 && cam.frac < 0.45, `50 ms camera frame closes ${(cam.frac * 100).toFixed(1)}% of the gap (exp(-10 dt) damping)`);
      t.expect(cam.indep < 1e-12, 'two 120 Hz frames damp exactly like one 60 Hz frame');
      t.equal([cam.idleLA.x, cam.idleLA.y], [0, 0], 'standing still: no camera look-ahead');
      t.expect(cam.la.x > 0.1 && cam.la.x <= 0.35 && Math.abs(cam.la.y) < 1e-9, `walking east leads the camera ${cam.la.x.toFixed(3)} tiles ahead (<= 0.35)`);
      t.equal([cam.red.x, cam.red.y], [0, 0], 'reduced motion: 0 look-ahead');

      const lean = await t.page.evaluate(() => {
        const sc = window.__gwScene, R = sc.R, a = R.anim, keep = { ...a }, kr = R.reduced;
        const run = (onCart, reduced) => {
          R.reduced = reduced; Object.assign(a, { lean: 0, turn: 0, h: null, px: null, py: null, lt: 0 });
          const pl = { x: 50.5, y: 50.9, moving: true }; let now = 1000, peak = 0;
          for (let i = 0; i < 10; i++) { pl.x += 0.075; now += 1000 / 60; sc.playerLean(pl, now, onCart); }   // east
          for (let i = 0; i < 12; i++) { pl.y -= 0.075; now += 1000 / 60; const l = sc.playerLean(pl, now, onCart); if (Math.abs(l) > Math.abs(peak)) peak = l; } // turn north
          for (let i = 0; i < 120; i++) { now += 1000 / 60; sc.playerLean(pl, now, onCart); }               // stand still 2 s
          return { peak: peak * 180 / Math.PI, settled: a.lean };
        };
        const walk = run(false, false), cart = run(true, false), red = run(false, true);
        Object.assign(a, keep); R.reduced = kr;
        return { walk, cart, red };
      });
      t.expect(lean.walk.peak < -1 && lean.walk.peak >= -2.5 - 1e-9, `east-to-north turn leans the keeper ${lean.walk.peak.toFixed(2)} deg (<= 2.5)`);
      t.expect(lean.cart.peak < -2.5 && lean.cart.peak >= -4 - 1e-9, `the cart banks ${lean.cart.peak.toFixed(2)} deg on the same turn (<= 4)`);
      t.equal(lean.walk.settled, 0, 'lean settles back to upright when standing still');
      t.equal(lean.red.peak, 0, 'reduced motion: 0 lean');
    },
  },
  {
    name: 'W4-S2-04: idle staff glance at the keeper within 3.2 tiles after 250 ms, and look back 600 ms after the keeper leaves 4 tiles',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, tx: OPEN.x - 1, ty: OPEN.y, time: 620 });
      await t.game('step', 1);
      // Park one on-shift staff member 2 tiles east of the keeper (idle, arrived at its current place).
      const id = await t.page.evaluate(([x, y]) => {
        const S = window.__gwApp.gm.S;
        for (const [id, n] of Object.entries(S.npcs)) { if (n.hidden) continue; Object.assign(n, { x: x + 0.5, y: y + 0.9, path: null, placeArrived: n.place, moving: false, face: 'down' }); return id; }
        return null;
      }, [OPEN.x + 1, OPEN.y]);
      t.expect(!!id, 'an on-shift staff member is available');
      const npc = () => t.page.evaluate((id) => { const n = window.__gwApp.gm.S.npcs[id]; return { face: n.face, path: !!n.path, hidden: n.hidden }; }, id);
      await t.game('step', 8);                         // 8 ticks = 133 ms < 250 ms
      t.equal((await npc()).face, 'down', 'no glance before the 250 ms hysteresis');
      await t.game('step', 12);                        // 20 ticks = 333 ms
      const n = await npc();
      t.equal(n.face, 'left', `${id} turns toward the keeper standing 2 tiles west`);
      t.equal([n.path, n.hidden], [false, false], 'staff member stayed idle at its spot');
      await t.game('act', 'teleport', OPEN.x - 4, OPEN.y, 'left');   // 5 tiles away (> 4)
      await t.game('step', 20);                        // 333 ms < 600 ms
      t.equal((await npc()).face, 'left', 'still glancing 333 ms after the keeper left');
      await t.game('step', 30);                        // 833 ms
      t.equal((await npc()).face, 'down', 'looks back to its rest facing 600 ms after the keeper left 4 tiles');
    },
  },
];
