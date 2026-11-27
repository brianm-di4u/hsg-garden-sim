import {W,H,G,isWalkway,isPaved} from '../sim/world.js';
import * as sim from '../sim/sim.js';
import {PEOPLE,ITEMS,PLANTS,SIGNS,inEvent,yd} from '../sim/data.js';
import {palette,LIGHT,NIGHT,SIGN_FONT,rgba,mix,shade,SURFACE_SHADER_CONFIG,LIGHTING_CONFIG,WINDOW_ANCHORS} from './palette.js';
import {cached,drawGround,drawBuilding,signText,personSprite,treeSprite,objSprite,iconCanvas,clearArt,tulipTagCanvas} from './art.js';
import {ART,img as artImg} from './assets.js';
import {bakeTerrain,terrainReady} from './terrain.js';
import * as PA from './painted.js';
import * as GA from './garden.js';
import {OUTLINE as SPRITE_OUTLINE} from './sprites.js';
import {noise} from '../sim/rng.js';
const CHUNK=16,TALL_FADE=new Set(['chapel','treehouse','carillon']);
const noteFallback=(k)=>{if(ART.on&&ART.pending===0)R.fallback.add(k);};
function drawSp(ctx,sp,x,y){
if(sp.flip||sp.rot||(sp.sx&&sp.sx!==1)||(sp.sy&&sp.sy!==1)){
ctx.save();ctx.translate(x,y);if(sp.rot)ctx.rotate(sp.rot);
ctx.scale((sp.flip?-1:1)*(sp.sx||1),sp.sy||1);ctx.drawImage(sp.c,sp.ox,sp.oy);ctx.restore();
}else ctx.drawImage(sp.c,x+sp.ox,y+sp.oy);
}
export const KEEPER_LOOK={shirt:'#d8c088',pants:'#2f3b34',hair:'#3b2a1c',skin:2,hat:'cap',hatColor:'#c49a52',outline:SPRITE_OUTLINE};
export const SURFACE_SHADER=SURFACE_SHADER_CONFIG;
export const LIGHTING=LIGHTING_CONFIG;
export const WINDOWS=WINDOW_ANCHORS;
export const painted=PA;
export const garden=GA;
export const art={objSprite,treeSprite};
export const artState=ART;
export const R={signs:[],
canvas:null,ctx:null,dpr:1,cssW:0,cssH:0,ts:40,u:40,cam:{x:0,y:0},chunks:new Map(),
cu:40,fallback:new Set(),particles:[],pops:[],night:null,vista:null,useT:-1e9,artFlushT:0,reduced:false,mobile:false,offsetY:0,frames:0,chunkBakes:0,lastT:0,hover:null,
};
const CHUNK_CACHE=24;
export function setup(canvas){
R.canvas=canvas;R.ctx=canvas.getContext('2d');
R.nightEl=document.getElementById('nightfx');
resize();
}
export function resize(){
const c=R.canvas;
R.cssW=c.clientWidth||window.innerWidth;R.cssH=c.clientHeight||window.innerHeight;
R.mobile=R.cssW<700||R.cssH<520;
R.dpr=Math.min(R.mobile?1.5:2,window.devicePixelRatio||1);
c.width=Math.round(R.cssW*R.dpr);c.height=Math.round(R.cssH*R.dpr);
const ts=R.mobile?(R.cssW<=384?36:38):(R.cssW>=1100?60:54);
if(ts!==R.ts||Math.round(ts*R.dpr)!==R.u){
R.ts=ts;R.u=Math.round(ts*R.dpr);
R.cu=Math.min(R.u,Math.round(ts*1.5));
R.chunks.clear();clearArt();
}
R.offsetY=R.mobile?(R.cssH<520?-R.cssH*0.04:-R.cssH*0.1):0;
R.night=null;
}
function chunkCanvas(gm,cx,cy,P){
const S=gm.S;
const painted=terrainReady();
const snow=painted&&S.weather==='snow';
const k=`${P.sea}|${cx},${cy}|${R.cu}|${painted ? 1 : 0}|${snow ? 1 : 0}`;
let c=R.chunks.get(k);
if(c){R.chunks.delete(k);R.chunks.set(k,c);return c;}
if(R.chunks.size>CHUNK_CACHE){const first=R.chunks.keys().next().value;R.chunks.delete(first);}
const u=R.cu;
const t0=performance.now();
c=document.createElement('canvas');
c.width=CHUNK*u;c.height=CHUNK*u;
const ctx=c.getContext('2d');
ctx.translate(-cx*CHUNK*u,-cy*CHUNK*u);
const g=gm.world.g;
const at=(x,y)=>(x<0||y<0||x>=W||y>=H?G.DEEP:g[y*W+x]);
if(painted)bakeTerrain(ctx,gm.world,cx*CHUNK,cy*CHUNK,CHUNK,u,P,{snow});
else {
noteFallback('terrain');
for(let y=cy*CHUNK;y<Math.min(H,(cy+1)*CHUNK);y++)for(let x=cx*CHUNK;x<Math.min(W,(cx+1)*CHUNK);x++){
drawGround(ctx,at(x,y),x,y,u,P,{n:at(x,y-1),s:at(x,y+1),w:at(x-1,y),e:at(x+1,y)});
}
}
for(let y=cy*CHUNK-1;y<Math.min(H,(cy+1)*CHUNK+1);y++)for(let x=cx*CHUNK-1;x<Math.min(W,(cx+1)*CHUNK+1);x++){
const v=at(x,y);
if(v===G.BRIDGE||v===G.BOARDWALK||v===G.RAIL)tileOverlay(ctx,v,x,y,u,at,gm);
}
ctx.save();ctx.beginPath();ctx.rect(cx*CHUNK*u,cy*CHUNK*u,CHUNK*u,CHUNK*u);ctx.clip();
envVignettes(ctx,cx,cy,u,snow);
for(const b of gm.world.buildings){
if(b.x+b.w+2<cx*CHUNK||b.x-2>(cx+1)*CHUNK||b.y+b.h+1<cy*CHUNK||b.y-3>(cy+1)*CHUNK)continue;
if(PA.buildingSprite(b,u))footing(ctx,b,u,snow);
else {noteFallback('bld-'+b.id);drawBuilding(ctx,b,u,P);}
}
ctx.restore();
R.chunks.set(k,c);
R.chunkBakes++;R.bakedFrame=R.frames;
R.bakeMs=Math.max(R.bakeMs||0,performance.now()-t0);
(R.bakeLog||(R.bakeLog=[])).push(Math.round(performance.now()-t0));if(R.bakeLog.length>20)R.bakeLog.shift();
return c;
}
export function invalidateChunks(){R.chunks.clear();}
export function startVista(dx,dy,ms=2200){
R.vista={dx,dy,ms,t0:performance.now(),reduced:!!R.reduced,ox:0,oy:0};
}
export function camera(gm){
const p=gm.S.player;
const vw=R.cssW/R.ts,vh=R.cssH/R.ts;
let vx=0,vy=0;
if(R.vista){
const el=performance.now()-R.vista.t0;
if(el>=R.vista.ms||p.moving)R.vista=null;
else if(!R.reduced){const s=Math.sin(Math.max(0,Math.min(1,el/R.vista.ms))*Math.PI);vx=R.vista.dx*s;vy=R.vista.dy*s;R.vista.ox=vx;R.vista.oy=vy;}
else {R.vista.ox=0;R.vista.oy=0;}
}
let cx=p.x+vx-vw/2,cy=p.y+vy-0.75-vh/2-R.offsetY/R.ts;
cx=vw>=W?(W-vw)/2:Math.max(0,Math.min(W-vw,cx));
cy=vh>=H?(H-vh)/2:Math.max(0,Math.min(H-vh,cy));
if(!R.reduced&&R.camInit){R.cam.x+=(cx-R.cam.x)*0.25;R.cam.y+=(cy-R.cam.y)*0.25;if(Math.abs(cx-R.cam.x)<0.01)R.cam.x=cx;if(Math.abs(cy-R.cam.y)<0.01)R.cam.y=cy;}
else {R.cam.x=cx;R.cam.y=cy;R.camInit=true;}
return R.cam;
}
export const snapCamera=(gm)=>{R.camInit=false;camera(gm);};
export function screenToTile(sx,sy){return {x:Math.floor(R.cam.x+sx/R.ts),y:Math.floor(R.cam.y+sy/R.ts)};}
export function tileToScreen(x,y){return {x:(x-R.cam.x)*R.ts,y:(y-R.cam.y)*R.ts};}
export const PARTICLE_CAP=160;
function pushParticle(p){
const P=R.particles;
if(P.length>=PARTICLE_CAP)P.splice(0,P.length-PARTICLE_CAP+1);
P.push(p);
}
export function addPop(x,y,item,n){R.pops.push({x:x+0.5,y:y+0.2,item,n,t:0});}
export function addFx(kind,x,y){
const cx=x+0.5,cy=y+0.62;
if(kind==='water'||kind==='dirt')pushParticle({ring:true,x:cx,y:cy,life:22,max:22,col:kind==='water'?'#d8f0ff':'#c8a87a'});
if(R.reduced)return;
const spec={dirt:[['#6a4a2e','#8a6a48','#4a3422'],9,0.07,0.065],water:[['#bfe4fa','#8cc8ec','#ffffff'],10,0.05,0.07],chip:[['#d8b07a','#a87a48','#f0d8a8'],8,0.08,0.07],
spark:[['#ffffff','#ffe6a0','#ff8ae0'],9,0.06,0.09],leaf:[['#c8642a','#d8a040','#5a8a3a'],8,0.08,0.06],grass:[['#6aa84a','#8ac85a','#4a8a3a'],10,0.06,0.06],
straw:[['#c88a3a','#d8a050','#a8642a'],8,0.08,0.05],pick:[['#e8e4dc','#c83a3a'],4,0.06,0.05],petal:[['#f2b8c4','#fffaf2','#f48cb4'],12,0.065,0.055]}[kind]||[['#fff'],6,0.06,0.06];
const[cols,n,s,v]=spec;
for(let i=0;i<n;i++){
const a=-Math.PI/2+(Math.random()-0.5)*2.4,sp=v*(0.4+Math.random()*0.8);
pushParticle({x:cx,y:cy-0.1,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:26+Math.random()*10,col:cols[i%cols.length],s:s*(0.6+Math.random()*0.8),round:kind!=='chip'&&kind!=='straw',ground:cy+0.1+Math.random()*0.2,spark:kind==='spark'});
}
}
export function addHearts(x,y){
const n=R.reduced?1:5;
for(let i=0;i<n;i++)pushParticle({x:x+(Math.random()-0.5)*0.5,y:y-1.6,vx:(Math.random()-0.5)*0.01,vy:-0.016-Math.random()*0.01,life:60+i*6,max:60+i*6,heart:true,s:0.2+Math.random()*0.08});
}
export function draw(gm,ui){
const S=gm.S,ctx=R.ctx,ts=R.ts,u=R.u;
const now=performance.now();
const dt=Math.min(3,R.lastT?(now-R.lastT)/16.67:1);R.lastT=now;
R.frames++;
const sea=sim.season(S),d=sim.doy(S),yr=sim.yearNo(S);
const P=palette(sea);
const cam=camera(gm);
ctx.setTransform(1,0,0,1,0,0);
ctx.fillStyle=P.deep;ctx.fillRect(0,0,R.canvas.width,R.canvas.height);
const sx0=Math.floor(cam.x),sy0=Math.floor(cam.y),sx1=Math.ceil(cam.x+R.cssW/ts),sy1=Math.ceil(cam.y+R.cssH/ts);
const ox=-cam.x*u,oy=-cam.y*u;
if(ART.dirty&&(ART.pending===0||now-R.artFlushT>600)){ART.dirty=false;R.artFlushT=now;if(ART.fresh.some((n)=>n.startsWith('tex-')||n.startsWith('bld-')))R.chunks.clear();if(ART.pending===0)R.fallback.clear();ART.fresh.length=0;}
const cs=CHUNK*u;
for(let cy=Math.max(0,Math.floor(sy0/CHUNK));cy<=Math.min(Math.floor((H-1)/CHUNK),Math.floor(sy1/CHUNK));cy++)
for(let cx=Math.max(0,Math.floor(sx0/CHUNK));cx<=Math.min(Math.floor((W-1)/CHUNK),Math.floor(sx1/CHUNK));cx++)
ctx.drawImage(chunkCanvas(gm,cx,cy,P),Math.round(ox+cx*cs),Math.round(oy+cy*cs),cs,cs);
ctx.setTransform(1,0,0,1,Math.round(ox),Math.round(oy));
const inView=(x,y)=>x>=sx0-3&&x<=sx1+2&&y>=sy0-1&&y<=sy1+4;
groundLayer(ctx,gm,P,sx0,sy0,sx1,sy1,u,d);
waterFx(ctx,gm,sx0,sy0,sx1,sy1,u,now);
const dark=sim.darkness(S),hrs=sim.hours(S);
const night=dark>LIGHTING_CONFIG.litDarkness||(hrs.mode==='lights'&&S.time>=LIGHTING_CONFIG.lightsOpenMin);
const sw=gm.switchOn,swRad=sw?(R.reduced?999:(sw.t/sw.max)*28):999;
const swLit=(x,y)=>!sw||Math.hypot(x+0.5-sw.x,y+0.5-sw.y)<=swRad;
const list=[],beacons=[],pl=S.player;
R.unreadSigns=[];
for(const[k,o] of Object.entries(S.objs)){const[x,y]=k.split(',').map(Number);if(inView(x,y))list.push(objEntry(ctx,gm,o,x,y,P,u,pl,d,yr,now,night,beacons,swLit));}
for(const f of gm.world.fixed)if(inView(f.x,f.y))list.push(fixedEntry(ctx,gm,f,P,u,now));
for(const l of gm.world.lamps)if(l.post&&inView(Math.floor(l.x),Math.floor(l.y))){
const sp=GA.bollardSprite(u,night);
list.push({y:l.y+0.05,sh:[l.x,l.y+0.04,0.16,0.7],d:()=>ctx.drawImage(sp.c,l.x*u+sp.ox,(l.y+0.05)*u+sp.oy)});
}
for(const m of gm.world.markers){
if(!inView(m.x,m.y)||m.wrap)continue;
const st=S.disp[m.id];
if(!st){if(sim.canInstall(S,m.show,d))list.push({y:m.y+0.5,d:()=>GA.drawStake(ctx,m.x,m.y,u,m.show==='hl'?'#f4c542':'#e8a020',m.item)});continue;}
const lit=m.show==='hl'&&night&&st.st==='ok'&&swLit(m.x,m.y),sp0=GA.pieceSprite(m.item,u,lit,st.st==='dark',R.reduced?0:now);
const bt=m.item==='hl:blossom'?GA.blossomTransform(m.x,m.y):null;
const sp=bt?{...sp0,rot:bt.rot,sx:bt.scale,sy:bt.scale}:sp0;
if(st.st==='set')beacons.push({kind:'inspect',wx:m.x+0.8,wy:m.y-0.55,cutX:m.x+0.5,cutY:m.y+0.1});
else if(st.st==='dark')beacons.push({kind:'fault',wx:m.x+0.8,wy:m.y-0.55,cutX:m.x+0.5,cutY:m.y+0.1});
const shR=m.item==='hl:rose'?0.62:m.item==='hl:arch'?0.56:m.item==='hl:cocoa'?0.48:m.item==='hl:blossom'?0.28:0.4;
list.push({y:m.y+0.92,sh:[m.x+0.5,m.y+0.93,shR,0.72],dispSh:true,d:()=>drawSp(ctx,sp,(m.x+0.5)*u,(m.y+0.95)*u)});
}
R.drawnBuildings=[];R.fadedTrees=[];R.fadedBuildings=[];
const vx0=cam.x*u,vy0=cam.y*u,vx1=vx0+R.canvas.width,vy1=vy0+R.canvas.height;
for(const b of gm.world.buildings){
const bb=PA.buildingBounds(b,u);
if(!bb||bb.x+bb.w<vx0||bb.x>vx1||bb.y+bb.h<vy0||bb.y>vy1)continue;
const sp=PA.buildingSprite(b,u,S.weather==='snow');
if(sp){
R.drawnBuildings.push(b.id);
const bFade=(TALL_FADE.has(b.id)||sp.y<(b.collY0??b.y)*u-u*0.25)&&pl.y<b.y+b.h-0.02&&pl.x*u>sp.x-u*0.15&&pl.x*u<sp.x+sp.w+u*0.15&&(pl.y-0.6)*u>sp.y&&(pl.y-0.6)*u<sp.y+sp.h;
list.push({y:b.y+b.h-0.02,d:()=>{if(bFade){ctx.globalAlpha=0.42;R.fadedBuildings.push(b.id);}ctx.drawImage(sp.c,sp.x,sp.y);ctx.globalAlpha=1;if(b.label)buildingLabel(ctx,b,sp,u);}});
}
}
R.weddingParty={active:false,venue:null,count:0,guests:0};
if(S.wedding&&S.wedding.setup&&!S.wedding.struck){
const f=gm.world.fixed.find((x)=>x.t==='venue'&&x.k===S.wedding.venue);
if(f&&inView(f.x,f.y)){
const live=S.time>=S.wedding.at&&S.time<S.wedding.at+120;
list.push({y:f.y+0.35,d:()=>weddingSetup(ctx,f,u,live,now)});
if(live){
R.weddingParty={active:true,venue:S.wedding.venue,count:WEDDING_CAST.length,guests:WEDDING_CAST.length-2};
WEDDING_CAST.forEach((a,idx)=>{
const ax=f.x+a.ox,ay=f.y+a.oy;
list.push({y:ay,sh:[ax,ay,0.26],d:()=>{
const sp=PA.personSprite(a.id,a.look,a.face,'idle',u),br=R.reduced?0:Math.sin(now/(450+(idx%5)*34)+idx*1.3)*0.014;
if(sp)drawSp(ctx,{...sp,sx:1-br,sy:1+br},ax*u,ay*u);
else {noteFallback('people');ctx.drawImage(personSprite(a.id,a.look,a.face,0,u),(ax-0.5)*u,(ay-1.5)*u);}
}});
});
}
}
}
if(gm.train&&sx1>=76&&sx0<=84&&sy1>=31&&sy0<=37){
const tr=gm.train,run=tr.speed>0.004;
for(const[kind,off] of [[2,1.44],[1,0.74],[0,0]]){
const pt=sim.trainPoint(tr.pos-off);
list.push({y:pt.y+0.02,sh:[pt.x,pt.y+0.05,0.22,0.6],d:()=>drawTrainCar(ctx,pt,kind,u,run,tr.whistleT,now)});
}
}
if(inView(80,32))list.push({y:32.98,d:()=>drawTrainCulvert(ctx,u)});
const walkFrame=(t)=>'walk'+(Math.floor(t)%4);
for(const v of S.visitors){
if(!inView(Math.floor(v.x),Math.floor(v.y)))continue;
const vid=v.id%24,look=sim.visitorLook(vid);
list.push({y:v.y,sh:[v.x,v.y,0.28],d:()=>{
const moving=v.moving&&!R.reduced,id='v'+vid,sp=PA.personSprite(id,look,v.face||'down',moving?walkFrame(now/150+v.id):'idle',u);
if(sp)drawSp(ctx,sp,v.x*u,v.y*u);
else {noteFallback('people');ctx.drawImage(personSprite(id,look,v.face||'down',moving?(Math.floor(now/160)%2):0,u),(v.x-0.5)*u,(v.y-1.5)*u);}
if(v.dog)dog(ctx,v,u,now);
if(v.emoteT>0&&v.emote)bubble(ctx,v.x*u+u*0.4,(v.y-1.7)*u,v.emote,u*0.85);
}});
}
for(const v of gm.volunteers||[]){
if(!inView(Math.floor(v.x),Math.floor(v.y)))continue;
list.push({y:v.y,sh:[v.x,v.y,0.28],d:()=>{
const mv=v.moving&&!R.reduced,sp=PA.personSprite(v.id,v.look,v.face||'down',mv?walkFrame(now/150):'idle',u);
if(sp)drawSp(ctx,sp,v.x*u,v.y*u);
else {noteFallback('people');ctx.drawImage(personSprite(v.id,v.look,v.face||'down',mv?(Math.floor(now/160)%2):0,u),(v.x-0.5)*u,(v.y-1.5)*u);}
if(v.emoteT>0&&v.emote)bubble(ctx,v.x*u+u*0.4,(v.y-1.7)*u,v.emote,u*0.85);
}});
}
for(const[id,n] of Object.entries(S.npcs)){
if(n.hidden||!inView(Math.floor(n.x),Math.floor(n.y)))continue;
const p=PEOPLE[id];
list.push({y:n.y,sh:[n.x,n.y,0.3],d:()=>{
const moving=n.moving&&!R.reduced,sp=PA.personSprite(id,p.look,n.face||'down',moving?walkFrame(now/140):'idle',u);
if(sp)drawSp(ctx,sp,n.x*u,n.y*u);
else {noteFallback('people');ctx.drawImage(personSprite(id,p.look,n.face||'down',moving?(Math.floor(now/160)%2):0,u),(n.x-0.5)*u,(n.y-1.5)*u);}
}});
}
R.peafowlLast={};
for(const b of S.peafowl){
const rx=b.mode==='roost'?b.rx:Math.floor(b.x),ry=b.mode==='roost'?b.ry:Math.floor(b.y);
if(!inView(rx,ry))continue;
const pose=peafowlPose(b,now,R.reduced);
R.peafowlLast[b.id]={mode:b.mode,roost:b.mode==='roost',useFan:pose.useFan,dy:+pose.dy.toFixed(4),rot:+pose.rot.toFixed(4),sx:+pose.sx.toFixed(4),sy:+pose.sy.toFixed(4)};
if(b.mode==='roost'){
list.push({y:b.ry+1.2,d:()=>{
const ak=b.sex==='m'?'peacock':'peahen',art=PA.animalSprite(ak,b.face,u);
if(art){R.peafowlLast[b.id].painted=true;drawSp(ctx,{...art,rot:pose.rot,sx:0.72*pose.sx,sy:0.72*pose.sy},(b.rx+0.5)*u,(b.ry-0.7)*u);}
else {noteFallback('animal-'+ak);R.peafowlLast[b.id].painted=false;const sp=GA.peafowlSprite({...b,mode:'peck'},u*0.72,0);ctx.drawImage(sp.c,(b.rx+0.5)*u+sp.ox,(b.ry-0.7)*u+sp.oy);}
}});continue;
}
const frame=R.reduced?0:Math.floor(now/(b.mode==='peck'?380:180))%2;
if(S.peafowlInBeds&&S.peafowlInBeds[b.id])beacons.push({kind:'peafowl',wx:b.x+0.3,wy:b.y-1.05,cutX:b.x,cutY:b.y-0.45});
list.push({y:b.y,sh:[b.x,b.y,pose.useFan?0.6:0.3],d:()=>{
const ak=b.sex==='m'?(pose.useFan?'peacock-fan':'peacock'):'peahen',art=PA.animalSprite(ak,b.face,u);
if(art){R.peafowlLast[b.id].painted=true;drawSp(ctx,{...art,rot:pose.rot,sx:pose.sx,sy:pose.sy},b.x*u,(b.y-pose.dy)*u);}
else {noteFallback('animal-'+ak);R.peafowlLast[b.id].painted=false;const sp=GA.peafowlSprite(b,u,frame);ctx.drawImage(sp.c,b.x*u+sp.ox,(b.y-pose.dy)*u+sp.oy);}
}});
}
const look={shirt:KEEPER_LOOK.shirt,pants:KEEPER_LOOK.pants,hair:KEEPER_LOOK.hair,skin:KEEPER_LOOK.skin,hat:pl.hat||'cap',hatColor:pl.hatColor||KEEPER_LOOK.hatColor};
const onCart=(S.tier||1)>=2&&isPaved(sim.ground(gm,Math.floor(pl.x),Math.floor(pl.y-0.1)));
R.onCart=onCart;
R.cartDraw={onCart,face:pl.face,tier:S.tier||1,wTiles:pl.face==='left'||pl.face==='right'?1.24:0.92};
list.push({y:pl.y+0.001,sh:[pl.x,pl.y,onCart?0.52:0.3],d:()=>{
const since=now-R.useT,frame=since<110?'use0':since<300?'use1':pl.moving&&!R.reduced&&!onCart?walkFrame(pl.walk/7):'idle';
const pid='player|'+look.hat+look.hatColor,sp=PA.personSprite(pid,look,pl.face,frame,u),swing=since<300&&!R.reduced&&sim.selected(S),behind=pl.face==='up';
const cBob=onCart&&pl.moving&&!R.reduced?Math.sin(now/20)*u*0.012:0;
if(onCart)drawUtilityCart(ctx,pl,S.tier,u,true,cBob);
if(swing&&behind)toolSwing(ctx,S,pl,since,u);
const pyOff=onCart?-u*0.14+cBob:0;
if(sp)drawSp(ctx,sp,pl.x*u,pl.y*u+pyOff);
else {noteFallback('people');ctx.drawImage(personSprite(pid,look,pl.face,pl.moving&&!R.reduced&&!onCart?(Math.floor(pl.walk/8)%2):0,u),(pl.x-0.5)*u,(pl.y-1.5)*u+pyOff);}
if(onCart)drawUtilityCart(ctx,pl,S.tier,u,false,cBob);
if(swing&&!behind)toolSwing(ctx,S,pl,since,u);
}});
const sun=sunShadow(S);
let shadowCount=0;
if(sun.a>0.01){
ctx.save();
for(const it of list)if(it.sh){blobShadow(ctx,it.sh[0],it.sh[1],it.sh[2],u,sun,it.sh[3]??1);shadowCount++;}
for(const it of list)if(it.sil)silShadow(ctx,it.sil,u,sun);
ctx.restore();ctx.setTransform(1,0,0,1,Math.round(ox),Math.round(oy));
}
R.lastShadows={count:shadowCount,sunA:+sun.a.toFixed(3),plants:list.filter((it)=>it.plantSh).length,displays:list.filter((it)=>it.dispSh).length};
list.sort((a,b)=>a.y-b.y);
R.reticle=null;
if(ui.showTarget){
const hov=R.hover&&R.hover.x>=0&&R.hover.y>=0&&R.hover.x<W&&R.hover.y<H?R.hover:null;
const tgt=ui.targetOverride||sim.target(gm);
const t=ui.targetOverride||hov||(sim.isActionableAt(gm,tgt.x,tgt.y)?tgt:null);
if(t){
R.reticle={x:t.x,y:t.y,via:ui.targetOverride?'override':hov?'hover':'actionable',alpha:0.65};
const x0=t.x*u+u*0.07,x1=(t.x+1)*u-u*0.07,y0=t.y*u+u*0.18,y1=(t.y+1)*u-u*0.06,ch=u*0.09,arm=u*0.21;
const corners=()=>{
ctx.beginPath();
ctx.moveTo(x0,y0+ch+arm);ctx.lineTo(x0,y0+ch);ctx.lineTo(x0+ch,y0);ctx.lineTo(x0+ch+arm,y0);
ctx.moveTo(x1-ch-arm,y0);ctx.lineTo(x1-ch,y0);ctx.lineTo(x1,y0+ch);ctx.lineTo(x1,y0+ch+arm);
ctx.moveTo(x1,y1-ch-arm);ctx.lineTo(x1,y1-ch);ctx.lineTo(x1-ch,y1);ctx.lineTo(x1-ch-arm,y1);
ctx.moveTo(x0+ch+arm,y1);ctx.lineTo(x0+ch,y1);ctx.lineTo(x0,y1-ch);ctx.lineTo(x0,y1-ch-arm);
ctx.stroke();
};
ctx.save();ctx.globalAlpha=0.65;ctx.lineCap='round';ctx.lineJoin='round';
ctx.strokeStyle='#3a2a20';ctx.lineWidth=Math.max(2.5,u*0.07);corners();
ctx.strokeStyle='#f2efe4';ctx.lineWidth=Math.max(1.2,u*0.032);corners();
ctx.restore();
}
}
R.signs=[];
for(const it of list)it.d();
ctx.font=`bold ${Math.round(u * 0.3)}px system-ui, sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
const tags=[];
const hit=(x,y,w,h)=>[...R.signs,...tags].find((t)=>x<t.x+t.w&&t.x<x+w&&y<t.y+t.h&&t.y<y+h);
const tag=(name,x0,y0)=>{
const w=ctx.measureText(name).width+u*0.3,h=u*0.38;
let x=x0-w/2,y=y0;
for(let k=0,o;k<4&&(o=hit(x,y,w,h));k++)y=o.y-h-u*0.06;
tags.push({x,y,w,h});ctx.fillStyle='rgba(16,14,12,0.82)';ctx.fillRect(x,y,w,h);ctx.fillStyle='#ffffff';ctx.fillText(name,x+w/2,y+h/2+u*0.01);
};
for(const[id,n] of Object.entries(S.npcs))if(!n.hidden&&Math.hypot(n.x-pl.x,n.y-pl.y)<3.2)tag(PEOPLE[id].name.split(' ')[0],n.x*u,(n.y-2.38)*u);
for(const b of S.peafowl)if(b.id==='george'&&b.mode!=='roost'&&Math.hypot(b.x-pl.x,b.y-pl.y)<3)tag('George',b.x*u,(b.y-1.15)*u);
drawParticles(ctx,u,dt);
R.pops=R.pops.filter((p)=>(p.t+=dt)<50);
for(const p of R.pops){ctx.globalAlpha=Math.min(1,(50-p.t)/15);ctx.drawImage(iconCanvas(p.item,Math.round(u*0.6)),(p.x-0.3)*u,(p.y-1.2-(R.reduced?0.5:0.45+p.t*0.012))*u);ctx.globalAlpha=1;}
ctx.setTransform(1,0,0,1,0,0);
weather(ctx,S,now,dt);
nightPass(ctx,gm,P,cam,now,night,beacons);
if(beacons.length)drawUrgentBeacons(ctx,beacons,cam,u);
prefetch(gm,P,sx0,sy0,sx1,sy1);
}
function groundLayer(ctx,gm,P,sx0,sy0,sx1,sy1,u,d){
const S=gm.S,vis=(k)=>{const i=k.indexOf(','),x=+k.slice(0,i),y=+k.slice(i+1);return x>=sx0-1&&x<=sx1&&y>=sy0-1&&y<=sy1?[x,y]:null;};
if(S.weather!=='snow'&&gm.bedTiles){
const M=SURFACE_SHADER_CONFIG.mulch;
for(const k of gm.bedTiles){
const p=vis(k);if(!p)continue;
const age=S.day-(S.mulch[k]??-999);
if(age>M.staleMinAge){ctx.fillStyle=M.stale;ctx.fillRect(p[0]*u,p[1]*u,u,u);}
else if(age<=M.freshMaxAge){ctx.fillStyle=M.fresh;ctx.fillRect(p[0]*u,p[1]*u,u,u);}
}
}
for(const[k,v] of Object.entries(S.grass)){const p=vis(k);if(p&&v>=2)GA.drawTallGrass(ctx,p[0],p[1],v,u,P.lawn);}
for(const[k,b] of Object.entries(S.beds)){
const p=vis(k);if(!p)continue;
const L=sim.bedLook(S,b,d);if(!L)continue;
if(b.p==='annual'){const sp=GA.annualSprite(L,u,p[0],p[1]);ctx.drawImage(sp.c,p[0]*u,p[1]*u);if(L.stage==='dry')GA.drawTeardropBadge(ctx,(p[0]+0.76)*u,(p[1]+0.24)*u,u*0.72);}
else {const sp=GA.bedSprite(L,u,p[0],p[1]);ctx.drawImage(sp.c,p[0]*u+sp.ox,p[1]*u+sp.oy);}
}
for(const[k,v] of Object.entries(S.weeds)){const p=vis(k);if(p)GA.drawWeeds(ctx,p[0],p[1],v,u);}
for(const[k,v] of Object.entries(S.leaves)){const p=vis(k);if(p)GA.drawLeaves(ctx,p[0],p[1],v,u,P.sea);}
for(const[k,kind] of Object.entries(S.litter)){const p=vis(k);if(p)GA.drawLitter(ctx,p[0],p[1],kind,u);}
for(const k of Object.keys(S.covered)){const p=vis(k);if(p)GA.drawCloth(ctx,p[0],p[1],u);}
if(inEvent('tulipPlanting',d))for(const k of gm.tulipTiles){
if(S.beds[k])continue;
const p=vis(k);if(!p)continue;
ctx.drawImage(tulipTagCanvas(sim.tulipDesign(gm.bedMap[k],p[0],p[1],sim.yearNo(S)),u),p[0]*u,p[1]*u);
}
}
function objEntry(ctx,gm,o,x,y,P,u,pl,d,yr,now,night,beacons,swLit=()=>true){
const S=gm.S;
if(o.t==='tree'){
const L=sim.plantLook(o,d,yr);
const wrap=gm.markerMap[x+','+y];
const st=wrap&&wrap.wrap?S.disp[wrap.id]:null;
const bx=(x+0.5)*u,by=(y+0.92)*u;
const behind=(sp)=>{const px=pl.x*u,py=(pl.y-0.6)*u;return pl.y<y+0.92&&px>bx+sp.ox-u*0.15&&px<bx+sp.ox+sp.c.width+u*0.15&&py>by+sp.oy&&py<by;};
const art=PA.treeArt(o.k,P.sea);
const painted=art&&(!L.bloom||art.endsWith('-'+P.sea)||art==='tree-magnolia')?PA.treeSprite(o.k,P.sea,u,x,y):null;
if(!painted&&art)noteFallback(art);
const sp=painted||(()=>{const c=treeSprite(o.k,P,u,L);return {c,ox:-u*0.8,oy:-u*2.35};})();
const wrapOpen=wrap&&wrap.wrap&&!st&&(sim.canInstall(S,wrap.show,d)||(d===yd('fa',26)&&sim.phase(wrap.show,d)==='live'));
const wrapDraw=st
?()=>GA.drawWrap(ctx,x,y,u,night&&st.st==='ok'&&swLit(x,y),st.st==='dark',R.reduced?0:now)
:(wrapOpen?()=>GA.drawWrapMarker(ctx,x,y,u):null);
if(st&&st.st==='dark')beacons.push({kind:'fault',wx:x+0.8,wy:y-1.25,cutX:x+0.5,cutY:y-0.45});
else if(st&&st.st==='set')beacons.push({kind:'inspect',wx:x+0.8,wy:y-1.25,cutX:x+0.5,cutY:y-0.45});
else if(wrap&&wrap.wrap&&!st&&d===yd('fa',26))beacons.push({kind:'wrap',wx:x+0.82,wy:y+0.15,cutX:x+0.5,cutY:y+0.45});
return {y:y+0.95,sil:{c:sp.c,bx,by,ox:sp.ox,oy:sp.oy,flip:sp.flip},d:()=>{const b=behind(sp);if(b){ctx.globalAlpha=0.38;R.fadedTrees.push(x+','+y);}drawSp(ctx,sp,bx,by);ctx.globalAlpha=1;if(wrapDraw)wrapDraw();}};
}
if(o.t==='plant'){
const L=sim.plantLook(o,d,yr);
if(L.hidden)return {y:y,d:()=>{}};
const sp=GA.plantSprite(o,L,u,x,y);
const bx=(x+0.5)*u,by=(y+0.95)*u;
const low=PLANTS[o.k]&&PLANTS[o.k].size==='low';
const thirsty=(o.hp??100)<SURFACE_SHADER_CONFIG.thirst.hpThreshold;
const shR=low?0.26:o.k==='conifer'?0.36:o.k==='bonsai'?0.32:(o.k==='rhododendron'||o.k==='camellia'||o.k==='privet')?0.46:0.4;
const sh=L.bare?null:[x+0.5,y+(low?0.88:0.92),shR,low?0.48:0.72];
return {y:y+(low?0.5:0.95),sh,plantSh:!!sh,d:()=>{ctx.drawImage(sp.c,bx+sp.ox,by+sp.oy);if(thirsty)GA.drawTeardropBadge(ctx,bx+u*0.3,by-u*(low?0.72:1.15),u*0.78);}};
}
const sp=PA.propSprite(o.t,u,x,y);
if(sp){const bx=(x+0.5)*u,by=(y+0.9)*u;return {y:y+0.95,sil:{c:sp.c,bx,by,ox:sp.ox,oy:sp.oy,flip:sp.flip,rot:sp.rot,sx:sp.sx,sy:sp.sy},d:()=>drawSp(ctx,sp,bx,by)};}
if(PA.PROP[o.t])noteFallback(o.t);
return {y:y+0.95,d:()=>ctx.drawImage(objSprite(o,P,u),(x-0.3)*u,(y-0.6)*u)};
}
function activeOrderZones(gm){
const S=gm.S,zs=new Set();
for(const o of S.orders)if(!o.done&&o.zone)zs.add(o.zone);
if(S.wedding&&!S.wedding.setup)zs.add(S.wedding.venue==='chapel'?'chapel':S.wedding.venue==='koi'?'pinewind':'welcome');
return zs;
}
function fixedEntry(ctx,gm,f,P,u,now=0){
const sp=PA.propSprite(f.t,u,f.x,f.y);
if(f.t==='sign'){
const def=SIGNS[f.k],unread=!!(def&&def.facts.some((fid)=>!gm.S.almanac.includes(fid)));
if(unread)R.unreadSigns.push(f.k);
if(!sp&&PA.PROP[f.t])noteFallback(f.t);
return {y:f.y+0.95,d:()=>{
if(sp)drawSp(ctx,sp,(f.x+0.5)*u,(f.y+0.9)*u);
else ctx.drawImage(objSprite(f,P,u),(f.x-0.3)*u,(f.y-0.6)*u);
if(unread){
const sc=R.reduced?1:(0.94+0.08*Math.sin(now/650+f.x));
const gx=(f.x+0.84)*u,gy=(f.y-0.12)*u,r=u*0.27*sc;
ctx.save();
ctx.fillStyle='#1f3326';ctx.strokeStyle='#f2efe4';ctx.lineWidth=Math.max(1.2,u*0.03);
ctx.beginPath();ctx.arc(gx,gy,r*0.96,0,7);ctx.fill();ctx.stroke();
ctx.fillStyle='#f4c542';
ctx.beginPath();ctx.moveTo(gx,gy-r*0.76);ctx.lineTo(gx+r*0.38,gy-r*0.24);ctx.lineTo(gx+r*0.76,gy);ctx.lineTo(gx+r*0.38,gy+r*0.24);ctx.lineTo(gx,gy+r*0.76);ctx.lineTo(gx-r*0.38,gy+r*0.24);ctx.lineTo(gx-r*0.76,gy);ctx.lineTo(gx-r*0.38,gy-r*0.24);ctx.closePath();ctx.fill();
ctx.restore();
}
}};
}
if(sp){const bx=(f.x+0.5)*u,by=(f.y+0.9)*u;return {y:f.y+0.95,d:()=>drawSp(ctx,sp,bx,by)};}
if(PA.PROP[f.t])noteFallback(f.t);
if(f.t==='fingerpost'){
const oz=activeOrderZones(gm);
const match=(f.blades||[]).find((b)=>b.z&&b.z.some((z)=>oz.has(z)));
return {y:f.y+0.95,sh:[f.x+0.5,f.y+0.93,0.24,0.7],d:()=>{
ctx.drawImage(objSprite(f,P,u),(f.x-0.3)*u,(f.y-0.6)*u);
if(match){
const dir=(match.dir==='right'||match.dir==='ur'||match.dir==='dr')?1:-1;
const px=(f.x+0.5+dir*0.56)*u,py=(f.y-0.18)*u,r=u*0.16;
ctx.save();ctx.fillStyle='#1f3326';ctx.strokeStyle='#f2efe4';ctx.lineWidth=Math.max(1.2,u*0.032);
ctx.beginPath();ctx.arc(px,py,r*1.15,0,7);ctx.fill();ctx.stroke();
ctx.fillStyle='#f4c542';ctx.beginPath();ctx.moveTo(px+dir*r*0.72,py);ctx.lineTo(px-dir*r*0.42,py-r*0.6);ctx.lineTo(px-dir*r*0.12,py);ctx.lineTo(px-dir*r*0.42,py+r*0.6);ctx.closePath();ctx.fill();
ctx.restore();
}
}};
}
return {y:f.y+(f.t==='venue'||f.t==='acoustic'?0.1:f.t==='pergola'?1.05:0.95),d:()=>ctx.drawImage(objSprite(f,P,u),(f.x-0.3)*u,(f.y-0.6)*u)};
}
export const WEDDING_CAST=[
['wed-bride',0.16,0.86,'right','#f6f2e8','#ece6d8','#4a3220',1,1],['wed-groom',0.84,0.86,'left','#2b2d34','#202228','#2a221c',2,0],
['wed-g0',-1.03,1.56,'up','#6e8c72','#3a423e','#3b2a1c',0,1],['wed-g1',-0.43,1.56,'up','#364c6e','#263042','#5a422c',2,0],
['wed-g2',1.43,1.56,'up','#c87a8c','#5a3e48','#261e1a',3,1],['wed-g3',2.03,1.56,'up','#4a4258','#2a2634','#8a8078',1,0,1],
['wed-g4',-1.03,2.28,'up','#8a4a62','#3a2a32','#a87a42',1,1],['wed-g5',-0.43,2.28,'up','#485c4e','#2c3430','#2a2420',4,0],
['wed-g6',1.43,2.28,'up','#5e7e98','#364454','#c8a264',0,1],['wed-g7',2.03,2.28,'up','#7a5a44','#3a3028','#3b2a1c',2,0],
].map(([id,ox,oy,face,shirt,pants,hair,skin,dress,gl])=>({id,ox,oy,face,look:{shirt,pants,hair,skin,hat:'none',dress:!!dress,...(gl?{glasses:true}:{})}}));
function weddingSetup(ctx,f,u,live=false,now=0){
ctx.save();ctx.translate(f.x*u,f.y*u);ctx.scale(u,u);
const fr=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
fr(0.19,0.38,0.68,2.15,'rgba(24,20,14,0.18)');fr(0.16,0.35,0.68,2.15,'#f6f1e4');
fr(0.21,0.35,0.04,2.15,'#d4af5e');fr(0.75,0.35,0.04,2.15,'#d4af5e');
ctx.strokeStyle='rgba(180,164,132,0.35)';ctx.lineWidth=Math.max(1/u,0.015);
for(let i=1;i<9;i++){const y=0.35+2.15*i/9;ctx.beginPath();ctx.moveTo(0.25,y);ctx.lineTo(0.75,y);ctx.stroke();}
for(let i=0;i<8;i++){ctx.fillStyle=i%2?'#f2b8c4':'#fffaf2';ctx.beginPath();ctx.ellipse(0.3+((i*0.29)%0.6)*0.68,0.35+(0.12+i*0.11)*2.15,0.045,0.03,i,0,7);ctx.fill();}
for(let r=0;r<2;r++)for(const ox of [-1.18,-0.58,1.28,1.88]){const cy=1.52+r*0.72;fr(ox,cy-0.3,0.3,0.3,'#f4f0ea');fr(ox,cy-0.42,0.3,0.12,'#c8c0b0');}
ctx.strokeStyle='#f4f0ea';ctx.lineWidth=0.1;ctx.beginPath();ctx.moveTo(-0.22,0.72);ctx.lineTo(-0.22,0.12);ctx.arc(0.5,0.12,0.72,Math.PI,0);ctx.lineTo(1.22,0.72);ctx.stroke();
for(let i=0;i<7;i++){const a=Math.PI+i/6*Math.PI;ctx.fillStyle=i%2?'#f2c4cc':'#fff';ctx.beginPath();ctx.arc(0.5+Math.cos(a)*0.72,0.12+Math.sin(a)*0.72,0.1,0,7);ctx.fill();}
if(live&&!R.reduced)for(let i=0;i<6;i++){const ph=(now/2200+i*0.17)%1,px=0.05+((i*0.21+Math.sin(ph*6+i)*0.08)%0.9),py=-0.15+ph*0.95;ctx.fillStyle=i%2?'rgba(242,164,184,0.82)':'rgba(255,250,240,0.85)';ctx.beginPath();ctx.ellipse(px,py,0.04,0.025,ph*4+i,0,7);ctx.fill();}
ctx.restore();
}
const pfAnim=new Map();
const easeOutBack=(t)=>{const c1=1.70158,c3=c1+1;return 1+c3*(t-1)**3+c1*(t-1)**2;};
export function peafowlPose(b,now,reduced=R.reduced){
const male=b.sex==='m',dir=b.face==='left'?-1:1;
let st=pfAnim.get(b.id);
if(!st){st={x:b.x,y:b.y,dist:0,mode:b.mode,modeT:b.mode==='fan'?now-450:now,shy:!!b.shy,shyT:b.shy?now:-1e9};pfAnim.set(b.id,st);}
else {
const d=Math.hypot(b.x-st.x,b.y-st.y);if(d>1e-4&&d<4)st.dist+=d;
st.x=b.x;st.y=b.y;
if(b.mode!==st.mode){st.mode=b.mode;st.modeT=now;}
if(b.shy&&!st.shy)st.shyT=now;
st.shy=!!b.shy;
}
if(b.mode==='roost'){
const br=reduced?0:Math.sin(now/668+(male?0:1.9))*0.022;
return {dy:0,rot:0,sx:1.06+br,sy:0.86-br,useFan:false};
}
if(reduced)return {dy:0,rot:0,sx:1,sy:1,useFan:male&&b.mode==='fan'};
const el=Math.max(0,now-st.modeT);
let dy=0,rot=0,sx=1,sy=1,useFan=false;
if(male&&b.mode==='fan'){
if(el<180){const t=el/180;sx=1+0.08*t;sy=1-0.1*t;}
else if(el<440){useFan=true;const sc=0.72+0.28*easeOutBack((el-180)/260);sx=sc;sy=sc;}
else {useFan=true;const sh=Math.sin(now*0.0377);rot=sh*0.026;sx=1+sh*0.015;sy=1/sx;}
}else if(b.mode==='walk'||b.mode==='toRoost'){
const ph=st.dist*11+now/170,s=Math.sin(ph),a=Math.abs(s);
dy=a*(male?0.045:0.035);rot=s*(male?0.052:0.035)*dir;sx=1-a*0.024;sy=1/sx;
}else {
const c=el%1200;
if(c<140){const q=(c/140)**2;rot=0.384*q*dir;sx=1+0.04*q;sy=1/sx;}
else if(c<360){const tw=Math.sin(((c-140)/220)*Math.PI*2);rot=(0.35+0.055*tw)*dir;sx=1.04;sy=1/sx;}
else if(c<580){const r=1-(1-(c-360)/220)**3;rot=0.384*(1-r)*dir;sx=1+0.04*(1-r);sy=1/sx;}
else {const br=Math.sin(now/520+(male?0:1.5))*0.012;sx=1+br;sy=1/sx;}
}
if(!male&&now-st.shyT>=0&&now-st.shyT<220){
const ht=(now-st.shyT)/220;
dy+=4*ht*(1-ht)*0.16;sx=0.9+0.18*ht;sy=1.12-0.2*ht;
}
return {dy,rot,sx,sy,useFan};
}
export function dogPose(v,now,reduced=R.reduced){
const walk=!!v.moving&&!reduced,ph=now/85+(v.id||0)*1.7;
return {walk,stride:walk?Math.sin(ph):0,bob:walk?Math.abs(Math.cos(ph))*0.028:0,wag:reduced?0:Math.sin(now/(walk?95:32)+(v.id||0)*2.1)*(walk?0.25:0.48),paws:4};
}
const DOG_COATS=[['#966034','#d9ba92','#6e4320','#c44a3f'],['#e2c896','#f4e6c6','#b89862','#3d6e4a'],['#5c4536','#9a7a5c','#423024','#d8a63c']];
function dog(ctx,v,u,now){
const dir=v.face==='left'?-1:1,dx=v.face==='left'?0.56:v.face==='right'?-0.56:0.48,x=(v.x+dx)*u,y=(v.y+0.04)*u;
const P=dogPose(v,now,R.reduced),bob=P.bob*u,st=P.stride*u*0.055,[coat,muz,ear,col]=DOG_COATS[v.id%3],edge='#423124',lw=Math.max(1,u*0.018);
const el=(a,b,rx,ry,f,s,r=0,w=lw)=>{ctx.beginPath();ctx.ellipse(a,b,rx,ry,r,0,7);if(f){ctx.fillStyle=f;ctx.fill();}if(s){ctx.strokeStyle=s;ctx.lineWidth=w;ctx.stroke();}};
ctx.save();ctx.lineCap='round';
el(x,y-u*0.01,u*0.21,u*0.06,'rgba(18,22,16,0.22)');
const hx=(v.x+(v.face==='left'?-0.14:0.14))*u,hy=(v.y-0.6)*u,cx=x+dir*u*0.12,cy=y-u*0.22-bob;
ctx.strokeStyle='#6a472c';ctx.lineWidth=lw;ctx.beginPath();ctx.moveTo(hx,hy);ctx.quadraticCurveTo((hx+cx)*0.5,Math.max(hy,cy)+u*0.15,cx,cy);ctx.stroke();
ctx.strokeStyle=coat;ctx.lineWidth=Math.max(1.5,u*0.036);ctx.beginPath();ctx.moveTo(x-dir*u*0.16,y-u*0.21-bob);ctx.quadraticCurveTo(x-dir*u*0.24,y-u*(0.28+P.wag*0.04)-bob,x-dir*u*0.28,y-u*(0.31+P.wag*0.08)-bob);ctx.stroke();
for(const[ox,s,far] of [[-0.13,-st,1],[0.09,st,1],[-0.09,st,0],[0.13,-st,0]]){
const lx=x+dir*ox*u+s,lift=P.walk?Math.max(0,s*0.35):0;
ctx.strokeStyle=far?ear:coat;ctx.lineWidth=Math.max(1.5,u*0.044);ctx.beginPath();ctx.moveTo(x+dir*ox*u,y-u*0.13-bob);ctx.lineTo(lx,y-u*0.025-lift);ctx.stroke();
el(lx+dir*u*0.012,y-u*0.018-lift,u*0.034,u*0.02,far?ear:muz,edge,0,lw*0.75);
}
el(x,y-u*0.19-bob,u*0.185,u*0.098,coat,edge);el(x-dir*u*0.03,y-u*0.23-bob,u*0.11,u*0.042,rgba('#fff4dc',0.22));
ctx.strokeStyle=col;ctx.lineWidth=Math.max(1.5,u*0.032);ctx.beginPath();ctx.moveTo(x+dir*u*0.09,y-u*0.25-bob);ctx.lineTo(x+dir*u*0.13,y-u*0.17-bob);ctx.stroke();
const hdx=x+dir*u*0.165,hdy=y-u*0.285-bob;
el(hdx+dir*u*0.01,hdy-u*0.065,u*0.032,u*0.052,ear,edge,dir*0.25,lw*0.8);
el(hdx,hdy,u*0.082,u*0.082,coat,edge);el(hdx+dir*u*0.072,hdy+u*0.02,u*0.056,u*0.038,muz,edge);
el(hdx+dir*u*0.115,hdy+u*0.01,u*0.02,u*0.02,edge);el(hdx+dir*u*0.036,hdy-u*0.018,u*0.015,u*0.015,edge);
el(hdx-dir*u*0.042,hdy+u*0.015,u*0.034,u*0.062,ear,edge,-dir*0.2,lw*0.8);
ctx.restore();
}
let pre=null;
function prefetch(gm,P,sx0,sy0,sx1,sy1){
if(R.bakedFrame===R.frames||R.frames%3)return;
const m=6,out=[];
for(let cy=Math.max(0,Math.floor((sy0-m)/CHUNK));cy<=Math.min(Math.floor((H-1)/CHUNK),Math.floor((sy1+m)/CHUNK));cy++)
for(let cx=Math.max(0,Math.floor((sx0-m)/CHUNK));cx<=Math.min(Math.floor((W-1)/CHUNK),Math.floor((sx1+m)/CHUNK));cx++)out.push([cx,cy]);
if(out.length>CHUNK_CACHE)return;
const k0=R.chunkBakes;
for(const[cx,cy] of out){const c=chunkCanvas(gm,cx,cy,P);if(R.chunkBakes!==k0){if(!pre){pre=document.createElement('canvas');pre.width=pre.height=1;}pre.getContext('2d').drawImage(c,0,0,1,1);return;}}
}
function drawUtilityCart(ctx,pl,tier,u,back,bob=0){
const cx=pl.x*u,cy=pl.y*u+bob,f=pl.face||'down',side=f==='left'||f==='right',dir=f==='left'?-1:1,t3=tier>=3;
const iv='#efe8d6',hi='#f8f4e8',fg=t3?'#274d34':'#2f563a',fl=t3?'#346444':'#3d6a49',cd='#9c7848',lw=Math.max(1,u*0.026);
const rp=(x,y,w,h,r,c)=>{ctx.fillStyle=c;rpill(ctx,x,y,w,h,r);ctx.fill();ctx.stroke();};
const fr=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
const wh=(wx,wy,rx,ry)=>{ctx.fillStyle='#3a3834';ctx.beginPath();ctx.ellipse(wx,wy,rx,ry,0,0,7);ctx.fill();ctx.stroke();ctx.fillStyle='#cfc7b4';ctx.beginPath();ctx.ellipse(wx,wy,rx*0.42,ry*0.42,0,0,7);ctx.fill();};
ctx.save();ctx.strokeStyle='#3a2a20';ctx.lineWidth=lw;
if(side){
const w=u*1.24,x0=cx-w/2,y0=cy-u*0.44;
if(back){
wh(cx-dir*u*0.36,cy-u*0.09,u*0.12,u*0.09);wh(cx+dir*u*0.36,cy-u*0.09,u*0.12,u*0.09);
const bx=dir>0?x0:cx+u*0.04;
rp(bx,y0-u*0.06,u*0.58,u*0.34,u*0.06,fg);fr(bx+u*0.05,y0-u*0.02,u*0.48,u*0.08,cd);
rp(cx-dir*u*0.12-u*0.07,y0-u*0.24,u*0.14,u*0.36,u*0.04,iv);
}else {
rp(x0+u*0.02,cy-u*0.35,w-u*0.04,u*0.25,u*0.07,iv);fr(x0+u*0.1,cy-u*0.33,w-u*0.2,u*0.05,hi);
rp(x0+u*0.04,cy-u*0.2,w-u*0.08,u*0.11,u*0.04,fl);if(t3)fr(x0+u*0.12,cy-u*0.17,w-u*0.24,u*0.04,'#e0b048');
ctx.fillStyle='#ffe498';ctx.beginPath();ctx.ellipse(cx+dir*(w*0.5-u*0.05),cy-u*0.27,u*0.045,u*0.055,0,0,7);ctx.fill();ctx.stroke();
ctx.fillStyle='#c84a42';ctx.beginPath();ctx.ellipse(cx-dir*(w*0.5-u*0.05),cy-u*0.27,u*0.035,u*0.045,0,0,7);ctx.fill();
ctx.lineWidth=Math.max(1.5,u*0.032);ctx.beginPath();ctx.moveTo(cx+dir*u*0.28,cy-u*0.34);ctx.lineTo(cx+dir*u*0.18,cy-u*0.54);ctx.stroke();
ctx.beginPath();ctx.ellipse(cx+dir*u*0.16,cy-u*0.55,u*0.07,u*0.035,dir*0.4,0,7);ctx.stroke();
ctx.lineWidth=lw;wh(cx-dir*u*0.34,cy-u*0.05,u*0.12,u*0.09);wh(cx+dir*u*0.34,cy-u*0.05,u*0.12,u*0.09);
}
}else {
const w=u*0.92,x0=cx-w/2,dn=f==='down';
if(back){
wh(x0+u*0.1,cy-u*(dn?0.18:0.22),u*0.09,u*(dn?0.11:0.1));wh(x0+w-u*0.1,cy-u*(dn?0.18:0.22),u*0.09,u*(dn?0.11:0.1));
rp(x0+u*0.04,cy-u*(dn?0.64:0.58),w-u*0.08,u*(dn?0.36:0.24),u*0.07,dn?fg:iv);
if(dn)fr(x0+u*0.12,cy-u*0.6,w-u*0.24,u*0.07,cd);
}else if(dn){
rp(x0,cy-u*0.36,w,u*0.28,u*0.08,iv);fr(x0+u*0.08,cy-u*0.34,w-u*0.16,u*0.05,hi);
rp(x0+u*0.06,cy-u*0.2,w-u*0.12,u*0.12,u*0.04,fl);if(t3)fr(x0+u*0.18,cy-u*0.16,w-u*0.36,u*0.045,'#e0b048');
for(const lx of [x0+u*0.14,x0+w-u*0.14]){ctx.fillStyle='#ffe498';ctx.beginPath();ctx.arc(lx,cy-u*0.26,u*0.055,0,7);ctx.fill();ctx.stroke();}
ctx.lineWidth=Math.max(1.5,u*0.03);ctx.beginPath();ctx.ellipse(cx,cy-u*0.44,u*0.1,u*0.045,0,0,7);ctx.stroke();
ctx.lineWidth=lw;wh(x0+u*0.09,cy-u*0.07,u*0.09,u*0.1);wh(x0+w-u*0.09,cy-u*0.07,u*0.09,u*0.1);
}else {
rp(x0,cy-u*0.4,w,u*0.32,u*0.07,fg);fr(x0+u*0.03,cy-u*0.38,u*0.09,u*0.24,iv);fr(x0+w-u*0.12,cy-u*0.38,u*0.09,u*0.24,iv);
fr(x0+u*0.14,cy-u*0.36,w-u*0.28,u*0.08,cd);fr(x0+u*0.14,cy-u*0.25,w-u*0.28,u*0.07,cd);
if(t3)fr(x0+u*0.22,cy-u*0.15,w-u*0.44,u*0.045,'#e0b048');
for(const lx of [x0+u*0.13,x0+w-u*0.13]){ctx.fillStyle='#c84a42';ctx.beginPath();ctx.arc(lx,cy-u*0.18,u*0.048,0,7);ctx.fill();ctx.stroke();}
wh(x0+u*0.09,cy-u*0.07,u*0.09,u*0.1);wh(x0+w-u*0.09,cy-u*0.07,u*0.09,u*0.1);
}
}
ctx.restore();
}
export const TOOL_ARCHETYPE={rake:'sweep',mower:'sweep',grabber:'jab',trowel:'jab',can:'pour',reel:'pour',saw:'chop',pruners:'chop'};
export function toolSwingPose(id,face,since,u){
const arch=TOOL_ARCHETYPE[id];if(!arch)return null;
const t=Math.min(1,Math.max(0,since/260)),e=1-(1-t)**3,side=face==='left'?-1:1;
const fx=face==='left'?-1:face==='right'?1:0,fy=face==='up'?-1:face==='down'?1:0;
const alpha=Math.min(1,(1-t)*4),s=u*0.62,up=face==='up'?-0.08:0;
let ox=0,oy=-0.62+up,a=0,px=-0.22,py=-0.76;
if(arch==='sweep'){
ox=(face==='left'?-0.22:face==='right'?0.22:0.16)+(id==='mower'?fx*0.26*e:side*(e-0.38)*0.24);
oy=-0.36+up+(id==='mower'?fy*0.18*e:Math.sin(e*Math.PI)*0.07);
a=(id==='mower'?0.16*Math.sin(e*Math.PI):(-0.9+e*1.7))*side;px=-0.25;py=-0.72;
}else if(arch==='jab'){
const poke=Math.sin(Math.min(1,t*1.35)*Math.PI);
ox=(face==='left'?-0.3:face==='right'?0.3:0.2)+fx*(id==='grabber'?0.32:0.24)*poke;
oy=-0.64+up+fy*0.2*poke+(id==='trowel'?0.14*poke:0);
a=(id==='grabber'?0.22+0.32*poke:0.32+0.52*poke)*side;px=-0.22;py=-0.7;
}else if(arch==='pour'){
ox=(face==='left'?-0.24:face==='right'?0.24:0.2)+fx*0.2*e;
oy=-0.6+up+fy*0.12*e;
a=(id==='can'?(-0.35+1.07*e):(0.18+Math.sin(e*Math.PI*2)*0.48))*side;px=-0.35;py=-0.65;
}else {
ox=(face==='left'?-0.38:face==='right'?0.38:0.34)+(id==='pruners'?fx*0.2*e:side*0.1*e);
oy=-0.64+up+(id==='pruners'?fy*0.12*e:0.08*e);
a=(id==='saw'?(-1.1+1.68*e):(-0.52+1.06*e))*side;
}
return {arch,ox,oy,a,side,s,px,py,alpha};
}
function toolSwing(ctx,S,pl,since,u){
const it=sim.selected(S);if(!it||!ITEMS[it.id]||ITEMS[it.id].kind!=='tool')return;
const p=toolSwingPose(it.id,pl.face,since,u);if(!p)return;
ctx.save();ctx.translate(pl.x*u+p.ox*u,pl.y*u+p.oy*u);ctx.rotate(p.a);if(p.side<0)ctx.scale(-1,1);
ctx.globalAlpha=p.alpha;ctx.drawImage(iconCanvas(it.id,Math.round(p.s)),p.px*p.s,p.py*p.s,p.s,p.s);ctx.restore();
}
function buildingLabel(ctx,b,sp,u){
const a=PA.SIGN_ANCHOR[b.id]||{fx:0.5,fy:0.38,fw:0.5,fs:0.28,fg:'#f2efe4',bg:'#1f3326',border:'#c8a66a',rot:0};
const cx=sp.x+sp.w*a.fx,cy=sp.y+sp.h*a.fy,mw=Math.max(u*0.85,sp.w*a.fw);
const fs=Math.max(8,Math.round(u*a.fs)),bh=Math.ceil(fs*(a.bg?1.5:1.35));
const c=cached(`lbl|${b.id}|${b.label}|${Math.round(mw)}|${fs}`,mw+8,bh+8,(g)=>{
const px=(mw+8)/2,py=(bh+8)/2;
g.font=`600 ${fs}px ${SIGN_FONT}`;
g.textAlign='center';g.textBaseline='middle';
const tw=g.measureText(b.label).width||1,pad=a.bg?u*0.22:u*0.08,sc=Math.min(1,(mw-pad)/tw);
if(a.bg){
const pw=Math.min(mw+2,tw*sc+pad),ph=fs*1.38;
g.fillStyle=a.bg;rpill(g,px-pw/2,py-ph/2,pw,ph,Math.max(2,ph*0.2));g.fill();
g.strokeStyle=a.border||'#c8a66a';g.lineWidth=Math.max(1,u*0.025);g.stroke();
}
g.save();g.translate(px,py);g.scale(sc,1);
if(!a.bg){g.fillStyle='rgba(255,244,218,0.42)';g.fillText(b.label,0,fs*0.05+0.8);}
g.fillStyle=a.fg;g.fillText(b.label,0,fs*0.04);
g.restore();
});
const lx=Math.round(cx-c.width/2),ly=Math.round(cy-c.height/2);
if(a.rot){ctx.save();ctx.translate(cx,cy);ctx.rotate(a.rot);ctx.drawImage(c,-c.width/2,-c.height/2);ctx.restore();}
else ctx.drawImage(c,lx,ly);
R.signs.push({id:b.id,x:lx,y:ly,w:c.width,h:c.height,bg:a.bg||null,fx:a.fx,fy:a.fy,rot:a.rot||0});
}
function sunShadow(S){
const f=Math.max(0,Math.min(1,(S.time/60-6)/14)),sx=(f-0.5)*1.8,sy=0.34+Math.abs(sx)*0.12,day=1-sim.darkness(S);
const wx=S.weather==='rain'||S.weather==='snow'||S.weather==='storm'||S.weather==='ice'?0.3:S.weather==='fog'?0.45:1;
return {sx,sy,a:0.26*day*day*wx};
}
const sils=new WeakMap();
function silhouette(c){
let s=sils.get(c);
if(!s){s=document.createElement('canvas');s.width=c.width;s.height=c.height;const g=s.getContext('2d');g.drawImage(c,0,0);g.globalCompositeOperation='source-in';g.fillStyle='#0c1410';g.fillRect(0,0,s.width,s.height);sils.set(c,s);}
return s;
}
function silShadow(ctx,it,u,sun){const m=ctx.getTransform();ctx.setTransform(1,0,-sun.sx*0.85,-sun.sy*0.85,m.e+it.bx,m.f+it.by);if(it.rot)ctx.rotate(it.rot);if(it.flip||(it.sx&&it.sx!==1)||(it.sy&&it.sy!==1))ctx.scale((it.flip?-1:1)*(it.sx||1),it.sy||1);ctx.globalAlpha=sun.a;ctx.drawImage(silhouette(it.c),it.ox,it.oy);ctx.globalAlpha=1;ctx.setTransform(m);}
function blobShadow(ctx,x,y,r,u,sun,mult=1){
const a=Math.min(0.46,sun.a*1.55*mult),sx=(x+sun.sx*0.12)*u,sy=(y-0.04)*u;
ctx.fillStyle='#0c1410';
ctx.globalAlpha=a*0.45;ctx.beginPath();ctx.ellipse(sx,sy,r*u*1.12,r*u*0.42,0,0,7);ctx.fill();
ctx.globalAlpha=a*0.72;ctx.beginPath();ctx.ellipse(sx,sy,r*u*0.86,r*u*0.31,0,0,7);ctx.fill();
ctx.globalAlpha=1;
}
function rpill(ctx,x,y,w,h,r){
const rad=Math.min(r,w*0.5,h*0.5);
ctx.beginPath();ctx.moveTo(x+rad,y);ctx.arcTo(x+w,y,x+w,y+h,rad);ctx.arcTo(x+w,y+h,x,y+h,rad);ctx.arcTo(x,y+h,x,y,rad);ctx.arcTo(x,y,x+w,y,rad);ctx.closePath();
}
function footing(ctx,b,u,snow=false){
const F=SURFACE_SHADER_CONFIG.footing,rgb=snow?'28,38,52':'16,20,14',baseA=snow?F.snowAlpha:F.alpha;
ctx.save();
if(F.circular.includes(b.id)){
const cx=(b.x+b.w*0.5)*u,cy=(b.y+b.h-0.34)*u,rx=Math.max(u*0.42,b.w*0.42*u),ry=Math.min(b.h*0.24,b.id==='carillon'?0.38:0.66)*u;
ctx.translate(cx,cy);ctx.scale(1,ry/rx);
const gr=ctx.createRadialGradient(0,0,rx*0.16,0,0,rx);
gr.addColorStop(0,`rgba(${rgb},${(baseA * 1.05).toFixed(3)})`);gr.addColorStop(0.58,`rgba(${rgb},${(baseA * 0.46).toFixed(3)})`);gr.addColorStop(1,`rgba(${rgb},0)`);
ctx.fillStyle=gr;ctx.beginPath();ctx.arc(0,0,rx,0,7);ctx.fill();
}else for(let i=0;i<3;i++){
const ix=(0.12+i*0.09)*u,fw=Math.max(u*0.4,b.w*u-ix*2),fh=Math.max(u*0.24,(0.62-i*0.12)*u);
ctx.fillStyle=`rgba(${rgb},${(baseA * (0.28 + i * 0.08)).toFixed(3)})`;
rpill(ctx,b.x*u+ix,(b.y+b.h-0.5+i*0.05)*u,fw,fh,fh*0.48);ctx.fill();
}
if(F.doorMats&&F.doorMats.includes(b.id)&&b.door){
const dfx={barn:0.5,greenhouse:0.5,welcome:0.5,storage:0.41,cafe:0.38}[b.id]??0.5;
const mw=(b.id==='barn'||b.id==='storage'?1.78:1.38)*u,mh=u*0.66,x0=(b.x+b.w*dfx)*u-mw/2,my=(b.y+b.h-0.06)*u;
ctx.fillStyle=`rgba(${rgb},${(snow ? 0.14 : 0.24).toFixed(2)})`;rpill(ctx,x0-u*0.04,my+u*0.04,mw+u*0.08,mh+u*0.04,u*0.12);ctx.fill();
ctx.fillStyle=snow?'#cbc4b6':'#c4ba9e';rpill(ctx,x0,my,mw,mh,u*0.1);ctx.fill();
for(const[sx,sy,sw,sh,col] of [[0.04,0.08,0.44,0.4,'#d6ceb8'],[0.51,0.08,0.45,0.38,'#c8bea4'],[0.04,0.52,0.32,0.4,'#bfb49a'],[0.39,0.5,0.57,0.42,'#d2c9b2']]){
ctx.fillStyle=col;rpill(ctx,x0+mw*sx,my+mh*sy,mw*sw,mh*sh,u*0.05);ctx.fill();
ctx.fillStyle='rgba(248,244,232,0.34)';ctx.fillRect(x0+mw*sx+u*0.03,my+mh*sy+u*0.02,mw*sw-u*0.06,Math.max(1,u*0.025));
}
ctx.strokeStyle=rgba(SURFACE_SHADER_CONFIG.flora.contour,0.28);ctx.lineWidth=Math.max(1,u*0.02);rpill(ctx,x0,my,mw,mh,u*0.1);ctx.stroke();
}
ctx.restore();
}
function tileOverlay(g,v,x,y,u,at,gm){
const px=x*u,py=y*u,gl=rgba(SURFACE_SHADER_CONFIG.flora.contour,SURFACE_SHADER_CONFIG.flora.contourAlpha);
const fr=(a,b,w,h,c)=>{g.fillStyle=c;g.fillRect(a,b,w,h);};
if(v===G.RAIL){
const h=at(x-1,y)===G.RAIL||at(x+1,y)===G.RAIL;
for(let i=0;i<3;i++){const c=i%2?'#543c29':'#4a3424';h?fr(px+(i+0.15)*u/3,py+u*0.3,u*0.1,u*0.4,c):fr(px+u*0.3,py+(i+0.15)*u/3,u*0.4,u*0.1,c);}
if(h){fr(px,py+u*0.38,u,u*0.05,'#aeb4bc');fr(px,py+u*0.58,u,u*0.05,'#aeb4bc');fr(px,py+u*0.38,u,Math.max(1,u*0.018),'#e0e4ea');}
else {fr(px+u*0.38,py,u*0.05,u,'#aeb4bc');fr(px+u*0.58,py,u*0.05,u,'#aeb4bc');fr(px+u*0.38,py,Math.max(1,u*0.018),u,'#e0e4ea');}
return;
}
const bw=v===G.BOARDWALK,pw=v===G.BRIDGE&&gm.world.zoneId(x,y)==='pinewind',fm=pw&&y<=61&&x<=71,cl=pw&&y>=70,sr=pw&&!fm&&!cl,st=fm||cl;
const op=(nx,ny)=>{const ng=at(nx,ny);return ng!==v&&(bw||ng===G.STREAM||ng===G.POND||ng===G.WATER||ng===G.DEEP||ng===G.GORGE);};
const openN=op(x,y-1),openS=op(x,y+1),openW=!bw&&op(x-1,y),openE=!bw&&op(x+1,y);
if(openS){
const shH=u*(bw?0.62:0.34),gr=g.createLinearGradient(px,py+u*0.92,px,py+u+shH);
gr.addColorStop(0,bw?'rgba(6,8,6,0.58)':'rgba(14,22,26,0.42)');gr.addColorStop(0.55,bw?'rgba(8,10,8,0.28)':'rgba(14,22,26,0.16)');gr.addColorStop(1,'rgba(8,10,8,0)');
fr(px,py+u*0.92,u,shH+u*0.08,gr);
if(bw&&x%3===1){
g.fillStyle='#6f6a60';g.beginPath();g.moveTo(px+u*0.28,py+u*1.1);g.lineTo(px+u*0.72,py+u*1.1);g.lineTo(px+u*0.64,py+u*1.46);g.lineTo(px+u*0.36,py+u*1.46);g.closePath();g.fill();
fr(px+u*0.3,py+u*1.1,u*0.14,u*0.34,'#9a9386');
fr(px+u*0.18,py+u,u*0.64,u*0.12,'#8d8679');fr(px+u*0.18,py+u,u*0.64,Math.max(1.5,u*0.045),'#d4ccb8');fr(px+u*0.2,py+u*1.11,u*0.6,Math.max(1,u*0.035),'#3c3832');
}
else if(fm){g.fillStyle='rgba(18,30,36,0.34)';g.beginPath();g.arc(px+u*0.5,py+u*1.02,u*0.34,0,Math.PI);g.fill();g.strokeStyle='rgba(218,228,224,0.35)';g.lineWidth=Math.max(1,u*0.03);g.beginPath();g.arc(px+u*0.5,py+u*1.02,u*0.22,0.15,Math.PI-0.15);g.stroke();}
else if(cl){g.fillStyle='rgba(20,34,40,0.32)';g.beginPath();g.arc(px+u*0.5,py+u*1.03,u*0.36,0,Math.PI);g.fill();g.strokeStyle='rgba(232,240,244,0.5)';g.lineWidth=Math.max(1,u*0.032);g.beginPath();g.arc(px+u*0.5,py+u*1.03,u*0.24,0.18,Math.PI-0.18);g.stroke();}
}
if(sr){for(const[ok,rx] of [[openW,px-u*0.26],[openE,px+u*1.02]])if(ok){g.fillStyle='rgba(128,58,32,0.3)';g.fillRect(rx,py+u*0.16,u*0.24,u*0.68);g.strokeStyle='rgba(236,196,142,0.48)';g.lineWidth=Math.max(1,u*0.028);g.beginPath();g.moveTo(rx+u*0.04,py+u*0.36);g.lineTo(rx+u*0.2,py+u*0.36);g.moveTo(rx+u*0.06,py+u*0.64);g.lineTo(rx+u*0.18,py+u*0.64);g.stroke();}}
if(st){
fr(px,py,u,u,cl?'#d2ccc0':'#b7ae9c');
const ag=g.createLinearGradient(px,py,px+u,py+u);ag.addColorStop(0,rgba('#f4efe2',cl?0.32:0.24));ag.addColorStop(0.5,rgba('#ffffff',0.04));ag.addColorStop(1,rgba('#423124',cl?0.14:0.2));fr(px,py,u,u,ag);
g.strokeStyle=gl;g.lineWidth=Math.max(1,u*0.02);
for(let r=0;r<2;r++){const ry=py+r*u*0.5,off=r?0.35:0;g.strokeRect(px+0.5,ry+0.5,u*(0.5+off*0.25),u*0.48);g.strokeRect(px+u*(0.5+off*0.25),ry+0.5,u*(0.5-off*0.25),u*0.48);fr(px+u*0.04,ry+u*0.03,u*0.42,Math.max(1,u*0.02),rgba('#f4efe2',0.22));}
}else {
const deck=bw?'#a68259':sr?'#b07b4a':'#9c754b',vert=!bw&&(at(x,y-1)===v||at(x,y+1)===v||sr),np=7;
for(let i=0;i<np;i++){
const col=shade(deck,(noise(x,y,210+i)-0.5)*0.13),p0=i*u/np,pw2=u/np+0.5;
if(vert){fr(px,py+p0,u,pw2,col);fr(px,py+p0,u,Math.max(1,u*0.016),rgba('#f2d8b2',0.22));fr(px,py+p0+pw2-1,u,Math.max(1,u*0.02),gl);}
else {fr(px+p0,py,pw2,u,col);fr(px+p0,py,Math.max(1,u*0.016),u,rgba('#f2d8b2',0.2));fr(px+p0+pw2-1,py,Math.max(1,u*0.02),u,gl);}
}
}
const railH=(ry,top)=>{
const rw=u*0.12;
if(st){
const arch=cl?u*0.09:u*0.05;
g.fillStyle=cl?'#b2aaa0':'#8f8676';g.beginPath();g.moveTo(px,ry+rw);g.quadraticCurveTo(px+u*0.5,ry-arch,px+u,ry+rw);g.lineTo(px+u,ry+rw+u*0.05);g.lineTo(px,ry+rw+u*0.05);g.closePath();g.fill();
g.strokeStyle=cl?'#f0ebe0':'#d6cfc0';g.lineWidth=Math.max(1.5,u*0.038);g.beginPath();g.moveTo(px,ry+rw*0.5);g.quadraticCurveTo(px+u*0.5,ry-arch,px+u,ry+rw*0.5);g.stroke();
if(cl)for(const cx of [px+u*0.1,px+u*0.9]){g.fillStyle='#e6e0d2';g.beginPath();g.arc(cx,ry+rw*0.55,u*0.07,0,7);g.fill();}
fr(px,ry+rw,u,u*0.035,rgba('#423124',0.34));
}else if(sr){
g.fillStyle='#8f4428';g.beginPath();g.moveTo(px,ry+rw);g.quadraticCurveTo(px+u*0.5,ry-u*0.06,px+u,ry+rw);g.lineTo(px+u,ry+rw+u*0.04);g.lineTo(px,ry+rw+u*0.04);g.closePath();g.fill();
g.strokeStyle='#e2b87e';g.lineWidth=Math.max(1.5,u*0.038);g.beginPath();g.moveTo(px,ry+rw*0.5);g.quadraticCurveTo(px+u*0.5,ry-u*0.06,px+u,ry+rw*0.5);g.stroke();
}else {
fr(px,ry,u,rw,bw?'#5c646a':'#5e4128');fr(px,ry,u,Math.max(1.5,u*0.04),'#c9a67a');fr(px,ry+rw-Math.max(1,u*0.025),u,Math.max(1,u*0.025),rgba('#423124',0.42));
if(bw)for(const ox of [0.16,0.5,0.84])fr(px+ox*u-u*0.025,ry+(top?rw:-u*0.04),u*0.05,u*0.07,'#4e555a');
}
};
const railV=(rx,left)=>{
const rw=u*0.11;
if(sr){
const dir=left?-1:1;
g.fillStyle='#8f4428';g.beginPath();g.moveTo(rx,py);g.quadraticCurveTo(rx+dir*u*0.07,py+u*0.5,rx,py+u);g.lineTo(rx+rw,py+u);g.quadraticCurveTo(rx+rw+dir*u*0.07,py+u*0.5,rx+rw,py);g.closePath();g.fill();
g.strokeStyle='#e2b87e';g.lineWidth=Math.max(1.5,u*0.036);g.beginPath();g.moveTo(rx+rw*0.45,py);g.quadraticCurveTo(rx+rw*0.45+dir*u*0.07,py+u*0.5,rx+rw*0.45,py+u);g.stroke();
for(const cy of [py+u*0.12,py+u*0.88]){fr(rx-u*0.02,cy-u*0.05,rw+u*0.04,u*0.1,'#6e341e');fr(rx,cy-u*0.04,rw*0.5,u*0.08,'#e2b87e');}
return;
}
fr(rx,py,rw,u,st?(cl?'#b2aaa0':'#8f8676'):'#5e4128');fr(rx,py,Math.max(1.5,u*0.036),u,st?(cl?'#f0ebe0':'#d6cfc0'):'#c9a67a');fr(rx+rw-Math.max(1,u*0.022),py,Math.max(1,u*0.022),u,rgba('#423124',st?0.32:0.4));
};
if(openN)railH(py,true);if(openS)railH(py+u*0.88,false);if(openW)railV(px,true);if(openE)railV(px+u*0.89,false);
}
function envVignettes(g,cx,cy,u,snow){
const x0=cx*CHUNK,y0=cy*CHUNK,hit=(ax,ay,bx,by)=>bx>=x0-1&&ax<=x0+CHUNK+1&&by>=y0-1&&ay<=y0+CHUNK+1;
const gl=rgba(SURFACE_SHADER_CONFIG.flora.contour,0.3),lw=Math.max(1/u,0.02);
const fr=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
const rail=(ax,ay,bx,by)=>{
const v=ax===bx,n=Math.max(1,Math.round(Math.hypot(bx-ax,by-ay)));
g.strokeStyle='#6c4b2e';g.lineWidth=Math.max(2/u,0.09);g.lineCap='round';
for(const o of [-0.08,0.04]){g.beginPath();g.moveTo(ax+(v?o:0),ay+(v?0:o));g.lineTo(bx+(v?o:0),by+(v?0:o));g.stroke();}
g.strokeStyle='#a47d52';g.lineWidth=Math.max(1/u,0.032);g.beginPath();g.moveTo(ax,ay-0.09);g.lineTo(bx,by-0.09);g.stroke();
for(let i=0;i<=n;i++){const px=ax+(bx-ax)*i/n,py=ay+(by-ay)*i/n;fr(px-0.07,py-0.24,0.14,0.34,'#5a3d24');fr(px-0.07,py-0.24,0.05,0.32,'#8b6440');}
};
g.save();g.scale(u,u);
if(hit(78,56,118,75)){
const ruts=[[103.5,67.5],[92.5,67.5],[84.5,63.5],[79.5,57.5]];
g.lineCap=g.lineJoin='round';
for(const[oy,c,w] of [[-0.22,'rgba(66,49,36,0.17)',0.12],[0.22,'rgba(66,49,36,0.17)',0.12],[0,'rgba(226,216,196,0.16)',0.16]]){
g.strokeStyle=c;g.lineWidth=w;g.beginPath();ruts.forEach(([x,y],i)=>(i?g.lineTo(x,y+oy):g.moveTo(x,y+oy)));g.stroke();
}
for(const s of [[102.1,59.15,105,59.15],[108.1,59.15,117.85,59.15],[102.1,74.85,114.5,74.85],[102.1,59.15,102.1,65.85],[102.1,69.15,102.1,74.85],[117.85,59.15,117.85,74.85]])rail(...s);
for(const[gx,gy] of [[105,59.15],[108.1,59.15],[102.1,65.85],[102.1,69.15]]){fr(gx-0.12,gy-0.32,0.24,0.44,'#4c331e');fr(gx-0.12,gy-0.32,0.09,0.42,'#8d6640');fr(gx-0.15,gy-0.36,0.3,0.08,'#c6a374');}
g.strokeStyle=gl;g.lineWidth=lw;
for(const[bx,by] of [[102.6,62.6],[103.25,62.8],[102.9,62.25],[116.5,63.4],[116.5,64.1]]){
fr(bx-0.28,by-0.16,0.56,0.34,'rgba(24,18,12,0.2)');fr(bx-0.3,by-0.2,0.56,0.32,'#c88d3e');fr(bx-0.3,by-0.2,0.56,0.09,'#dfad5e');
g.strokeRect(bx-0.3,by-0.2,0.56,0.32);fr(bx-0.14,by-0.2,0.04,0.32,'#6c4928');fr(bx+0.1,by-0.2,0.04,0.32,'#6c4928');
}
g.strokeStyle='#345e3c';g.lineWidth=Math.max(2/u,0.065);
for(const r of [0.22,0.14]){g.beginPath();g.ellipse(116.7,65.4,r,r*0.72,0,0,7);g.stroke();}
}
if(hit(79,52,85,57)){
g.fillStyle=snow?'#d6dadf':'#c6beae';rpill(g,79.7,52.8,4.45,3.35,0.22);g.fill();
g.strokeStyle='#7e5a38';g.lineWidth=Math.max(2/u,0.09);rpill(g,79.7,52.8,4.45,3.35,0.22);g.stroke();
g.strokeStyle='#b48c5e';g.lineWidth=Math.max(1/u,0.03);rpill(g,79.72,52.82,4.41,3.31,0.2);g.stroke();
for(let i=0;i<36;i++)fr(79.7+(0.08+noise(i,41)*0.84)*4.45,52.8+(0.08+noise(i,42)*0.84)*3.35,0.06,0.045,i%2?'rgba(92,84,72,0.28)':'rgba(248,244,232,0.34)');
}
if(hit(77,32,84,37)){
g.fillStyle=snow?'#cfd4da':'#b8ae9c';rpill(g,78.08,33.08,4.84,2.84,0.16);g.fill();
g.strokeStyle=gl;g.lineWidth=lw;rpill(g,78.08,33.08,4.84,2.84,0.16);g.stroke();
for(let i=0;i<32;i++)fr(78.08+(0.06+noise(i,61)*0.88)*4.84,33.08+(0.06+noise(i,62)*0.88)*2.84,0.055,0.04,i%2?'rgba(84,76,66,0.24)':'rgba(246,242,230,0.28)');
g.fillStyle='rgba(24,18,12,0.22)';g.beginPath();g.ellipse(79.21,34.53,0.54,0.24,0,0,7);g.fill();
g.fillStyle='#a85137';g.beginPath();g.arc(79.15,34.33,0.44,Math.PI,0);g.lineTo(79.59,34.53);g.lineTo(78.71,34.53);g.closePath();g.fill();
g.fillStyle='#c86c4c';g.beginPath();g.arc(79.03,34.27,0.22,Math.PI,0);g.fill();
g.fillStyle='#3c2920';g.beginPath();g.arc(79.15,34.53,0.15,Math.PI,0);g.fill();
fr(79.72,33.32,0.2,1.05,'#964630');fr(79.72,33.32,0.07,1.05,'#bc6446');fr(79.68,33.26,0.28,0.08,'#5a3a2c');
for(let i=0;i<3;i++)fr(78.32+i*0.16,34.92,0.14,0.22,i%2?'#b85a3a':'#9c482e');
fr(80.81,34.23,1.24,0.56,'rgba(24,18,12,0.2)');fr(80.75,34.04,1.24,0.68,'#8a643f');fr(80.75,34.04,0.52,0.68,'#a67b4f');fr(81.11,34.3,0.36,0.42,'#423022');
g.fillStyle='#5a6468';g.beginPath();g.moveTo(80.67,34.08);g.lineTo(81.37,33.64);g.lineTo(82.07,34.08);g.closePath();g.fill();
g.fillStyle='#758287';g.beginPath();g.moveTo(80.67,34.08);g.lineTo(81.37,33.64);g.lineTo(81.37,34.08);g.closePath();g.fill();
for(let i=0;i<4;i++)fr(82.12,34.48+i*0.11,0.56,0.085,i%2?'#dfb86e':'#c69a50');
for(let i=0;i<3;i++){g.fillStyle='#6c492b';g.beginPath();g.ellipse(81+i*0.24,35.22,0.2,0.075,0,0,7);g.fill();}
}
if(hit(8,40,11,49)){
fr(9.01,42.06,0.36,4.9,'rgba(18,22,20,0.28)');fr(8.95,42.0,0.36,4.9,'#9c9484');fr(8.95,42.0,0.16,4.9,'#bfb8a8');
g.strokeStyle=gl;g.lineWidth=lw;
for(let y=42.0;y<46.7;y+=0.55){fr(8.97,y,0.32,0.5,y%1.1<0.55?'#b4ac9a':'#a69e8c');fr(8.97,y,0.18,0.12,'#dcd5c4');g.strokeRect(8.95,y,0.36,0.52);}
for(const y of [42.0,44.3,46.65]){fr(8.89,y-0.08,0.48,0.42,'#cfc8b6');fr(8.89,y-0.08,0.48,0.12,'#e6e0d0');g.strokeRect(8.89,y-0.08,0.48,0.42);}
}
if(hit(117,1,120,89)){
rail(118.88,1.5,118.88,47.85);rail(118.88,50.15,118.88,87.5);
for(const gy of [47.85,50.15]){fr(118.68,gy-0.34,0.4,0.46,'#8d8576');fr(118.68,gy-0.34,0.16,0.44,'#beb7a6');fr(118.62,gy-0.4,0.52,0.1,'#d4cdbc');}
fr(118.8,48.05,0.14,1.9,'#6c4b2e');fr(118.8,48.05,0.05,1.9,'#b89262');fr(118.78,48.88,0.18,0.24,'#e0b048');
}
const kerb=(kx,ky,c1='#9e9684',c2='#c9c1ae')=>{g.fillStyle='rgba(24,20,14,0.22)';g.beginPath();g.ellipse(kx+0.04,ky+0.06,0.24,0.14,0,0,7);g.fill();g.fillStyle=c1;g.beginPath();g.ellipse(kx,ky,0.22,0.13,0,0,7);g.fill();g.fillStyle=c2;g.beginPath();g.ellipse(kx-0.05,ky-0.03,0.12,0.06,0,0,7);g.fill();};
if(hit(58,20,68,31)){
for(const[kx,ky] of [[58.85,29.55],[61.9,29.55]]){kerb(kx,ky);g.fillStyle='#4b7537';g.beginPath();g.ellipse(kx,ky+0.14,0.18,0.08,0,0,7);g.fill();}
for(const[sx,sy] of [[61.6,22.3],[62.9,22.0],[64.2,21.7],[65.5,21.4]]){kerb(sx,sy,'#948b78','#c2b8a3');g.fillStyle='#c85a3a';g.beginPath();g.arc(sx+0.18,sy-0.1,0.065,0,7);g.fill();g.fillStyle='#f2efe4';g.beginPath();g.arc(sx+0.16,sy-0.11,0.02,0,7);g.fill();}
}
if(hit(69,56,75,61)){
for(const[kx,ky] of [[73.3,57.15],[70.4,59.65]]){kerb(kx,ky,'#7d786e','#ada799');g.fillStyle='#4f763a';g.beginPath();g.ellipse(kx-0.06,ky-0.08,0.14,0.07,-0.2,0,7);g.fill();}
for(const[lx,ly] of [[72.6,57.6],[71.8,58.2],[71.1,58.8]]){g.fillStyle='#c4522a';g.beginPath();g.ellipse(lx,ly,0.07,0.04,0.4,0,7);g.fill();}
}
if(hit(37,48,42,53)){
for(const[kx,ky] of [[38.5,51.25],[40.6,50.55]])kerb(kx,ky,'#7c5a38','#a67f54');
for(const[px,py,c] of [[38.9,50.8,'#e26b7c'],[39.8,50.2,'#f2c4cc'],[38.4,49.6,'#f4f0ea']]){g.fillStyle=c;g.beginPath();g.arc(px,py,0.06,0,7);g.fill();}
}
if(hit(58,70,62,73)||hit(13,45,16,48)){
for(const[kx,ky] of [[59.2,71.4],[60.8,71.4],[13.5,46.6],[15.2,46.6]])kerb(kx,ky,'#8d8678','#bdb6a6');
}
g.restore();
}
function drawTrainCar(g,pt,kind,u,running,whistleT,now){
g.save();g.translate(pt.x*u,pt.y*u);g.rotate(Math.atan2(pt.dy,pt.dx));g.scale(u,u);
g.strokeStyle='#3a2a20';g.lineWidth=Math.max(1/u,0.026);
if(kind===0){
g.fillStyle='#2e3d3a';rpill(g,-0.34,-0.18,0.66,0.36,0.07);g.fill();g.stroke();
g.fillStyle='#7a4c2a';g.fillRect(-0.32,-0.17,0.24,0.34);g.strokeRect(-0.32,-0.17,0.24,0.34);
g.fillStyle='#f4df9e';g.fillRect(-0.27,-0.11,0.12,0.22);
g.fillStyle='#d8ad56';g.fillRect(0.02,-0.17,0.05,0.34);g.fillRect(0.18,-0.15,0.05,0.3);
g.fillStyle='#3d4c49';g.beginPath();g.arc(0.18,0,0.08,0,7);g.fill();g.stroke();
g.fillStyle='#ffe48f';g.beginPath();g.arc(0.32,0,0.055,0,7);g.fill();
if(!R.reduced&&(running||whistleT>0)){
const ph=(now/360)%1,puffR=(whistleT>0?0.14:0.08)*(0.6+ph*0.7);
g.fillStyle=`rgba(246,244,236,${(0.55 * (1 - ph)).toFixed(2)})`;
g.beginPath();g.arc(0.18-ph*0.26,-ph*0.14,puffR,0,7);g.fill();
}
}else if(kind===1){
g.fillStyle='#8a613a';rpill(g,-0.28,-0.16,0.56,0.32,0.05);g.fill();g.stroke();
for(const ly of [-0.08,0,0.08]){g.fillStyle=ly?'#b6844c':'#cca064';g.fillRect(-0.22,ly-0.035,0.44,0.07);}
}else {
g.fillStyle='#a83c32';rpill(g,-0.27,-0.17,0.54,0.34,0.06);g.fill();g.stroke();
g.fillStyle='#dfd6c4';g.fillRect(-0.14,-0.13,0.28,0.26);g.strokeRect(-0.14,-0.13,0.28,0.26);
g.fillStyle='#f4e4b4';g.fillRect(-0.08,-0.08,0.16,0.16);
}
g.restore();
}
function drawTrainCulvert(g,u){
g.save();g.scale(u,u);
g.fillStyle='rgba(18,16,12,0.28)';g.fillRect(79.77,32.78,1.46,0.16);
g.fillStyle='#8b8476';g.beginPath();
g.moveTo(79.77,32.86);g.lineTo(79.77,32.17);g.quadraticCurveTo(80.5,31.82,81.23,32.17);g.lineTo(81.23,32.86);
g.lineTo(80.85,32.86);g.arc(80.5,32.72,0.35,0,Math.PI,true);g.lineTo(79.77,32.86);g.closePath();g.fill();
g.strokeStyle=rgba(SURFACE_SHADER_CONFIG.flora.contour,0.34);g.lineWidth=Math.max(1/u,0.022);g.stroke();
g.fillStyle='#b4ac9a';g.beginPath();g.moveTo(79.86,32.23);g.quadraticCurveTo(80.5,31.92,81.14,32.23);g.lineTo(81.03,32.32);g.quadraticCurveTo(80.5,32.05,79.97,32.32);g.closePath();g.fill();
g.fillStyle='#4e7238';g.beginPath();g.ellipse(80.26,32.11,0.22,0.1,-0.2,0,7);g.fill();
g.fillStyle='#6b944a';g.beginPath();g.ellipse(80.68,32.13,0.18,0.08,0.2,0,7);g.fill();
g.restore();
}
function bubble(ctx,x,y,text,u){
const lw=Math.max(1.5,u*0.042);ctx.save();ctx.lineWidth=lw;
if(text==='♥'){
const s=u*0.34;ctx.fillStyle='#f288a4';ctx.strokeStyle='#3a2a20';
ctx.beginPath();ctx.moveTo(x,y+s*0.58);ctx.bezierCurveTo(x-s*0.98,y-s*0.08,x-s*0.56,y-s*0.84,x,y-s*0.24);ctx.bezierCurveTo(x+s*0.56,y-s*0.84,x+s*0.98,y-s*0.08,x,y+s*0.58);ctx.closePath();ctx.fill();ctx.stroke();
ctx.fillStyle='rgba(255,232,240,0.65)';ctx.beginPath();ctx.ellipse(x-s*0.28,y-s*0.24,s*0.14,s*0.09,-0.5,0,7);ctx.fill();
}else if(text==='✿'){
const r=u*0.13;ctx.fillStyle='#f288a4';ctx.strokeStyle='#3a2a20';
for(let i=0;i<5;i++){const a=i*1.2566-1.57;ctx.beginPath();ctx.arc(x+Math.cos(a)*r*1.15,y+Math.sin(a)*r*1.15,r,0,7);ctx.fill();ctx.stroke();}
ctx.fillStyle='#f2efe4';ctx.beginPath();ctx.arc(x,y,r*0.75,0,7);ctx.fill();
}else {
const w=u*0.56,h=u*0.34;ctx.fillStyle='#d8d0c0';ctx.strokeStyle='#3a2a20';rpill(ctx,x-w/2,y-h/2,w,h,h*0.48);ctx.fill();ctx.stroke();
if(text==='…'){ctx.fillStyle='#3a2a20';for(const ox of [-0.13,0,0.13]){ctx.beginPath();ctx.arc(x+ox*u,y,u*0.036,0,7);ctx.fill();}}
else {ctx.fillStyle='#2a1f16';ctx.font=`600 ${Math.round(u*0.24)}px system-ui, sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y+u*0.01);}
}
ctx.restore();
}
function weather(ctx,S,now,dt){
const w=R.canvas.width,h=R.canvas.height,wx=S.weather;
if(wx!=='rain'&&wx!=='storm'&&wx!=='snow'&&wx!=='ice')return;
const rain=wx!=='snow',n=R.reduced?40:wx==='storm'?200:rain?140:110,slant=wx==='storm'?9:4;
if(rain){ctx.strokeStyle='rgba(215,230,255,0.62)';ctx.lineWidth=1.4*R.dpr;ctx.beginPath();}else ctx.fillStyle='rgba(255,255,255,0.9)';
for(let i=0;i<n;i++){
const x=(noise(i,1)*w+(R.reduced?0:now*0.05*(rain?0.3:0.4)+(rain?0:Math.sin(now/900+i)*12*R.dpr)))%w;
const y=(noise(i,2)*h+(R.reduced?0:now*(rain?0.9:0.1)))%h;
if(rain){ctx.moveTo(x,y);ctx.lineTo(x-slant*R.dpr,y+18*R.dpr);}
else {ctx.beginPath();ctx.arc(x,y,(1.4+noise(i,3)*1.6)*R.dpr,0,7);ctx.fill();}
}
if(rain)ctx.stroke();
}
function waterFx(ctx,gm,sx0,sy0,sx1,sy1,u,now){
const g=gm.world.g;ctx.save();
for(let y=Math.max(0,sy0);y<=Math.min(H-1,sy1);y++)for(let x=Math.max(0,sx0);x<=Math.min(W-1,sx1);x++){
const v=g[y*W+x];if(v!==G.WATER&&v!==G.DEEP&&v!==G.POND&&v!==G.STREAM)continue;
const n=noise(x,y,77);
if(v===G.STREAM&&!R.reduced){const ph=(now/1200+n)%1;ctx.globalAlpha=0.35*Math.sin(ph*Math.PI);ctx.fillStyle='#e8f6f2';ctx.fillRect((x+0.15+noise(x,y,78)*0.6)*u,(y+ph)*u,Math.max(1,u*0.04),u*0.26);}
if(v===G.POND&&gm.world.pools&&gm.world.pools.has(x+','+y)){
const ph=R.reduced?0.4:(now/1300+n)%1,p2=(ph+0.5)%1;
ctx.strokeStyle='#eef9ff';ctx.lineWidth=Math.max(1.2,u*0.035);
ctx.globalAlpha=0.78*(1-ph*0.6);ctx.beginPath();ctx.ellipse((x+0.5)*u,(y+0.5)*u,u*(0.14+ph*0.24),u*(0.09+ph*0.15),0,0,7);ctx.stroke();
ctx.strokeStyle='#9ae2fa';ctx.globalAlpha=0.62*(1-p2*0.6);ctx.beginPath();ctx.ellipse((x+0.5)*u,(y+0.5)*u,u*(0.1+p2*0.2),u*(0.06+p2*0.12),0,0,7);ctx.stroke();
continue;
}
if(v===G.POND&&n<0.18){
const t=R.reduced?0:now/3000+n*30,kx=(x+0.5+Math.cos(t)*0.3)*u,ky=(y+0.5+Math.sin(t*1.3)*0.25)*u,ang=Math.atan2(Math.cos(t*1.3)*0.325,-Math.sin(t)*0.3);
const w1=R.reduced?0:Math.sin(now/150+n*50)*u*0.032,w2=R.reduced?0:Math.sin(now/150+n*50-0.9)*u*0.062;
ctx.save();ctx.translate(kx,ky);ctx.rotate(ang);ctx.globalAlpha=0.85;ctx.fillStyle=n<0.06?'#f4f0ea':n<0.12?'#e8702a':'#f0b030';
ctx.beginPath();ctx.moveTo(-u*0.09,0);ctx.quadraticCurveTo(-u*0.13,w1,-u*0.19,w2-u*0.036);ctx.lineTo(-u*0.16,w2*0.65);ctx.lineTo(-u*0.19,w2+u*0.036);ctx.quadraticCurveTo(-u*0.13,w1,-u*0.09,0);ctx.fill();
ctx.beginPath();ctx.ellipse(0,0,u*0.105,u*0.044,0,0,7);ctx.fill();ctx.restore();continue;
}
if(n<0.45){
const tw=R.reduced?0.5:Math.max(0,Math.sin(now/520+n*40));if(tw<0.05)continue;
ctx.globalAlpha=0.75*tw*tw;ctx.fillStyle='#ffffff';
const gx=(x+0.15+noise(x,y,79)*0.7)*u,gy=(y+0.15+noise(x,y,80)*0.7)*u,r=u*(0.05+0.05*tw);
ctx.beginPath();ctx.moveTo(gx-r*2.2,gy);ctx.lineTo(gx,gy-r*0.7);ctx.lineTo(gx+r*2.2,gy);ctx.lineTo(gx,gy+r*0.7);ctx.closePath();ctx.fill();
}
}
ctx.restore();
}
function drawParticles(ctx,u,dt){
R.particles=R.particles.filter((p)=>(p.life-=dt)>0);
for(const p of R.particles){
p.x+=p.vx*dt;p.y+=p.vy*dt;
if(p.ring){const t=1-p.life/p.max;ctx.globalAlpha=(1-t)*0.8;ctx.strokeStyle=p.col;ctx.lineWidth=Math.max(1,u*0.04*(1-t));ctx.beginPath();ctx.ellipse(p.x*u,p.y*u,u*(0.15+t*0.45),u*(0.06+t*0.18),0,0,7);ctx.stroke();}
else if(p.heart){const t=1-p.life/p.max,s=p.s*u,hx=(p.x+Math.sin(t*9+p.s*40)*0.08)*u,hy=p.y*u;ctx.globalAlpha=Math.min(1,(1-t)*2.5);ctx.fillStyle='#e8506a';ctx.strokeStyle='#5a1a26';ctx.lineWidth=Math.max(1,u*0.025);ctx.beginPath();ctx.moveTo(hx,hy+s*0.35);ctx.bezierCurveTo(hx-s*0.9,hy-s*0.25,hx-s*0.35,hy-s*0.85,hx,hy-s*0.3);ctx.bezierCurveTo(hx+s*0.35,hy-s*0.85,hx+s*0.9,hy-s*0.25,hx,hy+s*0.35);ctx.fill();ctx.stroke();}
else {
p.vy+=0.0055*dt;if(p.ground&&p.y>p.ground&&p.vy>0){p.y=p.ground;p.vy*=-0.35;p.vx*=0.6;}
ctx.globalAlpha=Math.min(1,p.life/10);ctx.fillStyle=p.col;
if(p.round){ctx.beginPath();ctx.arc(p.x*u,p.y*u,p.s*u*0.5,0,7);ctx.fill();}else {ctx.save();ctx.translate(p.x*u,p.y*u);ctx.rotate(p.life*0.3);ctx.fillRect(-p.s*u/2,-p.s*u/4,p.s*u,p.s*u/2);ctx.restore();}
if(p.spark){ctx.globalAlpha*=0.4;ctx.beginPath();ctx.arc(p.x*u,p.y*u,p.s*u*1.3,0,7);ctx.fill();}
}
}
ctx.globalAlpha=1;
}
const NS=4;
const gradSprites=new Map();
function gradSprite(col){
let c=gradSprites.get(col);
if(c)return c;
c=document.createElement('canvas');c.width=c.height=64;
const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);
if(col==='hole'){gr.addColorStop(0,'rgba(0,0,0,0.98)');gr.addColorStop(0.55,'rgba(0,0,0,0.72)');gr.addColorStop(1,'rgba(0,0,0,0)');}
else {gr.addColorStop(0,rgba(mix(col,'#ffffff',0.55),0.92));gr.addColorStop(0.42,rgba(col,0.45));gr.addColorStop(1,rgba(col,0));}
g.fillStyle=gr;g.fillRect(0,0,64,64);gradSprites.set(col,c);return c;
}
let fogC=null;
function fogSprite(){
if(fogC)return fogC;
fogC=document.createElement('canvas');fogC.width=fogC.height=256;
const g=fogC.getContext('2d');
for(let i=0;i<26;i++){
const x=noise(i,11)*256,y=noise(i,12)*256,r=40+noise(i,13)*70;
for(const[ox,oy] of [[0,0],[256,0],[-256,0],[0,256],[0,-256],[256,256],[-256,-256],[256,-256],[-256,256]]){
const gr=g.createRadialGradient(x+ox,y+oy,0,x+ox,y+oy,r);
gr.addColorStop(0,'rgba(240,244,246,0.5)');gr.addColorStop(1,'rgba(240,244,246,0)');g.fillStyle=gr;g.fillRect(0,0,256,256);
}
}
return fogC;
}
function todTint(t,ls){
if(t<450)return ['#ff9a7a',0.2*(450-t)/90];
if(ls)return t<930?null:t<1010?['#ffa848',0.24*(t-930)/80]:t<1065?['#9a5a9a',0.14*(1065-t)/55]:null;
return t<960?null:t<1110?['#ffa848',0.3*(t-960)/150]:t<1220?[t<1160?'#e8806a':'#9a5a9a',0.15]:null;
}
const HL_GLOW=['#ff5a6a','#ffd860','#6ae0ff','#8aff8a','#ff8ae0','#ffffff'];
function nightPass(ctx,gm,P,cam,now,lit,beacons){
const S=gm.S,d=sim.darkness(S),ls=inEvent('lights',sim.doy(S));
const fog=S.weather==='fog'&&S.time<720?Math.min(1,(720-S.time)/200):0;
const W2=R.canvas.width,H2=R.canvas.height,u=R.u,w=Math.ceil(W2/NS),h=Math.ceil(H2/NS);
const darkPass=d>0.01;
let target=R.nightEl;
if(darkPass){
if(!R.nightBuf)R.nightBuf=document.createElement('canvas');
target=R.nightBuf;
if(R.nightEl&&(R.nightEl.width!==1||R.nightEl.height!==1)){R.nightEl.width=R.nightEl.height=1;R.nightEl.getContext('2d').clearRect(0,0,1,1);}
}
if(target.width!==w||target.height!==h){target.width=w;target.height=h;}
const n=target.getContext('2d');
n.globalCompositeOperation='source-over';n.globalAlpha=1;n.clearRect(0,0,w,h);R.nightOn=true;
const tt=todTint(S.time,ls);
if(tt){n.fillStyle=rgba(tt[0],tt[1]);n.fillRect(0,0,w,h);}
if(S.weather==='rain'||S.weather==='storm'){n.fillStyle='rgba(40,52,72,0.22)';n.fillRect(0,0,w,h);}
if(S.weather==='snow'||S.weather==='ice'){n.fillStyle='rgba(214,226,240,0.14)';n.fillRect(0,0,w,h);}
if(S.weather==='heat'){n.fillStyle='rgba(255,220,150,0.08)';n.fillRect(0,0,w,h);}
if(fog){
const f=fogSprite(),fs=256*u/64/NS;
for(const[sp,a,k] of [[0.006,0.55,0],[0.011,0.4,1]]){
n.globalAlpha=a*fog;
const ox=-(((cam.x*u/NS)*(1+k*0.3)+(R.reduced?0:now*sp))%fs)-fs,oy=-(((cam.y*u/NS)*(1+k*0.3))%fs)-fs;
for(let y=oy;y<h;y+=fs)for(let x=ox;x<w;x+=fs)n.drawImage(f,x,y,fs,fs);
}
n.globalAlpha=1;n.fillStyle=`rgba(232,238,240,${0.22 * fog})`;n.fillRect(0,0,w,h);
}
const glows=[];
let windowLights=0,beaconCutouts=0,hlGlows=0;
if(darkPass){
n.fillStyle=rgba(NIGHT,S.time<480?d*0.55:d);n.fillRect(0,0,w,h);
n.globalCompositeOperation='destination-out';
const hole=gradSprite('hole');
const cut=(wx,wy,rx,ry,col,ga)=>{
const sx=(wx-cam.x)*u,sy=(wy-cam.y)*u;
if(sx<-rx*u||sy<-ry*u||sx>W2+rx*u||sy>H2+ry*u)return false;
n.drawImage(hole,(sx-rx*u)/NS,(sy-ry*u)/NS,2*rx*u/NS,2*ry*u/NS);
if(col)glows.push([sx,sy,rx,ry,col,ga]);
return true;
};
for(const l of gm.world.lamps){
const L=LIGHT.led;
if(l.post){cut(l.x,l.y+0.1,L.r*0.78,L.r*0.48,L.col,0.34);cut(l.x,l.y-0.58,0.42,0.42,L.col,0.52);}
else cut(l.x,l.y+0.5,L.r*0.7,L.r*0.45,L.col,0.3);
}
const[d0,d1]=LIGHTING_CONFIG.dawnWindow,isDawn=S.time>=d0&&S.time<=d1;
const isNight=(S.time>=LIGHTING_CONFIG.duskWindowStart||(ls&&S.time>=990))&&S.time<1440;
if(isDawn||isNight){
const str=isDawn?Math.max(0.28,Math.min(1,(d1-S.time)/50)):(S.time>1350?Math.max(0,(1440-S.time)/90):1);
for(const b of gm.world.buildings){
const cfg=WINDOW_ANCHORS[b.id];if(!cfg||(isDawn&&!cfg.dawn))continue;
const sp=PA.buildingSprite(b,u,false),visH=sp?sp.h/u:b.h;
for(const[fx,fy,rx,ry] of cfg.pts)if(cut(b.x+fx*b.w,(b.y+b.h)-(1-fy)*visH,rx,ry,cfg.col,0.58*str))windowLights++;
}
}
const sh=R.reduced?0:Math.floor(now/400);
const sw=gm.switchOn,swRad=sw?(R.reduced?999:(sw.t/sw.max)*28):999;
let litByRipple=0,totalHl=0;
for(const m of gm.world.markers){
if(m.show!=='hl')continue;
const st=S.disp[m.id];if(!st||st.st!=='ok')continue;
totalHl++;
const dist=sw?Math.hypot(m.x+0.5-sw.x,m.y+0.5-sw.y):0;
if(sw&&dist>swRad)continue;
litByRipple++;
const big=m.item==='hl:rose'?2.6:m.wrap?1.8:m.item==='hl:pole'?1.6:m.item==='hl:arch'?1.3:1.1;
const boost=sw&&!R.reduced?Math.max(0,1-(swRad-dist)/3.5)*0.28:0;
if(cut(m.x+0.5,m.y+(m.wrap||m.item==='hl:rose'||m.item==='hl:pole'?-0.6:0.3),big,big*0.9,HL_GLOW[(sh+m.x+m.y)%HL_GLOW.length],Math.min(1,0.68+boost)))hlGlows++;
}
const cr=LIGHTING_CONFIG.beaconCutoutTiles;
for(const bc of beacons)if(cut(bc.cutX,bc.cutY,cr,cr,null,0)|cut(bc.wx,bc.wy,cr,cr,null,0))beaconCutouts++;
if(d>0.45)cut(S.player.x,S.player.y-0.4,1.9,1.4,'#ffd8a0',0.14);
ctx.save();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.imageSmoothingEnabled=true;
ctx.drawImage(target,0,0,W2,H2);
if(glows.length){
ctx.globalCompositeOperation='screen';
const ds=Math.max(0.4,d);
for(const[sx,sy,rx,ry,col,ga] of glows){ctx.globalAlpha=Math.min(1,ga*ds);ctx.drawImage(gradSprite(col),sx-rx*u*0.85,sy-ry*u*0.85,1.7*rx*u,1.7*ry*u);}
}
if(sw&&!R.reduced&&swRad>0.3&&swRad<28){
const rx=(sw.x-cam.x)*u,ry=(sw.y-cam.y)*u;
ctx.globalCompositeOperation='screen';
ctx.strokeStyle='#ffd860';ctx.globalAlpha=0.52*(1-sw.t/sw.max);ctx.lineWidth=Math.max(2,u*0.24);
ctx.beginPath();ctx.arc(rx,ry,swRad*u,0,7);ctx.stroke();
}
ctx.restore();
R.lastSwitchOn=sw?{active:true,rad:+swRad.toFixed(2),litByRipple,totalHl}:{active:false,rad:0,litByRipple:0,totalHl};
}else R.lastSwitchOn={active:false,rad:0,litByRipple:0,totalHl:0};
R.lastNight={darkness:+d.toFixed(3),lit,glows:glows.length,hlGlows,windowLights,beaconCutouts,beacons:beacons.length,compositeMode:'screen'};
}
function drawUrgentBeacons(ctx,beacons,cam,u){
const B=LIGHTING_CONFIG.beacons;
ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.textAlign='center';ctx.textBaseline='middle';
for(const bc of beacons){
const sx=Math.round((bc.wx-cam.x)*u),sy=Math.round((bc.wy-cam.y)*u);
ctx.fillStyle=B.plateFill;ctx.strokeStyle=B.plateBorder;ctx.lineWidth=Math.max(1.5,u*0.045);
if(bc.kind==='fault'||bc.kind==='peafowl'){
const r=u*0.34,ri=u*0.25;
ctx.beginPath();ctx.moveTo(sx,sy-r);ctx.lineTo(sx+r,sy);ctx.lineTo(sx,sy+r);ctx.lineTo(sx-r,sy);ctx.closePath();ctx.fill();ctx.stroke();
ctx.fillStyle=B.faultFill;ctx.beginPath();ctx.moveTo(sx,sy-ri);ctx.lineTo(sx+ri,sy);ctx.lineTo(sx,sy+ri);ctx.lineTo(sx-ri,sy);ctx.closePath();ctx.fill();
ctx.fillStyle=B.plateBorder;ctx.font=`800 ${Math.round(u * 0.34)}px system-ui, sans-serif`;ctx.fillText('!',sx,sy+u*0.015);
}else if(bc.kind==='wrap'){
const r=u*0.26,ri=u*0.2,m=u*0.07;
ctx.beginPath();ctx.arc(sx,sy,r,0,7);ctx.fill();ctx.stroke();
ctx.fillStyle=B.inspectFill;ctx.beginPath();ctx.moveTo(sx,sy-ri);ctx.lineTo(sx+m,sy-m);ctx.lineTo(sx+ri,sy);ctx.lineTo(sx+m,sy+m);ctx.lineTo(sx,sy+ri);ctx.lineTo(sx-m,sy+m);ctx.lineTo(sx-ri,sy);ctx.lineTo(sx-m,sy-m);ctx.closePath();ctx.fill();
}else {
const pw=u*0.56,ph=u*0.54,x0=sx-pw*0.5,y0=sy-ph*0.52,p=u*0.06;
ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x0+pw,y0);ctx.lineTo(x0+pw,y0+ph*0.72);ctx.lineTo(sx,y0+ph*1.08);ctx.lineTo(x0,y0+ph*0.72);ctx.closePath();ctx.fill();ctx.stroke();
ctx.fillStyle=B.inspectFill;ctx.beginPath();ctx.moveTo(x0+p,y0+p);ctx.lineTo(x0+pw-p,y0+p);ctx.lineTo(x0+pw-p,y0+ph*0.68);ctx.lineTo(sx,y0+ph*0.96);ctx.lineTo(x0+p,y0+ph*0.68);ctx.closePath();ctx.fill();
ctx.fillStyle=B.plateFill;ctx.font=`800 ${Math.round(u * 0.32)}px system-ui, sans-serif`;ctx.fillText('?',sx,sy-u*0.04);
}
}
ctx.restore();
}
export function vista(ctx,w,h,sea='sp'){
const im=artImg('vista-garvan');
if(im){const k=Math.max(w/im.naturalWidth,h/im.naturalHeight),dw=im.naturalWidth*k,dh=im.naturalHeight*k;ctx.imageSmoothingQuality='high';ctx.drawImage(im,(w-dw)/2,(h-dh)/2,dw,dh);return;}
const P=palette(sea),sky=ctx.createLinearGradient(0,0,0,h*0.6);
sky.addColorStop(0,'#7ab0d8');sky.addColorStop(1,'#f4e8d0');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
const ridge=(y0,amp,col,k)=>{ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(0,h);for(let x=0;x<=w;x+=w/40)ctx.lineTo(x,y0+Math.sin(x/w*6+k)*amp+Math.sin(x/w*17+k*2)*amp*0.3);ctx.lineTo(w,h);ctx.fill();};
ridge(h*0.4,h*0.035,mix(P.forest,'#a8c0d0',0.6),1);ridge(h*0.46,h*0.04,mix(P.forest,'#a8c0d0',0.35),2.2);
ctx.fillStyle='#3a7aa0';ctx.fillRect(0,h*0.52,w,h*0.14);
ctx.fillStyle='rgba(255,255,255,0.35)';for(let i=0;i<30;i++)ctx.fillRect(noise(i,5)*w,h*(0.53+noise(i,6)*0.12),w*0.03,2);
ridge(h*0.62,h*0.03,P.forest,3.1);ctx.fillStyle=P.lawn;ctx.fillRect(0,h*0.78,w,h*0.22);
for(let i=0;i<26;i++){const x=noise(i,7)*w,s=h*(0.12+noise(i,8)*0.1),by=h*(0.66+noise(i,9)*0.12);ctx.fillStyle=shade(P.pine,(noise(i,10)-0.5)*0.2);ctx.beginPath();ctx.moveTo(x-s*0.25,by);ctx.lineTo(x,by-s);ctx.lineTo(x+s*0.25,by);ctx.fill();}
const cx=w*0.68,cb=h*0.76,cw=w*0.1,chh=h*0.3;
ctx.fillStyle='#9ab8c8';ctx.fillRect(cx-cw/2,cb-chh*0.55,cw,chh*0.55);
ctx.strokeStyle='#e8c890';ctx.lineWidth=Math.max(2,w*0.003);for(let i=0;i<=6;i++){ctx.beginPath();ctx.moveTo(cx-cw/2+i*cw/6,cb);ctx.lineTo(cx-cw/2+i*cw/6,cb-chh*0.55);ctx.stroke();}
ctx.fillStyle='#5a5a56';ctx.beginPath();ctx.moveTo(cx-cw*0.65,cb-chh*0.5);ctx.lineTo(cx,cb-chh);ctx.lineTo(cx+cw*0.65,cb-chh*0.5);ctx.fill();
for(let i=0;i<60;i++){ctx.fillStyle=['#e85a8a','#f4f0f2','#d8283a','#f6cc2a','#c84a9a'][i%5];ctx.beginPath();ctx.arc(noise(i,11)*w,h*(0.84+noise(i,12)*0.14),h*0.012,0,7);ctx.fill();}
}
