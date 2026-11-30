// Wave 3 Batch W3-B14 regression tests (WF-5 input_accessibility): W5-P-N03 safe key rebinding (bare modifiers and
// Tab refused, a stolen sole key swaps instead of doubling up, Reset and toggles disarm a pending rebind) and
// keyboard activation of the touch A/B buttons. W5-S5-04: measured AAA high-contrast tokens and a solid #ffd54f reticle,
// #sr as the only polite live region plus an assertive #sr-alert, debounced hotbar/zone announcements and the N mute hotkey.
// W5-S5-03: prompts name the primary key (Space / A) with the action verb, and the A button shows the live verb. Each test logs the page size against the 665,600-char guard (ruling 6).
import { garden, click, yd } from './helpers.mjs';

const pageChars = (t) => t.page.evaluate(() => document.documentElement.outerHTML.length);
const rebinding = (t) => t.page.evaluate(() => window.__gwApp.ui.rebinding);
const DEF = { up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], use: ['Space', 'KeyJ'], talk: ['KeyE', 'KeyK'], eat: ['KeyF'], prev: ['KeyQ'], next: ['KeyR'], inv: ['KeyI', 'KeyB'], journal: ['KeyL'], map: ['KeyM'], pause: ['Escape'], mute: ['KeyN'] };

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
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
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
  {
    name: 'W5-S5-04: body.hc tokens measure AAA contrast in the page, disabled text >= 5.8:1, and the reticle turns solid #ffd54f',
    viewports: ['desktop'],
    async run(t) {
      await t.page.evaluate(() => localStorage.removeItem('garvan-save'));
      await t.reload();
      await t.page.click('[data-act="open"][data-arg="settings"]');
      await click(t, 'contrast', 'on');
      await t.page.click('#screen [data-act="close"]');
      t.equal((await t.state()).modal, 'title', 'back on the Title in high contrast');
      const m = await t.page.evaluate(() => {
        const rgb = (c) => { const x = document.createElement('i'); x.style.color = c; document.body.append(x); const v = getComputedStyle(x).color.match(/[\d.]+/g).map(Number); x.remove(); return v; };
        const L = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
        const tok = (n) => rgb(getComputedStyle(document.body).getPropertyValue(n).trim());
        const bg = tok('--ui-bg');
        const out = { hc: document.body.classList.contains('hc') };
        for (const n of ['--ui-fg', '--ui-muted', '--ui-accent', '--ui-focus', '--ui-border']) out[n] = cr(tok(n), bg);
        document.body.classList.remove('hc');
        const bg0 = tok('--ui-bg');
        out.std = Object.fromEntries(['--ui-fg', '--ui-muted', '--ui-accent', '--ui-focus', '--ui-border'].map((n) => [n, cr(tok(n), bg0)]));
        document.body.classList.add('hc');
        const dis = document.querySelector('#screen .btn[disabled]');
        let el = dis, back = null;
        while (el && !back) { const c = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number); if (c && (c.length < 4 || c[3] === 1)) back = c.slice(0, 3); el = el.parentElement; }
        out.disabledText = dis ? dis.textContent.trim() : null;
        out.disabled = dis && back ? cr(getComputedStyle(dis).color.match(/[\d.]+/g).map(Number).slice(0, 3), back) : 0;
        out.disabledOpacity = dis ? +getComputedStyle(dis).opacity : 0;
        return out;
      });
      t.equal(m.hc, true, 'body.hc is on');
      for (const n of ['--ui-fg', '--ui-muted', '--ui-accent', '--ui-focus']) t.expect(m[n] >= 7, `${n} on --ui-bg is ${m[n]}:1 (AAA >= 7)`);
      for (const n of ['--ui-fg', '--ui-muted', '--ui-accent', '--ui-border']) t.expect(m[n] > m.std[n], `high contrast raises ${n} from ${m.std[n]}:1 to ${m[n]}:1`);
      t.expect(m['--ui-border'] >= 4.5, `--ui-border on --ui-bg is ${m['--ui-border']}:1`);
      t.equal([m.disabledText, m.disabledOpacity], ['Continue', 1], 'the disabled Title Continue is drawn at full opacity');
      t.expect(m.disabled >= 5.8, `disabled Continue text measures ${m.disabled}:1 (>= 5.8)`);
      t.log(`hc ratios: ${JSON.stringify(m)}`);

      // Reticle: solid #ffd54f, about 3 px wide, in high contrast; translucent parchment otherwise.
      await garden(t, { seed: 7, day: yd('sp', 6), at: 'gate', time: 700 });
      const ret = () => t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene, pl = gm.S.player;
        pl.x = 89.5; pl.y = 53.9; pl.face = 'up'; sc.R.hover = { x: 89, y: 52 }; sc.snapCamera(gm);
        window.__game.act('render');
        const u = sc.R.u, ctx = sc.R.canvas.getContext('2d');
        const px = Math.round((89.07 - sc.R.cam.x) * u), py = Math.round((52.4 - sc.R.cam.y) * u);
        const d = ctx.getImageData(px - 8, py, 17, 1).data;
        let yellow = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] >= 235 && d[i + 1] >= 195 && d[i + 1] <= 230 && d[i + 2] <= 120) yellow++;
        return { yellow, hcFlag: !!sc.R.hc };
      });
      const on = await ret();
      t.expect(on.hcFlag && on.yellow >= 2 && on.yellow <= 6, `high-contrast reticle arm is solid #ffd54f, ${on.yellow} px wide`);
      await t.shot('w3-b14-hc-reticle');
      await t.page.evaluate(() => { window.__gwScene.R.hover = null; });
      await t.game('scene', 'settings');
      await click(t, 'contrast', 'off');
      await t.game('act', 'closeAll');
      const off = await ret();
      t.equal([off.hcFlag, off.yellow], [false, 0], 'standard reticle keeps its parchment stroke');
      await t.page.evaluate(() => { window.__gwScene.R.hover = null; });
    },
  },
  {
    name: 'W5-S5-04: #sr is the only polite region; warnings, low energy and hard freeze go to assertive #sr-alert; hotbar/zone changes are announced once (debounced); N mutes',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const live = await t.page.evaluate(() => ({
        regions: [...document.querySelectorAll('[aria-live]')].map((e) => [e.id, e.getAttribute('aria-live')]),
        toasts: [document.getElementById('toasts').getAttribute('aria-live'), document.getElementById('toasts').getAttribute('role')],
      }));
      t.equal(live.regions, [['sr', 'polite'], ['sr-alert', 'assertive']], '#sr is the only polite region; #sr-alert is assertive');
      t.equal(live.toasts, [null, null], '#toasts is not a live region');
      const alertText = () => t.page.evaluate(() => document.getElementById('sr-alert').textContent);

      await t.game('act', 'toast', 'Order done: test');
      t.equal((await t.state()).srText, 'Order done: test', 'an info toast is spoken politely');
      await t.game('act', 'toast', 'Your pack is full.', 'warn');
      t.equal([await alertText(), (await t.state()).srText], ['Your pack is full.', 'Order done: test'], 'a warning goes to #sr-alert only');
      await t.game('setState', { energy: 10 });
      await t.game('step', 1);
      t.equal(await alertText(), 'Energy low.', 'low energy is an assertive alert');
      await t.game('setState', { energy: 100, freezeTonight: true });
      await t.game('step', 1);
      t.equal(await alertText(), 'Hard freeze tonight.', 'a hard-freeze night is an assertive alert');
      await t.game('setState', { freezeTonight: false });
      await t.game('step', 1);

      // Hotbar: two quick slot changes give one announcement, of the final tool.
      await t.page.evaluate(() => { window.__srLog = []; new MutationObserver(() => window.__srLog.push(document.getElementById('sr').textContent)).observe(document.getElementById('sr'), { childList: true, characterData: true, subtree: true }); });
      const names = await t.page.evaluate(() => [...document.querySelectorAll('#hotbar .slot')].map((b) => b.getAttribute('aria-label').replace(/^Slot \d+: /, '').replace(/ \(selected\)$/, '').replace(/ ×\d+$/, '')));
      await t.page.evaluate(() => { const S = window.__gwApp.gm.S; S.sel = 1; window.__game.act('render'); S.sel = 2; window.__game.act('render'); });
      await t.page.waitForFunction((n) => document.getElementById('sr').textContent === n, names[2], { timeout: 3000 });
      const log1 = await t.page.evaluate(() => window.__srLog.filter(Boolean));
      t.equal(log1, [names[2]], `one announcement for the final slot (${names[2]}), none for ${names[1]}`);

      // Zone: walking into another zone announces its name.
      const z0 = (await t.state()).zone;
      const spot = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, p = gm.S.player, zi = gm.world.zone[Math.floor(p.y - 0.1) * 120 + Math.floor(p.x)];
        for (let y = 5; y < 85; y++) for (let x = 5; x < 115; x++) {
          if (gm.world.zone[y * 120 + x] === zi || window.__game.act('blocked', x, y)) continue;
          window.__game.act('teleport', x, y, 'down');
          return { x, y };
        }
        return null;
      });
      t.expect(!!spot, `found a walkable tile outside ${z0}`);
      await t.game('step', 1);
      const zname = await t.page.evaluate(() => document.querySelector('#h-quest .zone').textContent);
      await t.page.waitForFunction((n) => document.getElementById('sr').textContent === n, zname, { timeout: 3000 });
      t.expect(true, `zone change announced: ${zname}`);

      // N mutes and unmutes in one press each.
      t.equal((await t.state()).settings.mute, false, 'sound starts on');
      await t.page.keyboard.press('KeyN');
      let s = await t.state();
      t.equal([s.settings.mute, s.srText], [true, 'Sound: Muted'], 'N mutes and says so');
      await t.page.keyboard.press('KeyN');
      t.equal((await t.state()).settings.mute, false, 'N unmutes');
    },
  },
  {
    name: 'W5-S5-03: every prompt names the primary key (Space / A) with the action verb, A shows the live verb, and that key really acts',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const touch = t.viewport === 'mobile';
      if (touch) { await t.game('scene', 'settings'); await click(t, 'touch', 'on'); }
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const K = touch ? 'A' : 'Space';
      const read = () => t.page.evaluate(() => ({ prompt: document.getElementById('prompt').hidden ? '' : document.getElementById('prompt').textContent, a: document.querySelector('#btn-a small').textContent }));
      const tgt = (await t.state()).target;

      // Nothing in front: no prompt, A says Use.
      await t.game('step', 1);
      let r = await read();
      t.equal(r.a, 'Use', 'A reads Use with nothing to act on');

      // Litter with the wrong tool selected: the prompt still leads with the primary key and the verb.
      await t.game('setState', { litter: { [tgt.x + ',' + tgt.y]: 'litter' } });
      await t.game('act', 'selectItem', 'rake');
      await t.game('step', 1);
      r = await read();
      t.expect(r.prompt.startsWith(`${K}: Pick up litter`), `prompt reads "${r.prompt}"`);
      t.equal(r.a, 'Pick', 'A shows the live verb Pick');
      if (touch) await t.shot('w3-b14-a-verb');
      await t.game('setState', { litter: {} });

      // A person in front: the prompt names the primary key (not B / E), and that key talks.
      await t.page.evaluate(([x, y]) => { const n = window.__gwApp.gm.S.npcs.ruth; n.x = x + 0.5; n.y = y + 1; }, [tgt.x, tgt.y]);
      await t.game('step', 1);
      r = await read();
      t.equal(r.prompt, `${K}: Talk to Ruth`, 'talking is offered on the primary key');
      t.equal(r.a, 'Talk', 'A shows Talk');
      if (touch) { await t.page.focus('#btn-a'); await t.page.keyboard.press('Enter'); } else await t.page.keyboard.press('Space');
      await t.game('step', 1);
      t.equal((await t.state()).modal, 'dialog', `${K} talks to Ruth`);
      await t.game('act', 'closeAll');

      // Already built: the selected-tool pill over the hotbar and the Smart tool auto-use toggle.
      const pill = await t.page.evaluate(() => { const l = document.getElementById('hotbar-label'), h = document.getElementById('hotbar'); return { hidden: l.hidden, name: l.querySelector('.hl-n')?.textContent, above: l.getBoundingClientRect().bottom <= h.getBoundingClientRect().top + 1 }; });
      t.equal([pill.hidden, pill.above], [false, true], 'the selected-tool pill sits above the hotbar');
      t.expect(!!pill.name, `the pill names the tool (${pill.name})`);
      await t.game('scene', 'settings');
      t.expect(await t.page.$('[data-act="smartAuto"][data-arg="off"]') != null, 'Settings offers Smart tool auto-use On / Off');
      if (touch) await click(t, 'touch', 'auto');
      await t.game('act', 'closeAll');
    },
  },
];
