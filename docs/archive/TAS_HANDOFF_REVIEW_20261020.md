# TAS 仓库结构与接手检查（2026-10-20）

> 任务：先检查本地仓库组织，再保存 External 调查、Owner 方向与战斗构思。本报告是 dated 观察与整理记录，不是新的实施 Gate。
> 结论：已有清晰的主要目录和运行时分层；接手阻力集中在过时定位、历史记录与当前任务混合、大型入口文件及少数有误导性的目录／说明。无需为本次文档整理重建工程。

## 1. 实际检查范围

- 检查根目录和 Git 跟踪文件清单，覆盖 src、src/runtime、scripts、refactor/spec 工具、schemas、tests/e2e/fixtures、docs 的整体分布。
- 查看本地附加目录的名称和第一层结构，区分源码、生成产物、协作设施及用户资料。未读取 .env.local 内容、真实 worlds/saves/sessions 或浏览器资料。
- 阅读 README、AGENTS、SDL、docs 导航、产品原则、状态／路线／仓库职责图、Repair 入口、External 与历史索引、素材说明和 package.json。
- 用 SDL 概览和定向检索确认现有模块职责；对无法提供结构化符号的 .mjs 使用有界文件读取，核对 importer、library-manager 对 world-ir-compiler 的引用和发行白名单。
- 核对角色头像的现行展示解析函数，检查旧 assets README 是否会指向过时入口。
- 对现有 Markdown 相对文件链接做静态目标检查；此检查不验证远端网页、全部锚点、历史事实或游戏行为。

检查开始时 Git index 中有 docs 144、tests 104、src 37、scripts 20、schemas 17 个路径，包含待删除的历史文档路径；这些是范围说明，不是质量评分。源码没有逐行全面审计，没有执行游戏全套测试或判断全部业务正确性。

## 2. 仓库结构的判断

### 可以保留的组织

- src / scripts / schemas / tests / docs 基本分工明确。
- src/runtime 已拆出 Resolver、Reducer、TurnController、上下文、叙事契约、任务与状态等具体职责。
- docs/tas、docs/specs、docs/external-reference、docs/tas-reference、docs/archive 已区分当前产品、技术、外部证据和历史。
- 世界、存档、缓存、依赖与源码有现有 Git 忽略／资料边界。目录多本身不能推成“非常混乱”。
- tests 已有按机制命名的文件和 e2e 子目录，能通过任务路由定位。

### 需要改善的结构与定位

| 发现 | 实际依据 | 对接手的影响 | 本轮处理／后续建议 |
| --- | --- | --- | --- |
| 首页定位落后于 Owner 最新目标 | README 原首段将项目定义为 External 世界本地 RPG 与 Codex 协作台 | 容易把复刻／对齐当成最终目标 | 已改为沉浸式文字冒险及自主体验目标 |
| 当前记录被历史过程淹没 | Current State 原约 117 KB、Roadmap 约 36 KB；多组 dated 当前、下一步与 Gate 记录 | 接手者需自行判断哪些仍有效，AI 上下文浪费明显 | 完整保存工作区快照，当前文件改成摘要 |
| 浏览器入口集中 | app.js 约 578 KB、styles.css 约 390 KB、index.html 约 86 KB | setup、资料库、地图、人物和对话定位成本较高 | 补明确导航；后续按具体功能边界提取，未做机械拆文件 |
| GM 与本地服务入口较大 | gm-runtime.js 约 238 KB、rule-resolver.js 约 133 KB、ai-bridge.mjs 约 128 KB、library-manager.mjs 约 119 KB | 编排与数据流阅读仍需定向追踪 | 保留已有 Runtime 模块；大文件不是独立缺陷证据 |
| 生产工具放在历史命名目录 | importer 和 library-manager 均引用 scripts/refactor/world-ir-compiler.mjs；player allowlist 也包含它 | 容易误判 refactor 整体可删除／归档 | Repository Map 明确其生产职责；移动需同步消费者和发行树，留待具体实现任务 |
| 素材说明指向旧原型 | assets README 以固定 portraits 对象为权威；当前角色图像走 characterPortraitPresentation / actorPortrait | 新接手者可能修改错误入口 | 已改为实际来源与展示链 |
| 图形战斗讨论缺少独立资料层 | 方向、提案、实现状态此前只在会话里 | 容易丢失需求，或把 2 AP 等建议写成定稿 | 增设 docs/design 提案和可打开的演示；现行文档只链接 |
| 索引可能带入缓存证据 | SDL overview 同时出现 .cache 下的历史 evidence 与源码 | 检索结果若只看相关度可能误用历史夹具 | 接手时按路径／来源判别；本轮未更改索引配置或刷新索引 |
| 本机空目录与协作目录 | artifacts/quest-journal、.agents/skills、scripts/known-failures、tests/known-failures 当时为空；docs/review 有已忽略的本地备忘 | 完整目录列表看上去比 Git 产品树更大 | 说明角色，保留原目录和备忘；不把 ignored／empty 自动视为垃圾 |

文件大小仅为 2026-10-20 观察的近似十进制 KB。代码职责同时参考 Repository Map 和定向检索，未凭大小宣称存在 bug、循环依赖或性能问题。

## 3. 本轮资料落位

- Product Constitution：Owner 的长期体验方向、严谨与快乐的关系、回合制与独立叙事／对白的期望、External 研究和成本边界。
- Current State：当前能力、真实缺口、验收边界、本轮新增资料。
- Roadmap：最新方向、建议的体验验证路径、尚未冻结与延期范围。
- [战斗构思](../design/TAS_NARRATIVE_COMBAT_CONCEPT.md)：Owner 原始想法、未来期望、战术规则建议、自由输入、Narrator／对话、引擎比较、接入难点、阶段与示意限制。
- [External 调查](../external-reference/research-snapshots/2026-10-19/EXTERNAL_UPDATE_REVIEW.md)：相关更新的来源链接、Creator API 能力／条件、未验证项与研究取舍。
- [状态历史](TAS_CURRENT_STATE_HISTORY_20261020.md) 和 [路线历史](TAS_ROADMAP_HISTORY_20261020.md)：本次整理前的工作区完整文字，含已有未提交调整；相对链接按位置修正。
- Repository Map、根 README、AGENTS 与各级索引：接手顺序和新路径。

## 4. 改动保护与范围

开始时已有 AGENTS、SDL、多个 docs/tas 文件等未提交改动，以及 TAS_COLLABORATION_AND_EXECUTION_RULES.md 的删除。整理从这些工作区内容出发；没有恢复已删除文档、覆盖为 HEAD 版本或重置用户工作。

本轮没有改游戏 JS/CSS、依赖、Schema、真实世界／存档、验收 corpus、版本和发布历史；没有移动生产编译器或拆分入口模块。原始研究输入保持原样。没有购买订阅、登录账号、写入 External 或开展新的全量逆向。

文档结构已做实际整理，代码结构问题已定位并提出边界明确的建议。后续是否拆 app.js、迁移生产 compiler、调整本地工具目录，由具体任务需要决定。

## 5. 检查结果与限制

整理前相对路径检查发现现行文档无缺失目标，历史目录有两处失效链接：CHANGELOG_LEGACY 指向根 CHANGELOG 的相对层级、旧 TASK_GENERATION_SPEC 指向 Narrative 规范的旧同目录路径。已修正这两处导航，不改历史结论。

本次使用静态内容、链接与差异审阅验证文档落位；原型沿上一轮预设演示导出，不作为正式战斗验收。本报告不宣称代码结构已重构、所有历史锚点均有效或产品体验已完成验收。
