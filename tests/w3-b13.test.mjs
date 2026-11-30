// Wave 3 Batch W3-B13 regression tests (WF-5 ux_architecture): W5-P-N02 gifting from anywhere in the Pack with
// operational supplies blocked, and W5-S1-03 Pause/Board sub-modals that return to their parent plus a 1-tap
// Sound toggle in Pause, and a check that W5-S1-04's intro postcard (built in W2-S4-01) fits 320x568. Each test logs the page size against the 665,600-char guard (ruling 6).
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
  {
    name: 'W5-S1-03: Settings/Help/Journal opened from Pause or Board go Back to it (button and Esc); Pause has a 1-tap Sound toggle',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const modal = async () => (await t.state()).modal;
      const closeText = () => t.page.evaluate(() => document.querySelector('#screen [data-act="close"]')?.textContent.replace(/\s+/g, ' ').trim());
      await t.game('scene', 'pause');
      for (const sub of ['settings', 'help', 'journal']) {
        await t.page.click(`#screen [data-act="open"][data-arg="${sub}"]`);
        t.equal(await modal(), sub, `${sub} opens from Pause`);
        t.expect(/^Back\b/.test(await closeText()), `${sub} from Pause shows a Back button (${await closeText()})`);
        if (sub === 'help') await t.page.click('#screen [data-act="close"]'); else await t.page.keyboard.press('Escape');
        t.equal(await modal(), 'pause', `${sub} ${sub === 'help' ? 'Back button' : 'Esc'} returns to Pause`);
      }
      await t.page.keyboard.press('Escape');
      t.equal(await modal(), null, 'Esc on Pause itself resumes play');

      // Journal from the Board returns to the Board; a Journal opened on its own still closes to play.
      await t.game('scene', 'board');
      await t.page.click('#screen [data-act="open"][data-arg="journal"]');
      t.expect(/^Back\b/.test(await closeText()), 'Journal from Board shows Back');
      await t.page.click('#screen [data-act="close"]');
      t.equal(await modal(), 'board', 'Journal Back returns to the Board');
      await t.game('act', 'closeAll');
      await t.game('scene', 'journal');
      t.expect(/^Close\b/.test(await closeText()), 'Journal opened directly keeps Close');
      await t.page.click('#screen [data-act="close"]');
      t.equal(await modal(), null, 'directly opened Journal closes to play');

      // Pause: Sound On / Muted toggles in one tap and stays in Pause.
      await t.game('scene', 'pause');
      const snd = () => t.page.evaluate(() => ({ text: document.querySelector('#screen [data-act="mute"]')?.textContent.trim(), mute: !!window.__gwApp.settings.mute }));
      t.equal(await snd(), { text: 'Sound: On', mute: false }, 'Pause shows Sound: On');
      await t.page.click('#screen [data-act="mute"]');
      t.equal(await snd(), { text: 'Sound: Muted', mute: true }, 'one tap mutes, label reads Sound: Muted');
      t.equal(await modal(), 'pause', 'muting keeps Pause open');
      if (t.viewport === 'mobile') { await t.page.setViewportSize({ width: 320, height: 568 }); await t.waitFrames(2); await t.checkLayout(); await t.shot('w3-b13-pause-320'); await t.page.setViewportSize({ width: 390, height: 844 }); }
      else await t.shot('w3-b13-pause');
      await t.page.click('#screen [data-act="mute"]');
      t.equal(await snd(), { text: 'Sound: On', mute: false }, 'a second tap unmutes');
      await t.game('act', 'closeAll');
      t.log(`outerHTML chars in game: ${await pageChars(t)} (${665600 - (await pageChars(t))} left under 665,600)`);
    },
  },
  {
    name: 'W5-S1-04 (already built in W2-S4-01): the intro postcard fits above the fold at 320x568 with its g-acres Source collapsed',
    viewports: ['mobile'],
    async run(t) {
      await t.page.setViewportSize({ width: 320, height: 568 });
      await t.seed(3);
      await t.game('newGame', { skipIntro: false });
      t.equal((await t.state()).modal, 'card', 'new game opens the intro postcard');
      await t.waitFrames(2);
      const c = await t.page.evaluate(() => {
        const p = document.querySelector('#screen .panel'), b = p.querySelector('[data-act="cardnext"]'), det = p.querySelector('details.card-src');
        return { cta: b?.textContent.trim(), ctaBottom: b?.getBoundingClientRect().bottom, vh: window.innerHeight, scroll: p.scrollHeight - p.clientHeight, paras: p.querySelectorAll(':scope > p:not(.muted)').length, open: !!det?.open, summary: det?.querySelector('summary')?.textContent.trim(), acres: /210-acre/.test(det?.textContent || '') };
      });
      t.equal(c.cta, 'Clock in', 'the call to action is Clock in');
      t.expect(c.ctaBottom <= c.vh && c.scroll <= 1, `Clock in sits above the fold at 320x568 (bottom ${c.ctaBottom?.toFixed(1)} of ${c.vh}, panel overflow ${c.scroll}px)`);
      t.equal({ paras: c.paras, open: c.open, summary: c.summary, acres: c.acres }, { paras: 2, open: false, summary: 'Source', acres: true }, 'Ruth\'s 2 sentences, one collapsed Source holding g-acres');
      await t.shot('w3-b13-intro-320'); await t.checkLayout();
      await t.page.setViewportSize({ width: 390, height: 844 });
    },
  },
];
