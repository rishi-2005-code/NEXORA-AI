# NEXORA inclusive accessibility

Public entry: `/accessibility/` (also linked from login, the workspace header, service search and community guide). Requires no account or AI key. Works with keyboard-only navigation and compatible OS screen readers. The application shell restores main-content focus after route changes without overriding explicit hash navigation.

## Deaf and hard-of-hearing access

- Indian Sign Language (ISL) video dictionary, medical vocabulary collection, official greetings lesson, interpreter directory, and external Video Relay Service links. ISL materials are credited to ISLRTC, DEPwD, Ministry of Social Justice and Empowerment, Government of India. NEXORA links to the material rather than copying or reselling it. Sources: https://islrtc.nic.in/isl-dictionary/, https://islrtc.nic.in/faq/, https://islrtc.nic.in/video/video-relay-service-vrs/, https://ndl.iitkgp.ac.in/sa_document/islrtc/islrtc/IN__ISLRTC_i_d_m_t__23_24. Confirm service availability and interpreter qualification directly. No automated sign recognition, sign-to-text, generated sign avatar or native interpreter connection is implemented.
- A bilingual English/Hindi communication board with ten preset phrases, editable text, large visual display, optional local text-to-speech and clear controls. These are written phrases, not sign-language translations.
- The independent Community Access workflow includes a consented fictional ISL interpreter guidance category and navigator response. It does not book or pay interpreters.
- Optional short-phrase speech-to-text practice, not continuous clinical captions. The transcript is editable and must be reviewed.

## Blind and low-vision access

- Screen-reader semantics and navigation landmarks, labelled controls, visible focus, skip navigation, large text, high contrast on the public centre, optional spoken guide, and keyboard/device voice-control alternatives.
- The optional microphone accepts one short navigation command or practice phrase; it requires a browser supporting on-device SpeechRecognition and a downloaded language pack. No cloud fallback, no background recording and no automatic clinical or account action. Commands resolve only to allowlisted destinations and require confirmation via a link.
- Local speech synthesis is used only when a matching local voice exists. Braille devices may work via their OS screen reader; no custom Braille driver or hardware testing is claimed.
- The accessibility document alone permits same-origin microphone access; all other pages retain the prior restrictive policy. Camera remains blocked. The board, commands and transcripts remain in page memory, are not sent to NEXORA's API, and are cleared on page exit. Avoid real or identifiable health data and review browser/device privacy settings.

## Verification and limits

Unit tests cover allowlisted navigation, text bounds, bilingual presets and consented interpreter requests. Chromium tests cover the actual UI, permission scope, text and contrast controls, typed navigation and simulated local speech API results. The simulated API does not prove real microphone, speech accuracy, TTS output, sign comprehension, screen-reader or Braille hardware compatibility. Validate with Deaf ISL users, qualified interpreters, blind and low-vision users, and assistive technology before production. No accessibility conformance or medical communication certification is claimed. No Base44 dependency introduced.

### Follow-up hardening

The communication board accepts an explicitly reviewed transcript via a local transfer button. Changing a message language stops speech playback; manual input cancels pending recognition. Language-pack results cannot overwrite the status of a newer microphone action. Interpreter guidance defaults to the selected request category and changing category renews explicit consent. Forced-colors styles and keyboard skip focus improve assistive navigation. Chromium uses Node-side bounded polling rather than dynamic evaluation, preserving the existing strict Content Security Policy. Tests exercise these additions; real assistive hardware and clinical accessibility remain unvalidated.
