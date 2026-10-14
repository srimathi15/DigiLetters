# Draft v2 rules tests

Emulator only. Uses the local dev dependencies installed in this directory (`@firebase/rules-unit-testing`, `firebase`, and `firebase-tools`), Temurin Java 21, and `firebase.json` (Firestore emulator on port 8182).

To run:

    $env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot"; $env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
    npx firebase emulators:exec --only firestore --project demo-v2-rules "node v2.test.mjs"

57 checks passed on 14 Oct 2026. Tests cover allowed/denied v1 and v2 letters, photo-only, voice-only, mixed-media, 7 MB declared boundary (7,000,000 allowed vs 7,000,001 denied), maximum 80 chunk batches exercising getAfter, 900 KB chunk bounds, MIME restrictions, access controls, and 30-day expiry.
