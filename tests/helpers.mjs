// Shared helpers for the Woodland Gardens Keeper tests (imported by *.test.mjs; not a test file itself).

// A paused game on a given day of the year (0 = Spring 1), at a named place and time.
export async function garden(t, o = {}) {
  await t.seed(o.seed ?? 7);
  const s = await t.game('scene', { day: o.day ?? 0, at: o.at || 'start', time: o.time ?? 600, weather: o.weather, money: o.money, tx: o.tx, ty: o.ty });
  if (o.setup) return t.game('setState', o.setup);
  return s;
}
export const yd = (sea, d) => ['sp', 'su', 'fa', 'wi'].indexOf(sea) * 28 + d - 1;

// A free walkable tile next to (x, y) to stand on, and the facing toward (x, y).
export async function standBy(t, x, y) {
  const spot = await t.page.evaluate(([x, y]) => {
    for (const [dx, dy, f] of [[0, 1, 'up'], [0, -1, 'down'], [-1, 0, 'right'], [1, 0, 'left']]) if (!window.__game.act('blocked', x + dx, y + dy)) return { x: x + dx, y: y + dy, f };
    return null;
  }, [x, y]);
  if (!spot) throw new Error(`no free tile next to ${x},${y}`);
  await t.game('act', 'teleport', spot.x, spot.y, spot.f);
  return spot;
}
// Use the given item on the tile (x, y) from a neighbouring tile.
export async function useOn(t, item, x, y) {
  await standBy(t, x, y);
  if (item) await t.game('act', 'selectItem', item);
  await t.game('act', 'useAt', x, y);
  return t.state();
}

// Hold a key for n ticks of the paused game (real keyboard events, deterministic stepping).
export async function holdKey(t, key, ticks) {
  await t.page.keyboard.down(key);
  await t.game('step', ticks);
  await t.page.keyboard.up(key);
  await t.game('step', 1);
}
export async function click(t, act, arg) {
  const sel = arg != null ? `[data-act="${act}"][data-arg="${arg}"]` : `[data-act="${act}"]`;
  await t.page.click(sel);
  await t.page.waitForTimeout(30);
}
export const gm = (t, fn, arg) => t.page.evaluate(fn, arg);

// WCAG contrast of every visible text element (HUD, modals, hotbar, prompt, toasts, touch buttons; disabled
// controls included) against what is really behind it. Translucent backgrounds are blended down to the nearest
// opaque one; text with no opaque backing inside #app sits on the painted canvas, so the #view (and #nightfx)
// pixels under the element are sampled and the WORST pixel counts. If the canvas cannot be read, the worse of
// pure white and pure black stands in. Element and ancestor opacity fade the text. The title wordmark (h1 in
// .brand) is a logotype, which WCAG 1.4.3 exempts. opts.detail: a selector whose elements' ratios are returned.
export async function contrastReport(page, opts = {}) {
  await page.waitForFunction(() => [...document.querySelectorAll('#screen>*,#prompt')].every((el) => !el.getAnimations || el.getAnimations({ subtree: true }).every((a) => !a.animationName || a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)), null, { timeout: 2000 }).catch(() => {});
  return page.evaluate(({ detail }) => {
    const parse = (c) => {
      let m = c && c.match(/rgba?\(([^)]+)\)/);
      if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat); return { r: v[0], g: v[1], b: v[2], a: v[3] == null ? 1 : v[3] }; }
      m = c && c.match(/color\(srgb ([^)]+)\)/);
      if (m) { const v = m[1].split(/[ /]+/).filter(Boolean).map(parseFloat); return { r: v[0] * 255, g: v[1] * 255, b: v[2] * 255, a: v[3] == null ? 1 : v[3] }; }
      return null;
    };
    const lum = ({ r, g, b }) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const blend = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
    const ratioOf = (fg, bg) => { const L1 = lum(blend(fg, bg)), L2 = lum(bg); return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); };
    const read = (id) => { const c = document.getElementById(id); if (!c || !c.width) return null; try { const x = c.getContext('2d'); return x ? { c, x } : null; } catch { return null; } };
    const view = read('view'), night = read('nightfx');
    const pixels = (cv, r) => {
      const vr = cv.c.getBoundingClientRect(), sx = cv.c.width / vr.width, sy = cv.c.height / vr.height;
      const x0 = Math.max(0, Math.floor((r.left - vr.left) * sx)), y0 = Math.max(0, Math.floor((r.top - vr.top) * sy));
      const x1 = Math.min(cv.c.width, Math.ceil((r.right - vr.left) * sx)), y1 = Math.min(cv.c.height, Math.ceil((r.bottom - vr.top) * sy));
      if (x1 <= x0 || y1 <= y0) return null;
      try { return { d: cv.x.getImageData(x0, y0, x1 - x0, y1 - y0).data, w: x1 - x0, h: y1 - y0 }; } catch { return null; }
    };
    // Canvas pixels under rect r (sub-sampled to <= ~900 points); null when unreadable.
    const canvasUnder = (r) => {
      const v = view && pixels(view, r); if (!v) return null;
      const n = night && pixels(night, r);
      const step = Math.max(1, Math.round(Math.sqrt((v.w * v.h) / 900))), out = [];
      for (let y = 0; y < v.h; y += step) for (let x = 0; x < v.w; x += step) {
        const i = (y * v.w + x) * 4;
        let p = { r: v.d[i], g: v.d[i + 1], b: v.d[i + 2], a: 1 };
        if (n && n.w === v.w && n.h === v.h && n.d[i + 3]) p = blend({ r: n.d[i], g: n.d[i + 1], b: n.d[i + 2], a: n.d[i + 3] / 255 }, p);
        out.push(p);
      }
      return out;
    };
    const app = document.getElementById('app');
    const backdrop = (el) => {
      const stack = []; let opaque = false, fade = 1;
      for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
        const cs = getComputedStyle(e); fade *= +cs.opacity;
        const c = parse(cs.backgroundColor);
        if (c && c.a > 0) { stack.push(c); if (c.a >= 0.99) { opaque = true; break; } }
        if (e === app) break;
      }
      const under = opaque ? [{ r: 0, g: 0, b: 0, a: 1 }] : (canvasUnder(el.getBoundingClientRect()) || [{ r: 255, g: 255, b: 255, a: 1 }, { r: 0, g: 0, b: 0, a: 1 }]);
      return { fade, bgs: under.map((p) => { let bg = p; for (let i = stack.length - 1; i >= 0; i--) bg = blend(stack[i], bg); return bg; }), canvas: !opaque };
    };
    const fails = [], details = [];
    let checked = 0, onCanvas = 0;
    for (const el of document.querySelectorAll('#hud *, #screen *, #hotbar *, #prompt, .toast, #touch *')) {
      if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      if (el.tagName === 'H1' && el.closest('.brand')) continue; // logotype (WCAG 1.4.3 exception)
      const fg = parse(cs.color); if (!fg) continue;
      const bd = backdrop(el);
      const ink = { ...fg, a: fg.a * bd.fade };
      const ratio = Math.min(...bd.bgs.map((bg) => ratioOf(ink, bg)));
      const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700;
      const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
      checked++; if (bd.canvas) onCanvas++;
      if (detail && el.matches(detail)) details.push({ text: el.textContent.trim().slice(0, 40), ratio: +ratio.toFixed(2), canvas: bd.canvas, samples: bd.bgs.length });
      if (ratio < need) fails.push({ text: el.textContent.trim().slice(0, 40), ratio: +ratio.toFixed(2), need, tag: el.tagName, cls: el.className });
    }
    return { checked, onCanvas, fails, details };
  }, { detail: opts.detail || null });
}
