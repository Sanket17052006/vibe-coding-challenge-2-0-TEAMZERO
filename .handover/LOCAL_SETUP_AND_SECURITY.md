# Local demonstration and account setup

## Start

Run `npm run demo:seed`, `npm run demo:check`, then `npm run dev -- --port 3003`.
The local URL is http://127.0.0.1:3003. The commands use only `.local-data/fictional-demo.json`; they never read MongoDB or SMTP configuration. Seed is idempotent and preserves an existing file, including manual demonstration changes. `DEMO_PLAYERS_PER_SPORT` accepts 20–25 when creating a new dataset (default 22).

Local fictional accounts: `coach.jan`, `player.aarav`, `player.priya`, `scout.rohan`; password `demo123`. These bundled credentials are never automatically installed into production or ordinary non-demo storage. The dataset has 44 fictional profiles, 14 fixtures (including an in-progress match and upcoming fixture per sport), 16 closed training sessions, development observations/goals, squads, season, scouting examples and account-state examples. Scores and spatial charts derive from synthetic source events, not independent chart totals. Some advanced analytics and match procedures remain unimplemented.

Stop the demo server before `npm run demo:reset`. Reset requires typing `RESET FICTIONAL DEMO` in an interactive terminal and keeps a timestamped backup; it refuses non-demo files and production mode. Reset was not executed in this session. Restart after reset because JSON state is cached in-process. For a read-only integrity check use `npm run demo:check`.

## Invitations and approval

Coach: open **Access**, select an unlinked existing player, choose Cricket/Football/both and optionally restrict email and expiry. Generate and copy the single-use code immediately; only its SHA-256 hash is stored. Revoke unused invitations from the same desk. Scout invitations are separate and cannot grant coaching privileges. The old academy code cannot register accounts.

Player: choose Player at registration, paste the invitation, provide username, email and a 12–128 character password. The invitation determines the player link. Verify email, then wait for the coach to approve sports in Access. Pending accounts have no academy session. `/registration-status` accepts the user's own credentials and returns only their account state. Email verification and recovery cannot override rejection, suspension or archival.

New pending registrations expire after 30 days. On the next store mutation they are logically archived, their player link is released and their auth tokens are removed. Rejected requests are logically archived 90 days after the decision. Records, normalized identity reservations and audit history remain; there is no automatic permanent deletion. An operator-reviewed legal retention/purge policy is still required for production. Legacy pending records without an expiry are preserved for manual review.

## Local email

`dev:local` forces JSON mode, clears MongoDB/SMTP credentials and sets APP_URL to the selected local port. Delivery writes ignored `.local-data/mail/*.json` with file mode 0600 and never contacts SMTP. Open these private local files to use verification/reset links. Do not commit or share outbox files: links are bearer secrets. Local mode still requires verification for newly registered email accounts. Production email to fictional `.example`, `.test` and `.invalid` domains is blocked.

## SMTP configuration (no secrets)

Configure `APP_URL` as the canonical HTTPS origin, `SESSION_SECRET` as a unique secret of at least 32 characters, and `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` through the deployment secret store. Gmail uses `smtp.gmail.com`, port `465`, `SMTP_SECURE=true` and an app password. Compatible providers may use port `587`, `SMTP_SECURE=false`, with mandatory STARTTLS. Disable local mode for real delivery. No real email was sent or tested.

Verification links expire after 24 hours; reset links after 30 minutes. Only hashes are stored, issuance replaces prior unused links of the same kind, consumption is atomic and single-use, and password reset increments the session version. Reset confirmation and approval/rejection notices use the same delivery adapter. SMTP failure does not roll back a committed decision or password change. Delivery retries/outbox scheduling remain open.

## Initial coach provisioning

An ordinary empty store now stays empty. Provision only an empty installation by setting a cryptographically random `KHELGRID_PROVISION_TOKEN` of at least 32 characters and POSTing same-origin JSON to `/api/auth/provision` with `token`, `username`, `displayName`, `email`, `password` (12–128 chars), and `academyName`. Use a secure operator client, never a URL/query string. The operation creates one academy and one coach assigned to both sports under the store's atomic mutation/CAS. Verify coach email; remove the provisioning environment variable afterward. Existing installations always reject reprovisioning. Coach recovery uses `/forgot-password`; there are no hardcoded production credentials or ownership transfers.

Existing multiple active academies/coaches fail closed for authentication and writes; records are not automatically changed. Audit local legacy state and agree which historical records to archive before applying a reviewed maintenance operation. No production database inspection or migration was performed. Mongo database validators/collection unique constraints remain pending the deferred storage redesign; current invariants and uniqueness are enforced by the application inside document-level compare-and-swap. Local JSON mode is intended for one server process.

## Validation helpers

`node scripts/smoke-onboarding.mjs` targets the explicit local demo URL (default port 3003). It creates one fictional test account, exercises concurrent signup, verification, approval and role boundaries, and keeps its records for audit. It does not delete or reset data. The comprehensive test suite mocks email delivery. Browser visual QA requires an available supported browser; the in-app browser was unavailable this session.
