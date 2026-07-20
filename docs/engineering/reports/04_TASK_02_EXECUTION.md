# Task 02 执行报告

日期：2026-07-21  
分支：`refactor/foundation`  
实施基线：`4047f4a1f7111453e3237371948ee7d2f2c307e2`

## 完成范围

- 新增零依赖 `contract-runtime.js`，以同一 IIFE 文件支持浏览器全局和 CommonJS。
- 提供按契约名称调用的纯验证接口，返回 `{ ok, errors }`；验证过程不修改输入，不填默认值，不转换类型，不删除字段。
- 实现 stable-core 当前需要的受限 Schema 关键词子集，并公开 supported keyword 列表。
- stable-core 根路径和引用路径遇到未支持关键词时显式失败。
- 冻结 Session envelope、首批 StateOp、TurnIntent、TurnResolution 最小边界和 TurnCommitResult。
- 建立单一 CompatibilityReport Playable 状态重算和阻断门禁。
- 为全部 Runtime v2 Schema 补齐可审计的 registry 版本、负责人和提升条件。
- 新增 stable-core 合法、非法和 unknown-property 夹具以及独立 contracts suite。

## 稳定边界

### Session envelope

- `format = "tas-session"`
- `formatVersion = 2`
- `sessionId`
- 唯一权威 `session.revision`
- `transactions.lastTransactionId`
- 唯一的 `transactions.appliedOpIds`

`transactions.revision` 已从 v2 Schema 删除。完整 Session 分区继续保持 provisional-core。

### StateOp

stable-core 只包含公共 envelope、`resource.adjust` 和 `inventory.adjust`。空 ID、零库存变化、未知字段和未列入 stable-core 的 kind 会被拒绝。其他已草拟操作仍为 provisional-core。

### Turn contracts

- `TurnIntent.contractVersion = 1`。
- TurnResolution 只冻结 transaction/base revision、ruling、approvedOps 和 narrativeContract 最小结构。
- TurnCommitResult 确定性区分 committed、conflict、rejected、recoverable-save-error 和 aborted，并验证 persistence、revision 与 error phase 组合。

## 验证器边界

该实现是 TAS stable-core 的受限关键词解释器，不是通用 JSON Schema Draft 2020-12 validator。当前支持：

```text
$schema $id $ref $defs $comment title description
type const enum required properties additionalProperties
items minItems maxItems uniqueItems minLength minimum maximum
oneOf allOf not if then else
```

experimental/provisional Schema 本阶段只验证 JSON 可解析、`$id`、registry 元数据以及全部跨文件 `$ref`/JSON Pointer 可解析。完整领域语义留给对应后续阶段。

## 修改文件类别

- 运行时：`src/runtime/contract-runtime.js`
- Schema 与稳定性注册表：`schemas/runtime-v2/`
- 最小规格同步：`03_RUNTIME_CONTRACTS.md`、`03A_CONTRACT_STABILITY.md`
- 测试：`tests/runtime-v2-contracts.test.js`
- 夹具：`tests/fixtures/refactor/contracts/` 与 CompatibilityReport 正反例

## 验证结果

```text
node --check src/runtime/contract-runtime.js
passed

node --test tests/runtime-v2-contracts.test.js
8 passed, 0 failed

node --test
88 passed, 0 failed
```

contracts suite 覆盖：

- stable-core 合法、非法和 unknown-property 样本；
- stable StateOp ID、kind、quantityDelta 和字段边界；
- TurnCommitResult 状态组合；
- stable 路径 supported keyword 审计；
- 全部 Schema `$id`、registry 版本/负责人/提升条件；
- 全部跨文件 `$ref` 和 JSON Pointer；
- 正夹具通过、反夹具拒绝对应 stable-core Schema 路径；
- Playable 正反报告；
- 浏览器全局与 CommonJS 输出一致；
- 输入保持不变。

本阶段未运行发布 ZIP 流程，也未进行浏览器 E2E；Task 02 没有 UI 接入。

## 遗留风险与延期

- `docs/engineering/04_SAVE_MIGRATION.md` 仍保留旧的 `transactions.revision` 迁移草案；本阶段只获准同步 03/03A，该处应由 Task 03 按唯一 `session.revision` 决定更新。
- Session、其他 StateOp、NarrativeDraft、StoryStartIR、WorldIR、CompatibilityReport 和 MigrationReport 尚未整体冻结。
- 当前验证器只覆盖声明的关键词子集；后续 stable 路径新增关键词时必须先扩展实现和正反测试。
- reducer、resolver、持久化迁移、UI 接入和 Atomic Guard 均留给后续阶段。

## 版本与回滚

Task 02 建立内部契约和测试基础，没有接入当前生产 UI 或 v1 存档。无需在本提交发布产品版本。回滚本提交即可完整移除本阶段实现；没有数据迁移副作用。
