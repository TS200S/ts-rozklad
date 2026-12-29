// Реєстрація, відновлення та зміна пароля від початку до кінця (підставні сховище й пошта)
const Module=require('module'),o=Module._load;const db=new Map();
const S={get:async k=>db.has(k)?JSON.parse(db.get(k)):null,getWithMetadata:async k=>db.has(k)?{data:JSON.parse(db.get(k)),etag:'1'}:null,setJSON:async(k,v)=>{db.set(k,JSON.stringify(v));return{modified:true}},set:async(k,v)=>{db.set(k,v);return{modified:true}},delete:async k=>db.delete(k),list:async()=>({blobs:[]})};
Module._load=function(r,...a){if(r==='@netlify/blobs')return{getStore:()=>S,connectLambda(){}};if(r==='web-push')return{};if(r==='nodemailer')return{createTransport:()=>({sendMail:async m=>{global.lastMail=m;return{}}})};return o.call(this,r,...a)};
process.env.GROQ_API_KEY='test';
global.fetch=async(u,opt)=>({ok:true,status:200,headers:{get:()=>null},json:async()=>({choices:[{message:{content:String(opt?.body).includes('prompt-guard')?'0.01':'Привіт!'},finish_reason:'stop'}],usage:{total_tokens:10}}),text:async()=>''});
const R=require('path').join(__dirname,'..','netlify','functions')+'/';
process.env.SMTP_HOST=process.env.SMTP_USER=process.env.SMTP_PASS=process.env.GMAIL_USER=process.env.GMAIL_APP_PASSWORD=process.env.BREVO_API_KEY=process.env.RESEND_API_KEY=process.env.MAIL_FROM='x@x.ua';
const ok=(n,c,x)=>{console.log(c?'PASS':'FAIL',n,c?'':x||'');if(!c)process.exitCode=1};
let ipN=0;const call=(fn,body,h={})=>require(R+fn).handler({httpMethod:'POST',headers:{host:'x.app',origin:'https://x.app','user-agent':'UA','x-nf-client-connection-ip':'10.0.0.'+(++ipN),...h},body:JSON.stringify(body)});
const code=()=>String(JSON.stringify(global.lastMail||'')).match(/(?<![\d#])\d{6}(?!\d)/)?.[0];
(async()=>{
let r=await call('register',{action:'request',username:'olena',nickname:'Олена',password:'qwerty123',confirmPassword:'qwerty123',email:'a@b.ua'});ok('register: weak rejected',r.statusCode===400,r.body);
r=await call('register',{action:'request',username:'olena',nickname:'Олена',password:'Kvitka7!osin',confirmPassword:'Kvitka7!osin',email:'a@b.ua'});ok('register: request',r.statusCode===200,r.body);
r=await call('register',{action:'verify',email:'a@b.ua',code:code(),deviceId:'d'});ok('register: verify',r.statusCode===200,r.body);
if(r.statusCode!==200)return;const sess=require(R+'lib/session');const u=JSON.parse(db.get('user:olena'));
const {token}=await sess.createSession(S,u.userId,'olena',{deviceId:'d',userAgent:'UA'});
const auth={'x-ts-device-id':'d',cookie:'__Host-ts_session='+token,authorization:'Bearer '+token};
r=await call('change-password',{currentPassword:'Kvitka7!osin',newPassword:'olena12345',confirmPassword:'olena12345'},auth);ok('change: weak rejected',r.statusCode===400,r.body);
r=await call('change-password',{currentPassword:'Kvitka7!osin',newPassword:'Zh9#kLm2pq',confirmPassword:'Zh9#kLm2pq'},auth);ok('change: accepted',r.statusCode===200,r.body);
for(const k of [...db.keys()])if(k.startsWith('email-c')||k.includes('email-send'))db.delete(k);
global.lastMail=null;r=await call('reset',{action:'request',email:'a@b.ua'});ok('reset: request',r.statusCode===200,r.body);ok('reset: mail sent',!!code());
r=await call('reset',{action:'confirm',email:'a@b.ua',code:code(),newPassword:'123456789'});ok('reset: weak rejected',r.statusCode===400,r.body);
r=await call('reset',{action:'confirm',email:'a@b.ua',code:code(),newPassword:'r4ndom-Mrii'});ok('reset: confirm',r.statusCode===200,r.body);
})();
