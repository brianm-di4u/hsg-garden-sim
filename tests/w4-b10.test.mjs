// Wave 4 Batch W4-B10 regression tests (WF-5 ux_architecture).
// W5-P-N06: a held (repeating) Space/Enter, or one pressed within 180 ms of a modal opening, does not activate the
// modal's focused button; a fresh press after that window does. Programmatic hooks (window.__game.scene / act) and
// clicks are not guarded, and key rebinding still takes Space. Clicking the dark scrim outside the panel closes only
// the informational modals (help, about, sign, journal, inventory, board, supplies, storage, shop, settings, pause),
// the same way Esc does (Back to Pause or the Board), and never a card, the day summary, bed, a dialogue or a confirm.
// Every wait is on state (performance.now() against app.ui.openedAt, modal ids), never on time.
import { garden, click } from './helpers.mjs';

const ui = (t) => t.page.evaluate(() => ({ modal: window.__gwApp.ui.modal, openedAt: window.__gwApp.ui.openedAt, rebinding: window.__gwApp.ui.rebinding, now: performance.now() }));
const setOpenedAt = (t, dt) => t.page.evaluate((dt) => { window.__gwApp.ui.openedAt = performance.now() + dt; }, dt);
const windowOver = (t) => t.page.waitForFunction(() => performance.now() - window.__gwApp.ui.openedAt >= 180, null, { timeout: 5000 }).then(() => true, () => false);
const modal = async (t) => (await t.state()).modal;

// A real click (desktop) or tap (mobile) on the scrim's top-left corner, which is #screen's own padding.
async function scrim(t) {
  const hit = await t.page.evaluate(() => document.elementFromPoint(3, 3)?.id || null);
  t.equal(hit, 'screen', `the scrim corner (3,3) is #screen itself (${await modal(t)})`);
  if (t.viewport === 'mobile') await t.page.touchscreen.tap(3, 3); else await t.page.mouse.click(3, 3);
}

export const tests = [
  {
    name: 'W5-P-N06: Space/Enter key repeat and the first 180 ms after a modal opens never activate its focused button; later presses, hooks and rebinding work',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });

      // A modal opened by a test hook is not guarded.
      await t.game('scene', 'pause');
      t.equal((await ui(t)).openedAt, -1e9, 'a hook-opened modal leaves no guard window');

      // A modal opened by the player records openedAt (Enter on Pause > Help).
      await t.page.focus('#screen [data-act="open"][data-arg="help"]');
      const t0 = (await ui(t)).now;
      await t.page.keyboard.down('Enter');
      let u = await ui(t);
      t.equal(u.modal, 'help', 'Enter on Help opens Help');
      t.expect(u.openedAt >= t0 && u.openedAt <= u.now, `openModal recorded openedAt (${(u.now - u.openedAt).toFixed(1)} ms ago)`);
      t.equal(await t.page.evaluate(() => document.activeElement?.dataset.act), 'close', 'Help focuses its Back button');

      // Key repeat: the still-held Enter repeats after the window is over and does not press Back.
      await setOpenedAt(t, -1000);
      await t.page.keyboard.down('Enter'); // Playwright sends repeat: true for a key already down
      t.equal(await modal(t), 'help', 'a repeating Enter does not activate Back');
      await t.page.keyboard.up('Enter');

      // The real 180 ms window, in one page task: a fresh press right after a click-opened Help is held back,
      // the same press once 180 ms have passed is not.
      await t.page.keyboard.press('Escape');
      t.equal(await modal(t), 'pause', 'Esc goes Back to Pause');
      const early = await t.page.evaluate(() => {
        document.querySelector('#screen [data-act="open"][data-arg="help"]').click();
        const ev = new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true });
        document.activeElement.dispatchEvent(ev);
        const sp = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
        document.activeElement.dispatchEvent(sp);
        return { modal: window.__gwApp.ui.modal, enter: ev.defaultPrevented, space: sp.defaultPrevented, dt: performance.now() - window.__gwApp.ui.openedAt };
      });
      t.equal(early.modal, 'help', 'clicking Help opens it');
      t.expect(early.dt < 180, `the presses come ${early.dt.toFixed(1)} ms after the modal opened`);
      t.equal([early.enter, early.space], [true, true], 'Enter and Space inside the 180 ms window are held back (default prevented)');
      t.expect(await windowOver(t), 'the 180 ms window ends (waited on performance.now())');
      const late = await t.page.evaluate(() => {
        const r = {};
        for (const [code, key] of [['Enter', 'Enter'], ['Space', ' '], ['KeyA', 'a']]) { const ev = new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true }); document.activeElement.dispatchEvent(ev); r[code] = ev.defaultPrevented; }
        return r;
      });
      t.equal(late, { Enter: false, Space: false, KeyA: false }, 'after the window Enter and Space keep their default (button activation)');

      // Real keys inside the window: Enter and Space on the focused Back do nothing.
      await setOpenedAt(t, 60000);
      await t.page.keyboard.press('Enter');
      await t.page.keyboard.press('Space');
      t.equal(await modal(t), 'help', 'Enter and Space inside the window leave Help open');

      // Real keys after the window: deliberate activation works (Enter on Back, then Space on Journal).
      await setOpenedAt(t, -1000);
      await t.page.keyboard.press('Enter');
      t.equal(await modal(t), 'pause', 'a fresh Enter after the window presses Back');
      t.expect(await windowOver(t), 'Pause guard window over');
      await t.page.focus('#screen [data-act="open"][data-arg="journal"]');
      await t.page.keyboard.press('Space');
      t.equal(await modal(t), 'journal', 'a fresh Space after the window presses Journal');
      await t.game('act', 'closeAll');

      // Space as Use at the barn opens the work-order board; the held Space and Enter repeats do not press Start shift.
      await garden(t, { seed: 7, day: 0, at: 'board', time: 364 });
      await t.game('scene', 'game');
      await t.game('act', 'face', 'up');
      await t.page.keyboard.down('Space');
      await t.game('step', 2);
      u = await ui(t);
      t.equal(u.modal, 'board', 'Space at the barn opens the board');
      t.expect(u.openedAt > 0, 'the board opened by the game loop records openedAt');
      t.equal(await t.page.evaluate(() => document.activeElement?.textContent.trim()), 'Start shift', 'Start shift is focused');
      await t.page.keyboard.down('Space');
      await t.page.keyboard.down('Space');
      await t.page.keyboard.up('Space');
      t.equal(await modal(t), 'board', 'held Space (repeats, then release) does not press Start shift');
      await setOpenedAt(t, 60000);
      await t.page.keyboard.down('Enter'); // a fresh press inside the window
      await setOpenedAt(t, -1000);
      await t.page.keyboard.down('Enter'); // its repeat after the window
      await t.page.keyboard.up('Enter');
      t.equal(await modal(t), 'board', 'an Enter pressed inside the window and held does not press Start shift either');
      await t.page.keyboard.press('Enter');
      t.equal(await modal(t), null, 'a fresh Enter after the window starts the shift');

      // A hook-opened board is unguarded: Enter at once closes it.
      await t.game('scene', 'board');
      await t.page.keyboard.press('Enter');
      t.equal(await modal(t), null, 'Enter right after a hook-opened board starts the shift');

      // Rebinding still takes Space at once (W3-B14 f67648d), even inside a guard window.
      await t.game('scene', 'settings');
      await click(t, 'rebind', 'talk');
      t.equal((await ui(t)).rebinding, 'talk', 'Talk waits for a key');
      await setOpenedAt(t, 60000);
      await t.page.keyboard.press('Space');
      const keys = (await t.state()).settings.keys;
      t.equal(keys.talk[0], 'Space', 'Space is bound to Talk while rebinding');
      t.equal(keys.use.includes('Space'), false, 'Use gave Space up');
      await setOpenedAt(t, -1000);
      await click(t, 'resetkeys');
      t.equal((await t.state()).settings.keys.use[0], 'Space', 'Reset keys puts Space back on Use');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-P-N06: clicking the scrim closes only informational modals, like Esc (Back to Pause), never cards, summary, bed, dialogue or confirms',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      for (const m of ['help', 'about', 'sign', 'journal', 'inventory', 'board', 'supplies', 'storage', 'shop', 'settings', 'pause']) {
        await t.game('scene', m);
        t.equal(await modal(t), m, `${m} is open`);
        if (m === 'pause') await t.shot('w4-b10-scrim-before');
        await scrim(t);
        t.equal(await modal(t), null, `a scrim click closes ${m}`);
        if (m === 'pause') await t.shot('w4-b10-scrim-after');
      }

      // Opened from Pause, Help's scrim goes Back to Pause, as Esc and the Back button do.
      await t.game('scene', 'pause');
      await click(t, 'open', 'help');
      t.equal(await modal(t), 'help', 'Help from Pause');
      await scrim(t);
      t.equal(await modal(t), 'pause', 'the scrim goes Back to Pause');
      await click(t, 'open', 'help');
      await t.page.keyboard.press('Escape');
      t.equal(await modal(t), 'pause', 'Esc goes Back to Pause too');
      await scrim(t);
      t.equal(await modal(t), null, 'the scrim then closes Pause');

      // Modals with a decision or an unread story stay open.
      for (const m of ['card', 'summary', 'bed', 'confirmNewGame', 'confirmQuit']) {
        await t.game('scene', m);
        const was = await modal(t);
        t.equal(was, m, `${m} is open`);
        await scrim(t);
        t.equal(await modal(t), m, `a scrim click leaves ${m} open`);
        await t.game('act', 'closeAll');
      }
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.game('act', 'talk', 'ruth');
      t.equal(await modal(t), 'dialog', 'talking to Ruth opens the dialogue');
      await scrim(t);
      t.equal(await modal(t), 'dialog', 'a scrim click leaves the dialogue open');
      await t.game('act', 'closeAll');

      // While a key is being rebound the scrim cancels the rebinding (as Esc does) and Settings stays open.
      await t.game('scene', 'settings');
      await click(t, 'rebind', 'eat');
      t.equal((await ui(t)).rebinding, 'eat', 'Eat waits for a key');
      await scrim(t);
      const r = await ui(t);
      t.equal([r.modal, r.rebinding], ['settings', null], 'the scrim cancels the rebinding and keeps Settings open');

      // A press that starts on a button and is released on the scrim (desktop drag) closes nothing.
      if (t.viewport === 'desktop') {
        const b = await (await t.page.$('#screen [data-act="close"]')).boundingBox();
        await t.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
        await t.page.mouse.down();
        await t.page.mouse.move(3, 3);
        await t.page.mouse.up();
        t.equal(await modal(t), 'settings', 'a drag from Close out to the scrim leaves Settings open');
      }
      await t.game('act', 'closeAll');
    },
  },
];
