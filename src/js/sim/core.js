import * as D from './data.js';
import { W, H, G, groundBlocks, ZONES } from './world.js';
export const key = (x, y) => x + ',' + y;
export const unkey = (k) => k.split(',').map(Number);
export const hearts = (pts) => Math.min(5, Math.floor((pts || 0) / 20));
export const hasPerk = (S, id) => !!(S && S.npcs && S.npcs[id] && hearts(S.npcs[id].pts) >= 3);
export const almanacBonus = (S) => { const n = (S && Array.isArray(S.almanac)) ? S.almanac.length : 0; return n >= 42 ? 6 : n >= 30 ? 4 : n >= 15 ? 2 : 0; };
export const DIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const INV_SIZE = 24;
export const HOTBAR = 8;
export const emit = (gm, type, data = {}) => { gm.events.push({ type, ...data }); };
export const toast = (gm, text, kind = 'info') => emit(gm, 'toast', { text, kind });
export const sound = (gm, id) => emit(gm, 'sound', { id });
export function matches(itemId, want) {
if (want.startsWith('kind:')) return D.ITEMS[itemId] && D.ITEMS[itemId].kind === want.slice(5);
return itemId === want;
}
export function count(S, id) { let n = 0; for (const it of S.inv) if (it && matches(it.id, id)) n += it.n; return n; }
export function canFit(S, id, n = 1) {
const def = D.ITEMS[id];
const max = def && def.kind === 'tool' ? 1 : 99;
let cap = 0;
for (const it of S.inv) {
if (!it) cap += max;
else if (it.id === id && it.n < max) cap += max - it.n;
if (cap >= n) return true;
}
return false;
}
export function addItem(S, id, n = 1) {
const def = D.ITEMS[id];
const max = def && def.kind === 'tool' ? 1 : 99;
for (const it of S.inv) if (it && it.id === id && it.n < max) { const k = Math.min(n, max - it.n); it.n += k; n -= k; if (!n) return 0; }
for (let i = 0; i < S.inv.length && n > 0; i++) if (!S.inv[i]) { const k = Math.min(n, max); S.inv[i] = { id, n: k }; n -= k; }
return n; // leftover that didn't fit
}
export function removeItem(S, id, n = 1) {
for (let i = S.inv.length - 1; i >= 0 && n > 0; i--) {
const it = S.inv[i];
if (it && matches(it.id, id)) { const k = Math.min(n, it.n); it.n -= k; n -= k; if (!it.n) S.inv[i] = null; }
}
return n === 0;
}
export const selected = (S) => S.inv[S.sel] || null;
export function swapSlots(S, a, b) { const t = S.inv[a]; S.inv[a] = S.inv[b]; S.inv[b] = t; }
export const ground = (gm, x, y) => (x < 0 || y < 0 || x >= W || y >= H ? G.DEEP : gm.world.g[y * W + x]);
export const zoneAt = (gm, x, y) => (x < 0 || y < 0 || x >= W || y >= H ? ZONES[ZONES.length - 1] : ZONES[gm.world.zone[y * W + x]]);
const BLOCK_FIXED = new Set(['sign', 'feeder', 'fairy', 'falls', 'bench', 'fingerpost']);
export const SOLID_DISPLAYS = new Set(['hl:rose', 'hl:cocoa', 'hl:pole', 'hl:set']);
export function railBlocks(gm, x0, y0, x1, y1) {
if (y0 !== y1) {
if ((ground(gm, x0, y0) === G.BOARDWALK) !== (ground(gm, x1, y1) === G.BOARDWALK)) return true;
const ya = Math.min(y0, y1), yb = Math.max(y0, y1);
if (ya === 58 && yb === 59 && x0 >= 102 && x0 <= 117 && (x0 < 105 || x0 > 107)) return true;
if (ya === 74 && yb === 75 && x0 >= 102 && x0 <= 114) return true;
}
if (x0 !== x1) {
const xa = Math.min(x0, x1), xb = Math.max(x0, x1);
if (xa === 101 && xb === 102 && y0 >= 59 && y0 <= 74 && (y0 < 66 || y0 > 68)) return true;
if (xa === 117 && xb === 118 && y0 >= 59 && y0 <= 74) return true;
if (xa === 118 && xb === 119) return true;
}
return false;
}
export function objAt(gm, x, y) { return gm.S.objs[key(x, y)] || gm.fixed[key(x, y)] || null; }
export function objBlocks(o) {
if (!o) return false;
if (o.t === 'tree' || o.t === 'rock' || o.t === 'limb') return true;
if (o.t === 'plant') return D.PLANTS[o.k] && D.PLANTS[o.k].size !== 'low';
return BLOCK_FIXED.has(o.t);
}
export function blocked(gm, x, y) {
if (x < 0 || y < 0 || x >= W || y >= H) return true;
if (groundBlocks(gm.world.g[y * W + x])) return true;
if (gm.bmap[y * W + x] >= 0) return true;
const m = gm.markerMap && gm.markerMap[key(x, y)];
if (m && !m.wrap && gm.S.disp && gm.S.disp[m.id] && SOLID_DISPLAYS.has(m.item)) return true;
return objBlocks(objAt(gm, x, y));
}
export const placeOf = (gm, name) => gm.world.places[name] || gm.world.places.gate;
export function target(gm) {
const p = gm.S.player;
const tx = Math.floor(p.x), ty = Math.floor(p.y - 0.1);
const [dx, dy] = DIR[p.face];
return { x: tx + dx, y: ty + dy, px: tx, py: ty };
}
export const markerAt = (gm, x, y) => gm.markerMap[key(x, y)] || null;
export const tulipBedAt = (gm, x, y) => gm.bedMap[key(x, y)] || null;
export function actionCost(S, what) {
const c = typeof what === 'number' ? what : (D.ENERGY[what] || 0);
if (c > 0 && (S.weather === 'storm' || S.weather === 'ice') && !(S.gear && S.gear.includes('slicker'))) return c + 0.5;
return c;
}
export function canSpend(SOrGm, what) {
const S = SOrGm && SOrGm.S ? SOrGm.S : SOrGm;
return S.energy >= actionCost(S, what);
}
export function spend(gm, what) {
const S = gm.S, c = actionCost(S, what);
if (S.energy < c) { toast(gm, 'Too tired. Grab something at the Chipmunk Café, or clock out.', 'warn'); sound(gm, 'nope'); return false; }
S.energy -= c;
return true;
}
