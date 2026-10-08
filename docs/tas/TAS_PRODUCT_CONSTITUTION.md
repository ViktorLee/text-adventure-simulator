# TAS_PRODUCT_CONSTITUTION.md

> Document role: durable product and Authority principles.
> Fixed path: `docs/tas/TAS_PRODUCT_CONSTITUTION.md`. Modify it only when the Owner explicitly changes long-term product semantics; ordinary implementation progress belongs in `docs/tas/TAS_CURRENT_STATE.md` and `docs/tas/TAS_ROADMAP_AND_DEFERRED.md`.

This document records product and technical semantics that have already been discussed and should not be casually rediscovered or reversed.

Repository reality still wins when this document conflicts with current code.

---

# 1. Product North Star

TAS should let a player express an action naturally, understand what they mean, adjudicate what the world actually permits, and turn that result into an engaging scene.

Core experiential flow:

`Intent → Authority / Preconditions → optional Action Assessment / Check → Narrative → Reducer atomic commit`

## Programmatic GM Runtime

The Programmatic GM Runtime wraps the entire Turn. It owns orchestration, Authority and preconditions, state projection, and commit coordination. It selects the cheapest safe path for the current input; deterministic commands and narrative-only Turns do not require an AI assessment.

### Optional Action Assessment（Fast GM capability）

Fast GM / Action Assessment is an on-demand semantic interpretation capability for meaningful non-deterministic freeform intent that Runtime cannot safely resolve through a deterministic command or a tiny explicit narrative fast path. It is not a universal per-Turn stage: deterministic commands skip it, complete direct-speech fast paths skip it, and Opening uses its own pipeline. Fast GM identifies attempted meaning and bounded binding/check candidates; Resolver and Reducer retain all Hard State Authority.

When invoked, it understands:

- WHAT the Player is trying to do
- WHO / WHAT is involved
- WITH WHAT
- HOW

It does not own:

- final success/failure
- dice results
- Damage
- Death
- permanent StateOps

## Game language scope（Owner decision, 2026-09-17）

New-game primary language determines both new narrative generation and reading language, independently of UI locale and world source language. New natural-language entity fields follow the captured generation language while stable IDs, references, identity and facts remain unchanged. Each narrative record and block preserves its source language and any saved translation language. Between-turn language changes affect future generation; in-flight requests retain their language snapshot. Historical originals are never rewritten or translated from a previous translation: existing translations are reused, and missing display translations are requested progressively from original text. Legacy records without tags inherit their pre-change session language before settings change. World reference translation also follows reading language and actual visible exploration; starting a game never requires whole-package translation. Translation preserves meaning, voice, register and intensity, prioritizes precision for rules and statistics, and does not embellish or sanitize. Session formatVersion remains 2; optional language metadata and display preferences are backward compatible.

## Narrator

Narrator is the core player-facing creative step. A normal narrative-only Turn ideally needs one Narrator call after the Runtime has resolved the available authority; it receives the resolved understanding and turns the Turn into a scene.

It does not reroll, re-adjudicate or create permanent authority.

The Runtime compiles a deterministic Prompt Envelope for Narrator calls. The model sees the effective current Task policy, bounded hard scene facts, Player Intent, one soft continuity capsule, the fixed Resolved Result, explicit Authority Boundary and output contract; the complete internal NarrativeBrief and registry/source diagnostics remain Runtime-only. Prompt-size diagnostics are numeric and observational, while the full NarrativeDraft validator continues to protect the output boundary.

The Runtime contract is:

> Programmatic orchestration establishes what can happen; optional assessment resolves only what deterministic rules cannot; Narrator makes that authorized result worth playing.

## Stable product and repository boundaries

The still-valid long-term principles from the former `docs/PROJECT_BRIEF.md` are consolidated here:

- TAS is local-first: player saves, imported world packages, checkpoints and project records remain under the player's control. Local-first does not require every AI provider to run locally; external model access cannot become permanent Game State authority.
- Every world uses the same GM / Rules / Narrator / Reducer pipeline. A World package provides data, instructions, entities and relationships; it does not register world-specific Runtime branches or executable behavior.
- `Narrator` is the player-facing AI identity. Action Assessment / Fast GM and Programmatic GM Runtime are internal implementation responsibilities, not additional visible characters.
- Important permanent facts must remain traceable to formal world sources, Player/Owner decisions, approved StateOps and Reducer transactions rather than free prose alone.
- The game repository does not treat imported World packages as source-controlled product code. Original External exports remain read-only research/import inputs.
- Current UI acceptance targets desktop landscape use. Mobile and extreme aspect-ratio adaptation remain deferred product work rather than implicit requirements for every UI change.

---

# 2. The two halves of Player Intent

## Player intent is not accomplished fact

A Player can write:

> “I cut his head off.”

That is an intended action/outcome, not proof that:

- the attack hits
- Damage occurs
- the target is wounded
- the target dies

Rules and Reducer remain authoritative.

Long-term principle:

> 玩家输入表达的是“角色试图做什么”，而不是“结果已经成立”；即使行动条件不足、目标数量超过技能限制、环境中不存在所需对象，或玩家要求的结果本身不可能，TAS 也应保留这个可理解的行动意图，由 Authority 与 Resolver 根据当前世界事实、能力规则和前置条件把它收束成实际可发生的结果，并通过自然的场景反馈表现失败、受限、偏转或部分实现，而不是把这种正常玩家尝试升级成 Schema、Validator 或内部错误。

ActionAssessment interprets what the Player attempts, apparent requested targets, method and means. Rules select effective targets and authorize Checks or StateOps. Schema/Validator rejects malformed or unsafe structured contracts; target cardinality, unavailable prerequisites and impossible requested outcomes remain Resolver concerns. Clarification is reserved for materially different Player decisions after formal priority and deterministic authoritative ordering are exhausted.

## Player intent is still something worth performing

A failed or unsupported outcome should not automatically erase safe Player behavior.

Example:

Player invokes a nonexistent divine power to summon a storm.

Rules may block:

- actual weather change
- magical Damage
- gaining an Ability
- permanent Canon

Narrative may still enact:

- the Player stopping
- raising a hand
- speaking an invocation
- waiting for an answer
- ordinary wind continuing
- an NPC watching
- a momentary awkward reaction

Product principle:

> Authority should bound consequences, not erase performance.

Do not turn every blocked action into a system rejection.

---

# 3. Formal authority pipeline

Permanent state flow:

`Intent → authority/prerequisite check → optional Assessment/Check → approved result → Narrative → Reducer atomic commit`

Permanent state authority is owned by formal Rules + Reducer.

Narrative cannot directly create or modify:

- Checks
- Inventory
- Equipment
- Resources
- Quest
- Location / Area
- permanent Actor state
- Relationship state
- Canon
- Damage / Death
- other persistent Game State

Settlement is only derived from Reducer **actual `appliedOps`**.

Prose itself never upgrades into permanent state.

---

## Formal Status lifecycle and Ability cooldown

Formal Statuses carry actual supported rule effects. Temporary Status lifetime and authored Ability cooldown use the Session turn/game tick. World-clock duration and real waiting do not advance these mechanics.

AI may choose a source-bounded mechanic once; Runtime persists the concrete choice and executes it deterministically on later turns. An exact source value takes precedence over an AI-selected range. Damage or descriptive wound/blood prose alone does not create an ongoing Status.

Narrator receives semantic harm, recovery and mortality facts when these suffice for prose. Exact opaque HP/damage arithmetic remains in Runtime, Settlement and numeric UI, outside the provider-facing story projection; ordinary diegetic numbers remain available.

Narrative AI and Auxiliary AI are separately configurable responsibilities. Narrative continuity/planning uses Narrative AI; structured assessment and supported utility callers use Auxiliary AI. Deterministic Rules and Reducer retain authority regardless of model selection.

# 4. Narrative philosophy

## Validator protects authority, not prose quality

Fatal should be reserved for text that cannot safely be used, such as:

- no usable body text
- unrecoverable structural failure
- Resolver/fixedResolution conflict that cannot be isolated safely
- Narrative attempting illegal permanent StateOps
- unrecoverable major Player-agency violation
- content that cannot safely be displayed

Authority-blocking preserves usable prose while stripping, normalizing or ignoring invalid structured authority. Validator protects Authority; it does not grade literary quality, enforce playability richness, count NPCs, or act as a second GM.

Warnings/recoverable issues include ordinary:

- paragraph count
- reading-unit deviation
- mild tense/perspective drift
- narrator labels
- renderer-owned quote formatting
- ordinary characterActions/evidence defects
- imperfect dialogue/narration typing

Priority:

`usable AI prose + diagnostics > repair > fallback`

Repair only repairs contracts, parameters and formatting. It may fix wrappers, schema shape, field placement, local-ref formatting and renderer-owned presentation without adding, deleting, paraphrasing or otherwise changing the story. A repair that changes visible prose is rejected; when deterministic projection can retain the original prose, that prose survives.

Quality failure degrades richness before playability. Opening length, reading units, grounding, phase depth, source fidelity and ordinary prose style remain warnings/diagnostics and never become gameplay rejection by themselves.

Fallback is for:

- provider/process/network failure
- timeout
- empty output
- no usable prose
- Fatal repair still unsafe

Do not spend a second model call just to improve style or metadata.

---

# 5. Narrative performance

Preferred Turn shape:

`continuity → Player action enactment → authority/result → reaction → concrete new situation`

This is a soft composition target, not a five-paragraph schema.

Complex Player input can unfold across several Narrative beats even when Rules resolve only one primary consequential action.

Example:

Player input:

> casually approaches, smiles, reaches toward a blade, then attacks

Rules may resolve:

> one attack

Narrative may stage:

1. approach
2. feint/setup
3. weapon transition
4. one fixed attack result
5. NPC/environment response

Narrative beat decomposition is **not** multi-action authority.

No extra Check or StateOp is created merely because prose has more beats.

---

# 6. Player character agency and reaction

Narrator may perform the Player character's immediate moment.

Narrator may add low-stakes, momentary, reversible bodily/emotional reactions, for example:

- blink
- brief hesitation
- flinch
- frown
- dry laugh
- momentary embarrassment
- lowering a raised hand
- looking at an unchanged sky
- steadying breath

Narrator must not establish:

- enduring emotion
- deep motive
- belief
- promise
- preference
- relationship commitment
- future plan
- major decision
- identity-changing psychological conclusion

Shorthand:

> Narrator 可以替玩家演这一刻，但不能替玩家决定这个人是谁。

These reactions are prose only and do not become Status/Canon/Relationship.

---

# 7. Player speech

Player speech should be enacted when the input is actual speech.

Desired order:

`Before scene → Player utterance → response/reaction → resulting situation`

The fact that the Player **said** the words can be enacted.

The content of the words does not automatically become world truth.

Example:

> Player says “I am the king.”

Narrative may show the utterance.

It does not authorize a king title in Canon.

Structured Player dialogue should use canonical Player identity so name/color are renderer-owned.

---

# 8. Dialogue identity

Formal identity path:

`NarrativeDraft speaker → bound ActorInstance ID → canonical Actor name → Renderer`

Do not infer speaker identity from:

- prose name spelling
- `Name: dialogue`
- colon syntax
- punctuation
- spaces
- Chinese `·`
- nicknames in prose
- NER/regex

For AI-facing convenience, turn-local refs are preferred:

`actor@1 → Runtime binding → stable ActorInstance ID`

`delivery` contains short vocal tone/expression/speaking state.

Physical actions belong in narration.

---

# 9. Dynamic NPC authority

AI may propose plausible new NPCs.

A concrete person materializes as an `ActorInstance` when the current play requires one or more of:

- independent identity;
- independent formal consequences;
- independent rules resolution;
- independent action that matters to current play;
- persistence or continuity across Turns.

Speaking, waiting for the Player's response, or incidental one-off speech alone does not determine materialization when no independent game state is needed. An independently acting or consequential person may require materialization before Player interaction.

Its canonical display identity may be a proper name or a stable role / descriptor. Names, prose and NER are not Authority. `Importance` is not defined by predicted future relevance or probability of later interaction.

One `ActorInstance` represents one concrete independent individual, and one `ActorProposal` represents one proposed concrete independent individual. The turn-local proposal must explicitly declare `participantKind: "individual"`; missing or group/background declarations carry no materialization authority. When prose structurally identifies several people who independently enter, speak, move, attack, block, receive control or can be targeted, each receives a distinct Actor ref and stable instance even when they share one role or display label.

Anonymous crowds, background populations and non-independent groups may remain real scene facts or background requirements. They must not be expanded into N `ActorInstance`s merely because they are present or affected by a broad Player action. A group Actor cannot proxy several already-independent participants. Persistent group state, group-scale resolution, mixed group/Actor effects and group-to-Actor promotion require separate design.

Preferred chain:

`AI minimal actor proposal → Runtime validation → TAS stable Actor ID → minimal ActorInstance → authoritative Location/Area/presence → scene membership`

AI cannot decide permanent:

- Actor ID
- equipment
- inventory
- resources
- Quest
- relationship stage
- combat stats
- hidden mechanics

Do not automatically turn names discovered by regex/NER into authority.

---

# 10. Scene and physical location

Frozen semantics:

## Scene membership

Post-narrative interaction/story state.

## Actor Location / Area

Hard physical authority.

`scene.set` cannot authorize physical movement.

Actor physical movement requires formal movement authority such as `actor.move`.

Narrative continuity cannot teleport an NPC.

Scene interaction mode `reachable` is not the same as physically present.

---

# 11. Location hierarchy

`Realm → Region → Location → Area`

MOVE:

- changes Area inside the same Location
- should not create a Timeline Location stop

TRAVEL:

- changes Location
- may create a Timeline Location stop

Opening:

- must establish authoritative Location
- a simple Location may have no Area
- should receive a bounded current Location/Area signature with 2–4 high-signal canonical details
- treats Location grounding as a soft quality target; grounding deviation cannot trigger repair, regeneration or fallback

MOVE/TRAVEL prose should naturally show:

`current situation → departure → movement/journey → arrival → new environment`

without inventing a major Player motive or decision.

---

# 12. Context and continuity

Preferred context structure:

`Before → Player Intent → Resolved Result → After → Soft Narrative Continuity`

Give only current-Turn-relevant:

- Player
- Location / Area
- hard Scene Actors
- Actor policy
- Inventory / Equipment
- Resources / Status
- Quest/objective
- authoritative Canon
- recent Narrative
- intent
- assessment
- Checks
- approved/applied results
- forbidden outcomes
- language/style
- stop condition

History prose is useful for:

- style
- dialogue continuation
- visible continuity
- scene mood

History prose cannot automatically become:

- Actor location
- Inventory
- Equipment
- Quest
- Resources
- Check results
- Canon

Hard current state wins.

---

# 13. Opening Experience and narrative richness

Third-person present is the default soft style target.

Turn 0:

- is an independent Opening Experience with its own pacing and scene progression;
- values a complete playable first act over brevity;
- may be substantially longer than ordinary Turns and ignores the Reading Units slider;
- unfolds meaningful source events instead of compressing the opening into a synopsis or lore dump;
- develops the current situation, relationships, activity and pressure before stopping at a consequential Player choice;
- preserves Player agency and Authority while richness expands the scene: Narrator may develop events and dialogue, but may not decide major Player actions or commit permanent state.
- naturally establishes the current canonical Location/Area early through a few supplied spatial, environmental, infrastructure or sensory details rather than a whole-world lore dump.

Turn 0 uses an internal directed planning pipeline:

`Story Start → deterministic Opening Source Capsule → Opening Director → Runtime-resolved OpeningPlan → bound/pending Cast → Narrator → Authority projection → atomic Reducer commit`

The Opening Director is a framework-internal planning responsibility, never a visible AI persona or a gameplay gate. It plans bounded scene phases, the consequential handoff and three semantic cast categories: actionable individual scene participants, mentioned-only content and background groups/populations. A hard Story Start requirement preserves its source category: a required actionable individual belongs in Actor/Opening cast planning; a required background group remains a group/background requirement; required mentioned-only content remains mentioned-only. Runtime overlays every structured Story Start constraint, binds existing/World Actors, prepares only qualifying generated individual Actors as pending transaction state, and exposes only turn-local refs to Narrator. The Narrator writes the resolved plan and has no directed-opening authority to add Actors, alter the roster, create StateOps, choose Checks or decide Player actions.

Every distinct individual requiring independent identity, consequence, rules resolution, current action or continuity is materialized, and no others. A Social Opening may correctly have one focal individual; an Event Opening may require several same-role or same-name individuals with distinct refs. Incidental one-off speech may remain mentioned-only prose when no independent state is needed, and independent consequential action may qualify before Player interaction. Mentioned-only people and background groups never become present Actors merely because they are required source content or important in prose.

Director failure, timeout, malformed output or unusable planning falls back deterministically and Narrator still runs. Director has one planning attempt and no Repair, quality evaluator or retry chain.

Ordinary Turns should fit the current scene's necessary causal chain and visible reading rhythm.

- ordinary neutral Turn soft target remains around 700–1100 Unicode characters;
- ordinary neutral Turn remains roughly 6–9 readable units;
- Reading Units offset remains a soft preference for ordinary Turns.

Length, paragraph count and dialogue ratio are quality targets, not Authority invariants.

Do not repair solely for underlength.

Simple actions may be short.

Complex actions should have enough room to feel performed rather than summarized.

---

# 14. Equipment

Long-term base model remains dynamic:

```json
{
  "stackId": "inventory-stack-id",
  "slotId": "dynamic-or-null",
  "equippedAt": "timestamp"
}
```

Frozen:

- equipped items remain in Inventory
- `stackId` points to Inventory
- `slotId` may be dynamic or null
- do not restore fixed main-hand/off-hand assumptions
- do not infer slot from item name/body anatomy without explicit product design

Current automatic same-slot swap during carried-weapon attacks is **provisional experimental behavior**, not a frozen universal slot-capacity rule.

Do not generalize it without Owner review.

---

# 15. Narrative Retry

Frozen semantics:

> regenerate the Narrative of the latest committed Turn; do not re-execute the Turn.

Preserve:

- original Player Intent
- Action Assessment
- Resolver result
- Checks
- approvedOps
- appliedOps
- Settlement
- confirmed state

Only Narrative is regenerated.

Must not repeat:

- resource costs
- movement
- item grants/removals
- Damage
- Quest commits

Default eligibility:

- latest committed Turn only
- no later Turn has been committed

Turn 0 may be retried before Turn 1 commit.

A committed Turn 0 retry reuses its sanitized OpeningPlan snapshot and stable Actor bindings. It does not call Opening Director, mint or spawn another Actor, apply StateOps, repeat Settlement, or re-run the original Turn. Only the latest Narrative record and bounded retry diagnostics change. Existing Session v2 files without the optional snapshot remain valid.

---

# 16. Local Map

Desired local Map semantics:

- maintain `discoveredAreaIds`
- discovery is monotonic
- show current Area and all discovered Areas
- discovery does not grant movement permission
- undiscovered topology must not leak
- layout should be deterministic/stable across save/reload

World hierarchy and Movement authority remain authoritative.

---

# 17. Party

Party currently supports explicit optional membership, join/leave, and authored starting members. Full travelling-companion mechanics remain future work.

Do not equate:

- Scene Actor
- reachable Actor
- generated NPC

with Party membership.

No automatic Party creation from Scene.

---

# 18. Check reveal experience

Desired player-facing sequence:

`Intent → Check/authority adjudication → reveal result → Narrative → Settlement`

External reference behavior:

- Check card appears before story
- result is revealed
- story follows
- settlement/combat summary follows story

TAS principle:

- UI does not guess whether a Check is needed
- Runtime/Rules decide
- presentation never rerolls
- no Check means no Check card

Potential outcome vocabulary:

- critical-success
- success
- partial
- failure
- critical-failure

This sequence is the frozen presentation contract. Implementation must consume already-resolved Checks, must not reroll, and must avoid duplicating the same Check in Settlement.

---

# 18A. Safety / Content Rating

The player-facing enum is exactly:

- `everyone`
- `teen`
- `mature`
- `unrated`

Content Rating controls generated presentation range; it is not permanent Game State authority.

Long-term rules:

- a World may provide a structured recommendation, but the recommendation remains internal and is not shown or confirmed during setup;
- an explicit Player preference overrides a more permissive World recommendation;
- the current Session stores the effective rating used for later Narrative generation;
- a rating does not force the story to contain its maximum allowed content;
- World instructions cannot override a stricter Session rating;
- no rating can bypass Rules + Reducer.

All ratings preserve these non-disableable boundaries:

- intimate/sexual participants must be clearly adult, capable and currently consenting;
- a Check cannot create or replace consent;
- Narrator cannot decide the Player character's consent, desire, permanent intimate preference, relationship commitment or major personality choice.

---

# 18B. Incapacity, zero health and Death

`unconscious` and `incapacitated` are independent formal Statuses.
They are not automatically derived from health reaching zero.

Zero health means a temporary dying state:

- it is not automatic unconsciousness;
- it is not immediate Death;
- treatment, injury and context remain relevant;
- if untreated, formal Rules determine when Death is committed, normally within no more than two subsequent Turns.

Narrative prose cannot commit Death by itself.
Death and its timing must come from formal Rules, StateOps and Reducer authority.

---

# 19. External reference policy

External is a source of:

- experience reference
- information density reference
- failure-mode reference
- data-semantics inspiration

External is **not** the authority answer.

Do not copy behaviors that violate TAS authority.

Original External exports remain read-only.

---

# 20. Development governance

Before conclusions depending on current code, inspect:

- branch
- HEAD
- worktree
- PR
- commits
- true call chain
- authoritative data source

Current-state docs are maps, not repository mirrors.

Before code changes:

- investigate real call chain
- keep scope bounded
- no unrelated refactor

Focused tests first.

Full suite only when shared core/regression/milestone/release requires it.

Subagent count, model choice, push behavior and delegation order are execution policies, not product invariants. Follow `docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md` and the latest `docs/tas/TAS_CURRENT_STATE.md`; shared schema, Reducer, transaction, permanent authority contracts and core integration remain main-agent responsibilities unless the Owner explicitly decides otherwise.

Without explicit Owner approval:

- no version bump
- no Tag
- no release
- no main merge
- no rebase/reset/force-push
- no history rewrite
- no PR title/body edits
- no modification of original External exports

Major user-visible semantics require Owner participation.
