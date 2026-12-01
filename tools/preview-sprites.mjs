#!/usr/bin/env node
// Review sheet for the layered character atlases: composes the Garvan cast (Keeper + 6 staff) with the game's
// own src/js/render/sprites.js and screenshots them on grass at full and in-game size.
// Falls back to shipped assets/chars-*.webp whenever git-ignored art-src/chars-*.png are absent.
//   node tools/preview-sprites.mjs [--check]   ->  art-src/preview-chars.png (git-ignored)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PEOPLE, SKINS } from '../src/js/sim/data.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, '..');
const src = fs.readFileSync(path.join(GAME, 'src/js/render/sprites.js'), 'utf8').replace(/^export /gm, '');

function atlasUri(base) {
  const png = path.join(GAME, 'art-src', base + '.png');
  if (fs.existsSync(png)) return { uri: 'data:image/png;base64,' + fs.readFileSync(png).toString('base64'), source: 'art-src/' + base + '.png' };
  const webp = path.join(GAME, 'assets', base + '.webp');
  if (fs.existsSync(webp)) return { uri: 'data:image/webp;base64,' + fs.readFileSync(webp).toString('base64'), source: 'assets/' + base + '.webp' };
  throw new Error(`Missing character atlas: neither art-src/${base}.png nor assets/${base}.webp exists`);
}

const looks = [
  { name: 'Keeper', shirt: '#3a6a3a', pants: '#4a4238', hat: 'cap', hatColor: '#3a6a3a', hair: '#3b2a1c', skin: SKINS[2] },
  ...Object.values(PEOPLE).map((p) => ({
    name: p.name.split(' ')[0],
    ...p.look,
    skin: SKINS[p.look.skin ?? 1],
  })),
];

const atlRes = {
  trousers: atlasUri('chars-trousers'),
  dress: atlasUri('chars-dress'),
  overlay: atlasUri('chars-overlay'),
};

if (process.argv.includes('--check')) {
  console.log(`PASS  preview-sprites check: ${looks.length} Garvan cast presets (${looks.map((l) => l.name).join(', ')}); atlases: ${Object.values(atlRes).map((a) => a.source).join(', ')}`);
  process.exit(0);
}

const { chromium } = await import('../shared/test-harness/node_modules/playwright/index.mjs');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
await page.setContent('<!doctype html><body style="margin:0;background:#5f8f3e"><canvas id="c" width="1500" height="1000"></canvas></body>');
await page.addScriptTag({ content: src + '\nwindow.composeCell = composeCell;' });
await page.evaluate(async ({ atl, looks }) => {
  const load = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i; };
  const imgs = { trousers: await load(atl.trousers), dress: await load(atl.dress), overlay: await load(atl.overlay) };
  const g = document.getElementById('c').getContext('2d');
  g.imageSmoothingQuality = 'high';
  const frames = ['idle', 'walk0', 'walk1', 'walk2', 'walk3', 'use0', 'use1'];
  // Row 1: Keeper facing down/left/up/right (idle + walk0..3). Right is the left cell mirrored at draw time, as the game does.
  let x = 0;
  for (const face of ['down', 'left', 'up', 'right']) for (const f of frames.slice(0, 5)) {
    const cell = window.composeCell(imgs, looks[0], looks[0].skin, face === 'right' ? 'left' : face, f);
    if (face === 'right') { g.save(); g.translate(x + 64, 0); g.scale(-1, 1); g.drawImage(cell, 0, 0, 64, 96); g.restore(); } else g.drawImage(cell, x, 0, 64, 96);
    x += 64;
  }
  // Row 2: Ruth Okafor (broad brim hat) facing down/left/up across all 7 frames.
  x = 0;
  for (const face of ['down', 'left', 'up']) for (const f of frames) { g.drawImage(window.composeCell(imgs, looks[1], looks[1].skin, face, f), x, 100, 64, 96); x += 66; }
  // Row 3: full Garvan cast (Keeper + 6 staff) at 2x game size, walk, and game size (44x66).
  g.font = 'bold 14px system-ui, sans-serif';
  g.textAlign = 'center';
  looks.forEach((l, i) => {
    g.drawImage(window.composeCell(imgs, l, l.skin, 'down', 'idle'), i * 150, 210, 128, 192);
    g.fillStyle = '#fff';
    g.fillText(l.name, i * 150 + 64, 412);
  });
  looks.forEach((l, i) => g.drawImage(window.composeCell(imgs, l, l.skin, i % 2 ? 'left' : 'down', 'walk1'), i * 76, 424, 64, 96));
  looks.forEach((l, i) => g.drawImage(window.composeCell(imgs, l, l.skin, 'down', 'idle'), 720 + i * 52, 430, 44, 66));
  looks.forEach((l, i) => g.drawImage(window.composeCell(imgs, l, l.skin, 'up', 'idle'), 720 + i * 52, 500, 44, 66));
}, { atl: { trousers: atlRes.trousers.uri, dress: atlRes.dress.uri, overlay: atlRes.overlay.uri }, looks });
const outArgIdx = process.argv.indexOf('--out');
const out = outArgIdx >= 0 && process.argv[outArgIdx + 1] ? path.resolve(process.argv[outArgIdx + 1]) : path.join(GAME, 'art-src', 'preview-chars.png');
fs.mkdirSync(path.dirname(out), { recursive: true });
await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1500, height: 580 } });
await browser.close();
console.log('wrote', out, 'from', Object.values(atlRes).map((a) => a.source).join(', '));
