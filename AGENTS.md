# NEXORA contributor guide

The active migration branch uses independent Node and React services; Base44 source is retained for legacy reference only. Read independent/README.md and docs/advanced-workstreams.md. Use fictional data, never commit secrets or live records. Keep changes focused and test independent APIs and frontend builds. Do not enable live clinical workflows without approved acceptance. Run npm run independent:test, npm test and npm run build; PostgreSQL integration requires a dedicated test database.
