// Wave 3 Batch W3-B12 regression tests (WF-4 sonic world and music):
// - W4-S5-05: admiring George plays his feather-fan rustle from where he stands (the rest of the first-pass contact audit,
//   footsteps, Q/R/wheel ticks, modal pages, hats, storage and gates, is pinned by w3-b04).
// Renders are offline (OfflineAudioContext) and seeded; live checks wait on game state, never on the clock.
import { garden } from './helpers.mjs';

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
];
