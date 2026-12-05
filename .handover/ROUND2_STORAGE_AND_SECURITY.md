# Round 2 storage and security handover

The multi-collection storage proposal is superseded by the existing single-document `appState` implementation from competition `main`. The proposed migration utility and unused codec were removed from the release. No production data or connection settings were changed.

Trial Squads are saved as application state inside the existing revision-checked write path. Legacy state without the field remains compatible. Authentication, demo entry points and role boundaries continue to use the application routes. See COMPETITION_ACCEPTANCE.md for executed verification and limitations.
