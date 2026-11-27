// Wave 2 Batch W2-B19 regression tests: W1-S1-01, W1-S2-12, W1-S1-02.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { garden, yd, click } from './helpers.mjs';

const GAME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const tests = [
  {
    name: 'W1-S1-01: DESIGN.md locks WF-1 Target Experience, Anti-Goals, and 4 binary Pillars; SAMPLES.md drops farm-game header',
    node: true,
    async run(t) {
      const design = fs.readFileSync(path.join(GAME_DIR, 'DESIGN.md'), 'utf8');
      t.expect(/Primary Target Experience.*Alternate Fantasy.*Public Botanical Sanctuary Stewardship/i.test(design), 'DESIGN.md locks Primary Target Experience');
      t.expect(/Secondary Target Experience.*Exploring the Vast Unknown.*Seasonal Place Discovery/i.test(design), 'DESIGN.md locks Secondary Target Experience');
      t.expect(/Anti-Goals/i.test(design) && /No farm-sim homesteading/i.test(design), 'DESIGN.md locks Anti-Goals');
      for (const p of ['P1', 'P2', 'P3', 'P4']) {
        t.expect(new RegExp(`\\*\\*${p}\\*\\*`).test(design), `DESIGN.md codifies binary Pillar ${p}`);
      }
      t.expect(/Binary Yes\/No Decision Filter/i.test(design), 'DESIGN.md includes binary Yes/No Pillar decision filters');
      const samplesHead = fs.readFileSync(path.join(GAME_DIR, 'SAMPLES.md'), 'utf8').split(/\r?\n/)[0];
      t.expect(!/farm game/i.test(samplesHead), `SAMPLES.md line 1 no longer carries farm-game header ("${samplesHead}")`);
    },
  },
  {
    name: 'W1-S1-01: Frame-1 Garvan identity (2-sentence Ruth postcard + collapsed Source, Day-1 Ruth at board, Start shift primary CTA, 640px cedar grounds shed)',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await t.seed(3);
      await t.game('newGame', { skipIntro: false });
      const card = await t.page.evaluate(() => {
        const panel = document.querySelector('#screen .panel');
        const det = panel?.querySelector('details.card-src');
        const paras = panel ? [...panel.querySelectorAll(':scope > p:not(.muted)')] : [];
        return {
          paraCount: paras.length,
          ruthVoice: paras.some((p) => /Ruth Okafor/.test(p.textContent)),
          collapsed: !!det && !det.open,
          summary: det?.querySelector('summary')?.textContent.trim() || '',
          facts: panel ? panel.querySelectorAll('.fact').length : 0,
          hasGarvan: /Garvan Woodland Gardens/.test(panel?.textContent || ''),
          hasSource: /Source:/.test(panel?.textContent || ''),
        };
      });
      t.equal(card, { paraCount: 2, ruthVoice: true, collapsed: true, summary: 'Source', facts: 1, hasGarvan: true, hasSource: true }, 'introCard renders Ruth 2-sentence postcard with 1 collapsed Source fact');
      await click(t, 'cardnext');
      const s = await t.state();
      const ruth = s.npcs.find((n) => n.id === 'ruth');
      t.equal(ruth.hidden, false, 'Ruth is visible on Day 1 morning');
      t.equal(ruth.place, 'board', 'Ruth spawns at work-order board');
      await t.game('scene', 'board');
      const board = await t.page.evaluate(() => ({
        focusText: document.activeElement?.textContent.trim() || '',
        focusPrimary: !!document.activeElement?.classList.contains('primary'),
        clockOutPrimary: !!document.querySelector('[data-act="open"][data-arg="bed"]')?.classList.contains('primary'),
      }));
      t.equal(board, { focusText: 'Start shift', focusPrimary: true, clockOutPrimary: false }, 'boardScreen focuses primary Start shift with Clock out secondary');
      await t.game('act', 'closeAll');
      const barnArt = await t.page.evaluate(() => {
        const m = typeof ART_MANIFEST !== 'undefined' ? ART_MANIFEST['bld-barn'] : null;
        return m ? { w: m.w, h: m.h, aspect: +(m.h / m.w).toFixed(2) } : null;
      });
      t.expect(barnArt && barnArt.w === 640 && barnArt.aspect >= 0.67, `bld-barn.webp is calibrated 640px cedar grounds shed (${JSON.stringify(barnArt)})`);
    },
  },
  {
    name: 'W1-S2-12: live wedding ceremony (couple + 8 guests + Mariana + bells + petals), Trash Bash volunteers & Bev at Hixson, Tulip/Celebrate Fall flower pauses, and Opening Night Great Lawn Rose Tree crowd + dusk switch-on ripple',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) Wedding ceremony: couple + 8 dressed guests + Mariana at decorated venue during w.at..w.at+120 with carillon bells and petal particles.
      await garden(t, { seed: 7, day: yd('sp', 15), at: 'chapel', time: 839 });
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        gm.S.wedding = { venue: 'chapel', name: 'Anthony Chapel', at: 840, setup: true, struck: false, checked: false };
        gm.S.tick = 0;
        sc.R.particles.length = 0;
        sc.R.reduced = false;
      });
      const ticksPerMin = (await t.state()).ticksPerMin;
      let s = await t.game('step', ticksPerMin); // crosses 840 (2:00 PM)
      const wedInfo = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        const mariana = gm.S.npcs.mariana;
        return {
          party: sc.R.weddingParty,
          petals: sc.R.particles.filter((p) => ['#f2b8c4', '#fffaf2', '#f48cb4'].includes(p.col)).length,
          marianaPlace: mariana.place,
          marianaHidden: mariana.hidden,
        };
      });
      t.equal(wedInfo.party.active, true, 'wedding ceremony activates at w.at');
      t.expect(wedInfo.party.guests >= 6 && wedInfo.party.guests <= 10, `wedding gathers 6-10 dressed guests (got ${wedInfo.party.guests})`);
      t.equal(wedInfo.party.count, 10, 'wedding stages couple + 8 guests (10 actors)');
      t.equal(wedInfo.marianaPlace, 'chapelVenue', 'Mariana schedules to the decorated wedding venue');
      t.equal(wedInfo.marianaHidden, false, 'Mariana is visible for the ceremony');
      t.expect(wedInfo.petals >= 8, `ceremony start bursts petal particles (${wedInfo.petals})`);
      t.expect(s.toasts.some((x) => /wedding is under way/i.test(x)), 'wedding start announces ceremony with bells');

      // 2) Trash Bash (Fall 9): shoreline/Hixson litter + privet sweep targets alongside Bev at Hixson and 4 visible in-world volunteers.
      s = await garden(t, { seed: 7, day: yd('fa', 9), at: 'hixson', time: 620 });
      s = await t.game('step', 40);
      const tbInfo = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        return {
          volCount: (gm.volunteers || []).length,
          volIds: (gm.volunteers || []).map((v) => v.id),
          volsNearHixson: (gm.volunteers || []).every((v) => v.x >= 56 && v.x <= 84 && v.y >= 6 && v.y <= 24),
          bevPlace: gm.S.npcs.bev.place,
          bevHidden: gm.S.npcs.bev.hidden,
          litter: Object.keys(gm.S.litter).length,
          privet: Object.values(gm.S.objs).filter((o) => o.t === 'plant' && o.k === 'privet').length,
        };
      });
      t.equal(tbInfo.volCount, 4, 'Trash Bash stages 4 visible in-world volunteers');
      t.equal(tbInfo.volsNearHixson, true, 'Trash Bash volunteers work along Hixson preserve / northern shoreline');
      t.equal(tbInfo.bevPlace, 'hixson', 'Bev stations at Hixson during Trash Bash');
      t.equal(tbInfo.bevHidden, false, 'Bev is active/unhidden during Trash Bash');
      t.expect(tbInfo.litter >= 10 && tbInfo.privet >= 4, `Trash Bash spawns shoreline litter (${tbInfo.litter}) & privet (${tbInfo.privet}) targets`);
      if (t.viewport === 'desktop') await t.shot('w2-b19-trash-bash-volunteers');

      // 3a) Tulip Extravaganza (Spring 5): visitors pause near blooming tulip beds with '✿' flower emotes, then resume after cooldown.
      await garden(t, { seed: 7, day: yd('sp', 5), at: 'welcomeFront', time: 620 });
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        gm.S.visitors = [{ id: 1, route: 'loop', i: 3, x: 89.5, y: 50.5, o: 0.5, sp: 2.1 / 60, stop: 0, face: 'left', dog: false, sat: 0, n: 0, saw: 0, emote: null, emoteT: 0 }];
        gm.S.tick = 0;
      });
      await t.game('step', ticksPerMin);
      const tulipPause = await t.page.evaluate(() => {
        const v = window.__gwApp.gm.S.visitors[0];
        return { stop: v.stop, emote: v.emote, emoteT: v.emoteT, admired: v.admired || 0, face: v.face };
      });
      t.expect(tulipPause.stop >= 60, `Tulip Extravaganza visitor pauses near blooming tulips (stop=${tulipPause.stop})`);
      t.equal(tulipPause.emote, '✿', 'Tulip Extravaganza visitor shows flower emote ✿');
      t.equal(tulipPause.admired, 1, 'Tulip Extravaganza visitor records bloom admiration');
      t.equal(tulipPause.face, 'down', 'Tulip Extravaganza visitor turns to face south tulip beds');

      // 3b) Celebrate Fall (Fall 14): visitors pause near installed fd:mums with '✿' flower emotes.
      await garden(t, { seed: 7, day: yd('fa', 14), at: 'gate', time: 620 });
      await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const mum = gm.world.markers.find((m) => m.item === 'fd:mums');
        gm.S.disp = { [mum.id]: { st: 'ok' } };
        gm.S.visitors = [{ id: 1, route: 'short', i: 4, x: mum.x + 0.5, y: mum.y + 1.5, o: 0.5, sp: 2.1 / 60, stop: 0, face: 'left', dog: false, sat: 0, n: 0, saw: 0, emote: null, emoteT: 0 }];
        gm.S.tick = 0;
      });
      await t.game('step', ticksPerMin);
      const fallPause = await t.page.evaluate(() => {
        const v = window.__gwApp.gm.S.visitors[0];
        return { stop: v.stop, emote: v.emote, admired: v.admired || 0 };
      });
      t.expect(fallPause.stop >= 60, `Celebrate Fall visitor pauses near installed mums (stop=${fallPause.stop})`);
      t.equal(fallPause.emote, '✿', 'Celebrate Fall visitor shows flower emote ✿');
      t.equal(fallPause.admired, 1, 'Celebrate Fall visitor records mum admiration');

      // 4) Fall 26 17:00 Opening Night: 8 visitors clustered ON the Great Lawn facing the Rose Tree + dusk switch-on ripple!
      await garden(t, { seed: 7, day: yd('fa', 26), tx: 63, ty: 44, time: 1019 });
      const allHl = (await t.game('act', 'markers')).filter((m) => m.show === 'hl');
      const disp = {}; for (const m of allHl) disp[m.id] = { st: 'ok' };
      await t.game('setState', { disp, tick: 0 });
      s = await t.game('step', ticksPerMin); // crosses 17:00 (1020)
      const openEarly = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, sc = window.__gwScene;
        const rose = gm.world.markers.find((m) => m.id === 'rose') || { x: 63, y: 43 };
        const rx = rose.x + 0.5, ry = rose.y + 0.5;
        const opening = gm.S.visitors.filter((v) => v.ceremony === 'opening');
        const onLawn = opening.every((v) => v.x >= 58 && v.x <= 68 && v.y >= 38 && v.y <= 48);
        const facingRose = opening.every((v) => {
          const dx = rx - v.x, dy = ry - v.y;
          const want = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
          return v.face === want;
        });
        sc.R.reduced = false;
        window.__game.act('render');
        return { count: opening.length, onLawn, facingRose, sw: gm.switchOn ? { ...gm.switchOn } : null, lastSw: { ...sc.R.lastSwitchOn } };
      });
      t.equal(openEarly.count, 8, 'Opening Night clusters 8 visitors on the Great Lawn');
      t.equal(openEarly.onLawn, true, 'all Opening Night ceremony visitors stand inside the Great Lawn');
      t.equal(openEarly.facingRose, true, 'all Opening Night visitors face the Rose Tree');
      t.equal(openEarly.lastSw.active, true, 'dusk switch-on ripple activates at 17:00');
      t.expect(openEarly.lastSw.litByRipple < openEarly.lastSw.totalHl, `early switch-on ripple lights inner displays before outer ones (${openEarly.lastSw.litByRipple}/${openEarly.lastSw.totalHl})`);

      // Step halfway (90 ticks) -> ripple expands and lights more displays; capture desktop shot!
      await t.game('step', 90);
      const openMid = await t.page.evaluate(() => {
        const sc = window.__gwScene;
        window.__game.act('render');
        return { ...sc.R.lastSwitchOn };
      });
      t.expect(openMid.litByRipple > openEarly.lastSw.litByRipple && openMid.rad > openEarly.lastSw.rad,
        `switch-on ripple expands outward (${openEarly.lastSw.litByRipple} -> ${openMid.litByRipple} lit, rad ${openEarly.lastSw.rad} -> ${openMid.rad})`);
      if (t.viewport === 'desktop') await t.shot('w2-b19-opening-night-ripple');

      // Reduced-motion immediately lights 100% of displays without ripple delay.
      const redMid = await t.page.evaluate(() => {
        const sc = window.__gwScene;
        sc.R.reduced = true;
        window.__game.act('render');
        const out = { ...sc.R.lastSwitchOn };
        sc.R.reduced = false;
        return out;
      });
      t.equal(redMid.litByRipple, redMid.totalHl, 'reduced-motion lights all Holiday Lights displays immediately during switch-on');

      // Step to completion (95 more ticks) -> ripple finishes and all displays remain lit.
      await t.game('step', 95);
      t.equal((await t.state()).switchOn, null, 'switch-on ripple completes cleanly after 180 ticks');
    },
  },
  {
    name: 'W1-S1-02: Five-Discipline Sanctuary Alignment Charter codified in DESIGN.md; painterly flora (0 #1a1612), botanical inline SVG HUD buttons, and visibilitychange audio suspend wired',
    node: true,
    async run(t) {
      const design = fs.readFileSync(path.join(GAME_DIR, 'DESIGN.md'), 'utf8');
      t.expect(/Five-Discipline Sanctuary Alignment Charter/i.test(design), 'DESIGN.md codifies the Five-Discipline Sanctuary Alignment Charter');
      t.expect(/Ozark Botanical Field-Guide Gouache/i.test(design), 'Charter locks Ozark Botanical Field-Guide Gouache dialect');
      t.expect(/#423124/.test(design) && /#1a1612/.test(design), 'Charter specifies warm-umber glaze replacing #1a1612 outlines');
      t.expect(/botanical inline SVGs/i.test(design), 'Charter mandates botanical inline SVGs over OS emojis');
      t.expect(/visibilitychange/i.test(design) && /Rose Tree chimes/i.test(design), 'Charter covers WF-4 woodland ambience, Rose Tree chimes, and visibilitychange suspend');

      const gardenRender = fs.readFileSync(path.join(GAME_DIR, 'src', 'js', 'render', 'garden.js'), 'utf8');
      t.expect(!/#1a1612/i.test(gardenRender), 'render/garden.js contains zero #1a1612 cartoon outlines');
      t.expect(/SURFACE_SHADER_CONFIG\.flora\.contour/.test(gardenRender), 'render/garden.js uses warm-umber SURFACE_SHADER_CONFIG.flora.contour glaze');

      const html = fs.readFileSync(path.join(GAME_DIR, 'src', 'index.html'), 'utf8');
      const hBtns = html.match(/<div class="h-btns">[\s\S]*?<\/div>/)?.[0] || '';
      const svgCount = (hBtns.match(/<svg\b/g) || []).length;
      t.equal(svgCount, 3, `src/index.html .h-btns renders 3 botanical inline SVGs (got ${svgCount})`);
      t.expect(!/[\u{1F300}-\u{1FAFF}]/u.test(hBtns), 'src/index.html .h-btns contains zero OS emojis');

      const mainJs = fs.readFileSync(path.join(GAME_DIR, 'src', 'js', 'main.js'), 'utf8');
      const audioJs = fs.readFileSync(path.join(GAME_DIR, 'src', 'js', 'audio.js'), 'utf8');
      t.expect(/visibilitychange/.test(mainJs) && /handlePageHide/.test(mainJs) && /export function suspend/.test(audioJs),
        'visibilitychange/pagehide audio suspend is wired in main.js and audio.js');
    },
  },
];
