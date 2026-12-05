# KHELGRID 2.0 — CONTEXT RECOVERY, NEW REQUIREMENTS AND COMPLETE DEVELOPMENT

You are taking over the ongoing development of KhelGrid 2.0 from a previous development session.

This project already contains substantial implementation. Do not restart the project, discard existing changes or repeat completed work.

## 1. Recover Complete Project Context

Read `AGENTS.md` and every file inside the `.handover/` directory, including:

- PROJECT_CONTEXT.md
- DEVELOPMENT_PROGRESS.md
- SPORTS_RULES_AND_METRICS.md
- REMAINING_IMPLEMENTATION.md
- SESSION_HANDOVER.md
- Any additional handover documents.

Understand the complete project vision, approved technical blueprint, architecture, database structure, sporting rules, statistical formulas, UI/UX requirements, implementation decisions, edge cases and pending tasks.

## 2. Recover the Latest Implementation Status

At the end of this prompt, I will paste the latest requested changes and implementation report from the previous development session.

This information may be newer than the handover documents.

Reconcile it with:

- Existing handover documentation.
- Current Git status.
- Active branch and commit history.
- Modified and untracked project files.
- Actual implementation in relevant source files.

Identify completed, partially completed and pending functionality.

Treat the actual codebase and verified test results as evidence of implementation.

Preserve all valid existing work.

The new requirements in this prompt supersede conflicting requirements in the older handover documents.

## 3. Revised Product Architecture — Single Academy, Single Coach

This is a critical change to the product architecture.

KhelGrid is strictly intended for a single sports academy managed by one authorised coach who coaches both:

- Cricket.
- Football.

It is not a multi-academy or multi-coach SaaS platform.

Review the existing architecture and simplify conflicting functionality accordingly.

### Academy and Coach Restrictions

- Maintain one active academy.
- Maintain exactly one authorised active coach account.
- The same coach must manage both Cricket and Football.
- Prevent public coach registration.
- Prevent creation of additional coach accounts.
- Prevent creation of additional academies.
- Prevent players and scouts from assigning themselves coach privileges.
- Remove unnecessary multi-coach management interfaces.
- Remove unnecessary academy creation and academy switching workflows.
- Remove coach invitation and ownership-transfer workflows that conflict with the single-coach architecture.
- Enforce these restrictions at the backend and database levels, not merely by hiding buttons.
- Protect against concurrent requests attempting to create multiple coach accounts.
- Provide a secure initial coach provisioning mechanism without hardcoded production credentials.
- Ensure the existing coach can recover access securely.

Preserve valid historical data and existing authentication safeguards.

If existing records contain multiple academies or coaches, identify and safely archive or migrate them. Do not permanently delete records without approval.

Retain the Scout role and existing scouting functionality unless explicitly instructed otherwise, while ensuring scouts cannot manage the academy or create coach accounts.

## 4. Secure Player Registration and Coach Approval

Redesign or refine the player onboarding process to prevent unauthorised accounts, duplicate player records and unnecessary database growth.

### Recommended Registration Workflow

1. The authorised coach generates or provides a secure academy invitation code.
2. A prospective player enters the invitation code during registration.
3. The system validates the invitation before creating a pending registration.
4. The player enters the required information.
5. The player verifies their email address through SMTP.
6. The registration appears in the coach's Pending Approvals section.
7. The coach reviews the player's information.
8. The coach approves or rejects the registration.
9. Upon approval, the system creates or links the appropriate player profile.
10. Only approved and email-verified players receive access to the player dashboard.

Do not grant academy access merely because an account has been registered or an email address has been verified.

### Invitation Code Management

Implement:

- Secure, unpredictable invitation codes.
- Optional expiry dates.
- Revocation.
- Usage restrictions.
- Rate limiting.
- Coach-only generation and management.
- Protection against brute-force guessing.
- Secure token storage where applicable.

Evaluate whether reusable academy codes or individual single-use player invitations are most appropriate.

Prefer single-use invitations for pre-existing player records and controlled onboarding.

### Duplicate Prevention

Prevent:

- Multiple active accounts using the same normalised email.
- Multiple accounts linked to the same player ID.
- Duplicate pending registrations.
- Repeated registration requests for approved players.
- Duplicate player profiles when linking an existing academy record.
- Unauthorised account creation through direct API requests.
- Concurrent duplicate registration submissions.

Use appropriate unique database constraints and server-side validation.

Do not treat matching names alone as proof of duplicate identity.

Pending registration records should have an appropriate expiry and cleanup policy to prevent indefinite database growth.

Rejected registrations must follow a documented retention policy.

### Coach Approval Dashboard

Create a professional player approval interface containing:

- Pending registration requests.
- Player name.
- Requested sport or sports.
- Email verification status.
- Registration date.
- Existing player-record linkage, if applicable.
- Approve action.
- Reject action.
- Search and filtering.
- Pending request count.
- Approval history.

Allow the coach to approve Cricket, Football or both sports according to the player's actual participation.

Approval operations must be atomic, authorised and auditable.

### Account Statuses

Support clear account states such as:

- Pending email verification.
- Pending coach approval.
- Approved and active.
- Rejected.
- Suspended.
- Archived.

Handle account transitions consistently.

Pending players may access only necessary verification, registration-status and account-recovery functions, not protected academy data.

An invitation code must never bypass coach approval.

## 5. SMTP Email Verification and Account Recovery

Implement or complete secure SMTP-based account recovery for players and the authorised coach.

Inspect the existing Nodemailer and authentication implementation before introducing new dependencies.

Reuse existing valid email verification and password recovery functionality wherever possible.

### Required Functionality

- Email verification after registration.
- Resend verification email.
- Forgot password.
- Secure password reset email.
- Password reset page.
- Expiring, single-use reset tokens.
- Password reset confirmation.
- Registration approval notification.
- Registration rejection notification, where appropriate.

Use configurable SMTP environment variables.

Support Gmail SMTP using an appropriate app password or another compatible SMTP provider.

Never hardcode or expose SMTP credentials.

### Security Requirements

- Store password reset tokens securely as hashes.
- Generate cryptographically secure tokens.
- Enforce token expiry.
- Prevent token reuse.
- Apply authentication and email-request rate limits.
- Prevent account enumeration.
- Use generic account recovery responses.
- Invalidate existing sessions after a successful password reset where appropriate.
- Validate password strength.
- Prevent open redirects and malicious reset URLs.
- Never send passwords through email.
- Never log sensitive tokens or credentials.

Password recovery must not bypass academy approval or restore access to suspended accounts.

### Local Development

Provide a safe development email mode using mocked SMTP delivery or a local email-testing service.

Do not send real emails during automated tests.

Provide clear setup instructions for enabling real SMTP delivery when I supply the credentials.

Document required environment variables without including actual secret values.

## 6. Comprehensive Mock Data and Demonstration Mode

This requirement is essential for demonstrating the complete website.

Without meaningful player records, match history and statistics, it is difficult to demonstrate KhelGrid without repeatedly creating accounts, players, teams and match records manually.

Implement a complete, realistic and reusable demonstration dataset for both Cricket and Football.

### Demo Academy

Create one fictional demonstration academy with:

- One authorised demo coach managing both sports.
- Cricket squads.
- Football squads.
- Demo players.
- Demo scout account or accounts where useful.
- Training sessions.
- Attendance history.
- Match history.
- Player development records.
- Scouting records.
- Trial requests.
- Pending player registration requests.

### Cricket Demo Data

Generate approximately 20–25 fictional Cricket player profiles, adjustable through seed configuration.

Include a realistic mix of:

- Specialist batters.
- Fast bowlers.
- Spin bowlers.
- All-rounders.
- Wicketkeepers.

Generate sufficient consistent historical data to demonstrate:

- Batting averages.
- Strike rates.
- Runs and boundaries.
- Wickets.
- Bowling averages.
- Economy rates.
- Bowling strike rates.
- Fielding contributions.
- Match scorecards.
- Partnerships.
- Fall of wickets.
- Recent form.
- Season and career statistics.
- Training attendance.
- Readiness.
- Wagon wheels.
- Bowling pitch maps.
- Run progression graphs.
- Player comparisons.

Create realistic completed matches, upcoming fixtures and at least one resumable in-progress match where supported.

Generate valid delivery events from which statistics are calculated.

Do not independently generate random scorecard totals that contradict the underlying deliveries.

### Football Demo Data

Generate approximately 20–25 fictional Football player profiles, adjustable through seed configuration.

Include:

- Goalkeepers.
- Centre-backs.
- Full-backs.
- Midfielders.
- Wingers.
- Forwards.

Generate consistent historical records demonstrating:

- Goals.
- Assists.
- Shots.
- Shots on target.
- Passing accuracy.
- Tackles.
- Interceptions.
- Clearances.
- Duels.
- Saves.
- Clean sheets.
- Minutes played.
- Formations.
- Substitutions.
- Match timelines.
- Shot maps.
- Action heatmaps.
- Passing networks.
- Skill assessments.
- Player comparisons.
- Recent form.
- Season statistics.
- Readiness and scouting.

Generate underlying match events, player participation intervals and spatial event records where necessary.

Ensure all statistics reconcile with those events.

### Meaningful Demonstration Scenarios

Include fictional examples of:

- High-performing players.
- Developing players.
- Players with inconsistent recent form.
- Players with strong attendance.
- Players with low attendance.
- Players with insufficient performance data.
- Newly registered players.
- Pending player approvals.
- Approved players.
- Rejected or suspended accounts.
- Dual-sport players.
- Scout shortlists.
- Trial requests.
- Completed and upcoming matches.

Ensure the demonstration dataset meaningfully exercises every major graph, dashboard, filter and player-development feature.

### Demo Data Integrity

All mock data must follow the actual Cricket and Football sporting rules and statistical engines.

For example:

- Standard Cricket overs contain six legal deliveries.
- Wides and no-balls are handled correctly.
- Cricket innings totals reconcile.
- Batting and bowling statistics reconcile.
- Football starting lineups respect configured limits.
- Football player events correspond to valid participation intervals.
- Goals, assists, shots and match scores remain consistent.
- Percentages never exceed valid mathematical limits.

Do not bypass application validation simply to populate demo dashboards.

### Seed and Reset Mechanism

Implement safe, documented commands for:

- Creating the complete demo dataset.
- Checking demo data integrity.
- Resetting demo data.
- Recreating identical or reproducible demo records.

Use deterministic seeded generation where practical.

Make seed operations idempotent so repeated execution does not create duplicate players, teams or matches.

Reuse the existing demo seeding functionality where appropriate.

Provide convenient commands such as:

- npm run demo:seed
- npm run demo:reset
- npm run dev:local

Adapt command names to the existing project conventions.

### Demo Safety

- Clearly label demonstration data as fictional.
- Keep demo data isolated from production data.
- Never seed production databases automatically.
- Restrict reset commands to explicitly recognised demo environments.
- Require confirmation before destructive demo resets.
- Never use real personal information.
- Never send actual emails to mock player addresses.
- Keep demo credentials isolated from production authentication.
- Ensure mock graphs use internally consistent synthetic records, not hardcoded chart values.

The demonstration environment should be immediately presentable without requiring manual creation of dozens of players or match records.

## 7. Continue All Remaining Development

After recovering context and integrating the new requirements, complete all outstanding approved functionality from the previous sessions.

Maintain the KhelGrid 2.0 product vision:

- Exclusive Cricket and Football support.
- Professional scoring engines.
- Accurate statistical calculations.
- Professional graphs and visualisations.
- Player development and skill assessments.
- Explainable readiness.
- Scouting and player comparisons.
- Trial management.
- Premium responsive UI/UX.
- Reports and exports.
- Security and data integrity.
- Performance optimisation.
- Deployment readiness.

Preserve all completed Cricket and Football functionality.

Remove active functionality for unsupported sports.

Do not fabricate real performance measurements, rankings, GPS data, xG or spatial analytics.

Clearly distinguish synthetic demo records from genuine academy data.

Enforce all practical sporting limits and edge cases server-side.

## 8. User Interface Requirements

Update the website to reflect the single-academy architecture.

### Coach Dashboard

Include:

- Academy overview.
- Cricket and Football selection.
- Player management.
- Pending player approvals.
- Invitation management.
- Teams and squads.
- Training and attendance.
- Match centres.
- Performance analytics.
- Player development.
- Scouting and trials.
- Reports.
- Account settings.

### Player Dashboard

Include:

- My profile.
- Cricket or Football performance.
- Career statistics.
- Recent form.
- Match history.
- Training history.
- Development goals.
- Readiness.
- Achievements.
- Trial opportunities.
- Account settings.

### Authentication Interfaces

Provide professional interfaces for:

- Player registration.
- Academy invitation verification.
- Email verification.
- Pending coach approval.
- Login.
- Forgot password.
- Password reset.
- Registration rejection.
- Account suspension.

Remove public coach signup and additional academy creation options.

Maintain consistent, premium design across desktop, tablet and mobile layouts.

## 9. Autonomous and Credit-Efficient Implementation

You are authorised to complete the newly requested changes and all remaining previously approved requirements autonomously.

Implement in logical dependency order:

1. Recover context and verify the current checkpoint.
2. Establish the single-academy and single-coach restrictions.
3. Complete secure player registration and coach approval.
4. Implement or verify SMTP account recovery.
5. Complete outstanding Cricket and Football functionality.
6. Implement realistic, consistent demo data.
7. Integrate demo records with all dashboards and visualisations.
8. Complete UI/UX refinement.
9. Perform final testing and deployment preparation.

Optimise token and credit consumption.

- Inspect only relevant files.
- Reuse existing valid implementations.
- Avoid repeated repository reviews.
- Avoid lengthy planning and progress narration.
- Do not restart completed work.
- Use targeted tests during development.
- Run comprehensive checks at meaningful milestones.
- Fix regressions within the approved scope.
- Do not request approval for routine engineering decisions.

Prioritise actual implementation over narration.

## 10. Git and Workspace Restrictions

- Work exclusively on the development branch.
- Verify the active branch before modifying files.
- Ignore the nested duplicate test-khelgrid repository.
- Preserve all existing uncommitted changes.
- Do not modify main.
- Do not reset or clean the repository.
- Do not delete historical records permanently.
- Do not commit, push, merge or deploy without explicit approval.
- Do not access production databases.
- Do not expose credentials.

If the active branch is not development, safely resolve the branch alignment without losing existing work. Stop if divergence or conflicts require my decision.

## 11. Testing and Acceptance Criteria

Test all existing and newly implemented functionality.

Specifically verify:

- Only one active academy can exist.
- Only one authorised active coach can exist.
- Additional coach registration is rejected.
- Unauthorised academy creation is rejected.
- Cricket and Football are the only supported sports.
- Invalid or expired invitation codes are rejected.
- Duplicate registration is prevented.
- Pending players cannot access protected academy data.
- Email verification alone does not grant access.
- Coach approval correctly activates eligible player accounts.
- Rejected and suspended accounts cannot gain unauthorised access.
- Password recovery works securely.
- Expired and reused reset tokens are rejected.
- Password recovery does not bypass account restrictions.
- Demo seeding is repeatable without duplicates.
- Mock match events follow sporting rules.
- Demo scorecards and statistical calculations reconcile.
- All graphs render with meaningful demo data.
- Existing functionality remains operational.
- All applicable automated tests pass.
- TypeScript validation passes.
- Production build passes.
- Responsive layouts are verified wherever browser tools are available.

Do not mark incomplete or unverified functionality as complete.

## 12. Maintain Persistent Context

Update AGENTS.md and the relevant .handover files with the revised product architecture and new requirements.

Maintain accurate records of:

- Completed features.
- Single-academy and single-coach architecture.
- Player registration and approval decisions.
- SMTP implementation.
- Demo dataset configuration.
- Pending requirements.
- Latest implementation decisions.
- Modified files.
- Test results.
- Known issues.
- Exact development checkpoint.
- Immediate next implementation task.

Ensure future development sessions can resume without needing this conversation.

## 13. Final Completion Report

At completion, provide a concise report containing:

- Implemented features.
- Remaining limitations.
- Test results.
- Local website URL.
- Demo setup and reset commands.
- Demo account access instructions.
- Coach approval workflow.
- SMTP configuration instructions.
- Production readiness.
- Unresolved issues.

Do not stop after reviewing the context or presenting a plan.

Begin actual implementation once the latest checkpoint is established.

---

# LATEST CONTEXT FROM PREVIOUS DEVELOPMENT SESSION

The following contains the latest requested changes, implementation progress, technical decisions and pending tasks.

Reconcile this information with the existing handover documents and actual codebase.

[PASTE THE LATEST CONVERSATION, REQUESTED CHANGES AND IMPLEMENTATION REPORT HERE]

---

Recover the context, apply the revised requirements and continue building the complete KhelGrid platform directly from where the previous session stopped.
