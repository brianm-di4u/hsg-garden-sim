// Wave 4 Batch W4-B10 regression tests (WF-5 ux_architecture).
// W5-P-N06: a held (repeating) Space/Enter, or one pressed within 180 ms of a modal opening, does not activate the
// modal's focused button; a fresh press after that window does. Programmatic hooks (window.__game.scene / act) and
// clicks are not guarded, and key rebinding still takes Space. Clicking the dark scrim outside the panel closes only
// the informational modals (help, about, sign, journal, inventory, board, supplies, storage, shop, settings, pause),
// the same way Esc does (Back to Pause or the Board), and never a card, the day summary, bed, a dialogue or a confirm.
// W5-S1-05: Help keeps its three WAI-ARIA tabs (Controls, Daily Shift, Seasons & Facts; all panels mounted, inactive ones
// hidden) as a one-row sideways strip on narrow screens like the Journal's (ruling 7), names the yard the way the map
// does (Maintenance Yard, Yard, the MAINTENANCE sign), lists Sound (N, or the Menu's Sound when Mute has no key,
// Decision 176), Smart tool auto-use, the Give row and the Journal tabs; the shops show Pack: X/24 like the bench and
// Lights Storage.
// Every wait is on state (performance.now() against app.ui.openedAt, modal ids), never on time.
import { garden, click, contrastReport } from './helpers.mjs';
import { pageSize } from './page-guard.mjs';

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
      if (t.viewport === 'mobile') { // the smallest phone too
        await t.page.setViewportSize({ width: 320, height: 568 });
        await t.game('scene', 'pause');
        await t.shot('w4-b10-scrim-before-320x568');
        await scrim(t);
        t.equal(await modal(t), null, 'a scrim tap closes Pause at 320x568');
        await t.shot('w4-b10-scrim-after-320x568');
        await t.page.setViewportSize({ width: t.vp.width, height: t.vp.height });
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
  {
    name: 'W5-S1-05: Help tabs in one row, the yard named as on the map, Sound/Smart auto-use/Give/Journal copy, and Pack: X/24 in every shop',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const st = await t.state();
      t.equal(st.buildings.find((b) => b.id === 'barn').label, 'MAINTENANCE', 'the barn is signed MAINTENANCE');
      const posts = await t.page.evaluate(() => window.__gwApp.gm.world.fixed.filter((f) => f.t === 'fingerpost').map((f) => f.title));
      t.expect(posts.some((f) => /^Maintenance Yard/.test(f)), `fingerposts name the Maintenance Yard (${posts.filter((f) => /Yard/.test(f)).join('; ')})`);

      await t.game('scene', 'help');
      const help = await t.page.evaluate(() => ({
        all: document.getElementById('screen').textContent,
        tabs: [...document.querySelectorAll('#screen [role=tab]')].map((b) => b.textContent),
        hidden: [...document.querySelectorAll('#screen [role=tabpanel]')].map((p) => p.hidden),
        controls: document.getElementById('hpanel-controls').textContent,
        shift: document.getElementById('hpanel-shift').textContent,
      }));
      t.equal(help.tabs, ['Controls', 'Daily Shift', 'Seasons & Facts'], 'three Help tabs');
      t.equal(help.hidden, [false, true, true], 'all three panels mounted, the inactive two hidden');
      t.expect(/Controls/.test(help.all) && /work orders/i.test(help.all) && /game content/i.test(help.all), 'the text screens.test:21 reads is still there');
      t.expect(!/maintenance barn/i.test(help.all), 'no "maintenance barn"');
      t.expect(/in the Maintenance Yard \(Yard on the map\)/.test(help.shift) && /signed MAINTENANCE/.test(help.shift), 'Daily Shift names the Maintenance Yard, the map\'s Yard and the MAINTENANCE sign');
      t.expect(/Q\s*R, mouse wheel/.test(help.controls), 'hotbar: Q / R and the mouse wheel');
      t.expect(/Pack · Journal · Map · Menu/.test(help.controls), 'Pack, Journal, Map and Menu keys');
      t.expect(/Sound on \/ off\s*N · Sound in the Menu/.test(help.controls), 'Sound: N, or the Menu\'s Sound button');
      t.expect(/Smart tool auto-use/.test(help.controls), 'Smart tool auto-use is explained');
      t.expect(/Give button/.test(help.shift) && /one gift a day each/.test(help.shift), 'the Give row is explained');
      await t.game('scene', 'journal');
      const jt = await t.page.evaluate(() => [...document.querySelectorAll('#screen [role=tab]')].map((b) => b.textContent).join(', '));
      t.expect(help.shift.includes(`Journal tabs (${jt})`), `Help lists the Journal tabs as the Journal shows them (${jt})`);
      t.expect(/board in the Maintenance Yard/.test(await t.page.textContent('#jpanel-orders')), 'Journal Orders says the board is in the Maintenance Yard');

      // Decision 176: Mute can be left without a key; the row then points to the Menu only.
      await t.page.evaluate(() => { window.__w4b10mute = window.__gwApp.settings.keys.mute; window.__gwApp.settings.keys.mute = []; });
      await t.game('scene', 'help');
      t.expect(/Sound on \/ off\s*Sound in the Menu/.test(await t.page.textContent('#hpanel-controls')), 'with Mute unbound the row reads Sound in the Menu');
      await t.page.evaluate(() => { window.__gwApp.settings.keys.mute = window.__w4b10mute; });

      // Help at desktop, 390x844 and 320x568: one tab row (a sideways strip when narrow) with the selected tab in view.
      const sizes = t.viewport === 'mobile' ? [[390, 844], [320, 568]] : [[1280, 800]];
      for (const [w, h] of sizes) {
        await t.page.setViewportSize({ width: w, height: h });
        await t.game('scene', 'help');
        for (const tab of ['controls', 'shift', 'seasons']) {
          await t.page.click(`#screen [data-act="htab"][data-arg="${tab}"]`);
          const ok = await t.page.waitForFunction((tab) => {
            const s = document.querySelector('#screen [role=tablist]'), on = s && s.querySelector('.on');
            if (!on || on.dataset.arg !== tab) return false;
            const sr = s.getBoundingClientRect(), r = on.getBoundingClientRect();
            return r.left >= sr.left - 1 && r.right <= sr.right + 1;
          }, tab, { timeout: 3000 }).then(() => true, () => false);
          t.expect(ok, `${w}x${h} ${tab}: the selected tab is fully in view`);
          const m = await t.page.evaluate(() => {
            const tabs = [...document.querySelectorAll('#screen [role=tab]')].map((b) => b.getBoundingClientRect());
            const p = document.querySelector('#screen .panel');
            return { rows: new Set(tabs.map((r) => Math.round(r.top))).size, hts: tabs.map((r) => Math.round(r.height)), over: p.scrollHeight - p.clientHeight, ph: Math.round(p.getBoundingClientRect().height) };
          });
          t.equal(m.rows, 1, `${w}x${h} ${tab}: the Help tabs sit in one row`);
          t.expect(m.hts.every((x) => x <= 52), `${w}x${h} ${tab}: every tab label stays on one line (heights ${m.hts})`);
          t.log(`${w}x${h} help ${tab}: panel ${m.ph} px tall, ${m.over} px to scroll`);
          if (w >= 390) t.expect(m.over <= 0, `${w}x${h} ${tab}: the whole tab fits without scrolling (${m.over} px over)`);
          t.equal((await contrastReport(t.page)).fails.length, 0, `${w}x${h} ${tab}: contrast passes`);
          await t.checkLayout();
          await t.shot(`w4-b10-help-${tab}-${w}x${h}`);
        }
      }
      await t.page.setViewportSize({ width: t.vp.width, height: t.vp.height });
      await t.game('scene', 'help');
      await pageSize(t, 'with Help open');
      await t.game('act', 'closeAll');

      // Pack: X/24 beside the title at the supply bench, Lights Storage and the shops.
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const inv = await t.page.evaluate(() => { const v = window.__gwApp.gm.S.inv; return `Pack: ${v.filter(Boolean).length}/${v.length}`; });
      t.expect(inv.endsWith('/24'), `the Pack has 24 slots (${inv})`);
      for (const m of ['supplies', 'storage', 'shop']) {
        await t.game('scene', m);
        const head = await t.page.textContent('#screen .panel > .row.spread');
        t.expect(head.includes(inv), `${m} header shows ${inv} (${head.replace(/\s+/g, ' ').trim()})`);
        await t.checkLayout();
        if (m === 'shop') await t.shot('w4-b10-shop-pack');
      }
      await t.game('act', 'closeAll');
    },
  },
];
