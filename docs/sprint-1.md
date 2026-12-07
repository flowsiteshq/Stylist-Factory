# Sprint 1 preview
The original deployed commit is dac7d184ce14c38539b08e65ad2b7bcc3c42a1af. Keep production on main. Production has no configured Railway variables or volumes; source is a static Express server and UI mock data. External legacy sources and native app repositories are not verified. Do not import sample data as customer data.

This branch updates service and shop taxonomies, search, navigation, informational program pages and copy. It is a development preview, not a functional booking/payment service.

Before production: verify client-owned legacy data exports and app sources; establish separate database and staging deployment; add secure server-side auth and authorization, role-based memberships and onboarding; replace mock scheduler with transactional availability and bookings; configure notifications, storage and Stripe test mode; test backups and rollback; get client confirmation of finder/cancellation percentages and billing rules. Do not activate payment or cancellation policies until confirmed.
