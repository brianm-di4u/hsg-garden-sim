// Wave 2 Batch W2-B14 regression tests: W2-P-N04, W2-S3-01, W2-S3-02, W2-S3-04.
import { garden, yd, holdKey } from './helpers.mjs';

export const tests = [
  {
    name: 'W2-P-N04: LIGHTS_ROUTE/hl:blossom 2-tile gap, Pergola wedding apron, Chapel lamp clearance, Groom\'s Quarters stone spur, and Welcome/Parking zone boundary',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 1, day: yd('fa', 10), at: 'lawnEast', time: 700 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const w = gm.world;
        const blossoms = w.markers.filter((m) => m.item === 'hl:blossom');
        const shortPairs = new Set(w.routes.lights.map(([x, y]) => `${x},${y}`));
        const blossomOnRoute = blossoms.filter((m) => shortPairs.has(`${m.x},${m.y}`)).map((m) => m.id);
        const gap60Clear = !gm.markerMap['60,46'] && !gm.markerMap['61,46'];
        // Pergola apron [79..82, 45..47]: zero BED (15), zero solid objs
        const apronBeds = [], apronObjs = [];
        for (let y = 45; y <= 47; y++) for (let x = 79; x <= 82; x++) {
          if (w.g[y * 120 + x] === 15) apronBeds.push(`${x},${y}`);
          if (gm.S.objs[`${x},${y}`]) apronObjs.push(`${x},${y}`);
        }
        // Chapel walk lamps clear of Chapel wedding chair row (x=103..106, y=37.8..39.4)
        const clipChapelLamps = w.lamps.filter((l) => l.post && l.x >= 103 && l.x <= 106 && l.y >= 37.8 && l.y <= 39.4);
        // Stone spur from CHAPEL_WALK (106,36) via Carillon plaza (110,33) to Groom's Quarters front (114,27)
        const spur = [[106, 36], [107, 36], [108, 36], [109, 36], [110, 36], [110, 35], [110, 34], [110, 33], [111, 33], [112, 33], [113, 33], [114, 33], [114, 32], [114, 31], [114, 30], [114, 29], [114, 28], [114, 27]];
        const spurAllStone = spur.every(([x, y]) => w.g[y * 120 + x] === 14 && !window.__game.act('blocked', x, y));
        // Welcome gate tulip bed [86..95, 52..54] and welcome plaque stay in 'welcome'; parking starts at x=96
        const gateBed = w.beds.find((b) => b.id === 'gate');
        const gateBedAllWelcome = gateBed.tiles.every(([x, y]) => w.zoneId(x, y) === 'welcome');
        const wSign = w.fixed.find((f) => f.t === 'sign' && f.k === 'welcome');
        return {
          blossomCount: blossoms.length,
          blossomOnRoute,
          gap60Clear,
          apronBeds,
          apronObjs,
          clipChapelLamps: clipChapelLamps.length,
          spurAllStone,
          gateBedAllWelcome,
          zone95_52: w.zoneId(95, 52),
          zone96_45: w.zoneId(96, 45),
          welcomeSignZone: wSign ? w.zoneId(wSign.x, wSign.y) : null,
        };
      });

      t.equal(res.blossomCount, 8, 'all 8 hl:blossom markers remain present');
      t.equal(res.blossomOnRoute, [], 'zero hl:blossom markers sit on LIGHTS_ROUTE');
      t.equal(res.gap60Clear, true, '2-tile walkway gap [60..61, 46] is clear of hl:blossom');
      t.equal(res.apronBeds, [], 'Dooley Pergola wedding apron [79..82, 45..47] has zero SHRUB_BEDS');
      t.equal(res.apronObjs, [], 'Dooley Pergola wedding apron [79..82, 45..47] has zero blocking flora');
      t.equal(res.clipChapelLamps, 0, 'Chapel walk lamps sit clear of Chapel wedding chair row');
      t.equal(res.spurAllStone, true, 'continuous G.STONE spur connects CHAPEL_WALK via Carillon plaza to Evans Groom\'s Quarters');
      t.equal(res.gateBedAllWelcome, true, 'every tile of Welcome Center gate tulip bed registers in welcome zone');
      t.equal(res.zone95_52, 'welcome', 'x=95, y=52 belongs to welcome zone');
      t.equal(res.zone96_45, 'parking', 'parking zone starts at x=96 matching G.PARKING fill');
      t.equal(res.welcomeSignZone, 'welcome', 'Welcome plaque registers in welcome zone');

      if (t.viewport === 'desktop') {
        await t.page.evaluate(() => {
          const gm = window.__gwApp.gm;
          gm.S.wedding = { venue: 'chapel', name: 'Anthony Chapel', at: 840, setup: true, struck: false };
          gm.S.player.x = 108.5; gm.S.player.y = 34.5; gm.S.player.face = 'up';
          window.__gwScene.snapCamera(gm);
          window.__game.act('render');
        });
        await t.shot('w2-b14-chapel-grooms-spur');
      }
    },
  },
  {
    name: 'W2-S3-01: Building North-Edge Law (welcome y=44..47, barn aspect>=0.67), tall-overhang fade, and door-front-only triggers on enclosed operational buildings',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 1, day: 5, at: 'board', time: 660 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const sc = window.__gwScene;
        const byId = Object.fromEntries(gm.world.buildings.map((b) => [b.id, b]));
        const wc = byId.welcome;
        const wcRow43Blocked = window.__game.act('blocked', 90, 43);
        const wcRow44Blocked = window.__game.act('blocked', 90, 44);

        const enclosed = {};
        for (const id of ['barn', 'greenhouse', 'storage', 'cafe', 'welcome']) {
          const b = byId[id];
          // Rear wall (north): must NOT open modal or show prompt
          gm.S.player.x = b.door.x + 0.5; gm.S.player.y = b.collY0 - 0.1; gm.S.player.face = 'down';
          const rearPrompt = window.__game.act('describe');
          window.__game.act('interact');
          const rearModal = window.__game.getState().modal;
          window.__game.act('closeAll');
          // Side wall (west): must NOT open modal
          gm.S.player.x = b.x - 0.5; gm.S.player.y = b.y + b.h - 0.1; gm.S.player.face = 'right';
          window.__game.act('interact');
          const sideModal = window.__game.getState().modal;
          window.__game.act('closeAll');
          // South door front: MUST open modal & show prompt
          gm.S.player.x = b.door.x + 0.5; gm.S.player.y = b.y + b.h + 0.9; gm.S.player.face = 'up';
          const frontPrompt = window.__game.act('describe');
          window.__game.act('interact');
          const frontModal = window.__game.getState().modal;
          window.__game.act('closeAll');
          enclosed[id] = { rearPrompt, rearModal, sideModal, frontPrompt, frontModal };
        }

        const openAir = {};
        for (const id of ['pavilion', 'chapel', 'treehouse', 'carillon']) {
          const b = byId[id];
          gm.S.player.x = b.x + 0.5; gm.S.player.y = b.collY0 - 0.1; gm.S.player.face = 'down';
          window.__game.act('interact');
          const northModal = window.__game.getState().modal;
          window.__game.act('closeAll');
          openAir[id] = northModal;
        }

        // Tall north-overhang fade on carillon, treehouse, chapel (alpha = 0.42)
        const faded = {};
        for (const id of ['chapel', 'treehouse', 'carillon']) {
          const b = byId[id];
          gm.S.player.x = b.x + b.w * 0.5; gm.S.player.y = b.collY0 - 0.2; gm.S.player.face = 'down';
          sc.snapCamera(gm);
          window.__game.act('render');
          faded[id] = (sc.R.fadedBuildings || []).includes(id);
        }

        return { wcCollY0: wc.collY0, wcRow43Blocked, wcRow44Blocked, enclosed, openAir, faded };
      });

      t.equal(res.wcCollY0, 44, 'Building North-Edge Law sets Welcome Center collY0 = 44 (y=44..47)');
      t.equal(res.wcRow43Blocked, false, 'bare row y=43 behind Welcome Center is walkable (no 0.66-tile invisible north wall)');
      t.equal(res.wcRow44Blocked, true, 'Welcome Center solid footprint starts at y=44');
      for (const [id, wantModal] of [['barn', 'board'], ['greenhouse', 'supplies'], ['storage', 'storage'], ['cafe', 'shop'], ['welcome', 'shop']]) {
        t.equal(res.enclosed[id].rearModal, null, `${id} rear wall does not open modal`);
        t.equal(res.enclosed[id].rearPrompt, '', `${id} rear wall shows no Open prompt`);
        t.equal(res.enclosed[id].sideModal, null, `${id} side wall does not open modal`);
        t.equal(res.enclosed[id].frontModal, wantModal, `${id} south door-front opens ${wantModal}`);
        t.expect(res.enclosed[id].frontPrompt.startsWith('Open:'), `${id} south door-front advertises Open prompt`);
      }
      for (const id of ['pavilion', 'chapel', 'treehouse', 'carillon']) {
        t.equal(res.openAir[id], 'sign', `open-air/monument ${id} stays inspectable from north approach`);
      }
      t.equal(res.faded, { chapel: true, treehouse: true, carillon: true }, 'all 3 tall spires fade at 0.42 alpha when player stands behind north overhang');
    },
  },
  {
    name: 'W2-S3-02: G.BOARDWALK lateral rail bounds, walk-under Dooley Pergola with seasonal vines, y=51.4 curb lamps, and solid sculptural centerpieces with full reachability',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Boardwalk lateral rail bounds on Millsap Canopy Bridge + open east/west ends
      await garden(t, { seed: 1, day: yd('sp', 10), tx: 41, ty: 30, time: 700 });
      await t.waitForStable();
      await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 41.5; window.__gwApp.gm.S.player.y = 30.5; });
      await holdKey(t, 'ArrowUp', 35);
      const yNorth = (await t.state()).player.y;
      t.expect(yNorth >= 30.2, `north Canopy Bridge rail blocks walking onto forest (y=${yNorth.toFixed(3)} >= 30.2)`);

      await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 41.5; window.__gwApp.gm.S.player.y = 31.5; });
      await holdKey(t, 'ArrowDown', 35);
      const ySouth = (await t.state()).player.y;
      t.expect(ySouth <= 31.99, `south Canopy Bridge rail blocks walking onto forest (y=${ySouth.toFixed(3)} <= 31.99)`);

      // Walking east off east end (51,30 -> 52,30) succeeds cleanly onto LOOP
      await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 51.2; window.__gwApp.gm.S.player.y = 30.5; });
      await holdKey(t, 'ArrowRight', 20);
      const xEast = (await t.state()).player.x;
      t.expect(xEast > 52.0, `east end of Canopy Bridge opens cleanly onto LOOP (x=${xEast.toFixed(3)} > 52.0)`);
      if (t.viewport === 'desktop') {
        await t.page.evaluate(() => { window.__gwApp.gm.S.player.x = 48.5; window.__gwApp.gm.S.player.y = 31.0; window.__gwScene.snapCamera(window.__gwApp.gm); window.__game.act('render'); });
        await t.shot('w2-b14-canopy-bridge');
      }

      // 2) Walk-under Dooley Pergola: not blocked, seasonal overhead vines (zero #1a1612), player-tile fallback triggers seasonal observation
      await garden(t, { seed: 1, day: yd('fa', 10), at: 'gate', time: 700 });
      await t.waitForStable();
      const pRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        const perg = gm.world.fixed.find((f) => f.t === 'pergola');
        const pergBlocked = window.__game.act('blocked', perg.x, perg.y);
        // Stand directly UNDER Dooley Pergola facing south (empty lawn apron)
        gm.S.player.x = perg.x + 0.5; gm.S.player.y = perg.y + 0.9; gm.S.player.face = 'down';
        const promptUnder = window.__game.act('describe');
        window.__game.act('interact');
        const toasts = window.__game.getState().toasts;
        // Check pergola sprite has seasonal vine variation (spring vs fall) and zero #1a1612 ink
        const u = Math.max(48, sc.R.u);
        const spCv = sc.art.objSprite(perg, { sea: 'sp' }, u);
        const faCv = sc.art.objSprite(perg, { sea: 'fa' }, u);
        const count = (cv) => {
          const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
          let green = 0, russet = 0, ink = 0;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 180) continue;
            const r = d[i], g = d[i + 1], b = d[i + 2];
            if (g > r + 15 && g > b + 15) green++;
            if (r > 155 && r > g + 25 && g > b + 15) russet++;
            if (d[i + 3] >= 220 && r <= 32 && g <= 28 && b <= 24) ink++;
          }
          return { green, russet, ink };
        };
        // Check plaza lamps shifted to y=51.4 onto G.STONE curb (clear of y=52 tulip beds)
        const plazaLamps = gm.world.lamps.filter((l) => l.post && l.x >= 86 && l.x <= 97 && l.y >= 50 && l.y <= 53).map((l) => l.y);
        return { pergBlocked, promptUnder, lastToast: toasts[toasts.length - 1] || '', sp: count(spCv), fa: count(faCv), plazaLamps };
      });
      t.equal(pRes.pergBlocked, false, 'Dooley Pergola is walkable (removed from BLOCK_FIXED)');
      t.equal(pRes.promptUnder, 'Dooley Pergola', 'standing under Dooley Pergola shows Dooley Pergola prompt via player-tile fallback');
      t.expect(/Dooley Pergola: .*trellis|vines/i.test(pRes.lastToast), `standing under Dooley Pergola emits seasonal observation ("${pRes.lastToast}")`);
      t.expect(pRes.sp.green >= 30 && pRes.fa.russet >= 30, `Dooley Pergola renders seasonal overhead vines (sp green=${pRes.sp.green}, fa russet=${pRes.fa.russet})`);
      t.equal(pRes.sp.ink + pRes.fa.ink, 0, 'Dooley Pergola sprite uses zero #1a1612 black ink');
      t.expect(pRes.plazaLamps.length === 3 && pRes.plazaLamps.every((y) => Math.abs(y - 51.4) < 0.01), `plaza lamps sit at y=51.4 on G.STONE curb (${pRes.plazaLamps.join(', ')})`);

      if (t.viewport === 'desktop') {
        await t.page.evaluate(() => {
          const gm = window.__gwApp.gm;
          gm.S.wedding = { venue: 'pergola', name: 'Dooley Pergola', at: 840, setup: true, struck: false };
          gm.S.player.x = 81.5; gm.S.player.y = 45.9; gm.S.player.face = 'down';
          window.__gwScene.snapCamera(gm);
          window.__game.act('render');
        });
        await t.shot('w2-b14-pergola-wedding');
      }

      // 3) Solid standalone sculptural centerpieces ONLY + navVersion++ + full world reachability with ALL displays placed
      const dRes = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, w = gm.world;
        const mRose = w.markers.find((m) => m.item === 'hl:rose');
        const nav0 = gm.navVersion;
        window.__game.act('fill', [['hl:rose', 1]]);
        window.__game.act('selectItem', 'hl:rose');
        gm.S.player.x = mRose.x + 0.5; gm.S.player.y = mRose.y + 1.9; gm.S.player.face = 'up';
        window.__game.act('useAt', mRose.x, mRose.y);
        const nav1 = gm.navVersion;
        // Place EVERY non-wrap display piece and test solid vs walkable + full BFS reachability
        for (const m of w.markers) if (!m.wrap) gm.S.disp[m.id] = { st: 'ok' };
        const byType = {};
        for (const item of ['hl:rose', 'hl:cocoa', 'hl:pole', 'hl:set', 'hl:arch', 'hl:blossom', 'fd:mums', 'fd:pumpkins']) {
          const m = w.markers.find((x) => x.item === item);
          byType[item] = window.__game.act('blocked', m.x, m.y);
        }
        const W = 120, H = 90, seen = new Uint8Array(W * H), st = w.places.start, q = [st.y * W + st.x];
        seen[q[0]] = 1;
        for (let i = 0; i < q.length; i++) {
          const c = q[i], x = c % W, y = (c / W) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy, n = ny * W + nx;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[n] || window.__game.act('blocked', nx, ny)) continue;
            if (dy !== 0 && ((w.g[y * W + x] === 9) !== (w.g[ny * W + nx] === 9))) continue;
            seen[n] = 1; q.push(n);
          }
        }
        const badPlaces = Object.entries(w.places).filter(([k, p]) => k !== 'staffLot' && !seen[p.y * W + p.x]).map(([k]) => k);
        const loopBad = w.routes.loop.filter(([x, y]) => window.__game.act('blocked', x, y) || window.__game.act('blocked', x + 1, y + 1));
        const markersBad = w.markers.filter((m) => ![[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => seen[(m.y + dy) * W + m.x + dx])).map((m) => m.id);
        return { navInc: nav1 > nav0, byType, badPlaces, loopBad: loopBad.length, markersBad, reach: q.length };
      });
      t.equal(dRes.navInc, true, 'placing a display piece increments gm.navVersion');
      t.equal(dRes.byType, { 'hl:rose': true, 'hl:cocoa': true, 'hl:pole': true, 'hl:set': true, 'hl:arch': false, 'hl:blossom': false, 'fd:mums': false, 'fd:pumpkins': false },
        'only tall sculptural centerpieces are solid; arch, blossom, mums, pumpkins stay walkable');
      t.equal(dRes.badPlaces, [], 'all named places remain reachable with all displays placed');
      t.equal(dRes.loopBad, 0, 'visitor LOOP stays unblocked with all displays placed');
      t.equal(dRes.markersBad, [], 'every display marker remains adjacent-reachable with all displays placed');
      t.expect(dRes.reach >= 4500, `peninsula preserves >= 4500 reachable tiles (${dRes.reach})`);
    },
  },
  {
    name: 'W2-S3-04: actionable/hover-gated 0.65-alpha ground-plane corner reticle, widened +0.15u canopy fade, and stream-head anchored waterfalls',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 1, day: yd('sp', 8), at: 'gate', time: 700 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        // 1) Facing non-actionable bare stone tile with no pointer hover: reticle MUST NOT render!
        gm.S.litter = {}; gm.S.weeds = {}; gm.S.leaves = {};
        gm.S.player.x = 87.5; gm.S.player.y = 50.9; gm.S.player.face = 'up'; // faces (87, 49) bare stone
        sc.R.hover = null;
        sc.snapCamera(gm);
        window.__game.act('render');
        const emptyRet = sc.R.reticle;

        // 2) Facing an actionable weed tile (87, 49): reticle draws at 0.65 alpha via 'actionable'
        gm.S.weeds['87,49'] = 1;
        const alphas = [];
        const aDesc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'globalAlpha');
        Object.defineProperty(CanvasRenderingContext2D.prototype, 'globalAlpha', {
          configurable: true,
          get: aDesc.get,
          set(v) { alphas.push(+Number(v).toFixed(2)); return aDesc.set.call(this, v); },
        });
        let actRet = null;
        try {
          window.__game.act('render');
          actRet = sc.R.reticle;
        } finally {
          Object.defineProperty(CanvasRenderingContext2D.prototype, 'globalAlpha', aDesc);
        }

        // 3) Clear weed and hover pointer over (88, 50) -> reticle renders on hovered tile via 'hover'
        delete gm.S.weeds['87,49'];
        const pt = sc.tileToScreen(88.5, 50.5);
        const r = document.getElementById('view').getBoundingClientRect();
        document.getElementById('view').dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + pt.x, clientY: r.top + pt.y, pointerType: 'mouse' }));
        window.__game.act('render');
        const hovRet = sc.R.reticle;
        document.getElementById('view').dispatchEvent(new PointerEvent('pointerleave'));
        window.__game.act('render');
        const afterLeaveRet = sc.R.reticle;

        // 4) Both waterfalls anchored directly onto G.STREAM (7) heads
        const falls = gm.world.fixed.filter((f) => f.t === 'falls').map((f) => ({ x: f.x, y: f.y, g: gm.world.g[f.y * 120 + f.x] }));

        // Leave actionable weed visible for desktop screenshot
        gm.S.weeds['87,49'] = 1;
        window.__game.act('render');
        return { emptyRet, actRet, sawAlpha65: alphas.includes(0.65), hovRet, afterLeaveRet, falls };
      });

      t.equal(res.emptyRet, null, 'non-actionable tile with no pointer hover draws no reticle (never boxes player head)');
      t.equal(res.actRet, { x: 87, y: 49, via: 'actionable', alpha: 0.65 }, 'actionable tile draws ground-plane corner brackets at 0.65 alpha');
      t.equal(res.sawAlpha65, true, 'reticle strokes at 0.65 globalAlpha');
      t.equal(res.hovRet, { x: 88, y: 50, via: 'hover', alpha: 0.65 }, 'pointermove over canvas displays ground-plane brackets on hovered tile');
      t.equal(res.afterLeaveRet, null, 'pointerleave clears hover reticle on non-actionable ground');
      t.equal(res.falls.length, 2, '2 waterfalls present');
      t.expect(res.falls.every((f) => f.g === 7), `both waterfalls anchor onto G.STREAM ledges (${JSON.stringify(res.falls)})`);
      if (t.viewport === 'desktop') await t.shot('w2-b14-welcome-curb-reticle');
    },
  },
];
