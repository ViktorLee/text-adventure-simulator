# 契约稳定级别

阶段 02 不一次冻结全部 Runtime v2 设计。每份契约必须声明稳定级别。

## stable-core

用于首个垂直切片“药水使用 → 真实状态变化 → 持久化重载一致”，变更需要显式 migration 或兼容适配：

- Session envelope：`format`、`formatVersion`、`sessionId`、唯一权威 `session.revision`、`transactions.lastTransactionId`、`transactions.appliedOpIds`；`transactions` 不保存第二份 revision。
- StateOp 公共 envelope 与首批 `resource.adjust`、`inventory.adjust`。
- TurnIntent 最小 envelope，`contractVersion = 1`。
- TurnResolution 最小 ruling、approvedOps 和 narrative contract 引用。
- TurnCommitResult：提交、持久化和错误分类结果。

## provisional-core

首个切片需要，但仍允许在阶段 03–05 内以版本升级调整：

- Session 的完整 actor/location/quest/canon 分区。
- NarrativeDraft 基础 block/evidence。
- 其他 StateOp 种类。

## experimental

必须保留独立版本和变更窗口，不能在阶段 02 宣称“无 unresolved TODO”：

- `proposedObservations` 扩展。
- StoryStartIR。
- WorldIR。
- CompatibilityReport。
- 关系、任务完整生命周期和 Live World 扩展。

每个实验契约提升为 stable 前，必须至少通过一个真实垂直切片、正反夹具和持久化 round-trip。
