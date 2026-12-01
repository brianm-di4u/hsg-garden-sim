// Wave 4 batch W4-B20 regression tests (WF-2 discovery_sightlines).
// W2-S5-04: the Fairy Village wears its last decor. scene.js FAIRY keys the season of S.fairy ('sp1', 'fa2', ...) to
// display pieces the game already draws, placed small round the tiny houses: spring the lit light pole (ribbon strands)
// and a light blossom, summer the cedar kiosk with its lantern row, fall the pumpkins and the mums planter, winter the
// arch of lights. No new art is drawn: each piece is GA.pieceSprite(). The decor stays until it is changed, so last
// season's decor shows until the keeper brings this season's. At night the lit decor (spring, summer, winter) gets one
// glow in the night pass, like the Holiday Lights pieces. The Explorer stamps half (S.zv, 'Explorer stamps n/14' on the
// Journal Map) was built by W4-B11 and is covered by tests/w4-b11.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { garden, yd, standBy } from './helpers.mjs';
import { pageSize } from './page-guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const loadSim = () => import(pathToFileURL(path.join(ROOT, 'src', 'js', 'sim', 'sim.js')).href);

const SEAS = ['sp', 'su', 'fa', 'wi'];
const fairyAt = (t) => t.page.evaluate(() => { const f = window.__gwApp.gm.world.fixed.find((o) => o.t === 'fairy'); return { x: f.x, y: f.y }; });
// The keeper stands well below the village, the decorating effects (particles, item pops) are cleared and the camera
// snaps, so nothing but the decor can change the crop.
async function frame(t, fairy, dy = 4) {
  await t.page.evaluate(([f, dy]) => { window.__game.act('teleport', f.x, f.y + dy, 'up'); window.__gwScene.R.particles.length = 0; window.__gwScene.R.pops.length = 0; window.__gwScene.snapCamera(window.__gwApp.gm); }, [fairy, dy]);
  await t.waitForStable();
}
const setFairy = (t, v) => t.page.evaluate((v) => { window.__gwApp.gm.S.fairy = v; }, v);
// Grabs the #view pixels round the village (tiles x-0.6..x+1.6, y-1.2..y+1.1) into window.__b20[name].
async function grab(t, name) {
  await t.game('step', 0);
  return t.page.evaluate((name) => {
    const f = window.__gwApp.gm.world.fixed.find((o) => o.t === 'fairy'), s = window.__gwScene, c = document.getElementById('view');
    const k = c.width / c.getBoundingClientRect().width, a = s.tileToScreen(f.x - 0.6, f.y - 1.2), b = s.tileToScreen(f.x + 1.6, f.y + 1.1);
    const x = Math.round(a.x * k), y = Math.round(a.y * k), w = Math.round((b.x - a.x) * k), h = Math.round((b.y - a.y) * k);
    (window.__b20 ||= {})[name] = { d: c.getContext('2d').getImageData(x, y, w, h).data, w, h };
    return { w, h };
  }, name);
}
// Pixels that moved by more than 48 (sum over R, G, B) between two grabs, split left / right of the village centre,
// and the summed brightness change.
const diff = (t, a, b) => t.page.evaluate(([a, b]) => {
  const A = window.__b20[a], B = window.__b20[b]; let n = 0, left = 0, right = 0, lum = 0;
  for (let i = 0; i < A.d.length; i += 4) {
    const m = Math.abs(A.d[i] - B.d[i]) + Math.abs(A.d[i + 1] - B.d[i + 1]) + Math.abs(A.d[i + 2] - B.d[i + 2]);
    lum += (B.d[i] + B.d[i + 1] + B.d[i + 2]) - (A.d[i] + A.d[i + 1] + A.d[i + 2]);
    if (m > 48) { n++; if ((i / 4) % A.w < A.w / 2) left++; else right++; }
  }
  return { n, left, right, lum: Math.round(lum / 3) };
}, [a, b]);

export const tests = [
  {
    name: 'W2-S5-04: each season\'s decor visibly changes the Fairy Village, each looks different, and last season\'s decor stays until it is changed',
    reducedMotion: true,
    async run(t) {
      // One summer noon, so the ground under the village is the same in every grab and only the decor differs.
      await garden(t, { seed: 7, day: yd('su', 10), time: 720, weather: 'clear' });
      const fairy = await fairyAt(t);
      await frame(t, fairy);
      await setFairy(t, null);
      const box = await grab(t, 'plain');
      await grab(t, 'plain2');
      const still = await diff(t, 'plain', 'plain2');
      t.equal(still.n, 0, `two plain grabs match (${box.w}x${box.h} px crop): nothing else moves in the crop`);
      const px = box.w * box.h, need = Math.max(60, Math.round(px * 0.01));
      const got = {};
      for (const sea of SEAS) {
        await setFairy(t, sea + '1');
        await grab(t, sea);
        got[sea] = await diff(t, 'plain', sea);
        t.expect(got[sea].n >= need, `${sea} decor changes at least ${need} of ${px} pixels round the village (${got[sea].n})`);
      }
      // Where each season's pieces stand: summer's kiosk only right of the houses, the others on both sides.
      t.expect(got.su.right >= need && got.su.left < got.su.right / 10, `summer: the kiosk stands right of the houses (left ${got.su.left}, right ${got.su.right})`);
      for (const sea of ['sp', 'fa', 'wi']) t.expect(got[sea].left >= need / 3 && got[sea].right >= need / 3, `${sea}: decor on both sides (left ${got[sea].left}, right ${got[sea].right})`);
      for (let i = 0; i < SEAS.length; i++) for (let j = i + 1; j < SEAS.length; j++) {
        const d = await diff(t, SEAS[i], SEAS[j]);
        t.expect(d.n >= need, `${SEAS[i]} and ${SEAS[j]} decor look different (${d.n} pixels)`);
      }
      // A later year's decor is the same season's decor.
      await setFairy(t, 'fa3'); await grab(t, 'fa3');
      t.equal((await diff(t, 'fa', 'fa3')).n, 0, 'fall decor of year 3 looks like fall decor of year 1');
      // Unknown or empty values show the plain village.
      for (const v of ['', 'xx1']) { await setFairy(t, v); await grab(t, 'odd'); t.equal((await diff(t, 'plain', 'odd')).n, 0, `S.fairy ${JSON.stringify(v)} shows the plain village`); }

      // The real verb: in summer with spring's decor still up, the keeper brings decor; the village changes from spring's to summer's.
      await setFairy(t, 'sp1'); await grab(t, 'stale');
      t.equal((await diff(t, 'sp', 'stale')).n, 0, 'in summer the village still wears the spring decor until it is changed');
      await t.game('act', 'fill', [['decor', 1]]);
      await standBy(t, fairy.x, fairy.y);
      await t.game('act', 'interact');
      t.equal(await t.page.evaluate(() => window.__gwApp.gm.S.fairy), 'su1', 'decorating sets S.fairy to su1');
      await frame(t, fairy);
      await grab(t, 'after');
      t.equal((await diff(t, 'su', 'after')).n, 0, 'after decorating, the village wears the summer decor');
      t.expect((await diff(t, 'stale', 'after')).n >= need, 'and no longer the spring decor');
      // Each season's decor in its own season, for the owner's look: the keeper two tiles below, so on a phone the
      // village sits under the HUD and the toasts rather than behind them.
      await t.page.evaluate(() => { for (const el of document.querySelectorAll('.toast')) el.remove(); });
      for (const sea of SEAS) {
        await garden(t, { seed: 7, day: yd(sea, 10), time: 720, weather: 'clear' });
        await setFairy(t, sea + '1');
        await frame(t, fairy, 2);
        await t.game('step', 0);
        await t.shot(`w4-b20-fairy-${sea}`);
      }
      await pageSize(t, 'in play');
    },
  },
  {
    name: 'W2-S5-04: at night the lit decor (winter lights, summer lanterns) glows through the dark; fall\'s unlit pumpkins add no glow',
    viewports: ['desktop'],
    reducedMotion: true,
    async run(t) {
      const night = async (sea, v, time) => {
        await garden(t, { seed: 7, day: yd(sea, 6), time, weather: 'clear' });
        const fairy = await fairyAt(t);
        await setFairy(t, v);
        await frame(t, fairy);
        await grab(t, `${sea}-${v}`);
        return t.page.evaluate(() => ({ glows: window.__gwScene.R.lastNight?.glows ?? -1, dark: window.__gwScene.R.lastNight?.darkness ?? 0 }));
      };
      for (const [sea, v, time, lit] of [['wi', 'wi1', 1200, true], ['su', 'su1', 1320, true], ['wi', 'fa1', 1200, false]]) {
        const a = await night(sea, null, time), b = await night(sea, v, time);
        t.expect(a.dark > 0.3, `${sea} ${time}: it is dark (${a.dark})`);
        const d = await diff(t, `${sea}-null`, `${sea}-${v}`);
        if (lit) {
          t.equal(b.glows - a.glows, 1, `${v} at night: one more glow in the night pass (${a.glows} -> ${b.glows})`);
          t.expect(d.lum > 0 && d.n >= 60, `${v} at night: the village is brighter (${JSON.stringify(d)})`);
          await t.shot(`w4-b20-fairy-night-${v}`);
        } else t.equal(b.glows - a.glows, 0, `${v} (unlit pumpkins) at night: no glow added (${a.glows} -> ${b.glows})`);
      }
    },
  },
  {
    name: 'W2-S5-04 (Decision 193): each season\'s Fairy Village decorate message names the pieces shown',
    node: true,
    async run(t) {
      const sim = await loadSim();
      const want = {
        sp: [/light pole/i, /blossom/i],
        su: [/cedar kiosk/i, /lanterns/i],
        fa: [/pumpkins/i, /mums/i],
        wi: [/arch of lights/i],
      };
      for (const sea of SEAS) {
        const gm = sim.newGame({ seed: 7, day: yd(sea, 10) });
        const fairy = gm.world.fixed.find((o) => o.t === 'fairy');
        t.expect(!!fairy, `${sea}: Fairy Village fixture exists`);
        gm.S.fairy = null;
        sim.addItem(gm.S, 'decor', 1);
        gm.events.length = 0;
        sim.interactAt(gm, fairy.x, fairy.y);
        const msg = (gm.events.find((e) => e.type === 'toast' && e.kind === 'good') || {}).text || '';
        t.equal(gm.S.fairy, `${sea}1`, `${sea}: decorating sets S.fairy to ${sea}1`);
        for (const re of want[sea]) t.expect(re.test(msg), `${sea}: message matches ${re} ("${msg}")`);
        t.expect(!/tulips|scarecrow|moss wreaths/i.test(msg), `${sea}: message drops mismatched pieces ("${msg}")`);
      }
    },
  },
];
