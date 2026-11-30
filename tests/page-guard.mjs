// The one runtime page guard (Owner Decision 171, rulings 8 and 9): document.documentElement.outerHTML must stay
// under 690 KB = 706,560 chars, measured in play. Every size test imports this constant and helper and keeps no copy.
export const PAGE_GUARD = 690 * 1024;
export const GUARD_TEXT = PAGE_GUARD.toLocaleString('en-US');

export const pageChars = (t) => t.page.evaluate(() => document.documentElement.outerHTML.length);

// Measures the page now, logs the figure, the room left and the rendering mode (HS_GPU=1 / --gpu or software).
export async function pageSize(t, what = 'in play') {
  const n = await pageChars(t);
  t.log(`outerHTML chars ${what}: ${n} (${PAGE_GUARD - n} left under ${GUARD_TEXT}; ${t.gpu ? 'HS_GPU=1' : 'software, HS_GPU unset'})`);
  return n;
}
