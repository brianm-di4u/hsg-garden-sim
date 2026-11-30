// Wave 3 Batch W3-B15 regression tests (WF-5 ui_mograph). W5-S4-04: body.reduced follows Settings Motion and the OS
// prefers-reduced-motion query (live), Motion = Full overrides the OS, and every CSS transition/animation is zero under
// reduced motion (also before boot, through the @media rule). Each test logs the page size against the 665,600-char guard (ruling 6).
// Every wait is on state (a class, a computed style, a game hook), never on time.
import { garden, click } from './helpers.mjs';

const pageChars = (t) => t.page.evaluate(() => document.documentElement.outerHTML.length);
const bodyCls = (t) => t.page.evaluate(() => ({ reduced: document.body.classList.contains('reduced'), full: document.body.classList.contains('motion-full') }));
const dur = (t, sel, prop = 'transitionDuration') => t.page.evaluate(([s, p]) => { const el = document.querySelector(s); return el ? getComputedStyle(el)[p] : null; }, [sel, prop]);
// Resolves false instead of throwing, so a broken build reports every failed assertion.
const waitBody = async (t, cls, on) => { const ok = await t.page.waitForFunction(([c, o]) => document.body.classList.contains(c) === o, [cls, on], { timeout: 3000 }).then(() => true, () => false); t.expect(ok, `body.${cls} becomes ${on}`); return ok; };

export const tests = [
  {
    name: 'W5-S4-04: body.reduced follows Settings Motion and the live OS query, Full overrides the OS, CSS motion is zero under reduced',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.game('scene', 'settings');
      t.equal((await t.state()).settings.motion, 'auto', 'Motion defaults to Follow system');
      t.equal(await bodyCls(t), { reduced: false, full: false }, 'no OS preference: neither body.reduced nor body.motion-full');
      t.equal(await dur(t, '#screen .btn'), '0.07s', 'buttons keep the 70 ms press transition at full motion');
      t.equal(await dur(t, '#pad'), '0.3s', 'the touch pad keeps its opacity transition at full motion');

      // The OS switches to reduced motion mid-session: Follow system picks it up without a reload.
      await t.page.emulateMedia({ reducedMotion: 'reduce' });
      await waitBody(t, 'reduced', true);
      t.equal((await t.state()).reduced, true, 'the canvas scene follows the OS change too');
      t.equal(await dur(t, '#screen .btn'), '0s', 'OS reduce: button transition is 0s');
      t.equal(await dur(t, '#pad'), '0s', 'OS reduce: the pad opacity transition is 0s');
      t.equal(await dur(t, '#wipe', 'animationName'), 'none', 'OS reduce: no CSS animation can run');

      // Before boot (no body class yet) the @media rule alone zeroes motion.
      const preBoot = await t.page.evaluate(() => { const b = document.body.classList; b.remove('reduced', 'motion-full'); const d = getComputedStyle(document.querySelector('#screen .btn')).transitionDuration; return d; });
      t.equal(preBoot, '0s', 'the prefers-reduced-motion @media rule zeroes motion without any body class');
      await click(t, 'motion', 'auto');
      await waitBody(t, 'reduced', true);

      // Motion = Full overrides the OS preference, in the canvas and in CSS.
      await click(t, 'motion', 'full');
      await waitBody(t, 'motion-full', true);
      t.equal(await bodyCls(t), { reduced: false, full: true }, 'Full: body.motion-full, no body.reduced, though the OS asks for reduce');
      t.equal((await t.state()).reduced, false, 'Full: the canvas scene animates');
      t.equal(await dur(t, '#screen .btn'), '0.07s', 'Full overrides the @media rule: the press transition is back');

      // Motion = Reduced with no OS preference.
      await t.page.emulateMedia({ reducedMotion: 'no-preference' });
      await click(t, 'motion', 'reduced');
      await waitBody(t, 'reduced', true);
      t.equal(await bodyCls(t), { reduced: true, full: false }, 'Reduced: body.reduced without an OS preference');
      t.equal(await dur(t, '#screen .btn'), '0s', 'Reduced: button transition is 0s');
      t.equal(await t.page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), 0, 'Reduced: no running animations');

      // Back to Follow system with no OS preference: full motion again.
      await click(t, 'motion', 'auto');
      await waitBody(t, 'reduced', false);
      t.equal(await dur(t, '#screen .btn'), '0.07s', 'Follow system + no preference: full motion');
      t.log(`page size ${await pageChars(t)} chars (guard 665,600)`);
    },
  },
];
