import * as D from './data.js';
import { ZONES, G, W } from './world.js';
import { stream, rnd, pick } from './rng.js';
import { key, unkey, toast, sound, emit, ground } from './core.js';
import { doy, season, yearNo, hours } from './calendar.js';
import { zoneStats, needsPrune, bedLook, tulipProgress } from './garden.js';
import { phase, counts } from './displays.js';
const visitorZones = ZONES.filter((z) => z.visitor && !['woods', 'hixson', 'parking'].includes(z.id));
const nearRingZones = ZONES.filter((z) => ['welcome', 'cafe', 'pavilion', 'pinewind', 'chapel'].includes(z.id));
const midRingZones = ZONES.filter((z) => ['welcome', 'cafe', 'pavilion', 'lawn', 'pinewind', 'chapel'].includes(z.id));
export function onboardingRung(S) {
  if (S.day <= 0) return 1;
  if (S.day === 1) return 2;
  if (S.day <= 5) return 3;
  if (S.day < D.yd('sp', 15)) return 4;
  return 5;
}
const zoneName = (id) => (ZONES.find((z) => z.id === id) || {}).name || '';
function order(type, zone, n, extra = {}) {
  const T = D.ORDER_TYPES[type];
  return { id: type + (zone ? ':' + zone : ''), type, zone, n: Math.max(1, n), prog: 0, done: false, pay: T.pay + Math.min(10, Math.floor(n / 3)), title: extra.title || T.verb + (zone ? ' · ' + zoneName(zone) : ''), unit: T.unit, ...extra };
}
function starterOrders(gm, z, r) {
  const S = gm.S, h = hours(S), out = [], pushUnique = (o) => { if (o && !out.some((x) => x.id === o.id)) out.push(o); };
  if (S.day === 0) {
    if (gm.bonsai.length > 0) pushUnique(order('bonsai', 'welcome', gm.bonsai.length, { title: 'Water the bonsai (Weyerhaeuser Bonsai Garden)' }));
    const ws = z[gm.zoneIdx.welcome];
    if (ws.staleMulch >= 1) pushUnique(order('mulch', 'welcome', Math.min(4, ws.staleMulch)));
    if (ws.weeds >= 1) pushUnique(order('weed', 'welcome', Math.min(4, ws.weeds)));
    if (ws.shaggy >= 1) pushUnique(order('prune', 'welcome', Math.min(3, ws.shaggy)));
    if (ws.leaves >= 2) pushUnique(order('rake', 'welcome', Math.min(6, Math.ceil(ws.leaves))));
    if (ws.litter >= 1) pushUnique(order('litter', 'welcome', Math.min(5, ws.litter)));
    for (const zid of ['cafe', 'pavilion', 'pinewind', 'chapel']) {
      if (out.length >= 3) break;
      const s = z[gm.zoneIdx[zid]];
      if (s.weeds >= 1 && !out.some((x) => x.type === 'weed')) pushUnique(order('weed', zid, Math.min(4, s.weeds)));
      else if (s.staleMulch >= 1 && !out.some((x) => x.type === 'mulch')) pushUnique(order('mulch', zid, Math.min(4, s.staleMulch)));
      else if (s.grass >= 3 && !out.some((x) => x.type === 'mow')) pushUnique(order('mow', zid, Math.min(8, s.grass)));
      else if (s.shaggy >= 1 && !out.some((x) => x.type === 'prune')) pushUnique(order('prune', zid, Math.min(3, s.shaggy)));
      else if (s.leaves >= 2 && !out.some((x) => x.type === 'rake')) pushUnique(order('rake', zid, Math.min(6, Math.ceil(s.leaves))));
    }
    return out.slice(0, 3);
  }
  if (S.wedding && !S.wedding.setup) pushUnique(order('wedding', null, 1, { title: `Set up the wedding at ${S.wedding.name} by ${S.wedding.at === 840 ? '2:00 PM' : '4:00 PM'}`, venue: S.wedding.venue }));
  if (S.freezeTonight) { const tb = gm.world.beds.filter((bed) => bed.tiles.some(([x, y]) => S.beds[key(x, y)]?.p === 'tulip')).length; if (tb > 0) pushUnique(order('cover', null, tb, { title: 'Hard freeze tonight: cover tulip beds with frost cloth' })); }
  const limbs = Object.values(S.objs).filter((o) => o.t === 'limb').length;
  if (limbs) pushUnique(order('debris', null, Math.min(10, limbs), { title: 'Clear storm debris from the grounds' }));
  const perNear = (fn) => nearRingZones.map((Z) => ({ id: Z.id, v: fn(z[gm.zoneIdx[Z.id]], Z) })).filter((e) => e.v > 0).sort((a, b) => b.v - a.v), top = (l) => l[0] || null, pool = [];
  const lit = top(perNear((s) => s.litter)); if (lit && h.mode !== 'closed') pool.push(order('litter', lit.id, Math.min(8, lit.v)));
  const wd = top(perNear((s) => s.weeds)); if (wd && wd.v >= 1) pool.push(order('weed', wd.id, Math.min(8, wd.v)));
  const mu = top(perNear((s) => s.staleMulch)); if (mu && mu.v >= 2) pool.push(order('mulch', mu.id, Math.min(6, mu.v)));
  const lv = top(perNear((s) => s.leaves)); if (lv && lv.v >= 2) pool.push(order('rake', lv.id, Math.min(10, Math.ceil(lv.v))));
  const gr = top(perNear((s) => s.grass)); if (gr && gr.v >= 3) pool.push(order('mow', gr.id, Math.min(10, gr.v)));
  const pr = top(perNear((s) => s.shaggy)); if (pr) pool.push(order('prune', pr.id, Math.min(4, pr.v)));
  if (gm.bonsai.length > 0) pool.push(order('bonsai', 'welcome', gm.bonsai.length, { title: 'Water the bonsai (Weyerhaeuser Bonsai Garden)' }));
  const pondLeaves = gm.pondTiles.filter((k) => S.leaves[k]).length; if (pondLeaves >= 2) pool.push(order('koi', 'pinewind', pondLeaves));
  const trackLeaves = gm.railTiles.filter((k) => S.leaves[k]).length; if (trackLeaves >= 2 && h.mode !== 'closed') pool.push(order('track', 'cafe', trackLeaves));
  while (out.length < 4 && pool.length) pushUnique(pool.splice(pool.length > 2 && rnd(r) < 0.3 ? Math.floor(rnd(r) * pool.length) : 0, 1)[0]);
  return out.slice(0, 4);
}
export function generate(gm) {
  const S = gm.S, d = doy(S), sea = season(S), yr = yearNo(S), h = hours(S), r = stream(S.seed, 'orders', S.day), z = zoneStats(gm);
  const rung = onboardingRung(S);
  if (rung <= 2) return starterOrders(gm, z, r);
  const activeZones = rung === 3 ? midRingZones : visitorZones;
  const urgent = [], upkeep = [], per = (fn) => activeZones.map((Z) => ({ id: Z.id, v: fn(z[gm.zoneIdx[Z.id]], Z) })).filter((e) => e.v > 0).sort((a, b) => b.v - a.v);
  if (S.wedding && !S.wedding.setup) urgent.push(order('wedding', null, 1, { title: `Set up the wedding at ${S.wedding.name} by ${S.wedding.at === 840 ? '2:00 PM' : '4:00 PM'}`, venue: S.wedding.venue }));
  if (S.freezeTonight) { const tb = gm.world.beds.filter((bed) => bed.tiles.some(([x, y]) => S.beds[key(x, y)]?.p === 'tulip')).length; if (tb > 0) urgent.push(order('cover', null, tb, { title: 'Hard freeze tonight: cover tulip beds with frost cloth' })); }
  if (D.inEvent('trashBash', d)) {
    const litN = Object.keys(S.litter).length;
    if (litN > 0) urgent.push(order('litter', null, Math.min(10, Math.max(4, litN)), { id: 'trashBash:litter', title: 'Trash Bash: shoreline & Hixson litter sweep', pay: 14 }));
    const privN = Object.values(S.objs).filter((o) => o.t === 'plant' && o.k === 'privet').length;
    if (privN > 0) urgent.push(order('invasive', null, Math.min(4, privN), { id: 'trashBash:privet', title: 'Trash Bash: clear invasive privet along the preserve', pay: 14 }));
  }
  for (const show of ['fall', 'hl']) {
    const ph = phase(show, d), c = counts(gm, show);
    if ((ph === 'install' || (show === 'hl' && d === D.yd('fa', 26))) && c.up < c.total) urgent.push(order('install', null, Math.min(show === 'hl' ? 3 : 4, c.total - c.up), { title: show === 'hl' && d === D.yd('fa', 26) ? 'Holiday Lights: finish installing pieces before 5:00 PM opening' : `${show === 'hl' ? 'Holiday Lights' : 'Fall in the Woodlands'}: install pieces (take them from Lights Storage)` }));
    if (c.set > 0) urgent.push(order('test', null, Math.min(5, c.set)));
    if (ph === 'live' && c.dark > 0) urgent.push(order('repair', null, c.dark));
    if (ph === 'strike' && c.up > 0) urgent.push(order('strike', null, Math.min(4, c.up), { title: `${show === 'hl' ? 'Holiday Lights' : 'Fall display'}: take pieces down` }));
  }
  if (D.inEvent('tulipPlanting', d)) { const t = tulipProgress(gm); if (t.planted < t.total) urgent.push(order('plantBulbs', null, Math.min(14, t.total - t.planted), { title: 'Plant tulip bulbs to this year\'s design (bulbs at the greenhouse)' })); }
  const spent = Object.values(S.beds).filter((b) => bedLook(S, b, d)?.stage === 'spent').length; if (spent) urgent.push(order('pullBulbs', null, Math.min(12, spent)));
  const emptyBeds = gm.tulipTiles.filter((k) => !S.beds[k]).length;
  if (D.inWindow([D.yd('sp', 18), D.yd('su', 10)], d) && emptyBeds) upkeep.push(order('plantAnnuals', null, Math.min(12, emptyBeds), { title: 'Plant summer annuals in the display beds (flats at the greenhouse)' }));
  const tired = Object.values(S.beds).filter((b) => bedLook(S, b, d)?.stage === 'tired').length; if (tired) upkeep.push(order('pullAnnuals', null, Math.min(12, tired)));
  for (const [id, b] of Object.entries(S.peafowlInBeds || {})) if (b) urgent.push(order('peafowl', null, 1, { title: `Shoo ${id === 'george' ? 'George' : 'a peahen'} out of the tulip beds`, bird: id }));
  const top = (l) => l[0] || null;
  const lit = top(per((s) => s.litter)); if (lit && h.mode !== 'closed') upkeep.push(order('litter', lit.id, Math.min(10, lit.v)));
  const lv = top(per((s) => s.leaves)); if (lv && lv.v >= 4) upkeep.push(order('rake', lv.id, Math.min(14, Math.ceil(lv.v / 1.5))));
  const wd = top(per((s) => s.weeds)); if (wd && wd.v >= 3) upkeep.push(order('weed', wd.id, Math.min(10, Math.ceil(wd.v / 1.6))));
  const gr = top(per((s) => s.grass)); if (gr && gr.v >= 6) upkeep.push(order('mow', gr.id, Math.min(16, gr.v)));
  const mu = top(per((s) => s.staleMulch)); if (mu && mu.v >= 4 && sea !== 'wi') upkeep.push(order('mulch', mu.id, Math.min(8, mu.v)));
  const pr = top(per((s) => s.shaggy)); if (pr) upkeep.push(order('prune', pr.id, Math.min(5, pr.v)));
  const limbs = Object.values(S.objs).filter((o) => o.t === 'limb').length; if (limbs) urgent.push(order('debris', null, Math.min(10, limbs), { title: 'Clear storm debris from the grounds' }));
  const privet = Object.values(S.objs).filter((o) => o.t === 'plant' && o.k === 'privet').length;
  if (rung >= 4 && privet >= 3 && (sea === 'wi' || rnd(r) < 0.3)) upkeep.push(order('invasive', null, Math.min(3, privet), { title: 'Cut out invasive privet in the woods' }));
  if ((sea === 'su' || (sea === 'sp' && (d % 28) > 20)) && S.weather !== 'rain' && S.weather !== 'storm') {
    const thirsty = per((s) => (s.dry > 0 && s.waterable > 0 ? s.dry : 0));
    if (thirsty.length) { const ask = Math.min(6, thirsty[0].v + 2, z[gm.zoneIdx[thirsty[0].id]].waterable); if (ask > 0) upkeep.push(order('water', thirsty[0].id, ask)); }
  }
  if (h.mode !== 'closed' || sea !== 'wi') upkeep.push(order('bonsai', 'welcome', gm.bonsai.length, { title: 'Water the bonsai (Weyerhaeuser Bonsai Garden)' }));
  const pondLeaves = gm.pondTiles.filter((k) => S.leaves[k]).length; if (pondLeaves >= 2) upkeep.push(order('koi', 'pinewind', pondLeaves));
  const trackLeaves = gm.railTiles.filter((k) => S.leaves[k]).length; if (trackLeaves >= 2 && h.mode !== 'closed') upkeep.push(order('track', 'cafe', trackLeaves));
  if (rung >= 4 && S.day - (S.feedersDay ?? -99) >= 5) upkeep.push(order('feeders', 'hixson', gm.feeders.length));
  if (rung >= 4 && S.fairy !== sea + yr) upkeep.push(order('fairy', 'children', 1));
  if (rung === 3 && urgent.length + upkeep.length < 5) {
    for (const [type, fn, minV, cap] of [['mulch', (s) => s.staleMulch, 2, 8], ['weed', (s) => s.weeds, 1, 8], ['prune', (s) => s.shaggy, 1, 5], ['mow', (s) => s.grass, 3, 12]]) {
      if (urgent.length + upkeep.length >= 5) break;
      const list = per(fn);
      if (list[1] && list[1].v >= minV && !upkeep.some((x) => x.id === type + ':' + list[1].id)) upkeep.push(order(type, list[1].id, Math.min(cap, list[1].v)));
    }
  }
  const out = [...urgent], pool = upkeep.slice(), maxOrders = rung === 3 ? 5 : 6;
  while (out.length < maxOrders && pool.length) { const o = pool.splice(pool.length > 2 && rnd(r) < 0.35 ? Math.floor(rnd(r) * pool.length) : 0, 1)[0]; if (!out.some((x) => x.id === o.id)) out.push(o); }
  return out;
}
export function record(gm, type, zone, n = 1) {
  const S = gm.S; S.daystats[type] = (S.daystats[type] || 0) + n;
  for (const o of S.orders) {
    if (o.done || o.type !== type) continue;
    if (o.zone && zone && o.zone !== zone && !['bonsai', 'koi', 'track', 'feeders', 'fairy'].includes(type)) continue;
    o.prog = Math.min(o.n, o.prog + n); if (o.prog >= o.n) complete(gm, o); break;
  }
}
function complete(gm, o) {
  const S = gm.S; o.done = true; S.money += o.pay; S.earned += o.pay; S.rateBonus += 2;
  toast(gm, `Order done: ${o.title} (+$${o.pay})`, 'quest'); sound(gm, 'quest');
  if (S.orders.every((x) => x.done)) { toast(gm, 'Every order on the board is done. Nice work.', 'quest'); S.rateBonus += 4; }
}
export const progressText = (o) => `(${o.prog}/${o.n})`;
export function goals(gm, yr = yearNo(gm.S)) {
  const S = gm.S, ys = S.ys, need = D.yearDef(yr).rating, avg = ys.ratingDays ? ys.ratingSum / ys.ratingDays : 0;
  const wedOnTime = Math.max(0, ys.weddings - ys.weddingsMissed), wedPct = ys.weddings > 0 ? wedOnTime / ys.weddings : 0;
  return [
    { id: 'tulips', title: 'Plant the tulip beds to the design by the end of January (80%)', done: ys.tulipPct >= 80, text: ys.tulipPct != null ? `${ys.tulipPct}% planted to design` : 'Due at the end of January' },
    { id: 'lights', title: 'Holiday Lights fully installed and lit by opening night', done: !!ys.lightsReady, text: ys.lightsChecked ? (ys.lightsReady ? 'Ready on opening night' : `${ys.lightsPct}% ready on opening night`) : 'Opening night is late November' },
    { id: 'weddings', title: 'Set up at least 90% of weddings on time (max 1 miss)', done: ys.weddings > 0 && ys.weddingsMissed <= 1 && wedPct >= 0.9, text: ys.weddings ? `${wedOnTime}/${ys.weddings} on time (${Math.round(wedPct * 100)}%)` : 'No weddings yet' },
    { id: 'rating', title: `Average Garden Rating of ${need} or better`, done: avg >= need && ys.ratingDays >= 20, text: ys.ratingDays ? `${avg.toFixed(2)} over ${ys.ratingDays} days` : 'No visitors yet' },
  ];
}
