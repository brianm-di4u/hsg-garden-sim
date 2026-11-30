// Wave 4 batch W4-B01 regression tests (WF-1 mechanics/tone unity).
// W1-P-N05: tulip bulbs are stocked and planted only in D.EVENTS.tulipPlanting (wi 11..19, the January closure,
// fact g-tulip-january), not from wi 1 while the Holiday Lights gates are open.
import { garden, yd, useOn } from './helpers.mjs';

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
];
