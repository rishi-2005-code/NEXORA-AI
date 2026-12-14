# NEXORA independent operational knowledge module

Intended use: engineering preview of retrieval over five authored operational procedure records for synthetic workflows. Not a medical model, diagnosis, clinical decision support, drug recommendation or veterinary advice.

Inputs: a short operational query; local token matching retrieves up to three fixed records. An optional Ollama model receives only these authored records and may reorder their IDs. Model-generated prose is not displayed. No match yields insufficient_evidence. Invalid model output or service failure falls back to deterministic retrieval. No training or medical datasets are used.

Evaluation: unit tests cover no-match abstention, expected record retrieval and rejection of fabricated IDs. No clinical accuracy, sensitivity, calibration, bias or efficacy metrics have been established. Optional live model integration has not been validated. Never use it for care decisions. The legacy Base44 health AI is outside this module's evaluation.
