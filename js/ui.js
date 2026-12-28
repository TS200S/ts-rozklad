(function(){
const $=id=>document.getElementById(id);
/* ---- toasts replace native alert() ---- */
const tw=document.createElement('div');tw.id='toasts';tw.setAttribute('aria-live','polite');document.body.appendChild(tw);
window.toast=function(msg,kind){msg=String(msg==null?'':msg);const m=msg.match(/^\s*(✅|❌|⚠️|ℹ️)\s*/);
  if(m){kind=kind||{'✅':'ok','❌':'err','⚠️':'warn','ℹ️':'info'}[m[1]];msg=msg.slice(m[0].length);}
  const el=document.createElement('div');el.className='toast '+(kind||'info');el.textContent=msg;
  const rm=()=>{el.classList.remove('in');setTimeout(()=>el.remove(),260)};el.onclick=rm;tw.appendChild(el);
  requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add('in')));setTimeout(rm,msg.length>90?5200:3200);
  while(tw.children.length>3)tw.firstChild.remove();};
window.alert=m=>window.toast(m);
/* ---- haptics + local flags ---- */
window.haptic=function(test){try{if(!navigator.vibrate){if(test)toast('ℹ️ Цей пристрій не підтримує вібрацію');return}
  if(test||localStorage.getItem('ts_haptics')!=='0')navigator.vibrate(10)}catch(e){}};
window.setLocalFlag=function(k,on){try{localStorage.setItem(k,on?'1':'0')}catch(e){}};
/* ---- mobile tab bar + bottom sheet ---- */
const MAIN=['today','week','notes','health'];
function btns(){return[...document.querySelectorAll('.tabs .tab-btn')]}
window.initMobileNav=function(){const bs=btns(),mk=t=>bs[ALL_TABS.indexOf(t)].innerHTML;
  $('mnav').innerHTML=MAIN.map(t=>`<button class="mn-b" data-tab="${t}" onclick="switchTab('${t}')">${mk(t)}</button>`).join('')+'<button class="mn-b" id="mn-more" onclick="openMsheet()" aria-label="Ще"><svg class="tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg><span>Ще</span></button>';
  $('msheet-g').innerHTML=ALL_TABS.filter(t=>!MAIN.includes(t)).map(t=>`<button class="ms-b" data-tab="${t}" onclick="closeMsheet();switchTab('${t}')">${mk(t)}</button>`).join('');
  syncMnav(ctab)};
window.syncMnav=function(t){document.querySelectorAll('#mnav .mn-b[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===t));
  const m=$('mn-more');if(m)m.classList.toggle('on',!MAIN.includes(t));document.querySelectorAll('#msheet-g .ms-b').forEach(b=>b.classList.toggle('on',b.dataset.tab===t))};
window.openMsheet=function(){haptic();$('msheet').classList.add('open');$('msheet-bg').classList.add('open')};
window.closeMsheet=function(){$('msheet').classList.remove('open');$('msheet-bg').classList.remove('open')};
/* ---- appearance popover: outside click + Esc ---- */
const THEMES=[['blue','#2563eb','Синій'],['green','#00d68f','Зелений'],['purple','#8b5cf6','Фіолет'],['cyan','#06b6d4','Блакитний'],['orange','#f97316','Помаранч'],['pink','#ec4899','Рожевий'],['red','#ef4444','Червоний'],['yellow','#facc15','Жовтий'],['lime','#a3e635','Лайм'],['white','#e8eaf2','Світла'],['cozy','#e0a458','Cozy']];
/* ---- «Вайби»: готові поєднання теми, фону, шрифту й ефектів (одним дотиком) ---- */
const VIBES=[
 {id:'classic',n:'Класика',c:['#2563eb','#0f1320'],set:{theme:'blue',bgPreset:'aurora',font:'exo',glass:false,animBg:false,gradText:false}},
 {id:'neon',n:'Неон-ніч',c:['#8b5cf6','#06b6d4'],set:{theme:'purple',bgPreset:'neon',font:'orb',glass:true,animBg:true,gradText:true}},
 {id:'forest',n:'Ліс',c:['#00d68f','#0b3d2e'],set:{theme:'green',bgPreset:'forest',font:'inter',glass:false,animBg:true,gradText:false}},
 {id:'sunset',n:'Захід',c:['#f97316','#ec4899'],set:{theme:'orange',bgPreset:'sunset',font:'syne',glass:true,animBg:true,gradText:false}},
 {id:'ocean',n:'Океан',c:['#06b6d4','#2563eb'],set:{theme:'cyan',bgPreset:'ocean',font:'inter',glass:true,animBg:false,gradText:false}},
 {id:'candy',n:'Candy',c:['#ec4899','#a78bfa'],set:{theme:'pink',bgPreset:'candy',font:'syne',glass:true,animBg:true,gradText:true}},
 {id:'calm',n:'Спокій',c:['#e0a458','#2b2118'],set:{theme:'cozy',bgPreset:'aurora',font:'system',glass:false,animBg:false,gradText:false}}
];
const vibeOn=v=>Object.keys(v.set).every(k=>(cfg[k]||false)===v.set[k]||(k==='font'&&(cfg.font||'exo')===v.set[k])||(k==='bgPreset'&&(cfg.bgPreset||'aurora')===v.set[k]));
window.applyVibe=function(id){const v=VIBES.find(x=>x.id===id);if(!v)return;haptic&&haptic();Object.assign(cfg,v.set);saveCfg();applyTheme();if(typeof renderCfg==='function')renderCfg();fillPop()};
function fillPop(){$('viewpop').innerHTML='<h4>Вайби</h4><div class="vp-vibes">'+VIBES.map(v=>`<button class="${vibeOn(v)?'on':''}" onclick="applyVibe('${v.id}')"><i style="background:linear-gradient(135deg,${v.c[0]},${v.c[1]})"></i>${v.n}</button>`).join('')+'</div><h4>Плитки</h4><label class=\"vp-sw\"><input type=\"checkbox\" '+(cfg.bentoAuto!==false?'checked':'')+' onchange=\"cfg.bentoAuto=this.checked;saveCfg();renderBento(true)\"><span>Підтягувати важливе вгору за часом дня</span></label><h4>Тема</h4><div class="vp-grid">'+THEMES.map(([id,c,l])=>`<button class="${cfg.theme===id?'on':''}" onclick="setTheme('${id}');fillViewPop()" aria-label="${l}"><i style="background:${c}"></i>${l}</button>`).join('')+`</div><div class="vp-c"><input type="color" value="${cfg.customColor||'#2563eb'}" oninput="setCustomColor(this.value)" aria-label="Свій колір"><span>Свій колір акценту</span></div>`}
window.fillViewPop=fillPop;
function setPop(open){const p=$('viewpop'),b=$('view-btn');if(open)fillPop();p.classList.toggle('open',open);b.setAttribute('aria-expanded',open)}
window.toggleViewPop=function(e){e.stopPropagation();setPop(!$('viewpop').classList.contains('open'))};
document.addEventListener('pointerdown',e=>{const p=$('viewpop');if(p.classList.contains('open')&&!p.contains(e.target)&&!$('view-btn').contains(e.target))setPop(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){setPop(false);closeMsheet()}});
/* ---- one-time-code cells (sync into the original hidden input) ---- */
function otpify(id){const el=$(id);if(!el||el.dataset.otp)return;el.dataset.otp=1;el.style.display='none';
  const w=document.createElement('div');w.className='otp';w.innerHTML='<input inputmode="numeric" autocomplete="one-time-code" maxlength="1" aria-label="Цифра коду">'.repeat(6);el.after(w);
  const c=[...w.children],sync=()=>{el.value=c.map(x=>x.value).join('')};
  c.forEach((x,i)=>{x.oninput=()=>{x.value=x.value.replace(/\D/g,'').slice(-1);sync();if(x.value&&c[i+1])c[i+1].focus()};
    x.onkeydown=e=>{if(e.key==='Backspace'&&!x.value&&c[i-1])c[i-1].focus();if(e.key==='Enter')el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))};
    x.onpaste=e=>{const d=((e.clipboardData||window.clipboardData).getData('text')||'').replace(/\D/g,'').slice(0,6);if(!d)return;e.preventDefault();c.forEach((y,j)=>y.value=d[j]||'');sync();c[Math.min(d.length,5)].focus()}})}
function otpReset(){document.querySelectorAll('.otp input').forEach(i=>i.value='')}
['reg-code','login2-code','forgot-code','account-email-code'].forEach(otpify);
const _sv=window.showAuthView;window.showAuthView=function(v){otpReset();return _sv.apply(this,arguments)};
const _se=window.showEmailSetupStep;window.showEmailSetupStep=function(){otpReset();return _se.apply(this,arguments)};
/* ---- password strength ---- */
const rp=$('reg-password');if(rp){const m=document.createElement('div');m.className='meter';m.innerHTML='<i></i><i></i><i></i><i></i>';rp.closest('.pass-wrap').after(m);
  rp.addEventListener('input',()=>{const v=rp.value,n=(v.length>=8)+(/\d/.test(v))+(/[A-Z]/.test(v)&&/[a-z]/.test(v))+(v.length>=12);m.querySelectorAll('i').forEach((x,i)=>x.className=i<n?(n>=3?'g':'s'):'')})}
/* ---- connection status ---- */
window.addEventListener('online',()=>{if(localStorage.getItem('ts_authed')==='1'){Promise.resolve(queueServerSync(true)).then(()=>toast('✅ Зв’язок відновлено, дані синхронізовано')).catch(()=>toast('✅ Зв’язок відновлено'))}else toast('✅ Зв’язок відновлено')});
initMobileNav();
})();

/* ---- Налаштування: навігація по розділах, пошук, підписи для доступності (v5) ---- */
(function(){
  const G={'Профіль':'Акаунт','Безпека акаунта':'Акаунт','Акаунт':'Акаунт','Тема':'Вигляд','Шрифт':'Вигляд','Годинник':'Вигляд','Візуальні ефекти':'Вигляд','Інтерфейс':'Вигляд','Анімація вкладок':'Вигляд','Анімація запуску':'Вигляд','Часи пар':'Навчання','Відпрацювання по суботах':'Навчання','Свята':'Навчання','Повідомлення':'Сповіщення',"Здоров'я та добробут":'Сповіщення','Посилання':'Дані','Сховище':'Дані','Дані, синхронізація та відновлення':'Дані','Небезпечна зона':'Дані'};
  let busy=false;
  const reduce=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
  function filter(q){const root=document.getElementById('tab-settings');if(!root)return;q=q.trim().toLowerCase();
    root.querySelectorAll(':scope > .sec-title').forEach(t=>{const card=t.nextElementSibling;let any=false;
      if(card)card.querySelectorAll('.sec-row').forEach(r=>{const m=!q||r.textContent.toLowerCase().includes(q);r.style.display=m?'':'none';if(m)any=true});
      const show=!q||any||t.textContent.toLowerCase().includes(q);t.style.display=show?'':'none';if(card)card.style.display=show?'':'none'})}
  function build(){
    const root=document.getElementById('tab-settings');if(!root||busy)return;
    const titles=[...root.querySelectorAll(':scope > .sec-title')];if(!titles.length)return;
    busy=true;
    titles.forEach((t,i)=>{t.id='set-'+i;t.classList.toggle('danger',/Небезпечна/.test(t.textContent))});
    const sig=titles.map(t=>t.textContent).join('|');let nav=root.querySelector(':scope > .set-nav');
    if(!nav||nav.dataset.sig!==sig){
      if(nav)nav.remove();
      nav=document.createElement('nav');nav.className='set-nav';nav.dataset.sig=sig;nav.setAttribute('aria-label','Розділи налаштувань');
      let html='<input class="set-search" type="search" placeholder="Пошук у налаштуваннях" aria-label="Пошук у налаштуваннях">';
      const groups={};titles.forEach((t,i)=>{const name=t.textContent.trim(),g=G[name]||'Інше';(groups[g]=groups[g]||[]).push(`<a href="#set-${i}" data-i="${i}">${name}</a>`)});
      ['Акаунт','Вигляд','Навчання','Сповіщення','Дані','Інше'].forEach(g=>{if(groups[g])html+=`<div class="set-grp">${g}</div>`+groups[g].join('')});
      nav.innerHTML=html;root.prepend(nav);
      nav.querySelector('.set-search').addEventListener('input',e=>filter(e.target.value));
      nav.addEventListener('click',e=>{const a=e.target.closest('a[data-i]');if(!a)return;e.preventDefault();const el=document.getElementById('set-'+a.dataset.i);if(el)el.scrollIntoView({behavior:reduce()?'auto':'smooth',block:'start'})})}
    root.querySelectorAll('.tog input[type=checkbox]:not([aria-label])').forEach(i=>{const l=i.closest('.sec-info');const lab=l&&l.querySelector('.sec-label');if(lab)i.setAttribute('aria-label',lab.textContent.trim())});
    root.querySelectorAll('.tog').forEach(t=>{const l=t.querySelector('.tog-label');t.classList.toggle('custom',!!l&&l.textContent.trim()!=='Увімкнути')});
    root.querySelectorAll('.theme-btn:not([title])').forEach(btn=>{const n=btn.textContent.trim();btn.title=n;btn.setAttribute('aria-label','Акцент: '+n)});
    busy=false}
  const root=document.getElementById('tab-settings');
  if(root){new MutationObserver(()=>{if(!busy)setTimeout(build,0)}).observe(root,{childList:true});build()}
})();
