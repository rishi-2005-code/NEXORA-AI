# NEXORA Society — community impact suite

All twelve requested areas have an engineering-preview implementation, not a production clinical or government service.

| Area | Working preview | Live acceptance needed |
|---|---|---|
| Maternal and child care | Proposed antenatal and child vaccination dates, clinician-role approval, calendar export and completion | Clinical scheduling, guardian consent, validated guidance |
| Elderly safety | Voluntary daily check-ins and consented support requests | Caregiver identity/linking, real notifications, emergency protocols |
| Rural offline | Explicit opt-in public guide service worker; caches only three public assets | Device/network and accessibility validation |
| Blood donation | Donor-interest and blood-bank requests, two-person fictional partner review | Licensed blood-bank onboarding, donor screening and actual coordination |
| Financial aid | Reviewed fictional assistance partner and referral workflow | Verified charities, current eligibility and funding |
| Medicine donation | Referral to fictional licensed-programme records only | Regulatory review, pharmacist verification and authorized redistribution; no direct medicine exchange |
| Disaster relief | Relief camp, shelter and medical supply navigation requests | Official live incident feeds, stock/availability and emergency partners |
| Public health | Weekly synthetic broad-category counts, fixed time buckets, display suppression below ten | Public health authority approval, validated data, stronger disclosure-control review |
| Animal rescue | Reviewed fictional animal-rescue referrals | Real rescue/veterinary partner verification and dispatch |
| Community health workers | Tenant-scoped request queue with opaque IDs | Authorized ASHA/field-worker onboarding and actual follow-up |
| Preventive care | Clinician-reviewed screening and vaccination reminders, privacy-minimized calendar files | Validated recommendations and notifications |
| Regional voice | English/Hindi/Marathi/Tamil/Bengali navigation text and local device read-aloud | Native-language review, broader voice availability and interactive conversation |

Open /app/society from the home screen. Public guide at /society-guide/ requires no account or AI. Offline caching requires HTTPS or localhost and one initial connection. Only public guide assets are cached; private records stay outside that service worker scope. Speech synthesis requires a matching local device voice; text remains available without one. Calendar export uses a generic title and contains no clinical category, but includes a date and unique identifier; calendar providers may sync it.

Provision synthetic member, clinician, and two admin/operations accounts in one organization for review demos. Members submit explicitly consented categories/dates, clinicians review proposed reminders, authorized navigators review referrals, and a second staff account approves or revokes fictional partners. Partner expiry blocks new referrals; existing member guidance is marked unavailable if the partner is no longer listed. No real patient data, provider messages, funding, donations, booking, emergency dispatch, or treatment recommendations. Check-ins are not monitored and do not trigger alerts. Public health counts are authored aggregates, not diagnoses, and small-cell suppression alone is not a privacy guarantee. Lists are bounded to 100 rows (30 check-in days); production requires pagination, retention, deletion, rate limits, concurrent-operation tests, formal accessibility, security, privacy and clinical review.

Tests: node --test independent/society.test.mjs; Chromium acceptance includes reminder proposal, check-in and offline guide reload. Run the existing independent and PostgreSQL checks. No Base44 dependency or new external API key required.
