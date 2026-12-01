// Wave 2 Batch W2-B21 regression tests: W2-S5-01 (7 cedar fingerposts + Brochure Map M),
// W2-S5-02 (framed Yard exits, Day-1 west breadcrumbs, trailhead framing, unread plaque glints),
// W2-S5-03 (Perry softened corners, Koi bench, vista pan, upgraded landmarks, Klipsch stone, Camellia/Southern plaques).
import { garden, yd, standBy, click, contrastReport } from './helpers.mjs';

export const tests = [
  {
    name: 'W2-S5-01: 7 off-path cedar fingerposts clear of LOOP/places/markers and on-demand Illustrated Garvan Brochure Map (M)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('fa', 26), at: 'board', time: 1100 });
      await t.waitForStable();

      // 1) Zero permanent HUD minimap or off-screen GPS arrows (CD-WF6-03, CD-WF2-05).
      const hudCheck = await t.page.evaluate(() => ({
        minimap: !!document.querySelector('#minimap, .minimap, #hud canvas'),
        mapModalOpen: !!document.querySelector('#brochure-map'),
      }));
      t.equal(hudCheck, { minimap: false, mapModalOpen: false }, 'zero permanent HUD minimap during gameplay (CD-WF6-03)');

      // 2) Verify all 7 canonical cedar fingerposts on verified soft() ground clear of LOOP, LOOP+(1,1), places, and markers.
      const fpCheck = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, w = gm.world, W = 120;
        const fps = w.fixed.filter((f) => f.t === 'fingerpost');
        const softSet = new Set([0, 1, 13]); // GRASS, FOREST, LAWN
        const loopSet = new Set(w.routes.loop.flatMap(([x, y]) => [`${x},${y}`, `${x + 1},${y + 1}`]));
        const placeSet = new Set(Object.values(w.places).map((p) => `${p.x},${p.y}`));
        const markSet = new Set(w.markers.map((m) => `${m.x},${m.y}`));
        const ids = fps.map((f) => f.id);
        const onSoft = fps.every((f) => softSet.has(w.g[f.y * W + f.x]));
        const clearOfLoop = fps.every((f) => !loopSet.has(`${f.x},${f.y}`));
        const clearOfPlaces = fps.every((f) => !placeSet.has(`${f.x},${f.y}`));
        const clearOfMarkers = fps.every((f) => !markSet.has(`${f.x},${f.y}`));
        const allBlocked = fps.every((f) => window.__game.act('blocked', f.x, f.y));
        // Verify cedar fingerpost sprite uses zero #1a1612 black ink.
        const sp = window.__gwScene.art.objSprite(fps[0], { sea: 'sp' }, 48);
        const d = sp.getContext('2d').getImageData(0, 0, sp.width, sp.height).data;
        let ink = 0, pine = 0, cedar = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 180) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (d[i + 3] >= 220 && r <= 32 && g <= 28 && b <= 24) ink++;
          if (r >= 20 && r <= 48 && g >= 38 && g <= 68 && b >= 26 && b <= 52) pine++;
          if (r > g + 10 && g > b + 10 && r > 90) cedar++;
        }
        return { count: fps.length, ids, onSoft, clearOfLoop, clearOfPlaces, clearOfMarkers, allBlocked, ink, pine, cedar, fp0: { x: fps[0].x, y: fps[0].y } };
      });
      const wantIds = ['fp_yard_west', 'fp_yard_north', 'fp_welcome_plaza', 'fp_pinewind_split', 'fp_promenade_west', 'fp_canopy_hub', 'fp_west_peninsula'];
      t.equal(fpCheck.count, 7, 'exactly 7 canonical cedar fingerposts exist');
      t.equal(fpCheck.ids, wantIds, 'all 7 canonical fingerpost IDs match WF-2 contract');
      t.equal(fpCheck.onSoft, true, 'all 7 fingerposts sit on off-path soft() terrain');
      t.equal(fpCheck.clearOfLoop, true, 'all 7 fingerposts stay clear of LOOP and LOOP+(1,1)');
      t.equal(fpCheck.clearOfPlaces, true, 'all 7 fingerposts stay clear of named places');
      t.equal(fpCheck.clearOfMarkers, true, 'all 7 fingerposts stay clear of FALL_SPOTS/HL_SPOTS markers');
      t.equal(fpCheck.allBlocked, true, 'fingerposts are solid fixed objects');
      t.equal(fpCheck.ink, 0, 'cedar fingerpost sprite uses zero #1a1612 black ink');
      t.expect(fpCheck.cedar >= 25 && fpCheck.pine >= 25, `fingerpost renders cedar post + dark-pine blades (cedar=${fpCheck.cedar}, pine=${fpCheck.pine})`);

      // 3) Stand by fp_yard_west, verify prompt & fingerpost modal + Open Brochure Map CTA.
      await standBy(t, fpCheck.fp0.x, fpCheck.fp0.y);
      t.equal(await t.game('act', 'describe'), 'Read trail fingerpost', 'fingerpost shows clear Read prompt');
      await t.game('act', 'interact');
      t.equal((await t.state()).modal, 'fingerpost', 'interacting with fingerpost opens trail directions modal');
      const fpTxt = await t.page.textContent('#screen');
      t.expect(/Welcome Gate, Bonsai & Pine Wind/.test(fpTxt) && /Parking & Anthony Chapel/.test(fpTxt), 'fp_yard_west lists both directional blades');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'fingerpost modal passes WCAG contrast');
      await click(t, 'openMap');
      t.equal((await t.state()).modal, 'journal', 'Open Brochure Map CTA opens Journal on Map tab');
      t.equal(await t.page.evaluate(() => document.querySelector('#jtab-map')?.getAttribute('aria-selected')), 'true', 'Map tab is selected');
      await t.game('act', 'closeAll');

      // 4) Hotkey M opens Brochure Map tab directly and toggles closed cleanly; verify all shaped pins (order diamond, wedding heart, dark light !, Ruth hotspot star, player chevron, staff initials).
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        S.npcs.ruth.pts = 60; // enable Ruth 3-heart hotspot pin
        S.npcs.ruth.hidden = false; S.npcs.ruth.x = 89.5; S.npcs.ruth.y = 49.5;
        S.wedding = { venue: 'chapel', name: 'Anthony Chapel', at: 840, setup: false, struck: false, checked: false };
        const hl0 = gm.world.markers.find((m) => m.show === 'hl' && !m.wrap);
        if (hl0) S.disp[hl0.id] = { st: 'dark' };
        S.orders = [{ id: 'weed:welcome', type: 'weed', zone: 'welcome', n: 3, prog: 0, done: false, pay: 8, title: 'Weed the beds · Welcome Center', unit: 'tiles' }];
        for (let x = 84; x <= 93; x++) S.litter[x + ',50'] = 'litter';
        gm.zcache = null;
      });
      const beforePos = (await t.state()).player;
      await t.page.keyboard.press('KeyM');
      t.equal((await t.state()).modal, 'journal', 'KeyM opens Journal Brochure Map');
      const mapAudit = await t.page.evaluate(() => {
        const cv = document.getElementById('brochure-map');
        const d = cv ? cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data : [];
        let water = 0, parchment = 0, trailInk = 0, gold = 0, rose = 0, coral = 0;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (b > 100 && b > r + 40) water++;
          if (r > 225 && g > 215 && b > 195) parchment++;
          if (r >= 20 && r <= 42 && g >= 40 && g <= 62 && b >= 28 && b <= 48) trailInk++;
          if (r > 215 && g > 165 && b < 100) gold++;
          if (r > 220 && g > 110 && g < 165 && b > 140 && b < 190) rose++;
          if (r > 225 && g > 70 && g < 115 && b > 55 && b < 100) coral++;
        }
        const zoneBtns = [...document.querySelectorAll('[data-act="mapZone"]')].length;
        const legend = document.querySelector('.map-leg')?.textContent || '';
        return { hasCanvas: !!cv, water, parchment, trailInk, gold, rose, coral, zoneBtns, legend };
      });
      t.equal(mapAudit.hasCanvas, true, 'Brochure Map renders procedural #brochure-map canvas');
      t.equal(mapAudit.zoneBtns, 14, 'Brochure Map lists all 14 selectable peninsula zones');
      t.expect(mapAudit.water > 5000 && mapAudit.parchment > 3000 && mapAudit.trailInk > 500,
        `Brochure Map draws Lake Hamilton shoreline, parchment peninsula & pine-ink trails (w=${mapAudit.water}, p=${mapAudit.parchment}, ink=${mapAudit.trailInk})`);
      t.expect(mapAudit.gold > 30 && mapAudit.rose > 12 && mapAudit.coral > 20,
        `Brochure Map draws shaped Marigold order/player, Rose wedding heart & Coral fault/hotspot pins (gold=${mapAudit.gold}, rose=${mapAudit.rose}, coral=${mapAudit.coral})`);
      t.expect(/You/.test(mapAudit.legend) && /Order/.test(mapAudit.legend) && /Wedding/.test(mapAudit.legend) && /Dark light/.test(mapAudit.legend) && /Ruth hotspot/.test(mapAudit.legend),
        'Brochure Map legend documents all non-color-only pin shapes');
      t.equal((await contrastReport(t.page)).fails.length, 0, 'Brochure Map passes WCAG contrast');
      await t.checkLayout();
      await t.shot('w2-b21-brochure-map');

      // Selecting another zone inspects status without teleporting the player!
      await click(t, 'mapZone', 'perry');
      const infoTxt = await t.page.textContent('.map-info');
      t.expect(/Perry Wildflower Overlook/.test(infoTxt), 'selecting a zone button updates Brochure Map inspector');
      const afterPos = (await t.state()).player;
      t.equal([afterPos.tx, afterPos.ty], [beforePos.tx, beforePos.ty], 'inspecting a Brochure Map zone does NOT teleport the player');

      // Pressing M again closes Brochure Map cleanly.
      await t.page.keyboard.press('KeyM');
      t.equal((await t.state()).modal, null, 'pressing M again toggles Brochure Map closed');
    },
  },
  {
    name: 'W2-S5-02: Maintenance Yard exit walkway triangle, Day-1 west breadcrumb arc & Ruth/George cues, off-loop trailhead framing, and unread plaque quill glint',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Frame 1 on Day 1: Maintenance Yard walkway triangle reaches both west & north framed exits;
      //    3-item starter breadcrumb arc pulls west along SERVICE_WEST; George spawns on Welcome Plaza east edge (92,50); Ruth cues west exit.
      const s0 = await garden(t, { seed: 3, day: 0, at: 'board', time: 360 });
      await t.waitForStable();
      const yardCheck = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, w = gm.world, gAt = (x, y) => w.g[y * 120 + x];
        const westExitPath = [[106, 66], [104, 66], [102, 66]].every(([x, y]) => gAt(x, y) === 14);
        const storageWestPath = [[106, 72], [103, 72], [103, 68], [102, 68]].every(([x, y]) => gAt(x, y) === 14);
        const northExitPath = [[110, 65], [110, 61], [107, 61], [107, 59]].every(([x, y]) => gAt(x, y) === 14);
        const keepGravel = gAt(103, 67) === 18 && gAt(106, 60) === 18;
        const crumbs = [[104, 67], [100, 67], [95, 67]].map(([x, y]) => !!gm.S.litter[`${x},${y}`]);
        const sc = window.__gwScene;
        const viewX0 = sc.R.cam.x, viewX1 = sc.R.cam.x + sc.R.cssW / sc.R.ts;
        const crumb0InFrame1 = 104.5 >= viewX0 && 104.5 <= viewX1;
        const george = gm.S.peafowl.find((b) => b.id === 'george');
        return { westExitPath, storageWestPath, northExitPath, keepGravel, crumbs, crumb0InFrame1, george: george ? [Math.floor(george.x), Math.floor(george.y - 0.1)] : null };
      });
      t.equal(yardCheck.westExitPath, true, 'Barn walkway connects west to framed split-rail West Gate');
      t.equal(yardCheck.storageWestPath, true, 'Lights Storage walkway connects to framed split-rail West Gate');
      t.equal(yardCheck.northExitPath, true, 'Barn/Greenhouse walkway connects north to framed split-rail North Gate');
      t.equal(yardCheck.keepGravel, true, 'surrounding yard gravel tiles (103,67) & (106,60) stay intact');
      t.equal(yardCheck.crumbs, [true, true, true], 'Day-1 spawns 3-item starter breadcrumb arc west along SERVICE_WEST');
      t.equal(yardCheck.crumb0InFrame1, true, 'first west breadcrumb sits immediately inside Frame 1');
      t.equal(yardCheck.george, [92, 50], 'George spawns on Welcome Plaza east edge (92,50) on Day 1');
      if (t.viewport === 'desktop') await t.shot('w2-b21-yard-frame1');

      // Ruth's Day-1 dialogue explicitly directs player west past fingerpost and signs north for Parking & Chapel.
      const rTalk = await t.game('act', 'talk', 'ruth');
      t.expect(rTalk.lines.some((l) => /west gate.*fingerpost.*Welcome Center.*Parking and Anthony Chapel/i.test(l)),
        `Ruth Day-1 dialogue orients west exit & north exit (${rTalk.lines.join(' | ')})`);
      await t.game('act', 'closeAll');

      // 2) Off-loop trailhead framing pixels baked cleanly at TREEHOUSE_WALK / Fairy fork (64.2,21.7) and Camellia (38.9,50.8).
      const thCheck = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        const sample = (wx, wy, pred) => {
          gm.S.player.x = wx; gm.S.player.y = wy; sc.snapCamera(gm); window.__game.act('render');
          const CHUNK = 16, u = sc.R.cu, cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK);
          const key = [...sc.R.chunks.keys()].find((k) => k.includes(`|${cx},${cy}|`) && k.endsWith('|1|0'));
          const ch = key ? sc.R.chunks.get(key) : null;
          if (!ch) return 0;
          const x0 = Math.max(0, Math.round((wx - 0.35 - cx * CHUNK) * u)), y0 = Math.max(0, Math.round((wy - 0.35 - cy * CHUNK) * u));
          const d = ch.getContext('2d').getImageData(x0, y0, Math.round(u * 0.7), Math.round(u * 0.7)).data;
          let hits = 0;
          for (let i = 0; i < d.length; i += 4) if (pred(d[i], d[i + 1], d[i + 2])) hits++;
          return hits;
        };
        const fairyAccent = sample(64.2, 21.7, (r, g, b) => r > 170 && r > g + 50 && g > b + 10);
        const camelliaPetal = sample(38.9, 50.8, (r, g, b) => r > 195 && b > 105 && r > g + 40);
        return { fairyAccent, camelliaPetal };
      });
      t.expect(thCheck.fairyAccent >= 4, `Fairy Village fork stepping-stone & toadstool framing renders (${thCheck.fairyAccent} px)`);
      t.expect(thCheck.camelliaPetal >= 3, `Camellia Trailhead petal & timber kerb framing renders (${thCheck.camelliaPetal} px)`);

      // 3) Unread landmark plaque renders parchment-quill glint and clears once logged to S.almanac!
      await garden(t, { seed: 3, day: 0, at: 'gate', time: 700 });
      await t.waitForStable();
      const glintCheck = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        const sign = gm.world.fixed.find((f) => f.t === 'sign' && f.k === 'bonsai');
        gm.S.almanac = [];
        gm.S.player.x = sign.x + 0.5; gm.S.player.y = sign.y + 1.9; gm.S.player.face = 'up';
        sc.snapCamera(gm);
        const countGold = () => {
          window.__game.act('render');
          const c = sc.R.canvas, ctx = c.getContext('2d'), u = sc.R.u;
          const sx = Math.round((sign.x + 0.84 - sc.R.cam.x) * u), sy = Math.round((sign.y - 0.12 - sc.R.cam.y) * u), r = Math.max(6, Math.round(u * 0.3));
          const d = ctx.getImageData(Math.max(0, sx - r), Math.max(0, sy - r), r * 2, r * 2).data;
          let gold = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i] > 215 && d[i + 1] > 170 && d[i + 2] < 110) gold++;
          return gold;
        };
        const goldBefore = countGold();
        const unreadBefore = (sc.R.unreadSigns || []).includes('bonsai');
        window.__game.act('useAt', sign.x, sign.y); // reads plaque -> logs g-bonsai to S.almanac
        window.__game.act('closeAll');
        const goldAfter = countGold();
        const unreadAfter = (sc.R.unreadSigns || []).includes('bonsai');
        return { goldBefore, unreadBefore, goldAfter, unreadAfter, hasFact: gm.S.almanac.includes('g-bonsai') };
      });
      t.equal(glintCheck.unreadBefore, true, 'unread bonsai plaque flagged in R.unreadSigns');
      t.expect(glintCheck.goldBefore >= 8, `unread plaque renders warm gold/parchment quill glint (${glintCheck.goldBefore} px)`);
      t.equal(glintCheck.hasFact, true, 'reading plaque logs g-bonsai to S.almanac');
      t.equal(glintCheck.unreadAfter, false, 'read plaque clears from R.unreadSigns');
      t.expect(glintCheck.goldAfter < glintCheck.goldBefore, `quill glint clears once plaque is read (${glintCheck.goldBefore} -> ${glintCheck.goldAfter})`);
    },
  },
  {
    name: 'W2-S5-03: Perry wildflower corners, Koi bench + vista pan (reduced-motion-safe), upgraded falls/brides/grooms/Klipsch acoustic stone, and Camellia/Southern plaques',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Perry Wildflower Overlook softened corner pockets + 2 lake benches + 1 Koi Pond Meadow bench [74,66] = 8 total benches.
      await garden(t, { seed: 7, day: yd('su', 12), at: 'perry', time: 720 });
      await t.waitForStable();
      const perryRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, w = gm.world;
        const allCorners = [[9, 41], [15, 41], [9, 47], [15, 47]];
        const westCorners = [[9, 41], [9, 47]];
        const cornersSoftened = allCorners.every(([x, y]) => w.g[y * 120 + x] !== 14);
        const cornersWild = westCorners.every(([x, y]) => w.g[y * 120 + x] === 0 && gm.S.objs[`${x},${y}`]?.k === 'wildflower');
        const benches = w.fixed.filter((f) => f.t === 'bench');
        const hasKoiBench = benches.some((b) => b.x === 74 && b.y === 66);
        const hasPerry2 = benches.filter((b) => b.x <= 15 && b.y >= 41 && b.y <= 47).length === 2;
        return { cornersSoftened, cornersWild, benchCount: benches.length, hasKoiBench, hasPerry2 };
      });
      t.equal(perryRes.cornersSoftened, true, 'all 4 Perry Overlook outer corners softened off G.STONE slab');
      t.equal(perryRes.cornersWild, true, 'Perry Overlook lakeside corner pockets ([9,41], [9,47]) hold wildflowers');
      t.equal(perryRes.hasPerry2, true, 'Perry Overlook keeps 2 lake-facing benches ([10,43], [10,45])');
      t.equal(perryRes.hasKoiBench, true, 'Koi Pond Meadow bench placed at [74,66]');
      t.equal(perryRes.benchCount, 8, 'total scenic benches = 8 (5 trail + 2 Perry + 1 Koi Pond Meadow)');
      if (t.viewport === 'desktop') await t.shot('w2-b21-perry-corners');

      // 2) Bench rest triggers +5 energy once/day total, seasonal flavor, and reduced-motion-safe vista pan.
      await t.game('setState', { energy: 60 });
      await standBy(t, 10, 43);
      await t.game('act', 'interact');
      const vistaFull = await t.page.evaluate(() => {
        const sc = window.__gwScene, gm = window.__gwApp.gm;
        const v = sc.R.vista;
        if (v) v.t0 = performance.now() - v.ms * 0.5;
        sc.camera(gm);
        return { active: !!sc.R.vista, ox: sc.R.vista ? +sc.R.vista.ox.toFixed(2) : 0, energy: gm.S.energy, toast: window.__game.getState().toasts.slice(-1)[0] || '' };
      });
      t.equal(vistaFull.energy, 65, 'Perry bench rest restores +5 energy once/day');
      t.equal(vistaFull.active, true, 'bench rest initiates gentle vista pan');
      t.expect(vistaFull.ox < -2.0, `full-motion Perry vista pans smoothly west over Lake Hamilton (ox=${vistaFull.ox})`);
      t.expect(/Lake Hamilton.*Perry Overlook/i.test(vistaFull.toast), `Perry bench emits summer seasonal flavor ("${vistaFull.toast}")`);

      // In reduced motion, vista pan applies ZERO camera sliding offset!
      const vistaReduced = await t.page.evaluate(() => {
        const sc = window.__gwScene, gm = window.__gwApp.gm;
        const prev = sc.R.reduced;
        sc.R.reduced = true;
        sc.startVista(-3.2, 0, 2200);
        sc.R.vista.t0 = performance.now() - 1100;
        sc.camera(gm);
        const out = { ox: sc.R.vista.ox, oy: sc.R.vista.oy, reduced: sc.R.vista.reduced };
        sc.R.reduced = prev;
        sc.R.vista = null;
        return out;
      });
      t.equal(vistaReduced, { ox: 0, oy: 0, reduced: true }, 'reduced-motion vista pan applies zero camera sliding');

      // Koi Pond bench on same day gives 0 additional energy (once/day total cap per CD-WF1-06) + Koi seasonal flavor.
      await standBy(t, 74, 66);
      await t.game('act', 'interact');
      const koiState = await t.state();
      t.equal(koiState.energy, 65, 'Koi bench on same day enforces strict once/day +5 cap (CD-WF1-06)');
      t.expect(/Koi Pond Meadow.*Already rested on a bench today/i.test(koiState.toasts.slice(-1)[0] || ''), 'Koi bench gives Koi seasonal flavor + cap note');

      // 3) Upgraded waterfalls (g-pinewind / g-children), Bride's Hall, Groom's Quarters, and Klipsch acoustic center stone ([52,44], g-klipsch).
      const lmRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        gm.S.almanac = [];
        const falls = gm.world.fixed.filter((f) => f.t === 'falls');
        const pwFall = falls.find((f) => f.y > 40);
        const kidFall = falls.find((f) => f.y <= 40);
        const touch = (x, y) => { window.__game.act('useAt', x, y); return window.__game.getState().toasts.slice(-1)[0] || ''; };
        const pwToast = touch(pwFall.x, pwFall.y);
        const kidToast = touch(kidFall.x, kidFall.y);
        const brides = gm.world.buildings.find((b) => b.id === 'brides');
        const grooms = gm.world.buildings.find((b) => b.id === 'grooms');
        const bridesToast = touch(brides.x + 1, brides.y + brides.h - 1);
        const groomsToast = touch(grooms.x + 1, grooms.y + grooms.h - 1);
        const ac = gm.world.fixed.find((f) => f.t === 'acoustic' && f.k === 'klipsch');
        const acBlocked = ac ? window.__game.act('blocked', ac.x, ac.y) : true;
        // Stand directly on acoustic center stone to verify player-tile fallback too!
        gm.S.player.x = ac.x + 0.5; gm.S.player.y = ac.y + 0.9; gm.S.player.face = 'down';
        const acPrompt = window.__game.act('describe');
        window.__game.act('interact');
        const acToast = window.__game.getState().toasts.slice(-1)[0] || '';
        return {
          pwToast, kidToast, bridesToast, groomsToast, acPos: [ac.x, ac.y], acBlocked, acPrompt, acToast,
          hasPinewind: gm.S.almanac.includes('g-pinewind'),
          hasChildren: gm.S.almanac.includes('g-children'),
          hasKlipsch: gm.S.almanac.includes('g-klipsch'),
        };
      });
      t.expect(/Pine Wind Falls:.*12-foot/i.test(lmRes.pwToast) && lmRes.hasPinewind, `Pine Wind waterfall emits seasonal observation & logs g-pinewind ("${lmRes.pwToast}")`);
      t.expect(/Adventure Garden Falls:.*12-foot/i.test(lmRes.kidToast) && lmRes.hasChildren, `Children's waterfall emits seasonal observation & logs g-children ("${lmRes.kidToast}")`);
      t.expect(lmRes.bridesToast.length > 35 && /Millsap Bride's Hall:/.test(lmRes.bridesToast), `Bride's Hall upgraded beyond 2-word stub ("${lmRes.bridesToast}")`);
      t.expect(lmRes.groomsToast.length > 35 && /Evans Groom's Quarters:/.test(lmRes.groomsToast), `Groom's Quarters upgraded beyond 2-word stub ("${lmRes.groomsToast}")`);
      t.equal(lmRes.acPos, [52, 44], 'Klipsch acoustic center stone placed at [52,44]');
      t.equal(lmRes.acBlocked, false, 'Klipsch acoustic center stone is walkable');
      t.equal(lmRes.acPrompt, 'Listen: Klipsch Amphitheater stone', 'standing on Klipsch stone prompts Listen via player-tile fallback');
      t.expect(/Klipsch Amphitheater center stone:/.test(lmRes.acToast) && lmRes.hasKlipsch, `Klipsch center stone emits seasonal acoustic note & logs g-klipsch ("${lmRes.acToast}")`);

      // 4) Verified plaques for Camellia Trail (g-camellias) and Southern Inspiration Garden (g-azaleas / g-44acres).
      const plRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        gm.S.almanac = [];
        const cam = gm.world.fixed.find((f) => f.t === 'sign' && f.k === 'camellia');
        const sou = gm.world.fixed.find((f) => f.t === 'sign' && f.k === 'southern');
        window.__game.act('useAt', cam.x, cam.y);
        const camTxt = document.querySelector('#screen')?.textContent || '';
        window.__game.act('closeAll');
        window.__game.act('useAt', sou.x, sou.y);
        const souTxt = document.querySelector('#screen')?.textContent || '';
        window.__game.act('closeAll');
        return {
          camPos: [cam.x, cam.y], souPos: [sou.x, sou.y], camTxt, souTxt,
          almanac: gm.S.almanac.slice(),
        };
      });
      t.expect(/American Camellia Trail/.test(plRes.camTxt) && /50 cultivars/.test(plRes.camTxt) && plRes.almanac.includes('g-camellias'),
        'Camellia Trail plaque displays verified g-camellias fact & logs to S.almanac');
      t.expect(/Southern Inspiration Garden/.test(plRes.souTxt) && /160 varieties of azaleas/.test(plRes.souTxt) && /44 acres/.test(plRes.souTxt)
        && plRes.almanac.includes('g-azaleas') && plRes.almanac.includes('g-44acres'),
        'Southern Inspiration Garden plaque displays verified g-azaleas & g-44acres facts & logs to S.almanac');
    },
  },
];
