# Task 02A — Atomic Guard MVP 执行报告

## 基线与范围

- 分支：`refactor/foundation`
- 实施基线：`5091bd500b2ead9f1ffc816105e7034031f91c88`
- 任务：`tasks/refactor/02A-atomic-guard-mvp.md`
- 范围：hydration 原子候选、per-session guard、同步持久化边界、阶段错误分类、回归测试。
- 排除：StateOp、Reducer、Resolver、完整 TurnController、交互式 retry/abort、Session v2 生产迁移和 UI 播放器重写。

## 修改文件

- `src/runtime/atomic-guard.js`
- `src/app.js`
- `src/gm-runtime.js`
- `src/session-runtime.js`
- `src/index.html`
- `tests/atomic-guard.test.js`
- `tests/session-runtime.test.js`
- `tests/runtime-v1-protections.test.js`
- `tests/world-session-ui.test.js`
- `tests/known-failure-harness.test.mjs`
- `tests/known-failures/runtime-v2-red-baseline.json`
- `docs/engineering/reports/05_TASK_02A_EXECUTION.md`

## 完成内容

### Hydration

- `prepareHydratedSession()` 在活动 Session 的深复制候选上执行现有 hydration。
- 可见差异比较覆盖 `world`、`player`、`currentLocation` 与 `scene`。
- 可见差异只提升一次 `session.gm.revision`，更新 `updatedAt`，保留 `turn` 和 `lastTransactionId`。
- `applyHydratedSession()` 在 revision、turn、updatedAt 预检通过后一次替换活动 Session。
- 无可见差异时不应用候选、不提升 revision。
- 候选准备抛错时活动 Session 保持原样。
- opening 持有 guard 并等待 hydration settle；hydration 或严格保存失败会显示对应阶段错误并停止开场生成，活动 Session 保持旧权威状态。

### Atomic Guard

- 新增 `src/runtime/atomic-guard.js`，支持 `idle`、`active`、`recoverable-save-error`、`blocked`。
- guard 按 Session ID 隔离，每笔事务持有唯一 ownership token。
- acquire、阶段推进、recoverable 保留和 release 都验证 token。
- opening、普通行动和旅行共用同一 guard；recoverable 状态阻止新回合。
- `storyBusy` 只投影当前活动 Session 的 guard 状态。
- 旧 token 的 finally 无法释放新事务，也无法修改已切换 Session 的 busy 或 UI。

### 提交与持久化

- `gm-runtime.js` 将原提交拆为向后兼容的 `preflightTurn()`、`applyTurn()` 与原 `commitTurn()`。
- 自动回合固定执行：staged candidate → preflight → strict localStorage → apply active Session → presentation。
- preflight、persist、apply 均要求同步返回，三步之间没有 `await`。
- strict localStorage 写入失败向上传播；apply 意外失败时同步恢复旧内存和旧存储值。
- 任一回滚失败时 guard 进入明确的 `blocked` 状态，`finally` 无法释放 ownership 后继续游戏。
- persist 失败返回稳定 `recoverable-save-error`，活动内存不替换，候选和 transaction 保留在 guard。
- 原宽松 `persistActiveSession()` 保留给手动保存等兼容路径，`activeSaveRequest` 防重入保持不变。

### 错误与 presentation

- 确定性阶段：`hydrate`、`plan`、`narrate`、`validate`、`commit`、`persist`、`present`。
- opening fallback 只处理提交前的 narrate/validate 失败。
- commit/persist 后不再复用原 transaction，也不删除已提交行动卡。
- presentation 失败保留 `TurnCommitResult.status = committed` 与 `persistence.status = saved`，错误单独记录为 `phase = present`，UI 提示重新加载视图。

## 测试迁移与结果

`location-hydration` 与 `save-failure` 已从 Runtime v2 expected-failure 清单迁入普通回归。剩余红基线为 5 项，`custom-archetype` 仍按 Task 03 路由保留 provisional sentinel。

执行命令：

```text
node --check src/runtime/atomic-guard.js
node --check src/gm-runtime.js
node --check src/session-runtime.js
node --check src/app.js
node --test tests/atomic-guard.test.js tests/session-runtime.test.js tests/gm-runtime.test.js tests/runtime-v1-protections.test.js tests/runtime-v2-contracts.test.js tests/world-session-ui.test.js tests/known-failure-harness.test.mjs
node --test
git diff --check
```

结果：

- 四个修改后的生产 JavaScript 文件语法检查通过。
- 聚焦测试：47/47 通过。
- 完整测试：99/99 通过。
- `git diff --check` 通过。
- 浏览器实测：本阶段按仓库默认只做代码层验证，未执行网页实测。

## 迁移、回滚与遗留风险

- 生产 Session 继续使用 `session.gm.revision`；顶层 Runtime v2 `session.revision` 留给 Task 03。
- localStorage 数据格式未改变；新提交结果只存在于运行期 guard。
- recoverable candidate 当前只能由页面刷新或后续实现处理，交互式 retry/abort 继续留给 Task 09。
- 页面刷新会清除内存 guard 与未持久化候选，旧持久化 Session 仍可恢复。
- presentation 失败不自动重建 DOM；当前恢复方式是重新加载视图。
- 自动回合的权威持久化仍是浏览器 localStorage；服务端存档继续由现有手动保存入口管理。
- 回滚本阶段提交即可恢复旧生命周期；旧存档无需迁移。
