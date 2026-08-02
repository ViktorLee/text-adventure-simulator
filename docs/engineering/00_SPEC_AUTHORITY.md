# 工程规格权威与冲突处理

本目录补充 Runtime v2 的迁移和验收，不接管现有产品专题文档的领域语义。

## 1. 领域权威

| 领域 | 权威来源 |
| --- | --- |
| 产品目标、范围、职责和暂缓项 | `docs/tas/TAS_PRODUCT_CONSTITUTION.md`、`docs/tas/TAS_ROADMAP_AND_DEFERRED.md` |
| 正文、对白、叙事呈现 | `docs/NARRATIVE_STYLE_GUIDE.md` |
| 任务生命周期和任务语义 | `docs/TASK_GENERATION_SPEC.md` |
| 世界包、External 来源导入和溯源 | `docs/WORLD_PACKAGE_SPEC.md` |
| SDL-MCP 工作方式 | `SDL.md` |
| Runtime v2 迁移、契约稳定性和阶段验收 | `docs/engineering/`、稳定 Schema、当前阶段任务 |

## 2. 冲突优先级

1. 用户在当前对话中最新确认的决定。
2. 对应领域的现有产品专题文档。
3. `12_DECISION_LOG.md` 中 accepted 决定。
4. 标为 `stable-core` 的正式 Schema、冻结回归测试与当前阶段验收条款。
5. 其他工程规格和实验 Schema。
6. 审计报告。
7. 历史代码行为和模型推断。

Schema、阶段任务和产品专题文档发生实质冲突时，不允许静默用其中一方覆盖另一方。创建 `decision-request.md`，停止冲突部分实施。

## 3. 文档性质

- 审计报告描述现状和证据，不是最终实现契约。
- 稳定 Schema 管机器边界；实验 Schema 可在对应垂直切片前调整版本。
- 阶段任务管实施范围和最低验收，不可顺手扩大。
- 当前代码中已有的正确保护应先由回归测试冻结，再允许内部替换。

## 4. External 认识边界

任何 External 字段解释必须区分：

- `explicit`：来源结构或公开证据直接支持；
- `inferred`：本项目为运行需要作出的带证据推断；
- `unresolved`：无法可靠解释。

不得把本项目映射写成 External 私有 World Engine 的官方语义。
