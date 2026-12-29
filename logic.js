/* Bank Document AI Assistant — pure logic (browser + Node tests).
   Answers ONLY from loaded documents. No guessing. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.BankDocLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STOP = new Set('the a an is are was were what when where which who whom how much many do does did can could should would i you he she it we they me my your our their this that these those of in on at to for from with by as and or if then than so such into about over under per please tell give show me'.split(' '));
  const SYN = { fee:['charge','charges','processing'], charge:['fee','charges'], charges:['fee','charge'], deadline:['date','last','due'], date:['deadline','last'], loan:['advance'], kyc:['identity','documents','document'], document:['documents','kyc'], documents:['document','kyc'], interest:['rate'], rate:['interest'], limit:['maximum','max'], maximum:['limit','max'], minimum:['min'], amount:['rs','rupees','inr'], documents_required:['kyc'] };

  function tokens(s){ return (String(s||'').toLowerCase().match(/[a-z0-9]+/g)||[]).filter(t=>t.length>1&&!STOP.has(t)); }
  function expand(q){ const t=tokens(q), out=new Set(t); t.forEach(x=>(SYN[x]||[]).forEach(y=>out.add(y))); return [...out]; }

  function parseDate(s){
    if(!s) return null;
    const months={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
    let m=String(s).match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    if(m) return new Date(+m[3],+m[2]-1,+m[1]);
    m=String(s).match(/(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})/i);
    if(m) return new Date(+m[3],months[m[2].toLowerCase()],+m[1]);
    m=String(s).match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})/i);
    if(m) return new Date(+m[3],months[m[1].toLowerCase()],+m[2]);
    return null;
  }
  function fmtDate(d){ return d? d.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):null; }

  /* Issue date = circular date, NOT a deadline. */
  function extractIssueDate(text){
    const lines=String(text||'').split(/\n/).slice(0,25);
    for(const line of lines){
      if(/deadline|last date|due|valid|effective from|submit by/i.test(line)) continue;
      if(/date|circular|issued|ref/i.test(line)){ const d=parseDate(line); if(d) return d; }
    }
    for(const line of lines){ if(!/deadline|last date|due/i.test(line)){ const d=parseDate(line); if(d) return d; } }
    return null;
  }

  /* Split document into lines keeping table rows intact. Page markers: [Page N] */
  function splitLines(doc){
    const out=[]; let page=1;
    String(doc.text||'').split(/\n/).forEach(raw=>{
      const line=raw.trim(); if(!line) return;
      const pm=line.match(/^\[?page\s+(\d+)\]?$/i); if(pm){ page=+pm[1]; return; }
      out.push({text:line, page, docId:doc.id, docName:doc.name, issued:doc.issued||null,
        isTable:/\|/.test(line)||/\t/.test(line)});
    });
    return out;
  }

  function amountsIn(s){
    const out=[]; const re=/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)\s*(lakh|lac|crore|cr)?|([\d,]+(?:\.\d+)?)\s*(lakh|lac|crore)\b|([\d]+(?:\.\d+)?)\s*%/gi;
    let m; while((m=re.exec(s))){
      if(m[5]!==undefined && m[5]!==null && m[1]===undefined && m[3]===undefined){ out.push({raw:m[0].trim(), value:parseFloat(m[5]), kind:'percent'}); continue; }
      let v=parseFloat(String(m[1]||m[3]).replace(/,/g,''));
      const unit=(m[2]||m[4]||'').toLowerCase();
      if(unit.startsWith('lakh')||unit==='lac') v*=100000;
      if(unit.startsWith('crore')||unit==='cr') v*=10000000;
      out.push({raw:m[0].trim(), value:v, kind:'money'});
    }
    return out;
  }
  function datesIn(s){
    const out=[]; const re=/(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{4})/gi;
    let m; while((m=re.exec(s))){ const d=parseDate(m[1]); if(d) out.push({raw:m[1], date:d}); }
    return out;
  }

  function scoreLine(line, qTokens, qRaw){
    const lt=new Set(tokens(line.text)); let score=0, hits=0;
    qTokens.forEach(t=>{ if(lt.has(t)){ score+=2; hits++; } else if(line.text.toLowerCase().includes(t)){ score+=1; hits++; } });
    if(/fee|charge|amount|limit|interest|rate/i.test(qRaw) && amountsIn(line.text).length) score+=3;
    if(/deadline|last date|when|date/i.test(qRaw) && datesIn(line.text).length) score+=3;
    if(line.isTable) score+=0.5;
    return {score,hits};
  }

  /* Conflict: same subject words, different money values, different documents. */
  function subjectKey(line){
    const t=tokens(line.text).filter(x=>!/^\d+$/.test(x)&&!['rs','inr','lakh','crore','per','annum','year','month'].includes(x));
    return t.slice(0,6).join(' ');
  }
  function detectConflicts(lines, qTokens){
    const byKey={};
    lines.forEach(l=>{
      const amts=amountsIn(l.text).filter(a=>a.kind==='money'); if(!amts.length) return;
      const lt=new Set(tokens(l.text));
      if(qTokens.length && !qTokens.some(t=>lt.has(t))) return;
      const key=subjectKey(l); (byKey[key]=byKey[key]||[]).push({line:l, amt:amts[0]});
    });
    const conflicts=[];
    Object.values(byKey).forEach(group=>{
      const vals=[...new Set(group.map(g=>g.amt.value))];
      const docs=[...new Set(group.map(g=>g.line.docId))];
      if(vals.length>1 && docs.length>1){
        const sorted=[...group].sort((a,b)=>((b.line.issued?+b.line.issued:0)-(a.line.issued?+a.line.issued:0)));
        conflicts.push({entries:group, latest:sorted[0],
          dated:group.every(g=>g.line.issued)});
      }
    });
    return conflicts;
  }

  function answerQuestion(docs, question){
    const q=String(question||'').trim();
    if(!docs.length) return {status:'no-docs', answer:'No document is loaded yet. Upload or paste a bank circular first, or load the sample demo.', sources:[], confidence:0};
    if(!q) return {status:'empty', answer:'Please type a question.', sources:[], confidence:0};
    const qTokens=expand(q);
    let lines=[]; docs.forEach(d=>{ lines=lines.concat(splitLines(d)); });
    const newestIssued=Math.max(...docs.map(d=>d.issued?+d.issued:0),0);
    const scored=lines.map(l=>{
      const s=scoreLine(l,qTokens,q);
      let score=s.score;
      if(l.issued && +l.issued===newestIssued && newestIssued>0) score+=1.5; // freshness priority
      return {line:l, score, hits:s.hits};
    }).filter(x=>x.hits>0).sort((a,b)=>b.score-a.score);

    if(!scored.length || scored[0].score<3 || scored[0].hits<2){
      return {status:'not-mentioned', confidence:0, sources:[],
        answer:'Not mentioned in the document. I will not guess — please check with the branch / issuing office, or upload the circular that covers this.'};
    }
    const conflicts=detectConflicts(lines,qTokens);
    const top=scored.slice(0,3);
    let answer, status='answered', confidence=Math.min(95, 55+top[0].score*5);
    const conflictNote=[];
    if(conflicts.length){
      status='conflict'; confidence=Math.min(confidence,72);
      conflicts.forEach(c=>{
        const parts=c.entries.map(e=>`${e.amt.raw} (${e.line.docName}${e.line.issued?', issued '+fmtDate(e.line.issued):''})`).join(' vs ');
        conflictNote.push(c.dated
          ? `Conflict found: ${parts}. Following the most recent dated document: ${c.latest.amt.raw}. The older value is shown above, not hidden.`
          : `Conflict found: ${parts}. No issue dates to decide — please verify with the issuing office before quoting a figure.`);
      });
    }
    answer=top[0].line.text;
    // Strip superseded amount mention is unnecessary: answer line is from latest via freshness boost; keep exact source line.
    const amounts=amountsIn(top.map(t=>t.line.text).join(' '));
    const dates=datesIn(top.map(t=>t.line.text).join(' '));
    return {status, answer, confidence:Math.round(confidence),
      sources:top.map(t=>({text:t.line.text, page:t.line.page, docName:t.line.docName,
        issued:t.line.issued?fmtDate(t.line.issued):null, isTable:t.line.isTable})),
      amounts:amounts.map(a=>a.raw), dates:dates.map(d=>fmtDate(d.date)),
      conflictNote};
  }

  /* Scanned / image honesty */
  function assessTextQuality(text, pageCount){
    const clean=String(text||'').replace(/\[?page\s+\d+\]?/gi,'').trim();
    const chars=clean.length, words=clean?clean.split(/\s+/).length:0;
    const perPage=pageCount? chars/pageCount : chars;
    if(chars<40||words<8) return {level:'unreadable', chars, words,
      message:'This looks like a scanned / image-only document. This pilot does not run OCR yet, so it will not guess. Please upload a text PDF or paste the text.'};
    if(perPage<250) return {level:'low', chars, words,
      message:'Low readable text (partly scanned?). Answers may be incomplete — verify every amount/date on the original page.'};
    return {level:'good', chars, words, message:'Readable text document.'};
  }
  function isImageFile(name,type){
    return /^image\//.test(type||'')||/\.(png|jpe?g|webp|bmp|tiff?)$/i.test(name||'');
  }

  function extractKeyFacts(docs){
    const amounts=[], dates=[];
    docs.forEach(d=>splitLines(d).forEach(l=>{
      amountsIn(l.text).forEach(a=>amounts.push({value:a.raw, docName:d.name, page:l.page, line:l.text}));
      datesIn(l.text).forEach(x=>dates.push({value:fmtDate(x.date), docName:d.name, page:l.page, line:l.text,
        deadline:/deadline|last date|due|submit|valid/i.test(l.text)}));
    }));
    return {amounts:amounts.slice(0,20), dates:dates.slice(0,20)};
  }

  return {tokens,expand,parseDate,fmtDate,extractIssueDate,splitLines,amountsIn,datesIn,
    detectConflicts,answerQuestion,assessTextQuality,isImageFile,extractKeyFacts};
});
