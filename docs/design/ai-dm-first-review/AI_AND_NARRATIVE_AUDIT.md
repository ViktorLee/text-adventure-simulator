# AI 主持、上下文、记忆与叙事领域审查

> 调查日期：2026-11-02。本文是 AI DM First 全系统审查的领域附录。它描述本次读取的实时工作区及后续修改建议，不修改实现，不构成新的 Owner 产品决定。正文中的行号以本轮源码窗口为准，后续修改后请以符号定位。
>
> 证据类型：本轮为静态审查；读取了代码、schema、受控测试源码和现行文档，没有运行真实模型、浏览器、测试套件或用户存档。测试存在表示已有验证意图与断言，不能据此宣称本轮运行通过。

## 1. 结论与适用边界

AI DM First 已在产品宪法确认：AI 理解行动、按需获取事实与记忆、作情境裁定、安排人物反应与情节、指挥世界变化；程序精确执行、保存并回传实际结果。当前主链仍是“程序与 Rules 先定结果，Assessment 在有限契约内解释，Narrator 表演已定结果”。把模型换得更强、增加正文长度或放宽某一个校验器，都不能单独完成这次职责迁移。

已有基础具有直接复用价值：自然语言输入、对白快速路径、Actor 局部引用、受控物品绑定、旧正文召回、Canon 文字事实、结构化状态执行、候选状态预演、固定结果进入正文、原子保存与重试、多个 provider、取消传播，以及多数柔性文风问题保留正文。需要迁移的是这些能力的连接方式和决策职责。

本次最明确的具体问题有两个：

1. 已写进 NarrativeBrief 的 triggerGuidance 在正式 provider 投影中遗漏，Narrator 没有收到相应叙事指令。
2. canonical narrative.records 在普通提交时仍裁成最近 80 条；旧正文召回只能查仍在该数组中的记录，目前没有读到能承接淘汰内容的摘要生产和历史查询入口。已另存 Canon 或结构化状态的事实仍保留，受影响的是仅在移出正文中存在的内容。

另一组差距属于当前架构与新目标之间的接缝：Assessment 的记忆远少于 Narrator、模型不能按需要查询世界或旧史、剧情文字很难进入正式文字事实、人物与任务走向依赖预选结果、模型设置没有统一回合快照。它们应按具体玩法逐项迁移，避免以一个全新框架替换所有可靠模块。

本附录覆盖 AI 输入、输出、上下文和叙事边界。任务生命周期、奖励执行、NPC 调度、世界导入、保存事务和 UI 的完整结论见同组领域报告；本文只引用这些模块与 AI 的接缝。

## 2. 资料与工具边界

已读的产品依据：

- docs/tas/TAS_PRODUCT_CONSTITUTION.md 的 AI DM First 及当前过渡管线。
- docs/tas/TAS_CURRENT_STATE.md，尤其“方向尚未完成实现”和记忆/摘要的现状。
- docs/tas/TAS_REPOSITORY_MAP.md 的模块与 ownership。
- docs/specs/NARRATIVE_STYLE_GUIDE.md 全文，包含连续场景、玩家自主、对白、开场、柔性文风和旧的结算时机说明。

SDL-MCP 独立能力探针返回 healthScore 99、graphIntegrityState verified、structuralStale 与 semanticStale 均为 true。本轮未刷新索引。先使用 symbol search、card/skeleton、hot path 和 codeNeedWindow；关键 IIFE 内函数的窗口反复降级为函数头或少量匹配行，不能提供要审查的完整控制流。对这些已精确定位的 JS 文件，bounded SDL file.read 又返回“Indexed source has structured retrieval”。因此使用精确文件的有界 native 行窗口补齐；没有进行无边界全仓源码读取。scripts/ai-bridge.mjs、scripts/ai-narrative-smoke.mjs 为 indexed-unparseable，使用 SDL 有界文件读。

没有读取 worlds、真实 saves、sessions、.private、.env 内容或浏览器资料。已有 dirty 工作区作为调查基线，未回滚或改写实现。

## 3. 覆盖表与实际状态

状态定义：“已实现”只说明读到明确路径；“有缺陷”需要具体触发与代码证据；“部分实现”表示有能力但覆盖不足；“未实现”限本次核查范围内有明确契约与生产路径依据的能力；其余列为“未确认”。

| 范围 | 入口/关键符号 | 当前实际状态 | 对 AI DM First 的意义 |
| --- | --- | --- | --- |
| 行动路由 | gm-runtime.classifyTurnActionV2；rule-resolver.consequenceGate | 已实现；确定性命令跳过 Assessment，完整直接说话走小型快速路径，其余自由行动进入 Assessment | 可以保留省调用能力；分类不能继续成为任意玩法的终点 |
| Action Assessment | buildActionAdjudicationRequestV2；callActionAdjudicator | 已实现；解释意图、精确绑定、候选 check、有限机制提案；输出最多 3 个顺序 attempt | 语义解释有效，尚未承担完整 DM 决策 |
| DM 按需查询 | buildActionAssessmentMessages / callStrictJsonMessages；WorldPackage 查询基础 | 当前路径未实现通用事实/历史查询循环，提示词明确禁止 tools；库层已有查询方法 | 必须把已有只读查询接给 DM，不能假设模型自己记得全部会话 |
| 普通 Narrator | compileContext → bindResolutionToNarrative → compileNarratorPromptEnvelope | 已实现；只表演 fixedResolution，不产正式 StateOps | 保留表现职责；新增 DM 决策入口与其衔接 |
| 开场 Director | opening-plan.buildOpeningSourceCapsule / resolveOpeningPlan | 已实现；有界来源、候选/生成角色、阶段计划、失败 fallback | 可复用来源优先级和角色身份绑定，无需每轮复制 Director 层 |
| Actor 表现与临时创作 | buildNarratorActorRefs；actorProposals；planGeneratedActors | 部分实现；普通回合可生成描述型 individual，开场 cast 预绑定；能力和状态受限 | 不能把“能写出人物”当成其全部机制和长期状态已齐备 |
| 世界任务指令 | ai-task-registry.resolveEffectiveAiTask | 已实现；完整任务快照、缺任务逐项 fallback、无效 core task 阻断 | 保留来源边界；新 DM 指令应取代与方向冲突的旧 authority 文案 |
| 任务模块投影 | compileEffectiveTaskPolicy | 已实现且有限；custom 与白名单模块保留，未知模块省略 | 新增作者模块可能被保存却不进入 Narrator；需明确投影契约 |
| trigger 叙事指导 | beginTurnV2.triggerGuidance → compactGuidance | 有明确漏传缺陷：narrativeBriefPayload 不带该字段 | 世界已判定的当前指导不能稳定到达 Narrator |
| planning/state trigger AI | trigger-runtime.collectPlanningTriggerAssessment / collectStateTriggerAssessment | 已实现；对作者条件给布尔判定，含有界当前正文/最近史与奖励候选 | 当前是条件判断器；不是可自由调整故事方向的 DM |
| 当前场景上下文 | context-builder + hardScene / actor view | 已实现；地点、Actor、能力/知识等受控投影 | 基础可靠，远方/历史事实需要查询接缝 |
| Canon 事实 | state-reducer.applyFact；fact.assert / fact.retract | 已实现文字事实保存和撤回 | 普通社会/政治/约定事实可复用，不必先建专用模拟器 |
| Canon 文字事实的 DM 生产 | NarrativeDraft 禁止 stateOps；Assessment 禁止永久结果 | 部分接缝缺失；有保存能力，当前模型职责没有通用可信写入路径 | 需要受控的 DM 变化指令编译，不应从正文随意猜事实 |
| 最近连续性 | sceneContinuityCapsule | 已实现；一份尾文胶囊、上一行动、人物反应指导 | 保护流畅场景，避免重复注入相同正文 |
| 旧正文召回 | context-builder.selectCanonMemory.olderNarrative | 部分实现；字词匹配与精确来源加权，最多 3 条、每条 600 字符 | 有价值，但只查当前保留记录且可优先被裁掉 |
| 长期正文保留 | stageTurnV2 的 narrative.records | 有明确 80 条裁剪；未看到可由 AI 查询的外部 archive 接续 | 仅存在旧存档备份不等于 DM 当前能召回 |
| 摘要与 unresolved threads | session-v2 normalize；selectCanonMemory | 可保存/读取字段；本次相关生产路径未找到自动生产、更新和淘汰承接机制 | 保留“未找到生产路径”的证据边界；Current State 同样列为延期 |
| 正文验证 | normalizeNarrativeDraftForValidation / lint / validateHard | 已实现宽容结构修复、软告警、硬身份/结果边界；V06 漏检仍有明确 fixture | 需重分“结构可执行”与“语义一致”，不能全删或继续堆词表 |
| provider / JSON | ai-bridge；ai-narrative-smoke 的正式调用 | Codex、compatible API、Gemini、Agent Platform 已有分发与解析 | 文件名含 smoke 的模块也在生产调用链中 |
| repair / retry | generateValidatedNarrative | 结构 repair 当前不调用；硬失败至多一次完整 regeneration；请求失败直接 fallback | 不存在默认无限修复链；迁移应避免额外叠加调用 |
| cancel / timeout | AbortSignal、runCodexProcess、provider fetch | 传输取消、HTTP 超时、CLI 进程树终止已实现；上层取消与 fallback 语义有接缝 | 保留取消能力，明确取消不能成为可提交新正文 |
| 配置快照 | app 的各 requestGm*；resolveGenerationOptions | 每次请求选配置；未确认整回合 provider/model 固定快照 | 多次 DM 请求需同一次运行配置与真实 metadata |
| 观测与 eval | promptCompositionDiagnostics；tests/ai-* / narrative-* | 有数值观测和大量受控断言；并非真实长期体验证明 | 复用最小定向验证，补齐端到端字段与长期记忆场景 |

## 4. 当前实际调用链

### 4.1 普通行动

主代理读取的 app.js:7642–7801 与 :9420–9576 确认：

1. buildSessionV2TurnContext。
2. collectPlanningTriggerAssessment；有 request 时，先请求一次 state-trigger-assessment，失败可回到 null 评估。
3. buildActionAdjudicationRequestV2；需要解释时，请求 action-assessment。
4. beginTurnV2，带 deferWorldAgencyPlanning:true；程序 Resolver 定结果。
5. 有 worldAgencyPlanningRequest 时请求 world-agency-plan，再应用计划。
6. requestGmTurn 生成正文。
7. stagePreparedTurn → stageTurnV2WithTriggers；prepare 叙事暂存，collectStateTriggerAssessment；有 request 时再请求 state-trigger-assessment，最后 stageTurnV2。
8. 候选状态持久化、应用、结果揭晓与正文播放由保存/UI 领域审查衔接。

因此一个普通回合可能串行经过 planning 条件判断、意图解释、世界行动计划、Narrator、state 条件判断五类请求；只有具备相应条件时才调用，不能写成“每轮固定五次”。Narrator 自己还可能因硬失败 regeneration 一次。每个环节都有本地理由，累积起来会影响玩家等待，也使同一局势在多个有限视野之间传递。

### 4.2 Assessment 与 Narrator 的职责

gm-runtime.js:1325–1491 的 buildActionAdjudicationRequestV2 提供：

- 原始行动、parsedIntent、路由 reason、planningGuidance。
- 当前在场 Actor 局部引用；当前地点/区域引用。
- 玩家技能、属性、能力、资源、装备、库存及有限 controlled items / hazards。
- 世界 mechanics 来源和特殊 custom fragment。
- interpretationContext：最近 3 个可见 narration/dialogue fragment、上一行动和当前地点摘要。

scripts/ai-narrative-smoke.mjs:227–264 的系统指令明确将它限定为解释器：五种 consequenceFamily、候选 check、精确引用、有来源的机制提案；不决定最终成功、伤害、永久效果或掷骰，不调用工具。

gm-runtime.js:2995–3066 则由 Resolver 根据该输入选择正式结果；:1858–2026 将 ruling、semantics、checks、approvedOps、attempts 和 forbidden claims 固定进 NarrativeBrief。Narrator 的 :730–764 authorityBoundary 继续要求只表演这些结果。

这套分工在已有规则支持的行动上可以工作，也可以减少模型幻造数值。迁移时应把“按局势判断合理发生什么”交给 AI，把“这条指令能否用现有机制精确执行、执行后实际是什么”交给程序。当前是程序先选择可允许的结果空间，AI 在其中解释和表现，两者的主次尚未切换。

### 4.3 开场

opening-plan.js 的 buildOpeningSourceCapsule → buildOpeningDirectorEnvelope(:403) → resolveOpeningPlan(:700) 已有：

- 结构 hardSource 与自然语言 narrativeSource 分开。
- 当前角色身份优先，来源冲突可改写或省略。
- 候选 Actor 与 generated individual 的绑定分开。
- 场景 phases 是计划，不作为硬正文质量 Gate。
- Director 无效或请求失败后有 deterministic fallback plan。
- directed opening 的 Narrator cast 预先绑定，防止临时姓名直接替代实体身份。

这些能力应保留。它们解决的是开场来源与身份，不需要每个普通回合都新增同样一层 Director。开场中生成角色的长期行为、能力、库存和敌我关系，仍须与 Actor/世界系统的实际支持对应。

## 5. 关键发现与最小修改方向

### AI-01：完整 DM 的“查事实—决定后果—落地—读实际结果”没有贯通

**类型：方向差距；当前职责分配明确；最高迁移优先级。**

玩家症状：模型能理解一句话并写出回应，但涉及未预置的任务转折、社会后果、缺失奖励或新人物机制时，可能在“这件事要怎样发生”之前先撞上程序的候选集合。更强的 Narrator 会改善文字，无法自行扩展正式结果。

源码与触发：

- gm-runtime.buildActionAdjudicationRequestV2(:1325) 的请求是一次封闭解释任务。
- ai-narrative-smoke.actionAdjudicatorSystemPrompt(:227–264) 禁止工具和永久结果。
- beginTurnV2(:3040–3066) 由 Rules 选正式 resolution；Narrator 只收到 fixedResolution。
- narrative-draft-contract.validateNarrativeDraftHard(:859) 仍拒绝 Narrator stateOps。
- state-reducer.applyFact(:410) 已能保存文字 fact；存在存储能力不代表当前 AI 有通用产出入口。

最小修改建议：

1. 复用现有 GM 回合 transaction，增加一个承担 DM 决策的请求契约。先支持一组实际玩法需要的变化，不追求任意可编程 DSL。
2. AI 可读取相关事实，决定情境后果，返回对现有执行能力的指令；程序编译成现有 StateOps、预演，返回实际 applied/blocked 结果。
3. Narrator 可继续独立呈现，也可由同一模型继续生成；以实际结果为依据，避免模型先写一个结果、执行时再静默失败。
4. 普通文字事实通过 fact.assert/retract 或等价受控入口保存；程序真正执行的库存、资源、位置、人物身份、任务状态继续结构化。
5. 机制尚不支持时如实返回能力缺口，让 DM 采取可执行的相邻后果；“世界没有某个内容模板”则允许创作并稳定保存。

保留：Reducer、身份引用、事务幂等、实际结果、自然对白、既有检查计算。迁移/删除：与新职责冲突的“AI 永不决定结果”“合理行动必须匹配固定分支”的重复限制。不要在 DM 上方再加一套评价、批准和日志层。

验证场景：同一委托因玩家的不同决定形成不同结局；普通的威胁/说服导致合理 NPC 反应；缺模板奖励可生成并二次识别；玩家声称自己成功时，仍按局势判结果；执行失败后正文准确反映失败。

### AI-02：triggerGuidance 在正式 Narrator 消息中丢失

**类型：当前源码可确认的字段漏传缺陷；建议优先独立修复。**

玩家症状：规划/触发规则已经得到当前叙事指导，下一段正文仍按普通上下文生成，作者条件似乎“触发了但没有演出来”。

证据链：

- gm-runtime.beginTurnV2:3108–3119 从 pendingStoryInstructions 和 planningGuidance 填写 narrativeBrief.triggerGuidance。
- narrative-prompt-compiler.compactGuidance:707 正确支持该字段，最多 12 条，每条 900 字符。
- 正式 provider 使用 ai-narrative-smoke.buildMessages:474，将 scenario 经 narrativeBriefPayload(:423–464) 投影后再编译 envelope。
- narrativeBriefPayload 当前列出许多已知字段，却未传 triggerGuidance；因此 compiler 读取的是 undefined。

对方向影响：DM/世界层已得到的局势依据在表现边界丢失。此时增加触发模型或扩大触发预算没有解决最后一跳。

最小修改：在现有 narrativeBriefPayload 中显式透传 triggerGuidance；检查同一投影中是否还有本次确需使用的既有字段，仅修具体遗漏。保留 compiler 的边界和有界投影。

验证：以独特标记构造 narrativeBrief.triggerGuidance，走正式 buildMessages，断言它出现在最终 narrativeGuidance.trigger；再覆盖普通、opening 和 regeneration，确认没有两份重复指令。该测试应覆盖 provider 消息入口，单测 compactGuidance 无法发现这个缺陷。本轮未执行。

### AI-03：旧正文召回被 80 条 canonical 裁剪截断，摘要没有承接路径

**类型：当前明确保留上限 + 已知长期记忆缺口。**

玩家症状：一段普通对话、尚未结构化的社会变化或临时约定在近期可继续，长局中又被遗忘；玩家说“回到之前那件事”，模型只能推断或重复询问。

证据：

- gm-runtime.stageTurnV2:4017–4045 保存新 record，最终执行 slice(-80)。
- context-builder.selectCanonMemory:92–121 只从 session.narrative.records 查旧正文；取近期之外的条目，最多选 3 条，再截成每条最多 600 字符。
- memorySummaries 存在 schema、normalize、Context Builder 与 prompt 消费，相关生产主链未找到自动生成/更新/承接旧记录的调用。
- Current State 明确将 F18b/c 摘要生产、archive、retention/storage 与 retry revision 列为待设计。
- fact.assert/retract 可以另存重要事实，但当前 Narrator 的普通叙述不会自动变成这类正式文字事实。

R09 的有效修复应明确承认：beginTurnV2:3005–3011 使用投影后直接 planNarrativeTurn；公共 legacy beginTurn:1045–1048 仍隔离 clone。tests/gm-runtime.test.js:488–549 验证共享候选不被改写、当前保留历史不被投影截短、旧 recall 仍可找到。这个修复没有改变 stageTurnV2 的 80 条 canonical 上限。

最小修改建议分两步：

1. 先确定可靠历史来源：保存正文可持续增长，或旧记录进入现有本地存储中的可查询 archive。内存/prompt 可以有界，持久历史不能在没有承接方案时静默淘汰。
2. 对会影响后续的决定、约定、身份与局势，DM 在当回合保存简短文字事实；摘要用于检索与压缩，并保留来源记录区间。摘要不应覆盖或重写原文。

保留：当前 soft recall 的来源信息与 authority 区别；完整原文不塞进每次上下文。避免：为所有句子建立独立结构体，或先建 embedding 数据库才允许长期记忆落地。

保留上限迁移时同时注意读取成本：selectCanonMemory:98–110 对现存旧记录逐条取文本、打分和排序；committedInterpretationFragments:506–535 先遍历全部记录/块，再取最后3段。当前80条上限限制了这项成本。不能只删除 slice(-80) 就把无限增长历史继续全量复制、扫描到每次请求；最近片段可从尾部有界选取，旧史按需检索或从archive分段读取。是否需要额外索引以实际保存规模和检索耗时决定。

验证：第 2 条正文中的非机械约定，在超过 80 条普通记录后仍可准确查到；明确引用 recordId 可返回原文；摘要失败不删除原文；正文重写不重复旧后果；不同存档不能互相召回。

本轮没有调查资料库是否另存外部 archive；已确认当前 AI 召回路径不查询该外部来源。旧备份即使存在，也不能自动填补此接缝。

### AI-04：负责解释行动的 AI 比负责表现的 AI 更少知道历史

**类型：当前输入范围限制，造成具体的上下文不对称。**

玩家症状：“照刚才答应她的做”“把那个交给委托人”“仍按我们原来的办法”等行动需要历史含义时，Assessment 可能先返回 missingFacts 或 clarification；后面的 Narrator 即使能看到 Canon 或 old recall，也已经不能重新决定结果。

证据：

- interpretationContext:538–569 和 committedInterpretationFragments:506–535 只提供最近 3 个可见 fragment。
- buildActionAdjudicationRequestV2:1464–1490 没有 Canon facts、unresolvedThreads、memorySummaries、任意旧正文或当前任务经历；authoritativeContext 主要是当前实体、资源和候选机制。
- Narrator 的 compileContext:917–949 则调用 selectCanonMemory；prompt 能接收 Canon 与 softOlderRecall。
- 所有正式 Assessment / strict JSON prompts 当前禁止模型工具查询。

最小修改：让同一套有界事实/历史检索结果服务 DM 意图理解与裁定。先支持按实体、任务、原文关键词/记录 ID 的只读查询；模型遇到真正多义情况时再让玩家澄清。无需把全部世界库复制进 Assessment。将“我还没收到该事实”和“世界没有这个事实”分开表达。

保留：精确身份绑定、不按数组顺序挑 Actor、不把旧对白当当前在场。迁移：旧史只能给 Narrator 而无法影响决策的断点。

验证：最近三块之外的约定、离场 NPC 的名字与归来、两个同名/同角色人物、描述变体、跨语言指代。分别确认历史能帮助理解，且不能凭旧话把离场人物当成现在的目标。

### AI-05：上下文选择有多层压缩，相关性可在后续投影中失去

**类型：当前算法的可证明限制；真实频率未测量。**

玩家症状：系统“有这条记忆”，正文却拿了更旧或更弱的信息；任务与事件一直存在但模型的当轮输出不体现其局势。

证据：

- context-builder.rank:59–66 先按 relevance 排序取样，再按原索引排序；facts 初选可达 16、events 10、threads 8。
- narrative-prompt-compiler.compactMemory:270–276 再从这些按原顺序排列的数组取前 6/4/4/2。较新且相关性很高的 fact 可能在第二次 slice 中丢失，旧的 fallback fact 留下。
- trimToBudget:264 的删除顺序优先删除 olderNarrative、lore、world entities，再到 recent narrative、events、summaries、threads、facts、progression；同一个 queue 用 pop，未继续使用相关性。
- buildNarrativeContext:226–252 生成 active quests/events progression，但 gm-runtime.compileContext:917–994 没把 richContext.progression 或 richContext.world 投影成 NarrativeBrief 专门字段。
- 该生产调用的 worldContext 只显式传 policy、localization、templates 和当前地点，没有传通用 entities/lore；不能凭 Context Builder 支持这些字段就宣称所有世界背景已经进正式 Narrator。

最小修改：

- 在一个地方完成选择预算；保留选择分数或优先级直到最终消息，最后再按时间排序用于阅读。
- 确定“当轮必须知道”的小集合，例如当前任务原约定、刚发生的改变、当前人物关系与相关旧事；这些依据本次行动选择，不能只是固定加大上限。
- 把通用 lore 与当前 progression 作为可查询事实。若 DM 已查询并整理了相关事实，Narrator 只需要本轮相关摘录和实际结果。
- 字符预算、estimatedTokens /4 只是粗估；不要把它写成 provider 上下文容量保证。

保留：地点 hard facts、身份与状态优先，软文风不触发硬失败。不要仅调整一个数组上限，就宣称长期连续性修复完成。

验证：构造 16 条 fact，其中最相关的是较新的第 16 条，弱相关旧事实多于 6 条；检查正式 buildMessages 是否仍带最相关内容。另测预算压力、当前任务引用与当前地点 grounding。本轮未执行。

### AI-06：作者指令“完整保存”与“实际被模型消费”是不同事实

**类型：当前有意模块筛选 + 创作接口缺口。**

症状：世界包新增一个合理的自定义指令模块，导入/registry 看起来完整，但生成不受它影响；另一些放在 custom 的长内容又会完整进入请求，增加等待。

证据：

- ai-task-registry.resolveEffectiveAiTask:156–186 逐任务选择世界快照或 fallback，不把两者合并；无效核心任务不会悄悄换掉。
- compileEffectiveTaskPolicy:131–140 只保留 custom 和已识别模块，未知 key 记为 unknown-module 然后省略。
- diagnostics.retainedUnknownTaskModules 存在，不表示未知模块实际被保留；当前 selected 的 recognized 全为 true。
- tests/narrative-prompt-compiler.test.mjs:922 明确保护超 20k 字符的 ordinary world task 不被截断。
- measureNarratorPromptEnvelope:891–920 只记录 budgetExceeded 与字符估算，没有强制截断预算。

对方向影响：作者资料是 DM 的信息来源之一。不能让新增内容因为 key 不在白名单而无声消失，也不能把世界作者的全部内容默认每回合发送。

最小修改建议：先明确作者指令中哪些是语义内容、哪些是任务专用格式。通用自然语言 world/DM guidance 应有明确入口；旧任务的机械输出要求应按新 DM 契约迁移。未知模块采用显式诊断、可读内容汇总或导入规则中的确定处理，具体选择取决于其实际用途。不要直接把所有未知 JSON 原封不动拼到 system。

保留：来源 hash、任务选择、当前有效任务单份注入、精确去重。迁移：旧的 authority 文案和 key 白名单对新 DM 创作范围的隐形限制。

验证：新增中性作者模块/custom、重复 style、只适用于 opening 的指令、不明机械字段、超长任务。检查最终 provider 消息与 diagnostics，不能只检查 registry 原文相等。

### AI-07：文字结果校验仍能误删场景，也能漏掉不可逆后果

**类型：当前局部缺陷与算法边界；已有修复须保留。**

已实现且应承认：

- normalizeNarrativeDraftForValidation 将可恢复 ID、evidence、actor metadata 问题与正文分开，许多问题只去除结构权威。
- 语言、长度、对白历史 grounding、一般舞台表现主要是告警。
- optional softPropProposals 的损坏在 :776–787 只丢对应 metadata，保留正文。
- 当前 agency 检查用受限的明确玩家主语与 attempt authority，避免按最近姓名把 NPC 动作误归给玩家；tests/narrative-draft-contract.test.mjs:8 有定向断言。
- R06 的 bridge.extractAssessmentSoftItemAcquisition:123–127 对 attack/movement/speech-social/narrative-only 的非取得动作，缺字段可归一为 null；utility 与取得动作仍保留必要契约。不能概括成“所有缺字段都已容错”。

剩余边界：

- forbiddenOutcomePatterns:469–496 是中英文词表；normalize:720–723 会直接丢弃匹配的整个正文块。
- 这些匹配不理解角色说谎、引用、回忆、比喻或第三方讨论的完整语境。局部否定识别 :500–512 减少误伤，但不等于完整语义理解。
- validateHard:892–895 在 failure / critical-failure / diegetic-blocked 下，对所有 block 的 SUCCESS_CLAIM_PATTERN 做直接 test；没有主体或局部否定归属。失败行动后 NPC 的引语或其他独立成功可能触发结果冲突。
- tests/ai-bridge.test.js:61–75 明确保存现存 V06 漏检例：断臂以 “left arm now lies ... completely detached ...” 表达，fixture 断言一次调用且仍接受。它记录的是红例现状，不是产品期望。
- claimsUnapprovedStructuredOutcome:523–540 只做词类比较，其“非权威文本”处理也不能阻止读者相信正文写出的后果。

最小修改方向：

1. 继续严格验证结构、身份、执行参数和实际结果；保留重要玩家决定边界。
2. DM 决定后的实际世界变化进入可信结果，使合法的受伤、投降、关系和任务变化有来源可依。
3. 正文一致性优先由清晰的实际结果和模型语境理解保证；对可证明的冲突采取局部隔离或重新生成。
4. 把词表检查逐步缩回可明确证明的情况。先补具体反例，不继续无限扩展伤势同义词，也不一次删除全部 Validator。
5. 出错时保留对实际结果的可靠解释；避免丢掉一个包含多件正确事件的长块后，正文看似成功却失去关键动作。

验证场景：已执行伤害与瞬时反应；未经执行的永久断肢；NPC 说谎/引语/往事；“没有成功”与另一人物成功；角色自愿/拒绝的精确归属；同块混有真实结果与越界结果。分别观察正文、appliedOps、告警、调用数和 fallback。本轮只审查源码，未重跑 V06。

### AI-08：多阶段调用的配置与延迟需要以整个回合为单位理解

**类型：已有配置契约 + 未来 DM 运行一致性接缝。**

当前事实：

- app.getAiRequestOptions:9447–9459 每次从当时 DOM / preferences 取 Codex model 与 effort；非 Codex 返回空对象。
- requestGmTurn、Opening、WorldAgency 每次先 ensureAiRequestConfiguration 再取 options；Action/State 取 Auxiliary profile。
- bridge.resolveGenerationOptions:852–856 有意忽略非 Codex 的 Codex UI override。tests/ai-bridge.test.js:848–909 明确断言这项既有契约，不能将它误报成丢模型 bug。
- 但是 callNarrativeModel:1202–1212 重新读取 AI_BACKEND，非 Codex 只向下传 signal；provider config 从 process.env 再解析。
- ActionAdjudicator:333–366 则把完整 options 传给对应 provider。Narrator 的重生成也重新走调用函数。
- 主代理进一步核实设置入口：app.saveAiProviderSettings:8796 起没有 storyBusy 拒绝；:10173 直接绑定保存按钮；projectSessionTurnBusy:562–571 的禁用范围未包含 provider 保存按钮。语言设置 :7996 则有 storyBusy 拒绝。结合各次请求重新读取配置，这形成生成中切换 provider 后，后续请求或 regeneration 可能采用新配置的具体风险；不表示每轮都会切换。

建议：在开始一轮 DM 工作时捕获非秘密的 backend、model、effort、生成语言和相关模式配置；后续本轮的查询、计算、生成与必要 retry 都使用同一份运行配置。凭据继续留在服务端，provider 返回的实际 metadata 同时保留。设置变化影响后续新回合。若未来允许当轮显式升级模型，作为有意行为记录，而非隐式 env 变化。

调用与延迟：目前多类 AI 请求串行，只有必要条件触发。不要冻结未来固定 1 次或固定 5 次。优先消除重复解释同一局势的职责重叠，让 DM 按需要获取事实或使用机制，普通对白/简单场景继续快速完成。通过真实受控回合测总等待、首段可见时间和额外调用的收益，再决定合并哪些能力。

观测缺口：bridge 的 state-trigger-assessment:2262–2273 只设置 busy、调用并返回，没有像 action/narrator/world/opening 那样累加 processUsage.requests/modelAttempts/tokens。因而服务级 usageSnapshot 不能被当作完整游戏调用统计。最小修正应复用现有计数方式覆盖这条路径，不另建日志框架。

验证：Codex/Auxiliary 选择不互相覆盖；Gemini/Agent Platform 仍按已有服务配置运行；同一回合 regeneration 使用相同选择；运行中设置变化是否被禁用或仅影响下轮；所有实际模型调用进入累计指标。

### AI-09：取消已传到 provider，但 Narrator catch 将取消与生成失败一起 fallback

**类型：上层语义接缝；传输取消已实现。**

证据：

- bridge 为每个请求建 AbortController(:1535)，客户端断开/停止 AI/关服务会 abort。
- compatible/Agent Platform fetch 使用合并的 signal；HTTP 超时默认 90 秒。
- runCodexProcess:1074–1152 使用 signal 和 timeout，Windows 终止所拥有的进程树；默认 CLI 生成超时 120 秒。
- generateValidatedNarrative 的 invoke 在 :1076 检查取消，捕获 provider 异常并附加诊断。
- 外层 catch:1223–1247 对所有异常构造 buildSafeFallbackNarrative 并返回 narrativeDraftAccepted:true，包括 signal abort 的路径。
- tests/ai-task-cancellation.test.mjs:10–31 验证关服务确实取消正在运行的 narrate，但没有断言取消后不得得到可接受 fallback。

影响：桥层的“取消”与“模型失败后使用可靠 fallback”没有清楚区分。UI 也许已经拦截过期任务；本附录不推断取消后会实际提交状态。未来 DM 请求可能包含更多中间执行，必须在这个接缝明确停止语义。

最小修改建议：取消直接向上返回 cancelled/abort，不进入生成失败 fallback；单纯超时/服务失败是否采用现有 fallback，按实际已执行结果决定。每次应用候选之前继续做 transaction 与 active request 一致性检查。

保留：进程树清理、signal 传播、busy 释放、同一候选重试幂等。避免新增后台重试队列。

验证：取消发生在首次调用前、模型途中、regeneration 前、结果回来与提交前；观察模型停止、busy释放、无新正文/状态提交、已提交结果的播放可恢复。只需受控 provider，不必真实收费模型。

### AI-10：短期顺畅不等于世界与记忆完整，测试应按真实边界解读

现有测试具有价值，但覆盖对象不同：

| 证据 | 源码实际保护的范围 | 不能由此推出 |
| --- | --- | --- |
| gm-runtime.test.js:488–549 R09 | 投影复用、候选隔离、当前记录保留、legacy clone | 超 80 条正文可长期召回 |
| context-builder.test.js:128 | 预先手工写入 Canon 的第 2 回合约定，50 回合后检索 | 模型会自动提炼和保存所有约定 |
| context-builder.test.js:258–299 F18a | 80 条受控文本、精确来源加权、预算先删除 recall | 超过 retention 的 archive 查询、同义推理和真实长局 |
| ai-bridge.test.js 的一次调用/再生/fallback 用例 | 注入 provider 的结构、调用数与结果路径 | 真实模型的叙事质量、长期自然度 |
| ai-task-cancellation.test.mjs | HTTP/进程取消与 owned child process 终止 | 取消后所有上层提交路径均无 fallback |
| narrative-draft-contract.test.mjs | 明确字符串、否定、主体、伤势等局部边界 | 任意自然语言都能正确归因或判结果一致 |
| ai-bridge.test.js:61 V06 | 明确记录现存断肢漏检 | 产品已接受该效果或该问题已修 |
| ai-narrative-smoke.test.js:1056 | mock fetch 下 Gemini metadata、endpoint和env配置 | 真实云端当前可用、模型效果或运行中设置快照 |
| default-world-ai-task-chain / registry | 导入任务与有效任务的来源/去重路径 | 所有任务模块都实际到达provider、全世界资料完整可读 |

本轮未执行上表测试。未来实现应选能复现本次变化的最小场景，避免把所有旧测试通过当成自由玩法已验收。

## 6. 未来 DM 回合：建议方案与已确认方向分开

以下是实现建议，不冻结模型数量、调用次数、API 或具体先后阶段。已确认的是职责与体验目标。

### 6.1 一条可复用现有模块的回合流程

    玩家行动 + 当前会话版本 + 本轮配置
      → DM 获得当前局面与相关事实索引
      → 必要时读取人物/物品/任务/旧史；必要时计算或掷骰
      → DM 决定实际情境后果，给出世界变化指令
      → 程序校验执行参数、引用与可执行能力，预演/落实候选
      → 程序返回实际结果（已应用、受限、失败及原因）
      → DM/Narrator 依据实际结果完成场景文字
      → 同一事务保存正式变化、文字事实和正文
      → 沿既有播放/结算边界展示

“预演/落实候选”可沿用既有 staged candidate，不意味着模型一调用工具就直接写真实存档。涉及已确认结果的幂等性、事务版本和持久化，继续交给现有 transaction/reducer/save 路径。

首次迁移建议只选一个同时具有普通交谈、NPC反应、任务转折和一两种物品/资源变化的可玩场景。把这条链从头接通，再扩变化类别。不要先把所有世界制度都结构化。

### 6.2 三类信息与职责

| 内容 | 谁决定/解释 | 怎样持久保存或执行 |
| --- | --- | --- |
| NPC 的措辞、误解、胆怯、恼怒、策略、谈判反应 | AI 按局势和人物事实推理 | 普通反应进正文；会影响后续的重要变化保存简短事实 |
| 玩家请求怎样改变故事、任务目标与结局 | AI 解释行动并按情境裁定，尊重玩家重大决定 | 任务当前状态/结局所需字段结构化；最初约定、转折与后果保留文字历史 |
| 政治变化、社会反应、承诺、传闻与人物认知 | AI 区分事实/宣称/未知 | 通常先用带来源的文字事实；只有实际机制依赖才加专门字段 |
| 数量、资源扣除、库存唯一性、身份、位置、死亡、既定状态 | AI 决策指令与程序结果协作 | 程序精确执行、校验范围、幂等保存并返回实际结果 |
| 掷骰、计算、规则查表 | DM 决定何时需要；程序执行请求 | 保存实际随机/计算结果并在本轮复用；retry不重掷 |
| 缺失的奖励/普通物品描述 | AI 可创作，依世界与当时约定 | 稳定ID与确需机制的字段结构化，外观/来历/语义充分使用自然语言 |
| 已发生的历史 | AI 查询和解释，不能随意重写 | 原文持续保存；摘要有来源，事实更正明确撤回/替换 |
| 玩家重大决定、承诺与亲密同意 | 玩家表达，AI识别其意图边界 | 保留玩家输入与实际执行结果；不能由其他角色的行为替代 |

程序校验可以拒绝无效引用、负数量、不可执行的指令或违反已知数据一致性的请求。对一个合理但当前未支持的玩法，返回“哪项机制无法执行”，让 DM 选择实际可行处理；不要把“没有预设模板”直接等同于世界上不可能。

### 6.3 最小上下文方案

初始 DM 上下文建议保留：

- 玩家原始行动与本轮配置。
- 当前地点、可互动人物、关键身体/资源状态、在手物件和当下压力。
- 最近一个连续场景片段，避免重复发送相同尾文。
- 当前相关任务的原约定、已发生转折、现状与未解决事项。
- 一份可查询索引：人物/物品/任务 ID、事实与历史记录的检索入口，不是全部内容。
- 必要的作者风格/世界原则，明确它们是指导还是执行事实。

按需读取先复用现有存储与查询代码。主代理核查的 scripts/world-package.mjs 已提供 WorldPackage 索引构造(:55–62)、getEntity(:69–79，含 GM/public 投影)、searchEntities(:88–113)、relatedEntityIds(:116–132)、getLore(:135–141) 和 getPrompt(:144–150)；ai-bridge:1830 附近已有 /library/worlds/:id/entities 读取路由。这些能力目前不是 DM 工具循环，但可作为只读工具的底座，通常无需先建向量库或通用 RAG 平台。

建议的读取/执行能力：

- read current entity：按稳定身份读取人物/物品/地点的当前事实。
- search/read history：按关键词、实体、任务、turn 或 recordId 查原文和相关摘要。
- read facts：返回 active/retracted 与来源，避免把旧承诺当当前结论。
- compute/check：只暴露游戏需要的计算与随机能力。
- apply/preview changes：只允许受支持的变化指令，返回实际结果。

这些是能力名称示例，不是已冻结 API。可以由结构化 JSON 往返实现，也可以使用 provider 支持的工具调用。模型不需要访问任意本地文件、凭据或用户目录。

### 6.4 文字记忆的最小可用落地

先让重要后果有可信来源，再优化压缩：

1. 本回合原文与执行结果可靠保存。
2. DM 对本回合实际确立的重要事实给简短文字，复用 fact.assert；已经被推翻的事实走明确撤回/替换。
3. 将“当前事实”“曾经发生”“角色声称/传闻”“未确定”在文本/少量必要元数据中区分。
4. 旧正文即使离开 prompt，也可按记录 ID 或检索读取。
5. 摘要在确有上下文或存储压力时生成；保留涵盖范围与来源，失败时继续保留原文。

不要求每回合都新增事件卡、每句都生成 fact、每个政治变化都建立专门数据库。是否保存为重要事实，依据它会不会影响后续理解和执行，而不是机械按句子切割。

### 6.5 叙事与执行的一致性

DM 作裁定后可以生成 provisional prose，但正式接受的文字必须与实际执行结果对齐。最小接口应能表达“请求的变化”和“实际发生的变化”，无需巨大报酬账本。

例如 DM 判定人物愿意给出两件普通物品，程序返回一件已存在且已发放、另一件生成失败。Narrator 必须按这个实际结果展开；不能继续声称两件都到手。若改为先创建缺失物品再发放，整个候选必须保持稳定身份和一次执行。后续领取流程必须能看到已取得内容，避免凭原约定再发一份。

Narrator 的新职责边界应是“不要违背这轮已落实的事实和玩家自主”，而不是“永远只能演出程序预选剧情”。只要 DM 已有可信的变化入口，许多旧 forbidden outcome 文案才有条件缩减。

## 7. 迁移顺序与接口依赖

| 阶段 | 具体修改范围 | 依赖与停止条件 |
| --- | --- | --- |
| 0. 修已证实接线问题 | triggerGuidance 正式消息透传；取消与fallback分流；补齐真实调用计数 | 不改变游戏裁定职责；用定向mock路径确认即可 |
| 1. 确定 DM 决策契约 | 在现有 GM transaction 内明确AI决定与程序执行结果接口；保留旧结构化命令路径 | 选一个可玩场景；完成“决定→执行→读实际结果→正文”闭环 |
| 2. 事实与历史可读 | 当前实体、相关任务、Canon、旧史查询；修正多层相关性裁剪 | 先复用现有字段/文件；证明远于3块和80条的相关事实可找到 |
| 3. 文字后果可存 | DM 保存重要事实/约定/社会变化，原文持续保留 | 与事务、retry和事实撤回契约衔接；不丢旧史，不重复后果 |
| 4. 放开内容与任务走向 | 物品创作、任务目标与另类结局、NPC情境反应 | 由对应领域同步实现数据与执行；当前模板限制不能伪装成世界规则 |
| 5. 迁移旧 gate 与提示词 | 弱化与DM冲突的固定后果分类/白名单；清理重复authority指令；调整Validator | 先有新可信结果来源，再删旧限制；保留必要身份/数量/状态一致性 |
| 6. 实际节奏与阅读验证 | 普通交谈、小型冲突、长局记忆与任务转折 | 观察总等待、调用收益、连续性和阅读吸引力；无需固定模型数 |
| 7. 更复杂战斗与展现 | Narrator/角色独立对话、持续战斗调度 | 遵循Owner回合制方向；布局、资源、调度仍需对应实施设计 |

阶段 0 中“模型配置快照”可与阶段 1 同做。当前 provider 保存入口未发现 storyBusy 保护，语言设置已有忙碌拒绝；修复可复用现有配置对象和忙碌机制，不需要新增锁框架或审批。

接口依赖：

- DM query 读取 session-v2、runtimeContext 与历史来源；它应与 UI 展示 selector 分开，避免“玩家当前可见”误代“DM 可知”。
- 变化指令编译复用 state-ops / reducer；新的能力要同步 schema 与事务，不能让模型绕过正式保存。
- 重要文字事实与任务日志由同一轮实际结果产生；不要让摘要成为另一份权威。
- Narrator prompt 投影与 provider message payload 必须一起改，否则内部 brief 有字段也无法到达模型。
- 旧测试中有意保护的行为应逐项判断是否仍有效；不能为新方向随意放宽有效断言。
- 正式保存与播放时机由事务/UI领域统一处理，本附录不建议回退已实现的“接受后先可靠保存再播放”。

## 8. 后续实施的定向验收清单

以下是建议场景，按实际改动选择；本报告不要求立即全量执行。

| 场景 | 核心问题 | 最小观察结果 |
| --- | --- | --- |
| 简单说话与普通生活 | 是否无谓地进入多次裁定、是否强造事件 | 行动自然进入场景，人物有具体反应，调用数与等待可解释 |
| 一句多动作 | 是否保留玩家顺序并尊重因果 | 后一步读取前一步实际结果；未发生的取得/学习不影响前一步 |
| 旧约定与指代 | DM是否能读到最近3块之外的事实 | 能找到原文/来源，真多义才澄清 |
| 80条之后的回访 | 持久记忆与prompt窗口是否分开 | 旧事可查询，原文无静默丢失 |
| 任务另类结局 | 是否尊重原约定与实际背离 | 日志保留历史，当前状态与实际后果一致 |
| 缺模板奖励 | 内容缺失与执行缺口是否分开 | 新物品稳定保存，后续可查可使用，无法执行的机制如实说明 |
| 原奖励与额外索取 | 是否按情境决定，避免重复发放 | 原约定和实际取得分开，同一实例不重复领取 |
| 谎话/引用/回忆 | Validator是否将话语内容误作世界变化 | 角色可说话，正式状态按实际结果，文本不因关键词误删 |
| 未执行的永久伤势 | 是否仍允许V06同类漏检 | 无正式结果时不写成已发生的不可逆事实 |
| 执行失败 | Narrator是否看见实际失败 | 正文与返回结果一致，没有虚假成功 |
| 取消与重新尝试 | 是否生成可提交fallback或重掷 | 取消无新提交；retry复用已确定结果 |
| 同轮设置变化 | 模型与语言是否有明确快照 | 当前轮一致，后续轮使用新设置，真实metadata可追踪 |
| 触发指导 | 字段是否抵达正式provider消息 | planning/state指导按设计呈现，无丢失或重复注入 |

## 9. 尚未确认与后续调查入口

- 未运行真实模型，因此没有对模型理解率、叙事吸引力、任务自由度或实际等待作量化承诺。
- 未读取用户存档，因此没有推断现有长局是否已经发生80条淘汰、记忆错误或用户资料损失。
- 未查外部 archive 的全部本地持久化实现；当前 AI recall 仅查询 narrative.records 的事实已明确。主代理查 readSaveSnapshot 为 JSON 整状态读取，未见外挂 archive 接入；不能据此宣称整个磁盘不存在历史副本。
- 主代理已确认 provider 保存入口未受现有 storyBusy 禁用范围覆盖；真实切换时序及影响频率未动态验证。模型快照与语言快照应分别核查。
- 当前世界资料的完整可达性需要结合导入、runtimeContext hydration和查询API实施共同检查；本报告没有把Context Builder支持字段当成生产已接入证据。
- 提示词中的内容等级、玩家自主与身份边界是当前契约，DM迁移不能凭自由创作把玩家所说的结果直接当成事实。
- NARRATIVE_STYLE_GUIDE 仍包含播放后才提交、Narrator结构场景变更及Structural Repair等旧描述；与当前Current State和实际代码已有差异。后续修改相关事实时应定点同步，不能用这些旧段落推翻新产品宪法或近期保存修复。
- 真实持续战斗、多人调度、NPC库存/能力、奖励及任务生命周期由对应领域报告展开。本文对其接缝提出方向，不宣称已经完成其实现设计。

本附录的交付是可执行的调查依据与后续修改指南；当前实现、现行测试和产品方向应分别阅读。最先要完成的是让同一轮AI真正拿到相关事实、作出情境决定、看见程序实际结果，并把重要后果可靠保存。
