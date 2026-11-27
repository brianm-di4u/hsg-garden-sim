import * as D from './data.js';
import { W, H, G, ZONES, ZONE_INDEX, isWalkway, isWater, tulipDesign } from './world.js';
import { stream, rnd, ri, chance, pick } from './rng.js';
import { key, unkey, ground, zoneAt, objAt, blocked, toast, sound, emit, spend, count, addItem, canFit, hasPerk } from './core.js';
import { doy, season, yearNo } from './calendar.js';
export function plantLook(o, d, year) {
const P = D.PLANTS[o.k];
if (!P) return { leaf: '#3a6a30' };
const bloomOn = (P.bloom && D.inWindow(P.bloom, d)) || (P.bloom2 && D.inWindow(P.bloom2, d));
const bare = P.bare ? D.inWindow(P.bare, d) : (P.size === 'low' && !P.ever && season({ day: d }) === 'wi' && o.k !== 'daffodil');
const fall = P.color ? D.inWindow(P.color, d) : (P.drops && season({ day: d }) === 'fa' && (d % 28) > 16);
const sick = (o.hp ?? 100) < 50;
const col = P.col ? P.col[(o.c || 0) % P.col.length] : null;
let leaf = P.leaf;
if (fall && P.fallLeaf) leaf = P.fallLeaf;
if (o.k === 'fern' && season({ day: d }) === 'wi') leaf = P.fallLeaf;
if (o.k === 'daffodil' && !bloomOn && !D.inWindow([D.yd('wi', 12), D.yd('sp', 14)], d)) return { leaf, bare: true, hidden: true };
return { bloom: bloomOn && !sick && !bare ? col : null, leaf, bare, fall, sick, shaggy: year != null && P.size !== 'tree' && needsPrune(o, d, year) };
}
export const inBloom = (o, d) => !!plantLook(o, d).bloom;
export function needsPrune(o, d, year) {
const P = D.PLANTS[o.k];
if (!P || !P.prune || o.t === 'tree' && o.k !== 'jmaple') return false;
if (!D.inWindow(P.prune, d)) return false;
return o.pr !== year;
}
export function bedLook(S, b, d) {
if (!b) return null;
if (b.p === 'tulip') {
const up = D.inWindow([D.yd('wi', 20), D.yd('sp', 14)], d), blooming = D.inWindow(D.BEDS.tulip.bloom, d);
if (D.inWindow([D.yd('sp', 15), D.yd('sp', 28)], d)) return { stage: 'spent' };
return { stage: blooming ? (b.dmg ? (b.salvaged ? 'salvaged' : 'burnt') : 'bloom') : up ? 'leaf' : 'bulb', col: D.TULIP_COLORS[b.c] };
}
if (b.p === 'annual') {
const tired = D.inWindow([D.yd('fa', 20), D.yd('wi', 10)], d);
return { stage: tired ? 'tired' : (b.dry ? 'dry' : 'bloom'), col: D.BEDS.annual.col[(b.c || 0) % 4] };
}
return null;
}
export function zoneStats(gm) {
const S = gm.S;
const stamp = S.day * 100 + Math.floor(S.time / 60) + (gm.statsBump || 0);
if (gm.zcache && gm.zcache.stamp === stamp) return gm.zcache.z;
const z = ZONES.map(() => ({ litter: 0, weeds: 0, leaves: 0, limbs: 0, stale: 0, staleMulch: 0, bedDecay: 0, dry: 0, waterable: 0, grass: 0, shaggy: 0, bloom: 0, plants: 0, dark: 0 }));
const zi = (k) => { const [x, y] = unkey(k); return gm.world.zone[y * W + x]; };
for (const k of Object.keys(S.litter)) z[zi(k)].litter++;
for (const [k, v] of Object.entries(S.weeds)) z[zi(k)].weeds += v;
for (const [k, v] of Object.entries(S.leaves)) { const [x, y] = unkey(k); z[zi(k)].leaves += v * (isWalkway(ground(gm, x, y)) ? 1 : 0.25); }
for (const [k, v] of Object.entries(S.grass)) if (v >= 2) z[zi(k)].grass += v - 1;
const d = doy(S), yr = yearNo(S);
for (const k of gm.bedTiles) { const age = S.day - (S.mulch[k] ?? -999); if (age > 60) { z[zi(k)].staleMulch++; z[zi(k)].stale++; } }
for (const [k, o] of Object.entries(S.objs)) {
if (o.t === 'limb') { z[zi(k)].limbs++; continue; }
if (o.t !== 'plant' && o.t !== 'tree') continue;
const P = D.PLANTS[o.k]; if (!P || P.invasive) continue;
const s = z[zi(k)];
s.plants++;
if ((o.hp ?? 100) < 50) s.dry++;
if (o.t === 'plant' && P.thirsty && o.k !== 'bonsai' && !S.watered[k]) s.waterable++;
if (P.size !== 'tree' && needsPrune(o, d, yr)) s.shaggy++;
if (plantLook(o, d).bloom) {
const prunedBoost = o.pry != null && (o.pry === yr - 1 || (o.pry === yr && P.prune && d > P.prune[1]));
s.bloom += prunedBoost ? 1.25 : 1;
}
}
for (const [k, b] of Object.entries(S.beds)) {
const L = bedLook(S, b, d);
if (b.p === 'annual' && !S.watered[k]) z[zi(k)].waterable++;
if (L && (L.stage === 'bloom')) z[zi(k)].bloom += 1.5;
else if (L && L.stage === 'salvaged') z[zi(k)].bloom += 0.75;
if (L && (L.stage === 'spent' || L.stage === 'tired' || L.stage === 'burnt' || L.stage === 'dry')) {
z[zi(k)].bedDecay += 1;
z[zi(k)].stale += 1;
}
}
for (const [id, st] of Object.entries(S.disp)) if (st && st.st === 'dark') { const m = gm.markerById[id]; if (m) z[gm.world.zone[m.y * W + m.x]].dark++; }
ZONES.forEach((Z, i) => {
const s = z[i], size = Math.max(1, (gm.zoneSize[i] || 200) / 220);
const pen = (s.litter * 7 + s.weeds * 1.6 + s.leaves * 1.1 + s.limbs * 9 + s.stale * 0.8 + s.dry * 3 + s.grass * 0.7 + s.shaggy * 1.2 + s.dark * 6) / size;
s.tidy = Math.max(0, Math.round(100 - pen));
s.bloomScore = Math.min(100, Math.round(s.bloom / Math.max(4, s.plants * 0.25) * 100));
s.score = Math.round(s.tidy * 0.75 + s.bloomScore * 0.25);
});
gm.zcache = { stamp, z };
return z;
}
export const touchStats = (gm) => { gm.statsBump = ((gm.statsBump || 0) + 1) % 1000; };
export function overnight(gm, sum) {
const S = gm.S, d = doy(S), sea = season(S), seed = S.seed, day = S.day, wx = S.weather;
const rw = stream(seed, 'weeds', day), weedRate = { sp: 0.05, su: 0.06, fa: 0.03, wi: 0.004 }[sea];
for (const k of gm.bedTiles) {
const freshMulch = (day - (S.mulch[k] ?? -999)) <= 40;
if (rnd(rw) < (freshMulch ? weedRate * 0.5 : weedRate)) S.weeds[k] = Math.min(3, (S.weeds[k] || 0) + 1);
}
if (sea === 'sp' || sea === 'su' || (sea === 'fa' && (d % 28) < 14)) {
const rg = stream(seed, 'grass', day);
for (const k of gm.lawnTiles) if (rnd(rg) < 0.35) S.grass[k] = Math.min(3, (S.grass[k] || 0) + 1);
}
const rl = stream(seed, 'leaves', day), leafSeason = D.inWindow([D.yd('fa', 16), D.yd('wi', 14)], d);
for (const [k, o] of Object.entries(S.objs)) {
if (o.t !== 'tree') continue;
const P = D.PLANTS[o.k] || {}, p = leafSeason && P.drops ? 0.55 : 0.03;
if (rnd(rl) >= p) continue;
const [x, y] = unkey(k);
for (let i = 0; i < (leafSeason && P.drops ? 2 : 1); i++) {
const tx = x + ri(rl, -2, 2), ty = y + ri(rl, -1, 2), g = ground(gm, tx, ty);
if (g === G.DEEP || g === G.WATER || g === G.STREAM || g === G.ROCK || g === G.GORGE || gm.bmap[ty * W + tx] >= 0 || g === G.FOREST || (g === G.GRASS && rnd(rl) < 0.6)) continue;
const kk = key(tx, ty); S.leaves[kk] = Math.min(3, (S.leaves[kk] || 0) + 1);
}
}
const bevBoost = hasPerk(S, 'bev') ? 0.15 : 0;
const rv = stream(seed, 'crew', 'tidy', day);
let volCleared = 0;
for (const [k, v] of Object.entries(S.leaves)) {
const [x, y] = unkey(k), gg = ground(gm, x, y);
if ((gg === G.GRASS || gg === G.SAND) && rnd(rv) < 0.25 + bevBoost) { if (v > 1) S.leaves[k] = v - 1; else delete S.leaves[k]; volCleared++; }
else if (rnd(rv) < 0.08 + bevBoost) { delete S.leaves[k]; volCleared++; }
}
for (const k of Object.keys(S.litter)) if (rnd(rv) < 0.35 + bevBoost) { delete S.litter[k]; volCleared++; }
for (const k of Object.keys(S.weeds)) if (rnd(rv) < 0.12 + bevBoost) { delete S.weeds[k]; volCleared++; }
for (const k of Object.keys(S.grass)) if (S.grass[k] >= 3 && rnd(rv) < 0.2) delete S.grass[k];
if (bevBoost && volCleared) sum.bevVol = volCleared;
if (D.inEvent('trashBash', d)) {
const rt = stream(seed, 'trashBashVol', day), bev = hasPerk(S, 'bev');
let tbVol = 0;
for (const k of Object.keys(S.litter)) if (rnd(rt) < (bev ? 0.9 : 0.7)) { delete S.litter[k]; tbVol++; }
let privLeft = bev ? 4 : 2;
for (const [k, o] of Object.entries(S.objs)) {
if (privLeft <= 0) break;
if (o.t === 'plant' && o.k === 'privet' && rnd(rt) < (bev ? 0.6 : 0.35)) { delete S.objs[k]; tbVol++; privLeft--; gm.navVersion++; }
}
sum.trashBash = { playerLitter: S.daystats?.litter || 0, playerPrivet: S.daystats?.invasive || 0, volunteers: tbVol, bevBoosted: bev };
}
if (d === D.yd('sp', 28)) for (const [k, b] of Object.entries(S.beds)) if (b.p === 'tulip') { delete S.beds[k]; sum.crewBeds = (sum.crewBeds || 0) + 1; }
if (d === D.yd('fa', 28)) for (const [k, b] of Object.entries(S.beds)) if (b.p === 'annual') { delete S.beds[k]; sum.crewBeds = (sum.crewBeds || 0) + 1; }
if (wx === 'storm' || wx === 'ice') {
const rs = stream(seed, 'storm', day), n = ri(rs, wx === 'ice' ? 8 : 5, wx === 'ice' ? 16 : 11);
const trees = Object.keys(S.objs).filter((k) => S.objs[k].t === 'tree' && zoneAt(gm, ...unkey(k)).visitor);
let made = 0;
for (let i = 0; i < 300 && made < n; i++) {
const [x, y] = unkey(pick(rs, trees)), tx = x + ri(rs, -2, 2), ty = y + ri(rs, -2, 2), kk = key(tx, ty);
if (S.objs[kk] || gm.fixed[kk] || blocked(gm, tx, ty) || gm.markerMap[kk]) continue;
const g = ground(gm, tx, ty); if (g === G.BED || g === G.WATER) continue;
S.objs[kk] = { t: 'limb', hp: wx === 'ice' ? 3 : 2 }; made++;
}
sum.storm = made; gm.navVersion++;
}
const hot = sea === 'su' || (sea === 'sp' && (d % 28) > 20) || (sea === 'fa' && (d % 28) < 6), rained = wx === 'rain' || wx === 'storm';
for (const [k, o] of Object.entries(S.objs)) {
if (o.t !== 'plant') continue;
const P = D.PLANTS[o.k]; if (!P || P.invasive) continue;
const thirsty = P.thirsty && (hot || o.k === 'bonsai');
if (S.watered[k] || rained) o.hp = Math.min(100, (o.hp ?? 80) + 8);
else if (thirsty) {
const [ox, oy] = unkey(k);
const freshMulch = ground(gm, ox, oy) === G.BED && (day - (S.mulch[k] ?? -999)) <= 40;
const loss = o.k === 'bonsai' ? 9 : (freshMulch ? 3 : 6);
o.hp = Math.max(10, (o.hp ?? 80) - loss);
if (o.hp < 40) sum.wilting = (sum.wilting || 0) + 1;
}
else o.hp = Math.min(100, (o.hp ?? 80) + 2);
}
const rd = stream(seed, 'dry', day);
for (const [k, b] of Object.entries(S.beds)) if (b.p === 'annual' && hot) {
if (S.watered[k] || rained) b.dry = false;
else {
const freshMulch = (day - (S.mulch[k] ?? -999)) <= 40;
if (!freshMulch || rnd(rd) < 0.5) b.dry = true;
}
}
S.watered = {};
if (day % 6 === 0) {
const rp = stream(seed, 'privet', day);
for (let i = 0, tries = 0; i < 2 && tries < 200; tries++) {
const x = ri(rp, 6, 98), y = ri(rp, 6, 84), kk = key(x, y);
if (ground(gm, x, y) !== G.FOREST || S.objs[kk] || gm.fixed[kk]) continue;
S.objs[kk] = { t: 'plant', k: 'privet', c: 0, hp: 100 }; i++;
}
gm.navVersion++;
}
if (S.freezeTonight) {
let burnt = 0;
for (const [k, b] of Object.entries(S.beds)) if (b.p === 'tulip' && !S.covered[k] && D.inWindow([D.yd('wi', 20), D.yd('sp', 14)], d)) { if (!b.dmg) burnt++; b.dmg = 1; }
sum.freeze = { burnt, covered: Object.keys(S.covered).length };
}
S.covered = {}; S.freezeTonight = false; touchStats(gm);
}
export function forecastDay(seed, day) {
if (day <= 0) return { weather: 'clear', freezeTonight: false };
const probe = { day }, d = doy(probe), sea = season(probe);
const r = stream(seed, 'wx', day);
let wx = 'clear';
const p = { sp: 0.3, su: 0.2, fa: 0.22, wi: 0.24 }[sea];
const n = rnd(r);
if (n < p) wx = sea === 'wi' ? (rnd(r) < 0.18 ? 'snow' : rnd(r) < 0.15 ? 'ice' : 'rain') : rnd(r) < 0.18 ? 'storm' : 'rain';
else if ((sea === 'sp' || sea === 'fa') && rnd(r) < 0.25) wx = 'fog';
else if (sea === 'su' && rnd(r) < 0.35) wx = 'heat';
const freezeTonight = D.inWindow([D.yd('wi', 20), D.yd('sp', 10)], d) && rnd(r) < 0.14;
return { weather: wx, freezeTonight };
}
export function hydrateForRain(gm) {
const S = gm.S;
if (S.weather !== 'rain' && S.weather !== 'storm') return;
for (const [k, o] of Object.entries(S.objs)) {
if (o.t !== 'plant' || o.k === 'bonsai') continue;
const P = D.PLANTS[o.k]; if (!P || !P.thirsty) continue;
S.watered[k] = 1; o.hp = Math.min(100, Math.max(60, (o.hp ?? 80) + 8));
}
for (const [k, b] of Object.entries(S.beds)) if (b.p === 'annual') { b.dry = false; S.watered[k] = 1; }
touchStats(gm);
}
export function signatureDaySetup(gm) {
const S = gm.S, d = doy(S);
if (D.inEvent('trashBash', d)) {
const r = stream(S.seed, 'trashBash', S.day);
const shoreSpots = [];
for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
const g = ground(gm, x, y), zid = gm.world.zoneId(x, y);
if ((g === G.SAND || (zid === 'hixson' && (g === G.PATH || g === G.FOREST))) && !blocked(gm, x, y) && !S.litter[key(x, y)]) shoreSpots.push([x, y]);
}
for (let i = 0; i < 10 && shoreSpots.length; i++) {
const idx = Math.floor(rnd(r) * shoreSpots.length);
const [sx, sy] = shoreSpots.splice(idx, 1)[0];
S.litter[key(sx, sy)] = 'litter';
}
let priv = Object.values(S.objs).filter((o) => o.t === 'plant' && o.k === 'privet').length;
for (let tries = 0; priv < 6 && tries < 240; tries++) {
const x = ri(r, 28, 94), y = ri(r, 4, 24), kk = key(x, y);
if (ground(gm, x, y) !== G.FOREST || S.objs[kk] || gm.fixed[kk]) continue;
S.objs[kk] = { t: 'plant', k: 'privet', c: 0, hp: 100 }; priv++;
}
gm.navVersion++; touchStats(gm);
}
if (D.inEvent('celebrateFall', d)) {
const r = stream(S.seed, 'celebrateFall', S.day);
const spots = [], seen = new Set();
for (const [k, o] of Object.entries(S.objs)) {
if (o.t !== 'tree' || !D.PLANTS[o.k]?.drops) continue;
const [x, y] = unkey(k);
if (!zoneAt(gm, x, y).visitor) continue;
for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
const tx = x + dx, ty = y + dy, kk = key(tx, ty);
if (seen.has(kk) || !isWalkway(ground(gm, tx, ty)) || blocked(gm, tx, ty)) continue;
seen.add(kk); spots.push(kk);
}
}
for (let i = 0; i < 18 && spots.length; i++) {
const kk = spots.splice(Math.floor(rnd(r) * spots.length), 1)[0];
S.leaves[kk] = Math.min(3, (S.leaves[kk] || 0) + 1);
}
touchStats(gm);
}
}
export function rollWeather(gm, first) {
const S = gm.S;
if (first) { S.weather = 'clear'; S.freezeTonight = false; return; }
const f = forecastDay(S.seed, S.day);
S.weather = f.weather;
S.freezeTonight = f.freezeTonight;
}
export function careAt(gm, x, y, tool, record) {
const S = gm.S, k = key(x, y), g = ground(gm, x, y), z = zoneAt(gm, x, y), tier = S.tier || 1, o = S.objs[k];
switch (tool) {
case 'grabber': {
if (!S.litter[k]) return null;
if (!spend(gm, 'grabber')) return { none: true };
const kind = S.litter[k]; delete S.litter[k]; S.stats.litter++; record('litter', z.id, 1); touchStats(gm); sound(gm, 'pickup');
return { done: true, fx: 'pick', pop: kind === 'dog' ? null : 'litter' };
}
case 'trowel': {
if (S.weeds[k]) { if (!spend(gm, 'trowel')) return { none: true }; delete S.weeds[k]; record('weed', z.id, 1); touchStats(gm); sound(gm, 'till'); return { done: true, fx: 'dirt' }; }
const b = S.beds[k], L = bedLook(S, b, doy(S));
if (L && (L.stage === 'spent' || L.stage === 'burnt' && D.inWindow([D.yd('sp', 15), D.yd('sp', 28)], doy(S)))) { if (!spend(gm, 'trowel')) return { none: true }; delete S.beds[k]; record('pullBulbs', z.id, 1); touchStats(gm); sound(gm, 'till'); return { done: true, fx: 'dirt' }; }
if (L && L.stage === 'burnt') { if (!spend(gm, 'trowel')) return { none: true }; b.salvaged = 1; S.daystats.deadhead = (S.daystats.deadhead || 0) + 1; touchStats(gm); sound(gm, 'till'); toast(gm, 'Deadheaded the freeze-burnt tulips — tidy foliage and secondary buds salvaged.', 'good'); return { done: true, fx: 'dirt' }; }
if (L && L.stage === 'tired') { if (!spend(gm, 'trowel')) return { none: true }; delete S.beds[k]; record('pullAnnuals', z.id, 1); touchStats(gm); sound(gm, 'till'); return { done: true, fx: 'dirt' }; }
if (b && b.p === 'tulip' && D.inEvent('tulipPlanting', doy(S))) {
const refundId = 'bulb:' + b.c;
if (!canFit(S, refundId, 1)) { toast(gm, 'Your pack is full. Make room before lifting these bulbs.', 'warn'); return { none: true }; }
if (!spend(gm, 'trowel')) return { none: true };
addItem(S, refundId, 1); delete S.beds[k]; if (S.stats.bulbs > 0) S.stats.bulbs--;
if (S.bulbCreditedDay && S.bulbCreditedDay[k] === S.day) {
const ob = S.orders.find((oo) => oo.type === 'plantBulbs' && !oo.done && oo.prog > 0);
if (ob) { ob.prog--; delete S.bulbCreditedDay[k]; if (S.bulbCredited) delete S.bulbCredited[k]; }
}
touchStats(gm); sound(gm, 'till'); toast(gm, `Lifted ${D.itemName(refundId).toLowerCase()} back into your pack.`);
return { done: true, fx: 'dirt' };
}
if (o && o.t === 'plant' && o.k === 'privet') { if (count(S, 'saw')) return null; toast(gm, 'Privet roots are too tough for a trowel. Use the saw.'); return { none: true }; }
return null;
}
case 'rake': {
const area = tier >= 3 ? coneTiles(S, x, y) : tier >= 2 ? lineTiles(S, x, y) : [[x, y]];
const tiles = area.filter(([tx, ty]) => S.leaves[key(tx, ty)]);
if (!tiles.length) return null;
if (!spend(gm, 'rake')) return { none: true };
for (const [tx, ty] of tiles) {
const kk = key(tx, ty), gg = ground(gm, tx, ty);
if (gg === G.POND && !(gm.world.pools && gm.world.pools.has(kk)) && zoneAt(gm, tx, ty).id === 'pinewind') record('koi', 'pinewind', 1); else if (gg === G.RAIL) record('track', 'cafe', 1); else record('rake', zoneAt(gm, tx, ty).id, 1);
delete S.leaves[kk];
}
touchStats(gm); sound(gm, 'swish'); return { done: true, fx: 'leaf' };
}
case 'mower': {
if (g !== G.LAWN) return null;
const tiles = (tier >= 2 ? [[x, y], ...sideTiles(S, x, y)] : [[x, y]]).filter(([tx, ty]) => ground(gm, tx, ty) === G.LAWN && S.grass[key(tx, ty)]);
if (!tiles.length) { if (S.litter[k] || S.leaves[k]) return null; toast(gm, 'That lawn is already mown.'); return { none: true }; }
if (!spend(gm, tier >= 3 ? 0.5 : 'mower')) return { none: true };
for (const [tx, ty] of tiles) { delete S.grass[key(tx, ty)]; record('mow', zoneAt(gm, tx, ty).id, 1); }
touchStats(gm); sound(gm, 'mow'); return { done: true, fx: 'grass' };
}
case 'can': {
if (isWater(g)) { S.can = D.CAN_CAP[tier]; sound(gm, 'splash'); toast(gm, `${tier >= 2 ? 'Hose reel' : 'Can'} filled.`); return { done: true }; }
const reach = tier >= 3 ? twoTiles(S, x, y) : [[x, y]];
const waterable = [];
let anyTarget = false;
for (const [tx, ty] of reach) {
const tk = key(tx, ty), to = S.objs[tk];
const ph = to && to.t === 'plant' && D.PLANTS[to.k] && D.PLANTS[to.k].thirsty, an = S.beds[tk] && S.beds[tk].p === 'annual';
if (!ph && !an) continue;
anyTarget = true;
if (!S.watered[tk]) waterable.push([tx, ty, tk, to, ph, an]);
}
if (!anyTarget) return null;
if (!waterable.length) { toast(gm, 'Already watered today.'); return { none: true }; }
if (S.can <= 0) { toast(gm, 'Empty. Refill at any pond, stream or the lake.', 'warn'); return { none: true }; }
if (!spend(gm, 'can')) return { none: true };
for (const [tx, ty, tk, to, ph, an] of waterable) {
if (S.can <= 0) break;
S.can--; S.watered[tk] = 1; if (an) S.beds[tk].dry = false; if (ph) to.hp = Math.min(100, (to.hp ?? 80) + 10);
record(to && to.k === 'bonsai' ? 'bonsai' : 'water', zoneAt(gm, tx, ty).id, 1);
}
touchStats(gm); sound(gm, 'water'); return { done: true, fx: 'water' };
}
case 'pruners': {
const d = doy(S), yr = yearNo(S);
if (tier >= 3) {
const hits = twoTiles(S, x, y).map(([tx, ty]) => [tx, ty, S.objs[key(tx, ty)]]).filter(([, , to]) => to && (to.t === 'plant' || (to.t === 'tree' && to.k === 'jmaple')) && needsPrune(to, d, yr));
if (hits.length) {
if (!spend(gm, 'pruners')) return { none: true };
for (const [tx, ty, to] of hits) { to.pr = to.pry = yr; record('prune', zoneAt(gm, tx, ty).id, 1); }
touchStats(gm); sound(gm, 'snip'); return { done: true, fx: 'leaf' };
}
}
if (!o || (o.t !== 'plant' && !(o.t === 'tree' && o.k === 'jmaple'))) return null;
const P = D.PLANTS[o.k];
if ((!P.prune || !D.inWindow(P.prune, d) || o.pr === yr) && o.t === 'plant' && P.thirsty && !S.watered[k] && count(S, 'can')) return null;
if (!P.prune) { toast(gm, `${P.name}s don't need pruning.`); return { none: true }; }
if (!D.inWindow(P.prune, d)) { toast(gm, `Not now: prune ${P.name.toLowerCase()}s ${pruneWhen(P)}.`); return { none: true }; }
if (o.pr === yr) { toast(gm, 'Already pruned this year.'); return { none: true }; }
if (!spend(gm, 'pruners')) return { none: true };
o.pr = o.pry = yr; record('prune', z.id, 1); touchStats(gm); sound(gm, 'snip'); return { done: true, fx: 'leaf' };
}
case 'saw': {
if (!o) return null;
if (o.t === 'limb' || (o.t === 'plant' && o.k === 'privet')) {
if (!spend(gm, 'saw')) return { none: true };
o.hp = (o.hp ?? 2) - (tier >= 2 ? 2 : 1); sound(gm, 'chop');
if (o.hp <= 0) { delete S.objs[k]; gm.navVersion++; record(o.t === 'limb' ? 'debris' : 'invasive', z.id, 1); touchStats(gm); if (o.t === 'limb') S.stats.limbs++; }
return { done: true, fx: 'chip' };
}
if (o.t === 'plant') { const P = D.PLANTS[o.k]; if (P && ((P.thirsty && !S.watered[k] && count(S, 'can')) || (needsPrune(o, doy(S), yearNo(S)) && count(S, 'pruners')))) return null; }
if (o.t === 'tree' && gm.markerMap && gm.markerMap[k] && gm.markerMap[k].wrap && count(S, 'reel')) return null;
if (o.t === 'tree' || o.t === 'plant') { toast(gm, 'The garden\'s plants stay. Only storm debris and invasive privet come out.'); return { none: true }; }
return null;
}
}
return null;
}
const pruneWhen = (P) => `in ${D.SEASON_NAME[D.SEASONS[Math.floor(P.prune[0] / 28)]].toLowerCase()}`;
function faceStep(S) {
const f = S.player.face;
return [f === 'left' ? -1 : f === 'right' ? 1 : 0, f === 'up' ? -1 : f === 'down' ? 1 : 0];
}
function twoTiles(S, x, y) { const [dx, dy] = faceStep(S); return [[x, y], [x + dx, y + dy]]; }
function lineTiles(S, x, y) { const [dx, dy] = faceStep(S); return [0, 1, 2].map((i) => [x + dx * i, y + dy * i]); }
function coneTiles(S, x, y) {
const [dx, dy] = faceStep(S), px = dy ? 1 : 0, py = dx ? 1 : 0, out = [];
for (let i = 0; i < 2; i++) for (let j = -1; j <= 1; j++) out.push([x + dx * i + px * j, y + dy * i + py * j]);
return out;
}
function sideTiles(S, x, y) {
const f = S.player.face;
return f === 'up' || f === 'down' ? [[x - 1, y], [x + 1, y]] : [[x, y - 1], [x, y + 1]];
}
export function hintAt(gm, x, y) {
const S = gm.S, k = key(x, y), d = doy(S), g = ground(gm, x, y), o = S.objs[k], b = S.beds[k], bed = gm.bedMap[k], tier = S.tier || 1;
if (S.litter[k]) return 'Needs the litter grabber to pick up litter.';
if (S.weeds[k]) return 'Needs the trowel to pull weeds.';
if (S.leaves[k]) return `Needs the ${D.toolName('rake', tier).toLowerCase()} to clear leaves.`;
if (o && (o.t === 'limb' || (o.t === 'plant' && o.k === 'privet'))) return `Needs the ${D.toolName('saw', tier).toLowerCase()} to clear this.`;
const L = bedLook(S, b, d);
if (L && (L.stage === 'spent' || L.stage === 'tired' || (L.stage === 'burnt' && D.inWindow([D.yd('sp', 15), D.yd('sp', 28)], d)))) return 'Needs the trowel to clear the spent plants.';
if (L && L.stage === 'burnt') return 'Needs the trowel to deadhead freeze-burnt tulips.';
if ((o && o.t === 'plant' && D.PLANTS[o.k] && D.PLANTS[o.k].thirsty && !S.watered[k]) || (b && b.p === 'annual' && !S.watered[k])) return `Needs the ${D.toolName('can', tier).toLowerCase()} to water here.`;
if (isWater(g) && S.can < D.CAN_CAP[tier]) return `Needs the ${D.toolName('can', tier).toLowerCase()} to refill water here.`;
if (o && (o.t === 'plant' || (o.t === 'tree' && o.k === 'jmaple')) && needsPrune(o, d, yearNo(S))) return `Needs the ${D.toolName('pruners', tier).toLowerCase()} to prune this.`;
if (g === G.LAWN && S.grass[k]) return `Needs the ${D.toolName('mower', tier).toLowerCase()} to cut tall grass.`;
if (S.freezeTonight && b && b.p === 'tulip' && !S.covered[k]) return 'Needs frost cloth from the Greenhouse to cover this tulip bed.';
if (D.inWindow([D.yd('sp', 15), D.yd('su', 20)], d) && bed && !b) return 'Needs summer annuals from the Greenhouse to plant here.';
if (g === G.BED && season(S) !== 'wi' && (S.day - (S.mulch[k] ?? -999) > 60)) return 'Needs pine straw from the Greenhouse to mulch this bed.';
return null;
}
export function materialAt(gm, x, y, id, record) {
const S = gm.S, k = key(x, y), g = ground(gm, x, y), z = zoneAt(gm, x, y), d = doy(S);
const bed = gm.bedMap[k];
if (!count(S, id)) { toast(gm, `Out of ${D.itemName(id).toLowerCase()} — grab more at the Greenhouse.`); return { none: true }; }
if (id === 'straw') {
if (g !== G.BED) { toast(gm, 'Pine straw goes on the planting beds.'); return { none: true }; }
if (S.day - (S.mulch[k] ?? -999) < 20) { toast(gm, 'That bed was mulched recently.'); return { none: true }; }
if (!spend(gm, 'place')) return { none: true };
S.mulch[k] = S.day; record('mulch', z.id, 1); touchStats(gm);
return { used: true, fx: 'straw' };
}
if (id.startsWith('bulb:')) {
if (!bed) { toast(gm, 'Tulips go in the display beds (the marked string-line beds).'); return { none: true }; }
if (!D.inWindow([D.yd('wi', 1), D.yd('wi', 19)], d)) { toast(gm, 'Tulips are planted in December and January, while the garden is closed.', 'warn'); return { none: true }; }
if (S.beds[k]) { toast(gm, 'Something is already planted there.'); return { none: true }; }
if (S.weeds[k]) { toast(gm, 'Weed the bed first.'); return { none: true }; }
if (!spend(gm, 'trowel')) return { none: true };
const c = id.slice(5), yr = yearNo(S), want = tulipDesign(bed, x, y, yr);
S.beds[k] = { p: 'tulip', c, ok: c === want };
S.stats.bulbs++;
if (c === want) {
S.bulbCredited = S.bulbCredited || {};
S.bulbCreditedDay = S.bulbCreditedDay || {};
if (S.bulbCredited[k] !== yr) {
S.bulbCredited[k] = yr;
S.bulbCreditedDay[k] = S.day;
record('plantBulbs', z.id, 1);
}
} else {
toast(gm, `That tile is marked for ${want} in this year's design. Use the trowel to lift it.`, 'warn');
}
touchStats(gm);
return { used: true, fx: 'dirt' };
}
if (id === 'annuals') {
if (!bed) { toast(gm, 'Annuals go in the display beds.'); return { none: true }; }
if (!D.inWindow([D.yd('sp', 15), D.yd('su', 20)], d)) { toast(gm, 'Summer annuals go in after the tulips come out (late spring).'); return { none: true }; }
if (S.beds[k]) { toast(gm, bedLook(S, S.beds[k], d).stage === 'spent' ? 'Pull the spent tulips first (trowel).' : 'Something is already planted there.'); return { none: true }; }
if (!spend(gm, 'trowel')) return { none: true };
S.beds[k] = { p: 'annual', c: (x * 7 + y * 3) % 4 };
record('plantAnnuals', z.id, 1); touchStats(gm);
return { used: true, fx: 'dirt' };
}
if (id === 'cloth') {
const b = S.beds[k];
if (!b || b.p !== 'tulip') { toast(gm, 'Frost cloth protects tulip beds.'); return { none: true }; }
const bedTiles = bed
? bed.tiles.map(([tx, ty]) => key(tx, ty)).filter((tk) => S.beds[tk] && S.beds[tk].p === 'tulip')
: [k];
const uncovered = bedTiles.filter((tk) => !S.covered[tk]);
if (!uncovered.length) { toast(gm, bed ? `${bed.name} are already covered.` : 'Already covered.'); return { none: true }; }
if (!spend(gm, 'place')) return { none: true };
for (const tk of uncovered) S.covered[tk] = 1;
record('cover', z.id, 1);
toast(gm, bed ? `Covered ${bed.name} (${uncovered.length} tiles).` : 'Covered with frost cloth.', 'good');
return { used: true, fx: 'straw' };
}
return null;
}
export function tulipProgress(gm) {
const S = gm.S;
let planted = 0, right = 0;
for (const k of gm.tulipTiles) { const b = S.beds[k]; if (b && b.p === 'tulip') { planted++; if (b.ok) right++; } }
return { total: gm.tulipTiles.length, planted, right };
}
