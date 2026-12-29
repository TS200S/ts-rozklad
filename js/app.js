// ===== CONSTANTS =====
const DAYS=['Понеділок','Вівторок','Середа','Четвер','Пятниця','Субота','Неділя'];
const DS=['Пн','Вт','Ср','Чт','Пт','Сб','Нд'];
const MONTH_UK=['Січень','Лютий','Березень','Квітень','Травень','Червень','Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];
const COLORS=['#2563eb','#00d68f','#8b5cf6','#f59e0b','#ef4444','#ec4899','#06b6d4','#f97316','#10b981','#a78bfa','#6366f1','#facc15'];
const TYPE_LABELS={lecture:'Лекція',practice:'Практика',seminar:'Семінар',lab:'Лабораторна',other:'Інше'};
const TYPE_ICONS={lecture:'📖',practice:'✏️',seminar:'💬',lab:'🔬',other:'📌'};

const DEF_SUBJECTS=[
  {id:'s1',name:'Вища математика',teacher:'',link:'',gclass:'',color:'#2563eb'},
  {id:'s2',name:'Фізика',teacher:'',link:'',gclass:'',color:'#00d68f'},
  {id:'s3',name:'Програмування',teacher:'',link:'',gclass:'',color:'#8b5cf6'},
];
const DEF_SCH={0:[{subjId:'s1',time:'08:30',duration:80,type:'lecture'},{subjId:'s3',time:'10:00',duration:80,type:'practice'}],1:[{subjId:'s2',time:'10:00',duration:80,type:'lecture'}],2:[{subjId:'s1',time:'08:30',duration:80,type:'seminar'},{subjId:'s2',time:'10:00',duration:80,type:'lab'}],3:[{subjId:'s3',time:'13:30',duration:80,type:'lecture'}],4:[{subjId:'s1',time:'08:30',duration:80,type:'practice'}],5:[],6:[]};
const DEF_CFG={holidayLevel:'auto',name:'Студенте',theme:'blue',font:'exo',time24:true,megaLink:'',notif10:true,notif5:true,glass:false,animBg:false,gradText:false,clockStyle:'minimal',clockSecs:false,tabAnim:'slide',bgPreset:'aurora',splashAnim:'classic',holidayFx:true,waterReminder:true,breakReminder:true,dailySummary:true,periods:[{n:1,start:'09:00',end:'10:00'},{n:2,start:'10:10',end:'11:10'},{n:3,start:'11:20',end:'12:20'},{n:4,start:'12:30',end:'13:30'},{n:5,start:'13:40',end:'14:40'},{n:6,start:'14:50',end:'15:50'}]};

function load(k,def){try{const s=localStorage.getItem(k);return s?JSON.parse(s):JSON.parse(JSON.stringify(def));}catch{return JSON.parse(JSON.stringify(def));}}
let schedule=load('ts_sch',DEF_SCH);
let subjects=load('ts_subjs',DEF_SUBJECTS);
let cfg={...DEF_CFG,...load('ts_cfg',{})};
let applyingRemote=false;
let lastSyncedTs=Number(localStorage.getItem('ts_sync_ts')||0);
let notes=load('ts_notes',[]);
let oneOffLessons=load('ts_oneoff',[]);
[5,6].forEach(d=>{if(!schedule[d])schedule[d]=[];});
const saveS=()=>{localStorage.setItem('ts_sch',JSON.stringify(schedule));queueServerSync();};
const saveSubjs=()=>{localStorage.setItem('ts_subjs',JSON.stringify(subjects));queueServerSync();};
const saveNotes=()=>{localStorage.setItem('ts_notes',JSON.stringify(notes));queueServerSync();};
/* дедлайн: приймаємо лише справжню дату 2000–2100 («234567-04-23» з поля вводу → null, а не «NaN.NaN.NaN») */
function dlTs(v){if(!v)return null;const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(v));if(!m)return null;const y=+m[1];if(y<2000||y>2100)return null;const t=new Date(v).getTime();return Number.isFinite(t)?t:null}
/* Канікули: cfg.semester.breaks=[{n,f,t}] — у ці дні пари не показуємо й не нагадуємо про них */
function vacInfo(ds){const S=cfg.semester||{},d=ds||dayKey();
  for(const b of (S.breaks||[])){if(b&&/^\d{4}-\d{2}-\d{2}$/.test(b.f)&&/^\d{4}-\d{2}-\d{2}$/.test(b.t)&&b.f<=d&&d<=b.t){
    return{name:b.n||'Канікули',from:b.f,to:b.t,left:Math.round((new Date(b.t+'T00:00:00')-new Date(d+'T00:00:00'))/864e5)}}}
  if(semEnded(S,d))return{name:'Канікули',from:S.holidays,semEnd:true};
  return null}
/* Семестр завершено: дата канікул настала і новий семестр ще не почався */
function semEnded(S,d){const re=/^\d{4}-\d{2}-\d{2}$/;if(!re.test(S.holidays||'')||d<S.holidays)return false;return!(re.test(S.start||'')&&S.start>S.holidays&&d>=S.start)}
/* Єдине правило, які пари є в конкретний день. Після кінця семестру лишаються тільки разові (перескладання тощо) */
function daySlots(ds,idx){const v=vacInfo(ds);if(v&&!v.semEnd)return[];
  return[...(v?[]:(schedule[effIdx(idx,ds)]||[])),...oneOffLessons.filter(x=>x.date===ds)].sort((a,b)=>t2m(a.time)-t2m(b.time))}
/* Некоректну дату НЕ ховаємо мовчки: лишаємо попередження (до виправлення), показуємо повідомлення, чіп у нотатці й підказку на «Сьогодні» */
const DW_KEY='ts_datewarn';
function dwGet(){try{const v=JSON.parse(localStorage.getItem(DW_KEY)||'[]');return Array.isArray(v)?v:[]}catch{return[]}}
function dwSet(v){try{localStorage.setItem(DW_KEY,JSON.stringify(v.slice(0,20)))}catch{}}
function dwClear(id){const c=dwGet();if(c.some(x=>x.id===id))dwSet(c.filter(x=>x.id!==id))}
function cleanNoteDeadlines(){
  const bad=[];notes.forEach(n=>{if(n.deadline&&dlTs(n.deadline)==null){bad.push({id:n.id,raw:String(n.deadline).slice(0,30),t:String(n.text||'').slice(0,40)});n.deadline=null}});
  if(!bad.length)return false;
  const cur=dwGet();bad.forEach(b=>{if(!cur.some(x=>x.id===b.id))cur.push({id:b.id,raw:b.raw})});dwSet(cur);saveNotes();
  try{toast(bad.length===1?`⚠️ У нотатці «${bad[0].t}» некоректна дата «${bad[0].raw}». Перевір і виправ.`:`⚠️ У ${bad.length} нотатках некоректні дати. Відкрий «Нотатки», перевір і виправ.`)}catch{}
  return true}
function noteWarnHtml(n){const w=dwGet().find(x=>x.id===n.id);if(!w)return'';
  return`<div class="dwarn" role="alert" onclick="event.stopPropagation();openEditNote('${esc(n.id)}')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.01"/></svg><span>Некоректна дата «${esc(w.raw)}» — перевір і виправ</span></div>`}
const saveOneOff=()=>{localStorage.setItem('ts_oneoff',JSON.stringify(oneOffLessons));queueServerSync();};
const saveCfg=()=>{localStorage.setItem('ts_cfg',JSON.stringify(cfg));queueServerSync();};

// ===== SATURDAY ROTATION (make-up days) =====
// Some schedules use Saturdays as make-up days that rotate through the
// working week (e.g. this Saturday = Thursday's lessons, next Saturday =
// Friday's, etc). satRotation.overrides lets a specific Saturday be pinned
// to a day manually when the automatic rotation doesn't match what's
// actually announced.
let satRotation=load('ts_satrot',{enabled:false,anchorDate:'',anchorDayIdx:0,overrides:{}});
const saveSatRotation=()=>{localStorage.setItem('ts_satrot',JSON.stringify(satRotation));queueServerSync();};
const SAT_ROT_DAYS=['Понеділок','Вівторок','Середа','Четвер','Пятниця'];
function resolveSatIndex(dateStr){
  if(!satRotation||!satRotation.enabled)return 5;
  const ov=satRotation.overrides&&satRotation.overrides[dateStr];
  if(Number.isInteger(ov)&&ov>=0&&ov<=4)return ov;
  if(!satRotation.anchorDate||!/^\d{4}-\d{2}-\d{2}$/.test(satRotation.anchorDate)||isNaN(new Date(satRotation.anchorDate+'T00:00:00')))return 5;
  const anchor=new Date(satRotation.anchorDate+'T00:00:00'),target=new Date(dateStr+'T00:00:00');
  if(isNaN(anchor)||isNaN(target))return 5;
  const weeks=Math.round((target-anchor)/(7*24*60*60*1000));
  return ((Number(satRotation.anchorDayIdx||0)+weeks)%5+5)%5;
}
function effIdx(rawIdx,dateStr){return rawIdx===5?resolveSatIndex(dateStr):rawIdx;}
// ===== HEALTH JOURNAL =====
// Keyed by date (YYYY-MM-DD) -> {sleep,mood,water,steps,workout,weight,note}. Synced to the
// server like notes; the AI assistant reads and writes the same data.
const HL_DEFAULT_GOALS={sleep:8,water:8,steps:8000,workout:30};
let healthJournal=load('ts_health',{});
let healthGoals=Object.assign({},HL_DEFAULT_GOALS,load('ts_health_goals',{}));
const saveHealthJournal=()=>{localStorage.setItem('ts_health',JSON.stringify(healthJournal));queueServerSync();};
const saveHealthGoals=()=>{localStorage.setItem('ts_health_goals',JSON.stringify(healthGoals));queueServerSync();};
let study=Object.assign({abs:[],pts:[],tg:{},rm:{}},load('ts_study',{}));
const saveStudy=()=>{localStorage.setItem('ts_study',JSON.stringify(study));queueServerSync();};
// local calendar date (not UTC) so the "day" flips at local midnight
function dayKey(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
let hlDate=dayKey();
function healthEntry(date){return Object.assign({sleep:null,mood:null,water:null,steps:null,workout:null,weight:null,note:''},healthJournal[date]||{});}
function todayHealthEntry(){return healthEntry(dayKey());}
function setHealth(date,patch){healthJournal[date]=Object.assign(healthEntry(date),patch);saveHealthJournal();}
function setTodayHealth(patch){setHealth(dayKey(),patch);}
function recentHealthEntries(n=7){
  return Object.keys(healthJournal).sort().reverse().slice(0,n)
    .map(d=>({date:d,...healthJournal[d]}));
}
const hlNum=v=>v===''||v==null?null:Number(v);

// ===== QUOTES (pool refilled by the AI / scheduled job; shown with author + source) =====
let quotesCache=load('ts_quotes_v1',{own:[],pool:[],at:0});
const allQuotes=()=>[...(quotesCache.own||[]),...(quotesCache.pool||[])];
const quoteShift=()=>{try{return Number(localStorage.getItem('ts_quote_shift')||0)||0;}catch{return 0;}};
function pickQuote(){
  const list=allQuotes();if(!list.length)return null;
  const seed=dayKey().split('-').reduce((a,c)=>a*31+Number(c),7);
  return list[Math.abs(seed+quoteShift())%list.length];
}
const quoteMeta=q=>'— '+q.author+(q.source?', «'+q.source+'»':'');
function nextQuote(){try{localStorage.setItem('ts_quote_shift',String(quoteShift()+1));}catch{}if(ctab==='today')renderToday();else if(ctab==='health')renderHealth();}
async function loadQuotes(force){
  if(localStorage.getItem('ts_authed')!=='1')return;
  if(!force&&Date.now()-(quotesCache.at||0)<6*3600*1000)return;
  try{
    const r=await fetch('/.netlify/functions/quotes',{credentials:'same-origin',headers:authHeaders()});
    if(!r.ok)return;const d=await r.json();
    quotesCache={own:Array.isArray(d.own)?d.own:[],pool:Array.isArray(d.pool)?d.pool:[],at:Date.now()};
    try{localStorage.setItem('ts_quotes_v1',JSON.stringify(quotesCache));}catch{}
    if(ctab==='today')renderToday();else if(ctab==='health')renderHealth();
  }catch{}
}
async function quotesApi(body){
  const r=await fetch('/.netlify/functions/quotes',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify(body)});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||('HTTP '+r.status));return d;
}
async function deleteQuoteUi(id){if(!confirm('Видалити цю цитату?'))return;try{await quotesApi({action:'delete',id});await loadQuotes(true);}catch(e){alert('❌ '+e.message);}}
async function addQuoteUi(){
  const text=prompt('Текст цитати:');if(!text)return;
  const author=prompt('Автор:');if(!author)return;
  const source=prompt('Джерело (книга/твір/промова), необов’язково:')||'';
  try{await quotesApi({action:'add',text,author,source});await loadQuotes(true);}catch(e){alert('❌ '+e.message);}
}

// ===== ADVICE / SUPPORT QUOTES (rule-based, no AI, no network) =====
const SUPPORT_QUOTES=[
  'Маленькі кроки теж наближають до мети.',
  'Відпочинок — це теж частина продуктивності.',
  'Ти вже зробив(ла) більше, ніж думаєш.',
  'Один складний день не визначає весь семестр.',
  'Прогрес важливіший за ідеальність.',
  'Дихай. У тебе є час розібратись з усім по черзі.',
  'Сьогоднішні зусилля — це завтрашній результат.',
  'Помилки — це теж частина навчання.',
  'Ти не один(на) — усі колись губились у дедлайнах.',
  'Невеликий перепочинок зараз — це інвестиція в завтра.'
];
function pluralUk(n,one,few,many){
  const n10=n%10,n100=n%100;
  if(n10===1&&n100!==11)return one;
  if(n10>=2&&n10<=4&&(n100<12||n100>14))return few;
  return many;
}
function pickDailyMessage(){
  const nowTs=Date.now();
  const openNotes=notes.filter(n=>!n.done&&n.deadline);
  const overdue=openNotes.filter(n=>new Date(n.deadline).getTime()<nowTs);
  const dueSoon=openNotes.filter(n=>{const t=new Date(n.deadline).getTime();return t>=nowTs&&t-nowTs<=24*3600*1000;});
  if(overdue.length)return{icon:'⚠️',title:'Прострочені завдання',text:`У тебе ${overdue.length} ${pluralUk(overdue.length,'прострочена нотатка','прострочені нотатки','прострочених нотаток')}. Може, час розібратись з однією?`};
  if(dueSoon.length)return{icon:'⏳',title:'Дедлайн близько',text:`${dueSoon.length} ${pluralUk(dueSoon.length,'нотатка','нотатки','нотаток')} з дедлайном протягом доби — не забудь.`};
  const recentSleep=recentHealthEntries(3).filter(e=>e.sleep!=null);
  if(recentSleep.length>=2){
    const avg=recentSleep.reduce((s,e)=>s+e.sleep,0)/recentSleep.length;
    if(avg<6)return{icon:'😴',title:'Мало сну',text:'Останні дні сну було менше 6 годин — спробуй лягти трохи раніше.'};
  }
  const di=todayIdx(),sdi=effIdx(di,new Date().toISOString().slice(0,10));
  const todaySlots=daySlots(dayKey(),di).length;
  if(todaySlots>=5)return{icon:'🔥',title:'Насичений день',text:`Сьогодні ${todaySlots} пар — не забувай про перерви й воду.`};
  const seed=new Date().toISOString().slice(0,10).split('-').reduce((a,c)=>a+Number(c),0);
  const qq=pickQuote();
  if(qq)return{icon:'💬',title:'Цитата дня',text:'«'+qq.text+'»',meta:quoteMeta(qq),quote:true};
  return{icon:'💬',title:'На сьогодні',text:SUPPORT_QUOTES[seed%SUPPORT_QUOTES.length]};
}

function nextSaturdayInfo(){
  const d=new Date(),day=d.getDay(),diff=(6-day+7)%7;
  const target=new Date(d);target.setDate(d.getDate()+diff);
  const dateStr=target.toISOString().slice(0,10);
  const idx=resolveSatIndex(dateStr);
  const overridden=!!(satRotation.overrides&&Object.prototype.hasOwnProperty.call(satRotation.overrides,dateStr));
  return{dateStr,label:target.toLocaleDateString('uk-UA',{day:'2-digit',month:'2-digit'}),idx,name:SAT_ROT_DAYS[idx],overridden};
}

let ctab='today',eday=0,eidx=null,editingSubjId=null,allView='days',selColor=COLORS[0];
const expandedItems=new Set();

// calendar state
let calYear=new Date().getFullYear(), calMonth=new Date().getMonth();
let calSelected=null; // {year,month,day}

// ===== THEME =====
function hexToRgb(hex){
  hex=(hex||'#2563eb').replace('#','');
  if(hex.length===3)hex=hex.split('').map(c=>c+c).join('');
  const num=parseInt(hex,16);
  return {r:(num>>16)&255,g:(num>>8)&255,b:num&255};
}
function lightenHex(hex,amt){
  const {r,g,b}=hexToRgb(hex);
  const l=v=>Math.min(255,Math.round(v+(255-v)*amt));
  return '#'+[l(r),l(g),l(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function applyCustomColor(hex){
  const {r,g,b}=hexToRgb(hex);
  document.body.style.setProperty('--accent',hex);
  document.body.style.setProperty('--accent2',lightenHex(hex,.35));
  document.body.style.setProperty('--glow',`rgba(${r},${g},${b},0.3)`);
  document.body.style.setProperty('--accent-bg',`rgba(${r},${g},${b},0.12)`);
}
function clearCustomColor(){
  ['--accent','--accent2','--glow','--accent-bg'].forEach(p=>document.body.style.removeProperty(p));
}
function setCustomColor(hex){
  cfg.theme='custom';
  cfg.customColor=hex;
  saveCfg();
  applyTheme();
  renderCfg();
}
function setTabAnim(v){cfg.tabAnim=v;saveCfg();applyTheme();renderCfg();}
function setSplashAnim(v){cfg.splashAnim=v;saveCfg();renderCfg();}
function applyTheme(){
  document.body.setAttribute('data-theme',cfg.theme||'blue');
  const fontMap={exo:'exo2',syne:'syne',inter:'inter',mono:'mono',system:'system',orb:'orb'};
  document.body.setAttribute('data-font',cfg.font||'exo');
  document.body.classList.toggle('glass',!!cfg.glass);
  document.body.classList.toggle('anim-bg',!!cfg.animBg);
  document.body.classList.toggle('grad-text',!!cfg.gradText);
  ['tab-fade','tab-slide','tab-zoom'].forEach(c=>document.body.classList.remove(c));
  if((cfg.tabAnim||'slide')!=='none')document.body.classList.add('tab-'+(cfg.tabAnim||'slide'));
  document.body.setAttribute('data-bg',cfg.bgPreset||'aurora');
  clearCustomColor();
  if(cfg.theme==='custom'&&cfg.customColor) applyCustomColor(cfg.customColor);
}
applyTheme();

// ===== HOLIDAY FX: see holidays.js =====
function renderHolidayFx(){if(window.TSHoliday)TSHoliday.refresh();}

// ===== HELPERS =====
function getSubj(id){return subjects.find(s=>s.id===id)||{name:'?',teacher:'',link:'',gclass:'',color:'#444'};}
function t2m(t){const[h,m]=t.split(':').map(Number);return h*60+m;}
function m2t(m){const h=Math.floor(m/60),mn=m%60;return String(h).padStart(2,'0')+':'+String(mn).padStart(2,'0');}
function esc(s){if(!s)return'';return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function now(){const n=new Date();return{h:n.getHours(),m:n.getMinutes(),tot:n.getHours()*60+n.getMinutes(),jd:n.getDay()};}
function stat(sl,nm){const s=t2m(sl.time),e=s+sl.duration;if(nm<s)return'up';if(nm<e)return'on';return'done';}
function todayIdx(){const d=now().jd;if(d===0)return 6;return d-1;}
function isWeekend(i){return i===5||i===6;}
function genId(){return's'+Date.now()+Math.random().toString(36).slice(2,5);}

// ===== CLOCK =====
function updateClock(){
  const n=new Date();
  const h=n.getHours(),mn=n.getMinutes(),sc=n.getSeconds();
  const pad=v=>String(v).padStart(2,'0');
  const el=document.getElementById('clock');
  const dateEl=document.getElementById('dateStr');
  if(!el)return;
  const days=['Неділя','Понеділок','Вівторок','Середа','Четвер','Пятниця','Субота'];
  dateEl.textContent=days[n.getDay()]+', '+n.toLocaleDateString('uk-UA');
  const style=cfg.clockStyle||'minimal';
  if(style==='analog'){
    const hD=(h%12)*30+mn*0.5, mD=mn*6+sc*0.1, sD=sc*6;
    el.className='no-grad';
    el.style.cssText='background:none!important;-webkit-text-fill-color:unset!important;-webkit-background-clip:unset!important;animation:none!important';
    el.innerHTML=`<div class="analog-face"><div class="analog-hand ah-h" style="transform:rotate(${hD}deg)"></div><div class="analog-hand ah-m" style="transform:rotate(${mD}deg)"></div><div class="analog-hand ah-s" style="transform:rotate(${sD}deg)"></div><div class="analog-center"></div></div>`;
    return;
  }
  if(style==='split'){
    const h12=h%12||12;
    const hStr=cfg.time24?pad(h):String(h12);
    el.className='no-grad clock-split-wrap';
    el.style.cssText='background:none!important;-webkit-text-fill-color:unset!important;-webkit-background-clip:unset!important;animation:none!important';
    el.innerHTML=`<div class="clock-split"><div class="cs-part">${hStr}</div><div class="cs-sep">:</div><div class="cs-part">${pad(mn)}</div>${cfg.clockSecs?`<div class="cs-sep">:</div><div class="cs-part">${pad(sc)}</div>`:''}</div>`;
    return;
  }
  el.style.cssText='';
  el.className='';
  const t=cfg.time24?pad(h)+':'+pad(mn)+(cfg.clockSecs?':'+pad(sc):''):((h%12||12)+':'+pad(mn)+(cfg.clockSecs?':'+pad(sc):'')+(h>=12?' PM':' AM'));
  el.className=(style==='big'?'clock-big':style==='neon'?'clock-neon':'');
  el.textContent=t;
}
updateClock();
setInterval(updateClock,1000);
setInterval(()=>{if(ctab==='today')renderToday();},15000);

// ===== TABS =====
const ALL_TABS=['today','week','all','subjects','calendar','lectures','edit','notes','health','help','settings'];
function switchTab(t){
  ctab=t;if(window.syncMnav)syncMnav(t);if(window.haptic)haptic();
  ALL_TABS.forEach(id=>document.getElementById('tab-'+id).classList.toggle('hidden',id!==t));
  document.querySelectorAll('.tab-btn').forEach((b,i)=>b.classList.toggle('active',ALL_TABS[i]===t));
  render();
  const ab=document.querySelectorAll('.tab-btn')[ALL_TABS.indexOf(t)];if(ab&&ab.scrollIntoView){try{ab.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'});}catch{}}
  setTimeout(updateTabsFade,350);
}
function updateTabsFade(){const t=document.querySelector('.tabs');if(t)t.classList.toggle('more-right',t.scrollWidth-t.clientWidth-t.scrollLeft>6);}
(function(){const t=document.querySelector('.tabs');if(t)t.addEventListener('scroll',updateTabsFade,{passive:true});window.addEventListener('resize',updateTabsFade);setTimeout(updateTabsFade,300);})();
function render(){
  if(ctab==='today')renderToday();
  else if(ctab==='week')renderWeek();
  else if(ctab==='all')renderAll();
  else if(ctab==='subjects')renderSubjects();
  else if(ctab==='calendar')renderCalendar();
  else if(ctab==='lectures')renderLec();
  else if(ctab==='edit')renderEdit();
  else if(ctab==='notes')renderNotes();
  else if(ctab==='health')renderHealth();
  else if(ctab==='help')renderHelp();
  else if(ctab==='settings'){renderCfg();setTimeout(loadSecuritySettings,0);}
}

function renderHelp(){
  const tile=(c,t)=>`<div class="${c}">${t}</div>`;
  const sec=(id,ico,h,p,body)=>`<section class="hp-c" id="hp-${id}"><h2><span>${ico}</span>${h}</h2><p>${p}</p>${body}</section>`;
  document.getElementById('tab-help').innerHTML=`<div class="hp">
  <div class="hp-h"><h1>Довідка</h1><p>Короткі інструкції з картинками. Натисни на розділ, щоб перейти.</p>
   <div class="hp-toc">${[['start','Швидкий старт'],['tiles','Плитки'],['sched','Розклад і екзамени'],['cmd','Ctrl + K'],['ai','ІІ-помічник'],['mobile','Телефон'],['notif','Сповіщення'],['err','Щось не так?']].map(([k,n])=>`<a onclick="document.getElementById('hp-${k}').scrollIntoView({behavior:'smooth',block:'start'})">${n}</a>`).join('')}</div></div>
  ${sec('start','🚀','Швидкий старт','Три кроки, щоб застосунок працював на тебе.',`<ol class="hp-st"><li><span>Відкрий <b>Редактор</b> і додай предмети (назва, викладач, посилання на пару).</span></li><li><span>Додай пари в розклад: час можна вибрати за шаблоном дзвінків.</span></li><li><span>На «Сьогодні» одразу з’являться пара, залишок дня і дедлайни.</span></li></ol>`)}
  ${sec('tiles','🧩','Плитки на головній','Став потрібне, прибирай зайве, змінюй розмір.',`<div class="hp-g"><ol class="hp-st"><li><span>Натисни <b>Плитки</b> угорі (на телефоні «Налаштувати плитки»).</span></li><li><span>Тягни за ручку ⠿: сусідні плитки плавно розсуваються.</span></li><li><span>Потягни кут плитки, щоб змінити розмір.</span></li><li><span>Крестик прибирає плитку, а «Додати» повертає її. «Скинути» ставить стандартний вигляд.</span></li></ol>
   <div class="hp-m"><div class="hp-grid"><div style="grid-column:span 4;grid-row:span 2">Пара зараз</div><div class="a" style="grid-column:span 2;grid-row:span 2">⠿ тягни</div><div style="grid-column:span 2;grid-row:span 2">Дедлайни</div><div style="grid-column:span 4;grid-row:span 2">Розклад дня</div></div></div></div>`)}
  ${sec('sched','🗓️','Розклад: пари, практика, екзамени','Окрім звичайних пар можна додавати різні події, а нагадування прийдуть самі.',`<div class="hp-g"><ol class="hp-st"><li><span>Редактор, потім «+» біля дня.</span></li><li><span>Вибери предмет: почни вводити назву, і застосунок підкаже.</span></li><li><span>Тип: лекція, практика, семінар, лабораторна, <b>екзамен</b>, <b>залік</b>, консультація або <b>педпрактика</b>.</span></li><li><span>Для екзамену став «Одноразова пара» і дату. За день ввечері та вранці в день екзамену прийде нагадування.</span></li></ol>
   <div class="hp-m"><span class="hp-chip">📖 Лекція</span><span class="hp-chip">✏️ Практика</span><span class="hp-chip">🔬 Лабораторна</span><span class="hp-chip" style="border-color:var(--warn);color:var(--warn)">🎓 Екзамен</span><span class="hp-chip" style="border-color:var(--warn);color:var(--warn)">✅ Залік</span><span class="hp-chip">🏫 Педпрактика</span></div></div>`)}
  ${sec('cmd','⌨️','Швидкий пошук Ctrl + K','Один рядок для всього: розділи, предмети, нотатки, дії та питання до ІІ.',`<div class="hp-g"><ol class="hp-st"><li><span>Натисни <span class="hp-kbd">Ctrl</span> + <span class="hp-kbd">K</span> (на Mac <span class="hp-kbd">⌘</span> + <span class="hp-kbd">K</span>).</span></li><li><span>Почни вводити: «нотат», «фокус», «cozy».</span></li><li><span><span class="hp-kbd">↑</span> <span class="hp-kbd">↓</span> вибір, <span class="hp-kbd">Enter</span> виконати, <span class="hp-kbd">Esc</span> закрити.</span></li><li><span>Будь-який текст можна одразу відправити в ІІ.</span></li></ol>
   <div class="hp-m"><div style="border-bottom:1px solid var(--border);padding-bottom:8px;margin-bottom:6px;color:var(--text2)">нотат</div><div class="hp-bub a" style="max-width:100%;background:var(--accent-bg);color:var(--text)">Нова нотатка</div><div class="hp-bub a" style="max-width:100%">Нотатки · Звіт з практики</div><div class="hp-bub a" style="max-width:100%">Запитати ІІ: «нотат»</div></div></div>`)}
  ${sec('ai','🤖','ІІ-помічник','Круглий значок унизу справа. Він бачить твій розклад і нотатки, може створювати й змінювати їх.',`<div class="hp-g"><ol class="hp-st"><li><span>Пиши природно: «додай нотатку здати звіт у п’ятницю о 18:00».</span></li><li><span>Перед змінами ІІ показує плашку <b>Підтвердити / Скасувати</b>. Якщо ти просто напишеш нове повідомлення, стара дія скасується.</span></li><li><span>Можна прикріпити фото дошки або PDF і попросити зробити конспект.</span></li><li><span>Дні тижня він бере з календаря на 14 днів, тому «у п’ятницю» більше не плутається.</span></li></ol>
   <div class="hp-m"><div class="hp-bub u">додай нотатку: здати звіт у п’ятницю о 18:00</div><div class="hp-bub a">Створити нотатку «Здати звіт» на 2026-12-04 18:00?</div><div class="hp-conf"><span>Підтвердити дію?</span><span><span class="hp-chip" style="border-color:var(--success);color:var(--success)">Підтвердити</span><span class="hp-chip">Скасувати</span></span></div></div></div>`)}
  ${sec('mobile','📱','Телефон і встановлення','На телефоні внизу панель із 5 пунктів, решта розділів у шторці «Ще».',`<div class="hp-g"><ol class="hp-st"><li><span>Відкрий сайт у Chrome/Safari, меню, <b>«Додати на головний екран»</b>.</span></li><li><span>Нижня панель: Сьогодні, Тиждень, Нотатки, Здоров’я, Ще.</span></li><li><span>У «Налаштуваннях» можна вимкнути заставку та вібровідгук.</span></li></ol>
   <div class="hp-ph"><div class="s"></div><div class="t"><i class="on"></i><i></i><i></i><i></i><i></i></div></div></div>`)}
  ${sec('notif','🔔','Сповіщення','Пуш-сповіщення приходять навіть коли застосунок закрито.',`<ol class="hp-st"><li><span>Налаштування, <b>Сповіщення</b>: дозволь пуші та обери «за 10 хв» і «за 5 хв».</span></li><li><span>Для дедлайнів нагадуємо за добу, за 3 години і за годину.</span></li><li><span>Для екзаменів, заліків і педпрактики: ввечері напередодні та вранці в день події.</span></li><li><span>На iPhone пуші працюють тільки після додавання на головний екран.</span></li></ol>`)}
  ${sec('err','🛟','Щось не так? Таблиця помилок','Що означають повідомлення і що робити.',`<table class="hp-tb">
   <tr><td>Офлайн-режим</td><td>Немає мережі. Зміни збережуться на пристрої й синхронізуються, коли зв’язок з’явиться.</td></tr>
   <tr><td>Сесія завершена / увійди знову</td><td>Минув термін входу або пароль змінено на іншому пристрої. Увійди ще раз.</td></tr>
   <tr><td>Дані змінено на іншому пристрої</td><td>Сторінка підтягне свіжі дані. Якщо щось пропало, перевір «Нотатки» і розклад ще раз.</td></tr>
   <tr><td>Пуші не приходять</td><td>Перевір дозвіл у браузері, Налаштування, Сповіщення, і що застосунок додано на головний екран (iPhone).</td></tr>
   <tr><td>Ліміт ІІ вичерпано</td><td>Ліміт запитів на добу. Він оновиться завтра.</td></tr>
   <tr><td>Розкладка збилась</td><td>На «Сьогодні» натисни «Плитки», потім «Скинути».</td></tr>
   <tr><td>Нічого не допомагає</td><td>Онови сторінку (Ctrl + Shift + R). Якщо не зникло, напиши адміністратору.</td></tr></table>`)}
  </div>`;
}

// ===== TODAY =====
function dayProgress(slots,nm){
  let total=0,elapsed=0;
  slots.forEach(sl=>{
    const start=t2m(sl.time),end=start+sl.duration;
    total+=sl.duration;
    if(nm>=end)elapsed+=sl.duration;
    else if(nm>start)elapsed+=(nm-start);
  });
  return total?Math.round(elapsed/total*100):0;
}
function renderToday(){if(window.renderBento)renderBento();}

// ===== WEEK =====
function renderWeek(){
  const {tot:nm}=now(),di=todayIdx();let h='';
  DAYS.forEach((day,dayI)=>{
    const isT=di===dayI,wknd=isWeekend(dayI);
    h+=`<section class="wday${isT?' today':''}${wknd?' wknd':''}"><div class="dhdr"><div class="ddot ${isT?'t':''}"></div><div class="dname ${isT?'t':''} ${wknd&&!isT?'weekend':''}">${day}</div></div>`;
    const nd=new Date();nd.setDate(nd.getDate()+(((dayI+1)%7)-nd.getDay()+7)%7);const nds=dayKey(nd),vac=vacInfo(nds);
    const slots=vac?daySlots(nds,dayI):[...(schedule[dayI]||[]),...oneOffLessons.filter(x=>x.date===nds)].sort((a,b)=>t2m(a.time)-t2m(b.time));
    if(!slots.length){h+=`<div style="font-size:12px;color:var(--text4);padding-left:15px;margin-bottom:8px;font-weight:600">${vac?'Канікули, пар немає':wknd?'Вихідний':'Пар немає'}</div>`;}
    else slots.forEach((sl,i)=>{
      const subj=getSubj(sl.subjId),isDone=isT&&stat(sl,nm)==='done';
      h+=`<div class="card lcard ${isDone?'done':''}" style="border-left:3px solid ${subj.color}">
        <div class="lnum" style="color:var(--text4)">${i+1}</div>
        <div style="font-size:11px;color:var(--text3);width:42px;flex-shrink:0;font-weight:800;font-family:var(--font-mono)">${m2t(t2m(sl.time))}</div>
        <div class="lmain"><div class="lname">${esc(subj.name)}</div><div class="lmeta">${subj.teacher?esc(subj.teacher)+' · ':''}${typeIcon(sl.type)} ${TYPE_LABELS[sl.type||'other']}</div></div>
        <div class="llinks">${subj.link?`<a href="${esc(subj.link)}" target="_blank" class="lic">${ico('video',15)}</a>`:''}${subj.gclass?`<a href="${esc(subj.gclass)}" target="_blank" class="lic">${ico('cap',15)}</a>`:''}</div></div>`;
    });
    h+='</section>';
  });
  document.getElementById('tab-week').innerHTML=h;
}

// ===== ALL =====
function renderAll(q=''){
  const ql=q.toLowerCase().trim();
  let h=`<div class="vtoggle">
    <button class="vtbtn ${allView==='days'?'active':''}" onclick="allView='days';renderAll(document.getElementById('sinput')?.value||'')">📅 По днях</button>
    <button class="vtbtn ${allView==='list'?'active':''}" onclick="allView='list';renderAll(document.getElementById('sinput')?.value||'')">📋 Список</button>
  </div><div class="swrap"><span class="sicon">🔍</span><input class="sinput" id="sinput" type="text" placeholder="Пошук..." value="${esc(q)}" oninput="renderAll(this.value)">${ql?`<button class="sclear" onclick="renderAll('')">✕</button>`:''}</div>`;
  if(allView==='days'){
    let cnt=0;
    DAYS.forEach((day,dayI)=>{
      const slots=(schedule[dayI]||[]).filter(sl=>!ql||(()=>{const s=getSubj(sl.subjId);return s.name.toLowerCase().includes(ql)||(s.teacher&&s.teacher.toLowerCase().includes(ql));})());
      if(!slots.length)return;cnt+=slots.length;
      const wknd=isWeekend(dayI);
      h+=`<section class="aday"><div class="dhdr"><div class="ddot"></div><div class="dname ${wknd?'weekend':''}">${day}${wknd?' 🌴':''}</div></div>`;
      slots.forEach((sl,i)=>{
        const subj=getSubj(sl.subjId),key=dayI+'-'+i,open=expandedItems.has(key);
        h+=`<div class="aitem-wrap"><div class="aitem-head" onclick="toggleExp('${key}')"><div style="width:8px;height:8px;border-radius:50%;background:${subj.color};flex-shrink:0"></div><div class="abadge">${m2t(t2m(sl.time))}</div><div style="flex:1;min-width:0"><div class="aname">${esc(subj.name)}</div><div class="ameta">${typeIcon(sl.type)} ${TYPE_LABELS[sl.type||'other']}</div></div><div style="color:var(--text4);font-size:11px">${open?ico('chevUp',14):ico('chevDown',14)}</div></div>${open?expandedBody(subj,sl):''}</div>`;
      });
      h+='</section>';
    });
    if(!cnt)h+=`<div class="nores">😶 Нічого не знайдено</div>`;
  } else {
    const seen=new Map();
    DAYS.forEach((_,dayI)=>{(schedule[dayI]||[]).forEach(sl=>{const s=getSubj(sl.subjId);if(!seen.has(sl.subjId))seen.set(sl.subjId,{subj:s,days:[]});if(!seen.get(sl.subjId).days.includes(dayI))seen.get(sl.subjId).days.push(dayI);});});
    const items=[...seen.values()].filter(({subj})=>!ql||subj.name.toLowerCase().includes(ql)||(subj.teacher&&subj.teacher.toLowerCase().includes(ql)));
    if(!items.length)h+=`<div class="nores">😶 Нічого</div>`;
    items.forEach(({subj,days})=>{
      const key='list-'+subj.id,open=expandedItems.has(key);
      h+=`<div class="aitem-wrap"><div class="aitem-head" onclick="toggleExp('${key}')"><div style="width:10px;height:10px;border-radius:50%;background:${subj.color};flex-shrink:0"></div><div style="flex:1;min-width:0"><div class="aname">${esc(subj.name)}</div><div class="ameta">${days.map(d=>DS[d]).join(', ')}</div></div><div style="color:var(--text4);font-size:11px">${open?ico('chevUp',14):ico('chevDown',14)}</div></div>${open?`<div class="aitem-body" style="padding-top:12px">${subj.teacher?`<div style="font-size:12px;color:var(--text2);margin-bottom:9px;display:flex;align-items:center;gap:5px">${ico('user',13)} ${esc(subj.teacher)}</div>`:''}<div style="display:flex;gap:7px;flex-wrap:wrap">${subj.link?`<a href="${esc(subj.link)}" target="_blank" class="btn-b">${ico('video',14)}</a>`:''}${subj.gclass?`<a href="${esc(subj.gclass)}" target="_blank" class="btn-b">${ico('cap',14)}</a>`:''}</div></div>`:''}</div>`;
    });
  }
  document.getElementById('tab-all').innerHTML=h;
  if(ql){const inp=document.getElementById('sinput');if(inp){inp.focus();inp.setSelectionRange(q.length,q.length);}}
}
function expandedBody(subj,sl){
  return `<div class="aitem-body" style="padding-top:12px">${subj.teacher?`<div style="font-size:12px;color:var(--text2);margin-bottom:6px;display:flex;align-items:center;gap:5px">${ico('user',13)} ${esc(subj.teacher)}</div>`:''}<div style="font-size:12px;color:var(--text3);margin-bottom:10px;display:flex;align-items:center;gap:4px">${ico('timer',13)} ${m2t(t2m(sl.time))}–${m2t(t2m(sl.time)+sl.duration)} · ${typeIcon(sl.type)} ${TYPE_LABELS[sl.type||'other']}</div><div style="display:flex;gap:7px;flex-wrap:wrap">${subj.link?`<a href="${esc(subj.link)}" target="_blank" class="btn-b">${ico('video',14)} Конференція</a>`:''}${subj.gclass?`<a href="${esc(subj.gclass)}" target="_blank" class="btn-b">${ico('cap',14)} Google Клас</a>`:''}</div></div>`;
}
function toggleExp(key){const find=()=>document.querySelector(`#tab-all .aitem-head[onclick="toggleExp('${key}')"]`)?.parentElement;
  const from=find()?.offsetHeight;
  if(expandedItems.has(key))expandedItems.delete(key);else expandedItems.add(key);renderAll(document.getElementById('sinput')?.value||'');
  const el=find();if(!el||!from||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const to=el.offsetHeight;if(to===from)return;el.style.overflow='hidden';
  el.animate([{height:from+'px'},{height:to+'px'}],{duration:450,easing:'cubic-bezier(.45,.05,.25,1)'}).onfinish=()=>el.style.overflow='';}

// ===== SUBJECTS =====
function renderSubjects(){
  let h=`<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><div style="font-size:10px;color:var(--text4);font-weight:800;letter-spacing:2px;text-transform:uppercase">Всі предмети</div><button onclick="openAddSubject()" style="background:var(--accent-bg);color:var(--accent2);border:1px solid color-mix(in srgb,var(--accent) 40%,transparent);border-radius:9px;padding:7px 14px;font-size:12px;font-weight:800;cursor:pointer;font-family:var(--font)">+ Додати</button></div>`;
  subjects.forEach(subj=>{
    const days=[];
    DAYS.forEach((_,di)=>{if((schedule[di]||[]).some(sl=>sl.subjId===subj.id))days.push(DS[di]);});
    h+=`<div class="card clickable subj-card" onclick="openEditSubject('${subj.id}')">
      <div class="subj-dot" style="background:${subj.color}"></div>
      <div class="subj-info"><div class="subj-name">${esc(subj.name)}</div><div class="subj-teacher">${subj.teacher?esc(subj.teacher):'Викладач не вказаний'}</div>${days.length?`<div style="margin-top:5px">${days.map(d=>`<span class="chip">${d}</span>`).join(' ')}</div>`:''}</div>
      <div class="subj-links">${subj.link?`<a href="${esc(subj.link)}" target="_blank" class="lic" onclick="event.stopPropagation()">${ico('video',15)}</a>`:''}${subj.gclass?`<a href="${esc(subj.gclass)}" target="_blank" class="lic" onclick="event.stopPropagation()">${ico('cap',15)}</a>`:''}</div></div>`;
  });
  if(!subjects.length)h+=`<div class="nores">📭 Предметів немає. Додай перший!</div>`;
  document.getElementById('tab-subjects').innerHTML=h;
}

// ===== BUILT-IN CALENDAR =====
function renderCalendar(){
  const today=new Date();
  const todayY=today.getFullYear(),todayM=today.getMonth(),todayD=today.getDate();
  const firstDay=new Date(calYear,calMonth,1);
  const lastDay=new Date(calYear,calMonth+1,0);
  // Start from Monday
  let startDow=firstDay.getDay(); // 0=Sun
  startDow=startDow===0?6:startDow-1; // convert to Mon=0

  // Build dots map: for each day of month what colors
  const dotsMap={};
  for(let d=1;d<=lastDay.getDate();d++){
    const jsDate=new Date(calYear,calMonth,d);
    const jsDay=jsDate.getDay();
    const schedIdx=jsDay===0?6:jsDay-1;
    const slots=schedule[schedIdx]||[];
    if(slots.length){dotsMap[d]=slots.map(sl=>getSubj(sl.subjId).color).slice(0,4);}
  }

  let h=`<div class="cal-wrap">
  <div class="cal-header">
    <button class="cal-nav" onclick="calPrev()">‹</button>
    <div class="cal-month">${MONTH_UK[calMonth]} ${calYear}</div>
    <button class="cal-nav" onclick="calNext()">›</button>
  </div>
  <div class="cal-grid-wrap">
    <div class="cal-dow">
      <div class="cal-dow-cell">ПН</div><div class="cal-dow-cell">ВТ</div><div class="cal-dow-cell">СР</div>
      <div class="cal-dow-cell">ЧТ</div><div class="cal-dow-cell">ПТ</div>
      <div class="cal-dow-cell wknd">СБ</div><div class="cal-dow-cell wknd">НД</div>
    </div>
    <div class="cal-days">`;

  // prev month days
  const prevLast=new Date(calYear,calMonth,0).getDate();
  for(let i=0;i<startDow;i++){
    h+=`<div class="cal-day other-month"><div class="cal-day-num">${prevLast-startDow+1+i}</div></div>`;
  }
  // current month
  for(let d=1;d<=lastDay.getDate();d++){
    const isToday=calYear===todayY&&calMonth===todayM&&d===todayD;
    const isSel=calSelected&&calSelected.year===calYear&&calSelected.month===calMonth&&calSelected.day===d;
    const dow=(startDow+d-1)%7; // 0=Mon,5=Sat,6=Sun
    const isWknd=dow>=5;
    const vacD=vacInfo(`${calYear}-${String(calMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
    const dots=vacD?daySlots(`${calYear}-${String(calMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`,dow).map(x=>getSubj(x.subjId).color):(dotsMap[d]||[]);
    h+=`<div class="cal-day${vacD?' vac':''}${isToday?' today':''}${isSel?' selected':''}${isWknd?' wknd':''}" onclick="calSelectDay(${d})"${vacD?` title="${esc(vacD.name)}"`:''}>
      <div class="cal-day-num">${d}</div>
      ${dots.length?`<div class="cal-dots">${dots.map(c=>`<div class="cal-dot" style="background:${c}"></div>`).join('')}</div>`:''}
    </div>`;
  }
  // next month
  const totalCells=startDow+lastDay.getDate();
  const remaining=(7-totalCells%7)%7;
  for(let i=1;i<=remaining;i++){
    h+=`<div class="cal-day other-month"><div class="cal-day-num">${i}</div></div>`;
  }
  h+=`</div></div>`;

  // Detail panel
  if(calSelected){
    const {year,month,day}=calSelected;
    const jsDate=new Date(year,month,day);
    const jsDay=jsDate.getDay();
    const schedIdx=jsDay===0?6:jsDay-1;
    const dkey=dayKey(jsDate),sdi=effIdx(schedIdx,dkey);
    const vacD=vacInfo(dkey);
    const slots=daySlots(dkey,schedIdx);
    const dayName=DAYS[schedIdx];
    h+=`<div class="cal-detail">
      <div class="cal-detail-title">${day} ${MONTH_UK[month]} ${year} · ${dayName}</div>`;
    if(!slots.length){
      h+=`<div class="cal-empty">${vacD?('Канікули: '+esc(vacD.name)):isWeekend(schedIdx)?'Вихідний день':'Пар немає цього дня'}</div>`;
    } else {
      slots.forEach(sl=>{
        const subj=getSubj(sl.subjId);
        h+=`<div class="cal-event" style="border-left-color:${subj.color}">
          <div class="cal-event-time">${m2t(t2m(sl.time))}</div>
          <div class="cal-event-info">
            <div class="cal-event-name">${esc(subj.name)}</div>
            <div class="cal-event-meta">${subj.teacher?esc(subj.teacher)+' · ':''}${typeIcon(sl.type)} ${TYPE_LABELS[sl.type||'other']} · ${sl.duration} хв</div>
          </div>
          ${subj.link?`<a href="${esc(subj.link)}" target="_blank" class="lic" style="opacity:.7">${ico('video',15)}</a>`:''}
        </div>`;
      });
    }
    h+=vacD?'</div>':`<div class="cal-export-row">
      <button class="btn-cal" onclick="exportDayICS(${schedIdx})">${ico('download',15)} Зберегти день .ics</button>
      <button class="btn-b" onclick="exportDayGcal(${schedIdx})">${ico('calendar',15)} Google Calendar</button>
    </div></div>`;
  } else {
    h+=`<div class="cal-detail"><div class="cal-empty">Натисни на дату, щоб побачити пари</div></div>`;
  }

  h+=`<div style="margin-top:12px;display:flex;gap:7px;flex-wrap:wrap">
    <button class="savebtn" onclick="exportAllICS()" style="margin-top:0">${ico('download',15)} Весь розклад .ics</button>
  </div></div>`;
  document.getElementById('tab-calendar').innerHTML=h;
}

function calPrev(){calMonth--;if(calMonth<0){calMonth=11;calYear--;}calSelected=null;renderCalendar();}
function calNext(){calMonth++;if(calMonth>11){calMonth=0;calYear++;}calSelected=null;renderCalendar();}
function calSelectDay(d){
  if(calSelected&&calSelected.year===calYear&&calSelected.month===calMonth&&calSelected.day===d){calSelected=null;}
  else{calSelected={year:calYear,month:calMonth,day:d};}
  renderCalendar();
}

function exportDayICS(schedIdx){
  const slots=schedule[schedIdx]||[];
  if(!slots.length){alert('Немає пар цього дня!');return;}
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TS Розклад//UK','CALSCALE:GREGORIAN'];
  const today=new Date();
  const jsDay=schedIdx<5?schedIdx+1:schedIdx===5?6:0;
  let diff=jsDay-today.getDay();if(diff<0)diff+=7;
  const eventDate=new Date(today);eventDate.setDate(today.getDate()+diff);
  slots.forEach(sl=>addICSEvent(lines,sl,eventDate));
  lines.push('END:VCALENDAR');
  downloadICS(lines,`ts-${DS[schedIdx]}`);
}
function exportDayGcal(schedIdx){
  const slots=schedule[schedIdx]||[];
  if(!slots.length){alert('Немає пар цього дня!');return;}
  if(slots.length>1&&!confirm(`Відкрити ${slots.length} подій у Google Calendar? Потрібно дозволити спливаючі вікна.`))return;
  const today=new Date();
  const jsDay=schedIdx<5?schedIdx+1:schedIdx===5?6:0;
  let diff=jsDay-today.getDay();if(diff<0)diff+=7;
  const eventDate=new Date(today);eventDate.setDate(today.getDate()+diff);
  slots.forEach((sl,i)=>setTimeout(()=>{const subj=getSubj(sl.subjId);openGcalEvent(subj,sl,eventDate);},i*400));
}
function exportAllICS(){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TS Розклад//UK','CALSCALE:GREGORIAN'];
  const today=new Date();
  DAYS.forEach((_,dayI)=>{
    const slots=schedule[dayI]||[];if(!slots.length)return;
    const jsDay=dayI<5?dayI+1:dayI===5?6:0;
    let diff=jsDay-today.getDay();if(diff<0)diff+=7;
    const eventDate=new Date(today);eventDate.setDate(today.getDate()+diff);
    slots.forEach(sl=>addICSEvent(lines,sl,eventDate));
  });
  lines.push('END:VCALENDAR');
  downloadICS(lines,'ts-rozklad-full');
  setTimeout(()=>alert('✅ Файл .ics завантажено!\nВідкрий у додатку Календар для імпорту.'),300);
}
function addICSEvent(lines,sl,eventDate){
  const subj=getSubj(sl.subjId);
  const [sh,sm]=sl.time.split(':').map(Number);
  const start=new Date(eventDate);start.setHours(sh,sm,0,0);
  const end=new Date(start.getTime()+sl.duration*60000);
  const fmt=d=>`${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
  const p=v=>String(v).padStart(2,'0');
  const dowMap=['SU','MO','TU','WE','TH','FR','SA'];
  const byday=dowMap[eventDate.getDay()];
  lines.push('BEGIN:VEVENT',`UID:${sl.time}-${subj.id}@ts`,`DTSTART:${fmt(start)}`,`DTEND:${fmt(end)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${byday}`,`SUMMARY:${TYPE_ICONS[sl.type||'other']} ${subj.name}`,
    `DESCRIPTION:${subj.teacher?'Викладач: '+subj.teacher+'\\n':''}Тип: ${TYPE_LABELS[sl.type||'other']}`,
    'BEGIN:VALARM','TRIGGER:-PT10M','ACTION:DISPLAY',`DESCRIPTION:⏰ Через 10 хв: ${subj.name}`,'END:VALARM',
    'BEGIN:VALARM','TRIGGER:-PT5M','ACTION:DISPLAY',`DESCRIPTION:📚 Через 5 хв: ${subj.name}`,'END:VALARM',
    'END:VEVENT');
}
function downloadICS(lines,name){
  const blob=new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name+'.ics';a.click();URL.revokeObjectURL(url);
}
function openGcalEvent(subj,sl,eventDate){
  const [sh,sm]=sl.time.split(':').map(Number);
  const start=new Date(eventDate);start.setHours(sh,sm,0,0);
  const end=new Date(start.getTime()+sl.duration*60000);
  const fmt=d=>`${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}${String(d.getMinutes()).padStart(2,'0')}00`;
  const title=encodeURIComponent(`${TYPE_ICONS[sl.type||'other']} ${subj.name}`);
  const details=encodeURIComponent([subj.teacher?`👤 ${subj.teacher}`:'',subj.link?`🎥 ${subj.link}`:'',subj.gclass?`📚 ${subj.gclass}`:''].filter(Boolean).join('\n'));
  window.open(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${fmt(start)}/${fmt(end)}&details=${details}&recur=${encodeURIComponent('RRULE:FREQ=WEEKLY')}`,'_blank');
}

// ===== LECTURES =====
const CLOUD_SVG='<svg viewBox="0 0 24 24" width="52" height="52" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:var(--accent2)"><path d="M7 18a4 4 0 01-.6-7.95A6 6 0 0118 9.5a4.2 4.2 0 01-.5 8.5z"/></svg>';
function renderLec(){
  const link=cfg.megaLink;
  document.getElementById('tab-lectures').innerHTML=link?`<div class="lec-card"><div style="font-size:52px;margin-bottom:14px">${CLOUD_SVG}</div><div style="font-size:20px;font-weight:900;margin-bottom:7px">Мої лекції</div><div style="font-size:13px;color:var(--text3);margin-bottom:24px">Всі конспекти та матеріали в хмарі</div><a href="${esc(link)}" target="_blank" class="btn-g" style="padding:14px 28px;font-size:14px;font-weight:900">Відкрити Mega</a></div>`:
    `<div class="lec-card"><div style="font-size:52px;margin-bottom:14px">${CLOUD_SVG}</div><div style="font-size:20px;font-weight:900;margin-bottom:10px">Посилання не додано</div><div style="font-size:13px;color:var(--warn);background:var(--warn-bg);border:1px solid rgba(245,158,11,.3);border-radius:11px;padding:13px;margin-bottom:18px">Додай посилання в Налаштуваннях</div><button onclick="switchTab('settings')" class="btn-g" style="padding:13px 24px">Налаштування</button></div>`;
}

// ===== EDIT =====
/* пари, що починаються раніше, ніж закінчилась попередня (впритул — не перетин) */
function findOverlaps(list){const s=[...list].sort((a,b)=>t2m(a.time)-t2m(b.time)),out=[];
  for(let i=0;i<s.length;i++)for(let j=i+1;j<s.length&&t2m(s[j].time)<t2m(s[i].time)+Number(s[i].duration);j++)out.push([s[i],s[j]]);return out}
function renderEdit(){
  let h=`<div class="edaysel">`;
  DAYS.forEach((d,i)=>{const wknd=isWeekend(i);h+=`<button class="edaybtn ${eday===i?'active':''} ${wknd?'weekend':''}" onclick="setEday(${i})">${DS[i]}${wknd?' 🌴':''}</button>`;});
  h+=`</div>`;
  if(isWeekend(eday))h+=`<div style="background:rgba(245,158,11,.06);border:1px solid rgba(245,158,11,.2);border-radius:12px;padding:12px 14px;margin-bottom:12px;font-size:12px;color:var(--warn)">🌴 Вихідний — але пари можна додати якщо є заняття</div>`;
  (schedule[eday]||[]).forEach((sl,li)=>{
    const subj=getSubj(sl.subjId);
    h+=`<div class="ecard"><div style="width:8px;height:8px;border-radius:50%;background:${subj.color};flex-shrink:0"></div><div class="einfo"><div class="ename">${esc(subj.name)}</div><div class="esub">${m2t(t2m(sl.time))} · ${sl.duration} хв · ${typeIcon(sl.type)} ${TYPE_LABELS[sl.type||'other']}</div></div><button class="ibtn" style="color:var(--accent2)" onclick="openEditSlot(${eday},${li})">${ico('edit3',15)}</button><button class="ibtn" style="color:var(--danger)" onclick="qDelSlot(${eday},${li})">${ico('trash',15)}</button></div>`;
  });
  h+=`<button class="addbtn" onclick="openAddSlot(${eday})">+ Додати пару</button>`;
  const clash=findOverlaps(schedule[eday]||[]);
  if(clash.length)h+=`<div class="clash" role="status"><b>Пари перетинаються за часом</b>${clash.map(([x,y])=>`<span>${esc(getSubj(x.subjId).name)} (${m2t(t2m(x.time))}–${m2t(t2m(x.time)+x.duration)}) і ${esc(getSubj(y.subjId).name)} (з ${m2t(t2m(y.time))})</span>`).join('')}</div>`;
  const todayStr=new Date().toISOString().slice(0,10); const oo=oneOffLessons.filter(x=>x.date>=todayStr);
  if(oo.length) h+=`<div style="font-size:10px;letter-spacing:2px;color:var(--text4);font-weight:800;text-transform:uppercase;margin:18px 0 9px">Одноразові пари</div>`+oo.map(x=>{const sub=getSubj(x.subjId);return `<div class="ecard"><div style="width:8px;height:8px;border-radius:50%;background:var(--warn);flex-shrink:0"></div><div class="einfo"><div class="ename">${esc(sub.name)}</div><div class="esub">${esc(x.date)} · ${m2t(t2m(x.time))} · ${x.duration} хв</div></div><button class="ibtn" style="color:var(--danger)" onclick="deleteOneOff('${x.id}')">${ico('trash',15)}</button></div>`}).join('');
  document.getElementById('tab-edit').innerHTML=h;
}
function setEday(i){eday=i;renderEdit();}
function deleteOneOff(id){if(!confirm('Видалити одноразову пару?'))return;oneOffLessons=oneOffLessons.filter(x=>x.id!==id);saveOneOff();renderEdit();sendScheduleToSW();}
function buildSubjSel(selId){const s=document.getElementById('f-subj');s.innerHTML=subjects.map(s=>`<option value="${s.id}" ${s.id===selId?'selected':''}>${esc(s.name)}</option>`).join('');}
function populatePeriodOptions(){const el=document.getElementById('f-period');if(!el)return;el.innerHTML='<option value="custom">⏱️ Нестандартний час</option>'+(cfg.periods||[]).map(p=>`<option value="${p.n}">${p.n} пара · ${p.start}–${p.end}</option>`).join('');}
function applyPeriodToSlot(){const p=cfg.periods?.find(x=>String(x.n)===document.getElementById('f-period')?.value);if(!p)return;document.getElementById('f-time').value=p.start;document.getElementById('f-dur').value=Math.max(15,t2m(p.end)-t2m(p.start));}
function openAddSlot(di){eday=di;eidx=null;document.getElementById('mtitle').textContent='Нова пара';document.getElementById('btn-del').classList.add('hidden');buildSubjSel(subjects[0]?.id||'');populatePeriodOptions();document.getElementById('f-period').value='custom';document.getElementById('f-time').value='09:00';document.getElementById('f-dur').value='60';document.getElementById('f-type').value='lecture';document.getElementById('f-oneoff').checked=false;document.getElementById('f-oneoff-date').value='';document.getElementById('modal-overlay').classList.remove('hidden');}
function openEditSlot(di,li){eday=di;eidx=li;const sl=schedule[di][li];document.getElementById('mtitle').textContent='Редагувати пару';document.getElementById('btn-del').classList.remove('hidden');buildSubjSel(sl.subjId);populatePeriodOptions();document.getElementById('f-period').value='custom';document.getElementById('f-time').value=sl.time||'09:00';document.getElementById('f-dur').value=sl.duration||80;document.getElementById('f-type').value=sl.type||'lecture';document.getElementById('f-oneoff').checked=false;document.getElementById('f-oneoff-date').value='';document.getElementById('modal-overlay').classList.remove('hidden');}
function closeModal(){document.getElementById('modal-overlay').classList.add('hidden');}
function saveSlot(){const subjId=document.getElementById('f-subj').value,time=document.getElementById('f-time').value;const oneoff=document.getElementById('f-oneoff').checked,date=document.getElementById('f-oneoff-date').value;if(!subjId||!time){alert('Вибери предмет та час!');return;}if(oneoff&&!date){alert('Вкажи дату одноразової пари.');return;}if(oneoff&&!/^\d{4}-\d{2}-\d{2}$/.test(date)||oneoff&&(+date.slice(0,4)<2000||+date.slice(0,4)>2100)){alert('Вкажи справжню дату (рік від 2000 до 2100).');return;}const sl={subjId,time,duration:Math.min(300,Math.max(15,parseInt(document.getElementById('f-dur').value)||60)),type:document.getElementById('f-type').value||'lecture'};if(oneoff){oneOffLessons.push({...sl,id:genId(),date});oneOffLessons.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));saveOneOff();}else{const day=[...(schedule[eday]||[])];if(eidx!==null)day[eidx]=sl;else day.push(sl);day.sort((a,b)=>t2m(a.time)-t2m(b.time));schedule[eday]=day;saveS();}closeModal();render();sendScheduleToSW();showSavedBanner();}
function deleteSlot(){if(eidx===null)return;const day=[...(schedule[eday]||[])];day.splice(eidx,1);schedule[eday]=day;saveS();closeModal();render();sendScheduleToSW();}
function qDelSlot(di,li){if(!confirm('Видалити пару?'))return;const day=[...(schedule[di]||[])];day.splice(li,1);schedule[di]=day;saveS();renderEdit();sendScheduleToSW();}
function showSavedBanner(){const b=document.getElementById('update-banner');b.querySelector('.update-text').innerHTML='💾 <b>Розклад оновлено!</b> Рекомендуємо зробити резервну копію';const btn=b.querySelector('.update-btn');btn.textContent='📤 Експорт';btn.onclick=()=>{exportData();b.style.display='none';};b.style.display='block';}

// ===== SETTINGS ACTIONS =====
// ===== NOTES =====
let editingNoteId=null;
function fmtRemain(min){
  min=Math.abs(min);
  if(min<60)return `${min} хв`;
  const h=Math.floor(min/60),m=min%60;
  return m?`${h} год ${m} хв`:`${h} год`;
}
function renderNotes(){
  cleanNoteDeadlines();
  const active=notes.filter(n=>!n.done).sort((a,b)=>{
    if(a.deadline&&b.deadline)return a.deadline<b.deadline?-1:1;
    if(a.deadline)return -1;
    if(b.deadline)return 1;
    return b.createdAt-a.createdAt;
  });
  const done=notes.filter(n=>n.done).sort((a,b)=>b.createdAt-a.createdAt);
  const nowTs=Date.now();

  let h=`<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><div style="font-size:10px;color:var(--text4);font-weight:800;letter-spacing:2px;text-transform:uppercase">Нотатки</div><button onclick="openAddNote()" style="background:var(--accent-bg);color:var(--accent2);border:1px solid color-mix(in srgb,var(--accent) 40%,transparent);border-radius:9px;padding:7px 14px;font-size:12px;font-weight:800;cursor:pointer;font-family:var(--font)">+ Додати</button></div>`;

  if(!notes.length){
    h+=`<div class="es"><div class="es-i">📝</div><b>Нотаток поки немає</b><p>Запиши завдання, додай дедлайн, і ми нагадаємо вчасно.</p><button class="btn-b" onclick="openAddNote()">+ Створити першу нотатку</button></div>`;
  } else {
    if(active.length){
      const t0=new Date();t0.setHours(0,0,0,0);
      const grp=n=>{if(!n.deadline)return 'Без терміну';const d=Math.floor((new Date(n.deadline)-t0)/864e5);return d<=0?'Сьогодні та прострочене':d===1?'Завтра':d<=7?'Цього тижня':'Пізніше'};
      let last='';
      active.forEach(n=>{const g=grp(n);if(g!==last){h+=`<div class="ngrp${g==='Сьогодні та прострочене'?' hot':''}">${g}</div>`;last=g}h+=noteCard(n,nowTs)});
    }
    if(done.length){
      h+=`<div style="font-size:10px;letter-spacing:2px;color:var(--text4);font-weight:800;text-transform:uppercase;margin:16px 0 10px">Виконано · ${done.length}</div>`;
      h+=done.map(n=>noteCard(n,nowTs)).join('');
    }
  }
  document.getElementById('tab-notes').innerHTML=h;
}
const fmtSize=b=>b>=1048576?(b/1048576).toFixed(1)+' МБ':Math.max(1,Math.round(b/1024))+' КБ';
function noteFilesHtml(n){const f=Array.isArray(n.attachments)?n.attachments:[];if(!f.length)return'';
  return`<div class="nfiles" onclick="event.stopPropagation()">${f.map(x=>`<span class="nfile"><button type="button" class="nf-open" title="Переглянути" onclick="openNoteFile('${esc(n.id)}','${esc(x.id)}')"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5"/></svg><span class="nf-name">${esc(x.name)}</span><small>${fmtSize(x.size||0)}</small></button><button type="button" class="nf-dl" title="Завантажити" aria-label="Завантажити ${esc(x.name)}" onclick="downloadNoteFile('${esc(n.id)}','${esc(x.id)}')">${ico('download',14)}</button></span>`).join('')}</div>`}
async function downloadNoteFile(noteId,fileId){
  const n=notes.find(x=>x.id===noteId),att=n&&(n.attachments||[]).find(a=>a.id===fileId);if(!att)return;
  try{const r=await fetch('/.netlify/functions/note-files-get?id='+encodeURIComponent(fileId),{credentials:'same-origin',headers:authHeaders()});
    if(!r.ok){alert('❌ Не вдалося завантажити файл (HTTP '+r.status+')');return}
    const url=URL.createObjectURL(await r.blob());const el=document.createElement('a');el.href=url;el.download=att.name||'file';document.body.appendChild(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
  }catch(e){alert('❌ Не вдалося завантажити файл: '+(e.message||'помилка мережі'))}}
function noteCard(n,nowTs){
  let dlBadge='';
  if(n.deadline){
    const dl=new Date(n.deadline);
    const diffMin=Math.round((dl-nowTs)/60000);
    let label,color,iconName='calendar',pulse=false;
    if(!n.done&&diffMin<=0){label='Прострочено · '+fmtRemain(diffMin)+' тому';color='var(--danger)';iconName='alarm';pulse=true;}
    else if(!n.done&&diffMin<=180){label='Терміново! Залишилось '+fmtRemain(diffMin);color='var(--danger)';iconName='alarm';pulse=true;}
    else if(!n.done&&diffMin<=1440){label='Скоро · залишилось '+fmtRemain(diffMin);color='var(--warn)';iconName='timer';}
    else {
      const d=String(dl.getDate()).padStart(2,'0'),m=String(dl.getMonth()+1).padStart(2,'0'),y=dl.getFullYear();
      const hh=String(dl.getHours()).padStart(2,'0'),mi=String(dl.getMinutes()).padStart(2,'0');
      label=`${d}.${m}.${y} · ${hh}:${mi}`;color='var(--text3)';
    }
    dlBadge=`<div style="font-size:11px;font-weight:800;color:${color};display:flex;align-items:center;gap:4px;margin-top:6px${pulse?';animation:pulseGreen 1.6s infinite':''}">${ico(iconName,13)} ${label}</div>`;
  }
  return `<div class="card note-card ${n.done?'done':''}" data-id="${esc(n.id)}" onclick="openEditNote(this.dataset.id)">
    <div class="note-check ${n.done?'checked':''}" onclick="event.stopPropagation();toggleNoteDone('${n.id}')">${n.done?ico('check',13):''}</div>
    <div style="flex:1;min-width:0">
      <div class="note-text">${esc(n.text)}</div>
      ${dlBadge}
      ${noteFilesHtml(n)}
      ${noteWarnHtml(n)}
    </div>
  </div>`;
}
function openAddNote(){
  editingNoteId=null;
  document.getElementById('notes-mtitle').textContent='Нова нотатка';
  document.getElementById('notes-btn-del').classList.add('hidden');
  document.getElementById('nf-text').value='';
  document.getElementById('nf-deadline').value='';
  document.getElementById('nf-files').value=''; document.getElementById('nf-attachments').innerHTML='';
  document.getElementById('notes-modal-overlay').classList.remove('hidden');
}
function openEditNote(id){
  const n=notes.find(x=>x.id===id);
  if(!n)return;
  editingNoteId=id;
  document.getElementById('notes-mtitle').textContent='Редагувати нотатку';
  document.getElementById('notes-btn-del').classList.remove('hidden');
  document.getElementById('nf-text').value=n.text;
  document.getElementById('nf-deadline').value=n.deadline||'';
  document.getElementById('nf-files').value=''; document.getElementById('nf-attachments').innerHTML=(n.attachments||[]).map(a=>`<div>📎 <span onclick="openNoteFile('${n.id}','${a.id}')" style="cursor:pointer;text-decoration:underline;color:var(--text2)">${esc(a.name)}</span> <button onclick="event.preventDefault();deleteNoteFile('${n.id}','${a.id}')" style="border:0;background:none;color:var(--danger);cursor:pointer">видалити</button></div>`).join('');
  document.getElementById('notes-modal-overlay').classList.remove('hidden');
}
function closeNotesModal(){document.getElementById('notes-modal-overlay').classList.add('hidden');}

const NOTE_REMINDER_THRESHOLDS=[{mins:1440,key:'24h',title:'🔔 Дедлайн завтра',body:'До дедлайну нотатки залишилась доба.'},{mins:180,key:'3h',title:'⏳ Дедлайн наближається',body:'До дедлайну нотатки залишилось близько 3 годин.'},{mins:60,key:'1h',title:'🚨 Залишилась 1 година',body:'До дедлайну нотатки залишилась приблизно 1 година.'}];
function noteReminderStore(){try{return JSON.parse(localStorage.getItem('ts_note_reminders')||'{}')}catch{return {}}}
function saveNoteReminderStore(v){localStorage.setItem('ts_note_reminders',JSON.stringify(v))}
async function fireNoteReminder(note,kind,title,body){
  const store=noteReminderStore(), dayKey=new Date().toISOString().slice(0,10), key=`${note.id}_${kind}_${dayKey}`;
  if(store[key])return; store[key]=Date.now(); saveNoteReminderStore(store);
  addNotif(title,`${note.text.slice(0,100)} — ${body}`,'note');
  if(Notification.permission==='granted' && navigator.serviceWorker){
    try{const reg=await navigator.serviceWorker.ready; await reg.showNotification(title,{body:`${note.text.slice(0,100)} — ${body}`,icon:'/icon-192.png',badge:'/icon-192.png',tag:`note-${note.id}-${kind}`,renotify:true,data:{url:'/'}})}catch{}
  }
}
function healthReminderStore(){try{return JSON.parse(localStorage.getItem('ts_health_reminders')||'{}')}catch{return{}}}
function saveHealthReminderStore(v){localStorage.setItem('ts_health_reminders',JSON.stringify(v))}
async function fireHealthReminder(key,title,body){
  const store=healthReminderStore();
  if(store[key]&&Date.now()-store[key]<80*60*1000)return;
  store[key]=Date.now();saveHealthReminderStore(store);
  addNotif(title,body,'info');
  if(Notification.permission==='granted'&&navigator.serviceWorker){
    try{const reg=await navigator.serviceWorker.ready;await reg.showNotification(title,{body,icon:'/icon-192.png',badge:'/icon-192.png',tag:'health-'+key,renotify:true,data:{url:'/'}})}catch{}
  }
}
function checkHealthReminders(){
  if(cfg.waterReminder){
    const store=healthReminderStore(),last=store['water']||0;
    if(Date.now()-last>=90*60*1000)fireHealthReminder('water','💧 Час пити воду','Зроби ковток води — це важливо для концентрації.');
  }
  if(cfg.breakReminder){
    const{tot:nm}=now();
    const di=todayIdx(),sdi=effIdx(di,new Date().toISOString().slice(0,10));
    const slots=daySlots(dayKey(),di);
    for(let i=0;i<slots.length-1;i++){
      const endCur=t2m(slots[i].time)+slots[i].duration,startNext=t2m(slots[i+1].time);
      if(nm>=endCur+2&&nm<startNext&&startNext-endCur>=10){
        fireHealthReminder('break-'+i+'-'+slots[i].time,'🧘 Перерва','Встань, розімнись і дай очам відпочити кілька хвилин.');
        break;
      }
    }
  }
}
async function checkNoteReminders(){
  const now=Date.now();
  for(const n of notes){
    if(n.done||!n.deadline)continue;
    const ts=new Date(n.deadline).getTime(); if(!Number.isFinite(ts))continue;
    const diff=(ts-now)/60000;
    for(const r of NOTE_REMINDER_THRESHOLDS){
      if(diff<=r.mins && diff>r.mins-1.25){ await fireNoteReminder(n,r.key,r.title,r.body); }
    }
    if(diff<=0 && diff>-1.25) await fireNoteReminder(n,'overdue','⚠️ Нотатку прострочено','Дедлайн уже настав.');
  }
}

async function saveNote(){
  const text=document.getElementById('nf-text').value.trim();
  if(!text)return;
  const rawDl=document.getElementById('nf-deadline').value;
  if(rawDl&&dlTs(rawDl)==null){const er=document.getElementById('nf-dl-err');if(er)er.style.display='block';document.getElementById('nf-deadline').focus();return}
  const deadline=rawDl||null;
  const selected=[...(document.getElementById('nf-files')?.files||[])];
  let noteId=editingNoteId;
  if(noteId){
    const n=notes.find(x=>x.id===noteId);
    if(n){n.text=text;n.deadline=deadline;}
  } else {
    noteId='n'+Date.now()+'_'+Math.random().toString(36).slice(2,8);
    notes.unshift({id:noteId,text,deadline,done:false,createdAt:Date.now(),attachments:[]});
  }
  dwClear(noteId);
  saveNotes();
  closeNotesModal();
  renderNotes(); checkNoteReminders();
  if(selected.length){
    // A newly created note may only exist locally until the debounced sync runs.
    // Flush the note to the server before uploading attachments, otherwise the
    // upload endpoint correctly returns 404 because it cannot find the note.
    try { await syncNotesNow(); }
    catch (e) { alert('❌ Не вдалося зберегти нотатку перед завантаженням файлу: '+e.message); return; }
    await uploadNoteFiles(noteId,selected);
  }
  editingNoteId=null;
}
const FILE_CHUNK_SIZE=3*1024*1024;
const FILE_MAX_SIZE=25*1024*1024;
const FILE_MIMES=['application/pdf','text/plain','image/jpeg','image/png','image/webp','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/zip','text/csv','text/markdown','application/json'];
async function uploadNoteFiles(noteId,files){
  for(const f of files){
    if(f.size>FILE_MAX_SIZE){alert('❌ '+f.name+': максимум 25 МБ');continue;}
    if(!f.type || !FILE_MIMES.includes(f.type)){alert('❌ '+f.name+': тип файлу не підтримується.');continue;}
    try{
      const init=await fetch('/.netlify/functions/note-files-upload?action=init',{method:'POST',headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify({noteId,size:f.size,mime:f.type,name:f.name})});
      const idata=await init.json().catch(()=>({}));
      if(!init.ok)throw new Error(idata.error||('HTTP '+init.status));
      for(let i=0;i<idata.chunks;i++){
        const start=i*idata.chunkSize, end=Math.min(f.size,start+idata.chunkSize);
        const chunk=await f.slice(start,end).arrayBuffer();
        const r=await fetch('/.netlify/functions/note-files-upload?action=chunk&uploadId='+encodeURIComponent(idata.uploadId)+'&index='+i,{method:'POST',headers:{'Content-Type':'application/x-tsdaily-chunk',...authHeaders()},body:chunk});
        const d=await r.json().catch(()=>({}));
        if(!r.ok)throw new Error(d.error||('HTTP '+r.status));
      }
      const fin=await fetch('/.netlify/functions/note-files-upload?action=finalize',{method:'POST',headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify({uploadId:idata.uploadId})});
      const d=await fin.json().catch(()=>({}));
      if(!fin.ok)throw new Error(d.error||('HTTP '+fin.status));
      const n=notes.find(x=>x.id===noteId);
      if(n){n.attachments=Array.isArray(n.attachments)?n.attachments:[];n.attachments.push(d.file);saveNotes();renderNotes();}
    }catch(e){alert('❌ '+f.name+': '+e.message)}
  }
}
async function openNoteFile(noteId,fileId){
  const n=notes.find(x=>x.id===noteId);
  if(!n||(n.attachments||[]).every(a=>a.id!==fileId))return;
  try{
    const r=await fetch('/.netlify/functions/note-files-get?id='+encodeURIComponent(fileId),{credentials:'same-origin',headers:authHeaders()});
    if(!r.ok){
      if(r.status===401)alert('❌ Сесія недійсна. Увійди ще раз.');
      else if(r.status===403)alert('❌ Немає доступу до цього файлу.');
      else if(r.status===404)alert('❌ Файл не знайдено.');
      else alert('❌ Не вдалося відкрити файл (HTTP '+r.status+')');
      return;
    }
    const blob=await r.blob();
    const url=URL.createObjectURL(blob);
    window.open(url,'_blank','noopener');
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(e){alert('❌ Не вдалося відкрити файл: '+(e.message||'помилка мережі'));}
}
async function deleteNoteFile(noteId,fileId){if(!confirm('Видалити файл із сервера? Дію не можна скасувати.'))return;try{const r=await fetch('/.netlify/functions/note-files-delete',{method:'POST',headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify({id:fileId})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Помилка');const n=notes.find(x=>x.id===noteId);if(n)n.attachments=(n.attachments||[]).filter(a=>a.id!==fileId);saveNotes();renderNotes();if(editingNoteId===noteId)openEditNote(noteId);}catch(e){alert('❌ '+e.message)}}
async function deleteNote(){
  if(!editingNoteId)return;
  const noteId=editingNoteId;
  if(!confirm('Видалити нотатку та всі прикріплені до неї файли з сервера?'))return;
  try{
    if(localStorage.getItem('ts_authed')==='1'){
      await syncNotesNow();
      const r=await fetch('/.netlify/functions/note-delete',{method:'POST',headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify({noteId})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||('HTTP '+r.status));
    }
    notes=notes.filter(x=>x.id!==noteId);
    saveNotes();
    closeNotesModal();
    renderNotes();
  }catch(e){alert('❌ Не вдалося видалити нотатку: '+e.message)}
}
function toggleNoteDone(id){
  const n=notes.find(x=>x.id===id);
  if(!n)return;
  n.done=!n.done;
  saveNotes();
  renderNotes();
}


const ICON_PATHS={
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.5-6 8-6s8 2 8 6"/>',
  bell:'<path d="M6 8a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  alarm:'<circle cx="12" cy="13" r="7"/><path d="M12 9v4l2.5 2.5M5 3 3 5M19 3l2 2"/>',
  phone:'<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  signal:'<path d="M12 20h.01"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 13a10 10 0 0 1 14 0"/><path d="M2 9.5a15 15 0 0 1 20 0"/>',
  palette:'<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10.5" r="1.2" fill="currentColor"/><circle cx="12" cy="8" r="1.2" fill="currentColor"/><circle cx="15.5" cy="10.5" r="1.2" fill="currentColor"/><path d="M12 21a2 2 0 0 1-2-2c0-1 1-1 1-2a1.5 1.5 0 0 0-1.5-1.5H9a3 3 0 0 1-3-3 9 9 0 1 1 9 9z" fill="none"/>',
  type:'<path d="M5 6h14M12 6v13M9 19h6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  watch:'<circle cx="12" cy="12" r="6.5"/><path d="M12 9v3l2 1.5M9 3.5h6M9 20.5h6"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  waves:'<path d="M2 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M2 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M2 20c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  sparkles:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
  sliders:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h13M21 18h-1"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="19" cy="18" r="2"/>',
  rocket:'<path d="M14.5 2c2.5 1 4 3.5 4.5 6.5-3 .5-5.5 2-6.5 4.5L8 15l-3-3 2-4.5C9.5 6.5 11 4 14.5 2Z"/><path d="M9 15l-4 4M6 12l-2 2M12 18l-2 2"/><circle cx="15" cy="9" r="1.3" fill="currentColor"/>',
  cloud:'<path d="M7 18a4.5 4.5 0 0 1-.5-9 5.5 5.5 0 0 1 10.7-1.7A4 4 0 0 1 17 18H7Z"/>',
  shield:'<path d="M12 3 20 6v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3Z"/><path d="m9 12 2 2 4-4"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  key:'<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 5l2 2M13.5 7.5l2 2"/>',
  upload:'<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  download:'<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  calendar:'<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/><circle cx="8" cy="15" r="1"/><circle cx="12" cy="15" r="1"/><circle cx="16" cy="15" r="1"/>',
  refresh:'<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:'<path d="m3 3 18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 4.3A11.2 11.2 0 0 1 12 4c6.5 0 10 8 10 8a18 18 0 0 1-3.1 4.1M6.2 6.2C3.5 8.1 2 12 2 12s3.5 8 10 8c1.4 0 2.7-.3 3.8-.8"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  lock:'<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  book:'<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5v-17Z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>',
  edit3:'<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  message:'<path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.4c-1.5 0-2.9-.4-4.1-1.1L4 20l1.2-4.4A8.4 8.4 0 1 1 21 11.5Z"/>',
  flask:'<path d="M9 2h6M10 2v6.5L4.5 18a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3L14 8.5V2"/><path d="M7 15h10"/>',
  pin:'<path d="M12 2a6 6 0 0 0-6 6c0 5 6 12 6 12s6-7 6-12a6 6 0 0 0-6-6Z"/><circle cx="12" cy="8" r="2"/>',
  trash:'<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13"/><path d="M10 11v6M14 11v6"/>',
  video:'<rect x="2" y="6" width="14" height="12" rx="2.5"/><path d="m16 10 5-3v10l-5-3"/>',
  cap:'<path d="m2 9 10-5 10 5-10 5-10-5Z"/><path d="M6 11v5c0 1.3 2.7 3 6 3s6-1.7 6-3v-5"/>',
  timer:'<circle cx="12" cy="14" r="7"/><path d="M12 10v4l2.5 2M9 2h6"/>',
  chevUp:'<path d="m5 15 7-7 7 7"/>',
  chevDown:'<path d="m5 9 7 7 7-7"/>'
};
function ico(name,size=20){return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]||''}</svg>`;}
const TYPE_ICON_NAMES={lecture:'book',practice:'edit3',seminar:'message',lab:'flask',other:'pin'};
function typeIcon(t,size=13){return `<span style="display:inline-flex;vertical-align:-2px;color:var(--accent2)">${ico(TYPE_ICON_NAMES[t]||'pin',size)}</span>`;}


function renderCfg(){
  const themes=[{id:'blue',c:'#2563eb',l:'Синій'},{id:'green',c:'#00d68f',l:'Зелений'},{id:'purple',c:'#8b5cf6',l:'Фіолет'},{id:'cyan',c:'#06b6d4',l:'Блакитний'},{id:'orange',c:'#f97316',l:'Помаранч'},{id:'pink',c:'#ec4899',l:'Рожевий'},{id:'red',c:'#ef4444',l:'Червоний'},{id:'yellow',c:'#facc15',l:'Жовтий'},{id:'lime',c:'#a3e635',l:'Лайм'},{id:'white',c:'#e8eaf2',l:'Світлий'},{id:'cozy',c:'#e0a458',l:'Cozy'}];
  const fonts=[{id:'exo',l:'Exo 2'},{id:'syne',l:'Syne'},{id:'inter',l:'Inter'},{id:'mono',l:'Mono'},{id:'system',l:'System'},{id:'orb',l:'Orbitron'}];
  const bgs=[{id:'aurora',l:'Аврора',c:['#0a2e20','#0d2a3a','#1a0a2e']},{id:'sunset',l:'Захід',c:['#2e1000','#2e0a1a','#1a001a']},{id:'ocean',l:'Океан',c:['#00152e','#001a2e','#00081a']},{id:'galaxy',l:'Галак.',c:['#10001a','#000818','#0a0820']},{id:'forest',l:'Ліс',c:['#001a10','#001508','#000d04']},{id:'fire',l:'Вогонь',c:['#2e0800','#1a0500','#2e1000']},{id:'candy',l:'Candy',c:['#1a001a','#001a1a','#001a0a']},{id:'neon',l:'Неон',c:['#00100a','#000a10','#0a0010']}];
  document.getElementById('tab-settings').innerHTML=`
  <div class="sec-title">Профіль</div>
  <div class="sec-card"><div class="sec-row"><div class="sec-ico">${ico('user')}</div><div class="sec-info">
    <div class="sec-label">Ім'я</div><div class="sec-sub">Як до тебе звертатись</div>
    <input class="sec-input" id="s-name" value="${esc(cfg.name)}" placeholder="Студенте">
  </div></div></div>
  <div class="sec-title">Безпека акаунта</div>
  <div class="sec-card">
    <div class="sec-row"><div class="sec-ico">${ico('shield')}</div><div class="sec-info"><div class="sec-label">Сповіщати про новий пристрій</div><div class="sec-sub">Надсилати лист, коли акаунт відкривають з нового пристрою.</div><div class="tog"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input id="sec-new-device-email" type="checkbox" checked onchange="updateSecuritySetting()"><span class="tog-slider"></span></label></div></div></div>
    <div class="sec-row"><div class="sec-ico">${ico('lock')}</div><div class="sec-info"><div class="sec-label">Підтвердження нового пристрою через email</div><div class="sec-sub">Без коду з пошти новий пристрій не отримає сесію.</div><div class="tog"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input id="sec-new-device-code" type="checkbox" onchange="updateSecuritySetting()"><span class="tog-slider"></span></label></div></div></div>
    <div class="sec-row"><div class="sec-ico">${ico('mail')}</div><div class="sec-info"><div class="sec-label">Підтверджувати кожен новий вхід</div><div class="sec-sub">Кожен новий вхід вимагатиме код із підтвердженого email.</div><div class="tog"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input id="sec-every-login" type="checkbox" onchange="updateSecuritySetting()"><span class="tog-slider"></span></label></div></div></div>
    <div class="sec-row" style="cursor:pointer" onclick="openPasswordChange()"><div class="sec-ico">${ico('key')}</div><div class="sec-info"><div class="sec-label">Змінити пароль</div><div class="sec-sub">Потрібен поточний пароль. Після зміни всі старі сесії завершуються.</div></div></div>
  </div>
  <div class="sec-title">Повідомлення</div>
  <div class="sec-card">
    <div class="sec-row"><div class="sec-ico">${ico('bell')}</div><div class="sec-info"><div class="sec-label">За 10 хвилин до пари</div>
      <div class="tog"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input type="checkbox" ${cfg.notif10!==false?'checked':''} onchange="cfg.notif10=this.checked;saveCfg();sendScheduleToSW()"><span class="tog-slider"></span></label></div>
    </div></div>
    <div class="sec-row"><div class="sec-ico">${ico('alarm')}</div><div class="sec-info"><div class="sec-label">За 5 хвилин до пари</div>
      <div class="tog"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input type="checkbox" ${cfg.notif5!==false?'checked':''} onchange="cfg.notif5=this.checked;saveCfg();sendScheduleToSW()"><span class="tog-slider"></span></label></div>
    </div></div>
    <div class="sec-row"><div class="sec-ico">${ico('bell')}</div><div class="sec-info"><div class="sec-label">💧 Пити воду</div><div class="sec-sub">Нагадування приблизно раз на 1,5 години, поки застосунок відкритий.</div>
      <div class="tog"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input type="checkbox" ${cfg.waterReminder!==false?'checked':''} onchange="cfg.waterReminder=this.checked;saveCfg()"><span class="tog-slider"></span></label></div>
    </div></div>
    <div class="sec-row"><div class="sec-ico">${ico('bell')}</div><div class="sec-info"><div class="sec-label">🧘 Нагадування про перерву</div><div class="sec-sub">Підкаже розім'ятись, коли між парами є вільний проміжок.</div>
      <div class="tog"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input type="checkbox" ${cfg.breakReminder!==false?'checked':''} onchange="cfg.breakReminder=this.checked;saveCfg()"><span class="tog-slider"></span></label></div>
    </div></div>
    <div class="sec-row"><div class="sec-ico">${ico('bell')}</div><div class="sec-info"><div class="sec-label">☀️ Ранкове зведення</div><div class="sec-sub">Раз на ранок (якщо є що сказати): прострочені чи близькі дедлайни, насичений день. Безкоштовно, без AI.</div>
      <div class="tog"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input type="checkbox" ${cfg.dailySummary!==false?'checked':''} onchange="cfg.dailySummary=this.checked;saveCfg()"><span class="tog-slider"></span></label></div>
    </div></div>
    <div class="sec-row" style="cursor:pointer" onclick="initNotifications(false)"><div class="sec-ico">${ico('phone')}</div><div class="sec-info"><div class="sec-label">Активувати сповіщення</div><div class="sec-sub">Дозволити браузеру показувати нагадування</div></div></div>
    <div class="sec-row"><div class="sec-ico">${ico('signal')}</div><div class="sec-info"><div class="sec-label">Статус push-сповіщень</div><div class="sec-sub" id="push-status" style="margin-top:4px">—</div></div></div>
  </div>
  <div class="sec-title">Відпрацювання по суботах</div>
  <div class="sec-card">
    <div class="sec-row"><div class="sec-ico">${ico('calendar')}</div><div class="sec-info">
      <div class="sec-label">Ротація субот</div>
      <div class="sec-sub">Кожна субота автоматично показує розклад іншого дня по черзі: Пн→Вт→Ср→Чт→Пт→знову Пн.</div>
      <div class="tog"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input type="checkbox" ${satRotation.enabled?'checked':''} onchange="satRotation.enabled=this.checked;saveSatRotation();render();sendScheduleToSW()"><span class="tog-slider"></span></label></div>
    </div></div>
    ${satRotation.enabled?`
    <div class="sec-row"><div class="sec-ico">${ico('calendar')}</div><div class="sec-info">
      <div class="sec-label">Точка відліку</div>
      <div class="sec-sub">Вкажи одну суботу і який день вона відпрацьовує — далі рахується автоматично по колу.</div>
      <input class="sec-input" type="date" value="${esc(satRotation.anchorDate||'')}" onchange="satRotation.anchorDate=this.value;saveSatRotation();render();sendScheduleToSW()">
      <select class="sec-input" style="margin-top:7px" onchange="satRotation.anchorDayIdx=Number(this.value);saveSatRotation();render();sendScheduleToSW()">
        ${SAT_ROT_DAYS.map((d,i)=>`<option value="${i}" ${Number(satRotation.anchorDayIdx)===i?'selected':''}>${d}</option>`).join('')}
      </select>
    </div></div>
    ${(()=>{const ns=nextSaturdayInfo();return `
    <div class="sec-row"><div class="sec-ico">${ico('bell')}</div><div class="sec-info">
      <div class="sec-label">Найближча субота: ${esc(ns.label)}</div>
      <div class="sec-sub">За розрахунком — <b>${esc(ns.name)}</b>${ns.overridden?' (вручну змінено)':''}. Зміни тут, якщо оголосили інакше.</div>
      <select class="sec-input" onchange="satRotation.overrides=satRotation.overrides||{};satRotation.overrides['${ns.dateStr}']=Number(this.value);saveSatRotation();render();sendScheduleToSW()">
        ${SAT_ROT_DAYS.map((d,i)=>`<option value="${i}" ${ns.idx===i?'selected':''}>${d}</option>`).join('')}
      </select>
      ${ns.overridden?`<button class="vtbtn" style="margin-top:7px" onclick="delete satRotation.overrides['${ns.dateStr}'];saveSatRotation();render();sendScheduleToSW()">Скинути до автоматичного</button>`:''}
    </div></div>`;})()}
    `:''}
  </div>
  <div class="sec-title">Свята</div>
  <div class="sec-card">${window.TSHoliday?TSHoliday.panelHtml():''}</div>
  <div class="sec-title">Здоров'я та добробут</div>
  <div class="sec-card">
        <div class="sec-row"><div class="sec-ico">${ico('bell')}</div><div class="sec-info">
      <div class="sec-label">Завантаженість тижня</div>
      <div class="sec-sub">${(()=>{const c=[0,1,2,3,4,5,6].reduce((s,i)=>{if(i===5&&satRotation.enabled){const d=nextSaturdayInfo();return s+(schedule[effIdx(5,d.dateStr)]||[]).length;}return s+(schedule[i]||[]).length;},0);return `${c} ${pluralUk(c,'пара','пари','пар')} запланов${c===1?'ана':'ано'} на тиждень.`;})()}</div>
    </div></div>
  </div>
  <div class="sec-card">
    <div class="sec-row"><div class="sec-ico">${ico('user')}</div><div class="sec-info" style="width:100%">
      <div class="sec-label">Щоденник самопочуття</div>
      <div class="sec-sub" style="margin-bottom:9px">Сон, настрій, вода, кроки, тренування, вага, цілі й цитати тепер у вкладці «Здоров'я». ІІ-помічник має до неї повний доступ.</div>
      <button class="vtbtn" onclick="switchTab('health')">❤️ Відкрити «Здоров'я»</button>
    </div></div>
  </div>
  <div class="sec-title">Тема</div>
  <div class="sec-card"><div class="sec-row"><div class="sec-ico">${ico('palette')}</div><div class="sec-info"><div class="sec-label">Колір акценту</div>
    <div class="theme-grid">${themes.map(t=>`<button class="theme-btn ${cfg.theme===t.id?'active':''}" onclick="setTheme('${t.id}')"><div class="theme-dot" style="background:${t.c}"></div>${t.l}</button>`).join('')}</div>
    <div style="display:flex;align-items:center;gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
      <input type="color" id="custom-color-input" value="${cfg.customColor||'#2563eb'}" oninput="setCustomColor(this.value)" style="width:44px;height:44px;border-radius:12px;border:2px solid ${cfg.theme==='custom'?'var(--accent)':'var(--border)'};cursor:pointer;background:none;padding:0">
      <div>
        <div style="font-size:13px;font-weight:800;color:var(--text)">Свій колір</div>
        <div style="font-size:11px;color:var(--text3)">Впливає і на анімацію заставки при вході</div>
      </div>
    </div>
  </div></div></div>
  <div class="sec-title">Шрифт</div>
  <div class="sec-card"><div class="sec-row"><div class="sec-ico">${ico('type')}</div><div class="sec-info"><div class="sec-label">Гарнітура</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px">${fonts.map(f=>`<button class="vtbtn ${cfg.font===f.id?'active':''}" onclick="setFont('${f.id}')">${f.l}</button>`).join('')}</div>
  </div></div></div>
  <div class="sec-title">Годинник</div>
  <div class="sec-card">
    <div class="sec-row"><div class="sec-ico">${ico('clock')}</div><div class="sec-info"><div class="sec-label">Формат часу</div>
      <div style="display:flex;gap:6px;margin-top:8px">
        <button class="vtbtn ${cfg.time24?'active':''}" onclick="setTime24(true)" style="flex:none;padding:6px 14px">24 год</button>
        <button class="vtbtn ${!cfg.time24?'active':''}" onclick="setTime24(false)" style="flex:none;padding:6px 14px">AM/PM</button>
      </div>
      <div class="tog" style="margin-top:10px"><span class="tog-label">Показувати секунди</span><label class="tog-sw"><input type="checkbox" ${cfg.clockSecs?'checked':''} onchange="cfg.clockSecs=this.checked;saveCfg();updateClock()"><span class="tog-slider"></span></label></div>
    </div></div>
    <div class="sec-row"><div class="sec-ico">${ico('watch')}</div><div class="sec-info"><div class="sec-label">Стиль цифрблату</div>
      <div class="clock-style-grid">
        <button class="cs-btn ${(cfg.clockStyle||'minimal')==='minimal'?'active':''}" onclick="setClockStyle('minimal')"><div class="cs-preview">14:32</div>Мінімальний</button>
        <button class="cs-btn ${cfg.clockStyle==='big'?'active':''}" onclick="setClockStyle('big')"><div class="cs-preview" style="font-size:22px">14:32</div>Великий</button>
        <button class="cs-btn ${cfg.clockStyle==='split'?'active':''}" onclick="setClockStyle('split')"><div class="cs-preview"><span style="background:var(--bg);border:1px solid var(--border);border-radius:5px;padding:1px 5px">14</span>:<span style="background:var(--bg);border:1px solid var(--border);border-radius:5px;padding:1px 5px">32</span></div>Розділений</button>
        <button class="cs-btn ${cfg.clockStyle==='neon'?'active':''}" onclick="setClockStyle('neon')"><div class="cs-preview" style="text-shadow:0 0 8px var(--accent)">14:32</div>Неон</button>
        <button class="cs-btn ${cfg.clockStyle==='analog'?'active':''}" onclick="setClockStyle('analog')"><div class="cs-preview">${ico('watch',18)}</div>Аналоговий</button>
      </div>
    </div></div>
  </div>
  <div class="sec-title">Часи пар</div>
  <div class="sec-card"><div class="sec-row"><div class="sec-ico">${ico('clock')}</div><div class="sec-info"><div class="sec-label">Вбудовані періоди</div><div class="sec-sub">Використовуй шаблони при додаванні пар або залишай нестандартний час.</div><div id="period-editor" style="display:grid;gap:7px;margin-top:10px">${(cfg.periods||[]).map((p,i)=>`<div style="display:grid;grid-template-columns:38px 1fr 1fr auto;gap:6px;align-items:center"><b style="font-size:11px">${p.n}</b><input class="sec-input" type="time" value="${p.start}" onchange="setPeriod(${i},'start',this.value)"><input class="sec-input" type="time" value="${p.end}" onchange="setPeriod(${i},'end',this.value)"><button class="vtbtn" onclick="removePeriod(${i})">✕</button></div>`).join('')}</div><button class="vtbtn" style="margin-top:9px" onclick="addPeriod()">+ Додати період</button></div></div></div>
  <div class="sec-title">Візуальні ефекти</div>
  <div class="sec-card">
    <div class="sec-row"><div class="sec-ico">${ico('layers')}</div><div class="sec-info"><div class="sec-label">Glassmorphism</div><div class="sec-sub">Скляні розмиті картки</div>
      <div class="tog" style="margin-top:8px"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input type="checkbox" ${cfg.glass?'checked':''} onchange="cfg.glass=this.checked;saveCfg();applyTheme()"><span class="tog-slider"></span></label></div>
    </div></div>
    <div class="sec-row"><div class="sec-ico">${ico('waves')}</div><div class="sec-info"><div class="sec-label">Анімований фон</div><div class="sec-sub">Плавне переливання кольорів</div>
      <div class="tog" style="margin-top:8px"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input type="checkbox" ${cfg.animBg?'checked':''} onchange="cfg.animBg=this.checked;saveCfg();applyTheme()"><span class="tog-slider"></span></label></div>
      <div style="margin-top:10px"><div style="font-size:11px;color:var(--text3);margin-bottom:7px;font-weight:800;letter-spacing:1px;text-transform:uppercase">Пресет фону</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">${bgs.map(p=>`<button onclick="setBgPreset('${p.id}')" style="border:2px solid ${(cfg.bgPreset||'aurora')===p.id?'var(--accent)':'var(--border)'};border-radius:10px;padding:6px 4px;cursor:pointer;background:linear-gradient(135deg,${p.c.join(',')});color:#fff;font-size:9px;font-weight:700;font-family:var(--font);text-shadow:0 1px 3px #000;transition:border-color .2s">${p.l}</button>`).join('')}</div></div>
    </div></div>
    <div class="sec-row"><div class="sec-ico">${ico('sparkles')}</div><div class="sec-info"><div class="sec-label">Градієнтний текст</div><div class="sec-sub">Заголовки та годинник з переливом</div>
      <div class="tog" style="margin-top:8px"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input type="checkbox" ${cfg.gradText?'checked':''} onchange="cfg.gradText=this.checked;saveCfg();applyTheme()"><span class="tog-slider"></span></label></div>
    </div></div>
  </div>
  <div class="sec-title">Інтерфейс</div>
  <div class="sec-card">
    <div class="sec-row"><div class="sec-ico">${ico('rocket')}</div><div class="sec-info"><div class="sec-label">Без заставки</div><div class="sec-sub">Одразу показувати застосунок, без екрана запуску.</div>
      <div class="tog"><span class="tog-label">Вимкнути заставку</span><label class="tog-sw"><input type="checkbox" ${localStorage.getItem('ts_nosplash')==='1'?'checked':''} onchange="setLocalFlag('ts_nosplash',this.checked)"><span class="tog-slider"></span></label></div></div></div>
    <div class="sec-row"><div class="sec-ico">${ico('phone')}</div><div class="sec-info"><div class="sec-label">Вібровідгук</div><div class="sec-sub">Легка вібрація при перемиканні вкладок (на телефонах з вібромотором).</div>
      <div class="tog"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input type="checkbox" ${localStorage.getItem('ts_haptics')!=='0'?'checked':''} onchange="setLocalFlag('ts_haptics',this.checked);if(this.checked)haptic(true)"><span class="tog-slider"></span></label></div></div></div>
  </div>
  <div class="sec-title">Анімація вкладок</div>
  <div class="sec-card"><div class="sec-row"><div class="sec-ico">${ico('layers')}</div><div class="sec-info"><div class="sec-label">Стиль переходу</div><div class="sec-sub">Як з’являється вміст при перемиканні вкладок.</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${['none','fade','slide','zoom'].map(a=>`<button class="vtbtn ${(cfg.tabAnim||'slide')===a?'active':''}" onclick="setTabAnim('${a}')" style="flex:none">${{none:'Без',fade:'Fade',slide:'Slide',zoom:'Zoom'}[a]}</button>`).join('')}</div></div></div></div>
  <div class="sec-title">Анімація запуску</div>
  <div class="sec-card"><div class="sec-row"><div class="sec-ico">${ico('rocket')}</div><div class="sec-info"><div class="sec-label">Заставка при запуску</div><div class="sec-sub">«Класика» показує логотип зі статусом. Інші відкривають застосунок ефектом на весь екран. Колір береться з теми й акценту.</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${['classic','wave','katana','eye','bar'].map(a=>`<button class="vtbtn ${(cfg.splashAnim||'classic')===a?'active':''}" onclick="setSplashAnim('${a}')" style="flex:none">${{classic:'Класика',wave:'Хвиля / Струна',katana:'Струна / Катана',eye:'Розкриття ока / Щілини',bar:'Прогрес-бар з ударом'}[a]}</button>`).join('')}</div>
    <button class="vtbtn" style="margin-top:10px;width:100%" onclick="playIntro()">${ico('eye',16)} Переглянути</button>
  </div></div></div>
  <div class="sec-title">Посилання</div>
  <div class="sec-card"><div class="sec-row"><div class="sec-ico">${ico('cloud')}</div><div class="sec-info"><div class="sec-label">Mega — хмарне сховище</div>
    <input class="sec-input" id="s-mega" type="url" value="${esc(cfg.megaLink||'')}" placeholder="https://mega.nz/folder/...">
  </div></div></div>
  <div class="sec-title">Акаунт</div>
  <div class="sec-card"><div class="sec-row"><div class="sec-ico">${ico('user')}</div><div class="sec-info"><div class="sec-label">Ти увійшов як ${esc(localStorage.getItem('ts_username')||'—')}</div>
    <div class="sec-sub" style="margin-top:2px">Свій розклад бачиш тільки ти, за твоїм акаунтом</div>
    <button id="admin-panel-btn" class="savebtn" style="margin-top:9px;display:none" onclick="window.open('admin.html','_blank')">${ico('user',16)} Адмін-панель</button>
    <button class="savebtn" style="margin-top:9px" onclick="openSessionsManager()">${ico('monitor',16)} Активні сесії та пристрої</button>
    <button class="savebtn" style="margin-top:9px;background:var(--danger)" onclick="logoutAccount()">${ico('lock',16)} Вийти з акаунту</button>
  </div></div></div>
  <div class="sec-title">Сховище</div><div class="sec-card"><div class="sec-row" style="cursor:pointer" onclick="switchTab('notes')"><div class="sec-ico">📎</div><div class="sec-info"><div class="sec-label">Вкладення в нотатках</div><div class="sec-sub">Файли до 4 МБ · безпечний приватний доступ</div></div></div></div>
  <div class="sec-title">Дані, синхронізація та відновлення</div>
  <div class="sec-card">
    ${dataPanelHtml()}
    <div class="sec-row" style="cursor:pointer" onclick="switchTab('calendar')"><div class="sec-ico">${ico('calendar')}</div><div class="sec-info"><div class="sec-label">Інтеграція з Calendar</div><div class="sec-sub">Google Calendar / iCal</div></div></div>
  </div>
  <input type="file" id="import-file" accept=".json" class="hidden" onchange="importData(event)">
  <div class="sec-title">Небезпечна зона</div>
  <div class="sec-card"><div class="sec-row" style="cursor:pointer" onclick="resetAll()"><div class="sec-ico">${ico('refresh')}</div><div class="sec-info">
    <div class="sec-label" style="color:var(--danger)">Скинути все до початкового</div><div class="sec-sub">Розклад і предмети повернуться до прикладу</div>
  </div></div></div>
  <div style="height:12px"></div>
  <button class="savebtn" onclick="applyCfg()">${ico('check',16)} Зберегти налаштування</button>
  <div style="height:30px"></div>`;
  renderPushStatus();
  const adminBtn=document.getElementById('admin-panel-btn');
  if(adminBtn)adminBtn.style.display=localStorage.getItem('ts_is_admin')==='1'?'block':'none';
}
function setPeriod(i,k,v){if(!cfg.periods)cfg.periods=[];if(cfg.periods[i]){cfg.periods[i][k]=v;saveCfg();}}
function addPeriod(){const n=(cfg.periods?.length||0)+1;cfg.periods=[...(cfg.periods||[]),{n,start:'09:00',end:'10:00'}];saveCfg();renderCfg();}
function removePeriod(i){if(!confirm('Видалити цей період?'))return;cfg.periods=(cfg.periods||[]).filter((_,x)=>x!==i).map((p,x)=>({...p,n:x+1}));saveCfg();renderCfg();}
async function loadSecuritySettings(){
  if(localStorage.getItem('ts_authed')!=='1')return;
  try{const r=await fetch('/.netlify/functions/update-security',{method:'POST',headers:{'Content-Type':'application/json','X-TS-Device-ID':getDeviceId()},body:JSON.stringify({action:'status'})});const d=await r.json();if(!r.ok)return;
    const x=d.security||{};
    const a=document.getElementById('sec-new-device-email'),b=document.getElementById('sec-new-device-code'),c=document.getElementById('sec-every-login');
    if(a)a.checked=x.newDeviceEmail!==false;if(b)b.checked=x.requireNewDeviceEmail===true;if(c)c.checked=x.requireEveryLoginEmail===true;
  }catch{}
}
async function updateSecuritySetting(){
  if(localStorage.getItem('ts_authed')!=='1')return;
  const body={action:'update',newDeviceEmail:document.getElementById('sec-new-device-email')?.checked!==false,requireNewDeviceEmail:document.getElementById('sec-new-device-code')?.checked===true,requireEveryLoginEmail:document.getElementById('sec-every-login')?.checked===true};
  try{const r=await fetch('/.netlify/functions/update-security',{method:'POST',headers:{'Content-Type':'application/json','X-TS-Device-ID':getDeviceId()},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw new Error(d.error||'Помилка');}catch(e){alert('❌ '+e.message);loadSecuritySettings();}
}
function openPasswordChange(){
  document.getElementById('security-modal-overlay').classList.remove('hidden');
  ['pw-current','pw-new','pw-confirm'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('pw-err').textContent='';
}
function closePasswordChange(){document.getElementById('security-modal-overlay').classList.add('hidden');}
async function submitPasswordChange(){
  const currentPassword=document.getElementById('pw-current').value,newPassword=document.getElementById('pw-new').value,confirmPassword=document.getElementById('pw-confirm').value;
  const err=document.getElementById('pw-err');err.textContent='';
  if(!currentPassword||!newPassword||!confirmPassword){err.textContent='❌ Заповни всі поля';return;}
  const btn=document.getElementById('pw-save');btn.disabled=true;btn.textContent='Змінюємо...';
  try{const r=await fetch('/.netlify/functions/change-password',{method:'POST',headers:{'Content-Type':'application/json','X-TS-Device-ID':getDeviceId()},body:JSON.stringify({currentPassword,newPassword,confirmPassword})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Помилка');toast('✅ Пароль змінено. Всі старі сесії завершено, увійди знову.');closePasswordChange();setTimeout(logoutAccountSilent,2200);}catch(e){err.textContent='❌ '+e.message;btn.disabled=false;btn.textContent='Змінити пароль';}
}
function logoutAccountSilent(){['ts_userid','ts_username','ts_nickname','ts_token','ts_authed','ts_email','ts_is_admin'].forEach(k=>localStorage.removeItem(k));location.reload();}

function setTheme(t){cfg.theme=t;saveCfg();applyTheme();renderCfg();}
function setFont(f){cfg.font=f;saveCfg();applyTheme();renderCfg();}
function setTime24(v){cfg.time24=v;saveCfg();updateClock();renderCfg();}
function setClockStyle(s){cfg.clockStyle=s;saveCfg();updateClock();renderCfg();}
function setBgPreset(v){cfg.bgPreset=v;saveCfg();applyTheme();renderCfg();}
function applyCfg(){cfg.name=document.getElementById('s-name').value.trim()||'Студенте';cfg.megaLink=document.getElementById('s-mega').value.trim()||'';saveCfg();alert('✅ Збережено!');}
function resetAll(){if(!confirm('Скинути розклад?'))return;schedule=JSON.parse(JSON.stringify(DEF_SCH));subjects=JSON.parse(JSON.stringify(DEF_SUBJECTS));saveS();saveSubjs();alert('Скинуто!');render();}
function exportData(){const blob=new Blob([JSON.stringify({schedule,subjects,cfg},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ts-rozklad-'+new Date().toLocaleDateString('uk-UA').replace(/\./g,'-')+'.json';a.click();URL.revokeObjectURL(url);}
function importData(e){const file=e.target.files[0];if(!file)return;const r=new FileReader();r.onload=ev=>{try{const d=JSON.parse(ev.target.result);if(!d.schedule)throw 0;schedule=d.schedule;[5,6].forEach(x=>{if(!schedule[x])schedule[x]=[];});if(d.subjects)subjects=d.subjects;if(d.cfg)cfg={...DEF_CFG,...d.cfg};saveS();saveSubjs();saveCfg();applyTheme();alert('✅ Імпорт успішний!');render();}catch{alert('❌ Невірний файл.');}};r.readAsText(file);e.target.value='';}

// ===== ACCOUNT AUTH =====
function showAuthView(view){
  ['login','login2','reg1','reg2','forgot1','forgot2'].forEach(v=>{
    const el=document.getElementById('auth-view-'+v);
    if(el)el.style.display=v===view?'block':'none';
  });
}

let sessionWatchStarted=false;
function startSessionWatcher(){
  if(sessionWatchStarted)return;
  sessionWatchStarted=true;
  setTimeout(checkSessionStatus,250);
  setInterval(()=>{if(document.visibilityState==='visible')checkSessionStatus();},60000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkSessionStatus();});
}
function onAuthSuccess(data){
  localStorage.setItem('ts_userid',data.userId);
  localStorage.setItem('ts_username',data.username);
  if(data.nickname)localStorage.setItem('ts_nickname',data.nickname);
  localStorage.removeItem('ts_token');
  localStorage.setItem('ts_authed','1');
  if(data.email) localStorage.setItem('ts_email',data.email); else localStorage.removeItem('ts_email');
  localStorage.setItem('ts_is_admin',data.role==='admin'?'1':'0');
  document.getElementById('lock-screen').style.display='none';
  setTimeout(checkEmailSetup,100);setTimeout(checkAdminRole,150);startSessionWatcher();
  setTimeout(initNotifications,1500);
  setTimeout(pullFromServer,1500);
  setTimeout(syncNotifLogFromSW,1500);
}

function getDeviceId(){
  let id=localStorage.getItem('ts_device_id');
  if(!id){ id=(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))+''; localStorage.setItem('ts_device_id',id); }
  return id;
}
let pendingLoginChallenge='';
async function submitAuth(){
  const username=document.getElementById('auth-username').value.trim();
  const password=document.getElementById('auth-password').value;
  const errEl=document.getElementById('lock-err');
  errEl.textContent='';
  if(!username||!password){errEl.textContent='❌ Заповни логін і пароль';return;}
  const btn=document.getElementById('auth-submit-btn');
  btn.disabled=true;btn.textContent='Зачекай...';
  try{
    const res=await fetch('/.netlify/functions/auth',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({username,password,deviceId:getDeviceId()})
    });
    const data=await res.json();
    if(res.status===202 && data.requiresEmailVerification){
      pendingLoginChallenge=data.challengeId||'';
      document.getElementById('login2-email-hint').textContent='Код надіслано на '+(data.email||'підтверджену адресу');
      document.getElementById('login2-code').value='';
      document.getElementById('login2-err').textContent='';
      btn.disabled=false;btn.textContent='Увійти';
      showAuthView('login2');
      return;
    }
    if(!res.ok){
      btn.disabled=false;btn.textContent='Увійти';
      if(data.banned){ showBanModal('account',{reason:data.banReason,expiresAt:data.banExpiresAt}); return; }
      if(data.ipBlocked){ showBanModal('ip',{reason:data.ipBanReason,expiresAt:data.ipBanExpiresAt}); return; }
      errEl.textContent='❌ '+(data.error||'Помилка');
      return;
    }
    onAuthSuccess(data);
  }catch(err){
    errEl.textContent='❌ Проблема з мережею, спробуй ще раз';
    btn.disabled=false;btn.textContent='Увійти';
  }
}

async function submitLoginVerification(){
  const code=document.getElementById('login2-code').value.trim();
  const errEl=document.getElementById('login2-err'); errEl.textContent='';
  if(!pendingLoginChallenge||!/^\d{6}$/.test(code)){errEl.textContent='❌ Введи 6-значний код';return;}
  const btn=document.getElementById('login2-submit-btn'); btn.disabled=true; btn.textContent='Перевіряємо...';
  try{
    const res=await fetch('/.netlify/functions/verify-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({challengeId:pendingLoginChallenge,code})});
    const data=await res.json();
    if(!res.ok){errEl.textContent='❌ '+(data.error||'Помилка');btn.disabled=false;btn.textContent='Підтвердити вхід';window.otpBad&&otpBad('login2-code');return;}
    pendingLoginChallenge=''; window.otpOk&&await otpOk('login2-code'); onAuthSuccess(data);
  }catch{errEl.textContent='❌ Проблема з мережею, спробуй ще раз';btn.disabled=false;btn.textContent='Підтвердити вхід';}
}

function togglePassword(id,btn){
  const el=document.getElementById(id); if(!el)return;
  const show=el.type==='password'; el.type=show?'text':'password';
  btn.innerHTML=show?ico('eyeOff',18):ico('eye',18);
  btn.setAttribute('aria-label',show?'Сховати пароль':'Показати пароль');
}

let pendingRegEmail='';
async function submitRegisterRequest(){
  const username=document.getElementById('reg-username').value.trim();
  const nickname=document.getElementById('reg-nickname').value.trim();
  const password=document.getElementById('reg-password').value;
  const confirmPassword=document.getElementById('reg-password-confirm').value;
  const email=document.getElementById('reg-email').value.trim();
  const errEl=document.getElementById('reg1-err');
  errEl.textContent='';
  if(!username||!nickname||!password||!confirmPassword||!email){errEl.textContent='❌ Заповни всі поля';return;}
  if(password!==confirmPassword){errEl.textContent='❌ Паролі не збігаються';return;}
  const btn=document.getElementById('reg-submit-btn');
  btn.disabled=true;btn.textContent='Зачекай...';
  try{
    const res=await fetch('/.netlify/functions/register',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'request',username,nickname,password,confirmPassword,email})
    });
    const data=await res.json();
    btn.disabled=false;btn.textContent='Надіслати код на пошту';
    if(!res.ok){errEl.textContent='❌ '+(data.error||'Помилка');return;}
    pendingRegEmail=data.email;
    document.getElementById('reg2-email-hint').textContent='Код надіслано на '+pendingRegEmail;
    document.getElementById('reg-code').value='';
    document.getElementById('reg2-err').textContent='';
    showAuthView('reg2');
  }catch(err){
    btn.disabled=false;btn.textContent='Надіслати код на пошту';
    errEl.textContent='❌ Проблема з мережею, спробуй ще раз';
  }
}

async function submitRegisterVerify(){
  const code=document.getElementById('reg-code').value.trim();
  const errEl=document.getElementById('reg2-err');
  errEl.textContent='';
  if(!code){errEl.textContent='❌ Введи код';return;}
  const btn=document.getElementById('reg2-submit-btn');
  btn.disabled=true;btn.textContent='Зачекай...';
  try{
    const res=await fetch('/.netlify/functions/register',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'verify',email:pendingRegEmail,code,deviceId:getDeviceId()})
    });
    const data=await res.json();
    btn.disabled=false;btn.textContent='Підтвердити';
    if(!res.ok){errEl.textContent='❌ '+(data.error||'Помилка');window.otpBad&&otpBad('reg-code');return;}
    window.otpOk&&await otpOk('reg-code');
    onAuthSuccess(data);
  }catch(err){
    btn.disabled=false;btn.textContent='Підтвердити';
    errEl.textContent='❌ Проблема з мережею, спробуй ще раз';
  }
}

let pendingForgotEmail='';
async function submitForgotRequest(){
  const email=document.getElementById('forgot-email').value.trim();
  const errEl=document.getElementById('forgot1-err');
  errEl.textContent='';
  if(!email){errEl.textContent='❌ Введи email';return;}
  const btn=document.getElementById('forgot1-submit-btn');
  btn.disabled=true;btn.textContent='Зачекай...';
  try{
    const res=await fetch('/.netlify/functions/reset',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'request',email})
    });
    const data=await res.json();
    btn.disabled=false;btn.textContent='Надіслати код';
    if(!res.ok){errEl.textContent='❌ '+(data.error||'Помилка');return;}
    pendingForgotEmail=email;
    document.getElementById('forgot-code').value='';
    document.getElementById('forgot-newpass').value='';
    document.getElementById('forgot2-err').textContent='';
    showAuthView('forgot2');
  }catch(err){
    btn.disabled=false;btn.textContent='Надіслати код';
    errEl.textContent='❌ Проблема з мережею, спробуй ще раз';
  }
}

async function submitForgotConfirm(){
  const code=document.getElementById('forgot-code').value.trim();
  const newPassword=document.getElementById('forgot-newpass').value;
  const errEl=document.getElementById('forgot2-err');
  errEl.textContent='';
  if(!code||!newPassword){errEl.textContent='❌ Заповни всі поля';return;}
  const btn=document.getElementById('forgot2-submit-btn');
  btn.disabled=true;btn.textContent='Зачекай...';
  try{
    const res=await fetch('/.netlify/functions/reset',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'confirm',email:pendingForgotEmail,code,newPassword})
    });
    const data=await res.json();
    btn.disabled=false;btn.textContent='Змінити пароль';
    if(!res.ok){errEl.textContent='❌ '+(data.error||'Помилка');return;}
    alert('✅ Пароль змінено! Тепер увійди з новим паролем.');
    showAuthView('login');
  }catch(err){
    btn.disabled=false;btn.textContent='Змінити пароль';
    errEl.textContent='❌ Проблема з мережею, спробуй ще раз';
  }
}


let pendingAccountEmail='';

function showEmailSetupStep(step){
  document.getElementById('email-setup-step1').style.display=step===1?'block':'none';
  document.getElementById('email-setup-step2').style.display=step===2?'block':'none';
  document.getElementById('account-email-err').textContent='';
  document.getElementById('account-email-verify-err').textContent='';
}

function closeEmailSetup(){
  document.getElementById('email-setup-overlay').style.display='none';
}

async function checkEmailSetup(){
  if(localStorage.getItem('ts_authed')!=='1')return;

  try{
    const res=await fetch('/.netlify/functions/account-email',{
      method:'POST',
      headers:{'Content-Type':'application/json','X-TS-Device-ID':getDeviceId()},
      body:JSON.stringify({action:'status'})
    });
    const data=await res.json();
    if(!res.ok)return;

    if(data.email) localStorage.setItem('ts_email',data.email);
    else localStorage.removeItem('ts_email');

    if(!data.email || data.emailVerified!==true){
      document.getElementById('account-email-input').value=data.email||'';
      document.getElementById('email-setup-overlay').style.display='flex';
      showEmailSetupStep(1);
    }else{
      closeEmailSetup();
    }
  }catch{}
}

async function requestAccountEmail(){
  const email=document.getElementById('account-email-input').value.trim();
  const errEl=document.getElementById('account-email-err');
  errEl.textContent='';
  if(!email){errEl.textContent='❌ Введи email';return;}

  const btn=document.getElementById('account-email-request-btn');
  btn.disabled=true;btn.textContent='Надсилаємо...';

  try{
    const token='';
    const res=await fetch('/.netlify/functions/account-email',{
      method:'POST',
      headers:{'Content-Type':'application/json','X-TS-Device-ID':getDeviceId()},
      body:JSON.stringify({action:'request',email})
    });
    const data=await res.json();
    btn.disabled=false;btn.textContent='Отримати код';
    if(!res.ok){errEl.textContent='❌ '+(data.error||'Помилка');return;}

    pendingAccountEmail=data.email;
    document.getElementById('account-email-code').value='';
    document.getElementById('account-email-verify-err').textContent='';
    document.getElementById('email-setup-sub').textContent='Ми надіслали 6-значний код на '+pendingAccountEmail+'. Код дійсний 15 хвилин.';
    showEmailSetupStep(2);
  }catch{
    btn.disabled=false;btn.textContent='Отримати код';
    errEl.textContent='❌ Проблема з мережею, спробуй ще раз';
  }
}

async function verifyAccountEmail(){
  const code=document.getElementById('account-email-code').value.trim();
  const errEl=document.getElementById('account-email-verify-err');
  errEl.textContent='';
  if(!code){errEl.textContent='❌ Введи код';return;}

  const btn=document.getElementById('account-email-verify-btn');
  btn.disabled=true;btn.textContent='Перевіряємо...';

  try{
    const token='';
    const res=await fetch('/.netlify/functions/account-email',{
      method:'POST',
      headers:{'Content-Type':'application/json','X-TS-Device-ID':getDeviceId()},
      body:JSON.stringify({action:'verify',code})
    });
    const data=await res.json();
    btn.disabled=false;btn.textContent='Підтвердити email';
    if(!res.ok){errEl.textContent='❌ '+(data.error||'Помилка');window.otpBad&&otpBad('account-email-code');return;}

    window.otpOk&&await otpOk('account-email-code');
    localStorage.setItem('ts_email',data.email);
    closeEmailSetup();
    alert('✅ Email підтверджено!');
  }catch{
    btn.disabled=false;btn.textContent='Підтвердити email';
    errEl.textContent='❌ Проблема з мережею, спробуй ще раз';
  }
}


async function checkAdminRole(){
  if(localStorage.getItem('ts_authed')!=='1')return;
  try{
    const res=await fetch('/.netlify/functions/admin',{
      method:'POST',
      headers:{'Content-Type':'application/json','X-TS-Device-ID':getDeviceId()},
      body:JSON.stringify({action:'my-role'})
    });
    localStorage.setItem('ts_is_admin',res.ok?'1':'0');
    if(typeof softRender==='function')softRender();
  }catch{}
}


let banTimerId=null,banEndsAt=0;
function showBanModal(type,d){
 const c=document.getElementById('ban-card'),ip=type==='ip'; c.className='ban-card '+(ip?'ip':'account');
 document.getElementById('ban-icon').textContent=ip?'🚫':'🔒';
 document.getElementById('ban-title').textContent=ip?'ДОСТУП ЗАБЛОКОВАНО':'АКАУНТ ЗАБЛОКОВАНО';
 document.getElementById('ban-reason').textContent=d.reason||(ip?'Доступ із цієї IP-адреси обмежено адміністратором.':'Доступ до цього акаунта обмежено адміністратором.');
 banEndsAt=Number(d.expiresAt||0); document.getElementById('ban-until').textContent=banEndsAt?'До '+new Date(banEndsAt).toLocaleString('uk-UA'):'Назавжди';
 clearInterval(banTimerId); updateBanTimer(); if(banEndsAt)banTimerId=setInterval(updateBanTimer,1000);
 document.getElementById('ban-modal').style.display='flex';
}
function updateBanTimer(){const e=document.getElementById('ban-timer');if(!e)return;if(!banEndsAt){e.textContent='';return}const x=Math.max(0,Math.floor((banEndsAt-Date.now())/1000));if(!x){e.textContent='Термін блокування завершено';clearInterval(banTimerId);return}const d=Math.floor(x/86400),h=Math.floor(x%86400/3600),m=Math.floor(x%3600/60),s=x%60;e.textContent=`⏱️ До розблокування: ${d?d+' д ':''}${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`}
function closeBanModal(){
  document.getElementById('ban-modal').style.display='none';
  clearInterval(banTimerId);
  forceLocalLogout();
}
function clearLocalAuth(){
  localStorage.removeItem('ts_userid');localStorage.removeItem('ts_username');localStorage.removeItem('ts_nickname');localStorage.removeItem('ts_token');
  localStorage.removeItem('ts_authed');localStorage.removeItem('ts_email');localStorage.removeItem('ts_is_admin');
}
function forceLocalLogout(){
  clearLocalAuth();
  location.reload();
}

function showAccountBlocked(message, title='🔒 Акаунт заблоковано'){
  const o=document.getElementById('account-block-overlay');
  if(!o)return;
  document.getElementById('account-block-title').textContent=title;
  document.getElementById('account-block-msg').textContent=message;
  o.style.display='flex';
}

async function checkSessionStatus(){
  if(localStorage.getItem('ts_authed')!=='1')return;
  try{
    const res=await fetch('/.netlify/functions/session-status',{
      headers:{'Cache-Control':'no-cache',...authHeaders()},
      cache:'no-store'
    });
    const data=await res.json().catch(()=>({}));
    if(res.status===403 && data.banned){
      clearLocalAuth();
      showBanModal('account',{reason:data.banReason,expiresAt:data.banExpiresAt});
      return;
    }
    if(res.status===403 && data.ipBlocked){
      clearLocalAuth();
      showBanModal('ip',{reason:data.ipBanReason,expiresAt:data.ipBanExpiresAt});
      return;
    }
    if(res.status===401){
      forceLocalLogout();
    }
  }catch{}
}

async function openSessionsManager(){
  const old=document.getElementById('sessions-modal-overlay'); if(old) old.remove();
  const o=document.createElement('div'); o.id='sessions-modal-overlay'; o.className='modal-overlay';
  o.innerHTML=`<div class="modal-card" style="max-width:720px;width:calc(100% - 24px)">
    <div class="modal-head"><div class="modal-title">Активні сесії</div><button class="modal-close" onclick="document.getElementById('sessions-modal-overlay').remove()">×</button></div>
    <div id="sessions-body" style="max-height:60vh;overflow:auto;padding:4px 0">Завантаження...</div>
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="savebtn" style="background:var(--danger)" onclick="revokeOtherSessions()">Завершити всі інші сесії</button><button class="savebtn" onclick="document.getElementById('sessions-modal-overlay').remove()">Закрити</button></div>
  </div>`;
  document.body.appendChild(o);
  await loadSessionsManager();
}
function sessionDate(v){try{return new Date(Number(v)).toLocaleString('uk-UA')}catch{return '—'}}
function renderSessionRows(data){
  const body=document.getElementById('sessions-body'); if(!body)return;
  if(!data.sessions?.length){body.innerHTML='<div style="padding:20px;text-align:center;color:var(--text2)">Активних сесій немає</div>';return;}
  body.innerHTML=data.sessions.map(x=>{const d=x.device||{};return `<div style="border:1px solid var(--border);border-radius:14px;padding:12px;margin-bottom:8px;background:var(--bg3)">
    <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><b>${x.current?'🟢 Поточна сесія':'🔵 Активна сесія'}</b><div style="color:var(--text2);font-size:12px;margin-top:4px">${esc(d.type||'Пристрій')} · ${esc(d.os||'')} · ${esc(d.browser||'')}</div></div>${x.current?'<span style="font-size:11px;color:var(--success);font-weight:800">ЦЕЙ ПРИСТРІЙ</span>':`<button class="savebtn" style="background:var(--danger);padding:6px 10px" onclick="revokeOneSession('${esc(x.sessionId)}')">Завершити</button>`}</div>
    <div style="font-size:11px;color:var(--text3);margin-top:9px;line-height:1.7">IP: ${esc(x.ip||'—')} · Остання активність: ${sessionDate(x.lastActive)}<br>Авторизація: ${sessionDate(x.createdAt)} · Зміни IP: ${Number(x.ipChanges||0)} · До: ${sessionDate(x.expiresAt)}</div>
  </div>`}).join('');
}
async function loadSessionsManager(){
  const body=document.getElementById('sessions-body'); if(!body)return;
  try{const r=await fetch('/.netlify/functions/session-management',{cache:'no-store',headers:authHeaders()});const d=await r.json();if(!r.ok)throw new Error(d.error||'Не вдалося отримати сесії');renderSessionRows(d);}catch(e){body.innerHTML='<div style="padding:20px;color:var(--danger)">❌ '+esc(e.message)+'</div>';}
}
async function revokeOneSession(id){
  if(!confirm('Завершити цю сесію?'))return;
  try{const r=await fetch('/.netlify/functions/session-management',{method:'POST',headers:{'Content-Type':'application/json','X-TS-Device-ID':getDeviceId()},body:JSON.stringify({action:'revoke',sessionId:id})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Помилка');await loadSessionsManager();}catch(e){alert('❌ '+e.message)}
}
async function revokeOtherSessions(){
  if(!confirm('Завершити всі інші сесії цього акаунта? Поточна залишиться активною.'))return;
  try{const r=await fetch('/.netlify/functions/session-management',{method:'POST',headers:{'Content-Type':'application/json','X-TS-Device-ID':getDeviceId()},body:JSON.stringify({action:'revoke-others'})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Помилка');alert('✅ Завершено сесій: '+Number(d.count||0));await loadSessionsManager();}catch(e){alert('❌ '+e.message)}
}

function logoutAccount(){
  if(!confirm('Вийти з акаунту на цьому пристрої?'))return;
  if(localStorage.getItem('ts_authed')==='1'){
    fetch('/.netlify/functions/logout',{method:'POST',headers:{'Content-Type':'application/json','X-TS-Device-ID':getDeviceId()}}).catch(()=>{});
  }
  localStorage.removeItem('ts_userid');
  localStorage.removeItem('ts_username');
  localStorage.removeItem('ts_token');
  localStorage.removeItem('ts_authed');
  localStorage.removeItem('ts_email');
  localStorage.removeItem('ts_is_admin');
  location.reload();
}
if(localStorage.getItem('ts_authed')==='1'&&localStorage.getItem('ts_userid')){document.getElementById('lock-screen').style.display='none';setTimeout(checkEmailSetup,100);setTimeout(checkAdminRole,150);startSessionWatcher();}

// ===== SUBJECTS MODAL =====
function buildColorPicker(sel){selColor=sel||COLORS[0];document.getElementById('color-picker').innerHTML=COLORS.map(c=>`<div onclick="pickColor('${c}')" style="width:30px;height:30px;border-radius:50%;background:${c};cursor:pointer;border:3px solid ${c===selColor?'#fff':'transparent'};transition:border-color .15s;box-sizing:border-box;flex-shrink:0"></div>`).join('');}
function pickColor(c){selColor=c;buildColorPicker(c);}
function openAddSubject(){editingSubjId=null;document.getElementById('subj-mtitle').textContent='Новий предмет';document.getElementById('subj-btn-del').classList.add('hidden');['sf-name','sf-teacher','sf-link','sf-gc'].forEach(id=>document.getElementById(id).value='');buildColorPicker(COLORS[0]);document.getElementById('subj-modal-overlay').classList.remove('hidden');}
function openEditSubject(id){const s=subjects.find(x=>x.id===id);if(!s)return;editingSubjId=id;document.getElementById('subj-mtitle').textContent='Редагувати предмет';document.getElementById('subj-btn-del').classList.remove('hidden');document.getElementById('sf-name').value=s.name||'';document.getElementById('sf-teacher').value=s.teacher||'';document.getElementById('sf-link').value=s.link||'';document.getElementById('sf-gc').value=s.gclass||'';buildColorPicker(s.color||COLORS[0]);document.getElementById('subj-modal-overlay').classList.remove('hidden');}
function closeSubjModal(){document.getElementById('subj-modal-overlay').classList.add('hidden');}
function saveSubject(){const name=document.getElementById('sf-name').value.trim();if(!name){alert('Введи назву!');return;}const obj={name,teacher:document.getElementById('sf-teacher').value.trim(),link:document.getElementById('sf-link').value.trim(),gclass:document.getElementById('sf-gc').value.trim(),color:selColor};if(editingSubjId){const i=subjects.findIndex(s=>s.id===editingSubjId);if(i>=0)subjects[i]={...subjects[i],...obj};}else{subjects.push({id:genId(),...obj});}saveSubjs();closeSubjModal();renderSubjects();}
function deleteSubject(){if(!editingSubjId)return;let used=false;Object.values(schedule).forEach(day=>{if(day.some(sl=>sl.subjId===editingSubjId))used=true;});if(used&&!confirm('Цей предмет є в розкладі! Все одно видалити?'))return;subjects=subjects.filter(s=>s.id!==editingSubjId);Object.keys(schedule).forEach(di=>{schedule[di]=(schedule[di]||[]).filter(sl=>sl.subjId!==editingSubjId);});saveSubjs();saveS();closeSubjModal();renderSubjects();}

// ===== NOTIFICATIONS (local fallback + real server push) =====
const VAPID_PUBLIC_KEY='BOMVi7PS07KvuuGP7BuS9qGiW-GrdhxBuj5Q-hcDvQQSf-CXoXF7-RidvTr1YAe8jMD3p6ySgv3zqAldFrmSlvQ';

function urlB64ToUint8Array(base64String){
  const padding='='.repeat((4-base64String.length%4)%4);
  const base64=(base64String+padding).replace(/-/g,'+').replace(/_/g,'/');
  const raw=atob(base64);
  const arr=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)arr[i]=raw.charCodeAt(i);
  return arr;
}

let pushStatus='unknown'; // unknown | subscribed | unsupported | denied | error

async function initNotifications(silent=false){
  if(!('Notification' in window)||!navigator.serviceWorker){pushStatus='unsupported';sendScheduleToSW();return;}
  let perm=Notification.permission;
  if(perm==='default') perm=await Notification.requestPermission();
  if(perm==='granted'){
    // Subscribe FIRST, then tell the SW about the schedule — sendScheduleToSW
    // reads the now-current pushStatus so the local ticker only starts as a
    // fallback when push actually failed, instead of always racing it.
    await subscribeToPush();
    sendScheduleToSW();
    queueServerSync(true);
    if(!silent) addNotif('✅ Сповіщення увімкнено','Push активовано — прийде навіть якщо застосунок закритий');
    updateBellBadge();
  } else {
    pushStatus='denied';
    sendScheduleToSW();
    if(!silent) addNotif('❌ Сповіщення заблоковані','Дозволь їх у налаштуваннях браузера (🔒 → Дозволи)','warn');
    updateBellBadge();
  }
  renderPushStatus();
}

function authHeaders(){ return localStorage.getItem('ts_authed')==='1'?{'X-TS-Device-ID':getDeviceId()}:{}; }

async function subscribeToPush(){
  try{
    if(!('PushManager' in window)){pushStatus='unsupported';return;}
    const reg=await navigator.serviceWorker.ready;
    let sub=await reg.pushManager.getSubscription();
    if(!sub){
      sub=await reg.pushManager.subscribe({
        userVisibleOnly:true,
        applicationServerKey:urlB64ToUint8Array(VAPID_PUBLIC_KEY)
      });
    }
    await fetch('/.netlify/functions/save-subscription',{
      method:'POST',headers:{'Content-Type':'application/json',...authHeaders()},
      body:JSON.stringify({subscription:sub})
    });
    pushStatus='subscribed';
  }catch(err){
    console.error('Push subscribe failed',err);
    pushStatus='error';
  }
  renderPushStatus();
}

function renderPushStatus(){
  const el=document.getElementById('push-status');
  if(!el)return;
  const map={
    subscribed:['🟢','Push активний — надійні сповіщення навіть при закритому застосунку','var(--success)'],
    denied:['🔴','Сповіщення заблоковані в браузері','var(--danger)'],
    unsupported:['⚪','Push не підтримується цим браузером','var(--text3)'],
    error:['🟡','Помилка підписки — спробуй ще раз','var(--warn)'],
    unknown:['⚪','Сповіщення ще не увімкнені','var(--text3)']
  };
  const[dot,text,color]=map[pushStatus]||map.unknown;
  el.innerHTML=`<span style="color:${color}">${dot}</span> <span style="color:var(--text2)">${text}</span>`;
}

function sendScheduleToSW(){
  if(!navigator.serviceWorker?.controller)return;
  const di=todayIdx(),key=dayKey();
  const sdi=effIdx(di,key);
  /* канікули: локальний планувальник не нагадує; у дату беремо ЛОКАЛЬНУ (раніше UTC), і враховуємо разові пари */
  const src=daySlots(key,di);
  const slots=src.map(sl=>{
    const s=getSubj(sl.subjId);
    return{time:sl.time,name:s.name,teacher:s.teacher||'',notif10:cfg.notif10!==false,notif5:cfg.notif5!==false};
  });
  // pushActive tells the SW whether real web push already covers these
  // reminders, so its local ticker fallback doesn't fire duplicates.
  navigator.serviceWorker.controller.postMessage({type:'SCHEDULE',slots,pushActive:pushStatus==='subscribed'});
}

// Listen for messages from SW (when notification actually fires)
if(navigator.serviceWorker){
  navigator.serviceWorker.addEventListener('message', e=>{
    if(e.data&&e.data.type==='NOTIF_FIRED'){
      addNotif(e.data.title, e.data.body, 'lesson');
    }
    if(e.data&&e.data.type==='BAN_CHECK'){
      checkSessionStatus();
    }
  });
}
setInterval(()=>{if(Notification.permission==='granted')sendScheduleToSW();},5*60*1000);
setInterval(checkNoteReminders,30*1000);
setTimeout(checkNoteReminders,1200);
setInterval(checkHealthReminders,5*60*1000);
setTimeout(checkHealthReminders,1500);

// ===== OFFLINE =====
function updateOnline(){const b=document.getElementById('offline-bar');navigator.onLine?setTimeout(()=>b.style.display='none',2000):b.style.display='block';}
window.addEventListener('online',updateOnline);window.addEventListener('offline',updateOnline);updateOnline();

// ===== UPDATE =====
function showUpdateBanner(){const b=document.getElementById('update-banner');b.querySelector('.update-text').innerHTML='🔄 <b>Нова версія доступна!</b>';b.querySelector('.update-btn').onclick=doUpdate;b.style.display='block';}
function doUpdate(){if(navigator.serviceWorker)navigator.serviceWorker.getRegistrations().then(rs=>rs.forEach(r=>r.update()));window.location.reload(true);}


// ===== NOTIFICATION CENTER =====
let notifLog = JSON.parse(localStorage.getItem('ts_notiflog')||'[]');
function saveNotifLog(){localStorage.setItem('ts_notiflog',JSON.stringify(notifLog.slice(-50)));}

function addNotif(title, body, type='info'){
  const item={id:Date.now(),title,body,type,time:new Date().toLocaleTimeString('uk-UA',{hour:'2-digit',minute:'2-digit'})};
  notifLog.unshift(item);
  saveNotifLog();
  updateBellBadge();
  renderNotifList();
}

async function syncNotifLogFromSW(){
  try{
    if(!('caches' in window))return;
    const cache=await caches.open('ts-notif-log');
    const res=await cache.match('/__notif-log__');
    if(!res)return;
    const list=await res.json();
    if(!list||!list.length)return;
    const existingIds=new Set(notifLog.map(n=>n.id));
    let added=false;
    list.forEach(item=>{
      if(!existingIds.has(item.id)){
        notifLog.unshift({...item,type:'info'});
        added=true;
      }
    });
    if(added){
      notifLog.sort((a,b)=>b.id-a.id);
      saveNotifLog();
      updateBellBadge();
      renderNotifList();
    }
    await cache.delete('/__notif-log__');
  }catch(err){console.error('Notif log sync failed',err);}
}

function updateBellBadge(){
  const unread=notifLog.filter(n=>!n.read).length;
  const badge=document.getElementById('bell-badge');
  const btn=document.getElementById('bell-btn');
  if(!badge)return;
  if(unread>0){
    badge.style.display='flex';
    badge.textContent=unread>9?'9+':unread;
    if(btn)btn.style.animation='bellShake .4s ease';
    setTimeout(()=>{if(btn)btn.style.animation='';},400);
  } else {
    badge.style.display='none';
  }
}

function toggleNotifCenter(){
  const panel=document.getElementById('notif-center');
  const overlay=document.getElementById('notif-overlay');
  const isOpen=panel.style.display==='flex';
  panel.style.display=isOpen?'none':'flex';
  overlay.style.display=isOpen?'none':'block';
  if(!isOpen){
    notifLog.forEach(n=>n.read=true);
    saveNotifLog();
    updateBellBadge();
    renderNotifList();
  }
}

function clearNotifs(){
  notifLog=[];saveNotifLog();renderNotifList();updateBellBadge();
}

function renderNotifList(){
  const el=document.getElementById('notif-list');
  if(!el)return;
  if(!notifLog.length){
    el.innerHTML='<div style="text-align:center;padding:40px 20px;color:var(--text4);font-size:13px;font-weight:700">🔕 Сповіщень немає</div>';
    return;
  }
  const colors={info:'var(--accent)',warn:'var(--warn)',success:'var(--success)',lesson:'var(--success)'};
  el.innerHTML=notifLog.map(n=>`
    <div style="background:var(--bg3);border:1px solid var(--border);border-left:3px solid ${colors[n.type]||colors.info};border-radius:11px;padding:11px 13px;margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
        <div style="font-size:13px;font-weight:800;color:var(--text)">${n.title}</div>
        <div style="font-size:10px;color:var(--text4);font-family:var(--font-mono);flex-shrink:0;margin-left:8px">${n.time}</div>
      </div>
      <div style="font-size:12px;color:var(--text3)">${n.body}</div>
    </div>`).join('');
}

updateBellBadge();

// ===== AI CHAT =====
let aiChatHistory=load('ts_ai_chat',[]);
let aiPendingActions=[]; // {summary, action:{tool,args}}
let aiFiles=[];          // File objects attached to the next message
let aiState=null;        // {enabled,features,usage,message} from the server
let aiBusy=false;
const saveAiChatHistory=()=>{try{localStorage.setItem('ts_ai_chat',JSON.stringify(aiChatHistory.slice(-40).map(m=>({role:m.role,content:String(m.content).slice(0,12000),truncated:!!m.truncated}))));}catch{}};
const AI_SIZES=[380,560,820,'full'];
const AI_QUICK=['Що в мене сьогодні і що найважливіше?','Зроби таблицю навантаження на тиждень','Оновити запас цитат (з автором і джерелом)','Проаналізуй мій сон і настрій за тиждень','Порадь, як розподілити дедлайни'];
function aiCurW(){let v='';try{v=localStorage.getItem('ts_ai_w')||'';}catch{}return v==='full'?'full':(Number(v)||380);}
function aiApplyW(){
  const p=document.getElementById('ai-chat-panel');if(!p)return;const w=aiCurW();
  if(w==='full'||w>=window.innerWidth-12){p.classList.add('ai-full');p.style.removeProperty('--ai-w');}
  else{p.classList.remove('ai-full');p.style.setProperty('--ai-w',Math.max(300,w)+'px');}
}
function aiSetW(w){try{localStorage.setItem('ts_ai_w',String(w));}catch{}aiApplyW();}
function aiCycleSize(){
  const w=aiCurW();let i=AI_SIZES.findIndex(x=>x===w);
  if(i<0){i=AI_SIZES.findIndex(x=>typeof x==='number'&&x>w);i=i<0?AI_SIZES.length-1:i-1;}
  aiSetW(AI_SIZES[(i+1)%AI_SIZES.length]);
}
(function initAiResize(){
  const h=document.getElementById('ai-resize');if(!h)return;
  h.addEventListener('pointerdown',e=>{
    e.preventDefault();try{h.setPointerCapture(e.pointerId);}catch{}h.classList.add('drag');
    const move=ev=>{const w=window.innerWidth-ev.clientX;if(w>=window.innerWidth-30)aiSetW('full');else aiSetW(Math.round(Math.max(300,Math.min(w,window.innerWidth-40))));};
    const up=()=>{h.classList.remove('drag');h.removeEventListener('pointermove',move);h.removeEventListener('pointerup',up);h.removeEventListener('pointercancel',up);};
    h.addEventListener('pointermove',move);h.addEventListener('pointerup',up);h.addEventListener('pointercancel',up);
  });
  window.addEventListener('resize',aiApplyW);aiApplyW();
})();
function toggleAiChat(){
  const panel=document.getElementById('ai-chat-panel'),overlay=document.getElementById('ai-chat-overlay');
  const isOpen=panel.style.display==='flex';
  if(isOpen){panel.style.display='none';overlay.style.display='none';}
  else{panel.style.display='flex';overlay.style.display='block';aiApplyW();renderAiChatList();aiRenderMeta();aiLoadStatus();setTimeout(()=>document.getElementById('ai-chat-input')?.focus(),200);}
}
function askAi(text){
  const panel=document.getElementById('ai-chat-panel');
  if(panel.style.display!=='flex')toggleAiChat();
  sendAiChat(text);
}
function aiAvatarState(state){
  const btn=document.getElementById('ai-avatar-btn');if(!btn)return;
  btn.classList.remove('ai-thinking','ai-talking');
  if(state==='thinking')btn.classList.add('ai-thinking');
  if(state==='talking'){btn.classList.add('ai-talking');setTimeout(()=>btn.classList.remove('ai-talking'),2200);}
}
async function aiLoadStatus(){
  if(localStorage.getItem('ts_authed')!=='1')return;
  try{
    const r=await fetch('/.netlify/functions/ai-chat',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify({action:'status'})});
    const d=await r.json().catch(()=>({}));
    if(r.ok)aiState=d;else if(r.status===503)aiState={enabled:false,message:d.error||'ІІ ще не налаштовано',features:{}};
  }catch{}
  aiRenderMeta();renderAiChatList();
}
function aiRenderMeta(){
  const s=aiState,st=document.getElementById('ai-chat-status'),inp=document.getElementById('ai-chat-input'),att=document.getElementById('ai-attach-btn'),row=document.getElementById('ai-save-row');
  if(st&&!aiBusy)st.textContent=!s?'онлайн':!s.enabled?'вимкнено':('онлайн'+(s.usage?' · '+s.usage.used+'/'+s.usage.limit+' сьогодні':'')+(s.features&&s.features.web?' · 🌐 інтернет':''));
  const off=!!(s&&s.enabled===false);
  if(inp){inp.disabled=off;inp.placeholder=off?(s.message||'ІІ вимкнено'):'Напиши повідомлення…';}
  if(att)att.style.display=(s&&s.features&&s.features.files===false)?'none':'';
  if(row){let on=false;try{on=localStorage.getItem('ts_ai_save')!=='0';}catch{}const cb=document.getElementById('ai-save-notes');if(cb)cb.checked=on;row.style.display=aiFiles.length?'block':'none';}
}
// ---- safe markdown (escape first, then format) + tables
const AI_SEP=/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
function aiSplitRow(l){l=l.trim();if(l.startsWith('|'))l=l.slice(1);if(l.endsWith('|'))l=l.slice(0,-1);return l.split('|').map(c=>c.trim());}
function aiIsTableAt(lines,i){return i<lines.length-1&&lines[i].includes('|')&&lines[i+1].includes('-')&&AI_SEP.test(lines[i+1]);}
function aiParseTables(text){
  const lines=String(text).replace(/```[\s\S]*?```/g,'').split('\n'),res=[];
  for(let i=0;i<lines.length;i++){
    if(aiIsTableAt(lines,i)){const rows=[aiSplitRow(lines[i])];let j=i+2;while(j<lines.length&&lines[j].includes('|')&&lines[j].trim()){rows.push(aiSplitRow(lines[j]));j++;}res.push(rows);i=j-1;}
  }
  return res;
}
function aiInline(t){
  t=esc(t).replace(/&lt;br\s*\/?&gt;/gi,'<br>'); // моделі пишуть <br> у клітинках таблиць: дозволяємо лише його
  t=t.replace(/`([^`]+)`/g,'<code>$1</code>');
  t=t.replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>');
  t=t.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g,'$1<i>$2</i>');
  t=t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  t=t.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g,'$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  return t;
}
function aiMd(src){
  const blocks=[];
  src=String(src||'').replace(/```[\w-]*\n?([\s\S]*?)```/g,(m,c)=>{blocks.push('<pre><code>'+esc(c.replace(/\n$/,''))+'</code></pre>');return '\u0000B'+(blocks.length-1)+'\u0000';});
  const lines=src.split('\n');let out='',para=[],list=null;
  const flushP=()=>{if(para.length){out+='<p>'+para.map(aiInline).join('<br>')+'</p>';para=[];}};
  const flushL=()=>{if(list){out+='<'+list.t+'>'+list.items.map(x=>'<li>'+aiInline(x)+'</li>').join('')+'</'+list.t+'>';list=null;}};
  for(let i=0;i<lines.length;i++){
    const l=lines[i];let m;
    if((m=l.match(/^\u0000B(\d+)\u0000$/))){flushP();flushL();out+=blocks[+m[1]];continue;}
    if(aiIsTableAt(lines,i)){
      flushP();flushL();
      const head=aiSplitRow(l);let j=i+2;const body=[];
      while(j<lines.length&&lines[j].includes('|')&&lines[j].trim()){body.push(aiSplitRow(lines[j]));j++;}
      out+='<div class="ai-tablewrap"><table class="ai-t"><thead><tr>'+head.map(c=>'<th>'+aiInline(c)+'</th>').join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+head.map((_,k)=>'<td>'+aiInline(r[k]||'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
      i=j-1;continue;
    }
    if(!l.trim()){flushP();flushL();continue;}
    if((m=l.match(/^\s*#{1,6}\s+(.*)$/))){flushP();flushL();out+='<h4>'+aiInline(m[1])+'</h4>';continue;}
    if(/^\s*([-*_])\1{2,}\s*$/.test(l)){flushP();flushL();out+='<hr>';continue;}
    if((m=l.match(/^\s*[-*•]\s+(.*)$/))){flushP();if(!list||list.t!=='ul'){flushL();list={t:'ul',items:[]};}list.items.push(m[1]);continue;}
    if((m=l.match(/^\s*\d+[.)]\s+(.*)$/))){flushP();if(!list||list.t!=='ol'){flushL();list={t:'ol',items:[]};}list.items.push(m[1]);continue;}
    if((m=l.match(/^\s*>\s?(.*)$/))){flushP();flushL();out+='<blockquote>'+aiInline(m[1])+'</blockquote>';continue;}
    flushL();para.push(l);
  }
  flushP();flushL();
  return out.replace(/\u0000B(\d+)\u0000/g,(_,n)=>blocks[+n]||'');
}
function aiCopy(i){const m=aiChatHistory[i];if(!m)return;try{navigator.clipboard.writeText(String(m.content).replace(/<br\s*\/?>/gi,'\n'));}catch{}}
function aiDownloadCsv(mi,ti){
  const t=aiParseTables(aiChatHistory[mi]?.content||'')[ti];if(!t)return;
  const csv='﻿'+t.map(r=>r.map(c=>'"'+String(c).replace(/<br\s*\/?>/gi,' ').replace(/\*\*|`/g,'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='tablytsia-'+dayKey()+(ti?'-'+(ti+1):'')+'.csv';
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);
}
function renderAiChatList(){
  const list=document.getElementById('ai-chat-list');if(!list)return;
  let h='';
  aiChatHistory.forEach((m,i)=>{
    if(m.role==='user'){h+=`<div class="ai-msg user">${esc(m.content)}</div>`;return;}
    h+=`<div class="ai-msg bot">${aiMd(m.content)}</div>`;
    const tables=aiParseTables(m.content);
    h+=`<div class="ai-actions"><button class="ai-mini" onclick="aiCopy(${i})">📋 Копіювати</button>${tables.map((_,ti)=>`<button class="ai-mini" onclick="aiDownloadCsv(${i},${ti})">⬇ Таблиця${tables.length>1?' '+(ti+1):''} (CSV)</button>`).join('')}${m.truncated&&i===aiChatHistory.length-1?`<button class="ai-mini" style="color:var(--accent2);border-color:var(--accent)" onclick="sendAiChat('Продовжуй з місця, де обірвалась відповідь.')">▶ Продовжити</button>`:''}</div>`;
  });
  if(aiBusy)h+=`<div class="ai-msg bot" style="color:var(--text3)">думає…</div>`;
  h+=aiPendingActions.map((p,i)=>`<div class="ai-msg confirm"><div style="margin-bottom:8px">${esc(p.summary||'')}</div><div style="display:flex;gap:8px"><button class="vtbtn" onclick="confirmAiAction(${i},true)">Підтвердити</button><button class="vtbtn" onclick="confirmAiAction(${i},false)">Скасувати</button></div></div>`).join('');
  if(!aiChatHistory.length&&!aiBusy){
    const off=aiState&&aiState.enabled===false;
    h=off?`<div style="color:var(--text3);font-size:13px;text-align:center;margin-top:30px;line-height:1.5">🚫 ${esc(aiState.message||'ІІ вимкнено')}</div>`
      :`<div style="color:var(--text3);font-size:13px;margin:6px 0 14px;line-height:1.5">Привіт 👋 Я бачу твій розклад, нотатки та показники здоров'я, вмію шукати в інтернеті, керувати цитатами, будувати таблиці й приймати файли.</div>`+AI_QUICK.map((q,i)=>`<button class="ai-chip" onclick="sendAiChat(AI_QUICK[${i}])">${esc(q)}</button>`).join('');
  }
  list.innerHTML=h;
  list.scrollTop=list.scrollHeight;
}
function aiClearChat(){
  if(aiChatHistory.length&&!confirm('Очистити всю історію чату?'))return;
  aiChatHistory=[];aiPendingActions=[];aiFiles=[];aiRenderFiles();saveAiChatHistory();renderAiChatList();
}
function aiGrowInput(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,140)+'px';}
// ---- attachments
function aiNormFile(f){
  const map={txt:'text/plain',md:'text/markdown',csv:'text/csv',json:'application/json'};
  const ext=(f.name.split('.').pop()||'').toLowerCase();const type=map[ext]||f.type;
  return type===f.type?f:new File([f],f.name,{type});
}
const aiIsText=f=>/^text\//.test(f.type)||f.type==='application/json';
function aiPickFiles(input){
  const msgs=[];
  for(const raw of Array.from(input.files||[])){
    const f=aiNormFile(raw);
    if(aiFiles.length>=5){msgs.push('Максимум 5 файлів за раз.');break;}
    if(f.size>FILE_MAX_SIZE){msgs.push(f.name+': максимум 25 МБ.');continue;}
    if(!FILE_MIMES.includes(f.type)){msgs.push(f.name+': тип файлу не підтримується.');continue;}
    aiFiles.push(f);
  }
  input.value='';aiRenderFiles();
  if(msgs.length)alert('⚠️ '+msgs.join('\n'));
}
function aiRenderFiles(){
  const box=document.getElementById('ai-files');if(!box)return;
  box.style.display=aiFiles.length?'flex':'none';
  box.innerHTML=aiFiles.map((f,i)=>`<div class="ai-file">📎 <b title="${esc(f.name)}">${esc(f.name)}</b><span>${Math.max(1,Math.round(f.size/1024))} КБ</span><button onclick="aiFiles.splice(${i},1);aiRenderFiles()" aria-label="Прибрати">✕</button></div>`).join('');
  aiRenderMeta();
}
async function sendAiChat(override){
  if(aiBusy)return;
  const input=document.getElementById('ai-chat-input');
  const typed=typeof override==='string'?override:(input.value||'');
  const text=typed.trim();
  if(!text&&!aiFiles.length)return;
  if(aiPendingActions.length){aiPendingActions=[];aiChatHistory.push({role:'assistant',content:'Попередню дію скасовано.'});}
  if(aiState&&aiState.enabled===false){aiChatHistory.push({role:'assistant',content:aiState.message||'ІІ вимкнено.'});renderAiChatList();return;}
  const files=aiFiles.slice();
  if(typeof override!=='string'){input.value='';aiGrowInput(input);}
  aiChatHistory.push({role:'user',content:(text||'Подивись на прикріплені файли.')+(files.length?'\n📎 '+files.map(f=>f.name).join(', '):'')});
  const hist=aiChatHistory.slice(0,-1).slice(-12).map(m=>({role:m.role,content:m.content}));
  aiFiles=[];aiRenderFiles();saveAiChatHistory();
  aiBusy=true;renderAiChatList();aiAvatarState('thinking');
  const statusEl=document.getElementById('ai-chat-status');if(statusEl)statusEl.textContent='думає…';
  try{
    const filesMeta=await Promise.all(files.map(async f=>({name:f.name,mime:f.type,size:f.size,text:aiIsText(f)?await f.slice(0,60000).text():''})));
    const saveToNotes=files.length>0&&document.getElementById('ai-save-notes')?.checked!==false;
    const r=await fetch('/.netlify/functions/ai-chat',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify({message:text||'Подивись на прикріплені файли.',history:hist,files:filesMeta,saveToNotes})});
    const d=await r.json().catch(()=>({}));
    if(d.state)aiState=d.state;
    if(d.aiDisabled)aiState={...(aiState||{}),enabled:false,message:d.error};
    if(!r.ok){aiChatHistory.push({role:'assistant',content:d.error||'Сталася помилка, спробуй ще раз.'});}
    else{
      if(d.needsConfirm){aiPendingActions=(d.pending||[]).map(p=>({action:p.action,summary:p.summary||'Підтвердити дію?'}));}
      else aiChatHistory.push({role:'assistant',content:(d.reply||'…')+(d.fallback?`\n\n_⚙️ Відповіла резервна модель: ${String(d.fallback.to).replace(/^(groq|cloudflare|openrouter):/,'')}${d.fallback.reason?' · '+d.fallback.reason:''}${d.fallback.limited?' · без доступу до твоїх даних':''}_`:''),truncated:!!d.truncated});
      if(d.dataChanged)await pullFromServer();
      if(d.quotesChanged)loadQuotes(true);
      if(d.fileUpload&&files.length){
        await pullFromServer();
        await uploadNoteFiles(d.fileUpload.noteId,files);
        aiChatHistory.push({role:'assistant',content:'📎 Файли додано до нотатки (вкладка «Нотатки»).'});
      }
      if(ctab==='health')renderHealth();
    }
  }catch(e){aiChatHistory.push({role:'assistant',content:'Не вдалося зв’язатись із сервером.'});}
  aiBusy=false;
  saveAiChatHistory();
  aiRenderMeta();
  aiAvatarState('talking');
  renderAiChatList();
}
async function confirmAiAction(idx,yes){
  const p=aiPendingActions[idx];if(!p)return;
  aiPendingActions=aiPendingActions.filter((_,i)=>i!==idx);
  if(!yes){aiChatHistory.push({role:'assistant',content:'Гаразд, скасував.'});saveAiChatHistory();renderAiChatList();return;}
  renderAiChatList();
  aiAvatarState('thinking');
  try{
    const r=await fetch('/.netlify/functions/ai-chat',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify({confirmedAction:{tool:p.action.tool,confirmId:p.action.confirmId}})});
    const d=await r.json().catch(()=>({}));
    aiChatHistory.push({role:'assistant',content:d.reply||d.error||(r.ok?'Готово.':'Сталася помилка.')});
    if(d.dataChanged)await pullFromServer();
    if(ctab==='health')renderHealth();
  }catch(e){aiChatHistory.push({role:'assistant',content:'Не вдалося виконати дію.'});}
  saveAiChatHistory();
  aiAvatarState('talking');
  renderAiChatList();
}

// ===== HEALTH TAB =====
const HL_AI_PROMPTS=['Проаналізуй мої показники здоров’я за тиждень і дай 3 поради','Склади таблицю: мій режим сну, води й тренувань за 7 днів','Склади простий план тренувань на тиждень з урахуванням розкладу','Онови запас цитат: знайди в інтернеті 10 нових з автором і джерелом'];
const hlPct=(v,g)=>g>0&&v!=null?Math.min(100,Math.round(v/g*100)):0;
function hlMetric(label,key,date,e,unit,step,goal){
  const v=e[key];
  return `<div class="hl-metric"><div class="l">${label}</div><input type="number" inputmode="decimal" min="0" step="${step}" placeholder="—" value="${v??''}" onchange="setHealth('${date}',{${key}:hlNum(this.value)});renderHealth()">${goal?`<div class="hl-bar ${v!=null&&v>=goal?'ok':''}"><i style="width:${hlPct(v,goal)}%"></i></div><div style="font-size:10px;color:var(--text4);margin-top:4px">ціль ${goal} ${unit}</div>`:`<div style="font-size:10px;color:var(--text4);margin-top:4px">${unit}</div>`}</div>`;
}
function renderHealth(){
  const el=document.getElementById('tab-health');if(!el)return;
  const date=hlDate,e=healthEntry(date),today=dayKey(),g=healthGoals;
  const last7=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const k=dayKey(d);last7.push({k,e:healthEntry(k)});}
  const avg=key=>{const v=last7.map(x=>x.e[key]).filter(x=>typeof x==='number');return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length*10)/10:'—';};
  const chart=(key,goal)=>{const max=Math.max(goal||1,...last7.map(x=>x.e[key]||0),1);return `<div class="hl-chart">${last7.map(x=>{const v=x.e[key];return `<div title="${x.k}: ${v??'—'}"><i style="height:${v?Math.max(6,Math.round(v/max*100)):3}%;${v&&goal&&v>=goal?'background:var(--success)':''}"></i><span>${x.k.slice(8)}</span></div>`;}).join('')}</div>`;};
  const q=pickQuote(),own=(quotesCache.own||[]).slice(-8).reverse();
  const water=e.water||0;
  el.innerHTML=`
  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px"><div style="font-size:10px;color:var(--text4);font-weight:800;letter-spacing:2px;text-transform:uppercase">Здоров'я</div><button class="hl-btn" onclick="askAi(HL_AI_PROMPTS[0])">🤖 Аналіз від ІІ</button></div>
  <div class="hl-card">
    <div class="hl-title"><span>${date===today?'Сьогодні':'Запис за день'}</span><input type="date" value="${date}" max="${today}" style="background:var(--bg3);border:1px solid var(--border);border-radius:8px;color:var(--text);padding:4px 8px;font-family:var(--font);font-size:12px" onchange="hlDate=this.value||dayKey();renderHealth()"></div>
    <div class="hl-mood">${[1,2,3,4,5].map(m=>`<button class="${e.mood===m?'on':''}" onclick="setHealth('${date}',{mood:${e.mood===m?'null':m}});renderHealth()" aria-label="Настрій ${m}">${['😞','😕','😐','🙂','😄'][m-1]}</button>`).join('')}</div>
    <div class="hl-grid">
      ${hlMetric('Сон','sleep',date,e,'год',0.5,g.sleep)}
      <div class="hl-metric"><div class="l">Вода (склянки)</div><div class="hl-water"><button onclick="setHealth('${date}',{water:Math.max(0,${water}-1)});renderHealth()" aria-label="Менше">−</button><b>${water}</b><button onclick="setHealth('${date}',{water:Math.min(30,${water}+1)});renderHealth()" aria-label="Більше">+</button></div><div class="hl-bar ${water>=g.water?'ok':''}"><i style="width:${hlPct(water,g.water)}%"></i></div><div style="font-size:10px;color:var(--text4);margin-top:4px">ціль ${g.water}</div></div>
      ${hlMetric('Кроки','steps',date,e,'кроків',500,g.steps)}
      ${hlMetric('Тренування','workout',date,e,'хв',5,g.workout)}
      ${hlMetric('Вага','weight',date,e,'кг',0.1,0)}
    </div>
    <input class="sec-input" type="text" maxlength="300" placeholder="Нотатка про день (необов'язково)" value="${esc(e.note||'')}" onchange="setHealth('${date}',{note:this.value})">
  </div>
  <div class="hl-card">
    <div class="hl-title"><span>Тиждень</span></div>
    <div class="hl-grid" style="margin-bottom:12px">
      <div class="hl-metric"><div class="l">Сон, сер.</div><b style="font-size:18px">${avg('sleep')}</b>${chart('sleep',g.sleep)}</div>
      <div class="hl-metric"><div class="l">Вода, сер.</div><b style="font-size:18px">${avg('water')}</b>${chart('water',g.water)}</div>
      <div class="hl-metric"><div class="l">Кроки, сер.</div><b style="font-size:18px">${avg('steps')}</b>${chart('steps',g.steps)}</div>
      <div class="hl-metric"><div class="l">Тренування, сер.</div><b style="font-size:18px">${avg('workout')}</b>${chart('workout',g.workout)}</div>
    </div>
    <div style="font-size:12px;color:var(--text3)">Настрій у середньому: <b>${avg('mood')}</b> / 5</div>
    <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:800;font-size:12px;color:var(--text2)">🎯 Мої цілі</summary>
      <div class="hl-grid" style="margin-top:10px">${[['sleep','Сон, год',0.5],['water','Вода, склянки',1],['steps','Кроки',500],['workout','Тренування, хв',5]].map(([k,l,st])=>`<div class="hl-metric"><div class="l">${l}</div><input type="number" step="${st}" value="${g[k]}" onchange="healthGoals.${k}=Number(this.value)||HL_DEFAULT_GOALS.${k};saveHealthGoals();renderHealth()"></div>`).join('')}</div>
    </details>
    <div style="margin-top:12px">${HL_AI_PROMPTS.slice(1,3).map((p,i)=>`<button class="ai-chip" onclick="askAi(HL_AI_PROMPTS[${i+1}])">${esc(p)}</button>`).join('')}</div>
  </div>
  <div class="hl-card">
    <div class="hl-title"><span>💬 Цитати</span><span style="text-transform:none;letter-spacing:0;font-size:11px">у запасі: ${allQuotes().length}</span></div>
    ${q?`<div class="hl-q"><div class="t">«${esc(q.text)}»</div><div class="m"><span>${esc(quoteMeta(q))}</span><button class="ai-mini" onclick="nextQuote()">🔄 інша</button></div></div>`:'<div style="font-size:12px;color:var(--text3);margin-bottom:10px">Цитат ще немає — попроси ІІ поповнити запас.</div>'}
    <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:${own.length?'12':'0'}px"><button class="hl-btn" onclick="askAi(HL_AI_PROMPTS[3])">🤖 Оновити через ІІ</button><button class="hl-btn" onclick="addQuoteUi()">+ Додати свою</button></div>
    ${own.map(x=>`<div class="hl-q"><div class="t">«${esc(x.text)}»</div><div class="m"><span>${esc(quoteMeta(x))}${x.verified?' ✓':''}</span><button class="ai-mini" onclick="deleteQuoteUi('${esc(x.id)}')" aria-label="Видалити">✕</button></div></div>`).join('')}
  </div>`;
}

// ===== INIT =====
renderToday();
// Ярлики з manifest.json відкривають потрібну вкладку: /?tab=today, /?tab=week
try{const qt=new URLSearchParams(location.search).get('tab');if(qt&&ALL_TABS.includes(qt))switchTab(qt);}catch{}
window.addEventListener('load',()=>setTimeout(()=>{
  if(localStorage.getItem('ts_authed')==='1'){
    initNotifications(true);
    loadQuotes();
    pullFromServer();
    syncNotifLogFromSW();
  }
},3500));
setInterval(()=>{if(localStorage.getItem('ts_authed')==='1'&&document.visibilityState==='visible')pullFromServer();},60000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&localStorage.getItem('ts_authed')==='1')pullFromServer();});

/* ---- будь-яке поле дати: рік поза 2000–2100 (напр. 234567) очищається, коли залишаєш поле ---- */
document.addEventListener('focusout',e=>{
  const i=e.target;if(!i||!i.matches||!i.matches('input[type=date],input[type=datetime-local]'))return;
  const m=/^(\d{4,})-/.exec(i.value||'');if(!m)return;
  const y=+m[1];if(y>=2000&&y<=2100)return;
  i.value='';i.classList.add('bad-date');setTimeout(()=>i.classList.remove('bad-date'),1400);
  try{toast('⚠️ Дата поза 2000–2100 роками. Перевір і введи ще раз.')}catch{}
  i.dispatchEvent(new Event('input',{bubbles:true}));
});
