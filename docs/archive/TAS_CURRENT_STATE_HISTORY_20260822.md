# TAS_CURRENT_STATE.md

> Snapshot verified at: 2026-08-21
> Repository reality: live Git always wins.
> Implementation baseline: Wave 4B core gameplay closure plus Unified Acceptance Wave 1 fixes are complete through `d2950ea`; Wave 4A remains the preceding narrative baseline.
> Working tree note: Unified Acceptance Wave 1 is BLOCKED by source/compatibility P1 findings; see `TAS_UNIFIED_ACCEPTANCE_20260821.md`.
> Documentation snapshot: this file intentionally does not record its own final commit.

# 0. Read this first

Repository:

`ViktorLee/text-adventure-simulator`

Navigation baseline for this snapshot:

- PR: `#2`
- PR state: Draft / Open / not merged
- branch: `refactor/task-03-session-v2`
- implementation baseline: `d2950ea` — Wave 4B plus Unified Acceptance Wave 1 production-path fixes
- documentation baseline before P1: `2435e535c49d0b30a3c9ff108113a3824fa04ea0` — `docs: consolidate TAS project authority`
- Recovery 06 implementation baseline: `9221d5e99928a0c2c9eb578081d4b5578c79ad51`
- PR title/body remain stale historical Session v2 metadata; do not edit without Owner approval

实时 branch、remote HEAD、worktree、PR、diff 和测试必须通过 Git / GitHub 查询；本文件不维护会自引用的最终 HEAD。

Execution authorization:

- Completed implementation stages: `P1A → P1B → P1C → P2 → Consequence-Gated Freeform Turns → Wave 1A → Wave 2 → Wave 3 → Wave 4A → Wave 4B core gameplay closure → Unified Acceptance Wave 1 fixes`; Turn 0 Directed Opening Pipeline Re-architecture implementation is complete
- Current checkpoint: `Unified Acceptance Wave 1 BLOCKED; source/compatibility P1 resolution and incomplete multi-world/live rerun pending`
- Next-stage execution authorization: `resolve the recorded P1 decisions only after Owner selection; release closure remains a separate Owner checkpoint`
- P1 approved at: `2026-08-02`
- P2 selected at: `2026-08-04`
- Next selected stage: `none in this task; await Owner selection for the recorded Unified Acceptance P1 decisions`

The branch name is historical and must not be used to infer current task scope.

Before any conclusion depending on current code:

1. inspect live GitHub branch / HEAD / PR / relevant commits;
2. inspect local Codex branch / HEAD / worktree before modification;
3. inspect the real call chain and authoritative data source;
4. treat this document as a map, not a repository mirror.

---

## BLOCKED — Unified Acceptance Wave 1（2026-08-21）

Wave 1 的完整证据、world hashes、S1–S7、live-provider 调用、UI 与 infrastructure 结论见 `docs/tas/TAS_UNIFIED_ACCEPTANCE_20260821.md`。共享 Runtime 的 S1–S7 聚焦选择通过 `117/117`；完整 Node 已能正常退出，结果为 `749/750`，唯一失败仍是 release builder 对两份 research snapshot 的 Windows drive path 严格检查；完整 Playwright Chromium 为 `63/63`。AI bridge 挂起已定位为测试未消费 fetch body 导致 Undici connection 生命周期未结束，并已修复。

本波修复了 Library 丢失 authored starting Party/Quest Authority、hydrated world Quest registry 未进入 Opening compiler、浏览器错误调用 Quest readiness Promise、mobile action composer 零宽、AI bridge teardown 与 action audit 布尔投影；对应 commits 为 `dcdf228`、`c3ba3e3`、`c321042`、`1f074a2`、`bf451d7`、`90ef64a`、`a8c93e8`、`98a5c1f`、`d2950ea`。

门禁保持 BLOCKED：Larion 的 authored zero-step starting Quest 会被提供但无法接受，需要 Owner 选择 `mainObjective`/story completion 的正式 runtime mapping 或 package availability 语义；DND DE source 存在 exact dangling Maerimydra Area refs；Default Alpha fresh import 无可解析 opening placement。W1–W6 每世界多 Turn/save/reload 与三个 live-provider 五回合 session 尚未完成。当前无观察到的 P0；金庸 live Turn 0 与一个复合普通 Turn 成功，Larion live Turn 0 的 Party/Quest/item Authority 成功后由 zero-step Quest P1 阻断。

Version 保持 `0.9.1`，Session `formatVersion` 保持 `2`。Release、version、CHANGELOG release entry、Tag、main merge 与 PR metadata 均未授权。

---

## COMPLETED — Wave 4B Resource effective max + Party + Compound Actions（2026-08-21，implementation complete）

Resource effective max 由一个纯 authority helper 即时派生：authoritative base `resource.max` 加上 canonical equipped exact-target Resource modifiers，并以 Resource minimum 为下界。相同目标叠加沿用既有 mirror dedup；无缓存、无 base max 改写。装备不回复 current；Equipment 降低上限时，Reducer 在同一 Equipment transaction 生成显式 `resource.adjust` companion op 并立即 clamp。Resolver recovery/full checks、Reducer、Mortality、Player UI 与 bounded Narrator projection 共享这一派生值；NPC sparse Resource 保持 base max。

Session v2 增加 backward-compatible optional `party.memberActorIds`，旧存档归一化为空 Party，ActorInstance 继续是唯一 NPC authority。`capabilities.recruitable === true` 是唯一招募资格；`party.join` / `party.leave` StateOps 驱动成员变更，生产 UI 提供 invite/leave 操作。Party 与 Scene、位置、presence、relationship 分离；off-screen 成员持续显示。Player 正式移动会在同一 Attempt / transaction 为合法、同地、可移动成员生成显式 `actor.move`，分离或受阻成员留在原处。World Agency 获得 bounded Party IDs，普通 attack-Player 候选排除 Party 成员。

一次 Action Adjudicator 调用现在可返回 1–3 个有序 Player Attempt proposals。Runtime 分配稳定 Attempt IDs，逐个通过既有 Resolver，在累计 Reducer preview candidate 上解析；失败、critical failure、blocked、clarification、unsupported/unresolvable 停止后续，partial 保留继续资格且后续仍重新验证。每个已执行 Attempt 保留自己的 Check、cost 与 approvedOps，所有效果进入一个最终 Reducer commit；NPC 使用下一个无冲突 Attempt ID。明确 equip/draw 后 attack 会自然消费累计 candidate，简单 carried-weapon attack 仍可使用既有 narrow auto-preparation。Narrator 与 Check reveal 只接收已执行的有序 Attempts；committed Narrative Retry 仍只替换 prose。

新增直接覆盖位于 `tests/resource-effective-max.test.js`、`tests/party-membership.test.js`、`tests/compound-actions.test.js`。排除当前环境已知会挂起的 `tests/ai-bridge.test.js` 后，全套 Node 为 `693/694`；唯一失败仍是既有 release-builder Windows drive path 检查。AI smoke 与 Wave 4B focused regressions 全部通过。Version 保持 `0.9.1`，Session `formatVersion` 不变。

---

## COMPLETED — Wave 4A ordinary committed Narrative Retry（2026-08-20，implementation complete）

Turn 0 与普通 committed gameplay Turn 现在共用 `buildCommittedNarrativeRetryV2 → current Narrator → stageCommittedNarrativeRetryV2`。每个新提交 NarrativeRecord 保存可选、bounded、向后兼容的 `narrativeRetrySnapshot`（原 Narrator plan 与 stable actor bindings）；旧 ordinary records 缺少 snapshot 时明确判定不可重试，无 formatVersion migration。Retry 只调用 Narrator 及既有 validation/binding/rendering，成功后原子替换最新 Narrative record 的 prose/blocks/生成诊断；原始 generation diagnostics 与 retry generation history 分开保存。失败保留旧 Narrative，重复 Retry 始终复用原 committed gameplay authority。

生产入口位于既有 turn status action area，只在 latest committed record eligible 且没有 active transaction 时显示。Retry 与 Settings 写入互斥；Settings 等非 gameplay 写入不会因为 revision 自身取消最新 gameplay Turn eligibility。成功后页面从已提交 records 原位重投影，turn、Checks、Settlement、Player/Actor/Quest/Event/Trigger/Living World hard state 均不重执行。

聚焦受影响测试通过 `157/157`；新增/更新的直接 Retry、Turn 0、Session/UI 组合通过。完整 `node --test` 与串行重试都在未修改的 `tests/ai-bridge.test.js` 本地服务集成项持续无输出；隔离后其余全套为 `683/684`，唯一失败仍是既有 release-builder 对两份 2026-08-16 research snapshots 的 Windows drive path 检查。AI bridge 可独立完成的其余 `42/43` 项全部通过；剩余 health/catalog/process-usage/local-narration 集成项在当前环境挂起。版本保持 `0.9.1`。

Resource effective-max、Party、Compound Actions 的 Wave 4A 只读 audit 后续由 Owner Wave 4B 决定取代；当前实现以本文件前述 Wave 4B contract 为准。

---

## COMPLETED — Wave 3 NPC Agency + Incoming Combat + bounded Living World（2026-08-20，implementation complete）

普通 committed Turn 现在沿用同一条 `Player Attempt → post-Player candidate → one bounded provider-backed World Agency plan → NPC Attempt / Living World move → Narrator → Wave 2 progression → one final Reducer commit` 管线。存在可决策对象时最多增加一次 agency AI 调用；没有合格现场 NPC 且 Living World 关闭或无合格离场 Actor 时跳过调用。Player 保持 `primaryAttemptId`；NPC v1 最多追加一个 deterministic `${transactionId}:attempt:2`。Provider 缺失、失败、返回空计划或无效 ref 时对应子行动 no-op，Player Turn 继续；Runtime 不再合成首个 NPC 自动攻击。Planner 只提交 exact Actor / Player refs，Runtime 再调用现有 actor-generic Resolver；unsupported、dead、destroyed、departed、offstage 与 invalid ref 都 fail closed。NPC 没有 canonical Health 时仍可形成 generic Check，但 combat Damage 不会伪造 Health、Ability、Inventory 或 Equipment。ActorInstance 可选的 formal `attributes` / `skills` / `abilities` 继续复用既有 rule-entry 与 Resolver authority。

NPC→Player 和 Player→NPC 共享同一 `Attempt → Check → combat.damage` policy。Player incoming Damage 在 Rules / Combat seam 读取 equipped-only canonical Armor：`ratio = min(0.90, max(0, armor / 1000))`，再以稳定整数 rounding 生成 final `combat.damage.amount`；Reducer 只消费 final amount，mortality 与 Settlement 继续读取同一最终 op。Player outgoing Damage 不使用 Player Armor。

`settings.livingWorld` 已加入 backward-compatible Session / StateOp contract，旧存档和新会话默认 `false`，UI 开关会写入当前 Session。开启后与 NPC 共用同一次 World Agency planning call；v1 只接受 exact same-Location adjacent-Area `actor.move`，不支持 off-screen Damage、Death、Quest/Event completion、关系、资源、spawn 或 prose Canon。off-screen movement 不自动写入 Player-known facts；save/reload、retry 与 Wave 2 structural candidate 继续使用同一个 final candidate / commit seam。

Wave 3 focused coverage includes `tests/npc-formal-turns.test.js`、`tests/incoming-combat-armor.test.js`、`tests/living-world.test.js` plus updated production/UI regressions. Version remains `0.9.1`; Session `formatVersion` remains unchanged. Resource effective-max、Party 与 Compound Actions 已由 Wave 4B 完成；initiative / combat rounds、resistance、NPC inventory/equipment 与 broader Living World effects remain deferred.

---

# 1. Current product phase

## COMPLETED — Wave 2 World Progression: Quest + Event + Trigger（2026-08-20，implementation complete）

WorldIR now projects runtime-safe Narrative Event templates and exact progression references while preserving the lossless imported source. Trigger compilation supports deterministic `quest-status`、`quests-completed`、`narrative-event-status` conditions and separates semantic `action` / `action-text` Planning phase from accepted-story State phase. Authored Quest `completionCondition.story` receives one synthetic terminal rule only when no exact authored terminal `quest-progress` exists. Source scripts and unsupported effects stay inert with structured diagnostics. `MechanicalProposal.resourceCosts.amount` now shares the Runtime's strictly-positive contract.

Quest lifecycle remains `offered → active → completed / failed / abandoned` and `offered → declined`. Explicit UI accept/decline continues through the existing command path. Imported no-step-ID `quest-progress` uses the same pure Quest planner as UI completion, requires one exact active template instance, completes every unresolved step, processes the reward phase once, and never accepts an offered Quest. Structured rewards can pass only as already-valid existing StateOps with exact evidence; current imported reward shapes have no supported mechanical mapping, so they remain source data plus diagnostics. Active Quest context is bounded and read-only for the Narrator.

`sceneEvents` is now the single generic Event registry for both `story-start` and `narrative-event`. Exact effects start deterministic instances; active Events survive Location/Area changes, progress once per successfully committed ordinary Turn, and use `targetTurns` only as Narrator pacing context. Completion joins State Trigger and synthetic Quest story conditions in one bounded semantic assessment over the accepted/actor-bound Narrative and same-turn candidate Session. Provider failure keeps semantic conditions closed while deterministic progression continues. Completion, supported onComplete effects, Event chaining, Trigger fired state, Settlement and Narrative record all enter the same final Reducer transaction. The old first-ordinary-Turn Story Start auto-completion shortcut is removed.

Planning Triggers run after Player input and before Action Assessment. Exact authored semantic queries may add same-turn turn-local guidance to both adjudication and Narration; typed storage writes are staged into the candidate and final transaction without early persistence. Planning-phase Quest/Event mutations remain diagnostic-only because their required pre-resolution authority contract is not yet frozen. State phase continues to use the accepted bound draft and complete pre-progression candidate. AI outputs booleans for exact condition IDs and never creates StateOps.

Focused shared Runtime validation passed `318/318`; WorldIR/importer/mechanics validation passed `41/41`. Full `node --test` passed `718/719`; the sole failure is the unchanged release-builder Windows-drive-path scan of the two 2026-08-16 research snapshots. Version remains `0.9.1`; Session `formatVersion` is unchanged.

## COMPLETED — Wave 1A Action / Mechanics Core Foundation（2026-08-19，implementation complete）

普通 TurnResolution 现在以 turn-local `TurnActionSet` / `Attempt` 作为内部行动归属来源，当前 Player input adapter 仍只产生一个 Attempt。`attemptId` 固定为 `${transactionId}:attempt:1`；每个 Attempt 直接持有自己的 Intent、可选 Assessment / MechanicalProposal、Checks 与 approved StateOps。顶层 `intent`、`assessment`、`checks` 与 `approvedOps` 继续作为现有消费者的 compatibility projection；重复或跨 Attempt 的 Attempt / Check / StateOp identity，以及借用 unrelated Check 授权 `combat.damage`，都会 fail closed。Story Start 使用同一 contract 产生一个 Opening Attempt，没有新增 Session authority、formatVersion 或 migration。

Resolver 新增 sparse actor mechanics seam，可用 canonical Player ID 或现有 `ActorInstance` 读取当前 resources、Health、status 与已有规则字段。Attack Check、Damage attacker/target 与 Health Authority 不再假定 attacker 必须是 Player，direct NPC→Player Resolver fixture 已覆盖；unknown、dead、destroyed、departed、offstage Actor 保持不可执行。Player inventory、Equipment、carried item / Ability damage source 与受控物品转移继续是 Player-only capability，不给 NPC 合成 inventory、equipment 或 Health。Wave 1A 本身没有开放 producer；Wave 3 已在上方接入 bounded NPC Formal Turn。

有效 `generateActionInfo` 现在获得 bounded turn-local Resource 与 world-mechanics source refs，并可返回可选 `MechanicalProposal`。v1 compiler 只接受 source-bound `difficultyAdjustment`（-4..4）和正数 `resourceCosts`（`attempt` / `success`）；逐字段验证 Actor、Resource、数值状态、来源、重复与累计可支付性。`attempt` cost 在正式执行时支付并可随失败保留，`success` cost 只随 success / critical success 支付；二者都编译为现有 `resource.adjust` 并在同一 Turn transaction 原子提交。无效字段被单独丢弃并产生 bounded diagnostics；`reviewedTags` 仅用于 diagnostics。Damage、Armor、immunity、HP/XP、inventory mutation、movement、condition、social consent 与其他未支持 proposal 不获得 State Authority。

新增 Attempt、actor-generic Resolver 与 MechanicalProposal 三个专用测试族共 `24/24`，受影响 Runtime focused suites `203/203`。完整 `node --test` 为 `704/705`；唯一失败是既有 release builder 对两份 research snapshot 中 Windows drive path 的检查，与本批调用链无关。版本保持 `0.9.1`。

## COMPLETED — Repository Hygiene & Documentation Consolidation（2026-08-07，已完成）

Repository information architecture 已整理为 active authority、active specs、stable reference 与 historical archive 四层。根目录只保留项目入口、代码系统、配置和启动器；Runtime v2 历史 engineering、tasks 与 templates 已移入 `docs/archive/runtime-v2/`，四份专题规范统一到 `docs/specs/`。新增 `docs/README.md`、archive 警告索引、稳定 Repository Map 与 deterministic navigation test。

本阶段只调整 tracked 文件结构、文档职责、导航路径和受影响的 release/spec tooling 路径。产品 Runtime、Turn 0 acceptance hotfix、schema、External 原始样本、World、Save、Session 与正式版本均未改变。Turn 0 Opening Experience Recovery 当前为 implementation complete，最新 Owner real-session acceptance FAILED，等待重新验收。

`0.9.2 version + release-documentation closure` 仍被 Owner acceptance gate 阻塞；本阶段不执行版本修改、CHANGELOG 发布条目、Tag、Release 或 main merge。

## HISTORICAL COMPLETED — B1 Active Scene Event Authority Foundation + Story Start Bootstrap Trigger（2026-08-11）

Turn 0 的 deterministic Story Start bootstrap 现在会建立一个 active `SceneEventInstance`，通过 `scene-event.start` StateOp 与 Opening 的其他 authority 一起原子提交。Session 持有 `sceneEvents` registry，`scene.unresolvedEventIds` 只引用 registry 中已存在的事件；重复 ID、Location / Area scope 冲突和无效 event payload 都会令整批 StateOps 回滚。旧 Session 缺少 registry 时规范化为 `[]`，formatVersion 保持 2。

Opening Director 的唯一 Story Start source owner 已切换为 bounded、turn-local `SceneEventContext`。Context 只投影 Event identity、required beats、participant requirements、location frame、opening guidance、literal phrase、stop condition 与 source refs；Resolved OpeningPlan provenance 保存 `sceneEventId`，Narrator 继续只消费已解析计划和 Authority。Narrative 无权直接修改 Event，事件 progression/completion 留到 B2 Owner checkpoint。

B1 当时只执行 Runtime-owned Story Start bootstrap trigger。Wave 2 已在其上完成 safe compiled triggers、generic Narrative Events 与正式 progression；source scripts 继续保持 inactive。Committed Narrative Retry 仍复用已提交的 Event、OpeningPlan 与 Actor bindings，不再次执行 bootstrap 或提交 StateOps。

Owner 已决定 Turn 0 final acceptance 暂停在 B1 foundation 之后。Turn 0 尚未 accepted；`0.9.2` 继续 blocked，当前版本保持 `0.9.1`。

## Turn 0 Opening Experience Recovery（2026-08-07，implementation complete; re-acceptance pending）

Turn 0 现在以独立 Opening Experience 和完整可玩第一幕为质量目标：建立 canonical Player、Location / Area、当前活动与压力、真正参与现场的人际连接，展开有因果的 source events，并在场景发展后停在第一个必须由 Player 决定的 consequential choice。Narrator 应写 scene 而非 synopsis，保持可见阅读节奏、自然 NPC 对话和 Player agency / Authority；Turn 0 忽略 Reading Units slider。具体 soft targets 与 warning-only 规则见 `docs/specs/NARRATIVE_STYLE_GUIDE.md`。

独立说话、回应、行动、等待答复、参与冲突或可成为下一行动目标的人物通过正式 Actor ref / `actorProposal` 建立。稳定 role / descriptor（如 Lookout、Guard、Raider）可以作为 display identity；背景 crowd、远景人物与不可区分 extras 继续保留在 prose。Authority 顺序保持 Existing Session ActorInstance → unique authoritative World Actor/template → generated Actor。

新 materialize 的 opening required Actor、authoritative World Actor 与 generated Scene Actor，在 template 缺少 explicit canonical Health 时，从 `runtimeContext.world.resourceSettings` 中唯一合法的 `isHealth: true` 定义获得最小 `resourceRole: "health"` Authority；缺失、歧义或非法定义保持 unknown 并记录 bounded diagnostic。Session schema、Reducer、migration 与模型调用次数没有变化。

最新 Owner real-session acceptance（Larion `20260806` / Overboard）FAILED。后续收口已同时处理 hostile group proxy、authority-blocking structured defect 丢弃可用正文，以及 canonical Location grounding 偏弱；此前还观察到 cast coverage、visible reading rhythm、plot development 与 stop boundary 问题。Health Authority 已确认 working。Turn 0 尚未获得 Owner acceptance。

接受热修已在 `bd32633` 将 World Package 的最小 `resourceSettings` Authority 投影到 Runtime，并在 `2110fc4` 补齐具体可行动参与者的 opening Actor coverage。Scene roster reconciliation 继续保留未在本回合发言、行动或被正文提及的既有 Scene Actor；只有正式 leave evidence 才移出 Scene。没有引入 presence-by-mention、逐 Actor 每回合活动要求、prose parser、NER 或 group Actor 批量材料化。

Intent Constraint & Actor Multiplicity Recovery 已在 `555e72d` 与 `e3acec5` 实现。可理解的 Player Intent 即使请求超过规则目标上限、缺少环境前置对象或声明过度结果，也会进入 Authority / Resolver 收束；recoverable Assessment defect 统一降级为 bounded unresolved attempt，不再升级为 Turn exception。普通 single-target attack 的多目标请求优先使用玩家明确 target priority，否则按 `scene.actorInstanceIds` authoritative ordering 作稳定选择；只有正式标记的 materially consequential choice 才 clarification。NarrativeBrief 同时保留 requested targets 与 effective target，正式 Check、Damage、Health 与 mortality 只绑定 effective Actor。

每个已独立登场、说话、攻击、阻挡、移动或可被交互的具体人物由独立 `ActorInstance` 承接；同 role / display name 的 unique structured proposals 在 Turn 0 与后续 Turn 都生成不同 stable IDs。背景 crowd 保持 prose-only，Scene reconciliation 继续保留没有 formal leave 的 silent Actors。实现完成后的 focused suites 与 full Node `570/570` 通过；Owner real-session re-acceptance 仍 pending，`0.9.2` 继续 blocked。

## Turn 0 Opening Reliability & Canonical Grounding Hardening（2026-08-09，implementation complete; re-acceptance pending）

Turn-local `ActorProposal` 现在必须显式声明 `participantKind: "individual"`。一个 proposal 只代表一个 concrete individual；缺失声明或 group/background 声明会被 Runtime 剥离，相关 speaker/action/afterScene authority 同步失效，正文继续作为可显示的非权威叙事投影保留，并记录 bounded diagnostic。Runtime materialization 仍自行 mint stable Actor ID；相同 name / role 的多个合法 individual proposals 继续获得多个 ActorInstances 与各自合法 Health projection。没有新增 Group Actor、persistent schema 或 migration。

`unapproved-structured-outcome` 已从自动触发整篇 Narrative regeneration 的 hard error 调整为 authority-blocking diagnostic。可用正文保持原样，未经 Resolver 批准的结构化权威不会生成 StateOp、Settlement 或永久状态变化，模型调用保持一次。显式 `fixedResolution` / forbidden outcome 冲突、未经授权的重大 Player decision、Narrative StateOps、无可显示正文与无法隔离的 contract corruption 仍进入既有 repair / regeneration / fallback 链。

Opening brief 现在从当前 canonical Location / Area 构造 bounded `currentLocationSignature`，只投影名称与 2–4 个当前场景高辨识度细节。Prompt 要求在 Opening 前段通过空间、感官、行动或人物互动自然建立地点，不传 whole World、future Quest 或 historical prose。grounding 偏差只产生 soft quality warning，不触发 repair、regeneration 或 fallback。Turn 0 Opening Reliability & Canonical Grounding Hardening implementation complete；Owner real-session re-acceptance pending，`0.9.2` remains blocked。

## Turn 0 Narrative Fidelity & Prose Quality Closure（2026-08-09，implementation complete; Owner final acceptance pending）

Opening NarrativeBrief 现在携带 bounded、turn-local `openingSourceContract`。它保存 Story Start 的 purpose、source guidance、已有结构化 prohibition 与 stop intent；required beats 继续使用现有 Narrative contract。Prompt 将来源契约置于通用 Opening composition 之前，并去掉同一 opening source 在普通 style 中的重复投影。自然语言来源保持原文，不经过 quest / crisis / reward 关键词解析，也不进入 Reducer、Game State、Quest 或 Validator Authority。

Opening composition 要求把 planning fields 与 hard beats 重组为连续因果场景：Player 通过空间、感官、环境接触与人物朝向成为体验锚点；canonical identity / capability 只支持观察方式，不授权动机、情绪结论或重大决定。环境持续参与因果，句长与焦点自然变化，对白嵌入动作、打断与反应，source event 充分展开后才到 consequential choice。已有事件不再要求第二套危机；Social Opening 可以停在关系、邀请或回应形成的真实选择。

`currentLocationSignature` 的 2–4 个 canonical details 在 Prompt 中明确高于 generic scenery；grounding、prose rhythm、scene composition 与 Story Start quality 仍是 soft targets，不新增 fatal validator、regeneration gate、quality evaluator 或第二次模型调用。Turn 0 Narrative Fidelity & Prose Quality Closure implementation complete。Owner final real-session acceptance 仍 pending；建议最终验收覆盖 Event / high-pressure、Social / relationship 与一个结构不同的第三 Story Start。`0.9.2` remains blocked。

## Turn 0 Directed Opening Pipeline Re-architecture（2026-08-10，implementation complete; Owner real-session acceptance pending）

Turn 0 当前正式调用链为 `canonical Story Start → deterministic Opening Source Capsule → Opening Director → Runtime-resolved OpeningPlan → pending/bound Cast → Narrator → structure normalization → Authority projection/blocking → Reducer atomic commit`。StoryStartIR 继续只承载 deterministic source facts；bounded Capsule 额外携带当前 Opening 所需的自然语言 source guidance、有效 `generateInitialStart` task、canonical Player / Location signature 与有限 Actor candidates。World Package 无需新增 task、provider 或 migration。

Opening Director 复用当前 Narrator backend/model connectivity，每个正常 Opening 恰好一次 planning call；它只规划 `scenePhases`、handoff，以及 `sceneParticipants / mentionedOnly / backgroundGroups`。structured hard source 在 Runtime resolve 阶段重新覆盖，Director 无权删除 required participant/beat、literal phrase、initial Quest template、canonical Location 或 stop condition。malformed、timeout、provider failure 与 unusable plan 都记录 bounded diagnostic 并进入 deterministic fallback；Director 没有 Repair、retry、quality evaluator 或玩家可见 UI。

Directed plan 的既有/World Actor 在 Narrator 前绑定，generated individual Cast 只作为 transaction pending `actor.spawn`；stable ID 在 Narrator 前确定，但 spawn、Scene reconciliation 与 Narrative 一起由 Reducer 原子提交。mentioned-only 与 background groups 不 materialize，相同 name/role 的多个 distinct refs 保持多个 Actor。Directed Narrator output 不再包含 Actor/roster authority；意外 `actorProposals`、`afterScene` 与 `sceneChanges` 会被剥离，安全正文继续提交。普通 Turn 的 dynamic `actorProposal` contract 保持原样。

Validator 继续只保护 Authority。长度、reading units、grounding、phase depth、source fidelity 与 prose style 只形成 warning。Structural Repair 的可见正文签名必须一致；Repair 擅自改写时拒绝其结果，并在原正文可安全投影时保留原正文。真正没有可用正文、无法隔离的 fixedResolution / permanent outcome /重大 Player decision 冲突继续使用 bounded regeneration/fallback。

Opening Narrative record 可选持久化 sanitized `OpeningPlan` 与 local-ref→stable-Actor binding snapshot，Session formatVersion 保持不变，旧存档继续有效。正式 committed Turn 0 Narrative Retry 只替换最后一条 Narrative record，复用同一 plan/cast，不调用 Director、不 mint/spawn Actor、不提交 StateOps、不重复 Settlement。现有 active transaction 的 `retryNarrative` 仍复用同一 transaction/resolution，并保持原 sessionStorage recovery 范围。

Directed Opening Source & Plan Contract Correction implementation complete：Opening natural-language guidance 现在使用独立的 bounded head/tail projection，280 characters 之后的 late constraints 不再因 short-field normalization 丢失；`generateInitialStart.rawContent` 的 structured object 通过稳定 key ordering 的 bounded projection 保留实际字段语义；Runtime resolve 以 hard required beats 为 source-order anchors，Director metadata 可合并到对应 anchor，optional phases 在容量内稳定保留，phase bound 始终优先保留 hard beats。该修正没有改变 Director/Narrator 职责、Validator、Repair/Retry、Actor Authority、Session formatVersion、普通 Turn、UI 或 provider 配置。

Directed Opening Plan–Cast–Narrator Integration Closure implementation complete：resolved Cast 现在明确区分 `bindingKind: "candidate"` 与 `bindingKind: "generated"`，`candidateRef` 负责 existing/authoritative binding，`sourceRef` 只保留 provenance。generated focal individual 使用 plan-local unique ref，在 source ref 不存在 candidate map 时仍会保留、由 Runtime mint stable ID，并以 pending spawn 进入既有 atomic commit；Player 永远从 canonical Player Authority 单独提供，不进入 NPC `sceneParticipants`。每个 `scenePhase.actorRefs` 只允许 Player ref 与 resolved scene participant refs，unknown refs deterministic strip/drop；mentioned-only 与 background groups 不进入 `narratorActors`。Bounded `locationFrame` 将 canonical Location/Area identity 与 2–4 个 distinctive details 从 Source Capsule 贯穿 Director、Resolved OpeningPlan 与最终 Narrator envelope。Directed Narrator 改为 plan-driven writer，去除完整 `generateInitialStart` planning task 与重复 source channels，保留 hard literal/source constraints；task/actor/guidance/outputSpec prompt diagnostics 的 focused budget gate 已覆盖，仍保持 Validator Authority-only、Repair no-rewrite、ordinary Turn、Reducer、Retry 与 Session formatVersion 不变。

Directed Opening Director Contract Regression 已由 `75e03c7` 完成根因修复。Resolver 先独立记录 normalized Director participants/phases 与 structural loss，再 overlay authoritative hard beats；hard-source completeness 不再掩盖 Director contribution collapse。Runtime binding 提供第二层原子 fallback，清理 pending Actor ops 并恢复初始 bindings。generated plan-local refs、candidate reuse、partial bad refs、合法 solitary plan、四阶段 Narrator projection 与含 hard beat 的真实失败形状均有跨层回归覆盖。Director envelope 现在携带一次共享 machine-readable proposal contract；Narrator readable-block guidance 继续是 soft contract，Validator、Repair、Retry 与模型调用次数保持不变。Owner real-session acceptance 仍 pending，Turn 0 尚未 accepted，`0.9.2` remains blocked。

B1 Source / Task Contract Correction implementation complete：World Package 的有效 `generateInitialStart` 现在从 `narrativeBrief.aiTask` 经过现有 stable-object、bounded head/tail projection，进入 turn-local `SceneEventContext`、Opening Source Capsule 与 Opening Director envelope。该 planning policy 不写入 `SceneEventInstance` 或 Session permanent Event data，也不进入 resolved OpeningPlan 的 Narrator guidance；Directed Narrator 继续只消费 Runtime-resolved Plan。SceneEventContext guidance dedupe 现在要求完整相等，或长 source 的头尾投影同时按序匹配，尾部偶合不再删除独有前缀。Event / Reducer / Retry、普通 Turn、Validator、Repair、UI、Session formatVersion 与版本均保持不变。

### Consequential intent routing hardening（2026-08-12，implementation complete; Owner acceptance pending）

`3a727a6` — `fix: route authority ambiguity through action assessment` is verified from live Git as the current implementation baseline. Runtime still derives bounded descriptors for current present Actors and their controlled entities, but the Consequence Gate now separates deterministic consequence proof from semantic ambiguity. A controlled-entity reference yields `consequenceCategories: []`, `ambiguityCategories: ["authority-reference:item"]`, and `reason: "semantic-ambiguity"`; it may enter the existing Action Assessment without asserting that control changed.

The Action Assessment request carries only bounded turn-local `routingSignals` plus the existing current Actor/item authority projection. Its framework prompt states that reference, mention, ownership questions, and visible observation are not authority-changing attempts by themselves; natural language and minor typos are interpreted without adding keyword/regex entries. An `allowed` ordinary reference resolves as narrative-only with no Check, StateOp, inventory transfer, or control change. A genuine controlled-item attempt uses the same ambiguity route and continues through the existing Resolver Check path. Assessment failure remains fail-closed as an unresolved, narrative-only attempt. No Session format, Reducer, persistence, or schema changes were made.

The previous `pending counterexample review / unconfirmed` item is resolved by the focused regression matrix; Owner real-session acceptance remains pending.

### Runtime Subtraction S1 — Collapse Duplicate V2 Narrative Validation / Legacy Staging（2026-08-12，implementation complete）

`355651d` — `refactor: collapse duplicate v2 narrative staging` removes the V2 call into the full legacy `stageTurn()` pipeline. The AI bridge now marks the normalized, authority-validated NarrativeDraft as accepted in its non-persistent request result; `stageTurnV2()` consumes that draft directly and continues through the existing Actor binding/proposal, Scene reconciliation, StateOps, Reducer, Settlement and Narrative record path. Direct unaccepted calls to `stageTurnV2()` retain the existing tolerant normalization and fatal Hard Authority validation. V1 continues to use `stageTurn()` unchanged.

Focused Narrative/Runtime/Opening suites passed `132/132`; focused TurnController/Opening/V2 coverage passed `78/78`; full Node passed `622/622`. The milestone command completed its Node and release checks, then Chromium finished `55/56`; the remaining failure is the unrelated Silvervale map placeholder-image expectation at `tests/e2e/runtime.spec.mjs:1295`, reproduced by the isolated test. S1 changed no map, renderer, fixture, Session schema, StateOp, Reducer, Repair, Scene semantics, Action Assessment contract, model-call count or product version. Current version remains `0.9.1`.

### Runtime Subtraction S2 — Remove Structural Repair AI Call + Narrow Prose-Control Validation（2026-08-13，implementation complete）

`d93e16b` — `refactor: make narrative validation fail open` removes the Structural Repair model request, its compact repair prompt/context, repair-only classification, prose-signature comparison and test fixture branch. Recoverable Actor proposal, `characterActions`, evidence, Scene metadata and formatting defects now finish in the existing deterministic normalize/strip path with warnings or `authorityBlockedCodes`; `repairTriggered` remains a compatible persisted diagnostic fixed to `false`. The only remaining second Narrator call is full regeneration for a draft body that still fails fatal validation after deterministic normalization, including no usable prose, fixed-resolution/Hard State conflict and major Player-agency violation. Deterministic fallback remains the final recovery for provider failure or failed regeneration.

Temporary injury and attempt prose is wider: ordinary pain, dodging, staggering, shallow scrapes and bleeding no longer match the formal Damage contradiction rule. Explicit HP/Health reduction, numeric Damage, severing/dismemberment/beheading and Death remain protected. StateOps, Reducer, Actor/Scene persistence, `majorEvent`, Action Assessment, Gate and Session schema are unchanged. Focused Narrative/Runtime/Opening coverage passed `160/160`; full Node passed `622/622` with `--test-concurrency=1` after two default-concurrency runner timeouts. Milestone completed its Node/release checks and Chromium again finished `55/56`; the known Silvervale placeholder-image expectation at `tests/e2e/runtime.spec.mjs:1295` reproduced in isolation. Current version remains `0.9.1`.

### Runtime Subtraction S3 — Separate Narrative Choreography from Persistent Scene Authority（2026-08-13，implementation complete; batch acceptance pending）

`ab02635` — `refactor: separate narrative choreography from scene authority` removes ordinary Narrator `characterActions`, `afterScene` and `sceneChanges` from the live output contract. Legacy provider fields are deterministically stripped while the complete usable prose remains in the committed Narrative record as Soft Narrative Continuity. A valid named individual `actorProposal` now carries its own bounded materialization evidence; Runtime still validates identity, mints the stable Actor ID and commits `actor.spawn`. Structured dialogue speaker binding continues to resolve turn-local refs to canonical Actor identity. Anonymous crowds, passersby and background extras remain prose-only.

`session.scene` is now treated as the current-scene projection/index over formal Player and Actor hard state. Ordinary no-StateOp Turns preserve the existing Scene and submit no final `scene.set`; Narrator movement or departure prose cannot move, remove or persist an Actor. Formal `actor.spawn`, `actor.move`, `actor.despawn` and `player.move` trigger deterministic Scene projection from Actor `locationId` / `areaId` / `presence`; an approved Runtime-owned `scene.set` remains respected. Existing schema and Reducer handlers remain unchanged, and legacy `reachable` values remain readable without a new Narrator producer.

Ordinary Narrator `majorEvent` is now ignored for permanent Authority and receives a bounded `major-event-proposal-blocked` diagnostic; its prose remains committed. Turn 0 continues to create the separate Runtime-owned `authority: "system"` opening event. Permanent Canon changes continue through existing formal StateOps and Runtime-owned event mechanisms. Focused S3 Narrative/Runtime/Opening coverage passed `115/115`, final focused projection coverage passed `57/57`, and full Node passed `622/622` with `--test-concurrency=1`. Milestone completed its Node/release checks and Chromium finished `55/56`; the unchanged Silvervale placeholder-image expectation at `tests/e2e/runtime.spec.mjs:1295` reproduced in isolation. Production code/schema changed `+53/-534` lines, net `-481`. Current version remains `0.9.1`.

### Runtime Subtraction S4 — Semantic Freeform Routing + Minimal Action Assessment（2026-08-13，implementation complete; batch acceptance pending）

`497044e` — `refactor: slim action assessment contract` removes model-owned facts/evidence, risk/stakes and allowed/forbidden outcome ledgers from the provider contract. ActionAssessment now carries semantic interpretation and exact turn-local binding candidates; Runtime validates those refs, derives StateOp evidence from bound target/item/ability plus formal Check refs, and builds Narrative scope from TurnResolution. The schema shrank from 16 to 9 properties and from 10 to 5 required fields; the representative serialized output shrank from 475 to 223 characters, and the complete representative Assessment message payload shrank from 7331 to 5222 characters.

`ae20550` — `refactor: route freeform actions through semantic assessment` removes all eight lexical `CONSEQUENCE_GATE_RULES` categories and the authority-reference routing special case. Structured deterministic commands still skip Fast GM. A complete direct quote is the only ordinary tiny narrative fast path; other meaningful non-deterministic freeform, including observations, dialogue phrasing, typo, unusual word order and abstract action language, enters the existing Fast GM once. Assessment may resolve narrative-only and never grants Hard State Authority. On the 12-entry S4 routing corpus, the old Gate sent 4/12 to Assessment and 8/12 directly to Narrator; S4 sends 12/12 to Assessment.

Focused Action Assessment/Resolver/Narrative/production/TurnController/V1 coverage passed `216/216`; full serial Node passed `623/623`. Milestone Node and release checks passed. Chromium completed `53/56` on the first run because the isolated E2E provider fixture still returned retired Assessment fields; after migrating that fixture, both affected S4 cases passed `2/2`. The sole remaining failure is the unchanged Silvervale placeholder-image expectation at `tests/e2e/runtime.spec.mjs:1295`, reproduced in isolation. Session format, Reducer, StateOp, combat semantics, Scene semantics, Structural Repair removal and version remain unchanged; current version is `0.9.1`.

### Location / Area Authority Integrity（2026-08-13，implementation complete; batch acceptance pending）

`af1ac18` — `fix: enforce location area authority integrity` closes the live hardening defects for reused Area IDs and Area-only Story Starts. Player coordinates remain the pair `session.locationState.currentLocationId` + `currentAreaId`; `ActorInstance.locationId` + `areaId` + `presence` remain formal Actor Authority; `session.scene` remains a projection/index. `validateSessionV2()` now rejects Scene Area drift, present Actors outside the current Location/Area pair, and present Actors without a formal Location. `actor.move` removes an Actor from the current Scene unless all three current-coordinate/presence conditions hold. Formal movement reconciliation already rebuilds the Scene and admits Actors moved into the Player's current pair; ordinary Narrator choreography remains prose-only.

The deterministic Story Start compiler now resolves an Area-only start only when the explicit containment data proves one owning Location. Unknown and multiply-owned Areas emit bounded `START-003` / `START-004` diagnostics and produce no opening StateOps. Explicit mismatched Location/Area pairs remain blocked by `START-002`. Optional, ambient, Context Builder, Session façade, Narrator hard-scene, Fast GM and UI projections all use the same pair contract; no Area-ID string, name, prefix, prose or regex heuristic was added. External importer/compiler evidence keeps `locationAreas[].locationId` and nested `Location.areas` ownership explicit; the runtime does not assume Area IDs are globally unique.

Focused authority suites pass, including same-Area/different-Location coverage across Reducer, normalization, Fast GM, Context Builder, Narrator projection, and UI; full serial Node passes `631/631`. `npm run refactor:check -- --milestone` passes its Node/release/privacy checks and Chromium passes `55/56`; the only failure is the pre-existing Silvervale fixed-Region image-count expectation at `tests/e2e/runtime.spec.mjs:1208`. Session formatVersion, schemas, migration, MOVE/TRAVEL semantics, Local Map and version remain unchanged; current version is `0.9.1`.

Turn 0 Directed Opening Pipeline Re-architecture implementation complete。Owner real-session acceptance pending。`0.9.2` remains blocked。

## P2 — Authoritative Combat Damage & Mortality Foundation closure is complete and Owner-accepted

At the P2 closure checkpoint (2026-08-04), the accepted stage added explicit Health Authority projection, deterministic TAS Damage, zero-health `dying`, recovery, formal Player/NPC death consequences, and applied-op Settlement projection. NPC formal turns, Armor/resistance mechanics, initiative and combat rounds were outside that checkpoint; Wave 3 later selected the bounded NPC / incoming Armor subset recorded above.

P2 implementation commits:

- `ffeaf01` — committed Turn authority and the initial `combat.damage` StateOp foundation;
- `c18d824` — explicit Health projection, deterministic Damage, mortality planning and core integration;
- `7863608` — applied-op combat consequence projection;
- `bbe9388` — bind `combat.damage` to the resolved attack Check target.

P2 closure hotfix commits:

- `1788605` — restore Chromium v1/v2 Session fixture metadata compatibility;
- `3f1036f` — close the remaining Chromium release-gate regressions;
- `7903edb` — normalize explicit negative authoritative Health to zero with idempotent diagnostics.

Final release-gate validation: focused Node `117/117`, Chromium `54/54`, full Node `509/509`, and `npm run refactor:check -- --milestone` passed, including schema, packaging and privacy/path scans. An independent Luna High read-only review returned `PASS`. The implementation baseline is `7903edb`; the later Owner-acceptance documentation commit is not part of that baseline. Explicit negative Health is recognized only by `resourceRole: "health"`, normalized to `0` with a structured migration warning, validated as a semantic error before normalization, and never creates `dying` or `death` by itself.

P1A, P1B and P1C remain completed and Owner-accepted.

P1A implementation baseline:

- `c4ffd83` — `feat: complete authoritative character panel`

P1B implementation baseline:

- `de0b870` — `feat: reveal resolved checks before narrative`

P1C implementation baseline:

- `03ec820` — `feat: add session content ratings`

P1 Character UI correction baseline:

- `3652bcf` — `fix: restore five-tab character panel`
- `0c9bc75` — `fix: project world item slot settings` — final accepted Character Panel code baseline

玩家现在获得：

- Owner 已明确纠正 P1A 产品结构：Player Character Panel 固定为 Stats、Inventory、Traits、Skills、Abilities 五个主标签，默认打开 Stats；
- Stats 是身份、成长、资源、属性、状态与已知信息的完整总览，不再拆出 Player Overview；
- Inventory 内部固定为 Inventory 与 Equipped 两个子页，默认打开 Inventory；
- 面板只读取 `session.player` 的正式字段，缺失值保持缺失，明确的 `0` 保持可见；
- Inventory 的 Items 保留全部 stack，Equipment 只通过 `stackId` 投影，同一已装备物品仍留在 Items；
- `slotId: null` 保持合法，同一动态槽位允许多件装备，冲突 `legacyVariants` 不选择第一项；
- 正式物品 `level`、`rank`、`rarity`、`armor`、`damage` 在材料化时按一致值保留并通过 save/reload；
- Skills、Traits、Abilities、Inventory Item 与 Equipped Item 使用各自的正式投影；底部 Skills / Items Quick Sheet 复用同一投影；
- NPC 不显示 Player 五标签，只显示 portrait、canonical name、summary / known information 与允许公开的 hard facts。

`c4ffd83` 与 `bb1c669` 的六标签 / Player Overview UI 结构已被 `3652bcf` supersede；Recovery 06 的 Authority 基础、P1B 与 P1C 保持有效。Character Panel UI correction 已通过 Owner 手工视觉与体验验收。

本次 Owner follow-up（已完成并获接受，2026-08-03）：

- Character Panel 的 Stats 标签中文名改为“统计”；顶部改为头像、姓名、种族/职业与资源条的紧凑布局，姓名位于头像右侧上方，种族/职业以大写蓝色文字和圆点分隔，主标签使用下划线激活样式；
- Stats 内容从角色等级与经验条开始，随后显示属性、状态和已知信息；顶部资源区使用 CSS 图案区分生命、法力与耐力，`当前 / 最大` 数值覆盖在资源条右端且不占用条宽，并保留资源条可访问名称。
- Character 与 Journal 左抽屉的关闭按钮使用相同屏幕坐标与尺寸，切换面板时按钮位置保持稳定；Character / Journal 紧跟可截断的品牌标题留在顶栏左侧，并与 Map / Save / Settings 共享按钮高度、圆角、图标和内边距，英文标签不会越出按钮。
- Inventory、Skills 与 Abilities 统一使用紧凑的可展开卡片、胶囊元数据和右下操作区；物品效果胶囊位于未展开摘要区，展开后同时提供紧凑的 Use 与 Equip / Unequip，Use 跟随角色主题色且与琥珀色装备操作区分；能力从世界包显式 `bonus` 恢复 I / II / III 等强度标记，Traits 保持当前专用样式。
- Inventory 摘要把已装备状态放入右侧类型/数量元数据列，Equipped 卡片省略重复状态文字；物品与装备卡片的展开箭头固定在摘要右侧垂直中心。
- 五个 Character 标签统一采用更紧凑的顶部、分区、列表、摘要卡和空槽纵向节奏，减少同屏内容被无意义留白推入滚动区。
- Equipped 子页按当前世界包 `itemSettings.itemSlots` 投影可用槽位；Larion 的定义包含 Armor、Weapons、Accessories 与 Consumables，缺少该布局定义时沿用 Character UI 的标准兜底布局。世界资料库投影会把 item-type 的正式 `slot` 写入角色物品，旧存档加载时也会从对应 premade 的权威物品数据补回缺失槽位；未列入标准布局的动态槽位仍追加为独立分区。当 `equipment.slotId` 为 `null` 时，使用物品正式槽定位展示；空槽候选只包含未装备物品与已经位于当前槽位的物品，同一 stack 不提供跨多个兼容槽位的重复搬移入口；完成装备后当前候选按钮立即切换为 Unequip / 卸下，卸下后保持 Equipped 子页。
- 主菜单“继续当前会话”读取文件存档列表并加载 `updatedAt` 最新的有效存档，不再把浏览器缓存会话当作继续入口。

P1B 带来的变化：

- live Turn 和 save/reload restore 都固定为 action → Check reveal → Narrative → Settlement；
- 多个已裁定 Check 在同一紧凑容器内保持原数组顺序；
- 没有 Check 的 Turn 不创建空卡；
- Settlement 只显示实际结算记录，不再重复同一组 Check。

P1C 带来的变化：

- `session.settings.contentRating` 正式保存 `everyone`、`teen`、`mature` 或 `unrated`，旧 v1 save 稳定迁移为 `mature`；
- 主菜单 Settings 编辑未来新 Session 的 application default，游戏内 Settings 通过 `settings.update` 只编辑当前 Session；
- 新 Session 固定按“明确 application default → 隐藏 World recommendation → `mature`”初始化，premade/custom 共用同一路径；
- bounded `contentPolicy` 进入 Opening、ordinary Turn 和结构修复请求，Session policy 明确高于更宽松的 World instruction；
- Content Rating 只控制表现范围，所有等级继续服从成年、行为能力、当前同意、Player agency 与 Rules + Reducer 永久状态权威。

P1 整体已完成。P2 Combat Damage / consequences 实现、技术验收与 Owner 产品验收均已完成；NPC formal turns were still unauthorized at that earlier P2 checkpoint and are now covered by Wave 3.

P1 验证证据：

- 实现提交与实际 diff 已核对：P1A `c4ffd83d696c47c40605965dde0a072b89aa2730`、P1B `de0b870dc63e77dba4aa67214b7467fbf110d3d1`、P1C `03ec8207db800e4e3689a13d542323d84c1d6092`；
- P1 Character Panel 最终接受的代码基线为 `0c9bc750faf67010fc69a5a05435e0b93487c4a4`，包含按世界包 `itemSettings.itemSlots` 投影 Equipped 槽位的修复；
- 2026-08-02 在 implementation baseline 上运行 P1 受影响测试组合，共 `154` 项通过、`0` 项失败；
- P1 最终阶段文档提交为 `976afda8850044e8c2f1db5d9671b182fd44fd6d`，只记录完成状态，不作为 implementation baseline。
- 2026-08-02 角色验收热修在 `bb1c669` 上通过 `74` 项聚焦 Node 测试；新增真实 Playwright 点击场景与相关 A01 场景共 `2` 项通过，包含 Skills / Items 关闭重开及空 `pageerror` 断言。
- 2026-08-02 五标签 UI correction `3652bcf` 通过 `62` 项 Character / Session / Equipment / P1B / P1C 聚焦 Node 测试，以及 `2` 项隔离 Playwright Character / Equipment 场景；浏览器场景覆盖五标签顺序、默认 Stats、Inventory / Equipped、动态与空槽装备、专用规则字段、NPC 限制、Quick Sheet 非空/空/重开与空 `pageerror`。
- 2026-08-03 Owner 完成 Character Panel 手工视觉与体验验收，确认五标签、Stats 默认总览、Inventory / Equipped、动态 Consumables 槽位、紧凑布局及相关 P1 行为通过；Equipped 按世界包 `itemSettings.itemSlots` 投影槽位，包含 Larion Consumables，缺失布局时保留标准 fallback，动态未知槽位继续显示。

P2 implementation、closure hotfix 与 technical review 已完成，Owner acceptance 已于 2026-08-04 记录。Next-stage execution authorization: `not authorized`; next selected stage: `none / not selected`; NPC formal turns、Armor/resistance、initiative、combat rounds 与更广泛战斗框架仍延期。

## v0.9.1 Player UI / Portrait Hotfix（2026-08-05）

本阶段在 Owner 已批准的范围内完成 Player 可见的角色卡、Character Profile 与 Player 头像编辑修复。Player、小队和 Scene Actor 复用同一套小卡几何；姓名最多两行，Health 条在已知、未知和死亡状态保持固定位置；Scene `reachable` 只保留轻微状态修饰，不创建额外标签或占位行。Profile 使用左侧头像、右侧身份信息的响应式布局，Role 读取正式投影或来源原文，不通过 CSS 强制全大写。

Player 大头像只在 Player Profile 中可编辑。头像设置支持本地 PNG/JPEG/WebP/GIF、`http/https` URL、预览、失败回退、移除、Save、Cancel、Escape 和焦点返回。受管本地头像属于对应 Session Save，引用只包含 `player-portrait` 与 MIME；资源通过临时写入、重新读取校验和候选 Session 原子提交，随 duplicate、trash、restore、reload 生命周期移动。Loopback 资源路由只接受受控 Save key 与固定 asset key，并返回准确 MIME、`nosniff` 与私有缓存策略。

本阶段未修改 GM / Narrator、Token、Turn、Scene Tempo、Party、Combat、Quest、Relationship 或 External/world export 规则。最终视觉检查仍由 Owner 在桌面与窄屏手工完成，重点检查长短中文/英文名、无头像、坏 URL、known/unknown/zero Health、present/reachable、Player/NPC Profile、modal Save/Cancel/Remove 及头像加载失败回退。

验证收尾：完整 Node `511/511`，Chromium `55/55`，`npm run refactor:check -- --milestone` 通过；Player/Developer 构建、解包隐私扫描和 release tree 检查通过。

## Consequence-Gated Freeform Turns / Narrator Prompt Envelope（2026-08-06，已实现，待 Owner 实机验收）

本次工作把 Narrator 的模型输入收口为确定性的 Prompt Envelope。Runtime 保留完整的内部 `NarrativeBrief`，compiler 只投影当前 Task 名称与有效 policy、Before 场景、Player Intent、合并后的 Resolved Result、移动 After、单个 soft continuity capsule、Narrative Guidance、Authority Boundary 与紧凑 `outputSpec`。Task 模块按 Turn mode 筛选；未知模块保留并记录诊断；框架自带文本、重复 Actor 视图、重复 memory/continuity 与 source/hash/registry/diagnostics 元数据不进入模型 payload。完整 `NarrativeDraft` validator 仍是结构和 Authority 的运行时校验边界。

Prompt diagnostics 只对内部记录保留数值尺寸、组件预算、模块计数和去重计数，不保存 raw prompt。Codex、兼容 API、Gemini 与 Agent Platform 共用同一 `buildMessages` Envelope 语义；结构修复请求只携带 normalized draft、compact outputSpec、resolved result、Actor refs、语言/内容边界与 stop condition。

该阶段的 lexical Consequence Gate 已由 Runtime Subtraction S4 取代。当前 structured deterministic commands 与完整 direct quote 跳过 Assessment；其他 meaningful non-deterministic freeform 使用一次 Fast GM semantic interpretation，随后由 Resolver 独立建立 outcome boundary。

Prompt diagnostics 继续只保存数值尺寸、组件预算、模块计数和去重计数；当前五夹具均保持在既有 compact-envelope budgets 内，并由测试断言 compiled prompt 小于 legacy payload。raw prompt 不进入 Session 或文档。

验证收尾：Gate/Resolver/Prompt Compiler/Runtime v2 focused Node `108/108`、完整 Node `529/529`、受影响 Chromium `4/4` 通过；完整 Playwright 套件曾因默认 180 秒命令上限未在该窗口完成，受影响用例已单独通过。当前正式产品版本仍为 `0.9.1`，本阶段不修改版本号、Schema、Session、Reducer、transaction authority 或 External 资料。

## Turn 0 Story Start 身份兼容（2026-08-07，已实现，待 Owner 实机验收）

Turn 0 现在以 `session.player` 的正式身份、背景、目标、Traits 与 hard facts 为唯一玩家身份来源。`beginTurnV2()` 在编译 Story Start 前生成适配后的运行时副本：保留地点、环境压力、非玩家事件与可兼容的结构化 beats；与当前角色冲突的 protagonist role、faction、rank、history、mentor、equipment、motive 和已替玩家决定的开场句会被过滤或改写。结构化 beat 与英文/中文 free-text opening 都走同一适配边界；整段身份前提被过滤时使用安全的场景前提，避免把原始身份句重新送回 Narrator。

Opening brief 同时携带 `playerIdentityContract`，Prompt Compiler 将其投影到最终 Narrator `authorityBoundary.playerIdentity`。Turn 0 仍在场景建立后停笔，保留玩家第一项 consequential choice。旧存档的 Session、World 包、Schema、Reducer 与 transaction authority 不变；原始 Story Start 仍保留在世界包/存档来源，适配只发生在本次 Turn 0 运行上下文。

实现基线：`5bc1ce4` — `fix: adapt Turn 0 openings to player identity`。验证收尾：Turn 0 兼容性、Prompt Compiler/AI smoke、GM runtime/Story Start compiler 与 Runtime v2 相关聚焦测试通过；完整 Node 套件 `536/536` 通过。当前正式产品版本仍为 `0.9.1`，本修复不递增版本号。

## Narrative recovery boundary（2026-08-07，已实现，纳入 Turn 0 Recovery，待重新验收）

Narrative recovery 现在明确区分正文保持型 Structural Repair 与完整 Narrative regeneration。Repair 只处理 JSON/object shape、block ID/type metadata、characterActions、evidence、sceneChanges、afterScene 与允许的 actor proposal 字段；它不能补写、删减、扩写、摘要、改写对白或修复 Player agency、Authority、StateOps、fixedResolution 与其他需要改变正文的错误。Repair 前后的 normalized draft 会通过可见正文签名做确定性比对；正文变化记录 `structural-repair-prose-mutated` 并拒绝该 Repair，原正文可安全投影时由 Runtime 保留原正文与剥离后的无权威结构。

缺少可用正文、`narrative-text-missing`、显式 fixedResolution / forbidden outcome 冲突、未经批准的重大 Player agency、Opening decisive choice、Narrative StateOps，以及无法证明正文安全可用的失败，都会进入一次完整的 `narrative-regeneration`。仅有可隔离的 structured authority defect 时保留正文并记录 authority block。第二次请求复用同一套完整 Narrator Prompt Envelope，继续携带 Task、Before、Player Intent、Resolved Result、After、soft continuity、Actors、Narrative Guidance、Authority Boundary、outputSpec、内容评级、语言、stop condition、Story Start、Turn 0 `playerIdentityContract` 与 `targetCharacters`，不会使用 Repair envelope，也不会携带第一次 raw response。模型尝试上限仍为两次：`initial → structural-repair` 或 `initial → narrative-regeneration`，不会出现第三次调用；`repairTriggered`、`regenerationTriggered`、attempt kind、usage 与 latency 分别保持准确。

Turn 0 的长度与可读节奏遵循 `NARRATIVE_STYLE_GUIDE.md` 的 warning-only soft targets，没有新增硬字数或 Authority validator。Session、Schema、Reducer、transaction、Resolver、Settlement 与上一阶段的 Turn 0 身份兼容保持不变。实现提交为 `31c309c`；相关聚焦测试与完整 Node suite 已纳入当前 `569/569` 通过基线。最新 Owner real-session acceptance FAILED，Recovery 等待重新验收。

## Dynamic NPC Proposal Recovery（2026-08-07，已实现，待重新验收）

`actorProposal` 不再依赖 `allowedEnterCharacterIds`。已有 Actor 的 Scene entry 继续走 `allowedEnterCharacterIds` / `sceneChanges.enterCharacterIds`；新 NPC proposal 走独立的 Narrative output 字段与 Runtime materialization。空 Scene 现在可以自然产生第一个正式 NPC，但每个 Turn 仍不会被强制生成 NPC；匿名群众、背景 extras 和只存在于 prose 的人物不会自动 materialize。

新 NPC 继续由 Runtime mint stable identity，绑定当前 Location / Area，进入 `session.actorInstances` 与 `scene.actorInstanceIds`，并在后续 Turn 作为正式 Scene Actor 提供给 Narrator。Authority、Session、Schema、Reducer 与现有 proposal validator contract 未改变。

实现基线：`38bb190` — `fix: restore dynamic npc proposals in narrative turns`。Prompt Compiler、AI narrative smoke 与 Runtime v2 generated Actor / Turn 0 回归聚焦通过；当前完整 Node suite `569/569` 通过。当前正式产品版本仍为 `0.9.1`，本修复不递增版本号。最新 Owner real-session acceptance FAILED，等待新的真实 Session 确认可继续互动的正式 NPC、可见阅读节奏、plot development 与 stop boundary。

## Recovery 06 baseline

Recovery 06 was executed in two commits:

- `8880a5b` — `fix: bind authoritative opening actors`
- `9221d5e` — `feat: materialize authoritative character rules`

The Owner chose to proceed without a separate independent diff audit before the next product stage.
This means the commits are accepted as the current remote baseline, while ordinary defects may still be repaired by later small commits.

What players gained:

- formal named world Actors are preferred over duplicate generated NPCs;
- existing ActorInstances win before new Actor creation;
- ambiguity and location conflicts block structured Actor authority rather than guessing;
- character Traits, Attributes, Resources, Skills, Abilities, Progression, Inventory and Equipment now come from reviewed authoritative sources;
- unsupported defaults such as invented Skill/Ability levels or guessed slots are removed;
- provenance and sparse data survive Session normalization and save/reload.

Known package limitation retained:

- the current Jinyong package lacks one already-confirmed Story Start participant interpretation;
- the original installed package was not modified;
- a temporary exact interpretation was used only to verify the formal participant path.

---

# 2. Current biggest problems / uncertainties

## 2.1 Repository documentation authority is consolidated under `docs/tas/`

The target repository authority layout is:

- `docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md`;
- `docs/tas/TAS_CURRENT_STATE.md`;
- `docs/tas/TAS_PRODUCT_CONSTITUTION.md`;
- `docs/tas/TAS_ROADMAP_AND_DEFERRED.md`.

The still-valid parts of the early `docs/PROJECT_BRIEF.md` have been integrated into the Constitution and Roadmap; the obsolete source file is removed to avoid a second route map.
The former `docs/engineering/REFACTOR_STATUS.md` is no longer part of the working tree; current authority lives under `docs/tas/`, and historical versions remain available through Git commits and tags.
`CHANGELOG.md` remains formal release history rather than current-state authority.

Project reference files（World / External / Wiki 等）只作 reference / sample 使用，不是当前代码、产品状态或 Roadmap Authority。Repository-side startup 由 `AGENTS.md` 与 `docs/tas/README.md` 路由，不依赖 GPT Project prompt 或 startup 文件；仓库不维护第二份动态项目状态。

## 2.2 P1 is complete and accepted by Owner

The Owner approved one continuous stage containing:

- P1A — authoritative Character Panel — completed / Owner accepted;
- P1B — Check reveal before Narrative — completed / Owner accepted;
- P1C — Safety / Content Rating connected to real generation paths — completed / Owner accepted.

P1A、P1B 与 P1C 均已完成独立实现，并已获 Owner 接受。当前保持 Owner Checkpoint，不自动选择 Combat、NPC Turns 或其他后续阶段。

## 2.3 Combat and NPC consequences remain intentionally incomplete

Formal Damage, zero-health handling, dying, Death and NPC formal turns are not part of P1A/B/C.
Narrative prose still cannot create these permanent consequences by itself.

## 2.4 Old saves are not automatically identity-merged

Historical saves that already contain duplicate generated Actors remain playable.
They must not be silently rewritten without a separate Owner decision.

## 2.5 Story Threads and Scene Events remain incomplete systems

- `canon.unresolvedThreads` lacks a complete authoritative open/update/resolve lifecycle;
- `scene.unresolvedEventIds` remains an interface slot for a future Event Runtime.

---

# 3. Completed approved direction

## P1 — Character Panel + Check Reveal + Safety / Content Rating

This approved continuous stage is complete through three independently reviewable implementation commits.

### P1A — Authoritative Character Panel

Use only Session v2 authoritative player data.

Player-facing structure:

- Overview
- Stats
- Inventory
  - Items
  - Equipment
- Skills
- Traits
- Abilities

Missing data remains missing; explicit zero remains visible; Equipment remains a projection of Inventory through `{stackId, slotId|null, equippedAt}`.

### P1B — Check reveal before Narrative

Required order:

`Player action → resolved Check reveal → Narrative → Settlement`

The UI reads already-resolved `checkResults`; it does not guess, reroll or recompute Checks.
Settlement must not duplicate the same Check.

### P1C — Safety / Content Rating

Frozen enum:

- `everyone`
- `teen`
- `mature`
- `unrated`

Rules:

- World may provide a hidden structured recommendation;
- the recommendation is not shown or asked during setup;
- an explicit Player application default overrides the World recommendation;
- the current Session stores the effective value and may be changed independently;
- the value must reach Opening and ordinary Turn Narrative generation;
- Content Rating governs presentation, not permanent Game State authority.

Do not include in P1:

- Combat Damage;
- zero-health/dying implementation;
- unconscious/incapacitated mechanics;
- Death;
- NPC formal turns;
- Narrative Retry;
- Party;
- Event / Trigger Runtime;
- version or release work.

---

# 4. Latest Owner execution decisions

## 4.0 Active decision register

| ID | Decision | Status | Supersedes | Confirmed at | Evidence |
| --- | --- | --- | --- | --- | --- |
| DEC-001 | 动态文档权威统一到 `docs/tas/` | active | 旧 Project Brief / Refactor Status 动态入口 | 2026-08-02 | Owner confirmation；`2435e53` |
| DEC-002 | 常规完成后默认 push | active | 旧的逐次询问 push 习惯 | 2026-08-02 | Owner confirmation |
| DEC-003 | P1A/B/C 按批准顺序连续执行 | completed | 子阶段间重复 checkpoint | 2026-08-02 | Owner confirmation；`c4ffd83`、`de0b870`、`03ec820` |
| DEC-004 | Safety 使用四档 enum，World recommendation 保持隐藏 | active | 其他分级或 setup 确认方案 | 2026-08-02 | Owner confirmation |
| DEC-005 | zero-health 进入短暂 dying；昏迷、失能与死亡保持独立正式语义 | deferred-frozen | HP 归零自动昏迷或立即死亡 | 2026-08-02 | Owner confirmation；`docs/tas/TAS_PRODUCT_CONSTITUTION.md` |
| DEC-006 | Player Character Panel 固定五标签；Stats 为默认总览；Inventory 内部使用 Inventory / Equipped 子页 | active | 六标签与 Player Overview 设计 | 2026-08-02 | Owner acceptance, 2026-08-03；`0c9bc75` |
| DEC-007 | [历史表述] 已冻结实现默认优先 Luna，曾把 Model 与 reasoning 混写为 Luna + Max / XHigh；Sol 仅用于无法提前冻结的高风险核心工作 | superseded | 旧的 cross-runtime integration 默认 Sol Medium 偏好 | 2026-08-03 | Owner confirmation, 2026-08-03 |
| DEC-009 | Model 与 reasoning 分离；Max / XHigh / High 属于 reasoning；主 Codex run 的 model / reasoning 是 ChatGPT ↔ Owner 协调层建议，不是执行任务完成条件 | active | DEC-007 的混合 model / reasoning 表述 | 2026-08-11 | Owner confirmation；`6a47f63` 后文档同步 |

These decisions override older execution preferences in repository history.

## 4.1 Documentation authority split

Changing project authority lives only under `docs/tas/`:

- `docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md`
- `docs/tas/TAS_CURRENT_STATE.md`
- `docs/tas/TAS_PRODUCT_CONSTITUTION.md`
- `docs/tas/TAS_ROADMAP_AND_DEFERRED.md`

Codex may update these according to their maintenance rules as the project advances.

External Project reference files may retain World / External / Wiki samples, but they do not maintain current-state or Roadmap authority. Current project authority remains under `docs/tas/`.

## 4.2 Default push behavior

Normal completed changes are pushed by default after diff, tests and worktree checks.

Codex stops before push only when the current commit itself is unsafe or unsuitable for the remote branch.
Ordinary bugs and bounded gaps may be repaired with later small pushed commits.

## 4.3 Prompt language

Product discussion, Codex tasks and reports default to Chinese for higher information density, lower Token use and clearer semantics.
Code identifiers, commands, paths, tests, schema values and commit messages keep their original English forms.

## 4.4 Subagents

There is no fixed maximum subagent count.

Main agent responsibility:

- obtain live repository facts;
- trace the real call chain;
- freeze product semantics, authority contract, interfaces and file ownership;
- own shared schema, Reducer, transaction, permanent authority and core integration;
- review actual subagent diffs and tests.

Luna/Terra primarily implement already frozen, precise, local and mechanically verifiable slices.
Read-only investigation subagents are an exception, used only when one independent unknown materially blocks the main agent.

## 4.5 Browser and Owner environment

Codex must not connect to, control or read the Owner's active browser, desktop, accounts or current game Session.
Browser automation is limited to an existing isolated repository test environment when genuinely required.
Final visual and experiential acceptance belongs to the Owner.

## 4.6 Prompt generation

Do not automatically generate a Codex task in a fresh conversation.
Discuss first and generate a task only after the Owner explicitly chooses to proceed.

Long Prompt formatting must not use nested triple-backtick fences that split the task. Prefer a standalone `.md`/`.txt` file or an outer four-backtick fence.

## 4.7 Safety / Content Rating

The exact player-facing enum is frozen:

- `everyone`
- `teen`
- `mature`
- `unrated`

World recommendation is internal and hidden.
The Player is not asked to confirm the recommendation during setup.
An explicit Player application default wins over the World recommendation; the Session then owns its current value.

All ratings preserve adult/capacity/current-consent and Player-agency boundaries.
A Check cannot create sexual consent, and Narrative cannot use a rating to create permanent StateOps.

## 4.8 Future zero-health semantics

- `unconscious` and `incapacitated` are independent formal Statuses;
- neither is automatically derived from health reaching zero;
- zero health enters a temporary dying state, not immediate unconsciousness or Death;
- if untreated, formal Rules determine Death timing from injury, treatment and context, normally within no more than two subsequent Turns;
- Narrative prose alone cannot commit Death.

---

# 5. Codex execution profile

Current model, reasoning, Subagent, Push and test policy lives only in:

`docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md`

Do not duplicate the full model matrix here. This file records current product state and only summarizes newly changed Owner decisions.

---

# 6. Frozen product foundations

Read `docs/tas/TAS_PRODUCT_CONSTITUTION.md` for complete product semantics and `docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md` for current execution policy.

Especially:

- Player input is intent, not accomplished fact.
- Rules bound consequences; they do not erase safe performance.
- Narrative beats are not authoritative Actions.
- permanent state authority belongs to Rules + Reducer.
- Settlement derives only from actual Reducer `appliedOps`.
- Narrative prose does not upgrade itself into hard state.
- Scene membership is not Actor physical Location.
- dialogue identity comes from structured Actor binding, not prose name inference.
- usable prose + diagnostics beats repair for ordinary quality issues.
- fallback is for genuine provider/process/empty/Fatal failure.
- Equipment remains `{stackId, slotId|null, equippedAt}` and equipped items remain in Inventory.
- Narrative Retry means Narrative regeneration only, not Turn re-execution.

---

# 7. Historical deferred directions

The following list preserves older design checkpoints; consult the Wave 3 section and the roadmap's active deferred sections before treating an item as current:

- Narrative Retry;
- Story Threads;
- Local Map follow-up;
- Party;
- Compound Actions;
- deeper persistent/ephemeral Scene and NPC state;
- provider expansion;
- release/version/main merge.

P1A Character Panel, P1B Check reveal, P1C Safety and P2 Combat Damage / consequences are completed. Further product work awaits Owner selection.

Use `docs/tas/TAS_ROADMAP_AND_DEFERRED.md` for design memory.

---

# 8. New conversation startup protocol

Repository-side startup follows `AGENTS.md` and `docs/tas/README.md`; those entries route the required authority documents and live Git / GitHub inspection. Do not depend on a GPT Project prompt or startup file, and do not copy a second repository-side reading order here.

Then tell the Owner, in product language:

- current phase;
- recently completed work;
- what players gained;
- current biggest problem / uncertainty;
- reasonable next directions;
- technical recommendation and why.

Do not automatically select or start the next stage.

# 9. Maintenance rule

阶段收口时，在最终 docs commit 前更新本文件，并只记录已经完成验证的 implementation baseline。若实现已经先行 push，允许随后单独提交并 push 文档；不得为了记录 docs commit 自身再创建后续提交。

Do not copy unverified reports or maintain current-state data in external Project reference files.
> Archive notice (2026-08-22): preserved from the active authority snapshot for historical reference. This file does not define current project state; use `docs/tas/TAS_CURRENT_STATE.md`.
