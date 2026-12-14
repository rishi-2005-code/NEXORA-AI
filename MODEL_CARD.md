# NEXORA independent operational knowledge module

Intended use: engineering preview of retrieval over five authored operational procedure records for synthetic workflows. Not a medical model, diagnosis, clinical decision support, drug recommendation or veterinary advice.

Inputs: a short operational query; local token matching retrieves up to three fixed records. An optional Ollama model receives only these authored records and may reorder their IDs. Model-generated prose is not displayed. No match yields insufficient_evidence. Invalid model output or service failure falls back to deterministic retrieval. No training or medical datasets are used.

Evaluation: unit tests cover no-match abstention, expected record retrieval and rejection of fabricated IDs. No clinical accuracy, sensitivity, calibration, bias or efficacy metrics have been established. Optional live model integration has not been validated. Never use it for care decisions. The legacy Base44 health AI is outside this module's evaluation.

## Independent OpenAI chat preview

A separate text-only human/pet information interface uses the OpenAI Responses API and a configurable model (default chat-latest). It requires explicit synthetic-case consent, independent authentication, bounded history and outputs, and has no Base44 fallback. The assistant is instructed not to diagnose, prescribe or certify safety. Prompt instructions are not a clinical safety guarantee. Tests mock the provider; no live response or clinical outcome has been validated. Real health information must not be submitted to this preview.

AYUSH provides educational context only; snakebite AI is restricted to exact reported facts for fictional handoff, with fixed WHO emergency guidance separate from the model. Health review validates source IDs and exact graph quotes; the three perspectives use the same configured OpenAI model, not independent medical experts. No clinical effectiveness established.

Advanced evidence preview uses three curated human educational source summaries (WHO snakebite, WHO physical activity and MedlinePlus medication safety), lexical retrieval and OpenAI source-ID selection. No generated medical claims are displayed. Transcript extraction keeps only exact source quotes; no automatic chart write. Medication list comparison is exact normalized text only; no interaction database or clinical validity. No live model tests or independent medical review yet.
