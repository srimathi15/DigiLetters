# Draft v2 rules tests

Emulator only. Needs the Firebase emulator and @firebase/rules-unit-testing.
Copy `firestore.rules.v2.draft` to `firestore.rules` in a scratch folder with a
firebase.json (Firestore emulator on port 8182), then:

    npx firebase emulators:exec --only firestore --project demo-v2-rules "node v2.test.mjs"

The 32 checks passed on 11 Oct 2026. Production access-call limits were not exercised.
