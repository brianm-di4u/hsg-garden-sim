// Wave 1 Batch W1-B03 regression tests: W2-S1-01 (accessible dual-coded January tulip nursery tags,
// strict D.inEvent('tulipPlanting', d) gating, mirrored bulb crate icons, Greenhouse rows & describeTarget).
import { garden, yd, standBy, contrastReport } from './helpers.mjs';

const EXPECTED_BADGES = [
  { key: 'red', code: 'R', shape: 'circle', name: 'Red', hex: '#e03444' },
  { key: 'yellow', code: 'Y', shape: 'diamond', name: 'Yellow', hex: '#f6cc2a' },
  { key: 'white', code: 'W', shape: 'square', name: 'White', hex: '#f6f2ea' },
  { key: 'pink', code: 'P', shape: 'triangle', name: 'Pink', hex: '#f48cb4' },
  { key: 'purple', code: 'V', shape: 'hexagon', name: 'Purple', hex: '#9b64d8' },
  { key: 'orange', code: 'O', shape: 'star', name: 'Orange', hex: '#f2842e' },
];

// Sample dark-pine tag interior (#1f3326 @ 0.90) and #f2efe4 border/letter pixels inside a rendered bed tile.
const sampleTileTag = (t, tx, ty) => t.page.evaluate(([tx, ty]) => {
  const R = window.__gwScene.R;
  const ctx = R.ctx;
  const x0 = Math.round((tx - R.cam.x) * R.u);
  const y0 = Math.round((ty - R.cam.y) * R.u);
  const w = Math.max(1, Math.round(R.u));
  const h = Math.max(1, Math.round(R.u));
  const img = ctx.getImageData(x0, y0, w, h).data;
  const lum = (r, g, b) => {
    const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  let pinePx = 0, rimPx = 0;
  let pineLumSum = 0, rimLumSum = 0;
  const tagX0 = Math.floor(w * 0.08), tagX1 = Math.ceil(w * 0.92);
  const tagY0 = Math.floor(h * 0.14), tagY1 = Math.ceil(h * 0.64);
  for (let y = tagY0; y < tagY1; y++) {
    for (let x = tagX0; x < tagX1; x++) {
      const i = (y * w + x) * 4;
      const r = img[i], g = img[i + 1], b = img[i + 2];
      // Dark-pine #1f3326 (31,51,38) blended at 0.90 over pine straw or snow stays dark green-tinted (g > r && g >= b - 4 && max < 95).
      if (r < 85 && g < 98 && b < 88 && g >= r + 4) {
        pinePx++;
        pineLumSum += lum(r, g, b);
      }
      // Cream rim/letter #f2efe4 (242,239,228).
      if (r > 215 && g > 210 && b > 195) {
        rimPx++;
        rimLumSum += lum(r, g, b);
      }
    }
  }
  const pineLum = pinePx ? pineLumSum / pinePx : 1;
  const rimLum = rimPx ? rimLumSum / rimPx : 0;
  const contrast = pinePx && rimPx ? (Math.max(rimLum, pineLum) + 0.05) / (Math.min(rimLum, pineLum) + 0.05) : 0;
  return { pinePx, rimPx, contrast: +contrast.toFixed(2), u: R.u };
}, [tx, ty]);

const firstVisibleBedTile = (t) => t.page.evaluate(() => {
  const gm = window.__gwApp.gm;
  const R = window.__gwScene.R;
  const vw = R.cssW / R.ts, vh = R.cssH / R.ts;
  const found = gm.tulipTiles.map((k) => k.split(',').map(Number)).find(([x, y]) => {
    if (gm.S.beds[x + ',' + y]) return false;
    if (x < R.cam.x + 1 || x > R.cam.x + vw - 2 || y < R.cam.y + 2 || y > R.cam.y + vh - 2) return false;
    return !window.__game.act('blocked', x, y + 1);
  });
  return found || null;
});

export const tests = [
  {
    name: 'W2-S1-01: tulip nursery tags gate strictly to wi 11..19 and keep >=7:1 contrast on pine straw and snow',
    viewports: ['desktop'],
    async run(t) {
      // wi 10 (Holiday Lights final night, d=93): ZERO nursery tags on empty beds.
      await garden(t, { seed: 7, day: yd('wi', 10), at: 'gate', time: 700, weather: 'clear' });
      await t.waitForStable();
      const tile = await firstVisibleBedTile(t);
      t.expect(!!tile, 'found visible empty tulip bed tile near gate');
      const [tx, ty] = tile;
      const wi10 = await sampleTileTag(t, tx, ty);
      t.expect(wi10.pinePx < 15 && wi10.rimPx < 15, `wi 10 (outside tulipPlanting) renders no nursery tag (pinePx=${wi10.pinePx}, rimPx=${wi10.rimPx})`);

      // wi 11 (first day of tulipPlanting, d=94) on pine straw: dark-pine tag + #f2efe4 rim/letter with >=7:1 contrast.
      await garden(t, { seed: 7, day: yd('wi', 11), at: 'gate', time: 700, weather: 'clear' });
      await t.waitForStable();
      const wi11Pine = await sampleTileTag(t, tx, ty);
      t.expect(wi11Pine.pinePx >= 200, `wi 11 on pine straw draws dark-pine tag backing (${wi11Pine.pinePx} px)`);
      t.expect(wi11Pine.rimPx >= 40, `wi 11 on pine straw draws #f2efe4 rim and letter (${wi11Pine.rimPx} px)`);
      t.expect(wi11Pine.contrast >= 7, `wi 11 tag internal contrast on pine straw ${wi11Pine.contrast}:1 >= 7:1`);
      await t.shot('w1-b03-tulip-pinestraw');

      // wi 15 on snow: same dark-pine tag stays >=7:1 internal contrast over tex-snow.
      await garden(t, { seed: 7, day: yd('wi', 15), at: 'gate', time: 700, weather: 'snow' });
      await t.waitForStable();
      const wi15Snow = await sampleTileTag(t, tx, ty);
      t.expect(wi15Snow.pinePx >= 200, `wi 15 on snow draws dark-pine tag backing (${wi15Snow.pinePx} px)`);
      t.expect(wi15Snow.rimPx >= 40, `wi 15 on snow draws #f2efe4 rim and letter (${wi15Snow.rimPx} px)`);
      t.expect(wi15Snow.contrast >= 7, `wi 15 tag internal contrast on snow ${wi15Snow.contrast}:1 >= 7:1`);
      await t.shot('w1-b03-tulip-snow');

      // wi 19 (last day of tulipPlanting, d=102): tags still visible.
      await garden(t, { seed: 7, day: yd('wi', 19), at: 'gate', time: 700, weather: 'clear' });
      await t.waitForStable();
      const wi19 = await sampleTileTag(t, tx, ty);
      t.expect(wi19.pinePx >= 200, `wi 19 (final day of tulipPlanting) renders tags (${wi19.pinePx} px)`);

      // wi 20 (Daffodil Days, d=103): tags gone again.
      await garden(t, { seed: 7, day: yd('wi', 20), at: 'gate', time: 700, weather: 'clear' });
      await t.waitForStable();
      const wi20 = await sampleTileTag(t, tx, ty);
      t.expect(wi20.pinePx < 15 && wi20.rimPx < 15, `wi 20 (after tulipPlanting) renders no nursery tag (pinePx=${wi20.pinePx}, rimPx=${wi20.rimPx})`);
    },
  },
  {
    name: 'W2-S1-01: canonical 6-cultivar badges mirror across bulb crate icons, Greenhouse bench, Pack/hotbar, and describeTarget',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('wi', 12), at: 'gate', time: 700, weather: 'clear' });
      await t.waitForStable();

      // 1) Greenhouse supply bench rows carry canonical 6-shape + letter badges and pass WCAG contrast.
      await t.game('scene', 'supplies');
      const rows = await t.page.evaluate(() => [...document.querySelectorAll('#screen .tulip-badge')].map((el) => ({
        cultivar: el.dataset.cultivar,
        code: el.dataset.code,
        shape: el.dataset.shape,
        text: el.textContent.trim(),
        hasSvg: !!el.querySelector('svg'),
        fill: el.querySelector('svg [fill]')?.getAttribute('fill') || '',
      })));
      t.equal(rows.length, 6, `Greenhouse bench shows all 6 cultivar badges (got ${rows.length})`);
      for (const exp of EXPECTED_BADGES) {
        const row = rows.find((r) => r.cultivar === exp.key);
        t.expect(!!row, `Greenhouse has badge for ${exp.key}`);
        if (!row) continue;
        t.equal(row.code, exp.code, `${exp.key} code is ${exp.code}`);
        t.equal(row.shape, exp.shape, `${exp.key} shape is ${exp.shape}`);
        t.equal(row.text, exp.code, `${exp.key} visible badge letter is ${exp.code}`);
        t.equal(row.hasSvg, true, `${exp.key} badge includes inline SVG shape`);
        t.equal(row.fill.toLowerCase(), exp.hex, `${exp.key} swatch hex is ${exp.hex}`);
      }
      const crSup = await contrastReport(t.page);
      t.equal(crSup.fails.length, 0, `Greenhouse supplies screen passes WCAG contrast (${crSup.fails.map((f) => f.text).join(', ')})`);
      await t.shot('w1-b03-supplies');

      // 2) All 6 bulb crate icons in DOM/art.js are pairwise distinguishable in pure grayscale (achromatopsia check).
      const iconDiffs = await t.page.evaluate(async () => {
        const imgs = [...document.querySelectorAll('#screen .li')].filter((li) => li.querySelector('[data-arg^="bulb:"]')).map((li) => ({
          key: li.querySelector('[data-arg^="bulb:"]').dataset.arg.split('|')[0].slice(5),
          src: li.querySelector('img')?.src || '',
        }));
        const lums = [];
        for (const it of imgs) {
          const im = new Image();
          await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = it.src; });
          const c = document.createElement('canvas'); c.width = 64; c.height = 64;
          const g = c.getContext('2d'); g.drawImage(im, 0, 0, 64, 64);
          const d = g.getImageData(6, 28, 50, 26).data; // badge plaque region on crate
          const arr = new Float32Array(50 * 26);
          let dark = 0, bright = 0;
          for (let i = 0; i < arr.length; i++) {
            const L = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
            arr[i] = L;
            if (L < 65) dark++;
            if (L > 200) bright++;
          }
          lums.push({ key: it.key, arr, dark, bright });
        }
        let minPairDiff = Infinity, minPair = '';
        for (let i = 0; i < lums.length; i++) {
          for (let j = i + 1; j < lums.length; j++) {
            let diff = 0;
            for (let p = 0; p < lums[i].arr.length; p++) if (Math.abs(lums[i].arr[p] - lums[j].arr[p]) > 35) diff++;
            if (diff < minPairDiff) { minPairDiff = diff; minPair = `${lums[i].key}-${lums[j].key}`; }
          }
        }
        return {
          count: lums.length,
          minDark: Math.min(...lums.map((x) => x.dark)),
          minBright: Math.min(...lums.map((x) => x.bright)),
          minPairDiff,
          minPair,
        };
      });
      t.equal(iconDiffs.count, 6, 'all 6 bulb crate icons rendered');
      t.expect(iconDiffs.minDark >= 120, `every bulb crate icon has dark-pine badge backing (min ${iconDiffs.minDark} px)`);
      t.expect(iconDiffs.minBright >= 40, `every bulb crate icon has #f2efe4 border + letter (min ${iconDiffs.minBright} px)`);
      t.expect(iconDiffs.minPairDiff >= 25, `all 6 bulb crates are distinguishable in grayscale (min diff ${iconDiffs.minPairDiff} px for ${iconDiffs.minPair})`);

      await t.game('act', 'closeAll');

      // 3) Pack & Hotbar aria-labels and detail mirror the cultivar badge.
      await t.game('act', 'supply', 'bulb:red', 2);
      await t.game('act', 'supply', 'bulb:purple', 2);
      await t.game('act', 'selectItem', 'bulb:purple');
      const hotAria = await t.page.evaluate(() => document.querySelector('#hotbar .slot.sel')?.getAttribute('aria-label') || '');
      t.expect(hotAria.includes('(V)'), `hotbar selected bulb aria-label includes code (V): "${hotAria}"`);
      await t.game('scene', 'inventory');
      const packBadge = await t.page.evaluate(() => {
        const b = document.querySelector('#screen .detail .tulip-badge');
        return b ? { cultivar: b.dataset.cultivar, code: b.dataset.code, shape: b.dataset.shape } : null;
      });
      t.equal(packBadge, { cultivar: 'purple', code: 'V', shape: 'hexagon' }, 'Pack detail displays matching purple (V) hexagon badge');
      const crPack = await contrastReport(t.page);
      t.equal(crPack.fails.length, 0, 'Pack screen with cultivar badge passes WCAG contrast');
      await t.game('act', 'closeAll');

      // 4) describeTarget() states required design color, code, and Match / Mismatch status.
      const tile = await firstVisibleBedTile(t);
      const [bx, by] = tile;
      const want = await t.game('act', 'design', bx, by);
      const wantExp = EXPECTED_BADGES.find((b) => b.key === want);
      const otherExp = EXPECTED_BADGES.find((b) => b.key !== want);
      await t.game('act', 'supply', 'bulb:' + want, 1);
      await t.game('act', 'supply', 'bulb:' + otherExp.key, 1);
      await standBy(t, bx, by);

      // Tool selected (not a bulb): still announces required design color + code.
      await t.game('act', 'selectItem', 'grabber');
      const descTool = await t.game('act', 'describe');
      t.expect(descTool.includes(wantExp.name) && descTool.includes(`(${wantExp.code})`), `non-bulb tool on empty Jan bed names required design: "${descTool}"`);

      // Matching bulb selected: announces required color, code, and Match.
      await t.game('act', 'selectItem', 'bulb:' + want);
      const descMatch = await t.game('act', 'describe');
      t.expect(descMatch.includes(wantExp.name) && descMatch.includes(`(${wantExp.code})`) && /\bMatch\b/.test(descMatch) && !/Mismatch/.test(descMatch), `matching bulb reports Match: "${descMatch}"`);
      await t.shot('w1-b03-prompt-match');

      // Mismatched bulb selected: announces held code, Mismatch, and required color + code.
      await t.game('act', 'selectItem', 'bulb:' + otherExp.key);
      const descMis = await t.game('act', 'describe');
      t.expect(descMis.includes(`(${otherExp.code})`) && /Mismatch/.test(descMis) && descMis.includes(wantExp.name) && descMis.includes(`(${wantExp.code})`), `mismatched bulb reports Mismatch + required design: "${descMis}"`);
      await t.shot('w1-b03-prompt-mismatch');

      // 5) Outside tulipPlanting (wi 10), describeTarget does NOT show January design tags or Match/Mismatch.
      await garden(t, { seed: 7, day: yd('wi', 10), at: 'gate', time: 700, weather: 'clear' });
      // W4-B01 W1-P-N05: the bench stocks bulbs only from wi 11, so a bulb held over from earlier tests the prompt.
      await t.game('act', 'fill', [['bulb:' + want, 1]]);
      await standBy(t, bx, by);
      await t.game('act', 'selectItem', 'grabber');
      const descWi10Tool = await t.game('act', 'describe');
      t.equal(descWi10Tool, '', `wi 10 non-bulb tool shows no tulip design prompt (got "${descWi10Tool}")`);
      t.equal(await t.game('act', 'selectItem', 'bulb:' + want), true, 'wi 10: the held bulb is selected');
      const descWi10Bulb = await t.game('act', 'describe');
      t.expect(!/Match|Mismatch/.test(descWi10Bulb), `wi 10 bulb prompt does not claim January design match (got "${descWi10Bulb}")`);
    },
  },
];
