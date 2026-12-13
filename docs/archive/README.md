# Historical Archive

> Historical reference only.

要找某个按钮、展示或回合行为的由来，从 [体验与决定索引](../tas/DECISIONS.md) 反查。归档日期描述快照时间，里面有些交互仍在沿用。旧的阶段流程与后来已修改的设计都保留原貌以便追溯。

这里保存过去阶段的架构、执行策略、任务状态、版本基线和决策过程。内容可能已经失效，不能覆盖：

1. Owner 最新决定；
2. 实时 Git、GitHub、测试和真实调用链；
3. `docs/tas/` 当前项目权威；
4. `docs/specs/` 当前专题规范。

archive 中的文件不构成 current task queue、current roadmap 或 current implementation authority。

## Contents

- [2026-10-20 全系统代码设计审查与简化建议](TAS_CODE_DESIGN_REVIEW_20261020.md)：核心资源问题复现、主要子系统设计检查、前端与简化建议；包含可复现脚本，尚未实施修复。

- [2026-10-20 仓库结构与接手检查](TAS_HANDOFF_REVIEW_20261020.md)：本次结构观察、资料整理与剩余建议。
- [整理前当前状态完整快照](TAS_CURRENT_STATE_HISTORY_20261020.md) 与 [整理前路线完整快照](TAS_ROADMAP_HISTORY_20261020.md)：保留截至本轮的全部历史过程；现行摘要见 `docs/tas/`。

- [Repair 合并前快照](TAS_REPAIR_EXECUTION_PLAN_20260912.md) 与 [Hands-on 合并前快照](TAS_REPAIR_HANDS_ON_VALIDATION_SNAPSHOT_20260912.md)：2026-09-12 保留原始设计、评审与观察；当前台账见 [统一 Repair](../tas/TAS_REPAIR_EXECUTION_PLAN.md)。
- [2026-09-12 External/Repair/Validator 调查](repair-audit-20260912/TAS-调查报告-20260912.md) 与 [机器证据](repair-audit-20260912/evidence.json)：dated 证据，不作为后续实时状态。

- [`CHANGELOG_LEGACY.md`](./CHANGELOG_LEGACY.md)：`v0.1.0` 至 `v0.4.0` 形成过程的早期开发检查点。
- [`runtime-v2/engineering/`](./runtime-v2/engineering/)：Runtime v2 历史工程规格、迁移指南、基线和执行报告。
- [`runtime-v2/tasks/README.md`](./runtime-v2/tasks/README.md)：Runtime v2 已完成阶段任务与依赖顺序。
- [`runtime-v2/templates/`](./runtime-v2/templates/)：当时使用的阶段提示、决策和报告模板。
- [`TAS_CURRENT_STATE_HISTORY_20260822.md`](./TAS_CURRENT_STATE_HISTORY_20260822.md)：2026-08-22 前的长篇当前状态快照。
- [`TAS_ROADMAP_HISTORY_20260822.md`](./TAS_ROADMAP_HISTORY_20260822.md)：2026-08-22 前的长篇路线与延期快照。
- [`TASK_GENERATION_SPEC_20260822.md`](./TASK_GENERATION_SPEC_20260822.md)：被 Runtime contract 替换的长篇任务生成提案。
- [`TAS_KNOWN_FAILURES_RETIREMENT_20260822.md`](./TAS_KNOWN_FAILURES_RETIREMENT_20260822.md)：已退休 red-baseline harness 的历史结果与替代测试边界。
- [`TAS_QUEST_RUNTIME_ARCHAEOLOGY_AUDIT_20260816.md`](./TAS_QUEST_RUNTIME_ARCHAEOLOGY_AUDIT_20260816.md)：2026-08-16 Quest Runtime 调用链与历史代码考古。
- [`TAS_RUNTIME_EXTERNAL_ALIGNMENT_AUDIT_20260816.md`](./TAS_RUNTIME_EXTERNAL_ALIGNMENT_AUDIT_20260816.md)：2026-08-16 Runtime 与 External 行为证据的历史对照审计。
- [`TAS_OVERENGINEERING_AUDIT_20260822.md`](./TAS_OVERENGINEERING_AUDIT_20260822.md)：2026-08-22 清理审计。
- [`TAS_UNIFIED_ACCEPTANCE_20260821.md`](./TAS_UNIFIED_ACCEPTANCE_20260821.md) 与 [`TAS_UNIFIED_ACCEPTANCE_20260822.md`](./TAS_UNIFIED_ACCEPTANCE_20260822.md)：dated Unified Acceptance 执行证据。

需要恢复仍有效的约束时，先核对当前代码与 active authority，再把确认仍有效的内容迁入正确 canonical 文档；不要直接把 archive 文件当作执行指令。
