# 08 — Context Memory and Localization

## 目标

接入相关实体检索、正史记忆、完整人物上下文和语言分层，消除谜语化和中英硬拼的系统原因。

## 必读

- `docs/engineering/06_NARRATIVE_LOCALIZATION.md`
- 当前 narrative smoke、library context 和 world prompts

## 允许修改

- `src/runtime/context-builder.js`
- narrative validator
- session canon selectors
- language settings and tests

## 禁止

- 不无限塞整世界
- 不用最近三回合代替正史
- 不硬编码 Larion 翻译
- 不让语义审稿改状态

## 实施步骤

1. 建立 fact/event/thread memory。
2. 按行动检索实体和 Lore。
3. CharacterContext 保留 desire/personality/relationship/speech/knowledge。
4. 分离 UI/narrative/source language。
5. Prompt scope 和 literal policy。
6. 对白去外围引号并增加 groundedness/directness 验证。

## 必须新增或冻结的测试

- A04/A10/A13。
- Ember 类人物资料投影测试。
- 未提供旧事的对白拒绝。
- 50 回合早期事实检索。
- token/字符预算有上限。

## 阶段门禁

全量 tests；context/memory/localization suite；真实模型 smoke 可选但结果不阻断确定性门禁。

## 阶段出口

中文世界/英文源世界输出语言稳定；人物说话依据完整且长期事实可检索。

## 建议提交

1. `feat: add canon and relevance context builder`
2. `feat: separate narrative language policies`
3. `feat: validate dialogue grounding`
4. `test: cover long-horizon continuity`
