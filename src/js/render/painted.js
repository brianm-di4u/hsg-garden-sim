import {img,hasArt,manifest} from './assets.js';
import {cached} from './art.js';
import {composeCell,CELL_W,CELL_H} from './sprites.js';
import {SKINS} from '../sim/data.js';
import {SURFACE_SHADER_CONFIG} from './palette.js';
export function buildingArt(b){
if(b.id==='grooms')return hasArt('bld-brides')?{name:'bld-brides',flip:true,tint:['#5a6d7e',0.24]}:null;
const name='bld-'+b.id;return hasArt(name)?{name,flip:false}:null;
}
export function buildingNames(){return new Set(Object.keys(manifest()).filter((n)=>n.startsWith('bld-')));}
export const SIGN_ANCHOR={
welcome:{fx:0.5,fy:0.566,fw:0.142,fs:0.22,fg:'#2c1d12',bg:null,rot:0},
cafe:{fx:0.724,fy:0.593,fw:0.22,fs:0.24,fg:'#2c1d12',bg:null,rot:0.24},
storage:{fx:0.428,fy:0.476,fw:0.255,fs:0.26,fg:'#2c1d12',bg:null,rot:0.11},
greenhouse:{fx:0.5,fy:0.34,fw:0.44,fs:0.28,fg:'#f2efe4',bg:'#1f3326',border:'#c8a66a',rot:0},
barn:{fx:0.5,fy:0.45,fw:0.36,fs:0.28,fg:'#f2efe4',bg:'#1f3326',border:'#c8a66a',rot:0},
};
export const BLD_VISUAL={carillon:1.55,restroom:3.5};
export function scaled(name,w,h,flip=false,tint=null){
const im=img(name);if(!im)return null;
w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));
return cached(`img|${name}|${w}|${h}|${flip?1:0}|${tint?tint.join():''}`,w,h,(g)=>{
let src=im,sw=im.naturalWidth,sh=im.naturalHeight;
while(sw/2>=w&&sh/2>=h){const c=document.createElement('canvas');c.width=Math.ceil(sw/2);c.height=Math.ceil(sh/2);const cg=c.getContext('2d');cg.imageSmoothingQuality='high';cg.drawImage(src,0,0,c.width,c.height);src=c;sw=c.width;sh=c.height;}
g.imageSmoothingQuality='high';
if(flip){g.translate(w,0);g.scale(-1,1);}
g.drawImage(src,0,0,w,h);
if(tint){
g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='color';g.globalAlpha=tint[1];g.fillStyle=tint[0];g.fillRect(0,0,w,h);
if(tint[2]){g.globalCompositeOperation=tint[2]>0?'screen':'multiply';g.globalAlpha=Math.abs(tint[2]);g.fillStyle=tint[2]>0?'#fff6dc':'#2a1812';g.fillRect(0,0,w,h);}
g.globalAlpha=1;g.globalCompositeOperation='destination-in';if(flip){g.translate(w,0);g.scale(-1,1);}g.drawImage(src,0,0,w,h);
}
});
}
const aspect=(name)=>{const im=img(name);return im?im.naturalHeight/im.naturalWidth:1;};
export function buildingBounds(b,u){
const a=buildingArt(b);if(!a||!img(a.name))return null;
const vw=BLD_VISUAL[b.id]||b.w,w=vw*u,h=w*aspect(a.name);
return {a,x:(b.x+(b.w-vw)/2)*u,y:(b.y+b.h)*u-h,w,h};
}
export function buildingSprite(b,u,snow=false){
const bb=buildingBounds(b,u);if(!bb)return null;
const {a,x,y,w,h}=bb,tint=a.tint||b.tint||null,ra=SURFACE_SHADER_CONFIG.snowRoof[b.id]??SURFACE_SHADER_CONFIG.snowRoof.default;
return {c:snow?snowy(a.name,w,h,a.flip,tint,ra):scaled(a.name,w,h,a.flip,tint),x,y,w,h};
}
export function snowy(name,w,h,flip=false,tint=null,ra=SURFACE_SHADER_CONFIG.snowRoof.default){
const base=scaled(name,w,h,flip,tint);if(!base)return null;
const tk=tint?tint.join():'',ak=Math.round(ra*100);
return cached(`snow|${name}|${Math.round(w)}|${flip?1:0}|${tk}|${ak}`,base.width,base.height,(g)=>{
g.drawImage(base,0,0);g.globalCompositeOperation='screen';
const gr=g.createLinearGradient(0,0,0,base.height*0.42);
gr.addColorStop(0,`rgba(235,240,248,${ra.toFixed(2)})`);gr.addColorStop(0.7,`rgba(225,232,242,${(ra*0.65).toFixed(2)})`);gr.addColorStop(1,'rgba(225,232,242,0)');
g.fillStyle=gr;g.fillRect(0,0,base.width,base.height);g.globalCompositeOperation='destination-in';g.drawImage(base,0,0);
});
}
export const TREE={pine:{w:2.15},oak:{w:2.55},hickory:{w:2.45},cypress:{w:1.85},magnolia:{w:2.1},dogwood:{w:1.85},redbud:{w:1.85},jmaple:{w:1.75}};
const TREE_VARY=[0.88,0.94,1,1.06,1.12];
export const FALL_GLAZE={'tree-jmaple-fa':[['#7c1a18',0.16,-0.06],null,['#f06c28',0.16,0.06]],'tree-oak-fa':[['#7e401a',0.16,-0.06],null,['#eab034',0.16,0.06]],'tree-dogwood-fa':[['#761e1c',0.16,-0.06],null,['#dc5e30',0.16,0.06]]};
export function treeArt(kind,sea){
if(kind==='oak'||kind==='hickory')return 'tree-oak-'+(sea||'su');
if(kind==='pine')return 'tree-pine';
if(kind==='magnolia')return 'tree-magnolia';
if(hasArt(`tree-${kind}-${sea}`))return `tree-${kind}-${sea}`;
return hasArt('tree-'+kind)?'tree-'+kind:null;
}
export function treeSprite(kind,sea,u,x=0,y=0){
const name=treeArt(kind,sea);if(!name||!img(name))return null;
const vary=TREE_VARY[Math.abs(x*7+y*13)%TREE_VARY.length],w=(TREE[kind]||TREE.oak).w*u*vary,h=w*aspect(name);
const flip=(Math.abs(x*5+y*3)&1)===1,fg=FALL_GLAZE[name],gi=fg?Math.abs(x*11+y*17)%3:-1;
const tint=name==='tree-oak-su'?['#3f7a2a',0.38]:name==='tree-oak-sp'?['#7cc048',0.45]:fg?fg[gi]:null;
return {c:scaled(name,w,h,false,tint),ox:-w/2,oy:-h,flip,glaze:gi};
}
const PROP_IMG={bench:'street-bench'};
export const PROP={rock:0.95,sign:0.95,bench:1.25};
export function rockTransform(x=0,y=0){
return {flip:(Math.abs(x*5+y*3)&1)===1,rot:[-12,0,12][Math.abs(x*11+y*7)%3]*Math.PI/180,sx:+(0.85+(Math.abs(x*7+y*13)%12)*(0.33/11)).toFixed(3),sy:+(0.82+(Math.abs(x*13+y*5)%11)*(0.3/10)).toFixed(3),moss:Math.abs(x*17+y*19)%3===0};
}
export function propSprite(t,u,x=0,y=0){
const w0=PROP[t],name=PROP_IMG[t]||t;if(!w0||!img(name))return null;
const w=w0*u,h=w*aspect(name);
if(t==='rock'){const tf=rockTransform(x,y);return {c:scaled(name,w,h,false,tf.moss?['#5a6e38',0.24,-0.04]:null),ox:-w/2,oy:-h,...tf};}
return {c:scaled(name,w,h,false),ox:-w/2,oy:-h,flip:t!=='sign'&&(Math.abs(x+y)&1)===1};
}
export const ANIMAL_W={peacock:1,'peacock-fan':1.45,peahen:0.78};
export function animalSprite(kind,face,u){
const name='animal-'+kind;if(!img(name))return null;
const w=(ANIMAL_W[kind]||1)*u,h=w*aspect(name);
return {c:scaled(name,w,h,false),ox:-w/2,oy:-h,flip:face==='left'};
}
export const peopleReady=()=>!!(img('chars-trousers')&&img('chars-dress')&&img('chars-overlay'));
export const FEET=164/192;
export function personSprite(id,look,face,frame,u){
if(!peopleReady())return null;
const w=Math.round(u*1.3),h=Math.round(w*CELL_H/CELL_W),flip=face==='right',kf=flip?'left':face;
const c=cached(`pp|${id}|${kf}|${frame}|${w}`,w,h,(g)=>{
const cell=composeCell({trousers:img('chars-trousers'),dress:img('chars-dress'),overlay:img('chars-overlay')},kf==='up'?{...look,glasses:false}:look,SKINS[look.skin??1],kf,frame);
let src=cell,sw=CELL_W;
while(sw/2>=w){const t=document.createElement('canvas');t.width=Math.ceil(src.width/2);t.height=Math.ceil(src.height/2);const tg=t.getContext('2d');tg.imageSmoothingQuality='high';tg.drawImage(src,0,0,t.width,t.height);src=t;sw=t.width;}
g.imageSmoothingQuality='high';g.drawImage(src,0,0,w,h);
});
return {c,ox:-w/2,oy:-h*FEET,flip};
}
export {hasArt};
