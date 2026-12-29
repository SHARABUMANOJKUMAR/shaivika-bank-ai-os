import assert from 'node:assert';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const L=require('../logic.js'); const M=require('../modules.js');
let pass=0; const t=(name,fn)=>{fn();pass++;console.log('ok -',name);};
const docs=[
 {id:1,name:'Old circular',issued:L.extractIssueDate('Date: 10 January 2026'),text:'[Page 1]\nDate: 10 January 2026\n[Page 2]\nGold Loan | Rs 500 | Rs 5 lakh | 9.5% per annum\nKYC documents required: Aadhaar card, PAN card and one address proof.\nLast date to submit KYC documents is 31 March 2026.'},
 {id:2,name:'New circular',issued:L.extractIssueDate('Date: 15 June 2026'),text:'[Page 1]\nDate: 15 June 2026\n[Page 2]\nGold Loan | Rs 750 | Rs 5 lakh | 9.5% per annum'},
];
t('conflict flagged, latest fee in answer',()=>{const r=L.answerQuestion(docs,'What is the gold loan processing fee?');
  assert.equal(r.status,'conflict'); assert.match(r.answer,/750/); assert.match(r.conflictNote.join(' '),/500/);
  assert.ok(r.sources[0].page===2); assert.ok(r.confidence<=72);});
t('KYC answer with source',()=>{const r=L.answerQuestion(docs,'What KYC documents are required?');
  assert.match(r.answer,/Aadhaar/); assert.ok(r.sources.length);});
t('deadline extracted',()=>{const r=L.answerQuestion(docs,'What is the last date to submit KYC documents?');
  assert.match(r.answer,/31 March 2026/); assert.ok(r.dates.length);});
t('not mentioned honesty',()=>{const r=L.answerQuestion(docs,'Do you offer credit card cashback?');
  assert.equal(r.status,'not-mentioned'); assert.equal(r.confidence,0);});
t('scanned refused',()=>{assert.equal(L.assessTextQuality('[Page 1]',1).level,'unreadable');
  assert.equal(L.isImageFile('notice.jpg','image/jpeg'),true);});
t('issue date not deadline',()=>{const d=L.extractIssueDate('Last date: 31 March 2026\nDate: 10 January 2026');
  assert.equal(L.fmtDate(d),'10 Jan 2026');});
t('amounts lakh/percent',()=>{const a=L.amountsIn('Rs 5 lakh at 9.5%');assert.equal(a[0].value,500000);assert.equal(a[1].kind,'percent');});
t('key facts',()=>{const f=L.extractKeyFacts(docs);assert.ok(f.amounts.length>=2);assert.ok(f.dates.some(d=>d.deadline));});
t('kyc checker missing',()=>{const r=M.checkDocuments('gold_loan',['aadhaar','pan']);
  assert.equal(r.ready,false);assert.ok(r.missing.includes('photo'));});
t('kyc checker ready',()=>{assert.equal(M.checkDocuments('savings',['aadhaar','pan','photo','address proof']).ready,true);});
t('loan EMI/FOIR',()=>{const r=M.loanEligibility({monthlyIncome:60000,existingEmi:5000,loanAmount:500000,annualRate:9.5,years:5});
  assert.ok(r.emi>10000&&r.emi<11000);assert.ok(r.foir>20&&r.foir<30);});
t('fraud high',()=>{const r=M.fraudSignals({amount:150000,newBeneficiary:true,otpSharedWarning:true});
  assert.equal(r.level,'high');assert.ok(r.signals.length>=3);});
t('fraud low',()=>{assert.equal(M.fraudSignals({amount:500}).level,'low');});
t('support otp warning',()=>{assert.match(M.supportReply('someone asking my OTP').answer,/Never share/);});
t('support unknown honest',()=>{assert.equal(M.supportReply('zebra weather').matched,false);});
t('copilot tips',()=>{assert.ok(M.copilotTips({docsLoaded:0}).join(' ').includes('Load'));});
t('analytics',()=>{const a=M.analytics([{event:'question',detail:'x → answered'},{event:'question',detail:'y → not-mentioned'}]);
  assert.equal(a.questions,2);assert.equal(a.answeredRate,50);});
t('compliance gates honest',()=>{assert.ok(M.COMPLIANCE.some(c=>c.status==='production-gate'));});
console.log(`\n${pass} tests passed`);
