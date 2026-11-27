// Wave 2 Batch W2-B01 regression tests:
// - W1-P-N02: Holiday Lights daytime 'live' install (fa 26..wi 10) + Fall 26 17:00 lightsReady evaluation (with early-sleep fallback)
import { garden, yd, useOn } from './helpers.mjs';

export const tests = [
  {
    name: 'W1-P-N02: Fall 26 daytime pickup, placement, wrapping, testing, 17:00 evaluation, live-window recovery, and early-sleep fallback',
    viewports: ['desktop'],
    async run(t) {
      // 1) Sleeping at the end of Fall 25 does NOT prematurely grade Holiday Lights at Fall 26 06:00 AM.
      await garden(t, { seed: 7, day: yd('fa', 25), at: 'storage', time: 960 });
      await t.game('setState', { disp: {} });
      await t.game('act', 'sleepSkip');
      let s = await t.state();
      t.equal(s.doy, yd('fa', 26), 'advanced to Fall 26 (Opening Day)');
      t.equal(s.ys.lightsChecked, false, 'Fall 25 sleep does NOT prematurely lock ys.lightsChecked at 06:00 AM');
      t.equal(s.ys.lightsReady, false, 'ys.lightsReady remains false before 17:00 check');
      t.expect(s.orders.some((o) => o.type === 'install'), 'Fall 26 morning board still lists urgent install order when pieces remain');

      // 2) On Fall 26 daytime (10:00 AM), leave 1 normal piece + 1 wrap tree unplaced and mark all other hl markers ok.
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'storage', time: 600 });
      const markers = await t.game('act', 'markers');
      const hlMarkers = markers.filter((m) => m.show === 'hl');
      const onePiece = hlMarkers.find((m) => !m.wrap);
      const oneWrap = hlMarkers.find((m) => m.wrap);
      const almostAll = {};
      for (const m of hlMarkers) {
        if (m.id !== onePiece.id && m.id !== oneWrap.id) almostAll[m.id] = { st: 'ok' };
      }
      await t.game('setState', { disp: almostAll });

      // Pickup from Lights Storage succeeds on Fall 26 daytime.
      const taken = await t.game('act', 'storageTake');
      t.equal(taken, 1, `Fall 26 daytime storageTake hands out remaining piece (got ${taken})`);
      s = await t.state();
      t.expect(s.inv.some((i) => i.id === onePiece.item), `inventory received ${onePiece.item}`);

      // Place remaining piece on Fall 26 daytime.
      await useOn(t, onePiece.item, onePiece.x, onePiece.y);
      let stPiece = (await t.game('act', 'markers')).find((m) => m.id === onePiece.id).st;
      t.equal(stPiece, 'set', 'Fall 26 daytime places remaining hl piece as set');

      // Test (and repair if dead strand) the placed piece to ok.
      await useOn(t, 'reel', onePiece.x, onePiece.y);
      stPiece = (await t.game('act', 'markers')).find((m) => m.id === onePiece.id).st;
      if (stPiece === 'dark') {
        await t.game('act', 'useAt', onePiece.x, onePiece.y);
        stPiece = (await t.game('act', 'markers')).find((m) => m.id === onePiece.id).st;
      }
      t.equal(stPiece, 'ok', 'Fall 26 daytime tests/repairs placed piece to ok');

      // Wrap remaining tree on Fall 26 daytime and test/repair it to ok.
      await useOn(t, 'reel', oneWrap.x, oneWrap.y);
      let stWrap = (await t.game('act', 'markers')).find((m) => m.id === oneWrap.id).st;
      t.equal(stWrap, 'set', 'Fall 26 daytime wraps remaining tree as set');
      await t.game('act', 'useAt', oneWrap.x, oneWrap.y);
      stWrap = (await t.game('act', 'markers')).find((m) => m.id === oneWrap.id).st;
      if (stWrap === 'dark') {
        await t.game('act', 'useAt', oneWrap.x, oneWrap.y);
        stWrap = (await t.game('act', 'markers')).find((m) => m.id === oneWrap.id).st;
      }
      t.equal(stWrap, 'ok', 'Fall 26 daytime tests/repairs wrapped tree to ok');

      // Before 17:00, lightsChecked is still false; stepping across 17:00 grades lightsReady = true (100%).
      t.equal((await t.state()).ys.lightsChecked, false, 'lightsChecked stays false before 17:00 on Fall 26');
      await t.game('setState', { time: 1019, tick: 0 });
      s = await t.game('step', 12);
      t.equal(s.time, 1020, 'stepped to Fall 26 17:00');
      t.equal(s.ys.lightsChecked, true, 'Fall 26 17:00 triggers lightsChecked');
      t.equal(s.ys.lightsPct, 100, 'Fall 26 17:00 records 100% readiness after daytime sprint');
      t.equal(s.ys.lightsReady, true, 'Fall 26 17:00 passes lightsReady');

      // 3) After 17:00 on an open Holiday Lights evening, storage pickup & new placement/wrapping are blocked until daytime.
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'storage', time: 1050 });
      await t.game('setState', { disp: almostAll });
      t.equal(await t.game('act', 'storageTake'), 0, 'evening open-gate hours (>=17:00) do not hand out install pieces');
      await t.game('act', 'fill', [[onePiece.item, 1]]);
      await useOn(t, onePiece.item, onePiece.x, onePiece.y);
      t.equal((await t.game('act', 'markers')).find((m) => m.id === onePiece.id).st, null, 'evening open-gate hours block new placement');
      await useOn(t, 'reel', oneWrap.x, oneWrap.y);
      t.equal((await t.game('act', 'markers')).find((m) => m.id === oneWrap.id).st, null, 'evening open-gate hours block new tree wrapping');

      // 4) Cozy daytime recovery across the full live window (e.g. Winter 2 daytime): pickup, placement, wrapping work.
      await garden(t, { seed: 7, day: yd('wi', 2), at: 'storage', time: 600 });
      await t.game('setState', { disp: almostAll });
      t.equal(await t.game('act', 'storageTake'), 1, 'Winter 2 daytime (live window) allows recovery pickup');
      await useOn(t, onePiece.item, onePiece.x, onePiece.y);
      t.equal((await t.game('act', 'markers')).find((m) => m.id === onePiece.id).st, 'set', 'Winter 2 daytime allows recovery placement');
      await useOn(t, 'reel', oneWrap.x, oneWrap.y);
      t.equal((await t.game('act', 'markers')).find((m) => m.id === oneWrap.id).st, 'set', 'Winter 2 daytime allows recovery tree wrapping');

      // 5) Early-sleep fallback: clocking out on Fall 26 before 17:00 still evaluates lightsChecked/lightsReady.
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'start', time: 800 });
      await t.game('setState', { disp: almostAll });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.ys.lightsChecked, true, 'early sleep on Fall 26 runs lightsChecked fallback');
      t.equal(s.ys.lightsReady, false, 'early sleep with 2 missing pieces records lightsReady = false');
      t.expect(s.ys.lightsPct > 90 && s.ys.lightsPct < 100, `early sleep records accurate lightsPct (${s.ys.lightsPct}%)`);
    },
  },
];
