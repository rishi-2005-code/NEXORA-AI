# NEXORA architecture and migration boundary

The legacy React/Vite app uses Base44 for authentication, entities and functions. The independent entry point is a separate same-origin browser workspace served by Node 22, backed by SQLite. It has no external runtime dependency for the implemented workflows.

Independent browser -> HTTP API -> role and tenant authorization -> transactional store -> audit hash chain.
Simulated device -> signature verification -> consent and unit validation -> atomic event + readings.
Operational knowledge -> fixed local retrieval -> optional loopback Ollama evidence ordering -> validated source display.

Use SQLite for synthetic local development only. The production target is PostgreSQL with row-level protection, managed encryption and schema migrations; independent identity provider with MFA; native/mobile adapters; validated FHIR/ABDM integrations; secure clinical model service and partner dispatch. These are not yet deployed.

See docs/independent-migration.md for workstream coverage, THREAT_MODEL.md for risks and independent/README.md for commands.
