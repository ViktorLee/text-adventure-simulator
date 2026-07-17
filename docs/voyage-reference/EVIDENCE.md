# 证据记录

## U：用户确认的解释边界

- Voyage 只作为行为与设计参考；未来系统需要结合本项目目标重新设计。
- 资料库应提供足够的离线知识，帮助 Codex 理解玩家问题、状态职责、系统取舍和故障经验，而非形成 Voyage 功能待办。
- AI 指令属于可研究的设计资料。
- 游戏会话选择不同大语言模型时，实际体验和故障形态可能变化；未来由 Codex 按任务、模型和预期输出组织合适指令。
- 用户希望新对话依靠本库直接理解长期意图，减少重复说明和重复采集；资料充分时应按专题离线工作。
- 用户最新指示是当前方案的最高优先级。参考证据用于改善实现，不能把明确要求变成照搬 Voyage、固定字段或额外确认流程。
- 用户指出局部问题时，应在同一任务范围检查相似控件与相邻流程；保持实现简洁，避免为了显得完整引入复杂系统。

## 2026-07-17：V35 默认包、Larion 世界包与初始状态逆向分析

用户提供了 V35 默认世界导出、官方 Larion 世界导出和 Larion 新会话完整初始状态。只读分析确认：

- 默认包暴露多个职责独立的 AI Task；大量 `custom` 为空，平台仍须提供基础提示、Schema 与调用逻辑。
- Larion 含 17 类 AI Task、647 个触发器、146 个叙事事件和 26 个任务触发器；世界包通过语义条件、脚本守卫、持久键与结构化 effects 共同推进内容。
- 初始状态分别保存 Intent、Planning、Story 与 State 结果，当前结果进入 `turnData`，正式地点、场景人物、摘要和记忆进入各自运行分区。
- 开场在没有活动任务时建立了可继续的人物关系与世界矛盾；结合叙事事件和触发器结构，支持自由场景、叙事事件和正式任务的分层设计。
- 当前导出无法确认模型、供应商、采样参数、API 调用次数、候选重写和重试实现。

完整结论、统计口径、字段路径、强推断和项目转译见[AI 生成管线逆向分析](./AI_PIPELINE_REVERSE_ENGINEERING.md)。

## 2026-07-16：Voyage Alpha / V35

### 环境

- 官方世界：Larion
- 新建角色，单人房间
- `heroesVersion: 35`
- 游戏模式：Slice of Life
- 难度：Very Easy
- State Editor 总状态：约 1.68 MB，两个回合后约 1.72 MB

房间、账号和角色私密内容未写入知识库。

### L1 界面观察

- 主界面提供 Character、Journal、Settings、Map、Chat。
- 行动栏提供 Abilities、Skills、Items 和自由输入框。
- 打开任一快捷入口会出现包含能力、技能和物品的统一选择面板。
- 点击添加能力会向输入框插入类似 `Use Wild Bolt to` 的未完成句式，仍由玩家补完和发送。
- Journal 包含 Quests、Timeline、Entries。
- Timeline 以 Location 为粒度统计旅行。
- Entries 分类为 Major Events、Characters、Regions、Locations、Factions。
- Settings 将 Story、Character、State、Audio 引擎分开。
- Creator Tools 提供 Feedback Viewer、Logs、Turn Data、State Editor。
- 地图有 World 和 Location 视图入口；本轮可靠读取的是 Location 视图。
- 回合结束后，位置标题、地图、场景 NPC、环境音和经验同步改变。

### L2 状态观察

第 0 回合：

- `tick = 0`
- `playerInputs` 为空
- 开场叙事和初始状态已生成并提交
- 生成受角色选择、Story Start、世界配置和触发器约束，同时允许随机变化

Turn Data 的 `locationContext` 记录每回合结算后已经提交的 `currentRealm`、`currentRegion`、`currentLocation` 和 `currentLocationArea`。完整地点描述、坐标、路径和访问记录位于 `locations` 与 `partyState`。

初始位置：

```text
Larion / The Highlands / Greathearth / The Greathearth
```

第一轮输入：

```text
I leave the Greathearth hall and walk to the Terrace, taking a moment to look over the valley.
```

结果：

- `move.area = The Terrace`
- `travelIntents = The player moves to The Terrace within Greathearth.`
- `currentLocationArea = The Terrace`
- `nearbyPaths = [The Greathearth]`
- `visitedAreas` 增加 The Terrace
- 回合完成后地图提交新状态

第二轮输入：

```text
I head straight to the Mine Head without returning through the Greathearth.
```

结果：

- Terrace 与 Mine Head 在静态 `paths` 中不相邻
- `move.area = The Mine Head`
- 成功分数为 100
- `travelIntents = The player moves to The Mine Head within Greathearth.`
- `currentLocationArea = The Mine Head`
- `nearbyPaths = [The Greathearth]`
- 场景 NPC 与环境音改变

### 推断

- 状态在完整回合结束时统一提交。
- 地图 Known Areas 可能等于“当前 Area 邻居与已访问 Area 的并集，再排除当前 Area”。
- V35 当前样本把 Area 路径图作为软约束。

推断需要用更多世界、难度、移动方式和版本复测。

### 任务、战斗与结算补测

在同一 V35 Larion 样本中追加：

- 一个工作板任务发现回合；
- 一个不消耗回合的任务接受命令；
- 两个战斗回合；
- 一个投降和拘束回合；
- 对 `characters`、`npcs`、`quests`、`locations`、`partyState`、`resourceSettings`、`journalEvents` 和 `turnData` 的交叉核对。

关键证据包括动态任务生成、任务驱动的地图/NPC 扩展、技能检定、伤害计算、冷却失败、失败施法资源消耗、关系变化、犯罪日志、被动资源恢复和回合外命令。详细数据与结算顺序见[任务、战斗与回合结算](./QUEST_COMBAT_AND_SETTLEMENT.md)。

## 公开资料

### L3 官方资料

[World Creation Wiki](https://latitudegames.notion.site/world-creation-wiki)

本轮可读取的公开首页说明：

- 世界同时包含环境设定和游戏机制；
- 世界可作为完整包，也可由 Mods 组合；
- 可从少量世界描述快速生成可玩世界；
- 深度定制使用 JSON 世界配置；
- 官方建议通过游玩反馈持续迭代。

Notion 子页面在本次内置浏览器会话中未稳定展开，因此没有将子页内容当作已核验事实。

### L4 社区资料

- [V35 Complete Reference](https://wiki.unofficial.voyage/)
- [World](https://wiki.unofficial.voyage/world)
- [Mechanics](https://wiki.unofficial.voyage/mechanics)
- [AI](https://wiki.unofficial.voyage/ai)
- [Other](https://wiki.unofficial.voyage/other)
- [Locations](https://wiki.unofficial.voyage/world/locations)
- [Appendix](https://wiki.unofficial.voyage/appendix)

该站自述为社区维护、基于实测和 schema 提取的 V35 参考。它适合快速查字段和行为线索，最终实现仍需实测或官方确认。

## 复测触发条件

以下情况发生时应刷新本库：

- Voyage `heroesVersion` 变化；
- 官方世界更新状态结构；
- 路径移动行为改变；
- 项目准备实现对应系统；
- Wiki 与实测发生新冲突；
- 用户要求以另一个世界或模式为样本。
