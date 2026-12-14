# Base44-free mobile staging

The web app exposes an installable web manifest at /app/manifest.webmanifest. No offline caching of health records is introduced. Browser installation support varies by platform. Serve the entire independent application over HTTPS.

APK and IPA workflows now take only nexora_origin (and existing Apple signing settings). They package a local Capacitor launcher, opening the independent app using the system browser surface via Capacitor Browser. No Base44 URL, app ID, SDK, remote WebView, cross-origin cookies, or API secrets are packaged. This is deliberately a staging launcher, not a full native port. The Google provider flow occurs in the browser. Native BLE, HealthKit, Health Connect, notifications, offline operation and app-store review remain separate acceptance work. Apple signed builds require existing distribution certificate/profile and registered devices; unsigned IPA is not installable. Android artifact is debug only. Run workflow_dispatch on the migration branch after configuring a real HTTPS staging origin. No native artifacts or hardware tests are claimed until the workflow succeeds.

Capacitor documents server.url as a live-reload mechanism, not intended for production: https://capacitorjs.com/docs/config
