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
| `rule-resolver` | 玩家意图的确定性裁定与 TurnResolution 一致性 |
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
External export / World Package
  -> scripts/import-external-world.mjs
  -> scripts/refactor/world-ir-compiler.mjs
  -> WorldIR + WorldPackage schemas
  -> scripts/library-manager.mjs
  -> src/app.js hydration
  -> runtimeContext
  -> GM Runtime / Rule Resolver
```

`docs/external-reference/` 根部保存 curated behavior reference，`research-snapshots/<date>/` 保存 dated synthesis，`world-packages/` 保存每个逻辑世界的当前最新版，`archived-world-packages/` 保存被替换的世界导出，`save-references/` 保存只读存档证据。`scripts/import-external-world.mjs` 负责来源适配，WorldIR compiler 负责确定性重组，WorldPackage/schema 负责交换契约，library-manager 负责本地资料库边界，应用 hydration 负责把选定世界投影进会话。

## Turn pipeline

```text
Player intent
  -> consequence gate / action assessment
  -> Rule Resolver
  -> Narrative generation
  -> contract and authority validation
  -> State Reducer
  -> Settlement projection / UI presentation
```

Resolver 拥有规则裁定，Narrative 只描述已允许的结果，Validator 阻止无 authority 的结构进入提交，Reducer 拥有永久状态写入，Settlement 只来自实际 applied ops。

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
- `tests/release-build.test.mjs`、`tests/release-tree-policy.test.mjs`：release tooling regression gate。

版本、cache 参数、release commit 和 tag 的同步规则见协作规则；普通开发与纯文档整理不自动发布。

## Documentation authority map

| 事实类型 | Canonical location |
| --- | --- |
| 当前阶段、HEAD 基线、验收、下一授权 | `TAS_CURRENT_STATE.md` |
| 长期产品语义与不变量 | `TAS_PRODUCT_CONSTITUTION.md` |
| NOW/NEXT/COMPLETED/DEFERRED | `TAS_ROADMAP_AND_DEFERRED.md` |
| 当前验收输入 manifest | `TAS_ACCEPTANCE_CORPUS.json` |
| dated cleanup / acceptance evidence | `docs/archive/` |
| Codex/Git/测试/浏览器/发布工作流 | `TAS_COLLABORATION_AND_EXECUTION_RULES.md` |
| 仓库结构与 ownership | 本文件 |
| Narrative / Task / World Package | `docs/specs/` 对应专题规范 |
| 正式发布历史 | 根 `CHANGELOG.md` |
| External 行为证据 | `docs/external-reference/` |
| 旧设计、任务与执行证据 | `docs/archive/`（historical only） |

## What to read for task X

| Task | Start with |
| --- | --- |
| Narrative | `TAS_CURRENT_STATE`, Product Constitution 相关语义、`docs/specs/NARRATIVE_STYLE_GUIDE.md`、GM/Narrative pipeline |
| State / Reducer | Current State、Product Constitution Authority、`schemas/runtime-v2/state-op.schema.json`、`state-ops`, `state-reducer`, settlement tests |
| World import | `docs/specs/WORLD_PACKAGE_SPEC.md`、`docs/external-reference/README.md` 路由、importer/compiler/schema/tests |
| UI | Current State、Product Constitution UI 语义、`src/app.js`, `ui-selectors`, 相关 UI tests；仅在明确要求时浏览器实测 |
| Release | Collaboration Rules、Current State、`CHANGELOG.md`、build/check scripts 与 release tests |
| Migration | Current State、Session/compatibility schemas、`migration-runtime`, `session-runtime`, migration tests；archive guide 只作历史证据 |
| Library | `saves/README.md`、World Package spec、`scripts/library-manager.mjs`, app hydration 与 library tests |

所有任务仍需先完成 `AGENTS.md` 的 bootstrap chain，并用实时 Git 与真实调用链确认本地图没有过期。
