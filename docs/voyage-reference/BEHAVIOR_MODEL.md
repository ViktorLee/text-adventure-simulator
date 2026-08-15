# Voyage 行为模型

## 最受支持的 Turn pipeline

```text
Player input
→ Planning / intent classification
→ one or more Player action interpretations
→ relevant NPC intent proposals
→ mechanical resolution / conflict / costs
→ structured action and combat results
→ Story rendering
→ State-phase triggers and durable updates
→ memory / summary handoff
```

这是 **Inference**，由 current Beta documented、Alpha/Beta default authored 与多份 Alpha observed 共同支持。它描述责任阶段，不声称 private backend 的精确 model-call 数量。live Trigger 文档中“两次 AI calls”的描述属于 Trigger phase 语境；Alpha export 还展示 intent/planning/story/state/memory 等更丰富的结果分区。

## Planning 与动作解释

**Beta documented**：含 `action` 或 `action-text` 条件的 Trigger 在玩家行动后、Story 生成前进入 Planning phase；其余 Trigger 在 Story 后进入 State phase。

**Alpha observed**：一个自然语言输入可产生多个 structured actions。Tavio 的单条复合输入同时产生 `other` 与 `attack`；因此 one input != one verb。`actionResults` 可记录 type、difficulty、successLevel、score、damageType 与 impact 等结果。

动作的 intended result、cost 与 durable consequence 是不同维度。Magnus 的 `impossible` 尝试仍消耗 mana；失败也可能招致 NPC counteraction 或世界反应。

## NPC intent proposal

**Alpha/Beta default authored** 定义 Intent 为 NPC 想采取、尚未 evaluated/resolved/narrated 的动作。combat 中参与 NPC 可按 tier 产生一个或多个 intents；out of combat 严格稀疏，通常为零，最多聚焦 1–2 个 NPC。passive watching、thinking、posing 不构成 consequential intent；intent 写 WHAT，Story generator 写 prose。

**Alpha observed** 的 `npcIntentResults.modelResult.intents` 与 resolved `actionResults` 分开保存。Magnus、Senna、Tavio、Cyran traces 显示 NPC 可在玩家说话、`Continue`、离开或普通行动时继续 attack、defend、evade、preventAttack 或 subdue。

## Mechanical resolution 与 Story

**Alpha/Beta default authored** 的 Narrator contract 说明 combat 由 Engine mechanically simulated，Combat Results 是上游固定结果。Narrator 负责自然表现，不自行决定 hit/miss、damage amount 或 status effect。

**Alpha observed** 中 structured attack/damage、resource/status updates 与后续 Story 对齐。defend、evade、preventAttack、subdue 会参与正式 conflict；Cyran trace 中 raw 11 damage 在 subdue effect 后成为 0。

Story 以一个完整 beat 为单位：呈现行动与即时后果，在下一个 meaningful Player decision 处停止。回合长度是 soft guidance；required events、beat completeness 与 player handoff 才是核心边界。

## Durable persistence

**Alpha observed** 显示一个 Turn 可原子产生多类持久后果：damage、resource、relationship、inventory、quest objective、XP、event completion 与位置等。`statusUpdates`、Trigger 结果和其他 state records 承担 durable result；Narrator prose 本身不取代这些结构。

UI/Story 可流式呈现，权威状态应在完整 resolution/validation 后提交。这项“提交时机”来自历史 Alpha 观察，具体 TAS transaction 仍由 TAS Authority 决定。

## Trigger 与 Narrative Event

**Beta documented（2026-08-16 live check）**：Trigger 以条件决定唯一 phase；结构条件先过滤，再运行有限的 semantic checks；条件通过后 effects 确定应用。Narrative Event 由 Trigger 显式开始，`beats` 同时引导 storyteller 和 intent logic；它跨 Turn 保持 active，完成后应用 `onCompleteEffects`。`targetTurns`、stopped/resume 与 force-complete fallback 等时效性语义每次设计任务都需重新查 live page。

**Alpha observed**：Homecoming、First Blood 与 Overboard 都在 Turn 0 建立 durable event state，并跨 Turn 完成或影响后续进展。

## Turn 0

**Alpha/Beta default authored**：Initial Start 建立地点、角色与 active scene，完成可玩的 handoff 后让玩家接管。

**Alpha observed**：Turn 0 可在没有 Player input 时同时初始化 authoritative location、package storage、Narrative Event、Story、summary 与 memory。对 TAS 最有价值的责任边界是 authority first → narrative rendering；具体 TAS opening pipeline 继续由 `docs/tas/` 决定。

## Memory / summary handoff

**Alpha observed**：`memoryBank`、`summaryState`、`systemResults.memory` 与 per-turn story/state results 共同构成 continuity。default NPC Intent guidance 把 Past Summary + Recent Story 当作避免重复 beat 的权威历史输入。

完整 ranking、retention、pruning、hidden payload 与 token budget 仍是 **Unknown**。可复用结构是 compact summary + relevant memory + structured facts。

## TAS 参考价值

Voyage 最稳定的经验是：proposal、resolution、rendering、persistence 分属不同职责。遇到叙事错写战斗、NPC 越权或 state 漂移时，先检查上游 structured result 与 responsibility boundary，再决定是否需要局部 validator。这样能减少重复 gate 和多层 guard。
