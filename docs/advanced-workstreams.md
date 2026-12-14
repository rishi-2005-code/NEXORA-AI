# Advanced workstreams — synthetic staging

The independent hospital workspace includes a command centre and advanced record forms. All data must be fictional. Use DEMO identifiers and a distinct DEMO reference for each record. Example data JSON per kind:

- equipment: {"asset":"DEMO-PUMP","metric":"vibration","unit":"mm/s","samples":[10,10,10,20,20,20]}
- pharmacy_batch: {"sku":"DEMO-SKU","batch":"DEMO-BATCH","expiry":"2027-12-31","quantity":100,"dailyUse":5,"recall":false}
- exposure: {"site":"DEMO-SITE","date":"2026-12-01","pm25":30,"temperatureC":32,"humidity":60,"subject":"environment"}
- occupational: {"site":"DEMO-SITE","worker":"DEMO-WORKER","date":"2026-12-01","category":"fictional heat exposure review"}
- emergency_drill: {"site":"DEMO-SITE"}
- organization: {"name":"DEMO-HOSPITAL","edition":"enterprise","branch":"DEMO-BRANCH"}
- wearable: {"patientId":"local synthetic patient UUID","source":"healthkit_fixture","date":"2026-12-01","quality":0.9,"samples":10}

Equipment statistics are an illustrative anomaly screen, not validated predictive maintenance or RUL. Pharmacy estimates are deterministic, not dispensing decisions. Emergency drills are local only, no delivery or dispatch. Organization records do not create tenants or subscriptions. Wearable records are fixture provenance only, not native synchronization. Exposure and occupational records are descriptive only. Digital twin is historical visualization, not a physiological simulation. Command centre counts current beds/queues and up to 100 recent advanced records. No staff optimization or live clinical use.

The evidence preview retrieves from three curated educational sources, uses OpenAI to select IDs, and displays fixed cited summaries. Unmatched topics abstain. The scribe extracts source-checked quotes from a supplied fictional transcript; audio recording/transcription and automatic EHR write are not implemented. Medication reconciliation compares exact normalized names, not validated interaction screening. Explicit consent and role checks apply.

Prometheus-compatible status-class metrics at /metrics require a server-only bearer token of at least 32 characters. /readyz uses an async PostgreSQL pool when configured; the transactional write path still uses the single-instance synchronous adapter. Admin audit checkpoints use a separate HMAC key; export to external append-only storage, which is not supplied. ABDM structural preflight uses profile declarations and local references; it is not a FHIR validator. SMART discovery does not perform authorization. Reference: https://www.nrces.in/ndhm/fhir/r4/profiles.html and https://hl7.org/fhir/smart-app-launch/conformance.html.

Optional distributed Redis limits: configure REDIS_URL with verified TLS (rediss://), or loopback redis:// with NEXORA_REDIS_LOCAL=1 for staging. Applies to login/start and AI requests in addition to existing limits; unavailable Redis fails closed. CI mocks Redis in unit tests, not a production Redis load test. Browser E2E logs in, creates a fictional patient and logs out with Chromium. PostgreSQL CI restores a synthetic dump to a fresh DB and compares audit row counts; this is not a complete production backup validation. RabbitMQ, S3, Grafana, OpenTelemetry, full async write pooling and real device tests remain pending.

The signed device fixture CLI uses the actual Ed25519 ingestion endpoint with fictional readings and a registered device key. Generate a local Ed25519 key pair, register its public key against a synthetic consented patient, keep the private key outside the repository, and run `NEXORA_SYNTHETIC_DEVICE=1 node independent/device-fixture.mjs /path/to/private.pem DEVICE_ID independent/fixtures/wearable-reading.json`. This is an end-to-end simulated wearable source, not native HealthKit/Health Connect. Pharmacy batch recall now places an existing batch on a permanent demo hold with audit trail.
