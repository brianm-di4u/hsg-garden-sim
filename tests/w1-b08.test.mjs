// Wave 1 Batch W1-B08 regression tests:
// - W5-S5-02: non-color-only cues (low-energy diagonal stripes + '! Low' badge, toast category icons, hotbar/Pack cultivar badges)
// - W5-S5-01: Tab remap/migration, centralized ARIA dialogs/inert/focus-trap/focus-restore/patchModalBody, tablist/radiogroup/2D Pack grid/aria-pressed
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
  {
    name: 'W5-S5-01: inv remaps to KeyI/KeyB, migrates legacy Tab on loadSettings, rejects Tab/modifier rebinds, and avoids 0-key orphans',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.waitForStable();

      // 1) Fresh DEFAULT_KEYS.inv is ['KeyI', 'KeyB'] (never Tab).
      let s = await t.state();
      t.equal(s.settings.keys.inv, ['KeyI', 'KeyB'], 'default Pack keys are KeyI and KeyB');

      // 2) Pressing Tab during gameplay never opens Pack and allows keyboard focus to reach HUD/hotbar.
      await t.page.keyboard.press('Tab');
      s = await t.state();
      t.equal(s.modal, null, 'Tab in gameplay does not open Pack');
      const hudFocus = await t.page.evaluate(() => {
        const a = document.activeElement;
        return !!(a && (a.closest('#hud') || a.closest('#hotbar')));
      });
      t.equal(hudFocus, true, 'Tab in gameplay moves focus into HUD/hotbar');

      // 3) Pressing KeyB opens Pack; pressing Tab inside Pack keeps Pack open and cycles focus inside #screen.
      await t.page.keyboard.press('KeyB');
      s = await t.state();
      t.equal(s.modal, 'inventory', 'KeyB opens Pack');
      await t.page.keyboard.press('Tab');
      s = await t.state();
      t.equal(s.modal, 'inventory', 'Tab inside Pack does NOT close Pack');
      const inScreen = await t.page.evaluate(() => !!document.activeElement?.closest('#screen'));
      t.equal(inScreen, true, 'Tab inside Pack keeps focus inside #screen');
      await t.page.keyboard.press('KeyB');
      t.equal((await t.state()).modal, null, 'KeyB toggles Pack closed');

      // 4) Legacy saved settings with inv: ['KeyI', 'Tab'] migrate to ['KeyI', 'KeyB'] on loadSettings().
      await t.page.evaluate(() => {
        localStorage.setItem('garvan-settings', JSON.stringify({ keys: { inv: ['KeyI', 'Tab'], use: ['Space', 'KeyJ'] } }));
      });
      await t.reload();
      s = await t.state();
      t.equal(s.settings.keys.inv, ['KeyI', 'KeyB'], 'legacy inv:[KeyI,Tab] migrates to [KeyI,KeyB]');
      const anyTab = Object.values(s.settings.keys).flat().includes('Tab');
      t.equal(anyTab, false, 'no action retains Tab after migration');

      // 5) Rebinding rejects Tab and bare modifiers, and swaps displaced sole keys so no action has 0 keys.
      await t.game('scene', 'settings');
      await click(t, 'rebind', 'inv');
      await t.page.keyboard.press('Tab');
      t.expect(!(await t.state()).settings.keys.inv.includes('Tab'), 'rebind rejects Tab');
      await t.page.keyboard.press('ShiftLeft');
      t.expect(!(await t.state()).settings.keys.inv.includes('ShiftLeft'), 'rebind rejects bare modifier ShiftLeft');
      // Stealing sole key KeyF from 'eat' swaps KeyI into 'eat' so 'eat' never drops to 0 keys.
      await t.page.keyboard.press('KeyF');
      s = await t.state();
      t.equal(s.settings.keys.inv[0], 'KeyF', 'rebind assigns KeyF to inv');
      t.expect(s.settings.keys.eat.length >= 1, `stealing sole key swaps displaced key so eat keeps >=1 key (${JSON.stringify(s.settings.keys.eat)})`);
      await click(t, 'resetkeys');
      t.equal((await t.state()).settings.keys.inv, ['KeyI', 'KeyB'], 'Reset keys restores [KeyI, KeyB]');
    },
  },
  {
    name: 'W5-S5-01: all non-title modals enforce ARIA dialog + inert background, trap Tab (incl. Title), restore focus, and preserve patchModalBody',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Title screen: Tab and Shift+Tab wrap cleanly inside #screen without leaking to document.body.
      await t.page.evaluate(() => { localStorage.removeItem('garvan-save'); });
      await t.reload();
      const titleChecks = [];
      for (let i = 0; i < 8; i++) {
        await t.page.keyboard.press('Tab');
        titleChecks.push(await t.page.evaluate(() => ({
          inScreen: !!document.activeElement?.closest('#screen'),
          act: document.activeElement?.dataset?.act || '',
          arg: document.activeElement?.dataset?.arg || '',
        })));
      }
      t.expect(titleChecks.every((c) => c.inScreen), 'Title Tab trap never leaks focus outside #screen');
      t.expect(titleChecks.some((c) => c.act === 'newgame') && titleChecks.some((c) => c.arg === 'about'), 'Title Tab visits first and last enabled buttons');
      await t.page.keyboard.press('Shift+Tab');
      t.equal(await t.page.evaluate(() => !!document.activeElement?.closest('#screen')), true, 'Title Shift+Tab keeps focus inside #screen');

      // Title -> open Settings -> Escape restores focus to Settings button on Title.
      await t.page.focus('[data-act="open"][data-arg="settings"]');
      await click(t, 'open', 'settings');
      t.equal((await t.state()).modal, 'settings', 'Settings opened from Title');
      await t.page.keyboard.press('Escape');
      const restoredTitle = await t.page.evaluate(() => ({
        act: document.activeElement?.dataset?.act || '',
        arg: document.activeElement?.dataset?.arg || '',
      }));
      t.equal(restoredTitle, { act: 'open', arg: 'settings' }, 'closing Settings from Title restores focus to Settings button');

      // 2) Every non-title modal has role="dialog", aria-modal="true", aria-labelledby -> visible heading, and inert background.
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.waitForStable();
      const bgIds = ['view', 'hud', 'hotbar', 'touch', 'prompt'];
      const checkDialog = async (label) => {
        const res = await t.page.evaluate((ids) => {
          const dlg = document.querySelector('#screen [role="dialog"]');
          const lblId = dlg?.getAttribute('aria-labelledby') || '';
          const lblEl = lblId ? document.getElementById(lblId) : null;
          const bg = ids.map((id) => {
            const el = document.getElementById(id);
            return { id, inert: !!el?.inert, ariaHidden: el?.getAttribute('aria-hidden') };
          });
          return {
            hasDlg: !!dlg,
            modal: dlg?.getAttribute('aria-modal'),
            lblId,
            lblText: lblEl?.textContent.trim() || '',
            allInert: bg.every((b) => b.inert && b.ariaHidden === 'true'),
          };
        }, bgIds);
        t.equal(res.hasDlg, true, `${label}: has role="dialog"`);
        t.equal(res.modal, 'true', `${label}: has aria-modal="true"`);
        t.expect(!!res.lblId && res.lblText.length > 0, `${label}: aria-labelledby ("${res.lblId}") resolves to "${res.lblText}"`);
        t.equal(res.allInert, true, `${label}: #view/#hud/#hotbar/#touch/#prompt are inert and aria-hidden`);
      };

      for (const sc of ['inventory', 'journal', 'board', 'supplies', 'storage', 'shop', 'settings', 'help', 'about', 'pause', 'bed', 'sign', 'card', 'summary']) {
        await t.game('scene', sc);
        await checkDialog(sc);
        await t.game('act', 'closeAll');
      }
      await t.game('act', 'talk', 'ruth');
      await checkDialog('dialog');
      await t.game('act', 'closeAll');

      // Confirm modals (confirmQuit & confirmNewGame) also inherit centralized ARIA dialog shell.
      await t.page.evaluate(() => { window.__gwApp.saveLocked = true; });
      await t.game('scene', 'pause');
      await click(t, 'title');
      await checkDialog('confirmQuit');
      await t.game('act', 'closeAll');
      await t.page.evaluate(() => { window.__gwApp.saveLocked = false; });

      // After closing all modals to gameplay, background elements are no longer inert or aria-hidden.
      const bgRestored = await t.page.evaluate((ids) => ids.every((id) => {
        const el = document.getElementById(id);
        return el && !el.inert && !el.hasAttribute('aria-hidden');
      }), bgIds);
      t.equal(bgRestored, true, 'closing modal clears inert and aria-hidden on all background elements');

      // 3) Opening Pack from HUD button traps Tab/Shift+Tab inside #screen and restores focus to that HUD button on Esc.
      await t.page.focus('#hud button[data-arg="inventory"]');
      await t.page.keyboard.press('Enter');
      t.equal((await t.state()).modal, 'inventory', 'Enter on focused Pack HUD button opens Pack');
      for (let i = 0; i < 6; i++) {
        await t.page.keyboard.press('Tab');
        t.equal(await t.page.evaluate(() => !!document.activeElement?.closest('#screen')), true, `Pack Tab step ${i + 1} stays trapped in #screen`);
      }
      await t.page.keyboard.press('Shift+Tab');
      t.equal(await t.page.evaluate(() => !!document.activeElement?.closest('#screen')), true, 'Pack Shift+Tab stays trapped in #screen');
      await t.page.keyboard.press('Escape');
      t.equal((await t.state()).modal, null, 'Escape closes Pack');
      const restoredHud = await t.page.evaluate(() => ({
        id: document.activeElement?.closest('#hud')?.id || '',
        arg: document.activeElement?.dataset?.arg || '',
      }));
      t.equal(restoredHud, { id: 'hud', arg: 'inventory' }, 'closing Pack restores focus to the HUD Pack opener button');

      // 4) patchModalBody() keeps the outer .panel mounted, preserves scrollTop, and keeps focus on active [data-act][data-arg].
      await t.game('scene', 'settings');
      await t.waitForStable();
      const beforePatch = await t.page.evaluate(() => {
        const panel = document.querySelector('#screen .panel');
        panel.__keepMarker = 'same-panel-node';
        panel.scrollTop = Math.min(120, Math.max(0, panel.scrollHeight - panel.clientHeight));
        const btn = panel.querySelector('[data-act="vol"][data-arg="1"]');
        btn.focus();
        return { scrollTop: panel.scrollTop };
      });
      await click(t, 'vol', '1');
      const afterPatch = await t.page.evaluate(() => {
        const panel = document.querySelector('#screen .panel');
        const a = document.activeElement;
        return {
          sameNode: panel.__keepMarker === 'same-panel-node',
          scrollTop: panel.scrollTop,
          act: a?.dataset?.act || '',
          arg: a?.dataset?.arg || '',
        };
      });
      t.equal(afterPatch.sameNode, true, 'patchModalBody keeps outer .panel mounted in place');
      t.equal(afterPatch.scrollTop, beforePatch.scrollTop, `patchModalBody preserves scrollTop (${beforePatch.scrollTop} -> ${afterPatch.scrollTop})`);
      t.equal({ act: afterPatch.act, arg: afterPatch.arg }, { act: 'vol', arg: '1' }, 'patchModalBody preserves focus on active [data-act][data-arg] control');
      await click(t, 'vol', '0.5');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S5-01: Journal/Help tablists, split Sound/Volume radiogroups, Pack 2D arrow-key grid + scrollIntoView, and aria-pressed slots',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.waitForStable();

      // 1) Hotbar emits aria-pressed="true" on selected slot and "false" on all others.
      const hotPressed = await t.page.evaluate(() => [...document.querySelectorAll('#hotbar .slot')].map((el) => el.getAttribute('aria-pressed')));
      t.equal(hotPressed.length, 8, 'hotbar has 8 slots');
      t.equal(hotPressed[0], 'true', 'selected hotbar slot 0 has aria-pressed="true"');
      t.expect(hotPressed.slice(1).every((v) => v === 'false'), 'unselected hotbar slots have aria-pressed="false"');
      await t.game('act', 'select', 2);
      const hotPressed2 = await t.page.evaluate(() => [...document.querySelectorAll('#hotbar .slot')].map((el) => el.getAttribute('aria-pressed')));
      t.equal(hotPressed2[2], 'true', 'slot 2 updates aria-pressed="true"');
      t.equal(hotPressed2[0], 'false', 'slot 0 updates aria-pressed="false"');
      await t.game('act', 'select', 0);

      // 2) Journal implements WAI-ARIA tablist/tab/aria-selected + ArrowRight/ArrowLeft/Home/End.
      await t.game('scene', 'journal');
      const jInit = await t.page.evaluate(() => {
        const list = document.querySelector('#screen [role="tablist"]');
        const tabs = [...(list?.querySelectorAll('[role="tab"]') || [])];
        const panel = document.querySelector('#screen [role="tabpanel"]');
        return {
          hasList: !!list,
          count: tabs.length,
          selected: tabs.filter((x) => x.getAttribute('aria-selected') === 'true').map((x) => x.dataset.arg),
          panelLabelledBy: panel?.getAttribute('aria-labelledby') || '',
        };
      });
      t.equal(jInit.hasList, true, 'Journal renders role="tablist"');
      t.equal(jInit.count, 7, 'Journal has 7 role="tab" controls (including Brochure Map)');
      t.equal(jInit.selected, ['orders'], 'Journal orders tab is aria-selected="true"');
      t.equal(jInit.panelLabelledBy, 'jtab-orders', 'Journal tabpanel aria-labelledby matches active tab');

      await t.page.focus('#jtab-orders');
      await t.page.keyboard.press('ArrowRight');
      t.equal(await t.page.evaluate(() => ({
        id: document.activeElement?.id,
        sel: document.activeElement?.getAttribute('aria-selected'),
      })), { id: 'jtab-year', sel: 'true' }, 'Journal ArrowRight activates and focuses Year tab');
      await t.page.keyboard.press('End');
      t.equal(await t.page.evaluate(() => document.activeElement?.id), 'jtab-notes', 'Journal End moves to Notes tab');
      await t.page.keyboard.press('ArrowLeft');
      t.equal(await t.page.evaluate(() => document.activeElement?.id), 'jtab-staff', 'Journal ArrowLeft moves to Staff tab');
      await t.page.keyboard.press('Home');
      t.equal(await t.page.evaluate(() => document.activeElement?.id), 'jtab-orders', 'Journal Home returns to Orders tab');
      await t.game('act', 'closeAll');

      // 3) Help implements 3-tab WAI-ARIA tablist with all 3 tabpanels mounted (hidden on inactive) + ArrowLeft/Right.
      await t.game('scene', 'help');
      const hInit = await t.page.evaluate(() => {
        const tabs = [...document.querySelectorAll('#screen [role="tablist"] [role="tab"]')];
        const panels = [...document.querySelectorAll('#screen [role="tabpanel"]')];
        return {
          tabCount: tabs.length,
          panelCount: panels.length,
          hiddenStates: panels.map((p) => p.hidden),
          fullText: document.getElementById('screen').textContent,
        };
      });
      t.equal(hInit.tabCount, 3, 'Help has 3 role="tab" controls');
      t.equal(hInit.panelCount, 3, 'Help keeps all 3 role="tabpanel" sections mounted in DOM');
      t.equal(hInit.hiddenStates, [false, true, true], 'Help shows Controls panel and hides inactive 2 panels');
      t.expect(/Controls/.test(hInit.fullText) && /work orders/i.test(hInit.fullText) && /game content/i.test(hInit.fullText), 'Help mounted DOM retains all required text');
      await t.page.focus('#htab-controls');
      await t.page.keyboard.press('ArrowRight');
      const hAfter = await t.page.evaluate(() => ({
        activeId: document.activeElement?.id,
        sel: document.activeElement?.getAttribute('aria-selected'),
        hiddenStates: [...document.querySelectorAll('#screen [role="tabpanel"]')].map((p) => p.hidden),
      }));
      t.equal(hAfter, { activeId: 'htab-shift', sel: 'true', hiddenStates: [true, false, true] }, 'Help ArrowRight activates Daily Shift tabpanel');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Help tabs pass WCAG contrast');
      await t.checkLayout();
      await t.shot('w1-b08-help-tabs');
      await t.game('act', 'closeAll');

      // 4) Settings splits Sound (On/Muted) and Volume (Quiet/Normal/Loud) into labeled role="radiogroup" rows.
      await t.game('scene', 'settings');
      const rgInfo = await t.page.evaluate(() => {
        const groups = [...document.querySelectorAll('#screen [role="radiogroup"]')].map((g) => ({
          label: document.getElementById(g.getAttribute('aria-labelledby') || '')?.textContent.trim() || '',
          radios: [...g.querySelectorAll('[role="radio"]')].map((r) => ({
            act: r.dataset.act,
            arg: r.dataset.arg,
            checked: r.getAttribute('aria-checked'),
            text: r.textContent.trim(),
          })),
        }));
        return groups;
      });
      const soundRg = rgInfo.find((g) => g.label === 'Sound');
      const volRg = rgInfo.find((g) => g.label === 'Volume');
      t.expect(!!soundRg && soundRg.radios.length === 2, `Settings has dedicated Sound radiogroup (2 radios)`);
      t.expect(!!volRg && volRg.radios.length === 3, `Settings has dedicated Volume radiogroup (3 radios)`);
      t.equal(volRg.radios.map((r) => r.arg), ['0.25', '0.5', '1'], 'Volume radiogroup keeps data-act="vol" values 0.25/0.5/1');
      await t.page.focus('[data-act="vol"][data-arg="0.5"]');
      await t.page.keyboard.press('ArrowRight');
      t.equal((await t.state()).settings.volume, 1, 'Volume radiogroup ArrowRight selects Loud (1)');
      t.equal(await t.page.evaluate(() => ({
        arg: document.activeElement?.dataset?.arg,
        checked: document.activeElement?.getAttribute('aria-checked'),
      })), { arg: '1', checked: 'true' }, 'Volume radiogroup keeps focus on newly checked radio');
      await t.page.keyboard.press('ArrowLeft');
      t.equal((await t.state()).settings.volume, 0.5, 'Volume radiogroup ArrowLeft returns to Normal (0.5)');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Settings radiogroups pass WCAG contrast');
      await t.checkLayout();
      await t.shot('w1-b08-settings-radiogroups');
      await t.game('act', 'closeAll');

      // 5) Pack 2D arrow-key grid + scrollIntoView({ block: 'nearest' }) + aria-pressed on all 24 slots.
      await t.game('scene', 'inventory');
      const packInit = await t.page.evaluate(() => {
        const grid = document.querySelector('#screen .grid');
        const cols = getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length;
        const slots = [...grid.querySelectorAll('.slot')];
        window.__scrollCalls = [];
        const orig = Element.prototype.scrollIntoView;
        window.__origScrollIntoView = orig;
        Element.prototype.scrollIntoView = function (opts) {
          window.__scrollCalls.push({ arg: this.dataset?.arg, opts });
          return orig.call(this, opts);
        };
        slots[0].focus();
        return {
          cols,
          count: slots.length,
          pressed0: slots[0].getAttribute('aria-pressed'),
          pressed1: slots[1].getAttribute('aria-pressed'),
        };
      });
      t.equal(packInit.count, 24, 'Pack has 24 slots');
      t.equal(packInit.pressed0, 'true', 'active Pack slot 0 emits aria-pressed="true"');
      t.equal(packInit.pressed1, 'false', 'inactive Pack slot 1 emits aria-pressed="false"');

      await t.page.keyboard.press('ArrowRight');
      t.equal(await t.page.evaluate(() => document.activeElement?.dataset?.arg), '1', 'Pack ArrowRight moves 0 -> 1');
      await t.page.keyboard.press('ArrowDown');
      t.equal(await t.page.evaluate(() => document.activeElement?.dataset?.arg), String(1 + packInit.cols), `Pack ArrowDown moves 1 -> ${1 + packInit.cols} (${packInit.cols} cols)`);
      await t.page.keyboard.press('ArrowUp');
      t.equal(await t.page.evaluate(() => document.activeElement?.dataset?.arg), '1', 'Pack ArrowUp moves back to 1');
      await t.page.keyboard.press('End');
      t.equal(await t.page.evaluate(() => document.activeElement?.dataset?.arg), '23', 'Pack End moves to slot 23');
      await t.page.keyboard.press('Home');
      t.equal(await t.page.evaluate(() => document.activeElement?.dataset?.arg), '0', 'Pack Home moves to slot 0');

      const scrollCalls = await t.page.evaluate(() => {
        if (window.__origScrollIntoView) Element.prototype.scrollIntoView = window.__origScrollIntoView;
        return window.__scrollCalls;
      });
      t.expect(scrollCalls.length >= 5 && scrollCalls.every((c) => c.opts && c.opts.block === 'nearest'), `Pack arrow navigation calls scrollIntoView({ block: 'nearest' }) (${scrollCalls.length} calls)`);
      await t.game('act', 'closeAll');
    },
  },
];
