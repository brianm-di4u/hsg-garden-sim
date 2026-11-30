let ac=null,master=null;const A={volume:.5,mute:false,played:0,pools:0,calls:0,log:[],ticks:0};
// W4-S4-03: one 4-bus graph shared by live play() and offline audioRender(). Cues land on sfx (0.72) or ui (0.58); ambience
// (0.28, -3 dB at 367 Hz, Q 1.4) and music (0.24) are ready for their engines and duck 6 dB under modals (duck()).
// buses -> HEAD trim -> dry + 0.85 s synthetic stereo convolver (fed by per-cue sends) -> 35 Hz HP + 9.5 kHz LP ->
// DynamicsCompressor (-8 dB, knee 12, 12:1, 1 ms attack, 120 ms release) -> WaveShaper tanh ceiling (linear to 0.6, never
// above 0.92) -> master gain (volume * TRIM, glided over 15 ms). HEAD keeps each cue as loud as the old chain made it.
const TRIM=.75,HEAD=.52,BUS={sfx:.72,ui:.58,amb:.28,mus:.24};let CLIP=null;
function chain(ctx,level){const n=(v,to)=>{const g=ctx.createGain();g.gain.value=v;if(to)g.connect(to);return g},F=(ty,f,to)=>{const b=ctx.createBiquadFilter();b.type=ty;b.frequency.value=f;b.connect(to);return b};
const m=n(level,ctx.destination),w=ctx.createWaveShaper(),c=ctx.createDynamicsCompressor(),sum=n(HEAD,F('highpass',35,F('lowpass',9500,c))),eq=F('peaking',367,sum),cv=ctx.createConvolver();
c.threshold.value=-8;c.knee.value=12;c.ratio.value=12;c.attack.value=.001;c.release.value=.12;eq.gain.value=-3;eq.Q.value=1.4;
if(!CLIP){CLIP=new Float32Array(2049);for(let i=0;i<2049;i++){const x=i/1024-1,a=Math.abs(x);CLIP[i]=Math.sign(x)*(a<=.6?a:.6+.32*Math.tanh((a-.6)/.32))}}w.curve=CLIP;c.connect(w);w.connect(m);
// Impulse response: seeded, softened noise per channel (decorrelated L/R), 4 ms fade-in, 60 dB decay over 0.85 s, unit energy.
const r=Math.ceil(ctx.sampleRate*.85),ir=ctx.createBuffer(2,r,ctx.sampleRate),rnd=rng(0x5EED);for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);let y=0,e=0;for(let i=0;i<r;i++){y+=.4*(rnd()*2-1-y);d[i]=y*Math.exp(-6.9*i/r)*Math.min(1,i/(ctx.sampleRate*.004));e+=d[i]*d[i]}for(let i=0;i<r;i++)d[i]/=Math.sqrt(e)}
cv.normalize=false;cv.buffer=ir;cv.connect(sum);m.b={sfx:n(BUS.sfx,sum),ui:n(BUS.ui,sum),amb:n(BUS.amb,eq),mus:n(BUS.mus,sum)};m.rv=cv;return m}
// Spatial cues carry their tile (x, y) and the listener (L, the keeper): distance gain 1/(1+(d-2)/5), a low-pass falling from
// 9.5 kHz toward 600 Hz so highs fade before lows, and a stereo pan. World (non-UI) cues also send to the reverb: 0.09 glue,
// or the listener's zone o.z (open lawn/overlook/parking 0.08, woods 0.14, pine wind/gorge 0.24, chapel/pavilion 0.34).
const UI=new Set(['click','tap','tick','page','pageX']),ZS={lawn:.08,perry:.08,parking:.08,woods:.14,hixson:.14,yard:.14,welcome:.14,pinewind:.24,canopy:.24,chapel:.34,pavilion:.34};
function route(ctx,m,id,o){const g=ctx.createGain(),dry=ctx.createGain(),ui=UI.has(id);let to=m.b[ui?'ui':'sfx'],k=1;
if(o.x!=null&&o.L){const dx=o.x-o.L.x,d=Math.hypot(dx,o.y-o.L.y),lp=ctx.createBiquadFilter();k=1/(1+Math.max(0,d-2)/5);lp.frequency.value=Math.max(600,9500/(1+d/6));if(ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,dx/12))*.85;p.connect(to);to=p}lp.connect(to);to=lp}
dry.gain.value=k;g.connect(dry);dry.connect(to);if(!ui){const s=ctx.createGain();s.gain.value=(ZS[o.z]??.09)*Math.sqrt(k);g.connect(s);s.connect(m.rv)}return g}
// Music On / Quiet / Off (Owner Decision 111) scales the music bus; modals still duck it 6 dB.
let DK=0;const ML={on:1,quiet:.5,off:0};
export function duck(on){DK=on;if(!master||!ac)return;for(const k of['amb','mus'])master.b[k].gain.setTargetAtTime(BUS[k]*(DK?.5:1)*(k==='mus'?ML[A.music]??1:1),ac.currentTime,.03)}
export function setMusic(v){A.music=v;duck(DK)}
export const audioState=A;function ensure(){if(ac)return true;try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return false;ac=new C();master=chain(ac,A.mute?0:A.volume*TRIM);setVolume(A.volume,A.mute);duck(DK);return true;}catch{return false}}
function setGain(target,smooth=false){if(!master||!ac)return;try{master.gain.cancelScheduledValues(ac.currentTime);if(smooth)master.gain.setTargetAtTime(target,ac.currentTime,.015);else master.gain.setValueAtTime(target,ac.currentTime);}catch{master.gain.value=target;}}
export function setVolume(v,mute){A.volume=v;A.mute=mute;setGain(mute?0:v*TRIM,true);if(!ac)return;if(mute)return hush();clearTimeout(HT);HT=0;if(ac.state!=='running'&&(typeof document==='undefined'||!document.hidden)){ac.resume().catch(()=>{});}}
// W4-P-N06: main.js's capture-phase gesture guard. No-op when the state already fits the mute; else resumes 'suspended' or
// iOS 'interrupted' (call, Siri, lock, app switch), or hushes a context still running while muted.
export function unlock(){if(ac&&(ac.state==='running')!==A.mute)return;if(!ensure())return;if(A.mute)return hush();setGain(A.volume*TRIM,true);if(ac.state!=='running')ac.resume().catch(()=>{});}
export function suspend(){if(!ac||ac.state!=='running')return Promise.resolve();setGain(0,true);return ac.suspend().catch(()=>{});}
export function resume(){if(!ac||A.mute)return Promise.resolve();setGain(A.volume*TRIM,true);if(ac.state!=='running')return ac.resume().catch(()=>{});return Promise.resolve();}
export function audioContextState(){return ac?ac.state:'uninitialized';}
// Voices (W4-S4-02). Noise comes from a pool of white/pink/brown buffers baked once per audio context (seeded, so
// offline renders repeat), never allocated per trigger. Every voice is a 4-stage ADSR (attack >= 2 ms, decay to a
// sustain level, held for len, then released) through its own BiquadFilter EQ; a non-sine oscillator always gets a
// low-pass, so no raw square or sawtooth reaches the master. Each trigger draws jitter: pitch +/-7% (+/-2% on the
// melodic signatures, so they stay in tune), filter cutoff +/-12% and envelope times +/-8%.
const rng=(a)=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const POOLS=new WeakMap();
function pool(ctx){let P=POOLS.get(ctx);if(P)return P;const n=Math.floor(ctx.sampleRate*1.5),r=rng(0x9E3779B9),w=()=>r()*2-1;let b0=0,b1=0,b2=0,br=0;
const bake=(fn)=>{const b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);let pk=1e-9;for(let i=0;i<n;i++){d[i]=fn();pk=Math.max(pk,Math.abs(d[i]))}for(let i=0;i<n;i++)d[i]/=pk;return b};
P={w:bake(w),p:bake(()=>{const x=w();b0=.99765*b0+x*.099046;b1=.963*b1+x*.2965164;b2=.57*b2+x*1.0526913;return b0+b1+b2+x*.1848}),b:bake(()=>{br=(br+.02*w())/1.02;return br})};
if(ctx===ac)A.pools++;POOLS.set(ctx,P);return P}
const SIG=new Set(['quest','sleep','bells','whistle','gift','craft','passout','lights','gates','missed','heart','tulip']);
function jitter(rnd,id){const u=()=>rnd()*2-1;return{p:1+u()*(SIG.has(id)?.02:.07),f:1+u()*.12,e:1+u()*.08,o:rnd(),x:rnd()}}
function synthFor(ctx,dest,t0,J){const P=pool(ctx),ny=ctx.sampleRate*.45;let k=0;
const filt=(n,o,t,end)=>{for(const[key,ty]of[['hp','highpass'],['lp','lowpass'],['bp','bandpass']]){if(!o[key])continue;const b=ctx.createBiquadFilter(),f=Math.min(ny,o[key]*J.f);b.type=ty;b.Q.value=ty==='highpass'?.707:o.q??(ty==='bandpass'?1.2:.707);b.frequency.setValueAtTime(f,t);if(o.sw&&ty!=='highpass')b.frequency.exponentialRampToValueAtTime(Math.min(ny,f*o.sw),end);n.connect(b);n=b}return n};
const env=(src,o)=>{const t=t0+(o.at||0)*J.e,a=Math.max(.002,(o.a??.003)*J.e),dc=(o.dc??.06)*J.e,len=Math.max(a,(o.len??.06)*J.e),r=Math.max(.01,(o.r??.08)*J.e),pk=o.vol,g=ctx.createGain();
g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(pk,t+a);g.gain.setTargetAtTime(pk*(o.s??.6),t+a,dc/3);g.gain.setTargetAtTime(0,t+len,r/5);filt(src,o,t,t+len+r).connect(g);g.connect(dest);return[t,t+len+r+.03]};
const T=(o)=>{const x=ctx.createOscillator(),w=o.w||'sine',f=o.f*J.p;x.type=w;if(w!=='sine'&&!o.lp&&!o.bp)o={...o,lp:Math.min(9500,f*6)};const[t,end]=env(x,o);x.frequency.setValueAtTime(f,t);if(o.sl)x.frequency.exponentialRampToValueAtTime(Math.max(30,f*o.sl),end-.03);x.start(t);x.stop(end)};
const N=(o)=>{const s=ctx.createBufferSource();s.buffer=P[o.c||'w'];const[t,end]=env(s,o);s.start(t,Math.max(0,s.buffer.duration-(end-t)-.01)*((J.o+.37*k++)%1));s.stop(end)};
return{T,N,J}}
// Bespoke foley in a 4-band mix budget: low 50-240 Hz (soil, timber, mower), low-mid 240-1000 (cedar knock, hollow oak,
// placing), mid 1000-3500 (brass, plucks, crunch, leaves), high 3500-9500 (snips, birds, spray). The chain adds 45 Hz HP + 9.5 kHz LP.
// W4-S4-04: one footstep per 0.68 tiles walked (o.s = surface; o.lr alternates a +/-4% spectral tilt between the feet).
// On a Year-2/3 utility cart over paving the step is a soft electric hum + gravel roll instead.
const STEP={stone:[{c:'p',len:.008,r:.04,vol:.09,bp:2300,q:1.6},{f:170,w:'triangle',len:.008,r:.04,vol:.07,lp:600}],
gravel:[{c:'w',a:.003,len:.035,r:.05,vol:.09,bp:3300,q:.8},{c:'p',len:.03,r:.04,vol:.06,bp:1100,q:1}],
grass:[{c:'p',a:.008,len:.035,r:.06,vol:.06,bp:1700,q:.7},{c:'b',len:.02,r:.04,vol:.07,lp:320}],
straw:[{c:'p',a:.005,len:.045,r:.05,vol:.06,bp:2700,q:1.1},{c:'w',len:.012,r:.03,vol:.025,hp:4200,at:.015}],
timber:[{f:132,w:'triangle',len:.015,r:.11,vol:.11,lp:480},{c:'p',len:.008,r:.03,vol:.07,bp:720,q:3}],
sand:[{c:'p',a:.015,len:.05,r:.07,vol:.06,lp:1300},{c:'b',len:.03,r:.05,vol:.05,lp:400}],
snow:[{c:'w',a:.01,len:.06,r:.05,vol:.07,bp:2100,q:1.3},{c:'b',a:.005,len:.04,r:.05,vol:.06,lp:520}],
cart:[{f:118,w:'sawtooth',a:.03,len:.32,r:.08,vol:.025,lp:300},{f:236,a:.03,len:.32,r:.08,vol:.012},{c:'b',a:.03,len:.3,r:.08,vol:.05,lp:650,hp:90}]};
const SOUNDS={
till:({T,N})=>{N({c:'b',len:.07,r:.07,vol:.55,lp:900,hp:70});N({c:'p',len:.02,r:.04,vol:.12,bp:1800,q:1.5,at:.01});T({f:95,w:'triangle',len:.04,r:.06,vol:.22,sl:.7,lp:400})},
// W4-S4-05: o.tier picks the tool's timbre (Year-2/3 tools sound like the machines they are).
water:({T,N},o)=>{const t=o.tier||1;if(t<2){N({c:'p',a:.02,len:.14,r:.1,vol:.42,bp:1800,q:.9});N({c:'w',a:.01,len:.1,r:.08,vol:.08,hp:3800});return}N({c:'w',a:.015,len:t>2?.38:.3,r:.12,vol:.17,bp:t>2?5600:4200,q:.7});N({c:'p',a:.02,len:.3,r:.1,vol:.08,bp:1200,q:1.5});if(t>2)T({f:62,w:'triangle',a:.03,len:.3,r:.08,vol:.08,lp:180})},
splash:({T,N})=>{N({c:'p',len:.1,r:.16,vol:.6,bp:900,q:.8});N({c:'w',len:.04,r:.1,vol:.12,bp:3200,at:.02});T({f:520,len:.05,r:.08,vol:.12,sl:.45,at:.01})},
plant:({T,N})=>{N({c:'b',len:.03,r:.05,vol:.2,lp:700});T({f:420,w:'triangle',len:.04,r:.05,vol:.15,sl:1.25,lp:1500})},
pickup:({T,N})=>{N({c:'p',len:.02,r:.03,vol:.05,hp:3500});T({f:660,w:'triangle',len:.03,r:.06,vol:.11,lp:2400});T({f:990,w:'triangle',len:.04,r:.08,vol:.1,lp:3200,at:.055})},
// chop: +12% pitch per strike on the same piece (o.hit), chainsaw bite from Year 2, timber snap + 240 ms debris on the break.
chop:({T,N},o)=>{const m=1.12**Math.min(4,o.hit||0);if((o.tier||1)>=2){T({f:96*m,w:'sawtooth',a:.01,len:.18,r:.06,vol:.08,lp:1100,q:2,sl:1.12});T({f:192*m,w:'sawtooth',a:.01,len:.18,r:.06,vol:.04,lp:1600});N({c:'w',a:.01,len:.16,r:.05,vol:.14,bp:2200,q:1.4})}else{N({c:'p',len:.03,r:.05,vol:.6,bp:1300*m,q:1.1});T({f:160*m,w:'triangle',len:.04,r:.07,vol:.45,sl:.65,lp:700})}if(o.broken){N({c:'w',len:.015,r:.03,vol:.3,bp:2800,q:1.2,at:.03});T({f:70,w:'triangle',len:.05,r:.12,vol:.26,sl:.7,lp:240,at:.03});N({c:'p',a:.01,len:.04,r:.24,vol:.16,bp:1500,q:.8,at:.08})}},
clink:({T})=>{T({f:1400,w:'triangle',len:.02,r:.12,vol:.14,lp:5000});T({f:2100,len:.02,r:.1,vol:.07,at:.02})},
swish:({T,N},o)=>{const t=o.tier||1;if(t<2)return N({c:'p',a:.02,len:.08,r:.07,vol:.5,bp:2600,q:.9,sw:.7});N({c:'w',a:.04,len:t>2?.42:.34,r:.12,vol:.22,bp:t>2?700:900,q:.8,sw:t>2?3:2.6});T({f:t>2?88:140,w:'sawtooth',a:.03,len:t>2?.44:.36,r:.1,vol:.05,lp:t>2?300:420})},
coin:({T})=>{T({f:1568,w:'triangle',len:.015,dc:.06,s:.3,r:.16,vol:.1,lp:6000,hp:1000});T({f:2349,len:.015,r:.18,vol:.06,at:.06});T({f:3520,len:.01,r:.08,vol:.022,at:.06})},
drop:({T})=>T({f:300,w:'triangle',len:.05,r:.07,vol:.15,sl:.6,lp:900}),
craft:({T})=>[523,659,784].forEach((f,i)=>T({f,w:'triangle',len:.05,r:.1,vol:.15,lp:2500,at:i*.08})),
place:({T,N})=>{N({c:'b',len:.02,r:.04,vol:.2,lp:500});T({f:220,w:'triangle',len:.05,r:.08,vol:.2,sl:.82,lp:700})},
eat:({N})=>[0,.1].forEach((at)=>{N({c:'w',len:.025,r:.04,vol:.09,bp:2400,q:1.6,at});N({c:'b',len:.02,r:.05,vol:.09,lp:400,at})}),
nope:({T,N})=>[[196,0],[147,.1]].forEach(([f,at])=>{N({c:'p',len:.01,r:.05,vol:.11,bp:f*2.6,q:5,at});T({f,w:'triangle',len:.03,r:.12,vol:.09,lp:700,sl:.93,at})}),
talk:({T,J})=>T({f:500+J.x*120,w:'triangle',len:.03,r:.04,vol:.09,lp:1400}),
gift:({T})=>{T({f:660,a:.01,len:.06,r:.1,vol:.14});T({f:880,a:.01,len:.08,r:.14,vol:.14,at:.1})},
quest:({T})=>[523,659,784,1047].forEach((f,i)=>T({f,w:'triangle',dc:.12,s:.25,len:.1,r:.25,vol:.16,lp:2600,at:i*.09})),
sleep:({T})=>[392,330,262].forEach((f,i)=>T({f,a:.03,len:.2,r:.25,vol:.12,at:i*.2})),
click:({T,N})=>{N({c:'p',len:.004,r:.02,vol:.07,bp:1700,q:2.5});T({f:520,w:'triangle',len:.01,r:.03,vol:.063,lp:1400,sl:.75})},
mow:({T,N},o)=>{const t=o.tier||1;if(t<2){N({c:'b',a:.02,len:.12,r:.08,vol:.32,lp:700});N({c:'w',len:.1,r:.06,vol:.05,bp:2600});T({f:110,w:'sawtooth',len:.14,r:.06,vol:.05,lp:500,sl:1.05});return}const f=t>2?48:55;N({c:'b',a:.04,len:.3,r:.1,vol:.3,lp:500});T({f,w:'sawtooth',a:.04,len:.32,r:.12,vol:.1,lp:260});T({f:f*2,w:'triangle',a:.04,len:.32,r:.1,vol:.06,lp:400});N({c:'w',a:.02,len:.25,r:.06,vol:.04,bp:3000})},
snip:({T,N},o)=>{const t=o.tier||1;if(t<2){N({c:'w',len:.01,r:.03,vol:.16,hp:4200,lp:9500});T({f:1800,len:.006,r:.03,vol:.05,at:.004});return}const d=t>2?.67:1;N({c:'w',len:.02,r:.05,vol:.18,bp:2400*d,q:1.2});T({f:900*d,w:'triangle',len:.01,r:.05,vol:.08,lp:2500});T({f:180*d,w:'triangle',len:.02,r:.05,vol:.12,lp:400});if(t>2)N({c:'p',len:.06,r:.08,vol:.06,bp:3500,q:2,at:.04})},
peacock:({T})=>[[620,0,1.55],[640,.42,1.6]].forEach(([f,at,sl])=>{T({f,w:'sawtooth',a:.02,len:.24,r:.1,vol:.1,bp:1150,q:3,sl,at});T({f,w:'sawtooth',a:.02,len:.24,r:.1,vol:.065,bp:2500,q:4,sl,at})}),
bells:({T})=>[784,659,523,659,784,1047].forEach((f,i)=>{T({f,dc:.2,s:.3,len:.06,r:.4,vol:.07,at:i*.22});T({f:f*2.76,dc:.08,s:.1,len:.02,r:.15,vol:.012,at:i*.22})}),
bird:({T})=>{T({f:2200,len:.05,r:.04,vol:.05,sl:1.18});T({f:2600,len:.06,r:.05,vol:.05,sl:.88,at:.12})},
// W4-P-N03: tap = warm cedar confirmation after a volume/unmute change; passout = weary low-wood descent (2:00 AM).
tap:({T,N})=>{N({c:'p',len:.006,r:.03,vol:.07,bp:900,q:3});T({f:392,w:'triangle',len:.02,r:.09,vol:.15,lp:1100,sl:.85});T({f:784,len:.01,r:.06,vol:.04})},
passout:({T,N})=>{[196,165,131,110].forEach((f,i)=>T({f,w:'triangle',a:.01,len:.14,r:.22,vol:.15,lp:520,sl:.94,at:i*.2}));N({c:'b',a:.01,len:.06,r:.25,vol:.35,lp:220,at:.82})},
// lights: copper relay double-click + rising bulb shimmer for testing or repairing a strand (not the order fanfare).
lights:({T,N})=>{for(const at of[0,.035])N({c:'w',len:.004,r:.012,vol:.16,bp:3000,q:3,at});[2637,3136,3951,4699].forEach((f,i)=>T({f,a:.03,dc:.2,s:.3,len:.05,r:.35,vol:.03,at:.07+i*.05}))},
whistle:({T,N})=>{for(const[at,len]of[[0,.18],[.28,.24]]){T({f:587,w:'triangle',a:.02,len,r:.05,vol:.11,at});T({f:740,a:.02,len,r:.05,vol:.09,at})}N({c:'p',a:.02,len:.14,r:.05,vol:.05,hp:1600,at:.02})},
step:(V,o)=>{const k=o.lr?1.04:.96;for(const v of STEP[o.s]||STEP.grass)(v.f?V.T:V.N)({...v,f:v.f&&v.f*k,bp:v.bp&&v.bp*k,lp:v.lp&&v.lp*k,hp:v.hp&&v.hp*k})},
// W4-S4-04 gameplay cues: raid = alarmed peacock honks + wing beats as a bird reaches the tulips; low = weary sag at energy
// <= 15; missed = slow quiet bell fall when a wedding starts without chairs; gates = bronze chime at opening and closing;
// empty = hollow tin rattle from a dry can; tulip / tulipX = soil + a bright fifth for a bulb that matches the string line,
// soil + a dull low knock for one that doesn't; heart = a friendship heart fills; hat = cloth rustle; page / pageX =
// parchment open / close; tick = soft cedar tick for Q/R/wheel hotbar moves.
raid:({T,N})=>{[[700,0],[760,.15],[820,.3]].forEach(([f,at])=>{T({f,w:'sawtooth',a:.015,len:.1,r:.06,vol:.1,bp:1300,q:3,sl:1.35,at});T({f,w:'sawtooth',a:.015,len:.1,r:.06,vol:.06,bp:2700,q:4,sl:1.35,at})});[.05,.12,.19].forEach((at)=>N({c:'p',a:.01,len:.03,r:.04,vol:.12,bp:700,q:1,at}))},
low:({T,N})=>{[[294,0],[247,.22]].forEach(([f,at])=>T({f,w:'triangle',a:.02,len:.14,r:.25,vol:.12,lp:700,sl:.92,at}));N({c:'p',a:.08,len:.18,r:.2,vol:.05,bp:650,q:.8,at:.05})},
missed:({T})=>[523,415,349].forEach((f,i)=>{T({f,a:.01,dc:.3,s:.3,len:.08,r:.6,vol:.07,at:i*.32});T({f:f*2.76,dc:.1,s:.1,len:.02,r:.2,vol:.01,at:i*.32})}),
gates:({T})=>[[659,0],[988,.3]].forEach(([f,at])=>{T({f,dc:.25,s:.3,len:.06,r:.7,vol:.08,at});T({f:f*2.76,dc:.1,s:.1,len:.02,r:.25,vol:.015,at});T({f:f*4.07,dc:.05,s:.1,len:.01,r:.12,vol:.006,at})}),
empty:({T,N})=>{[0,.07,.15].forEach((at,i)=>{N({c:'w',len:.006,r:.05,vol:.1-.025*i,bp:1900,q:6,at});T({f:640,w:'triangle',len:.006,r:.09,vol:.05-.012*i,lp:2400,at})});T({f:1510,len:.005,r:.12,vol:.02})},
tulip:({T,N})=>{N({c:'b',len:.03,r:.05,vol:.2,lp:700});T({f:784,a:.005,len:.04,r:.18,vol:.08,at:.05});T({f:1175,a:.005,len:.05,r:.22,vol:.07,at:.12})},
tulipX:({T,N})=>{N({c:'b',len:.03,r:.05,vol:.2,lp:700});[[233,.05],[208,.15]].forEach(([f,at])=>T({f,w:'triangle',len:.03,r:.1,vol:.11,lp:600,at}))},
heart:({T})=>[880,1109,1319].forEach((f,i)=>T({f,a:.008,dc:.08,s:.35,len:.05,r:.2,vol:.07,at:i*.07})),
hat:({N})=>{N({c:'p',a:.02,len:.07,r:.06,vol:.12,bp:1500,q:.9,sw:1.3});N({c:'p',a:.015,len:.05,r:.05,vol:.08,bp:2400,q:1,at:.1})},
page:({N})=>{N({c:'p',a:.02,len:.08,r:.06,vol:.1,bp:3000,q:.8,sw:.6});N({c:'b',len:.02,r:.05,vol:.08,lp:400,at:.07})},
pageX:({T,N})=>{N({c:'p',a:.015,len:.06,r:.05,vol:.09,bp:2000,q:.8,sw:1.6});T({f:260,w:'triangle',len:.01,r:.05,vol:.08,lp:800,at:.06})},
// W4-S5-05: fan = George's feather-fan rustle when the keeper admires him.
fan:({N})=>{N({c:'p',a:.05,len:.22,r:.12,vol:.1,bp:1600,q:.7,sw:1.6});N({c:'w',a:.03,len:.12,r:.1,vol:.03,hp:5000,at:.08})},
tick:({T,N})=>{N({c:'p',len:.003,r:.015,vol:.05,bp:2200,q:3});T({f:880,w:'triangle',len:.004,r:.02,vol:.03,lp:2600})},
};
// A.calls/A.log record every cue the game asks for (main.js gates its generic click on them). o.wake resumes a
// suspended context first, so the unmute confirmation is heard.
const keyOf=(id,o)=>id+((o.tier||1)>1?':'+o.tier:'')+(o.hit?'#'+o.hit:'')+(o.broken?'!':'');
let chopAt=null,chopN=0;const GAP={step:.12,tick:.03},LAST={};
export function play(id,o={}){const f=SOUNDS[id];if(!f)return;if(id==='chop'&&o.at!=null){chopN=o.at===chopAt?chopN+1:0;chopAt=o.broken?null:o.at;o={...o,hit:chopN}}A.calls++;A.log.push(keyOf(id,o));if(A.log.length>16)A.log.shift();if(A.mute||!ensure())return;if(GAP[id]){if(ac.currentTime-(LAST[id]??-9)<GAP[id])return;LAST[id]=ac.currentTime}const go=()=>{try{f(synthFor(ac,route(ac,master,id,o),ac.currentTime,jitter(Math.random,id)),o);A.played++}catch{}};if(ac.state==='running')go();else if(o.wake&&(typeof document==='undefined'||!document.hidden))ac.resume().then(()=>{if(ac.state==='running'&&!A.mute)go()}).catch(()=>{})}
// W4-S5-03: ambience = 2 looping noise beds on the ambience bus (367 Hz carve, modal duck): slot 0 zone/water, slot 1
// weather. A bed is [highpass, lowpass, gain]; a new bed glides all three (tau 0.6 s: 95% in 1.8 s), so no third loop
// ever starts. Birds, insects, thunder (< 120 Hz) and murmur are panned one-shots. Scene = [slot 0, slot 1, {event: per s}].
const BED={water:[350,2200,.55],shore:[120,800,.42],breeze:[70,520,.3],plaza:[150,1000,.24],rain:[1600,7500,.3],storm:[400,3800,.5],snow:[60,300,.12],'':[60,400,0]};
const EV={bird:({T,J})=>{const f=2100+J.x*1700;for(let i=0;i<2+J.o*3;i++)T({f:f*(1+.06*i),len:.03,r:.04,vol:.05,sl:1.2+J.o*.2,at:i*.1})},
cricket:({T})=>{for(let i=0;i<4;i++)T({f:4300,a:.004,len:.01,r:.015,vol:.02,at:i*.045})},cicada:({N})=>N({c:'w',a:.4,len:.8,r:.5,vol:.05,bp:5200,q:3}),
thunder:({N})=>N({c:'b',a:.35,len:.7,r:.6,vol:.6,lp:100}),murmur:({N,J})=>N({c:'p',a:.15,len:.45,r:.3,vol:.05,bp:350+J.x*350,q:2.5})};
const SCN={pinewind:['water','',{bird:.1}],shore:['shore','',{bird:.12}],woods:['breeze','',{bird:.3}],plaza:['plaza','',{bird:.08,murmur:.5}],rain:['breeze','rain',{}],storm:['breeze','storm',{thunder:.06}],snow:['','snow',{}],cicadas:['breeze','',{cicada:.15}],crickets:['breeze','',{cricket:.6}]};
const LOOP=new WeakMap();function beds(ctx,m){let b=LOOP.get(ctx);if(!b){const n=ctx.sampleRate*6|0,r=rng(0xB0D);b=ctx.createBuffer(2,n,ctx.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);let y=0;for(let i=0;i<n;i++){const w=r()*2-1;d[i]=3*(y=.95*y+.05*w)+.15*w}}LOOP.set(ctx,b)}
return[0,1].map((i)=>{const s=ctx.createBufferSource(),h=ctx.createBiquadFilter(),l=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=b;s.loop=true;s.playbackRate.value=1-i*.07;h.type='highpass';g.gain.value=0;s.connect(h);h.connect(l);l.connect(g);g.connect(m.b.amb);s.start(0,i*2.9);return{s,h,l,g}})}
function ambWin(ctx,m,SL,[a,b,ev],t,w,rnd,c={}){SL.forEach((s,i)=>{const[h,l,v]=BED[i?b:a];s.h.frequency.setTargetAtTime(h,t,.6);s.l.frequency.setTargetAtTime(l,t,.6);s.g.gain.setTargetAtTime(v*(.8+.4*rnd()),t,.6)});
for(const k in ev)if(rnd()<ev[k]*w){const p=ctx.createStereoPanner?ctx.createStereoPanner():ctx.createGain();if(p.pan)p.pan.value=rnd()*1.6-.8;p.connect(m.b.amb);EV[k](synthFor(ctx,p,t+rnd()*w,jitter(rnd,k)));c[k]=(c[k]||0)+1}return c}
// W4-S5-02: music. A state is [root (MIDI), mode, bpm]. A phrase is 4 bars of 4 beats: a triangle bass per bar, a soft
// third on bars 1 and 3 and a stepwise melody (a quarter of beats rest) that lands on the root; the Rose Tree show (peak)
// rings bell-like at 96-108 BPM. v() never lets a 5th oscillator sound; 10-22 s of silence follow each phrase.
const SC={pen:[0,2,4,7,9],ion:[0,2,4,5,7,9,11],mix:[0,2,4,5,7,9,10],dor:[0,2,3,5,7,9,10],lyd:[0,2,4,6,7,9,11],aeo:[0,2,3,5,7,8,10]};
const MS={title:[62,'pen',76],dawn:[65,'lyd',72],spring:[62,'mix',88],summer:[67,'pen',84],fall:[57,'dor',80],winter:[64,'aeo',70],peak:[67,'ion',96],dusk:[58,'ion',66]};
function phrase(ctx,m,st,t0,rnd,L,k=1){const[r0,md,bp]=MS[st],s=SC[md],n=s.length,pk=st==='peak',b=60/(pk?bp+rnd()*12:bp),g=ctx.createGain(),rv=ctx.createGain(),V=synthFor(ctx,g,t0,{p:1,f:1,e:1,o:0,x:0}),
hz=(i,o=0)=>440*2**((r0+o+12*Math.floor(i/n)+s[(i%n+n)%n]-69)/12),v=(o)=>{const a=t0+o.at,e=a+o.len+o.r+.03;let c=0;for(const[x,y]of L)if(x<e&&y>a)c++;if(c>3)return;L.push([a,e]);V.T(o)};
if(ctx===ac)PG=g;g.gain.value=k;rv.gain.value=.25;g.connect(m.b.mus);g.connect(rv);rv.connect(m.rv);let i=n;for(let br=0;br<4;br++){const bt=br*4*b,d=[0,rnd()<.5?3:5,4,0][br];
v({f:hz(d,-24),w:'triangle',a:.05,dc:.5,s:.5,len:4*b-.1,r:.4,vol:.22,lp:500,at:bt});if(!(br%2))v({f:hz(d+2,-12),a:.4,len:3*b,r:.8,vol:.07,at:bt});
for(let q=0;q<4;q++){const at=bt+q*b;if(br>2&&q>1){v({f:hz(n),w:'triangle',a:.01,dc:.4,s:.4,len:1.6*b,r:.8,vol:.16,lp:2400,at});break}if(rnd()<.25)continue;
i=Math.max(n-2,Math.min(2*n+2,i+[-2,-1,-1,1,1,2][rnd()*6|0]));const du=q<3&&rnd()<.3?2:1;v(pk?{f:hz(i),a:.005,dc:.12,s:.15,len:du*b*.7,r:.7,vol:.2,at}:{f:hz(i),w:'triangle',a:.02,dc:.3,s:.5,len:du*b*.8,r:.3,vol:.15,lp:2400,at});q+=du-1}}
L.splice(0,L.length-40);return[t0+16*b+.8,b]}
// Live: main.js calls audioTick(d) every 250 ms with the keeper's zone z, falls nearby wf, water tiles wa (7x7), weather w,
// season sea, time tm, darkness dk, visitors v, Rose Tree distance rd (-1 unless lit at night) and wedding wed. Nothing runs before a gesture made the context, or while muted.
let SL=null,nA=0,NX=0;const NOTES=[],BEAT={t0:0,ms:600};const PLZ=new Set(['welcome','cafe','lawn','pavilion']);
// W4-P-N06: mute = gain glide to 0, then the context suspends; beds stop and the queued live phrase is cut, so unmute never
// replays it (beds return, next phrase 3 s on). audioRender never reads A.mute.
let HT=0,PG=null;function hush(){if(!HT)HT=setTimeout(()=>{HT=0;if(A.mute&&ac.state==='running')ac.suspend().catch(()=>{})},80);if(SL){SL.forEach((s)=>s.s.stop());SL=null}A.mix={loops:0};if(PG){PG.disconnect();PG=null}NOTES.length=0}
export function audioTick(d){A.ticks++;if(!ac||A.mute||ac.state!=='running')return;
const t=ac.currentTime;if(t<nA)return;nA=t+.25;if(!SL){SL=beds(ac,master);NX=t+3}const w=d.w,b=w==='ice'?'snow':BED[w]?w:'',a=d.title?'breeze':d.wf?'water':d.wa>8?'shore':PLZ.has(d.z)?'plaza':'breeze',nt=d.dk>.3,ev={};
if(!b&&!nt)ev.bird=a==='breeze'?.3:.1;if(w==='storm')ev.thunder=.06;if(!b&&d.sea==='su'&&d.tm>=720&&d.tm<1140)ev.cicada=.15;if(nt&&!b&&d.sea!=='wi')ev.cricket=.6;if(a==='plaza')ev.murmur=Math.min(.6,d.v*.03);
A.mix={loops:SL.length,bed:[a,b],ev:Object.keys(ev)};ambWin(ac,master,SL,[a,b,ev],t,.25,Math.random);
const st=d.title?'title':d.rd>=0&&d.rd<20||d.wed?'peak':d.tm<480?'dawn':nt?'dusk':{sp:'spring',su:'summer',fa:'fall',wi:'winter'}[d.sea];A.mix.mus=st;
if(A.music!=='off'&&t>=NX){const[e,b]=phrase(ac,master,st,t+.1,Math.random,NOTES,d.rd>=0?1/(1+Math.max(0,d.rd-3)/6):1);NX=e+10+Math.random()*12;if(st==='peak'){BEAT.t0=performance.now()+100;BEAT.ms=b*1e3;BEAT.n=(BEAT.n|0)+1}}A.mix.next=+(NX-t).toFixed(1);A.mix.bpm=Math.round(6e4/BEAT.ms);A.mix.shows=BEAT.n|0}
export function audioList(){return{music:Object.keys(MS),ambience:Object.keys(SCN),sfx:Object.keys(SOUNDS)};}
function encodeWav16(L,R,rate){const n=L.length,bytes=new Uint8Array(44+n*4),v=new DataView(bytes.buffer);const str=(at,s)=>{for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i)};str(0,'RIFF');v.setUint32(4,36+n*4,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,rate,true);v.setUint32(28,rate*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*4,true);for(let i=0;i<n;i++){v.setInt16(44+i*4,Math.max(-1,Math.min(1,L[i]))*32767,true);v.setInt16(46+i*4,Math.max(-1,Math.min(1,R[i]))*32767,true);}
let bin='';for(let i=0;i<bytes.length;i+=0x8000)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(bin);}
export async function audioRender(name,seconds=4,wantWav=false,opts={}){const OC=typeof window!=='undefined'&&(window.OfflineAudioContext||window.webkitOfflineAudioContext);if(!OC)throw new Error('OfflineAudioContext unavailable');const spec=String(name||'').split('+').map((part)=>{const[c,at]=part.split('@'),m=/^\s*([a-z]+)(?::(\d))?(?:#(\d))?(!)?\s*$/i.exec(c)||[0,c.trim()];return{id:m[1],tier:m[2]?+m[2]:null,hit:m[3]?+m[3]:null,broken:!!m[4],delay:at?Math.max(0,Number(at)||0):0};}).filter((p)=>p.id);if(!spec.length||spec.some((p)=>!SOUNDS[p.id]&&!SCN[p.id]&&!MS[p.id]))throw new Error('unknown audio cue: '+name);const dur=Math.max(.25,Number(seconds)||4);const rate=22050;const fv=(typeof window!=='undefined'&&window.__FV)||null;const vol=fv&&(fv.volume??fv.vol)!=null?Number(fv.volume??fv.vol):A.volume;const oc=new OC(2,Math.ceil(rate*dur),rate);const g=chain(oc,Math.max(0,vol)*TRIM);const startOffset=.05;const o=opts||{},rnd=o.seed!=null?rng(+o.seed|0):Math.random;const ev={},NL=[];for(const p of spec){const t=startOffset+p.delay;if(MS[p.id])for(let x=t;x<dur;ev.phrases=(ev.phrases||0)+1)x=phrase(oc,g,p.id,x,rnd,NL)[0]+10+rnd()*12;else if(SCN[p.id]){const B=beds(oc,g);for(let x=0;x<dur;x+=.25)ambWin(oc,g,B,SCN[p.id],t+x,.25,rnd,ev)}else SOUNDS[p.id](synthFor(oc,route(oc,g,p.id,o),t,jitter(rnd,p.id)),{...o,tier:p.tier??o.tier,hit:p.hit??o.hit,broken:p.broken||!!o.broken})}const buf=await oc.startRendering();const L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L,n=L.length;let peak=0,mid=0,side=0,run=0,longest=0;for(let s=0;s*rate<n;s++){const end=Math.min(n,(s+1)*rate);let e=0;for(let i=s*rate;i<end;i++){const a=(L[i]+R[i])/2,d=(L[i]-R[i])/2,p=Math.max(Math.abs(L[i]),Math.abs(R[i]));if(p>peak)peak=p;e+=a*a;side+=d*d;}
mid+=e;const r=Math.sqrt(e/(end-s*rate));if(r<.001){run++;longest=Math.max(longest,run)}else run=0;}
const rms=Math.sqrt(mid/n);const db=(x)=>+(20*Math.log10(Math.max(x,1e-9))).toFixed(1);return{seconds:dur,peak:+peak.toFixed(4),peakDb:db(peak),rmsDb:db(rms),longestSilence:longest,stereo:+(Math.sqrt(side/n)/(rms||1)).toFixed(3),wav:wantWav?encodeWav16(L,R,rate):null,built:{cues:spec.map((p)=>p.id),keys:spec.map((p)=>keyOf(p.id,{tier:p.tier??o.tier,hit:p.hit??o.hit,broken:p.broken||o.broken})),volume:vol,sampleRate:rate,seed:o.seed??null,events:ev,notes:NL.length,maxVoices:NL.reduce((m,[a])=>Math.max(m,NL.filter(([x,y])=>x<=a&&y>a).length),0)},};}
// W4-S5-02: Rose Tree / Color Blossoms beat phase, locked to the last Rose Tree phrase's 96-108 BPM grid (100 BPM before one).
export const getRoseBeatPhase=(t=performance.now())=>((t-BEAT.t0)/BEAT.ms%1+1)%1;
