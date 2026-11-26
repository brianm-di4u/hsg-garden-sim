// Wave 1 Batch W1-B01 regressions: atomic energy pre-check (W1-S2-01) and closing visitor rating (W1-P-N01).
import { garden, yd, useOn } from './helpers.mjs';

const invQty = (s, id) => s.inv.filter((i) => i.id === id).reduce((a, i) => a + i.n, 0);
const firstBed = (t, filter = 'empty') => t.page.evaluate((f) => {
  const gm = window.__gwApp.gm;
  return gm.tulipTiles.map((k) => k.split(',').map(Number)).find(([x, y]) => (f === 'empty' ? !gm.S.beds[x + ',' + y] : !!gm.S.beds[x + ',' + y]) && !window.__game.act('blocked', x, y + 1));
}, filter);

export const tests = [
  {
    name: 'W1-S2-01: zero energy blocks all paid work with zero mutations, order progress, or item duplication',
    viewports: ['desktop'],
    async run(t) {
      // 1) Tools + pine straw mulch at energy 0.
      await garden(t, { day: 3, at: 'gate', time: 600 });
      await t.game('setState', {
        energy: 0,
        litter: { '88,50': 'litter' },
        weeds: { '88,53': 2 },
        leaves: { '86,50': 2 },
        grass: { '62,42': 3 },
        objs: { '90,52': { t: 'limb', hp: 2 } },
        orders: [
          { id: 'weed:welcome', type: 'weed', zone: 'welcome', n: 1, prog: 0, done: false, pay: 8, title: 'Weed · test', unit: 'tiles' },
          { id: 'rake:welcome', type: 'rake', zone: 'welcome', n: 1, prog: 0, done: false, pay: 8, title: 'Rake · test', unit: 'tiles' },
          { id: 'mow:lawn', type: 'mow', zone: 'lawn', n: 1, prog: 0, done: false, pay: 8, title: 'Mow · test', unit: 'tiles' },
          { id: 'mulch:welcome', type: 'mulch', zone: 'welcome', n: 1, prog: 0, done: false, pay: 8, title: 'Mulch · test', unit: 'bed tiles' },
          { id: 'debris', type: 'debris', zone: null, n: 1, prog: 0, done: false, pay: 12, title: 'Debris · test', unit: 'limbs' },
          { id: 'water', type: 'water', zone: null, n: 1, prog: 0, done: false, pay: 8, title: 'Water · test', unit: 'plants' },
        ],
      });
      await t.page.evaluate(() => { window.__gwApp.gm.S.mulch['89,53'] = -100; });
      const m0 = (await t.state()).money;

      // Weed (trowel, cost 1)
      let s = await useOn(t, 'trowel', 88, 53);
      t.equal(s.counts.weeds, 1, 'weed not pulled at 0 energy');
      t.equal(s.orders.find((o) => o.type === 'weed').prog, 0, 'weed order stays at 0');
      t.equal(s.energy, 0, 'energy stays 0');
      t.expect(s.toasts.some((x) => /Too tired/.test(x)), 'too tired toast shown');

      // Rake (cost 1)
      s = await useOn(t, 'rake', 86, 50);
      t.equal(s.counts.leaves, 1, 'leaves not raked at 0 energy');
      t.equal(s.orders.find((o) => o.type === 'rake').prog, 0, 'rake order stays at 0');

      // Mow (cost 1)
      s = await useOn(t, 'mower', 62, 42);
      t.equal(s.counts.grass, 1, 'lawn not mown at 0 energy');
      t.equal(s.orders.find((o) => o.type === 'mow').prog, 0, 'mow order stays at 0');

      // Mulch (straw, cost 1)
      const strawBefore = invQty(s, 'straw');
      s = await useOn(t, 'straw', 89, 53);
      t.equal(await t.page.evaluate(() => window.__gwApp.gm.S.mulch['89,53']), -100, 'bed mulch not updated at 0 energy');
      t.equal(invQty(s, 'straw'), strawBefore, 'pine straw stack unchanged');
      t.equal(s.orders.find((o) => o.type === 'mulch').prog, 0, 'mulch order stays at 0');

      // Watering can on thirsty plant (cost 1)
      const thirsty = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const hit = Object.entries(gm.S.objs).find(([k, o]) => o.t === 'plant' && (o.k === 'hydrangea' || o.k === 'rose' || o.k === 'bonsai') && !window.__game.act('blocked', +k.split(',')[0], +k.split(',')[1] + 1));
        if (!hit) return null;
        hit[1].hp = 40;
        return hit[0].split(',').map(Number);
      });
      t.expect(!!thirsty, 'found a thirsty plant');
      const canBefore = (await t.state()).can;
      s = await useOn(t, 'can', thirsty[0], thirsty[1]);
      t.equal(s.can, canBefore, 'watering can charge unchanged at 0 energy');
      t.equal((await t.game('act', 'objAt', thirsty[0], thirsty[1])).hp, 40, 'plant hp unchanged at 0 energy');
      t.equal(await t.page.evaluate(([x, y]) => !!window.__gwApp.gm.S.watered[x + ',' + y], thirsty), false, 'tile not marked watered');
      t.equal(s.orders.find((o) => o.type === 'water').prog, 0, 'water order stays at 0');

      // Saw (cost 3) at energy = 2 (below cost 3)
      await t.game('setState', { energy: 2 });
      s = await useOn(t, 'saw', 90, 52);
      t.equal((await t.game('act', 'objAt', 90, 52)).hp, 2, 'limb hp unchanged when energy < saw cost (3)');
      t.equal(s.energy, 2, 'energy unchanged when below saw cost');
      t.equal(s.orders.find((o) => o.type === 'debris').prog, 0, 'debris order stays at 0');

      // Grabber (cost 0) still works at 0 energy
      await t.game('setState', { energy: 0 });
      s = await useOn(t, 'grabber', 88, 50);
      t.equal(s.counts.litter, 0, 'free litter grabber (cost 0) still works at 0 energy');
      t.equal(s.money, m0, 'no unpaid order payout leaked');

      // 2) Pruners (cost 2) at energy = 1
      await garden(t, { day: yd('sp', 22), at: 'gate' });
      const az = await t.page.evaluate(() => {
        const S = window.__gwApp.gm.S;
        return Object.entries(S.objs).find(([k, o]) => o.t === 'plant' && o.k === 'azalea' && !o.cloud)[0].split(',').map(Number);
      });
      await t.game('setState', {
        energy: 1,
        orders: [{ id: 'prune', type: 'prune', zone: null, n: 1, prog: 0, done: false, pay: 10, title: 'Prune · test', unit: 'plants' }],
      });
      s = await useOn(t, 'pruners', az[0], az[1]);
      t.expect(!(await t.game('act', 'objAt', az[0], az[1])).pr, 'azalea not pruned when energy < pruners cost (2)');
      t.equal(s.energy, 1, 'energy unchanged when below pruners cost');
      t.equal(s.orders[0].prog, 0, 'prune order stays at 0');

      // 3) January tulip planting & frost cloth (item duplication guard)
      await garden(t, { day: yd('wi', 12), at: 'gate' });
      const [bx, by] = await firstBed(t, 'empty');
      const color = await t.game('act', 'design', bx, by);
      await t.game('act', 'supply', 'bulb:' + color, 1);
      await t.game('setState', {
        energy: 0,
        orders: [{ id: 'plantBulbs', type: 'plantBulbs', zone: null, n: 1, prog: 0, done: false, pay: 10, title: 'Plant · test', unit: 'bed tiles' }],
      });
      s = await useOn(t, 'bulb:' + color, bx, by);
      t.equal(s.counts.beds, 0, 'tulip bulb not planted at 0 energy');
      t.equal(invQty(s, 'bulb:' + color), 1, 'bulb crate not consumed or duplicated');
      t.equal(s.orders[0].prog, 0, 'plantBulbs order stays at 0');
      t.equal(await t.page.evaluate(() => window.__gwApp.gm.S.stats.bulbs), 0, 'bulbs stat stays 0');

      // Now restore energy and confirm the same bulb plants cleanly and consumes 1 stack.
      await t.game('setState', { energy: 5 });
      s = await useOn(t, 'bulb:' + color, bx, by);
      t.equal(s.counts.beds, 1, 'tulip bulb plants once energy is available');
      t.equal(invQty(s, 'bulb:' + color), 0, 'bulb crate consumed');
      t.equal(s.energy, 4, 'trowel energy (1) deducted');
      t.equal(s.orders[0].done, true, 'plantBulbs order completes with energy');

      // Frost cloth at 0 energy on that tulip bed
      await t.game('act', 'fill', [['cloth', 1]]);
      await t.game('setState', {
        energy: 0,
        freezeTonight: true,
        orders: [{ id: 'cover', type: 'cover', zone: null, n: 1, prog: 0, done: false, pay: 12, title: 'Cover · test', unit: 'bed tiles' }],
      });
      s = await useOn(t, 'cloth', bx, by);
      t.equal(await t.page.evaluate(([x, y]) => !!window.__gwApp.gm.S.covered[x + ',' + y], [bx, by]), false, 'frost cloth not laid at 0 energy');
      t.equal(invQty(s, 'cloth'), 1, 'cloth stack unchanged');
      t.equal(s.orders[0].prog, 0, 'cover order stays at 0');

      // 4) Holiday Lights display placement + reel wrap/test/repair/strike at 0 energy
      await garden(t, { day: yd('fa', 8), at: 'storage' });
      await t.game('act', 'storageTake');
      s = await t.state();
      const piece = s.inv.find((i) => i.id.startsWith('hl:'));
      const markers = await t.game('act', 'markers');
      const m = markers.find((x) => x.item === piece.id && !x.st);
      const wrapM = markers.find((x) => x.wrap && !x.st);
      await t.game('setState', {
        energy: 0,
        orders: [
          { id: 'install', type: 'install', zone: null, n: 2, prog: 0, done: false, pay: 12, title: 'Install · test', unit: 'pieces' },
          { id: 'test', type: 'test', zone: null, n: 1, prog: 0, done: false, pay: 8, title: 'Test · test', unit: 'pieces' },
          { id: 'repair', type: 'repair', zone: null, n: 1, prog: 0, done: false, pay: 10, title: 'Repair · test', unit: 'pieces' },
        ],
      });
      const pieceQty = invQty(s, piece.id);
      s = await useOn(t, piece.id, m.x, m.y);
      t.equal((await t.game('act', 'markers')).find((x) => x.id === m.id).st, null, 'display piece not placed at 0 energy');
      t.equal(invQty(s, piece.id), pieceQty, 'display piece stack unchanged');
      t.equal(s.orders.find((o) => o.type === 'install').prog, 0, 'install order stays at 0');

      // Tree wrap at 0 energy
      s = await useOn(t, 'reel', wrapM.x, wrapM.y);
      t.equal((await t.game('act', 'markers')).find((x) => x.id === wrapM.id).st, null, 'tree not wrapped at 0 energy');
      t.equal(s.orders.find((o) => o.type === 'install').prog, 0, 'install order stays at 0 after wrap attempt');

      // Test 'set' piece and repair 'dark' piece at 0 energy
      await t.game('setState', { energy: 0, disp: { [m.id]: { st: 'set' }, [wrapM.id]: { st: 'dark' } } });
      s = await useOn(t, 'reel', m.x, m.y);
      t.equal((await t.game('act', 'markers')).find((x) => x.id === m.id).st, 'set', 'set piece not tested at 0 energy');
      t.equal(s.orders.find((o) => o.type === 'test').prog, 0, 'test order stays at 0');
      s = await useOn(t, 'reel', wrapM.x, wrapM.y);
      t.equal((await t.game('act', 'markers')).find((x) => x.id === wrapM.id).st, 'dark', 'dark piece not repaired at 0 energy');
      t.equal(s.orders.find((o) => o.type === 'repair').prog, 0, 'repair order stays at 0');

      // Strike in January at 0 energy
      await garden(t, { day: yd('wi', 12), at: 'lawnEast' });
      await t.game('setState', {
        energy: 0,
        disp: { [m.id]: { st: 'ok' } },
        orders: [{ id: 'strike', type: 'strike', zone: null, n: 1, prog: 0, done: false, pay: 10, title: 'Strike · test', unit: 'pieces' }],
      });
      const packBefore = invQty(await t.state(), m.item);
      s = await useOn(t, 'reel', m.x, m.y);
      t.equal((await t.game('act', 'markers')).find((x) => x.id === m.id).st, 'ok', 'piece not struck at 0 energy');
      t.equal(invQty(s, m.item), packBefore, 'no struck piece duplicated into pack');
      t.equal(s.orders[0].prog, 0, 'strike order stays at 0');
    },
  },
  {
    name: 'W1-P-N01: pre-opening clock-out records closing rating, applies order penalties, judges Holiday Lights, and keeps mid-walk peafowl bonus',
    viewports: ['desktop'],
    async run(t) {
      // 1) Pre-9 AM clock-out on an open day records a real rating and applies unfinished-order penalties.
      await garden(t, { seed: 7, day: 3, time: 420, at: 'start' });
      await t.game('setState', { orders: [] });
      await t.game('act', 'sleepSkip');
      const sClean = await t.state();
      t.expect(typeof sClean.summary.rating === 'number', `pre-9 AM open day records numeric rating (${sClean.summary.rating})`);
      t.equal(sClean.ys.ratingDays, 1, 'pre-9 AM open day increments ratingDays');
      t.equal(await t.page.evaluate(() => window.__gwApp.gm.S.ratingHist.length), 1, 'pre-9 AM open day pushes to ratingHist');

      await garden(t, { seed: 7, day: 3, time: 420, at: 'start' });
      const sixOpen = Array.from({ length: 6 }, (_, i) => ({ id: 'open' + i, type: 'litter', zone: 'welcome', n: 2, prog: 0, done: false, pay: 6, title: 'Open ' + i, unit: 'pieces' }));
      await t.game('setState', { orders: sixOpen });
      await t.game('act', 'sleepSkip');
      const sPen = await t.state();
      t.expect(typeof sPen.summary.rating === 'number', `pre-9 AM with open orders records rating (${sPen.summary.rating})`);
      t.expect(sPen.summary.rating < sClean.summary.rating, `unfinished-order penalty lowers pre-9 AM rating (${sPen.summary.rating} < ${sClean.summary.rating})`);

      // 2) Pre-5 PM Holiday Lights clock-out records a real rating weighted 50% by lightsScore.
      await garden(t, { seed: 7, day: yd('fa', 26), time: 960, at: 'start' });
      await t.game('setState', { disp: {}, orders: [] });
      await t.game('act', 'sleepSkip');
      const sDark = await t.state();
      t.expect(typeof sDark.summary.rating === 'number', `pre-5 PM Holiday Lights dark day records rating (${sDark.summary.rating})`);
      t.equal(sDark.ys.ratingDays, 1, 'pre-5 PM Holiday Lights increments ratingDays');

      await garden(t, { seed: 7, day: yd('fa', 26), time: 960, at: 'start' });
      const ms = await t.game('act', 'markers');
      const allLit = {};
      ms.filter((m) => m.show === 'hl').forEach((m) => { allLit[m.id] = { st: 'ok' }; });
      await t.game('setState', { disp: allLit, orders: [] });
      await t.game('act', 'sleepSkip');
      const sLit = await t.state();
      t.expect(typeof sLit.summary.rating === 'number', `pre-5 PM Holiday Lights lit day records rating (${sLit.summary.rating})`);
      t.expect(sLit.summary.rating >= sDark.summary.rating + 1.5, `lit Holiday Lights scores much higher than dark on pre-5 PM clock-out (${sLit.summary.rating} vs ${sDark.summary.rating})`);

      // 3) Closed days (January closure & Thanksgiving) still return null rating and do not inflate ratingDays.
      await garden(t, { seed: 7, day: yd('wi', 14), time: 600, at: 'start' });
      await t.game('act', 'sleepSkip');
      const sClosed = await t.state();
      t.equal(sClosed.summary.rating, null, 'closed January day still has null rating');
      t.equal(sClosed.ys.ratingDays, 0, 'closed January day does not increment ratingDays');

      // 4) Mid-walk visitors at sleep() preserve the +8 peafowl sighting bonus (matching crowd.js finish()).
      await garden(t, { seed: 7, day: 3, time: 700, at: 'start' });
      await t.page.evaluate(() => {
        const S = window.__gwApp.gm.S;
        S.orders = [];
        S.visitors = [
          { id: 1, sat: 700, n: 10, saw: 0 },
          { id: 2, sat: 700, n: 10, saw: 0 },
          { id: 3, sat: 700, n: 10, saw: 0 },
        ];
      });
      await t.game('act', 'sleepSkip');
      const rNoBird = (await t.state()).summary.rating;

      await garden(t, { seed: 7, day: 3, time: 700, at: 'start' });
      await t.page.evaluate(() => {
        const S = window.__gwApp.gm.S;
        S.orders = [];
        S.visitors = [
          { id: 1, sat: 700, n: 10, saw: 1 },
          { id: 2, sat: 700, n: 10, saw: 1 },
          { id: 3, sat: 700, n: 10, saw: 1 },
        ];
      });
      await t.game('act', 'sleepSkip');
      const rWithBird = (await t.state()).summary.rating;
      t.equal(rNoBird, 3.5, 'mid-walk visitors without peafowl rate 3.5');
      t.equal(rWithBird, 3.9, 'mid-walk visitors with peafowl keep +8 bonus (3.9)');
    },
  },
];
