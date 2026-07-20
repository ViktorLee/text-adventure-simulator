# 02 — Stable Core Contracts and Schema Validation

## 目标

冻结首个垂直切片所需的稳定核心契约，建立浏览器/Node 共用验证器；WorldIR、StoryStartIR、完整 NarrativeDraft 扩展等保持版本化实验状态。

## 必读

- `docs/engineering/02_TARGET_ARCHITECTURE.md`
- `docs/engineering/03_RUNTIME_CONTRACTS.md`
- `docs/engineering/03A_CONTRACT_STABILITY.md`
- `schemas/runtime-v2/contract-stability.json`

## stable-core 范围

- Session envelope、revision、transaction identity、appliedOpIds。
- StateOp 公共 envelope、`resource.adjust`、`inventory.adjust`。
- TurnIntent 最小结构。
- TurnResolution 最小 ruling/approvedOps/narrative contract。
- TurnCommitResult。

## experimental/provisional 范围

只验证当前内部一致性，不宣布永久冻结：完整 Session 分区、NarrativeDraft observations、其他 StateOp、StoryStartIR、WorldIR、CompatibilityReport。

## 允许修改

- `src/runtime/contract-runtime.js`
- `schemas/runtime-v2/`（需同步 stability registry）
- 独立契约测试和正反夹具

## 禁止

- 不迁移存档、不接 UI。
- 不让验证器自动修复数据。
- 不引入任意 JSON patch。
- 不把 experimental schema 写成“无 unresolved TODO”的稳定接口。

## 必须测试

- stable-core 每种结构合法/非法样本。
- StateOp 首批 op 的边界和 unknown property。
- TurnCommitResult 的 commit/save/error 分类。
- CompatibilityReport 的 blocking 反例必须被确定性 validator 拒绝。
- 所有 `$ref` 可解析，夹具真正通过对应 Schema。

## 阶段门禁

默认全量测试绿色；contracts suite；Schema/fixture validator；Playable 正反报告。

## 阶段出口

首个药水垂直切片只依赖 stable-core；实验契约有明确版本、负责人和提升条件，不以“全部冻结”作为完成标准。
