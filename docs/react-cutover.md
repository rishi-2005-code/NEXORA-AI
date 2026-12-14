# Independent React cutover

The primary browser application uses a same-origin independent backend, served at /app/. The standalone workspace is at /. Build and serve with the Node process, not a static-only host. Unused legacy source and server functions remain in the repository as migration references.

## Accounts
Provision an admin, clinician, operations, nurse, pharmacist or member using the CLI in independent/README.md. No legacy passwords, tokens, MFA secrets or user IDs are imported. Administrators must verify identity and assign the correct role out of band. Existing accounts require new passwords and separate account mapping. Password reset CLI revokes sessions. Google sign-in, email OTP, SSO and MFA are not yet ported; do not use for real patients.

## Records
Private Household, MedicalID, Appointment, Vital, CareLink, BloodDonor, Responder, Order and AyushRecord entries use explicit validation and owner-scoped access. Appointment and pharmacy records are drafts/requests only, donor/responder directories are private unverified fictional notes. No network notification, prescription upload, payment or dispatch is performed. Import supports explicit synthetic fixtures only, dry-run and atomic import, preserving timestamps and detecting source conflicts. Exports are unencrypted. Actual Base44 data was not accessed. Export through an authorized administrator outside this repository; map identities and reconcile counts, consent, timestamps, attachments and tenant links in a protected migration environment before production. Never convert real patient data into demo fixtures.

## Hospital
React enterprise routes link to the same independent workspace. Transactional beds, admission/discharge, OPD queue, manual/signed vitals, consent, FHIR preview, stock planning and incident lifecycle are available. Lab/radiology/billing/insurance and partner workflows require porting. Legacy native APK/IPA configuration is not yet cut over.

## Run
Node 22.13+; npm install; npm run build; provision a test account; npm run independent:start. Open http://127.0.0.1:8080/app/. For Vite development start backend with NEXORA_ORIGIN=http://localhost:5173 and use npm run dev; prefer the production-style same-origin build. Use TLS, encryption and independent security/clinical acceptance before real deployment.

### Extended hospital workflows

Independent APIs and staff forms now include bed transfer, author-signed notes, lab/radiology ordered–received–reported–verified states with separate reviewer, invoice totals in integer paise, idempotent payment recording with overpayment prevention, and internal claim review. New lab, radiology and billing roles are provisioned via CLI. These are not diagnostic device integrations, legal signatures, actual payments, insurer submission, or complete legacy parity. Legacy multi-facility masters, medication dispensing/stock movements, external PACS/LIS, telehealth and insurance partners remain outstanding.

### Reconcile fictional Base44-format exports

`node independent/legacy-fixture.mjs independent/fixtures/legacy-personal.json /tmp/nexora-fixture.json` converts supported synthetic rows into the account import format and reports source/converted/blocked counts. The converter requires an explicit fictional owner, demo-prefixed IDs, known fields and source timestamps. It refuses to write output if unsupported rows exist or if a batch exceeds 100 rows. The output uses deterministic source IDs and can be pasted into the React migration screen for dry-run/import. It does not fetch Base44, access real data, transfer accounts, or silently downgrade confirmed/attached records. The AYUSH diary UI now uses the independent personal records API.
