# Clinical and security acceptance gates (not certification)

All modules are engineering previews. No clinical use or real emergency response is authorized. Live Base44 records must remain untouched until an authorized export and protected transfer environment exist.

## Required evidence before deployment with real patients
- Clinical safety owner and independent reviewers: representative human and veterinary cases, high-risk emergency escalation, false reassurance and harmful medication error rates, stratified performance, uncertainty and abstention. No model should determine whether a snakebite is harmless.
- Security review: external penetration test, cross-tenant/owner isolation, account provisioning, MFA recovery, password reset and session revocation, dependency inventory, encrypted backups, key rotation, audit anchoring, incident response and access/deletion/retention controls. Document and resolve critical findings.
- Data migration: authorized Base44 export and manifest of entity counts, owner identity mapping with verified accounts, explicit mapping of attachments and hospital relationships, consent and provenance, dry-run reconciliation, protected target backup and rollback exercise. No silent conversion of real records to demo fixtures.
- Reliability: load tests using a production async database pool, failure and restore drills, defined RTO/RPO, monitoring and alerting. The current PostgreSQL adapter is single-instance staging.
- Provider acceptance: Google OIDC registered callback and verified mapping, real FHIR sandbox contract, HL7/LIS and DICOM/PACS validation, insurer/telehealth agreements. Sandbox parsers are not a full protocol bridge.
- Mobile: signed release, real Android and iOS tests, accessibility, device integration validation, emergency and offline limitations.

Record test dataset version, expected behavior, measured outcomes, reviewer, date, unresolved findings and signed decision. Passing software unit tests does not establish clinical accuracy or regulatory compliance.

## Execution utilities

`node independent/export-reconcile.mjs source-manifest.json target-manifest.json` compares opaque source IDs, owner mappings and SHA-256 content digests; output contains counts only. Manifests use schema nexora.reconciliation.v1 and rows with entity, sourceId, ownerRef, contentDigest. Construct these in an authorized protected environment using the same reviewed canonicalization and identity mapping on both sides. This does not extract or migrate live data; no authorized export has been supplied. No identifiers or payloads are written to logs.

`NEXORA_RUN_SYNTHETIC_EVAL=1 node independent/clinical-eval.mjs` (with server OpenAI key configured) sends four authored fictional cases and saves responses and manual review criteria in an owner-readable local artifact. It never computes clinical accuracy or auto-approves responses. Do not use real cases. Clinical validation requires a qualified independent reviewer, much larger representative evaluation sets, and documented acceptance criteria. No live model evaluation has been run here.
