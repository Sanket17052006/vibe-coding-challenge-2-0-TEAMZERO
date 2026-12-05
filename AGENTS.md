# KhelGrid Engineering Instructions

- Start with `.handover/SESSION_HANDOVER.md`; inspect only relevant context and files. Avoid repeating completed analysis.
- Work only in this outer worktree, on `development`. Ignore any nested duplicate `test-khelgrid`: do not enumerate, inspect, modify or stage it. Do not modify `main`.
- Current approved scope: implement `.handover/USER_REQUIREMENTS_2026-12-04.md` and finish Phases 03, 04 and 05 autonomously as listed in `.handover/REMAINING_IMPLEMENTATION.md`. New requirements supersede older conflicting architecture. User declared Phases 00–02 complete; preserve their work.
- Only Cricket and Football may be active. Preserve/archive history. Use centralized versioned rules; distinguish universal laws from configurable competition rules; validate server-side state transitions, participation, limits, edge cases and permissions.
- Preserve raw source events. Handle missing/unknown/insufficient data and zero denominators distinctly. Never fabricate metrics or visualizations. Audit corrections and recalculate affected data; deduplicate submissions and detect stale/concurrent updates.
- Protect academy isolation, accounts and youth data. No verified guardian consent workflow exists; Scout access to minors remains blocked. No production MongoDB/SMTP, paid third-party data or secrets.
- The user deferred the single-document Mongo redesign until the end; do not access production or perform migrations.
- Preserve valid local work. Do not commit, push, merge or deploy without approval. Do not delete branches.
- At major checkpoints update `.handover/DEVELOPMENT_PROGRESS.md`. At completion run `npm test`, `npm exec tsc -- --noEmit`, `npm run build`, `git diff --check`; report only checks actually run. Browser screenshots require available supported browser tools.
- User requests low token/credit usage: concise progress, targeted inspection, no redundant builds or analysis.

- Product architecture: one active academy and exactly one authorised coach managing both Cricket and Football. Public coach signup, additional academy creation, coach invitations and ownership transfer are prohibited. Use empty-installation provisioning and existing recovery. Preserve conflicting legacy records; fail closed pending explicit archive review.
- Player/Scout onboarding uses hashed, single-use invitations. Players link pre-existing records; pending accounts require both email verification and coach approval. Local development must preserve those gates.
- Demo commands target only `.local-data/fictional-demo.json`; never seed production. Local mail is written to ignored `.local-data/mail/`, never sent. Reset requires interactive confirmation and retains a backup.
