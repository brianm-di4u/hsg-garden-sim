// Wave 1 Batch W1-B09 regression tests: W2-P-N02 (WF-2 responsive camera/perspective contract,
// 844x390 & 667x375 landscape phone in-game HUD/toast/prompt/player/hotbar clearance,
// 320x568 small-portrait non-overlapping toast/prompt lanes, and desktop 150% text scale .h-quest vw cap).
import { garden, click, contrastReport } from './helpers.mjs';

export const tests = [
  {
    name: 'W2-P-N02: landscape phones (844x390 & 667x375) sync compact camera zoom, 1-line #h-quest, and clear player/toast/prompt/bottom-arc lanes',
    viewports: ['mobile'],
    async run(t) {
      await t.page.setViewportSize({ width: 844, height: 390 });
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      // Seed a nearby litter tile in front of the player so #prompt is active simultaneously with stacked #toasts.
      await t.page.evaluate(() => {
        const s = window.__game.getState();
        const tx = s.target.x, ty = s.target.y;
        window.__game.setState({ litter: { [`${tx},${ty}`]: 'litter' } });
      });
      await t.game('act', 'selectItem', 'grabber');
      await t.game('act', 'toast', 'Morning briefing ready.', 'info');
      await t.game('act', 'toast', 'Welcome Center tulips checked.', 'good');
      await t.game('act', 'toast', 'Extra toast capped on compact lane.', 'quest');
      await t.waitFrames(3);

      const ls = await t.page.evaluate(() => {
        const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
        const R = window.__gwScene.R;
        const p = window.__game.getState().player;
        const pFeet = window.__gwScene.tileToScreen(p.x, p.y);
        const pHead = window.__gwScene.tileToScreen(p.x, p.y - 1.5);
        const hud = rect(document.getElementById('hud'));
        const quest = document.getElementById('h-quest');
        const visibleQs = [...quest.querySelectorAll('.q-list .q')].filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0);
        const promptEl = document.getElementById('prompt');
        const toastsEl = document.getElementById('toasts');
        const visibleToasts = [...toastsEl.querySelectorAll('.toast')].filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0);
        return {
          mobile: R.mobile,
          ts: R.ts,
          offsetY: R.offsetY,
          vTiles: +(R.cssH / R.ts).toFixed(2),
          pHeadY: pHead.y,
          pFeetY: pFeet.y,
          hud,
          questRect: rect(quest),
          visibleQCount: visibleQs.length,
          promptHidden: promptEl.hidden,
          prompt: rect(promptEl),
          toasts: rect(toastsEl),
          visibleToastCount: visibleToasts.length,
          pad: rect(document.getElementById('pad')),
          hb: rect(document.getElementById('hotbar')),
          abtns: rect(document.querySelector('#touch .abtns')),
          scrollW: document.documentElement.scrollWidth,
        };
      });

      t.equal(ls.mobile, true, '844x390 landscape sets scene.R.mobile = true (cssH < 520)');
      t.expect(ls.ts >= 38 && ls.ts <= 42, `844x390 landscape ts=${ls.ts} in 38..42`);
      t.expect(ls.vTiles >= 9.3, `844x390 shows ${ls.vTiles} vertical tiles (>= 9.3)`);
      t.expect(ls.offsetY < 0, `844x390 applies touch-safe negative offsetY (${ls.offsetY})`);
      t.expect(ls.hud.height <= 48, `844x390 top #hud height ${ls.hud.height.toFixed(1)}px <= 48px`);
      t.equal(ls.visibleQCount, 1, `844x390 #h-quest collapses to 1 active order line (got ${ls.visibleQCount})`);
      t.equal(ls.promptHidden, false, '844x390 #prompt is visible for clearance verification');
      t.equal(ls.visibleToastCount, 2, `844x390 caps visible stacked toasts at 2 (got ${ls.visibleToastCount})`);
      t.expect(ls.toasts.top >= ls.hud.bottom + 1, `844x390 #toasts (${ls.toasts.top.toFixed(1)}) sits below #hud (${ls.hud.bottom.toFixed(1)})`);
      t.expect(ls.toasts.bottom <= ls.pHeadY - 4, `844x390 #toasts (${ls.toasts.bottom.toFixed(1)}) clears player head (${ls.pHeadY.toFixed(1)})`);
      t.expect(ls.prompt.top >= ls.pFeetY + 4, `844x390 #prompt (${ls.prompt.top.toFixed(1)}) clears player feet (${ls.pFeetY.toFixed(1)})`);
      t.expect(ls.prompt.bottom <= ls.hb.top + 1, `844x390 #prompt (${ls.prompt.bottom.toFixed(1)}) clears .hotbar (${ls.hb.top.toFixed(1)})`);
      t.expect(ls.pad.width <= 108 && ls.pad.height <= 108, `844x390 .pad (${ls.pad.width}x${ls.pad.height}) <= 108px`);
      t.expect(ls.pad.right <= ls.hb.left - 8 && ls.hb.right <= ls.abtns.left - 8, '844x390 bottom arc clears horizontally');
      t.expect(ls.scrollW <= 844, `844x390 has 0px horizontal overflow (${ls.scrollW})`);

      const crLs = await contrastReport(t.page);
      t.equal(crLs.fails.length, 0, `844x390 landscape passes WCAG contrast (${crLs.fails.map((f) => f.text).join(', ')})`);
      await t.shot('w1-b09-landscape-lanes');

      // Tap #h-quest on 844x390 to verify expansion reveals remaining work orders, then collapse back.
      await t.page.click('#h-quest');
      const expCount = await t.page.evaluate(() => [...document.querySelectorAll('#h-quest .q-list .q')].filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0).length);
      t.expect(expCount >= 3, `844x390 #h-quest tap-to-expand reveals all orders (${expCount})`);
      await t.page.click('#h-quest');

      // Narrow landscape phone (667x375): .hotbar must clear both .pad on left and .abtns on right.
      await t.page.setViewportSize({ width: 667, height: 375 });
      await t.waitFrames(3);
      const narrow = await t.page.evaluate(() => {
        const rect = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
        return {
          mobile: window.__gwScene.R.mobile,
          ts: window.__gwScene.R.ts,
          pad: rect(document.getElementById('pad')),
          hb: rect(document.getElementById('hotbar')),
          abtns: rect(document.querySelector('#touch .abtns')),
          scrollW: document.documentElement.scrollWidth,
        };
      });
      t.equal(narrow.mobile, true, '667x375 landscape keeps scene.R.mobile = true');
      t.expect(narrow.pad.right <= narrow.hb.left - 4, `667x375 #pad (${narrow.pad.right.toFixed(1)}) clears .hotbar (${narrow.hb.left.toFixed(1)})`);
      t.expect(narrow.hb.right <= narrow.abtns.left - 4, `667x375 .hotbar (${narrow.hb.right.toFixed(1)}) clears #touch .abtns (${narrow.abtns.left.toFixed(1)})`);
      t.expect(narrow.scrollW <= 667, `667x375 has 0px horizontal overflow (${narrow.scrollW})`);
      await t.shot('w1-b09-narrow-landscape');
    },
  },
  {
    name: 'W2-P-N02: 320x568 small portrait phone keeps toast and prompt lanes clear of the player, HUD, and touch pad',
    viewports: ['mobile'],
    async run(t) {
      await t.page.setViewportSize({ width: 320, height: 568 });
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.page.evaluate(() => {
        const s = window.__game.getState();
        const tx = s.target.x, ty = s.target.y;
        window.__game.setState({ litter: { [`${tx},${ty}`]: 'litter' } });
      });
      await t.game('act', 'selectItem', 'grabber');
      await t.game('act', 'toast', 'Welcome back to Garvan.', 'info');
      await t.game('act', 'toast', 'Paths swept clean.', 'good');
      await t.game('act', 'toast', 'Third toast hidden on 320px.', 'quest');
      await t.waitFrames(3);

      const sm = await t.page.evaluate(() => {
        const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
        const R = window.__gwScene.R;
        const p = window.__game.getState().player;
        const pFeet = window.__gwScene.tileToScreen(p.x, p.y);
        const pHead = window.__gwScene.tileToScreen(p.x, p.y - 1.5);
        const toastsEl = document.getElementById('toasts');
        const visibleToasts = [...toastsEl.querySelectorAll('.toast')].filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0);
        const promptEl = document.getElementById('prompt');
        return {
          mobile: R.mobile,
          ts: R.ts,
          vTiles: +(R.cssH / R.ts).toFixed(2),
          pHeadY: pHead.y,
          pFeetY: pFeet.y,
          hud: rect(document.getElementById('hud')),
          toasts: rect(toastsEl),
          visibleToastCount: visibleToasts.length,
          promptHidden: promptEl.hidden,
          prompt: rect(promptEl),
          pad: rect(document.getElementById('pad')),
          hb: rect(document.getElementById('hotbar')),
          scrollW: document.documentElement.scrollWidth,
        };
      });

      t.equal(sm.mobile, true, '320x568 sets scene.R.mobile = true');
      t.expect(sm.vTiles >= 9.3, `320x568 shows ${sm.vTiles} vertical tiles (>= 9.3)`);
      t.equal(sm.visibleToastCount, 2, `320x568 caps visible stacked toasts at 2 (got ${sm.visibleToastCount})`);
      t.expect(sm.toasts.top >= sm.hud.bottom + 1, `320x568 #toasts (${sm.toasts.top.toFixed(1)}) sits below #hud (${sm.hud.bottom.toFixed(1)})`);
      t.expect(sm.toasts.bottom <= sm.pHeadY - 4, `320x568 #toasts (${sm.toasts.bottom.toFixed(1)}) clears player head (${sm.pHeadY.toFixed(1)})`);
      t.equal(sm.promptHidden, false, '320x568 #prompt is visible');
      t.expect(sm.prompt.top >= sm.pFeetY + 4, `320x568 #prompt (${sm.prompt.top.toFixed(1)}) clears player feet (${sm.pFeetY.toFixed(1)})`);
      t.expect(sm.prompt.bottom <= sm.pad.top + 1, `320x568 #prompt (${sm.prompt.bottom.toFixed(1)}) sits above #pad (${sm.pad.top.toFixed(1)})`);
      t.expect(sm.scrollW <= 320, `320x568 has 0px horizontal overflow (${sm.scrollW})`);

      const crSm = await contrastReport(t.page);
      t.equal(crSm.fails.length, 0, `320x568 passes WCAG contrast (${crSm.fails.map((f) => f.text).join(', ')})`);
      await t.shot('w1-b09-small-phone-lanes');

      // Switching to 150% text size immediately syncs --hud-h so #toasts stays below #hud without waiting for resize.
      await t.game('scene', 'settings');
      await click(t, 'text', '1.5');
      await t.game('act', 'closeAll');
      await t.waitFrames(2);
      const synced = await t.page.evaluate(() => {
        const hud = document.getElementById('hud').getBoundingClientRect();
        const hudHVar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hud-h')) || 0;
        const toasts = document.getElementById('toasts').getBoundingClientRect();
        return { hudBottom: hud.bottom, hudHVar, toastsTop: toasts.top };
      });
      t.expect(Math.abs(synced.hudHVar - synced.hudBottom) <= 2, `--hud-h (${synced.hudHVar}px) syncs with #hud height (${synced.hudBottom.toFixed(1)}px) after text-scale change`);
      t.expect(synced.toastsTop >= synced.hudBottom + 1, `150% text 320x568 #toasts (${synced.toastsTop.toFixed(1)}) clears #hud (${synced.hudBottom.toFixed(1)})`);
      await t.game('scene', 'settings');
      await click(t, 'text', '1');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W2-P-N02: desktop 150% text scale caps #h-quest width at min(22rem, 34vw) with clean single-row HUD clearance and desktop camera zoom',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.game('scene', 'settings');
      await click(t, 'text', '1.5');
      await t.game('act', 'closeAll');
      await t.waitFrames(3);

      const dk = await t.page.evaluate(() => {
        const rect = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
        const R = window.__gwScene.R;
        const hudL = rect(document.querySelector('#hud .hud-l'));
        const quest = rect(document.getElementById('h-quest'));
        const stats = rect(document.querySelector('#hud .h-stats'));
        const btns = rect(document.querySelector('#hud .h-btns'));
        return {
          hasTextL: document.documentElement.classList.contains('text-l'),
          mobile: R.mobile,
          ts: R.ts,
          vw: innerWidth,
          hudL,
          quest,
          stats,
          btns,
          scrollW: document.documentElement.scrollWidth,
        };
      });

      t.equal(dk.hasTextL, true, '150% text sets .text-l on documentElement');
      t.equal(dk.mobile, false, 'desktop 1280x800 keeps scene.R.mobile = false');
      t.expect(dk.ts >= 54 && dk.ts <= 60, `desktop camera zoom ts=${dk.ts} in 54..60`);
      const maxQuestW = Math.ceil(dk.vw * 0.34) + 1;
      t.expect(dk.quest.width <= maxQuestW, `desktop 150% #h-quest width ${dk.quest.width.toFixed(1)}px <= 34vw (${maxQuestW}px, down from 528px)`);
      t.expect(dk.hudL.right <= dk.quest.left + 1, `desktop 150% .hud-l (${dk.hudL.right.toFixed(1)}) clears #h-quest (${dk.quest.left.toFixed(1)})`);
      t.expect(dk.quest.right <= dk.stats.left + 1, `desktop 150% #h-quest (${dk.quest.right.toFixed(1)}) clears .h-stats (${dk.stats.left.toFixed(1)})`);
      t.expect(dk.stats.right <= dk.btns.left + 1, `desktop 150% .h-stats (${dk.stats.right.toFixed(1)}) clears .h-btns (${dk.btns.left.toFixed(1)})`);
      t.expect(dk.btns.right <= dk.vw + 0.5, `desktop 150% .h-btns fits within ${dk.vw}px (${dk.btns.right.toFixed(1)})`);
      t.expect(dk.scrollW <= dk.vw, `desktop 150% has 0px horizontal overflow (${dk.scrollW})`);

      await t.checkLayout();
      const crDk = await contrastReport(t.page);
      t.equal(crDk.fails.length, 0, `desktop 150% HUD passes WCAG contrast (${crDk.fails.map((f) => f.text).join(', ')})`);
      await t.shot('w1-b09-desktop-150');

      await t.game('scene', 'settings');
      await click(t, 'text', '1');
      await t.game('act', 'closeAll');
    },
  },
];
