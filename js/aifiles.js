/* Текст із PDF і Word дістається тут, у браузері. Бібліотеки лежать у js/vendor і вантажаться лише коли потрібні. */
(function(){
const MAX=60000;
let mammothLoad;
async function pdf(file){
  const lib=await import('./vendor/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc='js/vendor/pdf.worker.min.mjs';
  const task=lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
  try{const doc=await task.promise;let out='';
    for(let i=1;i<=doc.numPages&&out.length<MAX;i++){const c=await(await doc.getPage(i)).getTextContent();out+=c.items.map(x=>x.str+(x.hasEOL?'\n':'')).join('')+'\n'}
    return out}finally{task.destroy()}}
async function docx(file){
  mammothLoad=mammothLoad||new Promise((res,rej)=>{const s=document.createElement('script');s.src='js/vendor/mammoth.browser.min.js';s.onload=res;s.onerror=()=>{mammothLoad=null;s.remove();rej(new Error('load'))};document.head.appendChild(s)});
  await mammothLoad;
  return (await window.mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value}
window.aiReadText=async function(f){
  if(aiIsText(f))return f.slice(0,MAX).text();
  const ext=(f.name.split('.').pop()||'').toLowerCase();
  if(ext!=='pdf'&&ext!=='docx')return '';
  try{const t=(await(ext==='pdf'?pdf(f):docx(f))).trim();
    if(!t)toast('⚠️ '+f.name+': у файлі немає тексту (можливо, це скан)');
    return t.slice(0,MAX)}
  catch(e){console.warn('file text',e);toast('⚠️ '+f.name+': не вдалося прочитати (пошкоджений або захищений паролем)');return ''}
};
})();
