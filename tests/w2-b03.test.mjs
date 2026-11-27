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
  {
    name: 'W2-S4-03: always-on actionable prompts, Smart Contextual Auto-Use (with Guards 1 & 2), feeder Pack hint, and zero silent dead-ends',
    viewports: ['desktop'],
    async run(t) {
      // 1) Actionable describeTarget() verb+tool prompts AND Smart Contextual Auto-Use when holding a mismatched tool (slot 0 = pruners).
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      await t.game('setState', {
        litter: { '88,50': 'litter' },
        weeds: { '88,53': 2 },
        leaves: { '86,50': 2 },
        grass: { '62,42': 3 },
        objs: { '90,52': { t: 'limb', hp: 2 } },
      });
      await t.game('act', 'selectItem', 'pruners');

      // Weeds while holding pruners: prompt names verb + Trowel; pressing use auto-pulls weeds!
      await standBy(t, 88, 53);
      const weedPrompt = await t.game('act', 'describe');
      t.expect(/Pull weeds/.test(weedPrompt) && /Trowel/.test(weedPrompt), `weed prompt names verb+tool while holding pruners ("${weedPrompt}")`);
      await t.game('act', 'useAt', 88, 53);
      t.equal((await t.state()).counts.weeds, 0, 'Smart Contextual Auto-Use pulls weeds while holding pruners');

      // Leaves while holding pruners: prompt names Rake leaves + Leaf rake; pressing use auto-rakes!
      await standBy(t, 86, 50);
      const leafPrompt = await t.game('act', 'describe');
      t.expect(/Rake leaves/.test(leafPrompt) && /Leaf rake/.test(leafPrompt), `leaf prompt names verb+tool while holding pruners ("${leafPrompt}")`);
      await t.game('act', 'useAt', 86, 50);
      t.equal((await t.state()).counts.leaves, 0, 'Smart Contextual Auto-Use rakes leaves while holding pruners');

      // Tall lawn while holding pruners: prompt names Mow lawn + Push mower; pressing use auto-mows!
      await standBy(t, 62, 42);
      const grassPrompt = await t.game('act', 'describe');
      t.expect(/Mow lawn/.test(grassPrompt) && /Push mower/.test(grassPrompt), `tall grass prompt names verb+tool ("${grassPrompt}")`);
      await t.game('act', 'useAt', 62, 42);
      t.equal((await t.state()).counts.grass, 0, 'Smart Contextual Auto-Use mows tall grass while holding pruners');

      // Fallen limb while holding pruners: prompt names Cut fallen limb + Pruning saw; pressing use auto-saws!
      await standBy(t, 90, 52);
      const limbPrompt = await t.game('act', 'describe');
      t.expect(/Cut fallen limb/.test(limbPrompt) && /Pruning saw/.test(limbPrompt), `limb prompt names verb+tool ("${limbPrompt}")`);
      await t.game('act', 'useAt', 90, 52);
      t.equal((await t.game('act', 'objAt', 90, 52)).hp, 1, 'Smart Contextual Auto-Use saws fallen limb while holding pruners');

      // Litter while holding pruners: auto-picks up!
      await standBy(t, 88, 50);
      const litPrompt = await t.game('act', 'describe');
      t.expect(/Pick up litter/.test(litPrompt) && /Litter grabber/.test(litPrompt), `litter prompt names verb+tool ("${litPrompt}")`);
      await t.game('act', 'useAt', 88, 50);
      t.equal((await t.state()).counts.litter, 0, 'Smart Contextual Auto-Use picks up litter while holding pruners');

      // 2) Bird feeder prompt names Bird seed [in Pack] when seed is in Pack slots 8..23.
      await garden(t, { seed: 7, day: 3, at: 'hixson', time: 620 });
      await t.game('act', 'fill', [['seed', 2]]);
      const f0 = await t.page.evaluate(() => ({ x: window.__gwApp.gm.feeders[0].x, y: window.__gwApp.gm.feeders[0].y }));
      await standBy(t, f0.x, f0.y);
      await t.game('act', 'selectItem', 'pruners');
      const feederPrompt = await t.game('act', 'describe');
      t.expect(/Bird seed/.test(feederPrompt) && /\[in Pack/.test(feederPrompt), `feeder prompt names Bird seed in Pack ("${feederPrompt}")`);

      // 3) Stale bed coaching toast when holding a tool with Pine straw in Pack slot 8 (zero silent no-op).
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const staleTile = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => !gm.S.weeds[kk] && !window.__game.act('blocked', +kk.split(',')[0], +kk.split(',')[1] + 1));
        gm.S.mulch[k] = -100;
        return k.split(',').map(Number);
      });
      await standBy(t, staleTile[0], staleTile[1]);
      await t.game('act', 'selectItem', 'pruners');
      await t.game('act', 'useAt', staleTile[0], staleTile[1]);
      let s = await t.state();
      t.expect(s.toasts.some((x) => /Pine straw is in your Pack/.test(x)), 'using a tool on a stale bed emits concise Pack coaching toast');

      // 4) Guard 1: NEVER auto-lifts Winter planted tulip bulbs when holding a non-trowel tool (shows coaching toast instead).
      await garden(t, { seed: 7, day: yd('wi', 12), at: 'gate', time: 620 });
      const [bx, by] = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        return gm.tulipTiles.map((k) => k.split(',').map(Number)).find(([x, y]) => !gm.S.beds[x + ',' + y] && !gm.S.weeds[x + ',' + y] && !window.__game.act('blocked', x, y + 1));
      });
      const want = await t.game('act', 'design', bx, by);
      await t.game('act', 'supply', 'bulb:' + want, 2);
      // Plant with bulb selected, then switch to pruners and press use -> bulb MUST NOT be lifted!
      await t.game('act', 'selectItem', 'bulb:' + want);
      await t.game('act', 'useAt', bx, by);
      t.equal((await t.state()).counts.beds, 1, 'winter tulip planted');
      await t.game('act', 'selectItem', 'pruners');
      await standBy(t, bx, by);
      const liftHint = await t.game('act', 'describe');
      t.expect(/select Trowel/i.test(liftHint), `planted winter tulip prompt tells player to select Trowel ("${liftHint}")`);
      await t.game('act', 'useAt', bx, by);
      s = await t.state();
      t.equal(s.counts.beds, 1, 'Guard 1: non-trowel tool NEVER auto-lifts planted Winter tulip bulbs');
      t.expect(s.toasts.some((x) => /Select the trowel to lift these tulip bulbs/.test(x)), 'Guard 1 emits trowel coaching toast');

      // 5) Guard 2: holding bulb on a weedy empty Jan bed pre-preps the weed with owned trowel, while holding straw on recently mulched bed preserves guidance toast.
      const [wx, wy] = await t.page.evaluate(([skipX, skipY]) => {
        const gm = window.__gwApp.gm;
        const hit = gm.tulipTiles.map((k) => k.split(',').map(Number)).find(([x, y]) => (x !== skipX || y !== skipY) && !gm.S.beds[x + ',' + y] && !window.__game.act('blocked', x, y + 1));
        gm.S.weeds[hit[0] + ',' + hit[1]] = 1;
        return hit;
      }, [bx, by]);
      await t.game('act', 'selectItem', 'bulb:' + want);
      await t.game('act', 'useAt', wx, wy);
      s = await t.state();
      t.equal(await t.page.evaluate(([x, y]) => !!window.__gwApp.gm.S.weeds[x + ',' + y], [wx, wy]), false, 'Guard 2 pre-prep: holding bulb on weedy empty Jan bed clears blocking weed with owned trowel');
    },
  },
  {
    name: 'W2-S4-01: Ruth 2-sentence intro postcard with collapsed Source, visible Day-1 Ruth at (108,67), safe morning CTAs, and curated Day 1-2 starter orders',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) New game opens Ruth's warm 2-sentence welcome postcard with collapsed <details><summary>Source</summary> holding g-acres only.
      await t.seed(3);
      await t.game('newGame', { skipIntro: false });
      let s = await t.state();
      t.equal(s.modal, 'card', 'newGame opens intro postcard');
      const cardInfo = await t.page.evaluate(() => {
        const panel = document.querySelector('#screen .panel');
        const paras = [...panel.querySelectorAll(':scope > p:not(.muted)')].map((p) => p.textContent.trim());
        const det = panel.querySelector('details.card-src');
        const facts = [...panel.querySelectorAll('.fact')];
        const summary = det?.querySelector('summary')?.textContent.trim() || '';
        const text = panel.textContent;
        const r = panel.getBoundingClientRect();
        return {
          paraCount: paras.length,
          hasRuth: paras.some((p) => /Ruth Okafor/.test(p)),
          hasDetails: !!det,
          detailsOpen: !!det?.open,
          summary,
          factCount: facts.length,
          hasGarvan: /Garvan Woodland Gardens/.test(text),
          hasSource: /Source:/.test(text),
          hasAcres: /210-acre/.test(text),
          fitsViewport: r.height <= window.innerHeight,
        };
      });
      t.equal(cardInfo.paraCount, 2, `intro postcard has 2 concise sentences (got ${cardInfo.paraCount})`);
      t.equal(cardInfo.hasRuth, true, 'intro postcard is written in Ruth Okafor\'s voice');
      t.equal(cardInfo.hasDetails, true, 'intro fact sits inside <details class="card-src">');
      t.equal(cardInfo.detailsOpen, false, 'intro Source <details> is collapsed by default');
      t.equal(cardInfo.summary, 'Source', 'collapsed summary reads Source');
      t.equal(cardInfo.factCount, 1, 'intro postcard retains strictly 1 fact (g-acres)');
      t.equal(cardInfo.hasGarvan && cardInfo.hasSource && cardInfo.hasAcres, true, 'intro postcard preserves Garvan Woodland Gardens + Source: (g-acres)');
      t.equal(cardInfo.fitsViewport, true, 'intro postcard fits cleanly within viewport without vertical scroll clipping');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'intro postcard passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w2-b03-intro-postcard');

      // Dismiss intro postcard -> Maintenance Yard with Ruth visibly beside board at (108, 67).
      await click(t, 'cardnext');
      s = await t.state();
      t.equal(s.modal, null, 'Clock in dismisses intro postcard');
      const ruth0 = s.npcs.find((n) => n.id === 'ruth');
      t.equal(ruth0.hidden, false, 'Ruth is visible on Day 1 at 06:00');
      t.equal([ruth0.tx, ruth0.ty], [108, 67], 'Ruth spawns beside board at (108, 67)');
      t.equal(ruth0.place, 'board', 'Ruth starts at board');
      // Stepping a few ticks keeps Ruth visibly beside board (does not teleport back to staffLot).
      s = await t.game('step', 10);
      const ruthAfter = s.npcs.find((n) => n.id === 'ruth');
      t.equal(ruthAfter.hidden, false, 'Ruth stays visible beside board after ticking');
      t.equal([ruthAfter.tx, ruthAfter.ty], [108, 67], 'Ruth remains at (108, 67) at 06:00');
      if (t.viewport === 'desktop') await t.shot('w2-b03-day1-ruth-yard');

      // 2) Welcome Center plaque carries relocated g-university and g-verna-1956 facts.
      await t.game('scene', 'sign');
      await t.page.evaluate(() => { window.__gwApp.gm && window.__game.act('closeAll'); });
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const wcSign = gm.world.fixed.find((f) => f.t === 'sign' && f.k === 'welcome');
        if (wcSign) window.__game.act('useAt', wcSign.x, wcSign.y);
      });
      const signTxt = await t.page.textContent('#screen');
      t.expect(/University of Arkansas/.test(signTxt) && /Verna Cook Garvan/.test(signTxt), 'Welcome Center plaque includes relocated g-university and g-verna-1956 facts');
      await t.game('act', 'closeAll');

      // 3) Morning boardScreen() focuses primary Start shift and morning bedScreen() focuses primary Not yet.
      await t.game('scene', 'board');
      const boardFocus = await t.page.evaluate(() => ({
        text: document.activeElement?.textContent.trim() || '',
        primary: !!document.activeElement?.classList.contains('primary'),
        clockPrimary: !!document.querySelector('[data-act="open"][data-arg="bed"]')?.classList.contains('primary'),
      }));
      t.equal(boardFocus, { text: 'Start shift', primary: true, clockPrimary: false }, 'morning boardScreen focuses primary Start shift with secondary Clock out');
      await t.game('act', 'closeAll');
      await t.game('scene', 'bed');
      const bedFocus = await t.page.evaluate(() => ({
        text: document.activeElement?.textContent.trim() || '',
        primary: !!document.activeElement?.classList.contains('primary'),
        sleepPrimary: !!document.querySelector('[data-act="sleep"]')?.classList.contains('primary'),
      }));
      t.equal(bedFocus, { text: 'Not yet', primary: true, sleepPrimary: false }, 'morning bedScreen focuses primary Not yet with secondary Clock out');
      await t.game('act', 'closeAll');

      // 4) Curated starter orders: Day 1 = 3 nearby Welcome/Bonsai tasks (all 8 tools owned); Day 2 = 4 near-ring tasks; Day 5 (day:4) unchanged full pool.
      const FAR_ZONES = new Set(['hixson', 'children', 'perry', 'canopy', 'southern', 'lawn']);
      const NEAR_RING = new Set(['welcome', 'cafe', 'pavilion', 'pinewind', 'chapel', null]);
      s = await garden(t, { seed: 3, day: 0, at: 'board', time: 360 });
      t.equal(s.invSlots.slice(0, 8).filter(Boolean).length, 8, 'all 8 tools remain owned on Day 1 (CD-WF6-01)');
      t.equal(s.orders.length, 3, `Day 1 generates exactly 3 curated starter orders (got ${s.orders.length})`);
      t.expect(s.orders.every((o) => o.zone === 'welcome'), `seed 3 Day 1 orders are all in Welcome/Bonsai (${s.orders.map((o) => o.id).join(', ')})`);
      t.expect(s.orders.every((o) => !FAR_ZONES.has(o.zone)), 'Day 1 has zero far-peninsula orders');

      // Also check seed 7 (which has 0 welcome weeds) still gets 3 nearby solvable orders with 0 far-peninsula orders.
      const s7d0 = await garden(t, { seed: 7, day: 0, at: 'board', time: 360 });
      t.equal(s7d0.orders.length, 3, `seed 7 Day 1 still has 3 curated starter orders (${s7d0.orders.map((o) => o.id).join(', ')})`);
      t.expect(s7d0.orders.every((o) => NEAR_RING.has(o.zone)), `seed 7 Day 1 orders stay in Welcome/near ring (${s7d0.orders.map((o) => o.id).join(', ')})`);

      // Day 2 (day: 1): <= 4 near-ring tasks, zero far-peninsula orders.
      const s3d1 = await garden(t, { seed: 3, day: 1, at: 'board', time: 360 });
      t.expect(s3d1.orders.length >= 3 && s3d1.orders.length <= 4, `Day 2 generates 3-4 near-ring orders (got ${s3d1.orders.length})`);
      t.expect(s3d1.orders.every((o) => NEAR_RING.has(o.zone)), `Day 2 orders stay strictly in near ring (${s3d1.orders.map((o) => o.id).join(', ')})`);

      // Day 5 (day: 4): full deterministic pool resumes cleanly.
      const s11a = await garden(t, { seed: 11, day: 4 });
      const s11b = await garden(t, { seed: 11, day: 4 });
      t.equal(s11a.orders.map((o) => o.id), s11b.orders.map((o) => o.id), 'day 4 order generation remains deterministic');
      t.expect(s11a.orders.length >= 5, `day 4 resumes full board (${s11a.orders.length} orders)`);
    },
  },
];
