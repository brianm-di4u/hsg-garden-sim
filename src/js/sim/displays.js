import * as D from './data.js';
import { stream, rnd, pick } from './rng.js';
import { key, toast, sound, emit, addItem, removeItem, count, spend, hasPerk } from './core.js';
import { doy, hours } from './calendar.js';
export const SHOWS = {
  hl: { name: 'Holiday Lights', install: [D.yd('fa', 5), D.yd('fa', 25)], live: [D.yd('fa', 26), D.yd('wi', 10)], strike: [D.yd('wi', 11), D.yd('wi', 19)], crewIn: 1, crewOut: 2 },
  fall: { name: 'Fall in the Woodlands', install: [D.yd('fa', 1), D.yd('fa', 5)], live: [D.yd('fa', 4), D.yd('fa', 25)], strike: [D.yd('fa', 26), D.yd('fa', 28)], crewIn: 2, crewOut: 2 },
};
export function phase(show, d) {
  const s = SHOWS[show];
  if (D.inWindow(s.install, d)) return D.inWindow(s.live, d) ? 'live' : 'install';
  if (D.inWindow(s.live, d)) return 'live';
  if (D.inWindow(s.strike, d)) return 'strike';
  return null;
}
export function canInstall(S, show, d = doy(S)) {
  const ph = phase(show, d);
  if (ph === 'install') return true;
  if (ph !== 'live') return false;
  return show === 'fall' || (show === 'hl' && (S.time < 1020 || hours(S).mode === 'closed'));
}
export const pieceState = (S, id) => (S.disp[id] ? S.disp[id].st : 'stored');
export const isUp = (S, id) => !!S.disp[id];
export const lit = (S, m, d) => m.show === 'hl' && S.disp[m.id] && S.disp[m.id].st === 'ok' && (phase('hl', d) === 'live' || phase('hl', d) === 'install');
export function counts(gm, show) {
  const S = gm.S, out = { total: 0, up: 0, ok: 0, dark: 0, set: 0 };
  for (const m of gm.world.markers) { if (m.show !== show) continue; out.total++; const st = S.disp[m.id]; if (!st) continue; out.up++; out[st.st]++; }
  return out;
}
export function placePiece(gm, m, itemId, record) {
  const S = gm.S, d = doy(S), ph = phase(m.show, d);
  if (!count(S, itemId)) return { none: true };
  if (m.item !== itemId) { toast(gm, `This spot is marked for a ${D.itemName(m.item).toLowerCase()}.`); return { none: true }; }
  if (!canInstall(S, m.show, d)) { toast(gm, ph === 'live' && m.show === 'hl' ? 'Holiday Lights pieces go out during the day (before 5:00 PM opening).' : `${SHOWS[m.show].name} pieces go out during the install window.`); return { none: true }; }
  if (S.disp[m.id]) { toast(gm, 'That piece is already in place.'); return { none: true }; }
  if (!spend(gm, 'place')) return { none: true };
  S.disp[m.id] = { st: m.show === 'fall' ? 'ok' : 'set' }; gm.navVersion++; record('install', null, 1); sound(gm, 'place'); return { used: true, fx: 'spark' };
}
export function reelOn(gm, m, record) {
  const S = gm.S, d = doy(S), ph = phase(m.show, d), st = S.disp[m.id];
  if (ph === 'strike' && st) {
    if (!spend(gm, 'reel')) return { none: true };
    delete S.disp[m.id]; gm.navVersion++;
    const overflow = !m.wrap ? addItem(S, m.item, 1) : 0;
    if (overflow > 0) toast(gm, `Pack full — sent ${D.itemName(m.item).toLowerCase()} straight to Lights Storage.`);
    record('strike', null, 1); sound(gm, 'pickup'); return { done: true, fx: 'spark', overflow };
  }
  if (m.wrap && !st) {
    if (!canInstall(S, m.show, d)) { toast(gm, ph === 'live' && m.show === 'hl' ? 'Wrap trees during the day (before 5:00 PM opening).' : 'Trees are wrapped during the Holiday Lights install (from mid-September).'); return { none: true }; }
    if (!spend(gm, 'reel')) return { none: true };
    S.disp[m.id] = { st: 'set' }; record('install', null, 1); sound(gm, 'place'); return { done: true, fx: 'spark' };
  }
  if (!st) return null;
  if (st.st === 'set') {
    if (!spend(gm, 'reel')) return { none: true };
    st.st = rnd(stream(S.seed, 'test', m.id, S.day, S.time)) < 0.12 ? 'dark' : 'ok'; record('test', null, 1);
    if (st.st === 'dark') { toast(gm, 'A dead strand. Use the reel again to swap it.', 'warn'); sound(gm, 'nope'); } else sound(gm, 'quest');
    return { done: true, fx: 'spark' };
  }
  if (st.st === 'dark') {
    if (!spend(gm, 'reel')) return { none: true };
    st.st = 'ok'; record('repair', null, 1); sound(gm, 'quest');
    const h = hours(S);
    if (m.show === 'hl' && h.mode === 'lights' && S.time >= h.open && S.time < h.close) {
      S.rateBonus += 2;
      S.daystats.fuseRescue = (S.daystats.fuseRescue || 0) + 1;
      toast(gm, 'Fuse-Box Rescue! The lights burst back on to cheers from the path.', 'good');
      for (const v of S.visitors) if (Math.hypot(v.x - (m.x + 0.5), v.y - (m.y + 0.5)) < 8) { v.emote = '♥'; v.emoteT = 120; }
    }
    return { done: true, fx: 'spark' };
  }
  if (st.st === 'ok') { toast(gm, m.show === 'hl' ? 'Lit and working.' : 'Looking good.'); return { done: true }; }
  return null;
}
export function takeFromStorage(gm, info = null) {
  const S = gm.S, d = doy(S), want = {};
  for (const m of gm.world.markers) if (!m.wrap && !S.disp[m.id] && canInstall(S, m.show, d)) want[m.item] = (want[m.item] || 0) + 1;
  let given = 0, blocked = 0;
  for (const [id, n] of Object.entries(want)) {
    const k = Math.max(0, Math.min(n - count(S, id), 10 - given));
    if (k > 0) { const left = addItem(S, id, k); given += k - left; blocked += left; }
  }
  if (info) info.blocked = blocked;
  return given;
}
export function returnToStorage(gm) {
  const S = gm.S; let n = 0;
  for (const it of [...S.inv]) if (it && D.ITEMS[it.id] && D.ITEMS[it.id].kind === 'display') { n += it.n; removeItem(S, it.id, it.n); }
  return n;
}
export function nightly(gm, sum) {
  const S = gm.S, d = doy(S), r = stream(S.seed, 'crew', S.day);
  for (const show of ['hl', 'fall']) {
    const ph = phase(show, d), s = SHOWS[show], mine = gm.world.markers.filter((m) => m.show === show);
    if (ph === 'install') {
      const left = mine.filter((m) => !S.disp[m.id] && !m.wrap && !(m.item === 'hl:blossom' || m.item === 'fd:mums'));
      for (let i = 0; i < s.crewIn && left.length; i++) { const m = left.splice(Math.floor(rnd(r) * left.length), 1)[0]; S.disp[m.id] = { st: 'ok', crew: true }; gm.navVersion++; sum.crew = (sum.crew || 0) + 1; }
    }
    if (ph === 'strike') {
      const up = mine.filter((m) => S.disp[m.id]);
      for (let i = 0; i < s.crewOut && up.length; i++) { const m = up.splice(Math.floor(rnd(r) * up.length), 1)[0]; delete S.disp[m.id]; gm.navVersion++; sum.crewOut = (sum.crewOut || 0) + 1; }
    }
    if (!ph) for (const m of mine) if (S.disp[m.id]) { delete S.disp[m.id]; gm.navVersion++; sum.leftover = (sum.leftover || 0) + 1; }
    if (show === 'hl' && ph === 'live') {
      const dale = hasPerk(S, 'dale');
      const baseP = S.weather === 'rain' || S.weather === 'ice' || S.weather === 'storm' ? 0.08 : 0.035;
      const p = dale ? baseP * 0.6 : baseP;
      const cap = dale ? 3 : 4;
      for (const m of mine) {
        if ((sum.dark || 0) >= cap) break;
        const st = S.disp[m.id];
        if (st && st.st === 'ok' && rnd(r) < p) { st.st = 'dark'; sum.dark = (sum.dark || 0) + 1; }
      }
    }
  }
}
