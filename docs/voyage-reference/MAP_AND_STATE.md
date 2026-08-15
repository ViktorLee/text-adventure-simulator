# Voyage 地图与位置状态

地图是本参考库中的一个专题。本文的直接运行观察来自 2026-07 Alpha Larion sample；Beta 字段语义在实际设计任务中重新查 live Wiki。

## 1. 世界层级

**Alpha observed + 当时 Beta documented** 一致支持以下层级：

```text
Realm
└─ Region
   └─ Location
      └─ Area
```

- Realm：世界、国家或维度级容器。
- Region：地图上的地理单元。
- Location：Region 内可访问的兴趣点，有坐标和半径。
- Area：Location 内部的子区域，通过 `paths` 形成局部图。

Larion 样本中的当前位置为 Realm `Larion`、Region `The Highlands`、Location `Greathearth`。实测只在 Greathearth 的 Area 之间移动。

## 2. Location 静态结构

**Alpha observed（2026-07 Larion sample）** 的关键字段：

- `name`
- `basicInfo`：玩家可见描述
- `hiddenInfo`：提供给 AI 的隐藏背景
- `x`、`y`
- `radius`
- `region`
- `complexityType`
- `detailType`
- `known`
- `visited`
- `lastVisitedTick`
- `visitedAreas`
- `areas`
- `factions`
- `imageUrl`
- `visualTags`

Greathearth 的坐标为 `[-24, -27]`、半径为 1，内部有四个 Area。

## 3. Area 局部图

Greathearth 样本的静态连接为：

```text
Mine Head ─┐
Terrace ───┼─ Greathearth ─ Valley Road
```

换成邻接表：

- The Greathearth → The Mine Head、The Terrace、The Valley Road
- The Mine Head → The Greathearth
- The Terrace → The Greathearth
- The Valley Road → The Greathearth

当时的 **Beta documented** 建议路径使用同级 Area 名称并保持对称；current 语义使用前重新核 live Wiki。

## 4. 动态位置状态

`partyState` 保存：

- `currentRealm`
- `currentRegion`
- `currentLocation`
- `currentLocationArea`
- `currentCoordinates`
- `canTravel`
- `nearbyPaths`
- `sceneNPCs`
- 日期、时段、音乐和环境音

Location 自身保存：

- `visited`
- `lastVisitedTick`
- `visitedAreas`

回合证据保存：

- `locationContext`
- `travelIntents`
- 移动类型的 `actionResults`

长期日志保存：

- `timelineLocationVisits`
- 与地点有关的 `journalEvents`

## 5. 两轮移动实测

| 回合 | 输入目的 | 静态路径是否合法 | 提交后状态 |
| --- | --- | --- | --- |
| 1 | Greathearth → Terrace | 合法 | 当前 Area 变为 Terrace；`nearbyPaths` 只含 Greathearth；场景 NPC、环境音、经验和地图同步更新 |
| 2 | Terrace → Mine Head，并明确不返回 Greathearth | 不相邻 | 系统仍产生成功的 `move`，当前 Area 变为 Mine Head；`travelIntents` 记录移动 |

第一轮叙事流式显示时，地图仍显示旧 Area；回合完成后统一切换。

## 6. 路径约束的资料差异

当时的 **Beta documented** Locations 页面写明 MOVE 应遵守 Area 路径图。**Alpha observed（2026-07 Larion sample）** 接受了 Terrace 直接移动到 Mine Head，成功分数为 100，并提交状态。

当前结论：

- `paths` 明确用于描述相邻区域和展示 `nearbyPaths`。
- 自然语言行动的状态引擎在本次样本中把路径当成软约束。
- 无法确定这是当时产品设计、模型容错、特定难度设置或 Alpha 版本缺陷。
- 这个差异暴露出“自然语言意图容错”与“空间规则可预测性”的冲突。未来地图可以采用硬校验、软校验、明确例外或混合方案，选择取决于玩家期待和移动失败的体验成本。

## 7. “Known Areas”显示推断

三个观察点：

1. 初始在 The Greathearth，显示三个直接邻居。
2. 到达 The Terrace 后，只显示 The Greathearth。
3. 从 Terrace 直接到 Mine Head 后，显示 The Greathearth 和已访问的 The Terrace。

最符合现象的推断是：

```text
Known Areas = 当前 Area 的邻居 ∪ 已访问 Area - 当前 Area
```

这是推断，尚未验证隐藏 Area、单向路径、动态发现或任务揭示。

## 8. Location 与 Area 的日志粒度

Timeline 在两轮 Area 移动后仍显示“1 locations visited so far”。这说明旅行时间线按 Location 记录，Area 访问由 Location 内部的 `visitedAreas` 承担。

这个现象提示空间系统可能同时需要不同粒度：

- 世界旅行史：Location 粒度；
- 地点探索度：Area/节点粒度；
- 正文位置：当前最细粒度；
- 日志百科：Location 为主，必要时展开 Area。

## 9. 未来地图设计需要裁定的问题

- 地图服务导航、世界理解、任务规划、探索成就，还是其中几项；
- Realm、Region、Location、Area 是否都需要玩家可见；
- 路径是硬规则、建议路线，还是随行动语境变化；
- 传送、快速旅行和剧情移动怎样表达例外；
- “已知”“可达”“已访问”“当前”“任务相关”哪些差异对玩家有价值；
- 移动何时成为事实，生成失败或回滚时怎样恢复；
- 地图、正文、日志和场景 NPC 的位置投影如何保持一致；
- 需要保存完整路径、起终点、移动原因或仅保存最终位置；
- 模型提出无效地点或跨级移动时，由谁纠正并怎样反馈。

这些问题应在具体地图目标确定后组合成候选方案。V35 的层级和字段提供案例，路径绕过则提供失败样本。
