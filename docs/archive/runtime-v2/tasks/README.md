# Runtime v2 阶段任务

## 依赖顺序

```text
00 冻结基线
→ 01 发布卫生
→ 02 稳定核心契约
→ 02A Atomic Guard MVP
→ 03 Session v2 迁移
→ 04 StateOp / Reducer
→ 05 Resolver MVP
→ 06 Story Start Compiler
→ 07 External WorldIR
→ 08 Context / Memory / Language
→ 09 完整 Atomic Turn Controller
→ 10 UI Runtime Unification
→ 11 Browser E2E / Accessibility
→ 12A Quest Lifecycle
→ 12B Relationship Projection
→ 13 Performance / Library
→ 14 Final Migration / Release Gate
```

`12C Live World` 是可选阻塞阶段，不属于当前发布硬门，需单独产品决策。

任务 01 与 02 在冻结基线后可以并行分析；任务 03 不能绕过 02A。任务 06 可在 05 后与 07 部分并行，但不得绕过 Session/StateOp 契约。

## 每阶段三步

1. 分析对话：不改产品代码，输出调用链、差异、测试和风险。
2. 实现对话：只做当前任务，按提交拆分。
3. 独立复审对话：新对话审查 diff、运行门禁、找测试漏洞。

默认 `node --test` 始终保持绿色。任务文件中的阶段出口是继续下一阶段的硬门。
