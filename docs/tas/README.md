# TAS 当前项目权威

本目录维护当前产品状态、长期语义、路线与仓库导航。通用任务执行遵循全局 AGENTS.md；历史流程和检查记录不作为新任务的默认要求。

## 按任务选读

按根 `AGENTS.md` 的任务路由选读本目录的权威文件，已读且未变化的内容直接复用。只有涉及验收输入时读取 `TAS_ACCEPTANCE_CORPUS.json`；`docs/specs/` 按具体任务选择，`docs/archive/` 只作历史证据。

## 文件职责

| 文件 | 唯一职责 |
| --- | --- |
| `TAS_CURRENT_STATE.md` | 当前能力、最新方向、真实缺口与验收边界；历史过程链接到 archive |
| `TAS_PRODUCT_CONSTITUTION.md` | 长期产品语义、Authority、不变量与冻结原则 |
| `TAS_ROADMAP_AND_DEFERRED.md` | NOW、NEXT 与延期设计 |
| `TAS_REPOSITORY_MAP.md` | 稳定仓库结构、模块 ownership、数据流与测试族 |
| `TAS_ACCEPTANCE_CORPUS.json` | 当前验收语料与 active development input 的可复核 manifest |

专题规范位于 `docs/specs/`，External 证据位于 `docs/external-reference/`，历史材料位于 `docs/archive/`。正式发布历史属于根 `CHANGELOG.md`。

最新方向已整合到 Product Constitution；[回合制叙事战斗构思](../design/TAS_NARRATIVE_COMBAT_CONCEPT.md) 保存尚未实施的方案和 Owner 期望。当前状态与路线只维护摘要，2026-10-20 整理前的长篇记录分别见 [状态历史](../archive/TAS_CURRENT_STATE_HISTORY_20261020.md) 和 [路线历史](../archive/TAS_ROADMAP_HISTORY_20261020.md)。首次接手先读当前状态，再按 Repository Map 定位；无需通读历史快照。

涉及既有修复问题时查阅 [TAS 统一修复、调查补充与实测计划](TAS_REPAIR_EXECUTION_PLAN.md)，按需定位 F/HS 台账、Validator 实证与 RT/UI 记录。历史 Gate 结论按原范围保留；新任务无需自动重跑旧清单或进入 PM 复核流程。
