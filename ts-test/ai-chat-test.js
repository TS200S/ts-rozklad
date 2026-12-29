// ІІ-функція з підставними сховищем і Groq
const Module=require('module'),o=Module._load;const db=new Map();
const S={get:async k=>db.has(k)?JSON.parse(db.get(k)):null,getWithMetadata:async k=>db.has(k)?{data:JSON.parse(db.get(k)),etag:'1'}:null,setJSON:async(k,v)=>{db.set(k,JSON.stringify(v));return{modified:true}},set:async(k,v)=>{db.set(k,v);return{modified:true}},delete:async k=>db.delete(k),list:async()=>({blobs:[]})};
Module._load=function(r,...a){if(r==='@netlify/blobs')return{getStore:()=>S,connectLambda(){}};if(r==='web-push'||r==='nodemailer')return{};return o.call(this,r,...a)};
process.env.GROQ_API_KEY='test';
global.fetch=async(u,opt)=>({ok:true,status:200,headers:{get:()=>null},json:async()=>({choices:[{message:{content:String(opt?.body).includes('prompt-guard')?'0.01':'Привіт!'},finish_reason:'stop'}],usage:{total_tokens:10}}),text:async()=>''});
const R=require('path').join(__dirname,'..','netlify','functions')+'/';
(async()=>{const M=require(R+'lib/session');db.set('user:u',JSON.stringify({userId:'1',username:'u',role:'user'}));
const {token}=await M.createSession(S,'1','u',{deviceId:'d',userAgent:'UA'});
const chat=require(R+'ai-chat');
for(const sem of [{},{start:'2026-09-01',holidays:'2026-12-20'},{breaks:[{f:'2026-12-01',t:'2027-01-10',n:'Зимові'}]}]){
 db.set('schedule:1',JSON.stringify({cfg:{semester:sem},schedule:{},subjs:[]}));
 const res=await chat.handler({httpMethod:'POST',headers:{host:'x.app',origin:'https://x.app','x-ts-device-id':'d','user-agent':'UA',cookie:'__Host-ts_session='+token,authorization:'Bearer '+token},body:JSON.stringify({action:'chat',messages:[{role:'user',content:'привіт'}],message:'привіт'})});
 console.log(res.statusCode===200?'PASS':'FAIL', 'ai-chat answers', res.statusCode); if(res.statusCode!==200)process.exitCode=1;}
})();
