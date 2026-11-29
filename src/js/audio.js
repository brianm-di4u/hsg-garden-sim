let ac=null,master=null;const A={volume:.5,mute:false,played:0,pools:0,calls:0,log:[]};
// Master chain shared by live play() and offline audioRender(): volume gain -> 45 Hz HP + 9.5 kHz LP -> DynamicsCompressor limiter (-6 dB, 12:1,
// 3 ms attack; its automatic makeup gain is about x1.28, so TRIM is 0.35/1.28) -> WaveShaper soft-clip ceiling (linear to 0.6, tanh knee to <= 0.88), so nothing reaches 0.95 at full volume.
const TRIM=.275;let CLIP=null;
function chain(ctx,level){const g=ctx.createGain(),c=ctx.createDynamicsCompressor(),w=ctx.createWaveShaper();g.gain.value=level;c.threshold.value=-6;c.knee.value=6;c.ratio.value=12;c.attack.value=.003;c.release.value=.12;if(!CLIP){CLIP=new Float32Array(2049);for(let i=0;i<2049;i++){const x=i/1024-1,a=Math.abs(x);CLIP[i]=Math.sign(x)*(a<=.6?a:.6+.34*Math.tanh((a-.6)/.34))}}w.curve=CLIP;const hp=ctx.createBiquadFilter(),lp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=45;lp.type='lowpass';lp.frequency.value=9500;g.connect(hp);hp.connect(lp);lp.connect(c);c.connect(w);w.connect(ctx.destination);return g}
export const audioState=A;function ensure(){if(ac)return true;try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return false;ac=new C();master=chain(ac,A.mute?0:A.volume*TRIM);setVolume(A.volume,A.mute);return true;}catch{return false}}
function setGain(target,smooth=false){if(!master||!ac)return;try{master.gain.cancelScheduledValues(ac.currentTime);if(smooth)master.gain.setTargetAtTime(target,ac.currentTime,.015);else master.gain.setValueAtTime(target,ac.currentTime);}catch{master.gain.value=target;}}
export function setVolume(v,mute){A.volume=v;A.mute=mute;setGain(mute?0:v*TRIM,true);if(!mute&&ac&&ac.state!=='running'&&(typeof document==='undefined'||!document.hidden)){ac.resume().catch(()=>{});}}
export function unlock(){if(!ensure())return;setGain(A.mute?0:A.volume*TRIM,true);if(!A.mute&&ac.state!=='running')ac.resume().catch(()=>{});}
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
const SIG=new Set(['quest','sleep','bells','whistle','gift','craft','passout','lights']);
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
};
// A.calls/A.log record every cue the game asks for (main.js gates its generic click on them). o.wake resumes a
// suspended context first, so the unmute confirmation is heard.
const keyOf=(id,o)=>id+((o.tier||1)>1?':'+o.tier:'')+(o.hit?'#'+o.hit:'')+(o.broken?'!':'');
let chopAt=null,chopN=0;
export function play(id,o={}){const f=SOUNDS[id];if(!f)return;if(id==='chop'&&o.at!=null){chopN=o.at===chopAt?chopN+1:0;chopAt=o.broken?null:o.at;o={...o,hit:chopN}}A.calls++;A.log.push(keyOf(id,o));if(A.log.length>16)A.log.shift();if(A.mute||!ensure())return;const go=()=>{try{f(synthFor(ac,master,ac.currentTime,jitter(Math.random,id)),o);A.played++}catch{}};if(ac.state==='running')go();else if(o.wake&&(typeof document==='undefined'||!document.hidden))ac.resume().then(()=>{if(ac.state==='running'&&!A.mute)go()}).catch(()=>{})}
export function audioList(){return{music:[],ambience:[],sfx:Object.keys(SOUNDS)};}
function encodeWav16(L,R,rate){const n=L.length,bytes=new Uint8Array(44+n*4),v=new DataView(bytes.buffer);const str=(at,s)=>{for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i)};str(0,'RIFF');v.setUint32(4,36+n*4,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,rate,true);v.setUint32(28,rate*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*4,true);for(let i=0;i<n;i++){v.setInt16(44+i*4,Math.max(-1,Math.min(1,L[i]))*32767,true);v.setInt16(46+i*4,Math.max(-1,Math.min(1,R[i]))*32767,true);}
let bin='';for(let i=0;i<bytes.length;i+=0x8000)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(bin);}
export async function audioRender(name,seconds=4,wantWav=false,opts={}){const OC=typeof window!=='undefined'&&(window.OfflineAudioContext||window.webkitOfflineAudioContext);if(!OC)throw new Error('OfflineAudioContext unavailable');const spec=String(name||'').split('+').map((part)=>{const[c,at]=part.split('@'),m=/^\s*([a-z]+)(?::(\d))?(?:#(\d))?(!)?\s*$/i.exec(c)||[0,c.trim()];return{id:m[1],tier:m[2]?+m[2]:null,hit:m[3]?+m[3]:null,broken:!!m[4],delay:at?Math.max(0,Number(at)||0):0};}).filter((p)=>p.id);if(!spec.length||spec.some((p)=>!SOUNDS[p.id]))throw new Error('unknown audio cue: '+name);const dur=Math.max(.25,Number(seconds)||4);const rate=22050;const fv=(typeof window!=='undefined'&&window.__FV)||null;const vol=fv&&(fv.volume??fv.vol)!=null?Number(fv.volume??fv.vol):A.volume;const oc=new OC(2,Math.ceil(rate*dur),rate);const g=chain(oc,Math.max(0,vol)*TRIM);const startOffset=.05;const o=opts||{},rnd=o.seed!=null?rng(+o.seed|0):Math.random;for(const p of spec)SOUNDS[p.id](synthFor(oc,g,startOffset+p.delay,jitter(rnd,p.id)),{...o,tier:p.tier??o.tier,hit:p.hit??o.hit,broken:p.broken||!!o.broken});const buf=await oc.startRendering();const L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L,n=L.length;let peak=0,mid=0,side=0,run=0,longest=0;for(let s=0;s*rate<n;s++){const end=Math.min(n,(s+1)*rate);let e=0;for(let i=s*rate;i<end;i++){const a=(L[i]+R[i])/2,d=(L[i]-R[i])/2,p=Math.max(Math.abs(L[i]),Math.abs(R[i]));if(p>peak)peak=p;e+=a*a;side+=d*d;}
mid+=e;const r=Math.sqrt(e/(end-s*rate));if(r<.001){run++;longest=Math.max(longest,run)}else run=0;}
const rms=Math.sqrt(mid/n);const db=(x)=>+(20*Math.log10(Math.max(x,1e-9))).toFixed(1);return{seconds:dur,peak:+peak.toFixed(4),peakDb:db(peak),rmsDb:db(rms),longestSilence:longest,stereo:+(Math.sqrt(side/n)/(rms||1)).toFixed(3),wav:wantWav?encodeWav16(L,R,rate):null,built:{cues:spec.map((p)=>p.id),keys:spec.map((p)=>keyOf(p.id,{tier:p.tier??o.tier,hit:p.hit??o.hit,broken:p.broken||o.broken})),volume:vol,sampleRate:rate,seed:o.seed??null},};}
