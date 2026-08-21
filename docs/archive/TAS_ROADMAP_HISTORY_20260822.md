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

# 2. NOW — Unified Acceptance Wave 1 P1 resolution

Unified Acceptance Wave 1 于 2026-08-21 记录为 **BLOCKED**。共享 S1–S7 deterministic contracts 已通过；production-path 修复、live-provider 摘要、world hashes 与完整门禁见 `docs/tas/TAS_UNIFIED_ACCEPTANCE_20260821.md`。

当前建议按以下顺序进入 Owner checkpoint：

1. 决定 Larion zero-step authored starting Quest 的正式产品语义：使用 authoritative `mainObjective` / story `completionCondition` 建立 runtime objective、带诊断省略不可行动 offer，或使对应 Story Start unavailable。未经选择不添加 heuristic Authority。
2. 在 source authority 上修正 DND DE 的 exact Maerimydra Area refs；Importer 继续禁止 fuzzy name repair。
3. 为 Default Alpha 提供可解析 opening placement，或明确指定实际默认 fixture 的 W1 映射。
4. 先重跑 W1/W2/W4，再补齐 W1–W6 每世界 3–5 ordinary Turns、save/reload/post-reload Turn，以及三个差异世界各五个 live-provider ordinary Turns。

通过条件仍为无未解释 P0/P1、完整 cross-world production evidence、三组 live sessions 与 desktop/mobile functional acceptance。当前没有观察到的 P0。金庸 live Turn 0 与一个 compound/NPC ordinary Turn 已成功；Larion live Turn 0 的 starting Party、Quest offer 与 item grants 已成功，zero-step Quest acceptance 为开放 P1。

Release builder 对 research snapshots 中 Windows drive paths 的严格阻断保留在 Release Gate。Version `0.9.1`、Session `formatVersion: 2` 保持；release、Tag、main merge、PR metadata 与版本收口未授权。

---

# 2B. PRECEDING CHECKPOINT — Turn 0 Opening Experience Recovery

## B1 — COMPLETED / OWNER ACCEPTANCE PENDING — Active Scene Event Authority Foundation

B1 建立了 experimental `SceneEventInstance` registry、Session referential integrity、`scene-event.start` StateOp 与 atomic Reducer semantics。Fresh Turn 0 的 structured Story Start 由唯一可执行的 Runtime bootstrap trigger 确定性实例化为 active Scene Event；Event Context 成为 Opening Director 的唯一 Story Start source owner，Resolved OpeningPlan 记录 `sceneEventId` provenance，Narrator 无 Event mutation authority。Committed Narrative Retry 不会重复启动 Event。

本阶段只支持 Runtime-owned Story Start bootstrap。Imported External triggers、scripts 与 narrative events 继续保存但 inactive。Event progress、completion、generic trigger execution、timer/condition/script evaluation 均 deferred 到 B2 Owner checkpoint。Owner Turn 0 real-session acceptance pending；Turn 0 尚未 accepted；`0.9.2` remains blocked，版本保持 `0.9.1`。

Turn 0 Directed Opening Pipeline Re-architecture implementation 已完成；Owner real-session acceptance pending，本轮 Recovery 尚未获得 Owner acceptance。实现基线与收口记录以 `TAS_CURRENT_STATE.md` 为准。

Player 获得 richer playable openings、interaction-relevant Scene Cast、role-based Actor identities、newly materialized Scene Actor 的 minimum authoritative Health，以及下一 Turn 的稳定 Actor continuity。Turn 0 作为独立 Opening Experience 展开完整可玩第一幕，推进 meaningful source events，保留自然 NPC dialogue 与可见 reading rhythm，并在场景发展后停于 consequential choice；它忽略 Reading Units slider。背景 crowd / extras 不会被批量 materialize。

最新失败观察新增 shared Runtime Authority 与 grounding blockers：hostile group 被压成一个 Actor、正常 `attack them` 输入暴露 ActionAssessment internal error、authority-blocking structured defect 触发整篇 Opening regeneration，以及 canonical Location 在 Opening 中缺乏辨识度。Intent Constraint & Actor Multiplicity Recovery 已由 `555e72d` / `e3acec5` 实现。Turn 0 Opening Reliability & Canonical Grounding Hardening 已完成实现：proposal 必须显式声明一个 individual；group/background proposal 被剥离且正文保留；可隔离的 structured authority defect 不再触发第二次模型调用；Opening 使用当前 Location/Area 的 bounded signature，grounding 继续是 warning-only soft target。Owner real-session re-acceptance 仍 pending。

Narrative Fidelity & Prose Quality Closure 进一步把 Story Start 保留为 bounded Opening source contract：来源目的、原文指导、已有结构化禁止项、hard beats 与 stop intent 在 Narrator prompt 中拥有明确层级；通用 composition 不再覆盖 Social Opening 的产品意图，也不要求 Event Opening 发明第二套危机。Player 作为空间 / 感官 / 关系锚点，scene 按因果推进并控制 planning-table expansion、机械短句与 exposition dump；canonical Location details 优先于 generic scenery。以上全部保持 prompt-local / warning-only，不新增 NLP parser、quality-fatal Validator、quality evaluator、regen 或模型调用。

Directed Opening 重构把 planning 从 Narrator 中拆出：deterministic Opening Source Capsule 保留 hard source 与 bounded guidance；内部 Opening Director 只规划 phases/handoff/cast；Runtime 在 Narrator 前解析既有/World/generated individual Cast，并把 generated spawn 保持为 pending transaction state。Directed Narrator 只写正文，意外 roster authority 被剥离。Director 任意失败都走 fallback plan，Narrator 继续；正常 Turn 0 调用数为一次 Director 加一次 Narrator。普通 Turn 不经过 Director，原 dynamic actorProposal contract 保持。

Directed Opening Source & Plan Contract Correction implementation complete：长 Opening guidance 使用专用 bounded head/tail projection 保留 late constraints；structured `generateInitialStart.rawContent` 以 deterministic stable-key projection 进入 Director；hard required beats 在 resolved `scenePhases` 中始终保持正式 source order，optional Director phases 不能挤占 hard beat capacity。Owner real-session acceptance 仍 pending，Turn 0 尚未 accepted，`0.9.2` 继续 blocked。

Directed Opening Plan–Cast–Narrator Integration Closure implementation complete：Cast binding identity 与 provenance 已分离（`bindingKind` / `candidateRef` 对 existing binding，plan-local ref 对 generated individual，`sourceRef` 仅作 source evidence）；generated focal NPC 不再因 source ref 缺少 candidate map 被删除，Player 不再进入 NPC cast。Resolved `scenePhase.actorRefs` 只引用 canonical Player 或 `sceneParticipants`，unknown/mentioned-only/background refs 不会被下游猜测或 materialize。canonical Location/Area 的 bounded `locationFrame` 与 2–4 个 distinctive details 贯穿 Capsule → Director → Plan → Narrator；late guidance 与长 hard beat 后段保持可见。Directed Narrator 现在只接收已解析 OpeningPlan、hard source projection、Authority 与 Narrator-owned style/output contract，不再重复完整 `generateInitialStart` planning task；focused prompt budget、existing/generated binding、Player exclusion、phase integrity、location/source preservation 与 fail-soft regressions 已加入。Validator、Repair、ordinary Turn、Reducer、Retry、Session formatVersion 与版本 gate 均保持不变。Owner real-session acceptance 仍 pending，Turn 0 尚未 accepted，`0.9.2` 继续 blocked。

Directed Opening Director Contract Regression implementation complete：Director planning contribution 与 Runtime hard-source overlay 已在 resolver 中分离，含 required hard beat 的 source 无法再把 collapsed Cast/actor phases 撑成 directed plan；Runtime binding 同时具备清理 pending Actor ops、恢复初始 bindings 的第二层 deterministic fallback。共享 Director proposal contract 明确 `cast.sceneParticipants` 与 `scenePhases.actorRefs` 的闭环，generated/candidate/solitary/partial-ref/phase-to-Narrator 均有跨层回归。自然 narration/dialogue blocks 仍是 warning-only soft guidance；Validator、Repair、Retry、ordinary Turn、Provider call count 与版本均未改变。Owner real-session acceptance 仍 pending，Turn 0 尚未 accepted，`0.9.2` 继续 blocked。

本阶段优先级高于此前其他 deferred / next items。Owner final acceptance 建议覆盖 Event / high-pressure Opening、Social / relationship Opening 与一个结构不同的第三 Story Start；Owner acceptance 前不自动选择下一阶段，`0.9.2 version + release-documentation closure` 继续 blocked。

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

## Workstream 4 — Player utterance source fidelity & narrative-language projection

Problem:

Player speech is often treated as already happened off-camera, or its source text is mistaken for required Story Body wording.

Direction:

- preserve raw Player action as source/provenance for the Action Card, audit and narrative record;
- represent `intendedSpeech` / `playerUtterance` as trusted evidence of what the canonical Player said;
- let Story Body render the communicative meaning faithfully in Session `narrativeLanguage`;
- keep canonical Player identity for renderer styling;
- spoken claims do not become Canon or permanent state;
- only explicit `literalPreserve` entries retain their surface text.

Acceptance:

Player raw action:

> 有谁亲眼看到这个男孩杀人了吗

Session narrative language: `en`

Player Action Card keeps the Chinese source text unchanged. Story Body may naturally render the same question in English, for example:

> Did anyone actually see this boy kill him?

The Player's utterance appears before the NPC/world response, while a spoken claim such as “I am the king” remains character content and creates no Canon, title, relationship, Quest or StateOp.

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

### Prompt slimming closure（2026-08-06，待 Owner 验收）

The deterministic compiler now separates the internal NarrativeBrief from the model-facing Prompt Envelope. The envelope keeps only the effective Task policy, hard Before/After scene facts, Player Intent, one soft continuity capsule, compact actor/memory context, the merged Resolved Result, explicit Authority Boundary and outputSpec. Known Task modules are selected by Turn mode, unknown modules are retained conservatively, duplicate/framework-owned content is diagnosed, and numeric budget diagnostics are persisted without raw prompt text. All four Narrator providers share the same compiled messages, while the full Runtime NarrativeDraft validator remains authoritative.

Safe direct speech has a narrow Runtime fast path: one quoted low-impact utterance with one uniquely addressable present Actor, or a safely public utterance without a listener, skips Action Assessment, still makes one Narrator call, and produces no Check, StateOp or permanent state. Ambiguous listeners, high-impact language, claimed rule results and multiple actions remain on the Fast GM path.

Deterministic fixtures cover sparse opening, one-Actor direct question, ambiguous ordinary action, movement/travel and fixed combat resolution. This work remains unversioned until Owner acceptance and release selection.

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

# 2C. COMPLETED — P1: Character Panel + Check Reveal + Safety

This Owner-approved continuous stage is complete as three independent implementation commits.

## P1A — COMPLETED / OWNER ACCEPTED

Implementation baseline: `c4ffd83d696c47c40605965dde0a072b89aa2730`.
UI correction baseline: `3652bcfd3289c72354197721390ffeec9b85e2ec`.
Final accepted Character Panel code baseline: `0c9bc750faf67010fc69a5a05435e0b93487c4a4`.
Canonical details: [Character Panel](#6-character-panel).

本节为状态摘要，不承载设计细节。

Player goal:

> The Character Panel shows the real Session character, not authoritative-looking placeholders.

The Authority foundation from P1A remains active. Owner corrected its product structure on 2026-08-02: the Player panel has five main tabs, Stats is the complete default overview, and Inventory contains Inventory / Equipped subpages. The six-tab / Player Overview structures from `c4ffd83` and `bb1c669` are superseded. Owner completed and accepted the Character Panel manual visual and experience review on 2026-08-03. Equipped now projects world-package `itemSettings.itemSlots`, including Larion Consumables; missing layout data retains the standard fallback and unknown dynamic slots remain visible.

## P1B — COMPLETED / OWNER ACCEPTED — Check reveal before Narrative

Implementation baseline: `de0b870dc63e77dba4aa67214b7467fbf110d3d1`.

Canonical details: [Check reveal UX](#10-check-reveal-ux).

本节为状态摘要，不承载设计细节。

Player goal: reveal the resolved Check before Narrative and keep Settlement free of duplicate Check output.

## P1C — COMPLETED / OWNER ACCEPTED — Safety / Content Rating

Implementation baseline: `03ec8207db800e4e3689a13d542323d84c1d6092`.

Canonical details: [Safety / Content Rating](#4a-safety--content-rating).

本节为状态摘要，不承载设计细节。

Player goal: choose the current Session's generated-content presentation range through the frozen four-level setting.

## Superseded P1 acceptance hotfix

Implementation baseline: `bb1c6692446da9469bd27ddf4ad029a9da746eea`.

This commit repaired a dead Quick Sheet call, but retained the incorrect six-tab / Player Overview structure. Its UI decision is superseded by `3652bcf`; its Authority-preserving intent remains incorporated in the current five-tab implementation.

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

Each substage received focused tests and its own implementation commit. The stage closed with a serial full suite and Owner Checkpoint acceptance.

---

# 3. COMPLETED IMPLEMENTATION / OWNER-ACCEPTED — P2: Authoritative Combat Damage & Mortality Foundation

Owner selected Combat Damage / consequences on 2026-08-04 and authorized implementation. Implementation, closure hotfix and technical review completed at implementation baseline `7903edb`; Owner acceptance was recorded on 2026-08-04. P2 establishes explicit Health Authority, deterministic TAS Damage, zero-health `dying`, recovery, formal Death and applied-op consequence projection.

At the P2 completion checkpoint, NPC formal turns and Armor incoming-damage consumption remained unauthorized. Wave 3 supersedes that checkpoint for the bounded NPC / incoming Armor / Living World scope recorded below; Equipment Resource / effective-max semantics, resistance, initiative, combat rounds and the wider combat framework remain deferred.

No next product stage is authorized by this completion record.

## P2 closure hotfix and release-gate acceptance

The closure hotfix repaired the shared Chromium v1/v2 Session fixture metadata path and the remaining browser-test contracts, then completed explicit negative Health compatibility for old saves. The implementation commits are:

- `1788605` — restore Chromium Session fixture compatibility;
- `3f1036f` — close Chromium release-gate regressions;
- `7903edb` — normalize negative authoritative Health.

Explicit Health means `resourceRole: "health"` only. A finite negative `current` is normalized to `0` for Player and ActorInstance resources, with one idempotent structured migration warning; raw negative values produce a semantic validation error before normalization. Unclassified negative resources remain unchanged. The compatibility path does not infer Health from names or IDs and does not create `dying` or `death` without formal rules.

Formal release gates passed: focused Node `117/117`, Chromium `54/54`, full Node `509/509`, and the milestone gate with schema, packaging and privacy/path scans. Independent Luna High read-only review: `PASS`. The implementation baseline is `7903edb`; the Owner-acceptance documentation commit is excluded from that baseline. This paragraph records the P2 checkpoint; Wave 3 is the later bounded implementation stage. Equipment Resource / effective-max semantics, resistance, initiative, combat rounds and the wider combat framework remain deferred.

## Authorized scope — Combat Damage / consequences

Why it exists:

Current attack Checks can be authority-safe but are intentionally prevented from inventing Damage/Death without formal StateOps.

P2 freezes:

- `resourceRole: "health"` is projected only from explicit world/package or formal character resource semantics;
- one bound Ability numeric Damage wins, otherwise one bound Inventory Item numeric Damage, otherwise 10% of explicit max Health;
- partial/success/critical-success apply 50%/100%/150% deterministic Damage; failure outcomes apply none;
- zero Health creates `dying`; recovery above zero removes it; unresolved dying becomes formal Death at the second subsequent committed Turn;
- Player Death adds formal `dead`; NPC Death uses `actor.despawn(finalState: "dead")`;
- Settlement reads Reducer `appliedOps` only.

Do not add “all NPCs have 100 HP” defaults.

Do not infer Damage from prose/item names.

## Wave 1A — Action / Mechanics Core Foundation is implementation complete

Turn resolution now has a turn-local `TurnActionSet` / `Attempt` grouping contract. The current Player adapter produces exactly one stable Attempt, while Checks, approved StateOps and combat Damage authorization are owned by that Attempt instead of inferred from a flattened last Check. Existing top-level TurnResolution fields remain compatibility projections, and Story Start uses the same one-Attempt contract.

The Resolver has an actor-generic read seam for canonical Player and existing sparse ActorInstances. Direct NPC→Player resolution is technically covered, while the product still has no NPC Formal Turn producer. Player inventory, Equipment, controlled-item transfer and Player-owned item / Ability damage sources remain intentionally Player-only.

`generateActionInfo` may propose a bounded, source-attributed `MechanicalProposal`; Runtime v1 compiles only difficulty adjustment and attempt/success Resource costs into the existing Check and `resource.adjust` authority paths. Unknown, malformed, unaffordable, duplicate or unsupported proposal fields fail closed with bounded diagnostics. AI proposals do not directly create StateOps or permanent state.

Wave 1A does not select Player multi-attempt input semantics, NPC planning, Armor consumption, Resource effective-max semantics, or Quest/Event/Planning Trigger mechanics. Quest/Event/Planning Trigger core mechanics were subsequently selected and completed in Wave 2.

## Wave 2 — World Progression core is implementation complete

Wave 2 establishes one shared progression path: exact compiled conditions and semantic assessment produce supported progression effects, those effects become existing StateOps, and one ordinary-Turn Reducer transaction commits Quest/Event/Trigger state together with Settlement, Narrative record and save authority.

Implemented scope:

- exact Quest offer and explicit accept/decline remain unchanged;
- exact active terminal `quest-progress`, all remaining-step completion, reward-phase idempotency and synthetic authored story completion fallback;
- generic cross-Turn Narrative Events, deterministic start identity, once-per-committed-Turn progress, semantic completion, supported onComplete effects and bounded Event chaining;
- deterministic Quest/Event status conditions plus Planning `action` / `action-text` and State `story` semantic phases;
- same-Turn Planning story guidance and staged typed Trigger storage writes;
- bounded active Quest/Event Narrator context, save/reload and retry-stable identities.

Supported progression effects are `quest-init`, terminal `quest-progress`, `narrative-event-start`, typed boolean/string/number writes and story guidance. Source scripts/JavaScript, party-next-step, Player traits, movement/realm/region/location/area mutation, NPC relationship, resource, known-entity and other unfrozen effects remain preserved but inert. Planning-phase Quest/Event mutations remain deferred. Universal XP/Currency/Unlock/Reputation rewards remain outside the engine contract.

## Equipment canonical modifier status

The current Equipment contract distinguishes canonical representation, projection and real mechanical consumption:

- Skill — implemented and consumed by the authoritative check modifier path;
- Attribute — implemented and consumed by the authoritative check modifier path;
- Damage — implemented and consumed by the Player outgoing `combat.damage` policy;
- Resource — canonical exact-target bonuses feed one derived effective-max authority and same-transaction clamp path; **IMPLEMENTED**;
- Armor — canonical/UI/helper plus the bounded Player incoming-damage consumer is **IMPLEMENTED**; broader resistance/immunity remains **DEFERRED**.

### Resource bonus — IMPLEMENTED

Current live behavior:

- canonical Equipment modifiers can express `{ kind: "resource", targetId, value }`;
- Equipment UI projects the canonical Resource bonus;
- base `resource.max` remains stored authority and equip never refills current;
- same-target equipped modifiers stack after existing mirror dedup;
- `effectiveMax = max(resource.min, resource.max + equippedBonus)` is derived by one shared helper;
- lowering Equipment max emits an explicit companion `resource.adjust` in the same transaction.

Resolver recovery/full checks, Reducer clamping, Mortality projection, Player UI and bounded Narrative context consume the same derived authority. Effective max is never persisted; NPC resources remain base-max until NPC Equipment exists.

### Armor bonus — IMPLEMENTED BOUNDED CONSUMER

Current live behavior:

- canonical Equipment modifiers can express `{ kind: "stat", stat: "armor", value }`;
- `armorMitigationRatio()` exists as a pure helper;
- Equipment UI can display the canonical Armor bonus.

Wave 3 now provides a bounded formal NPC Turn producer, shared incoming-damage policy, and Player defense / Armor consumer. The actor-generic Resolver remains the only mechanical engine; NPC sparse mechanics still fail closed when formal Health / Ability authority is absent.

The frozen architecture direction is to apply Armor in Rules / Combat policy:

`resolved incoming damage → target canonical armor projection → armor mitigation → final combat.damage amount → Reducer`

Reducer continues to apply only the final resolved Damage amount. Do not create a parallel Armor damage system, put Armor calculation in Reducer, or reuse the current Player outgoing producer as an incoming-damage substitute.

The Wave 3 consumer is attached at the resolved incoming-damage policy seam before `combat.damage` reaches the Reducer. Formula and final integer rounding are covered by `tests/incoming-combat-armor.test.js`; NPC Armor, resistance and immunity remain **DEFERRED**.

## COMPLETED BOUNDED V1 — NPC formal turn / reaction planning

Narrative reactions are currently prose-only unless formal rules authorize consequences.

Wave 3 implements a temporary scheduler with one current-scene consequential NPC Attempt per ordinary committed Turn. The bounded formal producer currently covers exact provider-backed `attack` proposals; missing/failed providers and omitted actions are no-op, with no deterministic fallback attack. NPC and enabled Living World decisions share at most one bounded World Agency call; broader autonomous choices remain deferred.

This is distinct from ordinary Narrative reaction.

The formal producer currently accepts `attack` proposals only. Movement / pursuit,
interaction, resource use, inventory/equipment, relationships, Quests and Events remain
diagnostic-only until each has an existing Resolver contract.

Do not let Narrator silently become an NPC combat Resolver.

Player remains the primary Attempt, the NPC planner sees the post-Player in-memory candidate, and both Attempts flow through the existing Resolver, Narrator contract, Wave 2 progression and one final Reducer commit. Invalid proposals, unsupported actions, unavailable mechanics and provider failures remain diagnostic-only. NPC inventory/equipment, initiative, combat rounds, resistance, relationship/Quest mutation and broad autonomous behavior remain deferred.

Decision record:

- **DEC-008 (2026-08-04)** — P2 uses explicit Health Authority, deterministic TAS Damage and zero-health → `dying`.
- **DEC-009 (2026-08-20)** — Wave 3 freezes one Player-primary / one-NPC bounded Attempt seam, Player incoming Armor policy, and exact off-screen `actor.move` Living World v1; broader combat and world simulation remain deferred.

---

# 4. P1 substage navigation

- P1A canonical detail: [Character Panel](#6-character-panel).
- P1B canonical detail: [Check reveal UX](#10-check-reveal-ux).
- P1C canonical detail: [Safety / Content Rating](#4a-safety--content-rating).

---

# 6. COMPLETED IMPLEMENTATION — Narrative Retry

Semantics are frozen in Product Constitution. Wave 4A 在 `1e2b77c` 完成 latest committed gameplay Turn Narrative regeneration：Turn 0 与 ordinary Turn 共用 committed retry core；新 records 保存 bounded authority snapshot 与 actor bindings；production action 只在 eligible/idle 时可用；失败保留旧 prose，重复 retry 复用原 hard authority，save/reload 后继续 eligible。Retry 不执行 Action Assessment、Resolver、World Agency、State Progression、StateOps、Settlement 或 gameplay Reducer commit。旧 ordinary records 缺少 snapshot 时 fail closed，Session formatVersion 保持不变。

Completed contract:

- eligibility selector for latest committed Turn;
- preserve original authority payload;
- regenerate Narrative only;
- replace/update Narrative record safely;
- no re-execution;
- current provider/model settings only affect replacement prose;
- original and retry generation diagnostics remain distinguishable.

The Wave 4A read-only checkpoint audited Resource effective-max, Party and Compound Actions. Owner subsequently froze those semantics and Wave 4B completed them on 2026-08-21: one derived effective-max authority with same-transaction overflow clamp; persistent ActorInstance-backed Party membership with explicit recruitability and non-teleport follow ops; and one-call bounded 1–3 Player Attempt sequences resolved cumulatively into one final Reducer commit. These three items are no longer deferred. Retry remains prose-only and re-executes none of their effects.
- diagnostics distinguish original Turn execution from retry generation;
- save/reload behavior;
- failure behavior.

Do not implement as “repeat Player input”.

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

# 9. COMPLETED CORE / DEFERRED EXTENSIONS — Party

Party is separate from Scene.

Session stores only `party.memberActorIds`; members reference existing ActorInstances and Player is implicit. Explicit `capabilities.recruitable === true` gates formal `party.join`; `party.leave` changes membership only. Scene, location, presence and relationship remain separate. Co-located legal followers receive explicit `actor.move` ops in the Player movement Attempt; separated or blocked members remain in place and in Party. Party UI projects persistent membership, and World Agency excludes ordinary Party members from attack-Player candidates.

Deferred extensions include tactical Party combat AI, formation/group movement requirements, relationship/faction betrayal authority and imported `party-next-step` effects. Source prose never grants recruitability or membership.

---

# 10. COMPLETED CORE / DEFERRED EXTENSIONS — Event / Trigger Runtime

Wave 2 completed the deterministic and semantic core, exact Quest interaction, generic Event lifecycle, supported StateOps compilation, save/reload, retry identity and single-transaction integration. Permanent effects continue to go through Reducer authority.

Deferred extensions include recurrence policy beyond authored one-shot/repeatable flags, paused/resumed Events, source scripts, hidden-condition UI, Actor-state effects, Party next-step, movement effects, resource effects, NPC relationship effects, off-screen scheduling and broader Living World behavior. External remains behavioral reference data and never executable authority.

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

## RESOLVED — startAreaId without startLocationId（2026-08-13）

`af1ac18` — `fix: enforce location area authority integrity` makes the existing deterministic Story Start compiler the owner of Area-only resolution. It uses explicit `locationAreas[].locationId` and nested `Location.areas` containment. A unique owner resolves the pair; an unknown Area emits `START-003`; multiple owners emit `START-004`; no fallback selection, current-location preference, name matching or Area-ID string parsing is used. Explicit mismatched Location/Area pairs remain blocked by `START-002`.

No Session format change or migration was required. The item is closed for the current Runtime contract.

## RESOLVED — Existing Actor Location + Area consistency（2026-08-13）

`af1ac18` — `fix: enforce location area authority integrity` freezes Player and Actor physical coordinates as `(locationId, areaId, presence)` and keeps `session.scene` as a projection/index. Reducer, Session validation/normalization, Session façade, Context Builder, Narrator hard-scene projection, Fast GM candidates and UI selectors now reject a present Actor whose Location differs even when its Area ID is reused. Formal actor movement into the current pair is retained by the existing final Scene reconciliation; prose choreography remains non-authoritative.

No global Area-ID redesign, topology lookup in the Reducer, Session migration or version change was required. The item is closed for the current Runtime contract.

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

Recovery 06B completed the Character materialization prerequisite. P1A established the Authority foundation, and `3652bcf` corrected the Player UI to the Owner-confirmed five-tab structure.

Target is data-driven:

- Stats — default complete overview
- Inventory
  - Inventory — default subpage
  - Equipped
- Skills
- Traits
- Abilities

Player has no Overview main tab. NPC profiles expose no Player tabs and remain limited to public identity, known information and allowed hard facts.

Do not show authoritative-looking fake values.

Large UI changes require Owner checkpoint.

---

# 7. Combat Damage / Death

P1 intentionally stopped before formal Damage. P2 later closed the bounded Health / Damage / mortality foundation; the current Equipment Resource and Armor closure remains recorded as DEFERRED in section 3 above.

Why:

A successful Check without Damage rules should not let prose wound/kill an Actor.

Future work needs explicit formal semantics.

Historical P1 implementation questions retained for context:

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

# 8. COMPLETED BOUNDED V1 — NPC formal turns

Current Narrative may provide ordinary immediate NPC reactions.

Wave 3 now authorizes one bounded consequential NPC Attempt per ordinary committed Turn.

The planner selects only exact current-scene ActorInstances after the Player in-memory candidate. Player remains primary; `${transactionId}:attempt:2` is the only NPC Attempt ID in v1. The existing actor-generic Resolver owns Checks and Damage, and the final candidate flows through Narrator, Wave 2 progression and one Reducer commit.

Supported v1 planning covers `attack` only. Any other NPC proposal is rejected with a
bounded diagnostic and leaves the Player Turn intact. Needs Rules and authority, not prose.

Unsupported resource use, broad movement, inventory/equipment, relationships, Quests, Events, initiative and combat rounds remain diagnostic-only / deferred. Keep formal outcomes separate from ordinary dialogue/reaction quality.

---

# 9. COMPLETED BOUNDED CORE / DEFERRED EXTENSIONS — Compound Actions

One adjudication call may return one ordinary ActionAssessment or a bounded wrapper containing 1–3 ordered proposals. Runtime assigns Attempt IDs and resolves each through the existing Resolver against the candidate produced by earlier Reducer previews. Executed Attempts retain Check/cost/op ownership and enter one final persistent Reducer commit.

Supported examples include:

- draw/equip + attack
- open door + move
- distract + steal

Failure, critical failure, blocking, clarification and unsupported/unresolvable execution stop later proposals. Earlier executed consequences remain; attempt costs stay paid on executed failed Checks, success costs stay success-only, and partial may continue subject to the updated candidate. Check reveal and Narrator receive only executed Attempts in order. NPC uses the next collision-free Attempt ID. Explicit equipment setup converges through candidate state; the existing narrow automatic weapon preparation remains for simple carried-weapon attacks.

Action DAGs, initiative, rollback, unlimited sequences and multiple persistent commits remain outside this bounded core.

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

P1B implemented this reveal order for live and restored Turns while keeping Settlement free of duplicate Check output.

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

# 14. Event / Trigger Runtime extensions

The Wave 2 core is complete. Remaining work is limited to the deferred extensions listed in section 10 and must continue through TAS authority contracts rather than source-script execution or general External emulation.

---

# 15. COMPLETED BOUNDED V1 — Living World / off-screen evolution

`settings.livingWorld` is now a backward-compatible boolean with default `false`. When enabled, each successful ordinary committed Turn gets at most one bounded planning pass. Existing off-screen ActorInstances may receive one exact same-Location adjacent-Area `actor.move` StateOp when `canMove !== false`; topology, stable refs, presence and current-scene exclusions are validated before compilation. The provider may return no-op or fail; the Turn continues without authority loss. Off-screen movement does not create Player-known facts or forced current-scene prose, and it shares the existing final candidate / save/reload / retry seam.

Future waves must decide:

- broader off-screen actions beyond `actor.move`
- active Event / unresolved-thread priority policy
- resource cost and richer cadence
- Player discovery / reveal UX
- combat, Death, relationship, Quest, spawn/despawn and source-script effects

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
- is an independent Opening Experience, with a complete playable first act valued over brevity
- can be substantially longer than ordinary Turns
- must create a live situation rather than lore dump
- unfolds meaningful source events with visible scene progression and natural NPC dialogue
- newly meaningful NPCs should materialize through proper Actor proposal/binding
- Player dialogue in Turn 0 must not make unauthorized major decisions
- consequential choice is the end boundary after scene development; it must not hand off prematurely
- structured participants remain formal Scene Actors; background crowd / extras stay prose-only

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
> Archive notice (2026-08-22): preserved from the active roadmap snapshot for historical reference. This file does not define the current queue; use `docs/tas/TAS_ROADMAP_AND_DEFERRED.md`.
