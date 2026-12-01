#!/usr/bin/env node
// Lean G05-P02 asset/manifest hygiene check:
//   1. Every assets/manifest.json key exists on disk and is referenced by src/ (direct literal or painted.js prefix table).
//   2. SAMPLES.md Art provenance WebP count matches assets/manifest.json.
//   node tools/check-assets.mjs [--game-dir <dir>]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const gi = args.indexOf('--game-dir');
const GAME = path.resolve(gi >= 0 && args[gi + 1] ? args[gi + 1] : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const manifest = JSON.parse(fs.readFileSync(path.join(GAME, 'assets', 'manifest.json'), 'utf8'));
const keys = Object.keys(manifest).sort();
const problems = [];

function readTree(dir) {
  let out = '';
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const fp = path.join(dir, e.name);
    if (e.isDirectory()) out += readTree(fp);
    else if (/\.(js|mjs|html)$/.test(e.name)) out += '\n' + fs.readFileSync(fp, 'utf8');
  }
  return out;
}
const src = readTree(path.join(GAME, 'src'));
const worldSrc = fs.existsSync(path.join(GAME, 'src/js/sim/world.js')) ? fs.readFileSync(path.join(GAME, 'src/js/sim/world.js'), 'utf8') : '';
const paintedSrc = fs.existsSync(path.join(GAME, 'src/js/render/painted.js')) ? fs.readFileSync(path.join(GAME, 'src/js/render/painted.js'), 'utf8') : '';
const bldIds = new Set([...worldSrc.matchAll(/\[\s*'[^']+',\s*'([^']+)',\s*'[^']*',\s*\d+,\s*\d+,\s*\d+,\s*\d+/g)].map((m) => m[1]));
const treeBlock = (paintedSrc.match(/const\s+TREE\s*=\s*\{([^\n;]+)\}/) || ['', ''])[1];
const treeKinds = new Set([...treeBlock.matchAll(/([a-z]+)\s*:\s*\{/g)].map((m) => m[1]));
const animBlock = (paintedSrc.match(/const\s+ANIMAL_W\s*=\s*\{([^}]+)\}/) || ['', ''])[1];
const animKinds = new Set([...animBlock.matchAll(/['"]?([\w-]+)['"]?\s*:/g)].map((m) => m[1]));

const isReferenced = (k) => {
  if (src.includes(`'${k}'`) || src.includes(`"${k}"`)) return true;
  if (k.startsWith('bld-') && paintedSrc.includes("'bld-'") && bldIds.has(k.slice(4))) return true;
  if (k.startsWith('tree-') && treeKinds.has(k.slice(5).replace(/-(sp|su|fa|wi)$/, ''))) return true;
  if (k.startsWith('animal-') && paintedSrc.includes("'animal-'") && animKinds.has(k.slice(7))) return true;
  return false;
};

for (const k of keys) {
  const fp = path.join(GAME, 'assets', manifest[k].file || (k + '.webp'));
  if (!fs.existsSync(fp)) problems.push(`missing file for manifest key "${k}": assets/${manifest[k].file || (k + '.webp')}`);
  if (!isReferenced(k)) problems.push(`unreferenced manifest key in src/: "${k}"`);
}

const samples = fs.readFileSync(path.join(GAME, 'SAMPLES.md'), 'utf8');
const prov = (samples.split(/^##\s+Art provenance/m)[1] || '').split(/^##\s+/m)[0];
const paintedMatch = prov.match(/\|\s*Painted images[^|]*\|\s*(\d+)\s+WebP files\s*\|/i);
const charMatch = prov.match(/\|\s*Characters[^|]*\|\s*(\d+)(?:\s+WebP files)?\s*\|/i);
const totalMatch = prov.match(/\|\s*Packing[^|]*\|\s*(\d+)\s+WebP files total\s*\|/i);
if (!paintedMatch || !charMatch) {
  problems.push('SAMPLES.md Art provenance table is missing Painted images / Characters WebP counts');
} else {
  const sum = Number(paintedMatch[1]) + Number(charMatch[1]);
  if (sum !== keys.length) problems.push(`SAMPLES.md Art provenance count (${paintedMatch[1]} + ${charMatch[1]} = ${sum}) does not match assets/manifest.json (${keys.length})`);
  if (totalMatch && Number(totalMatch[1]) !== keys.length) problems.push(`SAMPLES.md Packing total (${totalMatch[1]}) does not match assets/manifest.json (${keys.length})`);
}

if (problems.length) {
  console.error(`FAIL  check-assets (${problems.length} problem(s))`);
  for (const p of problems) console.error('      ✗ ' + p);
  process.exit(1);
}
console.log(`PASS  check-assets: ${keys.length} manifest keys referenced in src/ and synced with SAMPLES.md (${paintedMatch[1]} painted + ${charMatch[1]} char atlases)`);
