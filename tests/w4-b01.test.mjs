// Wave 4 batch W4-B01 regression tests (WF-1 mechanics/tone unity).
// W1-P-N05: tulip bulbs are stocked and planted only in D.EVENTS.tulipPlanting (wi 11..19, the January closure,
// fact g-tulip-january), not from wi 1 while the Holiday Lights gates are open.
// W1-S5-05: the saw ladder. A privet's hp is its plant health (80-99), so it used to take ~90 cuts; it now counts as
// 2 cuts like a storm limb (an ice limb is 3). Pruning saw 1 cut a swing, chainsaw 2, Tier-3 chainsaw clears any limb
// or privet in one swing for 2 energy instead of 3. (Tier-3 blower cone, mower, pole pruner and hose: tests/w2-b09.)
import { garden, yd, useOn, standBy } from './helpers.mjs';

const firstBed = (t) => t.page.evaluate(() => { const gm = window.__gwApp.gm; return gm.tulipTiles.map((k) => k.split(',').map(Number)).find(([x, y]) => !gm.S.beds[x + ',' + y] && !window.__game.act('blocked', x, y + 1)); });

export const tests = [
  {
    name: 'W1-P-N05: tulip bulbs are stocked and planted only in the January closure (wi 11..19)',
    viewports: ['desktop'],
    async run(t) {
      const CLOSED_MSG = 'Tulips are planted in January, while the garden is closed.';
      for (const [label, day, open] of [['wi 1', yd('wi', 1), false], ['wi 10', yd('wi', 10), false], ['wi 11', yd('wi', 11), true], ['wi 19', yd('wi', 19), true], ['wi 20', yd('wi', 20), false]]) {
        await garden(t, { seed: 7, day, at: 'gate', time: 600, weather: 'clear' });
        const [x, y] = await firstBed(t);
        const color = await t.game('act', 'design', x, y);
        // The Greenhouse bench offers bulbs only inside the planting window.
        const took = await t.game('act', 'supply', 'bulb:' + color, 2);
        t.equal(!!took, open, `${label}: the Greenhouse bench ${open ? 'offers' : 'does not offer'} tulip bulbs`);
        // A player already holding bulbs (an older save, or a Pack kept from January) can plant only inside the window.
        if (!took) await t.game('act', 'fill', [['bulb:' + color, 2]]);
        const s = await useOn(t, 'bulb:' + color, x, y);
        t.equal(s.counts.beds, open ? 1 : 0, `${label}: a bulb ${open ? 'goes in' : 'does not go in'} the string-line bed`);
        const held = s.inv.filter((i) => i.id === 'bulb:' + color).reduce((n, i) => n + i.n, 0);
        t.equal(held, open ? 1 : 2, `${label}: ${open ? 'one bulb crate used' : 'the bulbs stay in the Pack'}`);
        if (!open) t.expect(s.toasts.includes(CLOSED_MSG), `${label}: the toast says "${CLOSED_MSG}" (${JSON.stringify(s.toasts.slice(-2))})`);
      }
    },
  },
  {
    name: 'W1-S5-05: saw ladder: privet counts as 2 cuts, chainsaw 1 swing, Tier-3 chainsaw clears anything in 1 swing for 2 energy',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('sp', 22), at: 'gate', time: 620, weather: 'clear' });
      await t.game('setState', { objs: { '90,52': { t: 'limb', hp: 2 } } });
      await standBy(t, 90, 52);
      await t.game('act', 'selectItem', 'saw');
      // Swing until the target is gone (at most 12 swings); returns [swings, energy spent per swing].
      const clear = async (tier, obj) => {
        await t.game('setState', { tier, energy: 100, weather: 'clear', objs: { '90,52': obj } });
        const spent = [];
        for (let i = 0; i < 12 && (await t.game('act', 'objAt', 90, 52)); i++) {
          const e0 = (await t.state()).energy;
          await t.game('act', 'useAt', 90, 52);
          spent.push(+(e0 - (await t.state()).energy).toFixed(2));
        }
        return { swings: spent.length, spent: [...new Set(spent)], gone: !(await t.game('act', 'objAt', 90, 52)) };
      };
      const privet = () => ({ t: 'plant', k: 'privet', c: 0, hp: 90 });
      const want = {
        1: { privet: 2, limb: 2, ice: 3, energy: 3 },
        2: { privet: 1, limb: 1, ice: 2, energy: 3 },
        3: { privet: 1, limb: 1, ice: 1, energy: 2 },
      };
      for (const tier of [1, 2, 3]) {
        const w = want[tier];
        for (const [name, obj] of [['privet', privet()], ['limb', { t: 'limb', hp: 2 }], ['ice', { t: 'limb', hp: 3 }]]) {
          const r = await clear(tier, obj);
          t.expect(r.gone && r.swings === w[name], `Tier ${tier}: a ${name === 'ice' ? 'ice-storm limb' : name} clears in ${w[name]} swing(s) (${JSON.stringify(r)})`);
          t.equal(r.spent, [w.energy], `Tier ${tier}: each saw swing on a ${name} costs ${w.energy} energy`);
        }
      }
      // The Tier-3 cost is checked before anything changes: below 2 energy nothing happens, at 2 the limb comes out.
      await t.game('setState', { tier: 3, energy: 1.5, objs: { '90,52': { t: 'limb', hp: 2 } } });
      await t.game('act', 'useAt', 90, 52);
      let s = await t.state();
      t.expect(s.energy === 1.5 && (await t.game('act', 'objAt', 90, 52))?.hp === 2, `Tier-3 chainsaw at 1.5 energy changes nothing (energy ${s.energy})`);
      await t.game('setState', { energy: 2 });
      await t.game('act', 'useAt', 90, 52);
      s = await t.state();
      t.expect(s.energy === 0 && !(await t.game('act', 'objAt', 90, 52)), `Tier-3 chainsaw at exactly 2 energy clears the limb (energy ${s.energy})`);
      // A storm still adds its half point on top of the Tier-3 cost.
      await t.game('setState', { tier: 3, energy: 100, weather: 'storm', objs: { '90,52': { t: 'limb', hp: 2 } } });
      await t.game('act', 'useAt', 90, 52);
      t.equal(+(100 - (await t.state()).energy).toFixed(2), 2.5, 'Tier-3 chainsaw in a storm costs 2.5 energy (storm +0.5 stays)');
    },
  },
];
