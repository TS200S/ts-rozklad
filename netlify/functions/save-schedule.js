const { store, atomicUpdateJSON } = require('./lib/store');
const { validateSession, extractToken } = require('./lib/session');
const { enforceIpBan, isSameOriginRequest } = require('./lib/security');
const { safeHealthJournal, safeHealthGoals } = require('./lib/health');
const SyncCore = require('./lib/sync-merge');
function safeUrl(v){try{const u=new URL(String(v||''));return ['http:','https:'].includes(u.protocol)?u.toString().slice(0,1000):'';}catch{return '';}}
function cleanText(v,n=2000){return String(v??'').slice(0,n);}
function safeSatRotation(v){
  const r=v&&typeof v==='object'&&!Array.isArray(v)?v:{};
  const anchorDate=/^\d{4}-\d{2}-\d{2}$/.test(String(r.anchorDate||''))?String(r.anchorDate):'';
  const anchorDayIdx=Number.isInteger(r.anchorDayIdx)&&r.anchorDayIdx>=0&&r.anchorDayIdx<=4?r.anchorDayIdx:0;
  const rawOverrides=r.overrides&&typeof r.overrides==='object'&&!Array.isArray(r.overrides)?r.overrides:{};
  const overrides={};
  for(const k of Object.keys(rawOverrides).slice(0,200)){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(k))continue;
    const val=Number(rawOverrides[k]);
    if(Number.isInteger(val)&&val>=0&&val<=4)overrides[k]=val;
  }
  return{enabled:r.enabled===true,anchorDate,anchorDayIdx,overrides};
}
function okDeadline(v){const m=/^(\d{4})-\d{2}-\d{2}T\d{2}:\d{2}$/.exec(String(v||''));return m&&+m[1]>=2000&&+m[1]<=2100?String(v):''}
function cleanNotes(notes){return (Array.isArray(notes)?notes:[]).slice(0,500).filter(n=>n&&typeof n==='object'&&!Array.isArray(n)).map(n=>({id:cleanText(n.id,120),text:cleanText(n.text,4000),deadline:okDeadline(n.deadline),done:n.done===true,createdAt:Number(n.createdAt)||Date.now(),link:safeUrl(n.link),attachments:(Array.isArray(n.attachments)?n.attachments:[]).slice(0,20).filter(a=>a&&typeof a==='object'&&!Array.isArray(a)).map(a=>({id:cleanText(a.id,80),name:cleanText(a.name,120),mime:cleanText(a.mime,120),size:Math.max(0,Number(a.size)||0)}))}));}

const THEMES=['blue','green','purple','cyan','orange','pink','red','yellow','lime','white','cozy','custom'];
const FONTS=['exo','syne','inter','mono','system','orb'];
const BG_PRESETS=['aurora','sunset','ocean','galaxy','forest','fire','candy','neon'];
const TAB_ANIMS=['none','fade','slide','zoom'];
const SPLASH_ANIMS=['classic','wave','katana','eye','bar'];
const CLOCK_STYLES=['minimal','big','split','neon','analog'];
const BENTO_IDS=['msg','now','day','lessons','dl','health','week','pomo','note','study','semester'];
function safeBento(b){
  if(!b||typeof b!=='object')return undefined;
  const lay=(arr)=>{
    if(!Array.isArray(arr))return undefined;
    const seen=new Set();
    return arr.slice(0,BENTO_IDS.length).filter(t=>t&&BENTO_IDS.includes(t.id)&&!seen.has(t.id)&&seen.add(t.id))
      .map(t=>({id:t.id,w:Math.min(12,Math.max(1,Math.round(Number(t.w))||1)),h:Math.min(8,Math.max(1,Math.round(Number(t.h))||1))}));
  };
  const d=lay(b.d),m=lay(b.m);
  return (d||m)?{d,m}:undefined;
}
const SLOT_TYPES=['lecture','practice','seminar','lab','other','exam','credit','consult','teachprac'];
const isDate=(v)=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''));
const clampNum=(v,a,b)=>Math.min(b,Math.max(a,Number(v)||0));
// Keep only short scalar fields of a user object: nothing nested, nothing executable.
function scalarOnly(o,maxKeys=16){
  const r={};let n=0;
  for(const [k,v] of Object.entries(o||{})){
    if(n>=maxKeys)break;
    if(!/^[A-Za-z0-9_]{1,24}$/.test(k))continue;
    if(typeof v==='string')r[k]=v.slice(0,300);
    else if(typeof v==='number'&&Number.isFinite(v))r[k]=v;
    else if(typeof v==='boolean')r[k]=v;
    else continue;
    n++;
  }
  for(const k of ['link','gclass']) if(k in r) r[k]=safeUrl(r[k]);
  return r;
}
function safeSlot(x){
  const r=scalarOnly(x);
  r.type=SLOT_TYPES.includes(r.type)?r.type:'other';
  r.time=/^\d{2}:\d{2}$/.test(String(r.time||''))?r.time:'09:00';
  r.duration=Math.min(1440,Math.max(15,Number(r.duration)||45));
  return r;
}
// The app stores the schedule as an object keyed by weekday index: {0:[slots],1:[...],...,6:[...]}.
// (Older data may be a 7-item array.) Never return a different shape: it would wipe the user's schedule.
function safeSchedule(sch){
  if(!sch||typeof sch!=='object')return null;
  const out={};
  for(let d=0;d<7;d++){
    const day=sch[d];
    out[d]=Array.isArray(day)?day.slice(0,40).filter(x=>x&&typeof x==='object'&&!Array.isArray(x)).map(safeSlot):[];
  }
  return out;
}
function lessonCount(sch){return sch&&typeof sch==='object'?Object.values(sch).reduce((n,d)=>n+(Array.isArray(d)?d.length:0),0):0;}
function isHealthy(r){return !!r&&(lessonCount(r.schedule)>0||(r.subjects||[]).length>0||(r.notes||[]).length>0);}
function safeStudy(st){
  if(!st||typeof st!=='object')return undefined;
  const id=(v)=>cleanText(v,80);
  const abs=(Array.isArray(st.abs)?st.abs:[]).slice(0,600).filter(x=>x&&typeof x==='object')
    .map(x=>({id:id(x.id),s:id(x.s),d:isDate(x.d)?String(x.d):'',n:Math.round(clampNum(x.n,1,12))||1,r:cleanText(x.r,120)}));
  const pts=(Array.isArray(st.pts)?st.pts:[]).slice(0,800).filter(x=>x&&typeof x==='object')
    .map(x=>({id:id(x.id),s:id(x.s),t:cleanText(x.t,100),v:clampNum(x.v,0,1000),m:clampNum(x.m,1,1000)||1,d:isDate(x.d)?String(x.d):''}));
  const map=(o,a,b)=>{const r={};if(o&&typeof o==='object')for(const [k,v] of Object.entries(o).slice(0,500))r[id(k)]=Math.round(clampNum(v,a,b));return r;};
  return {abs,pts,tg:map(st.tg,1,100),rm:map(st.rm,0,1000)};
}
function safeSemester(m){
  if(!m||typeof m!=='object')return undefined;
  return {start:isDate(m.start)?m.start:'',session:isDate(m.session)?m.session:'',holidays:isDate(m.holidays)?m.holidays:'',breaks:(Array.isArray(m.breaks)?m.breaks:[]).slice(0,8).filter(b=>b&&typeof b==='object'&&isDate(b.f)&&isDate(b.t)&&b.f<=b.t&&+b.f.slice(0,4)>=2000&&+b.t.slice(0,4)<=2100).map(b=>({n:cleanText(b.n,40),f:b.f,t:b.t}))};
}
function safeCfg(cfg){
  const c=cfg||{};
  const periods=(Array.isArray(c.periods)?c.periods:[]).slice(0,20).filter(p=>p&&typeof p==='object').map(p=>({n:Number(p.n)||0,start:/^\d{2}:\d{2}$/.test(String(p.start||''))?p.start:'09:00',end:/^\d{2}:\d{2}$/.test(String(p.end||''))?p.end:'10:00'}));
  return {
    name:cleanText(c.name,60),
    theme:THEMES.includes(c.theme)?c.theme:'blue',
    customColor:/^#[0-9a-fA-F]{6}$/.test(String(c.customColor||''))?String(c.customColor):undefined,
    font:FONTS.includes(c.font)?c.font:'exo',
    time24:c.time24!==false,
    megaLink:safeUrl(c.megaLink),
    notif10:c.notif10!==false,
    notif5:c.notif5!==false,
    glass:c.glass===true,
    holidayFx:c.holidayFx!==false,
    holidayLevel:['auto','low','full'].includes(c.holidayLevel)?c.holidayLevel:'auto',
    waterReminder:c.waterReminder!==false,
    breakReminder:c.breakReminder!==false,
    dailySummary:c.dailySummary!==false,
    animBg:c.animBg===true,
    gradText:c.gradText===true,
    clockStyle:CLOCK_STYLES.includes(c.clockStyle)?c.clockStyle:'minimal',
    clockSecs:c.clockSecs===true,
    tabAnim:TAB_ANIMS.includes(c.tabAnim)?c.tabAnim:'slide',
    bgPreset:BG_PRESETS.includes(c.bgPreset)?c.bgPreset:'aurora',
    splashAnim:SPLASH_ANIMS.includes(c.splashAnim)?c.splashAnim:'classic',
    bento:safeBento(c.bento),
    semester:safeSemester(c.semester),
    periods:periods.length?periods:undefined
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode:405, body:'Method Not Allowed' };
  if (!isSameOriginRequest(event)) return { statusCode: 403, body: JSON.stringify({ error: 'Недозволене походження запиту' }) };
  const JSONH = { 'Content-Type':'application/json', 'Cache-Control':'no-store' };
  try {
    const s=store();
    const ipBan=await enforceIpBan(s,event); if(ipBan)return{statusCode:403,body:JSON.stringify({error:'Цей IP-адрес заблоковано'})};
    const sess=await validateSession(s,extractToken(event),event); if(!sess)return{statusCode:401,body:JSON.stringify({error:'Сесія недійсна, увійди ще раз'})}; if(sess.banned)return{statusCode:403,body:JSON.stringify({error:'Акаунт заблоковано'})};
    if(String(event.body||'').length>900000)return{statusCode:413,body:JSON.stringify({error:'Дані розкладу завеликі'})};
    const body=JSON.parse(event.body||'{}');
    // v2 clients send only what changed ({sync:{v:2,items,del}}); older clients send the whole state.
    const syncMode=!!(body.sync&&typeof body.sync==='object'&&body.sync.v===2);
    const baseUpdatedAt=Number(body.baseUpdatedAt||0);
    const key=`schedule-data:${sess.userId}`;
    const current=await s.get(key,{type:'json',consistency:'strong'}).catch(()=>null);
    if(!syncMode&&current && baseUpdatedAt && Number(current.updatedAt||0)>baseUpdatedAt) return{statusCode:409,headers:JSONH,body:JSON.stringify({error:'Розклад було змінено на іншому пристрої. Онови дані та спробуй ще раз.',conflict:true,updatedAt:Number(current.updatedAt||0)})};

    // Build the record to store from the request and the CURRENT record (re-run on every optimistic-concurrency retry).
    const build=(existing)=>{
      let st,meta;
      if(syncMode){const m=SyncCore.mergeDeltaIntoRecord(existing||{},body.sync,Date.now());st=m.state;meta=m.meta;}
      else st={schedule:body.schedule,subjects:body.subjects,notes:body.notes,oneOffLessons:body.oneOffLessons,satRotation:body.satRotation,healthJournal:body.healthJournal,healthGoals:body.healthGoals,study:body.study,cfg:body.cfg};
      const safeSch=safeSchedule(st.schedule);
      if(!safeSch||!Array.isArray(st.subjects))return null;
      const newNotes=cleanNotes(st.notes);
      const safeSubjects=st.subjects.slice(0,500).filter(x=>x&&typeof x==='object'&&!Array.isArray(x)).map(x=>({id:cleanText(x.id,120),name:cleanText(x.name,300),teacher:cleanText(x.teacher,300),room:cleanText(x.room,100),link:safeUrl(x.link),gclass:safeUrl(x.gclass),color:/^#[0-9a-fA-F]{3,8}$/.test(String(x.color||''))?String(x.color):''}));
      const safeOneOff=(Array.isArray(st.oneOffLessons)?st.oneOffLessons:[]).slice(0,500).filter(x=>x&&typeof x==='object'&&!Array.isArray(x)).map(x=>({...safeSlot(x),date:/^\d{4}-\d{2}-\d{2}$/.test(String(x.date||''))?String(x.date):'',time:/^\d{2}:\d{2}$/.test(String(x.time||''))?String(x.time):'',duration:Math.min(1440,Math.max(15,Number(x.duration)||45))}));
      return {record:{schedule:safeSch,subjects:safeSubjects,notes:newNotes,oneOffLessons:safeOneOff,satRotation:safeSatRotation(st.satRotation),healthJournal:safeHealthJournal(st.healthJournal),healthGoals:safeHealthGoals(st.healthGoals),study:safeStudy(st.study),...safeCfg(st.cfg),...(meta?{sync:meta}:{})}};
    };
    const first=build(current);
    if(!first)return{statusCode:400,body:JSON.stringify({error:'Немає даних розкладу'})};
    const nr=first.record;

    // Data-loss protection: keep the previous version as a server backup before a save that would empty the user's data;
    // otherwise refresh the backup at most every 30 minutes while the data is healthy.
    const wasHealthy=isHealthy(current);
    const destructive=!!(wasHealthy&&((lessonCount(current.schedule)>0&&lessonCount(nr.schedule)===0)||((current.subjects||[]).length>0&&nr.subjects.length===0)||((current.notes||[]).length>=4&&nr.notes.length<(current.notes||[]).length/2)));
    const doBackup=!destructive&&isHealthy(nr)&&(Date.now()-Number((current&&current.lastBackupAt)||0)>30*60*1000);
    let seenUpdatedAt=0;
    const saved=await atomicUpdateJSON(key, current || {schedule:{},subjects:[],notes:[],oneOffLessons:[]}, existing=>{
      const nowCurrent=existing||{};
      seenUpdatedAt=Number(nowCurrent.updatedAt||0);
      if(!syncMode&&baseUpdatedAt && seenUpdatedAt>baseUpdatedAt){const err=new Error('SCHEDULE_CONFLICT');err.code='SCHEDULE_CONFLICT';throw err;}
      const b=build(nowCurrent); if(!b){const err=new Error('BAD_INPUT');err.code='BAD_INPUT';throw err;}
      return {...b.record,lastBackupAt:doBackup?Date.now():Number(nowCurrent.lastBackupAt||0),updatedAt:Date.now()};
    });

    try{
      if(destructive)await s.setJSON(`schedule-backup:${sess.userId}`,{...current,backedUpAt:Date.now(),backupReason:'before-destructive-save'});
      else if(doBackup)await s.setJSON(`schedule-backup:${sess.userId}`,{...saved.value,backedUpAt:Date.now(),backupReason:'periodic'});
    }catch(e){console.error('schedule backup failed',e&&e.name);}
    // Whole-note deletions are reconciled by the admin orphan cleanup. We do not
    // mutate file metadata here because a concurrent upload may be in flight.

    // needPull: the record already contained changes from another source (device, AI) that this client has not seen.
    return{statusCode:200,headers:JSONH,body:JSON.stringify({ok:true,updatedAt:saved.value.updatedAt,needPull:syncMode&&seenUpdatedAt>baseUpdatedAt,serverNow:Date.now()})};
  }catch(err){
    if(err.code==='SCHEDULE_CONFLICT')return{statusCode:409,headers:JSONH,body:JSON.stringify({error:'Розклад було змінено на іншому пристрої. Онови дані та спробуй ще раз.',conflict:true})};
    if(err.code==='BAD_INPUT')return{statusCode:400,headers:JSONH,body:JSON.stringify({error:'Немає даних розкладу'})};
    const requestId=String(event.headers?.['x-nf-request-id']||event.headers?.['X-Nf-Request-Id']||'').slice(0,80); console.error('save-schedule failed',{requestId,code:err?.code||'UNKNOWN',name:err?.name||'Error'}); return{statusCode:500,headers:JSONH,body:JSON.stringify({error:'Не вдалося зберегти розклад',requestId:requestId||undefined})};
  }
};

// Exposed for ts-test/sanitizer-test.js
exports._test={safeSchedule,safeSlot,safeStudy,safeSemester,scalarOnly,lessonCount,isHealthy};
