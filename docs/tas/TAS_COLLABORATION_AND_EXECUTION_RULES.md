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

任何代码修改前：

1. 确认 branch、local HEAD、remote HEAD、worktree、PR；
2. 调查真实调用链和权威数据源；
3. 冻结本次产品语义、Authority contract、接口、文件所有权和验收条件；
4. 不顺手重构无关模块；
5. 优先 known path → precise read；
6. 优先 focused tests。

# 4. Push 默认规则

正常阶段收口：

1. 完成实现和测试；
2. 创建独立 implementation commit；
3. 取得 implementation SHA；
4. 更新 Current State / Roadmap，记录 implementation baseline；
5. 创建独立 docs commit；
6. 一次 push 两个 commit；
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

目标：少 Usage、高信息密度、高成功率、少重复验证。

主代理先取得仓库事实、调查调用链，并冻结产品语义、Authority contract、共享接口和文件边界。能由 ChatGPT 协调对话完成的产品判断、Authority contract、任务拆分、Prompt 冻结和提交审阅，留在协调层完成，不交给高 Usage Codex 模型重复完成。

冻结后，已冻结的局部实现、UI、CSS、测试、长调用链和多文件修补默认优先交给 Luna。任务多、文件多、调用链长或需要反复修改，本身不构成升级模型的理由。

Subagent 没有固定数量上限，但数量必须由依赖图、文件所有权和真实 Usage 收益决定。

Model 与 reasoning 是两个独立维度。具体可用项以当前 Codex runtime / UI 为准；本文件不把 reasoning 档位当成 model 名称，也不把主代理当次运行的 model / reasoning 选择写成任务完成条件。

Model：

- Luna；
- Terra；
- Sol。

Reasoning：

- Low；
- Medium；
- High；
- XHigh；
- Max。

主 Codex run 使用什么 model / reasoning，属于 ChatGPT ↔ Owner 协调层的建议。正在执行任务的 Codex 不需要因为本规则重新选择自己的主 model / reasoning，任务完成也不以某个主 model / reasoning 组合为条件。

执行选择原则：

- 已冻结、local、mechanical 的工作优先 Luna，可在需要时提高 reasoning；
- frozen cross-runtime integration 优先 Luna + 更高 reasoning；仍需有限实现判断时才考虑 Terra；
- bounded implementation judgment that cannot be fully frozen → Terra；
- shared Authority、persistence、migration、Reducer、transaction、major architecture 或 release gate，且无法提前冻结 → Sol；
- “任务大”本身不是升级模型的理由；优先提高同一 model 的 reasoning，再升级 model；
- UI 美化不默认使用 Sol，优先由 Owner / Stitch 冻结视觉方向后交给 Luna 实现。

规则：

- 模型与 reasoning 强度分别判断；
- “需要更认真”不自动等于“需要更强模型”；
- 使用 Sol 前必须明确说明为什么 Luna（含合适 reasoning）和 Terra 都不足，并记录该理由；
- 共享 schema、Reducer、transaction、永久 Authority 和核心 integration 默认由主代理负责；
- 小而明确的任务通常使用 0 个 subagent；
- 多个 subagent 只有在文件所有权不重叠且能实际节省 Usage 或提高质量时并行；
- Subagent 如具备 model / reasoning 选择能力，可以继续遵守上述成本/风险原则，但必须保持两个维度分离。

# 7. 测试策略

默认 focused tests first。

以下情况扩大 full suite：

- shared core 改动；
- regression signal；
- milestone 收口；
- release gate；
- Owner 明确要求。

不要无目的重复运行同一全量测试。

# 8. Prompt 与报告语言

产品讨论、任务说明、验收条件和最终报告默认使用中文，以提高信息密度、减少 Token 和误解。

代码标识、命令、路径、schema、测试名和 commit message 保留英文。

# 9. 本地 TAS 文档维护责任

每个独立开发任务或 implementation wave 完成后、最终 push 前，Codex 必须在同一运行中同时更新 `TAS_CURRENT_STATE.md` 与 `TAS_ROADMAP_AND_DEFERRED.md`，即使产品阶段本身没有变化。实现已经先 push 时，按第 4 节的例外流程补充一次 docs commit。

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

每个独立任务或 implementation wave 都应简洁更新：移动或标记本轮完成项，保持真实 next priority，只有实际决定变化时才新增、修改或删除 Deferred。路线不记录 implementation diary。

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
