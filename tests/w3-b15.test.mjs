// Wave 3 Batch W3-B15 regression tests (WF-5 ui_mograph). W5-S4-04: body.reduced follows Settings Motion and the OS
// prefers-reduced-motion query (live), Motion = Full overrides the OS, and every CSS transition/animation is zero under
// reduced motion (also before boot, through the @media rule). W5-S4-01: motion tokens on :root, pressed detents on
// buttons/tabs/slots (zero-duration under reduced), the selected hotbar slot lifts 2px, and the touch pad no longer dims to .5 while focused. Each test logs the page size against the 665,600-char guard (ruling 6).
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
  {
    name: 'W5-S4-01: motion tokens, pressed detents (0s under reduced), selected hotbar slot lift, no conflicting pad opacity',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const tok = await t.page.evaluate(() => { const cs = getComputedStyle(document.documentElement); return ['--mo-press', '--mo-card', '--mo-meter', '--ease-cedar', '--ease-card-in', '--ease-meter', '--ease-nope'].map((k) => cs.getPropertyValue(k).trim()); });
      t.equal(tok.slice(0, 3), ['70ms', '150ms', '220ms'], 'press / card / meter duration tokens on :root');
      t.expect(tok.slice(3).every((v) => /^cubic-bezier\(/.test(v)), `cedar, card-in, meter and nope easing tokens on :root (${tok.slice(3).join(' | ')})`);

      // The selected hotbar slot sits 2px proud; the others do not move.
      const lift = await t.page.evaluate(() => [...document.querySelectorAll('#hotbar .slot')].map((s) => [s.classList.contains('sel'), getComputedStyle(s).transform]));
      t.equal(lift.filter(([sel]) => sel).map(([, tr]) => tr), ['matrix(1, 0, 0, 1, 0, -2)'], 'selected hotbar slot lifts translateY(-2px)');
      t.expect(lift.filter(([sel]) => !sel).every(([, tr]) => tr === 'none'), 'unselected hotbar slots stay put');

      // Pressing a button gives the cedar detent: wait on the computed transform, not on time.
      await t.game('scene', 'settings');
      const sel = '#screen [data-act="close"]';
      const press = async () => {
        const r = await (await t.page.$(sel)).boundingBox();
        await t.page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
        await t.page.mouse.down();
        const ok = await t.page.waitForFunction((s) => getComputedStyle(document.querySelector(s)).transform === 'matrix(0.96, 0, 0, 0.96, 0, 1)', sel, { timeout: 2000 }).then(() => true, () => false);
        const st = await t.page.evaluate((s) => { const cs = getComputedStyle(document.querySelector(s)); return { tr: cs.transform, d: cs.transitionDuration, sh: cs.boxShadow }; }, sel);
        await t.page.mouse.move(2, 2);
        await t.page.mouse.up();
        return { ok, ...st };
      };
      const full = await press();
      t.expect(full.ok, `full motion: the pressed button settles at translateY(1px) scale(.96) (${full.tr})`);
      t.equal(full.d, '0.07s', 'full motion: the press runs over --mo-press (70 ms)');
      await click(t, 'motion', 'reduced');
      await waitBody(t, 'reduced', true);
      const red = await press();
      t.equal({ tr: red.tr, d: red.d }, { tr: 'none', d: '0s' }, 'reduced motion: the press is instant and does not move');
      t.expect(/inset/.test(red.sh), `reduced motion: the pressed button still shows the inset press shade (${red.sh})`);
      await click(t, 'motion', 'auto');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S4-01: the touch pad stays fully opaque while the touch controls hold focus (no .5 duplicate)',
    viewports: ['mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.page.evaluate(() => document.getElementById('btn-a').focus());
      const ok = await t.page.waitForFunction(() => document.querySelector('#touch').matches(':focus-within') && getComputedStyle(document.getElementById('pad')).opacity === '1', null, { timeout: 3000 }).then(() => true, () => false);
      const op = await t.page.evaluate(() => getComputedStyle(document.getElementById('pad')).opacity);
      t.expect(ok, `pad opacity is 1 while #touch has focus (got ${op})`);
      await t.page.evaluate(() => document.activeElement.blur());
      const dim = await t.page.waitForFunction(() => getComputedStyle(document.getElementById('pad')).opacity === '0.6', null, { timeout: 3000 }).then(() => true, () => false);
      t.expect(dim, 'pad rests at .6 when the touch controls are idle');
    },
  },
];
