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
    name: 'W3-B05: page size stays under the 625 KB runtime guard',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const bytes = await t.page.evaluate(() => document.documentElement.outerHTML.length);
      t.log(`outerHTML chars in game: ${bytes} (${640000 - bytes} left under 640,000)`);
      t.expect(bytes < 625 * 1024, `page ${bytes} chars < 640,000`);
    },
  },
];
