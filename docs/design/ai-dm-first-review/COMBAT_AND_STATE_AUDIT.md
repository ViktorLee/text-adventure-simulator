# AI DM First 领域审查：战斗、机制与状态执行

> 审查日期：2026-11-02。本文基于本轮工作区源码，包含任务开始时已有改动；它们属于审查基线。本文只调查并给出后续修改指南，没有修改游戏实现、既有测试、真实世界包或存档。
>
> 产品依据：`docs/tas/TAS_PRODUCT_CONSTITUTION.md:14–23` 的 AI DM First，以及 `docs/design/TAS_NARRATIVE_COMBAT_CONCEPT.md` 已确认的回合制、独立 Narrator 与角色对话框。2 AP、方格、initiative 算法和引擎仍是提案。
>
> 本域覆盖 Rule Resolver、费用与数值、状态/能力/死亡、NPC 行动、StateOps/Reducer、Session v2/迁移/兼容、TurnController/Atomic Guard、保存候选/恢复/重写及结算接线。AI 提示与检索、物品任务、磁盘存储整体另见同目录其他审查。

## 1. 结论与证据边界

现有系统已经具备值得保留的执行底座：精确资源、正式伤害、濒死/死亡、能力冷却、状态脉冲、批次回滚、操作与事务去重、持久化后再播放、三种恢复、已提交正文重写。它们能帮助 DM 兑现承诺并维护因果。迁移重点是让 AI 决定有趣合理的行动与后果，由这些组件执行；现状仍经常由程序先挑出可发生的结果，再让 AI 写出来。

本轮确认一项可复现的接线缺陷：**NPC 数字伤害技能只要附带普通描述，就可能在新费用识别门槛处整次受阻。** 费用阻断本身工作正常；NPC 调用链没有提供它新近需要的费用识别输入。详见 C01。

当前战斗是“玩家尝试后，至多追加一个 NPC 攻击”的有限系统。recent-conflict 为无硬状态变化的普通叙事回合补上近期冲突行动机会，未形成持久遭遇、双方完整轮次、同伴/NPC→NPC 行动和胜败/撤退闭环。现有设计文档也明确承认这个边界，不能据此宣布此前战斗工作全部无效。

正文保存另有已确认的连续性限制：`stageTurnV2` 每次把记录裁成最近 80 条，当前 Session/保存 payload 没有把裁掉的正文另外保存。本域已核实 snapshot/normalize/hydrate 不会恢复那些正文；完整召回影响由 AI/记忆审查汇总。正式 canon facts、events、任务、角色和数值状态独立保存，仍能延续。

### 1.1 本轮实际检查

- SDL `repo.status`：health 100、graph integrity verified，structural/semantic derived state stale；没有刷新索引。
- SDL symbol search/card、slice 与 code window 用于导航。关键 code window 只返回省略分支的 hot path，精确 `file.read` 又拒绝 indexed source，随后对已知文件采用有界原生源码读取；事实判断以当前源码为准。
- 静态阅读现有定向测试，包括费用、NPC formal turns、mortality、status lifecycle、atomic guard、turn controller。**阅读测试不等于运行通过。**
- 仅运行一次专门的隔离内存 Node probe：复用 `tests/npc-formal-turns.test.js` 的构造函数，比较 NPC 能力有无一段普通描述时 `beginTurnV2` 的 checks/ops。未调用模型，未启动应用/浏览器，未读写真实存档，未修改源码/测试。
- 没有运行全量测试、宽泛构建或视觉验收。本文其他运行效果属于源码推导或后续验收场景，均未冒充实机验证。

## 2. 实际调用路径与职责

### 2.1 一次当前 Session v2 回合

1. `src/app.js:7710–7733` 构造 GM transaction；需要时调用 Action Assessment 和 World Agency planning。
2. `rule-resolver.resolveTurn`：解析企图，绑定权威对象，验证候选 Assessment，编译费用/状态，建立 checks 与 approvedOps。
3. `gm-runtime.planNpcAndLivingWorld:2765–2845`：预览玩家变化，选择至多一个在场 NPC 的攻击，把它追加为后续 Attempt，再统一规划 lifecycle/mortality。
4. 生成可用叙事候选；`prepareTurnV2Staging:3890–3935` 绑定人物、合并 actor/scene 等正式变化，执行一次准备 reduction。
5. `stageTurnV2:3938–3993` 合并 Trigger 变化；没有新 ops 时复用准备 reduction，有新 ops 才重算。
6. `TurnController.commitAndPresent:203–206` 先持久化并 apply candidate，随后 reveal/story/settlement。播放时 controller 仍 busy。
7. `app.presentPreparedTurn:6875+` 读已提交 Session 刷新地点、角色工具及日志，然后显示本回合结果。
8. 正文重写、保存重试、呈现重试分别复用不同的已确定信息，详见第 7 节。

### 2.2 AI DM First 后的最小职责目标

| 职责 | 推荐执行者 | 精确边界 |
| --- | --- | --- |
| 理解玩家想做什么、安排人物动机与合理后果、决定是否有悬念 | AI DM | 保留玩家重大决定，玩家自称结果不构成事实 |
| 查当前角色、地点、规则、资源与相关历史 | AI 通过按需查询 | 每次查询返回稳定引用和适用 revision；普通细节无需全库结构化 |
| 决定需要哪个计算/检定、何种正式效果 | AI DM 在世界规则内裁定 | 来源有精确约定时遵守；无预设 action 名不应自动丧失裁定资格 |
| 算术、掷骰、费用合计、目标身份/存在、上限、冷却、有效生命周期 | 程序工具 | 工具返回实际数字和可执行候选，AI 不凭正文覆写 |
| 提交一次世界变化、存档、去重、失败恢复 | 程序 | candidate + baseRevision + transaction/op IDs；完整接受或完整拒绝 |
| 旁白、角色台词、节奏、镜头与阅读 | AI/呈现层 | 基于正式结果，Narrator 与 dialogue 可同一次生成而分别显示 |

不需要给 AI 全仓/全库、不需要为每种自由行动增一个分支。也不需要把所有 StateOp 公开为模型任意写接口：暴露少量有意义的域命令，程序将它们落实成当前可靠的 StateOps。

## 3. 能力与实现状态总表

分类中的“已实现无缺陷证据”只表示本轮已核对且没有找到相应缺陷，覆盖范围以证据栏为准；不等于全场景运行保证。

| 能力/契约 | 状态 | 当前证据和实际边界 |
| --- | --- | --- |
| Required resource cost 无效/不够付时阻断整个 Attempt | 已实现无缺陷证据 | Resolver 2140–2162；无 check、damage、部分扣费或 cooldown |
| 同费用去重、不同费用累计 | 已实现无缺陷证据 | `compileMechanicalProposal:1247–1285`；签名含 actor/resource/timing/amount/sourceRefs |
| attempt 与 success 费用时点 | 已实现无缺陷证据 | 2334–2348；有正式结果才算执行，success 仅完整成功/暴击成功支付 |
| 同次识别技能原描述固定费、绑定复用/失效 | 已实现无缺陷证据 | `resolveAbilityCosts:1150–1226`；原 description/cost JSON snapshot 变化则失效 |
| 情境费用不持久缓存 | 已实现无缺陷证据 | 1216–1220 只缓存 fixed；`ability.use` 承接绑定 |
| 有描述能力缺费用识别时阻断 | 已实现；NPC 接线存在缺陷 | 玩家防免费执行原则保留，NPC 请求缺识别见 C01 |
| Actor 自有资源/skills/abilities 数学 | 部分实现 | `resolveActorMechanics:1902–1929`；NPC 可带数组；装备/inventory 只给玩家 |
| 数字伤害、partial/success/critical damage | 已实现无缺陷证据 | 559–580、667–757；支持明确 numeric damage 与有限 fallback |
| dice 表达式、伤害类型、抗性、豁免/命中专门规则 | 部分/未实现 | `readExplicitDamage` 只认正有限数字；未发现这些通用执行结构，不能当现有能力 |
| 玩家装备护甲、伤害加成、资源上限 | 已实现无缺陷证据 | `resource-authority`、Resolver 702–728；NPC 同类机制未接入 |
| 任意 Actor 装备护甲/伤害/库存等价性 | 部分实现 | 玩家分支专属；C05 |
| Level/XP/progression 与 skill/ability/trait 数据保留和展示 | 已实现无缺陷证据 | session-runtime123–126；session-v2:83；app1520–1533/2145+ |
| 运行时 XP 奖励、升级、技能学习、trait 变更 | 部分/尚未找到正式闭环 | 当前StateOp/Reducer无对应变更命令，详见C10；不能把任务progression当角色升级 |
| 主动能力冷却 | 已实现无缺陷证据 | `ability-cooldown:7–11`；Resolver1668–1671，Reducer563–570 |
| 概括性“所有 abilities requirements 都执行” | 证据不足 | 本轮确认 ownership/cooldown/status forbiddenActions；未确认任意来源 requirements 通用解释链 |
| 状态增删、过期、持久 periodic resource effect | 已实现无缺陷证据 | status lifecycle 42–203；批次末期脉冲和过期 |
| source-bound 临时状态生成 | 部分实现 | Resolver1287–1308、2349–2365；成功时加，reserved dying/dead 受保护 |
| 同名状态刷新、叠层、驱散、反应状态 | 部分/未实现 | 重复有效同名状态被标为 unsupported 并不产生该 status op |
| Health role、HP≥0、真实伤害 matching check | 已实现无缺陷证据 | Reducer150–187、Session validate202–208 |
| 0 HP→dying→后续两次机械 Turn 死亡；恢复解除 dying | 已实现无缺陷证据 | `mortality-planner:134–195`；普通创伤文字不会自行创建状态 |
| 独立稳定/治疗但不回 HP 的濒死机制 | 部分/证据不足 | 当前显式恢复分支是 HP>0；没有确认通用 stabilization authority |
| 玩家死亡后停止 consequential action | 已实现无缺陷证据 | Resolver2078–2093，available 排除 dead |
| 战斗中的倒地/失能/降伏通用规则 | 部分实现 | generic statuses 可储存限制；没有完整遭遇的退出/投降执行闭环 |
| NPC formal attack→player | 已实现，存在 C01 接线缺陷 | npc-turn-planner87–129、gm2547–2564/2795–2834 |
| recent-conflict 叙事回合行动机会 | 已实现无缺陷证据 | gm2902–2940；只读取紧邻 gameplay transaction，跳过正文 retry |
| 多敌完整行动轮、initiative、玩家/同伴/NPC→NPC | 未实现为完整系统 | planner 只返回第一合法 proposal、目标只能 player；未找到 encounter authority |
| Encounter 开始、持续、撤退、胜败、回到故事 | 部分/未实现 | 设计文档有目标；运行链未形成完整闭环 |
| StateOp schema/batch/input/output atomicity | 已实现无缺陷证据 | state-ops27–50、Reducer596–643；C07 保留 |
| op/transaction 幂等、内容冲突检测 | 已实现无缺陷证据 | Reducer609–624；同 ID 内容不同拒绝、相同跳过 |
| accepted narrative 先存/apply 再播放 | 已实现无缺陷证据 | TurnController157–206，App7751–7769 |
| presentation retry/save retry/narrative retry 分离 | 已实现无缺陷证据 | TurnController265–284；App recovery pipeline 6981–6998 |
| committed 正文 regenerate 不重扣数值 | 已实现无缺陷证据 | gm4271–4317，`appliedOps:[]`、原 record ID/turn |
| Recovery envelope/pipeline/ref 恢复与 stale 检查 | 已实现无缺陷证据 | Controller320–375；App6915–6946 |
| Recovery 在浏览器存储失败后的跨重启持久性 | 部分实现 | App4347–4352 失败仅保内存；需如实反映恢复能力 |
| Session v1→v2、兼容 warning 与硬 blocker 分离 | 已实现无缺陷证据 | migration42–56/56–134，contract471–521 |
| 任意未知 schema 的自动兼容升级 | 未实现/不应自动推断 | 显式 contract/schema 校验；升级需要确切迁移 |
| 正文超过最近80条后的本地全史 | 部分实现，存在连续性风险 | gm4045；snapshot/save payload只保存当前记录；C09 |
| 极端磁盘回滚双失败 | 已确认独立缺陷，主审负责 | `scripts/library-manager.mjs:1774–1822`；不得与正常 Turn 原子提交混淆 |

## 4. 关键发现与修改指南

### C01 · P1：NPC 带普通描述的数字伤害能力被费用门槛阻断

**症状与触发：** 同一守卫选择自己的同一 club ability，只增加 `description: 'A basic club strike.'`，原有攻击消失。技能仍出现在可选 attackMeans 里。该描述没有声明费用。

**证据链：**

- `src/runtime/npc-turn-planner.js:58–73` 的 selectableAttackMeans 白名单允许 description，认 numeric damage 后发布能力。
- `src/gm-runtime.js:2547–2564` 的 npcAttackAssessment 添加 abilityRefs/checkSpec，不提供 abilityCosts 的 fixed/contextual/无费识别。
- `src/runtime/rule-resolver.js:1180–1199`：有 description 或 cost 时，未命中 binding 且缺 offered recognition，产生 ability-cost-unresolved。
- 同文件 `2140–2162` 将该 diagnostic 视为 required cost 问题，整次 Attempt blocked。

**本轮实际 probe：**

| 唯一差异 | catalog 是否提供 ability:club | NPC outcome | NPC check | NPC ops |
| --- | --- | --- | --- | --- |
| 仅 id/name/damage:10 | 是 | critical-success | roll16/total16，1 check | combat.damage15 |
| 再加上述普通 description | 是 | diegetic-blocked | 空 | 空 |

Fixture 入口为 `tests/npc-formal-turns.test.js:11–59/95–100`，生产入口 `gm.beginTurnV2`，transaction 均为 tx:npc-formal。只构建内存 session、同 seed；没有模型或 UI。

**最简目标：** 统一“选中该能力”和“解析该能力机制”的正式路径。NPC planning/DM 也可提供经过来源核对的 fixed recognition（包括明确无费用）；已有绑定继续共用 helper。catalog 必须与 execution 能力一致。

**保留/合并/删除：** 保留 required-cost whole Attempt block、source snapshot失效和 fixed binding；合并玩家/NPC 机制识别输入。不要通过“description一律免费”修复，否则带真实描述费的技能会重新漏费。也不要为每个 NPC 增一套费用解析器。

**迁移依赖：** World Agency 请求当前仅提供 abilityRef/name，需按需提供描述/机制来源或让 DM 查询；已有 source refs、Actor ownership、binding storage 复用。若仍仅支持无复杂规则的窄 NPC subset，至少 catalog 与 execution 需统一资格，并清楚处理被排除的动作。

**具体游玩验收：** 守卫“挥棍”带纯描述应正常执行；带“每次耗2体力”且足额应只扣2；不足应无伤害/扣费/cooldown；描述变化令旧binding失效；省略能力继续走既有generic attack；玩家既有费用回归保持。

### C02 · P1 产品迁移：DM 仍受程序预选 action/check/outcome 限制

**触发与当前行为：** 玩家提出来源合理但目录未列的做法，例如“拿火盆里的灰扬向追兵，拉同伴越过桌子”。Assessment可以解释语义，程序仍按 action kind、target kind、known stat、formal/generic check rule 决定能否有正式结果。没有可建立的 local rule 时 `constrainToNarrative` 删除 check，允许正文但不给硬后果；不是所有自由输入都会抛错误。

**证据：** `rule-resolver.js:826–894` 的 action→skill alias 与 risk DC；`1679–1705` 改写候选 blocked/unknown；`1771–1839` 选自动规则、强制 mutating check、rule fallback、无 rule 限成 narrative。玩家结果仍是预先 fixed 的执行契约。

**目标：** DM可决定普通合理成功、风险裁定或受限结果，调用机制工具得到可执行事实；程序校验身份、所有权、资源、时序和已确认规则。源有硬限制时严格执行；缺固定 action 名只影响工具表达方式，不应自然变成“只能写写”。

**处理：** 保留低成本按钮/明确库存操作；逐步将泛化的预判 gate/alias/DC 选择从 authority 改为 DM 可调用的默认建议。保留向后兼容的 TurnResolution adapter，待消费者转为真实执行 receipt 后收掉重复 ruling/semantics/fixedResult 表达。

**依赖：** AI查询、source refs、Player agency 与 DM command 输出契约由AI审查共同定义；新工具先接现有Reducer，避免同时重写保存/播放。

**游玩场景：** “泼灰”“佯降”“踢门挡路”应允许 DM 结合现场裁定；缺火盆时自然说明玩家抓不到灰；真实无费交谈顺畅；“我一击杀死所有人”仍按企图处理。

### C03 · P1 产品迁移：现有 NPC opportunity 无持久战斗调度

**触发与当前行为：** 多个敌人/同伴在场，一回合可能只出现一个敌人攻击玩家。planner对 raw candidates 遍历，返回第一个合法 proposal；只接受 kind=attack、单目标=canonical player；party成员被排除。没有持久化“现在谁行动、这一轮谁已行动、遭遇目的/结束”。

**证据：** `npc-turn-planner.js:26–43/87–129/165–179`；`gm-runtime.js:2795–2834` 一次追加；`2902–2940` recent-conflict；Session v2 schema 和 Reducer applyOne 当前 StateOp 集合未定义 Encounter。

**目标与范围：** 先实现第 8 节一场完整回合制遭遇。Encounter仅保存调度/目标/少量位置，生命、身份、库存复用Actor。让 DM 选择 NPC 的有目的动作，程序只执行当前行动许可并推进一次。

**处理：** 现有 NPC attack Resolver、固定check结果投影、actionSet、结算与播放继续复用。遭遇内由 encounter 当前行动权替代 recent-conflict；普通冒险仍可保留有用途的机会机制，避免两条链同时追加同一NPC攻击。

**依赖：** 时间单位C04先定义；NPC机制识别C01、目标非玩家/同伴许可、结束状态与恢复接入。先不建通用战棋脚本引擎。

**游玩场景：** 玩家与同伴面对两个守卫，一轮内明确每方机会；一人撤退/投降/失能立即改变后续行动资格；读档回到同一行动者；无多扣费用/跳过敌人/无限插话刷轮。

### C04 · P1 设计前提：行动、战斗轮、冒险Turn与世界时间需分开

**触发与当前行为：** 将每次战斗动作直接当当前Session turn，会使多人战斗中毒/冷却/濒死按人数加速。当前内部明确以 next mechanical turn 为单位；它在现阶段统一回合下有确定语义。

**证据：** `ability-cooldown.js:7–11` 按targetTurn差；Reducer566 要求 usedTurn=session.turn+1；status-lifecycle50 要求 target turn=base+1；mortality164–165 deadline=enteredTurn+2；`gm-runtime.js:2740–2760` 每个冒险Turn统一append lifecycle；`state-reducer.js:423–424` 世界时间另记time-advance事件。

**最简目标：** 首个切片选一种明确映射，例如“一完整战斗轮推进一次遭遇时钟；冒险Turn只在遭遇收束或选定叙事步推进”，具体映射是推荐待确认规则。每个状态/冷却明确使用哪一个现有或新增clock。不要默默改变旧存档的turn单位。

**处理：** 保留现有lifecycle/mortality纯函数；通过显式clock输入或一个窄映射层调用。避免每位NPC行动分别重跑完整Trigger、livingWorld与mortality。

**依赖：** Encounter持久化定义、旧status/cooldown语义迁移、Trigger按动作/轮/战后分类，AI写作需理解时间跨度。

**游玩场景：** 玩家倒地后，加入第三个NPC不应让其无额外决定就立即死亡；玩家自己的两回合冷却准确；中毒最后一跳和过期只发生一次；战后世界时间与任务deadline一致。

### C05 · P2 能力缺口：玩家和 NPC 数值来源尚不对称

**触发与当前行为：** 玩家装备使 damage/armor/资源max变化；相同装备事实附在NPC身上，当前数值工具不会等价读取。NPC abilities支持有限numeric damage，冷却/费用/requirements字段在means catalog被排除。

**证据：** Resolver702–704 damageBonus仅player、725–728 armor仅player；1902–1926 NPC inventory/equipment给空数组；resource-authority43–70围绕player equipment；npc-turn-planner58–73规则白名单。

**目标：** 首个切片只统一实际参与机制：Actor-owned resources、受支持ability、装备/护甲投影可按actorId查询。可保留不需要库存的NPC；DM若要使用来源已声明护甲，应能调用其规则。

**处理：** 将现有resource/equipped modifier helper参数化后共用；避免为所有NPC复制玩家UI、背包管理及整套成长系统。未支持的复杂来源先明确返回unsupported mechanics信息给DM查证，不凭method文字自动套用。

**迁移：** 已有NPC数据可保留；增加optional明确结构即可，必要时把旧data来源映射成正式属性。无需为每个无战斗需求人物制造HP或equipment。

**游玩场景：** 穿甲守卫受到同规则伤害时有正确减伤；无正式护甲数据的守卫由DM按已确认世界规则裁定并形成当前执行结果；多人同名技能仍绑定到本人。

### C06 · P2 机制边界：现有状态够做资源脉冲，尚不覆盖完整效果语义

**当前行为与触发：** 成功可提交来源约束的status应用，携带有限periodicResourceEffects；重复有效同名status不刷新/叠层，产生reapplication-unsupported；reviewedTags仅诊断，不能执行。所选status不获批准时，其他成功effects/费用未必一起撤回；这属于当前明确的部分支持，不能向玩家承诺完整能力效果。

**证据：** Resolver1287–1317、2349–2365；status-lifecycle112–198支持flat/fractionOfMax、显式rounding、最后一tick移除；status.data.forbiddenActions在Resolver1672–1676消费。

**目标：** DM声明“该动作必要效果”和可选副效果，工具明确返回已接受/不支持/需补来源；必要效果不支持时在执行前反馈给DM重新裁定。首版仅实现实际用到的refresh/限制行动/脉冲，不提前罗列几十种状态。

**处理：** 保留status结构、deterministic opId、end-of-turn、防重复/预定增删协调。将显示名称与机制身份分离，避免长期靠自然语言同名决定叠加；已有reserved dying/dead继续由死亡机制生成。

**依赖：** C04时钟；能力描述与绑定；叠层/刷新是规则内容，需要明确后实现。

**游玩场景：** 已燃烧目标再受火焰时DM能清楚选择继续伤害、刷新或加层；不能收了“冻结目标”费用却只显示普通命中；止血/清除状态在本轮末期不再继续扣血。

### C07 · 必须保留的执行底座：原子Reducer与业务校验应继续承担最终数值一致性

**触发与当前行为：** 任一op非法会回滚本批；相同transaction相同ops返回duplicate，不同内容返回conflict；同opId可验证一致则跳过，不同或无法验证拒绝。damage需匹配本事务resolved attack check和目标Health Authority。

**证据：** Reducer150–187、596–643；state-ops27–50；atomic-guard195–243。

**目标：** DM获得具体错误/实际结果，能在未提交时修正一次候选；已提交后重试复用receipt。模型不能通过重写ID当作同一动作重复提交。

**保留：** 数值finite/范围、Actor ownership与身份、唯一Health Authority、dead/action权、schema malformed检查、事务幂等、revision冲突、批次回滚、写后apply次序。它们保护玩家选择与因果。

**可合并：** 同一immutable candidate上重复算术/多次schema检查仅在它们保护不同边界时保留；R08已经消掉一次无新ops重算，不能继续把它作为缺陷。工具返回verified preparation handle/receipt后，后续消费者应读取结果，而非再做一轮DM解释。

**要重新设计的语义gate：** “没有预置action/rule所以无后果”“程序默认风险DC总盖过DM上下文裁定”“背景叙事动作必须全部结构化”不属于上述执行安全校验。

**迁移依赖与场景：** DM command→StateOp adapter、单一candidate所有权。玩家同时挥刀并消耗最后3体力，存储失败后恢复原candidate，不能重新摇骰或重扣；另一回合先改状态时旧candidate必须报stale。

### C08 · P2 需要明确的顺序契约：有序 DM 动作不能简单当全局按 kind 排序的 op 列表

**证据与边界：** `state-ops.js:17–21/47–50` 对整批按kind，再按opId排序；resource.adjust统一在combat.damage前，equipment统一在后，end-of-turn另排最后。现有 `mergePlayerSequenceResolution:2633–2701` 先在候选上按Attempt顺序预览，最后正式批次仍使用统一排序。本轮没有运行复合动作顺序probe，因此这里列为具体设计/验证疑点，未声称发现已复现玩家bug。

**触发示例：** 未来同一DM批次表达“受伤→治疗”“穿甲→受击”“先失能→后续取消”，不同顺序可能改变clamp、死亡和费用结果。按kind排序的结果可能与前序预览有差异。

**最简目标：** 单一行动内继续用确定的派生顺序；跨行动以Encounter action或Attempt为执行边界，各自生成receipt并明确是否共享一个atomic transaction。不要让模型自行通过opId字典序控制时序。

**处理：** 保留现有排序对actor.spawn、资源、scene等依赖的稳定作用；新增有序复合执行时明确支持范围，再局部扩展，不一次重写全部Reducer。

**迁移依赖：** C03调度/C04时钟；compound action、Trigger与mortality作用域。验收只需覆盖已选定顺序敏感玩法，不默认生成通用全排列测试。

**具体场景：** “先给倒地同伴治疗，再掩护撤退”应按已声明动作顺序得出最终状态；重播显示同样receipt，失败不留下先后次序不一致的世界。

### C09 · P1 连续性：80条正文裁剪会进入正常保存结果

**症状/触发：** 第81条记录进入Session后，第一条从current narrative.records移出；某次承诺、称呼、线索或战斗经过若只在正文中，没有对应canon/任务/角色记录，当前保存payload不会保留被移除正文。

**证据：** gm4045追加后slice(-80)；session-runtime752–761 snapshot/replace仅clone，775–776 v2 hydrate返回现有snapshot，1056–1072 buildSavePayload仅当前Session；session-v2168–169仅复制现有canon/records。未在这些路径找到旧正文archive回填。AI检索全链结果由AI审查补充。

**最简目标：** 先分离“保留完整已提交记录”和“喂给模型的有界窗口”。无需把完整正文每回合送AI。可由现有本地存储持久化完整records或增量记录，查询按record ID取；只有经解释/确认的正式事实进入canon。

**处理：** recent context仍可限80或更少；不要把存储裁剪当上下文节省。不要用强制每回合全量总结替代原文保存；摘要可以辅助召回，引用仍指向原记录。

**迁移依赖：** 本地存储/检索负责人明确archive事务与reference读取契约；已有缺失记录不能从snapshot凭空恢复。旧checkpoint若有原文可人工/显式导入，不自动扫描真实存档。

**游玩场景：** 第1回合NPC说过的约定在第100回合仍可查询原文；保存/重开后记录一致；正文重写只替换latest记录并保留authority，与长期archive引用关系明确；硬状态继续来自canon/Reducer。

## 5. 当前数值规则：应作为可调用机制整理的实际事实

这里记录现状以免迁移时误改，不代表Owner已冻结未来平衡。

| 项目 | 当前实际算法 | 证据 |
| --- | --- | --- |
| d20 | seed字符串FNV式32位hash，mod20+1；同seed必同骰 | Resolver499–502 |
| outcome | natural1 critical-failure；natural20 critical-success；total≥DC+5 critical-success；≥DC success；≥DC-3 partial；否则failure | Resolver2206–2209/2307–2309 |
| 常规risk fallback | low8/moderate12/high16/extreme20，加environment modifier后clamp5–25 | Resolver824、858–894 |
| NPC当前attack | 固定skill:attack、base DC10；seed由transactionId与Actor组成 | gm2547–2564、2799–2814 |
| Intensity | relaxed DC-2/pressure.5，standard0/1，harsh+2/1.25，brutal+4/1.5 | Resolver24–28 |
| 技能/属性modifier | skill.modifier或attribute.value/modifier；玩家叠装备对应targetId加成 | Resolver1939–1950 |
| 伤害来源 | ability正数字优先，item正数字次之，否则目标max×10%；unsupported表达式诊断后可能走fallback | Resolver539–580 |
| 伤害等级 | partial floor(×.5)，success×1，critical ceil(×1.5)；至少1 | Resolver64–68/572–573 |
| 装备damage | player damage bonus按1+bonus×10%乘数 | Resolver702–711 |
| armor | ratio=clamp(armor/1000,0,.9)，round(base×(1-ratio))；最终最多当前整数HP | Resolver583–600/725–735 |
| resource bounds | health最低0；其他min缺失为-Infinity；max缺失为Infinity；玩家可加装备max | resource-authority11–14/57–70 |
| item resource effect | abs(delta)/pressure四舍五入、至少1、保留符号；正恢复clamp，负消费不clamp | Resolver1953–1984 |
| required fees | 同resource累计reserve；identical签名去重；amount不因Narrator改变 | Resolver1247–1285/2339–2348 |
| cooldown | remaining=max(0,cooldown-(targetTurn-lastUsedTurn)) | ability-cooldown7–11 |
| dying | 从正HP正式降至0时加入dying，deadline=turn+2；HP>0解除；到期正式死亡 | mortality134–195 |

迁移建议：

- 用一个明确的mechanics结果结构返回原始骰、modifier、DC、费用、效果和理由；DM判断风险时可请求建议，也可在世界规则许可下提供裁定值，程序负责计算。
- seed属于执行receipt。网络重试/正文重写不生成新seed；新玩家行动才创建新transaction。当前算法适合作为确定性游戏骰实现，不应宣传为安全随机或真实统计均匀性已验证。
- 现有数值上限、百分比、舍入与item intensity scaling都是真实玩法语义。迁移任务若要改变平衡，需显式改相应契约与定向场景，不能顺手当清理。
- 本轮没有用真实世界包检验其伤害/护甲平衡，也未确认所有导入数值的适用尺度。先用首场遭遇验证具体数值，无需全世界统一战棋化。

## 6. 状态、死亡与身份的可靠边界

### 6.1 必须继续由程序执行的部分

- 一个人用一个ActorInstance；scene roster与physical location各有职责。战术移动不应让同伴跨Location/Area瞬移。
- 一个resource ID指向确切owner与具体储量；费用消费前完整核对，后续可展示真实before/after。
- dying/dead由正式机制生成；普通“血流出来”等叙事细节不会自动添加持续流血状态。
- active status只在expiresAtTurn>currentTurn时消费；到了最后一次lifecycle跳后移除。当前新加status/同批计划remove会被lifecycle避免重复消费。
- 玩家dead停止重要行动，NPC dead/despawn撤出scene；所见台词的死亡强度属于表现，正式死亡仍读receipt。

### 6.2 可给 DM 的部分

DM决定伤势和危险的叙事意义、NPC是否愿意撤退/谈判/求援、一次普通治疗应耗多久、环境是否提供机会，以及哪些实际后果值得持久保存。决定需要改变HP、状态、身份、关系或库存时，调用对应命令；不能让一句角色台词默默给所有关系加减数值。

“没有机械HP的路人”无需提前补齐整张数值卡。若情节确实需要独立战斗、死亡或持续伤势，再根据来源与本次裁定初始化必要mechanics；不得虚构一个已有正式Actor之外的同名替身绕过状态。

### 6.3 数据校验的具体后续疑点

Session validate对玩家traits/attributes/resources/statuses/skills/abilities查ID唯一；NPC目前仅attributes/skills/abilities查ID唯一（`session-v2.js:197–201`），其resources/statuses没有同样的ID检查。损坏/导入数据若出现重复NPC resource ID，部分查找用find、mortality用health-role筛选、statusMap用Map，可能出现不同解释。本轮未运行该输入probe，也未读取真实世界包确认是否存在这种数据；列为输入边界待核实，不能声称正常NPC已受影响。

最简后续只在有实际入口/fixture时核实：同ID冲突记录应报具体来源问题，不能任意选第一条。资源role歧义与身份错误的校验应保留。

### 6.4 C10 · P2 能力缺口：成长数据存在，运行时升级/学习的正式闭环尚未找到

**触发与当前行为：** 导入/创建角色可保留level/xp/nextLevelXp，角色卡/条目可显示这些数值；技能与属性实际参与检定，装备加成也有执行消费者。玩家游玩后“获得经验、升级、向导师学会技能、形成新trait”在本轮检查的正式StateOp契约与Reducer里没有对应写入命令。不能从UI存在XP条推断已有完整升级玩法，也不能从没找到写入就断言所有世界均未设计成长。

**证据：**

- `src/session-runtime.js:123–126` normalizeProgression规范化level/xp/nextLevelXp；`src/runtime/session-v2.js:83`保留progression、traits/skills/abilities，schema `482–487`允许progression对象或null。
- `src/app.js:1520–1533`显示角色level/XP进度，`2145+`显示条目级XP；`rule-resolver.js:1939–1950`消费skill.modifier与attribute.value/modifier；`resource-authority.js:16–70`执行玩家装备skill/attribute/resource/stat加成。
- `schemas/runtime-v2/state-op.schema.json`与`state-ops.js:17–21`的正式操作集合包含ability.use，不含XP/level、skill learn/adjust、ability grant、trait grant/change；`state-reducer.js:562–593`也无这些领域变更分支。
- 名为`trigger-runtime.compileProgressionEffects:390–451`的函数实际执行quest-init/quest-progress、narrative-event-start、story与trigger-storage writes；`context-builder.progressionContext:226–252`也仅是任务/事件上下文。这里progression不能当角色等级成长证据。

**最简目标：** 先明确首个实际成长玩法。例如一次导师授课，在世界来源、玩家同意与代价成立后，用一个Actor能力/技能变更域命令保存学习结果；后续检定/技能目录即读取这项正式状态。若首个玩法采用XP等级，则明确XP来源/阈值/升级选择/数值影响，不把某套通用RPG等级规则强加给每个文字世界。

**保留/合并/删除：** 保留已有progression与ruleEntry兼容数据、UI、mechanical stat消费；新增所需的窄成长命令/Reducer和receipt，不让Narrator仅凭“你升级了”改变数值。traits的描写作用可由DM使用，需要精确modifier时再接同一机制来源；不要把全部人格特征转换成buff。

**迁移依赖：** DM fact/rule查询、奖励/训练触发、Actor ownership、玩家升级选择；明确当前世界是否采用这套规则。旧字段保持，不猜测已导入XP应补发奖励，也不根据level自行重算全属性。

**具体游玩场景：** 玩家学会来源允许的新技巧，保存/读档仍在；下一次可选择并正确扣费；学习中断不扣部分费用；重复请求同一授课交易不重复发XP/技能；若升级提供属性选择，停给玩家决定。尚未纳入首场战斗的成长玩法可作为后续独立切片，不为战斗先行建设通用职业树。

## 7. 事务、重试、保存与兼容：迁移时的保留清单

### 7.1 四种“再来一次”已有清楚区别

| 用户/系统行为 | 当前真实执行 | 后续AI DM接入要求 |
| --- | --- | --- |
| 生成失败后的narrative retry | Controller265–270复用resolution，再narrate/validate，成功再首次commit | 不能重新判玩家意图或重摇骰；DM推理结果应在resolution/receipt保存 |
| 保存失败后的save retry | Controller280–284复用staged.nextSession，先persist/apply再present | 保留同candidate、transaction、数字；不要重新生成世界变化 |
| 已提交但播放失败的presentation retry | Controller273–277/203–205，committed=true时跳过persist/apply | 仅重播，UI去重按record ID；不再扣费/打伤害 |
| 玩家主动重写已提交正文 | gm4271–4317替换latest record，revision+1、turn不变、ops=[]，kind=narrative-retry | 同一正式事实可换写法；不得在新正文里重新决定死亡/物品/目标 |

这些修复已经存在，不能在后续指南中以“先存后播尚未完成”“保存重试会重裁定”等失实理由重建controller。

### 7.2 Atomic Guard 与应用接线

`atomic-guard.persistApplyCandidate:195–243` 要求同步snapshot/persist/apply/restore及持久化rollback函数。persist成功后再apply；apply失败回滚内存与持久化，rollback失败有明确atomic-rollback-failed，而非成功。同步假设与当前localStorage适配一致；若换成异步磁盘/API，需有明确async atomic adapter，不可直接给当前函数一个Promise。

App `persistSessionCandidateStrict:6815–6821` 保存规范snapshot到localStorage；它不是磁盘保存按钮/Server save文件的全部路径。磁盘双失败风险由主审负责，保持层次准确。

`TurnController.preflight` 用base revision/timestamp抵御会话变化，completed cache与Reducer历史防重复。Controller不会因为播放失败而回滚已存在世界变化。取消committed playback会进入finishCommitted；这项R04/R12基线也已确认。

### 7.3 Recovery 实际边界

Controller recovery包含pipeline、contract envelope、resolution/draft/staged；Actor refs中的Map/Set可序列化并恢复。只支持三个recoverable status；committed恢复只能presentation重播；v2要求恢复Actor绑定。

App `recoveryCompatibility:6915–6946` 核对pipeline、transaction、baseRevision、updatedAt，committed时比较candidate当前版本。随后6981–6998把恢复适配到同一present/persist/apply/finalize路径。恢复播放按record ID去重，避免重新读档后DOM重复。

App4347–4352将可恢复快照写sessionStorage。写入失败只保内存；没有跨设备/清站点数据后的恢复保证。本轮没有把这当新增bug，也没有检验浏览器sessionStorage容量。Encounter接入时只需保证当前行动/已提交receipt/未播状态也随候选/恢复保存，不另造一套战斗retry。

### 7.4 兼容与迁移

`migration-runtime.migrateSessionV1ToV2` 要求显式timestamp/sourceHash，保留冲突/原始证据，locations可显式映射；歧义Actor身份/无法绑定speaker等可以block。legacy settlement只保为证据，不重新执行。Inventory variants有冲突保留来源。世界hash/version不符可由明确map解释，普通warning与硬block分开。

`contract-runtime:471–521` computeCompatibilityStatus见warning也为needs-review，但assertMountable仅对blocksPlayable或失败blocking check拒绝；不能把“有warning”全当不可玩，也不能把hard blocker当可随意忽略。

Encounter建议先加optional明确版本的encounter字段与对应validator/normalizer/reducer，不自动改整个session formatVersion。旧存档无encounter视为故事模式。是否需要format升级由新增必需语义决定；旧recovery不具新clock或encounter来源时返回具体unsupported，避免猜测恢复。现有v1原件与用户存档保护继续有效。

## 8. 推荐的回合制战斗最小垂直切片

这是推荐实现范围，不能当已批准的AP/initiative规格。先让一场遭遇从故事自然发生、完成并回到故事，验证阅读和选择是否有趣，再决定图形引擎。

### 8.1 一个小场景与最少持久状态

场景可用“玩家掩护同伴取账本并从守卫包围中撤离”，包含玩家、同伴与一到两个敌人，清楚可见的出口/遮蔽物。优先复用现有HTML/旁白/对话组件。

Encounter最少需要：

| 字段职责 | 保存内容 | 避免重复的内容 |
| --- | --- | --- |
| 身份/来源 | encounterId、location/area引用、启动revision、状态active/resolved | 角色姓名/HP/背包仍读Actor |
| 参与者 | actorIds、阵营/目的、当前行动资格 | 不复制整张人物卡 |
| 调度 | round、currentActorId、已行动集合或明确顺序、action token | initiative算法与AP暂不冻结 |
| 位置 | 首版可用少量区域/邻接/掩体ref | 不立即要求方格/寻路/引擎 |
| 目标 | 玩家任务目标、敌方目标、退出条件、resolved outcome | 不把完整小说剧情预写成分支 |
| 执行 | last committed action receipt/transactionId、当前clock位置 | 不另存第二份资源数值 |

### 8.2 完整游玩链

1. **开始。** DM判断当前冲突需要持续遭遇，查参与者和环境，提出目的与可行动局势；程序建立Encounter并返回参与者/当前行动者。玩家能理解自己要做什么。
2. **玩家行动。** 按钮或自然语言均到DM；DM可处理攻击、掩护、环境互动、喊话、谈判、救人或撤退。关键费用/可见风险在不可逆执行前清楚呈现，缺少前置条件用自然场景反馈。
3. **机制。** 需要时调用roll/calculation；一次工具结果记录check、actual费用、实际伤害/状态/移动；程序拒绝越权角色与重复action token。没有风险的顺理成章动作可直接执行。
4. **提交。** 先完成可用candidate与当前必要presentation，使用同一Atomic/TurnController执行；提交读回receipt，UI与已接受叙事引用该结果。后续若迁移为commit后AI最终叙事，需显式设计narrative失败时玩家仍可读取receipt与恢复正文，不在本切片暗改现有时序。
5. **敌/同伴行动。** DM按动机选择当前Actor行为，使用同一mechanics/费用入口；程序只授予该Actor本次行动许可，推进一次；同伴指示需要保留其实际执行和玩家自主。
6. **表现。** Narrator描写动作、感官、局势；角色对话框显示canonical speaker与台词。一次生成返回有序blocks即可；普通动作短，转折/决定值得展开。
7. **轮末。** 仅按明确定义clock推进periodic effects/cooldowns/mortality/任务触发，随后选择下一行动者。跳过演出不影响轮末结算。
8. **结束。** 守卫败退/投降、玩家完成取物撤离、玩家被击倒/被俘或正式死亡等，由DM结合目标提出结果，程序执行必要状态。遇到玩家重大决定停给玩家。
9. **回到故事。** 清除战斗调度，保留伤势、费用、物品、人物态度/重要约定及可检索经过；接下一段叙事。退出时不得重新发一次战斗奖励。

### 8.3 只围绕首个切片的验收

- 正常：开始→玩家环境行动→敌方回应→同伴目标推进→撤离/胜利→故事继续。
- 自由输入：同一局势可提出两三种不同做法，各有可信后果，未预设措辞不丧失行动权。
- 费用：required fee不足不扣部分、不伤害；失败尝试费与成功费按定义；NPC有描述的明确无费能力正常。
- 时钟：两名与三名敌人不会无理由改变dying时限；periodic/过期/cooldown每目标时点仅一次。
- 退出：投降/撤退/失能后不继续排无效攻击；失败也能产生可继续故事的处境。
- 恢复：在待生成、保存失败、已提交待播放三点中断/恢复；读档当前Actor和receipt一致，skip/replay/regenerate无重复。
- 表现：旁白与台词独立，人物canonical、受伤反馈与正式数值相符；没有为每个NPC串行生成长篇的强制成本。

## 9. 推荐实施顺序与文件所有权

| 顺序 | 具体产物 | 主要修改点 | 完成信号 |
| --- | --- | --- | --- |
| 1 | 修复C01 NPC费用识别接线 | npc-turn-planner、gm-runtime、共用能力机制识别输入/fixture | 本文probe两案均按声明费用正确执行，现有required fee门控保持 |
| 2 | 确定DM命令/执行receipt的最小协议 | AI/runtime边界、rule-resolver adapter、query tools | 非模板自由动作能兑现一个实际结果，来源/玩家自主/幂等明确 |
| 3 | 保留长期原文与有界召回分离 | gm stage records、session/save/archive、检索 | 第100回合可取早期原文，保存重开一致 |
| 4 | 明确战斗clock/状态迁移 | ability-cooldown、status-lifecycle、mortality、Trigger调用点 | 切片不因多人动作加速死亡/状态 |
| 5 | Encounter与当前行动许可 | session-v2 schema/normalize、StateOps/Reducer、窄调度协调 | start/act/end可保存恢复，Actor权威无重复 |
| 6 | 统一Actor机制与NPC/同伴行为 | resource-authority、resolveActorMechanics、DM/NPC请求 | 双方同规则执行，至少一种NPC非攻击或NPC→NPC |
| 7 | 独立旁白/对话接正式流程 | app present/updateDialogue/历史投影 | 完整遭遇可读可玩，skip/retry一致 |
| 8 | 基于游玩再决定图形与规则扩展 | 仅实际需要的战场层 | 位置/动作可理解且增加乐趣，随后再评估引擎 |

磁盘回滚双失败由主审单独列修复优先级，不依赖战斗架构迁移。其它现有正确路径应尽量局部复用。以上顺序是后续建议，没有启动实现、提交、推送或版本变更。

## 10. 给后续实施者的简明契约

- AI DM决定玩家企图在局势中意味着什么、有何合理发展；程序提供事实并兑现决定。
- 玩家自主、身份、费用、真实状态和不重复执行继续有硬边界。
- 普通神态、气氛、动作细节不强制变StateOps；持续伤害、库存、死亡与重要承诺必须有可追溯实际结果。
- 无预设动作/模板时，DM应获得可组合工具与按需资料；不因目录空缺机械放弃所有后果。
- 遭遇调度、Action、冒险Turn与世界时间分别有语义；不要通过多调用几次现有beginTurnV2伪装完整战斗轮。
- 保存/恢复/重播共用现有可靠底座；第一次提交与重播有清楚区别。
- 当前报告确认的缺陷、当前部分能力、建议新增机制、未运行验证的疑点必须分开记录。完成一次修复后，只检查该修复触达的具体场景。
