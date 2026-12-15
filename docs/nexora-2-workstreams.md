# NEXORA 2.0 — synthetic workbench
Open /nexora-next from the service catalog after sign-in. Use fictional fixtures only. No real clinical, emergency, partner or billing workflows are authorized.

| Workstream | This increment | Outstanding |
|---|---|---|
| AI agents | Explicit routing to evidence, document or clinician scribe, shared AI limits | Autonomous orchestration and clinical validation |
| Async PostgreSQL | Pooled transactions for encrypted facility drafts | Migrate existing synchronous write workflows |
| Database security | AES-GCM with tenant/facility AAD, forced RLS for new table, explicit org filters | Existing records, least-privilege deployment, KMS/key rotation, external audit |
| Document intelligence | Exact labelled text lines and source digest | PDF/image OCR and clinician approval |
| ISL | Local camera calibration and two manually confirmed communication shortcuts | Validated ISL corpus/model; not ISL translation |
| Guardian | Due check-in review | Actual alerts, caregivers and hardware fall detection |
| GramCare | Fictional household follow-up queue | Authorized ASHA access, encrypted offline sync |
| ESP32 | Fictional serial firmware and signed host bridge | Board/sensor calibration and physical testing |
| Equipment twin | Baseline/recent descriptive trend | Trained fault/RUL model and equipment integration |
| Pharmacy | Trailing 7-day mean lead-time review quantity | Backtesting, clinical pharmacy validation |
| EcoHealth | Synthetic exposure summary | Verified live data and risk evaluation |
| ABDM | Strict profile shape, author and internal section reference checks | Official validator, sandbox and credentials |
| SaaS | Facility edition/feature drafts; optional encrypted persistence | Tenant onboarding, actual billing/support |
| Testing | Existing Chromium plus cross-browser keyboard workbench checks | Screen-reader user trials, complete browser suites and live models |
| CI/rollback | Feature branch and PR, aggregate browser gate | Repository branch protection and deployment rollback automation |

Configure NEXORA_DRAFT_KEY as a server-only 32-byte random hex key in isolated PostgreSQL staging. Do not commit it. The new table initializes on first admin save/list; its RLS cannot constrain superusers or BYPASSRLS roles. Existing tables are not covered. Draft facility metadata is plaintext; configuration JSON is encrypted. Do not use real records.

ESP32: upload the synthetic sketch using Arduino IDE. Pipe the serial stream into NEXORA_SYNTHETIC_DEVICE=1 node independent/esp32-bridge.mjs /protected/private.pem DEVICE_ID after registering its public key with the existing fictional consented patient gateway. The host signs packets; no key on the board. Hardware is untested.

Release gate: review the feature PR and require all five existing workflows plus cross-browser matrix success on the exact head. Do not merge when pending or red. If a merged application regression occurs, open a revert PR of the merge, run the same gates and review the database schema compatibility; no destructive automatic rollback. Deployment environments and branch-protection configuration are not supplied here.
