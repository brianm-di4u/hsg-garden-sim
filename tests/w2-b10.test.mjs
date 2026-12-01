// Wave 2 Batch W2-B10 regression tests:
// - W1-P-N04: Chipmunk Cafe daytime + evening hours during Holiday Lights & interactive lit hl:cocoa stand
import { garden, yd, standBy, useOn } from './helpers.mjs';

export const tests = [
  {
    name: 'W1-P-N04: Chipmunk Cafe open 10 AM-3 PM AND 4:40-9:30 PM during Holiday Lights, plus interactive lit hl:cocoa stand',
    viewports: ['desktop'],
    async run(t) {
      // 1) Holiday Lights daytime (Fall 26 11:00 = 660): Cafe opens and stocks cocoa ($4) + grill items.
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'cafeDoor', time: 660, money: 50 });
      await t.game('act', 'interact');
      let s = await t.state();
      t.equal(s.modal, 'shop', 'Chipmunk Cafe opens during Holiday Lights daytime (11:00 AM)');
      const dayShopTxt = await t.page.textContent('#screen');
      t.expect(/Hot chocolate/.test(dayShopTxt) && /Chipmunk club sandwich/.test(dayShopTxt), 'Holiday Lights daytime Cafe menu stocks hot chocolate and grill items');
      await t.game('act', 'closeAll');
      t.equal(await t.game('act', 'buy', 'cafe', 'cocoa', 1), true, 'can buy cocoa ($4) at Cafe during Holiday Lights daytime');
      t.equal((await t.state()).money, 46, 'cocoa deducts $4');

      // 2) Between daytime and evening shift (15:30 = 930): Cafe is closed.
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'cafeDoor', time: 930, money: 50 });
      t.equal(await t.game('act', 'buy', 'cafe', 'cocoa', 1), false, 'Cafe is closed between 3:00 PM and 4:40 PM');

      // 3) Holiday Lights evening (18:00 = 1080): Cafe is open again.
      await garden(t, { seed: 7, day: yd('wi', 3), at: 'cafeDoor', time: 1080, money: 50 });
      await t.game('act', 'interact');
      t.equal((await t.state()).modal, 'shop', 'Chipmunk Cafe opens during Holiday Lights evening (6:00 PM)');
      await t.game('act', 'closeAll');

      // 4) Closed Holiday Lights holidays (Thanksgiving fa 27, Christmas wi 8): Cafe remains closed.
      await garden(t, { seed: 7, day: yd('fa', 27), at: 'cafeDoor', time: 720, money: 50 });
      t.equal(await t.game('act', 'buy', 'cafe', 'cocoa', 1), false, 'Cafe stays closed on Thanksgiving');

      // 5) Interactive lit hl:cocoa stand on Holiday Lights evening serves hot chocolate directly on the Great Lawn.
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'lawnEast', time: 1100, money: 20 });
      const cocoaMarker = (await t.game('act', 'markers')).find((m) => m.item === 'hl:cocoa');
      t.expect(!!cocoaMarker, 'hl:cocoa display marker exists');

      // When dark (not lit), interacting does NOT serve cocoa; reel still repairs it cleanly.
      await t.game('setState', { disp: { [cocoaMarker.id]: { st: 'dark' } }, energy: 50 });
      await standBy(t, cocoaMarker.x, cocoaMarker.y);
      t.expect(/Fix dead strand/.test(await t.game('act', 'describe')), 'dark hl:cocoa still prompts repair');
      await useOn(t, 'reel', cocoaMarker.x, cocoaMarker.y);
      t.equal((await t.game('act', 'markers')).find((m) => m.id === cocoaMarker.id).st, 'ok', 'reel repairs dark hl:cocoa to ok');

      // Now lit on Holiday Lights evening: prompt advertises hot chocolate, interacting while tired restores +15 energy for $4.
      await t.game('setState', { energy: 50, money: 20 });
      await standBy(t, cocoaMarker.x, cocoaMarker.y);
      const standPrompt = await t.game('act', 'describe');
      t.expect(/hot chocolate/i.test(standPrompt), `lit hl:cocoa evening prompt offers hot chocolate ("${standPrompt}")`);
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.money, 16, 'lit hl:cocoa stand charges $4');
      t.equal(s.energy, 65, 'lit hl:cocoa stand serves hot chocolate directly (+15 energy)');

      // When already at full energy, lit hl:cocoa packs a cocoa to go into Pack.
      await t.game('setState', { energy: 100, money: 20 });
      await t.game('act', 'interact');
      s = await t.state();
      t.equal(s.money, 16, 'to-go cocoa at lit hl:cocoa stand charges $4');
      t.expect(s.inv.some((i) => i.id === 'cocoa'), 'to-go cocoa added to Pack when already at full energy');
    },
  },
  {
    name: 'W1-S2-15: zero silent mismatches on wrong tools and missing consumables (stale mulch, annuals, frost cloth, limb, water refill)',
    viewports: ['desktop'],
    async run(t) {
      // 1) Stale mulch bed with ZERO pine straw in Pack -> describeTarget and useAt emit Greenhouse pine straw hints (never silent).
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      await t.game('act', 'returnSupplies'); // strip starting straw so consumable is missing
      const staleTile = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => !gm.S.weeds[kk] && !window.__game.act('blocked', +kk.split(',')[0], +kk.split(',')[1] + 1));
        gm.S.mulch[k] = -100;
        return k.split(',').map(Number);
      });
      await standBy(t, staleTile[0], staleTile[1]);
      await t.game('act', 'selectItem', 'pruners');
      const stalePrompt = await t.game('act', 'describe');
      t.expect(/Needs pine straw \(Greenhouse\)/i.test(stalePrompt), `missing pine straw prompt names Greenhouse ("${stalePrompt}")`);
      await t.game('act', 'useAt', staleTile[0], staleTile[1]);
      let s = await t.state();
      t.expect(s.toasts.some((x) => /Needs pine straw from the Greenhouse/i.test(x)), 'missing pine straw toast guides player to Greenhouse');

      // 2) Empty summer-annual display bed with ZERO annuals -> describeTarget and useAt emit Greenhouse annuals hints.
      await garden(t, { seed: 7, day: yd('sp', 20), at: 'gate', time: 620 });
      await t.game('act', 'returnSupplies');
      const emptyBed = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => !window.__game.act('blocked', +kk.split(',')[0], +kk.split(',')[1] + 1));
        delete gm.S.beds[k]; delete gm.S.weeds[k]; gm.S.mulch[k] = gm.S.day;
        return k.split(',').map(Number);
      });
      await standBy(t, emptyBed[0], emptyBed[1]);
      await t.game('act', 'selectItem', 'pruners');
      const annPrompt = await t.game('act', 'describe');
      t.expect(/Needs summer annuals \(Greenhouse\)/i.test(annPrompt), `missing annuals prompt names Greenhouse ("${annPrompt}")`);
      await t.game('act', 'useAt', emptyBed[0], emptyBed[1]);
      s = await t.state();
      t.expect(s.toasts.some((x) => /Needs summer annuals from the Greenhouse/i.test(x)), 'missing annuals toast guides player to Greenhouse');

      // 3) Freeze tonight uncovered tulip bed with ZERO frost cloth -> describeTarget and useAt emit frost cloth hints.
      await garden(t, { seed: 7, day: yd('sp', 3), at: 'gate', time: 620 });
      await t.game('act', 'returnSupplies');
      await t.game('setState', { freezeTonight: true });
      const frTile = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const k = gm.tulipTiles.find((kk) => gm.S.beds[kk]?.p === 'tulip' && !gm.S.weeds[kk] && !window.__game.act('blocked', +kk.split(',')[0], +kk.split(',')[1] + 1));
        gm.S.mulch[k] = gm.S.day;
        return k.split(',').map(Number);
      });
      await standBy(t, frTile[0], frTile[1]);
      await t.game('act', 'selectItem', 'pruners');
      const frPrompt = await t.game('act', 'describe');
      t.expect(/Needs frost cloth \(Greenhouse\)/i.test(frPrompt), `missing frost cloth prompt names Greenhouse ("${frPrompt}")`);
      await t.game('act', 'useAt', frTile[0], frTile[1]);
      s = await t.state();
      t.expect(s.toasts.some((x) => /Needs frost cloth from the Greenhouse/i.test(x)), 'missing frost cloth toast guides player to Greenhouse');

      // 4) Explicit wrong tool with Smart Auto-Use disabled (limb + water refill): emits warm 'Needs the pruning saw' / 'Needs the watering can' hints (zero silent no-ops).
      await garden(t, { seed: 7, day: 3, at: 'gate', time: 620 });
      await t.page.evaluate(() => { window.__gwApp.gm.smartAuto = false; });
      await t.game('setState', { objs: { '90,52': { t: 'limb', hp: 2 } }, can: 2 });
      await useOn(t, 'pruners', 90, 52);
      s = await t.state();
      t.expect(s.toasts.some((x) => /Needs the pruning saw/i.test(x)), 'wrong tool on fallen limb with smartAuto off emits pruning saw hint');

      // Water tile refill hint when holding wrong tool with smartAuto off and non-full can.
      const waterTile = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        for (let y = 10; y < 80; y++) for (let x = 10; x < 110; x++) {
          const g = gm.world.g[y * 120 + x];
          if ((g === 4 || g === 6 || g === 7) && !window.__game.act('blocked', x, y + 1)) return [x, y];
        }
        return null;
      });
      t.expect(!!waterTile, 'found accessible water tile');
      await useOn(t, 'pruners', waterTile[0], waterTile[1]);
      s = await t.state();
      t.expect(s.toasts.some((x) => /Needs the watering can to refill water/i.test(x)), 'wrong tool on water tile with smartAuto off emits watering can refill hint');
    },
  },
  {
    name: 'W1-S5-03: Tomas 3-heart free sandwich/cocoa, shy peahens, rainstorm auto-hydration + water suppression (bonsai kept), and wading pools excluded from koi',
    viewports: ['desktop'],
    async run(t) {
      // 1) Tomas 3-heart free daily sandwich/cocoa at Chipmunk Cafe (works even at $0, once per day, resets next day).
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'cafeDoor', time: 660, money: 0 });
      await t.game('setState', { npcs: { tomas: { pts: 60 } } }); // 3 hearts
      await t.game('act', 'interact');
      let s = await t.state();
      t.equal(s.modal, 'shop', 'Cafe opens at 3 hearts');
      const cafeTxt = await t.page.textContent('#screen');
      t.expect(/on the house/i.test(cafeTxt) && /Free/.test(cafeTxt), 'Cafe UI advertises Tomas 3-heart free daily sandwich/cocoa');
      await t.game('act', 'closeAll');

      t.equal(await t.game('act', 'buy', 'cafe', 'sandwich', 1), true, 'Tomas 3-heart grants 1 free sandwich even with $0');
      s = await t.state();
      t.equal(s.money, 0, 'free sandwich charges $0');
      t.expect(s.inv.some((i) => i.id === 'sandwich'), 'free sandwich added to Pack');
      // Second sandwich same day is NOT free (fails at $0).
      t.equal(await t.game('act', 'buy', 'cafe', 'sandwich', 1), false, 'second sandwich same day is not free');
      // Sleep to next open day (fa 28, since fa 27 is Thanksgiving) -> comp resets and works on cocoa!
      await t.game('act', 'sleepSkip');
      await t.game('act', 'sleepSkip');
      await t.game('setState', { time: 660, money: 0 });
      t.equal(await t.game('act', 'buy', 'cafe', 'cocoa', 1), true, 'next open day resets Tomas 3-heart comp for cocoa');
      t.expect((await t.state()).inv.some((i) => i.id === 'cocoa'), 'free cocoa added to Pack');

      // 2) Shy peahens (hen1/hen2): step back when player moves within 1.5 tiles; walk calmly past when player is stationary.
      await garden(t, { seed: 7, day: 5, tx: 84, ty: 41, time: 620 });
      const shyCheck = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const hen = gm.S.peafowl.find((b) => b.id === 'hen1');
        // Place stationary player at (84.5, 41.9) and hen1 1.0 tile east walking west toward player.
        gm.S.player.x = 84.5; gm.S.player.y = 41.9; gm.S.player.moving = false;
        hen.x = 85.5; hen.y = 41.9; hen.tx = 83.5; hen.ty = 41.9; hen.mode = 'walk'; hen.shy = false; hen.t = 0;
        return { x0: hen.x };
      });
      await t.game('step', 9);
      const calmState = await t.page.evaluate(() => {
        const hen = window.__gwApp.gm.S.peafowl.find((b) => b.id === 'hen1');
        return { x: hen.x, shy: !!hen.shy };
      });
      t.equal(calmState.shy, false, 'stationary player does not startle peahen');
      t.expect(calmState.x < shyCheck.x0, `peahen walks calmly past stationary player (${shyCheck.x0} -> ${calmState.x.toFixed(2)})`);

      // Now move the player while within 1.5 tiles -> peahen gets shy and steps away!
      const moveStart = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const hen = gm.S.peafowl.find((b) => b.id === 'hen1');
        gm.S.player.x = 84.5; gm.S.player.y = 41.9;
        hen.x = 85.4; hen.y = 41.9; hen.mode = 'peck'; hen.shy = false; hen.t = 200;
        return hen.x;
      });
      await t.page.keyboard.down('ArrowRight');
      await t.game('step', 12);
      await t.page.keyboard.up('ArrowRight');
      const startled = await t.page.evaluate(() => {
        const hen = window.__gwApp.gm.S.peafowl.find((b) => b.id === 'hen1');
        return { x: hen.x, tx: hen.tx, shy: !!hen.shy, mode: hen.mode };
      });
      t.equal(startled.shy, true, 'moving player within 1.5 tiles triggers peahen shyness');
      t.expect(startled.x > moveStart || startled.tx > moveStart + 0.5, `startled peahen steps back away from moving player (${moveStart} -> x=${startled.x.toFixed(2)}, tx=${startled.tx.toFixed(2)})`);

      // 3) Rainstorm auto-hydrates outdoor beds/shrubs and suppresses outdoor watering orders while keeping sheltered bonsai active.
      // Seed 7, day yd('su', 5) -> sleepSkip -> yd('su', 6) rolls weather: 'rain'!
      await garden(t, { seed: 7, day: yd('su', 5), at: 'gate', time: 600 });
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const S = gm.S;
        // Make an outdoor hydrangea dry + an annual bed dry, keep bonsai dry too.
        for (const [k, o] of Object.entries(S.objs)) {
          if (o.t === 'plant' && (o.k === 'hydrangea' || o.k === 'bonsai')) o.hp = 30;
        }
        const tk = gm.tulipTiles[0];
        S.beds[tk] = { p: 'annual', c: 0, dry: true };
      });
      await t.game('act', 'sleepSkip');
      s = await t.state();
      t.equal(s.weather, 'rain', 'seed 7 Summer 6 rolls natural rain');
      const rainRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const S = gm.S;
        const hyds = Object.entries(S.objs).filter(([, o]) => o.t === 'plant' && o.k === 'hydrangea');
        const allHydWatered = hyds.length > 0 && hyds.every(([k, o]) => !!S.watered[k] && o.hp >= 60);
        const tk = gm.tulipTiles[0];
        const annualHydrated = !!S.watered[tk] && !S.beds[tk].dry;
        const bonsaiStillUnwatered = gm.bonsai.length > 0 && gm.bonsai.every((k) => !S.watered[k]);
        return { allHydWatered, annualHydrated, bonsaiStillUnwatered };
      });
      t.equal(rainRes.allHydWatered, true, 'rain auto-hydrates outdoor thirsty shrubs (watered + hp >= 60)');
      t.equal(rainRes.annualHydrated, true, 'rain auto-hydrates outdoor annual beds');
      t.equal(rainRes.bonsaiStillUnwatered, true, 'sheltered bonsai remain unwatered during rain');
      t.equal(s.orders.some((o) => o.type === 'water'), false, 'outdoor watering orders are suppressed during rain');
      t.equal(s.orders.some((o) => o.type === 'bonsai'), true, 'sheltered bonsai watering order remains active during rain');

      // 4) Children's Adventure Garden wading pools (gm.world.pools) excluded from gm.pondTiles, koi recording, and koi rendering.
      await garden(t, { seed: 7, day: 5, tx: 62, ty: 31, time: 620 });
      const poolAudit = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const pools = [...gm.world.pools];
        const overlap = pools.filter((k) => gm.pondTiles.includes(k));
        return { pools, overlap, pondCount: gm.pondTiles.length };
      });
      t.equal(poolAudit.overlap, [], 'gm.pondTiles excludes every Children\'s wading pool in gm.world.pools');
      t.expect(poolAudit.pondCount > 10, `Pine Wind koi pond still has ${poolAudit.pondCount} pondTiles`);

      // Raking leaves on Children's wading pool (62, 30) credits children 'rake' order, NOT Pine Wind 'koi' order!
      await t.game('setState', {
        leaves: { '62,30': 2 },
        orders: [
          { id: 'koi:pinewind', type: 'koi', zone: 'pinewind', n: 2, prog: 0, done: false, pay: 8, title: 'Skim koi pond', unit: 'tiles' },
          { id: 'rake:children', type: 'rake', zone: 'children', n: 2, prog: 0, done: false, pay: 8, title: 'Rake children', unit: 'tiles' },
        ],
      });
      await useOn(t, 'rake', 62, 30);
      s = await t.state();
      t.equal(s.orders.find((o) => o.type === 'koi').prog, 0, 'raking leaves off Children\'s wading pool does NOT credit Pine Wind koi order');
      t.equal(s.orders.find((o) => o.type === 'rake').prog, 1, 'raking leaves off Children\'s wading pool credits children rake order');
    },
  },
  {
    name: 'W1-S5-02: leaf-reactive Sugg G-scale model train + whistle, visible Year-2/3 utility cart, and distinct arched Full Moon / Sunrise / Floating Cloud bridges',
    viewports: ['desktop'],
    async run(t) {
      // 1) Sugg Model Train Garden: locomotive + 2 cars loop G.RAIL, halt on leaves, whistle back to life when raked clear, and honor reduced-motion.
      await garden(t, { seed: 7, day: 5, at: 'trainYard', time: 720 });
      await t.waitForStable();
      await t.game('setState', { leaves: {} });
      let s = await t.state();
      const pos0 = s.train.pos;
      t.expect(s.train.speed > 0.02, `model train runs smoothly on clear rails (speed=${s.train.speed})`);
      s = await t.game('step', 45);
      t.expect(s.train.pos !== pos0 && s.train.speed > 0.02, `model train advances along G.RAIL (${pos0} -> ${s.train.pos})`);
      await t.shot('w2-b10-sugg-model-train');

      // Put leaves on the rails -> train decelerates and halts (blocked = true, speed = 0).
      await t.game('setState', { leaves: { '80,36': 2, '81,36': 2 } });
      s = await t.game('step', 30);
      t.equal(s.train.blocked, true, 'leaves on G.RAIL block the model train');
      t.equal(s.train.speed, 0, 'model train physically halts when leaves block rails');
      const haltedPos = s.train.pos;
      s = await t.game('step', 10);
      t.equal(s.train.pos, haltedPos, 'halted model train stays stopped until rails are cleared');

      // Rake the leaves clear -> train whistles back to life and accelerates again!
      await useOn(t, 'rake', 80, 36);
      await useOn(t, 'rake', 81, 36);
      s = await t.game('step', 20);
      t.equal(s.train.blocked, false, 'raking rail leaves clears train block');
      t.expect(s.train.whistleT > 0, `model train whistles back to life (whistleT=${s.train.whistleT})`);
      t.expect(s.train.speed > 0.02, `model train accelerates back to cruising speed (${s.train.speed})`);
      t.expect(s.toasts.some((x) => /model train whistles/i.test(x)), 'whistle toast celebrates train restarting');

      // Verify whistle audio cue renders cleanly without clipping at full volume (WAVE-STANDARDS §7).
      const wAudio = await t.page.evaluate(async () => {
        window.__FV = { volume: 1 };
        const r = await window.__game.audioRender('whistle', 1.5);
        delete window.__FV;
        return r;
      });
      t.expect(wAudio.peak > 0.01 && wAudio.peak < 0.95, `whistle cue renders cleanly without clipping at full volume (peak=${wAudio.peak})`);

      // Reduced motion: train renders cleanly with 0 ambient particles spawned.
      await t.page.evaluate(() => { window.__gwScene.R.reduced = true; window.__gwScene.R.particles.length = 0; });
      await t.game('step', 20);
      t.equal((await t.state()).particles, 0, 'reduced-motion keeps train particle count at 0');
      await t.page.evaluate(() => { window.__gwScene.R.reduced = false; });

      // 2) Visible Tier-2/3 electric utility cart on paved paths (dismounts on soft soil/beds).
      await garden(t, { seed: 7, day: 5, tx: 76, ty: 49, time: 720 });
      await t.game('setState', { tier: 2 });
      t.equal((await t.state()).player.onCart, true, 'Tier-2 utility cart renders visibly on paved path');
      await t.game('setState', { player: { tx: 64, ty: 42 } });
      t.equal((await t.state()).player.onCart, false, 'Tier-2 utility cart dismounts cleanly onto soft lawn/beds');

      // 3) Distinct arched stone/timber railings on Full Moon (68,58..59), Sunrise (73,64), and Floating Cloud (60,72) bridges.
      await garden(t, { seed: 7, day: yd('sp', 12), tx: 69, ty: 61, time: 720 });
      await t.waitForStable();
      const brCheck = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        const CHUNK = 16, u = sc.R.cu;
        const sampleAt = (wx, wy) => {
          gm.S.player.x = wx; gm.S.player.y = wy; sc.snapCamera(gm); window.__game.act('render');
          const cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK);
          const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|0'));
          const ch = key ? sc.R.chunks.get(key) : null;
          if (!ch) return null;
          const x0 = Math.max(0, Math.round((wx - cx * CHUNK) * u)), y0 = Math.max(0, Math.round((wy - cy * CHUNK) * u));
          const d = ch.getContext('2d').getImageData(Math.max(0, x0 - 2), Math.max(0, y0 - 2), 5, 5).data;
          let r = 0, g = 0, b = 0, n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
          return { r: +(r / n).toFixed(1), g: +(g / n).toFixed(1), b: +(b / n).toFixed(1) };
        };
        const fullMoonDeck = sampleAt(68.4, 58.4);
        const sunriseRail = sampleAt(73.05, 64.5); // west arched cedar-vermilion rail on N-S Sunrise Bridge
        const sunriseDeck = sampleAt(73.5, 64.5);
        const cloudDeck = sampleAt(60.4, 72.4);
        return { fullMoonDeck, sunriseRail, sunriseDeck, cloudDeck };
      });
      // Sunrise Bridge has warm cedar-vermilion arched vertical timber rails (r clearly > b + 35) vs stone bridges.
      t.expect(brCheck.sunriseRail && (brCheck.sunriseRail.r - brCheck.sunriseRail.b) > 35,
        `Sunrise Bridge (73,64) renders distinct arched warm cedar-vermilion vertical rails (${JSON.stringify(brCheck.sunriseRail)})`);
      // Floating Cloud Bridge (60,72) uses paler silver-granite stone deck than Full Moon's warmer sandstone (68,58).
      t.expect(brCheck.cloudDeck && brCheck.fullMoonDeck && (brCheck.cloudDeck.r + brCheck.cloudDeck.g + brCheck.cloudDeck.b) > (brCheck.fullMoonDeck.r + brCheck.fullMoonDeck.g + brCheck.fullMoonDeck.b) + 15,
        `Floating Cloud Bridge (${JSON.stringify(brCheck.cloudDeck)}) is visibly distinct paler granite than Full Moon Bridge (${JSON.stringify(brCheck.fullMoonDeck)})`);
      await t.game('act', 'teleport', 72, 63, 'down');
      await t.shot('w2-b10-sunrise-bridge');
    },
  },
];
