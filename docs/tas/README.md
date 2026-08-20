# TAS 当前项目权威

本目录是当前产品状态、长期语义、路线、仓库结构与协作规则的唯一动态入口。

## 读取顺序

1. `TAS_COLLABORATION_AND_EXECUTION_RULES.md`
2. `TAS_CURRENT_STATE.md`
3. `TAS_PRODUCT_CONSTITUTION.md`
4. `TAS_ROADMAP_AND_DEFERRED.md` 的相关章节
5. `TAS_REPOSITORY_MAP.md`（涉及代码、数据、测试、发布或文档定位时）
6. 实时 Git / GitHub / 调用链

Owner 最新决定优先于文档；实时仓库事实优先于状态快照。

## 唯一职责

| 文件 | 唯一职责 |
| --- | --- |
| `TAS_CURRENT_STATE.md` | 当前阶段、最近完成、玩家变化、当前问题、验收状态、真实基线与下一阶段授权 |
| `TAS_PRODUCT_CONSTITUTION.md` | 长期产品语义、Authority、不变量和 Owner 冻结原则 |
| `TAS_ROADMAP_AND_DEFERRED.md` | NOW / NEXT / COMPLETED / DEFERRED、长期优先级与延期设计记忆 |
| `TAS_COLLABORATION_AND_EXECUTION_RULES.md` | Codex 协作、Git safety、模型与 Subagent、测试、浏览器、版本/发布 gate、文档维护 |
| `TAS_REPOSITORY_MAP.md` | 稳定仓库结构、模块 ownership、数据流、测试族与任务阅读路径 |
| `TAS_UNIFIED_ACCEPTANCE_20260821.md` | Unified Acceptance Wave 1 的 dated world/system/live/UI/infrastructure 证据与门禁结论 |

同一动态事实只在对应文件维护。正式发布历史属于根 `CHANGELOG.md`；专题技术规范属于 `docs/specs/`；External 证据属于 `docs/external-reference/`；过去阶段材料属于 `docs/archive/`。

完整文档导航见 [`../README.md`](../README.md)。
