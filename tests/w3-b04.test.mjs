// Wave 3 Batch W3-B04 regression tests (WF-4 sonic information):
// - W4-S4-03: one 4-bus graph (sfx 0.72 / ui 0.58 / ambience 0.28 with a 367 Hz carve / music 0.24) -> 0.85 s synthetic
//   stereo reverb with per-zone sends -> 35 Hz HP -> compressor (-8 dB, knee 12, 12:1, 1 ms, 120 ms) -> tanh ceiling
//   (<= 0.92) -> master gain (volume * 0.75); spatial cues (x, y) are attenuated, low-passed and panned from the keeper;
//   ambience and music duck 6 dB under modals; a placed display piece sounds 'place' once, not twice.
// Every render is offline (OfflineAudioContext) and seeded; live checks spy on node factories and wait on game state.
import { garden, yd, standBy } from './helpers.mjs';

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
];
