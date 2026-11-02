# AI DM First 领域审查：世界持续性、任务、物品、人物关系与旅行

审查日期：2026-11-02。本文是详细改造指南的领域附录，记录当日工作区实际实现；只审查与编写文档，没有修改游戏实现，没有运行测试、真实模型或浏览器。源码及测试引用是静态证据，测试名称不代表本轮执行结果。

产品依据为 [AI DM First 与防剧透任务呈现](../../tas/TAS_PRODUCT_CONSTITUTION.md#ai-dm-first)，以及同文任务转折示例。AI DM 理解行动、查阅事实、裁定和创作，系统落实并保存实际改变。玩家行动是企图；已发生的历史、身份和玩家自主决定持续有效。本文把“已有机制”和“符合新方向的完整玩法”分开评价；防剧透任务呈现是后来确认的方向，尚未完成实现。

本文不审查战斗数值、事务恢复和 AI bridge 全部内部实现；相关接口会列出。UI、世界导入与资料库的完整保真审查见主指南；这里只核对领域消费者。已确认的产品方向见宪法，本文的具体实现方式是后续建议；新增字段和操作名称是表达契约意图的示例，实施时优先合并到既有入口。

## 1. 结论和优先顺序

TAS 已有可复用的持久化骨架：稳定 Actor 实例、任务生命周期、玩家库存和装备、NPC controlledItems 单向转移、普通现场物件的稳定身份与首次取得、自然语言 Canon Fact、地点发现与访问历史、Trigger/Event 的条件与提交、Party membership 和可同行成员的正式移动。这些资产足以承接 AI DM First 的增量改造。

当前主要差距在“谁决定后果、哪些后果能落地、下一回合能否看见”：任务主要跟随模板终点；奖励主要解释模板里的原始报酬；人物关系和世界事实有执行能力，却缺少统一的 DM 决策到领域更新闭环；物品取得渠道分散，尚未形成同一物件在现场、人物与玩家之间连续流转的能力；旅行和世界变化只覆盖有限机制。

按影响建议先做：

1. **修正任务终结时自动勾完旧步骤。** 这是与新产品语义直接冲突的现有行为。完成原约定和形成另一实际结果应分别记录。
2. **让 DM 本回合决定可落地的任务、人物、物品和世界事实变化。** 复用已存在的 StateOp 和同批保存能力，补齐最小缺口；让实际执行结果返回叙事和日志。
3. **打通动态奖励与物品身份。** 模板作为资产复用；没有模板时允许 DM 创作并稳定保存。领取、谈判、威胁、抢夺共享实际取得能力。
4. **让承诺、任务转折、NPC 所知和重要世界变化跨回合可查询。** 优先自然语言事实及关联人物、任务、地点的简短记录。
5. **按具体玩法补旅行、同行和时间。** 当前地图约束、同地点邻接移动和 turn 计数继续服务确实需要它们的机制；世界内的路程、等待、消息传播等由 DM 看局势处理，必要时再引入可计算时间。

不需要为上述工作先预编所有任务分支、政治制度、组织外交、商品经济或报酬账本。

## 2. 取证范围与方法边界

- 已阅读项目 AGENTS、Product Constitution、Current State、Repair、Roadmap 的相关领域条目。
- 自行完成 SDL repo.status：仓库可读，graph integrity 为 verified，structural/semantic derived state 为 stale；没有刷新索引。
- 通过 SDL symbolSearch、hotPath、skeleton 核实实时函数；片段只给出局部时，继续按所需标识符取证。
- SDL 对 indexed source 的 file.read 返回 `VALIDATION_ERROR: Indexed source has structured retrieval`；缺少全文件文本搜索能力时，限定在 `src/runtime`、`src/gm-runtime.js` 及已定位的 App/测试文件使用只读 `rg`，核实 producer/consumer 和“未实现”边界。没有全仓泛化盘点。
- 修改前查看 git status，存在大量既有未提交改动。本文只新增本文件，所有已有改动和用户资料均保留。
- 文中路径和行号指向本轮核实的源码位置；以后修改源码时优先按函数名追踪。索引派生状态不用于证明最新调用图完整性。
- 原始世界包、真实 saves/sessions、私密资料未被改写；本轮没有新增夹具或运行任何世界包导入。

文中函数短名按下表解析到仓库相对路径；各节给出该函数内本轮核实的行号，避免把不同文件的同名动作混为一条生产路径。

| 源文件 | 本文重点函数/契约 |
| --- | --- |
| `src/runtime/quest-lifecycle.js` | planQuestCommand、planQuestTerminalProgression、questProjection |
| `src/runtime/trigger-runtime.js` | evaluateMechanicalCondition、collectPlanningTriggerAssessment、compilePlanningTriggerPlan、questRewardCandidates、compileQuestRewards、collectStateTriggerAssessment、materializeQuest、eventCompletionSpecification、compileProgressionEffects、compileStateTriggerOps |
| `src/runtime/story-start-compiler.js` | compileStoryStart、materializeActorTemplate |
| `src/runtime/state-reducer.js` | applyQuest、applyInventory/Grant、applyControlledItemTransfer、applyActor、applyPlayerMove、applyFact、applyTime、applyEquipment、applyParty、partyFollowOps |
| `src/runtime/relationship-runtime.js` | DIMENSIONS、validateAdjustment、sourcesFor、projectInternal、projectForPlayer、classifyEvent |
| `src/runtime/living-world-runtime.js` | eligibleOffscreenActors、topologyAreas、compileMoveProposal、planLivingWorld |
| `src/runtime/rule-resolver.js` | resolveTurn、resolveItemUse、validateAuthoritativeActionAssessment |
| `src/gm-runtime.js` | registerNarrativeSoftProps、softPropAcquisitionRows、projectItemMetadata、planAuthoritativeActors、planGeneratedActors、planNpcAndLivingWorld、buildWorldAgencyPlanningRequestV2、applyWorldAgencyPlanV2 |
| `src/runtime/session-v2.js` | normalizeActor、controlledItemAuthorityId、controlledItemTemplateId |
| `src/runtime/context-builder.js` | selectCanonMemory、progressionContext |
| `src/runtime/ui-selectors.js` | quests及任务/队伍投影 |
| `src/runtime/settlement-projector.js` | 实际applied ops的物品/任务/位置投影，locationVisits/appendVisit |
| `src/app.js` | buildSessionV2TurnContext、renderActiveSessionJournal、现有Quest presentation |
| `src/session-runtime.js` | legacy travelToArea/upsertLocationArea、世界地图资料normalization |
| `schemas/runtime-v2/session-v2.schema.json`、`state-op.schema.json`、`world-ir.schema.json`、`scene-event.schema.json` | 当前数据形状、可执行操作和作者资料边界 |

状态用语：

| 状态 | 本文含义 |
| --- | --- |
| 已实现且无缺陷证据 | 已核实该子能力及消费者；本轮没有发现具体缺陷，覆盖范围仍按该行描述 |
| 已实现有缺陷 | 已有具体触发条件和控制流证据；不代表经过动态复现 |
| 部分实现 | 有真实能力或局部闭环，但新方向所需范围仍有明确缺口 |
| 未实现 | 仅用于已对照设计、契约、消费者与限定搜索，能够确认缺失的具体能力 |
| 证据不足 | 现有材料不能支持全体结论，保留待核实对象 |

## 3. 模块与子能力覆盖表

| 模块/子能力 | 状态 | 核实事实与范围 | 后续取舍 |
| --- | --- | --- | --- |
| 开场已解析任务 ID → offered Quest | 已实现且无缺陷证据 | `story-start-compiler.compileStoryStart:350,392–397` 校验 initialQuestTemplateIds、复制模板 data/completionCondition，创建 offered Quest 和 locked steps | 保留；不把开场危机直接当玩家已接受 |
| firstQuest 自然语言 → 任意动态任务 | 部分实现/具体样本证据不足 | 上游保留 firstQuestContext；下游只有 resolved initialQuestTemplateIds 确定创建任务，DM 可读提示与正式任务是不同能力 | 对一个实际未解析来源做完整承接；允许 DM 提供新 offer |
| offered/active/completed/failed/declined/abandoned、追踪 | 已实现且无缺陷证据 | `quest-lifecycle.planQuestCommand:60–128`、`state-reducer.applyQuest:368–397` | 保留身份、接受、追踪；把线性推进限制从通用语义中移除 |
| terminal progression | 已实现有缺陷（相对新语义） | `planQuestTerminalProgression:153–163` 将所有尚未 completed/skipped 的旧步骤标完成 | 只更新实际完成步骤，保存实际转折和结果 |
| 动态改目标、追加任务经过与结果文本 | 部分实现；正式更新契约未实现 | Quest.data 可装文本；`questUpdate` schema 832–898 只有 status/currentStepId/tracked/rewardApplied/completedStepIds | 增加最小可追加记录和实际结果更新，保留原约定 |
| 防剧透任务呈现与完成详情 | 现有任务 UI 部分实现；新方向尚未完成 | 任务卡和正式步骤已有；动态步骤、可点击的简短完成日记及完整可见性契约仍需接通 | 初始概略描述与一条当前步骤；随实际进展由 DM 决定后续，完成后查看小日记 |
| 可信明确奖励同批到账 | 已实现且无缺陷证据 | `trigger-runtime.compileQuestRewards:209–248`，已有模板/资源、正数量、整包验证；completion planner 设置 rewardApplied | 保留完整明确奖励的原子执行 |
| 缺模板奖励由 DM 创作 | 未实现（奖励 producer 范围） | 候选依赖原模板 prose 对现成 item.name 匹配，执行器拒绝候选外 template；不是 inventory.grant 本身不能接新 ID | 放宽内容来源，保存动态物品定义 |
| 完成后 pending 再处理 | 未实现 | Current State:51、Repair:17/290 明确无入口；奖励候选只取 active Quest，completed 不再进入 | 由后续玩家与 NPC 互动处理真实约定；保存最少未解决事实，禁止盲目回补 |
| 二选一、谈判索取两件、抢夺与奖励去重 | 部分实现 | AI 可读本轮和最近历史；现有 controlled-item.transfer 可实际取物；奖励只在原奖励候选中结算，缺少跨渠道物件身份闭环 | 把原承诺与实际取得分开，不需要庞大 choice 系统 |
| 现成玩家物品库存、数量、装备 | 已实现且无缺陷证据 | `applyInventory`、`applyInventoryGrant:209–262`、`applyEquipment:476–493` | 保留；动态内容沿用同一库存和装备 |
| resource 效果消耗品 | 已实现且无缺陷证据 | App `buildSessionV2TurnContext:7425–7478` 编译 itemRules；`resolveItemUse:1953–1984` 合并效果与消费 | 保留，避免把所有使用行为套成消耗 |
| 可复用工具/钥匙/非资源类效果 | 部分实现 | 描述和装备存在；当前正式 use-item 只支持 resource effects 并消费至少一件 | DM 按用途裁定，精确记录必要门锁、位置、状态或消耗 |
| 普通现场 softProps 稳定身份/位置/首次取得 | 已实现且无缺陷证据 | `registerNarrativeSoftProps:623–643`、`softPropAcquisitionRows:647–716`、`applyInventoryGrant:215–261` | 保留可选 sidecar；取得时补详情，旧 exact quote 路径继续兼容 |
| 任意现场物件生成、发现当回合取得 | 部分实现 | 已有 prop stub 与首次取得；旧来源是 committed narration，尚未覆盖同回合 search/discovery 任意造物 | 允许 DM 裁定发现并在一次正式结果中创建/取得，来源标明 DM 本回合创作 |
| NPC controlledItems → 玩家 | 已实现且无缺陷证据 | `applyControlledItemTransfer:264–307` 扣来源数量、加玩家库存、稳定 template 绑定 | 保留为共享转移的一个既有入口 |
| 玩家→NPC、掉落→地面→重取、NPC 间流转、容器 | 未实现（统一正式物权闭环） | StateOp 白名单没有通用 item transfer/place；现有库存仅玩家，controlled transfer 固定在场 NPC→玩家；Repair/Roadmap明确延期 | 最小扩展持有者与位置更新；不先做复杂容器系统 |
| 尸体搜刮 | 部分实现/特定场景受阻 | 原 controlled transfer 要求 presence=present 且当前scene physical；死亡角色不能直接沿用此入口 | 死亡后保留物件持有身份，DM裁定可接近尸体后转移 |
| NPC 身份与位置/生死/进出场 | 已实现且无缺陷证据 | Actor instance、模板和位置持久；`planAuthoritativeActors:3299`、`planGeneratedActors:3656`、`applyActor:321–347` | 保留稳定 ID、同名分人及正式移动/死亡 |
| NPC 动机、知识和性格演进 | 部分实现 | Actor 有 currentDesire/speechGuidance/knowledge/hardFacts；创建和读取已有，通用 Actor 更新 Op 未含这些字段 | 先以带 actorRef 的事实持续记住；确有查询需要时更新最小字段 |
| trust/respect/affection | 已实现且无缺陷证据 | `relationship-runtime:8–79` 整数、范围、证据、可见性；`applyRelationship` 真实更新 | 由 DM决定是否变化及原因，程序只守已选机制契约 |
| 自然语言关系、承诺、背叛与组织认同 | 部分实现 | canon fact 和 narrative 可保存；三维关系数值不能完整表达这些内容 | 文本是主要语义；确需计算时再用维度/affiliation |
| Party join/leave 与基础同行 | 已实现且无缺陷证据 | `applyParty:527–543`、`partyFollowOps:501–517`、开场作者成员、App join/leave | 保留；具体招募和分队由 DM裁定 |
| 完整旅行伙伴/离队后连续行为 | 部分实现 | 只有满足当前位置、presence=present、canMove 的旧成员自动同行；显式 actor.move 优先 | 按剧情处理落队、留守、受困；需要时持久化事实 |
| Group/Faction 持续实体、隶属与控制机制 | 未实现（正式结构化机制） | Current State:50、Roadmap:46；Session/StateOp无 group/faction 更新，现有背景群体 prose | 群体和政治改变可先写事实；有独立查询/执行需求才增加结构 |
| Location/Area 旅行、发现与访问历史 | 已实现且无缺陷证据 | `resolveTurn:2258–2288`、`applyPlayerMove:350–365`、location-visit projector | 保留；不要让预存地图成为 DM 创建合理目的地的永久前提 |
| 动态地点与路线的正式创建 | 部分实现/生产链证据不足 | locationState有sessionAreaOverlays，legacy upsertLocationArea可加area；未发现 V2 通用地点创建Op | 跟主指南上游/地图审查合并，补最小动态overlay落地 |
| time.advance/世界时间 | 部分实现 | `applyTime:423–425` 只追加 canon.events；Schema无累积世界clock，旅行不自动产生时间Op | 模糊时间文字保存；涉及截止/周期机制时才结构化计算 |
| Trigger mechanical+semantic 条件 | 已实现且无缺陷证据 | `evaluateMechanicalCondition:56–87`、两阶段collector/compiler | 保留为作者约束与提示；不再独占所有剧情发展 |
| Narrative Event 生命周期/链式效果 | 部分实现 | active registry、一次/turn progress、语义完成、onComplete effects；不是targetTurns自动完成 | 放开固定beats以外的实际完成，并补受阻效果处理 |
| Event completion 对子效果受阻的处理 | 已实现有缺陷（静态控制流） | state trigger 尊重 blocksOwnerCommit，event completion 分支忽略；见 §5.3 | 定向复现后修复，避免事件结束而任务承接丢失 |
| Living World | 部分实现 | 一次 offscreen actor 的同地点相邻area移动，设置开关；跨地点禁止 | 用 DM 按需要推进世界；无需每回合全世界模拟 |
| Canon Fact assert/retract/回忆 | 已实现且无缺陷证据 | `applyFact:410–421`、`selectCanonMemory:70–130` | 作为自然语言世界变化核心资产，补好DM producer与关联查询 |
| Quest journal 的实际经过与世界内叙述 | 部分实现 | 已有任务 UI 与原文关联；没有正式 quest journal/outcome 更新契约，完成后简短日记方向尚未完整实现 | 复用当前日志入口，展示玩家已知的真实历史；完成详情简短，避免元叙事结局措辞 |

## 4. 当前调用路径和可复用边界

### 4.1 任务与奖励

开场路径：

`raw.firstQuest/startingQuestCandidates → WorldIR firstQuestContext/initialQuestTemplateIds → runtime story-start-compiler.compileStoryStart → quest.create(offered) → 显式 accept → quest.update(active)`。

上游证据由主指南核实：`scripts/refactor/world-ir-compiler.mjs:230–253` 保留 firstQuestContext，并把 resolved startingQuestCandidates 转成 initialQuestTemplateIds；`scripts/library-manager.mjs:1241` 保留提示、`1373–1374` 供给 quest/item templates。运行时 `compileStoryStart:392–397` 确实 materialize 已解析任务，不能把 firstQuest 提示存在或任务未出现归为同一种问题。

后续路径：

`state trigger 或 active narrative-event completion → collectStateTriggerAssessment → 模型判断已给条件/奖励 → compileStateTriggerOps → compileProgressionEffects → planQuestTerminalProgression + rewardOps → Reducer → Quest/Inventory/Resource → Settlement/Journal`。

Planning trigger另有collectPlanningTriggerAssessment/compilePlanningTriggerPlan，只提交指导与storage；`compilePlanningTriggerPlan:145–147` 对quest-init/quest-progress/narrative-event-start记为deferred，未执行这些progression effects。故不能把planning触发也写成已经创建任务的闭环。

关键资产：

- 同一 template 的 trigger 初始化检测已存在 Quest，不按显示名称随意合并；`compileProgressionEffects:398–405`。
- offered 不被 terminal progression 自动接受；`quest-lifecycle:145–149`。
- 可接受零显式步骤但有 mainObjective 的任务；`planQuestCommand:70–78`。
- RewardApplied 已由完成 planner 依据实际同批 rewardOps 设置。旧“任意 completed 就 true”的缺陷已修复，不应重复提出相同修复。
- 正常无报酬任务可以完成并保持 rewardApplied=false；这个布尔值不适合再承担“仍欠报酬/已拿到具体物件/原承诺兑现”全部语义。

### 4.2 物品

当前三条来源路径分别是：

1. 开场物资或已有物品模板 → `inventory.grant/adjust` → 玩家 inventory stack。
2. NPC controlledItems → Assessment/Check → `controlled-item.transfer` → 扣 NPC 条目、加玩家 stack。
3. committed narration exact source 或 softProps stub → 取得 sidecar → `inventory.grant` → 玩家 stack，stub 同事务记录 acquisitionTransactionId。

`inventory.grant` 的消费者要求非空 itemTemplateId/name 和正整数 quantity，并不强制这个 ID 已存在于全世界模板库。阻止“缺模板奖励”的直接限制在 reward candidate/compiler，不应为了动态内容重写库存执行器。

玩家物品可携带 `data.description/category/effects` 等内容；`gm-runtime.projectItemMetadata:1290–1307` 有投影。App `buildSessionV2TurnContext:7425–7478` 识别资源效果并以 stackId 绑定 itemRules；同模板不同 stack 的效果不会自动互借。此链应作为“实际可计算机制”复用。

### 4.3 人物、社交与世界变化

人物有 actor instance ID、template ID、presence、location/area、硬事实、能力、资源、状态、关系和知识。新具体个体可由 actorProposals 创建，已知模板人物经位置和身份检查复用。不是每次提及一个名字就重新创建人物，也不是按同名强行合并。

`state-reducer.applyActor:321–347` 处理 spawn/recruitability/move/despawn；move 会在角色不再位于当前场景时移除 scene binding。当前“人物能存在、被定位、被重用”的执行能力值得保留。

自然语言事实已存在于 `session.canon.facts`，带 id/text/status/sourceRefs/createdTurn，支持撤回和替代关联；`applyFact:410–421` 落地。`context-builder.selectCanonMemory:70–130` 会读取未撤回 facts、非 narrative-projection events、threads、summaries 和保存的旧正文。新方向可以直接利用这些容器，避免先建新的世界事实数据库。

### 4.4 旅行、时间、事件和异地行动

V2 的正式旅行在 `rule-resolver.resolveTurn:2258–2288` 编译为 player.move，Reducer 更新发现/访问 ID并清空当前 scene actors，后续按实际 Actor 移动和场景重建承接。legacy `session-runtime.travelToArea:1039–1055` 是不同路径，审查和后续修改应明确目标为当前 V2 链。

`gm-runtime.planNpcAndLivingWorld:2766–2881` 先预演玩家及 planning trigger ops，计划当前场景 NPC 机会，再预演合并结果，最后调用 living-world runtime。LivingWorld 返回的 actor.move 加入同一 resolution，再进入普通叙事/commit。异地移动不会直接改玩家知识，这一点应保留。

`buildWorldAgencyPlanningRequestV2:2944–2966` 提供 current-scene candidates 和 offscreen candidates；每个异地候选可带自己的 topology。底层同步 planner 只接受一个 move proposal；异步 provider 通过上层取得 envelope 后再注入同步回调。不能据底层拒绝 Promise 推断“世界行动根本不能用真实模型”。

### 4.5 WorldIR 可用资料与本领域实际消费者

WorldIR 是作者资料和来源，不等于当前 Session 已经发生的世界状态。`schemas/runtime-v2/world-ir.schema.json:182–223` 的 entity 保留 id/kind/name/content/data/references/sourceRefs；content/data 是开放对象。`84–96` 的 triggers/quests/narrativeEvents 及 `225–237` 的 Event beats/onCompleteEffects/来源可供运行时解释。不能因某字段保留在原始IR里，就宣称已被所有玩法执行。

| 已保留/投影的资料 | 本领域消费者 | 已证实边界与改造用途 |
| --- | --- | --- |
| storyStarts、firstQuestContext、initialQuestTemplateIds | opening source、story-start-compiler | 提示可供DM理解；已解析initial ID创建offered任务 |
| questTemplates的title/steps/mainObjective/data/completionCondition | materializeQuest、terminal progression、progressionContext、奖励collector | 既有任务资产可复用；原作者目标作为来源，允许实际目标和结果变化 |
| itemTemplates的name/description/data | 相关奖励候选、inventory.grant；玩家stack的机制编译 | 模板供复用和机制描述；动态创作不依赖全库预先存在 |
| actorTemplates的角色描述、动机、知识、资源和controlledItems | materializeActorTemplate、authoritativeActorDefinitions、场景绑定 | 初始人物来源保真与持久实例分别维护；对话后新事实进入Session |
| worldMap/locations/areas/exits及sessionAreaOverlays | movement context、locationCatalog、living-world topology、地点Journal | 已有地图帮助DM查证；动态地点需正式落地与同一投影消费者 |
| triggers的conditions/effects/phase/runtimeStatus/sourceRefs | 两阶段trigger assessment/compiler | 支持有限机械条件和语义条件；开放数据字段不等于任意effect可执行 |
| narrativeEvents的beats/onCompleteEffects/targetTurns/sourceRefs | active registry、eventCompletionSpecification、compileStateTriggerOps | beats供语义判断；targetTurns不独占完成权，状态由真实结果推进 |
| Group/Faction背景资料及实体content/data/references | 当前主要作为背景/source提示；正式组织状态未接入 | 可先作为DM检索资料和相关fact，按实际指挥/资源/查询需要结构化 |
| narrativePolicies/aiTaskRegistry | AI输入编译与任务registry，详见AI附录 | 是生成和解释资料，不应混为永久世界状态 |
| runtimeRequirements/unsupportedFeatures/unresolvedMappings | 导入与可挂载边界，详见主指南 | 识别内容未解析、机制不支持和运行时尚未实现，避免用缺模板解释全部问题 |


## 5. 具体差距、玩家触发与最简改法

### 5.1 任务形成新结果时，原承诺不能被自动履行

**玩家场景。** 玩家接受“推翻独裁统治、解放人民”，击败旧统治者后决定奴役人民成为新独裁者。AI 应依据实际发展收束这次冒险；日志保留早先答应解放人民的承诺，并如实记下背叛和建立新统治。

**证据。** `planQuestTerminalProgression:153` 选择所有非 completed/skipped steps，`155–164` 把它们作为 completedStepIds。Reducer `applyQuest:391–395` 逐一设为 completed。旧测试 `tests/world-progression-quest.test.js:56–84` 明确断言所有旧目标完成，这反映旧契约；新要求实施时应据产品语义调整该期望。

**影响。** 即使叙事写出玩家改变路线，结构化步骤仍宣称旧目标全部完成。只改任务状态或 Narrator 措辞不能解决这个事实冲突。

**建议。**

- 按[防剧透任务呈现](../../tas/TAS_PRODUCT_CONSTITUTION.md#防剧透任务呈现)，初始显示概略描述和一条当前步骤，后续步骤由 DM 随实际进展形成；当前步骤可完成、替换或放弃。默认突出一步不限制多种行动或并行事实，多目标 UI 留待设计。
- 让 DM 分别提出实际已达成目标、被放弃/替换的目标、当前实际结果和可读记录；“completed”表示此次冒险已有实际结果，是否履行原承诺由记录表达。
- 保留原 questStatement/初始约定及来源，后续只追加或整理实际经历；不要覆盖原句伪造成从未许诺解放。
- terminal planner 不再自动补全所有旧步骤。仍使用作者步骤时，只改本回合有依据完成的 ID；无关旧步骤可以维持未完成或标明已放弃，具体状态契约按需求择一，不预建分支树。
- Quest 的 data 有扩展空间，但正式更新通路缺失。优先扩展 quest.update 的最小 journal/outcome/objective 更新能力，随后让现有 Journal消费；避免让 AI直接修改 Session 任意字段。
- 任务完成后原概略描述不变，玩家点击详情可读不太长的小日记，概括原约定、重要行动/转折及真实结果；必要因果可稍展开，不定僵硬字数、不记逐回合流水账。玩家可见文字依世界内认知写作，不暴露未知秘密、不编玩家动机或使用“该故事线进入结局”等设计术语。

**迁移。** 已完成旧任务的 completed steps 是已有存档事实，不按标题自动推翻，也不自动重写所有日志；旧资料明确矛盾时允许 DM读取来源并补充更正。原有线性任务仍可按原目标完成。

### 5.2 缺模板奖励和改变报酬方式：需要共享“实际取得”

**玩家场景。** 委托人承诺一枚世界包里没有模板的护符；玩家要两件、谈判、威胁或抢走其中一件，随后还来交任务。DM 依据局势裁定结果，物品描述和效果在后续保持连续，已经拿到的同一个物件不会再次发放。

**证据。**

- `questRewardCandidates:184–203` 只取唯一 active instance 和已有 quest template；从 questDesignBrief/rewards 组成 sourceText，以已有 item.name 在 sourceText 的 substring 决定最多16个 itemOptions。
- `compileQuestRewards:209–248` 只接受一个 ready package，item必须有模板且在候选中；资源必须已存在，数额/数量有效；一个成员失败就返回整包 pending。
- `collectStateTriggerAssessment:282–300` 候选依赖将要执行 quest-progress 的作者 owner；completed Quest不再成为候选。
- Reward stackId 按 quest.id+itemTemplateId 构造。这能稳定重复同一奖励路径，但无法单独识别“之前抢到的就是NPC承诺的那一件”。

**建议。**

- 将模板命中从内容许可门槛改为优先复用提示；DM可生成最小物品定义，稳定 ID、名称、描述、实际机制字段及创建来源同批保存。
- 原报酬约定作为任务或人物相关事实保存；本回合实际取得走共享的 grant/transfer，并绑定真实物件身份。正常交付、抢夺、赠与、交易的区别主要由 DM 的情境判断和后果叙述表达。
- 需要独一身份时复用 controlledItemId/动态物件 ID；库存堆叠只适合可替代同类物。两个同类护符可以是两件物品；同一个护符被抢走后再“奖励”时应识别已转移。
- unresolved 报酬保存简短的来源、约定和当前实际情况即可。后续玩家要求报酬时，由 DM看该事实和双方物品/资源，再决定给付、拒绝、替代或谈判。
- 保留当前“完整明确同批奖励”的实现作为共享执行的一种调用者。取消“所有报酬必须在 completion 瞬间一次性结清”的永久限制；是否部分交付由实际情境决定。
- 不依据旧 rewardApplied=false 自动补发；false 同时可能表示无奖励、未结、未知或此前从别的渠道已取得，不能推导欠款。

**迁移。** 旧 rewardApplied 和 source refs保留为历史线索。只在玩家实际触及旧报酬时按来源重建必要上下文；不要全存档扫一遍自动生成“待领奖”项目。现有原始模板、cache v4和raw IR继续复用。

### 5.3 Event 完成与受阻子效果有可造成承接丢失的控制流不一致

**具体触发。** 一个 active narrative Event 的 onCompleteEffects 包含 quest-progress，但对应 Quest仍是 offered；或 onComplete effect 中存在无法应用的 storage write。

**证据。** `compileProgressionEffects:422–426` 对 quest-offered-not-accepted 或非法计划设置 blocksOwnerCommit；`444–447` 对无效 storage write 同样设置。普通 trigger分支 `compileStateTriggerOps:467–477` 检查该标志并跳过 owner commit。Event分支 `495–505` 先加入 scene-event.complete，再编译 onCompleteEffects，随后直接 push compiled.ops，没有检查 blocksOwnerCommit。下一回合 collector只遍历 active events（`collectStateTriggerAssessment:272`）。

**结论。** 静态控制流表明：事件能被结束，而受阻的任务推进或写入未完成，后续不会自然重试该事件完成效果。本轮未运行复现；现有测试不能据此宣称失败，但这是有具体触发条件的代码问题。

**最简修正。** 在确定 owner完成前编译效果并处理受阻结果，统一普通 trigger与event owner的含义。若某效果本来允许独立 pending，应显式保存那一件未解决事实，而不是丢弃。不要通过自动接受 offered Quest来绕过问题；接受仍须对应玩家决定。

**验证入口。** 扩展 `tests/world-progression-event.test.js`：offered quest-progress、invalid storage write、一个有效加一个受阻effect，并核对event是否保持可重试或存在明确pending承接。测试应验证最终session及下一回合，而不只看diagnostic。

**最小输入结构。** 下面用于后续定向回归选材，省略与触发无关的完整Session必填字段，本轮没有执行：

```js
// session: Quest待接受，Event已激活；两者不是同一个状态。
session.quests = [{
  id: 'quest:q', templateId: 'qt:q', title: 'Report back',
  status: 'offered', steps: [], rewardApplied: false
}];
session.sceneEvents = [{
  contractVersion: 1, id: 'event:e', templateKind: 'narrative-event',
  templateRef: 'et:e', originTriggerRef: 'trigger:start',
  status: 'active', locationId: 'loc:a', areaId: 'area:a',
  startedTurn: 1, activeTurnCount: 0, sourceRefs: ['source:e']
}];
const narrativeEventTemplates = {
  'et:e': {
    title: 'Signal sent', beats: ['The signal has been sent.'],
    runtimeStatus: 'active', sourceRefs: ['source:e'],
    onCompleteEffects: [{
      type: 'quest-progress', questTemplateId: 'qt:q',
      sourceRefs: ['effect:q']
    }]
  }
};
const semanticResponse = {
  results: [{ conditionId: 'event-completion:event:e', satisfied: true }]
};
// collect/compile使用上述session、template和response；无需任何reward proposal。
// 当前静态路径：scene-event.progress + scene-event.complete进入ops，
// quest-offered-not-accepted只留diagnostic；下一回合event已非active。
```

该触发与“奖励整包pending但任务可完成”不同：奖励pending返回空rewardOps，本来允许完成任务；这里是quest生命周期明确拒绝了子效果，owner仍被永久结束。


### 5.4 Trigger/Event 应成为 DM 的作者资料与事实工具

**现状。** mechanical condition支持game-tick、party-location/area、typed storage、quest-status/completed、narrative-event-status；planning阶段主要评估action条件，state阶段在 acceptedDraft后评估story条件和event beats。unsupported条件或预算外条件被defer；非recurring fired ID抑制重复。

**已知边界。** `compilePlanningTriggerPlan:145–147` 明确跳过progression effects，但仍可在 `158–162` 写trigger.commit/fired ID；带这些effects的planning作者资料不能被当作已有任务承接保证。应在具体来源中判断它是否本应是state phase，或迁移为DM可理解并实际落实的结果。

**差距。** 世界只能从预设 trigger/effect 获取正式任务和Event时，玩家合理创造的新方案、新人物反应、任务变向和临时事件缺少领域输出入口。当前event completion query只由模板beats构成；targetTurns不是自动完成权，已有测试也保持这一点。

**建议。**

- 继续把 trigger作为作者声明：某事实必须成立、某次可选机会、某段背景或某个需兑现的后果。DM可查询其内容和当前状态。
- DM在本轮依据实际事实决定发展，必要时调用mechanical condition或机制工具；以实际op/fact提出后果。没有预设trigger时也可改变世界。
- 对与当前事实冲突的旧trigger，DM必须读到冲突再决定过时、取消或调整；不能让它日后重放已失效剧情。最小保存“该触发已被何事取代/不再适用”即可，不先设计全套脚本语言。
- 语义判断应看本轮实际结果、相关历史和任务事实；acceptedDraft是表达层资料。逐渐降低“先由正文说发生，再评估是否写状态”的依赖，接口与时序和AI附录一起改。
- budget/deferred属于运行限制，需要让DM知道未评估内容可按需查；不意味着“世界没有发生别的事”，也不应每回合强插事件。
- 保留fired ID与事务幂等，限制的是同一已决后果重复执行，而不是禁止DM创作新的后果。

### 5.5 softProps 已有首次取得能力，下一步是连续物件

**已有事实。** `registerNarrativeSoftProps:623–643` 可登记简略stub，含稳定ID、name、可选description、location/area和provenance。`softPropAcquisitionRows:647–716` 取得时可以按stub ID补description，旧exact record/block/quote/span路径也仍在。`applyInventoryGrant:215–261` 验证当前位置、来源和单件取得，并同事务写acquisitionTransactionId；已消费后也不能重新铸造同一stub。空area合法已有定向测试。

**需要扩展的场景。** 先把钥匙放桌上，再递给NPC，再从NPC取回；搜索抽屉当场发现并拿走一个新物件；同名两枚戒指被分别持有；玩家回到旧地点找自己丢下的物件。

**建议。**

- 保留普通物件简略实例、真正取得才补详细内容的策略；不必给每一张桌子完整Item模板。
- 物件持续性以稳定objectRef和当前持有者/位置为准。由首次取得标记扩为物件状态时，避免“取得过就永远不能再取得”；应防的是重复生成同一物，而允许真实放下再拿起。
- DM可本轮创作发现结果，并以一个可审阅的“创建/转移”结果提交；程序检查ID、数量、位置和一次执行，而不是要求新物件预先出现在上一轮正文。
- 当前same-label重复stub防护保留其歧义作用，但不要把同一区域同名物永远当同一物。DM明确区分两枚钥匙时应能提供不同objectRef和简短区分信息。
- exact quote/span适合旧数据来源证明；它不需要继续成为动态物品创作的通用前提。

### 5.6 物品使用应保留用途，按需要执行机制

**证据。** App `buildSessionV2TurnContext:7425–7478` 仅为有resource效果的物品生成itemRules；混合不支持效果会blocked，资源按ID/唯一名称绑定，consumeQuantity固定1。`resolveItemUse:1953–1984` 只执行resource effects，随后inventory.adjust负数量；没有效应时blocked。

**玩家场景。** 钥匙开门、绳子帮助攀爬、铁锹挖土、药剂回复、武器装备、会说话的护符提供线索。它们并不都需要用一次就消失。

**建议。**

- 消耗品继续调用已有资源效果与库存扣除；有效效果和消费同批执行。
- 一般工具/钥匙由DM看物品描述及场景，决定是否开锁、提供优势、耗时、损坏或消耗。真正需要数值时调用现有check/status/resource/equipment机制。
- 文本用途、传说和外观保持自然语言；程序只存已经需要的属性。动态魔法效果若尚无执行能力，明确区分“可创作的内容”和“当前机制工具支持的效果”。
- 对可复用使用，允许无inventory扣除的正式结果；不要把consumeQuantity=0塞进当前 `||1` 路径假装支持。
- 对会改变门锁、障碍、人物知识的工具使用，用fact或相应stateop持久化后果。下一回合仍读到“门已打开/绳索留在井口”，避免再次从初始状态裁定。

### 5.7 NPC 持物、尸体与交易先补物权闭环

**当前能力。** controlled-item.transfer只允许physical present、当前scene interactionMode=present的NPC作为来源，检查精确controlledItemId和template绑定、数量、目标stack冲突，扣来源并加玩家。玩家库存操作明确只支持玩家owner。

**缺口边界。** 这足以支撑某些偷取、夺取或交付；独立NPC库存、玩家给NPC、NPC互换、地面掉落及重取、尸体搜刮、交易双方交付尚无统一消费者。限定搜索、StateOp白名单与Roadmap均一致，不把这个结论泛化为“没有物品系统”。

**建议。**

- 以现有transfer为基础，补最小source/destination的物件移动能力：player/NPC/location。具体执行可以扩当前op或增加一个通用转移，实施时选重复最少者。
- 同一物件的描述和已绑定机制跟物件走；来源人物或奖励任务成为provenance，不改变物品身份。
- 死亡后物件仍属于该Actor/遗体所在位置，DM决定尸体是否可接近和是否仍有物。不能只放松presence检查，让任何异地死者都能被直接取物。
- 买卖由DM确定双方意愿、价格、欺骗和后果，系统同批执行必要货币与物件移动；资源不足或物已转移则返回实际未完成结果。
- 日常讨价还价无需价格引擎；稀有品、独一物或承诺物需要稳定身份以防再生成。

### 5.8 人物连续性应覆盖记住什么、想做什么、对谁有什么看法

**已有。** `normalizeActor:86–95` 保存summary/currentDesire/speechGuidance/data/knowledge/relationships/controlledItems；`materializeActorTemplate:210–219` 从模板带入动机和知识；新Actor有独立ID，已知Actor复用需身份/位置匹配。角色可以在场、可触达、退场、死亡，scene binding与hard location分开。

**缺口。** 已查StateOp种类没有更新currentDesire/knowledge/summary的一般Actor更新。限定搜索看到这些字段创建和读取，没有确认完整的“因对话得知秘密/答应帮忙→下回合人物记住”producer。可以用已有canon facts表达，故整体状态为部分实现。

**建议。**

- 对话后选择有长期后果的事实保存：“A得知藏宝处”“A答应明早在城门会面”“A认定玩家背叛”，关联actorRef以及相关player/quest/place。神态和一次性闲聊不必逐句持久化。
- DM按需查角色源资料、当前处境与这些事实，再决定反应。人物原始人设可做稳定背景，当前愿望及承诺允许随真实经历变化。
- 先复用fact+相关refs；只有调度/查询需要时才增加knowledge/currentDesire更新契约。别同时维护互相矛盾的三套“最新动机”来源。
- 历史人物再次出现优先用已有instance；同名人物须分开，身份不明时以其实际称谓/角色描述保存，不为了填schema编个人名。
- remote reachable交互与physical presence继续区分；能通话不代表能把NPC口袋里的物件直接转进玩家库存。

### 5.9 关系与社交由 DM 情境判断，数值只是可选机制

`relationship-runtime:8–34` 支持trust/respect/affection，范围-100到100，integer delta且需evidence。`sourcesFor/projectInternal/projectForPlayer:37–72`保留来源并只向玩家展示明确可见维度。Quest接受/拒绝和亲密选择事件为record-only，不自动扣加关系，这是已有正确边界。

后续应保留：

- 玩家说“你现在爱上我了”仍是企图/话语，DM依据NPC和已发生事情决定实际反应。
- 每次对话不强制生成关系delta；一次拒绝委托不固定触发惩罚。
- “尊敬但畏惧”“彼此利用”“秘密结盟”“欠人情”“怀疑身份”等先保存关系事实；不要把三维数字当全部人物心理。
- DM确实判定有可持续数值变化时，用现有relationship.adjust执行。若将来需要fear/loyalty等，按实际机制需要选择扩维或继续文字，不先无限制维度表。
- NPC对NPC和对组织的看法先通过相关事实查询；正式计算和UI可见性按玩法再扩。

### 5.10 Party、群体与组织按实际后果增加结构

**Party。** join要求recruitable，leave要求原成员；开场作者成员有路径。partyFollowOps只自动移动旧位置在场、canMove可行动成员，并跳过本批已有显式actor.move的成员。因此“有队伍成员”不等于所有人永远随行。

DM应能决定招募、拒绝、留守、落队、解散或临时合作，再更新必要membership/位置；其他原因用文本记住。对受伤不能行动的队友，不应只让自动跟随静默遗漏，应让DM看见并在叙事或后果中处理。

**Group/Faction。** 当前背景群体保持prose-only；独立个体参与战斗/持续行动时才promote为Actor，现有提示也明确不要把群体伪装成一个单人Actor。正式group continuity、affiliation/control、外交和组织层级尚未实现，设计文档明确延期。

推荐先保存“卫兵转而效忠玩家”“某商会封锁港口”“起义军控制城门”这类自然语言事实。国家政治变化无需先建立政治模拟；当玩家指挥一支部队、查询某人所属阵营、消耗组织资源等确需精确执行时，再为相关群体引入最小稳定身份和必要字段。不要为支持“成为新独裁者”强行先做全世界组织关系图。

### 5.11 旅行需要可读后果，时间只在需要时精确

**现状。** travel location要求目标在locationCatalog；普通travel可受reachableLocationIds约束；area move要求reachableAreaIds。teleport/fastTravel复用player.move。当前消费链没有给travel自动追加time.advance。`applyTime:423–425`只记录amount/unit事件；Session schema没有累计clock/calendar，Trigger game-tick读Session.turn。现实更新时间戳与equippedAt不等于世界时钟。

**建议。**

- DM理解步行、潜入、乘船、绕路、等待、传送等实际方案，判断可达性、过程和后果；预存地图用于已有事实和路线，允许合理的新地点/道路经最小overlay持久化。
- 不把所有自然语言旅行强行简化为立即抵达。存在实质风险或玩家待决定处时停在途中；顺利路程可自然概述。
- 简单“傍晚抵达”“等到天亮”先作文本事实；涉及截止时间、连续伤害、休息资源、计划会面等需要比较时，DM提交一个可计算世界时间变化。
- 若决定引入clock，选择一种世界适用基准，并定义turn计数与世界时长的关系；当前status/cooldown按turn工作的契约不能被暗中改成小时。
- 同行成员、追赶者和留守角色的位置只在实际移动时改；未知异地消息不得自动变成玩家知识。
- 地点名称/路线/发现历史继续进入现有Journal；动态地点的正式创建和UI投影与主指南统一实施，避免只写一个孤立ID。

### 5.12 Living World 应支持按需世界后果

`eligibleOffscreenActors:11–20`只选presence=present、在当前scene之外、可移动的Actor。`compileMoveProposal:59–81`只支持move，强制同location、相邻area。`planLivingWorld:85–109`最多编译一个proposal，livingWorld=false时不运行。它是实际存在的有限异地移动能力。

新方向所需的逃跑求援、组织反应、通缉消息、店主关门、任务人物离城等，可能只需几个世界事实及个别actor.move。建议让DM依据本回合重要因果按需提出，不每轮模拟所有NPC；既有单NPC异地移动可继续作为机制工具。需要跨地点移动时，检查该角色为何能到达及所需时间，而不是永久禁止跨location。没有重大变化的回合允许平静发展。

## 6. 统一但克制的领域持久化策略

### 6.1 决策、文本事实、精确执行的分工

| 内容 | AI DM 应做什么 | 优先保存什么 | 系统精确执行什么 |
| --- | --- | --- | --- |
| 一般说话、神态、气氛、一次性闲聊 | 写自然反应与人物声音 | 保留正文；无持续后果时不另记 | 无需专门操作 |
| 承诺、背叛、秘密、政治改变、声誉原因 | 判断实际确立的事实与知情范围 | 带相关人物/任务/地点refs的简短自然语言fact/日志 | 稳定ID、来源、有效性、一次写入 |
| 数量、货币、伤势/状态、装备、位置、物件转移 | 决定情境结果，必要时调机制工具 | 已执行结果和必要说明 | 既有resource/inventory/status/equipment/actor/player ops |
| 任务原约定与后续转折 | 读历史、判目标变化与实际结果 | 原约定保留，追加关键经历/当前目标/结果 | Quest身份、状态和精确已完成步骤 |
| 奖励/赠与/抢夺/买卖 | 结合双方、承诺与已有取得判定 | 原约定事实、实际物件身份与来源 | 实际物权及必要资源同批变化 |
| 新普通可交互物件 | 提供简略存在，取得时补详情 | 稳定stub→物品内容连续 | 创建/转移/数量及去重 |
| 新人物/新地点 | 需要持续交互时创建，优先复用 | 最小身份、描述、位置及相关事实 | ID引用、位置、必要scene/map投影 |
| 路程、等待与时机 | 按局势安排节奏 | 模糊时长可文本；有机制需要再clock | 必要时间增量及关联机制 |

统一的含义是：DM的领域结果经过同一个“验证→实际应用→保存→结果回传”边界，各领域继续使用已存在且清楚的消费者。它不要求把所有内容变成一种万能JSON，也不要求所有变化只写正文。

### 6.2 建议的最小契约变化

以下是语义需求，字段名和Op拆分在实现时决定：

1. **任务更新。** 可指向唯一 quest instance，承接初始概略描述、当前步骤、实际经历与完成日记的语义职责。复用 Quest/data、facts、records 及来源引用，避免四份重复事实；字段名与投影方式待实施。初始约定保持；completed 不再隐含全部旧目标达成。
2. **动态物品内容。** 可创作最小name/description，带稳定物件/stack ID；已有模板可引用。机制只有实际执行需要时结构化，来源说明来自DM本回合创作或已有物件。
3. **共享物件流转。** 明确同一物件当前owner/location，允许player、NPC、现场之间真实转移。quantity仅对可替代物堆叠；独一物不靠显示name判断身份。
4. **重要事实记录。** 复用fact.assert/retract和canon.fact结构；加查询所需refs/tag即可。若summary/knowledge/currentDesire确需更新，优先一个明确字段消费者，而不是任意Session patch。
5. **时间与地点。** 有实际玩法需求时补动态location/area overlay提交和可计算世界时间。先沿用现有发现/访问/同行消费者。
6. **作者事件状态。** DM可让旧作者事件完成、取消或被实际发展取代，保存原因；继续防同一效果重复执行。

程序校验继续检查格式、对象身份、数量、所有权、引用、执行能力和重复应用。世界观合理性、NPC愿望、任务变向及奖励内容主要由DM理解上下文决定。校验不能因内容没有原模板就自动否决，也不能把玩家自称成功直接转为正式事实。

### 6.3 Journal 与世界事实不重复维护

- 原始正文提供经历细节，Canon facts 保存后续 DM 需要知道的重要事实；完成后的 Quest 详情以不太长的世界内日记概括原约定、重要转折和结果。日记引用来源，不能代替原始历史或长期记忆。
- 初始概略描述、当前步骤、已发生经历和完成日记是不同语义职责，尽量引用同一事实/原文来源，避免在 Quest、Actor 与 world memory 各自复制并更新同义“最新状态”。
- 可见投影遵守玩家认知，避免泄露未知秘密或编造动机；原约定和已发生经历保持可追溯。进行中是否展示经历及多目标的具体 UI 尚未冻结；字数与额外 AI 调用次数也不作僵硬规定。

## 7. 实施顺序、现有资产和可以移除的限制

| 顺序 | 后续工作 | 保留资产 | 可移除/缩小的限制 | 完成判断 |
| --- | --- | --- | --- | --- |
| A | 任务真实经过和结果 | Quest ID、offer/accept、track、现有Journal | terminal自动完成全部旧steps，完成必须符合固定原结局 | 两种实际结果均能结束冒险，原承诺和真实经历一致 |
| A | DM领域结果进入实际执行 | StateOp/Reducer、实际applied结果、facts | 程序预选的封闭剧情后果清单 | 合理变化可落地，叙事只声称实际发生 |
| B | 动态奖励内容与后续实际给付 | inventory.grant、resource.adjust、模板库、已有完整奖励 | 缺模板即整包永远pending，奖励只在completion点处理 | 缺模板可创作并重载复用，后续互动可结算真实报酬 |
| B | 单物件跨渠道身份/流转 | softProps、stack ID、controlledItemId、provenance | 同一物抢过后仍按奖励新造；取得标记永久代替物权状态 | 掉落重取、递交、抢夺、领奖保持同一物 |
| B | NPC承诺/知识/动机连续性 | Actor instances、facts、现有记忆selector | 重要对话后果只留在近期正文 | 远隔多轮/重载后可查到实际承诺及知情者 |
| C | 动态地点与旅行后果 | location/area、overlay、发现/访问历史、同行 | 预存目的地作为唯一可达世界、旅行总是立即到达 | DM新建合理地点/路线可保存并被后续查到 |
| C | 按需异地世界变化 | LivingWorld、actor.move、世界facts | 只许同location单步move承担所有异地后果 | 必要求援/迁移/组织反应能落地，平静回合不强插事件 |
| C | 需要时精确世界时间 | time.advance事件、turn机制 | 把turn隐含等于固定现实/世界时长 | 具体截止或约会场景可比较，旧turn状态行为不被暗改 |
| 独立小修 | Event受阻effects承接 | event registry、trigger storage、幂等 | event分支忽略blocksOwnerCommit | 子效果受阻后仍可恢复，不能先永久丢失owner |

A/B/C 表示依赖与体验收益建议，不是实施授权、发布Gate或强制批次。可以选择一条“对话接受委托→改变路线→取得动态奖励→递给NPC→保存重载”的垂直场景完成相关最小改造，再按真实缺口扩展。

## 8. 后续迁移与定向验证场景

本节是后续实现任务的验证建议，本轮全部未执行。优先扩已有相关测试，不需要先搭真实模型或浏览器环境。

| 场景 | 应证明的实际结果 | 最接近入口 |
| --- | --- | --- |
| 防剧透任务初始投影 | 初始仅一段概略描述与一条正在进行步骤，不泄露未发现任务/步骤的数量、名称或真相 | Quest selector、任务卡 |
| 随玩家行动形成步骤 | DM 按真实进展及已知信息为后续步骤命名；当前步骤可完成、替换或放弃，保留已发生经历与并行事实 | quest.update、事实来源与投影 |
| 完成后的任务详情 | 原描述不变；点击详情读取不太长的世界内日记，含原约定、关键行动/转折和实际结果，不泄露秘密或虚构动机，原始历史仍可查 | Journal selector、facts/records |
| 解放人民并建立民主 / 奴役人民成为新统治者 | 两者可终结任务；日志保留原承诺，实际步骤/结果不同；不自动许诺未发生政治事实 | quest-lifecycle、world-progression-quest |
| 零预置步骤动态任务 | mainObjective 和原约定足以接受、更新并结束；初始提供一条玩家可见当前步骤，不要求作者预建未来步骤 | quest-lifecycle、story-start-compiler |
| 原承诺之后改目标 | 原约定保留，当前目标更新，旧目标不被无依据标completed | Quest update消费者+Journal selector |
| offered Quest触发event onComplete quest-progress | 不自动接受，不丢失受阻效果；下一回合仍有可承接状态 | world-progression-event |
| 缺模板护符奖励 | DM生成最小定义，inventory有实际物件；重载后名称/描述/机制连续 | quest-rewards、gm-runtime staging |
| 谈判/威胁取得原二选一两件 | DM决定后果；实际拿两件，原约定仍可追溯 | 共享领域结果+inventory transfer |
| 先抢护符再交任务 | 任务收束时不再次mint同一个护符，NPC及关系事实一致 | controlled transfer+reward producer |
| 任务完成但报酬未给，之后再索取 | 后续DM读到约定和真实取得，可付/拒绝/替代；不依赖旧布尔值补发 | quest facts/后续自由行动 |
| 两枚同名独一戒指 | 身份不同；一枚在NPC一枚玩家，转移不混并 | dynamic items、state-reducer |
| softProp经历多轮闲聊再拿取 | 原ID可用，取得时补详情；重复/Retry/重载只取得一次 | soft-prop-acquisition |
| 发现并当场取得新物 | 同回合DM发现结果可落地，玩家自称有物不直接获准 | DM领域创建/取得 |
| 放下、NPC拿走、取回 | 同一物件迁移，旧stub不刷第二份 | 共享物权消费者 |
| 钥匙开门两次 / 绳索留井口 | 非消耗工具保留，门/绳位置事实已变；不会套consume=1 | item-turn-context、rule-resolver |
| 喝多效果药剂 | 真实资源变化与消费一次同批执行，失败不部分应用 | 既有item/state-reducer用例 |
| NPC死亡后搜刮 | 尸体位置/物件持有保留；实际可达才转移；异地不可直接取 | mortality接口+物权消费者 |
| NPC学到秘密并约定明早见 | 事实关联正确人物，远隔多轮/重载后仍可查，未知NPC不共享秘密 | actor facts+context memory |
| 拒绝委托、恐吓、重建信任 | DM情境判断；无固定隐藏罚分，必要delta和文本原因一致 | relationship-runtime |
| 队友留守/受困/自行离开 | membership、位置、同行和叙事一致；不能移动者有明确后果 | partyFollowOps、actor.move |
| 跨地点旅行+途中事件 | 路程与目的地状态一致，未抵达不得提前出现arrival；同行位置正确 | resolveTurn+movement context |
| 等到天亮、有截止任务、长途旅行 | 模糊时长文本与需计算时钟区分，turn cooldown不被意外改 | time.advance+选定clock消费者 |
| 旧trigger与新政治事实冲突 | DM看见并处理过时约束，旧奖励/出场不被重复触发 | trigger-runtime |
| 同批有效effect+受阻effect | owner完成与子效果承接策略一致，不吞受阻状态 | event/trigger regression |
| 旧completed/rewardApplied=false档 | 不自动补发；实际触及后按来源和既得物处理 | migration/reward regression |

已有测试源码证据可继续复用：

- `tests/quest-lifecycle.test.js:42–164`：显式接受、tracking、abandon、无隐藏关系惩罚、完成及重载。
- `tests/world-progression-quest.test.js:56–84`：旧“全部 unresolved steps完成”契约，实施新语义时需明确更新。
- `tests/quest-rewards.test.mjs:116–190`：完整奖励一次到账、缺模板整包pending、无奖励不假装发放、不可信布尔值。
- `tests/soft-prop-acquisition.test.mjs:469–586`：stub跨轮身份、取得详情、取得后消费防复刷、同名歧义、空Area。
- `tests/state-reducer.test.js:647–725`：controlled transfer部分/全部数量、独一物稳定身份、underflow和冲突。
- `tests/item-turn-context.test.mjs:44–126`：numeric效果、passive不误成消耗品、variant冲突和不同stack独立规则。
- `tests/relationship-runtime.test.js:33–99`：有界显式关系、来源、可见性、record-only和重载。
- `tests/living-world.test.js:30–104`：开关、有限异地移动、禁止跨地点/非邻接/不可用角色、同批入场。
- `tests/world-progression-event.test.js:53–187`：显式开始、跨场景registry、targetTurns不自动完成、语义完成与链式effects。

## 9. 尚待具体实现任务回答的问题

以下事项不阻止本次审查文档交付：

1. 初始概略描述、当前步骤、已发生经历和完成日记如何映射 Quest/data、Canon facts 与 records。应选维护重复最少、现有 UI 改动最小的来源与投影；字段名待实施。已确定原描述和约定保留、完成详情为简短小日记；进行中历史及多目标 UI 的具体形式待设计。
2. 统一物件流转是否扩controlled-item.transfer或新增小型通用transfer。当前player inventory与NPC controlledItems的数据形状不同，迁移应沿用旧实例ID、避免全世界物品预实体化。
3. 新动态物品的机制能力边界。内容创作已获产品方向支持；任意魔法效果是否需要新机制，应据具体物品单独设计，不能以内容缺模板代替机制分析。
4. NPC知识是否直接结构化更新。先有具体查询/调度需求；自然语言fact通常足以记录“谁知道什么”。
5. clock是否本轮就需要。只有明确截止、休息或长期效果场景才能决定粒度；无需为普通旅行预建完整历法。
6. HS-08 的具体真实firstQuest/开场样本。已解析ID有创建闭环；其余自然语言来源不能仅从历史两份空quest存档推出全体失败。
7. 动态地点V2完整producer与UI投影。本文已核实overlay容器与legacy编辑能力，上游/地图完整结论以主指南的App/import审查为准。
8. Event受阻effects问题需要一个直接回归证明最终下一回合行为；本轮只提供静态控制流证据。
9. 当前领域判定由哪一个AI职责输出、一次还是多次请求、何时按需查事实，和AI运行时附录一起冻结；本文不将具体模型数量或API形状作为前提。

本轮实际变更只有本文；实际检查为源码、契约与测试源码的静态审阅，以及本文内容自审。没有测试运行、性能测量、真实模型质量结论或实机体验结论。
