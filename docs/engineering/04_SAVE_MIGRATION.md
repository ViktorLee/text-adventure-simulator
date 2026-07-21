# 存档迁移与兼容规范

## 1. 原则

- 迁移永远先复制原文件，禁止原地静默覆盖唯一存档。
- 迁移是确定性纯函数：同一 v1 输入产生字节语义一致的 v2 输出和报告。
- 无法确定的事实进入 `migration.conflicts`，不能猜测。
- 正文保留为历史证据，但历史正文不能覆盖明确的权威硬事实。
- 世界包缺失或哈希不同不直接销毁存档；进入受限加载/重绑定流程。

## 2. 文件流程

```text
save.json
  → save.json.v1-backup-<timestamp>
  → parse + validate v1
  → migrateSessionV1ToV2
  → validate v2
  → write temp
  → fsync/close
  → verified rename
  → migration report
```

任何一步失败保留原文件和 temp 诊断，不把半成品列为可玩存档。

## 3. v1 → v2 映射

| v1 | v2 |
| --- | --- |
| `gm.revision` | 顶层 `session.revision` |
| `gm.records` | `transactions.auditRecords` |
| `scene.characters` | `actorInstances` + `scene.actorInstanceIds` |
| `currentLocation.id/areaId` | `locationState.currentLocationId/currentAreaId` |
| `player.items` | `player.inventory`，按稳定 itemId 合并堆栈 |
| `objective` | 单个 `quest` 或 `personal-goal` 实例 |
| `narrative.records` | 原样规范化到 `narrative.records` |
| `overlays` | `worldOverlays` / `sessionOverlays` |
| `settlements` | 仅保留历史展示，不回推状态 |

`session.revision` 是迁移后的唯一权威 revision。`transactions` 只保存事务元数据，禁止创建或恢复 `transactions.revision`，避免形成双权威。

## 4. 位置冲突

当 `areaId` 指向 A，但 `summary` 与模板 B 匹配时：

- `currentAreaId` 以稳定 ID 为主；
- 摘要重新从 A 的模板和 session overlay 计算；
- 旧摘要保存到 migration warning，不继续作为当前事实；
- 若 areaId 不存在，创建 `unresolved-location-binding` 冲突并限制继续游玩，要求用户选择或世界适配器提供映射。

## 5. 人物冲突

### 静态模板与已提交实例

- 已在 scene 中提交的人物创建动态实例。
- 只存在于当前 area 模板候选、但从未进入正文的人物不创建实例。
- 已离场、死亡、销毁状态来自会话历史时优先于模板默认位置。

### 硬事实与旧正文冲突

例如模板明确 `canSpeak=false`，旧正文却记录说话：

- 不删除正文；
- 记录 `canon-conflict`，标注受影响 record/block；
- 当前能力以硬事实为准；
- 后续上下文不得把冲突正文当作无条件正史；
- UI 在存档诊断中展示冲突，允许用户选择“保留为幻觉/误认/旧错误”或手工修订正史。

## 6. 旧结算

旧 `settlements` 没有可信 StateOp 来源，不能自动推断 HP 或物品变化。迁移时：

- 保留在历史 narrative record 的 `legacySettlements`；
- 标记 `notAppliedToState=true`；
- 不修改现有资源和库存；
- 若用户需要修复，提供一次性的人工迁移操作并写入 migration op。

## 7. 世界版本兼容

`worldId` 必须匹配。哈希或版本不同时：

1. 查询世界包的 migration/compatibility map；
2. 对模板 ID 做确定性重绑定；
3. 生成兼容报告；
4. 没有阻断冲突才允许正常载入；
5. 有阻断冲突时以只读模式打开存档诊断。

不能只因为哈希不同就把存档永久锁死，也不能无提示忽略哈希差异。

## 8. 验收

- v1 最小存档迁移后可加载、保存、再次加载且相等。
- 已损坏地点样本得到明确 warning 和正确 current area。
- 旧 settlements 不改变数值。
- 重复运行迁移不产生第二套人物实例或任务。
- 写入中断时原存档仍可用。
- 迁移报告符合 Schema，并包含来源文件哈希。
