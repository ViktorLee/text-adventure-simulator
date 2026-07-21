# 06 — Story Start Compiler

## 目标

把自由文本开场转成结构化参与者、transition、beats、对白和任务提议，解决指定人物被静态位置排除。

## 必读

- StoryStartIR Schema
- `docs/engineering/05_EXTERNAL_IMPORT_COMPILER.md`
- Larion 开场 fixture，仅作为通用机制样本

## 允许修改

- `src/runtime/story-start-compiler.js`
- importer 的 Story Start 输出
- opening runtime 和 tests

## 禁止

- 不写 Bark/Ember 特判
- 不通过改 Larion 文案绕过机制
- 不允许 required+forbidden 冲突继续生成

## 实施步骤

1. 定义 deterministic fields 与需要 AI/人工分析的 fields。
2. required participant 创建 initial actor transition。
3. 编译 literal/semantic dialogue。
4. 任务先为 offered。
5. 构建 opening TurnResolution 和 NarrativeContract。
6. 生成兼容错误。

## 必须新增或冻结的测试

- A03。
- required/forbidden 冲突。
- missing actor。
- “不得出现其他人物”。
- template home 与 story entry 并存。

## 阶段门禁

全量 tests；Story Start suite；至少对 Larion 22 个开场跑编译统计，无阻断冲突才允许 Playable。

## 阶段出口

Bark 类开场可由通用 transition 表达；任何冲突在运行前报告。

## 建议提交

1. `schema: formalize story-start IR`
2. `feat: compile opening participants and beats`
3. `test: cover Larion opening compatibility`
