import * as sim from './sim/sim.js';
import * as D from './sim/data.js';
import { ZONES, W, H, G, isWater } from './sim/world.js';
import { iconURL, personSprite } from './render/art.js';
import * as PA from './render/painted.js';
import { UI_THEME } from './render/palette.js';
export const qs = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
let app = null;
let FACT = new Map();
let questExpanded = false;
let hudBound = false;
export function syncHudHeight() {
const el = document.getElementById('hud');
if (!el || el.hidden) return;
const h = Math.round(el.offsetHeight);
if (h > 0 && last.hudH !== h) { last.hudH = h; document.documentElement.style.setProperty('--hud-h', h + 'px'); }
}
function toggleQuest() {
questExpanded = !questExpanded;
const qEl = qs('#h-quest');
if (!qEl) return;
qEl.classList.toggle('expanded', questExpanded);
qEl.setAttribute('aria-expanded', questExpanded ? 'true' : 'false');
const chev = qEl.querySelector('.q-chev');
if (chev) chev.textContent = questExpanded ? '▴' : '▾';
syncHudHeight();
}
export function init(a, facts) {
app = a; FACT = new Map(facts.map((f) => [f.id, f]));
if (!hudBound) {
hudBound = true;
const qEl = qs('#h-quest');
if (qEl) {
qEl.addEventListener('click', toggleQuest);
qEl.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); toggleQuest(); } });
}
window.addEventListener('resize', syncHudHeight);
}
}
export const fact = (id) => FACT.get(id);
export function applyTheme() {
const t = UI_THEME, r = document.documentElement.style;
r.setProperty('--ui-bg', t.bg); r.setProperty('--ui-fg', t.fg); r.setProperty('--ui-accent', t.accent);
r.setProperty('--ui-accent-fg', t.accentFg); r.setProperty('--ui-muted', t.muted); r.setProperty('--ui-border', t.border); r.setProperty('--ui-font', t.font); r.setProperty('--ui-display', t.display);
}
const last = {};
const setText = (id, v) => { if (last[id] !== v) { last[id] = v; const el = document.getElementById(id); if (el) el.textContent = v; } };
const WX = { clear: ['☀', 'Clear'], rain: ['🌧', 'Rain'], storm: ['⛈', 'Storm'], snow: ['❄', 'Snow'], ice: ['🧊', 'Ice'], fog: ['🌫', 'Fog'], heat: ['🔥', 'Hot'] };
export const leaves = (r) => { const n = Math.round(r * 2) / 2; return '🍃'.repeat(Math.floor(n)) + (n % 1 ? '½' : ''); };
export function hud(gm) {
const S = gm.S;
setText('h-date', `${sim.dateLabel(S)} · ${sim.realDate(sim.doy(S))}`);
const h = sim.hours(S);
setText('h-time', sim.clock(S) + (h.mode === 'closed' ? ' · Closed' : sim.isOpen(S) ? (h.mode === 'lights' ? ' · Lights' : ' · Open') : ''));
const wx = S.weather + (S.freezeTonight ? '!' : '');
if (last.wx !== wx) { last.wx = wx; const [ic, word] = WX[S.weather] || WX.clear; const el = document.getElementById('h-wx'); if (el) el.innerHTML = `<span aria-hidden="true">${ic}</span><span class="wx-w"> ${word}${S.freezeTonight ? ' · freeze tonight' : ''}</span>`; }
const pulse = sim.livePulse(gm);
const moneyStr = `${money(S.money)} · ${S.rating.toFixed(1)}★${pulse ? pulse.arrow : ''}`;
if (last['h-money'] !== moneyStr) {
last['h-money'] = moneyStr;
const el = document.getElementById('h-money');
if (el) {
el.textContent = moneyStr;
if (pulse) {
el.dataset.pulse = pulse.trend;
el.title = `14-day rating ${S.rating.toFixed(1)}★ · today ${pulse.rating.toFixed(1)}★ (${pulse.visitors} visitors)`;
} else {
delete el.dataset.pulse;
el.title = `14-day Garden Rating ${S.rating.toFixed(1)}★`;
}
}
}
setText('h-energy', `${Math.round(S.energy)}/${S.maxEnergy}`);
const pct = Math.round(S.energy / S.maxEnergy * 100);
const low = S.energy <= 15;
if (last.ebar !== pct || last.elow !== low) {
last.ebar = pct; last.elow = low;
qs('#h-ebar').style.width = pct + '%';
qs('.h-energy').classList.toggle('low', low);
const lowEl = document.getElementById('h-elow');
if (lowEl) lowEl.hidden = !low;
}
const p = S.player, zone = sim.zoneAt(gm, Math.floor(p.x), Math.floor(p.y - 0.1));
const open = S.orders.filter((o) => !o.done);
const banner = sim.readinessBanner(gm);
const radioOk = sim.canRadioClockOut(S);
const sig = S.orders.map((o) => o.id + o.prog + (o.done ? 1 : 0)).join('|') + zone.name + '|' + (banner ? banner.short : '') + '|' + (radioOk ? 1 : 0);
if (last.quest !== sig) {
last.quest = sig;
const qEl = qs('#h-quest');
const done = S.orders.length - open.length;
const chev = open.length > 1 ? `<span class="q-chev" aria-hidden="true">${questExpanded ? '▴' : '▾'}</span>` : '';
const headHtml = `<div class="q-head"><div class="zone">${esc(zone.name)}</div><div class="q-meta"><b>Work orders · ${done}/${S.orders.length}</b>${chev}</div></div>`;
const bannerHtml = banner ? `<div class="q-banner">${esc(banner.short)}</div>` : '';
const listHtml = open.length
? `<div class="q-list">${open.map((o) => `<div class="q"><span class="q-t">◇ ${esc(o.title)}</span><span class="q-p muted">${esc(sim.progressText(o))}</span></div>`).join('')}</div>` + (open.length > 3 ? `<div class="q-more muted">+${open.length - 3} more</div>` : '')
: `<div class="q-list"><div class="q"><span class="q-t">${radioOk ? '✓ Board clear. Clock out at the barn or by Field Radio (Menu).' : '✓ Board clear. Walk the garden, or clock out at the barn.'}</span></div></div>`;
qEl.innerHTML = headHtml + bannerHtml + listHtml;
qEl.classList.toggle('expanded', questExpanded);
qEl.setAttribute('aria-expanded', questExpanded ? 'true' : 'false');
syncHudHeight();
}
const fs = document.documentElement.style.fontSize;
if (last.fs !== fs) { last.fs = fs; syncHudHeight(); }
hotbar(gm);
}
const tulipShapeSvg = (shape, color) => {
const stroke = shape === 'square' ? 'rgba(31,51,38,0.55)' : 'rgba(242,239,228,0.65)';
const el = {
circle: `<circle cx="8" cy="8" r="5.5" fill="${color}" stroke="${stroke}" stroke-width="1"/>`,
diamond: `<polygon points="8,1.5 14.2,8 8,14.5 1.8,8" fill="${color}" stroke="${stroke}" stroke-width="1"/>`,
square: `<rect x="2.8" y="2.8" width="10.4" height="10.4" fill="${color}" stroke="${stroke}" stroke-width="1"/>`,
triangle: `<polygon points="8,1.8 14.4,13.4 1.6,13.4" fill="${color}" stroke="${stroke}" stroke-width="1" stroke-linejoin="round"/>`,
hexagon: `<polygon points="8,1.5 13.6,4.75 13.6,11.25 8,14.5 2.4,11.25 2.4,4.75" fill="${color}" stroke="${stroke}" stroke-width="1" stroke-linejoin="round"/>`,
star: `<polygon points="8,1.2 9.9,5.5 14.6,5.9 11,9 12.1,13.6 8,11.1 3.9,13.6 5,9 1.4,5.9 6.1,5.5" fill="${color}" stroke="${stroke}" stroke-width="0.9" stroke-linejoin="round"/>`,
}[shape] || '';
return `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">${el}</svg>`;
};
const tulipBadgeHtml = (colorKey) => {
const b = D.TULIP_BADGES[colorKey];
if (!b) return '';
return `<span class="tulip-badge" data-cultivar="${esc(colorKey)}" data-code="${b.code}" data-shape="${b.shape}">${tulipShapeSvg(b.shape, b.color)}<span>${b.code}</span></span>`;
};
const bulbCodeSuffix = (id) => {
if (!id || !id.startsWith('bulb:')) return '';
const b = D.TULIP_BADGES[id.slice(5)];
return b ? ` (${b.code})` : '';
};
const slotTulipBadge = (id) => {
if (!id || !id.startsWith('bulb:')) return '';
const k = id.slice(5), b = D.TULIP_BADGES[k];
if (!b) return '';
return `<span class="slot-tulip" data-cultivar="${esc(k)}" data-code="${b.code}" data-shape="${b.shape}" aria-hidden="true">${tulipShapeSvg(b.shape, b.color)}<span>${b.code}</span></span>`;
};
export function hotbar(gm) {
const S = gm.S;
const sig = S.inv.slice(0, sim.HOTBAR).map((it) => (it ? it.id + it.n : '-')).join(',') + '|' + S.sel + '|' + S.can + '|' + S.tier;
if (last.hot === sig) return;
last.hot = sig;
const cap = D.CAN_CAP[S.tier];
const hb = qs('#hotbar');
hb.innerHTML = S.inv.slice(0, sim.HOTBAR).map((it, i) => `<button class="slot${i === S.sel ? ' sel' : ''}" data-act="hot" data-arg="${i}" aria-pressed="${i === S.sel ? 'true' : 'false'}" aria-label="Slot ${i + 1}: ${it ? esc(nameOf(S, it.id)) + bulbCodeSuffix(it.id) + (it.n > 1 ? ' ×' + it.n : '') : 'empty'}${i === S.sel ? ' (selected)' : ''}">
<span class="k">${i + 1}</span>${it ? `${icon(it.id)}${slotTulipBadge(it.id)}${it.n > 1 ? `<span class="n">${it.n}</span>` : ''}` : ''}
${it && it.id === 'can' ? `<span class="jug"><i style="width:${Math.round(S.can / cap * 100)}%"></i></span>` : ''}</button>`).join('');
if (hb.scrollWidth > hb.clientWidth) hb.querySelector('.slot.sel')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
export function resetHud() {
for (const k of Object.keys(last)) delete last[k];
questExpanded = false;
const qEl = qs('#h-quest');
if (qEl) { qEl.classList.remove('expanded'); qEl.setAttribute('aria-expanded', 'false'); }
qs('.h-energy')?.classList.remove('low');
const lowEl = document.getElementById('h-elow');
if (lowEl) lowEl.hidden = true;
}
const nameOf = (S, id) => (D.ITEMS[id] && D.ITEMS[id].kind === 'tool' ? D.toolName(id, S.tier) : D.itemName(id));
export function describeTarget(gm) {
const S = gm.S;
const t = sim.target(gm), k = t.x + ',' + t.y;
const npc = sim.npcAt(gm, t.x, t.y);
if (npc) return `Talk to ${D.PEOPLE[npc].name.split(' ')[0]}`;
const bird = sim.peafowlAt(gm, t.x, t.y);
if (bird) return S.peafowlInBeds[bird.id] ? `Shoo ${bird.id === 'george' ? 'George' : 'the peahen'} out of the bed` : `Admire ${bird.id === 'george' ? 'George' : 'the peahen'}`;
const bi = t.x >= 0 && t.y >= 0 && t.x < W && t.y < H ? gm.bmap[t.y * W + t.x] : -1;
if (bi >= 0) {
const b = gm.world.buildings[bi];
if (!sim.canTriggerBuilding(gm, b, t.x, t.y)) return '';
return { barn: 'Open: work-order board', greenhouse: 'Open: supply bench', storage: 'Open: Lights Storage', cafe: 'Open: Chipmunk Café', welcome: 'Open: GardenShop', chapel: 'Read: Anthony Chapel', pavilion: 'Read: Garvan Pavilion', treehouse: 'Read: the Treehouse', carillon: 'Read: the carillon', brides: 'Admire: Millsap Bride\'s Hall', grooms: 'Admire: Evans Groom\'s Quarters' }[b.id] || '';
}
const inPackOffHotbar = (itemId) => S.inv.slice(sim.HOTBAR).some((it) => it && it.id === itemId);
const inHotbarSlot = (itemId) => S.inv.slice(0, sim.HOTBAR).findIndex((it) => it && it.id === itemId);
const f = gm.fixed[k] || (['pergola', 'acoustic'].includes(gm.fixed[t.px + ',' + t.py]?.t) ? gm.fixed[t.px + ',' + t.py] : null);
if (f) {
if (f.t === 'feeder') {
if (S.feederFilled && S.feederFilled[k] === S.day) return 'Bird feeder (filled today)';
if (inPackOffHotbar('seed')) return 'Fill feeder with Bird seed [in Pack]';
if (sim.count(S, 'seed')) return 'Fill bird feeder';
return 'Bird feeder (needs bird seed)';
}
if (f.t === 'fairy' && S.fairy !== sim.season(S) + sim.yearNo(S)) {
if (inPackOffHotbar('decor')) return 'Decorate Fairy Village [in Pack]';
if (sim.count(S, 'decor')) return 'Decorate Fairy Village';
return 'Fairy Village (needs decor from Greenhouse)';
}
if (f.t === 'venue' && S.wedding && S.wedding.venue === f.k) {
if (!S.wedding.setup) return sim.count(S, 'kit') ? 'Set up wedding' : 'Wedding site (needs wedding kit from Greenhouse)';
if (!S.wedding.struck && S.time >= S.wedding.at + 120) return 'Strike wedding setup';
}
if (f.t === 'falls') return f.y > 40 ? 'Waterfall: Pine Wind Falls' : 'Waterfall: Adventure Garden Falls';
if (f.t === 'bench') return S.flags?.benchRestDay === S.day ? 'Sit on the bench' : 'Rest on the bench (+5 energy)';
return { sign: 'Read the plaque', fingerpost: 'Read trail fingerpost', acoustic: 'Listen: Klipsch Amphitheater stone', feeder: 'Bird feeder', fairy: 'Fairy Village', venue: 'Wedding site', pergola: 'Dooley Pergola', falls: 'Waterfall' }[f.t] || '';
}
const sel = sim.selected(S), id = sel && sel.id;
const m = gm.markerMap[k];
const d = sim.doy(S), tulipWindow = D.inEvent('tulipPlanting', d), bed = gm.bedMap[k], g = sim.ground(gm, t.x, t.y);
const o = S.objs[k];
const toolLbl = (tid) => D.toolName(tid, S.tier || 1);
if (m) {
const st = S.disp[m.id], ph = sim.phase(m.show, d);
if (!st) {
if (m.wrap && sim.canInstall(S, m.show, d)) return id === 'reel' ? 'Wrap this tree in lights' : `Wrap tree (${toolLbl('reel')})`;
if (!m.wrap && sim.canInstall(S, m.show, d)) {
if (id === m.item) return `Place ${D.itemName(m.item).toLowerCase()}`;
if (inPackOffHotbar(m.item)) return `Place ${D.itemName(m.item)} [in Pack — press I]`;
const hs = inHotbarSlot(m.item);
if (hs >= 0) return `Place ${D.itemName(m.item)} (slot ${hs + 1})`;
return `Needs ${D.itemName(m.item).toLowerCase()} (Lights Storage)`;
}
if (ph === 'live') return m.wrap ? 'Holiday Lights tree (wrap before 5:00 PM)' : `${D.itemName(m.item)} spot (place before 5:00 PM)`;
} else {
if (ph === 'strike') return id === 'reel' ? 'Take it down' : `Take down (${toolLbl('reel')})`;
if (st.st === 'set') return id === 'reel' ? 'Test the lights' : `Test the lights (${toolLbl('reel')})`;
if (st.st === 'dark') return id === 'reel' ? 'Fix the dead strand' : `Fix dead strand (${toolLbl('reel')})`;
if (m.item === 'hl:cocoa' && st.st === 'ok' && sim.hours(S).mode === 'lights' && S.time >= 1020 && S.time < 1290) return sim.hasTomasComp(S) ? 'Buy hot chocolate (free from Tomás)' : 'Buy hot chocolate ($4)';
if (st.st === 'ok' && id === 'reel') return 'Working';
}
}
if (sel) {
if (id === 'trowel' && tulipWindow && S.beds[k] && S.beds[k].p === 'tulip') return 'Lift tulip bulbs';
if (id === 'straw' && g === G.BED) return 'Spread pine straw';
if (id && id.startsWith('bulb:') && bed && !S.beds[k]) {
const held = id.slice(5), hb = D.TULIP_BADGES[held];
if (tulipWindow) {
const want = sim.tulipDesign(bed, t.x, t.y, sim.yearNo(S)), wb = D.TULIP_BADGES[want];
if (wb && hb) {
return held === want
? `Plant ${wb.name} (${wb.code}) tulips — Match`
: `Plant ${hb.name} (${hb.code}) — Mismatch: needs ${wb.name} (${wb.code})`;
}
}
return `Plant ${held} tulips`;
}
if (id === 'annuals' && bed && !S.beds[k]) return 'Plant annuals';
if (id === 'cloth' && S.beds[k] && S.beds[k].p === 'tulip' && !S.covered[k]) return 'Cover bed with frost cloth';
}
if (S.litter[k]) return id === 'grabber' ? 'Pick up litter' : `Pick up litter (${toolLbl('grabber')})`;
if (S.weeds[k]) return id === 'trowel' ? 'Pull weeds' : `Pull weeds (${toolLbl('trowel')})`;
if (S.leaves[k]) {
const v = S.tier >= 2 ? 'Blow leaves' : 'Rake leaves';
return id === 'rake' ? v : `${v} (${toolLbl('rake')})`;
}
if (o && o.t === 'limb') return id === 'saw' ? 'Cut up the fallen limb' : `Cut fallen limb (${toolLbl('saw')})`;
if (o && o.t === 'plant' && o.k === 'privet') return id === 'saw' ? 'Cut out the privet' : `Cut invasive privet (${toolLbl('saw')})`;
const b = S.beds[k], L = sim.bedLook(S, b, d);
if (L && (L.stage === 'spent' || L.stage === 'tired' || (L.stage === 'burnt' && D.inWindow([D.yd('sp', 15), D.yd('sp', 28)], d)))) {
return id === 'trowel' ? 'Pull the spent plants' : `Pull spent plants (${toolLbl('trowel')})`;
}
if (L && L.stage === 'burnt') {
return id === 'trowel' ? 'Deadhead burnt tulips' : `Deadhead burnt tulips (${toolLbl('trowel')})`;
}
if (o && o.t === 'plant' && D.PLANTS[o.k] && D.PLANTS[o.k].thirsty && !S.watered[k]) {
return id === 'can' ? `Water the ${D.PLANTS[o.k].name.toLowerCase()}` : `Water ${D.PLANTS[o.k].name.toLowerCase()} (${toolLbl('can')})`;
}
if (b && b.p === 'annual' && !S.watered[k]) {
return id === 'can' ? 'Water the annuals' : `Water annuals (${toolLbl('can')})`;
}
if (isWater(g) && S.can < D.CAN_CAP[S.tier || 1]) {
return `Refill ${toolLbl('can').toLowerCase()}`;
}
if (o && (o.t === 'plant' || (o.t === 'tree' && o.k === 'jmaple')) && sim.needsPrune(o, d, sim.yearNo(S))) {
return id === 'pruners' ? `Prune the ${D.PLANTS[o.k].name.toLowerCase()}` : `Prune ${D.PLANTS[o.k].name.toLowerCase()} (${toolLbl('pruners')})`;
}
if (g === G.LAWN && S.grass[k]) return id === 'mower' ? 'Mow' : `Mow lawn (${toolLbl('mower')})`;
if (tulipWindow && b && b.p === 'tulip') return 'Lift tulip bulbs (select Trowel)';
if (tulipWindow && bed && !b) {
const want = sim.tulipDesign(bed, t.x, t.y, sim.yearNo(S)), wb = D.TULIP_BADGES[want];
if (wb) {
if (inPackOffHotbar('bulb:' + want)) return `Plant ${wb.name} (${wb.code}) tulips [in Pack — press I]`;
const hs = inHotbarSlot('bulb:' + want);
if (hs >= 0) return `Plant ${wb.name} (${wb.code}) tulips (slot ${hs + 1})`;
return `Tulip design: ${wb.name} (${wb.code})`;
}
}
if (S.freezeTonight && b && b.p === 'tulip' && !S.covered[k] && id !== 'cloth') {
if (inPackOffHotbar('cloth')) return 'Cover with Frost cloth [in Pack — press I]';
const hs = inHotbarSlot('cloth');
if (hs >= 0) return `Cover with Frost cloth (slot ${hs + 1})`;
return 'Needs frost cloth (Greenhouse)';
}
if (D.inWindow([D.yd('sp', 15), D.yd('su', 20)], d) && bed && !b && id !== 'annuals') {
if (inPackOffHotbar('annuals')) return 'Plant summer annuals [in Pack — press I]';
const hs = inHotbarSlot('annuals');
if (hs >= 0) return `Plant summer annuals (slot ${hs + 1})`;
return 'Needs summer annuals (Greenhouse)';
}
if (g === G.BED && sim.season(S) !== 'wi' && (S.day - (S.mulch[k] ?? -999) > 60) && id !== 'straw') {
if (inPackOffHotbar('straw')) return 'Mulch with Pine straw [in Pack — press I]';
const hs = inHotbarSlot('straw');
if (hs >= 0) return `Mulch with Pine straw (slot ${hs + 1})`;
return 'Needs pine straw (Greenhouse)';
}
if (sel && o && o.t === 'plant' && D.PLANTS[o.k]) { const PL = sim.plantLook(o, d, sim.yearNo(S)); return `${D.PLANTS[o.k].name}${PL.bloom ? ' (in bloom)' : ''}`; }
return '';
}
const TOAST_IC = { info: 'i', good: '✓', warn: '▲', quest: '✦' };
export function toast(text, kind = 'info') {
const k = TOAST_IC[kind] ? kind : 'info';
const box = qs('#toasts');
const same = [...box.children].find((c) => c.dataset.text === text && c.dataset.kind === k);
if (same) {
same.dataset.n = (+same.dataset.n || 1) + 1;
const msg = same.querySelector('.toast-msg');
if (msg) msg.textContent = text + '  ×' + same.dataset.n;
clearTimeout(same._t);
same._t = setTimeout(() => same.remove(), k === 'quest' ? 4200 : 2800);
}
const el = same || document.createElement('div');
if (!same) {
el.className = 'toast ' + k;
el.dataset.text = text;
el.dataset.kind = k;
el.innerHTML = `<span class="toast-ic" aria-hidden="true">${TOAST_IC[k]}</span><span class="toast-msg">${esc(text)}</span>`;
box.appendChild(el);
}
while (box.children.length > 3) box.firstChild.remove();
if (!same) el._t = setTimeout(() => el.remove(), k === 'quest' ? 4200 : 2800);
const sr = qs('#sr'); sr.textContent = ''; sr.textContent = text;
app.toastLog.push(text); if (app.toastLog.length > 30) app.toastLog.shift();
}
const BG_IDS = ['view', 'hud', 'hotbar', 'touch', 'prompt'];
let savedFocusEl = null;
let savedTitleOpener = null;
let renderPatch = false;
export function setPatchMode(on) { renderPatch = !!on; }
export function clearSavedFocus() { savedFocusEl = null; savedTitleOpener = null; }
export function captureOpener(fromModal) {
const a = document.activeElement;
if (fromModal == null) {
savedFocusEl = (a && a !== document.body && a !== document.documentElement && !a.closest('#screen')) ? a : null;
} else if (fromModal === 'title') {
savedTitleOpener = (a && a.closest('#screen') && a.dataset?.act)
? { act: a.dataset.act, arg: a.dataset.arg ?? null }
: null;
}
}
function setBackgroundInert(on) {
for (const id of BG_IDS) {
const el = document.getElementById(id);
if (!el) continue;
if ('inert' in el) el.inert = on;
if (on) el.setAttribute('aria-hidden', 'true');
else el.removeAttribute('aria-hidden');
}
}
function applyDialogAria(root, isTitle) {
if (isTitle) return;
const dlg = root.querySelector('.dialog') || root.querySelector('.panel');
if (!dlg) return;
dlg.setAttribute('role', 'dialog');
dlg.setAttribute('aria-modal', 'true');
const heading = dlg.querySelector('h2, .who');
if (heading) {
if (!heading.id) heading.id = 'modal-title';
dlg.setAttribute('aria-labelledby', heading.id);
dlg.removeAttribute('aria-label');
}
}
function getFocusable(root) {
const sel = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
return [...root.querySelectorAll(sel)].filter((el) => {
if (el.tabIndex < 0) return false;
if (el.closest('[hidden], [inert]')) return false;
const r = el.getBoundingClientRect();
return r.width > 0 && r.height > 0;
});
}
export function trapScreenTab(e) {
const s = qs('#screen');
if (!s || s.hidden) return false;
const list = getFocusable(s);
e.preventDefault();
if (!list.length) return true;
const idx = list.indexOf(document.activeElement);
const next = e.shiftKey
? (idx <= 0 ? list.length - 1 : idx - 1)
: (idx < 0 || idx >= list.length - 1 ? 0 : idx + 1);
list[next].focus();
return true;
}
export function handleScreenArrows(e) {
const s = qs('#screen');
if (!s || s.hidden) return false;
const a = document.activeElement;
if (!a || !s.contains(a)) return false;
const tablist = a.closest('[role="tablist"]');
if (tablist && a.getAttribute('role') === 'tab') {
const tabs = [...tablist.querySelectorAll('[role="tab"]:not([disabled])')];
const i = tabs.indexOf(a);
if (i < 0) return false;
let ni = -1;
if (e.code === 'ArrowRight') ni = (i + 1) % tabs.length;
else if (e.code === 'ArrowLeft') ni = (i - 1 + tabs.length) % tabs.length;
else if (e.code === 'Home') ni = 0;
else if (e.code === 'End') ni = tabs.length - 1;
if (ni < 0) return false;
e.preventDefault();
tabs[ni].focus();
tabs[ni].click();
return true;
}
const rg = a.closest('[role="radiogroup"]');
if (rg && a.getAttribute('role') === 'radio') {
const radios = [...rg.querySelectorAll('[role="radio"]:not([disabled])')];
const i = radios.indexOf(a);
if (i < 0) return false;
let ni = -1;
if (e.code === 'ArrowRight' || e.code === 'ArrowDown') ni = (i + 1) % radios.length;
else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') ni = (i - 1 + radios.length) % radios.length;
else if (e.code === 'Home') ni = 0;
else if (e.code === 'End') ni = radios.length - 1;
if (ni < 0) return false;
e.preventDefault();
radios[ni].focus();
radios[ni].click();
return true;
}
const grid = a.closest('.grid');
if (grid && a.classList.contains('slot')) {
const slots = [...grid.querySelectorAll('.slot')];
const i = slots.indexOf(a);
if (i < 0) return false;
const cols = Math.max(1, getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length);
let ni = -1;
if (e.code === 'ArrowRight') ni = Math.min(slots.length - 1, i + 1);
else if (e.code === 'ArrowLeft') ni = Math.max(0, i - 1);
else if (e.code === 'ArrowDown') ni = i + cols < slots.length ? i + cols : i;
else if (e.code === 'ArrowUp') ni = i - cols >= 0 ? i - cols : i;
else if (e.code === 'Home') ni = 0;
else if (e.code === 'End') ni = slots.length - 1;
if (ni < 0) return false;
e.preventDefault();
if (ni !== i) {
slots[i].tabIndex = -1;
slots[ni].tabIndex = 0;
}
slots[ni].focus();
slots[ni].scrollIntoView({ block: 'nearest' });
return true;
}
return false;
}
function findControl(root, key) {
if (!key) return null;
let el = null;
if (key.act && key.arg != null) el = root.querySelector(`[data-act="${CSS.escape(key.act)}"][data-arg="${CSS.escape(key.arg)}"]`);
else if (key.act) el = root.querySelector(`[data-act="${CSS.escape(key.act)}"]`);
if (!el && key.id) el = root.querySelector('#' + CSS.escape(key.id));
if (el && !el.disabled && el.offsetParent !== null) return el;
return null;
}
export function openDialog(html, opts = {}) {
const { cls = '', isTitle = false } = opts;
const s = qs('#screen');
s.className = 'screen' + (cls ? ' ' + cls : '');
s.innerHTML = html;
s.hidden = false;
setBackgroundInert(true);
applyDialogAria(s, isTitle);
let f = null;
if (isTitle && savedTitleOpener) {
f = findControl(s, savedTitleOpener);
savedTitleOpener = null;
}
if (!f) f = s.querySelector('[data-focus]:not([disabled])') || s.querySelector('button.primary:not([disabled])') || s.querySelector('button:not([disabled])');
if (f) f.focus({ preventScroll: true });
}
export function patchModalBody(html, opts = {}) {
const { cls = '', isTitle = false } = opts;
const s = qs('#screen');
const active = document.activeElement;
const activeKey = (active && s.contains(active))
? { act: active.dataset?.act ?? null, arg: active.dataset?.arg ?? null, id: active.id || null }
: null;
const curPanel = s.querySelector('.panel');
const tpl = document.createElement('template');
tpl.innerHTML = html.trim();
const newPanel = tpl.content.querySelector('.panel');
const sameShell = !s.hidden && curPanel && newPanel && (!!s.querySelector('.dialog') === !!tpl.content.querySelector('.dialog'));
if (sameShell) {
const prevScroll = curPanel.scrollTop;
curPanel.className = newPanel.className;
const styleAttr = newPanel.getAttribute('style');
if (styleAttr != null) curPanel.setAttribute('style', styleAttr);
else curPanel.removeAttribute('style');
curPanel.replaceChildren(...newPanel.childNodes);
applyDialogAria(s, isTitle);
curPanel.scrollTop = prevScroll;
} else {
s.className = 'screen' + (cls ? ' ' + cls : '');
s.innerHTML = html;
s.hidden = false;
setBackgroundInert(true);
applyDialogAria(s, isTitle);
}
const target = findControl(s, activeKey);
if (target) {
const grid = target.closest('.grid');
if (grid && target.classList.contains('slot')) {
for (const sl of grid.querySelectorAll('.slot')) sl.tabIndex = sl === target ? 0 : -1;
}
target.focus({ preventScroll: true });
} else {
const fallback = s.querySelector('[data-focus]:not([disabled])') || s.querySelector('button:not([disabled])');
if (fallback) fallback.focus({ preventScroll: true });
}
}
export function closeDialog(opts = {}) {
const { restoreFocus = true } = opts;
const s = qs('#screen');
s.hidden = true;
s.innerHTML = '';
s.className = 'screen';
setBackgroundInert(false);
if (restoreFocus && savedFocusEl) {
const el = savedFocusEl;
savedFocusEl = null;
if (el.isConnected && !el.disabled && !el.closest('[hidden]')) el.focus({ preventScroll: true });
} else if (!restoreFocus) {
savedFocusEl = null;
}
}
export function show(html, cls = '', opts = {}) {
if (renderPatch) patchModalBody(html, { cls, ...opts });
else openDialog(html, { cls, ...opts });
}
export function hide() { closeDialog({ restoreFocus: false }); }
const closeBtn = '<button class="btn" data-act="close">Close <span class="kbd">Esc</span></button>';
const head = (title, extra = '') => `<div class="row spread"><h2 id="modal-title">${esc(title)}</h2><div class="row">${extra}${closeBtn}</div></div>`;
export function titleScreen(hasSave, saveInfo) {
openDialog(`<div class="title-wrap">
<div class="brand"><h1>Woodland Gardens Keeper</h1><div class="sub">A year on the grounds at Garvan Woodland Gardens</div></div>
<div class="title-menu">
${hasSave ? `<button class="btn primary" data-act="continue" data-focus>Continue</button>` : `<button class="btn" disabled>Continue</button>`}
<button class="btn ${hasSave ? '' : 'primary'}" data-act="newgame" ${hasSave ? '' : 'data-focus'}>New game</button>
<button class="btn" data-act="open" data-arg="settings">Settings</button>
<button class="btn" data-act="open" data-arg="help">Help</button>
<button class="btn" data-act="open" data-arg="about">About</button>
</div>
<div class="title-notes">
${saveInfo ? `<div class="title-note">${esc(saveInfo)}</div>` : ''}
<div class="title-note">A gardening and grounds-keeping sim set at the real Garvan Woodland Gardens in Hot Springs, Arkansas. Staff and prices are invented; garden facts cite their sources.</div>
</div>
</div>`, { cls: 'title', isTitle: true });
}
export function confirmNewGameScreen(info = {}) {
const locked = !!info.saveLocked;
const title = locked ? 'Start without saving?' : 'Replace saved game?';
const body = locked
? '<p>A save from a newer version was found; this visit will not overwrite it.</p><p class="small muted">You can still start a new game, but progress from this visit will not be saved.</p>'
: `<p>Starting a new game will replace your current save${info.date ? ` (<b>${esc(info.date)} · ${money(info.money ?? 0)}</b>)` : ''}.</p><p class="small muted">Choose Continue on the title screen if you want to keep that garden.</p>`;
const confirmLabel = locked ? 'Play without saving' : 'Replace saved game';
show(`<div class="panel" style="max-width:28rem" role="dialog" aria-label="${esc(title)}"><h2>${esc(title)}</h2>
${body}
<div style="display:grid;gap:8px;margin-top:12px">
<button class="btn primary" data-act="close" data-focus>Cancel</button>
<button class="btn" data-act="newgameConfirm">${esc(confirmLabel)}</button>
</div></div>`);
}
export function helpScreen(tab = 'controls') {
const k = app.settings.keys;
const kb = (a) => k[a].map((x) => `<span class="kbd">${esc(keyName(x))}</span>`).join(' ');
const active = ['controls', 'shift', 'seasons'].includes(tab) ? tab : 'controls';
const tabs = [
['controls', 'Controls'],
['shift', 'Daily Shift'],
['seasons', 'Seasons & Facts'],
].map(([id, label]) => `<button class="tab ${active === id ? 'on' : ''}" id="htab-${id}" role="tab" aria-selected="${active === id ? 'true' : 'false'}" aria-controls="hpanel-${id}" tabindex="${active === id ? '0' : '-1'}" data-act="htab" data-arg="${id}">${esc(label)}</button>`).join('');
show(`<div class="panel">${head('Help')}
<div class="tabs" role="tablist" aria-label="Help sections">${tabs}</div>
<section id="hpanel-controls" role="tabpanel" aria-labelledby="htab-controls" ${active !== 'controls' ? 'hidden' : ''}>
<h3>Controls</h3>
<table class="keys">
<tr><td>Move</td><td>${kb('up')} ${kb('left')} ${kb('down')} ${kb('right')} · touch pad · tap a tile to walk there</td></tr>
<tr><td>Use tool / item</td><td>${kb('use')} · <b>A</b> button · click or tap a tile next to you</td></tr>
<tr><td>Talk / interact</td><td>${kb('talk')} · <b>B</b> button</td></tr>
<tr><td>Hotbar</td><td><span class="kbd">1</span>–<span class="kbd">8</span>, ${kb('prev')} ${kb('next')}, mouse wheel, tap a slot</td></tr>
<tr><td>Eat selected</td><td>${kb('eat')}</td></tr>
<tr><td>Pack · Journal · Map · Menu</td><td>${kb('inv')} · ${kb('journal')} · ${kb('map')} · ${kb('pause')}</td></tr>
</table>
</section>
<section id="hpanel-shift" role="tabpanel" aria-labelledby="htab-shift" ${active !== 'shift' ? 'hidden' : ''}>
<h3>Your job</h3>
<p>You start each morning at the <b>maintenance barn</b> (southeast of the parking lot). The board there lists the day's <b>work orders</b>. Grab supplies at the <b>greenhouse</b> bench (pine straw, bulbs, annuals, frost cloth, bird seed) and display pieces at <b>Lights Storage</b>. Clock out at the barn to end the day, or use <b>Field Radio</b> in the Menu or Journal after closing time (6:00 PM, or 9:30 PM on Holiday Lights nights).</p>
<p>Visitors judge every area they walk through: litter, leaves on the paths, weeds and stale mulch in the beds, long grass, storm limbs, thirsty or overgrown plants, and dark light pieces all pull the <b>Garden Rating</b> down; flowers in bloom and a good show lift it. The rest of the crew and the volunteers handle part of the mess overnight.</p>
</section>
<section id="hpanel-seasons" role="tabpanel" aria-labelledby="htab-seasons" ${active !== 'seasons' ? 'hidden' : ''}>
<h3>The year</h3>
<p>Spring: Tulip Extravaganza, then azaleas and dogwoods; pull the tulips and plant summer annuals. Summer: water, mow and weed in the heat; weddings. Fall: Fall in the Woodlands mums and pumpkins, then the Holiday Lights install from mid-September for opening night in late November. Winter: Holiday Lights nights, then the January closure, when the lights come down and the tulips go in, planted to this year's design. Check the <b>Calendar</b> in the journal.</p>
<h3>What is real</h3>
<p>The garden's layout, buildings, plants, events and the peacock George come from the research notes (see About); fact cards cite their sources. The staff, the wages, the exact game dates and the work orders are <b>game content</b>.</p>
</section>
</div>`);
}
export function aboutScreen() {
show(`<div class="panel">${head('About')}
<p><b>Woodland Gardens Keeper</b> is an original, open-source (MIT) gardening sim, part of the Hot Springs Games collection. It is set at Garvan Woodland Gardens (University of Arkansas, Hot Springs) but is not affiliated with or endorsed by the garden or the university. No logos are used.</p>
<p>The map follows the real layout as closely as the sources allow: the peninsula points west into Lake Hamilton, the Welcome Center is the gate, Anthony Chapel sits outside it by the parking lot, the Garden of the Pine Wind lies in the ravine to the southwest, the path runs west to Perry Wildflower Overlook and back over the Millsap Canopy Bridge. Distances are compressed, and places whose exact spot was not published (the Great Lawn, the amphitheater, the Pavilion) are placed plausibly. The maintenance yard's location is invented.</p>
<p>Facts come from the garden's own pages, the Encyclopedia of Arkansas, University of Arkansas news, the Sentinel-Record, Arkansas Tourism and others, collected in research/garvan-layout.md and research/garvan-operations.md; each card names its source. George the peacock is real; the two peahens are a game addition (a visitor report mentions a peahen, but no count is published). The 2026 kinetic art installation is not shown.</p>
<p class="muted small">Art is drawn in code, plus painted art generated for the Hot Springs Games collection with OpenAI's Codex image tool from prompts kept in the repository, and Blender character renders. Fonts are open-source (SIL OFL); sounds are synthesized.</p>
</div>`);
}
export function pauseScreen(canSave, saveLocked = false, canRadio = false) {
const note = saveLocked
? '<p class="small muted">A save from a newer version was found; this visit will not overwrite it.</p>'
: canSave ? '' : '<p class="small muted">Saving is unavailable in this browser (storage blocked). Progress lasts until you close the page.</p>';
show(`<div class="panel" style="max-width:24rem">${head('Paused')}
<div style="display:grid;gap:8px">
<button class="btn primary" data-act="close" data-focus>Resume</button>
<button class="btn" data-act="save" ${canSave ? '' : 'disabled'}>Save now</button>
<button class="btn" data-act="open" data-arg="journal">Journal</button>
${canRadio ? '<button class="btn" data-act="open" data-arg="bed">Field radio: clock out…</button>' : ''}
<button class="btn" data-act="open" data-arg="settings">Settings</button>
<button class="btn" data-act="open" data-arg="help">Help</button>
<button class="btn" data-act="title">${canSave ? 'Save and quit to title' : 'Quit to title (unsaved)'}</button>
</div>${note}</div>`);
}
export function confirmQuitScreen(saveLocked = false) {
const detail = saveLocked
? 'A save from a newer version was found; this visit will not overwrite it. Quitting to the title screen will discard this unsaved session.'
: 'Saving is unavailable in this browser. Quitting to the title screen will lose your current session.';
show(`<div class="panel" style="max-width:28rem" role="dialog" aria-label="Quit without saving?"><h2>Quit without saving?</h2>
<p>${esc(detail)}</p>
<div style="display:grid;gap:8px;margin-top:12px">
<button class="btn primary" data-act="open" data-arg="pause" data-focus>Cancel</button>
<button class="btn" data-act="titleConfirm">Quit without saving</button>
</div></div>`);
}
export function inventoryScreen(gm, tab = 'items', pick = null) {
const S = gm.S;
const activeIdx = pick != null ? pick : S.sel;
const slots = S.inv.map((it, i) => `<button class="slot${i === S.sel ? ' sel' : ''}${i === pick ? ' pick' : ''}" data-act="slot" data-arg="${i}" aria-pressed="${i === activeIdx ? 'true' : 'false'}" tabindex="${i === activeIdx ? '0' : '-1'}" aria-label="Slot ${i + 1}: ${it ? esc(nameOf(S, it.id)) + bulbCodeSuffix(it.id) + ' ×' + it.n : 'empty'}">
${i < sim.HOTBAR ? `<span class="k">${i + 1}</span>` : ''}${it ? `${icon(it.id)}${slotTulipBadge(it.id)}${it.n > 1 ? `<span class="n">${it.n}</span>` : ''}` : ''}</button>`).join('');
const it = pick != null ? S.inv[pick] : sim.selected(S);
const det = it ? itemDetail(gm, it, activeIdx) : '<span class="muted">Empty slot. Select another slot to swap an item here.</span>';
const ward = (S.wardrobe || []).length
? `<div class="row" style="margin-top:8px"><span class="small muted">Wardrobe:</span>${S.wardrobe.map((wid) => { const d = D.ITEMS[wid]; const on = d && S.player.hat === d.hat && S.player.hatColor === d.hatColor; return `<button class="btn sm${on ? ' primary' : ''}" data-act="wear" data-arg="${esc(wid)}" ${on ? 'disabled' : ''}>${esc(D.itemName(wid))}${on ? ' ✓' : ''}</button>`; }).join('')}</div>`
: '';
const gearBar = (S.gear || []).length
? `<div class="row" style="margin-top:6px"><span class="small muted">Gear:</span>${S.gear.map((gid) => `<span class="tag">${esc(D.GEAR[gid]?.name || gid)}</span>`).join('')}</div>`
: '';
show(`<div class="panel">${head('Pack', `<span class="muted">${S.inv.filter(Boolean).length}/${S.inv.length} · ${money(S.money)}</span>`)}<div class="grid" role="group" aria-label="Pack slots">${slots}</div><div class="detail">${det}</div>${ward}${gearBar}<p class="pack-hint small muted">Tap two slots to swap · Top row = hotbar</p></div>`);
}
function itemDetail(gm, it, slotIdx = 0) {
const S = gm.S, def = D.ITEMS[it.id];
const kind = { tool: 'Tool', material: 'Supplies', display: 'Display piece', food: 'Food', wear: 'Hat' }[def.kind] || def.kind;
const badge = it.id.startsWith('bulb:') ? tulipBadgeHtml(it.id.slice(5)) : '';
const moveBtn = slotIdx >= sim.HOTBAR ? `<button class="btn sm primary" data-act="tohotbar" data-arg="${slotIdx}">Move to hotbar</button>` : '';
return `<div class="row">${icon(it.id, 'big')}<div class="grow"><b>${esc(nameOf(S, it.id))}</b>${badge} ×${it.n}
<div class="small muted">${esc(kind)}${def.energy ? ` · +${def.energy} energy` : ''}${it.id === 'can' ? ` · ${S.can} water` : ''}${def.desc ? ' · ' + esc(def.desc) : ''}</div></div>
${def.energy ? `<button class="btn sm" data-act="eat" data-arg="${it.id}">Eat</button>` : ''}${moveBtn}</div>`;
}
const forecastLine = (S) => {
if (!S.flags || !S.flags.forecast2) return '';
const fc = sim.forecast(S, 2);
const fmt = (f, lbl) => `${lbl}: ${(WX[f.weather] || WX.clear)[1]}${f.freezeTonight ? ' (freeze)' : ''}`;
return `2-day forecast — ${fmt(fc[0], 'Tomorrow')} · ${fmt(fc[1], 'Next day')}.`;
};
export function boardScreen(gm) {
const S = gm.S;
const li = (o) => `<li class="li ${o.done ? 'done' : ''}"><div class="grow"><b>${o.done ? '✓' : '◇'} ${esc(o.title)}</b><div class="small muted">${esc(D.ORDER_TYPES[o.type].unit)} · +$${o.pay}</div></div><span class="small">${o.done ? 'Done' : esc(sim.progressText(o))}</span></li>`;
const w = S.wedding, nw = sim.tomorrowWedding(S);
const banner = sim.readinessBanner(gm);
const fc = forecastLine(S);
const open = S.orders.filter((o) => !o.done).length;
const primaryLabel = open > 0 && S.time < 900 ? 'Start shift' : 'Close';
show(`<div class="panel">${head('Work-order board')}
<p class="small muted">${esc(sim.dateLabel(S))} (${esc(sim.realDate(sim.doy(S)))}). Visitors today: about ${S.attend}. ${w ? `Wedding today: ${esc(w.name)} at ${sim.clockOf(w.at)}.` : ''} ${nw ? `Tomorrow's wedding: ${esc(nw.name)} at ${sim.clockOf(nw.at)}.` : ''} ${S.freezeTonight ? '<b>Hard freeze forecast tonight.</b>' : ''}</p>
${fc ? `<p class="small muted">${esc(fc)}</p>` : ''}
${banner ? `<div class="readiness-banner">${esc(banner.text)}</div>` : ''}
<ul class="list">${S.orders.map(li).join('') || '<li class="muted">No orders today.</li>'}</ul>
<div class="row" style="justify-content:flex-end;gap:8px;margin-top:10px"><button class="btn" data-act="open" data-arg="bed">Clock out…</button><button class="btn" data-act="open" data-arg="journal">Journal</button><button class="btn primary" data-act="close" data-focus>${primaryLabel}</button></div></div>`);
}
export function suppliesScreen(gm) {
const S = gm.S, used = S.inv.filter(Boolean).length;
show(`<div class="panel">${head('Greenhouse supply bench', `<span class="muted">Pack: ${used}/${S.inv.length}</span>`)}
<p class="small muted">The garden's own stock: take what today's work needs.</p>
<ul class="list">${sim.supplyList(gm).map((e) => `<li class="li">${icon(e.id)}<div class="grow"><b>${esc(D.itemName(e.id))}</b>${e.id.startsWith('bulb:') ? tulipBadgeHtml(e.id.slice(5)) : ''}<div class="small muted">${esc(e.note)} · you have ${sim.count(S, e.id)}</div></div>
<button class="btn sm" data-act="supply" data-arg="${e.id}|1">Take 1</button>${e.max > 1 ? `<button class="btn sm" data-act="supply" data-arg="${e.id}|${Math.min(10, e.max)}">Take ${Math.min(10, e.max)}</button>` : ''}</li>`).join('')}</ul>
<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" data-act="returnSupplies">Return unused supplies</button></div></div>`);
}
export function storageScreen(gm) {
const S = gm.S, d = sim.doy(S), used = S.inv.filter(Boolean).length;
const line = (show) => { const c = sim.counts(gm, show), ph = sim.phase(show, d); return `<li class="li"><div class="grow"><b>${esc(sim.SHOWS[show].name)}</b><div class="small muted">${ph ? { install: 'Install window', live: 'Running', strike: 'Teardown' }[ph] : 'In storage'} · ${c.up}/${c.total} pieces out · ${c.ok} working${c.dark ? ` · ${c.dark} dark` : ''}${c.set ? ` · ${c.set} untested` : ''}</div></div></li>`; };
show(`<div class="panel">${head('Lights Storage', `<span class="muted">Pack: ${used}/${S.inv.length}</span>`)}
<p class="small muted">Holiday Lights and Fall in the Woodlands pieces live here between seasons. The install crew sets the heavy pieces each night; you carry the rest out to their marked stakes and test every one with the light reel.</p>
<ul class="list">${line('fall')}${line('hl')}</ul>
<div class="row" style="gap:8px"><button class="btn primary" data-act="storage" data-arg="take">Load pieces to place</button><button class="btn" data-act="storage" data-arg="return">Put pieces away</button></div></div>`);
}
export function shopScreen(gm, shop) {
const S = gm.S, def = D.SHOPS[shop], ward = S.wardrobe || [], gear = S.gear || [], sponsors = S.sponsors || [];
const tomasComp = shop === 'cafe' && sim.hasTomasComp(S);
const row = (e) => {
const it = D.ITEMS[e.id];
const owned = it && it.kind === 'wear' && ward.includes(e.id);
const wearing = owned && S.player.hat === it.hat && S.player.hatColor === it.hatColor;
const isFree = tomasComp && (e.id === 'sandwich' || e.id === 'cocoa');
const btn = owned
? `<button class="btn sm" data-act="wear" data-arg="${e.id}" ${wearing ? 'disabled' : ''}>${wearing ? 'Wearing' : 'Wear'}</button>`
: `<button class="btn sm" data-act="buy" data-arg="${shop}|${e.id}|1" ${isFree || S.money >= e.price ? '' : 'disabled'}>${isFree ? 'Free' : 'Buy'}</button>`;
return `<li class="li">${icon(e.id)}<div class="grow"><b>${esc(D.itemName(e.id))}</b>${it.energy ? `<div class="small muted">+${it.energy} energy</div>` : it.kind === 'wear' ? '<div class="small muted">Wardrobe (no Pack slot)</div>' : ''}</div>
<span class="price">${owned ? 'Owned' : isFree ? 'Free' : money(e.price)}</span>${btn}</li>`;
};
let extra = '';
if (shop === 'gift') {
extra = `<h3>Personal grounds gear (${gear.length}/3)</h3><ul class="list">${Object.values(D.GEAR).map((g) => {
const own = gear.includes(g.id);
return `<li class="li"><div class="grow"><b>${esc(g.name)}</b><div class="small muted">${esc(g.desc)}</div></div>
<span class="price">${own ? 'Owned' : money(g.price)}</span><button class="btn sm" data-act="buyGear" data-arg="${g.id}" ${own || S.money < g.price ? 'disabled' : ''}>${own ? 'Owned' : 'Buy'}</button></li>`;
}).join('')}</ul>
<h3>Crew commemorative plaques (game fiction)</h3>
<p class="small muted">Fictional in-game grounds-crew milestones only — not affiliated with Garvan's real donor program.</p>
<ul class="list">${Object.values(D.SPONSORSHIPS).map((sp) => {
const own = sponsors.includes(sp.id);
return `<li class="li"><div class="grow"><b>${esc(sp.name)}</b><div class="small muted">${esc(sp.desc)}</div></div>
<span class="price">${own ? 'Dedicated' : money(sp.price)}</span><button class="btn sm" data-act="buySponsor" data-arg="${sp.id}" ${own || S.money < sp.price ? 'disabled' : ''}>${own ? 'Dedicated ✓' : 'Dedicate'}</button></li>`;
}).join('')}</ul>`;
}
const compNote = tomasComp ? '<p class="small muted">Tomás waves from the grill: today\'s first sandwich or hot chocolate is on the house.</p>' : '';
const rushNote = shop === 'cafe'
? (D.inEvent('celebrateFall', sim.doy(S))
? '<p class="small"><b>Celebrate Fall rush:</b> 60-visitor peak on the paths — sandwiches, soup, and lemonade moving fast!</p>'
: sim.doy(S) === D.yd('fa', 26) && S.time >= 1000
? '<p class="small"><b>Opening Night cocoa rush:</b> hot chocolate pouring all evening for the Great Lawn crowd!</p>'
: '')
: '';
show(`<div class="panel">${head(def.name, `<span class="muted">${money(S.money)}</span>`)}${rushNote}${compNote}
<ul class="list">${sim.shopList(S, shop).map(row).join('')}</ul>${extra}
<p class="small muted">Game prices.</p></div>`);
}
const MAP_ZONES={
yard:[109,68,'Yard'],parking:[106,50,'Parking'],chapel:[105,31,'Chapel'],welcome:[88,50,'Welcome'],
cafe:[84,36,'Café & Train'],pavilion:[73,42,'Pavilion'],lawn:[59,43,'Great Lawn'],pinewind:[69,64,'Pine Wind'],
southern:[49,60,'Southern'],children:[63,24,'Children\'s'],canopy:[45,27,'Canopy'],perry:[13,44,'Perry Point'],
hixson:[68,12,'Hixson'],woods:[30,44,'Woodland'],
};
function orderPinCoord(gm,o){
if(o.type==='wedding'||o.type==='unwed'){const v=gm.world.fixed.find((f)=>f.t==='venue'&&f.k===(o.venue||gm.S.wedding?.venue));if(v)return [v.x+0.5,v.y+0.5];}
if(o.type==='bonsai')return [81.5,54];
if(o.type==='koi')return [67,64.5];
if(o.type==='track')return [80.5,34.5];
if(o.type==='feeders')return [68,15];
if(o.type==='fairy')return [67,21];
if(o.zone&&MAP_ZONES[o.zone])return [MAP_ZONES[o.zone][0],MAP_ZONES[o.zone][1]];
return null;
}
function drawBrochureMap(cv,gm,selZone){
const ctx=cv.getContext('2d'),S=gm.S,w=gm.world,CW=cv.width,CH=cv.height,sx=CW/W,sy=CH/H;
ctx.fillStyle='#245570';ctx.fillRect(0,0,CW,CH);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
const gv=w.g[y*W+x];
if(gv===G.DEEP)continue;
const col=gv===G.WATER?'#2f6a8a':gv===G.POND||gv===G.STREAM?'#4f8da8':gv===G.FOREST?'#d5ddc4':gv===G.LAWN?'#dfe6c9':gv===G.BED?'#dfc7a8':gv===G.PARKING||gv===G.ROAD?'#c8c0aa':gv===G.GORGE?'#948e80':gv===G.SAND||gv===G.ROCK?'#dfd4b8':gv===G.STONE||gv===G.PATH||gv===G.BRIDGE||gv===G.BOARDWALK?'#1f3326':gv===G.GRAVEL?'#7a7562':gv===G.RAIL?'#6c4b2e':'#efe8d6';
ctx.fillStyle=col;ctx.fillRect(Math.floor(x*sx),Math.floor(y*sy),Math.ceil(sx)+0.5,Math.ceil(sy)+0.5);
}
ctx.strokeStyle='rgba(242,239,228,0.16)';ctx.lineWidth=1;
for(let i=0;i<6;i++){const wy=(14+i*14)*sy;ctx.beginPath();ctx.moveTo(6,wy);ctx.lineTo(28,wy);ctx.stroke();}
for(const b of w.buildings){
ctx.fillStyle='#6c4b2e';ctx.fillRect(b.x*sx,b.y*sy,b.w*sx,b.h*sy);
ctx.strokeStyle='#1f3326';ctx.lineWidth=1;ctx.strokeRect(b.x*sx,b.y*sy,b.w*sx,b.h*sy);
}
if(selZone&&MAP_ZONES[selZone]){
const zDef=ZONES.find((z)=>z.id===selZone);
if(zDef&&selZone!=='woods'){const[x0,y0,x1,y1]=zDef.r;ctx.strokeStyle='#e0b048';ctx.lineWidth=2;ctx.setLineDash([4,3]);ctx.strokeRect(x0*sx,y0*sy,(x1-x0+1)*sx,(y1-y0+1)*sy);ctx.setLineDash([]);}
}
ctx.font='700 10px "Nunito Sans",system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
for(const z of ZONES){
const pt=MAP_ZONES[z.id];if(!pt)continue;
const lx=pt[0]*sx,ly=pt[1]*sy,txt=pt[2];
ctx.lineWidth=3;ctx.strokeStyle='rgba(239,232,214,0.92)';ctx.strokeText(txt,lx,ly);
ctx.fillStyle=selZone===z.id?'#7a3410':'#1f3326';ctx.fillText(txt,lx,ly);
}
const hs=sim.ruthHotspot(gm);
if(hs&&MAP_ZONES[hs.id]){
const[hx,hy]=MAP_ZONES[hs.id],px=hx*sx+16,py=hy*sy-10;
ctx.fillStyle='#ff5a4a';ctx.strokeStyle='#1f3326';ctx.lineWidth=1.5;ctx.beginPath();
for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?4:9;i?ctx.lineTo(px+Math.cos(a)*r,py+Math.sin(a)*r):ctx.moveTo(px+Math.cos(a)*r,py+Math.sin(a)*r);}
ctx.closePath();ctx.fill();ctx.stroke();
}
for(const o of S.orders){
if(o.done)continue;
const pt=orderPinCoord(gm,o);if(!pt)continue;
const px=pt[0]*sx-12,py=pt[1]*sy-10,r=6.5;
ctx.fillStyle='#f4c542';ctx.strokeStyle='#1f3326';ctx.lineWidth=1.5;
ctx.beginPath();ctx.moveTo(px,py-r);ctx.lineTo(px+r,py);ctx.lineTo(px,py+r);ctx.lineTo(px-r,py);ctx.closePath();ctx.fill();ctx.stroke();
}
if(S.wedding&&!S.wedding.struck){
const vf=w.fixed.find((f)=>f.t==='venue'&&f.k===S.wedding.venue);
if(vf){
const px=(vf.x+0.5)*sx,py=(vf.y+0.5)*sy-8,r=6;
ctx.fillStyle='#f288a4';ctx.strokeStyle='#1f3326';ctx.lineWidth=1.5;
ctx.beginPath();ctx.moveTo(px,py+r*0.7);ctx.bezierCurveTo(px-r*1.2,py-r*0.2,px-r*0.7,py-r*1.1,px,py-r*0.3);ctx.bezierCurveTo(px+r*0.7,py-r*1.1,px+r*1.2,py-r*0.2,px,py+r*0.7);ctx.closePath();ctx.fill();ctx.stroke();
}
}
for(const m of w.markers){
if(m.show==='hl'&&S.disp[m.id]?.st==='dark'){
const px=(m.x+0.5)*sx,py=(m.y+0.5)*sy,r=7;
ctx.fillStyle='#ff5a4a';ctx.strokeStyle='#1f3326';ctx.lineWidth=1.5;
ctx.beginPath();ctx.moveTo(px,py-r);ctx.lineTo(px+r,py);ctx.lineTo(px,py+r);ctx.lineTo(px-r,py);ctx.closePath();ctx.fill();ctx.stroke();
ctx.fillStyle='#ffffff';ctx.font='800 9px system-ui,sans-serif';ctx.fillText('!',px,py+0.5);
}
}
ctx.font='700 9px system-ui,sans-serif';
for(const[id,n]of Object.entries(S.npcs)){
if(n.hidden)continue;
const px=n.x*sx,py=n.y*sy;
ctx.fillStyle='#1f3326';ctx.strokeStyle='#f2efe4';ctx.lineWidth=1.5;
ctx.beginPath();ctx.arc(px,py,7,0,7);ctx.fill();ctx.stroke();
ctx.fillStyle='#f2efe4';ctx.fillText(D.PEOPLE[id].name[0],px,py+0.5);
}
const pl=S.player,px=pl.x*sx,py=pl.y*sy,ang={right:0,down:Math.PI/2,left:Math.PI,up:-Math.PI/2}[pl.face||'down']||0;
ctx.save();ctx.translate(px,py);ctx.rotate(ang);
ctx.fillStyle='#e0b048';ctx.strokeStyle='#1f3326';ctx.lineWidth=2;
ctx.beginPath();ctx.moveTo(9,0);ctx.lineTo(-6,-6.5);ctx.lineTo(-3,0);ctx.lineTo(-6,6.5);ctx.closePath();ctx.fill();ctx.stroke();
ctx.restore();
ctx.fillStyle='rgba(31,51,38,0.88)';ctx.fillRect(CW-52,8,44,24);ctx.strokeStyle='#e0b048';ctx.lineWidth=1;ctx.strokeRect(CW-52,8,44,24);
ctx.fillStyle='#f2efe4';ctx.font='700 11px "Nunito Sans",system-ui,sans-serif';ctx.fillText('N ↑',CW-30,20);
}
export function fingerpostScreen(gm,f){
const S=gm.S,oz=new Set(S.orders.filter((o)=>!o.done&&o.zone).map((o)=>o.zone));
if(S.wedding&&!S.wedding.setup)oz.add(S.wedding.venue==='chapel'?'chapel':S.wedding.venue==='koi'?'pinewind':'welcome');
const rows=(f.blades||[]).map((b)=>{
const hasOrder=b.z&&b.z.some((z)=>oz.has(z));
return `<li class="li"><span class="kbd" aria-hidden="true">${esc(b.a)}</span><div class="grow"><b>${esc(b.text)}</b></div>${hasOrder?'<span class="tag">◆ Order</span>':''}</li>`;
}).join('');
show(`<div class="panel" style="max-width:32rem">${head(f.title||'Trail fingerpost')}
<p class="small muted">Cedar trail-junction signpost. Open the Brochure Map any time with <span class="kbd">${esc(keyName((app.settings.keys.map||['KeyM'])[0]))}</span>.</p>
<ul class="list">${rows}</ul>
<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn primary" data-act="openMap" data-focus>Open Brochure Map</button></div></div>`);
}
export function journalScreen(gm, tab = 'orders', mapZone = null) {
const S = gm.S;
const tabs = ['orders', 'year', 'calendar', 'garden', 'map', 'staff', 'notes'].map((t) => `<button class="tab ${tab === t ? 'on' : ''}" id="jtab-${t}" role="tab" aria-selected="${tab === t ? 'true' : 'false'}" aria-controls="jpanel-${t}" tabindex="${tab === t ? '0' : '-1'}" data-act="jtab" data-arg="${t}">${{ orders: 'Orders', year: 'Year', calendar: 'Calendar', garden: 'Garden', map: 'Map', staff: 'Staff', notes: 'Notes' }[t]}</button>`).join('');
let body = '';
const pZone = sim.zoneAt(gm, Math.floor(S.player.x), Math.floor(S.player.y - 0.1));
const activeMapZone = (mapZone && ZONES.some((z) => z.id === mapZone)) ? mapZone : pZone.id;
if (tab === 'orders') {
body = `<ul class="list">${S.orders.map((o) => `<li class="li ${o.done ? 'done' : ''}"><div class="grow"><b>${o.done ? '✓' : '◇'} ${esc(o.title)}</b></div><span class="small">${o.done ? 'Done' : esc(sim.progressText(o))}</span></li>`).join('')}</ul>
<p class="small muted">New orders go up on the board in the maintenance barn every morning.</p>
${sim.canRadioClockOut(S) ? '<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-act="open" data-arg="bed">Field radio: clock out…</button></div>' : ''}`;
} else if (tab === 'year') {
const yr = sim.yearNo(S), rank = D.yearDef(S.tier || 1);
body = `<p><b>Year ${yr} · ${esc(rank.title)} (Tier ${S.tier || 1})</b> · Garden Rating ${S.rating.toFixed(1)} (last two weeks)</p>
<ul class="list">${sim.goals(gm, yr).map((g) => `<li class="li ${g.done ? 'done' : ''}"><div class="grow"><b>${g.done ? '✓' : '◇'} ${esc(g.title)}</b><div class="small muted">${esc(g.text)}</div></div></li>`).join('')}</ul>
<p class="small muted">Year-end review runs after Winter 28: meet 2/4 goals for Tier 2 Groundskeeper and 3/4 for Tier 3 Senior gardener.</p>
${(S.sponsors || []).length ? `<p class="small"><b>Crew plaques (game fiction):</b> ${S.sponsors.map((id) => esc(D.SPONSORSHIPS[id]?.name || id)).join(' · ')}</p>` : ''}
${S.yearsDone.map((r) => `<p class="small">Year ${r.year}: ${r.passed}/4 goals, rating ${r.rating}, orders ${r.orders}${r.probation ? ' (Probationary renewal)' : r.promoted ? ` (Promoted to ${esc(r.title)})` : ''}.</p>`).join('')}`;
} else if (tab === 'calendar') {
const nw = sim.tomorrowWedding(S);
const wedRow = nw ? `<li class="li"><div class="grow"><b>Wedding: ${esc(nw.name)}</b><div class="small muted">${esc(sim.clockOf(nw.at))} · grab the kit at the greenhouse</div></div><span class="small">Tomorrow</span></li>` : '';
body = `<ul class="list">${wedRow}${sim.eventsAround(S, 40).map((e) => `<li class="li"><div class="grow"><b>${esc(e.name)}</b><div class="small muted">${esc(e.from)}${e.from !== e.to ? ' – ' + esc(e.to) : ''} (real dates)</div></div><span class="small">${e.now ? 'Now' : `in ${e.in} day${e.in > 1 ? 's' : ''}`}</span></li>`).join('')}</ul>
<p class="small muted">Each game season is three real months; one game day stands for about three real days.</p>`;
} else if (tab === 'garden') {
const z = sim.zoneStats(gm);
const t = sim.tulipProgress(gm);
const hs = sim.ruthHotspot(gm);
const pinHtml = hs ? `<p class="small"><b>★ Ruth's hotspot pin:</b> ${esc(hs.name)} (${hs.score}/100${hs.issues.length ? ' — ' + esc(hs.issues.join(', ')) : ''})</p>` : '';
body = `${pinHtml}<table class="keys"><tr><th>Area</th><th>Tidy</th><th>Bloom</th><th>To do</th></tr>${ZONES.map((Z, i) => ({ Z, s: z[i] })).filter(({ Z }) => Z.visitor && Z.id !== 'parking').map(({ Z, s }) => `<tr><td>${hs && hs.id === Z.id ? '★ ' : ''}${esc(Z.name)}</td><td>${s.tidy}</td><td>${s.bloomScore}</td><td class="small">${[s.litter && `${s.litter} litter`, s.leaves >= 1 && `leaves`, s.weeds && `weeds`, s.grass && `mowing`, s.limbs && `${s.limbs} limbs`, s.staleMulch && `mulch`, s.bedDecay && `beds`, s.dry && `${s.dry} thirsty`, s.shaggy && `${s.shaggy} to prune`, s.dark && `${s.dark} dark lights`].filter(Boolean).join(', ') || '—'}</td></tr>`).join('')}</table>
<p class="small">Tulip beds: ${t.planted}/${t.total} tiles planted (${t.right} to the design).</p>`;
} else if (tab === 'map') {
const zStats = sim.zoneStats(gm), hs = sim.ruthHotspot(gm);
const zi = ZONES.findIndex((z) => z.id === activeMapZone);
const zDef = ZONES[zi >= 0 ? zi : 0], zs = zStats[zi >= 0 ? zi : 0];
const zOrders = S.orders.filter((o) => !o.done && (o.zone === zDef.id || (o.type === 'wedding' && ((o.venue === 'chapel' && zDef.id === 'chapel') || (o.venue === 'koi' && zDef.id === 'pinewind') || (o.venue === 'pergola' && zDef.id === 'welcome')))));
const zStaff = Object.entries(S.npcs).filter(([, n]) => !n.hidden && sim.zoneAt(gm, Math.floor(n.x), Math.floor(n.y - 0.1)).id === zDef.id).map(([id]) => D.PEOPLE[id].name.split(' ')[0]);
const zDark = gm.world.markers.filter((m) => m.show === 'hl' && S.disp[m.id]?.st === 'dark' && gm.world.zoneId(m.x, m.y) === zDef.id).length;
const chips = ZONES.map((z) => `<button class="btn sm map-zbtn${z.id === zDef.id ? ' primary' : ''}" data-act="mapZone" data-arg="${esc(z.id)}" aria-pressed="${z.id === zDef.id ? 'true' : 'false'}">${esc(MAP_ZONES[z.id]?.[2] || z.name)}</button>`).join('');
body = `<div class="map-wrap"><canvas id="brochure-map" class="map-cv" width="600" height="420" role="img" aria-label="Illustrated brochure map of Garvan Woodland Gardens showing 14 peninsula zones, trails, player location, staff and active order pins"></canvas>
<div class="map-leg small"><span>▲ You</span><span>● Staff</span><span>◆ Order</span><span>♥ Wedding</span><span>! Dark light</span><span>★ Ruth hotspot</span></div>
<div class="map-info"><b>${esc(zDef.name)}</b>${pZone.id === zDef.id ? ' <span class="tag">You are here</span>' : ''}${hs && hs.id === zDef.id ? ' <span class="tag">★ Hotspot</span>' : ''}
<div class="small muted">${zDef.visitor ? `Tidy ${zs.tidy}/100 · Bloom ${zs.bloomScore}/100` : 'Grounds operations hub'}${zStaff.length ? ` · Staff: ${esc(zStaff.join(', '))}` : ''}${zDark ? ` · ${zDark} dark light${zDark > 1 ? 's' : ''}` : ''}</div>
<div class="small">${zOrders.length ? 'Open orders: ' + zOrders.map((o) => esc(o.title)).join(' · ') : 'No open orders pinned here. Select any zone to inspect.'}</div></div>
<div class="map-zones" role="group" aria-label="Peninsula zones">${chips}</div></div>`;
} else if (tab === 'staff') {
body = `<ul class="list">${Object.entries(S.npcs).map(([id, n]) => { const p = D.PEOPLE[id], h = sim.hearts(n.pts); return `<li class="li"><canvas class="pp" data-pid="${id}" width="36" height="48" aria-hidden="true"></canvas><div class="grow"><b>${esc(p.name)}</b><div class="small muted">${esc(p.role)}</div></div><span class="hearts" aria-label="${h} of 5 hearts">${'♥'.repeat(h)}${'♡'.repeat(5 - h)}</span></li>`; }).join('')}</ul><p class="small muted">The staff are fictional. Talk to them daily; small gifts from the café go a long way.</p>`;
} else {
const ids = S.almanac;
const bonus = sim.almanacBonus(S);
body = `<p class="small muted">${ids.length} of ${FACT.size} garden notes collected (read plaques, talk to staff). Tour insight bonus: <b>+${bonus}</b> visitor satisfaction (15→+2, 30→+4, 42→+6).</p>` + (ids.length ? ids.map((id) => factHtml(id)).join('') : '');
}
show(`<div class="panel">${head('Journal')}<div class="tabs" role="tablist" aria-label="Journal sections">${tabs}</div><div id="jpanel-${esc(tab)}" role="tabpanel" aria-labelledby="jtab-${esc(tab)}">${body}</div></div>`);
document.querySelectorAll('canvas.pp').forEach((c) => { const id = c.dataset.pid; drawPortrait(c.getContext('2d'), id, 36, 48, 64, (ctx) => ctx.drawImage(personSprite(id, D.PEOPLE[id].look, 'down', 0, 64), 0, 0, 36, 48)); });
const mapCv = document.getElementById('brochure-map');
if (mapCv) {
drawBrochureMap(mapCv, gm, activeMapZone);
mapCv.addEventListener('click', (ev) => {
const r = mapCv.getBoundingClientRect();
const tx = Math.max(0, Math.min(W - 1, Math.floor((ev.clientX - r.left) / r.width * W)));
const ty = Math.max(0, Math.min(H - 1, Math.floor((ev.clientY - r.top) / r.height * H)));
let best = sim.zoneAt(gm, tx, ty).id, bd = 1e9;
for (const [zid, pt] of Object.entries(MAP_ZONES)) { const dd = Math.hypot(pt[0] - tx, pt[1] - ty); if (dd < bd && dd < 12) { bd = dd; best = zid; } }
app.ui.mapZone = best;
setPatchMode(true); try { journalScreen(gm, 'map', best); } finally { setPatchMode(false); }
});
}
}
export function repaintPortraits() {
document.querySelectorAll('canvas.pp').forEach((c) => drawPortrait(c.getContext('2d'), c.dataset.pid, 36, 48, 64));
const c = document.querySelector('.dialog .portrait'), id = c && c.dataset.pid;
if (c && id) drawPortrait(c.getContext('2d'), id, 84, 112, 96);
}
function drawPortraitMat(ctx, w, h) {
const g = ctx.createRadialGradient(w * 0.5, h * 0.36, w * 0.1, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.58);
g.addColorStop(0, '#d8d2be'); g.addColorStop(1, '#9aa88c');
ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
function drawPortrait(ctx, id, w, h, u, fallback) {
ctx.clearRect(0, 0, w, h);
drawPortraitMat(ctx, w, h);
const ok = portrait(ctx, id, w, h, u);
if (!ok && fallback) fallback(ctx);
ctx.strokeStyle = '#1f3326'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
return ok;
}
function portrait(ctx, id, w, h, u) {
const sp = PA.personSprite(id, D.PEOPLE[id].look, 'down', 'idle', u);
if (!sp) return false;
const cw = sp.c.width * 0.78, ch = cw * h / w;
ctx.imageSmoothingQuality = 'high';
ctx.drawImage(sp.c, (sp.c.width - cw) / 2, sp.c.height * 0.03, cw, ch, 0, 0, w, h);
return true;
}
function icon(id, cls = '') { return `<img alt="" class="${cls}" src="${iconURL(id)}"${cls === 'big' ? ' width="40" height="40"' : ''}>`; }
export function factHtml(id) {
const f = FACT.get(id);
if (!f) return '';
const site = String(f.sourceUrl || '').replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
return `<div class="fact">${esc(f.text)}<span class="src" title="${esc(f.sourceUrl)}">Source: ${esc(f.source)} · <span class="site">${esc(site)}</span></span></div>`;
}
export const ACTIONS = { up: 'Move up', down: 'Move down', left: 'Move left', right: 'Move right', use: 'Use tool / item', talk: 'Talk / interact', eat: 'Eat selected', prev: 'Previous hotbar slot', next: 'Next hotbar slot', inv: 'Pack', journal: 'Journal', map: 'Brochure map', pause: 'Menu / close' };
export function keyName(code) { return code.replace(/^Key/, '').replace(/^Digit/, '').replace('Arrow', '').replace('Escape', 'Esc'); }
export function settingsScreen(waiting) {
const s = app.settings;
const radioGroup = (id, label, items) => {
const hasOn = items.some((x) => x.on);
return `<h3 id="${id}">${esc(label)}</h3><div class="tabs" role="radiogroup" aria-labelledby="${id}">${items.map((x, idx) => `<button class="tab ${x.on ? 'on' : ''}" role="radio" aria-checked="${x.on ? 'true' : 'false'}" tabindex="${x.on || (!hasOn && idx === 0) ? '0' : '-1'}" data-act="${x.act}" data-arg="${x.val}">${esc(x.label)}</button>`).join('')}</div>`;
};
show(`<div class="panel">${head('Settings')}
${radioGroup('set-text', 'Text size', [
{ act: 'text', val: '1', on: String(s.text) === '1', label: '100%' },
{ act: 'text', val: '1.25', on: String(s.text) === '1.25', label: '125%' },
{ act: 'text', val: '1.5', on: String(s.text) === '1.5', label: '150%' },
])}
${radioGroup('set-motion', 'Motion', [
{ act: 'motion', val: 'auto', on: s.motion === 'auto', label: 'Follow system' },
{ act: 'motion', val: 'reduced', on: s.motion === 'reduced', label: 'Reduced' },
{ act: 'motion', val: 'full', on: s.motion === 'full', label: 'Full' },
])}
${radioGroup('set-touch', 'Touch controls', [
{ act: 'touch', val: 'auto', on: s.touch === 'auto', label: 'Auto' },
{ act: 'touch', val: 'on', on: s.touch === 'on', label: 'Always show' },
{ act: 'touch', val: 'off', on: s.touch === 'off', label: 'Hide' },
])}
${radioGroup('set-sound', 'Sound', [
{ act: 'mute', val: 'off', on: !s.mute, label: 'Sound on' },
{ act: 'mute', val: 'on', on: !!s.mute, label: 'Muted' },
])}
${radioGroup('set-volume', 'Volume', [
{ act: 'vol', val: '0.25', on: String(s.volume) === '0.25', label: 'Quiet' },
{ act: 'vol', val: '0.5', on: String(s.volume) === '0.5', label: 'Normal' },
{ act: 'vol', val: '1', on: String(s.volume) === '1', label: 'Loud' },
])}
${radioGroup('set-gfx', 'Graphics', [
{ act: 'gfx', val: 'painted', on: (s.gfx || 'painted') === 'painted', label: 'Painted' },
{ act: 'gfx', val: 'simple', on: (s.gfx || 'painted') === 'simple', label: 'Simple (faster)' },
])}
${radioGroup('set-hud', 'HUD', [
{ act: 'contrast', val: 'on', on: !!s.contrast, label: 'High contrast' },
{ act: 'contrast', val: 'off', on: !s.contrast, label: 'Standard' },
])}
${radioGroup('set-smart', 'Smart tool auto-use', [
{ act: 'smartAuto', val: 'on', on: s.smartAuto !== false, label: 'On' },
{ act: 'smartAuto', val: 'off', on: s.smartAuto === false, label: 'Off' },
])}
<h3>Keys</h3>
<table class="keys">${Object.entries(ACTIONS).map(([a, label]) => `<tr><td>${label}</td><td>${s.keys[a].map((k) => `<span class="kbd">${esc(keyName(k))}</span>`).join(' ')}</td><td><button class="btn sm" data-act="rebind" data-arg="${a}">${waiting === a ? 'Press a key…' : 'Change'}</button></td></tr>`).join('')}</table>
<div class="row" style="margin-top:8px"><button class="btn sm" data-act="resetkeys">Reset keys</button></div>
</div>`);
}
export function dialogScreen(d, gm) {
const S = gm.S;
const sel = sim.selected(S);
const canGive = sel && !['tool', 'display'].includes(D.ITEMS[sel.id].kind);
const facts = (d.facts || []).map(factHtml).join('');
show(`<div class="dialog" role="dialog" aria-label="${esc(d.name)}"><canvas class="portrait" data-pid="${d.npc}" width="84" height="112" aria-hidden="true"></canvas>
<div class="panel"><div class="row spread"><div><div class="who">${esc(d.name)} <span class="hearts small" aria-label="${d.hearts} hearts">${'♥'.repeat(d.hearts)}${'♡'.repeat(5 - d.hearts)}</span></div><div class="role">${esc(d.role)}</div></div></div>
${d.lines.map((l) => `<p class="text">${esc(l)}</p>`).join('')}
${d.giftText ? `<p class="text"><i>${esc(d.giftText)}</i></p>` : ''}
${facts ? `<details><summary class="small">Source</summary>${facts}</details>` : ''}
<div class="row">${canGive && !d.giftText ? `<button class="btn" data-act="give" data-arg="${d.npc}">Give ${esc(D.itemName(sel.id).toLowerCase())}</button>` : ''}<button class="btn primary" data-act="close" data-focus>Bye</button></div></div></div>`, 'dlg');
const c = document.querySelector('.dialog .portrait');
if (c) drawPortrait(c.getContext('2d'), d.npc, 84, 112, 96, (ctx) => ctx.drawImage(personSprite(d.npc, D.PEOPLE[d.npc].look, 'down', 0, 80), 2, -6, 80, 120));
}
export function bedScreen(gm) {
const S = gm.S, open = S.orders.filter((o) => !o.done).length;
const early = S.time < 900 && open > 0;
const zone = sim.zoneAt(gm, Math.floor(S.player.x), Math.floor(S.player.y - 0.1));
const viaRadio = sim.canRadioClockOut(S) && zone.id !== 'yard';
const title = viaRadio ? 'Clock out by radio?' : 'Clock out?';
const saveClause = !app.storageOK || app.saveLocked ? 'this visit is not saved' : 'the game saves';
const sleepBtn = viaRadio
? '<button class="btn primary" data-act="sleep" data-arg="radio" data-focus>Clock out</button>'
: '<button class="btn primary" data-act="sleep" data-focus>Clock out</button>';
const btns = early
? '<button class="btn primary" data-act="close" data-focus>Not yet</button><button class="btn" data-act="sleep">Clock out</button>'
: `${sleepBtn}<button class="btn" data-act="close">Not yet</button>`;
const lead = viaRadio
? `It is ${sim.clock(S)}. Radioing in from ${esc(zone.name)} ends the day: you are paid, the Garden Rating is tallied, the night crew does its rounds, and ${saveClause}.`
: `It is ${sim.clock(S)}. Clocking out ends the day: you are paid, the Garden Rating is tallied, the night crew does its rounds, and ${saveClause}.`;
show(`<div class="panel" style="max-width:28rem" role="dialog" aria-label="${esc(title)}"><h2>${esc(title)}</h2>
<p>${lead}</p>
${open ? `<p class="small">${open} order${open > 1 ? 's are' : ' is'} still open.</p>` : ''}
${sim.hours(S).mode === 'lights' && S.time < 1290 ? '<p class="small">Holiday Lights is still running tonight. Dark pieces left unfixed cost the rating.</p>' : ''}
<div style="display:grid;gap:8px">${btns}</div></div>`);
}
export function signScreen(kind) {
const s = D.SIGNS[kind];
if (!s) return;
show(`<div class="panel" style="max-width:34rem">${head(s.title)}${s.facts.map(factHtml).join('')}</div>`);
}
export function cardScreen(card) {
const factsHtml = (card.facts || []).map(factHtml).join('');
const factsBlock = factsHtml
? (card.collapseFacts ? `<details class="card-src"><summary class="small">Source</summary>${factsHtml}</details>` : factsHtml)
: '';
show(`<div class="panel" style="max-width:38rem" role="dialog" aria-label="${esc(card.title)}">
${card.kicker ? `<div class="card-era">${esc(card.kicker)}</div>` : ''}<h2>${esc(card.title)}</h2>
${(card.paras || []).map((p) => `<p>${esc(p)}</p>`).join('')}
${card.list ? `<ul class="list">${card.list.map((x) => `<li class="li ${x.done ? 'done' : ''}"><div class="grow">${x.done ? '✓' : '◇'} ${esc(x.title)}<div class="small muted">${esc(x.text || '')}</div></div></li>`).join('')}</ul>` : ''}
${factsBlock}
${card.note ? `<p class="small muted">${esc(card.note)}</p>` : ''}
<div class="row" style="justify-content:flex-end"><button class="btn primary" data-act="cardnext" data-focus>${esc(card.button || 'Continue')}</button></div></div>`);
}
export function summaryScreen(gm, sum) {
const S = gm.S;
const notes = [];
if (sum.storm) notes.push(`The storm brought down ${sum.storm} limbs.`);
if (sum.freeze) notes.push(sum.freeze.burnt ? `The hard freeze burned ${sum.freeze.burnt} uncovered tulip bed tiles.` : 'The tulips came through the freeze under their frost cloth.');
if (sum.wilting) notes.push(`${sum.wilting} plants are wilting in the heat. Water them.`);
if (sum.dark) notes.push(`${sum.dark} light pieces went dark overnight.`);
if (sum.crew) notes.push(`The install crew set ${sum.crew} piece${sum.crew > 1 ? 's' : ''} overnight.`);
if (sum.crewOut) notes.push(`The crew took down ${sum.crewOut} piece${sum.crewOut > 1 ? 's' : ''}.`);
if (sum.crewBeds) notes.push(`The crew cleared ${sum.crewBeds} bed tiles you didn't get to.`);
if (sum.bevVol) notes.push(`Bev's volunteers tidied ${sum.bevVol} extra spot${sum.bevVol === 1 ? '' : 's'} overnight.`);
if (sum.trashBash) { const tb = sum.trashBash; notes.push(`Trash Bash tally: you cleared ${tb.playerLitter} litter bag${tb.playerLitter === 1 ? '' : 's'} & ${tb.playerPrivet} privet; Bev's volunteers hauled ${tb.volunteers} more${tb.bevBoosted ? ' (3-heart volunteer surge!)' : ''}.`); }
if (sum.celebrateFall) { const cf = sum.celebrateFall; notes.push(`Celebrate Fall festival: ${cf.visitors} visitors surveyed · ${cf.fallDisplays} Fall displays up${cf.photoOps ? ` · ${cf.photoOps} George photo-op${cf.photoOps === 1 ? '' : 's'}` : ''}.`); }
if (sum.openingNight) { const on = sum.openingNight; notes.push(`Holiday Lights Opening Night: ${on.lightsPct}% lit at switch-on${on.fuseRescues ? ` · ${on.fuseRescues} Fuse-Box Rescue${on.fuseRescues === 1 ? '' : 's'}!` : ''}.`); }
const b = sum.breakdown;
const breakdownHtml = b && sum.rating != null ? `<div class="report-breakdown small">
<div>Grounds score: <b>${b.baseStars.toFixed(1)}★</b> (${b.visitorAvg}/100${b.lightsPct != null ? ` · Holiday Lights ${b.lightsPct}%` : ''}${b.almanacBonus ? ` · Almanac +${b.almanacBonus}` : ''}${b.sweepUsed ? ' · closing check' : ''}) · Orders: <b>${b.bonusStars >= 0 ? '+' : ''}${b.bonusStars.toFixed(2)}★</b> (+${b.earnedBonus} done / ${b.openPenalty} open)</div>
${b.lowestZone ? `<div class="muted">Lowest-scoring area: <b>${esc(b.lowestZone.name)}</b> (${b.lowestZone.score}/100${b.lowestZone.issues.length ? ' — ' + esc(b.lowestZone.issues.join(', ')) : ''})</div>` : ''}
</div>` : '';
const fc = forecastLine(S);
show(`<div class="panel" style="max-width:32rem" role="dialog" aria-label="Day report">
<div class="card-era">Day report · ${esc(sum.date)} (${esc(sum.real)})</div><h2>${esc(sim.dateLabel(S))}</h2>
${sum.passOut ? `<p><b>You worked past 2:00 AM.</b> A security guard drove you home. You woke tired.</p>` : ''}
<p>Garden Rating yesterday: <b>${sum.rating != null ? sum.rating.toFixed(1) + ' ★' : 'no visitors'}</b> (${sum.visitors} visitor${sum.visitors === 1 ? '' : 's'} surveyed) · Pay: <b>${money(sum.wage + (sum.excellence || 0) + sum.orders.reduce((a, o) => a + o.pay, 0))}</b>${sum.excellence ? ` <span class="small muted">(incl. +$${sum.excellence} 4★+ bonus)</span>` : ''}</p>
${breakdownHtml}
<ul class="list">${sum.orders.map((o) => `<li class="li ${o.done ? 'done' : ''}"><div class="grow">${o.done ? '✓' : '✗'} ${esc(o.title)}</div>${o.pay ? `<span class="price">+$${o.pay}</span>` : ''}</li>`).join('') || '<li class="muted">No orders.</li>'}</ul>
${notes.map((n) => `<p class="small">${esc(n)}</p>`).join('')}
<p>Weather today: ${esc((WX[S.weather] || WX.clear)[1])}${S.freezeTonight ? ' · <b>hard freeze forecast tonight</b>' : ''}.${S.wedding ? ` Wedding today: <b>${esc(S.wedding.name)}</b> at ${sim.clockOf(S.wedding.at)}.` : ''}${(() => { const nw = sim.tomorrowWedding(S); return nw ? ` Heads up for tomorrow: wedding at <b>${esc(nw.name)}</b> (${sim.clockOf(nw.at)}).` : ''; })()}</p>
${fc ? `<p class="small muted">${esc(fc)}</p>` : ''}
<div class="row" style="justify-content:flex-end"><button class="btn primary" data-act="cardnext" data-focus>Start the day</button></div></div>`);
}
