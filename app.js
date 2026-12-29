(function(){
'use strict';
const L=window.BankDocLogic;
let docs=[], seq=0;
const $=id=>document.getElementById(id);
const auditKey='shaivika_bank_doc_audit_v1';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function audit(event,detail){
  try{ const log=JSON.parse(localStorage.getItem(auditKey)||'[]');
    log.unshift({time:new Date().toISOString(),role:$('role').value,event,detail});
    localStorage.setItem(auditKey,JSON.stringify(log.slice(0,100))); }catch(e){}
  renderAudit(); if(window.BankFirebaseSync)window.BankFirebaseSync();
}
function renderAudit(){
  const isAdmin=$('role').value==='admin';
  $('auditWrap').hidden=!isAdmin; $('adminHint').hidden=isAdmin;
  if(!isAdmin) return;
  let log=[]; try{log=JSON.parse(localStorage.getItem(auditKey)||'[]');}catch(e){}
  $('audit').innerHTML=log.length?log.map(x=>`<li><strong>${esc(x.event)}</strong> · ${esc(x.role)} · ${new Date(x.time).toLocaleString('en-IN')}<br>${esc(x.detail)}</li>`).join('')
    :'<li class="muted">No activity yet.</li>';
}
function msg(t,cls){ const m=$('docMsg'); m.textContent=t; m.className='msg '+(cls||''); }

function addDoc(name,text,pageCount){
  const q=L.assessTextQuality(text,pageCount);
  if(q.level==='unreadable'){ msg('“'+name+'” refused: '+q.message,'err'); audit('document-refused',name+' — scanned/image-only, no OCR'); return false; }
  const doc={id:++seq,name:name||('Document '+seq),text,issued:L.extractIssueDate(text),quality:q.level};
  docs.push(doc);
  msg('Added “'+doc.name+'”'+(doc.issued?' · issued '+L.fmtDate(doc.issued):' · no issue date found')+(q.level==='low'?' · Warning: '+q.message:''),q.level==='low'?'':'ok');
  audit('document-added',doc.name+(doc.issued?' (issued '+L.fmtDate(doc.issued)+')':''));
  renderDocs(); return true;
}
function renderDocs(){
  $('docList').innerHTML=docs.length?docs.map(d=>
    `<li><strong>${esc(d.name)}</strong>${d.issued?'<br><small>Issued '+L.fmtDate(d.issued)+'</small>':''}
     <button class="btn ghost" data-remove="${d.id}" type="button">Remove</button></li>`).join('')
    :'<li class="muted">None yet — load the sample to try instantly.</li>';
  document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{
    const d=docs.find(x=>x.id==b.dataset.remove); docs=docs.filter(x=>x.id!=b.dataset.remove);
    audit('document-removed',d?d.name:''); renderDocs(); });
  const facts=L.extractKeyFacts(docs);
  $('keyFacts').innerHTML=docs.length?`<h3>Key amounts &amp; dates found</h3>
    <p class="muted">${facts.amounts.slice(0,8).map(a=>esc(a.value)).join(' · ')||'No amounts'}<br>
    ${facts.dates.slice(0,8).map(d=>esc(d.value)+(d.deadline?' (deadline)':'')).join(' · ')||'No dates'}</p>`:'';
}

/* PDF: rebuild visual rows from coordinates so fee-table rows stay intact. */
async function pdfToText(file){
  if(!window.pdfjsLib) throw new Error('PDF reader did not load (internet needed for the library). Paste the text instead.');
  pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
  let out='';
  for(let p=1;p<=pdf.numPages;p++){
    const page=await pdf.getPage(p); const tc=await page.getTextContent();
    const rows={};
    tc.items.forEach(it=>{ const y=Math.round(it.transform[5]/4)*4; (rows[y]=rows[y]||[]).push({x:it.transform[4],s:it.str}); });
    out+='\n[Page '+p+']\n'+Object.keys(rows).sort((a,b)=>b-a).map(y=>{
      const cells=rows[y].sort((a,b)=>a.x-b.x); let line='',lastX=null;
      cells.forEach(c=>{ if(lastX!==null && c.x-lastX>28) line+=' | '; else if(line) line+=' '; line+=c.s; lastX=c.x; });
      return line.trim(); }).filter(Boolean).join('\n');
  }
  return {text:out,pages:pdf.numPages};
}

$('file').addEventListener('change',async e=>{
  for(const f of e.target.files){
    try{
      if(L.isImageFile(f.name,f.type)){ msg('“'+f.name+'” is a photo/image. This pilot does not run OCR yet — upload a text PDF or paste the text. No guessing.','err'); audit('document-refused',f.name+' — image, no OCR'); continue; }
      if(/\.pdf$/i.test(f.name)){ const r=await pdfToText(f); addDoc(f.name,r.text,r.pages); }
      else addDoc(f.name,await f.text());
    }catch(err){ msg('Could not read “'+f.name+'”: '+err.message,'err'); }
  }
  e.target.value='';
});
$('drop').addEventListener('dragover',e=>e.preventDefault());
$('addPaste').onclick=()=>{
  const t=$('paste').value.trim(); if(!t){msg('Paste some circular text first.','err');return;}
  if(addDoc($('docName').value.trim()||'Pasted circular',t)){ $('paste').value=''; $('docName').value=''; }
};
$('loadSample').onclick=()=>{
  docs=[]; window.SAMPLE_DOCS.forEach(d=>addDoc(d.name,d.text));
  msg('Sample loaded: two fictional circulars with a fee conflict (Rs 500 old vs Rs 750 new). Ask the first sample question.','ok');
  document.getElementById('ask').scrollIntoView({behavior:'smooth'});
};
$('sampleQs').innerHTML=window.SAMPLE_QUESTIONS.map(q=>`<button class="chip" type="button">${esc(q)}</button>`).join('');
document.querySelectorAll('.chip').forEach(c=>c.onclick=()=>{ $('question').value=c.textContent; ask(); });

function ask(){
  const q=$('question').value.trim();
  const r=L.answerQuestion(docs,q);
  audit('question',q+' → '+r.status+(r.confidence?' ('+r.confidence+'%)':''));
  let html=`<p class="ans">${esc(r.answer)}</p>`;
  if(r.confidence) html+=`<span class="conf">Confidence ${r.confidence}%</span>`;
  if(r.amounts&&r.amounts.length) html+=`<span class="conf">Amounts: ${esc([...new Set(r.amounts)].join(', '))}</span>`;
  if(r.dates&&r.dates.length) html+=`<span class="conf">Dates: ${esc([...new Set(r.dates)].join(', '))}</span>`;
  (r.conflictNote||[]).forEach(n=>{ html+=`<div class="conflict">Warning: ${esc(n)}</div>`; });
  (r.sources||[]).forEach(s=>{
    html+=`<div class="source">“${esc(s.text)}”<small>Source: ${esc(s.docName)} · Page ${s.page}${s.issued?' · Issued '+esc(s.issued):''}${s.isTable?' · Table row':''} — verify the amount/date in its row and column before quoting.</small></div>`;
  });
  if(r.status==='not-mentioned') html+=`<p class="muted">Honest answer: the loaded documents do not cover this. No fee or date was invented.</p>`;
  $('answer').innerHTML=html;
}
$('askBtn').onclick=ask;
$('question').addEventListener('keydown',e=>{ if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)) ask(); });
$('role').onchange=()=>{ renderAudit(); audit('role-switch','Now viewing as '+$('role').value); };
$('clearAudit').onclick=()=>{ localStorage.removeItem(auditKey); renderAudit(); };
$('themeBtn').onclick=()=>{
  const dark=document.documentElement.dataset.theme!=='dark';
  document.documentElement.dataset.theme=dark?'dark':'light';
  $('themeBtn').textContent=dark?'Light':'Dark';
};
window.BankWorkspace={
  getDocuments:()=>docs.map(d=>({id:d.id,name:d.name,text:d.text,issued:d.issued,quality:d.quality})),
  setDocuments:(list)=>{docs=(list||[]).map((d,i)=>({id:d.id||('cloud-'+i),name:d.name||'Document',text:d.text||'',issued:d.issued||null,quality:d.quality||'high'}));seq=docs.length;renderDocs();},
  refreshAudit:renderAudit
};
renderDocs(); renderAudit();
})();
