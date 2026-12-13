# TAS_PRODUCT_CONSTITUTION.md

> Document role: durable product and Authority principles.
> Fixed path: `docs/tas/TAS_PRODUCT_CONSTITUTION.md`. Modify it only when the Owner explicitly changes long-term product semantics; ordinary implementation progress belongs in `docs/tas/TAS_CURRENT_STATE.md` and `docs/tas/TAS_ROADMAP_AND_DEFERRED.md`.

This document records product and technical semantics that have already been discussed and should not be casually rediscovered or reversed.

Current code determines what the game can actually do today. Owner-confirmed product principles determine the future target; implementation limits do not override them.

---

# 1. Product North Star

## AI DM First

**Owner 确认：2026-11-02。** AI 作为游戏的 DM，是 TAS 最高优先级的产品与架构取舍原则，优先于本文旧的 Programmatic GM / Rules 主导方向及其他项目设计和提案。这是项目产品语义的优先级。目标是让玩家自由表达行动，在有小说阅读吸引力的冒险中获得游戏快乐、沉浸感，以及可信的人物和因果。

每回合的职责目标是：玩家表达行动；AI DM 按需要查阅或获取当前世界、角色、物品、资源、任务以及相关历史与记忆；理解意图和局势，安排合理有趣的反应与发展，并在确有需要时使用系统计算或掷骰工具；向系统发出本回合世界变化的指令；系统落实、保存并返回实际结果；叙事与日志与实际结果一致。AI 须能获取相关事实，不应被锁定在程序预选的固定剧情结果里，也无须每回合将整库放进上下文。普通节奏允许自然发展，不强加每回合事件或定型行动类别。

DM 是游戏层职责，可以由既有能力合作承担；Narrator 可继续作为表现角色。这一循环不冻结模型数量、请求次数、实现阶段顺序或 API。AI 负责情节、人物反应、任务走向、内容创作和情境裁定；系统提供可查询的事实与记忆、机制工具、数据落地、持久化和实际结果回传。程序校验聚焦输入格式、身份引用、必要的数据一致性和实际执行能力；合理玩法不因未预设分支、缺少模板或固定终点而被机械否定。无需为此新增层层评估、审批或日志框架。

既定世界事实、已经发生的历史和玩家自主决定须受尊重。玩家表达的是企图；DM 依据局势判定实际结果，玩家所要求的结果不直接成为成功事实。重要后果应一致、可保存，并避免重复执行；DM 的决策职责与系统落实和保存结果的职责各自清楚。

AI 可依世界观、委托人和剧情创作缺失的奖励物品。模板可以复用，但不是创作前提；创作后应稳定保存，使后续身份、描述和效果连续。普通描述充分使用自然语言，只有程序确需执行或查询的属性才需结构化。机制能力缺口与内容缺失应分开判断；当前只能发放已有模板奖励是实现限制，不是永久设计规则。具体生成契约留待实现任务设计。

任务目标、路线和结局可随玩家行为变化；完成也可以表示故事线以另一结局收束。日志如实记录最初约定、实际行动、转折与结局，不自动勾完旧目标、不篡改历史承诺，也不因改变路线自动判失败。

正常领奖、谈判或威胁索取两件、抢劫等行为，由 AI 按实际情况决定后果，系统记录实际取得；原约定与实际结果分开，已经拿到的同一物品不会再由奖励流程凭空重复领取。无需为此建立庞大报酬账本或逐一分类所有行为。

结构化粒度由游戏需要决定。政治变化、社会反应和约定等许多事实可以先保存为文字供 DM 读取，无须为每个剧情分支或国家制度建立系统。工程取舍衡量是否帮助 DM 理解事实、落实后果并让玩家流畅游玩。

**方向已确认，尚未完成实现。** 以下有关 Rules、Resolver、Narrator 和 Reducer 的现有管线及权属描述记录当前实现或过渡约束；与本节冲突时按本节迁移，具体契约由后续实现任务确定。现有代码事实不会因本文变更而改变。

TAS should let a player express an action naturally, understand what they mean, adjudicate what the world actually permits, and turn that result into an engaging scene.

### 防剧透任务呈现

Owner 已确认任务呈现方向；指南第 5 部分已完成首个正式实现，覆盖边界见[实施记录](../design/TAS_AI_DM_FIRST_PHASE5_EXECUTION.md)。任务起初向玩家展示一段概略描述和一条正在进行中的步骤；概略描述记下最初缘由或约定，任务完成后保持不变，不依据后来结局倒写。已有的任务提供与玩家接受语义继续有效。

随着玩家行动和真实进展，DM 根据当前情境及玩家已知信息决定任务如何发展，并形成后续步骤和名称。未发现的任务或步骤的数量、标题及其暗示不应提前泄露尚未发现的真相。当前步骤可依据实际发展完成、被替换或放弃；保留已发生的经历，未达成的旧目标不强行勾完。界面默认突出当前一步，底层仍可存在多种可行方法和并行世界事实；多目标的具体呈现留待设计。

任务完成后，玩家可点击任务详情，阅读一篇不太长的任务小日记：概括原约定、重要行动与转折、实际结果，以玩家在世界内的经历和认知书写；必要因果可以多用一点笔墨，不规定僵硬字数，也不照抄逐回合流水账。不得透露玩家未知的秘密、编造玩家动机，或使用“分支”“故事线进入新结局”等设计分析词。已有原始历史与重要事实仍需可供 DM 查询，精简日记不能替代长期记忆。进行中是否展示已发生经历留待具体设计；防剧透是任务呈现方向，不预设需要新增设置开关。

### Owner 设计示例：任务随行动形成不同结局

以下是对 Owner 简略虚构例子的展开，用来说明路线如何随行动变化，以及任务日志如何保留真实历史和表达结局。地方代表、过渡过程等细节是说明性创作，并非 Owner 原话或既有世界事实。这是为解释因果而展开的示例；完成任务后面向玩家的详情按[防剧透任务呈现](#防剧透任务呈现)写成不太长的小日记，不以本例篇幅作为默认格式，也不用本例建立固定分支表。

共同起点是：地方代表请求玩家帮助推翻独裁统治，让人民重获自由，玩家接受委托。玩家逐渐削弱独裁者的势力并最终打败独裁者，之后可以根据实际决定走向不同结局。

**路线 A：解放人民并建立民主国家。** 以下是一种可能的任务日志：

> 地方代表向我们讲述了独裁统治下人民失去自由的处境，请求我们帮助推翻独裁者。我们答应了他们，希望让这个国家的人民重新掌握自己的生活。
>
> 我们一路争取支持，削弱独裁者的控制，最终打败了独裁者。他的统治结束了，但国家仍需要有人维持秩序、帮助各地恢复治理。
>
> 我们帮助地方和公民代表重新组织公共事务，让人民参与决定国家的未来。代表们商议新的治理方式，并建立对领导者权力的约束。
>
> 人民选举我们成为新的领袖。国家进入民主治理，人民获得了解放；当初对他们作出的承诺得到了履行。

**路线 B：奴役人民并成为新的独裁者。** 以下是玩家明确作出不同决定后，一种可能的任务日志：

> 地方代表曾请求我们推翻独裁统治、解放这个国家的人民，我们答应了他们。为了实现这项委托，我们逐渐削弱独裁者的势力，最终打败了他。
>
> 独裁者倒台后，权力出现了空缺。地方代表期待恢复自由和共同治理，而我们面临如何处理军队与控制权的选择。
>
> 我们明确决定保留军队和控制权，并下令压制反对、奴役人民。这个决定违背了当初解放人民的承诺；原有统治者虽然被推翻，人民却没有得到我们曾答应的自由。
>
> 我们巩固了自己的统治，成为这个国家新的独裁者。曾经请求我们带来自由的人们，如今必须服从我们的命令。

这两条路线都可以完成任务；完成表示这条故事线形成了可辨认的结局，原承诺是否履行由日志如实表达。两种结局的奖励与 NPC 反应应依据实际情境决定，不能自动套用同一结果。

最初的约定是历史，后续改变目标不会重写先前事实。任务经历记录玩家已经作出的决定、关键因果和后果，未达成旧目标不因任务结束被机械勾完。完成后的可点击详情以简短小日记概括实际经历，重要转折可按需要交代因果；字数、逐回合更新频率与具体 AI 调用方式不作僵硬规定。玩家可见的文字从角色在世界内的经历和认知出发，不编造玩家动机；“故事线”“分支”“结局”等设计分析用语留在设计说明中，不写入角色日志。

日志记录已经发生或确立的内容；更详细的文字不会自动创造政治状态或未发生的事实，系统记录与叙事应保持一致。

## Owner product direction（2026-10-19，2026-10-20 记录）

TAS 的目标是更有沉浸感、因果与人物可信、类似 NovelAI 阅读吸引力的文字冒险小游戏。游戏快乐、愿意继续阅读与行动，是工程取舍的首要体验依据。External 提供过启发，产品方向由 TAS 自己的体验目标决定。

- 严谨首先服务重要约定、人物身份、伤势、选择与后果的连续性。结构化粒度按实际机制需要决定，日常互动、气氛、神态和可逆细节保留叙事弹性。
- 有风险、有悬念、改变处境的尝试值得裁定；普通表达和顺理成章的行为应流畅进入场景。持续增加的等待、打断、解释成本和人物迟钝，是重新审视方案的具体信号。
- 技术协作者应说明复杂度是否值得，并主动指出它与游玩节奏的冲突。Owner 的体验认识可以随实际游玩变化，已有设计可以据此简化或替换。
- 战斗升级保持回合制；Owner 已确认玩家控制自己的角色，同伴和敌人由 DM 按性格与局势行动。当前网页已接持久有序遭遇和独立 Narrator／人物展示；具体 AP、先攻扩展、格子及引擎尚未冻结，见 [战斗构思](../design/TAS_NARRATIVE_COMBAT_CONCEPT.md)。
- 本地资料、可靠保存、重要后果的一致性、语言与阅读体验继续有价值。评价它们时以实际游玩帮助为依据。
- 现有 Authority / Reducer 边界仍为当前实现契约；上述方向没有自动更改数值、状态、时间单位或玩家重大决定的权属。需要调整具体契约时，在对应实现任务中明确。

详细背景与未来期望保存在战斗构思 §1；本文维护长期原则。

Current implementation flow (transition toward AI DM First):

`Intent → DM queries / decision → shared execution and candidate feedback → Narrative → archive preparation → atomic persistence / apply → presentation`

普通 V2 冒险使用上述链；开场和明确系统命令保留各自来源与确定性路径。当前遭遇一次输入最多推进一轮，完整轮或结束收束推进一次机械 turn；部分轮暂不推进。世界分钟独立累计，冷却、状态和濒死仍使用机械 turn。

## Programmatic GM Runtime（当前实现／过渡约束）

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

## Narrator（当前实现／过渡约束）

**2026-12-13 确定的目标分工**　高级 GM 按需查阅事实，理解玩家意图、人物认知和动机，安排本轮实际情节。程序落实变化，写作者得到和这一段有关的可感知结果、人物反应、停点与近期连续原文。Narrator 保留措辞、节奏和不改变事实的细节空间。普通写作模型不能替 GM 决定重要情节。查询用的完整资料、未揭露的秘密与开发评审清单各有用途，不默认转发给写作者。

两种职责独立组织输入，模型数量、请求次数与接口待定。下方英文保留旧运行契约的背景，其中程序主导裁定的表述受上文 AI DM First 修订。具体取舍见[讨论经过](../design/TAS_GM_NARRATOR_HANDOFF.md)，落地程度看[当前状态](TAS_CURRENT_STATE.md)。

Narrator is the core player-facing creative step. A normal narrative-only Turn ideally needs one Narrator call after the Runtime has resolved the available authority; it receives the resolved understanding and turns the Turn into a scene.

It does not reroll, re-adjudicate or create permanent authority.

The Runtime compiles a deterministic Prompt Envelope for Narrator calls. The model sees the effective current Task policy, bounded hard scene facts, Player Intent, one soft continuity capsule, the fixed Resolved Result, explicit Authority Boundary and output contract; the complete internal NarrativeBrief and registry/source diagnostics remain Runtime-only. Prompt-size diagnostics are numeric and observational, while the full NarrativeDraft validator continues to protect the output boundary.

The Runtime contract is:

> Programmatic orchestration establishes what can happen; optional assessment resolves only what deterministic rules cannot; Narrator makes that authorized result worth playing.

## Stable product and repository boundaries

The pipeline and authority statements below describe the current implementation where they conflict with AI DM First; they are to migrate toward that principle.

The still-valid long-term principles from the former `docs/PROJECT_BRIEF.md` are consolidated here:

- TAS is local-first: player saves, imported world packages, checkpoints and project records remain under the player's control. Local-first does not require every AI provider to run locally; external model access cannot become permanent Game State authority.
- Every world uses the same GM / Rules / Narrator / Reducer pipeline. A World package provides data, instructions, entities and relationships; it does not register world-specific Runtime branches or executable behavior.
- `Narrator` is the player-facing AI identity. Action Assessment / Fast GM and Programmatic GM Runtime are internal implementation responsibilities, not additional visible characters.
- Important permanent facts must remain traceable to formal world sources, Player/Owner decisions, approved StateOps and Reducer transactions rather than free prose alone.
- The game repository does not treat imported World packages as source-controlled product code. Original External exports remain read-only research/import inputs.
- Current UI acceptance targets desktop landscape use. Mobile and extreme aspect-ratio adaptation remain deferred product work rather than implicit requirements for every UI change.

---

# 2. The two halves of Player Intent

The intent-versus-result principle remains; the Rules / Resolver allocation below describes the current implementation and transitions toward AI DM First.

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

This section describes the current implementation and transition constraints, including persistence and actual applied results. Future allocation of adjudication follows AI DM First.

Permanent state flow:

`Intent → authority/prerequisite check → optional Assessment/Check → approved result → Narrative → Reducer atomic commit`

Here Narrative means generation and acceptance of a usable candidate. The accepted Turn is atomically persisted and applied before Check reveal, story playback and Settlement presentation. The controller remains busy during playback. Presentation retry replays the committed result without repeating commit; save retry persists the original candidate before playback. Narrative Retry below remains regeneration of the latest committed Turn.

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

2026-10-19/20 补充：逆向资料按实际问题使用，保留原研究日期、推断与 Unknown。全量复现不作为继续开发的前提；只有核心理解大范围失效、实际输入普遍不兼容或目标明确变为严格复现时，再评估研究范围。

Owner 明确不为 Creator API 支付额外高费用订阅。研究可使用已有世界包、存档证据与公开文档；公开文档不等于账号可用，也不构成私有运行算法的证据。[本轮调查记录](../external-reference/research-snapshots/2026-10-19/EXTERNAL_UPDATE_REVIEW.md) 保留来源与能力边界。

---

