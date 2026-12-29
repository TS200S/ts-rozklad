/* ===== v1.6 study: absences, points calculator, semester countdown ===== */
(function(){
const $=id=>document.getElementById(id);
const uid=()=>'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const today=()=>dayKey();
function stats(id){const A=study.abs.filter(x=>x.s===id),P=study.pts.filter(x=>x.s===id);const ab=A.reduce((n,x)=>n+(x.n||1),0),v=P.reduce((n,x)=>n+x.v,0),m=P.reduce((n,x)=>n+x.m,0);
  return{ab,v,m,items:P.length,pct:m?Math.round(v/m*100):null,tg:Number(study.tg[id])||60,rm:Number(study.rm&&study.rm[id])||0}}
function refresh(){try{if(typeof renderSubjects==='function')renderSubjects();if(typeof renderToday==='function')renderToday()}catch(e){}}
/* ---------- subjects tab ---------- */
window.renderSubjects=function(){
  let h=`<div class="sx-head"><div class="sx-t">Предмети · успішність</div><button class="btn-b" onclick="openAddSubject()">+ Додати</button></div>`;
  subjects.forEach(subj=>{const days=[];DAYS.forEach((_,di)=>{if((schedule[di]||[]).some(sl=>sl.subjId===subj.id))days.push(DS[di])});const S=stats(subj.id);
    const bar=S.pct==null?'':`<div class="sx-bar"><b style="width:${Math.min(100,S.pct)}%;background:${S.pct>=S.tg?'var(--success)':'var(--warn)'}"></b><i style="left:${S.tg}%"></i></div>`;
    h+=`<div class="card sx" style="--c:${esc(subj.color)}" data-sid="${esc(subj.id)}" onclick="studyOpen(this.dataset.sid)"><div class="sx-r"><div class="subj-dot" style="background:${esc(subj.color)}"></div><div class="subj-info"><div class="subj-name">${esc(subj.name)}</div><div class="subj-teacher">${subj.teacher?esc(subj.teacher):'Викладач не вказаний'}</div>${days.length?`<div style="margin-top:5px">${days.map(d=>`<span class="chip">${d}</span>`).join(' ')}</div>`:''}</div>
      <div class="sx-k"><div><b>${S.ab}</b><small>Н-ок</small></div><div><b>${S.pct==null?'—':S.pct+'%'}</b><small>${S.m?S.v+'/'+S.m:'бали'}</small></div></div>
      <button class="sx-e" data-sid="${esc(subj.id)}" onclick="event.stopPropagation();openEditSubject(this.dataset.sid)" aria-label="Редагувати предмет">${ico('edit3',16)}</button></div>${bar}</div>`});
  if(!subjects.length)h+=`<div class="es"><div class="es-i">📚</div><b>Предметів поки немає</b><p>Додай перший предмет, щоб вести пропуски та бали.</p><button class="btn-b" onclick="openAddSubject()">+ Додати предмет</button></div>`;
  $('tab-subjects').innerHTML=h};
/* ---------- study modal ---------- */
const ov=document.createElement('div');ov.className='overlay hidden';ov.id='study-overlay';ov.onclick=e=>{if(e.target===ov)studyClose()};ov.innerHTML='<div class="modal"><div class="mhandle"></div><div id="study-body"></div></div>';document.body.appendChild(ov);
let cur=null;
window.studyClose=()=>ov.classList.add('hidden');
window.studyOpen=id=>{if(!subjects.some(s=>s.id===id))return;cur=id;studyDraw();ov.classList.remove('hidden')};
function calc(S){const total=S.m+S.rm;if(!total)return{t:'Додай бали та вкажи, скільки ще можна набрати.',c:''};const need=Math.ceil(total*S.tg/100-S.v);
  if(need<=0)return{t:`✅ Мінімум ${S.tg}% уже набрано`,c:'ok'};
  if(need>S.rm)return{t:`⚠️ Навіть з максимумом за решту (${S.rm}) не вистачає ${need-S.rm} балів до ${S.tg}%`,c:'bad'};
  return{t:`Потрібно ще ${need} із ${S.rm} можливих балів (${Math.round(need/S.rm*100)}% від решти)`,c:'warn'}}
function studyDraw(){const sj=subjects.find(s=>s.id===cur);if(!sj)return;const S=stats(cur),c=calc(S);const A=study.abs.filter(x=>x.s===cur).sort((a,b)=>b.d.localeCompare(a.d)),P=study.pts.filter(x=>x.s===cur).sort((a,b)=>(b.d||'').localeCompare(a.d||''));
  const fd=d=>d?d.split('-').reverse().join('.'):'';
  $('study-body').innerHTML=`<div class="mtitle" style="display:flex;gap:10px;align-items:center"><span class="subj-dot" style="background:${esc(sj.color)}"></span>${esc(sj.name)}</div>
  <div class="st-sum"><div><b>${S.ab}</b><small>Н-ок</small></div><div><b>${S.pct==null?'—':S.pct+'%'}</b><small>${S.m?S.v+' / '+S.m:'бали'}</small></div><div><b>${S.tg}%</b><small>ціль</small></div></div>
  <div class="st-sec">Калькулятор балів</div>
  <div class="st-grid"><label>Потрібний % для заліку<input type="number" inputmode="numeric" min="1" max="100" value="${S.tg}" onchange="studySet('tg',this.value)"></label><label>Скільки ще можна набрати (бали)<input type="number" inputmode="numeric" min="0" max="1000" value="${S.rm}" onchange="studySet('rm',this.value)"></label></div>
  <div class="st-res ${c.c}">${c.t}</div>
  <div class="st-sec">Бали <span>${P.length}</span></div>
  ${P.map(x=>`<div class="st-it"><span>${esc(x.t||'Робота')}</span><em>${x.v}/${x.m}</em><button data-id="${esc(x.id)}" onclick="studyDel('pts',this.dataset.id)" aria-label="Видалити">✕</button></div>`).join('')||'<div class="st-e">Ще немає балів</div>'}
  <div class="st-add"><input id="sp-t" placeholder="Модуль / лаба" maxlength="100"><input id="sp-v" type="number" inputmode="decimal" placeholder="бали" min="0" max="1000"><input id="sp-m" type="number" inputmode="decimal" placeholder="макс." min="1" max="1000"><button class="btn-b" onclick="studyAddPts()">+</button></div>
  <div class="st-sec">Пропуски (Н-ки) <span>${S.ab}</span></div>
  ${A.map(x=>`<div class="st-it"><span>${fd(x.d)}${x.r?' · '+esc(x.r):''}</span><em>${x.n} ${x.n>1?'пари':'пара'}</em><button data-id="${esc(x.id)}" onclick="studyDel('abs',this.dataset.id)" aria-label="Видалити">✕</button></div>`).join('')||'<div class="st-e">Пропусків немає 🎉</div>'}
  <div class="st-add"><input id="sa-d" type="date" value="${today()}"><select id="sa-n"><option value="1">1 пара</option><option value="2">2 пари</option><option value="3">3 пари</option><option value="4">4 пари</option></select><input id="sa-r" placeholder="Причина (необов’язково)" maxlength="120"><button class="btn-b" onclick="studyAddAbs()">+</button></div>
  <div class="mbtns"><button class="mbcancel" onclick="studyClose()" style="width:100%">Закрити</button></div>`}
window.studySet=(k,v)=>{v=Math.max(k==='tg'?1:0,Math.min(k==='tg'?100:1000,Math.round(Number(v)||0)));if(k==='tg')study.tg[cur]=v;else{study.rm=study.rm||{};study.rm[cur]=v}saveStudy();studyDraw();refresh()};
window.studyAddPts=()=>{const t=$('sp-t').value.trim().slice(0,100),v=Number($('sp-v').value),m=Number($('sp-m').value);if(!(m>0)||!(v>=0)||v>m*1.5){toast('⚠️ Вкажи бали та максимум (бали не більші за максимум)');return}
  study.pts.push({id:uid(),s:cur,t,v:Math.round(v*10)/10,m:Math.round(m*10)/10,d:today()});saveStudy();haptic();studyDraw();refresh()};
window.studyAddAbs=()=>{const d=$('sa-d').value||today(),n=Number($('sa-n').value)||1,r=$('sa-r').value.trim().slice(0,120);study.abs.push({id:uid(),s:cur,d,n,r});saveStudy();haptic();toast('✅ Пропуск записано');studyDraw();refresh()};
window.studyDel=(k,id)=>{study[k]=study[k].filter(x=>x.id!==id);saveStudy();studyDraw();refresh()};
/* ---------- semester countdown ---------- */
const dleft=ds=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(ds||'')||+ds.slice(0,4)<2000||+ds.slice(0,4)>2100)return null;const a=new Date();a.setHours(0,0,0,0);const [y,m,d]=ds.split('-').map(Number);return Math.round((new Date(y,m-1,d)-a)/864e5)};
const dword=n=>n+' '+pluralUk(Math.abs(n),'день','дні','днів');
window.semOpen=()=>{const S=cfg.semester||{};$('study-body').innerHTML=`<div class="mtitle">Семестр</div><div class="hint2">Вкажи дати, і на головній з’являться відлік і прогрес.</div>
  <div class="st-grid" style="grid-template-columns:1fr"><label>Початок семестру<input id="sm-s" type="date" value="${esc(S.start||'')}"></label><label>Початок сесії / кінець семестру<input id="sm-e" type="date" value="${esc(S.session||'')}"></label><label>Початок канікул<input id="sm-h" type="date" value="${esc(S.holidays||'')}"></label></div>
  <div class="hint2" style="margin-top:14px">Канікули (зимові, весняні…): у ці дні сайт, ІІ й нагадування не показують пари.</div><div id="sm-brk"></div><button class="mbcancel" style="margin-top:8px;width:100%" onclick="semBrkAdd()">+ Додати канікули</button>
  <div class="mbtns"><button class="mbcancel" onclick="studyClose()">Скасувати</button><button class="mbsave" onclick="semSave()">Зберегти</button></div>`;ov.classList.remove('hidden');window._brk=((cfg.semester||{}).breaks||[]).map(x=>({...x}));semBrkDraw()};
window.semBrkDraw=()=>{const el=$('sm-brk');if(!el)return;el.innerHTML=(window._brk||[]).map((x,i)=>`<div class="st-brk"><input class="fi" data-k="n" data-i="${i}" placeholder="Назва (зимові канікули)" maxlength="40" value="${esc(x.n||'')}"><div class="st-brk-d"><input class="fi" type="date" data-k="f" data-i="${i}" value="${esc(x.f||'')}" aria-label="Початок"><span>—</span><input class="fi" type="date" data-k="t" data-i="${i}" value="${esc(x.t||'')}" aria-label="Кінець"><button type="button" class="st-brk-x" aria-label="Прибрати період" onclick="semBrkDel(${i})">✕</button></div></div>`).join('')};
window.semBrkSync=()=>{document.querySelectorAll('#sm-brk [data-k]').forEach(i=>{const b=window._brk[+i.dataset.i];if(b)b[i.dataset.k]=i.value})};
window.semBrkAdd=()=>{semBrkSync();if((window._brk||[]).length>=8)return;(window._brk=window._brk||[]).push({n:'',f:'',t:''});semBrkDraw()};
window.semBrkDel=i=>{semBrkSync();window._brk.splice(i,1);semBrkDraw()};
window.semBrkCollect=()=>{semBrkSync();let bad=0;const ok=[];(window._brk||[]).forEach(b=>{const f=/^\d{4}-\d{2}-\d{2}$/,y=v=>+String(v).slice(0,4);if(f.test(b.f)&&f.test(b.t)&&b.f<=b.t&&y(b.f)>=2000&&y(b.t)<=2100)ok.push({n:String(b.n||'').trim().slice(0,40),f:b.f,t:b.t});else if(b.f||b.t||b.n)bad++});return{ok,bad}};
window.semSave=()=>{const g=id=>/^\d{4}-\d{2}-\d{2}$/.test($(id).value)?$(id).value:'';const brk=semBrkCollect();cfg.semester={start:g('sm-s'),session:g('sm-e'),holidays:g('sm-h'),breaks:brk.ok};setTimeout(()=>{if(window.sendScheduleToSW)sendScheduleToSW()},0);if(brk.bad)toast('⚠️ '+brk.bad+' період(и) канікул пропущено: перевір дати');saveCfg();studyClose();refresh();toast('✅ Дати збережено')};
/* ---------- bento tiles ---------- */
BT_REG.study={n:'Успішність / Пропуски',min:[3,2],html:()=>{const rows=subjects.map(s=>({s,S:stats(s.id)})).filter(r=>r.S.items||r.S.ab);
  const V=rows.reduce((n,r)=>n+r.S.v,0),M=rows.reduce((n,r)=>n+r.S.m,0),AB=study.abs.reduce((n,x)=>n+(x.n||1),0);
  return`<h2>Успішність<span>Н-ок: ${AB}</span></h2><div class="bt-big">${M?Math.round(V/M*100)+'<small>%</small>':'—'} <small>${M?V+' з '+M+' балів':'Додай бали в «Предметах»'}</small></div>`+rows.slice(0,5).map(r=>`<div class="bt-it" data-sid="${esc(r.s.id)}" onclick="studyOpen(this.dataset.sid)"><i style="background:${esc(r.s.color)}"></i><span>${esc(r.s.name)}</span><em>${r.S.pct==null?'':r.S.pct+'% · '}Н ${r.S.ab}</em></div>`).join('')}};
BT_REG.semester={n:'До сесії / канікул',min:[3,2],html:()=>{const S=cfg.semester||{},ds=dleft(S.session),dh=dleft(S.holidays),cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  if(ds==null&&dh==null)return`<h2>Семестр</h2><div class="bt-mu">Задай дати сесії та канікул, і тут з’явиться відлік.</div><button class="btn-b" style="margin-top:12px" onclick="semOpen()">Задати дати</button>`;
  const st=S.start?dleft(S.start):null,endD=dh!=null?dh:ds,span=(st!=null&&endD!=null)?(endD-st):0;
  /* фази: навчання -> сесія -> канікули. Прогрес — по всьому семестру (початок → канікули), а віха «сесія» — позначка на смузі */
  const done=dh!=null&&dh<=0, inSes=!done&&ds!=null&&ds<=0, phase=vacInfo()?vacInfo().name:done?'Канікули':inSes?'Сесія':'Навчання';
  const pr=done?100:span>0?cl(Math.round(-st/span*100),0,100):(inSes?100:0);
  const mark=(span>0&&ds!=null&&dh!=null&&ds>0)?cl(Math.round((ds-st)/span*100),0,100):null;
  const d=n=>Math.abs(n)+' '+pluralUk(Math.abs(n),'день','дні','днів');
  const line=(big,lab,tone)=>`<div class="bt-cd"><b style="color:${tone}">${big}</b><span>${lab}</span></div>`;
  let cds='';
  if(done)cds=line('Семестр завершено','Гарного відпочинку','var(--success)');
  else{
    if(ds!=null)cds+=ds>0?line(ds,pluralUk(ds,'день','дні','днів')+' до сесії',ds<=14?'var(--warn)':'var(--text)'):line('Сесія','йде '+(ds===0?'з сьогодні':d(ds)),'var(--accent2)');
    if(dh!=null)cds+=line(dh,pluralUk(dh,'день','дні','днів')+' до канікул',dh<=14?'var(--warn)':'var(--text)')
  }
  return`<h2>Семестр<span class="bt-ph">${phase}</span></h2><div class="bt-cds">${cds}</div><div class="bt-bar a bt-semb"><b style="width:${pr}%"></b>${mark!=null?`<i class="bt-mark" style="left:${mark}%" title="Початок сесії"></i>`:''}</div><div class="bt-row"><span>Пройшло <b>${pr}%</b></span><button class="bt-lnk" onclick="semOpen()">Змінити</button></div>`}};
/* ---------- now-tile helpers ---------- */
window.btNote=id=>{const s=getSubj(id),d=new Date(),dd=String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0');openAddNote();const f=$('nf-text');f.value=`Конспект: ${s.name} (${dd})\n`;setTimeout(()=>{f.focus();f.setSelectionRange(f.value.length,f.value.length)},80)};
window.btAsk=id=>{const s=getSubj(id),p=$('ai-chat-panel');if(!p||!p.classList.contains('open'))toggleAiChat();setTimeout(()=>{const i=$('ai-chat-input');if(i){i.value=`Зараз пара «${s.name}». `;i.focus()}},260)};
})();
