# TAS 当前状态

> Snapshot：2026-08-31。Owner 最新确认、实时 Git、真实调用链和测试结果优先于本快照。

## Runtime 基线

- 产品版本：`0.9.1`；Session contract：`formatVersion: 2`。
- 当前开发分支：`refactor/task-03-session-v2`；PR #2 保持 Draft / Open / unmerged（最终状态以 GitHub 实时事实为准）。
- Unified Acceptance 历史结果保持 PASS；dated 执行证据已归档至 [`docs/archive/`](../archive/README.md)。
- 版本、Tag、Release、main merge、rebase、历史改写与 PR metadata 不在当前授权内。

## 当前阶段

Hands-on presentation stabilization 的 V36 visual pipeline 与 Quest presentation correction 已完成实现、真实 Larion 输入验证和完整 gate。Quest Journal 容器修正 baseline：`36f148a`（`fix: restore rounded quest journal containers`）；本轮 normal push 后交由 Owner 继续 hands-on acceptance。

## 本轮玩家变化

- Library 在 `getWorldDetails()` 前统一解析 legacy flat `imageUrl`、V36 Region `images.map`、Location/Area `images.establishingShot` 与 `crop.focus`；Area art 已进入 HTTP world payload 和 browser presentation。
- NPC ActorInstance 可通过稳定 `templateId` / `entityId` 从 `world.art.characters` 取得普通 world NPC portrait；premade Player portrait 保持原路径，Session 不复制新的 portrait gameplay state。
- compact Actor 卡使用安全的当前 player-visible short label。西式两至三段人名可显示首个 personal name；CJK 无空格姓名、单名、title/organization-like labels 保持完整。完整当前名称继续用于 profile、tooltip 与 accessibility。
- Party rail 显示 Player + `session.party.memberActorIds`；Scene cast 从正式 Scene characters 中排除 Party IDs。join 后卡片移到 Party；leave 后仅在 Actor 仍 present/reachable 时回到 Scene；Scene presence 本身不被改写。
- committed Turn 中的 Quest settlement 保留当回合历史内容，动作可用性从当前 Session Quest 解析；旧 Turn 在 Quest active/terminal 后不会恢复 Accept/Decline。Journal 的 offered、active 与 terminal/archive 状态使用同一 Quest visual grammar，并按待决定、进行中、归档分组。Journal 卡片使用 TAS 细描边、12px 圆角与轻量深色容器；标题、状态刻度、正文、按钮与 `□ / ☑` 使用现有衬线、金色点缀和日志留白语言，内部 migration/runtime 来源不进入玩家界面。Turn settlement 保持无容器的事件流表达。
- bilingual subtitle 使用约 84–86% primary prose 的 secondary narrative scale。Narrator contract 要求 preserve source voice rather than source syntax，并禁止超出 source 的润色；primary `text` 仍是唯一 continuity / Authority。
- Resource arrays 继续完全由 world/session 数据驱动。built-in semantic icon registry 与 stable unknown fallback 只决定 presentation；真实 Resource display name 通过 aria label 与 hover/focus/touch-compatible tooltip 可发现，显式 source color 保留。

## 已验证契约

- Story Start 与 ordinary Turns 继续产出结构化 Runtime 状态；Reducer 持有永久状态，Settlement 只投影实际 `appliedOps`。
- Quest lifecycle 保持 `offered → active` 或 `offered → declined`；save/reload 保留 offered state。历史 Turn card 只在 persisted settlement evidence 存在时重建，Journal 始终提供恢复入口。
- Party membership 与 Scene presence 是两个事实；presentation exclusivity 不成为第二 Party/Scene Authority。
- 当前 source/import contract 未发现 structured appellation / hidden true-name reveal 字段，因此本轮没有推断秘密身份或加入 prose regex。
- subtitle 仍由单次 Narrator/provider request 生成 `text + subtitleText`；没有第二 translation request、queue 或 validator。

## 验证状态

- 真实 `Official World - Larion - 20260822.json` 已在临时目录完成 import → Library → `getWorldDetails()` 验证，Region、Location、Area、普通 NPC 与 premade Player art 均抵达规范化投影。
- Quest offered/active/terminal grammar、纵向阅读顺序、offered 三项动作、completed `☑`、历史 settlement live-state 动作解析、Area HTTP payload、普通 NPC portrait 与 legacy flat image 均有聚焦回归。
- 隔离 Chromium 已视觉检查 offered/active Journal、active historical settlement、world map art、local establishing art 与普通 NPC portrait。
- 完整 Node：`773/773`；完整 Chromium：`70/70`；`git diff --check` 通过。
- 本次 Journal 局部修正追加验证：UI Node `17/17`、聚焦 Chromium `4/4`，并重新检查 offered/active 实际截图。

## 近期有效历史基线

- `d5662c0`：bilingual subtitle setup/display implementation；`892aa067`：对应 current-state docs baseline。
- `da1764f`：Story Start material-fact fidelity closure；`c473340`：bridge preview turn-local actor projection；`228aac7`：consequence-family implementation；`7389630`：此前 hands-on repair；`8579f90`：V36 importer repair。
- 历史 Unified Acceptance 包含 Larion、DC x Marvel、Dominion 的 Turn 0、ordinary Turns、save/reload 与 Retry matrix；当前六项外部输入由 [`TAS_ACCEPTANCE_CORPUS.json`](./TAS_ACCEPTANCE_CORPUS.json) 固定文件名、角色与 SHA-256。

## 下一步与授权边界

1. Owner 继续 hands-on acceptance，重点复核真实长期 Session 中的地图视觉、Quest 信息密度与状态切换。
2. ordinary prose continuity 与 provider 波动保持独立观察项。
3. Release、版本升版、Tag、main merge 与 PR metadata 仍需 Owner 单独授权。
