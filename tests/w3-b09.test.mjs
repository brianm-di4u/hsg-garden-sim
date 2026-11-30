// Wave 3 Batch W3-B09 regression tests (WF-4 animation craft):
// - W4-P-N02: actionProp() draws the held material/display icon at a centred CoG pivot (scatter dip, drape sweep,
//   gentle set, braced two-hand set-down) instead of an empty-handed slam; #wipe plays the 260 ms dusk-to-dawn
//   fade on 'slept' and is skipped under reduced motion (Owner Decision 112)
// - W4-S1-01: weight-graded easing per archetype and feet-pivot area-preserving squash (sx * sy = 1), off under reduced motion
// Timing checks call the pose functions with synthetic timestamps; nothing waits on the wall clock.
import { garden, yd } from './helpers.mjs';

const OPEN = { x: 102, y: 50 };
const PROPS = [['straw', 2], ['bulb:red', 5], ['annuals', 2], ['cloth', 1], ['seed', 2], ['decor', 1], ['kit', 1], ['hl:pole', 1], ['fd:mums', 1]];

export const tests = [
  {
    name: 'W4-P-N02: materials and displays render the held icon at a CoG pivot (no empty-handed slam); #wipe fades on slept, skipped under reduced motion',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('fa', 6), tx: OPEN.x, ty: OPEN.y, time: 700 });
      await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0; }, null, { timeout: 20000 });
      await t.game('act', 'fill', PROPS);
      await t.game('act', 'teleport', OPEN.x, OPEN.y, 'right');
      const res = await t.page.evaluate((ids) => {
        const sc = window.__gwScene, R = sc.R, gm = window.__gwApp.gm, pl = gm.S.player, keep = R.reduced;
        const u = R.u, out = { arch: {}, poses: {}, drawn: {} };
        const oT = CanvasRenderingContext2D.prototype.translate, oD = CanvasRenderingContext2D.prototype.drawImage;
        R.reduced = false;
        try {
          for (const id of ids) {
            out.arch[id] = sc.propArch(id);
            out.poses[id] = [0, 60, 125, 240].map((ms) => sc.toolSwingPose(id, 'right', ms, u));
            window.__game.act('selectItem', id);
            let lastT = null, cap = null;
            CanvasRenderingContext2D.prototype.translate = function (x, y) { if (this.canvas === R.canvas) lastT = [x, y]; return oT.call(this, x, y); };
            CanvasRenderingContext2D.prototype.drawImage = function (...a) {
              if (this.canvas === R.canvas && lastT && a.length === 5 && a[3] > 4 && Math.abs(a[1] + a[3] / 2) < 0.01 && Math.abs(a[2] + a[4] / 2) < 0.01) cap = { w: +(a[3] / u).toFixed(3), ox: +((lastT[0] - pl.x * u) / u).toFixed(3), oy: +((lastT[1] - pl.y * u) / u).toFixed(3) };
              return oD.apply(this, a);
            };
            try { R.useT = performance.now() - 45; window.__game.act('render'); } finally { CanvasRenderingContext2D.prototype.translate = oT; CanvasRenderingContext2D.prototype.drawImage = oD; }
            out.drawn[id] = cap;
          }
          out.food = sc.toolSwingPose('cookie', 'right', 60, u);
          out.tool = sc.propArch('rake');
          window.__game.act('selectItem', 'bulb:red');
          R.useT = performance.now() - 45; window.__game.act('render');
        } finally { R.reduced = keep; }
        return out;
      }, PROPS.map((p) => p[0]));
      await t.shot('w3-b09-bulb-scatter');
      t.equal(res.arch, { straw: 'scatter', 'bulb:red': 'scatter', annuals: 'scatter', cloth: 'drape', seed: 'set', decor: 'set', kit: 'set', 'hl:pole': 'brace', 'fd:mums': 'brace' }, 'material and display archetypes');
      t.equal([res.food, res.tool], [null, null], 'food has no action prop; tools keep their own archetypes');
      for (const [id] of PROPS) {
        const d = res.drawn[id];
        t.expect(!!d, `${id}: the held icon is drawn during the act (${JSON.stringify(d)})`);
        const p = res.poses[id];
        t.expect(p.every((q) => q.px === -0.5 && q.py === -0.5), `${id}: icon centred on its CoG pivot`);
      }
      const P = res.poses;
      t.expect(Math.abs(P['hl:pole'][0].ox - 0.14) < 1e-9 && Math.abs(P['hl:pole'][0].oy + 0.68) < 1e-9, `display brace starts at the tight torso CoG (0.14u, -0.68u): ${P['hl:pole'][0].ox}, ${P['hl:pole'][0].oy}`);
      t.expect(P['hl:pole'][2].oy - P['hl:pole'][0].oy > 0.4 && P['hl:pole'].every((q) => q.a === 0), 'display is set down level, two-handed (lowers > 0.4u, no spin)');
      t.expect(res.drawn['hl:pole'].w > res.drawn.straw.w, `display icon is larger than a material icon (${res.drawn['hl:pole'].w} vs ${res.drawn.straw.w})`);
      t.expect(Math.abs(P.straw[0].ox - 0.2) < 1e-9 && Math.abs(P.straw[0].oy + 0.62) < 1e-9, 'materials start at the mid-torso pivot (0.20u, -0.62u)');
      t.expect(P.straw[2].oy > P.straw[0].oy + 0.2 && P.straw[2].a > P.straw[0].a + 0.4, 'scatter: low forward dip with a tip-out tilt');
      t.expect(P.straw[1].oy - P.straw[0].oy > P.straw[2].oy - P.straw[1].oy, 'scatter dip eases out (not linear)');
      t.expect(P.cloth[0].oy < -0.85 && P.cloth[2].oy > P.cloth[0].oy + 0.5 && P.cloth[2].a < P.cloth[0].a, 'drape: smooth high-to-low sweep that levels out');
      t.expect(P.seed[2].oy > P.seed[0].oy + 0.25 && P.seed.every((q) => q.a === 0), 'gentle set: lowered without a tilt');
      t.expect(P.straw[3].alpha < 0.5, 'the prop fades out at the end of the act');

      // #wipe: a 260 ms dusk-to-dawn fade over the Day Report on 'slept'; skipped under reduced motion.
      const css = await t.page.evaluate(() => { const w = document.getElementById('wipe'), s = getComputedStyle(w); return { z: +s.zIndex, pe: s.pointerEvents, op: +s.opacity, hidden: w.hidden }; });
      t.equal([css.z, css.pe, css.op, css.hidden], [30, 'none', 0, true], '#wipe idles hidden, transparent and click-through at z 30');
      await t.game('act', 'sleep');
      const on = await t.page.evaluate(() => { const w = document.getElementById('wipe'), a = w.getAnimations()[0]; return { hidden: w.hidden, on: w.classList.contains('on'), ms: a ? a.effect.getTiming().duration : 0, modal: window.__gwApp.ui.modal }; });
      t.expect(!on.hidden && on.on && on.ms === 260, `slept plays the 260 ms wipe (${JSON.stringify(on)})`);
      t.expect(!!on.modal, `the Day Report opens under the wipe (${on.modal})`);
      if (t.viewport === 'desktop') await t.shot('w3-b09-wipe');
      await t.page.waitForFunction(() => document.getElementById('wipe').hidden, null, { timeout: 5000 });
      await t.game('act', 'closeAll');
      const off = await t.page.evaluate(() => {
        const R = window.__gwScene.R, keep = R.reduced; R.reduced = true;
        try { window.__game.act('sleep'); const w = document.getElementById('wipe'); return { hidden: w.hidden, on: w.classList.contains('on') }; } finally { R.reduced = keep; }
      });
      t.expect(off.hidden && !off.on, `reduced motion skips the wipe (${JSON.stringify(off)})`);
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W4-S1-01: weight-graded easing (easeOutBack light snap, <= 33 ms coil then easeInExpo saw cleave) and feet-pivot area-preserving squash, neutral under reduced motion',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, tx: OPEN.x, ty: OPEN.y, time: 620 });
      await t.page.waitForFunction(() => window.__game.getState().artPending === 0, null, { timeout: 20000 });
      const r = await t.page.evaluate(() => {
        const sc = window.__gwScene, R = sc.R, keep = { ...R.anim }, kr = R.reduced, idle = { moving: false, walk: 0 }, u = 40;
        const sq = (id, s) => { sc.animAction('act', id, 1000); return sc.animStep(idle, 1000 + s, false).sx; };
        R.reduced = false;
        const out = {
          light: [0, 50, 94, 209].map((s) => sq('pruners', s)),
          sweep: [0, 100, 239].map((s) => sq('rake', s)),
          pour: [0, 100, 239].map((s) => sq('can', s)),
          mat: sq('bulb:red', 0),
          heavy: [0, 20, 33, 80, 124, 200, 259].map((s) => sq('saw', s)),
          saw: [0, 20, 33, 60, 95, 125, 185].map((ms) => sc.toolSwingPose('saw', 'right', ms, u).a),
          pr: [0, 30, 60, 90, 120, 160, 200, 260].map((ms) => sc.toolSwingPose('pruners', 'right', ms, u).a),
        };
        R.reduced = true; out.red = ['pruners', 'rake', 'can', 'saw'].map((id) => sq(id, 10)); R.reduced = false;
        // Live draw: the keeper sprite is scaled about its feet with sx * sy === 1.
        const gm = window.__gwApp.gm, pl = gm.S.player, oS = CanvasRenderingContext2D.prototype.scale, sc0 = [];
        window.__game.act('selectItem', 'saw');
        CanvasRenderingContext2D.prototype.scale = function (x, y) { if (this.canvas === R.canvas) sc0.push([x, y]); return oS.call(this, x, y); };
        try { sc.animAction('act', 'saw', performance.now() - 135); window.__game.act('render'); } finally { CanvasRenderingContext2D.prototype.scale = oS; }
        out.scales = sc0.filter(([x]) => Math.abs(Math.abs(x) - 1.12) < 0.02);  // held by the 30 ms saw hit-pause at the cleave impact
        Object.assign(R.anim, keep); R.reduced = kr;
        return out;
      });
      const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
      t.expect(near(r.light[0], 1.05) && r.light[1] < r.light[0] && near(r.light[3], 1, 1e-3), `light: Frame-1 contact squash [1.05, 0.95] easing back to 1 (${r.light.map((x) => x.toFixed(3))})`);
      t.expect(near(r.sweep[0], 0.95) && near(r.pour[0], 1.03) && near(r.mat, 1.03), `sweep 0.95, pour 1.03, materials 1.03 on Frame 1 (${r.sweep[0]}, ${r.pour[0]}, ${r.mat})`);
      const h = r.heavy;
      t.expect(near(h[0], 1) && h[1] < 1 && near(h[2], 0.94, 1e-3) && h[3] < 1, `heavy: coil to [0.94, 1.06] by 33 ms and still coiled at 80 ms (${h.map((x) => x.toFixed(3))})`);
      t.expect(h[4] > 1.1 && h[5] > 1 && h[5] < h[4] && h[6] < h[5], `heavy: easeInExpo impact ~[1.12, 0.89] at the cleave, eased recovery (${h.map((x) => x.toFixed(3))})`);
      t.equal(r.red, [1, 1, 1, 1], 'reduced motion: no squash');
      const s = r.saw;
      t.expect(s[1] < s[0] && s[1] >= -1.2 && near(s[2], -1.1, 1e-3), `saw: visual-only coil within 33 ms (${s.map((x) => x.toFixed(3))})`);
      t.expect(s[4] - s[2] < s[5] - s[4] && near(s[5], 0.58, 1e-3), `saw: easeInExpo cleave back-loads onto the 125 ms impact (${s.map((x) => x.toFixed(3))})`);
      t.expect(Math.max(...r.pr) > 0.6 && near(r.pr[7], 0.54, 1e-3), `pruners: easeOutBack snap overshoots then settles (${r.pr.map((x) => x.toFixed(3))})`);
      t.expect(r.scales.length > 0 && r.scales.every(([x, y]) => near(Math.abs(x * y), 1, 1e-9)), `keeper sprite squashed to the [1.12, 0.89] impact about the feet with |sx * sy| = 1 (${JSON.stringify(r.scales)})`);
    },
  },
];
