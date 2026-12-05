# Storage verification

The release uses the existing MongoDB `appState` document and revision-checked mutation path from `main`. Trial Squads are an optional field in the same document. States without the field are normalized to an empty list, and saved squads are retained.

No replica-set setup or migration is required for this release. Instructions from the prior multi-collection proposal were withdrawn. Isolated tests use the JSON adapter and share the state normalizer. Live MongoDB persistence and concurrency were not exercised.
