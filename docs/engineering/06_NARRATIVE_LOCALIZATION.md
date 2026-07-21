# 叙事、人物上下文与本地化规范

## 1. 语言分层

Session 明确保存：

```text
uiLanguage           界面文本
narrativeLanguage    正文与对白输出语言
worldSourceLanguage  世界包来源语言
```

UI 语言变化默认不自动改现有会话叙事语言。创建会话时可继承 UI 语言，之后单独设置。

世界包固定短语必须属于：

- `localize-key`：按目标语言取值；
- `semantic`：保留含义，由 Narrator 用目标语言表达；
- `literal-preserve`：确有产品理由逐字保留，并在兼容报告中可见。

## 2. 旁白与对白作用域

- 旁白可要求第三人称、时态和视角。
- 人物对白允许自然使用第一、第二人称。
- 任何“禁止你/我”“不要提问”等规则必须声明 scope。
- 世界风格不能覆盖人物自己的 speech guidance 和硬事实。

## 3. CharacterContext

进入 Narrator 的人物最小结构：

```text
instanceId / templateId / name
role in current scene
publicSummary
relevant gmSummary
personality traits
current desire
relationship to player
speech guidance
known relevant facts
hardFacts
capabilities
current status
```

Context Builder 按当前行动和地点检索相关条目，不把整个人物档案无限塞入 Prompt。压缩要保留“为什么在这里、现在想做什么、怎么说话、不能做什么”。

## 4. 连续性

Narrator 上下文由四层组成：

1. 当前权威状态和 approved resolution；
2. 当前行动相关的正史 facts/events；
3. 当前人物关系、知识和未决线索；
4. 最近正文窗口，用于语气和表面连续。

最近三回合尾部只能是第四层，不能充当完整记忆。

## 5. 对白契约

- JSON `text` 不含 `“”`、`""`、`「」` 等外围引号。
- 渲染器是唯一负责引号、姓名和 delivery 的层。
- delivery 只写语气、神情、音量和说话状态，不承载完整动作。
- 不允许无来源的“上回那件事”“你又来了”等旧事指代。
- 角色的请求、威胁和意图应可从对白或紧邻叙述中识别；禁止为了“有潜台词”牺牲基本可理解性。

## 6. Narrative Validator

确定性检查：

- block 结构和唯一 ID；
- dialogue speaker 在场且可说话；
- character action 与能力一致；
- 外围引号、Narrator 标签、未授权角色；
- required fact/op evidence 引用完整；
- 目标语言中的明显固定英文泄漏；
- 长度、空块和重复块。

语义检查：

- 证据文本是否支持 required fact/op；
- 是否创造未批准的状态结果；
- 是否编造未提供的旧事；
- 是否与人物欲望、知识或硬事实冲突；
- 是否无故含糊、谜语化或用奇怪被动句规避第二人称。

语义审稿失败时可以针对 block 重写，但不得改变 TurnResolution。

## 7. 失败与重试

- 第一次生成结构无效：带精确错误重试一次。
- 第二次仍无效：保留 resolution，UI 显示可重试错误，不提交。
- 不能用通用兜底句假装所有 required facts 都有证据。
- 用户取消或切换会话时，生成结果不得串入另一会话。
