# Fifteen-workstream acceptance checklist

Status is implementation scope, not regulatory approval. Every item has some code on this branch; full requirements remain open as listed.

| # | Workstream | Implemented in staging | Not complete |
|---|---|---|---|
| 1 | Infrastructure | Async PostgreSQL readiness pool, optional Redis rate limiting, protected Prometheus metrics, synthetic restore drill | Async transaction pooling, RabbitMQ/S3/Grafana/OTel, production recovery and load |
| 2 | Clinical AI | OpenAI curated source retrieval/selection, abstention and source ID checks, medication reconciliation | Broad clinical corpus, validated interaction DB, clinical evaluation |
| 3 | Command centre | Bed/queue counts, recent equipment and emergency drill metrics | Staffing/resource forecasting and full visualization |
| 4 | Digital twin | Consent-scoped historical vital timeline | Physiological simulation, research validation and longitudinal multi-source history |
| 5 | Native wearables | Signed fixture through actual device gateway, provenance, quality records and timeline | HealthKit, Health Connect, native BLE, watch hardware, offline sync |
| 6 | Emergency | Local drill state transitions, cancellation, acknowledgement and elapsed-window escalation | Actual notification delivery, push, location consent, automated dispatch |
| 7 | Scribe | OpenAI fictional transcript extraction with exact quote validation | Audio recording/transcription, clinician approval UI, EHR integration |
| 8 | Indian interoperability | ABDM document preflight, SMART discovery; existing FHIR/HL7/DICOM sandbox | Official profile validation, ABHA, ABDM/NHCX onboarding and authorized exchange |
| 9 | Cybersecurity | Signed audit checkpoints, prior MFA, Redis limits and vulnerability CI | Passkeys, RLS, KMS, external immutable audit, penetration test |
| 10 | Pharmacy | Batch expiry, stock duration, recall hold, medication list reconciliation | Demand models, cold chain, validated interactions and dispensing |
| 11 | Equipment | Trend anomaly screen with baseline and 3-sigma rule | Trained predictive model, remaining useful life, hardware calibration |
| 12 | One Health | Human/pet/environment exposure records | Live environmental feeds, research linking and validation |
| 13 | Occupational health | Fictional worker/site exposure incident records | Occupational examinations, privacy controls for real worker data, validated heat/fatigue models |
| 14 | SaaS | Organization edition/branch metadata and existing tenant-scoped auth | Tenant onboarding, subscriptions, metering, support and real billing |
| 15 | Reliability | Unit/integration, PostgreSQL, restore and Chromium workflows | Load testing, real devices, live partners, clinical benchmarking |

No real patient data, provider delivery, production deployment or clinical certification is claimed. Keep the PR in draft until acceptance.
