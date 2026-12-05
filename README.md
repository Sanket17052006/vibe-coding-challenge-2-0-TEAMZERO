# KhelGrid — Sports Desk

KhelGrid is a mobile-friendly operations workspace for grassroots sports academies. It helps coaches keep player records, attendance, fixtures, results, ratings, and trial readiness in one place.

## Problem and objectives

Small academies often coordinate training and player progress across paper sheets and chat messages. KhelGrid provides a shared record for academy staff and players while keeping academy access, coach responsibilities, and scout views scoped by role.

The project focuses on:

- A practical player register with stable Player IDs.
- Attendance and match records that support a transparent readiness rule.
- Separate Coach, Player, and Scout permissions.
- Approval workflows for academy membership and sport requests.
- Username/password authentication with email verification and password recovery.

## Features

- One active academy with one authorised Coach managing Cricket and Football.
- Coach-managed players, sports, attendance sessions, fixtures, results, and ratings.
- Player views limited to their own records and trial calls.
- Scout views limited to Ready players and trial shortlist actions.
- Coach approval for pending Player, Scout, and sport requests.
- Per-sport readiness: at least 75% attendance in closed sessions where the player was rostered, plus genuine participation in at least two distinct played matches in the same sport.
- Email verification for new accounts, with 24-hour single-use links.
- Forgot-password and reset-password flows, with 30-minute single-use links.
- Session invalidation after a password reset or account access change.
- Responsive KhelGrid dashboard and authentication pages.

A trial call is an in-app shortlist decision. It does not schedule an event or send an external notification. Attendance, results, and ratings are entered by a Coach; the app does not independently verify physical presence.

## Trial Squads and match setup

Open **Trials** as Coach and choose a sport and date. The app proposes up to five Ready players by average recorded match score. A draft reserves its selected players across both sports for that date. The Coach can update membership before locking. The Player view shows only the signed-in player's own provisional or final result. The Scout view shows eligible Ready selections.

Football setup provides individual starting and substitute slots for each side. Use **Restore old roster** in either sport to reuse compatible selections. Academy selections are checked against current closed match-day attendance. Opposition suggestions require the same opponent.

## Roles and permissions

| Role | Capabilities |
| --- | --- |
| Coach | Manage the academy and assigned sports, players, attendance, matches, access requests, and audit events. Use the provisioning flow to create the initial Coach for an empty installation. |
| Player | See their own player record, attendance, match history, ratings, and active or withdrawn trial calls. Request additional academy sports for Coach approval. |
| Scout | See eligible Ready players and their aggregate sport statistics; create or withdraw trial calls. Scouts do not administer attendance or matches. |

Coaches create player records from the Players page with the player's name, age, and sport. The Coach issues a single-use invitation linked to the existing player record. Player signup cannot create or edit a player record. Coaches can add an optional “About the player” note; it stays hidden until written and is visible on the player profile to the player and eligible Scouts. The player can edit their personal details and photo, but not the Coach's note.

New accounts must verify their email before signing in. Email verification does not approve a pending academy account. Coaches still review and approve access requests. Existing accounts without an email retain the username/password login flow.

### Demo accounts

For the hosted competition demo, explicitly set `KHELGRID_PUBLIC_DEMO=1` only on an isolated deployment containing the existing fictional academy and demo accounts. Leave it unset on a genuine academy deployment. The quick-login endpoint checks the academy, role, active account and existing demo password before issuing the standard session cookie.

The sign-in screen offers **Continue as Coach**, **Continue as Player**, and **Continue as Scout**. These are real accounts in one shared academy (`EXR-2024`, "KhelGrid Premier Academy"), so actions taken by one role are visible to the others. The demo password is `demo123`.

| Login | Role | Player record |
| --- | --- | --- |
| `coach.jan` | Coach / academy owner | — |
| `player.aarav` | Player | `DEMO-001` (Football) |
| `scout.rohan` | Scout | — |

For local demonstration use `npm run dev` and `npm run demo:check`. Demo commands operate on ignored local data. See [.handover/LOCAL_SETUP_AND_SECURITY.md](.handover/LOCAL_SETUP_AND_SECURITY.md).

## Technology and architecture

- Next.js App Router, React, and TypeScript.
- MongoDB Node.js driver for persistent MongoDB storage.
- Nodemailer with Gmail SMTP for transactional email.
- Node.js crypto scrypt for password hashing and HMAC for signed sessions and rate-limit keys.
- Custom responsive CSS and Lucide icons.

The browser sends same-origin JSON requests to Next.js route handlers. Handlers validate input, check the signed session and role, then read or mutate academy-scoped state. A small deployment stores the state in one revision-checked MongoDB document. Local development without MONGODB_URI uses data/excelrs.json. In-memory state is only a process cache; production requires MongoDB.

~~~mermaid
flowchart LR
  B[Coach, Player, Scout browser] -->|same-origin JSON and session cookie| N[Next.js pages and API handlers]
  N --> A[Validation, role checks, academy and sport scope]
  A --> S[Application state]
  S -->|MONGODB_URI set| M[(MongoDB appState and rateLimits)]
  S -->|local development only| F[(data/excelrs.json)]
  N -->|awaited SMTP messages| E[Gmail SMTP]
~~~

## Repository structure

    app/
      api/                 Route handlers for auth, academy, players, sessions, matches, trials, and audit
      forgot-password/     Forgot-password page
      reset-password/      Password-reset page
      verify-email/         Email-verification page
      globals.css          Dashboard and authentication styles
      page.tsx             Login, signup, and dashboard
      layout.tsx           App shell and metadata
    lib/
      auth.ts              Password checks, signed sessions, role helpers
      email-auth.ts        Email validation, token lifecycle, email templates
      email-link.ts        Canonical links and fragment-token extraction
      http.ts              Same-origin and bounded JSON helpers
      rate-limit.ts        Local and MongoDB-backed request limits
      readiness.ts         Per-sport readiness calculations
      smtp-email.ts        Reusable server-only Gmail SMTP sender
      store.ts             MongoDB/local persistence and legacy normalization
      types.ts             Academy and domain types
    public/                KhelGrid marks and README artwork
    scripts/               Optional local development scripts
    tests/                 Node test-runner tests with mocked SMTP

## Requirements

- Node.js 22.6 or newer and npm. The app's SMTP dependency supports Node.js 20+, but the repository test command uses Node's TypeScript stripping flag, available in Node.js 22.6+.
- MongoDB is optional for local development. MongoDB Atlas is required for a persistent Vercel deployment.
- A Gmail account that is permitted to use an App Password for SMTP if email delivery is needed.

## Install and run locally

1. Clone or download the repository and open a terminal in its root directory.
2. Install the locked dependencies:

    npm ci

3. Create a local environment file by copying .env.example to .env.local. On PowerShell:

    Copy-Item .env.example .env.local

   Edit only your local .env.local. Do not commit it.
4. For an isolated local preview that must not use a MongoDB connection from `.env.local`, start the local demo mode. It stores its data in the ignored `.local-data/` directory:

    npm run dev:local

   Use the demo accounts `coach.jan`, `player.aarav`, and `scout.rohan` with password `demo123`. To use normal local JSON settings instead, leave MONGODB_URI blank and start with `npm run dev`.
5. Open http://127.0.0.1:3000.

Without MongoDB or SMTP configured, the app can be explored locally, but new accounts cannot complete email verification. Existing accounts without email can still use the existing username/password flow. Do not use real player data in an unprotected local environment.

## Environment variables

| Variable | Local development | Production |
| --- | --- | --- |
| MONGODB_URI | Blank selects local JSON storage; a local MongoDB URI is also supported. | Required. Use a MongoDB Atlas connection string and restrict Atlas network access. |
| MONGODB_DB | Optional; defaults to excelrs. | Set the application database name. |
| SESSION_SECRET | A local fallback exists for development only. | Required: unique, random, and at least 32 characters. Never use the sample placeholder. |
| SMTP_HOST | smtp.gmail.com for Gmail. | smtp.gmail.com. |
| SMTP_PORT | 465 for Gmail. | 465. |
| SMTP_SECURE | true for Gmail. | true. |
| SMTP_USER | Gmail mailbox used for SMTP authentication. | Gmail mailbox used for SMTP authentication. |
| SMTP_PASS | Google App Password, when SMTP is enabled. | Google App Password stored as a server-side secret. |
| EMAIL_FROM | Sender name and address permitted for that Gmail account. | Sender name and address permitted for that Gmail account. |
| APP_URL | Canonical local origin, normally http://localhost:3000. | Canonical deployed HTTPS origin, without a path, query, or fragment. |

These variables are server-side. Do not add secrets to NEXT_PUBLIC_* variables.

### Gmail App Password setup

1. Open Google Account settings and enable 2-Step Verification.
2. Open the Google Account App Passwords page and create a password for this application.
3. Put the generated value in SMTP_PASS and the matching Gmail address in SMTP_USER and EMAIL_FROM.
4. Restart the local app after changing its environment.

Google only offers App Passwords to eligible accounts. Managed work or school accounts, Advanced Protection, and some 2-Step Verification configurations may not offer the option. See [Google's App Password help](https://support.google.com/accounts/answer/185833).

The app uses Gmail SMTP over TLS on port 465. Nodemailer verifies SMTP configuration before the first send and awaits each send in the API request. SMTP acceptance means the SMTP provider accepted the message for submission; it does not guarantee inbox placement or final delivery.

## Persistence and local development

When MONGODB_URI is unset outside production, the app uses data/excelrs.json and an in-process cache. `npm run dev:local` explicitly ignores MONGODB_URI and uses `.local-data/player-profile-demo.json`, so local profile testing cannot reach MongoDB Atlas. These JSON stores are for local development only and must not be used for Vercel serverless deployments.

With MONGODB_URI configured, the app stores its state in the appState collection and uses a shared rateLimits collection for production rate limiting. MongoDB writes use revision checks to avoid overwriting concurrent application-state updates. The current design stores academy state in one MongoDB document, so it has the MongoDB document-size limit and may serialize writes under load.

The legacy scripts/seed-demo.mjs is not compatible with the required email-verification signup flow. It now refuses to write data rather than leave a partially seeded workspace. Use `npm run seed:demo` (`scripts/seed-demo-accounts.mjs`) to add the bundled demo academy to MongoDB; it merges demo records by id without deleting existing data.

## Authentication and email workflows

### Signup and login

Signup requires a normalized, valid, case-insensitively unique email and a password from 8 to 128 characters. Passwords are hashed with scrypt. Existing username/password login remains in place. New accounts cannot sign in until their email is verified; their Coach approval state remains independently pending or active.

### Email verification

The server creates a cryptographically random token and stores only its hash with a 24-hour expiry. The link places the token in the URL fragment. The page reads the fragment in the browser, removes it from the address bar, then sends it to the verification API with POST. The token is single-use. Resend requests are limited independently by IP and normalized email.

### Password recovery

Forgot-password requests return the same generic response for unknown, unverified, and eligible verified addresses. A minimum response duration reduces obvious timing differences, but synchronous SMTP latency means timing cannot be made identical. Only verified email addresses receive reset links. Reset tokens are random, hashed in storage, single-use, and expire after 30 minutes. A successful reset uses scrypt, increments sessionVersion to invalidate prior sessions, and requires the user to sign in again.

Email action tokens are not stored in browser storage. Pages use a no-referrer policy. SMTP exceptions are reduced to safe errors and sanitized diagnostics; credentials, email addresses, and token values are not intentionally logged.

## API route reference

All request bodies are same-origin JSON and bounded by the shared request helper. Protected routes require an active signed-in user and check role, academy, and where applicable sport scope.

| Method and path | Purpose |
| --- | --- |
| POST /api/auth/signup | Create Coach, Player, or Scout account; request academy or sport access; send verification email. |
| POST /api/auth/login | Username/password login, pending-account and email-verification checks. |
| POST /api/auth/logout | Clear the session cookie. |
| GET /api/auth/me | Return the current public user. |
| POST /api/auth/verify-email | Consume a verification token. |
| POST /api/auth/resend-verification | Rate-limited verification email request. |
| POST /api/auth/forgot-password | Generic password-recovery request. |
| POST /api/auth/reset-password | Validate a reset token and replace the password. |
| GET /api/health | Report application storage availability without returning database credentials. |
| GET /api/bootstrap | Return a role-scoped dashboard snapshot. |
| GET, PATCH /api/academy | Read academy details or update owner-managed offered sports. |
| PATCH /api/academy/owner | Transfer academy ownership to an active Coach. |
| POST /api/academy/leave | Leave an academy subject to owner and active-Coach safeguards. |
| GET /api/audit | Return permitted academy audit events to Coaches. |
| POST /api/players | Create a player record (Coach). |
| PATCH /api/players/[id] | Update the Coach-authored player note or player-owned profile fields; archive or restore a player (Coach). |
| POST /api/players/[id]/sports | Request sports for the signed-in Player. |
| PATCH /api/players/[id]/sports | Approve or decline player sport requests (Coach). |
| POST /api/sessions | Open an attendance session (Coach). |
| PATCH /api/sessions/[id] | Update attendance or close a session (Coach). |
| POST /api/matches | Schedule a match (Coach). |
| PATCH, DELETE /api/matches/[id] | Update or delete an academy match (Coach). |
| POST /api/trials | Call an eligible player for a trial (Scout). |
| DELETE /api/trials/[id] | Withdraw the Scout's trial call. |
| PATCH /api/users/[id] | Approve or decline an academy access request (Coach). |

## Tests and production build

Run the automated checks from the repository root:

    npm test
    npm exec tsc -- --noEmit
    npm run build
    git diff --check

The current tests cover email validation and normalization, rate-limit keying, email-token extraction and history cleanup, generic forgot-password response shape, token expiry and reuse, legacy accounts, reset/session invalidation, and mocked SMTP configuration and response handling. They do not yet provide route-level or full integration coverage for signup approvals, the complete verification/reset HTTP flows, MongoDB conflict retries, or cross-instance production rate limiting. No automated test sends real email.

## Vercel deployment

1. Create a MongoDB Atlas database and a dedicated application user. Restrict database network access to the deployment environment as appropriate.
2. Create or select a Vercel project and connect the repository.
3. In the Vercel project settings, add the production environment variables listed above. Store SMTP_PASS, SESSION_SECRET, and MONGODB_URI as server-side secrets. Do not use NEXT_PUBLIC_* for them.
4. Set APP_URL to the canonical HTTPS origin users will visit. Do not use localhost, a preview URL, a trailing path, query, or fragment for production.
5. Set SMTP_HOST, SMTP_PORT, and SMTP_SECURE to the required Gmail TLS settings; set SMTP_USER and EMAIL_FROM to the permitted Gmail sender.
6. Deploy the feature through your normal review process, then check /api/health and test signup, verification, resend, recovery, reset, login, and role-scoped API access using non-production accounts.
7. Confirm the Gmail account accepted the message and separately confirm recipient inbox delivery. SMTP acceptance alone is not proof of delivery.

Vercel environment changes apply to new deployments, so deploy again after changing configuration. See [Vercel's environment-variable guide](https://vercel.com/docs/environment-variables).

## Security and production limitations

- Production requires MongoDB; the filesystem fallback is not used as persistent serverless storage.
- Rate limiting is MongoDB-backed in production and process-local during local development.
- Email sending is synchronous with the API request. Provider failures are handled safely, but network outages can delay requests.
- Forgot-password response timing is generic with a minimum duration, but provider latency can remain observable.
- SMTP acceptance is not proof of delivery or inbox placement.
- There is no MFA, CI workflow, full data export, guardian-consent workflow, or external trial notification.
- Academies share one state document, which is appropriate only for small deployments. Backups, monitoring, retention, consent, and incident procedures need to be planned before using real records at scale. Player records can contain minors' names and ages.

## Development and contribution

Keep authentication, database, and authorization changes covered by tests. Use mocked SMTP transports in automated tests; do not send real messages from the test suite. Keep secrets in local environment files or deployment settings, and never commit .env.local, real credentials, personal player exports, or generated local data.

Before proposing a change, run the tests, TypeScript check, production build, and diff check. Preserve the established KhelGrid UI and role workflows unless a change explicitly requires otherwise.

## License

All rights reserved. No permission is granted to copy, modify, redistribute, publish, or use this source code without prior written permission from the project owner. Making a repository public does not grant a license.

## KhelGrid 2.0 Phase 01 foundation

The active sport catalogue is limited to Cricket and Football. The local demo command is cross-platform: `npm run dev:local` starts Next.js on `127.0.0.1:3000`, forces local JSON storage under `.local-data/`, and clears MongoDB and SMTP credentials for the child process. The existing `appState` MongoDB document remains the persistence boundary; revision checks protect concurrent writes. Profiles, teams, memberships, seasons, legacy archives and audit records are currently versioned fields inside that document, not separate MongoDB collections. This preserves compatibility but retains the 16 MB document ceiling and means compound indexes for those entities are not available yet. The existing `rateLimits` collection is separate.

Legacy sport migration is available as a local-only dry run: `node scripts/migrate-local-sports.mjs --file=.local-data/player-profile-demo.json`. Add `--apply` only when ready to write; it writes a timestamped backup before an atomic replacement. It refuses `MONGODB_URI`, files outside the workspace, and the nested duplicate checkout. Unsupported player memberships, requests, sessions, matches, teams and academy/coach offerings are kept as full snapshots in `legacySportRecords`; existing users and audit history remain intact. JSON normalization applies this compatibility migration in memory, and the CLI supports an explicit persisted migration.

Coach team APIs support seasons, assigned coaches, squad history, captaincy and jersey numbers. Cricket and Football profile APIs store independent, validated records. Legacy free-text positions are not mapped automatically. Existing score rows remain manually recorded legacy values; no delivery/event-derived or advanced metrics are inferred from them.

## Cricket scoring foundation (Phase 02)

Cricket rules are versioned in `lib/domain/cricket/rules.ts`; match transitions and score reconciliation are centralized in `lib/domain/cricket/scoring.ts`. The initial registry includes T10, T20, one-day, multi-day, and custom presets. Competition-specific values such as players per side, innings overs, bowling quotas, extra penalties, free-hit behavior, and follow-on threshold are stored with each match. The six-ball standard over is represented as an integer legal-ball count.

Recorded deliveries are the source for scorecards and derived metrics. Career, season, format, and recent-match metrics are exposed by the Cricket analytics endpoint. Batting average, strike rate, bowling average, economy, and bowling strike rate return unavailable values when their denominators are zero. Wagon wheels and pitch maps render only delivery locations recorded by the scorer. Score corrections retain before/after events and require a reason; match updates use a revision check and the store's serialized/CAS mutation path.

The registry is an initial implementation and requires competition review before official use. Rain-reduction calculations, super overs and competition tie-breakers, non-delivery retire/return and timed-out events, full multi-fielder run-out assists, and full advanced career comparisons are not implemented in this phase. Abandoned matches are retained with an auditable no-result record; revised chase targets are coach-entered with an explanation and do not calculate a DLS target.
