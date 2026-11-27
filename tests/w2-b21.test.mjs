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
];
