import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import firebaseConfig from "../../firebase-applet-config.json";

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error("The end-to-end tests need the Firebase emulators. Run them with `npm test`.");
}

// Point job scans at the stub career page instead of real companies.
const app = initializeApp({ projectId: firebaseConfig.projectId }, "seed");
await getFirestore(app, firebaseConfig.firestoreDatabaseId).collection("sources").doc("stub").set({
  name: "Stub Careers",
  atsType: "structured_data",
  careerPageUrl: `${process.env.STUB_URL}/careers`,
  enabled: true,
});

await deleteApp(app);
await import("../../server");
