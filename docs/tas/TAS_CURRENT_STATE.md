# TAS 当前状态

> Snapshot：2026-08-22。Owner 最新确认、实时 Git、真实调用链和测试结果优先于本快照。

## Runtime 基线

- 产品版本保持 `0.9.1`；Session contract 保持 `formatVersion: 2`。
- 当前分支：`refactor/task-03-session-v2`。
- 本轮基线 HEAD：`0d75c1faa9b32777b89cb9b7f16a2251583e5c1b`；已确认 importer 修复提交：`8579f900d322f7a76cde05426a219fc801179420`。
- 本任务不包含版本、Tag、Release、main merge、rebase、历史改写或 PR metadata 变更。

## 当前阶段

Unified Acceptance / Debugging。本轮已恢复当前六项语料的导入与 controlled production-path 验证；live-provider gate 因当前 provider 没有生成而暂停。

## 已确认的产品边界

Story Start 与自由回合都产出结构化 Runtime 状态。NarrativeEvent 描述已裁定结果，Reducer 提交永久状态，Settlement 只投影实际 `appliedOps`。Quest 支持 offered、active、completed、failed、declined；显式步骤保持顺序语义，Quest-level objective 可在没有显式步骤时承担当前目标。Retry 复用已保存的确定性结果，不重复游戏状态写入或奖励。

## 本轮完成与验收信号

- 已有 dated Wave 1 证据：共享 S1–S7 `117/117`，Playwright `63/63`。
- 当前已记录的串行 `node --test --test-concurrency=1` 为 `754/754`，发行构建与 release-tree 测试均通过；V36 修复后的 importer/library 聚焦回归为 `37/37`。
- 本轮 Quest / schema / Story Start / trigger / UI 聚焦回归 `68/68`；更宽的 Session、Reducer、Retry、Opening、UI 与文档回归 `99/99`；Quest 相关 Playwright `2/2`。
- Larion `Complete Your Initiate Trial` 现在保留精确 `mainObjective`、空 `steps`、无 synthetic/currentStepId；接受、save/reload、formal terminal progression、downstream trigger、reward once 和 Retry replay 均有证据。
- 当前六个外部验收输入由 [`TAS_ACCEPTANCE_CORPUS.json`](./TAS_ACCEPTANCE_CORPUS.json) 固定文件名、角色和 SHA-256；本任务结束后再按 Owner 授权恢复 Unified Acceptance，不自动启动真实验收。
- 当前 V35/V36 语料均可由生产 importer 精确处理；V36 `worldVoices` 保持为 inert compatibility data。详见 [`TAS_UNIFIED_ACCEPTANCE_20260822.md`](./TAS_UNIFIED_ACCEPTANCE_20260822.md)。

## 当前问题与下一步

- 本任务已处理 Quest P1 的零步骤生命周期、UI projection、schema 与回归证据；清理结论见 [`TAS_OVERENGINEERING_AUDIT_20260822.md`](./TAS_OVERENGINEERING_AUDIT_20260822.md)。
- 当前无已确认 Runtime P0/P1。四个可玩世界的 controlled Turn/save/reload 已通过；Default Alpha/Beta 的现有 authored-reference 路径保持 non-mountable。
- 下个 gate：恢复可用 provider 后完成三世界 live 5-Turn/reload/Retry，再运行新的全量 Node 与 Playwright final gate。发布、版本升版、Tag 和 PR metadata 仍由 Owner 单独授权。

详细历史快照已移入 `docs/archive/`；本文件只保留可执行的当前状态。
