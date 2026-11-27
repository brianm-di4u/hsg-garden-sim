// Wave 2 Batch W2-B01 regression tests:
// - W1-P-N02: Holiday Lights daytime 'live' install (fa 26..wi 10) + Fall 26 17:00 lightsReady evaluation (with early-sleep fallback)
// - W1-S3-05: Order integrity & persistence (staleMulch vs bedDecay split, water order clamping, persistent S.feederFilled, peafowl auto-clear & late-alert exemption)
import { garden, yd, useOn, standBy, click } from './helpers.mjs';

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
  {
    name: 'W1-S3-05: staleMulch vs bedDecay split, water order clamp, persistent S.feederFilled, and peafowl auto-clear + late-alert exemption',
    viewports: ['desktop'],
    async run(t) {
      // 1) Conflated stale-mulch fix: freshly mulched beds with spent tulips have bedDecay > 0, staleMulch === 0, and generate NO mulch order.
      await garden(t, { seed: 7, day: yd('sp', 18), at: 'gate', time: 600 });
      const mulchCheck = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const S = gm.S;
        // Mark every bed tile freshly mulched today, and plant spent tulips in all tulip beds.
        for (const k of gm.bedTiles) S.mulch[k] = S.day;
        S.beds = {};
        for (const k of gm.tulipTiles) S.beds[k] = { p: 'tulip', c: 'red', ok: true };
        gm.zcache = null;
        // Advance one day so orders.generate() runs on the freshly mulched spent-tulip state.
        const pre = window.__gwApp.gm;
        return { bedCount: Object.keys(S.beds).length };
      });
      t.expect(mulchCheck.bedCount > 20, `seeded ${mulchCheck.bedCount} spent tulip tiles`);
      // Inspect zoneStats directly via sleep + next morning orders (all beds still freshly mulched: age === 1 <= 60).
      await t.game('act', 'sleepSkip');
      const freshStats = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        // Force beds back to spent tulips if crew didn't clear them (sp 19 is still spent) and check stats + orders.
        gm.zcache = null;
        const z = window.__game.act('zones');
        const hasMulchOrder = gm.S.orders.some((o) => o.type === 'mulch');
        return { hasMulchOrder, zLen: z.length };
      });
      t.equal(freshStats.hasMulchOrder, false, 'freshly mulched zones with spent beds do NOT generate an unsolvable mulch order');

      // 2) Water order clamping: in Summer, if a zone has 1 dry thirsty plant and only 1 total waterable non-bonsai plant/annual, order n clamps to 1 (not 3).
      await garden(t, { seed: 7, day: yd('su', 5), at: 'gate', time: 600 });
      const waterRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const S = gm.S;
        // Clear annuals and remove all thirsty non-bonsai plants except 1 dry thirsty plant in a visitor zone.
        S.beds = {};
        let kept = null, keptZone = null;
        for (const [k, o] of Object.entries(S.objs)) {
          if (o.t !== 'plant') continue;
          const [x, y] = k.split(',').map(Number);
          const zid = gm.world.zoneId(x, y);
          if (o.k === 'hydrangea' || o.k === 'rose' || o.k === 'daylily') {
            if (!kept && !['woods', 'hixson', 'parking', 'yard'].includes(zid)) { kept = k; keptZone = zid; o.hp = 20; }
            else delete S.objs[k];
          } else {
            o.hp = 100;
          }
        }
        // Keep everything else clean so water order makes the morning board.
        S.litter = {}; S.weeds = {}; S.leaves = {}; S.grass = {};
        for (const k of gm.bedTiles) S.mulch[k] = S.day;
        S.feedersDay = S.day;
        S.fairy = 'su1';
        gm.zcache = null;
        return { kept, keptZone };
      });
      t.expect(!!waterRes.kept, `kept exactly 1 dry thirsty plant in visitor zone (${waterRes.keptZone})`);
      await t.game('act', 'sleepSkip');
      const wo = (await t.state()).orders.find((o) => o.type === 'water');
      t.expect(!!wo, 'summer dry plant generates a water order');
      t.equal(wo && wo.n, 1, `water order clamps to actual waterable targets (1, not dry+2=3; got ${wo?.n})`);

      // 3) Birdsong feeders: block duplicate same-day fills, persist S.feederFilled across save/reload, and require all 4 distinct feeders.
      await garden(t, { seed: 7, day: 10, at: 'hixson', time: 600 });
      await t.game('act', 'fill', [['seed', 6]]);
      await t.game('setState', {
        orders: [{ id: 'feeders:hixson', type: 'feeders', zone: 'hixson', n: 4, prog: 0, done: false, pay: 6, title: 'Fill feeders · test', unit: 'feeders' }],
      });
      const feeders = await t.page.evaluate(() => window.__gwApp.gm.feeders.map((f) => ({ x: f.x, y: f.y })));
      t.equal(feeders.length, 4, '4 Birdsong Trail feeders exist');
      const f0 = feeders[0];
      await standBy(t, f0.x, f0.y);
      await t.game('act', 'interact');
      let s = await t.state();
      const seedsAfter1 = s.inv.filter((i) => i.id === 'seed').reduce((a, i) => a + i.n, 0);
      t.equal(seedsAfter1, 5, 'filling feeder #1 consumes 1 bird seed');
      t.equal(s.orders[0].prog, 1, 'feeder #1 advances feeders order to 1/4');

      // Second interact on the SAME feeder today must NOT consume seed or advance progress.
      await t.game('act', 'interact');
      s = await t.state();
      const seedsAfterDup = s.inv.filter((i) => i.id === 'seed').reduce((a, i) => a + i.n, 0);
      t.equal(seedsAfterDup, 5, 'duplicate same-day fill on feeder #1 does NOT consume seed');
      t.equal(s.orders[0].prog, 1, 'duplicate same-day fill does NOT advance order past 1/4');

      // Save + reload + continue: feeder #1 stays filled (persisted in S.feederFilled) and still rejects duplicate fill!
      t.equal(await t.game('act', 'save'), true, 'saved game with feederFilled');
      await t.reload();
      await click(t, 'continue');
      const persisted = await t.page.evaluate(([x, y]) => window.__gwApp.gm.S.feederFilled?.[x + ',' + y], [f0.x, f0.y]);
      t.equal(persisted, 10, 'S.feederFilled persists across save and reload');
      await standBy(t, f0.x, f0.y);
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.orders[0].prog, 1, 'after reload, feeder #1 still blocks duplicate same-day fill');

      // Filling the remaining 3 distinct feeders completes the order and updates S.feedersDay.
      for (const f of feeders.slice(1)) {
        await standBy(t, f.x, f.y);
        await t.game('act', 'interact');
      }
      s = await t.state();
      t.equal(s.orders[0].done, true, 'filling all 4 distinct feeders completes the order');
      t.equal(await t.page.evaluate(() => window.__gwApp.gm.S.feedersDay), 10, 'S.feedersDay updates once all 4 distinct feeders are filled');

      // Backward compatibility (CD-WF0-05): old save without feederFilled loads cleanly with {}.
      const raw = await t.game('act', 'rawSave');
      const oldSave = JSON.parse(raw);
      delete oldSave.state.feederFilled;
      t.equal(await t.game('act', 'loadRaw', JSON.stringify(oldSave)), true, 'legacy save missing feederFilled loads cleanly');
      t.equal(await t.page.evaluate(() => typeof window.__gwApp.gm.S.feederFilled === 'object' && window.__gwApp.gm.S.feederFilled !== null), true, 'legacy save initializes S.feederFilled = {}');

      // 4) Peafowl auto-clear when exiting beds naturally + late-alert (<=30 min before clock-out) penalty exemption.
      await garden(t, { seed: 7, day: yd('sp', 3), time: 620, at: 'gate' });
      const bed = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => gm.S.beds[kk]);
        const [x, y] = k.split(',').map(Number);
        const b = gm.S.peafowl[0];
        b.x = x + 0.5; b.y = y + 0.9; b.mode = 'peck'; b.t = 999;
        return [x, y];
      });
      s = await t.game('step', 3);
      t.expect(s.orders.some((o) => o.type === 'peafowl'), 'George entering tulip bed creates peafowl shoo order');
      t.equal(await t.page.evaluate(() => !!window.__gwApp.gm.S.peafowlInBeds.george), true, 'S.peafowlInBeds.george set to true');

      // Move George out of tulip beds naturally -> peafowlTick clears flag and retires the undone order.
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const p = gm.world.places.welcomeFront;
        const b = gm.S.peafowl[0];
        b.x = p.x + 0.5; b.y = p.y + 0.9; b.mode = 'peck'; b.t = 999;
      });
      s = await t.game('step', 3);
      t.equal(await t.page.evaluate(() => !!window.__gwApp.gm.S.peafowlInBeds.george), false, 'S.peafowlInBeds.george auto-clears on natural exit');
      t.equal(s.orders.some((o) => o.type === 'peafowl' && !o.done), false, 'undone peafowl shoo order is retired when bird exits naturally');

      // Late alert exemption: spawned 15 min before clock-out does NOT penalize rating, whereas >30 min DOES penalize.
      const runSleepRating = async (spawnedAt) => {
        await garden(t, { seed: 7, day: yd('sp', 3), time: 1080, at: 'start' });
        await t.page.evaluate((sp) => {
          const S = window.__gwApp.gm.S;
          S.visitors = [{ id: 1, sat: 700, n: 10, saw: 0 }, { id: 2, sat: 700, n: 10, saw: 0 }, { id: 3, sat: 700, n: 10, saw: 0 }];
          S.orders = sp == null ? [] : [
            { id: 'peafowl:george:' + sp, type: 'peafowl', zone: null, n: 1, prog: 0, done: false, pay: 6, title: 'Shoo George', unit: 'bird', bird: 'george', spawnedAt: sp },
            { id: 'peafowl:hen1:' + sp, type: 'peafowl', zone: null, n: 1, prog: 0, done: false, pay: 6, title: 'Shoo hen1', unit: 'bird', bird: 'hen1', spawnedAt: sp },
            { id: 'peafowl:hen2:' + sp, type: 'peafowl', zone: null, n: 1, prog: 0, done: false, pay: 6, title: 'Shoo hen2', unit: 'bird', bird: 'hen2', spawnedAt: sp },
          ];
        }, spawnedAt);
        await t.game('act', 'sleepSkip');
        return (await t.state()).summary.rating;
      };
      const rBase = await runSleepRating(null);
      const rLate = await runSleepRating(1065); // 15 min before 1080 (<= 30 min -> exempt)
      const rEarly = await runSleepRating(1000); // 80 min before 1080 (> 30 min -> penalized)
      t.equal(rLate, rBase, `late peafowl alerts within 30 min of clock-out incur zero rating penalty (${rLate} === ${rBase})`);
      t.expect(rEarly < rBase, `earlier unshooed peafowl alerts still penalize rating (${rEarly} < ${rBase})`);
    },
  },
];
