# AGENTS.md

本文件维护 TAS 的项目导航和资料边界。通用调查、实现、授权、验证和交付遵循全局 AGENTS.md 的任务执行标准。

## 产品北极星

最高产品与架构原则是 [AI DM First](docs/tas/TAS_PRODUCT_CONSTITUTION.md#ai-dm-first)：AI 作为 DM 理解玩家行动、按需获取事实并推动情节，系统落实和保存实际世界变化。Owner 已确认方向，尚未完成实现。

TAS 追求有小说阅读吸引力的文字冒险：让玩家自然表达行动，获得沉浸、可信的人物与因果，并愿意继续阅读和游玩；游戏快乐是工程取舍的首要体验依据。规则、裁定和结构化粒度服务游玩体验与重要后果的连续性，日常互动保留叙事弹性。

战斗升级保持回合制，方向是分别设计 Narrator 与角色对话框；具体布局、行动资源、调度与引擎尚未冻结。产品语义见 `docs/tas/TAS_PRODUCT_CONSTITUTION.md`，构思见 `docs/design/TAS_NARRATIVE_COMBAT_CONCEPT.md`。

## 按任务选读

已知文件或符号时直接定位；以下资料按当前问题选读，已读且未变化的内容直接复用。

- 项目背景：`README.md`
- 文档导航：`docs/README.md`、`docs/tas/README.md`
- 当前产品状态：`docs/tas/TAS_CURRENT_STATE.md`
- 产品语义、Authority 和不变量：`docs/tas/TAS_PRODUCT_CONSTITUTION.md`
- 优先级与延期设计：`docs/tas/TAS_ROADMAP_AND_DEFERRED.md`
- 模块、数据边界和检查入口：`docs/tas/TAS_REPOSITORY_MAP.md`
- 已记录的修复问题和相关证据：`docs/tas/TAS_REPAIR_EXECUTION_PLAN.md`；调查缺口时结合对应实现核实。
- AI DM First 后续改造、系统覆盖与领域依据：`docs/design/TAS_AI_DM_FIRST_IMPLEMENTATION_GUIDE.md`；按工作包链接选读领域审查。
- 叙事、任务、世界包或 AI 叙事测试：`docs/specs/` 对应专题
- 未实施的产品构思与 Owner 期望：`docs/design/TAS_NARRATIVE_COMBAT_CONCEPT.md`（提案与当前实现分开）
- External 设计证据：`docs/external-reference/README.md`
- SDL-MCP 的仓库接口和服务边界：`SDL.md`
- 历史调查：`docs/archive/README.md`

`text-adventure-fastpaths` 提供项目定位与检查入口；SDL 工具用法见 `sdl-mcp-agent-workflow`。

## 项目资料边界

- `worlds/`、真实 `saves/`、`sessions/`、`.private/`、`.env*`、Owner 资料、浏览器 profile、下载包和备份均为已有用户资料；未经对应任务授权，不删除、移动或改写。
- `docs/external-reference/world-packages/`、`archived-world-packages/` 与 `save-references/` 中的原始导出保留来源内容。获准替换世界包时，当前目录每个逻辑世界保留一个最新版本，旧版本归档；仅在验收输入实际变化时同步 `TAS_ACCEPTANCE_CORPUS.json` 的路径与文件校验值。
- API key、cookie、provider credential 和个人私密资料不进入提交或开发夹具。
- 需要浏览器验证时默认使用仓库隔离环境。操作 Owner 正在使用的浏览器、账户或游戏 Session，需要任务中的对应授权。

## 文档使用

当前任务决定与实时代码事实优先于文档快照。历史阶段、PM/Gate 结论、测试计数、SHA 和“下一步”只说明各自记录的范围，不自动触发新任务的验收、复核、提交或发布流程。

仅在本次工作改变文档所描述的事实时更新相关条目：Current State 记录当前状态，Roadmap 记录优先级与延期，Constitution 记录产品语义，Repair 记录相关问题及实际证据，根 `CHANGELOG.md` 记录正式发布历史。检查入口、测试族和旧实测表供按需定位，不构成默认执行清单。
