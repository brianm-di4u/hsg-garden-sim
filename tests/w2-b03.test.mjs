// Wave 2 Batch W2-B03 regression tests:
// - W2-P-N05: Pack-to-Hotbar funnel (permanent swap hint, 1-tap Move to hotbar, one-time Pack overflow coaching toast, Pack-item contextual prompts)
import { garden, yd, standBy, click, contrastReport } from './helpers.mjs';

export const tests = [
  {
    name: 'W2-P-N05: permanent Pack swap hint, 1-tap Move to hotbar, one-time overflow coaching toast, and Pack-item prompts',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Day 1 starts with all 8 tools in slots 0..7 (CD-WF6-01) and 6 Pine straw in Pack slot 8.
      let s = await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      t.equal(s.invSlots.slice(0, 8).filter(Boolean).length, 8, 'all 8 starting tools stay owned in hotbar (CD-WF6-01)');
      t.equal(s.invSlots[8], 'straw', 'starting pine straw starts in Pack slot 8');

      // 2) Opening Pack on Day 1 (slot 0 occupied) STILL shows permanent swap hint; no Move to hotbar for hotbar slot 0.
      await t.game('scene', 'inventory');
      const initPack = await t.page.evaluate(() => ({
        hint: document.querySelector('#screen .pack-hint')?.textContent.trim() || '',
        hasMoveBtn: !!document.querySelector('#screen [data-act="tohotbar"]'),
      }));
      t.equal(initPack.hint, 'Tap two slots to swap · Top row = hotbar', 'permanent swap hint renders even when hotbar slot 0 is selected');
      t.equal(initPack.hasMoveBtn, false, 'Move to hotbar is hidden for hotbar slots 0..7');

      // 3) Selecting Pack slot 8 (Pine straw) reveals 1-tap Move to hotbar; passes WCAG contrast and layout.
      await click(t, 'slot', '8');
      const packSel = await t.page.evaluate(() => ({
        hint: document.querySelector('#screen .pack-hint')?.textContent.trim() || '',
        moveText: document.querySelector('#screen [data-act="tohotbar"]')?.textContent.trim() || '',
        moveArg: document.querySelector('#screen [data-act="tohotbar"]')?.dataset?.arg || '',
      }));
      t.equal(packSel.hint, 'Tap two slots to swap · Top row = hotbar', 'swap hint stays visible when Pack slot 8 is selected');
      t.equal(packSel.moveText, 'Move to hotbar', '1-tap Move to hotbar button renders for Pack slot 8');
      t.equal(packSel.moveArg, '8', 'Move to hotbar targets slot 8');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Pack screen with Move to hotbar and swap hint passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w2-b03-pack-move-to-hotbar');

      // Clicking Move to hotbar moves straw into hotbar slot 0 (selected), preserves displaced tool in slot 8, and hides Move button.
      const prevHot0 = s.invSlots[0];
      await click(t, 'tohotbar', '8');
      s = await t.state();
      t.equal(s.invSlots[0], 'straw', 'Move to hotbar moves Pine straw into hotbar slot 0');
      t.equal(s.invSlots[8], prevHot0, 'displaced tool moves safely to Pack slot 8 (0 tools lost)');
      t.equal(s.sel, 0, 'hotbar selects the newly moved slot');
      t.equal(await t.page.evaluate(() => !!document.querySelector('#screen [data-act="tohotbar"]')), false, 'Move to hotbar hides once item is on hotbar');
      await t.game('act', 'closeAll');

      // 4) One-time coaching toast when takeSupply() puts an item into Pack slots 9-24.
      await garden(t, { seed: 7, day: 0, at: 'greenhouse', time: 620 });
      await t.game('act', 'supply', 'seed', 1);
      s = await t.state();
      const packHints1 = s.toasts.filter((x) => /Added to Pack — press I or tap Pack to move to hotbar/.test(x)).length;
      t.equal(packHints1, 1, 'takeSupply into Pack slots 9-24 emits one-time coaching toast');
      // Second supply pickup does NOT repeat the one-time toast.
      await t.game('act', 'supply', 'decor', 1);
      s = await t.state();
      const packHints2 = s.toasts.filter((x) => /Added to Pack — press I or tap Pack to move to hotbar/.test(x)).length;
      t.equal(packHints2, 1, 'coaching toast fires only once per run on subsequent supply pickups');

      // Also verify storageTake() emits the one-time coaching toast on a fresh Fall day when display pieces land in Pack slots 9-24.
      await garden(t, { seed: 7, day: yd('fa', 8), at: 'storage', time: 620 });
      const taken = await t.game('act', 'storageTake');
      t.expect(taken > 0, `storageTake loaded ${taken} display pieces`);
      s = await t.state();
      t.expect(s.toasts.some((x) => /Added to Pack — press I or tap Pack to move to hotbar/.test(x)), 'storageTake into Pack slots 9-24 emits one-time coaching toast');

      // 5) Contextual Pack-item prompts in describeTarget() for stale bed, empty January bulb bed, and Holiday Lights stake.
      // 5a) Stale bed on Spring Day 1 while holding pruners (straw in Pack slot 8).
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const staleTile = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => !gm.S.weeds[kk] && !window.__game.act('blocked', +kk.split(',')[0], +kk.split(',')[1] + 1));
        gm.S.mulch[k] = -100;
        return k.split(',').map(Number);
      });
      await standBy(t, staleTile[0], staleTile[1]);
      await t.game('act', 'selectItem', 'pruners');
      const staleDesc = await t.game('act', 'describe');
      t.equal(staleDesc, 'Mulch with Pine straw [in Pack — press I]', `stale bed hints Pine straw in Pack (got "${staleDesc}")`);

      // 5b) Empty January bulb bed with matching bulb in Pack slot 8+.
      await garden(t, { seed: 7, day: yd('wi', 12), at: 'gate', time: 620 });
      const janTile = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => !gm.S.beds[kk] && !gm.S.weeds[kk] && !window.__game.act('blocked', +kk.split(',')[0], +kk.split(',')[1] + 1));
        return k.split(',').map(Number);
      });
      const want = await t.game('act', 'design', janTile[0], janTile[1]);
      await t.game('act', 'supply', 'bulb:' + want, 2);
      await standBy(t, janTile[0], janTile[1]);
      await t.game('act', 'selectItem', 'pruners');
      const janDesc = await t.game('act', 'describe');
      t.expect(janDesc.includes('[in Pack — press I]') && /tulips/.test(janDesc), `empty Jan bed hints matching Pack bulb (got "${janDesc}")`);

      // 5c) Unplaced Holiday Lights stake with matching display piece in Pack slot 8+.
      await garden(t, { seed: 7, day: yd('fa', 8), at: 'storage', time: 620 });
      await t.game('act', 'storageTake');
      s = await t.state();
      const dispItem = s.inv.find((i) => i.id.startsWith('hl:'));
      const markers = await t.game('act', 'markers');
      const stake = markers.find((m) => m.item === dispItem.id && !m.st);
      await standBy(t, stake.x, stake.y);
      await t.game('act', 'selectItem', 'pruners');
      const stakeDesc = await t.game('act', 'describe');
      t.expect(stakeDesc.includes('[in Pack — press I]') && /Place/.test(stakeDesc), `display stake hints matching Pack piece (got "${stakeDesc}")`);
    },
  },
];
