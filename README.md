# VitalKin AI — Independent Edition

This branch is based on the original VitalKin source commit `f9d5ebf0d46b1200477c4b7fc1e2256fd6311901` (November 30, 2026), before the later NEXORA changes. Main is unchanged. It retains the original React navigation, layout and core record screens but replaces the backend SDK, plugin and hosted artwork with Supabase and local assets.

## Setup (development / synthetic data only)

1. Create a **new** Supabase project at https://supabase.com/dashboard.
2. Run the SQL in `supabase/migrations/202612030001_vitalkin.sql` once in SQL Editor. This creates owner-scoped records, private uploads, row-level security and per-user AI quotas.
3. Copy `.env.example` to `.env.local`. Enter your project URL and its public publishable (or legacy anon) key. Never use a service-role key in the browser.
4. In Supabase Auth, configure allowed website redirects and email confirmation. The registration UI accepts a six-digit signup OTP: configure the confirmation template to include {{ .Token }} (or disable confirmation only for synthetic demos). Configure Google OAuth and SMTP if needed. Reset links must redirect to /reset-password. Email/OAuth callbacks in native apps need separate deep-link integration.
5. Run:
   ```sh
   npm install
   npm test
   npm run dev
   ```
6. For deployment, install the Supabase CLI, log in, link your project, and deploy `care-assistant` and `delete-account`. Functions validate the user JWT themselves; the supplied function config disables gateway legacy JWT verification. Use `supabase functions deploy care-assistant --no-verify-jwt` and `supabase functions deploy delete-account --no-verify-jwt` if required. The project-provided server secrets must remain private.
7. Optional AI: configure server-only `PRIVATE_AI_CHAT_URL` (full HTTPS OpenAI-compatible chat completions endpoint on a privacy-approved private inference service), `PRIVATE_AI_API_KEY`, `PRIVATE_AI_MODEL` using Supabase secrets. The service must permit the intended use; do not send sensitive data to ordinary consumer/free Gemini endpoints. No automatic fallback to any external provider. No AI service configured means a clear unavailable response, not simulated AI.
8. Build with `npm run build`. Host dist with SPA fallback routing. Android debug APK workflow is supplied; configure the Supabase public inputs. For iOS run Capacitor setup and signing locally; iOS workflow migration is not included.

## Scope and limits

This is an unvalidated development migration. Use synthetic information until access policies, authentication, storage, deletion, privacy, provider agreements, security and clinical workflows are reviewed. Original Base44 user accounts, records, images and server deployments are not transferred. No original proprietary hosted artwork is bundled; local service icons replace it. The original human/pet chat and AYUSH UI uses optional non-diagnostic visit preparation; photos remain local, and snakebite provides fixed urgent-care guidance instead of automated species/venom identification. Medical ID QR is locally generated; anyone with the QR can read it. Appointment/pharmacy features are private drafts; blood donor/responder records are private and not a verified public network. No real payment, delivery, video provider, emergency dispatch, or stock verification is wired up. Storage and AI service usage have their own costs/limits; no Base44 credits are used by the independent runtime.

Records are bounded to 1000 returned rows per entity in this prototype. Supabase enforces account isolation; validate all data before production. Account deletion removes owned files then the account and cascades records; partial deletion may require a retry. Confirm with a test account before use. AI rate limit is 20 requests/day per authenticated user, not a global cost cap.

No secrets or personal information should be committed. CI runs pure logic tests and Vite build; live integration, native mobile and clinical validation are separate.
