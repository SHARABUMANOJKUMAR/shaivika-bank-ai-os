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

### Activation status

Firebase project `shaivika-bank-ai-os` is connected in
`firebase-config.js`. Phone authentication is enabled,
`shaivika-bank-ai-os.vercel.app` is an authorized domain, Firestore is in
`asia-south1`, and the per-user rules in `firestore.rules` are published.
The project is on the Spark plan with no billing; the current SMS quota is
10 messages/day, so OTP testing should be sparing.

Phone test: open the live site, enter the mobile number, tap **Send OTP**,
enter the SMS code in the product, tap **Verify OTP & sign in**, then
**Save to Firestore**, reload, and **Load from Firestore**. Never share an
OTP in chat or paste a service-account/private key into the app.

Honest limits: fictional sample bank, no bank client yet, no core-banking
connection, no real customer data, OCR not yet implemented.

Tests: `node tests/test.mjs` (18 tests) and
`node tests/firebase.test.mjs` (8 mock OTP/Firestore tests).
