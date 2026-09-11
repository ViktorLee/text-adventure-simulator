> 2026-09-12 合并前证据快照。历史执行指令和状态不再维护；当前执行与实测统一见 [Repair 主文档](../tas/TAS_REPAIR_EXECUTION_PLAN.md)。正文历史事实保留，本地链接已调整至归档位置。

# Repair Plan 当前阶段实机测试验证记录（2026-09-10）

> 文档状态：证据整理完成，等待 PM 独立复核及 Owner 体验确认。
> 用途：承接 [Repair Plan §25](TAS_REPAIR_EXECUTION_PLAN_20260912.md)，记录 Owner 实际试玩、存档核对、当前 CSS 覆盖与后续复测条件。本文不宣布 Capability Gate、Final Acceptance 或 Repair Plan 通过，不新增开发授权。
> 2026-09-10 原始整理只编写验证文档并执行数据／文档检查；没有新开游戏、调用真实模型、操控 Owner 浏览器或执行修复。下文“已观察”来自本次对话提供的试玩及存档，“待复测”是后续执行清单。

## HS-07 / Ability cooldown / HS-13 / Auxiliary AI（2026-09-11）

- 前一轮 implementation `642f1efaeebe64c737878370a187051cf86252f3` 的 HS-07 A–C、Ability cooldown E、HS-13 F 与 Auxiliary AI G–H 均为 `PM_REVIEWED`；D 在 follow-up 起点独立确认为 `BLOCKED`。本 follow-up 起点 `9df8263a43bb0f91aa7d442acc7b9dad7ac6382b`，implementation `16c7589945a41379cf10ec01cf4a789ed919f7a2`，状态 `CODEX_VERIFIED / AWAITING_PM_REVIEW`。
- Status 使用 `data.periodicResourceEffects`（最多 8 项）：`{ resourceId, mode: 'flat' | 'fractionOfMax', amount, rounding }`。fraction 的绝对值最多 1，rounding 必须为 nearest/floor/ceil；对有效资源上限乘积的绝对值取整后恢复符号。状态在 `expiresAtTurn == null` 或大于当前 Session.turn 时生效；T5 新增不在 T5 脉冲，expiresAtTurn=6 在 T6 最后脉冲后显式移除。基础回合已过期的状态失效且只清理；当前回合显式 add/replace/remove 抑制旧状态脉冲。纯 planner 在行动与 NPC 规划后产生确定 ID 的 end-of-turn resource.adjust/status.remove，再交既有 Mortality Planner 处理 Health=0；共享 StateOp 排序与 Reducer 保持一致。Save/reload 保留数据，Narrative Retry 复用已固定结果。
- D follow-up 已将 valid、非空 `generateNPCUpdates.custom` 原文作为独立 provenance/hash 的 secondary mechanics evidence 送入仍以 `generateActionInfo` 为 primary 的 Action Assessment。Runtime 验证 bounded success-timed Status proposal 并生成 formal `status.add`；真实 Larion First Cut 回归为 success 后创建 world-specific `Bleeding`，creation Turn 无 pulse，下一 exchange 按 max Health 5% nearest pulse 一次并到期。失败/partial、ordinary descriptive bleeding、generic Damage、unknown refs、reserved mortality status 与无 stacking/refresh source 的重复应用均不创建新 Status。
- PM 发现的 provider edge 同步关闭：Narrator qualitative resource direction 来自同一次 Reducer preview 的实际 transition；full/min clamp no-op 不再声称 gain/loss，真实 Health loss/recovery 继续只投影定性事实，精确数字与 mortality Authority 边界保持。
- PM target/duplicate/historical follow-up implementation `3b75caa5803c68d651e41fc1ae9be4d60762b800`：Status application 只接受 canonical formal Attempt Actor target；turn-local `actor@N` 先解析再比较，跨 present Actor 与 Player 错配逐项拒绝且不丢弃 Check/Damage/有效 sibling。一个 proposal 内同 target + normalized name 只生成首个 Status，后项使用既有 reapplication diagnostic；生命周期回归确认 Bleeding 只 pulse 一次，另一非等价 Status 可保留。历史 audit `resource.adjust` 在没有 persisted Reducer transition 时只桥接 Actor/Resource identity，不从 requested delta 声称 gain/loss；当前回合 actual transition 语义保持。
- 本次 follow-up 自动化：focused production/Status/Narrator matrix `136/136`，修正夹具后的直接 affected rerun `82/82`，完整 Node `920/920`（约 40.8 秒），6 个修改 JS/MJS syntax 与 `git diff --check` PASS。未运行真实模型或 Chromium；产品 `0.9.1` 与 Session `formatVersion: 2` 未变。状态为 `CODEX_VERIFIED / AWAITING_PM_REVIEW`。
- Follow-up 自动化：指定 focused Node `189/189`，schema 最后调整后定点 `41/41`，完整 Node 一次 `917/917`（约 37.6 秒），9 个修改 JS/MJS syntax、diff check 与 repository documentation `7/7` PASS。未运行真实模型或 Chromium；版本与 Session schema 未变。
- Ability 的 authored cooldown 原已导入、保存并显示，起点没有 eligibility consumer。当前对有 authored 非负整数 cooldown 的正式绑定 Attempt，含失败 Check，产生窄 `ability.use { actorId, abilityId, usedTurn }`，仅持久化该所有者 Ability 的 `lastUsedTurn`。可用性为 `targetTurn - lastUsedTurn >= cooldown`；T5/cooldown3 在 T6/T7 阻止、T8 可用。无 lastUsedTurn 向后兼容为 ready，零 cooldown 无等待；无 authored cooldown 的 Ability 保持既有重复使用行为。提及、consideration、foreign/invalid refs 与未执行的阻挡不写 use op。Character Ability 同时显示 authored cooldown 与下一行动的 ready/remaining。
- HS-13：真实 TAS-H SHA-256 `207ec6e7c9f941aad003fd3bcb566c93f0086460f41265c672e5471e9442293e`，历史正文包含 “Cyran loses fifteen points of health from the self-inflicted wound.”。真实 GM + buildMessages 回归保持 Runtime/Settlement 的 15 与 99→84，provider projection 去除 approvedDamage/appliedDamage、Health before/after/max、combat.damage amount、resource.adjust delta 和 resource snapshot 精确值；保留 harm、alive/dying/dead、means 与 actor refs。物品等 diegetic 数量仍可进入叙事。
- Codex 设置新增独立 Auxiliary Auto/Custom 与 model/effort，保存在现有 browser preferences，Session 无变更。Action Assessment Auto 优先 Luna medium，Narrative 深推理或显式高风险 structured profile 时 high；utility/localization 使用 Luna medium。Custom 在 catalog 支持时精确使用，失效项确定性回退且 UI 可见。/narrate、/gm/turn、/gm/opening-plan、/gm/world-agency-plan 保持 Narrative routing；现有 /localize-world 使用 Auxiliary。Bridge busy/concurrency 保持既有行为。
- 验证：汇总 20 组 focused Node `402/402`；最终生命周期/冷却/死亡与文档补充 `43/43`，Auxiliary/Bridge/settings `67/67`。首次完整 Node `906/910`：旧 HS-02 文案断言和 NPC provider exact damage 断言各一项，另两项 release packaging 因新增 Runtime 尚未进入 Git 文件清单失败；修正语义断言并暂存新文件后，三组定点复核 `59/59`，最终完整 Node `910/910`（约 43 秒）。完整运行共两次，第二次用于复核真实失败修正。focused Chromium：Auxiliary settings `1/1`、Ability cooldown `1/1`；27 个修改 JS/MJS syntax 与 diff check PASS。独立 bounded Runtime diff review 无剩余 actionable finding。本机 ignored 日志 `.cache/hs07-wave/full-node.log`、`full-failure-recheck.log`、`full-node-final.log` 保留两轮结果。未调用真实模型。产品 `0.9.1`、Session `formatVersion: 2` 保持。PM/Gate 与 Owner 体验结论独立确认。

## 1. 当前阶段与证据边界

- 文档核对时间：2026-09-10；分支 `refactor/task-03-session-v2`；HEAD `1c0af4e97560fd43f63451d503c64ae90d0ab20b`。这是整理时的源码基线，存档未记录生成时的精确 Git SHA。
- 产品 `0.9.1`，Session `formatVersion: 2`。Core、Actor/Opening、B3 与 F19 的既有 PM 状态按 [Current State](../tas/TAS_CURRENT_STATE.md) 保留；Capability Gate / Final Acceptance 仍为 `EVIDENCE_READY / AWAITING_PM_REVIEW`。
- 整理前工作区已有角色面板 corruption CSS、对应 E2E 与两份状态文档修改，以及两个 External 样本和参考索引。本文的 CSS 结论对应 HEAD 加当前工作区；不能写成纯 HEAD 已交付事实。
- Repair Plan §25.8 的四世界实际 App/保存链使用 deterministic Narrator fixture，不能作为真实模型质量证明。本次两个 TAS 存档提供 Owner 环境的真实 provider 记录，但不解除此前隔离环境的 `FINAL_REAL_MODEL_LANE_BLOCKED_INFRA`，也不代表四世界真实模型 lane 均已完成。
- F06 第二阶段、F17、F18b/c、F21、F11b 等保持既有延期范围。新增观察交给 PM 判断关联与修复范围，不自动重开全部 F 项或改变原 Gate。
- 本轮重点是 Larion / Cyran / Overboard 的短会话。没有覆盖所有世界、全部开场、长期会话、完整角色创建或所有恢复路径。

### 1.1 证据标签

| 标签 | 含义 |
| --- | --- |
| Owner 观察／要求 | Owner 的实际体验或明确产品意见；尚未以浏览器重放验证的体验不冒充自动化结果 |
| 存档证据 | 可定位到指定文件、回合、字段的结果；不推断未保存的中间过程 |
| 代码核对 | 当前工作区的实现／静态覆盖事实；不等于视觉通过或真实模型稳定性通过 |
| 待调查 | 来源、历史变更、具体原因或产品边界尚未闭合 |
| 待复测 | 列出步骤和判据，尚未执行；无默认 PASS |

## 2. 输入清单与复核定位

### 2.1 TAS 真实模型样本

| 代号 | 本地 Session | 范围 | 模型／推理 | SHA-256（game-state.json） |
| --- | --- | --- | --- | --- |
| TAS-L | `session-0570d9fb-eac8-40a5-afae-1313bc36f2c5` | T0–T2 | `gemini-3.8-flash / low` | `818271f24083b1e6e4400f634d3a819a58d92988966dbe1d2076fb371edbe8c0` |
| TAS-H | `session-ad6f6a27-3be3-4376-955b-cb79092cd86d` | T0–T3 | `gemini-3.8-flash / high` | `207ec6e7c9f941aad003fd3bcb566c93f0086460f41265c672e5471e9442293e` |

2026-09-10 按 Owner 最新要求，两份 `saves/<sessionId>/state/game-state.json` 已逐字节复制到独立的 [TAS 存档参考目录](../tas-reference/save-references/README.md)，文件名保留 Session ID，SHA-256 与本表一致。原运行存档保持原位；复核者可直接使用参考副本核对下列证据。

共同设置：Cyran、`story-start:Overboard`、英文正文、中文 UI／字幕、`readingUnitsOffset: 3`、`livingWorld: false`。TAS-L world hash 为 `aac44e08895e63104f3d1eeaf2c5a7e59f3a8b22555af47abd4ab104109352ab`；TAS-H 为 `b9b9dfe3ab107468b40a9070276dad01ab58bf9a508bca8e2c31b881eeeb0f43`。输入用语和世界 hash 不同，不属于严格控制变量的 low/high 实验。

主要 JSON 定位：

- `narrative.records`：按 `turn` 找 `action/text/checkResults/settlements/generationDiagnostics`。
- `narrative.records[*].openingPlanSnapshot.plan`：开场 cast 与 Director contribution。
- `narrative.records[*].narrativeRetrySnapshot.plan`：intent、ruling、approvedOps、narrativeBrief/actionAssessment/actionScope/fixedResolution。
- `transactions.auditRecords`：按 record 的 `sourceTransactionId` 关联实际提交 ops。
- `actorInstances/scene/player.resources/player.equipment/player.inventory/quests`：最终正式状态。

### 2.2 External 外部行为参考

| 代号 | 已归档样本 | 范围与限制 |
| --- | --- | --- |
| V-C | [Cyran / Overboard](../external-reference/save-references/alpha-save-overboard-cyran-ticks-0-3.json) | heroesVersion 36，T0–T3；原文件 `alpha-save-overboard-cyran.txt` |
| V-M | [Magnus / First Blood / custom character](../external-reference/save-references/alpha-save-first-blood-magnus-custom-character-ticks-0-9.json) | heroesVersion 36，T0–T9；Owner 通过内部沟通工具修改角色面板，`stateEdited: true`，修改过程未完整导出；`narratorCreativeMode: true` |

原始 SHA-256、来源说明见 [存档参考索引](../external-reference/save-references/README.md)。原始 JSON 不改写，两份样本不自动加入 2026-08-16 dated corpus。定位使用 `turnData[tick]` 下的 `playerInputs/storyMessage/actionResults/statusUpdates/pastUpdates`，以及最终 `characters/npcs/partyState/memoryBank/narrativeEvents/quests`。

External 只证明这些样本中的外部行为；角色面板干预后的数值不能作为自然运行基准，最终 NPC 名单不能直接当作 Turn 0 名单，私有模型与调用流程保持 Unknown。

### 2.3 当前 Larion 原包

当前验收输入为 [official-world-larion-20260910.json](../external-reference/world-packages/official-world-larion-20260910.json)，SHA-256 `70905616e2f8e72fd1c9167f0135b77d87449c655c5b6fb8caab5c3d8201e125`，与 [acceptance manifest](../tas/TAS_ACCEPTANCE_CORPUS.json) 一致。

Owner 提供的 CSS 分析中引用的 20260828 文件已位于 [归档目录](../external-reference/archived-world-packages/official-world-larion-20260828.json)。本轮分别解析新旧包，两者资源键都只有 `health/mana/stamina/tarnish`。原包 hash 与 TAS 导入后的 worldRef hash 属于不同记录，不能直接等同。

## 3. 当前试玩发现台账

以下 HS 编号只用于本验证记录，不替换 F01–F21，也不表示新增阶段已授权。

| ID | 项目 | 当前结论 | 对应阶段／后续边界 |
| --- | --- | --- | --- |
| HS-01 | NPC 即时反应 | TAS 两样本中 Coral 会及时回应；V-C 前两回合衔接弱、T3 有回应；V-M 多角色反应明显更完整 | 体验正反例；F02/F20 相邻输入与叙事检查，持续自主行动仍按 F17 范围 |
| HS-02 | 开场与独立 Actor 覆盖 | 两个 TAS 开场均只提出并保留 Coral；高推理正文出现独立行动海盗却无对应实体 | F09/F10 相邻实机信号；区分计划漏提、正文越界与未来 group promotion |
| HS-03 | 攻击／伤害与正文一致性 | TAS-L 自伤检定成功但无 damage op、HP 99；正文却写严重伤口。TAS-H 类似行为扣 15，HP 84 | 优先复核正式裁定、F05/F20 与 Narrative boundary；不靠提高推理级别收口 |
| HS-04 | 攻击已有 Coral | TAS-H T1 Assessment 绑定 Coral，最终无 Check/ops，转 narrative-only，正文出现多段攻防 | F01/F02/F04/F08 相邻调查；不可把该段正文算作成功战斗验收 |
| HS-05 | 初始装备与行动取用 | TAS 开场装备为空；两个攻击回合确有短剑 equipment.equip 与结算 | 已有行动取用正例；初始装备策略需单独核对 |
| HS-06 | 新对象拾取与描述 | TAS 两次收纳只写正文，无库存新增；External 真正入库，但名称／描述丢失具体身份和来源 | 现有 object/item Authority 调查；不直接授权从任意正文铸造永久物品 |
| HS-07 | 临时状态、Turn/tick 与持续后果 | 原症状是 temporary/persistent consequence 缺少可靠 formal lifecycle/effect；Status v1 infrastructure 与首条 Larion source-bound vertical path 已实现 | Larion Bleeding 是 world-specific 端到端样例；普通叙事伤口不自动成为 Status，generic stacking/refresh 等横向能力延期 |
| HS-08 | 开场任务承接 | TAS 两份 quests 为空；V-C T0 有任务，V-M 事件完成触发正式任务 | 区分任务初始化、玩家接受与 F21 奖励；此样本不能证明奖励链 |
| HS-09 | 生成等待体验 | TAS 有单次 provider 计时；External 只有 Owner 首句快／阅读顺畅的体验与缺少请求边界的日志 | 测量口径待补，不用日志跨度比较生成速度 |
| HS-10 | Larion 资源图标 | 四类专属 CSS 覆盖成立，包括 tarnish→corruption | 当前工作区静态覆盖已核对；视觉确认由 Owner |
| HS-11 | 通用资源图标 | 另 12 个已识别家族缺少角色面板专属 CSS | 通用 presentation 缺口，独立于 Larion 四资源覆盖 |
| HS-12 | 未知资源 fallback | 默认浅蓝方块仍存在 | 单独记录 fallback 体验与名称可发现性，不算已识别家族缺失 |
| HS-13 | Narrator 暴露精确机械数字 | TAS-H 原正文写 Cyran loses fifteen points of health；正式记录为 15 与 99→84 | 当前 provider compiler 保留伤害与存活语义并隔离机械数值；本轮结果见上，Owner 实机待复测 |

### 3.1 HS-01／02：反应与角色落档

TAS-L/H 的最终 `actorInstances` 都只有 Coral。OpeningPlan 中 `attemptedParticipants = normalizedParticipants = 1`，无 fallback；Scraw 为 mentionedOnly，船员和海盗为 backgroundGroups。这支持“本样本 Director 只提出一人”，不支持“运行时删掉了 Director 提出的其他人”。

TAS-H T0/T1 正文让海盗登船、分别持武器攻击和受反击；实体名单没有相应独立 Actor。复测应分别统计背景群体、正文独立行动者、正式 Actor、当前 Scene 成员，检查真正独立人物的对应关系，不能用固定 NPC 数量代替语义检查。

TAS 中 Coral 的惊讶、警惕和质问是 Owner 认可的正例。V-C T3 已出现 Scraw 的针对性嘲讽，故“External 完全不回应”撤回；V-M T2–T4/T9 让不同角色反击、退缩、救助、维持调查，并记录关系变化，值得参考。两份 TAS 的 livingWorld 关闭，不能由此判定整个系统没有 NPC 自主行动。

### 3.2 HS-03／04：裁定与表现断层

TAS-L T1 的 intent 为 attack、consequenceFamily 为 attack，但 Check kind 是 `self-mutilation`；结果 critical-success，仅批准／提交短剑装备，未提交伤害。正式 Health 保持 99/99。Narrator 的 forbidden outcomes 包含 damage/wound，诊断含 `forbidden-outcome-claim-blocked`，保留正文仍描述永久身体损伤和持续流血，T2 沿用该伤势。

本次对话的代码调查定位到 [rule-resolver.js](../../src/runtime/rule-resolver.js) 的 `combatDamageOps`：匹配条件要求 `check.kind === 'attack'`。这是本样本未进入伤害结算的直接路径；完整修复仍需查清 Assessment/check canonicalization 与 Narrative validator 的责任。TAS-H T2 使用 attack Check，正式扣 15 HP（99→84），并装备短剑。两个样本不能证明低推理必然错误或高推理已可靠。

TAS-H T1“直接攻击 Coral”：Assessment targetRefs 指向已有 Coral，最终 ruling 为无法建立受支持本地检定、narrative-only，Check 与 ops 为空。正文的攻防动作不能当作 Resolver 已处理的伤害或 NPC Attempt。

复核重点：输入意图→规范类别→Check→approvedOps→appliedOps→Settlement→正文／次回合上下文保持一致；success 标签不能单独授权未落账后果。

### 3.3 HS-05／06：装备、物资与拾取

- 两份 TAS T0 的 itemAuthority.equipment 为空；TAS-L T1、TAS-H T2 实际提交 `equipment.equip`，理由为准备携带的合适物品完成行动。样本证明短剑由携带转为装备，不证明完整最优武器选择或所有换装边界。
- External 初始物品可追溯到 traits / itemSettings，库存存在 equippedSlot；没有足够证据确认自动装备决策的私有算法。
- TAS 两份库存各 6 种、200 florins；V-C 另含基础衣物、药水及总计 260 florins。全局 startingItems 发放链需对照各实际 world hash 调查，暂不直接判定 importer 漏项。
- TAS-L T2 与 TAS-H T3 收纳对象的 approvedOps/settlements 为空，inventory 无新增；V-C T3、V-M T6 的 itemUpdates、库存 UUID、数量与通知互相对应。
- 两个 External 新物品都泛称 `severed flesh`，缺少明确身体部位、所属人物及事件来源。Owner 要求物品描述准确、有沉浸感；“刻意回避性器官细节”只是推测，不写成已证实模型政策。
- 先确认对象是正式成立的事件产物，再确定拾取授权；避免把 HS-03 的未批准伤势及其衍生对象继续固化。

### 3.4 HS-07：Status v1 与首条真实 source-bound 样例

历史 Owner 报告：流血应作为临时状态，曾讨论世界内经过时间。2026-09-11 最新冻结语义改为 Session Turn/game tick；AI 一次选择有来源约束的具体参数，Runtime 持久化并确定执行。Owner 表示该功能曾经设计过，之后在未授权情况下消失。

Status v1 已恢复 formal persisted lifetime/effect：`Session.turn` 驱动、`expiresAtTurn` 到期、structured forbidden action 与 periodic resource effect 由 Runtime 执行，Save/reload/Retry 确定且 mortality 复用既有 planner。历史删除原因仍不作推断。

Larion Blood Dancer 是首条真实 authored source → bounded proposal → Runtime `status.add` → lifecycle 样例。Larion 没有 standalone Bleeding definition；capital-B `Bleeding` 及 5% max Health / nearest / once rule 均保持 Larion-specific。普通 Narrative wound、blood prose 或 generic Damage 不会自动建立 formal Status。generic stacking/refresh/replacement、通用 DSL、world-time condition 与额外 effect algebra 均有意延期。

V-M 的可见数值为 HP 45、T3 伤害32、T9实际伤害13至死亡；T4–T8反复描述流血恶化／包扎，未看到持续扣血记录，最终 NPC status 为空。这只能证明导出中缺少该闭环，不能断言 External 所有场景均无临时状态功能。

后续验收应覆盖状态产生、来源、持续时间／终止条件、治疗改变、跨回合与保存恢复、重试不重复结算。具体数值和时间规则先恢复／核对原契约。玩家停留在阅读界面的现实等待、网络延迟和模型生成耗时，不得默认换算成游戏内流血时间。

### 3.5 HS-08：任务与局势推进

TAS 两个样本的 quests 均为空，OpeningPlan initialQuestTemplateIds 为空；正文已建立生存危机和邀请。应追到源 firstQuest、Opening 编译与现有任务生成入口，区分 authored guidance 与结构化任务 Authority。

V-M `first_blood_common` 的 targetTurns 为2、实际 turnsActive为4，在T4完成并执行 quest-init / party-next-step-set；是“眼前危机→事件完成→调查任务”的参考。V-C T0任务已accepted，不据此要求TAS自动替玩家接受任务。

V-M 也存在求医多轮重复无进展、NPC计划搬运未在正文承接、T7 impossible裁定与黑暗视觉正文及不同摘要分歧、T9计算伤害73与实际损失13展示不同等反例。参考机制时同时保留这些限制；不将全部 External 行为视为正确实现。

## 4. CSS 资源图标专项验证

### 4.1 已核对结论

源码：[RESOURCE_FAMILIES / resourcePresentation](../../src/runtime/presentation-resolver.js)，[角色面板 CSS](../../src/styles.css)，以及 §2.3 的当前 Larion 原包。

解析器共有16个资源家族。角色面板当前只有 health、mana、stamina、corruption 的专属颜色与剪影规则。Larion 四资源全覆盖的含义仅限此处静态 CSS 映射，不代表整个世界包或全部视觉体验已通过验收。

| Larion 原始资源 | 解析 family | 专属角色面板 CSS | 当前结论 |
| --- | --- | --- | --- |
| health | health | .resource-health | 形状／颜色已覆盖 |
| mana | mana | .resource-mana | 形状／颜色已覆盖 |
| stamina | stamina | .resource-stamina | 形状／颜色已覆盖 |
| tarnish | corruption | .resource-corruption | 当前工作区已补齐 |

Current State 既有记录称 corruption follow-up 的 focused Node 为22/22、Chromium为1/1。这是此前执行证据，本轮没有重跑，也不代替 Owner 视觉确认。

### 4.2 已识别但无专属 CSS 的十二家族

| family | 典型可识别名称 | 缺失的面板 selector |
| --- | --- | --- |
| rage | rage、fury、怒气、狂怒 | .resource-rage |
| sanity | sanity、mind、psyche、理智、心智 | .resource-sanity |
| resolve | morale、resolve、will、士气、意志 | .resource-resolve |
| hunger | hunger、饥饿 | .resource-hunger |
| thirst | thirst、hydration、口渴、水分 | .resource-thirst |
| oxygen | oxygen、breath、氧气、呼吸 | .resource-oxygen |
| heat | heat、temperature、高温、温度 | .resource-heat |
| cold | cold、frost、寒冷、冰霜 | .resource-cold |
| faith | faith、divinity、信仰、神性 | .resource-faith |
| luck | luck、fortune、幸运、运气 | .resource-luck |
| barrier | barrier、ward、护盾、结界 | .resource-barrier |
| charges | charges、ammo、弹药、充能 | .resource-charges |

当前结构中图标文字被 `font-size: 0` 隐藏，由伪元素绘制；基础 `::before` 是14×14、`background: currentColor`。没有 family 专属规则时，沿面板基础样式呈默认浅蓝方块。解析器返回 glyph／color／family，不足以证明该面板已经使用它们。结论限定 `#characterPanel .character-hero-resources`，不外推到其他 UI。

未知资源的默认方块是另一个 fallback 用例。它与“已经识别出语义但缺少对应图标”分别验收。是否补齐12类、采用何种形状或调整未知 fallback，须作为明确的局部实现任务；本文件未修改 CSS。

### 4.3 待执行视觉复测

| 编号 | 步骤 | 判据 | 当前状态 |
| --- | --- | --- | --- |
| UI-R01 | 当前 Larion 打开角色面板，观察4资源；聚焦／悬停查看名称，保存刷新再看 | 四类图形可区分，tarnish采用corruption；资源名称、当前值/上限、进度、提示仍正确 | 静态覆盖已核对；Owner视觉待确认 |
| UI-R02 | 隔离fixture经现有资源展示入口依次提供12类英文名称与至少一个别名 | family正确；修复后各自有对应视觉，检查computed pseudo-element和截图，不只检查class存在 | 当前缺口已核对；修复／视觉复测未执行 |
| UI-R03 | 同一fixture加入一个未知名称资源 | 名称与数值仍可发现，稳定fallback、不误认成其他资源；默认方块的接受与否由Owner确认 | 待复测／体验判断 |
| UI-R04 | 同屏混合已覆盖、待补齐和未知资源；切换中英文及桌面尺寸 | 不重叠、不截断关键数值，标签和tooltip保持正确，视觉变化不更改资源State | 待复测 |

测试用资源只进入隔离 fixture，不改写原始世界包或真实玩家存档。不为凑图标覆盖而给 Larion 增加本不存在的资源。

## 5. 速度与计时：修正后的验证口径

### 5.1 当前可用数据

TAS 的 `generationDiagnostics.totalLatencyMs` 来自 provider 请求往返，包括网络和服务端处理，含接收完整响应及解析附近开销；并非纯模型推理时间，也不是整个回合耗时。计时来源见 [callAgentPlatformApi](../../scripts/ai-narrative-smoke.mjs) 与 [generationDiagnostics](../../src/gm-runtime.js)。

| 样本 | 回合 | Narrator provider 请求秒数 |
| --- | --- | ---: |
| TAS-L low | T0 / T1 / T2 | 17.210 / 8.994 / 7.098 |
| TAS-H high | T0 / T1 / T2 / T3 | 93.157 / 50.855 / 57.798 / 33.240 |

7条记录均为单次initial、无叙事repair或fallback。不能据此推断整个回合只有一次模型调用；Director/Assessment等其他阶段未汇总进这些记录。普通叙事输入约7,600–9,900 tokens，task部分19,950字符，是可调查的提示词负担；没有固定请求A/B测量，不承诺压缩后的提速比例。

External：Owner 观察到首句出现快，逐句阅读时后续内容通常已准备好，怀疑采用流式传输。导出没有明确的请求开始、首句到达、全文完成时间点，不能确认具体流式协议或计算完整生成时间。

**撤回前述对话中用External日志首尾跨度估计生成时间或反驳Owner体感的结论。** 等待玩家操作、阅读和后台更新可能混入日志；不操作时也可能继续计时。本文不提供External生成秒数，也不计算External/TAS速度倍数。

### 5.2 下一轮采集字段与方法

| 时间点／字段 | 定义 |
| --- | --- |
| actionSubmittedAt | 用户提交本次行动 |
| providerRequestStartedAt / providerResponseCompletedAt | 每个实际模型请求的起止，关联task、requestId |
| firstReadableAt | 第一段实际可供玩家阅读，而非单纯网络首字节 |
| fullNarrativeReadyAt | 全文接收并准备好 |
| stateCommittedAt | 正式状态保存／提交成功 |
| playerAdvanceAt | 玩家逐段点击或推进，仅用于区分阅读停留 |
| narrativeReadingStall | 玩家要求下一段而该段尚未就绪的次数与等待时长 |
| worldElapsedTime | 世界内行动经过时间；单独记录其来源，与以上现实时间隔离 |

首句等待 = firstReadableAt − actionSubmittedAt；全文就绪等待 = fullNarrativeReadyAt − actionSubmittedAt。各provider请求耗时分别记录；并行请求不能直接求和充当回合总时长。阶段重叠和缺测标明，不设未经Owner确认的硬性秒数门槛。

在相同世界hash、角色、行动、上下文与模型设置下重复比较；low/high分别记录质量与状态一致性。External若只能人工观察则标记Owner计时，不能与TAS provider latency混作同口径。流式呈现的收益以首段可读和阅读停顿衡量，state未提交的UI阶段也应清楚区分。

## 6. 当前阶段实机复测清单（均待后续执行）

每项保留输入、生成前后Session、Assessment/Check/approved与applied ops、provider诊断、正文、UI截图、保存刷新结果。新游戏或隔离副本承接可重复用例，不覆盖本次原始证据。

| 编号 | 最小执行步骤 | 应核对结果／证据 | 本轮状态 |
| --- | --- | --- | --- |
| RT-01 开场 | 同一Larion版本、Cyran、Overboard分别固定low/high开始 | Director提案→cast→正式Actor→Scene→独立行动正文；Scraw与海盗分类有依据；不以人数阈值代替检查 | 现有短样本有HS-02；重跑待执行 |
| RT-02 明确攻击 | 对在场Coral执行明确攻击；对自伤意图做原始中文/英文样例的受控复测 | 规范类别稳定，受支持Check和正式后果一致；无伤害时正文不宣称伤势；失败有自然表现 | HS-03/04 为 PM_REVIEWED / CLOSED；Owner实机表现独立确认 |
| RT-03 装备 | 初始查看装备；用携带武器行动；保存刷新 | 初始物资来源可追踪，装备op/库存stack/结算一致；行动取用只提交一次 | 已观察短剑取用；初始策略待调查 |
| RT-04 拾取 | 从已正式成立的可收取对象开始，拾取→查看库存→再次引用／交出→保存刷新 | 来源、具体名称、描述、数量、UUID/stack一致；不能用重复叙述重复生成 | HS-06已观察；正式对象能力边界待冻结 |
| RT-05 临时状态 | 正式结构化状态→下一 Turn 脉冲→到期→止血／治疗→保存刷新 | 按 Session Turn/game tick 结算；T5 新增、T6 最后脉冲后移除；同回合治疗抑制；Retry 不重复扣血 | Status v1 与 Larion source-bound Bleeding 自动化已通过；本 follow-up 待 PM review，Owner 实机待复测 |
| RT-06 NPC后续 | 多NPC场景中引发反应，继续2–3回合并观察求援／逃离等行动 | 各角色目标有差异、已有行动有进展或明确阻碍；身份、位置和正式后果一致 | V-M参考已记录；TAS livingWorld范围须明示 |
| RT-07 事件任务 | 完成开场危机后查看事件、任务和Journal；作出任务决定并刷新 | 事件完成条件有证据，任务offer/accept不混淆，原文入口可追踪；奖励不越出F21范围 | TAS空任务样本已记录；后续待执行 |
| RT-08 UI资源 | 执行UI-R01–04 | Larion四类、通用十二类、unknown分别记录；不修改Resource authority | 静态覆盖已核对 |
| RT-09 延迟 | 按§5采集提交／首句／全文／commit和逐段点击 | 体验指标与provider指标可区分，缺测明确，无日志跨度冒充生成耗时 | 待采集 |
| RT-10 保存与Retry | 在修复后的重点回合保存、刷新、继续；执行已支持Narrative Retry | 正式状态、actor/stack引用和数量保持，retry不reroll、不重复应用op；实际正文与固定结果一致 | 既有fixture回归见Repair Plan；本组实机待执行 |

上述是复测判据和调查方向，未授权的能力扩展需先核对既有设计并由PM/Owner确定范围。当前无法执行的项标记原因，不能静默跳过后宣称全部通过。

## 7. 交给 PM／Owner 的判断项

1. HS-03/04：Owner 本轮确认为 `PM_REVIEWED / CLOSED`，含正式攻击修复与 Narrative final guard follow-up；implementation 与真实存档证据见 [Current State](../tas/TAS_CURRENT_STATE.md)。Owner 实机表现独立确认；原始样本观察保持历史事实。
2. HS-02：ordinary Narrator 的独立当前人物 required-proposal 门槛已修正，TAS-H 原正文配最小 proposals 经既有 GM materialization 回归通过，状态 `PM_REVIEWED / CLOSED`（Owner 本轮确认）。生产路径与证据见 [Current State](../tas/TAS_CURRENT_STATE.md)；真实模型行为及 Owner 体验独立确认。
3. HS-07：Turn/tick lifecycle 与 Larion source-bound Bleeding vertical path 已由 Codex 验证；本 follow-up 交 PM 独立复核，Owner 实机与长期行为独立复测。横向 Status engine 扩展保持 deferred。
4. HS-06/08：对象入库和开场任务分别追踪Authority与源数据，避免与未授权奖励／通用生成机制混合。
5. HS-10/11/12：Larion四类覆盖可单独做视觉确认；通用12类专属图标与未知fallback分别决定、分别复测。
6. HS-09：以同口径首段等待／阅读停顿／全文就绪数据判断性能，不将高推理延迟或External体感简单归因于系统架构。
7. 全部新增实机证据由PM决定对当前Gate的影响。本文不将既有自动化PASS、PM_REVIEWED或Owner局部好评扩展为最终验收结论。

## 8. 文档验证与交接

本轮完成：当前分支/HEAD/worktree核对、TAS两份样本hash与关键状态/时延复核、当前与归档Larion资源键核对、当前世界hash与manifest核对、RESOURCE_FAMILIES和角色面板CSS静态核对、存档/源码/计划文档引用检查。原始External JSON和真实TAS存档保持不变。

文档验证结果：`node --test tests/repository-documentation.test.mjs` **7/7 通过**；新增文档 **13 个本地 Markdown 链接全部有效**；`git diff --check` **通过**。链接检查脚本首次因 ESM 环境不支持 require 而失败，改用 import 后通过。未运行新的模型或浏览器测试。后续实测按下表逐项补证，不预填通过。

| 执行日期／源码SHA | RT/HS编号 | 实际模型与设置 | 输入／证据位置 | 实际结果与剩余问题 | Owner体验确认 | PM结论 |
| --- | --- | --- | --- | --- | --- | --- |
| 待填写 | 待填写 | 待填写 | 待填写 | 未执行 | 待确认 | 待复核 |
