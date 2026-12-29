(function(){
'use strict';
const M=window.BankModules, $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const auditKey='shaivika_bank_doc_audit_v1';
function audit(event,detail){try{const log=JSON.parse(localStorage.getItem(auditKey)||'[]');
  log.unshift({time:new Date().toISOString(),role:document.getElementById('role').value,event,detail});
  localStorage.setItem(auditKey,JSON.stringify(log.slice(0,100)));}catch(e){}}
let lastMissing=0,lastRisk='low';

function renderKycBoxes(){
  const set=M.KYC_SETS[$('kycProduct').value];
  $('kycBoxes').innerHTML=set.required.map(r=>
    `<label><input type="checkbox" class="kycDoc" value="${esc(r)}"> ${esc(r)}</label><br>`).join('');
}
$('kycProduct').onchange=renderKycBoxes; renderKycBoxes();
$('kycBtn').onclick=()=>{
  const provided=[...document.querySelectorAll('.kycDoc:checked')].map(x=>x.value);
  const r=M.checkDocuments($('kycProduct').value,provided); lastMissing=r.missing.length;
  audit('kyc-check',r.product+' '+r.completeness+'% missing:'+r.missing.join(','));
  $('kycOut').innerHTML=`<p class="ans">${esc(r.product)}: ${r.completeness}% complete ${r.ready?'— Ready':'— Incomplete'}</p>
    <p>Present: ${esc(r.present.join(', ')||'none')}<br>Missing: <strong>${esc(r.missing.join(', ')||'none')}</strong></p>
    <p class="muted">${esc(r.note)}</p>`;
};
$('loanBtn').onclick=()=>{
  const r=M.loanEligibility({monthlyIncome:+$('lnIncome').value,existingEmi:+$('lnEmi').value,
    loanAmount:+$('lnAmount').value,annualRate:+$('lnRate').value,years:+$('lnYears').value});
  audit('loan-explainer','EMI '+r.emi+' FOIR '+r.foir+'%');
  $('loanOut').innerHTML=`<p class="ans">EMI ≈ ₹${r.emi.toLocaleString('en-IN')} / month</p>
    <p>Total EMI burden (FOIR): <strong>${r.foir}%</strong> — ${esc(r.band)}</p><p class="muted">${esc(r.note)}</p>`;
};
$('fraudBtn').onclick=()=>{
  const r=M.fraudSignals({amount:+$('frAmount').value,newBeneficiary:$('frNew').checked,
    oddHour:$('frOdd').checked,deviceChanged:$('frDevice').checked,otpSharedWarning:$('frOtp').checked,
    multipleAttempts:+$('frAttempts').value});
  lastRisk=r.level; audit('fraud-score',r.level+' '+r.score);
  $('fraudOut').innerHTML=`<p class="ans">Risk: ${esc(r.level.toUpperCase())} · ${r.score}/100</p>
    <ul class="plain">${r.signals.map(s=>`<li>+${s.points} ${esc(s.text)}</li>`).join('')||'<li>No signals</li>'}</ul>
    <p>${esc(r.action)}</p>`;
};
function support(q){
  const r=M.supportReply(q); audit('support',q+' → '+(r.matched?'matched':'not-mentioned'));
  $('supOut').innerHTML=`<p class="ans">${esc(r.answer)}</p>`;
  if($('admVoice').checked && window.speechSynthesis){
    const u=new SpeechSynthesisUtterance(r.answer); u.lang=$('voiceLang').value; u.rate=0.95;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
}
$('supBtn').onclick=()=>support($('supQ').value);
document.querySelectorAll('.sup').forEach(b=>b.onclick=()=>{ $('supQ').value=b.textContent; support(b.textContent); });
$('voiceBtn').onclick=()=>{
  if(!$('admVoice').checked){ $('supOut').innerHTML='<p class="ans">Voice is disabled by admin control.</p>'; return; }
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ $('supOut').innerHTML='<p class="ans">Voice recognition is not available in this browser. Please type — Chrome on Android works best.</p>'; return; }
  const rec=new SR(); rec.lang=$('voiceLang').value; rec.interimResults=false;
  $('supOut').innerHTML='<p class="ans">Listening… speak now.</p>';
  rec.onresult=e=>{ const t=e.results[0][0].transcript; $('supQ').value=t; support(t); };
  rec.onerror=e=>{ $('supOut').innerHTML='<p class="ans">Voice error: '+esc(e.error)+'. Please type instead.</p>'; };
  rec.start();
};
$('copilotBtn').onclick=()=>{
  const docsLoaded=document.querySelectorAll('#docList li strong').length;
  const tips=M.copilotTips({docsLoaded,missingDocs:lastMissing,riskLevel:lastRisk});
  audit('copilot',tips.join(' | '));
  $('copilotOut').innerHTML='<ul class="plain">'+tips.map(t=>`<li>${esc(t)}</li>`).join('')+'</ul>';
};
$('analyticsBtn').onclick=()=>{
  let log=[]; try{log=JSON.parse(localStorage.getItem(auditKey)||'[]');}catch(e){}
  const a=M.analytics(log);
  $('analyticsOut').innerHTML=`<p class="ans">${a.questions} questions · ${a.answeredRate}% answered from documents</p>
   <p>Not-mentioned: ${a.notMentioned} · Conflicts flagged: ${a.conflicts} · Total audit events: ${a.totalEvents}</p>
   <p class="muted">${esc(Object.entries(a.byEvent).map(([k,v])=>k+': '+v).join(' · ')||'No activity yet — load sample and ask.')}</p>`;
};
$('compliance').innerHTML=M.COMPLIANCE.map(c=>
  `<li>${c.status==='done-demo'?'Done —':'Gate —'} ${esc(c.item)} <small class="muted">(${esc(c.status)})</small></li>`).join('');
$('admSample').onchange=e=>{ document.getElementById('loadSample').disabled=!e.target.checked; };
})();
