# Industrial quality operations (engineering preview)

Open the independent hospital workspace at / as an administrator or operations user. The new work-order and corrective-action workflow covers equipment maintenance, quality incidents, supplier issues, facility safety and service improvement. Only fictional DEMO references are accepted; do not put patient information in titles or notes.

1. Create a work order with a priority. Illustrative internal SLA targets are urgent 4h, high 24h, normal 72h, low 168h, measured in elapsed calendar hours.
2. Assign a same-organization admin/operations account.
3. The assignee starts work and submits a resolution/evidence summary.
4. A third account, distinct from creator and assignee, approves closure or returns the work for rework. Provision three test staff accounts before demonstrating separation of duties.
5. Review the versioned history and overdue/on-time metrics. Dashboard counts include all tenant work items; displayed list is paginated. The forms act on the first 50 rows; additional pages are available via list API.

The API requires independent authenticated sessions and existing origin protection. All work reads and writes are tenant-scoped; expected versions reject stale edits. State changes, history and existing audit-chain entries share a transaction. There is no automatic equipment actuation, external notification, clinical triage, compliance certification or real patient processing. SLA targets are illustrative; configure actual operating procedures and independently validate access, database concurrency, audit retention, backup and operational acceptance before production.

Endpoints: GET /api/quality/dashboard, GET /api/quality/operators, POST /api/quality/create, /advance, /list, /history (under /api/quality). Mutations require synthetic:true, and advance requires id, version, state, note and assignee for assignment.

Acceptance: node --test independent/industrial-quality.test.mjs; existing PostgreSQL and Chromium workflows include the new module.
