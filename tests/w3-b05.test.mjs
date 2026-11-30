// Wave 3 Batch W3-B05 regression tests (WF-5 layout_ergonomics): W5-P-N01 toast stacking and lanes,
// W5-S3-03 fused #hotbar-label pill, delimited rating and platform-split toast lanes, W5-S3-04 touch-ui
// modality and 150% text caps, W5-P-N05 stacked .li action rows on narrow screens and at 150% text.
import { garden, click, contrastReport } from './helpers.mjs';

const rects = (page, sels) => page.evaluate((sels) => Object.fromEntries(Object.entries(sels).map(([k, s]) => {
  const el = document.querySelector(s);
  if (!el) return [k, null];
  const r = el.getBoundingClientRect();
  return [k, { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height, shown: getComputedStyle(el).display !== 'none' && r.height > 0 }];
})), sels);
const overlap = (a, b) => !!(a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);

export const tests = [
  {
    name: 'W5-P-N01: #toasts stacks above #screen and .dialog, takes a top-center lane over desktop modals and the title, and stays clear of play lanes',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const z = await t.page.evaluate(() => ({
        toasts: +getComputedStyle(document.getElementById('toasts')).zIndex,
        screen: +getComputedStyle(document.getElementById('screen')).zIndex,
        wipe: +getComputedStyle(document.getElementById('wipe')).zIndex,
      }));
      t.equal(z.toasts, 25, '#toasts z-index is 25');
      t.expect(z.toasts > z.screen && z.toasts > 22 && z.toasts < z.wipe, `#screen ${z.screen} / .dialog 22 < #toasts ${z.toasts} < #wipe ${z.wipe}`);

      // A toast fired inside a modal (Pause -> Save now) sits above the scrim, in the top lane on desktop.
      await t.game('scene', 'pause');
      await t.game('act', 'toast', 'Game saved.', 'good');
      await t.waitFrames(2);
      let r = await rects(t.page, { toasts: '#toasts', toast: '#toasts .toast', panel: '#screen .panel' });
      t.expect(r.toast && r.toast.shown, 'in-modal toast is rendered');
      if (t.viewport === 'desktop') {
        t.expect(r.toasts.top <= 20, `desktop in-modal #toasts docks at the top (${r.toasts.top.toFixed(1)})`);
        t.expect(r.toast.bottom <= r.panel.top + 1 || r.toast.bottom <= 80, `desktop in-modal toast stays in the top lane (${r.toast.bottom.toFixed(1)})`);
      }
      await t.shot('w3-b05-n01-pause-toast');
      await t.game('act', 'closeAll');

      // Dialogue: the bottom-anchored .dialog never covers a toast.
      await t.page.evaluate(() => { document.getElementById('toasts').innerHTML = ''; });
      await t.game('act', 'talk', 'opal');
      await t.game('act', 'toast', 'You have plenty of that.', 'warn');
      await t.waitFrames(2);
      r = await rects(t.page, { toast: '#toasts .toast', dialog: '.dialog' });
      t.expect(!overlap(r.toast, r.dialog), `toast (${r.toast?.top.toFixed(1)}-${r.toast?.bottom.toFixed(1)}) clears .dialog (${r.dialog?.top.toFixed(1)})`);
      await t.shot('w3-b05-n01-dialog-toast');
      await t.game('act', 'closeAll');
      await t.page.evaluate(() => { document.getElementById('toasts').innerHTML = ''; });

      // Title: a toast never sits on top of .title-note.
      await t.game('scene', 'title');
      await t.game('act', 'toast', 'Simple graphics from the next start.', 'info');
      await t.waitFrames(2);
      r = await rects(t.page, { toast: '#toasts .toast', note: '.title-note', menu: '.title-menu' });
      t.expect(!overlap(r.toast, r.note), 'title toast clears .title-note');
      if (t.viewport === 'desktop') t.expect(!overlap(r.toast, r.menu), 'desktop title toast clears .title-menu');
    },
  },
  {
    name: 'W5-P-N01: storage blocked shows one Title banner, no duplicate boot toast, and keeps the Pause storage note',
    viewports: ['desktop', 'mobile'],
    initScript: () => {
      const no = () => { throw new Error('storage blocked'); };
      Object.defineProperty(window, 'localStorage', { get: no, configurable: true });
    },
    async run(t) {
      const s = await t.state();
      t.equal(s.storageOK, false, 'storage is blocked');
      t.equal(s.scene, 'title', 'boot lands on the Title');
      const boot = await t.page.evaluate(() => ({
        toasts: document.querySelectorAll('#toasts .toast').length,
        log: window.__gwApp.toastLog.slice(),
        notes: [...document.querySelectorAll('.title-note')].map((e) => e.textContent.trim()),
      }));
      t.equal(boot.toasts, 0, 'no boot toast renders over the Title');
      t.expect(!boot.log.some((m) => /Saving is unavailable/.test(m)), `no storage toast was fired (${boot.log.join(' | ')})`);
      t.equal(boot.notes.filter((n) => n.includes('Saving is unavailable in this browser.')).length, 1, 'the Title shows the storage notice exactly once');
      await t.shot('w3-b05-n01-storage-title');
      await t.game('newGame', { seed: 11 });
      await t.game('scene', 'pause');
      const note = await t.page.evaluate(() => document.querySelector('#screen .panel')?.textContent || '');
      t.expect(note.includes('Saving is unavailable in this browser'), 'Pause keeps its storage note');
    },
  },
  {
    name: 'W5-S3-03: #hotbar-label pill fuses atop the hotbar (name, tier, water, Auto), rating sits delimited in .h-stats, and toast lanes split by platform',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.page.evaluate(() => {
        const s = window.__game.getState();
        window.__game.setState({ litter: { [`${s.target.x},${s.target.y}`]: 'litter' } });
      });
      await t.game('act', 'selectItem', 'can');
      await t.waitFrames(2);
      const label = () => t.page.evaluate(() => {
        const el = document.getElementById('hotbar-label');
        return { text: el.textContent, tier: el.querySelector('.hl-b')?.textContent || null, water: el.querySelector('.hl-w')?.textContent || null, auto: !!el.querySelector('.hl-a'), hidden: el.hidden || getComputedStyle(el).display === 'none', aria: el.getAttribute('aria-hidden') };
      });
      let lb = await label();
      const s0 = await t.state();
      t.expect(!lb.hidden && lb.text.includes('Watering can'), `label names the selected tool ("${lb.text}")`);
      t.equal(lb.water, `${s0.can}/10`, 'label shows the can water count S.can/cap');
      t.equal(lb.tier, null, 'no tier badge at Tier 1');
      t.equal(lb.auto, true, 'Smart-Auto badge shows while auto-use is on (default)');
      t.equal(lb.aria, 'true', 'label is aria-hidden (slots already carry the name)');
      await t.game('setState', { tier: 2, can: 12 });
      await t.waitFrames(2);
      lb = await label();
      t.expect(lb.text.includes('Hose reel'), `Tier 2 name ("${lb.text}")`);
      t.equal(lb.tier, 'T2', 'Tier 2 badge');
      t.equal(lb.water, '12/30', 'Tier 2 water count uses the Tier 2 cap');
      await t.game('act', 'selectItem', 'grabber');
      await t.game('scene', 'settings');
      await click(t, 'smartAuto', 'off');
      await t.game('act', 'closeAll');
      await t.waitFrames(2);
      lb = await label();
      t.equal(lb.auto, false, 'Smart-Auto badge hides when auto-use is off');
      t.equal(lb.tier, null, 'untiered tool shows no tier badge');
      await t.game('scene', 'settings');
      await click(t, 'smartAuto', 'on');
      await t.game('act', 'closeAll');
      for (const [msg, k] of [['First toast.', 'info'], ['Second toast.', 'good'], ['Third toast.', 'quest']]) await t.game('act', 'toast', msg, k);
      await t.waitFrames(3);

      const m = await rects(t.page, { label: '#hotbar-label', hb: '#hotbar', prompt: '#prompt', toasts: '#toasts', quest: '#h-quest', hud: '#hud', pad: '#pad', ab: '#touch .abtns', stats: '#hud .h-stats', rate: '#h-money .h-rate', cash: '#h-money .h-cash' });
      t.expect(Math.abs(m.label.bottom - m.hb.top) <= 0.5, `label fuses to the hotbar at 0px gap (${m.label.bottom.toFixed(1)} vs ${m.hb.top.toFixed(1)})`);
      t.expect(Math.abs((m.label.left + m.label.right) / 2 - (m.hb.left + m.hb.right) / 2) <= 1, 'label is centered on the hotbar');
      t.expect(m.prompt.shown && m.prompt.bottom <= m.label.top - 2, `#prompt (${m.prompt.bottom.toFixed(1)}) sits above the label (${m.label.top.toFixed(1)})`);
      t.expect(m.stats.left <= m.rate.left && m.rate.right <= m.stats.right + 0.5 && m.rate.left >= m.cash.right, 'rating sits inside .h-stats, after the cash');
      const rateCss = await t.page.evaluate(() => { const cs = getComputedStyle(document.querySelector('#h-money .h-rate')); return { bw: parseFloat(cs.borderLeftWidth), text: document.getElementById('h-money').textContent }; });
      t.expect(rateCss.bw >= 1, 'rating is visually delimited from cash by a rule');
      t.expect(/\$[\d,]+ [\d.]+★/.test(rateCss.text), `#h-money reads cash then rating ("${rateCss.text}")`);
      const vis = await t.page.evaluate(() => [...document.querySelectorAll('#toasts .toast')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.dataset.text));
      if (t.viewport === 'desktop') {
        t.expect(m.toasts.bottom <= m.prompt.top - 4, `desktop #toasts (${m.toasts.bottom.toFixed(1)}) rise above #prompt (${m.prompt.top.toFixed(1)})`);
        t.expect(m.toasts.top >= m.quest.bottom + 4, 'desktop #toasts stay clear of #h-quest');
        t.equal(vis.length, 3, 'desktop shows up to 3 toasts');
      } else {
        t.expect(m.toasts.top >= m.hud.bottom + 1 && m.toasts.top <= m.hud.bottom + 10, `mobile #toasts dock just beneath #hud (${m.toasts.top.toFixed(1)} vs ${m.hud.bottom.toFixed(1)})`);
        t.equal(vis, ['Second toast.', 'Third toast.'], 'mobile shows the newest 2 toasts');
        t.expect(!overlap(m.label, m.pad) && !overlap(m.label, m.ab), 'label clears the touch pad and A/B buttons');
        t.expect(m.prompt.bottom <= m.pad.top + 1, '#prompt still sits above the pad');
      }
      await t.shot('w3-b05-s303-label');

      // Behind a modal the label hides with the hotbar.
      await t.game('scene', 'pause');
      lb = await label();
      t.equal(lb.hidden, true, 'label hides behind an open modal');
      await t.game('act', 'closeAll');

      if (t.viewport === 'desktop') {
        // 150% text: the stack prompt / label / hotbar still clears.
        await t.game('scene', 'settings');
        await click(t, 'text', '1.5');
        await t.game('act', 'closeAll');
        await t.game('act', 'toast', 'Big text toast.', 'info');
        await t.waitFrames(3);
        const b = await rects(t.page, { label: '#hotbar-label', hb: '#hotbar', prompt: '#prompt', toasts: '#toasts' });
        t.expect(Math.abs(b.label.bottom - b.hb.top) <= 0.5, '150% label stays fused to the hotbar');
        t.expect(b.prompt.bottom <= b.label.top - 2 && b.toasts.bottom <= b.prompt.top - 4, '150% prompt and toasts stack above the label');
        await t.shot('w3-b05-s303-label-150');
        await t.game('scene', 'settings');
        await click(t, 'text', '1');
        await t.game('act', 'closeAll');
      } else {
        for (const [w, h] of [[320, 568], [844, 390]]) {
          await t.page.setViewportSize({ width: w, height: h });
          await t.waitFrames(3);
          const c = await rects(t.page, { label: '#hotbar-label', hb: '#hotbar', prompt: '#prompt', pad: '#pad', ab: '#touch .abtns' });
          t.expect(Math.abs(c.label.bottom - c.hb.top) <= 0.5, `${w}x${h} label fused to the hotbar`);
          t.expect(!overlap(c.label, c.pad) && !overlap(c.label, c.ab), `${w}x${h} label clears pad and A/B`);
          t.expect(c.prompt.bottom <= c.label.top - 2, `${w}x${h} prompt above the label`);
          const sw = await t.page.evaluate(() => document.documentElement.scrollWidth);
          t.expect(sw <= w, `${w}x${h} no horizontal overflow`);
          await t.shot(`w3-b05-s303-label-${w}x${h}`);
        }
      }
    },
  },
  {
    name: 'W5-S3-04: body.touch-ui hides keycaps and [Esc] chips on touch, headers stay on one row, modals hide hotbar and touch, 150% text caps hold',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const keys = () => t.page.evaluate(() => {
        const k = document.querySelector('#hotbar .slot .k');
        const cs = getComputedStyle(k);
        return { touchUi: document.body.classList.contains('touch-ui'), kShown: cs.display !== 'none', kSize: parseFloat(cs.fontSize), kBg: cs.backgroundColor };
      });
      const header = () => t.page.evaluate(() => {
        const row = document.querySelector('#screen .panel > .row.spread:first-child');
        const h2 = row.querySelector('h2'), btn = row.querySelector('[data-act="close"]'), kbd = btn.querySelector('.kbd');
        const r = (e) => e.getBoundingClientRect();
        return { wrap: getComputedStyle(row).flexWrap, h2: { top: r(h2).top, bottom: r(h2).bottom }, btn: { top: r(btn).top, bottom: r(btn).bottom, right: r(btn).right, h: r(btn).height }, rowRight: r(row).right, kbdShown: !!kbd && getComputedStyle(kbd).display !== 'none', btnText: btn.innerText.trim(), btnFits: btn.scrollWidth <= btn.clientWidth + 1 };
      });
      let k = await keys();
      if (t.viewport === 'mobile') {
        t.equal(k.touchUi, true, 'touch phone sets body.touch-ui');
        t.equal(k.kShown, false, 'hotbar keycaps hide on touch');
      } else {
        t.equal(k.touchUi, false, 'mouse-and-keyboard desktop has no touch-ui');
        t.equal(k.kShown, true, 'desktop keeps hotbar keycaps');
        t.equal(k.kSize, 10, 'desktop .slot .k is 10px');
        t.expect(k.kBg !== 'rgba(0, 0, 0, 0)' && k.kBg !== 'transparent', `desktop keycap has a dark pill backing (${k.kBg})`);
      }

      // Panel headers (Supplies / Pack) keep the title and Close on one row at 390 and 320 px.
      const widths = t.viewport === 'mobile' ? [390, 320] : [1280];
      for (const w of widths) {
        if (t.viewport === 'mobile') await t.page.setViewportSize({ width: w, height: w === 320 ? 568 : 844 });
        for (const sc of ['supplies', 'inventory']) {
          await t.game('scene', sc);
          await t.waitFrames(2);
          const h = await header();
          t.equal(h.wrap, 'nowrap', `${w}px ${sc} header does not wrap`);
          t.expect(h.btn.top < h.h2.bottom && h.h2.top < h.btn.bottom, `${w}px ${sc} title and Close share one row`);
          t.expect(h.btn.right <= h.rowRight + 0.5 && h.btn.h <= 50, `${w}px ${sc} Close stays on the row (${h.btn.h.toFixed(1)}px tall)`);
          t.expect(h.btnFits, `${w}px ${sc} Close label fits inside its button`);
          t.equal(h.kbdShown, t.viewport === 'desktop', `${w}px ${sc} Close shows its [Esc] chip only off touch`);
          const sw = await t.page.evaluate(() => document.documentElement.scrollWidth);
          t.expect(sw <= w, `${w}px ${sc} no horizontal overflow`);
          if (w === 320 && sc === 'supplies') await t.shot('w3-b05-s304-supplies-320');
          await t.game('act', 'closeAll');
        }
      }
      if (t.viewport === 'mobile') await t.page.setViewportSize({ width: 390, height: 844 });

      // Any open modal (dialogue included) hides the hotbar, its label and the touch controls.
      await t.game('act', 'talk', 'opal');
      const hidden = await t.page.evaluate(() => ['hotbar', 'hotbar-label', 'touch'].map((id) => getComputedStyle(document.getElementById(id)).display));
      t.equal(hidden, ['none', 'none', 'none'], 'dialogue hides #hotbar, #hotbar-label and #touch');
      await t.game('act', 'closeAll');

      // Touch layout forced on (desktop) adds touch-ui; 150% text keeps keycaps, touch buttons and #h-quest capped.
      await t.game('scene', 'settings');
      await click(t, 'touch', 'on');
      await click(t, 'text', '1.5');
      await t.game('act', 'closeAll');
      await t.waitFrames(3);
      const big = await t.page.evaluate(() => {
        const q = document.getElementById('h-quest');
        const vis = [...q.querySelectorAll('.q-list .q')].filter((e) => getComputedStyle(e).display !== 'none').length;
        const a = getComputedStyle(document.getElementById('btn-a')), small = getComputedStyle(document.querySelector('#btn-a small'));
        return { touchUi: document.body.classList.contains('touch-ui'), kSize: parseFloat(getComputedStyle(document.querySelector('#hotbar .slot .k')).fontSize), qW: q.getBoundingClientRect().width, vw: innerWidth, rem: parseFloat(getComputedStyle(document.documentElement).fontSize), vis, total: q.querySelectorAll('.q-list .q').length, aSize: parseFloat(a.fontSize), smallSize: parseFloat(small.fontSize) };
      });
      t.equal(big.touchUi, true, 'Touch layout "Always show" sets body.touch-ui');
      t.equal(big.kSize, 10, '150% text leaves .slot .k at 10px');
      t.equal(big.aSize, 20, '150% text leaves the A letter at 20px');
      t.equal(big.smallSize, 11, '150% text leaves the A sub-label at 11px');
      if (t.viewport === 'desktop') {
        t.expect(big.qW <= Math.min(22 * big.rem, 0.34 * big.vw) + 1, `desktop 150% #h-quest ${big.qW.toFixed(1)}px <= min(22rem, 34vw)`);
        t.expect(big.vis <= 2 && big.total >= 3, `desktop 150% #h-quest collapses to 2 orders (${big.vis}/${big.total})`);
        await t.page.click('#h-quest');
        const exp = await t.page.evaluate(() => ({ attr: document.getElementById('h-quest').getAttribute('aria-expanded'), vis: [...document.querySelectorAll('#h-quest .q-list .q')].filter((e) => getComputedStyle(e).display !== 'none').length }));
        t.equal(exp.attr, 'true', 'desktop 150% #h-quest toggles open');
        t.equal(exp.vis, big.total, 'expanded #h-quest shows every order');
        await t.page.click('#h-quest');
      }
      await t.shot('w3-b05-s304-150');
      await t.game('scene', 'settings');
      await click(t, 'touch', 'auto');
      await click(t, 'text', '1');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-P-N05: supply and shop rows stack actions under the text at <= 520px and 150% text; desktop orders scan on one line',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620, money: 5000 });
      const rows = (sel) => t.page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((li) => li.querySelector(':scope > .btn')).map((li) => {
        const r = (e) => e.getBoundingClientRect();
        const grow = li.querySelector(':scope > .grow'), btns = [...li.querySelectorAll(':scope > .btn')];
        const cs = getComputedStyle(li);
        const muted = grow.querySelector('.muted');
        return { li: { left: r(li).left, right: r(li).right - parseFloat(cs.paddingRight) }, grow: { top: r(grow).top, bottom: r(grow).bottom, w: r(grow).width }, liW: r(li).width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
          mutedLines: muted ? Math.round(r(muted).height / (parseFloat(getComputedStyle(muted).lineHeight) || parseFloat(getComputedStyle(muted).fontSize) * 1.36)) : 0,
          btns: btns.map((b) => ({ top: r(b).top, left: r(b).left, right: r(b).right, h: r(b).height })) };
      }), sel);
      const check = (label, list, stacked) => {
        t.expect(list.length >= 2, `${label}: rows with action buttons found (${list.length})`);
        for (const [i, row] of list.entries()) {
          const first = row.btns[0], last = row.btns[row.btns.length - 1];
          if (stacked) {
            t.expect(first.top >= row.grow.bottom - 1, `${label} row ${i + 1}: buttons sit on row 2 under the text`);
            t.expect(row.grow.w >= row.liW - 46 - 1, `${label} row ${i + 1}: text gets the full width beside the icon (${row.grow.w.toFixed(0)} of ${row.liW.toFixed(0)})`);
            t.expect(Math.abs(last.right - row.li.right) <= 1, `${label} row ${i + 1}: buttons are right-aligned`);
            t.expect(row.mutedLines <= 2, `${label} row ${i + 1}: detail line wraps to <= 2 lines (${row.mutedLines})`);
          } else {
            t.expect(first.top < row.grow.bottom, `${label} row ${i + 1}: buttons stay beside the text`);
          }
          for (let j = 1; j < row.btns.length; j++) t.expect(row.btns[j].left - row.btns[j - 1].right >= 8, `${label} row ${i + 1}: >= 8px between buttons`);
          for (const b of row.btns) t.expect(b.h >= 44, `${label} row ${i + 1}: button >= 44px tall`);
        }
      };
      const sizes = t.viewport === 'mobile' ? [[390, 844], [320, 568]] : [[1280, 800]];
      for (const [w, h] of sizes) {
        await t.page.setViewportSize({ width: w, height: h });
        await t.game('scene', 'supplies');
        await t.waitFrames(2);
        check(`${w}px supplies`, await rows('#screen .li'), t.viewport === 'mobile');
        if (w === 320) await t.shot('w3-b05-n05-supplies-320');
        await t.game('scene', 'shop');
        await t.waitFrames(2);
        check(`${w}px shop`, await rows('#screen .li'), t.viewport === 'mobile');
        await t.game('act', 'closeAll');
      }
      if (t.viewport === 'desktop') {
        // 100% text: every visible order is one line with a truncating title and a separate count.
        const q = await t.page.evaluate(() => [...document.querySelectorAll('#h-quest .q-list .q')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => {
          const qt = e.querySelector('.q-t'), qp = e.querySelector('.q-p');
          return { h: e.getBoundingClientRect().height, lh: qt.getBoundingClientRect().height, ws: getComputedStyle(qt).whiteSpace, to: getComputedStyle(qt).textOverflow, hasP: !!qp };
        }));
        t.expect(q.length >= 2, `desktop shows ${q.length} orders`);
        for (const [i, o] of q.entries()) t.expect(o.ws === 'nowrap' && o.to === 'ellipsis' && o.hasP && o.h <= o.lh + 1, `order ${i + 1} is one truncating line with its own count`);
        // 150% text stacks the supply rows on desktop too.
        await t.game('scene', 'settings');
        await click(t, 'text', '1.5');
        await t.game('scene', 'supplies');
        await t.waitFrames(2);
        check('desktop 150% supplies', await rows('#screen .li'), true);
        await t.shot('w3-b05-n05-supplies-150');
        await t.game('scene', 'settings');
        await click(t, 'text', '1');
        await t.game('act', 'closeAll');
      }
    },
  },
  {
    name: 'W3-B05: page size stays under the 650 KB runtime guard',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const bytes = await t.page.evaluate(() => document.documentElement.outerHTML.length);
      t.log(`outerHTML chars in game: ${bytes} (${665600 - bytes} left under 665,600)`);
      t.expect(bytes < 650 * 1024, `page ${bytes} chars < 665,600`);
    },
  },
];
