import { garden, click } from './helpers.mjs';

export const tests = [
  {
    name: 'autosave, continue and manual save',
    async run(t) {
      await t.seed(21);
      await t.game('newGame', {});
      await t.game('setState', { money: 777, litter: { '88,50': 'litter' } });
      await t.game('act', 'sleepSkip');
      let s = await t.state();
      const want = { day: s.day, money: s.money, date: s.date };
      await t.reload();
      s = await t.state();
      t.equal(s.scene, 'title', 'reload lands on the title');
      t.expect(!(await t.page.$('.title-menu button[disabled]')), 'Continue enabled');
      t.expect(/Spring 2, Year 1/.test(await t.page.textContent('#screen')), 'title shows the saved date');
      await click(t, 'continue');
      s = await t.state();
      t.equal(s.day, want.day, 'day restored');
      t.equal(s.money, want.money, 'money restored');
      await t.game('setState', { money: 4321 });
      await t.game('scene', 'pause');
      await click(t, 'save');
      await t.reload();
      await click(t, 'continue');
      t.equal((await t.state()).money, 4321, 'manual save restored');
    },
  },
  {
    name: 'saves: determinism and old saves',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 5, day: 2 });
      await t.game('act', 'skipDays', 6);
      const a = await t.page.evaluate(() => { const S = window.__gwApp.gm.S; return JSON.stringify([S.day, S.weather, S.orders.map((o) => o.id), Object.keys(S.leaves).length, Object.keys(S.weeds).length, S.money]); });
      await garden(t, { seed: 5, day: 2 });
      await t.game('act', 'skipDays', 6);
      const b = await t.page.evaluate(() => { const S = window.__gwApp.gm.S; return JSON.stringify([S.day, S.weather, S.orders.map((o) => o.id), Object.keys(S.leaves).length, Object.keys(S.weeds).length, S.money]); });
      t.equal(a, b, 'same seed, same week');
      const old = await t.game('act', 'loadRaw', JSON.stringify({ v: 1, state: { v: 1, ch: 2, day: 3 } }));
      t.expect(typeof old === 'string', `a farm-era save is rejected with a message (${old})`);
    },
  },
  {
    name: 'W3-S5-01: forward-version save is left untouched, locks saving for the visit, and warns on title and pause',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // Seed a realistic newer-version save directly in localStorage before reloading.
      const futureObj = { v: 99, savedAt: 1700000000000, state: { v: 99, seed: 42, day: 15, time: 600, money: 9999, energy: 100, player: { x: 10, y: 10 }, inv: [], objs: {}, npcs: {}, orders: [], beds: {} } };
      const futureRaw = JSON.stringify(futureObj);
      await t.page.evaluate((raw) => { localStorage.setItem('garvan-save', raw); }, futureRaw);
      await t.reload();

      let s = await t.state();
      t.equal(s.scene, 'title', 'reload with future save lands on title');
      t.equal(s.saveLocked, true, 'compact() exposes saveLocked = true');
      t.expect(!!(await t.page.$('.title-menu button[disabled]')), 'Continue stays disabled for newer-version save');
      const titleText = await t.page.textContent('#screen');
      t.expect(/A save from a newer version was found; this visit will not overwrite it/.test(titleText), 'title shows forward-version read-only banner');
      await t.shot('w1-b05-future-save-title');
      t.equal(await t.game('act', 'rawSave'), futureRaw, 'localStorage untouched on boot/title');

      // Direct reloadSave/continueGame refuses to load and does not touch storage.
      t.equal(await t.game('act', 'reloadSave'), false, 'continueGame returns false on future save');
      t.equal(await t.game('act', 'rawSave'), futureRaw, 'localStorage untouched after rejected continue');

      // Top-level v > VERSION with inner v = 2 is also rejected by save.parse.
      const topOnlyFuture = await t.game('act', 'loadRaw', JSON.stringify({ v: 99, state: { v: 2, seed: 1, day: 0, time: 360, money: 0, energy: 100, player: { x: 1, y: 1 }, inv: [], objs: {}, npcs: {}, orders: [], beds: {} } }));
      t.expect(typeof topOnlyFuture === 'string' && /newer version/i.test(topOnlyFuture), `top-level v > VERSION rejected (${topOnlyFuture})`);

      // Starting a new game, sleeping, manually saving, and quitting to title must NEVER overwrite localStorage.
      await t.game('newGame', { seed: 7 });
      t.equal((await t.state()).saveLocked, true, 'saveLocked stays true during gameplay');
      t.equal(await t.game('act', 'rawSave'), futureRaw, 'newGame does not overwrite newer save');

      await t.game('act', 'sleepSkip');
      t.equal(await t.game('act', 'rawSave'), futureRaw, 'sleepSkip autosave does not overwrite newer save');

      t.equal(await t.game('act', 'save'), false, 'manual saveGame() returns false while saveLocked');
      t.equal(await t.game('act', 'rawSave'), futureRaw, 'manual save does not overwrite newer save');

      // Pause screen disables Save now, displays the read-only banner, and labels quit truthfully.
      await t.game('scene', 'pause');
      const pauseText = await t.page.textContent('#screen');
      t.expect(!!(await t.page.$('[data-act="save"][disabled]')), 'Pause disables Save now while saveLocked');
      t.expect(/A save from a newer version was found; this visit will not overwrite it/.test(pauseText), 'Pause shows forward-version read-only banner');
      t.expect(/Quit to title \(unsaved\)/.test(pauseText), 'Pause relabels quit button when saveLocked');
      await t.shot('w1-b05-future-save-pause');

      await click(t, 'title');
      t.equal((await t.state()).modal, 'confirmQuit', 'unsaved quit prompts for 1-step confirmation while saveLocked');
      await click(t, 'titleConfirm');
      s = await t.state();
      t.equal(s.scene, 'title', 'quit returns to title');
      t.equal(s.saveLocked, true, 'saveLocked remains true after returning to title');
      t.equal(await t.game('act', 'rawSave'), futureRaw, 'quitting to title does not overwrite newer save');
      t.expect(!!(await t.page.$('.title-menu button[disabled]')), 'Continue still disabled after returning to title');
    },
  },
  {
    name: 'storage blocked',
    initScript: () => {
      const no = () => { throw new Error('storage blocked'); };
      Object.defineProperty(window, 'localStorage', { get: no, configurable: true });
    },
    async run(t) {
      const s = await t.state();
      t.equal(s.storageOK, false, 'storage reported unavailable');
      await t.game('newGame', {});
      await t.game('act', 'sleepSkip');
      t.equal((await t.state()).day, 1, 'the game still runs');
    },
  },
];
