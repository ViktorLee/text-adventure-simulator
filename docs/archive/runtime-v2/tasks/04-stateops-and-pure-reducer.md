# 04 — StateOps and Pure Reducer

## 目标

让所有持久状态变化只经过白名单 StateOp 和纯 reducer，建立幂等、边界和结算投影。

## 必读

- StateOp Schema
- `docs/engineering/03_RUNTIME_CONTRACTS.md`
- 当前 player/items/resources/scene/quest 结构

## 允许修改

- `src/runtime/state-ops.js`
- `src/runtime/state-reducer.js`
- `src/runtime/settlement-projector.js`
- reducer tests

## 禁止

- 不调用模型、DOM、文件系统或随机数
- 不提供通用 patch
- 不让 settlements 驱动状态

## 实施步骤

1. 实现 validate/sort/apply batch。
2. 整批原子：任一非法 op 时原 session 不变。
3. 记录 appliedOpIds 和报告。
4. 实现资源、库存、状态、人物、移动、任务、关系、事实、时间和 scene ops。
5. 从 old/new/applied ops 生成结算。

## 必须新增或冻结的测试

- 每种 op 的边界和非法引用。
- batch rollback。
- op/transaction 幂等。
- 药水 fixture 真正通过。
- NPC move 后模板不会覆盖实例。

## 阶段门禁

全量 Node tests；reducer suite；随机生成 1000 组合法/非法 op 的不变量测试。

## 阶段出口

不存在绕过 reducer 的新状态写入；settlement 完全派生。

## 建议提交

1. `feat: add state-op reducer`
2. `feat: derive settlements from applied ops`
3. `test: cover reducer invariants and idempotency`
