// Wave 2 Batch W2-B09 regression tests:
// - W1-P-N03: Greenhouse supply return, non-inventory S.wardrobe/S.gear, display overflow handling, automatic unwed order, and wedding kit return
import { garden, yd, useOn, standBy, click, contrastReport } from './helpers.mjs';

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
];
