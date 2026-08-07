# 02A — Atomic Guard MVP

## 目标

在 Session v2 迁移前建立最小生命周期屏障，消除 hydration 竞态、错误阶段混淆和明显半提交路径。完整播放/取消/恢复状态机仍留给阶段 09。

## 必读

- `src/app.js` 的 `enterPreparedSession()`、`hydrateActiveSessionFromWorld()`、`generatePreparedSessionOpening()`
- 当前 `beginTurn/stageTurn/commitTurn`
- `turn-commit-result.schema.json`

## 必须保留

- 当前 base revision/turn/updatedAt 冲突检查。
- NarrativeDraft 结构和 evidence/人物约束验证。

## 实施范围

1. 开场生成必须等待 hydration 成功或显式失败。
2. hydration 改变会话可见状态时提升 revision；纯缓存不得写回 session。
3. 每个活动会话最多一个 active transaction；提交按钮/开场生成有 busy guard。
4. 错误按 hydrate/plan/narrate/validate/present/commit/persist 分类。
5. 渲染失败不得显示为“生成失败”；已持久化回合应提示重新加载视图。
6. 明确候选 Session、持久化成功和活动内存替换的顺序；保存失败不能静默宣布完成。

## 禁止

- 不实现完整 TurnController。
- 不实现 StateOp reducer 或新规则。
- 不重写 UI 播放器。
- 不移除现有事务保护。

## 测试

- opening waits for hydration。
- hydration revision prevents stale commit。
- double opening/submit guarded。
- render error classification。
- save failure leaves recoverable state。

## 阶段出口

阶段 03–08 可以在确定性的 hydrated/guarded 生命周期上开发；完整播放恢复、abort、retry 和幂等仍由阶段 09完成。
