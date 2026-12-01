// Wave 3 Batch W3-B04 regression tests (WF-4 sonic information):
// - W4-S4-03: one 4-bus graph (sfx 0.72 / ui 0.58 / ambience 0.28 with a 367 Hz carve / music 0.24) -> 0.85 s synthetic
//   stereo reverb with per-zone sends -> 35 Hz HP -> compressor (-8 dB, knee 12, 12:1, 1 ms, 120 ms) -> tanh ceiling
//   (<= 0.92) -> master gain (volume * 0.75); spatial cues (x, y) are attenuated, low-passed and panned from the keeper;
//   ambience and music duck 6 dB under modals; a placed display piece sounds 'place' once, not twice.
// - W4-S4-04: footsteps every 0.68 tiles walked on 7 surfaces (+ cart), silent against walls; raid, low energy, missed
//   wedding, gates, empty can, tulip match/mismatch, heart, hat, feeder bird, parchment pages, hotbar ticks; plant/clink/drop revived.
// Every render is offline (OfflineAudioContext) and seeded; live checks spy on node factories and wait on game state.
import { garden, yd, standBy, useOn } from './helpers.mjs';

const cuesDuring = async (t, fn) => {
  const b = await t.state(); await fn(); const a = await t.state();
  const n = a.audioCalls - b.audioCalls;
  return { cues: n > 0 ? a.audioLog.slice(-n) : [], played: a.audioPlayed - b.audioPlayed, ctx: a.audioState };
};

// Offline render at full volume returning the decoded stereo samples.
const renderWav = (t, name, secs, opts) => t.page.evaluate(async ([n, s, o]) => {
  window.__FV = { volume: 1 };
  try {
    const r = await window.__game.audioRender(n, s, true, o);
    const bin = atob(r.wav), dv = new DataView(Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer), L = [], R = [];
    for (let i = 44; i + 3 < bin.length; i += 4) { L.push(dv.getInt16(i, true) / 32767); R.push(dv.getInt16(i + 2, true) / 32767); }
    const e = (a, from = 0, to = a.length) => { let x = 0; for (let i = from; i < to; i++) x += a[i] * a[i]; return x; };
    const hf = (a) => { let d = 0; for (let i = 1; i < a.length; i++) d += (a[i] - a[i - 1]) ** 2; return d / (e(a) || 1e-12); };
    const rate = 22050, tail = (a) => Math.sqrt(e(a, Math.floor(0.45 * rate), Math.floor(0.9 * rate)) / (0.45 * rate));
    return { peak: r.peak, eL: e(L), eR: e(R), hf: hf(L.map((x, i) => (x + R[i]) / 2)), tail: tail(L) + tail(R) };
  } finally { delete window.__FV; }
}, [name, secs, opts || {}]);

export const tests = [
  {
    name: 'W4-S4-03: canonical 4-bus graph, 0.85 s stereo reverb, 35 Hz HP, 1 ms compressor, tanh ceiling and volume * 0.75 master',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      const g = await t.page.evaluate(async () => {
        const P = OfflineAudioContext.prototype, keep = {}, made = { gain: [], biquad: [], conv: [], comp: [], shaper: [] };
        const spy = (m, k) => { keep[m] = P[m]; P[m] = function () { const n = keep[m].call(this); made[k].push(n); return n; }; };
        spy('createGain', 'gain'); spy('createBiquadFilter', 'biquad'); spy('createConvolver', 'conv'); spy('createDynamicsCompressor', 'comp'); spy('createWaveShaper', 'shaper');
        window.__FV = { volume: 1 };
        try { await window.__game.audioRender('chop', 1, false, { seed: 3 }); } finally { for (const m in keep) P[m] = keep[m]; delete window.__FV; }
        const c = made.comp[0], cv = made.conv[0], w = made.shaper[0], ir = cv && cv.buffer;
        let diff = 0; if (ir) { const a = ir.getChannelData(0), b = ir.getChannelData(1); for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]); }
        return {
          comps: made.comp.length, convs: made.conv.length,
          comp: c && [c.threshold.value, c.knee.value, c.ratio.value, c.attack.value, c.release.value],
          ir: ir && { ch: ir.numberOfChannels, dur: ir.duration, normalize: cv.normalize, decorrelated: diff > 1 },
          curveMax: w && Math.max(...w.curve), curveOdd: w && Math.abs(w.curve[0] + w.curve[w.curve.length - 1]) < 1e-6,
          gains: made.gain.map((x) => x.gain.value),
          filters: made.biquad.map((b) => [b.type, b.frequency.value, b.gain.value, b.Q.value]),
        };
      });
      const near = (a, b, e = 1e-4) => Math.abs(a - b) < e, has = (v) => g.gains.some((x) => near(x, v));
      t.equal(g.comps, 1, 'one compressor on the master chain');
      t.equal(g.convs, 1, 'one shared convolver reverb');
      t.expect(g.comp && near(g.comp[0], -8) && near(g.comp[1], 12) && near(g.comp[2], 12) && near(g.comp[3], 0.001) && near(g.comp[4], 0.12),
        `compressor -8 dB / knee 12 / 12:1 / 1 ms / 120 ms (${g.comp})`);
      t.expect(g.ir && g.ir.ch === 2 && near(g.ir.dur, 0.85, 1e-3) && g.ir.normalize === false && g.ir.decorrelated,
        `0.85 s decorrelated stereo impulse response (${JSON.stringify(g.ir)})`);
      t.expect(g.curveMax <= 0.92 && g.curveMax > 0.8 && g.curveOdd, `tanh soft-clip ceiling stays <= 0.92 (${g.curveMax})`);
      for (const [bus, v] of [['sfx', 0.72], ['ui', 0.58], ['ambience', 0.28], ['music', 0.24], ['master (volume 1 * 0.75)', 0.75]]) t.expect(has(v), `${bus} gain ${v} is in the graph`);
      t.expect(g.filters.some((f) => f[0] === 'highpass' && near(f[1], 35, 1e-3)), 'master high-pass at 35 Hz');
      t.expect(g.filters.some((f) => f[0] === 'peaking' && near(f[1], 367, 1e-3) && near(f[2], -3) && near(f[3], 1.4)), 'ambience bus carved -3 dB at 367 Hz (300-450 Hz), Q 1.4');
      // Loudest cue and an overloaded stack still sit under 0.95 at full volume through the new chain.
      const stack = await renderWav(t, Array.from({ length: 20 }, () => 'chop+till+quest').join('+'), 1, { seed: 9 });
      t.expect(stack.peak > 0.5 && stack.peak < 0.95, `overloaded stack is held by the compressor and ceiling (${stack.peak})`);
    },
  },
  {
    name: 'W4-S4-03: distant cues are quieter, darker and panned; zone reverb sends grow from open lawn to the chapel',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      const L = { x: 50, y: 50 };
      const near = await renderWav(t, 'peacock', 1.2, { seed: 4, L, x: 50, y: 50 });
      const far = await renderWav(t, 'peacock', 1.2, { seed: 4, L, x: 50, y: 85 });
      t.expect(far.peak < near.peak * 0.4, `a peacock 35 tiles away is much quieter (${near.peak} -> ${far.peak})`);
      t.expect(far.hf < near.hf * 0.8, `highs roll off faster than lows with distance (HF ratio ${near.hf.toFixed(4)} -> ${far.hf.toFixed(4)})`);
      const right = await renderWav(t, 'peacock', 1.2, { seed: 4, L, x: 60, y: 50 });
      const left = await renderWav(t, 'peacock', 1.2, { seed: 4, L, x: 40, y: 50 });
      t.expect(right.eR > right.eL * 2 && left.eL > left.eR * 2, `a call to the east pans right, to the west pans left (R/L ${(right.eR / right.eL).toFixed(2)}, L/R ${(left.eL / left.eR).toFixed(2)})`);
      const tails = {};
      for (const z of ['lawn', 'woods', 'canopy', 'chapel']) tails[z] = (await renderWav(t, 'chop', 1, { seed: 6, z })).tail;
      t.expect(tails.lawn < tails.woods && tails.woods < tails.canopy && tails.canopy < tails.chapel,
        `reverb tail grows lawn < woods < gorge < chapel (${Object.entries(tails).map(([k, v]) => `${k} ${v.toExponential(2)}`).join(', ')})`);
      const ui = await renderWav(t, 'click', 1, { seed: 6, z: 'chapel' }), uiOpen = await renderWav(t, 'click', 1, { seed: 6, z: 'lawn' });
      t.equal(ui.tail, uiOpen.tail, 'UI cues stay dry (no zone reverb on the ui bus)');
    },
  },
  {
    name: 'W4-S4-03: live play() gets the keeper position and zone; modals duck ambience and music 6 dB; one place per display piece',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'chapel', time: 620 });
      await t.page.mouse.click(5, 300);
      await t.page.waitForFunction(() => window.__game.getState().audioState === 'running', null, { timeout: 5000 });
      t.equal((await t.state()).zone, 'chapel', 'keeper stands in the Anthony Chapel zone');
      // 1) Spatial and zone data reach the live graph through drainEvents().
      const live = await t.page.evaluate(() => {
        const P = (window.AudioContext || window.webkitAudioContext).prototype, cp = P.createStereoPanner, cg = P.createGain, pans = [], gains = [];
        P.createStereoPanner = function () { const n = cp.call(this); pans.push(n); return n; };
        P.createGain = function () { const n = cg.call(this); gains.push(n); return n; };
        const g = window.__game, gm = window.__gwApp.gm, p = gm.S.player, out = {};
        try {
          gm.events.push({ type: 'sound', id: 'peacock', x: p.x + 9, y: p.y }); g.step(1); out.east = pans.map((n) => n.pan.value);
          pans.length = 0; gm.events.push({ type: 'sound', id: 'peacock', x: p.x - 9, y: p.y }); g.step(1); out.west = pans.map((n) => n.pan.value);
          pans.length = 0; gains.length = 0; gm.events.push({ type: 'sound', id: 'chop' }); g.step(1); out.flat = pans.length;
          out.sends = gains.map((n) => n.gain.value);
        } finally { P.createStereoPanner = cp; P.createGain = cg; }
        return out;
      });
      t.expect(live.east.length === 1 && live.east[0] > 0.3, `a peacock east of the keeper pans right live (${live.east})`);
      t.expect(live.west.length === 1 && live.west[0] < -0.3, `a peacock west of the keeper pans left live (${live.west})`);
      t.equal(live.flat, 0, 'a cue with no position is not panned');
      t.expect(live.sends.some((v) => Math.abs(v - 0.34) < 1e-4), `the chapel zone sends 0.34 to the reverb (${live.sends.map((v) => +v.toFixed(3))})`);

      // 2) Opening a modal ducks ambience (0.28) and music (0.24) by 6 dB; closing restores them.
      const duck = await t.page.evaluate(() => {
        const P = AudioParam.prototype, st = P.setTargetAtTime, seen = [];
        P.setTargetAtTime = function (v, a, b) { seen.push(+v.toFixed(3)); return st.call(this, v, a, b); };
        try { window.__game.scene('journal'); const open = seen.splice(0); window.__game.act('closeAll'); return { open, close: seen.splice(0) }; } finally { P.setTargetAtTime = st; }
      });
      t.expect(duck.open.includes(0.14) && duck.open.includes(0.12), `modal open ducks ambience to 0.14 and music to 0.12 (${duck.open})`);
      t.expect(duck.close.includes(0.28) && duck.close.includes(0.24), `modal close restores ambience 0.28 and music 0.24 (${duck.close})`);

      // 3) Wedding bells carry the venue position.
      const bells = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S, seen = [], push = gm.events.push;
        S.wedding = { venue: 'chapel', name: 'Anthony Chapel', at: S.time + 1, setup: true, checked: false };
        gm.events.push = function (...a) { seen.push(...a); return push.apply(this, a); };
        try { window.__game.step(window.__game.getState().ticksPerMin * 2); } finally { delete gm.events.push; }
        return seen.filter((e) => e.type === 'sound' && e.id === 'bells');
      });
      t.expect(bells.length === 1 && Number.isFinite(bells[0].x) && Number.isFinite(bells[0].y), `wedding bells ring from the venue (${JSON.stringify(bells)})`);

      // 4) Placing a Holiday Lights piece sounds 'place' once (displays.js no longer doubles consume()'s cue).
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'storage', time: 600 });
      const hl = (await t.game('act', 'markers')).filter((m) => m.show === 'hl'), piece = hl.find((m) => !m.wrap), rest = {};
      for (const m of hl) if (m.id !== piece.id) rest[m.id] = { st: 'ok' };
      await t.game('setState', { disp: rest, orders: [] });
      t.equal(await t.game('act', 'storageTake'), 1, 'one piece taken from Lights Storage');
      await standBy(t, piece.x, piece.y);
      await t.game('act', 'selectItem', piece.item);
      const r = await cuesDuring(t, () => t.game('act', 'useAt', piece.x, piece.y));
      t.equal((await t.game('act', 'markers')).find((m) => m.id === piece.id).st, 'set', 'piece placed');
      t.equal(r.cues.filter((c) => c === 'place').length, 1, `placing a display piece plays 'place' once (${r.cues})`);
    },
  },
  {
    name: 'W4-S4-04: distance-integrated footsteps on 7 surfaces + cart, alternating feet, silent against a wall',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620, weather: 'clear' });
      // Walk right for n ticks from (x, y) and return the footstep events and the distance walked.
      const walk = async (x, y, ticks, setup, keep) => {
        if (x != null) await t.game('act', 'teleport', x, y, 'right');
        await t.page.evaluate(([s, keep]) => {
          const gm = window.__gwApp.gm, seen = (window.__steps = []), push = gm.events.push;
          Object.assign(gm.S, s || {}); if (!keep) gm.S.player.walkDist = 0;
          gm.events.push = function (...a) { for (const e of a) if (e.type === 'sound' && e.id === 'step') seen.push(e); return push.apply(this, a); };
        }, [setup || null, !!keep]);
        await t.page.keyboard.down('ArrowRight'); await t.game('step', ticks); await t.page.keyboard.up('ArrowRight'); await t.game('step', 1);
        return t.page.evaluate(() => { const gm = window.__gwApp.gm; delete gm.events.push; return { steps: window.__steps, dist: gm.S.player.walkDist }; });
      };
      // 1) Each ground type picks its surface (first 3-tile walkable run of that ground found on the map).
      const runs = await t.page.evaluate(() => {
        const g = window.__game, w = window.__gwApp.gm.world, at = (x, y) => w.g[y * w.W + x], found = {};
        for (let y = 3; y < w.H - 2; y++) for (let x = 2; x < w.W - 4; x++) {
          const k = at(x, y); if (found[k] || at(x + 1, y) !== k || at(x + 2, y) !== k) continue;
          if (g.act('ground', x, y) === k && [0, 1, 2].every((d) => !g.act('blocked', x + d, y))) found[k] = [x, y];
        }
        return found;
      });
      // world.js G: GRASS 0, FOREST 1, PATH 2, ROAD 3, BOARDWALK 9, SAND 11, LAWN 13, STONE 14, BED 15, PARKING 16, GRAVEL 18.
      const want = { 0: 'grass', 13: 'grass', 1: 'straw', 15: 'straw', 2: 'gravel', 18: 'gravel', 3: 'stone', 14: 'stone', 16: 'stone', 9: 'timber', 11: 'sand' };
      const heard = new Set();
      for (const [g, s] of Object.entries(want)) {
        if (!runs[g]) { t.log(`no walkable run of ground ${g}`); continue; }
        const r = await walk(runs[g][0], runs[g][1], 12, { tier: 1, weather: 'clear', walkDist: 0 });
        t.expect(r.steps.length >= 1 && r.steps.every((e) => e.s === s), `ground ${g} steps sound as ${s} (${r.steps.map((e) => e.s)})`);
        heard.add(s);
      }
      t.equal([...heard].sort().join(), 'grass,gravel,sand,stone,straw,timber', 'six terrain surfaces are reachable on the map');
      const snow = await walk(runs[13][0], runs[13][1], 12, { tier: 1, weather: 'snow' });
      t.expect(snow.steps.length >= 1 && snow.steps.every((e) => e.s === 'snow'), `snow covers the lawn (${snow.steps.map((e) => e.s)})`);
      const cart = await walk(runs[2][0], runs[2][1], 12, { tier: 2, weather: 'clear' });
      t.expect(cart.steps.length >= 1 && cart.steps.every((e) => e.s === 'cart'), `a Year-2 keeper on paving rides the cart (${cart.steps.map((e) => e.s)})`);
      const offPath = await walk(runs[13][0], runs[13][1], 12, { tier: 2, weather: 'clear' });
      t.expect(offPath.steps.every((e) => e.s === 'grass'), 'off the paving the Year-2 keeper walks on foot');

      // 2) One step per 0.68 tiles of real displacement, feet alternating.
      const long = await walk(runs[13][0], runs[13][1], 40, { tier: 1, weather: 'clear' });
      t.equal(long.steps.length, Math.floor(long.dist / 0.68), `${long.steps.length} steps over ${long.dist.toFixed(2)} tiles walked`);
      t.expect(long.steps.every((e, i) => i === 0 || e.lr !== long.steps[i - 1].lr), `feet alternate (${long.steps.map((e) => e.lr).join('')})`);

      // 3) Pushing into a wall: no displacement, no footsteps.
      const wall = await t.page.evaluate(() => {
        const g = window.__game;
        for (let y = 3; y < 88; y++) for (let x = 2; x < 116; x++) if (!g.act('blocked', x, y) && [-1, 0, 1].every((d) => g.act('blocked', x + 1, y + d))) return [x, y];
        return null;
      });
      const reach = await walk(wall[0], wall[1], 30, { tier: 1, weather: 'clear' });
      const pushed = await walk(null, null, 60, null, true);
      t.expect(wall && reach.dist < 0.68 && reach.steps.length === 0, `walking up to the wall is under one stride (${reach.dist.toFixed(3)} tiles, ${reach.steps.length} steps)`);
      t.expect(pushed.dist === reach.dist && pushed.steps.length === 0, `pressing into the wall for 60 more ticks adds no distance and no footsteps (${pushed.steps.length})`);

      // 4) Offline: every surface renders audibly under 0.95, each is built differently, and the feet differ by the 4% tilt.
      const v = await t.page.evaluate(async () => {
        const P = OfflineAudioContext.prototype, of = P.createBiquadFilter, out = {}; let cur;
        P.createBiquadFilter = function () { const b = of.call(this), fp = b.frequency, sv = fp.setValueAtTime.bind(fp); fp.setValueAtTime = (x, tt) => { cur.push(Math.round(x)); return sv(x, tt); }; return b; };
        window.__FV = { volume: 1 };
        try {
          for (const s of ['stone', 'gravel', 'grass', 'straw', 'timber', 'sand', 'snow', 'cart']) for (const lr of [0, 1]) {
            cur = []; const r = await window.__game.audioRender('step', 0.8, false, { seed: 12, s, lr }); out[s + lr] = { f: cur, peak: r.peak };
          }
        } finally { P.createBiquadFilter = of; delete window.__FV; }
        return out;
      });
      const surfaces = ['stone', 'gravel', 'grass', 'straw', 'timber', 'sand', 'snow', 'cart'];
      t.equal(new Set(surfaces.map((s) => JSON.stringify(v[s + '0'].f))).size, 8, 'eight distinct step voicings (7 surfaces + cart)');
      for (const s of surfaces) {
        t.expect(v[s + '0'].peak > 0.001 && v[s + '1'].peak < 0.95, `${s} step renders audibly under 0.95 (${v[s + '0'].peak})`);
        const a = v[s + '0'].f, b = v[s + '1'].f, k = a.length ? b[0] / a[0] : 0;
        t.expect(a.length === b.length && Math.abs(k - 1.04 / 0.96) < 0.01, `${s}: right foot is tilted 4% up, left 4% down (${a[0]} -> ${b[0]})`);
      }
    },
  },
  {
    name: 'W4-S4-04: urgent and tactile cues: raid, low energy, missed wedding, gates, empty can, tulip match/mismatch, heart, hat, feeder bird, parchment, hotbar tick',
    viewports: ['desktop'],
    async run(t) {
      // Sound events the sim emits during fn (read straight off gm.events, so nothing is lost to the 16-entry audio log).
      const emitted = async (fn) => {
        await t.page.evaluate(() => { const gm = window.__gwApp.gm, seen = (window.__ev = []), push = gm.events.push; gm.events.push = function (...a) { for (const e of a) if (e.type === 'sound') seen.push(e); return push.apply(this, a); }; });
        try { await fn(); } finally { await t.page.evaluate(() => { delete window.__gwApp.gm.events.push; }); }
        return t.page.evaluate(() => window.__ev);
      };
      const ids = (evs) => evs.map((e) => e.id);
      await garden(t, { seed: 7, day: yd('sp', 3), at: 'gate', time: 620, weather: 'clear' });
      const tpm = (await t.state()).ticksPerMin;

      // George reaches the tulips: an alarmed, positioned raid cue with the order.
      let ev = await emitted(async () => {
        await t.page.evaluate(() => { const gm = window.__gwApp.gm, k = gm.tulipTiles.find((k) => gm.S.beds[k]), [x, y] = k.split(',').map(Number), b = gm.S.peafowl[0]; b.x = x + 0.5; b.y = y + 0.9; b.mode = 'peck'; b.t = 999; gm.S.peafowlInBeds = {}; });
        await t.game('step', 3);
      });
      const raid = ev.filter((e) => e.id === 'raid');
      t.expect(raid.length === 1 && Number.isFinite(raid[0].x) && Number.isFinite(raid[0].y), `a peafowl in the tulips raises one positioned raid cue (${JSON.stringify(raid)})`);

      // Energy falling to 15 sighs once; further spending at <= 15 does not repeat it.
      await t.game('setState', { energy: 16, leaves: { '88,50': 2, '89,50': 2 } });
      ev = await emitted(async () => { await useOn(t, 'rake', 88, 50); await useOn(t, 'rake', 89, 50); });
      t.expect((await t.state()).energy <= 15, 'energy is now at or below 15');
      t.equal(ids(ev).filter((x) => x === 'low').length, 1, `crossing into low energy plays the weary cue once (${ids(ev)})`);

      // A wedding that starts without its chairs plays the missed cue.
      ev = await emitted(async () => {
        await t.page.evaluate(() => { const S = window.__gwApp.gm.S; S.wedding = { venue: 'chapel', name: 'Anthony Chapel', at: S.time + 1, setup: false, checked: false }; });
        for (let i = 0; i < 120 && !(await t.page.evaluate(() => window.__gwApp.gm.S.wedding.checked)); i++) await t.game('step', tpm);
      });
      t.expect(ids(ev).includes('missed'), `missed wedding sounds (${ids(ev).filter((x) => x !== 'peacock')})`);

      // The gates chime at opening and at closing.
      let s = await t.state();
      await t.game('setState', { time: s.hours.open - 1, tick: 0 });
      ev = await emitted(() => t.game('step', tpm + 1));
      t.expect(ids(ev).includes('gates'), `opening gates chime (${ids(ev)})`);
      await t.game('setState', { time: s.hours.close - 1, tick: 0 });
      ev = await emitted(() => t.game('step', tpm + 1));
      t.expect(ids(ev).includes('gates'), `closing gates chime (${ids(ev)})`);

      // A dry can rattles.
      await t.game('setState', { time: 700, can: 0, beds: { '90,52': { p: 'annual', c: 0 } }, watered: {} });
      await standBy(t, 90, 52);
      await t.game('act', 'selectItem', 'can');
      ev = await emitted(() => t.game('act', 'useAt', 90, 52));
      t.expect(ids(ev).includes('empty'), `using an empty can plays the tin rattle (${ids(ev)})`);

      // Hat on: cloth rustle, from the pack and from the wardrobe.
      await t.game('setState', { beds: {} });
      await t.game('act', 'fill', [['hat:toque', 1]]);
      await t.game('act', 'selectItem', 'hat:toque');
      ev = await emitted(async () => { await t.game('act', 'useAt', 90, 52); await t.game('step', 1); });
      t.expect(ids(ev).includes('hat'), `wearing a hat from the pack rustles (${ids(ev)})`);
      ev = await emitted(async () => { await t.game('act', 'wear', 'hat:toque'); await t.game('step', 1); });
      t.expect(ids(ev).includes('hat'), `wearing a hat from the wardrobe rustles (${ids(ev)})`);

      // A friendship heart filling chimes.
      const heart = await t.page.evaluate(() => {
        const g = window.__game, gm = window.__gwApp.gm, n = gm.S.npcs.ruth, seen = [], push = gm.events.push;
        gm.events.push = function (...a) { for (const e of a) if (e.type === 'sound') seen.push(e.id); return push.apply(this, a); };
        try {
          for (const item of ['sandwich', 'cocoa', 'seed', 'mulch', 'decor']) { n.pts = 19; n.giftDay = -1; g.act('fill', [[item, 1]]); const r = g.act('give', 'ruth', item); if (r && r.reaction && r.reaction !== 'dislike') return { item, r: r.reaction, seen }; seen.length = 0; }
        } finally { delete gm.events.push; }
        return { seen };
      });
      t.expect(heart.seen.includes('heart'), `a new friendship heart chimes (${heart.item} ${heart.r}: ${heart.seen})`);

      // Hotbar Q / R / mouse wheel tick; opening and closing a modal turns parchment.
      await t.page.mouse.click(5, 300);
      for (const key of ['KeyQ', 'KeyR']) {
        const b = (await t.state()).audioCalls; await t.page.keyboard.press(key);
        await t.page.waitForFunction((n) => window.__game.getState().audioCalls > n, b, { timeout: 3000 }).catch(() => {});
        t.equal((await t.state()).audioLog.slice(-1)[0], 'tick', `${key} hotbar move ticks`);
      }
      const box = await t.page.locator('#view').boundingBox(), b0 = (await t.state()).audioCalls;
      await t.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await t.page.mouse.wheel(0, 120);
      await t.page.waitForFunction((n) => window.__game.getState().audioCalls > n, b0, { timeout: 3000 }).catch(() => {});
      t.equal((await t.state()).audioLog.slice(-1)[0], 'tick', 'mouse-wheel hotbar move ticks');
      let r = await cuesDuring(t, () => t.page.keyboard.press('KeyL'));
      t.expect((await t.state()).modal === 'journal' && r.cues.includes('page'), `opening the journal turns a page (${r.cues})`);
      r = await cuesDuring(t, () => t.game('act', 'closeAll'));
      t.expect(r.cues.includes('pageX'), `closing it turns the page back (${r.cues})`);

      // Birdsong feeder: a bird answers (reviving 'bird'); display storage clinks; returned supplies drop.
      await garden(t, { seed: 7, day: 10, at: 'hixson', time: 600 });
      await t.game('act', 'fill', [['seed', 2]]);
      const f0 = await t.page.evaluate(() => { const f = window.__gwApp.gm.feeders[0]; return { x: f.x, y: f.y }; });
      await standBy(t, f0.x, f0.y);
      ev = await emitted(async () => { await t.game('act', 'interact'); await t.game('step', 1); });
      t.expect(ids(ev).includes('bird') && !ids(ev).includes('pickup'), `filling a feeder brings a bird call (${ids(ev)})`);
      await t.game('act', 'supply', 'mulch', 1);
      ev = await emitted(async () => { await t.game('act', 'returnSupplies'); await t.game('step', 1); });
      t.expect(ids(ev).includes('drop'), `returning supplies sets them down (${ids(ev)})`);
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'storage', time: 600 });
      await t.game('setState', { disp: {} });
      ev = await emitted(async () => { await t.game('act', 'storageTake'); await t.game('step', 1); });
      t.expect(ids(ev).includes('clink'), `taking display pieces clinks (${ids(ev)})`);
      ev = await emitted(async () => { await t.game('act', 'storageReturn'); await t.game('step', 1); });
      t.expect(ids(ev).includes('clink'), `putting them away clinks (${ids(ev)})`);

      // January string-line tulips: a matching bulb and a mismatched bulb sound different; annuals use 'plant'.
      await garden(t, { seed: 7, day: yd('wi', 12), at: 'gate', time: 700, weather: 'clear' });
      const tiles = await t.page.evaluate(() => { const gm = window.__gwApp.gm, g = window.__game; return gm.tulipTiles.map((k) => k.split(',').map(Number)).filter(([x, y]) => !gm.S.beds[x + ',' + y] && !g.act('blocked', x, y + 1)).slice(0, 2); });
      const plantAt = async ([x, y], match) => {
        const want = await t.game('act', 'design', x, y), col = match ? want : (want === 'red' ? 'purple' : 'red');
        await t.game('act', 'supply', 'bulb:' + col, 1); await standBy(t, x, y); await t.game('act', 'selectItem', 'bulb:' + col);
        return cuesDuring(t, () => t.game('act', 'useAt', x, y));
      };
      const good = await plantAt(tiles[0], true), bad = await plantAt(tiles[1], false);
      t.expect(good.cues.includes('tulip') && !good.cues.includes('place'), `a bulb that matches the design plays the match cue (${good.cues})`);
      t.expect(bad.cues.includes('tulipX') && !bad.cues.includes('tulip'), `a mismatched bulb plays the dull mismatch cue (${bad.cues})`);
      await garden(t, { seed: 7, day: yd('sp', 20), at: 'gate', time: 700, weather: 'clear' });
      await t.game('setState', { beds: {} });
      const bed = await t.page.evaluate(() => { const gm = window.__gwApp.gm, g = window.__game; return gm.tulipTiles.map((k) => k.split(',').map(Number)).find(([x, y]) => !gm.S.beds[x + ',' + y] && !g.act('blocked', x, y + 1)); });
      await t.game('act', 'supply', 'annuals', 1); await standBy(t, bed[0], bed[1]); await t.game('act', 'selectItem', 'annuals');
      r = await cuesDuring(t, () => t.game('act', 'useAt', bed[0], bed[1]));
      t.expect(r.cues.includes('plant'), `planting annuals plays the revived 'plant' cue (${r.cues})`);

      // Every new cue renders audibly and under 0.95 at full volume.
      const peaks = await t.page.evaluate(async () => {
        window.__FV = { volume: 1 }; const out = {};
        try { for (const n of ['raid', 'low', 'missed', 'gates', 'empty', 'tulip', 'tulipX', 'heart', 'hat', 'page', 'pageX', 'tick', 'plant', 'clink', 'drop', 'bird']) out[n] = (await window.__game.audioRender(n, 2, false, { seed: 8 })).peak; } finally { delete window.__FV; }
        return out;
      });
      for (const [n, p] of Object.entries(peaks)) t.expect(p > 0.001 && p < 0.95, `${n} renders audibly under 0.95 (${p})`);
    },
  },
];
