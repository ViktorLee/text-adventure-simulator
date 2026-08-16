# 2 TAS Codex Audit — Recent Runtime vs Voyage Behavior Reference

## 结论

当前 Runtime v2 的核心架构仍然成立：

- Authority → Resolver → StateOps → Reducer → Settlement 的责任链稳定。
- Opening Director 的边界清楚。
- Narrator 无永久状态写入权。
- Reducer 原子提交、`appliedOps` 结算、失败关闭式评估都应保留。
- 本轮未发现 Critical 级状态损坏或权威绕过问题。

目前有五项 High 级契约缺口：

1. `generateActionInfo` 尚未进入确定性机械规则层。
2. 单一主行动契约会丢失复合行动与 NPC 多意图。
3. Resolver 的伤害路径仍带有深层 player-only 假设。
4. Scene Event 会在首个普通回合无条件完成。
5. Trigger 的 Planning/State 阶段接入点尚未冻结。

继续实现 NPC Formal Consequential Actions 会叠加在错误的行动与 Resolver 契约上。建议暂停该实现，先完成 Owner 契约确认。Turn 0 Opening 的实测可以继续。

整体判断：H1、H3、H5、H8 成立；H2、H4、H6、H7 部分成立。

---

## 1. 审计基线

| 项目 | 结果 |
|---|---|
| Branch | `refactor/task-03-session-v2` |
| HEAD | `d1f34ff0e0ae5c5fd64c891c64bbac7c50cfa90d` |
| Origin | 与 HEAD 一致 |
| Worktree | 审计前后均 clean |
| 主要审计窗口 | `0603d1c`（Turn 0 重构）→ `d1f34ff` |
| SDL index | current、graph verified、51 files / 1562 symbols |
| 聚焦测试 | 197/197 passed |
| 全量测试 | 本轮未执行；只读语义审计不需要扩大验证 |

覆盖的测试族包括 Rule Resolver、Action Adjudication、Trigger Runtime、State Reducer、Opening Plan、GM Runtime、Runtime v2 Cutover 和 World IR Compiler。

Voyage 参考资料核验结果：

- manifest、comparison matrix 和 17 个 raw source JSON 均可解析。
- alpha/default 与 beta/default 样本内容相同：98,446 bytes，SHA-256 `b1c8ff…734a`。
- Sarva 原始样本仍未进入仓库；manifest 的 `repo_path` 为 `null`，本轮没有用其他世界替代。
- 实时非官方 Wiki 仍标注 Voyage `2.35.0`，与 beta 文档口径一致：[Voyage Wiki](https://wiki.unofficial.voyage/)。

---

## 2. H1 — Scene Event 在首个普通回合自动完成

**判定：CONFIRMED — High**

直接证据：

- [`storyStartLifecycleOps()`](</F:/Codex Projects/Text Adventure Simulator/src/gm-runtime.js:2774>) 在普通回合 `turn >= 1` 时，对 Turn 0 的 active story-start event 同时生成 `scene-event.progress` 和 `scene-event.complete`。
- 两个操作的 reason 都是 `first-ordinary-turn-committed`。
- [`trigger-runtime.js`](</F:/Codex Projects/Text Adventure Simulator/src/runtime/trigger-runtime.js:35>) 只负责 Turn 0 bootstrap 和 opening event context。
- 普通回合没有把 active event 的 beats、预期结果或推进依据送入 Context Builder。
- [`scene-event.schema.json`](</F:/Codex Projects/Text Adventure Simulator/schemas/runtime-v2/scene-event.schema.json:1>) 标记为 Experimental，`templateKind` 固定为 `story-start`，状态只有 `active/completed`。
- [`StateReducer`](</F:/Codex Projects/Text Adventure Simulator/src/runtime/state-reducer.js:319>) 只负责计数或完成，没有 outcome evidence。
- [`runtime-v2-production-cutover.test.mjs`](</F:/Codex Projects/Text Adventure Simulator/tests/runtime-v2-production-cutover.test.mjs:2382>) 已把这套行为写成测试契约。

Voyage 的 Narrative Event 行为是跨一个或多个回合保持 active，由目标结果决定完成；`targetTurns` 是软目标，达到约两倍目标回合数后才进入强制收束路径，并支持 stopped/resume：[Narrative Events](https://wiki.unofficial.voyage/world/narrativeEvents)。

建议：

- 保留 event registry、生命周期 StateOps、Reducer 原子应用和投影机制。
- 移除首个普通回合自动完成规则。
- 每回合向 Context Builder 提供 active event、beats、target outcome、turn count。
- 完成依据采用结构化 outcome evidence。
- Owner 需要选择：
  - 将当前类型明确收窄为 `OpeningHandoffEvent`；或
  - 把 Experimental schema 演进为正式通用 Scene Event 契约。

不建议直接继承 Voyage 的“活动事件数量”限制；TAS 需要独立决定是否允许并发事件。

---

## 3. H2 — 单一主行动约束会丢失复合行动

**判定：PARTIALLY SUPPORTED — High**

[`actionAdjudicatorSystemPrompt`](</F:/Codex Projects/Text Adventure Simulator/scripts/ai-narrative-smoke.mjs:203>) 明确要求：

- 一个 primary consequential action；
- secondary action 只进入 `method`；
- 禁止规划或执行多个行动。

[`ActionAssessment`](</F:/Codex Projects/Text Adventure Simulator/schemas/runtime-v2/action-assessment.schema.json:1>) 是单对象；[`TurnResolution`](</F:/Codex Projects/Text Adventure Simulator/schemas/runtime-v2/turn-resolution.schema.json:1>) 虽然包含 `checks[]` 和 `approvedOps[]`，顶层仍只有一个 intent/assessment。

当前会折叠这些输入：

- “说话并攻击”：说话进入 narrative intent，机械层只处理攻击。
- “防御后反击”：防御退化为 method。
- “喝药并攻击”：Larion 原始规则明确允许 potion alongside another action，当前 Runtime 没有相应尝试集合。
- 多目标攻击：请求目标会被保留，实际机械解析只选一个 effective target。
- 顺序行动：缺少逐尝试的独立 check、cost、outcome 和 evidence。

更隐蔽的契约陷阱位于 [`combatDamageOps`](</F:/Codex Projects/Text Adventure Simulator/src/runtime/rule-resolver.js:436>)：它要求 `checks.length === 1`，并使用末尾 check。直接把多个 assessment 的 checks 拼进数组，会让伤害路径静默失效。

建议引入有上限的 `TurnActionSet`：

```text
TurnActionSet
  attempts[0..N]
    actorId
    normalizedIntent
    targetRefs
    method
    assessment
    check
    costs
    outcome
    approvedOps
```

这应是有界动作集合，不承担规划器职责。Owner 需要先决定：

- 玩家每回合允许几个 consequential attempts；
- speech、movement、item use 是否占用 attempt；
- 顺序与并行语义；
- 多目标攻击是一个 attempt 还是多个 attempt；
- NPC tier 对 intent 数量的影响。

现有单主行动规则在 Owner 决策前仍可作为临时限制。

---

## 4. H3 — `generateActionInfo` 尚未进入机械执行层

**判定：CONFIRMED — High，建议最高优先级**

GM Runtime 会选择 world 的 `generateActionInfo` task，并将其发给评估模型，见 [`buildActionAdjudicationRequestV2`](</F:/Codex Projects/Text Adventure Simulator/src/gm-runtime.js:1060>)。

然而 ActionAssessment 只能携带：

- normalized intent；
- target/item/ability refs；
- method；
- missing facts；
- check specification；
- reason。

它无法表达：

- 确定性资源成本；
- armor adjustment；
- damage typing；
- magic scale；
- immunity/resistance；
- power-gap rule；
- 与行动共存的 item use；
- 失败时仍支付的成本；
- 引用的世界机械规则。

Resolver 因而无法把这些世界规则编译成 StateOps。当前伤害策略见 [`resolveCombatDamagePolicy`](</F:/Codex Projects/Text Adventure Simulator/src/runtime/rule-resolver.js:381>)：

1. ability 显式伤害；
2. item 显式伤害；
3. fallback 为目标最大生命值的 10%。

Larion、Dominion、Overlord 和 DND DE 的 `generateActionInfo` 已包含大量可执行机械信息。当前它们只能影响评估语言、难度建议和 method，无法稳定决定最终资源、伤害或免疫结果。[Voyage Action Info](https://wiki.unofficial.voyage/ai/generateActionInfo) 也明确把 damage scaling、armor/weapon、DC、magic、item combat 列为该任务的职责。

建议采用三段式接口：

```text
World mechanics source
    → bounded MechanicalProposal
    → deterministic policy compiler
    → Resolver / StateOps
```

边界建议：

- AI 可以提出 rule tag、difficulty、cost proposal、damage category、source refs。
- Compiler 验证允许的字段、范围、来源和适用对象。
- Resolver 决定最终 DC、roll、damage、cost 和 StateOps。
- 原始 prose 只作为证据来源，不能直接拥有状态权威。
- 显式世界规则缺失时才进入统一 fallback。

失败与成本需要同批解决。当前仅有 `checkRule.outcomeOps` 能稳定表达“失败仍消耗资源”；普通世界评估没有通用 attempt cost 槽位。

---

## 5. H4 — Trigger 两阶段接入点尚未建立

**判定：PARTIALLY SUPPORTED — High contract / Medium implementation**

当前 [`trigger-runtime.js`](</F:/Codex Projects/Text Adventure Simulator/src/runtime/trigger-runtime.js:1>) 只实现 story-start bootstrap。Importer 会保存 trigger script 数据，[`world-ir-compiler.mjs`](</F:/Codex Projects/Text Adventure Simulator/scripts/refactor/world-ir-compiler.mjs:348>) 的相关 capability 仍未激活。导入路径没有执行这些脚本，见 [`import-voyage-world.mjs`](</F:/Codex Projects/Text Adventure Simulator/scripts/import-voyage-world.mjs:539>)。

Voyage 的 phase 语义：

- Action / Action Text triggers：Planning，Story 之前。
- 其余 triggers：State，Story 之后。
- effects 属于确定性结果。[Voyage Triggers](https://wiki.unofficial.voyage/mechanics/triggers)

TAS 当前无需实现完整 Voyage Trigger Runtime，但应先冻结两个 seam：

1. **Planning Trigger Hook**
   玩家 attempts 分类完成后、NPC intents 生成前运行。

2. **State Trigger Hook**
   已解析事实与 narrative evidence 完成后、同一事务持久化前运行。

第一阶段支持的 effect 建议限定为：

- flag/storage；
- scene event start/progress/complete；
- quest/state marker；
- resource delta；
- location transition。

原始 JS/script 继续作为源数据保存。语义型 State trigger 若依赖故事结果，需要经过结构化提取、验证和 StateOps 编译。

---

## 6. H5 — Resolver 仍带有 player-only 深层假设

**判定：CONFIRMED — High**

可以复用的通用部分：

- check、modifier、resource/status、combat damage StateOps 已携带 `actorId`。
- Reducer 可以处理 player 与 actor instance。
- Mortality planner 会遍历 player 和 NPC actors。
- Settlement 基于 `appliedOps`，适合所有行为者。

player-only 泄漏包括：

- 玩家输入解析固定使用 `session.player.id`，见 [`gm-runtime.js`](</F:/Codex Projects/Text Adventure Simulator/src/gm-runtime.js:1249>)。
- [`combatDamageOps`](</F:/Codex Projects/Text Adventure Simulator/src/runtime/rule-resolver.js:436>) 要求 attacker 是 player。
- 当前 target 不能是 player。
- ability 与 inventory damage source 固定从 player sheet 绑定。
- inventory/equipment reducer 与 settlement 仍是 player 专用。
- Authority Ledger 为 NPC 提供的信息远少于 player sheet。

因此，NPC Formal Actions 需要的工作位于 Resolver 核心接口，单靠上层 adapter 无法完成。

建议：

- Resolver 输入改为 actor-generic `Attempt`.
- Actor capabilities 通过统一只读接口取得。
- Player 与 NPC 可以拥有不同 sheet richness；Resolver 契约保持相同。
- NPC tier、level、abilities 可以映射为有限机械能力。
- NPC inventory/equipment 是否正式化由 Owner 单独授权。
- NPC 与 player 共用 Resolver、Reducer 和 Settlement，避免建立第二套机械引擎。

[Voyage NPC Intents](https://wiki.unofficial.voyage/ai/generateNPCIntents) 显示 NPC intent 会被预评估、解析并叙述，高阶战斗 NPC 还可能产生多个 intents。这进一步要求先完成 ActionSet 和 actor-generic Resolver。

---

## 7. H6 — Direct speech fast path 的作用域风险

**判定：PARTIALLY SUPPORTED — Medium future constraint**

[`consequenceGate`](</F:/Codex Projects/Text Adventure Simulator/src/runtime/rule-resolver.js:287>) 会将安全的直接对话标记为：

- `requiresAssessment: false`
- `narrativeOnly: true`

现阶段这个 fast path 行为合理，并且没有已发生的 Runtime 错误。风险出现在 NPC/Trigger 加入后：`narrativeOnly` 目前挂在整次 resolution 上，容易被解释为跳过整个回合后续阶段。

建议将其明确收窄为：

```text
playerAttempt.narrativeOnly
```

它只跳过该玩家 attempt 的 Assessment/Check。NPC intents、Planning Triggers、State Triggers、Scene Event progression 仍然运行。

这是一项未来集成约束，当前无需单独修改。

---

## 8. H7 — Opening 复杂度与重复防护

**判定：PARTIALLY SUPPORTED — Medium/Low，当前 Keep**

[`opening-plan.js`](</F:/Codex Projects/Text Adventure Simulator/src/runtime/opening-plan.js:1>) 的确存在多层 normalization、source projection、fallback 和 cast binding。最近提交主要在收紧：

- source authority；
- cast binding；
- phase routing；
- deterministic fallback；
- Director 输出失效后的恢复。

现有两类 fallback 保护不同边界：

- deterministic opening-plan fallback；
- GM binding 阶段的二次 fallback。

本轮没有找到可以安全删除的 obsolete guard。Opening Director 当前仍然只负责开场规划，Narrator 和 Authority/Reducer 的边界保持清楚。

建议：

- 当前全部保留。
- Scene Event、ActionSet、Context Builder 契约稳定后，再做一次 Opening convergence audit。
- 完成真实 session 的 Turn 0 cast/prose 验收后，才评估删除重复 source projection 或 fallback。

---

## 9. H8 — 权威文档落后于实时代码

**判定：CONFIRMED — Medium**

[`TAS_CURRENT_STATE.md`](</F:/Codex Projects/Text Adventure Simulator/docs/tas/TAS_CURRENT_STATE.md:1>) 仍以 2026-08-13、`af1ac18` 为基线，描述 NOW B1，并将 Event progression/completion 放在 B2。

[`TAS_ROADMAP_AND_DEFERRED.md`](</F:/Codex Projects/Text Adventure Simulator/docs/tas/TAS_ROADMAP_AND_DEFERRED.md:31>) 也仍把 Event Runtime、NPC Formal Turns、Compound Actions 放在延后区。

实时 HEAD 已经包含：

- B2 简化 event progress/complete；
- world fidelity 工作；
- damage settlement；
- action assessment 稳定化；
- opening authority 加固。

这会让后续 Codex 审计和 Owner 决策以过期状态为起点。建议在架构决策完成后更新 Current State 和 Roadmap；本轮按要求没有修改文档。

---

## 10. 新发现

### A. 通用命名与 story-start 专用 schema 冲突 — High

`SceneEvent` 名称看起来是正式通用模型，schema 实际只允许 `story-start`，也缺少 beats、target outcome、stopped/resume 和 completion evidence。

继续扩展时容易出现两种不兼容路径：

- 修改已经进入测试的稳定 schema；
- 新增一套平行 generic event 类型。

应在 Event Runtime 开始前完成 Owner 定义。

### B. 多 assessment 不能直接合并 checks — High

`TurnResolution.checks[]` 形成了“天然支持多动作”的外观，但伤害逻辑要求恰好一个 check。ActionSet 必须通过 attempt ID 绑定：

```text
attempt → check → costs → outcome → approvedOps
```

不能把所有 checks 和 ops 扁平合并后交给现有 damage path。

### C. 失败与资源成本缺少通用独立语义 — High

Magnus 的不可能魔法、Overlord 的 mana doctrine、Larion 的 spell complexity 都要求：

- 行动可能失败；
- 尝试成本仍然产生；
- 部分成本可能取决于失败类型。

当前普通 AI assessment 无法可靠表达这套语义。建议作为 MechanicalProposal 与 ActionSet 的共同契约处理。

### D. 当前事件没有跨回合叙事反馈闭环 — Medium

Opening event 在 Turn 0 有 context，之后普通回合没有 active event context。即使移除自动完成，Narrator 仍无法有意识地推进 beats。修复 H1 时必须同步补齐 Context Builder，而非只删除 complete op。

---

## 11. 完整 Runtime 管线审计

| 阶段 | 状态 | 结论 |
|---|---|---|
| Player input / action submission | 稳定 | Keep |
| Context Builder | 部分稳定 | active Scene Event 跨回合上下文缺失 |
| Consequence classification | 稳定 | Keep；收窄 narrativeOnly 作用域 |
| Action Assessment | 有界但过窄 | 引入 TurnActionSet / MechanicalProposal |
| Authority binding | 稳定 | Keep |
| Rule Resolver | 核心稳定 | 调整 actor-generic、cost 与 world policy 输入 |
| Check / damage / cost | 部分稳定 | player-only damage 与成本语义需调整 |
| NPC intent/resolution | 尚未建立 | 等待公共契约 |
| Planning Trigger | 缺失 | 先冻结 seam |
| Narrative Brief / Prompt | 稳定 | Keep |
| Narrator / normalize / validate | 稳定 | Keep |
| Authority projection / repair | 稳定 | Keep，后续做收敛审计 |
| State Trigger | 缺失 | 先冻结 seam |
| Preflight / atomic reducer | 稳定 | Keep |
| Settlement from appliedOps | 稳定 | Keep |
| Persistence / next-turn restore | 稳定 | Keep |
| Event continuation | 临时实现 | Replace first-turn completion |

Opening 专用链路：

```text
story-start compiler
→ bootstrap SceneEvent
→ Opening EventContext
→ Opening Capsule
→ Director
→ resolved opening plan
→ cast binding
→ Narrator
→ validation / authority projection
→ Reducer
→ first ordinary turn
→ 当前：无条件 complete
```

问题集中在最后一步。

---

## 12. Keep / Adjust / Delete

### Keep

- Authority Ledger 与 AI 权限边界。
- Resolver 生成 StateOps。
- Reducer 原子提交。
- Settlement 基于 `appliedOps`。
- Assessment 失败关闭。
- Direct speech fast path。
- Opening Director 的开场专用职责。
- location/area、controlled items、damage settlement。
- Scene Event registry 与 lifecycle StateOps 基础设施。

### Adjust

- `generateActionInfo` → MechanicalProposal → deterministic compiler。
- 单一 intent → bounded TurnActionSet。
- Resolver → actor-generic Attempt。
- checks/ops 按 attempt 绑定。
- 成本与成功结果解耦。
- Scene Event 跨回合 context 和 outcome completion。
- Trigger Planning/State hook。
- `narrativeOnly` 收窄到玩家 attempt。
- Current State / Roadmap 文档。

### Delete

当前没有足够证据支持删除 Opening fallback、source projection 或 authority guard。

可以明确替换的是 `first-ordinary-turn-committed` 自动完成规则；执行前仍需 Owner 确认正式 Event 契约。

---

## 13. 推荐执行顺序

1. **Owner checkpoint：冻结行动、机械规则、事件和 Trigger seam。**
2. **接入 `generateActionInfo` MechanicalProposal 与确定性 compiler。**
3. **建立 bounded TurnActionSet、per-attempt check/cost/outcome。**
4. **将 Resolver 的伤害与资源入口改为 actor-generic。**
5. **修正 Scene Event 跨回合 context、progress 与 completion evidence。**
6. **建立 Planning/State Trigger hooks；先实现最小 effect 子集。**
7. **接入 NPC Intents，共用 Resolver/Reducer/Settlement。**
8. **重新审计 Opening convergence 与可删除防护。**
9. **执行完整 player loop、combat、world fidelity、event、NPC 验收。**
10. **同步 Current State 与 Roadmap。**

Owner 需要确认的核心问题：

- 每回合允许多少 consequential attempts？
- speech、movement、item use 如何占用 attempt？
- 世界 AI 可以提出哪些机械字段？
- 最终 DC、伤害、成本和免疫的确定性编译规则是什么？
- Scene Event 的完成证据和 stopped/resume 语义是什么？
- Trigger effect 的首批允许集合是什么？
- NPC 是否拥有正式 inventory/equipment，还是只使用 abilities/tier/resource？

---

## 14. 验收建议

近期可以继续：

- Turn 0 Opening 的 cast、prose、source authority 手工验收。
- Reducer、Settlement、damage application 的聚焦回归。
- MechanicalProposal 和 ActionSet 的 schema fixture 验证。

建议暂缓：

- 将当前复合行动、世界规则伤害和 NPC combat 输出当成最终产品行为进行大规模验收。
- NPC Formal Consequential Actions 的实现。
- Opening fallback 删除。
- 以当前首回合自动 complete 作为正式 Event 体验验收。

---

## 15. 无修改证明

审计结束时：

- Branch：`refactor/task-03-session-v2`
- HEAD：`d1f34ff0e0ae5c5fd64c891c64bbac7c50cfa90d`
- Origin：同一提交
- `git status --short`：空
- 未修改文件
- 未创建 commit、branch、tag、PR
- 未执行 push、merge、rebase、reset 或 release 操作
- 聚焦测试：197/197 passed

SDL 使用快照已持久化：301 次调用，估算节省约 895 万 tokens，整体节省率 95%。
