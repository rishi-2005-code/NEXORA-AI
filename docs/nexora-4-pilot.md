# NEXORA 4.0 industrial and social pilot

This increment is fictional staging, not a certified industrial or healthcare deployment. The Impact Pilot at /impact-pilot uses existing authentication and consent. No automatic physical controls, medicine redistribution, patient care, dispatch, employment decision or commercial billing.

| Priority | Added or advanced | Remaining |
|---|---|---|
| MQTT | Broker CLI ingestion adapter for isolated Mosquitto, persistent spool | Live broker and TLS acceptance |
| ESP32 | Low-voltage ADC serial fixture sketch | Physical board and calibrated sensor validation |
| Async PostgreSQL | Pooled tenant-filtered telemetry historian | Existing synchronous write migration |
| Security | Role/owner checks, idempotency and independent review tests | Global RLS, external penetration test, encryption/key rotation |
| SCADA | Five-second opt-in history refresh | Streaming alarms and historian retention |
| Maintenance ML | Chronological forecasting baseline comparison | Measured failure dataset and validated model |
| 3D twin | Interactive CSS perspective facility zones | Actual 3D geometry and calibrated facility model |
| Power quality | Supplied single-phase RMS/PF/voltage summaries | Harmonics and measured meter calibration |
| Rural offline | Synthetic request draft retry with fresh consent and server idempotency | Fully offline authenticated application and encrypted sync |
| EqualAccess | Links to existing public accessibility centre | Assistive-user and ISL validation |
| CareConnect | Consent-based fictional coordination queue | Authorized NGO/volunteer onboarding |
| AffordableCare | Navigation requests and existing public-resource links | Verified provider directory and eligibility |
| Medicine donation | Review request only | Authorized pharmacy and acceptance procedures |
| Equipment sharing | Review request only | Inventory, logistics and authorized transfer |
| Biomedical waste | Review request only | Licensed vendors and waste manifests |
| Worker support | Non-identifying referral review | Occupational specialist and worker participation |
| Disaster | Preparedness request review | Verified resources, authorized response |
| Community intelligence | Staff-only counts with five-distinct-contributor suppression | Formal privacy review and real-world data validation |
| Enterprise administration | Existing organization access and independent review | Commercial onboarding and billing |
| Reliability | Unit, HTTP, PostgreSQL, browser and spool restart tests | Production load, hardware and security acceptance |

## Isolated MQTT fixture

Install Mosquitto locally with a loopback-only listener. Use a protected local spool path outside the repository. Subscribe only to fictional topics:

    mosquitto_sub -h 127.0.0.1 -t 'nexora/demo/+' -q 1 -v | NEXORA_SYNTHETIC_MQTT=1 node independent/mqtt-spool-cli.mjs /protected/edge.db receive

Each message must use one-line JSON with synthetic=true, DEMO event and asset IDs, ISO UTC time, metric, value and correct unit. Use the CLI peek action to review pending packets. Submit the returned fixture in the existing authorized industrial workbench, then use ack with only confirmed accepted/duplicate event IDs. No automatic acknowledgment of durable storage is guaranteed by the broker CLI; retained/replayed inputs must be reconciled. Do not expose a broker publicly. Spool files are not encrypted; synthetic telemetry only.

The ESP32 sketch reads a low-voltage ADC input only; it does not produce calibrated power readings and has not been flashed. Never connect mains or medical equipment. This is not a physical test.

Draft storage is account-scoped and only contains fictional category/district/reference. Clear discarded drafts on shared devices. The page must be loaded online before retrying an offline failure; no background sync or sensitive record cache. Aggregate data are not guaranteed anonymous. Human reviewers do not execute actual transfers. Five-second history polling runs only when staff explicitly enable it; no automatic alarms or plant actions. Existing PostgreSQL deployment is single-instance; the pooled historian uses explicit org filters, not database-wide RLS.

Run npm run independent:test, npm test, npm run build and all existing CI workflows. Use only isolated synthetic data.
