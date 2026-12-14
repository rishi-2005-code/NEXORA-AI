# NEXORA independent engineering preview

No Base44 account, SDK, API credits, Vite build, or third-party API is required to start this workspace. Node 22.13+ (SQLite API) is required. It is a separate migration entry point, not a full replacement for the existing React app. Use only synthetic aliases and test records. SQLite is not encrypted by this implementation.

From repository root:
```sh
export NEXORA_ORG=demo-hospital NEXORA_EMAIL=demo@example.test NEXORA_ROLE=admin
read -s NEXORA_PASSWORD
export NEXORA_PASSWORD
node independent/server.mjs create-user
unset NEXORA_PASSWORD
node independent/server.mjs
```
Open http://127.0.0.1:8080. Use a unique test password of at least 14 characters. For other staff roles, repeat provisioning with a distinct email and role. No public self-registration is offered. Run `node --test independent/core.test.mjs`. Local mode defaults to loopback; do not expose publicly. For containers, build with `docker build -t nexora-independent independent`; mount a protected data volume, provision a test account with the same mounted database, and set the exact browser origin via NEXORA_ORIGIN. Deploy only in an isolated test network.

Implemented: local staff sign-in, scrypt credentials, expiring opaque cookie sessions, origin checks, role-scoped workspaces, tenant-scoped queries, transactional admission/discharge and audit events, consent-gated manual measurements, glucose unit conversion, inventory planning, and local incident state transitions. No real ambulance request is made. Audit hashes detect some modifications but are not immutable or externally anchored. The consent register is a demo record, not proof of legally valid consent. No production SLA or clinical accuracy is asserted.

## Migration boundaries

- The original React routes and Base44 entities/functions remain intact for compatibility; no production data is copied.
- Replace SDK calls feature-by-feature with typed REST adapters after contract tests; move identity and MFA to an approved identity provider.
- Replace SQLite with PostgreSQL and migrations, tested row-level policies, unique constraints and managed encryption before live use. Keep transactional behavior.
- Complete partner integrations, evidence and model validation, secure key management, backups, retention, monitoring, threat review and real mobile tests before use with real patient data.
- Never connect the demo to operational emergency services.

## Additional independent integration previews

- Device ingestion: provision an Ed25519 public key in the administrator workspace, keep the private key on the simulated sender. POST the exact JSON body to /api/device/readings with x-nexora-timestamp (Unix seconds) and x-nexora-signature (hex Ed25519 signature of timestamp + "." + raw UTF-8 body). Body fields: deviceId, eventId, observedAt and readings array of type/value/unit. Requires recorded remote_monitoring consent. Events are idempotent per device; batches are atomic. Disable keys in the workspace. Do not connect clinical devices; transport security, durable key provisioning and physical validation are not supplied.
- FHIR preview: record data_exchange consent, choose a synthetic human patient and request a collection Bundle. Uses a limited illustrative Observation mapping, not validated FHIR conformance or ABDM. Review terminology mappings, especially glucose specimen/method, before real use.
- Operational knowledge search: works entirely offline using fixed engineering procedure records, abstains if no matching evidence, and displays only sourced records. Optionally set NEXORA_OLLAMA_MODEL to an installed local Ollama model; the optional provider can reorder existing records only and never receives the user query. Invalid provider output falls back to the local order. No medical RAG or clinical AI validation is claimed.

## Synthetic migration and OPD queues

The administrator UI can dry-run and import the fixture in fixtures/demo.json. Only the explicit synthetic schema, demo-prefixed identifiers and aliases, and known fields are accepted. Import is transactional and repeated identical source IDs are idempotent; changed source rows and conflicting labels require reconciliation. Reload the workspace after a successful import to show the new rows. This is not a Base44 production-data importer; never transform real patients into demo-prefixed aliases.

The OPD queue records waiting, in-service and completed states. The dashboard shows active counts and the median observed wait over the last 24 hours where samples exist. It is descriptive operations reporting, not clinical priority assignment or a prediction of an individual's waiting time.

Convenience commands: npm run independent:start, npm run independent:test. No npm install is necessary for those commands.

## OpenAI-only human and pet chat

Create an OpenAI project API key at https://platform.openai.com/api-keys and configure API billing. The API is billed separately from ChatGPT subscriptions. Use a server-side environment variable; never place the secret in VITE_ variables, browser code or GitHub commits.

```sh
read -s OPENAI_API_KEY
export OPENAI_API_KEY
export OPENAI_MODEL=chat-latest
npm run independent:start
```

Open http://127.0.0.1:8080/chat and sign in with your independent synthetic staff account (provision it using the instructions above). Choose human or pet mode. The server uses only https://api.openai.com/v1/responses for this chat and never falls back to Base44 or Ollama. OPENAI_MODEL is configurable for the model your API project can access. No key is required for the other independent workspace operations. The legacy React Consult route can link to this service via VITE_NEXORA_INDEPENDENT_URL (HTTPS in production, loopback HTTP in development). The legacy AiTriage function returns 410 when the updated function is deployed. No API key was supplied or live OpenAI call validated by CI.

The independent chat is text-only and explicitly limited to synthetic scenarios. History stays in page memory and up to eight previous messages are transmitted to OpenAI when the user consents. No NEXORA database chat persistence or file uploads; store:false is not a guarantee of zero provider retention. Separate independent authentication is required. Do not use for real patient data or clinical decisions; review applicable privacy agreements, data handling, clinical safety and platform policies before production. AYUSH, snakebite handoff and health review also use the independent OpenAI service; see below.

## Independent AYUSH, snakebite and health review

Visit /modules?mode=ayush, /modules?mode=snakebite or /modules?mode=review. The same server-side OPENAI_API_KEY and OPENAI_MODEL configuration applies. All endpoints require independent login, origin checks, consent, fictional data and share the chat request limits. No Base44 AI fallback.

- AYUSH: educational discussion across five traditions with evidence and safety cautions. The former Base44 diary has not been copied.
- Snakebite: fixed WHO-based emergency guidance is available before sign-in and without a model. OpenAI only extracts exact reported facts and missing fields for fictional handoffs; it does not identify species, estimate venom status, assign severity, or advise treatment. The old photo-identification and facility-list workflows are not migrated.
- Health review: three OpenAI calls summarize selected fictional notes, propose clinician questions and flag missing context. Graph mode checks every candidate quotation against the input and accepts only known categories. Review outputs validate record IDs, not clinical correctness. Download JSON and import into the existing Health Intelligence workspace with the same selected fictional records. That workspace retains local tools but its legacy shell authentication is still Base44; the independent /modules interface itself does not require Base44.

The retired legacy functions return HTTP 410 when deployed. No real records were migrated, no live API request tested and no clinical use authorized.

## Original React app cutover

Install frontend dependencies and build (`npm install`, `npm run build`), then start the independent server and open http://127.0.0.1:8080/app/. The React shell uses same-origin independent cookie auth and private record APIs. Create accounts with the CLI; reset via `node independent/server.mjs reset-password` with NEXORA_EMAIL and NEXORA_PASSWORD; this revokes all sessions. No Google OAuth, email OTP, or self-registration in this preview. The standalone workspace remains at /. Native packaging and legacy hospital functionality require additional migration. The original Base44 server files remain for reference, not invoked by the migrated frontend. No real data was imported. See docs/react-cutover.md.

Hospital extensions: bed transfer, draft/sign notes, lab and radiology worklists with separate verification, integer-paise invoices, recorded payments and internal claim review. See docs/react-cutover.md. The CLI accepts lab, radiology and billing roles. No external clinical, payment or insurance service is invoked.

Fictional legacy-export converter: `node independent/legacy-fixture.mjs independent/fixtures/legacy-personal.json /tmp/nexora-fixture.json`. Review the counts, then dry-run/import in `/app/migration`. Existing real Base44 exports require an authorized, protected migration and schema/identity reconciliation; this converter intentionally rejects live data.

## Remaining migration staging

See docs/postgres-cutover.md, docs/independent-auth.md, docs/mobile-independent.md and docs/clinical-acceptance.md. The FHIR capability probe requires NEXORA_FHIR_SANDBOX_URL and NEXORA_FHIR_SANDBOX_TOKEN; it makes a read-only metadata request to the configured HTTPS endpoint. HL7 ORU and DICOM JSON metadata previews are local parsers only. No real clinical exchange or patient data. Never commit provider secrets.

The root Dockerfile includes the built React app. See `compose.staging.yml` and docs/postgres-cutover.md for isolated local staging. The export reconciliation and synthetic clinical evaluation commands are described in docs/clinical-acceptance.md; neither transfers live records nor substitutes for clinical review.

Email/SMS member sign-in is now available through configured Resend/Twilio providers; see docs/independent-auth.md. The hospital integration inbox, FHIR sandbox transaction and DICOMweb QIDO lookup are described in docs/hospital-interoperability.md. Use synthetic test data only.
