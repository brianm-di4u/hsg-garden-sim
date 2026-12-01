// Wave 3 Batch W3-B08 regression tests (WF-5 ui_ecosystem): W5-S2-01 one icon grammar. Weather and freeze glyphs
// are inline currentColor SVGs (no OS emoji anywhere in the shipped source), the dead leaves() emoji helper is gone,
// and the canvas item icons use warm-umber #3a2a20 outlines, bespoke Garvan silhouettes for hats, displays, foods and
// the wedding kit, distinct Tier 1/2/3 tool silhouettes with brass II/III pips, and the cultivar badge on bulb crates.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { garden } from './helpers.mjs';

const GAME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (...p) => fs.readFileSync(path.join(GAME_DIR, ...p), 'utf8');
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{2601}\u{2614}\u{26A1}\u{26C8}\u{2744}\u{2B50}]/u;
const BESPOKE = ['hat:cap', 'hat:brim', 'hat:toque', 'hl:pole', 'hl:set', 'hl:blossom', 'hl:arch', 'hl:rose', 'hl:cocoa', 'fd:mums', 'fd:pumpkins',
  'sandwich', 'soup', 'nachos', 'lemonade', 'cookie', 'cocoa', 'kit'];
const TIERED = ['pruners', 'rake', 'can', 'saw', 'mower'];

// Paint item icons in the page and read their pixels (64 px, as the hotbar and Pack use them).
async function iconPixels(t, list) {
  return t.page.evaluate(async (list) => {
    const out = {};
    for (const [id, tier] of list) {
      const url = window.__gwArt.iconURL(id, 64, tier);
      const img = new Image(); img.src = url; await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, 64, 64).data;
      let ink = 0, umber = 0, opaque = 0, pip = 0; const alpha = [], light = [];
      for (let i = 0; i < d.length; i += 4) {
        const [r, gg, b, a] = [d[i], d[i + 1], d[i + 2], d[i + 3]];
        alpha.push(a > 96 ? 1 : 0); light.push(a > 200 && r + gg + b > 600 ? 1 : 0);
        if (a > 200) { opaque++; if (r === 26 && gg === 22 && b === 18) ink++; if (r === 58 && gg === 42 && b === 32) umber++; }
        const p = i / 4, x = p % 64, y = (p / 64) | 0;
        if (x > 40 && y < 18 && a > 200 && r === 224 && gg === 176 && b === 72) pip++;
      }
      out[`${id}|${tier}`] = { url, ink, umber, opaque, pip, alpha: alpha.join(''), light: light.join('') };
    }
    return out;
  }, list);
}
const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n / a.length; };

export const tests = [
  {
    name: 'W5-S2-01: no OS emoji in the shipped source; weather and freeze glyphs are inline SVG; dead leaves() removed; drawIcon takes a tier',
    node: true,
    async run(t) {
      const files = ['src/index.html', 'src/js/ui.js', 'src/js/main.js', 'src/js/render/scene.js', 'src/js/render/art.js', 'src/js/sim/data.js', 'src/js/sim/sim.js'];
      for (const f of files) {
        const m = src(f).match(EMOJI);
        t.expect(!m, `${f} has no OS emoji (${m ? JSON.stringify(m[0]) : 'none'})`);
      }
      const ui = src('src', 'js', 'ui.js');
      t.expect(!/export const leaves=/.test(ui) && !ui.includes('\u{1F343}'), 'dead leaves() emoji helper is gone');
      const wx = ui.slice(ui.indexOf('const WX='), ui.indexOf('const WX=') + 1600);
      for (const k of ['clear', 'rain', 'storm', 'snow', 'ice', 'fog', 'heat']) t.expect(new RegExp(`${k}:\\[wxI\\('${k}'`).test(wx), `WX.${k} is an inline SVG glyph`);
      t.expect(/const wxI=.*stroke="currentColor" stroke-width="1\.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"/.test(ui), 'weather SVGs: 24-unit viewBox, 1.75 round currentColor strokes, aria-hidden');
      t.expect(/WX_FRZ=wxI\('frz'/.test(ui), 'freeze-tonight glyph is an inline SVG');
      const art = src('src', 'js', 'render', 'art.js');
      const di = art.slice(art.indexOf('export function drawIcon('));
      t.expect(/^export function drawIcon\(ctx,ic,s,id,tier=1\)/.test(di), 'drawIcon(ctx, ic, s, id, tier)');
      t.expect(!/\bOUT\b/.test(di) && !di.includes('#1a1612'), 'drawIcon never uses the #1a1612 ink');
      t.expect(/const IO='#3a2a20'/.test(art), 'item icons outline in warm umber #3a2a20');
      t.expect(/export function iconURL\(id,px=64,tier=1\)/.test(art), 'iconURL(id, px, tier)');
      const D = await import('../src/js/sim/data.js');
      const recycled = new Set(['bag', 'gear', 'hut', 'cone', 'wedge', 'chest', 'cup', 'bottle', 'round', 'gourd', 'flower']);
      for (const id of BESPOKE) t.expect(!recycled.has(D.ITEMS[id].ic[0]), `${id} draws a bespoke silhouette (${D.ITEMS[id].ic[0]})`);
      const shapes = BESPOKE.map((id) => D.ITEMS[id].ic[0]);
      t.equal(new Set(shapes).size, shapes.length, 'every hat, display, food and the wedding kit has its own shape');
    },
  },
  {
    name: 'W5-S2-01: HUD weather shows one SVG glyph per weather (plus the freeze glyph) and no emoji text',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 640 });
      for (const w of ['clear', 'rain', 'storm', 'snow', 'ice', 'fog', 'heat']) {
        for (const frz of [false, true]) {
          await t.game('setState', { weather: w, freezeTonight: frz });
          await t.game('step', 1);
          const r = await t.page.evaluate(() => {
            const el = document.getElementById('h-wx'), svgs = [...el.querySelectorAll('svg.wx-ic')];
            const vis = svgs[0] ? svgs[0].getBoundingClientRect() : null;
            return { cls: svgs.map((s) => s.getAttribute('class')), hidden: svgs.every((s) => s.closest('[aria-hidden="true"]')), word: el.querySelector('.wx-w')?.textContent || '',
              text: document.getElementById('hud').textContent, w: vis ? vis.width : 0, stroke: svgs[0] ? getComputedStyle(svgs[0]).stroke : '' };
          });
          t.expect(r.cls[0] === `wx-ic wx-${w}`, `${w}: HUD shows the ${w} SVG glyph (${r.cls.join(' / ')})`);
          t.equal(r.cls.length, frz ? 2 : 1, `${w}${frz ? ' + freeze' : ''}: ${frz ? 'freeze glyph follows' : 'single glyph'}`);
          if (frz) t.equal(r.cls[1], 'wx-ic wx-frz', `${w}: freeze tonight adds the frz glyph`);
          t.expect(r.hidden, `${w}: glyphs are aria-hidden; the screen-reader word stays (${r.word.trim()})`);
          t.expect(r.w >= 12, `${w}: glyph renders at a readable size (${r.w.toFixed(1)} px)`);
          t.expect(!EMOJI.test(r.text), `${w}: no emoji characters anywhere in the HUD`);
        }
      }
      await t.game('setState', { weather: 'rain', freezeTonight: true });
      await t.game('step', 1);
      await t.shot('w3-b08-hud-weather');
    },
  },
  {
    name: 'W5-S2-01: item icons: umber outlines, bespoke silhouettes, Tier 1/2/3 tool silhouettes with brass pips, cultivar badges',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 640 });
      const all = ['pruners', 'trowel', 'rake', 'can', 'grabber', 'saw', 'mower', 'reel', 'straw', 'bulb:red', 'bulb:yellow', 'bulb:white', 'bulb:pink', 'bulb:purple', 'bulb:orange',
        'annuals', 'cloth', 'seed', 'decor', ...BESPOKE];
      const list = [...all.map((id) => [id, 1]), ...TIERED.flatMap((id) => [[id, 2], [id, 3]]), ['trowel', 3]];
      const px = await iconPixels(t, list);
      for (const [id, tier] of list) {
        const p = px[`${id}|${tier}`];
        t.equal(p.ink, 0, `${id} T${tier}: zero #1a1612 outline pixels`);
        t.expect(p.opaque > 300, `${id} T${tier}: draws a solid silhouette (${p.opaque} px)`);
      }
      t.expect(all.filter((id) => px[`${id}|1`].umber > 0).length >= all.length - 2, 'item icons carry #3a2a20 umber outline pixels');
      // Bespoke silhouettes: no two of the listed items, nor the seed bag, share an outline.
      const pool = ['seed', ...BESPOKE];
      let minD = 1, pair = '';
      for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) {
        const d = diff(px[`${pool[i]}|1`].alpha, px[`${pool[j]}|1`].alpha);
        if (d < minD) { minD = d; pair = `${pool[i]} vs ${pool[j]}`; }
      }
      t.expect(minD > 0.06, `hats, displays, foods, kit and the seed bag all have distinct silhouettes (closest ${pair}: ${(minD * 100).toFixed(1)}% of pixels differ)`);
      for (const id of TIERED) {
        const a = px[`${id}|1`], b = px[`${id}|2`], c = px[`${id}|3`];
        t.expect(diff(a.alpha, b.alpha) > 0.08 && diff(b.alpha, c.alpha) > 0.04 && diff(a.alpha, c.alpha) > 0.08,
          `${id}: Tier 1/2/3 silhouettes differ (${(diff(a.alpha, b.alpha) * 100).toFixed(1)}%, ${(diff(b.alpha, c.alpha) * 100).toFixed(1)}%, ${(diff(a.alpha, c.alpha) * 100).toFixed(1)}%)`);
        t.equal(a.pip, 0, `${id} T1: no tier pip`);
        t.expect(b.pip > 20 && c.pip > b.pip, `${id}: brass pip at T2 (${b.pip} px) and a wider III pip at T3 (${c.pip} px)`);
      }
      t.equal(px['trowel|3'].url, px['trowel|1'].url, 'untiered tools (trowel) keep one icon at every tier');
      const bulbs = ['red', 'yellow', 'white', 'pink', 'purple', 'orange'].map((k) => px[`bulb:${k}|1`].light);
      t.expect(bulbs.every((b, i) => bulbs.every((o, j) => i === j || diff(b, o) > 0.004)), 'each bulb crate stamps its own cultivar badge shape');
      // The hotbar, the Pack and the held tool follow S.tier.
      await t.game('setState', { tier: 2, inv: [{ id: 'pruners' }, { id: 'rake' }, { id: 'can' }, { id: 'saw' }, { id: 'mower' }, { id: 'trowel' }, { id: 'hat:brim' }, { id: 'kit' }], sel: 0 });
      await t.game('step', 1);
      const hot = await t.page.evaluate(() => [...document.querySelectorAll('#hotbar .slot img')].map((i) => i.getAttribute('src')));
      t.equal(hot[0], px['pruners|2'].url, 'hotbar shows the Tier 2 loppers icon when S.tier is 2');
      t.equal(hot[4], px['mower|2'].url, 'hotbar shows the Tier 2 zero-turn icon');
      t.equal(hot[5], px['trowel|1'].url, 'trowel keeps its single icon');
      await t.game('scene', 'inventory');
      const pack = await t.page.evaluate(() => [...document.querySelectorAll('#screen img')].map((i) => i.getAttribute('src')));
      t.expect(pack.includes(px['saw|2'].url), 'Pack shows the Tier 2 chainsaw icon');
      await t.game('act', 'closeAll');
      // Contact sheet for the visual pass.
      await t.page.evaluate((list) => {
        const d = document.createElement('div'); d.id = 'w3b08-sheet';
        d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#f2efe4;display:flex;flex-wrap:wrap;gap:6px;padding:10px;align-content:flex-start;font:11px system-ui;color:#1f3326';
        for (const [id, tier] of list) d.insertAdjacentHTML('beforeend', `<figure style="margin:0;width:96px;text-align:center"><img src="${window.__gwArt.iconURL(id, 64, tier)}" width="64" height="64" style="background:#273f2f;border-radius:8px"><figcaption>${id}${tier > 1 ? ' T' + tier : ''}</figcaption></figure>`);
        document.body.appendChild(d);
      }, list.filter(([id, tier]) => !(id === 'trowel' && tier === 3)));
      await t.shot('w3-b08-icon-sheet');
      await t.page.evaluate(() => document.getElementById('w3b08-sheet').remove());
    },
  },
];
