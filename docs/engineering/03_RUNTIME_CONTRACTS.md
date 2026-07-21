# Runtime v2 契约说明

机器结构以 `schemas/runtime-v2/` 为准，本文件解释语义和不变量。契约稳定级别见 `03A_CONTRACT_STABILITY.md` 与 `contract-stability.json`；实验 Schema 不能被当成一次冻结的永久接口。

## 1. ID 与版本

- Session：`format = "tas-session"`，`formatVersion = 2`。
- Session 顶层身份字段为 `sessionId`；`session.revision` 是唯一权威 revision，`transactions` 不保存第二份 revision。
- `transactions.lastTransactionId` 是稳定的事务身份，`transactions.appliedOpIds` 必须唯一。
- Schema 版本与产品版本独立；产品升级不自动改变存档格式。
- 模板 ID 来自世界包，例如 `npc:bark-balewood`。
- 动态实例 ID 由会话创建，例如 `actor:session-123:bark-balewood:1`。
- `opId`、`transactionId` 和 narrative block ID 在对应作用域内唯一。
- 名称永远不能充当持久引用。

## 2. Session v2

核心分区：

```text
worldRef             世界身份、版本、哈希和语言
player               玩家动态实例与规则状态
actorInstances       NPC/同伴/临时实体实例
locationState        当前区域、发现和访问状态
scene                 当前场景参与者与未决事件
quests                任务实例
canon                 正史事实、事件、未决线索和记忆摘要
narrative             玩家可见正文记录
transactions          revision、appliedOpIds 和审计记录
migration             来源版本、警告与冲突
```

### 不变量

- `scene.actorInstanceIds` 只能引用 `actorInstances` 中存在且当前位于场景区域的实例。
- 玩家不重复出现在 actorInstances。
- 资源必须满足 `min ≤ current ≤ max`；超界操作要么拒绝，要么按 op 明确 `clamp=true`。
- 库存数量不能为负；减到 0 时删除堆栈还是保留由统一 reducer 规则决定，本规格选择删除。
- 已死亡/已销毁实例不会因世界模板 hydration 自动重新生成。
- 当前 area 的摘要来自模板引用和 session overlay 的确定性合成，不能保存一个与 areaId 无关的旧摘要。

## 3. StateOp

允许的操作种类：

```text
resource.adjust
inventory.adjust
status.add
status.remove
actor.spawn
actor.move
actor.despawn
player.move
quest.create
quest.update
relationship.adjust
fact.assert
fact.retract
time.advance
scene.set
```

每个 op 都必须包含：

- `opId`
- `kind`
- `source`：`rule`、`story-start`、`migration`、`system` 之一；Narrator 不在允许值中
- `reason`
- `evidenceRefs`：提交正文后需要证据的 op 引用 block ID；纯迁移可为空

### 禁止通用 patch

不提供 `session.patch`、`entity.patch` 或任意 JSON Pointer 修改。白名单 op 让边界、迁移、结算和测试保持可枚举。

## 4. TurnIntent

解析玩家原文但不替换原文：

```json
{
  "contractVersion": 1,
  "rawText": "我喝下一瓶治疗药水",
  "kind": "use-item",
  "actorId": "player",
  "targetIds": ["item:healing-potion"],
  "parameters": {"quantity": 1},
  "confidence": 0.94
}
```

低置信度或目标歧义不能由 resolver 随意选一个。返回 `needs-clarification`，UI 保留输入并显示明确问题。

## 5. TurnResolution

`TurnResolution` 是 Narrator 前的权威结果：

- `ruling.status`：`allowed`、`blocked`、`needs-check`、`partial`、`needs-clarification`
- `checks`：规则检定与结果；随机数种子或 roll 必须可重放
- `approvedOps`：Narrator 完成且证据通过后待应用的操作
- `narrativeContract`：必须表现的事实、禁止事实、人物和语言约束
- `settlementPreview`：由 approvedOps 预投影，仅供 UI 预览，不进入正史

Narrator 不能增加 approvedOps。若正文需要新的机械或权威状态变化，整回合回到 resolver 重新规划。低权限场景事实可进入 `proposedObservations`，但必须经过提交前验证，不能直接成为 StateOp。

## 6. NarrativeDraft

- block 类型只有 `narration` 和 `dialogue`。
- dialogue 的 `text` 不含外围引号。
- `speakerInstanceId` 必须是已在场、允许说话的动态实例。
- `evidence` 将 required fact / opId 映射到具体 block ID。
- 不含 `settlements`、HP、库存或任务状态的自由写入字段。
- 人物动作按结构化 `characterActions` 标注，用于能力和在场验证。
- 可选 `proposedObservations` 只容纳低权限候选：感官场景细节、短暂人物表现、角色说出的主张、无机械价值的布景物。
- 永久禁止通过该通道提出：资源/库存、伤害/状态、任务、关系、时间、路线/出口、人物生成/死亡/身份、能力、所有权、隐藏世界真相、危险或有价值物品。
- validator 可拒绝、降级为 ephemeral，或由 system 转成受审计的 `fact.assert`；Narrator 自身永远不是 StateOp source。

## 7. Settlement

结算是派生视图：

```text
approvedOps
  → applyStateOps(oldSession)
  → appliedOps report
  → projectSettlements(oldSession, newSession, appliedOps)
```

正文不能显示未应用的结算；保存失败时结算也不能标记为完成。

## 8. 证据语义

结构验证只证明引用存在。语义验证还要判断：

- block 是否实际描述 op 的可见结果；
- 对白是否由正确人物说出；
- 是否引入未提供的过去事件；
- required fact 与正文是否矛盾；
- 是否出现禁用语言、旁白标签、外围双引号或未授权角色。

轻量规则可先拦截确定性错误；模糊语义审稿可调用第二次模型，但第二模型只能通过/拒绝和给出原因，不能改状态。

## 9. TurnCommitResult

提交结果必须区分生成、验证、呈现、提交与持久化错误。`playback/render` 失败不能伪装成“生成失败”；保存失败进入 `recoverable-save-error`，保留可重试事务和明确的磁盘/内存状态。
