// Wave 3 Batch W3-B07 regression tests (WF-5 ui_ecosystem): W5-S2-02 tokenised chrome (pine-and-brass #prompt,
// framed .title-note, pine/sage/brass #touch, herbarium <details> toggle, framed dialog portrait, pine world name
// tags, one .toast rule, safe-forward primary CTAs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { garden } from './helpers.mjs';

const GAME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (...p) => fs.readFileSync(path.join(GAME_DIR, ...p), 'utf8');
const PINE = 'rgb(31, 51, 38)', INK = 'rgb(242, 239, 228)', BRASS = 'rgb(224, 176, 72)', SAGE = 'rgb(106, 138, 90)';

export const tests = [
  {
    name: 'W5-S2-02: chrome is tokenised (no raw rgba(16,14,12) boxes, one .toast rule) and world name tags are pine plates',
    node: true,
    async run(t) {
      const css = src('src', 'styles', 'main.css');
      t.equal((css.match(/rgba\(16,14,12/g) || []).length, 0, 'main.css has no raw rgba(16,14,12) chrome boxes');
      t.equal((css.match(/#1a1612/gi) || []).length, 0, 'main.css has no #1a1612 ink');
      const base = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
      t.equal((base.match(/(^|\})\.toast\{/g) || []).length, 1, 'exactly one base .toast rule outside media queries');
      for (const tok of ['--ui-border-soft', '--ui-veil', '--sem-good', '--sem-warn', '--sem-water']) t.expect(css.includes(tok + ':'), `:root declares ${tok}`);
      const scene = src('src', 'js', 'render', 'scene.js');
      const tag = scene.slice(scene.indexOf('const tag=(name'), scene.indexOf('const tag=(name') + 500);
      t.expect(!/rgba\(16,14,12/.test(tag) && /rpill\(ctx,x,y,w,h/.test(tag) && /#c8a66a/.test(tag) && /#f2efe4/.test(tag), 'NPC/George name tags draw a rounded pine plate with a brass rule and parchment ink');
    },
  },
  {
    name: 'W5-S2-02: #prompt, .title-note, #touch, toasts, <details> and the dialog portrait use the pine/sage/brass chrome',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const title = await t.page.evaluate(() => {
        const n = document.querySelector('.title-note'); const cs = n && getComputedStyle(n);
        return n ? { bg: cs.backgroundColor, fg: cs.color, ring: cs.boxShadow } : null;
      });
      if (title) {
        t.expect(/^(rgba?\(31, 51, 38|color\(srgb 0\.12)/.test(title.bg), `.title-note sits on translucent pine (${title.bg})`);
        t.equal(title.fg, INK, '.title-note ink is --ui-fg');
        t.expect(title.ring.includes('106, 138, 90'), '.title-note is framed by a sage rule');
      }
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 640 });
      await t.game('setState', { litter: { '88,50': 'litter' } });
      await t.game('act', 'teleport', 88, 51, 'up');
      await t.game('act', 'selectItem', 'grabber');
      await t.game('step', 2);
      const ch = await t.page.evaluate(() => {
        const cs = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e) : null; };
        const pr = document.getElementById('prompt'), pk = pr.querySelector('.pk');
        return {
          prHidden: pr.hidden, prText: pr.textContent, prBg: cs('#prompt').backgroundColor, prFg: cs('#prompt').color, prRing: cs('#prompt').boxShadow,
          pk: pk ? { bg: getComputedStyle(pk).backgroundColor, fg: getComputedStyle(pk).color } : null,
          a: { bg: cs('#btn-a').backgroundColor, fg: cs('#btn-a').color }, b: { bg: cs('#btn-b').backgroundColor, fg: cs('#btn-b').color },
          pad: cs('#pad').borderTopColor, knob: cs('#pad .knob').backgroundColor,
        };
      });
      t.equal(ch.prHidden, false, 'prompt shows for the litter in front');
      t.expect(/^\S+: Pick up/.test(ch.prText), `prompt text still reads "Key: verb" (${ch.prText})`);
      t.equal(ch.prBg, PINE, '#prompt is a pine pill');
      t.equal(ch.prFg, INK, '#prompt ink is --ui-fg');
      t.expect(ch.prRing.includes('224, 176, 72'), '#prompt carries a brass rule');
      t.equal(ch.pk, { bg: BRASS, fg: PINE }, '#prompt key/touch badge is a brass keycap');
      t.equal(ch.a, { bg: BRASS, fg: PINE }, '#btn-a is the brass primary touch button');
      t.equal(ch.b, { bg: PINE, fg: INK }, '#btn-b is a pine touch button');
      t.equal(ch.pad, SAGE, '#pad ring is sage');
      t.expect(/^(rgba?\(194, 204, 184|color\(srgb 0\.76)/.test(ch.knob), `#pad knob is sage (${ch.knob})`);

      await t.page.evaluate(() => { document.getElementById('toasts').innerHTML = ''; });
      await t.game('act', 'toast', 'Paths swept.', 'good');
      const toast = await t.page.evaluate(() => { const cs = getComputedStyle(document.querySelector('#toasts .toast')); return { bg: cs.backgroundColor, fg: cs.color, left: cs.borderLeftColor, top: cs.borderTopColor }; });
      t.equal(toast, { bg: PINE, fg: INK, left: 'rgb(94, 194, 105)', top: SAGE }, 'toast: pine plate, sage frame, --sem-good accent');

      await t.game('act', 'closeAll');
      await t.game('act', 'talk', 'opal');
      const dlg = await t.page.evaluate(() => {
        const d = document.querySelector('.dialog details'), s = d && d.querySelector('summary');
        const bye = document.querySelector('.dialog [data-act="close"]');
        const out = { has: !!d };
        if (!d) return out;
        const before = getComputedStyle(s, '::before');
        out.marker = getComputedStyle(s).listStyleType;
        out.border = getComputedStyle(d).borderTopStyle;
        out.chev = before.maskImage || before.webkitMaskImage;
        out.closedT = before.transform;
        out.sumH = s.getBoundingClientRect().height;
        out.gap = bye.getBoundingClientRect().top - d.getBoundingClientRect().bottom;
        d.open = true;
        out.openT = getComputedStyle(s, '::before').transform;
        d.open = false;
        const p = getComputedStyle(document.querySelector('.dialog .portrait'));
        out.portrait = { border: p.borderTopColor, ring: p.boxShadow };
        return out;
      });
      if (dlg.has) {
        t.equal(dlg.marker, 'none', 'Source summary drops the raw browser disclosure marker');
        t.equal(dlg.border, 'solid', '<details> is framed');
        t.expect(/svg/.test(dlg.chev || ''), 'summary carries an SVG chevron');
        t.expect(dlg.closedT === 'none' && /matrix/.test(dlg.openT), `chevron rotates when opened (${dlg.closedT} -> ${dlg.openT})`);
        t.expect(dlg.sumH >= 44, `Source toggle is a 44 px target (${dlg.sumH})`);
        t.expect(dlg.gap >= 8, `Source toggle sits >= 8 px above Bye (${dlg.gap.toFixed(1)})`);
      } else t.log('Opal has no fact today; <details> checks covered by the card screen');
      t.equal(dlg.portrait && dlg.portrait.border, SAGE, 'portrait frame keeps the sage border');
      t.expect(dlg.portrait && /224, 176, 72/.test(dlg.portrait.ring), 'portrait has a brass storybook rule');
      await t.shot('w3-b07-dialog');
      await t.game('act', 'closeAll');
      await t.game('scene', 'card');
      const card = await t.page.evaluate(() => { const s = document.querySelector('#screen details > summary'); return s ? { marker: getComputedStyle(s).listStyleType, h: s.getBoundingClientRect().height } : null; });
      if (card) t.equal(card.marker, 'none', 'intro card Source toggle is the herbarium toggle too');
      await t.game('act', 'closeAll');
      await t.shot('w3-b07-prompt-touch');
    },
  },
  {
    name: 'W5-S2-02: gold primary stays on the safe forward action (Start shift, Not yet), never on early Clock out',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 600 });
      const prim = () => t.page.evaluate(() => [...document.querySelectorAll('#screen .btn.primary')].map((b) => b.textContent.trim()));
      await t.game('scene', 'board');
      t.equal(await prim(), ['Start shift'], 'morning board: only Start shift is primary');
      await t.game('act', 'closeAll');
      await t.game('scene', 'bed');
      t.equal(await prim(), ['Not yet'], 'morning clock-out confirm: only Not yet is primary');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S2-03: every Outfit text runs at its bundled weight 600 (no faux bold), dead era vars gone, Garden table aligned',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const audit = () => t.page.evaluate(() => {
        const bad = []; let n = 0;
        for (const el of document.querySelectorAll('body *')) {
          if (!el.offsetParent || ![...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
          const cs = getComputedStyle(el);
          if (!/^"?Outfit/.test(cs.fontFamily)) continue;
          n++;
          if (cs.fontWeight !== '600') bad.push(`${el.tagName}.${el.className} "${el.textContent.trim().slice(0, 24)}" ${cs.fontWeight}`);
        }
        return { n, bad };
      });
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 640 });
      let total = 0; const bad = [];
      const take = async (sc) => { const r = await audit(); total += r.n; for (const b of r.bad) bad.push(`${sc}: ${b}`); };
      await take('hud');
      for (const sc of ['journal', 'board', 'summary', 'settings', 'help', 'inventory', 'bed']) {
        await t.game('scene', sc);
        await take(sc);
        await t.game('act', 'closeAll');
      }
      await t.game('act', 'talk', 'opal');
      await take('dialog');
      await t.game('act', 'closeAll');
      for (const b of bad.slice(0, 10)) t.log(b);
      t.expect(total >= 10, `audited ${total} Outfit text elements`);
      t.equal(bad.length, 0, 'every Outfit text element computes font-weight 600 (the only bundled Outfit face)');
      const root = await t.page.evaluate(() => {
        const cs = getComputedStyle(document.documentElement);
        return { victorian: cs.getPropertyValue('--disp-victorian'), deco: cs.getPropertyValue('--disp-deco'), bg: cs.getPropertyValue('--ui-bg').trim(), outfit: document.fonts.check('600 20px Outfit') };
      });
      t.equal([root.victorian, root.deco], ['', ''], 'dead era font variables are gone from :root');
      t.equal(root.bg, '#1f3326', ':root --ui-bg matches UI_THEME');
      t.equal(root.outfit, true, 'Outfit 600 is loaded');
      await t.game('scene', 'journal');
      await t.page.click('[data-act="jtab"][data-arg="garden"]');
      await t.waitFrames(2);
      const th = await t.page.evaluate(() => [...document.querySelectorAll('#screen table.keys th')].map((e) => getComputedStyle(e).textAlign));
      t.equal(th, ['left', 'right', 'right', 'left'], 'Garden table: Area/To do headers left, Tidy/Bloom numbers right');
      await t.game('act', 'closeAll');
    },
  },
];
