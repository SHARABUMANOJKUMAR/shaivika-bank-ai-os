/* Shaivika Bank AI OS — Firebase Phone OTP + Firestore (browser layer).
   Honest states: not-configured / ready / signed-in / error.
   Local browser workspace always keeps working as fallback. */
(function(){
'use strict';
const Core=window.BankFirebaseCore;
const $=id=>document.getElementById(id);
const CONFIG_KEY='shaivika_bank_firebase_config_v1';
let service=null, auth=null, db=null, verifier=null, sdk=null, syncTimer=null;

function status(text,cls){const el=$('fbStatus');if(el){el.textContent=text;el.className='msg '+(cls||'');}}
function storedConfig(){
  // Built-in production config wins so an old browser-saved setup cannot
  // keep the live product in a stale not-connected state.
  if(window.BANK_FIREBASE_CONFIG)return window.BANK_FIREBASE_CONFIG;
  try{const raw=localStorage.getItem(CONFIG_KEY);if(raw)return JSON.parse(raw);}catch(e){}
  return null;
}
function workspaceSnapshot(){
  const w=window.BankWorkspace||{};
  let audit=[];try{audit=JSON.parse(localStorage.getItem('shaivika_bank_doc_audit_v1')||'[]');}catch(e){}
  const questions=audit.filter(a=>a.event==='question').slice(0,100);
  return{documents:(w.getDocuments?w.getDocuments():[]),questions,audit,
    analytics:{totalEvents:audit.length,questions:questions.length}};
}
async function syncNow(manual){
  if(!service||!service.user){if(manual)status('Sign in with OTP first. Work is saved in this browser meanwhile.','err');return;}
  try{
    const r=await service.saveWorkspace(workspaceSnapshot());
    status('Saved to Firestore ✓ '+r.documents+' document(s) · '+new Date(r.updatedAt).toLocaleTimeString('en-IN'),'ok');
  }catch(e){status(Core.friendlyError(e)+' Local browser copy is safe.','err');}
}
function queueSync(){clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncNow(false),1500);}
window.BankFirebaseSync=queueSync;

async function loadFromCloud(){
  if(!service||!service.user){status('Sign in with OTP first to load your Firestore workspace.','err');return;}
  try{
    const data=await service.loadWorkspace();
    if(!data){status('No saved Firestore workspace yet for this number. Tap “Save to Firestore”.','');return;}
    if(window.BankWorkspace&&window.BankWorkspace.setDocuments)window.BankWorkspace.setDocuments(data.documents||[]);
    try{localStorage.setItem('shaivika_bank_doc_audit_v1',JSON.stringify(data.audit||[]));}catch(e){}
    if(window.BankWorkspace&&window.BankWorkspace.refreshAudit)window.BankWorkspace.refreshAudit();
    status('Loaded from Firestore ✓ '+(data.documents||[]).length+' document(s).','ok');
  }catch(e){status(Core.friendlyError(e),'err');}
}

function renderAuth(user){
  const signed=!!user;
  $('fbSignedOut').hidden=signed; $('fbSignedIn').hidden=!signed;
  if(signed)$('fbUser').textContent='Signed in: '+(user.phoneNumber||user.uid);
}
async function init(){
  const config=storedConfig();
  const check=Core.validateConfig(config);
  if(!check.ok){
    status('Firebase not connected yet. OTP/Firestore need the one-time Firebase project setup below. Local browser mode is active — nothing is faked.','err');
    $('fbSetup').hidden=false; renderAuth(null); return;
  }
  try{
    const [appMod,authMod,fsMod]=await Promise.all([
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
    ]);
    sdk={...appMod,...authMod,...fsMod};
    const app=sdk.initializeApp(config);
    auth=sdk.getAuth(app); auth.languageCode='en';
    db=sdk.getFirestore(app);
    service=Core.createService({
      signInWithPhoneNumber:async phone=>{
        if(!verifier)verifier=new sdk.RecaptchaVerifier(auth,'fbRecaptcha',{size:'invisible'});
        return sdk.signInWithPhoneNumber(auth,phone,verifier);
      },
      signOut:()=>sdk.signOut(auth),
      saveWorkspace:async(uid,data)=>sdk.setDoc(sdk.doc(db,'users',uid,'bankWorkspace','state'),data),
      loadWorkspace:async uid=>{
        const snap=await sdk.getDoc(sdk.doc(db,'users',uid,'bankWorkspace','state'));
        return snap.exists()?snap.data():null;
      }
    });
    sdk.onAuthStateChanged(auth,user=>{
      service.setUser(user); renderAuth(user);
      if(user){status('Signed in with phone OTP ✓ Firestore workspace ready.','ok');loadFromCloud();}
      else status('Firebase connected. Enter mobile number to receive OTP.','ok');
    });
    $('fbSetup').hidden=true;
  }catch(e){
    status('Firebase could not start: '+Core.friendlyError(e)+' Local browser mode is active.','err');
    $('fbSetup').hidden=false;
  }
}

$('fbSaveConfig').onclick=()=>{
  try{
    const parsed=JSON.parse($('fbConfigText').value);
    const check=Core.validateConfig(parsed);
    if(!check.ok){status(check.message,'err');return;}
    localStorage.setItem(CONFIG_KEY,JSON.stringify(parsed));
    status('Firebase web config saved in this browser. Reloading…','ok');
    setTimeout(()=>location.reload(),600);
  }catch(e){status('Paste the Firebase web config as JSON: {"apiKey":"…","authDomain":"…","projectId":"…","appId":"…"}','err');}
};
$('fbSendOtp').onclick=async()=>{
  if(!service){status('Firebase is not connected yet — complete setup below first.','err');return;}
  $('fbSendOtp').disabled=true; status('Sending OTP…','');
  try{const r=await service.sendOtp($('fbPhone').value);status(r.message,'ok');$('fbOtp').focus();}
  catch(e){status(Core.friendlyError(e),'err');if(verifier){try{verifier.clear();}catch(_){}verifier=null;}}
  $('fbSendOtp').disabled=false;
};
$('fbVerifyOtp').onclick=async()=>{
  if(!service){status('Firebase is not connected yet — complete setup below first.','err');return;}
  $('fbVerifyOtp').disabled=true;
  try{await service.verifyOtp($('fbOtp').value);$('fbOtp').value='';status('OTP verified ✓ Signed in.','ok');}
  catch(e){status(Core.friendlyError(e),'err');}
  $('fbVerifyOtp').disabled=false;
};
$('fbSignOut').onclick=async()=>{try{await service.signOut();status('Signed out. Local browser workspace remains.','ok');}catch(e){status(Core.friendlyError(e),'err');}};
$('fbSaveCloud').onclick=()=>syncNow(true);
$('fbLoadCloud').onclick=loadFromCloud;
init();
})();
