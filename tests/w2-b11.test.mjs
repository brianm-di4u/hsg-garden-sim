// Wave 2 Batch W2-B11 regression tests:
// - W1-S4-01: Cross-system botanical, 6 crew 3-heart perks, and almanac tour-insight synergies
import { garden, yd, standBy, useOn, click } from './helpers.mjs';

export const tests = [
  {
    name: 'W1-S4-01: fresh mulch weed/drying reduction, o.pry +25% bloom weight, 6 crew 3-heart perks, and almanac +2/+4/+6 visitor satisfaction',
    viewports: ['desktop'],
    async run(t) {
      // 1) Fresh mulch (age <= 40) halves bed weed spawn & reduces summer bed/annual drying by 50%.
      await garden(t, { seed: 7, day: yd('su', 3), at: 'gate', time: 600 });
      const mulchRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        const sample = (fresh) => {
          S.day = 30; S.weather = 'clear'; S.weeds = {}; S.watered = {};
          for (const k of gm.bedTiles) S.mulch[k] = fresh ? 20 : -100; // age 10 vs 130
          // Seed 100 summer annuals on beds and a bed shrub to measure drying.
          S.beds = {};
          const annualKeys = gm.tulipTiles.slice(0, 100);
          for (const k of annualKeys) S.beds[k] = { p: 'annual', c: 0, dry: false };
          const bedShrub = Object.entries(S.objs).find(([k, o]) => o.t === 'plant' && (o.k === 'hydrangea' || o.k === 'rose' || o.k === 'daylily') && gm.world.g[+k.split(',')[1] * 120 + +k.split(',')[0]] === 15);
          if (bedShrub) bedShrub[1].hp = 80;
          // Run 5 deterministic summer nights for weed spawn + 1 night for drying.
          let weedsSpawned = 0, firstDry = 0, shrubHpAfter = 80;
          for (let i = 0; i < 5; i++) {
            S.day = 30 + i; S.weather = 'clear'; S.weeds = {}; S.watered = {};
            if (i === 0) {
              for (const k of annualKeys) S.beds[k] = { p: 'annual', c: 0, dry: false };
              if (bedShrub) bedShrub[1].hp = 80;
            }
            window.__game.act('sleepSkip');
            weedsSpawned += Object.keys(gm.S.weeds).length;
            if (i === 0) {
              firstDry = annualKeys.filter((k) => gm.S.beds[k]?.dry).length;
              shrubHpAfter = bedShrub ? gm.S.objs[bedShrub[0]]?.hp : null;
            }
          }
          return { weedsSpawned, firstDry, shrubHpAfter, hasShrub: !!bedShrub };
        };
        const stale = sample(false);
        const fresh = sample(true);
        return { stale, fresh };
      });
      t.expect(mulchRes.fresh.weedsSpawned < mulchRes.stale.weedsSpawned * 0.72,
        `fresh mulch halves bed weed spawn (fresh ${mulchRes.fresh.weedsSpawned} vs stale ${mulchRes.stale.weedsSpawned})`);
      t.expect(mulchRes.fresh.firstDry < mulchRes.stale.firstDry * 0.72 && mulchRes.fresh.firstDry > 20,
        `fresh mulch reduces summer annual drying by ~50% (fresh ${mulchRes.fresh.firstDry}/100 vs stale ${mulchRes.stale.firstDry}/100)`);
      if (mulchRes.fresh.hasShrub) {
        t.equal(mulchRes.stale.shrubHpAfter, 74, 'stale-mulch bed shrub loses 6 hp overnight');
        t.equal(mulchRes.fresh.shrubHpAfter, 77, 'fresh-mulch bed shrub loses 3 hp overnight (50% reduction)');
      }

      // 2) In-window pruning (o.pry) grants +25% next-season bloom weight in zoneStats().
      await garden(t, { seed: 7, day: 112 + yd('sp', 14), at: 'gate', time: 600 }); // Year 2 Spring 14 (azalea bloom window)
      const pruneBloom = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        // Isolate Welcome Center (zone 3) with exactly 4 azaleas and no tulip beds so bloomScore stays unsaturated (<100).
        S.beds = {};
        const keep = [];
        for (const [k, o] of Object.entries(S.objs)) {
          const [x, y] = k.split(',').map(Number);
          if (gm.world.zone[y * 120 + x] === 3 && (o.t === 'plant' || o.t === 'tree')) delete S.objs[k];
        }
        for (let i = 0; i < 4; i++) {
          const k = `${86 + i},52`;
          S.objs[k] = { t: 'plant', k: 'azalea', c: 0, hp: 100 };
          keep.push(k);
        }
        // Add 24 non-blooming conifers in zone 3 so denominator = plants*0.25 = 7 -> 4/7=57% vs 5/7=71%.
        for (let i = 0; i < 24; i++) {
          S.objs[`${79 + (i % 6)},${46 + Math.floor(i / 6)}`] = { t: 'plant', k: 'conifer', c: 0, hp: 100 };
        }
        gm.zcache = null;
        const before = window.__game.act('zones')[3].score;
        const zBefore = (() => { gm.zcache = null; return gm.zcache; })();
        // Now mark all 4 azaleas pruned in-window in Year 1 (pry = 1).
        for (const k of keep) S.objs[k].pry = 1;
        gm.zcache = null;
        const after = window.__game.act('zones')[3].score;
        return { before, after };
      });
      t.expect(pruneBloom.after > pruneBloom.before,
        `o.pry from Year 1 boosts Year 2 azalea zone bloom score (${pruneBloom.before} -> ${pruneBloom.after})`);

      // 3) Bev 3-heart perk: +15% overnight volunteer tidying (deterministic comparison on identical mess).
      await garden(t, { seed: 7, day: 5, at: 'gate', time: 600 });
      const bevRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        const runNight = (pts) => {
          S.day = 5; S.weather = 'clear'; S.npcs.bev.pts = pts;
          S.litter = {}; S.weeds = {}; S.leaves = {};
          for (let i = 0; i < 80; i++) S.litter[`${40 + (i % 20)},${40 + Math.floor(i / 20)}`] = 'litter';
          for (let i = 0; i < 80; i++) S.weeds[`${60 + (i % 20)},${51 + Math.floor(i / 20)}`] = 1;
          window.__game.act('sleepSkip');
          return { litterLeft: Object.keys(S.litter).length, weedsLeft: Object.keys(S.weeds).length, bevVol: S.summary.bevVol || 0 };
        };
        return { base: runNight(0), perk: runNight(60) };
      });
      t.expect(bevRes.perk.litterLeft < bevRes.base.litterLeft && bevRes.perk.weedsLeft < bevRes.base.weedsLeft && bevRes.perk.bevVol > 0,
        `Bev 3-heart perk clears noticeably more mess overnight (litter ${bevRes.base.litterLeft}->${bevRes.perk.litterLeft}, weeds ${bevRes.base.weedsLeft}->${bevRes.perk.weedsLeft}, bevVol=${bevRes.perk.bevVol})`);

      // 4) Dale 3-heart perk: -40% overnight Holiday Lights faults & nightly cap <= 3.
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'lawnEast', time: 1100 });
      const daleRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        const hlIds = gm.world.markers.filter((m) => m.show === 'hl').map((m) => m.id);
        const measure = (pts) => {
          let totalDark = 0, maxDark = 0;
          for (let off = 0; off < 10; off++) {
            S.day = 81 + off; S.weather = 'storm'; S.npcs.dale.pts = pts;
            S.disp = {}; for (const id of hlIds) S.disp[id] = { st: 'ok' };
            window.__game.act('sleepSkip');
            const d = S.summary.dark || 0;
            totalDark += d; if (d > maxDark) maxDark = d;
          }
          return { totalDark, maxDark };
        };
        return { base: measure(0), perk: measure(60) };
      });
      t.expect(daleRes.perk.maxDark <= 3, `Dale 3-heart caps nightly HL faults <= 3 (max=${daleRes.perk.maxDark})`);
      t.expect(daleRes.perk.totalDark < daleRes.base.totalDark, `Dale 3-heart reduces HL faults (${daleRes.base.totalDark} -> ${daleRes.perk.totalDark})`);

      // 5) Ruth 3-heart perk: exposes dirtiest visitor zone hotspot & highlights it in Journal -> Garden tab.
      await garden(t, { seed: 7, day: 5, at: 'gate', time: 600 });
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        for (let x = 84; x <= 93; x++) gm.S.litter[x + ',50'] = 'litter';
        gm.zcache = null;
      });
      t.equal((await t.state()).ruthHotspot, null, 'Ruth hotspot hidden below 3 hearts');
      await t.game('setState', { npcs: { ruth: { pts: 60 } } });
      let s = await t.state();
      t.equal(s.ruthHotspot?.id, 'welcome', 'Ruth 3-heart perk identifies Welcome Center as dirtiest visitor zone');
      await t.game('scene', 'journal');
      await click(t, 'jtab', 'garden');
      const gardenTxt = await t.page.textContent('#screen');
      t.expect(/Ruth's hotspot pin:/.test(gardenTxt) && /Welcome Center/.test(gardenTxt), 'Journal Garden tab displays Ruth 3-heart hotspot pin');
      await t.game('act', 'closeAll');

      // 6) Opal 3-heart perk: instant zone name on George tulip-bed raids.
      await garden(t, { seed: 7, day: yd('sp', 3), time: 620, at: 'gate' });
      await t.game('setState', { npcs: { opal: { pts: 60 } } });
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => gm.S.beds[kk]);
        const [x, y] = k.split(',').map(Number);
        const b = gm.S.peafowl[0];
        b.x = x + 0.5; b.y = y + 0.9; b.mode = 'peck'; b.t = 999;
      });
      s = await t.game('step', 3);
      t.expect(s.toasts.some((x) => /Opal radios:.*Welcome Center/i.test(x)), `Opal 3-heart radios exact zone name on George raid (toasts: ${JSON.stringify(s.toasts)})`);
      t.expect(s.orders.some((o) => o.type === 'peafowl' && /Welcome Center/.test(o.title)), 'Opal 3-heart tags peafowl shoo order with zone name');

      // 7) Mariana 3-heart perk: proactive morning heads-up toast on day before wedding (and +5 min scramble grace verified in W1-S4-02).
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
      await garden(t, { seed: 7, day: preWedDay.day - 1, at: 'board', time: 1000 });
      await t.game('setState', { npcs: { mariana: { pts: 60 } } });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.expect(s.toasts.some((x) => /Mariana heads-up: wedding tomorrow/i.test(x) && x.includes(preWedDay.nw.name)),
        `Mariana 3-heart emits proactive morning toast for tomorrow's wedding at ${preWedDay.nw.name}`);

      // 8) Almanac tour-insight satisfaction bonus: +0 / +2 / +4 / +6 at 0 / 15 / 30 / 42 facts.
      await garden(t, { seed: 7, day: 5, at: 'start', time: 1000 });
      const almRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        const measure = (count) => {
          S.almanac = Array.from({ length: count }, (_, i) => 'f-' + i);
          S.visitors = [{ id: 1, sat: 700, n: 10, saw: 0 }, { id: 2, sat: 700, n: 10, saw: 0 }, { id: 3, sat: 700, n: 10, saw: 0 }];
          S.orders = []; S.rate = { sum: 0, n: 0 }; S.rateBonus = 0;
          const b = window.__game.getState().almanacBonus;
          window.__game.act('sleepSkip');
          return { bonus: b, visitorAvg: S.summary.breakdown.visitorAvg, almanacBreakdown: S.summary.breakdown.almanacBonus };
        };
        return { n0: measure(0), n15: measure(15), n30: measure(30), n42: measure(42) };
      });
      t.equal(almRes.n0, { bonus: 0, visitorAvg: 70, almanacBreakdown: 0 }, '0 facts = +0 visitor satisfaction (avg 70)');
      t.equal(almRes.n15, { bonus: 2, visitorAvg: 72, almanacBreakdown: 2 }, '15 facts = +2 visitor satisfaction (avg 72)');
      t.equal(almRes.n30, { bonus: 4, visitorAvg: 74, almanacBreakdown: 4 }, '30 facts = +4 visitor satisfaction (avg 74)');
      t.equal(almRes.n42, { bonus: 6, visitorAvg: 76, almanacBreakdown: 6 }, '42 facts = +6 visitor satisfaction (avg 76)');
    },
  },
  {
    name: 'W1-S4-02: burnt-tulip trowel deadheading, Just in Time wedding rescue (15m / 20m Mariana), Fuse-Box Rescue, George photo-op, and once/day +5 bench rest',
    viewports: ['desktop'],
    async run(t) {
      // 1) Freeze-burnt tulip trowel deadheading salvages 50% bloom score and clears stale/bedDecay penalty.
      await garden(t, { seed: 7, day: yd('sp', 5), at: 'gate', time: 620 });
      const burntRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        // Clear other zone-3 flora/beds and place 12 tulip tiles in Welcome Center (zone 3) so bloom/tidy shifts cleanly.
        for (const [k, o] of Object.entries(S.objs)) {
          const [x, y] = k.split(',').map(Number);
          if (gm.world.zone[y * 120 + x] === 3 && (o.t === 'plant' || o.t === 'tree')) delete S.objs[k];
        }
        S.beds = {}; S.weeds = {}; S.litter = {}; S.leaves = {};
        for (const k of gm.bedTiles) S.mulch[k] = S.day;
        const bed0 = gm.world.beds[0].tiles.slice(0, 12);
        for (const [x, y] of bed0) S.beds[x + ',' + y] = { p: 'tulip', c: 'red', ok: true, dmg: 1 };
        gm.zcache = null;
        const before = window.__game.act('zones')[3];
        return { tile: bed0[0], all: bed0, before };
      });
      await standBy(t, burntRes.tile[0], burntRes.tile[1]);
      await t.game('act', 'selectItem', 'trowel');
      t.expect(/Deadhead burnt tulips/i.test(await t.game('act', 'describe')), 'burnt tulip tile prompts trowel deadheading');
      for (const [tx, ty] of burntRes.all) await useOn(t, 'trowel', tx, ty);
      const afterSalvage = await t.page.evaluate((all) => {
        const gm = window.__gwApp.gm, S = gm.S;
        const allSalvaged = all.every(([x, y]) => S.beds[x + ',' + y]?.salvaged === 1);
        gm.zcache = null;
        const z = window.__game.act('zones')[3];
        return { allSalvaged, z };
      }, burntRes.all);
      t.equal(afterSalvage.allSalvaged, true, 'trowel deadheading marks burnt tulips salvaged without deleting them');
      t.expect(afterSalvage.z.tidy > burntRes.before.tidy, `deadheading clears burnt stale penalty (tidy ${burntRes.before.tidy} -> ${afterSalvage.z.tidy})`);
      t.expect(afterSalvage.z.score > burntRes.before.score, `deadheading salvages 50% bloom score (${burntRes.before.score} -> ${afterSalvage.z.score})`);

      // 2) Wedding 15-minute 'Just in Time!' rescue window (+20 min with Mariana 3-hearts) avoids weddingsMissed at half bonus.
      await garden(t, { seed: 7, day: 10, at: 'chapel', time: 839, money: 100 });
      await t.game('setState', {
        wedding: { venue: 'chapel', name: 'Anthony Chapel', at: 840, setup: false, struck: false, checked: false },
        orders: [{ id: 'wedding', type: 'wedding', zone: null, n: 1, prog: 0, done: false, pay: 20, title: 'Set up wedding', unit: 'setup', venue: 'chapel' }],
      });
      await t.game('act', 'supply', 'kit', 1);
      // Step past 840 (to 842) -> grace toast fires, NOT missed yet!
      let s = await t.game('step', (await t.state()).ticksPerMin * 3);
      t.equal(s.ys.weddingsMissed, 0, '2 min past wedding start stays inside 15-min rescue grace (0 missed)');
      t.expect(s.toasts.some((x) => /15 minutes to scramble/i.test(x)), 'announces 15-minute scramble rescue window');
      const vChapel = await t.page.evaluate(() => window.__gwApp.gm.world.fixed.find((f) => f.t === 'venue' && f.k === 'chapel'));
      await standBy(t, vChapel.x, vChapel.y);
      const mBeforeWed = (await t.state()).money;
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.wedding.setup, true, 'rescued wedding marked setup');
      t.equal(s.wedding.rescued, true, 'rescued wedding flagged rescued');
      t.equal(s.ys.weddingsMissed, 0, 'rescued wedding avoids weddingsMissed');
      t.equal(s.money, mBeforeWed + 10, 'rescued wedding pays half bonus ($10 instead of $20)');
      t.expect(s.toasts.some((x) => /Just in Time!/i.test(x)), 'Just in Time! rescue toast fires');

      // With Mariana 3-hearts, 17 minutes past start (857 < 860) STILL rescues; without Mariana 3-hearts, 17 min past start misses!
      await garden(t, { seed: 7, day: 10, at: 'chapel', time: 857, money: 100 });
      await t.game('setState', {
        npcs: { mariana: { pts: 60 } },
        wedding: { venue: 'chapel', name: 'Anthony Chapel', at: 840, setup: false, struck: false, checked: false },
        orders: [{ id: 'wedding', type: 'wedding', zone: null, n: 1, prog: 0, done: false, pay: 20, title: 'Set up wedding', unit: 'setup', venue: 'chapel' }],
      });
      await t.game('act', 'supply', 'kit', 1);
      s = await t.game('step', (await t.state()).ticksPerMin);
      t.equal(s.ys.weddingsMissed, 0, 'Mariana 3-heart extends scramble window to 20 min (still alive at +18 min)');
      await standBy(t, vChapel.x, vChapel.y);
      await t.game('act', 'interact');
      t.equal((await t.state()).wedding.rescued, true, 'Mariana 3-heart +5 min grace lets +18 min rescue succeed');

      // 3) Live Holiday Lights 'Fuse-Box Rescue!' cheer (+2 rateBonus) during live hours (17:00-21:30).
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'lawnEast', time: 1100 });
      const hl = (await t.game('act', 'markers')).find((m) => m.show === 'hl' && !m.wrap);
      await t.game('setState', { disp: { [hl.id]: { st: 'dark' } }, orders: [] });
      await t.page.evaluate(() => { window.__gwApp.gm.S.rateBonus = 0; });
      await useOn(t, 'reel', hl.x, hl.y);
      const fuseRes = await t.page.evaluate(() => ({ rateBonus: window.__gwApp.gm.S.rateBonus, fuseRescue: window.__gwApp.gm.S.daystats.fuseRescue || 0 }));
      t.equal(fuseRes.rateBonus, 2, 'live Holiday Lights dark-strand repair grants +2 rateBonus');
      t.equal(fuseRes.fuseRescue, 1, 'live repair records fuseRescue daystat');
      t.expect((await t.state()).toasts.some((x) => /Fuse-Box Rescue!/i.test(x)), 'emits Fuse-Box Rescue! cheer toast');

      // 4) Swift George shooing near visitors triggers immediate fanning photo-op (+8 satisfaction).
      await garden(t, { seed: 7, day: yd('sp', 3), time: 620, at: 'gate' });
      const geoBed = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        const k = gm.tulipTiles.find((kk) => S.beds[kk] && !window.__game.act('blocked', +kk.split(',')[0], +kk.split(',')[1] - 1));
        const [x, y] = k.split(',').map(Number);
        const g = S.peafowl[0];
        g.x = x + 0.5; g.y = y + 0.9; g.mode = 'peck'; g.t = 999;
        S.visitors = [{ id: 99, route: 'loop', i: 1, x: x + 2.2, y: y - 0.5, o: 0.5, sp: 0.03, stop: 999, face: 'down', dog: false, sat: 700, n: 10, saw: 0, emote: null, emoteT: 0 }];
        return [x, y];
      });
      await t.game('step', 3); // triggers peafowlInBeds + shoo order
      await standBy(t, geoBed[0], geoBed[1]);
      await t.game('act', 'interact');
      const photoRes = await t.page.evaluate(() => {
        const S = window.__gwApp.gm.S;
        return { mode: S.peafowl[0].mode, photoBonus: S.visitors[0]?.photoBonus || 0, emote: S.visitors[0]?.emote, inBeds: !!S.peafowlInBeds.george };
      });
      t.equal(photoRes.mode, 'fan', 'swiftly shooed George fans his tail for nearby visitors');
      t.equal(photoRes.photoBonus, 8, 'nearby visitor receives +8 photo-op satisfaction bonus');
      t.equal(photoRes.emote, '♥', 'nearby visitor emotes ♥ for George photo-op');
      t.equal(photoRes.inBeds, false, 'George cleared from peafowlInBeds');

      // 5) Scenic Perry Point & trail benches restore at most +5 energy ONCE per day total across ALL benches (CD-WF1-06).
      await garden(t, { seed: 7, day: 5, at: 'perry', time: 700 });
      await t.game('setState', { energy: 60 });
      const benches = await t.page.evaluate(() => window.__gwApp.gm.world.fixed.filter((f) => f.t === 'bench').map((f) => ({ x: f.x, y: f.y })));
      t.expect(benches.length >= 2, `found ${benches.length} scenic benches`);
      await standBy(t, benches[0].x, benches[0].y);
      t.expect(/Rest on the bench \(\+5 energy\)/i.test(await t.game('act', 'describe')), 'bench prompts +5 energy rest');
      await t.game('act', 'interact');
      t.equal((await t.state()).energy, 65, 'first bench rest restores +5 energy (60 -> 65)');
      // Try a SECOND different bench on the SAME day -> strictly capped at 0 additional energy!
      await standBy(t, benches[1].x, benches[1].y);
      await t.game('act', 'interact');
      t.equal((await t.state()).energy, 65, 'second bench on same day restores +0 energy (once/day total cap per CD-WF1-06)');
      // Next day resets daily bench rest cleanly.
      await t.game('act', 'sleepSkip');
      await t.game('setState', { energy: 60 });
      await standBy(t, benches[1].x, benches[1].y);
      await t.game('act', 'interact');
      t.equal((await t.state()).energy, 65, 'next day allows fresh once-per-day +5 bench rest');
    },
  },
  {
    name: 'W1-S4-03: 5-rung Gradual Onboarding Ladder stages zones & verbs from Day 1 -> Day 2 -> Days 3-6 -> Days 7-14 -> Spring 15+ while keeping all 8 tools owned',
    viewports: ['desktop'],
    async run(t) {
      const FAR_ZONES = new Set(['southern', 'children', 'canopy', 'perry', 'hixson', 'woods']);
      const MID_ZONES = new Set(['welcome', 'cafe', 'pavilion', 'lawn', 'pinewind', 'chapel', null]);

      // Rung 1 (Day 1 / day: 0): all 8 tools owned (CD-WF6-01), 3 starter orders in Welcome/near ring, Ruth visible at barn.
      let s = await garden(t, { seed: 7, day: 0, at: 'board', time: 360 });
      t.equal(s.onboardingRung, 1, 'Day 1 is onboarding Rung 1');
      t.equal(s.invSlots.slice(0, 8).filter(Boolean).length, 8, 'all 8 tools remain owned from Day 1 (CD-WF6-01)');
      t.equal(s.orders.length, 3, 'Rung 1 constrains Day 1 to 3 starter orders');
      t.expect(s.orders.every((o) => !FAR_ZONES.has(o.zone) && o.zone !== 'lawn'), `Rung 1 keeps orders near Welcome/yard (${s.orders.map((o) => o.id).join(', ')})`);

      // Rung 2 (Day 2 / day: 1): near-ring <= 4 orders, zero far zones.
      s = await garden(t, { seed: 7, day: 1, at: 'board', time: 360 });
      t.equal(s.onboardingRung, 2, 'Day 2 is onboarding Rung 2');
      t.expect(s.orders.length >= 3 && s.orders.length <= 4, `Rung 2 generates 3-4 near-ring orders (got ${s.orders.length})`);
      t.expect(s.orders.every((o) => !FAR_ZONES.has(o.zone)), 'Rung 2 excludes far-peninsula zones');

      // Rung 3 (Days 3-6 / day: 2..5): expands to Promenade/Lawn/Pine Wind (mid-ring, up to 5 orders), still deferring Hixson feeders, Fairy Village, Perry, Canopy, Southern, Woods!
      for (const d of [2, 4, 5]) {
        s = await garden(t, { seed: 11, day: d, at: 'board', time: 360 });
        t.equal(s.onboardingRung, 3, `day ${d} is onboarding Rung 3`);
        t.expect(s.orders.length >= 4 && s.orders.length <= 5, `day ${d} Rung 3 board has 4-5 orders (got ${s.orders.length})`);
        t.expect(s.orders.every((o) => MID_ZONES.has(o.zone)), `day ${d} Rung 3 stays strictly inside mid-ring zones (${s.orders.map((o) => o.id).join(', ')})`);
        t.equal(s.orders.some((o) => o.type === 'feeders' || o.type === 'fairy' || o.type === 'invasive'), false, `day ${d} Rung 3 defers far Hixson feeders / Fairy Village / woods privet`);
      }

      // Rung 4 (Days 7-14 / day: 6..13): full peninsula unlocks (feeders & fairy enter the board cleanly).
      s = await garden(t, { seed: 11, day: 6, at: 'board', time: 360 });
      t.equal(s.onboardingRung, 4, 'day 6 (Day 7) reaches onboarding Rung 4');
      t.expect(s.orders.some((o) => o.type === 'feeders' || o.type === 'fairy'), `Rung 4 unlocks far-peninsula Hixson feeders & Fairy Village (${s.orders.map((o) => o.id).join(', ')})`);

      // Rung 5 (Spring 15+ / day >= 14): seasonal bed turnover & display logistics layer cleanly.
      s = await garden(t, { seed: 11, day: yd('sp', 20), at: 'board', time: 360 });
      t.equal(s.onboardingRung, 5, 'Spring 20 reaches onboarding Rung 5 (full seasonal calendar)');
      t.expect(s.orders.some((o) => o.type === 'plantAnnuals'), `Rung 5 layers seasonal annual turnover (${s.orders.map((o) => o.id).join(', ')})`);
      s = await garden(t, { seed: 11, day: yd('fa', 8), at: 'board', time: 360 });
      t.equal(s.onboardingRung, 5, 'Fall 8 is Rung 5');
      t.expect(s.orders.some((o) => o.type === 'install'), `Rung 5 layers Holiday Lights install logistics (${s.orders.map((o) => o.id).join(', ')})`);
    },
  },
  {
    name: 'W1-S4-04: Combined-System Signature Days — Trash Bash (Fall 9), Celebrate Fall (Fall 14), and Holiday Lights Opening Night (Fall 26)',
    viewports: ['desktop'],
    async run(t) {
      // 1) Trash Bash (Fall 9): shoreline/Hixson litter + privet surge, dedicated Trash Bash orders, Bev volunteer multiplier, and Day Report tally.
      let s = await garden(t, { seed: 7, day: yd('fa', 9), at: 'hixson', time: 620 });
      t.expect(s.counts.litter >= 10, `Trash Bash spawns shoreline/Hixson litter surge (${s.counts.litter} pieces)`);
      t.expect(s.orders.some((o) => o.id === 'trashBash:litter'), 'Trash Bash generates shoreline & Hixson litter sweep order');
      t.expect(s.orders.some((o) => o.id === 'trashBash:privet'), 'Trash Bash generates preserve privet cleanup order');
      // Compare Bev 3-heart volunteer multiplier vs 0-heart on Trash Bash night + verify Day Report volunteer tally!
      await t.game('setState', { npcs: { bev: { pts: 60 } } });
      await t.game('act', 'sleep');
      s = await t.state();
      t.equal(s.modal, 'summary', 'Trash Bash sleep opens Day Report');
      t.expect(s.summary.trashBash && s.summary.trashBash.volunteers > 0 && s.summary.trashBash.bevBoosted === true,
        `Trash Bash records Bev 3-heart volunteer tally (${JSON.stringify(s.summary.trashBash)})`);
      const tbTxt = await t.page.textContent('#screen');
      t.expect(/Trash Bash tally:.*Bev's volunteers hauled.*3-heart volunteer surge/i.test(tbTxt), 'Day Report displays Trash Bash volunteer tally');
      await t.game('act', 'closeAll');

      // 2) Celebrate Fall (Fall 14): 60-visitor peak, autumn leaf burst, Fall display showcase bonus, George fanning photo-ops, and Cafe rush.
      s = await garden(t, { seed: 7, day: yd('fa', 14), at: 'cafeDoor', time: 720 });
      t.expect(s.counts.leaves >= 15, `Celebrate Fall drops festive autumn leaf carpet (${s.counts.leaves} tiles)`);
      await t.game('act', 'interact');
      t.equal((await t.state()).modal, 'shop', 'Celebrate Fall opens Chipmunk Cafe');
      t.expect(/Celebrate Fall rush/i.test(await t.page.textContent('#screen')), 'Chipmunk Cafe displays Celebrate Fall rush');
      await t.game('act', 'closeAll');
      // Installed Fall displays lift Celebrate Fall visitor satisfaction score vs 0 displays.
      const cfScores = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        S.disp = {}; S.visitors = []; S.rate = { sum: 0, n: 0 };
        const fallMarkers = gm.world.markers.filter((m) => m.show === 'fall');
        const empty = window.__game.act('sleepSkip');
        return { fallCount: fallMarkers.length };
      });
      t.expect(cfScores.fallCount >= 10, `Fall in the Woodlands has ${cfScores.fallCount} displays`);
      await garden(t, { seed: 7, day: yd('fa', 14), at: 'gate', time: 720 });
      const cfScoreDiff = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        const fallMarkers = gm.world.markers.filter((m) => m.show === 'fall');
        S.disp = {}; S.visitors = []; S.rate = { sum: 0, n: 0 }; S.orders = [];
        window.__game.act('sleepSkip');
        const noDisp = S.summary.breakdown.visitorAvg;
        // Re-run Fall 14 with all Fall displays installed.
        S.day = 69; S.time = 720; S.visitors = []; S.rate = { sum: 0, n: 0 }; S.orders = [];
        S.disp = {}; for (const m of fallMarkers) S.disp[m.id] = { st: 'ok' };
        window.__game.act('sleepSkip');
        return { noDisp, withDisp: S.summary.breakdown.visitorAvg, cfSummary: S.summary.celebrateFall };
      });
      t.expect(cfScoreDiff.withDisp > cfScoreDiff.noDisp, `Celebrate Fall displays boost visitor satisfaction (${cfScoreDiff.noDisp} -> ${cfScoreDiff.withDisp})`);
      t.expect(cfScoreDiff.cfSummary && cfScoreDiff.cfSummary.fallDisplays === cfScores.fallCount, 'Celebrate Fall Day Report records festival display count');

      // 3) Holiday Lights Opening Night (Fall 26): 17:00 Rose Tree chime + Great Lawn gathering, Opening Night cocoa rush, and 18:15 live Fuse-Box Rescue beat!
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'lawnEast', time: 1019 });
      const allHl = (await t.game('act', 'markers')).filter((m) => m.show === 'hl');
      const disp = {}; for (const m of allHl) disp[m.id] = { st: 'ok' };
      await t.game('setState', { disp, tick: 0 });
      s = await t.game('step', s.ticksPerMin); // crosses 17:00 (1020)
      t.equal(s.time, 1020, 'reached Fall 26 17:00 Opening Night switch-on');
      t.equal(s.ys.lightsReady, true, '17:00 grades lightsReady = true');
      t.expect(s.visitors >= 6, `Great Lawn Opening Night crowd gathers immediately at 17:00 (${s.visitors} visitors)`);
      t.expect(s.toasts.some((x) => /Rose Tree chimes across the Great Lawn/i.test(x)), 'emits Rose Tree chime switch-on toast');

      // Opening Night Cafe shows cocoa rush note.
      await t.game('act', 'goto', 'cafeDoor', 'up');
      await t.game('act', 'interact');
      t.expect(/Opening Night cocoa rush/i.test(await t.page.textContent('#screen')), 'Cafe shows Opening Night cocoa rush');
      await t.game('act', 'closeAll');

      // Stepping to 18:15 (1095) triggers a live Opening Night strand trip for a Fuse-Box Rescue!
      await t.game('setState', { time: 1094, tick: 0 });
      s = await t.game('step', s.ticksPerMin);
      t.equal(s.time, 1095, 'reached Fall 26 18:15');
      const tripped = (await t.game('act', 'markers')).find((m) => m.show === 'hl' && m.st === 'dark');
      t.expect(!!tripped, 'Opening Night trips 1 live strand at 18:15 for Fuse-Box Rescue');
      t.expect(s.toasts.some((x) => /Fuse-Box Rescue/i.test(x)), 'Dale radios Opening Night Fuse-Box Rescue alert');
      // Repair the tripped strand -> Fuse-Box Rescue recorded in Opening Night Day Report!
      await useOn(t, 'reel', tripped.x, tripped.y);
      await t.game('act', 'sleep');
      s = await t.state();
      t.equal(s.summary.openingNight?.fuseRescues, 1, 'Opening Night Day Report records Fuse-Box Rescue');
      t.expect(/Holiday Lights Opening Night:.*100% lit.*1 Fuse-Box Rescue/i.test(await t.page.textContent('#screen')), 'Day Report celebrates Opening Night switch-on & Fuse-Box Rescue');
      await t.shot('w2-b11-opening-night-report');
      await t.game('act', 'closeAll');
    },
  },
];
