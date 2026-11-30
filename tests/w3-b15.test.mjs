// Wave 3 Batch W3-B15 regression tests (WF-5 ui_mograph). W5-S4-04: body.reduced follows Settings Motion and the OS
// prefers-reduced-motion query (live), Motion = Full overrides the OS, and every CSS transition/animation is zero under
// reduced motion (also before boot, through the @media rule). W5-S4-01: motion tokens on :root, pressed detents on
// buttons/tabs/slots (zero-duration under reduced), the selected hotbar slot lifts 2px, and the touch pad no longer dims to .5 while focused.
// W5-S4-02: refreshModal() patches the open panel in place (same .panel, scrollTop, focused control); toasts enter from their
// lane (150 ms), bump 110 ms on a repeat and fade 180 ms before removal, all instant under reduced motion.
// W5-S4-03: the energy meter slides by transform over --mo-meter, low energy pulses once, a payout and a finished order bump once. Each test logs the page size against the 665,600-char guard (ruling 6).
// Every wait is on state (a class, a computed style, a game hook), never on time.
import { garden, click, useOn } from './helpers.mjs';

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
  {
    name: 'W5-S4-02: in-modal clicks patch the open panel (same .panel node, scrollTop and focused control survive refreshModal)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      // Settings: scroll part-way, activate a mid-panel control by keyboard (no click-scroll), and compare.
      await t.game('scene', 'settings');
      const keyAct = async (act, arg) => {
        const before = await t.page.evaluate(([a, g]) => {
          const p = document.querySelector('#screen .panel'); p.__w3b15 = 1;
          const b = document.querySelector(`#screen [data-act="${a}"][data-arg="${g}"]`);
          p.scrollTop += b.getBoundingClientRect().top - p.getBoundingClientRect().top - p.clientHeight / 2;
          b.focus({ preventScroll: true });
          return { top: p.scrollTop, max: p.scrollHeight - p.clientHeight };
        }, [act, arg]);
        await t.page.keyboard.press('Enter');
        const after = await t.page.evaluate(() => {
          const p = document.querySelector('#screen .panel'), a = document.activeElement;
          return { same: !!p && p.__w3b15 === 1, top: p ? p.scrollTop : -1, act: a?.dataset?.act ?? null, arg: a?.dataset?.arg ?? null };
        });
        return { before, after };
      };
      // Smart tool auto-use sits low in Settings, so the panel has to be scrolled to reach it (it is On by default).
      let r = await keyAct('smartAuto', 'on');
      t.log(`Settings scroll ${r.before.top} of ${r.before.max}`);
      t.expect(r.before.top > 40, `Settings: the panel was scrolled before the click (${r.before.top})`);
      t.equal(r.after.same, true, 'Settings: the .panel element stays mounted through refreshModal');
      t.expect(Math.abs(r.after.top - r.before.top) <= 1, `Settings: scrollTop survives (${r.before.top} -> ${r.after.top} of ${r.before.max})`);
      t.equal({ act: r.after.act, arg: r.after.arg }, { act: 'smartAuto', arg: 'on' }, 'Settings: focus stays on the control that was used');
      r = await keyAct('text', '1.25');
      t.equal((await t.state()).settings.text, 1.25, 'Enter on Text 150% applied the setting (refreshModal ran)');
      t.equal(r.after.same, true, 'Settings: the .panel element stays mounted through refreshModal');
      t.expect(Math.abs(r.after.top - r.before.top) <= 1, `Settings: scrollTop survives (${r.before.top} -> ${r.after.top} of ${r.before.max})`);
      t.equal({ act: r.after.act, arg: r.after.arg }, { act: 'text', arg: '1.25' }, 'Settings: focus stays on the control that was used');
      r = await keyAct('text', '1');
      t.equal({ same: r.after.same, act: r.after.act, arg: r.after.arg }, { same: true, act: 'text', arg: '1' }, 'Settings: back to 100% in place');
      await t.game('act', 'closeAll');

      // Journal: switching tabs patches the same panel and keeps focus on the chosen tab.
      await t.game('scene', 'journal');
      r = await keyAct('jtab', 'year');
      t.equal({ same: r.after.same, act: r.after.act, arg: r.after.arg }, { same: true, act: 'jtab', arg: 'year' }, 'Journal: tab switch keeps the panel and focus on the Year tab');
      t.equal(await t.page.evaluate(() => document.querySelector('#screen [data-act="jtab"][data-arg="year"]').getAttribute('aria-selected')), 'true', 'Journal: the Year tab is now selected');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S4-02: toasts enter from their lane, bump on a repeat and dissolve before removal; instant under reduced motion',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const info = () => t.page.evaluate(() => {
        const el = document.querySelector('#toasts .toast:not(.out)');
        if (!el) return null;
        const an = el.getAnimations().map((a) => ({ name: a.animationName || 'waapi', ms: a.effect.getTiming().duration }));
        return { tin: getComputedStyle(el).getPropertyValue('--tin').trim(), an, text: el.textContent };
      });
      const clear = () => t.page.evaluate(() => { document.getElementById('toasts').innerHTML = ''; });

      // In play on desktop the lane is at the bottom: the toast rises 8px into place over --mo-card.
      await clear();
      await t.game('act', 'toast', 'Bed mulched neatly.', 'good');
      let i = await info();
      t.equal(i.tin, '8px', 'desktop bottom lane: toast enters from below');
      t.expect(i.an.some((a) => a.name === 'tin' && a.ms === 150), `entrance animation tin runs 150 ms (${JSON.stringify(i.an)})`);
      // A repeat bumps the same toast once (110 ms), no new element.
      await t.game('act', 'toast', 'Bed mulched neatly.', 'good');
      i = await info();
      t.expect(/×2/.test(i.text) && i.an.some((a) => a.name === 'waapi' && a.ms === 110), `repeat ×2 bumps for 110 ms (${JSON.stringify(i.an)})`);
      t.equal(await t.page.evaluate(() => document.querySelectorAll('#toasts .toast').length), 1, 'the repeat reuses the toast');

      // Over a modal the lane is at the top: the toast drops in from above.
      await t.game('scene', 'pause');
      await clear();
      await t.game('act', 'toast', 'Game saved.', 'good');
      t.equal((await info()).tin, '-8px', 'top lane over a modal: toast enters from above');
      await t.game('act', 'closeAll');

      // Expiry: the toast fades (opacity transition) and only then leaves the DOM. Wait on state.
      await clear();
      await t.game('act', 'toast', 'Morning breeze across the lake.', 'info');
      const out = await t.page.waitForFunction(() => { const e = document.querySelector('#toasts .toast'); return e && e.classList.contains('out') ? getComputedStyle(e).transitionDuration : false; }, null, { timeout: 6000, polling: 20 }).then((h) => h.jsonValue(), () => null);
      t.equal(out, '0.18s', 'expiring toast takes .out and fades over 180 ms');
      const gone = await t.page.waitForFunction(() => !document.querySelector('#toasts .toast'), null, { timeout: 3000 }).then(() => true, () => false);
      t.expect(gone, 'the faded toast is removed');

      // Reduced motion: no entrance, no bump, and the dissolve is instant.
      await t.game('scene', 'settings');
      await click(t, 'motion', 'reduced');
      await waitBody(t, 'reduced', true);
      await t.game('act', 'closeAll');
      await clear();
      await t.game('act', 'toast', 'Frost warning', 'warn');
      await t.game('act', 'toast', 'Frost warning', 'warn');
      i = await info();
      t.equal(i.an, [], 'reduced motion: the toast appears and repeats without any animation');
      t.expect(/×2/.test(i.text), 'reduced motion: the repeat count still shows');
      const rOut = await t.page.waitForFunction(() => { const e = document.querySelector('#toasts .toast'); return e && e.classList.contains('out') ? getComputedStyle(e).transitionDuration : false; }, null, { timeout: 6000, polling: 20 }).then((h) => h.jsonValue(), () => null);
      t.equal(rOut, '0s', 'reduced motion: the expiring toast disappears at once');
    },
  },
  {
    name: 'W5-S4-03: the energy meter glides by transform, low energy pulses once, a payout and a finished order bump once; instant under reduced',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 11, day: 4 });
      const bar = () => t.page.evaluate(() => {
        const i = document.getElementById('h-ebar'), cs = getComputedStyle(i);
        return { inline: i.style.transform, width: i.style.width, d: cs.transitionDuration, prop: cs.transitionProperty, w: i.getBoundingClientRect().width, bw: i.parentElement.clientWidth };
      });

      // The fill keeps its full width and slides: transform only, over --mo-meter.
      const max = (await t.state()).maxEnergy;
      await t.game('setState', { energy: max * 0.6 });
      await t.waitFrames(2);
      let b = await bar();
      t.equal({ inline: b.inline, width: b.width }, { inline: 'translateX(-40%)', width: '' }, 'energy 60%: the fill is placed by translateX, not by width');
      t.equal({ d: b.d, prop: b.prop }, { d: '0.22s', prop: 'transform' }, 'the meter eases over 220 ms on transform only');
      const set60 = await t.page.waitForFunction(() => { const i = document.getElementById('h-ebar'), m = getComputedStyle(i).transform.match(/matrix\(1, 0, 0, 1, (-?[\d.e-]+), 0\)/); return m && Math.abs(+m[1] + 0.4 * i.offsetWidth) < 0.5 ? +m[1] : false; }, null, { timeout: 3000 }).then((h) => h.jsonValue(), () => null);
      t.expect(set60 !== null, `the fill settles at -40% of its width (${set60})`);
      t.expect(Math.abs(b.w - b.bw) <= 1, `the fill keeps the bar's full width (${b.w} vs ${b.bw})`);

      // Crossing into low energy: one 260 ms pulse on the bar, nothing infinite; the stripes and badge stay.
      await t.game('setState', { energy: 15 });
      await t.waitFrames(2);
      const low = await t.page.evaluate(() => { const r = document.querySelector('.h-energy .bar'); return { low: document.querySelector('.h-energy').classList.contains('low'), an: r.getAnimations().map((a) => [a.animationName, a.effect.getTiming().duration, a.effect.getTiming().iterations]) }; });
      t.equal(low, { low: true, an: [['bump', 260, 1]] }, 'low energy: a single 260 ms pulse');
      const calm = await t.page.waitForFunction(() => document.querySelector('.h-energy .bar').getAnimations().length === 0, null, { timeout: 3000 }).then(() => true, () => false);
      t.expect(calm, 'the low pulse ends by itself (no infinite blink)');

      // A finished litter order pays: the cash and the Work orders count bump once.
      await t.game('setState', { energy: max, litter: { '88,50': 'litter', '89,50': 'litter' }, orders: [{ id: 'litter:welcome', type: 'litter', zone: 'welcome', n: 2, prog: 0, done: false, pay: 7, title: 'Pick up litter · test', unit: 'pieces' }] });
      await t.waitFrames(2);
      t.equal(await t.page.evaluate(() => document.querySelectorAll('.h-cash.up, .h-quest b.up').length), 0, 'no bump before the payout');
      const m0 = (await t.state()).money;
      await useOn(t, 'grabber', 88, 50);
      const s = await useOn(t, 'grabber', 89, 50);
      t.equal([s.orders[0].done, s.money], [true, m0 + 7], 'the order completes and pays');
      const bumps = await t.page.evaluate(() => [...document.querySelectorAll('.h-cash.up, .h-quest b.up')].map((e) => [e.className || e.tagName, getComputedStyle(e).animationName, getComputedStyle(e).animationDuration]));
      t.expect(bumps.some(([, n, d]) => n === 'bump' && d === '0.18s'), `payout: the cash bumps for 180 ms (${JSON.stringify(bumps)})`);
      t.expect(bumps.some(([, n, d]) => n === 'bump' && d === '0.28s'), `order done: the Work orders count bumps for 280 ms (${JSON.stringify(bumps)})`);
      // Spending does not bump.
      await t.game('setState', { money: m0 });
      await t.waitFrames(2);
      t.equal(await t.page.evaluate(() => document.querySelectorAll('.h-cash.up').length), 0, 'spending money does not bump the cash');

      // Reduced motion: the same states arrive at once.
      await t.game('scene', 'settings');
      await click(t, 'motion', 'reduced');
      await waitBody(t, 'reduced', true);
      await t.game('act', 'closeAll');
      // setState() resets the HUD memory, so the payout is earned in play again.
      await t.game('setState', { energy: 14, litter: { '88,50': 'litter', '89,50': 'litter' }, orders: [{ id: 'litter:welcome', type: 'litter', zone: 'welcome', n: 2, prog: 0, done: false, pay: 7, title: 'Pick up litter · test', unit: 'pieces' }] });
      await useOn(t, 'grabber', 88, 50);
      const s2 = await useOn(t, 'grabber', 89, 50);
      t.equal(s2.orders[0].done, true, 'reduced: the order completes');
      await t.waitFrames(2);
      const r = await t.page.evaluate(() => {
        const cash = document.querySelector('.h-cash.up'), q = document.querySelector('.h-quest b.up');
        return { d: getComputedStyle(document.getElementById('h-ebar')).transitionDuration, low: document.querySelector('.h-energy').classList.contains('low'), badge: !document.getElementById('h-elow').hidden, cash: cash ? getComputedStyle(cash).animationName : null, quest: q ? getComputedStyle(q).animationName : null, running: document.getAnimations().length };
      });
      t.equal(r, { d: '0s', low: true, badge: true, cash: 'none', quest: 'none', running: 0 }, 'reduced: the meter jumps, low state and badge show, the payout and count update with no animation');
    },
  },
  {
    name: 'W3-B15 page size: in play, under the 665,600-char guard (ruling 6)',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 }); // the same state as the w3-b05 page-size log
      const n = await pageChars(t);
      t.log(`outerHTML chars in game: ${n} (${665600 - n} left under 665,600)`);
      t.expect(n < 665600, `page ${n} < 665,600`);
    },
  },
];
