// Wave 3 Batch W3-B14 regression tests (WF-5 input_accessibility): W5-P-N03 safe key rebinding (bare modifiers and
// Tab refused, a stolen sole key swaps instead of doubling up, Reset and toggles disarm a pending rebind) and
// keyboard activation of the touch A/B buttons. Each test logs the page size against the 665,600-char guard (ruling 6).
import { garden, click } from './helpers.mjs';

const pageChars = (t) => t.page.evaluate(() => document.documentElement.outerHTML.length);
const rebinding = (t) => t.page.evaluate(() => window.__gwApp.ui.rebinding);
const DEF = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], use: ['Space', 'KeyJ'], talk: ['KeyE', 'KeyK'], eat: ['KeyF'], prev: ['KeyQ'], next: ['KeyR'], inv: ['KeyI', 'KeyB'], journal: ['KeyL'], map: ['KeyM'], pause: ['Escape'] };

export const tests = [
  {
    name: 'W5-P-N03: rebinding refuses bare modifiers and Tab, swaps a stolen sole key, and Reset/toggles disarm it',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.game('scene', 'settings');
      const def = (await t.state()).settings.keys;
      for (const [a, codes] of Object.entries(DEF)) t.equal(def[a], codes, `default ${a} keys`);

      // 1) Bare modifiers and Tab are refused with a notice; the rebind stays armed and nothing changes.
      await click(t, 'rebind', 'use');
      for (const code of ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'AltLeft', 'MetaLeft', 'CapsLock', 'Tab']) {
        await t.page.keyboard.press(code);
        const s = await t.state();
        t.equal(s.settings.keys.use, ['Space', 'KeyJ'], `${code} is not bound to Use`);
        t.expect(!Object.values(s.settings.keys).flat().includes(code), `${code} is bound to nothing`);
        t.equal(await rebinding(t), 'use', `the rebind is still waiting after ${code}`);
      }
      const notes = (await t.state()).toasts;
      t.expect(notes.includes('Tab is reserved for keyboard navigation.') && notes.includes('Choose a non-modifier key.'), `refusals are explained (${JSON.stringify(notes.slice(-3))})`);

      // 2) Stealing Eat's only key (F) for Use swaps Use's primary (Space) onto Eat: a swap, not a shared key.
      await t.page.keyboard.press('KeyF');
      let s = await t.state();
      t.equal(s.settings.keys.use, ['KeyF', 'KeyJ'], 'Use is now F (J kept), Space left Use');
      t.equal(s.settings.keys.eat, ['Space'], 'Eat took Space in the swap');
      const all = Object.values(s.settings.keys).flat();
      t.equal(all.length, new Set(all).size, `no key is bound to two actions (${JSON.stringify(s.settings.keys)})`);
      t.expect(Object.values(s.settings.keys).every((c) => c.length >= 1), 'every action keeps at least one key');
      t.equal(s.srText, 'Key Space moved to Eat selected.', 'the swap is announced in #sr');
      t.expect(s.toasts.includes('Key Space moved to Eat selected.'), 'the swap is shown as a toast');
      t.equal(await rebinding(t), null, 'the rebind is done');

      // 3) Use's remaining non-primary key stolen by Talk: Use keeps F, nothing doubles up.
      await click(t, 'rebind', 'talk');
      await t.page.keyboard.press('KeyJ');
      s = await t.state();
      t.equal([s.settings.keys.talk, s.settings.keys.use], [['KeyJ', 'KeyE'], ['KeyF']], 'Talk took J; Use keeps F (it still has a key, so no swap)');

      // 4) A pending rebind is disarmed by Reset keys and by any other Settings control.
      await click(t, 'rebind', 'eat');
      t.equal(await rebinding(t), 'eat', 'rebind armed');
      await click(t, 'resetkeys');
      t.equal(await rebinding(t), null, 'Reset keys disarms the rebind');
      t.equal((await t.state()).settings.keys, DEF, 'Reset keys restores every default');
      await t.page.keyboard.press('KeyZ');
      t.equal((await t.state()).settings.keys, DEF, 'a key pressed after Reset binds nothing');
      await click(t, 'rebind', 'eat');
      await click(t, 'contrast', 'on');
      t.equal(await rebinding(t), null, 'a Settings toggle disarms the rebind');
      await t.page.keyboard.press('KeyZ');
      t.equal((await t.state()).settings.keys.eat, ['KeyF'], 'a key pressed after the toggle binds nothing');
      await click(t, 'contrast', 'off');
      await t.game('act', 'closeAll');
      t.log(`outerHTML chars in game: ${await pageChars(t)} (${665600 - (await pageChars(t))} left under 665,600)`);
    },
  },
  {
    name: 'W5-P-N03: Tab-focused touch A/B buttons act on Enter (A uses, B talks)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await t.game('scene', 'settings');
      await click(t, 'touch', 'on');
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      t.equal(await t.page.evaluate(() => document.getElementById('touch').hidden), false, 'touch buttons are shown');
      const tgt = (await t.state()).target;
      await t.game('setState', { litter: { [tgt.x + ',' + tgt.y]: 'litter' } });
      await t.game('act', 'selectItem', 'grabber');
      t.equal((await t.state()).counts.litter, 1, 'one litter in front of the keeper');
      await t.page.focus('#btn-a');
      await t.page.keyboard.press('Enter');
      await t.game('step', 2);
      t.equal((await t.state()).counts.litter, 0, 'Enter on the focused A button picks up the litter');

      await t.page.evaluate(([x, y]) => { const n = window.__gwApp.gm.S.npcs.ruth; n.x = x + 0.5; n.y = y + 1; }, [tgt.x, tgt.y]);
      await t.page.focus('#btn-b');
      await t.page.keyboard.press('Enter');
      await t.game('step', 1);
      t.equal((await t.state()).modal, 'dialog', 'Enter on the focused B button talks to Ruth');
      await t.game('act', 'closeAll');
      await t.game('scene', 'settings');
      await click(t, 'touch', 'auto');
    },
  },
];
