# TAS 当前项目权威

本目录维护当前产品状态、长期语义、路线、协作规则与仓库导航。实时 Git、真实调用链和 Owner 最新决定优先。

## 一分钟 active bootstrap

依次读取 `TAS_CURRENT_STATE.md`、`TAS_PRODUCT_CONSTITUTION.md`、`TAS_ROADMAP_AND_DEFERRED.md`、`TAS_COLLABORATION_AND_EXECUTION_RULES.md`、`TAS_REPOSITORY_MAP.md`。只有涉及验收输入时读取 `TAS_ACCEPTANCE_CORPUS.json`；`docs/specs/` 按具体任务选择，`docs/archive/` 只作历史证据。

## 文件职责

| 文件 | 唯一职责 |
| --- | --- |
| `TAS_CURRENT_STATE.md` | 当前阶段、最近完成、玩家变化、阻塞项、验收状态与下一授权 |
| `TAS_PRODUCT_CONSTITUTION.md` | 长期产品语义、Authority、不变量与冻结原则 |
| `TAS_ROADMAP_AND_DEFERRED.md` | NOW、NEXT 与延期设计 |
| `TAS_COLLABORATION_AND_EXECUTION_RULES.md` | Codex 协作、Git safety、测试、浏览器、版本与发布 gate |
| `TAS_REPOSITORY_MAP.md` | 稳定仓库结构、模块 ownership、数据流与测试族 |
| `TAS_ACCEPTANCE_CORPUS.json` | 当前验收语料与 active development input 的可复核 manifest |

专题规范位于 `docs/specs/`，External 证据位于 `docs/external-reference/`，历史材料位于 `docs/archive/`。正式发布历史属于根 `CHANGELOG.md`。

当前修复与实测统一进入 [TAS 统一修复、调查补充与实测计划](TAS_REPAIR_EXECUTION_PLAN.md)：F/HS 台账、Validator 实证、补充工作包、RT/UI 验收与实际执行记录只在该处维护。合并前文档与调查证据归档；Gate 状态仍由 Current State 和 PM/Owner 决定。
