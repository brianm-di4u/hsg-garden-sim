// Wave 2 Batch W2-B02 regression tests: W1-S3-04 (TICKS_PER_MIN=18, Year-1 1.15x paved-path brisk stride,
// and post-closing Field Radio clock-out across day, Holiday Lights, and closed days).
import { garden, yd, holdKey, click, contrastReport } from './helpers.mjs';

export const tests = [
  {
    name: 'W1-S3-04: TICKS_PER_MIN=18 clock cadence advances 1 game minute per 18 ticks',
    viewports: ['desktop'],
    async run(t) {
      let s = await garden(t, { seed: 7, day: 2, time: 539, at: 'gate' });
      t.equal(s.ticksPerMin, 18, 'TICKS_PER_MIN is locked to 18 (18s/game-hr)');
      await t.game('setState', { time: 539, tick: 0 });
      s = await t.game('step', 17);
      t.equal(s.time, 539, '17 ticks do not yet advance a game minute');
      s = await t.game('step', 1);
      t.equal(s.time, 540, '18th tick advances exactly 1 game minute to 09:00');
      t.expect(s.toasts.some((x) => /gates are open/.test(x)), 'gates open at 09:00');
      s = await t.game('step', 18 * 6);
      t.equal(s.time, 546, '18 * 6 ticks advance 6 game minutes');
    },
  },
  {
    name: 'W1-S3-04: Year-1 1.15x paved-path brisk stride on paths/boardwalks vs off-path and Year-2 1.45x cart',
    viewports: ['desktop'],
    async run(t) {
      // Measure 20-tick westward walk on off-path lawn (Great Lawn: x=66, y=42, G.LAWN = 13).
      await garden(t, { seed: 7, day: 2, time: 600, tx: 66, ty: 42 });
      const lawnG = await t.game('act', 'ground', 66, 42);
      t.equal(lawnG, 13, 'Great Lawn test tile is unpaved G.LAWN');
      const x0Off = (await t.state()).player.x;
      await holdKey(t, 'ArrowLeft', 20);
      const dxOff = x0Off - (await t.state()).player.x;
      t.expect(dxOff > 1.4 && dxOff < 1.6, `Year-1 off-path 20-tick distance is ~1.50 tiles (got ${dxOff.toFixed(3)})`);

      // Measure 20-tick westward walk on paved Promenade (x=76, y=49, G.STONE = 14).
      await garden(t, { seed: 7, day: 2, time: 600, tx: 76, ty: 49 });
      const stoneG = await t.game('act', 'ground', 76, 49);
      t.equal(stoneG, 14, 'Promenade test tile is paved G.STONE');
      const x0Paved = (await t.state()).player.x;
      await holdKey(t, 'ArrowLeft', 20);
      const dxPaved = x0Paved - (await t.state()).player.x;
      const ratioY1 = dxPaved / dxOff;
      t.expect(ratioY1 > 1.13 && ratioY1 < 1.17, `Year-1 paved stride is 1.15x off-path (ratio ${ratioY1.toFixed(3)}, dx=${dxPaved.toFixed(3)})`);

      // Measure 20-tick westward walk on Millsap Canopy Bridge boardwalk (x=49, y=30, G.BOARDWALK = 9).
      await garden(t, { seed: 7, day: 2, time: 600, tx: 49, ty: 30 });
      const bwG = await t.game('act', 'ground', 49, 30);
      t.equal(bwG, 9, 'Canopy Bridge test tile is G.BOARDWALK');
      const x0Bw = (await t.state()).player.x;
      await holdKey(t, 'ArrowLeft', 20);
      const dxBw = x0Bw - (await t.state()).player.x;
      const ratioBw = dxBw / dxOff;
      t.expect(ratioBw > 1.13 && ratioBw < 1.17, `Year-1 boardwalk stride is also 1.15x (ratio ${ratioBw.toFixed(3)})`);

      // Year-2 utility cart on paved Promenade stays 1.45x off-path.
      await garden(t, { seed: 7, day: 2, time: 600, tx: 76, ty: 49 });
      await t.game('setState', { tier: 2 });
      const x0T2 = (await t.state()).player.x;
      await holdKey(t, 'ArrowLeft', 20);
      const dxT2 = x0T2 - (await t.state()).player.x;
      const ratioT2 = dxT2 / dxOff;
      t.expect(ratioT2 > 1.43 && ratioT2 < 1.47, `Year-2 paved utility cart is 1.45x off-path (ratio ${ratioT2.toFixed(3)})`);

      // Low energy (<=15) still applies 0.7x fatigue slowdown on paved path.
      await garden(t, { seed: 7, day: 2, time: 600, tx: 76, ty: 49 });
      await t.game('setState', { energy: 10 });
      const x0Low = (await t.state()).player.x;
      await holdKey(t, 'ArrowLeft', 20);
      const dxLow = x0Low - (await t.state()).player.x;
      const ratioLow = dxLow / dxPaved;
      t.expect(ratioLow > 0.68 && ratioLow < 0.72, `low energy applies 0.7x multiplier on paved path (ratio ${ratioLow.toFixed(3)})`);
    },
  },
  {
    name: 'W1-S3-04: post-closing Field Radio clock-out in Pause and Journal across day, lights, and closed modes',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Regular open day BEFORE closing (17:59 = 1079) at Perry Wildflower Overlook: Field Radio unavailable.
      let s = await garden(t, { seed: 7, day: 3, time: 1079, at: 'perry' });
      t.equal(s.zone, 'perry', 'standing at Perry Wildflower Overlook');
      t.equal(s.canRadioClockOut, false, 'Field Radio unavailable at 17:59 before 18:00 closing');
      t.equal(await t.game('act', 'radioClockOut'), false, 'radioClockOut hook refuses before closing');
      t.equal((await t.state()).day, 3, 'day did not advance on refused pre-closing radio clock-out');

      await t.game('scene', 'pause');
      t.equal(await t.page.evaluate(() => !!document.querySelector('#screen [data-act="open"][data-arg="bed"]')), false, 'Pause menu hides Field Radio before closing');
      await t.game('act', 'closeAll');

      await t.game('scene', 'journal');
      t.equal(await t.page.evaluate(() => !!document.querySelector('#screen [data-act="open"][data-arg="bed"]')), false, 'Journal Orders hides Field Radio before closing');
      await t.game('act', 'closeAll');

      // 2) Step 1 game minute (18 ticks) across 18:00 closing: Field Radio unlocks with closing toast.
      await t.game('setState', { time: 1079, tick: 0 });
      s = await t.game('step', s.ticksPerMin);
      t.equal(s.time, 1080, 'clock reached 18:00 closing');
      t.equal(s.canRadioClockOut, true, 'Field Radio unlocks at 18:00 closing');
      t.expect(s.toasts.some((x) => /Field Radio/i.test(x)), 'closing toast informs player of Field Radio');

      // Pause menu shows Field Radio button while Resume remains primary focused CTA.
      await t.game('scene', 'pause');
      const pauseInfo = await t.page.evaluate(() => {
        const btn = document.querySelector('#screen [data-act="open"][data-arg="bed"]');
        const active = document.activeElement;
        return {
          hasRadio: !!btn,
          radioText: btn ? btn.textContent.trim() : '',
          radioPrimary: btn ? btn.classList.contains('primary') : null,
          activeAct: active?.dataset?.act || null,
        };
      });
      t.equal(pauseInfo.hasRadio, true, 'Pause menu shows Field Radio button after closing');
      t.expect(/Field radio: clock out/i.test(pauseInfo.radioText), `Pause radio button labeled clearly ("${pauseInfo.radioText}")`);
      t.equal(pauseInfo.radioPrimary, false, 'Field Radio button is secondary (Resume stays primary)');
      t.equal(pauseInfo.activeAct, 'close', 'Resume remains default focused CTA in Pause');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Pause with Field Radio passes WCAG contrast');
      await t.checkLayout();
      if (t.viewport === 'desktop') await t.shot('w2-b02-pause-radio');
      await t.game('act', 'closeAll');

      // Journal Orders tab also shows Field Radio button and opens radio bedScreen naming Perry Wildflower Overlook.
      await t.game('scene', 'journal');
      t.equal(await t.page.evaluate(() => !!document.querySelector('#screen [data-act="open"][data-arg="bed"]')), true, 'Journal Orders shows Field Radio after closing');
      await click(t, 'open', 'bed');
      s = await t.state();
      t.equal(s.modal, 'bed', 'Field Radio button opens bed confirmation dialog');
      const bedTxt = await t.page.textContent('#screen');
      t.expect(/Clock out by radio\?/.test(bedTxt) && /Perry Wildflower Overlook/.test(bedTxt), 'radio bedScreen confirms radioing in from current zone');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'radio bedScreen passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w2-b02-bed-radio');

      // Confirming Clock out ends the day, opens Day Report, and sets summary.viaRadio = true.
      await click(t, 'sleep', 'radio');
      s = await t.state();
      t.equal(s.day, 4, 'Field Radio clock-out advances to next day');
      t.equal(s.modal, 'summary', 'Day Report opens after Field Radio clock-out');
      t.equal(s.summary.viaRadio, true, 'day summary records viaRadio = true');
      await t.game('act', 'closeAll');

      // 3) Holiday Lights evening: 19:00 (1140) is BEFORE 21:30 (1290) closing -> unavailable; 21:30 -> available.
      s = await garden(t, { seed: 7, day: yd('fa', 26), time: 1140, at: 'lawnEast' });
      t.equal(s.canRadioClockOut, false, 'Holiday Lights 19:00 blocks Field Radio while show is open');
      await t.game('setState', { time: 1290 });
      t.equal((await t.state()).canRadioClockOut, true, 'Holiday Lights 21:30 unlocks Field Radio at closing');

      // 4) Closed January day: 10:00 (600) blocks; 18:00 (1080) unlocks.
      s = await garden(t, { seed: 7, day: yd('wi', 14), time: 600, at: 'perry' });
      t.equal(s.canRadioClockOut, false, 'January closed day 10:00 blocks Field Radio');
      await t.game('setState', { time: 1080 });
      t.equal((await t.state()).canRadioClockOut, true, 'January closed day 18:00 unlocks Field Radio');

      // 5) Help Daily Shift tab documents Field Radio rule.
      await t.game('scene', 'help');
      await click(t, 'htab', 'shift');
      const helpTxt = await t.page.textContent('#hpanel-shift');
      t.expect(/Field Radio/.test(helpTxt) && /6:00 PM/.test(helpTxt) && /9:30 PM/.test(helpTxt), 'Help Daily Shift documents Field Radio clock-out rules');
      await t.game('act', 'closeAll');
    },
  },
];
