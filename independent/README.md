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
