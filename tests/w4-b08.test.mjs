// Wave 4 batch W4-B08 regression tests (WF-4 sonic_world_music).
// W4-P-N06: audio robustness on phones. The persistent capture-phase gesture guard (main.js: document pointerdown,
// pointerup and keydown -> audio.js unlock()) resumes a 'suspended' or iOS 'interrupted' context (a call, Siri, lock,
// another app) on the next gesture, keeps trying while iOS refuses, and is a no-op (no resume, no gain automation)
// while the context already is what the mute wants. Mute (Settings, Pause Sound button, N) glides the gain to 0 and
// suspends the context: the audio clock stands still, no bed or voice is built, the queued music phrase is cut, and
// unmuting brings the beds back with no stale notes before the next phrase. audioRender's offline graph ignores mute.
// The context's state is simulated by an init script (iOS 'interrupted' cannot be produced in Chromium); every wait
// is on game or audio-clock state, never on the wall clock.
import { garden, click } from './helpers.mjs';

// Spies installed before the game loads: a settable fake state on the live AudioContext, resume/suspend counters (a
// held resume rejects, as iOS does while a call is still on), gain-automation and node-creation counters, and the
// live master gain (the node connected to destination), whose .b.mus is the music bus.
function spies() {
  const B = BaseAudioContext.prototype, sd = Object.getOwnPropertyDescriptor(B, 'state');
  const W = window.__au = { fake: null, hold: false, ctx: null, master: null, resume: 0, suspend: 0, cancel: 0, made: 0 };
  Object.defineProperty(B, 'state', { configurable: true, get() { if (this instanceof AudioContext) { W.ctx = this; if (W.fake) return W.fake; } return sd.get.call(this); } });
  const AC = AudioContext.prototype, r = AC.resume, s = AC.suspend;
  AC.resume = function () { W.resume++; if (W.hold) return Promise.reject(new DOMException('interrupted', 'InvalidStateError')); W.fake = null; return r.call(this); };
  AC.suspend = function () { W.suspend++; return s.call(this); };
  const P = AudioParam.prototype, c = P.cancelScheduledValues;
  P.cancelScheduledValues = function (...a) { W.cancel++; return c.apply(this, a); };
  for (const k of ['createOscillator', 'createBufferSource', 'createGain']) { const f = B[k]; B[k] = function (...a) { if (this instanceof AudioContext) W.made++; return f.apply(this, a); }; }
  const cn = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...a) { if (!W.master && to && this.context instanceof AudioContext && to === this.context.destination) W.master = this; return cn.call(this, to, ...a); };
}
const ctxState = (t, want) => t.page.waitForFunction((w) => window.__game.getState().audioState === w, want, { timeout: 8000 }).then(() => true).catch(() => false);
const au = (t) => t.page.evaluate(() => { const { ctx, master, an, ...w } = window.__au; return w; });
const zero = (t) => t.page.evaluate(() => { const W = window.__au; W.resume = W.suspend = W.cancel = 0; });
const fake = (t, v, hold = false) => t.page.evaluate(([v, hold]) => { window.__au.fake = v; window.__au.hold = hold; }, [v, hold]);
const fire = (t, kinds) => t.page.evaluate((kinds) => { for (const k of kinds) document.dispatchEvent(new PointerEvent(k, { bubbles: true, pointerType: 'touch' })); }, kinds);
// Peak level on the live music bus over `sec` seconds of audio-clock time (an analyser tapped after the bus gain). The
// first 0.1 s is skipped so the analyser's 2048-sample window holds only audio rendered after the call.
const meter = (t, sec) => t.page.evaluate((sec) => new Promise((res) => {
  const W = window.__au, ac = W.ctx;
  if (!W.an) { W.an = ac.createAnalyser(); W.an.fftSize = 2048; W.master.b.mus.connect(W.an); const z = ac.createGain(); z.gain.value = 0; W.an.connect(z); z.connect(ac.destination); }
  const buf = new Float32Array(2048), from = ac.currentTime + 0.1, end = from + sec; let mx = 0, n = 0;
  const f = () => { if (ac.currentTime >= from) { W.an.getFloatTimeDomainData(buf); for (const v of buf) mx = Math.max(mx, Math.abs(v)); } if (ac.currentTime >= end || ++n > 3000) res({ mx: +mx.toFixed(5), frames: n, done: ac.currentTime >= end }); else requestAnimationFrame(f); };
  f();
}), sec);
const phraseStarted = (t) => t.page.waitForFunction(() => { const m = window.__game.getState().mix; return !!(m && m.mus && m.next > 9); }, null, { timeout: 20000 }).then(() => true).catch(() => false);

export const tests = [
  {
    name: 'W4-P-N06: the persistent gesture guard resumes a suspended or iOS-interrupted context on the next pointerdown/pointerup/keydown, retries while iOS refuses, and is a no-op while running or muted; Settings, Pause and N all mute by suspending',
    viewports: ['desktop', 'mobile'],
    initScript: spies,
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620, weather: 'clear' });
      t.equal((await t.state()).audioState, 'uninitialized', 'no AudioContext before a user gesture');
      if (t.viewport === 'mobile') await t.page.touchscreen.tap(5, 300); else await t.page.mouse.click(5, 300);
      t.expect(await ctxState(t, 'running'), 'the first gesture starts audio');

      // 1) Running and unmuted: 10 key presses and 10 pointerdown/pointerup pairs cost nothing.
      await zero(t);
      for (let i = 0; i < 10; i++) await t.page.keyboard.press('KeyZ');
      for (let i = 0; i < 10; i++) await fire(t, ['pointerdown', 'pointerup']);
      let a = await au(t);
      t.equal([a.resume, a.suspend, a.cancel], [0, 0, 0], `the guard is a no-op while running (resume ${a.resume}, suspend ${a.suspend}, gain automation ${a.cancel})`);

      // 2) iOS 'interrupted' (a call, Siri, lock): the next key press resumes it.
      await fake(t, 'interrupted');
      t.equal((await t.state()).audioState, 'interrupted', 'simulated interruption is visible to the game');
      await t.page.keyboard.press('KeyZ');
      t.expect(await ctxState(t, 'running'), 'a key press resumes an interrupted context');
      t.equal((await au(t)).resume, 1, 'exactly one resume for that press');

      // 3) While the call is still on, iOS refuses resume(): the guard keeps listening and the next tap (pointerup alone,
      // the touch event that carries the user activation) succeeds.
      await zero(t);
      await fake(t, 'interrupted', true);
      await fire(t, ['pointerdown']);
      t.equal([(await t.state()).audioState, (await au(t)).resume], ['interrupted', 1], 'a refused resume leaves the context interrupted');
      await fake(t, 'interrupted', false);
      await fire(t, ['pointerup']);
      t.expect(await ctxState(t, 'running'), 'the next tap (pointerup) resumes it');

      // 4) A real 'suspended' context resumes on the next real gesture.
      await t.page.evaluate(() => window.__au.ctx.suspend());
      t.expect(await ctxState(t, 'suspended'), 'context suspended');
      if (t.viewport === 'mobile') await t.page.touchscreen.tap(5, 300); else await t.page.keyboard.press('KeyZ');
      t.expect(await ctxState(t, 'running'), `a ${t.viewport === 'mobile' ? 'tap' : 'key press'} resumes a suspended context`);

      // 5) Settings mute suspends the context; gestures while muted (even after an interruption) never resume it.
      await t.game('scene', 'settings');
      await click(t, 'mute', 'on');
      t.expect(await ctxState(t, 'suspended'), 'Settings mute suspends the AudioContext');
      await zero(t);
      for (let i = 0; i < 5; i++) await t.page.keyboard.press('KeyZ');
      await fire(t, ['pointerdown', 'pointerup']);
      await fake(t, 'interrupted');
      await fire(t, ['pointerdown', 'pointerup']);
      await t.page.keyboard.press('KeyZ');
      a = await au(t);
      t.equal([a.resume, a.cancel], [0, 0], `muted: gestures never resume and cost nothing (resume ${a.resume}, gain automation ${a.cancel})`);
      await fake(t, null);
      t.equal((await t.state()).audioState, 'suspended', 'still suspended while muted');
      await click(t, 'mute', 'off');
      t.expect(await ctxState(t, 'running'), 'Settings unmute resumes');
      await t.game('act', 'closeAll');

      // 6) N and the Pause Sound button go through the same mute.
      await t.page.keyboard.press('KeyN');
      t.expect((await t.state()).settings.mute && await ctxState(t, 'suspended'), 'N mutes and suspends');
      await t.page.keyboard.press('KeyN');
      t.expect(!(await t.state()).settings.mute && await ctxState(t, 'running'), 'N unmutes and resumes');
      await t.game('scene', 'pause');
      await t.page.click('#screen [data-act="mute"]');
      t.expect((await t.state()).settings.mute && await ctxState(t, 'suspended'), 'Pause Sound: Muted suspends');
      await t.page.click('#screen [data-act="mute"]');
      t.expect(!(await t.state()).settings.mute && await ctxState(t, 'running'), 'Pause Sound: On resumes');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W4-P-N06: muted means a suspended context with no scheduler work; unmute brings no stale phrase notes, then music returns; offline renders ignore mute',
    viewports: ['desktop'],
    initScript: spies,
    async run(t) {
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620, weather: 'clear' });
      await t.page.mouse.click(5, 300);
      t.expect(await ctxState(t, 'running'), 'audio unlocked');
      t.expect(await phraseStarted(t), 'a spring phrase is scheduled');
      const on = await meter(t, 0.5);
      t.expect(on.done && on.mx > 1e-3, `the music bus carries the phrase (peak ${on.mx})`);

      // 1) Mute mid-phrase: the context suspends, the audio clock stands still and the schedulers build nothing.
      await t.game('scene', 'settings');
      await click(t, 'mute', 'on');
      t.expect(await ctxState(t, 'suspended'), 'mute suspends the AudioContext');
      const b = await t.page.evaluate(() => ({ made: window.__au.made, ticks: window.__game.getState().audioTicks, ct: window.__au.ctx.currentTime }));
      const ticked = await t.page.waitForFunction((k) => window.__game.getState().audioTicks >= k + 8, b.ticks, { timeout: 10000 }).then(() => true).catch(() => false);
      const e = await t.page.evaluate(() => ({ made: window.__au.made, ticks: window.__game.getState().audioTicks, ct: window.__au.ctx.currentTime, mix: window.__game.getState().mix }));
      t.expect(ticked, `the game kept calling audioTick while muted (${e.ticks - b.ticks} ticks)`);
      t.equal(e.made - b.made, 0, 'no bed, voice or gain is built while muted');
      t.equal(e.ct, b.ct, 'the audio clock stands still while muted (no rendering work)');
      t.equal(e.mix, { loops: 0 }, 'both ambience beds are stopped');

      // 2) Unmute: no note of the phrase cut by the mute plays; the beds come back and a new phrase starts later.
      await click(t, 'mute', 'off');
      t.expect(await ctxState(t, 'running'), 'unmute resumes the AudioContext');
      const after = await meter(t, 1.2);
      t.expect(after.done && after.mx < 1e-4, `no stale phrase notes in the first 1.2 s after unmute (music bus peak ${after.mx})`);
      await t.game('act', 'closeAll');
      t.expect(await t.page.waitForFunction(() => window.__game.getState().mix?.loops === 2, null, { timeout: 8000 }).then(() => true).catch(() => false), 'the 2 ambience beds return');
      t.expect(await phraseStarted(t), 'a new phrase is scheduled after unmute');
      const back = await meter(t, 0.6);
      t.expect(back.done && back.mx > 1e-3, `music plays again (peak ${back.mx})`);

      // 3) Offline renders while muted (and suspended) match renders with sound on, and never wake the live context.
      await t.game('scene', 'settings');
      await click(t, 'mute', 'on');
      t.expect(await ctxState(t, 'suspended'), 'muted again');
      const render = () => t.page.evaluate(async () => {
        window.__FV = { volume: 1 };
        const r = await window.__game.audioRender('quest+spring', 2, false, { seed: 5 });
        delete window.__FV;
        const d = await window.__game.audioRender('quest', 1, false, { seed: 5 });
        const s = window.__game.getState();
        return { peak: r.peak, rmsDb: r.rmsDb, phrases: r.built.events.phrases, dPeak: d.peak, dVol: d.built.volume, st: s.audioState, mute: s.settings.mute };
      });
      const muted = await render();
      t.expect(muted.mute && muted.peak > 0.01 && muted.dPeak > 0 && muted.dVol === 0.5, `muted: full-volume and default-volume renders are not silent (${JSON.stringify(muted)})`);
      t.equal(muted.st, 'suspended', 'rendering offline leaves the muted live context suspended');
      await click(t, 'mute', 'off');
      t.expect(await ctxState(t, 'running'), 'unmuted');
      const live = await render();
      t.equal([muted.peak, muted.rmsDb, muted.phrases, muted.dPeak], [live.peak, live.rmsDb, live.phrases, live.dPeak], 'the same seeded render muted and unmuted');
      await t.game('act', 'closeAll');
    },
  },
];
