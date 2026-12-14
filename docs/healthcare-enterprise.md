# NEXORA Healthcare Enterprise Suite

This branch adds a hospital-facing workspace foundation to the existing NEXORA consumer health companion. It is a software implementation milestone, not clinical validation, regulatory approval or a production hospital deployment.

## New application workspace

Open the Enterprise Dashboard from the NEXORA home screen or navigate to /enterprise. The dashboard verifies an active HospitalStaff membership on the server and scopes reads and writes to that membership's organization.

Implemented role profiles:
- hospital_admin: workforce, integration and governance administration
- clinician: patient registry, clinical review, evidence references, imaging metadata, clinical tasks, appointment requests and medication requests
- nurse: permitted patient registry access
- pharmacist: medication verification workflow
- operations: appointment scheduling, internal incident logging and care coordination
- analyst: aggregate operational metrics without patient-level record access

## Implemented modules

- Organization and hospital staff membership entities.
- Server-mediated, organization-scoped patient registry with MRN duplicate check.
- FHIR R4 Patient resource import/export utility with automated unit tests.
- Appointment request, confirmation and cancellation workflow; video appointment metadata creates a pending TelehealthSession record.
- Clinician-supervised AI review records with reviewer notes, approval, follow-up and rejection states.
- Human-entered AI quality-monitoring records, including model/version, use case, accepted/edited/rejected/unsafe outcome and reviewer notes.
- Patient consent register with consent purpose and withdrawal status.
- Administrator privacy-request register for access, export, correction, deletion and consent-withdrawal requests.
- Clinical evidence reference catalogue with pending-review status.
- Imaging study metadata worklist; not a DICOM viewer or diagnostic AI.
- Clinical follow-up, lab-review, referral and care-gap task registry.
- Internal emergency incident log; not emergency dispatch or notification.
- Medication request and pharmacist review workflow. A medication cannot be marked verified until both allergy and interaction check statuses are explicitly reviewed with no issue; the system does not perform these checks automatically.
- Integration inventory for ABDM/ABHA, EHR/FHIR, LIS, PACS, telehealth, pharmacy, wearable vendors and analytics.
- Device registry for wearables, pulse oximeters, blood pressure monitors, glucose meters and ECG devices.
- Aggregate population-health/operations indicators based on up to 250 of the most-recent patient records returned by the current list query; this is not a full population census.
- Patient consent register with withdrawal status and audit events.
- Administrator privacy-request register for access, export, correction, deletion and consent-withdrawal requests.
- Application activity log and CSV export for hospital administrators.
- Staff provisioning and activation/suspension UI.

## First deployment steps

1. Deploy the entity schemas under base44/entities and the HospitalWorkspace function using the project's normal Base44 publishing workflow.
2. Create an Organization record through trusted Base44 administration tools.
3. Provision the first HospitalStaff record through trusted administration tools using the verified authenticated user ID, the organization's actual ID, role hospital_admin and status active. There is intentionally no public self-service administrator bootstrap.
4. Configure entity-level access controls for every new entity. Deny unauthenticated access and arbitrary client-side reads/writes to clinical entities. Use the HospitalWorkspace server function for access-controlled reads and mutations.
5. Test with two separate organizations and accounts for every role. Confirm that an account belonging to one organization cannot read or mutate another organization's records.
6. Configure MFA/SSO, identity verification, encryption and backup, retention/deletion, tamper-resistant audit retention, key management, incident response and periodic access reviews before real patient data is used.

## Interoperability boundary

FHIR import/export currently supports a deliberately minimal Patient resource mapping only. It does not yet support encounters, conditions, observations, medication statements, diagnostic reports, document references, terminology services or a full clinical bundle.

ABDM/ABHA integration is not live. Production integration needs approved program participation, sandbox/production credentials, identity and consent workflows, HIP/HIU connectivity, formal profile mapping, partner testing and required conformance/certification.

LIS, PACS/DICOM, telehealth video, pharmacy fulfilment, drug-interaction databases, emergency dispatch and wearable-vendor cloud connectors are inventory and workflow foundations only. Configuration entries do not prove that a system is connected.

Never store tokens, API keys, private keys or passwords in IntegrationConnection records or source control. Use a secrets manager and backend-only connector functions.

## Clinical safety boundary

The dashboard creates a human review workflow and a manual AI quality-review log; it does not automatically ingest consumer AI chats, instrument live model calls or declare AI responses clinically correct. Quality records are entered by a clinician and are not an automated accuracy score. The clinician must independently check the original record, supporting evidence and clinical context before making a decision.

The existing AI triage and HealthReview functions need intended-use analysis, clinical validation, hazard management, performance and bias evaluation, human factors testing, model/version change control, post-deployment monitoring and regulatory review before any clinical decision-support or medical-device claims.

The pharmacy module records a pharmacist's explicit review state. It does not connect to a validated drug catalogue or perform allergy, contraindication or interaction checks. Do not treat a user-entered status as proof of a database check.

No automated fall detection, continuous monitoring, emergency-service dispatch, AI radiology interpretation, secure video media stream or predictive digital twin is enabled by this branch.

## Privacy and security boundary

The HospitalWorkspace function validates the authenticated user against active HospitalStaff membership and applies organization scoping to its queries and mutations. This is an application-level control, not a substitute for Base44 entity-level security. Clinical entities must be inaccessible from arbitrary browser-side SDK calls.

The consent register is an operational record; it is not a legally sufficient e-signature, verified patient identity process or ABDM consent artefact. The privacy-request queue records submitted requests but does not itself fulfil statutory access, export, correction or deletion obligations. The privacy-request queue tracks requests but does not itself fulfil access, export, correction or deletion obligations. Those actions need verified identity, workflow controls, statutory timing and documented completion.

The audit entity is application-level logging and is not inherently immutable or tamper-proof. Production deployments need an independently protected audit pipeline and retention controls.

Complete privacy impact assessment, patient notices, consent capture/withdrawal, lawful processing, subject access, correction/deletion, retention, breach response and applicable regulatory/legal review before production use.

## Localization and accessibility

The enterprise dashboard is responsive and uses accessible form labels and semantic controls. Full multilingual clinical content and speech workflows are not included yet; translations must be reviewed for medical accuracy by qualified people, and low-bandwidth behavior must be validated on target devices.

## Verification

Run npm test, npm run lint and npm run build. Then deploy the Base44 entities/function and perform authenticated integration and cross-tenant security tests with synthetic records only. Do not use real health information until controls are reviewed and approved.
