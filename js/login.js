/* ===== Екран входу за прототипом: крапкові клітинки коду, галочка, умови пароля ===== */
(function(){
const $=i=>document.getElementById(i);
const F=['01110100011001110101110011000101110','00100011000010000100001000010001110','01110100010000100110010001000011111','11110000010000101110000010000111110','00010001100101010010111110001000010','11111100001111000001000011000101110','00110010001000011110100011000101110','11111000010001000100010000100001000','01110100011000101110100011000101110','01110100011000101111000010001001100'];
const dot=(x,y,r,extra='')=>`<circle ${extra} cx="${x}" cy="${y}" r="${r}"/>`;
let GRID='';for(let r=0;r<7;r++)for(let c=0;c<5;c++)GRID+=dot(3+6*c,3+6*r,1.1);
function glyph(d,fresh){let s=`<svg viewBox="0 0 30 42" aria-hidden="true"><g fill="currentColor" opacity=".2">${GRID}</g>`;
  if(d!=null)for(let i=0;i<35;i++)if(F[d][i]==='1'){const row=Math.floor(i/5);s+=dot(3+6*(i%5),3+6*row,2.4,`class="lit${fresh?' in':''}" style="--d:${row*28}ms"`)}
  return s+'</svg>'}

/* ---- клітинки коду: справжнє поле прозоре й лежить зверху (працює вставка та автозаповнення) ---- */
const AUTO={'login2-code':'login2-submit-btn','reg-code':'reg2-submit-btn','account-email-code':'account-email-verify-btn','forgot-code':null};
const boxes={};
/* перемальовуємо лише клітинку, чия цифра змінилась: решта не блимає */
function draw(id){const b=boxes[id],v=b.input.value;
  [...b.cells.children].forEach((c,i)=>{const d=v[i]??'';if(c.dataset.d!==d){c.innerHTML=glyph(v[i],!!d);c.dataset.d=d}
    c.classList.toggle('on',document.activeElement===b.input&&i===Math.min(v.length,5))})}
Object.keys(AUTO).forEach(id=>{const input=$(id);if(!input)return;
  const wrap=document.createElement('div'),cells=document.createElement('div');wrap.className='lg-code';cells.className='lg-cells';cells.setAttribute('aria-hidden','true');
  cells.innerHTML='<div class="lg-cell"></div>'.repeat(6);input.before(wrap);wrap.append(cells,input);
  input.className='lg-real';input.removeAttribute('placeholder');input.autocomplete='one-time-code';input.setAttribute('aria-label','Код підтвердження, 6 цифр');
  boxes[id]={input,cells};
  input.addEventListener('input',()=>{input.value=input.value.replace(/\D/g,'').slice(0,6);cells.className='lg-cells';draw(id);
    const btn=AUTO[id]&&$(AUTO[id]);if(input.value.length===6&&btn&&!btn.disabled)btn.click()});
  input.addEventListener('focus',()=>draw(id));input.addEventListener('blur',()=>draw(id));draw(id)});
function resetCodes(){Object.keys(boxes).forEach(id=>{boxes[id].input.value='';boxes[id].input.disabled=false;boxes[id].cells.className='lg-cells';draw(id)})}

window.otpBad=id=>{const b=boxes[id];if(!b)return;b.cells.className='lg-cells';void b.cells.offsetWidth;b.cells.className='lg-cells bad';
  b.input.disabled=true;try{navigator.vibrate&&navigator.vibrate(60)}catch(e){}
  setTimeout(()=>{b.input.value='';b.input.disabled=false;b.cells.className='lg-cells';b.input.focus();draw(id)},800)};
window.otpOk=id=>new Promise(res=>{const b=boxes[id];if(!b)return res();b.input.blur();b.cells.className='lg-cells good';
  setTimeout(()=>{const host=b.input.closest('.lg-card,#email-setup-box'),o=document.createElement('div');o.className='lg-done';o.setAttribute('role','status');
    const pts=[[1,4],[2,5],[3,6],[4,5],[5,4],[6,3],[7,2],[8,1]];
    o.innerHTML=`<svg viewBox="0 0 60 48" aria-hidden="true">${pts.map((p,i)=>dot(3+6*p[0],3+6*p[1],2.4,`class="lit in" style="--d:${i*55}ms"`)).join('')}</svg><h1>Готово</h1><p class="lg-sub">${id==='account-email-code'?'Пошту підтверджено':'Відкриваємо застосунок…'}</p>`;
    host.appendChild(o);setTimeout(()=>{res();setTimeout(()=>o.remove(),150)},1400)},600)});

/* ---- перемикання кроків, як у прототипі: екрани лежать один на одному й перетікають ---- */
const ORDER=['login','login2','reg1','reg2','forgot1','forgot2'],card=document.querySelector('.lg-card'),tabs=card.querySelector('.lg-tabs');
const views=ORDER.map(n=>$('auth-view-'+n)),stack=document.createElement('div');stack.className='lg-views';views[0].before(stack);
views.forEach((el,i)=>{stack.appendChild(el);el.style.display='';el.classList.toggle('off',i>0);el.inert=i>0});
let cur='login';
const fit=()=>{const h=$('auth-view-'+cur).offsetHeight;if(h)stack.style.height=h+'px'};
const ro=new ResizeObserver(fit);views.forEach(el=>ro.observe(el));fit();
requestAnimationFrame(()=>requestAnimationFrame(()=>card.classList.add('ready')));
window.showAuthView=function(v){if(!ORDER.includes(v))return;resetCodes();const to=ORDER.indexOf(v);
  views.forEach((el,i)=>{el.classList.toggle('off',i!==to);el.classList.toggle('left',i<to);el.inert=i!==to});cur=v;fit();
  const reg=v==='reg1';tabs.classList.toggle('gone',!(v==='login'||reg));tabs.dataset.t=reg?'reg':'login';
  $('lg-t-login').setAttribute('aria-selected',!reg);$('lg-t-reg').setAttribute('aria-selected',reg);
  $('lock-screen').scrollTo({top:0,behavior:'smooth'})};
const step=window.showEmailSetupStep;window.showEmailSetupStep=function(){resetCodes();return step.apply(this,arguments)};
window.togglePassword=(id,btn)=>{const i=$(id),h=i.type==='password';i.type=h?'text':'password';btn.textContent=h?'Сховати':'Показати';btn.setAttribute('aria-label',h?'Сховати пароль':'Показати пароль')};

/* ---- умови пароля під час реєстрації (остаточно перевіряє сервер) ---- */
const ROWS=['01234567890','09876543210','abcdefghijklmnopqrstuvwxyz','qwertyuiop','asdfghjkl','zxcvbnm','йцукенгшщзхї','фівапролджє','ячсмитьбю'];
function simple(p){let t=p.toLowerCase().replace(/(.)\1{3,}/g,'');['password','passw0rd','пароль','iloveyou','admin','welcome'].forEach(w=>t=t.split(w).join(''));
  ROWS.forEach(row=>{for(let n=row.length;n>=4;n--)for(let i=0;i+n<=row.length;i++)t=t.split(row.slice(i,i+n)).join('')});return t.length<4}
const rp=$('reg-password');if(!rp)return;
const box=document.createElement('div');box.innerHTML='<div class="lg-meter" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b></div><ul class="lg-rules" aria-label="Умови пароля"></ul>';
rp.closest('.pass-wrap').after(box);
function check(){const p=rp.value,l=p.toLowerCase(),has=p.length>0;
  const own=[$('reg-username').value,$('reg-email').value.split('@')[0]].some(x=>{x=x.trim().toLowerCase();return x.length>=3&&l.includes(x)});
  const R=[['Щонайменше 8 символів',p.length>=8],['Є і літера, і цифра',/[a-zа-яіїєґ]/i.test(p)&&/\d/.test(p)],['Не складається з простих рядів (12345, qwerty, aaa)',has&&!simple(p)],['Не містить логін чи частину пошти',has&&!own]];
  const all=R.every(x=>x[1]),kinds=[/[a-zа-яіїєґ]/,/[A-ZА-ЯІЇЄҐ]/,/\d/,/[^a-zа-яіїєґ0-9]/i].filter(r=>r.test(p)).length;
  const seg=!has?0:!all?1:(p.length>=12&&kinds>=3)?4:(p.length>=10||kinds>=3)?3:2;
  box.querySelector('ul').innerHTML=R.map(x=>`<li class="${x[1]?'ok':''}">${x[0]}</li>`).join('');
  box.querySelectorAll('i').forEach((x,i)=>x.className=i<seg?'s'+seg:'');box.querySelector('b').textContent=['Введи пароль','Слабкий','Непоганий','Добрий','Надійний'][seg];return all}
['reg-password','reg-username','reg-email'].forEach(id=>$(id).addEventListener('input',check));check();
const send=window.submitRegisterRequest;window.submitRegisterRequest=function(){if(rp.value&&!check()){box.querySelector('ul').classList.add('tried');$('reg1-err').textContent='Пароль ще не відповідає умовам.';rp.focus();return}return send.apply(this,arguments)};
})();

/* плавна зміна дня в «Редакторі» та місяця в «Календарі» */
document.addEventListener('click',e=>{const t=e.target.closest('#tab-edit .edaybtn,#tab-calendar button[onclick*="cal" i]');
  if(!t||matchMedia('(prefers-reduced-motion:reduce)').matches)return;const tab=t.closest('[id^=tab-]');
  setTimeout(()=>tab.querySelectorAll('.ecard,.addbtn,.cal-grid,#cal-grid').forEach((x,i)=>x.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:420,delay:i*40,easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'})),0)},true);

/* ---- «Надіслати ще раз»: сервер приймає новий запит не раніше ніж через 60 с ---- */
(function(){
const $=i=>document.getElementById(i);
const R={login2:['login2-code','submitAuth','lock-err','login2-err'],reg2:['reg-code','submitRegisterRequest','reg1-err','reg2-err'],
  forgot2:['forgot-code','submitForgotRequest','forgot1-err','forgot2-err'],mail:['account-email-code','requestAccountEmail','account-email-err','account-email-verify-err']};
const B={};
function start(k){const x=B[k];if(!x)return;clearInterval(x.t);const end=Date.now()+60000;
  const tick=()=>{const left=Math.ceil((end-Date.now())/1000);x.b.disabled=left>0;x.b.textContent=left>0?`Надіслати ще раз через ${left} с`:'Надіслати код ще раз';if(left<=0)clearInterval(x.t)};
  x.t=setInterval(tick,500);tick()}
Object.entries(R).forEach(([k,[code,fn,from,to]])=>{const at=$(code)&&$(code).closest('.lg-code');if(!at)return;
  const b=document.createElement('button');b.type='button';b.className='lg-resend';B[k]={b};
  at.after(b);
  b.onclick=async()=>{b.disabled=true;b.textContent='Надсилаємо…';$(to).textContent='';await window[fn]();
    const err=$(from).textContent;if(err){$(to).textContent=err;start(k)}}});
const show=window.showAuthView;window.showAuthView=function(v){show.apply(this,arguments);if(B[v])start(v)};
const step=window.showEmailSetupStep;window.showEmailSetupStep=function(n){const r=step.apply(this,arguments);if(n===2)start('mail');return r};
})();
