// Wave 3 follow-up W3-B16-hotfix regression tests.
// Ruling 7 part 1 (Owner Decision 170): this repo's checkLayout() accepts a control past the viewport edge only
// inside an on-screen strip that scrolls sideways; every other off-screen control still fails.
import { garden } from './helpers.mjs';

// Run checkLayout() and collect its failures instead of failing the test, so a test can expect a failure.
async function layoutIssues(t) {
  const caught = [], fail = t.fail;
  t.fail = (m) => caught.push(m);
  try { await t.checkLayout(); } finally { t.fail = fail; }
  return caught;
}

// Fixtures on top of the running game. Each control's label starts with its case name, so the test reads
// only the issues its own fixtures raise.
function addFixtures(page, which) {
  return page.evaluate((which) => {
    const W = innerWidth, wide = Math.ceil(W / 3) + 20; // 6 buttons of W/3+20 run well past the right edge
    const host = document.createElement('div');
    host.id = 'b16-fixtures';
    host.style.cssText = 'position:fixed;inset:0;z-index:999;pointer-events:none';
    const strip = (name, css, n = 6) => {
      const s = document.createElement('div');
      s.style.cssText = `position:absolute;top:${40 + 60 * host.children.length}px;display:flex;flex-wrap:nowrap;gap:4px;${css}`;
      for (let i = 0; i < n; i++) {
        const b = document.createElement('button');
        b.textContent = `${name}-${i}`;
        b.style.cssText = `flex:0 0 ${wide}px;height:44px`;
        s.append(b);
      }
      host.append(s);
      return s;
    };
    if (which === 'ok') strip('ok', `left:8px;width:${W - 16}px;overflow-x:auto`);
    if (which === 'okscrolled') strip('okscrolled', `left:8px;width:${W - 16}px;overflow-x:scroll`).scrollLeft = 99999;
    if (which === 'bare') {
      const b = document.createElement('button');
      b.textContent = 'bare-0';
      b.style.cssText = `position:absolute;top:40px;left:${W + 50}px;width:80px;height:44px`;
      host.append(b);
    }
    if (which === 'stripoff') strip('stripoff', `left:${Math.round(W / 2)}px;width:${W}px;overflow-x:auto`);
    if (which === 'stripleft') strip('stripleft', `left:-60px;width:${W - 16}px;overflow-x:auto`);
    if (which === 'noscroll') strip('noscroll', `left:8px;width:${W - 16}px;overflow-x:visible`);
    if (which === 'hidden') strip('hidden', `left:8px;width:${W - 16}px;overflow-x:hidden`);
    if (which === 'nooverflow') strip('nooverflow', `left:${W - 40}px;width:${wide * 2 + 8}px;overflow-x:auto`, 2);
    if (which === 'fixedin') {
      const s = strip('fixedin', `left:8px;width:${W - 16}px;overflow-x:auto`);
      const b = document.createElement('button');
      b.textContent = 'fixedin-x';
      b.style.cssText = `position:fixed;top:200px;left:${W + 50}px;width:80px;height:44px`;
      s.append(b);
    }
    if (which === 'clipped') {
      // A clipped wrapper's content adds nothing to the strip's scroll area, so this control sits outside it.
      const s = strip('clipped', `left:8px;width:${W - 16}px;overflow-x:auto`);
      const c = document.createElement('div');
      c.style.cssText = 'flex:none;width:10px;height:44px;position:relative;overflow:clip';
      const b = document.createElement('button');
      b.textContent = 'clipped-x';
      b.style.cssText = `position:absolute;top:0;left:${W * 5}px;width:80px;height:44px`;
      c.append(b);
      s.append(c);
    }
    document.body.append(host);
    const s = host.querySelector('div');
    return s ? { sw: s.scrollWidth, cw: s.clientWidth } : null;
  }, which);
}

export const tests = [
  {
    name: 'Ruling 7 part 1: checkLayout accepts only controls inside an on-screen sideways-scrolling strip',
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const sizes = t.viewport === 'mobile' ? [[390, 844], [320, 568]] : [[1280, 800]];
      for (const [w, h] of sizes) {
        if (t.viewport === 'mobile') await t.page.setViewportSize({ width: w, height: h });
        await t.waitFrames(2);
        const before = await layoutIssues(t);
        t.equal(before, [], `${w}x${h} the game screen has no layout issues before the fixtures`);
        const cases = {
          // Accepted: the strip scrolls sideways, is fully on screen, and holds the control in its scroll area.
          ok: 0, okscrolled: 0,
          // Rejected: no strip at all; a strip that is itself partly off screen (right or left); a strip that
          // does not scroll (overflow visible or hidden); a strip with no horizontal overflow that sits past
          // the edge; and, inside a good strip, a fixed control and a control beyond the strip's scroll area.
          bare: 1, stripoff: 'some', stripleft: 'some', noscroll: 'some', hidden: 'some', nooverflow: 'some', fixedin: 1, clipped: 1,
        };
        for (const [which, want] of Object.entries(cases)) {
          const dims = await addFixtures(t.page, which);
          if (which === 'nooverflow') t.expect(dims && dims.sw <= dims.cw, `${w}x${h} nooverflow fixture really has no horizontal overflow (${JSON.stringify(dims)})`);
          if (which === 'ok' || which === 'okscrolled') t.expect(dims && dims.sw > dims.cw, `${w}x${h} ${which} fixture really overflows sideways (${JSON.stringify(dims)})`);
          const past = await t.page.evaluate(() => [...document.querySelectorAll('#b16-fixtures button')].filter((b) => { const r = b.getBoundingClientRect(); return r.right < 0 || r.left > innerWidth + 1 || r.right > innerWidth + 1; }).length);
          t.expect(past > 0, `${w}x${h} ${which}: at least one fixture control sits past the viewport edge (${past})`);
          const mine = (await layoutIssues(t)).filter((m) => m.includes(`"${which}-`));
          if (want === 'some') t.expect(mine.length > 0 && mine.length === past, `${w}x${h} ${which}: every off-screen control fails (${mine.length} of ${past})`);
          else t.equal(mine.length, want, `${w}x${h} ${which}: off-screen controls reported (${mine.join(' | ')})`);
          await t.page.evaluate(() => document.getElementById('b16-fixtures').remove());
        }
      }
      if (t.viewport === 'mobile') await t.page.setViewportSize({ width: 390, height: 844 });
    },
  },
];
