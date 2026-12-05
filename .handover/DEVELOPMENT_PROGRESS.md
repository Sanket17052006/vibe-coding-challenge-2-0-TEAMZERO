# KhelGrid Development Progress

## Post-judgement checkpoint (2026-12-05)

Competition development merged the fetched main history through 190ea24 with case-by-case conflict resolution. Reconciled Cricket averages and retained India-local dates, compatible roster restoration, demo shortcuts and the isolated hosted-login route. Trial cards now expose role-appropriate metrics. 86 tests, final build, TypeScript, demo integrity, isolated A–E API smoke and three-viewport Chrome trial checks passed. See FINAL_JUDGE_EVALUATION.md. Hosted and live MongoDB verification remain unverified.
## Competition acceptance checkpoint (2026-12-05)

Work only in the TEAMZERO competition checkout on `development`, baseline `8e8e866`. Added role-scoped Trial Squad history, player cards, comparison, replacement and permanent lock confirmation. Hosted quick login is available on an explicitly opted-in isolated demo using existing accounts. Isolated API cases A–E passed. See COMPETITION_ACCEPTANCE.md for evidence and the remaining browser, live deployment and MongoDB gates. MongoDB configuration and architecture were not changed.
## Phase 2 checkpoint (2026-12-05)

Development baseline is `df8a6eb`. Phase 2 changes are local. Trial Squads uses the existing store transaction boundary with revisions, same-date reservations, and locked score snapshots. The role-scoped API preserves the separate individual scout trial-call workflow. Football has format-sized starter selectors and separate benches. Cricket and Football restore compatible academy lineups and same-opponent opposition lineups with current attendance checks.

The regression suite passed 81 tests with local Node test isolation disabled due to sandbox child-process restrictions. TypeScript, the production build, Git whitespace check and demo integrity passed. The demo check counted 61 players, 399 fixtures and 325 sessions in the existing local dataset. An isolated JSON HTTP smoke passed demo sign-in for all three roles, five-player selection, idempotent generation, stale lock rejection, permanent lock and role-scoped API checks. A later roster/query smoke could not start after the local demo sign-in endpoint returned 404. No dependencies changed.

Release evidence still required: isolated MongoDB transaction and concurrent assignment acceptance (see REPLICA_SET_VERIFICATION.md), visual review of roster setup and Trial Squads at 1440, 768 and 390 px, and full Phase 2 acceptance scenario coverage. The in-app browser registry exposed no browser, and Playwright/Puppeteer were not installed locally. Verify both restore actions against real fixture history, empty or partially restored rosters, and the Scout/Player views in the browser.
## Latest checkpoint ? 2026-12-04

Branch `development`, HEAD `c610cf4`; all prior and current work remains unstaged/uncommitted. No commit, push, merge, deployment, branch deletion, production MongoDB access, real SMTP delivery or destructive reset occurred. Revised user scope is captured in `USER_REQUIREMENTS_2026-12-04.md`; it supersedes older multi-academy/multi-coach assumptions. **The full requested platform is still incomplete.**

Implemented in this session:

- Original problem statement verified: session attendance is roster-denominated, absent players cannot enter a match sheet, readiness is 75% + two played matches, player visibility stays self-only and Scout dashboard rows are Ready adults only. Coach and Scout sport analytics can now inspect any consenting adult in their academy, including Developing players; youth stays blocked without guardian consent.
- Login shows three labeled local demo shortcuts (Coach, Player, Scout; password `demo123`) independently of health API shape; public coach signup remains disabled. Removed the stray separator glyph between recovery links. The numbered pitch mark now animates continuously unless reduced motion is requested.
- Single-academy/coach authentication gates and store invariants inside JSON serialization / Mongo document CAS. Conflicting legacy active records fail closed and remain preserved. Public coach signup and ownership transfer are disabled. Empty ordinary storage no longer seeds demo accounts. Secret-based, rate-limited empty-installation provisioning creates one coach for both sports; email verification and recovery are reused. Database collection validators/unique indexes and legacy conflict archival tooling remain open.
- Hashed, unpredictable, single-use Player/Scout invitations, optional email restriction/expiry, revocation, bounded active invitations and rate limits. Players link a pre-existing roster record. Signup and approval check identities, linkage and token consumption within atomic mutations. Public academy codes cannot register accounts.
- Access desk with invitations, search/status filtering, email/date/player-link details, pending count, Cricket/Football/both approval, rejection and decision history. Approval requires verified email and an unexpired registration. Credential-protected registration status is available without academy access. Existing sport-request decisions remain available alongside the revised Access desk.
- Thirty-day pending expiry and ninety-day rejection archival on subsequent store mutations. Links/tokens are released while account history and identity reservations remain. No permanent purge. Suspended/archived types and access gates exist; coach suspension/restoration UI is not complete.
- Local mail adapter writes private ignored `.local-data/mail/*.json`, never SMTP. Local mode no longer bypasses verification. Gmail SSL and compatible STARTTLS settings are supported. Approval/rejection and password-change notices added. Generic reset/resend responses, token hashes/expiry/single use and reset session invalidation preserved. SMTP queue/retries and real delivery verification remain open.
- Reproducible fictional demo generator (22 profiles per sport by default, configurable 20?25), 14 fixtures, 16 training sessions, squads, season, observations, goals, workload, shortlist, trial and account-state examples. Both sports have completed, upcoming and resumable fixtures. Cricket totals/spatial plots derive from validated deliveries; Football totals/locations derive from event inputs. Sport profiles run through existing validators. `demo:seed`, `demo:check`, `demo:reset` operate on a fixed ignored local file. Seed preserves existing local files; reset is interactive and backs up first. Existing preserved files may predate the latest generator refinements; reset/restart regenerates them when explicitly confirmed.
- Cricket replay fix: a later delivery dismissal no longer invalidates a batter's earlier entry. Deterministic multi-wicket demo replay covers the regression.
- Academy assessment rubric v1 with sport/role/age-band templates, date/sample/unit inputs, bounded known metrics and progress charts grouping matching role/unit/rubric series. Youth development reads are blocked server-side pending verified guardian consent; demo youth observations are coach-only. Custom measurements remain explicitly coach-entered.
- Football shootout core enforces tied match, regulation/extra-time boundary, alternating turns, on-pitch eligibility, taker cycling, early completion and equal-turn sudden death. Shootout attempts do not count toward career goals/shots. Unequal eligible squads fail closed because referee-confirmed equalisation remains unsupported. Live minutes stop at observed event time. Below-minimum teams cannot continue or finish normally; abandonment/competition adjudication remains explicit. No claim of complete IFAB compliance.

Validation actually run:

- `npm test`: **58 passed, 0 failed**.
- `npm exec tsc -- --noEmit`: passed after latest source changes.
- `npm audit --omit=dev --json`: zero reported production dependency vulnerabilities (not a complete security audit).
- `npm run demo:seed`, `npm run demo:check`, repeated seed: passed; existing records preserved on the repeat. Interactive reset was not executed.
- `node scripts/smoke-onboarding.mjs`: authenticated local flow passed, including coach/scout/player boundaries, concurrent duplicate signup, verification replay rejection, approval gating, generic recovery, reset reuse prevention and revocation of the previous session. Two fictional smoke accounts were retained, not deleted.
- `npm run build`: passed after the final source changes (38 static-page generation steps completed). `git diff --check`: passed. No browser visual verification is implied by the build.
- Supported in-app browser bootstrap returned `Browser is not available: iab`; troubleshooting was read. No authenticated viewport screenshots or visual QA are claimed.

Local server: http://127.0.0.1:3003 (`npm run dev:local -- --port 3003`, JSON + mock email). See `LOCAL_SETUP_AND_SECURITY.md` for commands, local demo credentials, provisioning, approval and SMTP settings. The old port 3002 server was not stopped or reconfigured.

## Immediate next work

- Follow-up login/UI fixes: `npm run dev` now starts the isolated fictional demo server, making the Coach/Player/Scout one-click demo logins available locally. Registration status now uses the shared access layout and clear state cards; corrected the garbled Player join label. Local role login and registration listing were checked on port 3004. In-app browser is unavailable, so viewport screenshots are not claimed.
- Follow-up checks: `npm test` (58 passed), `npm exec tsc -- --noEmit`, `npm run build`, and `git diff --check` passed. Demo dataset integrity and all three local role login/bootstrap flows passed; a verified fictional pending registration is present for the Coach approval flow.
- Dashboard text audit: repaired mojibake across the main app UI (including headings, table metrics, session summaries, match details, and controls), corrected the damaged back control and remaining sport-request separator. No mojibake markers remain in active `app`, `components`, or `lib` TS/TSX files. Tests, typecheck, build, and diff check passed after repair. Browser visual comparison remains unavailable.

Finish the remaining revised onboarding/account administration gaps and database-level constraint proposal without production access, then continue Phases 03?05. Football equalisation/retakes/goalkeeper intervals/return substitutions/clock boundaries/forfeit regulation, youth consent identity verification, training drill plans/trends, editable audited goals/feedback, trial lifecycle, PDF exports, broad permission/concurrency/E2E tests, visual/accessibility/performance review and deployment/backup/restore remain open. Single-document Mongo redesign stays deferred until feature work is finished. Do not commit/push/deploy or discard prior changes.

## Earlier checkpoint (preserved for provenance)

﻿
## Active checkpoint

- Active branch: `development`, at `c610cf4` (`development` was fast-forwarded from the approved `feature/changes` checkpoint). `feature/changes` remains intact; `main` is unchanged.
- Current worktree contains uncommitted application changes plus handover files. No files were staged, committed, pushed, merged, or deployed.
- Do not inspect or modify a nested duplicate repository. No production MongoDB, SMTP, or data was accessed.
- User approved autonomous implementation of remaining Phases 03–05. The work below is a partial implementation checkpoint; it does not meet the complete platform objective yet.

## Verified in this checkpoint

- Football rule registry v2 identifies IFAB Laws of the Game 2026/27 Law 3; competition setup includes team size/minimum, period count/duration, bench/substitution limits, extra time and shootout configuration.
- Football match state/event engine supports lineup validation, goals/own goals, event idempotency, active participation, substitutions, cards/send-offs, basic event-derived match and career metrics, normalized shot locations, passing links, audited correction/replay, completion and abandonment.
- Football match centre integrated into Coach fixture workflows; career summaries are available in Coach, Player and Scout interfaces where authorized.
- Development observations and goals have academy/sport/role authorization, bounded inputs, audit events and youth visibility restrictions. Closed sessions record focus, planned duration and per-player workload. Duplicate workload submissions do not double-count; changed records require an audit reason.
- Readiness response separates observed developmental review, scouting eligibility and medical availability (`unknown`; no medical state is inferred).
- Scout shortlist and report API/UI is available for eligible adults. CSV exports cover attendance, academy summary, development/workload, player performance and event scorecards/matches, with spreadsheet formula protection and role scoping.
- Active app/frontend/demo-data audit found no unsupported sport names in the searched active areas. Historical archives remain preserved.
- `npm test`: 45 passed, 0 failed. `npm exec tsc -- --noEmit`: passed. `npm run build`: passed. `git diff --check`: passed at last check.
- JSON-only dev server is running at `http://127.0.0.1:3002`; `/` returned HTTP 200 and `/api/health` returned `{"ok":true,"storage":"local-development","localOnly":true}`. In-app browser was unavailable, so no authenticated interactive visual QA or screenshots were captured.

## Not complete / not verified

- Football is not yet a complete IFAB state machine: shootout attempt order/early completion, forfeits below seven, restart/time-limited substitution procedure, opportunity grouping/half-time exceptions, return substitutions and goalkeeper change intervals are incomplete or not configurable.
- Possession, crosses, xG, goalkeeper shot denominators, position-specific comparisons and broad tactical visualizations are not implemented. No estimates are fabricated.
- Cricket remains as implemented at the Phase 02 checkpoint; the remaining items in `REMAINING_IMPLEMENTATION.md` are open.
- Training entry supports focus, attendance, duration and perceived exertion, but has no drill plan, GPS/load sensors, longitudinal workload trend graph or coach feedback workflow.
- Youth scouting and player-visible assessments remain blocked until a verified guardian-consent workflow exists. Scouts see adult players only.
- Development assessments are basic manual observations; age-band evaluation templates, skill dictionaries, progress graphs and dedicated reports are incomplete.
- PDF export, broad match/season/academy report coverage, API permission/concurrency integration tests, browser/E2E tests, accessibility audit, dependency security audit, query profiling, deployment review and Mongo collection migration are incomplete.
- Single-document Mongo `appState` redesign remains deferred until the end per user instruction; no production migration was attempted.

## Exact next step

Continue Phase 03 by closing Football rule/state gaps first: review Law 3 2026/27, model event grouping and goalkeeper participation explicitly, complete tie-break/forfeit transitions, then add API authorization/concurrency tests. Keep this document current after the next major module. Do not commit or push.

## 2026-12-04 UI, scorecard and scouting follow-up

- Fixed live Cricket scorecard batter-side selection so an innings total and batting rows refer to the same innings. Added explicit batting-runs + extras reconciliation and made the batter column fit the card rather than forcing a horizontal overflow.
- Local demo bootstrap now identifies the academy as Dumka Sports Academy, maps generic/fictional player labels to plausible sample names without changing player IDs or score events, marks all generated records as sample data, and strips the seed's generated shot/pitch/event locations from read responses. Original local scores/events remain persisted; presentation omits synthetic spatial markers.
- Access registration/invitation and development controls now use consistent, responsive styled fields. Replaced the broken hero ball glyph.
- Added a Football scouting assistant for Coach/Scout. It filters by role (DM/CDM, CB, GK), ranks requested recorded event traits (recoveries, duel/tackle win rates, interceptions, passing, saves), explains peer-median comparisons and strengths/development areas, and withholds rates below documented sample thresholds. Scout access remains adult-only. It is event-derived and does not call a generative AI service.
- Verification: `npm exec tsc -- --noEmit` passed; `node --experimental-strip-types --test --test-concurrency=1 --test-isolation=none tests/*.test.mjs` passed 60/60; `git diff --check` passed. Default `npm test` was attempted but Node's Windows worker spawn failed with `EPERM`; same suite passed in single-process mode. No browser visual QA was available. Production build was not rerun in this follow-up.

## 2026-12-04 refinement continuation

- Applied shared control, focus, card, table and responsive layout rules across the main workspace. The Players page now keeps its directory first and shows development/career tools in an opened player context. All Sports deduplicates by player ID; Cricket and Football analytics receive the active sport-scoped roster and start with a valid eligible player.
- Expanded deterministic demo generation to 30 primary players per sport, four seasons (2023–2026), 202 fixtures including two resumable matches plus upcoming fixtures, and 320 closed training sessions. Match totals still come from the existing Cricket and Football event engines. All 60 generated names are unique. The existing ignored local demo file was preserved and therefore still contains the older 44-player seed; a safe merge/upgrade is outstanding.
- Verification: single-process full suite 60/60 passed; `npm exec tsc -- --noEmit` passed; production `npm run build` passed outside sandbox after the default attempt hit worker `EPERM`; `git diff --check` passed. Browser viewport QA remains unavailable.
- Outstanding professional-refinement requirements include richer position-specific event histories, multi-format Cricket seasons, complete player/match navigation, chart labels and spatial visualisations, advanced filters/leaderboards/comparison, wider allowlisted assistant queries, safe migration of the existing local demo, and desktop/tablet/mobile visual QA. Preserve youth Scout restrictions and all historical data.

## 2026-12-04 usability refinements

- Matches now has a sport filter alongside search/status, keeps scheduled fixtures first, and opens a selected fixture in a focused view with a visible return-to-list control. The match-specific score desk follows the selected/filtered fixture.
- Football setup now uses clear, counted checkbox lists for the starting XI and optional substitutes. Competition-rule overrides are collapsed under an optional section; the standard setup stays prominent.
- Overview performance can switch between Cricket and Football analytics when both sports are active. Player profiles separate overview, attendance/session history, and match performance into distinct views.
- Enlarged and increased contrast for player-profile back navigation and account-page links. Cricket's ball-by-ball event record remains available in a collapsed section with a plain-language explanation.
- No application tests, typecheck, build, or browser verification were run for this UI-only change. Existing unrelated `next-env.d.ts` modification was preserved and excluded from the commit.

- Follow-up after verification review: Cricket XI selection now uses a counted checkbox roster with a clear exact-player requirement, and blocks saving until both XI counts match. Format overrides are grouped under optional rules. All existing controls and delivery correction/location features remain available.
- Re-ran after this follow-up: `npm test` passed 60/60, `npm exec tsc -- --noEmit` passed, and `npm run build` passed. The build regenerated `next-env.d.ts`; restored its prior local `.next-dev` reference afterward and left it out of staging.

## 2026-12-04 active demo refresh checkpoint

- Switched the clean outer worktree to `development`. Local and origin development histories are divergent; no Git history changes were made. The active ignored JSON demo file was upgraded with timestamped backups after checking that all roster, match and session IDs were generated demo IDs. Two user-created local demo player accounts, linked roster IDs, invitations, tokens and audit history were preserved.
- Active local demo now has 60 uniquely named players, four seasons, 392 fixtures (179 completed Cricket and 209 completed Football), and 320 closed training sessions. Established Cricket appearance distribution is 53/71/72 min/median/max; Football is 62/83/84. The generated event data includes 12,900 Cricket shot directions, 22,039 Cricket pitch locations and 10,046 Football event locations. These are synthetic demo events, not tracking measurements.
- The Cricket match API and bootstrap no longer strip generated demo locations. Cricket scorecard now shows batter strike rate and bowler economy, wides and no-balls; the run chart has explicit units and provenance. Cricket/Football analytics revalidate the selected player against the eligible roster when sport context changes.
- `npm exec tsc -- --noEmit` and `node --experimental-strip-types scripts/demo.mjs check` passed after these changes. Full browser QA, profiles, portraits, assistant expansion, position-specific match distributions and final build remain outstanding.

## 2026-12-04 portrait and profile checkpoint

- Added 60 local illustrated SVG demo portraits under `public/demo-portraits`, with sport-specific jersey colours and distinct seeded IDs. All 60 active demo roster records reference an existing local asset. The safe demo upgrade retains manually uploaded photos and existing account links. Player cards, profiles, tables, Cricket scorecards and Football player cards use the same portrait field.
- Added Overview, Match history and Development tabs to the individual player profile. Selected Cricket/Football analytics are scoped to the player and registered sport. Scorecard batting includes strike rate; bowling includes economy, wides and no-balls from event-derived values. Shared image and tab CSS improves density and fit.
- Browser plugin was retried per its skill; `agent.browsers.list()` returned an empty list, so rendered desktop/mobile QA and screenshots remain unavailable. TypeScript passed; full single-process suite passed 60/60; active demo integrity check passed (60 players, 392 fixtures, 320 sessions); production build passed; `git diff --check` passed.
- Remaining acceptance gaps: portraits are stylised SVG illustrations rather than photorealistic, and broad assistant queries, leaderboards, richer tactical visuals, complete professional match tabs and viewport QA are not complete. No commit, push, merge or production access in this checkpoint.

## 2026-12-04 workflow polish

- Matches now has a bounded list, monthly calendar, status tabs and fixture filters. Scheduling accepts active academy squads, repeat opponents, time, competition and format. The server checks duplicate fixtures and same-time squad conflicts.
- Cricket has quick delivery buttons, optional detailed inputs, recent deliveries and audited undo. Corrected finalisation to use the newly saved state. Cricket and Football publish completed results and player score rows to the dashboard. Cricket career statistics now distinguish did-not-bat from a zero-ball not-out and use innings IDs for React list keys.
- Both sports have equivalent Overview performance entry points. Player profiles separate statistics, match history, training and development. The photo endpoint now accepts the documented image size for the signed-in player updating their own record.
- Training uses a compact session picker and a bulk action that marks only unmarked players. Scouting supports scoped historical dates and strict threshold comparisons. Fixture lists receive lightweight match metadata while detailed match data remains on its match endpoint.
- An isolated copy of the demo was used for HTTP and installed Chrome checks. The active dataset passed integrity validation with 60 players, 395 fixtures and 321 sessions. Existing records account for the difference from the original 392-fixture, 320-session seed. The active file was left in place.
- Remaining acceptance work includes guided lineup and position assignment, richer post-match import and summary workflows, complete comparison and chart coverage, and visual QA of remaining pages. Existing future-dated completed demo fixtures and repetitive scorelines were observed. A targeted data repair should preserve recorded matches and user-created records.
- Verification passed in Chrome at 1440 and 390 pixels for Coach login, fixture pagination, the scheduling dialog and the Football match centre. Player photo upload above 32 KB persisted after reload. A Scout Cricket query returned ranked data. The final smoke run reported no console errors after fixing duplicate innings keys. Screenshots are in the ignored local data folder with the prefix `polish-`.
- The isolated API workflow passed schedule and duplicate checks, Cricket scoring and undo, Football scoring, completed totals in bootstrap, bulk attendance, session closure and assessment persistence. Full single-process tests, TypeScript, production build, demo integrity and whitespace checks passed.
- For additional rendered QA, open a Cricket fixture on mobile and record a wide at an over boundary, inspect the advanced wicket dialog, and check training and development on tablet. Verify full lineup editing, scorecard import and Scout trial actions separately.

## 2026-12-05 security and Round 2 checkpoint

- Active branch is development. The prior merge attempt was aborted before this checkpoint. No commit, push, merge, deployment or production access occurred.
- Fixed Scout Ready-per-sport enforcement in bootstrap, sport analytics, query candidates and shortlist endpoints. Private development CSV exports reject Scouts, and youth player development exports are blocked. Summary Cricket appearances now count toward readiness.
- Advanced Cricket and Football setup and scoring require same-date, same-sport closed attendance with participants marked Present. Future match scoring and future session closure are rejected. Earlier Cricket innings corrections reject edits after a dependent innings exists, preventing stale chase targets. Audited latest-delivery undo remains supported.
- Cricket scorecards have explicit innings/team selection defaulting to academy batting, using stable home/away identity. DNB is separate from a zero-ball not-out. Corrected sport format casing, compound numeric query criteria and ranges. Added shared sport display labels.
- Corrected shortlist form layout, Football score header spacing, Cricket event chip separation and demonstration banner wrapping from the supplied screenshots. Added a reusable Cricket/Football emblem. Refresh sequence checks prevent an older bootstrap response overwriting a newer one.
- Date maintenance backed up the isolated JSON file and shifted only generated historical fixtures/sessions into the past. A repeat dry run reported zero required shift. User-created records were preserved. Generator dates now follow the application date, and integrity tests detect future completed records.
- MongoDB storage now has domain collections and independent innings/event/correction documents. Transactional writes apply document deltas and protect singleton invariants. Offline migration reconciliation passed against the current local JSON file. Live MongoDB/index/concurrency/migration execution remains unverified because a local replica set is unavailable. Production requires explicit reviewed migration before writes. See ROUND2_STORAGE_AND_SECURITY.md.
- Actual checks passed: npm test (66/66), TypeScript through the production build, production build, targeted API negatives for attendance and Scout privacy/readiness, and installed Chrome at desktop/mobile for login, fixture browsing, scheduling dialog, match view, player photo persistence and Scout Cricket query. Final browser smoke recorded no console errors. npm audit reported zero installed dependency advisories, with no dependency upgrades.
- Remaining acceptance gaps include full historical correction replay across innings, saved opposition roster workflow, explicit captain/batting-order setup, complete interactive chart coverage, role-aware synthetic event repair and full MongoDB replica-set verification. No full Round 1 score is claimed. Exact original criteria for the other fourteen numbered review items were not supplied.

## 2026-12-05 final acceptance gate

- Re-ran npm test (66 passed), TypeScript, production build, active demo integrity (61 players, 398 fixtures, 323 sessions), npm audit (zero advisories) and git diff --check. Offline Mongo migration reconciliation passed.
- Reused the previously verified desktop/mobile Chrome smoke and direct API security checks for unchanged workflows.
- Release remains blocked on actual MongoDB replica-set migration, transaction, unique-index and concurrency verification. Local mongod and mongosh are unavailable. Remaining required roster/analytics workflows and the complete 18-item acceptance evidence remain incomplete as detailed above.
- Conditional release operations were not performed because the acceptance gate is not satisfied.
