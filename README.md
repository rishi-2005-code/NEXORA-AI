# NEXORA AI

**Your AI health & lifeline companion, for humans and pets.**

NEXORA AI (LifeLine Dynamics) is a health companion app that brings AI-assisted consultation, emergency help, and everyday care tools into one mobile-friendly interface.

---

## Features

- **One Health Care Planner**: human and pet follow-up tasks, overdue/weekly summaries, completion history, account-scoped encrypted local snapshots and privacy-minimized calendar export. No LLM integration calls. User-entered schedules only; no automatic notifications or clinical recommendations.

- **Hospital Enterprise Workspace**: patient and staff operations, FHIR quality reporting, integration reliability history, clinician-entered AI governance metrics, audited patient-data export preparation and privacy request tracking ([enterprise guide](docs/healthcare-enterprise.md))
- **HIS Core**: multi-facility, OPD/IPD encounter registration, bed and admission/transfer/discharge workflows, signed clinical notes, lab specimen/result worklists, radiology report workflow, pharmacy inventory/dispensing, invoices, payments, insurance-claim tracking and a bounded hospital command centre ([HIS Core implementation notes](docs/healthcare-enterprise.md#hospital-information-system-core-his-core))

- **NEXORA Health Intelligence**: [six-feature workspace documentation](docs/health-intelligence.md), including graph, baseline, AI visit review, searchable memory, encrypted passport, and event analytics

- **AI Consult**: start a conversation with an AI health assistant
- **Pet Vet AI**: guidance for pet health questions
- **One Health Incident Timeline**: document shared household events with separate timestamped human/pet observations, audience-specific handoff exports, and importable local journal files
- **Appointments**: book and manage appointments
- **Video consult**: talk to a care provider remotely
- **Pharmacy**: medicine-related services
- **Watch**: wearable health monitoring, explicit Bluetooth heart-rate capture, source-labelled history, and separate human/pet reading summaries
- **SOS (102)**: one-tap emergency access
- **Nearby care**: find care providers close to you

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React + Vite |
| Charts | Recharts |
| Linting | ESLint |
| Android packaging | Capacitor |

---

## Independent backend (enterprise migration preview)

The new [independent workspace](independent/README.md) runs on Node 22 and SQLite without Base44, its SDK, or AI credits. It supports synthetic hospital operations, consent, signed device events, FHIR export and offline operational knowledge retrieval. Existing React features still use Base44 until migration parity is achieved. See [the 13-workstream migration plan](docs/independent-migration.md).

## Getting Started

### Prerequisites

1. Clone the repository: `git clone https://github.com/rishi-2005-code/NEXORA-AI.git`
2. Go into the project folder: `cd NEXORA-AI`
3. Install dependencies: `npm install`

### Configure the app

Create a `.env.local` file in the project root with the backend settings:

```
VITE_BASE44_APP_ID=your_app_id
VITE_BASE44_APP_BASE_URL=https://nexora.base44.app
```

The app needs these two values to connect to its backend. Without them it will open but load no data. The NEXORA rebrand preserves the existing Base44 hostname and mobile application identifiers for backend connectivity and signing/update compatibility. Change these only as part of a coordinated deployment migration.

### Run in development

```
npm run dev
```

Open the local URL that Vite prints.

### Production build

```
npm run build
```

The output goes to the `dist` folder.

### One Health Incident Timeline

Open the timeline from Home or Household. Enter an event title and optional shared context; add timestamped human and pet observations using aliases. Filter and review the combined timeline, then export a doctor or veterinarian text report. Each report omits the other category's observation details but includes shared context and the other category's count. Export a versioned JSON journal to resume later using Import journal file.

This feature does not send journal entries to the backend or an AI service, infer disease, or provide emergency alerts. The page session is temporary; exported files are unencrypted and should be stored and shared carefully. Shared context must not contain private details intended for only one audience. Times are displayed locally and exported in UTC.

The dependency-free unit tests for journal validation, ordering and report separation run with `npm test`. Browser downloads and mobile WebView behavior require integration testing.

### Watch history and tests

On the Watch screen, select Human or Pet collar, connect a compatible native Bluetooth LE heart-rate device, and choose **Save displayed reading** to store a snapshot in the existing Vital entity. Readings are not uploaded automatically. The history summary describes up to 30 recent saved records for the selected subject (latest, average and range of heart rate and SpO2; latest step reading; logged falls). It is not a medical assessment, continuous monitoring, or an emergency alert.

Run `npm test` (Node.js 22 recommended) to check the reading-validation and summary logic without a backend. Native Bluetooth and the authenticated Base44 save flow require device/integration testing.

---

## Build an Android APK (for demos and mock use)

The web app is wrapped in an Android shell using [Capacitor](https://capacitorjs.com). This produces a **debug APK** that installs directly on a phone.

### What you need

- Node.js (LTS), Git, and [Android Studio](https://developer.android.com/studio)
- A `.env.local` file (see above)

### Steps

1. Work in a folder **outside OneDrive** (for example `C:\dev\NEXORA-AI` on Windows). OneDrive and background Java processes can lock files and cause `EPERM` errors during `npx cap sync`.
2. Install and build the web app:

   ```
   npm install
   npm run build
   ```

3. Add Capacitor and the Android platform:

   ```
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap init NEXORA com.nexora.app --web-dir=dist
   npx cap add android
   npx cap sync android
   ```

4. Open the `android` folder in Android Studio and wait for the Gradle sync to finish. If the sync fails with a Java version error, choose **Use JVM 21**.
5. Build the APK: **Build → Generate App Bundles or APKs → Generate APKs**.
6. Find the file here:

   ```
   android/app/build/outputs/apk/debug/app-debug.apk
   ```

7. Copy it to your phone, allow installs from unknown sources, and install it.

### Login inside the Android app

Sign-in opens a web page and then redirects back to the app. Inside a Capacitor app the default address is `localhost`, which Chrome cannot reach, so the redirect fails with "This site can't be reached".

To avoid this, point the app at the live site in `capacitor.config.ts`:

```ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.nexora.app',
  appName: 'NEXORA',
  webDir: 'dist',
  server: {
    url: 'https://nexora.base44.app',
    androidScheme: 'https',
    allowNavigation: ['nexora.base44.app', 'app.base44.com', '*.base44.com', '*.base44.app']
  }
};

export default config;
```

Then run `npx cap sync android` and rebuild the APK. Uninstall any older version from the phone before installing the new one.

Notes:

- With `server.url` set, the app needs an internet connection and shows the **published** site.
- Use **email and password** sign-in. Google blocks its sign-in page inside embedded app windows, so Google login may not work in the APK.
- This APK is a debug build meant for demos. A Play Store release needs a signed release build.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Gradle sync times out downloading Gradle | Try a different network, or download the Gradle zip manually and set **Settings → Build Tools → Gradle → Distribution** to **Local installation** |
| `EPERM: operation not permitted, rmdir` during `npx cap sync` | Move the project out of OneDrive, end leftover `java.exe` processes, delete the `android` folder, and run `npx cap add android` again |
| Android Studio opens an old copy of the project | Use **File → Close Project**, then open the correct `android` folder |
| App opens to a blank screen | Make sure `index.html` and `assets` exist in `android/app/src/main/assets/public`, or use `server.url` |
| Login ends at `localhost` / "site can't be reached" | Use the `server.url` setup above |

---

## Links

- Capacitor docs: https://capacitorjs.com/docs
- Android Studio: https://developer.android.com/studio


## Healthcare enterprise workspace

NEXORA includes an optional hospital-facing workspace at `/enterprise`, with organization-scoped patient workflows, staff roles, appointment coordination, clinician review queues, pharmacy verification, integration/device registries, operational analytics and governance tools. See [Healthcare Enterprise Suite](docs/healthcare-enterprise.md) for the FHIR R4 exchange gateway, signed device ingestion, medication terminology/safety adapters, PACS metadata search, telehealth and dispatch adapter contracts, required backend secrets, and the deployment/security acceptance checklist. Several integrations still require partner credentials, external services and formal validation.

### OpenAI-only consultation migration

Human and pet consultation now link to the [independent chat](independent/README.md#openai-only-human-and-pet-chat) on this branch. Set the backend `OPENAI_API_KEY` and optional `OPENAI_MODEL`, plus the legacy frontend `VITE_NEXORA_INDEPENDENT_URL` to the independent HTTPS origin. No Base44 fallback for Consult. AYUSH, snakebite handoff and health review now also link to independent OpenAI modules on this branch. Synthetic-data preview only; not deployed by this change.

### React application independent cutover

Build with `npm install && npm run build`, start `npm run independent:start`, and open `/app/` on the independent server (port 8080 by default). Provision a synthetic account using the independent README. The React shell no longer uses the Base44 SDK or Vite plugin; personal records are owner-scoped and hospital operations use the independent workspace. Legacy native builds and some hospital/partner functions remain pending. See [cutover instructions](docs/react-cutover.md).

### Remaining migration staging

PostgreSQL staging, linked Google sign-in, authenticator OTP, Base44-free mobile launcher builds, FHIR capability probe and HL7/DICOM previews have been added. See [clinical and security acceptance gates](docs/clinical-acceptance.md). Real Base44 data, native release builds and partner/clinical acceptance are not completed.

### Advanced engineering workstreams

See [advanced-workstreams](docs/advanced-workstreams.md) for command-centre metrics, equipment trend screening, pharmacy batches, emergency drills, historical patient timelines, One Health, occupational records, wearable fixture provenance, organization editions, curated evidence, transcript review, audit checkpointing and interoperability preflight. These are synthetic staging capabilities, not complete production implementations.
