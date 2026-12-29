# Bank AI Operating System — Shaivika IT Technologies

Flagship pilot, live: https://shaivika-bank-ai-os.vercel.app

Modules: Document AI/RAG with source-line proof, table-row preservation,
conflict/freshness flagging, scanned/photo honest refusal, KYC/loan document
checker, loan EMI/FOIR explainer, fraud/risk signals demo, customer support
+ voice (en-IN/te-IN/hi-IN), branch copilot, compliance gates, analytics,
admin role/audit log, light/dark, phone responsive.

## Firebase phone OTP + Firestore

Implemented in `firebase.js` + `firebase-core.js`:

- Phone number → invisible reCAPTCHA → SMS OTP → verify → signed-in state.
- Firestore workspace at `users/{uid}/bankWorkspace/state` holding
  documents, questions, audit log and analytics for that user only.
- Auto-sync after document/question/audit changes (debounced), plus manual
  Save/Load buttons. Sign out supported.
- Local browser fallback always works when Firebase is not configured,
  offline, or signed out. Errors are shown plainly; OTP success is never
  faked.
- Security rules: `firestore.rules` (per-user only, everything else closed).

### One-time activation (project owner, in Firebase Console)

No suitable Bank AI Firebase project/config was available in the workspace
(existing configs belong to CampusRAG/KaizenQ, with their own authorised
domains and rules, so they were not reused). To activate live OTP:

1. Firebase Console → create/select the Bank AI project.
2. Authentication → Sign-in method → **Phone → Enable**.
   Note: Firebase phone auth may require the Blaze plan / SMS quota in
   some regions — check quota before promising OTP volume. Do not enable
   billing without Manoj's explicit approval.
3. Authentication → Settings → Authorized domains → add
   `shaivika-bank-ai-os.vercel.app`.
4. Firestore Database → Create database (`asia-south1` recommended).
5. Firestore → Rules → paste `firestore.rules` → Publish.
6. Project settings → Your apps → Web app → copy the web config JSON into
   the product's Firebase setup box (saved in that browser), or set
   `window.BANK_FIREBASE_CONFIG` in `firebase-config.js` and redeploy.
   Never paste a service-account/private key into the app or chat.
7. Test on phone: Send OTP → enter SMS code in product → Save to
   Firestore → reload → Load from Firestore.

Honest limits: fictional sample bank, no bank client yet, no core-banking
connection, no real customer data, OCR not yet implemented. Until step 6 is
done, the live site clearly shows “Firebase not connected yet” and runs in
local browser mode.

Tests: `node tests/test.mjs` (18 tests) and
`node tests/firebase.test.mjs` (8 mock OTP/Firestore tests).
