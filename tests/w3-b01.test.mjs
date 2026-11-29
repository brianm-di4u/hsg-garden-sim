// Wave 3 Batch W3-B01 regression tests (WF-4 state-machine feel):
// - W4-P-N01: displacement-driven walk (no wall-push treadmill), stale auto-walk cleared by manual use/talk/modals,
//   touch pad reset on blur, continuous analog touch vectors, horizontal-preserving diagonal facing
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
];
