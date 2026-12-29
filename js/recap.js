/* ===== «Підсумки року»: тільки те, що справді записано в акаунті ===== */
(function(){
/* [слово з крапок, побажання] */
const WISH=[['МИР','Щоб він прийшов і залишився.'],['♥','Щоб поруч були свої люди.'],['СОН','Довгий і без будильника о шостій.'],['СЕСІЯ','Щоб здавалась з першого разу.'],['СМІХ','Щоб його було більше, ніж конспектів.'],['СВІТЛО','Щоб було завжди, коли треба.'],['МРІЯ','Щоб задумане стало зробленим.'],['★','Щоб було більше приводів пишатися собою.'],['СИЛИ','Щоб вистачало і на навчання, і на себе.'],['УДАЧА','Щоб витягувався саме той білет.']];
const num=(v)=>Number(v)||0,fmt=n=>n.toLocaleString('uk-UA');
function slides(){
  const out=[['✨','2026','закінчується','Гортай: згадаємо, що було в твоєму планері.']];
  const subj=typeof subjects!=='undefined'?subjects:[],pairs=Object.values(schedule||{}).reduce((a,x)=>a+(x?x.length:0),0);
  if(subj.length)out.push(['📚',subj.length,pluralUk(subj.length,'предмет','предмети','предметів'),pairs?'і '+pairs+' '+pluralUk(pairs,'пара','пари','пар')+' у твоєму тижні':'у твоєму планері']);
  const mine=(notes||[]).filter(n=>!n.createdAt||new Date(n.createdAt).getFullYear()===2026),done=mine.filter(n=>n.done).length;
  if(mine.length)out.push(['✅',done,pluralUk(done,'нотатку закрито','нотатки закрито','нотаток закрито'),'з '+mine.length+' записаних за рік']);
  const days=Object.entries(healthJournal||{}).filter(([d,v])=>d.startsWith('2026')&&v).map(x=>x[1]);
  const water=days.reduce((a,v)=>a+num(v.water),0),steps=days.reduce((a,v)=>a+num(v.steps),0);
  if(water)out.push(['💧',fmt(water),pluralUk(water,'склянка води','склянки води','склянок води'),'Дякує тобі весь організм.']);
  if(steps)out.push(['👟',fmt(steps),pluralUk(steps,'крок','кроки','кроків'),'Усі записані тобою.']);
  return out}
let el=null,raf=0,timer=0;
function close(){clearTimeout(timer);cancelAnimationFrame(raf);if(!el)return;nyCalm(false);const x=el;el=null;x.classList.add('out');setTimeout(()=>x.remove(),600)}
window.yearRecap=function(){
  close();document.querySelectorAll('#recap').forEach(x=>x.remove());
  const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const S=slides().map(x=>({word:String(x[1]),title:x[2],sub:x[3]}));
  WISH.forEach(w=>S.push({word:w[0],title:'Побажання на 2027',sub:w[1]}));
  S.push({word:'2027',title:'З наступаючим!',sub:'А тепер салют.',end:true});
  el=document.createElement('div');el.id='recap';el.setAttribute('role','dialog');el.setAttribute('aria-label','Підсумки року');
  el.innerHTML='<canvas aria-hidden="true"></canvas><div class="rc-bar">'+S.map(()=>'<i><s></s></i>').join('')+'</div><button class="rc-x" aria-label="Закрити">✕</button><div class="rc-word"></div><div class="rc-text" aria-live="polite"><h2></h2><p></p></div><div class="rc-acts"><button data-a="back">Назад</button><button data-a="next" class="main">Далі</button></div>';
  document.body.appendChild(el);nyCalm(true);
  const q=x=>el.querySelector(x),cv=q('canvas'),g=cv.getContext('2d'),W=innerWidth,H=innerHeight,k=Math.min(devicePixelRatio||1,1.5);
  cv.width=W*k;cv.height=H*k;g.scale(k,k);
    const HUE=['#ffd23f','#ff6b8b','#5aa0f0','#4dd4ac','#c792ea'];
  const points=text=>nyText(text,W/2,H*.36,W*.88,Math.min(H*.24,220));
  let dots=[],i=0,prev=performance.now();
  const stars=Array.from({length:70},()=>[Math.random()*W,Math.random()*H,Math.random()*6]);
  function morph(text){const to=points(text).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),now=performance.now();
    dots.sort((a,b)=>a.x-b.x||a.y-b.y);
    if(dots.length&&to.length>dots.length){const old=dots;dots=to.map((_,n)=>({...old[Math.floor(n*old.length/to.length)]}))}
    else if(dots.length>to.length&&to.length){const step=dots.length/to.length,keep=new Set(to.map((_,n)=>Math.floor(n*step)));dots=[...dots.filter((_,n)=>keep.has(n)),...dots.filter((_,n)=>!keep.has(n))]}
    while(dots.length<to.length){const src=dots.length?dots[Math.floor(Math.random()*dots.length)]:{x:W/2,y:H*.36};dots.push({x:src.x,y:src.y,r:0,a:0})}
    dots.forEach((d,n)=>{const t=to[n];d.go=now+(t?t[0]/W*320:0)+Math.random()*60;d.vx=d.vx||0;d.vy=d.vy||0;
      if(t){d.tx=t[0];d.ty=t[1];d.tr=t[2];d.ta=1;d.c=HUE[i%HUE.length]}
      else{const ang=Math.random()*7;d.tx=d.x+Math.cos(ang)*120;d.ty=d.y+Math.sin(ang)*120;d.ta=0;d.tr=0}})}
  function frame(now){if(!el)return;raf=requestAnimationFrame(frame);const dt=Math.min(.033,(now-prev)/1000);prev=now;
    g.clearRect(0,0,W,H);
    for(const s of stars){g.globalAlpha=.15+.25*Math.abs(Math.sin(now/900+s[2]));g.fillStyle='#cfe0ff';g.fillRect(s[0],s[1],1.6,1.6)}
    const e=1-Math.pow(.012,dt);
    for(const d of dots){if(now>d.go){d.vx+=((d.tx-d.x)*60-d.vx*13)*dt;d.vy+=((d.ty-d.y)*60-d.vy*13)*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;if(Math.abs(d.tx-d.x)<.3&&Math.abs(d.vx)<4){d.x=d.tx;d.vx=0}if(Math.abs(d.ty-d.y)<.3&&Math.abs(d.vy)<4){d.y=d.ty;d.vy=0}d.r+=(d.tr-d.r)*e;d.a+=(d.ta-d.a)*e}
      if(d.a<.02||!d.c||d.r<.2)continue;g.globalAlpha=Math.min(1,d.a);nyDot(g,d.x,d.y,d.r,d.c)}
    g.globalAlpha=1;dots=dots.filter(d=>d.ta||d.a>.03)}
  function go(n){clearTimeout(timer);i=Math.max(0,Math.min(S.length-1,n));const s=S[i];
    if(still)q('.rc-word').textContent=s.word;else morph(s.word);
    q('h2').textContent=s.title;q('p').textContent=s.sub;const t=q('.rc-text');t.style.animation='none';void t.offsetWidth;t.style.animation='';
    el.querySelectorAll('.rc-bar i').forEach((x,n)=>x.className=n<i?'done':n===i?(s.end||still?'done':'now'):'');
    q('[data-a=back]').style.display=i?'':'none';q('[data-a=next]').textContent=s.end?'Салют 🎆':'Далі';
    if(!s.end&&!still)timer=setTimeout(()=>go(i+1),4200)}
  const next=()=>{if(S[i].end){close();newYearShow()}else go(i+1)};
  q('.rc-x').onclick=close;q('[data-a=next]').onclick=next;q('[data-a=back]').onclick=()=>go(i-1);
  const resize=()=>{if(!el){removeEventListener('resize',resize);return}if(Math.abs(innerWidth-W)>60){removeEventListener('resize',resize);const at=i;yearRecap();el.goTo(at)}};addEventListener('resize',resize);el.goTo=go;
  document.addEventListener('visibilitychange',function vis(){if(!el){document.removeEventListener('visibilitychange',vis);return}if(document.hidden)clearTimeout(timer);else go(i)});
  cv.onclick=e=>e.clientX<W*.3?go(i-1):next();
  if(!still)raf=requestAnimationFrame(frame);go(0);q('[data-a=next]').focus()};
document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
})();
