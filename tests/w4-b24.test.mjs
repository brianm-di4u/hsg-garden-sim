// Wave 4 Follow-up Batch W4-B24-hotfix regression tests:
// - Ruling 11 (Decision 178): shared/tools/inline.mjs rejects stray/mid-line export & import keywords and syntax-parses
//   every bundled script before writing index.html.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { garden, contrastReport, yd } from './helpers.mjs';
import { PAGE_GUARD, GUARD_TEXT, PAYLOAD_CAP, pageSize, pageChars, shippedBytes } from './page-guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INLINE = path.join(ROOT, 'shared', 'tools', 'inline.mjs');

function mkFixture(dir, files) {
  fs.mkdirSync(path.join(dir, 'src', 'js'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'index.html'), '<!doctype html><html><body><script type="module" src="js/main.js"></script></body></html>\n');
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(dir, 'src', 'js', rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
}

export const tests = [
  {
    name: 'Ruling 11: inline.mjs rejects mid-line export, stray import, and syntax errors before writing output',
    node: true,
    async run(t) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'w4-b24-inline-'));
      try {
        const runBuild = (sub, files) => {
          const dir = path.join(tmp, sub);
          mkFixture(dir, files);
          const out = path.join(dir, 'index.html');
          const r = spawnSync(process.execPath, [INLINE, dir, '--out', out], { encoding: 'utf8' });
          return { status: r.status, out, exists: fs.existsSync(out), err: (r.stderr || r.stdout || '').trim() };
        };

        // 1) Clean build with valid module exports and property access obj.export / string 'export' succeeds.
        const ok = runBuild('ok', {
          'a.js': 'export const val = 42;\nexport const note = "export import";\nexport const obj = { export: 1 };\nexport const read = () => obj.export;\n',
          'main.js': 'import { val, read } from "./a.js";\nwindow.__v = val + read();\n',
        });
        t.equal(ok.status, 0, `valid module fixture builds cleanly (${ok.err})`);
        t.equal(ok.exists, true, 'valid build writes output file');

        // 2) Mid-line export (the W3-B10 trap) fails the build before writing index.html.
        const midExp = runBuild('mid-export', {
          'a.js': 'const x = 1; export const activeParticleCount = () => x;\n',
          'main.js': 'import { activeParticleCount } from "./a.js";\nwindow.__v = activeParticleCount();\n',
        });
        t.expect(midExp.status !== 0, `mid-line export fails build (exit ${midExp.status})`);
        t.expect(/stray export/i.test(midExp.err), `mid-line export error names stray export (${midExp.err})`);
        t.equal(midExp.exists, false, 'mid-line export fails before writing output file');

        // 3) Mid-line / stray import fails the build before writing index.html.
        const midImp = runBuild('mid-import', {
          'a.js': 'export const v = 1;\n',
          'main.js': 'const x = 1; import { v } from "./a.js";\nwindow.__v = x + v;\n',
        });
        t.expect(midImp.status !== 0, `mid-line import fails build (exit ${midImp.status})`);
        t.expect(/stray import/i.test(midImp.err), `mid-line import error names stray import (${midImp.err})`);
        t.equal(midImp.exists, false, 'mid-line import fails before writing output file');

        // 4) Syntax error inside a module fails via bundle syntax parse before writing output.
        const badSyn = runBuild('bad-syntax', {
          'main.js': 'const x = (1 + 2;\n',
        });
        t.expect(badSyn.status !== 0, `syntax error fails build (exit ${badSyn.status})`);
        t.expect(/SyntaxError/i.test(badSyn.err), `syntax error surfaces SyntaxError (${badSyn.err})`);
        t.equal(badSyn.exists, false, 'syntax error fails before writing output file');
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },
  {
    name: 'Decision 176: loadSettings() leaves mute unbound when an older save already bound KeyN to another action',
    viewports: ['desktop'],
    initScript: () => {
      if (!sessionStorage.getItem('__d176')) {
        sessionStorage.setItem('__d176', '1');
        localStorage.setItem('garvan-settings', JSON.stringify({
          keys: { eat: ['KeyN'] },
        }));
      }
    },
    async run(t) {
      const s = await t.state();
      t.equal(s.settings.keys.eat, ['KeyN'], 'returning player keeps KeyN on Eat');
      t.equal(s.settings.keys.mute, [], 'mute stays unbound instead of duplicating KeyN');
      const flat = Object.values(s.settings.keys).flat();
      t.equal(flat.filter((k) => k === 'KeyN').length, 1, 'KeyN appears only once across all bindings');
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.page.keyboard.press('KeyN');
      t.equal((await t.state()).settings.mute, false, 'pressing KeyN does not mute when KeyN belongs to Eat');
      await t.game('scene', 'settings');
      const muteRow = await t.page.evaluate(() => {
        const rows = [...document.querySelectorAll('#screen table.keys tr')];
        const r = rows.find((tr) => tr.textContent.includes('Sound on / off'));
        const ns = [...document.querySelectorAll('#screen table.keys .kbd')].filter((k) => k.textContent.trim() === 'N').length;
        return { text: r ? r.textContent : '', nCount: ns };
      });
      t.expect(/Unbound/.test(muteRow.text), `Settings shows Sound on / off as Unbound (${muteRow.text})`);
      t.equal(muteRow.nCount, 1, 'Settings Keys table lists N only once');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Settings with Unbound mute passes WCAG contrast');
      // Clean up settings for subsequent checks.
      await t.page.evaluate(() => localStorage.removeItem('garvan-settings'));
      await t.reload();
      t.equal((await t.state()).settings.keys.mute, ['KeyN'], 'without a KeyN conflict, mute still defaults to KeyN');
    },
  },
  {
    name: 'Decision 172: expanded #h-quest keeps tap-to-expand and shows an Open Journal link at the foot',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.waitForStable();
      const vis = () => t.page.evaluate(() => {
        const b = document.querySelector('#h-quest .q-open');
        if (!b) return { exists: false };
        const cs = getComputedStyle(b), r = b.getBoundingClientRect();
        return { exists: true, shown: cs.display !== 'none' && r.height > 0, h: Math.round(r.height), text: b.textContent.trim(), exp: document.getElementById('h-quest').getAttribute('aria-expanded') };
      });
      t.equal((await vis()).shown, false, 'Open Journal link is hidden while #h-quest is collapsed');
      await t.page.click('#h-quest');
      const exp = await vis();
      t.equal([exp.exp, exp.shown, exp.text], ['true', true, 'Open Journal'], 'tapping #h-quest expands it and reveals Open Journal');
      t.expect(exp.h >= 44, `Open Journal touch target height ${exp.h}px >= 44px`);
      await t.checkLayout();
      t.equal((await contrastReport(t.page)).fails.length, 0, 'expanded #h-quest with Open Journal passes WCAG contrast');
      if (t.viewport === 'mobile') await t.shot('w4-b24-hquest-open-journal');
      await t.page.click('#h-quest .q-open');
      t.equal((await t.state()).modal, 'journal', 'clicking Open Journal opens the Journal modal');
      await t.game('act', 'closeAll');
      await t.page.click('#h-quest');
      t.equal((await vis()).exp, 'false', 'tapping #h-quest again still collapses it');
    },
  },
  {
    name: 'Decision 175: Journal -> Year shows readiness progress bars and Title screen has a 1-tap Sound button',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Title-screen 1-tap Sound corner button (outside .title-menu so 5 menu buttons stay intact).
      await t.game('scene', 'title');
      await t.waitForStable();
      const checkTitle = async (tag) => {
        const info = await t.page.evaluate(() => {
          const b = document.querySelector('#screen .title-snd');
          const menuBtns = document.querySelectorAll('.title-menu button').length;
          const r = b ? b.getBoundingClientRect() : null;
          const hit = (sel) => {
            const el = document.querySelector(sel);
            if (!el || !r) return false;
            const o = el.getBoundingClientRect();
            return !(r.right <= o.left + 1 || r.left >= o.right - 1 || r.bottom <= o.top + 1 || r.top >= o.bottom - 1);
          };
          return {
            exists: !!b,
            text: b?.textContent.trim() || '',
            h: r ? Math.round(r.height) : 0,
            inView: r ? r.top >= 0 && r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 : false,
            overlapBrand: hit('.title-wrap .brand'),
            overlapMenu: hit('.title-menu'),
            menuBtns,
          };
        });
        t.equal([info.exists, info.inView, info.overlapBrand, info.overlapMenu, info.menuBtns], [true, true, false, false, 5], `${tag}: Title Sound button fits without overlapping brand/menu and keeps 5 menu buttons (${JSON.stringify(info)})`);
        t.expect(info.h >= 44, `${tag}: Title Sound button height ${info.h}px >= 44px`);
        return info;
      };
      const t0 = await checkTitle(t.viewport);
      t.equal(t0.text, 'Sound: On', 'Title Sound button starts Sound: On');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Title with Sound button passes WCAG contrast');
      await t.checkLayout();
      if (t.viewport === 'mobile') {
        await t.page.setViewportSize({ width: 320, height: 568 });
        await t.waitFrames(2);
        await checkTitle('320x568');
        await t.shot('w4-b24-title-sound-320');
        await t.page.setViewportSize({ width: 844, height: 390 });
        await t.waitFrames(2);
        await checkTitle('844x390');
        await t.shot('w4-b24-title-sound-844');
        await t.page.setViewportSize({ width: 390, height: 844 });
        await t.waitFrames(2);
      } else {
        await t.shot('w4-b24-title-sound-desktop');
      }
      await t.page.click('#screen .title-snd');
      t.equal([(await t.state()).settings.mute, await t.page.textContent('#screen .title-snd')], [true, 'Sound: Muted'], '1 tap on Title Sound mutes immediately');
      await t.page.click('#screen .title-snd');
      t.equal([(await t.state()).settings.mute, await t.page.textContent('#screen .title-snd')], [false, 'Sound: On'], 'second tap unmutes immediately');

      // 2) Journal -> Year shows the live readiness campaign strip + filled .rb bars on the 4 goals.
      await garden(t, { seed: 7, day: yd('fa', 10), at: 'board', time: 600 });
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        gm.world.markers.filter((k) => k.show === 'hl').slice(0, 20).forEach((k) => { S.disp[k.id] = { st: 'ok' }; });
        S.ys.ratingSum = 45; S.ys.ratingDays = 15; // 3.0 avg -> 100% of Year 1 target 3.0
      });
      await t.game('scene', 'journal');
      await t.page.click('[data-act="jtab"][data-arg="year"]');
      const yr = await t.page.evaluate(() => {
        const b = document.querySelector('#jpanel-year .readiness-banner');
        // Ruling 18 / Decision 198: read the painted layers, not only the class, so a later shorthand that resets
        // background-image (as .li's `background` did) fails here.
        const paint = (el) => { const cs = getComputedStyle(el); return { img: cs.backgroundImage, size: cs.backgroundSize }; };
        const rows = [...document.querySelectorAll('#jpanel-year .list .li')].map((li) => ({
          rb: li.classList.contains('rb'),
          p: li.style.getPropertyValue('--p'),
          ...paint(li),
        }));
        return { bannerRb: !!b?.classList.contains('rb'), bannerP: b?.style.getPropertyValue('--p') || '', banner: b ? paint(b) : null, rows };
      });
      t.equal([yr.bannerRb, yr.bannerP], [true, '45%'], 'Journal -> Year shows the Holiday Lights readiness bar at 45%');
      t.equal(yr.rows.length, 4, 'Journal -> Year lists 4 goals');
      t.expect(yr.rows.every((r) => r.rb && /^\d+%$/.test(r.p)), `all 4 Year goals carry .rb progress bars (${JSON.stringify(yr.rows)})`);
      t.equal(yr.rows[1].p, '45%', 'Holiday Lights goal row bar matches live 45%');
      t.equal(yr.rows[3].p, '100%', 'Garden Rating goal row bar reflects live 3.0/3.0 = 100%');
      // Each bar is two gradient layers (the --p fill over a full-width track), sized --p and 100% wide by 3 px.
      const drawn = (x) => !!x && (x.img.match(/linear-gradient\(/g) || []).length === 2 && x.size.startsWith(`${x.p} 3px`) && x.size.endsWith('100% 3px');
      t.expect(drawn({ ...yr.banner, p: yr.bannerP }), `the readiness banner paints its bar (${JSON.stringify(yr.banner)})`);
      yr.rows.forEach((r, i) => t.expect(drawn(r), `Year goal row ${i + 1} paints its .rb bar: computed background-image has the 2 linear-gradient layers sized ${r.p} / 100% (${r.img.slice(0, 60)} | ${r.size})`));
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Journal -> Year readiness bars pass WCAG contrast');
      await t.checkLayout();
      if (t.viewport === 'desktop') await t.shot('w4-b24-journal-year-bars');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'Decision 175: #prompt fades in over 110 ms (isIdle waits, skipped under reduced) and HUD-opened modals anchor transformOrigin',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.waitForStable();
      const tgt = (await t.state()).target;
      // Start with empty prompt, then spawn litter ahead so #prompt transitions hidden -> visible.
      const pr = await t.page.evaluate(([x, y]) => {
        window.__game.setState({ litter: {} });
        const p = document.getElementById('prompt');
        const wasHidden = p.hidden;
        window.__game.setState({ litter: { [`${x},${y}`]: 'litter' } });
        const an = p.getAnimations().map((a) => ({ name: a.animationName, ms: a.effect.getTiming().duration }));
        return { wasHidden, nowHidden: p.hidden, an, idle: window.__game.isIdle() };
      }, [tgt.x, tgt.y]);
      t.equal([pr.wasHidden, pr.nowHidden], [true, false], '#prompt transitions from hidden to visible');
      t.equal(pr.an, [{ name: 'prIn', ms: 110 }], '#prompt plays 110 ms prIn fade');
      t.equal(pr.idle, false, 'isIdle() is false while #prompt fades in');
      t.expect(await t.waitForStable(4000), 'isIdle() returns true once #prompt settles');

      // Opening Pack from the HUD button sets origin-anchored transformOrigin on the panel.
      await t.page.focus('#hud button[data-arg="inventory"]');
      await t.page.keyboard.press('Enter');
      const origin = await t.page.evaluate(() => document.querySelector('#screen > .panel')?.style.transformOrigin || '');
      t.expect(/^\d+px \d+px$/.test(origin), `HUD-opened modal sets origin-anchored transformOrigin (${origin})`);
      await t.game('act', 'closeAll');

      // Reduced motion: #prompt appears without animation.
      await t.game('scene', 'settings');
      await t.waitForStable();
      await t.page.click('[data-act="motion"][data-arg="reduced"]');
      await t.game('act', 'closeAll');
      const redPr = await t.page.evaluate(([x, y]) => {
        window.__game.setState({ litter: {} });
        window.__game.setState({ litter: { [`${x},${y}`]: 'litter' } });
        const p = document.getElementById('prompt');
        return { hidden: p.hidden, an: p.getAnimations().length };
      }, [tgt.x, tgt.y]);
      t.equal(redPr, { hidden: false, an: 0 }, 'Reduced motion: #prompt appears with 0 animations');
      await t.game('scene', 'settings');
      await t.page.click('[data-act="motion"][data-arg="auto"]');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'Decision 175: watering-can .jug i uses GPU scaleX() transform patched in place over 220 ms (0s under reduced)',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.waitForStable();
      const jug = await t.page.evaluate(() => {
        const ji = document.querySelector('#hotbar .jug i');
        window.__jugRef = ji;
        const cs = getComputedStyle(ji);
        const before = { w: ji.style.width, tr: ji.style.transform, prop: cs.transitionProperty, dur: cs.transitionDuration };
        window.__gwApp.gm.S.can = 5;
        window.__game.act('render');
        const ji2 = document.querySelector('#hotbar .jug i');
        return { before, sameNode: ji2 === window.__jugRef, afterTr: ji2.style.transform, afterW: ji2.style.width };
      });
      t.equal([jug.before.w, jug.before.tr, jug.before.prop, jug.before.dur], ['', 'scaleX(1)', 'transform', '0.22s'], 'watering-can meter uses transform:scaleX() over 220 ms with zero inline width');
      t.equal([jug.sameNode, jug.afterTr, jug.afterW], [true, 'scaleX(0.5)', ''], 'changing S.can patches .jug i in place to scaleX(0.5) without rebuilding #hotbar');
      // Reduced motion: instant 0s transition.
      await t.game('scene', 'settings');
      await t.waitForStable();
      await t.page.click('[data-act="motion"][data-arg="reduced"]');
      await t.game('act', 'closeAll');
      t.equal(await t.page.evaluate(() => getComputedStyle(document.querySelector('#hotbar .jug i')).transitionDuration), '0s', 'Reduced motion: .jug i transitionDuration is 0s');
      await t.game('scene', 'settings');
      await t.page.click('[data-act="motion"][data-arg="auto"]');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'Decision 175: Day Report and Year-End Review carry ceremony pacing (50 ms stagger, 220 ms brass rule sweep, 220 ms pay roll-up; instant under reduced)',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 15, at: 'gate', time: 620 });
      await t.waitForStable();
      await t.game('setState', {
        summary: {
          date: 'Spring 15',
          real: 'Mar 15',
          rating: 4.3,
          visitors: 18,
          wage: 96,
          excellence: 15,
          orders: [
            { title: 'Sweep the Welcome Center', done: true, pay: 20 },
            { title: 'Weed the Rose Garden', done: true, pay: 18 },
            { title: 'Water the Bonsai House', done: false, pay: 0 },
          ],
        },
      });
      // Capture initial frame immediately on open (before animations/roll-up settle).
      const start = await t.page.evaluate(() => {
        window.__game.scene('summary');
        const p = document.querySelector('#screen > .panel');
        const h2 = p?.querySelector('h2');
        const rule = h2 ? getComputedStyle(h2, '::after') : null;
        const pay = p?.querySelector('.pay-num');
        const delays = [...p.querySelectorAll('.cer-list .li')].map((li) => getComputedStyle(li).animationDelay);
        const names = [...p.querySelectorAll('.cer-list .li')].map((li) => getComputedStyle(li).animationName);
        return {
          cer: p?.classList.contains('panel--cer'),
          ruleName: rule?.animationName,
          ruleDur: rule?.animationDuration,
          delays,
          names,
          rolling: pay?.dataset.rolling || '',
          initText: pay?.textContent || '',
          idle: window.__game.isIdle(),
        };
      });
      t.equal([start.cer, start.ruleName, start.ruleDur], [true, 'ruleIn', '0.22s'], 'Day Report heading carries 220 ms one-shot ruleIn brass rule sweep');
      t.equal(start.delays, ['0s', '0.05s', '0.1s'], 'Day Report order items stagger by 50 ms');
      t.equal(start.names, ['pin', 'pin', 'pin'], 'Day Report order items reveal via pin');
      t.equal([start.rolling, start.initText, start.idle], ['1', '$0', false], 'Day Report pay starts rolling from $0 and holds isIdle() false');
      t.expect(await t.waitForStable(4000), 'Day Report ceremony settles and isIdle() returns true');
      const done = await t.page.evaluate(() => {
        const pay = document.querySelector('#screen .pay-num');
        return { rolling: pay?.dataset.rolling || '', text: pay?.textContent || '' };
      });
      t.equal(done, { rolling: '', text: '$149' }, 'Day Report pay finishes at $149 (96 + 15 + 20 + 18) with data-rolling cleared');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Day Report ceremony passes WCAG contrast');
      await t.shot('w4-b24-day-report');
      await t.game('act', 'closeAll');

      // Year-End Review card (triggered via year-end review list on cardScreen) carries panel--cer + 50 ms stagger + ruleIn.
      const yr = await t.page.evaluate((d) => {
        window.__gwApp.gm.S.day = d;
        window.__gwApp.gm.S.time = 1090;
        window.__game.act('sleep');
        window.__game.act('cardNext');
        const p = document.querySelector('#screen > .panel');
        const h2 = p?.querySelector('h2');
        const rule = h2 ? getComputedStyle(h2, '::after') : null;
        const delays = [...p.querySelectorAll('.cer-list .li')].map((li) => getComputedStyle(li).animationDelay);
        return {
          title: h2?.textContent.trim() || '',
          cer: p?.classList.contains('panel--cer'),
          postcard: p?.classList.contains('panel--postcard'),
          ruleName: rule?.animationName,
          ruleDur: rule?.animationDuration,
          delays,
        };
      }, yd('wi', 28));
      t.expect(/Year-end review/i.test(yr.title), `Year-End Review opened (${yr.title})`);
      t.equal([yr.cer, yr.postcard, yr.ruleName, yr.ruleDur], [true, true, 'ruleIn', '0.22s'], 'Year-End Review keeps .panel--postcard and adds .panel--cer 220 ms ruleIn sweep');
      t.equal(yr.delays, ['0s', '0.05s', '0.1s', '0.15s'], 'Year-End Review 4 goals stagger by 50 ms');
      t.expect(await t.waitForStable(4000), 'Year-End Review settles cleanly');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Year-End Review passes WCAG contrast');
      await t.game('act', 'closeAll');

      // Reduced motion: instant final pay ($149), 0 rolling, no animations on h2::after or .li.
      await t.game('scene', 'settings');
      await t.waitForStable();
      await t.page.click('[data-act="motion"][data-arg="reduced"]');
      await t.game('act', 'closeAll');
      await t.game('setState', {
        summary: {
          date: 'Spring 15', real: 'Mar 15', rating: 4.3, visitors: 18, wage: 96, excellence: 15,
          orders: [{ title: 'Sweep the Welcome Center', done: true, pay: 20 }, { title: 'Weed the Rose Garden', done: true, pay: 18 }],
        },
      });
      const red = await t.page.evaluate(() => {
        window.__game.scene('summary');
        const p = document.querySelector('#screen > .panel');
        const h2 = p?.querySelector('h2');
        const pay = p?.querySelector('.pay-num');
        return {
          rolling: pay?.dataset.rolling || '',
          text: pay?.textContent || '',
          ruleAnim: getComputedStyle(h2, '::after').animationName,
          liAnim: getComputedStyle(p.querySelector('.cer-list .li')).animationName,
        };
      });
      t.equal(red, { rolling: '', text: '$149', ruleAnim: 'none', liAnim: 'none' }, 'Reduced motion renders Day Report pay and list immediately with zero animation');
      await t.game('scene', 'settings');
      await t.page.click('[data-act="motion"][data-arg="auto"]');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W4-B24: live page size (in-play + worst modal-open) and shipped payload stay under PAGE_GUARD and PAYLOAD_CAP',
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.waitForStable();
      const inPlay = await pageChars(t);
      t.expect(inPlay < PAGE_GUARD, `${t.viewport} in-play ${inPlay} < ${PAGE_GUARD} (${GUARD_TEXT})`);

      // Check worst modal across day 0 and late-year day 300 (inventory, settings, shop, help, board, journal all tabs).
      let worst = { label: 'in-play', n: inPlay };
      for (const day of [0, 300]) {
        await garden(t, { seed: 7, day, at: 'gate', time: 620 });
        await t.waitForStable();
        for (const sc of ['inventory', 'settings', 'shop', 'help', 'board', 'summary']) {
          await t.game('scene', sc);
          await t.waitForStable();
          const n = await pageChars(t);
          if (n > worst.n) worst = { label: `${sc}(d${day})`, n };
          t.expect(n < PAGE_GUARD, `${t.viewport} ${sc}(d${day}) ${n} < ${PAGE_GUARD}`);
        }
        await t.game('scene', 'journal');
        await t.waitForStable();
        for (const tab of ['orders', 'year', 'calendar', 'garden', 'map', 'staff', 'notes']) {
          await t.page.click(`[data-act="jtab"][data-arg="${tab}"]`);
          await t.waitForStable();
          const n = await pageChars(t);
          if (n > worst.n) worst = { label: `journal:${tab}(d${day})`, n };
          t.expect(n < PAGE_GUARD, `${t.viewport} journal:${tab}(d${day}) ${n} < ${PAGE_GUARD}`);
        }
        await t.game('act', 'closeAll');
      }

      const { indexBytes: htmlBytes, payload: shipped } = shippedBytes(ROOT);
      t.log(`shipped payload=${shipped} (${PAYLOAD_CAP - shipped} B left under ${PAYLOAD_CAP}); index.html=${htmlBytes} B; ${t.viewport} in-play=${inPlay}, worst modal=${worst.label} ${worst.n} (${PAGE_GUARD - worst.n} left under ${GUARD_TEXT}; ${t.gpu ? 'HS_GPU=1' : 'software'})`);
      t.expect(shipped <= PAYLOAD_CAP, `shipped payload ${shipped} <= ${PAYLOAD_CAP} (${PAYLOAD_CAP - shipped} B left)`);
      // Verify hotbar images restore synchronously on closeDialog.
      const restored = await t.page.evaluate(() => [...document.querySelectorAll('#hotbar img')].every((i) => /^data:image\/png;base64,/.test(i.getAttribute('src') || '')));
      t.equal(restored, true, 'all #hotbar img data:image/png srcs restore synchronously after closing modals');
    },
  },
];
