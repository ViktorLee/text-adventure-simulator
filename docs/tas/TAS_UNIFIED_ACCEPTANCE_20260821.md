# TAS Unified Acceptance Wave 1 — 2026-08-21

> Historical / superseded evidence. The current corpus pass is recorded in [`TAS_UNIFIED_ACCEPTANCE_20260822.md`](./TAS_UNIFIED_ACCEPTANCE_20260822.md).

> Gate result: **Wave 1 BLOCKED**
>
> This record describes the repository and local acceptance evidence observed on 2026-08-21. Live Git, package sources, saves, and runtime diagnostics remain the final authority.

## 1. Scope and baseline

Wave 1 tested cross-world import/mounting, the production opening and ordinary-Turn path, the frozen Wave 1A–4B core systems, live Codex-provider behavior, desktop/mobile UI, save-facing integration, and known infrastructure gates.

- Branch: `refactor/task-03-session-v2`
- Starting local and remote HEAD: `f86743a74a3daa9a55c3158c1dcb4c94549f99b6`
- PR supplied by Owner: `#2`, Draft / Open / not merged, base `main`
- Version: `0.9.1`
- Session `formatVersion`: `2`
- Starting worktree: clean
- SDL-MCP baseline: indexed and fresh; 67 files, 1,871 symbols, health 99

No version, Session format, tag, release, main merge, PR metadata, or history rewrite was authorized or performed.

## 2. Gate summary

Wave 1 cannot pass this checkpoint:

1. Larion exposes the authored zero-step starting Quest `Complete Your Initiate Trial` as an offered Quest, while explicit acceptance rejects it with `quest-has-no-steps`. The source provides `mainObjective` plus an exact story `completionCondition`; selecting the product mapping from those fields to an actionable runtime objective needs Owner Authority. This is an open P1 because the offer repeatedly reaches the player and cannot enter the active lifecycle.
2. The DND DE source has exact dangling Area references to `Maerimydra::Shattered Gates`; its detailed Area is actually keyed `Shattered Gates of Ceremonial Entry`. Exact-reference validation correctly blocks mounting. The importer did not guess or fuzzy-repair source Authority.
3. Default Alpha fresh import has no resolvable opening placement (`START-002`) and is not mountable.
4. The required W1–W6 per-world 3–5 ordinary deterministic Turns and three live-provider sessions of five ordinary Turns were therefore not completed. Live work stopped after the representative Larion and Jinyong blockers/evidence were established; a third live world, cross-session save/reload, and post-reload live Turn remain pending.

There are no observed open P0 defects. The shared S1–S7 deterministic contracts passed their focused suites, and the fixes listed below have regressions.

## 3. World identity and production-path matrix

All imports used repository source samples and isolated ignored acceptance directories. Byte hashes are SHA-256.

| ID | World / source | Stable identity | Import and opening evidence | Ordinary / reload | Live AI | Result |
| --- | --- | --- | --- | --- | --- | --- |
| W1 | Default Alpha | `default-alpha-world-pack-20260816.json`; `b1c8ff91950b992552ed0c6303baea3238168745494037a0c603c6029997734a` | Historical fixture opening remains covered; fresh source import is non-mountable with `START-002` and 0 resolvable opening placements | Required world session not run | No | **FAIL / source blocker** |
| W2 | Official World — Larion | `custom-world-larion-20260815.json`; byte `8b656d3dcf93cef041c839c9274b735c6d9f2a8681756b0da412cd78a29c8ffb`; canonical `0209371d3b883aeef853b3ab0dad9d4bfca53e3fa72b1c888855d9a1c81c3e24` | Fresh import mountable; 3,482 entities, 974 Areas, 28/28 openings. `First Blood` live Turn 0 bound Tarain to Party, offered both authored starting Quests, and applied item grants once | One ordinary input completed both provider calls; browser reset prevented final commit observation. No reload. Explicit acceptance of the zero-step Quest fails | Yes | **FAIL / P1** |
| W3 | 金庸群侠 | `custom-world-jinyong-qunxia-20260801.json`; byte `d3051e87bda279d8b3581392d65444cdf43825f74bc5716b35c87e92c6094bd1`; canonical `b89f14c7e8cf46f6d0d301a3c3ce91a9b50484188aa7db7668c9f2ddb51df576` | Fresh import mountable; 986 entities, 271 Areas; 5/6 starts playable; shared deterministic selection 399/399 | Live Turn 0 plus one committed ordinary compound/NPC-interaction Turn. No reload. Formal 程素问/周望 identities and Chinese Narrative persisted | Yes | **PARTIAL** |
| W4 | DND DE | `custom-world-dnd-de-20260722.json`; `e4ef3377c6ebca4bf1b81dd64d15c36b998fe31930616394ff2c447d38733437` | Import fails exact entity-reference validation: several paths target `Shattered Gates`, while the detailed Maerimydra Area key is `Shattered Gates of Ceremonial Entry` | Not runnable | No | **FAIL / source blocker** |
| W5 | OverLord, warning-heavy mapping | `custom-world-overlord-20260815.json`; byte `c89a5a4d090b6b75e55eb0e9b487b6352462bb8dd647540f45a4daaf3ca960f2`; canonical `ff12e05e3bb2ea50b06297feb8f821c340ed2963acc88d71ca98dce061a7c48d` | Mountable despite review warnings; 3,692 entities, 608 Areas, 29 playable starts. Package has no default start, so explicit selection is required. Unsupported source remains inert | Import/opening simulation only | No | **PARTIAL** |
| W6 | Dominion, structure-diverse mapping | `custom-world-dominion-20260815.json`; byte `8970268ab3f089e65a6f4f5c8e47ec64106f77109bea5c22d1f617a5d645de14`; canonical `1a0e6ab176ed6685ce4641664750f6dbdb125ae113635cef94e9dbc4f19ea153` | Mountable; 34/34 openings simulated; shared Runtime suites passed | Import/opening simulation only | No | **PARTIAL** |

The installed `worlds/official-world-larion` package is an older stale package and fails current validation because required `narrativeEvents`/mountability projections are absent. Wave evidence uses the fresh repository source import. No installed world or source sample was modified.

## 4. S1–S7 cross-system matrix

The main focused cross-system selection passed 117/117 (`36 + 19 + 62`). Additional world/import and affected-path selections also passed. These results validate shared Runtime contracts; they do not substitute for the incomplete per-world multi-Turn matrix above.

| System | Setup / expected | Actual evidence | Result |
| --- | --- | --- | --- |
| S1 — Compound + Resource effective max | Equip +Max, reach augmented cap, unequip/clamp, re-equip, spend/restore; sequential candidate; one commit; Retry does not replay | `resource-effective-max.test.js` and `compound-actions.test.js` preserve the clamp op in the Equipment transaction, resolve later Attempts from the cumulative candidate, and persist one Reducer transaction | **PASS** |
| S2 — Party + movement + reload | Imported starting Party; leave/rejoin; legal follow; separated/blocked stay; reload; Party excluded from attack-player candidates | `party-membership.test.js` plus opening/import regressions retain the same ActorInstance, explicit membership ops, bounded follow movement, reload identity, and World Agency exclusion | **PASS** |
| S3 — Compound + NPC Agency | 2–3 Player Attempts; agency sees cumulative candidate; unique NPC Attempt; dead/stale actors closed; clear op ownership | `compound-actions.test.js` and `npc-formal-turns.test.js` preserve ordering, cumulative visibility, stable Attempt IDs, and actor capability checks | **PASS** |
| S4 — Incoming Combat + Armor + mortality | No Armor / equipped Armor; effective max with Damage; dying boundary; reload after Damage | `incoming-combat-armor.test.js`, Resource, mortality, Reducer, and save tests preserve equipped-only mitigation, final Damage authority, lifecycle boundaries, and persisted state | **PASS** |
| S5 — Quest + Event + Trigger | Offer → explicit accept → terminal progression → completion → reward once → downstream Event/Trigger; provider failure closed; Retry idempotent | Quest lifecycle and `world-progression-{quest,event,trigger-phases}.test.js` pass for valid actionable templates. Larion zero-step offer remains the cross-world P1 described above | **PASS shared contract / FAIL Larion compatibility** |
| S6 — Living World + Party + Scene | Safe off-screen move; Party avoids hostile current-scene path; no leaked off-screen prose; reload stable | `living-world.test.js` and Party tests preserve adjacency/scope, hidden knowledge, Party exclusions, and one final candidate | **PASS** |
| S7 — Narrative Retry after complex Turn | Resolver, adjudication, agency, progression, gameplay ops, and settlement all execute zero times; prose/diagnostics only change | `turn-controller.test.js` and `turn-zero-opening-experience.test.mjs` reuse committed authority snapshots and replace Narrative only | **PASS** |

## 5. Live-provider evidence

Provider environment:

- Backend: local Codex CLI through the repository AI bridge
- CLI: `codex-cli 0.145.0`; login available
- Model: `gpt-5.6-sol`, reasoning `low`
- Isolated local service: port 4176; isolated browser tab and isolated acceptance roots
- Final bridge usage: 10/10 bridge requests successful; 10/10 model attempts successful; 0 provider failures; 0 recovered attempts; 204,115 total tokens; bridge-reported average latency 27,821 ms; total model latency 278,206 ms
- p95 is unavailable because the bridge exposes aggregate and last-request data rather than the full latency series
- No observed regeneration, repair, or fallback. Recoverable normalization stripped unapproved structured authority where required and retained valid Narrative.

### Larion — `First Blood`

- Fresh Turn 0 ran Director then Narrator with real provider output.
- Starting Party member Tarain joined once; `First Blood` and `Complete Your Initiate Trial` were offered; starting inventory grants applied once.
- Ordinary input: “I raise my shield, step between the crowd and the accused, and order them to release him.” Action Assessment and Narrator both succeeded. The in-app browser automation kernel reset while the result was playing, so final persistence was not counted as observed.
- Explicit Quest acceptance found the P1: `Complete Your Initiate Trial` has zero imported steps and the lifecycle returns `quest-has-no-steps`.

### 金庸 — `最后归客`

- Fresh Turn 0 ran Director then Narrator in Chinese, bound formal 程素问 and 周望 identities, granted 银钱 1 / 干粮 2 / 水囊 1 once, and offered `最后归客`.
- Explicit acceptance succeeded for its actionable first step.
- Ordinary compound/NPC input: `我先请程素问查看第二处血迹，再沿着压痕向坡下寻找失散同伴。`
- Assessment and Narrative completed. The accepted result first had 程素问 inspect the blood, then had 沈砚 follow the compression trail; uncertain identity and injury conclusions remained unclaimed. The transcript recorded `第 01 回合` and returned to an enabled action composer.

### Live coverage disposition

The live layer is **incomplete**: Larion and Jinyong did not reach five observed ordinary Turns, a third world was not started, and no live save/reload/post-reload Turn was completed. This is gate evidence, not a PASS claim.

## 6. Fixed defects

| Commit | Severity | Player impact and root cause | Small fix and regression |
| --- | --- | --- | --- |
| `dcdf228` | P1 | Library Story Start projection dropped authored starting Party and Quest template IDs, so production setup lost opening Authority | Project both fields in `presentStoryStart`; library regression asserts preservation |
| `c3ba3e3` | Infrastructure + P2 audit | AI bridge tests left successful/404 fetch bodies unread, keeping Undici connections alive during teardown; `enteredCheck` could project `undefined` | Consume response bodies in the integration tests; make audit value boolean; isolated bridge family exits |
| `c321042` | Functional UI blocker | Late narrow-screen CSS overrode the action dock/composer into a zero-width mobile layout | Restore dock and two-column composer at 820/560 breakpoints; exact 390×844 regression plus desktop coverage |
| `1f074a2` | P1 | Opening compiler read Quest templates only from a top-level runtime field; production hydration stores them on `runtimeContext.world` | Use the hydrated world registry as the bounded fallback; production opening regression passes |
| `bf451d7` | P1 | Browser code invoked `questLifecycle.ready()` although `ready` is a Promise, making explicit Quest commands fail | Await the readiness Promise; real browser accept-path regression passes |
| `90ef64a`, `a8c93e8` | Test integration | General browser fixtures unintentionally carried an offered Quest, so the correct modal blocked unrelated map/settings controls after readiness was fixed | Keep offered state only in Quest-specific cases and mark it declined in unrelated fixture sessions |
| `98a5c1f` | Test integration | A map test expected Muckside to exercise the no-image marker path although the repository sample now gives Muckside an image | Add an explicit fixture-only no-image Location and keep source-backed marker assertions intact |
| `d2950ea` | Test integration | Three production-browser assertions still counted the pre-World-Agency request/phase sequence | Count bounded World Agency separately while retaining the no-Action-Assessment and one-transaction assertions |

## 7. Browser and UI acceptance

- Exact desktop 1440×900 and mobile 390×844 focused production regressions passed after the composer fix.
- Mobile action stack, input, and primary send control have positive geometry and stay inside the viewport.
- Fresh start, Turn 0, Quest offer/accept, multiple Check reveal, Party projection, long Narrative, map panels, Retry, settings, and busy-state paths have focused coverage.
- The complete Playwright suite passed 63/63 after the production and fixture-integration fixes.
- Open P2: after the committed Jinyong Turn 1 transcript appeared, the current-scene badge still displayed `第 0 回合`. The authoritative transcript was correct and input returned to idle; this is a stale presentation label.
- P2 traces/screenshots produced by Playwright remain under ignored `test-results/` evidence and are not product artifacts.

## 8. Infrastructure

### AI bridge hang — fixed

The exact hang was repository-owned test teardown behavior: several fetch responses were never consumed. Undici retained live connections, preventing the Node process from exiting. Consuming those bodies closes the lifecycle without extending timeouts or changing provider architecture. The full Node command now exits normally.

### Release builder Windows path — Release Gate

The strict scanner previously found Windows drive paths in:

- `docs/archive/TAS_QUEST_RUNTIME_ARCHAEOLOGY_AUDIT_20260816.md`
- `docs/archive/TAS_RUNTIME_EXTERNAL_ALIGNMENT_AUDIT_20260816.md`

Those historical evidence files entered the Developer ZIP candidate, and the release tree policy blocked them. The dated audits now use repository-relative citations; the scanner remains unchanged and continues to protect the release tree.

## 9. Validation

- Focused AI bridge + library + compiler after initial fixes: 92/92
- Focused hydrated opening/Turn 0/library selection: 130/130
- Main S1–S7 shared selection: 117/117
- Quest lifecycle focused: 6/6
- Offered-Quest browser command and A03 regressions: 2/2
- Exact 1440×900 desktop and 390×844 mobile composer regressions: pass
- Full Node: 749/750, normal exit; sole failure is `tests/release-build.test.mjs` for the two research-snapshot Windows paths
- Full Playwright Chromium: 63/63
- Repository documentation navigation: 5/5
- `git diff --check`: pass before each implementation commit and final documentation review

## 10. Open issues and next recommendation

### P0

- None observed.

### P1

- Freeze the Larion zero-step offered-Quest scenario pending Owner choice: map authoritative `mainObjective`/story completion into a runtime objective, omit non-actionable starting offers with an explicit diagnostic, or make that Story Start unavailable. Add a fresh Larion import, accept, progression, reward-once, retry, and reload regression after the choice.
- Correct the DND DE source's exact Maerimydra Area references upstream, then re-import without fuzzy matching.
- Supply a resolvable Default Alpha opening placement or select the actual repository default fixture explicitly for W1.
- Resume the incomplete deterministic per-world and three-session live matrix only after these blockers are resolved.

### P2

- Refresh the current-scene Turn label after ordinary commit.
- Preserve the existing mobile and quest-modal screenshots as comparison evidence if the UI is polished later.

### P3 / deferred extensions

- Initiative, tactical Party AI, resistance, broader Living World effects, NPC equipment, and betrayal/faction work remain deferred and were not reclassified by this wave.

### Release Gate

- Decide Developer package policy for historical research snapshots while keeping strict local-path leak detection.
- Version `0.9.2`, CHANGELOG release entry, tag, release, main merge, and PR metadata remain unauthorized.

Recommended next checkpoint: resolve the three source/compatibility P1 decisions, rerun W1/W2/W4 first, then complete W1–W6 multi-Turn save/reload coverage and three live five-Turn sessions. Owner hands-on acceptance should begin after that rerun reaches a clean core gate.
