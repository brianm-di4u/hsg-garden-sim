// The one runtime page guard (Owner Decision 186, ruling 16, replacing Decision 171) and shipped payload cap (Owner
// Decision 180, ruling 14): document.documentElement.outerHTML must stay under 720 KB = 737,280 chars (in play and
// modal-open), and the shipped portal payload (index.html + assets/ + vendor/) must stay <= 3.8 MiB = 3,984,588 bytes.
// Every size test imports these constants and helpers and keeps no copy.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PAGE_GUARD = 720 * 1024;
export const GUARD_TEXT = PAGE_GUARD.toLocaleString('en-US');
export const PAYLOAD_CAP = 3984588; // 3.8 MiB (Owner Decision 180)

export const pageChars = (t) => t.page.evaluate(() => document.documentElement.outerHTML.length);

// Measures the page now, logs the figure, the room left and the rendering mode (HS_GPU=1 / --gpu or software).
export async function pageSize(t, what = 'in play') {
  const n = await pageChars(t);
  t.log(`outerHTML chars ${what}: ${n} (${PAGE_GUARD - n} left under ${GUARD_TEXT}; ${t.gpu ? 'HS_GPU=1' : 'software, HS_GPU unset'})`);
  return n;
}

function dirBytes(p) {
  if (!fs.existsSync(p)) return 0;
  let total = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const fp = path.join(p, e.name);
    total += e.isDirectory() ? dirBytes(fp) : fs.statSync(fp).size;
  }
  return total;
}

export function shippedBytes(root = ROOT) {
  const indexBytes = fs.statSync(path.join(root, 'index.html')).size;
  const payload = indexBytes + dirBytes(path.join(root, 'assets')) + dirBytes(path.join(root, 'vendor'));
  return { indexBytes, payload };
}
