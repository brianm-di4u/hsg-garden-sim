// Wave 4 Batch W4-B09 regression tests (WF-4 state_machine_feel). W4-S2-05: tactile press feedback and reduced-motion-safe
// micro-transitions. Already on the branch (W3-B15 and W3-B07, tested in w3-b07/w3-b15): the :active detents on buttons,
// slots, tabs and touch buttons, the selected-slot lift, the toast entrance/bump/fade and zero motion under reduced motion.
// Built here: (1) a modal panel or dialog enters over --mo-card (150 ms) with --ease-card-in, 6 px up into place, transform
// only (opacity and size never change, so contrast and 44 px audits read the same values mid-entrance), and __game.isIdle()
// is false while it runs, so screenshots and waitForStable wait for it; an in-modal patch does not replay it. (2) Selecting a
// different hotbar slot eases the new slot up into its 2 px lift over 110 ms (ease-out); a hotbar rebuild that keeps the
// selection does not. Both are skipped under Settings Motion Reduced and the OS query (Full overrides the OS).
// Every check reads state (animations, computed style, a game hook) and waits on state, never on time.
import { garden, click } from './helpers.mjs';
import { pageSize } from './page-guard.mjs';

// Opens a modal through the game API and, in the same task (so no frame can pass), reports the entrance animations on
// #screen's top element and isIdle(); with `at`, pauses the entrance there and reads the computed transform, opacity and rect.
const openAndRead = (t, how, at = null) => t.page.evaluate(([how, at]) => {
  const g = window.__game;
  if (how.talk) g.act('talk', how.talk); else g.scene(how.scene);
  const top = document.querySelector('#screen>*');
  const an = top.getAnimations();
  const inner = top.querySelector('.panel');
  const out = { cls: top.className, idle: g.isIdle(), an: an.map((a) => ({ name: a.animationName, ms: a.effect.getTiming().duration, ease: (a.effect.getKeyframes()[0] || {}).easing, from: (a.effect.getKeyframes()[0] || {}).transform || null })), innerAn: inner ? inner.getAnimations().length : 0 };
  if (at != null && an[0]) {
    an[0].pause(); an[0].currentTime = at;
    const cs = getComputedStyle(top), r = top.getBoundingClientRect();
    out.mid = { tr: cs.transform, op: cs.opacity, w: r.width, h: r.height, top: r.top };
    an[0].play();
  }
  return out;
}, [how, at]);
const settled = (t) => t.page.waitForFunction(() => { const top = document.querySelector('#screen>*'); return !!top && top.getAnimations().length === 0 && window.__game.isIdle(); }, null, { timeout: 4000 }).then(() => true, () => false);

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
    name: 'W4-S2-05: a modal panel or dialog enters 6 px up over 150 ms (transform only, isIdle waits), patches do not replay it, none under reduced motion',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.game('scene', 'game');
      t.expect(await t.waitForStable(8000), 'the game is idle before a modal opens');

      // Settings: one 'pin' entrance on the panel, 150 ms, the card-in curve, from translateY(6px); isIdle() false meanwhile.
      const s = await openAndRead(t, { scene: 'settings' }, 75);
      t.equal(s.cls, 'panel', 'Settings opens a .panel directly in #screen');
      t.equal(s.an.map((a) => a.name), ['pin'], 'the panel runs one entrance animation');
      t.equal(s.an[0] && s.an[0].ms, 150, 'entrance lasts --mo-card (150 ms)');
      t.equal(s.an[0] && s.an[0].ease, 'cubic-bezier(0.2, 0.8, 0.2, 1)', 'entrance eases with --ease-card-in');
      t.equal(s.an[0] && s.an[0].from, 'translateY(6px)', 'entrance starts 6 px below its place');
      t.equal(s.idle, false, '__game.isIdle() is false while the entrance runs');
      const m = matrixY(s.mid && s.mid.tr);
      t.expect(!!m && m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && m[4] === 0 && m[5] > 0 && m[5] < 6, `half-way the panel is only translated, 0-6 px down (${s.mid && s.mid.tr})`);
      t.equal(s.mid && s.mid.op, '1', 'half-way the panel is fully opaque (contrast audits read the same colours)');

      t.expect(await settled(t), 'the entrance finishes and isIdle() turns true (waited on state)');
      const fin = await t.page.evaluate(() => { const p = document.querySelector('#screen>.panel'), r = p.getBoundingClientRect(); return { tr: getComputedStyle(p).transform, w: r.width, h: r.height, top: r.top }; });
      t.equal(fin.tr, 'none', 'the settled panel has no transform');
      t.expect(s.mid && Math.abs(s.mid.w - fin.w) < 0.01 && Math.abs(s.mid.h - fin.h) < 0.01, `the panel keeps its size during the entrance (${s.mid && s.mid.w}x${s.mid && s.mid.h} vs ${fin.w}x${fin.h})`);
      t.expect(s.mid && s.mid.top - fin.top > 0 && s.mid.top - fin.top < 6, `half-way it sits ${s.mid && (s.mid.top - fin.top).toFixed(2)} px below its final place`);

      // An in-modal click patches the open panel (W3-B15): same node, no second entrance.
      await t.page.evaluate(() => { window.__w4b09 = document.querySelector('#screen>.panel'); });
      await click(t, 'text', '1.25');
      const patched = await t.page.evaluate(() => { const p = document.querySelector('#screen>.panel'); return { same: p === window.__w4b09, an: p.getAnimations().length }; });
      t.equal(patched, { same: true, an: 0 }, 'Text 125% patches the same panel and does not replay the entrance');
      await click(t, 'text', '1');

      // An NPC dialog: the .dialog wrapper enters, its inner .panel does not animate a second time.
      await t.game('scene', 'game');
      t.expect(await t.waitForStable(8000), 'idle again in play');
      const d = await openAndRead(t, { talk: 'ruth' });
      t.equal(d.cls, 'dialog', 'talking opens a .dialog in #screen');
      t.equal(d.an.map((a) => a.name), ['pin'], 'the dialog runs one entrance animation');
      t.equal(d.innerAn, 0, 'the panel inside the dialog does not animate on its own');
      t.expect(await settled(t), 'the dialog entrance finishes (waited on state)');

      // Settings Motion = Reduced: no entrance at all, and isIdle() stays true.
      await t.game('scene', 'settings');
      t.expect(await settled(t), 'settings settled');
      await click(t, 'motion', 'reduced');
      t.expect(await bodyCls(t, 'reduced', true), 'Motion Reduced sets body.reduced');
      await t.game('scene', 'game');
      t.expect(await t.waitForStable(8000), 'idle in play under reduced motion');
      const r = await openAndRead(t, { scene: 'inventory' });
      t.equal({ an: r.an.length, idle: r.idle }, { an: 0, idle: true }, 'Reduced: the Pack opens with no entrance and isIdle() true at once');

      // Follow system with the OS asking for reduced motion: none; Full overrides the OS and the entrance plays.
      await t.game('scene', 'settings');
      await click(t, 'motion', 'auto');
      await t.page.emulateMedia({ reducedMotion: 'reduce' });
      t.expect(await bodyCls(t, 'reduced', true), 'Follow system + OS reduce sets body.reduced');
      await t.game('scene', 'game');
      const os = await openAndRead(t, { scene: 'journal' });
      t.equal(os.an.length, 0, 'OS reduce: the Journal opens with no entrance');
      await t.game('scene', 'settings');
      await click(t, 'motion', 'full');
      t.expect(await bodyCls(t, 'motion-full', true), 'Motion Full sets body.motion-full');
      await t.game('scene', 'game');
      const full = await openAndRead(t, { scene: 'journal' });
      t.equal(full.an.map((a) => a.name), ['pin'], 'Full overrides the OS: the Journal entrance plays');
      t.expect(await settled(t), 'and finishes');
      await t.game('scene', 'settings');
      await click(t, 'motion', 'auto');
      await t.page.emulateMedia({ reducedMotion: 'no-preference' });
      await t.game('scene', 'game');
      await pageSize(t, 'in play');
    },
  },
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

