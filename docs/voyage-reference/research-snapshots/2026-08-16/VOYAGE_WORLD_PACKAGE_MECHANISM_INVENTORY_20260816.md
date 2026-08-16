# Voyage World Package Mechanism Inventory

**Research snapshot:** 2026-08-16

> **Live Wiki freshness policy**
>
> This research is a **2026-08-16 evidence snapshot**. Any claim about the *current* Voyage Beta Wiki, schema, field semantics, numeric rules, task contracts, or other behavior that may have changed must be re-verified against the live source at `https://wiki.unofficial.voyage/` (prefer its current page/API data).
> The version observed during this research pass was **2.35.0 on 2026-08-16**; that version number is historical evidence, not a permanent current fact.
> Newer live Wiki evidence overrides Beta-documented statements in this snapshot. Alpha authored/observed evidence remains version-scoped evidence and must not be silently replaced by Beta documentation.

**Purpose:** distinguish engine/default behavior from what custom Voyage worlds author on top of it.

> **2026-08-17 source corpus correction:** Sarva / Overboard / tick 0 is unavailable and excluded from active Alpha observed evidence. Cyran / Overboard / ticks 0–4 is directly available at `../../source-samples/alpha-save-overboard-cyran-ticks-0-4.json` (SHA-256 `8f29d45ad911cf0fb5ced353fc9f762d879153e400c98d0d602e16ab84bcccf8`). World-package findings and custom-world statistics are unchanged.

---

# 1. Important interpretation rule

This document answers two different questions:

1. **What does a fresh Voyage world expose by default?**
2. **What kinds of behavior can real custom worlds express through the authoring surface?**

A field appearing in a custom world does not prove the engine independently creates that behavior. Custom authored content is evidence of **capability and usage pattern**, not runtime truth.

---

# 2. Current default Alpha vs Beta

## 2.1 Exact file identity

| Source | Bytes | SHA-256 | Provenance |
|---|---:|---|---|
| Default Alpha World Pack - 20260816 | 98,446 | `b1c8ff91950b992552ed0c6303baea3238168745494037a0c603c6029997734a` | Alpha default authored |
| Default Beta World Pack - 20260816 | 98,446 | `b1c8ff91950b992552ed0c6303baea3238168745494037a0c603c6029997734a` | Beta default authored |

**Result:** byte-for-byte identical.

They remain separate references because equal JSON does not prove equal private Alpha/Beta engine implementation.

## 2.2 Superseded old default

`Default World -20260722.json`

- 67,415 bytes
- SHA-256 `ab3e3ddb32a1d2cb8773d90c13d2a1f879caf3f029969480917e09ddd9ecc4b3`
- excluded from current behavior conclusions.

The old default lacks several current `generateStory` sections that now matter directly to TAS:

- `How to Use the Narrator`
- `Turn Structure`
- `Turn Boundaries and Endings`
- `Player Agency`
- `Combat Narration`

This is why old default behavior should not silently enter new TAS design work.

---

# 3. Structural size comparison

| World | Items | Realms | Regions | Locations | Factions | NPCs | NPC Types | Triggers | Script Triggers | Lore | Quests | Quest Triggers | Narrative Events | Skills | Abilities | Traits | Story Starts | Game Modes | AI Tasks |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Default Alpha 20260816 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 1 | 0 | 14 |
| Default Beta 20260816 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 1 | 0 | 14 |
| Old Default 20260722 (excluded) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 1 | 0 | 15 |
| Larion 20260815 | 100 | 3 | 29 | 252 | 23 | 150 | 29 | 730 | 261 | 316 | 61 | 31 | 164 | 57 | 376 | 257 | 28 | 4 | 18 |
| Larion 20260810 (historical) | 75 | 3 | 29 | 252 | 23 | 143 | 29 | 691 | 259 | 310 | 61 | 31 | 155 | 56 | 371 | 232 | 28 | 4 | 17 |
| Dominion 20260815 | 106 | 4 | 31 | 116 | 22 | 78 | 10 | 61 | 53 | 128 | 28 | 116 | 25 | 20 | 466 | 459 | 34 | 11 | 15 |
| OverLord 20260815 | 242 | 1 | 36 | 166 | 34 | 199 | 71 | 551 | 170 | 86 | 111 | 98 | 47 | 36 | 750 | 195 | 29 | 0 | 15 |
| DC x Marvel 20260815 | 250 | 2 | 73 | 252 | 122 | 724 | 85 | 543 | 398 | 406 | 200 | 200 | 74 | 28 | 1119 | 1497 | 77 | 10 | 15 |
| DND DE 20260722 | 58 | 3 | 59 | 362 | 45 | 0 | 207 | 45 | 0 | 1 | 0 | 0 | 0 | 34 | 1000 | 252 | 67 | 37 | 15 |
| 金庸群侠 20260801 | 52 | 1 | 8 | 67 | 53 | 149 | 58 | 30 | 0 | 24 | 16 | 16 | 0 | 20 | 46 | 58 | 6 | 4 | 15 |

Notes:

- `Larion 20260815` is the current Larion custom sample in this corpus.
- `Larion 20260810` is retained only as historical comparison.
- DND DE and 金庸群侠 are older/custom examples and not current engine authority.

---

# 4. Neutral default world surface

The current Alpha/Beta default world is deliberately sparse in authored content:

- 0 item types
- 0 realms/regions/locations
- 0 factions/NPCs/NPC types
- 0 triggers
- 0 quests
- 0 Narrative Events
- 7 skills
- 1 Story Start
- 14 AI task groups

This matters because a working Voyage engine is not dependent on a huge authored package. The world package can remain minimal and rely on base engine behavior.

## 4.1 Current AI task groups

1. `generateStory`
2. `generateInitialStart`
3. `generateActionInfo`
4. `generateCharacterBackground`
5. `generateNPCIntents`
6. `generateNewNPC`
7. `generateNPCDetails`
8. `generateNPCUpdates`
9. `generateLocationDetails`
10. `generateRegionDetails`
11. `generateEncounters`
12. `ItemGenerationAndUsage`
13. `summarization`
14. `generateLearnedAbilities`

### Interpretation

Voyage exposes **task-scoped policy slots** rather than requiring all AI/world rules inside a single GM/Narrator prompt.

---

# 5. Current default `generateStory` surface

Current keys:

- `How to Use the Narrator`
- `Turn Structure`
- `Turn Boundaries and Endings`
- `Player Agency`
- `Combat Narration`
- `Victory and Downtime`
- `Character Behavior`
- `Style Principles`
- `custom`

## 5.1 Behavior responsibilities

### Narrator detail discipline
Default guidance makes Narrator blocks short and interaction-gated. New changes matter; unchanged ambience generally does not.

### Turn structure
One turn = one beat. Render player action plus immediate consequences, then stop at a new player decision point.

### Player agency
Only explicitly supplied player actions/speech may be narrated. The narrator should not invent decisions, feelings, dialogue, or volunteered information.

### Combat narration
Mechanical combat results are authoritative. Narrator renders them and does not decide hit/miss/damage/status.

### Character behavior
NPCs act from personality/role/goals/knowledge and maintain distinct voice/limited knowledge.

### Style
Concrete third-person present prose; action/consequence/dialogue over atmospheric filler.

### TAS relevance
The current default itself encodes several boundaries TAS has spent substantial effort rediscovering. These should now be treated as a primary behavior reference.

---

# 6. Current default `generateNPCIntents`

Current keys:

- `core_principles`
- `when_to_generate`
- `what_is_not_action`
- `description_economy`
- `summary_established_beats`
- `action_format`
- `story_driver`
- `custom`

Important default behavior:

- Intent is pre-resolution and pre-narration.
- All active combat NPCs receive intents.
- Tier controls intended action count/complexity.
- Out of combat max 1–2 NPCs, often zero.
- Passive watching/thinking/posing is not an action.
- Past Summary + Recent Story are authoritative against beat repetition.
- NPC intent text says WHAT is attempted; Story generator owns prose.

### TAS relevance
This is a clean target model for NPC agency: expressive proposal, shared mechanical resolution, natural narration.

---

# 7. Current default `generateNPCUpdates`

Keys:

- `relationship_change_updates`
- `party_management`
- `custom`

Default relationship contract:

- current story;
- direct;
- present;
- face-to-face;
- player-caused emotional impact.

Default Party contract:

- ongoing physical accompaniment;
- explicit mutual agreement;
- longer than the immediate scene;
- temporary alliances/deals/employment/shared goal are not enough.

### TAS relevance
Durable relationship/party state has narrow semantics. This reduces accidental state pollution.

---

# 8. Custom world pattern: Larion 20260815

Structural headline:

- 730 triggers
- 261 scripted triggers
- 164 Narrative Events
- 61 quests
- 252 locations
- 150 NPCs

Most frequent trigger conditions:

`read-boolean` 625, `party-location` 407, `player-traits` 239, `read-string` 166, `story` 160, `party-area` 111, `action` 90, `quest-status` 46, `game-tick` 36, `player-level` 15

Most frequent static effects:

`player-traits` 457, `write-boolean` 250, `story` 185, `narrative-event-start` 127, `write-string` 21, `party-next-step-set` 13, `write-number` 9, `player-resource` 7, `party-area` 7, `party-realm` 6

## 8.1 What this demonstrates

Larion frequently combines:

```text
deterministic state/location/trait checks
+
semantic action/story conditions
+
scripted storage coordination
+
structured effects
```

Common lifecycle:

```text
detect context or story fact
→ set durable storage
→ inject focused story instruction / start Narrative Event
→ observe later story/world result
→ commit quest/state progression
```

This is authoring behavior, not proof that TAS should copy the volume of triggers.

---

# 9. Custom world pattern: Dominion

Headline:

- 61 triggers
- 53 scripted triggers
- 25 Narrative Events
- 28 quests
- 8 arcs
- 459 traits
- 466 abilities
- 11 game modes

Frequent conditions:

`action` 37, `narrative-event-status` 25, `party-location` 20, `game-tick` 12, `story-text` 12, `party-area` 12, `party-realm` 12, `action-text` 12, `story` 11, `quests-completed` 10

Frequent effects:

`write-string` 96, `narrative-event-start` 25, `player-resource` 24, `story` 24, `party-realm` 24, `party-region` 24, `party-location` 24, `party-area` 24, `write-boolean` 12

Dominion uses far fewer triggers than Larion but places substantial world-specific decision policy in AI task guidance, especially NPC Intent rules.

### Lesson
Voyage supports both:

- trigger-heavy deterministic world logic;
- prompt-heavy behavior policy.

The engine does not force one style.

---

# 10. Custom world pattern: OverLord

Headline:

- 551 triggers
- 170 scripted triggers
- 111 quests
- 47 Narrative Events
- 199 NPCs
- 750 abilities

Frequent conditions:

`read-boolean` 571, `quests-completed` 117, `quest-status` 100, `story` 87, `game-tick` 71, `read-number` 68, `narrative-event-status` 60, `party-area` 52, `player-traits` 51, `party-location` 45

Frequent effects:

`write-boolean` 455, `story` 244, `quest-init` 211, `narrative-event-start` 60, `write-number` 51, `player-traits` 24, `party-next-step-clear` 6, `party-next-step-set` 6, `npc-relationship` 2

Narrative Events show a useful design style:

- multi-turn active situation;
- explicit present/absent behavior;
- event continuation rather than restaging;
- completion tied to real world outcome;
- deterministic completion effects.

### Lesson
Narrative Events act like temporary story-direction state, while triggers carry long-term world progression.

---

# 11. Custom world pattern: DC x Marvel

Headline:

- 543 triggers
- 398 scripted triggers
- 200 quests
- 74 Narrative Events
- 724 NPCs
- 1,119 abilities
- 1,497 traits
- 252 locations

Frequent conditions:

`story` 272, `read-boolean` 229, `game-tick` 196, `read-string` 119, `quests-completed` 84, `party-location` 41, `read-number` 32, `player-traits` 12, `story-text` 11, `action` 9

Frequent effects:

`quest-init` 155, `story` 117, `write-string` 85, `narrative-event-start` 75, `write-boolean` 58, `write-number` 11, `known-entity` 8

### Lesson
The same V35 surface can scale to a huge authored world. This proves flexibility, while also showing why TAS should avoid making package complexity mandatory.

---

# 12. DND DE and 金庸群侠: different authoring strategies

## DND DE

- 0 authored concrete NPCs
- 207 NPC types
- 1,000 abilities
- 67 Story Starts
- 37 Game Modes
- only 45 triggers
- no Narrative Events in this snapshot

This world leans heavily on types/templates/generation.

## 金庸群侠

- 149 NPCs
- 58 NPC types
- 30 triggers
- 16 quests
- no Narrative Events in this snapshot
- task-specific Chinese AI instructions customize NPC/location/state behavior.

### Lesson
The engine supports radically different content mixes. A TAS world package should not be forced into one “correct” density of authored NPCs, triggers, or events.

---

# 13. Trigger mechanism inventory

Current Beta documentation supports:

## Conditions
Examples include:

- action
- action-text
- story/story-text
- party realm/region/location/area
- player traits/level/resources
- quest status
- known entity
- game tick
- persistent read-string/read-number/read-boolean/read-array
- narrative-event status

## Scripts

Optional JavaScript runs after conditions pass and before effects apply.

## Effects
Examples include:

- write-string/number/boolean
- player-resource
- player-traits
- story instruction
- quest init/progress
- narrative-event-start
- location/party changes
- next-step fields

### Core design pattern

```text
semantic recognition where meaning is required
+
deterministic state where continuity is required
```

This is a useful reference for TAS.

---

# 14. Narrative Event mechanism inventory

Fields:

- title
- beats
- targetTurns
- onCompleteEffects

Behavior:

- must be explicitly started;
- one active at a time;
- beats reach storyteller + intent logic;
- completion judged against the intended story outcome;
- targetTurns is soft pacing;
- completion commits structured effects.

### Key difference from a validator

An event says *what this active story is about and when its purpose has been achieved*. It does not need to reject every prose deviation.

---

# 15. Quest mechanism inventory

Current documented roles:

- authored quest definitions
- hidden/available/accepted/completed lifecycle
- quest triggers
- objective progress
- post-turn accept UI
- expiry/abandon behavior
- event/trigger handoff

Custom worlds use quest state together with:

- Narrative Events
- persistent storage
- story conditions
- next-step guidance.

---

# 16. NPC authoring fields relevant to behavior

Current NPC data can include:

- tier
- level
- detailType
- basicInfo
- hiddenInfo
- personality
- abilities
- vulnerabilities
- resistances
- immunities
- relationship
- currentLocation/currentArea
- faction
- status

Current Beta docs say detailed NPC fields/abilities feed intent/detail behavior, while combat mechanics use tier/level and engine rules.

### TAS lesson
Structured NPC data should influence behavior and mechanics without requiring a complete player-style character sheet for every NPC.

---

# 17. World-package mechanism classification

## 17.1 Structured facts
Best suited to Runtime authority:

- identity
- location
- current area
- resources
- inventory/equipment
- tier/level
- quest status
- event status
- persistent flags/numbers/strings

## 17.2 AI behavior guidance
Best suited to prompt/task input:

- personality
- motives
- scene priorities
- style
- world-specific interpretation
- NPC intent preferences
- narrative event beats

## 17.3 Semantic detectors
Use only when meaning cannot be expressed structurally:

- “player asked about X”
- “story clearly revealed Y”
- “fight has been decisively resolved”

## 17.4 Deterministic effects
Use when the result must persist:

- write state
- resource mutation
- quest/event transition
- party/location mutation
- traits
- inventory-equivalent structured effects

---

# 18. TAS recommendations derived from package analysis

1. Keep the world package permissive and optional-field friendly.
2. Give Runtime a small durable effect vocabulary.
3. Let AI task guidance shape behavior rather than act as permission gates.
4. Use semantic checks only where meaning is inherently semantic.
5. Keep story direction in a lightweight active event/task rather than prose validators.
6. Reuse structured actor/tier/level/abilities data opportunistically.
7. Provide unified fallbacks when optional data is absent.
8. Avoid copying custom worlds' trigger count as a design target; their scale proves flexibility, not ideal complexity.

---

# 19. Source status

Current reference defaults:
- `Default Alpha World Pack - 20260816.json`
- `Default Beta World Pack - 20260816.json`

Superseded:
- `Default World -20260722.json`

Current custom Larion sample:
- `Official World - Larion - 20260815 - 2 warnings.json`

Historical/custom comparison:
- `Official World - Larion - 20260810.json`
- `Dominion Become the God they Remember - 20260815.json`
- `OverLord - 20260815 - 40 warnings.json`
- `DC x Marvel - 20260815.json`
- `DND DE - 20260722.json`
- `金庸群侠 - 20260801.json`

Live Wiki observation during this research pass:
- V35 2.35.0, reported current against Beta on 2026-08-16.
- Re-verify `https://wiki.unofficial.voyage/` before treating version/build/schema details as current.

---

## Bottom line

Voyage's package system is powerful because the same engine can support sparse defaults, generator-heavy worlds, prompt-heavy worlds, and large script/trigger-heavy worlds.

For TAS, the target should be **the same freedom with a smaller and clearer persistent Runtime contract**.
