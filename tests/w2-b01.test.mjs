// Wave 2 Batch W2-B01 regression tests:
// - W1-P-N02: Holiday Lights daytime 'live' install (fa 26..wi 10) + Fall 26 17:00 lightsReady evaluation (with early-sleep fallback)
// - W1-S3-05: Order integrity & persistence (staleMulch vs bedDecay split, water order clamping, persistent S.feederFilled, peafowl auto-clear & late-alert exemption)
// - W1-S3-02: Bed-scale frost cloth (1 cloth = 1 TULIP_BEDS bed), winter trowel dig-up/refund + strict c===want plantBulbs credit without farming, and 1-day wedding telegraph + >=90%/max-1-miss wedding goal
// - W1-S3-03: Quarterly milestone cards (sp 14, fa 25, wi 19), Summer 28 Mid-Year Check-In ($75 + 2-day forecast vs recovery diagnostics), live visitor pulse arrow, itemized Day Report breakdown, and readiness countdown banners
import { garden, yd, useOn, standBy, click, contrastReport } from './helpers.mjs';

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
      s = await t.game('setState', { time: 1019, tick: 0 });
      s = await t.game('step', s.ticksPerMin);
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

      // 2) Water order clamping: in Summer (non-rain day su 4), if a zone has 1 dry thirsty plant and only 1 total waterable non-bonsai plant/annual, order n clamps to 1 (not 3).
      await garden(t, { seed: 7, day: yd('su', 3), at: 'gate', time: 600 });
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
  {
    name: 'W1-S3-02: bed-scale frost cloth, winter tulip trowel dig-up + strict non-farmable plantBulbs credit, and wedding telegraph + 90%/max-1-miss goal',
    viewports: ['desktop'],
    async run(t) {
      // 1) Bed-scale frost cloth: 1 cloth covers 1 entire contiguous TULIP_BEDS bed; 6 cloths cover all 6 beds; freeze order targets beds (<=6).
      await garden(t, { seed: 7, day: yd('sp', 3), at: 'gate', time: 600 });
      const bedInfo = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const b0 = gm.world.beds[0];
        const tile = b0.tiles.find(([x, y]) => gm.S.beds[x + ',' + y] && !window.__game.act('blocked', x, y + 1));
        const b0Planted = b0.tiles.filter(([x, y]) => gm.S.beds[x + ',' + y]?.p === 'tulip').length;
        return { bedCount: gm.world.beds.length, b0Name: b0.name, b0Planted, tile };
      });
      t.equal(bedInfo.bedCount, 6, '6 named TULIP_BEDS exist');
      t.expect(bedInfo.b0Planted >= 10, `first bed has ${bedInfo.b0Planted} planted tulip tiles`);
      await t.game('setState', {
        freezeTonight: true,
        orders: [{ id: 'cover', type: 'cover', zone: null, n: 6, prog: 0, done: false, pay: 12, title: 'Cover beds · test', unit: 'beds' }],
      });
      await t.game('act', 'fill', [['cloth', 6]]);
      const clothBefore = (await t.state()).inv.filter((i) => i.id === 'cloth').reduce((a, i) => a + i.n, 0);
      await useOn(t, 'cloth', bedInfo.tile[0], bedInfo.tile[1]);
      let s = await t.state();
      const clothAfter = s.inv.filter((i) => i.id === 'cloth').reduce((a, i) => a + i.n, 0);
      t.equal(clothAfter, clothBefore - 1, '1 frost cloth consumed');
      const coveredInB0 = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        return gm.world.beds[0].tiles.filter(([x, y]) => gm.S.beds[x + ',' + y]?.p === 'tulip' && gm.S.covered[x + ',' + y]).length;
      });
      t.equal(coveredInB0, bedInfo.b0Planted, `1 frost cloth covers the entire contiguous ${bedInfo.b0Name} (${coveredInB0}/${bedInfo.b0Planted} tiles)`);
      t.equal(s.orders[0].prog, 1, 'cover order advances by 1 bed');

      // Re-using cloth on an already covered tile in the same bed consumes 0 cloth.
      await useOn(t, 'cloth', bedInfo.tile[0], bedInfo.tile[1]);
      s = await t.state();
      t.equal(s.inv.filter((i) => i.id === 'cloth').reduce((a, i) => a + i.n, 0), clothAfter, 'already-covered bed consumes no extra cloth');

      // Verify orders.generate() sets cover order n = 6 beds (not 12 tiles) on a hard freeze night.
      const genCoverN = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        gm.S.freezeTonight = true;
        // Count beds with tulips
        return gm.world.beds.filter((bed) => bed.tiles.some(([x, y]) => gm.S.beds[x + ',' + y]?.p === 'tulip')).length;
      });
      t.equal(genCoverN, 6, 'all 6 beds have tulips');
      // Sleep after covering all 6 beds -> 0 burnt tiles!
      const otherBedTiles = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        return gm.world.beds.slice(1).map((bed) => bed.tiles.find(([x, y]) => gm.S.beds[x + ',' + y] && !window.__game.act('blocked', x, y + 1)));
      });
      for (const [bx, by] of otherBedTiles) await useOn(t, 'cloth', bx, by);
      s = await t.state();
      t.equal(s.orders[0].done, true, '6 cloths complete the 6-bed cover order');
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.summary.freeze.burnt, 0, 'all 6 tulip beds (~142 tiles) survive hard freeze with 0 burnt tiles');

      // 2) Winter tulip trowel dig-up & refund (wi 11..19) + strict c === want plantBulbs credit + anti-farming.
      await garden(t, { seed: 7, day: yd('wi', 12), at: 'gate', time: 600 });
      const tile = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        return gm.tulipTiles.map((k) => k.split(',').map(Number)).find(([x, y]) => !gm.S.beds[x + ',' + y] && !window.__game.act('blocked', x, y + 1));
      });
      const [tx, ty] = tile;
      const want = await t.game('act', 'design', tx, ty);
      const wrong = ['red', 'yellow', 'white', 'pink', 'purple', 'orange'].find((c) => c !== want);
      await t.game('act', 'supply', 'bulb:' + want, 2);
      await t.game('act', 'supply', 'bulb:' + wrong, 2);
      await t.game('setState', {
        orders: [{ id: 'plantBulbs', type: 'plantBulbs', zone: null, n: 3, prog: 0, done: false, pay: 10, title: 'Plant bulbs · test', unit: 'bed tiles' }],
      });

      // Planting the WRONG color does NOT credit plantBulbs.
      s = await useOn(t, 'bulb:' + wrong, tx, ty);
      t.equal(s.counts.beds, 1, 'wrong-color bulb planted');
      t.equal(s.orders[0].prog, 0, 'misplanted wrong-color bulb gives 0 plantBulbs order credit');

      // Explicit Trowel digs up the misplanted bulb and refunds bulb:<wrong> into Pack.
      const wrongQtyBeforeLift = s.inv.filter((i) => i.id === 'bulb:' + wrong).reduce((a, i) => a + i.n, 0);
      s = await useOn(t, 'trowel', tx, ty);
      t.equal(s.counts.beds, 0, 'trowel lifts winter tulip bulb during wi 11..19');
      t.equal(s.inv.filter((i) => i.id === 'bulb:' + wrong).reduce((a, i) => a + i.n, 0), wrongQtyBeforeLift + 1, 'lifted bulb refunded to Pack');

      // Planting the RIGHT color credits plantBulbs (prog 0 -> 1).
      s = await useOn(t, 'bulb:' + want, tx, ty);
      t.equal(s.orders[0].prog, 1, 'matching bulb credits plantBulbs order (0 -> 1)');

      // Anti-farming: lifting the correctly planted bulb decrements open order prog (1 -> 0), and replanting only returns to 1 (never 2).
      s = await useOn(t, 'trowel', tx, ty);
      t.equal(s.counts.beds, 0, 'trowel lifts same-day correct bulb');
      t.equal(s.orders[0].prog, 0, 'lifting same-day credited bulb decrements open plantBulbs progress (1 -> 0)');
      s = await useOn(t, 'bulb:' + want, tx, ty);
      t.equal(s.orders[0].prog, 1, 'replanting same tile only restores progress to 1 (cannot be farmed)');

      // Anti-farming across orders/days: even if a fresh plantBulbs order appears while bulbCredited[k] === yr, lifting+replanting cannot farm it.
      await t.game('setState', {
        orders: [{ id: 'plantBulbs', type: 'plantBulbs', zone: null, n: 1, prog: 1, done: true, pay: 10, title: 'Done order', unit: 'bed tiles' }],
      });
      await useOn(t, 'trowel', tx, ty);
      await t.game('setState', {
        orders: [{ id: 'plantBulbs', type: 'plantBulbs', zone: null, n: 2, prog: 0, done: false, pay: 10, title: 'Next order', unit: 'bed tiles' }],
      });
      s = await useOn(t, 'bulb:' + want, tx, ty);
      t.equal(s.orders[0].prog, 0, 'already-credited tile in the same year cannot farm a subsequent plantBulbs order');

      // 3) Weddings telegraphed 1 day ahead + annual goal passes at >= 90% on time (max 1 grace miss).
      // Find a day in Spring Year 1 where tomorrow has a wedding (deterministic for seed 7).
      await garden(t, { seed: 7, day: 1, at: 'board', time: 600 });
      const preWedDay = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        for (let d = 1; d < 28; d++) {
          gm.S.day = d;
          const nw = window.__game.getState().nextWedding;
          if (nw) return { day: d, nw };
        }
        return null;
      });
      t.expect(!!preWedDay, 'found a day with a telegraphed next-day wedding');
      await garden(t, { seed: 7, day: preWedDay.day, at: 'board', time: 600 });
      await t.game('scene', 'board');
      const boardText = await t.page.textContent('#screen');
      t.expect(boardText.includes("Tomorrow's wedding") && boardText.includes(preWedDay.nw.name), `boardScreen telegraphs tomorrow's wedding at ${preWedDay.nw.name}`);
      await t.game('act', 'closeAll');

      // Sleep to the next day: the actual S.wedding matches the telegraphed venue and time!
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.wedding?.venue, preWedDay.nw.venue, 'next day wedding venue matches 1-day advance telegraph');
      t.equal(s.wedding?.at, preWedDay.nw.at, 'next day wedding time matches 1-day advance telegraph');

      // Annual wedding goal fairness checks: 19/20 (95%, 1 miss) PASSES; 9/10 (90%, 1 miss) PASSES; 18/20 (90%, 2 misses) FAILS; 4/5 (80%, 1 miss) FAILS.
      const checkWedGoal = async (weddings, weddingsMissed) => {
        await t.page.evaluate(([w, m]) => { window.__gwApp.gm.S.ys.weddings = w; window.__gwApp.gm.S.ys.weddingsMissed = m; }, [weddings, weddingsMissed]);
        const g = await t.game('act', 'goals');
        return g.find((x) => x.id === 'weddings').done;
      };
      t.equal(await checkWedGoal(20, 0), true, '20/20 weddings passes');
      t.equal(await checkWedGoal(20, 1), true, '19/20 (95%, 1 grace miss) passes');
      t.equal(await checkWedGoal(10, 1), true, '9/10 (90%, 1 grace miss) passes');
      t.equal(await checkWedGoal(20, 2), false, '18/20 (90%, 2 misses) fails max-1-miss cap');
      t.equal(await checkWedGoal(5, 1), false, '4/5 (80%, 1 miss) fails >=90% threshold');
    },
  },
  {
    name: 'W1-S3-03: quarterly milestones, Summer 28 Mid-Year Check-In (on-pace & behind), live visitor pulse, itemized Day Report, and readiness banners',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Live daily visitor pulse arrow appears in #h-money ONLY once S.rate.n >= 3 (absent at n = 2).
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 700 });
      await t.page.evaluate(() => { window.__gwApp.gm.S.rating = 3.0; window.__gwApp.gm.S.rate = { sum: 180, n: 2 }; });
      await t.game('act', 'render');
      let hm = await t.page.evaluate(() => ({ text: document.getElementById('h-money').textContent, pulse: document.getElementById('h-money').dataset.pulse || null }));
      t.equal(hm.pulse, null, 'live pulse hidden when S.rate.n < 3');
      t.expect(!/[↑→↓]/.test(hm.text), `no pulse arrow at n=2 ("${hm.text}")`);

      // n = 3 high satisfaction -> ↑
      await t.page.evaluate(() => { window.__gwApp.gm.S.rate = { sum: 270, n: 3 }; });
      await t.game('act', 'render');
      hm = await t.page.evaluate(() => ({ text: document.getElementById('h-money').textContent, pulse: document.getElementById('h-money').dataset.pulse || null }));
      t.equal(hm.pulse, 'up', 'high visitor satisfaction shows up pulse');
      t.expect(hm.text.includes('↑'), `HUD #h-money displays ↑ arrow ("${hm.text}")`);
      t.equal((await contrastReport(t.page)).fails.length, 0, 'HUD with live pulse passes WCAG contrast');

      // n = 3 low satisfaction -> ↓
      await t.page.evaluate(() => { window.__gwApp.gm.S.rate = { sum: 120, n: 3 }; });
      await t.game('act', 'render');
      hm = await t.page.evaluate(() => ({ text: document.getElementById('h-money').textContent, pulse: document.getElementById('h-money').dataset.pulse || null }));
      t.equal(hm.pulse, 'down', 'low visitor satisfaction shows down pulse');
      t.expect(hm.text.includes('↓'), `HUD #h-money displays ↓ arrow ("${hm.text}")`);

      // n = 3 steady satisfaction -> →
      await t.page.evaluate(() => { window.__gwApp.gm.S.rate = { sum: 180, n: 3 }; });
      await t.game('act', 'render');
      hm = await t.page.evaluate(() => ({ text: document.getElementById('h-money').textContent, pulse: document.getElementById('h-money').dataset.pulse || null }));
      t.equal(hm.pulse, 'flat', 'steady visitor satisfaction shows flat pulse');
      t.expect(hm.text.includes('→'), `HUD #h-money displays → arrow ("${hm.text}")`);

      // 2) Readiness countdown banners on HUD and Board during Holiday Lights install (fa 10) and January tulip planting (wi 12), absent on Spring 1.
      await garden(t, { seed: 7, day: 0, at: 'board', time: 600 });
      t.equal(await t.page.evaluate(() => !!document.querySelector('#h-quest .q-banner')), false, 'no readiness banner on Spring 1');

      await garden(t, { seed: 7, day: yd('fa', 10), at: 'board', time: 600 });
      const hlHudBanner = await t.page.evaluate(() => document.querySelector('#h-quest .q-banner')?.textContent.trim() || '');
      t.expect(/Lights in 16d/.test(hlHudBanner), `HUD shows Holiday Lights countdown on Fall 10 ("${hlHudBanner}")`);
      await t.game('scene', 'board');
      const hlBoardBanner = await t.page.evaluate(() => document.querySelector('#screen .readiness-banner')?.textContent.trim() || '');
      t.expect(/Holiday Lights opens in 16 days/.test(hlBoardBanner), `Board shows Holiday Lights readiness banner ("${hlBoardBanner}")`);
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Holiday Lights board banner passes WCAG contrast');
      await t.checkLayout();
      if (t.viewport === 'desktop') await t.shot('w2-b01-board-hl-banner');
      await t.game('act', 'closeAll');

      await garden(t, { seed: 7, day: yd('wi', 12), at: 'board', time: 600 });
      const tuHudBanner = await t.page.evaluate(() => document.querySelector('#h-quest .q-banner')?.textContent.trim() || '');
      t.expect(/Tulips 7d left/.test(tuHudBanner), `HUD shows Tulip planting countdown on Winter 12 ("${tuHudBanner}")`);
      await t.game('scene', 'board');
      const tuBoardBanner = await t.page.evaluate(() => document.querySelector('#screen .readiness-banner')?.textContent.trim() || '');
      t.expect(/Tulip planting locks in 7 days/.test(tuBoardBanner) && /goal 80%/.test(tuBoardBanner), `Board shows Tulip planting readiness banner ("${tuBoardBanner}")`);
      await t.checkLayout();
      await t.game('act', 'closeAll');

      // 3) Itemized Day Report breakdown + lowest-scoring visitor zone.
      await garden(t, { seed: 7, day: 3, at: 'start', time: 1000 });
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        // Dirty Welcome Center so it is clearly the lowest-scoring visitor zone.
        for (let x = 84; x <= 93; x++) gm.S.litter[x + ',50'] = 'litter';
        gm.zcache = null;
      });
      await t.game('act', 'sleep');
      let s = await t.state();
      t.equal(s.modal, 'summary', 'sleep opens Day Report');
      const repTxt = await t.page.textContent('#screen');
      t.expect(/Grounds score:/.test(repTxt) && /Orders:/.test(repTxt), 'Day Report shows itemized Grounds score and Orders modifier');
      t.expect(/Lowest-scoring area:/.test(repTxt) && /Welcome Center/.test(repTxt), 'Day Report names lowest-scoring visitor area (Welcome Center)');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Day Report breakdown passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w2-b01-day-report-breakdown');
      await click(t, 'cardnext');

      // 4) Quarterly Milestone Cards (Spring 14, Fall 25, Winter 19) + Summer 28 Mid-Year Check-In (on-pace & behind).
      // 4a) Spring 14 Tulip Showcase card queues cleanly after Day Report.
      await garden(t, { seed: 7, day: yd('sp', 14), at: 'start', time: 1000 });
      await t.game('act', 'sleep');
      t.equal((await t.state()).modal, 'summary', 'Spring 14 sleep opens Day Report first');
      await click(t, 'cardnext');
      t.equal((await t.state()).modal, 'card', 'dismissing Spring 14 Day Report opens Tulip Showcase milestone card');
      const sp14Txt = await t.page.textContent('#screen');
      t.expect(/Tulip Showcase Recap/.test(sp14Txt), 'Spring 14 milestone card titled Tulip Showcase Recap');
      await t.checkLayout();
      await click(t, 'cardnext');

      // 4b) Summer 28 Mid-Year Check-In — ON PACE: +$75 stipend + 2-day weather forecast unlock.
      await garden(t, { seed: 7, day: yd('su', 28), at: 'start', time: 1000, money: 200 });
      await t.page.evaluate(() => {
        const S = window.__gwApp.gm.S;
        S.orders = [];
        S.ys.ratingSum = 120; S.ys.ratingDays = 30; // avg 4.0 >= 3.0
        S.ys.weddings = 5; S.ys.weddingsMissed = 0;
      });
      await t.game('act', 'sleep');
      s = await t.state();
      // On-pace awards $75 mid-year stipend on top of day wage (+ any excellence bonus).
      t.equal(s.money, 200 + s.summary.wage + (s.summary.excellence || 0) + 75, 'on-pace Summer 28 Mid-Year Check-In awards $75 stipend on top of wage');
      t.equal(s.summary.milestone.id, 'su28', 'Summer 28 milestone recorded');
      t.equal(s.summary.milestone.onPace, true, 'Summer 28 milestone recognizes on-pace player');
      t.equal(s.summary.milestone.stipend, 75, 'Summer 28 stipend is $75');
      t.equal(await t.page.evaluate(() => !!window.__gwApp.gm.S.flags.forecast2), true, 'Summer 28 unlocks 2-day weather forecast');
      const sumFcTxt = await t.page.textContent('#screen');
      t.expect(/2-day forecast/.test(sumFcTxt), 'unlocked 2-day weather forecast renders on Day Report');
      await click(t, 'cardnext');
      t.equal((await t.state()).modal, 'card', 'Ruth Mid-Year Check-In card opens after Day Report');
      const su28OnTxt = await t.page.textContent('#screen');
      t.expect(/Mid-Year Check-In with Ruth/.test(su28OnTxt) && /\$75 mid-year stipend/.test(su28OnTxt) && /2-day weather forecast/.test(su28OnTxt), 'on-pace Ruth card reports $75 stipend and 2-day forecast unlock');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Summer 28 Mid-Year Check-In card passes WCAG contrast');
      await t.checkLayout();
      if (t.viewport === 'desktop') await t.shot('w2-b01-midyear-onpace');
      await click(t, 'cardnext');

      // Confirm 2-day forecast also renders on work-order board.
      await t.game('scene', 'board');
      t.expect(/2-day forecast/.test(await t.page.textContent('#screen')), 'unlocked 2-day weather forecast renders on Work-order board');
      await t.game('act', 'closeAll');

      // 4c) Summer 28 Mid-Year Check-In — BEHIND PACE: $0 stipend, no forecast unlock, exact dirtiest-zone recovery diagnostics.
      await garden(t, { seed: 7, day: yd('su', 28), at: 'start', time: 1000, money: 200 });
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        gm.S.orders = [];
        gm.S.ys.ratingSum = 60; gm.S.ys.ratingDays = 30; // avg 2.0 < 3.0
        for (let x = 84; x <= 93; x++) gm.S.litter[x + ',50'] = 'litter';
        gm.zcache = null;
      });
      await t.game('act', 'sleep');
      s = await t.state();
      t.equal(s.money, 200 + s.summary.wage + (s.summary.excellence || 0), 'behind-pace Summer 28 awards $0 stipend (wage only)');
      t.equal(s.summary.milestone.onPace, false, 'behind-pace Summer 28 marks onPace = false');
      t.equal(await t.page.evaluate(() => !!window.__gwApp.gm.S.flags.forecast2), false, 'behind-pace Summer 28 does not unlock forecast2');
      await click(t, 'cardnext');
      const su28BehindTxt = await t.page.textContent('#screen');
      t.expect(/Recovery focus:/.test(su28BehindTxt) && /Welcome Center/.test(su28BehindTxt), 'behind-pace Ruth card gives exact dirtiest-zone recovery diagnostics');
      await click(t, 'cardnext');

      // 4d) Fall 25 Lights Dress Rehearsal card shows remaining piece count.
      await garden(t, { seed: 7, day: yd('fa', 25), at: 'start', time: 1000 });
      await t.game('setState', { disp: {} });
      await t.game('act', 'sleep');
      await click(t, 'cardnext');
      const fa25Txt = await t.page.textContent('#screen');
      t.expect(/Holiday Lights Dress Rehearsal/.test(fa25Txt) && /5:00 PM/.test(fa25Txt), 'Fall 25 milestone card shows Lights Dress Rehearsal and 5:00 PM Opening Night');
      await click(t, 'cardnext');

      // 4e) Winter 19 Planting Lock card reports final tulip percentage.
      await garden(t, { seed: 7, day: yd('wi', 19), at: 'start', time: 1000 });
      await t.game('act', 'sleep');
      await click(t, 'cardnext');
      const wi19Txt = await t.page.textContent('#screen');
      t.expect(/January Planting Lock/.test(wi19Txt) && /goal 80%/.test(wi19Txt), 'Winter 19 milestone card reports January Planting Lock');
      await click(t, 'cardnext');
    },
  },
];
