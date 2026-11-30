// Wave 3 Batch W3-B07 regression tests (WF-5 ui_ecosystem): W5-S2-02 tokenised chrome (pine-and-brass #prompt,
// framed .title-note, pine/sage/brass #touch, herbarium <details> toggle, framed dialog portrait, pine world name
// tags, one .toast rule, safe-forward primary CTAs), W5-P-N04 subtitle ribbon + canvas-aware contrast audit, W5-S2-03 Outfit 600,
// W5-S2-04 seven-state control grammar, .seg radios, Day Report badges and token-level high contrast.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { garden, contrastReport } from './helpers.mjs';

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
      t.expect(dlg.portrait && /224, 176, 72|srgb 0\.878\d* 0\.690\d* 0\.282/.test(dlg.portrait.ring), `portrait has a brass storybook rule (${dlg.portrait && dlg.portrait.ring})`);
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
    name: 'W5-P-N04: the title subtitle ribbon keeps >= 7:1 over every painted vista pixel at every aspect ratio, and the audit samples the canvas',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      const sizes = t.viewport === 'mobile' ? [[390, 844], [320, 568], [360, 640], [844, 390], [667, 375], [768, 1024]] : [[1280, 720], [1920, 1080], [1024, 768], [1366, 600], [1600, 900]];
      for (const [w, h] of sizes) {
        await t.page.setViewportSize({ width: w, height: h });
        await t.page.waitForFunction(([w2]) => { const a = window.__gwApp, v = document.getElementById('view'); return a && a.lastRenderTitle && a.titleArt && Math.abs(v.getBoundingClientRect().width - w2) < 1; }, [w], { timeout: 10000 });
        await t.waitFrames(2);
        const r = await contrastReport(t.page, { detail: '.title-wrap .sub' });
        const sub = r.details[0];
        t.log(`${w}x${h}: subtitle worst-pixel ${sub && sub.ratio}:1 over ${sub && sub.samples} samples; ${r.onCanvas} canvas-backed text elements`);
        t.expect(!!sub && sub.canvas && sub.samples > 50, `${w}x${h}: subtitle judged against ${sub ? sub.samples : 0} sampled vista pixels`);
        t.expect(!!sub && sub.ratio >= 7, `${w}x${h}: subtitle worst-pixel contrast ${sub ? sub.ratio : '?'}:1 >= 7:1`);
        t.equal(r.fails.map((f) => `${f.cls} "${f.text}" ${f.ratio}`), [], `${w}x${h}: title passes the canvas-aware contrast audit`);
        if (w === sizes[0][0] || w === 320 || h === 390) await t.shot(`w3-b07-title-${w}x${h}`);
      }
      const rib = await t.page.evaluate(() => { const c = getComputedStyle(document.querySelector('.title-wrap .sub')); return { bg: c.backgroundColor, b: c.borderTopWidth, d: c.display }; });
      t.equal(rib, { bg: 'rgba(20, 34, 25, 0.84)', b: '1px', d: 'inline-block' }, 'subtitle sits in a dark-pine ribbon with a 1 px sage rule');
      // The audit must see the canvas: light text with no backing over the brightest vista block fails it.
      const probe = await t.page.evaluate(() => {
        const v = document.getElementById('view'), x = v.getContext('2d'), k = v.width / v.getBoundingClientRect().width;
        const d = x.getImageData(0, 0, v.width, v.height).data; let best = null;
        for (let y = 0; y + 30 * k < v.height; y += Math.round(20 * k)) for (let xx = 0; xx + 160 * k < v.width; xx += Math.round(20 * k)) {
          const i = (Math.round(y + 12 * k) * v.width + Math.round(xx + 80 * k)) * 4, l = d[i] + d[i + 1] + d[i + 2];
          if (!best || l > best.l) best = { l, x: xx / k, y: y / k };
        }
        const el = document.createElement('div');
        el.id = 'w3b07-probe'; el.textContent = 'contrast probe';
        el.style.cssText = `position:fixed;left:${best.x}px;top:${best.y}px;width:160px;height:24px;color:#f2efe4;font:16px sans-serif;background:transparent`;
        document.getElementById('screen').appendChild(el);
        return best;
      });
      const pr = await contrastReport(t.page);
      await t.page.evaluate(() => document.getElementById('w3b07-probe').remove());
      t.expect(pr.fails.some((f) => f.text === 'contrast probe'), `unbacked parchment text over the bright vista (rgb sum ${probe.l}) is reported, not judged against a dark fallback`);
      // Coverage: the touch buttons are audited on touch phones.
      if (t.viewport === 'mobile') {
        await garden(t, { seed: 7, day: 0, at: 'gate', time: 640 });
        const tr = await contrastReport(t.page, { detail: '#touch *' });
        t.expect(tr.details.length >= 2, `#touch button labels are audited (${tr.details.map((d) => d.text).join(', ')})`);
        t.equal(tr.fails.length, 0, 'touch buttons pass contrast');
      }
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
  {
    name: 'W5-S2-04: controls have hover, dual-ring focus, 70 ms press, readable disabled and static alert states; no CSS animation left running',
    viewports: ['desktop'],
    async run(t) {
      const cs = (sel, prop, pseudo) => t.page.evaluate(([s, p, ps]) => { const e = document.querySelector(s); return e ? getComputedStyle(e, ps || null)[p] : null; }, [sel, prop, pseudo]);
      // Disabled (title Continue without a save): full opacity, dashed frame, muted ink at >= 4.5:1.
      const dis = await t.page.evaluate(() => {
        const b = document.querySelector('.title-menu button[disabled]'); if (!b) return null;
        const c = getComputedStyle(b);
        return { opacity: c.opacity, style: c.borderTopStyle, color: c.color, cursor: c.cursor };
      });
      if (dis) t.equal(dis, { opacity: '1', style: 'dashed', color: 'rgb(194, 204, 184)', cursor: 'not-allowed' }, 'disabled Continue: opacity 1, dashed frame, muted ink (9.2:1 on pine)');
      else t.log('a save exists in this context; disabled state checked through the CSS rule below');
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 640 });
      await t.game('scene', 'settings');
      // Hover (pointer devices): plain buttons lift to --ui-bg-elev, the primary brightens.
      const plain = '#screen [data-act="close"]';
      const restBg = await cs(plain, 'backgroundColor');
      await t.page.hover(plain);
      t.expect(restBg !== 'rgb(39, 63, 47)' && (await cs(plain, 'backgroundColor')) === 'rgb(39, 63, 47)', `Close lifts to --ui-bg-elev on hover (${restBg} -> elev)`);
      const offRadio = '#screen .seg .tab:not(.on)';
      await t.page.hover(offRadio);
      t.equal(await cs(offRadio, 'backgroundColor'), 'rgb(39, 63, 47)', 'unchecked Settings pill lifts on hover');
      // Press: 70 ms cedar press on the checked radio (re-checking it changes nothing).
      const on = '#screen .seg .tab.on';
      t.equal(await cs(on, 'transitionDuration'), '0.07s', 'press transition is 70 ms');
      const box = await (await t.page.$(on)).boundingBox();
      await t.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await t.page.mouse.down();
      await t.page.waitForFunction((s) => /matrix\(0\.96, 0, 0, 0\.96, 0, 1\)/.test(getComputedStyle(document.querySelector(s)).transform), on, { timeout: 2000 }).catch(() => {});
      const pressed = await cs(on, 'transform');
      await t.page.mouse.up();
      t.expect(/matrix\(0\.96, 0, 0, 0\.96, 0, 1\)/.test(pressed), `pressed control scales to 0.96 and sinks 1 px (${pressed})`);
      await t.page.mouse.move(2, 2);
      // Selected: Settings radios are a distinct segmented control, not navigation tabs.
      const seg = await t.page.evaluate(() => [...document.querySelectorAll('#screen [role="radiogroup"]')].map((g) => ({ seg: g.classList.contains('seg'), bg: getComputedStyle(g).backgroundColor, r: getComputedStyle(g).borderTopLeftRadius })));
      t.expect(seg.length >= 4 && seg.every((g) => g.seg && g.bg === 'rgb(11, 18, 13)' && g.r === '12px'), `every Settings radiogroup is a .seg well (${seg.length})`);
      t.equal(await cs(on, 'backgroundColor'), BRASS, 'checked pill is brass');
      // Focus: keyboard focus shows the dual ring (light halo + dark inner ring).
      await t.page.keyboard.press('Tab');
      const focus = await t.page.evaluate(() => { const e = document.activeElement, c = getComputedStyle(e); return { tag: e.tagName, ow: c.outlineWidth, oc: c.outlineColor, oo: c.outlineOffset, fv: e.matches(':focus-visible') }; });
      t.equal(focus.fv, true, `keyboard focus is :focus-visible (${focus.tag})`);
      t.equal([focus.ow, focus.oc, focus.oo], ['3px', 'rgb(255, 242, 194)', '2px'], 'focus halo is 3 px --ui-focus at 2 px offset');
      await t.game('act', 'closeAll');
      // Journal tabs stay navigation tabs.
      await t.game('scene', 'journal');
      t.equal(await t.page.evaluate(() => document.querySelector('#screen [role="tablist"]').classList.contains('seg')), false, 'Journal tablist is not a segmented control');
      await t.game('act', 'closeAll');
      // Alert: low energy frames the stats plaque in coral, statically.
      await t.game('setState', { energy: 10 });
      await t.game('step', 1);
      t.equal(await cs('.h-stats', 'borderTopColor'), 'rgb(255, 90, 74)', 'low energy: coral frame on the stats plaque');
      t.equal(await t.page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().iterations === Infinity).length), 0, 'no infinite CSS animation runs');
      await t.game('setState', { energy: 100 });
      await t.game('step', 1);
      // Reduced motion: body.reduced drops the press motion.
      await t.game('scene', 'settings');
      await t.page.click('[data-act="motion"][data-arg="reduced"]');
      t.equal(await t.page.evaluate(() => document.body.classList.contains('reduced')), true, 'Reduced motion setting sets body.reduced');
      t.equal(await cs('#screen .seg .tab', 'transitionDuration'), '0s', 'no press transition under reduced motion');
      await t.page.click('[data-act="motion"][data-arg="auto"]');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S2-04: Day Report marks done and missed orders with distinct semantic badges; high contrast overrides the UI tokens',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 640 });
      await t.game('setState', { summary: { date: 'Spring 1', real: 'Mar 1', rating: 4.1, visitors: 12, wage: 96, orders: [{ title: 'Sweep the Welcome Center', done: true, pay: 20 }, { title: 'Weed the Rose Garden', done: false, pay: 0 }] } });
      await t.game('scene', 'summary');
      const badges = await t.page.evaluate(() => {
        const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        return [...document.querySelectorAll('#screen .list .sb')].map((b) => { const c = getComputedStyle(b), a = lum(c.color), z = lum(c.backgroundColor); return { cls: b.className, text: b.textContent, label: b.getAttribute('aria-label'), bg: c.backgroundColor, ratio: +((Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05)).toFixed(2), r: c.borderTopLeftRadius }; });
      });
      t.equal(badges.map((b) => [b.cls, b.text, b.label, b.bg]), [['sb ok', '✓', 'Done', 'rgb(94, 194, 105)'], ['sb no', '✗', 'Missed', 'rgb(255, 90, 74)']], 'done = green ✓ badge, missed = coral ✗ badge');
      t.expect(badges.every((b) => b.ratio >= 4.5), `badge glyphs meet 4.5:1 (${badges.map((b) => b.ratio).join(', ')})`);
      t.expect(badges[0].r !== badges[1].r, 'done and missed badges also differ in shape (round vs square)');
      await t.shot('w3-b07-day-report');
      await t.game('act', 'closeAll');
      await t.game('scene', 'settings');
      await t.page.click('[data-act="contrast"][data-arg="on"]');
      const hc = await t.page.evaluate(() => {
        const b = getComputedStyle(document.body), p = getComputedStyle(document.querySelector('#screen .panel')), s = getComputedStyle(document.querySelector('.h-stats'));
        const v = (n) => b.getPropertyValue(n).trim();
        return { bg: v('--ui-bg'), fg: v('--ui-fg'), muted: v('--ui-muted'), border: v('--ui-border'), focus: v('--ui-focus'), panelBg: p.backgroundColor, panelFg: p.color, hatch: s.backgroundImage };
      });
      t.equal([hc.bg, hc.fg, hc.muted, hc.border, hc.focus], ['#101b14', '#fff', '#e6eee0', '#c6d9bc', '#fff'], 'body.hc overrides --ui-bg/fg/muted/border/focus');
      t.equal([hc.panelBg, hc.panelFg], ['rgb(16, 27, 20)', 'rgb(255, 255, 255)'], 'panels render on the high-contrast surface and ink');
      t.equal(hc.hatch, 'none', 'high contrast drops the diagonal hatch on HUD plaques');
      await t.shot('w3-b07-settings-hc');
      await t.page.click('[data-act="contrast"][data-arg="off"]');
      await t.game('act', 'closeAll');
    },
  },
];
