# AGENTS.md

本文件只负责 Codex 启动与任务路由。产品状态、长期语义、路线和详细协作规则由对应权威文档维护。

## 启动顺序

处理仓库任务前依次读取：

1. `README.md`
2. `docs/README.md`
3. `docs/tas/README.md`
4. `docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md`
5. `docs/tas/TAS_CURRENT_STATE.md`
6. `docs/tas/TAS_PRODUCT_CONSTITUTION.md`
7. `docs/tas/TAS_ROADMAP_AND_DEFERRED.md` 中与任务有关的章节
8. `SDL.md`
9. `CHANGELOG.md`（只在版本、发布或历史行为需要核对时）

实时 branch、HEAD、worktree、PR、diff、测试和真实调用链优先于文档快照；Owner 最新确认优先于仓库中的旧决定。推断、历史记录与已确认事实必须明确区分。

## 任务路由

- 叙事正文、对白、回合结果、预写样板或 AI 叙事指令：完整读取 `docs/specs/NARRATIVE_STYLE_GUIDE.md`。
- 任务提案、目标、分支、回合、状态、日志或结算：完整读取 `docs/specs/TASK_GENERATION_SPEC.md`。
- 世界包、世界实体、覆盖层或 External 导入：完整读取 `docs/specs/WORLD_PACKAGE_SPEC.md`。
- AI 叙事烟雾测试：读取 `docs/specs/AI_NARRATIVE_TESTING.md`。
- 游戏系统设计：先读 `docs/external-reference/README.md` 与 `docs/external-reference/DESIGN_TRANSLATION.md`，再按其路由读取相关专题。
- 视觉素材：读取 `src/assets/README.md`。
- 存档目录操作：读取 `saves/README.md`，并保护所有用户数据。
- Runtime v2 历史调查：从 `docs/archive/README.md` 进入；archive 不构成当前任务队列或实现权威。
- 仓库结构、模块 ownership、测试族与任务阅读路径：读取 `docs/tas/TAS_REPOSITORY_MAP.md`。

## 启动即生效的安全线

- 修改前确认实时 Git 基线、用户已有改动和真实调用链。
- 未经 Owner 明确批准，不修改正式版本号，不创建 Tag/Release，不合并 main，不 rebase/reset/force-push，不重写历史，不更新 PR 标题或正文。
- 默认先做代码层与聚焦验证；共享基础设施、regression signal、阶段/发布 gate 或 Owner 明确要求时才扩大验证。网页实测由 Owner 明确要求时执行。
- `CHANGELOG.md` 只记录正式发布阶段；纯文档整理不升版。
- 不删除或移动 `worlds/`、真实 `saves/`、`sessions/`、`.private/`、`.env*`、Owner 资料、浏览器 profile、下载包或备份。
- 不修改 `docs/external-reference/source-samples/` 中的原始导出内容。
- UI 应适合长时间阅读和重复操作；日常界面、命名与协作文案使用普通、轻松、直接的口吻。
- 作为 DM 时推进场景、角色、冲突与后果，保留玩家关键选择权；阶段结束时更新状态、正史、线索与待办，重大推进前建立可恢复检查点。

详细的模型、Subagent、Push、测试、浏览器、版本门禁和文档维护规则统一见 `docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md`。SDL-MCP 工作流、服务与降级规则统一见 `SDL.md`。

> Optimized tool-use workflow for agents: see [SDL.md](./SDL.md).
