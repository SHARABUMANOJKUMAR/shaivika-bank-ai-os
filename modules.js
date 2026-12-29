/* Bank AI Operating System — flagship modules logic (pure, testable).
   Demo rules only. No real customer data, no core-banking connection. */
(function(root,factory){
  if(typeof module!=='undefined'&&module.exports) module.exports=factory();
  else root.BankModules=factory();
})(typeof self!=='undefined'?self:this,function(){
'use strict';

/* ---- KYC / loan document checker (checklist rules, demo) ---- */
const KYC_SETS={
  savings:{label:'Savings account',required:['aadhaar','pan','photo','address proof']},
  gold_loan:{label:'Gold loan',required:['aadhaar','pan','photo','gold ownership declaration']},
  home_loan:{label:'Home loan',required:['aadhaar','pan','photo','address proof','income proof','property documents','bank statement']},
  business_loan:{label:'Business loan',required:['aadhaar','pan','photo','address proof','gst','bank statement','itr']},
};
function checkDocuments(product,provided){
  const set=KYC_SETS[product]||KYC_SETS.savings;
  const have=new Set((provided||[]).map(s=>String(s).toLowerCase().trim()));
  const present=set.required.filter(r=>have.has(r));
  const missing=set.required.filter(r=>!have.has(r));
  return {product:set.label,present,missing,
    completeness:Math.round(present.length/set.required.length*100),
    ready:missing.length===0,
    note:missing.length? 'Collect missing documents before processing. Do not promise approval.'
                        : 'Document set complete for demo checklist. Final verification is by bank staff.'};
}

/* ---- Loan eligibility explainer (transparent arithmetic, not a sanction) ---- */
function loanEligibility({monthlyIncome=0,existingEmi=0,loanAmount=0,annualRate=0,years=0}={}){
  const r=annualRate/1200, n=years*12;
  const emi=(r>0&&n>0)? loanAmount*r*Math.pow(1+r,n)/(Math.pow(1+r,n)-1) : (n?loanAmount/n:0);
  const foir=monthlyIncome? (existingEmi+emi)/monthlyIncome*100 : 100;
  const band=foir<=40?'comfortable':foir<=55?'borderline':'high burden';
  return {emi:Math.round(emi),foir:Math.round(foir*10)/10,band,
    eligibleDemo:foir<=55&&monthlyIncome>0,
    note:'Demo calculation only (FOIR = total EMI / income). This is not a loan sanction or credit decision.'};
}

/* ---- Fraud / risk signals (explainable demo rules) ---- */
function fraudSignals(tx={}){
  const signals=[]; let score=0;
  const add=(points,text)=>{score+=points;signals.push({points,text});};
  if(tx.amount>=100000) add(25,'High-value transaction (₹1 lakh+)');
  else if(tx.amount>=50000) add(12,'Large transaction (₹50,000+)');
  if(tx.newBeneficiary) add(20,'New beneficiary added recently');
  if(tx.oddHour) add(15,'Transaction at unusual hour');
  if(tx.multipleAttempts>=3) add(20,'Multiple failed attempts before success');
  if(tx.deviceChanged) add(15,'Device changed for this transaction');
  if(tx.locationChanged) add(10,'Location differs from usual pattern');
  if(tx.otpSharedWarning) add(30,'Customer may have shared OTP / remote-access app suspected');
  score=Math.min(100,score);
  const level=score>=60?'high':score>=30?'medium':'low';
  return {score,level,signals,
    action:level==='high'?'Hold and verify with customer on recorded line before proceeding (demo workflow).'
          :level==='medium'?'Step-up verification recommended (demo workflow).'
          :'No strong demo risk signals.'};
}

/* ---- Customer support assistant (intent replies, document-first) ---- */
const SUPPORT=[
 {k:['balance'],a:'For balance, use the bank app / missed-call service / ATM. Staff must never ask for your PIN or OTP.'},
 {k:['otp','pin','password'],a:'Never share OTP, PIN or password with anyone — bank staff will never ask. If shared, block the account immediately.'},
 {k:['lost','card','stolen'],a:'Block the card immediately in the app or by calling the bank helpline, then visit the branch for a replacement.'},
 {k:['loan','emi'],a:'Loan/EMI answers must come from your sanction letter and the latest circular. Use Document AI above for fee/rate proof.'},
 {k:['kyc','document'],a:'KYC documents depend on the product. Use the KYC checker module for the exact checklist.'},
 {k:['timing','open','branch'],a:'Branch timing must be confirmed from the branch notice board / official circular — not guessed here.'},
 {k:['complaint','grievance'],a:'Register the complaint at the branch and take the complaint number. Escalation path is in the bank grievance policy document.'},
];
function supportReply(text){
  const t=String(text||'').toLowerCase();
  const hit=SUPPORT.find(s=>s.k.some(k=>t.includes(k)));
  return hit?{matched:true,answer:hit.a}
            :{matched:false,answer:'I do not have a verified answer for that. Please check the loaded circular in Document AI, or ask branch staff. I will not guess.'};
}

/* ---- Branch copilot: next-best-action from context ---- */
function copilotTips({docsLoaded=0,conflicts=0,missingDocs=0,riskLevel='low'}={}){
  const tips=[];
  if(!docsLoaded) tips.push('Load the latest circular before quoting any fee or date.');
  if(conflicts) tips.push('Conflict flagged: quote only the most recent dated circular and show the customer the source line.');
  if(missingDocs) tips.push('Collect '+missingDocs+' missing document(s) first; give the customer a written checklist.');
  if(riskLevel==='high') tips.push('High risk signals: pause, verify identity, involve branch manager.');
  if(!tips.length) tips.push('All clear in demo checks. Show source proof for every figure you quote.');
  return tips;
}

/* ---- Analytics from audit log ---- */
function analytics(log){
  const by={}; (log||[]).forEach(x=>{by[x.event]=(by[x.event]||0)+1;});
  const questions=(log||[]).filter(x=>x.event==='question');
  const notMentioned=questions.filter(x=>/not-mentioned/.test(x.detail)).length;
  const conflicts=questions.filter(x=>/conflict/.test(x.detail)).length;
  return {totalEvents:(log||[]).length,byEvent:by,questions:questions.length,
    notMentioned,conflicts,
    answeredRate:questions.length?Math.round((questions.length-notMentioned)/questions.length*100):0};
}

/* ---- Compliance checklist (pilot → production gates) ---- */
const COMPLIANCE=[
 {item:'No real customer data in pilot',status:'done-demo'},
 {item:'Documents processed in browser (MVP)',status:'done-demo'},
 {item:'Source-line proof for every answer',status:'done-demo'},
 {item:'Audit log (local, export in production)',status:'done-demo'},
 {item:'Bank-controlled hosting + login/roles',status:'production-gate'},
 {item:'Encryption at rest/in transit + backups',status:'production-gate'},
 {item:'VAPT / security audit',status:'production-gate'},
 {item:'ISO 27001 / SOC 2 readiness',status:'production-gate'},
 {item:'OCR for scanned documents (tested)',status:'production-gate'},
 {item:'Core-banking integration (only via bank-approved APIs)',status:'production-gate'},
];

return {KYC_SETS,checkDocuments,loanEligibility,fraudSignals,supportReply,copilotTips,analytics,COMPLIANCE};
});
