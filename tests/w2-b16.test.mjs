// Wave 2 Batch W2-B16 regression tests: W3-P-N03, W3-S4-05, W3-S4-01, W3-S4-04.
import { garden, yd } from './helpers.mjs';

export const tests = [
  {
    name: 'W3-P-N03: Two-Tier art.js cache (pinned + 768 LRU + urlCache clear) paired with draw-time horizontal mirroring for right-facing characters & trees and v.id%24 cap',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('su', 6), at: 'gate', time: 700 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const A = window.__gwArt;
        const sc = window.__gwScene;
        const PA = sc.painted;
        const gm = window.__gwApp.gm;
        const u = Math.max(48, sc.R.u);

        // 1) Two-Tier cache integrity: pinned keys survive dynamic LRU overflow beyond 768.
        A.clearArt();
        const pins = ['tex|pin-t|64', 'img|bld-pin|64', 'snow|bld-pin|64', 'i|pin|32', 'lbl|pin|32'];
        for (const k of pins) A.cached(k, 4, 4, () => {});
        for (let i = 0; i < A.DYNAMIC_CACHE_CAP + 40; i++) A.cached(`pp|over|${i}`, 4, 4, () => {});
        const pinsAlive = pins.every((k) => A.hasCached(k));
        const dynSize = A.artCacheStats().dynamic;

        // 2) Draw-time horizontal mirroring for right-facing characters (-25% pp|* bitmaps).
        A.clearArt();
        const look = { shirt: '#d8c088', pants: '#2f3b34', hair: '#3b2a1c', skin: 2, hat: 'cap', hatColor: '#c49a52' };
        const spL = PA.personSprite('mirror-chk', look, 'left', 'idle', u);
        const spR = PA.personSprite('mirror-chk', look, 'right', 'idle', u);
        const w = Math.round(u * 1.3);
        const hasLeftKey = A.hasCached(`pp|mirror-chk|left|idle|${w}`);
        const hasRightKey = A.hasCached(`pp|mirror-chk|right|idle|${w}`);

        // 24 visitors x 4 dirs (down/up/left/right) -> max 72 dynamic pp|* entries (3 dirs cached, right mirrored at draw time).
        A.clearArt();
        const savedVis = gm.S.visitors;
        let d48AllDirs = 0;
        try {
          const px = gm.S.player.x, py = gm.S.player.y;
          const dirs = ['down', 'up', 'left', 'right'];
          gm.S.visitors = Array.from({ length: 48 }, (_, i) => ({
            id: i, x: px + ((i % 8) - 3.5) * 0.3, y: py + (Math.floor(i / 8) - 2) * 0.3,
            face: dirs[i % 4], moving: false, dog: false, emoteT: 0, emote: '',
          }));
          window.__game.act('render');
          // Render every visitor bucket across all 4 dirs to verify right shares left.
          A.clearArt();
          for (let id = 0; id < 24; id++) {
            const lk = { shirt: '#6a8a5a', pants: '#3a3a44', hair: '#2a2420', skin: id % 5, hat: 'none' };
            for (const dir of dirs) PA.personSprite('v' + id, lk, dir, 'idle', u);
          }
          d48AllDirs = A.artCacheStats().dynamic;
        } finally {
          gm.S.visitors = savedVis;
          window.__game.act('render');
        }

        // 3) Draw-time horizontal mirroring for flipped trees (-50% tree bitmaps) while keeping 5 scale buckets.
        A.clearArt();
        // Find two coords with same vary bucket ((x*7+y*13)%5) and opposite flip parity ((x*5+y*3)%2).
        // (0,0): vary=0, flip=0; (10,5): 10*7+5*13=135%5=0, 10*5+5*3=65%2=1.
        const t0 = PA.treeSprite('oak', 'su', u, 0, 0);
        const t1 = PA.treeSprite('oak', 'su', u, 10, 5);
        const treeAfterPair = A.artCacheStats().dynamic;
        const widths = new Set();
        for (let k = 0; k < 20; k++) {
          const ts = PA.treeSprite('oak', 'su', u, k, 0);
          if (ts) widths.add(ts.c.width);
        }
        const treeCacheCount = A.artCacheStats().dynamic;
        const hasFlippedTreeKey = A.hasCached(`img|tree-oak-su|${t0.c.width}|${t0.c.height}|1|#3f7a2a,0.38`);

        // 4) clearArt clears urlCache too.
        A.iconURL('trowel');
        const urlsBefore = A.artCacheStats().urls;
        A.clearArt();
        const urlsAfter = A.artCacheStats().urls;

        return {
          pinsAlive, dynSize, cap: A.DYNAMIC_CACHE_CAP,
          charSameCanvas: spL.c === spR.c, spLFlip: !!spL.flip, spRFlip: !!spR.flip,
          hasLeftKey, hasRightKey, d48AllDirs,
          treeSameCanvas: t0.c === t1.c, t0Flip: !!t0.flip, t1Flip: !!t1.flip,
          treeAfterPair, treeBuckets: widths.size, treeCacheCount, hasFlippedTreeKey,
          urlsBefore, urlsAfter,
        };
      });

      t.equal(res.pinsAlive, true, 'all 5 pinned key prefixes survive dynamic LRU overflow');
      t.equal(res.dynSize, res.cap, `dynamic LRU stays capped at ${res.cap} (got ${res.dynSize})`);
      t.equal(res.charSameCanvas, true, 'right-facing personSprite reuses left-facing cached canvas at draw time');
      t.equal(res.spLFlip, false, 'left-facing personSprite has flip=false');
      t.equal(res.spRFlip, true, 'right-facing personSprite sets flip=true for draw-time mirror');
      t.equal(res.hasLeftKey, true, 'left-facing personSprite caches under |left| key');
      t.equal(res.hasRightKey, false, 'right-facing personSprite does not allocate duplicate |right| cache entry');
      t.equal(res.d48AllDirs, 72, `24 visitors x 4 dirs cache strictly 72 bitmaps (3 dirs x 24, got ${res.d48AllDirs})`);
      t.equal(res.treeSameCanvas, true, 'flipped tree reuses unflipped cached tree canvas at draw time');
      t.equal(res.t0Flip, false, 'unflipped tree reports flip=false');
      t.equal(res.t1Flip, true, 'mirrored tree reports flip=true for draw-time ctx.scale(-1,1)');
      t.equal(res.treeAfterPair, 1, `pair of opposite-parity same-scale trees allocates only 1 cached bitmap (got ${res.treeAfterPair})`);
      t.equal(res.treeBuckets, 5, `preserves all 5 organic tree scale buckets (got ${res.treeBuckets})`);
      t.equal(res.treeCacheCount, 5, `20 trees across 5 buckets & both flips allocate strictly 5 cached bitmaps (got ${res.treeCacheCount})`);
      t.equal(res.hasFlippedTreeKey, false, 'no duplicate |1| flipped tree bitmap cached');
      t.expect(res.urlsBefore >= 1 && res.urlsAfter === 0, `clearArt() empties urlCache (${res.urlsBefore} -> ${res.urlsAfter})`);
    },
  },
  {
    name: 'W3-S4-05: pruned dead farm-sim code (.ic-seed, lampSprite, iconHtml) and wired R.fallback.add(key) telemetry across all vector fallback branches',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { day: yd('su', 6), at: 'gate', time: 700 });
      await t.waitForStable();
      await t.page.waitForFunction(() => {
        const s = window.__game.getState();
        return s.artPending === 0 && s.artLoaded >= s.artTotal;
      }, null, { timeout: 20000 });

      const res = await t.page.evaluate(() => {
        const sc = window.__gwScene;
        const PA = sc.painted;
        const ART = sc.artState;
        const gm = window.__gwApp.gm;
        const styles = [...document.querySelectorAll('style')].map((el) => el.textContent).join('\n');
        const hasIcSeed = styles.includes('.ic-seed');
        const hasDeadExports = 'lampSprite' in PA || 'iconHtml' in PA;

        // Clean painted play must emit zero vectorFallback entries.
        sc.R.fallback.clear();
        window.__game.act('render');
        const cleanFallback = window.__game.getState().vectorFallback.slice();

        // Simulate missing painted assets across terrain, building, people, peafowl, tree, and prop -> R.fallback must capture every key.
        const saved = new Map();
        const drop = (k) => { if (ART.imgs.has(k)) { saved.set(k, ART.imgs.get(k)); ART.imgs.delete(k); } };
        const px = Math.floor(gm.S.player.x), py = Math.floor(gm.S.player.y);
        const savedObj = gm.S.objs[`${px + 1},${py}`];
        const savedRock = gm.S.objs[`${px - 1},${py}`];
        const savedBird = gm.S.peafowl[0] ? { ...gm.S.peafowl[0] } : null;
        let detected = [];
        try {
          gm.S.objs[`${px + 1},${py}`] = { t: 'tree', k: 'oak', hp: 100 };
          gm.S.objs[`${px - 1},${py}`] = { t: 'rock' };
          if (gm.S.peafowl[0]) { gm.S.peafowl[0].x = px + 0.5; gm.S.peafowl[0].y = py - 0.5; gm.S.peafowl[0].mode = 'walk'; }
          drop('tex-grass');
          drop('bld-welcome');
          drop('chars-trousers');
          drop('animal-peacock');
          drop('tree-oak-su');
          drop('rock');
          sc.R.fallback.clear();
          sc.invalidateChunks();
          window.__game.act('render');
          detected = window.__game.getState().vectorFallback.slice();
        } finally {
          for (const [k, v] of saved) ART.imgs.set(k, v);
          if (savedObj === undefined) delete gm.S.objs[`${px + 1},${py}`]; else gm.S.objs[`${px + 1},${py}`] = savedObj;
          if (savedRock === undefined) delete gm.S.objs[`${px - 1},${py}`]; else gm.S.objs[`${px - 1},${py}`] = savedRock;
          if (savedBird && gm.S.peafowl[0]) Object.assign(gm.S.peafowl[0], savedBird);
          sc.R.fallback.clear();
          sc.invalidateChunks();
          window.__game.act('render');
        }
        return { hasIcSeed, hasDeadExports, cleanFallback, detected };
      });

      t.equal(res.hasIcSeed, false, 'dead farm-sim .ic-seed CSS rules pruned from bundle');
      t.equal(res.hasDeadExports, false, 'dead painted.js lampSprite/iconHtml stubs removed');
      t.equal(res.cleanFallback.length, 0, `clean painted play reports 0 vectorFallback keys (got: ${res.cleanFallback.join(', ')})`);
      for (const key of ['terrain', 'bld-welcome', 'people', 'animal-peacock', 'tree-oak-su', 'rock']) {
        t.expect(res.detected.includes(key), `R.fallback telemetry catches reverted vector fallback for "${key}" (saw: ${res.detected.join(', ')})`);
      }
    },
  },
];
