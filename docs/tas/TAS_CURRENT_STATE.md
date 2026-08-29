# TAS 当前状态

> Snapshot：2026-08-30。Owner 最新确认、实时 Git、真实调用链和测试结果优先于本快照。

## Runtime 基线

- 产品版本：`0.9.1`；Session contract：`formatVersion: 2`。
- 当前开发分支：`refactor/task-03-session-v2`；PR #2 保持 Draft / Open / unmerged（最终状态以 GitHub 实时事实为准）。
- Unified Acceptance 历史结果保持 PASS；dated 执行证据已归档至 [`docs/archive/`](../archive/README.md)。
- 版本、Tag、Release、main merge、rebase、历史改写与 PR metadata 不在当前授权内。

## 当前阶段

Hands-on presentation stabilization 已完成实现与完整 gate。implementation baseline：`a525584cf80d78a21a0b3289ab3b031c92491369`（`fix: stabilize hands-on presentation flows`）；完成 docs commit 与 normal push 后交由 Owner 继续 hands-on acceptance。

## 本轮玩家变化

- legacy flat image 与 V36 `images.map` / `images.establishingShot` 进入统一视觉投影；Region、Location、Area 现有 art 可恢复显示。
- NPC ActorInstance 可通过稳定 world template relationship 取得 portrait presentation；Session 不复制新的 portrait gameplay state。
- compact Actor 卡使用安全的当前 player-visible short label。西式两至三段人名可显示首个 personal name；CJK 无空格姓名、单名、title/organization-like labels 保持完整。完整当前名称继续用于 profile、tooltip 与 accessibility。
- Party rail 显示 Player + `session.party.memberActorIds`；Scene cast 从正式 Scene characters 中排除 Party IDs。join 后卡片移到 Party；leave 后仅在 Actor 仍 present/reachable 时回到 Scene；Scene presence 本身不被改写。
- committed Turn 中的 `quest.create/update` settlement 携带同一正式 Quest 并渲染 rich card；offered Quest 持续出现在 Journal `待决定 / Available`。自动 Quest modal 及其 refresh/event/focus plumbing 已移除；accept/decline 继续走正式 lifecycle。
- bilingual subtitle 使用约 84–86% primary prose 的 secondary narrative scale。Narrator contract 要求 preserve source voice rather than source syntax，并禁止超出 source 的润色；primary `text` 仍是唯一 continuity / Authority。
- Resource arrays 继续完全由 world/session 数据驱动。built-in semantic icon registry 与 stable unknown fallback 只决定 presentation；真实 Resource display name 通过 aria label 与 hover/focus/touch-compatible tooltip 可发现，显式 source color 保留。

## 已验证契约

- Story Start 与 ordinary Turns 继续产出结构化 Runtime 状态；Reducer 持有永久状态，Settlement 只投影实际 `appliedOps`。
- Quest lifecycle 保持 `offered → active` 或 `offered → declined`；save/reload 保留 offered state。历史 Turn card 只在 persisted settlement evidence 存在时重建，Journal 始终提供恢复入口。
- Party membership 与 Scene presence 是两个事实；presentation exclusivity 不成为第二 Party/Scene Authority。
- 当前 source/import contract 未发现 structured appellation / hidden true-name reveal 字段，因此本轮没有推断秘密身份或加入 prose regex。
- subtitle 仍由单次 Narrator/provider request 生成 `text + subtitleText`；没有第二 translation request、queue 或 validator。

## 验证状态

- presentation resolver、Session world projection、Party/Scene selectors、Quest settlement、Narrative prompt、UI source contract 的聚焦 Node tests 已通过。
- Quest Journal recovery / accept 与 bilingual subtitle 的聚焦 Chromium tests 已通过。
- 完整 Node：`772/772`；完整 Chromium：`68/68`；repository documentation：`6/6`；聚焦 presentation/UI：`26/26`；`git diff --check` 通过。

## 近期有效历史基线

- `d5662c0`：bilingual subtitle setup/display implementation；`892aa067`：对应 current-state docs baseline。
- `da1764f`：Story Start material-fact fidelity closure；`c473340`：bridge preview turn-local actor projection；`228aac7`：consequence-family implementation；`7389630`：此前 hands-on repair；`8579f90`：V36 importer repair。
- 历史 Unified Acceptance 包含 Larion、DC x Marvel、Dominion 的 Turn 0、ordinary Turns、save/reload 与 Retry matrix；当前六项外部输入由 [`TAS_ACCEPTANCE_CORPUS.json`](./TAS_ACCEPTANCE_CORPUS.json) 固定文件名、角色与 SHA-256。

## 下一步与授权边界

1. 完成本轮完整测试、差异审查、implementation/docs commits 与 normal push。
2. 确认 local HEAD == remote HEAD 且 worktree clean。
3. Owner 继续 hands-on acceptance；ordinary prose continuity 与 provider 波动保持独立观察项。
4. Release、版本升版、Tag、main merge 与 PR metadata 仍需 Owner 单独授权。
