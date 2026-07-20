# 07 — External WorldIR Compiler

## 目标

把当前文件搬运器升级为无损来源 + WorldIR + 本项目映射 + 兼容报告，明确导入状态，同时禁止把推断写成 External 官方语义。

## 必读

- WorldIR/Compatibility Schema
- `docs/engineering/05_EXTERNAL_IMPORT_COMPILER.md`
- 现有 WORLD_PACKAGE_SPEC 与 importer tests

## 允许修改

- `scripts/import-external-world.mjs` 及拆分模块
- package manifest/report
- library status display data
- importer tests

## 禁止

- 不直接执行 External script
- 不把 AI Task 原文全拼 Prompt
- 不静默遗漏字段
- 不宣称所有包一键可玩
- 不宣称掌握 External 私有运行时字段语义
- 不把低置信度模型推断直接写成硬约束

## 实施步骤

1. 保留 V34/V35 adapters。
2. 生成 WorldIR 和 sourceRefs。
3. Prompt scope/classification；无证据时使用 `unknown` 并生成诊断。
4. 静态位置原字段无损保留；仅在有证据时分解，其他情况标记 unresolved。
5. capability check 和错误码。
6. 输出 Imported/Compiled/Needs review/Playable/Rejected。
7. Playable 前运行 opening simulation。

## 必须新增或冻结的测试

- lossless reconstruction。
- sourceRef round-trip。
- unknown higher version rejection。
- ambiguous prompt scope remains unresolved。
- inferred location meaning cannot reach Playable without review。
- script unsupported report。
- language literal warning。
- Playable gate。

## 阶段门禁

全量 tests；importer suite；真实 Larion 转换报告保存为测试摘要但不提交世界内容。

## 阶段出口

转换结果能说明“哪里兼容、哪里不兼容”；运行时只挂载 Playable 包。

## 建议提交

1. `refactor: split external source adapters`
2. `feat: emit world-ir and compatibility reports`
3. `feat: gate playable world packages`
4. `test: cover importer semantic conflicts`
