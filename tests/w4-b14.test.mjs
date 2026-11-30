// Wave 4 batch W4-B14 regression tests (WF-6 agency_discovery).
// W6-S1-07: the seasonal campaign status strip. sim.readinessBanner() gives the live completion % for both campaigns
// (Holiday Lights: working pieces / all pieces, the same formula as the opening-night lightsPct; tulips: tiles planted
// to design) with the days left. The Board's banner is that strip all through the install / planting window: its text
// plus an accent bar filled to the % (the shared .rb class, width from --p). #h-quest's banner carries the same bar in
// the campaign's final 3 days (2, 1 and 0 days left); on landscape phones, where the collapsed panel has room for one
// line, the strip takes the place of the first order line in those days (a tap still expands the full list, Decision 172).
// W6-S2-05: the bench breather was built in W2-B11 (afec9ff) and W2-B21 (73e413f); this file guards that the once-a-day
// +5 rest is kept in the save (S.flags.benchRestDay) and that an older save without it can rest.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { garden, yd, contrastReport } from './helpers.mjs';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'js', 'sim');
const load = async () => {
  const imp = (f) => import(pathToFileURL(path.join(SRC, f)).href);
  const [sim, save] = await Promise.all(['sim.js', 'save.js'].map(imp));
  return { sim, save };
};
// Part progress: n of the Holiday Lights pieces working, m tulip tiles planted to design (seeded, in place).
const progress = (gm, n, m) => {
  const S = gm.S;
  gm.world.markers.filter((k) => k.show === 'hl').slice(0, n).forEach((k) => { S.disp[k.id] = { st: 'ok' }; });
  gm.tulipTiles.slice(0, m).forEach((k) => { S.beds[k] = { ...(S.beds[k] || {}), p: 'tulip', ok: true }; });
};
const setProgress = (t, n, m) => t.page.evaluate(([n, m]) => {
  const gm = window.__gwApp.gm, S = gm.S;
  gm.world.markers.filter((k) => k.show === 'hl').slice(0, n).forEach((k) => { S.disp[k.id] = { st: 'ok' }; });
  gm.tulipTiles.slice(0, m).forEach((k) => { S.beds[k] = { ...(S.beds[k] || {}), p: 'tulip', ok: true }; });
}, [n, m]);
// The share of the strip's bar row (1 px above the bottom border, across the padding box) painted in the accent colour.
async function barFill(t, sel) {
  const r = await t.page.evaluate((sel) => {
    const el = document.querySelector(sel); if (!el || !el.getClientRects().length) return null;
    const b = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const x0 = b.left + el.clientLeft, x1 = x0 + el.clientWidth, y = b.bottom - parseFloat(cs.borderBottomWidth) - 1.5;
    return { x: x0, y: y - 0.5, width: x1 - x0, height: 1 };
  }, sel);
  if (!r) return null;
  const buf = await t.page.screenshot({ clip: r });
  return t.page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, Math.floor(img.height / 2), img.width, 1).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 0xe0) < 40 && Math.abs(d[i + 1] - 0xb0) < 40 && Math.abs(d[i + 2] - 0x48) < 50) n++;
    return n / img.width;
  }, buf.toString('base64'));
}
const strip = (t, sel) => t.page.evaluate((sel) => {
  const el = document.querySelector(sel);
  return el ? { text: el.textContent.trim(), rb: el.classList.contains('rb'), p: el.style.getPropertyValue('--p'), shown: !!el.getClientRects().length } : null;
}, sel);

export const tests = [
  {
    name: 'W6-S1-07: readinessBanner gives the live % and the days left for Holiday Lights and the tulip planting',
    node: true,
    async run(t) {
      const { sim } = await load();
      let gm = sim.newGame({ seed: 7, day: 0 });
      t.equal(sim.readinessBanner(gm), null, 'no campaign on Spring 1');
      gm = sim.newGame({ seed: 7, day: yd('fa', 10) }); progress(gm, 20, 0);
      let b = sim.readinessBanner(gm);
      t.equal([b.kind, b.daysLeft, b.pct, b.ready, b.total], ['hl', 16, 45, 20, 44], 'Fall 10: Holiday Lights, 16 days left, 20 of 44 pieces = 45%');
      t.equal([b.text, b.short], ['Holiday Lights opens in 16 days · 45% ready (20/44, 20 placed)', 'Lights in 16d · 45% ready'], 'Fall 10 strip text and HUD line');
      gm = sim.newGame({ seed: 7, day: yd('fa', 26) }); progress(gm, 44, 0); gm.S.time = 900;
      b = sim.readinessBanner(gm);
      t.equal([b.daysLeft, b.pct, b.text, b.short], [0, 100, 'Holiday Lights opens tonight at 5:00 PM · 100% ready (44/44)', 'Lights open 5 PM · 100% ready'], 'Fall 26 before 5 PM: opens tonight, 100%');
      gm.S.time = 1020; t.equal(sim.readinessBanner(gm), null, 'Fall 26 at 5 PM the lights are open: no strip');
      gm = sim.newGame({ seed: 7, day: yd('wi', 17) }); progress(gm, 0, 88);
      b = sim.readinessBanner(gm);
      t.equal([b.kind, b.daysLeft, b.pct, b.right, b.total], ['tulips', 2, 62, 88, 142], 'Winter 17: tulips, 2 days left, 88 of 142 tiles = 62%');
      t.equal(b.short, 'Tulips 2d left · 62% to design', 'Winter 17 HUD line');
    },
  },
  {
    name: 'W6-S1-07: the Board strip shows the % as a filled bar, and #h-quest adds it in the final 3 days',
    async run(t) {
      // Board, Holiday Lights install, 16 days left: the strip, its bar at 45%.
      await garden(t, { seed: 7, day: yd('fa', 10), at: 'board', time: 600 });
      await setProgress(t, 20, 0); await t.game('step', 2);
      let hud = await strip(t, '#h-quest .q-banner');
      t.equal([hud.text, hud.rb], ['Lights in 16d · 45% ready', false], 'Fall 10 (16 days left): the HUD line shows the %, no bar yet');
      await t.game('scene', 'board'); await t.waitForStable();
      let board = await strip(t, '#screen .readiness-banner');
      t.equal([board.text, board.rb, board.p], ['Holiday Lights opens in 16 days · 45% ready (20/44, 20 placed)', true, '45%'], 'Fall 10: the Board strip carries the % and the bar class');
      let fill = await barFill(t, '#screen .readiness-banner');
      t.expect(fill > 0.38 && fill < 0.52, `Board bar is painted about 45% across (${fill && fill.toFixed(3)})`);
      t.equal((await contrastReport(t.page)).fails.length, 0, 'the Board strip passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w4-b14-board-hl-45');
      await t.game('act', 'closeAll');

      // Last 3 days boundary: 3 days left (Fall 23) has no HUD bar; 2 days left (Fall 24) has it.
      await garden(t, { seed: 7, day: yd('fa', 23), at: 'board', time: 600 }); await setProgress(t, 20, 0); await t.game('step', 2);
      t.equal((await strip(t, '#h-quest .q-banner')).rb, false, 'Fall 23 (3 days left): no bar on the HUD line');
      await garden(t, { seed: 7, day: yd('fa', 24), at: 'board', time: 600 }); await setProgress(t, 20, 0); await t.game('step', 2);
      hud = await strip(t, '#h-quest .q-banner');
      t.equal([hud.text, hud.rb, hud.p, hud.shown], ['Lights in 2d · 45% ready', true, '45%', true], 'Fall 24 (2 days left): the HUD line carries the bar');
      fill = await barFill(t, '#h-quest .q-banner');
      t.expect(fill > 0.38 && fill < 0.52, `HUD bar is painted about 45% across (${fill && fill.toFixed(3)})`);
      t.equal((await contrastReport(t.page)).fails.length, 0, 'the HUD strip passes WCAG contrast');
      if (t.viewport === 'mobile') t.expect((await t.page.evaluate(() => document.querySelector('#hud').getBoundingClientRect().height)) <= 134, '390x844 #hud stays within 134 px with the strip');
      await t.shot('w4-b14-hud-hl-2d');

      // Tulip planting: Winter 16 (3 left) no HUD bar; Winter 17 (2 left) bar at 62%; the Board strip at 62%.
      await garden(t, { seed: 7, day: yd('wi', 16), at: 'board', time: 600 }); await setProgress(t, 0, 88); await t.game('step', 2);
      t.equal((await strip(t, '#h-quest .q-banner')).rb, false, 'Winter 16 (3 days left): no bar on the HUD line');
      await garden(t, { seed: 7, day: yd('wi', 17), at: 'board', time: 600 }); await setProgress(t, 0, 88); await t.game('step', 2);
      hud = await strip(t, '#h-quest .q-banner');
      t.equal([hud.text, hud.rb, hud.p], ['Tulips 2d left · 62% to design', true, '62%'], 'Winter 17 (2 days left): tulip HUD line carries the bar');
      fill = await barFill(t, '#h-quest .q-banner');
      t.expect(fill > 0.55 && fill < 0.69, `HUD tulip bar is painted about 62% across (${fill && fill.toFixed(3)})`);
      await t.game('scene', 'board'); await t.waitForStable();
      board = await strip(t, '#screen .readiness-banner');
      t.equal([board.rb, board.p], [true, '62%'], 'Winter 17: the Board tulip strip at 62%');
      fill = await barFill(t, '#screen .readiness-banner');
      t.expect(fill > 0.55 && fill < 0.69, `Board tulip bar is painted about 62% across (${fill && fill.toFixed(3)})`);
      await t.checkLayout();
      await t.shot('w4-b14-board-tulips-62');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W6-S1-07: at 320x568 and 844x390 the strip fits; on landscape phones it shows in the final 3 days',
    viewports: ['mobile'],
    async run(t) {
      await t.page.setViewportSize({ width: 320, height: 568 });
      await garden(t, { seed: 7, day: yd('fa', 24), at: 'board', time: 600 }); await setProgress(t, 20, 0); await t.game('step', 2);
      await t.waitForStable();
      const hud = await strip(t, '#h-quest .q-banner');
      t.equal([hud.rb, hud.shown], [true, true], '320x568 Fall 24: the HUD strip shows');
      const fill = await barFill(t, '#h-quest .q-banner');
      t.expect(fill > 0.38 && fill < 0.52, `320x568 HUD bar about 45% (${fill && fill.toFixed(3)})`);
      await t.game('scene', 'board'); await t.waitForStable();
      t.equal((await strip(t, '#screen .readiness-banner')).p, '45%', '320x568 Board strip at 45%');
      t.equal((await contrastReport(t.page)).fails.length, 0, '320x568 Board strip passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w4-b14-board-320');
      await t.game('act', 'closeAll');

      await t.page.setViewportSize({ width: 844, height: 390 });
      const look = () => t.page.evaluate(() => {
        const b = document.querySelector('#h-quest .q-banner'), l = document.querySelector('#h-quest .q-list');
        return { banner: !!(b && b.getClientRects().length), list: !!(l && l.getClientRects().length), hud: document.querySelector('#hud').getBoundingClientRect().height };
      });
      await garden(t, { seed: 7, day: yd('fa', 10), at: 'board', time: 600 }); await setProgress(t, 20, 0); await t.game('step', 2); await t.waitForStable();
      const early = await look();
      t.equal([early.banner, early.list], [false, true], '844x390 Fall 10: the collapsed panel shows the order line, not the strip');
      await garden(t, { seed: 7, day: yd('fa', 24), at: 'board', time: 600 }); await setProgress(t, 20, 0); await t.game('step', 2); await t.waitForStable();
      const late = await look();
      t.equal([late.banner, late.list], [true, false], '844x390 Fall 24: the strip takes the first order line\'s place');
      t.expect(late.hud <= 48 && late.hud <= early.hud + 0.5, `844x390 #hud stays ${late.hud}px <= 48 (was ${early.hud})`);
      const lfill = await barFill(t, '#h-quest .q-banner');
      t.expect(lfill > 0.38 && lfill < 0.52, `844x390 HUD bar about 45% (${lfill && lfill.toFixed(3)})`);
      await t.checkLayout();
      await t.shot('w4-b14-hud-844');
      await t.page.click('#h-quest');
      const open = await look();
      t.equal([open.banner, open.list], [true, true], '844x390: a tap still expands the order list under the strip');
      await t.page.click('#h-quest');
      await t.page.setViewportSize({ width: 390, height: 844 });
    },
  },
  {
    name: 'W6-S2-05: the once-a-day bench breather is kept in the save, and an older save can rest',
    node: true,
    async run(t) {
      const { sim, save } = await load();
      const gm = sim.newGame({ seed: 7, day: 5 }), S = gm.S;
      const benches = gm.world.fixed.filter((f) => f.t === 'bench');
      t.expect(benches.length >= 5, `${benches.length} benches`);
      S.energy = 60; sim.interactAt(gm, benches[0].x, benches[0].y);
      t.equal([S.energy, S.flags.benchRestDay], [65, 5], 'a bench rest gives +5 and marks the day');
      const back = sim.attach(save.parse(save.serialize(S)));
      t.equal(back.S.flags.benchRestDay, 5, 'the rest day is saved');
      back.S.energy = 60; sim.interactAt(back, benches[1].x, benches[1].y);
      t.equal(back.S.energy, 60, 'after a reload the same day, another bench gives no more energy');
      const old = JSON.parse(save.serialize(S)); delete old.state.flags.benchRestDay; old.state.energy = 60;
      const prev = sim.attach(save.parse(JSON.stringify(old)));
      sim.interactAt(prev, benches[2].x, benches[2].y);
      t.equal([prev.S.energy, prev.S.flags.benchRestDay], [65, 5], 'an older save without the rest day rests once that day');
      const noFlags = JSON.parse(save.serialize(S)); delete noFlags.state.flags; noFlags.state.energy = 60;
      const bare = sim.attach(save.parse(JSON.stringify(noFlags)));
      sim.interactAt(bare, benches[0].x, benches[0].y);
      t.equal(bare.S.energy, 65, 'a save with no flags at all rests too');
    },
  },
];
