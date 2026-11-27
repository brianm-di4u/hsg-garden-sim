// Small WebAudio blips. Quiet by default; nothing plays until the first user gesture.
let ac = null, master = null;
const A = { volume: 0.5, mute: false, played: 0 };
export const audioState = A;

function ensure() {
  if (ac) return true;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return false;
    ac = new C(); master = ac.createGain(); master.connect(ac.destination);
    setVolume(A.volume, A.mute);
    return true;
  } catch { return false; }
}
function setGain(target, smooth = false) {
  if (!master || !ac) return;
  try {
    master.gain.cancelScheduledValues(ac.currentTime);
    if (smooth) master.gain.setTargetAtTime(target, ac.currentTime, 0.015);
    else master.gain.setValueAtTime(target, ac.currentTime);
  } catch {
    master.gain.value = target;
  }
}
export function setVolume(v, mute) {
  A.volume = v; A.mute = mute;
  setGain(mute ? 0 : v * 0.35, false);
  if (!mute && ac && ac.state !== 'running' && (typeof document === 'undefined' || !document.hidden)) {
    ac.resume().catch(() => {});
  }
}
export function unlock() {
  if (!ensure()) return;
  setGain(A.mute ? 0 : A.volume * 0.35, false);
  if (!A.mute && ac.state !== 'running') ac.resume().catch(() => {});
}
export function suspend() {
  if (!ac || ac.state !== 'running') return Promise.resolve();
  setGain(0, true);
  return ac.suspend().catch(() => {});
}
export function resume() {
  if (!ac || A.mute) return Promise.resolve();
  setGain(A.volume * 0.35, true);
  if (ac.state !== 'running') return ac.resume().catch(() => {});
  return Promise.resolve();
}
export function audioContextState() {
  return ac ? ac.state : 'uninitialized';
}

function synthFor(ctx, dest, t0) {
  const tone = (freq, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0) => {
    const t = t0 + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
  };
  const noiseBurst = (dur, vol = 0.2, hp = 800, delay = 0) => {
    const t = t0 + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(dest); s.start(t);
  };
  return { tone, noiseBurst };
}
const SOUNDS = {
  till: ({ tone, noiseBurst }) => { noiseBurst(0.12, 0.25, 200); tone(90, 0.1, 'triangle', 0.2); },
  water: ({ noiseBurst }) => noiseBurst(0.25, 0.12, 1800),
  splash: ({ tone, noiseBurst }) => { noiseBurst(0.3, 0.18, 900); tone(500, 0.15, 'sine', 0.08, -300); },
  plant: ({ tone }) => tone(420, 0.08, 'triangle', 0.15, 120),
  pickup: ({ tone }) => { tone(660, 0.07, 'square', 0.08); tone(990, 0.08, 'square', 0.07, 0, 0.06); },
  chop: ({ tone, noiseBurst }) => { noiseBurst(0.07, 0.3, 400); tone(160, 0.08, 'triangle', 0.25, -60); },
  clink: ({ tone }) => { tone(1400, 0.12, 'triangle', 0.15); tone(2100, 0.08, 'sine', 0.08, 0, 0.02); },
  swish: ({ noiseBurst }) => noiseBurst(0.15, 0.12, 2500),
  coin: ({ tone }) => { tone(988, 0.08, 'square', 0.08); tone(1319, 0.14, 'square', 0.08, 0, 0.07); },
  drop: ({ tone }) => tone(300, 0.1, 'triangle', 0.15, -120),
  craft: ({ tone }) => { tone(523, 0.08, 'triangle', 0.15); tone(659, 0.08, 'triangle', 0.15, 0, 0.08); tone(784, 0.12, 'triangle', 0.15, 0, 0.16); },
  place: ({ tone }) => tone(220, 0.12, 'triangle', 0.2, -40),
  eat: ({ tone }) => { tone(330, 0.06, 'square', 0.06); tone(330, 0.06, 'square', 0.06, 0, 0.1); },
  nope: ({ tone }) => tone(160, 0.15, 'square', 0.08, -40),
  talk: ({ tone }) => tone(500 + Math.random() * 120, 0.06, 'triangle', 0.08),
  gift: ({ tone }) => { tone(660, 0.1, 'sine', 0.15); tone(880, 0.16, 'sine', 0.15, 0, 0.1); },
  quest: ({ tone }) => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.16, 0, i * 0.09)); },
  sleep: ({ tone }) => { [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'sine', 0.12, 0, i * 0.2)); },
  click: ({ tone }) => tone(700, 0.04, 'square', 0.05),
  mow: ({ tone, noiseBurst }) => { noiseBurst(0.2, 0.14, 600); tone(110, 0.18, 'sawtooth', 0.05, 10); },
  snip: ({ tone, noiseBurst }) => { tone(1800, 0.03, 'square', 0.06); noiseBurst(0.04, 0.12, 3000); },
  // A peacock's call: two loud rising wails (synthesized, not a recording).
  peacock: ({ tone }) => { tone(620, 0.32, 'sawtooth', 0.05, 380); tone(640, 0.36, 'sawtooth', 0.05, 420, 0.42); },
  bells: ({ tone }) => { [784, 659, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'sine', 0.07, 0, i * 0.22)); },
  bird: ({ tone }) => { tone(2200, 0.08, 'sine', 0.05, 400); tone(2600, 0.1, 'sine', 0.05, -300, 0.12); },
  whistle: ({ tone, noiseBurst }) => {
    tone(587, 0.22, 'triangle', 0.11, 8); tone(740, 0.22, 'sine', 0.09, 10);
    tone(587, 0.28, 'triangle', 0.11, 0, 0.28); tone(740, 0.28, 'sine', 0.09, 0, 0.28);
    noiseBurst(0.18, 0.05, 1600, 0.02);
  },
};
export function play(id) {
  if (A.mute || !ensure() || ac.state !== 'running') return;
  const f = SOUNDS[id];
  if (f) { try { f(synthFor(ac, master, ac.currentTime)); A.played++; } catch { /* ignore */ } }
}

// HSAR offline audio probe hooks (CD-WF4-08, ready for WF-4 music/ambience expansion).
export function audioList() {
  return { music: [], ambience: [], sfx: Object.keys(SOUNDS) };
}
function encodeWav16(L, R, rate) {
  const n = L.length, bytes = new Uint8Array(44 + n * 4), v = new DataView(bytes.buffer);
  const str = (at, s) => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
    v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export async function audioRender(name, seconds = 4, wantWav = false) {
  const OC = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
  if (!OC) throw new Error('OfflineAudioContext unavailable');
  const spec = String(name || '').split('+').map((part) => {
    const [id, at] = part.split('@');
    return { id: id.trim(), delay: at ? Math.max(0, Number(at) || 0) : 0 };
  }).filter((p) => p.id);
  if (!spec.length || spec.some((p) => !SOUNDS[p.id])) throw new Error('unknown audio cue: ' + name);
  const dur = Math.max(0.25, Number(seconds) || 4);
  const rate = 22050;
  const fv = (typeof window !== 'undefined' && window.__FV) || null;
  const vol = fv && (fv.volume ?? fv.vol) != null ? Number(fv.volume ?? fv.vol) : A.volume;
  const oc = new OC(2, Math.ceil(rate * dur), rate);
  const g = oc.createGain();
  g.gain.value = Math.max(0, vol) * 0.35;
  g.connect(oc.destination);
  const startOffset = 0.05;
  for (const p of spec) SOUNDS[p.id](synthFor(oc, g, startOffset + p.delay));
  const buf = await oc.startRendering();
  const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L, n = L.length;
  let peak = 0, mid = 0, side = 0, run = 0, longest = 0;
  for (let s = 0; s * rate < n; s++) {
    const end = Math.min(n, (s + 1) * rate);
    let e = 0;
    for (let i = s * rate; i < end; i++) {
      const a = (L[i] + R[i]) / 2, d = (L[i] - R[i]) / 2, p = Math.max(Math.abs(L[i]), Math.abs(R[i]));
      if (p > peak) peak = p;
      e += a * a; side += d * d;
    }
    mid += e;
    const r = Math.sqrt(e / (end - s * rate));
    if (r < 0.001) { run++; longest = Math.max(longest, run); } else run = 0;
  }
  const rms = Math.sqrt(mid / n);
  const db = (x) => +(20 * Math.log10(Math.max(x, 1e-9))).toFixed(1);
  return {
    seconds: dur,
    peak: +peak.toFixed(4),
    peakDb: db(peak),
    rmsDb: db(rms),
    longestSilence: longest,
    stereo: +(Math.sqrt(side / n) / (rms || 1)).toFixed(3),
    wav: wantWav ? encodeWav16(L, R, rate) : null,
    built: { cues: spec.map((p) => p.id), volume: vol, sampleRate: rate },
  };
}
