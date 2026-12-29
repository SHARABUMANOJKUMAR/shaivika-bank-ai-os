// Shaivika Bank AI OS — Firebase web configuration.
// This is intentionally NOT filled with another product's project.
// OTP + Firestore activate only after Manoj creates/selects a Firebase
// project for Bank AI and completes the console steps in README.md:
//   1) Authentication -> Sign-in method -> Phone: Enable
//   2) Authentication -> Settings -> Authorized domains:
//      add shaivika-bank-ai-os.vercel.app
//   3) Firestore Database: create (asia-south1 recommended)
//   4) Firestore -> Rules: paste firestore.rules and Publish
//   5) Project settings -> Your apps -> Web app: copy the web config
//      into the product's Firebase setup box (or replace null below).
// Never paste service-account/private keys anywhere in this app or chat.
// The Firebase *web* config identifies the project; access is controlled
// by Authentication + Firestore Security Rules.
window.BANK_FIREBASE_CONFIG = null;
