# TAS Overengineering Audit

> Dated task audit：2026-08-22。结论基于当前分支代码、真实调用链、聚焦测试和发行树测试；实时 Git 与 Owner 决定优先。

| 机制 / 当前 owner | live consumer? | duplicate authority? | 玩家 / 开发者成本 | 建议 | 证据与结论 |
| --- | --- | --- | --- | --- | --- |
| `narrative-draft-contract` 的 prose semantic guards；owner 是 `src/runtime/narrative-draft-contract.js`，由 `gm-runtime` / AI bridge 调用 | 是 | 结构化 `fixedResolution`、`actionScope` 与 forbidden claims 提供输入；guard 不另立结果 authority | 会拒绝与已裁定结果冲突的正文，开发者需维护可诊断 pattern | 保留 | `validateNarrativeDraftHard`、`lintNarrativeDraft` 和 narrative contract tests 仍是生产路径；安全边界有效 |
| `normalizeCharacterCapabilities` 的 hard-fact 推断；owner 是 `src/session-runtime.js` 的 v1 facade | 是，限 legacy v1 `normalizeCharacter` / `normalizeSceneCharacter` / `normalizeSession` | 新 Runtime v2 由 `session-v2` 的 `caps(value.capabilities)` 读取显式字段，绕过旧推断 | 保留旧存档兼容，增加少量历史语义维护 | 保留并记录边界 | `normalizeSession` 的 v2 hotpath 先进入 `normalizeSessionV2`；未发现新 v2 authority 依赖，当前无需删除 |
| Opening Source Capsule → Opening Director → resolved `OpeningPlan` → Narrator / Reducer；owner 分布在 `gm-runtime`、`opening-plan`、`app`、AI bridge | 是 | 每层有清晰输入输出；Reducer 仍拥有永久状态 | 增加 Turn 0 编排和测试成本，换来 bounded cast、hard beats、fallback 与 Retry 快照 | 保留 | `gm-runtime` live imports `opening-plan`，app 请求 `/gm/opening-plan`，`NarrativePromptCompiler` 消费 resolved plan，opening/bridge tests 覆盖真实调用链 |
| Quest synthetic objective step fallback；旧 owner 是 `trigger-runtime.materializeQuest` 与 authored Quest materialization | 是，曾把 `mainObjective` 伪装成 step | 与 authored `steps` / Quest-level objective 形成重复 authority | Larion 零步骤 Quest 被阻断，UI 产生不存在的 step | 已移除 | 当前 materialization 保留空 `steps` 和 canonical `mainObjective`；Story Start、trigger、accept、projection、save/reload tests 通过 |
| 已退休 known-failure red-baseline harness；owner 是 `scripts/known-failures`、`tests/known-failures` | 否；manifest 的 active scenarios 已为空 | 只重复已迁入普通 focused/regression tests 的历史信号 | 维护空 harness、release allowlist 和过时 fixture 路径 | 已移除，历史结果归档 | 两个 harness tests 是唯一 executable consumer；五个 retired IDs 保存在 `docs/archive/TAS_KNOWN_FAILURES_RETIREMENT_20260822.md`，stale developer allowlist entry 已删除 |
| 长篇 planner stack / objective graph task proposal；旧 owner 是旧 `docs/specs/TASK_GENERATION_SPEC.md` | 否，未找到 active runtime consumer | 与当前 StateOps / Resolver / Reducer / Quest contract 形成概念重复 | 阻碍任务路由，诱导实现隐藏 planner 和不可见 authority | 已归档并替换为 compact Runtime contract | 原文保存在 archive；active spec 现在只描述 Story/free play、NarrativeEvent、Quest、progression、Reducer commit 和 projection |
| release-tree 对 research snapshot 的 developer packaging coupling；owner 是 `scripts/build-release.mjs` 的 `docs` allowlist 与 `check-release-tree` | 是，developer release path | 研究快照是 developer tree 的输入，player tree 不包含 `docs` | 开发者 ZIP 扫描历史研究文本；绝对路径会触发已有 Windows gate | 保持现状，不改 packaging policy | 只移除已不存在的 `scripts/known-failures` allowlist；release tests 仍保持原 policy，当前失败是既有 research snapshot drive-path signal |

## Healthy boundaries retained

StateOps、Reducer、final gameplay commit、Settlement `appliedOps`、exact Quest / Actor refs、ActorInstance、deterministic movement、Resource effective max、compound candidate resolution，以及 Retry 的 no-reexecution / reward idempotency 都有 live consumers 和回归证据，继续作为当前实现边界。

## Confirmed result

本轮确认可以删除的内容是空 known-failure harness、synthetic Quest step fallback 和旧 active long-form task authority。prose guards、legacy capability compatibility、Opening pipeline 与 release research coupling 均有真实消费者或明确兼容职责，保留并记录边界。
