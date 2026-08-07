# 13 — Performance and Library

## 目标

解决大世界详情并行加载、上下文体积、资料库恢复和长会话性能，建立预算。

## 必读

- baseline performance findings
- library endpoints
- context builder

## 允许修改

- `scripts/library-manager.mjs`
- app library views
- indexes/cache and performance tests

## 禁止

- 不牺牲哈希验证
- 不把完整世界送到浏览器/模型
- 不用无界缓存

## 实施步骤

1. 世界列表摘要接口与按需详情。
2. 请求取消和去重。
3. 回收站恢复闭环。
4. context token/字符预算。
5. 1000+ 实体、100 回合基准。
6. 缓存 invalidation 依据 hash/version。

## 必须新增或冻结的测试

- 新游戏页网络请求数量。
- 大世界首屏时间。
- 搜索/context p95。
- 回收站冲突恢复。
- cache stale。

## 阶段门禁

全量 tests + perf budget script + library E2E。

## 阶段出口

性能预算记录且不退化；资料库错误态和恢复完整。

## 建议提交

1. `perf: lazy-load world details`
2. `feat: complete library restore flow`
3. `test: add large-world performance budgets`
