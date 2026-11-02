> 历史快照：2026-10-20 文档整理前的工作区内容，包含当时未提交的文档调整。正文按原记录保留，仅相对链接按归档位置调整。日期、旧“当前／下一步”、Gate 和命令均只属于各自历史范围。现行入口：[当前状态](../tas/TAS_CURRENT_STATE.md)、[路线](../tas/TAS_ROADMAP_AND_DEFERRED.md)。

# TAS 路线与延期

> 执行说明：本文件用于产品优先级与延期范围；dated 授权、验收和发布安排按当时范围理解，不自动触发新任务。通用工作方式遵循当前任务和全局 AGENTS.md。

## 当前交付与后续范围（Owner 2026-10-08）

- 已授权收口并推送 `0.10.1`：资料渐进翻译、世界包本地词典及批量管理、引用复用、主要语言切换、紧凑角色展示、资源图标辅助模型分配与本地配置。实现与检查统一见 [Current State](../tas/TAS_CURRENT_STATE.md) 和 Repair 台账。
- 下一步继续依据实际游玩反馈修正译文复用、排版和等待体验；完整世界背景采集、完整词条语境、著名作品官方译名校订与既有错误译文整理仍需后续实施。当前已有有界已译术语参考，不等于这些增强已全部完成。
- 词典管理和世界包本地持久化已交付，取代下方早期试用中浏览器单独持久化及管理延期的描述。全包预翻译、跨设备迁移与其他长期延期范围保持原队列。Final Acceptance 与 Repair overall 继续开放。

## 资料中文显示试用（Owner 2026-09-24）

- Owner 授权实现开场、人物、区域／地点、物品及玩家／AI 新增资料的中文显示试用版。采用公开显示字段按需翻译、独立浏览器缓存与原文切换；世界与会话 Authority、生成原文和编辑值保持不变。此决定更新此前静态资料翻译的延期范围。
- 本轮优先交付并验证显示接入、字段变动补译与动态内容隔离。译名人工管理、全包离线翻译和跨设备缓存迁移继续留待后续，试用与验证结果见 [Current State](../tas/TAS_CURRENT_STATE.md)。

## 当前版本与体验验收（2026-09-23）

- 当前开发分支已按 Owner 授权升至 `0.10.0`。新游戏四步流程、AI Narrative / Auxiliary 配置、世界读取缓存和近期准备页视觉调整已进入分支；Session 仍为 v2。作者模式难度与系统游戏强度保持独立，是否联动等待产品决定。
- 下一步是 Owner 实际游玩并确认新建游戏、角色库、开场与 AI 等待体验。Final Acceptance、正式 Release、Tag 和 main merge 仍由 Owner 分别决定。

## 新建游戏体验跟进（2026-09-22）

- 已完成世界 setup 的多层缓存与导航复用、开场区域锁定地图预览、确认页角色档案扩展与分区展示、固定尺寸角色卡及无重建选中切换、故事开场和模式卡片整体编辑交互，以及世界详情精简。确认页世界封面只展示。
- 已完成动态创角导航整理、不可选子项置底、属性余点就地提示。玩家自定义角色使用独立浏览器本地库并按世界重新出现，不由世界包刷新或删除流程管理。
- 当前交付等待 Owner 实机检查地图构图、创角密度、确认页比例和本地角色复用。按 Owner 要求不追加自动化或浏览器验证；问题继续由实际游玩反馈驱动。版本、Session schema、Final Acceptance 与 release checkpoint 保持现状。

## 新建游戏界面实施（2026-09-20）

- 冒险准备三个平级侧栏、作者模式及共享角色编辑器已实施，真实 Larion / DND 为验证输入。Owner 9 月 20 日补充的原始开场顺序、不可用条目阅读、封面位置与文案修正已纳入；统一结果与证据见 [Current State](TAS_CURRENT_STATE_HISTORY_20261020.md#新建游戏与角色编辑2026-09-20)。
- 模式、动态创角、手动背景／头像属于本轮范围；AI 创角、静态资料翻译与联网多人继续保持既有范围。本轮技术验证已完成，Owner 可正常游玩复核布局、角色编辑和开场体验；现有 Final Acceptance / Repair overall 保持原状态。


> Snapshot：2026-09-18。路线只描述当前队列；已完成阶段的长篇过程见 `docs/archive/`。

## 角色头像展示（2026-09-18）

- 角色缺图占位与 Journal 人物头像统一为共享 CSS 头肩轮廓；Journal 复用世界包头像解析及加载状态，避免有图仍显示占位。保持现有卡片布局与角色数据。

## 当前优先级（Owner 2026-09-18）

- Codex 先完成导入容错与近期敌人、双语、任务修正的技术收口，复用既有测试与游玩反馈；Owner 暂不重新跑整套 RT 表。完成后的 Owner 工作仅为正常游玩与主观体验确认。
- 已有敌人／双语修正取得隔离真实模型开场、save/reload 和可见投影证据；任务接受后同来源再触发的去重检查通过。具体检查统一保留在 [Repair](../tas/TAS_REPAIR_EXECUTION_PLAN.md#本轮体验收口2026-09-18)。
- 当前版本完成以核心桌面跑团体验稳定为目标；现有长期延期能力继续独立排队。最终体验、发布与 main 合并状态均未因局部测试自动关闭。
- 本轮 implementation `f3ec9c8` 已收口普通地图出口容错和近期双语／敌人／任务修正。正常暂存世界包归档后打包回归通过；下一步按实际游玩反馈推进，不重复启动整轮验收。

## 任务展示与译文跟进（2026-09-17）

- 已实现任务目的地保留、只读到达进度、公开目标与内部判定分离，以及零步骤详情修复；固定开场和中文姓名翻译要求已补齐。验证记录见 Current State。下一步为 Owner 实机确认任务展示和实际译文，既有重复任务机制不凭 External 截图扩展。

## NOW

- Capability Gate 与最小真实模型 evidence 均已由 ChatGPT 独立复核为 **`PM_REVIEWED / PASS`**。Final Acceptance 保持 OPEN，等待 Owner hands-on / gameplay experience acceptance；Repair overall 同样保持 OPEN。HS-08、F21 继续作为独立后续工作包。

- 2026-09-14 HS-06 v1 Lazy Soft-Prop Acquisition：implementation `d7e99fa85d186cae90d437d919a4f1b3efef4d15`，**`PM_REVIEWED / PASS`**（Owner 2026-09-16 确认）。`LATEST_RECORD_ONLY_SAFE` 仅接受最新普通 committed Turn 的有界 narration，已有 snapshot scene 与连续无移动 audit 证明来源；成功的实际 Player Attempt 经 Resolver/Reducer 生成 quantity 1、provenance-only 的正式库存。稳定来源身份、正式 Item 优先、save/reload/recovery/Retry 已覆盖，PM blocker follow-up `59ae17097bb31cd2e154ac5eb0fde10cda5abcb0` 已拒绝同块仅大小写不同的重复标签（same-block case-variant duplicate labels are rejected）；精确 quote 与原始 span 保持。HS-06 v1 已由 ChatGPT PM 独立复核为 `PM_REVIEWED / PASS`；401/401 仍为 Codex 本地执行证据，未记为 PM 重跑。聚焦链 401/401 PASS；详见 [Repair §6.2](../tas/TAS_REPAIR_EXECUTION_PLAN.md#62-hs-06-v1普通-soft-prop-首次取得的验证范围)。其余延期范围、Capability Gate、Final Acceptance、Repair 与 Owner hands-on 不升级。

- 2026-09-14 Structured Player agency / committed Retry Wave A：implementation `7934fe32a40bd83147114b2398e4d67a159adddd`，已按 Owner 确认同步为 **`PM_REVIEWED / PASS`**。PM 独立复核实现、调用链与测试覆盖；301/301、72/72、61/61 为 Codex 本地执行证据，不是 PM 重跑。普通回合八类 Player enactment 只使用 Runtime 结构化权限；Retry snapshot 保存最终正式 Actor 身份与该权限，旧缺权限 snapshot 仍可读/可继续但不支持 committed Retry。offered Quest 长期保留与显式 accept 语义保持。Wave B 为 `OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX`：现有禁止类别传递正确，纯词形缺口需超出本轮授权的修复，继续开放。Wave C implementation `1a354a348c79f2e6a2763c3262ff4f0d8a06584f` 完成六个邻接测试文件的显式 sidecar 同步，72/72 与 61/61 PASS；Wave C 同属 `PM_REVIEWED / PASS`，该波次最终推送基线 `f6da29a17b71ca2fbe24da1be6ed0c427556984b`；验收与证据统一见 [Repair §5.3](../tas/TAS_REPAIR_EXECUTION_PLAN.md#53-structured-player-agency--committed-retry2026-09-14)。

- 2026-09-13 Validator V-02–V-05 / Player-subject attribution / unambiguous follow-up / positive-proof follow-up 已由 ChatGPT 独立复核为 **`PM_REVIEWED / PASS`**；四个 implementation 分别为 `7b9234f852e7a0558a257706c84c03cd95e30f1a`、`40ca2cc9320414414be8ed6e294c9c6e0504c570`、`cdf57760e93660c649b998766990ffbf652131e4`、`b0fa470656abe7ece2ec0f6dc723b3772a6850c6`。positive surface proof 只接受 clause-initial Player 名后的零词、`-ly` 形态副词和小型 auxiliary class；possessive/noun phrase、causative lexical material 与其他 ambiguous structure 不取得 fatal attribution。contract/Bridge、hands-on authority 与 repository docs 计数均为 Codex/local execution evidence，不是 PM 重跑。V-06 保持 **`OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX`**；不声称通用 NLP、代词、缺省主语、远距离从句或任意 body-loss prose 已解决。Capability Gate、Final Acceptance、Repair overall 与 Owner hands-on 均不因此升级。唯一执行台账见 [统一 Repair 计划](../tas/TAS_REPAIR_EXECUTION_PLAN.md)。

- HS-07 A–C、Ability cooldown E、HS-13 F 与 Auxiliary AI G–H 的前一轮 implementation `642f1efaeebe64c737878370a187051cf86252f3` 均为 `PM_REVIEWED`。HS-07D follow-up implementation `16c7589945a41379cf10ec01cf4a789ed919f7a2` 及 target binding / same-proposal duplicate / historical resource projection repair `3b75caa5803c68d651e41fc1ae9be4d60762b800` 已由 ChatGPT 独立复核通过。按 Owner 本次确认，HS-07 Status v1 / cooldown 与 HS-07D Larion source-bound vertical path 均为 `PM_REVIEWED / CLOSED`；HS-13 latest applied-resource semantics 和 Auxiliary AI 保持 `PM_REVIEWED`；不新增 Owner acceptance 或 Gate closure。验证见 [Current State](../tas/TAS_CURRENT_STATE.md)。

- HS-02 independent narrative Actor threshold 已完成，implementation `4f18699e2e5b2f1f93c97a31c0941cc84695b6fa`，`PM_REVIEWED / CLOSED`（Owner 本轮确认）；实际模型消息门槛与 TAS-H 两名 boarder 的既有 materialization consumer 均有 focused 回归。该项已完成 PM 独立复核。
- HS-03/04（含 final guard follow-up）为 `PM_REVIEWED / CLOSED`（Owner 本轮确认）；Owner 实机表现仍独立确认。

- 已批准 Repair implementation 已交付。F19 为 `PM_REVIEWED`（Owner 本轮确认）；F17 v1 为 `PM_REVIEWED / PASS`。Capability Gate 为 **`PM_REVIEWED / PASS`**；Final Acceptance 保持 OPEN。active RT-01–10 完整新执行记录为 `0/10`，Owner hands-on 待执行。真实模型 lane 已为 `REAL_MODEL_LANE_PM_REVIEWED_PASS`：wiring READY，conversation / combat 最小 production-chain evidence PASS。Repair overall 与产品体验验收尚未关闭。

## 已完成阶段背景

1. B1a F01/F03/F04、B1b F13 follow-up、B1c F05/F20 localization follow-up `cddb34c` 与 B1d F12/F16-death implementation `786297447b614fbbc6723b9cd043240a24cd8f4e` 已完成 PM 独立复核；Core Gate 已完成 PM 独立复核；B2a F02/F08 implementation `168f919c1192620a88a09b279ef9992f7a03ac4a` 已由 PM 独立复核为 `PM_REVIEWED`，未发现阻塞问题；B2b F09 implementation `df6d33070d50c746fda5eed861140f24a992627c` 已由 PM 独立复核为 `PM_REVIEWED`，PM 已核对 PR/commit boundaries、production diff、same-name staging regressions、explicit `actor@N` / structured existing Actor path、exact stable-ref collision safety 与 version/schema boundaries，未发现 blocking findings。
2. 当时保持 `0.9.1` / Session v2，继续 V36 visual pipeline 与 Quest presentation correction 后的 Owner hands-on acceptance；当前开发分支版本见页首。
3. 继续以 World / Session / Reducer 为 gameplay Authority，presentation resolver、Quest settlement/Journal、subtitle 与 Resource icons 只承载展示。
4. F16 部分关闭：death 已关闭，世界包版本上限文案已按来源元数据/结构兼容事实纠正；Owner 已确认 Party §17 文案并完成 Constitution 对齐，当前 membership/join/leave 事实已验证；完整 travelling-companion mechanics 仍为 future/deferred。
5. F10 opening requirement implementation 已由 PM 独立复核为 `PM_REVIEWED`；原始实现 SHA 为 `01763dd1acb71e280a369af162aa63f698501690`，participant-priority follow-up SHA 为 `042edf639b6320a7bf27ecff55700307d5a69425`。PM 独立复核覆盖 PR/commit boundaries、remote PR/head state（PR #2 为 Open / Draft / unmerged、base `main`、head `ba06873404dbb370f52636f5d41e77d23355bdc6`）、Trigger participant preservation、Opening hard-first priority、late-required real-chain regression、group/mentioned non-materialization、directed/fallback parity、existing Actor reuse、`MAX_CAST` boundary 与 version/schema boundaries；未发现 blocking findings。focused/full/docs test counts remain Codex local execution evidence, not PM rerun。
6. B3 F14a 已完成 PM 独立复核并保持 `PM_REVIEWED`；B3 F11a 已在 follow-up `0450e0c347878c64723df1eb31cee411e476760f` 后完成 PM 独立复核，状态为 `PM_REVIEWED`。F11a 只关闭 Major Event 对完整 Turn prose 的复制，并将 details 修正为不声称 Narrative Record 仍可用，同时保留 `narrativeRecordIds` 原回合入口；F11b AI 总结继续延期。

7. B3 F07 已在 implementation `def3607400969aab6f4922c5a1ea1b0c7880705e` 后完成 PM 独立复核，状态为 `PM_REVIEWED`。F15 小修已为 `PM_REVIEWED`（Owner 本轮确认）。F18a 与 B3 aggregate 均为 `PM_REVIEWED`，ChatGPT 已完成 PM 独立复核。

## NEXT

1. Codex 优先复用已有证据处理实际游玩反馈；[统一 Repair 的 RT/UI 清单](../tas/TAS_REPAIR_EXECUTION_PLAN.md) 作为内部覆盖参考，不要求 Owner 重新跑整表。技术收口后由 Owner 正常游玩判断自然度、连贯性和等待体验；长期 Session、资源图标与延迟问题按实际反馈跟进。
2. Owner hands-on / gameplay experience acceptance 完成后再复核 Final Acceptance 与 Repair overall；当前两者均保持 OPEN。最小真实模型 evidence 已完成，不再列为 NEXT。
3. Owner 单独决定 release / main merge；该 checkpoint 独立于体验验收。当时产品为 `0.9.1`，Session v2 保持。
4. `UI-OBS-01` implementation `f37b3af52cab8068db8d8fe49a1a76afa9402133` 已完成；focused Chromium `npx playwright test tests/e2e/repair-evidence.spec.mjs` 为 `6/6`。四个可玩世界的普通非 travel Turn 4 提交后，`#sceneTime` 与正式 `uiSelectors.turn(session)` 一致；committed Narrative Retry 保持同一 turn 且标签继续一致。按 Owner 本次确认同步既有 PM 独立复核结论：`PM_REVIEWED`（不新增验收）；Capability Gate 与最小真实模型 evidence 已 `PM_REVIEWED / PASS`，Final Acceptance 仍保持 OPEN。具体证据见 [合并前 Repair 快照](../archive/TAS_REPAIR_EXECUTION_PLAN_20260912.md) 的历史 §25.8。

## 敌人漏登记跟进（2026-09-17）

- 已确认最近两次开场敌人被规划为背景群体，正式角色表缺失。完成开场全阶段敌人分类与普通回合未绑定个体提案的提示修正；133/133 聚焦回归通过，改动未提交。下一步仍是实际模型／Owner hands-on 复核漏登记频率；真实存档保持原样，正文重试继续冻结角色名单。

## DONE in current wave

- 2026-09-17 双语语义修正：主要语言决定阅读顺序，世界原语言正文保持为连续性来源；中文优先时中文译文在前、英文原文在下，关闭双语保留中文。新增可选显示偏好保持旧存档兼容；完整 Node 1056/1056 与隔离 Chromium 四项分轮通过，真实模型表现仍由 hands-on 复核。


- 本轮地图与开局语言 implementation baseline：`7031c3e076036c7a3ab1f214df63989170c142f5`。聚焦 Node / 文档 37/37 PASS，相关隔离 Chromium 28 项分轮通过；Owner 实机体验验收仍独立确认。

- 2026-09-17 正文翻译优先：开局选择游戏主要语言后直接进入角色选择，取消世界包翻译生成步骤，保持正文实时双语与第二语言设置。静态人名、地名和资料先使用原文；自动静态翻译、译名管理与额外翻译模式均延期。既有存档翻译数据继续兼容读取。

- 本地／世界地图顶部介绍移除旧的 72ch 正文宽度限制，文字使用卡片完整内容宽度，保留现有三行摘要与正常边距。

- 背景介绍正文独立滚动：高度上限 min(24vh, 220px)，溢出时显示细滚动条，overscroll contain 阻止边缘滚动传递。隔离 Chromium 验证长文上下滚动、外层位置保持及短文无溢出通过。

- 详情可读性微调：加强下半部遮罩，正文 14px / 1.85 行高并提高对比度；背景介绍改为常展开 section，Region 标题使用“区域详情”。两项相关 Chromium 回归通过。

- Owner 最新纠正详情设计：地图详情改为最大 860px、88vh 的图文叠层面板，图片铺满，标题和正文布局于下半部，以向下加深的渐变保障可读性；右上角关闭按钮独立定位并居中。无图片时使用自然高度。点选卡片保持紧凑；3 项相关 Chromium 回归通过，已核对模拟图片渲染截图，真实插画构图仍待 Owner 实机确认。

- 地图后续视觉调整：本地暗色底图固定裁切铺满、名称按悬停显示；世界区块名称在概览显示并随放大渐隐，最大倍率 6.4。

- 2026-09-17 地图详情与悬停修正：世界地图点击大区块仅更新顶部 Region 介绍，操作浮层仅用于具体地点与 Area；本地顶部展示整个 Location；点选浮层与共享详情面板均接入正式旅行入口，历史只读与已知 Area 边界保持；删除区块左下角标签，本地图片替代斜线背景；修复 inactive 圆圈与 Region 悬停反复切换造成的闪烁。聚焦验证及隔离浏览器证据见 Current State；Owner 实机体验仍独立复核。

- Owner 2026-09-17 交互微调：世界地图支持左键与中键拖拽，左键单击选择保留。

- 世界地图交互与显示调整（2026-09-16）：中键拖拽、指针锚定缩放、无常驻区块阴影、圆标/图示过渡已完成；根据 Owner 后续反馈改为视口投影、固定标记布局与离屏裁剪，完整显示地区名并取消文字缩放。聚焦代码与隔离 Chromium 回归通过；实际世界包性能与 Owner 手感确认仍进入既有 hands-on 队列。

- F17 v1：recent-conflict narrative-only 单 NPC opportunity 已完成；实际起点 `9ce408f7782c16f18b5df0744b6f37c406e6d73a`，production implementation 至 `139687ee6036880ec2ee0ba02e3cac950901110e`，browser fixture follow-up `a56b7a5133212c1837ab20d6f79fa47febe4e92f`，PM review remote baseline `b7f3be3d8134e9e4bfffb339131e5079f80f70a5`。ChatGPT 已独立复核 remote/PR head、提交边界、关键 production 实现、真实调用链、测试覆盖与 active docs，状态 **`PM_REVIEWED / PASS`**。378/378 与 F17 34/34 仍属于 Codex/local execution evidence，不是 PM 重跑；Capability Gate、Final Acceptance、Repair overall 与 Owner hands-on 均不因此升级。

- HS-03/04：implementation `adea36539a915366fd245e63d3fbc12a8d5d2e09` 与 final guard `39f3ff0044fdc3d39fa56802eabf3f591c1f55d2`，`PM_REVIEWED / CLOSED`（Owner 本轮确认）。shared Resolver 统一 formal attack、保留 valid owned generic stat candidate、缺省时允许 transient untrained attack；已知 rule 冲突 fail closed，proposal rule label/DC 不取得 Authority。Narrative guard 在现有 scope 内区分即时伤害、永久身体后果与持续 Status；TAS-L/H 真实存档回归覆盖 render/save/reload/next-turn continuity。执行证据见 Current State，其他 HS/F 延期项保持。

- B4 F19：本人 bounded attackMeans → singular exact abilityRef → NPC assessment → shared Resolver → final Narrator means 已闭环；implementation `b6bf7b54bd3f7f412a42492d4831460535ed6f7b`。`PM_REVIEWED`（Owner 本轮确认）；当前仅支持无额外 structured rules 的既有 numeric damage，Ability cost contract 保持原范围。

- B3 F18a：retained older prose 的 bounded deterministic retrieval 已为 `PM_REVIEWED`，implementation `99f04731d35ae5b4f9f852018c3855c4fed9862f`；保持 recent continuity 与 hard-state precedence，未进入 summary/archive。测试计数仍为 Codex local execution evidence，不代表 PM rerun 或 CI。

- Active authority 已压缩，旧长篇 task proposal 已归档，六项验收输入已固定 manifest，known-failure harness 已退休。
- Quest-level `mainObjective` 已支持零显式步骤，并完成 Story Start、trigger、accept、formal terminal progression、save/reload、projection、schema、reward once 与 Retry 回归。
- 当前六项语料已哈希复核；四个 playable world 的 controlled production paths 均完成 Turn 0、ordinary Turns、save/reload 与 post-reload Turn。V36 importer P1 已修复。
- Hands-on presentation stabilization：恢复 V36/world/NPC art，统一 compact Actor projection，Party/Scene card ownership 互斥，Quest offer 转入 Turn settlement + Journal，改善 bilingual subtitle，并为 dynamic Resources 增加 zero-token icon presentation。
- Resource icon follow-up（implementation `93b970ee49f3c7552b688fbc7720bd9d1cc3135d`）：补齐角色面板 `corruption` 家族的 `tarnish` 剪影与颜色，避免 Larion Tarnish 资源回落为默认方块；`22/22` focused Node 与 `1/1` focused Chromium 已通过，未改变 Session/schema/version。玩家视觉验收仍由 Owner 完成。
- Visual correction：Library/HTTP 真实链支持 V36 Region、Location、Area art 与 crop focus；普通 NPC portrait 复用 world art catalog；Quest settlement 与 Journal 全生命周期统一视觉语法，并以当前 Session Quest 控制历史卡动作。
- Quest Journal follow-up：卡片恢复状态 → 标题 → 来源 → 描述 → 目标 → 动作的纵向扫描顺序，offered 动作保持右下布局，目标状态以主题色 `□ / ☑` 呈现。
- Quest Journal visual unification：状态刻度、衬线标题、正文密度、目标标记和细描边操作已统一到 TAS 主题；内部 source token 已从玩家视图移除。
- Quest Journal container follow-up：Journal 恢复轻量圆角边框与主题深色底，Turn settlement 继续保持无嵌套容器。
- Quest panel/metadata follow-up：移除重复分组状态与多余留白；Journal/快捷目标统一 flat 容器和呼吸圆点；completed 目标灰化删除线；V36 Quest 来源、描述与正式 step + main objective 已贯通。
- External 输入整理：`world-packages/` 每个逻辑世界只保留当前最新版，`archived-world-packages/` 统一收纳被替换版本，`save-references/` 独立保存存档证据；Larion 更新至 `20260828`、DC x Marvel 更新至 `20260822`，manifest 路径与 SHA-256 已同步并通过真实导入、release 与 Chromium gate。
- Quest objective/control correction：active Journal 卡恢复放弃与 clear/set active；追踪状态独立持久化；Larion 零步骤 Quest 分开展示正式完成条件与总目标；显式步骤按行完成，单步完成不再触发整卡灰化或整项任务完成视觉。
- Quest presentation follow-up：Quest offer settlement 复用普通结算容器，resolved 历史记录保留明确状态事件标签与标题；untracked Quest 使用中性 accepted 语法；底部快捷目标透明融入 dock、取消光晕并内缩左边界；Journal 目标圆点对齐首行中线。
- B1b F13 recovery correctness：normal V2 action、Opening 与 reload recovery 共用版本感知 stage/preflight/presentation seam；transient V2 recovery snapshot 显式序列化并恢复 actor ref Map/Set；当前 recovery envelope/status/pipeline matrix 在读取时验证；真实 stale 可自动清除，unavailable/malformed recovery 保留 raw blob 并提供 explicit discard；App wrapper 的 presentation rollback 已通过 save-failure→abandon DOM 回归。narrative、presentation、save retry 与 Opening/stale 回归继续通过 focused、adjacent 与 isolated Chromium 验证。
- B1c F05/F20 result evidence：原主体 `0d1ace0` 保留 Reducer transient transitions、Settlement sequential Health、完整 combat results 与 actor@ participant contract；mortality follow-up `7c6ad45` 将 direct mortality flags 收窄到 Attempt-local applied ops 或结构化 `causedByOpId`，无 cause 的 deadline death 保留到 turn-level summary，并修正 `resolvedResult.attempts[*].actorRef` 与 same-name provider coverage；localization follow-up `cddb34c` 删除递归全字符串替换，改为字段级 actor-reference mapping，并以 formal ID/prose 回归证明原值保持。PM 已完成独立复核；B1d death projection 已进入独立实现与复核队列。
- B1d F12/F16-death：共享 `mortalityState()` 将 formal dead/dying、唯一有效 Health 与 unknown 分层投影到 Party/Scene card；Health=0 只显示 Dying，formal death 才显示 Dead，恢复与缺失 Health 均有明确回退；Narrative Style Guide §8.3 与验收清单已同步 formal death evidence 语义。implementation `786297447b614fbbc6723b9cd043240a24cd8f4e` 已完成聚焦与邻接验证并由 PM 独立复核。
- Core Gate：B1a—B1d direct contracts 与 cross-wave regression 已通过；focused Node `81/81`、`88/88`、`104/104`、`43/43`，repository documentation `7/7`，full Node `797/797`，isolated Chromium recovery `4/4`，mortality/Health `3/3`；当前状态为 `PM_REVIEWED`。
- B2a F02/F08：Action Assessment request 现在包含 bounded request-only `interpretationContext` 与最终 provider user JSON 的 `planningGuidance`；soft prose 不提升为 hard Actor binding，历史/离场 speaker 只保留 provenance。bridge 对 schema-invalid model output 返回 HTTP `422`、`action-assessment-schema-invalid`，usage/audit 计为失败；App 与 Runtime 对 `422` 及 legacy `200 + assessment:null` 均 fail closed。implementation `168f919c1192620a88a09b279ef9992f7a03ac4a` 已通过 focused `74/74`、`43/43`、`76/76`、`67/67`、full Node `801/801` 与 isolated Chromium `2/2`；PM 已独立检查实现、差异与 F02/F08 调用链，状态为 `PM_REVIEWED`，上述测试仍标为 Codex local execution evidence。
- B2b F09：`resolveActorProposalAuthorities()` 不再以 proposal name、normalized name 或 authoritative alias 把 unbound proposal 提升为 existing Actor；`planGeneratedActors()` 不再以 Player/既有 Actor/world definition 的 normalized name 拒绝独立 proposal。validated individual proposal ref 继续形成自己的 stable ActorInstance；explicit `actor@N` / structured existing ref reuse、generated stable-ID 与 exact structural collision safety 保持。implementation `df6d33070d50c746fda5eed861140f24a992627c` 已通过 Runtime V2 staging `61/61`、NarrativeDraft contract + NPC formal `10/10`、full Node `805/805`、`node --check src/gm-runtime.js` 与 `git diff --check`；状态为 `PM_REVIEWED`，PM review 未发现 blocking findings。未改 schema/version/Reducer/persistence/Opening production；Actor/Opening Gate aggregate verification 另行记录为 `PM_REVIEWED`。
- F10 opening requirement classification：Story Start IR schema/compiler、Trigger event context 与 Opening Source Capsule 分别保留 actionable individual、mentioned-only 与 background group 三类结构化集合；Trigger 保留完整 participants，Opening Source Capsule 在唯一 Actor cast bound 中稳定优先 required/forbidden/offstage hard participant，再应用 `MAX_CAST = 16`，Director optional individuals 只填剩余容量，类别集合保持独立并与 Actor capacity 分离。directed/fallback parity、existing Actor reuse、late hard participant 真实 Turn 0 chain、类内稳定顺序、legacy prose 不推断 category 与 mixed participant 防护均有回归。原始 implementation `01763dd1acb71e280a369af162aa63f698501690` 与 follow-up implementation `042edf639b6320a7bf27ecff55700307d5a69425` 已通过 focused `175/175`、完整 Node `817/817`、本轮修改 JS/MJS `node --check` 与 `git diff --check`；PM 独立复核覆盖上述 implementation boundaries、Trigger participant preservation、Opening hard-first/late-required chain、group/mentioned non-materialization、directed/fallback parity、existing Actor reuse、remote PR/head state 与 version/schema boundaries，状态为 `PM_REVIEWED`。上述 tests remain Codex local execution evidence, not PM rerun；Actor/Opening Gate 已另行完成 aggregate verification 与 PM 独立复核，状态为 `PM_REVIEWED`。
- B3 F11a Major Event Journal：原实现 `f015d4fa79c55c056de58741e01fdb94631e4eb8` 已通过 Runtime V2 cutover `61/61`、世界/Session UI `18/18` 与 focused Chromium `2/2`；follow-up `0450e0c347878c64723df1eb31cee411e476760f` 将中文 details 修正为 `开场已记录为系统事件。`、英文 details 修正为 `The opening was recorded as a system event.`，两者只描述 durable event fact，不声称 Narrative Record 仍可用。完整 Turn prose 只保留在 Narrative Record；`narrativeRecordIds` 提供原回合入口，刷新后可恢复，记录缺失时保留事件卡但不显示操作，也不重建正文；save failure → retry 保持一条事件、一条记录与一次 Narrator request。PM 已在上述 follow-up 后独立复核，当前状态为 `PM_REVIEWED`；本轮不包含 F11b AI 总结。
- B3 F14a world setup retry：implementation `5514baaa866bbc32ef5a3e8315c3102035366d70` 已完成 PM 独立复核并标记 `PM_REVIEWED`。New Game 真实 UI 覆盖 setup 失败 → 同世界重试成功 → 最新描述/详情与 Continue 恢复，并确认未创建 Session；成功 HTTP 响应缺少 source hash/version 时仍保持不可用与当前 validation error。F14b 后续 controlled race 已覆盖，未复现 production defect，本轮只补测试。

- Actor/Opening Gate：`PM_REVIEWED`。PM 独立复核：remote PR/head `0d612fbd70314885275b3e3e755dcfccd4cf2b54`（PR #2 Open / Draft / unmerged，base `main`）；Gate commit boundary 仅三份进度文档；F09/F10 production implementation 在各自 PM review 后保持不变；Gate scope 与 evidence 均未包含 Group Population / Group Resolution。测试计数保持 Codex local execution evidence，不代表 PM rerun 或 CI。

- B3 F07 多资源消耗品：App 编译完整有序 effects，两个 Resolver seam 共用规则归一化与既有 Reducer preview/atomic boundary；exact ID 优先、唯一 legacy name、冲突 variants/unsupported effect 整次阻止、满值/零值/负费用与 save retry 均已验证。仅支持 resource adjustment，装备 bonuses 保持原路径，schema/version/B4 边界不变；implementation `def3607400969aab6f4922c5a1ea1b0c7880705e`，状态为 `PM_REVIEWED`，PM 已在该 implementation 后独立复核。
- B3 F15 小修：单一三阶段定义覆盖可见/accessible progress 与返回路径；同世界 premade/Story Start 和现有 creator DOM draft 保留有效选择，换世界只使世界绑定选择/overlay 失效。三个桌面视口未复现当前选人状态布局缺陷，CSS 只移除静态进度值。implementation `e1e0f8fad8204ff65020d32283bd0a70e1ee9372`，状态为 `PM_REVIEWED`（Owner 本轮确认）；完整角色创建继续 deferred。

## DEFERRED

- Status 横向扩展保持 demand-driven：generic stacking、refresh/replacement、当前真实 consumer 之外的 effect category、广义 buff/debuff algebra、无真实 source 需求的 status-to-check modifier framework、更丰富 treatment/cure、world-time conditions 与 universal Status authoring DSL 均延期到真实世界规则或玩家机制提出需求时。TAS 只在真实 world rule 或 player-facing mechanic 需要时横向扩展 Status；优先保留一条已证明的 source → proposal → Runtime → lifecycle 垂直链，不建设推测性的万能引擎。HS-07D 完成后这些项目不进入 immediate next Repair。

- F06 第二阶段：`DEFERRED_CAPABILITY / NOT_REQUIRED_FOR_CURRENT_CORPUS`。当前 numeric `damage` / `data.damage` 与 fallback 保持，未来 string/dice/object 格式等待真实输入及授权。
- F17 后续广义调度仍延期：v1 已完成并经 PM 复核通过的窄 one-gameplay-transaction conflict opportunity；persistent hostility、initiative、多 NPC rounds、NPC→NPC 与其他 formal action 类型需未来独立授权。
- F18b/c：`DEFERRED_CAPABILITY`。retained recall 已完成；summary producer、archive、retention/storage 与 retry revision 策略留待未来冻结。
- F21：`DEFERRED_CAPABILITY / NO_CURRENT_SOURCE_DESCRIPTOR`。六包 408 quests 缺 structured reward/rewards；不从 prose 推断奖励。未来 receipt/completion/backfill 需要独立授权。
- 上述项目与 F11b 均不阻塞本轮已批准 Repair 范围收口；能力差距仍真实存在，当前 Gate 不宣称完整 External parity。
- 正式发布、版本升版、Tag/Release、main 合并与 PR metadata。
- B3 F11b AI 摘要：保持延期，F11a 已完成 PM 复核；后续仍需单独调查已有 Narrator/事件结构是否足够并冻结范围。
- F10 implementation：`PM_REVIEWED`；原始 implementation `01763dd1acb71e280a369af162aa63f698501690` 与 participant-priority follow-up `042edf639b6320a7bf27ecff55700307d5a69425` 均保留。Actor/Opening Gate 已完成 Codex aggregate verification，状态为 `PM_REVIEWED`；persistent group state、group combat、Actor+group mixed resolution 与 group-to-Actor promotion 明确排除；Group Population / Group Resolution B0 只读调查已经完成。
- Future Group/Faction capability：最小 persistent group continuity、正式 Faction affiliation/control，以及可能的 hierarchical subfaction/organization design 均保持延期。Group 描述当前场景中的群体，Faction/organization 描述可长期延续的组织归属，两者不共用一套隐含状态；层级设计属于 TAS 的未来可能性，不是 External parity。当前未授权 Group/Faction production implementation，相关 schema、storage、StateOps、affiliation/control 与 hierarchy semantics 均未冻结。
- 更大范围的战斗、事件脚本、移动端体验、视觉编辑器、多玩家和 provider 扩展。
- 需要新产品决策的隐藏 planner、objective graph、自动长期编排或跨世界迁移设计。
- External 风格的动态临时 Quest tracker（例如从当前叙事生成 “Go to …”）仍需单独定义 Authority、生成、更新、完成与持久化契约；当前 UI 只显示正式 Quest step 与 `mainObjective`。

## 归档入口

旧路线、完成史和长篇设计提案分别见 `docs/archive/TAS_ROADMAP_HISTORY_20260822.md`、`docs/archive/TAS_CURRENT_STATE_HISTORY_20260822.md` 与 `docs/archive/TASK_GENERATION_SPEC_20260822.md`。

## F14b controlled race outcome

- `4e6b570778a5e1834cf349ef4c31d7386ad583fa`：isolated Chromium `2/2`，A setup held → B selected/resolved → A late completion；正常 Fetch cancellation 与测试层仅移除 network signal 两个变体均通过，后者确认 A response body 实际被消费。B 选中标记、列表、详情与 Continue 保持，导航无 Session 创建。
- 结论：**controlled race covered / no production defect reproduced**。生产函数已有 per-request controller.signal.aborted、list requestId 与 selectedWorldKey guard；本轮仅新增回归测试。F14a retry/missing metadata/selected setup 相邻 Chromium `3/3` 通过。当前证据无需 F14b production fix。

## Campaign next gate

B3 implementation/aggregate、F15、F19 与 F17 v1 均保持已确认的 `PM_REVIEWED`；F17 v1 为 `PM_REVIEWED / PASS`。F14b controlled race 未复现 production defect；F16 version facts 与 Party §17 已完成对齐。Capability Gate 与最小真实模型 evidence 已由 ChatGPT 独立复核为 **`PM_REVIEWED / PASS`**；Final Acceptance 保持 OPEN，等待 Owner hands-on / gameplay experience acceptance，Repair overall 亦未关闭。F06 第二阶段、F17 v1 之外的广义调度、F18b/c、F21、F11b、HS-08、Group/Faction persistent authority 与 V-06 明确 deferred/open，不计入当前 Gate 失败，也不视为已完成。执行证据与历史 chain/data/decisions 统一见 Repair Plan §23.4 及本轮 evidence bundle。

实机复核材料补充：Owner 指定的 TAS-L/H 两份存档已归入 [独立参考目录](../tas-reference/save-references/README.md)，可按既有实机验证清单复核。
