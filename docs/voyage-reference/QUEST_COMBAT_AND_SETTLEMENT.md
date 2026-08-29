# Voyage 任务、战斗与结算参考

## Authority boundary

**Alpha/Beta default authored** 明确支持：

```text
actor intent
→ Engine mechanical combat
→ authoritative Combat Results
→ Narrator rendering
→ structured persistence / settlement
```

Narrator 不自行决定 hit/miss、damage amount、status effect、serious injury 或 death。没有固定 Combat Results 时可描写威胁和交锋，不应凭 prose 提交决定性伤亡。

## NPC consequential combat

**Alpha observed**：

- Senna 只说话时，Kester 仍正式攻击并造成 17 damage；
- 玩家 `Continue`、离开或 ordinary action 时，battle actors 仍可攻击、防御或推进冲突；
- NPC→Player、NPC→NPC 与 Player→NPC 共用 broad resolution/persistence path；
- 同一 Turn 可容纳多个 attacks、defenses 与多条 resource updates；
- combat event 可以存在而 final damage 为 0。

Intent proposal 与 resolved action 分层：`npcIntentResults` 记录想做什么，`actionResults` 与 damage/status records 记录实际发生什么。

## Formal conflict actions

Alpha traces 观察到 `attack`、`defend`、`evade`、`preventAttack`、`subdue`：

- evade 可降低 damage；
- defend/preventAttack 参与 attack resolution；
- subdue 可把 raw damage 从 11 降为 0；
- 同一 actor 一 Turn 可拥有多个 intents/actions。

完整 simultaneous ordering、stacking、multi-target tie-break 仍是 **Unknown**。这些例子支持“防御改变正式 resolution”，不提供 TAS 的具体优先级规则。

## Multiple actions and costs

**Alpha observed**：一个 Player input 可分解成多个 structured actions；multi-actor Turn 也可产生一组 combined resolved actions。

result、cost 与 persistent consequence 相互独立：Magnus 的 `impossible` attempt 仍消耗 15 mana；failed attack 可触发 NPC counteraction；zero-damage combat 仍可改变 relationship/event state。

## Alpha observed damage stages

Alpha logs 多次暴露以下结构：

```text
baseDamage
× multiple-action modifier
× item multiplier
× impact modifier
× random factor
× damage/type/difficulty/armor modifiers
+ optional flat combat attribute bonus
→ raw damage
→ defend/evade/subdue/preventAttack effects
→ final applied damage
```

exact Alpha `baseDamage` derivation、完整 conflict priority 与 Alpha/Beta numeric parity 均为 **Unknown**。Beta Wiki 的 current numeric rules 只能标为 task-time **Beta documented**，不能写成 Alpha 或 TAS rule。

## Structured settlement

**Alpha observed** 的单 Turn durable updates 可同时包含：

- health/mana/stamina damage、cost、heal；
- relationship change；
- inventory consumption/creation；
- quest objective/completion；
- XP/reward；
- Narrative Event completion；
- location/world records。

Story 负责让结果可读；`statusUpdates`、resources、inventory、quest/event state 等结构承担持久事实。raw/displayed intent 与 final applied amount 可能不同，例如 Near Death floor 或 conflict effect 改变最终落地值。

## Quest / Narrative Event handoff

**Beta documented**：Trigger 可初始化/推进 Quest、启动 Narrative Event；Event 完成后 `onCompleteEffects` 可继续 quest、storage、resource 或下一 Event。**Alpha observed**：First Blood 的一次 resolved victory 能串联 defeat、objectives、quest completion、mana cost、XP 与 Story/State cascade。

Custom worlds 证明 quest/event/trigger 可组合成复杂 authored progression；规模与数值不是 TAS 目标。

## TAS 使用边界

可借鉴 shared resolution、fixed result rendering、formal defense、independent costs 与 structured settlement。任何 Voyage formula、tier multiplier 或 mortality edge case都需先标记来源，再由 TAS Authority 单独设计。

## 2026-08-30 comparison observation

**Observed（comparison only）**：Voyage 测试中的 Senna + `Not What She Summoned` 保留 Senna 的 canonical Giantborn / Berserker / Tuskhollow identity，同时软化 literal Earth-origin prose；`Jeans`、`T-Shirt`、`Sneakers` 仍由 Voyage 正式授予并装备。这条观察只用于比较，不构成 TAS parity requirement 或产品决定。
