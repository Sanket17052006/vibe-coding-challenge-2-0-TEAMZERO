# Round 2 storage and security checkpoint

MongoDB reads use domain collections after the kg_layout marker is installed. Writes use transactions, a revision guard, document deltas and singleton validation. Cricket innings, deliveries and corrections and Football events have separate documents. Local JSON demonstration storage continues independently.

## Migration

Use a transaction-capable MongoDB replica set. Stop application writers during migration. No live database migration was executed. The maintenance command permits loopback MongoDB only. Production migration requires separately authorised execution.

    node --experimental-strip-types scripts/migrate-mongo-domains.mjs --file .local-data/fictional-demo.json

The command above performs an offline reconciliation without changing data. For a local Mongo source, configure MONGODB_URI and MONGODB_DB privately, then run the script without --file for a dry run. Add --apply only after checking the dry-run result. Use --empty --apply for an empty installation.

Apply creates a private local backup, installs indexes and writes domain records and the layout marker within a transaction. It checks that the legacy source stayed unchanged and reconstructs the records before committing. Transaction failure rolls back writes. The original appState document remains. Re-running apply after the marker exists performs no further writes.

For rollback before accepting domain writes, stop writers and restore the previous release with the retained legacy source or backup. After accepting new domain writes, export and reconcile the latest domain records first. The original document will be stale.

## Verification limits

- Codec round trips and a local JSON migration dry run passed. MongoDB transaction, index installation, interruption and concurrency tests require a local replica set. Local MongoDB binaries are unavailable here.
- Reads still assemble academy state in memory. Writes update changed documents. Dedicated per-page Mongo queries remain further work.
- Account logic checks token expiry. Rate-limit documents retain their existing TTL index. Invitation and token history is retained.
- Legacy identity or singleton conflicts fail migration and require explicit archive review.

## Security corrections

- Scout analytics, statistical queries and shortlist writes require adult eligibility and Ready status for the requested sport.
- Development CSV exports reject Scouts and youth player requests.
- Advanced lineup APIs require closed same-date, same-sport attendance with each participant Present. Scoring checks attendance again. Future scoring and future session closure are rejected.
- Summary-recorded Cricket appearances count toward readiness.
- Cricket corrections reject edits to earlier innings once a later innings exists. Dependent replay remains required for that workflow.
- Demo shortcut credentials now reside in a local-only server route. Production and non-demo academies cannot use it.

## Competition reassessment

The supplied request identifies criterion 02 as MongoDB architecture, 15 as password/key safety, 16 as persisted versus sample data, and 17 as supported sport scope. These remain Partly Met pending the integration and acceptance gates above. The exact original wording and numbering of the other fourteen criteria is unavailable in the supplied material. A complete eighteen-item score is therefore unverified.

Provisioning requires private KHELGRID_PROVISION_TOKEN, SESSION_SECRET, MONGODB_URI, MONGODB_DB and the existing SMTP configuration. The existing provisioning endpoint accepts the initial username and password server-side, stores a password hash, and requires initial email verification. Later ordinary login does not send verification emails each time.
