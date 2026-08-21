# TAS Unified Acceptance — 2026-08-22

> Gate result: **BLOCKED**

## Baseline

- Branch: `refactor/task-03-session-v2`
- Start HEAD / remote: `0d75c1faa9b32777b89cb9b7f16a2251583e5c1b`
- Runtime fix: `8579f900d322f7a76cde05426a219fc801179420` (`fix: accept verified External V36 imports`)
- Version: `0.9.1`; Session `formatVersion: 2`.

## Corpus

All six externally supplied files were extracted to an isolated external acceptance directory and their SHA-256 values exactly match `TAS_ACCEPTANCE_CORPUS.json`. This continuation rechecked all six hashes and imported each source into an isolated library: Larion, DC x Marvel, Dominion, and OverLord mount; Default Alpha/Beta retain their authored-reference non-mountable result.

| Input | Role / result |
| --- | --- |
| Official World — Larion | V36 production library import now passes; mountable. `First Blood` controlled session passes. |
| DC x Marvel | V36 production library import now passes; mountable. `Metropolis Lunch Hour` controlled session passes. |
| Dominion | V35 production library import passes; mountable. `The First Prayer` controlled session passes. |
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

## Live provider

The historical record preserves fallback telemetry but not the pre-generation error, so it does not establish a concrete TAS code or configuration defect. Current repository-managed diagnostics resolve `AI_BACKEND=agent-platform`, `gemini-3.7-flash`, and `high`; a real SDL-run provider probe completed with an accepted NarrativeDraft in `18,893ms` and reported `4,441` total tokens. The project Codex CLI is also available and logged in. No TAS provider-path code change is warranted from current evidence, and no live `/gm/turn` session is claimed yet.

## Existing gates

- Full Node after the importer fix: `754/754` pass, including release build/tree tests.
- Full Playwright baseline before the importer fix: `63/63` pass (desktop and mobile paths included).
- Focused post-fix importer/library: `37/37` pass.

## Authority

- One final gameplay commit per controlled Turn: confirmed.
- No AI-created permanent StateOps: confirmed for the controlled provider path.
- Source defects were not fuzzy-repaired: confirmed; V36 `worldVoices` remains compatibility data.
- Retry is covered by the existing full Node contracts; the required live Retry remains pending the three-world matrix.

## Current gate

No open Runtime P0/P1 was found after the source-version cleanup. Unified Acceptance remains **BLOCKED** until the live provider completes the required Larion, DC x Marvel, and Dominion/OverLord five-Turn sessions (including reload and Retry), followed by a fresh final full Node and Playwright gate.
