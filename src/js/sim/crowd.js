import * as D from './data.js';
import {W,H,G,ZONES,isWater} from './world.js';
import {rnd,ri,pick,chance} from './rng.js';
import {key,ground,blocked,railBlocks,zoneAt,toast,sound,emit,placeOf,hasPerk,almanacBonus} from './core.js';
import {doy,season,hours,isOpen} from './calendar.js';
import {zoneStats} from './garden.js';
const MAX_VISITORS=26,V_SPEED=2.1/60;
const SHIRTS=['#c84a3a','#3a6aa8','#e8b030','#4a8a5a','#a85a9a','#f4f0ea','#2a3a5a','#e87a5a','#6a5ac8','#5ab8b0'];
const PANTS=['#2a2a33','#3a4a6a','#5a4a3a','#8a8070','#1f2f5c'];
const HAIR=['#2a2420','#5a3a22','#c8a060','#8a8078','#1f1a16','#a8502a'];
const HATS=['none','none','none','cap','brim'];
export function visitorLook(n){
const h=(k)=>((n*2654435761+k*40503)>>>0)%1000;
return {shirt:SHIRTS[h(1)%SHIRTS.length],pants:PANTS[h(2)%PANTS.length],hair:HAIR[h(3)%HAIR.length],skin:h(4)%5,hat:HATS[h(5)%HATS.length],dress:h(6)%3===0,glasses:h(7)%5===0};
}
export function attendance(S){
const d=doy(S),h=hours(S);
if(h.mode==='closed')return 0;
let n={sp:34,su:18,fa:22,wi:14}[season(S)];
if(D.inEvent('tulips',d))n=46;
if(D.inEvent('azaleas',d))n=Math.max(n,40);
if(D.inEvent('fallColor',d))n=34;
if(D.inEvent('celebrateFall',d))n=60;
if(h.mode==='lights')n=52;
if(S.weather==='rain'||S.weather==='storm')n*=0.45;
if(S.weather==='heat')n*=0.75;
if(S.weather==='snow'||S.weather==='ice')n*=0.3;
if(S.day%7>=5)n*=1.3;
return Math.round(n);
}
const VOL_LOOKS=[
{shirt:'#d88c3a',pants:'#3a4a5a',hair:'#4a3220',skin:1,hat:'brim',hatColor:'#e8dcc0',dress:false},
{shirt:'#4a7a52',pants:'#2e3438',hair:'#2a2420',skin:3,hat:'cap',hatColor:'#d8a848',dress:true},
{shirt:'#5a7898',pants:'#4a4238',hair:'#9a8c80',skin:0,hat:'brim',hatColor:'#d8c8a8',dress:false},
{shirt:'#b86848',pants:'#3a3a44',hair:'#5a3a22',skin:2,hat:'cap',hatColor:'#5a8a52',dress:true},
];
const VOL_SPOTS=[[68,12],[64,15],[73,14],[76,18]];
export function syncVolunteers(gm){
const S=gm.S,on=D.inEvent('trashBash',doy(S))&&S.time>=480&&S.time<1020;
if(!on){gm.volunteers=[];return;}
if(gm.volunteers&&gm.volunteers.length)return;
gm.volunteers=[];
for(let i=0;i<VOL_SPOTS.length;i++){
let[sx,sy]=VOL_SPOTS[i],found=null;
for(let r=0;r<=4&&!found;r++)for(let dy=-r;dy<=r&&!found;dy++)for(let dx=-r;dx<=r&&!found;dx++){
const tx=sx+dx,ty=sy+dy;
if(tx>=2&&ty>=2&&tx<W-2&&ty<H-2&&!blocked(gm,tx,ty)&&!isWater(ground(gm,tx,ty)))found=[tx,ty];
}
if(found)[sx,sy]=found;
gm.volunteers.push({id:'vol'+i,hx:sx,hy:sy,x:sx+0.5,y:sy+0.9,tx:sx+0.5,ty:sy+0.9,face:'down',moving:false,stop:30+i*20,emote:null,emoteT:0,look:VOL_LOOKS[i]});
}
}
function tickVolunteers(gm){
syncVolunteers(gm);
const S=gm.S,vols=gm.volunteers;
if(!vols||!vols.length)return;
for(let i=0;i<vols.length;i++){
const v=vols[i];
if(v.emoteT>0)v.emoteT--;
if(v.stop>0){v.stop--;v.moving=false;continue;}
const dx=v.tx-v.x,dy=v.ty-v.y,dist=Math.hypot(dx,dy);
if(dist<=V_SPEED){
v.x=v.tx;v.y=v.ty;v.moving=false;v.stop=ri(S.crs,80,170);
if(!v.emoteT){v.emote=i%2?'✿':'♥';v.emoteT=110;}
for(let t=0;t<8;t++){
const nx=v.hx+ri(S.crs,-3,3),ny=v.hy+ri(S.crs,-2,2);
if(nx>=2&&ny>=2&&nx<W-2&&ny<H-2&&!blocked(gm,nx,ny)&&!isWater(ground(gm,nx,ny))){v.tx=nx+0.5;v.ty=ny+0.9;break;}
}
}else{
v.x+=dx/dist*V_SPEED;v.y+=dy/dist*V_SPEED;v.moving=true;
v.face=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');
}
}
}
export function crowdTick(gm){
const S=gm.S,h=hours(S),cap=D.inEvent('celebrateFall',doy(S))?30:MAX_VISITORS;
if(S.tick===0&&h.mode!=='closed'&&S.time>=h.open&&S.time<h.close-60&&S.visitors.length<cap){
if(rnd(S.crs)<S.attend/Math.max(60,h.close-60-h.open))spawn(gm,h.mode);
}
const z=S.visitors.length?zoneStats(gm):null;
for(let i=S.visitors.length-1;i>=0;i--){const v=S.visitors[i];if(stepVisitor(gm,v,z)){finish(gm,v);S.visitors.splice(i,1);}}
if(h.mode!=='closed'&&S.time>=h.close+30)for(const v of S.visitors)v.sp=V_SPEED*2.5;
tickVolunteers(gm);
peafowlTick(gm);
}
function nearBloomOrMum(gm,tx,ty,d){
const S=gm.S;
if(D.inEvent('tulips',d)){
let best=null,bd=1e9;
for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
const b=S.beds[key(tx+dx,ty+dy)],dd=dx*dx+dy*dy;
if(b&&b.p==='tulip'&&!b.dmg&&dd<bd){bd=dd;best={x:tx+dx+0.5,y:ty+dy+0.5};}
}
return best;
}
if(D.inEvent('celebrateFall',d)){
let best=null,bd=12.25;
for(const m of gm.world.markers)if(m.show==='fall'&&S.disp[m.id]?.st==='ok'){
const dd=(m.x-tx)*(m.x-tx)+(m.y-ty)*(m.y-ty);
if(dd<=bd){bd=dd;best={x:m.x+0.5,y:m.y+0.5};}
}
return best;
}
return null;
}
function spawn(gm,mode){
const S=gm.S,route=mode==='lights'?'lights':rnd(S.crs)<0.6?'loop':'short',pts=gm.world.routes[route],o=0.4+rnd(S.crs)*1.2,id=++S.vseq;
S.visitors.push({id,route,i:1,x:pts[0][0]+o,y:pts[0][1]+o,o,sp:V_SPEED*(0.8+rnd(S.crs)*0.4),stop:0,face:'left',dog:mode==='day'&&rnd(S.crs)<0.12,sat:0,n:0,saw:0,emote:null,emoteT:0});
}
function stepVisitor(gm,v,z){
const S=gm.S,pts=gm.world.routes[v.route];
if(v.emoteT>0)v.emoteT--;
if(v.stop>0){v.stop--;v.moving=false;return false;}
const[px,py]=pts[v.i],tx=px+v.o,ty=py+v.o,dx=tx-v.x,dy=ty-v.y,dist=Math.hypot(dx,dy);
if(dist<=v.sp){v.x=tx;v.y=ty;v.i++;if(v.i>=pts.length)return true;if(rnd(S.crs)<0.22)v.stop=ri(S.crs,60,300);}
else {v.x+=dx/dist*v.sp;v.y+=dy/dist*v.sp;v.face=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');}
v.moving=true;
if(S.tick===(v.id%D.TICKS_PER_MIN)){
const d=doy(S),tx0=Math.floor(v.x),ty0=Math.floor(v.y-0.1),score=sampleScore(gm,z,gm.world.zone[ty0*W+tx0],d);
v.sat+=score;v.n++;
if(rnd(S.crs)<0.006)dropLitter(gm,tx0,ty0,'litter');
if(v.dog&&rnd(S.crs)<0.006)dropLitter(gm,tx0+(rnd(S.crs)<0.5?1:-1),ty0,'dog');
if(!v.saw)for(const b of S.peafowl)if(Math.hypot(b.x-v.x,b.y-v.y)<3.2&&b.mode!=='roost'){v.saw=1;v.emote='♥';v.emoteT=120;break;}
if(v.bloomCd>0)v.bloomCd--;
else if(S.time<hours(S).close){
const spot=nearBloomOrMum(gm,tx0,ty0,d);
if(spot){
const bdx=spot.x-v.x,bdy=spot.y-v.y;
v.face=Math.abs(bdx)>Math.abs(bdy)?(bdx>0?'right':'left'):(bdy>0?'down':'up');
v.stop=ri(S.crs,90,180);v.moving=false;v.emote='✿';v.emoteT=Math.max(v.stop,130);v.bloomCd=8;v.admired=(v.admired||0)+1;
}
}
if(!v.emoteT&&score<45&&rnd(S.crs)<0.08){v.emote='…';v.emoteT=100;}
else if(!v.emoteT&&score>88&&rnd(S.crs)<0.05){v.emote='✿';v.emoteT=100;}
}
return false;
}
const OPENING_ARC=[[-3,0],[-3,1],[-2,2],[-1,2],[1,2],[2,2],[3,1],[3,0]];
export function spawnOpeningCrowd(gm,count=8){
const S=gm.S,pts=gm.world.routes.lights;
if(!pts||pts.length<9)return 0;
const rose=gm.world.markers.find((m)=>m.id==='rose')||{x:63,y:43};
const rx=rose.x+0.5,ry=rose.y+0.5;
let made=0;
for(let k=0;k<count&&S.visitors.length<MAX_VISITORS;k++){
const[ox,oy]=OPENING_ARC[k%OPENING_ARC.length];
let sx=rose.x+ox,sy=rose.y+oy;
if(blocked(gm,sx,sy)||isWater(ground(gm,sx,sy))){sx=rose.x+Math.sign(ox||1);sy=rose.y+2;}
const x=sx+0.5,y=sy+0.85,dx=rx-x,dy=ry-y,id=++S.vseq;
const face=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');
S.visitors.push({id,route:'lights',i:8,x,y,o:0.5,sp:V_SPEED*(0.85+(k%3)*0.1),stop:160+k*14,face,dog:false,sat:0,n:0,saw:0,emote:'♥',emoteT:220,ceremony:'opening'});
made++;
}
return made;
}
function sampleScore(gm,z,zi,d){
let score=z[zi].score;
if(ZONES[zi].id==='parking')score=Math.max(score,70);
if(D.inEvent('lights',d)){
score=Math.round(score*0.5+lightsScore(gm)*0.5);
const cocoaM=gm.world.markers.find((m)=>m.item==='hl:cocoa');
if(d===D.yd('fa',26)&&cocoaM&&gm.S.disp[cocoaM.id]?.st==='ok')score=Math.min(100,score+3);
}
else if(D.inEvent('celebrateFall',d)){
const fallM=gm.world.markers.filter((m)=>m.show==='fall'),fallOk=fallM.filter((m)=>gm.S.disp[m.id]?.st==='ok').length;
score=Math.min(100,score+5+Math.round((fallOk/Math.max(1,fallM.length))*6));
}
else if(D.inEvent('fallShow',d)||D.inEvent('tulips',d))score=Math.min(100,score+5);
return score;
}
function dropLitter(gm,x,y,kind){const S=gm.S,k=key(x,y);if(!S.litter[k]&&!blocked(gm,x,y)&&!isWater(ground(gm,x,y)))S.litter[k]=kind;}
function finish(gm,v){if(!v.n)return;gm.S.rate.sum+=Math.min(100,v.sat/v.n+(v.saw?8:0)+(v.photoBonus||0)+almanacBonus(gm.S));gm.S.rate.n++;}
export function lightsScore(gm){
const S=gm.S;let total=0,ok=0;
for(const m of gm.world.markers)if(m.show==='hl'){total++;if(S.disp[m.id]&&S.disp[m.id].st==='ok')ok++;}
return total?Math.round(ok/total*100):0;
}
function routeScore(gm,z,routeName,d){
const pts=gm.world.routes[routeName];if(!pts||!pts.length)return 0;
let sum=0;for(const[x,y] of pts)sum+=sampleScore(gm,z,gm.world.zone[y*W+x],d);
return sum/pts.length;
}
export function closingScore(gm){
const S=gm.S,d=doy(S),h=hours(S);gm.zcache=null;const z=zoneStats(gm);
const base=h.mode==='lights'?routeScore(gm,z,'lights',d):routeScore(gm,z,'loop',d)*0.6+routeScore(gm,z,'short',d)*0.4;
return Math.min(100,base+almanacBonus(S));
}
export function lowestVisitorZone(gm){
const z=zoneStats(gm);let best=null;
ZONES.forEach((Z,i)=>{
if(!Z.visitor||Z.id==='parking')return;
const s=z[i];
if(!best||s.score<best.score||(s.score===best.score&&s.tidy<best.tidy)){
const issues=[s.litter&&`${s.litter} litter`,s.limbs&&`${s.limbs} limbs`,s.dark&&`${s.dark} dark lights`,s.leaves>=2&&'leaves',s.weeds>=2&&'weeds',s.dry&&`${s.dry} thirsty`,s.staleMulch>=4&&'stale mulch',s.grass>=4&&'long grass',s.shaggy&&`${s.shaggy} to prune`].filter(Boolean);
best={id:Z.id,name:Z.name,score:s.score,tidy:s.tidy,bloomScore:s.bloomScore,issues};
}
});
return best;
}
export function livePulse(gm){
const S=gm.S;if(S.rate.n<3)return null;
const rating=Math.max(0,Math.min(5,Math.round((S.rate.sum/S.rate.n/20+S.rateBonus/40)*10)/10)),diff=rating-S.rating;
const trend=diff>=0.15?'up':diff<=-0.15?'down':'flat';
return {rating,trend,arrow:trend==='up'?'↑':trend==='down'?'↓':'→',visitors:S.rate.n};
}
export function dayRating(gm){
const S=gm.S,h=hours(S);let sum=S.rate.sum,n=S.rate.n;
if(h.mode!=='closed'&&n<3){sum+=closingScore(gm)*(3-n);n=3;}
return n?Math.max(0,Math.min(5,Math.round((sum/n/20+S.rateBonus/40)*10)/10)):null;
}
export function dayRatingBreakdown(gm,earnedBonus=0,openPenalty=0){
const S=gm.S,h=hours(S);let sum=S.rate.sum,n=S.rate.n;
const sweepUsed=h.mode!=='closed'&&n<3;
if(sweepUsed){sum+=closingScore(gm)*(3-n);n=3;}
const lowestZone=lowestVisitorZone(gm);
if(!n)return {rating:null,lowestZone};
const base=sum/n,baseStars=Math.round((base/20)*100)/100,bonusStars=Math.round((S.rateBonus/40)*100)/100;
const rating=Math.max(0,Math.min(5,Math.round((base/20+S.rateBonus/40)*10)/10));
return {rating,visitorAvg:Math.round(base),baseStars,earnedBonus,openPenalty,bonusStars,lightsPct:h.mode==='lights'?lightsScore(gm):null,almanacBonus:almanacBonus(S),sweepUsed,lowestZone};
}
export function peafowlTick(gm){
const S=gm.S;if(S.tick%3)return;
const night=S.time>=1170||S.time<400;
for(const b of S.peafowl){
if(b.t>0)b.t--;
if(night){toRoost(gm,b);continue;}
if(b.mode==='roost'){b.mode='peck';b.t=30;b.x=b.rx+0.5;b.y=b.ry+1.85;}
if(b.flee){b.flee=false;const h=placeOf(gm,b.home);b.tx=h.x+0.5;b.ty=h.y+0.9;b.mode='walk';}
if(b.sex==='f'){
const pl=S.player,pdx=b.x-pl.x,pdy=b.y-pl.y,pdist=Math.hypot(pdx,pdy);
if(pl.moving&&pdist<1.5){
const len=pdist||0.01,ux=pdx/len,uy=pdy/len;
for(const[vx,vy] of [[ux,uy],[-uy,ux],[uy,-ux]]){
let found=false;
for(const dist of [2.5,1.8,1.2]){
const tx=Math.floor(b.x+vx*dist),ty=Math.floor(b.y+vy*dist);
if(!blocked(gm,tx,ty)&&!isWater(ground(gm,tx,ty))){b.tx=tx+0.5;b.ty=ty+0.9;b.mode='walk';b.shy=true;b.t=0;found=true;break;}
}
if(found)break;
}
}
}
if(b.mode==='walk'){if(walk(gm,b,b.shy?0.08:0.05)){b.mode='peck';b.shy=false;b.t=ri(S.crs,40,160);}continue;}
if(b.t>0)continue;
const n=rnd(S.crs),sea=season(S),fest=D.inEvent('celebrateFall',doy(S));
if(b.sex==='m'&&(sea==='sp'||sea==='su'||fest)&&n<(fest?0.35:0.14)&&nearVisitors(S,b)){
b.mode='fan';b.t=ri(S.crs,90,200);
if(fest){S.daystats.photoOp=(S.daystats.photoOp||0)+1;for(const v of S.visitors)if(Math.hypot(v.x-b.x,v.y-b.y)<6){v.photoBonus=Math.min(8,(v.photoBonus||0)+4);v.emote='♥';v.emoteT=120;}}
if(rnd(S.crs)<0.5)emit(gm,'sound',{id:'peacock',x:b.x,y:b.y});
continue;
}
if(n<0.5){b.mode='peck';b.t=ri(S.crs,40,140);continue;}
const home=placeOf(gm,b.home),R=rnd(S.crs)<0.18?16:6;
for(let i=0;i<12;i++){
const tx=home.x+ri(S.crs,-R,R),ty=home.y+ri(S.crs,-R,R);
if(blocked(gm,tx,ty)||isWater(ground(gm,tx,ty)))continue;
b.tx=tx+0.5;b.ty=ty+0.9;b.mode='walk';break;
}
if(rnd(S.crs)<0.04)emit(gm,'sound',{id:'peacock',x:b.x,y:b.y});
}
const out={};
for(const b of S.peafowl){if(b.mode==='roost')continue;const tx=Math.floor(b.x),ty=Math.floor(b.y-0.1),k=key(tx,ty);if(S.beds[k]&&S.beds[k].p==='tulip')out[b.id]={zone:zoneAt(gm,tx,ty)};}
for(const[id,info] of Object.entries(out))if(!S.peafowlInBeds[id]){
S.peafowlInBeds[id]=true;
const opal=hasPerk(S,'opal'),who=id==='george'?'George':'a peahen',whoCap=id==='george'?'George is':'A peahen is';
const where=opal&&info.zone?` (${info.zone.name})`:'';
S.orders.push({id:'peafowl:'+id+S.time,type:'peafowl',zone:null,n:1,prog:0,done:false,pay:6,title:`Shoo ${who} out of the tulip beds${where}`,unit:'bird',bird:id,spawnedAt:S.time});
toast(gm,opal&&info.zone?`Opal radios: ${whoCap} scratching in the tulip beds at ${info.zone.name}!`:`${whoCap} scratching in the tulip beds!`,'warn');
}
for(const id of Object.keys(S.peafowlInBeds||{}))if(S.peafowlInBeds[id]&&!out[id]){delete S.peafowlInBeds[id];S.orders=S.orders.filter((o)=>!(o.type==='peafowl'&&o.bird===id&&!o.done));}
}
function nearVisitors(S,b){return S.visitors.some((v)=>Math.hypot(v.x-b.x,v.y-b.y)<4);}
function walk(gm,b,sp){
const dx=b.tx-b.x,dy=b.ty-b.y,d=Math.hypot(dx,dy);
if(d<sp){b.x=b.tx;b.y=b.ty;return true;}
const vx=dx/d*sp,vy=dy/d*sp;b.face=dx>=0?'right':'left';
const okTile=(tx,ty)=>!blocked(gm,tx,ty)&&!isWater(ground(gm,tx,ty));
const free=(x,y)=>okTile(Math.floor(x),Math.floor(y-0.1))&&okTile(Math.floor(x-0.05),Math.floor(y-0.1))&&okTile(Math.floor(x+0.05),Math.floor(y-0.1))&&okTile(Math.floor(x),Math.floor(y-0.04))&&okTile(Math.floor(x),Math.floor(y-0.16));
let moved=false;
if(free(b.x+vx,b.y)&&!railBlocks(gm,Math.floor(b.x),Math.floor(b.y-0.1),Math.floor(b.x+vx),Math.floor(b.y-0.1))){b.x+=vx;moved=true;}
if(free(b.x,b.y+vy)&&!railBlocks(gm,Math.floor(b.x),Math.floor(b.y-0.1),Math.floor(b.x),Math.floor(b.y+vy-0.1))){b.y+=vy;moved=true;}
if(!moved){b.stuck=(b.stuck||0)+1;if(b.stuck>20){b.stuck=0;return true;}}
return false;
}
function toRoost(gm,b){
if(b.mode==='roost')return;
if(b.mode!=='toRoost'){b.mode='toRoost';b.tx=b.rx+0.5;b.ty=b.ry+1.85;}
if(walk(gm,b,0.06)||Math.hypot(b.tx-b.x,b.ty-b.y)<0.6)b.mode='roost';
}
export function newPeafowl(gm){
const S=gm.S;
return D.PEAFOWL.map((p)=>{
const h=placeOf(gm,p.home);let best=null,bd=1e9;
for(const[k,o] of Object.entries(S.objs))if(o.t==='tree'){const[x,y]=k.split(',').map(Number);const dd=Math.hypot(x-h.x,y-h.y);if(dd<bd&&!blocked(gm,x,y+1)&&!isWater(ground(gm,x,y+1))){bd=dd;best=[x,y];}}
const[rx,ry]=best||[h.x,h.y-1];
return {id:p.id,name:p.name,sex:p.sex,home:p.home,x:h.x+0.5,y:h.y+0.9,tx:h.x+0.5,ty:h.y+0.9,mode:'peck',t:20,face:'left',rx,ry};
});
}
export function peafowlAt(gm,x,y){for(const b of gm.S.peafowl)if(b.mode!=='roost'&&Math.abs(b.x-(x+0.5))<0.8&&Math.abs(b.y-0.4-(y+0.5))<0.8)return b;return null;}
