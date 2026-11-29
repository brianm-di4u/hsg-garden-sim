// Wave 3 Batch W3-B02 regression tests (WF-4 state-machine feel, W4-S2-03 tactile juice):
// - r.pop is wired: litter grabs and feeder fills pop at the target, supply/storage pickups pop over the keeper,
//   and an order payout fires a 450 ms gold '+$pay' celebration (flash ring only under reduced motion)
// - pops use an eased parabolic rise and an elastic 0.6 -> 1.12 -> 1.0 scale-in (static under reduced motion)
// - render-only hit-pause (0 light, 25 prune/reel, 30 saw, 42 final cleave) that never blocks walk-cancel or the sim,
//   0.08u keeper lunge, 2 px / 140 ms target recoil, and the <= 15 energy tired droop + sweat cue
// Timing checks call the render FSM with synthetic timestamps; nothing waits on the wall clock.
import { garden, standBy, yd } from './helpers.mjs';

const OPEN = { x: 102, y: 50 };
const pops = (t) => t.page.evaluate(() => window.__gwScene.R.pops.map((p) => ({ item: p.item, n: p.n, L: p.L, x: p.x, y: p.y })));

export const tests = [
  {
    name: 'W4-S2-03: r.pop wired for litter, feeders, supplies and storage; order payout fires a gold +$pay celebration',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, tx: OPEN.x, ty: OPEN.y, time: 620 });
      // 1) Litter grab pops a parabolic item icon at the target tile, and completing the order celebrates over the keeper.
      await t.game('setState', {
        weeds: {}, leaves: {}, grass: {}, litter: { [`${OPEN.x + 1},${OPEN.y}`]: 'can' },
        orders: [{ id: 'litter', type: 'litter', zone: null, n: 1, prog: 0, done: false, pay: 9, title: 'Pick up litter · test', unit: 'pieces' }],
      });
      await t.game('act', 'teleport', OPEN.x, OPEN.y, 'right');
      await t.game('act', 'selectItem', 'grabber');
      const grab = await t.page.evaluate(([x, y]) => {
        const R = window.__gwScene.R; R.pops.length = 0; R.particles.length = 0; R.reduced = false;
        window.__game.act('useAt', x, y);
        const pl = window.__gwApp.gm.S.player;
        return {
          pops: R.pops.map((p) => ({ item: p.item, n: p.n, L: p.L, x: p.x, y: p.y })),
          ring: R.particles.filter((p) => p.ring && p.col === '#f4c542').length,
          sparks: R.particles.filter((p) => !p.ring && (p.col === '#f4c542' || p.col === '#ffe6a0')).length,
          px: pl.x, py: pl.y, done: window.__gwApp.gm.S.orders[0].done,
        };
      }, [OPEN.x + 1, OPEN.y]);
      const lit = grab.pops.find((p) => p.item === 'litter');
      t.expect(!!lit && lit.x === OPEN.x + 1.5 && lit.y === OPEN.y + 0.2 && lit.L === 50, `litter grab pops at the target tile (${JSON.stringify(lit)})`);
      t.expect(grab.done, 'the 1-piece litter order completed');
      const cash = grab.pops.find((p) => p.item === '$');
      t.expect(!!cash && cash.n === 9 && cash.L === 27, `order payout pops +$9 for 27 frames (450 ms) (${JSON.stringify(cash)})`);
      t.expect(!!cash && Math.abs(cash.x - grab.px) < 1e-9 && Math.abs(cash.y - grab.py) < 1e-9, 'payout pop is anchored over the keeper');
      t.equal(grab.ring, 1, 'payout draws one gold flash ring');
      t.expect(grab.sparks >= 6, `payout bursts gold sparkles (${grab.sparks})`);
      await t.game('act', 'render');
      await t.shot('w3-b02-payout-pop');

      // Reduced motion: the ring stays (crisp flash), the flying sparkles go, and the pop holds a static height and scale.
      const red = await t.page.evaluate(([x, y]) => {
        const sc = window.__gwScene, R = sc.R, S = window.__gwApp.gm.S;
        S.litter[`${x},${y}`] = 'can'; S.orders = [{ id: 'litter', type: 'litter', zone: null, n: 1, prog: 0, done: false, pay: 7, title: 'Pick up litter · test', unit: 'pieces' }];
        R.pops.length = 0; R.particles.length = 0; R.reduced = true;
        window.__game.act('useAt', x, y);
        const out = {
          ring: R.particles.filter((p) => p.ring && p.col === '#f4c542').length,
          moving: R.particles.filter((p) => !p.ring).length,
          k: [0, 0.1, 0.5, 0.9].map((q) => sc.popK(q, true)),
        };
        R.reduced = false;
        return out;
      }, [OPEN.x + 1, OPEN.y]);
      t.equal(red.ring, 1, 'reduced motion keeps the gold flash ring');
      t.equal(red.moving, 0, 'reduced motion spawns no flying sparkles');
      t.expect(red.k.every(([k, h]) => k === 1 && h === 0.5), `reduced-motion pops hold scale 1 at a static 0.5u (${JSON.stringify(red.k)})`);

      // 2) Pop curve: elastic 0.6 -> 1.12 -> 1.0 scale-in and an eased (non-linear) parabolic rise.
      const k = await t.page.evaluate(() => [0, 0.1, 0.2, 0.3, 0.4, 0.7, 1].map((q) => window.__gwScene.popK(q, false)));
      t.expect(Math.abs(k[0][0] - 0.6) < 1e-9 && Math.abs(k[2][0] - 1.12) < 1e-9 && Math.abs(k[4][0] - 1) < 1e-9 && k[5][0] === 1, `scale 0.6 -> 1.12 -> 1.0 (${k.map((x) => x[0].toFixed(2))})`);
      const rise = k.map((x) => x[1]);
      t.expect(Math.abs(rise[0] - 0.35) < 1e-9 && Math.abs(rise[6] - 1.2) < 1e-9, `rise runs 0.35u -> 1.2u (${rise.map((x) => x.toFixed(3))})`);
      t.expect(rise[1] - rise[0] > rise[6] - rise[5], 'rise decelerates (eased parabola, not linear)');

      // 3) Feeder fill pops bird seed at the feeder.
      await garden(t, { seed: 7, day: 10, at: 'hixson', time: 600 });
      await t.game('act', 'fill', [['seed', 3]]);
      const f0 = await t.page.evaluate(() => { const f = window.__gwApp.gm.feeders[0]; return { x: f.x, y: f.y }; });
      await standBy(t, f0.x, f0.y);
      await t.page.evaluate(() => { window.__gwScene.R.pops.length = 0; });
      await t.game('act', 'interact');
      const fp = (await pops(t)).find((p) => p.item === 'seed');
      t.expect(!!fp && fp.x === f0.x + 0.5 && fp.y === f0.y + 0.2, `feeder fill pops seed at the feeder (${JSON.stringify(fp)})`);

      // 4) Supply pickup pops the item over the keeper.
      await t.page.evaluate(() => { window.__gwScene.R.pops.length = 0; });
      const took = await t.game('act', 'supply', 'seed', 1);
      const sp = await t.page.evaluate(() => { const p = window.__gwApp.gm.S.player; return { pops: window.__gwScene.R.pops.map((q) => ({ item: q.item, n: q.n, x: q.x, y: q.y })), px: p.x, py: p.y }; });
      const spp = sp.pops.find((p) => p.item === 'seed');
      t.expect(took === true && !!spp && spp.n === 1 && Math.abs(spp.x - sp.px) < 1e-9 && Math.abs(spp.y - sp.py) < 1e-9, `supply pickup pops over the keeper (${JSON.stringify(sp)})`);

      // 5) Storage pickup (Holiday Lights install window) pops a display piece over the keeper.
      await garden(t, { seed: 7, day: yd('fa', 10), at: 'gate', time: 600 });
      await t.page.evaluate(() => { window.__gwScene.R.pops.length = 0; });
      const n = await t.game('act', 'storageTake');
      const sto = await pops(t);
      t.expect(n > 0, `storage hands out display pieces (${n})`);
      t.expect(sto.some((p) => /^(hl|fd):/.test(p.item) && p.n === n), `storage pickup pops a display piece (${JSON.stringify(sto)})`);
    },
  },
  {
    name: 'W4-S2-03: render-only hit-pause, 0.08u lunge and 2 px / 140 ms target recoil; walk-cancel and the sim stay live',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, tx: OPEN.x, ty: OPEN.y, time: 620 });
      const fsm = await t.page.evaluate(() => {
        const sc = window.__gwScene, R = sc.R, keep = { ...R.anim }, kr = R.reduced, out = {};
        const idle = { moving: false, walk: 0, face: 'right' }, walk = { moving: true, walk: 14, face: 'right' }, up = { moving: false, walk: 0, face: 'up' };
        const tgt = { x: 5, y: 6 };
        const at = (id, r, pl, s) => { sc.animAction('act', id, 1000, r, tgt); const o = sc.animStep(pl, 1000 + s, false); return { phase: R.anim.phase, ov: R.anim.ov, hp: R.anim.hp, ...o }; };
        R.reduced = false;
        out.hp = ['grabber', 'rake', 'can', 'pruners', 'reel', 'saw'].map((id) => (sc.animAction('act', id, 1000, { done: true }, tgt), R.anim.hp));
        out.cleave = (sc.animAction('act', 'saw', 1000, { done: true, cleave: true }, tgt), R.anim.hp);
        out.tk = R.anim.tk;
        // Saw: impact ends at 125 ms, then 30 ms of held contact.
        out.pre = at('saw', { done: true }, idle, 124.5);
        out.held = at('saw', { done: true }, idle, 140);
        out.after = at('saw', { done: true }, idle, 160);
        out.heldWalk = at('saw', { done: true }, walk, 140);
        out.end = at('saw', { done: true }, idle, 280);
        out.endLate = at('saw', { done: true }, idle, 300);
        out.lunge = at('saw', { done: true }, idle, 60);
        out.lungeUp = at('saw', { done: true }, up, 60);
        out.lungeHeld = at('saw', { done: true }, idle, 140);
        // Recoil: 2 px spring on the target over 140 ms, facing-aligned.
        sc.animAction('act', 'saw', 1000, { done: true }, tgt);
        const rs = []; for (let s = 0; s <= 160; s += 4) rs.push(sc.recoil(1000 + s, 'right'));
        out.recoilMax = Math.max(...rs.map((r) => Math.abs(r[0])));
        out.recoilY = Math.max(...rs.map((r) => Math.abs(r[1])));
        out.recoilEnd = sc.recoil(1000 + 140, 'right');
        out.recoilUp = sc.recoil(1000 + 28, 'up');
        sc.animAction('interact', null, 1000);
        out.recoilNod = sc.recoil(1000 + 28, 'right');
        out.dpr = R.dpr;
        R.reduced = true;
        out.redHp = (sc.animAction('act', 'saw', 1000, { done: true, cleave: true }, tgt), R.anim.hp);
        out.redLunge = at('saw', { done: true }, idle, 60);
        out.redRecoil = (sc.animAction('act', 'saw', 1000, { done: true }, tgt), sc.recoil(1000 + 28, 'right'));
        Object.assign(R.anim, keep); R.reduced = kr;
        return out;
      });
      t.equal(fsm.hp, [0, 0, 0, 25, 25, 30], 'hit-pause: 0 ms light/sweep/pour, 25 ms pruners and reel, 30 ms saw');
      t.equal(fsm.cleave, 42, 'hit-pause: 42 ms on the final limb/privet cleave');
      t.equal(fsm.tk, '5,6', 'recoil target is the action tile');
      t.equal(fsm.pre.phase, 'act_impact', 'saw at 124.5 ms is still in contact');
      t.expect(fsm.held.phase === 'act_impact' && Math.abs(fsm.held.swing - fsm.pre.swing) < 0.5, `saw at 140 ms holds the contact pose (swing ${fsm.pre.swing.toFixed(1)} -> ${fsm.held.swing.toFixed(1)})`);
      t.equal(fsm.after.phase, 'act_recover', 'saw at 160 ms (after 30 ms pause) is recovering');
      t.equal(fsm.heldWalk.ov, null, 'walking during the hit-pause still cancels at once (input never blocked)');
      t.equal(fsm.end.ov, 'act', 'the overlay runs its full recovery after the pause (260 + 30 ms)');
      t.equal(fsm.endLate.ov, null, 'and ends by 300 ms');
      t.expect(fsm.lunge.lx > 0.03 && fsm.lunge.lx <= 0.08 && fsm.lunge.ly === 0 && fsm.lunge.ox === 0, `keeper (body and tool) lunges toward the facing (+x ${fsm.lunge.lx.toFixed(3)}u, <= 0.08u)`);
      t.expect(fsm.lungeUp.ly < -0.03 && fsm.lungeUp.lx === 0, `lunge follows the facing (up: ${fsm.lungeUp.ly.toFixed(3)}u)`);
      t.expect(Math.abs(fsm.lungeHeld.lx - 0.08) < 0.002, `lunge holds its 0.08u peak through the hit-pause (${fsm.lungeHeld.lx.toFixed(4)})`);
      t.expect(fsm.recoilMax > 1.6 * fsm.dpr && fsm.recoilMax <= 2.0 * fsm.dpr + 1e-9 && fsm.recoilY === 0, `target recoil peaks at ~2 css px along the facing (${(fsm.recoilMax / fsm.dpr).toFixed(2)} px)`);
      t.equal(fsm.recoilEnd, [0, 0], 'recoil settles by 140 ms');
      t.expect(fsm.recoilUp[0] === 0 && fsm.recoilUp[1] < 0, 'recoil pushes away from the keeper (facing up -> target moves up)');
      t.equal(fsm.recoilNod, [0, 0], 'no recoil on talk/interact');
      t.equal(fsm.redHp, 0, 'reduced motion: no hit-pause');
      t.equal([fsm.redLunge.lx, fsm.redLunge.ly], [0, 0], 'reduced motion: no lunge');
      t.equal(fsm.redRecoil, [0, 0], 'reduced motion: no recoil');

      // The sim is never paused by the hit-pause: a saw hit on a storm limb mutates state on the action frame and
      // the next fixed ticks run at once.
      const limb = `${OPEN.x + 1},${OPEN.y}`;
      await t.game('setState', { objs: { [limb]: { t: 'limb', hp: 1 } } });
      await t.game('act', 'teleport', OPEN.x, OPEN.y, 'right');
      await t.game('act', 'selectItem', 'saw');
      const chop = await t.page.evaluate(([x, y]) => {
        const gm = window.__gwApp.gm, R = window.__gwScene.R, kr = R.reduced, before = gm.S.time;
        R.reduced = false;
        window.__game.act('useAt', x, y);
        const a = R.anim, out = { gone: !gm.S.objs[`${x},${y}`], hp: a.hp, tk: a.tk, before };
        R.reduced = kr;
        return out;
      }, [OPEN.x + 1, OPEN.y]);
      t.expect(chop.gone, 'final saw hit clears the limb on the action frame');
      t.equal(chop.hp, 42, 'final limb cleave uses the 42 ms hit-pause');
      t.equal(chop.tk, `${OPEN.x + 1},${OPEN.y}`, 'recoil target set from the real action');
      await t.game('step', 60);
      const after = await t.page.evaluate(() => window.__gwApp.gm.S.time);
      t.expect(after > chop.before, `sim ticks keep running right after the hit (time ${chop.before} -> ${after})`);
    },
  },
  {
    name: 'W4-S2-03: tired droop + sweat cue at energy <= 15 (static drop under reduced motion)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, tx: OPEN.x, ty: OPEN.y, time: 620 });
      await t.game('act', 'teleport', OPEN.x, OPEN.y, 'right');
      const cue = await t.page.evaluate(() => {
        const R = window.__gwScene.R, S = window.__gwApp.gm.S, out = {};
        for (const e of [16, 15, 4]) { S.energy = e; window.__game.act('render'); out[e] = R.tired; }
        return out;
      });
      t.equal([cue[16], cue[15], cue[4]], [false, true, true], 'tired cue switches on at energy <= 15');
      await t.waitForStable();
      if (t.viewport === 'desktop') await t.shot('w3-b02-tired-keeper');
      const red = await t.page.evaluate(() => {
        const R = window.__gwScene.R, S = window.__gwApp.gm.S, kr = R.reduced; R.reduced = true; S.energy = 10;
        let ok = true; try { window.__game.act('render'); } catch (e) { ok = false; }
        const v = R.tired; R.reduced = kr; S.energy = 80; window.__game.act('render');
        return { ok, v, after: R.tired };
      });
      t.expect(red.ok && red.v === true, 'reduced motion still shows the (static) sweat cue');
      t.equal(red.after, false, 'cue clears when energy is restored');
    },
  },
];
