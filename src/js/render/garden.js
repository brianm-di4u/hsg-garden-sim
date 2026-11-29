import {cached} from './art.js';
import {mix,shade,rgba,SURFACE_SHADER_CONFIG} from './palette.js';
import {noise} from '../sim/rng.js';
const glz=(a=SURFACE_SHADER_CONFIG.flora.contourAlpha)=>rgba(SURFACE_SHADER_CONFIG.flora.contour,a);
const F=(g,x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
const ln=(g,x1,y1,x2,y2,s,w)=>{g.strokeStyle=s;g.lineWidth=w;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()};
const qc=(g,x1,y1,qx,qy,x2,y2,s,w)=>{g.strokeStyle=s;g.lineWidth=w;g.beginPath();g.moveTo(x1,y1);g.quadraticCurveTo(qx,qy,x2,y2);g.stroke()};
const ell=(g,x,y,rx,ry,c,s,lw)=>{g.beginPath();g.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2);if(c){g.fillStyle=c;g.fill()}if(s){g.strokeStyle=s;g.lineWidth=lw||1;g.stroke()}};
const poly=(g,pts,c,s,lw)=>{g.beginPath();pts.forEach(([x,y],i)=>(i?g.lineTo(x,y):g.moveTo(x,y)));g.closePath();if(c){g.fillStyle=c;g.fill()}if(s){g.strokeStyle=s;g.lineWidth=lw||1;g.stroke()}};
function pad(g,x,y,rx,ry,lf,lw,gl){
const C=SURFACE_SHADER_CONFIG.flora;
ell(g,x+rx*.08,y+ry*.14,rx*.96,ry*.92,shade(lf,C.lo));
ell(g,x,y,rx,ry,lf,gl,lw);
ell(g,x-rx*.22,y-ry*.22,rx*.56,ry*.46,shade(lf,C.hi));
ell(g,x-rx*.32,y-ry*.3,rx*.26,ry*.2,rgba(shade(lf,C.hi+.1),.72));
}
function brushedTaperedSpire(g,cx,by,u,lf,hi,lo,gl,lw,v=0){
const lean=(v-1)*u*.025;
F(g,cx-u*.055,by-u*.18,u*.11,u*.16,'#5c422c');
for(const [i,[oy,rw,rh]] of [[.2,.35,.16],[.42,.29,.15],[.66,.23,.14],[.89,.15,.13]].entries()){
const ty=by-oy*u,W=rw*u*(1+(v-1)*.04),H=rh*u,tx=cx+lean*i*.45;
ell(g,tx+u*.04,ty+u*.03,W,H,lo);
poly(g,[[tx-W,ty+H*.35],[tx-W*.45,ty-H*.55],[tx,ty-H*1.35],[tx+W*.48,ty-H*.5],[tx+W,ty+H*.35]],shade(lf,(i-1)*.03),gl,lw);
ell(g,tx-W*.34,ty-H*.18,W*.46,H*.46,hi);
ell(g,tx+W*.28,ty+H*.1,W*.38,H*.34,rgba(lo,.72));
}
ell(g,cx+lean-u*.03,by-u*1.06,u*.05,u*.08,hi);
}
function tieredCloudPad(g,cx,my,u,lf,hi,lo,gl,lw,v=0){
const tiers=v===1?[[-.25,.08,.29],[.24,.04,.3],[-.04,-.12,.28],[.1,-.22,.24]]:v===2?[[-.22,.09,.3],[.2,.05,.31],[-.1,-.15,.28],[.16,-.13,.24]]:[[-.23,.06,.3],[.22,.03,.32],[0,-.17,.31]];
for(const [ox,oy,s] of tiers)pad(g,cx+ox*u,my+oy*u,s*u,s*u*.72,lf,lw,gl);
}
function archingBladeFountain(g,cx,by,u,o,L,lf,hi,lo,gl,lw,x,y){
const C=SURFACE_SHADER_CONFIG.flora;
g.lineCap='round';
if(L.bare){for(let i=0;i<4;i++)qc(g,cx+(i-1.5)*u*.08,by,cx+(i-1.5)*u*.1,by-u*.1,cx+(i-1.5)*u*.14,by-u*.18,i%2?'#7d623c':'#9a7c4e',Math.max(1,u*.028));return}
ell(g,cx,by-u*.06,u*.24,u*.08,rgba(lo,.45));
const n=o.k==='wildflower'?7:6,y0=by-u*.05;
for(let i=0;i<n;i++){
const f=(i-(n-1)/2)/Math.max(1,(n-1)/2),a=-Math.PI/2+(i-(n-1)/2)*(o.k==='fern'?.36:.27),len=u*(o.k==='fern'?.55:.46)*(.82+noise(x,y,i)*.36);
const ex=cx+Math.cos(a)*len,ey=y0+Math.sin(a)*len;
qc(g,cx,y0,cx+Math.cos(a)*len*.52,y0+Math.sin(a)*len*.72,ex,ey,f<0?hi:f>.25?lo:lf,u*(o.k==='fern'?.065:.044));
if(o.k==='fern')for(let t=.35;t<=.82;t+=.22){const px=cx+(ex-cx)*t,py=y0+(ey-y0)*t;ln(g,px-u*.06,py+u*.02,px+u*.06,py-u*.02,rgba(f<0?shade(lf,.22):lo,.65),Math.max(1,u*.02))}
if(L.bloom&&i%2===0){
if(o.k==='daffodil'){ell(g,ex+u*.015,ey+u*.015,u*.09,u*.08,rgba(C.contour,.22));ell(g,ex,ey,u*.09,u*.08,L.bloom);ell(g,ex-u*.02,ey-u*.02,u*.045,u*.038,rgba('#ffffff',.45));ell(g,ex,ey,u*.04,u*.04,'#e89a22')}
else if(o.k==='daylily'){for(let p=0;p<5;p++){const pa=p/5*Math.PI*2;ell(g,ex+Math.cos(pa)*u*.06,ey+Math.sin(pa)*u*.05,u*.052,u*.032,p<2?shade(L.bloom,.14):L.bloom)}ell(g,ex,ey,u*.026,u*.026,'#fae47a')}
else{ell(g,ex,ey,u*.055,u*.05,['#f2d24a','#b67ad8','#e8803a','#f4f0e4'][i%4]);ell(g,ex-u*.015,ey-u*.015,u*.025,u*.02,rgba('#ffffff',.5))}
}
}
}
function organicMultiLobeMound(g,cx,by,u,o,L,lf,hi,lo,gl,lw,x,y,v=0){
const C=SURFACE_SHADER_CONFIG.flora,tall=o.k==='camellia'||o.k==='privet',airy=o.k==='hydrangea'||o.k==='peony'||o.k==='rose';
const r=u*(o.k==='rhododendron'||tall?.48:.43),my=by-r*(tall?.94:.86),dx=(v-1)*.07;
ell(g,cx+r*(.08+dx*.4),my+r*.16,r*(airy?1.02:.95),r*(tall?.84:.74),lo);
const lobes=tall
?[[-.36+dx,.14,.48,.44,.02],[.38+dx,.16,.46,.42,-.14],[-.22,-.34,.46,.46,.08],[.24,-.3,.44,.44,-.08],[.02,-.52,.42,.38,.12],[0,.02,.62,.54,-.03]]
:airy
?[[-.5+dx,.1,.46,.38,.03],[.5+dx,.12,.45,.37,-.13],[-.34,-.28,.48,.4,.08],[.34,-.24,.46,.38,-.07],[0,-.38,.5,.4,.1],[-.04,.14,.58,.44,-.05]]
:[[-.46+dx,.12,.55,.44,0],[.47+dx,.15,.53,.42,-.14],[-.28,-.3,.55,.44,.07],[.31,-.25,.5,.42,-.08],[0,.06,.7,.55,-.02],[-.06,-.35,.52,.42,.09]];
for(const [ox,oy,rx,ry,dt] of lobes)ell(g,cx+ox*r,my+oy*r,rx*r,ry*r,shade(lf,dt),gl,lw*.75);
for(let i=0;i<6;i++){const a=i*1.05+v*.85,px=cx+Math.cos(a)*r*.46,py=my+Math.sin(a)*r*.36;ell(g,px,py,r*.29,r*.21,shade(lf,px<cx&&py<my?C.hi:px>cx&&py>my?C.lo*.85:i%2?.06:-.08))}
for(const [ox,oy,rx,ry] of [[-.3,-.3,.32,.24],[-.08,-.39,.28,.2],[-.42,-.08,.24,.19]])ell(g,cx+ox*r,my+oy*r,rx*r,ry*r,hi);
ell(g,cx-r*.26,my-r*.33,r*.16,r*.12,rgba(shade(lf,C.hi+.1),.75));
return {r,my};
}
export const CANOPY_TEMPLATES={organicMultiLobeMound,tieredCloudPad,archingBladeFountain,brushedTaperedSpire};
export function blossomTransform(x=0,y=0){
const h1=Math.abs(x*7+y*13)%9,h2=Math.abs(x*11+y*5)%9;
return {scale:+(.92+h1*.02).toFixed(3),rot:+((-14+h2*3.5)*Math.PI/180).toFixed(4)};
}
export function plantSprite(o,L,u,x,y){
const w=u*1.2,h=u*1.3;
const c=cached(`pl|${o.k}|${L.leaf}|${L.bloom||''}|${L.bare?1:0}|${L.sick?1:0}|${L.shaggy?1:0}|${o.cloud?1:0}|${Math.abs(x*7+y*5)%3}|${u}`,w,h,(g)=>{
const cx=w/2,by=h-u*.06,v=Math.abs(x*7+y*5)%3,C=SURFACE_SHADER_CONFIG.flora,gl=glz(C.contourAlpha),lw=Math.max(1,u*.022);
const lf=L.sick?mix(L.leaf,SURFACE_SHADER_CONFIG.thirst.leafTint,SURFACE_SHADER_CONFIG.thirst.leafMix):L.leaf,hi=shade(lf,C.hi),lo=shade(lf,C.lo);
switch(o.k){
case 'conifer':brushedTaperedSpire(g,cx,by,u,lf,hi,lo,gl,lw,v);break;
case 'bonsai':{
g.save();g.translate(cx,by);g.scale(u,u);
ell(g,0,-.02,.44,.08,rgba('#2a2018',.24));
for(const lx of [-.34,.25]){F(g,lx,-.19,.09,.17,'#64462c');F(g,lx,-.19,.032,.16,'#8f6944')}
F(g,-.43,-.27,.86,.1,'#8d6640');
for(let i=0;i<3;i++)F(g,-.42,-.27+i*.032,.84,.024,['#b88f60','#9d744b','#7a5634'][i]);
g.strokeStyle=gl;g.lineWidth=lw*.85/u;g.strokeRect(-.43,-.27,.86,.1);
const py=-.23,lw2=lw/u;
poly(g,[[-.28,py-.21],[.28,py-.21],[.21,py-.02],[-.21,py-.02]],'#5a4e68',gl,lw2);
poly(g,[[.02,py-.21],[.28,py-.21],[.21,py-.02],[.02,py-.02]],rgba('#2c2436',.34));
F(g,-.29,py-.23,.58,.045,'#847696');F(g,-.27,py-.23,.29,.02,rgba('#dcd4e8',.45));
ell(g,0,py-.22,.23,.045,'#4b6834');g.lineCap='round';
qc(g,0,py-.21,-.19,py-.39,.04,py-.54,'#4e331e',.072);
qc(g,-.02,py-.22,-.2,py-.4,.02,py-.54,'#8b6644',.026);
for(const [ox,oy,rx,ry] of [[-.17,.5,.17,.088],[.14,.58,.16,.084],[.01,.7,.18,.092]])pad(g,ox,py-oy,rx,ry,lf,lw2*.85,gl);
g.restore();break;
}
case 'daylily':case 'fern':case 'daffodil':case 'wildflower':
archingBladeFountain(g,cx,by,u,o,L,lf,hi,lo,gl,lw,x,y);break;
default:{
let r=u*(o.k==='rhododendron'||o.k==='camellia'||o.k==='privet'?.48:.42),my=by-r*.88;
if(o.cloud)tieredCloudPad(g,cx,my,u,lf,hi,lo,gl,lw,v);
else ({r,my}=organicMultiLobeMound(g,cx,by,u,o,L,lf,hi,lo,gl,lw,x,y,v));
if(L.bloom){
const nb=o.k==='hydrangea'?5:o.k==='camellia'||o.k==='rose'||o.k==='peony'?7:15,s=o.k==='hydrangea'?.13:o.k==='azalea'?.062:.082,bc=o.cloud?'#f8f5ec':L.bloom;
for(let i=0;i<nb;i++){
const ang=i*2.39996+v*1.1+noise(x,y,i+10)*.6,rad=Math.sqrt((i+.45)/nb)*r*.74,bx=cx+Math.cos(ang)*rad,byy=my+Math.sin(ang)*rad*.78;
ell(g,bx+u*s*.16,byy+u*s*.18,u*s,u*s*.84,rgba(C.contour,.22));ell(g,bx,byy,u*s,u*s*.85,bc);ell(g,bx-u*s*.28,byy-u*s*.28,u*s*.38,u*s*.3,rgba('#fffaf0',.52));
}
}
if(L.shaggy){g.lineCap='round';for(let i=0;i<5;i++){const a=-Math.PI*.9+i*.45;ln(g,cx+Math.cos(a)*r*.58,my+Math.sin(a)*r*.48,cx+Math.cos(a)*r*1.32,my+Math.sin(a)*r*1.18,i<2?shade(lf,.04):shade(lf,-.22),Math.max(1,u*.028))}}
}
}
});
return {c,ox:-w/2,oy:-h};
}
export function bedSprite(L,u,x,y){
const w=u,h=u*1.05;
const c=cached(`bd|${L.stage}|${L.col||''}|${(x+y)%2}|${u}`,w,h,(g)=>{
const by=h-u*.08,gl=glz(.28),rows=[[.2,.35],[.55,.32],[.8,.38],[.35,.7],[.7,.72]];
if(L.stage==='bulb'){for(const [ox,oy] of rows){ell(g,ox*w,by-(1-oy)*u*.5,u*.05,u*.03,'#5c3d24');ell(g,ox*w-u*.01,by-(1-oy)*u*.5-u*.008,u*.02,u*.012,'#8a623e')}return}
g.lineCap='round';
for(const [ox,oy] of rows){
const sx=ox*w,sy=by-(1-oy)*u*.55;
ell(g,sx,sy+u*.18,u*.075,u*.03,'rgba(30,24,16,0.2)');
if(L.stage==='spent'||L.stage==='tired'){qc(g,sx,sy+u*.15,sx+u*.1,sy,sx+u*.16,sy+u*.08,'#8a7a3e',u*.038);continue}
ln(g,sx,sy+u*.18,sx,sy-(L.stage==='leaf'?0:u*.08),'#3f7632',u*.038);
ell(g,sx-u*.055,sy+u*.08,u*.042,u*.095,'#5e9c3e');
if(L.stage==='bloom'||L.stage==='salvaged'||L.stage==='burnt'||L.stage==='dry'){
const col=L.stage==='burnt'?mix(L.col,'#6a4a2a',.6):L.stage==='dry'?mix(L.col,'#b8a070',.5):L.stage==='salvaged'?mix(L.col,'#f0e8d4',.25):L.col;
if(L.col&&L.stage==='bloom'&&L.tulip!==false){
g.fillStyle=col;g.beginPath();g.moveTo(sx-u*.07,sy-u*.08);g.lineTo(sx-u*.07,sy-u*.2);g.lineTo(sx-u*.035,sy-u*.15);g.lineTo(sx,sy-u*.22);g.lineTo(sx+u*.035,sy-u*.15);g.lineTo(sx+u*.07,sy-u*.2);g.lineTo(sx+u*.07,sy-u*.08);g.quadraticCurveTo(sx,sy-u*.02,sx-u*.07,sy-u*.08);g.fill();
g.strokeStyle=gl;g.lineWidth=Math.max(1,u*.014);g.stroke();ell(g,sx-u*.024,sy-u*.14,u*.022,u*.035,rgba('#fffaf0',.42));
}else if(L.stage==='salvaged'){ell(g,sx,sy-u*.1,u*.052,u*.056,col,gl,Math.max(1,u*.012));ell(g,sx-u*.016,sy-u*.12,u*.02,u*.018,rgba('#fffaf0',.45))}
else{ell(g,sx,sy-u*.12,u*.07,u*.06,col);ell(g,sx-u*.02,sy-u*.14,u*.026,u*.02,rgba('#fffaf0',.35))}
}
}
});
return {c,ox:0,oy:-h+u};
}
export function annualSprite(L,u,x,y){
const c=cached(`an|${L.stage}|${L.col}|${(x+y)%2}|${u}`,u,u,(g)=>{
const base=L.stage==='tired'?'#7a7a3a':L.stage==='dry'?'#8a9a4a':'#3f7a34';
for(let i=0;i<4;i++){
const cx=u*(.25+(i%2)*.5),cy=u*(.32+Math.floor(i/2)*.42);
ell(g,cx+u*.02,cy+u*.04,u*.21,u*.14,rgba('#1f2a18',.24));
ell(g,cx,cy,u*.2,u*.15,base,glz(.24),Math.max(1,u*.015));
ell(g,cx-u*.05,cy-u*.04,u*.1,u*.07,shade(base,.16));
if(L.stage==='bloom')for(let j=0;j<5;j++){const fx=cx+Math.cos(j*1.3)*u*.1,fy=cy+Math.sin(j*1.9)*u*.07;ell(g,fx,fy,u*.045,u*.04,L.col);ell(g,fx-u*.012,fy-u*.012,u*.018,u*.015,rgba('#fffaf0',.48))}
}
});
return {c,ox:0,oy:0};
}
export function drawLeaves(g,x,y,v,u,sea){
const cols=sea==='fa'||sea==='wi'?['#c8642a','#d8a040','#9a4a2a','#b8782a']:['#8a7a3a','#6a5a2a'];
for(let i=0;i<4+v*4;i++){const n=(k)=>noise(x,y,900+i*5+k);g.fillStyle=cols[i%cols.length];g.beginPath();g.ellipse((x+.1+n(0)*.8)*u,(y+.15+n(1)*.75)*u,u*.07,u*.035,n(2)*3,0,7);g.fill()}
}
export function drawWeeds(g,x,y,v,u){
const gl=glz(.32),lw=Math.max(1,u*.018);
for(let i=0;i<v*2+1;i++){
const n=(k)=>noise(x,y,950+i*5+k),bx=(x+.16+n(0)*.68)*u,by=(y+.3+n(1)*.58)*u,r=u*(.115+v*.025),a0=n(2)*1.2;
ell(g,bx+u*.015,by+u*.028,r*1.12,r*.62,'rgba(24,20,14,0.38)');
const pts=[],hi=[];
for(let k=0;k<10;k++){
const a=a0+k*Math.PI/5,rr=k%2?r*.42:r*(.88+n(3+(k%2))*.24);
pts.push([bx+Math.cos(a)*rr,by+Math.sin(a)*rr*.72]);
hi.push([bx-u*.01+Math.cos(a)*rr*.62,by-u*.012+Math.sin(a)*rr*.45]);
}
poly(g,pts,'#b2dc3e',gl,lw);poly(g,hi,'#e6f274');
const sx=v>=2?(n(4)-.5)*u*.06:0;
if(v>=2)ln(g,bx,by,bx+sx,by-u*.18,'#78a82c',Math.max(1.2,u*.026));
ell(g,bx+sx,by-(v>=2?u*.19:u*.02),u*(v>=2?.045:.035),u*(v>=2?.04:.032),'#f7e24c',gl,lw*.7);
}
}
export function drawLitter(g,x,y,kind,u){
const n=(k)=>noise(x,y,990+k),px=(x+.25+n(0)*.5)*u,py=(y+.35+n(1)*.45)*u;
if(kind==='dog'){
ell(g,px+u*.018,py+u*.046,u*.18,u*.108,'rgba(24,18,12,0.42)');
ell(g,px,py+u*.008,u*.168,u*.118,'rgba(242,234,214,0.94)');
ell(g,px,py+u*.022,u*.14,u*.084,'#56371e',glz(.35),Math.max(1,u*.018));
ell(g,px-u*.008,py-u*.026,u*.098,u*.06,'#6c4627',glz(.3),Math.max(1,u*.015));
ell(g,px-u*.022,py-u*.056,u*.048,u*.032,'#946640');
return;
}
const t=Math.floor(n(2)*3);
g.save();g.translate(px,py);g.rotate(n(3)*3);
if(t===0){F(g,-u*.1,-u*.07,u*.2,u*.14,'#e8e4dc');g.strokeStyle='#8a8a8a';g.lineWidth=Math.max(1,u*.015);g.strokeRect(-u*.1,-u*.07,u*.2,u*.14)}
else if(t===1){F(g,-u*.05,-u*.1,u*.1,u*.2,'#c83a3a');F(g,-u*.05,-u*.1,u*.1,u*.03,'#d8d8d8')}
else poly(g,[[-u*.1,0],[0,-u*.08],[u*.1,u*.02],[0,u*.07]],'#f4f0a0');
g.restore();
}
export function drawTallGrass(g,x,y,v,u,col){
const lo=shade(col,-.28),mid=shade(col,-.08),tip=mix(shade(col,.34),'#eef07a',.44);
g.lineCap='round';
for(let i=0;i<v*4;i++){
const n=(k)=>noise(x,y,1100+i*5+k),bx=(x+.1+n(0)*.8)*u,by=(y+.26+n(1)*.66)*u,h=u*.13*v*(.85+n(2)*.3);
ell(g,bx,by+u*.015,u*.095,u*.038,'rgba(20,30,14,0.28)');
for(let j=-1;j<=1;j++){
const lean=(j*.09+(n(3+Math.abs(j))-.5)*.05)*u,ex=bx+lean,ey=by-h*(j?.88:1.05);
qc(g,bx,by,bx+lean*.42,by-h*.58,ex,ey,j>0?lo:mid,Math.max(1.3,u*.042));
qc(g,bx+lean*.42,by-h*.48,bx+lean*.72,by-h*.78,ex,ey,tip,Math.max(1.1,u*.028));
}
}
}
export function drawCloth(g,x,y,u){
const px=x*u+u*.04,py=y*u+u*.1,cw=u*.92,ch=u*.8;
F(g,px,py,cw,ch,'rgba(238,243,246,0.86)');
qc(g,px+cw*.18,py+ch*.1,px+cw*.45,py+ch*.42,px+cw*.85,py+ch*.28,'rgba(182,196,208,0.45)',Math.max(1,u*.02));
qc(g,px+cw*.12,py+ch*.62,px+cw*.52,py+ch*.78,px+cw*.88,py+ch*.58,'rgba(182,196,208,0.45)',Math.max(1,u*.02));
F(g,px,py,cw,u*.05,'rgba(255,255,255,0.5)');
g.strokeStyle=glz(.28);g.lineWidth=Math.max(1,u*.02);g.strokeRect(px,py,cw,ch);
}
export function drawStake(g,x,y,u,col,item=''){
const bx=(x+.5)*u,by=(y+.86)*u,px=bx,py=by-u*.64,r=u*.2;
ell(g,bx,by,u*.34,u*.13,null,rgba('#1f3326',.48),Math.max(1.5,u*.036));
ell(g,bx,by,u*.31,u*.11,null,rgba(col,.72),Math.max(1,u*.02));
ell(g,bx,by,u*.2,u*.065,'rgba(0,0,0,0.26)');
F(g,bx-u*.035,by-u*.52,u*.07,u*.52,'#8b5e34');
g.strokeStyle='#423124';g.lineWidth=Math.max(1,u*.018);g.strokeRect(bx-u*.035,by-u*.52,u*.07,u*.52);
poly(g,[[bx+u*.035,by-u*.52],[bx+u*.28,by-u*.45],[bx+u*.035,by-u*.38]],col);
ell(g,px,py,r,r,'#1f3326',col,Math.max(1.5,u*.04));
if(item==='hl:rose'||item==='hl:pole'){poly(g,[[px,py-r*.6],[px+r*.46,py+r*.52],[px-r*.46,py+r*.52]],item==='hl:rose'?'#ff6a80':'#f4c542');if(item==='hl:rose')ell(g,px,py-r*.6,r*.18,r*.18,'#f4c542')}
else if(item==='hl:arch'){g.strokeStyle='#7ad8ff';g.lineWidth=Math.max(1.5,u*.045);g.beginPath();g.arc(px,py+r*.25,r*.52,Math.PI,0);g.stroke()}
else if(item==='hl:blossom'){for(let i=0;i<5;i++){const a=i*1.2566-1.57;ell(g,px+Math.cos(a)*r*.34,py+Math.sin(a)*r*.34,r*.2,r*.2,'#f48cb4')}ell(g,px,py,r*.18,r*.18,'#f2efe4')}
else if(item==='hl:set'){F(g,px-r*.42,py-r*.34,r*.84,r*.72,'#f4c542');ln(g,px,py-r*.34,px,py+r*.38,'#1f3326',Math.max(1,u*.03));ln(g,px-r*.42,py,px+r*.42,py,'#1f3326',Math.max(1,u*.03))}
else if(item==='hl:cocoa'){F(g,px-r*.36,py-r*.18,r*.62,r*.54,'#f2efe4');g.strokeStyle='#f2efe4';g.lineWidth=Math.max(1,u*.03);g.beginPath();g.arc(px+r*.28,py+r*.08,r*.18,-1.57,1.57);g.stroke()}
else if(item==='fd:mums'){ell(g,px,py+r*.05,r*.52,r*.42,'#f0a030');ell(g,px-r*.14,py-r*.06,r*.22,r*.18,'#f6cc2a')}
else if(item==='fd:pumpkins'){ell(g,px,py+r*.08,r*.52,r*.4,'#e87a1a');F(g,px-r*.08,py-r*.48,r*.16,r*.22,'#5a8a3a')}
else ell(g,px,py,r*.36,r*.36,col);
}
export function drawWrapMarker(g,x,y,u){
const cx=(x+.5)*u,ty=(y+.72)*u,sx=cx+u*.32,sy=(y+.15)*u,r=u*.2;
F(g,cx-u*.22,ty-u*.11,u*.44,u*.16,'#1f3326');F(g,cx-u*.2,ty-u*.085,u*.4,u*.11,'#f4c542');
poly(g,[[cx+u*.1,ty+u*.02],[cx+u*.28,ty+u*.22],[cx+u*.16,ty+u*.24],[cx+u*.04,ty+u*.05]],'#f4c542','#1f3326',Math.max(1,u*.018));
ell(g,sx,sy,r,r,'#1f3326','#f4c542',Math.max(1.5,u*.04));
F(g,sx-r*.48,sy-r*.42,r*.96,r*.16,'#f2efe4');F(g,sx-r*.48,sy+r*.26,r*.96,r*.16,'#f2efe4');F(g,sx-r*.34,sy-r*.26,r*.68,r*.52,'#f4c542');
ln(g,sx-r*.34,sy-r*.06,sx+r*.34,sy-r*.06,'#1f3326',Math.max(1,u*.02));ln(g,sx-r*.34,sy+r*.12,sx+r*.34,sy+r*.12,'#1f3326',Math.max(1,u*.02));
}
export function drawTeardropBadge(g,x,y,u){
const r=u*.22,T=SURFACE_SHADER_CONFIG.thirst;
g.save();ell(g,x,y,r,r,T.dropBg,T.dropFill,Math.max(1.5,u*.04));
g.fillStyle=T.dropFill;g.beginPath();g.moveTo(x,y-r*.62);g.bezierCurveTo(x+r*.48,y-r*.05,x+r*.52,y+r*.56,x,y+r*.58);g.bezierCurveTo(x-r*.52,y+r*.56,x-r*.48,y-r*.05,x,y-r*.62);g.closePath();g.fill();
ell(g,x-r*.14,y+r*.12,r*.11,r*.16,'#e6f8ff');g.restore();
}
const HL_COLS=['#ff5a6a','#ffd860','#6ae0ff','#8aff8a','#ff8ae0','#ffffff'];
export function pieceSprite(item,u,lit,dark,t=0){
const ph=lit?Math.floor(t/400)%6:0,w=u*(item==='hl:arch'?1.4:item==='hl:rose'?1.8:1.1),h=u*(item==='hl:rose'?3.2:item==='hl:pole'?2.0:item==='hl:arch'?1.7:1.2);
const c=cached(`pc|${item}|${lit?1:0}|${dark?1:0}|${ph}|${u}`,w,h,(g)=>{
const cx=w/2,by=h-u*.05,gl=glz(.3),lw=Math.max(1,u*.022);
const bulb=(x,y,i,r=.045)=>{
const dead=dark&&i%3===0,col=dead?'#3d3a36':HL_COLS[(i+ph)%6];
if(lit&&!dead){ell(g,x,y,u*r*2.8,u*r*2.8,rgba(col,.18));ell(g,x,y,u*r*1.65,u*r*1.65,rgba(col,.38));ell(g,x,y,u*r,u*r,mix(col,'#ffffff',.45))}
else{ell(g,x,y,u*r,u*r,shade(col,-.32));if(!dead)ell(g,x-u*r*.3,y-u*r*.3,u*r*.34,u*r*.3,rgba('#fffaf0',.36))}
};
g.lineCap='round';
switch(item){
case 'hl:pole':case 'hl:rose':{
const H=h-u*.22,base=item==='hl:rose'?u*.8:u*.45,ns=item==='hl:rose'?14:8;
ell(g,cx,by-u*.02,base*.34,u*.08,'#46413c',gl,lw);
ln(g,cx,by,cx,by-H,'#47433e',u*.06);ln(g,cx-u*.015,by-u*.04,cx-u*.015,by-H,'#7c766d',u*.02);
for(let s=0;s<ns;s++){
const a=(s/(ns-1))*2-1,ex=cx+a*base,mx=cx+a*base*.44,myy=by-H*.44;
qc(g,cx,by-H,mx,myy,ex,by,lit?rgba('#ffe8a0',.42):'rgba(66,49,36,0.34)',Math.max(1,u*.016));
for(let j=1;j<7;j++){const tt=j/7,iv=1-tt;bulb(iv*iv*cx+2*iv*tt*mx+tt*tt*ex,iv*iv*(by-H)+2*iv*tt*myy+tt*tt*by,s+j,item==='hl:rose'?.05:.04)}
}
if(item==='hl:rose'){ell(g,cx,by-H,u*.18,u*.18,lit?rgba('#ffd860',.3):rgba('#8a7644',.25));bulb(cx,by-H,0,.11)}
break;
}
case 'hl:set':{
const gx=cx-u*.35,gy=by-u*.7,gw=u*.7,gh=u*.62,bow=lit?'#ff6474':'#8c3e42';
if(lit)F(g,gx,gy,gw,gh,rgba('#ffe29a',.22));
g.strokeStyle=lit?'#e8c45e':'#856e3f';g.lineWidth=u*.052;g.strokeRect(gx,gy,gw,gh);
ln(g,gx,gy+gh,gx,gy,lit?'#fff0b2':'#b2975e',Math.max(1,u*.02));ln(g,gx,gy,gx+gw,gy,lit?'#fff0b2':'#b2975e',Math.max(1,u*.02));
ln(g,cx,gy,cx,gy+gh,lit?'#ffd860':'#7a6539',u*.048);ln(g,gx,gy+gh*.48,gx+gw,gy+gh*.48,lit?'#ffd860':'#7a6539',u*.048);
for(let i=0;i<12;i++)bulb(gx+(i%4)*u*.233,gy+Math.floor(i/4)*u*.31,i);
ell(g,cx-u*.13,by-u*.79,u*.13,u*.075,bow,gl,lw*.8);ell(g,cx+u*.13,by-u*.79,u*.13,u*.075,shade(bow,-.14),gl,lw*.8);
ell(g,cx-u*.16,by-u*.81,u*.055,u*.028,rgba('#fff4f0',.45));break;
}
case 'hl:blossom':{
ln(g,cx,by,cx,by-u*.62,'#385838',u*.052);
ell(g,cx-u*.11,by-u*.28,u*.1,u*.045,'#4b7840');ell(g,cx+u*.1,by-u*.38,u*.09,u*.04,'#365c32');
for(let i=0;i<6;i++){const a=i/6*Math.PI*2,pc=lit?HL_COLS[(ph+(i%2?2:4))%6]:'#766478',px=cx+Math.cos(a)*u*.22,py=by-u*.75+Math.sin(a)*u*.18;if(lit)ell(g,px,py,u*.18,u*.14,rgba(pc,.24));ell(g,px,py,u*.14,u*.1,pc,gl,lw*.7);ell(g,px-u*.03,py-u*.025,u*.06,u*.04,rgba('#ffffff',lit?.48:.25))}
ell(g,cx,by-u*.75,u*.1,u*.1,lit?'#fffef4':'#9a947c',gl,lw*.7);break;
}
case 'hl:arch':{
const ax0=u*.12,ax1=w-u*.12,ay0=by-u*.88,ap=by-h*1.04;
g.strokeStyle='#4c575e';g.lineWidth=u*.08;g.beginPath();g.moveTo(ax0,by);g.lineTo(ax0,ay0);g.quadraticCurveTo(cx,ap,ax1,ay0);g.lineTo(ax1,by);g.stroke();
g.strokeStyle=lit?'#c4ecff':'#8d9ca4';g.lineWidth=u*.032;g.beginPath();g.moveTo(ax0-u*.015,by);g.lineTo(ax0-u*.015,ay0);g.quadraticCurveTo(cx,ap-u*.02,ax1-u*.015,ay0);g.stroke();
for(let i=0;i<11;i++){const tt=i/10;bulb(ax0+(ax1-ax0)*tt,ay0-Math.sin(tt*Math.PI)*(h*.55-u*.45),i%2?2:5)}
break;
}
case 'hl:cocoa':{
if(lit)F(g,cx-u*.4,by-u*.74,u*.8,u*.32,rgba('#ffcf78',.36));
for(const s of [-1,1]){F(g,cx+s*u*.4-u*.035,by-u*.78,u*.07,u*.74,'#5c3d24');F(g,cx+s*u*.4-u*.035,by-u*.78,u*.024,u*.72,'#8b6542')}
const cw=u*.88,ch=u*.4,cx0=cx-cw/2,cy0=by-ch-u*.02;
for(let i=0;i<5;i++)F(g,cx0+i*cw/5,cy0,cw/5+.5,ch,shade('#7e5838',((i*3)%3-1)*.07));
F(g,cx0-u*.03,cy0-u*.04,cw+u*.06,u*.06,'#b48b5e');F(g,cx0-u*.03,cy0-u*.04,cw+u*.06,u*.02,rgba('#f0d8b2',.45));
g.strokeStyle=gl;g.lineWidth=lw;g.strokeRect(cx0,cy0,cw,ch);
for(const ox of [-.14,.1]){F(g,cx+ox*u,cy0-u*.12,u*.09,u*.09,'#e8dfd0');qc(g,cx+(ox+.045)*u,cy0-u*.14,cx+(ox+.01)*u,cy0-u*.22,cx+(ox+.07)*u,cy0-u*.3,rgba('#fffaf0',.48),Math.max(1,u*.018))}
poly(g,[[cx-u*.52,by-u*.76],[cx,by-u*1.06],[cx+u*.52,by-u*.76]],'#4a5356',gl,lw);
poly(g,[[cx-u*.52,by-u*.76],[cx,by-u*1.06],[cx,by-u*.76]],'#5e6a6d');
for(const fx of [-.3,-.15,.15,.3])ln(g,cx,by-u*1.05,cx+fx*u,by-u*.76,rgba('#2c3336',.45),Math.max(1,u*.016));
F(g,cx-u*.52,by-u*.78,u*1.04,u*.05,'#926a44');
for(let i=0;i<6;i++){
const lx=cx-u*.42+i*u*.168,ly=by-u*.74,dead=dark&&i%3===0;
if(lit&&!dead){ell(g,lx,ly,u*.115,u*.115,rgba('#ffcf78',.22));ell(g,lx,ly,u*.068,u*.068,rgba('#ffe498',.44));ell(g,lx,ly,u*.042,u*.042,'#fff4cc')}
else{ell(g,lx,ly,u*.04,u*.04,dead?'#3d3a36':'#947438');if(!dead)ell(g,lx-u*.012,ly-u*.012,u*.014,u*.012,rgba('#fffaf0',.38))}
}
break;
}
case 'fd:mums':{
poly(g,[[cx-u*.3,by-u*.32],[cx+u*.3,by-u*.32],[cx+u*.22,by],[cx-u*.22,by]],'#875c3c',gl,lw);
poly(g,[[cx+u*.04,by-u*.32],[cx+u*.3,by-u*.32],[cx+u*.22,by],[cx+u*.04,by]],rgba('#3e2818',.28));
F(g,cx-u*.32,by-u*.35,u*.64,u*.055,'#ad7e56');pad(g,cx,by-u*.49,u*.42,u*.29,'#3e6e2e',lw,gl);
for(let i=0;i<18;i++){const bx=cx+(noise(i,1)-.5)*u*.68,byy=by-u*.49+(noise(i,2)-.5)*u*.38;ell(g,bx,byy,u*.064,u*.058,['#e8a020','#c84a2a','#f4d040'][i%3]);ell(g,bx-u*.02,byy-u*.02,u*.026,u*.022,rgba('#fff8e0',.5))}
break;
}
case 'fd:pumpkins':{
for(const [gx,gy,rx,ry,col] of [[-.2,.18,.26,.18,'#e4761c'],[.22,.14,.18,.13,'#eda032'],[0,.4,.2,.15,'#d4661a'],[.3,.32,.085,.065,'#e8e0c4']]){
const x0=cx+gx*u,y0=by-gy*u,a=rx*u,b=ry*u;
ell(g,x0,y0,a,b,col,gl,lw);ell(g,x0+a*.24,y0+b*.14,a*.62,b*.72,rgba(shade(col,-.28),.55));ell(g,x0-a*.26,y0-b*.22,a*.42,b*.42,rgba(shade(col,.28),.7));
g.strokeStyle=rgba('#5a2e10',.24);g.lineWidth=Math.max(1,u*.015);
for(const s of [-.36,.36]){g.beginPath();g.ellipse(x0+a*s*.3,y0,a*.36,b*.94,0,0,Math.PI*2);g.stroke()}
}
for(const [ox,oy] of [[-.2,.34],[0,.54],[.22,.26]])qc(g,cx+ox*u,by-oy*u,cx+(ox+.02)*u,by-(oy+.06)*u,cx+(ox+.05)*u,by-(oy+.07)*u,'#536b2c',Math.max(1.5,u*.036));
break;
}
}
});
return {c,ox:-w/2,oy:-h};
}
export function drawWrap(g,x,y,u,lit,dark,t){
const cx=(x+.5)*u,top=(y-1.3)*u,bot=(y+.7)*u,ph=lit?Math.floor(t/400):0;
for(let i=0;i<26;i++){
const tt=i/26,yy=top+(bot-top)*tt,xx=cx+Math.sin(tt*18)*u*(.25+tt*.55),col=dark&&i%3===0?'#3a3a3a':HL_COLS[(i+ph)%6];
if(lit&&!(dark&&i%3===0))ell(g,xx,yy,u*.1,u*.1,rgba(col,.3));
ell(g,xx,yy,u*.04,u*.04,lit?col:shade(col,-.4));
}
}
export function bollardSprite(u,lit=false){
const w=Math.max(8,Math.round(u*.62)),h=Math.max(12,Math.round(u*.99));
const c=cached(`bl|${lit?1:0}|${u}`,w,h,(g)=>{
const gl=glz(.3),lw=Math.max(1/u,.02);
g.save();g.translate(w/2,h-u*.04);g.scale(u,u);
ell(g,0,-.03,.13,.055,'#594c40',gl,lw*.8);
F(g,-.045,-.64,.09,.61,'#634733');F(g,-.045,-.64,.032,.6,'#967250');F(g,.02,-.64,.025,.6,'#433022');
if(lit)ell(g,0,-.66,.2,.12,rgba('#ffe39c',.36));
F(g,-.07,-.72,.14,.11,lit?'#fff0b8':'#b7c4ba');F(g,-.07,-.72,.05,.11,lit?'#fff':'#dce6df');
g.strokeStyle=gl;g.lineWidth=lw*.8;g.strokeRect(-.07,-.72,.14,.11);
poly(g,[[-.24,-.72],[0,-.94],[.24,-.72]],'#7d5638',gl,lw);poly(g,[[-.24,-.72],[0,-.94],[0,-.72]],'#b28255');
poly(g,[[.04,-.88],[.2,-.74],[.09,-.74]],rgba('#5f7d67',.55));ell(g,0,-.94,.04,.03,'#b88a5a',gl,lw*.7);
g.restore();
});
return {c,ox:-w/2,oy:-h+u*.04,hUnits:.95};
}
export function peafowlSprite(b,u,frame){
const fan=b.mode==='fan',male=b.sex==='m',s=u*(fan?1.45/2.2:male?1.0/1.6:.78/1.6);
const w=s*(fan?2.2:1.6),h=s*(fan?1.9:1.2);
const c=cached(`pf|${b.sex}|${fan?1:0}|${b.face}|${frame}|${u}`,w,h,(g)=>{
const u=s;
if(b.face==='left'){g.translate(w,0);g.scale(-1,1)}
const by=h-u*.05,bx=w*(fan?.5:.55),gl=glz(.3),lw=Math.max(1,u*.024);
if(male&&fan){
for(let i=0;i<19;i++){const a=Math.PI+(i/18)*Math.PI,R=u*.95;ln(g,bx,by-u*.4,bx+Math.cos(a)*R,by-u*.4+Math.sin(a)*R*.95,i%2?'#34683a':'#447e48',u*.05)}
for(let ring=0;ring<3;ring++)for(let i=0;i<9+ring*3;i++){const a=Math.PI+((i+.5)/(9+ring*3))*Math.PI,R=u*(.45+ring*.25),ex=bx+Math.cos(a)*R,ey=by-u*.4+Math.sin(a)*R*.95;ell(g,ex,ey,u*.1,u*.12,'#2f7a4a');ell(g,ex,ey,u*.065,u*.08,'#d8b030');ell(g,ex,ey,u*.04,u*.05,'#2a4aa8');ell(g,ex,ey,u*.02,u*.025,'#101830')}
}else if(male){
g.fillStyle='#2f6a3a';g.beginPath();g.moveTo(bx-u*.1,by-u*.32);g.quadraticCurveTo(bx-u*.7,by-u*.25,bx-u*.95,by-u*.08);g.lineTo(bx-u*.9,by-u*.02);g.quadraticCurveTo(bx-u*.5,by-u*.1,bx-u*.05,by-u*.18);g.fill();g.strokeStyle=gl;g.lineWidth=lw;g.stroke();
for(let i=0;i<4;i++){const ex=bx-u*(.35+i*.16),ey=by-u*(.19-i*.03);ell(g,ex,ey,u*.04,u*.03,'#d8b030');ell(g,ex,ey,u*.02,u*.015,'#2a4aa8')}
}else{g.fillStyle='#8a7a62';g.beginPath();g.moveTo(bx-u*.1,by-u*.3);g.lineTo(bx-u*.45,by-u*.22);g.lineTo(bx-u*.1,by-u*.16);g.fill();g.strokeStyle=gl;g.lineWidth=lw;g.stroke()}
const body=male?'#1f4ab0':'#9a8a72',neck=male?'#2a5ac8':'#5a8a6a',peck=b.mode==='peck'&&frame%2===1;
for(const lx of [-.06,.06])ln(g,bx+lx*u,by-u*.2,bx+lx*u+(b.mode==='walk'?(frame%2?.05:-.05)*u:0),by,'#8a8278',u*.03);
ell(g,bx,by-u*.32,u*.2,u*.15,body,gl,lw);ell(g,bx-u*.05,by-u*.36,u*.1,u*.06,shade(body,.22));
const hx=bx+u*(peck?.3:.16),hy=by-u*(peck?.22:.68);
g.lineCap='round';qc(g,bx+u*.1,by-u*.38,bx+u*.18,by-u*.5,hx,hy,neck,u*.08);
ell(g,hx,hy,u*.07,u*.06,neck,gl,lw);ell(g,hx+u*.03,hy-u*.01,u*.015,u*.015,'#ffffff');
poly(g,[[hx+u*.06,hy],[hx+u*.13,hy+u*.02],[hx+u*.06,hy+u*.03]],'#c8b088');
for(let i=-1;i<=1;i++){ln(g,hx,hy-u*.05,hx+i*u*.04,hy-u*.15,neck,Math.max(1,u*.012));ell(g,hx+i*u*.04,hy-u*.16,u*.018,u*.018,neck)}
});
return {c,ox:-w*(fan?.5:.55),oy:-h};
}
