# TAS_ROADMAP_AND_DEFERRED.md

Fixed path: `docs/tas/TAS_ROADMAP_AND_DEFERRED.md`.
This file combines the active roadmap, backlog, and detailed deferred design memory. It is the local changing authority; GPT Project files must not maintain a second roadmap copy.

The roadmap section is an Owner-facing priority map, not an automatic execution queue.
The deferred section preserves details that should not be casually rediscovered or reversed.

---

This is an Owner-facing roadmap, not an automatic execution queue.

Every major stage starts only after live repository inspection and Owner confirmation.

---

# 1. Status legend

- **NOW** — current recommended stage
- **COMPLETED** — accepted historical stage retained for reference
- **NEXT** — plausible following work once NOW is accepted
- **DEFERRED** — discussed/frozen in part, but not scheduled
- **EXPERIMENTAL** — behavior exists but product meaning is not frozen
- **HARDENING** — correctness/maintenance work that should not hijack a product phase
- **RELEASE GATE** — only when Owner chooses release

---

# 2A. COMPLETED — Playability Recovery 06: Actor Identity & Character Authority Foundation


## Completion record

Implemented and pushed:

- `8880a5b` — `fix: bind authoritative opening actors`
- `9221d5e` — `feat: materialize authoritative character rules`

Reported validation included focused actor/character tests, AI bridge tests, Session schema and save/reload coverage. The Owner chose to proceed without a separate independent diff audit; ordinary findings may be repaired through later small pushed commits.

Player result:

- formal named Actors bind before generated NPC creation;
- duplicate formal NPC creation is suppressed;
- ambiguity/location conflict blocks structured Actor authority;
- character rules materialize from explicit source grants without invented defaults;
- sparse and conflicting data remain sparse/unresolved;
- Inventory, Equipment and provenance survive save/reload.

## Player problem

The core Turn pipeline is now playable, but a real imported save exposed two authority gaps:

- an existing formal world NPC can be duplicated as a generated Narrative actor;
- Player character rules still contain incomplete mappings and some unsupported convenience defaults.

The immediate goal:

> Keep one stable identity for every formal Actor, then materialize only the character rules the world and Player choices actually authorize.

## Workstream 1 — Actor identity and opening cast

Direction:

- preserve formal Story Start participants and sourceRefs;
- prefer an existing ActorInstance, then a unique formal world Actor, before any generated actor proposal;
- use exact canonical name or reviewed authoritative alias only;
- block ambiguity and location conflict instead of guessing;
- keep Location, Area, presence and Scene membership consistent;
- do not parse opening prose with name regex/NER;
- do not silently rewrite old saves.

Acceptance:

- Jinyong `npc:周望` and `npc:程素问` remain formal stable identities;
- no duplicate generated 程素问 is created in a fresh opening;
- a genuinely new NPC proposal still materializes correctly;
- save/reload preserves identity.

## Workstream 2 — Authoritative character materialization

Direction:

- freeze source-to-Session mappings for Traits, Attributes, Resources, Skills, Abilities, Starting Items, Inventory, Equipment and Progression;
- remove unsupported Skill/Ability `level: 1` defaults;
- keep Progression null when the world does not define it;
- preserve dynamic Equipment `{stackId, slotId|null, equippedAt}`;
- preserve provenance where available;
- leave missing or conflicting values absent rather than inventing them.

Acceptance:

- premade and custom characters produce valid Session v2 data;
- only selected or explicitly granted rules are materialized;
- Inventory and Equipment references remain valid;
- save/reload preserves data;
- worlds with sparse character data remain playable.

## Execution boundary

Main agent investigates the live call chain and freezes authority semantics first.

Luna/Terra should then primarily implement precise, frozen, non-overlapping code and test slices. Read-only subagent investigation is an exception, not the default. There is no fixed subagent maximum; count follows the dependency graph and expected Usage benefit.

Do not include Combat Damage, NPC formal turns, Character Panel redesign, Story Threads, Event Runtime, Retry, Party, Compound Actions, provider work or release work in Recovery 06.

---

# 2B. COMPLETED — Playability Recovery 05: Intent, Dialogue & Scene Continuity

## Player problem

TAS now produces longer and more alive Turns, but several real tests still feel surface-level because the system often fails before Narrative even receives a fully resolved, correctly grounded action.

The immediate goal:

> TAS should accurately understand what the Player did, said, referred to, and where it happened before asking Narrator to make the scene interesting.

## Workstream 1 — Semantic routing

Problem:

- keyword-style pre-gating can miss natural phrasings such as Chinese `砍`;
- missed actions bypass Fast GM and Rules.

Direction:

- preserve explicit deterministic fast paths;
- route other non-deterministic natural input through Fast GM;
- no giant synonym regex.

Acceptance:

- varied attack/social/search/physical phrasing still reaches interpretation;
- deterministic UI actions remain cheap/direct.

## Workstream 2 — Actor identity references

Problem:

Player may refer to:

- full name
- short name
- nickname
- role
- visible descriptor
- “the orc”

but Fast GM sees insufficient identity context.

Direction:

- bounded authoritative identity descriptors in candidates;
- explicit aliases only if authoritative;
- no fuzzy Runtime matching.

Acceptance:

- a uniquely described current Actor can be bound without real-world-name hardcoding;
- ambiguous references remain ambiguous.

## Workstream 3 — Assessment binding convergence

Problem:

Fast GM can emit evidence for Actor/item while leaving formal refs empty.

Direction:

- make assessment self-consistent;
- Rules receives formal validated binding or explicit unresolved status;
- Runtime never invents binding from prose.

Acceptance:

- synthetic case where unique candidate/evidence exists but formal binding is omitted is rejected/recovered deterministically;
- no silent downgrade to narrative-only because of malformed-but-understood assessment.

## Workstream 4 — Player utterance preservation

Problem:

Player speech is often treated as already happened off-camera.

Direction:

- detect/represent intended spoken content;
- visible Player dialogue occurs before response;
- canonical Player identity drives renderer styling;
- speech content does not become Canon.

Acceptance:

Player:

> “I'm ready!”

Story visibly includes the Player saying it, then NPC/world response.

## Workstream 5 — Narrator Actor local refs

Problem:

long stable IDs are brittle and invalid speaker refs get projected to narration.

Direction:

- turn-local Narrator actor refs;
- Runtime maps to stable IDs before final authority validation/rendering.

Acceptance:

- canonical name/color survives normal dialogue generation;
- invalid local refs fail closed;
- no text-name inference.

## Workstream 6 — Hard ordinary Scene capsule

Problem:

Narrator can drift from indoor hard state into dirt/grass/outdoor geometry.

Direction:

include bounded current hard Scene facts:

- Location
- Area
- Area summary
- physical cast
- relevant hard environment

Keep soft continuity distinct.

Acceptance:

- ordinary actions remain spatially consistent without special-word bans.

## Workstream 7 — Prompt composition cleanup

Problem:

real requests still reach ~14k–21k prompt tokens.

Direction:

- use numeric diagnostics;
- remove duplicate representations;
- preserve authority.

Potential duplication targets:

- AI Task vs world instruction
- character sets
- recent narrative vs continuity
- assessment/performance/fixed result
- movement vs ordinary Scene context

Acceptance:

- report real component-size before/after;
- no raw prompt persisted;
- no authority omitted for token goals.

## Workstream 8 — Real Check gate

Recovery 05 is not complete until a fresh real Session proves:

`natural input → binding → supported Check → resolved outcome → Narrative`

Inspect:

- `checkResults`
- action assessment audit
- approvedOps
- actual appliedOps
- Settlement
- hard state
- Narrative
- diagnostics

No Combat Damage is required for this gate.

---

# 2C. NOW — P1: Character Panel + Check Reveal + Safety

This is one Owner-approved continuous stage, implemented as three independent commits.

## P1A — Authoritative Character Panel

Player goal:

> The Character Panel shows the real Session character, not authoritative-looking placeholders.

Fixed structure:

- Overview
- Stats
- Inventory
  - Items
  - Equipment
- Skills
- Traits
- Abilities

Authority rules:

- use Session v2 data only;
- preserve explicit zero;
- keep missing values missing;
- do not invent levels, cooldowns, costs, HP, progression, slots or effects;
- Equipment is projected through `{stackId, slotId|null, equippedAt}` and equipped items remain in Inventory;
- conflicting legacy variants do not use “first variant wins”.

## P1B — Check reveal before Narrative

Fixed player-facing order:

`Player action → resolved Check reveal → Narrative → Settlement`

Rules:

- use existing resolved `checkResults` only;
- no UI Check inference, reroll or outcome recomputation;
- multiple Checks retain original order in one compact container;
- no Check means no card;
- Settlement no longer duplicates the same Check;
- save/reload and recovery preserve order without duplicate display.

## P1C — Safety / Content Rating

Fixed enum:

- `everyone`
- `teen`
- `mature`
- `unrated`

Fixed product behavior:

- a World may provide a hidden structured recommendation;
- the recommendation is not shown and does not trigger a setup question;
- explicit Player application default overrides the World recommendation;
- otherwise the World recommendation may seed a new Session;
- no preference/recommendation falls back to `mature`;
- the Session stores its current rating and may change it independently;
- Opening and ordinary Turn Narrative generation receive the rating;
- rating controls presentation, not Game State authority;
- adult/capacity/current-consent and Player-agency rules cannot be disabled.

## P1 execution boundary

Do not include:

- Damage;
- zero-health/dying implementation;
- unconscious/incapacitated mechanics;
- Death;
- NPC formal turns;
- Narrative Retry;
- Event Runtime;
- Party;
- version/release work.

Each substage receives focused tests, its own commit and default push. Shared Session/Context changes require a final serial full suite.

---

# 3. NEXT — formal consequential gameplay decision

After P1 acceptance, pause for Owner Checkpoint.

Possible direction A:

## Combat Damage / consequences

Why it exists:

Current attack Checks can be authority-safe but are intentionally prevented from inventing Damage/Death without formal StateOps.

Before implementation, decide:

- what authoritative health/resource is used;
- how weapon/ability data contributes;
- outcome → Damage semantics;
- armor/resistance scope;
- unconscious/death semantics;
- NPC resource defaults or absence;
- Settlement presentation;
- whether old imported Actors without combat resources can participate.

Do not add “all NPCs have 100 HP” defaults.

Do not infer Damage from prose/item names.

Possible direction B:

## NPC formal turn / reaction planning

Narrative reactions are currently prose-only unless formal rules authorize consequences.

A future NPC formal action system may cover:

- counterattack
- pursuit
- tactical response
- autonomous consequential action

This is distinct from ordinary Narrative reaction.

Do not let Narrator silently become an NPC combat Resolver.

Combat Damage and NPC Turns may be staged separately.

---

# 4. NOW (P1A) — Character Panel after the authority foundation

This is a previously discussed cluster and may be chosen before combat.

## Character materialization

Promoted to NOW as Recovery 06B. The retained design memory below remains authoritative for scope:


- Traits
- Skills
- Attributes
- Abilities
- Starting Items
- Inventory
- Equipment
- Currency
- Consumables
- provenance

Do not invent:

- Skill level 1 defaults
- cooldown semantics
- costs
- equipment slots
- combat stats

Use real imported authoritative data.

## Character Panel

Recovery 06B made materialization reliable enough to begin P1A.

Desired data-driven panel:

- Stats
- Inventory
  - Items
  - Equipment
- Skills
- Traits
- Abilities

No fake placeholders that look authoritative.

---

# 5. NOW (P1B) — Check reveal presentation

Desired experience:

`Player intent → Check reveal → story → Settlement`

Do not let UI guess Check need.

Frozen implementation direction:

- render already-resolved `checkResults` before Narrative;
- one compact container, original Check order;
- outcome label and only fields that actually exist;
- no reroll, no UI inference, no delayed state machine;
- no card when no Check;
- remove duplicate Check rendering from Settlement;
- preserve the same order on save/reload and recovery.

---

# 6. DEFERRED — Narrative Retry

Semantics are frozen in Product Constitution.

Implementation needs:

- eligibility selector for latest committed Turn;
- preserve original authority payload;
- regenerate Narrative only;
- replace/update Narrative record safely;
- no re-execution;
- diagnostics distinguish original Turn execution from retry generation;
- save/reload behavior;
- failure behavior.

Do not implement as “repeat Player input”.

---

# 6A. NOW (P1C) — Safety / Content Rating

## Frozen Owner decision

The player-facing rating options are exactly:

- `everyone` — Everyone
- `teen` — Teen
- `mature` — Mature
- `unrated` — Unrated; allows direct and extreme content

Do not replace these with another four-level scale such as forbidden / fade-to-black / non-explicit / explicit.

## Product purpose

This setting should give the Player an explicit, visible way to choose the intended content range instead of relying only on World-authored Narrator instructions.

## Frozen integration contract

- application default and per-Session value both exist;
- the World may supply a hidden structured recommendation;
- no setup question or recommendation badge is shown;
- explicit Player application default overrides World recommendation;
- absent Player default allows World recommendation to seed the Session;
- absent both falls back to `mature`;
- current Session changes apply from the next generation request;
- Opening and ordinary Turn Narrative receive a bounded content-policy capsule;
- stricter Session rating overrides permissive World instructions;
- no keyword blacklist, regex redaction or extra model call;
- save/reload preserves the Session value.

Do not display the control until persistence and real generation paths are connected.

---

# 7. DEFERRED — Scene card interaction UI

Earlier special cyan Scene component was rejected as the target design.

Desired base:

> normal character mini-card is the only visual foundation.

## Present Actor

- exact normal character card
- no “可互动” badge

## Reachable Actor

Same:

- size
- layout
- portrait
- name
- health strip geometry
- rounding
- border structure

Difference only through subtle non-layout cues such as:

- brightness/saturation
- very small marker

`reachable != dead`

Never reuse `.is-dead`.

Health:

- same thin top HP strip
- unknown HP retains neutral geometry
- no “生命未知”
- no fake 100/100

Resume after core gameplay authority/continuity is stable.

---

# 8. DEFERRED — Local Map

Frozen direction:

- `discoveredAreaIds`
- monotonic discovery
- current + discovered Areas visible
- discovery does not authorize movement
- no undiscovered topology leak
- deterministic stable layout across save/reload

Need future decisions:

- how adjacency becomes known;
- map layout source;
- Area naming/labels;
- Location-level vs Area-level navigation;
- map-click interaction semantics.

Do not let Map become a second movement authority.

---

# 9. DEFERRED — Party

Party is separate from Scene.

Future Party should represent persistent travelling companions.

Questions still open:

- membership StateOp
- leave/join rules
- movement coupling
- off-screen presence
- UI
- relationship vs Party separation

Do not auto-party every speaking/generated Scene Actor.

---

# 10. DEFERRED — Event / Trigger Runtime

Large independent subsystem.

Future investigation should cover:

- trigger conditions
- one-shot vs repeatable
- ordering
- activation visibility
- participants
- interaction with Quests
- Location / Area conditions
- Actor state
- StateOps
- save/reload
- retry/failure
- hidden vs visible conditions

Permanent effects still go through Reducer.

External can be studied as reference but not copied as authority.

---

# 11. DEFERRED — deeper Scene/NPC continuity

If Recovery 05 fixes understanding/grounding but story still feels surface-level, the next ceiling may be insufficient persistent Scene/NPC dramatic state.

Potential future design questions:

- current desire / immediate concern
- unresolved conversational beat
- short-lived scene tension
- interaction stance
- what an NPC is actively doing
- scene threads
- recent witnessed Player action

Need care:

- not every prose emotion becomes permanent Actor state;
- separate ephemeral scene state from long-term relationship/Canon;
- do not create hidden mechanics through Narrative.

This is not yet scheduled.

---

# 12. EXPERIMENTAL — automatic carried-weapon preparation

Owner explicitly chose to test it.

Current behavior may:

- recognize a carried attack item;
- generate preparatory equip;
- unequip same-slot existing item;
- resolve one primary attack.

Current same-slot exclusivity is provisional.

Do not build more slot architecture until real play decides whether it feels helpful or intrusive.

---

# 13. HARDENING backlog

These should be handled as bounded tasks when relevant, not smuggled into product work.

## Usage null / unknown / real-zero semantics

Do not normalize unknown/null usage into fake zero.

## Provider attempt usage accounting

Ensure attempts and totals mean what UI claims.

## startAreaId without startLocationId

Investigate deterministic authority behavior.

## Existing Actor Location + Area consistency

Do not rely indefinitely on Area ID string encoding to imply Location correctness.

## Failed-attempt diagnostics persistence

Current generationDiagnostics is attached to committed NarrativeRecords.

Future system-level failure diagnostics may need a bounded safe record.

Never persist:

- prompt
- full raw response
- secret
- env dump
- full stderr
- absolute paths

## Provider infrastructure

Previously discussed:

- Agent Platform Standard auth acceptance
- remote model discovery
- OpenRouter / additional providers

These are not current gameplay priorities.

## Windows UNC release-build defect

Baseline evidence indicated infrastructure, not Narrative Reliability regression.

Keep separate from gameplay stages.

---


# 13A. DEFERRED — Long-range product scope retained from the early Project Brief

The former `docs/PROJECT_BRIEF.md` contained a mixture of durable product scope and obsolete prototype milestones. The durable deferred scope is preserved here before that source file is removed.

Still deferred:

- a general-purpose visual World editor;
- multiplayer networking and cloud synchronization;
- a complete visual editor for arbitrary External JSON;
- broad bidirectional write-back compatibility from TAS World packages to arbitrary External JSON;
- mobile layout and extreme aspect-ratio adaptation beyond the current desktop-landscape target;
- importing remaining frozen World packages when no current play, comparison or test need exists.

Explicitly not carried forward as open decisions:

- desktop/frontend technology choice;
- file persistence and checkpoint approach;
- Codex/AI call transport;
- the first playable Markdown milestone;
- whether free Player input can participate in normal gameplay.

Those questions have been superseded by implemented systems and current live code.

The old phrase “complex combat engine is deferred” must not block the currently planned bounded Combat Damage / dying work. TAS may add formal consequential combat without committing to a universal simulation language or large generic combat engine.

---

# 14. RELEASE GATE

There is no current release authorization.

Before a future formal release, still consider:

- fresh real-model acceptance
- multi-provider/model diagnostic comparison
- Character data completeness
- Character Panel acceptance if included
- 4K/manual UI pass
- long-run Session test (~100 turns)
- performance
- migration dry-run
- save/reload/retry/failure manual checks
- release build
- privacy/absolute-path scan
- explicit release gate
- PR metadata update only with approval
- explicit version approval

Do not assume `v0.9.0` merely because Codex once recommended it.

Version is an Owner decision.


---

# DEFERRED DESIGN DETAILS

This file preserves details of designs that were discussed, partially frozen, then postponed.

Its purpose is to stop future conversations from rediscovering old decisions incorrectly.

---

# 1. Scene card visual semantics

## Rejected direction

The bright cyan special “interactive Scene Actor” component is not the desired long-term design.

Do not revive it merely because it already exists in history.

## Desired direction

Use the normal character mini-card as the sole base component.

### Present

- identical to normal character card
- no special “interactive” badge

### Reachable

Same:

- card footprint
- portrait size
- name layout
- health strip geometry
- rounded corners
- border geometry

Only subtle visual differentiation:

- small brightness/saturation change
- tiny non-layout marker if necessary

`reachable` is an interaction concept, not a life-state concept.

Do not use `.is-dead`.

### HP

Use the same thin top HP strip.

Unknown HP:

- keep neutral strip geometry
- do not display “生命未知”
- do not fabricate `100/100`

## Why deferred

Basic gameplay authority and narrative continuity were more urgent than visual polish.

---

# 2. Local Map

## Frozen semantics

Maintain `discoveredAreaIds`.

Discovery is monotonic.

Map may show:

- current Area
- all discovered Areas

Discovery does not imply:

- reachable
- traversable
- unlocked

Do not leak topology for undiscovered Areas.

Layout should be stable/deterministic across:

- reload
- save
- Session continuation

## Authority

Map presentation is not movement authority.

Movement still comes from Rules and official world/session data.

## Open questions

- how Area discovery is committed
- when exits/topology become discovered
- local vs Location map modes
- deterministic layout source
- map-click behavior

---

# 3. Party

Party means persistent travelling companions.

It is **not**:

- all Scene Actors
- all reachable Actors
- every generated NPC
- anyone who spoke once

Need future formal state and operations for:

- join
- leave
- movement
- presence
- UI

Do not invent Party semantics through Scene reconciliation.

---

# 4. Narrative Retry

Frozen behavior:

> latest committed Turn Narrative regeneration

No Turn re-execution.

Preserve:

- Player Intent
- Action Assessment
- Rule resolution
- Checks
- approvedOps
- appliedOps
- Settlement
- confirmed hard state

Regenerate only Narrative.

Do not repeat:

- costs
- movement
- inventory changes
- Damage
- Quest change

Default:

- only latest committed Turn
- no later Turn committed

Turn 0 allowed before Turn 1.

Open implementation questions:

- record replacement/versioning
- retry diagnostics
- provider setting changes
- retry failure UX
- save/reload

---

# 4A. Safety / Content Rating

Frozen enum and display labels:

- `everyone` — Everyone
- `teen` — Teen
- `mature` — Mature
- `unrated` — Unrated

Presentation meaning:

- Everyone: family-friendly, light danger, non-graphic violence, no explicit sexual content or graphic gore;
- Teen: moderate violence, limited blood, moderate horror/language, non-explicit intimacy;
- Mature: strong violence, blood, horror and adult themes; direct consensual adult intimacy only when Player intent and scene causality lead there;
- Unrated: direct and extreme presentation may be used when context and Player intent call for it, but is never mandatory.

Persistence and precedence:

1. non-disableable provider/platform and adult/consent/Player-agency boundaries;
2. explicit Player application default for new Sessions;
3. hidden structured World recommendation;
4. fallback `mature`;
5. after creation, `session.settings.contentRating` is the Session's current value.

World recommendation is not shown, explained or confirmed during setup.
Do not parse Narrator prose, headings, names or regex matches to infer a rating.

The selected value must reach Opening and ordinary Turn Narrative generation through a bounded structured Context capsule.
It controls prose presentation only and cannot authorize permanent StateOps.

All ratings preserve:

- clearly adult, capable and currently consenting participants for intimate/sexual content;
- Check cannot create consent;
- Narrator cannot decide Player consent, desire, permanent intimate preference, relationship commitment or major personality choice.

---

# 5. Character materialization

Before Character Panel, freeze reliable authoritative mapping for:

- Traits
- Attributes
- Skills
- Abilities
- Starting Items
- Inventory
- Equipment
- Resources / currency / consumables
- provenance

Avoid invented mechanics.

Examples of forbidden convenience defaults:

- every imported Skill gets level 1
- every Ability gets a cooldown
- every weapon gets a guessed hand slot
- every NPC gets combat resources

Real imported legacy variants may need safe projection when values agree.

Conflicting data should remain unresolved rather than guessed.

---

# 6. Character Panel

Recovery 06B completed the Character materialization prerequisite. This section is active as P1A.

Target is data-driven:

- Stats
- Inventory
  - Items
  - Equipment
- Skills
- Traits
- Abilities

Do not show authoritative-looking fake values.

Large UI changes require Owner checkpoint.

---

# 7. Combat Damage / Death

P1 intentionally stops before formal Damage.

Why:

A successful Check without Damage rules should not let prose wound/kill an Actor.

Future work needs explicit formal semantics.

Still-open implementation questions:

- health/resource authority;
- Damage calculation;
- weapon/Ability mechanics;
- armor/resistance;
- critical and partial consequences;
- Actors without combat data;
- settlement and save/reload.

Frozen Owner semantics:

- `unconscious` and `incapacitated` are independent Statuses, not HP-derived states;
- zero health enters temporary dying, not automatic unconsciousness or immediate Death;
- without timely treatment, formal Rules determine Death timing from injury, treatment and context, normally within no more than two subsequent Turns;
- Narrative prose cannot commit Death.

No default HP should be invented merely to make combat work.

Damage and Death must be StateOps/Reducer-authoritative.

---

# 8. NPC formal turns

Current Narrative may provide ordinary immediate NPC reactions.

That does **not** authorize consequential NPC actions.

Future formal NPC Turn/planning may cover:

- attack
- pursuit
- resource use
- consequential movement
- tactical choices

Needs Rules and authority, not prose.

Keep separate from ordinary dialogue/reaction quality.

---

# 9. Compound Actions

Current MVP:

> one primary consequential action + Narrative staging beats

This is deliberate.

Do not mistake complex prose input for a need to immediately build an Action DAG.

Future Compound Action may support things such as:

- draw/equip + attack
- open door + move
- distract + steal

Questions:

- atomicity
- multiple Checks
- failure propagation
- cost ordering
- partial execution
- rollback
- Settlement
- UI communication

Current automatic weapon preparation is a narrow experiment, not a general Compound Action engine.

---

# 10. Check reveal UX

Frozen external target:

`Intent → adjudication/Check → reveal result → Narrative → Settlement`

Check presentation reflects an already-resolved authoritative result.

It does not reroll.

No Check means no Check UI.

Potential visual outcomes:

- critical-success
- success
- partial
- failure
- critical-failure

Implementation should wait until real Check generation is stable.

---

# 11. Dialogue styling and identity

Long-term identity source:

`structured speaker ref → bound ActorInstance ID → canonical name → Renderer`

Do not depend on model formatting:

- `Name: text`
- `[delivery]`
- punctuation
- spelling variants

Current unresolved quality areas:

- turn-local Narrator refs
- Player speech preservation
- full/short/nickname display policy
- renderer canonical naming
- structured-output recovery losing speaker metadata

Speaker color is a UI projection of authoritative Actor identity, not a fact inferred from prose.

---

# 12. Dynamic NPC lifecycle

Current direction already supports generated Actor materialization.

Future work may improve:

- richer authoritative identity
- current desire
- speech guidance
- presence transitions
- interaction continuity

Boundaries:

AI cannot decide permanent:

- IDs
- equipment
- resources
- Quest
- relationship stage
- combat stats
- hidden mechanics

No automatic NER authority promotion.

---

# 13. Deeper NPC / Scene dramatic state

This is a possible future answer if narrative remains shallow after Recovery 05.

Potential ephemeral state:

- immediate desire
- current activity
- unresolved question
- visible tension
- recent witnessed event
- short-term conversational stance

Need separation between:

### ephemeral scene continuity

Useful for the next few Turns.

### permanent actor/canon state

Requires formal authority and possibly StateOps.

Do not convert every emotional phrase into durable relationship state.

---

# 14. Event / Trigger Runtime

Large independent future subsystem.

Investigate:

- conditions
- ordering
- repeatable vs one-shot
- visibility
- participants
- Quest interaction
- Actor state
- Location/Area
- StateOps
- failure/retry
- save/reload

External contains many trigger/event patterns useful for studying behavior, but TAS should build its own authority model.

---

# 15. Living World / off-screen evolution

A settings surface has referenced living-world behavior, but a full authoritative system is not frozen here.

Future design must decide:

- what can change off-screen
- cadence
- deterministic vs AI
- how changes become authoritative
- how Player learns about them
- save/reload
- resource cost
- interaction with Event runtime

Do not let prose quietly advance off-screen permanent state.

---

# 16. Journal / timeline / location presentation

Previously discussed presentation constraints:

Journal should retain:

- Quests
- Timeline
- Entries

Entries categories:

- Major Events
- People
- Places

Sidebar Current Scene:

`Location — Area`

Do not restore a fixed generic “Exploring” string as the main current-scene state.

Narrative block segmentation should be based on structured blocks/meaningful paragraph breaks, not sentence punctuation guessing.

---

# 17. Story Start / opening principles

Opening is special:

- Turn 0 ignores Reading Units
- establishes authoritative Location
- can be substantially longer
- must create a live situation rather than lore dump
- newly meaningful NPCs should materialize through proper Actor proposal/binding
- Player dialogue in Turn 0 must not make unauthorized major decisions
- when opening Player dialogue is used, it needs an external response/actionable continuation

Previously fixed opening authority work should not be casually redesigned.

---

# 18. Diagnostics persistence

Current committed Narrative records may store safe generation diagnostics.

Safe diagnostic categories include:

- model/provider
- reasoning effort
- response ID
- latency
- usage
- attempts
- parse/structure/hard-validation state
- repair/fallback
- warning/error/authority-blocked codes
- numeric prompt-composition sizes

Do not persist:

- raw prompt
- full raw model response
- secrets/Auth
- env dump
- full stderr
- absolute paths

Future failed-before-commit diagnostics may need their own bounded record type, but this is not automatically an extension of NarrativeRecord.

---

# 19. Usage semantics

Future hardening must distinguish:

- missing usage field
- explicit null / unknown
- real numeric zero

Do not display unknown as zero.

Provider-attempt totals should accurately match UI wording.

---

# 20. Provider expansion

Discussed but not prioritized:

- Agent Platform Standard authentication acceptance
- remote model discovery
- OpenRouter/additional providers

Gameplay reliability has priority.

---

# 21. Release / versioning

No automatic version judgment.

A future version/release requires Owner approval.

Do not:

- bump version
- tag
- release
- merge main
- rewrite history
- update PR metadata

just because a batch “looks like a minor version”.
