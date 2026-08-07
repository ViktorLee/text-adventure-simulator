# 00 — Preflight and Frozen Baseline

## 目标

建立可重放的 v0.8.0 起点，把当前自动测试未覆盖的核心错误冻结为测试和夹具。本阶段不修产品行为。

## 必读

- `docs/engineering/01_BASELINE_AND_SCOPE.md`
- `docs/engineering/08_TEST_STRATEGY.md`
- `docs/engineering/11_ACCEPTANCE_SCENARIOS.md`
- 现有 `AGENTS.md` 备份、`SDL.md` 和所有当前测试入口

## 允许修改

- `tests/fixtures/refactor/`
- 新的 baseline/failure 测试文件
- `docs/engineering/reports/` 中的执行记录
- 仅为提高可测试性而导出无副作用纯函数，需单独说明

## 禁止

- 不修失败测试
- 不改用户可见行为
- 不发布版本
- 不把失败测试写成 `skip` 后直接宣布完成

## 实施步骤

1. 验证 HEAD/tag/工作区和 SDL 状态。
2. 运行全量测试并保存 TAP 摘要。
3. 使用包内 fixtures 为药水、Bark 开场、语言、hydration、离场 NPC、保存失败和自定义原型建立复现。
4. 记录哪些测试在旧实现上失败，哪些因当前架构无法直接测试。
5. 对无法测试的路径只做最小 seam，不开始新架构。

## 必须新增或冻结的测试

- 至少 7 个核心复现。
- 发布 ZIP 禁止项扫描测试。
- 测试必须断言真实状态前后和刷新 round-trip，不能只查正则。

## 阶段门禁

`node --test` 必须保持全绿；另建 expected-failure harness，只有在 7 个已知问题以预期错误码和阶段失败时才返回成功。
`node scripts/spec/validate-spec-package.mjs .`
`node scripts/spec/check-baseline.mjs .`

## 阶段出口

有一份明确的 red baseline manifest：场景、预期错误码、失败阶段和副作用固定；默认测试全绿，没有产品修复混入。用户确认后进入 01/02。

## 建议提交

1. `test: add runtime-v2 failing regression fixtures`
2. `docs: record v0.8.0 red baseline`
