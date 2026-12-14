# Unified user experience

The signed-in home is a role-aware service catalogue, grouped into Personal, Society, Enterprise and Account. Search accepts multiple keywords; category filters and a reset action are available. The global Find services control returns to the home search. Star up to eight services to pin them during the current signed-in React workspace session; pins are kept in memory, not browser storage. A full reload resets pins.

Live home summaries use existing independent endpoints and are scoped by the authenticated user's role and account ID. Member counts describe the current bounded reminder and assistance lists (up to 100 each); administrator/operations quality counts are aggregate backend totals. Counts are not clinical risk scores. Failed endpoints display a partial-data message rather than fabricated zeroes. Offline state is reported, with a link to the existing public offline guide.

The responsive application shell has keyboard focus indicators, skip navigation, larger text, reduced-motion support and a role-aware primary navigation bar. Pharmacy, wearable history and all original routes remain discoverable in the catalogue. Theme preference remains in settings; many existing pages still use their own dark palette. This change is not a full light-theme or accessibility certification.

The enterprise dashboard shows bed occupancy, queue totals, recent equipment flags and quality work counts for administrators and operations staff. Its read-only quality queue supports filtering, 20-item pagination and audit-history viewing. Creation, assignment and approval remain in the independent hospital workspace. Existing backend authorization and synthetic-data restrictions are unchanged.

Community Access and Society now announce successful actions and errors. Real healthcare, payments, booking, emergency dispatch, partner verification and clinical validation remain outside this engineering preview.

Tests: `node --test tests/serviceCatalog.test.mjs`, `npm test`, `npm run independent:test`, `npm run build`, and the existing Chromium workflow. The browser test retains the first-use terms acceptance and adds the enterprise quality history, mobile member navigation, search, pins, text sizing, global search focus, and empty-result reset.
