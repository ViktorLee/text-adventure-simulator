# TAS 全系统代码设计审查与简化建议

日期：2026-10-20  
性质：代码设计审查、定向复现与改进建议；尚未实施修复或重构。  
依据：本地当前工作区源码、相关 Schema、现有测试的夹具与断言、内存复现结果。既有文档用于导航，结论以本轮读取的代码为准。

## 1. 给 Owner 的结论

当前最需要解决的是“行动、实际状态、叙事和界面之间能否对应起来”。已经发现可复现的关键效果丢失，以及增加失败机会和维护成本的结构问题。继续增加通用校验层，无法自动解决这些问题。

本轮确认：

1. 技能的费用被判为付不起或来源不合格时，代码会剔除费用；攻击可以继续成功，造成伤害，法力保持原值。
2. 一个结构校验通过的角色，即使有名为 Health 的数值，只要缺少指定生命角色标记，就可能出现攻击检定成功而没有伤害操作。
3. 技能描述中的费用没有自动成为固定规则；模型没有提供有效费用提案时，可以完全没有扣蓝操作和相关诊断。
4. 当前叙事播放先于正式持久化和状态替换。读完／推进完对白前，玩家看到的故事结果与正式状态存在时间差。
5. 任务完成到实际奖励到账的生产链仍有缺口。
6. 普通物品获取、AI 响应的附属字段、重复整份 Session 检查、旧新模型适配和样式累加，均有明确的简化空间。

建议优先修正费用与效果的完整性，并明确执行成功的含义；随后整理一次行动的实际链路。当前已有可复用的规则、状态、事务和展示模块，适合按功能逐段改进。

“简约、现代”的判断标准：状态来源更少，关键流程更短，同一条规则只维护一处，失败原因与玩家行为有关；一个小功能的实现规模应与它真正承担的职责相称。

## 2. 审查范围与证据强度

### 2.1 本轮做了什么

- 盘点 src、scripts、schemas、tests 的文件分层与入口。
- 沿玩家行动、攻击／技能费用、状态变化、叙事生成、状态提交、保存、结算、前端读取追踪实际调用。
- 检查 NPC 行动、任务与事件推进、普通物品取得、世界导入与开场、上下文与记忆、翻译和地图入口。
- 读取 HTML 与 CSS，核对组件组织、样式覆盖与全局模块装配。
- 用现有测试夹具的数据形状构造临时内存 Session，调用真实 Resolver 与 Reducer，比对费用、伤害和状态结果。
- 检查现有测试的部分组织与断言方式，区分底层规则通过与实际玩家体验成立。

本报告是覆盖主要子系统的架构与关键路径审查。没有逐行证明整个仓库不存在其他缺陷；覆盖深度见第 8 节。

### 2.2 证据标签

| 标签 | 含义 |
| --- | --- |
| 复现 | 本轮在隔离内存输入下实际运行并观察到结果 |
| 静态确认 | 当前代码有明确分支／调用关系；没有运行相应整条产品路径 |
| 设计取舍 | 现有行为可以解释，但与目标体验不匹配，改变时应明确新的产品语义 |
| 待实测 | 有具体风险和检查位置，尚不能认定 Owner 现场问题由它引起 |

优先级 P1 表示直接影响核心玩法或结果可信度，应先处理；P2 表示显著的结构／体验改进；P3 表示结合后续任务渐进处理。优先级不代表所有建议已获实施授权。

### 2.3 本轮边界

没有改动产品 JS、CSS、HTML、Schema、依赖和测试；没有读写真实存档、用户世界包或凭据；没有调用真实模型，没有做浏览器视觉验收，没有运行全量测试或构建。定向复现没有经过 HTTP、完整 GM、Narrator 和浏览器，因此证明的是所列条件下真实规则与状态模块的行为，不能给出 Owner 游戏中出现这些条件的频率。

SDL 索引报告派生结构陈旧，本轮未刷新；使用符号定位和源码片段核对关键关系，未把自动生成的符号摘要或调用图当成行为证明。

## 3. 核心问题清单

| ID | 优先级 | 问题 | 证据 |
| --- | --- | --- | --- |
| R01 | P1 | 无法支付或无效来源的费用被丢弃，攻击仍成功 | 复现 |
| R02 | P1 | 模型省略费用时技能可不扣资源；固定消耗缺少稳定归属 | 复现＋设计缺口 |
| R03 | P1 | 生命标记缺失时有成功检定而无伤害 | 复现 |
| R04 | P1/P2 | 播放完成才提交正式状态，反馈与保存绑定 | 静态确认＋设计取舍 |
| R05 | P1 | 任务完成可没有实际奖励操作 | 静态确认 |
| R06 | P1/P2 | 与当前动作无关的附属字段缺失能阻断整次行动 | 静态确认 |
| R07 | P2 | 普通物品取得依赖最新文本、重试快照与连续审计链 | 静态确认＋设计取舍 |
| R08 | P2 | 多次状态预演重复复制、校验整个 Session | 静态确认；耗时待测 |
| R09 | P2 | v2 主路径仍转换旧模型再进入旧编排 | 静态确认 |
| R10 | P2 | 部分附加系统失败降为无动作，诊断与玩家反馈脱节 | 静态确认 |
| R11 | P2 | 长期存储同时保留状态、审计、重试上下文；同步整档写入 | 静态确认；规模影响待测 |
| R12 | P2 | 前端巨型入口、手动刷新与样式后置覆盖 | 静态确认 |
| R13 | P2 | 基础交互尚有不同实现，统一组件的覆盖不完整 | 静态确认；视觉表现待测 |
| R14 | P2 | 现有测试容易证明局部合同，却未必证明完整玩法 | 测试抽样＋本轮复现 |
| R15 | P3 | 主入口全局脚本装配与生产目录命名增加接手成本 | 静态确认 |

## 4. 资源与战斗：最先修的部分

### R01 — 费用验证失败后，攻击仍可免费执行

位置：

- [rule-resolver.js](../../src/runtime/rule-resolver.js)，compileMechanicalProposal，约 1104–1201 行。
- 同文件 resolveTurn，约 1980–2005、2169–2184、2220 行附近。

现有流程：

1. 模型提案包含 resourceCosts。
2. 编译器检查角色、资源、引用来源和是否付得起。
3. 检查不通过时写入 diagnostic，然后 continue，剔除该费用。
4. 调用方继续完成攻击检定和伤害计算。
5. 剩下的有效操作仍可提交。

这意味着一个动作的“必要成本”和“有利效果”没有被绑定为不可分割的决定。

本轮复现：玩家 10 点法力，提案要求 99 点；结果为 allowed、critical-success，敌方生命从 20 降为 12，玩家法力保持 10。诊断为 mechanical-proposal-cost-unaffordable。费用来源仅指向技能而缺少 mechanics-source 时也得到类似免费攻击，诊断为 mechanical-proposal-source-invalid。

最小改法：

- 在现有费用编译结果中区分“可省略的建议”和“动作成立所必需的成本”。
- 必需费用不能成立时，让整个相关 Attempt 返回 blocked／待澄清，或明确选择已定义的另一种动作。
- 在既有 resolver 内先检查成本，再产生效果；保留已有 Reducer 原子批处理。
- 原因应投影给玩家，例如“法力不足”，无需让玩家理解 sourceRefs。

行为变化：这是修复错误执行，需要更新对应预期。不能作为纯内部重构悄悄改变。

验收：成本有效则费用和效果共同生效；成本不足则按新规则整体阻止；重试不重复扣除；失败检定是否花费按技能定义决定。

### R02 — 技能描述和固定消耗之间缺少稳定连接

位置：compileMechanicalProposal 在 proposal 缺失时返回空 costs；resolveTurn 只从编译后的 costs 构建 resource.adjust。

本轮夹具中的技能描述明确写着 Costs 3 mana.，但未提供 mechanicalProposal 时，伤害正常、法力不变、没有费用诊断。此结果证明当前费用执行依赖结构化提案；不能据此声称任意描述都应被自动解析成相同规则。

设计问题：一个反复使用的固定技能，其基本消费规则容易取决于模型每回合是否重新提及、是否引用正确。

建议：

- 对已定义技能／物品，优先沿现有世界导入与规则描述路径得到固定机械字段，并绑定稳定 ID。
- Runtime 根据技能 ID 读取费用。AI 主要负责识别“玩家用了哪个技能、针对谁、如何使用”。
- 确实需要临场裁定的特殊费用才进入提案路径。
- 如果某技能仅有描述、缺少可执行定义，应让内容兼容性结果明确表达这一点，避免展示得像完整实现。
- 首先支持当前实际需要的常见费用字段；不要为此建设任意公式语言或规则编程平台。

对“所有技能都必须消耗法力”的假设应保持克制；免费技能是合法玩法。关键在于已定义的固定费用必须可靠。

### R03 — 缺少生命标记时，“成功攻击”可以没有伤害

位置：

- [rule-resolver.js](../../src/runtime/rule-resolver.js)，combatDamageOps，约 631–752 行。
- [story-start-compiler.js](../../src/runtime/story-start-compiler.js)，canonicalWorldHealthResource，约 225–248 行。
- [ui-selectors.js](../../src/runtime/ui-selectors.js)，healthAuthority。
- [session-v2.js](../../src/runtime/session-v2.js)，validateSessionV2。

伤害生成需要目标恰好有一个 resourceRole === 'health' 的资源。生命角色缺失、重复或不满足相关条件时，函数返回空 ops 和诊断。

本轮复现：保留目标 Health 20/20，仅删除其 resourceRole。Session 校验仍通过；攻击 critical-success、法力 10→7，但目标生命保持 20，诊断为 combat-health-authority-unavailable。

这里有两层问题：

- 结构有效的角色不一定具备可执行战斗所需的数据。
- 攻击检定成功与伤害成功生成使用不同判据，必须在玩家结果中明确区分。

建议在世界加载／角色实例化的真实边界完成生命角色的确定，沿用明确的世界 isHealth 定义。含糊情况集中处理一次。进入需要数值结算的战斗时，角色应已具备所需数据；无法建立时返回明确的能力限制或合法的叙事结果。

避免在每次攻击时按名字猜测生命值，也避免把所有 NPC 都强制做成完整战斗角色。关键是让“可被数值攻击”成为可判断的状态。

验收：具备战斗数据的目标正常扣血；无战斗数据的目标有明确结果；免疫、护甲减为零、未命中等情况分别解释。检定成功不自动表示产生数值伤害。

### 4.1 本轮复现表

共同条件：真实 createSessionV2 → resolveTurn → applyStateOps；玩家法力 10，目标生命 20，技能伤害 5，固定种子得到 critical-success，因此实际伤害为 8。所有输入均通过 Session 结构校验。

| 输入变化 | 行动结果 | 目标生命 | 玩家法力 | 关键诊断 |
| --- | --- | --- | --- | --- |
| 有效费用 3 | allowed / critical-success | 20→12 | 10→7 | 无 |
| 未提供费用提案 | allowed / critical-success | 20→12 | 10→10 | 无 |
| 费用 99，无法支付 | allowed / critical-success | 20→12 | 10→10 | cost-unaffordable |
| 费用仅引用技能，缺 mechanics-source | allowed / critical-success | 20→12 | 10→10 | source-invalid |
| 删除目标生命角色标记 | allowed / critical-success | 20→20 | 10→7 | health-authority-unavailable |

这组对照证明基础写入模块能够扣除数值，缺口在动作构建／编译与结果表达。Owner 现场还可能叠加播放时序、旧数据或 UI 刷新问题，不能用本表排除它们。

## 5. 回合、校验与玩法完整性

### R04 — 叙事播放与正式提交绑定

位置：

- [turn-controller.js](../../src/runtime/turn-controller.js)，execute、present、persistAndApply，约 134–290 行。
- [app.js](../../src/app.js)，presentPreparedTurn，约 6873–6903；playPreparedNarrative，约 7206–7215；playPreparedSessionAction，约 7615–7770。

实际顺序：

~~~text
规则计划 → Narrator → 校验／候选状态
→ 播放全部叙事段落 → 持久化 → 替换正式 Session → 刷新／结算
~~~

playPreparedNarrative 的 Promise 在 openBeatQueue.onComplete 才结束。正式状态因此等待玩家推进完叙事。保存失败还会留下 recoverable-save-error，需要恢复流程。

影响：

- 在播放期间看到攻击结果，正式血条可能仍使用旧状态。
- 用户阅读速度成为提交耗时的一部分。
- 播放、状态、保存、重试互相牵制，增加错误恢复分支。

建议采用明确的两阶段体验：规则与已接受文本生成后，提交一次；播放从已提交回合读取。Narrator 与角色对白继续独立呈现。跳过、关闭和重新播放只影响播放进度。

这是产品与事务语义调整。实施时必须重新定义“放弃回合”“重试叙事”“刷新后恢复”，不能只交换两个函数的位置。可以先改善当前 UI 的待提交提示，再实施完整分离。

### R05 — 任务完成与奖励到账尚未接通

位置：

- [trigger-runtime.js](../../src/runtime/trigger-runtime.js)，compileProgressionEffects，约 305–361。
- [quest-lifecycle.js](../../src/runtime/quest-lifecycle.js)，planQuestTerminalProgression，约 131–179。
- [现有修复记录](../tas/TAS_REPAIR_EXECUTION_PLAN.md)，§6.4。

quest-progress 调用 planQuestTerminalProgression 时不传 rewardOps。检测到模板含 rewards 时追加 quest-reward-unsupported，但可以保留任务完成操作。底层生命周期模块支持传入奖励操作，真实来源转换存在缺口。

建议把现有内容中实际出现的奖励种类直接接入已有 inventory/resource 等操作；完成与实际奖励的成功状态一起表达。无法识别的奖励应有明确的未发放结果，不能借 completed 标记推断到账。

历史存档不能仅凭 completed 自动补发；必须根据实际奖励证据避免重复。

### R06 — 附属元数据成为所有行动的失败前提

位置：[ai-bridge.mjs](../../scripts/ai-bridge.mjs)，extractAssessmentAgency 约 59–76、extractAssessmentSoftItemAcquisition 约 102–172、响应处理约 2085–2148。

- 每个 Assessment 必须显式带 agencyClasses。
- 每个 Assessment 必须显式带 softItemAcquisition；即使没有拾取物品也要给 null。
- 缺字段进入 extractionErrors，随后 HTTP 422，尚未进入检定或生成 StateOps。

这会把新功能的元数据要求扩散到其他动作。攻击、观察等动作也承担了物品获取协议的失败成本。

建议按能力与动作需求验证：普通非获取动作缺省的“无物品获取提案”可在明确边界规范化；真正拾取动作才要求获取来源。影响玩家自主行为的字段需要保留保护目的，但可从已经解析的行动中明确推导或仅在相关情况下要求，避免另一个容易漏填的平行字段。

不可机械地把所有缺失值都补空。关键是判断当前字段是否影响该动作的安全执行和玩家意图；必要信息缺失仍应澄清。

### R07 — 普通拿取物品过度依赖文本与审计结构

位置：[gm-runtime.js](../../src/gm-runtime.js)，eligibleSoftPropSources，约 575–608；以及 Bridge 的精确引用验证。

候选只来自最后一个普通回合；依赖 narrativeRetrySnapshot、相同位置、连续事务 revision、无 player.move、唯一 block ID、长度限制等。当前最多提供四个合格旁白块。

直接后果：来源文本存在不代表仍可拿取；玩家先说一句话，再拿更早提到的东西，可能已经不满足候选条件。长段落、开场物品、同回合发现并获取等也有覆盖限制。

建议对已被游戏确认、需要后续交互的少量场景物品，使用现有实体／物品状态建立轻量、稳定的身份与位置。来源文字保留为说明和追溯资料。物品取得看“物品是否存在、当前是否可取”，减少每次回溯完整文本证明。

实施从普通单件物品开始；无需将所有背景名词实体化。需要保留物品已拿取、已消耗、位置变动与数量的可靠性。

### R08 — 同一回合重复预演和全量 Session 校验

位置：

- resolveTurn：先 validateStateOpBatch，再 reducer.applyStateOps 进行 preview。
- prepareTurnV2Staging：再次 applyStateOps，生成 pre-trigger-preview。
- stageTurnV2：最终再次 applyStateOps。
- applyStateOps：每次 clone 输入、validateSessionV2、校验批次、clone 工作状态、执行后 validateSessionV2。
- stageTurnV2 添加叙事等内容后再次 validateSessionV2。

这些调用中的输入并非始终相同：触发器、人物出现和叙事记录会改变候选。因此不能按“出现三次”直接删去两次。问题在于多个阶段使用同一个重型“完整应用＋整档验证”入口，承担了本可以区分的工作。

建议：

1. 在输入加载／模型输出边界完成结构规范化。
2. Resolver 对当前受影响角色、资源和操作做局部可执行性检查。
3. 在本回合中维护一个明确的候选状态，后续触发器基于该候选继续计划。
4. 复用相同阶段已得到的结果；最后提交前检查组合后的必要不变量。
5. 保持错误发生时整个批次不留下部分状态。

本轮没有计时，不能说它是主要卡顿来源或承诺提速倍数。优先减少重复调用与复制次数，随后针对真实长档量一次相关路径。

### R09 — 新运行时依赖旧模型投影

位置：[gm-runtime.js](../../src/gm-runtime.js) beginTurnV2 约 2944 起；[session-runtime.js](../../src/session-runtime.js) projectSessionV2ToLegacy 约 1212–1283。

v2 入口显式要求旧模型投影，再调用 beginTurn 创建 narrativeTransaction，最后补充 v2 的规则和上下文。投影复制角色、库存、叙事记录和事务记录，并保留两套字段命名。

建议首先将仍有价值的 NarrativeBrief 构建逻辑提取为直接读取当前 Session 的函数，再让 v2 主路径使用它。旧存档转换集中于加载边界。每移除一条适配路径，同时移除其只服务该路径的投影字段和重复测试夹具。

不应凭名称删掉整个 session-runtime；其中仍有真实使用的会话、加载与数据整理功能。

### R10 — “附加功能失败→无动作”缺少体验上的区分

位置：

- app.js stageTurnV2WithTriggers：语义触发器请求异常降为 null。
- app.js playPreparedSessionAction：World Agency 非取消错误被捕获后使用空计划。
- npc-turn-planner.js planNpcTurn：无法规划／没有合法提案时返回 null proposal。
- status-lifecycle.js：不支持或不合法的周期效果记诊断后跳过。

这种降级能让主流程继续，值得保留可恢复性；但当附加功能承担敌方攻击、关键任务推进或持续伤害时，无声跳过会变成玩法缺失。

建议只把纯装饰、可有可无的结果当作可静默省略。对战斗回合、明确任务事件和关键状态效果，将结果分为已执行、合法无效果、暂时失败。错误进入一个统一且简短的反馈入口，能够只重试受影响步骤时复用既有结果。

这不要求每次异常都弹窗，也不要求叠加自动重试。允许继续的情况必须与玩家能理解的语义一致。

## 6. 长期状态、前端与维护成本

### R11 — 长档成本需要按真实增长来源处理

位置：

- state-reducer.js applyStateOps，约 579–627：追加 appliedOpIds 与 auditRecords，检索并比较已执行操作。
- gm-runtime.js stageTurnV2：叙事记录保留最近 80 条，每条带 narrativeRetrySnapshot。
- session-runtime.js projectSessionV2ToLegacy：复制事务与叙事记录。
- atomic-guard.js persistStrictCandidate，约 173–182：整份 JSON.stringify 后同步 storage.setItem。
- app.js persistSessionCandidateStrict：使用 localStorage。

在已检查的这些路径中，事务账本继续追加，叙事有 80 条上限；不能把“正文最多 80 条”理解为整份会话大小有上限。审计记录还参与物品来源和幂等判断，直接裁剪会改变行为。

风险：长档每次复制、验证和序列化的成本上升，达到浏览器存储限制时提交失败。尚未用 Owner 长档测量实际耗时和大小，也未证明其是当前卡顿主因。

建议先明确每类历史的用途和保留周期：可见故事、可重试回合、必要幂等信息、调试明细分别处理。只在有对应恢复语义时压缩历史。存储迁移需要测量支持，避免立即引入多种并行存储真相。

Web Storage 的同步特性有平台文档依据；将大型高频状态写入移出主线程阻塞路径是后续可评估方向。参见 [MDN Web Storage API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API)。

另一个产品问题是重要故事事实与长期记忆的承接：正文裁剪后，摘要／记忆必须真的有消费者。当前上下文构建有选择与预算功能，不能仅凭这些功能名认定长篇记忆已经完整。

### R12 — 前端集中职责与后置样式覆盖

主要证据：

- app.js 同时承担创建角色、世界选择、资源图标、翻译、存档、行动调度、地图、人物、日志和对白。
- styles.css 的 .settings-modal 在约 655、3398、4920 行分别定义；早期 fixed 与后续 relative 等属性靠级联覆盖。
- .current-objective 在约 416、1153、1799、2319、2759 行有多段全局定义。
- 资源和对白样式既有基础定义，也有多段页面特例。

这证明维护成本高、修改容易受远处规则影响；重复选择器本身不等于渲染错误。没有运行浏览器，无法据此列出某个视口的像素缺陷。

建议沿已经存在的功能边界拆分：应用装配、回合交互、人物／库存、地图、资料库／设置、叙事播放。先把纯展示函数与业务操作分开，让它们接收明确输入。避免将巨型 app.js 原样切成几个仍共享全部变量的文件。

样式整理按组件收敛有效规则，保留必要的主题／响应式变体。新规则应回到所属组件；用变量表示颜色、字号、间距和层级，减少追加覆盖。

### R13 — UI 一致性与状态刷新需要统一

已有可用基础：

- createResourceMeterRow 可共享资源条。
- renderPortraitPresentation / presentation-resolver 可共享头像来源和缺图行为。
- ui-selectors 提供当前状态投影。
- 部分库存、技能、能力卡已共享 expandable-card 语言。
- CSS 已有主题变量与多主题定义。

仍有问题：

- settings-modal、portrait-editor-modal、world-detail-modal、quick-sheet、detail-sheet 分别组织容器、显隐和样式。
- 多处直接设置 DOM 和手动调用刷新函数；回合结束刷新散落在 finalize、refreshPreparedSessionLocationPresentation 等函数。
- finalize 直接 renderSceneCast，而位置展示刷新又再次 renderSceneCast；这条重复调用可以局部整理。
- 人物详情与卡片的更新入口需具体核对。已确认主流程会刷新小队与场景卡，不能把“所有血条都没有刷新”作为结论。已打开的详情页是否同步是待浏览器复现项。

建议形成少量基础组件：按钮、表单字段、卡片、弹层、资源条、结算条、Narrator 段落和角色对白。共享外观、状态和交互约定。页面传数据，组件负责呈现。一次成功提交通过一个明确的刷新入口更新相关视图，无需每处业务操作记住全部 DOM。

涉及弹层时可评估原生 dialog；它提供模态与焦点相关的浏览器行为，但切换会影响已有关闭、嵌套、播放和样式，需要按组件验证。[MDN dialog](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog)

### R14 — 测试需要围绕完整结果重新选择断言

现有测试覆盖了状态操作、原子提交、去重、恢复、NPC、物品和资源等，提供了可复用基础。不能根据文件多或历史 PASS 数量推断玩家体验已成立。

本轮使用现有夹具形状和真实模块，仍能得到“昂贵攻击免费成功”“缺生命标记时成功无伤害”。说明仅验证无效提案被剔除、输出符合 Schema 或某个模块不崩溃，可能保护了当前不理想的行为。

建议保留最有价值的整体断言：

- 同一动作的成本、效果和状态变化相互一致。
- 玩家可见结果与正式状态一致。
- 必要条件失败时不会只留下有利结果。
- 读档、重试和重复点击不重复执行。
- 已有明确免费技能、合法零伤害和无效果动作仍正常。

未来修复前选一个失败案例即可。无需因报告建立大批通用测试或再次全量验收。UI 真正改动后，检查受影响的角色面板、结算和保存恢复路径。

### R15 — 模块装配与生产目录表达

index.html 约 728–777 行按顺序装配一系列全局脚本；模块通过 globalThis/window.TextAdventure* 或 CommonJS 的双入口共享。增加模块要同时考虑依赖顺序、浏览器全局和 Node 测试。

scripts/ai-bridge.mjs 是正式服务；scripts/refactor/world-ir-compiler.mjs 仍服务正式世界导入。这些命名增加接手歧义，上一轮仓库地图已经补充说明。

建议在明确迁移任务中使用显式模块依赖，并同步浏览器入口、Node 使用者和发行清单。原生 ES Modules 是可采用的基础能力，浏览器支持并不要求为了模块化引入大型框架。[MDN JavaScript modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules)

当前项目只有少量开发依赖，问题主要来自应用内部职责与状态流。没有证据表明单纯更换框架就能修好规则和资源问题。

## 7. 应当保留与收敛的设计

| 现有设计 | 判断 | 处理建议 |
| --- | --- | --- |
| canonical Session | 保留 | 继续作为正式状态来源，减少为展示和旧路径制造的中间状态 |
| Reducer 批量变更 | 保留 | 保证费用、伤害、库存和关键状态同批成立 |
| 实际 appliedOps / operationTransitions | 保留 | 作为结算和动画的依据，表达实际变化与合法零效果 |
| 保存失败可恢复、重复执行去重 | 保留 | 简化调用方，防止重复扣除或发放 |
| 完整输入结构校验 | 保留在边界 | 加载世界、存档、外部模型响应需要明确边界 |
| 每个内部阶段整档复查 | 收敛 | 改为真实受影响不变量与一次最终检查，先核实不同阶段的数据变化 |
| AI 对固定规则的逐回合解释 | 收敛 | 固定技能／物品规则在内容进入运行时时确定 |
| 自由文本行动 | 保留 | 与快捷按钮共享同一执行路径 |
| 独立 Narrator 与角色对白 | 保留并改善 | 作为表现层读取已接受结果，减少对提交的反向控制 |
| 主题变量、资源条、头像解析 | 复用 | 用现有基础统一组件 |
| 所有机制都以来源引用失败为整体阻断 | 调整 | 按当前行为必要性和输入可信边界处理 |
| 旧模型投影 | 逐步缩减 | 提取仍有效功能后，让主路径直接消费当前模型 |

“删除校验”不能成为唯一改进目标。应当减少不产生实际保证的检查，并补齐目前缺少的结果完整性。例如费用有效与伤害存在都要被同一次行动处理；检查再多的字段格式也无法替代这项保证。

## 8. 子系统覆盖与后续注意

| 子系统 | 本轮检查入口 | 本轮结论／覆盖深度 |
| --- | --- | --- |
| 玩家行动、攻击、技能费用 | rule-resolver / combatDamageOps / compileMechanicalProposal | 深入追踪并复现，优先修 R01–R03 |
| 物品、装备、资源上限 | resolveItemUse、Reducer、resource-authority 接口 | 物品消费已有同批处理；普通获取另有 R07；未遍历所有装备组合 |
| 状态、死亡、冷却 | status-lifecycle、生命角色判定、ability.use 生成 | 现有机械回合驱动可复用；不合法效果可能被跳过，未证明所有状态失效 |
| NPC 与 Living World | planNpcTurn、app 的 agency 请求与应用入口 | 提案失败／无合法提案可不行动，当前单次规划返回首个合法提案；完整群体战斗需另设规则 |
| 任务与事件／触发器 | compileProgressionEffects、quest lifecycle、staging | 完成与奖励缺口确认；语义请求失败会降级 |
| 开场、世界导入、角色数据 | world-ir-compiler、importer、WorldPackage、canonicalWorldHealthResource | 内容进入运行时应建立能力条件；未读取 Owner 原始世界数据，未做新导入运行 |
| 叙事和上下文 | context-builder、prompt compiler、draft contract、Bridge | 已有预算、压缩与归一化；元数据硬失败与回合等待值得收敛 |
| 记忆与长档 | 80 条正文保留、retry snapshot、audit、context selection | 数据保留用途混在 Session；未做真实长档耗时测量 |
| 事务与保存／恢复 | turn-controller、atomic-guard、library-manager | 原子与恢复基础有价值；播放先于提交、同步整档写入有代价 |
| 前端状态与表现 | app 角色／资源／回合／地图入口、selectors | 有共享展示函数，刷新手工编排；未进行浏览器视觉验收 |
| 样式与界面一致性 | styles.css、index.html | 确认后置覆盖和多种容器实现；具体视觉偏差仍需目标页面复核 |
| 翻译与资源图标 | display-localization、view.refresh、库持久化入口、资源条 | 已与正式数值相对分离；本轮没有建立翻译／图标导致不扣血的证据 |
| 地图与旅行 | mapCanTravel、Resolver 的 move/travel 分支、位置刷新 | UI 入口和正式移动已有分层；未新增“移动一定有错误”的判断 |
| 服务与工具 | ai-bridge、library-manager、world-package、脚本／发行职责 | 生产边界存在，但服务入口与工具目录需要更明确；本轮非网络安全专项审查 |
| 测试与契约 | 文件分层、相关夹具、资源／事务测试抽样、运行复现 | 局部保证丰富，整体玩法预期需要更清楚；没有宣称所有测试已审完或已运行 |

## 9. 建议的最简实现方向

### 9.1 保持一个清楚的执行流程

~~~text
玩家输入／按钮
  → 识别动作与目标
  → 读取已定义规则，必要时作一次临场裁定
  → 计算同一动作的费用、效果与结果
  → 在候选状态上处理本回合必要事件
  → 接受叙事并提交
  → UI、结算、Narrator 与角色对白读取同一结果
~~~

这是目标职责关系，不要求创建七个新模块。能在已有 Resolver、Controller、Reducer 和投影函数中简化，就直接修改这些位置。

### 9.2 固定规则与自由行动共用结果结构

固定技能、物品、装备使用稳定的内容定义。自由文本识别出同样的动作后走同一执行路径。需要临场裁定时，只补当前缺失的信息。

结果至少能回答：是否执行、为什么、实际改了什么。沿用现有操作与 transition 字段，避免再建立一套并行事件系统。

### 9.3 校验集中在真实边界

| 时机 | 主要检查 |
| --- | --- |
| 导入／加载世界与存档 | 数据形状、引用、可执行能力与版本 |
| 接收模型输出 | 结构、当前动作必需信息、目标绑定 |
| 计算动作 | 成本可支付、目标可用、规则适用 |
| 组合回合结果 | 必要效果完整、没有相互冲突的操作 |
| 最终提交 | 当前 revision、批次一致性、保存结果 |
| 展示 | 消费既定结果，处理缺图和格式等展示问题 |

输入从不同信任边界进入时可以再次检查。相同内部数据通过不同函数层不应自然产生一整套重复检查。

### 9.4 前端统一用现有基础发展

先统一同一功能在不同页面的资源条、按钮、卡片、弹层和错误反馈，再选择是否迁移框架。集中状态刷新与组件输入，比更换语法优先。

CSS 可以用明确的层级区分基础、组件、主题与状态；迁移前需要处理现有未分层规则的优先级，不能简单把新规则包进 @layer 期待自动覆盖旧规则。[MDN @layer](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@layer)

将同一组件的最终规则归拢，并删除已经被替换的旧声明，才能减少维护负担。

### 9.5 为未来战斗留下有限边界

战斗需要一个明确回合结果，包含行动者、目标、消耗、伤害／治疗、状态、移动与结算。现有 StateOps 可以继续承担正式变化。Narrator 与对白根据该结果演出。

Three.js／Godot／Unity 的选择仍属于未来表现与开发方式决策。当前优先解决结果完整性；只要正式规则与表现层清楚分开，后续视觉升级就不需要重写费用和生命逻辑。本报告没有新增引擎选型结论。

## 10. 建议实施顺序与完成标准

### 第一阶段：恢复基本玩法可信度

范围：费用丢失、伤害生成前提、完成与奖励、关键缺字段失败。

先用本报告的内存案例固定问题，再选择一个实际世界中的对应路径验收。完成标准是玩家能稳定看到资源变化，失败也有准确结果；不以新增校验数量为指标。

### 第二阶段：整理一次行动的真实链路

范围：重复预演、旧模型投影、错误与降级、播放与提交的职责。

把明确重复的工作消掉，保留真正不同的数据阶段。涉及提交顺序时，同步定义刷新、取消、重试和读档体验。完成标准是单条路径能直接解释，一次行动只产生一次正式结果。

### 第三阶段：统一界面和状态反馈

范围：资源／人物信息、结算、弹层、按钮、Narrator、对白。

以现有最成熟组件为起点统一其他页面。完成标准是同类交互一致，已经打开的视图能正确更新，局部修改不需要追踪多处远端 CSS 覆盖。

### 第四阶段：按测量处理长档和性能

检查一个具有代表性的长档，区分模型耗时、数据处理、保存、渲染和人为阅读等待。只有明确瓶颈才引入缓存、异步存储或更进一步的状态结构变化。

### 控制代码规模的具体原则

- 新增职责必须有当前实际使用者。
- 重构替换旧路径时同时移除该范围内的旧实现。
- 固定规则优先使用普通数据和直接函数。
- 相同领域规则集中维护，页面不复制规则判断。
- 优先删掉不再需要的转换与中间状态。
- 测试保护行为，不固定无意义的内部步骤。
- 不设机械的文件行数上限；以能否独立理解、修改影响是否局部作为判断。

## 11. 实际验证与剩余不确定性

本轮实际执行的是第 4.1 节五组内存对照，调用真实 Session 创建、Resolver 和 Reducer；全部正常结束，结果已列出。它们复现了费用过滤后继续攻击和缺少生命标记时无伤害。

静态确认了生产入口、费用编译、伤害生成、任务奖励消费者、附属字段 422、播放先于提交、重复预演、旧模型转换、存储与样式覆盖。

仍未确认：

- Owner 实际游戏中每次不扣血／蓝的具体触发条件和占比。
- 模型实际响应漏字段或生成错误绑定的频率。
- 当前打开的人物详情页是否存在特定刷新缺陷。
- 长档卡顿中模型、校验、复制、存储、DOM 各占多少。
- 世界内容是否普遍缺少生命标记或固定费用定义。

这些未知项不影响已复现问题的成立，也不需要通过全量重写来解决。后续修复应围绕明确案例逐项收敛。

## 附录 A：复现脚本

在仓库根目录，用 Node 的 ESM 输入执行下面代码。所有数据只存在于进程内，不启动服务、不调用模型、不访问存档、不写入文件。技能描述是本轮特意设置的测试条件，不代表已读取某个用户世界。

~~~js
import { createRequire } from 'node:module';
const require=createRequire(process.cwd()+'/review-probe.cjs');
const sv=require('./src/runtime/session-v2.js'), resolver=require('./src/runtime/rule-resolver.js'), reducer=require('./src/runtime/state-reducer.js');
const timestamp='2026-10-20T00:00:00.000Z', targetId='npc:guard', abilityId='ability:fire';
function makeSession(){return sv.createSessionV2({
sessionId:'session:review',timestamp,
worldRef:{id:'world:test',title:'Review fixture',version:'1',hash:'test',sourceLanguage:'en',narrativeLanguage:'en'},
settings:{uiLanguage:'en',narrativeLanguage:'en',experienceFocus:'exploration',gameIntensity:'standard'},
player:{id:'player:hero',name:'Hero',hardFacts:[],capabilities:{canMove:true,canSpeak:true,canRespond:true},attributes:[],skills:[{id:'skill:attack',name:'Attack',modifier:20}],abilities:[{id:abilityId,name:'Fire',description:'Costs 3 mana.',damage:5,cooldown:0}],resources:[{id:'hp',name:'Health',resourceRole:'health',current:20,min:0,max:20},{id:'mp',name:'Mana',current:10,min:0,max:10}],statuses:[],inventory:[],equipment:[]},
actorInstances:[{instanceId:targetId,templateId:'template:guard',name:'Guard',presence:'present',locationId:'loc',areaId:'area',hardFacts:[],capabilities:{canMove:true,canSpeak:true,canRespond:true},resources:[{id:'hp-npc',name:'Health',resourceRole:'health',current:20,min:0,max:20}],statuses:[],relationships:{},knowledge:[]}],
locationState:{currentLocationId:'loc',currentAreaId:'area',visitedAreaIds:['area'],discoveredLocationIds:['loc'],sessionAreaOverlays:{}},
scene:{areaId:'area',actorInstanceIds:[targetId],actorInteractionModes:{[targetId]:'present'},unresolvedEventIds:[]},quests:[],canon:{facts:[],events:[],unresolvedThreads:[],memorySummaries:[]},narrative:{records:[]}
});}
function run(label,{cost,missingHealth=false,amount=3,sourceRefs=['mechanics@1']}={}){
const session=makeSession();if(missingHealth)delete session.actorInstances[0].resources[0].resourceRole;
const assessment={status:'check-required',consequenceFamily:'attack',normalizedIntent:{action:'attack',execution:'execute',targetId},targetRefs:[{id:targetId,kind:'actor'}],abilityRefs:[{id:abilityId,kind:'ability'}],itemRefs:[],missingFacts:[],reason:'Attack with Fire.',checkSpec:{ruleId:'attack',kind:'attack',targetId,skillId:'skill:attack',difficulty:10}};
if(cost)assessment.mechanicalProposal={resourceCosts:[{actorId:'player:hero',resourceId:'mp',amount,timing:'attempt',sourceRefs}]};
const resolution=resolver.resolveTurn(session,{rawText:'Cast Fire at Guard',kind:'attack',actorId:'player:hero',targetIds:[targetId],parameters:{},confidence:1},{transactionId:'review:'+label,timestamp,seed:'player-vs-npc',actionAssessment:assessment,checkRules:{attack:{id:'attack',kind:'attack',skillId:'skill:attack',difficulty:10}},turnLocalBindings:{'mechanics@1':{id:'world-mechanics:test',kind:'mechanics-source'}}});
const result=reducer.applyStateOps(session,resolution.approvedOps,{transactionId:'apply:'+label,timestamp,checks:resolution.checks});
console.log(JSON.stringify({label,sessionValid:sv.validateSessionV2(session).ok,ruling:resolution.ruling,outcomes:resolution.checks.map(x=>x.outcome),ops:resolution.approvedOps.map(x=>({kind:x.kind,delta:x.delta,amount:x.amount})),diagnostics:resolution.diagnostics.filter(x=>x.code).map(x=>x.code),applied:result.ok,hpBefore:20,hpAfter:result.session.actorInstances[0].resources[0].current,mpBefore:10,mpAfter:result.session.player.resources[1].current,errors:result.errors}));
}
run('valid-cost',{cost:true});run('omitted-cost');run('unaffordable-cost',{cost:true,amount:99});run('invalid-cost-source',{cost:true,sourceRefs:[abilityId]});run('missing-health-role',{cost:true,missingHealth:true});
~~~

## 附录 B：阅读路线

- 当前产品状态：[TAS_CURRENT_STATE](../tas/TAS_CURRENT_STATE.md)。
- 仓库结构：[TAS_REPOSITORY_MAP](../tas/TAS_REPOSITORY_MAP.md)。
- 既有修复背景：[TAS_REPAIR_EXECUTION_PLAN](../tas/TAS_REPAIR_EXECUTION_PLAN.md)。
- Owner 方向和战斗提案：[TAS_NARRATIVE_COMBAT_CONCEPT](../design/TAS_NARRATIVE_COMBAT_CONCEPT.md)。
- 上一轮结构整理：[TAS_HANDOFF_REVIEW_20261020](TAS_HANDOFF_REVIEW_20261020.md)。

本报告记录审查时点的证据与建议。后续修复应更新现行状态／问题条目，并在需要时引用这里的复现；本报告不自动变成全量重构、测试、提交或发布指令。
