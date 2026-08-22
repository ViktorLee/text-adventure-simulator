# TAS Unified Acceptance — 2026-08-22

> Gate result: **PASS**

## Baseline

- Branch: `refactor/task-03-session-v2`
- Start HEAD / remote: `0d75c1faa9b32777b89cb9b7f16a2251583e5c1b`
- Runtime import fix: `8579f900d322f7a76cde05426a219fc801179420` (`fix: accept verified External V36 imports`)
- Narrative Retry fix: `2f98fde991a069dd4ce28edbe33d3cc2b3066e72` (`fix: preserve narrative retry plan kind`)
- Version: `0.9.1`; Session `formatVersion: 2`.

## Corpus

All six externally supplied files were extracted to an isolated external acceptance directory and their SHA-256 values exactly match `TAS_ACCEPTANCE_CORPUS.json`. This continuation rechecked all six hashes and imported each source into an isolated library: Larion, DC x Marvel, Dominion, and OverLord mount; Default Alpha/Beta retain their authored-reference non-mountable result.

| Input | Role / result |
| --- | --- |
| Official World — Larion | V36 production library import passes; mountable. `First Blood` controlled and live sessions pass. |
| DC x Marvel | V36 production library import passes; mountable. `Metropolis Lunch Hour` controlled and live sessions pass. |
| Dominion | V35 production library import passes; mountable. `The First Prayer` controlled and live sessions pass. |
| OverLord | V35 production library import passes with review warnings; mountable. `Adventurer in E-Rantel` controlled session passes. |
| Default Alpha | V35 production import succeeds but remains non-mountable; current product has no separate Runtime consumer beyond its authored-reference role. |
| Default Beta | Same byte hash and current role/result as Default Alpha. |

## Source-version boundary

External/Heroes version is source provenance; TAS compatibility is structural. Import accepts every positive integer `heroesVersion`, preserves it exactly in provenance, and runs the existing structural importer, WorldIR compiler, and library validation. The numeric ceiling and the V34→35 migration were removed because that migration only rewrote the version number. Unknown safe sections such as V36 `worldVoices` remain inert compatibility data and create no Runtime Authority.

Focused importer/library regression: `37/37` pass. A V999 fixture with an otherwise current-compatible shape imports and mounts; malformed or non-positive version metadata still fails with `SRC-001`.

## Controlled production sessions

Each session used the production imported world setup, Story Start IR selection, Session v2 migration/validation, GM Turn controller staging, Reducer commit, JSON save/reload normalization, and one post-reload Turn. The controlled Narrator draft carried evidence for every required fact and asserted no extra permanent state.

| World | Story Start | Evidence |
| --- | --- | --- |
| Larion | `First Blood` | Turn 0 + 3 ordinary + reload + post-reload Turn. Millbrook / Village Common; Brennan; Tarain Party identity; both authored offers. `Complete Your Initiate Trial` stays a zero-step Quest with exact `mainObjective`, without synthetic step/currentStepId. |
| DC x Marvel | `Metropolis Lunch Hour` | Turn 0 + 3 ordinary + reload + post-reload Turn. Metropolis / Centennial Park; Nina Castro. |
| Dominion | `The First Prayer` | Turn 0 + 3 ordinary + reload + post-reload Turn. House of Uncrowned Petitioners / Private Wing; Aurexis. |
| OverLord | `Adventurer in E-Rantel` | Turn 0 + 3 ordinary + reload + post-reload Turn. E-Rantel / City Gates; Albedo. Warning-heavy supported data remained deterministic. |

Every controlled gameplay Turn had one Reducer commit. Save/reload retained the selected exact location, Session v2 revision, narrative records, and subsequent transaction continuity.

## Final live matrix

| World | Result |
| --- | --- |
| Larion | Turn 0 + 5 ordinary Turns + save/reload + post-reload Turn — PASS |
| DC x Marvel | Turn 0 + 5 ordinary Turns + save/reload + post-reload Turn — PASS |
| Dominion | Turn 0 + 5 ordinary Turns + save/reload + post-reload Turn — PASS |

DC x Marvel live Narrative Retry passed and its generation attempt succeeded. The final matrix had no fallback, no repeated provider timeout, and no provider Abort; `narrativeGenerationOk=true`, and bridge state returned to `busy=false`.

## Retry defect and closure

Ordinary committed Narrative Retry cloned the valid snapshot GM plan, then replaced its kind with the narrative record display-layer `kind: "turn"`. The bridge rejected that payload with `400 turnPlan.kind is invalid.`.

The fix preserves the original valid snapshot GM plan kind. Commit `2f98fde991a069dd4ce28edbe33d3cc2b3066e72` contains the minimal Runtime change, and the focused regression passes.

## Final gates

- Node `754/754` — PASS.
- Playwright `63/63` — PASS.
- `git diff --check` — PASS.
- Open Runtime P0/P1: none.

## Authority

- One final gameplay commit per controlled Turn: confirmed.
- No AI-created permanent StateOps: confirmed for the controlled provider path.
- Source defects were not fuzzy-repaired: confirmed; V36 `worldVoices` remains compatibility data.
- Narrative Retry reuses the committed snapshot result and preserves its valid GM plan kind: confirmed by live acceptance and focused regression.

## Final gate conclusion

- Unified Acceptance: **PASS**.
- Ready for Owner hands-on acceptance: **YES**.
- Release authorized: **NO**.
