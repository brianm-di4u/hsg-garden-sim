import { rnd, stream, ri, pick, chance, hash } from './rng.js';
import * as D from './data.js';
import { buildWorld, gardenPlantings, W, H, G, groundBlocks, isWater, isPaved, ZONES, ZONE_INDEX } from './world.js';
import { makeNav, findPath } from './path.js';
import * as C from './core.js';
import * as cal from './calendar.js';
import * as garden from './garden.js';
import * as disp from './displays.js';
import * as orders from './orders.js';
import * as crowd from './crowd.js';
import * as WORLD from './world.js';
export const { key, count, matches, addItem, removeItem, selected, swapSlots, ground, objAt, blocked, railBlocks, SOLID_DISPLAYS, placeOf, target, HOTBAR, zoneAt, markerAt, canSpend, hearts, hasPerk, almanacBonus } = C;
export const { season, dayOfSeason, yearNo, clock, clockOf, dateLabel, realDate, hours, isOpen, shopOpen, darkness, doy, eventsAround } = cal;
export const { zoneStats, plantLook, bedLook, tulipProgress, needsPrune, forecastDay, hydrateForRain } = garden;
export const { phase, canInstall, counts, pieceState, lit, SHOWS } = disp;
export const { goals, progressText, onboardingRung } = orders;
export const { visitorLook, peafowlAt, attendance, livePulse, lowestVisitorZone } = crowd;
export const { tulipDesign, BLD_VIS_H, buildingCollY0 } = WORLD;
export const ENCLOSED_BUILDINGS = new Set(['barn', 'greenhouse', 'storage', 'cafe', 'welcome']);
export function canTriggerBuilding(gm, b, x, y) {
if (!b) return false;
if (!ENCLOSED_BUILDINGS.has(b.id)) return true;
const p = gm.S.player, px = Math.floor(p.x), py = Math.floor(p.y - 0.1);
if (py < b.y + b.h) return false;
const dx = Math.abs(x - b.door.x);
return (y === b.y + b.h - 1 && dx <= 1) || (y === b.y + b.h - 2 && dx <= 1 && Math.abs(px - b.door.x) <= 2);
}
export function moveToHotbar(S, fromIdx) {
if (fromIdx < C.HOTBAR || fromIdx >= S.inv.length || !S.inv[fromIdx]) return -1;
let dst = S.inv.slice(0, C.HOTBAR).findIndex((it) => !it);
if (dst < 0) dst = Math.max(0, Math.min(C.HOTBAR - 1, S.sel || 0));
swapSlots(S, fromIdx, dst); S.sel = dst; return dst;
}
const { emit, toast, sound } = C;
export const VERSION = 2, SPEED = 4.5 / 60;
const NPC_SPEED = 3 / 60;
export const ruthHotspot = (gm) => (C.hasPerk(gm.S, 'ruth') ? crowd.lowestVisitorZone(gm) : null);
export const weddingGrace = (S) => (C.hasPerk(S, 'mariana') ? 20 : 15);
export function walkSpeed(S, g) {
let sp = SPEED * (S.energy <= 15 ? 0.7 : 1);
if (isPaved(g)) sp *= S.tier >= 3 ? 1.65 : S.tier >= 2 ? 1.45 : 1.15;
else if (S.gear && S.gear.includes('boots')) sp *= 1.1;
return sp;
}
export function canRadioClockOut(S) { const h = cal.hours(S); return S.time >= (h.mode === 'closed' ? 1080 : h.close); }
export function radioClockOut(gm) { if (!canRadioClockOut(gm.S)) { toast(gm, 'Field radio clock-out opens after closing time.', 'warn'); return null; } return sleep(gm, { viaRadio: true }); }
export function newGame(opts = {}) {
const seed = (opts.seed ?? 1) >>> 0;
const S = {
v: VERSION, seed, day: opts.day ?? 0, time: D.DAY_START, tick: 0, weather: 'clear', freezeTonight: false,
money: opts.money ?? 40, earned: 0, energy: D.MAX_ENERGY, maxEnergy: D.MAX_ENERGY, rs: hash(seed, 'run') | 0, crs: { rs: hash(seed, 'crowd') | 0 },
player: { x: 0, y: 0, face: 'down', moving: false, walk: 0, hat: 'cap', hatColor: '#c49a52' }, sel: 0, inv: new Array(C.INV_SIZE).fill(null), wardrobe: [], gear: [], sponsors: [], can: D.CAN_CAP[1], tier: 1,
objs: {}, weeds: {}, leaves: {}, litter: {}, grass: {}, mulch: {}, beds: {}, covered: {}, watered: {}, bulbCredited: {}, bulbCreditedDay: {},
disp: {}, orders: [], daystats: {}, rate: { sum: 0, n: 0 }, rateBonus: 0, ratingHist: [], rating: 3,
visitors: [], vseq: 0, peafowl: [], peafowlInBeds: {}, attend: 0, wedding: null, feedersDay: -99, feederFilled: {}, fairy: null,
npcs: {}, almanac: [], flags: {}, stats: { litter: 0, limbs: 0, bulbs: 0, orders: 0, visitors: 0 }, ys: null, yearsDone: [],
summary: null, passOut: false, autoPath: null, autoAct: null,
};
const gm = { S, world: null, nav: makeNav(), navVersion: 0, events: [] };
rebuildWorld(gm);
S.objs = gardenPlantings(gm.world, seed);
indexObjs(gm);
startingGarden(gm);
S.ys = newYearStats();
for (const [id, p] of Object.entries(D.PEOPLE)) {
const at = placeOf(gm, p.sched[0][1]);
S.npcs[id] = { pts: 0, talkDay: -1, giftDay: -1, x: at.x + 0.5, y: at.y + 0.9, path: null, place: p.sched[0][1], hidden: true, face: 'down' };
}
S.peafowl = crowd.newPeafowl(gm);
for (const t of D.TOOLS) addItem(S, t, 1);
addItem(S, 'straw', 6);
toStart(gm);
startDay(gm, true);
return gm;
}
function startingGarden(gm) {
const S = gm.S, r = stream(S.seed, 'start');
for (const bed of gm.world.beds) for (const [x, y] of bed.tiles) {
const k = key(x, y);
if (ground(gm, x, y) !== G.BED) continue;
if (S.day % D.YEAR_DAYS < D.yd('sp', 14)) S.beds[k] = { p: 'tulip', c: tulipDesignFor(gm, bed, x, y, 0), ok: true };
}
for (const k of gm.bedTiles) S.mulch[k] = -Math.floor(rnd(r) * 70);
for (const k of gm.lawnTiles) if (rnd(r) < 0.4) S.grass[k] = 1;
for (const k of gm.bedTiles) if (rnd(r) < 0.06) S.weeds[k] = 1;
}
const tulipDesignFor = (gm, bed, x, y, year) => WORLD.tulipDesign(bed, x, y, year);
export function attach(S) {
S.wardrobe = Array.isArray(S.wardrobe) ? S.wardrobe : [];
S.gear = Array.isArray(S.gear) ? S.gear : [];
S.sponsors = Array.isArray(S.sponsors) ? S.sponsors : [];
if (S.gear.includes('thermos')) S.maxEnergy = Math.max(S.maxEnergy || D.MAX_ENERGY, D.MAX_ENERGY + 15);
const gm = { S, world: null, nav: makeNav(), navVersion: 0, events: [] };
rebuildWorld(gm);
return gm;
}
export function rebuildWorld(gm) {
const w = gm.world = buildWorld(gm.S.seed);
gm.bmap = new Int16Array(W * H).fill(-1);
w.buildings.forEach((b, i) => { b.collY0 = WORLD.buildingCollY0(b); for (let y = b.collY0; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) gm.bmap[y * W + x] = i; });
gm.fixed = {};
for (const f of w.fixed) gm.fixed[key(f.x, f.y)] = f;
gm.markerMap = {}; gm.markerById = {};
for (const m of w.markers) { gm.markerMap[key(m.x, m.y)] = m; gm.markerById[m.id] = m; }
gm.bedMap = {}; gm.tulipTiles = [];
for (const b of w.beds) for (const [x, y] of b.tiles) if (w.g[y * W + x] === G.BED) { gm.bedMap[key(x, y)] = b; gm.tulipTiles.push(key(x, y)); }
gm.bedTiles = []; gm.lawnTiles = []; gm.pondTiles = []; gm.railTiles = [];
gm.zoneSize = new Array(ZONES.length).fill(0);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
const v = w.g[y * W + x], k = key(x, y);
if (v === G.BED) gm.bedTiles.push(k);
else if (v === G.LAWN) gm.lawnTiles.push(k);
else if (v === G.POND && !(w.pools && w.pools.has(k))) gm.pondTiles.push(k);
else if (v === G.RAIL) gm.railTiles.push(k);
if (!groundBlocks(v)) gm.zoneSize[w.zone[y * W + x]]++;
}
gm.zoneIdx = ZONE_INDEX;
gm.feeders = w.fixed.filter((f) => f.t === 'feeder');
indexObjs(gm);
gm.navVersion++;
gm.zcache = null;
gm.train = gm.train || { pos: 12.5, speed: 0.032, blocked: false, leaves: 0, whistleT: 0 };
}
export function trainPoint(pos) {
const p = ((pos % 20) + 20) % 20;
if (p < 6) return { x: 77.5 + p, y: 32.5, dx: 1, dy: 0 };
if (p < 10) return { x: 83.5, y: 32.5 + (p - 6), dx: 0, dy: 1 };
if (p < 16) return { x: 83.5 - (p - 10), y: 36.5, dx: -1, dy: 0 };
return { x: 77.5, y: 36.5 - (p - 16), dx: 0, dy: -1 };
}
const TRAIN_MAX = 0.032;
function tickTrain(gm) {
const S = gm.S, tr = gm.train;
if (!tr) return;
if (tr.whistleT > 0) tr.whistleT--;
const closed = cal.hours(S).mode === 'closed';
let leaves = 0;
for (const k of gm.railTiles) if (S.leaves[k]) leaves++;
tr.leaves = leaves;
const head = trainPoint(tr.pos), ahead = trainPoint(tr.pos + 0.7);
const hitLeaf = !!(S.leaves[key(Math.floor(head.x), Math.floor(head.y))] || S.leaves[key(Math.floor(ahead.x), Math.floor(ahead.y))]);
const want = closed ? 0 : (leaves === 0 ? TRAIN_MAX : (leaves >= 2 || hitLeaf ? 0 : TRAIN_MAX * 0.45));
if (tr.speed < want) tr.speed = Math.min(want, tr.speed + 0.0018);
else if (tr.speed > want) tr.speed = Math.max(want, tr.speed - 0.0025);
tr.pos = (tr.pos + tr.speed) % 20;
if (!closed && leaves > 0 && (tr.speed <= 0.001 || leaves >= 2 || hitLeaf)) tr.blocked = true;
if (!closed && leaves === 0 && tr.blocked) {
tr.blocked = false; tr.whistleT = 90;
emit(gm, 'sound', { id: 'whistle' });
toast(gm, 'The model train whistles and rolls back to life!', 'good');
for (const v of S.visitors) if (Math.hypot(v.x - 80.5, v.y - 35) < 8) { v.emote = '♥'; v.emoteT = 120; }
}
}
function indexObjs(gm) {
gm.bonsai = [];
for (const [k, o] of Object.entries(gm.S.objs || {})) if (o.t === 'plant' && o.k === 'bonsai') gm.bonsai.push(k);
}
const newYearStats = () => ({ tulipPct: null, lightsReady: false, lightsChecked: false, lightsPct: 0, weddings: 0, weddingsMissed: 0, ratingSum: 0, ratingDays: 0, orders: 0, ordersDone: 0 });
function toStart(gm) { const p = placeOf(gm, 'board'); gm.S.player.x = p.x + 0.5; gm.S.player.y = p.y + 0.9; gm.S.player.face = 'up'; }
export function tick(gm, input = {}) {
const S = gm.S;
S.tick++;
if (S.tick >= D.TICKS_PER_MIN) {
S.tick = 0; S.time++;
if (S.time >= D.DAY_END) { sleep(gm, { passOut: true }); return; }
minute(gm);
}
movePlayer(gm, input);
moveNpcs(gm);
crowd.crowdTick(gm);
tickTrain(gm);
}
function checkLightsOpening(gm) {
const S = gm.S;
if (S.ys.lightsChecked) return;
const c = disp.counts(gm, 'hl');
S.ys.lightsChecked = true;
S.ys.lightsPct = Math.round(c.ok / Math.max(1, c.total) * 100);
S.ys.lightsReady = c.ok >= c.total;
}
function minute(gm) {
const S = gm.S, w = S.wedding;
if (w && !w.checked && S.time >= w.at) {
if (w.setup) {
w.checked = true;
toast(gm, `A wedding is under way at ${w.name}. ♥`, 'good'); emit(gm, 'sound', { id: 'bells' });
} else {
const grace = weddingGrace(S);
if (!w.graceNotified) {
w.graceNotified = true;
toast(gm, `Guests are arriving at ${w.name}! You have ${grace} minutes to scramble the chairs out!`, 'warn');
}
if (S.time >= w.at + grace) {
w.checked = true;
S.ys.weddingsMissed++; S.rateBonus -= 6;
toast(gm, `The wedding at ${w.name} started without its chairs. Mariana is not happy.`, 'warn');
}
}
}
const h = cal.hours(S), d = cal.doy(S);
if (h.mode === 'lights' && d === D.yd('fa', 26) && S.time >= h.open && !S.ys.lightsChecked) {
checkLightsOpening(gm);
}
if (h.mode === 'lights' && S.time === h.open) {
if (d === D.yd('fa', 26)) {
S.flags = S.flags || {}; S.flags.openingCeremonyDay = S.day;
crowd.spawnOpeningCrowd(gm, 6);
emit(gm, 'sound', { id: 'bells' });
toast(gm, 'The Rose Tree chimes across the Great Lawn — Holiday Lights Opening Night is live!', 'quest');
} else {
toast(gm, 'The gates open for Holiday Lights.', 'good');
}
}
if (h.mode === 'lights' && d === D.yd('fa', 26) && S.time === 1095 && (!S.flags || S.flags.openingFaultDay !== S.day)) {
const c = disp.counts(gm, 'hl');
if (c.ok >= 10 && c.dark === 0) {
const litHl = gm.world.markers.filter((m) => m.show === 'hl' && S.disp[m.id]?.st === 'ok');
if (litHl.length) {
const rf = stream(S.seed, 'openingFault', S.day);
const m = litHl[Math.floor(rnd(rf) * litHl.length)];
S.disp[m.id].st = 'dark';
S.flags = S.flags || {}; S.flags.openingFaultDay = S.day;
if (!S.orders.some((o) => o.type === 'repair' && !o.done)) {
S.orders.push({ id: 'repair:opening', type: 'repair', zone: null, n: 1, prog: 0, done: false, pay: D.ORDER_TYPES.repair.pay, title: 'Opening Night: fix the dark Holiday Lights strand', unit: D.ORDER_TYPES.repair.unit, bonus: true });
}
toast(gm, 'Dale radios: a strand just tripped on Opening Night! Grab your light reel for a Fuse-Box Rescue!', 'warn');
}
}
}
if (h.mode === 'day' && S.time === h.open) toast(gm, 'The gates are open. Visitors are coming in.');
if (h.mode !== 'closed' && S.time === h.close) toast(gm, 'The garden is closing for the day. Clock out at the barn or by Field Radio (Menu).');
}
function movePlayer(gm, input) {
const S = gm.S, p = S.player;
let mx = input.mx || 0, my = input.my || 0;
if ((mx || my) && S.autoPath) { S.autoPath = null; S.autoAct = null; }
if (!mx && !my && S.autoPath && S.autoPath.length) {
const n = S.autoPath[0];
const dx = n.x + 0.5 - p.x, dy = n.y + 0.9 - p.y;
if (Math.abs(dx) < 0.08 && Math.abs(dy) < 0.08) {
S.autoPath.shift();
if (!S.autoPath.length) {
S.autoPath = null;
if (S.autoFace) { p.face = S.autoFace; S.autoFace = null; }
if (S.autoAct) { const at = S.autoAct; S.autoAct = null; emit(gm, 'autoAct', { at }); }
}
}
else { mx = Math.abs(dx) > 0.04 ? Math.sign(dx) : 0; my = Math.abs(dy) > 0.04 ? Math.sign(dy) : 0; if (Math.abs(dx) > 0.04 && Math.abs(dy) > 0.04) my = 0; }
}
if (!mx && !my) { p.moving = false; return; }
const len = Math.hypot(mx, my);
const here = ground(gm, Math.floor(p.x), Math.floor(p.y - 0.1));
let sp = walkSpeed(S, here);
if (S.autoPath) sp = Math.min(sp, Math.max(Math.abs((S.autoPath[0]?.x ?? 0) + 0.5 - p.x), Math.abs((S.autoPath[0]?.y ?? 0) + 0.9 - p.y), 0.02));
const vx = mx / len * sp, vy = my / len * sp;
if (Math.abs(mx) > Math.abs(my) + 0.01) p.face = mx > 0 ? 'right' : 'left';
else if (my) p.face = my > 0 ? 'down' : 'up';
else p.face = mx > 0 ? 'right' : 'left';
const hw = 0.28, top = 0.2;
const free = (x, y) => {
const xl = Math.floor(x - hw), xr = Math.floor(x + hw), yt = Math.floor(y - top), yb = Math.floor(y - 0.01);
if (blocked(gm, xl, yt) || blocked(gm, xr, yt) || blocked(gm, xl, yb) || blocked(gm, xr, yb)) return false;
return !C.railBlocks(gm, xl, yt, xl, yb) && !C.railBlocks(gm, xr, yt, xr, yb) && !C.railBlocks(gm, xl, yt, xr, yt) && !C.railBlocks(gm, xl, yb, xr, yb);
};
const stepXFree = (x0, x1, y) => {
if (!free(x1, y)) return false;
const yt = Math.floor(y - top), yb = Math.floor(y - 0.01), a = Math.floor(x0), b = Math.floor(x1);
return !C.railBlocks(gm, a, yt, b, yt) && !C.railBlocks(gm, a, yb, b, yb);
};
const stepYFree = (x, y0, y1) => {
if (!free(x, y1)) return false;
const xl = Math.floor(x - hw), xr = Math.floor(x + hw), a = Math.floor(y0 - 0.1), b = Math.floor(y1 - 0.1);
return !C.railBlocks(gm, xl, a, xl, b) && !C.railBlocks(gm, xr, a, xr, b);
};
if (stepXFree(p.x, p.x + vx, p.y)) p.x += vx;
if (stepYFree(p.x, p.y, p.y + vy)) p.y += vy;
p.x = Math.max(0.3, Math.min(W - 0.3, p.x)); p.y = Math.max(1.2, Math.min(H - 0.01, p.y));
p.moving = true; p.walk = (p.walk + 1) % 10000;
}
export function npcPlaceNow(S, id) {
const p = D.PEOPLE[id];
let place = p.sched[0][1];
for (const [t, pl] of p.sched) if (S.time >= t) place = pl;
const h = cal.hours(S);
if (id === 'dale' && h.mode === 'lights' && S.time >= 960 && S.time < 1320) place = 'lawnEast';
if (id === 'tomas' && h.mode === 'closed') place = 'staffLot';
if (id === 'opal' && h.mode !== 'day') place = h.mode === 'lights' && S.time >= 990 && S.time < 1290 ? 'welcomeFront' : 'staffLot';
if (id === 'mariana' && S.wedding && S.time >= 600 && S.time < S.wedding.at + 120) place = S.wedding.venue + 'Venue';
return place;
}
function spotFor(gm, id, place) {
const base = placeOf(gm, place);
if (place === D.PEOPLE[id].home) return base;
const cast = Object.keys(gm.S.npcs), i = cast.indexOf(id);
for (const dx of [[0, 1, -1][i % 3], 0]) { const x = base.x + dx; if (!blocked(gm, x, base.y)) return { x, y: base.y }; }
return base;
}
function moveNpcs(gm) {
const S = gm.S;
const blk = (x, y) => blocked(gm, x, y);
for (const [id, n] of Object.entries(S.npcs)) {
const want = npcPlaceNow(S, id);
if (want !== n.place || (!n.path && n.placeArrived !== want)) {
n.place = want; n.placeArrived = null;
const to = spotFor(gm, id, want);
const sx = Math.floor(n.x), sy = Math.floor(n.y - 0.1);
n.path = findPath(gm.nav, gm.navVersion, W, H, blk, sx, sy, to.x, to.y, (ax, ay, bx, by) => C.railBlocks(gm, ax, ay, bx, by));
n.path = n.path ? n.path.slice() : null;
n.hidden = false;
if (!n.path) { n.x = to.x + 0.5; n.y = to.y + 0.9; n.placeArrived = want; }
}
if (n.path && n.path.length) {
const t = n.path[0];
const dx = t.x + 0.5 - n.x, dy = t.y + 0.9 - n.y, d = Math.hypot(dx, dy);
if (d <= NPC_SPEED) { n.x = t.x + 0.5; n.y = t.y + 0.9; n.path.shift(); }
else { n.x += dx / d * NPC_SPEED; n.y += dy / d * NPC_SPEED; n.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); }
n.moving = true;
if (!n.path.length) { n.path = null; n.placeArrived = n.place; n.moving = false; n.face = 'down'; }
} else n.moving = false;
n.hidden = n.place === D.PEOPLE[id].home && !n.path;
}
}
export function npcAt(gm, x, y) {
for (const [id, n] of Object.entries(gm.S.npcs)) {
if (n.hidden) continue;
if (Math.abs(n.x - (x + 0.5)) < 0.75 && Math.abs(n.y - 0.5 - (y + 0.5)) < 0.8) return id;
}
return null;
}
const rec = (gm) => (type, zone, n) => orders.record(gm, type, zone, n);
export function use(gm, at) {
const t = at || target(gm);
const npc = npcAt(gm, t.x, t.y);
if (npc) return { talk: npc };
const bird = crowd.peafowlAt(gm, t.x, t.y);
if (bird) return birdMeet(gm, bird);
const r = interactAt(gm, t.x, t.y, true);
if (r) return r;
return useItemAt(gm, t.x, t.y);
}
export function interactAt(gm, x, y, viaUse = false) {
const S = gm.S;
const bi = x >= 0 && y >= 0 && x < W && y < H ? gm.bmap[y * W + x] : -1;
if (bi >= 0) {
const b = gm.world.buildings[bi];
if (!canTriggerBuilding(gm, b, x, y)) return null;
switch (b.id) {
case 'barn': return { board: true };
case 'greenhouse': return { supplies: true };
case 'storage': return { storage: true };
case 'cafe': if (!cal.shopOpen(S, 'cafe')) { toast(gm, 'The Chipmunk Café grill is open 10 AM to 3 PM (and evenings during Holiday Lights).'); return { done: true }; } return { shop: 'cafe' };
case 'welcome': if (!cal.shopOpen(S, 'gift')) { toast(gm, 'The GardenShop is closed right now.'); return { done: true }; } return { shop: 'gift' };
case 'chapel': return { sign: 'chapel' };
case 'pavilion': return { sign: 'pavilion' };
case 'treehouse': return { sign: 'children' };
case 'carillon': return { sign: 'chapel' };
default: toast(gm, { brides: 'Millsap Bride\'s Hall.', grooms: 'Evans Groom\'s Quarters.', restroom: 'Restrooms.' }[b.id] || 'A building.'); return { done: true };
}
}
const pl = S.player, px = Math.floor(pl.x), py = Math.floor(pl.y - 0.1);
const f = gm.fixed[key(x, y)] || (gm.fixed[key(px, py)]?.t === 'pergola' ? gm.fixed[key(px, py)] : null);
if (f) {
const sel = selected(S);
if (f.t === 'sign') return { sign: f.k };
if (f.t === 'feeder') {
const fk = key(f.x, f.y);
if (S.feederFilled && S.feederFilled[fk] === S.day) { toast(gm, 'This feeder was already filled today. Chickadees and titmice are busy at it.'); return { done: true }; }
if (count(S, 'seed')) return fillFeeder(gm, f);
toast(gm, S.day - S.feedersDay < 5 ? 'The feeder is full. Chickadees and titmice are busy at it.' : 'This feeder is nearly empty. Bring bird seed from the greenhouse.');
return { done: true };
}
if (f.t === 'fairy') { if (count(S, 'decor')) return fairyDecor(gm); toast(gm, 'The Fairy Village: tiny houses tucked among the roots. The decor changes with the seasons.'); return { done: true }; }
if (f.t === 'venue') return venueUse(gm, f, sel);
if (f.t === 'pergola') {
toast(gm, {
sp: 'Dooley Pergola: fresh green vines weave across the overhead beams, filtering the spring sun.',
su: 'Dooley Pergola: thick overhead vines cast cool dappled shade over the lawn.',
fa: 'Dooley Pergola: russet and gold leaves drift from the overhead trellis.',
wi: 'Dooley Pergola: bare woven vines trace the timber beams against the winter sky.',
}[cal.season(S)]);
return { done: true };
}
if (f.t === 'falls') { toast(gm, 'The waterfall.'); return { done: true }; }
if (f.t === 'bench') return benchRest(gm, f);
}
const m = gm.markerMap[key(x, y)];
if (m && m.item === 'hl:cocoa') {
const st = S.disp[m.id], h = cal.hours(S);
if (st && st.st === 'ok' && h.mode === 'lights' && S.time >= 1020 && S.time < 1290) return cocoaStandUse(gm);
if (!viaUse && st && st.st === 'ok' && h.mode === 'lights') { toast(gm, 'The hot chocolate stand pours once Holiday Lights opens at 5:00 PM.'); return { done: true }; }
}
return null;
}
export function hasTomasComp(S) {
const n = S.npcs && S.npcs.tomas;
return !!n && hearts(n.pts) >= 3 && (!S.flags || S.flags.tomasCompDay !== S.day);
}
function cocoaStandUse(gm) {
const S = gm.S, comp = hasTomasComp(S), price = comp ? 0 : 4;
if (S.money < price) { toast(gm, 'Hot chocolate is $4 — not enough money.', 'warn'); sound(gm, 'nope'); return { done: true }; }
const mark = () => { if (comp) { S.flags = S.flags || {}; S.flags.tomasCompDay = S.day; } };
if (S.energy < S.maxEnergy) {
S.money -= price; mark(); S.energy = Math.min(S.maxEnergy, S.energy + D.ITEMS.cocoa.energy);
sound(gm, 'eat'); toast(gm, comp ? `Hot chocolate on the house from Tomás! +${D.ITEMS.cocoa.energy} energy.` : `Hot chocolate at the stand (-$${price}). +${D.ITEMS.cocoa.energy} energy.`, 'good');
return { done: true };
}
if (addItem(S, 'cocoa', 1) === 0) {
S.money -= price; mark(); sound(gm, 'coin'); toast(gm, comp ? 'Hot chocolate to go — on the house from Tomás!' : `Picked up a hot chocolate to go (-$${price}).`, 'good');
return { done: true };
}
toast(gm, 'You\'re already rested and your pack is full.', 'warn');
return { done: true };
}
function reelHasJob(gm, m) {
const S = gm.S, d = cal.doy(S), ph = disp.phase(m.show, d), st = S.disp[m.id];
if (ph === 'strike' && st) return true;
if (m.wrap && !st && disp.canInstall(S, m.show, d)) return true;
return !!(st && (st.st === 'set' || st.st === 'dark'));
}
function smartAutoTool(gm, x, y, record) {
if (gm.smartAuto === false) return null;
const S = gm.S, k = key(x, y), d = cal.doy(S), g = ground(gm, x, y), o = S.objs[k], m = gm.markerMap[k];
if (S.litter[k] && count(S, 'grabber')) return garden.careAt(gm, x, y, 'grabber', record);
if (m && (m.show === 'hl' || m.show === 'fall') && reelHasJob(gm, m) && count(S, 'reel')) return disp.reelOn(gm, m, record);
if (S.weeds[k] && count(S, 'trowel')) return garden.careAt(gm, x, y, 'trowel', record);
if (S.leaves[k] && count(S, 'rake')) return garden.careAt(gm, x, y, 'rake', record);
if (o && (o.t === 'limb' || (o.t === 'plant' && o.k === 'privet')) && count(S, 'saw')) return garden.careAt(gm, x, y, 'saw', record);
const b = S.beds[k], L = garden.bedLook(S, b, d);
if (L && (L.stage === 'spent' || L.stage === 'tired' || L.stage === 'burnt') && count(S, 'trowel')) {
return garden.careAt(gm, x, y, 'trowel', record);
}
const thirstyPlant = o && o.t === 'plant' && D.PLANTS[o.k] && D.PLANTS[o.k].thirsty && !S.watered[k];
const thirstyAnnual = b && b.p === 'annual' && !S.watered[k];
const needRefill = isWater(g) && S.can < D.CAN_CAP[S.tier || 1];
if ((thirstyPlant || thirstyAnnual || needRefill) && count(S, 'can')) return garden.careAt(gm, x, y, 'can', record);
if (o && (o.t === 'plant' || (o.t === 'tree' && o.k === 'jmaple')) && garden.needsPrune(o, d, cal.yearNo(S)) && count(S, 'pruners')) {
return garden.careAt(gm, x, y, 'pruners', record);
}
if (g === G.LAWN && S.grass[k] && count(S, 'mower')) return garden.careAt(gm, x, y, 'mower', record);
return null;
}
function inPackOffHotbar(S, id) { return S.inv.slice(C.HOTBAR).some((it) => it && it.id === id); }
function inHotbar(S, id) { return S.inv.slice(0, C.HOTBAR).some((it) => it && it.id === id); }
function coachTile(gm, x, y) {
const S = gm.S, k = key(x, y), d = cal.doy(S), g = ground(gm, x, y), o = S.objs[k], m = gm.markerMap[k], bed = gm.bedMap[k];
const tulipWindow = D.inEvent('tulipPlanting', d);
if (tulipWindow && S.beds[k] && S.beds[k].p === 'tulip') {
toast(gm, 'Select the trowel to lift these tulip bulbs.');
return true;
}
if (m && !S.disp[m.id] && !m.wrap && disp.canInstall(S, m.show, d)) {
if (inPackOffHotbar(S, m.item)) toast(gm, `${D.itemName(m.item)} is in your Pack — press I or tap Pack to move to hotbar.`);
else if (inHotbar(S, m.item)) toast(gm, `Select ${D.itemName(m.item)} on your hotbar to place it here.`);
else toast(gm, `This spot needs a ${D.itemName(m.item).toLowerCase()} from Lights Storage.`);
return true;
}
if (tulipWindow && bed && !S.beds[k]) {
const want = tulipDesignFor(gm, bed, x, y, cal.yearNo(S)), wb = D.TULIP_BADGES[want], bulbId = 'bulb:' + want;
if (wb) {
if (inPackOffHotbar(S, bulbId)) toast(gm, `${wb.name} (${wb.code}) tulip bulbs are in your Pack — press I to move to hotbar.`);
else if (inHotbar(S, bulbId)) toast(gm, `Select ${wb.name} (${wb.code}) tulip bulbs on your hotbar to plant here.`);
else toast(gm, `Design calls for ${wb.name} (${wb.code}) tulip bulbs from the greenhouse.`);
return true;
}
}
if (S.freezeTonight && S.beds[k] && S.beds[k].p === 'tulip' && !S.covered[k]) {
if (inPackOffHotbar(S, 'cloth')) toast(gm, 'Frost cloth is in your Pack — press I to move it to the hotbar.');
else if (inHotbar(S, 'cloth')) toast(gm, 'Select frost cloth on your hotbar to cover this tulip bed.');
else toast(gm, 'Needs frost cloth from the Greenhouse to cover this tulip bed.');
return true;
}
if (D.inWindow([D.yd('sp', 15), D.yd('su', 20)], d) && bed && !S.beds[k]) {
if (inPackOffHotbar(S, 'annuals')) toast(gm, 'Summer annuals are in your Pack — press I to move them to the hotbar.');
else if (inHotbar(S, 'annuals')) toast(gm, 'Select summer annuals on your hotbar to plant here.');
else toast(gm, 'Needs summer annuals from the Greenhouse to plant here.');
return true;
}
if (g === G.BED && cal.season(S) !== 'wi' && (S.day - (S.mulch[k] ?? -999) > 60)) {
if (inPackOffHotbar(S, 'straw')) toast(gm, 'Pine straw is in your Pack — press I or tap Pack to move to hotbar.');
else if (inHotbar(S, 'straw')) toast(gm, 'Select pine straw on your hotbar to mulch this bed.');
else toast(gm, 'Needs pine straw from the Greenhouse to mulch this bed.');
return true;
}
if (m && (m.show === 'hl' || m.show === 'fall') && reelHasJob(gm, m)) { toast(gm, 'Needs the light reel on Holiday Lights markers.'); return true; }
const hint = garden.hintAt(gm, x, y);
if (hint) { toast(gm, hint); return true; }
return false;
}
export function isActionableAt(gm, x, y) {
if (x < 0 || y < 0 || x >= W || y >= H) return false;
const S = gm.S, k = key(x, y), d = cal.doy(S), g = ground(gm, x, y), o = S.objs[k], m = gm.markerMap[k];
const bi = gm.bmap[y * W + x];
if (npcAt(gm, x, y) || crowd.peafowlAt(gm, x, y) || (bi >= 0 && canTriggerBuilding(gm, gm.world.buildings[bi], x, y)) || gm.fixed[k]) return true;
if (m && (reelHasJob(gm, m) || (!S.disp[m.id] && !m.wrap && disp.canInstall(S, m.show, d)) || (m.item === 'hl:cocoa' && S.disp[m.id]?.st === 'ok' && cal.hours(S).mode === 'lights' && S.time >= 1020 && S.time < 1290))) return true;
if (S.litter[k] || S.weeds[k] || S.leaves[k] || (g === G.LAWN && S.grass[k])) return true;
if (o && (o.t === 'limb' || (o.t === 'plant' && (o.k === 'privet' || (D.PLANTS[o.k]?.thirsty && !S.watered[k]) || garden.needsPrune(o, d, cal.yearNo(S)))) || (o.t === 'tree' && o.k === 'jmaple' && garden.needsPrune(o, d, cal.yearNo(S))))) return true;
const b = S.beds[k], L = garden.bedLook(S, b, d), sel = selected(S);
if (L && (L.stage === 'spent' || L.stage === 'tired' || L.stage === 'burnt')) return true;
if (b && b.p === 'annual' && !S.watered[k]) return true;
if (isWater(g) && S.can < D.CAN_CAP[S.tier || 1] && (gm.smartAuto !== false || (sel && sel.id === 'can'))) return true;
if (sel && D.ITEMS[sel.id]?.kind === 'material') {
if (sel.id === 'straw' && g === G.BED) return true;
if ((sel.id.startsWith('bulb:') || sel.id === 'annuals') && gm.bedMap[k]) return true;
if (sel.id === 'cloth' && b && b.p === 'tulip' && !S.covered[k]) return true;
}
if (sel && sel.id === 'trowel' && b && b.p === 'tulip' && D.inEvent('tulipPlanting', d)) return true;
return false;
}
export function useItemAt(gm, x, y) {
const S = gm.S, k = key(x, y), g = ground(gm, x, y);
const sel = selected(S);
const m = gm.markerMap[k];
const record = rec(gm);
if (!sel) {
const auto = smartAutoTool(gm, x, y, record);
if (auto) return auto;
coachTile(gm, x, y);
return { none: true };
}
const def = D.ITEMS[sel.id];
if (def.kind === 'tool') {
if (sel.id === 'reel') {
if (m && (m.show === 'hl' || m.show === 'fall')) {
const rr = disp.reelOn(gm, m, record);
if (rr) return rr;
}
const auto = smartAutoTool(gm, x, y, record);
if (auto) return auto;
if (!coachTile(gm, x, y)) toast(gm, 'The light reel works on Holiday Lights pieces and the trees marked for wrapping.');
return { none: true };
}
const r = garden.careAt(gm, x, y, sel.id, record);
if (r) return r;
const auto = smartAutoTool(gm, x, y, record);
if (auto) return auto;
coachTile(gm, x, y);
return { none: true };
}
if (def.kind === 'display') {
if (m) return consume(gm, sel.id, disp.placePiece(gm, m, sel.id, record));
const auto = smartAutoTool(gm, x, y, record);
if (auto) return auto;
toast(gm, 'Display pieces go on their marked spots (look for the stakes).');
return { none: true };
}
if (def.kind === 'material') {
if (['straw', 'annuals', 'cloth'].includes(sel.id) || sel.id.startsWith('bulb:')) {
if (gm.smartAuto !== false && (sel.id.startsWith('bulb:') || sel.id === 'annuals') && gm.bedMap[k] && !S.beds[k]) {
if (S.weeds[k] && count(S, 'trowel')) return garden.careAt(gm, x, y, 'trowel', record);
if (S.leaves[k] && count(S, 'rake')) return garden.careAt(gm, x, y, 'rake', record);
}
const onValidTarget = (sel.id === 'straw' && g === G.BED)
|| ((sel.id.startsWith('bulb:') || sel.id === 'annuals') && !!gm.bedMap[k])
|| (sel.id === 'cloth' && !!(S.beds[k] && S.beds[k].p === 'tulip'));
if (!onValidTarget) {
const auto = smartAutoTool(gm, x, y, record);
if (auto) return auto;
}
return consume(gm, sel.id, garden.materialAt(gm, x, y, sel.id, record));
}
const auto = smartAutoTool(gm, x, y, record);
if (auto) return auto;
toast(gm, { seed: 'Fill the feeders on the Birdsong Trail.', decor: 'This goes in the Fairy Village by the Treehouse.', kit: 'Set this up at today\'s wedding spot.' }[sel.id] || 'Nothing to do with that here.');
return { none: true };
}
if (def.kind === 'food') return { eat: sel.id };
if (def.kind === 'wear') {
S.wardrobe = S.wardrobe || [];
if (!S.wardrobe.includes(sel.id)) S.wardrobe.push(sel.id);
removeItem(S, sel.id, 1);
S.player.hat = def.hat; S.player.hatColor = def.hatColor;
toast(gm, `You put on the ${def.name.toLowerCase()} (saved in Wardrobe).`);
return { done: true };
}
return { none: true };
}
function consume(gm, id, r) {
if (!r || !r.used) return r || { none: true };
removeItem(gm.S, id, 1);
sound(gm, 'place');
return { done: true, fx: r.fx };
}
function fillFeeder(gm, f) {
const S = gm.S;
S.feederFilled = S.feederFilled || {};
const fk = key(f.x, f.y);
if (S.feederFilled[fk] === S.day) {
toast(gm, 'This feeder was already filled today.');
return { done: true };
}
if (!count(S, 'seed')) return { none: true };
removeItem(S, 'seed', 1);
S.feederFilled[fk] = S.day;
orders.record(gm, 'feeders', 'hixson', 1);
if (gm.feeders.every((x) => S.feederFilled[key(x.x, x.y)] === S.day)) S.feedersDay = S.day;
sound(gm, 'pickup'); toast(gm, 'Feeder filled.');
return { done: true };
}
function fairyDecor(gm) {
const S = gm.S, sea = cal.season(S);
if (S.fairy === sea + cal.yearNo(S)) { toast(gm, 'The Fairy Village already has this season\'s decor.'); return { done: true }; }
removeItem(S, 'decor', 1); S.fairy = sea + cal.yearNo(S);
orders.record(gm, 'fairy', 'children', 1);
toast(gm, { sp: 'Tiny tulips and a ribbon maypole.', su: 'Paper lanterns and a little lemonade stand.', fa: 'Acorn-cap pumpkins and a scarecrow the size of your thumb.', wi: 'Moss wreaths and a string of the smallest lights.' }[sea], 'good');
sound(gm, 'craft');
return { done: true };
}
function benchRest(gm, f) {
const S = gm.S;
S.flags = S.flags || {};
const atPerry = zoneAt(gm, f.x, f.y).id === 'perry';
const view = atPerry
? 'Lake Hamilton stretches west below the flagstone terrace.'
: 'A quiet pause on the cedar bench beneath the pines.';
if (S.flags.benchRestDay === S.day) {
toast(gm, `${view} (Already rested on a bench today.)`);
return { done: true };
}
if (S.energy >= S.maxEnergy) {
toast(gm, `${view} Already at full energy.`);
return { done: true };
}
S.flags.benchRestDay = S.day;
const before = S.energy;
S.energy = Math.min(S.maxEnergy, S.energy + 5);
const gained = Math.round(S.energy - before);
sound(gm, 'bird');
toast(gm, `${view} +${gained} energy.`, 'good');
return { done: true };
}
function venueUse(gm, f, sel) {
const S = gm.S, w = S.wedding;
const names = { chapel: 'Anthony Chapel', pergola: 'Dooley Pergola', koi: 'Koi Pond Meadow' };
if (!w || w.venue !== f.k) { toast(gm, `${names[f.k]}: a wedding site. ${w ? `Today's wedding is at ${w.name}.` : 'No wedding here today.'}`); return { done: true }; }
if (!w.setup) {
if (!count(S, 'kit')) { toast(gm, 'Bring the wedding kit from the greenhouse.'); return { done: true }; }
removeItem(S, 'kit', 1); w.setup = true;
const grace = weddingGrace(S);
const onTime = S.time < w.at;
const rescued = !onTime && !w.checked && S.time < w.at + grace;
if (rescued) {
w.rescued = true; w.checked = true;
const wo = S.orders.find((o) => o.type === 'wedding' && !o.done);
if (wo) wo.pay = Math.round(wo.pay / 2);
orders.record(gm, 'wedding', null, 1);
S.rateBonus -= 1;
emit(gm, 'sound', { id: 'bells' });
} else {
orders.record(gm, 'wedding', null, 1);
}
if (!S.orders.some((o) => o.type === 'unwed')) {
S.orders.push({ id: 'unwed:' + w.venue, type: 'unwed', zone: null, n: 1, prog: 0, done: false, pay: D.ORDER_TYPES.unwed.pay, title: `Strike the wedding setup at ${w.name} (after ${cal.clockOf(w.at + 120)})`, unit: D.ORDER_TYPES.unwed.unit, venue: w.venue, bonus: true });
}
toast(gm, onTime ? 'Chairs out, arch up, aisle runner down. Ready for the couple.' : rescued ? 'Just in Time! Chairs out as guests arrive — Mariana breathes a sigh of relief. (Half bonus)' : 'Set up, but late.', onTime || rescued ? 'good' : 'warn');
sound(gm, 'place');
return { done: true };
}
if (S.time < w.at + 120) { toast(gm, 'The ceremony is still to come or under way. Strike it after.'); return { done: true }; }
if (!w.struck) { w.struck = true; orders.record(gm, 'unwed', null, 1); toast(gm, 'Wedding setup struck and returned to the greenhouse.', 'good'); sound(gm, 'pickup'); return { done: true }; }
toast(gm, 'All packed up.');
return { done: true };
}
function birdMeet(gm, b) {
const S = gm.S;
if (S.peafowlInBeds[b.id]) {
S.peafowlInBeds[b.id] = false;
S.daystats.peafowl = (S.daystats.peafowl || 0) + 1;
const shooOrder = S.orders.find((o) => o.type === 'peafowl' && o.bird === b.id && !o.done);
const swift = !shooOrder || shooOrder.spawnedAt == null || (S.time - shooOrder.spawnedAt) <= 30;
for (const o of S.orders) if (o.type === 'peafowl' && o.bird === b.id && !o.done) { o.prog = 1; o.done = true; S.money += o.pay; toast(gm, `Order done: ${o.title} (+$${o.pay})`, 'quest'); }
const nearV = b.id === 'george' && swift ? S.visitors.filter((v) => Math.hypot(v.x - b.x, v.y - b.y) < 8) : [];
if (nearV.length) {
const bx = Math.floor(b.x), by = Math.floor(b.y - 0.1);
let hop = null;
for (let r = 1; r <= 3 && !hop; r++) {
for (const [dx, dy] of [[0, -r], [0, r], [-r, 0], [r, 0], [r, -r], [-r, -r], [r, r], [-r, r]]) {
const nx = bx + dx, ny = by + dy, nk = key(nx, ny);
if (!blocked(gm, nx, ny) && !isWater(ground(gm, nx, ny)) && !(S.beds[nk] && S.beds[nk].p === 'tulip')) { hop = [nx, ny]; break; }
}
}
if (hop) { b.x = hop[0] + 0.5; b.y = hop[1] + 0.9; }
b.mode = 'fan'; b.t = 120; b.flee = false;
S.daystats.photoOp = (S.daystats.photoOp || 0) + 1;
for (const v of nearV) { v.photoBonus = Math.min(8, (v.photoBonus || 0) + 8); v.emote = '♥'; v.emoteT = 140; }
toast(gm, 'George hops onto the path and fans his tail for the visitors — instant photo-op! (+8 satisfaction)', 'good');
} else {
b.flee = true;
toast(gm, b.id === 'george' ? 'George gives you a long look and stalks off toward the café.' : 'The peahen hurries off, unbothered.');
}
emit(gm, 'sound', { id: 'peacock' });
return { done: true };
}
if (S.flags['admire' + b.id] !== S.day) { S.flags['admire' + b.id] = S.day; S.energy = Math.min(S.maxEnergy, S.energy + 4); }
if (b.id === 'george' && !S.almanac.includes('g-george')) return { card: { kicker: 'The garden', title: 'George the peacock', paras: ['George eyes you, then your pockets, then fans his tail for nobody in particular.'], facts: ['g-george'] } };
toast(gm, b.sex === 'm' ? (b.mode === 'fan' ? 'George fans his tail: a shimmering wall of eyes.' : 'George struts past, very pleased with himself.') : 'A peahen pecks at the gravel, ignoring you completely.');
return { done: true };
}
export function eat(gm, id) {
const S = gm.S, def = D.ITEMS[id];
if (!def || !def.energy || !count(S, id)) return false;
if (S.energy >= S.maxEnergy) { toast(gm, 'You\'re not hungry.'); return false; }
removeItem(S, id, 1);
S.energy = Math.min(S.maxEnergy, S.energy + def.energy);
sound(gm, 'eat'); toast(gm, `${def.name}. +${def.energy} energy.`);
return true;
}
export function supplyList(gm) {
const S = gm.S, d = cal.doy(S), out = [];
out.push({ id: 'straw', max: 20, note: 'Mulch for the beds' });
if (D.inWindow([D.yd('wi', 1), D.yd('wi', 19)], d)) for (const c of Object.keys(D.TULIP_COLORS)) out.push({ id: 'bulb:' + c, max: 20, note: 'Planting season' });
if (D.inWindow([D.yd('sp', 15), D.yd('su', 20)], d)) out.push({ id: 'annuals', max: 20, note: 'Summer color' });
if (S.freezeTonight || S.orders.some((o) => o.type === 'cover' && !o.done)) out.push({ id: 'cloth', max: 6, note: 'Freeze tonight (1 cloth per tulip bed)' });
out.push({ id: 'seed', max: 4, note: 'Birdsong Trail feeders' });
if (S.fairy !== cal.season(S) + cal.yearNo(S)) out.push({ id: 'decor', max: 1, note: 'This season\'s Fairy Village decor' });
if (S.wedding && !S.wedding.setup && !count(S, 'kit')) out.push({ id: 'kit', max: 1, note: `Today: ${S.wedding.name}` });
return out;
}
function hintOffHotbar(gm, ids) {
const S = gm.S;
S.flags = S.flags || {};
if (S.flags.packHintSeen) return;
const landedInPack = ids.some((id) => {
const idx = S.inv.findIndex((it) => it && it.id === id);
return idx >= C.HOTBAR;
});
if (landedInPack) {
S.flags.packHintSeen = true;
toast(gm, 'Added to Pack — press I or tap Pack to move to hotbar.');
}
}
export function takeSupply(gm, id, n) {
const S = gm.S, e = supplyList(gm).find((x) => x.id === id);
if (!e) return false;
const k = Math.max(0, Math.min(n, e.max - count(S, id)));
if (!k) { toast(gm, 'You have plenty of that.'); return false; }
const left = addItem(S, id, k);
if (left === k) { toast(gm, 'Your pack is full.', 'warn'); return false; }
sound(gm, 'pickup');
hintOffHotbar(gm, [id]);
return true;
}
export function returnSupplies(gm) {
const S = gm.S; let n = 0;
for (let i = 0; i < S.inv.length; i++) {
const it = S.inv[i];
if (it && D.ITEMS[it.id] && D.ITEMS[it.id].kind === 'material') { n += it.n; S.inv[i] = null; }
}
toast(gm, n ? `Returned ${n} unused supply item${n > 1 ? 's' : ''} to the greenhouse.` : 'No unused supplies in your pack to return.', n ? 'good' : 'info');
if (n) sound(gm, 'pickup');
return n;
}
export function storageTake(gm) {
const info = { blocked: 0 };
const n = disp.takeFromStorage(gm, info);
if (n === 0 && info.blocked > 0) {
toast(gm, 'Your pack is full. Return unused supplies at the greenhouse or put pieces away first.', 'warn');
sound(gm, 'nope');
return 0;
}
if (n > 0 && info.blocked > 0) toast(gm, `Loaded ${n} display piece${n > 1 ? 's' : ''}; pack is full — clear space for the rest.`, 'warn');
else toast(gm, n ? `Loaded ${n} display piece${n > 1 ? 's' : ''}. Place them on their marked stakes.` : 'Nothing to take out right now.', n ? 'good' : 'info');
if (n) {
sound(gm, 'pickup');
const dispIds = gm.S.inv.filter((it) => it && D.ITEMS[it.id] && D.ITEMS[it.id].kind === 'display').map((it) => it.id);
hintOffHotbar(gm, dispIds);
}
return n;
}
export function storageReturn(gm) {
const n = disp.returnToStorage(gm);
toast(gm, n ? `Stored ${n} piece${n > 1 ? 's' : ''}.` : 'No display pieces to put away.');
return n;
}
export function wearHat(gm, id) {
const S = gm.S, def = D.ITEMS[id];
if (!def || def.kind !== 'wear') return false;
S.wardrobe = S.wardrobe || [];
if (!S.wardrobe.includes(id)) return false;
S.player.hat = def.hat; S.player.hatColor = def.hatColor;
toast(gm, `You put on the ${def.name.toLowerCase()}.`);
return true;
}
export function shopList(S, id) {
const list = D.SHOPS[id].stock.map(([item, price]) => ({ id: item, price }));
if (id === 'cafe' && (D.inEvent('lights', cal.doy(S)) || cal.season(S) === 'wi')) list.push({ id: 'cocoa', price: 4 });
return list;
}
export function buyGear(gm, id) {
const S = gm.S, g = D.GEAR[id];
if (!g) return false;
if (!cal.shopOpen(S, 'gift')) { toast(gm, 'Closed right now.'); return false; }
S.gear = Array.isArray(S.gear) ? S.gear : [];
if (S.gear.includes(id)) { toast(gm, `You already own ${g.name}.`); return false; }
if (S.gear.length >= 3) { toast(gm, 'Personal grounds gear is already complete.'); return false; }
if (S.money < g.price) { toast(gm, 'Not enough money.', 'warn'); sound(gm, 'nope'); return false; }
S.money -= g.price; S.gear.push(id);
if (id === 'thermos') { S.maxEnergy = D.MAX_ENERGY + 15; S.energy = Math.min(S.maxEnergy, S.energy + 15); }
sound(gm, 'coin'); toast(gm, `Equipped ${g.name} (Personal Gear).`, 'good');
return true;
}
export function buySponsor(gm, id) {
const S = gm.S, sp = D.SPONSORSHIPS[id];
if (!sp) return false;
if (!cal.shopOpen(S, 'gift')) { toast(gm, 'Closed right now.'); return false; }
S.sponsors = Array.isArray(S.sponsors) ? S.sponsors : [];
if (S.sponsors.includes(id)) { toast(gm, 'Already dedicated.'); return false; }
if (S.money < sp.price) { toast(gm, 'Not enough money.', 'warn'); sound(gm, 'nope'); return false; }
S.money -= sp.price; S.sponsors.push(id);
sound(gm, 'coin'); toast(gm, `Recorded ${sp.name} in your Year ledger (game fiction).`, 'good');
return true;
}
export function buy(gm, shop, id, n = 1) {
const S = gm.S;
const e = shopList(S, shop).find((x) => x.id === id);
if (!e) return false;
if (!cal.shopOpen(S, shop)) { toast(gm, 'Closed right now.'); return false; }
const def = D.ITEMS[id];
if (def && def.kind === 'wear') {
S.wardrobe = S.wardrobe || [];
if (S.wardrobe.includes(id)) { wearHat(gm, id); return false; }
if (S.money < e.price) { toast(gm, 'Not enough money.', 'warn'); sound(gm, 'nope'); return false; }
S.money -= e.price; S.wardrobe.push(id);
S.player.hat = def.hat; S.player.hatColor = def.hatColor;
sound(gm, 'coin'); toast(gm, `Bought ${def.name} (stored in Wardrobe).`, 'good');
return true;
}
const comp = shop === 'cafe' && (id === 'sandwich' || id === 'cocoa') && hasTomasComp(S);
const cost = e.price * Math.max(0, n - (comp ? 1 : 0));
if (S.money < cost) { toast(gm, 'Not enough money.', 'warn'); sound(gm, 'nope'); return false; }
const left = addItem(S, id, n), got = n - left;
if (!got) { toast(gm, 'Your pack is full.', 'warn'); return false; }
S.money -= e.price * Math.max(0, got - (comp ? 1 : 0));
if (comp) { S.flags = S.flags || {}; S.flags.tomasCompDay = S.day; toast(gm, `On the house from Tomás: ${def.name} (don't tell Ruth).`, 'good'); }
sound(gm, 'coin');
return true;
}
export function talk(gm, id) {
const S = gm.S, n = S.npcs[id], p = D.PEOPLE[id];
if (!n) return null;
const out = { npc: id, name: p.name, role: p.role, lines: [], facts: [] };
const pl = S.player;
n.face = Math.abs(pl.x - n.x) > Math.abs(pl.y - n.y) ? (pl.x > n.x ? 'right' : 'left') : (pl.y > n.y ? 'down' : 'up');
if (n.talkDay !== S.day) { n.talkDay = S.day; addPts(gm, id, 3); }
const h = hearts(n.pts), sea = cal.season(S);
if (id === 'ruth') {
const open = S.orders.filter((o) => !o.done);
out.lines.push(open.length ? `${open.length} order${open.length > 1 ? 's' : ''} still open on the board. ${open[0].title}.` : 'Board\'s clear. Take a walk and look for anything I missed.');
const hs = ruthHotspot(gm);
if (hs) out.lines.push(`Hotspot pin: ${hs.name} (${hs.score}/100${hs.issues.length ? ' — ' + hs.issues.join(', ') : ''}).`);
}
if (id === 'mariana') {
if (S.wedding) out.lines.push(S.wedding.setup ? 'Everything looks lovely. Thank you.' : `Wedding at ${S.wedding.name} at ${cal.clockOf(S.wedding.at)}. The kit is at the greenhouse.`);
else { const nw = tomorrowWedding(S); if (nw) out.lines.push(`Heads up: tomorrow we have a wedding at ${nw.name} at ${cal.clockOf(nw.at)}. Grab the kit at the greenhouse in the morning.`); }
}
if (id === 'dale') { if (disp.canInstall(S, 'hl')) { const c = disp.counts(gm, 'hl'); if (c.up < c.total) out.lines.push(`${c.up} of ${c.total} pieces are up. Grab more from Lights Storage.`); } }
const cands = p.lines.filter((l) => l.h <= h && (!l.s || l.s === sea));
if (cands.length) {
const best = cands.filter((l) => l.h === Math.max(...cands.map((c) => c.h)));
const pool = (S.day + hash(id) % 3) % 2 === 0 ? best : cands;
const l = pool[(S.day + (hash(id, S.day) % 5)) % pool.length];
out.lines.push(l.t);
if (l.fact) out.facts.push(l.fact);
}
out.hearts = hearts(n.pts);
sound(gm, 'talk');
return out;
}
export function addPts(gm, id, k) {
const n = gm.S.npcs[id]; if (!n) return;
const before = hearts(n.pts);
n.pts = Math.max(0, Math.min(100, n.pts + k));
if (hearts(n.pts) > before) { toast(gm, `${D.PEOPLE[id].name}: ${'♥'.repeat(hearts(n.pts))}`, 'good'); emit(gm, 'heart', { npc: id }); }
}
export function giftReaction(id, item) {
const g = D.PEOPLE[id].gifts;
const hit = (list) => list.some((w) => C.matches(item, w));
if (hit(g.love)) return 'love';
if (hit(g.dislike)) return 'dislike';
if (hit(g.like)) return 'like';
return 'neutral';
}
export function give(gm, id, itemId) {
const S = gm.S, n = S.npcs[id];
if (!n || !itemId || !count(S, itemId)) return null;
const kind = D.ITEMS[itemId].kind;
if (kind === 'tool' || kind === 'display') return null;
if (n.giftDay === S.day) { toast(gm, `You already gave ${D.PEOPLE[id].name.split(' ')[0]} something today.`); return { already: true }; }
const r = giftReaction(id, itemId);
removeItem(S, itemId, 1);
n.giftDay = S.day;
addPts(gm, id, { love: 12, like: 6, neutral: 2, dislike: -4 }[r]);
sound(gm, r === 'dislike' ? 'nope' : 'gift');
const first = D.PEOPLE[id].name.split(' ')[0];
return { reaction: r, text: { love: `${first} lights up. "For me? I love this!"`, like: `${first} smiles. "Thank you."`, neutral: `${first} nods. "That's kind of you."`, dislike: `${first} frowns. "Oh. Well."` }[r] };
}
export function forecast(S, days = 2) {
const out = [];
for (let i = 1; i <= days; i++) {
const day = S.day + i;
const f = garden.forecastDay(S.seed, day);
out.push({ day, date: cal.dateLabel({ day }), ...f });
}
return out;
}
export function readinessBanner(gm) {
const S = gm.S, d = cal.doy(S);
if (d >= D.yd('fa', 5) && d <= D.yd('fa', 26)) {
const daysLeft = D.yd('fa', 26) - d;
if (daysLeft === 0 && S.time >= 1020) return null;
const c = disp.counts(gm, 'hl');
const text = daysLeft === 0
? `Holiday Lights opens tonight at 5:00 PM · ${c.ok}/${c.total} pieces ready`
: `Holiday Lights opens in ${daysLeft} day${daysLeft === 1 ? '' : 's'} · ${c.ok}/${c.total} ready (${c.up} placed)`;
const short = daysLeft === 0
? `Lights open 5 PM · ${c.ok}/${c.total} ready`
: `Lights in ${daysLeft}d · ${c.ok}/${c.total} ready`;
return { kind: 'hl', daysLeft, ready: c.ok, placed: c.up, total: c.total, text, short };
}
if (D.inEvent('tulipPlanting', d)) {
const daysLeft = D.yd('wi', 19) - d;
const t = garden.tulipProgress(gm);
const pct = Math.round(t.right / Math.max(1, t.total) * 100);
const text = `Tulip planting locks ${daysLeft === 0 ? 'tonight' : `in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`} · ${pct}% to design (${t.right}/${t.total}, goal 80%)`;
const short = `Tulips ${daysLeft === 0 ? 'lock tonight' : `${daysLeft}d left`} · ${pct}% to design`;
return { kind: 'tulips', daysLeft, pct, right: t.right, total: t.total, text, short };
}
return null;
}
export function sleep(gm, opts = {}) {
const S = gm.S;
for (const v of S.visitors) if (v.n) { S.rate.sum += Math.min(100, v.sat / v.n + (v.saw ? 8 : 0) + (v.photoBonus || 0) + C.almanacBonus(S)); S.rate.n++; }
S.stats.visitors += S.visitors.length;
const open = S.orders.filter((o) => !o.done);
const penalizedOpen = open.filter((o) => !o.bonus && !(o.type === 'peafowl' && o.spawnedAt != null && (S.time - o.spawnedAt) <= 30));
const earnedBonus = S.rateBonus;
const openPenalty = -penalizedOpen.length;
S.rateBonus += openPenalty;
const breakdown = crowd.dayRatingBreakdown(gm, earnedBonus, openPenalty);
const rating = breakdown.rating;
const sum = { date: cal.dateLabel(S), real: cal.realDate(cal.doy(S)), orders: S.orders.map((o) => ({ title: o.title, done: o.done, pay: o.done ? o.pay : 0 })), rating, breakdown, visitors: S.rate.n, wage: 0, passOut: !!opts.passOut, viaRadio: !!opts.viaRadio, lost: 0 };
const ordersDone = S.orders.filter((o) => o.done).length;
const actions = Object.values(S.daystats || {}).reduce((a, b) => a + (b || 0), 0);
sum.wage = (ordersDone >= 1 || actions >= 5) ? D.WAGE : (actions > 0 || S.time > 720) ? 32 : 0;
sum.excellence = (rating != null && rating >= 4 && sum.wage === D.WAGE) ? (rating >= 4.5 ? D.EXCELLENCE_BONUS + 10 : D.EXCELLENCE_BONUS) : 0;
S.money += sum.wage + sum.excellence; S.earned += sum.wage + sum.excellence;
if (opts.passOut) { sum.lost = 20; S.money = Math.max(0, S.money - 20); }
if (rating != null) { S.ratingHist.push(rating); if (S.ratingHist.length > 14) S.ratingHist.shift(); S.rating = Math.round(S.ratingHist.reduce((a, b) => a + b, 0) / S.ratingHist.length * 10) / 10; S.ys.ratingSum += rating; S.ys.ratingDays++; }
S.ys.orders += S.orders.length; S.ys.ordersDone += S.orders.filter((o) => o.done).length; S.stats.orders += S.orders.filter((o) => o.done).length;
if (S.wedding && !S.wedding.checked) { S.ys.weddingsMissed += S.wedding.setup ? 0 : 1; }
const lastDoy = cal.doy(S);
if (D.inEvent('celebrateFall', lastDoy)) sum.celebrateFall = { visitors: S.rate.n, fallDisplays: disp.counts(gm, 'fall').ok, photoOps: S.daystats.photoOp || 0 };
const preMilestoneZone = lastDoy === D.yd('su', 28) ? crowd.lowestVisitorZone(gm) : null;
const preTulips = lastDoy === D.yd('sp', 14) ? Object.values(S.beds).filter((b) => b.p === 'tulip') : null;
disp.nightly(gm, sum);
garden.overnight(gm, sum);
if (lastDoy === D.yd('fa', 26) && !S.ys.lightsChecked) checkLightsOpening(gm);
if (lastDoy === D.yd('fa', 26)) sum.openingNight = { lightsPct: S.ys.lightsPct, lightsReady: !!S.ys.lightsReady, fuseRescues: S.daystats.fuseRescue || 0, visitors: S.rate.n };
if (lastDoy === D.yd('wi', 19)) { const t = garden.tulipProgress(gm); S.ys.tulipPct = Math.round(t.right / Math.max(1, t.total) * 100); }
sum.milestone = quarterlyMilestone(gm, lastDoy, { preMilestoneZone, preTulips });
S.day++;
const d = cal.doy(S);
if (d === 0) sum.yearEnd = yearReview(gm);
S.summary = sum;
S.passOut = !!opts.passOut;
startDay(gm, false);
if (opts.passOut) S.energy = Math.round(S.maxEnergy * 0.6);
emit(gm, 'slept', { summary: sum });
return sum;
}
function quarterlyMilestone(gm, lastDoy, ctx = {}) {
const S = gm.S, yr = cal.yearNo(S), need = D.yearDef(yr).rating;
const avg = S.ys.ratingDays ? S.ys.ratingSum / S.ys.ratingDays : S.rating;
if (lastDoy === D.yd('sp', 14)) {
const tulips = ctx.preTulips || [];
const burnt = tulips.filter((b) => b.dmg).length;
const bloomed = tulips.length - burnt;
return {
id: 'sp14',
kicker: `Quarter 1 · Spring 14, Year ${yr}`,
title: 'Tulip Showcase Recap',
paras: [
`Tulip Extravaganza wraps up with ${bloomed} of ${tulips.length} display bed tiles in clean bloom${burnt ? ` (${burnt} freeze-burnt)` : ''}.`,
`Early-year Garden Rating averages ${avg.toFixed(2)}★ across ${S.ys.ratingDays} visitor days (Year ${yr} target: ${need.toFixed(1)}★). Tomorrow, pull the spent tulips and get ready for summer annuals.`,
],
button: 'On to late spring',
};
}
if (lastDoy === D.yd('su', 28)) {
const wedOnTime = Math.max(0, S.ys.weddings - S.ys.weddingsMissed);
const wedPct = S.ys.weddings > 0 ? wedOnTime / S.ys.weddings : 1;
const wedOk = S.ys.weddings === 0 || (S.ys.weddingsMissed <= 1 && wedPct >= 0.9);
const onPace = avg >= need && wedOk;
const dirtiest = ctx.preMilestoneZone || crowd.lowestVisitorZone(gm);
let stipend = 0;
let forecastUnlocked = false;
if (onPace) {
stipend = 75;
S.money += stipend;
S.earned += stipend;
S.flags.forecast2 = true;
forecastUnlocked = true;
}
const issueTxt = dirtiest && dirtiest.issues.length ? dirtiest.issues.join(', ') : 'general tidying and watering';
const paras = onPace
? [
`Ruth checks the ledger at the barn: "Halfway through Year ${yr}, and the grounds look strong. Your rating is averaging ${avg.toFixed(2)}★ (target ${need.toFixed(1)}★) with ${S.ys.ordersDone}/${S.ys.orders} orders finished."`,
'You earned a $75 mid-year stipend and unlocked the 2-day weather forecast on the work-order board and day report.',
]
: [
`Ruth checks the ledger at the barn: "We are halfway through Year ${yr}, and there is plenty of time to catch up in fall and winter. Your average rating is ${avg.toFixed(2)}★ against the ${need.toFixed(1)}★ target${!wedOk ? `, and ${S.ys.weddingsMissed} wedding${S.ys.weddingsMissed === 1 ? '' : 's'} slipped past start time` : ''}."`,
dirtiest
? `Recovery focus: start in ${dirtiest.name} (lowest visitor area at ${dirtiest.score}/100 — tackle ${issueTxt}).`
: 'Recovery focus: clear visitor-path litter and leaves early each shift before the gates open.',
];
return {
id: 'su28',
kicker: `Mid-Year Check-In · Summer 28, Year ${yr}`,
title: 'Mid-Year Check-In with Ruth',
onPace,
stipend,
forecastUnlocked,
dirtiestZone: dirtiest,
paras,
list: [
{ title: `Garden Rating pace (${need.toFixed(1)}★ target)`, done: avg >= need, text: `${avg.toFixed(2)}★ over ${S.ys.ratingDays} days` },
{ title: 'Weddings on time (>= 90%, max 1 miss)', done: wedOk, text: S.ys.weddings ? `${wedOnTime}/${S.ys.weddings} on time` : 'No weddings yet' },
...(onPace
? [{ title: 'Mid-year reward', done: true, text: '+$75 stipend & 2-day weather forecast unlocked' }]
: dirtiest ? [{ title: `Priority zone: ${dirtiest.name}`, done: false, text: `Score ${dirtiest.score}/100 · ${issueTxt}` }] : []),
],
button: 'On to fall',
};
}
if (lastDoy === D.yd('fa', 25)) {
const c = disp.counts(gm, 'hl');
const remaining = c.total - c.ok;
return {
id: 'fa25',
kicker: `Quarter 3 · Fall 25, Year ${yr}`,
title: 'Holiday Lights Dress Rehearsal',
remaining,
counts: c,
paras: [
`Opening Night is tomorrow (Fall 26) at 5:00 PM. Right now ${c.ok} of ${c.total} Holiday Lights pieces are lit and tested (${c.total - c.up} still in storage/unwrapped, ${c.set} untested, ${c.dark} dark).`,
remaining === 0
? 'Every piece is lit and tested ahead of schedule. Enjoy the switch-on tomorrow evening!'
: `You still have all day tomorrow before 5:00 PM to pull the remaining ${remaining} piece${remaining === 1 ? '' : 's'} from Lights Storage, wrap trees, and test with the light reel.`,
],
button: 'Ready for opening day',
};
}
if (lastDoy === D.yd('wi', 19)) {
const t = garden.tulipProgress(gm);
const pct = S.ys.tulipPct ?? Math.round(t.right / Math.max(1, t.total) * 100);
return {
id: 'wi19',
kicker: `Quarter 4 · Winter 19, Year ${yr}`,
title: 'January Planting Lock',
tulipPct: pct,
paras: [
`The January closure ends tonight. Tulip planting is locked at ${pct}% to this year's design (${t.right} of ${t.total} tiles matching, goal 80%).`,
pct >= 80
? 'The tulip goal is in the bag. Tomorrow the gates reopen for Daffodil Days, with Year-End Review nine days away.'
: 'The beds are set for spring. Tomorrow the gates reopen for Daffodil Days — finish strong before Year-End Review on Winter 28.',
],
button: 'Reopen for February',
};
}
return null;
}
function yearReview(gm) {
const S = gm.S, yr = cal.yearNo(S) - 1;
const g = orders.goals(gm, yr);
const passed = g.filter((x) => x.done).length;
const rev = { year: yr, need: D.yearDef(yr).rating, goals: g.map((x) => ({ title: x.title, done: x.done, text: x.text })), passed, rating: S.ys.ratingDays ? Math.round(S.ys.ratingSum / S.ys.ratingDays * 100) / 100 : 0, orders: `${S.ys.ordersDone}/${S.ys.orders}` };
const prevTier = S.tier || 1;
let earnedTier = prevTier;
if (prevTier < 2 && passed >= 2) earnedTier = 2;
else if (prevTier === 2 && passed >= 3) earnedTier = 3;
S.tier = Math.max(prevTier, earnedTier);
S.can = Math.max(S.can || 0, D.CAN_CAP[S.tier]);
rev.promoted = S.tier > prevTier;
rev.probation = !rev.promoted && prevTier < 3;
rev.tier = S.tier;
rev.title = D.yearDef(S.tier).title;
S.yearsDone.push(rev);
S.ys = newYearStats();
return rev;
}
export function weddingForDay(seed, day) {
if (day <= 0) return null;
const probe = { day };
const sea = cal.season(probe), h = cal.hours(probe);
const p = h.mode !== 'day' ? 0 : (sea === 'sp' || sea === 'fa' ? 0.2 : 0.1) * (cal.weekend(probe) ? 2.2 : 1);
const r = stream(seed, 'wedding', day);
if (rnd(r) >= p) return null;
const venue = pick(r, ['chapel', 'chapel', 'pergola', 'koi']);
return { venue, name: { chapel: 'Anthony Chapel', pergola: 'Dooley Pergola', koi: 'Koi Pond Meadow' }[venue], at: rnd(r) < 0.6 ? 840 : 960, setup: false, struck: false, checked: false };
}
export const tomorrowWedding = (S) => weddingForDay(S.seed, S.day + 1);
export function startDay(gm, first) {
const S = gm.S;
S.time = D.DAY_START; S.tick = 0; S.autoPath = null; S.autoAct = null;
if (gm.train) { gm.train.pos = 12.5; gm.train.speed = cal.hours(S).mode === 'closed' ? 0 : TRAIN_MAX; gm.train.blocked = false; gm.train.whistleT = 0; }
S.energy = S.maxEnergy;
garden.rollWeather(gm, first);
garden.hydrateForRain(gm);
garden.signatureDaySetup(gm);
S.daystats = {}; S.rate = { sum: 0, n: 0 }; S.rateBonus = 0;
S.visitors = []; S.peafowlInBeds = {};
for (const b of S.peafowl) { const h = placeOf(gm, b.home); b.mode = 'peck'; b.x = h.x + 0.5; b.y = h.y + 0.9; b.t = 10; }
S.attend = crowd.attendance(S);
S.wedding = first ? null : weddingForDay(S.seed, S.day);
if (S.wedding) S.ys.weddings++;
for (const f of gm.world.fixed) if (f.t === 'venue') {
const spot = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1]].map(([dx, dy]) => ({ x: f.x + dx, y: f.y + dy })).find((p) => !blocked(gm, p.x, p.y));
gm.world.places[f.k + 'Venue'] = spot || { x: f.x, y: f.y + 1 };
}
gm.navVersion++;
for (const n of Object.values(S.npcs)) { n.path = null; n.placeArrived = null; }
for (const [id, n] of Object.entries(S.npcs)) {
const at = placeOf(gm, D.PEOPLE[id].home);
n.x = at.x + 0.5; n.y = at.y + 0.9; n.place = D.PEOPLE[id].home; n.placeArrived = n.place; n.hidden = true;
}
if (S.day === 0 && S.npcs.ruth) {
const r = S.npcs.ruth;
const spot = !blocked(gm, 108, 67) ? { x: 108, y: 67 } : placeOf(gm, 'board');
r.x = spot.x + 0.5; r.y = spot.y + 0.9; r.place = 'board'; r.placeArrived = 'board'; r.hidden = false; r.face = 'left';
}
S.orders = orders.generate(gm);
toStart(gm);
if (!first) {
const d = cal.doy(S);
for (const [id, e] of Object.entries(D.EVENTS)) if (e.from === d && e.name) emit(gm, 'event', { id, name: e.name, fact: e.fact });
if (C.hasPerk(S, 'mariana')) { const nw = tomorrowWedding(S); if (nw) toast(gm, `Mariana heads-up: wedding tomorrow at ${nw.name} (${cal.clockOf(nw.at)}).`); }
}
}
export function readFacts(S, ids) { for (const f of ids || []) if (!S.almanac.includes(f)) S.almanac.push(f); }
