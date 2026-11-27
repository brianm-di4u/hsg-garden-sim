// Frame rendering: chunks, clutter, y-sorted dynamic layer, particles, weather, night lighting.
import { W, H, G, isWalkway } from '../sim/world.js';
import * as sim from '../sim/sim.js';
import { PEOPLE, ITEMS, PLANTS, inEvent } from '../sim/data.js';
import { palette, LIGHT, NIGHT, SIGN_FONT, rgba, mix, shade, SURFACE_SHADER_CONFIG, LIGHTING_CONFIG, WINDOW_ANCHORS } from './palette.js';
import { cached, drawGround, drawBuilding, signText, personSprite, treeSprite, objSprite, iconCanvas, clearArt, tulipTagCanvas } from './art.js';
import { ART, img as artImg } from './assets.js';
import { bakeTerrain, terrainReady } from './terrain.js';
import * as PA from './painted.js';
import * as GA from './garden.js';
import { noise } from '../sim/rng.js';

const CHUNK = 16;
export const SURFACE_SHADER = SURFACE_SHADER_CONFIG;
export const LIGHTING = LIGHTING_CONFIG;
export const WINDOWS = WINDOW_ANCHORS;
export const painted = PA;
export const garden = GA;
export const art = { objSprite, treeSprite };
export const R = { signs: [],
  canvas: null, ctx: null, dpr: 1, cssW: 0, cssH: 0, ts: 40, u: 40, cam: { x: 0, y: 0 }, chunks: new Map(),
  cu: 40, fallback: new Set(), particles: [], pops: [], night: null, useT: -1e9, artFlushT: 0, reduced: false, mobile: false, offsetY: 0, frames: 0, chunkBakes: 0, lastT: 0, hover: null,
};
const CHUNK_CACHE = 24;

export function setup(canvas) {
  R.canvas = canvas; R.ctx = canvas.getContext('2d');
  R.nightEl = document.getElementById('nightfx');
  resize();
}
export function resize() {
  const c = R.canvas;
  R.cssW = c.clientWidth || window.innerWidth; R.cssH = c.clientHeight || window.innerHeight;
  R.mobile = R.cssW < 700 || R.cssH < 520;
  R.dpr = Math.min(R.mobile ? 1.5 : 2, window.devicePixelRatio || 1);
  c.width = Math.round(R.cssW * R.dpr); c.height = Math.round(R.cssH * R.dpr);
  const ts = R.mobile ? (R.cssW <= 384 ? 36 : 38) : (R.cssW >= 1100 ? 60 : 54);
  if (ts !== R.ts || Math.round(ts * R.dpr) !== R.u) {
    R.ts = ts; R.u = Math.round(ts * R.dpr);
    R.cu = Math.min(R.u, Math.round(ts * 1.5));
    R.chunks.clear(); clearArt();
  }
  R.offsetY = R.mobile ? (R.cssH < 520 ? -R.cssH * 0.04 : -R.cssH * 0.1) : 0;
  R.night = null;
}

function chunkCanvas(gm, cx, cy, P) {
  const S = gm.S;
  const painted = terrainReady();
  const snow = painted && S.weather === 'snow';
  const k = `${P.sea}|${cx},${cy}|${R.cu}|${painted ? 1 : 0}|${snow ? 1 : 0}`;
  let c = R.chunks.get(k);
  if (c) { R.chunks.delete(k); R.chunks.set(k, c); return c; }
  if (R.chunks.size > CHUNK_CACHE) { const first = R.chunks.keys().next().value; R.chunks.delete(first); }
  const u = R.cu;
  const t0 = performance.now();
  c = document.createElement('canvas');
  c.width = CHUNK * u; c.height = CHUNK * u;
  const ctx = c.getContext('2d');
  ctx.translate(-cx * CHUNK * u, -cy * CHUNK * u);
  const g = gm.world.g;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? G.DEEP : g[y * W + x]);
  if (painted) bakeTerrain(ctx, gm.world, cx * CHUNK, cy * CHUNK, CHUNK, u, P, { snow });
  else for (let y = cy * CHUNK; y < Math.min(H, (cy + 1) * CHUNK); y++) for (let x = cx * CHUNK; x < Math.min(W, (cx + 1) * CHUNK); x++) {
    drawGround(ctx, at(x, y), x, y, u, P, { n: at(x, y - 1), s: at(x, y + 1), w: at(x - 1, y), e: at(x + 1, y) });
  }
  // Bridges, the canopy walk and the model-train rails over the ground.
  for (let y = cy * CHUNK - 1; y < Math.min(H, (cy + 1) * CHUNK + 1); y++) for (let x = cx * CHUNK - 1; x < Math.min(W, (cx + 1) * CHUNK + 1); x++) {
    const v = at(x, y);
    if (v === G.BRIDGE || v === G.BOARDWALK || v === G.RAIL) tileOverlay(ctx, v, x, y, u, at, gm);
  }
  // Whole-environment Garvan vignettes (clipped to chunk): Maintenance Yard fence/bales/ruts, Bonsai gravel apron,
  // Sugg Model Train miniature brick kiln & lumber mill, and Perry Overlook west stone parapet.
  ctx.save();
  ctx.beginPath(); ctx.rect(cx * CHUNK * u, cy * CHUNK * u, CHUNK * u, CHUNK * u); ctx.clip();
  envVignettes(ctx, cx, cy, u, snow);
  for (const b of gm.world.buildings) {
    if (b.x + b.w + 2 < cx * CHUNK || b.x - 2 > (cx + 1) * CHUNK || b.y + b.h + 1 < cy * CHUNK || b.y - 3 > (cy + 1) * CHUNK) continue;
    if (PA.buildingSprite(b, u)) footing(ctx, b, u, snow);
    else drawBuilding(ctx, b, u, P);
  }
  ctx.restore();
  R.chunks.set(k, c);
  R.chunkBakes++; R.bakedFrame = R.frames;
  R.bakeMs = Math.max(R.bakeMs || 0, performance.now() - t0);
  (R.bakeLog || (R.bakeLog = [])).push(Math.round(performance.now() - t0)); if (R.bakeLog.length > 20) R.bakeLog.shift();
  return c;
}
export function invalidateChunks() { R.chunks.clear(); }

export function camera(gm) {
  const p = gm.S.player;
  const vw = R.cssW / R.ts, vh = R.cssH / R.ts;
  let cx = p.x - vw / 2, cy = p.y - 0.75 - vh / 2 - R.offsetY / R.ts;
  cx = vw >= W ? (W - vw) / 2 : Math.max(0, Math.min(W - vw, cx));
  cy = vh >= H ? (H - vh) / 2 : Math.max(0, Math.min(H - vh, cy));
  if (!R.reduced && R.camInit) { R.cam.x += (cx - R.cam.x) * 0.25; R.cam.y += (cy - R.cam.y) * 0.25; if (Math.abs(cx - R.cam.x) < 0.01) R.cam.x = cx; if (Math.abs(cy - R.cam.y) < 0.01) R.cam.y = cy; }
  else { R.cam.x = cx; R.cam.y = cy; R.camInit = true; }
  return R.cam;
}
export const snapCamera = (gm) => { R.camInit = false; camera(gm); };
export function screenToTile(sx, sy) { return { x: Math.floor(R.cam.x + sx / R.ts), y: Math.floor(R.cam.y + sy / R.ts) }; }
export function tileToScreen(x, y) { return { x: (x - R.cam.x) * R.ts, y: (y - R.cam.y) * R.ts }; }

export const PARTICLE_CAP = 160;
function pushParticle(p) {
  const P = R.particles;
  if (P.length >= PARTICLE_CAP) P.splice(0, P.length - PARTICLE_CAP + 1);
  P.push(p);
}
export function addPop(x, y, item, n) { R.pops.push({ x: x + 0.5, y: y + 0.2, item, n, t: 0 }); }
export function addFx(kind, x, y) {
  const cx = x + 0.5, cy = y + 0.62;
  if (kind === 'water' || kind === 'dirt') pushParticle({ ring: true, x: cx, y: cy, life: 22, max: 22, col: kind === 'water' ? '#d8f0ff' : '#c8a87a' });
  if (R.reduced) return;
  const spec = { dirt: [['#6a4a2e', '#8a6a48', '#4a3422'], 9, 0.07, 0.065], water: [['#bfe4fa', '#8cc8ec', '#ffffff'], 10, 0.05, 0.07], chip: [['#d8b07a', '#a87a48', '#f0d8a8'], 8, 0.08, 0.07],
    spark: [['#ffffff', '#ffe6a0', '#ff8ae0'], 9, 0.06, 0.09], leaf: [['#c8642a', '#d8a040', '#5a8a3a'], 8, 0.08, 0.06], grass: [['#6aa84a', '#8ac85a', '#4a8a3a'], 10, 0.06, 0.06],
    straw: [['#c88a3a', '#d8a050', '#a8642a'], 8, 0.08, 0.05], pick: [['#e8e4dc', '#c83a3a'], 4, 0.06, 0.05] }[kind] || [['#fff'], 6, 0.06, 0.06];
  const [cols, n, s, v] = spec;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, sp = v * (0.4 + Math.random() * 0.8);
    pushParticle({ x: cx, y: cy - 0.1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 26 + Math.random() * 10, col: cols[i % cols.length], s: s * (0.6 + Math.random() * 0.8), round: kind !== 'chip' && kind !== 'straw', ground: cy + 0.1 + Math.random() * 0.2, spark: kind === 'spark' });
  }
}
export function addHearts(x, y) {
  const n = R.reduced ? 1 : 5;
  for (let i = 0; i < n; i++) pushParticle({ x: x + (Math.random() - 0.5) * 0.5, y: y - 1.6, vx: (Math.random() - 0.5) * 0.01, vy: -0.016 - Math.random() * 0.01, life: 60 + i * 6, max: 60 + i * 6, heart: true, s: 0.2 + Math.random() * 0.08 });
}

// ---------- the frame ----------
export function draw(gm, ui) {
  const S = gm.S, ctx = R.ctx, ts = R.ts, u = R.u;
  const now = performance.now();
  const dt = Math.min(3, R.lastT ? (now - R.lastT) / 16.67 : 1); R.lastT = now;
  R.frames++;
  const sea = sim.season(S), d = sim.doy(S), yr = sim.yearNo(S);
  const P = palette(sea);
  const cam = camera(gm);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = P.deep; ctx.fillRect(0, 0, R.canvas.width, R.canvas.height);
  const sx0 = Math.floor(cam.x), sy0 = Math.floor(cam.y), sx1 = Math.ceil(cam.x + R.cssW / ts), sy1 = Math.ceil(cam.y + R.cssH / ts);
  const ox = -cam.x * u, oy = -cam.y * u;
  if (ART.dirty && (ART.pending === 0 || now - R.artFlushT > 600)) { ART.dirty = false; R.artFlushT = now; if (ART.fresh.some((n) => n.startsWith('tex-') || n.startsWith('bld-'))) R.chunks.clear(); ART.fresh.length = 0; }
  const cs = CHUNK * u;
  for (let cy = Math.max(0, Math.floor(sy0 / CHUNK)); cy <= Math.min(Math.floor((H - 1) / CHUNK), Math.floor(sy1 / CHUNK)); cy++)
    for (let cx = Math.max(0, Math.floor(sx0 / CHUNK)); cx <= Math.min(Math.floor((W - 1) / CHUNK), Math.floor(sx1 / CHUNK)); cx++)
      ctx.drawImage(chunkCanvas(gm, cx, cy, P), Math.round(ox + cx * cs), Math.round(oy + cy * cs), cs, cs);
  ctx.setTransform(1, 0, 0, 1, Math.round(ox), Math.round(oy));
  const inView = (x, y) => x >= sx0 - 3 && x <= sx1 + 2 && y >= sy0 - 1 && y <= sy1 + 4;
  groundLayer(ctx, gm, P, sx0, sy0, sx1, sy1, u, d);
  waterFx(ctx, gm, sx0, sy0, sx1, sy1, u, now);
  const dark = sim.darkness(S), hrs = sim.hours(S);
  const night = dark > LIGHTING_CONFIG.litDarkness || (hrs.mode === 'lights' && S.time >= LIGHTING_CONFIG.lightsOpenMin);
  const list = [], beacons = [], pl = S.player;
  for (const [k, o] of Object.entries(S.objs)) { const [x, y] = k.split(',').map(Number); if (inView(x, y)) list.push(objEntry(ctx, gm, o, x, y, P, u, pl, d, yr, now, night, beacons)); }
  for (const f of gm.world.fixed) if (inView(f.x, f.y)) list.push(fixedEntry(ctx, gm, f, P, u));
  for (const l of gm.world.lamps) if (l.post && inView(Math.floor(l.x), Math.floor(l.y))) {
    const sp = GA.bollardSprite(u, night);
    list.push({ y: l.y + 0.05, sh: [l.x, l.y + 0.04, 0.16, 0.7], d: () => ctx.drawImage(sp.c, l.x * u + sp.ox, (l.y + 0.05) * u + sp.oy) });
  }
  for (const m of gm.world.markers) {
    if (!inView(m.x, m.y) || m.wrap) continue;
    const st = S.disp[m.id];
    if (!st) { if (sim.canInstall(S, m.show, d)) list.push({ y: m.y + 0.5, d: () => GA.drawStake(ctx, m.x, m.y, u, m.show === 'hl' ? '#f4c542' : '#e8a020', m.item) }); continue; }
    const lit = m.show === 'hl' && night && st.st === 'ok', sp = GA.pieceSprite(m.item, u, lit, st.st === 'dark', R.reduced ? 0 : now);
    if (st.st === 'set') beacons.push({ kind: 'inspect', wx: m.x + 0.8, wy: m.y - 0.55, cutX: m.x + 0.5, cutY: m.y + 0.1 });
    else if (st.st === 'dark') beacons.push({ kind: 'fault', wx: m.x + 0.8, wy: m.y - 0.55, cutX: m.x + 0.5, cutY: m.y + 0.1 });
    const shR = m.item === 'hl:rose' ? 0.62 : m.item === 'hl:arch' ? 0.56 : m.item === 'hl:cocoa' ? 0.48 : m.item === 'hl:blossom' ? 0.28 : 0.4;
    list.push({ y: m.y + 0.92, sh: [m.x + 0.5, m.y + 0.93, shR, 0.72], dispSh: true, d: () => ctx.drawImage(sp.c, (m.x + 0.5) * u + sp.ox, (m.y + 0.95) * u + sp.oy) });
  }
  R.drawnBuildings = [];
  const vx0 = cam.x * u, vy0 = cam.y * u, vx1 = vx0 + R.canvas.width, vy1 = vy0 + R.canvas.height;
  for (const b of gm.world.buildings) {
    const bb = PA.buildingBounds(b, u);
    if (!bb || bb.x + bb.w < vx0 || bb.x > vx1 || bb.y + bb.h < vy0 || bb.y > vy1) continue;
    const sp = PA.buildingSprite(b, u, S.weather === 'snow');
    if (sp) {
      R.drawnBuildings.push(b.id);
      list.push({ y: b.y + b.h - 0.02, d: () => { ctx.drawImage(sp.c, sp.x, sp.y); if (b.label) buildingLabel(ctx, b, sp, u); } });
    }
  }
  if (S.wedding && S.wedding.setup && !S.wedding.struck) { const f = gm.world.fixed.find((x) => x.t === 'venue' && x.k === S.wedding.venue); if (f && inView(f.x, f.y)) list.push({ y: f.y + 1.2, d: () => weddingSetup(ctx, f, u) }); }
  if (inView(80, 32)) list.push({ y: 32.98, d: () => drawTrainCulvert(ctx, u) });
  const walkFrame = (t) => 'walk' + (Math.floor(t) % 4);
  for (const v of S.visitors) {
    if (!inView(Math.floor(v.x), Math.floor(v.y))) continue;
    const vid = v.id % 24, look = sim.visitorLook(vid);
    list.push({ y: v.y, sh: [v.x, v.y, 0.28], d: () => {
      const moving = v.moving && !R.reduced, id = 'v' + vid, sp = PA.personSprite(id, look, v.face || 'down', moving ? walkFrame(now / 150 + v.id) : 'idle', u);
      if (sp) ctx.drawImage(sp.c, v.x * u + sp.ox, v.y * u + sp.oy);
      else ctx.drawImage(personSprite(id, look, v.face || 'down', moving ? (Math.floor(now / 160) % 2) : 0, u), (v.x - 0.5) * u, (v.y - 1.5) * u);
      if (v.dog) dog(ctx, v, u, now);
      if (v.emoteT > 0 && v.emote) bubble(ctx, v.x * u + u * 0.4, (v.y - 1.7) * u, v.emote, u * 0.85, v.emote === '…' ? '#d8d0c0' : '#f8e8f0');
    } });
  }
  for (const [id, n] of Object.entries(S.npcs)) {
    if (n.hidden || !inView(Math.floor(n.x), Math.floor(n.y))) continue;
    const p = PEOPLE[id];
    list.push({ y: n.y, sh: [n.x, n.y, 0.3], d: () => {
      const moving = n.moving && !R.reduced, sp = PA.personSprite(id, p.look, n.face || 'down', moving ? walkFrame(now / 140) : 'idle', u);
      if (sp) ctx.drawImage(sp.c, n.x * u + sp.ox, n.y * u + sp.oy);
      else ctx.drawImage(personSprite(id, p.look, n.face || 'down', moving ? (Math.floor(now / 160) % 2) : 0, u), (n.x - 0.5) * u, (n.y - 1.5) * u);
    } });
  }
  for (const b of S.peafowl) {
    if (!inView(Math.floor(b.x), Math.floor(b.y))) continue;
    if (b.mode === 'roost') { list.push({ y: b.ry + 1.2, d: () => { const sp = GA.peafowlSprite({ ...b, mode: 'peck' }, u * 0.8, 0); ctx.drawImage(sp.c, (b.rx + 0.5) * u + sp.ox, (b.ry - 0.7) * u + sp.oy); } }); continue; }
    const frame = R.reduced ? 0 : Math.floor(now / (b.mode === 'peck' ? 380 : 180)) % 2;
    if (S.peafowlInBeds && S.peafowlInBeds[b.id]) beacons.push({ kind: 'peafowl', wx: b.x + 0.3, wy: b.y - 1.05, cutX: b.x, cutY: b.y - 0.45 });
    list.push({ y: b.y, sh: [b.x, b.y, b.mode === 'fan' ? 0.6 : 0.3], d: () => {
      const art = PA.animalSprite(b.sex === 'm' ? (b.mode === 'fan' ? 'peacock-fan' : 'peacock') : 'peahen', b.face, u);
      if (art) ctx.drawImage(art.c, b.x * u + art.ox, b.y * u + art.oy);
      else { const sp = GA.peafowlSprite(b, u, frame); ctx.drawImage(sp.c, b.x * u + sp.ox, b.y * u + sp.oy); }
    } });
  }
  const look = { shirt: '#3a6a3a', pants: '#4a4238', hair: '#3b2a1c', skin: 2, hat: pl.hat || 'cap', hatColor: pl.hatColor };
  list.push({ y: pl.y + 0.001, sh: [pl.x, pl.y, 0.3], d: () => {
    const since = now - R.useT, frame = since < 110 ? 'use0' : since < 300 ? 'use1' : pl.moving && !R.reduced ? walkFrame(pl.walk / 7) : 'idle';
    const pid = 'player|' + look.hat + look.hatColor, sp = PA.personSprite(pid, look, pl.face, frame, u), swing = since < 300 && !R.reduced && sim.selected(S), behind = pl.face === 'up';
    if (swing && behind) toolSwing(ctx, S, pl, since, u);
    if (sp) ctx.drawImage(sp.c, pl.x * u + sp.ox, pl.y * u + sp.oy);
    else ctx.drawImage(personSprite(pid, look, pl.face, pl.moving && !R.reduced ? (Math.floor(pl.walk / 8) % 2) : 0, u), (pl.x - 0.5) * u, (pl.y - 1.5) * u);
    if (swing && !behind) toolSwing(ctx, S, pl, since, u);
  } });
  const sun = sunShadow(S);
  let shadowCount = 0;
  if (sun.a > 0.01) {
    ctx.save();
    for (const it of list) if (it.sh) { blobShadow(ctx, it.sh[0], it.sh[1], it.sh[2], u, sun, it.sh[3] ?? 1); shadowCount++; }
    for (const it of list) if (it.sil) silShadow(ctx, it.sil, u, sun);
    ctx.restore(); ctx.setTransform(1, 0, 0, 1, Math.round(ox), Math.round(oy));
  }
  R.lastShadows = { count: shadowCount, sunA: +sun.a.toFixed(3), plants: list.filter((it) => it.plantSh).length, displays: list.filter((it) => it.dispSh).length };
  list.sort((a, b) => a.y - b.y);
  if (ui.showTarget) {
    const t = ui.targetOverride || sim.target(gm);
    ctx.lineWidth = Math.max(2, u * 0.06); ctx.strokeStyle = 'rgba(20,16,12,0.85)'; ctx.strokeRect(t.x * u + u * 0.06, t.y * u + u * 0.06, u * 0.88, u * 0.88);
    ctx.strokeStyle = 'rgba(255,250,235,0.95)'; ctx.lineWidth = Math.max(1, u * 0.03); ctx.strokeRect(t.x * u + u * 0.06, t.y * u + u * 0.06, u * 0.88, u * 0.88);
  }
  R.signs = [];
  for (const it of list) it.d();
  ctx.font = `bold ${Math.round(u * 0.3)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tags = [];
  const hit = (x, y, w, h) => [...R.signs, ...tags].find((t) => x < t.x + t.w && t.x < x + w && y < t.y + t.h && t.y < y + h);
  const tag = (name, x0, y0) => {
    const w = ctx.measureText(name).width + u * 0.3, h = u * 0.38;
    let x = x0 - w / 2, y = y0;
    for (let k = 0, o; k < 4 && (o = hit(x, y, w, h)); k++) y = o.y - h - u * 0.06;
    tags.push({ x, y, w, h }); ctx.fillStyle = 'rgba(16,14,12,0.82)'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#ffffff'; ctx.fillText(name, x + w / 2, y + h / 2 + u * 0.01);
  };
  for (const [id, n] of Object.entries(S.npcs)) if (!n.hidden && Math.hypot(n.x - pl.x, n.y - pl.y) < 3.2) tag(PEOPLE[id].name.split(' ')[0], n.x * u, (n.y - 2.38) * u);
  for (const b of S.peafowl) if (b.id === 'george' && b.mode !== 'roost' && Math.hypot(b.x - pl.x, b.y - pl.y) < 3) tag('George', b.x * u, (b.y - 1.15) * u);
  drawParticles(ctx, u, dt);
  R.pops = R.pops.filter((p) => (p.t += dt) < 50);
  for (const p of R.pops) { ctx.globalAlpha = Math.min(1, (50 - p.t) / 15); ctx.drawImage(iconCanvas(p.item, Math.round(u * 0.6)), (p.x - 0.3) * u, (p.y - 1.2 - (R.reduced ? 0.5 : 0.45 + p.t * 0.012)) * u); ctx.globalAlpha = 1; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  weather(ctx, S, now, dt);
  nightPass(ctx, gm, P, cam, now, night, beacons);
  if (beacons.length) drawUrgentBeacons(ctx, beacons, cam, u);
  prefetch(gm, P, sx0, sy0, sx1, sy1);
}

function groundLayer(ctx, gm, P, sx0, sy0, sx1, sy1, u, d) {
  const S = gm.S, vis = (k) => { const i = k.indexOf(','), x = +k.slice(0, i), y = +k.slice(i + 1); return x >= sx0 - 1 && x <= sx1 && y >= sy0 - 1 && y <= sy1 ? [x, y] : null; };
  if (S.weather !== 'snow' && gm.bedTiles) {
    const M = SURFACE_SHADER_CONFIG.mulch;
    for (const k of gm.bedTiles) {
      const p = vis(k); if (!p) continue;
      const age = S.day - (S.mulch[k] ?? -999);
      if (age > M.staleMinAge) { ctx.fillStyle = M.stale; ctx.fillRect(p[0] * u, p[1] * u, u, u); }
      else if (age <= M.freshMaxAge) { ctx.fillStyle = M.fresh; ctx.fillRect(p[0] * u, p[1] * u, u, u); }
    }
  }
  for (const [k, v] of Object.entries(S.grass)) { const p = vis(k); if (p && v >= 2) GA.drawTallGrass(ctx, p[0], p[1], v, u, P.lawn); }
  for (const [k, b] of Object.entries(S.beds)) {
    const p = vis(k); if (!p) continue;
    const L = sim.bedLook(S, b, d); if (!L) continue;
    if (b.p === 'annual') { const sp = GA.annualSprite(L, u, p[0], p[1]); ctx.drawImage(sp.c, p[0] * u, p[1] * u); if (L.stage === 'dry') GA.drawTeardropBadge(ctx, (p[0] + 0.76) * u, (p[1] + 0.24) * u, u * 0.72); }
    else { const sp = GA.bedSprite(L, u, p[0], p[1]); ctx.drawImage(sp.c, p[0] * u + sp.ox, p[1] * u + sp.oy); }
  }
  for (const [k, v] of Object.entries(S.weeds)) { const p = vis(k); if (p) GA.drawWeeds(ctx, p[0], p[1], v, u); }
  for (const [k, v] of Object.entries(S.leaves)) { const p = vis(k); if (p) GA.drawLeaves(ctx, p[0], p[1], v, u, P.sea); }
  for (const [k, kind] of Object.entries(S.litter)) { const p = vis(k); if (p) GA.drawLitter(ctx, p[0], p[1], kind, u); }
  for (const k of Object.keys(S.covered)) { const p = vis(k); if (p) GA.drawCloth(ctx, p[0], p[1], u); }
  if (inEvent('tulipPlanting', d)) for (const k of gm.tulipTiles) {
    if (S.beds[k]) continue;
    const p = vis(k); if (!p) continue;
    ctx.drawImage(tulipTagCanvas(sim.tulipDesign(gm.bedMap[k], p[0], p[1], sim.yearNo(S)), u), p[0] * u, p[1] * u);
  }
}

function objEntry(ctx, gm, o, x, y, P, u, pl, d, yr, now, night, beacons) {
  const S = gm.S;
  if (o.t === 'tree') {
    const L = sim.plantLook(o, d, yr);
    const wrap = gm.markerMap[x + ',' + y];
    const st = wrap && wrap.wrap ? S.disp[wrap.id] : null;
    const bx = (x + 0.5) * u, by = (y + 0.92) * u;
    const behind = (sp) => { const px = pl.x * u, py = (pl.y - 0.6) * u; return pl.y < y + 0.92 && px > bx + sp.ox + u * 0.2 && px < bx + sp.ox + sp.c.width - u * 0.2 && py > by + sp.oy && py < by; };
    // Painted trees: seasonal art where it exists (it carries its own blossom) and tree-magnolia (painted with white blooms); otherwise only when not in bloom.
    const art = PA.treeArt(o.k, P.sea);
    const painted = art && (!L.bloom || art.endsWith('-' + P.sea) || art === 'tree-magnolia') ? PA.treeSprite(o.k, P.sea, u, x, y) : null;
    if (ART.on && !painted && art) R.fallback.add(art);
    const sp = painted || (() => { const c = treeSprite(o.k, P, u, L); return { c, ox: -u * 0.8, oy: -u * 2.35 }; })();
    const wrapDraw = st
      ? () => GA.drawWrap(ctx, x, y, u, night && st.st === 'ok', st.st === 'dark', R.reduced ? 0 : now)
      : (wrap && wrap.wrap && sim.canInstall(S, wrap.show, d) ? () => GA.drawWrapMarker(ctx, x, y, u) : null);
    if (st && st.st === 'dark') beacons.push({ kind: 'fault', wx: x + 0.8, wy: y - 1.25, cutX: x + 0.5, cutY: y - 0.45 });
    else if (st && st.st === 'set') beacons.push({ kind: 'inspect', wx: x + 0.8, wy: y - 1.25, cutX: x + 0.5, cutY: y - 0.45 });
    return { y: y + 0.95, sil: { c: sp.c, bx, by, ox: sp.ox, oy: sp.oy }, d: () => { const b = behind(sp); if (b) ctx.globalAlpha = 0.45; ctx.drawImage(sp.c, bx + sp.ox, by + sp.oy); ctx.globalAlpha = 1; if (wrapDraw) wrapDraw(); } };
  }
  if (o.t === 'plant') {
    const L = sim.plantLook(o, d, yr);
    if (L.hidden) return { y: y, d: () => {} };
    const sp = GA.plantSprite(o, L, u, x, y);
    const bx = (x + 0.5) * u, by = (y + 0.95) * u;
    const low = PLANTS[o.k] && PLANTS[o.k].size === 'low';
    const thirsty = (o.hp ?? 100) < SURFACE_SHADER_CONFIG.thirst.hpThreshold;
    const shR = low ? 0.26 : o.k === 'conifer' ? 0.36 : o.k === 'bonsai' ? 0.32 : (o.k === 'rhododendron' || o.k === 'camellia' || o.k === 'privet') ? 0.46 : 0.4;
    const sh = L.bare ? null : [x + 0.5, y + (low ? 0.88 : 0.92), shR, low ? 0.48 : 0.72];
    return { y: y + (low ? 0.5 : 0.95), sh, plantSh: !!sh, d: () => { ctx.drawImage(sp.c, bx + sp.ox, by + sp.oy); if (thirsty) GA.drawTeardropBadge(ctx, bx + u * 0.3, by - u * (low ? 0.72 : 1.15), u * 0.78); } };
  }
  const sp = PA.propSprite(o.t, u, x, y);
  if (sp) { const bx = (x + 0.5) * u, by = (y + 0.9) * u; return { y: y + 0.95, sil: { c: sp.c, bx, by, ox: sp.ox, oy: sp.oy }, d: () => ctx.drawImage(sp.c, bx + sp.ox, by + sp.oy) }; }
  return { y: y + 0.95, d: () => ctx.drawImage(objSprite(o, P, u), (x - 0.3) * u, (y - 0.6) * u) };
}
function fixedEntry(ctx, gm, f, P, u) {
  const sp = PA.propSprite(f.t, u, f.x, f.y);
  if (sp) { const bx = (f.x + 0.5) * u, by = (f.y + 0.9) * u; return { y: f.y + 0.95, d: () => ctx.drawImage(sp.c, bx + sp.ox, by + sp.oy) }; }
  return { y: f.y + 0.95, d: () => ctx.drawImage(objSprite(f, P, u), (f.x - 0.3) * u, (f.y - 0.6) * u) };
}
function weddingSetup(ctx, f, u) {
  // Woven cream aisle runner with warm gold trim and scattered rose petals leading to the floral ceremony arch.
  const rx = (f.x + 0.16) * u, ry = (f.y + 0.35) * u, rw = u * 0.68, rh = u * 2.15;
  ctx.fillStyle = 'rgba(24,20,14,0.18)'; ctx.fillRect(rx + u * 0.03, ry + u * 0.03, rw, rh);
  ctx.fillStyle = '#f6f1e4'; ctx.fillRect(rx, ry, rw, rh);
  ctx.fillStyle = '#d4af5e'; ctx.fillRect(rx + u * 0.05, ry, u * 0.04, rh); ctx.fillRect(rx + rw - u * 0.09, ry, u * 0.04, rh);
  ctx.strokeStyle = 'rgba(180,164,132,0.35)'; ctx.lineWidth = Math.max(1, u * 0.015);
  for (let i = 1; i < 9; i++) { const yy = ry + rh * i / 9; ctx.beginPath(); ctx.moveTo(rx + u * 0.09, yy); ctx.lineTo(rx + rw - u * 0.09, yy); ctx.stroke(); }
  for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#f2b8c4' : '#fffaf2'; ctx.beginPath(); ctx.ellipse(rx + rw * (0.2 + (i * 0.29) % 0.6), ry + rh * (0.12 + i * 0.11), u * 0.045, u * 0.03, i, 0, 7); ctx.fill(); }
  // Two chair banks flanking the aisle runner.
  for (let r = 0; r < 2; r++) for (const ox of [-0.95, -0.5, 1.15, 1.6]) {
    const cx = (f.x + ox) * u, cy = (f.y + 1.45 + r * 0.62) * u;
    ctx.fillStyle = '#f4f0ea'; ctx.fillRect(cx, cy - u * 0.3, u * 0.3, u * 0.3);
    ctx.fillStyle = '#c8c0b0'; ctx.fillRect(cx, cy - u * 0.42, u * 0.3, u * 0.12);
  }
  ctx.strokeStyle = '#f4f0ea'; ctx.lineWidth = u * 0.1; ctx.beginPath(); ctx.arc((f.x + 0.5) * u, (f.y + 0.2) * u, u * 0.6, Math.PI, 0); ctx.stroke();
  for (let i = 0; i < 7; i++) { const a = Math.PI + i / 6 * Math.PI; ctx.fillStyle = i % 2 ? '#f2c4cc' : '#ffffff'; ctx.beginPath(); ctx.arc((f.x + 0.5) * u + Math.cos(a) * u * 0.6, (f.y + 0.2) * u + Math.sin(a) * u * 0.6, u * 0.1, 0, 7); ctx.fill(); }
}
function dog(ctx, v, u, now) {
  const dx = v.face === 'left' ? 0.6 : v.face === 'right' ? -0.6 : 0.5, x = (v.x + dx) * u, y = (v.y + 0.05) * u, bob = R.reduced ? 0 : Math.sin(now / 90 + v.id) * u * 0.02;
  ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = Math.max(1, u * 0.015); ctx.beginPath(); ctx.moveTo(v.x * u, (v.y - 0.6) * u); ctx.lineTo(x, y - u * 0.25); ctx.stroke();
  ctx.fillStyle = ['#8a5a2a', '#e8d8b8', '#2a2420'][v.id % 3];
  ctx.beginPath(); ctx.ellipse(x, y - u * 0.18 + bob, u * 0.2, u * 0.1, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + (v.face === 'left' ? -1 : 1) * u * 0.18, y - u * 0.28 + bob, u * 0.08, u * 0.07, 0, 0, 7); ctx.fill();
  ctx.fillRect(x - u * 0.12, y - u * 0.1, u * 0.04, u * 0.1); ctx.fillRect(x + u * 0.08, y - u * 0.1, u * 0.04, u * 0.1);
}

let pre = null;
function prefetch(gm, P, sx0, sy0, sx1, sy1) {
  if (R.bakedFrame === R.frames || R.frames % 3) return;
  const m = 6, out = [];
  for (let cy = Math.max(0, Math.floor((sy0 - m) / CHUNK)); cy <= Math.min(Math.floor((H - 1) / CHUNK), Math.floor((sy1 + m) / CHUNK)); cy++)
    for (let cx = Math.max(0, Math.floor((sx0 - m) / CHUNK)); cx <= Math.min(Math.floor((W - 1) / CHUNK), Math.floor((sx1 + m) / CHUNK)); cx++) out.push([cx, cy]);
  if (out.length > CHUNK_CACHE) return;
  const k0 = R.chunkBakes;
  for (const [cx, cy] of out) { const c = chunkCanvas(gm, cx, cy, P); if (R.chunkBakes !== k0) { if (!pre) { pre = document.createElement('canvas'); pre.width = pre.height = 1; } pre.getContext('2d').drawImage(c, 0, 0, 1, 1); return; } }
}
function toolSwing(ctx, S, pl, since, u) {
  const it = sim.selected(S); if (!it || !ITEMS[it.id] || ITEMS[it.id].kind !== 'tool') return;
  const t = Math.min(1, since / 260), e = t < 0.35 ? t / 0.35 : 1, side = pl.face === 'left' ? -1 : 1, a = (-2.3 + e * 2.5) * side, s = u * 0.62;
  const hx = pl.x * u + (pl.face === 'left' ? -0.28 : pl.face === 'right' ? 0.28 : 0.18) * u, hy = (pl.y - 0.72 + (pl.face === 'up' ? -0.1 : 0)) * u;
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(a); if (side < 0) ctx.scale(-1, 1);
  ctx.globalAlpha = Math.min(1, (1 - t) * 4); ctx.drawImage(iconCanvas(it.id, Math.round(s)), -s * 0.2, -s * 0.85, s, s); ctx.restore();
}
function buildingLabel(ctx, b, sp, u) {
  const a = PA.SIGN_ANCHOR[b.id] || { fx: 0.5, fy: 0.38, fw: 0.5, fs: 0.28, fg: '#f2efe4', bg: '#1f3326', border: '#c8a66a', rot: 0 };
  const cx = sp.x + sp.w * a.fx, cy = sp.y + sp.h * a.fy, mw = Math.max(u * 0.85, sp.w * a.fw);
  const fs = Math.max(8, Math.round(u * a.fs)), bh = Math.ceil(fs * (a.bg ? 1.5 : 1.35));
  const c = cached(`lbl|${b.id}|${b.label}|${Math.round(mw)}|${fs}`, mw + 8, bh + 8, (g) => {
    const px = (mw + 8) / 2, py = (bh + 8) / 2;
    g.font = `600 ${fs}px ${SIGN_FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const tw = g.measureText(b.label).width || 1, pad = a.bg ? u * 0.22 : u * 0.08, sc = Math.min(1, (mw - pad) / tw);
    if (a.bg) {
      const pw = Math.min(mw + 2, tw * sc + pad), ph = fs * 1.38;
      g.fillStyle = a.bg; rpill(g, px - pw / 2, py - ph / 2, pw, ph, Math.max(2, ph * 0.2)); g.fill();
      g.strokeStyle = a.border || '#c8a66a'; g.lineWidth = Math.max(1, u * 0.025); g.stroke();
    }
    g.save(); g.translate(px, py); g.scale(sc, 1);
    if (!a.bg) { g.fillStyle = 'rgba(255,244,218,0.42)'; g.fillText(b.label, 0, fs * 0.05 + 0.8); }
    g.fillStyle = a.fg; g.fillText(b.label, 0, fs * 0.04);
    g.restore();
  });
  const lx = Math.round(cx - c.width / 2), ly = Math.round(cy - c.height / 2);
  if (a.rot) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(a.rot); ctx.drawImage(c, -c.width / 2, -c.height / 2); ctx.restore(); }
  else ctx.drawImage(c, lx, ly);
  R.signs.push({ id: b.id, x: lx, y: ly, w: c.width, h: c.height, bg: a.bg || null, fx: a.fx, fy: a.fy, rot: a.rot || 0 });
}
function sunShadow(S) {
  const f = Math.max(0, Math.min(1, (S.time / 60 - 6) / 14)), sx = (f - 0.5) * 1.8, sy = 0.34 + Math.abs(sx) * 0.12, day = 1 - sim.darkness(S);
  const wx = S.weather === 'rain' || S.weather === 'snow' || S.weather === 'storm' || S.weather === 'ice' ? 0.3 : S.weather === 'fog' ? 0.45 : 1;
  return { sx, sy, a: 0.26 * day * day * wx };
}
const sils = new WeakMap();
function silhouette(c) {
  let s = sils.get(c);
  if (!s) { s = document.createElement('canvas'); s.width = c.width; s.height = c.height; const g = s.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#0c1410'; g.fillRect(0, 0, s.width, s.height); sils.set(c, s); }
  return s;
}
function silShadow(ctx, it, u, sun) { const m = ctx.getTransform(); ctx.setTransform(1, 0, -sun.sx * 0.85, -sun.sy * 0.85, m.e + it.bx, m.f + it.by); ctx.globalAlpha = sun.a; ctx.drawImage(silhouette(it.c), it.ox, it.oy); ctx.globalAlpha = 1; ctx.setTransform(m); }
function blobShadow(ctx, x, y, r, u, sun, mult = 1) {
  const a = Math.min(0.46, sun.a * 1.55 * mult), sx = (x + sun.sx * 0.12) * u, sy = (y - 0.04) * u;
  ctx.fillStyle = '#0c1410';
  ctx.globalAlpha = a * 0.45; ctx.beginPath(); ctx.ellipse(sx, sy, r * u * 1.12, r * u * 0.42, 0, 0, 7); ctx.fill();
  ctx.globalAlpha = a * 0.72; ctx.beginPath(); ctx.ellipse(sx, sy, r * u * 0.86, r * u * 0.31, 0, 0, 7); ctx.fill();
  ctx.globalAlpha = 1;
}
function rpill(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath(); ctx.moveTo(x + rad, y); ctx.arcTo(x + w, y, x + w, y + h, rad); ctx.arcTo(x + w, y + h, x, y + h, rad); ctx.arcTo(x, y + h, x, y, rad); ctx.arcTo(x, y, x + w, y, rad); ctx.closePath();
}
function footing(ctx, b, u, snow = false) {
  const F = SURFACE_SHADER_CONFIG.footing, rgb = snow ? '28,38,52' : '16,20,14', baseA = snow ? F.snowAlpha : F.alpha;
  ctx.save();
  if (F.circular.includes(b.id)) {
    const cx = (b.x + b.w * 0.5) * u, cy = (b.y + b.h - 0.34) * u, rx = Math.max(u * 0.42, b.w * 0.42 * u), ry = Math.min(b.h * 0.24, b.id === 'carillon' ? 0.38 : 0.66) * u;
    ctx.translate(cx, cy); ctx.scale(1, ry / rx);
    const gr = ctx.createRadialGradient(0, 0, rx * 0.16, 0, 0, rx);
    gr.addColorStop(0, `rgba(${rgb},${(baseA * 1.05).toFixed(3)})`); gr.addColorStop(0.58, `rgba(${rgb},${(baseA * 0.46).toFixed(3)})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
  } else for (let i = 0; i < 3; i++) {
    const ix = (0.12 + i * 0.09) * u, fw = Math.max(u * 0.4, b.w * u - ix * 2), fh = Math.max(u * 0.24, (0.62 - i * 0.12) * u);
    ctx.fillStyle = `rgba(${rgb},${(baseA * (0.28 + i * 0.08)).toFixed(3)})`;
    rpill(ctx, b.x * u + ix, (b.y + b.h - 0.5 + i * 0.05) * u, fw, fh, fh * 0.48); ctx.fill();
  }
  if (F.doorMats && F.doorMats.includes(b.id) && b.door) {
    const dfx = { barn: 0.5, greenhouse: 0.5, welcome: 0.5, storage: 0.41, cafe: 0.38 }[b.id] ?? 0.5;
    const mx = (b.x + b.w * dfx) * u, my = (b.y + b.h - 0.06) * u;
    const mw = (b.id === 'barn' || b.id === 'storage' ? 1.78 : 1.38) * u, mh = u * 0.66, x0 = mx - mw / 2;
    ctx.fillStyle = `rgba(${rgb},${(snow ? 0.14 : 0.24).toFixed(2)})`;
    rpill(ctx, x0 - u * 0.04, my + u * 0.04, mw + u * 0.08, mh + u * 0.04, u * 0.12); ctx.fill();
    ctx.fillStyle = snow ? '#cbc4b6' : '#c4ba9e';
    rpill(ctx, x0, my, mw, mh, u * 0.1); ctx.fill();
    const stones = [[0.04, 0.08, 0.44, 0.4, '#d6ceb8'], [0.51, 0.08, 0.45, 0.38, '#c8bea4'], [0.04, 0.52, 0.32, 0.4, '#bfb49a'], [0.39, 0.5, 0.57, 0.42, '#d2c9b2']];
    for (const [sx, sy, sw, sh, col] of stones) {
      ctx.fillStyle = col;
      rpill(ctx, x0 + mw * sx, my + mh * sy, mw * sw, mh * sh, u * 0.05); ctx.fill();
      ctx.fillStyle = 'rgba(248,244,232,0.34)';
      ctx.fillRect(x0 + mw * sx + u * 0.03, my + mh * sy + u * 0.02, mw * sw - u * 0.06, Math.max(1, u * 0.025));
    }
    ctx.strokeStyle = rgba(SURFACE_SHADER_CONFIG.flora.contour, 0.28); ctx.lineWidth = Math.max(1, u * 0.02);
    rpill(ctx, x0, my, mw, mh, u * 0.1); ctx.stroke();
  }
  ctx.restore();
}
function tileOverlay(g, v, x, y, u, at, gm) {
  const px = x * u, py = y * u, gl = rgba(SURFACE_SHADER_CONFIG.flora.contour, SURFACE_SHADER_CONFIG.flora.contourAlpha);
  const fr = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(a, b, w, h); };
  if (v === G.RAIL) {
    const h = at(x - 1, y) === G.RAIL || at(x + 1, y) === G.RAIL;
    for (let i = 0; i < 3; i++) { const c = i % 2 ? '#543c29' : '#4a3424'; h ? fr(px + (i + 0.15) * u / 3, py + u * 0.3, u * 0.1, u * 0.4, c) : fr(px + u * 0.3, py + (i + 0.15) * u / 3, u * 0.4, u * 0.1, c); }
    if (h) { fr(px, py + u * 0.38, u, u * 0.05, '#aeb4bc'); fr(px, py + u * 0.58, u, u * 0.05, '#aeb4bc'); fr(px, py + u * 0.38, u, Math.max(1, u * 0.018), '#e0e4ea'); }
    else { fr(px + u * 0.38, py, u * 0.05, u, '#aeb4bc'); fr(px + u * 0.58, py, u * 0.05, u, '#aeb4bc'); fr(px + u * 0.38, py, Math.max(1, u * 0.018), u, '#e0e4ea'); }
    return;
  }
  const bw = v === G.BOARDWALK, pw = v === G.BRIDGE && gm.world.zoneId(x, y) === 'pinewind', fm = pw && y <= 61 && x <= 71, cl = pw && y >= 70, st = fm || cl;
  const op = (nx, ny) => at(nx, ny) !== v && (bw || (at(nx, ny) !== G.PATH && at(nx, ny) !== G.STONE));
  const openN = op(x, y - 1), openS = op(x, y + 1), openW = !bw && op(x - 1, y), openE = !bw && op(x + 1, y);
  if (openS) {
    const shH = u * (bw ? 0.42 : 0.34), gr = g.createLinearGradient(px, py + u * 0.92, px, py + u + shH);
    gr.addColorStop(0, bw ? 'rgba(10,12,10,0.48)' : 'rgba(14,22,26,0.42)'); gr.addColorStop(0.55, bw ? 'rgba(10,12,10,0.2)' : 'rgba(14,22,26,0.16)'); gr.addColorStop(1, 'rgba(10,12,10,0)');
    fr(px, py + u * 0.92, u, shH + u * 0.08, gr);
    if (bw && x % 3 === 1) { g.fillStyle = '#6f6a60'; g.beginPath(); g.moveTo(px + u * 0.28, py + u); g.lineTo(px + u * 0.72, py + u); g.lineTo(px + u * 0.64, py + u * 1.38); g.lineTo(px + u * 0.36, py + u * 1.38); g.closePath(); g.fill(); fr(px + u * 0.3, py + u, u * 0.14, u * 0.34, '#9a9386'); }
    else if (fm) { g.fillStyle = 'rgba(18,30,36,0.34)'; g.beginPath(); g.arc(px + u * 0.5, py + u * 1.02, u * 0.34, 0, Math.PI); g.fill(); g.strokeStyle = 'rgba(218,228,224,0.35)'; g.lineWidth = Math.max(1, u * 0.03); g.beginPath(); g.arc(px + u * 0.5, py + u * 1.02, u * 0.22, 0.15, Math.PI - 0.15); g.stroke(); }
  }
  if (st) {
    fr(px, py, u, u, cl ? '#cbc4b6' : '#b7ae9c');
    const ag = g.createLinearGradient(px, py, px + u, py + u); ag.addColorStop(0, rgba('#f4efe2', 0.24)); ag.addColorStop(0.5, rgba('#ffffff', 0.04)); ag.addColorStop(1, rgba('#423124', 0.2)); fr(px, py, u, u, ag);
    g.strokeStyle = gl; g.lineWidth = Math.max(1, u * 0.02);
    for (let r = 0; r < 2; r++) { const ry = py + r * u * 0.5, off = r ? 0.35 : 0; g.strokeRect(px + 0.5, ry + 0.5, u * (0.5 + off * 0.25), u * 0.48); g.strokeRect(px + u * (0.5 + off * 0.25), ry + 0.5, u * (0.5 - off * 0.25), u * 0.48); fr(px + u * 0.04, ry + u * 0.03, u * 0.42, Math.max(1, u * 0.02), rgba('#f4efe2', 0.22)); }
  } else {
    const deck = bw ? '#a68259' : '#9c754b', vert = !bw && (at(x, y - 1) === v || at(x, y + 1) === v), np = 7;
    for (let i = 0; i < np; i++) {
      const col = shade(deck, (noise(x, y, 210 + i) - 0.5) * 0.13), p0 = i * u / np, pw2 = u / np + 0.5;
      if (vert) { fr(px, py + p0, u, pw2, col); fr(px, py + p0, u, Math.max(1, u * 0.016), rgba('#f2d8b2', 0.2)); fr(px, py + p0 + pw2 - 1, u, Math.max(1, u * 0.02), gl); }
      else { fr(px + p0, py, pw2, u, col); fr(px + p0, py, Math.max(1, u * 0.016), u, rgba('#f2d8b2', 0.2)); fr(px + p0 + pw2 - 1, py, Math.max(1, u * 0.02), u, gl); }
    }
  }
  const railH = (ry, top) => {
    const rw = u * 0.12;
    if (st) {
      g.fillStyle = cl ? '#aaa294' : '#8f8676'; g.beginPath(); g.moveTo(px, ry + rw); g.quadraticCurveTo(px + u * 0.5, ry - u * 0.05, px + u, ry + rw); g.lineTo(px + u, ry + rw + u * 0.05); g.lineTo(px, ry + rw + u * 0.05); g.closePath(); g.fill();
      g.strokeStyle = cl ? '#e6e0d2' : '#d6cfc0'; g.lineWidth = Math.max(1.5, u * 0.036); g.beginPath(); g.moveTo(px, ry + rw * 0.5); g.quadraticCurveTo(px + u * 0.5, ry - u * 0.05, px + u, ry + rw * 0.5); g.stroke();
      fr(px, ry + rw, u, u * 0.035, rgba('#423124', 0.34));
    } else if (pw) {
      g.fillStyle = '#6c492c'; g.beginPath(); g.moveTo(px, ry + rw); g.quadraticCurveTo(px + u * 0.5, ry - u * 0.05, px + u, ry + rw); g.lineTo(px + u, ry + rw + u * 0.04); g.lineTo(px, ry + rw + u * 0.04); g.closePath(); g.fill();
      g.strokeStyle = '#d6b07c'; g.lineWidth = Math.max(1.5, u * 0.036); g.beginPath(); g.moveTo(px, ry + rw * 0.5); g.quadraticCurveTo(px + u * 0.5, ry - u * 0.05, px + u, ry + rw * 0.5); g.stroke();
    } else {
      fr(px, ry, u, rw, bw ? '#5c646a' : '#5e4128'); fr(px, ry, u, Math.max(1.5, u * 0.04), '#c9a67a'); fr(px, ry + rw - Math.max(1, u * 0.025), u, Math.max(1, u * 0.025), rgba('#423124', 0.42));
      if (bw) for (const ox of [0.16, 0.5, 0.84]) fr(px + ox * u - u * 0.025, ry + (top ? rw : -u * 0.04), u * 0.05, u * 0.07, '#4e555a');
    }
  };
  const railV = (rx) => { const rw = u * 0.11; fr(rx, py, rw, u, st ? (cl ? '#aaa294' : '#8f8676') : '#5e4128'); fr(rx, py, Math.max(1.5, u * 0.036), u, st ? (cl ? '#e6e0d2' : '#d6cfc0') : '#c9a67a'); fr(rx + rw - Math.max(1, u * 0.022), py, Math.max(1, u * 0.022), u, rgba('#423124', st ? 0.32 : 0.4)); };
  if (openN) railH(py, true); if (openS) railH(py + u * 0.88, false); if (openW) railV(px); if (openE) railV(px + u * 0.89);
}
function envVignettes(g, cx, cy, u, snow) {
  const x0 = cx * CHUNK, y0 = cy * CHUNK, x1 = x0 + CHUNK, y1 = y0 + CHUNK;
  const hit = (ax, ay, bx, by) => bx >= x0 - 1 && ax <= x1 + 1 && by >= y0 - 1 && ay <= y1 + 1;
  const gl = rgba(SURFACE_SHADER_CONFIG.flora.contour, 0.3), lw = Math.max(1, u * 0.02);
  const fr = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const railSpan = (ax, ay, bx, by) => {
    const vert = ax === bx, n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay)));
    g.strokeStyle = '#6c4b2e'; g.lineWidth = Math.max(2, u * 0.09); g.lineCap = 'round';
    for (const off of [-0.08, 0.04]) { g.beginPath(); g.moveTo(ax * u + (vert ? off * u : 0), ay * u + (vert ? 0 : off * u)); g.lineTo(bx * u + (vert ? off * u : 0), by * u + (vert ? 0 : off * u)); g.stroke(); }
    g.strokeStyle = '#a47d52'; g.lineWidth = Math.max(1, u * 0.032);
    g.beginPath(); g.moveTo(ax * u, ay * u - u * 0.09); g.lineTo(bx * u, by * u - u * 0.09); g.stroke();
    for (let i = 0; i <= n; i++) {
      const px = (ax + (bx - ax) * i / n) * u, py = (ay + (by - ay) * i / n) * u;
      fr(px - u * 0.07, py - u * 0.24, u * 0.14, u * 0.34, '#5a3d24'); fr(px - u * 0.07, py - u * 0.24, u * 0.05, u * 0.32, '#8b6440');
    }
  };
  // 1) Maintenance Yard split-rail perimeter fencing (3-tile north/west/SE gates), pine-straw bale stacks, coiled hose & SERVICE_WEST gravel ruts.
  if (hit(78, 56, 118, 75)) {
    g.save();
    // Subtle gravel cart wheel ruts exiting SERVICE_WEST.
    const ruts = [[103.5, 67.5], [92.5, 67.5], [84.5, 63.5], [79.5, 57.5]];
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [ox, oy, col, w] of [[0, -0.22, 'rgba(66,49,36,0.17)', 0.12], [0, 0.22, 'rgba(66,49,36,0.17)', 0.12], [0, 0, 'rgba(226,216,196,0.16)', 0.16]]) {
      g.strokeStyle = col; g.lineWidth = u * w; g.beginPath();
      ruts.forEach(([rx, ry], i) => (i ? g.lineTo((rx + ox) * u, (ry + oy) * u) : g.moveTo((rx + ox) * u, (ry + oy) * u)));
      g.stroke();
    }
    // Split-rail fence enclosing 102..117, 59..74 with open 3-tile SERVICE (x=105..108) & SERVICE_WEST (y=66..69) gates.
    railSpan(102.1, 59.15, 105, 59.15); railSpan(108.1, 59.15, 117.85, 59.15);
    railSpan(102.1, 74.85, 114.5, 74.85);
    railSpan(102.1, 59.15, 102.1, 65.85); railSpan(102.1, 69.15, 102.1, 74.85);
    railSpan(117.85, 59.15, 117.85, 74.85);
    // Pine-straw bale stacks & coiled hose tucked cleanly along yard perimeter.
    for (const [bx, by] of [[102.6, 62.6], [103.25, 62.8], [102.9, 62.25], [116.5, 63.4], [116.5, 64.1]]) {
      const px = bx * u, py = by * u;
      fr(px - u * 0.28, py - u * 0.16, u * 0.56, u * 0.34, 'rgba(24,18,12,0.2)');
      fr(px - u * 0.3, py - u * 0.2, u * 0.56, u * 0.32, '#c88d3e'); fr(px - u * 0.3, py - u * 0.2, u * 0.56, u * 0.09, '#dfad5e');
      g.strokeStyle = gl; g.lineWidth = lw; g.strokeRect(px - u * 0.3, py - u * 0.2, u * 0.56, u * 0.32);
      fr(px - u * 0.14, py - u * 0.2, u * 0.04, u * 0.32, '#6c4928'); fr(px + u * 0.1, py - u * 0.2, u * 0.04, u * 0.32, '#6c4928');
    }
    g.strokeStyle = '#345e3c'; g.lineWidth = Math.max(2, u * 0.065);
    for (const r of [0.22, 0.14]) { g.beginPath(); g.ellipse(116.7 * u, 65.4 * u, u * r, u * r * 0.72, 0, 0, Math.PI * 2); g.stroke(); }
    g.restore();
  }
  // 2) Weyerhaeuser Bonsai Garden crushed-stone gravel apron beneath all 7 bonsai benches.
  if (hit(79, 52, 85, 57)) {
    g.save();
    const px = 79.7 * u, py = 52.8 * u, pw = 4.45 * u, ph = 3.35 * u;
    g.fillStyle = snow ? '#d6dadf' : '#c6beae'; rpill(g, px, py, pw, ph, u * 0.22); g.fill();
    g.strokeStyle = '#7e5a38'; g.lineWidth = Math.max(2, u * 0.09); rpill(g, px, py, pw, ph, u * 0.22); g.stroke();
    g.strokeStyle = '#b48c5e'; g.lineWidth = Math.max(1, u * 0.03); rpill(g, px + u * 0.02, py + u * 0.02, pw - u * 0.04, ph - u * 0.04, u * 0.2); g.stroke();
    for (let i = 0; i < 36; i++) {
      const gx = px + (0.08 + noise(i, 41) * 0.84) * pw, gy = py + (0.08 + noise(i, 42) * 0.84) * ph;
      fr(gx, gy, u * 0.06, u * 0.045, i % 2 ? 'rgba(92,84,72,0.28)' : 'rgba(248,244,232,0.34)');
    }
    g.restore();
  }
  // 3) Sugg Model Train Garden interior (x:78..82, y:33..35): miniature Malvern Brick & Tile kiln + Wisconsin-Arkansas Lumber mill.
  if (hit(77, 32, 84, 37)) {
    g.save();
    const tx = 78.08 * u, ty = 33.08 * u, tw = 4.84 * u, th = 2.84 * u;
    g.fillStyle = snow ? '#cfd4da' : '#b8ae9c'; rpill(g, tx, ty, tw, th, u * 0.16); g.fill();
    g.strokeStyle = gl; g.lineWidth = lw; rpill(g, tx, ty, tw, th, u * 0.16); g.stroke();
    for (let i = 0; i < 32; i++) fr(tx + (0.06 + noise(i, 61) * 0.88) * tw, ty + (0.06 + noise(i, 62) * 0.88) * th, u * 0.055, u * 0.04, i % 2 ? 'rgba(84,76,66,0.24)' : 'rgba(246,242,230,0.28)');
    // Malvern Brick & Tile miniature beehive kiln, chimney & brick stack (west half).
    const kx = 79.15 * u, ky = 34.45 * u;
    g.fillStyle = 'rgba(24,18,12,0.22)'; g.beginPath(); g.ellipse(kx + u * 0.06, ky + u * 0.08, u * 0.54, u * 0.24, 0, 0, 7); g.fill();
    g.fillStyle = '#a85137'; g.beginPath(); g.arc(kx, ky - u * 0.12, u * 0.44, Math.PI, 0); g.lineTo(kx + u * 0.44, ky + u * 0.08); g.lineTo(kx - u * 0.44, ky + u * 0.08); g.closePath(); g.fill();
    g.fillStyle = '#c86c4c'; g.beginPath(); g.arc(kx - u * 0.12, ky - u * 0.18, u * 0.22, Math.PI, 0); g.fill();
    g.fillStyle = '#3c2920'; g.beginPath(); g.arc(kx, ky + u * 0.08, u * 0.15, Math.PI, 0); g.fill();
    // Brick smokestack & stacked bricks.
    fr(79.72 * u, 33.32 * u, u * 0.2, u * 1.05, '#964630'); fr(79.72 * u, 33.32 * u, u * 0.07, u * 1.05, '#bc6446');
    fr(79.68 * u, 33.26 * u, u * 0.28, u * 0.08, '#5a3a2c');
    for (let i = 0; i < 3; i++) fr((78.32 + i * 0.16) * u, 34.92 * u, u * 0.14, u * 0.22, i % 2 ? '#b85a3a' : '#9c482e');
    // Wisconsin-Arkansas Lumber miniature sawmill shed + golden lumber stack + felled logs (east half).
    const mx = 80.75 * u, my = 33.58 * u;
    fr(mx + u * 0.06, my + u * 0.65, u * 1.24, u * 0.56, 'rgba(24,18,12,0.2)');
    fr(mx, my + u * 0.46, u * 1.24, u * 0.68, '#8a643f'); fr(mx, my + u * 0.46, u * 0.52, u * 0.68, '#a67b4f');
    fr(mx + u * 0.36, my + u * 0.72, u * 0.36, u * 0.42, '#423022');
    g.fillStyle = '#5a6468'; g.beginPath(); g.moveTo(mx - u * 0.08, my + u * 0.5); g.lineTo(mx + u * 0.62, my + u * 0.06); g.lineTo(mx + u * 1.32, my + u * 0.5); g.closePath(); g.fill();
    g.fillStyle = '#758287'; g.beginPath(); g.moveTo(mx - u * 0.08, my + u * 0.5); g.lineTo(mx + u * 0.62, my + u * 0.06); g.lineTo(mx + u * 0.62, my + u * 0.5); g.closePath(); g.fill();
    // Golden cut lumber stack & log pile.
    for (let i = 0; i < 4; i++) { fr(82.12 * u, (34.48 + i * 0.11) * u, u * 0.56, u * 0.085, i % 2 ? '#dfb86e' : '#c69a50'); }
    for (let i = 0; i < 3; i++) { g.fillStyle = '#6c492b'; g.beginPath(); g.ellipse((81.0 + i * 0.24) * u, 35.22 * u, u * 0.2, u * 0.075, 0, 0, 7); g.fill(); }
    g.restore();
  }
  // 4) Perry Wildflower Overlook west stone parapet framing Lake Hamilton (x=9, y=41..47).
  if (hit(8, 40, 11, 49)) {
    g.save();
    const px = 8.95 * u, py = 41.2 * u, pw = u * 0.36, ph = 6.6 * u;
    fr(px + u * 0.06, py + u * 0.06, pw, ph, 'rgba(18,22,20,0.28)');
    fr(px, py, pw, ph, '#9c9484'); fr(px, py, pw * 0.45, ph, '#bfb8a8');
    g.strokeStyle = gl; g.lineWidth = lw;
    for (let y = 41.2; y < 47.6; y += 0.55) {
      fr(px + u * 0.02, y * u, pw - u * 0.04, u * 0.5, y % 1.1 < 0.55 ? '#b4ac9a' : '#a69e8c');
      fr(px + u * 0.02, y * u, pw * 0.5, u * 0.12, '#dcd5c4');
      g.strokeRect(px, y * u, pw, u * 0.52);
    }
    for (const pyy of [41.2, 44.3, 47.4]) {
      fr(px - u * 0.06, pyy * u - u * 0.08, pw + u * 0.12, u * 0.42, '#cfc8b6');
      fr(px - u * 0.06, pyy * u - u * 0.08, pw + u * 0.12, u * 0.12, '#e6e0d0');
      g.strokeRect(px - u * 0.06, pyy * u - u * 0.08, pw + u * 0.12, u * 0.42);
    }
    g.restore();
  }
}
function drawTrainCulvert(g, u) {
  // Miniature Ouachita sandstone tunnel/culvert arching over the north Sugg Model Train track (x=79.7..81.3, y=32).
  const cx = 80.5 * u, by = 32.86 * u, w = u * 1.46, h = u * 0.96, gl = rgba(SURFACE_SHADER_CONFIG.flora.contour, 0.34);
  g.save();
  g.fillStyle = 'rgba(18,16,12,0.28)'; g.fillRect(cx - w / 2, by - u * 0.08, w, u * 0.16);
  g.fillStyle = '#8b8476'; g.beginPath();
  g.moveTo(cx - w / 2, by); g.lineTo(cx - w / 2, by - h * 0.72); g.quadraticCurveTo(cx, by - h * 1.08, cx + w / 2, by - h * 0.72); g.lineTo(cx + w / 2, by);
  g.lineTo(cx + w * 0.24, by); g.arc(cx, by - u * 0.14, w * 0.24, 0, Math.PI, true); g.lineTo(cx - w / 2, by); g.closePath(); g.fill();
  g.strokeStyle = gl; g.lineWidth = Math.max(1, u * 0.022); g.stroke();
  g.fillStyle = '#b4ac9a'; g.beginPath(); g.moveTo(cx - w * 0.44, by - h * 0.66); g.quadraticCurveTo(cx, by - h * 0.98, cx + w * 0.44, by - h * 0.66); g.lineTo(cx + w * 0.36, by - h * 0.56); g.quadraticCurveTo(cx, by - h * 0.84, cx - w * 0.36, by - h * 0.56); g.closePath(); g.fill();
  g.fillStyle = '#4e7238'; g.beginPath(); g.ellipse(cx - u * 0.24, by - h * 0.78, u * 0.22, u * 0.1, -0.2, 0, 7); g.fill();
  g.fillStyle = '#6b944a'; g.beginPath(); g.ellipse(cx + u * 0.18, by - h * 0.76, u * 0.18, u * 0.08, 0.2, 0, 7); g.fill();
  g.restore();
}
function bubble(ctx, x, y, text, u, col) {
  ctx.fillStyle = col; ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = Math.max(1.5, u * 0.04); ctx.beginPath(); ctx.arc(x, y, u * 0.22, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2a1f16'; ctx.font = `bold ${Math.round(u * 0.3)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + u * 0.02);
}
function weather(ctx, S, now, dt) {
  const w = R.canvas.width, h = R.canvas.height, wx = S.weather;
  if (wx !== 'rain' && wx !== 'storm' && wx !== 'snow' && wx !== 'ice') return;
  const rain = wx !== 'snow', n = R.reduced ? 40 : wx === 'storm' ? 200 : rain ? 140 : 110, slant = wx === 'storm' ? 9 : 4;
  if (rain) { ctx.strokeStyle = 'rgba(215,230,255,0.62)'; ctx.lineWidth = 1.4 * R.dpr; ctx.beginPath(); } else ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < n; i++) {
    const x = (noise(i, 1) * w + (R.reduced ? 0 : now * 0.05 * (rain ? 0.3 : 0.4) + (rain ? 0 : Math.sin(now / 900 + i) * 12 * R.dpr))) % w;
    const y = (noise(i, 2) * h + (R.reduced ? 0 : now * (rain ? 0.9 : 0.1))) % h;
    if (rain) { ctx.moveTo(x, y); ctx.lineTo(x - slant * R.dpr, y + 18 * R.dpr); }
    else { ctx.beginPath(); ctx.arc(x, y, (1.4 + noise(i, 3) * 1.6) * R.dpr, 0, 7); ctx.fill(); }
  }
  if (rain) ctx.stroke();
}
function waterFx(ctx, gm, sx0, sy0, sx1, sy1, u, now) {
  const g = gm.world.g; ctx.save();
  for (let y = Math.max(0, sy0); y <= Math.min(H - 1, sy1); y++) for (let x = Math.max(0, sx0); x <= Math.min(W - 1, sx1); x++) {
    const v = g[y * W + x]; if (v !== G.WATER && v !== G.DEEP && v !== G.POND && v !== G.STREAM) continue;
    const n = noise(x, y, 77);
    if (v === G.STREAM && !R.reduced) { const ph = (now / 1200 + n) % 1; ctx.globalAlpha = 0.35 * Math.sin(ph * Math.PI); ctx.fillStyle = '#e8f6f2'; ctx.fillRect((x + 0.15 + noise(x, y, 78) * 0.6) * u, (y + ph) * u, Math.max(1, u * 0.04), u * 0.26); }
    if (v === G.POND && n < 0.18) { const t = R.reduced ? 0 : now / 3000 + n * 30; ctx.globalAlpha = 0.85; ctx.fillStyle = n < 0.06 ? '#f4f0ea' : n < 0.12 ? '#e8702a' : '#f0b030'; ctx.beginPath(); ctx.ellipse((x + 0.5 + Math.cos(t) * 0.3) * u, (y + 0.5 + Math.sin(t * 1.3) * 0.25) * u, u * 0.12, u * 0.045, t + Math.PI / 2, 0, 7); ctx.fill(); continue; }
    if (n < 0.45) {
      const tw = R.reduced ? 0.5 : Math.max(0, Math.sin(now / 520 + n * 40)); if (tw < 0.05) continue;
      ctx.globalAlpha = 0.75 * tw * tw; ctx.fillStyle = '#ffffff';
      const gx = (x + 0.15 + noise(x, y, 79) * 0.7) * u, gy = (y + 0.15 + noise(x, y, 80) * 0.7) * u, r = u * (0.05 + 0.05 * tw);
      ctx.beginPath(); ctx.moveTo(gx - r * 2.2, gy); ctx.lineTo(gx, gy - r * 0.7); ctx.lineTo(gx + r * 2.2, gy); ctx.lineTo(gx, gy + r * 0.7); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}
function drawParticles(ctx, u, dt) {
  R.particles = R.particles.filter((p) => (p.life -= dt) > 0);
  for (const p of R.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.ring) { const t = 1 - p.life / p.max; ctx.globalAlpha = (1 - t) * 0.8; ctx.strokeStyle = p.col; ctx.lineWidth = Math.max(1, u * 0.04 * (1 - t)); ctx.beginPath(); ctx.ellipse(p.x * u, p.y * u, u * (0.15 + t * 0.45), u * (0.06 + t * 0.18), 0, 0, 7); ctx.stroke(); }
    else if (p.heart) { const t = 1 - p.life / p.max, s = p.s * u, hx = (p.x + Math.sin(t * 9 + p.s * 40) * 0.08) * u, hy = p.y * u; ctx.globalAlpha = Math.min(1, (1 - t) * 2.5); ctx.fillStyle = '#e8506a'; ctx.strokeStyle = '#5a1a26'; ctx.lineWidth = Math.max(1, u * 0.025); ctx.beginPath(); ctx.moveTo(hx, hy + s * 0.35); ctx.bezierCurveTo(hx - s * 0.9, hy - s * 0.25, hx - s * 0.35, hy - s * 0.85, hx, hy - s * 0.3); ctx.bezierCurveTo(hx + s * 0.35, hy - s * 0.85, hx + s * 0.9, hy - s * 0.25, hx, hy + s * 0.35); ctx.fill(); ctx.stroke(); }
    else {
      p.vy += 0.0055 * dt; if (p.ground && p.y > p.ground && p.vy > 0) { p.y = p.ground; p.vy *= -0.35; p.vx *= 0.6; }
      ctx.globalAlpha = Math.min(1, p.life / 10); ctx.fillStyle = p.col;
      if (p.round) { ctx.beginPath(); ctx.arc(p.x * u, p.y * u, p.s * u * 0.5, 0, 7); ctx.fill(); } else { ctx.save(); ctx.translate(p.x * u, p.y * u); ctx.rotate(p.life * 0.3); ctx.fillRect(-p.s * u / 2, -p.s * u / 4, p.s * u, p.s * u / 2); ctx.restore(); }
      if (p.spark) { ctx.globalAlpha *= 0.4; ctx.beginPath(); ctx.arc(p.x * u, p.y * u, p.s * u * 1.3, 0, 7); ctx.fill(); }
    }
  }
  ctx.globalAlpha = 1;
}

const NS = 4;
const gradSprites = new Map();
function gradSprite(col) {
  let c = gradSprites.get(col);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (col === 'hole') { gr.addColorStop(0, 'rgba(0,0,0,0.98)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.72)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); }
  else { gr.addColorStop(0, rgba(mix(col, '#ffffff', 0.55), 0.92)); gr.addColorStop(0.42, rgba(col, 0.45)); gr.addColorStop(1, rgba(col, 0)); }
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); gradSprites.set(col, c); return c;
}
let fogC = null;
function fogSprite() {
  if (fogC) return fogC;
  fogC = document.createElement('canvas'); fogC.width = fogC.height = 256;
  const g = fogC.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = noise(i, 11) * 256, y = noise(i, 12) * 256, r = 40 + noise(i, 13) * 70;
    for (const [ox, oy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256], [256, 256], [-256, -256], [256, -256], [-256, 256]]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, 'rgba(240,244,246,0.5)'); gr.addColorStop(1, 'rgba(240,244,246,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    }
  }
  return fogC;
}
function todTint(t, ls) {
  if (t < 450) return ['#ff9a7a', 0.2 * (450 - t) / 90];
  if (ls) return t < 930 ? null : t < 1010 ? ['#ffa848', 0.24 * (t - 930) / 80] : t < 1065 ? ['#9a5a9a', 0.14 * (1065 - t) / 55] : null;
  return t < 960 ? null : t < 1110 ? ['#ffa848', 0.3 * (t - 960) / 150] : t < 1220 ? [t < 1160 ? '#e8806a' : '#9a5a9a', 0.15] : null;
}
const HL_GLOW = ['#ff5a6a', '#ffd860', '#6ae0ff', '#8aff8a', '#ff8ae0', '#ffffff'];
function nightPass(ctx, gm, P, cam, now, lit, beacons) {
  const S = gm.S, d = sim.darkness(S), ls = inEvent('lights', sim.doy(S));
  const fog = S.weather === 'fog' && S.time < 720 ? Math.min(1, (720 - S.time) / 200) : 0;
  const W2 = R.canvas.width, H2 = R.canvas.height, u = R.u, w = Math.ceil(W2 / NS), h = Math.ceil(H2 / NS);
  const darkPass = d > 0.01;
  let target = R.nightEl;
  if (darkPass) {
    if (!R.nightBuf) R.nightBuf = document.createElement('canvas');
    target = R.nightBuf;
    if (R.nightEl && (R.nightEl.width !== 1 || R.nightEl.height !== 1)) { R.nightEl.width = R.nightEl.height = 1; R.nightEl.getContext('2d').clearRect(0, 0, 1, 1); }
  }
  if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
  const n = target.getContext('2d');
  n.globalCompositeOperation = 'source-over'; n.globalAlpha = 1; n.clearRect(0, 0, w, h); R.nightOn = true;
  const tt = todTint(S.time, ls);
  if (tt) { n.fillStyle = rgba(tt[0], tt[1]); n.fillRect(0, 0, w, h); }
  if (S.weather === 'rain' || S.weather === 'storm') { n.fillStyle = 'rgba(40,52,72,0.22)'; n.fillRect(0, 0, w, h); }
  if (S.weather === 'snow' || S.weather === 'ice') { n.fillStyle = 'rgba(214,226,240,0.14)'; n.fillRect(0, 0, w, h); }
  if (S.weather === 'heat') { n.fillStyle = 'rgba(255,220,150,0.08)'; n.fillRect(0, 0, w, h); }
  if (fog) {
    const f = fogSprite(), fs = 256 * u / 64 / NS;
    for (const [sp, a, k] of [[0.006, 0.55, 0], [0.011, 0.4, 1]]) {
      n.globalAlpha = a * fog;
      const ox = -(((cam.x * u / NS) * (1 + k * 0.3) + (R.reduced ? 0 : now * sp)) % fs) - fs, oy = -(((cam.y * u / NS) * (1 + k * 0.3)) % fs) - fs;
      for (let y = oy; y < h; y += fs) for (let x = ox; x < w; x += fs) n.drawImage(f, x, y, fs, fs);
    }
    n.globalAlpha = 1; n.fillStyle = `rgba(232,238,240,${0.22 * fog})`; n.fillRect(0, 0, w, h);
  }
  const glows = [];
  let windowLights = 0, beaconCutouts = 0, hlGlows = 0;
  if (darkPass) {
    n.fillStyle = rgba(NIGHT, S.time < 480 ? d * 0.55 : d); n.fillRect(0, 0, w, h);
    n.globalCompositeOperation = 'destination-out';
    const hole = gradSprite('hole');
    const cut = (wx, wy, rx, ry, col, ga) => {
      const sx = (wx - cam.x) * u, sy = (wy - cam.y) * u;
      if (sx < -rx * u || sy < -ry * u || sx > W2 + rx * u || sy > H2 + ry * u) return false;
      n.drawImage(hole, (sx - rx * u) / NS, (sy - ry * u) / NS, 2 * rx * u / NS, 2 * ry * u / NS);
      if (col) glows.push([sx, sy, rx, ry, col, ga]);
      return true;
    };
    for (const l of gm.world.lamps) {
      const L = LIGHT.led;
      if (l.post) { cut(l.x, l.y + 0.1, L.r * 0.78, L.r * 0.48, L.col, 0.34); cut(l.x, l.y - 0.58, 0.42, 0.42, L.col, 0.52); }
      else cut(l.x, l.y + 0.5, L.r * 0.7, L.r * 0.45, L.col, 0.3);
    }
    const [d0, d1] = LIGHTING_CONFIG.dawnWindow, isDawn = S.time >= d0 && S.time <= d1;
    const isNight = (S.time >= LIGHTING_CONFIG.duskWindowStart || (ls && S.time >= 990)) && S.time < 1440;
    if (isDawn || isNight) {
      const str = isDawn ? Math.max(0.28, Math.min(1, (d1 - S.time) / 50)) : (S.time > 1350 ? Math.max(0, (1440 - S.time) / 90) : 1);
      for (const b of gm.world.buildings) {
        const cfg = WINDOW_ANCHORS[b.id]; if (!cfg || (isDawn && !cfg.dawn)) continue;
        const sp = PA.buildingSprite(b, u, false), visH = sp ? sp.h / u : b.h;
        for (const [fx, fy, rx, ry] of cfg.pts) if (cut(b.x + fx * b.w, (b.y + b.h) - (1 - fy) * visH, rx, ry, cfg.col, 0.58 * str)) windowLights++;
      }
    }
    const sh = R.reduced ? 0 : Math.floor(now / 400);
    for (const m of gm.world.markers) {
      if (m.show !== 'hl') continue;
      const st = S.disp[m.id]; if (!st || st.st !== 'ok') continue;
      const big = m.item === 'hl:rose' ? 2.6 : m.wrap ? 1.8 : m.item === 'hl:pole' ? 1.6 : m.item === 'hl:arch' ? 1.3 : 1.1;
      if (cut(m.x + 0.5, m.y + (m.wrap || m.item === 'hl:rose' || m.item === 'hl:pole' ? -0.6 : 0.3), big, big * 0.9, HL_GLOW[(sh + m.x + m.y) % HL_GLOW.length], 0.68)) hlGlows++;
    }
    const cr = LIGHTING_CONFIG.beaconCutoutTiles;
    for (const bc of beacons) if (cut(bc.cutX, bc.cutY, cr, cr, null, 0) | cut(bc.wx, bc.wy, cr, cr, null, 0)) beaconCutouts++;
    if (d > 0.45) cut(S.player.x, S.player.y - 0.4, 1.9, 1.4, '#ffd8a0', 0.14);
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(target, 0, 0, W2, H2);
    if (glows.length) {
      ctx.globalCompositeOperation = 'screen';
      const ds = Math.max(0.4, d);
      for (const [sx, sy, rx, ry, col, ga] of glows) { ctx.globalAlpha = Math.min(1, ga * ds); ctx.drawImage(gradSprite(col), sx - rx * u * 0.85, sy - ry * u * 0.85, 1.7 * rx * u, 1.7 * ry * u); }
    }
    ctx.restore();
  }
  R.lastNight = { darkness: +d.toFixed(3), lit, glows: glows.length, hlGlows, windowLights, beaconCutouts, beacons: beacons.length, compositeMode: 'screen' };
}
function drawUrgentBeacons(ctx, beacons, cam, u) {
  const B = LIGHTING_CONFIG.beacons;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const bc of beacons) {
    const sx = Math.round((bc.wx - cam.x) * u), sy = Math.round((bc.wy - cam.y) * u);
    ctx.fillStyle = B.plateFill; ctx.strokeStyle = B.plateBorder; ctx.lineWidth = Math.max(1.5, u * 0.045);
    if (bc.kind === 'fault' || bc.kind === 'peafowl') {
      const r = u * 0.34, ri = u * 0.25;
      ctx.beginPath(); ctx.moveTo(sx, sy - r); ctx.lineTo(sx + r, sy); ctx.lineTo(sx, sy + r); ctx.lineTo(sx - r, sy); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = B.faultFill; ctx.beginPath(); ctx.moveTo(sx, sy - ri); ctx.lineTo(sx + ri, sy); ctx.lineTo(sx, sy + ri); ctx.lineTo(sx - ri, sy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = B.plateBorder; ctx.font = `800 ${Math.round(u * 0.34)}px system-ui, sans-serif`; ctx.fillText('!', sx, sy + u * 0.015);
    } else {
      const pw = u * 0.56, ph = u * 0.54, x0 = sx - pw * 0.5, y0 = sy - ph * 0.52, p = u * 0.06;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + pw, y0); ctx.lineTo(x0 + pw, y0 + ph * 0.72); ctx.lineTo(sx, y0 + ph * 1.08); ctx.lineTo(x0, y0 + ph * 0.72); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = B.inspectFill; ctx.beginPath(); ctx.moveTo(x0 + p, y0 + p); ctx.lineTo(x0 + pw - p, y0 + p); ctx.lineTo(x0 + pw - p, y0 + ph * 0.68); ctx.lineTo(sx, y0 + ph * 0.96); ctx.lineTo(x0 + p, y0 + ph * 0.68); ctx.closePath(); ctx.fill();
      ctx.fillStyle = B.plateFill; ctx.font = `800 ${Math.round(u * 0.32)}px system-ui, sans-serif`; ctx.fillText('?', sx, sy - u * 0.04);
    }
  }
  ctx.restore();
}

// ---------- title vista ----------
// A painted panorama when one exists (vista-garvan); otherwise a drawn one: Lake Hamilton, pine ridges, the chapel's
// steep glass gable among the trees, and a peacock on the lawn.
export function vista(ctx, w, h, sea = 'sp') {
  const im = artImg('vista-garvan');
  if (im) {
    const k = Math.max(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return;
  }
  const P = palette(sea);
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
  sky.addColorStop(0, '#7ab0d8'); sky.addColorStop(1, '#f4e8d0');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  const ridge = (y0, amp, col, k) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, h); for (let x = 0; x <= w; x += w / 40) ctx.lineTo(x, y0 + Math.sin(x / w * 6 + k) * amp + Math.sin(x / w * 17 + k * 2) * amp * 0.3); ctx.lineTo(w, h); ctx.fill(); };
  ridge(h * 0.4, h * 0.035, mix(P.forest, '#a8c0d0', 0.6), 1);
  ridge(h * 0.46, h * 0.04, mix(P.forest, '#a8c0d0', 0.35), 2.2);
  // The lake.
  ctx.fillStyle = '#3a7aa0'; ctx.fillRect(0, h * 0.52, w, h * 0.14);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 30; i++) ctx.fillRect(noise(i, 5) * w, h * (0.53 + noise(i, 6) * 0.12), w * 0.03, 2);
  // Near shore: woods and lawn.
  ridge(h * 0.62, h * 0.03, P.forest, 3.1);
  ctx.fillStyle = P.lawn; ctx.fillRect(0, h * 0.78, w, h * 0.22);
  // Pines.
  for (let i = 0; i < 26; i++) { const x = noise(i, 7) * w, s = h * (0.12 + noise(i, 8) * 0.1), by = h * (0.66 + noise(i, 9) * 0.12); ctx.fillStyle = shade(P.pine, (noise(i, 10) - 0.5) * 0.2); ctx.beginPath(); ctx.moveTo(x - s * 0.25, by); ctx.lineTo(x, by - s); ctx.lineTo(x + s * 0.25, by); ctx.fill(); }
  // The chapel: a steep gable of glass and pale pine.
  const cx = w * 0.68, cb = h * 0.76, cw = w * 0.1, chh = h * 0.3;
  ctx.fillStyle = '#9ab8c8'; ctx.fillRect(cx - cw / 2, cb - chh * 0.55, cw, chh * 0.55);
  ctx.strokeStyle = '#e8c890'; ctx.lineWidth = Math.max(2, w * 0.003); for (let i = 0; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(cx - cw / 2 + i * cw / 6, cb); ctx.lineTo(cx - cw / 2 + i * cw / 6, cb - chh * 0.55); ctx.stroke(); }
  ctx.fillStyle = '#5a5a56'; ctx.beginPath(); ctx.moveTo(cx - cw * 0.65, cb - chh * 0.5); ctx.lineTo(cx, cb - chh); ctx.lineTo(cx + cw * 0.65, cb - chh * 0.5); ctx.fill();
  // Azaleas and tulips in the foreground.
  for (let i = 0; i < 60; i++) { ctx.fillStyle = ['#e85a8a', '#f4f0f2', '#d8283a', '#f6cc2a', '#c84a9a'][i % 5]; ctx.beginPath(); ctx.arc(noise(i, 11) * w, h * (0.84 + noise(i, 12) * 0.14), h * 0.012, 0, 7); ctx.fill(); }
}
