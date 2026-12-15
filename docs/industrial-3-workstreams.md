# NEXORA 3.0 — industrial intelligence staging
This is a fictional, read-only engineering preview. Do not connect to real clinical equipment, PLCs, utility controls, worker records or real medicine inventories. Use the existing independent server, sign in as an admin or operations user, and open /industrial-workbench. Every operation requires explicit fictional consent. All existing healthcare functionality and CI gates remain.

| Priority | Implemented in this increment | Outstanding |
|---|---|---|
| 1 MQTT | Topic-bound synthetic message normalization, signed gateway batches | Broker deployment, subscription, TLS and device tests |
| 2 OPC UA/Modbus | Read-only injected client adapters with strict mapping and bad-status rejection | Live isolated simulator and partner equipment verification |
| 3 Hospital 3D twin | Isometric-style capacity cards and overflow model | Actual 3D geometry, validated facility model |
| 4 Energy | Hourly load, solar, cost, peak and simple demand baseline | Meter integration, power-quality and forecast validation |
| 5 Maintenance AI | Statistical anomaly and linear trend screen | Train/validate on measured equipment data |
| 6 RUL | Threshold-crossing extrapolation and residual sensitivity band | Validated failure-time model and calibrated intervals |
| 7 Edge | Bounded memory buffer, deduplication and explicit acknowledgement | Durable offline queue and hardware inference |
| 8 Microgrid | One-hour solar, grid, battery and critical-load simulation | Electrical network/relay validation and power flow |
| 9 SCADA | Tenant-scoped persisted telemetry and latest status cards | Streaming alarms, industrial historian and live integration |
| 10 Cold chain | Declared temperature bounds and estimated excursion duration | Calibrated devices, validated handling SOPs |
| 11 Robotics | Obstacle-aware grid path and optional ROS 2 visualization publisher | Gazebo/real ROS 2 runtime validation, no motion commands |
| 12 Worker safety | Non-identifying fictional event review | Worker consent, real measurements and qualified safety assessment |
| 13 OT security | Ed25519 signed scoped gateway, revocation, replay checks, roles and audit | Device certificates, TLS, segmentation, external audit and penetration test |
| 14 Multi-agent | Deterministic task coordination with bounded inputs and review | Model-based industrial agents and evaluation |
| 15 HIL | Software plant and sensor fault simulation | Physical HIL controller bench |
| 16 AR | Maintenance checklist | Actual AR registration and manufacturer manuals |
| 17 Traceability | Ordered batch events and recall-hold review | Verified partner custody and QR scanning |
| 18 Sustainability | Supplied emission factors and estimated carbon | Verified factors, lifecycle boundary and measured reporting |
| 19 Infrastructure | Durable tenant-scoped database and independent review queue; single-replica Kubernetes staging template | Async pooled migration, external message broker and horizontal scaling |
| 20 Testing | Node/HTTP/PostgreSQL and cross-browser regression tests; bounded 1000-device replay benchmark | Production load/fault drills, deployment validation and enforceable branch protection |

Protocol adapters in independent/industrial-gateway.mjs only accept synthetic packets. Provide a simulator client to fromModbus/fromOpcUa; these functions call read methods only. fromMqtt validates a topic/payload from an externally managed isolated broker. Register an Ed25519 public key under a DEMO gateway reference; use signedIndustrialBatch with the private key outside the repository, the authenticated organization and explicit synthetic packets. Submit its JSON using the authenticated workbench ingest operation. Signatures cover timestamp + "." + exact raw payload; the payload binds org, device, and protocol. Five-minute freshness, per-tenant event fingerprint idempotency and explicit key revocation apply. The authenticated fixture path is intentionally labelled manual_fixture and is not a hardware attestation. Device keys and review items use the existing staging database; no database-wide RLS claim.

The SCADA view shows at most 200 recent events. The tenant cap is 10000 events. The review queue records requests and independent admin review without taking any action on equipment. No realtime alarms or SLA. Edge memory is lost on restart; acknowledge only after successful confirmed ingestion. The ROS 2 visualization helper publishes only /nexora/demo/visualization_path in an isolated ROS domain, never a navigation goal or velocity command.

Run npm run independent:test and node independent/industrial-benchmark.mjs. The latter measures local SQLite batch insertion and replay, not API throughput or production capacity. Run browser tests and PostgreSQL integration via existing CI. The Kubernetes manifest is a starting point for isolated synthetic staging, not deployed or load-tested; the application still has a single-instance synchronous PostgreSQL write adapter. Provision a synthetic account separately and use port-forward, never expose it publicly. No automatic rollback without schema review.
