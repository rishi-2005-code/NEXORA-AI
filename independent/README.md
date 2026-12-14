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
