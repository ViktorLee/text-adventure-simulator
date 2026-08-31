# Voyage AI pipeline evidence

本页整理可观察的 task split 与 stage responsibilities。`REVERSE_ENGINEERING` 表示从 authored packs、live docs 与 Alpha exports 归纳契约；不表示掌握 private backend source 或精确调用编排。

## Current default task split

**Alpha default authored / Beta default authored（2026-08-16）** 的 byte-identical default packs 含 14 个 task groups：

`generateStory`、`generateInitialStart`、`generateActionInfo`、`generateCharacterBackground`、`generateNPCIntents`、`generateNewNPC`、`generateNPCDetails`、`generateNPCUpdates`、`generateLocationDetails`、`generateRegionDetails`、`generateEncounters`、`ItemGenerationAndUsage`、`summarization`、`generateLearnedAbilities`。

旧 [`historical-default-world-20260722.json`](./archived-world-packages/historical-default-world-20260722.json) 已从 current behavior conclusion 排除。它缺少 current `generateStory` 中与 Narrator usage、Turn boundaries、Player agency 和 Combat narration 有关的重要 guidance。

## Stage/task responsibilities

### `generateActionInfo`

**Beta documented**：用于 combat、spell、skill check、social roll 等 mechanically weighted action。**Alpha observed** 的 `actionResults` 展示 action type、difficulty、success、damageType、impact 等已裁定结果。default `custom` 为空说明存在 base behavior；它仍不能证明 hidden implementation。

### `generateNPCIntents`

**Alpha/Beta default authored + current Beta documented**：Intent 是 NPC 想做、尚未 evaluated/resolved/narrated 的 proposal。combat actors 可以主动提出 consequential intents；out-of-combat intents 稀疏。proposal 只陈述 WHAT，后续 mechanics 与 Story 各自承担 resolution/rendering。

### `generateStory`

**Alpha/Beta default authored**：Narrator 接收 Player/NPC actions 与 Combat Results，渲染已确定的机械结果；它不决定 hit/miss/damage/status。一个 Turn 表现一个完整 beat，在下个 meaningful Player decision 处停止，并保持 Player agency。

### `generateNPCUpdates`

**Alpha/Beta default authored**：durable relationship change 限于当前、直接、在场且由 Player 引发的显著情感影响；party membership 要求明确、持续、互相同意的同行。**Alpha observed** 也显示 relationship/resource updates 位于 structured status 更新层。

### `summarization`

**Alpha observed**：`memoryBank`、`summaryState`、tier summaries 与 `systemResults.memory` 参与长期 continuity。default intent guidance 把 Past Summary / Recent Story 当作既成记录。完整 scoring、retention 与 pruning 是 **Unknown**。

## Alpha exported result buckets

Magnus 等 save 暴露：

```text
systemResults.intent
systemResults.planning
systemResults.story
systemResults.state
systemResults.memory
```

其内部可见 Player/NPC intent、Player Action Info、resolved actions、Trigger/encounter/music/damage results、Story message、State Trigger 与 memory results。per-turn `turnData` 另存 inputs、actions、NPC intents、Story、status updates 与 Trigger results。

这组 **Alpha observed** 证据支持阶段职责分离。每个 bucket 是否严格对应一次 provider call、是否存在 hidden retry/fallback/model chain，仍为 **Unknown**。

## Trigger orchestration

**Beta documented（2026-08-16 live check）**：含 `action` / `action-text` condition 的 Trigger 在 Planning phase、Story 前执行；其他 Trigger 在 State phase、Story 后执行。机械条件先通过，才消耗语义检查预算。任务中使用当前语义前应重新核 live page。

## Narrator responsibility

最强 contract：

```text
intent proposal
→ mechanically resolved action/combat result
→ Narrator renders the fixed result
→ State/Trigger/memory persists durable consequences
```

当 Story 与规则冲突，调查顺序应从 Narrator 实际收到的 result payload 开始。上游缺失或错误时修正 responsibility boundary；只有 payload 正确而 prose 越界时再考虑 prompt/contract/validator。

## Evidence boundaries

- Custom authored worlds 证明作者可如何扩展各 task slot，不能证明 Engine 必然采用这些政策。
- current Beta docs 不能反向覆盖 Alpha save behavior。
- default pack instruction 证明 authored contract，不能证明每次执行都无偏差。
- private provider call count、retry、prompt wrapper、token budgeting 与 source code 继续 **Unknown**。

完整跨来源综合见 [`VOYAGE_BEHAVIOR_REFERENCE_20260816.md`](./research-snapshots/2026-08-16/VOYAGE_BEHAVIOR_REFERENCE_20260816.md)。
