# TAS 路线与延期

> Snapshot：2026-08-22。路线只描述当前队列；已完成阶段的长篇过程见 `docs/archive/`。

## NOW

1. 完成 Overengineering Cleanup：缩短 active authority、固定六项验收语料 manifest、移除已退休 known-failure harness。
2. 完成 Quest P1：Quest-level `mainObjective` 支持零显式步骤，覆盖 Story Start、trigger materialization、accept、formal terminal progression、save/reload、UI projection、schema 与 Retry 语义。
3. 运行聚焦回归并保持 `0.9.1` / Session v2；完成后等待 Owner 恢复 Unified Acceptance。

## NEXT

- 以 `TAS_ACCEPTANCE_CORPUS.json` 为输入目录，恢复 Unified Acceptance Wave 1 的跨世界、mechanics、warning-heavy、结构差异和默认 authored behavior 验证。
- 修复或由 Owner 处理 DND dangling Area refs 与 Default Alpha placement，再扩大 live/world acceptance。
- 重新核对发行树 gate；已有 Windows drive-path 失败保持独立记录，除非 Owner 批准另行处理。

## DEFERRED

- 正式发布、版本升版、Tag/Release、main 合并与 PR metadata。
- 更大范围的战斗、事件脚本、移动端体验、视觉编辑器、多玩家和 provider 扩展。
- 需要新产品决策的隐藏 planner、objective graph、自动长期编排或跨世界迁移设计。

## 归档入口

旧路线、完成史和长篇设计提案分别见 `docs/archive/TAS_ROADMAP_HISTORY_20260822.md`、`docs/archive/TAS_CURRENT_STATE_HISTORY_20260822.md` 与 `docs/archive/TASK_GENERATION_SPEC_20260822.md`。
