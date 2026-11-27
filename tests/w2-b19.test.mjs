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
];
