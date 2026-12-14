# Independent hospital interoperability — synthetic staging

The hospital workspace now offers a durable, tenant-scoped inbound message inbox, consent checks, duplicate/conflict detection, separate reviewer and audit entries. No accepted item is automatically posted to a live chart or used for care.

- FHIR R4: import a collection/searchset Bundle with DEMO identifier, one DEMO Patient and 1–50 supported Observation resources. Exact patient reference, LOINC and UCUM mappings, observation time and technical bounds checked. Explicit local human patient ID mapping and recorded data_exchange consent required; no probabilistic identity matching. Only a small scalar-vital subset is supported. No profile validator or terminology service.
- HL7 v2: stage fictional ORU R01 observations with DEMO message control ID, explicit patient mapping and data exchange consent. Returns application ACK for durable staging, not clinical validation. HTTP JSON transport only; no MLLP or hospital network endpoint. Unsupported messages rejected.
- DICOMweb: query configured HTTPS sandbox QIDO-RS by exact StudyInstanceUID, return UID and modalities only, and optionally stage normalized study metadata for review. No pixels, images or diagnostic interpretation. Use only authorized synthetic sandbox studies.
- FHIR outbound: send a server-authored fictional Patient and Observation transaction to the configured sandbox. Conditional creates use deterministic identifiers for repeat run IDs; verify transaction-response statuses. No actual local patient records are sent. The receiver must support FHIR R4 conditional create transactions. No automatic network retries.
- Review: a separate clinician/admin must accept or reject pending messages. Acceptance requires active consent. The review is a staging decision only, not clinical verification or live exchange. Lab/radiology access is protocol scoped.

Configure NEXORA_FHIR_SANDBOX_URL/TOKEN and NEXORA_DICOM_SANDBOX_URL/TOKEN as server secrets. Use fixed allowlisted HTTPS sandbox hosts and verified partner agreements. The system never accepts arbitrary URLs from users, rejects redirects and caps responses. Network calls are tested with mocked providers; live interoperability, ABDM/ABHA, NHCX, MLLP, full FHIR profiles, WADO/STOW and PACS/LIS production conformance remain unverified or unimplemented.

Reference: https://hl7.org/fhir/R4/bundle.html and https://dicom.nema.org/medical/Dicom/2019a/output/chtml/part18/sect_6.7.html

The PostgreSQL integration workflow also checks OTP challenge persistence and hospital inbox staging, replay and review on the real staging database. Provider network calls remain mocked in automated tests. The workspace requests explicit confirmation before submitting a synthetic message, transaction or study lookup.
