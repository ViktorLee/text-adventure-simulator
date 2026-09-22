# AGENTS.md

本文件负责 Codex 启动与任务路由。当前状态、产品语义、路线和专题契约由对应 canonical 文档维护。

## 启动

每个仓库任务先读本文件，确认现有改动；已读且未变化的资料直接复用。项目背景、文档导航和当前阶段按需分别读取 `README.md`、`docs/README.md`、`docs/tas/README.md`、`docs/tas/TAS_CURRENT_STATE.md`。SDL-MCP 的仓库接口见 `SDL.md`。

代码任务只追踪与本次改动相关的真实调用链和测试。branch、HEAD、远端、PR 与完整 diff 按基线、提交或发布需要核对；不把它们作为每次启动的固定清单。Owner 最新确认与实时仓库事实优先于文档快照。技能按需分工：`sdl-mcp-agent-workflow` 管工具，`text-adventure-fastpaths` 管 TAS 路由，`careful-repository-hotfix` 管回归敏感修复，`cost-aware-subagent-orchestrator` 只在获准委派时使用。

## 按任务补充读取

- 仓库修改、测试、Push 或发布：`docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md`
- 产品语义、不变量或 Authority：`docs/tas/TAS_PRODUCT_CONSTITUTION.md`
- 阶段优先级或延期设计：`docs/tas/TAS_ROADMAP_AND_DEFERRED.md`
- 模块 ownership、数据边界或测试族：`docs/tas/TAS_REPOSITORY_MAP.md`
- 叙事、任务、世界包或 AI 叙事测试：读取 `docs/specs/` 对应专题
- External 设计证据：`docs/external-reference/README.md` 与其路由专题
- 视觉素材、存档、历史调查：读取各目录 README 或从 `docs/archive/README.md` 进入

## 安全线

- 保持版本、Session formatVersion、PR 元数据与 Owner 决定；未经明确批准不改版本、不 Tag/Release、不合并 main、不 rebase/reset/force-push、不重写历史。
- 修改前确认用户已有改动；默认先做代码层和聚焦验证，网页实测按任务要求执行。
- 不删除或移动 `worlds/`、真实 `saves/`、`sessions/`、`.private/`、`.env*`、Owner 资料、浏览器 profile、下载包或备份。
- 不改写 `docs/external-reference/world-packages/`、`archived-world-packages/` 与 `save-references/` 中的原始导出内容；版本替换与目录整理需遵循 Owner 最新决定并同步引用。
- 正式发布历史写入根 `CHANGELOG.md`；历史材料进入 `docs/archive/`，不覆盖当前权威。
