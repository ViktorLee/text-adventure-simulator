# TAS 当前状态

> Snapshot：2026-08-22。Owner 最新确认、实时 Git、真实调用链和测试结果优先于本快照。

## Runtime 基线

- 产品版本保持 `0.9.1`；Session contract 保持 `formatVersion: 2`。
- 当前分支：`refactor/task-03-session-v2`。
- 当前已确认 HEAD：`2f98fde991a069dd4ce28edbe33d3cc2b3066e72`；importer 修复提交：`8579f900d322f7a76cde05426a219fc801179420`。
- 本任务不包含版本、Tag、Release、main merge、rebase、历史改写或 PR metadata 变更。

## 当前阶段

Unified Acceptance 已完成，结果为 **PASS**。当前无已确认 Runtime P0/P1；下一个 gate 是 Owner hands-on acceptance。

## 已确认的产品边界

Story Start 与自由回合都产出结构化 Runtime 状态。NarrativeEvent 描述已裁定结果，Reducer 提交永久状态，Settlement 只投影实际 `appliedOps`。Quest 支持 offered、active、completed、failed、declined；显式步骤保持顺序语义，Quest-level objective 可在没有显式步骤时承担当前目标。Retry 复用已保存的确定性结果，不重复游戏状态写入或奖励。

## Unified Acceptance 结果

- Larion、DC x Marvel、Dominion 均完成 Turn 0、5 个 ordinary Turns、save/reload 与 post-reload Turn，三世界 live matrix 全部通过。
- 三个世界的 save/reload 与 post-reload 连续性全部通过。
- DC x Marvel live Narrative Retry 通过；ordinary committed Retry 的 plan-kind 缺陷已由 `2f98fde991a069dd4ce28edbe33d3cc2b3066e72` 修复并有聚焦回归。
- 最终 Node：`754/754`；最终 Playwright：`63/63`。
- 最终 live matrix 无 fallback，`narrativeGenerationOk=true`；未再次出现 provider timeout，未触发 provider Abort，bridge 已恢复 `busy=false`。
- 当前六个外部验收输入由 [`TAS_ACCEPTANCE_CORPUS.json`](./TAS_ACCEPTANCE_CORPUS.json) 固定文件名、角色和 SHA-256；验收 JSON 继续作为仓库外部输入。
- External/Heroes `heroesVersion` 为原样保留的来源 provenance；导入兼容性由既有结构校验决定。V36 `worldVoices` 继续作为 inert compatibility data。完整记录见 [`TAS_UNIFIED_ACCEPTANCE_20260822.md`](./TAS_UNIFIED_ACCEPTANCE_20260822.md)。

## 下一步

- 当前 gate：Owner hands-on acceptance。
- Release、版本升版、Tag、main merge 与 PR metadata 仍需 Owner 单独授权。

详细历史快照已移入 `docs/archive/`；本文件只保留可执行的当前状态。
