// Wave 1 Batch W1-B02 regression tests: W5-S3-01 (mobile portrait HUD 2-row grid & order visibility)
import { garden, click, contrastReport } from './helpers.mjs';

export const tests = [
  {
    name: 'W5-S3-01: mobile portrait HUD uses a 2-row grid (<=134px) and shows top 2 active work orders with tap-to-expand',
    viewports: ['mobile'],
    async run(t) {
      const s = await garden(t, { seed: 7, day: 0, at: 'start', time: 600 });
      t.expect(s.orders.length >= 3, `at least 3 active orders seeded (${s.orders.length})`);
      await t.waitForStable();

      const m = await t.page.evaluate(() => {
        const hud = document.getElementById('hud');
        const hudL = hud.querySelector('.hud-l');
        const hStats = hud.querySelector('.h-stats');
        const btns = [...hud.querySelectorAll('.hbtn')];
        const quest = document.getElementById('h-quest');
        const qList = quest.querySelector('.q-list');
        const qs = qList ? [...qList.querySelectorAll('.q')] : [];
        const visibleQs = qs.filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0);
        const hiddenQs = qs.filter((el) => getComputedStyle(el).display === 'none');
        const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
        const minFont = Math.min(...[...hud.querySelectorAll('*')].filter((e) => e.childNodes.length && e.textContent.trim()).map((e) => parseFloat(getComputedStyle(e).fontSize)));
        return {
          hudDisplay: getComputedStyle(hud).display,
          hud: rect(hud),
          hudL: rect(hudL),
          hStats: rect(hStats),
          btns: btns.map((b) => ({ rect: rect(b), hasSvg: !!b.querySelector('svg'), text: b.textContent.trim() })),
          quest: rect(quest),
          hasQList: !!qList,
          directQCount: [...quest.children].filter((c) => c.classList.contains('q')).length,
          totalQs: qs.length,
          visibleCount: visibleQs.length,
          hiddenCount: hiddenQs.length,
          expanded: quest.getAttribute('aria-expanded'),
          minFont,
        };
      });

      t.equal(m.hudDisplay, 'grid', 'mobile #hud uses CSS Grid');
      t.equal(m.hasQList, true, '#h-quest wraps orders inside .q-list');
      t.equal(m.directQCount, 0, '.q items are not direct children of #h-quest');
      t.equal(m.visibleCount, 2, `top 2 active work orders are visible on 390x844 (got ${m.visibleCount})`);
      t.equal(m.hiddenCount, m.totalQs - 2, '3rd+ orders are collapsed until expanded');
      t.equal(m.expanded, 'false', '#h-quest starts collapsed');

      // Row 1 alignment: hud-l, h-stats, and all 3 hbtn share Row 1 with zero horizontal overlap.
      t.expect(Math.abs(m.hudL.top - m.hStats.top) <= 4, `hud-l and h-stats share Row 1 (${m.hudL.top} vs ${m.hStats.top})`);
      t.expect(m.hudL.right <= m.hStats.left + 1, `hud-l does not overlap h-stats (${m.hudL.right} <= ${m.hStats.left})`);
      t.equal(m.btns.length, 3, '3 HUD buttons present');
      for (const [i, b] of m.btns.entries()) {
        t.expect(b.hasSvg && b.text === '', `HUD button ${i + 1} uses inline SVG (no emoji text "${b.text}")`);
        t.expect(b.rect.width >= 44 && b.rect.height >= 44, `HUD button ${i + 1} >= 44x44 (${b.rect.width}x${b.rect.height})`);
        t.expect(Math.abs(b.rect.top - m.hudL.top) <= 4, `HUD button ${i + 1} sits on Row 1 (${b.rect.top} vs ${m.hudL.top})`);
        t.expect(b.rect.right <= 390.5, `HUD button ${i + 1} stays within 390px viewport (${b.rect.right})`);
      }
      t.expect(m.hStats.right <= m.btns[0].rect.left + 1, `h-stats does not overlap HUD buttons (${m.hStats.right} <= ${m.btns[0].rect.left})`);

      // Row 2: #h-quest sits cleanly beneath Row 1; total #hud height <= 134px; font floor >= 11px.
      const row1Bottom = Math.max(m.hudL.bottom, m.hStats.bottom, ...m.btns.map((b) => b.rect.bottom));
      t.expect(m.quest.top >= row1Bottom - 1, `#h-quest sits on Row 2 below Row 1 (${m.quest.top} >= ${row1Bottom})`);
      t.expect(m.hud.height <= 134, `mobile portrait #hud height ${m.hud.height.toFixed(1)}px <= 134px`);
      t.expect(m.minFont >= 11, `HUD text font floor ${m.minFont}px >= 11px`);

      await t.checkLayout();
      const cr = await contrastReport(t.page);
      t.equal(cr.fails.length, 0, `HUD passes WCAG contrast (${cr.fails.map((f) => f.text).join(', ')})`);
      await t.shot('w1-b02-portrait-hud');

      // Tap-to-expand reveals all active orders, tapping again collapses back to 2.
      await t.page.click('#h-quest');
      const expanded = await t.page.evaluate(() => {
        const q = document.getElementById('h-quest');
        const qs = [...q.querySelectorAll('.q-list .q')];
        return {
          attr: q.getAttribute('aria-expanded'),
          visible: qs.filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0).length,
          total: qs.length,
        };
      });
      t.equal(expanded.attr, 'true', 'tapping #h-quest expands work orders');
      t.equal(expanded.visible, expanded.total, `all ${expanded.total} active orders visible when expanded`);
      await t.shot('w1-b02-portrait-hud-expanded');

      await t.page.click('#h-quest');
      const collapsed = await t.page.evaluate(() => {
        const q = document.getElementById('h-quest');
        const qs = [...q.querySelectorAll('.q-list .q')];
        return {
          attr: q.getAttribute('aria-expanded'),
          visible: qs.filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0).length,
        };
      });
      t.equal(collapsed.attr, 'false', 'tapping #h-quest again collapses work orders');
      t.equal(collapsed.visible, 2, 'collapsing restores top 2 active orders');

      // 150% text size on mobile portrait keeps strict 2-row grid <= 134px and >= 11px font floor.
      await t.game('scene', 'settings');
      await click(t, 'text', '1.5');
      await t.game('act', 'closeAll');
      await t.waitForStable();
      const big = await t.page.evaluate(() => {
        const hud = document.getElementById('hud');
        const qs = [...hud.querySelectorAll('.q-list .q')].filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0);
        const minFont = Math.min(...[...hud.querySelectorAll('*')].filter((e) => e.childNodes.length && e.textContent.trim()).map((e) => parseFloat(getComputedStyle(e).fontSize)));
        return { height: hud.getBoundingClientRect().height, visibleQs: qs.length, minFont };
      });
      t.expect(big.height <= 134, `150% mobile #hud height ${big.height.toFixed(1)}px <= 134px`);
      t.expect(big.visibleQs >= 1, `150% mobile shows at least 1 active order (${big.visibleQs})`);
      t.expect(big.minFont >= 11, `150% mobile HUD font floor ${big.minFont}px >= 11px`);
      await t.checkLayout();
      await t.game('scene', 'settings');
      await click(t, 'text', '1');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W5-S3-02: phone-landscape (844x390), small-phone (320x568), camera zoom sync, and safe-area insets',
    viewports: ['mobile'],
    async run(t) {
      // 1) Phone-landscape (844x390) Title screen: 2-column grid, ALL 5 buttons + notes inside viewport.
      await t.page.setViewportSize({ width: 844, height: 390 });
      await t.game('scene', 'title');
      await t.waitFrames(3);
      const lsTitle = await t.page.evaluate(() => {
        const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
        const wrap = document.querySelector('.title-wrap');
        const brand = document.querySelector('.title-wrap .brand');
        const menu = document.querySelector('.title-menu');
        const btns = [...document.querySelectorAll('.title-menu button')].map((b) => ({ text: b.textContent.trim(), r: rect(b) }));
        const notes = [...document.querySelectorAll('.title-note')].map((n) => rect(n));
        return {
          wrapDisplay: getComputedStyle(wrap).display,
          menuCols: getComputedStyle(menu).gridTemplateColumns.split(' ').length,
          brand: rect(brand),
          menu: rect(menu),
          btns,
          notes,
          scrollW: document.documentElement.scrollWidth,
          screenOverflowY: getComputedStyle(document.getElementById('screen')).overflowY,
        };
      });
      t.equal(lsTitle.wrapDisplay, 'grid', 'landscape title uses 2-column CSS Grid');
      t.equal(lsTitle.menuCols, 2, 'landscape title menu uses 2 columns');
      t.expect(lsTitle.brand.right <= lsTitle.menu.left + 2, `brand sits left of menu (${lsTitle.brand.right} <= ${lsTitle.menu.left})`);
      t.equal(lsTitle.btns.length, 5, 'all 5 title buttons present');
      for (const b of lsTitle.btns) {
        t.expect(b.r.top >= 0 && b.r.bottom <= 390.5 && b.r.left >= 0 && b.r.right <= 844.5, `title button "${b.text}" inside 844x390 (${b.r.top.toFixed(0)}..${b.r.bottom.toFixed(0)})`);
        t.expect(b.r.height >= 44, `title button "${b.text}" height ${b.r.height} >= 44px`);
      }
      for (const n of lsTitle.notes) {
        t.expect(n.bottom <= 390.5, `title note stays inside 844x390 (bottom=${n.bottom.toFixed(0)})`);
      }
      t.expect(lsTitle.scrollW <= 844, `landscape title has 0px horizontal overflow (${lsTitle.scrollW})`);
      t.equal(lsTitle.screenOverflowY, 'auto', '.screen has overflow-y: auto');
      await t.shot('w1-b02-landscape-title');

      // 2) Phone-landscape (844x390) In-Game: R.mobile synced, ts<=42 (>=9.3 vertical tiles), <=48px top #hud, side-by-side bottom arc with zero overlap.
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.waitFrames(3);
      const lsGame = await t.page.evaluate(() => {
        const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
        const hud = document.getElementById('hud');
        const pad = document.getElementById('pad');
        const hb = document.getElementById('hotbar');
        const abtns = document.querySelector('#touch .abtns');
        const slots = [...hb.querySelectorAll('.slot')].map((s) => rect(s));
        return {
          mobile: window.__gwScene.R.mobile,
          ts: window.__gwScene.R.ts,
          hud: rect(hud),
          pad: rect(pad),
          hb: rect(hb),
          abtns: rect(abtns),
          slots,
          scrollW: document.documentElement.scrollWidth,
        };
      });
      t.equal(lsGame.mobile, true, 'scene.R.mobile is true at 844x390 (cssH < 520)');
      t.expect(lsGame.ts >= 36 && lsGame.ts <= 42, `landscape camera zoom ts=${lsGame.ts} in 36..42 (>=9.3 vertical tiles)`);
      t.expect(lsGame.hud.height <= 48, `landscape #hud height ${lsGame.hud.height.toFixed(1)}px <= 48px`);
      t.expect(lsGame.pad.width === 100 && lsGame.pad.height === 100, `landscape #pad is 100x100 (${lsGame.pad.width}x${lsGame.pad.height})`);
      t.expect(lsGame.hud.bottom < lsGame.pad.top - 100, `wide open playfield between #hud (${lsGame.hud.bottom}) and #pad (${lsGame.pad.top})`);
      // Side-by-side bottom arc: pad left of hotbar, hotbar left of B/A, bottom edges aligned (no vertical pad-over-hotbar stack).
      t.expect(lsGame.pad.right <= lsGame.hb.left - 8, `#pad (${lsGame.pad.right}) clears .hotbar (${lsGame.hb.left}) horizontally`);
      t.expect(lsGame.hb.right <= lsGame.abtns.left - 8, `.hotbar (${lsGame.hb.right}) clears B/A (${lsGame.abtns.left}) horizontally`);
      t.expect(Math.abs(lsGame.pad.bottom - lsGame.hb.bottom) <= 4, `#pad and .hotbar sit on the same bottom arc (${lsGame.pad.bottom} vs ${lsGame.hb.bottom})`);
      for (const [i, sl] of lsGame.slots.entries()) {
        t.expect(sl.width >= 44 && sl.height >= 44, `landscape hotbar slot ${i + 1} >= 44x44 (${sl.width}x${sl.height})`);
      }
      t.expect(lsGame.scrollW <= 844, `landscape in-game has 0px horizontal overflow (${lsGame.scrollW})`);
      await t.shot('w1-b02-landscape-game');

      // 3) Small phone (320x568): title fits with 0px clipping; hotbar stays <= 308px with scroll-snap and 44x44px slots (0px overflow).
      await t.page.setViewportSize({ width: 320, height: 568 });
      await t.game('scene', 'title');
      await t.waitFrames(3);
      const smTitle = await t.page.evaluate(() => {
        const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
        const notes = [...document.querySelectorAll('.title-note')].map((n) => rect(n));
        const btns = [...document.querySelectorAll('.title-menu button')].map((b) => rect(b));
        return { notes, btns, scrollW: document.documentElement.scrollWidth };
      });
      t.expect(smTitle.scrollW <= 320, `320x568 title has 0px horizontal overflow (${smTitle.scrollW})`);
      for (const b of smTitle.btns) t.expect(b.bottom <= 568.5 && b.height >= 44, `320x568 title button fits (${b.bottom.toFixed(0)} <= 568, h=${b.height})`);
      for (const n of smTitle.notes) t.expect(n.bottom <= 568.5, `320x568 .title-note does not clip bottom (${n.bottom.toFixed(0)} <= 568)`);
      await t.shot('w1-b02-small-phone-title');

      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.waitFrames(3);
      const smGame = await t.page.evaluate(() => {
        const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
        const hb = document.getElementById('hotbar');
        const cs = getComputedStyle(hb);
        const slots = [...hb.querySelectorAll('.slot')].map((s) => rect(s));
        const hud = rect(document.getElementById('hud'));
        const pad = rect(document.getElementById('pad'));
        const minFont = Math.min(...[...document.querySelectorAll('#hud *')].filter((e) => e.childNodes.length && e.textContent.trim()).map((e) => parseFloat(getComputedStyle(e).fontSize)));
        return {
          scrollW: document.documentElement.scrollWidth,
          hb: rect(hb),
          overflowX: cs.overflowX,
          scrollSnap: cs.scrollSnapType,
          slots,
          hud,
          pad,
          minFont,
          ts: window.__gwScene.R.ts,
        };
      });
      t.expect(smGame.scrollW <= 320, `320x568 in-game has 0px horizontal overflow (${smGame.scrollW})`);
      t.expect(smGame.hb.left >= 0 && smGame.hb.right <= 320.5 && smGame.hb.width <= 308.5, `320x568 .hotbar contained within 320px (${smGame.hb.width.toFixed(1)}px, ${smGame.hb.left.toFixed(1)}..${smGame.hb.right.toFixed(1)})`);
      t.equal(smGame.overflowX, 'auto', '320x568 .hotbar uses overflow-x: auto');
      t.expect(/x\s+mandatory/.test(smGame.scrollSnap), `320x568 .hotbar uses scroll-snap-type: x mandatory (${smGame.scrollSnap})`);
      for (const [i, sl] of smGame.slots.entries()) {
        t.expect(sl.width >= 44 && sl.height >= 44, `320x568 hotbar slot ${i + 1} stays >= 44x44 (${sl.width}x${sl.height})`);
      }
      t.expect(smGame.hud.height <= 134, `320x568 #hud height ${smGame.hud.height.toFixed(1)}px <= 134px`);
      t.expect(smGame.minFont >= 11, `320x568 HUD font floor ${smGame.minFont}px >= 11px`);
      await t.shot('w1-b02-small-phone-game');

      // 4) Safe-area CSS tokens (--sat/--sab/--sal/--sar) declared and applied to #hud, .hotbar, #touch, .screen, .dialog, and #toasts.
      await t.page.setViewportSize({ width: 390, height: 844 });
      await t.waitFrames(2);
      await t.game('act', 'toast', 'Safe area check');
      const sa = await t.page.evaluate(() => {
        const rootCss = [...document.styleSheets].flatMap((sh) => { try { return [...sh.cssRules]; } catch { return []; } }).map((r) => r.cssText).join('\n');
        const hasEnvTokens = ['--sat', '--sab', '--sal', '--sar'].every((v) => rootCss.includes(v) && rootCss.includes('safe-area-inset'));
        const measure = () => {
          const hud = getComputedStyle(document.getElementById('hud'));
          const hb = document.getElementById('hotbar').getBoundingClientRect();
          const pad = document.getElementById('pad').getBoundingClientRect();
          const ab = document.querySelector('#touch .abtns').getBoundingClientRect();
          const toast = document.getElementById('toasts').getBoundingClientRect();
          return {
            hudTop: parseFloat(hud.paddingTop),
            hudLeft: parseFloat(hud.paddingLeft),
            hudRight: parseFloat(hud.paddingRight),
            hbBottom: innerHeight - hb.bottom,
            padLeft: pad.left,
            padBottom: innerHeight - pad.bottom,
            abRight: innerWidth - ab.right,
            abBottom: innerHeight - ab.bottom,
            toastZ: +getComputedStyle(document.getElementById('toasts')).zIndex,
            toastTop: toast.top,
          };
        };
        const before = measure();
        const st = document.documentElement.style;
        st.setProperty('--sat', '20px');
        st.setProperty('--sab', '24px');
        st.setProperty('--sal', '16px');
        st.setProperty('--sar', '16px');
        window.dispatchEvent(new Event('resize'));
        const after = measure();
        st.removeProperty('--sat'); st.removeProperty('--sab'); st.removeProperty('--sal'); st.removeProperty('--sar');
        return { hasEnvTokens, before, after };
      });
      t.equal(sa.hasEnvTokens, true, ':root defines --sat/--sab/--sal/--sar via env(safe-area-inset-*)');
      t.expect(sa.after.hudTop >= sa.before.hudTop + 19, `#hud applies --sat (${sa.before.hudTop} -> ${sa.after.hudTop})`);
      t.expect(sa.after.hudLeft >= sa.before.hudLeft + 15, `#hud applies --sal (${sa.before.hudLeft} -> ${sa.after.hudLeft})`);
      t.expect(sa.after.hudRight >= sa.before.hudRight + 15, `#hud applies --sar (${sa.before.hudRight} -> ${sa.after.hudRight})`);
      t.expect(sa.after.hbBottom >= sa.before.hbBottom + 23, `.hotbar applies --sab (${sa.before.hbBottom} -> ${sa.after.hbBottom})`);
      t.expect(sa.after.padLeft >= sa.before.padLeft + 15 && sa.after.padBottom >= sa.before.padBottom + 23, `#touch .pad applies --sal/--sab`);
      t.expect(sa.after.abRight >= sa.before.abRight + 15 && sa.after.abBottom >= sa.before.abBottom + 23, `#touch .abtns applies --sar/--sab`);
      t.expect(sa.after.toastTop >= sa.before.toastTop + 19, `#toasts shifts with --sat (${sa.before.toastTop} -> ${sa.after.toastTop})`);
      t.expect(sa.before.toastZ > 20, `#toasts z-index (${sa.before.toastZ}) sits above #screen (20)`);

      // Verify .screen and .dialog apply safe-area insets and #hotbar/#touch hide behind open modals.
      await t.game('act', 'talk', 'opal');
      const dlgSa = await t.page.evaluate(() => {
        const sc = document.getElementById('screen');
        const dlg = document.querySelector('.dialog');
        const hbDisp = getComputedStyle(document.getElementById('hotbar')).display;
        const touchDisp = getComputedStyle(document.getElementById('touch')).display;
        const bScTop = parseFloat(getComputedStyle(sc).paddingTop);
        const bDlgBot = innerHeight - dlg.getBoundingClientRect().bottom;
        const st = document.documentElement.style;
        st.setProperty('--sat', '20px'); st.setProperty('--sab', '24px');
        const aScTop = parseFloat(getComputedStyle(sc).paddingTop);
        const aDlgBot = innerHeight - dlg.getBoundingClientRect().bottom;
        st.removeProperty('--sat'); st.removeProperty('--sab');
        return { hbDisp, touchDisp, bScTop, aScTop, bDlgBot, aDlgBot };
      });
      t.equal(dlgSa.hbDisp, 'none', '#hotbar hidden behind open modal');
      t.equal(dlgSa.touchDisp, 'none', '#touch hidden behind open modal');
      t.expect(dlgSa.aScTop >= dlgSa.bScTop + 19, `.screen applies --sat (${dlgSa.bScTop} -> ${dlgSa.aScTop})`);
      t.expect(dlgSa.aDlgBot >= dlgSa.bDlgBot + 23, `.dialog applies --sab (${dlgSa.bDlgBot} -> ${dlgSa.aDlgBot})`);
      await t.game('act', 'closeAll');
    },
  },
];
