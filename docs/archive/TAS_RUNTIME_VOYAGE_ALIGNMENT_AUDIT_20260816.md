# 2 TAS Codex Audit — Recent Runtime vs Voyage Behavior Reference
> Historical repository evidence from the 2026-08-16 audit. This record is not current product authority, a task queue, or implementation guidance.


## 结论

当前 Runtime v2 的核心架构仍然成立：

- Authority → Resolver → StateOps → Reducer → Settlement 的责任链稳定。
- Opening Director 的边界清楚。
- Narrator 无永久状态写入权。
- Reducer 原子提交、`appliedOps` 结算、失败关闭式评估在审计时均属于现有路径。
- 本轮未发现 Critical 级状态损坏或权威绕过问题。

目前有五项 High 级契约缺口：

1. `generateActionInfo` 尚未进入确定性机械规则层。
2. 单一主行动契约会丢失复合行动与 NPC 多意图。
3. Resolver 的伤害路径仍带有深层 player-only 假设。
4. Scene Event 会在首个普通回合无条件完成。
5. Trigger 的 Planning/State 阶段接入点尚未冻结。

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

- [`storyStartLifecycleOps()`](<../../src/gm-runtime.js:2774>) 在普通回合 `turn >= 1` 时，对 Turn 0 的 active story-start event 同时生成 `scene-event.progress` 和 `scene-event.complete`。
- 两个操作的 reason 都是 `first-ordinary-turn-committed`。
- [`trigger-runtime.js`](<../../src/runtime/trigger-runtime.js:35>) 只负责 Turn 0 bootstrap 和 opening event context。
- 普通回合没有把 active event 的 beats、预期结果或推进依据送入 Context Builder。
- [`scene-event.schema.json`](<../../schemas/runtime-v2/scene-event.schema.json:1>) 标记为 Experimental，`templateKind` 固定为 `story-start`，状态只有 `active/completed`。
- [`StateReducer`](<../../src/runtime/state-reducer.js:319>) 只负责计数或完成，没有 outcome evidence。
- [`runtime-v2-production-cutover.test.mjs`](<../../tests/runtime-v2-production-cutover.test.mjs:2382>) 已把这套行为写成测试契约。

Voyage 的 Narrative Event 行为是跨一个或多个回合保持 active，由目标结果决定完成；`targetTurns` 是软目标，达到约两倍目标回合数后才进入强制收束路径，并支持 stopped/resume：[Narrative Events](https://wiki.unofficial.voyage/world/narrativeEvents)。


---

## 3. H2 — 单一主行动约束会丢失复合行动

**判定：PARTIALLY SUPPORTED — High**

[`actionAdjudicatorSystemPrompt`](<../../scripts/ai-narrative-smoke.mjs:203>) 明确要求：

- 一个 primary consequential action；
- secondary action 只进入 `method`；
- 禁止规划或执行多个行动。

[`ActionAssessment`](<../../schemas/runtime-v2/action-assessment.schema.json:1>) 是单对象；[`TurnResolution`](<../../schemas/runtime-v2/turn-resolution.schema.json:1>) 虽然包含 `checks[]` 和 `approvedOps[]`，顶层仍只有一个 intent/assessment。

当前会折叠这些输入：

- “说话并攻击”：说话进入 narrative intent，机械层只处理攻击。
- “防御后反击”：防御退化为 method。
- “喝药并攻击”：Larion 原始规则明确允许 potion alongside another action，当前 Runtime 没有相应尝试集合。
- 多目标攻击：请求目标会被保留，实际机械解析只选一个 effective target。
- 顺序行动：缺少逐尝试的独立 check、cost、outcome 和 evidence。

更隐蔽的契约陷阱位于 [`combatDamageOps`](<../../src/runtime/rule-resolver.js:436>)：它要求 `checks.length === 1`，并使用末尾 check。直接把多个 assessment 的 checks 拼进数组，会让伤害路径静默失效。

审计时仍存在单主行动规则这一临时约束。

---

## 4. H3 — `generateActionInfo` 尚未进入机械执行层

**判定：CONFIRMED — High**

GM Runtime 会选择 world 的 `generateActionInfo` task，并将其发给评估模型，见 [`buildActionAdjudicationRequestV2`](<../../src/gm-runtime.js:1060>)。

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

Resolver 因而无法把这些世界规则编译成 StateOps。当前伤害策略见 [`resolveCombatDamagePolicy`](<../../src/runtime/rule-resolver.js:381>)：

1. ability 显式伤害；
2. item 显式伤害；
3. fallback 为目标最大生命值的 10%。

Larion、Dominion、Overlord 和 DND DE 的 `generateActionInfo` 已包含大量可执行机械信息。当前它们只能影响评估语言、难度建议和 method，无法稳定决定最终资源、伤害或免疫结果。[Voyage Action Info](https://wiki.unofficial.voyage/ai/generateActionInfo) 也明确把 damage scaling、armor/weapon、DC、magic、item combat 列为该任务的职责。

---

## 5. H4 — Trigger 两阶段接入点尚未建立

**判定：PARTIALLY SUPPORTED — High contract / Medium implementation**

当前 [`trigger-runtime.js`](<../../src/runtime/trigger-runtime.js:1>) 只实现 story-start bootstrap。Importer 会保存 trigger script 数据，[`world-ir-compiler.mjs`](<../../scripts/refactor/world-ir-compiler.mjs:348>) 的相关 capability 仍未激活。导入路径没有执行这些脚本，见 [`import-voyage-world.mjs`](<../../scripts/import-voyage-world.mjs:539>)。

Voyage 的 phase 语义：

- Action / Action Text triggers：Planning，Story 之前。
- 其余 triggers：State，Story 之后。
- effects 属于确定性结果。[Voyage Triggers](https://wiki.unofficial.voyage/mechanics/triggers)


---

## 6. H5 — Resolver 仍带有 player-only 深层假设

**判定：CONFIRMED — High**

可以复用的通用部分：

- check、modifier、resource/status、combat damage StateOps 已携带 `actorId`。
- Reducer 可以处理 player 与 actor instance。
- Mortality planner 会遍历 player 和 NPC actors。
- Settlement 基于 `appliedOps`，适合所有行为者。

player-only 泄漏包括：

- 玩家输入解析固定使用 `session.player.id`，见 [`gm-runtime.js`](<../../src/gm-runtime.js:1249>)。
- [`combatDamageOps`](<../../src/runtime/rule-resolver.js:436>) 要求 attacker 是 player。
- 当前 target 不能是 player。
- ability 与 inventory damage source 固定从 player sheet 绑定。
- inventory/equipment reducer 与 settlement 仍是 player 专用。
- Authority Ledger 为 NPC 提供的信息远少于 player sheet。

因此，NPC Formal Actions 需要的工作位于 Resolver 核心接口，单靠上层 adapter 无法完成。


---

## 7. H6 — Direct speech fast path 的作用域风险

**判定：PARTIALLY SUPPORTED — Medium future constraint**

[`consequenceGate`](<../../src/runtime/rule-resolver.js:287>) 会将安全的直接对话标记为：

- `requiresAssessment: false`
- `narrativeOnly: true`

现阶段这个 fast path 行为合理，并且没有已发生的 Runtime 错误。风险出现在 NPC/Trigger 加入后：`narrativeOnly` 目前挂在整次 resolution 上，容易被解释为跳过整个回合后续阶段。


---

## 8. H7 — Opening 复杂度与重复防护

**判定：PARTIALLY SUPPORTED — Medium/Low**

[`opening-plan.js`](<../../src/runtime/opening-plan.js:1>) 的确存在多层 normalization、source projection、fallback 和 cast binding。最近提交主要在收紧：

- source authority；
- cast binding；
- phase routing；
- deterministic fallback；
- Director 输出失效后的恢复。

现有两类 fallback 保护不同边界：

- deterministic opening-plan fallback；
- GM binding 阶段的二次 fallback。

本轮没有找到可以安全删除的 obsolete guard。Opening Director 当前仍然只负责开场规划，Narrator 和 Authority/Reducer 的边界保持清楚。


---

## 9. H8 — 权威文档落后于实时代码

**判定：CONFIRMED — Medium**

[`TAS_CURRENT_STATE.md`](<../../docs/tas/TAS_CURRENT_STATE.md:1>) 仍以 2026-08-13、`af1ac18` 为基线，描述 NOW B1，并将 Event progression/completion 放在 B2。

[`TAS_ROADMAP_AND_DEFERRED.md`](<../../docs/tas/TAS_ROADMAP_AND_DEFERRED.md:31>) 也仍把 Event Runtime、NPC Formal Turns、Compound Actions 放在延后区。

实时 HEAD 已经包含：

- B2 简化 event progress/complete；
- world fidelity 工作；
- damage settlement；
- action assessment 稳定化；
- opening authority 加固。

这记录了当时文档快照与实时实现状态之间的日期差异。

---

## 10. 新发现

### A. 通用命名与 story-start 专用 schema 冲突 — High

`SceneEvent` 名称看起来是正式通用模型，schema 实际只允许 `story-start`，也缺少 beats、target outcome、stopped/resume 和 completion evidence。

继续扩展时容易出现两种不兼容路径：

- 修改已经进入测试的稳定 schema；
- 新增一套平行 generic event 类型。



### B. 多 assessment 不能直接合并 checks — High

`TurnResolution.checks[]` 形成了“天然支持多动作”的外观，但伤害逻辑要求恰好一个 check。### C. 失败与资源成本缺少通用独立语义 — High

Magnus 的不可能魔法、Overlord 的 mana doctrine、Larion 的 spell complexity 都要求：

- 行动可能失败；
- 尝试成本仍然产生；
- 部分成本可能取决于失败类型。

当前普通 AI assessment 无法可靠表达这套语义。

### D. 当前事件没有跨回合叙事反馈闭环 — Medium

Opening event 在 Turn 0 有 context，之后普通回合没有 active event context。即使移除自动完成，Narrator 仍无法有意识地推进 beats。

---

## 11. 完整 Runtime 管线审计

| 阶段 | 状态 | 历史观察 |
|---|---|---|
| Player input / action submission | 稳定 | 稳定路径 |
| Context Builder | 部分稳定 | active Scene Event 跨回合上下文缺失 |
| Consequence classification | 稳定 | 稳定路径；收窄 narrativeOnly 作用域 |
| Action Assessment | 有界但过窄 | 缺少逐尝试的独立结构 |
| Authority binding | 稳定 | 稳定路径 |
| Rule Resolver | 核心稳定 | 存在 actor-generic、cost 与 world-policy 耦合缺口 |
| Check / damage / cost | 部分稳定 | player-only damage 与成本语义需调整 |
| NPC intent/resolution | 尚未建立 | 等待公共契约 |
| Planning Trigger | 缺失 | 未观察到稳定接入点 |
| Narrative Brief / Prompt | 稳定 | 稳定路径 |
| Narrator / normalize / validate | 稳定 | 稳定路径 |
| Authority projection / repair | 稳定 | 审计时路径存在 |
| State Trigger | 缺失 | 未观察到稳定接入点 |
| Preflight / atomic reducer | 稳定 | 稳定路径 |
| Settlement from appliedOps | 稳定 | 稳定路径 |
| Persistence / next-turn restore | 稳定 | 稳定路径 |
| Event continuation | 临时实现 | 首个普通回合自动完成仍存在 |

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
