// Wave 4 Batch W4-B23 regression tests (WF-5 layout_ergonomics, W5-S3-06):
// - Portrait (390x844) top #hud <= 134px (<= 16%), landscape (844x390) top #hud <= 48px (<= 13%);
// - #pad sized 116px (portrait) / 100px (small 320x568 & landscape 844x390);
// - #btn-a / #btn-b sized 66/56px (portrait) / 60/52px (small & landscape) with >= 12px separation everywhere;
// - main.js:render() dynamically updates BOTH #btn-a and #btn-b <small> sub-labels to exact live contextual verbs
//   (e.g., A: Weed, A: Plant, A: Pick, A: Eat, B: Board, B: Bench, B: Lights, B: Café, B: Shop, B: Read, B: Talk, B: Eat)
//   without leaking plant/object nouns onto A;
// - Page size (in-play + worst modal-open) under PAGE_GUARD (706,560 chars) and shipped payload <= 3.8 MiB.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { garden, contrastReport, yd } from './helpers.mjs';
import { PAGE_GUARD, GUARD_TEXT, pageChars, pageSize } from './page-guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAYLOAD_CAP = 3984588;

function dirBytes(p) {
  if (!fs.existsSync(p)) return 0;
  let total = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const fp = path.join(p, e.name);
    total += e.isDirectory() ? dirBytes(fp) : fs.statSync(fp).size;
  }
  return total;
}

const readVerbs = (t) => t.page.evaluate(() => ({
  a: document.querySelector('#btn-a small').textContent,
  b: document.querySelector('#btn-b small').textContent,
  prompt: document.getElementById('prompt').hidden ? '' : document.getElementById('prompt').textContent,
  fitA: (() => { const e = document.getElementById('btn-a'); return e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1; })(),
  fitB: (() => { const e = document.getElementById('btn-b'); return e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1; })(),
}));

const measureTouch = (t) => t.page.evaluate(() => {
  const rect = (s) => {
    const e = document.querySelector(s);
    const r = e.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: Math.round(r.width), h: Math.round(r.height) };
  };
  return {
    vw: innerWidth,
    vh: innerHeight,
    scrollW: document.documentElement.scrollWidth,
    hud: rect('#hud'),
    pad: rect('#pad'),
    a: rect('#btn-a'),
    b: rect('#btn-b'),
    abtns: rect('#touch .abtns'),
    hb: rect('#hotbar'),
    label: rect('#hotbar-label'),
  };
});

export const tests = [
  {
    name: 'W5-S3-06: mobile HUD budgets (<=134px portrait / <=48px landscape) and touch pad/A/B sizes & >=12px separation at 390x844, 320x568 and 844x390',
    viewports: ['mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'board', time: 620 });
      await t.waitForStable();

      const cases = [
        { w: 390, h: 844, tag: 'portrait', hudMax: 134, hudPct: 16, pad: 116, a: 66, b: 56 },
        { w: 320, h: 568, tag: 'small', hudMax: 134, hudPct: 24, pad: 100, a: 60, b: 52 },
        { w: 844, h: 390, tag: 'landscape', hudMax: 48, hudPct: 13, pad: 100, a: 60, b: 52 },
      ];

      for (const c of cases) {
        await t.page.setViewportSize({ width: c.w, height: c.h });
        await t.waitFrames(3);
        const m = await measureTouch(t);
        const gap = Math.round((m.a.left - m.b.right) * 10) / 10;
        const hudPct = +(m.hud.h / m.vh * 100).toFixed(1);
        t.log(`${c.tag} ${c.w}x${c.h}: hud=${m.hud.h}px (${hudPct}%), pad=${m.pad.w}x${m.pad.h}, A=${m.a.w}x${m.a.h}, B=${m.b.w}x${m.b.h}, A/B gap=${gap}px`);

        t.expect(m.hud.h <= c.hudMax, `${c.tag}: #hud height ${m.hud.h}px <= ${c.hudMax}px`);
        t.expect(hudPct <= c.hudPct, `${c.tag}: #hud height ${hudPct}% <= ${c.hudPct}%`);
        t.equal([m.pad.w, m.pad.h], [c.pad, c.pad], `${c.tag}: #pad is ${c.pad}x${c.pad}px`);
        t.equal([m.a.w, m.a.h], [c.a, c.a], `${c.tag}: #btn-a is ${c.a}x${c.a}px`);
        t.equal([m.b.w, m.b.h], [c.b, c.b], `${c.tag}: #btn-b is ${c.b}x${c.b}px`);
        t.expect(gap >= 12, `${c.tag}: A/B horizontal separation ${gap}px >= 12px`);
        t.expect(m.scrollW <= c.w, `${c.tag}: 0px horizontal overflow (${m.scrollW} <= ${c.w})`);
        if (c.tag === 'landscape') {
          t.expect(m.pad.right <= m.hb.left - 8 && m.hb.right <= m.abtns.left - 8, `${c.tag}: side-by-side bottom arc clears horizontally`);
        } else {
          t.expect(m.pad.right <= m.abtns.left - 8, `${c.tag}: #pad clears .abtns horizontally`);
          t.expect(m.pad.bottom <= m.label.top + 1 && m.abtns.bottom <= m.label.top + 1, `${c.tag}: touch controls sit clear above #hotbar-label`);
        }
        const v = await readVerbs(t);
        t.equal([v.a, v.b], ['Open', 'Board'], `${c.tag}: facing barn shows A: Open and B: Board`);
        t.equal([v.fitA, v.fitB], [true, true], `${c.tag}: A/B labels fit inside circles`);
        const cr = await contrastReport(t.page, { detail: '#touch *' });
        t.equal(cr.fails.length, 0, `${c.tag}: #touch buttons pass WCAG contrast`);
        await t.shot(`w4-b23-${c.tag}-board`);
      }

      await t.page.setViewportSize({ width: 390, height: 844 });
      await t.waitFrames(2);
    },
  },
  {
    name: 'W5-S3-06: #btn-a and #btn-b sub-labels dynamically track live contextual verbs and match real actions',
    viewports: ['mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'board', time: 620 });
      await t.waitForStable();

      // 1) Barn door -> A: Open, B: Board, and B really opens the work-order board.
      let v = await readVerbs(t);
      t.equal([v.a, v.b], ['Open', 'Board'], 'facing barn: A=Open, B=Board');
      await t.page.focus('#btn-b');
      await t.page.keyboard.press('Enter');
      await t.game('step', 1);
      t.equal((await t.state()).modal, 'board', 'B opens the work-order board');
      // While a modal is open, sub-labels reset cleanly to resting defaults.
      v = await readVerbs(t);
      t.equal([v.a, v.b], ['Use', 'Talk'], 'modal open resets A/B sub-labels to Use/Talk');
      await t.game('act', 'closeAll');

      // 2) Building doors: Greenhouse -> B: Bench, Storage -> B: Lights, Café -> B: Café, Welcome -> B: Shop, Chapel -> A/B: Read.
      const doorFor = async (id) => t.page.evaluate((id) => {
        const b = window.__gwApp.gm.world.buildings.find((x) => x.id === id);
        if (!b) return null;
        const dx = b.door ? b.door.x : b.x + Math.floor(b.w / 2);
        return { x: dx, y: b.y + b.h };
      }, id);
      for (const [id, wantA, wantB, wantModal] of [
        ['greenhouse', 'Open', 'Bench', 'supplies'],
        ['storage', 'Open', 'Lights', 'storage'],
        ['cafe', 'Open', 'Café', 'shop'],
        ['welcome', 'Open', 'Shop', 'shop'],
        ['chapel', 'Read', 'Read', 'sign'],
      ]) {
        const d = await doorFor(id);
        t.expect(!!d, `found door for ${id}`);
        await t.game('act', 'teleport', d.x, d.y, 'up');
        v = await readVerbs(t);
        t.equal([v.a, v.b], [wantA, wantB], `facing ${id}: A=${wantA}, B=${wantB}`);
        t.equal([v.fitA, v.fitB], [true, true], `facing ${id}: labels fit inside A/B circles`);
        await t.page.focus('#btn-b');
        await t.page.keyboard.press('Enter');
        await t.game('step', 1);
        t.equal((await t.state()).modal, wantModal, `B at ${id} opens ${wantModal}`);
        await t.game('act', 'closeAll');
      }

      // 3) Empty ground with tool -> A: Use, B: Talk; holding food -> A: Eat, B: Eat.
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      await t.game('act', 'selectItem', 'grabber');
      v = await readVerbs(t);
      t.equal([v.a, v.b], ['Use', 'Talk'], 'empty ground with grabber: A=Use, B=Talk');
      await t.game('act', 'fill', [['sandwich', 1]]);
      await t.game('act', 'selectItem', 'sandwich');
      v = await readVerbs(t);
      t.equal([v.a, v.b], ['Eat', 'Eat'], 'empty ground holding sandwich: A=Eat, B=Eat');

      // 4) Weeds -> A: Weed, B: Talk (when holding tool), and A actually pulls the weed.
      await t.game('act', 'selectItem', 'trowel');
      const tgt = (await t.state()).target;
      await t.game('setState', { weeds: { [`${tgt.x},${tgt.y}`]: 1 }, litter: {}, leaves: {} });
      v = await readVerbs(t);
      t.equal([v.a, v.b], ['Weed', 'Talk'], 'facing weeds: A=Weed, B=Talk');
      await t.shot('w4-b23-verb-weed');
      await t.page.focus('#btn-a');
      await t.page.keyboard.press('Enter');
      await t.game('step', 2);
      t.equal((await t.state()).counts.weeds, 0, 'A pulls the weed');

      // 5) Litter -> A: Pick (keeps W3-B14 contract green).
      await t.game('setState', { litter: { [`${tgt.x},${tgt.y}`]: 'litter' } });
      await t.game('act', 'selectItem', 'rake');
      v = await readVerbs(t);
      t.equal([v.a, v.b], ['Pick', 'Talk'], 'facing litter with wrong tool: A=Pick, B=Talk');
      await t.game('setState', { litter: {} });

      // 6) Winter tulip planting bed holding red bulbs -> A: Plant, B: Talk, and A plants the tulip.
      await garden(t, { seed: 7, day: yd('wi', 15), at: 'gate', time: 620 });
      const bedSpot = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        for (const k of gm.tulipTiles) {
          const [x, y] = k.split(',').map(Number);
          if (!gm.S.beds[k] && !window.__game.act('blocked', x, y + 1)) return { x, y };
        }
        return null;
      });
      t.expect(!!bedSpot, 'found an empty tulip bed tile with walkable south approach');
      await t.game('act', 'fill', [['bulb:red', 2]]);
      await t.game('act', 'selectItem', 'bulb:red');
      await t.game('act', 'teleport', bedSpot.x, bedSpot.y + 1, 'up');
      v = await readVerbs(t);
      t.equal([v.a, v.b], ['Plant', 'Talk'], 'facing empty tulip bed with bulbs: A=Plant, B=Talk');
      await t.shot('w4-b23-verb-plant');
      await t.page.focus('#btn-a');
      await t.page.keyboard.press('Enter');
      await t.game('step', 2);
      const planted = await t.page.evaluate(([x, y]) => !!window.__gwApp.gm.S.beds[`${x},${y}`], [bedSpot.x, bedSpot.y]);
      t.equal(planted, true, 'A plants the tulip bulb');

      // 7) NPC (Ruth) -> A: Talk, B: Talk; George in bed -> Shoo, on path -> Admire.
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const t2 = (await t.state()).target;
      await t.page.evaluate(([x, y]) => { const n = window.__gwApp.gm.S.npcs.ruth; n.x = x + 0.5; n.y = y + 1; n.hidden = false; }, [t2.x, t2.y]);
      await t.game('act', 'render');
      v = await readVerbs(t);
      t.equal([v.a, v.b], ['Talk', 'Talk'], 'facing Ruth: A=Talk, B=Talk');

      await t.page.evaluate(([x, y]) => {
        const S = window.__gwApp.gm.S;
        S.npcs.ruth.hidden = true;
        const g = S.peafowl.find((b) => b.id === 'george');
        g.x = x + 0.5; g.y = y + 0.9;
        S.peafowlInBeds.george = true;
      }, [t2.x, t2.y]);
      await t.game('act', 'render');
      v = await readVerbs(t);
      t.equal([v.a, v.b], ['Shoo', 'Shoo'], 'facing George in a bed: A=Shoo, B=Shoo');

      await t.page.evaluate(() => { window.__gwApp.gm.S.peafowlInBeds.george = false; });
      await t.game('act', 'render');
      v = await readVerbs(t);
      t.equal([v.a, v.b], ['Admire', 'Admire'], 'facing George on a path: A=Admire, B=Admire');

      // 8) Bench -> Rest, then Sit after resting; non-thirsty plant does NOT leak plant name onto A.
      const bench = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm;
        const f = gm.world.fixed.find((x) => x.t === 'bench' && !window.__game.act('blocked', x.x, x.y + 1));
        return f ? { x: f.x, y: f.y } : null;
      });
      t.expect(!!bench, 'found a bench with walkable south tile');
      await t.game('act', 'teleport', bench.x, bench.y + 1, 'up');
      v = await readVerbs(t);
      t.equal([v.a, v.b], ['Rest', 'Rest'], 'facing bench before rest: A=Rest, B=Rest');
      await t.page.evaluate(() => { const S = window.__gwApp.gm.S; S.flags = S.flags || {}; S.flags.benchRestDay = S.day; });
      await t.game('act', 'render');
      v = await readVerbs(t);
      t.equal([v.a, v.b], ['Sit', 'Sit'], 'facing bench after resting today: A=Sit, B=Sit');

      const roseSpot = await t.page.evaluate(() => {
        const gm = window.__gwApp.gm, S = gm.S;
        for (const [k, o] of Object.entries(S.objs)) {
          if (o.t !== 'plant' || o.k !== 'rose') continue;
          const [x, y] = k.split(',').map(Number);
          if (!window.__game.act('blocked', x, y + 1)) {
            S.watered[k] = 1;
            o.pruned = 999;
            return { x, y };
          }
        }
        return null;
      });
      if (roseSpot) {
        await t.game('act', 'selectItem', 'grabber');
        await t.game('act', 'teleport', roseSpot.x, roseSpot.y + 1, 'up');
        v = await readVerbs(t);
        t.equal([v.a, v.b], ['Use', 'Talk'], `non-thirsty Rose does not leak plant name onto A (prompt="${v.prompt}")`);
      }
    },
  },
  {
    name: `W4-B23 budget: in-play outerHTML < ${GUARD_TEXT} chars, modal-open sizes logged, shipped payload <= 3.8 MiB`,
    viewports: ['desktop', 'mobile'],
    async run(t) {
      await garden(t, { seed: 7, day: 0, at: 'gate', time: 620 });
      const inPlay = await pageSize(t, `in play (${t.viewport})`);
      t.expect(inPlay < PAGE_GUARD, `${t.viewport} in-play ${inPlay} < ${GUARD_TEXT}`);

      let worst = { label: 'in play', n: inPlay };
      for (const sc of ['settings', 'inventory', 'shop', 'help', 'board', 'journal']) {
        await t.game('scene', sc);
        if (sc === 'journal') {
          for (const tab of ['orders', 'year', 'calendar', 'garden', 'map', 'staff', 'notes']) {
            await t.page.click(`[data-act="jtab"][data-arg="${tab}"]`);
            const n = await pageChars(t);
            if (n > worst.n) worst = { label: `journal/${tab}`, n };
          }
        } else {
          const n = await pageChars(t);
          if (n > worst.n) worst = { label: sc, n };
        }
        await t.game('act', 'closeAll');
      }
      t.log(`${t.viewport} worst modal-open: ${worst.label} = ${worst.n} chars (${PAGE_GUARD - worst.n} vs ${GUARD_TEXT})`);

      if (t.viewport === 'desktop') {
        const idx = fs.statSync(path.join(ROOT, 'index.html')).size;
        const payload = idx + dirBytes(path.join(ROOT, 'assets')) + dirBytes(path.join(ROOT, 'vendor'));
        t.log(`shipped index.html: ${idx} bytes; combined payload (index.html + assets/ + vendor/): ${payload} bytes (${PAYLOAD_CAP - payload} left under ${PAYLOAD_CAP})`);
        t.expect(payload <= PAYLOAD_CAP, `payload ${payload} <= ${PAYLOAD_CAP}`);
      }
    },
  },
];
