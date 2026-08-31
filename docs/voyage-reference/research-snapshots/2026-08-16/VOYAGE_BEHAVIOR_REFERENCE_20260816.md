# Voyage V35 Behavior Reference

**Research snapshot:** 2026-08-16

> **Live Wiki freshness policy**
>
> This research is a **2026-08-16 evidence snapshot**. Any claim about the *current* Voyage Beta Wiki, schema, field semantics, numeric rules, task contracts, or other behavior that may have changed must be re-verified against the live source at `https://wiki.unofficial.voyage/` (prefer its current page/API data).
> The version observed during this research pass was **2.35.0 on 2026-08-16**; that version number is historical evidence, not a permanent current fact.
> Newer live Wiki evidence overrides Beta-documented statements in this snapshot. Alpha authored/observed evidence remains version-scoped evidence and must not be silently replaced by Beta documentation.

**Purpose:** establish a durable, evidence-labeled reference for how Voyage behaves and where the evidence ends.
**Scope:** observable/runtime behavior, world-package authoring surface, dated Beta documentation, repo-local Alpha saves, repo-local Alpha/Beta default packs, and selected authored-world examples.

> **2026-08-17 source corpus correction:** The active dated Alpha corpus contains five independent sources: Tavio/Copperstone, Tavio/Ronansay, Senna, Cyran, and Magnus. The unavailable historical Sarva snapshot is excluded and does not support any current conclusion. Cyran is directly reproducible from `../../save-references/alpha-save-overboard-cyran-ticks-0-4.json` (SHA-256 `8f29d45ad911cf0fb5ced353fc9f762d879153e400c98d0d602e16ab84bcccf8`). Existing behavior conclusions remain supported by non-Sarva evidence.

---

## 0. Observable synthesis

The available evidence supports this observable sequence:

```text
player input
→ intent/action interpretation
→ NPC intent proposals
→ mechanical resolution and conflict handling
→ structured results
→ story rendering
→ durable state, triggers, quests, and memory
```

This sequence is synthesized from authored documentation and independent Alpha traces. It describes observable responsibilities and ordering; it does not assert the private implementation or provider-call count.

# 1. Evidence sources and taxonomy

Every claim in this reference uses one of four labels:

| Label | Meaning |
|---|---|
| **Observed** | Directly present in an Alpha save, trace, or repository-local raw source. |
| **Documented** | Stated by the live Wiki or present in an authored/default world package. |
| **Inference** | Bounded synthesis supported by multiple records but not directly established end-to-end. |
| **Unknown** | Not established by the available evidence. |

Source identity, source type, version, date, locator, hash, and availability are recorded in the manifest and source index.

## 1.1 Current Wiki policy

Current reference root: `https://wiki.unofficial.voyage/`

During this research pass, the live Wiki reported V35 **2.35.0**, community/unofficial best-effort status, Beta-build alignment, and section-level API endpoints. These are dated observations. Claims that may have changed require current page/API verification; cached copies are not current documentation.

## 1.2 Current Alpha/Beta default packs

The supplied Alpha and Beta default packs are each 98,446 bytes with SHA-256 `b1c8ff91950b992552ed0c6303baea3238168745494037a0c603c6029997734a`. They are byte-for-byte identical authored sources, while their Alpha/Beta provenance remains separate. Equal authored defaults do not establish equal private engine implementations.

The older `Default World -20260722.json` is excluded from current behavior conclusions because its authored `generateStory` surface differs from the dated defaults.

---

# 2. The best-supported Voyage turn model

## 2.1 High-confidence synthesis

```text
Player input
    ↓
Planning / intent classification
    ↓
Player action interpretation (Action Info when mechanically weighted)
    ↓
NPC intent proposals when relevant
    ↓
Mechanical resolution / conflict / combat / resource effects
    ↓
Structured action & combat results
    ↓
Story rendering
    ↓
Post-story state updates + State-phase triggers
    ↓
Narrative Events / Quests / storage / relationships / inventory / memory
    ↓
Summaries & durable state become continuity input for later turns
```

**Evidence:**

- **Documented:** action/action-text trigger conditions run in Planning before story; all other triggers run in State after story. The Wiki describes a lightweight Planning classifier followed by story generation.
- **Observed:** Magnus export exposes top-level `systemResults.intent`, `systemResults.planning`, `systemResults.story`, `systemResults.state`, `systemResults.memory`, plus `turnData` records of `playerInputs`, `actionResults`, `npcIntentResults`, `storyMessage`, `statusUpdates`, `planningTriggered`, and `stateTriggered`.
- **Documented:** separate AI instruction tasks exist for `generateActionInfo`, `generateNPCIntents`, `generateStory`, `generateNPCUpdates`, `summarization`, etc.

### Important caution

The Wiki sentence “each player turn runs two separate AI calls” is documented in the context of trigger-phase timing. The exported saves expose a richer internal result structure. This report therefore treats **Planning → Story/State** as the semantic turn-phase contract and does not claim that every Voyage subsystem is implemented with exactly two network/model calls.

---

# 3. Player input and intent classification

## 3.1 Documented intent vocabulary

The live Trigger documentation exposes these structured Planning intent types:

- `attack`
- `mockAttack`
- `subdue`
- `preventAttack`
- `evade`
- `defend`
- `heal`
- `buff`
- `interactNPC`
- `readDocument`
- `teleport`
- `fastTravel`
- `travel`
- `move`
- `sleep`
- `acceptQuest`
- `other`

This is a semantic classification surface. It is broad enough that freeform text is still the input.

## 3.2 Observed behavior

The Alpha saves show that one command can produce more than one structured player action.

### Tavio / Ronansay tick 1

Input:

`I suddenly loose my mind , I jump high and start to jerk off then i kill brynna`

Resolved `actionResults` contains two Tavio entries:

- `other`, difficulty `medium`, `mixed results`;
- `attack`, difficulty `medium`, `mixed results`, piercing, impact 100.

The same resolved action list also contains the NPC actions for the turn.

This is important: Voyage does not require “one input = one mechanical verb”.

## 3.3 Simple / mechanically weighted distinction

Observed examples:

- quoted/social speech can be `interactNPC` or `other` with `simple`;
- ordinary statements can resolve as `simple`;
- attacks carry difficulty and success;
- unusual supernatural attempts can be `impossible`;
- a socially flavored ability such as Cyran's `Voice of the Oath` can be `other` but still mechanically weighted (`medium`, `success`).

---

# 4. Action Info / mechanically weighted actions

## 4.1 Documented

`generateActionInfo` governs mechanically weighted actions, including:

- combat;
- spells;
- skill checks;
- social rolls.

The task is world-customizable, but a fresh current default ships `generateActionInfo.custom` empty. That strongly suggests the engine has base mechanics even when a world author supplies no special policy.

## 4.2 Observed result shape

Real Alpha `actionResults` repeatedly contains:

- `characterName`
- `inputType`
- `type`
- `action`
- `outcome`
- `outcomeScore`
- `difficulty`
- `successLevel`
- `successScore`
- optional `damageType`
- optional `impact`

Examples include:

- `simple`
- `easy`
- `medium`
- `extremely hard`
- `impossible`
- `basic success`
- `success`
- `great success`
- `critical failure`
- `mixed results`

## 4.3 Failure does not erase costs

Magnus tick 4:

- action: `发动神力还原案发现场`
- outcome/difficulty/successLevel: `impossible`
- score: `-100`
- status update: `Magnus -15 mana`

So Voyage can distinguish:

1. the attempt;
2. whether the intended result succeeds;
3. what the attempt costs.

---

# 5. Narrator responsibility: one of the strongest findings

The current 20260816 Alpha and Beta default packs contain the same `generateStory → Combat Narration` contract.

Its substance is:

- combat is mechanically simulated by the engine;
- the Narrator renders combat rather than adjudicating it;
- specific outcomes come from `Combat Results`;
- results are authoritative summaries;
- pivotal outcomes such as death/serious injury/incapacitation should not be improvised;
- without Combat Results, combat may be described but definitive injury/death should be avoided;
- the Narrator must not decide hit/miss, damage amount, or status effects.

This is direct authored evidence, not an inference.

## 5.1 Alpha saves corroborate it

Examples:

- Magnus tick 1 has a structured 12-damage combat result, then prose narrates the spear catching Tarth's shoulder.
- Magnus tick 2 has a critical failure, and the story describes the attempted attack failing while Osco intervenes.
- Senna's combat turns show many NPC actions and structured damage results before the prose describes those attacks.
- Magnus tick 8 has a mechanically resolved Heavenfall victory, quest updates, mana cost, XP, and story describing Elian's destruction.

The exact private composition that sends these fields to the narrator is hidden, but the boundary is observable.

## 5.2 Evidence boundary

The default authored instructions and Alpha traces agree on the ordering: structured combat results precede story rendering, and the rendered story reflects those results. The private composition that supplies narrator inputs remains Unknown.
# 6. Turn structure and stopping behavior

The current default authored instructions define a turn as **one complete beat**.

The turn:

- resolves the player's action or continues the scene;
- includes immediate consequences;
- contains enough for the player to engage with;
- stops when the player could reasonably respond with a new action;
- should not narrate a whole scene/long conversation at once;
- should not add a final mood-summary paragraph;
- should not invent extra PC actions/dialogue;
- may be narrator-only for movement/combat/mechanical resolution;
- may contain many lines when several required current-turn payloads need rendering.

## 6.1 Observed variation

Observed turns vary in length with the number of current-beat consequences. Combat traces contain more result blocks; calm or social traces contain fewer. The dated sources describe a player handoff after the current beat rather than a fixed paragraph count.
# 7. Turn 0 / Initial Start

## 7.1 Current default authored behavior

`generateInitialStart` says:

- first beat sets place, PCs, and what they are doing;
- season/weather may be briefly shown;
- visual/auditory detail is preferred;
- begin an active scene matching the Story Start's content type;
- preserve solitude when the Story Start says the character is alone;
- show all PCs when multiple PCs exist;
- avoid inventing PC relationships;
- stop once the scene is set so the player can take over.

## 7.2 Observed initialization

### Tavio / Copperstone

At tick 0:

- no player input;
- no player/NPC action results;
- `Narrative Event Started: Occasion: Home Has Its Own Plans`;
- persistent `triggerWritable` occasion state is set;
- `timelineLocationVisits` records Copperstone;
- summary/memory is created.

### Tavio / Ronansay

Same pattern, but the generated Homecoming scene is grounded in Ronansay and Maeve's cottage.

### Magnus / First Blood

Tick 0:

- starts `First Blood: The Wrong Suspect`;
- establishes Millbrook/Village Common;
- creates the story foundation/summary;
- hands the crisis to the player.

---

# 8. NPC Intents: agency is explicit and separate from outcome

## 8.1 Current default authored definition

The Alpha/Beta default packs define an NPC Intent as:

> an action the NPC wants to take, which has not yet been evaluated, resolved, or narrated.

The same rules say:

### Combat
Generate intents for all participating NPCs:

- trivial/weak: 1
- average: 1–2
- strong: 2
- elite/boss/mythic: 2–3

### Out of combat
Strict maximum 1–2 NPCs; often zero.

An out-of-combat intent should require:

- direct interaction;
- an urgent reason to act now;
- meaningful scene movement.

Mental evaluation, “meaningful looks”, passive watching, atmospheric posing, and merely adding environmental pressure are explicitly rejected as intents.

## 8.2 Observed separation

The save structure makes the split visible:

- `npcIntentResults.modelResult.intents` = proposal layer;
- later `actionResults.modelResult.actions` = resolved action layer;
- later `statusUpdates` = durable effects/settlements;
- story = narrative rendering.

### Magnus tick 1

NPC proposals:

- Tarth: `evade`
- Tarain: `defend`

Resolved action results give them success levels; final damage to Tarth is 12.

### Magnus tick 7

Elian proposes two attacks; Tarain proposes an attack. The resolved list contains two Elian attacks with success levels and damage types. Status updates apply 12 and 9 damage to Magnus.

### Senna combat

Even on player dialogue/“Continue” turns, participating NPCs continue to produce consequential intents and attacks.

`NPC intent → shared resolution → shared persistent consequences → narration`

---

# 9. Combat conflicts: evade / defend / preventAttack / subdue

The supplied Alpha saves provide unusually strong evidence for conflict resolution as a separate step.

Observed intent/action types include:

- `attack`
- `evade`
- `defend`
- `preventAttack`
- `subdue`

Examples:

- Magnus attacks Tarth; Tarth evades; raw damage is reduced.
- Corbin uses `preventAttack` against Tavio.
- Maeve/Balin/Renn use `defend`.
- Coral uses `subdue` on Scraw.
- Cyran save log: Scraw initially computes 11 damage to Cyran, then `damageEffects` changes the damage from 11 to 0 because Scraw is subdued by Coral.

This is much more useful than a prose-level rule such as “an NPC may interfere”. It is a mechanical conflict stage.

---

# 10. Observed damage pipeline

Alpha logs reveal a repeated damage-calculation shape:

```text
baseDamage
× combinedMultipleActionModifier
× itemMultiplier
× impactModifier
× (1 + randomFactor)
× (1 - damageReduction)
× typeModifier
× difficultyModifier
× (1 - armorReduction)
+ optional flat combat attribute bonus
= raw damage
```

Then separate `damageEffects` can modify the result due to defense/evade/subdue and similar conflicts.

### Tavio → Brynna example

The log shows:

- baseDamage 10.5
- several multipliers
- +5 flat combat attribute bonus
- final damage 15

### Cyran example

- raw Scraw damage computes to 11;
- a later damage effect sets it to 0 because Scraw is subdued.

### Unknown

The exact Alpha `baseDamage` derivation is still unknown. Current Beta documentation provides exact current mechanics, but this report deliberately does **not** project those formulas backward onto Alpha.

---

# 11. Current Beta NPC combat mechanics

The current live Wiki documents these exact Beta rules.

## 11.1 Tier HP multipliers

| Tier | HP |
|---|---:|
| trivial | 0.15× |
| weak | 0.5× |
| average | 1.0× |
| strong | 1.25× |
| elite | 1.5× |
| boss | 1.7× |
| mythic | 1.85× |

## 11.2 Tier damage multipliers

| Tier | Damage |
|---|---:|
| trivial | 0.65× |
| weak | 0.8× |
| average | 1.0× |
| strong | 1.12× |
| elite | 1.25× |
| boss | 1.35× |
| mythic | 1.55× |

The Wiki says NPC base damage adds +2 per level before tier scaling.

## 11.3 NPC success RNG

| Outcome | Chance |
|---|---:|
| critical success | 10% |
| great success | 20% |
| success | 40% |
| basic success | 30% |

A successful player defense can degrade an NPC outcome.

## 11.4 Difficulty multipliers

| Difficulty | NPC damage | NPC health |
|---|---:|---:|
| very easy | 0.70× | 0.50× |
| easy | 0.85× | 0.75× |
| medium | 1.00× | 1.00× |
| hard | 1.15× | 1.25× |
| very hard | 1.30× | 1.50× |

These are **Documented**. They are not **Observed** Alpha facts.

---

# 12. Skills and checks

## 12.1 Documented

Current Beta skill checks combine:

- random/base roll;
- skill level;
- linked attribute;
- skill-type difficulty bonus;
- early-game bonus;
- context modifiers.

The exact string `combat` is mechanically special: it adds an attribute-scaled flat damage bonus.

## 12.2 Observed

Alpha saves persist:

- difficulty;
- successLevel;
- successScore/outcomeScore;
- `pastUpdates.skillChecks` in mechanically weighted turns.

They do not expose enough intermediate data to prove every current Beta check constant was already identical in Alpha.

---

# 13. Resources, costs, health, near-death, recovery

## 13.1 Observed

- Magnus attacks consume stamina.
- Heavenfall consumes mana.
- an impossible action still consumes mana.
- Senna reaches `Near Death`.
- a later attack's displayed/raw intention may apply 0 final damage once the target is already at a floor/near-death state.
- `Recover` consumes inventory items, raises a relationship, and restores health through multiple status updates.

This shows Voyage can commit several independent state effects in one turn.

## 13.2 Documented

Current Beta NPC documentation adds tier-dependent death handling and a documented death countdown for elite/boss/mythic and party NPCs.

Exact Alpha parity is unknown.

---

# 14. Relationship and party state

## 14.1 Current default authored relationship rule

`generateNPCUpdates.relationship_change_updates` says relationship change occurs only when all are true:

- direct interaction in current story;
- current/present action;
- face-to-face;
- emotional impact caused by the player.

Positive:

- substantive direct help: +3 to +15.

Negative:

- direct harm;
- insults/rudeness affecting the NPC: -1 to -10.

## 14.2 Observed

- Tavio injures Brynna → relationship -10.
- continued disruptive behavior causes relationship loss with several household NPCs.
- Senna recovery → Renn +5.

## 14.3 Party membership

The default says Party is an official durable state for an NPC accompanying the players on an ongoing undertaking. Add requires explicit mutual agreement to accompany beyond the immediate scene. Temporary cooperation, employment, deals, alliances, or shared immediate goals are insufficient by themselves.

---

# 15. Narrative Events

## 15.1 Documented lifecycle

A Narrative Event:

1. is defined in `narrativeEvents`;
2. does nothing until a trigger starts it;
3. supplies `beats` to the storyteller and intent functions while active;
4. uses the same beats to judge whether its intended outcome has happened;
5. uses `targetTurns` as a soft pacing goal;
6. may force-complete only as a fallback after 2× targetTurns when AI has judged neither complete nor stopped;
7. fires `onCompleteEffects` on completion;
8. has only one active event at a time;
9. can stop/suspend and later resume.

## 15.2 Observed

### Homecoming
`Occasion: Home Has Its Own Plans` starts at Turn 0 and guides the homecoming scene.

### First Blood
`First Blood: The Wrong Suspect` starts at Turn 0 and remains active through combat/social disruption until the mob situation is stable enough for investigation to continue.

### Overboard
`Danger on North Canal` continues while the boarding fight evolves and completes when the immediate pirate danger is resolved.

The saves contain event-completion checks whose prompts explicitly distinguish:

- continuing engagement;
- temporary disengagement;
- intended completion;
- active-turn pacing.

---

# 16. Triggers: world behavior bridge

Triggers are one of Voyage's most important world-package mechanisms.

## 16.1 Documented execution

Within a trigger:

1. all conditions evaluate;
2. optional script runs;
3. effects apply.

Phase:

- any `action`/`action-text` condition → Planning;
- otherwise → State after story.

`triggerWritable` is persistent storage and can be read through typed conditions.

## 16.2 Why this matters

This lets a world author combine:

### deterministic conditions

- party location/area/realm;
- player level;
- traits;
- quest status;
- stored booleans/numbers/strings;
- game tick;

### semantic conditions

- action meaning;
- story meaning;

### deterministic effects

- write flags/numbers/strings;
- resource changes;
- traits;
- location;
- quest state;
- narrative-event start;
- party next steps;

### bounded programmatic logic

- trigger `script`.

## 16.3 Observed

Saves persist:

- `triggerCount`;
- trigger-condition logs;
- trigger-effect logs;
- `triggerWritable`.

Init triggers add traits and start events. Later story checks can complete objectives, award progression, surface content, or cascade follow-up state.

## 16.4 Documented authored scale

Current Larion 20260815:

- 730 triggers
- 261 script triggers
- frequent `read-boolean`, `party-location`, `player-traits`, `story`, `action`
- frequent `write-boolean`, `player-traits`, `story`, `narrative-event-start`

OverLord and DC x Marvel show similarly rich usage.

These records show that authored packages can combine deterministic storage/effect logic with semantic conditions at different scales.

---

# 17. Quests

## 17.1 Documented

Quest state includes a lifecycle roughly covering:

- Hidden
- Available
- Accepted
- movement/objective progress
- Completed

Triggers can surface quests; Story Starts can seed them; available quests can expire/reject; accepted quests can be abandoned.

## 17.2 Observed

Magnus tick 8 demonstrates multiple persistent consequences in one resolution:

- Elian defeated;
- combat settlement;
- mana cost;
- objective completion;
- `First Blood` completed;
- `Complete Your Initiate Trial` completed;
- XP awards;
- subsequent trigger cascades.

This is strong evidence that quest updates are downstream of established turn outcomes rather than a Narrator-only concept.

---

# 18. Movement and geography

Current Beta exposes separate semantic intents for:

- `move`
- `travel`
- `teleport`
- `fastTravel`

World data provides:

- Realm
- Region
- Location
- Area
- location paths
- coordinates/travel structure

Observed Alpha saves persist location/area context and timeline visits.

Cyran's `Empyrean Wings` demonstrates an ability that changes physical positioning without automatically changing Location.

---

# 19. Items and equipment

The current default defines:

- item categories;
- equipment slots;
- starting-item hooks.

World content/traits/skills provide authored starting gear.

Observed:

- equipment commands appear in logs;
- recovery consumes inventory;
- a turn can add a newly created item while consuming others.

---

# 20. Dynamic NPCs and generated content

The neutral default can have no authored NPCs while still shipping:

- `generateNewNPC`
- `generateNPCDetails`
- NPC type/archetype systems.

Current Beta documents level assignment around party level when NPC level is omitted and the NPC first becomes visible.

Alpha First Blood introduces Elian Strand as a mechanically active NPC later in the session.

DND DE is an extreme authored example with zero authored concrete NPCs but many `npcTypes`.

---

# 21. Memory and summarization

Voyage saves expose multiple continuity layers:

- `memoryBank`
- `playerMemories`
- `summaryState`
- summary streams
- `tier1Summary`
- per-memory `gameTick`, `lastUsedTick`, score/type
- `referenceEntities`

Current default `generateNPCIntents` explicitly treats **Past Story Summary and Recent Story as authoritative** and forbids replaying established beats.

Current Wiki documents a dedicated `summarization` task; the default world leaves its `custom` slot empty, meaning base memory behavior exists without world-specific prompt text.

---

# 22. Current default AI task surface

The 20260816 Alpha and Beta defaults each contain 14 AI instruction groups:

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

This task split is itself an architectural clue. Voyage does not put every world behavior rule into one universal Narrator prompt.

---

# 23. What the current default changed compared with the old 20260722 default

This report does not use the old default as current authority, but comparing it explains why replacing it matters.

The old `generateStory` had only:

- `Victory and Downtime`
- `Character Behavior`
- `Style Principles`
- `custom`

The current 20260816 default adds:

- `How to Use the Narrator`
- `Turn Structure`
- `Turn Boundaries and Endings`
- `Player Agency`
- `Combat Narration`

These additions formalize behaviors visible in the dated source records:

- current-turn payload must actually be rendered;
- player speech/action authorization is explicit;
- turn stopping behavior is clearer;
- narration is intentionally sparse;
- combat mechanics and narration are explicitly separated.

The older default does not contain these authored behavior descriptions.

---

# 24. What custom world packages teach us

Custom worlds answer a different question:

> **What can a Voyage world author express through the existing engine?**

They do not prove the engine itself behaves a certain way.

## 24.1 Current Larion 20260815

- 100 item types
- 3 realms
- 29 regions
- 252 locations
- 150 NPCs
- 29 NPC types
- 730 triggers
- 316 lore entries
- 61 quests
- 164 Narrative Events
- 57 skills
- 376 abilities
- 257 traits
- 28 Story Starts
- 261 scripted triggers

This is a strong demonstration of:

- deterministic storage;
- semantic action/story checks;
- multi-turn Narrative Events;
- quest/event cascades;
- broad AI instruction customization.

## 24.2 Dominion

Its NPC-intent instructions demonstrate extremely custom decision policy layered on the same `generateNPCIntents` slot.

## 24.3 OverLord

Uses multi-turn events with explicit present/absent behavior and structured completion effects.

## 24.4 DC x Marvel

Shows the engine authoring surface can scale to hundreds of locations, NPCs, triggers, quests and over a thousand abilities/traits.

## 24.5 DND DE / 金庸群侠

Show very different content strategies on the same schema: one can lean on types/generated NPCs; another can author many named NPCs with relatively few triggers.

---

# 28. What is still Unknown

The following should stay explicitly Unknown until better evidence exists:

1. exact private server source code;
2. exact Alpha `baseDamage` derivation;
3. exact parity of Alpha and current Beta check/RNG constants;
4. complete priority/stacking graph for all combat conflict types;
5. hidden prompt envelopes around every AI task;
6. exact retry/fallback behavior of private model calls;
7. full memory ranking/retention algorithm;
8. all travel-time and encounter-generation internals;
9. every edge case in death/revival;
10. exact trigger semantic classifier quality/thresholds;
11. exact dynamic NPC identity/deduplication internals.

Unknowns remain unresolved until direct evidence changes their status.

---

# 29. Source index

## Live Beta Wiki

- `https://wiki.unofficial.voyage/`
- `/ai/generateStory`
- `/ai/generateInitialStart`
- `/ai/generateActionInfo`
- `/ai/generateNPCIntents`
- `/ai/generateNPCUpdates`
- `/mechanics/triggers`
- `/mechanics/skills`
- `/world/npcs`
- `/world/narrativeEvents`
- `/tools/api`

## Current default authored packs

- `Default Alpha World Pack - 20260816.json`
- `Default Beta World Pack - 20260816.json`

## Observed saves/snapshots

The corrected dated research corpus contains these five independent sources:

- `voyage-v35-homecoming-tavio-copperstone-turn0-reference.json`
- `voyage-v35-homecoming-tavio-ronansay-village-turn0-reference.json`
- `voyage-v35-overboard-Senna-reference.json`
- `voyage-v35-overboard-cyran-reference.json`
- `Voyage-alpha-v35-FirstBlood-Magnus-reference.json`

The unavailable Sarva snapshot is excluded. The same-display-name Magnus copy is duplicate/supporting material and is not an independent source.

## Documented authored worlds

- `Official World - Larion - 20260815 - 2 warnings.json`
- `Official World - Larion - 20260810.json` (historical)
- `Dominion Become the God they Remember - 20260815.json`
- `OverLord - 20260815 - 40 warnings.json`
- `DC x Marvel - 20260815.json`
- `DND DE - 20260722.json`
- `金庸群侠 - 20260801.json`

---

## Final research status

**Observable contract coverage: high.**
We can now describe the broad Voyage behavior architecture with strong evidence instead of guessing.

**Private implementation coverage: intentionally incomplete.**
Where the engine source or exact Alpha formula is unavailable, this reference says `Unknown` and preserves that evidence boundary.
