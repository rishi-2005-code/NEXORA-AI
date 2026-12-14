# Industrial roadmap: thirteen workstreams

This document maps the requested industrial review to the new independent preview and acceptance gates. Existing Base44 features are preserved; "partial" is not production completion.

| Workstream | Current delivery | Remaining acceptance work |
|---|---|---|
| 1. Critical foundations | Independent local API, sessions, atomic bed allocation | PostgreSQL, full React parity, independent identity/MFA, security and clinical audit |
| 2. AI | Offline operational evidence retrieval, optional loopback Ollama ordering and fallback; no diagnosis | Curated RAG, independent model adapters, evaluation, abstention, clinician-reviewed scribe, research-only digital twins |
| 3. Hospital automation | Bed occupancy, basic OPD queue and measured wait reporting, deterministic inventory estimates | Staff scheduling, ICU capacity, equipment maintenance, billing and claims migration |
| 4. IoT | Manual observations, consent, unit normalization and Ed25519 signed demo ingestion | Production device provisioning, native HealthKit/Health Connect, hardware validation and telemetry |
| 5. Emergency | Recorded/acknowledged/closed drill workflow | Verified delivery, cancellation, dispatch partner contracts and real-world safety validation |
| 6. One Health | Separate human/pet records and environmental incident category | Linked exposure timelines, vetted environmental feeds, veterinary and epidemiology validation |
| 7. Cybersecurity | scrypt, opaque sessions, origin enforcement, tenant/role checks and audit hashes | KMS, external immutable audit anchor, penetration test, SIEM, SSO, deletion/retention and recovery |
| 8. Base44 independence | Standalone HTTP service, browser workspace and transactional synthetic fixture import with zero Base44 runtime calls | Migrate every React route, data, authentication and partner integration; remove SDK/plugin only after parity |
| 9. Interoperability | Consent-gated illustrative FHIR export; legacy FHIR/PACS unchanged | Independent FHIR validation, HL7 v2, DICOM, terminology, ABDM/NHCX sandbox and partner approval |
| 10. Business | Organization scoping and workplace incident demo | Tenant provisioning, subscriptions, cost controls, role-sensitive occupational health, service agreements |
| 11. Repository quality | Independent tests, CI workflow, Dockerfile, migration docs | Lockfile for legacy npm, dependency scanning, SBOM, release signing, approved license, E2E tests |
| 12. Acceptance targets | Executable tests for several core invariants | Measure latency, load, restoration and uptime; clinical sensitivity and false-alarm targets with domain experts |
| 13. Roadmap | Reversible migration branch | Synthetic pilot, signed acceptance checklist, controlled cutover and rollback |

## Cutover rules

1. Inventory every Base44 entity, function, auth flow, upload and external integration. Define contracts and schema migrations. Never copy credentials or password hashes without a supported migration.
2. Migrate synthetic fixtures first. Reconcile counts, identities, timestamps, consent and clinical record relationships. Test all routes and role boundaries.
3. Use a documented migration window and encrypted, access-controlled export/import for authorized production data only after legal and security review. Reconcile every failed row; do not silently drop records.
4. Maintain a rollback plan and validate backup restoration in a separate environment. Do not simultaneously accept writes in two backends without a reconciliation strategy.
5. Remove SDK, plugin, Base44 media and deployment variables only when all required features work without Base44. Release only after signed clinical, operational and security acceptance.

Human/pet Consult migration: the legacy route now points to the separate independently authenticated OpenAI-only text chat. The old AiTriage handler is retired in code. Live configuration/deployment and clinical validation remain outstanding. Ayush, Snakebite and HealthReview still use legacy Base44 integrations.

AYUSH, snakebite and HealthReview AI endpoints now use the independent OpenAI gateway. The legacy endpoints are retired in code. AYUSH diary and snakebite facility/photo features have not been migrated; the health-intelligence local tools can exchange fictional review JSON manually. Legacy shell authentication is still Base44.

React cutover: independent cookie login, CLI password reset, private personal-record APIs and transactional fictional import are implemented. The active React build no longer needs Base44 SDK/plugin. The hospital workspace now includes transfer, note signing, lab/radiology states, invoice/payment ledger and claim review. Existing production exports, identity reconciliation, complete HIS parity, MFA/SSO, native packaging and production validation are outstanding.

## Pending-task implementation update

PostgreSQL staging runtime, authenticator TOTP, prelinked Google OIDC, independent mobile launcher builds, web manifest, FHIR capability probe, HL7 and DICOM metadata previews and security/clinical acceptance gates are added. No live Base44 export, actual partner exchange, signed app or clinical validation performed. See docs/postgres-cutover.md, docs/independent-auth.md, docs/mobile-independent.md and docs/clinical-acceptance.md.

Email/SMS delivery OTP and expanded hospital interoperability staging are implemented. Live provider credentials, actual message delivery, clinical exchange, ABDM/NHCX and production conformance remain external acceptance tasks.
