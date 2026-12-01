// Wave 4 Batch W4-B22 regression tests (WF-4 animation_craft, W4-S1-04):
// Embodied kinetic fixture motion profiles in src/js/render/scene.js (and 'bells' hook in src/js/main.js):
// (1) Utility Cart: 0.18s ease-in acceleration tilt (-2.5 deg), 0.14s brake dip (+2.5 deg), 8 Hz suspension bounce
//     (+-0.015u), and 140ms mount/dismount squash [1.06, 0.94];
// (2) Sugg G-Scale Train: 0.6s ease-in departure, +-0.01u rhythmic chug pulse along G.RAIL, 0.35s eased brake on leaf
//     blockage, and 0.4s rising steam puffs (world-up across all 4 rail headings);
// (3) Wedding Parties: staggered breathing phases (2.8-3.6s), 180ms celebration clap/sway wired to live 'bells' events,
//     and eased petal flutter arcs;
// All honoring R.reduced (zero motion) and keeping transient animation state strictly in scene.js (never in gm.S).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { garden, yd } from './helpers.mjs';
import { PAGE_GUARD, GUARD_TEXT, pageSize, pageChars } from './page-guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAYLOAD_CAP = 3984588;

function dirBytes(p) {
  if (!fs.existsSync(p)) return 0;
  let total = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const fp = path.join(p, e.name);
    total += e.isDirectory() ? dirBytes(fp) : fs.statSync(fp).size;
  }
  return total;
}

export const tests = [
  {
    name: 'W4-S1-04 (1): Utility Cart — 0.18s ease-in accel tilt (-2.5 deg), 0.14s brake dip (+2.5 deg), 8 Hz bounce (+-0.015u), 140ms mount/dismount squash [1.06, 0.94], reduced-motion safe',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('sp', 8), tx: 76, ty: 49, time: 720 });
      await t.waitForStable();

      const res = await t.page.evaluate(() => {
        const sc = window.__gwScene, gm = window.__gwApp.gm, R = sc.R;
        const keepRed = R.reduced;
        try {
          const st = {};
          const pl = { x: 76.5, y: 49.6, face: 'right', moving: false };
          // Seed initial off-cart state
          sc.cartPose(pl, false, 1000, false, st);

          // 1) Mount squash [1.06, 0.94] over 140ms
          const m0 = sc.cartPose(pl, true, 1100, false, st);
          const mMid = sc.cartPose(pl, true, 1170, false, st);
          const mEnd = sc.cartPose(pl, true, 1245, false, st);
          const mRed = sc.cartPose(pl, true, 1100, true, { on: true, mv: false, m: 1100, a: -1e9, b: -1e9, px: pl.x, py: pl.y });

          // 2) 0.18s ease-in acceleration tilt (-2.5 deg)
          pl.moving = true;
          sc.cartPose(pl, true, 2000, false, st); // trigger accel at t=2000
          const aQ = sc.cartPose(pl, true, 2045, false, st);   // q=0.25 (45ms)
          const aH = sc.cartPose(pl, true, 2090, false, st);   // q=0.50 (90ms)
          const aPeak = sc.cartPose(pl, true, 2127, false, st); // q=0.707 (~127ms, -2.5 deg peak)
          const aEnd = sc.cartPose(pl, true, 2185, false, st);  // > 180ms settled
          const aRed = sc.cartPose(pl, true, 2127, true, { ...st });
          // Facing left mirrors signed tilt
          const aLeft = sc.cartPose({ ...pl, face: 'left' }, true, 2127, false, { ...st });

          // 3) 8 Hz suspension bounce (+-0.015u; period = 125ms -> peak at 31.25ms, trough at 93.75ms)
          const bPeak = sc.cartPose(pl, true, 3031.25, false, st);
          const bTrough = sc.cartPose(pl, true, 3093.75, false, st);
          const bRed = sc.cartPose(pl, true, 3031.25, true, { ...st });

          // 4) 0.14s brake dip (+2.5 deg)
          pl.moving = false;
          sc.cartPose(pl, true, 4000, false, st); // trigger brake at t=4000
          const brPeak = sc.cartPose(pl, true, 4041, false, st); // +2.5 deg peak
          const brMid = sc.cartPose(pl, true, 4070, false, st);
          const brEnd = sc.cartPose(pl, true, 4145, false, st);  // > 140ms settled
          const brRed = sc.cartPose(pl, true, 4041, true, { ...st });

          // 5) Dismount squash [1.06, 0.94] over 140ms
          const d0 = sc.cartPose(pl, false, 5000, false, st);
          const dMid = sc.cartPose(pl, false, 5070, false, st);
          const dEnd = sc.cartPose(pl, false, 5145, false, st);

          // 6) Live draw integration: walk from lawn (off cart) onto paved promenade (on cart) at Tier 2
          R.reduced = false;
          gm.S.tier = 2;
          gm.S.player.x = 76.5; gm.S.player.y = 49.6; gm.S.player.face = 'right'; gm.S.player.moving = false;
          sc.snapCamera(gm);
          window.__game.act('render'); // init stationary onCart
          const liveIdle = { ...R.cartLast };
          // Start moving on cart -> live draw applies accel tilt + bounce via canvas rotate
          gm.S.player.moving = true;
          const origRot = CanvasRenderingContext2D.prototype.rotate;
          const origScale = CanvasRenderingContext2D.prototype.scale;
          let rotCalls = 0, squashCalls = 0;
          CanvasRenderingContext2D.prototype.rotate = function (ang) {
            if (this.canvas === R.canvas && Math.abs(ang) > 0.001) rotCalls++;
            return origRot.call(this, ang);
          };
          CanvasRenderingContext2D.prototype.scale = function (sx, sy) {
            if (this.canvas === R.canvas && Math.abs(sx - 1.06) < 0.06 && sy < 0.995) squashCalls++;
            return origScale.call(this, sx, sy);
          };
          let liveMount = null;
          try {
            // (76,48) is unpaved lawn right above paved promenade (76,49) -> < 2 tiles step triggers real mount squash!
            gm.S.player.x = 76.5; gm.S.player.y = 48.4; gm.S.player.moving = false;
            sc.snapCamera(gm);
            window.__game.act('render'); // off cart on lawn
            const beforeOnCart = R.onCart;
            gm.S.player.x = 76.5; gm.S.player.y = 49.6; gm.S.player.moving = true;
            window.__game.act('render'); // mount onto paved promenade + start moving!
            liveMount = { ...R.cartLast, beforeOnCart, onCart: R.onCart };
          } finally {
            CanvasRenderingContext2D.prototype.rotate = origRot;
            CanvasRenderingContext2D.prototype.scale = origScale;
          }

          return {
            m0, mMid, mEnd, mRed,
            aQ, aH, aPeak, aEnd, aRed, aLeft,
            bPeak, bTrough, bRed,
            brPeak, brMid, brEnd, brRed,
            d0, dMid, dEnd,
            liveIdle, liveMount, rotCalls, squashCalls,
            notInSave: !('cart' in gm.S) && !('trA' in gm.S) && !('wbT' in gm.S),
          };
        } finally {
          R.reduced = keepRed;
        }
      });

      const deg = (r) => +(r * 180 / Math.PI).toFixed(3);
      // 1) Mount & dismount squash [1.06, 0.94] over 140ms
      t.expect(Math.abs(res.m0.sx - 1.06) < 1e-4 && Math.abs(res.m0.sy - 0.94) < 1e-4, `mount frame 0 squashes to [1.06, 0.94] (${res.m0.sx.toFixed(3)}, ${res.m0.sy.toFixed(3)})`);
      t.expect(res.mMid.sx > 1.03 && res.mMid.sx < 1.055 && res.mMid.sy < 0.97, `mount mid (70ms) eases cleanly (${res.mMid.sx.toFixed(3)}, ${res.mMid.sy.toFixed(3)})`);
      t.equal([res.mEnd.sx, res.mEnd.sy], [1, 1], 'mount squash settles to [1, 1] after 140ms');
      t.equal([res.mRed.sx, res.mRed.sy], [1, 1], 'mount squash is [1, 1] under R.reduced');
      t.expect(Math.abs(res.d0.sx - 1.06) < 1e-4 && Math.abs(res.d0.sy - 0.94) < 1e-4, `dismount frame 0 squashes to [1.06, 0.94] (${res.d0.sx.toFixed(3)}, ${res.d0.sy.toFixed(3)})`);
      t.expect(res.dMid.sx > 1.03 && res.dMid.sx < 1.055 && res.dEnd.sx === 1 && res.dEnd.sy === 1, 'dismount squash eases over 140ms to [1, 1]');

      // 2) 0.18s ease-in acceleration tilt (-2.5 deg)
      t.expect(deg(res.aQ.pitch) < -0.2 && Math.abs(res.aQ.pitch) < Math.abs(res.aH.pitch) * 0.45,
        `accel tilt eases in quadratically (45ms=${deg(res.aQ.pitch)} deg vs 90ms=${deg(res.aH.pitch)} deg)`);
      t.expect(Math.abs(deg(res.aPeak.pitch) - (-2.5)) < 0.08, `accel tilt peaks at -2.5 deg (${deg(res.aPeak.pitch)} deg)`);
      t.equal(res.aEnd.pitch, 0, 'accel tilt settles to 0 after 180ms');
      t.expect(Math.sign(res.aLeft.tilt) === -Math.sign(res.aPeak.tilt), 'facing left mirrors signed accel tilt');
      t.equal([res.aRed.tilt, res.aRed.pitch], [0, 0], 'accel tilt is 0 under R.reduced');

      // 3) 8 Hz suspension bounce (+-0.015u)
      t.expect(Math.abs(res.bPeak.bounce - 0.015) < 0.0005 && Math.abs(res.bTrough.bounce - (-0.015)) < 0.0005,
        `8 Hz bounce oscillates +-0.015u (peak=${res.bPeak.bounce.toFixed(4)}u, trough=${res.bTrough.bounce.toFixed(4)}u)`);
      t.equal(res.bRed.bounce, 0, 'suspension bounce is 0 under R.reduced');

      // 4) 0.14s brake dip (+2.5 deg)
      t.expect(Math.abs(deg(res.brPeak.pitch) - 2.5) < 0.08, `brake dip peaks at +2.5 deg (${deg(res.brPeak.pitch)} deg)`);
      t.expect(res.brMid.pitch > 0 && res.brEnd.pitch === 0, `brake dip eases out over 140ms (70ms=${deg(res.brMid.pitch)} deg, 145ms=${deg(res.brEnd.pitch)} deg)`);
      t.equal([res.brRed.tilt, res.brRed.pitch], [0, 0], 'brake dip is 0 under R.reduced');

      // 5) Live render & CD-WF4-02 separation
      t.equal([res.liveIdle.tilt, res.liveIdle.bounce, res.liveIdle.sx], [0, 0, 1], 'stationary cart after snapCamera renders upright without spurious spike');
      t.expect(res.liveMount && res.liveMount.onCart && res.liveMount.sx > 1.04 && res.squashCalls >= 1,
        `live mount onto paved path triggers squash transform (${JSON.stringify(res.liveMount)}, squashCalls=${res.squashCalls})`);
      t.equal(res.notInSave, true, 'transient cart/train/wedding animation state is never stored in gm.S (CD-WF4-02)');

      if (t.viewport === 'desktop') {
        await t.page.evaluate(() => {
          const gm = window.__gwApp.gm, sc = window.__gwScene;
          gm.S.tier = 3; gm.S.player.x = 76.5; gm.S.player.y = 49.6; gm.S.player.face = 'right'; gm.S.player.moving = true;
          sc.snapCamera(gm);
          window.__game.act('render');
        });
        await t.shot('w4-b22-utility-cart');
      }
    },
  },
  {
    name: 'W4-S1-04 (2): Sugg G-Scale Train — 0.6s ease-in departure, +-0.01u rhythmic chug along G.RAIL, 0.35s eased brake on leaves, 0.4s rising steam puffs, reduced-motion safe',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('sp', 10), at: 'trainYard', time: 720 });
      await t.waitForStable();

      const res = await t.page.evaluate(() => {
        const sc = window.__gwScene, gm = window.__gwApp.gm, R = sc.R;
        const keepRed = R.reduced;
        try {
          const st = {};
          // 1) Stopped (leaf-blocked) -> departure at t=1000 (0.6s ease-in)
          sc.trainPose({ pos: 10.0, speed: 0, blocked: true, leaves: 2, whistleT: 0 }, 900, false, st);
          const d0 = sc.trainPose({ pos: 10.0, speed: 0.01, blocked: false, leaves: 0, whistleT: 90 }, 1000, false, st);
          const d150 = sc.trainPose({ pos: 10.3, speed: 0.025, blocked: false, leaves: 0, whistleT: 81 }, 1150, false, st);
          const d300 = sc.trainPose({ pos: 10.6, speed: 0.032, blocked: false, leaves: 0, whistleT: 72 }, 1300, false, st);
          const d600 = sc.trainPose({ pos: 11.2, speed: 0.032, blocked: false, leaves: 0, whistleT: 54 }, 1610, false, st);

          // 2) +-0.01u rhythmic chug pulse along G.RAIL during cruise (4 Hz -> peak at 62.5ms, trough at 187.5ms)
          const cPeak = sc.trainPose({ pos: 12.0, speed: 0.032, blocked: false, leaves: 0, whistleT: 0 }, 2062.5, false, st);
          const cTrough = sc.trainPose({ pos: 12.0, speed: 0.032, blocked: false, leaves: 0, whistleT: 0 }, 2187.5, false, st);
          const cRed = sc.trainPose({ pos: 12.0, speed: 0.032, blocked: false, leaves: 0, whistleT: 0 }, 2062.5, true, { ...st });

          // 3) 0.35s eased brake on leaf blockage (cubic ease-out)
          sc.trainPose({ pos: 13.0, speed: 0.01, blocked: true, leaves: 2, whistleT: 0 }, 3000, false, st);
          const br70 = sc.trainPose({ pos: 13.05, speed: 0, blocked: true, leaves: 2, whistleT: 0 }, 3070, false, st);
          const br175 = sc.trainPose({ pos: 13.05, speed: 0, blocked: true, leaves: 2, whistleT: 0 }, 3175, false, st);
          const brEnd = sc.trainPose({ pos: 13.05, speed: 0, blocked: true, leaves: 2, whistleT: 0 }, 3360, false, st);
          const brRed = sc.trainPose({ pos: 13.05, speed: 0, blocked: true, leaves: 2, whistleT: 0 }, 3070, true, { ...st });

          // 4) 0.4s rising steam puffs across all 4 rail headings (E, S, W, N): always rise in world -Y
          const headings = [
            { x: 80, y: 32.5, dx: 1, dy: 0 },
            { x: 83.5, y: 34.5, dx: 0, dy: 1 },
            { x: 80, y: 36.5, dx: -1, dy: 0 },
            { x: 77.5, y: 34.5, dx: 0, dy: -1 },
          ];
          const puffsUp = headings.map((pt) => {
            const pEarly = sc.trainSteamPuff(0, pt, 40, 0, false);
            const pLate = sc.trainSteamPuff(0, pt, 240, 0, false);
            const pWrap = sc.trainSteamPuff(0, pt, 440, 0, false); // exact 400ms period
            return {
              rose: pLate.y < pEarly.y - 0.1,
              periodMatch: Math.abs(pWrap.y - pEarly.y) < 1e-6 && Math.abs(pWrap.a - pEarly.a) < 1e-6,
              faded: pLate.a < pEarly.a,
            };
          });
          const puffRed = sc.trainSteamPuff(0, headings[0], 100, 30, true);

          // 5) Live render check: full motion draws >= 2 rising steam puffs & updates R.trainLast; reduced draws 0
          gm.S.leaves = {};
          gm.train.speed = 0.032; gm.train.blocked = false; gm.train.whistleT = 0;
          gm.S.player.x = 80.5; gm.S.player.y = 35.5;
          sc.snapCamera(gm);
          const countPuffs = (red) => {
            R.reduced = red;
            R.particles.length = 0;
            const oF = CanvasRenderingContext2D.prototype.fill;
            let n = 0;
            CanvasRenderingContext2D.prototype.fill = function (...a) {
              if (this.canvas === R.canvas && typeof this.fillStyle === 'string' && this.fillStyle.startsWith('rgba(246, 244, 236')) n++;
              return oF.apply(this, a);
            };
            try { for (let f = 0; f < 8; f++) window.__game.act('render'); } finally { CanvasRenderingContext2D.prototype.fill = oF; }
            return { n, amb: R.particles.filter((p) => p.t === 1).length, last: { ...R.trainLast } };
          };
          const liveFull = countPuffs(false);
          const liveRed = countPuffs(true);
          R.reduced = false;
          window.__game.act('render');
          return { d0, d150, d300, d600, cPeak, cTrough, cRed, br70, br175, brEnd, brRed, puffsUp, puffRed, liveFull, liveRed };
        } finally {
          R.reduced = keepRed;
        }
      });

      // 1) 0.6s ease-in departure
      t.equal(res.d0.dep, 0, 'departure starts at ease 0');
      t.expect(Math.abs(res.d150.dep - 0.0625) < 1e-4 && Math.abs(res.d300.dep - 0.25) < 1e-4,
        `0.6s departure follows easeInQuad (150ms=${res.d150.dep.toFixed(4)}, 300ms=${res.d300.dep.toFixed(4)})`);
      t.expect(res.d300.pos < 10.4 && res.d600.dep === 1, `eased departure lags behind tr.pos at 300ms (${res.d300.pos.toFixed(3)}) and completes at 600ms (dep=${res.d600.dep})`);

      // 2) +-0.01u rhythmic chug pulse along G.RAIL
      t.expect(Math.abs(res.cPeak.chug - 0.01) < 0.0005 && Math.abs(res.cTrough.chug - (-0.01)) < 0.0005,
        `train chug pulses +-0.01u along G.RAIL (peak=${res.cPeak.chug.toFixed(4)}, trough=${res.cTrough.chug.toFixed(4)})`);
      t.expect(Math.abs((res.cPeak.pos - 12.0) - 0.01) < 0.0005, 'chug offset applies directly to rail position pos');
      t.equal([res.cRed.chug, res.cRed.pos], [0, 12.0], 'train chug is 0 under R.reduced');

      // 3) 0.35s eased brake on leaf blockage
      t.expect(res.br70.pitch > 0.01 && res.br70.brk > 0.4, `leaf-block brake dips and eases at 70ms (pitch=${res.br70.pitch.toFixed(4)}, brk=${res.br70.brk.toFixed(3)})`);
      t.expect(Math.abs(res.br175.brk - 0.125) < 0.01, `0.35s brake follows cubic ease-out at 175ms (brk=${res.br175.brk.toFixed(3)})`);
      t.equal([res.brEnd.brk, res.brEnd.pitch], [0, 0], 'brake settles cleanly after 350ms');
      t.equal([res.brRed.brk, res.brRed.pitch], [0, 0], 'brake motion is 0 under R.reduced');

      // 4) 0.4s rising steam puffs
      t.expect(res.puffsUp.every((p) => p.rose && p.periodMatch && p.faded),
        `0.4s steam puffs rise in world -Y with 400ms period on all 4 rail headings (${JSON.stringify(res.puffsUp)})`);
      t.equal(res.puffRed, null, 'trainSteamPuff returns null under R.reduced');
      t.expect(res.liveFull.n >= 16 && res.liveFull.amb >= 1, `live train draws rising steam puffs (${res.liveFull.n}) and Tier-1 trail (${res.liveFull.amb})`);
      t.equal([res.liveRed.n, res.liveRed.amb], [0, 0], 'reduced motion draws 0 steam puffs and 0 ambient steam particles');

      if (t.viewport === 'desktop') await t.shot('w4-b22-sugg-train');
    },
  },
  {
    name: 'W4-S1-04 (3): Wedding Parties — staggered breathing phases, 180ms celebration clap/sway wired to live "bells", eased petal flutter arcs, reduced-motion safe',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('sp', 15), at: 'chapel', time: 839 });
      await t.waitForStable();

      const res = await t.page.evaluate(() => {
        const sc = window.__gwScene, gm = window.__gwApp.gm, R = sc.R;
        const keepRed = R.reduced;
        try {
          // 1) Staggered breathing across the 8 wedding guests (idx 2..9), volume-conserving sx*sy === 1
          const breaths = [];
          for (let i = 2; i < 10; i++) breaths.push(sc.weddingGuestPose(i, 5000, -1e9, false));
          const distinctSy = new Set(breaths.map((b) => b.sy.toFixed(5))).size;
          const volOk = breaths.every((b) => Math.abs(b.sx * b.sy - 1) < 1e-6);

          // 2) 180ms celebration clap/sway on 'bells'
          const bT = 10000;
          const cBeat1 = sc.weddingGuestPose(2, bT + 90, bT, false);  // guest 0 midpoint of beat 1 (180ms)
          const cBeat2 = sc.weddingGuestPose(2, bT + 270, bT, false); // midpoint of beat 2 (opposite sway!)
          const cStag = sc.weddingGuestPose(3, bT + 90, bT, false);   // guest 1 staggered phase + opposite sway
          const cDone = sc.weddingGuestPose(2, bT + 1200, bT, false); // settled after celebration
          const cRed = sc.weddingGuestPose(2, bT + 90, bT, true);

          // 3) Eased petal flutter arcs (non-linear descent, continuous X without wrap teleport, edge alpha fade)
          const pSamples = [0, 0.05, 0.25, 0.5, 0.75, 0.95].map((f) => sc.weddingPetal(0, f * 2600, false));
          const pRed = sc.weddingPetal(0, 650, true);
          // Check continuity across 40 samples in [0, 1): no teleport wrap jump in X
          let maxDx = 0;
          for (let k = 1; k < 40; k++) {
            const a = sc.weddingPetal(2, ((k - 1) / 40) * 2600, false);
            const b = sc.weddingPetal(2, (k / 40) * 2600, false);
            if (Math.abs((k / 40 + 2 * 0.167) % 1 - (((k - 1) / 40 + 2 * 0.167) % 1)) < 0.5) {
              maxDx = Math.max(maxDx, Math.abs(b.x - a.x));
            }
          }
          // Non-linear vertical easing: y(0.5) > midpoint(y(0), y(1)) because of eased lift-and-glide curve
          const y0 = sc.weddingPetal(0, 0, false).y;
          const yMid = sc.weddingPetal(0, 1300, false).y;
          const yEnd = sc.weddingPetal(0, 2599, false).y;
          const linearMid = (y0 + yEnd) / 2;

          // 4) Live 'bells' wiring: set up chapel wedding for 840, step 1 minute from 839 -> 840
          const chap = gm.world.fixed.find((f) => f.t === 'venue' && f.k === 'chapel');
          gm.S.wedding = { venue: 'chapel', name: 'Anthony Chapel', at: 840, setup: true, struck: false, checked: false };
          gm.S.time = 839; gm.S.tick = 17;
          gm.S.player.x = chap.x + 0.5; gm.S.player.y = chap.y + 3.2; gm.S.player.face = 'up';
          R.wbT = -1e9; R.reduced = false; R.particles.length = 0;
          sc.snapCamera(gm);
          window.__game.step(1); // crosses 839 -> 840 -> emits 'bells' + 'petal' -> drainEvents -> onWeddingBells()!
          const bellsTriggered = R.wbT > 0;
          const petalParticles = R.particles.filter((p) => p.pt).length;

          // Count live petal ellipses drawn in full motion vs reduced motion
          const countPetals = (red) => {
            R.reduced = red;
            const oE = CanvasRenderingContext2D.prototype.ellipse;
            let n = 0;
            CanvasRenderingContext2D.prototype.ellipse = function (...a) {
              if (this.canvas === R.canvas && typeof this.fillStyle === 'string' && (this.fillStyle.startsWith('rgba(242, 164, 184') || this.fillStyle.startsWith('rgba(255, 250, 240'))) n++;
              return oE.apply(this, a);
            };
            try { window.__game.act('render'); } finally { CanvasRenderingContext2D.prototype.ellipse = oE; }
            return n;
          };
          const livePetalsFull = countPetals(false);
          const livePetalsRed = countPetals(true);
          R.reduced = false;
          window.__game.act('render');

          return {
            distinctSy, volOk,
            cBeat1, cBeat2, cStag, cDone, cRed,
            pSamples, pRed, maxDx, y0, yMid, yEnd, linearMid,
            bellsTriggered, petalParticles, livePetalsFull, livePetalsRed,
          };
        } finally {
          R.reduced = keepRed;
        }
      });

      // 1) Staggered breathing
      t.expect(res.distinctSy >= 6 && res.volOk, `wedding guests breathe on staggered volume-conserving phases (${res.distinctSy}/8 distinct sy)`);

      // 2) 180ms celebration clap/sway on 'bells'
      t.expect(res.cBeat1.clap > 0.95 && Math.abs(res.cBeat1.rot) > 0.07 && res.cBeat1.dy > 0.04,
        `beat 1 (90ms) peaks 180ms clap/sway (clap=${res.cBeat1.clap.toFixed(3)}, rot=${res.cBeat1.rot.toFixed(3)}, dy=${res.cBeat1.dy.toFixed(3)})`);
      t.expect(Math.sign(res.cBeat2.rot) === -Math.sign(res.cBeat1.rot),
        `beat 2 (+180ms) reverses sway direction (${res.cBeat1.rot.toFixed(3)} -> ${res.cBeat2.rot.toFixed(3)})`);
      t.expect(Math.sign(res.cStag.rot) === -Math.sign(res.cBeat1.rot), 'adjacent guests alternate sway direction');
      t.equal([res.cDone.clap, res.cDone.rot, res.cDone.dy], [0, 0, 0], 'celebration settles back to breathing cleanly');
      t.equal(res.cRed, { sx: 1, sy: 1, rot: 0, dy: 0, clap: 0 }, 'weddingGuestPose is neutral under R.reduced');

      // 3) Eased petal flutter arcs
      t.expect(res.maxDx < 0.12, `petal X sweeps continuously without wrap-teleport jump (maxDx=${res.maxDx.toFixed(3)})`);
      t.expect(Math.abs(res.yMid - res.linearMid) > 0.08, `petal descent is eased, not linear (yMid=${res.yMid.toFixed(3)} vs linear=${res.linearMid.toFixed(3)})`);
      t.expect(res.pSamples[0].a === 0 && res.pSamples[3].a > 0.8 && res.pSamples[5].a < 0.25,
        `petal alpha fades cleanly in and out (${res.pSamples[0].a.toFixed(2)} -> ${res.pSamples[3].a.toFixed(2)} -> ${res.pSamples[5].a.toFixed(2)})`);
      t.equal(res.pRed, null, 'weddingPetal returns null under R.reduced');

      // 4) Live 'bells' wiring
      t.equal(res.bellsTriggered, true, 'crossing w.at emits "bells" and triggers scene.onWeddingBells()');
      t.expect(res.petalParticles >= 8, `wedding "bells" burst spawns fluttering petal particles (${res.petalParticles})`);
      t.expect(res.livePetalsFull >= 10 && res.livePetalsRed === 0,
        `ceremony draws celebration petal burst (${res.livePetalsFull}) in full motion and 0 under R.reduced (${res.livePetalsRed})`);

      if (t.viewport === 'desktop') await t.shot('w4-b22-wedding-bells');
    },
  },
  {
    name: 'W4-S1-04 (4): Page size guard (in play + modal-open states under 690 KB) and 3.8 MiB shipped payload cap',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const inPlay = await pageSize(t, 'in play (d0)');
      t.expect(inPlay < PAGE_GUARD, `in play outerHTML ${inPlay} < ${GUARD_TEXT}`);

      // Check natural modals on day 0 and late day 300 (Settings, Pack, Shop, Journal, Help, Board)
      let worst = { modal: 'inPlay(d0)', chars: inPlay };
      for (const day of [0, 300]) {
        await garden(t, { seed: 7, day, at: 'gate', time: 720 });
        for (const m of ['inventory', 'settings', 'shop', 'journal', 'help', 'board']) {
          await t.game('scene', m);
          const n = await pageChars(t);
          if (n > worst.chars) worst = { modal: `${m}(d${day})`, chars: n };
          await t.game('act', 'closeAll');
        }
      }
      t.log(`worst modal (${t.viewport}): ${worst.modal} = ${worst.chars} (${PAGE_GUARD - worst.chars} left under ${GUARD_TEXT}; ${t.gpu ? 'HS_GPU=1' : 'software'})`);
      t.expect(worst.chars < PAGE_GUARD, `worst modal (${worst.modal}) ${worst.chars} < ${GUARD_TEXT}`);

      if (t.viewport === 'desktop') {
        const idx = fs.statSync(path.join(ROOT, 'index.html')).size;
        const payload = idx + dirBytes(path.join(ROOT, 'assets')) + dirBytes(path.join(ROOT, 'vendor'));
        t.log(`shipped bytes: index.html=${idx}, payload=${payload} (${PAYLOAD_CAP - payload} left under ${PAYLOAD_CAP})`);
        t.expect(payload <= PAYLOAD_CAP, `shipped payload ${payload} <= ${PAYLOAD_CAP} (3.8 MiB)`);
      }
    },
  },
];
