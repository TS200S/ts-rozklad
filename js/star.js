/* ===== Заставка: власна восьмипроменева путівна зірка, нік і слоган ===== */
(function(){
const clamp=v=>Math.max(0,Math.min(1,v)),ease=v=>1-Math.pow(1-clamp(v),3);
/* промінь: кут (від вертикалі), довжина, ширина біля центру */
const RAYS=[[0,1,.075],[180,.9,.07],[90,1.15,.07],[270,1.15,.07],[45,.62,.06],[135,.55,.055],[225,.55,.055],[315,.62,.06]];
window.starIntro=function(done){
  if(document.getElementById('star-intro'))return;
  const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const el=document.createElement('div');el.id='star-intro';el.setAttribute('role','dialog');el.setAttribute('aria-label','Путівна зірка');
  el.innerHTML='<canvas aria-hidden="true"></canvas><div class="st-slogan"><p>Follow the star.</p><p>Only it will lead you to where you are meant to be.</p></div><button type="button">Далі</button>';
  document.body.appendChild(el);nyCalm(true);
  const cv=el.querySelector('canvas'),g=cv.getContext('2d'),W=innerWidth,H=innerHeight,k=Math.min(devicePixelRatio||1,2);
  cv.width=W*k;cv.height=H*k;g.scale(k,k);
  const cx=W/2,cy=H*.36,R=Math.min(W*.34,H*.24);
  const geo=RAYS.map(([deg,len,wid])=>{const a=(deg-90)*Math.PI/180,b=R*wid*1.6,at=(ang,d)=>[cx+Math.cos(ang)*d,cy+Math.sin(ang)*d];
    return{a,tip:at(a,R*len),l:at(a-Math.PI/4,b),r:at(a+Math.PI/4,b),small:len<.7}});
  /* іскри летять на контур зірки */
  const sparks=[];geo.forEach(q=>[q.l,q.r].forEach(s=>{for(let i=0;i<=14;i++){const t=i/14,ang=Math.random()*7,d=Math.max(W,H)*(.35+Math.random()*.4);
    sparks.push({x:cx+Math.cos(ang)*d,y:cy+Math.sin(ang)*d,tx:s[0]+(q.tip[0]-s[0])*t,ty:s[1]+(q.tip[1]-s[1])*t,d:Math.random()*.35})}}));
  const name=nyText('TS_200_S',cx,H*.64,W*.8,H*.07),stars=Array.from({length:90},()=>[Math.random()*W,Math.random()*H,Math.random()*6]);
  let raf=0,t0=performance.now(),over=false,timer=0;
  const poly=(pts,fill)=>{g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fillStyle=fill;g.fill()};
  const line=(x1,y1,x2,y2,a)=>{const gr=g.createLinearGradient(x1,y1,x2,y2);gr.addColorStop(0,'rgba(255,30,45,0)');gr.addColorStop(.5,'rgba(255,45,60,'+a+')');gr.addColorStop(1,'rgba(255,30,45,0)');g.strokeStyle=gr;g.lineWidth=1.4;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()};
  function draw(t){
    g.clearRect(0,0,W,H);
    for(const s of stars){g.globalAlpha=.12+.3*Math.abs(Math.sin(t*1.3+s[2]));g.fillStyle='#fff';g.fillRect(s[0],s[1],1.4,1.4)}g.globalAlpha=1;
    const form=ease((t-1.1)/1.1),pulse=.5+.5*Math.sin(t*2.2);
    if(form>0){
      const glow=g.createRadialGradient(cx,cy,0,cx,cy,R*1.3);glow.addColorStop(0,'rgba(255,35,55,'+(.34+.08*pulse)*form+')');glow.addColorStop(1,'rgba(255,35,55,0)');g.fillStyle=glow;g.fillRect(cx-R*1.3,cy-R*1.3,R*2.6,R*2.6);
      const reach=ease((t-1.6)/1.4);line(cx-W*.5*reach,cy,cx+W*.5*reach,cy,.8*form);line(cx,cy-R*1.9*reach,cx,cy+R*1.7*reach,.6*form);
      g.globalAlpha=form;
      [...geo].sort((a,b)=>b.small-a.small).forEach(q=>{
        const light=g.createLinearGradient(cx,cy,q.tip[0],q.tip[1]);light.addColorStop(0,'#ffffff');light.addColorStop(.55,'#b9bec6');light.addColorStop(1,'#f4f5f7');
        const dark=g.createLinearGradient(cx,cy,q.tip[0],q.tip[1]);dark.addColorStop(0,'#4a4e56');dark.addColorStop(1,'#101114');
        poly([[cx,cy],q.l,q.tip],dark);poly([[cx,cy],q.tip,q.r],light);
        g.strokeStyle='rgba(255,40,58,.95)';g.lineWidth=1.2;g.beginPath();g.moveTo(q.l[0],q.l[1]);g.lineTo(q.tip[0],q.tip[1]);g.lineTo(q.r[0],q.r[1]);g.stroke()});
      g.globalAlpha=1;
      /* блік пробігає від центру по променях */
      const s=(t-2.3)%3.2/.9;if(s>0&&s<1)geo.forEach(q=>nyDot(g,cx+(q.tip[0]-cx)*s,cy+(q.tip[1]-cy)*s,2.6*(1-s)+.6,'#ffffff'));
      const flash=1-Math.abs(t-2.2)/.35;if(flash>0){g.globalAlpha=flash*.5;nyDot(g,cx,cy,R*.22,'#ffffff');g.globalAlpha=1}
      g.globalAlpha=form;nyDot(g,cx,cy,3+pulse,'#ffffff');g.globalAlpha=1}
    for(const p of sparks){const m=ease((t-p.d)/1.4),fade=1-clamp((t-1.5-p.d)/.6);if(fade<=0)continue;g.globalAlpha=fade;nyDot(g,p.x+(p.tx-p.x)*m,p.y+(p.ty-p.y)*m,1.7,p.d>.17?'#ff3a4d':'#ffffff')}
    for(const d of name){const m=ease((t-2.4-(d[0]/W)*.6)/.7);if(m<=0)continue;g.globalAlpha=m;g.fillStyle='#f2f3f5';g.beginPath();g.arc(d[0],d[1]+(1-m)*18,d[2],0,7);g.fill()}
    g.globalAlpha=1;
    const u=ease((t-3)/.8);if(u>0){const y=H*.64+H*.055;line(cx-W*.42*u,y,cx+W*.42*u,y,1)}
  }
  function finish(){if(over)return;over=true;clearTimeout(timer);cancelAnimationFrame(raf);document.removeEventListener('keydown',key);el.classList.add('out');nyCalm(false);done&&done();setTimeout(()=>el.remove(),600)}
  const key=e=>{if(e.key==='Escape')finish()};document.addEventListener('keydown',key);
  el.onclick=finish;el.querySelector('button').focus();
  if(still){el.classList.add('still');draw(9)}else{(function frame(now){if(over)return;raf=requestAnimationFrame(frame);draw((now-t0)/1000)})(t0)}
  timer=setTimeout(finish,8500);
};
})();
