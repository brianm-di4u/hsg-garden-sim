export function rnd(o){o.rs=(o.rs+0x6D2B79F5)|0;let t=o.rs;t=Math.imul(t^(t>>>15),1|t);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;}
export function hash(...parts){const s=parts.join('|');let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193);}return h>>>0;}
export const stream=(...parts)=>({rs:hash(...parts)|0});
export const ri=(o,a,b)=>a+Math.floor(rnd(o)*(b-a+1));
export const pick=(o,arr)=>arr[Math.floor(rnd(o)*arr.length)];
export const chance=(o,p)=>rnd(o)<p;
export const noise=(x,y,k=0)=>(hash(x,y,k)%1000)/1000;
