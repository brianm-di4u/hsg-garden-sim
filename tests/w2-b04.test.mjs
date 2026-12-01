// Wave 2 Batch W2-B04 regression tests: W3-P-N02, W3-S5-03, W3-P-N01, W3-S5-04.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { garden } from './helpers.mjs';
import { PAGE_GUARD } from './page-guard.mjs';

const GAME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const tests = [
  {
    name: 'W3-P-N02: exact-weight font preloading (including Title families) and non-faux-bold Outfit building signs',
    viewports: ['desktop', 'mobile'],
    initScript: () => {
      window.__fontLoadCalls = [];
      if (document.fonts && typeof document.fonts.load === 'function') {
        const orig = document.fonts.load.bind(document.fonts);
        document.fonts.load = (font, text) => {
          window.__fontLoadCalls.push(String(font));
          return orig(font, text);
        };
      }
    },
    async run(t) {
      await t.waitForStable();
      const loadCalls = await t.page.evaluate(() => window.__fontLoadCalls || []);
      const wantLoads = [
        '700 20px "Playfair Display"',
        '700 20px "Josefin Sans"',
        '600 20px "Outfit"',
        '400 20px "Nunito Sans"',
        '700 20px "Nunito Sans"',
      ];
      for (const spec of wantLoads) {
        t.expect(loadCalls.includes(spec), `boot() preloads exact font spec ${spec} (got: ${loadCalls.join(', ')})`);
      }
      t.expect(!loadCalls.some((s) => /700\s+20px\s+"Outfit"|Alegreya|IM Fell|Righteous/.test(s)),
        `boot() does not request wrong Outfit 700 or legacy farm-sim fonts (got: ${loadCalls.join(', ')})`);

      const loaded = await t.page.evaluate(() => {
        const expected = [
          [700, 'Playfair Display'],
          [700, 'Josefin Sans'],
          [600, 'Outfit'],
          [400, 'Nunito Sans'],
          [700, 'Nunito Sans'],
        ];
        const faces = [...document.fonts].map((f) => ({
          family: f.family.replace(/^["']|["']$/g, ''),
          weight: String(f.weight),
          status: f.status,
        }));
        return expected.map(([w, fam]) => ({
          spec: `${w} ${fam}`,
          check: document.fonts.check(`${w} 20px "${fam}"`),
          loaded: faces.some((f) => f.family === fam && f.weight === String(w) && f.status === 'loaded'),
        }));
      });
      for (const r of loaded) {
        t.expect(r.check, `document.fonts.check passes for ${r.spec}`);
        t.expect(r.loaded, `font face ${r.spec} is loaded at boot (no Title FOUT)`);
      }

      // Spy on CanvasRenderingContext2D.prototype.font while building sign labels render.
      await garden(t, { at: 'gate', time: 660 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });
      const outfitFonts = await t.page.evaluate(() => {
        const seen = [];
        const desc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
        Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', {
          configurable: true,
          get: desc.get,
          set(v) {
            if (/Outfit/.test(String(v))) seen.push(String(v));
            return desc.set.call(this, v);
          },
        });
        try {
          window.__gwScene.invalidateChunks();
          // Force sign label redraw by triggering a resize/clearArt equivalent or rendering after clearing cached labels.
          const prevTs = window.__gwScene.R.ts;
          window.__gwScene.R.ts = 0;
          window.__gwScene.resize();
          window.__game.act('render');
          if (window.__gwScene.R.ts === 0) window.__gwScene.R.ts = prevTs;
        } finally {
          Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', desc);
        }
        return seen;
      });
      t.expect(outfitFonts.length > 0, `observed Outfit building sign font calls (${outfitFonts.length})`);
      t.expect(outfitFonts.every((f) => /^600\b/.test(f) && !/\bbold\b|^700\b/i.test(f)),
        `Outfit signs render at exact weight 600 without faux-bold (saw: ${outfitFonts.slice(0, 4).join(' | ')})`);
      if (t.viewport === 'desktop') await t.shot('w2-b04-signs');
    },
  },
  {
    name: 'W3-S5-03: file:// gate, pruned legacy fonts (~-160 KB), painted.buildings hook, and Outfit 600 / Garden table alignment',
    viewports: ['desktop', 'mobile'],
    fileUrl: true,
    async run(t) {
      await garden(t, { day: 5, at: 'gate', time: 700 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 25000 });
      const s = await t.state();
      t.equal(s.artFailed.length, 0, `no failed art over file:// (${s.artFailed.join(', ')})`);
      t.expect(s.painted.terrain && s.painted.people, 'painted terrain and people ready over file://');
      t.expect(typeof s.painted.buildings === 'number' && s.painted.buildings >= 11,
        `compact().painted.buildings exposed and loaded (${s.painted.buildings})`);

      const fontAudit = await t.page.evaluate(() => {
        const expected = [
          [700, 'Playfair Display'],
          [700, 'Josefin Sans'],
          [600, 'Outfit'],
          [400, 'Nunito Sans'],
          [700, 'Nunito Sans'],
        ];
        const ok = expected.filter(([w, f]) => document.fonts.check(`${w} 20px "${f}"`)).length;
        const styles = [...document.querySelectorAll('style')].map((el) => el.textContent).join('\n');
        const legacy = ['IM Fell English', 'Righteous', 'Alegreya'].filter((f) => styles.includes(f));
        const bytes = document.documentElement.outerHTML.length;
        const hDate = getComputedStyle(document.getElementById('h-date'));
        const hMoney = getComputedStyle(document.getElementById('h-money'));
        return {
          ok,
          total: expected.length,
          legacy,
          bytes,
          hDateWeight: hDate.fontWeight,
          hDateFamily: hDate.fontFamily,
          hMoneyWeight: hMoney.fontWeight,
          hMoneyFamily: hMoney.fontFamily,
        };
      });
      t.equal(fontAudit.ok, fontAudit.total, `all ${fontAudit.total} active font faces available over file://`);
      t.equal(fontAudit.legacy.length, 0, `legacy farm-sim fonts pruned from bundle (${fontAudit.legacy.join(', ')})`);
      t.expect(fontAudit.bytes < PAGE_GUARD, `index.html pruned to ${(fontAudit.bytes / 1024).toFixed(1)} KB (< ${PAGE_GUARD / 1024} KB, Owner Decision 171)`);
      t.equal(fontAudit.hDateWeight, '600', 'HUD .h-date uses Outfit weight 600 (not faux-bold 700)');
      t.expect(/Outfit/.test(fontAudit.hDateFamily), `HUD .h-date uses display font Outfit (${fontAudit.hDateFamily})`);
      t.equal(fontAudit.hMoneyWeight, '600', 'HUD .h-money uses Outfit weight 600');
      t.expect(/Outfit/.test(fontAudit.hMoneyFamily), `HUD .h-money uses display font Outfit (${fontAudit.hMoneyFamily})`);

      // Verify Journal -> Garden modal h2 weight 600 and table.keys th alignment (W5-S2-03 overlap).
      await t.game('scene', 'journal');
      await t.page.click('[data-act="jtab"][data-arg="garden"]');
      await t.waitFrames(2);
      const gardenUi = await t.page.evaluate(() => {
        const h2 = document.querySelector('#screen .panel h2');
        const ths = [...document.querySelectorAll('#screen table.keys th')];
        return {
          h2Weight: h2 ? getComputedStyle(h2).fontWeight : '',
          thAligns: ths.map((el) => getComputedStyle(el).textAlign),
        };
      });
      t.equal(gardenUi.h2Weight, '600', 'modal h2 uses Outfit weight 600 (no faux-bold)');
      t.equal(gardenUi.thAligns[0], 'left', 'Garden table Area header is left-aligned');
      t.equal(gardenUi.thAligns[1], 'right', 'Garden table Tidy header is right-aligned');
      t.equal(gardenUi.thAligns[2], 'right', 'Garden table Bloom header is right-aligned');
      t.equal(gardenUi.thAligns[3], 'left', 'Garden table To do header is left-aligned');
      if (t.viewport === 'desktop') await t.shot('w2-b04-garden-table');
      await t.game('act', 'closeAll');
    },
  },
  {
    name: 'W3-P-N01: clean-checkout pack-art --verify-only / --prune-manifest orphan cleanup and preview-sprites WebP fallback + Garvan cast',
    node: true,
    async run(t) {
      const packScript = path.join(GAME_DIR, 'tools', 'pack-art.mjs');
      const prevScript = path.join(GAME_DIR, 'tools', 'preview-sprites.mjs');

      // 1) --verify-only succeeds cleanly on the repo checkout without git-ignored art-src/*.png.
      const vRepo = spawnSync(process.execPath, [packScript, '--verify-only'], { encoding: 'utf8' });
      t.equal(vRepo.status, 0, `pack-art --verify-only passes on clean checkout (${(vRepo.stdout || vRepo.stderr).trim()})`);
      t.expect(/PASS\s+verify-only/.test(vRepo.stdout), `verify-only prints PASS summary (${vRepo.stdout.trim()})`);

      // 2) Isolated temp checkout: verify orphan detection (exit 1) and --prune-manifest automatic WebP unlink + recovery (exit 0).
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'w2-b04-pack-'));
      try {
        fs.mkdirSync(path.join(tmp, 'art-src'), { recursive: true });
        fs.mkdirSync(path.join(tmp, 'assets'), { recursive: true });
        const keepBuf = fs.readFileSync(path.join(GAME_DIR, 'assets', 'rock.webp'));
        fs.writeFileSync(path.join(tmp, 'assets', 'rock.webp'), keepBuf);
        fs.writeFileSync(path.join(tmp, 'assets', 'orphan-legacy.webp'), keepBuf);
        fs.writeFileSync(path.join(tmp, 'art-src', 'art.json'), JSON.stringify({
          quality: 0.84,
          items: [{ name: 'rock', src: 'rock.png', w: 160 }],
        }));
        fs.writeFileSync(path.join(tmp, 'assets', 'manifest.json'), JSON.stringify({
          rock: { file: 'rock.webp', w: 160, h: 135, bytes: keepBuf.length },
          'orphan-legacy': { file: 'orphan-legacy.webp', w: 160, h: 135, bytes: keepBuf.length },
        }));

        const vDirty = spawnSync(process.execPath, [packScript, '--verify-only', '--game-dir', tmp], { encoding: 'utf8' });
        t.equal(vDirty.status, 1, 'pack-art --verify-only fails when stale manifest key / orphan WebP exists');
        t.expect(/orphan-legacy/.test(vDirty.stderr), `verify-only names orphan asset (${vDirty.stderr.trim()})`);

        const pruned = spawnSync(process.execPath, [packScript, '--prune-manifest', '--game-dir', tmp], { encoding: 'utf8' });
        t.equal(pruned.status, 0, `pack-art --prune-manifest succeeds without source PNGs (${(pruned.stdout || pruned.stderr).trim()})`);
        t.equal(fs.existsSync(path.join(tmp, 'assets', 'orphan-legacy.webp')), false, 'orphan assets/orphan-legacy.webp unlinked from disk');
        t.equal(fs.existsSync(path.join(tmp, 'assets', 'rock.webp')), true, 'active assets/rock.webp preserved');
        const manAfter = JSON.parse(fs.readFileSync(path.join(tmp, 'assets', 'manifest.json'), 'utf8'));
        t.equal('orphan-legacy' in manAfter, false, 'stale manifest key removed');
        t.equal('rock' in manAfter, true, 'active manifest key preserved');

        const vClean = spawnSync(process.execPath, [packScript, '--verify-only', '--game-dir', tmp], { encoding: 'utf8' });
        t.equal(vClean.status, 0, `pack-art --verify-only passes after --prune-manifest (${(vClean.stdout || vClean.stderr).trim()})`);

        // 3) preview-sprites.mjs falls back to assets/chars-*.webp and renders the 7-member Garvan cast (zero legacy farm-sim presets).
        const prevSrc = fs.readFileSync(prevScript, 'utf8');
        for (const badHat of ['bonnet', 'fedora', 'cap-fur', 'helmet', 'scarf']) {
          t.expect(!prevSrc.includes(`'${badHat}'`), `preview-sprites.mjs removes legacy farm-sim preset '${badHat}'`);
        }
        const chk = spawnSync(process.execPath, [prevScript, '--check'], { encoding: 'utf8' });
        t.equal(chk.status, 0, `preview-sprites --check passes on clean checkout (${(chk.stdout || chk.stderr).trim()})`);
        t.expect(/assets\/chars-trousers\.webp/.test(chk.stdout) && /assets\/chars-dress\.webp/.test(chk.stdout) && /assets\/chars-overlay\.webp/.test(chk.stdout),
          `preview-sprites falls back to shipped assets/chars-*.webp (${chk.stdout.trim()})`);
        for (const member of ['Keeper', 'Ruth', 'Dale', 'Mariana', 'Bev', 'Tomás', 'Opal']) {
          t.expect(chk.stdout.includes(member), `preview-sprites includes Garvan cast member ${member}`);
        }

        const outPng = path.join(tmp, 'preview-chars.png');
        const rendered = spawnSync(process.execPath, [prevScript, '--out', outPng], { encoding: 'utf8', timeout: 30000 });
        t.equal(rendered.status, 0, `preview-sprites full render succeeds without art-src/*.png (${(rendered.stdout || rendered.stderr).trim()})`);
        t.expect(fs.existsSync(outPng) && fs.statSync(outPng).size > 10000, 'preview-sprites writes non-empty PNG review sheet');
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    },
  },
  {
    name: 'W3-S5-04: no 1200ms wantAll race, incremental texCanvas pre-warm, Two-Tier 768-LRU cache, v.id%24 visitors, and 160-particle cap',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // 1) On Title, waitForStable() must wait deterministically for fonts + vista-garvan + wantAll() with zero 1200ms race.
      await t.waitForStable();
      await t.waitFrames(10);
      const titleState = await t.state();
      t.equal(titleState.scene, 'title', 'starts on title screen');
      t.equal(titleState.artPending, 0, 'all manifest art finished decoding on title');
      t.equal(titleState.artLoaded, titleState.artTotal, `wantAll() streamed all ${titleState.artTotal} assets on title (${titleState.artLoaded}/${titleState.artTotal})`);
      t.expect(titleState.terrainWarmed >= 12, `incremental warmTerrainStep() pre-warmed terrain textures on idle title frames (${titleState.terrainWarmed})`);

      // Verify isIdle() returns false if wantedAll is unset while ART.on is true.
      const idleGuard = await t.page.evaluate(() => {
        const prev = window.__gwApp.wantedAll;
        window.__gwApp.wantedAll = false;
        const blocked = window.__game.isIdle();
        window.__gwApp.wantedAll = prev;
        return blocked;
      });
      t.equal(idleGuard, false, 'isIdle() stays false until wantAll() has been triggered');

      // 2) Entering gameplay after title pre-warm uses already-warmed pinned terrain patterns.
      await garden(t, { day: 5, at: 'gate', time: 700 });
      await t.waitForStable();
      const gameState = await t.state();
      t.expect(gameState.painted.terrain, 'painted terrain active on first gameplay frame');
      t.expect(gameState.terrainWarmed >= 12, `terrain textures stay pinned after entering gameplay (${gameState.terrainWarmed})`);
      t.log(`cold first chunk bake after title pre-warm: ${gameState.bakeLog[0]} ms (max ${gameState.bakeMs} ms, warmed ${gameState.terrainWarmed})`);

      // 3) Two-Tier art.js cache: pinned keys never evicted, dynamic LRU capped at 768 with touch-on-get, clearArt clears urlCache too.
      const cacheRes = await t.page.evaluate(() => {
        const A = window.__gwArt;
        A.clearArt();
        const empty = A.artCacheStats();
        const pinKeys = ['tex|test-pin|64', 'img|bld-test-pin|64', 'snow|bld-test-pin|64', 'i|test-pin|32', 'lbl|test-pin|32'];
        for (const k of pinKeys) A.cached(k, 8, 8, () => {});
        const afterPin = A.artCacheStats();
        for (let i = 0; i < A.DYNAMIC_CACHE_CAP; i++) A.cached(`pp|dyn|${i}`, 4, 4, () => {});
        // Touch key 0 so LRU moves it to most-recently-used before overflowing the cap.
        A.cached('pp|dyn|0', 4, 4, () => {});
        for (let i = A.DYNAMIC_CACHE_CAP; i < A.DYNAMIC_CACHE_CAP + 80; i++) A.cached(`pp|dyn|${i}`, 4, 4, () => {});
        const afterOverflow = A.artCacheStats();
        const pinsAlive = pinKeys.every((k) => A.hasCached(k));
        const touchedAlive = A.hasCached('pp|dyn|0');
        const oldestEvicted = !A.hasCached('pp|dyn|1');
        const newestAlive = A.hasCached(`pp|dyn|${A.DYNAMIC_CACHE_CAP + 79}`);
        A.iconURL('trowel');
        const withUrl = A.artCacheStats();
        A.clearArt();
        const afterClear = A.artCacheStats();
        return { empty, afterPin, afterOverflow, pinsAlive, touchedAlive, oldestEvicted, newestAlive, withUrl, afterClear, cap: A.DYNAMIC_CACHE_CAP };
      });
      t.equal(cacheRes.cap, 768, 'DYNAMIC_CACHE_CAP is 768');
      t.equal(cacheRes.empty.total, 0, 'clearArt() starts with empty cache');
      t.equal(cacheRes.afterPin.pinned, 5, 'all 5 pinned key prefixes land in pinned tier');
      t.equal(cacheRes.afterPin.dynamic, 0, 'pinned keys do not enter dynamic LRU tier');
      t.equal(cacheRes.afterOverflow.dynamic, 768, `dynamic LRU capped at 768 after 848 inserts (got ${cacheRes.afterOverflow.dynamic})`);
      t.equal(cacheRes.afterOverflow.pinned, 5, 'pinned tier size unchanged under dynamic eviction');
      t.equal(cacheRes.pinsAlive, true, 'all 5 pinned entries survive dynamic LRU eviction');
      t.equal(cacheRes.touchedAlive, true, 'LRU touch-on-get keeps touched dynamic entry alive');
      t.equal(cacheRes.oldestEvicted, true, 'oldest untouched dynamic entry evicted beyond 768');
      t.equal(cacheRes.newestAlive, true, 'newest dynamic entry retained');
      t.expect(cacheRes.withUrl.urls >= 1, `iconURL populates urlCache (${cacheRes.withUrl.urls})`);
      t.equal(cacheRes.afterClear.total, 0, 'clearArt() empties pinned + dynamic');
      t.equal(cacheRes.afterClear.urls, 0, 'clearArt() also clears urlCache');

      // 4) Visitor cache key & look unified at v.id % 24 (24 distinct buckets, 0 extra entries for IDs 24..47).
      const visRes = await t.page.evaluate(() => {
        const A = window.__gwArt;
        const gm = window.__gwApp.gm;
        const px = gm.S.player.x, py = gm.S.player.y;
        const mkVisitors = (n) => Array.from({ length: n }, (_, i) => ({
          id: i, x: px + ((i % 6) - 2.5) * 0.4, y: py + (Math.floor(i / 6) - 1) * 0.4,
          face: 'down', moving: false, dog: false, emoteT: 0, emote: '',
        }));
        const saved = gm.S.visitors;
        try {
          A.clearArt();
          gm.S.visitors = mkVisitors(16);
          window.__game.act('render');
          const d16 = A.artCacheStats().dynamic;

          gm.S.visitors = mkVisitors(24);
          window.__game.act('render');
          const d24 = A.artCacheStats().dynamic;

          gm.S.visitors = mkVisitors(48);
          window.__game.act('render');
          const d48 = A.artCacheStats().dynamic;
          return { d16, d24, d48 };
        } finally {
          gm.S.visitors = saved;
          window.__game.act('render');
        }
      });
      t.expect(visRes.d24 > visRes.d16, `visitors use 24 distinct buckets rather than collapsing at %16 (d16=${visRes.d16}, d24=${visRes.d24})`);
      t.equal(visRes.d48, visRes.d24, `visitor IDs 24..47 reuse the 24 modulo buckets with 0 extra cache growth (d24=${visRes.d24}, d48=${visRes.d48})`);

      // 5) Particle pool hard-capped at 160 with FIFO eviction. W3-B11 (W4-S3-03) splits the 160 slots into tier budgets
      //    (48 ambient / 80 action / 32 urgent); can bursts and hearts are both Tier 2, so this flood now stops at 80
      //    (tests/w3-b11.test.mjs fills every tier to its cap and the whole pool to 160).
      const partRes = await t.page.evaluate(() => {
        const sc = window.__gwScene;
        const prevReduced = sc.R.reduced;
        sc.R.reduced = false;
        sc.R.particles.length = 0;
        const p = window.__gwApp.gm.S.player;
        for (let i = 0; i < 30; i++) sc.addFx('water', Math.floor(p.x), Math.floor(p.y));
        const afterWater = sc.R.particles.length;
        for (let i = 0; i < 10; i++) sc.addHearts(p.x, p.y);
        const afterHearts = sc.R.particles.length;
        const tailIsHeart = !!sc.R.particles[sc.R.particles.length - 1]?.heart;
        const stateCount = window.__game.getState().particles;
        sc.R.particles.length = 0;
        sc.R.reduced = prevReduced;
        return { cap: sc.PARTICLE_CAP, afterWater, afterHearts, tailIsHeart, stateCount };
      });
      t.equal(partRes.cap, 160, 'PARTICLE_CAP exported as 160');
      t.equal(partRes.afterWater, 80, `addFx water burst capped at the Tier 2 budget of 80 (got ${partRes.afterWater})`);
      t.equal(partRes.afterHearts, 80, `addHearts respects the Tier 2 budget of 80 (got ${partRes.afterHearts})`);
      t.equal(partRes.tailIsHeart, true, 'FIFO eviction keeps newest particles when cap is reached');
      t.equal(partRes.stateCount, 80, 'compact().particles reports the capped active count (80)');
    },
  },
];
