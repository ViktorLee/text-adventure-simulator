# Voyage behavior scenarios

这些场景把 **Alpha observed** traces 转成未来 TAS 设计可引用的 probes。它们是外部 reference，不自动成为 TAS tests；采用某项语义后，再按 TAS contract 写前置状态、允许变化、禁止变化与恢复路径。

## 1. Quoted speech while NPC combat continues

- Player 只提交 quoted speech / `interactNPC`。
- 参与战斗的 NPC 仍可提出 attack/defend intents。
- mechanics 解析命中、damage 与 resource update；Story 同时呈现对白与战场后果。
- Probe：NPC consequential action 是否依赖 Player 先攻击；Narrator 是否只表现固定结果。

来源：Senna tick 1、Magnus tick 6（Alpha observed）。

## 2. Player non-combat action while NPCs act consequentially

- Player `Continue`、ordinary action、离开或分析局势。
- 多个 NPC 可 attack、evade、defend、subdue 或 preventAttack。
- final damage 可以为零，关系/event state 仍可改变。

来源：Tavio tick 2、Senna ticks 3–5、Magnus ticks 2/7。

## 3. One input decomposes into multiple actions

- 一条 multi-clause Player input 同时表达普通行为与 attack。
- interpretation 产生多个 structured actions，各自拥有 difficulty/result。
- resolution/settlement 保留每个 action 的来源并处理 combined turn。

来源：Tavio Ronansay tick 1。

## 4. Multiple NPC attacks and defenses in one Turn

- Player action、多个 NPC attacks、defend/evade/preventAttack 同 Turn 存在。
- proposal list 与 resolved action list 分离。
- 多条 damage/resource updates 一次提交，Story 覆盖所有 required current-turn events。

来源：Senna tick 2、Magnus ticks 2/7。

## 5. Impossible action still has a cost

- intended outcome 解析为 `impossible` / failure。
- 资源成本仍结算；世界可反应。
- Story 不把付费等同于成功，也不丢失 cost。

来源：Magnus tick 4，`-15 mana`。

## 6. Subdue neutralizes damage

- attack 先得到 raw damage。
- 另一 actor 的 `subdue` 进入 formal conflict effect。
- final applied damage 变为 0；audit 能同时解释 raw 与 final。

来源：Cyran tick 4。

## 7. Turn 0 starts durable event/state

- 没有 Player input。
- opening 初始化 authoritative location、storage flags、Narrative Event、Story 与 summary/memory。
- 玩家接管时 durable context 已存在。

来源：Tavio Copperstone/Ronansay、Magnus First Blood、Senna Overboard tick 0。

## 8. Narrator renders fixed Combat Results

- mechanics 先提供 actor、target、success、damage/status result。
- Narrator 生成自然 prose，不改变 hit/miss、damage、status 或死亡结论。
- Story 与 structured settlement 可逐项对齐。

来源：current Alpha/Beta default authored Combat Narration contract + 多份 Alpha combat traces。

## 9. Story stops at the next meaningful Player decision

- 一个 Turn 解决 Player action 与所有即时 required consequences。
- 多 actor scene 可以较长；calm beat 可以较短。
- Story 在玩家拥有新的 meaningful choice 时停止，不代替玩家继续行动或总结情绪。

来源：current default authored Turn Structure/Boundaries + Alpha observed turn shape。

## Scenario template

把 probe 转为 TAS acceptance 时写明：目标、evidence label、前置 authoritative state、输入、proposal、resolved result、final applied state、Story obligations、禁止变化、retry/recovery 与 TAS Authority 来源。Voyage 数值和字段名只在 TAS 明确采用后进入预期。
