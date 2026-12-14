# NEXORA independent preview threat model

Scope: independent Node HTTP service, SQLite database, browser workspace, simulated signed device sender and optional local Ollama evidence ordering. Existing Base44 deployment has a separate security boundary. Synthetic data only.

| Threat | Implemented control | Residual risk / acceptance action |
|---|---|---|
| Cross-tenant access | Organization filters, composite foreign keys, role checks, tests | Independent audit of every new endpoint, PostgreSQL RLS before production |
| Password theft / brute force | Salted scrypt, opaque hashed sessions, login throttling | Distributed limits, MFA/SSO, credential recovery and revocation |
| CSRF / script injection | Origin checks, SameSite/HttpOnly cookie, CSP, textContent | Browser penetration testing, TLS and secure cookie in deployment |
| Device forgery / replay | Ed25519 signatures, timestamp window, per-device event key, disable operation | Device key lifecycle, transport security, sender rate limiting, hardware validation |
| Incorrect clinical data | Consent gate, unit normalization, technical bounds, source labels | Clinical calibration, terminology verification and independent safety evaluation |
| Audit tampering | Per-tenant hash chain | Database administrator can rewrite chain; external immutable anchoring required |
| Data exfiltration / loss | Local-only default, scoped FHIR export | No application/database encryption; managed encryption, KMS, retention and tested backups needed |
| AI injection | Fixed-source evidence display, validated IDs, no user prompt forwarded to optional model | Clinical RAG and model governance are not implemented |
| Availability | Local health check, bounded request bodies | Reverse proxy, resource limits, disaster recovery, monitoring and load testing needed |
| Migration corruption | Synthetic fixture dry run, transaction, idempotency and conflict tests | Real export reconciliation, verified identity mapping and rollback plan required |

Report privately per SECURITY.md. Do not use this threat model as a security certification.

OpenAI chat boundary: server-only key, authenticated same-origin requests, bounded history/output, per-user in-memory rate limits and explicit synthetic-data consent. Provider request failures fail closed. Residual risks: model errors, provider retention, non-distributed quota, no production privacy/clinical assessment. No real health data in this preview.

The three migrated modules use the shared server-side OpenAI gateway and rate limit. Structured outputs are additionally checked against input records. Untrusted result JSON imported into the legacy UI is bounded and checked; IDs do not cryptographically bind a result to source text, so users must verify against the original selection. Synthetic use only.

PostgreSQL staging uses one exclusive advisory-locked connection; no failover or database-level RLS. MFA seeds are encrypted using a deployment key, Google linkage is explicit and OAuth state/nonce/PKCE checked. Partner metadata request destination is server-configured, HTTPS-only and disallows redirects. No real data exchange. Security audit workflow reports critical npm advisories; it is not a penetration test. See docs/clinical-acceptance.md.

Delivery OTP: only pre-enrolled member contacts, password proof, HMAC code storage, durable cooldown and guess limits, revocation on changed password/policy or TOTP enrollment. SMS/email are lower assurance than TOTP/passkeys; no staff downgrade. Interoperability: explicit tenant/patient/consent gates, fixed sandbox endpoints, no redirect, bounded response, duplicate conflicts, separate review and no automatic clinical record writes. Production provider egress allowlisting and clinical validation required.
