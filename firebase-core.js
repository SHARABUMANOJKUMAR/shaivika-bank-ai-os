(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.BankFirebaseCore=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const REQUIRED=['apiKey','authDomain','projectId','appId'];
function validateConfig(c){
  if(!c||typeof c!=='object')return{ok:false,missing:REQUIRED.slice(),message:'Firebase web config is not set yet.'};
  const missing=REQUIRED.filter(k=>!String(c[k]||'').trim()||/REPLACE|YOUR_/i.test(String(c[k])));
  return{ok:!missing.length,missing,message:missing.length?'Firebase config missing: '+missing.join(', '):'Firebase config ready.'};
}
function normalizePhone(input){
  let s=String(input||'').replace(/[\s()-]/g,'');
  if(/^\+91[6-9]\d{9}$/.test(s))return{ok:true,phone:s};
  if(/^91[6-9]\d{9}$/.test(s))return{ok:true,phone:'+'+s};
  if(/^[6-9]\d{9}$/.test(s))return{ok:true,phone:'+91'+s};
  if(/^\+\d{8,15}$/.test(s))return{ok:true,phone:s};
  return{ok:false,message:'Enter a valid mobile number, for example 9876543210 or +919876543210.'};
}
function friendlyError(e){
  const code=(e&&e.code)||'';
  const map={
    'auth/invalid-phone-number':'That mobile number is not valid. Check it and try again.',
    'auth/missing-phone-number':'Enter your mobile number first.',
    'auth/invalid-verification-code':'That OTP is wrong. Check the SMS and enter the 6-digit code again.',
    'auth/code-expired':'That OTP expired. Tap Send OTP again for a new code.',
    'auth/too-many-requests':'Too many OTP attempts. Wait a few minutes, then try again.',
    'auth/quota-exceeded':'SMS quota for this Firebase project is finished. The project owner must check Firebase billing/quota.',
    'auth/operation-not-allowed':'Phone sign-in is not enabled for this Firebase project, or this domain is not authorised. Enable Phone in Firebase Authentication and add shaivika-bank-ai-os.vercel.app to Authorized domains.',
    'auth/captcha-check-failed':'reCAPTCHA check failed. Reload the page and try again.',
    'auth/network-request-failed':'Network problem. Check internet and try again.',
    'permission-denied':'Firestore rules denied this save/load. Deploy the included firestore.rules for this project.',
    'unavailable':'Firestore is temporarily unavailable/offline. Your work stays saved in this browser and can sync later.'
  };
  return map[code]||((e&&e.message)||'Something went wrong. Please try again.');
}
function cleanWorkspace(ws){
  ws=ws||{};
  const docs=Array.isArray(ws.documents)?ws.documents.slice(0,50).map(d=>({
    id:String(d.id||''),name:String(d.name||'Document').slice(0,200),
    text:String(d.text||'').slice(0,180000),issued:d.issued||null,quality:String(d.quality||'')
  })):[];
  const questions=Array.isArray(ws.questions)?ws.questions.slice(0,100):[];
  const audit=Array.isArray(ws.audit)?ws.audit.slice(0,100):[];
  return{documents:docs,questions,audit,analytics:ws.analytics||{},updatedAt:new Date().toISOString(),version:1};
}
/* Service with injected adapters so OTP/Firestore behaviour is unit-testable
   without a live Firebase project. Browser adapter lives in firebase.js. */
function createService(adapters){
  let confirmation=null,user=null;
  return{
    get user(){return user;},
    async sendOtp(phoneInput){
      const p=normalizePhone(phoneInput); if(!p.ok)throw new Error(p.message);
      confirmation=await adapters.signInWithPhoneNumber(p.phone);
      return{ok:true,phone:p.phone,message:'OTP sent by SMS. Enter it only in this product — never share it in chat.'};
    },
    async verifyOtp(code){
      if(!confirmation)throw new Error('Tap Send OTP first, then enter the code from SMS.');
      if(!/^\d{6}$/.test(String(code||'').trim()))throw new Error('Enter the 6-digit OTP from SMS.');
      const cred=await confirmation.confirm(String(code).trim());
      user=cred.user||cred; confirmation=null;
      return{ok:true,user:{uid:user.uid,phoneNumber:user.phoneNumber||null}};
    },
    async signOut(){await adapters.signOut();user=null;confirmation=null;return{ok:true};},
    setUser(u){user=u||null;},
    async saveWorkspace(ws){
      if(!user)throw new Error('Sign in with OTP first to save to Firestore. Local browser save is still active.');
      const clean=cleanWorkspace(ws);
      await adapters.saveWorkspace(user.uid,clean);
      return{ok:true,documents:clean.documents.length,updatedAt:clean.updatedAt};
    },
    async loadWorkspace(){
      if(!user)throw new Error('Sign in with OTP first to load from Firestore.');
      const data=await adapters.loadWorkspace(user.uid);
      return data?cleanWorkspace(data):null;
    }
  };
}
return{REQUIRED,validateConfig,normalizePhone,friendlyError,cleanWorkspace,createService};
});
