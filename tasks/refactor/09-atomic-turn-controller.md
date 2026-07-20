# 09 — Atomic Turn Controller

## 目标

在 02A 生命周期屏障上建立完整回合状态机，使生成、验证、播放、提交、保存、取消、重试和恢复成为可观察、幂等的事务。

## 必读

- target architecture 状态机
- `src/app.js` 当前提交/渲染/保存调用链
- A07/A08/A09

## 允许修改

- `src/runtime/turn-controller.js`
- `src/app.js` 调用层
- save adapter 和 integration tests

## 禁止

- 不在 controller 内实现规则或 DOM 细节
- 不先改 session 再“尽力保存”
- 不允许并行 active transaction

## 实施步骤

1. 接管并删除 02A 临时 guard 的重复路径，实现单一状态机和 abort token。
2. resolution、draft、presentation、commit 分层。
3. stale revision、重复 click 和 switch session。
4. 保存失败保持 recoverable transaction。
5. 事务恢复和放弃有审计。
6. 将 UI 需要的状态作为事件/selector 输出。

## 必须新增或冻结的测试

- Narrative invalid。
- stale commit。
- double submit。
- save failure + retry。
- abort/switch session。
- transaction/op idempotency。

## 阶段门禁

全量 tests；integration suite；不需要完整 UI E2E，但至少用 fake presentation adapter。

## 阶段出口

任何失败都不会造成 UI、内存和磁盘三者分裂；控制器可由 UI 单一调用。

## 建议提交

1. `feat: add atomic turn controller`
2. `refactor: route world turns through controller`
3. `test: cover failure recovery and concurrency`
