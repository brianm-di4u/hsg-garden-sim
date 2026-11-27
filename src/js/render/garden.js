// Code-drawn garden art: Ozark gouache flora, beds, clutter, displays, peafowl (zero #1a1612).
import { cached } from './art.js';
import { mix, shade, rgba, SURFACE_SHADER_CONFIG } from './palette.js';
import { noise } from '../sim/rng.js';

const glz = (a = SURFACE_SHADER_CONFIG.flora.contourAlpha) => rgba(SURFACE_SHADER_CONFIG.flora.contour, a);
const F = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const ln = (g, x1, y1, x2, y2, s, w) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
const qc = (g, x1, y1, qx, qy, x2, y2, s, w) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(qx, qy, x2, y2); g.stroke(); };
const ell = (g, x, y, rx, ry, c, s, lw) => { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2); if (c) { g.fillStyle = c; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = lw || 1; g.stroke(); } };
const poly = (g, pts, c, s, lw) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (c) { g.fillStyle = c; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = lw || 1; g.stroke(); } };
function pad(g, x, y, rx, ry, lf, lw, gl) {
  const C = SURFACE_SHADER_CONFIG.flora;
  ell(g, x + rx * 0.08, y + ry * 0.14, rx * 0.96, ry * 0.92, shade(lf, C.lo));
  ell(g, x, y, rx, ry, lf, gl, lw);
  ell(g, x - rx * 0.22, y - ry * 0.22, rx * 0.56, ry * 0.46, shade(lf, C.hi));
  ell(g, x - rx * 0.32, y - ry * 0.3, rx * 0.26, ry * 0.2, rgba(shade(lf, C.hi + 0.1), 0.72));
}

export function plantSprite(o, L, u, x, y) {
  const w = u * 1.2, h = u * 1.3;
  const c = cached(`pl|${o.k}|${L.leaf}|${L.bloom || ''}|${L.bare ? 1 : 0}|${L.sick ? 1 : 0}|${L.shaggy ? 1 : 0}|${o.cloud ? 1 : 0}|${(x * 3 + y) % 3}|${u}`, w, h, (g) => {
    const cx = w / 2, by = h - u * 0.06, v = (x * 3 + y) % 3, C = SURFACE_SHADER_CONFIG.flora, gl = glz(C.contourAlpha), lw = Math.max(1, u * 0.022);
    const lf = L.sick ? mix(L.leaf, SURFACE_SHADER_CONFIG.thirst.leafTint, SURFACE_SHADER_CONFIG.thirst.leafMix) : L.leaf, hi = shade(lf, C.hi), lo = shade(lf, C.lo);
    switch (o.k) {
      case 'conifer': {
        F(g, cx - u * 0.055, by - u * 0.18, u * 0.11, u * 0.16, '#5c422c');
        for (const [i, [oy, rw, rh]] of [[0.2, 0.34, 0.16], [0.42, 0.29, 0.15], [0.66, 0.23, 0.14], [0.89, 0.15, 0.13]].entries()) {
          const ty = by - oy * u, W = rw * u, H = rh * u;
          ell(g, cx + u * 0.04, ty + u * 0.03, W, H, lo);
          poly(g, [[cx - W, ty + H * 0.35], [cx - W * 0.45, ty - H * 0.55], [cx, ty - H * 1.35], [cx + W * 0.48, ty - H * 0.5], [cx + W, ty + H * 0.35]], shade(lf, (i - 1) * 0.03), gl, lw);
          ell(g, cx - W * 0.34, ty - H * 0.18, W * 0.46, H * 0.46, hi);
          ell(g, cx + W * 0.28, ty + H * 0.1, W * 0.38, H * 0.34, rgba(lo, 0.72));
        }
        ell(g, cx - u * 0.03, by - u * 1.06, u * 0.05, u * 0.08, hi); break;
      }
      case 'bonsai': {
        // Low weathered-cedar slat display bench under each Weyerhaeuser Bonsai pot.
        ell(g, cx, by - u * 0.02, u * 0.44, u * 0.08, rgba('#2a2018', 0.24));
        for (const lx of [-0.34, 0.25]) { F(g, cx + lx * u, by - u * 0.19, u * 0.09, u * 0.17, '#64462c'); F(g, cx + lx * u, by - u * 0.19, u * 0.032, u * 0.16, '#8f6944'); }
        F(g, cx - u * 0.43, by - u * 0.27, u * 0.86, u * 0.1, '#8d6640');
        for (let i = 0; i < 3; i++) F(g, cx - u * 0.42, by - u * (0.27 - i * 0.032), u * 0.84, u * 0.024, i === 0 ? '#b88f60' : i === 1 ? '#9d744b' : '#7a5634');
        g.strokeStyle = gl; g.lineWidth = lw * 0.85; g.strokeRect(cx - u * 0.43, by - u * 0.27, u * 0.86, u * 0.1);
        const py = by - u * 0.23;
        poly(g, [[cx - u * 0.28, py - u * 0.21], [cx + u * 0.28, py - u * 0.21], [cx + u * 0.21, py - u * 0.02], [cx - u * 0.21, py - u * 0.02]], '#5a4e68', gl, lw);
        poly(g, [[cx + u * 0.02, py - u * 0.21], [cx + u * 0.28, py - u * 0.21], [cx + u * 0.21, py - u * 0.02], [cx + u * 0.02, py - u * 0.02]], rgba('#2c2436', 0.34));
        F(g, cx - u * 0.29, py - u * 0.23, u * 0.58, u * 0.045, '#847696');
        F(g, cx - u * 0.27, py - u * 0.23, u * 0.29, u * 0.02, rgba('#dcd4e8', 0.45));
        ell(g, cx, py - u * 0.22, u * 0.23, u * 0.045, '#4b6834');
        g.lineCap = 'round';
        qc(g, cx, py - u * 0.21, cx - u * 0.19, py - u * 0.39, cx + u * 0.04, py - u * 0.54, '#4e331e', u * 0.072);
        qc(g, cx - u * 0.02, py - u * 0.22, cx - u * 0.2, py - u * 0.4, cx + u * 0.02, py - u * 0.54, '#8b6644', u * 0.026);
        for (const [ox, oy, rx, ry] of [[-0.17, 0.5, 0.17, 0.088], [0.14, 0.58, 0.16, 0.084], [0.01, 0.7, 0.18, 0.092]]) pad(g, cx + ox * u, py - oy * u, rx * u, ry * u, lf, lw * 0.85, gl);
        break;
      }
      case 'daylily': case 'fern': case 'daffodil': case 'wildflower': {
        g.lineCap = 'round';
        if (L.bare) { for (let i = 0; i < 4; i++) qc(g, cx + (i - 1.5) * u * 0.08, by, cx + (i - 1.5) * u * 0.1, by - u * 0.1, cx + (i - 1.5) * u * 0.14, by - u * 0.18, i % 2 ? '#7d623c' : '#9a7c4e', Math.max(1, u * 0.028)); break; }
        ell(g, cx, by - u * 0.06, u * 0.24, u * 0.08, rgba(lo, 0.45));
        const n = o.k === 'wildflower' ? 7 : 6, y0 = by - u * 0.05;
        for (let i = 0; i < n; i++) {
          const f = (i - (n - 1) / 2) / Math.max(1, (n - 1) / 2), a = -Math.PI / 2 + (i - (n - 1) / 2) * (o.k === 'fern' ? 0.36 : 0.27), len = u * (o.k === 'fern' ? 0.55 : 0.46) * (0.82 + noise(x, y, i) * 0.36);
          const ex = cx + Math.cos(a) * len, ey = y0 + Math.sin(a) * len;
          qc(g, cx, y0, cx + Math.cos(a) * len * 0.52, y0 + Math.sin(a) * len * 0.72, ex, ey, f < 0 ? hi : f > 0.25 ? lo : lf, u * (o.k === 'fern' ? 0.065 : 0.044));
          if (o.k === 'fern') for (let t = 0.35; t <= 0.82; t += 0.22) { const px = cx + (ex - cx) * t, py = y0 + (ey - y0) * t; ln(g, px - u * 0.06, py + u * 0.02, px + u * 0.06, py - u * 0.02, rgba(f < 0 ? shade(lf, 0.22) : lo, 0.65), Math.max(1, u * 0.02)); }
          if (L.bloom && i % 2 === 0) {
            if (o.k === 'daffodil') { ell(g, ex + u * 0.015, ey + u * 0.015, u * 0.09, u * 0.08, rgba(C.contour, 0.22)); ell(g, ex, ey, u * 0.09, u * 0.08, L.bloom); ell(g, ex - u * 0.02, ey - u * 0.02, u * 0.045, u * 0.038, rgba('#ffffff', 0.45)); ell(g, ex, ey, u * 0.04, u * 0.04, '#e89a22'); }
            else if (o.k === 'daylily') { for (let p = 0; p < 5; p++) { const pa = p / 5 * Math.PI * 2; ell(g, ex + Math.cos(pa) * u * 0.06, ey + Math.sin(pa) * u * 0.05, u * 0.052, u * 0.032, p < 2 ? shade(L.bloom, 0.14) : L.bloom); } ell(g, ex, ey, u * 0.026, u * 0.026, '#fae47a'); }
            else { ell(g, ex, ey, u * 0.055, u * 0.05, ['#f2d24a', '#b67ad8', '#e8803a', '#f4f0e4'][i % 4]); ell(g, ex - u * 0.015, ey - u * 0.015, u * 0.025, u * 0.02, rgba('#ffffff', 0.5)); }
          }
        }
        break;
      }
      default: {
        const r = u * (o.k === 'rhododendron' || o.k === 'camellia' || o.k === 'privet' ? 0.48 : 0.42), my = by - r * 0.88;
        if (o.cloud) { for (const [ox, oy, s] of [[-0.22, 0.06, 0.3], [0.21, 0.03, 0.32], [0, -0.17, 0.31]]) pad(g, cx + ox * u, my + oy * u, s * u, s * u * 0.74, lf, lw, gl); }
        else {
          ell(g, cx + r * 0.08, my + r * 0.14, r * 0.96, r * 0.78, lo);
          for (const [ox, oy, rx, ry, dt] of [[-0.44, 0.12, 0.56, 0.46, 0], [0.46, 0.14, 0.54, 0.44, -0.14], [-0.28, -0.3, 0.56, 0.46, 0.06], [0.3, -0.26, 0.52, 0.44, -0.08], [0, 0.06, 0.72, 0.58, -0.02], [-0.04, -0.34, 0.54, 0.44, 0.08]]) ell(g, cx + ox * r, my + oy * r, rx * r, ry * r, shade(lf, dt), gl, lw * 0.75);
          for (let i = 0; i < 6; i++) { const a = i * 1.05 + v * 0.8, px = cx + Math.cos(a) * r * 0.46, py = my + Math.sin(a) * r * 0.36; ell(g, px, py, r * 0.3, r * 0.22, shade(lf, px < cx && py < my ? C.hi : px > cx && py > my ? C.lo * 0.85 : i % 2 ? 0.06 : -0.08)); }
          for (const [ox, oy, rx, ry] of [[-0.3, -0.3, 0.32, 0.24], [-0.08, -0.38, 0.28, 0.2], [-0.42, -0.08, 0.24, 0.19]]) ell(g, cx + ox * r, my + oy * r, rx * r, ry * r, hi);
          ell(g, cx - r * 0.26, my - r * 0.32, r * 0.16, r * 0.12, rgba(shade(lf, C.hi + 0.1), 0.75));
        }
        if (L.bloom) {
          const nb = o.k === 'hydrangea' ? 5 : o.k === 'camellia' || o.k === 'rose' || o.k === 'peony' ? 7 : 15, s = o.k === 'hydrangea' ? 0.13 : o.k === 'azalea' ? 0.062 : 0.082, bc = o.cloud ? '#f8f5ec' : L.bloom;
          for (let i = 0; i < nb; i++) {
            const ang = i * 2.39996 + v * 1.1 + noise(x, y, i + 10) * 0.6, rad = Math.sqrt((i + 0.45) / nb) * r * 0.74, bx = cx + Math.cos(ang) * rad, byy = my + Math.sin(ang) * rad * 0.78;
            ell(g, bx + u * s * 0.16, byy + u * s * 0.18, u * s, u * s * 0.84, rgba(C.contour, 0.22)); ell(g, bx, byy, u * s, u * s * 0.85, bc); ell(g, bx - u * s * 0.28, byy - u * s * 0.28, u * s * 0.38, u * s * 0.3, rgba('#fffaf0', 0.52));
          }
        }
        if (L.shaggy) { g.lineCap = 'round'; for (let i = 0; i < 5; i++) { const a = -Math.PI * 0.9 + i * 0.45; ln(g, cx + Math.cos(a) * r * 0.58, my + Math.sin(a) * r * 0.48, cx + Math.cos(a) * r * 1.32, my + Math.sin(a) * r * 1.18, i < 2 ? shade(lf, 0.04) : shade(lf, -0.22), Math.max(1, u * 0.028)); } }
      }
    }
  });
  return { c, ox: -w / 2, oy: -h };
}

export function bedSprite(L, u, x, y) {
  const w = u, h = u * 1.05;
  const c = cached(`bd|${L.stage}|${L.col || ''}|${(x + y) % 2}|${u}`, w, h, (g) => {
    const by = h - u * 0.08, gl = glz(0.28), rows = [[0.2, 0.35], [0.55, 0.32], [0.8, 0.38], [0.35, 0.7], [0.7, 0.72]];
    if (L.stage === 'bulb') { for (const [ox, oy] of rows) { ell(g, ox * w, by - (1 - oy) * u * 0.5, u * 0.05, u * 0.03, '#5c3d24'); ell(g, ox * w - u * 0.01, by - (1 - oy) * u * 0.5 - u * 0.008, u * 0.02, u * 0.012, '#8a623e'); } return; }
    g.lineCap = 'round';
    for (const [ox, oy] of rows) {
      const sx = ox * w, sy = by - (1 - oy) * u * 0.55;
      ell(g, sx, sy + u * 0.18, u * 0.075, u * 0.03, 'rgba(30,24,16,0.2)');
      if (L.stage === 'spent' || L.stage === 'tired') { qc(g, sx, sy + u * 0.15, sx + u * 0.1, sy, sx + u * 0.16, sy + u * 0.08, '#8a7a3e', u * 0.038); continue; }
      ln(g, sx, sy + u * 0.18, sx, sy - (L.stage === 'leaf' ? 0 : u * 0.08), '#3f7632', u * 0.038);
      ell(g, sx - u * 0.055, sy + u * 0.08, u * 0.042, u * 0.095, '#5e9c3e');
      if (L.stage === 'bloom' || L.stage === 'burnt' || L.stage === 'dry') {
        const col = L.stage === 'burnt' ? mix(L.col, '#6a4a2a', 0.6) : L.stage === 'dry' ? mix(L.col, '#b8a070', 0.5) : L.col;
        if (L.col && L.stage === 'bloom' && L.tulip !== false) {
          g.fillStyle = col; g.beginPath(); g.moveTo(sx - u * 0.07, sy - u * 0.08); g.lineTo(sx - u * 0.07, sy - u * 0.2); g.lineTo(sx - u * 0.035, sy - u * 0.15); g.lineTo(sx, sy - u * 0.22); g.lineTo(sx + u * 0.035, sy - u * 0.15); g.lineTo(sx + u * 0.07, sy - u * 0.2); g.lineTo(sx + u * 0.07, sy - u * 0.08); g.quadraticCurveTo(sx, sy - u * 0.02, sx - u * 0.07, sy - u * 0.08); g.fill();
          g.strokeStyle = gl; g.lineWidth = Math.max(1, u * 0.014); g.stroke(); ell(g, sx - u * 0.024, sy - u * 0.14, u * 0.022, u * 0.035, rgba('#fffaf0', 0.42));
        } else { ell(g, sx, sy - u * 0.12, u * 0.07, u * 0.06, col); ell(g, sx - u * 0.02, sy - u * 0.14, u * 0.026, u * 0.02, rgba('#fffaf0', 0.35)); }
      }
    }
  });
  return { c, ox: 0, oy: -h + u };
}
export function annualSprite(L, u, x, y) {
  const c = cached(`an|${L.stage}|${L.col}|${(x + y) % 2}|${u}`, u, u, (g) => {
    const base = L.stage === 'tired' ? '#7a7a3a' : L.stage === 'dry' ? '#8a9a4a' : '#3f7a34';
    for (let i = 0; i < 4; i++) {
      const cx = u * (0.25 + (i % 2) * 0.5), cy = u * (0.32 + Math.floor(i / 2) * 0.42);
      ell(g, cx + u * 0.02, cy + u * 0.04, u * 0.21, u * 0.14, rgba('#1f2a18', 0.24));
      ell(g, cx, cy, u * 0.2, u * 0.15, base, glz(0.24), Math.max(1, u * 0.015));
      ell(g, cx - u * 0.05, cy - u * 0.04, u * 0.1, u * 0.07, shade(base, 0.16));
      if (L.stage === 'bloom') for (let j = 0; j < 5; j++) { const fx = cx + Math.cos(j * 1.3) * u * 0.1, fy = cy + Math.sin(j * 1.9) * u * 0.07; ell(g, fx, fy, u * 0.045, u * 0.04, L.col); ell(g, fx - u * 0.012, fy - u * 0.012, u * 0.018, u * 0.015, rgba('#fffaf0', 0.48)); }
    }
  });
  return { c, ox: 0, oy: 0 };
}

export function drawLeaves(g, x, y, v, u, sea) {
  const cols = sea === 'fa' || sea === 'wi' ? ['#c8642a', '#d8a040', '#9a4a2a', '#b8782a'] : ['#8a7a3a', '#6a5a2a'];
  for (let i = 0; i < 4 + v * 4; i++) { const n = (k) => noise(x, y, 900 + i * 5 + k); g.fillStyle = cols[i % cols.length]; g.beginPath(); g.ellipse((x + 0.1 + n(0) * 0.8) * u, (y + 0.15 + n(1) * 0.75) * u, u * 0.07, u * 0.035, n(2) * 3, 0, 7); g.fill(); }
}
export function drawWeeds(g, x, y, v, u) {
  g.strokeStyle = '#5a8a2a'; g.lineWidth = Math.max(1, u * 0.035); g.lineCap = 'round';
  for (let i = 0; i < v * 2 + 1; i++) {
    const n = (k) => noise(x, y, 950 + i * 5 + k), bx = (x + 0.15 + n(0) * 0.7) * u, by = (y + 0.35 + n(1) * 0.55) * u;
    for (let j = -1; j <= 1; j++) { g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + j * u * 0.08, by - u * (0.15 + v * 0.05)); g.stroke(); }
    if (v >= 2) ell(g, bx, by - u * 0.2, u * 0.03, u * 0.03, '#f4e04a');
  }
}
export function drawLitter(g, x, y, kind, u) {
  const n = (k) => noise(x, y, 990 + k), px = (x + 0.25 + n(0) * 0.5) * u, py = (y + 0.35 + n(1) * 0.45) * u;
  if (kind === 'dog') { ell(g, px, py, u * 0.08, u * 0.05, '#5a3a22'); return; }
  const t = Math.floor(n(2) * 3);
  g.save(); g.translate(px, py); g.rotate(n(3) * 3);
  if (t === 0) { F(g, -u * 0.1, -u * 0.07, u * 0.2, u * 0.14, '#e8e4dc'); g.strokeStyle = '#8a8a8a'; g.lineWidth = Math.max(1, u * 0.015); g.strokeRect(-u * 0.1, -u * 0.07, u * 0.2, u * 0.14); }
  else if (t === 1) { F(g, -u * 0.05, -u * 0.1, u * 0.1, u * 0.2, '#c83a3a'); F(g, -u * 0.05, -u * 0.1, u * 0.1, u * 0.03, '#d8d8d8'); }
  else poly(g, [[-u * 0.1, 0], [0, -u * 0.08], [u * 0.1, u * 0.02], [0, u * 0.07]], '#f4f0a0');
  g.restore();
}
export function drawTallGrass(g, x, y, v, u, col) {
  g.strokeStyle = shade(col, -0.25); g.lineWidth = Math.max(1, u * 0.025);
  for (let i = 0; i < v * 5; i++) { const n = (k) => noise(x, y, 1100 + i * 3 + k), bx = (x + n(0)) * u, by = (y + 0.2 + n(1) * 0.8) * u; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + (n(2) - 0.5) * u * 0.1, by - u * 0.12 * v); g.stroke(); }
}
export function drawCloth(g, x, y, u) {
  const px = x * u + u * 0.04, py = y * u + u * 0.1, cw = u * 0.92, ch = u * 0.8;
  F(g, px, py, cw, ch, 'rgba(238,243,246,0.86)');
  qc(g, px + cw * 0.18, py + ch * 0.1, px + cw * 0.45, py + ch * 0.42, px + cw * 0.85, py + ch * 0.28, 'rgba(182,196,208,0.45)', Math.max(1, u * 0.02));
  qc(g, px + cw * 0.12, py + ch * 0.62, px + cw * 0.52, py + ch * 0.78, px + cw * 0.88, py + ch * 0.58, 'rgba(182,196,208,0.45)', Math.max(1, u * 0.02));
  F(g, px, py, cw, u * 0.05, 'rgba(255,255,255,0.5)');
  g.strokeStyle = glz(0.28); g.lineWidth = Math.max(1, u * 0.02); g.strokeRect(px, py, cw, ch);
}
export function drawStake(g, x, y, u, col, item = '') {
  const bx = (x + 0.5) * u, by = (y + 0.86) * u, px = bx, py = by - u * 0.64, r = u * 0.2;
  ell(g, bx, by, u * 0.2, u * 0.065, 'rgba(0,0,0,0.26)');
  F(g, bx - u * 0.035, by - u * 0.52, u * 0.07, u * 0.52, '#8b5e34');
  g.strokeStyle = '#423124'; g.lineWidth = Math.max(1, u * 0.018); g.strokeRect(bx - u * 0.035, by - u * 0.52, u * 0.07, u * 0.52);
  poly(g, [[bx + u * 0.035, by - u * 0.52], [bx + u * 0.28, by - u * 0.45], [bx + u * 0.035, by - u * 0.38]], col);
  ell(g, px, py, r, r, '#1f3326', col, Math.max(1.5, u * 0.04));
  if (item === 'hl:rose' || item === 'hl:pole') { poly(g, [[px, py - r * 0.6], [px + r * 0.46, py + r * 0.52], [px - r * 0.46, py + r * 0.52]], item === 'hl:rose' ? '#ff6a80' : '#f4c542'); if (item === 'hl:rose') ell(g, px, py - r * 0.6, r * 0.18, r * 0.18, '#f4c542'); }
  else if (item === 'hl:arch') { g.strokeStyle = '#7ad8ff'; g.lineWidth = Math.max(1.5, u * 0.045); g.beginPath(); g.arc(px, py + r * 0.25, r * 0.52, Math.PI, 0); g.stroke(); }
  else if (item === 'hl:blossom') { for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; ell(g, px + Math.cos(a) * r * 0.34, py + Math.sin(a) * r * 0.34, r * 0.2, r * 0.2, '#f48cb4'); } ell(g, px, py, r * 0.18, r * 0.18, '#f2efe4'); }
  else if (item === 'hl:set') { F(g, px - r * 0.42, py - r * 0.34, r * 0.84, r * 0.72, '#f4c542'); ln(g, px, py - r * 0.34, px, py + r * 0.38, '#1f3326', Math.max(1, u * 0.03)); ln(g, px - r * 0.42, py, px + r * 0.42, py, '#1f3326', Math.max(1, u * 0.03)); }
  else if (item === 'hl:cocoa') { F(g, px - r * 0.36, py - r * 0.18, r * 0.62, r * 0.54, '#f2efe4'); g.strokeStyle = '#f2efe4'; g.lineWidth = Math.max(1, u * 0.03); g.beginPath(); g.arc(px + r * 0.28, py + r * 0.08, r * 0.18, -1.57, 1.57); g.stroke(); }
  else if (item === 'fd:mums') { ell(g, px, py + r * 0.05, r * 0.52, r * 0.42, '#f0a030'); ell(g, px - r * 0.14, py - r * 0.06, r * 0.22, r * 0.18, '#f6cc2a'); }
  else if (item === 'fd:pumpkins') { ell(g, px, py + r * 0.08, r * 0.52, r * 0.4, '#e87a1a'); F(g, px - r * 0.08, py - r * 0.48, r * 0.16, r * 0.22, '#5a8a3a'); }
  else ell(g, px, py, r * 0.36, r * 0.36, col);
}
export function drawWrapMarker(g, x, y, u) {
  const cx = (x + 0.5) * u, ty = (y + 0.72) * u, sx = cx + u * 0.32, sy = (y + 0.15) * u, r = u * 0.2;
  F(g, cx - u * 0.22, ty - u * 0.11, u * 0.44, u * 0.16, '#1f3326'); F(g, cx - u * 0.2, ty - u * 0.085, u * 0.4, u * 0.11, '#f4c542');
  poly(g, [[cx + u * 0.1, ty + u * 0.02], [cx + u * 0.28, ty + u * 0.22], [cx + u * 0.16, ty + u * 0.24], [cx + u * 0.04, ty + u * 0.05]], '#f4c542', '#1f3326', Math.max(1, u * 0.018));
  ell(g, sx, sy, r, r, '#1f3326', '#f4c542', Math.max(1.5, u * 0.04));
  F(g, sx - r * 0.48, sy - r * 0.42, r * 0.96, r * 0.16, '#f2efe4'); F(g, sx - r * 0.48, sy + r * 0.26, r * 0.96, r * 0.16, '#f2efe4'); F(g, sx - r * 0.34, sy - r * 0.26, r * 0.68, r * 0.52, '#f4c542');
  ln(g, sx - r * 0.34, sy - r * 0.06, sx + r * 0.34, sy - r * 0.06, '#1f3326', Math.max(1, u * 0.02)); ln(g, sx - r * 0.34, sy + r * 0.12, sx + r * 0.34, sy + r * 0.12, '#1f3326', Math.max(1, u * 0.02));
}
export function drawTeardropBadge(g, x, y, u) {
  const r = u * 0.22, T = SURFACE_SHADER_CONFIG.thirst;
  g.save(); ell(g, x, y, r, r, T.dropBg, T.dropFill, Math.max(1.5, u * 0.04));
  g.fillStyle = T.dropFill; g.beginPath(); g.moveTo(x, y - r * 0.62); g.bezierCurveTo(x + r * 0.48, y - r * 0.05, x + r * 0.52, y + r * 0.56, x, y + r * 0.58); g.bezierCurveTo(x - r * 0.52, y + r * 0.56, x - r * 0.48, y - r * 0.05, x, y - r * 0.62); g.closePath(); g.fill();
  ell(g, x - r * 0.14, y + r * 0.12, r * 0.11, r * 0.16, '#e6f8ff'); g.restore();
}

const HL_COLS = ['#ff5a6a', '#ffd860', '#6ae0ff', '#8aff8a', '#ff8ae0', '#ffffff'];
export function pieceSprite(item, u, lit, dark, t = 0) {
  const ph = lit ? Math.floor(t / 400) % 6 : 0, w = u * (item === 'hl:arch' ? 1.4 : item === 'hl:rose' ? 1.8 : 1.1), h = u * (item === 'hl:rose' ? 3.2 : item === 'hl:pole' ? 2.0 : item === 'hl:arch' ? 1.7 : 1.2);
  const c = cached(`pc|${item}|${lit ? 1 : 0}|${dark ? 1 : 0}|${ph}|${u}`, w, h, (g) => {
    const cx = w / 2, by = h - u * 0.05, gl = glz(0.3), lw = Math.max(1, u * 0.022);
    const bulb = (x, y, i, r = 0.045) => {
      const dead = dark && i % 3 === 0, col = dead ? '#3d3a36' : HL_COLS[(i + ph) % 6];
      if (lit && !dead) { ell(g, x, y, u * r * 2.8, u * r * 2.8, rgba(col, 0.18)); ell(g, x, y, u * r * 1.65, u * r * 1.65, rgba(col, 0.38)); ell(g, x, y, u * r, u * r, mix(col, '#ffffff', 0.45)); }
      else { ell(g, x, y, u * r, u * r, shade(col, -0.32)); if (!dead) ell(g, x - u * r * 0.3, y - u * r * 0.3, u * r * 0.34, u * r * 0.3, rgba('#fffaf0', 0.36)); }
    };
    g.lineCap = 'round';
    switch (item) {
      case 'hl:pole': case 'hl:rose': {
        const H = h - u * 0.22, base = item === 'hl:rose' ? u * 0.8 : u * 0.45, ns = item === 'hl:rose' ? 14 : 8;
        ell(g, cx, by - u * 0.02, base * 0.34, u * 0.08, '#46413c', gl, lw);
        ln(g, cx, by, cx, by - H, '#47433e', u * 0.06); ln(g, cx - u * 0.015, by - u * 0.04, cx - u * 0.015, by - H, '#7c766d', u * 0.02);
        for (let s = 0; s < ns; s++) {
          const a = (s / (ns - 1)) * 2 - 1, ex = cx + a * base, mx = cx + a * base * 0.44, myy = by - H * 0.44;
          qc(g, cx, by - H, mx, myy, ex, by, lit ? rgba('#ffe8a0', 0.42) : 'rgba(66,49,36,0.34)', Math.max(1, u * 0.016));
          for (let j = 1; j < 7; j++) { const tt = j / 7, iv = 1 - tt; bulb(iv * iv * cx + 2 * iv * tt * mx + tt * tt * ex, iv * iv * (by - H) + 2 * iv * tt * myy + tt * tt * by, s + j, item === 'hl:rose' ? 0.05 : 0.04); }
        }
        if (item === 'hl:rose') { ell(g, cx, by - H, u * 0.18, u * 0.18, lit ? rgba('#ffd860', 0.3) : rgba('#8a7644', 0.25)); bulb(cx, by - H, 0, 0.11); }
        break;
      }
      case 'hl:set': {
        const gx = cx - u * 0.35, gy = by - u * 0.7, gw = u * 0.7, gh = u * 0.62, bow = lit ? '#ff6474' : '#8c3e42';
        if (lit) F(g, gx, gy, gw, gh, rgba('#ffe29a', 0.22));
        g.strokeStyle = lit ? '#e8c45e' : '#856e3f'; g.lineWidth = u * 0.052; g.strokeRect(gx, gy, gw, gh);
        ln(g, gx, gy + gh, gx, gy, lit ? '#fff0b2' : '#b2975e', Math.max(1, u * 0.02)); ln(g, gx, gy, gx + gw, gy, lit ? '#fff0b2' : '#b2975e', Math.max(1, u * 0.02));
        ln(g, cx, gy, cx, gy + gh, lit ? '#ffd860' : '#7a6539', u * 0.048); ln(g, gx, gy + gh * 0.48, gx + gw, gy + gh * 0.48, lit ? '#ffd860' : '#7a6539', u * 0.048);
        for (let i = 0; i < 12; i++) bulb(gx + (i % 4) * u * 0.233, gy + Math.floor(i / 4) * u * 0.31, i);
        ell(g, cx - u * 0.13, by - u * 0.79, u * 0.13, u * 0.075, bow, gl, lw * 0.8); ell(g, cx + u * 0.13, by - u * 0.79, u * 0.13, u * 0.075, shade(bow, -0.14), gl, lw * 0.8);
        ell(g, cx - u * 0.16, by - u * 0.81, u * 0.055, u * 0.028, rgba('#fff4f0', 0.45)); break;
      }
      case 'hl:blossom': {
        ln(g, cx, by, cx, by - u * 0.62, '#385838', u * 0.052);
        ell(g, cx - u * 0.11, by - u * 0.28, u * 0.1, u * 0.045, '#4b7840'); ell(g, cx + u * 0.1, by - u * 0.38, u * 0.09, u * 0.04, '#365c32');
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, pc = lit ? HL_COLS[(ph + (i % 2 ? 2 : 4)) % 6] : '#766478', px = cx + Math.cos(a) * u * 0.22, py = by - u * 0.75 + Math.sin(a) * u * 0.18; if (lit) ell(g, px, py, u * 0.18, u * 0.14, rgba(pc, 0.24)); ell(g, px, py, u * 0.14, u * 0.1, pc, gl, lw * 0.7); ell(g, px - u * 0.03, py - u * 0.025, u * 0.06, u * 0.04, rgba('#ffffff', lit ? 0.48 : 0.25)); }
        ell(g, cx, by - u * 0.75, u * 0.1, u * 0.1, lit ? '#fffef4' : '#9a947c', gl, lw * 0.7); break;
      }
      case 'hl:arch': {
        const ax0 = u * 0.12, ax1 = w - u * 0.12, ay0 = by - u * 0.88, ap = by - h * 1.04;
        g.strokeStyle = '#4c575e'; g.lineWidth = u * 0.08; g.beginPath(); g.moveTo(ax0, by); g.lineTo(ax0, ay0); g.quadraticCurveTo(cx, ap, ax1, ay0); g.lineTo(ax1, by); g.stroke();
        g.strokeStyle = lit ? '#c4ecff' : '#8d9ca4'; g.lineWidth = u * 0.032; g.beginPath(); g.moveTo(ax0 - u * 0.015, by); g.lineTo(ax0 - u * 0.015, ay0); g.quadraticCurveTo(cx, ap - u * 0.02, ax1 - u * 0.015, ay0); g.stroke();
        for (let i = 0; i < 11; i++) { const tt = i / 10; bulb(ax0 + (ax1 - ax0) * tt, ay0 - Math.sin(tt * Math.PI) * (h * 0.55 - u * 0.45), i % 2 ? 2 : 5); }
        break;
      }
      case 'hl:cocoa': {
        if (lit) F(g, cx - u * 0.4, by - u * 0.74, u * 0.8, u * 0.32, rgba('#ffcf78', 0.36));
        for (const s of [-1, 1]) { F(g, cx + s * u * 0.4 - u * 0.035, by - u * 0.78, u * 0.07, u * 0.74, '#5c3d24'); F(g, cx + s * u * 0.4 - u * 0.035, by - u * 0.78, u * 0.024, u * 0.72, '#8b6542'); }
        const cw = u * 0.88, ch = u * 0.4, cx0 = cx - cw / 2, cy0 = by - ch - u * 0.02;
        for (let i = 0; i < 5; i++) F(g, cx0 + i * cw / 5, cy0, cw / 5 + 0.5, ch, shade('#7e5838', ((i * 3) % 3 - 1) * 0.07));
        F(g, cx0 - u * 0.03, cy0 - u * 0.04, cw + u * 0.06, u * 0.06, '#b48b5e'); F(g, cx0 - u * 0.03, cy0 - u * 0.04, cw + u * 0.06, u * 0.02, rgba('#f0d8b2', 0.45));
        g.strokeStyle = gl; g.lineWidth = lw; g.strokeRect(cx0, cy0, cw, ch);
        for (const ox of [-0.14, 0.1]) { F(g, cx + ox * u, cy0 - u * 0.12, u * 0.09, u * 0.09, '#e8dfd0'); qc(g, cx + (ox + 0.045) * u, cy0 - u * 0.14, cx + (ox + 0.01) * u, cy0 - u * 0.22, cx + (ox + 0.07) * u, cy0 - u * 0.3, rgba('#fffaf0', 0.48), Math.max(1, u * 0.018)); }
        poly(g, [[cx - u * 0.52, by - u * 0.76], [cx, by - u * 1.06], [cx + u * 0.52, by - u * 0.76]], '#4a5356', gl, lw);
        poly(g, [[cx - u * 0.52, by - u * 0.76], [cx, by - u * 1.06], [cx, by - u * 0.76]], '#5e6a6d');
        for (const fx of [-0.3, -0.15, 0.15, 0.3]) ln(g, cx, by - u * 1.05, cx + fx * u, by - u * 0.76, rgba('#2c3336', 0.45), Math.max(1, u * 0.016));
        F(g, cx - u * 0.52, by - u * 0.78, u * 1.04, u * 0.05, '#926a44');
        for (let i = 0; i < 6; i++) bulb(cx - u * 0.42 + i * u * 0.168, by - u * 0.74, 1, 0.04);
        break;
      }
      case 'fd:mums': {
        poly(g, [[cx - u * 0.3, by - u * 0.32], [cx + u * 0.3, by - u * 0.32], [cx + u * 0.22, by], [cx - u * 0.22, by]], '#875c3c', gl, lw);
        poly(g, [[cx + u * 0.04, by - u * 0.32], [cx + u * 0.3, by - u * 0.32], [cx + u * 0.22, by], [cx + u * 0.04, by]], rgba('#3e2818', 0.28));
        F(g, cx - u * 0.32, by - u * 0.35, u * 0.64, u * 0.055, '#ad7e56'); pad(g, cx, by - u * 0.49, u * 0.42, u * 0.29, '#3e6e2e', lw, gl);
        for (let i = 0; i < 18; i++) { const bx = cx + (noise(i, 1) - 0.5) * u * 0.68, byy = by - u * 0.49 + (noise(i, 2) - 0.5) * u * 0.38; ell(g, bx, byy, u * 0.064, u * 0.058, ['#e8a020', '#c84a2a', '#f4d040'][i % 3]); ell(g, bx - u * 0.02, byy - u * 0.02, u * 0.026, u * 0.022, rgba('#fff8e0', 0.5)); }
        break;
      }
      case 'fd:pumpkins': {
        for (const [gx, gy, rx, ry, col] of [[-0.2, 0.18, 0.26, 0.18, '#e4761c'], [0.22, 0.14, 0.18, 0.13, '#eda032'], [0, 0.4, 0.2, 0.15, '#d4661a'], [0.3, 0.32, 0.085, 0.065, '#e8e0c4']]) {
          const x0 = cx + gx * u, y0 = by - gy * u, a = rx * u, b = ry * u;
          ell(g, x0, y0, a, b, col, gl, lw); ell(g, x0 + a * 0.24, y0 + b * 0.14, a * 0.62, b * 0.72, rgba(shade(col, -0.28), 0.55)); ell(g, x0 - a * 0.26, y0 - b * 0.22, a * 0.42, b * 0.42, rgba(shade(col, 0.28), 0.7));
          g.strokeStyle = rgba('#5a2e10', 0.24); g.lineWidth = Math.max(1, u * 0.015);
          for (const s of [-0.36, 0.36]) { g.beginPath(); g.ellipse(x0 + a * s * 0.3, y0, a * 0.36, b * 0.94, 0, 0, Math.PI * 2); g.stroke(); }
        }
        for (const [ox, oy] of [[-0.2, 0.34], [0, 0.54], [0.22, 0.26]]) qc(g, cx + ox * u, by - oy * u, cx + (ox + 0.02) * u, by - (oy + 0.06) * u, cx + (ox + 0.05) * u, by - (oy + 0.07) * u, '#536b2c', Math.max(1.5, u * 0.036));
        break;
      }
    }
  });
  return { c, ox: -w / 2, oy: -h };
}
export function drawWrap(g, x, y, u, lit, dark, t) {
  const cx = (x + 0.5) * u, top = (y - 1.3) * u, bot = (y + 0.7) * u, ph = lit ? Math.floor(t / 400) : 0;
  for (let i = 0; i < 26; i++) {
    const tt = i / 26, yy = top + (bot - top) * tt, xx = cx + Math.sin(tt * 18) * u * (0.25 + tt * 0.55), col = dark && i % 3 === 0 ? '#3a3a3a' : HL_COLS[(i + ph) % 6];
    if (lit && !(dark && i % 3 === 0)) ell(g, xx, yy, u * 0.1, u * 0.1, rgba(col, 0.3));
    ell(g, xx, yy, u * 0.04, u * 0.04, lit ? col : shade(col, -0.4));
  }
}

// Procedural 0.95u Ozark oxidized-copper path bollard matching vista-garvan.webp (Decision 110; lamp-led.webp pruned).
export function bollardSprite(u, lit = false) {
  const w = Math.max(8, Math.round(u * 0.62)), h = Math.max(12, Math.round(u * 0.99));
  const c = cached(`bl|${lit ? 1 : 0}|${u}`, w, h, (g) => {
    const cx = w / 2, by = h - u * 0.04, gl = glz(0.3), lw = Math.max(1, u * 0.02);
    ell(g, cx, by - u * 0.03, u * 0.13, u * 0.055, '#594c40', gl, lw * 0.8);
    F(g, cx - u * 0.045, by - u * 0.64, u * 0.09, u * 0.61, '#634733');
    F(g, cx - u * 0.045, by - u * 0.64, u * 0.032, u * 0.6, '#967250');
    F(g, cx + u * 0.02, by - u * 0.64, u * 0.025, u * 0.6, '#433022');
    if (lit) ell(g, cx, by - u * 0.66, u * 0.2, u * 0.12, rgba('#ffe39c', 0.36));
    F(g, cx - u * 0.07, by - u * 0.72, u * 0.14, u * 0.11, lit ? '#fff0b8' : '#b7c4ba');
    F(g, cx - u * 0.07, by - u * 0.72, u * 0.05, u * 0.11, lit ? '#ffffff' : '#dce6df');
    g.strokeStyle = gl; g.lineWidth = lw * 0.8; g.strokeRect(cx - u * 0.07, by - u * 0.72, u * 0.14, u * 0.11);
    poly(g, [[cx - u * 0.24, by - u * 0.72], [cx, by - u * 0.94], [cx + u * 0.24, by - u * 0.72]], '#7d5638', gl, lw);
    poly(g, [[cx - u * 0.24, by - u * 0.72], [cx, by - u * 0.94], [cx, by - u * 0.72]], '#b28255');
    poly(g, [[cx + u * 0.04, by - u * 0.88], [cx + u * 0.2, by - u * 0.74], [cx + u * 0.09, by - u * 0.74]], rgba('#5f7d67', 0.55));
    ell(g, cx, by - u * 0.94, u * 0.04, u * 0.03, '#b88a5a', gl, lw * 0.7);
  });
  return { c, ox: -w / 2, oy: -h + u * 0.04, hUnits: 0.95 };
}

export function peafowlSprite(b, u, frame) {
  const fan = b.mode === 'fan', male = b.sex === 'm', s = u * (fan ? 1.45 / 2.2 : male ? 1.0 / 1.6 : 0.78 / 1.6);
  const w = s * (fan ? 2.2 : 1.6), h = s * (fan ? 1.9 : 1.2);
  const c = cached(`pf|${b.sex}|${fan ? 1 : 0}|${b.face}|${frame}|${u}`, w, h, (g) => {
    const u = s;
    if (b.face === 'left') { g.translate(w, 0); g.scale(-1, 1); }
    const by = h - u * 0.05, bx = w * (fan ? 0.5 : 0.55), gl = glz(0.3), lw = Math.max(1, u * 0.024);
    if (male && fan) {
      for (let i = 0; i < 19; i++) { const a = Math.PI + (i / 18) * Math.PI, R = u * 0.95; ln(g, bx, by - u * 0.4, bx + Math.cos(a) * R, by - u * 0.4 + Math.sin(a) * R * 0.95, i % 2 ? '#34683a' : '#447e48', u * 0.05); }
      for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 9 + ring * 3; i++) { const a = Math.PI + ((i + 0.5) / (9 + ring * 3)) * Math.PI, R = u * (0.45 + ring * 0.25), ex = bx + Math.cos(a) * R, ey = by - u * 0.4 + Math.sin(a) * R * 0.95; ell(g, ex, ey, u * 0.1, u * 0.12, '#2f7a4a'); ell(g, ex, ey, u * 0.065, u * 0.08, '#d8b030'); ell(g, ex, ey, u * 0.04, u * 0.05, '#2a4aa8'); ell(g, ex, ey, u * 0.02, u * 0.025, '#101830'); }
    } else if (male) {
      g.fillStyle = '#2f6a3a'; g.beginPath(); g.moveTo(bx - u * 0.1, by - u * 0.32); g.quadraticCurveTo(bx - u * 0.7, by - u * 0.25, bx - u * 0.95, by - u * 0.08); g.lineTo(bx - u * 0.9, by - u * 0.02); g.quadraticCurveTo(bx - u * 0.5, by - u * 0.1, bx - u * 0.05, by - u * 0.18); g.fill(); g.strokeStyle = gl; g.lineWidth = lw; g.stroke();
      for (let i = 0; i < 4; i++) { const ex = bx - u * (0.35 + i * 0.16), ey = by - u * (0.19 - i * 0.03); ell(g, ex, ey, u * 0.04, u * 0.03, '#d8b030'); ell(g, ex, ey, u * 0.02, u * 0.015, '#2a4aa8'); }
    } else { g.fillStyle = '#8a7a62'; g.beginPath(); g.moveTo(bx - u * 0.1, by - u * 0.3); g.lineTo(bx - u * 0.45, by - u * 0.22); g.lineTo(bx - u * 0.1, by - u * 0.16); g.fill(); g.strokeStyle = gl; g.lineWidth = lw; g.stroke(); }
    const body = male ? '#1f4ab0' : '#9a8a72', neck = male ? '#2a5ac8' : '#5a8a6a', peck = b.mode === 'peck' && frame % 2 === 1;
    for (const lx of [-0.06, 0.06]) ln(g, bx + lx * u, by - u * 0.2, bx + lx * u + (b.mode === 'walk' ? (frame % 2 ? 0.05 : -0.05) * u : 0), by, '#8a8278', u * 0.03);
    ell(g, bx, by - u * 0.32, u * 0.2, u * 0.15, body, gl, lw); ell(g, bx - u * 0.05, by - u * 0.36, u * 0.1, u * 0.06, shade(body, 0.22));
    const hx = bx + u * (peck ? 0.3 : 0.16), hy = by - u * (peck ? 0.22 : 0.68);
    g.lineCap = 'round'; qc(g, bx + u * 0.1, by - u * 0.38, bx + u * 0.18, by - u * 0.5, hx, hy, neck, u * 0.08);
    ell(g, hx, hy, u * 0.07, u * 0.06, neck, gl, lw); ell(g, hx + u * 0.03, hy - u * 0.01, u * 0.015, u * 0.015, '#ffffff');
    poly(g, [[hx + u * 0.06, hy], [hx + u * 0.13, hy + u * 0.02], [hx + u * 0.06, hy + u * 0.03]], '#c8b088');
    for (let i = -1; i <= 1; i++) { ln(g, hx, hy - u * 0.05, hx + i * u * 0.04, hy - u * 0.15, neck, Math.max(1, u * 0.012)); ell(g, hx + i * u * 0.04, hy - u * 0.16, u * 0.018, u * 0.018, neck); }
  });
  return { c, ox: -w * (fan ? 0.5 : 0.55), oy: -h };
}
