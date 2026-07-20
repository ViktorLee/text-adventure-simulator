# Task 00 执行报告：Preflight and Frozen Baseline

- 任务：`tasks/refactor/00-preflight-and-frozen-baseline.md`
- 基线标签：`v0.8.0`
- 基线提交：`4e78687fb03f558e5916b58f8cca274f3f6f4b20`
- 实现提交：未创建
- 执行日期：2026-07-21
- 已启用 Skill：`sdl-mcp-agent-workflow`、`text-adventure-fastpaths`

## 完成项

1. 安装 r2 工程规格目录；根 `AGENTS.md` 只增加 `tasks/refactor/` 的三文件启动路由，原有规则未被替换或重写。
2. 用正常回归测试冻结 v0.8.0 已有事务和叙事验证保护。
3. 建立七项 red baseline manifest，固定场景、错误码、失败阶段和当前副作用。
4. 建立独立 expected-failure runner；七项缺陷全部按约定结果重现时退出 0。
5. 把 expected-failure runner 接入默认测试，防止缺陷状态无说明地漂移。
6. 增加发布树禁止项扫描测试，覆盖私有目录、本地存档、世界目录、环境文件和绝对 Windows 路径。
7. 验证 `v0.8.0` 标签仍指向冻结提交、冻结提交是当前 HEAD 的祖先，并验证冻结提交中的受保护产品源码哈希。
8. 把 expected-failure 辅助模块从 `scripts/test/` 迁到 `scripts/known-failures/`，避免 `node --test` 自动重复发现。
9. 检查启动批处理文件状态，确认不存在压缩包编码导致的删除、新增或重命名。

## 未完成项

- 没有修复任何 red baseline 场景。
- 没有改变 Session、GM Runtime、UI、持久化或世界包行为。
- 没有创建版本、发布提交或标签。
- 没有进行浏览器实测；task 00 不改变用户可见行为。

## 冻结的现有保护

| 边界 | 冻结的可观察行为 | 自动测试 |
|---|---|---|
| `beginTurn()` | 空行动被拒绝；实时 Session 不被准备阶段修改；旅行只先作用于私有副本 | `tests/runtime-v1-protections.test.js` |
| `stageTurn()` | 错误 plan ID、缺失 evidence、重复 block ID、非现场说话者和无说话能力人物被拒绝；失败后实时 Session 不变 | `tests/runtime-v1-protections.test.js`、原 `tests/gm-runtime.test.js` |
| `stageTurn()` → `commitTurn()` | stage 只产生候选 `nextSession`；提交前实时 turn/revision 不变 | `tests/runtime-v1-protections.test.js` |
| `commitTurn()` | 首个合法提交提升 turn/revision；同一基线上的后续陈旧提交被拒绝且不覆盖已提交状态 | `tests/runtime-v1-protections.test.js`、原 `tests/gm-runtime.test.js` |

冻结对象是行为，不要求后续 Runtime v2 保留当前函数名或对象形状。

## Red baseline

清单：`tests/known-failures/runtime-v2-red-baseline.json`

| 场景 | 错误码 | 失败阶段 | 证据方式 |
|---|---|---|---|
| 喝药 | `XF-STATE-RESOURCE-INVENTORY-NOT-APPLIED` | `commit-roundtrip` | 真实 Runtime 提交与 Session round-trip |
| Bark 开场 | `XF-STORYSTART-REQUIRED-ACTOR-EXCLUDED` | `opening-plan` | 真实 `beginTurn()` scene policy |
| 中文叙事 | `XF-LANGUAGE-LITERAL-LEAK` | `narrative-validation` | 真实 `stageTurn()` 接受含禁用英文短语的 draft |
| hydration | `XF-HYDRATION-STALE-OVERWRITE` | `hydrate-commit` | 真实 hydration、stage、commit 链路 |
| NPC 离场 | `XF-ACTOR-TEMPLATE-RESPAWN` | `context-selection` | 真实进入、离场、下一回合候选链路 |
| 保存失败 | `XF-PERSIST-HALF-COMMIT` | `persist` | provisional structural sentinel；02A 强制替换 |
| 自定义原型 | `XF-ARCHETYPE-PROJECTION-LOSS` | `session-create-roundtrip` | provisional structural sentinel + round-trip；task 03 强制替换 |

这些 `XF-*` 是测试 harness 的稳定结果码，不宣称当前产品已经返回这些错误码。

## Expected-failure 迁移规则

- runner 只有在错误码、阶段和副作用全部精确匹配 manifest 时成功。
- 缺陷意外消失、部分变化或产生额外副作用时，默认测试报告 baseline drift。
- 修复某个场景时，同一次变更必须把它迁入普通回归测试，并从 red manifest 删除。
- 不允许通过放宽 fixture、删除副作用断言或把场景改成 skip 保持全绿。
- structural sentinel 只能处于 `provisional`。保存失败必须在 `02A-atomic-guard-mvp` 换成真实失败注入测试；自定义原型必须在 `03-session-v2-and-migration` 换成真实角色投影行为测试。
- 对应阶段一旦能建立最小、无副作用测试 seam，替换立即成为该阶段门禁，不能继续沿用源码结构检查。

## 测试命令与结果

### 初始基线

```text
node --test
68/68 passed
SDL artifact: runtime-text-adventure-simulator-1784577475299-a855f6a46571cb70
```

### Task 00 聚焦测试

```text
node --test tests/baseline-script.test.mjs tests/known-failure-harness.test.mjs tests/runtime-v1-protections.test.js tests/release-tree-policy.test.mjs
9/9 passed
SDL artifact: runtime-text-adventure-simulator-1784580249539-abfdfa683cf5ce2f
```

### Expected-failure harness

```text
node scripts/known-failures/run-known-failures.mjs
7/7 matched
SDL artifact: runtime-text-adventure-simulator-1784580375445-9855d6d5d1698e74
```

### 规格与源码基线

```text
node scripts/spec/validate-spec-package.mjs .
spec package ok: 10 schemas, 10 required entries
SDL artifact: runtime-text-adventure-simulator-1784580375596-8e42c3e65bff9b9a

node scripts/spec/check-baseline.mjs .
v0.8.0 baseline tag, ancestry and protected source hashes match
SDL artifact: runtime-text-adventure-simulator-1784580376003-2cf8c92c44b0e6c7
```

### 收口全量测试

```text
node --test --test-reporter=tap
77/77 passed
SDL TAP artifact: runtime-text-adventure-simulator-1784580375265-2e2a79a12660d148
```

新增计数包含九个正式断言测试。`scripts/known-failures/` 下的两个辅助模块未被默认测试自动发现或重复执行。没有失败、跳过或 todo。

## 产品源码与测试修改审计

- `src/app.js`：未修改。
- `src/gm-runtime.js`：未修改。
- `src/session-runtime.js`：未修改。
- 现有测试：未修改任何原断言。
- 新增测试只冻结当前保护、red baseline 和发布树扫描策略。
- `check-baseline.mjs` 已验证标签目标、祖先关系以及冻结提交中三份核心源码 SHA-256；允许当前 HEAD 位于 v0.8.0 之后。
- `tests/baseline-script.test.mjs` 已在临时 Git 仓库验证：后继 HEAD 通过、移动标签失败、无关历史 HEAD 失败。

## 浏览器场景

未执行。task 00 没有用户可见改动；保存失败场景当前缺少可注入的浏览器外控制器 seam，暂用标记为 provisional 的结构化调用链 sentinel，02A 必须替换。

## 迁移与兼容

没有存档格式、世界包格式或运行时迁移。新增 JSON 仅用于工程规格、夹具和 red baseline。

## 延期发现

1. r2 的 `install-engineering-spec.ps1` 是无 BOM UTF-8；本机 Windows PowerShell 5 把中文字符串按 ANSI 解释并产生解析错误。本次按安装器声明的六个目录做等价机械复制。后续规格包应加 UTF-8 BOM、改用纯 ASCII 输出，或明确要求 PowerShell 7。
2. 保存失败只有 provisional 结构化调用顺序证据。02A 一旦建立最小无副作用控制器 seam，必须换成真实失败注入与状态断言。
3. 自定义原型使用 provisional UI 投影结构和 Session round-trip。task 03 一旦形成最小无副作用角色投影 seam，必须改为直接行为测试。
4. `ruling.status = allowed` 的通用裁定缺陷仍是 P0；本阶段没有新增第八个 fixture，留给 Resolver 阶段按确定性非法行动语义建立测试。

## 启动批处理文件检查

- Git 跟踪：`启动游戏.bat`
- 磁盘文件：`启动游戏.bat`
- `git diff --name-status`：没有 BAT 删除、新增或重命名
- 本阶段未修改、复制或重新编码任何 `.bat` 文件

## Git 状态与建议提交

根 `AGENTS.md` 有一条已跟踪的最小路由修改；其余 task 00 与 r2 规格文件均为未跟踪文件。`docs/review/` 中两份 memo 是任务开始前已有内容，本阶段没有修改。启动 BAT 没有差异。

建议独立审查通过后拆为：

1. `docs: install runtime-v2 engineering baseline`
2. `test: freeze v0.8.0 runtime protections`
3. `test: add seven-scenario known-failure harness`
4. `docs: record task 00 execution`

本轮没有创建提交。

## 回滚

task 00 没有产品源码变化。回滚只需移除本轮新增的工程规格目录、测试、runner、manifest 和本报告；现有产品运行时与 v0.8.0 标签无需恢复。

## 独立审查重点

1. 冻结测试是否只保护了正确行为，没有把无条件 `allowed`、假结算或提交早于保存固定成规范。
2. `beginTurn()`、`stageTurn()`、`commitTurn()` 的快照、验证、原子可见性和 stale rejection 是否覆盖充分。
3. 七个 `XF-*` 是否都代表真实已知缺陷，阶段和副作用是否准确。
4. 两项 structural sentinel 是否明确处于 provisional，并分别绑定 02A 与 task 03 的强制行为测试替换。
5. 默认测试和独立 harness 的迁移规则是否足以阻止静默漂移。
