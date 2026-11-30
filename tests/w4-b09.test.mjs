// Wave 4 Batch W4-B09 regression tests (WF-4 state_machine_feel). W4-S2-05: tactile press feedback and reduced-motion-safe
// micro-transitions. Already on the branch (W3-B15 and W3-B07, tested in w3-b07/w3-b15): the :active detents on buttons,
// slots, tabs and touch buttons, the selected-slot lift, the toast entrance/bump/fade and zero motion under reduced motion.
// Built here: selecting a different hotbar slot eases the new slot up into its 2 px lift over 110 ms (ease-out); a hotbar
// rebuild that keeps the selection does not, and Settings Motion Reduced (or the OS query) skips it. The modal panel/dialog
// entrance is held as a tested patch for the Decision 175 follow-up (wf-7/wave-4-suites/W4-B09/panel-entrance.held.patch).
// Every check reads state (animations, computed style) and waits on state, never on time.
import { garden, click } from './helpers.mjs';
import { pageSize } from './page-guard.mjs';

const matrixY = (tr) => { const m = /^matrix\(([^)]+)\)$/.exec(tr || ''); return m ? m[1].split(',').map(Number) : null; };
const bodyCls = (t, c, on) => t.page.waitForFunction(([c, on]) => document.body.classList.contains(c) === on, [c, on], { timeout: 3000 }).then(() => true, () => false);

// Selects hotbar slot i through the game API and, in the same task, reads the new selected slot's animations
// (optionally paused at `at` ms to read its computed transform).
const selectAndRead = (t, i, at = null) => t.page.evaluate(([i, at]) => {
  window.__game.act('select', i);
  const s = document.querySelector('#hotbar .slot.sel');
  const an = s.getAnimations();
  const out = { arg: s.dataset.arg, an: an.map((a) => ({ ms: a.effect.getTiming().duration, ease: a.effect.getTiming().easing, from: (a.effect.getKeyframes()[0] || {}).transform || null })) };
  if (at != null && an[0]) { an[0].pause(); an[0].currentTime = at; out.mid = getComputedStyle(s).transform; an[0].play(); }
  return out;
}, [i, at]);
const slotCalm = (t) => t.page.waitForFunction(() => [...document.querySelectorAll('#hotbar .slot')].every((s) => s.getAnimations().length === 0), null, { timeout: 3000 }).then(() => true, () => false);
const selTransform = (t) => t.page.evaluate(() => getComputedStyle(document.querySelector('#hotbar .slot.sel')).transform);

export const tests = [
  {
    name: 'W4-S2-05: a newly selected hotbar slot eases up into its lift over 110 ms; a rebuild that keeps the selection and reduced motion do not',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.game('scene', 'game');
      await t.game('act', 'select', 0);
      t.expect(await slotCalm(t), 'no slot animates before the selection changes');

      const a = await selectAndRead(t, 2, 55);
      t.equal(a.arg, '2', 'slot 3 is selected');
      t.equal(a.an.map((x) => [x.ms, x.ease, x.from]), [[110, 'ease-out', 'none']], 'the new slot runs one 110 ms ease-out lift from rest');
      const m = matrixY(a.mid);
      t.expect(!!m && m[0] === 1 && m[3] === 1 && m[4] === 0 && m[5] < 0 && m[5] > -2, `half-way the slot is between rest and its 2 px lift (${a.mid})`);
      t.expect(await slotCalm(t), 'the lift finishes (waited on state)');
      t.equal(await selTransform(t), 'matrix(1, 0, 0, 1, 0, -2)', 'the selected slot settles 2 px proud');

      // A real click on another slot selects it and it settles lifted.
      await t.page.click('#hotbar [data-act="hot"][data-arg="4"]');
      const clicked = await t.page.waitForFunction(() => document.querySelector('#hotbar .slot.sel')?.dataset.arg === '4', null, { timeout: 3000 }).then(() => true, () => false);
      t.expect(clicked, 'clicking slot 5 selects it');
      t.expect(await slotCalm(t), 'its lift finishes');
      t.equal(await selTransform(t), 'matrix(1, 0, 0, 1, 0, -2)', 'slot 5 settles 2 px proud');

      // The hotbar is rebuilt (Smart tool auto-use toggled) but the selection stays: no lift replays.
      await t.page.evaluate(() => { window.__w4b09 = document.querySelector('#hotbar .slot.sel'); });
      await t.game('scene', 'settings');
      await click(t, 'smartAuto', 'off');
      await t.game('scene', 'game');
      const re = await t.page.evaluate(() => { const s = document.querySelector('#hotbar .slot.sel'); return { rebuilt: s !== window.__w4b09, arg: s.dataset.arg, an: s.getAnimations().length }; });
      t.equal(re, { rebuilt: true, arg: '4', an: 0 }, 'a rebuild that keeps slot 5 selected plays no lift');
      await t.game('scene', 'settings');
      await click(t, 'smartAuto', 'on');

      // Reduced motion: the selection snaps.
      await click(t, 'motion', 'reduced');
      t.expect(await bodyCls(t, 'reduced', true), 'Motion Reduced sets body.reduced');
      await t.game('scene', 'game');
      const r = await selectAndRead(t, 1);
      t.equal({ arg: r.arg, an: r.an.length }, { arg: '1', an: 0 }, 'Reduced: slot 2 is selected with no lift animation');
      t.equal(await selTransform(t), 'matrix(1, 0, 0, 1, 0, -2)', 'Reduced: it still sits 2 px proud at once');
      await t.game('scene', 'settings');
      await click(t, 'motion', 'auto');
      await t.game('scene', 'game');
      await pageSize(t, 'in play');
    },
  },
];

