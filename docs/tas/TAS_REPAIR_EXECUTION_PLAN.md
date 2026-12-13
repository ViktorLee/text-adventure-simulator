# TAS 统一修复、调查补充与实测计划

> 执行说明：本文保存既有修复问题、候选检查与历史证据，按当前任务选读。旧工作包、PM/Gate 流程及 RT/UI 整表不自动成为新任务的验收条件；调查、验证和交付遵循全局 AGENTS.md。

> 更新：2026-11-03。统一维护原 Repair Execution Plan 与 Hands-on Validation 的执行台账；dated 证据保留其当时范围。
> 最近发布记录的 implementation 基线：`cf0286fa98f040c75d2085fdb2f31f94cd18e1f3`；产品 `0.10.1`，分支 `refactor/task-03-session-v2`，Session `formatVersion: 2`。9 月 18 日体验收口基线为 `f3ec9c8`，原调查基线为 `02cbaf985fe55ff77081ad74c2c9de750a569330`。
> 文档合并后已按 Owner 独立任务完成 V-02–V-05 归因修复；F17 v1 已由 ChatGPT 独立复核为 `PM_REVIEWED / PASS`。其余新增建议不自动构成产品冻结、实现授权或 Gate 通过。

## AI DM First 全系统审查（2026-11-02）

本轮审查的现状、后续工作包与四份领域证据见 [AI DM First 后续实施指南](../design/TAS_AI_DM_FIRST_IMPLEMENTATION_GUIDE.md)。已确认独立接线／可靠性问题与需要迁移的产品语义分别列出；该审查没有修改游戏代码，也不改变下列历史验证的范围。

## AI DM First 5.1 独立修复（2026-11-02）

Owner 授权按实施指南开展后续工作。本包完成文件事务双失败留存与公开恢复路径、NPC 描述/cost 与 abilityCosts 的生产接线、正式 Narrator triggerGuidance、Event 受阻保留 active 与整包重试、取消分流和 state-trigger 调用统计。Event 的暂存写入也隔离至 owner 可提交，防止污染后续 Event。

验证覆盖真实临时文件内容与恢复路径、NPC 的 World Agency HTTP→共享 Resolver→序列化重开/来源失效、明确无费与固定/情境费用及不足/非法来源阻断、正式 provider 消息、Event 最终 Session 与显式接受后的下一回合、取消前/中/迟到结果/重生成，以及统计成功和失败。新增回归全部通过；命令与执行结果见[指南 5.1 实施记录](../design/TAS_AI_DM_FIRST_IMPLEMENTATION_GUIDE.md#51-实施记录2026-11-02)。

扩展定向检查仍有两项既有失败：direct-question-one-actor 的压缩率 48.3% 低于既有 50% 断言，该值由本次未改的 compiler/fixture 测量；sparse NPC 用例预期的第二个 Attempt 缺失，仅于进程内恢复修改前 NPC Resolver 接线仍复现。原断言保留，未扩大为本包外修复。原审查的两个 probe 和历史验收范围保持原意。

本轮使用隔离 Session、临时磁盘和注入模型（含本地 HTTP），未调用真实模型或进行浏览器/体验验收。SDL 状态、检索、编辑预览/应用和 runtime 验证均已使用；结构化源码窗口不完整且 SDL 文件读取拒绝时，对已知源码窗口作有界原生读取，未刷新索引。临时 baseline probe 已清理。本条记录收口时下一包为指南 5.2，后续结果见本页第 5 部分实施小结；Final Acceptance 与 Repair overall 保持 OPEN。

## AI DM First 第 5 部分实施（2026-11-02–11-03）

Owner 授权完成指南第 5 部分最小工程切片，范围与正式证据集中于[实施记录](../design/TAS_AI_DM_FIRST_PHASE5_EXECUTION.md)。普通 V2 回合现使用 DM 按需查询、情境决定、共享机制／领域执行与实际 receipt，随后 Narrator、原文准备、原子保存和呈现。动态任务／实际物权、人物知情、旅行／导师学习、多角色有序遭遇和独立旁白展示已接入正式消费者。

本轮整合额外发现并修复：NPC 当前行动者实例字段、critical-failure／partial 后果边界、装备目标绑定和按行动组的资源上限、移动被旧 Assessment 降为纯叙事、足额费用未扣、最终 scene.set／触发后果的 actionOrder、history 与 checkpoint 目录规则、世界 source version/hash 核对。原有格式、身份、来源费用、玩家重大决定、revision 和重放内容核对继续保留。

正式链组合 97 项定向用例中，96 项在整合运行通过；一项 encounter fixture 在开始已消费玩家行动后又越入下一轮，已先完成旧轮剩余行动，再测完整新轮，保留原强断言并单案通过。另补 NPC 同意招募和既有 party.join/leave 的准确字段接线，单案 1/1 通过。既有相关回归组合首跑 183 项中，完整 StateOp 白名单夹具补齐新增 8 类型后原断言单案通过；direct-question-one-actor 的 48.3% 压缩率既有失败保留。对应其余用例已通过且未无变化重跑；不是全仓测试声明。

隔离 Chromium 检查了脚本加载、任务日记、动态地图、旁白／对白、推进／跳过与正文重试。旧字幕 reload 用例因 fixture 显式空 translationLanguage 而缺字幕，在 HEAD 的 App／selector 也复现；未改产品或放宽断言。实际指针稳定性与真实模型的文字／等待体验仍未由这些夹具证明。

收口补充：轮末生命周期使下一行动者失能时，Reducer 复用 syncEncounter 对齐许可，普通 preview 保留原 token；全部失能仍等待 DM 明确结束。真实 GM／保存重开 3/3、包含此修复的 GM／DM 组合 29/29 通过，Narrator 复用实际轮末候选。Narrative 与 Auxiliary 分别冻结配置，沿用独立 custom／auto 选择，service/config 11/11、App 消费 3/3 及 R05 消费单案通过；最后隔离 Chromium 单案再次通过。

同伴由 DM 行动的 Owner 决定已记入 Constitution。当前工作在约定交付点收口；本轮没有改写真实世界／存档、没有新提交／推送或发布。Final Acceptance 与 Repair overall 仍为 OPEN。

## 系统优化（2026-11-02）

Owner 授权依据 [2026-10-20 代码与设计审查](../archive/TAS_CODE_DESIGN_REVIEW_20261020.md)开展系统优化。该审查保留当时的代码事实；以下记录本轮结果和剩余边界。

- **R01 / R03 — 费用与攻击整体裁定：** `src/runtime/rule-resolver.js` 在必需费用无效、不可支付或目标 health 不可用时阻断相关攻击，避免伤害、扣费或冷却局部落账。费用去重同时考虑金额与归一化 sourceRefs：不同费用累计，完全相同提案仅执行一次。定向检查在 `tests/mechanical-proposal.test.js` 中通过，分别使用 `node --test --test-name-pattern='invalid actor|nonnumeric|unaffordable|malformed amount|duplicate costs|invalid and missing|unknown proposal' tests/mechanical-proposal.test.js`、`node --test --test-name-pattern='costed attack|unaffordable or invalid required attack|combined attempt|missing, ambiguous|zero remaining' tests/mechanical-proposal.test.js` 和 `node --test --test-name-pattern='distinct costs|combined attempt|duplicate costs|costed attack|attempt and success|timing' tests/mechanical-proposal.test.js`；这些筛选有重叠。
- **R04 / R12 — 提交与播放：** 候选叙事通过校验及一次 preflight 后原子持久化并应用，再刷新状态 UI、揭晓 Check、播放正文和展示 Settlement；阅读期间仍忙碌。提交后取消结束播放、补齐剩余正文并只 finalize 一次。播放错误保留 committed 结果，`retryPresentation` 不重跑规则、模型或提交；保存失败时尚未播放，异步 `retrySave` 保存原候选后播放。旧 recovery 缺少 committed 标记按未提交处理并保留 revision 守卫，已提交恢复检查 candidate revision / updatedAt。恢复重播使用稳定 record ID 替换对应记录节点，避免读档历史与重播重复显示。`node --test tests/turn-controller.test.js` 的 23 个当时用例通过，`node --test --test-name-pattern='replaying a committed recovered record' tests/turn-controller.test.js` 的新增重播替换用例单独通过；`node --check src/app.js` 通过。打开的角色面板由 `refreshPreparedSessionLocationPresentation` 统一刷新，保留 actor 和 tab；quickSheet 保存 kind/characterId 并以 `focus:false` 复用渲染，移除 hydrate 的重复刷新。`node --test tests/app-live-state.test.js` 的当时 2/2 用例通过，以实际函数的 VM 夹具覆盖 HP、MP、库存、actor 与 tab；未进行浏览器视觉验证。异步 `retrySave` 的 consumer 测试已修正为 await，保存失败定向用例 1/1 通过。
- **R06 — Action Assessment：** `scripts/ai-bridge.mjs` 对 attack、movement、speech-social、narrative-only 且不属于四类获取 action 的响应，缺省 `softItemAcquisition` 时补 null；utility、获取行动和显式无效值仍严格校验，agency 仍为必填。`node --test --test-name-pattern='Action Assessment (defaults unrelated|extracts and strips|rejects missing|endpoint returns the soft prop)' tests/ai-bridge.test.js` 的四个匹配用例通过，其余跳过。
- **R02 — Ability 费用：** 同次 Action Assessment 识别当前 owned、selected ability 原描述中的 fixed 或 contextual 费用，程序捕获 `sourceText`，固定规则经 `ability.use` 的 `costBinding` 持久化，后续可直接按规则扣费；来源变化时重新识别，模型无需复抄全文。fixed 空数组表示确认免费，contextual 按当次结果处理而不缓存固定值。沿用 `resourceCosts` 的不足中断和去重；prompt 仅投影有效 binding 的资源费用，不传内部来源快照或失效 binding，无独立费用模型调用。真实 Larion 的 Let Fury Loose “Spend 5 stamina...” 是输入证据，条件或百分比费用不能一概当作固定值。`node --test tests/ability-fixed-cost.test.js tests/mechanical-proposal.test.js` 曾 30/30 通过，覆盖真实说明、aliases→resolver→reducer→JSON 重载→下一回合无 proposal 扣费；malformed alias 防护和 GM 投影补充后 `tests/ability-fixed-cost.test.js` 最终 8/8 通过，包含四种 malformed 输入。
- **R05 / F21 — 有界任务奖励：** 原 reducer 对任何 completed 任务自动设置 `rewardApplied=true` 是确切缺陷；现在由可信 completion planner 仅在同批包含完整 rewardOps 时设置，复用事务原子性与幂等保护。State Trigger 使用 source-bound `questRewards` 候选，以相关既有 itemTemplate/resource 和明确数量编译奖励；原始 WorldDetails 通过 runtimeContext 提供模板，transaction 仅带本轮相关子集，Session 不保存整库。该能力复用既有 State Trigger 阶段，每轮至多一次，不新增独立奖励模型阶段；原本只有机械条件的回合若需解释奖励 prose，可能因此发起一次请求。Larion Initiate 既有脚本已发资格奖励，无重复实现。**选择未定、模板缺失或数量不明时整包 pending，任务仍可完成；目前没有后续领取入口，也不自动回补旧 completed 任务。** 真实 Overlord Commission 有二选一且 Amulet/Ore 缺模板，故保持 pending；F21 整体仍开放。`tests/quest-rewards.test.mjs` 5/5 通过，覆盖真实原始条目定向导入与旧 details cache 刷新、GM→collect→stage→reducer 一次发放、本回合条件转为满足、真实 Commission pending、无奖励和不可信布尔值；全量 Overlord 导入曾超时，定向原始条目检查不代表全量导入验收。明确 item/resource 奖励包使用隔离来源与语义响应夹具，并复用真实物品模板；没有真实模型生成该判断。`node --test tests/quest-lifecycle.test.js tests/world-progression-quest.test.js tests/trigger-runtime.test.js tests/world-progression-trigger-phases.test.js` 的既有 quest/trigger 邻接 26 项通过。App collector 补传任务与物品模板后，`node --test --test-name-pattern='R05 app staging' tests/app-live-state.test.js` 的实际 App 函数 VM 消费契约定向 1 例通过；`node --check src/app.js` 通过，未进行浏览器或真实模型验证。
- **R07 — 场景普通物件：** 已有 HS-06 v1 从最近正文的 exact record/block/quote/span 完成首次普通 prop 取得；本轮保留该路径，并补充可选 `session.softProps` 简略实例，以稳定 ID、位置和 provenance 跨对话关联现场物件。Narrator sidecar 提供当前现场可互动普通 props，缺失或损坏的装饰 metadata 不阻正文；拾取在同次 Assessment 补 description，缺省沿用 stub/name，无额外请求。`inventory.grant` 成功时同事务标记取得，retry、reload 和消耗后不会重新生成；合法无 Area 地点也可登记取得。Session v2 版本未变。`node --test tests/soft-prop-acquisition.test.mjs` 在无 Area 修正前 42/42 通过；修正后的无 Area 完整 GM 登记→取得与跨回合稳定身份定向 2/2 通过；R06 bridge 邻接四项通过。这些结果不累加，未进行真实模型或实机验证。独立 NPC 库存、掉落与重取、容器和任意魔法物品生成仍不在此范围。
- **R08 — 预演复用：** `prepareTurnV2Staging` 使用正式 transaction ID；`stageTurnV2` 在没有新增 ops 时复用 pre-trigger reduction，并复制其 session 后追加叙事，避免污染可重复使用的 prepared 结果。Trigger 或 story-consume 新增 ops 时仍重新 expand/apply；最终叙事后的校验保留。prepared 为临时数据，不进入 recovery 或存档。`node --test --test-name-pattern='R08|State Trigger staging shares' tests/runtime-v2-production-cutover.test.mjs` 的三个匹配用例通过。
- **R09 — Narrator 上下文复用：** 公开 legacy `beginTurn` 保持克隆隔离后进入私有 planner；V2 新建投影直接交给同一 planner，省去第二次完整 Session 克隆。当前保留的全部 records 进入投影，`context-builder.selectCanonMemory` 可在其中召回旧正文；正式提交仍执行 `slice(-80)`，长期归档尚未解决；adapter 与 legacy 链仍在。`node --test --test-reporter=tap --test-name-pattern='R09' tests/gm-runtime.test.js` 的 2 个匹配用例通过，覆盖投影 identity 复用、共享候选只读、原 Session 和 runtimeContext 不变、完整 5 条记录及最旧记忆召回、legacy opening/travel 隔离。未测量性能倍数。

本轮聚焦检查不替代真实游玩、全面测试或 Final Acceptance；既有 Repair overall 仍为 OPEN。

## 0.10.1 体验跟进（2026-10-08）

- 本轮将 `374bcc3` 后尚未推送的翻译、语言、角色与资源展示、AI 配置及取消、读档校验优化、开局引用上限修正收口至 `0.10.1`。实现范围和剩余边界见 Current State 与 CHANGELOG。
- 本次检查：`node --test tests/release-build.test.mjs tests/repository-documentation.test.mjs` 共 **10/10 通过**；包元数据、页面／缓存及 Codex 客户端版本核对一致，`git diff --cached --check` 通过。打包使用临时目录与隔离服务，校验新增生产依赖、发行树与版本；文档检查仅验证路径和职责。没有真实模型调用、Owner 存档改写或浏览器截图检查。
- 先前 dated Node／Chromium 结果按原范围保留，不计为本轮重跑；资源图标先前 11/11 使用临时世界包与模拟响应，真实辅助模型效果尚待实际使用确认。读档已去除重复世界包验证，但本轮未测量真实存档耗时，不给出秒数或倍数结论。
- 公开字段的来源引用复用、动态词条拆分与缓存补存已实现；官方译名、完整世界背景与旧译文质量不据此宣称全部解决。既有 F／HS、RT、PM 状态保持原范围，Final Acceptance 与 Repair overall 继续开放。

## 1. 使用方式与当前判断

**核心 Runtime 方向保持；Capability Gate 与最小真实模型 evidence 已 `PM_REVIEWED / PASS`，Final Acceptance 与 Repair overall 仍为 OPEN。** 后续按当前任务处理实际游玩反馈；验证范围由具体问题决定，复用仍有效的证据。旧完整验证表仅作覆盖参考。

### 本轮体验收口（2026-09-18）

从 `b481044` 起的近期修正与本轮导入容错已一并提交为 `f3ec9c8`。本轮不重构系统、不新增验证计划；下面记录实际证据，不升级历史 PM 或最终体验验收。

| 问题 | 本轮结果 | 证据与限制 |
| --- | --- | --- |
| 正文敌人未登记 | 已有通用提示修正通过隔离真实模型链路 | Luna high 经 `/gm/opening-plan` → `/gm/turn` → stage/preflight → save/reload，斧手与持刃登船者均形成独立 Actor 并进入可见列表；其余船员保留背景。单个构造开场，不代表所有世界/模型的稳定率。 |
| 中文优先双语 | 实际生成及隔离界面检查通过 | 同一真实样本的 15 个正文块均有中文译文，展示投影中文在前，存档原文保持英文。新游戏、reload、关闭双语与任务显示合计 Chromium 4/4。 |
| 接受后重复任务疑点 | 现有 TAS 路径未复现 | 新回归从 trigger 创建 offered Quest，显式接受、序列化重载，再触发同一 recurring 来源，仍保持一个 active Quest ID；不据此解释 External 内部实现，也不按同名盲目合并不同任务。 |
| 旅行目标与公开任务说明 | 既有修正验证通过 | selector、quest command、trigger 聚焦 27/27，包含新去重回归；浏览器覆盖零显式步骤、公开说明、目的地到达与内部 query 不外露。原作者步骤保持。 |
| DND 世界包局部缺失地图引用 | 已改为可导入的非阻断 warning | 实际导入 4571 entities / 1549 areas，`errors=0`、`warnings=132`、`mountable=true`；3 条 `REF-001` 仅为地图 path，其他缺失实体引用仍阻断。Library 读取 68 starts / 63 playable，world map 463 locations。 |

真实模型仅调用 Luna high：2 attempts、37,096 tokens，未发生 regeneration/fallback；报告位于 `.cache/playability-real-20260918/report.json`，脚本 `.cache/playability-real-check.mjs`，均为隔离本地证据。未修改真实世界、存档或 Owner 浏览器。旧 `RT 0/10` 计数仅对应原十项完整记录；上述定点证据不伪装成十项整表通过。

验证收尾：完整 Node 初次 1062/1063，通过项未重复运行；唯一失败是已归档但尚未暂存的旧 DND 路径仍在 Git cached file list。正常暂存归档后，`tests/release-build.test.mjs` 3/3 PASS，玩家包与开发包打包/解压验证通过，无打包代码改动。最终文档检查 7/7、相关 Chromium 4/4、`git diff --check` PASS。SDL 的 96% 为共享会话检索估算，不是本轮模型账单或实际节省比例。

当前 Capability Gate 只汇总 Owner 实际批准并已实现的范围：Core / Actor-Opening / B3 prerequisite evidence、B4 F19、F17 v1，以及后续已批准且已有独立 PM 结论的 Repair capability / guard waves。F06 第二阶段、F17 v1 之外的 persistent hostility / initiative / broad scheduling、F18b/c、F21、F11b、HS-08、Group / Faction persistent authority 与 V-06 均不属于当前 Gate 失败；它们继续保持 deferred/open，其中 V-06 为 `OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX`。Capability Gate PASS 不代表 External parity、通用 NLP、任意自然语言 Validator 完整安全、完整 NPC world simulation、完整长期记忆或奖励闭环。

Final Acceptance 仍未关闭。active RT-01–10 完整新执行记录当前为 `0/10`，其含义仅是本文尚未形成十项完整的新执行记录；既有历史游玩、自动化或隔离 App 证据不因此被否定。最小真实模型 evidence 已为 `PM_REVIEWED / PASS`，剩余主要 acceptance 条件为 Owner hands-on / gameplay experience acceptance。技术/PM Gate 与两个冻结真实模型样本不代替玩家对好玩程度、自然度、视觉正确性和长期 Session 合理性的确认。Release、版本、Tag 与 main merge 仍由 Owner 单独决定。

2026-09-16 root-cause investigation 已由 ChatGPT 独立复核为 **`PM_REVIEWED / PASS`**。历史 evidence bundle 中的 `FINAL_REAL_MODEL_LANE_BLOCKED_INFRA` 保留为当时观察；后续证据证明 technical wiring READY，失败来自缺少显式 `AI_BACKEND`，repository no-model preflight PASS，阶段状态因此改为 `REAL_MODEL_LANE_BLOCKED_OWNER_OPT_IN`。

Owner 授权后，同日完成 minimal real-model evidence，并由 ChatGPT 独立复核为 **`PM_REVIEWED / PASS`**。正式 `POST /narrate` production route 使用 backend `codex`、requested/actual model `gpt-5.6-sol`、reasoning `low`：conversation 与 combat 各 1 次 model attempt，均通过现有 NarrativeDraft validation 与 playable rendering，且无 retry / fallback；全任务使用冻结预算 2/4 attempts。19,610 tokens 与 2 次 attempts 为 Codex local bridge evidence，不是 PM 重跑。active 状态为 `REAL_MODEL_LANE_PM_REVIEWED_PASS`；证据只覆盖两个冻结样本，不代表叙事质量、所有真实模型场景或 Owner 玩家体验验收。

本文统一保存 F01–F21、HS-01–13、RT-01–10、UI-R01–04 的映射、事实边界、待办与复测。既有编号不重排。Current State 负责阶段、最新 Owner/PM 决定与 implementation baseline；Roadmap 负责授权队列和延期；本文负责逐项执行与证据。相同测试结果不再复制到多份动态台账。

- 原始逐项设计、B0–B4 波次、implementation SHA、PM 原话及旧 §23–25 执行记录：[合并前 Repair 快照](../archive/TAS_REPAIR_EXECUTION_PLAN_20260912.md)。
- Owner 原始观察、样本定位、CSS 专项、旧实测表：[合并前 Hands-on 快照](../archive/TAS_REPAIR_HANDS_ON_VALIDATION_SNAPSHOT_20260912.md)。
- 完整新调查：[2026-09-12 调查报告](../archive/repair-audit-20260912/TAS-调查报告-20260912.md)；[机器证据](../archive/repair-audit-20260912/evidence.json)。
- 产品边界：[Constitution](TAS_PRODUCT_CONSTITUTION.md)；授权与阶段：[Current State](TAS_CURRENT_STATE.md)、[Roadmap](TAS_ROADMAP_AND_DEFERRED.md)。

旧文档中的“下一步”“须更新 §23.4”等指令仅作为历史记录。仅在当前问题涉及对应内容时查阅本文和 archive；历史约束的适用性依据当前需求与实时代码判断，无需在新任务中完整重述。

### 1.1 完成状态分开记录

下表用于解释已经取得的证据，只记录本次实际涉及的维度；无需为填表追加测试、运行模型、计算哈希或申请复核。

| 维度 | 含义 | 记录要求 |
| --- | --- | --- |
| 代码实现 | 当前生产调用链已接通所述范围 | 写 implementation SHA、支持边界与剩余 consumer |
| 自动化验证 | 使用真实代码与特定测试输入取得结果 | 写命令、基线、输入与实际通过/失败；mock/fixture 明示 |
| 实际 App 操作 | 在隔离 App 中走 UI、提交、保存、重载 | 明示 deterministic provider 或真实 provider |
| 真实模型实测 | 当前输入由真实 provider 生成并经过正式链 | 写模型、设置、世界 hash、turn/transaction、失败与 fallback |
| PM 复核 | 独立审阅结论 | 保留原结论与范围；不冒充 PM 重跑测试 |
| Owner 体验 | 玩家对可读性、等待、视觉及玩法的确认 | 单独记录，技术通过不代填 |

`PM_REVIEWED / CLOSED` 表示其冻结子范围的历史决定。新发现可以成为独立 follow-up，不擅自撤销旧决定，也不把旧决定扩大为当前所有变体都稳定。Capability Gate 与最小真实模型 evidence 当前为 `PM_REVIEWED / PASS`；Final Acceptance 与 Repair overall 继续由既定 PM/Owner 流程保持 OPEN，等待 Owner hands-on / gameplay experience acceptance。

## 2. 已核对证据与 External 对照

| 证据 | 实际范围 | 限制 |
| --- | --- | --- |
| External 本地存档（Observed） | 8 份，heroesVersion 35/36，共 43 条序列化 turnData，最长 T9 | 有重叠会话；两份 Magnus 均有 stateEdited；不当作 43 个独立试验或自然数值基准 |
| TAS 真实参考存档 | 2 份、7 条已提交 Narrative，2 开场 + 5 普通回合 | livingWorld 均关闭；旧输入/旧实现，只有已提交记录，无失败请求分母 |
| 当前世界包 | 6 份 SHA 全匹配 manifest，共 408 quests | 无精确 damage/reward/rewards 键，不等于没有 prose 规则 |
| 历史四世界 App fixture | 四个可玩世界各 3 个正式回合，共 24 次 Narrator fixture 调用，含 Retry | 全部发言路径，Assessment 调用 0；旧 Larion fixture 使用 20260828 原包 |
| 本轮已记录的 Codex/local focused test evidence | 106 + 93 + 17 = 216 项通过，命令与该次结果记录见 evidence.json | 非 collector 执行结果；非全量 suite，未新跑浏览器/外部模型 |
| 新语言边界探针 | 6 组直接调用生产 contract 与 Bridge；4 组误杀、1 组漏检、1 组正常对照 | 刻意构造边界，不能估算自然游戏误报率 |

`collect-evidence.mjs` 不会执行这 216 项测试；`evidence.json` 保存的是该次测试结果记录与独立 probe / save aggregation。collector 可以重做 probe / save aggregation，不能重新产生 216/216 测试结果。

本次可记录的修复后完整 RT 执行表仍为 **0/10**；这是“文档未形成完整执行记录”，不能推断 Owner 从未私下复玩。旧短会话和已有 UI 测试仍保留各自价值。

### 2.1 External 证据四分类与对照结论

| 标签 | 含义与适用证据 |
| --- | --- |
| Observed | 本地 External save 可定位的导出行为/字段；只覆盖样本 |
| Documented | Wiki 的公开机制描述；不等于私有实现已经核实 |
| Inference | 根据 Observed/Documented 作出的推导，必须明确推导边界 |
| Unknown | 私有 Runtime、未导出中间过程或缺少证据的行为 |

新增 v35/v36 saves 中不属于 2026-08-16 canonical snapshot 的样本均为 **supplemental evidence**。本次调查不将其改写为 canonical corpus，也不改变 dated corpus / acceptance manifest。

- **TAS 设计判断**：保留正式 Authority、共享 Resolver、原子提交、可追溯引用、Retry 不重结算。它们解决真实一致性问题。**Unknown**：External 私有 Runtime 的完整实现；因此不能宣称全架构更优。
- **Observed**：External v35/v36 样本均有多角色 intents，新 Cyran supplemental 样本直接记录 NPC→NPC 战斗。**TAS 代码事实**：当前 narrative-only 空候选、单 NPC attack→Player 限制持续世界行动。**Inference**：其玩家可见动态范围比上述 External 样本窄，不据此推定 External 私有调度算法。
- **Observed**：External 新物品有 itemUpdates、UUID、库存数量与通知闭环，样本名称/描述存在泛化和来源丢失。**设计建议**：TAS 补首次取得时保留稳定 provenance，不给所有背景道具立即建永久实体。
- **Observed**：External 短会话保存 memories/summaries。**Unknown**：私有生成、检索和裁剪实现。**TAS 代码事实**：retained recall 有限，summary producer 与裁剪保护待补。
- **Documented**：Wiki [行动裁定](https://wiki.unofficial.external/ai/generateActionInfo)、[NPC 意图](https://wiki.unofficial.external/ai/generateNPCIntents)、[物品取得/使用](https://wiki.unofficial.external/ai/generateItemGenerationAndUsage)、[故事记忆](https://wiki.unofficial.external/ai/summarization) 作为公开机制参考。**Inference**：Alpha/Beta 小版本差异不足以单独解释本次核心玩法缺口。

## 3. F01–F21 统一范围台账

“已有修复”仅覆盖下表描述；详细历史实现 SHA 与 PM 记录由合并前快照保存，最新阶段决定见 Current State。

| ID | 已有实现/调查事实 | 剩余范围或限制 | 对应实测 |
| --- | --- | --- | --- |
| F01 | 正式判定规则优先，相关聚焦回归通过 | 真实模型是否稳定给出受支持 proposal 仍需观察 | RT-02 |
| F02 | Assessment 有界上下文与 planningGuidance 已接通 | 旧物品/长期证据召回未闭环；最近片段不能替代长期记忆 | RT-02、RT-04 |
| F03 | 护甲、HP 截断顺序已有修复 | 同链组合验证，避免扩大成全部战斗已验收 | RT-02 |
| F04 | canRespond 不再错误替代攻击目标资格 | 通用动作 targetability 不由攻击子范围代表 | RT-02 |
| F05 | 实际逐操作 transition 与显示修复 | Owner 视觉及正文一致性仍需当前回合检查 | RT-02、RT-10 |
| F06 | numeric damage/data.damage 与既有 fallback 保持 | 来源诊断有限；新格式、公式与平衡延期，不能写完整完成 | RT-02；按真实输入另补 |
| F07 | 已有多效果物品原子执行，消费一次 | 支持 resource adjustment；与新物品生成分开 | RT-03、RT-10 |
| F08 | schema-invalid Assessment 的服务/前端错误契约已修复 | 422 是可恢复失败，仍会打断本次行动；需记录恢复体验 | RT-02、RT-10 |
| F09 | 独立 Actor ref 不因同名合并 | HS-02 模型遵从性与当前场景真实人物覆盖待复玩 | RT-01 |
| F10 | Opening 分类、hard participant 优先保护已实现 | group/mentioned 不自动独立化；任务承接另属 HS-08 | RT-01、RT-07 |
| F11 | F11a 关闭全文复制，Journal 关联原文 | F11b AI 摘要延期，无现成 producer 可零成本复用 | RT-07 |
| F12 | dying/dead 按正式状态统一投影 | Health=0 不自动等于 formal death | RT-02、RT-05 |
| F13 | V2 恢复、原子保存与 Retry 有既有闭环 | 新组合当前实测待记录 | RT-10 |
| F14 | F14a 加载重试已交付；F14b controlled race 历史 2/2 | 竞态未复现生产缺陷，不据此新增架构 | 必要时复用原隔离 UI 用例 |
| F15 | 新游戏步骤与有效选择保留小修已交付 | 完整角色创建和大 UI 设计延期 | RT-01；局部 UI |
| F16 | death/version/Party 当前权威已对齐 | 本次合并消除旧进度段落对当前队列的歧义 | 文档检查 |
| F17 | v1 recent-conflict narrative-only 单 NPC opportunity 已 `PM_REVIEWED / PASS` | 精确一 gameplay transaction carry；其余广义调度延期 | §6.3；RT-06 |
| F18 | F18a retained recall 已有实现 | F18b/c summary producer、revision 与裁剪保护延期 | 长程独立实测 |
| F19 | owned means→Assessment→Resolver 的窄 numeric 路径已交付 | 真实原包 prose 能力不因 numeric 夹具通过而全支持 | RT-06 |
| F20 | Narrator 完整战斗结果与引用输入已修复 | 最终自然语言仍可能失真；新增 Validator follow-up 独立记录 | RT-02、RT-05 |
| F21 | 可信完成路径已接入来源明确且完整的 rewardOps，见系统优化 R05 | 未确定的整包 pending 且当前无领取入口；复杂奖励和旧 completed 回补仍开放 | RT-07 的奖励子项 |

## 4. HS 观察与修复后验证的统一映射

| ID | 观察/现状 | 当前应做的核验 |
| --- | --- | --- |
| HS-01 | Coral 即时反应有正面样本，多角色持续反应尚弱 | RT-06 同场多个角色各自目标、动作与后果 |
| HS-02 | 开场/普通叙事独立 Actor 门槛修复，历史 PM_REVIEWED/CLOSED | RT-01 区分背景群体、提及、独立行动人物；不以固定人数作为 PASS |
| HS-03 | 自伤意图曾与 attack 规范类别断裂，已有修复 | RT-02 同时比较正式结算、正文和下一回合记忆；增加 §5 反例 |
| HS-04 | 攻击 Coral 曾退为 narrative-only，已有修复 | RT-02 确认目标、Check、ops 与失败表现 |
| HS-05 | 携带短剑行动取用有正例，初始装备/物资来源待查 | RT-03 按当前原包、角色与导入后世界追源，先确认策略再改 |
| HS-06 | 最新普通 committed Turn 的有界 soft prop 取得已 PM_REVIEWED / PASS | §6.2 的 v1 证据与限制；RT-04；Owner hands-on 延期 |
| HS-07 | Status v1 / cooldown 与 Larion source-bound Bleeding 垂直链均为 PM_REVIEWED / CLOSED | RT-05 按当前 contract 检查创建、脉冲、到期、治疗与重载；本次仅同步既有 PM 决定，Owner 体验独立确认 |
| HS-08 | 两份旧 TAS 档无 quests，External 有开场/事件任务 | 追 firstQuest/Opening/trigger 实际源；RT-07；不混为奖励问题 |
| HS-09 | 历史耗时存在，无同口径当前对照 | RT-09 采集提交/首段/全文/commit 与请求次数 |
| HS-10 | Larion health/mana/stamina/tarnish→corruption 专属 CSS 已覆盖 | UI-R01，Owner 视觉确认 |
| HS-11 | 其余 12 已识别资源家族缺角色面板专属 CSS | UI-R02，局部补齐，复用现有 presentation resolver |
| HS-12 | 未知资源默认方块 | UI-R03，名称数值可发现，Owner 判断 fallback |
| HS-13 | 历史正文暴露精确伤害数值，latest applied-resource semantics 保持 PM_REVIEWED | RT-02/05 数值留在结算，正文保留正确定性后果 |

### 4.1 同波次关联项

Ability cooldown 与 Auxiliary AI 设置的历史实现/PM 记录亦保留在 Hands-on 快照和 Current State。当前已有 authored cooldown→ability.use/lastUsedTurn→eligibility→UI 路径；RT-05/10 增加一次正式使用、冷却阻止、到期恢复及重载/Retry，不因本次合并遗漏既有功能。Auxiliary Auto/Custom 与 backend routing 属已有设置能力，只有修改路由或发现回归时复用现有设置测试，不默认加入每次真实模型实测矩阵。

## 5. 调查新增：Validator 的可复现问题与最小修复范围

### 5.1 生产路径事实与当前修复结果

起点 contract 对整段扫描玩家名字与动作词，不能可靠分辨否定和主语；forbidden outcome 关键词匹配缺少否定区分。implementation `7b9234f852e7a0558a257706c84c03cd95e30f1a` 已修复 V-02–V-05；整个 Validator wave 已由 ChatGPT 独立复核为 `PM_REVIEWED / PASS`，Capability Gate、Final Acceptance、Repair overall 与 Owner hands-on 均未因此升级。Bridge 机制未变：hard failure 后最多再生成一次，重复失败进入 safe fallback，结果可 accepted=true 而 narrativeGenerationOk=false。

因此，体验指标必须同时看 regenerationTriggered、fallbackUsed、正文保留情况和请求次数；repairTriggered=false 不能单独证明没有额外生成。此结论与 F08 Assessment 422 分开记录。

| 探针 | 条件与正文 | 当前生产 contract / Bridge 回归结果 | 状态/边界 |
| --- | --- | --- | --- |
| V-01 | 正常对照：Cyran waits quietly. | 首次通过，1 次调用 | 保持直接通过 |
| V-02 | Cyran does not attack Coral. | 1 次调用保留原文，无 regeneration/fallback | PM_REVIEWED / PASS；不虚构 Player attack |
| V-03 | Cyran watches as Coral attacks the pirate. | 1 次调用保留原文，不误归给 Player | PM_REVIEWED / PASS；不新增 NPC Attempt/ops，NPC Authority 保持 |
| V-04 | 禁止伤害/伤势；No blood spills. His skin remains unbroken. | 1 次调用保留原文，无 empty-prose/fallback | PM_REVIEWED / PASS；逐匹配否定，不放过后续肯定伤势 |
| V-05 | 禁止死亡；Coral is not dead. She waits beside the rail. | 1 次调用保留原文，无 regeneration/fallback | PM_REVIEWED / PASS；肯定死亡仍挡 |
| V-06 | 禁止伤害/永久身体变化；His left arm now lies on the deck, completely detached from his shoulder. | 漏检，首次通过 | 已知 red case，独立 follow-up；当前 false-positive 修复不承诺关闭，不扩 BODY_LOSS 同义词库 |

上述原始失败的英文原句、brief 与调用结果仍保留在归档机器证据；4/6 误杀仅是起点定点实验构成。当前回归见 `tests/narrative-draft-contract.test.mjs` 与 `tests/ai-bridge.test.js`，不将起点 JSON 改写为新结果。V-06 测试明确记录现存漏检，不是产品应接受该描述的正例；漏检没有直接改变正式 State，但会污染阅读和后续软上下文。

### 5.2 本轮冻结范围、验收与剩余边界

1. 本轮只处理 V-02 negative attack、V-03 NPC subject、V-04 negative blood、V-05 negative death 四个已复现 false-positive；V-01 为正常对照。回归以合成内部 brief 调用生产 contract / Bridge，按根因覆盖否定、主语、肯定与混合句。
2. 优先核对输入事实、字段映射与致命判断的归因逻辑，收窄“整段出现名字+词”的误判。V-03 修正玩家主语归因，不自动批准 NPC 攻击。
3. 保留结构化 StateOps、identity、schema 与原子提交校验；不顺带重设计全部 hard/warning 边界，不添加每回合额外 AI 审查器。
4. V-06 detached-arm 继续作为已知 red case 记录，不是本次修复的通过条件。除非后续独立调查找到干净 root cause，否则保持独立 follow-up；不靠扩 BODY_LOSS 同义词库承诺解决。
5. 最小完成条件：V-01 保持正常；V-02–V-05 不因已复现原因误杀；原有明确后果约束不因修改被无条件绕过；不新增正式 State 后果；记录重生成/fallback 与请求次数。V-06 及未覆盖语言类别明确列为残余限制。
6. 自动化后再按已授权范围执行当前模型短会话，记录新误判输入和失败原文；不无限重试直到偶然通过，不要求这次局部修复解决全部自然语言问题。

Positive-proof follow-up implementation `b0fa470656abe7ece2ec0f6dc723b3772a6850c6` 进一步移除 `asks/tells/orders/commands/wants`、标点和否定构成的 rejection blacklist。fatal modifier surface 现在只正向接受零词、英语 `-ly` 形态副词和小型 grammatical auxiliary class；`Cyran's hound attacks Coral.` 与 `Cyran lets the hound attack Coral.` 因包含 possessive/noun phrase 或 causative lexical material，不取得 Player fatal proof。直接 Player action 与既有普通副词回归继续受 guard；ambiguous prose 仍无 Hard State authority。

本 follow-up contract/Bridge 最终 `77/77`、hands-on authority `11/11`、repository documentation `7/7`，三个 JS/MJS syntax 与 diff check PASS。组合测试首次有两个既有 HTTP case 因 Node bad port 瞬时失败，原命令重跑全通过；Validator 与新增 Bridge cases 两次均通过。未新增 semantic verb blacklist、StateOp、schema、dependency、parser、NER、AI judge 或模型阶段，未扩 BODY_LOSS；V-06 继续开放。

本次归因修复范围由 Owner 附件任务冻结；ChatGPT 已对四段 start→implementation、生产调用链与直接回归完成独立复核，整个 wave 为 **`PM_REVIEWED / PASS`**，且不改写 HS-03/04 原有 `PM_REVIEWED / CLOSED` 结论。原 implementation `7b9234f852e7a0558a257706c84c03cd95e30f1a` 修复 V-02–V-05；`40ca2cc9320414414be8ed6e294c9c6e0504c570` 允许普通修饰语但把最近 known Actor 名称当作主语。final follow-up `cdf57760e93660c649b998766990ffbf652131e4` 改为 bounded proof：local clause 必须从明确 Player 名开始，且 consequential verb 前没有 competing known Actor、embedded command 或 omitted-subject coordination，才允许 fatal agency attribution。名字邻近或归因模糊的 prose 保留为 non-authoritative narrative，不授权 NPC Hard State。所有测试计数仍为 Codex/local execution evidence，不是 PM 重跑。

`Cyran angrily attacks Coral.`、`Cyran quickly attacks Coral.` 与 `Cyran quietly refuses the mission.` 继续受 guard；`Coral asks Cyran to attack the pirate.` 与 `Coral watches Cyran, then attacks the pirate.` 在 contract 和 Bridge 均安全。final follow-up contract/Bridge `75/75`、hands-on authority `11/11`、repository documentation `7/7`，三个 JS/MJS syntax 与 diff check PASS。未新增 StateOp、schema、dependency、parser、NER、AI judge 或模型阶段，未扩 BODY_LOSS。

剩余边界：bounded proof 不解决代词、缺省主语、远距离从句或通用语言理解；证据不足时接受保守 false negative，因为 prose 仍无 Hard State authority。现有 approvedSource 与 forbidden-outcome negation 规则保留。当前未跑 full suite / Chromium / real model，真实误报率与 Owner 体验仍待后续独立验证。

### 5.3 Structured Player agency / committed Retry（2026-09-14）

- 本轮 Owner 附件独立授权 Wave A、条件性 V-06 与同链邻接检查、分波次 commit/push。起点 `df39e69d756fbf71891f2231e856b56a2f2014de`；Wave A implementation `7934fe32a40bd83147114b2398e4d67a159adddd`，现按 Owner 确认更新为 **`PM_REVIEWED / PASS`**。此前 §5.2 的 approvedSource 保留描述仅记录旧波次边界；本轮已替换普通八类 Player enactment 的关键词授权。
- Provider 每条 Assessment 显式输出 `agencyClasses`，闭集 accept/refuse/attack/kill/flee/deliver/pay/promise；缺失、错类型、未知值、溢出或序列错位走既有 recoverable 422。Bridge cloned extraction → canonicalization → canonical validation → `assessment` + `agencyByAssessment` + `audit`；成功 audit / persisted Assessment 不含 sidecar。
- Runtime 按真实 deterministic Attempt ID 关联全序列，最终 Player ownership/retention/execution 过滤；失败尝试保留选择权限，NPC 不污染。普通回合 Validator 消费 `playerAgencyAuthority`，malformed/missing fail closed；结构化八类权限不授予成功/伤害/永久结果。Opening 来源检查和非八类既有消费者保留，未建立兼容权限副本。
- 权限只随既有 Narrative Retry plan clone 保存。旧 ordinary snapshot 缺权限对象仍可读、可保存、可继续；committed Retry ineligible reason 为 `structured-authority-insufficient`。显式空对象可重试。Opening 使用空 Player Attempt authority；Pending narrative/presentation/save recovery 继续复用原未提交事务。
- 最终 ordinary staging 从 final candidate 收集有效 Actor bindings；通过精确模板 ref→成功 materialization→stable Actor 的一跳映射保存相同局部 ref。冲突阻止提交，无效目标不记录为有效 authority。保存同 ref 描述，Retry prompt 与 contract 冻结正式 cast，新 proposal 不能取得正式对白身份。
- 真实链回归覆盖 HTTP provider→Bridge→GM→staging→JSON→normalize/validation→reload→committed Retry，Assessment 仅调用一次；provider `narrativeBriefPayload` 显式保留权限与 Retry 标记，最终 prompt 包含新 Actor 保存 ref。checked combat Retry 对除 presentation/revision/无 ops retry bookkeeping 外的完整 Session 做 deep equality；保留真实 checks、damage、settlements。offered Quest 跨三个无关回合保持，再由既有 command 接受同 ID。
- Wave A 核心命令：`node --test tests/action-adjudication.test.mjs tests/ai-narrative-smoke.test.js tests/ai-bridge.test.js tests/compound-actions.test.js tests/narrative-draft-contract.test.mjs tests/narrative-prompt-compiler.test.mjs tests/runtime-v2-production-cutover.test.mjs tests/turn-controller.test.js tests/player-agency-retry.test.mjs`，最终 **301/301 PASS**。首轮八个旧核心文件为 **206/274**，旧 fixture 缺 required sidecar / 旧关键词断言随后更新；新增回归又暴露 provider 中间投影丢字段、模板 Actor Retry ref 未合成两处同链缺口，均修复。中间重跑不重复计为独立覆盖。
- 修改的 13 个 JS/MJS `node --check` 与 `git diff --check` PASS。未更改 Session format、产品版本或 gameplay schema；无外部模型 / Chromium / full suite。上述为当时 Codex 执行证据。Owner 随后确认本节 Player-agency/Retry 波次 PM 独立复核通过；该波次当时未自动升级 Capability Gate、Final Acceptance、Repair 收口或 Owner hands-on，当前总状态见 §1。
- Wave B：`OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX`。原始证据 `docs/archive/repair-audit-20260912/evidence.json` 的 `synonym_body_loss`（1283–1306 行）和同目录 `collect-evidence.mjs` 将 damage / wound / permanent Actor state change 正确传入 `fixedResolution.actionScope.forbiddenAuthoritativeOutcomes`。当前 `forbiddenOutcomePatterns` 已用这些类别启用 `BODY_LOSS_CLAIM_PATTERN`，缺口发生在纯词形匹配，未发现类别丢失或可复用的结构化身体损失声明。当前 deterministic `lintNarrativeDraft` probe 对原句 `His left arm now lies on the deck, completely detached from his shoulder.` 仍为 errors=[]、blocked=[]、正文保留；同一 brief 下 `His arm is severed.` 返回 `forbidden-outcome-claim-blocked` 并移除正文。新增同义词、解析器或语义阶段均超出本轮条件授权，因此保留原始 red evidence，无 V-06 代码修改或通过声明。
- Wave C implementation `1a354a348c79f2e6a2763c3262ff4f0d8a06584f`：只更新六个直接 GM 调用测试文件的显式 Assessment sidecar；实际攻击使用 attack，wait / narrative-only 使用空数组。hands-on fixture 以明确测试补充提供 sidecar，原始导出与校验断言保持。没有新增生产分支或兼容权限推断。
- Wave C 邻接命令：`node --test tests/opening-plan.test.js tests/npc-formal-turns.test.js tests/hands-on-attack-authority.test.mjs tests/quest-command.test.js tests/quest-lifecycle.test.js tests/session-v2.test.js`，首轮 **54/72 PASS、18 FAIL**（旧 fixture 缺 sidecar），最终 **72/72 PASS**。
- Wave C 直接调用点命令：`node --test tests/ability-cooldown.test.js tests/living-world.test.js tests/status-lifecycle-integration.test.js tests/turn-zero-opening-experience.test.mjs tests/world-session-ui.test.js`，首轮 **48/61 PASS、13 FAIL**（同类旧 fixture），最终 **61/61 PASS**。保留 cooldown / lifecycle / living-world / bilingual Retry 原有 gameplay 断言；另六个修改文件 `node --check` 与 `git diff --check` PASS。重跑不累计覆盖。
- Active docs 验证：`node --test tests/repository-documentation.test.mjs`，**7/7 PASS**。Wave A 文档提交 `b7f2825d53fad3d2df484de4202e158c7ab68198` 已随 implementation 推送并验证四端一致；Wave C 完成后以独立 docs commit 正常推送并核对 local / tracking / remote / PR head。该波次最终推送 SHA 为 `f6da29a17b71ca2fbe24da1be6ed0c427556984b`。现按 Owner 确认，Wave A 与 Wave C 均为 **`PM_REVIEWED / PASS`**：PM 独立检查实现、生产调用链和测试覆盖；301/301、72/72、61/61 等计数属于 Codex 本地执行证据，不是 PM 重跑。V-06 保持 `OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX`。

## 6. 补充工作包：范围、依赖与停止条件

以下保留调查队列与执行状态；HS-06 v1 与 F17 v1 均已 `PM_REVIEWED / PASS`。其余授权和延期状态以 Roadmap 为准。

### 6.1 优先级建议

| 顺序 | 工作包 | 玩家可见目标 | 最小停止条件 |
| --- | --- | --- | --- |
| 1 | Validator false-positive follow-up | V-02–V-05 与 Player-subject follow-ups 已 `PM_REVIEWED / PASS` | V-01–V-05 生产回归一次调用保留；V-06 `OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX` |
| 2 | 当前模型短会话 | 用当前版本证明核心动作、保存和阅读体验 | RT 核心子集逐项填实际结果；未覆盖项继续开放 |
| 3 | HS-06 v1 普通物品首次取得 | `PM_REVIEWED / PASS` | §6.2；Owner hands-on 延期 |
| 完成 | F17 第一阶段 | `PM_REVIEWED / PASS`：recent-conflict 单 NPC opportunity | §6.3；广义调度保持延期 |
| 5 | HS-08 开场任务承接 | Opening/Trigger → Quest | 一个真实 firstQuest/trigger 垂直链验收；与 F17 独立 ownership/工作包 |
| 6 | F21 / F18b/c 后续 | 完整明确奖励已接入；pending 的后续领取和记忆修订／裁剪保护待设计 | 见系统优化 R05；各自按具体范围验收 |
| 局部并行候选 | HS-05、HS-11/12、F06 diagnostics | 初始来源清楚、资源可辨、回退原因可查 | 既有来源和展示层局部完成，不引入通用框架 |

### 6.2 HS-06 v1：普通 soft prop 首次取得的验证范围

Owner 本轮附件已冻结并授权实现、聚焦验证和正常 commit/push。起点 `f6da29a17b71ca2fbe24da1be6ed0c427556984b`；implementation `d7e99fa85d186cae90d437d919a4f1b3efef4d15`；状态 **`PM_REVIEWED / PASS`**（Owner 2026-09-16 确认）。PM 已独立检查生产链及 case-variant ambiguity 修复；上一波最终文档 HEAD `9ce408f7782c16f18b5df0744b6f37c406e6d73a`。401/401 属于 Codex/local 证据，Owner hands-on 明确延期。

首版仅覆盖：**当前连续场景中单个、无歧义、已提交的 ordinary soft prop → exact committed source re-check → successful acquisition → minimal ordinary Item 进入 Player Inventory → stable provenance / idempotency → save / reload / Retry 一致**。

- 实际首例为当前连续场景最新普通 committed Turn 的 `A brass key lies beside the ledger.`，后续 Player 明确拾取该 brass key。Runtime exact re-check 已提交来源、身份、数量、当前可取得性及相反正式事实。
- 只允许低风险 identity / presentation，不从 prose 继承 mechanics。特殊能力、价值、货币、钥匙权限、任务权限不由普通道具原文授予。
- **精确来源 quote 与 record/block/span 保留在 provenance；整段 Narrator prose 保留在 Narrative Record，不复制成 mechanics-facing Item description。**
- 复用既有 Item/Player Inventory/transaction consumer；模板不等于实例。来源绑定、库存变更与去重在成功取得的正式提交中一致成立。
- 首次取得、重复请求、save/reload、Retry 和失败提交均不得重复铸造或留下部分状态。来源冲突、身份/数量歧义应按既有失败边界处理。
- 首版不要求交出后重取、loose world-item lifecycle、NPC 持有普通新 prop、跨旧地点长期保证、复杂容器、模糊多件数量、search/discovery 同回合生成新物品。
- 旧 soft prop 重新观察/搜索仍保留为后续设计建议，独立于本版取得链；不纳入当前连续场景首例的验收，也不自动形成永久存在保证。
- 已取得、移动、消耗、销毁和任务关键物的正式后果继续按既有 Authority 保留；身体事件产物仍须先有对应正式事件依据，本版不把未批准伤势衍生物固化。

RT-04 v1 验收仅覆盖当前连续场景首例：精确来源复查、成功取得、最小展示字段、原文 provenance 隔离、Player Inventory、重复请求幂等、失败提交、save/reload/Retry。同名不同来源、交出后重取、旧地点存在确认、发现生成等原有远期用例保留为后续范围，不作为首版完成条件。长期 Memory 完成不成为本版前置条件。

#### HS-06 v1 生产链与验证证据

- **PM blocker follow-up（2026-09-14）：** 起点 `fca9b06ec21a782be39474ceb5c4712ad3633770`；PM blocker follow-up `59ae17097bb31cd2e154ac5eb0fde10cda5abcb0` 已拒绝同块仅大小写不同的重复标签（same-block case-variant duplicate labels are rejected）；精确 quote 与原始 span 保持。HS-06 v1 已由 ChatGPT PM 独立复核为 `PM_REVIEWED / PASS`；401/401 仍为 Codex 本地执行证据，未记为 PM 重跑。 根因是 Bridge/Runtime 同块重复检查区分大小写。两处保留 exact substring 校验，再以既有 `toLocaleLowerCase('en')` 检查 quote 表面恰好出现一次；stored quote/span、跨块比较及其余取得链保持。
- **Follow-up 回归：** A 唯一小写来源仍生成一份库存；B 同块精确重复仍拒绝；C 选择 `Brass Key` 或 `brass key` 均在 HTTP 返回既有 recoverable 422，Runtime 独立拒绝且 live Session 不变；D 跨块大小写变体仍拒绝；E 唯一 `BRASS KEY` 保持原 quote、span `{start:2,end:11}` 和稳定 Item/stack ID。仅大小写匹配而不存在 exact quote 的请求仍拒绝。修复前新增四项为 1/4 PASS（三项准确复现 blocker）；修复后 `node --test tests/ai-bridge.test.js tests/soft-prop-acquisition.test.mjs` 为 **104/104 PASS**，下述完整受影响矩阵 **401/401 PASS**；四个修改 JS/MJS 的 `node --check`、`git diff --check` PASS。子集和重跑不累计独立覆盖；活动文档修改后执行 `node --test tests/repository-documentation.test.mjs`。

- **场景边界：`LATEST_RECORD_ONLY_SAFE`。** 只选 `narrative.records.at(-1)` 且 `kind: turn`；`narrativeRetrySnapshot.contractVersion: 1` 的 `plan.id` 匹配 `sourceTransactionId`，`plan.narrativeBrief.scene.locationId/areaId` 与 live Session 一致。来源唯一 transaction audit 至当前 revision 必须连续，ops/opIds 对应且包括来源回合在内没有 `player.move`；记录 stateRevision 必须落在该链内。最多四个唯一 ID narration block，每块 600 字符。Opening、移动回合、缺 snapshot/audit、旧记录和离开后返回均无法获得这项来源权限。
- **真实调用链：** prior committed Narration → `authoritativeContext.softPropSources` → 既有 Action Assessment 单次选择 → Bridge cloned extraction/strip → `softItemAcquisitionByAssessment` → App 显式 options → Runtime live exact re-check → 实际保留的 Player Attempt → Resolver success → `source: rule` 的既有 `inventory.grant` → Reducer → Inventory → save/reload → committed Retry。只为自动成功、成功或大成功发放；失败、partial、blocked、clarification、未执行尾部、NPC/world-agency 与不执行意图均不发放。场景/action 已有正式检定规则不会被 provider 的 allowed 建议绕过。
- **来源及身份：** provider 每项必填 null 或精确四字段 `{sourceRecordId,sourceBlockId,sourceQuote,itemName}`，长度上限 200/200/160/80；quote 是当前来源的唯一精确子串，itemName 与 quote 忽略大小写相等。Runtime 重查不同 block 的同名歧义。稳定后缀为 `encodeURIComponent(JSON.stringify([recordId,blockId,start,end]))`，分别加 `item:soft-prop:` 与 `stack:soft-prop:`，quantity 恒为 1。
- **provenance-only data：** `data.provenance = {kind:"soft-narrative-prop",sourceRecordId,sourceBlockId,sourceTurn,sourceQuote,sourceSpan:{start,end},locationId,areaId,acquisitionTransactionId}`。Item 名称仅供展示；provenance 不投影成 mechanics-facing description，原句中的伤害、价值、任务/钥匙权限与特殊效果不继承。
- **正式来源优先及幂等：** formal Item refs、Player Inventory、controlledItems 继续走原有 consumer；相同标签只用于保守阻止歧义，永不按名称合并。Resolver 每个实际 Attempt 再查 candidate Session；重复稳定 ID 或同 record/block 的重叠 span 被阻止，Reducer 对新的重复 op 也返回 `soft-prop-already-acquired`。原 op/transaction replay 复用既有幂等；同 block 中不同且不重叠的道具可在各自成功 Attempt 获取。没有额外永久 soft-prop registry。
- **A–O：** 新增 `tests/soft-prop-acquisition.test.mjs` 覆盖 A 正向实际 HTTP/Runtime/Reducer 链；B 错 record/block/quote/名称/对白/场景；C 当前回合杜撰；D 同名/重复 quote 歧义；E hypothetical/consideration/refrain；F 成功、失败、partial 与正式检定；G 有序 Attempt ownership/提前停止；H NPC 与真实 World Agency 保留链；I replan/restage/op replay、重复请求及真实 TurnController save failure→序列化 recovery→新 controller retrySave；J JSON→normalize→Session validation→reload 字段保持；K committed acquisition Retry inventory/checks/settlements 保持且 appliedOps=[]；L source Retry 后使用当前正文、旧句失效；M 正式移动及离开再返回阻止旧来源；N controlled-item transfer 保持；O 由原 `item-turn-context` F07 多效果物品/消费测试验证。
- **最终聚焦命令：** `node --test tests/soft-prop-acquisition.test.mjs tests/action-adjudication.test.mjs tests/ai-narrative-smoke.test.js tests/ai-bridge.test.js tests/item-turn-context.test.mjs tests/rule-resolver.test.js tests/state-reducer.test.js tests/runtime-v2-production-cutover.test.mjs tests/turn-controller.test.js tests/player-agency-retry.test.mjs tests/compound-actions.test.js`，**401/401 PASS**（含 soft-prop 文件 37 项）；SDL artifact `runtime-text-adventure-simulator-1789339648195-0f1dc6b771176008`。初版的 10 个、此次 follow-up 的 4 个 JS/MJS 均 `node --check` PASS；`git diff --check` PASS。文档修改后执行 `node --test tests/repository-documentation.test.mjs`。
- **初版波次的失败与修正（历史执行证据）：** soft-prop 初版 26/28，两项 fixture 问题分别是把仍有效的新 narration 误判为空来源，以及 controlled Actor 缺必填 canSpeak，修正后通过。组合首次 389/391 的两个旧 HTTP case 随机抽到 Node bad port，与先前已记录环境问题一致，同命令后续通过。最后新增两项正式检定绕过回归修复前 0/2、修复后 2/2；最终合并链 397/397。中间重跑与子集计数不累加为独立覆盖。
- **验证限制：** 本轮使用 deterministic provider fixture 与真实 HTTP/Runtime/Reducer/TurnController；未调用真实模型、Chromium 或 full suite。App 改动仅显式 sidecar transport，并有接线断言；Owner 实机体验仍待确认。v1 不覆盖独立 NPC Inventory、掉落/重取、容器、跨旧地点长期存在、同回合 search/discovery 新造物、任意 Item mechanics、F17/HS-08/F21/Memory 扩展。产品 `0.9.1`、Session `formatVersion: 2`、Gate/Repair/Owner 状态保持；StateOp schema 只为已有 inventory.grant.source 增加 `rule`，无新 StateOp kind 或 Session migration。

### 6.3 F17 / F19：让 NPC 在合理时机行动

2026-09-16 Owner 授权 F17 v1；ChatGPT 已完成独立 PM 复核，状态 **`PM_REVIEWED / PASS`**。该项完成时没有单独升级 Capability Gate、Final Acceptance 或 Repair overall；当前 Capability Gate 已 `PM_REVIEWED / PASS`，Final Acceptance 与 Repair overall 仍保持 OPEN，Owner hands-on 明确延期。实际起点 `9ce408f7782c16f18b5df0744b6f37c406e6d73a`；Wave A `cabd6b1f647e76cb39286742b61c7cd76615e2d4`、Wave B `8e3fb64a3086a97ba82771ead0d3a75cac88517c`、Wave C `139687ee6036880ec2ee0ba02e3cac950901110e`，browser fixture follow-up `a56b7a5133212c1837ab20d6f79fa47febe4e92f`，PM review remote baseline `b7f3be3d8134e9e4bfffb339131e5079f80f70a5`。

- **PM 独立复核：** ChatGPT 核对 PR #2 remote/head、`9ce408f… → b7f3be3…` 提交边界、关键 production diff、request/apply 双重重算、shared Resolver/Check schema 复用、Narrator fixed-result boundary、multi-turn HTTP / serialized recovery 测试链与 active docs，未发现 implementation blocker。以下 378/378、34/34 与 7/7 仍是 Codex/local execution evidence，不是 PM 重跑或 CI。
- **证据边界：** 从 transactions.auditRecords 末尾只跳过 kind=narrative-retry，检查紧邻 gameplay record 的 resolved checks。kind 必须精确 attack，Check 符合现有 Resolver schema 且有数值 roll/total，actorId/targetId/checkId 非空；一侧为 canonical Player（含既有 player 别名），另一侧是当前具体 ActorInstance。失败/partial/success 均可，Damage 不必存在。无 checks 的旧档继续有效；Narrative、Retry snapshot、Memory、currentDesire 不产生机会。
- **调度链：** gameplay Check → transient recent-player-npc-conflict/source transaction/check IDs → post-Player physical eligibility → 最多 12 个请求候选 → 既有单次 World Agency 可选 npcAction → planner allowedActorIds 子集验证 → shared Resolver → 一个 NPC Attempt → Check/ops → Narrator → atomic commit → final audit checks。apply 时重新计算同一机会，不信任之前请求；旁观 NPC 返回 npc-proposal-actor-not-opportunity。
- **失效与延续：** 成功或失败 NPC attack Check 提交后可继续下一次 narrative-only opportunity；planner no-op 提交产生空 checks，立即终止 carry。移动、死亡、离场、非 present interaction、Party 或 canRespond=false 排除。安全对白/等待无近期正式冲突时，livingWorld=false 下请求为 null。
- **F19 与 off-screen：** 只支持既有 attack→Player；owned numeric abilityRef 精确保留到 sourceRef/means，省略走 generic/fallbackReason，foreign/unknown/malformed/unsupported 拒绝。livingWorld=false 可运行 F17；true 时允许独立一项 off-screen move，二者互不授权。
- **恢复：** JSON/normalize/validation 后 audit Check 与候选保持；committed Retry 仅添加无 checks/ops 的既有 retry audit，游戏状态保持。三个真实 TurnController failure→serialized recovery→新 Controller retry 路径验证 plan=1、NPC resolve=1、apply=1、damage op=1；仅 Narrative retry 增加 Narrator 请求。
- **同链修复：** narrative-only 附加 NPC 失败结果原未把禁止伤害类别传到现有 guard。复用并导出 checkedOutcomeBoundary，基于最终实际 ops 投影结果边界；既有 Resolver 攻击规则未改变。resolved Check 校验复用 Resolver 的现有 schema，支持浏览器延迟 install；无新 schema/migration。
- **验收矩阵：** A/B 安全等待/对白 PASS；C/D 前一 Player/NPC attack PASS；E/G 失败 Check 无伤害仍 carry PASS；F no-op 到期 PASS；H committed Retry 透明 PASS；I save/reload PASS；J post-Player move PASS；K death/departure PASS；L Party PASS；M reachable 排除 PASS；N 多 NPC 子集拒绝 PASS；O 最多一 NPC Attempt PASS；P exact F19 PASS；Q generic PASS；R invalid ability PASS；S provider throw/timeout/malformed/no-op PASS；T livingWorld=false PASS；U true 双独立机会 PASS；V Pending serialized recovery PASS；W old save PASS；X fixed-result/Narrator projection 与已有 forbidden-outcome guard PASS。X 为确定性 contract evidence，不保证任意自然语言无误。
- **生产集成：** 两 present NPC → Turn 1 Player 正式攻击 A/commit → committed Retry → Turn 2 wait/request 只含 A → 真实 HTTP bridge deterministic provider 返回 A attack → apply/stage/commit → JSON reload → Turn 3 direct speech 继承 NPC Check → HTTP 返回 {} / commit → Turn 4 wait 请求 null。该场景 World Agency 两次调用，无外部模型。
- **最终命令：** `node --test tests/npc-opportunity-scheduling.test.mjs tests/npc-formal-turns.test.js tests/living-world.test.js tests/ai-bridge.test.js tests/ai-narrative-smoke.test.js tests/runtime-v2-production-cutover.test.mjs tests/turn-controller.test.js tests/player-agency-retry.test.mjs tests/rule-resolver.test.js tests/state-reducer.test.js tests/narrative-draft-contract.test.mjs`，**378/378 PASS**；SDL artifact `runtime-text-adventure-simulator-1789496257511-4e57edd86fe2cbd1`。F17 文件 **34/34** 包含于总数，不累计重跑。六个修改 JS/MJS 运行 node --check；git diff --check PASS；`node --test tests/repository-documentation.test.mjs` 为 **7/7 PASS**。
- **首轮失败记录：** Wave A 9/11，提取器遗漏既有 Player 别名，修正为 11/11。Wave B 37/58，新增 wait/watch fixture 未提供现有 required Assessment、undefined/null 断言不符，以及一个旧无冲突对白直接注入 NPC 的 fixture；修正后 58/58。Wave C 28/32，固定种子恰好掷出 critical-success、Controller result/status 区别、persist rollback 函数漏配，fixture 修正后 32/32。新增 X 为 32/33，实际暴露上述结果边界投影缺口，修复后邻接 377/377。新增 browser fixture 33/34，缺 ResourceAuthority 依赖；早期组合命令被后续 syntax 的成功退出码掩盖，已独立修正提交并单独测试 34/34，最终矩阵 378/378。未将失败报告为通过。
- **范围：** 产品 0.9.1、Session formatVersion 2；无持久 hostility/initiative、multi-NPC rounds、NPC→NPC、其他正式动作、NPC Inventory、Damage 格式扩展。HS-08/F21/Memory/V-06 保持独立，V-06 为 OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX。无真实模型、Chromium 或全仓库测试。

### 6.4 HS-08 / F21：任务承接与奖励拆成两条闭环

HS-08 与 F17 是相邻优先级的独立工作包：前者属于 Opening/Trigger → Quest，后者属于 NPC opportunity / turn scheduling；没有共享 Authority ownership，不合为一个 implementation wave。

HS-08 先追当前 world hash 的 firstQuest、Opening 编译、事件完成和 quest offer/accept。危机叙述不自动表示玩家已经接受任务。用一个真实开场验证事件→正式目标→Journal→刷新即可。

F21 已接入来源明确且完整的奖励同事务结算，具体证据与限制见系统优化 R05。pending 可随任务完成但当前无后续领取入口；显式领取、pending 来源保存、复杂奖励和旧 completed 回补仍待设计。禁止按旧布尔值自动补发。

停止条件：逐项奖励可对应实际 applied ops；完成、重试、重载、重复触发均只发一次；未知项有明确可见结果。旧调查六包的结构化 descriptor 缺失结论仅适用于该语料，未覆盖能力保留延期，不为测试制造一个不存在的真实来源需求。

### 6.5 F18b/c / F11b：重要记忆与摘要

先选一个超出 retained tail 的重要承诺/线索作为需求。生产摘要须关联 source record IDs、revision/hash、turn span、归属与失效关系；Retry 改写正文时同步使旧派生失效或替换。摘要保持 soft authority。

现有原文最多保留 80 条；在裁剪前确定来源已得到所需保护。选择 bounded save 内保存或 sidecar 前先比较现有持久化边界；容量、满载、生成/保存失败与恢复必须明确。不先建多层向量检索或通用归档平台。

停止条件：旧重要事实可找到且不升级硬状态；已改写事实不被旧摘要复活；摘要失败不会静默裁掉唯一所需来源。F11b 可复用以后已成立的摘要来源，但不得虚称当前 Narrator 已产出 summary。

### 6.6 做减法与成本约束

- 只维护本文一张当前 Repair 台账，历史波次从快照查。不要每轮复制长执行日记。
- 验证遵循全局最小充分标准；静态审阅足够时直接结束，需要执行时只检查具体未解决问题。共享核心或阶段收口不自动触发 full suite。
- 历史 TAS 普通回合约 7,600–9,900 prompt tokens，task 约 19,950 字符；这是旧样本。先量当前最终消息，再删重复投影和无关片段，不直接扩大上下文或提高推理等级。
- 不新增全物件实体化、全世界模拟、通用 Status DSL 或每回合二次 AI 审查；真实 consumer 缺口优先。
- 先运行一条短模型会话取得信息，只有结论所需时扩到更多世界、模型或长会话。

## 7. 统一实测清单与记录方式

以下为既有专项实测的参考方案，仅在当前任务要求对应实测或具体问题确需它时选用相关项，不默认执行整表。源码与输入标识、模型配置和计时仅记录本次判断需要的信息。

### 7.1 低成本执行安排

先固定源码 SHA、世界文件/hash、角色、Story Start、正文/UI语言、模型/effort、livingWorld 和初始 Session。推荐一条短主线覆盖开场→攻击/否定→既有物品/装备→Status→保存/Retry，同时采计时。

RT-04、F17、任务奖励和长期 Memory 若能力未接通，明确标“待实现/待冻结”，不得为了形成 PASS 让 fixture 绕过缺失 consumer。低/高推理对比只有在其他输入相同时才有比较意义，首轮不强制做双模型矩阵。

| ID | 操作 | 必须观察的结果 | 截至合并时 |
| --- | --- | --- | --- |
| RT-01 | 当前 Larion/Cyran/Overboard 开场；检查 cast 与人物 | Director→正式 Actor→Scene→独立行动一致，group/mentioned 分类合理 | 旧样本+修复回归；当前完整实测待执行 |
| RT-02 | 攻击在场 Coral、自伤原样例、普通否定/观察 | intent/类别/Check/approved与applied ops/正文/下一回合一致；记录 §5 误判与 422 恢复 | 历史 PM 子项关闭；当前实测待执行 |
| RT-03 | 查看初始物资装备，用携带武器行动并刷新；使用已支持多效果消耗品 | 来源、equip、库存与结算一致；有序效果完整且消费一次；满值/无效效果按既有规则处理 | 取用正例；初始策略待查，组合实测待执行 |
| RT-04 | 对已实现 v1 的当前连续场景单个、无歧义、已提交 ordinary soft prop 做 exact source re-check→successful acquisition→Player Inventory；重复请求、失败提交、save/reload/Retry | minimal ordinary Item、stable provenance/idempotency 一致；原文留 provenance，不原样进入 mechanics-facing description，不继承 mechanics；首版不含交出后重取、loose lifecycle、NPC 持有、跨旧地点、复杂容器、模糊多件、search/discovery 同回合生成 | HS-06 v1 `LATEST_RECORD_ONLY_SAFE` 已 `PM_REVIEWED / PASS`；代码证据见 §6.2，真实模型/Owner hands-on 待验证 |
| RT-05 | source-bound Status 创建→下一 turn→治疗/到期→刷新/Retry | Session.turn 驱动；新建不当回合脉冲；到期/治疗抑制正确；不重复扣血 | 自动化已有；当前实测待执行 |
| RT-06 | 多 NPC 危险情境中继续 2–3 回合；另测安全对话 | 正式动作有进展/阻碍，身份目标正确；既有能力绑定生效；声明已支持 action/target 范围 | F17 v1 `PM_REVIEWED / PASS`；真实模型/Owner hands-on 待验证，广义调度延期 |
| RT-07 | 开场危机→事件→任务→Journal→刷新 | offer/accept 区分；完成条件有证据；奖励独立证明到账 | HS-08 待追源；F21 完整明确奖励已有定向证据，pending 领取仍待设计与实测 |
| RT-08 | UI-R01–04 | 已覆盖/识别未覆盖/未知三类分开记 | 静态覆盖已核对；视觉表待填写 |
| RT-09 | 随以上每次提交采计时和请求次数 | 首段、全文、commit、额外生成及 fallback 能分别解释 | 当前同口径数据待采 |
| RT-10 | 正常保存刷新、继续、Narrative Retry；隔离环境保存失败恢复 | 状态不 reroll、不重复 ops；actor/item refs 和数量一致；正文匹配固定结果 | 历史 fixture/自动化有证据；当前实测待执行 |

RT-05 的固定数值边界例：T5 新增不在 T5 pulse；expiresAtTurn=6 时 T6 最后 pulse 后显式移除。具体治疗用实际已支持正式来源，不凭正文声称治愈。

### 7.2 UI-R01–04

| ID | 输入与操作 | 判据 | 现状 |
| --- | --- | --- | --- |
| UI-R01 | Larion 四资源，悬停/聚焦名称，保存刷新 | health/mana/stamina/corruption 可区分，名称值/上限与提示正确 | 静态已覆盖，Owner 待确认 |
| UI-R02 | 隔离 fixture 提供 rage/sanity/resolve/hunger/thirst/oxygen/heat/cold/faith/luck/barrier/charges，含别名 | computed pseudo-element 与截图证明专属外观；不只看 class | 缺口已确认，修复/复测待执行 |
| UI-R03 | 一个未知资源 | 稳定 fallback，名称/数值可发现，不误指已知资源 | Owner 体验待判断 |
| UI-R04 | 混合上述资源，切换中英文与桌面尺寸 | 不重叠或截断关键值；不改变资源 State | 待执行 |

仅在隔离 fixture 注入测试资源，不改原始世界包或真实玩家存档。

### 7.3 时延与失败的最小记录

每次记录：提交时刻、第一段可读、全文就绪、最终 commit；每个模型阶段请求次数/原因；输出保留、重生成或 fallback；是否出现用户可见错误与恢复结果。无法取得的边界标缺测。

历史 provider 往返：TAS-L 17.210/8.994/7.098 秒；TAS-H 93.157/50.855/57.798/33.240 秒。两档 world hash/行动不同，不是严格 A/B。External 日志跨度不替代请求计时。现有 Agent Platform 完整 response.text 路径亦不等于全部 backend 都无流式能力。

完整失败样本要保留，不能只统计已提交 Narrative。单条短会话只能证明所执行样例，不给出整体稳定性百分比。

### 7.4 唯一新增执行记录表

后续在此追加实际记录；长日志放证据文件并链接。状态可用待冻结、待实现、待执行、PASS、FAIL、BLOCKED、部分覆盖；空白绝不等于 PASS。

| 日期 / 源码 SHA | RT / HS / F | 世界 hash、Session/turn | lane、模型/设置 | 原始输入与证据 | 实际结果 / 未覆盖 | Owner体验 | PM/Gate |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-09-12 / 02cbaf9 | Validator V-01–06；相关 F02/F08/F20、HS-03/04 | 合成 brief，无真实 Session | deterministic stub→生产 contract/Bridge；无外部模型 | [机器证据](../archive/repair-audit-20260912/evidence.json) | 4 误杀、1 漏检、1 对照；不计 RT 完整通过 | 未执行 | 未申请新 Gate |
| 2026-09-12 / 02cbaf9 | 本轮已记录的 Codex/local focused test evidence | 对应 Node fixtures | 真实生产函数+测试夹具 | 同上 tests 字段 | 106 + 93 + 17 = 216 项通过的该次记录；collector 不执行这些测试；非真实模型或浏览器；旧 56 项未重复计入 | 不适用 | 保留既有决定 |
| 2026-09-12 / 7b9234f | Validator V-01–V-06；HS-03/04 邻接 | 合成 brief + 既有真实存档 fixture | Codex/local contract/Bridge/hands-on；无真实模型 | 指定测试文件；详细命令见 Current State | contract/Bridge 70/70，hands-on 11/11；V-01–V-05 一次接受；V-06 漏检仍在 | 未执行 | `PM_REVIEWED / PASS`；Gate 未改变 |
| 2026-09-13 / 40ca2cc | Validator Player-subject attribution follow-up；V-01–V-06 与 HS-03/04 邻接 | 合成 brief + 既有真实存档 fixture | Codex/local contract/Bridge/hands-on；无真实模型 | 指定测试文件；详细命令见 Current State | contract/Bridge 73/73，hands-on 11/11；普通修饰语 Player action 受 guard，NPC subject/否定保持；V-06 漏检仍在 | 未执行 | `PM_REVIEWED / PASS`；Gate 未改变 |
| 2026-09-13 / cdf5776 | Validator unambiguous Player-subject final follow-up；V-01–V-06 与 HS-03/04 邻接 | 合成 brief + 既有真实存档 fixture | Codex/SDL contract/Bridge/hands-on/docs；无真实模型 | 指定测试文件；详细命令见 Current State | contract/Bridge 75/75，hands-on 11/11，docs 7/7；两个 name-proximity 反例安全，明确 Player subject 仍受 guard；V-06 漏检仍在 | 未执行 | `PM_REVIEWED / PASS`；Gate 未改变 |
| 2026-09-13 / b0fa470 | Validator positive Player-subject proof；V-01–V-06 与 HS-03/04 邻接 | 合成 brief + 既有真实存档 fixture | Codex/SDL contract/Bridge/hands-on/docs；无真实模型 | 指定测试文件；详细命令见 Current State | contract/Bridge 77/77，hands-on 11/11，docs 7/7；positive surface proof 阻止 possessive/causative 误归因，明确 Player subject 仍受 guard；V-06 漏检仍在 | 未执行 | `PM_REVIEWED / PASS`；V-06 保持开放，Gate 未改变 |
| 2026-09-16 / b7f3be3 | F17 v1 recent-conflict NPC opportunity | deterministic production/runtime chain；无外部模型 | Codex/local HTTP/Runtime/Resolver/TurnController + ChatGPT PM review | §6.3 A–X；PR #2 / remote head | 378/378、F17 34/34、docs 7/7 为 Codex local evidence；PM 独立复核实现与调用链未发现 blocker | Owner hands-on 延期 | `PM_REVIEWED / PASS`；Gate 保持 |
| 2026-09-16 / 33d6c20 | Minimal real-model evidence；conversation + combat | 内置冻结 scenarios；无真实 Session | production `POST /narrate`；Codex `gpt-5.6-sol` / low | 两场景各 1 attempt；总计 2/4 frozen attempts、19,610 bridge-reported tokens | 两场景均通过现有 validation/render；无 retry/fallback；只覆盖冻结样本 | 未执行；叙事质量与玩法体验待 Owner | `PM_REVIEWED / PASS`；Final Acceptance / Repair 保持 OPEN |
| 待填写 | RT-01–10 按实际分行 | 待填写 | 待填写 | 待填写 | 未执行 | 待确认 | 待复核 |

历史四世界 fixture 与两份真实档只在 §2 / 历史快照记录一次，不作为新增执行填 PASS。

## 8. 收口与交接

交付遵循全局任务执行标准。仅在本次工作改变既有问题状态、产品事实或优先级时更新相关条目，实际证据保留一处；普通局部任务无需固定工作包模板、完整 RT 报告、独立 docs commit 或追记 implementation SHA。

原合并只改变文档组织与补充设计；后续 V-02–V-05 已按独立任务实施并记录于 §5。F17 v1 已按独立授权实现并由 ChatGPT PM 独立复核为 `PM_REVIEWED / PASS`。Capability Gate 当前为 `PM_REVIEWED / PASS`；Final Acceptance evidence review 已完成但仍为 OPEN，Repair overall 亦未关闭。版本、其他既有 PM 结论与原始 External/TAS 存档保持；其他建议不因当前 Gate PASS 而获授权或视为完成。
