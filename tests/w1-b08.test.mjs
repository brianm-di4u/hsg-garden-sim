// Wave 1 Batch W1-B08 regression tests:
// - W5-S5-02: non-color-only cues (low-energy diagonal stripes + '! Low' badge, toast category icons, hotbar/Pack cultivar badges)
import { garden, yd, click, contrastReport } from './helpers.mjs';

const CULTIVARS = [
  { key: 'red', code: 'R', shape: 'circle', hex: '#e03444' },
  { key: 'yellow', code: 'Y', shape: 'diamond', hex: '#f6cc2a' },
  { key: 'white', code: 'W', shape: 'square', hex: '#f6f2ea' },
  { key: 'pink', code: 'P', shape: 'triangle', hex: '#f48cb4' },
  { key: 'purple', code: 'V', shape: 'hexagon', hex: '#9b64d8' },
  { key: 'orange', code: 'O', shape: 'star', hex: '#f2842e' },
];

export const tests = [
  {
    name: 'W5-S5-02: low energy shows diagonal stripes and ! Low badge with WCAG contrast and clean mobile HUD',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.waitForStable();

      // Normal energy (>15): no .low class, no diagonal stripe gradient, ! Low badge hidden.
      const normal = await t.page.evaluate(() => {
        const box = document.querySelector('.h-energy');
        const bar = document.getElementById('h-ebar');
        const badge = document.getElementById('h-elow');
        return {
          hasLow: box.classList.contains('low'),
          bgImg: getComputedStyle(bar).backgroundImage,
          badgeHidden: badge.hidden,
        };
      });
      t.equal(normal.hasLow, false, 'normal energy does not set .low');
      t.equal(normal.bgImg, 'none', 'normal energy bar has no diagonal stripe image');
      t.equal(normal.badgeHidden, true, '! Low badge is hidden at normal energy');

      // Low energy (<=15): .low class, repeating-linear-gradient stripes, visible '! Low' badge >=11px.
      await t.game('setState', { energy: 15 });
      await t.waitFrames(2);
      const low = await t.page.evaluate(() => {
        const box = document.querySelector('.h-energy');
        const bar = document.getElementById('h-ebar');
        const badge = document.getElementById('h-elow');
        const hud = document.getElementById('hud').getBoundingClientRect();
        const r = badge.getBoundingClientRect();
        const cs = getComputedStyle(badge);
        return {
          hasLow: box.classList.contains('low'),
          bgImg: getComputedStyle(bar).backgroundImage,
          badgeHidden: badge.hidden,
          badgeText: badge.textContent.trim(),
          badgeW: r.width,
          badgeH: r.height,
          fontSize: parseFloat(cs.fontSize),
          hudH: hud.height,
        };
      });
      t.equal(low.hasLow, true, 'energy <= 15 sets .h-energy.low');
      t.expect(/repeating-linear-gradient/.test(low.bgImg), `low energy bar uses diagonal stripe gradient (got "${low.bgImg}")`);
      t.equal(low.badgeHidden, false, '! Low badge is visible at energy <= 15');
      t.equal(low.badgeText, '! Low', 'low energy badge text is "! Low"');
      t.expect(low.badgeW > 20 && low.badgeH >= 12, `low energy badge has non-zero layout (${low.badgeW.toFixed(1)}x${low.badgeH.toFixed(1)})`);
      t.expect(low.fontSize >= 11, `! Low badge font size ${low.fontSize}px >= 11px`);
      if (t.viewport === 'mobile') {
        t.expect(low.hudH <= 134, `mobile HUD with ! Low stays <= 134px (${low.hudH.toFixed(1)}px)`);
      }

      const cr = await contrastReport(t.page);
      t.equal(cr.fails.length, 0, `low energy HUD passes WCAG contrast (${cr.fails.map((f) => f.text).join(', ')})`);
      await t.checkLayout();
      await t.shot('w1-b08-low-energy');

      // High-contrast mode keeps WCAG contrast on ! Low badge.
      await t.game('scene', 'settings');
      await click(t, 'contrast', 'on');
      await t.game('act', 'closeAll');
      const crHc = await contrastReport(t.page);
      t.equal(crHc.fails.length, 0, `high-contrast low energy HUD passes WCAG (${crHc.fails.map((f) => f.text).join(', ')})`);
      await t.game('scene', 'settings');
      await click(t, 'contrast', 'off');
      await t.game('act', 'closeAll');

      // Recovering above 15 hides ! Low badge and removes stripes.
      await t.game('setState', { energy: 50 });
      await t.waitFrames(2);
      const recovered = await t.page.evaluate(() => ({
        hasLow: document.querySelector('.h-energy').classList.contains('low'),
        badgeHidden: document.getElementById('h-elow').hidden,
      }));
      t.equal(recovered.hasLow, false, 'energy > 15 clears .low');
      t.equal(recovered.badgeHidden, true, 'energy > 15 hides ! Low badge');
    },
  },
  {
    name: 'W5-S5-02: toasts show leading category icons (i, ✓, ▲, ✦), keep them on repeat ×N, and pass WCAG contrast',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.waitForStable();

      const cases = [
        ['info', 'i', 'Morning breeze across the lake.'],
        ['good', '✓', 'Bed mulched neatly.'],
        ['warn', '▲', 'Hard freeze forecast tonight.'],
        ['quest', '✦', 'Order complete: Welcome Center.'],
      ];
      for (const [kind, wantIc, msg] of cases) {
        await t.page.evaluate(() => { document.getElementById('toasts').innerHTML = ''; });
        await t.game('act', 'toast', msg, kind);
        const info = await t.page.evaluate(() => {
          const el = document.querySelector('#toasts .toast');
          const ic = el?.querySelector('.toast-ic');
          const txt = el?.querySelector('.toast-msg');
          const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(',').map(parseFloat); return { r: v[0], g: v[1], b: v[2] }; };
          const lum = ({ r, g, b }) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
          const ratio = (c1, c2) => { const L1 = lum(c1), L2 = lum(c2); return +((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)).toFixed(2); };
          const icCs = ic ? getComputedStyle(ic) : null;
          return {
            cls: el?.className || '',
            icText: ic?.textContent.trim() || '',
            icHidden: ic?.getAttribute('aria-hidden') || '',
            msgText: txt?.textContent.trim() || '',
            icContrast: icCs ? ratio(parse(icCs.color), parse(icCs.backgroundColor)) : 0,
          };
        });
        t.expect(info.cls.includes(kind), `toast carries kind class "${kind}"`);
        t.equal(info.icText, wantIc, `${kind} toast shows leading glyph "${wantIc}"`);
        t.equal(info.icHidden, 'true', `${kind} toast icon is aria-hidden="true"`);
        t.equal(info.msgText, msg, `${kind} toast message renders cleanly`);
        t.expect(info.icContrast >= 4.5, `${kind} toast icon contrast ${info.icContrast}:1 >= 4.5:1`);
        const cr = await contrastReport(t.page);
        t.equal(cr.fails.length, 0, `${kind} toast passes WCAG contrast`);
      }

      // Repeating an identical toast preserves the leading icon and appends ×2.
      await t.page.evaluate(() => { document.getElementById('toasts').innerHTML = ''; });
      await t.game('act', 'toast', 'Frost warning', 'warn');
      await t.game('act', 'toast', 'Frost warning', 'warn');
      await t.game('act', 'toast', 'Order done!', 'quest');
      await t.game('act', 'toast', 'All mulched.', 'good');
      const stacked = await t.page.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((el) => ({
        kind: el.dataset.kind,
        ic: el.querySelector('.toast-ic')?.textContent.trim(),
        msg: el.querySelector('.toast-msg')?.textContent.trim(),
      })));
      t.equal(stacked[0], { kind: 'warn', ic: '▲', msg: 'Frost warning  ×2' }, 'repeated warn toast preserves ▲ icon and increments ×2');
      t.equal(stacked[1].ic, '✦', 'quest toast shows ✦');
      t.equal(stacked[2].ic, '✓', 'good toast shows ✓');
      await t.shot('w1-b08-toasts');
    },
  },
  {
    name: 'W5-S5-02: hotbar and Pack bulb slots render canonical dual-coded 6-cultivar badges',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('wi', 12), at: 'gate', time: 700, weather: 'clear' });
      await t.waitForStable();

      // Put all 6 bulb crates into inventory and place one in the hotbar.
      await t.game('act', 'fill', CULTIVARS.map((c) => ['bulb:' + c.key, 10]));
      await t.game('act', 'selectItem', 'bulb:orange');
      await t.waitFrames(2);

      // Hotbar slot carries .slot-tulip with O + star + #f2842e and dark-pine #1f3326 / #f2efe4 border.
      const hotBadge = await t.page.evaluate(() => {
        const slot = document.querySelector('#hotbar .slot.sel');
        const b = slot?.querySelector('.slot-tulip');
        const cs = b ? getComputedStyle(b) : null;
        return b ? {
          cultivar: b.dataset.cultivar,
          code: b.dataset.code,
          shape: b.dataset.shape,
          text: b.textContent.trim(),
          fill: b.querySelector('svg [fill]')?.getAttribute('fill')?.toLowerCase() || '',
          bg: cs.backgroundColor,
          borderCol: cs.borderTopColor,
          aria: slot.getAttribute('aria-label') || '',
        } : null;
      });
      t.equal(hotBadge?.cultivar, 'orange', 'hotbar orange bulb slot has cultivar orange');
      t.equal(hotBadge?.code, 'O', 'hotbar orange bulb slot badge code is O');
      t.equal(hotBadge?.shape, 'star', 'hotbar orange bulb slot badge shape is star');
      t.equal(hotBadge?.text, 'O', 'hotbar orange bulb slot visible letter is O');
      t.equal(hotBadge?.fill, '#f2842e', 'hotbar orange bulb slot SVG fill is #f2842e');
      t.equal(hotBadge?.bg, 'rgb(31, 51, 38)', 'hotbar badge backing is #1f3326');
      t.equal(hotBadge?.borderCol, 'rgb(242, 239, 228)', 'hotbar badge border is #f2efe4');
      t.expect(hotBadge?.aria.includes('(O)'), `hotbar aria-label includes (O): "${hotBadge?.aria}"`);
      t.equal((await contrastReport(t.page)).fails.length, 0, 'hotbar with cultivar badge passes WCAG contrast');

      // Pack grid renders all 6 canonical cultivar badges on their slots.
      await t.game('scene', 'inventory');
      const packBadges = await t.page.evaluate(() => [...document.querySelectorAll('#screen .grid .slot .slot-tulip')].map((b) => ({
        cultivar: b.dataset.cultivar,
        code: b.dataset.code,
        shape: b.dataset.shape,
        text: b.textContent.trim(),
        fill: b.querySelector('svg [fill]')?.getAttribute('fill')?.toLowerCase() || '',
      })));
      t.equal(packBadges.length, 6, `Pack grid displays all 6 cultivar slot badges (got ${packBadges.length})`);
      for (const exp of CULTIVARS) {
        const found = packBadges.find((b) => b.cultivar === exp.key);
        t.equal(found, { cultivar: exp.key, code: exp.code, shape: exp.shape, text: exp.code, fill: exp.hex }, `Pack slot badge matches canonical ${exp.key} (${exp.code} ${exp.shape})`);
      }
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Pack grid with cultivar badges passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w1-b08-bulb-slots');
    },
  },
];
