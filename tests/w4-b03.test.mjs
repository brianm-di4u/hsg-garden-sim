// Wave 4 batch W4-B03 regression tests (WF-1 vision pillars).
// W1-S1-03: a Senior gardener (tier 3) in Year 2 or later may pick the tulip palette for the next planting at the
// Greenhouse supply bench (outside the January planting window, so a planting never mixes two palettes). The
// string-line pattern stays Garvan's; only its three colours change, from PALETTES the game already draws.
// Year 1 never offers the choice and always plants the prescribed design (CD-WF6-04), and not choosing (tulipPal -1,
// the default for new games and for older saves without the key, CD-WF0-05) gives exactly the old palette rotation.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { garden, yd, useOn, standBy, contrastReport } from './helpers.mjs';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'js', 'sim');
const imp = (f) => import(pathToFileURL(path.join(SRC, f)).href);
const Y = 112; // days in a game year
// tulipDesign() exactly as it was before W4-B03 (world.js at 88bd5d4), the reference for "today's palette".
const OLD_THEMES = [(i) => (Math.floor(i / 2) % 3), (i, j) => ((i + j) % 3 === 0 ? 0 : (i + 2 * j) % 5 < 2 ? 1 : 2), (i, j) => ((i ^ j) & 1 ? 1 : (i % 4 === 0 ? 2 : 0)), (i, j, cx, cy) => Math.floor(Math.hypot(i - cx, j - cy) * 0.9) % 3];
const OLD_PALETTES = [['red', 'yellow', 'white'], ['pink', 'purple', 'white'], ['orange', 'yellow', 'red'], ['purple', 'yellow', 'pink'], ['white', 'red', 'pink']];
function oldDesign(bed, x, y, year) {
  const xs = bed.tiles.map((t) => t[0]), ys = bed.tiles.map((t) => t[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), cx = (Math.max(...xs) - x0) / 2, cy = (Math.max(...ys) - y0) / 2;
  const th = OLD_THEMES[(year + bed.id.length) % OLD_THEMES.length], pal = OLD_PALETTES[(year * 2 + bed.id.length) % OLD_PALETTES.length];
  return pal[th(x - x0, y - y0, cx, cy)];
}
const designs = (t) => t.page.evaluate(() => { const gm = window.__gwApp.gm; return gm.tulipTiles.map((k) => { const [x, y] = k.split(',').map(Number); return [k, window.__game.act('design', x, y)]; }); });
// A free display-bed tile with a free tile below to stand on; `skip` lists colours the tile must not want.
const freeBed = (t, skip = {}) => t.page.evaluate((skip) => { const gm = window.__gwApp.gm; return gm.tulipTiles.map((k) => k.split(',').map(Number)).find(([x, y]) => !gm.S.beds[x + ',' + y] && !window.__game.act('blocked', x, y + 1) && skip[x + ',' + y] !== window.__game.act('design', x, y)); }, skip);
const S = (t, k) => t.page.evaluate((k) => window.__gwApp.gm.S[k], k);

export const tests = [
  {
    name: 'W1-S1-03: not choosing gives exactly the old design; a chosen palette keeps the pattern and is ignored in Year 1',
    node: true,
    async run(t) {
      const [sim, world] = await Promise.all([imp('sim.js'), imp('world.js')]);
      t.equal(world.PALETTES, OLD_PALETTES, 'the palettes are the five the game already drew (no new colours)');
      const gm = sim.newGame({ seed: 7 });
      let tiles = 0, diffDefault = 0, diffYear1 = 0, offPal = 0, offPattern = 0;
      for (const bed of gm.world.beds) for (const [x, y] of bed.tiles) {
        tiles++;
        for (let yr = 1; yr <= 6; yr++) {
          const old = oldDesign(bed, x, y, yr);
          for (const p of [undefined, null, -1]) if (world.tulipDesign(bed, x, y, yr, p) !== old) diffDefault++;
          for (let p = 0; p < 5; p++) {
            const c = world.tulipDesign(bed, x, y, yr, p);
            if (yr === 1) { if (c !== old) diffYear1++; continue; }
            if (!OLD_PALETTES[p].includes(c)) offPal++;
            // Same string-line pattern: the chosen palette's colour sits at the slot the old palette's colour did.
            if (OLD_PALETTES[p].indexOf(c) !== OLD_PALETTES[(yr * 2 + bed.id.length) % 5].indexOf(old)) offPattern++;
          }
        }
      }
      t.log(`${tiles} bed tiles x 6 years: default differs ${diffDefault}, Year-1 with a palette differs ${diffYear1}, off-palette ${offPal}, off-pattern ${offPattern}`);
      t.expect(tiles > 100, `bed tiles checked (${tiles})`);
      t.equal(diffDefault, 0, 'no palette (undefined, null or -1) gives exactly the old design in every year');
      t.equal(diffYear1, 0, 'Year 1 always plants the prescribed design, whatever tulipPal holds (CD-WF6-04)');
      t.equal(offPal, 0, 'Year 2+: every tile takes a colour of the chosen palette');
      t.equal(offPattern, 0, 'Year 2+: the chosen palette keeps the string-line pattern');
    },
  },
  {
    name: 'W1-S1-03: only a Year 2+ Senior gardener can choose, never during the planting window; tulipPal saves and older saves default to -1',
    node: true,
    async run(t) {
      const [sim, save] = await Promise.all([imp('sim.js'), imp('save.js')]);
      const gm = sim.newGame({ seed: 7 }), St = gm.S;
      t.equal(St.tulipPal, -1, 'a new game starts on Garvan\'s design (tulipPal -1)');
      const at = (day, tier) => { St.day = day; St.tier = tier; return sim.palPick(gm); };
      t.equal([at(yd('su', 5), 3), at(yd('wi', 25), 3)], [false, false], 'Year 1: no choice, even at tier 3');
      t.equal(sim.setTulipPal(gm, 2), false, 'Year 1: setTulipPal refuses');
      t.equal(St.tulipPal, -1, 'Year 1: tulipPal is unchanged');
      t.equal([at(Y + yd('su', 5), 1), at(Y + yd('su', 5), 2)], [false, false], 'Year 2 below Senior gardener (tier 1, 2): no choice');
      t.equal([at(Y + yd('wi', 11), 3), at(Y + yd('wi', 19), 3)], [false, false], 'Senior gardener: no change inside the planting window (wi 11..19)');
      t.equal([at(Y + yd('wi', 10), 3), at(Y + yd('wi', 20), 3), at(Y + yd('sp', 1), 3), at(2 * Y + yd('fa', 3), 3)], [true, true, true, true], 'Senior gardener, Year 2+: choice open outside the window');
      t.equal(sim.setTulipPal(gm, '3'), true, 'Senior gardener sets palette 3');
      t.equal(St.tulipPal, 3, 'tulipPal is 3');
      t.equal([sim.setTulipPal(gm, 5), sim.setTulipPal(gm, 'x'), St.tulipPal], [false, false, 3], 'an unknown palette is refused');
      const again = save.parse(save.serialize(St));
      t.equal(again.tulipPal, 3, 'tulipPal survives a save and load');
      const old = JSON.parse(save.serialize(St)); delete old.state.tulipPal;
      let loaded = null, err = null;
      try { loaded = save.parse(JSON.stringify(old)); sim.attach(loaded); } catch (e) { err = e.message; }
      t.expect(!err && loaded.tulipPal === -1, `an older save without tulipPal loads with Garvan's design, -1 (${err || loaded.tulipPal})`);
      t.equal(sim.setTulipPal(gm, -1), true, 'Senior gardener can go back to Garvan\'s design');
    },
  },
  {
    name: 'W1-S1-03: coachTile() names the chosen Year 2+ palette cultivar and keeps Garvan\'s design in Year 1',
    node: true,
    async run(t) {
      const [sim, world, D] = await Promise.all([imp('sim.js'), imp('world.js'), imp('data.js')]);
      const probe = (day, pal) => {
        const gm = sim.newGame({ seed: 7, day });
        const St = gm.S;
        St.tier = 3; St.tulipPal = pal; St.beds = {}; St.weeds = {}; St.leaves = {}; St.litter = {};
        St.sel = 0; // hand pruners (not a bulb, so useItemAt falls through to coachTile)
        const yr = sim.yearNo(St);
        for (const bed of gm.world.beds) for (const [x, y] of bed.tiles) {
          const defC = world.tulipDesign(bed, x, y, yr, -1);
          const customC = world.tulipDesign(bed, x, y, yr, pal);
          if (yr > 1 && customC === defC) continue;
          if (yr === 1 && world.tulipDesign(bed, x, y, 2, pal) === defC) continue;
          gm.events.length = 0;
          sim.useItemAt(gm, x, y);
          const msg = (gm.events.find((e) => e.type === 'toast') || {}).text || '';
          return { defC, customC, want: D.TULIP_BADGES[customC], msg };
        }
        return null;
      };
      const y2 = probe(Y + yd('wi', 11), 2);
      t.expect(!!y2 && y2.customC !== y2.defC, `found Year-2 bed tile where palette 2 differs from default (${JSON.stringify(y2)})`);
      t.equal(y2.msg, `Design calls for ${y2.want.name} (${y2.want.code}) tulip bulbs from the greenhouse.`, 'Year 2 coachTile() names the chosen palette cultivar, not Garvan\'s default');
      const y1 = probe(yd('wi', 11), 2);
      t.expect(!!y1, 'found Year-1 bed tile');
      t.equal(y1.msg, `Design calls for ${y1.want.name} (${y1.want.code}) tulip bulbs from the greenhouse.`, 'Year 1 coachTile() still names Garvan\'s prescribed cultivar (CD-WF6-04)');
    },
  },
  {
    name: 'W1-S1-03: Year 1 shows no palette choice and plants the prescribed string-line',
    viewports: ['desktop'],
    async run(t) {
      await garden(t, { seed: 7, day: yd('su', 5), at: 'gate', time: 620, weather: 'clear', setup: { tier: 3 } });
      await t.game('scene', 'supplies');
      t.equal(await t.page.locator('[data-act="tulipPal"]').count(), 0, 'Year 1 (even at tier 3): the Greenhouse bench shows no palette buttons');
      await t.game('act', 'closeAll');
      t.equal(await t.game('act', 'tulipPal', 2), false, 'Year 1: the tulipPal hook refuses');
      // Even a save that somehow holds a palette plants Year 1 to the prescribed design.
      await garden(t, { seed: 7, day: yd('wi', 12), at: 'gate', time: 620, weather: 'clear' });
      const def = await designs(t);
      await t.game('setState', { tulipPal: 2 });
      t.equal(await designs(t), def, 'Year 1 planting window: every tile wants the same colour with or without a palette');
      const [x, y] = await freeBed(t), want = await t.game('act', 'design', x, y);
      await t.game('act', 'fill', [['bulb:' + want, 2]]);
      await useOn(t, 'bulb:' + want, x, y);
      const bed = await t.page.evaluate((k) => window.__gwApp.gm.S.beds[k], x + ',' + y);
      t.expect(bed && bed.c === want && bed.ok, `the prescribed colour plants as a match (${JSON.stringify(bed)})`);
      await t.shot('w4-b03-year1-planting');
    },
  },
  {
    name: 'W1-S1-03: a Year 2+ Senior gardener picks the next planting\'s palette at the Greenhouse; it saves, plants and blooms',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      // Year 2 Groundskeeper (tier 2): no choice yet.
      await garden(t, { seed: 7, day: Y + yd('su', 5), at: 'gate', time: 620, weather: 'clear', setup: { tier: 2 } });
      await t.game('scene', 'supplies');
      t.equal(await t.page.locator('[data-act="tulipPal"]').count(), 0, 'Year 2 at tier 2: no palette buttons');
      await t.game('act', 'closeAll');
      // Senior gardener in Year 3 summer.
      await garden(t, { seed: 7, day: 2 * Y + yd('su', 5), at: 'gate', time: 620, weather: 'clear', setup: { tier: 3 } });
      const def = await designs(t);
      await t.game('scene', 'supplies');
      t.equal(await t.page.locator('[data-act="tulipPal"]').count(), 6, 'Senior gardener: Garvan\'s design plus the five palettes');
      t.equal(await t.page.getAttribute('[data-act="tulipPal"][data-arg="-1"]', 'aria-pressed'), 'true', 'not choosing is Garvan\'s design, shown pressed');
      await t.checkLayout();
      const cr = await contrastReport(t.page);
      t.equal(cr.fails.length, 0, `supply bench with the palette choice passes WCAG contrast (${cr.fails.map((f) => f.text).join(', ')})`);
      await t.page.locator('[data-act="tulipPal"][data-arg="2"]').scrollIntoViewIfNeeded();
      await t.shot('w4-b03-palette-default');
      await t.page.click('[data-act="tulipPal"][data-arg="2"]');
      await t.page.waitForFunction(() => document.querySelector('[data-act="tulipPal"][data-arg="2"]')?.getAttribute('aria-pressed') === 'true');
      t.equal(await S(t, 'tulipPal'), 2, 'clicking a palette sets tulipPal 2');
      t.equal(await t.page.getAttribute('[data-act="tulipPal"][data-arg="2"]', 'aria-label'), 'Orange, Yellow, Red', 'the palette button is named by its colours');
      t.equal(await t.page.getAttribute('[data-act="tulipPal"][data-arg="-1"]', 'aria-pressed'), 'false', 'Garvan\'s design is no longer pressed');
      await t.page.locator('[data-act="tulipPal"][data-arg="2"]').scrollIntoViewIfNeeded();
      await t.shot('w4-b03-palette-chosen');
      await t.game('act', 'closeAll');
      // The choice persists through a save and reload.
      t.expect(await t.game('act', 'save'), 'saved');
      await t.game('act', 'reloadSave');
      t.equal(await S(t, 'tulipPal'), 2, 'tulipPal 2 survives save and reload');
      // An older save without the key loads with Garvan's design.
      const o = JSON.parse(await t.game('act', 'rawSave')); delete o.state.tulipPal; const raw = JSON.stringify(o);
      await t.game('act', 'loadRaw', raw);
      t.equal(await S(t, 'tulipPal'), -1, 'an older save loads with tulipPal -1');
      t.equal(await designs(t), def, 'and wants exactly the default design');
      // The next planting (Year 3 January closure) follows the chosen palette; the bench offers no change mid-window.
      await garden(t, { seed: 7, day: 2 * Y + yd('wi', 12), at: 'gate', time: 620, weather: 'clear', setup: { tier: 3, tulipPal: 2 } });
      const d = await designs(t), cols = [...new Set(d.map(([, c]) => c))].sort();
      t.equal(cols, ['orange', 'red', 'yellow'], 'every display-bed tile wants orange, yellow or red');
      await t.game('scene', 'supplies');
      t.equal(await t.page.locator('[data-act="tulipPal"]').count(), 0, 'no palette change inside the planting window');
      await t.game('act', 'closeAll');
      const [x, y] = await freeBed(t, Object.fromEntries(def)), want = await t.game('act', 'design', x, y);
      t.expect(want !== Object.fromEntries(def)[x + ',' + y], `the planted tile wants ${want} under the palette, not its default colour ${Object.fromEntries(def)[x + ',' + y]}`);
      await t.game('act', 'fill', [['bulb:' + want, 2]]);
      await useOn(t, 'bulb:' + want, x, y);
      const bed = await t.page.evaluate((k) => window.__gwApp.gm.S.beds[k], x + ',' + y);
      t.expect(bed && bed.c === want && bed.ok, `a ${want} bulb plants as a match (${JSON.stringify(bed)})`);
      await t.shot('w4-b03-palette-planting');
      // Planted to the palette, the beds bloom in its colours in the spring Tulip Extravaganza.
      const beds = Object.fromEntries(d.map(([k, c]) => [k, { p: 'tulip', c, ok: true }]));
      await garden(t, { seed: 7, day: 3 * Y + yd('sp', 5), at: 'gate', time: 660, weather: 'clear', setup: { tier: 3, tulipPal: 2 } });
      await t.game('setState', { beds });
      const [bx, by] = d[Math.floor(d.length / 2)][0].split(',').map(Number);
      await standBy(t, bx, by);
      await t.shot('w4-b03-palette-bloom');
    },
  },
];
