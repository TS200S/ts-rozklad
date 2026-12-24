/* ===== v1.3: types, combobox, command palette, soft render ===== */
(function(){
const $=id=>document.getElementById(id);
/* ---- extra lesson types ---- */
Object.assign(TYPE_LABELS,{exam:'Екзамен',credit:'Залік',consult:'Консультація',teachprac:'Педпрактика'});
Object.assign(TYPE_ICONS,{exam:'🎓',credit:'✅',consult:'🗨️',teachprac:'🏫'});
Object.assign(TYPE_ICON_NAMES,{exam:'cap',credit:'check',consult:'message',teachprac:'user'});
const ft=$('f-type');if(ft)ft.insertAdjacentHTML('beforeend','<option value="exam">🎓 Екзамен</option><option value="credit">✅ Залік</option><option value="consult">🗨️ Консультація</option><option value="teachprac">🏫 Педпрактика</option>');
/* ---- do not wipe forms on background sync ---- */
let pend=false;const busy=()=>{const a=document.activeElement;return !!(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.closest('.content,.overlay:not(.hidden)')&&!a.closest('.cbx'))};
window.softRender=function(){if(busy()){pend=true;return}pend=false;render()};
document.addEventListener('focusout',()=>setTimeout(()=>{if(pend&&!busy())softRender()},200));
/* ---- searchable select ---- */
function comboify(id){const sel=$(id);if(!sel||sel.dataset.cbx)return;sel.dataset.cbx=1;sel.style.display='none';
  const w=document.createElement('div');w.className='cbx';w.innerHTML='<input class="fi cbx-in" autocomplete="off" spellcheck="false" placeholder="Почни вводити назву…" aria-label="Пошук"><div class="cbx-list" role="listbox"></div>';sel.after(w);
  const inp=w.firstChild,list=w.lastChild;let items=[],act=-1,open=false;
  const label=()=>{const o=sel.options[sel.selectedIndex];return o?o.textContent:''};
  const build=q=>{const t=(q||'').trim().toLowerCase();items=[...sel.options].filter(o=>!t||o.textContent.toLowerCase().includes(t));act=items.length?0:-1;
    list.innerHTML=items.length?items.map((o,i)=>`<div class="cbx-o${o.value===sel.value?' sel':''}${i===act?' act':''}" data-v="${o.value}" role="option">${o.dataset.c?`<i style="background:${o.dataset.c}"></i>`:''}<span>${o.textContent}</span></div>`).join(''):'<div class="cbx-e">Нічого не знайдено</div>'};
  const show=()=>{open=true;build(inp.dataset.dirty?inp.value:'');w.classList.add('open')},hide=()=>{open=false;w.classList.remove('open');inp.value=label();delete inp.dataset.dirty};
  const pick=v=>{sel.value=v;sel.dispatchEvent(new Event('change',{bubbles:true}));hide();inp.blur()};
  const paintAct=()=>{[...list.children].forEach((c,i)=>c.classList.toggle('act',i===act));const a=list.children[act];if(a&&a.scrollIntoView)a.scrollIntoView({block:'nearest'})};
  inp.onfocus=()=>{inp.select();show()};inp.oninput=()=>{inp.dataset.dirty=1;build(inp.value);w.classList.add('open')};
  inp.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();act=Math.min(items.length-1,act+1);paintAct()}else if(e.key==='ArrowUp'){e.preventDefault();act=Math.max(0,act-1);paintAct()}else if(e.key==='Enter'){e.preventDefault();if(items[act])pick(items[act].value)}else if(e.key==='Escape'){e.stopPropagation();hide();inp.blur()}};
  list.onpointerdown=e=>{const o=e.target.closest('.cbx-o');if(o){e.preventDefault();pick(o.dataset.v)}};
  inp.onblur=()=>setTimeout(hide,120);
  w.refresh=()=>{inp.value=label()};w.refresh();sel._cbx=w}
window.comboRefresh=id=>{const s=$(id);if(s&&s._cbx)s._cbx.refresh()};
const _bs=window.buildSubjSel;window.buildSubjSel=function(sel){_bs.apply(this,arguments);const s=$('f-subj');[...s.options].forEach(o=>{const sj=subjects.find(x=>x.id===o.value);if(sj)o.dataset.c=sj.color});comboRefresh('f-subj')};
comboify('f-subj');
/* ---- command palette (Ctrl/Cmd + K) ---- */
const host=document.createElement('div');host.id='cmdk';host.className='cmdk';host.innerHTML='<div class="cmdk-box" role="dialog" aria-label="Пошук і команди"><input id="cmdk-in" placeholder="Знайти розділ, предмет, нотатку або запитати ІІ…" autocomplete="off" spellcheck="false"><div class="cmdk-list" id="cmdk-list"></div><div class="cmdk-foot"><span>↑↓ вибір</span><span>Enter виконати</span><span>Esc закрити</span></div></div>';document.body.appendChild(host);
let cs=[],ci=0;
function cmds(q){const t=q.trim().toLowerCase(),A=[];
  const tabs=[['today','Сьогодні'],['week','Тиждень'],['all','Всі пари'],['subjects','Предмети'],['calendar','Календар'],['lectures','Лекції'],['edit','Редактор розкладу'],['notes','Нотатки'],['health',"Здоров'я"],['help','Довідка'],['settings','Налаштування']];
  tabs.forEach(([k,n])=>A.push({g:'Розділи',t:n,k:'перейти розділ вкладка '+n,run:()=>switchTab(k)}));
  A.push({g:'Дії',t:'Нова нотатка',k:'додати нотатку дедлайн',run:()=>{switchTab('notes');openAddNote()}},
    {g:'Дії',t:'Нова пара',k:'додати пару розклад екзамен практика',run:()=>{switchTab('edit');openAddSlot(Math.min(todayIdx(),4))}},
    {g:'Дії',t:'Запустити таймер фокусу',k:'pomodoro помодоро таймер фокус',run:()=>{switchTab('today');setTimeout(()=>{if(!document.querySelector('.bt-pomo'))btAdd('pomo');pomoToggle()},60)}},
    {g:'Дії',t:'Налаштувати плитки на головній',k:'плитки віджети кастомізація',run:()=>{switchTab('today');setTimeout(toggleBentoEdit,60)}},
    {g:'Дії',t:'Відкрити ІІ-помічника',k:'ai ші ід помічник чат',run:()=>toggleAiChat()});
  [['blue','Синя'],['green','Зелена'],['purple','Фіолетова'],['orange','Помаранчева'],['white','Світла'],['cozy','Cozy']].forEach(([k,n])=>A.push({g:'Вигляд',t:'Тема: '+n,k:'тема колір вигляд '+n,run:()=>setTheme(k)}));
  subjects.forEach(s=>A.push({g:'Предмети',t:s.name,k:(s.teacher||'')+' предмет',sub:s.teacher||'',run:()=>switchTab('subjects')}));
  notes.filter(n=>!n.done).forEach(n=>A.push({g:'Нотатки',t:n.text.slice(0,70),k:'нотатка',run:()=>{switchTab('notes');openEditNote(n.id)}}));
  let r=t?A.filter(a=>(a.t+' '+a.k).toLowerCase().includes(t)).sort((a,b)=>(b.t.toLowerCase().startsWith(t)?1:0)-(a.t.toLowerCase().startsWith(t)?1:0)):A.filter(a=>a.g==='Розділи'||a.g==='Дії');
  if(t.length>1)r.push({g:'ІІ',t:'Запитати ІІ: «'+q.trim().slice(0,60)+'»',run:()=>{const p=$('ai-chat-panel');if(!p||!p.classList.contains('open'))toggleAiChat();setTimeout(()=>{const i=$('ai-chat-input');if(i){i.value=q.trim();sendAiChat()}},250)}});
  return r.slice(0,40)}
function draw(){const q=$('cmdk-in').value;cs=cmds(q);ci=Math.min(ci,Math.max(0,cs.length-1));let g='',h='';
  cs.forEach((c,i)=>{if(c.g!==g){g=c.g;h+=`<div class="cmdk-g">${g}</div>`}h+=`<div class="cmdk-i${i===ci?' on':''}" data-i="${i}"><span>${esc(c.t)}</span>${c.sub?`<small>${esc(c.sub)}</small>`:''}</div>`});
  $('cmdk-list').innerHTML=h||'<div class="cmdk-e">Нічого не знайдено</div>'}
window.openCmdk=function(){host.classList.add('open');$('cmdk-in').value='';ci=0;draw();setTimeout(()=>$('cmdk-in').focus(),30)};
window.closeCmdk=function(){host.classList.remove('open')};
function run(i){const c=cs[i];if(!c)return;closeCmdk();haptic();setTimeout(c.run,60)}
$('cmdk-in').oninput=()=>{ci=0;draw()};
$('cmdk-in').onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();ci=Math.min(cs.length-1,ci+1);draw();sc()}else if(e.key==='ArrowUp'){e.preventDefault();ci=Math.max(0,ci-1);draw();sc()}else if(e.key==='Enter'){e.preventDefault();run(ci)}};
const sc=()=>{const e=document.querySelector('.cmdk-i.on');if(e)e.scrollIntoView({block:'nearest'})};
$('cmdk-list').onclick=e=>{const i=e.target.closest('.cmdk-i');if(i)run(+i.dataset.i)};
$('cmdk-list').onmousemove=e=>{const i=e.target.closest('.cmdk-i');if(i&&+i.dataset.i!==ci){ci=+i.dataset.i;document.querySelectorAll('.cmdk-i').forEach((x,j)=>x.classList.toggle('on',j===ci))}};
host.onpointerdown=e=>{if(e.target===host)closeCmdk()};
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){if(localStorage.getItem('ts_authed')!=='1')return;e.preventDefault();host.classList.contains('open')?closeCmdk():openCmdk()}else if(e.key==='Escape'&&host.classList.contains('open'))closeCmdk()});
})();
