// 音響工房向け。再生、音声経路、音源の管理は呼び出し側に任せる。
(function(global){
'use strict';
function parseLyrics(value){
 const lines=String(value||'').replace(/^\uFEFF/,'').split(/\r?\n/);
 const cues=[], plain=[];
 let offset=0;
 for(const line of lines){
  const shift=line.match(/^\s*\[offset:([+-]?\d+)\]/i);
  if(shift){offset=Number(shift[1])/1000;continue}
  const tags=/\[(\d+):(\d{1,2}(?:\.\d+)?)\]/g;
  const text=line.replace(tags,'').trim();
  if(!/^\[\w+:.*\]$/.test(text)&&text)plain.push(text);
  for(const m of line.matchAll(tags))cues.push({time:+m[1]*60+(+m[2]),text});
 }
 return {cues:cues.sort((a,b)=>a.time-b.time),plain,offset};
}
function mount(host,{audio,analyser=null,lyrics='',particles=9200}={}){
 if(!host||!audio)throw Error('表示領域と再生要素が必要です');
 const el=document.createElement('div');
 el.style.cssText='width:100%;height:100%;position:relative;overflow:hidden;background:#030510';
 host.append(el);
 const root=el.attachShadow({mode:'open'});
 root.innerHTML=`<style>canvas{display:block;width:100%;height:100%}
 div{position:absolute;left:4%;right:4%;bottom:6%;text-align:center;pointer-events:none;color:white;text-shadow:0 2px 8px #000,0 1px 3px #000;font:600 23px/1.45 system-ui;overflow-wrap:anywhere;text-wrap:balance;white-space:pre-line}</style><canvas></canvas><div></div>`;
 const c=root.querySelector('canvas'),g=c.getContext('2d'),caption=root.querySelector('div');
 const sin=Math.sin,cos=Math.cos,R=Math.random;
 let W,H,D,S,T=1,v=0,pulse=0,hold=false,last=0,k=0,an,buf,raf,disposed=false,visible=true;
 let lines=parseLyrics(lyrics),index=0,previous=null,enabled=true,adjust=0;
 function display(){
  let text='';
  if(enabled){
   if(lines.cues.length){
    const t=audio.currentTime+lines.offset+adjust;
    let l=0,r=lines.cues.length;
    while(l<r){const mid=(l+r)>>1;if(lines.cues[mid].time<=t)l=mid+1;else r=mid}
    text=lines.cues[l-1]?.text||'';
   }else text=lines.plain[index]||'';
  }
  if(text===previous)return;
  previous=text;caption.textContent=text;
  let size=Math.max(15,Math.min(42,el.clientWidth*.045,el.clientHeight*.072));
  caption.style.fontSize=size+'px';
  while(size>12&&caption.scrollHeight>size*2.95){size-=1;caption.style.fontSize=size+'px'}
 }
 function fit(){
  D=Math.min(2,devicePixelRatio||1,1320/Math.max(1,el.clientWidth,el.clientHeight));
  W=c.width=Math.max(1,el.clientWidth*D);H=c.height=Math.max(1,el.clientHeight*D);
  S=Math.min(W*.312,H*.258);previous=null;display()
 }
const palettes=[['青紫','#379eff','#974dff','#60f6ff','#fffaff'],['琥珀','#ff6019','#df2147','#ffc257','#fff8dd'],['白銀','#738cb4','#94aec6','#d6fdff','#ffffff']];
const P=Array.from({length:Math.max(500,Math.min(9200,particles))},(_,i)=>{let z=R()*2-1,u=R()*6.283,r=Math.sqrt(1-z*z),d=(R()+R()+R()-1.5)*(i%9?.105:.57);return [r*cos(u),z,r*sin(u),d,R()*6.28,R()*6.283,Math.sqrt(R())]});
let layer=document.createElement('canvas'),ctx=layer.getContext('2d');layer.width=layer.height=420;
let glow=document.createElement('canvas'),fog=glow.getContext('2d');glow.width=glow.height=72;
let spectrum,base=0,prev=0,lastHit=-1000,burst=0,strong=0;
function beat(level,now,dt){
 const delta=level-prev;
 const hit=now-lastHit>165 && level>.009 && delta>Math.max(.003,base*.12) && level>base*1.24;
 base+=(level-base)*(1-Math.exp(-dt/.17));prev=level;
 if(hit){lastHit=now;return Math.min(1.2,.56+delta*3+level*.95)}
 return 0
}
function scatter(power){burst=0;strong=power}
function setAnalyser(value){
 an=value;prev=base=0;
 if(an){buf=new Uint8Array(an.fftSize);spectrum=new Float32Array(an.frequencyBinCount)}
}
function draw(now){
 if(disposed||!visible)return;
 raf=requestAnimationFrame(draw);if(now-last<30)return;
 display();
 if(an&&buf.length!==an.fftSize)setAnalyser(an);
let dt=Math.min(.06,(now-last)*.001);last=now;
let amp=.05+.045*sin(T*3);
if(an&&(!audio.paused)){an.getByteTimeDomainData(buf);let sum=0;for(let b of buf)sum+=(b-128)**2;amp=Math.min(1,Math.sqrt(sum/buf.length)*.055)}
if(an&&(!audio.paused)){
 an.getFloatFrequencyData(spectrum);
 let energy=0,bin=an.context.sampleRate/an.fftSize;
 for(let n=Math.max(1,Math.ceil(32/bin));n*bin<=145;n++)energy+=10**(spectrum[n]/10);
 let power=beat(Math.sqrt(energy),now,dt);
 if(power)scatter(power)
}else{prev=base=0}
paint(g,W,H,D,S,dt,amp,H*.5)
}
function paint(g,W,H,D,S,dt,amp,cy){
burst+=dt;
let blast=strong*Math.min(1,burst/.105)**.65*Math.exp(-Math.max(0,burst-.105)*4.9);
v+=(amp-v)*(amp>v?.48:.12);pulse=hold?1:pulse*.92;let e=v+.8*pulse;T+=dt*(.54+e*.7);
let t=T,co=cos(t*.5),si=sin(t*.5),pal=palettes[k],s=S*(1+.145*e+.035*sin(t*2));
g.globalCompositeOperation='source-over';g.fillStyle='#030510';g.fillRect(0,0,W,H);
let bg=g.createRadialGradient(W/2,cy,0,W/2,cy,s*2.05);bg.addColorStop(0,pal[1]+'39');bg.addColorStop(.56,pal[2]+'17');bg.addColorStop(1,'transparent');g.fillStyle=bg;g.fillRect(0,0,W,H);
ctx.clearRect(0,0,420,420);ctx.globalCompositeOperation='source-over';g.globalCompositeOperation='lighter';
for(let i=0;i<P.length;i++){
let [x,y,z,d,h,phase,spread]=P[i],u=x*co+z*si,w=z*co-x*si;
let f=sin(3*u+2*y+t+1.3*sin(w*3-t))*.16+cos(4*y-w*3-t*1.45)*.128+sin(5*w+u*4+t*1.3)*.085+sin(9*y+3*u+t*2)*(.036+e*.045);
let r=.92+f+d*(1+.55*e)+.032*sin(h+t*2),q=y*.76+.45*sin(t+w*2)+.24*sin(u*3+t),X=(u*cos(q)-y*sin(q))*r,Y=(u*sin(q)+y*cos(q))*r;
// Keep the offset attached to each grain, so the mist drifts without flicker.
let core=1/(1+3.8*(X*X+Y*Y));
let drift=phase+t*(.17+.12*z)+.32*sin(t*.7+h);
let dust=spread*(.112+.193*core);
X+=dust*cos(drift);Y+=dust*sin(drift);
let fly=0;
if(i%4===1 && blast>.008){
 let speed=.24+.98*(h/6.283)**2,angle=.35*sin(7*h+burst*3)*blast;
 fly=blast*speed;
 let dx=X*cos(angle)-Y*sin(angle),dy=Y*cos(angle)+X*sin(angle);
 X+=fly*(dx+.13*sin(19*h));Y+=fly*(dy+.13*cos(17*h));
}
let j=i%14===0?4:Y+.35*u+.31*sin(t+w*3)>.16?2:w+.5*X>.25?3:1;
if(i%100===0){X=x*W/s*.55;Y=y*H/s*.55+.07*sin(h+t)}
ctx.globalAlpha=1-.52*core;ctx.fillStyle=pal[j]+'22';ctx.fillRect(210+X*129,210+Y*129,2,2);
let size=(i%31===0?1.68:i%7===0?1.2:.82)*D*(1.1+.29*w+.24*sin(h+t*3)+e*.22);
if(fly<.06)size*=1-.18*core;
if(fly>.06){
 size*=1+fly*.8;
 g.fillStyle=pal[i%12===1?4:j];g.globalAlpha=Math.min(.96,.56+fly);
 if(burst<.16)for(let tail=1;tail<=3;tail++){
 let z=s*(1-.022*tail*fly);g.fillRect(W/2+z*X,cy+z*Y,size*.68,size*.68)
 }
}else g.fillStyle=pal[j];
g.globalAlpha=fly>.06?.95:(i%7===0?.87:.44)*(.73+.27*sin(h+2*t));g.fillRect(W/2+s*X,cy+s*Y,size,size)
}
let L=s*420/129;fog.clearRect(0,0,72,72);fog.drawImage(layer,0,0,72,72);
g.globalAlpha=.38;
for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)g.drawImage(glow,W/2-L/2+i*s*.033,cy-L/2+j*s*.033,L,L);
g.globalAlpha=1
}
 const ro=new ResizeObserver(fit);ro.observe(el);
 const io=new IntersectionObserver(entries=>{
  visible=entries[entries.length-1].isIntersecting;
  cancelAnimationFrame(raf);if(visible&&!disposed)raf=requestAnimationFrame(draw);
 });io.observe(el);
 fit();setAnalyser(analyser);raf=requestAnimationFrame(draw);
 const tap=()=>scatter(1);c.addEventListener('pointerdown',tap);
 function reset(){index=0;prev=base=strong=0;display()}
 audio.addEventListener('seeked',display);audio.addEventListener('emptied',reset);
 return {
  setAnalyser,
  setPalette(colors){
   if(!Array.isArray(colors)||colors.length!==4||!colors.every(s=>/^#[0-9a-f]{6}$/i.test(s)))throw Error('色は #RRGGBB 形式で4色指定してください');
   palettes[3]=['自由色',...colors];k=3
  },
  preset(n){if([0,1,2].includes(n))k=n;return palettes[k].slice(1)},
  setLyrics(value){lines=parseLyrics(value);index=0;adjust=0;display();return lines.cues.length?'timed':lines.plain.length?'manual':'empty'},
  showLyrics(on){enabled=!!on;display()},
  shift(seconds){adjust=Number(seconds)||0;display()},
  step(n){index=Math.max(0,Math.min(lines.plain.length-1,index+n));display()},
  destroy(){disposed=true;cancelAnimationFrame(raf);ro.disconnect();io.disconnect();audio.removeEventListener('seeked',display);audio.removeEventListener('emptied',reset);c.removeEventListener('pointerdown',tap);an=null;el.remove()}
 }
}
global.MiraiMist={mount,parseLyrics};
})(window);
