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
