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
];
