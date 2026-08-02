# TAS 项目权威文档

本目录是 TAS 当前产品状态、路线、长期语义与协作规则的唯一动态文档入口。

## 读取顺序

1. `TAS_COLLABORATION_AND_EXECUTION_RULES.md`
2. `TAS_CURRENT_STATE.md`
3. `TAS_PRODUCT_CONSTITUTION.md`
4. `TAS_ROADMAP_AND_DEFERRED.md` 的相关章节
5. 实时 Git / GitHub / Codex branch、HEAD、worktree、PR、commit、diff、测试和真实调用链

当前 Owner 明确决定优先于文档；实时代码事实优先于状态快照。

## 文件职责

| 文件 | 职责 | 何时更新 |
| --- | --- | --- |
| `TAS_COLLABORATION_AND_EXECUTION_RULES.md` | Push、模型、Subagent、测试、浏览器和文档维护规则 | Owner 明确改变协作规则时 |
| `TAS_CURRENT_STATE.md` | 当前阶段、最近完成、玩家变化、已验证基线、当前问题与下一步 | 阶段实现提交完成后、最终 docs commit 与 push 前；或 Owner 改变当前方向时 |
| `TAS_PRODUCT_CONSTITUTION.md` | 长期产品语义、Authority 与不可轻易逆转的原则 | Owner 明确改变长期语义时 |
| `TAS_ROADMAP_AND_DEFERRED.md` | NOW/NEXT/COMPLETED/DEFERRED、优先级与详细设计记忆 | 阶段、优先级或延期设计发生明确变化时 |

不要在 `AGENTS.md`、`README.md`、`CHANGELOG.md` 或其他专题规范中复制当前阶段、当前 SHA 和下一任务。

## 与其他文档的关系

- `AGENTS.md`：根目录启动路由和仓库级协作入口；必须指向本目录。
- `README.md`：稳定项目入口和运行说明。
- `CHANGELOG.md`：正式发布历史，不代表未发布阶段或当前路线。
- `docs/NARRATIVE_STYLE_GUIDE.md`：叙事正文与输出规范。
- `docs/TASK_GENERATION_SPEC.md`：任务生成和生命周期专题规范。
- `docs/WORLD_PACKAGE_SPEC.md`：世界包和转换专题规范。
- `docs/external-reference/`：参考证据库，不构成 TAS 待办。
- `tasks/refactor/`：历史任务与实施证据，不构成当前执行队列。

## 旧文件处置

- `docs/PROJECT_BRIEF.md`：仍有效的长期原则和延期范围已经整合进本目录；原文件删除，避免保留第二套路线。
- `docs/engineering/REFACTOR_STATUS.md`：迁移为 `docs/archive/REFACTOR_STATUS_TASK14.md`，只保存历史快照。
- `CHANGELOG.md`：保留，不删除；收缩为正式发布历史。

## 维护边界

更新时只修改受到新事实或 Owner 决定影响的部分：

- 不把 Codex 报告直接写成已确认事实；
- 不复制同一动态状态到多份文件；
- 不删除仍有设计价值的历史细节；
- 不修改原始 External 导出；
- 文档整理本身不修改产品版本号。
