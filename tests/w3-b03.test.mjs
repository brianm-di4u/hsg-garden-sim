// Wave 3 Batch W3-B03 regression tests (WF-4 sonic information):
// - W4-P-N05: live play() and offline audioRender() share one master chain (volume gain -> compressor limiter ->
//   soft-clip ceiling), so every cue and a deliberately overloaded stack stay under 0.95 at full volume.
// Every render is offline (OfflineAudioContext) and seeded where the cue has jitter; nothing waits on the wall clock.
import { garden } from './helpers.mjs';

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
];
