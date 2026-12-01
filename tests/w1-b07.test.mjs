// Wave 1 Batch W1-B07 regression tests: W5-S1-01 (New game overwrite guard, safe morning Board/Bed CTAs, and honest unsaved Pause quit confirmation).
import { garden, click, contrastReport } from './helpers.mjs';

function activeInfo(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    return el ? {
      tag: el.tagName,
      act: el.dataset?.act || null,
      arg: el.dataset?.arg || null,
      primary: el.classList.contains('primary'),
      text: el.textContent.trim(),
    } : null;
  });
}

export const tests = [
  {
    name: 'W5-S1-01: Title New game guards existing saves, shows CD-WF0-01 read-only notice on future saves, and leaves hook unblocked',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Without any save, clicking New game starts immediately with no replace modal.
      await t.page.evaluate(() => { localStorage.removeItem('garvan-save'); });
      await t.reload();
      await click(t, 'newgame');
      let s = await t.state();
      t.equal(s.scene, 'game', 'clicking New game with no save starts directly');

      // 2) Create a valid save on Spring 2, Year 1 with $888 and reload to Title.
      await t.seed(19);
      await t.game('newGame', {});
      await t.game('setState', { money: 888 });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      const savedDate = s.date;
      const savedMoney = Math.round(s.money).toLocaleString('en-US');
      const rawBefore = await t.game('act', 'rawSave');
      t.expect(!!rawBefore, 'valid save persisted before reload');

      await t.reload();
      s = await t.state();
      t.equal(s.scene, 'title', 'reload lands on Title');

      // Clicking New game opens confirmNewGame citing saved date/money and focusing Cancel.
      await click(t, 'newgame');
      s = await t.state();
      t.equal(s.scene, 'title', 'confirmNewGame stays on Title');
      t.equal(s.modal, 'confirmNewGame', 'clicking New game with valid save opens confirmNewGame');
      const confirmTxt = await t.page.textContent('#screen');
      t.expect(/Replace saved game\?/.test(confirmTxt), 'confirmNewGame asks Replace saved game?');
      t.expect(confirmTxt.includes(savedDate), `confirmNewGame cites saved date (${savedDate})`);
      t.expect(confirmTxt.includes('$' + savedMoney), `confirmNewGame cites saved money ($${savedMoney})`);
      const focused = await activeInfo(t.page);
      t.equal(focused.act, 'close', 'Cancel is focused by default in confirmNewGame');
      t.equal(focused.primary, true, 'Cancel carries primary styling');
      t.equal(focused.text, 'Cancel', 'focused button reads Cancel');
      const confirmPrimary = await t.page.evaluate(() => document.querySelector('[data-act="newgameConfirm"]')?.classList.contains('primary') ?? null);
      t.equal(confirmPrimary, false, 'Replace saved game button is not primary');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'confirmNewGame passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w1-b07-confirm-newgame');

      // Pressing Enter activates focused Cancel and leaves save untouched.
      await t.page.keyboard.press('Enter');
      await t.waitFrames(2);
      s = await t.state();
      t.equal(s.scene, 'title', 'Enter on Cancel returns to Title');
      t.equal(s.modal, 'title', 'modal returns to title after Cancel');
      t.equal(await t.game('act', 'rawSave'), rawBefore, 'Cancel leaves localStorage save untouched');

      // Pressing Escape also cancels safely.
      await click(t, 'newgame');
      t.equal((await t.state()).modal, 'confirmNewGame', 'confirmNewGame opens again');
      await t.page.keyboard.press('Escape');
      await t.waitFrames(2);
      t.equal((await t.state()).modal, 'title', 'Escape cancels confirmNewGame back to Title');
      t.equal(await t.game('act', 'rawSave'), rawBefore, 'Escape leaves localStorage save untouched');

      // Programmatic window.__game.newGame() stays unblocked even while a valid save exists.
      await t.game('newGame', { seed: 23, noSave: true });
      s = await t.state();
      t.equal(s.scene, 'game', 'window.__game.newGame() bypasses UI confirmation');
      t.equal(s.modal, null, 'programmatic newGame does not open confirmNewGame');
      await t.game('scene', 'title');
      // Restore rawBefore so explicit confirmation test verifies overwriting it.
      await t.page.evaluate((raw) => { localStorage.setItem('garvan-save', raw); }, rawBefore);
      await t.reload();

      // Explicitly clicking Replace saved game starts a new game.
      await click(t, 'newgame');
      await click(t, 'newgameConfirm');
      s = await t.state();
      t.equal(s.scene, 'game', 'confirming Replace saved game starts a new game');
      t.equal(s.day, 0, 'new game starts on day 0');

      // 3) Forward-version save (saveLocked): clicking New game shows CD-WF0-01 read-only notice, never says Replace saved game, and leaves storage untouched.
      const futureRaw = JSON.stringify({ v: 99, savedAt: 1700000000000, state: { v: 99, seed: 42, day: 15, time: 600, money: 9999, energy: 100, player: { x: 10, y: 10 }, inv: [], objs: {}, npcs: {}, orders: [], beds: {} } });
      await t.page.evaluate((raw) => { localStorage.setItem('garvan-save', raw); }, futureRaw);
      await t.reload();
      t.equal((await t.state()).saveLocked, true, 'forward-version save sets saveLocked');

      await click(t, 'newgame');
      s = await t.state();
      t.equal(s.modal, 'confirmNewGame', 'saveLocked New game opens read-only confirmation');
      const lockedTxt = await t.page.textContent('#screen');
      t.expect(/A save from a newer version was found; this visit will not overwrite it/.test(lockedTxt), 'saveLocked confirmation shows CD-WF0-01 read-only notice');
      t.expect(!/Replace saved game/.test(lockedTxt), 'saveLocked confirmation never claims it will replace the save');
      const lockedFocus = await activeInfo(t.page);
      t.equal(lockedFocus.act, 'close', 'Cancel is focused by default in saveLocked confirmNewGame');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'saveLocked confirmNewGame passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w1-b07-confirm-newgame-locked');

      await click(t, 'newgameConfirm');
      s = await t.state();
      t.equal(s.scene, 'game', 'Play without saving starts gameplay');
      t.equal(s.saveLocked, true, 'saveLocked remains true');
      t.equal(await t.game('act', 'rawSave'), futureRaw, 'forward-version save stays untouched in localStorage');
    },
  },
  {
    name: 'W5-S1-01: Board and Bed screens focus safe CTAs in the morning and Clock out later',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // Morning (06:04 AM = 364) with open orders.
      await garden(t, { seed: 7, day: 0, at: 'board', time: 364 });
      await t.game('scene', 'board');
      let f = await activeInfo(t.page);
      t.equal(f.act, 'close', 'morning board focuses safe close/Start shift CTA');
      t.equal(f.primary, true, 'morning board Start shift is .btn.primary');
      t.equal(f.text, 'Start shift', 'morning board primary CTA reads Start shift');
      const clockOutPrimary = await t.page.evaluate(() => document.querySelector('[data-act="open"][data-arg="bed"]')?.classList.contains('primary') ?? null);
      t.equal(clockOutPrimary, false, 'board Clock out button is secondary');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'morning board passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w1-b07-board-morning');

      // Pressing Enter closes board cleanly instead of opening bed/clock-out.
      await t.page.keyboard.press('Enter');
      await t.waitFrames(2);
      let s = await t.state();
      t.equal(s.modal, null, 'Enter on morning board starts shift instead of opening Clock out');
      t.equal(s.day, 0, 'day did not advance');

      // Morning bedScreen (S.time < 900 with open orders) focuses primary Not yet.
      await t.game('scene', 'bed');
      f = await activeInfo(t.page);
      t.equal(f.act, 'close', 'morning bedScreen focuses Not yet');
      t.equal(f.primary, true, 'morning bedScreen Not yet is .btn.primary');
      t.equal(f.text, 'Not yet', 'morning bedScreen focused button reads Not yet');
      const sleepPrimaryEarly = await t.page.evaluate(() => document.querySelector('[data-act="sleep"]')?.classList.contains('primary') ?? null);
      t.equal(sleepPrimaryEarly, false, 'morning bedScreen Clock out is secondary');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'morning bedScreen passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w1-b07-bed-morning');

      // Pressing Enter on morning bedScreen cancels instead of ending the day.
      await t.page.keyboard.press('Enter');
      await t.waitFrames(2);
      s = await t.state();
      t.equal(s.modal, null, 'Enter on morning bedScreen closes without clocking out');
      t.equal(s.day, 0, 'day remains 0 after pressing Enter on morning bedScreen');

      // Afternoon (16:00 = 960): board focuses primary Close (Clock out still secondary); bedScreen focuses primary Clock out.
      await t.game('setState', { time: 960 });
      await t.game('scene', 'board');
      f = await activeInfo(t.page);
      t.equal(f.act, 'close', 'afternoon board still focuses safe Close CTA');
      t.equal(f.primary, true, 'afternoon board Close is .btn.primary');
      t.equal(f.text, 'Close', 'afternoon board primary CTA reads Close');
      t.equal(await t.page.evaluate(() => document.querySelector('[data-act="open"][data-arg="bed"]')?.classList.contains('primary') ?? null), false, 'afternoon board Clock out remains secondary');

      await t.game('scene', 'bed');
      f = await activeInfo(t.page);
      t.equal(f.act, 'sleep', 'afternoon bedScreen (time >= 900) focuses Clock out');
      t.equal(f.primary, true, 'afternoon bedScreen Clock out is .btn.primary');
      t.equal(f.text, 'Clock out', 'afternoon bedScreen focused button reads Clock out');
      await t.game('act', 'closeAll');

      // Morning with 0 open orders: bedScreen focuses Clock out.
      await t.game('setState', { time: 420, orders: [] });
      await t.game('scene', 'bed');
      f = await activeInfo(t.page);
      t.equal(f.act, 'sleep', 'bedScreen with all orders done focuses Clock out');
      t.equal(f.primary, true, 'bedScreen with all orders done marks Clock out primary');
    },
  },
  {
    name: 'W5-S1-01: Pause screen labels Quit to title (unsaved) and requires 1-step confirmation when storage is blocked',
    viewports: ['desktop', 'mobile'],
    initScript: () => {
      const no = () => { throw new Error('storage blocked'); };
      Object.defineProperty(window, 'localStorage', { get: no, configurable: true });
    },
    async run(t) {
      t.equal((await t.state()).storageOK, false, 'storage is blocked');
      await t.game('newGame', { seed: 11 });
      await t.game('scene', 'pause');

      const quitBtn = await t.page.evaluate(() => {
        const el = document.querySelector('[data-act="title"]');
        return el ? el.textContent.trim() : null;
      });
      t.equal(quitBtn, 'Quit to title (unsaved)', 'Pause button truthfully reads Quit to title (unsaved)');
      t.expect(!!(await t.page.$('[data-act="save"][disabled]')), 'Save now is disabled when storage is blocked');

      // Clicking Quit to title (unsaved) opens 1-step confirmQuit instead of leaving immediately.
      await click(t, 'title');
      let s = await t.state();
      t.equal(s.scene, 'game', 'first click stays in game for confirmation');
      t.equal(s.modal, 'confirmQuit', 'unsaved quit opens confirmQuit modal');
      const f = await activeInfo(t.page);
      t.equal(f.act, 'open', 'Cancel returns to pause and is focused by default');
      t.equal(f.arg, 'pause', 'Cancel targets pause screen');
      t.equal(f.primary, true, 'Cancel is .btn.primary in confirmQuit');
      const quitConfirmPrimary = await t.page.evaluate(() => document.querySelector('[data-act="titleConfirm"]')?.classList.contains('primary') ?? null);
      t.equal(quitConfirmPrimary, false, 'Quit without saving is secondary');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'confirmQuit passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w1-b07-confirm-quit-unsaved');

      // Cancel returns cleanly to pause.
      await t.page.keyboard.press('Enter');
      await t.waitFrames(2);
      s = await t.state();
      t.equal(s.scene, 'game', 'Cancel keeps player in game');
      t.equal(s.modal, 'pause', 'Cancel returns to pause screen');

      // Escape also returns cleanly to pause.
      await click(t, 'title');
      t.equal((await t.state()).modal, 'confirmQuit', 'confirmQuit opens again');
      await t.page.keyboard.press('Escape');
      await t.waitFrames(2);
      t.equal((await t.state()).modal, 'pause', 'Escape returns from confirmQuit to pause');

      // Explicit confirmation returns to title.
      await click(t, 'title');
      await click(t, 'titleConfirm');
      s = await t.state();
      t.equal(s.scene, 'title', 'confirming Quit without saving returns to Title');
    },
  },
  {
    name: 'W5-S1-01: Pause screen keeps 1-click Save and quit to title when saving works',
    viewports: ['desktop'],
    async run(t) {
      await t.game('newGame', { seed: 13 });
      await t.game('scene', 'pause');
      const quitBtn = await t.page.evaluate(() => document.querySelector('[data-act="title"]')?.textContent.trim() || null);
      t.equal(quitBtn, 'Save and quit to title', 'Pause reads Save and quit to title when saving works');
      t.expect(!(await t.page.$('[data-act="save"][disabled]')), 'Save now is enabled when saving works');
      await click(t, 'title');
      const s = await t.state();
      t.equal(s.scene, 'title', 'Save and quit to title returns directly to Title');
      t.expect(!!(await t.game('act', 'rawSave')), 'game was saved on quit');
    },
  },
];
