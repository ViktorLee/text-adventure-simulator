# TAS AI DM First：第 6–8 节推进记录

> 更新：2026-11-05。Owner 本轮明确推进实施指南第 6／7／8 节：实施阶段、旧档兼容和具体游戏场景。本文记录本次实际组合验证；第 5 部分的首轮实现与此前接线修复见 [Phase 5 实施记录](TAS_AI_DM_FIRST_PHASE5_EXECUTION.md)。

> 本文记录先完成的受控工程组合验证；之后真实 6.1 试玩发现的普通交谈入参与移动接入缺陷、局部修复及实际正文另见[真实模型试玩记录](TAS_AI_DM_FIRST_LIVE_PLAYTEST_20261105.md)。

## 本轮交付与判断

现有生产链具备继续组合验证的前提。本次将普通 DM、任务与物件、遭遇、归档、控制器及文件重开串到同一场冒险，并补上旧 serialized recovery 接入当前 App 的永久回归。旅行／学习的组合检查也贯通到重开后的下一次实际检定。

本轮没有确认需要修改生产代码或迁移协议的缺陷。交付为两个新增回归文件、一个既有集成测试文件的组合用例和相应文档。Session formatVersion 与现有保存／恢复策略沿用当前契约。程序验证使用受控 provider，真实模型的阅读吸引力、人物自然度和等待体验仍待实际游玩；Final Acceptance 与 Repair overall 保持原记录。

## 第 6 节：按依赖串联阶段

| 阶段 | 本次实际结果与证据 |
| --- | --- |
| 0：可靠性小修 | 沿用 Phase 5 及 11-05 接线修复的有效结果；本轮未重新全量审查 5.1 |
| 1：普通冒险纵向切片 | 临时 HTTP `/gm/dm-turn` 经过真实 Director 查询／执行反馈，再进入正式 GM begin、Narrator 消息、stage、TurnController、归档准备及同步保存／应用 |
| 2：记忆与领域结果 | 同一冒险中 sourced offer、显式接受、任务当前目标、账本与护符的实际物权、真实 outcome／journal、文件重开和后续 DM 查询连续 |
| 3：按需扩展 | Director 查询目的地及人物 → 同伴留守 → 旅行抵达导师处 → 同行动付费与学习 → 保存重开 → Director 查询新技能并据该 ID 进行实际检定 |
| 4：完整战斗遭遇 | 玩家、同伴、两名同名守卫按四个稳定身份完成一轮，取账本并收束遭遇；实际撤离移动另沿下一输入执行，重开保留结果 |
| 持续接入 | 旧 V2 缺新增可选字段的继续冒险、原记录首次归档、文件 checkpoint、旧 App recovery、保存与播放失败的不同恢复路径均有本轮组合证据 |

核心冒险的 Narrator 环节使用正式 `buildMessages` 与受控 draft，再由真实 GM stage 校验。展示回调为受控适配，不能据此宣布网页交互或真实叙事体验已验收。

## 第 7 节：旧档与恢复边界

- **v1 文件迁移。** 复用既有定向用例并实际运行：备份、verified temp、替换／重读；替换失败恢复原件；临时文件验证失败保留原件；已提交后的清理或旧 metadata 错误如实报告 committed 状态。五项通过。
- **旧 V2 缺省。** 临时文件 fixture 缺 `narrative.history`、Encounter 和 worldClock；正式重开后可开始新冒险。旧 completed Quest 的原描述、已完成步骤、来源和 `rewardApplied=false` 均保持原样，旧 record ID／正文／sourceTransactionId 保留。
- **身份连续性。** 两名人物同名为 Guard，以不同 Actor ID 参与顺序与重开；护符从委托人实际交付，重试与重开后对象／库存引用稳定，没有按显示名合并身份。
- **未提交旧 recovery。** 旧快照没有 historyPreparation。当前 App 的真实 restore／compatibility／history preparation 入口可为其准备归档；受控确认丢失后再次 JSON 重开，复用原 segment，资源只扣一次，旧原文保留。
- **已提交旧 recovery。** 只恢复展示，归档、persist 与 apply 调用均为零，Session 保持深相等。Session、transaction、pipeline、revision 和未知 envelope 的不匹配在执行前拒绝。
- **原文来源与缺口。** 本次长史夹具提供了真实存在的原文；不将它解释为恢复此前已经丢弃的正文。旧档不会被补造丢失经历。
- **时间与事务。** 完整四人轮只增加一次机械 turn 和一次既有伤势脉冲；保存重试沿同一 candidate／transaction／history 段，已提交播放重试不重做机制。

旧 recovery 回归的网络与展示是内存适配，历史段由真实 history runtime 准备；磁盘与 HTTP 归档边界由独立的账本冒险用例覆盖。验证范围分别保留。

## 第 8 节：本轮选取的具体场景

| 场景组 | 实际组合验证 |
| --- | --- |
| 接任务、防剧透、完成详情与报酬 | offer 保持 offered，玩家显式接受；player selector 与正式 Narrator 消息隐藏未来秘密；完成保留原约定并记录真实 journal／outcome，护符按现有物权交付一次 |
| 完整遭遇、撤离与继续冒险 | 玩家掩护、同伴取账本、两名守卫各自行动，一轮后结束；下一输入实际移到码头，再交账本领奖；同伴与委托人位置、物件持有者和完成状态重开后可查 |
| 保存／播放中断 | 结算 staged candidate 首次同步 storage 失败时世界未应用；retrySave 不增加 DM、plan、narrate、validate 次数，真实 archive 返回 reused；随后播放失败只重播，完成事务及交付各一次 |
| 异地人物、旅行与技能学习 | 同伴原地留守；导师位于目的地；3 枚费用与技能同一行动执行，5 → 2；保存重开后 Director 从 actor query 读到新技能，实际 check 的 total − roll = 7 |
| 旧承诺与长局 | 80 条已存在原文加一条新增，经真实 prepare 与文件 checkpoint 形成 81 条归档、80 条近期投影；重开后正式 HTTP DM historyReader 按公开 `id` 找到第 0 条承诺及原事务来源 |
| 人物知情范围 | DM、指定人物、其他人物和玩家分别读取 Canon 可见投影，私有事实只给允许的视角 |
| 旧档衔接 | 缺新增字段的旧 V2、旧未提交和已提交 recovery、v1 文件迁移均保持各自来源与恢复规则 |

长史用例采用单 segment bootstrap，未模拟 81 次完整 GM 回合。选取的场景证明对应工程链的实际行为；其余场景按相关工作包已有证据和后续实际玩法选择，不能汇总为第 8 节全部场景或体验验收通过。

## 可重复检查入口

本轮实际分别运行以下检查，相关输入与代码未变时可复用结果：

```powershell
node --test tests/ai-dm-adventure-acceptance.test.mjs
node --test --test-name-pattern='Director queries connect' tests/dm-world-continuity-integration.test.mjs
node --test tests/app-legacy-recovery.test.mjs
node --test --test-name-pattern='Session v1 files migrate|migration rename failure|failed temp verification|migration reports committed state|migration keeps committed-state' tests/library-manager.test.mjs
```

账本／长史两项、Director 旅行／学习一项、旧 App recovery 两项、v1 文件迁移五项均通过。未运行全仓测试；此前未变实现的有效检查按其原范围复用。

调查与执行使用 SDL；父代理通过共享 HTTP 桥接，具备原生工具的子代理使用原生 SDL。受限源码窗口仅对已定位文件有界补读，实际文件修改采用桌面原生编辑卡片。本轮没有手动刷新索引或修理 SDL。改动留在工作区，未提交／推送。
