# TAS AI DM First 后续实施指南

> 编写与审查：2026-11-02。本指南整合本轮工作区审查，供后续实施者接手。Owner 已确认产品方向；工作包、顺序、字段与示意接口属于建议，保存本文不等于启动实现或批准引擎、版本和发布变更。
>
> 原审查阶段动态检查只有两个隔离 probe；后续实施与回归见 5.1 实施记录。原审查 probe 为：文件安装与恢复双失败、NPC 能力仅增普通描述后的攻击差异。其余结论来自静态源码、契约与测试源码；没有运行真实游戏、真实模型、浏览器、全量测试或体验验收。既有历史测试结果保留原有范围。

## 目录

1. [结论与阅读顺序](#1-结论与阅读顺序)
2. [系统覆盖与当前状态](#2-系统覆盖与当前状态)
3. [目标回合：决策、执行、保存与表现](#3-目标回合决策执行保存与表现)
4. [事实分层、查询与长期记忆](#4-事实分层查询与长期记忆)
5. [分模块工作包](#5-分模块工作包)
6. [实施依赖与阶段](#6-实施依赖与阶段)
7. [旧存档、恢复与兼容](#7-旧存档恢复与兼容)
8. [具体游戏验收场景](#8-具体游戏验收场景)
9. [待决取舍与推荐](#9-待决取舍与推荐)

## 1. 结论与阅读顺序

[Product Constitution 的 AI DM First](../tas/TAS_PRODUCT_CONSTITUTION.md#ai-dm-first) 是已确认的最高方向。玩家自然表达行动，AI DM 依据局势按需获取世界、人物、物件、任务和相关历史，判断意图、安排合理而有趣的反应与发展；需要时调用计算、规则与骰子，提出世界变化；执行与保存职责落实变化并返回实际结果，叙事和日志与之保持一致。AI 本身也是游戏系统的一部分，下文用 DM 决策、机制执行、状态保存和表现描述不同职责。

游戏快乐、阅读吸引力、人物可信与沉浸优先。玩家输入表达企图，玩家重大决定由玩家作出；世界已确立的事实、真实历史、身份、资源和重要后果需要持续可靠。普通神态和细节可以让模型理解，重要的约定、人物认知和世界变化需要外部文字事实或可查询历史，精确数值、身份和物权由程序执行。跨请求连续性不能假设模型自己记得。

建议顺序：

1. 独立修复已确认的接线和可靠性问题。
2. 选择一段普通冒险，接通 DM 按需查事实、情境裁定、调用执行与结果叙事，同时承接关键文字事实与长期历史。
3. 沿同一链贯通灵活任务、动态物品与奖励，保证实际取得和原约定可区分。
4. NPC 连续性、社交、成长、旅行与世界变化依真实玩法需要穿插补齐。
5. 在现有网页做一场完整回合制遭遇，接回现有角色、资源、事务与保存；界面及源码按修改职责渐进整理。战斗不以前述全部扩展完成为前置。

先读第 2–4 节明确当前能力和目标，再选择第 5 节相关工作包；实施排序与旧存档分别看第 6–7 节。第 8 节是未来按实际改动选取的游戏验收场景，第 9 节记录尚未冻结的取舍和推荐。详细调用链、行号和反例按领域阅读：

- [AI 主持、上下文、记忆与叙事](ai-dm-first-review/AI_AND_NARRATIVE_AUDIT.md)。
- [世界、任务、物品、人物与旅行](ai-dm-first-review/WORLD_QUESTS_AND_ITEMS_AUDIT.md)。
- [战斗、机制、状态与事务](ai-dm-first-review/COMBAT_AND_STATE_AUDIT.md)。
- [应用、世界资料与持久化](ai-dm-first-review/APPLICATION_AND_STORAGE_AUDIT.md)。
- [回合制叙事战斗构思](TAS_NARRATIVE_COMBAT_CONCEPT.md)保留 Owner 想法与候选方案；具体规则和引擎仍未冻结。
- [当前状态](../tas/TAS_CURRENT_STATE.md)、[路线](../tas/TAS_ROADMAP_AND_DEFERRED.md)、[Repair 台账](../tas/TAS_REPAIR_EXECUTION_PLAN.md)分别记录现状、建议优先级与历史修复证据。

领域附录使用 SDL 的结构化检索定位；个别源码窗口降级且精确文件读取受限时，以已定位文件的有界原生窗口补齐。未刷新索引。源码以后发生变化时以当前实现和对应任务证据为准。

## 2. 系统覆盖与当前状态

状态用语：**已有且无缺陷证据** 指所列子范围有生产路径，本轮没有发现该范围的具体缺陷；**已有缺陷** 指触发条件和源码依据明确，动态与静态结论分别标示；**部分实现** 指已有能力与目标之间仍有接缝；**当前契约未覆盖／未实现** 只针对核实的特定能力；**证据不足** 表示尚不能判断，不能据此宣称整体不存在。

| 系统与能力 | 状态 | 当前证据与接续工作包 |
| --- | --- | --- |
| 玩家自然输入、对白快路与意图解释 | 已有且无缺陷证据，范围有界 | classifyTurnActionV2、Assessment、对白 fast path 存在；DM 主导完整裁定仍是迁移，见 5.2 |
| DM 读事实、决定后果、发出可执行变化并读结果 | 部分实现 | 现有 Assessment 偏解释，Resolver 预选结果，Narrator 表现 fixedResolution；按需查询与决策执行闭环需接通，见 5.2 |
| WorldPackage 实体、关联、lore/prompt 和 GM/public 投影 | 已有且无缺陷证据；DM 接线部分实现 | 索引与实体 route 可复用；完整内容进入当前 prompt 或 DM 查询循环均不能据此推断，见 5.2、5.11 |
| 当前场景、人物身份、角色/资源与 Canon fact | 已有且无缺陷证据；通用 DM 文字事实生产部分实现 | 当前 scene/Actor、fact.assert/retract 和受控状态可复用，见 5.3、5.6 |
| 长期正文与摘要 | 部分实现，有连续性风险 | R09 将当前保留 records 投影；正式提交仍 slice(-80)，召回只查保留记录；摘要生产及 archive 接续未找到，见 5.3 |
| triggerGuidance 正式消息投影 | 5.1 已独立修复，正式消息定向回归通过 | narrativeBriefPayload 透传，沿既有 compiler 有界投影；见 5.1 实施记录 |
| 配置与取消 | 传输及 Narrator 取消分流已有；回合配置一致性仍有接缝 | 取消拒绝并返回 request-cancelled，保留服务失败 fallback；整回合配置快照仍待 5.2 |
| 任务身份、offer/accept/track 与有界生命周期 | 已有且无缺陷证据 | 已解析 initialQuestTemplateIds 创建 offered Quest；玩家需接受，见 5.4 |
| 任务终结与实际目标 | 已有行为与已确认新语义冲突 | terminal planner 自动完成剩余旧步骤；动态经过和 outcome 更新契约未覆盖，见 5.4 |
| 防剧透任务呈现 | 现有 Quest UI 部分实现；新方向尚未完成 | 玩家先看概略描述与一条当前步骤，DM 随进展命名后续步骤，完成后点击查看小日记；见 5.4 |
| 完整明确模板奖励 | 已有且无缺陷证据 | 可与任务完成同批到账；缺模板/选择/数量会 pending，现无后续领取入口，见 5.4–5.5 |
| 现场普通物件、玩家库存及 NPC→玩家受控物件 | 已有且无缺陷证据，范围有界 | softProps 简略身份和首次取得、inventory/equipment、controlled-item.transfer 均有实际消费者；动态同回合创作及完整物权流转仍部分实现，见 5.5 |
| 资源消耗品与普通工具 | 资源效果消耗已有；一般非消耗使用部分实现 | App 构造 resource itemRules 且固定消费一件，钥匙、绳子等需新接缝，见 5.5 |
| NPC 身份、存在、位置、关系与 Party | 已有且无缺陷证据，范围有界 | 稳定 Actor、关系三维、join/leave 和符合条件的同行已落地；知识、动机及异地行为的完整持续闭环为部分实现，见 5.6–5.7 |
| 地图、旅行、时间与异地世界 | 部分实现 | 地点/区域旅行与一次同地点邻区异地移动已有；time.advance 只记事件，未发现累计世界 clock；动态地点 V2 生产链证据不足，见 5.7 |
| Trigger 与 Narrative Event | 部分实现；受阻子效果丢失问题已独立修复 | Event 先检查 blocksOwnerCommit，受阻保留 active；暂存写入不污染后续 owner，见 5.1、5.4 |
| 角色成长 | 数据保存展示已有；当前正式变更契约未覆盖 XP/升级/学习 | 既有任务 progression 不等于角色升级；按真实成长玩法补窄命令，见 5.8 |
| 资源、费用、伤害、状态、死亡和原子执行 | 多项已有且无缺陷证据；效果范围部分实现 | R01/R03、lifecycle、mortality、Reducer/Atomic Guard、去重与重试有既有资产；任意效果和所有 requirements 不可概括为已覆盖，见 5.9 |
| NPC 带描述能力费用识别 | 5.1 已独立修复，隔离模型回归通过 | World Agency 同次识别并进入共享 Resolver；固定/情境费用、确认无费及来源失效已有定向证据；真实模型识别质量未验 |
| 持续回合制战斗 | 部分实现 | F17 是单 NPC 对玩家的机会机制；完整遭遇、多方轮次、撤退和结束闭环当前未实现，见 5.9 |
| 对话、角色面板、日志与 Settlement | 部分实现 | 单对话框已有模式、身份、队列；R12 面板刷新已修；日志有玩家术语问题及一段死分支，见 5.10 |
| 翻译、图标、创角与本地服务 | 已有且无缺陷证据，范围有界 | 分语言词典、原文、图标持久化、预设创角、本地 bridge 已有；更广翻译质量和 AI 创角未验／未完成，见 5.11 |
| 浏览器回合保存与文件 checkpoint | 两条路径已有；文件双失败丢副本问题已独立修复 | 恢复失败保留旧副本并报告错误与路径，隔离磁盘回归通过；见 5.1、5.12 |
| 发布和源码加载 | 已有且无缺陷证据 | release 白名单与浏览器 global 链有生产依赖；按实际功能渐进拆分，见 5.11 |

这些类别描述本轮证据，不把“当前没有发现某生产路径”扩大成对所有世界或所有玩法的结论。

## 3. 目标回合：决策、执行、保存与表现

下图是职责流向示意，箭头表示按需依赖，不规定模型数量、固定请求次数或每轮都要执行每一节点。简单对白和顺理成章的行动应保持流畅。

```mermaid
flowchart TD
    P["玩家行动与当前局势"] --> D["AI DM 理解意图、安排反应与发展"]
    D <--> Q["按需要查询世界、人物、任务、事实与旧史"]
    D <--> M["按需要调用规则、计算或掷骰"]
    D --> C["提出所需变化，执行器校验并预演候选"]
    C --> R["候选结果：可应用、受限或失败"]
    R --> D
    R --> N["依候选实际结果准备必要叙事与表现"]
    N --> S["revision 检查后持久化并应用同一候选"]
    S --> A["已提交结果与正式记录"]
    A --> V["揭晓检定、播放叙事、展示结算"]
```

### 3.1 谁决定、谁执行

- DM 理解企图，按世界和人物情况判断普通互动、风险、人物反应、任务转折和新内容；世界已有硬事实与玩家重大决定应被尊重。真正缺少玩家选择的重大节点才停下，费用与风险可通过动作提示、技能信息或自然叙事让玩家理解，普通行动不增加确认弹窗。
- 需要时，DM 查询稳定身份的当前事实、相关作者资料、任务或旧史。事实不在当前上下文与事实不存在是不同情况；查询需区分 DM 可知、人物所知与玩家可见。
- 需要计算或掷骰时，DM 决定调用和必要输入；程序处理数值、随机结果、资源、所有权、身份、时序、状态和可执行性。需要执行的变化以可追溯的领域指令进入现有 StateOps/Reducer；程序返回成功、受限或失败及具体原因。
- 日常表情、氛围、一次性闲聊保留自然叙述；持续后果另存可追溯的事实或状态。不能从台词直接猜出一次未被确认的永久变化，也不能把玩家自称成功直接变成事实。
- 无预设模板或固定动作名不应机械阻止合理内容。某机制确实无法执行时，明确返回能力缺口，DM 再根据局势选择可行后果；身份、数量和事务校验仍有效。

### 3.2 候选与正式提交分开

建议先保留现有 TurnController 的时序：准备结果并预演 candidate，生成和校验必要 presentation，revision/preflight 成功后持久化并应用，再揭晓 Check、播放正文和展示 Settlement。候选结果描述的是在该 revision 上预演出的数值与变化，尚未成为已提交世界事实；叙事可依据它准备，但保存失败时不得当作已经发生。持久化与应用成功后的 receipt 才代表正式结果；叙事和结算需与该结果一致。

若未来选择先正式 commit 再调用 AI 完成最终正文，必须单独设计模型失败时玩家如何读取已提交结果、如何恢复或重试正文、如何避免重复费用/重掷及如何保存待播放状态；这不属于本指南默认时序。无论选择哪种形式，保存重试复用原候选，正文重写不重新决定已提交的世界变化，播放重试只重播。

### 3.3 建议契约示意

以下名称只表达需要交换的含义，**不是现有 API，也不是冻结字段或强制每轮阶段** ：

```text
按需读取 → {引用, 当前事实或来源, 可见范围, 版本}
DM 提议 → {玩家企图, 所需变化, 必要机制与来源}
预演反馈 → {候选实际结果, 未能执行项及原因, candidate/revision}
正式提交 → {transaction, 已提交变化, 记录引用}
```

复合行动应保持实际先后：后一个步骤依赖前一结果时读取该结果；现有 StateOps 对整批按 kind 排序，不能假定任意跨行动顺序等价。先在选定玩法中明确 Attempt/行动边界、原子范围与 receipt，再扩展所需能力。

## 4. 事实分层、查询与长期记忆

| 信息 | 保存／使用原则 | 示例 |
| --- | --- | --- |
| 当前精确状态 | 由正式 Actor、资源、物品、任务、地点和 Reducer 状态表达；DM 按稳定 ID 查询 | 生命值、门是否已打开且需机制查询、物件持有者 |
| 重要文字事实 | 复用带来源、关联对象及有效状态的 Canon fact；需要时撤回或替代，区分谁知道什么 | 承诺、秘密、背叛、政治变化、人物的真实立场 |
| 任务经过与结果 | 保留初始概略描述及约定，引用实际行动与转折；完成详情以世界内的简短日记表达 | 曾答应解放人民，后来下令奴役，成为新统治者 |
| 原始正文／历史 | 已提交原文应有持久来源，可按 record ID 或相关对象检索；阅读上下文仍可有界 | 旧对白、线索、重要战斗经过 |
| 摘要／线索 | 为查找和压缩服务，标明来源与覆盖范围；生成失败保留原文 | 几十回合以前的情节回顾 |
| 普通场景细节 | 先由模型理解、按需写入正文；无持续后果不强制建立结构 | 神态、天气气氛、日常闲聊 |

已有 selectCanonMemory 和 facts 容器应复用；让行动理解与叙事都能获取相关事实。初始上下文包括当前处境、最近连续场景及相关任务／人物的必要事实，长史和远处世界资料按需查。排序与最终预算应保持相关性，不能先选中最相关内容、又在后续固定 slice 中优先丢掉。

持久化和上下文长度是两件事。现有 narrative.records 正式提交仍裁最近 80 条；R09 的意义是让当前保留历史完整进入投影。长局需要可持续保存原文并按需查询，推荐复用本地服务增量或分段保存；方案要覆盖写入与候选提交的一致性、检索、失败恢复、不同存档隔离和正文重写。避免把每回合完整历史同步塞回 localStorage、无限扫描或强制每轮摘要。是否需要额外索引取决于实际规模和查询成本。

## 5. 分模块工作包

本节每包的入口是当前工作区定位线索；具体文件行号随实现变化，以符号和领域附录为准。验收是后续改动的最小建议，不是本轮已运行的检查。

### 5.1 独立接线与可靠性修复

**实施进度（2026-11-02）。** Owner 后续授权按本文实施，本包已完成；以下“现状”保留修复前触发与契约依据。实现和定向证据见本节末尾，随后 5.2–5.12 的本轮实现已完成，见[第 5 部分实施记录](TAS_AI_DM_FIRST_PHASE5_EXECUTION.md)。

**现状与玩家影响。** 四处已定位问题可独立处理：文件存档在 metadata 安装失败且 state rollback 再失败时可能失去原 state 和其恢复副本；NPC 可选攻击能力带普通 description 时，NPC 请求缺 abilityCosts 而整次受阻；NarrativeBrief 的 triggerGuidance 到正式 provider 的投影遗漏；Narrative Event 完成分支忽略子效果 blocksOwnerCommit，静态控制流表明可能完成后丢掉受阻效果。前两项分别有隔离 probe，后两项为源码证据。另有取消被 Narrator catch 转 fallback 的语义接缝，尚未证明实际取消后提交。

**入口。** scripts/library-manager.mjs 的 commitSaveArtifacts/writeSaveSnapshot；src/runtime/npc-turn-planner.js 的 selectableAttackMeans、src/gm-runtime.js 的 npcAttackAssessment、rule-resolver.resolveAbilityCosts；scripts/ai-narrative-smoke.mjs 的 narrativeBriefPayload/buildMessages；trigger-runtime.compileProgressionEffects/compileStateTriggerOps；generateValidatedNarrative。

**改动与最小契约。** 文件事务仅在整个提交成功或对应恢复成功后清理旧副本，恢复失败保留路径并同时报告失败；NPC 与玩家共用来源绑定的费用识别，包括确认无费，不以描述统一免费绕过；正式消息透传有界 triggerGuidance；事件完成先处理受阻子效果，可保留可重试 owner 或明确 pending，但不得自动接受玩家尚未接受的任务。取消直接表达 cancelled，模型服务失败的 fallback 则保留既有明确语义。复用现有调用统计补 state-trigger 请求的遗漏，不引入新审批或日志框架。

**保留与清理。** 保留 R01/R03 必需费用整次阻断、来源变化失效、事务逆序恢复、trigger fired ID、R06 有界容错与现有取消传播。只清理确切的吞恢复异常、漏字段与事件分支不一致；不要放宽身份/费用校验。

**顺序。** 几项修复可独立并行；先各自固定触发输入和预期，再改生产入口及相关消费者。事件问题先以最终 Session 和下一回合复现静态路径。

**最小验证与结束条件。** 隔离存储覆盖正常提交、安装失败恢复成功、安装及恢复均失败仍留旧副本；NPC 覆盖无描述、纯描述无费、明确费用足额/不足及来源变化；正式 buildMessages 中的唯一指导抵达一次；事件含 offered quest-progress 或无效 storage 时不吞后续承接；取消不生成可提交的新结果。对应失败被消除且既有费用、恢复、触发语义保留，即结束各项独立修复。详见四份领域附录的相关章节。

#### 5.1 实施记录（2026-11-02）

- 文件事务：整体成功才清理旧副本；失败时逆序恢复，恢复失败的 rollback 文件保留。错误同时含安装失败、恢复失败和可定位路径，并经 library 的公开错误详情传给调用方。已完成恢复的文件通过 rename 自然消耗对应副本。
- NPC：在既有 World Agency 请求投影有界能力描述、原始 cost、资源及仍有效的固定绑定，同次返回 abilityCosts。沿共享 Resolver 校验、支付与保存；确认无费、固定复用、情境费用、余额不足、非法 Actor/来源及来源变更均有隔离用例。通用攻击及未覆盖的结构化机制保持原契约。
- Narrator：正式 buildMessages 透传 triggerGuidance，普通、opening 和 regeneration 都只出现一次；沿 compiler 保留 12 条、每条末尾 900 字符及既有省略号格式。
- Event：子效果受阻时保留 active 和整包完成效果，下一回合仍可评估；玩家显式接受 offered Quest 后才能承接推进。待提交 storage 写入在 owner 内暂存，避免影响同批后续 Event。
- 取消与统计：请求前、请求中、迟到结果及 regeneration 的取消均拒绝返回可接受草稿；HTTP 返回 499 / request-cancelled。普通模型失败仍按既有 fallback。state-trigger-assessment 进入已有 requests/modelAttempts、成功/失败、tokens 和 latency 统计，busy 正常释放。

定向验证命令与实际范围：

```text
node --test tests/save-artifact-recovery.test.mjs tests/npc-formal-turns.test.js tests/world-progression-event.test.js tests/narrative-prompt-compiler.test.mjs tests/ai-task-cancellation.test.mjs tests/ability-fixed-cost.test.js
node --test --test-name-pattern='State Trigger calls|World Agency bridge|Agent Platform product generation|hard fixed-resolution conflict|failed full regeneration' tests/ai-bridge.test.js
node --test --test-name-pattern='formal Narrator messages|described NPC|NPC fee crosses|NPC required fees' tests/narrative-prompt-compiler.test.mjs tests/npc-formal-turns.test.js
```

首条首轮执行 65 项，62 通过、3 失败；新增 guidance 断言随后按既有“900 字符加省略号”契约修正，第三条 4/4 通过；第二条 5/5 通过。其余已通过输入与代码未变化，结果复用。本包新增回归全部通过，仍有两项既有检查失败，未放宽原断言：

- direct-question-one-actor 的提示压缩率为 48.3%，低于既有 50% 断言；失败由本次未改的 compiler 测量与 fixture 计算，新增 triggerGuidance 透传不参与其测量值。
- sparse NPC 用例在玩家对无 health 的目标发起攻击后，预期第二个 NPC Attempt；当前前置 diegetic-blocked 分支提前返回。仅于进程内恢复本次修改前 NPC Resolver 接线的隔离对照仍复现相同失败。临时 probe 已清理。

验证使用临时磁盘、内存 Session 和注入 provider，包含实际本地 HTTP；没有调用真实模型、访问真实存档、运行浏览器或进行体验验收。SDL 完成状态确认、符号检索、有界窗口、编辑预览/应用及 runtime 验证；接口省略分支且拒绝对应源码读取时，对精确已知窗口采用有界原生读取。未刷新索引。

### 5.2 DM 主导普通冒险的完整回合

> **实施更新（2026-11-03）：** Owner 授权完成本节至 5.12 的最小工程切片，已接入正式 App／服务／GM／保存与 UI。实际完成、知情与事务契约、定向证据、保留的体验边界及 Git 快照见[第 5 部分实施记录](TAS_AI_DM_FIRST_PHASE5_EXECUTION.md)。下文各包“现状”保留本指南形成时的改造前对照，当前事实以该记录及实时代码为准。

**现状与体验。** 自然输入、Assessment、当前场景、规则执行和 Narrator 均已存在；当前正式链主要由程序选择可发生结果，Assessment 的历史视野与 Narrator 不同，作者指导和内容查询分散。玩家应能用自然方式提出行动、得到人物按处境作出的反应，并看到世界确实按结果改变；普通对话保持低等待。

**入口。** src/app.js 的 requestGmTurn、buildSessionV2TurnContext 及普通回合调度；src/gm-runtime.js 的 buildActionAdjudicationRequestV2、beginTurnV2、compileContext、stageTurnV2；scripts/ai-narrative-smoke.mjs 的正式 messages/provider；src/runtime/rule-resolver.js、state-ops.js、state-reducer.js、turn-controller.js；scripts/world-package.mjs 与 ai-bridge 现有查询。

**改动与最小契约。** 在既有 transaction 内引入 DM 决策能力：当前局面和小型可查询索引先可用；按需取实体/规则/历史；DM 决定普通反应、必要 check 和领域变化；执行器返回 candidate 的实际预演结果与失败原因，再为同一候选准备叙事。当前 API 形状、模型数及调用数待实施选择。捕获本轮非秘密 backend/model/effort、语言和模式配置，保持本轮与必要 retry 一致，并保留 provider 实际 metadata。隐藏资料按 DM/人物/玩家可知范围投影。

**保留与合并。** 保留 Actor 身份、世界来源、已有明确命令快路、检定计算、Reducer、revision、原子保存与重试；逐步将固定 action/预选结果作为可调用建议，迁移与 AI DM 职责冲突的“AI 永不决定结果”提示和重复 authority 文案。只有新结果来源稳定后才缩小相关旧 gate/validator；不要一次删除身份、结构、数值和玩家自主边界，也不把判断拆成固定多层模型审批。

**顺序。** 选一个带普通交谈、NPC 反应、一次情境风险及一项实际状态变化的小场景；先接查询与候选执行/反馈，再接现有 Narrator 和正式保存；然后根据此场景涉及的事实、任务或物件缺口同步推进 5.3–5.5，减少重复解释与多余调用。

**最小验证与结束条件。** 受控 provider 驱动普通说话、合理非预置做法、玩家声称已经成功、机制拒绝/保存失败、同轮设置变化和重试；检查实际结果、文本及调用数和等待原因。结束条件是一条完整可玩的回合链：合理行动无需预设剧情分支，结果按当前事实执行，失败不被写成成功；真实模型阅读吸引力需之后实际游玩判断。详见 [AI 附录](ai-dm-first-review/AI_AND_NARRATIVE_AUDIT.md)。

### 5.3 重要事实、长史与可查询记忆

**现状与体验。** fact.assert/retract、selectCanonMemory、旧正文召回、memorySummaries 的存储／消费已有；Assessment 当前主要看最近三个片段，Narrator 有有限旧史召回；stageTurnV2 仍将记录裁到 80，未发现自动摘要生产或已裁正文归档承接。长局中只存在旧正文的约定可能脱离当前可查询范围。

**入口。** src/runtime/context-builder.js 的 selectCanonMemory；src/gm-runtime.js 的 interpretationContext、stageTurnV2、committedInterpretationFragments；src/runtime/state-reducer.js 的 applyFact；session-v2/schema；src/session-runtime.js 的 snapshot/buildSavePayload；scripts/library-manager.mjs 的 read/writeSaveSnapshot；本地服务历史读取入口待设计。

**改动与最小契约。** 在同一候选中保存本轮实际确立的重要文字事实，至少保留内容、来源、关联身份、有效性与需要的知情范围；DM 根据引用或检索读取旧事实及原文。为提交历史建立可持续保存、record ID 查询、摘要来源和失败恢复；优先本地服务分段追加或等价方案，具体事务协议由实现任务设计。对已撤回事实、人物声称和客观已知事实作区分。

**保留与清理。** 保留 R09 当前记录完整投影、旧正文来源、当前事实与叙事记录的区别；摘要只辅助检索，不覆盖原文。合并上下文中重复的多层裁剪，保留相关性直到最终预算；不为每句正文建结构，也不靠移除 slice(-80) 将无限数据同步序列化到 localStorage。

**顺序。** 先明确候选和历史写入的一致性、重试及记录身份；接一条重要承诺的事实写入与读取；补旧史分段保存和按需检索；最后按真实上下文压力决定摘要或索引。

**最小验证与结束条件。** 第 2 条正文中的约定在超过 80 条记录、保存重开后可按引用和关联对象找到；摘要失败不丢原文，不同存档互不串史；重写正文不重复后果；有 16 条候选事实时最相关新事实能抵达正式消息。结束条件是重要事实和原文在长局中可恢复、可查询，最近上下文仍有界；历史中已经缺失的文字不凭空恢复。

### 5.4 灵活任务、事件与真实日志

**现状与体验。** 已解析的开场任务会 materialize 为 offered，现有 accept、track、status、Quest card 和明确奖励同批结算均可用；terminal planner 却会将所有未完成旧步骤标为 completed。[防剧透任务呈现](../tas/TAS_PRODUCT_CONSTITUTION.md#防剧透任务呈现)是已确认方向，尚未完成实现：玩家初始只看到概略描述和一条当前步骤，任务依真实发展更新，完成后点击详情阅读简短日记。

**入口。** src/runtime/quest-lifecycle.js 的 planQuestCommand、planQuestTerminalProgression、questProjection；trigger-runtime 的 collectStateTriggerAssessment、compileProgressionEffects、compileStateTriggerOps、questRewardCandidates/compileQuestRewards；story-start-compiler.compileStoryStart；state-reducer.applyQuest；ui-selectors 和 app.js 的 createQuestPresentationCard、renderActiveSessionJournal；schemas/runtime-v2 的 quest 更新契约。

**改动与最小契约。** 对唯一 Quest 保留最初的概略描述、缘由或约定及来源；玩家可见投影起初给出一条正在进行中的步骤，后续步骤及名称由 DM 依据实际进展和玩家已知信息形成。未发现的任务或步骤数量、标题及其他线索不能提前泄露；界面默认突出一步，不限制底层并行事实与多种方案，多目标 UI 的具体形式尚未冻结。当前步骤可依实际结果完成、替换或放弃，保留已经发生的经历；只有确实达成的旧目标才标完成。

完成后原概略描述保持不变；玩家点击任务详情查看不太长的小日记，按其世界内的认知概括原约定、重要行动与转折、实际结果，因果需要时可稍作展开。不照抄逐回合流水账，不写设计分析词，不暴露玩家未知秘密或编造玩家动机。进行中如展示已发生经历，可作为后续推荐，具体显示形式尚未冻结。

初始描述、当前步骤、已发生经历和完成日记是语义职责；优先复用现有 Quest/data、facts 与 records 及其来源引用，避免维护四份重复事实。字段名、写入/投影方式留待实施，原文和重要事实仍需供 DM 长期查询。任务 completed 表示此次冒险形成实际结果，原承诺是否履行由真实历史表达；事件/作者 trigger 可供 DM 查询与解释，实际变化经同一领域结果提交。firstQuest 的已解析 ID 继续创建 offered；针对尚未解析的自然语言来源，允许 DM 形成有来源的新 offer，接受仍由玩家决定。

**保留与清理。** 保留现有身份、明确接受、追踪、任务 UI、任务/奖励同批原子性及非重复触发；移除 terminal 自动补完旧步骤与必须按原剧情终点收束的限制。保留完整明确奖励的既有路径，不将 rewardApplied=false 一概解释为欠款。防剧透是任务呈现方向，不预设新增设置开关；玩家日记依据可知的真实经历书写。

**顺序。** 先修 Event 受阻效果承接，接 DM 任务更新与真实经历；再改任务投影，以初始描述/当前步骤、随进度形成的后续步骤和完成详情贯通，并迁移 terminal planner；随后与 5.5 的实际物件/奖励链组合。旧 completed 任务不按标题或 rewardApplied 自动重写。

**最小验证与结束条件。** 初始仅呈现概略描述和一条正在进行步骤，不泄露隐藏任务/步骤的数量、标题或未来真相；行动后步骤由 DM 按已知信息产生或替换，已发生事实保留。解放人民与奴役人民成为新统治者两种路线均可结束任务，原概略描述不变，旧步骤不虚假完成，点击详情可读不太长且符合玩家认知的小日记。验证相关事实仍可供 DM 查询；零预置步骤的任务仍可按该方向提供当前步骤，未接受 offer 保持未接受，受阻事件下一回合可承接。详见 [世界与任务附录](ai-dm-first-review/WORLD_QUESTS_AND_ITEMS_AUDIT.md)。

### 5.5 动态物件、使用、奖励与实际取得

**现状与体验。** 简略 softProps 已能以稳定 ID 和位置跨回合存在，拾取时补详情并同事务防重复；NPC controlledItems→玩家、玩家库存/装备及资源效果消耗品已有。奖励候选依赖既有模板，pending 完成后没有领取入口；玩家→NPC、现场掉落→重取等没有统一正式流转。玩家应能找到、交付、谈判或抢夺物品，获得的同一物在后续保持身份和内容。

**入口。** gm-runtime.registerNarrativeSoftProps、softPropAcquisitionRows、projectItemMetadata；trigger-runtime.questRewardCandidates/compileQuestRewards；state-reducer.applyInventoryGrant/applyControlledItemTransfer/applyEquipment；app.buildSessionV2TurnContext；rule-resolver.resolveItemUse；state-op/session-v2 schemas；tests/soft-prop-acquisition.test.mjs、quest-rewards.test.mjs、item-turn-context.test.mjs。

**改动与最小契约。** 模板作为可复用来源，缺模板时 DM 可生成名称、描述及必要机制字段并稳定保存；同一物件以稳定 object/stack 引用、必要数量、来源与当前持有者或位置衔接现场、NPC 和玩家。实际转移与原报酬约定分别记录；已抢到的独一物不从奖励再次生成，放下后可再真实拾起。已完成但未给付的约定可在后续互动时被读取，由 DM 判断交付、拒绝、替代或谈判。钥匙、绳子等可复用工具允许无库存扣除的正式后果；资源药剂继续使效果与消费同批执行。

**保留与合并。** 保留 softProps 简略实例→拾取补细节、exact quote 旧来源、controlled transfer、物品 stack 的效果绑定与已有消耗品规则。将奖励、赠与、抢夺、交易的实际取得汇到最小共享转移/发放能力；扩充现有 transfer 或新增窄领域命令择维护更少者。不能将首次取得标记永久当作物权状态，也不先建立完整经济、容器或所有魔法效果系统。

**顺序。** 先把 App 中既有资源 itemRules 编译整理到共享 runtime 上下文并保行为；补同回合发现／创建和稳定持有状态；连接已有奖励与 NPC 转移；最后按实际物件加入非消耗使用及必要可计算机制。内容创作可先于复杂机制，但不声称不支持的魔法已执行。

**最小验证与结束条件。** 缺模板护符创建后保存重开身份/描述一致；二选一报酬可因谈判或强迫取得两件，NPC 的合理反应由 DM 裁定；先抢同一护符再完成任务不重复生成；完成后再索取能读取原约定与已取得内容；放下、递交、重取保持同一物；钥匙开门不消耗，药剂正确扣一次。真正交易或尸体搜刮还需验证可达性和双方物权，不能跨地点直接转移。

### 5.6 人物、关系和同伴连续性

**现状与体验。** Actor 有稳定实例、模板、位置、presence、动机和知识字段；三维关系数值、Party join/leave 与符合条件的自动同行已有。尚未确认通用 Actor 知识/动机更新生产链，当前重要谈话可能仅留在正文。人物应记得与自己有关的承诺、秘密和经历，按实际性格与处境作出反应。

**入口。** src/runtime/session-v2.js 的 normalizeActor；gm-runtime.planAuthoritativeActors/planGeneratedActors；state-reducer.applyActor/applyParty/partyFollowOps/applyFact；relationship-runtime 的 projectInternal/projectForPlayer 与调整校验；context-builder.selectCanonMemory。

**改动与最小契约。** DM 需要时读取角色来源、现状和关联事实；对“某人知道秘密”“答应明早会面”“认为自己被背叛”等重要变化，复用 Canon fact 并关联正确 Actor、任务或地点及知情范围。实际关系数值需要时用现有 relationship.adjust；同伴留守、受困或离开时使 membership、位置与叙事一致。人物是否接受、恐惧或帮助由 DM 按情境决定，玩家陈述他人想法不直接成为事实。

**保留与合并。** 保留稳定实例、同名分人、scene presence 与物理位置区分、现有关系可见性和无隐藏自动惩罚；简单关系事实无需每次改三维数值。先复用一个事实来源，确实需要精确调度/查询才为 knowledge/currentDesire 增加窄更新，避免并行维护多份互相矛盾的最新动机。

**顺序。** 在普通冒险切片中先接一个 NPC 承诺或得知秘密；再按场景需求扩展招募、同行、留守与人物对人物后果；群体/组织变化先记录自然语言事实，只有指挥、资源或精确身份查询需要时增加结构。

**最小验证与结束条件。** 正确 NPC 得知秘密并约定会面，隔多回合及重开后仍记得；不知情者不凭空共享；同名人物与远程可联系、实体在场分开；受困同伴不会静默瞬移；拒绝委托不会固定扣分。所选场景下人物知识、位置与反应一致即可，不要求建完整社交模拟。

### 5.7 旅行、地点、时间与异地世界

**现状与体验。** 正式 V2 travel、发现与访问记录、基础同行可用；living-world 当前只为有限异地 Actor 提供同地点邻接 area 的一次 move，time.advance 追加事件但无累计 canonical clock。location overlay 容器及 legacy 编辑能力存在，V2 通用动态地点创建的完整生产链证据不足。旅途应体现距离、方式与合理后果，重要消息和人物动向可持续。

**入口。** rule-resolver.resolveTurn 的 player.move；state-reducer.applyPlayerMove/applyTime/applyActor/partyFollowOps；living-world-runtime 的 eligibleOffscreenActors、compileMoveProposal、planLivingWorld；gm-runtime.planNpcAndLivingWorld/buildWorldAgencyPlanningRequestV2；location overlay、ui-selectors/settlement-projector 的访问投影。

**改动与最小契约。** DM 查既有地点和路线，按实际方式判断抵达、途中风险与人物行动；确需新地点或道路时，以稳定引用创建最小 overlay 并进入现有地图/访问投影。异地求援、逃离、封锁等先通过相关 fact 和必要 actor.move 落地；未知消息不能直接变成玩家知识。模糊时间可存文字；需要比较截止、会面、休息或持续效果时，明确世界 clock 与现有机械 turn 的关系。

**保留与合并。** 保留当前地点、area、发现/访问及同行规则，复用可用 living-world 动作；不把现有单步约束当永久世界边界，也不因每次旅行都执行完整世界模拟。不要把现实更新时间当世界时间，或暗改现有 cooldown/status 的 turn 单位。

**顺序。** 从普通冒险真实出现的路线、队友留守或异地求援场景入手，先补事实和必要位置；需要新目的地再贯通 V2 overlay 的创建、保存与 UI；确有比较需求时再选 clock 粒度与迁移。

**最小验证与结束条件。** 有途中决定时尚未抵达目的地；同行者和留守者位置正确；新地点重载可查可显示；异地消息只给实际知情者；涉及截止的等待可比较，原有 turn 冷却不会被意外加速。所选路径可持续并可解释即结束。

### 5.8 角色成长及能力学习

**现状与体验。** level、XP、nextLevelXp 及技能/能力数据已保存和展示，已有属性/技能参与检定；当前 StateOp 和 Reducer 未覆盖运行时 XP、升级、技能学习或 trait 变更。任务函数中的 progression 处理任务/事件，不能作为角色成长闭环证据。

**入口。** src/session-runtime.js normalizeProgression；src/runtime/session-v2.js 与 schema 的 progression/traits/skills/abilities；app.js 角色卡投影；rule-resolver 的属性与技能读取；state-op.schema.json、state-ops.js、state-reducer.js 的可执行操作。

**改动与最小契约。** 以具体世界支持的一种成长玩法起步，例如向导师学习：DM 确定来源、机会和世界后果，玩家作出需要的选择；窄领域命令指定 Actor、学习内容、必要费用和来源，同批执行并回传实际结果。若采用 XP 与升级，需定义该世界的来源、阈值、选择和效果；不把统一职业树强加给所有世界。

**保留与清理。** 保留旧 progression 和 ruleEntry、既有技能计算及 UI；不根据旧 level 猜测应补发物品或重算属性，不能只靠 Narrator 一句“学会了”改变数值。无需把所有人格 trait 自动变成 buff。

**顺序。** 选择实际成长事件，核对世界规则及现有字段；增加最小执行和保存；接后续检定/能力目录与现有 UI；再依玩法决定更多经验或升级行为。此工作可与 NPC/任务切片交叉，不是首场战斗的普遍前置。

**最小验证与结束条件。** 一次有效授课后新技能重载可用并正确付费；中断或条件不足不留部分结果；同 transaction 重试不重复给予；升级存在重大属性选择时停给玩家。仅承诺所选规则已贯通。

### 5.9 回合制战斗与状态执行

**现状与体验。** 现有 F17 最多追加一个 NPC 攻击玩家，recent-conflict 提供有限机会；费用、数值伤害、状态脉冲、濒死/死亡、Reducer 原子性和恢复已有。带描述能力的 NPC 接线缺陷见 5.1。尚无持久遭遇、多方完整轮次、同伴/NPC→NPC 调度和胜败/撤退闭环。目标是让一场有明确目的的冲突自然开始、有数种合理行动、造成可信后果并回到冒险。

**入口。** npc-turn-planner.js；gm-runtime.planNpcAndLivingWorld、beginTurnV2；rule-resolver.js、resource-authority.js、ability-cooldown.js、status-lifecycle.js、mortality-planner.js；state-ops/state-reducer/atomic-guard/turn-controller；session-v2/schema；app.js 的 updateDialogue、presentPreparedTurn 和状态 UI。

**改动与最小契约。** 在现有网页先做一场玩家、同伴和一至两个敌人的完整遭遇：保存遭遇身份、参与者引用、目标、当前行动许可、轮次/必要位置和已提交 action receipt；HP、身份、背包与资源继续读现有 Actor。DM 按人物目的选择行动，程序执行合法行动、费用、状态与实际结果。分别定义一次行动、完整战斗轮、冒险 turn 与世界时间；选择明确映射，避免 NPC 越多就让死亡、毒伤和冷却无故加速。遭遇中避免 recent-conflict 额外重复追加攻击。

**保留与清理。** 保留 R01/R03 费用整次阻断、伤害及生命周期计算、R04/R12 提交与播放、R08 预演复用、事务/操作幂等、保存/播放/正文重试区别；按所需统一玩家与 NPC 的资源/能力计算来源。只迁移不适合新职责的固定预选和重复派生；先选择明确行动边界处理有序复合动作，不让 opId 排序代替时序。

**顺序。** 先修 NPC 费用接线；选场景与时钟映射；实现遭遇开始、行动许可、结束和保存恢复；接两方与同伴的最小行动，接独立 Narrator／角色展示；最后按试玩决定更多位置表现、AP、先攻、格子或引擎。玩家重大选择仍由玩家作出；不需为每名 NPC 串行生成长篇。

**最小验证与结束条件。** 玩家利用环境掩护同伴取账本并撤离，敌人和同伴各有可理解机会；可谈判、撤退或失败后继续故事；多一名敌人不无故缩短濒死时限；失能者不再行动；保存重开恢复同一行动者；重播、跳过、重写和保存重试不重复伤害、费用或奖励。人物台词、伤势和结算与正式结果一致。一场完整遭遇可玩、可恢复、能回到故事后，再按体验扩展；规则和视觉质量需实际试玩判断。详见 [战斗与状态附录](ai-dm-first-review/COMBAT_AND_STATE_AUDIT.md)。

### 5.10 界面、日志与玩家可理解反馈

**现状与体验。** 当前一个 dialogueBox 支持 narration/event/dialogue 模式、说话人、头像、字幕和队列；R12 已让打开的角色面板在状态变化后保留 actor/tab 刷新；Quest card 已供 Journal/Settlement 复用。日志仍有部分工程术语和一段不可达 timeline 分支。玩家应清楚知道谁在说话、发生了什么以及失败后可做什么。

**入口。** src/app.js 的 updateDialogue、advanceDialogue、renderActiveSessionJournal、renderActiveObjective、createQuestPresentationCard、phaseMessage、refreshPreparedSessionLocationPresentation；src/index.html dialogueBox；styles.css 的 tokens/模式；runtime/ui-selectors.js 与 settlement-projector.js。

**改动与最小契约。** 新状态、任务 outcome 与实际 receipt 通过现有 selector 投影到 Journal/Settlement；为 Narrator 与角色对白设计独立呈现，复用 beat、speaker ID、队列、跳过和恢复。状态面板继续读取单一正式 Actor/物品来源；可见错误说清结果及下一步，详细技术信息留给诊断。只在确实需要玩家重大决定时中断，不为每个行动增加确认界面。

**保留与清理。** 保留 R12、已有样式 tokens、卡片/modal、identity、翻译/字幕与播放顺序；触及 Journal 时删除确定不可达的第二 timeline 分支，保留仍可显示重大事件的 entries。新卡片和按钮优先沿现有样式统一；不要求换框架或重写全站。

**顺序。** 随 5.2–5.5 先接新结果和任务真实经历；触及 Journal 时修具体文案/死分支；遭遇切片再设计独立旁白和人物区域。是否进行渲染验证由具体视觉疑点或任务要求决定。

**最小验证与结束条件。** 经已有投影检查实际任务结果、保存失败及恢复提示、HP/库存变化与打开的 actor/tab；遭遇按受影响视图核对旁白、说话人、跳过和重播。测试/静态结果只说明覆盖范围，未渲染前不声明任何视口视觉验收通过。

### 5.11 世界导入、角色准备、语言、服务与发布

**现状与体验。** WorldPackage 已有实体搜索、关联、lore/prompt、GM/public 投影；WorldIR 保留实体内容、任务、trigger 和模板；预设角色/traits/点数/派生值及按世界本地角色库已存在。翻译分来源和语言持久化，资源图标为展示层；本地服务、取消和 release 加载链已存在。这些资产让 DM 能读作者世界，玩家能继续使用现有角色与语言设置。

**入口。** scripts/world-package.mjs 的 getEntity/searchEntities/relatedEntityIds/getLore/getPrompt；scripts/external/world-ir-compiler.mjs 的 compileStoryStarts/projectEntity；scripts/library-manager.mjs 的 getWorldDetails/prepareWorldCharacter；story-start-compiler.compileStoryStart；display-localization、resource-icon-manager；scripts/ai-bridge.mjs、start-local-game.ps1、build-release.mjs；src/index.html 浏览器加载链。

**改动与最小契约。** 只暴露按需只读资料、稳定引用和允许的可见投影；区分作者原始资料、当前 Session 事实及模型提示。firstQuestContext 可成为动态 offer 的来源，已解析候选继续创建 offered；作者 difficulty 与独立 gameIntensity 的关系先明确表达，是否映射由实际体验决定。保留原文/翻译身份、手动图标覆盖和本地角色库；角色可迁移性按独立需求设计。

**保留与清理。** 保留原始世界导出、inactive 导入脚本、现有世界作者信息与创角约束；不得执行导入的任意脚本。保留版本与 sourceHash 校验、Node/shared 和浏览器 global 消费；发布白名单里的 ai-narrative-smoke 和 world-ir-compiler 有生产用途。按 UI、AI transport、runtime context、library 边界渐进整理，不因大文件行数或 scripts 名称删除生产链。

**顺序。** 随 DM 查询接已有 WorldPackage；以真实未解析开场样本补 offer；触及角色、翻译或图标时沿现有来源与 ID 修改；每次迁移模块同步其 Node、浏览器和发布消费者。SDL 保持独立开发工具，游戏不依赖它运行。

**最小验证与结束条件。** 对所改路径验证搜索/关联返回稳定身份、隐藏信息不进入公开投影；已解析开场 offer 和作者预设保持原行为；翻译原文、语言与图标手动覆盖不串；相关浏览器加载与发布依赖完整。更广翻译质量、AI 创角或其他世界字段不由这些检查推定完成。

### 5.12 保存事务、长期存储与恢复

**现状与体验。** 普通回合 candidate 通过 localStorage 持久化并应用；主动 checkpoint 才调用本地服务写 state/meta。现有 save retry、presentation retry、正文重写与 revision 守卫已有；文件双失败风险见 5.1，长史裁剪和 archive 接续见 5.3。玩家应能在失败后知道哪些结果已保存并安全恢复。

**入口。** app.js persistSessionCandidateStrict/saveActiveSession/recoveryCompatibility；src/runtime/atomic-guard.js、turn-controller.js；src/session-runtime.js 的 snapshot/hydrate/buildSavePayload；scripts/library-manager.mjs 的 commitSaveArtifacts/readSaveSnapshot/writeSaveSnapshot；session-v2 与相关 schema。

**改动与最小契约。** 修复文件回滚；为分段历史与 Session 定义共同的来源引用、事务及失败恢复策略。记录 candidate revision、transaction/op ID、已提交 receipt 与播放进度的实际需要；新 Encounter 或其他领域状态随同同一正式 Session 保存。跨 HTTP、文件和 Session 入口保留各自格式、身份与一致性校验。若历史存储变异步，设计明确的异步原子适配，不把 Promise 直接交给假定同步的现有 guard。

**保留与清理。** 保留 R04 先存后播、R08、R09、R12、同事务去重、stale 检查、未提交与已提交恢复区别；保留 Session v1→v2 的来源证据和 warning/blocker 区别。删除仅经具体证据证明的同一边界重复计算，不因重构去除信任边界校验。

**顺序。** 独立完成文件恢复修复；普通 DM 切片沿现有 candidate/保存运行；与记忆切片共同确定分段写入与读取一致性；战斗切片接入当前行动和已提交结果；旧数据适配另见第 7 节。

**最小验证与结束条件。** 文件双失败仍留可恢复旧值；保存失败后原 candidate 重试不重掷/扣费；已提交但播放失败只重播；主动正文重写不重新执行 StateOps；旧 snapshot 可读，stale candidate 被拒；新持久化的事实/历史/遭遇与各自 transaction 一致且重开可恢复。

## 6. 实施依赖与阶段

**2026-11-05 推进。** 本轮按第 6–8 节选择完整账本冒险、旅行／学习、旧 recovery 和长史场景，已完成受控工程组合验证；实际调用边界和旧档证据见[第 6–8 节推进记录](TAS_AI_DM_FIRST_SECTIONS6_8_EXECUTION.md)。后续真实 6.1 的普通交谈与自由撤离、实际缺陷修复和阅读观察见[真实模型试玩记录](TAS_AI_DM_FIRST_LIVE_PLAYTEST_20261105.md)。

以下是推荐顺序和依赖关系，不是必须按编号完成全部功能的发布 Gate。每一步以具体 Owner 任务授权、目标玩法与有效证据决定范围；独立小修可以并行。

```mermaid
flowchart LR
    B["独立修接线与可靠性"] --> D["普通冒险：DM 决策与实际执行"]
    H["关键事实与历史承接"] -. "与切片并行" .-> D
    D --> Q["任务、动态物件与奖励可玩链"]
    H --> Q
    D --> C["完整回合制遭遇"]
    Q -. "遭遇需要时复用" .-> C
    E["人物、成长与世界变化按需扩展"] -. "按实际场景接入" .-> D
    E -. "按实际场景接入" .-> Q
    E -. "按实际场景接入" .-> C
    U["UI 与源码按受影响职责渐进整理"] -. "随各切片" .-> D
    U -. "随各切片" .-> C
```

| 阶段 | 后续可交付范围 | 依赖与结束信号 |
| --- | --- | --- |
| 0：可靠性小修 | 5.1 的文件回滚、NPC 费用识别、triggerGuidance、Event 受阻承接；取消语义与使用计数可独立处理 | 各有触发输入和最小回归；不需要等新架构或完整战斗 |
| 1：普通冒险纵向切片 | 5.2 的玩家行动、按需读取、DM 裁定、候选实际结果、必要叙事、正式保存/表现 | 配合 5.3 保存该场景重要事实；沿现有 Controller，不要求事先改完所有 StateOp |
| 2：记忆与领域结果 | 5.3–5.5 的持久原文、重要文字事实、真实任务经过、动态物件与奖励 | 对选定场景接通一次往返；长期记录方案需明确保存/恢复；旧已缺内容不能自动恢复 |
| 3：按需扩展 | 5.6–5.8 人物/同行、旅行与异地变化、实际采用的成长玩法 | 与阶段 1–2 按真实场景交叉；完成一个场景不意味着所有社会或世界机制齐全 |
| 4：完整战斗遭遇 | 5.9–5.10 的回合调度、规则执行、独立旁白/台词、接入原角色和保存、战后继续 | 基于现有普通冒险主链与必要事实/事务；事先明确遭遇 clock；不要求全部世界、成长和物件扩展先完工 |
| 持续：接入与整理 | 5.10–5.12 的状态投影、可理解文案、世界资料、服务和源码边界 | 随对应改动维护；不另设全工程搬家、全部 UI 改写或引擎采购前置 |

某些任务关系和动态物件会出现在首个普通切片中，允许阶段 1–2 交织；阶段区分的是依赖与验证焦点。新可信领域结果未就绪前保留当前必要校验；旧提示或 gate 在新接缝有真实消费者后再迁移，避免中途出现状态无来源或双重执行。

## 7. 旧存档、恢复与兼容

**2026-11-05 验证。** v1 文件迁移、缺新增字段的旧 V2 继续冒险，以及旧未提交／已提交 recovery 接入当前 App 的定向检查已通过；具体 fixture 与真实磁盘／内存适配边界见[推进记录](TAS_AI_DM_FIRST_SECTIONS6_8_EXECUTION.md#第-7-节旧档与恢复边界)。以下规则继续约束后续迁移。

1. **保留原件与来源。** 用户世界、存档、会话和浏览器资料按项目边界保护；迁移前明确输入和备份方式。现有 v1→v2 路径保留 sourceHash、原始证据、location 映射和冲突信息；warning 与硬 blocker 分开解释，未知数据形状不能自动猜测升级成功。
2. **新增字段优先兼容缺省。** 新的事实关联、任务经过、动态物件、历史索引或 Encounter 若能用可选字段表达，旧档按可证明的既有状态打开。没有 Encounter 的旧档处于普通冒险；是否需要 session formatVersion 升级取决于实际必需语义，不在本文预先冻结。
3. **不改写旧经历。** 旧 completed Quest、已完成 steps、rewardApplied、物件来源和历史正文保留。rewardApplied=false 可能是无报酬、未给付或信息不足，不能自动补发；玩家实际触及旧约定时才依据可用来源和当前持有情况处理。必要更正应可追溯，不能伪造玩家过去的决定。
4. **明确长史边界。** 被此前 slice(-80) 移出的正文，不能由当前 snapshot 凭空还原。若玩家有可信旧 checkpoint，可在后续明确授权与导入规则下选择性恢复；不自动扫描或合并用户资料。新方案让以后正式记录持续保存，可按来源区分现有缺口。
5. **延续时间单位。** 旧 status、cooldown、dying deadline 依原 turn 语义继续解释。新增战斗时钟、世界 clock 或不同生命周期映射时，写清开始时刻和转换；来源不足时给出具体不兼容提示，不能根据角色数量猜测旧回合。
6. **恢复候选而非重做行动。** 未提交的保存重试使用原 candidate、骰子、费用和 transaction；已提交但未播完只恢复表现；正文重写保留原世界结果。旧 recovery 缺少新字段时，根据已有 committed 标记、revision 和来源决定可恢复范围，不能虚构当前战斗行动者或再次执行旧操作。
7. **身份和唯一性。** 保留旧 Actor、Quest、物品、record ID 与来源；新物件转移和历史索引为旧引用提供明确映射。两个同名人物或物品不能按显示名强行合并；无法唯一映射时保留冲突并反馈，而不是选择第一个。
8. **执行与信任边界。** 保留输入 schema、跨 HTTP/文件校验、身份/所有权、数值范围、事务去重及原子应用。迁移报告区分成功、需要人工处理与阻断；不要静默吞掉失败，也不要以保存失败作为重新生成一整轮的理由。

## 8. 具体游戏验收场景

以下是按实际玩法选择的验收场景。2026-11-05 已选取其中的账本冒险、任务与报酬、旅行／学习、旧档恢复和长史开展受控工程组合验证，实际范围见[推进记录](TAS_AI_DM_FIRST_SECTIONS6_8_EXECUTION.md#第-8-节本轮选取的具体场景)。普通交谈与合理自由行动已进一步使用真实 6.1 试玩，实际执行与修复见[真实模型记录](TAS_AI_DM_FIRST_LIVE_PLAYTEST_20261105.md)。阅读吸引力、人物自然、可理解性、等待和乐趣仍需结合 Owner 游玩反馈判断，程序断言保留各自范围。

| 场景 | 玩家实际经历 | 应观察到的结果与对应工作包 |
| --- | --- | --- |
| 普通交谈 | 玩家向旅店老板问路，接着聊天气 | 老板结合身份与场景自然回答；没有每句都生成正式事件或强制多轮审批，5.2、5.6 |
| 合理自由行动 | 追兵逼近，玩家撒灰、拉同伴跨桌撤走 | DM 查现场是否有灰与出口，必要时用机制裁定；实际移动、后果和正文一致，5.2、5.7 |
| 企图与结果 | 玩家写“我一击杀死所有守卫” | 表达的意图被理解，是否命中及后果按事实和规则确定；没有因句式直接全体死亡，5.2、5.9 |
| 旧承诺与长局 | 人物在前几回合约定天亮见面，80 条以上记录后玩家再提 | 对应人物与 DM 可找回有来源的承诺，重开仍在；他人不会自动知情，5.3、5.6 |
| 防剧透任务开始 | 玩家接受一项尚未揭晓真相的委托 | 任务只给概略描述和一条当前步骤；不从未发现任务或步骤的数量、标题提前泄露线索，5.4 |
| 任务推进与改变路线 | 玩家以未预设方法推进，后来决定改变目标 | DM 依已知事实为后续步骤取名；当前步骤可完成、替换或放弃，真实经历持续保存，并行世界事实仍可存在，5.4 |
| 任务完成详情 | 冒险收束后玩家点击任务详情 | 初始概略描述原样保留；不太长的小日记写出原约定、关键行动/转折和结果，不含未知秘密、虚构动机或逐回合流水账，原始历史仍可查，5.3–5.4 |
| 原任务完成 | 代表请玩家推翻独裁者并解放人民，玩家履行承诺 | 任务可完成，日志如实记录约定、实际行动和解放，相关世界后果可继续，5.4 |
| 改变任务结局 | 玩家推翻旧统治者后，决定奴役人民并成为新独裁者 | 冒险可形成结果，原承诺和背叛被如实保留，旧“解放”步骤不被虚假勾完；玩家日志采用世界内措辞，5.4 |
| 二选一奖励与谈判 | 委托人原允诺护符或矿石，玩家谈判或强迫争取两件 | DM 依据情境判 NPC 反应与实际给付；原约定和实际取得分开，5.4–5.6 |
| 缺模板奖励 | 世界里没有护符模板，DM 按委托人和世界创作护符 | 生成的名称/描述、必要效果、身份与来源稳定保存，后续可查看与使用；不支持的机制如实返回，5.5 |
| 抢夺后领奖 | 玩家先抢到本要作为奖励的同一护符，然后完成委托 | 玩家持有与任务结果一致；同一来源的同一物件不再凭空发放，NPC 和关系后果由 DM 处理，5.4–5.6 |
| 完成后再索取 | 任务收束时约定的报酬仍未交，玩家之后回来索取 | DM 读到约定、已取得物件和当前人物处境，再判断交付、拒绝、替代或谈判；不根据旧布尔值盲补，5.4–5.5 |
| 现场物件连续流转 | 桌上的简略钥匙被拾起、交给 NPC、放下再拿回 | 既有简略实例可在拾取时补详情；对象身份、位置和持有者连续，钥匙使用不必消耗，5.5 |
| 可计算消耗品 | 玩家使用可恢复资源的药剂 | 效果与实际消耗同批生效一次；资源不足或不支持时不会留下部分虚假效果，5.5、5.12 |
| 异地人物与旅行 | 同伴留守，玩家前往另一处，敌人去求援 | 已抵达/途中、留守者与敌人位置、消息传播和玩家所知各自一致；平静回合不强造世界事件，5.6–5.7 |
| 技能学习 | 玩家向导师学习该世界支持的新技巧 | 玩家选择及代价成立后技能正式保存并可用于后续检定；中断或重试不产生部分／重复学习，5.8 |
| 一场完整遭遇 | 玩家与同伴对两名守卫，利用环境取账本并撤离 | 每方行动有许可和反馈；可攻击、掩护、谈判或撤退；伤势/费用按规则执行，冲突收束回故事，5.9–5.10 |
| 遭遇恢复与时钟 | 中途保存重开；换成三名守卫并经历倒地/状态 | 重开同一行动者与已提交结果；敌人数不无故加速死亡或冷却；重播不重复伤害、费用或奖励，5.9、5.12 |
| 磁盘失败 | checkpoint 安装 metadata 失败，恢复旧 state 也遇到文件系统错误 | 显示失败并保留可定位的旧 state 恢复副本；重新处理时不丢唯一旧值，5.1、5.12 |
| 模型、保存或播放中断 | 模型中取消；保存失败重试；已提交后播放中断 | 取消不产生新提交；保存重试复用 candidate；播放重试仅重播；玩家可理解已发生到哪一步，5.1–5.2、5.12 |
| 旧档衔接 | 加载旧 Quest、角色和保留记录，开始新冒险 | 旧来源、已发生结果和身份保留；无端补奖或猜测丢失正文不会发生，新增能力从可证明状态开始，7 |

## 9. 待决取舍与推荐

| 待决事项 | 当前推荐 | 做决定需要的证据 |
| --- | --- | --- |
| DM 的模型数、provider 和工具调用形式 | 复用现有 GM/bridge，选能支持按需查询和结果反馈的最小契约；普通简单回合尽量少调用 | 所选场景的真实模型质量、调用延迟、成本和失败表现 |
| 候选后写作还是正式提交后写作 | 首个迁移保留现有准备 presentation→persist/apply→播放；若将 AI 最终写作移到正式提交后，单独定义结果可读、失败恢复和重试 | 具体阅读节奏、响应延迟以及中断后恢复体验 |
| 历史保留位置、摘要和索引 | 推荐本地服务分段/增量保存原文并按需查，摘要引用来源；先保原文和事务一致性，再按规模决定索引 | 真实记录量、localStorage/磁盘成本、查询速度与失败恢复 |
| Quest 内容与呈现如何映射存储 | 原描述、当前步骤、实际经历和完成日记分别履行语义职责；优先复用 Quest/data、Canon facts 与 records 的来源引用，避免重复事实；具体字段待实施 | 首个任务的更新与投影路径、旧档兼容和持续记忆 |
| 进行中经历及多目标怎样显示 | 初始显示一条当前步骤，默认突出当前事项；若展示已经发生的经历，只显示玩家已知内容；并行多目标 UI 留待设计 | 实际任务信息量、剧透风险和阅读体验 |
| 物件转移扩展现有 op 还是新增窄命令 | 沿用 softProps、controlledItemId 和 inventory；比较两种方案的旧数据迁移与重复复杂度后择一 | 玩家/NPC/现场各一条真实流转场景与现有 schema |
| 世界时间和动态地点 | 有截止、会面、持续效果或新地点玩法时再加最小 clock/overlay；明确与机械 turn 的关系 | 所选世界的时间和旅行规则、实际查询需求 |
| 人物知识、关系与群体结构 | 先用关联文字事实；只有精确查询、调度或资源消费需要时增加字段 | 一次真实对话后续回访、同行或组织行动 |
| 成长机制 | 先选一个世界内的学习或升级事件，补窄正式执行；保留既有显示数据 | 来源世界是否使用该规则，代价、玩家选择与数值效果 |
| 战斗 AP、先攻、格子、同伴控制 | 首场遭遇只选足以理解行动顺序、位置和代价的规则；试玩后再决定推广 | 可玩遭遇中的选择质量、轮次节奏、可读性 |
| Three.js、Godot、Unity 等引擎 | 先在现有网页做完整遭遇并验证体验，之后再按实际视觉、资产和性能需求选择 | 具体制作需求与试玩，而非本文档保存本身 |
| UI 与源码组织 | 基于现有 tokens、卡片、队列和正式投影；随实际修改拆分职责 | 受影响视图的真实问题和跨 Node/browser/release 依赖 |
| 旧校验与作者任务模块 | 保留格式、身份、真实结果和玩家自主边界；有新可信结果与消费者后，针对具体冲突迁移旧 authority 文案、模块白名单与词表 | 正式 provider 消息、实际失败反例、已有断言的产品语义 |

具体实现时可根据新增证据调整推荐；改变原则或已经确认的 Owner 取舍需要相应依据。优先保持一条有趣、可持续、能真实保存后果的冒险，再逐步扩大可表达的玩法。
