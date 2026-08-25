# TAS 当前状态

> Snapshot：2026-08-25。Owner 最新确认、实时 Git、真实调用链和测试结果优先于本快照。

## Runtime 基线

- 产品版本保持 `0.9.1`；Session contract 保持 `formatVersion: 2`。
- 当前分支：`refactor/task-03-session-v2`。
- 当前已确认 consequence-family implementation HEAD：`228aac7`；此前 hands-on repair implementation：`738963098fed407ba12c6de950a9a9c1bcc9bd0b`；importer 修复提交：`8579f900d322f7a76cde05426a219fc801179420`。
- 本任务不包含版本、Tag、Release、main merge、rebase、历史改写或 PR metadata 变更。

## 当前阶段

Unified Acceptance 保持其历史 PASS。2026-08-25 targeted hands-on re-audit 结果为 **BLOCKED**：ActionAssessment consequence-family 缺口已修复，但两条 Owner exact Larion replay 尚未形成可提交的端到端通过证据，Owner hands-on acceptance 暂不恢复。

## 2026-08-25 Hands-on Root-Cause Repair

- `ActionAssessment.consequenceFamily` 是 `attack | movement | speech-social | utility | narrative-only` 的闭集；AI 解释 family，Runtime 验证 refs、preconditions 与 consequences，Reducer 保持最终持久化 Authority。`normalizedIntent.action` 与 `method` 只作描述/审计，Resolver 不再以 `attack`、`cast`、`invoke` 等开放标签推断攻击后果。
- ActionAssessment 只作为宽松 object evidence 存入 `transactions.auditRecords`；Session v2 schema 不会在重载时按新的 live ActionAssessment schema 重新校验历史 evidence。旧存档继续可读，无需迁移。
- Story Start 在被接受的 Turn 0 事务中启动并完成；旧 active Story Start 会确定性收敛，普通回合不再请求其语义完成判断或追加 progress。
- Opening Director 的 canonical candidate catalog 覆盖所选 Location 内其他 Area 的命名 NPC template；选中后以原 template 身份、机制与 provenance 在开场 Area 原子实例化。
- Scene 物理入场权限只来自同回合结构化 `actor.spawn` / `actor.move`；当前 Area 提供普通回合物理 grounding，Location 摘要仅在 Area 无 grounding 时回退。
- Narrator Task 模块改为显式白名单；六份验收输入的 SHA-256 重新匹配，完整 `custom` 保留，未知顶层模块默认省略并进入诊断，`retainedUnknownTaskModules=0`。
- 验证：consequence-family 聚焦 Node `188/188`；完整 Node `758/758`；Retry/production 聚焦 `68/68`；修复 E2E provider fixture 后 Chromium `64/64`。Ability visual-tier 浏览器回归包含在 `64/64` 中并通过。

## 2026-08-25 Targeted Larion Replay

- 使用外部 `Official World - Larion - 20260822.json` 的只读输入、系统临时 `worldsRoot` / `savesRoot`、随机端口与全新无状态 Chromium context；未读取或修改 Owner browser/profile/session。
- First Blood 正确创建 Brennan、`Village Common` 与 `story-start:First Blood`。当前 Area grounding 只含 common 的 well、oak、timber houses、shrine 与 alderman hall；millpond、sluice gates 等细节只存在相邻 `Mill Quarter` overlay，未成为 Village Common 当前物理证据。
- First Blood 第一次在本地 60 秒 provider 上限超时；临时 240 秒重放得到真实 opening response，但 Accused Youth 使用未绑定 `opening-actor@accused-youth`，可见 dialogue speaker 渲染为 `undefined`。目标 Actor 未形成已提交 Authority，因此要求的 harmful-spell assessment/check/ops/settlement/Narrator 链未能合法执行。
- Of Hogs 一次真实 opening response 保留 Hearthhome、Bark Balewood、Phineas truffle-hog、Newmoon Fair、Goldspoon debt、calling-harness 与 truffle-paste，且没有替换 cause；Bark dialogue 使用未绑定 `opening-candidate@2` 并渲染为 `undefined`。另一次生成降级为只含 arrival 的 fallback，第三次在 300 秒内没有 `/gm/turn` response。因 Turn 0 未取得完整可提交的 exact pass，ordinary-turn Story Start/Ember/module diagnostics 也没有可接受的端到端证据。
- 当前 hands-on P1 blocker：Opening planned/generated Actor ref 未稳定闭合到可提交 canonical Actor binding，加上 live provider completion 不稳定。该问题独立于 consequence-family 修复，禁止用名称匹配、正文 regex 或虚构目标绕过。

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

- 当前 gate：targeted Larion Opening actor-binding root-cause repair 与 exact replay；Owner hands-on acceptance **BLOCKED**。
- Release、版本升版、Tag、main merge 与 PR metadata 仍需 Owner 单独授权。

详细历史快照已移入 `docs/archive/`；本文件只保留可执行的当前状态。
