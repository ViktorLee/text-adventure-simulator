> 2026-09-12 合并前证据快照。历史执行指令和状态不再维护；当前执行与实测统一见 [Repair 主文档](../tas/TAS_REPAIR_EXECUTION_PLAN.md)。正文历史事实保留，本地链接已调整至归档位置。

# TAS 21项修复与执行计划

供 Owner、ChatGPT 项目经理与 Codex 执行工程师共同使用 · 修订版 2026-09-10

> **文件角色**：本文件是阶段修复蓝图、任务拆分与执行进度台账，不是第二份 Product / Runtime Authority。
> 长期产品语义仍以 `docs/tas/TAS_PRODUCT_CONSTITUTION.md` 为准；当前实现事实以 `docs/tas/TAS_CURRENT_STATE.md` 为准；计划与 deferred 以 `docs/tas/TAS_ROADMAP_AND_DEFERRED.md` 为准；验收输入以 `docs/tas/TAS_ACCEPTANCE_CORPUS.json` 为准。
> 本文件中的“建议接口”“建议字段”“候选机制”只有在对应任务明确冻结后才成为该任务的执行输入。Codex 不得把本文件中未来方案自动实现为当前产品语义。

## 0. 基线、用途与此前UI提交

本手册承接《TAS-review-bd46d40-20260905.md》，编号F01—F21保持一致。审查证据基线为 `bd46d40e3e505ac992c3e9ebb39cf03d707bff06`；Core Gate PM 独立复核时已核对分支 `refactor/task-03-session-v2` remote HEAD **`93a1fc2b115bf678bd12ca7b36b72306cea674f2`**。本轮 B2a F02/F08 冻结起点就是该 SHA，后续实现与文档提交按本台账分开记录。

此前 UI 提交只修改6个文件：`src/app.js`、两份测试，以及 `TASK_GENERATION_SPEC.md`、`TAS_CURRENT_STATE.md`、`TAS_ROADMAP_AND_DEFERRED.md`。实现包含：任务历史卡保留明确生命周期标签和标题；执行任务决定后即时刷新相关历史卡；对应测试与文档同步。未修改规则、GM、Reducer、OpeningPlan或模型桥接。21项仍适用。后续UI实现必须保留本次任务卡行为；禁止套用旧报告中的“只留标题”表述覆盖新决定。

依据：[最新提交及完整差异](https://github.com/ViktorLee/text-adventure-simulator/commit/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597)；[协作规则](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md)；[产品宪法](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/docs/tas/TAS_PRODUCT_CONSTITUTION.md)。

这是 PM 级修复蓝图与执行台账；除台账已标记完成的阶段与本轮 B2a 外，其余 F 项仍未实施。文中“建议接口”“建议字段”“伪代码”“建议默认值”均为候选方案，不能当作仓库现有 API，也不能直接成为 Codex 的实现授权。每个 Codex 任务必须重新写成独立可读的任务正文，并只携带本轮需要的事实、Authority、调用链、边界、验收、权限与停止条件。文件以任务冻结时的实时提交为定位基准，函数名优先于旧行号。执行时若 HEAD 再变化，只核对当前任务相关 diff；除非前提被实质改变，不重新审查整个项目。

### 0.1 如何使用

1. Owner 只决定产品语义、玩家体验、重大架构/兼容、阶段切换与发布类事项。普通确定缺陷按现有 Authority 与真实调用链直接安排。
2. ChatGPT 项目经理先执行 B0 短调查，冻结本轮真实 seam 与任务边界，再为 B1a、B1b 等生成**独立可读的 Codex Prompt**。
3. Codex 每次只执行一个能够收口的任务包。可以读取本文件定位上下文，但不得把其他 F 项的候选方案顺带实现。
4. 每个任务完成后，Codex 先更新本文件 §23.4 的执行进度台账，再按项目规则同步 `TAS_CURRENT_STATE.md` 与 `TAS_ROADMAP_AND_DEFERRED.md`。
5. ChatGPT 在 Codex 报告后独立核对 commit、diff、关键实现、tests、remote HEAD 与 worktree，再决定该任务是否可标记为“复核通过”。

**PM 蓝图与 Codex Task 必须分开。** 本文件负责“全局地图与执行事实”；Codex Prompt 负责“本轮唯一任务”。Prompt 不能写“参考之前讨论”“按当前聊天授权”“粘贴 F__ 即可”等脱离对话会失效的表述。

本文件中的能力扩展方案可供评审，不代表自动扩大当前开发授权。机制与兼容方案需要决定时，先完成可复现样例、现有 Authority 核对和具体候选差异，再请 Owner 选择。

### 0.2 21项索引

| 编号 | 修改主题 | 性质 | 主依赖 | 完成判据 |
| --- | --- | --- | --- | --- |
| [F01](#f01) | 正式判定规则优先级 | 确定缺陷 | 无 | 补充技能建议不绕过正式规则 |
| [F02](#f02) | 行动理解上下文与planningGuidance | 确定缺陷 | 与F08对齐输入/错误契约 | 最终消息包含有界语境，身份仍由硬状态绑定 |
| [F03](#f03) | 护甲与生命截断顺序 | 确定缺陷 | 共享伤害契约 | 残血受击按正确顺序结算 |
| [F04](#f04) | 按行动区分目标资格 | 确定缺陷 | 无 | 无法回应不自动阻止攻击 |
| [F05](#f05) | 逐操作血量证据与显示 | 确定缺陷 | 共享伤害契约、F03 | 连击显示连续且总量一致 |
| [F06](#f06) | 伤害来源与回退规则 | 已接受简化的扩展 | F03；需确定数值范围 | 显式来源可追踪，缺失与不支持可区分 |
| [F07](#f07) | 多效果物品原子执行 | 确定缺陷 | 物品效果策略 | 多效果完整执行，消费一次 |
| [F08](#f08) | 无效行动评估的错误恢复 | 确定缺陷 | 与F02共同定义provider结果 | 服务与前端对可继续状态一致 |
| [F09](#f09) | NPC独立身份 | 确定缺陷 | 共享身份契约 | 不同独立ref不被名称合并 |
| [F10](#f10) | 开场硬要求分类与参与者保护 | 确定缺陷＋B0/re-freeze | F09 | 分类后保护 actionable individual；group/mentioned 保持原类别 |
| [F11](#f11) | 重大事件日志与AI摘要 | 确定缺陷＋未完成AI总结需求 | 提交边界 | 第一阶段关闭全文复制；AI摘要另行验收 |
| [F12](#f12) | 濒死/死亡统一投影 | 确定缺陷 | F16语义同步 | UI按正式状态显示 |
| [F13](#f13) | V2中断刷新恢复 | 确定缺陷 | 共享回合适配器 | 正常/恢复使用同一版本路径且只提交一次 |
| [F14](#f14) | 世界加载重试 | 确定缺陷 | 无 | 第一阶段确认成功清旧错误；竞态需先复现 |
| [F15](#f15) | 步骤模型与UI状态设计 | 小修＋后续设计 | 保留8d69a2b行为 | 进度真实、状态清楚、既有任务卡不回退 |
| [F16](#f16) | 活跃文档冲突 | 文档缺陷 | 当前权威与最新决定 | 死亡、版本、Party描述一致 |
| [F17](#f17) | 持续NPC自主行动 | 已接受能力范围的扩展 | F04、F19、F20；需定行动预算 | 按世界状态决定行动机会 |
| [F18](#f18) | 长程软记忆生产/检索 | 能力缺口 | 提交/重试来源管理 | 旧承诺可找回且不升级硬事实 |
| [F19](#f19) | NPC攻击手段绑定 | 能力缺口 | F01、F06、F20 | 合法能力进入NPC实际规则裁定 |
| [F20](#f20) | Narrator完整战斗输入 | 确定缺陷 | 共享伤害证据、引用映射 | 最终provider envelope包含全部结果关联 |
| [F21](#f21) | 原包任务奖励闭环 | 已接受能力范围的扩展 | 奖励类型与兼容决定 | 发奖可证明、可追踪、不能重复 |

## 1. 先冻结三个共享边界

### 1.1 正式状态与展示证据

规则层根据意图、正式世界规则、当前 actor 状态和固定随机源产出操作。Reducer 验证并应用操作。叙事和 UI 应消费同一批正式结果的只读证据，不能各自重新计算伤害或状态。

F03、F05、F12、F19、F20 需要共用同一伤害与状态语义，但**本文件不预先冻结新的 `CombatEvidence` DTO、Reducer return interface 或 Session schema**。B0 必须先回答：逐操作结果目前在哪里产生、在哪里还能拿到 before/after、在哪里丢失，以及现有 commit / settlement / narrative 路径是否已有可复用的合法 evidence seam。

若现有接口能够派生出完整证据，优先复用；只有在真实 consumer 无法获得必要结果且没有合法扩展位置时，才设计最小新增接口。任何新增字段都必须说明唯一职责、消费者、序列化需要、旧档行为以及为什么不能在更上游简单解决。

冻结的**语义不变量**只有以下几条：

- 最终展示与 Narrator 使用的 applied damage 必须等于 Reducer 实际资源变化；
- 多击/伤害与治疗混合必须保持实际操作顺序的 before/after；
- 0 实际伤害可以有 check/attempt 结果，但不得制造违反现有正整数约束的 `combat.damage amount=0`；
- 失败或重复事务不得伪造新的 applied evidence；
- 旧记录无法证明的中间值保持 unknown/null，不用 0 或重新掷骰补造；
- 最终提交与预览必须复用同一已裁定 checks / operations，不重新计算结果。

### 1.2 人物身份与模型局部引用

内部稳定身份使用实例ID；模型只接收一份统一局部引用表。已有实例引用与新增独立人物声明必须可区分。名称、职业、称呼只辅助展示/消歧，不直接覆盖独立身份。

同一局部ref在同一事务中必须唯一指向一个人。重试同一份规划复用已有绑定；新规划可重建局部ref，但正式提交后永久实例身份稳定。F09、F10、F20不得各建一套互相不兼容的引用映射。

### 1.3 正常回合与恢复

正常执行和恢复通过同一个版本感知的回合服务装配stage、trigger、preflight、presentation、persist与apply。恢复快照记录明确的事务、会话、基准revision和版本信息；恢复后重新绑定函数，不能把序列化事务当可调用对象。

恢复优先复用已存在的固定check和候选结果。需要重新请求叙事时仅重做未完成的叙事阶段。保存成功后刷新不得重复落库；中断恢复不得悄悄重新beginTurn或重掷。

### 1.4 schema与兼容实施纪律

当前Session formatVersion为2。先核对`schemas/runtime-v2/contract-stability.json`与实际validator；优先采用派生结果和已有合法扩展位置。新增optional字段也须明确normalizer、读写、旧档默认值、unknown语义与严格schema策略。需要破坏冻结契约或改变存档语义时，先形成具体兼容方案，再按仓库规则确定实施范围。本手册没有授权升版、重写旧档或自动补发历史奖励。

## F01

**正式规则优先级：技能建议不能改变适用规则。**

**定位与目标**：`src/runtime/rule-resolver.js`中处理ActionAssessment的check选择段，当前`explicitGeneric`先于正式规则；覆盖`context.checkRules`、目标`combat.checkRule`和generic fallback。复现基线为roll18，正式DC25失败，增加skill建议后变DC16成功。

**实现步骤**

1. 将规则来源收集与规则适用性验证拆成清晰的局部函数；可留在同文件，无需创建新规则引擎。每个候选记录来源、规则ID、适用actor/target/action。
2. 最小修复先保留现有正式候选之间的次序：经验证的显式规则引用→目标键→行动键→目标combat规则；全部查无适用规则后才调用generic。若文档要求更具体次序，以有效规则契约为准并固定测试。
3. `candidate.ruleId`来自模型，必须验证该规则确实适用于当前行动和目标。模型引用一个存在但无关的低DC规则时，拒绝这个引用，继续查其他正式候选并记录原因。
4. 移除由`candidate.skillId`触发“generic优先”的捷径。正式规则固定skill时使用正式skill；正式规则允许多个技能时，在允许集合中解析建议；没有允许集合就不由模型扩展。
5. 正式规则存在但配置无效时，输出可追踪的配置/能力诊断，并沿用项目明确的阻断或受限叙事策略。不能把“正式规则坏了”静默当“没有正式规则”换低DC。
6. 将最终ruleId、source、skillId、difficulty与拒绝建议原因保留在现有诊断/审计结构中，供F20引用；不需要把技术来源全部显示给玩家。

```js
// 伪代码：适用性过滤不可省略。
const formal = selectApplicableFormalRule(context, actor, target, intent, candidate);
if (formal.status === 'invalid') return existingRecoverablePolicy(formal);
const selected = formal.rule ?? selectGenericRule(context, actor, target, intent);
return buildFixedCheck(selected, validateSkillSuggestion(candidate, selected));
```

**回归验收**：在`tests/rule-resolver.test.js`和`tests/action-adjudication.test.mjs`覆盖上述18/25对照；补skill、换reason、换显示名结果不变；错误ruleId不能指向其他目标规则；缺正式规则时generic仍可工作；玩家与NPC使用同一优先级。断言最终选用rule与结果，不只检查helper输出。

**兼容与边界**：保持种子和掷骰算法。旧已提交check不重算。只对未来新裁定生效。

**Codex任务摘要**：修F01规则优先级与适用性验证，保持正式候选既有相对顺序，增加反事实回归；输出旧/新相同种子的规则选择与结果，列出对NPC调用点的影响。不要顺带调整DC平衡。

## F02

**行动理解：提供可追溯语境，并把规划提示送到最终消息。**

**定位与目标**：`src/gm-runtime.js`的行动评估request构建；`scripts/ai-narrative-smoke.mjs::buildActionAssessmentMessages`；`scripts/ai-bridge.mjs`接收与规范化。实现前用`rg -n 'planningGuidance|buildActionAssessmentMessages|authoritativeContext'`确认所有生产调用者。

**实现步骤**

1. 保留authoritativeContext作为当前硬状态；增加明确标为软来源的`interpretationContext`。首期包含最近已提交主语言对话/叙事片段、上一玩家行动、当前区域的玩家可见描述以及对应recordId/turn。字幕不重复占上下文。
2. 片段从最近已提交记录取得，优先相关对话和动作，不把整段叙事塞入每次请求。建议起点为最多3条、每条约600字符、总预算约2400字符；这些是调优起点，以真实指代样例验证后冻结。
3. 上述语境只用于“这句话指什么、谁说过什么”。实体绑定继续只允许当前权威目录及明确可达目标；过去正文提到但没有实例的人不能直接成为永久actor。
4. 明确把`planningGuidance`写入provider user payload，标注其来源/用途。保留system中既有任务权威，不把世界正文混入系统级执行指令。
5. 提交前检查最终序列化消息中的语境与guidance实际存在；同步桥接层请求白名单、fixture以及原有AI任务来源选择，避免只改GM对象。
6. 两个候选都能匹配“她”且上下文无法区分时，返回现有missingFacts/受控歧义结果。禁止凭NPC数组顺序选第一个。

**回归验收**：相同硬状态，分别给“甲要求交出钥匙”和“乙要求打开门”，随后玩家输入“照做”，最终请求应含不同依据；既有事实不变。测试planningGuidance唯一标记到达provider messages；长文本预算稳定；历史已离场人物不被强行绑定。主要修改`tests/action-adjudication.test.mjs`，必要时补`tests/context-builder.test.js`。

**兼容与边界**：输入派生字段优先不入Session。请求失败不写入记忆或状态。F18后续提供检索结果时复用同一soft-context入口，不再建立第三套上下文。

**Codex任务摘要**：补F02从GM request到provider messages的端到端上下文契约，以两份相同硬状态不同对话的案例验收；保留来源与预算，不改变结果裁定权。

## F03

**伤害顺序：减免完成后再限制实际扣血。**

**定位与目标**：`src/runtime/rule-resolver.js::resolveCombatDamagePolicy`及其护甲调用者，`src/runtime/state-reducer.js::applyCombatDamage`。首期只修运算顺序，不重设世界战斗平衡。

**实现步骤**

1. 列清当前基础值、outcome倍率、装备倍率、护甲减免和舍入位置。提取尚未按HP截断的伤害值供减免函数消费。
2. 固定顺序为基础来源→既有outcome/装备修正→护甲减免→既有明确舍入→按当前工作状态生命截断。首期保持已有倍率与舍入政策，只把HP截断移动到最终位置。
3. 分别保存计算伤害和实际损失。最终`amount = min(max(0, mitigatedInteger), currentHealth)`，不能以目标残血作为护甲计算基数。
4. amount大于0才生成`combat.damage`。amount为0仍保留命中/未造成损失的check证据，以供F05/F20展示，禁止绕过当前Reducer正整数校验。
5. 复合行动逐attempt对工作副本计算当前HP。第二击不能继续使用回合开始生命决定可扣量；治疗插在两击之间时也按操作顺序处理。
6. 保持Reducer的check匹配、唯一health authority、amount不超过当前生命等校验。由规则层形成合法操作，Reducer负责防止错误操作落库。

```js
// 示意：现有世界倍率/舍入规则应显式传入，不照抄常数。
const afterMitigation = roundDamage(applyMitigation(afterOutcome, defense));
const applied = Math.min(Math.max(0, afterMitigation), availableHealth);
const damageOp = applied > 0 ? buildDamageOp({ amount: applied, check }) : null;
```

**回归验收**：`tests/incoming-combat-armor.test.js`中2HP、15原始伤害、50%和90%减伤均实际扣2；高血量场景保持原先合法输出；覆盖0、舍入边界、满减免、两击及伤害/治疗混合。额外检查applied damage等于资源差，过量伤害不导致负数。

**兼容与边界**：不重算历史伤害；当前状态不支持护盾/抗性时先保持其不支持，不能为修一个顺序缺陷顺手建立完整战斗系统。新增计算明细优先内部派生。

**Codex任务摘要**：修F03 HP截断顺序，保留既有伤害来源、倍率、舍入与Reducer验证；提供2HP高护甲复现转绿证据，并验证复合行动中间状态。

## F04

**目标资格：回应、受击与主动行动分别判断。**

**定位与目标**：`rule-resolver.js`中`canRespond === false`阻断段；`app.js::buildSessionV2TurnContext`中的目标过滤；相关actor capability投影。

**实现步骤**

1. 列出现有正式字段：presence、位置/可达性、资源角色、status与capabilities。先组合派生eligibility函数，避免立即给所有Actor增加持久化布尔字段。
2. 定义按行动族输出的资格：`attack`检查存在、可达和正式生命/受击规则；`speech-social`检查交互条件；NPC主动行动检查行动能力与状态。`canRespond`只影响需要回应的行为。
3. 将UI候选目录保留为场景实体全集或附带按行动的资格结果，避免在理解行动前统一删除所有不回应人物。UI选择器和resolver复用同一判断模块或同一来源契约。
4. 返回稳定reason code，例如out-of-reach、cannot-converse、formal-death-rule-required。自然语言解释从code映射，不用对中文/英文状态名做逻辑判断。
5. 昏迷、濒死、正式死亡是否可执行特定攻击，遵循现有世界正式规则；修复只消除canRespond的错误泛化。对已死目标的尸体交互使用已有utility路径，不能伪造伤害。

**回归验收**：在场、健康且canRespond=false的NPC可以进入攻击check；相同人物对话按回应资格处理。加入离场、不可达、昏迷、dying、正式dead、缺唯一health资源的矩阵。使用`tests/rule-resolver.test.js`与UI selector测试，断言UI允许选择的攻击目标不会在resolver因同一错误过滤被拒绝。

**兼容与边界**：不把“无法回应”自动推断为“昏迷”，也不从名称/正文抽取新状态。旧档通过现有字段计算资格。

**Codex任务摘要**：修F04通用canRespond阻断，建立按行动族的派生资格，贯通UI候选与resolver；提交资格矩阵和正式状态依据。

## F05

**逐次伤害显示：使用真实 applied result 的操作顺序，不预先指定新证据接口。**

**定位与目标**：`src/runtime/settlement-projector.js` 当前把整回合 old/new Session 套到每条 `combat.damage`，所以两次各5伤害可能都显示 30→20。B0 必须先确认真实逐操作 before/after 在现有 reducer/commit/result 链的哪个位置仍可取得。

**实现要求**

1. 先复用 B0 发现的现有 evidence seam。只有现有 consumer 无法获得必要 before/after 时，才设计最小新增返回值或持久化字段。
2. Settlement/UI 必须按实际 applied operation 顺序得到 30→25、25→20 一类连续结果；不得从整回合 old/new 推回每一击。
3. 事务失败时不得留下局部成功证据；duplicate/retry 不得伪造新的应用记录。
4. 旧历史无法证明中间值时显示有界的已知总量/unknown，不重新运行规则或掷骰补历史。
5. F20 消费同一正式结果来源；UI 和 PromptCompiler 不各建一套独立伤害 DTO。
6. 如果确实必须新增 schema/normalizer/persistence 字段，先报告现有 seam 为什么不足、具体 consumer、旧档行为与最小兼容方案；该扩展必须在任务 Prompt 中获得明确授权。

**回归验收**：覆盖两击5+5、先伤后疗、多目标、0实际损失、事务回滚和重复提交。逐次 applied damage 总和与正式资源变化一致；最后 after 与正式 Session 一致；save/reload 不能改变已保存的新记录展示。

**兼容与边界**：不为 F05 建通用事件溯源系统。旧档无法证明的中间值保持未知。

**Codex任务摘要**：沿 B0 确认的现有结果 seam 修 F05，贯通正式 applied result → Settlement/UI；只有证明确有必要时才提出最小新接口，并与 F20 共用。

## F06

**伤害来源：显式规则可追踪，回退策略可解释。**

**定位与目标**：`rule-resolver.js::readExplicitDamage/resolveCombatDamagePolicy/resolveActorMechanics`；世界导入编译路径；现有伤害能力是数值damage/data.damage，缺失时目标maxHP×10%。这项含机制扩展，应分两段交付。

**第一段：不改变数值平衡的完善**

1. 保留现有fallback结果，同时区分`usable`、`absent`、`unsupported`、`conflicting`。不可识别的骰子文本和完全未提供伤害字段必须有不同诊断。
2. 将最终采用ability/item/fallback的来源、数值和拒绝原因附到内部check/combat evidence中。给调试记录可读解释，玩家只需知道实际结果。
3. 同时有ability与item时，明确保留当前优先级；不能默认相加或把两个伤害公式都执行一遍。来源冲突不靠模型选择更大的值。

**第二段：Owner确认后扩展伤害规则**

1. 先读取当前验收manifest指定的实际原包，统计真实damage结构与单位，形成支持矩阵。上一轮没有下载全部大型原件，不能凭字段名猜完整兼容格式。
2. 建议先支持已验证的固定非负/正数规则，以及少量确有来源证据的结构。若要支持`NdM+K`，解析为受限AST，限制骰数/面数/修正范围，使用固定派生种子；禁止eval和任意JS表达式。
3. 在WorldIR编译时建立canonical damage descriptor，保留sourceRefs和原件hash；Runtime只消费已校验描述。修改编译缓存标识/兼容识别时遵循当前约定，不改原件。
4. 回退建议按世界已声明的基础攻击/能力等级提供；没有来源依据时继续保留有诊断的现有规则，或由Owner定义统一最低支持政策。不要偷偷把10%改成某个看似合理的常数。
5. NPC装备属于后续范围。先打通F19已有能力的引用；如果要增加NPC inventory/equipment，另做明确的Session/Reducer支持方案。

**回归验收**：扩展`tests/rule-resolver.test.js`与实际导入测试；固定值、相同值两处重复、冲突值、字符串、不支持结构分别有结果。新公式同种子可重放；同一武器攻击不同最大HP目标时，显式伤害来源不随目标max变化，只有实际扣血受剩余生命限制。

**兼容与边界**：历史check固定；旧世界缓存失效只重编译可再生材料，不能覆盖用户世界或存档。数值政策与导入支持范围是明确产品决定。

**Codex任务摘要**：先完成F06来源诊断和支持矩阵，保持现有回退数值；把新增伤害格式与替代回退政策做成可审阅方案，待机制范围确定后实现。不要借此扩展NPC装备存档。

## F07

**多效果物品：完整解析、统一验证、消费一次。**

**定位与目标**：`app.js::buildSessionV2TurnContext`中的effects.find；resolver的use-item自动规则路径；既有resource/inventory StateOp。建议先扩展现有itemRule，不新建物品引擎。

**实现步骤**

1. 以有效effects数组为输入，保留原顺序，转换为`effects: [{kind:'resource', resourceId, delta, clampPolicy}]`。legacyVariants先按现有唯一性规则消歧；多个不同版本不能拼接成一个物品。
2. 资源绑定优先精确ID。只有唯一显示名匹配时才兼容旧数据；同名两个资源返回歧义诊断。一个无法绑定的效果不能悄悄被删除。
3. 推荐原子策略：所有宣称要执行的效果均支持、资源引用和库存合法才进入执行；纯恢复在满值时可产生0实际变化。未知效果的处理需显式兼容诊断，不能只执行已认识的一半而显示完整成功。
4. Resolver按工作副本逐效果计算并生成resource.adjust；消费操作只出现一次，使用准确stackId与consumeQuantity，附带同一使用行为的证据。
5. 若所有效果都无实际变化，建议首期不消费并返回“当前无需使用”的结果；若当前世界已有允许空耗政策，遵循正式规则。将这个选择写入验收，避免执行者自行决定。
6. 正负混合效果必须一起成功或一起失败。一个效果越界时按明确clamp策略处理；不能错误消费后再发现第二资源不存在。
7. 兼容旧单效果itemRule时在入口归一化为长度1的数组，保持旧fixture可运行；所有后续路径只处理数组。

**回归验收**：在`tests/rule-resolver.test.js`等实际物品测试位置覆盖HP+体力、一个满值、全部满值、资源歧义、无库存、正负混合、一个效果失败、保存失败重试。数量只减少1，资源变化按效果顺序，失败无副作用。

**兼容与边界**：首期只支持现有resource效果族；传送、召唤、长期buff等未知类型输出明确不支持，不通过正文模拟到账。

**Codex任务摘要**：将F07单效果规则归一化成有序效果数组，原子验证/执行并消费一次；记录满值与未知效果政策，覆盖保存失败重试。

## F08

**无效ActionAssessment：完成请求、结构有效和回合可继续分开表示。**

**定位与目标**：`scripts/ai-bridge.mjs`行动评估路由在校验失败时返回`ok:true, assessment:null`并增加successful/recovered；`app.js`下游仍要求有效评估；resolver抛出action-assessment-unavailable。保留可恢复暂停行为，统一各层状态。

**实现步骤**

1. 先为桥接结果定义明确联合类型。建议成功为`{ok:true,status:'usable',assessment,audit}`；结构失败为`{ok:false,status:'recoverable-error',code:'assessment-invalid',retryable:true,audit}`。网络/取消另用稳定code，禁止用null同时表示成功和缺数据。
2. HTTP语义与前端`fetchLibraryJson`/请求helper共同检查。可采用502表示上游无效结构，或在现有传输契约下返回应用层错误；关键是错误JSON不被helper丢弃，前端仍能拿到code与恢复信息。不要只改单边状态码。
3. Usage拆开provider完成数、有效assessment数、真正恢复可继续数。无效输出仍计token/latency，不能同时记“恢复成功”。尽量复用现有计数器，只补必要分类。
4. schema无效时保持正式session、当前回合和行动文本不变；显示简短失败原因与重试/返回编辑入口。技术校验细节进入诊断，不整段暴露模型原文作为玩家剧情。
5. 重试使用同一个行动意图和基准revision；没有check时可以重新请求assessment，已有check时只能恢复后续阶段。请求实例ID可以变化，事务身份与已完成阶段必须清楚。
6. 如果未来增加受限自动修复，成功必须重新经过schema、实体和Authority校验。只有确实形成可用assessment才计recovered；不提供默认攻击/默认成功来填洞。

**回归验收**：`tests/action-adjudication.test.mjs`覆盖合法、空对象、null、1..3 attempts非法长度、错误实体、超时、取消和格式修复。断言HTTP/应用层状态、计数器、前端恢复状态与未发生正式变化。对provider完成但schema无效的输入，successful/recovered不能误加。

**兼容与边界**：前后端同批发布或保留旧响应兼容解析；旧`ok:true + null`进入受控错误分支，不能继续调用resolver。不要改全局所有AI请求的恢复策略。

**Codex任务摘要**：修F08 bridge→前端→resolver状态不一致，保留费用统计与可恢复暂停，给出状态转移表；不增加无界自动重试。

## F09

**NPC身份：声明新人物与引用已有实例使用不同路径。**

**定位与目标**：`gm-runtime.js::resolveActorProposalAuthorities`、生成actor操作与speaker映射；`narrative-draft-contract.js`及对应schema/提示词；OpeningPlan人物投影。重点修复已有同名人物导致多个独立proposal复用同一实例。

**实现步骤**

1. 调查现有actorProposals实际归一化结构和模型契约。建议增加明确身份意图，示意`identity: {mode:'new'|'existing', existingActorRef?}`；是否用新增字段或现有合法表示，在共享schema负责人核对后冻结。
2. `existing`只允许引用当前已授予模型的局部ref；由统一映射解析为exact instanceId。不可见秘密身份、纯名称、任意模板ID都不能自行获得引用权。
3. `new`的独立人物以transaction/proposal ref形成稳定创建键。与旧角色同名不改成existing；名称、职业相同也不合并。相同ref重复提案先检查内容一致，一致去重，冲突则报错。
4. 作者指定singleton角色的既有精确映射继续优先。模型明确引用这个已授权ref时必须复用；模型新建一个同名路人则允许独立身份。不能用名称唯一匹配覆盖这两种意图。
5. 兼容缺identity的旧结构：先尊重已绑定exact ref；剩余独立actorProposal按该契约的“一提案一人”语义处理。确有旧式单例引用歧义时请求/返回局部修正，不把多个独立ref一起吞掉。
6. 统一更新authority definitions、resolvedRefs、blockedRefs、spawn规划、对白speaker、scene enter和人物卡投影。禁止只修spawn数量导致正文仍指向同一个speaker。
7. 重试前检查稳定创建键与待提交映射；同一事务的同一proposal不得二次spawn。Narrative Retry只改表现且原规划冻结时直接复用映射。

**回归验收**：`tests/npc-formal-turns.test.js`、`tests/narrative-draft-contract.test.mjs`：旧Mira+两个新Mira生成两个新实例；三个speaker对应三人；两名同职业守卫独立；一个existing+一个new正确；无效existing ref被拒；重复ref冲突；普通20人批量保持通过；save/reload与重试身份稳定。

**兼容与边界**：已保存的错误合并实例无法仅凭姓名可靠拆分。首期修未来生成；历史修复需要原提案证据和显式修复工具，不能批量复制旧NPC猜身份。新增字段在strict schema、normalizer与provider contract中同步。

**Codex任务摘要**：修F09新建/复用人物身份契约及全链映射，保留已授权单例复用；验收数量、speaker、场景和重试四层一致，不只数actor.spawn。

## F10

**Turn0分类与硬要求保护：先冻结语义，再决定实现入口。**

**当前状态**：F10 实现已由 PM 独立复核为 `PM_REVIEWED`。Owner 语义已冻结为三类 Opening requirement；Actor/Opening Gate 已另行完成 Codex aggregate verification，状态为 `PM_REVIEWED`，继续与 F10 的 PM 状态分开记录。

**B0 / re-freeze 范围**

1. 明确 Story Start 中哪些输入属于 hard requirement，并保留其来源语义与 provenance。
2. 分类保护需要独立身份、行动或后果的 actionable individual；该类别进入 Actor/Opening cast planning。
3. 保留 required background group/population 与 required mentioned-only content 的正确类别，不把它们展开成 N `ActorInstance`。
4. 确认 live source representation：required 分类、group/mentioned 内容和候选截断分别真实存在于哪一层；在确认前不承诺修复 silent truncation/crowd-out 的具体位置或容量算法。

**冻结后的 F10 实现边界**

- 保护 required actionable individual，使 directed 与 fallback 都不静默 crowd-out 该类别；hard actionable individuals 先占用现有 `MAX_CAST = 16`，Director optional individuals 只填剩余容量。
- 保留 required background group/population 与 mentioned-only content 的独立来源要求和可解释诊断；两类集合不进入 Actor candidate/materialization path，也不占 Actor capacity。
- 当前已确认 live source representation：reviewed Story Start / Story Start IR 的显式 `participants`、`mentionedOnly`、`backgroundGroups` 数组沿 Trigger event context、Opening Source Capsule、hard overlay、directed/fallback 传递；Trigger 保留完整 participants，Opening Source Capsule 在 normalize 后把 required/forbidden/offstage hard participant 稳定排在 optional participant 前，再应用唯一的 `MAX_CAST = 16` Actor bound；没有新增 over-capacity UX 或 persistent group policy。
- 继续保持 Opening 先规划后叙事；Narrator 不取得新增 Actor、改 roster 或创建 StateOps 的权限。

**明确排除**：persistent group state、group combat、Actor+group mixed action resolution 与 group-to-Actor promotion。本任务不定义 group persistence schema 或 group-resolution mechanics。

**回归验收**：`tests/story-start-compiler.test.js`、`tests/world-ir-compiler.test.mjs`、`tests/trigger-runtime.test.js`、`tests/opening-plan.test.js`、`tests/turn-zero-opening-experience.test.mjs` 与 `tests/runtime-v2-production-cutover.test.mjs` 已覆盖 hard category preservation、late hard participant priority、required/forbidden constraints、required group/mentioned preservation、directed/fallback parity、existing Actor reuse、Actor/spawn/scene/ref 边界与 prose 不推断。follow-up focused `175/175`、完整 Node `817/817`；JS/MJS `node --check` 与 `git diff --check` 通过。

**Codex任务摘要**：按已确认的 live source representation 完成 hard requirement 分类、actionable-individual protection、group/mentioned preservation 与已证实的 silent truncation/crowd-out；不设计 group state 或 group resolution。

## F11

**重大事件日志：先关闭整回合正文复制；AI生成总结保持独立未完成需求。**

**已确认缺陷**：开场重大事件的 summary 为固定短句，details 直接复制整段 `renderedText`，导致 Journal 展开后塞入完整回合正文。原始产品要求还包含“AI 生成的总结”，所以只用固定模板不能宣称 F11 全部完成。

**第一阶段 F11a：关闭全文复制**

1. 先确认重大事件的正式来源仍由系统/规则决定；事件是否成立不交给 Narrator。
2. 停止把完整 `renderedText` 复制到 event details。Journal 使用有界的确定模板/已有正式事件字段，并保存或复用现有 narrative record 引用供“查看原回合”。
3. 不为了这一缺陷新增模型调用、`eventSummaries` schema、长期 event projection framework 或新的永久 Authority。
4. Narrative Retry、保存失败和事务重试不得重复创建同一事件；已有 NarrativeEvent 状态继续按现有正式路径推进。
5. 保留 `8d69a2b` 任务历史卡的生命周期标签、标题和即时刷新行为；任务卡与重大事件卡是不同 projection contract。

**F11a 验收**：长开场不再在 event details 复制整段正文；玩家仍能通过 narrative record 回看原文；无重大事件时不造事件；保存失败/重试不重复事件。

**第二阶段 F11b：AI生成总结（需求仍开放）**

在 F11a 完成后先调查已有 Narrator 输出、已有结构字段或现有正式事件数据是否已经能够提供可信的有界摘要。只有真实证据表明现有输出不足，才提出最小模型 contract 扩展。若需要新增字段，必须明确 eventRef 绑定、长度预算、失败 fallback、Retry 修订、schema/normalizer 影响及真实模型验收。

AI 摘要只能概括已确认事件，不能创建事件事实、重算结果或把叙事声称升级为硬状态。结构合法只能证明格式，不证明语义忠实；最终需要真实模型样例验收。

**Codex任务摘要**：默认只执行 F11a，关闭全文复制并保留原文入口。除非本轮 Prompt 明确授权 F11b，不新增 Narrator 摘要字段或模型调用，也不得把固定模板标成“AI总结需求已完成”。

## F12

**濒死和死亡：由正式状态驱动全部UI。**

**定位与目标**：`app.js::activeCharacterIsDead`、人物卡is-dead class、`ui-selectors.js`正式状态投影及死亡相关CSS。当前0HP直接返回dead。

**实现步骤**

1. 从正式status ID及世界死亡规则中取得语义。若有稳定mortality helper，扩展并复用；先搜索现有实现，不另造一套字符串映射。
2. 建议派生`mortality = alive | dying | dead | unknown`。正式dead优先；有dying状态则dying；0HP本身只说明生命值，旧档缺状态时显示“生命耗尽/状态待确认”或项目已有unknown外观，不能擅自落库dying/dead。
3. 替换人物卡、头像滤镜、状态徽标、交互提示中所有基于数值直接判死的分支。游戏行动资格统一交给F04的规则投影，CSS class不得影响正式状态。
4. 治疗后读取Reducer实际移除/改变的状态。UI不得看到HP回升就自行清掉正式dead；若出现dead+正HP矛盾，保留正式状态并出诊断。
5. 显示与accessibility使用同一mortality结果：文本、图标、aria-label均区分濒死/死亡。配色遵循现有主题，无需顺手重做人物卡。
6. 同步F16的叙事死亡语义，避免UI修正后Narrator仍按照旧风格指南写死。

**回归验收**：`tests/ui-selectors.test.js`与隔离E2E：0HP+dying、治疗恢复、正式dead、缺状态旧档、不同UI语言、save/reload。既有任务卡标签和人物短名展示保留。校验class与可读文本，不只检查函数源码。

**兼容与边界**：首期为派生selector，无需改Session。旧档缺状态不能靠显示层修复永久语义。

**Codex任务摘要**：修F12全部零血判死显示分支，复用正式status语义；验证濒死/恢复/正式死亡及旧档unknown，禁止UI写状态。

## F13

**V2恢复：与正常执行共享版本适配与提交阶段。**

**定位与目标**：`app.js::restoreTurnRecovery`、正常Turn controller装配、`src/runtime/turn-controller.js`、`gm-runtime.js`stage/preflight V1/V2入口。当前恢复写死V1，V2事务缺其workingSession。

**实现步骤**

1. 从正常回合复制“职责表”，列出每阶段当前真实调用：narrate、stage及trigger、preflight、check reveal、narrative playback、candidate、persist/apply、finalize。确认Turn0与ordinary有哪些合法差异。
2. 抽出局部`createTurnServices(session, runtimeContext)`一类装配函数，按实际formatVersion选择V1/V2。正常启动与恢复都使用它；恢复可以指定是否播放动画，但stage/规则/提交不分叉。
3. 恢复V2时使用V2 stage/preflight及同一trigger路径，完整传入当前Session、hydrated world context和sessionRuntime；不要直接将API名称替换后遗漏参数/触发器。
4. 加载快照时校验sessionId、transactionId、baseRevision、源世界引用与阶段。缺version的旧恢复对象只能在结构和会话版本一致时走显式兼容；未知格式给可恢复诊断，保留原恢复资料。
5. 对比正式session审计：若事务已提交，直接重建显示并清理挂起控件；若尚未提交且revision一致，继续原阶段；若revision已被另一操作改变，报告冲突，禁止把旧候选覆盖新状态。
6. 已有check/seed/approvedOps在恢复中复用。narrative失败可重取叙事；present失败重播/补展示；persist失败重试保存同一候选。不要恢复时调用beginTurn重新构造结果。
7. 将`appendCheckReveal`纳入统一展示函数，保证恢复与正常顺序一致。展示失败的DOM回滚只移除本次新增节点，不清空既有故事。
8. 恢复生命周期也执行isCurrent检查：用户切换Session后旧异步响应不允许apply。finalize幂等，settlement、marker与waiting控件不重复。
9. 恢复候选和操作证据通过合法序列化路径保存；函数在恢复时重新注入。F05/F20新增证据若未持久化，需有不重掷的复原方案。

**场景矩阵**

| 断点 | 恢复动作 | 不变量 |
| --- | --- | --- |
| assessment未完成 | 重试评估，保留原意图/基准 | 没有既有check可重复消费 |
| check完成、叙事失败 | 复用check重试叙事 | roll、damage、actor计划不变 |
| 叙事完成、展示失败 | 重用staged结果展示 | 不再调用模型或规则 |
| 保存失败 | 重试同一候选 | 正式状态保持旧值直到保存成功 |
| 保存成功、finalize前刷新 | 查已提交事务并重建UI | 不重复扣血、消费、spawn或奖励 |
| 其他操作改变revision | 显式冲突处理 | 不覆盖新状态 |

**回归验收**：`tests/turn-controller.test.js`、`tests/runtime-v2-production-cutover.test.mjs`和`tests/e2e/runtime.spec.mjs`的隔离恢复场景；Turn0/ordinary分别覆盖上述断点。统计begin/check/provider/persist/apply调用次数，检查最终正式状态与显示。仅验证API不抛错不算完成。

**兼容与边界**：事务、persistence与恢复格式由共享核心负责人整合。旧恢复失败时保留用户可恢复资料；不通过清storage掩盖问题。任何存档/恢复格式变化先评审具体兼容矩阵。

**Codex任务摘要**：以正常路径为权威修F13，抽取共享版本适配器，补阶段/幂等/冲突矩阵；保留checks、世界上下文和触发器，禁止恢复时重掷或重建新事务。

## F14

**世界加载重试：先修已确认的旧错误残留；异步竞态必须先复现。**

**已确认缺陷 F14a**：`app.js` 世界 setup 详情第一次加载失败后写入 `loadError`；同一世界第二次加载成功时成功分支保留旧对象，未显式清除 `loadError`，UI 仍判 unavailable。

**F14a 实现要求**

1. 成功路径显式清除本次条目的旧 `loadError`，同时保留成功响应应保留的有效 world/source/details 信息。
2. 成功后入口可继续使用，保留仍合法的用户选择；不要求为这个缺陷引入全应用状态机。
3. 测试真实入口的“失败 → 同世界成功”闭环，断言错误清空、详情正确、继续/选角入口恢复。
4. 纯 setup 临时状态不得修改已开始 Session。

**F14b 竞态防护：先调查，后决定是否实现**

“A 请求慢、用户切到 B 后 A 覆盖 B”目前在审查中没有受控复现证据。不得因为 F14a 顺手增加 request token、worldKey guard 或新的状态框架。

如果后续在真实生产调用链复现 stale response 覆盖，再单独形成 F14b：记录复现、现有请求身份机制、最小 guard 位置和回归测试，然后实施最小修复。

**Codex任务摘要**：默认只修 F14a 的成功清旧错误，并覆盖真实 UI 状态。除非本轮已提供 F14b 的受控复现，不增加异步竞态机制。

## F15

**新游戏步骤与UI：让进度、布局和状态来自同一流程定义。**

**定位与目标**：`src/index.html`步骤标记、`app.js`翻译/导航/临时选人页面、`src/styles.css`。本项先修现有步骤与状态，再提供视觉交付标准。

**实现步骤：现有流程小修**

1. 列出实际route及分支：选世界、选已有角色/进入创建、语言与其他设置、进入开场。不要根据HTML排列猜唯一线性流程，也不要先把所有标签替换成“4步”。
2. 用一个步骤定义计算当前index与total；分支可计算activeSteps。顶栏文案、返回/下一步及无障碍进度共用这个定义。
3. 确认返回上一步时保留仍有效选择，换世界后清除与旧世界绑定的角色/来源，不清除可通用的语言偏好。
4. 消除已存在的details面板与列表空间竞争时，优先沿用实际状态class与布局机制。若有选择状态，明确设置class；不要把`:has()`作为唯一状态来源。具体是否有覆盖问题需隔离浏览器复现后修改，不能把历史印象当当前缺陷。
5. 保留8d69a2b：任务历史卡显示生命周期标签＋标题；任务决定后刷新对应历史卡；已解决offer不复活旧按钮。

**后续UI交付标准**

| 界面状态 | 要解决的具体问题 | 验收方式 |
| --- | --- | --- |
| 世界详情/重试 | 当前世界、载入结果、可继续条件清楚 | 失败→成功与快速切换 |
| 临时角色选择 | 列表与详情有稳定可用空间 | 长姓名、长描述、键盘焦点、窄桌面窗口 |
| 多NPC场景 | 高密度人物仍能区分并选取 | 1/6/16人、同名不同人、头像缺失 |
| 判定和正文 | 行动、check、后果、叙事层级清楚 | 连续两回合和恢复回合 |
| 战斗/濒死 | 逐次伤害与正式状态一致 | 连击、治疗、0HP与dead |
| 日志 | 短摘要可扫读，原文有入口 | 长开场、无事件、摘要失败 |
| 任务历史 | 状态标签和当前可用操作一致 | 接受/拒绝/放弃/完成、刷新重载 |

视觉实现前用具体截图/设计稿冻结密度、间距、字体层级与空状态。测试使用仓库现有隔离E2E环境，最终观感由Owner确认；本手册没有宣称已完成视觉实测。

**回归验收**：优先一条完整现有新游戏导航链，检查所有分支步骤数、返回保持与换世界失效；再验证8d69a2b任务历史卡既有测试。低风险文案/间距修补用现有行为验证，不堆叠源码正则测试。

**兼容与边界**：本项不顺带定义完整角色编辑数据模型。新增界面交互若改变产品流程，单独提供可审阅设计。

**Codex任务摘要**：先修F15真实步骤计算与现有状态布局，保留最新任务卡修补；按UI状态矩阵提交实际截图和未验证项，禁止用统一改数字替代流程梳理。

## F16

**文档冲突：校正当前有效契约，保留历史决定的时间边界。**

**定位与目标**：`docs/specs/NARRATIVE_STYLE_GUIDE.md`、`WORLD_PACKAGE_SPEC.md`、`docs/tas/TAS_PRODUCT_CONSTITUTION.md`、当前状态和历史统一验收。三处明确矛盾分别为归零死亡、版本上限、Party未来描述。

**实现步骤**

1. 建一个小型冲突表：原文位置、现行正式实现、Owner/有效文档依据、需要改动的最小句段。不得把整份历史报告翻新成现在时。
2. 叙事指南建议改为：生命归零时按正式mortality结果表现濒死或其他获准状态；只有正式death结果才允许死亡确认。打通F12/F20对Narrator的mortality输入，不仅换文案。
3. 世界包规范说明源版本是保留的元数据，实际可支持能力由结构验证和编译兼容报告决定；引用已接受的迁移移除决定。精确核对`migrateExternalSource`与35/36/999测试，不重新加“最高35”限制。
4. Party说明拆成当前可选membership/join/leave与未来完整队伍机制。Constitution受仓库专门修改规则保护：先在Current State准确记录事实并附拟改句段；涉及宪法变更时依照Owner对长期语义的确认执行，普通实现者不得擅自重写。
5. 8d69a2b已更新的任务历史卡语义继续保留，不能从旧审计重新引入title-only状态描述。
6. 完成实际代码修复后更新Current State与Roadmap的事实、验证基线、下一项。只写本轮亲自验证结果；新文档提交不反过来成为实现基线。

**验收**：人工逐条审查3个冲突是否有唯一有效解释；用现有mortality/导入测试验证描述对应行为。无需为每句文案写正则测试。历史参考链接可定位，版本与发布记录保持真实。

**兼容与边界**：文档不能通过重新定义期望让代码缺陷“消失”；产品语义确需改变时单独列明决定及影响。规范中的事实性修正与长期原则变化分开处理。

**Codex任务摘要**：F16 的死亡语义子范围已在 B1d 完成对照与最小文档修正；世界包版本上限与 Party 未来机制边界仍是开放的文档冲突，需后续单独冻结，不能拿旧规范恢复版本上限或在本轮推导长期语义。

## F17

**NPC自主行动：依据正式世界状态给予行动机会。**

**定位与目标**：`gm-runtime.js`WorldAgency planning request入口；`src/runtime/npc-turn-planner.js`；`scripts/ai-bridge.mjs`world agency提示；TurnActionSet。当前narrative-only无NPC候选，最多1次NPC攻击＋1次受限离屏移动为历史接受范围。

**先固定机制选择**

建议第一阶段保留单NPC预算，只修“是否需要机会”的判断和诊断；第二阶段再扩展多NPC、NPC→NPC和defend。玩家说话是否推进冲突时间，应由正式动作/场景规则决定。一次纯界面操作不应消耗游戏时间；有时间推进的对话/等待在持续危险中是否允许NPC行动，形成明确体验规则。

**实现步骤**

1. 从当前session和现有事件/存储条件派生`agencyEligibility`，包含是否推进时间、是否有当前正式敌对/持续冲突依据、可行动NPC及原因。先复用现有正式来源，字段不足时出具体补充方案，避免为此建完整encounter引擎。
2. narrative-only是处理结果类别，不能单独决定世界冻结。满足正式机会条件时仍可发WorldAgency request；无机会时返回`not-needed`及原因，区别于`no-eligible-actors`、`provider-failed`、`budget-exhausted`。
3. 候选按F04的active-action资格筛选：presence、reach、能力/状态、Party规则。死亡、已离场和不能主动行动的人不进入决策。
4. 在既有单NPC预算下，先保留原调度时点；明确玩家多个attempt结束后是否再给NPC一次机会。不要修复中悄悄改为每个玩家子动作都触发反击，导致伤害次数激增。
5. 多NPC扩展时让planner返回受限action数组；按冻结的稳定排序/优先级执行，每个actor有本轮预算，不能重复提案刷次数。实际尝试逐条进现有resolver和工作副本，前一动作使目标倒下后，后一动作按最新资格处理。
6. NPC→NPC和defend需要明确目标集合和可执行后果；支持前不得仅在schema允许任意kind。defend影响后续check/减免时必须有正式有界操作及持续/失效规则。
7. 离屏移动继续遵守已接受的相邻/位置约束，不把所有世界NPC每轮发给模型。请求数量与token预算可观测，优先一个有界planner请求涵盖本轮候选。

**回归验收**：`tests/npc-formal-turns.test.js`、`tests/living-world.test.js`、`tests/turn-action-set.test.js`：安静场景无需行动；持续危险且时间推进的对话/等待有机会；纯UI操作无机会；无资格NPC不行动；预算稳定；NPC中途失效不执行；多actor扩展后次数和顺序可重放。

**兼容与边界**：世界持续活动会影响难度与节奏，不能作为无感热修开启全部能力。第一阶段的单NPC上限保留；提供原行为/建议行为的相同场景对照供Owner决定。

**Codex任务摘要**：按已确认的时间推进/危险规则实现F17第一阶段eligibility与诊断，保留单NPC预算；多NPC、NPC→NPC、防御作为单独有验收的扩展任务。

## F18

**长程软记忆：先能找回既有记录，再建立可靠摘要生产。**

**定位与目标**：`src/runtime/context-builder.js::selectCanonMemory`、GM叙事记录保存与80条裁剪、`narrative-prompt-compiler.js`记忆输入、`session-v2.js`和schema。当前读取memorySummaries与最近3条正文，但缺普通叙事持续写入链。

**分阶段实现**

1. **先修仍在存档中的检索**：在既有最多80条记录中做有界相关性选择，保留最近3条用于连续性，再补少量旧记录片段。优先exact actor refs、明确地点/物品、动作与短语；中文可用现有分词或轻量字符n-gram，必须使用中文样例验收。无需立即引入向量库。
2. 片段标注recordId、turn、primaryText来源和可见人物；检索结果只是“曾有这段叙事”。hard facts与soft recall分别传入，不能让旧叙事覆盖当前位置、生命和正式关系。
3. **建立摘要生产**：推荐复用Narrator可选软记忆输出，或在已有回合整理时汇总已提交记录。字段最小包含id、sourceRecordIds、sourceRevision/hash、fromTurn/toTurn、subjectRefs、kind（承诺/线索/对话等）、summary、attribution及active/superseded状态。具体字段纳入当前canon.memorySummaries允许结构并校验。
4. 候选摘要只在本轮成功提交后成为可用记忆；若在stage阶段构建，随同候选保存并在失败时整体回滚。异步摘要使用baseRevision和源hash校验，过期结果不得覆盖新叙事。
5. NPC说“我杀了他”记录为该NPC的声称，不能转换成“他已死”的fact.assert。对同一承诺后续反悔，保留两个有时间和来源的版本，并让当前检索显示后续变化。
6. Narrative Retry必须使原记录派生的摘要失效/替换。使用同一记录身份和修订标识；不能每次retry新建另一份互相冲突的记忆。
7. **处理80条外的记录**：裁剪前保证重要内容已有可验证来源的软摘要或持久归档。摘要失败时保留待处理来源，使用有界本地backlog/外部存档的具体方案；禁止先删除唯一来源再宣称可恢复。归档位置和读取方式遵循现有存储架构，评审后落地。
8. 明确双预算：可存储记忆数量/大小与每次模型输入预算分别控制。建议先检索少量高相关摘要，保证近期片段仍保留；不能把全历史塞入每次assessment和Narrator。
9. 与F02复用soft-context输入结构，与F11复用来源绑定和修订机制。两类用途仍有区别：重大事件是日志摘要，承诺/关系语境可能不够重大也值得记忆。

**回归验收**：`tests/context-builder.test.js`与实际保存/叙事契约测试中，第2轮自然正文出现承诺，第40轮查询能找回，第100轮通过摘要/归档仍可追溯；不能手工fact.assert冒充生产验证。覆盖中文姓名/代词、否认、撤回、重试、摘要请求失败、过期结果、token预算和读取旧档。

**兼容与边界**：旧档缺summary时从仍有的原文只读检索；已裁掉又无来源的内容不补造。新记忆默认soft authority；不向长期事实添加未经程序确认的结果。

**Codex任务摘要**：分F18a既有正文检索、F18b摘要生产/修订、F18c裁剪保护交付；每段使用自然正文→生产路径→查询的测试，不能靠手工事实绕过缺口。

## F19

**NPC攻击：把本人的合法能力引用传到共享resolver。**

**定位与目标**：`gm-runtime.js`NPC attack assessment构造与后续resolver调用；`npc-turn-planner.js`输出归一化；actor mechanics目录。当前method文字不绑定ability/item，自动反击常落入通用伤害。

**实现步骤**

1. 为每个候选NPC构建当前已支持的actor-owned means列表：稳定能力ref、名称、用途、可用性、所需资源以及受支持规则引用。现阶段NPC装备不支持时不伪造inventory候选。
2. planner输出可选 singular exact `abilityRef` 与 targetRefs；进入 Resolver 才转换为既有 `abilityRefs`。描述性method用于叙述理由，不参与绑定。提示中要求只能选择该actor提供的候选。
3. 对输出绑定进行校验：引用存在、属于该actor、符合动作族、资源/状态允许。引用另一个NPC能力或玩家物品时拒绝并给出诊断；不要自动改成最强能力。
4. 将合法能力放入实际ActionAssessment的abilityRefs及resolver支持的normalized字段；按现有接口核对对象形状。本轮按 Owner 冻结范围保留既有 check/seed/generic policy 与 shared Resolver 入口。
5. 使用F01统一规则选择、F06伤害来源、F03减免顺序。F20输出每个NPC attempt的手段来源和最终结果，确保模型知道是谁用什么影响了谁。
6. 若真实 Ability 已有正式 resource-cost source mapping，复用既有事务语义；缺少 mapping 时停止受影响的 cost-bearing 范围并报告，不发明费用契约。无额外规则的普通 numeric-damage Ability 主链可独立完成。
7. Owner 2026-09-09 冻结：合法 actor+attack+target proposal 完全省略 `abilityRef` 时保留既有 generic/basic compatibility，并记录 transient `fallbackReason: npc-attack-means-omitted`；显式 unknown/foreign/unsupported/malformed ref 拒绝 proposal，无 NPC Attempt。无 planner/no-op 继续无 NPC Attempt。method 不绑定、不修复 ref，不自动改选 Ability。

**回归验收**：`tests/npc-formal-turns.test.js`、`tests/actor-generic-resolver.test.js`：能力damage1与1000在固定check下形成不同计算伤害，高伤实际损失仍按目标当前生命封顶；两NPC不同能力独立；无效/越权引用拒绝；资源不足不消费；世界正式规则有效；缺means路径有明确fallback。

**兼容与边界**：不要求本项实现完整NPC inventory/equipment。新增规划字段先通过normalizer/schema并兼容旧响应；能力规则来自实际世界资料。

**Codex任务摘要**：修F19 planner→NPC assessment→共享resolver的means绑定，打通已有能力并保留正式规则；以damage1/1000对照证明生效，禁止只改prompt文字。

**F19 本轮交付（2026-09-09）**：起点 `e3ad758d5b1aa797b0aebb839a1d183298bb3adc`；implementation `b6bf7b54bd3f7f412a42492d4831460535ed6f7b`；`PM_REVIEWED`（Owner 本轮确认 ChatGPT 独立复核已通过）。唯一 shared candidate/means projection 位于 npc-turn-planner，每 NPC 16 项、name 120 字符、exact ref 220 字符；通过现有 `resolveCombatDamagePolicy()` 验证支持格式，不新增 damage parser。safe shape 限身份/描述/来源与既有 damage/data.damage，额外 structured rules、重复 ref、冲突 damage 均不可选。无第二套 bridge ownership validation。

真实验收链：direct callback / World Agency provider messages → normalizer → npcAttackAssessment.abilityRefs → shared resolveTurn/combatDamageOps → approved/applied combat source → 本人 Ability canonical name → existing combatResults → final Narrator provider messages。相同 NPC/check/seed/Health20 的 damage1/1000 在既有暴击结果下批准2/20，Health cap 保持；两个同名 NPC/同名能力用独立 refs 在 production request/envelope 中区分。foreign/unknown/malformed/unsupported + 合法 method 均拒绝，Player Attempts/approvedOps 与无 NPC baseline 相同；omitted + Ability-name method 保持 generic3 与 transient fallbackReason，formal source/means 均缺省。

资源调查：六个 manifest 原包 Ability 定义字段为 name/description/requirements/bonus/cooldown，无 structured cost/damage；NPC abilities 均为 prose。requirements 类型为 characterLevel/skill/trait。Resolver 消费已有 assessment.mechanicalProposal.resourceCosts，但当前 Ability source 没有正式 producer/mapping；本轮未扩展该 contract，也未把有额外 structured rules 的能力当成免费攻击。普通 numeric-damage Ability 主链已完成，原包未支持规则仍不可选。

F19 implementation 时的 Codex local evidence：四目标文件合计121/121（含 production-cutover63/63）；full Node859/859；docs7/7；修改 JS/MJS syntax、diff checks PASS。SDL full suite 30秒上限后同一 native command 完整通过。当时未调用真实模型、未运行 Chromium；无 UI 改动；当时交付状态为 CODEX_VERIFIED。Owner 本轮确认其后 ChatGPT 独立复核通过，F19 当前为 PM_REVIEWED；上述计数保持 Codex local evidence，Capability Gate 单独记录。

## F20

**Narrator战斗输入：最终 provider messages 必须保留全部正式战斗结果关联。**

**定位与目标**：`gm-runtime.js` 结果本地化、`narrative-prompt-compiler.js` 压缩与真实 provider message builder。当前 damage 数字存在，但 attacker/target/check 关联在压缩中丢失，additional consequences 也未完整进入最终 combat facts。

**实现要求**

1. 使用 B0/F05 已确认的**现有正式结果来源**构建 Narrator 所需战斗事实；本文件不预先规定必须叫 `CombatEvidence` 或必须修改 Reducer interface。
2. 最终消息中的每个战斗结果至少能唯一关联：attempt/check、attacker、target、outcome、实际 applied damage；若现有正式结果可可靠提供逐次 before/after 与 mortality 变化，也应一并保留。
3. participant 引用统一走一份局部 actor-ref 映射；同名人物不能依赖显示名猜目标。
4. 玩家主攻击、NPC反击、compound/multi-hit 都进入完整结果集合；不能只保留 primary combat。
5. 0实际伤害仍可作为成功/失败后的结果事实表达，但不得制造非法 `combat.damage amount=0` StateOp。
6. 兼容旧 primary combat 投影时，它必须派生自同一完整结果来源，不能独立重算。
7. Prompt 预算优先删除修饰文本和重复字段，不能静默丢弃正式后果；若现有 envelope 无法容纳，先形成具体容量证据再设计方案。
8. Narrator 只能表述固定结果，不估算伤害、不补死亡、不反转成败。
9. 验收必须解析**真实最终 provider messages**，不能只断言 GM 内部 brief/helper 正确。

下面仅是**结果语义示例，不是冻结字段名或 schema**：

```json
{
  "combatResults": [
    {"attemptRef":"attempt@1","checkRef":"check@1","attackerRef":"actor@1","targetRef":"actor@2","outcome":"success","appliedDamage":10},
    {"attemptRef":"attempt@2","checkRef":"check@2","attackerRef":"actor@2","targetRef":"actor@1","outcome":"success","appliedDamage":2}
  ]
}
```

**回归验收**：玩家攻击+NPC反击、同名NPC、两NPC、多击、0实际损失、dying/formal death。每条真实伤害在最终 messages 中能唯一定位攻击者、目标和 check；数值与正式 applied result 相符。

**兼容与边界**：优先纯派生，不改 Session。若 F05/B0 证明需要保存新证据，schema/persistence 由独立明确授权处理。JSON结构正确不等于叙事质量完成，真实模型表达另做体验验收。

**Codex任务摘要**：以最终 provider envelope 关闭 F20 的关联丢失；字段名与数据接口由 B0 后的真实 seam 决定，不预先发明新 DTO。

## F21

**任务奖励：导入编译、终结操作和发放凭据形成闭环。**

**定位与目标**：`scripts/refactor/world-ir-compiler.mjs`保留rewards；`trigger-runtime.js::compileProgressionEffects`调用终结规划未提供rewardOps；`quest-lifecycle.js::planQuestTerminalProgression`已有显式rewardOps入口；Reducer completed设置rewardApplied=true。当前原包奖励仅诊断为历史接受限制。

**先固定兼容政策**

建议第一阶段明确显示“奖励不支持/未验证到账”，保留当前任务完成政策；第二阶段只支持原包已确认的资源与物品奖励。混合支持/不支持奖励推荐整组标记不支持，避免玩家以为拿到全部奖励。是否允许部分发放、以及失败奖励是否阻断任务完成，需Owner确定具体体验。

**实现步骤**

1. 从当前manifest的真实Quest rewards原件收集类型、数量、资源/物品指向、来源位置与示例，形成支持表；不要将测试fixture中的一个假定结构当所有External包的实际格式。
2. 编译为内部`rewardDescriptors`，精确绑定资源语义/模板ID；受益人为当前玩家或已支持对象。保留sourceRefs，无法唯一匹配返回兼容诊断。
3. 任务完成时根据当前session解析精确实例和接收者，将descriptor转为已支持的resource.adjust/inventory操作；借用既有`planQuestTerminalProgression(...,{rewardOps})`入口，保持终结证据一致。
4. 所有reward op附任务实例ID、正式完成证据和确定性opId。奖励引用模板不足以保证唯一，必须关联这一次Quest实例与终结行为。
5. 按已决定政策将completion与rewardOps放入同一原子批次。推荐已支持奖励：验证失败整批回滚；成功后完成和发奖同时成立。未知奖励：当前兼容模式允许任务完成，但明确记录unsupported且无到账声明。
6. `rewardApplied`目前不能证明发奖，不可直接改名后用旧值补发。建议新增或派生`rewardSettlement`状态：none/applied/unsupported/unknown-legacy，并用receipt记录实际rewardOpIds、来源hash和接收者；是否持久化optional receipt由共享schema负责人评审。
7. applied只能根据本次完整实际操作证据或可信历史receipt成立。全部奖励预期op与实际op对应后生成receipt；有合法clamp时区分宣称奖励和实际到账数量。
8. 重复触发、保存失败、恢复或读档，先依靠Quest终态与事务/op幂等，再以receipt确认结果；不能因为缺receipt就给已完成旧Quest再发一遍。
9. UI显示发放结果和兼容状态，但历史任务卡继续保留8d69a2b生命周期标签＋标题规则；奖励详情可以在Journal/结算详情中呈现。叙事“获得金币”必须以实际rewardOps为依据。
10. 旧completed+rewardApplied=true而无证据的记录标unknown-legacy。用户若需要补发，另提供明确预览、来源和幂等修复命令；首期不批量改旧档。

**回归验收**：`tests/world-progression-quest.test.js`、`tests/quest-lifecycle.test.js`、`tests/state-reducer.test.js`、真实WorldIR导入测试：资源/物品奖励到账；未知类型诊断；混合政策；数量/资源边界；offer未接受不能完成发奖；终结重复、保存失败恢复、旧档unknown；事务失败没有半份奖励。

**兼容与边界**：不扩展关系奖励等当前排除的结果族。新receipt与旧rewardApplied并存时写明优先级；避免永久保留两个可独立修改的“是否发奖”真相。

**Codex任务摘要**：分F21a奖励支持诊断与到账语义、F21b实际原包编译/原子发放两段；复用现有终结入口，以实际op证据关闭验收，旧档不自动补发。

## 22. 需要 Owner 决定的机制清单

Owner checkpoint 只用于**现有 Authority 无法回答且会改变玩家体验、长期语义、兼容或重大架构**的事项。普通实现细节先查现有权威，不预先上交 Owner。

| 机制 | 当前可直接做 | 只有何时需要 Owner | 影响项 |
| --- | --- | --- | --- |
| 缺伤害定义时的 fallback | 保留现有 10% 行为并补来源/诊断 | 要改变数值政策或支持新的伤害表达式 | F06、F19 |
| 多效果道具消费 | 先查现有正式 item consumption Authority | Authority 真空且“全部无变化/部分失败/未知效果”存在多种玩家可见选择 | F07 |
| 开场 hard requirement 分类与参与者保护 | F10 implementation 已按冻结的 live source representation 完成并经 PM review；Actor/Opening Gate 已 `PM_REVIEWED` | 需要 persistent group state、group combat、promotion 才需另行冻结 | F10 |
| NPC 世界行动 | 保留当前已接受预算，先查已有 time/scene Authority | 要扩多 NPC、NPC→NPC、防御或改变时间推进体验 | F17 |
| 长程软记忆 | 先做仍在存档正文的有界检索 F18a | 要新增摘要生产、长期归档/裁剪策略 | F18b/c |
| 任务奖励兼容 | 先准确诊断现有支持范围 | 要定义新的奖励类型、混合奖励或历史补发 | F21 |
| Major Event AI摘要 | 先关闭全文复制 F11a | 现有 Narrator/事件结构不足，需要扩模型 contract | F11b |
| 大型 UI / 完整角色创建 | 保持当前延期范围 | 新流程/布局明显改变玩家体验 | F15 |

任何 Owner 请求都应附：现有 Authority、真实复现、候选 A/B、玩家差异、迁移/兼容风险。不要把函数名、helper 位置、DTO 命名等普通工程选择提交给 Owner。

## 23. 团队拆分、实施顺序与实时进度

### 23.1 数据边界与共享文件纪律

| 责任域 | 主要内容 | 易冲突文件 | 原则 |
| --- | --- | --- | --- |
| 规则/战斗 | F01、F03、F04、F06、F07、F19规则端 | `rule-resolver.js`及必要调用端 | 按行为闭环修；调用端可改，禁止无关重构 |
| 事务/恢复 | F13及必要的 persistence/controller seam | `turn-controller.js`、`app.js`、GM事务入口 | 独立任务；不和普通Resolver修复混在同一波 |
| 结果证据 | F05、F20 | Reducer/settlement/GM/prompt compiler | 先找现有 evidence seam，再决定最小接口 |
| Actor/Opening | F09、F10 | `gm-runtime.js`、`opening-plan.js`、schema/prompt | 一个 ref 体系；名称不成为独立身份 Authority |
| Action理解/AI错误 | F02、F08 | GM request、bridge、provider message builder | 最终 provider messages 为验收终点 |
| UI projection | F12、F14、F15、F11a | `app.js`、selectors、styles、E2E | 只消费正式状态；保留 `8d69a2b` 任务卡行为 |
| 软记忆/能力扩展 | F18、F17、F21等 | context/GM/schema/compiler | Core Gate 后按 Owner 已批准范围推进 |

文件范围按**行为闭环**划定，不把“只允许改某一个文件”当目标。若真实调用链要求修改必要调用端，可以修改；但禁止借任务机会重排大文件、建立未来 framework、统一所有相邻机制。

### 23.2 冻结的实施顺序

| 阶段 | 项目 | 进入条件 | 收口条件 |
| --- | --- | --- | --- |
| **B0 — 短调查** | 只回答 rule selection、operation evidence、actor/ref binding、normal/recovery assembly 四件事 | 当前 HEAD / active docs / worktree 已核对 | 一张调用链与接口表；具体修改入口；不写产品代码、不发明新架构 |
| **B1a — Rule correctness** | F01 + F03 + F04 | B0 对应 seam 已确认 | 规则优先级、伤害顺序、目标资格在真实调用链闭环 |
| **B1b — Recovery correctness** | F13 | B0 recovery seam 已确认 | V2 正常/恢复复用正确路径；不重掷、不重复 apply/persist |
| **B1c — Result evidence** | F05 + F20 | B1a 结果稳定；B0 evidence seam 已确认 | 逐次 before/after 与最终 provider combat results 共用同一正式结果来源 |
| **B1d — Mortality projection** | F12 + F16死亡冲突 | B1a/B1c 的正式状态结果可消费 | 0HP/dying/dead 在 UI、Narrator契约与 active docs 一致 |
| **Core Gate** | 汇总 B1a—B1d | 上述任务均经独立复核 | 只能宣称裁定、伤害、逐次结果、死亡投影、Narrator结果输入与恢复链可信 |
| **B2a — Action context/error** | F02 + F08 | Core Gate | 指代语境到达最终 assessment messages；错误状态各层一致 |
| **B2b — Actor/Opening** | F09 + F10 | F09 与 F10 均已完成对应 PM review | 同名独立 Actor 不合并；hard requirement 分类与 actionable individual 不被静默 crowd-out |
| **Actor/Opening Gate** | 汇总 B2b | B2b 经 Codex aggregate verification 与 PM 独立复核 | 只能宣称当前支持范围内的 Actor identity / Turn0 cast 链可靠；不将 Codex verification 表述为 PM rerun |
| **B3 — 已有能力闭环** | F07、F11a、F14a、F15小修、F18a | 各项现有 Authority 已核对 | 关闭已有功能的确定局部缺陷；不自动进入扩展机制 |
| **B4 — 经批准能力扩展** | F06第二阶段、F17、F18b/c、F19、F21、F11b等 | 对应 Owner checkpoint 已冻结 | 按批准语义与真实世界输入逐项验收 |
| **Capability Gate** | 仅汇总实际批准并实现的 B4 能力 | 对应 B4 项完成 | 不把未批准/延期能力算入失败，也不阻塞 Core Gate |
| **最终体验收口** | 已批准范围的真实世界与 UI | Core + 所需后续 Gate | Owner 可试玩的真实链路；未完成能力仍明确 deferred |

**Core Gate 不包含** F09/F10 Actor identity/Opening、F18 长期记忆、F21 奖励或其他 B4 能力。
**Actor/Opening Gate 不包含**长期记忆、奖励或完整 NPC 世界自主行为。
Gate 名称与报告必须避免过度宣称。

### 23.3 B0 的固定产物

B0 是一次短调查，不是新一轮全仓审计。只交付下表，不实施 F 修复：

| 问题 | Authority / 当前选择点 | 真实生产调用链 | 当前断点 | 首选修改入口 |
| --- | --- | --- | --- | --- |
| 正式规则如何选择 | Runtime rule-selection / validation point 在 `validateAuthoritativeActionAssessment`；正式选择点由 `ActionAssessment.checkSpec` 进入 `rule-resolver`，最终检查由 `resolveTurn` 固定化。 | `playPreparedSessionAction` → `buildActionAdjudicationRequestV2` / `requestGmActionAssessment` → `beginTurnV2` → `resolveTurn` → `validateAuthoritativeActionAssessment` → seeded roll/check。当前优先级是：`candidate.ruleId` 的结构化适用性校验；当前 targetId formal；normalizedAction formal；攻击目标的 `combat.checkRule`；最后 `genericCheckAuthority`。 | `candidate.ruleId` 目前只做 map lookup，未在选择点充分验证其对当前 actor、target、action 的适用性；`candidate.skillId` 会改变选择路径。没有可用 rule、target、known skill 或有限 difficulty 时才进入 generic fallback，仍失败则 `constrainToNarrative`。 | B1a 最小入口是 `src/runtime/rule-resolver.js` 的 `validateAuthoritativeActionAssessment` 及其同文件选择辅助逻辑；保留 `resolveTurn` 的固定 check 执行层。 |
| 逐次结算证据 | Authority 在 `stateReducer.applyStateOps` 的真实应用结果；Settlement 只消费 `appliedOps`，Narrator 的 combat context 也复用同一 reducer preview。 | `resolveTurn` → `approvedOps` / `combatDamageOps` → `validateStateOpBatch` → `applyStateOps` preview → `projectSettlements`；正常 V2 再经 `prepareTurnV2Staging` → `stageTurnV2WithTriggers` → `stageTurnV2`，将 reducer 结果同时交给 settlement、check reveal 和 narrative record。 | `applyStateOps` 只返回最终 session 与 `appliedOps`，`applyOne` / `applyCombatDamage` 没有逐操作 before/after；projector 以整批 old/new snapshot 投影，连续 operation 的独立状态在 reducer 应用边界后丢失。`confirmedCombatContext` 只覆盖主/附加 combat 摘要，不能提供完整逐操作证据。 | B1c 首选现有 `applyStateOps` / `applyOne` 应用边界，增加窄的内存 transition 结果或 helper，由 Settlement 与 Narrator 共同消费；B0 不设计 CombatEvidence framework，也没有证据要求新增 Session schema 或持久化 DTO。 |
| Actor identity / model ref | model-local `actor@N` 由 `buildNarratorActorRefs` 建立；authority/ref binding 在 `prepareTurnV2Staging`，Turn 0 directed cast 另经 `resolveOpeningPlanV2`，最终由 reducer 的 `actor.spawn` 与 scene projection 落地。 | `beginTurnV2` → Narrator `actorProposals` → `prepareTurnV2Staging` → `resolveActorProposalAuthorities`（只接受 exact structured `definitions[proposal.ref]`）→ `planAuthoritativeActors` / `planGeneratedActors`（生成 `actor.spawn`）→ `bindActorRefs`（speaker/op refs）→ scene reconciliation → `applyStateOps`。Turn 0 是 `resolveOpeningPlanV2` → `pendingOpeningActorOps` → 同一 binding/reducer 路径。 | F09 修复前，existing actor / canonical definition 会被 proposal name、normalized name 或 authoritative alias 自动提升，且 generated planning 用 normalized name reservation 阻断独立 proposal。当前 unbound validated individual proposal 由自己的 ref 形成 stable ID；显式 existing `actor@N` / structured ref 继续复用 exact ActorInstance。retry/reload 继续复用 `narrativeRetrySnapshot` / `openingPlanSnapshot` 与稳定 ActorInstance ID；恢复时重新装配 adapter。 | B2b 最小入口是 `prepareTurnV2Staging` 内的 `resolveActorProposalAuthorities` → `planAuthoritativeActors` / `planGeneratedActors` → `bindActorRefs`；F10 的 Turn 0 入口是 `resolveOpeningPlanV2` / `pendingOpeningActorOps`。F09 不新增 identity schema。 |
| 正常执行 / recovery | 正常路径由 `playPreparedSessionAction` 装配 `createTurnController` adapter；transaction phase 与 atomic guard 由 `turn-controller` 维护，V2 staging/preflight 在 `gm-runtime`。 | 正常与 recovery 均通过 `stagePreparedTurn` / `preflightPreparedTurn` 按 Session 版本选择 V2 或 legacy；V2 正常与恢复继续经过 `stageTurnV2WithTriggers`（prepare/stage）→ `preflightTurnV2` → shared presentation order → 再次 preflight → persist/apply → finalize。Opening 也使用同一版选择层。 | B0 时已确认的断点是 recovery 固定 legacy adapter；B1b 已将其收口到共享 adapter 与 presentation seam。Transient recovery snapshot 仍只保存 resolution、draft、staged、baseRevision、`nextSession`、checks/appliedOps 等临时事务数据；可调用 adapter 与完整 live runtime context 仍不序列化。 | B1b 实现位于 `src/app.js` 的版本选择 / presentation helper 与 `src/runtime/turn-controller.js` 的 recovery serializer；保持 `turn-controller` 状态机不变，不引入第二套 transaction framework。 |

B0 可以引用少量直接相关 active docs、schema 和 tests；不阅读 archive 年表，不重新验证全部 21 项，不设计完整新 DTO/framework。完成后把实际表格更新回本文件，并由 ChatGPT 用它冻结下一份 Codex Task。

F10 之外，**Group Population / Group Resolution B0** 只读调查已经完成；它不属于 F10 implementation，也不在本文件中定义 persistent group state、group-scale resolution、promotion 或 Faction affiliation/control。

### 23.4 执行进度台账（Codex 每个任务必须实时更新）

**状态枚举**：`NOT_STARTED` / `INVESTIGATING` / `IMPLEMENTING` / `CODE_COMPLETE` / `CODEX_VERIFIED` / `PM_REVIEWED` / `BLOCKED_OWNER` / `DEFERRED`

| 阶段/任务 | 状态 | 起点 SHA | 实现 SHA | Codex 验证 | PM 独立复核 | 关键证据 / 阻塞 | 下一步 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B0 | PM_REVIEWED | 8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597 | `e77ce587ed99ae535091e062061e849c031df96c` | SDL runtime：`git diff --check` 已检查（仅附件原有 Markdown 硬换行行尾空格提示）；`node --test tests/repository-documentation.test.mjs` PASS（0/7 failed）；B0 plan structure assertions PASS。 | PM 独立复核：remote `fcf49b342360f168bd6cce71ab3da7d8413d2241` 已核对；`8d69a2b..fcf49b3` 仅新增/更新 execution plan；已独立对照 production code 检查四个 B0 seam；未发现阻塞 B1a 的冲突。 | 已直接核对 `app.js`、`gm-runtime.js`、`rule-resolver.js`、`state-reducer.js`、`settlement-projector.js`、`turn-controller.js` 及 rule/settlement/actor/opening/recovery tests；未发现改写 runtime schema、Session format 或 Product Authority 的前提冲突。 | B1a implementation 已完成，等待 PM 独立复核 |
| B1a F01/F03/F04 | PM_REVIEWED | `fcf49b342360f168bd6cce71ab3da7d8413d2241` | `8bbf043e21bdccf3699aa59627c3e6f3af8004a2` | focused：`node --test tests/rule-resolver.test.js tests/action-adjudication.test.mjs tests/incoming-combat-armor.test.js tests/actor-generic-resolver.test.js` PASS（0/81 failed）；相邻：`node --test tests/world-session-ui.test.js tests/npc-formal-turns.test.js tests/compound-actions.test.js tests/state-reducer.test.js` PASS（0/50 failed）；`node --check src/runtime/rule-resolver.js`、`node --check src/app.js`、`git diff --check` PASS。 | PM 独立复核：remote HEAD `f4aa6fe67c3c5d5e76509a29d0b34b12a7a106e7` 已核对；`fcf49b3..f4aa6fe` 仅两个预期 commit；implementation `8bbf043` 只修改 F01/F03/F04 所需生产代码和 tests；docs `f4aa6fe` 只修改三份 active docs；F01/F03/F04 的生产实现与关键回归已独立检查；未发现阻塞问题；B1a 当前支持范围已通过 PM review。 | F01：`candidate.skillId` 不再抢先 generic；explicit rule 以现有 `id/kind/target` 结构化数据校验并保留 target/action formal 顺序，正式 rule 固定 skill/DC/outcome。F03：移除 armor 前的 HP 截断，改为 mitigation/rounding 后在生成 `combat.damage` 前按当前 Health 截断；2HP + raw15 在 50%/90% armor 均应用 2，减免到 0 不生成 op。F04：attack 只要求 present/location/area/reach，`canRespond=false` 仍进入 Check；UI present actor catalog 保留该 actor，非 attack response restriction 保持。残余风险：opaque same-kind/no-target formal rule 当前按 unscoped/global 处理；未来若世界出现多个此类规则需重新冻结 rule-scope contract。F04 本轮只关闭 confirmed attack/`canRespond` 错绑，没有创建通用 targetability framework。未验证：真实浏览器/长期 Session hands-on；未发现现有生产 compound multi-damage generation。 | B1b F13 implementation 已开始 |
| B1b F13 | PM_REVIEWED | `48e53a5f9e777d8125429faba241721e43669871` | `dea881778eb69649b23bbdaa9540974ff212af7a` | focused：`node --test tests/turn-controller.test.js tests/runtime-v2-production-cutover.test.mjs` PASS（0/74 failed）；相邻：`node --test tests/atomic-guard.test.js tests/state-reducer.test.js tests/compound-actions.test.js tests/npc-formal-turns.test.js tests/world-session-ui.test.js` PASS（0/62 failed）；isolated Chromium follow-up recovery 4/4；相关 JS `node --check` 与 `git diff --check` PASS。 | PM 已核 remote HEAD `b7b116e1c9dab6b1d7fde9c99590205ef89ff26b`；follow-up implementation `dea8817` 与 docs `b7b116e` commit boundary 正确；App recovery wrapper 已真实返回 presentation rollback callback；save-failure → abandon 的 App-level Chromium 路径已独立检查；recovery contract/envelope/pipeline/status 在读入时显式验证；old legacy 为窄兼容，old V2 fail closed；true stale 自动清理，其他 malformed/unavailable 保留 raw blob + explicit discard；未发现 B1b 阻塞项。 | recovered presentation wrapper 现在回传 shared `presentPreparedTurn()` rollback callback，save failure 后 abandon 会清除本回合未提交 Action/Check/Narrative；`restoreRecovery()` 显式验证 contract/envelope version、pipeline、status、required payload 与 V2 actor bindings；旧 legacy 仅保留窄兼容，旧 V2 缺失新 envelope/identity 数据 fail closed；true stale 自动清除，其余 unavailable/malformed/mismatch 保留原始 recovery blob、具体 code 与 explicit discard。 | B1c F05/F20 implementation 已开始 |
| B1c F05/F20 | PM_REVIEWED | `2dbb50354edfd1677f80b3b259d5f13fdd03a405` | `cddb34c`（localization follow-up；前一 `7c6ad45` 与原主体 `0d1ace0` 保留） | 直接 cluster `128/128`；相邻：B1a Resolver/Action/Armor/Actor `81/81`、Atomic/Mortality/TurnController/UI `59/59`、文档契约 `7/7`；`node --check src/gm-runtime.js`、`node --check src/runtime/narrative-prompt-compiler.js`、`git diff --check` PASS；回归覆盖 actorRef、same-name refs、Attempt/check/op/causedByOpId 保真与 method/rawText 保真；SDL `repo.status` 因 LadybugDB 未初始化不可用。 | PM 独立复核：remote HEAD `31b5cab3dd0690284ba007dc26e2551e418cc604` 已核；B1c final follow-up `cddb34c` 只删除 recursive string localization 并保留 structured actor-ref mapping；formal `attemptId/checkId/opId/causedByOpId` 保真；`intent.rawText/assessment.method` 保真；same-name actor refs 继续独立；two-hit Dying attribution 与 deadline death separation 继续成立；B1c 当前支持范围无剩余阻塞。 | `buildNarratorActorRefs()` 只保留明确结构化 actor-reference mapping：`attempt.actorId`、StateOp `actorId/actorInstanceId` 到 `actorRef`；`compactOperation()` 继续使用窄 whitelist。formal IDs、`causedByOpId` 与实际 provider prose 保持原值；不改 Reducer/schema/formatVersion，也不新增 sanitizer。 | B1d F12/F16-death implementation 已开始 |
| B1d F12/F16-death | PM_REVIEWED | `31b5cab3dd0690284ba007dc26e2551e418cc604` | `786297447b614fbbc6723b9cd043240a24cd8f4e` | mortality/UI focused `43/43`；Narrator/Context/Reducer/Settlement/Runtime V2 adjacent `160/160`；B1a Resolver/Action/Armor/Actor adjacent `81/81`；Atomic/TurnController/compound/NPC/UI adjacent `59/59`；isolated Chromium `3/3`；相关 `node --check`、`git diff --check` PASS。 | PM evidence：remote HEAD `cc47e7d472b100e4d9010b041b861b9dc9657aa5` 已独立核对；implementation `7862974` 只修改 mortality selector / card projection / direct tests；`activeCharacterIsDead()` 已删除；`mortalityState()` 只用 structured status IDs / presence / current Health Authority；status display name 无死亡 Authority；0HP → Dying；formal dead precedence 成立；isolated Chromium 覆盖 Dying → recovery、formal Dead、unknown；Narrative Style Guide death conflict 已按 Product Constitution 修正；未修改 mortality planner、Reducer、Session schema、actor.despawn、Scene/corpse semantics、targetability；未发现阻塞 B1d 的问题。 | Root cause：`app.js::activeCharacterIsDead` 把 Health=0、localized/status display name 与正式死亡混为一谈，且 Party/Scene 没有共享 dying/unknown projection。修复只新增 `uiSelectors.mortalityState()` 与 card/CSS/test projection；没有改 mortality planner、Reducer、Session v2 schema、`actor.despawn`、Scene/corpse persistence、targetability 或 F16 其他冲突。Narrator/provider inspection 确认 formal `formalDeath`、`enteredDying`、`recoveredFromDying` 继续是唯一叙事 evidence；NPC/Scene lifecycle 保持原 scope。F16 仅关闭 death 子范围，版本上限与 Party 未来机制两个文档冲突仍开放。 | Core Gate 已完成 PM 独立复核，允许进入 B2a |
| Core Gate | PM_REVIEWED | `cc47e7d472b100e4d9010b041b861b9dc9657aa5` | — | B1a focused `81/81`；B1b focused `88/88`；B1c focused `104/104`；B1d focused `43/43`；repository documentation `7/7`；full Node `797/797`；isolated Chromium recovery `4/4`；isolated Chromium mortality/Health `3/3`；相关 `node --check`、`git diff --check` PASS。 | PM 独立复核：remote HEAD `93a1fc2b115bf678bd12ca7b36b72306cea674f2` 已核；`cc47e7d..93a1fc2` 只有三份 active docs 变化；没有 production/test 变化；B1a–B1d 已分别 PM_REVIEWED；Gate 声明没有超出 formal adjudication / damage / targetability / Reducer evidence / Settlement / provider combat results / mortality projection / V2 recovery 范围；Codex Gate regression evidence 为 full Node `797/797`、isolated recovery Chromium `4/4`、mortality Chromium `3/3`；GitHub 当前无 CI workflow/status，上述执行数属于 Codex 本地验证证据；未发现阻塞 Core Gate 的问题。 | 当前支持范围内的 formal adjudication、damage ordering、attack targetability、Reducer atomic transition evidence、Settlement sequential evidence、complete Attempt-local provider combat results、structured mortality projection 与 V2 recovery consistency 均通过直接 contract 和 cross-wave regression；Core Gate 已完成 PM 独立复核。 | 允许进入 B2a F02/F08 |
| B2a F02/F08 | PM_REVIEWED | `93a1fc2b115bf678bd12ca7b36b72306cea674f2` | `168f919c1192620a88a09b279ef9992f7a03ac4a` | F02/F08 focused：Action/AI message `74/74`、bridge `43/43`；相邻：UI + Runtime V2 cutover `76/76`、Resolver + TurnController `67/67`；full Node `801/801`；isolated Chromium `2/2`（HTTP 422 与 legacy `200 + assessment:null`）；相关 JS `node --check`、`git diff --check` PASS。 | PM 独立复核（remote HEAD `aacc9e06d63228e75d7b781e37c37707efa6511f`）：PR #2 保持 Open / Draft / unmerged；`93a1fc2` → `168f919c` 为单一实现 commit，仅触及七个 production/test 文件；`168f919c` → `aacc9e0` 为单一 docs commit，仅触及三份 active progress docs。独立检查 F02 request → provider chain、F08 schema-invalid → HTTP 422 / fail-closed chain 及相关 bridge/browser regression code，未发现 blocking issue；`801/801` 与 isolated Chromium `2/2` 保持为 Codex local execution evidence，非 PM rerun。 | F02 根因：`planningGuidance` 在 GM request 已存在却被最终 Action Assessment user JSON 丢弃，且没有 request-level soft interpretation context。修复新增 request-only bounded `interpretationContext`（最近 3 条 committed dialogue/narration、上一玩家行动、当前 Location/Area 摘要；600/180/400/2400 Unicode budget），只允许 authoritativeContext exact refs 形成 binding，历史/离场 speaker 仅保留 soft provenance。F08 根因：schema-invalid assessment 曾计作 successful/recovered 并以 HTTP 200 `assessment:null` 返回。修复返回 HTTP `422`、`ok:false`、`action-assessment-schema-invalid`，失败 counters/audit/tokens/latency 正确记录；App helper 拒绝非 2xx、`ok !== true` 与 malformed assessment，Runtime 原 fail-closed 路径保持。仅处理本任务冻结范围。 | 进入 B2b Actor/Opening verification |
| B2b F09 | PM_REVIEWED | `aacc9e06d63228e75d7b781e37c37707efa6511f` | `df6d33070d50c746fda5eed861140f24a992627c` | F09 Runtime V2 staging `61/61`；NarrativeDraft contract + NPC formal `10/10`；full Node `805/805`；`node --check src/gm-runtime.js`、`git diff --check` PASS。 | PM independently reviewed PR/commit boundaries, production diff, same-name staging regressions, explicit `actor@N` / structured existing Actor path, exact stable-ref collision safety and version/schema boundaries；未发现 blocking findings。 | F09 root cause 已修复：unbound proposal ref 不再按 name/alias 绑定 existing Actor；same-name proposals、same-name Player、explicit actor@N reuse、exact stable-ref collision 均有 staging regression。未改 schema/version/Reducer/persistence/Opening production；Actor/Opening Gate aggregate verification 另行记录。 | F10 与 Actor/Opening Gate 已完成；Group/Faction B0 只读调查结果见下方独立行 |
| F10 | PM_REVIEWED | `999422c5523836166b6dadda7f192801d96ff813` | `042edf639b6320a7bf27ecff55700307d5a69425` | 原始 implementation `01763dd1acb71e280a369af162aa63f698501690`；follow-up `042edf639b6320a7bf27ecff55700307d5a69425`；Story Start/WorldIR/OpeningPlan/Trigger/Turn 0/production cutover focused `175/175`；完整 Node `817/817`；本轮修改 JS/MJS `node --check`、`git diff --check` PASS。 | PM independently reviewed PR/commit boundaries, remote PR/head state（PR #2 Open / Draft / unmerged，base `main`，head `ba06873404dbb370f52636f5d41e77d23355bdc6`）、production diff、Trigger participant preservation、Opening hard-first priority、late-required real-chain regression、group/mentioned non-materialization、directed/fallback parity、existing Actor reuse、`MAX_CAST` boundary and version/schema boundaries; no blocking findings. Existing focused/full/docs counts remain Codex local execution evidence and were not represented as PM reruns. | Trigger event context 保留完整 participants；Opening Source Capsule 作为单一 Actor cast bound，在 MAX_CAST 前稳定优先 required/forbidden/offstage hard participant；三类 Opening requirement 独立传递；directed/fallback parity、existing Actor reuse、16 optional + late required 真实 Turn 0 regression 与 prose 不推断均有回归。未改 Session `formatVersion: 2`、persistent group state、group combat、promotion 或 over-capacity UX。 | Actor/Opening Gate 已完成并保持 `PM_REVIEWED`；Group/Faction B0 只读调查结果见下方独立行 |
| Actor/Opening Gate | PM_REVIEWED | — | — | F09 identity + F10 opening aggregate focused `185/185`；完整 Node `817/817`；`node --test tests/repository-documentation.test.mjs` `7/7`；`git diff --check` PASS。 | PM 独立复核：remote PR/head `0d612fbd70314885275b3e3e755dcfccd4cf2b54`（PR #2 Open / Draft / unmerged，base `main`）；Gate commit boundary 仅三份进度文档；F09/F10 production implementation 在各自 PM review 后保持不变；Gate scope 与 evidence 均未包含 Group Population / Group Resolution。测试计数保持 Codex local execution evidence，不代表 PM rerun 或 CI。 | 验证 same-name independent refs、same-name Player、name/alias/prose 无 identity Authority、structured existing Actor reuse、exact stable-ref collision/idempotency、hard-first/late-required chain、forbidden/offstage preservation、group/mentioned non-materialization、fallback parity 与 GM 仅 materialize `sceneParticipants`；未发现 concrete duplicate name/prose Authority。 | Group Population / Group Resolution 保持 gate 外 |
| Group/Faction capability B0 | PM_REVIEWED | —（只读调查） | —（无实现） | Group Population / Group Resolution B0 已完成 read-only inspection；后续 Faction follow-up 已核对 importer、WorldIR、Session v2 与 StateOp capability boundary。 | PM review 已在 `cd03ff8f70221842a6a7eeb1695b2dbf2432a7c6` 之后完成；独立确认该只读调查没有产生 production implementation，能力边界与当前 gate 范围一致。 | 当前 Runtime 保留 opening/background group requirement，但缺少 formal mutable group-state contract；Faction source data 已由 importer/WorldIR 导入并保留，但 Runtime 缺少 Actor/Group affiliation、Location control 与 faction-wide gameplay contract。Group state 与 Faction affiliation 是不同概念；最终 Group schema/storage/StateOps、Faction affiliation/control 与 hierarchical subfaction semantics 均未冻结。结果只约束后续 repair/design，不形成新 implementation wave。 | 返回既有 B3/B4 repair program；后续 repair 若依赖缺失的 Group/Faction semantics，停止受影响 scope 并报告 dependency，禁止以 prose、name/regex、arbitrary canon facts 或 ad-hoc fallback 模拟 |
| B3 F07 | PM_REVIEWED | `cb998fea11b2b675f199cffc333bf9f698c96f55` | `def3607400969aab6f4922c5a1ea1b0c7880705e` | App compiler `12/12`；Resolver/Reducer `94/94`；相邻 `156/156`；F07 Chromium `12/12`；最终 full Node `851/851`；docs `7/7`；syntax/diff checks PASS。均为 Codex local evidence。 | Owner 本轮确认：PM 已在 implementation `def3607400969aab6f4922c5a1ea1b0c7880705e` 后完成独立复核。 | App 原 effects.find 与两个 Resolver 单 effect seam 已修复。完整 source order、exact resource binding、unique legacy name、same-stack 消费一次、无变化/失败无消费、save-failure→same-candidate retry/reload/idempotency 均有真实链验证。六包预检可区分 bonuses 与 effects，未命中 mixed lifecycle stop，详见下方 F07 记录。 | 保持 F07 scope；F15 已 PM_REVIEWED，F18a 与 B3 aggregate 均已 PM_REVIEWED |
| B3 F11a | PM_REVIEWED | `83f3c13c32c28db72d069a796f2441a0b7ee60f6` | `f015d4fa79c55c056de58741e01fdb94631e4eb8`；follow-up `0450e0c347878c64723df1eb31cee411e476760f` | Runtime V2 production cutover `61/61`；`node --test tests/world-session-ui.test.js` `18/18`；focused Chromium `1/1`（长 Opening Major Event、原回合入口、刷新后链接、缺失记录、truthful durable details）；前一轮 save failure → retry `1/1`；`node --check src/gm-runtime.js`、`git diff --check` PASS。 | PM 在 follow-up `0450e0c347878c64723df1eb31cee411e476760f` 后已完成独立复核；Owner 本轮确认。上述测试计数保留为 Codex local evidence。 | 根因是 Opening Turn 将 `renderedText` 同时写入 Narrative Record 与 Major Event details；F11a follow-up 将 details 修正为中文 `开场已记录为系统事件。`、英文 `The opening was recorded as a system event.`，只描述持久事件事实。完整正文只留在 Record，事件复用 `narrativeRecordIds`；记录缺失时保留短事件卡且不提供操作、不重建正文；无新增 AI call、schema/version/retention/Authority 变化；F11b AI 总结保持延期。 | 保持 F11a scope；F11b 继续延期 |
| B3 F14a | PM_REVIEWED | `cd03ff8f70221842a6a7eeb1695b2dbf2432a7c6` | `5514baaa866bbc32ef5a3e8315c3102035366d70` | 真实 New Game UI F14a 回归 `2/2`；相邻 New Game world-loading E2E `4/4`；`node --test tests/world-session-ui.test.js` `18/18`；`node --test tests/repository-documentation.test.mjs` `7/7`；`node --check src/app.js`、`git diff --check` PASS。controlled baseline 已先复现旧错误残留。 | PM 已独立复核 implementation boundary、production diff、retry/error preservation 与 Session/schema/version boundary，未发现 blocking findings。 | 成功 setup 合并现在显式写入当前 `loadError`，合法成功响应将旧错误清空；source hash/version 缺失时仍保留当前 validation error 与 unavailable UI。F14b 没有实现，也没有修改 Session/schema/version。 | 保持 F14a scope；F14b controlled outcome 见独立行 |
| B3 F15小修 | PM_REVIEWED | `7f01407682ff036c2dcb6fa90c4704d607d86b9a` | `e1e0f8fad8204ff65020d32283bd0a70e1ee9372` | F15 isolated Chromium `5/5`；相邻 Chromium `16/16`（含 F14a `2/2`、Quest 历史卡 `1/1`）；UI Node `18/18`；docs `7/7`；修改 JS/MJS syntax 与 diff check PASS。均为 Codex local execution evidence。 | Owner 本轮确认 PM 已在 implementation 后独立复核通过 | 单一 World/Language/Character 三阶段投影 visible/accessible status、33.33%/66.67%/100% 进度与返回路径，creator 保持第三阶段子路由。中英文 premade/Story Start/语言字幕/creator 往返、同世界 retry、失效选项、新 setup 重置、换世界清理及本地化缓存/B Session 开局通过真实 UI；纯导航没有创建 Session。1600×900、1920×1080、2560×1280 未复现当前 F15 选人布局缺陷，保留 has-character-selection 布局；截图在 ignored `.cache/f15-evidence/`。无 persistent draft/schema/Session Authority 或产品版本变化，完整角色创建仍 deferred。 | F18a 与 B3 aggregate 均已 PM_REVIEWED；B4 保持原边界 |
| F14b controlled race | CODEX_VERIFIED（experiment） | `6de33a38a96742d117db7daf68651fcd2b582dca` | `4e6b570778a5e1834cf349ef4c31d7386ad583fa`（test only） | isolated Chromium `2/2`；F14a/setup adjacent `3/3`；syntax/diff PASS | — | A held→B resolved→A late；normal abort + ignored network signal/body consumed 两种变体，B selection/details/list/Continue 不变；no production defect reproduced | 无当前 production fix；历史未复现说明保持时间边界 |
| B3 F18a | PM_REVIEWED | `b7e9d730520a42143c5ac389bfc367f667a0e8cd` | `99f04731d35ae5b4f9f852018c3855c4fed9862f` | 叙事/production/provider `156/156`；行动/Session 相邻 `76/76`；syntax、diff PASS | ChatGPT 已独立核对 remote commit / production diff / 关键调用链 / 测试代码，未发现 blocking finding；上述测试计数为 Codex local execution evidence，不代表 PM rerun 或 CI。 | Turn 2 中文自然正文经 40 次 production staging/normal save/reload，在最终 provider softOlderRecall 召回；保留 recent 3、来源 refs、固定 top3/600 字、硬状态优先、预算先删旧召回 | B3 aggregate 已 PM_REVIEWED；B4 checkpoint 保持 |
| F16 residual | CODEX_VERIFIED（version docs） / OWNER_CONFIRMED（Party wording） | `a1f2de3aecad3d5a524339830b205df6303956b8` | —（docs only） | importer/library/Party/story-start `75/75`；docs/diff PASS | — | WORLD_PACKAGE_SPEC §5 corrected to exact source-version metadata + structural compatibility；Party current membership is live，Constitution §17 已按 Owner 决定与当前 bounded membership Runtime 对齐 | Party wording 已由 Owner 决定并完成 Constitution 对齐；无产品机制改动 |
| B4 / F06扩展 | DEFERRED | `b7e9d730` | —（read-only） | readiness/六包 hash 与 source-shape scan；详见本节矩阵 | — | 当前六包无 structured damage；numeric/fallback 已支持；完整来源/冲突诊断仍有限 | 当前 corpus 无新格式需求 |
| B4 / F17 | DEFERRED_CAPABILITY | `b7e9d730` | —（read-only） | readiness/六包 hash 与 source-shape scan；详见本节矩阵 | — | current eligibility 有 Scene/Location/Party/status，narrative-only 无 NPC candidates；时间/持续危险语义未冻结 | Owner 本轮选择延期；未来 pacing / formal eligibility checkpoint 保留，当前收口不阻塞 |
| B4 / F18b/c | DEFERRED_CAPABILITY | `b7e9d730` | —（read-only） | readiness/六包 hash 与 source-shape scan；详见本节矩阵 | — | memorySummaries 无 producer；retry 更换同 ID 正文；stage slice(-80) 丢来源；无 safe summary output | Owner 本轮选择延期；未来 summary revision + storage/失败策略 checkpoint 保留 |
| B4 / F19 | PM_REVIEWED | `e3ad758d5b1aa797b0aebb839a1d183298bb3adc` | `b6bf7b54bd3f7f412a42492d4831460535ed6f7b` | focused/production121/121；full Node859/859；docs7/7；syntax/diff PASS，Codex local evidence | Owner 本轮确认 ChatGPT 独立复核已通过；测试计数保持 Codex local evidence | owned bounded means→exact abilityRef→NPC assessment→shared Resolver→final Narrator；damage1/1000、Health cap、omitted/invalid/method/same-name 已验证；cost contract 未扩大 | 进入仅 F19 的 Capability Gate aggregate |
| B4 / F21 | DEFERRED_CAPABILITY / NO_CURRENT_SOURCE_DESCRIPTOR | `b7e9d730` | —（read-only） | readiness/六包 hash 与 source-shape scan；详见本节矩阵 | — | 408 quests/全层级无 reward descriptors；rewardOps 入口现有但 source caller 不传；rewardApplied 非到账证明 | Owner 本轮选择延期；未来 mixed/completion/legacy receipt checkpoint 保留 |
| B4 / F11b AI摘要 | DEFERRED | `b7e9d730` | —（read-only） | readiness/六包 hash 与 source-shape scan；详见本节矩阵 | — | final Narrator contract 无现成 summary；Opening 确定性 details，ordinary proposal 不创建 Canon | OWNER_CHECKPOINT_REQUIRED：单次模型输出 contract |
| B3 aggregate | PM_REVIEWED | `b7e9d730` | F18a `99f04731d35ae5b4f9f852018c3855c4fed9862f` | full Node `854/854`；B3 Chromium `9/9`；F18a direct provider/save chain PASS；上述测试计数为 Codex local execution evidence，不代表 PM rerun 或 CI | ChatGPT 已独立核对 remote commit / production diff / 关键调用链 / 测试代码，未发现 blocking finding；B3 aggregate 未 reopen B3，也未授权 B4 | F07/F11a/F14a/F15/F18a Codex implementation & aggregate complete | PM 独立复核完成；B4 checkpoint 保持 |
| Capability Gate | EVIDENCE_READY / AWAITING_PM_REVIEW | `04124f6aec3fd437a81f75ab975b66cc75b1e668` | F19 `b6bf7b54bd3f7f412a42492d4831460535ed6f7b` | 本轮四目标文件 `121/121`，SDL runtime artifact `runtime-text-adventure-simulator-1788968553116-fda0ff2ee494d9c9`；Codex local evidence | 等待最终一次 PM 独立复核与 Gate 判断 | 仅 F19；未批准/延期 B4 不计入 Gate；Codex 不自行宣称通过或关闭 | 与最终验收统一交付 PM |
| 最终体验收口 | EVIDENCE_READY / AWAITING_PM_REVIEW | `04124f6aec3fd437a81f75ab975b66cc75b1e668` | test `f930bbff1573c08d57a1085ec51a61380630b38f` | 六包支持边界、四世界 v2/save/reload/retry、Node/Chromium 与截图，见 §25.8；UI-OBS-01 implementation 与 focused evidence 另见下方 | 由 ChatGPT 独立决定 Gate；Owner 确认体验 | real-model lane 保持 blocked；UI-OBS-01 等待 PM/Owner 复核 | 一次 PM 独立复核；不宣称最终产品验收通过 |

**B0 Codex 记录：**

- 实际起点 SHA：`8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597`；文档实现 SHA：`e77ce587ed99ae535091e062061e849c031df96c`。
- 直接调查过的关键代码/测试：`playPreparedSessionAction`、`beginTurnV2`、`validateAuthoritativeActionAssessment`、`genericCheckAuthority`、`resolveTurn`、`applyStateOps`、`projectSettlements`、`confirmedCombatContext`、`prepareTurnV2Staging`、`resolveOpeningPlanV2`、`buildNarratorActorRefs`、`createTurnController`、`restoreTurnRecovery`；相关 `rule-resolver`、`state-reducer`、`settlement-projector`、`context-builder`、`gm-runtime`、`opening-plan`、`turn-controller`、`world-session-ui` 与 `runtime-v2-production-cutover` 测试族。
- 四个 seam 摘要：规则选择集中在 `validateAuthoritativeActionAssessment`，当前 candidate 适用性校验不足；逐操作 before/after 在 `applyStateOps` 应用边界未形成；Actor identity 由 `prepareTurnV2Staging` 的 authority/generated binding 管线与 Turn 0 `resolveOpeningPlanV2` 汇合；recovery 当前仍装配 legacy `stageTurn` / `preflightTurn`，B1b 应共享 adapter 装配层。
- 未确认事项：B1a 的最终 applicability policy、B1c 的最小内存 transition 返回形态、B1b 的具体共享 adapter 工厂位置，均留待对应任务与 PM 复核；它们不改变本次 B0 的调用链结论。
- 下一步：**等待 PM 独立复核并冻结 B1a F01/F03/F04**。

**B1a Codex 记录：**

- 实际起点 SHA：`fcf49b342360f168bd6cce71ab3da7d8413d2241`；implementation SHA：`8bbf043e21bdccf3699aa59627c3e6f3af8004a2`。
- F01 关键反事实：同一 actor/target/action/seed 下，formal DC25、roll18 在无 skill hint 与合法 `skill:notice` hint 时均选择同一 formal rule、skill `skill:attack`、DC25 与同一 outcome；跨 target rule 与 normalized action 不匹配的 explicit rule 均回退到当前 target formal；`rule:fixture-relocate` 继续有效；generic fallback 现有回归通过。
- F03 关键反事实：Player incoming raw15 在 Health=2 时先经 50%/90% armor mitigation 与 rounding，再生成 amount=2；mitigation rounding 到 0 时无 `combat.damage`；高 Health、无 armor、Player outgoing、NPC target 与 Reducer final amount 回归通过。
- F04 关键反事实：current-scene present actor 的 `canRespond=false` 不再阻止 attack Check，也不从 `presentActorInstanceIds` 移除；明确 response-dependent non-attack 行为仍无 Check/StateOps；departed/offstage 与 location/area 边界保持。
- 当前未验证事项：PM 尚未独立复核 implementation SHA；未运行真实浏览器或长期 Session hands-on；compound tests 覆盖现有 equipment/StateOp 顺序，未新增 multi-hit 玩法。
- 下一步：**等待 PM 独立复核 B1a；不得开始 B1b。**

**B1b F13 Codex 记录：**

- 实际起点 SHA：`f4aa6fe67c3c5d5e76509a29d0b34b12a7a106e7`；implementation SHA：`540cff426a212fe0058a5a0675f4d201a4f54b5d`。
- Root cause：refresh recovery 仍固定装配 legacy `stageTurn` / `preflightTurn`；`getRecovery()` 的 JSON clone 会把 V2 `narratorActorBindings.actorIdsByRef` Map 与 `blockedRefs` Set 变成不可用对象；recovery presentation 漏掉 normal action 的 Check reveal。
- Shared seam：`src/app.js` 的 `turnPipelineVersion()`、`stagePreparedTurn()`、`preflightPreparedTurn()` 与 `presentPreparedTurn()` 被 normal action、Opening 和 `restoreTurnRecovery()` 共用；`src/runtime/turn-controller.js` 只增加 transient recovery serializer/rehydrator 与明确 pipeline discriminator，没有改 Session schema 或 controller 状态机。
- Recovery contract：`recoveryContractVersion: 2` + `pipelineVersion` 明确 V2/legacy；actor refs 以 `[{ ref, actorInstanceId }]` 与 `blockedRefs` 数组进入 `sessionStorage`，恢复前还原为 Map/Set；缺少 V2 actor binding、pipeline 不匹配、transaction/base revision/updatedAt 过期均 fail closed，active Session 不被 stale candidate 覆盖。
- Retry evidence：V2 narrative retry JSON round-trip 后 Narrator 由 1 增至 2，ActionAssessment/Resolver/dice 与 plan call 保持 1；presentation retry Narrator/stage 各 1、presentation 2、persist/apply 各 1；save retry Narrator/stage/presentation 各 1、persist 2（首次失败 + retry）、apply 1；Check reveal helper 保证 Action → Check → Narrative，Opening 不生成 Check card。
- 下一步：**等待 PM 独立复核 B1b；不得开始 B1c。**

**B1b F13 follow-up Codex 记录：**

- 实际起点 SHA：`48e53a5f9e777d8125429faba241721e43669871`；implementation SHA：`dea881778eb69649b23bbdaa9540974ff212af7a`。
- Presentation rollback root cause：`restoreTurnRecovery()` 的 `appendRecoveredTurn()` 只等待 `presentPreparedTurn()`，没有把其 rollback callback 返回给 TurnController；修复后 wrapper 保存 shared callback，成功展示时标记 `recoveryPresented`，callback 执行时回滚本次新增节点并恢复标记，不触碰此前 committed DOM。
- Recovery contract：当前格式要求 `contractVersion: 1`、`recoveryContractVersion: 2`、`pipelineVersion: v2|legacy` 与三个明确支持的 status；未知 contract/envelope version、pipeline、status 均返回具体 error code。缺少新字段的旧 legacy 仅在实际 adapter/session 为 legacy 时兼容；旧 V2 直接 fail closed，不猜 pipeline 或 actor identity。
- App error classification：正式证明 revision 或 V2 base `updatedAt` 变化时分类为 `recovery-stale` 并自动清除；pipeline/transaction mismatch、unsupported version/status、missing V2 bindings、malformed payload、JSON parse failure 与 restore exception 均保留 raw `TURN_RECOVERY_STORAGE_KEY`，显示具体 code 的 unusable recovery surface，玩家点击 explicit discard 后才删除并回到 idle。
- 真实 App-level 关键复现：Narrator fail → sessionStorage recovery → reload → Narrative retry 成功 → Action/Check/Narrative 展示 → persist fail → abandon；pending Action/Check/Narrative 全部移除，历史 story 保留，active Session revision/turn/record count 不变，controller idle，recovery storage 清空。
- 测试：focused `74/74`；adjacent `62/62`；isolated Chromium follow-up `4/4`；contract matrix 覆盖 current V2、current legacy、old legacy、old V2、unknown contract/envelope/pipeline/status 与 missing V2 bindings；JS syntax 与 `git diff --check` 通过。
- 未验证：PM 二次独立复核、长时间真实 Session hands-on、全量浏览器套件；未引入 Session schema、permanent persistence format 或大型 recovery UI。
- 下一步：**等待 PM 二次独立复核 B1b follow-up；后续阶段保持未开始。**

**B1d F12/F16-death Codex 记录：**

- 实际起点 SHA：`31b5cab3dd0690284ba007dc26e2551e418cc604`；implementation SHA：`786297447b614fbbc6723b9cd043240a24cd8f4e`。实现提交只包含 `src/runtime/ui-selectors.js`、`src/app.js`、`src/styles.css` 与对应 UI/unit/isolated-Chromium tests；文档语义和台账另行提交。
- Root cause：`activeCharacterIsDead()` 直接把 `vitals.current === 0` 当作死亡，并以 `presence` lower-case、status `name` / localized string 做第二套 UI authority；Party card 与 Scene card 同时缺少 formal `dying`、Health `unknown` 与可访问状态 marker。该路径会把 temporary dying、formal death、恢复和未知 Health 压成同一 dead class。
- Shared selector contract：`mortalityState(character)` 只读取 formal `status.id` 与 formal `presence`、以及唯一有效 `resourceRole === "health"` Authority；优先级为 `dead` → `dying` → Health projection。`dead` 只接受 `status.id === "dead"` 或 `presence === "dead"/"destroyed"`；`dying` 接受 `status.id === "dying"` 或唯一 Health `current === 0`；正 Health 且无 formal state 为 `alive`；缺失、歧义、invalid 或负 Health 为 `unknown`。selector 不写 status、capability、Session 或 targetability。
- UI evidence：Party 与 Scene compact Actor card 共同消费 selector；formal dead 显示 `Dead / 死亡`，temporary dying 显示 `Dying / 濒死`，alive/unknown 不挂 mortality class；Health meter 保留真实 `0 / max`，unknown 保留 `Health unknown / 生命未知`；card class、marker、`aria-label` 与 `title` 同步。CSS 让 dying 的视觉退化轻于 dead，没有把展示 class 接到 action eligibility。
- Narrator conflict check：检查 `src/gm-runtime.js`、`src/runtime/narrative-prompt-compiler.js`、`src/runtime/context-builder.js` 与 provider builder；它们继续透传正式 `formalDeath`、`enteredDying`、`recoveredFromDying` / turn-level mortality evidence，没有从 Health=0、prose、display name 或伤势描述推导 death。本轮同步更新 `docs/specs/NARRATIVE_STYLE_GUIDE.md` §8.3 与死亡 checklist，明确 `enteredDying` 不能单独确认死亡，`recoveredFromDying` 是恢复证据。
- NPC / Scene scope：本轮只改共享 presentation selector 与 card rendering；没有修改 `mortality-planner`、`actor.despawn`、Scene/corpse persistence、NPC death lifecycle、targetability、Reducer、Session v2 schema 或 F16 其他 conflict。NPC formal lifecycle 仍由既有 StateOps/Reducer authority 决定。
- 验证：`node --test tests/ui-selectors.test.js tests/mortality-planner.test.js tests/world-session-ui.test.js` `43/43`；B1c Narrator/Context/Reducer/Settlement/Runtime V2 adjacent `160/160`；B1a Resolver/Action/Armor/Actor adjacent `81/81`；Atomic/TurnController/compound/NPC/UI adjacent `59/59`；`npm run test:e2e -- tests/e2e/runtime.spec.mjs -g "mortality card|Health authority projects" --project=chromium` `3/3`（中文濒死恢复、英文正式 Dead 优先、unknown Health）；相关 `node --check` 与 `git diff --check` PASS。
- 未验证：SDL runtime executor 因本机 MCP transport/storage 不可用未执行；未运行 full Node/full Chromium、真实长期 Session hands-on、PM 独立复核；这些不改变本轮已完成的 focused/adjacent/isolated evidence。
- 下一步：**等待 PM 独立复核 B1d；Core Gate 保持 `NOT_STARTED`。**

**B2b F09 Codex 记录：**

- 实际起点 SHA：`c79aaf977eaa7a772ddaa2da15b12cd847a59612`；implementation SHA：`df6d33070d50c746fda5eed861140f24a992627c`。实现提交只包含 `src/gm-runtime.js`、`tests/runtime-v2-production-cutover.test.mjs` 与 `tests/narrative-draft-contract.test.mjs`；没有修改 schema、版本、Session formatVersion、Reducer、persistence、Opening 生产代码或 Product Constitution。
- Root cause：`resolveActorProposalAuthorities()` 通过 proposal name、normalized name 与 authoritative aliases 绑定无 exact structured ref 的 proposal；`planGeneratedActors()` 通过 Player、既有 Actor、authoritative definitions 与 proposal normalized name 的 `reservedNames` 阻断独立 proposal。两处共同把 display identity 当作 concrete individual Authority。
- Smallest fix：删除 `normalizeActorIdentity()` / `authoritativeActorIdentityNames()` 及其 name/alias promotion；删除 `reservedNames` 与 normalized-name rejection；保留 exact `definitions[proposal.ref]`、generated stable identity collision、exact instanceId/templateId/ref collision 与同事务 proposal-ref 幂等检查。`buildNarratorActorRefs()` 的 `actor@N` mapping、explicit authoritative existing/world path 与 Narrative Retry 绑定保持。
- Acceptance evidence：实际 staging 核心覆盖已有 same-name Actor + `local:mira-one` / `local:mira-two` 两个 `Mira` individuals、distinct stable IDs / proposalRefs / dialogue speakers / Scene participants；same-name Player；canonical normalized name、authoritative alias/display label 与 same-name ambiguity 不授予 Authority；explicit `actor@N` reuse 零 spawn；exact stable-ref collision 仍阻断；NarrativeDraft contract 保持 `participantKind: "individual"` / `sceneParticipant: true` 边界。
- Verification：本地 Node fallback 执行 `node --test tests/runtime-v2-production-cutover.test.mjs` `61/61`；`node --test tests/narrative-draft-contract.test.mjs tests/npc-formal-turns.test.js` `10/10`；`node --test` `805/805`；`node --check src/gm-runtime.js` 与 `git diff --check` PASS。SDL `runtime.execute` 对窄测试返回 `status: denied`，按 SDL.md 的安全降级规则使用等价本地 Node 验证；repo.status / indexed exploration 可用。
- 未覆盖/保持延期：F10 之外的 Actor/Opening Gate 扩展、duplicate proposal-ref policy 与新的 schema/compatibility framework 仍待后续任务。F10 implementation 已记录为 `PM_REVIEWED`；Actor/Opening Gate aggregate verification 已记录为 `PM_REVIEWED`；Group Population / Group Resolution B0 只读调查已经完成，结果见本台账独立记录。
- F09 PM review：PM independently reviewed PR/commit boundaries、production diff、same-name staging regressions、explicit `actor@N` / structured existing Actor path、exact stable-ref collision safety 与 version/schema boundaries；结果为 `PM_REVIEWED`，未发现 blocking findings。Actor/Opening Gate aggregate verification 另行完成为 `PM_REVIEWED`。

**F10 Codex 记录：**

- 实际起点 SHA：`999422c5523836166b6dadda7f192801d96ff813`；原始 F10 implementation SHA：`01763dd1acb71e280a369af162aa63f698501690`；participant-priority follow-up implementation SHA：`042edf639b6320a7bf27ecff55700307d5a69425`。follow-up 实现提交包含 Trigger event context 与 OpeningPlan bound seam 及对应 focused/integration tests；未修改 Session schema、`formatVersion: 2`、Reducer、persistence、`gm-runtime.js`、Product Constitution 或版本。
- Owner-frozen semantics：`participants` 保持 actionable individual；`mentionedOnly` 与 `backgroundGroups` 是平行结构化集合。Trigger event context 保留完整 participants；Opening Source Capsule 在 normalize 后稳定分开 hard required/forbidden/offstage 与 optional，再应用唯一的 `MAX_CAST = 16` Actor bound；hard actionable individuals 先进入 `sceneParticipants`，Director optional individuals 只填剩余容量；group/mentioned 不产生 Actor candidate、不进入 `sceneParticipants`、不消耗 Actor capacity。
- Acceptance evidence：Story Start/WorldIR/OpeningPlan/Trigger/Turn 0/production cutover focused `175/175`；完整 Node `817/817`；本轮修改 JS/MJS `node --check` 与 `git diff --check` PASS。新增真实 Turn 0 回归覆盖 16 个 Story Start optional 后接 1 个 required、event context → Capsule → resolved cast/materialization、类内稳定顺序、required/forbidden source constraint preservation、existing Actor reuse 与 prose 不推断。active world packages 的 Story Start `startingPartyNPCs` 最大为 `1`，未触发超过 16 hard actionable individuals 的 stop condition。
- 当前状态：F10 为 `PM_REVIEWED`；Actor/Opening Gate 已完成 aggregate verification 与 PM 独立复核，状态为 `PM_REVIEWED`。PM 独立复核覆盖 PR/commit boundaries、remote PR/head state、Trigger participant preservation、Opening hard-first/late-required chain、group/mentioned non-materialization、directed/fallback parity、existing Actor reuse 与 version/schema boundaries；本轮 focused/full/docs counts remain Codex local execution evidence, not PM rerun。persistent group state、group combat、Actor+group mixed resolution 与 group-to-Actor promotion 保持排除。

**Group/Faction capability B0 只读记录：**

- Group Population / Group Resolution B0 已完成，只读调查未修改 production、schema、Runtime、Reducer、Resolver、UI、importer 或 persistence。当前 structured chain 只把 `StoryStartIR.backgroundGroups` 经 Opening Source Capsule 保留到 `OpeningPlan.cast.backgroundGroups` 与 Narrator opening guidance；canon/events/narrative/audit 可以记录事实或证据，但尚未组成 first-class persistent mutable group current-state contract。
- Faction follow-up 确认 `scripts/import-external-world.mjs` 已将 source `factions` 映射为 `world/factions` 下的 `faction` entity，WorldIR generic entity projection 保留 content、data、references 与 provenance；Session v2 与 StateOp 尚未定义正式的 Actor/Group affiliation、Location faction control、join/leave/defect、reputation/diplomacy/hostility propagation 或 faction-wide resolution。
- Group current state 与 Faction/organization affiliation 保持分离；hierarchical subfaction/organization 仅是未来 TAS 设计可能性，不是 External parity，也未形成冻结契约。B3/B4 既有阶段结构和 repair sequencing 保持不变，不由本调查新增 F-number 或 implementation wave。
- Guardrail：未来 repair 若触及 crowds、background populations、organization membership、faction control 或 aggregate multi-target effects，必须遵守当前能力边界。若受影响 scope 确实需要缺失语义，应停止该 scope 并报告 dependency；不得通过 Narrator prose、name/regex inference、arbitrary canon facts 或 ad-hoc downstream fallback 模拟 Group/Faction Runtime system。

**更新规则：**

1. Codex 开始一个任务时，把状态改为 `INVESTIGATING` 或 `IMPLEMENTING`，记录实际起点 SHA。
2. 写完代码但尚未完成 focused tests 时不得写 `CODEX_VERIFIED`。
3. focused tests、必要门禁、diff、自检完成后可写 `CODEX_VERIFIED`，并记录实现 SHA、测试命令与关键证据。
4. `PM_REVIEWED` 只能由 ChatGPT/Owner 在独立核对 remote commit、diff、关键代码和 tests 后确认；Codex 不得自行填写。
5. 遇到产品语义未冻结，标 `BLOCKED_OWNER`，写最小证据和明确 A/B 选择；不要继续实现。
6. 每个 implementation wave 最终 push 前，同时更新 `TAS_CURRENT_STATE.md` 与 `TAS_ROADMAP_AND_DEFERRED.md`，但本台账仍保留任务级实现证据。
7. 不删除历史行。任务重新打开时在“关键证据/阻塞”写 reopen 原因，并更新最新实现 SHA。
8. 本台账记录事实，不得通过修改状态文字把未验证能力“宣布完成”。


**2026-09-09 Overnight campaign / B4 readiness（只读调查与父代理整合）**

以下为 F19 授权前的历史 readiness 证据。Owner 随后冻结 F19 omitted/invalid semantics，实现与 ChatGPT 独立复核现已完成，当前为 `PM_REVIEWED`；当前状态以上方台账与 F19 交付记录为准。其余能力由 Owner 本轮明确延期，未来 checkpoint 保持。

起点 `b7e9d730520a42143c5ac389bfc367f667a0e8cd`；分波 implementation/test 为 F18a `99f04731d35ae5b4f9f852018c3855c4fed9862f`、F14b test `4e6b570778a5e1834cf349ef4c31d7386ad583fa`；F16 docs `6bae366b730c8af85d953245eb8cd5b066a465dd`。F15 PM 状态按 Owner 最新确认同步。F18a 与 B3 aggregate 均为 `PM_REVIEWED`；ChatGPT 已完成 PM 独立复核。Party §17 wording 已由 Owner 决定并完成 Constitution 对齐。

验收语料由 Luna 只读递归扫描，六包 SHA-256 全部匹配 manifest；以下 counts 为原始 source object 数量。所有层级精确键 `damage`、`reward` / `rewards` 均为零；不存在可丢失的 numeric/string/object/dice damage source 或原包 reward descriptor。字段名检查与 prose keyword 区分；Larion 13、Overlord 1 个 trigger effect 的文字含 reward，均不形成奖励 Authority。

| Manifest world | abilities | itemTypes | quests | triggers | questTriggers |
| --- | ---: | ---: | ---: | ---: | ---: |
| Larion | 205 | 167 | 69 | 856 | 34 |
| DC x Marvel | 1119 | 266 | 200 | 551 | 200 |
| Dominion | 466 | 106 | 28 | 61 | 116 |
| Overlord | 750 | 242 | 111 | 551 | 98 |
| Default Alpha | 0 | 0 | 0 | 0 | 0 |
| Default Beta | 0 | 0 | 0 | 0 | 0 |

| Item / 玩家问题 | 真实 source → Runtime → persistence → presentation seam；现有能力 | 精确缺口 / 真实 acceptance 形状 |
| --- | --- | --- |
| F06 / 伤害来源 | importer entity data → WorldIR entity `content/data/sourceRefs` → `rule-resolver.readExplicitDamage()` / `resolveCombatDamagePolicy()` → approved combat.damage → Reducer → F20 combat results。已有 finite positive `damage` / `data.damage`，ability 优先 item，缺/不支持时沿现有 maxHP×10%、outcome factor、取整和 clamp。 | 六包无任何结构化 damage，装备 bonuses 的 stat damage 属已有 modifier。string/dice/object/非正值和冲突不进入 numeric path；诊断仍合并为 unsupported，未提供完整 final-source receipt。未发现当前 acceptance 需要新增格式。 |
| F17 / 对话时世界是否行动 | `gm-runtime.buildWorldAgencyPlanningRequestV2()` → candidate preview → `npc-turn-planner.eligibleCurrentSceneActors/planNpcTurn()` → `planNpcAndLivingWorld()` → shared Resolver/atomic Turn → Narrator/Settlement。current scene/presence/Location/Area、Party、statuses/capabilities 是已有资格来源；当前单 NPC attack→Player，以及 livingWorld 开启时受限相邻离屏移动。 | request 对 narrative-only 给空 npcCandidates；当前 request 没有显式时间流逝或持续危险/敌对 eligibility 字段。Turn/transaction 时间与 approved ops 能证明已提交行动，不能直接证明特定对话消耗世界时间；历史 attack 也未被定义成持续冲突期限。corpus 的故事指令/欲望文本不能替代此 Authority。 |
| F18b/c / 超过 retained tail 后的记忆 | Narrator blocks → `stageTurnV2()` record（id、sourceTransactionId、stateRevision、turn、blocks/speakerInstanceId、text）→ candidate records `.slice(-80)` → `buildSavePayload()` / browser/file save → reload。canon.memorySummaries 已归一化保留并可检索，但无 producer。 | `stageTurnV2()` 在保存 candidate 前裁掉最早记录，唯一完整来源在此失去保证。retry 保留 record.id、更新 text/blocks/stateRevision，检查 base revision/updatedAt，latest-only。当前输出 contract 没有已生成可复用的 soft summary；F18a 只读召回不能替代 archive。 |
| F19 / NPC 实际使用自己的能力 | World Actor mechanics/abilities → `npc-turn-planner.normalizeProposal()` → `gm-runtime.npcAttackAssessment()` → shared Resolver abilityRefs → combat/Reducer → 已完成 F20 provider 结果。shared Resolver 已有 actor-owned ability numeric damage，足以用 1/1000 验证。 | planner 只保留 actorRef/kind/targetRefs/method/reason，request 未提供 bounded owned-means catalog，NPC assessment 不传 abilityRefs。缺少显式能力选择和 legacy absent/invalid means 的行为契约。F20 已 PM_REVIEWED，既有 F06 numeric path 可复用，二者均不列为未解决依赖。六包有上表 abilities，但无 damage descriptor；不从名字或 method 推断。 |
| F21 / 任务完成后的奖励 | importer/WorldIR `questTemplate()` 保留 `data.rewards || data.reward` → `trigger-runtime.compileProgressionEffects()` → `planQuestTerminalProgression(...,{rewardOps})` → atomic Reducer → Quest/Settlement/UI。explicit trusted rewardOps 入口已存在。 | source-driven caller 没传 rewardOps，仅报 quest-reward-unsupported；Reducer completed 即置 rewardApplied=true，不能证明到账。六包 408 个 quests、全部嵌套对象均无 reward/rewards descriptor；reward prose 不可编译。资源/item formal ops 可作为未来适配目标，当前没有真实 reward ref 样本；relationship rewards 有既有限制。 |
| F11b / AI Major Event 短摘要 | Narrator output → validated blocks → NarrativeRecord；Opening event 的 title/summary/details 在 `stageTurnV2()` 确定性生成，narrativeRecordIds 链接原文 → Journal。F11a 已 PM_REVIEWED。 | 最终 `compileCompactNarrativeOutputSpec()` 请求 blocks/evidence/refs 与适用 proposals，没有已经产出的 per-turn summary；ordinary majorEvent proposal 不授予 Canon Authority。无法零 contract 变化复用 AI summary。 |

| Item | Owner/Constitution 是否已冻结所缺玩家语义 | schema / migration / persistence / major UX | 最小后续波次与 checkpoint | 本轮判定 |
| --- | --- | --- | --- | --- |
| F06 | existing numeric/fallback 已固定；新格式/平衡未固定 | 当前数据无扩展需求；未来格式本身不必改 Session，来源 receipt 若持久化需独立评审 | 等真实结构化输入再冻结支持格式；diagnostic detail 可另做 bounded repair，不更改数值 | **NOT_REQUIRED_FOR_CURRENT_CORPUS**；能力扩展 DEFERRED，未宣称全 F06 完成 |
| F17 | 机会/时间/持续敌对语义未固定 | 先确定现有数据能否派生；如需新持续状态，需 schema/persistence 评审；无当前 UI 改动 | 同一场景、有已提交 NPC attack 记录、玩家说“等等”：A 保留 narrative-only 无 NPC 机会；B 依据明确的冲突有效期/时间规则给予最多一次机会。Owner 先选择 pacing，随后冻结有效期/资格来源 | **OWNER_CHECKPOINT_REQUIRED** |
| F18b/c | soft authority 原则固定；生产/revision/裁剪策略未固定 | 新模型输出 contract、summary provenance/revision 与 retention storage/atomic failure 策略需要设计；不自动因容器宽松而授权 | F18b 候选至少需 source record IDs、对应 stateRevision/content hash、turn span、明确 attribution 与失效/替换关系；retry 使旧派生失效。F18c 可选同一 save 的 bounded backlog（需容量/满载策略），或 session sidecar archive（需原子保存/recovery、失败前保留来源）。Owner 选择保存边界与失败策略 | **OWNER_CHECKPOINT_REQUIRED** |
| F19 | NPC 共用 Resolver/Actor ownership 原则固定；新增 planner means 选择与缺失/无效 ref 的兼容行为未明确冻结 | 可限定 transient planner/normalizer/assessment，无需 NPC inventory/equipment 或 Session migration；仍需输出 contract/旧 planner 兼容验收 | 先确认省略 means 时保留当前 generic fallback，还是仅允许 explicit basic means、否则不执行；无效/越权 ref 不可借 method 猜测或改选最强能力。冻结后 owned ability catalog→normalizer→assessment→existing resolver 为最小波次 | **OWNER_CHECKPOINT_REQUIRED**，不虚列 F06 新公式/F20 为 blocker |
| F21 | 奖励必须经 formal ops 已固定；mixed/unknown/completion/backfill 策略未固定 | 可信 receipt 或 legacy unknown 语义需 persistence/schema 决策；玩家提示需 bounded UI 设计 | 先取得真实结构样本；选择 mixed reward 整组拒绝或部分发放，以及奖励失败是否阻断 completion；旧 completed+rewardApplied 不据此补发。支持组与 completion 同事务、重复触发/保存重试以稳定 op/transaction/quest identity 去重 | **OWNER_CHECKPOINT_REQUIRED**；当前 corpus 无可实现 descriptor |
| F11b | 不增加第二模型调用已固定；单次输出 summary 的新增 contract 尚未固定 | 可候选 optional soft summary 输出 + validator + 来源关联；若持久 event 更新/retry replacement，需定义对应 contract | 保持延期；只有 Owner 批准扩展既有单次 Narrator contract 后设计，AI summary 不能写成新的 Canon fact | **DEFERRED_CAPABILITY / OWNER_CHECKPOINT_REQUIRED** |

条件实现闸门审阅：以上 B4 没有一项同时满足“所缺玩家语义已显式冻结、无需新 persistence Authority、bounded supported capability closure、真实链可验收、无未决 checkpoint”。本轮没有 B4 production write。F06 当前 corpus 无扩展需要；F19 的阻塞具体位于 missing/invalid means 兼容语义，而非 DTO 命名或函数位置。不得把此 readiness 标记为 Capability Gate 完成。

本轮 Codex local gate：F18a direct Narrative/Context/production/provider `156/156`；Action/Session adjacent `76/76`；F16 importer/Library/Party/Story Start `75/75`；完整 Node `854/854`；B3 Chromium `9/9`（F07 real action/reload/save retry 2、F11a 1、F14a 1、F15 5）；F14b controlled Chromium `2/2`、New Game setup adjacent `3/3`；documentation `7/7`、changed JS/MJS syntax、diff checks PASS。上述套件存在覆盖重叠，不相加冒充唯一测试数。SDL 全量 Node 与 B3 Chromium 各遇 30 秒执行上限，等价 native commands 完整通过；没有本轮产品失败或需归因 flaky 的最终失败。浏览器仅有 NO_COLOR/FORCE_COLOR 非阻塞 warning。初始测试编写阶段的 legacy applyTurn 误用、断言字段/renderer 文本适配错误已纠正；没有用它们宣称 production bug。未调用真实模型或访问 Owner Session。

F18a implementation commit 的独立 Luna 只读四文件 diff 复核未发现 actionable correctness gap；这是 Codex review evidence，未标记 PM review。

分工：3 个 Luna read-only investigator（F18 chain Medium、F14/F16 Low、B4 Medium）；主代理执行全部 production/test/docs writes、测试、review、commits/push。子代理首次 SDL probe 均可用；因部分源索引行号过期/测试 structured lane 缺失，对已知文件使用 bounded native reads。没有 reindex、基础设施配置或 compatibility hook 修改。工具未提供可准确归属于本 campaign 的分模型费用，shared SDL 累计 usage 不当成本轮节省值。当前 collaboration API 不提供 close_agent；已完成的子代理均为 completed，无正在执行的子任务。

## 24. Codex Task 生成规则与独立模板

### 24.1 硬规则

本文件**不能原样作为普通 Codex Task**。每个任务必须由 ChatGPT 项目经理重新冻结为独立可读正文。Codex 可以同时收到本文件用于更新进度，但执行语义以当次 Task 为准。

每份 Task 必须明确：

- repo、branch、expected HEAD、PR、phase；
- 玩家可见症状、可复现输入、正常与异常行为；
- 直接相关 Authority 与真实生产调用链；
- 本轮已经冻结的产品语义；
- 允许修改的行为闭环、必要文件/函数与 non-goals；
- acceptance：输入 → 行为 → 预期结果；
- focused tests 与需要扩大门禁的条件；
- 是否允许修改 schema/persistence/docs；
- 是否允许 commit；
- 是否允许 push；
- 明确禁止的 git/release/PR 操作；
- 完成后在哪里停止；
- 本文件 §23.4 的进度台账如何更新。

禁止出现依赖聊天上下文的语句，例如“上一轮”“按之前方案”“参考刚才截图”“按当前用户授权”。

### 24.2 独立任务模板

```text
项目：ViktorLee/text-adventure-simulator
PR：#2（Draft / Open / unmerged；执行前重新核对）
分支：refactor/task-03-session-v2
Expected HEAD：<冻结任务前实时核对的SHA>
阶段：<B0 / B1a / ...>
任务：<明确名称与F编号>

玩家可见症状与复现：
<完整写出，不依赖聊天或本文件其他段落>

正确行为：
<冻结后的产品/Runtime语义>

Authority 与真实数据源：
- <只列本任务直接相关 active docs / schema / production code>
- Product Constitution 只在本任务确实涉及长期语义时阅读相关段落。
- archive/history 只有任务直接需要时才进入调查。

已确认生产调用链：
<input → ... → output>

本轮修改范围：
- 允许：<行为闭环所需生产代码、必要调用端、focused tests、明确允许的docs>
- 共享核心：<如涉及Reducer/schema/persistence，写清具体授权>
- Non-goals：<能力扩展、无关重构、未来framework等>

Acceptance：
1. 输入：...
   行为：...
   预期：...
2. ...

测试：
- <focused tests>
- 只有在 shared core / regression 风险需要时扩大门禁。

进度记录：
- 开始执行时，更新 `docs/tas/TAS_REPAIR_EXECUTION_PLAN.md`（或本任务指定的实际保存路径）§23.4：状态、起点SHA。
- 完成实现与Codex自检后，再更新实现SHA、测试命令、关键证据和下一步。
- 不得把“PM独立复核”列改成通过；该列留给ChatGPT/Owner。
- 本implementation wave最终push前同步 `docs/tas/TAS_CURRENT_STATE.md` 与 `docs/tas/TAS_ROADMAP_AND_DEFERRED.md`。

Git权限：
- commit：<YES/NO>
- push当前分支：<YES/NO>
- 明确禁止：merge PR、修改PR metadata、rebase/reset/force-push、改历史、version/tag/release/main merge，除非任务正文另有Owner明确授权。
- 不覆盖Owner未提交修改。

完成证据：
- 实际起点SHA；
- root cause 与改动函数；
- 旧行为→新行为的关键复现；
- tests命令及结果；
- diff/commit boundary；
- 若允许push：local HEAD == remote branch HEAD，worktree clean；
- 未验证项、剩余风险、需要Owner决定的具体事项。

Stop conditions：
- Prompt前提与实时repo/Authority明显冲突：停止受影响部分并给最小证据。
- 需要改变未授权产品语义、长期Authority、schema/persistence兼容：停止该部分并给具体选项。
- 完成本任务、进度台账和授权范围内的docs/commit/push后停止，不顺带开始下一B/F任务。
```

### 24.3 单项验收记录

每个已执行任务在 §23.4 保留摘要；必要的详细证据可追加在该表下方：

```text
任务/F编号：
状态：
起点SHA：
实现SHA：
root cause：
关键输入：
旧行为：
新行为：
正式状态证据（rule/check/appliedOps等）：
最终provider message或UI证据：
测试命令与结果：
save/reload/recovery兼容：
未验证项：
下一gate：
```

“验收通过”必须有实际证据。代码完成但缺真实模型或视觉验收时，状态应保留为 `CODEX_VERIFIED` 或明确的待实测，不得写成最终产品验收通过。

## 25. 测试安排与分层 Gate

### 25.1 聚焦测试族

下表列现有测试入口；扩展时在最接近真实行为的文件加回归。文件名存在不代表已覆盖本计划的新场景。

| 修改域 | 优先测试 |
| --- | --- |
| 判定/攻击/物品 | `tests/rule-resolver.test.js`、`tests/action-adjudication.test.mjs`、`tests/incoming-combat-armor.test.js`、`tests/actor-generic-resolver.test.js` |
| 多行动与伤害证据 | `tests/state-reducer.test.js`、`tests/settlement-projector.test.js`、`tests/compound-actions.test.js`、`tests/turn-action-set.test.js` |
| NPC与开场 | `tests/npc-formal-turns.test.js`、`tests/opening-plan.test.js`、`tests/turn-zero-opening-experience.test.mjs`、`tests/living-world.test.js` |
| 模型最终输入/记忆 | `tests/narrative-prompt-compiler.test.mjs`、`tests/narrative-draft-contract.test.mjs`、`tests/context-builder.test.js` |
| 回合恢复 | `tests/turn-controller.test.js`、`tests/runtime-v2-production-cutover.test.mjs`、隔离E2E恢复场景 |
| UI/任务卡 | `tests/ui-selectors.test.js`、`tests/world-session-ui.test.js`、`tests/e2e/runtime.spec.mjs` |
| 任务奖励/导入 | `tests/world-progression-quest.test.js`、`tests/quest-lifecycle.test.js`、`tests/world-ir-compiler.test.mjs`、`tests/external-world-importer.test.mjs` |

shared core 完成 focused tests 后，按仓库规则决定是否扩大 Node / 隔离浏览器门禁。不要为了“完整”无目的跑全仓；也不能在真实断点跨 source→importer→runtime→UI 时只测最终手工对象。

### 25.2 Core Gate：只验 B1 范围

确定性、可重复输入至少覆盖：

1. **F01**：同一 actor/target/action/seed，增加或移除合法 skill hint 不改变适用正式规则；错误 `ruleId` 不能借用其他目标/行动的低 DC 规则。
2. **F03**：玩家受击、NPC受击、复合动作/中间生命值都遵循“基础/既有倍率 → mitigation → rounding → 当前工作状态HP截断”。
3. **F04**：`canRespond=false` 不自动阻止合法攻击；UI/assessment target catalog 与 resolver 不因同一错误分叉。
4. **F13**：叙事、展示、persist 等断点恢复复用既有 check/candidate，不重复扣血、消费、spawn 或持久化。
5. **F05/F20**：每个正式战斗结果能唯一关联 attempt/check/attacker/target/applied damage/before→after；最终 provider messages 保留全部正式结果。
6. **F12/F16-death**：0HP、dying、formal dead、治疗恢复在 UI 与 Narrator输入语义一致。

Core Gate 通过后允许宣称：

> 当前支持范围内，玩家行动的正式裁定、伤害应用、逐次结果证据、死亡投影、Narrator战斗结果输入以及V2恢复路径具有一致的程序化结果链。

Core Gate **不得**宣称 Actor identity/Turn0 cast、长期软记忆、任务奖励、持续NPC自主行为或完整UI设计已经完成。

### 25.3 Actor/Opening Gate：只验 B2b

至少覆盖：已有同名 Actor + 两个独立同名 proposal；existing+new 混合；普通批量20人；required+optional 超预算边界；spawn/speaker/scene/ref 一致；重试/重载身份稳定。

该 Gate 通过后才可宣称当前支持范围内的 NPC 独立身份和 Turn0 required cast 规划链可靠。

### 25.4 B3 局部闭环

B3 不设置一个会阻塞 Core 的大 Gate。F07、F11a、F14a、F15小修、F18a 各自完成自己的真实链回归即可。

- F11a 只能宣称“重大事件日志不再复制整回合正文，并保留原文入口”；AI总结 F11b 仍开放。
- F14a 只能宣称“同世界失败→成功会清旧错误”；没有 F14b 复现就不宣称所有异步竞态已解决。
- F18a 只能宣称“仍存在于 Session 的较旧正文可被有界检索”；不宣称100轮长期摘要/归档已完成。

### 25.5 Capability Gate

Capability Gate 只包含 Owner 实际批准并已经实现的 B4 项。没有批准的能力保持 `DEFERRED`，不算失败，也不阻塞 Core/Actor Gate。

F18 第100轮长期摘要/归档、F21原包奖励、F17持续NPC自主行动、F06新伤害格式、F11b AI摘要等只有进入对应批准任务后才加入 Gate。

### 25.6 最终真实模型与视觉收口

在 Core Gate 和实际需要的后续 Gate 通过后，再使用 `TAS_ACCEPTANCE_CORPUS.json` 指定输入和仓库真实世界包做真实模型/隔离浏览器体验验收。记录模型任务来源、输入/输出、正式 rule/check/appliedOps、最终 provider envelope 与玩家显示。

External 只作为 Observed/Documented 体验比较证据，不成为 TAS 产品 Authority。背景人名数、Actor实例数、当前场景可见数分别统计；不反推 External 私有调用次数、采样参数或伤害算法。

### 25.7 2026-09-09 Owner 本轮执行与复核分工

本轮起点 `04124f6aec3fd437a81f75ab975b66cc75b1e668`；Owner 在执行中修正了一次性 campaign 的职责边界：Codex 执行测试、隔离世界链、明确缺陷修复和证据整理；ChatGPT 独立解释证据并决定 Capability Gate、Final Acceptance 与 Repair Plan 是否可以关闭；Owner 确认玩家体验、视觉/UI 与必要产品 checkpoint。Codex 不自行将这些 Gate 标为完成、通过或 `CODEX_VERIFIED`。`EVIDENCE_READY / AWAITING_PM_REVIEW` 只表示执行证据待审。

范围依据：§23 与 §25.5 仅汇总实际批准并实现的 B4，本轮只有 F19；F06 第二阶段、F17、F18b/c、F21、F11b 由 Owner 明确延期，未来设计 checkpoint 保留。External 的 proposal → resolution → rendering → persistence、正式结果驱动 Narrator 与软记忆不提升硬 Authority 等结论继续作为比较依据；已观察到的持续 NPC 行动和长期记忆/奖励能力差距仍保留，不宣称完整 External parity。

真实模型环境检查：隔离进程未选择 `AI_BACKEND`，相关 API 配置未注入；直接调用正式 `callNarrativeModel` 的 preflight 返回 `AI backend is not selected`，未进入模型请求。记录 `FINAL_REAL_MODEL_LANE_BLOCKED_INFRA`。本机 Codex 登录存在，尚不能证明已配置可用的隔离模型 backend；本轮未使用个人环境配置补齐此 lane。此状态只描述本轮执行环境，不能推断模型质量或产品体验通过。

### 25.8 2026-09-10 执行证据包（等待 PM 判断）

起点 `04124f6aec3fd437a81f75ab975b66cc75b1e668`；test commit `f930bbff1573c08d57a1085ec51a61380630b38f`，仅新增 `tests/e2e/repair-evidence.spec.mjs`。本轮未修改 production、Constitution、版本或 Session schema。三份进度文档同步 F19 的已确认 PM 状态与 Owner 最新职责分工。

| 真实输入 | source version | playable starts / total | 本轮执行结果 |
| --- | ---: | ---: | --- |
| Larion 20260828 | 36 | 30 / 30 | selected premade Brennan；v2 Turn 0→1→2→3→save/file normalize→browser reload→4→Narrative Retry |
| DC x Marvel 20260822 | 36 | 78 / 79 | selected premade Nina Castro；同上；另一个不可玩 start 的兼容边界未被掩盖 |
| Dominion 20260815 | 35 | 34 / 34 | selected premade Aurexis, the Uncrowned Flame；同上 |
| Overlord 20260815 | 35 | 29 / 29 | selected premade Albedo；同上 |
| Default Alpha 20260816 | 35 | 0 / 1 | hash/import/migration/structure PASS；Random start blocked、0 Area、Library `needs-review` / `mountable:false` |
| Default Beta 20260816 | 35 | 0 / 1 | 同上；与 Alpha 保持各自 authored provenance |

六包 SHA-256 与 canonical manifest 匹配；检查后重新 hash，原包未改变。原始嵌套对象的 `damage/reward/rewards` 精确键均为 0。测试通过真实 Library 返回值接入隔离 App，不自行拼接 Runtime hydration；四世界均使用 source premade 与 UI 当前默认开场。各执行 6 次固定 Narrator fixture（Opening、4 个普通回合、Retry），0 次 Action Assessment，普通行动是现有直接发言 fast path。文件存档通过隔离 HTTP save/read 与正式 normalize/validate 核对；reload 后再执行一个 Turn。Retry 保持 hard state、appliedOpIds、record ID，新增 audit 的 ops/opIds 为空。原始请求与正式 `buildMessages` 生成的 messages、before/after Session 和截图一起保留；这些 messages 没有发往真实模型。

验收覆盖边界：四世界各一条直接发言链；不宣称每世界 combat/travel/quest、所有 premades/starts 或真实模型叙事体验均完成。non-empty Check/Resolver/F19 numeric damage、retained recall、Quest lifecycle、same-name/required Actor、Party/Scene 与 recovery 由相应 production regressions 提供独立证据，不能把四世界的空 Check 数组当成战斗验收。Default 两包保留“结构有效且无当前可玩内容”的事实，不写成全六包可挂载游玩。

| 检查 | 实际结果与来源 |
| --- | --- |
| F19 指定四文件 | `121/121`；SDL runtime；owned exact means、damage 1/1000、Health cap、invalid/omitted/method/same-name、World Agency、F20 final provider regressions |
| Full Node | `node --test`：`859/859`，0 fail/skip/cancel；native command 36.9s，已知超过 SDL 30s cap，未重复执行全量 |
| Existing Chromium | 精确匹配 20 项，`20/20`（55.5s）：New Game setup、F14a/F14b/F15、mortality、Quest 与 F13 recovery |
| B3 browser 补充 | F07 resource item/reload/save retry + F11a Major Event：`3/3`（15.3s） |
| 新六包 Chromium | 六项最终逐项完成：主运行通过 Larion/Dominion/Overlord；定向重跑通过 DC；default 定向运行 `2/2`。没有将首次 `3 pass / 3 fail` 写成一次全绿 |
| 文档 / syntax / diff | 最终同步后 `node --test tests/repository-documentation.test.mjs`：`7/7`；`node --check tests/e2e/repair-evidence.spec.mjs` 与 `git diff --check` PASS |

可复现命令：

```powershell
node --test tests/npc-formal-turns.test.js tests/actor-generic-resolver.test.js tests/ai-bridge.test.js tests/runtime-v2-production-cutover.test.mjs
node --test
npx playwright test tests/e2e/runtime.spec.mjs tests/e2e/world-setup-race.spec.mjs --grep 'new-game first screen|new-game retrying|new-game creates, saves, and reloads|mortality card|real Turn 0 opening accepts|Turn 0 save failure|F13 V2 narrative recovery|F13 App recovery|F13 malformed|offered quest accepts|completed objective dims|active zero-step|historical quest settlement|F15 truthful|F15 actual world change|F15 revalidates|F15 desktop|F14b late world'
npx playwright test tests/e2e/runtime.spec.mjs --grep 'F07 real item action|F11a keeps long opening' --output test-results/repair-evidence-b3
npx playwright test tests/e2e/repair-evidence.spec.mjs
npx playwright test tests/e2e/repair-evidence.spec.mjs --grep 'dc-x-marvel|default-' --output test-results/repair-evidence-followup
npx playwright test tests/e2e/repair-evidence.spec.mjs --grep 'default-' --output test-results/repair-evidence-defaults
```

测试开发纠正：未采用的初稿误用 legacy entry/不存在的 lenient policy，已移除；最终测试改走 App v2。首个 Larion 试跑遗漏正文推进点击，随后补齐；DC compact label 合法缩短全名，断言改核对完整 title 与 exact character ID；default 的 mountable false 和 1 个 blocked Random start 按真实 Library contract 验证。这些是测试装配/预期纠正，原包与 production 均未为测试改写。重跑只覆盖需要纠正的用例。

**UI-OBS-01（已实现，CODEX_VERIFIED / AWAITING_PM_REVIEW）**：implementation `f37b3af52cab8068db8d8fe49a1a76afa9402133` 将正常 `playPreparedSessionAction()` committed finalize 的既有 `refreshPreparedSessionLocationPresentation(session)` 移到 travel 条件外；`setActiveMapMode('location', { render: false })` 仍仅在 `travelTargetId` 分支。focused Chromium `npx playwright test tests/e2e/repair-evidence.spec.mjs` 为 `6 passed`；四个可玩世界均真实完成普通非 travel Turn 4，断言正式 Session turn 与 `#sceneTime`（继续由 `uiSelectors.turn(session)` 写入）一致，再执行 committed Narrative Retry，确认 turn 不增加、record identity/hard state 保持且场景标签继续与正式 turn 一致。未改 Session schema、Reducer、persistence、selector contract、CSS 或 Retry Authority。以上是 Codex focused evidence，不代表 PM rerun、CI 或 Final Acceptance；Capability Gate 保持既有状态，Final Acceptance 仍由 PM/Owner 决定，真实模型 lane 仍为 `FINAL_REAL_MODEL_LANE_BLOCKED_INFRA`。

证据位置：本机 `.cache/repair-evidence-20260910/` 与同名 ZIP，包含成功用例的六份 JSON、四张截图、canonical manifest、测试源码与本轮说明。原始测试输出仍分别位于上述三个 `test-results` 路径。临时导入根由测试清理；原包、Owner worlds/saves/sessions 未修改。PNG/JSON 是本机产物，未加入产品源码或发行物。

执行分工：2 个 Luna 子代理（read-only browser/environment：low；bounded test draft：medium）。初稿的 Runtime 装配超出机械范围后由父代理接管，最终生产入口测试与 diff、Gate 边界、commit/push 均由父代理审阅；子代理均已关闭。该组六包 evidence wave 没有 production fix commit；随后追加 UI-OBS-01 implementation `f37b3af52cab8068db8d8fe49a1a76afa9402133`。所有测试计数是 Codex local evidence，不代表 PM rerun、CI 或真实模型验收。

### 25.9 2026-09-10 Owner 实机验证记录

当前阶段的 Owner 试玩反馈、两份 TAS 真实模型存档、两份 External 参考存档和资源图标静态核对，集中记录于 [Repair Plan 当前阶段实机测试验证记录](TAS_REPAIR_HANDS_ON_VALIDATION_SNAPSHOT_20260912.md)。该文档区分已观察证据、待追溯问题与待执行复测，包含 Larion 四类资源覆盖、通用十二类图标缺口及修正后的性能计时口径。真实模型存档补充与此前 deterministic fixture 不同的证据；Capability Gate、Final Acceptance 与 Repair Plan 收口状态仍由 PM/Owner 决定。

## 26. 本轮文档验证说明

2026-09-08 B2a F02/F08 已完成：冻结起点 SHA 为 `93a1fc2b115bf678bd12ca7b36b72306cea674f2`，implementation SHA 为 `168f919c1192620a88a09b279ef9992f7a03ac4a`。实现提交只包含 7 个生产/测试文件；完整 Node `801/801`，Action/AI message `74/74`，bridge `43/43`，UI + Runtime V2 cutover `76/76`，Resolver + TurnController `67/67`，isolated Chromium `2/2`；相关语法检查与 `git diff --check` 通过。SDL-MCP `repo.status` 因本机 LadybugDB 未初始化不可用，本轮使用窄范围本地 Git/文件/测试验证；未修改版本、Session formatVersion、PR metadata 或其他延期范围。

2026-09-06 修订时再次确认 PR #2 仍为 Draft / Open / unmerged，分支 `refactor/task-03-session-v2` HEAD 仍为 `8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597`。本次修订只整理执行治理、阶段边界、F11/F14范围、B0产物、Codex任务规则和进度台账；未实施 F01—F21 代码修复，也未重跑上一轮269项测试。

上一轮 267 通过、2 项因快照缺少大型原包失败，以及18组受控复现，仍作为 `bd46d40` 审查基线证据。`8d69a2b` 只涉及任务历史卡/UI相关6文件，未触及已定位的规则、GM、Reducer、OpeningPlan核心缺陷；后续每个任务仍须以执行当时实时 repo 为准。

本计划中的候选接口和策略都不是自动实现授权。执行顺序遵循：真实 seam → 最小修复 → focused regression → 必要 Gate → 再决定能力扩展。

## 27. 代码定位索引

以下链接固定到本轮已核对的最新提交，供团队直接打开。函数名和生产调用链在每项正文中说明；后续提交行号变化不影响F编号。

| 项目 | 生产代码 / 契约 |
| --- | --- |
| F01 | [src/runtime/rule-resolver.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/rule-resolver.js) |
| F02 | [src/gm-runtime.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/gm-runtime.js)；[scripts/ai-narrative-smoke.mjs](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/scripts/ai-narrative-smoke.mjs) |
| F03 | [src/runtime/rule-resolver.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/rule-resolver.js)；[src/runtime/state-reducer.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/state-reducer.js) |
| F04 | [src/runtime/rule-resolver.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/rule-resolver.js)；[src/app.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/app.js) |
| F05 | [src/runtime/state-reducer.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/state-reducer.js)；[src/runtime/settlement-projector.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/settlement-projector.js) |
| F06 | [src/runtime/rule-resolver.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/rule-resolver.js)；[scripts/refactor/world-ir-compiler.mjs](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/scripts/refactor/world-ir-compiler.mjs) |
| F07 | [src/app.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/app.js)；[src/runtime/rule-resolver.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/rule-resolver.js) |
| F08 | [scripts/ai-bridge.mjs](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/scripts/ai-bridge.mjs)；[src/app.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/app.js) |
| F09 | [src/gm-runtime.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/gm-runtime.js)；[src/runtime/narrative-draft-contract.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/narrative-draft-contract.js)；[schemas/runtime-v2/narrative-draft.schema.json](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/schemas/runtime-v2/narrative-draft.schema.json) |
| F10 | [src/runtime/opening-plan.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/opening-plan.js)；[schemas/runtime-v2/opening-plan.schema.json](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/schemas/runtime-v2/opening-plan.schema.json) |
| F11 | [src/gm-runtime.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/gm-runtime.js)；[schemas/runtime-v2/major-event.schema.json](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/schemas/runtime-v2/major-event.schema.json)；[src/app.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/app.js) |
| F12 | [src/runtime/ui-selectors.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/ui-selectors.js)；[src/app.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/app.js)；[src/styles.css](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/styles.css) |
| F13 | [src/app.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/app.js)；[src/runtime/turn-controller.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/turn-controller.js)；[src/gm-runtime.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/gm-runtime.js) |
| F14 | [src/app.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/app.js) |
| F15 | [src/index.html](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/index.html)；[src/app.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/app.js)；[src/styles.css](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/styles.css) |
| F16 | [docs/specs/NARRATIVE_STYLE_GUIDE.md](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/docs/specs/NARRATIVE_STYLE_GUIDE.md)；[docs/specs/WORLD_PACKAGE_SPEC.md](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/docs/specs/WORLD_PACKAGE_SPEC.md)；[docs/tas/TAS_PRODUCT_CONSTITUTION.md](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/docs/tas/TAS_PRODUCT_CONSTITUTION.md) |
| F17 | [src/runtime/npc-turn-planner.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/npc-turn-planner.js)；[src/gm-runtime.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/gm-runtime.js)；[scripts/ai-bridge.mjs](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/scripts/ai-bridge.mjs) |
| F18 | [src/runtime/context-builder.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/context-builder.js)；[src/runtime/session-v2.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/session-v2.js)；[src/runtime/narrative-prompt-compiler.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/narrative-prompt-compiler.js) |
| F19 | [src/runtime/npc-turn-planner.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/npc-turn-planner.js)；[src/gm-runtime.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/gm-runtime.js)；[src/runtime/rule-resolver.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/rule-resolver.js) |
| F20 | [src/runtime/narrative-prompt-compiler.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/narrative-prompt-compiler.js)；[src/gm-runtime.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/gm-runtime.js) |
| F21 | [scripts/refactor/world-ir-compiler.mjs](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/scripts/refactor/world-ir-compiler.mjs)；[src/runtime/trigger-runtime.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/trigger-runtime.js)；[src/runtime/quest-lifecycle.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/quest-lifecycle.js)；[src/runtime/state-reducer.js](https://github.com/ViktorLee/text-adventure-simulator/blob/8d69a2b6460ec1307ed2b1a6ff8c77ffa85fd597/src/runtime/state-reducer.js) |

### B3 F07 验收输入预检与执行证据（2026-09-09）

仅扫描 `TAS_ACCEPTANCE_CORPUS.json` 选择的六个 current world packages；六个 SHA-256 全部与 manifest 匹配。遍历 item-like records 的结构化 effects/bonuses，并排除 Trigger/Quest Trigger 的独立 effect lifecycle。以下 multi / resource multi 均统计原始 `itemTypes[*].bonuses`，不代表 consumable effects 已被当前 Runtime 支持。

| repository path | itemTypes 数 | 多 bonus 数组 | 含 resource 的多 bonus 数组 | resource 与其他 kind 混合 |
| --- | --- | --- | --- | --- |
| `docs/external-reference/world-packages/official-world-larion-20260828.json` | 167 | 68 | 17 | 17 |
| `docs/external-reference/world-packages/custom-world-dc-x-marvel-20260822.json` | 266 | 34 | 29 | 14 |
| `docs/external-reference/world-packages/custom-world-dominion-20260815.json` | 106 | 0 | 0 | 0 |
| `docs/external-reference/world-packages/custom-world-overlord-20260815.json` | 242 | 156 | 33 | 33 |
| `docs/external-reference/world-packages/default-alpha-world-pack-20260816.json` | 0 | 0 | 0 | 0 |
| `docs/external-reference/world-packages/default-beta-world-pack-20260816.json` | 0 | 0 | 0 | 0 |

最小精确样例：

- Larion：`$.itemTypes["Superior Black-Iron Gravebound Saber of Shadow"].bonuses` = `[{type:"stat",variable:"damage",value:3},{type:"resource",variable:"health",value:-30},{type:"attribute",variable:"attunement",value:-2}]`，独立 `slot:"Weapon"`。
- DC x Marvel：`$.itemTypes["Tech Jacket"].bonuses[3..4]` 为 `resource/health/+90` 和 `resource/energy/+20`，同数组还有 skill，独立 `slot:"body"`。
- Dominion：`$.itemTypes["Divine Wine"].bonuses[0]` = `{type:"resource",variable:"Divinity",value:5}`；字段仍为 bonuses，没有消耗用 effects。
- Overlord：`$.itemTypes["Robe of the Archmage"].bonuses` 含 skill、`{type:"resource",variable:"mana",value:15}` 和 armor stat，独立 `slot:"Chest"`。

当前 itemTypes 中没有 consumable `effects` 数组；实际资源 bonus 采用 `type/variable/value`。Library 的 source projection 分别保留 effects/bonuses；`canonicalItemModifiers()` 读取 bonuses 作为已有装备 modifier，`buildSessionV2TurnContext()` 读取 `kind:"resource"/modifier/resourceId|name` 的消耗 effects。没有将 bonuses 归入消耗 effects 的 importer-equivalent 转换，结构化字段足以区分当前两条路径，未命中 Owner mixed-lifecycle stop condition。F07 没有修改导入器、原始包，也没有按名称/描述/category prose 推导新效果。

实现保留 `data.effects` 数组优先与 identical legacy variants 兼容；App 按 stack ID 生成 transient `{effects:[{resourceId,delta}],consumeQuantity:1}` 或带 `blockedReason` 的拒绝规则，避免同模板不同堆串用。Resolver 继续将旧单 resourceId/delta 规则归一化为一个效果。所有非零效果沿原 intensity scaling，正恢复 clamp、负费用严格边界；补零 effect op IDs 在既有 kind/opId 排序后仍保持 source order，消费始终在资源后且一次。

真实 Chromium 主回归由角色物品卡“使用”进入 App compiler → deterministic intent → Resolver → StateOps → Reducer → normal stage/persist/apply：HP `10→15`、Focus `2→5`、quantity `2→1`，approved/applied order 与完整 Settlement preview 一致，Session validates/reloads。save-failure 回归证明 active/persisted Session 原值不变，两次持久化的 candidate JSON 完全相同，retry 不重新 Narrate/resolve/消费；零 ActionAssessment、一次 Narrator、一次 revision/audit 增量。事务重放 applied ops 为零。额外 Reducer 回归让第二个资源在 apply 前变得不足，验证整个返回 Session、资源、库存不变且 transition evidence 为空。

Codex local counts：compiler `12/12`；Resolver `71/71` + Reducer `23/23`；adjacent action/armor/compound/NPC/resource/atomic/controller/action-set/UI/production-cutover `156/156`；F07 isolated Chromium `12/12`（main/save retry `2/2`，source matrix `10/10`）；最终 full Node `851/851`；repository docs `7/7`；modified JS/MJS `node --check` 和 `git diff --check` PASS。full Node 超过 SDL runtime 30s cap，使用等价 native command 完成。中间运行出现随机端口 `fetch: bad port`，在起始 SHA 隔离副本固定 Fetch 禁用端口后复现五个相同 HTTP 测试失败；后续原命令 full Node 全部通过，没有修改相关 provider/library 实现或测试。这些计数均不代表 PM rerun。

产品版本保持 `0.9.1`、Session 保持 `formatVersion: 2`，global KIND_ORDER、Reducer/persistence/schema、Constitution 均无修改；F15小修/F18a 未执行，B4 与通用效果引擎保持范围外。
