# NEXORA Healthcare Enterprise Suite

This workspace builds on the NEXORA consumer health companion with organization-scoped hospital workflows and a set of executable integration gateways. It is an engineering implementation, not clinical validation, regulatory approval, a certified ABDM integration or proof of a production hospital deployment.

## Implemented enterprise workspace

Open the workspace at \`/enterprise\`. Server functions resolve the authenticated account against an active \`HospitalStaff\` membership and apply organization scoping. Roles are hospital_admin, clinician, nurse, pharmacist, operations and analyst.

Implemented workflows include patient records, appointments, clinician review queues, staff provisioning, consent and privacy-request registers, clinical tasks, incident recording, audit events, medication review, device registration, analytics, evidence references and imaging metadata.

## Integration services now in code

### FHIR R4 / EHR exchange

\`HealthcareIntegration\` supports import of FHIR R4 Bundles containing Patient, Encounter, Observation, Condition, AllergyIntolerance, MedicationRequest, DiagnosticReport, ServiceRequest, DocumentReference, Procedure, Immunization, Device, CarePlan and CareTeam resources. Patient resources are mapped to the local MRN. Supported non-Patient resources are stored as AES-256-GCM encrypted JSON payloads, linked to the local patient when a Patient reference can be resolved.

A patient export returns a FHIR collection Bundle. EHR synchronization sends a FHIR transaction Bundle using PUT resource requests and requires an active patient `health_information_exchange` consent record. Before any FHIR import writes records, NEXORA runs a structural quality pass: duplicate resource identities, duplicate Bundle fullUrls and duplicate patient MRNs are hard errors; unresolved or missing Patient references and Bundle count mismatches are returned as warnings. The result includes resource counts and unresolved-reference counts. This is an import-consistency check, not a complete HL7 FHIR validator or terminology/profile conformance engine. This is a bounded R4 resource mapping and not a claim of complete profile, terminology or implementation-guide conformance. Validate every partner profile and transaction response in a sandbox before production exchange.

Configure an \`ehr_fhir\` IntegrationConnection with the FHIR base URL and a backend secret reference. Add the endpoint hostname to \`NEXORA_ALLOWED_INTEGRATION_HOSTS\`. If bearer authentication is needed, create a Base44 backend secret whose name begins \`NEXORA_INTEGRATION_\`, then save that variable name in the integration record. Never place the token itself in a database field, frontend variable or Git commit.

### Laboratory and imaging

LIS data can be exchanged through the FHIR resource path (for example, Observation and DiagnosticReport) when the LIS exposes compatible FHIR R4 APIs or a partner adapter. A full HL7 v2 interface engine, ORM/ORU transformation, code-set mapping and acknowledgement handling still require an LIS-specific adapter and test environment.

PACS supports a server-side DICOMweb QIDO-RS study search by the patient's MRN. The patient must have an active `care_delivery` consent record before the external query is sent. Register a \`pacs\` integration with a DICOMweb base endpoint and backend bearer-secret reference. This feature retrieves study metadata only; it does not retrieve pixel data, provide a DICOM viewer, interpret scans or replace a radiologist.

### Telehealth

A telehealth session is created only for a confirmed video appointment linked to a patient with an active telehealth consent record. The configured partner adapter must accept \`POST /v1/sessions\` with a JSON body containing \`external_reference\`, appointment date/time/specialty/provider, \`patient_reference\` and \`consent_reference\`. It must return \`session_id\` and an HTTPS \`join_url\`.

This is an adapter contract, not a built-in video service. The provider must supply secure short-lived join links, role-aware participant authorization, encryption in transit, session expiry, provider identity verification, privacy/retention settings and webhook lifecycle. Do not use a public meeting room or expose a join URL in logs or analytics.

### Medication terminology and safety

The RxNorm lookup calls the U.S. National Library of Medicine's approximate-term API and returns terminology candidates/RxCUIs only. NLM's former RxNav drug–drug interaction feature was discontinued on January 2, 2024; NEXORA does not call that retired service.

For an actual allergy / drug-interaction assessment, configure the \`pharmacy\` integration with a validated and licensed decision-support partner implementing \`POST /v1/medication-safety/check\`. The request contains the proposed medicine, reconciled medication list and known allergy list, without patient name or date of birth. The patient must have an active `care_delivery` consent record before the request is sent. The partner must return:
- \`provider\`, \`provider_version\`
- \`allergy_status\` and \`interaction_status\`, each \`clear\`, \`alert\` or \`indeterminate\`
- optional \`alerts[]\` with \`type\`, \`severity\`, \`summary\` and \`reference\`

Missing or invalid states are converted to \`indeterminate\`. Results are stored as a MedicationSafetyAssessment and never auto-verify a medication. A pharmacist must inspect the result, confirm patient-specific context and then complete the existing pharmacist workflow. A configured decision-support endpoint is a prerequisite; RxNorm name matching is not a substitute.

NLM data acknowledgement: “This product uses publicly available data from the U.S. National Library of Medicine (NLM), National Institutes of Health, Department of Health and Human Services; NLM is not responsible for the product and does not endorse or recommend this or any other product.”

### Wearable and remote-monitoring ingestion

The \`DeviceIngest\` Base44 function accepts signed server-to-server readings. Configure the Base44 backend secret \`NEXORA_DEVICE_INGEST_SECRET\` with at least 32 characters. Assign each DeviceConnection to a patient before accepting measurements.

The patient must have an active `remote_monitoring` consent record before the gateway accepts readings. The sender must POST JSON with:
- \`device_id\`
- \`external_event_id\` (stable, unique event identifier)
- \`observed_at\` (ISO-8601 timestamp)
- \`readings[]\` entries containing \`type\`, \`value\` and \`unit\`

Sign the exact raw request body with HMAC-SHA256 using the configured secret over \`<unix_timestamp_seconds>.<raw_body>\`. Send headers \`x-nexora-timestamp\` (Unix seconds) and \`x-nexora-signature: sha256=<lowercase hex digest>\`. Requests outside the five-minute replay window are rejected. Duplicate event/type pairs are ignored. Validated readings are linked to the assigned patient and device, with source provenance recorded. Supported types include heart rate, SpO2, steps, glucose, blood pressure and temperature with broad technical sanity bounds.

This gateway is not continuous clinical monitoring. Each device model still needs vendor authorization, identity binding, calibration/accuracy validation, consent, appropriate alert thresholds and clinical workflow validation. Readings are not diagnoses. Clinicians and nurses can review recent values in the enterprise Devices tab; no treatment thresholds, automatic alerts or predictive scoring are applied.

### Emergency dispatch

Operations staff can submit a dispatch request only after a visible human confirmation. The configured \`emergency_dispatch\` adapter receives \`POST /v1/dispatch\` with incident reference, type, patient label, location and notes. It must return a \`dispatch_reference\`. NEXORA records that the partner endpoint accepted the request; it cannot confirm ambulance availability, dispatch location or real-world response. Keep local emergency procedures and emergency-number guidance in force. Never represent a submitted HTTP request as an emergency service response.

### ABDM / ABHA

The repository supports configuring an ABDM integration entry, but does not yet implement live ABHA creation/verification, HIP/HIU consent-manager APIs, health-information transfer callbacks, ABHA-linked record discovery or ABDM conformance. These are not generic FHIR calls. NHA sandbox registration, API-specific authentication/encryption, participant registration, M1/M2/M3 workflows, partner testing and required certification must be completed before production access. See the official [ABDM HIP/HIU guidelines](https://abdm.gov.in/strapicms/uploads/HIP_HIU_Guidelines_f85df336ec.pdf) and [ABDM guidance for HMIS/LMIS](https://abdm.gov.in/strapicms/uploads/Guidance_Document_for_ABDM_Compliant_HMIS_LMIS_d066e52a6d.pdf).

## Backend configuration

Set these as Base44 backend secrets, not in source control:
- \`NEXORA_ALLOWED_INTEGRATION_HOSTS\`: comma-separated exact hostnames allowed for server-side partner calls.
- \`NEXORA_PHI_ENCRYPTION_KEY\`: Base64-encoded 32-byte AES-256 key used for imported FHIR resource payloads.
- \`NEXORA_DEVICE_INGEST_SECRET\`: high-entropy HMAC secret for the signed device gateway.
- \`NEXORA_INTEGRATION_...\`: one or more partner bearer tokens referenced by name in IntegrationConnection records.

Use separate credentials and endpoints per environment. Use a secret manager with access logging and rotation. The current AES-GCM format is versioned as v1; plan a controlled decrypt/re-encrypt migration before rotating the encryption key for stored ClinicalResource rows.

## Identity, tenant isolation, encryption and compliance

The repository already contains MFA login/management flows and social login entry points. Configure identity providers, SSO and any required organization-wide MFA policy in the Base44 application/authentication settings. HospitalStaff roles are an additional application authorization layer; they do not replace identity proofing, SSO policy, device trust or offboarding.

The new FHIR ClinicalResource payloads are application-encrypted with AES-256-GCM and tenant/resource context binding. This does not encrypt every pre-existing entity field. Configure and verify Base44 platform encryption at rest, transport security, database backups, key management and entity-level row access controls for every clinical entity. Do not allow arbitrary browser SDK reads/writes to clinical entities; route access through the authenticated server functions.

IntegrationHealthEvent stores the most recent health probes and partner-adapter call outcomes with HTTP status and elapsed milliseconds; the dashboard displays only the latest 100 events and does not claim an uptime SLA. AI governance rates summarize manually recorded clinician outcomes over the previous 30 days and up to 100 recent reviews; they are not model-accuracy or clinical-effectiveness metrics. AuditEvent is application-level logging, not an immutable audit vault. PrivacyRequest records workflow state, not legal fulfilment. Access/export requests can generate an audited, organization-scoped JSON package after an administrator moves the request to in_review. The package includes only the patient profile and linked records from the listed NEXORA entities, up to 250 newest rows per category; categories at the cap are marked as potentially truncated. Imported FHIR resources are decrypted only inside the authenticated server function. Session join URLs and unrelated account fields are excluded. Generating a package does not complete the request: an administrator must verify identity, deliver it through an approved secure channel, and record a substantive delivery note before completing the request. This is an operational aid, not an automatic statutory response or legal-compliance determination. PatientConsent is an operational register, not a verified digital signature or ABDM consent artefact. Complete privacy-impact assessment, applicable Indian data-protection and health-sector legal review, data-retention rules, breach response, access/correction/export/deletion procedures, penetration testing, disaster recovery and independent audit before real patient use. No repository commit can certify compliance.

## First deployment and acceptance test

1. Publish the new Base44 entities and functions using the project's Base44 CLI/publishing workflow.
2. Configure entity-level access controls and backend secrets. Add exact partner hostnames to the allowlist.
3. Provision an Organization and the first HospitalStaff administrator using trusted administration; do not add self-service admin escalation.
4. Test two organizations with separate users and synthetic records. Verify all read/write paths are tenant-isolated.
5. Run FHIR import/export against a sandbox and validate the transaction response and partner-specific profiles.
6. Verify the QIDO-RS response with a PACS test system, telehealth adapter contract with a test provider, medication-safety adapter with licensed test data, and dispatch adapter in a non-emergency test environment.
7. Verify HMAC rejection for altered payloads, stale timestamps, unassigned/paused devices and duplicate event identifiers.
8. Complete clinical safety, security, privacy and regulatory acceptance before connecting live patients or operational emergency services.

Run \`npm test\`, \`npm run lint\` and \`npm run build\`.
