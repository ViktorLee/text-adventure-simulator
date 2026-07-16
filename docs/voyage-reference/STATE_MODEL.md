# Voyage V35 状态模型

## 1. 状态快照概况

L2 样本状态版本为 `heroesVersion: 35`，总大小约 1.68–1.72 MB。顶层约有 60 个分区。数量和占比来自官方 Larion 样本，只用于理解结构。

## 2. 顶层分区分类

### 运行与会话

- `engineState`
- `gameConfig`
- `characters`
- `playerCharacterArchive`
- `partyState`
- `uiState`
- `gameSettings`
- `systemResults`
- `chatLog`

### 世界定义

- `realms`
- `regions`
- `locations`
- `factions`
- `npcs`
- `npcTypes`
- `worldLore`
- `quests`
- `questTriggers`
- `arcs`
- `narrativeEvents`
- `storyStarts`
- `storySettings`

### 角色与机制定义

- `itemTypes`
- `skills`
- `abilities`
- `traits`
- `traitCategories`
- `premadeCharacters`
- `relationshipStages`
- `death`
- `endGame`
- `triggers`

### 数值与系统设置

- `skillSettings`
- `attributeSettings`
- `combatSettings`
- `locationSettings`
- `itemSettings`
- `otherSettings`
- `progressionSettings`
- `tipSettings`
- `resourceSettings`

### 叙事、生成与表现

- `aiInstructions`
- `narratorStyle`
- `gameModes`
- `encounterElements`
- `nameFilterSettings`
- `authorSeeds`
- `characterArchetypes`
- `locationArchetypes`
- `regionArchetypes`
- `imagePromptConfiguration`
- `characterCreationMusic`
- `randomNames`

### 记忆、审计与派生状态

- `memoryBank`
- `summaryState`
- `turnData`
- `timelineLocationVisits`
- `triggerWritable`
- `journalEvents`

## 3. 静态定义与动态实例

同一个概念往往同时存在定义和实例：

| 概念 | 定义 | 运行实例 |
| --- | --- | --- |
| 角色 | traits、skills、abilities、itemTypes | characters |
| 世界 | realms、regions、locations、npcs、factions | partyState、timelineLocationVisits |
| 任务 | quests、questTriggers、triggers | 任务当前阶段、journalEvents、turnData |
| 叙事 | storySettings、aiInstructions、gameModes | chatLog、summaryState、turnData |
| UI | tipSettings、图像和声音配置 | uiState、gameSettings |

这类分离有助于识别稳定定义、运行实例和派生记录。未来是否使用稳定 ID、嵌入对象或事件引用，需要结合编辑、迁移、回滚和上下文组装需求决定。

## 4. 回合证据结构

### 第 0 回合与初始状态

Voyage 在开始游戏时先建立 `tick: 0`。这一回合没有玩家行动，`playerInputs` 为空；开场叙事与初始状态由角色创建时的玩家选择、Story Start、世界配置和触发器共同约束生成。生成过程带有随机性，因此相同配置也可能得到不同开场细节。

第 0 回合完成后会确立初始角色、地点、场景 NPC、音乐和触发状态，随后作为正式可交互状态呈现给玩家。

### 常规回合记录

单个 `turnData` 条目可包含：

- `tick`
- `playerInputs`
- `storyMessage`
- `storyParagraphs`
- `locationContext`
- `musicContext`
- `logs`
- `actionResults`
- `npcIntentResults`
- `pastUpdates`
- `statusUpdates`
- `planningTriggered`
- `stateTriggered`

这个结构同时承担重放、调试、摘要输入和产品反馈定位。它说明回合证据可能服务多个消费者，也带来保存粒度、体积与可重建性的取舍。

其中 `locationContext` 保存该回合结算后已经提交的当前位置，包含 `currentRealm`、`currentRegion`、`currentLocation` 和 `currentLocationArea`。地点描述、坐标、路径和访问记录等完整世界数据继续保存在 `locations` 与 `partyState`；`locationContext` 是面向该回合的地点快照，而非完整地点对象。

## 5. 状态设计需要回答的问题

Voyage 的大状态对象和回合证据揭示了以下通用问题：

- 哪些内容是稳定定义，哪些是当前会话事实；
- 哪份数据是权威来源，哪些只是界面投影、摘要或缓存；
- 一次回合需要保存完整快照、变化集、事件，还是它们的组合；
- 哪些信息必须支持回滚、审计和迁移；
- UI 偏好、世界事实和玩家正史之间如何隔离；
- 给 AI 的上下文怎样从完整状态中选择，避免浪费或遗漏；
- schema 或内容版本变化后，旧会话怎样继续读取。

答案取决于数据规模、编辑频率、恢复目标和当前技术栈。Voyage 的分区名称用于帮助发现职责，不规定本项目的目录或存储结构。

## 6. 采集与保留边界

本轮读取仅为行为研究。知识库没有保留：

- 房间码与邀请链接；
- 用户 ID；
- 测试角色完整背景；
- 世界完整文本与完整 JSON；
- 账号、用量或付款信息。

AI 指令属于可研究的系统设计资料。后续可按具体问题读取和记录必要片段，并注明适用任务、模型与版本，避免把某一模型上的有效指令误当作跨模型通用规则。

需要再次核验字段时，应回到用户当前授权的页面重新读取最小范围。
