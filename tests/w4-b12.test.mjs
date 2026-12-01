// Wave 4 Batch W4-B12 regression tests (WF-5 input_accessibility).
// - W5-S2-16: the :focus-visible halo is a dark / light / dark sandwich (2 px --ui-bg, the 3 px --ui-focus outline,
//   2 px --ui-bg outside it) that no control's own box-shadow can remove, so the light ring meets a dark ring on both
//   sides (>= 10:1) over dark panels, gold buttons and bright snow, in standard and high-contrast mode.
// - W5-S3-18: Settings 'Touch layout: Right-handed / Left-handed' (default right-handed, saved, older settings load
//   right-handed) mirrors the pad and the A/B arc (body.touch-flip) in portrait and at 844x390, with the pad still
//   steering the way the finger moves and A/B text reading normally.
// - W5-S5-10: Settings 'Hold to repeat work: On / Off' drives the existing W3-B01 hold cadence (220 / 320 ms); it stays
//   Off by default (Owner Decision 162), is saved, and older settings load with their value. The Standard Gamepad poller
//   is deferred by Owner Decision 114 (after the re-audit) and is not built.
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

// Settings radiogroups in order: heading text and the checked label.
const groups = (t) => t.page.evaluate(() => [...document.querySelectorAll('#screen [role="radiogroup"]')].map((g) => ({ h: document.getElementById(g.getAttribute('aria-labelledby')).textContent, on: [...g.querySelectorAll('[aria-checked="true"]')].map((b) => b.textContent) })));
const storedSettings = (t) => t.page.evaluate(() => { try { return JSON.parse(localStorage.getItem('garvan-settings') || 'null'); } catch { return 'unreadable'; } });
// Boxes of the touch controls (rounded to 0.5 px) and the viewport width.
const touchBoxes = (t) => t.page.evaluate(() => {
  const b = (s) => { const r = document.querySelector(s).getBoundingClientRect(); const q = (v) => Math.round(v * 2) / 2; return { l: q(r.left), r: q(r.right), t: q(r.top), b: q(r.bottom) }; };
  return { w: innerWidth, pad: b('#pad'), a: b('#btn-a'), b: b('#btn-b'), knob: b('#pad .knob') };
});
const mirrored = (R, L, w) => Math.abs(L.l - (w - R.r)) <= 1 && Math.abs(L.r - (w - R.l)) <= 1 && Math.abs(L.t - R.t) <= 1 && Math.abs(L.b - R.b) <= 1;
// Touch the pad centre, slide 40 px right (finger held), read the stick and the knob, lift; then hold A and read useHeld.
async function touchProbe(t) {
  const bx = await touchBoxes(t);
  const cdp = await t.page.context().newCDPSession(t.page);
  const pt = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  const pc = [(bx.pad.l + bx.pad.r) / 2, (bx.pad.t + bx.pad.b) / 2];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(pc[0], pc[1]) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(pc[0] + 40, pc[1]) });
  const stick = await t.page.evaluate((pc) => { const k = document.querySelector('#pad .knob').getBoundingClientRect(); return { x: +window.__gwApp.pad.x.toFixed(2), y: +window.__gwApp.pad.y.toFixed(2), knobDx: Math.round((k.left + k.right) / 2 - pc[0]) }; }, pc);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const ac = [(bx.a.l + bx.a.r) / 2, (bx.a.t + bx.a.b) / 2];
  const hit = await t.page.evaluate((ac) => !!document.elementFromPoint(ac[0], ac[1])?.closest('#btn-a'), ac);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(ac[0], ac[1]) });
  const held = await t.page.evaluate(() => window.__gwApp.useHeld);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  return { stick, hit, held };
}
// Net horizontal flip of an element: the product of every 'scale' and 'transform' x-sign up the tree.
const netFlip = (t, sel) => t.page.evaluate((s) => { let sign = 1; for (let e = document.querySelector(s); e; e = e.parentElement) { const cs = getComputedStyle(e); const sc = cs.scale && cs.scale !== 'none' ? parseFloat(cs.scale) : 1; const m = cs.transform && cs.transform !== 'none' ? new DOMMatrix(cs.transform).a : 1; sign *= Math.sign(sc) * Math.sign(m); } return sign; }, sel);

// Hold Space (a real key) with the game running until the use counter passes `until` or the hold cadence has had
// 1 s to fire again (waiting on the game's own use timer, not on a sleep); returns uses fired while held.
async function holdSpace(t, on) {
  await t.page.evaluate(() => { document.activeElement?.blur(); const a = window.__gwApp; a.useT = 0; a.useBuf = 0; a.queue.length = 0; });
  await t.game('resume');
  const u0 = await t.page.evaluate(() => window.__gwApp.uses);
  await t.page.keyboard.down('Space');
  if (on) await t.page.waitForFunction((u0) => window.__gwApp.uses >= u0 + 3, u0, { timeout: 5000 }).catch(() => {});
  else await t.page.waitForFunction(() => window.__gwApp.uses > 0 && performance.now() - window.__gwApp.useT > 1000, null, { timeout: 5000 }).catch(() => {});
  const n = await t.page.evaluate((u0) => window.__gwApp.uses - u0, u0);
  await t.page.keyboard.up('Space');
  await t.game('pause');
  return n;
}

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
  {
    name: 'W5-S2-16 / Decision 198: a control focused in the scrolled Settings panel and its halo are never under the sticky header (WCAG 2.4.11), 100% and 150% text',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      // Where the focused control and its 7 px halo sit against the sticky header (px from the panel's scrollport top).
      const where = () => t.page.evaluate(() => {
        const p = document.querySelector('#screen>.panel'), h = p.querySelector(':scope>.row.spread:first-child'), e = document.activeElement;
        const top = p.getBoundingClientRect().top + p.clientTop, hr = h.getBoundingClientRect();
        const in_ = p.contains(e) && e !== p, r = in_ ? e.getBoundingClientRect() : null;
        return { inPanel: in_, inHeader: h.contains(e), id: in_ ? `${e.dataset.act || e.tagName}:${e.dataset.arg || ''}` : '', top: r && +(r.top - top).toFixed(1), headerBottom: +(hr.bottom - top).toFixed(1), headerPos: getComputedStyle(h).position };
      });
      const clear = (w) => w.top - 7 >= w.headerBottom - 0.5;
      for (const tx of ['1', '1.5']) {
        await t.game('scene', 'settings');
        await click(t, 'text', tx);
        await t.game('scene', 'game');
        await t.game('scene', 'settings');
        t.expect(await t.waitForStable(4000), `text ${tx}: Settings settled`);
        // The W5-S2-16 path: clicking High contrast scrolls the panel down, then the Motion pill takes keyboard focus.
        await click(t, 'contrast', 'on');
        t.equal(await focusVisible(t, '#screen [data-act="motion"][aria-checked="true"]'), true, `text ${tx}: the Motion pill has keyboard focus`);
        const m = await where();
        t.equal(m.headerPos, 'sticky', `text ${tx}: the Settings header is sticky`);
        t.expect(clear(m), `text ${tx}: the focused Motion pill (top ${m.top}) and its halo clear the sticky header (bottom ${m.headerBottom})`);
        await t.shot(`w4b12-focus-clear-of-header-text-${tx.replace('.', '')}`);
        await click(t, 'contrast', 'off');
        // Shift+Tab up from the last control: every control focused on the way is scrolled clear of the header.
        await t.page.evaluate(() => { const p = document.querySelector('#screen>.panel'); p.scrollTop = p.scrollHeight; const f = [...p.querySelectorAll('button:not([disabled]),summary,[tabindex="0"]')].filter((e) => e.offsetParent); f[f.length - 1].focus(); });
        const seen = new Set(), bad = [];
        for (let i = 0; i < 120; i++) {
          await t.page.keyboard.press('Shift+Tab');
          const w = await where();
          if (!w.inPanel || w.inHeader || seen.has(w.id)) break;
          seen.add(w.id);
          if (!clear(w)) bad.push(`${w.id} top ${w.top} / header ${w.headerBottom}`);
        }
        t.expect(seen.size >= 20, `text ${tx}: the Shift+Tab sweep reached ${seen.size} Settings controls`);
        t.equal(bad, [], `text ${tx}: no control focused by Shift+Tab sits under the sticky header`);
      }
      await t.game('scene', 'settings');
      await click(t, 'text', '1');
      await t.game('scene', 'game');
    },
  },
  {
    name: 'W5-S3-18: Settings Touch layout Left-handed mirrors the pad and the A/B arc in portrait and at 844x390; default, saving and older settings stay right-handed',
    viewports: ['mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      t.equal((await t.state()).settings.lefty, false, 'a new player is right-handed');
      await t.game('scene', 'settings');
      const g = await groups(t);
      const i = g.findIndex((x) => x.h === 'Touch layout');
      t.expect(i > 0 && g[i - 1].h === 'Touch controls', `the Touch layout row follows Touch controls (${g.map((x) => x.h).join(', ')})`);
      t.equal(g[i] && g[i].on, ['Right-handed'], 'Right-handed is checked by default');
      t.equal(await t.page.evaluate(() => [...document.querySelectorAll('#screen [data-act="lefty"]')].map((b) => [b.textContent, b.getAttribute('role'), b.dataset.arg])), [['Right-handed', 'radio', 'off'], ['Left-handed', 'radio', 'on']], 'two radios, Right-handed then Left-handed');
      for (const [w, h, tag] of [[390, 844, 'portrait'], [844, 390, 'landscape']]) {
        await t.page.setViewportSize({ width: w, height: h });
        await t.game('scene', 'settings');
        await click(t, 'lefty', 'off');
        await t.game('scene', 'game');
        await t.waitForStable();
        t.equal(await t.page.evaluate(() => document.body.classList.contains('touch-flip')), false, `${tag}: right-handed has no touch-flip`);
        const R = await touchBoxes(t);
        t.expect(R.pad.r < R.w / 2 && R.a.l > R.w / 2 && R.b.r <= R.a.l, `${tag}: right-handed pad left, B then A on the right (${JSON.stringify(R)})`);
        const pr = await touchProbe(t);
        t.expect(pr.stick.x > 0.4 && pr.stick.knobDx > 0 && pr.hit && pr.held, `${tag}: right-handed pad and A work (${JSON.stringify(pr)})`);
        await t.shot(`w4b12-touch-right-${tag}`);
        await t.game('scene', 'settings');
        await click(t, 'lefty', 'on');
        t.equal((await groups(t)).find((x) => x.h === 'Touch layout').on, ['Left-handed'], `${tag}: Left-handed is checked`);
        await t.game('scene', 'game');
        await t.waitForStable();
        t.equal(await t.page.evaluate(() => document.body.classList.contains('touch-flip')), true, `${tag}: left-handed sets body.touch-flip`);
        const L = await touchBoxes(t);
        t.log(`${tag} ${w}x${h}: right-handed pad ${R.pad.l}-${R.pad.r}, B ${R.b.l}-${R.b.r}, A ${R.a.l}-${R.a.r}; left-handed pad ${L.pad.l}-${L.pad.r}, A ${L.a.l}-${L.a.r}, B ${L.b.l}-${L.b.r}`);
        for (const k of ['pad', 'a', 'b']) t.expect(mirrored(R[k], L[k], w), `${tag}: ${k} is the mirror image of its right-handed box (${JSON.stringify(R[k])} -> ${JSON.stringify(L[k])})`);
        t.expect(L.pad.l > L.w / 2 && L.a.r < L.w / 2 && L.a.r <= L.b.l, `${tag}: left-handed pad right, A then B on the left (A on the outside, its arc mirrored)`);
        t.equal([await netFlip(t, '#btn-a small'), await netFlip(t, '#btn-b small'), await netFlip(t, '#pad .knob')], [1, 1, 1], `${tag}: the A/B labels and the knob are not mirrored`);
        const pl = await touchProbe(t);
        t.expect(pl.stick.x > 0.4 && Math.abs(pl.stick.y) < 0.05 && pl.stick.knobDx > 0, `${tag}: left-handed, sliding right on the pad steers right and the knob follows the finger (${JSON.stringify(pl.stick)})`);
        t.expect(pl.hit && pl.held, `${tag}: left-handed, a touch on A lands on A and holds Use (${JSON.stringify(pl)})`);
        await t.checkLayout();
        await t.shot(`w4b12-touch-left-${tag}`);
        // Settings with its two new rows still lays out (scrolling) at this size.
        await t.game('scene', 'settings');
        await t.page.evaluate(() => document.getElementById('set-hold')?.scrollIntoView({ block: 'center' }));
        await t.checkLayout();
        await t.shot(`w4b12-settings-${tag}`);
        await t.game('scene', 'game');
      }
      t.equal({ lefty: (await t.state()).settings.lefty, stored: (await storedSettings(t))?.lefty }, { lefty: true, stored: true }, 'Left-handed is saved in localStorage');
      await t.reload();
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      t.equal([(await t.state()).settings.lefty, await t.page.evaluate(() => document.body.classList.contains('touch-flip'))], [true, true], 'after a reload the game is still left-handed');
      // Settings written before this item (no lefty) load unchanged and right-handed.
      await t.page.evaluate(() => localStorage.setItem('garvan-settings', JSON.stringify({ text: 1.25, motion: 'reduced', touch: 'on', mute: false, volume: 0.25, music: 'quiet', contrast: false, gfx: 'painted', smartAuto: false, holdRepeat: false })));
      await t.reload();
      const old = (await t.state()).settings;
      t.equal([old.lefty, old.text, old.motion, old.touch, old.volume, old.music, old.smartAuto, await t.page.evaluate(() => document.body.classList.contains('touch-flip'))], [false, 1.25, 'reduced', 'on', 0.25, 'quiet', false, false], 'older settings keep every value and load right-handed');
      // Storage refusing writes: the switch still works for this visit and nothing throws.
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('blocked'); }; });
      await t.game('scene', 'settings');
      await click(t, 'lefty', 'on');
      t.equal(await t.page.evaluate(() => document.body.classList.contains('touch-flip')), true, 'with storage blocked, Left-handed still applies');
      await t.game('scene', 'game');
      await pageSize(t, 'in play');
    },
  },
  {
    name: 'W5-S5-10: Settings Hold to repeat work turns the hold cadence on and off; Off by default, saved, older settings keep their value',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 3, tx: 102, ty: 50, time: 620 });
      t.equal((await t.state()).settings.holdRepeat, false, 'hold to repeat is Off for a new player (Owner Decision 162)');
      await t.game('scene', 'settings');
      const g = await groups(t);
      const i = g.findIndex((x) => x.h === 'Hold to repeat work');
      t.expect(i > 0 && g[i - 1].h === 'Smart tool auto-use', `the Hold to repeat work row follows Smart tool auto-use (${g.map((x) => x.h).join(', ')})`);
      t.equal(g[i] && g[i].on, ['Off'], 'Off is checked by default');
      await t.game('scene', 'game');
      await t.game('act', 'selectItem', 'rake');
      const off = await holdSpace(t, false);
      t.equal(off, 1, `Off: holding Space for over 1 s uses once (${off})`);
      await t.game('scene', 'settings');
      await click(t, 'holdRepeat', 'on');
      t.equal([(await t.state()).settings.holdRepeat, (await groups(t)).find((x) => x.h === 'Hold to repeat work').on, (await storedSettings(t))?.holdRepeat], [true, ['On'], true], 'On is checked, applied and saved');
      await t.game('scene', 'game');
      const on = await holdSpace(t, true);
      t.expect(on >= 3, `On: holding Space repeats the rake on the 220 ms cadence (${on} uses)`);
      await t.game('act', 'selectItem', 'saw');
      t.equal(await t.page.evaluate(() => window.__gwApp.useCadence('saw')), 320, 'heavy tools keep the 320 ms cadence');
      await t.game('scene', 'settings');
      await click(t, 'holdRepeat', 'off');
      t.equal([(await t.state()).settings.holdRepeat, (await storedSettings(t))?.holdRepeat], [false, false], 'Off again, and saved');
      await t.game('scene', 'game');
      await t.game('act', 'selectItem', 'rake');
      t.equal(await holdSpace(t, false), 1, 'Off again: one use per press');
      // Settings saved before this item keep their hold value: true from an older build loads On, a missing value Off.
      for (const [v, want] of [[true, ['On']], [undefined, ['Off']]]) {
        await t.page.evaluate((v) => localStorage.setItem('garvan-settings', JSON.stringify({ text: 1, motion: 'auto', touch: 'auto', volume: 0.5, smartAuto: true, ...(v === undefined ? {} : { holdRepeat: v }) })), v);
        await t.reload();
        await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
        await t.game('scene', 'settings');
        t.equal((await groups(t)).find((x) => x.h === 'Hold to repeat work').on, want, `older settings with holdRepeat ${v} show ${want}`);
        await t.game('scene', 'game');
      }
      await pageSize(t, 'in play');
    },
  },
];
