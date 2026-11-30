// Wave 4 Batch W4-B12 regression tests (WF-5 input_accessibility).
// - W5-S2-16: the :focus-visible halo is a dark / light / dark sandwich (2 px --ui-bg, the 3 px --ui-focus outline,
//   2 px --ui-bg outside it) that no control's own box-shadow can remove, so the light ring meets a dark ring on both
//   sides (>= 10:1) over dark panels, gold buttons and bright snow, in standard and high-contrast mode.
// Every check reads state or pixels after waiting on state, never on time.
import { garden, click, yd } from './helpers.mjs';
import { pageSize } from './page-guard.mjs';

const lum = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const A = lum(a), B = lum(b); return +((Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05)).toFixed(2); };
const near = (a, b, d = 14) => a.every((v, i) => Math.abs(v - b[i]) <= d);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// Keyboard modality first (a lone modifier key, which the game ignores), then focus the control.
async function focusVisible(t, sel) {
  await t.page.keyboard.press('Shift');
  return t.page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; e.focus(); return e.matches(':focus-visible'); }, sel);
}

// Pixels on a ray out of the focused control's edge (dir 'right' or 'up', through the middle of that side):
// inner ring (0-2 px out), light ring (2-5 px), outer ring (5-7 px) and the backdrop 12 px out.
async function halo(t, sel, dir) {
  await t.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const r = await t.page.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; }, sel);
  const cx = Math.round((r.l + r.r) / 2), cy = Math.round((r.t + r.b) / 2);
  const pts = dir === 'right'
    ? [0, 3, 5, 12].map((k) => [Math.ceil(r.r) + k, cy])
    : [1, 4, 6, 13].map((k) => [cx, Math.floor(r.t) - k]);
  const buf = await t.page.screenshot({ scale: 'css', animations: 'disabled' });
  const [inner, light, outer, back] = await t.page.evaluate(async ([b64, pts]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    return pts.map(([X, Y]) => [...x.getImageData(X, Y, 1, 1).data].slice(0, 3));
  }, [buf.toString('base64'), pts]);
  return { inner, light, outer, back, inLight: ratio(light, inner), outLight: ratio(light, outer), backLight: ratio(light, back), backLum: +lum(back).toFixed(3) };
}

async function checkHalo(t, sel, dir, what, tok) {
  const h = await halo(t, sel, dir);
  await t.shot('w4b12-halo-' + what.replace(/[^a-z0-9]+/gi, '-').toLowerCase());
  t.log(`${what}: inner ${h.inner} light ${h.light} outer ${h.outer} backdrop ${h.back} (lum ${h.backLum}); light/inner ${h.inLight}:1, light/outer ${h.outLight}:1, light/backdrop ${h.backLight}:1`);
  t.expect(near(h.light, hex(tok.focus)), `${what}: the light ring is --ui-focus ${tok.focus} (${h.light})`);
  t.expect(near(h.inner, hex(tok.bg)) && near(h.outer, hex(tok.bg)), `${what}: a --ui-bg ${tok.bg} ring sits inside and outside it (${h.inner} / ${h.outer})`);
  t.expect(h.inLight >= 10 && h.outLight >= 10, `${what}: the light ring is >= 10:1 against the dark ring on both sides (${h.inLight}:1 / ${h.outLight}:1)`);
  return h;
}

const tokens = (t) => t.page.evaluate(() => { const cs = getComputedStyle(document.body); const v = (n) => { const d = document.createElement('i'); d.style.color = cs.getPropertyValue(n); document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return '#' + c.match(/\d+/g).slice(0, 3).map((x) => (+x).toString(16).padStart(2, '0')).join(''); }; return { focus: v('--ui-focus'), bg: v('--ui-bg') }; });

export const tests = [
  {
    name: 'W5-S2-16: the focus halo is dark / light / dark and >= 10:1 on dark panels, gold buttons and bright snow, standard and high contrast',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      for (const hc of [false, true]) {
        const mode = hc ? 'high contrast' : 'standard';
        await t.game('scene', 'settings');
        if (hc !== (await t.state()).settings.contrast) await click(t, 'contrast', hc ? 'on' : 'off');
        await t.page.waitForFunction((hc) => document.body.classList.contains('hc') === hc, hc);
        const tok = await tokens(t);
        t.equal(tok, hc ? { focus: '#ffffff', bg: '#101b14' } : { focus: '#fff2c2', bg: '#1f3326' }, `${mode} focus and ring tokens`);
        // Dark panel: the checked Motion pill (a .seg tab, whose own box-shadow is none).
        t.equal(await focusVisible(t, '#screen [data-act="motion"][aria-checked="true"]'), true, `${mode}: the Motion pill has keyboard focus`);
        await checkHalo(t, '#screen [data-act="motion"][aria-checked="true"]', 'right', `${mode} Settings pill on a dark panel`, tok);
        await t.game('scene', 'game');
        // Gold call to action: Pause's Resume (.btn.primary, whose own box-shadow outranks button:focus-visible).
        await t.game('scene', 'pause');
        t.equal(await focusVisible(t, '#screen .btn.primary'), true, `${mode}: Resume has keyboard focus`);
        const g = await checkHalo(t, '#screen .btn.primary', 'right', `${mode} gold Resume button`, tok);
        t.expect(ratio(g.inner, hex(hc ? '#ffd54f' : '#e0b048')) >= 3, `${mode}: the dark inner ring separates the gold fill from the light ring`);
        await t.game('scene', 'game');
      }
      await t.game('scene', 'settings');
      await click(t, 'contrast', 'off');
      await t.game('scene', 'game');
    },
  },
  {
    name: 'W5-S2-16: the gold touch A button on bright snow keeps a dark ring outside its light focus ring, standard and high contrast',
    viewports: ['mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('wi', 15), at: 'lawnEast', time: 700, weather: 'snow' });
      await t.page.waitForFunction(() => { const s = window.__game.getState(); return s.artPending === 0 && s.artLoaded >= s.artTotal; }, null, { timeout: 20000 });
      for (const hc of [false, true]) {
        const mode = hc ? 'high contrast' : 'standard';
        await t.game('scene', 'settings');
        if (hc !== (await t.state()).settings.contrast) await click(t, 'contrast', hc ? 'on' : 'off');
        await t.game('scene', 'game');
        await t.waitForStable();
        t.equal(await t.page.evaluate(() => !document.getElementById('touch').hidden && !!document.getElementById('btn-a').offsetParent), true, `${mode}: the touch buttons show`);
        const tok = await tokens(t);
        t.equal(await focusVisible(t, '#btn-a'), true, `${mode}: A has keyboard focus`);
        const h = await checkHalo(t, '#btn-a', 'up', `${mode} touch A over snow`, tok);
        t.expect(h.backLum >= 0.45, `${mode}: the backdrop above A is bright snow (luminance ${h.backLum})`);
        await t.page.evaluate(() => document.activeElement.blur());
      }
      await t.game('scene', 'settings');
      await click(t, 'contrast', 'off');
      await t.game('scene', 'game');
      await pageSize(t, 'in play');
    },
  },
];
