# Sports Rules and Metrics Registry

## Registry governance

- Keep versioned rules separate from generic data schemas; document which settings are universal and which are competition/age-group values.
- Store immutable source events, timestamps, actor IDs and raw inputs. Derived outputs must record algorithm/rules version and source IDs.
- Validate critical conditions server-side. Use idempotency keys, optimistic revision checks, append-only/audited corrections and recomputation after corrections.
- Missing input, zero denominator, unavailable sensor/model data and insufficient sample are different states. Never invent statistics or coordinates.

## Active sport restriction

- Canonical active labels: `Cricket`, `Football`.
- Unsupported legacy records are retained in the archive migration. Current source audit over active app/API/components/demo catalogue found no unsupported sport references.

## Football registry

- Code: `lib/domain/football/rules.ts`, version 2; source label IFAB Laws of the Game 2026/27, Law 3.
- Source: [IFAB Law 3 — The Players](https://www.theifab.com/laws/latest/the-players/). 2026/27 change text: [IFAB Law Changes 2026/27](https://downloads.theifab.com/downloads/changes-to-the-laws-of-the-game-202627?l=en).
- Configurable values include team size, minimum players, periods and minutes, named bench, substitution count/opportunities, extra-time duration and whether shootouts apply. A standard 11v11 preset requires at least seven; the user configures small-sided/academy variations.
- Implemented event definitions: goals/own goals, shots, passes, dribbles, tackles, interceptions, clearances, blocks, recoveries, duels, fouls, cards, substitutions, saves and related keeper actions. Locations are normalized 0–1 and exist only when recorded.
- Implemented metrics: score, goals, assists, own goals, minutes, appearances, shots/on-target, pass counts/completion, tackle/duel success, cards, basic defense/keeper counts, per-90 goals/assists, recent match summaries, shot-map points and successful pass links. Zero-denominator rates return null/insufficient-data.
- Not yet implemented: shootout turn/eligibility/early-finish state machine; below-seven forfeits; substitution stoppage grouping/half-time exception/temporary dismissals; return substitution configuration; complete goalkeeper state and shot-faced denominator; possession and cross attribution; complete Law 3 procedure, competition source metadata and full role/age subgroup analytics. Do not claim IFAB compliance until closed and tested.

## Cricket metric conventions already implemented

- Store legal deliveries as integer balls; display overs as `ballsPerOver`-derived text.
- Scorecard totals, extras, wickets, partnerships, fall of wickets, run progression, batting/bowling/fielding and wicketkeeping data derive from recorded deliveries.
- Batting average = runs / dismissals; strike rate = runs × 100 / legal balls faced; bowling average = conceded runs / wickets; economy = conceded runs × balls per over / legal balls bowled; strike rate = legal balls / wickets. Zero denominators return unavailable/null.
- Advanced Cricket gaps and sporting edge cases remain itemized in `.handover/REMAINING_IMPLEMENTATION.md` and should be revalidated against MCC/ICC and competition rules before expansion.

## Development, readiness and privacy

- Manual assessments are dated, category/role tagged and audit logged. Workload is recorded by session/player with minutes and perceived exertion 0–10; duplicate submissions are idempotent and corrections require a reason.
- Developmental readiness derives from recorded observations. Current legacy scouting threshold is 75% closed-session attendance plus at least two completed matches; response names those inputs.
- Medical availability is always `unknown`; KhelGrid does not infer it.
- Scouts and player-visible development data are restricted to adults while verified guardian consent is absent. Do not broaden youth access until consent identity, revocation and audit behavior are implemented.

## 2026-12-04 implementation update

Core shootout turn/eligibility/taker rotation and early/sudden-death completion now exist in `lib/domain/football/shootout.ts`, checked against [IFAB Law 10](https://www.theifab.com/laws/latest/determining-the-outcome-of-a-match/). Unequal-squad equalisation and referee retake/goalkeeper procedures remain unsupported and must not be bypassed. Below-minimum continuation is blocked; competition-specific forfeit adjudication is still pending, consistent with [IFAB Law 3](https://www.theifab.com/laws/latest/the-players/). Live minutes derive from last recorded play instead of a projected full match.

Demo delivery replay exposed and fixed a Cricket chronology bug: future delivery dismissals must not invalidate a batter's earlier entry. Event totals reconcile under reproducible multi-wicket scenarios. Academy observation rubric v1 is a local coaching scale, not a medical protocol or population norm. Youth development reads require verified consent and currently remain blocked.
