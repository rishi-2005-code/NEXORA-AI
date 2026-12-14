# NEXORA Health Intelligence

Open **Home → NEXORA Health Intelligence**. This authenticated workspace accepts the existing One Health incident JSON format, plus manually entered heart rate and SpO2 readings tied to individual aliases.

| Capability | Implementation | Limits |
| --- | --- | --- |
| One Health knowledge graph | Typed nodes and timestamped edges; per-subject traversal | Deterministic facts, no inferred clinical relationships |
| Multi-agent review | Separate AI summary, clinician-question and uncertainty calls | Visit preparation only; same model provider may be used, no clinical second opinion |
| Physiological digital twin prototype | Prior median vs latest reading, per subject and metric | Descriptive baseline; no physiology simulation, clinical predictions or thresholds |
| Longitudinal health memory | Searchable timestamped records, source IDs and consent-based AI summary | User imports records; no automatic background collection or model training |
| Privacy-preserving passport | Selected records encrypted with AES-256-GCM, PBKDF2-SHA256 (600,000 iterations), random salt and nonce; local decrypt viewer | Not an authenticated or interoperable medical credential; no key recovery |
| Environmental analytics | Per-event human/pet counts and closest timestamp gap | No causal inference, sensor or external environmental feed |

## Deployment and privacy

Deploy the new Base44 function `HealthReview` with the repository's normal Base44 publishing workflow and enable the Core InvokeLLM integration. The function checks authentication, consent, record limits and returned record IDs. The three calls run concurrently; individual failures are shown as unavailable. Record IDs are references to user-provided text, not clinical citations. The AI can still make mistakes; no clinical decision should depend on its output.

No workspace data is automatically persisted or uploaded by the new UI. It remains in memory until navigating away or refreshing. Encrypted workspace export/import supports resuming across sessions; the passphrase is not persisted. AI sends only explicitly selected records and timestamps (not alias or event title fields) after consent; note text itself may contain identifiers. Do not submit another person's information without permission. Encryption protects file contents at rest, not a compromised device or someone holding the password. Use a strong unique passphrase and a secure browser context.

Use stable, case-sensitive aliases per individual and species across journals. Duplicate identical journals are rejected. Existing Watch records are not imported automatically because they are not tied to individual identities. To use a wearable value, enter the measured value manually under the appropriate alias. A real clinically validated digital twin, clinical second opinion, and environmental sensor integrations require further research and validation.

## Tests

Run `npm test` using Node 22. Logic, selection isolation, graph edges, median calculations, encryption round trips and tampering checks are covered. The authenticated backend, browser file downloads and mobile packaging require integration testing.

## Research and persistent storage upgrade

The circulation research sandbox implements a dimensionless two-element Windkessel analogue using an exact step update for constant flow during each step. This is an educational synthetic model, not calibrated against a patient or validated for medical use. The clinician-opinion record stores an external opinion transcribed with permission, labeled unverified. It does not provide a real consultation or verify professional credentials.

AI graph extraction uses the existing HealthReview endpoint with mode=graph, requires consent, and accepts only permitted reported categories and exact record quotes. Users accept or remove candidate evidence links; links are session-only and do not assert diseases or causation. Deploy the updated HealthReview function before using extraction.

Explicit encrypted device save uses IndexedDB with an account-scoped key and encrypted owner binding, reusing AES-GCM/PBKDF2. Workspace exports now also include external opinion notes. These are optional, not automatic, and there is no cloud synchronization. Browser data deletion removes local copies; retain an encrypted file backup. The passphrase is not persisted.

The GitHub Actions workflow includes both unit tests and a production build. Verify the Base44 backend, IndexedDB on supported devices, AI responses, mobile behavior and clinical limitations before production use.

## Independent AI migration (supersedes legacy HealthReview deployment instructions)

OpenAI review and graph extraction are now available at the independent /modules?mode=review interface. Use only fictional notes. Select records and copy the payload with explicit consent, paste into the independent review, and download the result JSON for import into the original workspace with the same record selection. The legacy HealthReview function returns 410 when deployed. The original local workspace still uses the legacy shell identity for encrypted device storage. No real patient data or clinical decisions; no live API validation yet.
