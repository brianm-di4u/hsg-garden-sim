// Wave 2 Batch W2-B10 regression tests:
// - W1-P-N04: Chipmunk Cafe daytime + evening hours during Holiday Lights & interactive lit hl:cocoa stand
import { garden, yd, standBy, useOn } from './helpers.mjs';

export const tests = [
  {
    name: 'W1-P-N04: Chipmunk Cafe open 10 AM-3 PM AND 4:40-9:30 PM during Holiday Lights, plus interactive lit hl:cocoa stand',
    viewports: ['desktop'],
    async run(t) {
      // 1) Holiday Lights daytime (Fall 26 11:00 = 660): Cafe opens and stocks cocoa ($4) + grill items.
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'cafeDoor', time: 660, money: 50 });
      await t.game('act', 'interact');
      let s = await t.state();
      t.equal(s.modal, 'shop', 'Chipmunk Cafe opens during Holiday Lights daytime (11:00 AM)');
      const dayShopTxt = await t.page.textContent('#screen');
      t.expect(/Hot chocolate/.test(dayShopTxt) && /Chipmunk club sandwich/.test(dayShopTxt), 'Holiday Lights daytime Cafe menu stocks hot chocolate and grill items');
      await t.game('act', 'closeAll');
      t.equal(await t.game('act', 'buy', 'cafe', 'cocoa', 1), true, 'can buy cocoa ($4) at Cafe during Holiday Lights daytime');
      t.equal((await t.state()).money, 46, 'cocoa deducts $4');

      // 2) Between daytime and evening shift (15:30 = 930): Cafe is closed.
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'cafeDoor', time: 930, money: 50 });
      t.equal(await t.game('act', 'buy', 'cafe', 'cocoa', 1), false, 'Cafe is closed between 3:00 PM and 4:40 PM');

      // 3) Holiday Lights evening (18:00 = 1080): Cafe is open again.
      await garden(t, { seed: 7, day: yd('wi', 3), at: 'cafeDoor', time: 1080, money: 50 });
      await t.game('act', 'interact');
      t.equal((await t.state()).modal, 'shop', 'Chipmunk Cafe opens during Holiday Lights evening (6:00 PM)');
      await t.game('act', 'closeAll');

      // 4) Closed Holiday Lights holidays (Thanksgiving fa 27, Christmas wi 8): Cafe remains closed.
      await garden(t, { seed: 7, day: yd('fa', 27), at: 'cafeDoor', time: 720, money: 50 });
      t.equal(await t.game('act', 'buy', 'cafe', 'cocoa', 1), false, 'Cafe stays closed on Thanksgiving');

      // 5) Interactive lit hl:cocoa stand on Holiday Lights evening serves hot chocolate directly on the Great Lawn.
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'lawnEast', time: 1100, money: 20 });
      const cocoaMarker = (await t.game('act', 'markers')).find((m) => m.item === 'hl:cocoa');
      t.expect(!!cocoaMarker, 'hl:cocoa display marker exists');

      // When dark (not lit), interacting does NOT serve cocoa; reel still repairs it cleanly.
      await t.game('setState', { disp: { [cocoaMarker.id]: { st: 'dark' } }, energy: 50 });
      await standBy(t, cocoaMarker.x, cocoaMarker.y);
      t.expect(/Fix dead strand/.test(await t.game('act', 'describe')), 'dark hl:cocoa still prompts repair');
      await useOn(t, 'reel', cocoaMarker.x, cocoaMarker.y);
      t.equal((await t.game('act', 'markers')).find((m) => m.id === cocoaMarker.id).st, 'ok', 'reel repairs dark hl:cocoa to ok');

      // Now lit on Holiday Lights evening: prompt advertises hot chocolate, interacting while tired restores +15 energy for $4.
      await t.game('setState', { energy: 50, money: 20 });
      await standBy(t, cocoaMarker.x, cocoaMarker.y);
      const standPrompt = await t.game('act', 'describe');
      t.expect(/hot chocolate/i.test(standPrompt), `lit hl:cocoa evening prompt offers hot chocolate ("${standPrompt}")`);
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.money, 16, 'lit hl:cocoa stand charges $4');
      t.equal(s.energy, 65, 'lit hl:cocoa stand serves hot chocolate directly (+15 energy)');

      // When already at full energy, lit hl:cocoa packs a cocoa to go into Pack.
      await t.game('setState', { energy: 100, money: 20 });
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.money, 16, 'to-go cocoa at lit hl:cocoa stand charges $4');
      t.expect(s.inv.some((i) => i.id === 'cocoa'), 'to-go cocoa added to Pack when already at full energy');
    },
  },
  {
    name: 'W1-S2-15: zero silent mismatches on wrong tools and missing consumables (stale mulch, annuals, frost cloth, limb, water refill)',
    viewports: ['desktop'],
    async run(t) {
      // 1) Stale mulch bed with ZERO pine straw in Pack -> describeTarget and useAt emit Greenhouse pine straw hints (never silent).
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      await t.game('act', 'returnSupplies'); // strip starting straw so consumable is missing
      const staleTile = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => !gm.S.weeds[kk] && !window.__game.act('blocked', +kk.split(',')[0], +kk.split(',')[1] + 1));
        gm.S.mulch[k] = -100;
        return k.split(',').map(Number);
      });
      await standBy(t, staleTile[0], staleTile[1]);
      await t.game('act', 'selectItem', 'pruners');
      const stalePrompt = await t.game('act', 'describe');
      t.expect(/Needs pine straw \(Greenhouse\)/i.test(stalePrompt), `missing pine straw prompt names Greenhouse ("${stalePrompt}")`);
      await t.game('act', 'useAt', staleTile[0], staleTile[1]);
      let s = await t.state();
      t.expect(s.toasts.some((x) => /Needs pine straw from the Greenhouse/i.test(x)), 'missing pine straw toast guides player to Greenhouse');

      // 2) Empty summer-annual display bed with ZERO annuals -> describeTarget and useAt emit Greenhouse annuals hints.
      await garden(t, { seed: 7, day: yd('sp', 20), at: 'gate', time: 620 });
      await t.game('act', 'returnSupplies');
      const emptyBed = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => !window.__game.act('blocked', +kk.split(',')[0], +kk.split(',')[1] + 1));
        delete gm.S.beds[k]; delete gm.S.weeds[k]; gm.S.mulch[k] = gm.S.day;
        return k.split(',').map(Number);
      });
      await standBy(t, emptyBed[0], emptyBed[1]);
      await t.game('act', 'selectItem', 'pruners');
      const annPrompt = await t.game('act', 'describe');
      t.expect(/Needs summer annuals \(Greenhouse\)/i.test(annPrompt), `missing annuals prompt names Greenhouse ("${annPrompt}")`);
      await t.game('act', 'useAt', emptyBed[0], emptyBed[1]);
      s = await t.state();
      t.expect(s.toasts.some((x) => /Needs summer annuals from the Greenhouse/i.test(x)), 'missing annuals toast guides player to Greenhouse');

      // 3) Freeze tonight uncovered tulip bed with ZERO frost cloth -> describeTarget and useAt emit frost cloth hints.
      await garden(t, { seed: 7, day: yd('sp', 3), at: 'gate', time: 620 });
      await t.game('act', 'returnSupplies');
      await t.game('setState', { freezeTonight: true });
      const frTile = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => gm.S.beds[kk]?.p === 'tulip' && !gm.S.weeds[kk] && !window.__game.act('blocked', +kk.split(',')[0], +kk.split(',')[1] + 1));
        gm.S.mulch[k] = gm.S.day;
        return k.split(',').map(Number);
      });
      await standBy(t, frTile[0], frTile[1]);
      await t.game('act', 'selectItem', 'pruners');
      const frPrompt = await t.game('act', 'describe');
      t.expect(/Needs frost cloth \(Greenhouse\)/i.test(frPrompt), `missing frost cloth prompt names Greenhouse ("${frPrompt}")`);
      await t.game('act', 'useAt', frTile[0], frTile[1]);
      s = await t.state();
      t.expect(s.toasts.some((x) => /Needs frost cloth from the Greenhouse/i.test(x)), 'missing frost cloth toast guides player to Greenhouse');

      // 4) Explicit wrong tool with Smart Auto-Use disabled (limb + water refill): emits warm 'Needs the pruning saw' / 'Needs the watering can' hints (zero silent no-ops).
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      await t.page.evaluate(() => { window.__gwApp.gm.smartAuto = false; });
      await t.game('setState', { objs: { '90,52': { t: 'limb', hp: 2 } }, can: 2 });
      await useOn(t, 'pruners', 90, 52);
      s = await t.state();
      t.expect(s.toasts.some((x) => /Needs the pruning saw/i.test(x)), 'wrong tool on fallen limb with smartAuto off emits pruning saw hint');

      // Water tile refill hint when holding wrong tool with smartAuto off and non-full can.
      const waterTile = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        for (let y = 10; y < 80; y++) for (let x = 10; x < 110; x++) {
          const g = gm.world.g[y * 120 + x];
          if ((g === 4 || g === 6 || g === 7) && !window.__game.act('blocked', x, y + 1)) return [x, y];
        }
        return null;
      });
      t.expect(!!waterTile, 'found accessible water tile');
      await useOn(t, 'pruners', waterTile[0], waterTile[1]);
      s = await t.state();
      t.expect(s.toasts.some((x) => /Needs the watering can to refill water/i.test(x)), 'wrong tool on water tile with smartAuto off emits watering can refill hint');
    },
  },
];
