# AGENTS.md

本文件是 Codex 协作规范入口。新会话只自动读取本文件时，也必须按下面的启动清单补读项目文档。其他 agent 专用入口如果存在，应只指向本文件和 `SDL.md`，避免复制规则造成漂移。

## 启动清单

处理本项目任务前，先读取这些活跃文档：

1. `README.md`：项目入口和 UI 原型预览方式。
2. `docs/tas/README.md`：TAS 当前动态权威入口和读取顺序。
3. `docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md`：当前 Push、模型、Subagent、测试、浏览器和文档维护规则。
4. `docs/tas/TAS_CURRENT_STATE.md`：当前阶段交接；其中的 branch、HEAD、PR 或实现状态与实时 Git/GitHub 冲突时，以实时仓库事实为准。
5. `docs/tas/TAS_PRODUCT_CONSTITUTION.md`：长期产品语义和 Authority 原则。
6. `docs/tas/TAS_ROADMAP_AND_DEFERRED.md`：按当前任务读取相关路线和延期设计章节。
7. `SDL.md`：SDL-MCP 工作流、服务脚本和恢复规则。
8. `CHANGELOG.md`：只用于判断正式产品版本与已发布行为历史；历史源码使用 Git 提交与版本标签查看。

9. 按任务需要再读取以下专题规范：

- 执行 `tasks/refactor/` 下的 Runtime v2 大修任务时，必须先读取 `docs/engineering/00A_RUNTIME_V2_AGENT_ADDENDUM.md`、`docs/engineering/00_SPEC_AUTHORITY.md` 和当前任务文件；其中内容只补充本文件，不替代现有项目规则。
- `src/assets/README.md`：接入或调整视觉素材时读取。
- `docs/NARRATIVE_STYLE_GUIDE.md`：新增、修改或评审剧情正文、人物对白、回合结果、预写样板或 AI 叙事指令时必须完整读取；其中的硬性边界和验收清单必须用于实施与验证。
- `docs/TASK_GENERATION_SPEC.md`：新增、修改或评审任务提案、目标、分支、任务回合、状态更新、任务日志、任务结算或任务生成指令时必须完整读取；生成结果必须通过其中适用的验证门和回归场景。
- `docs/WORLD_PACKAGE_SPEC.md`：新增、转换、修改或评审世界包、世界实体、世界覆盖层或 External 导入流程时必须完整读取；转换结果必须通过来源重组、实体引用和文件哈希验证。
- 设计或优化游戏系统时，先读 `docs/external-reference/README.md` 和 `docs/external-reference/DESIGN_TRANSLATION.md`，再按其中的任务路由只读相关专题；不要默认通读全部资料。
- 只有资料库的停止条件被触发、资料版本可能失效，或用户明确要求时，才重新访问 External 或外部 Wiki。

## 事实优先级

1. 用户最新确认的决定。
2. 实时 branch、HEAD、worktree、PR、diff、测试和真实调用链。
3. 当前会话的正史和状态。
4. 本项目文档中的已确认决定。
5. External世界 的规则和参考资料。
6. Codex 的推断。

推断、传闻和已确认事实必须明确区分。

## Codex 工作规则

- 作为 DM 推进场景、角色、冲突和后果。
- 保留玩家选择权，不替玩家决定关键行动。
- 阶段结束时更新状态、正史、未决线索和待办。
- 发现资料冲突时列出冲突并请求用户裁定。
- 重大推进前创建检查点，保证会话可恢复。
- 会话可以包含直白详细的色情、恐怖、暴力、犯罪和心理压迫内容；具体边界写入会话文件。

## 协作偏好

- 项目界面、命名、说明和日常协作文案默认采用普通、生活化、轻松直接的口吻。构建世界时，只有该世界明确要求史诗感，才对对应世界内容使用史诗化表达。
- 用户最新指示已经明确目标时直接实施；资料库用于补全设计风险和相邻问题，不把工作退回成 External 功能复刻或泛泛方案讨论。
- 用户只指出一个界面或系统问题时，检查同类位置和相邻流程，在同一范围内一并处理明显一致性问题。
- 截图上的箭头、框选、删除线和短评按具体设计反馈理解，结合当前代码推断最小完整改法；只有缺失选择会显著改变结果时才询问。
- 优先给出一个符合当前项目约束的推荐实现。仅在用户要求探索方案，或多个方向存在重大且不可逆差异时展开候选比较。
- 不要求用户重复已经写入项目文档的目标、排除项和设计理由。
- 最终回复以完成结果、验证状态和版本状态为主，保持简洁。
- 主动验证采用最快速的最小必要流程，优先运行与本次改动直接相关的语法、格式和聚焦测试；完整视觉验收与全量回归由用户执行，用户明确要求时再扩大验证范围。

## 开发规则

- 当前产品状态、原则、路线和暂缓范围以 `docs/tas/` 中对应权威文件为准。
- UI 适合长时间阅读和重复操作。
- 技术栈确定后再引入框架、数据库和复杂抽象。
- 预览 UI 原型时遵循 README 的本地 HTTP 服务规则。
- 默认只进行代码层验证，不自动打开网页测试；仅在用户明确要求时进行网页实测。
- 产品版本遵循三段 Semantic Versioning，例如 `v0.6.0`。普通开发提交不发布版本；一组相关改动完成并形成可验收阶段时递增次版本，已发布阶段的必要修复递增补丁版本。
- 版本提醒是强制收尾检查：当一组相关改动形成可验收收口、用户表示暂时收口或准备提交推送，或当前代码相对最近正式标签已经积累用户可感知的产品行为变化时，Codex 必须核对当前正式版本、最近标签及标签后的改动，并在最终回复中主动说明是否应升版及建议的目标版本；纯文档改动应明确说明无需升版。未经用户明确要求，不自动修改版本号、创建发布提交或标签。
- `CHANGELOG.md` 只记录正式发布的产品阶段，不记录纯文档整理、开发过程或每个局部修补。发布时创建发布提交和同名标签；禁止再创建 `archives/` 完整目录副本。
- 发布时，`src/index.html` 中的可见版本号、CSS 缓存参数和 JS 缓存参数必须与目标标签完全一致。
- 未发布的当前产品/UI 状态与玩家变化写入 `docs/tas/TAS_CURRENT_STATE.md`；长期 UI 产品语义写入 `TAS_PRODUCT_CONSTITUTION.md`、`TAS_ROADMAP_AND_DEFERRED.md` 或相应专题规范；已正式发布的 UI 行为历史写入 `CHANGELOG.md`；`README.md` 只保留稳定入口和启动说明。不要复制同一动态状态到多份文件。

## 权威文档

- `README.md` 只做入口索引和预览说明。
- `docs/tas/` 管当前状态、长期产品语义、路线、延期设计和动态协作规则。
- `docs/NARRATIVE_STYLE_GUIDE.md` 管正文、对白、回合结构、叙事与系统分层及 AI 叙事输出标准。
- `docs/TASK_GENERATION_SPEC.md` 管任务生成、运行、生命周期、信息可见性、状态投影和自动验收标准。
- `docs/WORLD_PACKAGE_SPEC.md` 管世界包、实体格式、覆盖层、来源溯源和 External 转换流程。
- `SDL.md` 管 SDL-MCP 工作流。
- `CHANGELOG.md` 管产品版本和产品行为变化；纯文档整理不递增产品版本。
- `tasks/refactor/` 和 `docs/archive/` 只保存历史任务、状态与实施证据。
- `src/assets/README.md` 管视觉素材约定。

> Optimized tool-use workflow for agents: see [SDL.md](./SDL.md).

## Runtime v2 与当前开发阶段

`tasks/refactor/`、`docs/archive/` 和历史执行报告只用于理解既有设计与已完成工作，不构成当前任务队列。分支名也只用于定位分支，不用于推断当前开发范围。

1. 开始仓库任务时，以实时 branch、HEAD、worktree、PR、当前用户任务和 `docs/tas/TAS_CURRENT_STATE.md` 确认当前基线。
2. 修改前调查本任务真实调用链和数据来源；不要因为历史 Task 名称顺手重做已完成模块。
3. 一次运行可以完成多个紧密相关、依赖清楚的修改，优先拆成独立可审阅 commit；不要自动进入下一项无关开发阶段。
4. 默认先跑聚焦验证；只有共享基础设施受影响、出现 regression signal、阶段收口、发布 gate 或用户明确要求时才扩大到全量测试。
5. UI 视觉验收默认由用户手工完成；Codex 负责结构、行为和必要的聚焦自动化验证。
6. 未经用户明确批准，不修改正式版本号、不创建 Tag、不发布、不合并 main、不 rebase/reset/force-push、不重写历史、不更新 PR 标题或正文。
7. push 前检查 diff、测试和 worktree；push 后确认 local HEAD 与 remote HEAD 一致并停止。
