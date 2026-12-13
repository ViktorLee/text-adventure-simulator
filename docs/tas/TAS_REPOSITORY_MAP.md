# TAS Repository Map

本文件描述稳定结构与 ownership boundary，不记录瞬时 HEAD、当前 bug 或任务状态。具体实现始终以实时调用链为准。

## Root entries

| 路径 | 职责 |
| --- | --- |
| `README.md` | 人类项目入口、启动方式和本地数据概览 |
| `AGENTS.md` | Codex bootstrap 与任务文档路由 |
| `CHANGELOG.md` | 正式版本和已发布产品行为历史 |
| `SDL.md` | SDL-MCP 工作流、服务与降级规则 |
| `.env.example` | 可公开的本地配置样例 |
| `.gitignore` | 用户数据、秘密与生成产物边界 |
| `package.json` / `package-lock.json` | Node 测试与开发依赖元数据 |
| `playwright.config.mjs` | 浏览器测试配置 |
| `启动游戏.bat` | Windows 本地启动入口 |
| `Import-World.cmd` | 独立的开发用世界下载器。下载器仅随开发包发布 |

代码、脚本、schema 和测试分别位于 `src/`、`scripts/`、`schemas/`、`tests/`；所有 tracked 项目文档统一位于 `docs/`，目录内操作说明除外。

## Application and runtime layers

| 路径 | Ownership boundary |
| --- | --- |
| `src/app.js` | 浏览器应用编排、界面事件、资料库/设置/会话 hydration 与 presentation；拥有新建游戏过程缓存及浏览器本地自定义角色目录，不拥有永久游戏规则 |
| `src/gm-runtime.js` | GM 回合编排、action assessment、Resolver/Narrative/Validator/commit 协调和 GM-facing facade |
| `src/session-runtime.js` | 世界与会话 normalization、v1 facade、会话记录/兼容性和浏览器可用的 session API |
| `src/runtime/` | Runtime v2 的细分 authority modules；规则、事务、契约和 selector 在此分离 |

### Runtime authority modules

| 模块 | 主要职责 |
| --- | --- |
| `session-v2` | Session v2 创建、normalize、clone、identity 与 schema validation |
| `state-ops` | 受支持 StateOp 的构造、规范化与契约入口 |
| `state-reducer` | 纯状态变换；只提交已验证 StateOp，并返回实际 applied ops |
| `rule-resolver` | 共享检定、费用／能力来源、明确命令与 TurnResolution 一致性 |
| `dm-runtime` / `scripts/dm-director.mjs` | DM 按需查询、有序领域决定、执行预演与实际 receipt；服务 Director 不直接提交 Session |
| `object-runtime` / `item-use-context` | player／actor／现场的稳定实际物权与共享物品使用上下文 |
| `encounter-runtime` / `world-continuity` | 持久遭遇行动许可／轮次，动态地点、世界分钟、学习与同伴职责 |
| `history-runtime` / `scripts/narrative-archive.mjs` | scoped Canon 投影、稳定原文分段、提交头与有界历史查询 |
| `adventure-view` | 独立 Narrator／人物展示与遭遇状态，复用既有队列 |
| `story-start-compiler` | Story Start / World input 编译为可执行开场 IR |
| `opening-plan` | bounded Opening Source Capsule、Director envelope、OpeningPlan normalization 与 deterministic fallback；不拥有永久 Game State |
| `turn-controller` | 原子回合阶段编排、stage、commit、failure/recovery 边界 |
| `context-builder` | 从 canonical session/runtime context 构建有界 Narrative/Resolver 上下文 |
| `narrative-prompt-compiler` | NarrativeBrief 到 provider prompt/messages 的确定性编译 |
| `narrative-draft-contract` | NarrativeDraft 结构、actor binding、authority validation 与诊断 |
| `mortality-planner` | Health 后果、dying/death/recovery 的正式状态计划 |
| `settlement-projector` | 从 Reducer 实际 `appliedOps` 投影玩家可见 Settlement |
| `quest-lifecycle` | quest offered/active/completed/failed/declined 生命周期 |
| `relationship-runtime` | Actor relationship 的结构化投影与更新 |
| `ui-selectors` | 从 authoritative Session 生成只读 UI projection |
| `atomic-guard` | 单回合 ownership、阶段推进、recoverable/blocked 保留与释放 |
| `contract-runtime` | JSON-schema 子集验证、schema keyword/reference audit |
| `migration-runtime` | v1→v2 映射、兼容报告、文件迁移与恢复边界 |
| `ai-task-registry` | AI task 名称、能力与 provider 调用契约注册 |
| `localization-runtime` | 既有术语与 overlay 兼容工具；不改写世界与叙事原文 |
| `display-localization` / `src/display-localization-view.js` | 公开资料中／英文显示缓存、当前页分批翻译与来源字段 DOM 投影；世界包本地词典为持久来源，编辑值与正式数据保留原文 |
| `resource-icons` / `scripts/resource-icon-manager.mjs` | 固定 SVG 图标库、辅助模型选择与手动覆盖；世界包 `presentation/resource-icons.json` 持久配置，不拥有资源数值或规则 |
| `scripts/codex-model-catalog.mjs` | 本机 Codex CLI 模型／推理档位发现，不持久化凭据 |

## World pipeline

```text
External link -> scripts/external-pull.mjs -> scripts/external/definition.mjs
External JSON / normalized world
  -> scripts/import-external-world.mjs
  -> scripts/external/world-ir-compiler.mjs
  -> WorldIR + WorldPackage schemas
  -> scripts/library-manager.mjs
  -> src/app.js hydration
  -> runtimeContext
  -> GM Runtime / Rule Resolver
```

[版本与迁移](../specs/EXTERNAL_COMPATIBILITY.md) 说明原始定义、身份索引、兼容报告和旧存档流程。新增规则从 `scripts/external/rules.mjs` 进入编译器，客户端 `runtime/trigger-runtime.js` 调用 `runtime/world-components.js` 计划变更。存档缺少原版时不可跳过身份检查。

`docs/external-reference/` 根部保存 curated behavior reference，`research-snapshots/<date>/` 保存 dated synthesis，`world-packages/` 保存每个逻辑世界的当前最新版，`archived-world-packages/` 保存被替换的世界导出，`save-references/` 保存只读存档证据。`scripts/import-external-world.mjs` 负责来源适配，WorldIR compiler 负责确定性重组，WorldPackage/schema 负责交换契约，library-manager 负责本地资料库边界，应用 hydration 负责把选定世界投影进会话。

## Turn pipeline

```text
Player intent
  -> DM scoped queries / contextual decision
  -> shared Resolver + State Reducer candidate / execution receipt
  -> Narrative generation from actual result
  -> contract and authority validation / final stage
  -> immutable history preparation
  -> synchronous atomic persistence + apply
  -> Settlement projection / UI presentation
```

DM 拥有情境决定，Resolver 执行共享机制，Reducer 预演并落实领域变化，Narrative 描写实际可见结果。Validator 保留格式、身份、玩家重大决定与实际执行边界；TurnController 在异步原文准备后重新检查 current／revision，再进入同步持久化与 apply，Settlement 来自 applied ops。开场与明确系统命令保留原确定性入口。

Turn 0 在 NarrativeBrief 前增加内部 planning path：`StoryStartIR + bounded source guidance → Opening Source Capsule → Opening Director → Runtime-resolved OpeningPlan → pending/bound Cast`。Director 失败进入 fallback plan；Narrator 与 Reducer 的原子提交边界保持不变。普通 Turn 不经过 Opening Director。

## Narrative pipeline

```text
NarrativeBrief
  -> narrative-prompt-compiler
  -> provider bridge (scripts/ai-bridge.mjs)
  -> NarrativeDraft
  -> narrative-draft-contract authority validation
  -> turn-controller stage / commit
  -> app renderer
```

provider 输出在验证前不是 canonical state。重试、repair、fallback 与 commit 边界按 Narrative spec、GM Runtime 和 TurnController 的实际契约执行。

## Schema ownership

- `schemas/runtime-v2/`：Session、StateOp、TurnIntent/Resolution/Commit、NarrativeDraft、StoryStartIR、WorldIR、compatibility/migration reports 等 Runtime v2 机器契约。
- `schemas/world-entity-v1.schema.json` 与 `schemas/world-package-manifest-v1.schema.json`：WorldPackage 交换格式。
- `src/runtime/contract-runtime.js`：运行时 schema validator；schema 文件拥有数据形状，validator 拥有可执行校验语义。
- `schemas/runtime-v2/contract-stability.json`：契约稳定级别记录。历史设计说明位于 archive，不覆盖这些实时契约。

## Test families

| 测试族 | 主要位置 / 目的 |
| --- | --- |
| Unit / contract | `tests/*.test.js`, `tests/*.test.mjs`；模块规则与 schema |
| Production cutover | `tests/runtime-v2-production-cutover.test.mjs`；v2 与生产入口一致性 |
| Library | `tests/library-manager.test.mjs`；本地世界/存档资料库 |
| Narrative | `tests/gm-runtime.test.js`, `tests/narrative-*`, `tests/ai-*`；叙事契约与 bridge |
| World import | `tests/external-world-importer.test.mjs`, `tests/world-ir-compiler.test.mjs` |
| E2E | `tests/e2e/`；Chromium UI、可访问性与真实浏览器流程 |
| Release | `tests/release-build.test.mjs`, `tests/release-tree-policy.test.mjs`；发行树、隐私与打包 |
| Repository navigation | `tests/repository-documentation.test.mjs`；canonical 文档路径与本地链接 |

## Local data boundaries

| 路径 | Owner | Agent rule |
| --- | --- | --- |
| `worlds/` | 用户 | 世界包与下载内容；未经明确要求不读、不移、不删 |
| `saves/`（除 tracked README） | 用户 | 真实存档与回收站；未经明确要求不读、不移、不删 |
| `sessions/` | 用户 | 当前会话数据；未经明确要求不读、不移、不删 |
| 浏览器 `text-adventure-custom-characters-v1` | 用户 | 独立自定义角色目录；按世界键关联，世界包刷新或删除不清理 |
| `.private/`, `.env`, `.env.*` | 用户/秘密 | 不读取、不输出、不纳入提交或发行物 |
| `.cache/local-service/` | 本地服务 | 日志与运行状态；只在相关诊断中读取，不自动清理 |
| `dist/`, `test-results/`, `playwright-report/`, `.vite/` | 生成工具 | 确认无 active process 且任务允许时可清理 |

`node_modules/`、`.codex/`、Owner backups 和 release archives 即使 ignored 也不自动视为垃圾。

## Release and version files

- `src/index.html`：玩家可见版本、CSS/JS cache 参数。
- `package.json`：包元数据；不代替可见产品版本 gate。
- `CHANGELOG.md`：正式发布行为历史。
- `scripts/build-release.mjs`：player/developer allowlist、归档与解包验证。
- `scripts/spec/check-release-tree.mjs`：发行树隐私、秘密、绝对路径和禁止目录扫描。
- `tests/release-build.test.mjs`、`tests/release-tree-policy.test.mjs`：发布工具回归检查入口；是否运行取决于本次发布范围。

版本与 cache 参数以本次发布需求和实际实现为准；提交、标签与发布按当前授权执行。

## Documentation authority map

| 事实类型 | Canonical location |
| --- | --- |
| 当前能力、最新方向、验收边界 | `TAS_CURRENT_STATE.md` |
| 玩家校对过的行为与纠正原因 | [决定索引](DECISIONS.md) |
| 模型分工、文笔的讨论经过与新对话接续 | [GM 与 Narrator 交接](../design/TAS_GM_NARRATOR_HANDOFF.md) |
| 长期产品语义与不变量 | `TAS_PRODUCT_CONSTITUTION.md` |
| NOW/NEXT/COMPLETED/DEFERRED | `TAS_ROADMAP_AND_DEFERRED.md` |
| 当前验收输入 manifest | `TAS_ACCEPTANCE_CORPUS.json` |
| dated cleanup / acceptance evidence | `docs/archive/` |
| 通用任务执行 | 全局 AGENTS.md；项目入口只维护导航和资料边界 |
| 仓库结构与 ownership | 本文件 |
| Narrative / Task / World Package | `docs/specs/` 对应专题规范 |
| 正式发布历史 | 根 `CHANGELOG.md` |
| External 行为证据 | `docs/external-reference/` |
| 未实施的产品构思／交互示意 | `docs/design/`（proposal only） |
| 旧设计、任务与执行证据 | `docs/archive/`（historical only） |

## What to read for task X

| Task | Start with |
| --- | --- |
| Narrative | `TAS_CURRENT_STATE`, Product Constitution 相关语义、`docs/specs/NARRATIVE_STYLE_GUIDE.md`、GM/Narrative pipeline |
| State / Reducer | Current State、Product Constitution Authority、`schemas/runtime-v2/state-op.schema.json`、`state-ops`, `state-reducer`, settlement tests |
| World import | `docs/specs/WORLD_PACKAGE_SPEC.md`、`docs/external-reference/README.md` 路由、importer/compiler/schema/tests |
| UI | Current State、Product Constitution UI 语义、`src/app.js`, `ui-selectors`, 相关 UI tests；仅在明确要求时浏览器实测 |
| Release | 当前发布要求、`CHANGELOG.md`、build/check scripts；按需使用 release tests |
| Migration | Current State、Session/compatibility schemas、`migration-runtime`, `session-runtime`, migration tests；archive guide 只作历史证据 |
| Library | `saves/README.md`、World Package spec、`scripts/library-manager.mjs`, app hydration 与 library tests |

按根 AGENTS.md 的任务路由定位；只有当前问题需要时才检查相应 Git 或调用链，不建立默认全仓库复核。

## 仓库结构与接手路径

当前是同一仓库内的网页客户端、本地 Node 服务和共享 Runtime，尚未拆为多包工程。根目录启动器进入本地服务；浏览器加载 src/index.html。文件扩展名、目录名与实际消费者一起判断职责。

| 目录／入口 | 实际角色 | 接手注意 |
| --- | --- | --- |
| src/app.js、src/index.html、src/styles.css | 浏览器交互、页面与样式 | app.js 同时编排 setup、资料库、地图、人物与对话；从具体函数定位 |
| src/gm-runtime.js、src/session-runtime.js | GM 编排与 Session facade | 与 src/runtime/ 的规则模块有不同职责，不能仅凭名称判为重复实现 |
| src/runtime/ | 规则、契约、上下文、状态、调度与展示投影 | 现有模块边界优先复用；永久状态仍走 Reducer |
| scripts/ai-bridge.mjs | 正式本地 HTTP／AI 服务入口 | scripts/ 包含生产代码，不能整体视为开发临时工具 |
| scripts/library-manager.mjs、import-external-world.mjs、world-package.mjs | 正式资料库与世界导入 | importer 与 library-manager 均直接引用 external/world-ir-compiler.mjs |
| scripts/external/ | 来源组件、条件和效果、世界编译、覆盖报告 | 正式导入和资料库使用。编译器已自 refactor 迁入 |
| scripts/refactor/、scripts/spec/ | 阶段检查、迁移预演、预算和发行检查 | refactor 中的同名编译器文件仅供旧开发脚本转发 |
| schemas/runtime-v2/ | 当前 Session、StateOp、叙事与世界 IR 契约 | runtime-v2 为实际当前契约，不能因为 v2 字样移入历史 |
| tests/、tests/e2e/、tests/fixtures/ | 模块／生产链测试、浏览器测试与受控夹具 | 文件名已能定位多数任务；不按目录默认全部运行 |
| docs/tas/、docs/specs/ | 当前产品状态／原则和现行专题规范 | 先读目标与状态，再按任务选择契约 |
| docs/design/ | 未实施提案及演示 | proposals 与当前能力明确区分；prototypes/ 不作为运行时代码 |
| docs/external-reference/、docs/tas-reference/ | 外部行为、世界输入与实机证据 | 原始导出保留来源内容，历史观察不作为当前产品指令 |
| docs/archive/ | 已完成阶段与 dated 历史过程 | 需要追溯时读取，不加入默认接手上下文 |
| .cache/、dist/、test-results/、node_modules/ | 本机缓存、构建、验证产物和依赖 | 不属于产品源码，不自动清理 |
| .agents/、.codex/、docs/review/ | 本机协作设施或局部资料 | Git 跟踪／忽略状态与正式文档入口分别判断 |
| artifacts/ | 本地其他产物位置 | 2026-10-20 只观察到空的 quest-journal 子目录，未建立正式产物契约 |

### 改善结构的顺序

1. 先保持入口和职责明确，避免按目录名称误删生产工具。本轮已将长期过程从 Current State / Roadmap 移至 archive，并建立 design/ 的提案层。
2. 修改 app.js 的某个独立功能时，可以沿既有函数边界提取对应 UI／播放职责；未来战斗不把规则、渲染和旁白播放全部继续堆入同一入口。
3. 世界编译和规则转换统一在 scripts/external/。新增模块同步维护玩家包路径，在线下载工具只放开发包。
4. gm-runtime.js 的编排与规则职责已有拆分基础；进一步拆分需具体依赖证据。文件大说明阅读成本，不单独证明缺陷或要求全项目重写。
5. tests/ 当前主要是平铺的专题测试和 e2e 子目录，先复用文件名与本文路由。为目录整齐而搬迁全部测试会产生额外路径改动，当前没有这种需要。

目录、文件大小和定向依赖观察及其限制见 [2026-10-20 接手检查](../archive/TAS_HANDOFF_REVIEW_20261020.md)。本图不将检查结果变成自动重构队列。
