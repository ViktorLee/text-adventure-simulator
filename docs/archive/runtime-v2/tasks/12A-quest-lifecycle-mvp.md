# 12A — Quest Lifecycle MVP

## 目标

独立完成 offered → active → completed/failed/declined 的任务闭环，遵循 `docs/TASK_GENERATION_SPEC.md`。

## 验收纵向切片

Bark 提出任务 → 玩家明确接受 → 目标推进 → 完成或失败 → 一次性奖励/结算 → 保存重载一致。

## 必须测试

- 提案不等于自动接受。
- 拒绝不产生隐性关系惩罚。
- 重复完成不二次奖励。
- 当前目标、任务详情和结算读取同一正式状态。
- 保存 round-trip 与 op 幂等。

## 禁止

不在本阶段实现通用关系系统或后台世界调度。
