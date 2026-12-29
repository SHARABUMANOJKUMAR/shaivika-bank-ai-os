import assert from 'node:assert';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const F=require('../firebase-core.js');
let pass=0;const t=async(name,fn)=>{await fn();pass++;console.log('ok -',name);};

await t('config validation honest',()=>{
  assert.equal(F.validateConfig(null).ok,false);
  assert.equal(F.validateConfig({apiKey:'x',authDomain:'a',projectId:'p',appId:'1'}).ok,true);
  assert.equal(F.validateConfig({apiKey:'REPLACE',authDomain:'a',projectId:'p',appId:'1'}).ok,false);
});
await t('phone normalisation India',()=>{
  assert.equal(F.normalizePhone('98765 43210').phone,'+919876543210');
  assert.equal(F.normalizePhone('+91 9876543210').phone,'+919876543210');
  assert.equal(F.normalizePhone('123').ok,false);
});
await t('OTP send + verify success (mock)',async()=>{
  const svc=F.createService({
    signInWithPhoneNumber:async phone=>{assert.equal(phone,'+919876543210');
      return{confirm:async code=>{assert.equal(code,'123456');return{user:{uid:'u1',phoneNumber:phone}};}};},
    signOut:async()=>{},saveWorkspace:async()=>{},loadWorkspace:async()=>null});
  const sent=await svc.sendOtp('9876543210');assert.equal(sent.ok,true);
  const v=await svc.verifyOtp('123456');assert.equal(v.user.uid,'u1');
});
await t('OTP wrong code error friendly',async()=>{
  const svc=F.createService({
    signInWithPhoneNumber:async()=>({confirm:async()=>{const e=new Error('bad');e.code='auth/invalid-verification-code';throw e;}}),
    signOut:async()=>{},saveWorkspace:async()=>{},loadWorkspace:async()=>null});
  await svc.sendOtp('9876543210');
  await assert.rejects(()=>svc.verifyOtp('000000'),e=>F.friendlyError(e).includes('OTP is wrong'));
});
await t('OTP send provider-disabled guidance',async()=>{
  const svc=F.createService({
    signInWithPhoneNumber:async()=>{const e=new Error('no');e.code='auth/operation-not-allowed';throw e;},
    signOut:async()=>{},saveWorkspace:async()=>{},loadWorkspace:async()=>null});
  await assert.rejects(()=>svc.sendOtp('9876543210'),e=>F.friendlyError(e).includes('Authorized domains'));
});
await t('Firestore save/load per-user (mock)',async()=>{
  let store=null;
  const svc=F.createService({
    signInWithPhoneNumber:async()=>({confirm:async()=>({user:{uid:'u9',phoneNumber:'+919876543210'}})}),
    signOut:async()=>{},
    saveWorkspace:async(uid,data)=>{assert.equal(uid,'u9');store=data;},
    loadWorkspace:async uid=>{assert.equal(uid,'u9');return store;}});
  await svc.sendOtp('9876543210');await svc.verifyOtp('123456');
  const saved=await svc.saveWorkspace({documents:[{id:1,name:'Circular',text:'Gold Loan | Rs 750'}],
    questions:[{event:'question'}],audit:[{event:'question'}],analytics:{questions:1}});
  assert.equal(saved.documents,1);
  const loaded=await svc.loadWorkspace();
  assert.equal(loaded.documents[0].name,'Circular');assert.equal(loaded.version,1);
});
await t('signed-out save refuses, local fallback message',async()=>{
  const svc=F.createService({signInWithPhoneNumber:async()=>{},signOut:async()=>{},
    saveWorkspace:async()=>{throw new Error('should not run');},loadWorkspace:async()=>null});
  await assert.rejects(()=>svc.saveWorkspace({documents:[]}),/Local browser save/);
});
await t('Firestore permission error guidance',()=>{
  const e=new Error('denied');e.code='permission-denied';
  assert.match(F.friendlyError(e),/firestore\.rules/);
});
console.log(`\n${pass} firebase tests passed`);
