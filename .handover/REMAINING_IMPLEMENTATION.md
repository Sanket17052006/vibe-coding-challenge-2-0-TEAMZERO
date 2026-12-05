# Remaining Implementation

The user explicitly approved Phases 03–05 in one autonomous task. Continue on `development`; do not re-review unrelated repository areas. Treat the checklist as open until each item is implemented and tested.

## Revised requirements (2026-12-04) ? open acceptance gaps

See USER_REQUIREMENTS_2026-12-04.md and the latest DEVELOPMENT_PROGRESS.md. Singleton application checks, invitation onboarding, approval/email gates, mock email, demo scenarios and rubric/progress foundations are implemented and tested; full acceptance is not complete.

- [ ] Database-level singleton and normalized-identity constraints; reviewed non-destructive legacy archive tooling. Preserve the deferred Mongo redesign order and do not migrate production.
- [ ] Coach account settings/email enrollment for legacy accounts; suspension/restoration/archive controls; delivery queue/retries and audit-complete notification history.
- [ ] Broader provisioning/approval/permission/concurrency and Mongo integration tests; real SMTP verification only when credentials are supplied; no production access.
- [ ] Demo goals/defense/keeper/substitution scenarios and every advanced dashboard/graph coverage; confirm updated pending-record linkage after a user-confirmed demo reset. No reset executed.
- [ ] Responsive browser validation, accessible UI review, remaining exports, release/backup/restore configuration and production readiness.

## Phase 03 — Football ecosystem

- [ ] Complete competition presets and current IFAB 2026/27 state handling: seven-player continuation/forfeit, substitution windows and half-time exceptions, youth return substitutions, goalkeeper changes, penalty shootout order/eligibility/early completion, extra-time and abandonment/result rules.
- [ ] Add stoppage/period boundaries, match clock validation, event participation, opponent/academy roster distinction and corrections covering completed/abandoned states.
- [ ] Extend attacking, crossing, passing/possession, defense and goalkeeper denominators. Add position/season/form comparisons only from recorded events; keep unavailable metrics null.
- [ ] Add tactical board/formation positions, player timeline and interactive reports based on recorded coordinates/links. Do not fabricate xG/GPS/spatial data.
- [ ] Add authenticated API tests for coach/player/scout scope, academy isolation, duplicate/concurrent scoring, stale revisions, event corrections, lineup changes and CSV permissions.
- [ ] Add Player/Scout match views and responsive visual QA; current in-app browser is unavailable.

## Phase 04 — Player development and scouting

- [ ] Version technical/tactical assessment dictionaries and role/age-band templates for Cricket and Football.
- [ ] Add assessment date/sample/unit/role details, strengths/improvement areas, feedback, editable auditable goals, progress history, development graphs and printable player reports.
- [ ] Extend training to drill plans/attendance and measured workload history/trends. No invented GPS or physical observations.
- [ ] Build a verified guardian identity and consent lifecycle before sharing youth profiles, development data or trials with Scouts. Current guard intentionally limits Scouts to adults.
- [ ] Make readiness explainable with source/sample evidence; keep development readiness, medical availability and scouting suitability distinct. Current legacy Scout threshold remains 75% attendance plus two completed matches.
- [ ] Add role/age/sport filters, watchlist management, report revision/status and trial lifecycle controls.

## Phase 05 — UI, exports and production readiness

- [ ] Complete responsive Coach/Player/Scout dashboards and loading/empty/error/success states; audit keyboard/screen-reader use and all actions.
- [ ] Add authorized PDF exports and broaden CSV reports; validate totals, provenance, privacy and spreadsheet safety.
- [ ] Complete dependency vulnerability review, auth/permission and academy-isolation tests, interrupted-save/retry tests, profiling, pagination and indexes where justified.
- [ ] Complete deployment configuration, backups/restore and rollback documentation. No deploy or production access.
- [ ] At the very end evaluate the single Mongo `appState` document and prepare a migration proposal. User deferred architecture changes; do not run production migration without approval.
- [ ] Final checks: `npm test`, `npm exec tsc -- --noEmit`, `npm run build`, `git diff --check`, authenticated local API smoke test and available browser/viewport QA.

## Constraints

No commits/pushes/deploys. Keep `main` untouched. Ignore the nested duplicate repository. Preserve historical/Cricket functionality. Do not expose credentials. No third-party paid or production data access.
