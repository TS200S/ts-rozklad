/* ===== Новий рік: відлік, салют і «2027» з крапок ===== */
(function(){
const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const COL=['#ffd23f','#ff6b8b','#5aa0f0','#4dd4ac','#c792ea','#ffffff'];
let el=null,raf=0;
const SPR={};
window.nyDot=function(g,x,y,r,c){let s=SPR[c];if(!s){s=SPR[c]=document.createElement('canvas');s.width=s.height=32;const q=s.getContext('2d'),gr=q.createRadialGradient(16,16,0,16,16,16);
  q.fillStyle=c;q.beginPath();q.arc(16,16,16,0,7);q.fill();q.globalCompositeOperation='destination-in';gr.addColorStop(0,'#000');gr.addColorStop(.56,'#000');gr.addColorStop(.66,'rgba(0,0,0,.22)');gr.addColorStop(1,'rgba(0,0,0,0)');q.fillStyle=gr;q.fillRect(0,0,32,32)}
  const d=r*3.4;g.drawImage(s,x-d/2,y-d/2,d,d)};
/* поки свято на весь екран, усе під ним не малюється */
let calm=0;window.nyCalm=on=>{clearTimeout(calm);if(on)calm=setTimeout(()=>document.body.classList.add('ny-open'),650);else document.body.classList.remove('ny-open')};
/* звуки генеруються тут же, без файлів; типово вимкнені */
let ac=null,noise=null,soundOn=true,lastBoom=0;try{soundOn=localStorage.getItem('ts_ny_sound')!=='0'}catch(e){}
function audio(){const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;if(!ac){ac=new A();noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}if(ac.state==='suspended')ac.resume();return ac}
function hit(type,freq,vol,len,when=0){const t=ac.currentTime+when,src=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();src.buffer=noise;f.type=type;f.frequency.value=freq;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+len);src.connect(f).connect(g).connect(ac.destination);src.start(t,Math.random()*.4,len)}
/* дзвіночки при відкритті подарунка */
function chime(){if(!soundOn||!audio())return;[784,988,1175,1568,1976].forEach((hz,i)=>{const t=ac.currentTime+i*.09,o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=hz;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.12,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.9);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+1)})}
/* вібрація: лише Android, лише після дотику, не при «менше руху» */
let lastBuzz=0;function buzz(p){const n=performance.now();if(still()||n-lastBuzz<600||!navigator.vibrate||(navigator.userActivation&&!navigator.userActivation.hasBeenActive))return;lastBuzz=n;try{navigator.vibrate(p)}catch(e){}}
window.nyOpen=()=>{chime();buzz([25,60,25,60,45])};
function sound(crackle){if(!soundOn||!audio())return;const now=performance.now();if(now-lastBoom<140)return;lastBoom=now;
  hit('lowpass',260+Math.random()*240,.32,.55);if(crackle)for(let i=0;i<12;i++)hit('highpass',2600,.05,.04,.25+Math.random()*.5)}
const season=d=>(d.getMonth()===11&&d.getDate()>=25)||(d.getMonth()===0&&d.getDate()<=7);
const target=d=>d.getMonth()===11?d.getFullYear()+1:d.getFullYear();
function close(){if(!el)return;nyCalm(false);cancelAnimationFrame(raf);const x=el;el=null;x.classList.add('out');setTimeout(()=>x.remove(),600)}
window.newYearShow=function(opts={}){
  close();const year=target(new Date()),count=opts.count||0;
  el=document.createElement('div');el.id='ny-show';el.setAttribute('role','dialog');el.setAttribute('aria-label','З Новим роком');
  el.innerHTML='<canvas></canvas><div class="ny-text"><b>З Новим роком!</b><span>Нехай у '+year+' все вдається</span></div><small>Торкнись неба, щоб запустити свій залп</small><button type="button">Закрити</button>';
  document.body.appendChild(el);nyCalm(true);el.querySelector('button').onclick=close;el.querySelector('button').focus();
  if(still()){el.classList.add('msg','still');return}
  const cv=el.querySelector('canvas'),g=cv.getContext('2d'),k=Math.min(devicePixelRatio||1,1.25),W=innerWidth,H=innerHeight;
  cv.width=W*k;cv.height=H*k;g.scale(k,k);
  /* точки, з яких складається напис: малюємо його невидимо й беремо пікселі по сітці */
  const dots=text=>nyText(text,W/2,H*.4,W*.88,H*.3);
  let word=[],shown='',sparks=[],rockets=[],t0=performance.now(),next=0,prev=t0;
  let hue=0;const form=text=>{shown=text;hue++;const old=word;word=dots(text).map((p,i)=>{const o=old[i%(old.length||1)];
    return{x:o?o.x:Math.random()*W,y:o?o.y:H+Math.random()*200,tx:p[0],ty:p[1],r:p[2],c:COL[[0,3,2,1,4][hue%5]],ph:Math.random()*6}})};
  let flashes=[],kind=0,finale=false,quality=1,avg=16;
  const R=()=>Math.random(),any=()=>COL[Math.floor(R()*COL.length)],S=Math.min(1.5,Math.max(1,W/700));
  const spark=(x,y,vx,vy,c,o)=>sparks.length<900*quality&&sparks.push({x,y,vx,vy,c,life:1,fade:.6,drag:.975,g:90,...o});
  const boom=(x,y,c,type)=>{type=type??kind++%5;flashes.push({x,y,c,life:1});sound(type===4);buzz(18);
    const n=Math.round((type===1?48:type===3?60:72)*quality);
    for(let i=0;i<n;i++){const a=i/n*Math.PI*2;let v=(150+R()*130)*S,vx=Math.cos(a)*v,vy=Math.sin(a)*v,o={},col=c;
      if(type===0){const m=i%3?1:.5;vx*=m;vy*=m;if(!(i%3))col='#ffffff'}                       /* куля з білим серцем */
      else if(type===1){vx=Math.cos(a)*230*S;vy=Math.sin(a)*230*S}                             /* рівне кільце */
      else if(type===2){vx*=.8;vy*=.8;col='#ffd27a';o={fade:.33,drag:.965,g:120}}              /* золота верба */
      else if(type===3){const q=i/n*Math.PI*2;vx=16*Math.sin(q)**3*13*S;vy=-(13*Math.cos(q)-5*Math.cos(2*q)-2*Math.cos(3*q)-Math.cos(4*q))*13*S;o={g:30,fade:.5}} /* серце */
      else{col=i%2?c:any();o={blink:true,fade:.5}}                                             /* тріскачки */
      spark(x,y,vx,vy,col,o)}};
  const launch=(x,ty,type,low=0)=>rockets.push({x,y:H+low,ty,c:any(),type});
  const snd=document.createElement('button');snd.type='button';snd.className='ny-snd';
  const label=()=>snd.textContent=soundOn?'🔊 Звук':'🔇 Звук';label();el.appendChild(snd);
  snd.onclick=()=>{soundOn=!soundOn;try{localStorage.setItem('ts_ny_sound',soundOn?'1':'0')}catch(e){}label();if(soundOn){audio();lastBoom=0;sound()}};
  if(soundOn)audio();
  el.addEventListener('pointerdown',e=>{if(e.target.tagName!=='BUTTON')launch(e.clientX,Math.max(40,e.clientY))});
  (function frame(now){
    if(!el)return;raf=requestAnimationFrame(frame);const dt=Math.min(.033,(now-prev)/1000),t=(now-t0)/1000;avg+=(Math.min(100,now-prev)-avg)*.05;quality=avg>26?.5:avg>20?.75:1;prev=now;
    g.globalCompositeOperation='destination-out';g.fillStyle='rgba(0,0,0,'+(1-Math.pow(.78,dt*60))+')';g.fillRect(0,0,W,H);g.globalCompositeOperation='lighter';
    const left=count-t;
    if(left>0){const n=String(Math.ceil(left));if(n!==shown)form(n)}
    else{
      const e=t-count,scene=e<5?String(year):e<8?'TS_Daily':e<10.5?'♥':String(year);
      if(shown!==scene){const first=!el.classList.contains('msg');form(scene);el.classList.add('msg');
        if(first){boom(W/2,H*.4,'#ffd23f',0);boom(W*.2,H*.25,'#ff6b8b',1);boom(W*.8,H*.25,'#5aa0f0',1)}}
      if(e>10.5&&!finale){finale=true;for(let i=0;i<9;i++)launch(W*(.08+i*.105)+(R()-.5)*30,H*(.07+(i%3)*.08),undefined,R()*H*.7)}
      if(e<18&&now>next){next=now+260+R()*300;launch(W*(.1+R()*.8),H*(.06+R()*.22))}
    }
    rockets=rockets.filter(r=>{r.y-=(r.y-r.ty+60)*dt*2.4;g.fillStyle=r.c;g.beginPath();g.arc(r.x,r.y,2.4,0,7);g.fill();if(R()<dt*60)spark(r.x+(R()-.5)*3,r.y+6,(R()-.5)*30,60+R()*40,'#ffd9a0',{fade:3,size:.6});if(r.y-r.ty<8){boom(r.x,r.y,r.c,r.type);return false}return true});
    flashes=flashes.filter(f=>{f.life-=dt*3;if(f.life<=0)return false;g.globalAlpha=.07*f.life;nyDot(g,f.x,f.y,45*S,f.c);return true});
    sparks=sparks.filter(s=>{const dr=Math.pow(s.drag,dt*60);s.vx*=dr;s.vy=s.vy*dr+s.g*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt*s.fade;if(s.life<=0)return false;
      if(!(s.blink&&s.life<.6&&R()<.4)){g.globalAlpha=Math.min(1,s.life*1.3);nyDot(g,s.x,s.y,(.7+s.life*1.2)*S*(s.size||1),s.c)}return true});
    if(R()<dt*18){g.globalAlpha=.8;g.fillStyle='#cfe0ff';g.fillRect(R()*W,R()*H*.75,1.5,1.5)}
    const ease=1-Math.pow(left>0?.00001:.004,dt);g.globalCompositeOperation='source-over';
    for(const p of word){p.x+=(p.tx-p.x)*ease;p.y+=(p.ty-p.y)*ease;g.globalAlpha=.8+.2*Math.sin(t*3+p.ph);g.fillStyle=p.c;g.beginPath();g.arc(p.x,p.y,p.r,0,7);g.fill()}
    g.globalAlpha=1;
  })(t0);
};
/* коли показувати: відлік за 10 секунд до півночі, інакше один раз при відкритті 1–3 січня */
let fired=false;
function seen(y){try{return localStorage.getItem('ts_ny')===String(y)}catch(e){return false}}
function mark(y){fired=true;try{localStorage.setItem('ts_ny',String(y))}catch(e){}}
function tick(){
  const d=new Date(),btn=document.getElementById('ny-btn');
  if(season(d)&&!btn){const b=document.createElement('button');b.id='ny-btn';b.type='button';b.textContent='🎁';b.title='Підсумки року та салют';b.setAttribute('aria-label','Підсумки року та салют');b.onclick=()=>{nyOpen();starIntro(()=>new Date().getMonth()===11?yearRecap():newYearShow())};document.body.appendChild(b)}
  if(!season(d)&&btn)btn.remove();
  const y=target(d);if(fired||seen(y))return;
  const toMidnight=(new Date(y,0,1)-d)/1000;
  if(toMidnight<=10&&toMidnight>0){mark(y);newYearShow({count:toMidnight})}
  else if(d.getMonth()===0&&d.getDate()<=3){mark(y);newYearShow()}
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
setInterval(tick,1000);setTimeout(tick,2500);
})();
