// Wave 2 Batch W2-B09 regression tests:
// - W1-P-N03: Greenhouse supply return, non-inventory S.wardrobe/S.gear, display overflow handling, automatic unwed order, and wedding kit return
import { garden, yd, useOn, standBy, holdKey, click, contrastReport } from './helpers.mjs';

export const tests = [
  {
    name: 'W1-P-N03: Greenhouse return, non-inventory Wardrobe + legacy migration, display overflow, unwed bonus order & wedding kit return',
    viewports: ['desktop'],
    async run(t) {
      // 1) Greenhouse "Return unused supplies" removes materials while keeping tools & food.
      let s = await garden(t, { seed: 7, day: yd('wi', 12), at: 'greenhouse', time: 620 });
      await t.game('act', 'supply', 'bulb:red', 5);
      await t.game('act', 'supply', 'seed', 2);
      await t.game('act', 'fill', [['sandwich', 1]]);
      await t.game('scene', 'supplies');
      t.equal(await t.page.evaluate(() => !!document.querySelector('[data-act="returnSupplies"]')), true, 'Greenhouse bench shows Return unused supplies button');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Greenhouse bench with Return button passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w2-b09-greenhouse-return');
      await click(t, 'returnSupplies');
      s = await t.state();
      t.equal(s.inv.some((i) => i.id === 'straw' || i.id === 'bulb:red' || i.id === 'seed'), false, 'Return unused supplies removes all materials from Pack');
      t.equal(s.inv.filter((i) => ['pruners', 'trowel', 'rake', 'can', 'grabber', 'saw', 'mower', 'reel'].includes(i.id)).length, 8, 'all 8 tools stay in Pack');
      t.equal(s.inv.some((i) => i.id === 'sandwich'), true, 'food stays in Pack');
      await t.game('act', 'closeAll');

      // 2) Purchasing a hat at GardenShop stores it in S.wardrobe (0 Pack slots consumed) and equips it.
      await garden(t, { seed: 7, day: 3, at: 'welcome', time: 620, money: 200 });
      const invBefore = (await t.state()).inv.length;
      const bought = await t.game('act', 'buy', 'gift', 'hat:brim', 1);
      t.equal(bought, true, 'bought Wide-brim sun hat at GardenShop');
      s = await t.state();
      t.equal(s.inv.length, invBefore, 'purchased hat consumes 0 Pack slots');
      t.equal(s.inv.some((i) => i.id === 'hat:brim'), false, 'hat is not placed in S.inv');
      t.expect(s.wardrobe.includes('hat:brim'), 'hat is stored in non-inventory S.wardrobe');
      t.equal(s.player.hat, 'brim', 'purchased hat is worn immediately');

      // Legacy save migration: hat:* in S.inv moves cleanly into S.wardrobe without losing ownership.
      await t.game('act', 'save');
      const raw = JSON.parse(await t.game('act', 'rawSave'));
      raw.state.inv[10] = { id: 'hat:toque', n: 1 };
      delete raw.state.wardrobe;
      delete raw.state.gear;
      const loaded = await t.game('act', 'loadRaw', JSON.stringify(raw));
      t.equal(loaded, true, 'legacy save without wardrobe/gear loads cleanly');
      s = await t.state();
      t.expect(s.wardrobe.includes('hat:toque'), 'legacy hat in S.inv migrated to S.wardrobe');
      t.equal(s.inv.some((i) => i.id === 'hat:toque'), false, 'legacy hat removed from S.inv');
      t.equal(Array.isArray(s.gear), true, 'legacy save initializes S.gear array');

      // 3) Full 24-slot Pack: striking a Holiday Lights piece auto-stores overflow cleanly to Lights Storage; loading from Lights Storage warns cleanly and returns 0.
      await garden(t, { seed: 7, day: yd('wi', 12), at: 'lawnEast', time: 620 });
      const all = await t.game('act', 'markers');
      const piece = all.find((m) => m.show === 'hl' && !m.wrap);
      await t.game('setState', { disp: { [piece.id]: { st: 'ok' } } });
      await t.page.evaluate(() => {
        const S = window.__gwApp.gm.S;
        for (let i = 0; i < S.inv.length; i++) if (!S.inv[i]) S.inv[i] = { id: 'cookie', n: 99 };
      });
      await useOn(t, 'reel', piece.x, piece.y);
      s = await t.state();
      t.equal((await t.game('act', 'markers')).find((m) => m.id === piece.id).st, null, 'struck display piece removed from world');
      t.expect(s.toasts.some((x) => /Pack full — sent .* Lights Storage/i.test(x)), 'full-Pack strike emits Lights Storage auto-store toast');

      await garden(t, { seed: 7, day: yd('fa', 8), at: 'storage', time: 620 });
      await t.page.evaluate(() => {
        const S = window.__gwApp.gm.S;
        for (let i = 0; i < S.inv.length; i++) if (!S.inv[i]) S.inv[i] = { id: 'cookie', n: 99 };
      });
      const tookFull = await t.game('act', 'storageTake');
      t.equal(tookFull, 0, 'full-Pack storageTake returns 0 instead of falsely counting dropped items');
      s = await t.state();
      t.expect(s.toasts.some((x) => /pack is full/i.test(x)), 'full-Pack storageTake warns cleanly');

      // 4) Wedding setup automatically queues unwed bonus order; striking completes unwed and returns kit to Greenhouse (not Pack).
      await garden(t, { seed: 7, day: 10, at: 'chapel', time: 700 });
      await t.game('setState', { wedding: { venue: 'chapel', name: 'Anthony Chapel', at: 840, setup: false, struck: false, checked: false } });
      await t.game('act', 'supply', 'kit', 1);
      const v = await t.page.evaluate(() => window.__gwApp.gm.world.fixed.find((f) => f.t === 'venue' && f.k === 'chapel'));
      await standBy(t, v.x, v.y);
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.wedding.setup, true, 'wedding setup completed');
      t.expect(s.orders.some((o) => o.type === 'unwed' && !o.done), 'wedding setup automatically queues unwed bonus order');
      t.equal(s.inv.some((i) => i.id === 'kit'), false, 'wedding kit consumed on setup');

      // Advance past ceremony end (840 + 120 = 960) and strike setup -> completes unwed, pays +$10, leaves 0 stray kits in Pack.
      const mBefore = s.money;
      await t.game('setState', { time: 970 });
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.wedding.struck, true, 'wedding setup struck');
      t.equal(s.orders.find((o) => o.type === 'unwed').done, true, 'unwed bonus order completed');
      t.equal(s.money, mBefore + 10, 'unwed bonus order paid +$10');
      t.equal(s.inv.some((i) => i.id === 'kit'), false, 'struck wedding kit returned directly to Greenhouse stock (0 stray kits in Pack)');
    },
  },
  {
    name: 'W1-S2-02: Year-End grading for finished year, earned Tier 2/3 promotions + Probationary Renewal, active wage gating, and Tier-3 upgrades + visible cart',
    viewports: ['desktop'],
    async run(t) {
      // 1) Wage gating: instant sleep ($0), standby past noon / <5 actions ($32), active work >=5 actions or >=1 order ($96).
      await garden(t, { seed: 7, day: 3, at: 'start', time: 360, money: 100 });
      await t.game('act', 'sleepSkip');
      t.equal((await t.state()).summary.wage, 0, '0-action instant sleep at 06:00 pays $0');

      await garden(t, { seed: 7, day: 3, at: 'start', time: 800, money: 100 });
      await t.game('act', 'sleepSkip');
      t.equal((await t.state()).summary.wage, 32, 'waiting past noon with 0 actions pays $32 standby (not $96)');

      await garden(t, { seed: 7, day: 3, at: 'start', time: 400, money: 100 });
      await t.page.evaluate(() => { window.__gwApp.gm.S.daystats = { weed: 3 }; });
      await t.game('act', 'sleepSkip');
      t.equal((await t.state()).summary.wage, 32, 'light work (<5 actions, 0 orders) pays $32 standby');

      await garden(t, { seed: 7, day: 3, at: 'start', time: 400, money: 100 });
      await t.page.evaluate(() => { window.__gwApp.gm.S.daystats = { weed: 5 }; });
      await t.game('act', 'sleepSkip');
      t.equal((await t.state()).summary.wage, 96, '>=5 care actions pays full $96 wage');

      await garden(t, { seed: 7, day: 3, at: 'start', time: 400, money: 100 });
      await t.page.evaluate(() => { window.__gwApp.gm.S.orders = [{ id: 'x', type: 'weed', zone: null, n: 1, prog: 1, done: true, pay: 8, title: 'Test', unit: 'tiles' }]; });
      await t.game('act', 'sleepSkip');
      t.equal((await t.state()).summary.wage, 96, '>=1 completed order pays full $96 wage');

      // 2) Off-by-one Year-End grading + earned promotions (no '|| yr >= 1' bypass) + warm Probationary Renewal + CD-WF0-05 no tier revocation.
      // 2a) Year 1 with 0/4 goals stays Tier 1 with Probationary Renewal (proves '|| yr >= 1' is removed).
      await garden(t, { seed: 7, day: yd('wi', 28), at: 'start', time: 1000 });
      await t.page.evaluate(() => {
        const ys = window.__gwApp.gm.S.ys;
        ys.tulipPct = 0; ys.lightsChecked = true; ys.lightsReady = false; ys.weddings = 10; ys.weddingsMissed = 10; ys.ratingSum = 40; ys.ratingDays = 20;
      });
      await t.game('act', 'sleep');
      let s = await t.state();
      t.equal(s.year, 2, 'advanced to Year 2');
      t.equal(s.tier, 1, '0/4 Year-1 goals stays Tier 1 (no unconditional || yr >= 1 bypass)');
      t.equal(s.summary.yearEnd.passed, 0, 'yearEnd records 0/4 passed');
      t.equal(s.summary.yearEnd.probation, true, 'yearEnd marks Probationary Renewal');
      await click(t, 'cardnext'); // dismiss Day Report -> Year-End card
      const probTxt = await t.page.textContent('#screen');
      t.expect(/Probationary renewal/i.test(probTxt), 'Year-End card presents warm Probationary Renewal');
      await t.game('act', 'closeAll');

      // 2b) Year 1 with avg 3.25 + tulips >= 80% (2/4 goals): passes Year 1's 3.0 bar (not Year 2's 3.5!) and promotes to Tier 2.
      await garden(t, { seed: 7, day: yd('wi', 28), at: 'start', time: 1000 });
      await t.page.evaluate(() => {
        const ys = window.__gwApp.gm.S.ys;
        ys.tulipPct = 85; ys.lightsChecked = true; ys.lightsReady = false; ys.weddings = 10; ys.weddingsMissed = 5; ys.ratingSum = 3.25 * 30; ys.ratingDays = 30;
      });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.summary.yearEnd.goals.find((g) => g.title.includes('3 or better')).done, true, 'Year 1 avg 3.25 passes Year 1 3.0 bar (off-by-one fixed)');
      t.equal(s.summary.yearEnd.passed, 2, 'Year 1 passed 2/4 goals');
      t.equal(s.tier, 2, '2/4 goals promotes Tier 1 -> Tier 2 Groundskeeper');
      t.equal(s.summary.yearEnd.promoted, true, 'yearEnd records promoted = true');

      // 2c) Year 2 (Tier 2) with avg 3.65 + tulips + lights (3/4 goals): passes Year 2's 3.5 bar (not Year 3's 4.0!) and promotes to Tier 3.
      await garden(t, { seed: 7, day: 112 + yd('wi', 28), at: 'start', time: 1000 });
      await t.game('setState', { tier: 2 });
      await t.page.evaluate(() => {
        const ys = window.__gwApp.gm.S.ys;
        ys.tulipPct = 90; ys.lightsChecked = true; ys.lightsReady = true; ys.weddings = 10; ys.weddingsMissed = 5; ys.ratingSum = 3.65 * 30; ys.ratingDays = 30;
      });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.summary.yearEnd.goals.find((g) => g.title.includes('3.5 or better')).done, true, 'Year 2 avg 3.65 passes Year 2 3.5 bar');
      t.equal(s.tier, 3, '3/4 goals promotes Tier 2 -> Tier 3 Senior gardener');
      t.equal(s.can, 40, 'Tier 3 raises watering hose reel capacity to 40');

      // 2d) Existing save already at Tier 2 with 0/4 goals is NEVER demoted (CD-WF0-05).
      await garden(t, { seed: 7, day: 112 + yd('wi', 28), at: 'start', time: 1000 });
      await t.game('setState', { tier: 2 });
      await t.page.evaluate(() => {
        const ys = window.__gwApp.gm.S.ys;
        ys.tulipPct = 0; ys.lightsChecked = true; ys.lightsReady = false; ys.weddings = 10; ys.weddingsMissed = 10; ys.ratingSum = 40; ys.ratingDays = 20;
      });
      await t.game('act', 'sleepSkip');
      t.equal((await t.state()).tier, 2, 'CD-WF0-05: existing Tier 2 save is never demoted on missed Year 2 goals');

      // 3) Real Tier-3 upgrades:
      // 3a) 3x2 backpack blower cone clears 6 leaves in 1 blow.
      await garden(t, { seed: 7, day: 3, tx: 66, ty: 44, time: 620 });
      await t.game('setState', {
        tier: 3, can: 40,
        leaves: { '65,43': 1, '66,43': 1, '67,43': 1, '65,42': 1, '66,42': 1, '67,42': 1 },
        grass: { '65,45': 2, '66,45': 2, '67,45': 2 },
      });
      await t.game('act', 'face', 'up');
      await t.game('act', 'selectItem', 'rake');
      await t.game('act', 'useAt', 66, 43);
      t.equal((await t.state()).counts.leaves, 0, 'Tier-3 3x2 backpack blower clears all 6 cone leaves in one action');

      // 3b) 3-tile mower at 0.5 energy (strictly half of Tier 2's 1.0 energy).
      const eBeforeMow = (await t.state()).energy;
      await t.game('act', 'face', 'down');
      await t.game('act', 'selectItem', 'mower');
      await t.game('act', 'useAt', 66, 45);
      s = await t.state();
      t.equal(s.counts.grass, 0, 'Tier-3 mower cuts 3-tile swath');
      t.equal(+(eBeforeMow - s.energy).toFixed(2), 0.5, 'Tier-3 mower costs 0.5 energy for 3-tile swath');

      // 3c) 2-tile pole pruner + 40-cap 2-tile hose reel spray.
      await garden(t, { seed: 7, day: yd('sp', 22), tx: 66, ty: 44, time: 620 });
      await t.game('setState', {
        tier: 3, can: 40,
        objs: {
          '66,43': { t: 'plant', k: 'azalea', c: 0, hp: 100 },
          '66,42': { t: 'plant', k: 'azalea', c: 1, hp: 100 },
          '66,45': { t: 'plant', k: 'hydrangea', c: 0, hp: 40 },
          '66,46': { t: 'plant', k: 'hydrangea', c: 1, hp: 40 },
        },
      });
      await t.game('act', 'face', 'up');
      await t.game('act', 'selectItem', 'pruners');
      await t.game('act', 'useAt', 66, 43);
      t.equal((await t.game('act', 'objAt', 66, 43)).pr, 1, 'Tier-3 pole pruner prunes tile 1');
      t.equal((await t.game('act', 'objAt', 66, 42)).pr, 1, 'Tier-3 pole pruner reaches and prunes tile 2 in one snip');

      await t.game('act', 'face', 'down');
      await t.game('act', 'selectItem', 'can');
      const canBefore = (await t.state()).can;
      await t.game('act', 'useAt', 66, 45);
      const waterRes = await t.page.evaluate(() => ({ w1: !!window.__gwApp.gm.S.watered['66,45'], w2: !!window.__gwApp.gm.S.watered['66,46'], can: window.__gwApp.gm.S.can }));
      t.equal(waterRes, { w1: true, w2: true, can: canBefore - 2 }, 'Tier-3 40-cap hose reel sprays 2 thirsty plants in line');

      // 3d) 1.65x paved speed + visible electric utility cart on paved path (dismounts cleanly on off-path lawn).
      await garden(t, { seed: 7, day: 2, time: 600, tx: 66, ty: 42 });
      await t.game('setState', { tier: 3 });
      t.equal((await t.state()).player.onCart, false, 'utility cart dismounts on unpaved lawn');
      const x0Off = (await t.state()).player.x;
      await holdKey(t, 'ArrowLeft', 20);
      const dxOff = x0Off - (await t.state()).player.x;

      await garden(t, { seed: 7, day: 2, time: 600, tx: 76, ty: 49 });
      await t.game('setState', { tier: 3 });
      t.equal((await t.state()).player.onCart, true, 'Tier-3 utility cart renders visibly on paved Promenade');
      await t.shot('w2-b09-tier3-cart');
      const x0T3 = (await t.state()).player.x;
      await holdKey(t, 'ArrowLeft', 20);
      const dxT3 = x0T3 - (await t.state()).player.x;
      const ratioT3 = dxT3 / dxOff;
      t.expect(ratioT3 > 1.63 && ratioT3 < 1.67, `Tier-3 paved utility cart is 1.65x off-path (ratio ${ratioT3.toFixed(3)})`);
    },
  },
  {
    name: 'W1-S2-03: Holiday Lights/Winter cocoa stock, 3 non-inventory Personal Gear upgrades, game-fiction plaques, and +$15 excellence bonus',
    viewports: ['desktop'],
    async run(t) {
      // 1) Cocoa ($4) stocked at Chipmunk Cafe during Holiday Lights & Winter, absent in Spring.
      await garden(t, { seed: 7, day: yd('sp', 5), at: 'cafeFront', time: 700, money: 50 });
      t.equal(await t.game('act', 'buy', 'cafe', 'cocoa', 1), false, 'cocoa is not stocked in Spring');

      await garden(t, { seed: 7, day: yd('fa', 26), at: 'cafeFront', time: 1100, money: 50 });
      t.equal(await t.game('act', 'buy', 'cafe', 'cocoa', 1), true, 'cocoa ($4) is purchasable at Chipmunk Cafe on Holiday Lights evening');
      let s = await t.state();
      t.equal(s.money, 46, 'cocoa costs $4');
      t.expect(s.inv.some((i) => i.id === 'cocoa'), 'cocoa added to Pack');

      await garden(t, { seed: 7, day: yd('wi', 20), at: 'cafeFront', time: 700, money: 50 });
      t.equal(await t.game('act', 'buy', 'cafe', 'cocoa', 1), true, 'cocoa ($4) is also stocked in Winter');

      // 2) GardenShop shows 3 non-inventory Personal Grounds Gear upgrades + game-fiction Crew Commemorative Plaques.
      await garden(t, { seed: 7, day: 5, at: 'welcomeFront', time: 660, money: 2500 });
      await t.page.evaluate(() => { window.__gwApp.gm && window.__game.act('useAt', 91, 46); });
      s = await t.state();
      t.equal(s.modal, 'shop', 'interacting with Welcome Center opens GardenShop');
      const shopTxt = await t.page.textContent('#screen');
      t.expect(/Trail Boots/.test(shopTxt) && /Insulated Thermos/.test(shopTxt) && /Rain Slicker/.test(shopTxt), 'GardenShop lists all 3 Personal Grounds Gear upgrades');
      t.expect(/game fiction/i.test(shopTxt) && /not affiliated with Garvan's real donor program/i.test(shopTxt), 'Commemorative plaques are clearly labeled as game fiction (Owner Decision 106)');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'GardenShop with Gear & Plaques passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w2-b09-gardenshop-sinks');

      const invCount0 = s.inv.length;
      await click(t, 'buyGear', 'boots');
      await click(t, 'buyGear', 'thermos');
      await click(t, 'buyGear', 'slicker');
      await click(t, 'buySponsor', 'bluebird');
      s = await t.state();
      t.equal(s.gear, ['boots', 'thermos', 'slicker'], 'all 3 Personal Gear items stored in non-inventory S.gear');
      t.equal(s.sponsors, ['bluebird'], 'commemorative plaque stored in S.sponsors');
      t.equal(s.inv.length, invCount0, 'gear and plaques consume 0 Pack slots');
      t.equal(s.maxEnergy, 115, 'Insulated Thermos raises maxEnergy to 115');
      t.equal(s.money, 2500 - 180 - 280 - 400 - 250, 'exact wage sink deduction ($1,110)');
      await t.game('act', 'closeAll');

      // 3a) Trail Boots: +10% off-path walking speed without stacking onto paved stride.
      await garden(t, { seed: 7, day: 2, time: 600, tx: 66, ty: 42 });
      const x0Base = (await t.state()).player.x;
      await holdKey(t, 'ArrowLeft', 20);
      const dxBase = x0Base - (await t.state()).player.x;

      await garden(t, { seed: 7, day: 2, time: 600, tx: 66, ty: 42, money: 500 });
      await t.game('act', 'buyGear', 'boots');
      const x0Boots = (await t.state()).player.x;
      await holdKey(t, 'ArrowLeft', 20);
      const dxBoots = x0Boots - (await t.state()).player.x;
      const ratioBoots = dxBoots / dxBase;
      t.expect(ratioBoots > 1.08 && ratioBoots < 1.12, `Trail Boots give +10% off-path speed (ratio ${ratioBoots.toFixed(3)})`);

      // 3b) Rain Slicker: eliminates +0.5 storm energy drag.
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 600, weather: 'storm', money: 500 });
      await t.game('setState', { weeds: { '88,53': 1, '89,53': 1 } });
      const eStorm0 = (await t.state()).energy;
      await useOn(t, 'trowel', 88, 53);
      const dragCost = +(eStorm0 - (await t.state()).energy).toFixed(2);
      t.equal(dragCost, 1.5, 'without Rain Slicker, storm adds +0.5 energy drag on trowel (1.5 total)');
      await t.game('act', 'buyGear', 'slicker');
      const eSlick0 = (await t.state()).energy;
      await useOn(t, 'trowel', 89, 53);
      const slickCost = +(eSlick0 - (await t.state()).energy).toFixed(2);
      t.equal(slickCost, 1.0, 'with Rain Slicker, storm extra energy drag is eliminated (1.0 total)');

      // 4) Daily excellence bonus: +$15 at 4.0-4.4★, +$25 at 4.5★+ on an active shift; $0 when < 4.0.
      await garden(t, { seed: 7, day: 3, at: 'start', time: 1000, money: 100 });
      await t.page.evaluate(() => {
        const S = window.__gwApp.gm.S;
        S.orders = [{ id: 'x', type: 'weed', zone: null, n: 1, prog: 1, done: true, pay: 8, title: 'Test', unit: 'tiles' }];
        S.rate = { sum: 252, n: 3 }; // 4.2★ -> +$15
      });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.summary.excellence, 15, '4.2★ active shift pays +$15 daily excellence bonus');
      t.equal(s.money, 100 + 96 + 15, 'money reflects $96 wage + $15 excellence bonus');

      await garden(t, { seed: 7, day: 3, at: 'start', time: 1000, money: 100 });
      await t.page.evaluate(() => {
        const S = window.__gwApp.gm.S;
        S.orders = [{ id: 'x', type: 'weed', zone: null, n: 1, prog: 1, done: true, pay: 8, title: 'Test', unit: 'tiles' }];
        S.rate = { sum: 276, n: 3 }; // 4.6★ -> +$25
      });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.summary.excellence, 25, '4.6★ spotless active shift pays +$25 daily excellence bonus');
      t.equal(s.money, 100 + 96 + 25, 'money reflects $96 wage + $25 excellence bonus');

      await garden(t, { seed: 7, day: 3, at: 'start', time: 1000, money: 100 });
      await t.page.evaluate(() => {
        const S = window.__gwApp.gm.S;
        S.orders = [{ id: 'x', type: 'weed', zone: null, n: 1, prog: 1, done: true, pay: 8, title: 'Test', unit: 'tiles' }];
        S.rate = { sum: 180, n: 3 }; // 3.0★ < 4.0
      });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.summary.excellence, 0, '3.0★ shift pays $0 excellence bonus');
    },
  },
  {
    name: 'W1-S2-04: distant tap-to-walk S.autoAct, Guard 2 weed/leaf bed pre-prep, Guard 1 Winter bulb safety, and Settings Smart Auto-Use toggle',
    viewports: ['desktop'],
    async run(t) {
      // 1) Distant canvas tap on a weed tile 3 tiles east while holding pruners -> walks adjacent and auto-pulls weeds on arrival!
      let s = await garden(t, { seed: 7, day: 3, tx: 85, ty: 50, time: 620 });
      await t.game('setState', { weeds: { '88,50': 1 }, leaves: {}, litter: {} });
      await t.game('act', 'selectItem', 'pruners');
      const weedPx = await t.page.evaluate(() => {
        const pt = window.__gwScene.tileToScreen(88.5, 50.5);
        const r = document.getElementById('view').getBoundingClientRect();
        return { x: r.left + pt.x, y: r.top + pt.y };
      });
      await t.page.mouse.click(weedPx.x, weedPx.y);
      s = await t.state();
      t.expect(s.autoPath > 0, `distant tap on weed sets autoPath (${s.autoPath} steps)`);
      t.equal(s.autoAct, { x: 88, y: 50 }, 'distant tap on actionable weed sets S.autoAct');
      s = await t.game('step', 80);
      t.equal(s.autoPath, 0, 'arrived adjacent to distant weed');
      t.equal(s.autoAct, null, 'S.autoAct cleared after firing');
      t.equal(s.counts.weeds, 0, 'distant tap automatically pulled weeds on arrival via Smart Contextual Auto-Use');

      // 2) Distant canvas tap on plain open ground sets autoPath with autoAct = null.
      const groundPx = await t.page.evaluate(() => {
        const pt = window.__gwScene.tileToScreen(84.5, 50.5);
        const r = document.getElementById('view').getBoundingClientRect();
        return { x: r.left + pt.x, y: r.top + pt.y };
      });
      await t.page.mouse.click(groundPx.x, groundPx.y);
      s = await t.state();
      t.expect(s.autoPath > 0, 'distant tap on open ground sets autoPath');
      t.equal(s.autoAct, null, 'distant tap on plain open ground leaves S.autoAct null');
      await t.game('step', 80);

      // 3) Distant canvas tap on Maintenance Barn walks to barn and automatically opens work-order board on arrival!
      await garden(t, { seed: 7, day: 3, tx: 109, ty: 71, time: 620 });
      const barnPx = await t.page.evaluate(() => {
        const b = window.__gwApp.gm.world.buildings.find((x) => x.id === 'barn');
        const pt = window.__gwScene.tileToScreen(b.door.x + 0.5, b.door.y - 0.5);
        const r = document.getElementById('view').getBoundingClientRect();
        return { x: r.left + pt.x, y: r.top + pt.y };
      });
      await t.page.mouse.click(barnPx.x, barnPx.y);
      s = await t.state();
      t.expect(s.autoPath > 0 && s.autoAct != null, 'distant tap on barn sets autoPath + autoAct');
      s = await t.game('step', 140);
      t.equal(s.modal, 'board', 'distant tap on barn automatically opens Work-order board on arrival');
      await t.game('act', 'closeAll');

      // 4) Guard 2: holding annuals on an empty display bed with blocking leaves pre-preps the leaves with owned rake; holding straw on recently mulched bed preserves guidance toast.
      await garden(t, { seed: 7, day: yd('sp', 20), at: 'gate', time: 620 });
      const [ex, ey] = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => !window.__game.act('blocked', +kk.split(',')[0], +kk.split(',')[1] + 1));
        delete gm.S.beds[k];
        delete gm.S.weeds[k];
        gm.S.leaves[k] = 1;
        return k.split(',').map(Number);
      });
      await t.game('act', 'fill', [['annuals', 2]]);
      await useOn(t, 'annuals', ex, ey);
      t.equal(await t.page.evaluate(([x, y]) => !!window.__gwApp.gm.S.leaves[x + ',' + y], [ex, ey]), false, 'Guard 2 pre-prep: holding annuals on leafy empty bed clears blocking leaves with owned rake');
      t.equal(await t.page.evaluate(([x, y]) => !!window.__gwApp.gm.S.beds[x + ',' + y], [ex, ey]), false, 'annuals preserved until bed is clear');

      await t.page.evaluate(([x, y]) => { window.__gwApp.gm.S.mulch[x + ',' + y] = window.__gwApp.gm.S.day; }, [ex, ey]);
      await useOn(t, 'straw', ex, ey);
      s = await t.state();
      t.expect(s.toasts.some((x) => /mulched recently/i.test(x)), 'Guard 2: holding pine straw on recently mulched bed preserves guidance toast');

      // 5) Settings toggle: Smart tool auto-use defaults On, can be toggled Off (disabling auto-dispatch) and back On.
      t.equal(s.settings.smartAuto, true, 'Smart tool auto-use defaults to On (Owner Decision 113)');
      await t.game('scene', 'settings');
      await click(t, 'smartAuto', 'off');
      t.equal((await t.state()).settings.smartAuto, false, 'Settings toggles Smart tool auto-use Off');
      await t.game('act', 'closeAll');

      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      await t.game('setState', { weeds: { '88,53': 1 } });
      await useOn(t, 'pruners', 88, 53);
      t.equal((await t.state()).counts.weeds, 1, 'with Smart tool auto-use Off, mismatched pruners do not auto-pull weeds');

      await t.game('scene', 'settings');
      await click(t, 'smartAuto', 'on');
      await t.game('act', 'closeAll');
      await useOn(t, 'pruners', 88, 53);
      t.equal((await t.state()).counts.weeds, 0, 'toggling Smart tool auto-use back On restores auto-dispatch');
    },
  },
];
