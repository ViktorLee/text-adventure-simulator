# Voyage V35 任务、战斗与回合结算

## 1. 测试条件

- 日期：2026-07-16
- 环境：Voyage Alpha
- 状态版本：`heroesVersion: 35`
- 世界：官方 Larion
- 模式：Slice of Life
- 难度：Very Easy
- Creative Mode：关闭
- 起始位置：Greathearth / The Mine Head
- 起始角色状态：101/101 health、125/125 mana、52/52 stamina、30 XP
- 起始任务：无已接受任务

本次在既有测试角色上完成一个任务发现回合、一个任务接受命令、两个战斗回合和一个投降回合。

本页保存的是单一模型、世界、模式和难度下的行为样本。数值、公式、阶段顺序与任务流程用于发现设计问题和故障边界，不能直接作为本项目规则规格。

## 2. 任务触发

### 2.1 自然语言输入先拆成多个动作

玩家查找工作告示并询问守卫。单次输入被拆为：

- `other`
- `readDocument`
- `interactNPC`
- NPC 回应意图

三个玩家动作都是 simple / 100。系统因此能同时理解“阅读告示”和“与 NPC 询问”两种意图。

### 2.2 规划触发器负责生成任务机会

`job_board_viewed` 条件命中后出现在 `planningTriggered`，并向故事生成注入工作板内容。它没有直接进入 `stateTriggered`。

正文生成了三条告示：

- 害虫清理；
- 失踪货物；
- 遗物回收。

回合完成后，界面只将其中一条转成正式任务提案：

`Pest Clearance in Shaft Seven`

这说明“正文提到的委托”与“已创建的任务实体”是两层状态。

### 2.3 任务提案在回合提交后出现

任务提案卡包含：

- 任务名和来源；
- 描述；
- 当前目标；
- View details；
- Reject；
- Accept。

提案出现时回合已从 Turn 2 进入 Turn 3，正文和触发结果已经提交。

### 2.4 接受任务不消耗回合

点击 Accept 后：

- 仍停留在 Turn 3；
- 行动框上方出现 `Objective: Go to Shaft Seven`；
- Journal 将任务列为 In Progress / Active；
- 日志记录一个 `AcceptQuestNow` 命令；
- `partyState.activeQuestId` 指向新任务。

接受行为是回合外命令，与自然语言行动分开结算。

### 2.5 接受任务会生成结构化世界内容

生成任务对象包含：

- `contentOrigin: generated`
- `status: accepted`
- `creationTick: 3`
- `acceptedTick: 3`
- `questStepPhase: goToArea`
- `startingArea: Shaft Seven`
- `spatialRelationship: newLocalArea`
- `connectingAreaName: The Mine Head`
- 主目标、完成条件和设计简报

接受后，Greathearth 的 Area 图新增：

```text
The Mine Head
└─ The Descent Way
   └─ Shaft Seven
      └─ The Mite-Queens' Hollow
```

同时发生：

- `partyState.nearbyPaths` 增加 The Descent Way；
- 地图 Known Areas 增加 The Descent Way；
- 生成任务 NPC Hurn，放在 Shaft Seven；
- 新内容带 `questOriginQuestId`，可以追溯来源。

任务系统会同时修改任务、地图、NPC、行动目标和日志投影。

## 3. 第一战斗回合

### 3.1 玩家行动判定

玩家使用 Umbral Lash 主动攻击守卫。结构化结果：

- `type: attack`
- `skill: dark magic`
- `damageType: shadow`
- `impact: 100`
- `difficulty: medium`
- `successLevel: basic success`
- `successScore: -20`

技能检定修正：

- intelligence +5
- dark magic +5
- Umbral Lash +5
- Enemy surprised +5.6

界面在正文前显示检定卡，然后开始播放叙事。

### 3.2 NPC 在同一回合反击

NPC Intent 生成 Sora Thornhelm 的反击：

- `type: attack`
- `damageType: impact`
- `impact: 100`
- `successLevel: basic success`

玩家行动与 NPC 行动在同一 Turn Data 条目结算。

### 3.3 伤害计算

玩家对 Sora：

```text
14.5 base
× 0.89 random
= 12.89
→ 13 damage
```

Sora 对玩家：

```text
14 base
× 0.96 random
× 0.70 Very Easy difficulty
× 0.98 armor
= 9.26
→ 9 damage
```

Very Easy 的 0.70 修正出现在 NPC 对玩家的伤害链中。

### 3.4 回合结果

回合后状态卡显示：

- Colan 对 Sora 造成 13 伤害；
- Sora 对 Colan 造成 9 伤害；
- 关系 -10；
- mana -18；
- stamina -12。

持久状态：

- Sora：39 → 26 health；
- Colan：101 → 93 health；
- mana：125 → 107；
- stamina：52 → 40；
- Umbral Lash `lastUsedTick: 4`；
- 生成 `crime` major event；
- crime 同步进入 `journalEvents`；
- 角色 XP 仍为 30。

玩家面板只减少 8 health，是因为同回合还应用了 +1 health 被动恢复。

## 4. 冷却中的能力再次使用

### 4.1 冷却转成 impossible 难度

下一回合立即再次使用 Umbral Lash：

- 仍识别为 `attack`；
- `difficulty: impossible`；
- `successLevel: impossible`；
- `successScore: -100`；
- 没有造成玩家侧伤害；
- Umbral Lash `lastUsedTick` 保持 4。

检定修正中不再出现 Umbral Lash 能力加值，叙事说明能力无法再次释放。

### 4.2 失败施法仍消耗资源

虽然能力失败：

- mana 仍减少 15；
- `resourceSettings.mana.usageInstructions` 明确写明失败法术仍消耗 mana；
- NPC 继续反击并造成 13 伤害。

回合后：

- health：93 → 81；
- mana：107 → 92；
- stamina：40 → 42。

health 的净变化为 `-13 + 1`。stamina 没有在该回合消费，因此得到 +2 被动恢复。mana 在该回合消费，没有获得 +2 恢复。

## 5. 投降与战斗脱离

玩家明确停止抵抗并投降。结构化结果：

- 玩家：`interactNPC`，simple / 100；
- NPC：普通回应，success / 35；
- 没有新的 combat status update；
- 关系再减少 5，累计 -15；
- `partyState.restrainedPlayers` 增加玩家；
- NPC 接受投降并准备拘束玩家。

投降回合结束后：

- health：81 → 82；
- mana：92 → 94；
- stamina：42 → 44。

三个资源都没有消费，因此分别按 rechargeRate 恢复 1、2、2。

## 6. 被动恢复与结算卡差异

`resourceSettings`：

| 资源 | rechargeRate |
| --- | ---: |
| health | 1 |
| mana | 2 |
| stamina | 2 |

观察到的规则：

- health 即使同回合受伤也恢复 1；
- mana 或 stamina 在本回合被消费时，没有观察到被动恢复；
- 未消费的 mana/stamina 在回合结束时恢复；
- Combat Update 显示毛伤害；
- Resource Update 显示本回合资源消费；
- 角色面板显示伤害、消费和被动恢复全部应用后的最终值；
- 被动恢复没有单独的状态卡。

因此“伤害卡写 9，面板只少 8”属于毛变化与净状态的展示差异。

## 7. 回合结算顺序

结合 UI 时序、Turn Data、日志时间戳和最终状态，当前样本支持以下顺序：

```text
1. 接收玩家命令
2. 拆分并分类玩家动作
3. 生成 NPC Intent
4. 计算难度、修正项与技能检定
5. 计算伤害、资源消费、关系和重大事件
6. 检查任务目标、触发器条件并应用触发效果
7. 使用上述结果生成并流式播放正文
8. 完成回合，提交角色、NPC、任务、地图和日志状态
9. 应用符合条件的被动资源恢复
10. 展示 Combat / Relationship / Resource 等回合后状态卡
11. 刷新角色面板、目标栏、地图、日志与下一回合输入
```

第 8–10 步的内部先后仍可能存在更细分阶段；当前可以确认状态卡与最终面板表达的是不同统计口径。

## 8. Turn Data 的职责

单个战斗回合同时保留：

- 玩家原始输入；
- 玩家结构化动作；
- NPC Intent；
- 技能检定与修正；
- 伤害计算日志；
- `statusUpdates`；
- `pastUpdates.actionResults`；
- `pastUpdates.skillChecks`；
- `pastUpdates.majorEvents`；
- 条件检查和触发效果；
- 正文段落；
- 最终位置与音乐上下文。

需要复盘时，状态卡只能提供摘要，Turn Data 才是完整证据。

## 9. 当前边界

本轮仍未验证：

- 击倒、昏迷、死亡和复活；
- 击败敌人后的角色 XP；
- 任务目标完成和领奖；
- 多敌人、多玩家和范围攻击；
- 装备抗性、伤害类型弱点和状态效果；
- 逃跑、追击和正式回合制先攻；
- 被拘束后的行动限制；
- 难度切换对玩家输出和敌人行为的影响。

角色在测试结束时处于拘束状态，并保留已接受任务，方便后续继续验证。
