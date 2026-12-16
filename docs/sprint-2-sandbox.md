# December 15 — interactive staging sandbox
The connected sandbox is available at /demo after the new staging deployment succeeds. Production is intentionally unchanged.
- Sample role switching: Client, beauty professional, salon owner and platform admin. Role switching is not authentication.
- Appointment request → confirmation → completion; unavailable exact slots are blocked, cancelled slots released.
- StylCart cart quantities, order creation and fulfillment; public marketplace shares the same cart.
- Sample membership selection, station rental request/approval/cancellation, completed-service sample ledger.
- StylNET posting/likes/moderation, instructor job application and acceptance.
- Browser storage only; reset clears demo activity. Do not enter personal details. No email, real scheduling, checkout, fulfillment, subscriptions, money movements, live account registration or payouts.
- The contact form opens a mail draft rather than claiming to send email.
- Existing static owner/customer/admin views remain concept screens and are labelled as such.
## Production gates
Client must confirm memberships, fees, policies, payout rules, rental terms, service providers and inventory; legacy data export must be verified. Implement database-backed tenancy, secure authentication and authorization, server-side booking and order integrity, payment provider test mode/webhooks, notifications, privacy/terms, operational backups and real-device QA before launch.
## Test
Use `pnpm check`, `pnpm build`, `pnpm start`; run `python tests/demo-smoke.py` against the built app with Playwright and a Chromium executable (override CHROMIUM_PATH).
