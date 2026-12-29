/* ===== Bento «Сьогодні»: grid snap + FLIP drag/resize ===== */
(function(){
const $=id=>document.getElementById(id),COLS=12,ROW=84,GAP=12,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const isM=()=>matchMedia('(max-width:820px)').matches,RM=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const fmtHM=m=>m>=60?`${Math.floor(m/60)} год${m%60?' '+m%60+' хв':''}`:`${m} хв`;
/* ---------- tile contents ---------- */
function ctx(){const {tot:nm}=now(),di=todayIdx(),ts=dayKey(),sdi=effIdx(di,ts),rot=di===5&&satRotation.enabled;
  const slots=daySlots(ts,di),v=vacInfo(ts),vac=v&&v.semEnd&&slots.length?null:v;
  return{nm,di,sdi,rot,vac,slots,cur:slots.find(s=>stat(s,nm)==='on'),nxt:slots.find(s=>stat(s,nm)==='up'),done:slots.filter(s=>stat(s,nm)==='done'),name:cfg.name||localStorage.getItem('ts_nickname')||'Студенте'}}
const linkBtns=(s,c1,c2)=>`<div class="btn-row">${s.link?`<a href="${esc(s.link)}" target="_blank" rel="noopener" class="${c1}">${ico('video',14)} Увійти</a>`:''}${s.gclass?`<a href="${esc(s.gclass)}" target="_blank" rel="noopener" class="${c2}">${ico('cap',14)} Клас</a>`:''}</div>`;
/* ---------- day timeline + next-day teaser (v2) ---------- */
const ACC_DAY=['понеділок','вівторок','середу','четвер','пʼятницю','суботу','неділю'];
const CHECK_SVG='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const CHECK_SM=CHECK_SVG.replace(/26/g,'22');
function dayStrip(C){const{slots,nm}=C;if(!slots.length)return'';
  const st=Math.min(...slots.map(s=>t2m(s.time))),en=Math.max(...slots.map(s=>t2m(s.time)+s.duration)),sp=Math.max(1,en-st),pc=m=>clamp((m-st)/sp*100,0,100);
  const blocks=slots.map(s=>{const a=t2m(s.time),e=a+s.duration,sj=getSubj(s.subjId);return`<i class="ds-b ${stat(s,nm)}" style="left:${pc(a)}%;width:${Math.max(2,pc(e)-pc(a))}%;--c:${sj.color}" title="${esc(sj.name)} · ${m2t(a)}–${m2t(e)}"></i>`}).join('');
  const mark=nm>=st&&nm<=en?`<u class="ds-now" style="left:${pc(nm)}%"></u>`:'';
  return`<div class="ds" aria-hidden="true"><div class="ds-t">${blocks}${mark}</div><div class="ds-l"><span>${m2t(st)}</span><span>${m2t(en)}</span></div></div>`}
const vacHero=C=>C.vac.semEnd?`<div class="bt-big0">${ico('sparkles',26)}</div><div class="bt-h">Канікули</div><div class="bt-mu">Семестр завершено, пар немає. Відпочивай, ${esc(C.name)}.</div>${tomorrowHtml(C)}<div class="btn-row"><button class="btn-b" onclick="semOpen()">Дати нового семестру</button></div>`:`<div class="bt-big0">${ico('sparkles',26)}</div><div class="bt-h">${esc(C.vac.name)}</div><div class="bt-mu">${C.vac.left>0?`Ще ${C.vac.left} ${pluralUk(C.vac.left,'день','дні','днів')} · до ${C.vac.to.split('-').reverse().slice(0,2).join('.')}`:'Сьогодні останній день'}. Пар за розкладом немає — відпочивай, ${esc(C.name)}.</div>${tomorrowHtml(C)}`;
function nextDay(C){const base=new Date();
  for(let k=1;k<=7;k++){const d=new Date(base.getFullYear(),base.getMonth(),base.getDate()+k),idx=(C.di+k)%7,ts=dayKey(d),sd=effIdx(idx,ts);
    const sl=daySlots(ts,idx);
    if(sl.length)return{sl,label:k===1?'Завтра':k>=7?'Наступного тижня':'У '+ACC_DAY[idx]}}
  return null}
function tomorrowHtml(C){const n=nextDay(C);if(!n)return'';const f=n.sl[0],s=getSubj(f.subjId);
  return`<div class="bt-tm"><span class="k">${n.label}</span><b>${esc(s.name)}</b><span class="mu">з ${m2t(t2m(f.time))} · ${n.sl.length} ${pluralUk(n.sl.length,'пара','пари','пар')}</span></div>`}
function nowState(C){return C.cur?'on':(C.done.length&&C.nxt)?'break':C.nxt?'next':'idle'}
function nowHtml(C){if(C.vac)return vacHero(C);const{cur,nxt,slots,nm,name,di,rot,done}=C,st=nowState(C);
  if(st==='on'){const s=getSubj(cur.subjId),a=t2m(cur.time),e=a+cur.duration,pct=clamp(Math.round((nm-a)/cur.duration*100),0,100);
    return`<span class="bt-live"><i></i>Іде пара</span><div class="bt-h">${esc(s.name)}</div>${s.teacher?`<div class="bt-mu">${ico('user',13)} ${esc(s.teacher)}</div>`:''}<div class="bt-mu">${m2t(a)} — ${m2t(e)} · залишилось <b style="color:var(--success)">${fmtHM(e-nm)}</b></div><div class="bt-bar"><b style="width:${pct}%"></b></div><div class="bt-row"><span>Пройшло <b>${pct}%</b></span><span>Залишилось <b>${100-pct}%</b></span></div><div class="bt-acts">${linkBtns(s,'btn-g','btn-b')}<div class="btn-row" style="margin-top:8px"><button class="btn-g" data-sid="${esc(s.id)}" onclick="btNote(this.dataset.sid)">Швидкий конспект</button><button class="btn-g" data-sid="${esc(s.id)}" onclick="btAsk(this.dataset.sid)">Запитати ІІ</button></div></div>${dayStrip(C)}`}
  if(st==='break'){const s=getSubj(nxt.subjId);return`<span class="bt-live y"><i></i>Перерва</span><div class="bt-h">Відпочивай, ${esc(name)}!</div><div class="bt-mu">Наступна пара о ${m2t(t2m(nxt.time))} — через <b style="color:var(--warn)">${fmtHM(t2m(nxt.time)-nm)}</b></div><div class="bt-nx">Далі: <b>${esc(s.name)}</b></div>${linkBtns(s,'btn-y','btn-b')}${dayStrip(C)}`}
  if(st==='next'){const s=getSubj(nxt.subjId);return`<span class="bt-live b"><i></i>Наступна пара</span><div class="bt-h">${esc(s.name)}</div>${s.teacher?`<div class="bt-mu">${ico('user',13)} ${esc(s.teacher)}</div>`:''}<div class="bt-mu">Початок о ${m2t(t2m(nxt.time))} · через <b style="color:var(--accent2)">${fmtHM(t2m(nxt.time)-nm)}</b></div>${linkBtns(s,'btn-b','btn-g')}${dayStrip(C)}`}
  if(slots.length)return`<div class="bt-big0">${CHECK_SVG}</div><div class="bt-h">Всі пари завершено!</div><div class="bt-mu">Гарного відпочинку, ${esc(name)}</div>${dayStrip(C)}${tomorrowHtml(C)}`;
  const off=isWeekend(di)&&!rot;return`<div class="bt-big0">${ico(off?'sparkles':'calendar',26)}</div><div class="bt-h">${off?'Сьогодні вихідний!':'Сьогодні пар немає'}</div><div class="bt-mu">${off?'Відпочивай':'Можна зайнятися нотатками'}, ${esc(name)}</div>${tomorrowHtml(C)}`}
function dayHtml(C){if(C.vac)return`<h2>${esc(C.vac.name)}<span>${C.vac.semEnd?'пар немає':C.vac.left>0?'ще '+C.vac.left+' '+pluralUk(C.vac.left,'день','дні','днів'):'останній день'}</span></h2><div class="bt-mu">Пар за розкладом немає — відпочивай.</div>`;const{slots,nm,done,cur,nxt,di,rot,sdi}=C;
  if(!slots.length)return`<h2>${DAYS[di]}</h2><div class="bt-mu">Сьогодні пар немає</div>`;
  const left=slots.length-done.length,end=Math.max(...slots.map(s=>t2m(s.time)+s.duration)),dp=dayProgress(slots,nm);
  return`<h2>${DAYS[di]}${rot?' · за '+SAT_ROT_DAYS[sdi]:''}<span>${nm<end?'до кінця: '+fmtHM(end-nm):'день завершено'}</span></h2>
  <div class="bt-big">${left} <small>з ${slots.length} ${pluralUk(slots.length,'пари','пар','пар')} залишилось</small></div>
  <div class="bt-bar a"><b style="width:${dp}%"></b></div>
  <div class="bt-row"><span>Пройдено <b>${done.length}</b></span><span>Зараз <b>${cur?1:0}</b></span><span>Далі <b>${Math.max(0,slots.length-done.length-(cur?1:0))}</b></span></div>
  ${nxt?`<div class="bt-nx">Далі: <b>${esc(getSubj(nxt.subjId).name)}</b> о ${m2t(t2m(nxt.time))}</div>`:''}`}
function lessonsHtml(C){const{slots,nm}=C;if(!slots.length)return`<h2>Розклад на сьогодні</h2><div class="bt-mu">Пар немає</div>`;
  return`<h2>Розклад на сьогодні <span>${C.done.length}/${slots.length} пар</span></h2>`+slots.map((sl,i)=>{const s=getSubj(sl.subjId),st=stat(sl,nm),clr={on:'var(--success)',up:'var(--accent2)',done:'var(--text4)'},lbl={on:'Зараз',up:'Скоро',done:'Пройшла'};
    return`<div class="bt-ls ${st}"><i style="background:${s.color}"></i><span class="n">${i+1}</span><div class="m"><b>${esc(s.name)}</b><small>${m2t(t2m(sl.time))}–${m2t(t2m(sl.time)+sl.duration)} · ${TYPE_LABELS[sl.type||'other']}</small></div><em style="color:${clr[st]}">${lbl[st]}</em></div>`}).join('')}
function msgHtml(){const d=(window.TSHoliday&&TSHoliday.message())||pickDailyMessage();return`<div class="bt-msg"><span>${d.icon}</span><div><b>${esc(d.title)}</b><p>${esc(d.text)}</p></div></div>`}
function dlHtml(){const t=Date.now(),L=notes.filter(n=>!n.done&&dlTs(n.deadline)!=null).sort((a,b)=>new Date(a.deadline)-new Date(b.deadline)).slice(0,6);
  return`<h2>Дедлайни<button class="bt-lnk" onclick="switchTab('notes')">Усі →</button></h2>`+(L.length?L.map(n=>{const d=new Date(n.deadline),diff=Math.round((d-t)/6e4),c=diff<=0?'var(--danger)':diff<=1440?'var(--warn)':'var(--text4)',lab=diff<=0?'прострочено':diff<=1440?'через '+fmtHM(diff):String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0');
    return`<div class="bt-it" onclick="openEditNote('${n.id}')"><i style="background:${c}"></i><span>${esc(n.text)}</span><em>${lab}</em></div>`}).join(''):`<div class="bt-empty">${CHECK_SM}<div><b>Усе під контролем</b><span>Дедлайнів немає</span></div><button class="bt-lnk" onclick="switchTab('notes')">Додати →</button></div>`)}
function healthHtml(){const e=healthJournal[dayKey()]||{},w=Number(e.water)||0,g=Math.max(1,Math.min(12,Number(healthGoals.water)||8));
  return`<h2>Здоров’я<span>${w} / ${healthGoals.water} склянок</span></h2><div class="bt-w">${Array.from({length:g},(_,i)=>`<button class="${i<w?'f':''}" aria-label="Склянка ${i+1}" onclick="btWater(${i+1})"></button>`).join('')}</div><div class="bt-row"><span>Сон <b>${e.sleep!=null&&e.sleep!==''?e.sleep+' год':'—'}</b></span><span>Кроки <b>${e.steps?Number(e.steps).toLocaleString('uk-UA'):'—'}</b></span></div>`}
function weekHtml(C){const mx=Math.max(1,...DAYS.map((_,i)=>(schedule[i]||[]).length));
  return`<h2>Тиждень<span>${DAYS.reduce((s,_,i)=>s+(schedule[i]||[]).length,0)} пар</span></h2><div class="bt-bars">${DAYS.slice(0,6).map((d,i)=>`<div class="${i===C.di?'t':''}"><i style="height:${Math.max(6,(schedule[i]||[]).length/mx*100)}%"></i>${d.slice(0,2)}</div>`).join('')}</div>`}
/* pomodoro */
const P={len:1500,left:1500,run:false,id:0};
const pf=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
function pomoHtml(){return`<h2>Фокус</h2><div class="bt-pt" id="bt-pt">${pf(P.left)}</div><div class="bt-pm">${[[25,'25 хв'],[50,'50 хв'],[5,'Перерва']].map(([m,l])=>`<button class="${P.len===m*60?'on':''}" onclick="pomoSet(${m})">${l}</button>`).join('')}</div><button class="btn-b" onclick="pomoToggle()" id="bt-pb">${P.run?'Пауза':P.left<P.len?'Продовжити':'Почати'}</button>`}
window.pomoSet=m=>{clearInterval(P.id);P.run=false;P.len=P.left=m*60;paint('pomo')};
window.pomoToggle=()=>{haptic();if(P.run){clearInterval(P.id);P.run=false;return paint('pomo')}if(!P.left)P.left=P.len;P.run=true;
  P.id=setInterval(()=>{P.left--;const e=$('bt-pt');if(e)e.textContent=pf(P.left);if(P.left<=0){clearInterval(P.id);P.run=false;try{navigator.vibrate&&navigator.vibrate([80,60,80])}catch(x){}toast('✅ Час вийшов!');paint('pomo')}},1000);paint('pomo')};
window.btWater=n=>{const k=dayKey(),e=healthJournal[k]||(healthJournal[k]={});e.water=(Number(e.water)||0)===n?n-1:n;saveHealthJournal();haptic();paint('health')};
const REG={
 msg:{n:'Повідомлення дня',min:[3,1],html:msgHtml},
 now:{n:'Пара зараз',min:[4,3],html:nowHtml},
 day:{n:'День',min:[3,2],html:dayHtml},
 lessons:{n:'Розклад дня',min:[4,2],html:lessonsHtml},
 dl:{n:'Дедлайни',min:[3,2],html:dlHtml},
 health:{n:'Здоров’я',min:[3,2],html:healthHtml},
 week:{n:'Тиждень',min:[3,2],html:weekHtml},
 pomo:{n:'Фокус',min:[3,3],html:pomoHtml},
 note:{n:'Швидка нотатка',min:[3,2],html:()=>`<h2>Швидка нотатка</h2><div class="bt-qn"><input id="bt-qn-in" placeholder="Що потрібно зробити?" maxlength="300" onkeydown="if(event.key==='Enter')btQuick()"><button class="btn-b" onclick="btQuick()">Додати</button></div>`}};
window.BT_REG=REG;
window.btQuick=()=>{const i=document.getElementById('bt-qn-in'),t=(i&&i.value||'').trim();if(!t)return;notes.unshift({id:'n'+Date.now()+'_'+Math.random().toString(36).slice(2,8),text:t,deadline:null,done:false,createdAt:Date.now(),attachments:[]});saveNotes();if(typeof checkNoteReminders==='function')checkNoteReminders();i.value='';toast('✅ Нотатку додано');haptic();paint('dl')};
// V6: за замовчуванням тільки «Наступна пара» і розклад; решту плиток додають кнопкою (btAdd). Збережені розкладки не змінюються.
const DEF={d:[{id:'now',w:7,h:4},{id:'lessons',w:5,h:4}],
 m:[{id:'now',w:2},{id:'lessons',w:2}]};
/* ---------- layout state ---------- */
let LAY=[],editing=false,D=null,KEY='d',ENTER=true;
const key=()=>isM()?'m':'d';
function loadLay(){KEY=key();const S=cfg.bento&&cfg.bento[KEY],seen=new Set();
  return(Array.isArray(S)?S:DEF[KEY]).filter(t=>t&&REG[t.id]&&!seen.has(t.id)&&seen.add(t.id)).map(t=>({id:t.id,w:clamp(+t.w||REG[t.id].min[0],KEY==='m'?1:REG[t.id].min[0],KEY==='m'?2:COLS),h:clamp(+t.h||REG[t.id].min[1],KEY==='m'?1:REG[t.id].min[1],8)}))}
function saveLay(){cfg.bento={...(cfg.bento||{}),[KEY]:LAY.map(({id,w,h})=>({id,w,h}))};saveCfg()}
const span=(el,t)=>{if(KEY==='m'){el.style.gridColumn='span '+t.w;el.style.gridRow=''}else{el.style.gridColumn='span '+t.w;el.style.gridRow='span '+t.h}};
function mkTile(t,C){const r=REG[t.id],el=document.createElement('section');el.className='tile bt-'+t.id+(t.id==='now'?' st-'+nowState(C):'');el.dataset.id=t.id;span(el,t);
  el.innerHTML=`<div class="bt-chrome"><button class="bt-b" data-act="drag" aria-label="Перетягнути ${r.n}"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></button>${KEY==='m'?'<button class="bt-b" data-act="size" aria-label="Змінити ширину">↔</button>':''}<button class="bt-b" data-act="rm" aria-label="Прибрати">✕</button></div><div class="in">${r.html(C)}</div>${KEY==='m'?'':'<span class="bt-rz" data-act="rz" aria-label="Змінити розмір"></span>'}`;return el}
function paint(id){if(D)return;const el=document.querySelector(`#bento .tile[data-id="${id}"]`);if(!el)return;const C=ctx(),i=el.querySelector('.in'),s=i.scrollTop;i.innerHTML=REG[id].html(C);i.scrollTop=s}
/* ---------- «розумна» підказка над плитками (v4) ----------
   Обирає ОДНУ найважливішу річ для цього моменту дня і дає одну дію. Нічого не вигадує: лише розклад, дедлайни й вода. */
const NDG_HIDE=new Set();
const NI={clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',warn:'<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.01"/>',check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',drop:'<path d="M12 3s-6 6.7-6 11a6 6 0 0012 0c0-4.3-6-11-6-11z"/>'};
const nsvg=n=>`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NI[n]}</svg>`;
function pickNudge(){
  const C=ctx(),nm=C.nm,now=Date.now(),H=new Date().getHours(),out=[];
  const dl=notes.filter(n=>!n.done&&dlTs(n.deadline)!=null).map(n=>({n,diff:Math.round((new Date(n.deadline)-now)/6e4)})).sort((a,b)=>a.diff-b.diff)[0];
  if(C.vac)out.push({k:'vac'+C.vac.from,p:35,tone:'ok',ic:'check',t:C.vac.semEnd?'Канікули: семестр завершено':`${C.vac.name}${C.vac.left>0?': ще '+C.vac.left+' '+pluralUk(C.vac.left,'день','дні','днів'):': сьогодні останній день'}`,s:'Розклад пар на ці дні не показується й не нагадує.'});
  const dw=(window.dwGet?dwGet():[]).map(w=>({w,n:notes.find(x=>x.id===w.id)})).find(x=>x.n);
  if(dw)out.push({k:'dw'+dw.w.id,p:95,tone:'warn',ic:'warn',t:`Некоректна дата в нотатці «${String(dw.n.text).slice(0,40)}»`,s:`Було: «${dw.w.raw}». Відкрий нотатку, перевір і виправ дату.`,lab:'Виправити',act:`openEditNote('${dw.n.id}')`});
  if(dl&&dl.diff<=0)out.push({k:'od'+dl.n.id,p:100,tone:'danger',ic:'warn',t:'Прострочено: '+dl.n.text,s:'Дедлайн уже минув — відкрий і закрий або перенеси.',lab:'Відкрити',act:`openEditNote('${dl.n.id}')`});
  if(!C.cur&&C.nxt){const d=t2m(C.nxt.time)-nm,s=getSubj(C.nxt.subjId);
    if(d>0&&d<=20)out.push({k:'ls'+C.nxt.id,p:90,tone:'accent',ic:'clock',t:`Через ${fmtHM(d)} пара: ${s.name}`,s:s.teacher||'Підготуйся — відкрий конспект або посилання.',lab:s.link?'Увійти':'Конспект',href:s.link||'',act:s.link?'':`btNote('${s.id}')`})}
  if(dl&&dl.diff>0&&dl.diff<=1440)out.push({k:'dl'+dl.n.id,p:70,tone:'warn',ic:'warn',t:`Дедлайн через ${fmtHM(dl.diff)}: ${dl.n.text}`,s:'Найближчий із твоїх дедлайнів.',lab:'Відкрити',act:`openEditNote('${dl.n.id}')`});
  if(C.cur){const e=t2m(C.cur.time)+C.cur.duration-nm;if(e<=5)out.push({k:'end'+C.cur.id,p:60,tone:'accent',ic:'clock',t:`Пара закінчується через ${fmtHM(Math.max(e,1))}`,s:C.nxt?`Далі: ${getSubj(C.nxt.subjId).name}`:'Це остання пара на сьогодні.'})}
  if(!C.cur&&!C.nxt&&C.slots.length){const n=nextDay(C);out.push({k:'done'+dayKey(),p:40,tone:'ok',ic:'check',t:'Пари на сьогодні закінчились',s:n?`${n.label}: ${getSubj(n.sl[0].subjId).name} з ${m2t(t2m(n.sl[0].time))}`:'Гарного відпочинку!'})}
  const w=(typeof healthJournal!=='undefined'&&healthJournal[dayKey()]&&healthJournal[dayKey()].water)||0;
  if(H>=15&&H<22&&w<4)out.push({k:'wt'+dayKey(),p:30,tone:'accent',ic:'drop',t:`Води випито ${w} з 8 склянок`,s:'Ще є час наздогнати норму до вечора.',lab:'Відмітити',act:"switchTab('health')"});
  return out.filter(x=>!NDG_HIDE.has(x.k)).sort((a,b)=>b.p-a.p)[0]||null}
window.ndgHide=k=>{NDG_HIDE.add(k);renderNudge()};
function renderNudge(){const el=document.getElementById('bt-nudge');if(!el)return;
  if(editing){el.innerHTML='';return}
  const n=pickNudge();if(!n){el.innerHTML='';return}
  const btn=n.lab?(n.href?`<a class="ndg-b" href="${esc(n.href)}" target="_blank" rel="noopener">${n.lab}</a>`:`<button class="ndg-b" onclick="${n.act}">${n.lab}</button>`):'';
  el.innerHTML=`<div class="bt-nudge ${n.tone}" role="status"><span class="ndg-i">${nsvg(n.ic)}</span><div class="ndg-t"><b>${esc(n.t)}</b><span>${esc(n.s)}</span></div>${btn}<button class="ndg-x" aria-label="Сховати підказку" onclick="ndgHide('${n.k}')">${nsvg('x')}</button></div>`}
setInterval(()=>{if(typeof ctab==='undefined'||ctab==='today'){renderNudge();applyAutoOrder()}},30000);
/* ---------- авто-підйом плиток за контекстом дня (v5) ----------
   Не чіпає збережену розкладку: лише CSS-order для 1–2 найважливіших плиток. Вимкнути: «Вигляд» → «Плитки». */
function autoPromote(){
  const C=ctx(),nm=C.nm,H=new Date().getHours(),pro=[];
  const dl=notes.filter(n=>!n.done&&dlTs(n.deadline)!=null).map(n=>Math.round((new Date(n.deadline)-Date.now())/6e4)).sort((a,b)=>a-b)[0];
  const w=(typeof healthJournal!=='undefined'&&healthJournal[dayKey()]&&healthJournal[dayKey()].water)||0;
  const lessonOn=!!C.cur||(!C.cur&&C.nxt&&t2m(C.nxt.time)-nm<=30);
  if(lessonOn)pro.push('now');
  else if(dl!=null&&dl<=1440)pro.push('dl','now');
  else if(!C.cur&&!C.nxt&&C.slots.length){if(dl!=null&&dl<=4320)pro.push('dl');if(H>=17&&w<4)pro.push('health')}
  return pro}
function applyAutoOrder(){
  const tiles=[...document.querySelectorAll('#bento .tile[data-id]')];
  tiles.forEach(t=>t.style.order='');
  if(editing||cfg.bentoAuto===false)return;
  const pro=autoPromote().filter(id=>tiles.some(t=>t.dataset.id===id));
  pro.forEach((id,i)=>{const t=tiles.find(x=>x.dataset.id===id);if(t)t.style.order=String(i-pro.length)})}
window.renderBento=function(force){
  if(window.cleanNoteDeadlines)cleanNoteDeadlines();const root=$('tab-today');if(!root||(D))return;if(editing&&!force)return;
  const keep={};root.querySelectorAll('.tile').forEach(t=>{const i=t.querySelector('.in');if(i)keep[t.dataset.id]=i.scrollTop});
  LAY=loadLay();const C=ctx();
  const hid=Object.keys(REG).filter(k=>!LAY.some(t=>t.id===k));
  root.innerHTML=(editing?'':`<div class="bt-bar2"><button class="chip" onclick="toggleBentoEdit()">Налаштувати плитки</button></div>`)+
   (editing?`<div class="bt-tray"><span>Додати:</span>${hid.map(k=>`<button class="chip" onclick="btAdd('${k}')">+ ${REG[k].n}</button>`).join('')||'<em>усі плитки на екрані</em>'}<span style="flex:1"></span><button class="chip" onclick="btReset()">Скинути</button><button class="chip on" onclick="toggleBentoEdit()">Готово</button></div>`:'')+
   '<div id="bt-nudge"></div><div class="bento'+(editing?' edit':'')+'" id="bento"></div>';
  const g=$('bento');LAY.forEach((t,n)=>{const el=mkTile(t,C);el.style.setProperty('--i',n);g.appendChild(el);const i=el.querySelector('.in');if(keep[t.id])i.scrollTop=keep[t.id]});
  if(ENTER){g.classList.add('bt-first');ENTER=false;setTimeout(()=>g.classList.remove('bt-first'),900)}
  renderNudge();applyAutoOrder();
   const b=$('bento-btn');if(b){b.textContent=editing?'Готово':'Плитки';b.classList.toggle('on',editing)}};
window.toggleBentoEdit=function(){haptic();editing=!editing;renderBento(true)};
function stopEdit(){if(editing){editing=false;if(ctab==='today')renderBento(true)}}
window.btAdd=id=>{const m=REG[id].min,d=(DEF[key()]||[]).find(x=>x.id===id);LAY.push({id,w:d?d.w:Math.max(m[0],KEY==='m'?1:4),h:d?d.h||m[1]:Math.max(m[1],2)});saveLay();renderBento(true);const el=document.querySelector(`#bento .tile[data-id="${id}"]`);if(el){el.classList.add('bt-new');el.scrollIntoView({block:'nearest',behavior:'smooth'})}};
window.btReset=()=>{if(!confirm('Повернути стандартну розкладку плиток?'))return;const c={...(cfg.bento||{})};delete c[key()];cfg.bento=c;saveCfg();renderBento(true);toast('✅ Розкладку скинуто')};
/* ---------- FLIP ---------- */
function flip(g,fn,skip){if(RM()){fn();return}const els=[...g.children].filter(c=>c!==skip),f=new Map(els.map(c=>[c,c.getBoundingClientRect()]));fn();
  els.forEach(c=>{const a=f.get(c),b=c.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;if(!dx&&!dy)return;c.style.transition='none';c.style.transform=`translate(${dx}px,${dy}px)`;c.getBoundingClientRect();
    c.style.transition='transform .22s cubic-bezier(.2,.8,.2,1)';c.style.transform='';const done=()=>{c.style.transition=''};c.addEventListener('transitionend',done,{once:true});setTimeout(done,260)})}
/* ---------- pointer interactions ---------- */
/* long-press / hold anywhere on a tile to pick it up */
const INTER='button,a,input,textarea,select,label,[data-act],.bt-it,.bt-w';let LP=null;
const blockScroll=e=>{if(D||(LP&&LP.armed))e.preventDefault()};
function lpEnd(){removeEventListener('pointermove',lpMove);removeEventListener('pointerup',lpEnd);removeEventListener('pointercancel',lpEnd);if(LP&&LP.t)clearTimeout(LP.t);LP=null;if(!D)document.removeEventListener('touchmove',blockScroll)}
function lpMove(e){if(!LP)return;LP.px=e.clientX;LP.py=e.clientY;const m=Math.abs(e.clientX-LP.x)+Math.abs(e.clientY-LP.y);
  if(!LP.armed){if(editing&&!LP.touch&&m>5){pickup();return}if(m>9)lpEnd()}}
function pickup(){const L=LP;if(!L)return;clearTimeout(L.t);removeEventListener('pointermove',lpMove);removeEventListener('pointerup',lpEnd);removeEventListener('pointercancel',lpEnd);LP=null;
  if(!editing){editing=true;renderBento(true);haptic()}
  const el=document.querySelector(`#bento .tile[data-id="${L.id}"]`);if(el)begin({clientX:L.px,clientY:L.py},el,'drag')}
$('tab-today').addEventListener('pointerdown',e=>{if(D||e.button>0)return;const el=e.target.closest('.tile');if(!el||e.target.closest(INTER))return;
  const touch=e.pointerType==='touch';LP={id:el.dataset.id,x:e.clientX,y:e.clientY,px:e.clientX,py:e.clientY,touch,armed:false};
  if(!(editing&&!touch))LP.t=setTimeout(()=>{if(LP){LP.armed=true;pickup()}},editing?200:420);
  document.addEventListener('touchmove',blockScroll,{passive:false});addEventListener('pointermove',lpMove);addEventListener('pointerup',lpEnd);addEventListener('pointercancel',lpEnd)});
$('tab-today').addEventListener('contextmenu',e=>{if(LP||D||editing)e.preventDefault()});
$('tab-today').addEventListener('pointerdown',e=>{if(!editing)return;const a=e.target.closest('[data-act]');if(!a)return;const el=a.closest('.tile'),act=a.dataset.act;
  if(act==='rm'){e.preventDefault();LAY=LAY.filter(t=>t.id!==el.dataset.id);saveLay();el.classList.add('bt-out');setTimeout(()=>{flip(el.parentNode,()=>el.remove());renderBentoTray()},170);return}
  if(act==='size'){e.preventDefault();const t=LAY.find(x=>x.id===el.dataset.id);t.w=t.w===2?1:2;saveLay();flip(el.parentNode,()=>span(el,t));haptic();return}
  if(act==='drag'||act==='rz'){e.preventDefault();begin(e,el,act)}});
function renderBentoTray(){const tr=document.querySelector('.bt-tray');if(!tr)return;const hid=Object.keys(REG).filter(k=>!LAY.some(t=>t.id===k));
  tr.innerHTML=`<span>Додати:</span>${hid.map(k=>`<button class="chip" onclick="btAdd('${k}')">+ ${REG[k].n}</button>`).join('')||'<em>усі плитки на екрані</em>'}<span style="flex:1"></span><button class="chip" onclick="btReset()">Скинути</button><button class="chip on" onclick="toggleBentoEdit()">Готово</button>`}
function begin(e,el,mode){const g=el.parentNode,r=el.getBoundingClientRect(),gh=document.createElement('div');gh.className='bt-ghost';gh.style.gridColumn=el.style.gridColumn;gh.style.gridRow=el.style.gridRow;if(KEY==='m')gh.style.height=r.height+'px';
  el.after(gh);el.style.width=r.width+'px';el.style.height=r.height+'px';el.classList.add('bt-drag');if(mode==='rz')el.classList.add('bt-resz');
  const t=LAY.find(x=>x.id===el.dataset.id);D={mode,el,g,gh,t,gx:e.clientX-r.left,gy:e.clientY-r.top,x0:e.clientX,y0:e.clientY,w0:r.width,h0:r.height,px:e.clientX,py:e.clientY,sw:t.w,sh:t.h,last:null,raf:0};
  document.body.classList.add('bt-dragging');haptic();place();addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);D.raf=requestAnimationFrame(loop)}
function mv(e){D.px=e.clientX;D.py=e.clientY;place()}
function loop(){if(!D)return;const y=D.py;if(y<70)scrollBy(0,-14);else if(y>innerHeight-70)scrollBy(0,14);place();D.raf=requestAnimationFrame(loop)}
function place(){const{el,g,gh}=D,gr=g.getBoundingClientRect();
  if(D.mode==='drag'){el.style.transform=`translate(${D.px-gr.left-D.gx}px,${D.py-gr.top-D.gy}px) scale(1.02)`;
    const lx=D.px-gr.left,ly=D.py-gr.top,kids=[...g.children],tg=kids.find(c=>c!==el&&c!==gh&&lx>=c.offsetLeft&&lx<=c.offsetLeft+c.offsetWidth&&ly>=c.offsetTop&&ly<=c.offsetTop+c.offsetHeight);
    if(tg&&tg!==D.last){D.last=tg;const after=kids.indexOf(gh)<kids.indexOf(tg);flip(g,()=>tg[after?'after':'before'](gh),el);haptic()}else if(!tg)D.last=null}
  else{const w=Math.max(120,D.w0+D.px-D.x0),h=Math.max(80,D.h0+D.py-D.y0);el.style.width=w+'px';el.style.height=h+'px';
    const cw=(gr.width+GAP)/COLS,mn=REG[D.t.id].min,sw=clamp(Math.round((w+GAP)/cw),mn[0],COLS),sh=clamp(Math.round((h+GAP)/(ROW+GAP)),mn[1],8);
    if(sw!==D.sw||sh!==D.sh){D.sw=sw;D.sh=sh;flip(g,()=>{gh.style.gridColumn='span '+sw;gh.style.gridRow='span '+sh},el);haptic()}
    el.style.transform=`translate(${gh.offsetLeft}px,${gh.offsetTop}px)`}}
function up(){document.removeEventListener('touchmove',blockScroll);removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);cancelAnimationFrame(D.raf);
  const{el,g,gh,t}=D;el.classList.add('bt-settle');const r=gh.getBoundingClientRect();
  el.style.transform=`translate(${gh.offsetLeft}px,${gh.offsetTop}px)`;el.style.width=r.width+'px';el.style.height=r.height+'px';
  let fin=false;const end=()=>{if(fin)return;fin=true;if(D.mode==='rz'){t.w=D.sw;t.h=D.sh}
    gh.replaceWith(el);el.classList.remove('bt-drag','bt-resz','bt-settle');el.style.cssText='';span(el,t);
    LAY=[...g.children].filter(c=>c.classList&&c.classList.contains('tile')).map(c=>LAY.find(x=>x.id===c.dataset.id)).filter(Boolean);saveLay();D=null;document.body.classList.remove('bt-dragging')};
  el.addEventListener('transitionend',end,{once:true});setTimeout(end,RM()?0:260)}
/* ---------- wiring ---------- */
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&editing&&!D){editing=false;renderBento(true)}});
const _sm=window.syncMnav;window.syncMnav=function(t){if(t!=='today')stopEdit();else ENTER=true;document.body.classList.add('tab-enter');clearTimeout(window.__te);window.__te=setTimeout(()=>document.body.classList.remove('tab-enter'),750);document.body.classList.toggle('on-today',t==='today');return _sm(t)};
matchMedia('(max-width:820px)').addEventListener('change',()=>{if(!D&&ctab==='today')renderBento(true)});
document.body.classList.toggle('on-today',ctab==='today');
window.renderToday=()=>renderBento();
renderBento(true);
})();
