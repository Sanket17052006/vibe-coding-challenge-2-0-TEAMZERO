# KhelGrid Project Context

## Product

KhelGrid is a Cricket and Association Football academy management, player development and scouting application. Only Cricket and Football are supported active sports; unsupported historical records are archived and retained.

## Revised architecture (2026-12-04)

One active academy, one authorised coach for Cricket and Football. No public coach registration, extra academy creation, coach invitations or ownership transfer. Use hashed single-use player/scout invitations, email verification and atomic coach approval. Full user requirements are in `USER_REQUIREMENTS_2026-12-04.md` and override older conflicts. Demo data is explicitly fictional and isolated from genuine records.

## Architecture

- Next.js 15 App Router, React 19, TypeScript, MongoDB-backed JSON state and local JSON demo mode.
- Most data is stored in the single Mongo `appState` document. This is known to limit write scalability and concurrency; user asked to defer redesign until all feature work is done. No production data has been accessed.
- Server routes enforce academy and role boundaries. Use the centralized domain rule/scoring modules and immutable raw event records for derived metrics.
- Cricket Foundation, separate sport profiles, migration archive, teams/seasons, Cricket scoring/analytics and demo baseline were already present at the approved checkpoint. Continue from them without restarting.

## Current checkpoint

- `development` is active at the approved `c610cf4` feature implementation checkpoint. User approved a fast-forward-only transition from `feature/changes`; the feature branch remains unchanged. `main` is untouched.
- Current Football, development, readiness, training, scouting and reporting changes are described in `.handover/DEVELOPMENT_PROGRESS.md` and still uncommitted.
- User approved implementation of remaining Phases 03–05 autonomously. Full delivery remains incomplete. Follow `.handover/REMAINING_IMPLEMENTATION.md`.
- No commit, push, merge, deployment or production data access is authorized by the current request.

## Hard engineering rules

- Keep all active sport selections and routes limited to Cricket and Football. Preserve unsupported historical data without exposing it in active flows.
- Universal sport laws and competition variations must be separated in versioned registries. Validate on the server, model match/innings/participation transitions, block impossible events, handle retries and stale writes, and audit corrections.
- Store integer legal-ball counts for Cricket. Reconcile source events, scorecards and derived metrics after corrections. Use actual inputs only. Represent zero denominators and missing samples explicitly.
- Do not fabricate analytics, coordinates, xG, medical status, GPS/workload measurements or rankings.
- Maintain academy isolation, role authorization, youth privacy/consent, responsive accessible UI, API validation and practical limits.
- Local JSON demo only; no production database or real email. Do not reveal credentials. Ignore the nested duplicate checkout.

## Quality commands

`npm test` · `npm exec tsc -- --noEmit` · `npm run build` · `git diff --check`.

The last checkpoint passed 45 automated tests, TypeScript, production build and diff-check. In-app browser control was unavailable; only local HTTP smoke testing was completed. Re-run the checks after new code.
