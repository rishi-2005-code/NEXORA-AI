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

## Independent application (main branch)

The default branch now uses the independent Node.js backend, with SQLite for local synthetic testing and optional PostgreSQL for staging. The active React build uses the independent REST API and session authentication, without the former platform SDK or Vite plugin. The original health companion and hospital modules remain the project focus; some workflows are reduced or staged, not full production replacements. Historical source and documentation remain for migration reference.

### Run locally (fictional records only)

Requires Node.js 22.13+ and npm.

```sh
git clone https://github.com/rishi-2005-code/NEXORA-AI.git
cd NEXORA-AI
npm install
npm run build
```

Provision a synthetic account using the instructions in [independent/README.md](independent/README.md), then run:

```sh
npm run independent:start
```

Open http://127.0.0.1:8080/app/ for the React health companion, or http://127.0.0.1:8080/ for the hospital workspace. The backend must serve the application; a static-only deployment is insufficient. No legacy platform account is needed to start the independent preview.

Configure `OPENAI_API_KEY` and an accessible `OPENAI_MODEL` on the server for AI modules; never expose secrets in the frontend. Other independent workflows do not require an OpenAI key. See [independent authentication](docs/independent-auth.md), [PostgreSQL staging](docs/postgres-cutover.md), and [mobile launcher](docs/mobile-independent.md) for optional configuration.

### Verification and migration boundaries

Run `npm test`, `npm run independent:test`, and `npm run build`. GitHub Actions also exercises Chromium, PostgreSQL and security-preview checks. The pre-cutover main source is preserved in [backup/pre-independent-main-2026-12-14](https://github.com/rishi-2005-code/NEXORA-AI/tree/backup/pre-independent-main-2026-12-14). No live patient records or legacy credentials were transferred. Native device support, verified provider delivery, production feature parity and clinical/security acceptance remain outstanding. Do not use this preview with real patient information or rely on it for emergencies.

See [React cutover](docs/react-cutover.md), [migration plan](docs/independent-migration.md), and [acceptance checklist](docs/advanced-acceptance-checklist.md) for details. Some historical documents describe the legacy implementation and are not instructions for the current main branch.

### Android and iOS

The manual GitHub Actions build workflows package an independent staging launcher. Supply the independent HTTPS staging origin, not a legacy hostname. This is not a full native port; see [mobile staging instructions](docs/mobile-independent.md) for limitations and signing requirements.

## Links

- Capacitor docs: https://capacitorjs.com/docs
- Android Studio: https://developer.android.com/studio


## Healthcare enterprise workspace

NEXORA includes an optional hospital-facing workspace at `/enterprise`, with organization-scoped patient workflows, staff roles, appointment coordination, clinician review queues, pharmacy verification, integration/device registries, operational analytics and governance tools. See [Healthcare Enterprise Suite](docs/healthcare-enterprise.md) for the FHIR R4 exchange gateway, signed device ingestion, medication terminology/safety adapters, PACS metadata search, telehealth and dispatch adapter contracts, required backend secrets, and the deployment/security acceptance checklist. Several integrations still require partner credentials, external services and formal validation.

### OpenAI-only consultation migration

Human and pet consultation now link to the [independent chat](independent/README.md#openai-only-human-and-pet-chat) in the independent application. Set the server-side `OPENAI_API_KEY` and optional `OPENAI_MODEL`; use the same-origin independent application. No Base44 fallback for Consult. AYUSH, snakebite handoff and health review now also link to independent OpenAI modules on this branch. Synthetic-data preview only; not deployed by this change.

### React application independent cutover

Build with `npm install && npm run build`, start `npm run independent:start`, and open `/app/` on the independent server (port 8080 by default). Provision a synthetic account using the independent README. The React shell no longer uses the Base44 SDK or Vite plugin; personal records are owner-scoped and hospital operations use the independent workspace. Legacy native builds and some hospital/partner functions remain pending. See [cutover instructions](docs/react-cutover.md).

### Remaining migration staging

PostgreSQL staging, linked Google sign-in, authenticator OTP, Base44-free mobile launcher builds, FHIR capability probe and HL7/DICOM previews have been added. See [clinical and security acceptance gates](docs/clinical-acceptance.md). Real Base44 data, native release builds and partner/clinical acceptance are not completed.

### Advanced engineering workstreams

See [advanced-workstreams](docs/advanced-workstreams.md) for command-centre metrics, equipment trend screening, pharmacy batches, emergency drills, historical patient timelines, One Health, occupational records, wearable fixture provenance, organization editions, curated evidence, transcript review, audit checkpointing and interoperability preflight. These are synthetic staging capabilities, not complete production implementations.

### NEXORA 3.0 industrial intelligence

The staff-only `/industrial-workbench` provides fictional equipment telemetry, energy and microgrid simulations, maintenance trend analysis, cold-chain and traceability review, simulated hospital zones, robot paths and plant fault scenarios. It has no equipment control endpoints. See [industrial workstreams and acceptance boundaries](docs/industrial-3-workstreams.md).
