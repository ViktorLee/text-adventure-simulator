# External 导入编译器规范

## 0. 认识边界

本项目可以观察 External 世界包的文件、字段、内容关系和在本项目中的实际表现，但没有 External 私有 World Engine 的完整实现规范。

因此本规范只定义：

- 如何无损保存 External 来源；
- 如何把可明确识别的内容提取到本项目 WorldIR；
- 如何记录本项目为运行需要作出的映射与假设；
- 如何阻止未确认的语义被伪装成“官方兼容”。

任何映射必须带有 `interpretationStatus: explicit | inferred | unresolved`。`inferred` 必须有 sourceRef、理由和置信度；`unresolved` 必须进入兼容报告，并在影响玩法时阻止 `Playable`。

## 1. 产品定位

导入工具不得再宣称“把任意 External 世界包一键变成可直接游玩的世界”。准确状态为：

```text
Imported       原始来源已无损读取
Compiled       已生成 WorldIR 和本项目模板
Needs review   存在非阻断歧义、本地化待确认或已保留但未启用的来源扩展；没有运行 blocker 时允许挂载测试
Playable       阻断检查和开场模拟全部通过，且没有待审诊断
Rejected       版本不支持、来源损坏或存在无法表达的硬冲突
```

## 2. 编译流水线

```text
External JSON
  → Source Adapter (V34/V35/...)
  → Lossless Source Store + canonical hash
  → Normalized WorldIR
  → StoryStart/Prompt/Quest extraction + project mapping
  → Engine capability check
  → Native package build
  → deterministic validation
  → opening simulation fixtures
  → compatibility report
```

### 版本适配器

每个来源版本有独立 adapter。V34→V35 的确定性迁移可以保留，但不能假设未来版本只需增加常量。高版本未知字段进入明确错误，不静默兼容。

## 3. WorldIR

WorldIR 不是运行时 Session，也不是原 External JSON。它保存：

- 元数据和语言；
- 实体模板及稳定引用；
- Story Start 结构语义；
- 任务模板；
- Narrative policies；
- 本地化资源；
- 原始字段 sourceRef；
- 不支持功能和歧义列表。

原始来源继续保存在 provenance，任何 WorldIR 字段都能回到源路径。

## 4. Story Start Compiler

自由文本开场应提取为结构化 `StoryStartIR`。只有文本中明确表达、或经人工确认的内容可以成为硬约束；模型推断不得直接升级为权威事实：

- 起始地点和 area；
- required/optional/forbidden participants；
- 进入、离开、移动等初始 transitions；
- 事件 beats；
- 对白的“逐字要求”或“语义意图”；
- 初始任务提议；
- stopping condition；
- literal phrase 的本地化策略；
- sourceRefs 和置信度。

### 冲突规则

- 剧情要求某人物进入时，模板默认居所不能阻止动态 entry transition。
- 同一人物同时 required 和 forbidden 是阻断错误。
- required participant 不存在是阻断错误。
- “不得出现其他人物”只限制本次开场，不删除地点模板候选。
- 开场文本中固定英文短语若目标 narrativeLanguage 不同，必须经过本地化决策，不能原样硬拼。

## 5. Prompt 分类

External AI Task 不能整段直接拼给 Narrator。先保留原文，再映射为本项目 policy：

```text
scope: narration | dialogue | opening | turn | task | validator | unknown
strength: hard | soft
form: semantic | literal | format
languagePolicy: translate | preserve | localize-key | internal-only
priority: platform > engine > world > story-start > character
```

例如 `Never write in second person` 的原始作用域若没有来源元数据证明，不能擅自宣称 External 只将其用于 narration。适配器应输出 `scope: unknown` 与 `PROMPT-012 ambiguous scope`；本项目若决定仅约束旁白，应把它记录为项目侧 policy override，而非 External 官方语义。

## 6. 静态位置语义

来源中的人物 location 字段必须无损保留。只有字段名、结构关系、公开说明或可重复实验足以支持时，adapter 才能映射为：

- `homeLocationId`
- `initialLocationId`
- `commonLocationIds`
- `storyStartPlacement`

V35 静态 NPC 定义中能够解析到已导入地点的 `currentLocation` / `currentArea`，映射为本项目的 `defaultLocationId` / `defaultAreaId` 模板元数据，并标记为 `inferred`。该映射不创建 Session v2 人物实例，也不强制开场位置。只有默认或唯一开场实际需要初始放置、且位置仍无法解析时，才形成运行 blocker。

证据不足时输出 `unresolvedLocationMeaning`，不得强行归类。无论来源字段最终含义为何，都不能直接覆盖 Session v2 中已经提交的动态位置。

## 7. 人物投影

世界模板至少保留并可检索：

- publicSummary / gmSummary
- personality / speech guidance
- motivations / current desire
- opinions / relationships
- knowledge / secrets
- hardFacts / capabilities
- mechanics
- sourceRefs

送入回合上下文时按 token 预算压缩，但不能在导入阶段破坏性丢失。

## 8. 本地化

每个字段标记：

- 玩家可见且可翻译；
- 专名；
- 模型内部指令；
- 必须逐字保留；
- 仅来源追踪。

核心运行时使用 `uiLanguage` 与 `narrativeLanguage`；`worldSourceLanguage` 只描述来源。

## 9. 兼容报告错误码

建议前缀：

```text
SRC-*    来源与版本
REF-*    实体引用
START-*  Story Start
PROMPT-* Prompt 作用域和冲突
LANG-*   本地化
CAP-*    当前引擎不支持的机制
QUEST-*  任务结构
SIM-*    开场模拟
```

阻断示例：

```text
START-008 required actor is also forbidden
START-011 required actor reference missing
LANG-003 literal phrase has no target-language policy
CAP-006 source script cannot be represented by safe conditions and StateOps
```

## 10. 发布门

`Playable` 不是导入器可随意填写的标签。JSON Schema 负责局部字段形状，确定性 `computeCompatibilityStatus()` / `assertPlayableCompatibilityReport()` 拥有最终业务门禁；持久化的 status 必须与重算结果一致。`mountable` 是独立的测试运行门：由 `blocksPlayable` 诊断和阻断检查决定，允许无 blocker 的 `Needs review` 世界进入测试。

世界包只有在以下条件全部通过时计算为 Playable：

- lossless reconstruction hash 通过；
- 实体引用和文件哈希通过；
- `unaccountedSections` 为空；
- 所有影响玩法的 `unresolved` 映射均已人工确认或降级为不参与运行；
- Story Start 无阻断冲突；
- 所有 literal 文本有语言策略；
- 初始任务可表达；
- 至少一个开场执行模拟通过；
- 报告中无 severity=error。


任何 `status: playable` 与诊断、blocking diagnostic 或失败检查同时存在时，validator 必须拒绝报告。普通警告、未启用的未知 Prompt 作用域、已保留的未知扩展和禁用的 External script 会保持 `Needs review`，且不会自行阻止挂载；实体引用损坏、来源重组失败、Schema 失败，以及默认/唯一开场无法建立初始状态仍然阻断。
