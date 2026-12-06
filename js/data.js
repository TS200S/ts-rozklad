/* ===== v1.7 data safety: guards, snapshots, full backup/restore ===== */
(function(){
const $=id=>document.getElementById(id);
const lessonsOf=sch=>sch&&typeof sch==='object'?Object.values(sch).reduce((n,d)=>n+(Array.isArray(d)?d.length:0),0):0;
const healthy=()=>lessonsOf(schedule)>0||subjects.length>0||notes.length>0;
const state=()=>({schedule,subjects,notes,oneOffLessons,satRotation,cfg,healthJournal,healthGoals,study});
window.lessonsOf=lessonsOf;window.localHealthy=healthy;
/* ---- rolling local snapshots (3 copies, at most one per 20 min) ---- */
window.snapshotLocal=function(why,force){try{if(!healthy())return;let L=[];try{L=JSON.parse(localStorage.getItem('ts_snaps')||'[]')}catch(e){}
  if(!force&&L[0]&&Date.now()-L[0].t<20*60e3)return;L.unshift({t:Date.now(),why:why||'auto',d:state()});L=L.slice(0,3);
  try{localStorage.setItem('ts_snaps',JSON.stringify(L))}catch(e){L=L.slice(0,1);try{localStorage.setItem('ts_snaps',JSON.stringify(L))}catch(e2){}}}catch(e){}};
setTimeout(()=>snapshotLocal('start'),6000);setInterval(()=>snapshotLocal('auto'),10*60e3);
/* ---- full export / import ---- */
const fdate=()=>new Date().toISOString().slice(0,10);
window.exportData=function(){const payload={app:'TS_Daily',format:2,exportedAt:new Date().toISOString(),...state()};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='ts-daily-backup-'+fdate()+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);toast('✅ Резервну копію збережено')};
function applyState(d){
  const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
  let sch=d.schedule;if(Array.isArray(sch)){const o={};for(let i=0;i<7;i++)o[i]=Array.isArray(sch[i])?sch[i]:[];sch=o}
  if(!obj(sch))throw new Error('schedule');for(let i=0;i<7;i++)if(!Array.isArray(sch[i]))sch[i]=[];
  schedule=sch;
  if(Array.isArray(d.subjects))subjects=d.subjects;
  if(Array.isArray(d.notes))notes=d.notes.filter(n=>n&&typeof n==='object'&&n.id);
  if(Array.isArray(d.oneOffLessons))oneOffLessons=d.oneOffLessons;
  if(obj(d.satRotation))satRotation=d.satRotation;
  if(obj(d.healthJournal))healthJournal=d.healthJournal;
  if(obj(d.healthGoals))healthGoals={...HL_DEFAULT_GOALS,...d.healthGoals};
  if(obj(d.study))study={abs:[],pts:[],tg:{},rm:{},...d.study};
  if(obj(d.cfg))cfg={...DEF_CFG,...d.cfg};
  localStorage.setItem('ts_sch',JSON.stringify(schedule));localStorage.setItem('ts_subjs',JSON.stringify(subjects));localStorage.setItem('ts_notes',JSON.stringify(notes));
  localStorage.setItem('ts_oneoff',JSON.stringify(oneOffLessons));localStorage.setItem('ts_satrot',JSON.stringify(satRotation));
  localStorage.setItem('ts_health',JSON.stringify(healthJournal));localStorage.setItem('ts_health_goals',JSON.stringify(healthGoals));
  localStorage.setItem('ts_study',JSON.stringify(study));localStorage.setItem('ts_cfg',JSON.stringify(cfg));
  applyTheme();render();queueServerSync(true)}
window.importData=function(e){const file=e.target.files[0];e.target.value='';if(!file)return;
  if(file.size>3e6){toast('❌ Файл завеликий для резервної копії');return}
  const r=new FileReader();r.onload=ev=>{let d;try{d=JSON.parse(ev.target.result)}catch(x){toast('❌ Це не файл резервної копії');return}
    if(!d||typeof d!=='object'||!d.schedule){toast('❌ У файлі немає розкладу');return}
    if(!confirm('Замінити поточні дані даними з файлу? Поточний стан збережеться як локальна копія.'))return;
    snapshotLocal('before-import',true);
    try{applyState(d);toast('✅ Дані відновлено з файлу'+(d.exportedAt?' від '+new Date(d.exportedAt).toLocaleDateString('uk-UA'):''))}catch(x){toast('❌ Файл пошкоджений, дані не змінено')}};
  r.readAsText(file)};
/* ---- restore points UI (this device + server) ---- */
const fm=t=>new Date(t).toLocaleString('uk-UA',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const reasons={start:'при запуску',auto:'автоматично','before-pull':'перед синхронізацією','server-empty':'сервер був порожній','before-import':'перед імпортом'};
const cnt=d=>`${lessonsOf(d.schedule)} пар, ${(d.subjects||[]).length} предм., ${(d.notes||[]).length} нотат.`;
window.dataPanelHtml=function(){let L=[];try{L=JSON.parse(localStorage.getItem('ts_snaps')||'[]')}catch(e){}
  return`<div class="sec-row" style="cursor:pointer" onclick="exportData()"><div class="sec-ico">${ico('upload')}</div><div class="sec-info"><div class="sec-label">Зберегти резервну копію</div><div class="sec-sub">Файл JSON: розклад, предмети, нотатки, здоров’я, успішність і всі налаштування (тема, плитки, семестр).</div></div></div>
  <div class="sec-row" style="cursor:pointer" onclick="document.getElementById('import-file').click()"><div class="sec-ico">${ico('download')}</div><div class="sec-info"><div class="sec-label">Відновити з файлу</div><div class="sec-sub">Підходить і для старих копій. Вкладені файли до нотаток у копію не входять.</div></div></div>
  <div class="sec-row"><div class="sec-ico">${ico('refresh')}</div><div class="sec-info"><div class="sec-label">Копії на цьому пристрої</div><div class="sec-sub">Автоматично: 3 останні стани.</div><div id="snap-list" style="margin-top:8px;display:grid;gap:6px">${L.length?L.map((s,i)=>`<button class="vtbtn" style="text-align:left" onclick="restoreSnap(${i})">${fm(s.t)} · ${reasons[s.why]||s.why}<br><small style="opacity:.7">${cnt(s.d)}</small></button>`).join(''):'<div class="sec-sub">Поки немає копій</div>'}</div></div></div>
  <div class="sec-row"><div class="sec-ico">${ico('cloud')}</div><div class="sec-info"><div class="sec-label">Копія на сервері</div><div class="sec-sub" id="srv-bk">Перевіряємо…</div></div></div>`};
window.restoreSnap=function(i){let L=[];try{L=JSON.parse(localStorage.getItem('ts_snaps')||'[]')}catch(e){}const s=L[i];if(!s)return;
  if(!confirm('Відновити стан від '+fm(s.t)+'? Поточні дані замінимо (їх теж збережемо як копію).'))return;snapshotLocal('before-restore',true);try{applyState(s.d);toast('✅ Відновлено стан від '+fm(s.t));renderCfg()}catch(e){toast('❌ Не вдалося відновити')}};
window.loadServerBackup=async function(){const el=$('srv-bk');if(!el)return;try{const r=await fetch('/.netlify/functions/restore-schedule',{method:'POST',headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify({action:'info'})});const d=await r.json();
  if(!r.ok||!d.exists){el.innerHTML='Сервер створює копію автоматично (раз на ~30 хв, коли є дані). Зараз її ще немає.';return}
  el.innerHTML=`Від ${fm(d.backedUpAt)} · ${d.lessons} пар, ${d.subjects} предм., ${d.notes} нотат.<br><button class="vtbtn" style="margin-top:8px" onclick="restoreServer()">Відновити з серверної копії</button>`}catch(e){el.textContent='Недоступно (немає звʼязку)'}};
window.restoreServer=async function(){if(!confirm('Замінити поточні дані серверною копією? Поточний стан збережеться як нова копія.'))return;snapshotLocal('before-restore',true);
  try{const r=await fetch('/.netlify/functions/restore-schedule',{method:'POST',headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify({action:'restore'})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Помилка');
    lastSyncedTs=0;localStorage.removeItem('ts_sync_base');await pullFromServer(true);toast('✅ Відновлено з серверної копії');renderCfg()}catch(e){toast('❌ '+e.message)}};
})();

const _rc=window.renderCfg;window.renderCfg=function(){const r=_rc.apply(this,arguments);setTimeout(()=>{if(typeof loadServerBackup==='function')loadServerBackup()},50);return r};
