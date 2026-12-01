// Wave 4 batch W4-B17 regression tests (WF-6 technical_polish).
// W6-S6-06: two tabs never overwrite each other's progress silently (farm-sim's W4-B24 pattern, garden-sim's save key
// garvan-save). Before writing, saveGame() compares the stored save's savedAt with the one this tab last started from,
// loaded or wrote (app.lastSaveAt, adopted in startGame); a newer save this tab did not write holds the save even when
// its storage event never arrived, and another tab's storage event asks at once. Either way the player gets the
// "Saved in another tab" prompt: Reload (plays on from the newer save) or Overwrite (saves this game over it). Escape
// decides later and the next save asks again; on the way to the Title it only holds. A save without savedAt (an older
// build) is saved over as before; storage blocked or full never errors or asks. theme-color (Owner Decision 2) and the
// audioList / audioRender probe hooks were already built (55e2ee0 W2-B05; tests/w2-b05).
// W6-S4-17 (grooms alias of bld-brides, no bld-grooms.webp: 84a8cf2; tests/w2-b05, w2-b16, w2-b20) and W6-S6-07 (no
// boot toast on the Title: f5fb882 W3-B05, tests/w3-b05; 160-slot particle pool: 2be9ca0 W3-B11, tests/w2-b04;
// SAMPLES.md counts 49 WebP files: 54da496 W4-B15, tests/w4-b15) were already done; nothing is built for them here.
import { garden } from './helpers.mjs';

const KEY = 'garvan-save';
const st = (p) => p.evaluate(() => window.__game.getState());
const act = (p, ...a) => p.evaluate((a) => window.__game.act(...a), a);
const raw = (p) => p.evaluate((k) => localStorage.getItem(k), KEY);
const moneyOf = (s) => JSON.parse(s).state.money;
// Write the stored save from inside a page (no storage event reaches that page itself): savedAt moved by dt ms (null
// drops it, as an older build's save would have none) and the money set, so the test can tell whose save it is.
const plant = (p, dt, money) => p.evaluate(([k, dt, money]) => {
  const o = JSON.parse(localStorage.getItem(k));
  if (dt == null) delete o.savedAt; else o.savedAt = Date.now() + dt;
  o.state.money = money;
  localStorage.setItem(k, JSON.stringify(o));
}, [KEY, dt, money]);
const waitModal = async (t, p, want, what) => {
  const ok = await p.waitForFunction((w) => window.__game.getState().modal === w, want, { timeout: 8000 }).then(() => true, () => false);
  if (!ok) t.fail(`${what}: modal stayed ${JSON.stringify((await st(p)).modal)}, wanted ${want}`);
  return ok;
};

export const tests = [
  {
    name: 'W6-S6-06: two real tabs: a newer save from the other tab is never overwritten silently; Reload and Overwrite',
    viewports: ['desktop'],
    async run(t) {
      const A = t.page;
      await t.seed(31);
      await t.game('newGame', { seed: 31, paused: true });
      await t.game('setState', { money: 1111 });
      t.equal(await act(A, 'save'), true, 'tab A saves');

      // Tab B: the same game, continued from the Title like a player would.
      const B = await A.context().newPage();
      const errs = [];
      B.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      B.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
      await B.goto(A.url(), { waitUntil: 'load' });
      await B.waitForFunction(() => !!window.__game && window.__game.getState().modal === 'title');
      await B.click('[data-act="continue"]');
      await B.evaluate(() => window.__game.pause());
      t.equal((await st(B)).money, 1111, 'tab B continues tab A\'s save');

      // 1) A saves newer progress: B is asked at once (storage event) and B's own save is held.
      await t.game('setState', { money: 2222 });
      t.equal(await act(A, 'save'), true, 'tab A saves newer progress');
      await waitModal(t, B, 'tab', 'tab B after tab A saved');
      const txt = await B.textContent('#screen');
      t.expect(/Saved in another tab/.test(txt) && /Reload/.test(txt) && /Overwrite/.test(txt), `prompt names the choice (${txt.replace(/\s+/g, ' ').slice(0, 160)})`);
      const focus = await B.waitForFunction(() => document.activeElement && document.activeElement.dataset && document.activeElement.dataset.act === 'continue', null, { timeout: 4000 }).then(() => true, () => false);
      t.expect(focus, 'Reload has the focus');
      t.equal(await act(B, 'save'), false, 'tab B does not save over the newer save');
      t.equal(moneyOf(await raw(B)), 2222, 'tab A\'s newer save is still stored');
      t.equal((await st(B)).saveLocked, false, 'nothing locks saving (Owner Decision 14)');

      // 2) Reload plays on from the newer save.
      await B.click('[data-act="continue"]');
      let s = await st(B);
      t.equal([s.scene, s.modal, s.money], ['game', null, 2222], 'Reload: tab B plays on from tab A\'s newer save');
      t.equal(await act(B, 'save'), true, 'after Reload tab B saves normally');
      await waitModal(t, A, 'tab', 'tab A after tab B saved');
      await A.click('[data-act="continue"]');
      await t.game('pause');

      // 3) The storage event never arrived (B writes the newer save itself, so B gets no event): the savedAt check
      //    still holds B's next save and asks. Escape decides later; the next save asks again.
      await plant(B, 5000, 3333);
      t.equal((await st(B)).modal, null, 'no storage event in the tab that wrote');
      t.equal(await act(B, 'save'), false, 'missed event: tab B still does not save over the newer save');
      t.equal((await st(B)).modal, 'tab', 'missed event: tab B is asked');
      t.equal(moneyOf(await raw(B)), 3333, 'missed event: the newer save is untouched');
      await B.keyboard.press('Escape');
      await waitModal(t, B, null, 'Escape closes the prompt');
      t.equal(await act(B, 'save'), false, 'after Escape the next save still holds');
      t.equal((await st(B)).modal, 'tab', 'after Escape the next save asks again');

      // 4) Overwrite saves this game over the other tab's.
      await B.evaluate(() => { window.__gwApp.gm.S.money = 4444; });
      await B.click('[data-act="tabOver"]');
      s = await st(B);
      t.equal(s.modal, null, 'Overwrite closes the prompt');
      t.equal(moneyOf(await raw(B)), 4444, 'Overwrite: tab B\'s game is stored');
      t.expect(s.toasts.some((m) => /Game saved/.test(m)), `Overwrite confirms (toasts: ${s.toasts.join(' | ')})`);
      t.equal(await act(B, 'save'), true, 'after Overwrite tab B saves without asking');
      t.equal((await st(B)).modal, null, 'and no prompt');

      // 5) A save without savedAt (an older build) is saved over as before.
      await plant(B, null, 5555);
      t.equal(await act(B, 'save'), true, 'a save without savedAt is saved over');
      t.equal((await st(B)).modal, null, 'without asking');

      // 6) Pause > Save now with a newer save stored: the prompt replaces Pause, with no "unavailable" toast.
      await B.evaluate(() => window.__game.scene('pause'));
      await plant(B, 5000, 6666);
      const toastsBefore = (await st(B)).toasts.length;
      await B.click('[data-act="save"]');
      s = await st(B);
      t.equal(s.modal, 'tab', 'Pause > Save now asks');
      t.equal(s.toasts.length, toastsBefore, 'and shows no misleading toast');

      // 7) On the way to the Title it only holds: no prompt, the newer save untouched.
      await B.evaluate(() => window.__game.scene('title'));
      s = await st(B);
      t.equal([s.scene, s.modal], ['title', 'title'], 'quit to the Title lands on the Title');
      t.equal(moneyOf(await raw(B)), 6666, 'quit to the Title leaves the newer save untouched');
      t.equal(errs, [], 'tab B logged no errors');
      await B.close();
    },
  },
  {
    name: 'W6-S6-06: the "Saved in another tab" prompt fits, keeps 44 px buttons and the contrast, and works by keyboard and touch',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      t.equal(await t.game('act', 'save'), true, 'saves');
      await plant(t.page, 5000, 777);
      t.equal(await t.game('act', 'save'), false, 'held');
      await waitModal(t, t.page, 'tab', 'prompt opens');
      await t.waitForAnimations();
      await t.checkLayout();
      const btn = await t.page.evaluate(() => [...document.querySelectorAll('#screen [data-act="continue"], #screen [data-act="tabOver"]')].map((b) => { const r = b.getBoundingClientRect(); return [b.dataset.act, Math.round(r.width), Math.round(r.height)]; }));
      t.equal(btn.length, 2, 'Reload and Overwrite');
      t.expect(btn.every(([, w, h]) => w >= 44 && h >= 44), `both buttons are at least 44 px (${JSON.stringify(btn)})`);
      const { contrastReport } = await import('./helpers.mjs');
      const cr = await contrastReport(t.page);
      t.equal(cr.fails.length, 0, `prompt text passes WCAG contrast (${JSON.stringify(cr.fails).slice(0, 200)})`);
      await t.shot('w4-b17-tab-conflict');
      if (t.viewport === 'desktop') {
        // Keyboard: Tab to Overwrite, Enter.
        await t.page.waitForFunction(() => document.activeElement && document.activeElement.dataset.act === 'continue', null, { timeout: 4000 }).catch(() => t.fail('Reload is not focused'));
        await t.page.keyboard.press('Tab');
        t.equal(await t.page.evaluate(() => document.activeElement.dataset.act), 'tabOver', 'Tab reaches Overwrite');
        await t.page.keyboard.press('Enter');
        await waitModal(t, t.page, null, 'Enter on Overwrite');
        t.expect(moneyOf(await raw(t.page)) !== 777, 'keyboard Overwrite stored this game');
      } else {
        await t.page.tap('#screen [data-act="continue"]');
        await waitModal(t, t.page, null, 'tap on Reload');
        t.equal((await t.state()).money, 777, 'touch Reload plays on from the newer save');
      }
    },
  },
  {
    name: 'W6-S6-06: storage blocked: saving fails quietly, a storage event never asks',
    viewports: ['desktop'],
    initScript: () => {
      const no = () => { throw new Error('storage blocked'); };
      Object.defineProperty(window, 'localStorage', { get: no, configurable: true });
    },
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      t.equal(await t.game('act', 'save'), false, 'blocked storage: save returns false');
      await t.page.evaluate((k) => window.dispatchEvent(new StorageEvent('storage', { key: k, newValue: JSON.stringify({ v: 2, savedAt: Date.now() + 60000, state: {} }) })), KEY);
      await t.waitFrames(2);
      t.equal((await t.state()).modal, null, 'blocked storage: no prompt');
    },
  },
  {
    name: 'W6-S6-06: storage full: saving fails quietly and never asks',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      t.equal(await t.game('act', 'save'), true, 'saves');
      await t.page.evaluate(() => { Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); }; });
      t.equal(await t.game('act', 'save'), false, 'full storage: save returns false');
      t.equal((await t.state()).modal, null, 'full storage: no prompt');
    },
  },
];
