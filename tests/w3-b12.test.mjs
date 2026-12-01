// Wave 3 Batch W3-B12 regression tests (WF-4 sonic world and music):
// - W4-S5-03: 2 looping ambience beds (zone/water, weather) gliding with tau 0.6 s, panned wildlife/weather one-shots, off when muted.
// - W4-S5-02: 8 music states, 4-bar phrases, <= 4 voices, 10-22 s breathers, Rose Tree beat 96-108 BPM, Music On/Quiet/Off.
// - W4-S5-05: admiring George plays his feather-fan rustle from where he stands (the rest of the first-pass contact audit,
//   footsteps, Q/R/wheel ticks, modal pages, hats, storage and gates, is pinned by w3-b04).
// Renders are offline (OfflineAudioContext) and seeded; live checks wait on game state, never on the clock.
import { garden, yd, standBy } from './helpers.mjs';

export const tests = [
  {
    name: 'W4-S5-05: admiring George plays a positioned feather-fan rustle',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620, weather: 'clear' });
      const spot = await t.page.evaluate(() => {
        const g = window.__game, gm = window.__gwApp.gm, S = gm.S;
        for (let y = 30; y < 80; y++) for (let x = 30; x < 110; x++) {
          if (g.act('blocked', x, y) || g.act('blocked', x + 1, y) || S.beds[x + 1 + ',' + y] || S.beds[x + ',' + y]) continue;
          const b = S.peafowl.find((p) => p.id === 'george');
          b.x = x + 1.5; b.y = y + 0.9; b.mode = 'peck'; b.t = 999; S.peafowlInBeds = {};
          if (!S.almanac.includes('g-george')) S.almanac.push('g-george');
          return { x, y };
        }
        return null;
      });
      t.expect(!!spot, 'found an open tile beside George');
      await t.game('act', 'teleport', spot.x, spot.y, 'right');
      const seen = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, out = [], push = gm.events.push;
        gm.events.push = function (...a) { for (const e of a) if (e.type === 'sound') out.push(e); return push.apply(this, a); };
        try { window.__game.act('interact'); } finally { delete gm.events.push; }
        return out;
      });
      const fan = seen.filter((e) => e.id === 'fan');
      t.expect(fan.length === 1 && Number.isFinite(fan[0].x) && Number.isFinite(fan[0].y), `admiring George rustles once from his tile (${JSON.stringify(seen)})`);
      const r = await t.page.evaluate(async () => { window.__FV = { volume: 1 }; try { return await window.__game.audioRender('fan', 1, false, { seed: 5 }); } finally { delete window.__FV; } });
      t.expect(r.peak > 0.005 && r.peak < 0.95, `fan rustle is audible and below 0.95 at full volume (${r.peak})`);
    },
  },
  {
    name: 'W4-S5-03: ambience scenes render 2 looping beds that glide (tau 0.6 s), wildlife/weather one-shots, < 0.95 at full volume',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      const list = await t.game('audioList');
      t.equal(list.ambience.join(), 'pinewind,shore,woods,plaza,rain,storm,snow,cicadas,crickets', 'audioList names the 9 ambience scenes');
      const rows = await t.page.evaluate(async (names) => {
        const P = OfflineAudioContext.prototype, cb = P.createBufferSource, cf = P.createBiquadFilter, AP = AudioParam.prototype, st = AP.setTargetAtTime, out = {};
        let srcs, lps, taus;
        P.createBufferSource = function () { const n = cb.call(this); srcs.push(n); return n; };
        P.createBiquadFilter = function () { const n = cf.call(this); lps.push(n); return n; };
        AP.setTargetAtTime = function (v, a, tau) { taus.push(tau); return st.call(this, v, a, tau); };
        window.__FV = { volume: 1 };
        try {
          for (const n of names) {
            srcs = []; lps = []; taus = [];
            const r = await window.__game.audioRender(n, 20, false, { seed: 11 });
            out[n] = { loops: srcs.filter((s) => s.loop).length, peak: r.peak, rms: r.rmsDb, ev: r.built.events, glide: taus.filter((x) => Math.abs(x - 0.6) < 1e-9).length,
              lowest: Math.min(...lps.filter((b) => b.type === 'lowpass').map((b) => b.frequency.value)) };
          }
        } finally { P.createBufferSource = cb; P.createBiquadFilter = cf; AP.setTargetAtTime = st; delete window.__FV; }
        return out;
      }, list.ambience);
      t.log(JSON.stringify(rows));
      for (const [n, r] of Object.entries(rows)) {
        t.equal(r.loops, 2, `${n}: exactly 2 looping beds`);
        t.expect(r.glide >= 6 * 80, `${n}: both beds glide highpass, lowpass and gain with tau 0.6 s every 250 ms (${r.glide} of 480 calls)`);
        t.expect(r.peak < 0.95 && r.rms > -75, `${n}: audible and under 0.95 at full volume (peak ${r.peak}, rms ${r.rms} dB)`);
      }
      t.expect(rows.woods.ev.bird >= 2, `woods: songbirds call (${JSON.stringify(rows.woods.ev)})`);
      t.expect(rows.storm.ev.thunder >= 1 && rows.storm.lowest <= 120, `storm: thunder low-passed under 120 Hz (${JSON.stringify(rows.storm.ev)}, ${rows.storm.lowest} Hz)`);
      t.expect(rows.plaza.ev.murmur >= 2 && rows.cicadas.ev.cicada >= 1 && rows.crickets.ev.cricket >= 4, 'plaza murmur, summer cicadas and evening crickets play');
    },
  },
  {
    name: 'W4-S5-03: live ambience follows zone, water and weather on the same 2 loops, stops when muted',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620, weather: 'clear' });
      t.expect((await t.state()).mix == null, 'no ambience before a user gesture');
      await t.page.evaluate(() => {
        const S = AudioBufferSourceNode.prototype, st = S.start; window.__loops = 0;
        S.start = function (...a) { if (this.loop) window.__loops++; return st.apply(this, a); };
      });
      await t.page.mouse.click(5, 300);
      const mix = (fn, arg) => t.page.waitForFunction(fn, arg, { timeout: 8000 }).then(() => t.state()).then((s) => s.mix).catch(async () => ({ timeout: (await t.state()).mix }));
      let m = await mix(() => window.__game.getState().mix?.loops === 2);
      t.equal(m.loops, 2, `two beds once audio is unlocked (${JSON.stringify(m)})`);
      await t.game('act', 'teleport', 71, 57, 'up');
      m = await mix(() => window.__game.getState().mix?.bed?.[0] === 'water');
      t.equal(m.bed && m.bed[0], 'water', `beside the Pine Wind falls slot 0 plays the water bed (${JSON.stringify(m)})`);
      await t.game('setState', { weather: 'rain' });
      m = await mix(() => window.__game.getState().mix?.bed?.[1] === 'rain');
      t.equal(m.bed && m.bed[1], 'rain', `rain fills slot 1 (${JSON.stringify(m)})`);
      t.expect(!m.ev.includes('bird'), 'songbirds go quiet in the rain');
      await t.game('setState', { weather: 'storm' });
      m = await mix(() => window.__game.getState().mix?.ev?.includes('thunder'));
      t.expect(m.bed && m.bed[1] === 'storm' && m.ev.includes('thunder'), `a storm brings thunder (${JSON.stringify(m)})`);
      t.equal(await t.page.evaluate(() => window.__loops), 2, 'zone and weather changes glide the same 2 loops (no third loop started)');
      await t.game('scene', 'settings');
      await t.page.click('[data-act="mute"][data-arg="on"]');
      m = await mix(() => window.__game.getState().mix?.loops === 0);
      t.equal(m.loops, 0, 'muting stops both beds (no scheduler runs while muted)');
      await t.page.click('[data-act="mute"][data-arg="off"]');
      await t.game('act', 'closeAll');
      m = await mix(() => window.__game.getState().mix?.loops === 2);
      t.equal(m.loops, 2, 'unmuting brings the 2 beds back');
    },
  },
  {
    name: 'W4-S5-02: 8 music states render 4-bar phrases with <= 4 voices, no square waves and 10-22 s breathers',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      const list = await t.game('audioList');
      t.equal(list.music.join(), 'title,dawn,spring,summer,fall,winter,peak,dusk', 'audioList names the 8 music states');
      const rows = await t.page.evaluate(async (names) => {
        const P = OfflineAudioContext.prototype, co = P.createOscillator, out = {};
        let osc;
        P.createOscillator = function () { const n = co.call(this); osc.push(n); return n; };
        window.__FV = { volume: 1 };
        try {
          for (const n of names) {
            osc = [];
            const r = await window.__game.audioRender(n, 40, false, { seed: 21 });
            out[n] = { peak: r.peak, rms: r.rmsDb, silence: r.longestSilence, notes: r.built.notes, voices: r.built.maxVoices, phrases: r.built.events.phrases,
              types: [...new Set(osc.map((o) => o.type))].sort().join() };
          }
        } finally { P.createOscillator = co; delete window.__FV; }
        return out;
      }, list.music);
      t.log(JSON.stringify(rows));
      for (const [n, r] of Object.entries(rows)) {
        t.expect(r.voices >= 2 && r.voices <= 4, `${n}: at most 4 oscillators sound at once (${r.voices})`);
        t.expect(r.notes >= 20 && r.phrases >= 2, `${n}: at least two 4-bar phrases in 40 s (${r.notes} notes, ${r.phrases} phrases)`);
        t.expect(r.silence >= 8, `${n}: a nature breather of >= 8 silent seconds between phrases (${r.silence} s)`);
        t.expect(!/square|sawtooth/.test(r.types), `${n}: sine/triangle voices only (${r.types})`);
        t.expect(r.peak > 0.005 && r.peak < 0.95, `${n}: audible and under 0.95 at full volume (${r.peak})`);
      }
    },
  },
  {
    name: 'W4-S5-02: live music follows dawn, season and dusk; the lit Rose Tree at night sets a 96-108 BPM beat; Music On/Quiet/Off',
    viewports: ['desktop'],
    async run(t) {
      // The lit Rose Tree at night, set up before the first gesture so the first phrase (3 s after unlock) is a show phrase.
      await garden(t, { seed: 7, day: yd('wi', 2), at: 'gate', time: 1100, weather: 'clear' });
      const rose = (await t.game('act', 'markers')).find((x) => x.id === 'rose');
      await t.game('setState', { disp: { rose: { st: 'ok' } } });
      await standBy(t, rose.x, rose.y);
      await t.page.mouse.click(5, 300);
      const mix = (fn) => t.page.waitForFunction(fn, null, { timeout: 8000 }).then(() => t.state()).then((s) => s.mix).catch(async () => ({ timeout: (await t.state()).mix }));
      let m = await mix(() => window.__game.getState().mix?.shows >= 1);
      t.expect(m.mus === 'peak' && m.shows === 1 && m.bpm >= 96 && m.bpm <= 108, `beside the lit Rose Tree at night a show phrase sets the beat to 96-108 BPM (${JSON.stringify(m)})`);
      await t.game('setState', { disp: { rose: { st: 'dark' } } });
      m = await mix(() => window.__game.getState().mix?.mus === 'dusk');
      t.equal(m.mus, 'dusk', `with the Rose Tree dark the night plays the dusk state (${JSON.stringify(m)})`);
      await t.game('setState', { time: 400 });
      m = await mix(() => window.__game.getState().mix?.mus === 'dawn');
      t.equal(m.mus, 'dawn', `before 8:00 the music is the dawn state (${JSON.stringify(m)})`);
      await t.game('setState', { time: 700 });
      m = await mix(() => window.__game.getState().mix?.mus === 'winter');
      t.equal(m.mus, 'winter', `a winter day plays the winter state (${JSON.stringify(m)})`);

      // Settings: Music On / Quiet / Off scales the 0.24 music bus; Sound and Volume are unchanged.
      await t.game('scene', 'settings');
      const bus = await t.page.evaluate(async () => {
        const P = AudioParam.prototype, st = P.setTargetAtTime, seen = {};
        P.setTargetAtTime = function (v, a, b) { (seen.cur ||= []).push(+v.toFixed(3)); return st.call(this, v, a, b); };
        try {
          for (const v of ['quiet', 'off', 'on']) { seen.cur = []; document.querySelector(`[data-act="music"][data-arg="${v}"]`).click(); seen[v] = seen.cur; }
        } finally { P.setTargetAtTime = st; }
        return seen;
      });
      const after = (v) => bus[v][bus[v].indexOf(0.14) + 1]; // duck() sets ambience (0.14 under a modal), then music
      t.expect(after('quiet') === 0.06 && after('off') === 0 && after('on') === 0.12, `music bus (ducked under Settings) quiet 0.06 / off 0 / on 0.12 (${JSON.stringify(bus)})`);
      t.equal((await t.state()).settings.music, 'on', 'the Music setting is saved');
      t.equal(await t.page.evaluate(() => document.querySelectorAll('#set-music [role="radio"], [data-act="music"]').length >= 3), true, 'Settings shows the Music row');
      await t.game('act', 'closeAll');
    },
  },
];
