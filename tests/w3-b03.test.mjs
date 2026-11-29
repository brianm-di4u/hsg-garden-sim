// Wave 3 Batch W3-B03 regression tests (WF-4 sonic information):
// - W4-P-N05: live play() and offline audioRender() share one master chain (volume gain -> compressor limiter ->
//   soft-clip ceiling), so every cue and a deliberately overloaded stack stay under 0.95 at full volume.
// - W4-S4-02: pooled noise, ramped ADSR onsets, filtered voices, seeded anti-repetition jitter.
// - W4-P-N03: no generic click on top of an action's own sound, a tap after volume/unmute, a distinct pass-out cue,
//   and George's shoo order paid through orders.complete() (chime, rate bonus, all-done).
// Every render is offline (OfflineAudioContext) and seeded where the cue has jitter; nothing waits on the wall clock.
import { garden, standBy, click } from './helpers.mjs';

// The cues the game asked for during fn() (compact().audioLog keeps the last 16, audioCalls counts them all).
const cuesDuring = async (t, fn) => {
  const b = await t.state(); await fn(); const a = await t.state();
  const n = a.audioCalls - b.audioCalls;
  return { cues: n > 0 ? a.audioLog.slice(-n) : [], played: a.audioPlayed - b.audioPlayed, ctx: a.audioState };
};

const render = (t, name, secs, opts) => t.page.evaluate(async ([n, s, o]) => {
  window.__FV = { volume: 1 };
  try { return await window.__game.audioRender(n, s, false, o); } finally { delete window.__FV; }
}, [name, secs, opts || {}]);

export const tests = [
  {
    name: 'W4-P-N05: shared limiter + soft-clip master chain keeps every cue and an overloaded stack under 0.95 at full volume',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      const list = await t.game('audioList');
      t.expect(list && Array.isArray(list.music) && Array.isArray(list.ambience) && Array.isArray(list.sfx), 'audioList() keeps the { music, ambience, sfx } shape (CD-WF4-08)');
      let worst = { name: null, peak: 0 };
      for (const n of list.sfx) {
        const r = await render(t, n, 2, { seed: 5 });
        t.expect(r.peak > 0.001, `${n} renders audibly (${r.peak})`);
        if (r.peak > worst.peak) worst = { name: n, peak: r.peak };
      }
      t.expect(worst.peak < 0.95, `loudest single cue at full volume stays under 0.95 (${worst.name} ${worst.peak})`);
      // Sixty stacked hits sum far past 1.0 before the master chain; the limiter and ceiling must hold them.
      const stack = Array.from({ length: 20 }, () => 'chop+till+quest').join('+');
      const s = await render(t, stack, 1, { seed: 9 });
      t.expect(s.peak > 0.5, `overloaded stack really drives the master chain (${s.peak})`);
      t.expect(s.peak < 0.95, `overloaded stack is caught by the limiter and soft-clip ceiling (${s.peak})`);
      t.expect(Array.isArray(s.built.cues) && s.built.cues.length === 60, 'built.cues lists every stacked cue');
    },
  },
  {
    name: 'W4-S4-02: pooled noise, ramped ADSR onsets, filtered voices and seeded anti-repetition jitter',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      // 1) Anti-repetition: recurring cues differ from strike to strike; the same seed renders the same bytes.
      for (const n of ['chop', 'pickup', 'click', 'snip', 'coin', 'till', 'swish', 'eat']) {
        const peaks = [];
        for (let k = 0; k < 6; k++) peaks.push((await render(t, n, 1, { seed: 40 + k })).peak);
        t.expect(new Set(peaks).size >= 4, `${n} varies between strikes (${peaks.join(', ')})`);
      }
      const a = await render(t, 'chop+quest@0.1', 1, { seed: 77 }), b = await render(t, 'chop+quest@0.1', 1, { seed: 77 });
      t.expect(a.peak === b.peak && a.rmsDb === b.rmsDb, `a seeded render repeats exactly (${a.peak} / ${b.peak})`);

      // 2) No 0 ms onsets: in the first millisecond after a cue starts it reaches well under its peak.
      const onsets = await t.page.evaluate(async (names) => {
        window.__FV = { volume: 1 }; const out = {};
        for (const n of names) {
          const r = await window.__game.audioRender(n, 0.6, true, { seed: 3 });
          const bin = atob(r.wav), dv = new DataView(Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer);
          const L = []; for (let i = 44; i + 1 < bin.length; i += 4) L.push(Math.abs(dv.getInt16(i, true)) / 32767);
          const peak = Math.max(...L), on = L.findIndex((x) => x > peak * 0.02);
          out[n] = +(Math.max(...L.slice(on, on + 22)) / peak).toFixed(3); // 22 samples = 1 ms at 22,050 Hz
        }
        delete window.__FV; return out;
      }, ['till', 'water', 'splash', 'chop', 'swish', 'mow', 'snip', 'eat', 'click']);
      for (const [n, k] of Object.entries(onsets)) t.expect(k < 0.6, `${n} ramps in (first 1 ms reaches ${k} of its peak)`);

      // 3) Live play: one noise pool per AudioContext, however many cues fire.
      await t.page.mouse.click(5, 300);
      const live = await t.page.evaluate(() => {
        const g = window.__game, before = g.getState().audioPlayed;
        for (let i = 0; i < 8; i++) { g.setState({ litter: { [`${90 + i},50`]: 'litter' } }); g.act('teleport', 90 + i, 51, 'up'); g.act('selectItem', 'grabber'); g.act('useAt', 90 + i, 50); }
        const s = g.getState(); return { played: s.audioPlayed - before, pools: s.audioPools, ctx: s.audioState };
      });
      t.expect(live.played >= 8, `live cues played (${live.played}, context ${live.ctx})`);
      t.equal(live.pools, 1, 'noise buffers are baked once per AudioContext, not per trigger');
    },
  },
  {
    name: 'W4-P-N03: no click on top of action sounds, tap after volume/unmute, pass-out cue, George shoo pays through orders.complete()',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 700, money: 200 });
      await t.page.mouse.click(5, 300);
      // 1) Buying at the cafe sounds the coin only; a plain UI button still clicks.
      await t.game('scene', 'shop');
      let r = await cuesDuring(t, () => click(t, 'buy', 'cafe|sandwich|1'));
      t.expect(r.cues.includes('coin') && !r.cues.includes('click'), `buy plays its coin without a stacked click (${r.cues})`);
      r = await cuesDuring(t, () => click(t, 'close'));
      t.equal(r.cues.join(), 'click', 'a button with no sound of its own still clicks');
      // 2) Volume and unmute confirm with the cedar tap, after the new level is applied.
      await t.game('scene', 'settings');
      r = await cuesDuring(t, () => click(t, 'vol', '0.25'));
      t.equal(r.cues.join(), 'tap', 'a volume change confirms with one tap (no arcade coin, no click)');
      r = await cuesDuring(t, () => click(t, 'mute', 'on'));
      t.expect(!r.cues.includes('tap') && r.played === 0, `muting is silent (${r.cues}, played ${r.played})`);
      r = await cuesDuring(t, () => click(t, 'mute', 'off'));
      t.equal(r.cues.join(), 'tap', 'unmuting confirms with one tap');
      if (r.ctx === 'running') t.expect(r.played >= 1, `the unmute tap is heard (played ${r.played})`);
      else t.log(`AudioContext ${r.ctx}: unmute tap requested with wake, not measured live`);
      await click(t, 'vol', '0.5');
      await t.game('act', 'closeAll');

      // 3) Passing out at 2:00 AM plays the weary descent, not the bedtime lullaby; a normal clock-out keeps the lullaby.
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 700 });
      await t.game('setState', { time: 1559 });
      const tpm = (await t.state()).ticksPerMin;
      r = await cuesDuring(t, () => t.game('step', tpm + 1));
      t.expect(r.cues.includes('passout') && !r.cues.includes('sleep'), `2:00 AM pass-out plays its own cue (${r.cues})`);
      await garden(t, { seed: 7, day: 4, at: 'gate', time: 1300 });
      r = await cuesDuring(t, () => t.game('act', 'sleep'));
      t.expect(r.cues.includes('sleep') && !r.cues.includes('passout'), `clocking out keeps the lullaby (${r.cues})`);

      // 4) Shooing George off the tulips completes his order through orders.complete().
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 700 });
      const before = await t.page.evaluate(() => {
        const S = window.__gwApp.gm.S, b = S.peafowl.find((x) => x.id === 'george');
        b.mode = 'walk'; b.t = 0; S.visitors = []; S.peafowlInBeds = { george: true };
        S.orders = [{ id: 'peafowl:george', type: 'peafowl', zone: null, n: 1, prog: 0, done: false, pay: 6, title: 'Shoo George out of the tulip beds', unit: 'bird', bird: 'george', spawnedAt: S.time }];
        return { x: Math.round(b.x - 0.5), y: Math.round(b.y - 0.9), money: S.money, earned: S.earned, bonus: S.rateBonus };
      });
      await standBy(t, before.x, before.y);
      r = await cuesDuring(t, () => t.game('act', 'useAt', before.x, before.y));
      const after = await t.page.evaluate(() => { const S = window.__gwApp.gm.S; return { done: S.orders[0].done, money: S.money, earned: S.earned, bonus: S.rateBonus }; });
      const s = await t.state();
      t.expect(after.done, 'George shoo order is done');
      t.equal(after.money - before.money, 6, 'shoo order pays $6 once');
      t.equal(after.earned - before.earned, 6, 'shoo pay counts toward earnings like every other order');
      t.equal(after.bonus - before.bonus, 6, 'order (+2) and all-done board (+4) rate bonuses apply');
      t.expect(r.cues.includes('quest') && r.cues.includes('peacock'), `order chime and George's call both sound (${r.cues})`);
      t.expect(s.toasts.some((x) => /Every order on the board is done/.test(x)), 'all-done board celebration fires');
    },
  },
  {
    name: 'W4-S4-02: no raw square or unfiltered sawtooth voice in the cue table',
    node: true,
    async run(t) {
      const fs = await import('node:fs');
      const src = fs.readFileSync(new URL('../src/js/audio.js', import.meta.url), 'utf8');
      t.expect(!/'square'/.test(src), 'no square-wave voices remain');
      const saws = src.match(/\{[^{}]*w:'sawtooth'[^{}]*\}/g) || [];
      t.expect(saws.length > 0 && saws.every((v) => /\b(lp|bp):/.test(v)), `every sawtooth voice is low-passed or band-passed (${saws.length})`);
      t.expect(/w!=='sine'&&!o\.lp&&!o\.bp\)o=\{\.\.\.o,lp:/.test(src), 'the voice primitive low-passes any non-sine oscillator left unfiltered');
      t.expect(/setGain\(mute\?0:v\*TRIM,true\)/.test(src), 'W4-P-N03: volume and mute changes glide the master gain (setTargetAtTime) instead of snapping it');
    },
  },
];
