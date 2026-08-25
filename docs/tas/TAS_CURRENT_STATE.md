# TAS 当前状态

> Snapshot：2026-08-25。Owner 最新确认、实时 Git、真实调用链和测试结果优先于本快照。

## Runtime 基线

- 产品版本保持 `0.9.1`；Session contract 保持 `formatVersion: 2`。
- 当前分支：`refactor/task-03-session-v2`。
- 当前已确认 bridge preview implementation HEAD：`c4733401322d9f5c0221b11eb3289864c532c1e3`；consequence-family implementation：`228aac7`；此前 hands-on repair implementation：`738963098fed407ba12c6de950a9a9c1bcc9bd0b`；importer 修复提交：`8579f900d322f7a76cde05426a219fc801179420`。
- 本任务不包含版本、Tag、Release、main merge、rebase、历史改写或 PR metadata 变更。

## 当前阶段

Unified Acceptance 保持其历史 PASS。2026-08-25 committed targeted replay 已证明 Opening Actor Authority 正常；Owner hands-on acceptance 仍为 **BLOCKED**，当前剩余 P1 是 Of Hogs Turn 0 Narrator 违反 authored opening cause 约束。

## 2026-08-25 Hands-on Root-Cause Repair

- `ActionAssessment.consequenceFamily` 是 `attack | movement | speech-social | utility | narrative-only` 的闭集；AI 解释 family，Runtime 验证 refs、preconditions 与 consequences，Reducer 保持最终持久化 Authority。`normalizedIntent.action` 与 `method` 只作描述/审计，Resolver 不再以 `attack`、`cast`、`invoke` 等开放标签推断攻击后果。
- ActionAssessment 只作为宽松 object evidence 存入 `transactions.auditRecords`；Session v2 schema 不会在重载时按新的 live ActionAssessment schema 重新校验历史 evidence。旧存档继续可读，无需迁移。
- Story Start 在被接受的 Turn 0 事务中启动并完成；旧 active Story Start 会确定性收敛，普通回合不再请求其语义完成判断或追加 progress。
- Opening Director 的 canonical candidate catalog 覆盖所选 Location 内其他 Area 的命名 NPC template；选中后以原 template 身份、机制与 provenance 在开场 Area 原子实例化。
- Scene 物理入场权限只来自同回合结构化 `actor.spawn` / `actor.move`；当前 Area 提供普通回合物理 grounding，Location 摘要仅在 Area 无 grounding 时回退。
- Narrator Task 模块改为显式白名单；六份验收输入的 SHA-256 重新匹配，完整 `custom` 保留，未知顶层模块默认省略并进入诊断，`retainedUnknownTaskModules=0`。
- 验证：consequence-family 聚焦 Node `188/188`；完整 Node `758/758`；Retry/production 聚焦 `68/68`；修复 E2E provider fixture 后 Chromium `64/64`。Ability visual-tier 浏览器回归包含在 `64/64` 中并通过。

## 2026-08-25 Committed Targeted Larion Replay

- 使用外部 `Official World - Larion - 20260822.json` 的只读输入、系统临时 `worldsRoot` / `savesRoot`、随机端口与独立 production bridge/Session v2 调用链；未读取或修改 Owner browser/profile/session。
- First Blood 正确创建 Brennan、`Village Common` 与 `story-start:First Blood`。当前 Area grounding 只含 common 的 well、oak、timber houses、shrine 与 alderman hall；millpond、sluice gates 等细节只存在相邻 `Mill Quarter` overlay，未成为 Village Common 当前物理证据。
- 确定性 full staging 回归证明 `opening-actor@accused-youth` 与同 Location/其他 Area canonical Bark candidate 都在 commit 前绑定 ActorInstance，进入 candidate Session/Scene，并以相同 ID 写入 committed `speakerInstanceId`；每类 Actor 各一个，最终渲染均无 `undefined`。此前 raw bridge preview 的 `undefined` 是 `renderDraft(...)` 未投影 turn-local `narratorActors` 的 false positive，Runtime Opening binding 无需修改。
- First Blood live Turn 0 完成 Story Start，在 `Village Common` 原子提交唯一 `Accused Tarth youth`；无 Mill Quarter millpond/sluice 泄漏。随后 `use fire magic to Accused Tarth Youth` 从 committed Session 精确解析 Actor 与 Ability，Action Adjudicator 返回 `attack` / `check-required`；Runtime 因缺少受支持的本地 check/damage 权威而 fail closed 为 `outcome: none`、零 StateOp、零 settlement，Narrator 与失败结果一致。
- Of Hogs live Turn 0 以 canonical `npc:Bark Balewood` provenance 提交唯一 Bark，Hearthhome、Phineas truffle-hog、Goldspoon debt、calling-harness 与 truffle-paste 均保留；普通回合没有追加 Story Start progress，Ember 未入场且 Hearthhome grounding 保持。Turn 0 Narrator 把 Newmoon Fair 写成 Grand Truffle Fair，并加入“pen latch snapped / left unhooked / rammed the gate”的替代原因，违反 authored opening 约束，exact replay 因此仍不通过。
- 所有请求使用正常 60 秒玩家窗口与 `gemini-3.7-flash`，无 fallback、无 timeout；最慢 First Blood Turn 0 为 55.625 秒。当前 hands-on P1 blocker 是 Hogs authored-cause Narrative 约束，provider timeout 不是当前 blocker。

## 已确认的产品边界

Story Start 与自由回合都产出结构化 Runtime 状态。NarrativeEvent 描述已裁定结果，Reducer 提交永久状态，Settlement 只投影实际 `appliedOps`。Quest 支持 offered、active、completed、failed、declined；显式步骤保持顺序语义，Quest-level objective 可在没有显式步骤时承担当前目标。Retry 复用已保存的确定性结果，不重复游戏状态写入或奖励。

## Unified Acceptance 结果

- Larion、DC x Marvel、Dominion 均完成 Turn 0、5 个 ordinary Turns、save/reload 与 post-reload Turn，三世界 live matrix 全部通过。
- 三个世界的 save/reload 与 post-reload 连续性全部通过。
- DC x Marvel live Narrative Retry 通过；ordinary committed Retry 的 plan-kind 缺陷已由 `2f98fde991a069dd4ce28edbe33d3cc2b3066e72` 修复并有聚焦回归。
- 最终 Node：`754/754`；最终 Playwright：`63/63`。
- 最终 live matrix 无 fallback，`narrativeGenerationOk=true`；未再次出现 provider timeout，未触发 provider Abort，bridge 已恢复 `busy=false`。
- 当前六个外部验收输入由 [`TAS_ACCEPTANCE_CORPUS.json`](./TAS_ACCEPTANCE_CORPUS.json) 固定文件名、角色和 SHA-256；验收 JSON 继续作为仓库外部输入。
- External/Heroes `heroesVersion` 为原样保留的来源 provenance；导入兼容性由既有结构校验决定。V36 `worldVoices` 继续作为 inert compatibility data。完整记录见 [`TAS_UNIFIED_ACCEPTANCE_20260822.md`](./TAS_UNIFIED_ACCEPTANCE_20260822.md)。

## 下一步

- 当前 gate：修复并重放 Of Hogs authored opening cause；Owner hands-on acceptance **BLOCKED**。
- Release、版本升版、Tag、main merge 与 PR metadata 仍需 Owner 单独授权。

详细历史快照已移入 `docs/archive/`；本文件只保留可执行的当前状态。
