# Voyage state evidence

本页描述 Alpha exports 与 current Beta documented mechanisms 可证明的状态职责，不把 Voyage schema 变成 TAS schema。

## Alpha exported stage/result structure

**Alpha observed** 的长 save 可见：

```text
systemResults.intent
systemResults.planning
systemResults.story
systemResults.state
systemResults.memory
systemResults.logs
```

它们分别保存 intent results、action/resolution/Trigger/damage results、Story output、State-phase results 与 memory retrieval/update。该分区证明 exported responsibilities；它不证明每个 bucket 等于一次 private provider call。

## `turnData`

Alpha per-turn evidence 常见：

- `playerInputs`
- `actionResults.modelResult.actions`
- `npcIntentResults.modelResult.intents`
- `storyMessage` / `storyParagraphs`
- `statusUpdates`
- `planningTriggered`
- `stateTriggered`
- `locationContext`
- music/log/previous update records

关键边界：raw Player input、intent proposal、resolved action、Narrator prose 与 durable update 各自可审计。`npcIntentResults` 不是结果；Story 也不替代 `statusUpdates`。

## Action and state updates

**Alpha observed**：`actionResults` 记录 actor、type、difficulty、success、damage metadata 等 resolution；`statusUpdates` 记录 resource、relationship、inventory、quest/event 等持久后果。一个 Turn 可包含多 actor、多 action 与跨 subsystem cascade。

失败或 `impossible` result 仍可伴随 cost/state update。raw combat damage 也可被 defense/subdue/mortality effect 改成不同的 final applied amount。

## Trigger storage and phases

**Beta documented（2026-08-16 live check）**：Trigger 可读取/写入 boolean/string/number/array storage，并执行 quest/event/resource/location 等 effects。`action` / `action-text` condition 选择 Planning phase；其他 condition 选择 Story 后 State phase。

**Alpha observed**：`planningTriggered`、`stateTriggered` 与 `triggerWritable` 展示 phase result 和跨 Turn storage。Homecoming Turn 0 已初始化 occasion flags，证明 opening 可先建立 durable package state。

## Narrative Event durable state

**Beta documented**：Event 具有 inactive/active/stopped/completed lifecycle；由 Trigger start，active 时 `beats` 进入 storyteller/intent context，完成时应用 `onCompleteEffects`。`targetTurns` 为 soft pacing，并存在当前文档所述 fallback；使用前需重新核 live semantics。

**Alpha observed**：Homecoming、First Blood、Overboard 的 Event 在 Turn 0 建立，并在后续 Turn 持续、完成或与 combat/quest state 同 Turn 更新。

## Memory and summaries

**Alpha observed**：

- `memoryBank` 保存带 tick/score/entity 等 metadata 的长期材料；
- `summaryState` / tier summaries 压缩既成故事；
- `systemResults.memory` 保存 memory retrieval/update 结果；
- Recent Story + Past Summary 为 NPC intents 的 continuity input。

完整 ranking、retention、pruning 与 conflict resolution 仍是 **Unknown**。curated conclusion只保留职责：structured facts、compact summary、relevant memory 共同服务后续 Turn。

## Raw state 与 Story 的差异

Raw state/turn evidence 回答“系统解析、裁定、写入了什么”；Story 回答“玩家如何读到已经允许的结果”。当两者冲突时，先检查 resolved result 与 final applied update，再检查 Narrator payload。TAS 的 canonical state、Reducer 与 commit boundary 仍由 `docs/tas/` 和实时实现定义。

完整字段与逐 Turn trace 见 [`Alpha Save Trace Report`](./research-snapshots/2026-08-16/VOYAGE_ALPHA_SAVE_TRACE_REPORT_20260816.md)。
