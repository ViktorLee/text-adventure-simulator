# 1 TAS Quest Runtime 只读考古审计
> Historical repository evidence from the 2026-08-16 audit. This record is not current product authority, a task queue, or implementation guidance.


本审计保留代码、测试和 Git 历史证据，并明确标注推断与未知。

## 1. Baseline

| 项目 | 结果 |
|---|---|
| Branch | `refactor/task-03-session-v2` |
| HEAD | `d1f34ff0e0ae5c5fd64c891c64bbac7c50cfa90d` |
| Remote HEAD | 与本地 HEAD 相同 |
| Worktree | clean；`git status --short`、普通 diff、staged diff 均为空 |
| 审计范围 | 当前 Runtime v2、Schema、Importer、WorldIR、GM/UI、测试、External 参考、Git 历史、3 个已跟踪 world sample |
| 用户数据 | 未读取或修改 `worlds/`、`saves/`、`sessions/` |
| 测试 | 聚焦 Quest/Reducer/Settlement/Story Start/UI/Migration/WorldIR/Importer/Trigger/Turn 测试：114 passed，0 failed |
| 修改行为 | 未改文件、未 commit、未 push |

## 2. 玩家视角结论

TAS 当前保留了一个可用的 Quest 基础层，并有一条有限的 Story Start 初始任务提案路径。

完整的“任务出现 → 接受 → 普通行动推进 → 完成 → 奖励 → 影响 Event/Narrator”循环当前没有接通。

可以这样描述当前状态：

- World import、WorldIR、Session、StateOps、Reducer、Save/Restore 都还活着。
- Story Start 中能解析为结构化 Quest template 的内容可以生成 `quest.create`，状态为 `offered`。
- `executeQuestCommand` 已实现 accept/decline/progress/complete/fail，但全仓没有发现 app 或 GM 的真实调用点。
- UI 能读取 Session 中的 Quest，但没有接受任务或推进任务的正式命令入口。
- Imported External Trigger、QuestTrigger、NarrativeEvent 被保存为数据，当前执行链不会消费它们。
- 普通回合没有定位到稳定的 Quest producer；Reducer 通路存在，生产者缺失。

因此，Quest 属于“数据与权威写入基础设施仍在，普通运行能力大面积断链”的状态。

## 3. Current Quest Capability Map

| Layer | Current status | Evidence | Historical role |
|---|---|---|---|
| World import | ACTIVE（数据保存）/ PARTIAL（语义执行） | Importer 将 `quests`、`questTriggers`、`triggers`、`narrativeEvents` 全部归一化，并保留原始 payload、references、provenance；同时明确标注 External scripts 不直接执行。[import-external-world.mjs](<../../scripts/import-external-world.mjs:20>) [import-external-world.mjs](<../../scripts/import-external-world.mjs:425>) | 内容源与 provenance 证据 |
| WorldIR | ACTIVE/PARTIAL | `startingQuests` 与 `firstQuest` 会进入候选解析；只有精确匹配 `source.quests` 的值才变成 `initialQuestTemplateIds`。[world-ir-compiler.mjs](<../../scripts/refactor/world-ir-compiler.mjs:217>) WorldIR 有 `entities`、`storyStarts`、`quests`，没有独立的 Trigger/Event runtime model。[world-ir-compiler.mjs](<../../scripts/refactor/world-ir-compiler.mjs:350>) | Quest template 与开场 source 证据 |
| Session | ACTIVE | Session v2 持有 Quest 实例，包含 `offered/active/completed/failed/declined/abandoned`、steps、`currentStepId`、`rewardApplied`。[session-v2.schema.json](<../../schemas/runtime-v2/session-v2.schema.json:733>) | 持久化状态证据 |
| StateOps | ACTIVE | 当前真实 Quest kinds 是 `quest.create`、`quest.update`，带 `source`、`reason`、`evidenceRefs`、Quest 内容和 ID 约束。[state-op.schema.json](<../../schemas/runtime-v2/state-op.schema.json:629>) | Quest 写入路径证据 |
| Reducer | ACTIVE | 支持 create、状态迁移、step 完成、无效迁移拒绝、批量原子应用、transaction/op 幂等、audit record；完成时设置 `rewardApplied`。[state-reducer.js](<../../src/runtime/state-reducer.js:225>) [state-reducer.js](<../../src/runtime/state-reducer.js:373>) | Reducer 写入路径证据 |
| Story Start producer | ACTIVE（窄路径） | Story Start compiler 校验 Quest template 后产生 `quest.create`，初始状态为 offered。[story-start-compiler.js](<../../src/runtime/story-start-compiler.js:297>) [story-start-compiler.js](<../../src/runtime/story-start-compiler.js:321>) | 开场 offer 路径证据 |
| 普通回合 producer | PARTIAL/UNKNOWN | `rule-resolver` 能批准 Quest ops，GM stage 也能交给 Reducer；没有发现普通 planner、Trigger dispatcher 或行动评估器实际生成 Quest progress/complete 的调用点。[rule-resolver.js](<../../src/runtime/rule-resolver.js:1189>) | 现有通道存在，生产逻辑缺口 |
| Quest lifecycle command | UNCALLED | `quest-lifecycle.js` 已实现 accept、decline、progress、complete、fail，并带 transaction/command 幂等保护；全仓调用点只在模块和测试中。[quest-lifecycle.js](<../../src/runtime/quest-lifecycle.js:109>) | 调用链与契约证据 |
| Settlement | ACTIVE（通用）/ PARTIAL（Quest 生命周期） | Settlement projector 读取 Reducer 的实际 `appliedOps`；可以投影 `quest.create/update`。Lifecycle 自己生成的 `quest-completed` 等 settlement 尚未接入现行 app/GM command path。[settlement-projector.js](<../../src/runtime/settlement-projector.js:241>) | 通用投影路径证据 |
| Context / Narrator | PARTIAL | `context-builder` 没有稳定的结构化 active Quest 字段；UI 有 active-step guidance pressure，但这不能替代 Narrator context。[context-builder.js](<../../src/runtime/context-builder.js:213>) | 结构化 projection 缺口 |
| UI / Journal | ACTIVE（读）/ MISSING（写） | UI selector 直接读取 `session.quests`；active objective 只选择 `status === active`。Journal 没有发现 accept/progress command consumer。[ui-selectors.js](<../../src/runtime/ui-selectors.js:121>) | 读取路径证据 |
| Save / Restore | ACTIVE | Session v2 保存 Quest、narrative records、settlements、transactions；现行 app turn 有 persist/apply/restore 边界。[session-runtime.js](<../../src/session-runtime.js:1034>) | 持久化路径证据 |
| Trigger / Event | Story Start ACTIVE；Imported semantics INACTIVE | 当前 Trigger runtime 只创建 Runtime-owned Story Start scene event；它不读取 imported trigger/narrative-event payload。[trigger-runtime.js](<../../src/runtime/trigger-runtime.js:35>) | 执行链缺口 |

另一个重要契约漂移：

- `TASK_GENERATION_SPEC` 描述过 `candidate → offered → accepted → active → readyToReport → closed`。
- 当前 Session schema 使用 `offered → active → completed/failed/declined/abandoned`。
- 旧 fixture 使用过 `closed`。
- 兼容映射或正式 migration 在本审计中仍未确定。

## 4. Historical Timeline

| Commit | 发生了什么 |
|---|---|
| `a671eeb` | 旧 demo 的 multi-turn playable story flow；固定 action pool、`activeQuest`、直接调用 demo Quest progression。 |
| `e08b07a` | 增加 turn settlement/dialogue stage，仍属于演示 UI 队列。 |
| `13c0eae2eabb17f64d66cbc6629863f6254a255c` | `refactor: settle quest updates at turn end`。把 Quest discovery/update 推迟到 beat queue 收束后，使用 `pendingRoundQuestEvent`、`queueQuestEvent`、`finishCommittedRound` 等 app-local 机制。 |
| `fed0062` | 五回合故事/UI 重写，仍是预写 demo action 和奖励。 |
| `642379c` | 引入 StateOp、Reducer、Settlement projector，建立当前权威写入基础。 |
| `839ea9b` | 引入当前 `quest-lifecycle.js` 和测试，Quest command 开始具备原子 Reducer 路径。 |
| `4889739` | 删除 `tests/fixtures/demo-world.js`、demo tests、旧 demo release/UI 残留。旧 producer/consumer 链在这里断开。 |
| 当前 HEAD | 包含 schema、Reducer、Story Start compiler、lifecycle library、UI projection，但尚未把普通 Quest command 接回 GM/app。 |

真正的断点不是 Quest 数据被全部删除，而是：

1. Authority 从 fixture 直接 mutation 转向 StateOp/Reducer；
2. 旧 demo 的 action producer、planTurn、commitTurn、UI consumer 被删除；
3. 新的 `quest-lifecycle` 随后存在，但没有 app/GM consumer；
4. Imported Trigger/Event 又被设计为保存但禁用。

所以当前是“旧 producer 已拆，新 producer 尚未接入”。

## 5. Old Runtime Reconstruction

旧完整管线：

```text
玩家自然语言输入
  → findCustomAction 的 substring / 字符重叠启发式
  → 固定 action.build
  → 预写 beats / ops / settlements
  → planTurn draft
  → validateTurnDraft
  → commitTurn clone + direct mutation + history 去重
  → app 渲染 narrative / settlement / objective
```

旧机制中的玩家体验：

| 问题 | 结论 |
|---|---|
| 任务如何出现 | 已确认：自由开场先没有 Quest；调查旧窑等固定 action 后出现 `questOffer`。 |
| 是否需要接受 | 已确认：需要显式 accept，accept 后才 active 并写入精确首目标。 |
| 目标如何推进 | 已确认：由固定 action builder 产生硬编码 Quest op；不是通用目标评估器。 |
| AI prose 能否直接推进 | 已确认无模型/Narrator producer 证据。玩家文本会被关键词启发式映射到固定 action，但 prose 本身不会成为正式事实。 |
| Trigger 能否推进 | 未发现 formal Trigger。`13c0eae` 的 `trigger` 是 app-local queue event。 |
| Turn end 是否结算 | 已确认：`13c0eae` 的 UI demo 在 beat queue 收束后结算；这不是通用 Reducer transaction。 |
| 完成奖励 | 已确认：rescue action 可关闭 Quest，同时给滑轮物品、XP、level-up pending，并生成 quest-completed settlement。 |
| 奖励幂等 | 已确认：旧 commit 有 draft ID 去重，reward source 也有去重逻辑。 |
| 失败 | 未确认通用 failure lifecycle；旧代码能看到 defer/close，不能证明存在完整失败系统。 |
| 对 Narrator/NPC/Event 的影响 | 未发现可靠连接证据，标为 UNKNOWN。 |

旧 `commitTurn` 有 clone、history duplicate guard 和一定的幂等性，不能简单归类为“完全没有原子性”。它仍然不符合当前 StateOp/Reducer/audit authority。

## 8. Opening Interaction

### 当前实际状态

- Importer 保存原始 Quest、QuestTrigger、Trigger、NarrativeEvent entity 和 provenance。
- WorldIR 顶层有 `entities`、`storyStarts`、`quests`，没有可执行的 imported Trigger/Event 集合。
- `startingQuests` 和 `firstQuest` 都会进入候选列表，但只有精确匹配 Quest template ID 的值才生成 `initialQuestTemplateIds`；任意 prose 不会自动变成正式 Quest。
- 当前 Trigger runtime 只创建 Runtime-owned `story-start` scene event。
- Story Start compiler 可以产生 offered Quest，不能自动完成显式接受。

## 9. World Sample Traces

| World | Authored capability | Import / IR | Current runtime breakpoint |
|---|---|---|---|
| Larion：`custom-world-larion-20260815.json` | 61 quests、31 questTriggers、730 triggers、164 narrativeEvents、28 storyStarts。`Earn Your Place_objective` 有 `quest-progress`；`ntar_vanna_taravati_matriarchs_court_arrive` 有 `narrative-event-start`，指向 `ntar_vanna_taravati_matriarchs_court_introduction`。`Two of Swords` 有 `startingQuests: ["Earn Your Silver"]`。 | 所有 sections 被保存为 normalized entities，references 和 provenance 保留。 | Quest/Event/Trigger 语义没有 imported dispatcher；只有精确解析成功的 initial Quest 有开场 offer 机会。 |
| 金庸群侠：`custom-world-jinyong-qunxia-20260801.json` | 16 quests、16 questTriggers、30 triggers、0 narrativeEvents、6 storyStarts。Trigger 主要是 `quest-init` 和 `story`，QuestTrigger 是 `quest-progress`。没有 `startingQuests` 或 `firstQuest`。 | Quest 和 Trigger 数据保存完整。 | 没有 authored NarrativeEvent 能进入运行时，也没有结构化初始 Quest 转移。 |
| DC x Marvel：`custom-world-dc-x-marvel-20260815.json` | 200 quests、200 questTriggers、543 triggers、74 narrativeEvents、77 storyStarts；触发效果含约 75 个 `narrative-event-start`、155 个 `quest-init`、大量 `quest-progress`。Story Start 多为 prose `firstQuest`，例如 “The Vote”、“Watchtower Quiet Flag”。 | 复杂 authored links 仍作为通用 entity data/references 保存。 | 任意 prose `firstQuest` 不会自动获得 Quest authority；Trigger/Event payload 当前不会被执行。 |

这些样本证明了世界包的表达能力，也证明了当前 Runtime 的执行能力尚未覆盖这些表达。

## 12. No-change proof

最终复核结果：

```text
branch:  refactor/task-03-session-v2
HEAD:    d1f34ff0e0ae5c5fd64c891c64bbac7c50cfa90d
origin:  d1f34ff0e0ae5c5fd64c891c64bbac7c50cfa90d
worktree: clean
tracked modifications: none
staged modifications: none
commit created: none
push performed: none
```

本审计结论属于 2026-08-16 的历史解释，当前文档与代码状态以实时仓库为准。
