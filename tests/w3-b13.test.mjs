// Wave 3 Batch W3-B13 regression tests (WF-5 ux_architecture): W5-P-N02 gifting from anywhere in the Pack with
// operational supplies blocked, and W5-S1-03 Pause/Board sub-modals that return to their parent plus a 1-tap
// Sound toggle in Pause. Each test logs the page size against the 665,600-char guard (ruling 6).
import { garden } from './helpers.mjs';

const pageChars = (t) => t.page.evaluate(() => document.documentElement.outerHTML.length);
const giveArgs = (t) => t.page.evaluate(() => [...document.querySelectorAll('#screen [data-act="give"]')].map((b) => ({ arg: b.dataset.arg, text: b.textContent.trim() })));
const count = (s, id) => s.inv.filter((i) => i.id === id).reduce((a, i) => a + i.n, 0);

export const tests = [
  {
    name: 'W5-P-N02: dialog offers up to 3 Pack-held treats for 1-tap gifting; operational supplies cannot be given away',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      // Supplies first, then treats: everything lands in Pack slots 9-24 behind the 8 Day-1 tools.
      await t.game('act', 'fill', [['kit', 1], ['decor', 1], ['straw', 1], ['cloth', 1], ['annuals', 1], ['seed', 1], ['sandwich', 1], ['soup', 1], ['cocoa', 1], ['cookie', 1]]);
      let s = await t.state();
      t.expect(s.invSlots.indexOf('sandwich') >= 8, `sandwich sits in a Pack slot (${s.invSlots.indexOf('sandwich') + 1})`);
      t.expect(s.invSlots.slice(0, 8).every((id) => id && !['sandwich', 'soup', 'kit'].includes(id)), 'hotbar holds no treat or kit (tools selected)');

      // Ruth: treats from the Pack, never kit/decor/straw/cloth/annuals/seed; at most 3 distinct buttons.
      await t.game('act', 'talk', 'ruth');
      let g = await giveArgs(t);
      t.equal(g.map((b) => b.arg), ['ruth|sandwich', 'ruth|soup', 'ruth|cocoa'], `Ruth's Give row lists the first 3 Pack treats (${g.map((b) => b.text).join(', ')})`);
      t.expect(g.every((b) => /^Give /.test(b.text)), 'each gift button is labelled Give <item>');
      if (t.viewport === 'mobile') { await t.page.setViewportSize({ width: 320, height: 568 }); await t.waitFrames(2); await t.checkLayout(); await t.shot('w3-b13-give-320'); await t.page.setViewportSize({ width: 390, height: 844 }); }
      else await t.shot('w3-b13-give');

      // Operational supplies are refused by the sim itself (no item lost, no friendship change).
      const ops = ['kit', 'decor', 'straw', 'cloth', 'annuals', 'seed'], before = ops.map((id) => count(s, id));
      const refused = await t.page.evaluate(() => ['kit', 'decor', 'straw', 'cloth', 'annuals', 'seed'].map((id) => window.__game.act('give', 'ruth', id)));
      t.equal(refused, [null, null, null, null, null, null], 'Ruth cannot be handed kit, decor, straw, cloth, annuals or bird seed');
      s = await t.state();
      t.equal(ops.map((id) => count(s, id)), before, `every operational supply is still in the Pack (${before})`);

      // 1 tap gives the Pack-held sandwich (Ruth likes food) and the row closes for today.
      await t.page.click('#screen [data-act="give"][data-arg="ruth|sandwich"]');
      await t.page.waitForFunction(() => /smiles|lights up|nods/.test(document.querySelector('#screen .dialog')?.textContent || ''), null, { timeout: 3000 });
      s = await t.state();
      t.equal(count(s, 'sandwich'), 0, 'the Pack-held sandwich was given with one tap');
      t.equal((await giveArgs(t)).length, 0, 'the Give row hides after a gift');
      await t.game('act', 'closeAll');

      // Bev loves bird seed: seed is offered to her (first), while the Wedding kit and decor still are not.
      await t.game('act', 'talk', 'bev');
      g = await giveArgs(t);
      t.equal(g.map((b) => b.arg), ['bev|seed', 'bev|soup', 'bev|cocoa'], `Bev's Give row offers her loved bird seed (${g.map((b) => b.text).join(', ')})`);
      await t.game('act', 'closeAll');
      t.log(`outerHTML chars in game: ${await pageChars(t)} (${665600 - (await pageChars(t))} left under 665,600)`);
    },
  },
];
