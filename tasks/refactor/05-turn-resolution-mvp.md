# 05 — Turn Resolution MVP

## 目标

实现最小可玩规则裁定：行动不再全部 allowed，能检查普通行动、使用物品、资源、旅行和简单冲突。

## 必读

- TurnIntent/Resolution Schema
- `docs/engineering/02_TARGET_ARCHITECTURE.md`
- 两项会话设置决定

## 允许修改

- `src/runtime/rule-resolver.js`
- `src/gm-runtime.js` 编排
- resolver tests 和 fake dice/seed

## 禁止

- 不做完整战斗系统
- 不让模型决定 roll 或 op
- 不用自然语言正则直接修改状态

## 实施步骤

1. 意图解析先支持 free-action/use-item/travel/interact/simple-check。
2. 目标歧义返回 clarification。
3. gameIntensity 映射 DC、资源压力和失败严重度。
4. 输出 approvedOps 和 narrative contract。
5. blocked/partial/check 都有稳定语义。

## 必须新增或冻结的测试

- 空输入/离谱行动/不可用物品/资源不足。
- 满 HP 药水。
- travel 邻接。
- 同 seed 结果可重放。
- 设置变化产生可观察差异。

## 阶段门禁

全量 tests；resolver suite；A01/A02 的非 UI 集成。

## 阶段出口

所有行动都有明确 ruling；至少药水、旅行和简单检查形成真实闭环。

## 建议提交

1. `feat: add turn intent parser`
2. `feat: add deterministic rule resolver`
3. `test: cover intensity and failure outcomes`
4. `refactor: remove unconditional allowed ruling`
