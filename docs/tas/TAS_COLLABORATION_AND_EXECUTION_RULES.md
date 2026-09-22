# TAS_COLLABORATION_AND_EXECUTION_RULES.md

> 本文件保存会随 Owner 协作偏好、模型能力和开发流程变化而更新的本地执行规则。
> 固定路径：`docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md`。由 Codex 可见；只有 Owner 明确改变规则时才修改。

# 1. 冲突优先级

产品决定与优先级：

1. 当前任务中 Owner 的明确决定；
2. `docs/tas/TAS_CURRENT_STATE.md` 记录的最新 Owner 决定；
3. `docs/tas/TAS_PRODUCT_CONSTITUTION.md`；
4. `docs/tas/TAS_ROADMAP_AND_DEFERRED.md`；
5. 其他仓库文档和历史任务。

代码事实：

- 实时 branch、HEAD、worktree、PR、commit、diff、测试与真实调用链优先于所有文档；
- `docs/tas/TAS_CURRENT_STATE.md` 是导航地图，不是仓库镜像；
- 历史 branch 名、Task 名和 Codex 报告不能单独证明当前范围或完成状态。

# 2. Owner 可见性

项目不能变成“AI 自动决定下一阶段，Owner 只看到 commit”。

工程依赖、实现细节和测试策略可以由代理整理；产品阶段、体验方向、优先级和明显用户可见语义必须让 Owner 看见并保有最终决定权。

需要 Owner Checkpoint 的情况：

- 大阶段切换；
- 方向分叉；
- 明显用户可见机制；
- 产品语义变化；
- 大幅 UI / 交互变化；
- 兼容或不可逆数据处理；
- 版本、发布、Tag、main 合并；
- 连续多轮技术开发后需要重新对齐。

普通局部实现细节不频繁询问。

# 3. 修改前调查

任何代码修改前，先确认现有 worktree 改动，沿已知路径精确读取相关代码与权威数据源，确定本次最小改动和直接验收依据。只有任务涉及指定基线、提交、Push 或 PR 时才核对 branch、HEAD、remote HEAD 与 PR；只有受影响的产品语义、Authority、接口或文件边界需要决定时才冻结相应契约。不顺手重构无关模块。

# 4. Push 默认规则

Owner 已授权 Push 的阶段收口：

1. 完成实现和测试；
2. 创建独立 implementation commit；
3. 取得 implementation SHA；
4. 阶段状态或路线确有变化时更新对应文档，并记录已验证的 implementation baseline；
5. 有文档改动时创建独立 docs commit；
6. 一次 push 本次获批的 commit；
7. 确认 `local HEAD == remote HEAD`；
8. 停止，或进入已经明确批准的下一 substage。

实现已经先 push 时，允许随后单独创建并 push docs commit；不 amend，不 reset/rebase。Current State 仍只记录 implementation baseline，不记录 docs commit 自身，也不为追逐 final HEAD 再创建额外提交。

只有发现当前提交本身不适合进入远端的实质问题时，才中断 push，例如：

- 新增关键测试失败；
- Authority 契约仍错误或未冻结；
- 存档、迁移或数据完整性存在破坏风险；
- diff 混入秘密、生成垃圾、原始 External 导出或无关修改；
- branch、worktree 或 remote 状态异常；
- 需要执行 Owner 尚未批准的高风险操作。

以下情况默认不阻止 push，可使用后续小 commit 修补：

- 普通 bug；
- 已知但不影响本次核心验收的缺口；
- 非阻塞 warning；
- 起始提交可复现且定义相同的基线失败；
- 延期功能未实现；
- 局部 UI 或文案问题。

Push 前检查 diff、测试和 worktree；Push 后确认 local HEAD == remote HEAD，然后停止。

# 5. 未经明确批准禁止

- 修改产品版本号；
- 创建 Tag；
- 发布；
- merge main；
- rebase/reset/force-push；
- 重写历史；
- 修改 PR 标题或正文；
- 修改原始 External 导出；
- 访问、控制或读取 Owner 正在使用的浏览器、桌面、账户或当前游戏 Session。

浏览器自动化只允许在仓库已有的隔离测试环境中，并且任务确实需要。
最终视觉与体验验收由 Owner 完成。

# 6. Usage、模型与 Subagent

目标是少重复探索、少重复验证，并让委派结果可审阅。主代理只调查当前任务需要的调用链，保留产品语义、Authority、共享契约、接口、提交和发布决定。

仅在当前任务或仓库指令明确授权委派，且子任务边界清楚、收益超过交接成本时使用子代理。项目子代理固定使用 `gpt-5.6-luna`，推理档位由子任务需要在 `high`、`xhigh`、`max` 中选择；不自动换用其他模型。Luna 无法承担的未冻结决策交回主代理。主代理模型由 Owner 手动指定，本规则不作固定。

委派时明确文件所有权、验收证据和停止条件；避免多人重复扫描同一调用链或运行同一套全量测试。模型和用量只报告工具实际返回的值，不估算节省。

# 7. 测试策略

先选一项能直接检验改动的聚焦检查；有具体风险信号或明确 gate 时追加受影响测试。共享核心或多个子系统变化时评估实际影响范围；只有聚焦检查不能覆盖风险、出现回归信号、阶段收口、发布 gate 或 Owner 明确要求时才运行完整测试。避免重复运行同一套检查。

# 8. Prompt 与报告语言

产品讨论、任务说明、验收条件和最终报告默认使用中文，以提高信息密度、减少 Token 和误解。

代码标识、命令、路径、schema、测试名和 commit message 保留英文。

# 9. 本地 TAS 文档维护责任

阶段收口或最终 Push 前，检查本轮事实是否改变 Current State 或 Roadmap；只更新受影响的文档和条目。普通局部修复不固定改写两份文档。实现已经先 Push 且仍需补充文档时，按第 4 节的例外流程补充 docs commit。

## `docs/tas/TAS_CURRENT_STATE.md`

应更新：

- 当前阶段；
- 最近完成；
- 玩家获得的变化；
- 最新 Owner 决定；
- 已验证的 implementation baseline 与核对日期；
- 当前问题和下一步。

不要把未验证的 Codex 报告写成事实。

## `docs/tas/TAS_ROADMAP_AND_DEFERRED.md`

仅在优先级、阶段或延期决定实际变化时简洁更新 Roadmap；路线不记录 implementation diary。

## `docs/tas/TAS_PRODUCT_CONSTITUTION.md`

只有 Owner 明确改变长期产品语义或 Authority 原则时修改。
普通实现完成不修改 Constitution。

## `docs/tas/TAS_COLLABORATION_AND_EXECUTION_RULES.md`

只有 Owner 明确改变协作、Push、模型、浏览器、测试或文档维护规则时修改。

## 旧文档与历史资料

- `CHANGELOG.md`：只记录正式发布历史；
- `docs/PROJECT_BRIEF.md`：其仍有效内容已整合进 `docs/tas/`，原文件删除，避免双重路线；
- `docs/archive/runtime-v2/engineering/REFACTOR_STATUS.md`：已被 `docs/tas/` 当前权威文档替代，历史版本通过 Git 提交与标签追溯；
- `docs/archive/runtime-v2/tasks/`：历史任务与设计证据；
- `docs/specs/NARRATIVE_STYLE_GUIDE.md`、`docs/specs/TASK_GENERATION_SPEC.md`、`docs/specs/WORLD_PACKAGE_SPEC.md` 等专题规范继续按各自领域生效。

历史资料不能覆盖 `docs/tas/` 当前权威，也不应为每个普通阶段更新。

# 10. 文档修改边界

更新文档时：

- 只修改受新事实或新 Owner 决定影响的部分；
- 不删除无关历史内容；
- 不重写原始 External 资料；
- 不复制同一动态状态到多份文件；
- 避免让 AGENTS、Project Brief、Changelog 和 Current State 同时维护同一“当前下一步”。

# 11. External 世界包与存档参考

- 仓库持有的 External 世界包统一位于 `docs/external-reference/world-packages/`；每个逻辑世界在该目录只保留一个最新版本。
- 被替换的世界包统一移入 `docs/external-reference/archived-world-packages/`，不参与当前验收输入选择；更新时同步 `TAS_ACCEPTANCE_CORPUS.json` 的 repo-relative path 与 SHA-256。
- External 存档导出统一位于 `docs/external-reference/save-references/`，只承担 observed evidence 与研究复核。
- 不把 API key、cookie、provider credential、个人数据或 Owner 私密资料作为开发输入提交。`worlds/`、真实 `saves/`、`sessions/` 与 `.private/` 的既有保护边界保持不变。
