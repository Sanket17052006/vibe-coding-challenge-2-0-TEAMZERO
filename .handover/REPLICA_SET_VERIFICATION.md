# Isolated MongoDB release gate

No mongod, mongosh or Docker executable is installed in the current environment. Replica-set migration, index enforcement, transaction rollback and concurrency verification cannot be executed here. Offline codec reconciliation does not satisfy this gate.

On a machine with Docker Desktop available, run the following in PowerShell. The container uses a dedicated local database and loopback-only port.

    docker run -d --name khelgrid-round2-mongo -p 127.0.0.1:27019:27017 mongo:8.0 --replSet rs0 --bind_ip_all
    docker exec khelgrid-round2-mongo mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
    docker exec khelgrid-round2-mongo mongosh --quiet --eval 'rs.status().members.map(m=>m.stateStr)'
    $env:MONGODB_URI='mongodb://127.0.0.1:27019/?replicaSet=rs0&directConnection=true'
    $env:MONGODB_DB='khelgrid_round2_verification'
    node --experimental-strip-types scripts/migrate-mongo-domains.mjs --empty
    node --experimental-strip-types scripts/migrate-mongo-domains.mjs --empty --apply

Wait until the replica member is PRIMARY before applying. Keep this database exclusive to the verification run. Initialisation and migration are transaction-dependent.

The acceptance run must verify concurrent coach provisioning, duplicate username/email/player-link rejection, duplicate event IDs, stale revisions, rollback after a transaction error, migration retry/idempotency and source-versus-domain reconciliation. Test a separate legacy-state database for migration and retain the original document. No production migration is authorised by these commands.

The original wording and numbering of fourteen of the eighteen Round 1 criteria is missing from the provided evidence. Existing source and test results can support a review, but cannot establish the missing criterion mappings. Criteria 02, 15, 16 and 17 remain recorded as Partly Met in ROUND2_STORAGE_AND_SECURITY.md. Release remains gated on complete evidence.
