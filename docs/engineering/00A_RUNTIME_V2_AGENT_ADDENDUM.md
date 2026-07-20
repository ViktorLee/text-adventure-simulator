# Runtime v2 大修 Agent 增量规范

本文件是现有仓库根 `AGENTS.md` 的补充，不替代它。Codex 必须先读取仓库当前的 `AGENTS.md`、`SDL.md` 以及按任务路由要求读取的产品专题文档，再读取本文件和当前阶段任务。

## 1. 适用范围

仅在执行 `tasks/refactor/` 中的 Runtime v2 大修任务时生效。普通内容修改、世界包维护和非大修工作继续按现有根 `AGENTS.md` 路由。

## 2. 文档职责

- `docs/PROJECT_BRIEF.md`：产品目标、范围和已确认架构职责。
- `docs/NARRATIVE_STYLE_GUIDE.md`：正文、对白和玩家可见叙事语义。
- `docs/TASK_GENERATION_SPEC.md`：任务生命周期和任务系统语义。
- `docs/WORLD_PACKAGE_SPEC.md`：世界包、External 来源导入和溯源语义。
- `docs/engineering/`：Runtime v2 迁移、契约稳定级别、阶段计划和验收。

工程 Schema 或任务单若与现有产品专题文档冲突，不得自行选择一边；创建决策请求并停止冲突部分的实施。

## 3. 每个大修会话启动清单

1. 调用 SDL-MCP `repo.status`，按 `SDL.md` 处理索引和服务状态。
2. 完整读取仓库根 `AGENTS.md`。
3. 读取 `docs/engineering/00_SPEC_AUTHORITY.md`、`docs/engineering/01_BASELINE_AND_SCOPE.md`、当前阶段任务文件。
4. 按任务涉及领域补读现有产品专题文档。
5. 报告 Git 状态、HEAD、标签、工作区修改和已启用 Skill。
6. 先给出调用链、修改文件、风险和测试计划；任务要求分析时不得编辑产品代码。

## 4. Skill 约束

- 继续遵循 `sdl-mcp-agent-workflow`。
- `text-adventure-fastpaths` 不能缩减任务列出的测试、浏览器 E2E、迁移验证或独立复审。
- 用户已明确要求 UI 与浏览器实测属于大修范围。
- “同范围明显问题”仅限任务单的 `允许附带修复`；其他问题记录到延期清单。
- 会改变架构、测试语义、依赖、技术栈或数据格式的其他 Skill 不得隐式使用。

## 5. 持续架构边界

- 持久状态只由白名单 `StateOp` 经纯 reducer 修改。
- `settlements` 从已应用 StateOp 与状态差异投影，不由模型自由编写。
- 世界模板与会话动态实例分离；模板 hydration 不能覆盖已提交实例事实。
- External 包是来源输入，未知私有语义必须标为 `inferred` 或 `unresolved`。
- 核心运行时不得包含单一世界特判。
- UI、旁白、对白、结算和来源文本分层处理。
- `app.js` 不再承载新增核心规则。
- 不迁移生产前端技术栈。

## 6. 现有保护的迁移原则

`beginTurn()`、`stageTurn()`、`commitTurn()` 当前已有快照、revision 检查、结构化正文、人物约束和 evidence 引用验证。Runtime v2 可以替换这些函数和 API，但必须先冻结其可观察保护，并由等价或更强的回归测试证明没有丢失。

不得因“旧运行时规则闭环不足”而删除已有并发与叙事验证保护。

## 7. 测试与提交

- 默认 `node --test` 始终保持绿色。
- 旧实现已知失败使用独立 expected-failure harness；修复时把场景迁入普通回归测试。
- 禁止删减断言、跳过测试或修改测试语义来掩盖失败。
- 每阶段至少拆为冻结测试、实现、文档/迁移三个可审查提交。
- 一次 Codex 会话只处理一个阶段。

## 8. 完成报告

必须列出完成项、未完成项、修改文件、架构决定、全部测试命令和结果、浏览器实测、迁移与回滚影响、延期发现、Git 状态和 SDL usage stats。
