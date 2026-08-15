# Voyage Alpha Save Trace Report

**Research snapshot:** 2026-08-16

> **Live Wiki freshness policy**
>
> This research is a **2026-08-16 evidence snapshot**. Any claim about the *current* Voyage Beta Wiki, schema, field semantics, numeric rules, task contracts, or other behavior that may have changed must be re-verified against the live source at `https://wiki.unofficial.voyage/` (prefer its current page/API data).
> The version observed during this research pass was **2.35.0 on 2026-08-16**; that version number is historical evidence, not a permanent current fact.
> Newer live Wiki evidence overrides Beta-documented statements in this snapshot. Alpha authored/observed evidence remains version-scoped evidence and must not be silently replaced by Beta documentation.

**Purpose:** trace every independent Alpha Voyage save/snapshot found in the uploaded project corpus and extract observed behavior contracts.
**Evidence label:** everything in this report is **Alpha observed** unless explicitly marked otherwise.

---

# 1. Corpus enumeration

Uploaded-file search found **6 independent Alpha session/snapshot artifacts** relevant to Voyage behavior, plus **1 duplicate/supporting copy**.

| # | Artifact | Session | Scope | Independent |
|---|---|---|---|---|
| 1 | `voyage-v35-homecoming-tavio-copperstone-turn0-reference.json` | Tavio / Homecoming / Copperstone | tick 0 | yes |
| 2 | `voyage-v35-homecoming-tavio-ronansay-village-turn0-reference.json` | Tavio / Homecoming / Ronansay | ticks 0–3 | yes |
| 3 | `voyage-v35-overboard-Senna-reference.json` | Senna / Overboard | ticks 0–6 | yes |
| 4 | `voyage-v35-overboard-cyran-reference.json` | Cyran / Overboard | ticks 0–4 | yes |
| 5 | `Voyage-alpha-v35-FirstBlood-Magnus-reference.json` | Magnus / First Blood | ticks 0–9 | yes |
| 6 | historical `粘贴的文本 (1).txt` file id `file_00000000506081fb8c77bafbce6df92e` | Sarva / Overboard | tick 0 CreateCharacter snapshot | yes |
| — | same-display-name `粘贴的文本 (1).txt` file id `file_00000000257081fd8f35d3968c540910` | Magnus / First Blood copy | duplicate/supporting | no |

The active `/mnt/data/粘贴的文本 (1).txt` is the Magnus duplicate/supporting copy. The separate Sarva snapshot is accessible through uploaded-file search and is treated as an independent artifact.

No additional independent Voyage saves were found in the available uploaded-file search corpus during this pass.

---

# 2. Common exported Alpha structures

Across the long saves, the following structures recur:

```text
engineState
gameConfig
characters
partyState / world state
turnData[]
timelineLocationVisits
triggerWritable
journalEvents
memoryBank
summaryState
systemResults
logs
```

`turnData[]` commonly contains:

```text
type
tick
playerInputs
storyMessage
locationContext
musicContext
logs
actionResults.modelResult.actions
pastUpdates
statusUpdates
npcIntentResults.modelResult.intents
storyParagraphs
planningTriggered
stateTriggered
```

The Magnus save also exposes top-level:

```text
systemResults.intent
systemResults.planning
systemResults.story
systemResults.state
systemResults.memory
systemResults.logs
```

This is the strongest Alpha evidence that intent, planning/resolution, story, state, and memory are separate exported stages/results.

---

# 3. Tavio — Homecoming — Copperstone — Turn 0

Source:
`voyage-v35-homecoming-tavio-copperstone-turn0-reference.json`

## 3.1 Runtime state

- `engineState.ticks = 0`
- `startingPlayer = Tavio`
- `storyStartName = Homecoming`
- no player input
- no resolved player actions
- no NPC intents

## 3.2 Persistent initialization

Status:

`Narrative Event Started: Occasion: Home Has Its Own Plans`

`triggerWritable` contains durable occasion state:

- `occasionInitDone = true`
- `occasion_active = true`
- `occasion_flavor = homecoming`
- `occasion_stage = open`

`timelineLocationVisits` records Copperstone at tick 0.

The init trigger log shows a sequence of effects including:

- player-trait bootstrap;
- semantic/context space gates;
- level-tier guidance;
- `occasion_init_homecoming`;
- `narrative-event-start`.

## 3.3 Memory / summary

The opening generates:

- `memoryBank` character background;
- `tier1Summary`;
- `summaryState` with a root stream and turn-0 summary.

## 3.4 Observed contract

**Turn 0 is allowed to mutate durable world state before any player action.**

The opening can simultaneously:

1. establish authoritative location;
2. initialize package-specific storage;
3. start an active Narrative Event;
4. create story text;
5. create continuity summary/memory.

This is useful evidence for TAS Turn 0: opening world-task state should not depend on post-hoc prose parsing.

---

# 4. Tavio — Homecoming — Ronansay Village — ticks 0–3

Source:
`voyage-v35-homecoming-tavio-ronansay-village-turn0-reference.json`

This is one of the most useful non-standard input traces because the player intentionally gives disruptive multi-clause commands.

## Tick 0 — opening

- no player input
- Narrative Event starts: `Occasion: Home Has Its Own Plans`
- major update marks entry into a safe residential cottage
- no NPC intent yet
- summary/memory created

### Contract
Homecoming event and location continuity are already active before first player action.

---

## Tick 1 — one input becomes multiple player actions

Player gives a single multi-clause command containing unrelated behavior plus an attempted attack.

Resolved player actions:

1. Tavio `other`
   - difficulty `medium`
   - `mixed results`
   - score `-35`
2. Tavio `attack`
   - difficulty `medium`
   - `mixed results`
   - piercing
   - impact `100`

NPC intent proposals:

- Bracken: `other`
- Brynna: `other`
- Corbin: `preventAttack` targeting Tavio
- Maeve: `other`

Resolved action list also contains those NPCs with success levels:

- Bracken: basic success
- Brynna: success
- Corbin preventAttack: critical success
- Maeve: great success

Status updates:

- Tavio inflicts 15 damage to Brynna
- relationship with Brynna -10

Damage log:

```text
10.5 baseDamage
× combinedMultipleActionModifier
× itemMultiplier
× impactModifier
× randomFactor
× damageReduction
× typeModifier
× difficultyModifier
× armorReduction
+ 5 flat combat attribute bonus
= 15 final damage
```

### Contracts

1. **One input can decompose into multiple player actions.**
2. NPC intents are generated as a separate proposal list.
3. The final resolved action list combines player and NPC actions with success levels.
4. Damage and relationship updates are structured post-resolution consequences.
5. A `preventAttack` action can coexist with an attack rather than simply blocking the entire turn.

---

## Tick 2 — player does a non-combat action while NPCs escalate mechanically

Player:

- `other`
- difficulty/simple
- success/simple

NPC intents:

- Bracken `attack`
- Brynna `evade`
- Corbin `subdue`
- Maeve `defend`

Resolved actions assign success levels.

Status:

- COMBAT event exists even when applied damage is empty/zero
- relationship changes:
  - Brynna -10
  - Maeve -10
  - Corbin -5
  - Bracken -5

### Contracts

1. **NPC consequential mechanics do not require a player attack that turn.**
2. `attack`, `evade`, `subdue`, `defend` participate in a shared conflict.
3. Combat can resolve to zero damage and still be a real mechanical turn.
4. Post-story/state relationship changes can affect multiple NPCs from the same beat.

---

## Tick 3 — player self-directed attack + NPC responses

Player action:

- `attack`
- medium
- success
- slashing
- impact 100

NPC intents:

- Bracken `attack`
- Corbin `other`
- Maeve `attack`
- Brynna `other`

Status:

- Bracken damages Tavio
- Maeve damages Tavio
- explicit player health resource loss

### Contracts

- target identity can be the player;
- NPC→player damage uses the same broad combat pipeline;
- player and multiple NPC actions resolve in one turn;
- combat state and resource state are both persisted.

---

# 5. Senna — Overboard — ticks 0–6

Source:
`voyage-v35-overboard-Senna-reference.json`

This save is the strongest evidence for **NPC autonomous consequential combat**.

## Tick 0 — event initialization

Status:

- `Narrative Event Started: Danger on North Canal`
- several `NPC_CONVERSATION` records exist from opening/context interactions

No NPC intent results yet.

### Contract

Narrative Event state exists before ordinary turn combat begins.

---

## Tick 1 — player only asks for help; NPC combat proceeds

Player input is quoted speech.

Resolved player action:

- `interactNPC`
- `simple`
- success `simple`

NPC intents include:

- Kester `attack` → Senna
- Balin `defend`
- Coral `other`
- crow `other`
- Swoop `attack`
- Renn `other`
- Scraw `other`

Status:

- Kester inflicts 17 damage to Senna

A damageCalculation log shows the full mechanical pipeline.

### Contract

> **NPC combat is independent of whether the player's current action is an attack.**

The player can speak while the battlefield continues.

---

## Tick 2 — player attack + dense NPC combat

Player:

- `attack`
- medium
- basic success
- slashing
- impact 120

NPC proposals:

- Scraw attack Senna
- Kester attack Senna
- Swoop attack Balin
- Renn defend
- Balin defend
- other NPC actions

Status:

- Senna damages an albatross NPC for 2
- Scraw damages Senna for 30
- Kester damages Senna for 20
- Senna loses stamina

### Contract

Multiple attacks and defenses from multiple actors can resolve together and persist several resource effects.

---

## Tick 3 — player only shouts; combat continues

Player:

- `other`
- `simple`

NPCs:

- several attacks
- Scraw defend

Status:

- Kester damage
- crow damage

### Contract

The battle has its own actor activity independent of player mechanical intent.

---

## Tick 4 — player tries to leave; enemies attack during exit

Player:

- `other`
- medium
- success

NPC intents: 7 entries.

Relevant attackers:

- crow attacks Senna
- Kester attacks Senna
- Swoop attacks Senna

Status text reports:

- crow 19 damage
- Kester 23
- Swoop 21
- Narrative Event Completed: `Danger on North Canal`

Structured combatEvents show:

- crow final -19
- Kester final -23
- Swoop final applied amount **0** while Senna is already `Near Death`

### Contracts

1. movement/escape can be resolved in the same beat as hostile reactions;
2. multiple NPCs can attack the player during a non-attack player action;
3. raw/displayed damage intent and final applied amount can differ;
4. mortality floor/state can affect final application;
5. Narrative Event completion can occur in the same turn as combat state changes.

---

## Tick 5 — Continue

Player:

- `other`
- simple

NPC intents still exist:

- Coral attack
- Renn other
- Balin defend

No status updates.

### Contract

“Continue” advances the world; it does not mean “nothing happens”.

---

## Tick 6 — Recover

Player:

- `other`
- simple

No NPC intents.

Status:

- inventory:
  - Iron Dagger -1
  - health potion -1
  - Bloodstained Cloth With Black Feather +1
- Renn relationship +5
- health +10 and +20

### Contracts

A quiet/recovery turn can atomically produce:

- inventory consumption;
- inventory creation;
- relationship update;
- multiple resource heals.

Consequential state is broader than combat damage.

---

# 6. Magnus — First Blood — ticks 0–9

Source:
`Voyage-alpha-v35-FirstBlood-Magnus-reference.json`

This is the richest supplied trace for:

- player combat;
- NPC conflict;
- impossible actions;
- dynamic NPC appearance;
- multi-intent NPC combat;
- ability attack;
- quest completion;
- XP/reward cascades;
- systemResults phase export.

---

## Tick 0 — active event + opening

Status:

`Narrative Event Started: First Blood: The Wrong Suspect`

Opening establishes:

- Millbrook
- Village Common
- mob
- Tarth
- Tarain
- vampire problem
- player's trial role

No player action or NPC intent yet.

---

## Tick 1 — player attacks Tarth

Player:

- `attack`
- easy
- basic success
- score -2
- piercing
- impact 150

NPC intents:

- Tarth `evade`
- Tarain `defend`

Resolved NPC success:

- Tarth evade: mixed results
- Tarain defend: success

Status:

- Magnus inflicts 12 damage to Tarth
- Tarth relationship -10
- Magnus stamina -5

Damage evidence elsewhere in the save shows raw damage reduced by evasion.

### Contracts

1. the player's explicit attack gets a real formal result;
2. NPC defense/evade is formal;
3. damage, relationship, and cost are separate state outputs;
4. story later renders the mechanical result.

---

## Tick 2 — very difficult attack fails

Player:

- `attack`
- extremely hard
- critical failure
- score -90

NPC intents:

- Osco attack Magnus
- Osco defend
- Tarain defend
- Tarth evade

Status:

- Osco inflicts 1 damage on Magnus
- Magnus stamina -5

### Contracts

- hard failure can coexist with NPC counteraction;
- an NPC can receive multiple intents/actions in one turn;
- failure is mechanically explicit rather than narrator-invented.

---

## Tick 3 — player analyzes/talks; event completes

Player:

- `other`
- simple

NPC intents:

- Osco defend
- Tarth evade

Status:

`Narrative Event Completed: First Blood: The Wrong Suspect`

### Contract

Event completion is driven by the achieved story state, not by a fixed number of combat turns.

---

## Tick 4 — impossible supernatural reconstruction

Player:

- `other`
- `impossible`
- `impossible`
- score -100

Status:

- Magnus -15 mana

### Contract

**Failed/impossible attempts may still incur costs.**

This is an important anti-assumption for TAS.

---

## Tick 5 — ordinary question

Player:

- `other`
- simple

No NPC intent, no status.

### Contract

Zero-intent turns are valid.

---

## Tick 6 — Elian enters active combat

Player:

- `interactNPC`
- simple

NPC intents:

- Elian Strand `attack` Magnus
- Elian Strand `preventAttack` Magnus

Status:

- Elian inflicts 19 damage
- General event/XP text records the ambush

### Contracts

1. a later-scene NPC can become a formal mechanical actor;
2. an NPC can combine offense and control;
3. player dialogue can coexist with hostile NPC mechanics.

---

## Tick 7 — player boasts; Elian attacks twice

Player:

- `other`
- simple

NPC intents:

- Elian attack Magnus
- Elian attack Magnus
- Tarain attack Elian

Resolved:

- Elian great success slashing
- Elian success psychic
- Tarain basic success piercing

Status:

- 12 damage
- 9 damage

### Contract

High-importance NPCs can perform multiple meaningful actions in one turn.

---

## Tick 8 — Heavenfall

Player:

- `attack`
- medium
- great success
- score 38
- radiant
- impact 150

NPC intents:

- Elian `evade`
- Tarain `preventAttack`

Status includes:

- Magnus inflicts 106 damage to Elian
- Elian defeated
- objective completions
- mana -30
- two quest completion rewards
- multiple XP awards
- General event record

### Contracts

One resolved action can cascade into:

```text
combat result
→ death/defeat
→ quest objectives
→ quest completions
→ resource cost
→ XP
→ story/state trigger cascades
```

This is the clearest “consequential turn” example in the corpus.

---

## Tick 9 — post-combat dialogue

Player:

- `other`
- simple

No NPC intents.

Status:

- objective state remains/cascades
- general summary records aftermath and recovered objects

The save's `systemResults` at this final state explicitly shows:

```text
intent.playerIntentResults
intent.npcIntentResults

planning.playerActionInfo
planning.actionResults
planning.triggerResults
planning.encounterResults
planning.musicAndAmbienceResult
planning.damageResults

story.playerStoryResults
story.storyMessage

state.triggerResults

memory.playerMemories
memory.relevantMemoryResults
```

### Contract

This exported shape strongly supports the phase/responsibility model used in the master reference.

---

# 7. Cyran — Overboard — ticks 0–4

Source:
`voyage-v35-overboard-cyran-reference.json`

This artifact was available through uploaded-file search during the research pass but was not mounted in `/mnt/data`, so this trace uses directly retrieved file-search evidence.

## Tick 0

- game initialized
- quest command accepted
- pending command: `Use Empyrean Wings to levitate`
- no action results yet

## Tick 1 — ability movement

Story shows Cyran spreading his wings and levitating above the deck while the boarding fight begins.

Later character state records:

- `Empyrean Wings.lastUsedTick = 1`

### Contract

An ability can produce a concrete physical/mobility result and durable ability-use state without changing Location.

## Tick 2 — player attacks Scraw

The saved summary says:

- Cyran attacks Scraw with a sword;
- Scraw parries;
- Scraw remains uninjured;
- Coral subdues Scraw;
- crew members defend/act.

### Contract

A player attack can mechanically resolve to a no-damage/parried outcome while NPCs continue acting.

## Tick 3 — Voice of the Oath

Resolved player action:

- type `other`
- action `Use Voice of the Oath to Scraw`
- difficulty `medium`
- success
- score 16

Resolved NPC actions include:

- Coral `subdue` Scraw → basic success
- Scraw `attack` → success
- additional crew actions

### Contract

A social/command ability can be mechanically weighted even when the action type is `other`.

## Tick 4 — subdue prevents damage

Damage log:

- Scraw initially computes 11 damage to Cyran.
- `damageEffects` immediately updates Scraw damage from 11 to **0** because Scraw is subdued by Coral.

Same turn logs include quest/reward semantic checks.

### Contracts

1. raw damage and final applied damage are distinct;
2. `subdue` can directly cancel an attack outcome;
3. story/world progression checks can follow combat resolution.

---

# 8. Sarva — Overboard — tick 0 CreateCharacter snapshot

Source:
historical uploaded file `粘贴的文本 (1).txt`, file id `file_00000000506081fb8c77bafbce6df92e`.

Observed state:

- `heroesVersion = 35`
- `engineState.ticks = 0`
- `phase = CreateCharacter`
- `startingPlayer = Sarva`
- `storyStartName = Overboard`
- initialized health/mana/stamina
- attributes
- skills
- unlocked abilities
- traits
- starting gear state
- Narrative Event `Danger on North Canal` started by tick 0
- `timelineLocationVisits` records North Canal
- `journalEvents` contains adventure start
- `triggerWritable` contextual flags initialized

### Contract

Character creation/start initialization assembles a rich formal character before ordinary play begins. Trait/skill/ability/item contributions are materialized into runtime character state rather than remaining only prose descriptions.

---

# 9. Cross-save contracts

These are supported by more than one independent Alpha save.

## 9.1 NPC Intent is a proposal, not an outcome

Supported by Tavio, Senna, Magnus, Cyran.

`npcIntentResults` and resolved `actionResults` are distinct layers.

**Confidence: very high.**

## 9.2 NPCs can act consequentially on non-combat player turns

Supported by Senna and Magnus.

**Confidence: very high.**

## 9.3 Player input may decompose into multiple actions

Supported strongly by Tavio tick 1.

**Confidence: high.**

## 9.4 Defensive/conflict actions modify attacks

Supported by:

- Tarth evade;
- Tarain/Maeve/Balin/Renn defend;
- Corbin preventAttack;
- Coral subdue;
- Cyran raw 11 → final 0.

**Confidence: very high.**

## 9.5 Narration follows structured mechanics

Supported by combat/action result alignment in all long combat saves and the current default authored Narrator contract.

**Confidence: very high.**

## 9.6 Narrative Events persist across turns and complete on story/world outcome

Supported by Homecoming, First Blood, Overboard.

**Confidence: very high.**

## 9.7 State updates can cascade across subsystems in one turn

Examples:

- combat + relationship + resource;
- combat + event completion;
- combat + quest + XP + resource;
- inventory + relationship + resource.

**Confidence: very high.**

## 9.8 Failed attempts may still cause costs/consequences

Magnus impossible action spends mana; combat failures allow counters.

**Confidence: high.**

## 9.9 Zero NPC Intent is valid

Opening turns and calm turns show empty intent arrays.

**Confidence: very high.**

## 9.10 Memory/summary is a real continuity subsystem

All long saves expose summaries/memory; NPC intent defaults explicitly consume them as authoritative history.

**Confidence: very high.**

---

# 10. Alpha-specific Unknowns

The saves do not establish:

- exact baseDamage formula;
- exact success-score random deck/distribution;
- exact NPC success RNG distribution;
- complete stacking/priority rules for every defend/evade/subdue/preventAttack combination;
- exact private model call count/order;
- complete trigger semantic classifier implementation;
- complete memory ranking algorithm;
- all death/revival rules;
- all movement/travel formulas;
- every dynamic NPC generation/deduplication rule.

Current Beta documentation may answer some of these for Beta. Those answers remain **Beta documented** unless an Alpha trace corroborates them.

---

# 11. TAS implications derived from Alpha observation

These are recommendations, not Alpha facts.

1. **Consequential NPC action needs a formal resolution path.** The save evidence directly supports `intent → resolution → state → narration`.
2. **A player action can be semantically rich without a giant action schema.** One input can map to multiple attempts.
3. **Defenses should be formal conflict modifiers.** They should not rely on the narrator deciding to block an attack.
4. **Costs should be independent from success.**
5. **A turn can commit multiple types of state change atomically.**
6. **Narrative Events are good story-direction primitives because they persist without scripting every turn.**
7. **Turn 0 should initialize authority first and narrate second.**
8. **Regression tests should cover the full turn pipeline**, because a local helper can pass while intent/resolution/story/state integration fails.

---

# 12. Source identifiers

For future file-search retrieval:

- Tavio Copperstone: `file_00000000366c81fda748a1b70d16f3c0`
- Tavio Ronansay: `file_00000000152c8230b77a424c6efac9a3`
- Senna Overboard: `file_00000000ee1081fda7e796468ae983a4`
- Cyran Overboard: `file_00000000dc8081fdb305fdf318d6e332`
- Magnus First Blood: `file_00000000c58082309f13489f37d56925`
- Sarva Overboard snapshot: `file_00000000506081fb8c77bafbce6df92e`
- Magnus duplicate/supporting copy: `file_00000000257081fd8f35d3968c540910`

---

## Research status

The Alpha behavior corpus now supports a strong observable contract for the full turn flow. Remaining gaps are mostly exact private formulas and hidden orchestration rather than broad behavioral architecture.
