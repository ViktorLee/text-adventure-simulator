# 大修决策日志

状态：`accepted`、`proposed`、`rejected`、`superseded`。

## 已接受

| ID | 状态 | 决定 |
| --- | --- | --- |
| D-001 | accepted | 基线使用正式 `v0.8.0` / commit `4e78687...`。 |
| D-002 | accepted | External 转换功能保留，但定位为来源导入、带证据的本项目映射和兼容验证；不承诺直接可玩，也不宣称复刻 External 私有运行时语义。 |
| D-003 | accepted | 核心运行时不得包含 Larion 专属分支。 |
| D-004 | accepted | 主会话规则简化为“体验重点”和“游戏强度”两项。 |
| D-005 | accepted | 状态只由白名单 StateOp + reducer 修改；Narrator 不写状态。 |
| D-006 | accepted | UI 浏览器实测属于本次大修范围。 |
| D-007 | accepted | 保留无框架生产前端；允许在 E2E 阶段引入固定版本、仅开发用途的浏览器测试依赖。 |
| D-008 | accepted | 每次 Codex 只做一个阶段，禁止一口气完成整套路线。 |
| D-009 | accepted | `settlements` 改为已应用 StateOp 的派生视图。 |
| D-010 | accepted | UI、叙事语言和世界来源语言分离。 |
| D-011 | accepted | 保留当前 begin/stage/commit 的可观察事务和叙事验证保护；允许替换实现，不允许无测试丢失保障。 |
| D-012 | accepted | r1/r2 的 External 认识边界正式取代早期对 Prompt scope、location 和 Story Start 私有语义的推测。 |
| D-013 | accepted | 工程规格不覆盖仓库根 AGENTS.md，只提供增量大修路由。 |
| D-014 | accepted | 契约分 stable-core、provisional-core、experimental；阶段 02 不一次冻结全部契约。 |
| D-015 | accepted | JSON Schema 负责局部形状，确定性 validator 计算并最终裁定 Playable；声明状态必须可重算。 |
| D-016 | accepted | Narrator 可提出严格白名单低权限 proposedObservations，机械和权威状态仍必须预批准。 |
| D-017 | accepted | Atomic Turn 拆为阶段 02A 生命周期屏障和阶段 09 完整状态机。 |
| D-018 | accepted | 默认 node --test 始终绿色；已知失败使用独立 expected-failure harness。 |
| D-019 | accepted | Quest、Relationship、Live World 拆分；Live World 暂不作为发布硬门。 |

## 待裁定

| ID | 状态 | 问题 | 默认建议 |
| --- | --- | --- | --- |
| D-101 | proposed | 已发布远端是否需要改写 Git 历史以移除私人 Changelog 内容？ | 先确认分发范围，不自动强推。 |
| D-102 | proposed | 随机检定使用可见骰子还是隐藏确定性 PRNG？ | MVP 使用会话 seed + 可审计 roll，UI 可隐藏细节。 |
| D-103 | proposed | 世界版本兼容采用 semver 还是显式 migration map？ | 以显式 migration map 为权威，semver 仅提示。 |
| D-104 | proposed | 旧错误正文冲突的用户修复 UI 本轮做到什么程度？ | 先做只读诊断和选择式覆盖，不做全文编辑器。 |
| D-105 | proposed | Player package 是否包含工程 docs/tests？ | 分 Player 与 Developer 两类包。 |

## 更新格式

新增决定必须记录日期、提出者、理由、受影响任务和 Schema。Codex 不得把自己的实现偏好直接写成 accepted。
