# TAS AI DM First：第 5 部分实施记录

> 更新：2026-11-05（首轮实施：11-02–11-03；后续修复：11-05）。Owner 授权一次推进实施指南 5.2–5.12，并在约定位置收口；5.1 已在此前完成。本文记录本轮实际实现、决定、证据和剩余边界，不把受控测试升级为真实模型体验验收。

## 范围与已确认决定

- 最高原则仍为 AI DM First：DM 理解意图、查事实、决定情境后果，系统执行机制、保存实际变化；Narrator 根据实际结果表现。
- Owner 本轮确认：玩家控制自己的角色，同伴和敌人由 DM 按性格、目的与局势行动。
- 当前遭遇采用持久的有序参与者与每次行动许可。一次输入最多推进一轮；完整轮或结束收束推进一次机械 turn，部分轮提交不额外推进。状态脉冲、冷却、濒死等继续使用机械 turn；明确的世界分钟独立累计。
- 新 Session 字段均为 v2 可选扩展；产品版本仍为 0.10.1，Session formatVersion 仍为 2。普通旧记录没有归档头时保持可读，首次正式叙事提交为仍保留的原文建归档。
- 原始任务约定保留；任务当前目标、实际结局与日记分别表达各自语义。物件以实际持有处为真源，不另建第二套所有权登记。

## 工作包结果

| 工作包 | 实际完成 | 最小覆盖与边界 |
| --- | --- | --- |
| 5.1 可靠性 | 保留此前文件回滚留存、NPC 费用来源绑定、triggerGuidance、受阻 Event 承接、取消与用量统计修复 | 证据沿用指南 5.1 记录 |
| 5.2 普通冒险 | 新 DM 查询／执行／反馈循环接入正式 App → GM → Narrator → 保存／呈现；明确装备和资源物品命令保留共享 Resolver 快路 | 受控 provider 检查实际执行、失败后重新决定、普通交谈、取消、配置冻结；阅读吸引力待实玩 |
| 5.3 事实与长史 | Canon 关联身份、知情范围、fact／claim／uncertain；按引用读取撤回事实；不可变原文分段、提交头、记录／关键词／关联对象查询与续页 | Session 仍只同步保存最近 80 条正文；归档承接长史。既往已经丢失的原文无法补造；未新增自动摘要生产 |
| 5.4 灵活任务 | 动态 sourced offer、明确接受、当前目标替换、显式完成／跳过、真实 outcome 与简短 journal；取消终结时自动补完旧步骤 | 履行原约定和改变统治结果均可完成；原描述保留；界面隐藏未来步骤和数量，完成后可点详情 |
| 5.5 物件与报酬 | 稳定 object 身份，player／actor／现场的创建、转移、放下与重取，部分拆分保留 origin；共享 item-use 上下文，钥匙零消耗后果、药剂原子消费 | 可查询原约定与当前持有物，再决定后续给付；同一已存在物件沿原 ID 转移，重复创建受阻。通用容器／任意魔法效果未承诺 |
| 5.6 人物连续性 | DM 可读角色来源、性格资料、关系与 actor-scoped facts；秘密、承诺、声称保持知情边界；留守／跟随与可移动性接入同行 | 同名实例不混用，远处人物和现场人物分开；没有将拒绝任务固定映射为关系扣分 |
| 5.7 旅行与时间 | 途中事实与实际抵达分开；稳定动态地点／area、保存重开、查询和地图列表；明确分钟／小时／天累计 | 留守及受困同伴留在原处；付费旅行足额同批扣费抵达，不足不移动；世界分钟不加速机械冷却 |
| 5.8 学习成长 | actor.learn 窄领域命令：明确 Actor、技能／能力、来源；费用与学习同一行动原子执行，重开后参与实际检定 | 以导师课程贯通；统一 XP 来源、升级阈值和属性选择尚未设计 |
| 5.9 回合制遭遇 | 保存身份、目标、参与者、顺序、轮次、当前 token 与 receipt；玩家／同伴／敌人共用执行链，NPC 能力来源及费用有效；结束 outcome 回到冒险 | 四角色完整轮、NPC→玩家伤害及费用、重开同一行动者、阻止额外行动、生命周期一次；轮末失能后对齐许可，全部失能可明确收束；新 DM 链不追加旧 recent-conflict 攻击 |
| 5.10 界面与日志 | 独立 Narrator 区域与人物对白区域、遭遇状态；任务真实目标和完成日记；沿原播放／跳过／重试；删除不可达 timeline 分支 | 隔离 Chromium 经过真实 DOM／播放事件；角色 HP、库存与当前面板仍读既有正式投影 |
| 5.11 来源与服务 | 按需 WorldPackage 只读查询；installed world 与 Session 的 ID／worldVersion／source hash 对照；provider 配置冻结及实际 metadata；浏览器和发布白名单接齐 | 世界源冲突在模型调用前拒绝；未执行导入脚本。原语言、字幕、图标覆盖与角色准备路径保留 |
| 5.12 保存与恢复 | await 原文 preparation → 再检查 current／revision／同步 preflight → 原同步 persist/apply guard → 呈现；staged 归档准备随 recovery 保存 | 归档失败、丢 ack、localStorage 失败均重试同一候选；已提交只重播，正文重写只换原 record；checkpoint 核对归档头 |

## 2026-11-05 后续接线修复

本次按新的继续开发授权，核对指南 5.3／5.5／5.9 的已实现调用链，修复三个有隔离复现的接线问题：

- **物件引用与执行。** 玩家持有物的查询投影现在附带实际库存 `stackId`；DM 的使用、装备和卸下操作可把稳定 `objectId` 解析到当前玩家库存。药剂消费与资源效果、零消耗工具的情境后果继续使用共享 Resolver。赠送或放下后的物件无法借旧对象引用取用，不增加第二份所有权状态。
- **旧正文精确查询。** Director 的 history 入口统一接受公开查询格式的 `id` 和原有 `recordId`，显式 `recordId` 优先；近期正文与正式归档 reader 共用归一化参数。修复前临时归档 86 条正文、保存重开后的 probe 证明：`id: record:2` 错取最新 20 条，而归档按 `recordId` 能找回第 2 条承诺。修复后的回归覆盖两种入口字段和 reader 参数传递。
- **完整轮后的遭遇收束。** 一轮已完成时，可追加无费用、无能力、无其他效果且条件会生效的纯 `encounter.end`，记录停战／撤退等实际 outcome；其后仍阻止额外动作。原全体失能后的纯结束路径保留。正式 GM staging 回归覆盖夹带效果、费用及失败条件的结束请求受阻、合法收束、结束后额外行动受阻，机械 turn 与轮末生命周期各一次。

物件修复后，dm-runtime／dm-quests-items／dm-gm-integration 三个相关文件共 38 项通过。追加轮末边界修复后，重跑受影响的遭遇用例 8 项通过；Director 的完整定向文件 8 项通过，包含按查询所得对象引用使用新取得药剂、保存归一化及历史查询回归。历史查询新增两项在修改前均失败，修改后通过。

调查、编辑预览与执行检查使用 SDL；结构化源码窗口降级且精确 file.read 被拒时，仅对已定位符号使用有界原生读取，实际修改使用桌面原生编辑卡片。本轮 SDL 图因 closed family digest mismatch 无法打开，获得 Owner 单独授权后由统一管理器 Stop → safe-rebuild Repair → Start，保留原图及配置备份并恢复用量账本。验证使用受控 provider、内存 Session 和临时归档；未调用真实模型，不提升体验验收结论。

## 正式调用链与契约

`app.playPreparedSessionAction → POST /gm/dm-turn → runDmTurn → TextAdventureDmRuntime.resolveDmPlan → beginDmTurnV2 → Narrator → stageTurnV2 → prepareHistoryPersistence → TurnController 原子提交 → presentation`。

DM 先得到有界场景与索引；按需查 actor、fact、quest、object、location、rules、WorldPackage entity／search／related／lore／prompt 和原文。查询长来源可继续读取 excerpt，历史查询按提交 lineage/head 续页。DM 每次执行后读取实际 candidate receipt，再继续决定或结束；原 Session 在这期间不变。一般无持久变化的交谈可一次 Director 请求结束；此后仍经 Narrator。需要查询／执行反馈时增加请求，实际次数、模型、token 与延迟进入既有统计及内部审计。

Narrative／DM 与 Auxiliary 分别固定非敏感 backend/model/reasoningEffort，并保留各自 provider 实际 metadata；语言和模式来自该轮 Session/plan。沿用既有 custom／auto Auxiliary 选择，触发器不被主叙事配置覆盖，必要 retry 复用 plan 中各自快照。世界作者 difficulty 与系统 gameIntensity 分开表达，没有自动映射。

StateOp 增加 object.create／transfer、location.create、actor.learn／stay、encounter.start／advance／end；可选 actionOrder 明确行动先后，同组沿既有 kind 顺序，end-of-turn 生命周期最后处理。有序装备上限修正按当时候选计算；派生展开保留原输入 provenance，同事务重试核对内容，修改／增删原操作会被拒绝。DM 的自动情境行动通过窄内部标记复用既有费用、来源、冷却与状态校验，旧 Assessment 行为保持原契约。

检查结果区分完整成功、partial、failure 与 critical-failure；partial 不兑现完整成功后果和仅成功收费。无法执行的行动给出 blocked receipt，整项不留下部分费用／学习／物权变化，之后独立行动可继续。

私有 Canon 仍存于正式 Session，DM 可以读取；人物按 knownToActorIds 读取；Narrator 的正式消息过滤玩家未知事实及内部 receipt 内容。完成任务的 journal 由 DM 按玩家可知经历书写，精简日志不替代原文与 Canon。

## 原文与保存协议

- `session.narrative.history = {lineageId, head, recordCount?}` 指向当前提交链。分段文件位于既有 save 目录的 `history/segments`，prepare 仅安装不可变候选段。
- prepare 使用 transaction/baseRevision/revision、stable record ID、recordUpserts 与 replacedRecordIds；同内容重试幂等，内容变化冲突。未被提交头引用的候选不进入 DM 查询。
- 最近 80 条正文保留既有浏览器读取体验；更早记录由本地归档按引用、文字或关联身份查询。原文重写以原 record ID 替换，避免旧正文通过搜索重新出现。
- archive prepare/query 与 checkpoint 使用同一既有 library ID 目录规则；路径越界拒绝。Session 内部身份契约维持原样。
- 同步 guard 接收的 persist/apply 仍为同步；HTTP 等待在 guard 前明确完成。等待后再次检查 Session／revision／取消状态，失败保留 staged 供原候选重试。
- checkpoint 先核对 history head。duplicateSave 沿现有目录复制保留历史；descriptor 不嵌目标目录 Session ID，副本可续写自身链。

## 实际验证

正式链组合验证涉及以下十个测试族，共 97 项用例：dm-runtime、dm-director、dm-gm-integration、dm-world-continuity-integration、dm-bridge-config、history-persistence-integration、phase5-domain-wiring、ui-selectors、adventure-view、item-turn-context。最后整合运行先有一项旧 encounter fixture 跨越两轮：它在 encounter.start 已消费玩家行动后又按旋转顺序执行下一次玩家行动；已改为先完成剩余 NPC 轮，再开始完整的新轮，原有“全部行动执行、两条事实、仅加一轮”断言保留，单案复测通过。其余 96 项通过，生产代码未为该 fixture 放开额外行动。之后另补 NPC 同意招募→既有 party.join／leave 和全部失能后的明确结束，各单案通过。轮末毒伤导致下一行动者失能的真实 GM→保存重开接线补充 3/3 通过，普通 preview 不提前消耗许可；Narrator 复用已计算的轮末候选投影。最后 GM／DM／轮末生命周期组合 29/29 通过。

既有机制、能力费用、Reducer、上下文、控制器、任务奖励／进度、发布树与 prompt compiler 的定向组合首跑 183 项：181 项通过；完整 StateOp 白名单夹具漏列新增 8 类型，补齐后原排序／校验断言单案通过；另一个 direct-question-one-actor 压缩率仍为既有 48.3%，低于 50% 断言，原断言保留。5.1 记录的 sparse NPC 第二 Attempt 既有失败本轮未另开修复。

原文与领域基础模块的 history-runtime／narrative-archive、encounter-runtime／world-continuity、dm-quests-items 定向用例已由各模块实现验证通过；后续未变代码复用这些结果。既有 provider 相关定向回归 16 项通过。独立 Auxiliary 配置完善后 service/config 套件 11/11、实际 App 函数配置消费 3/3、R05 staging 既有消费单案通过；覆盖 primary／custom Auxiliary 分离、auto 原选择器、环境及 UI 变化后的各自固定快照。没有运行全仓测试。

隔离 Chromium 用例 `AI DM presentation loads completed journal and session-created location` 实际覆盖 V2 脚本加载、任务日记、动态地图列表、旁白→人物对白、Space 推进、跳过及正文重试；该夹具 DM actions 为空，伤害／费用幂等由 GM 与控制器的实际 StateOps 用例覆盖。跳过按钮因动画采用 force click，此处不声明真实指针稳定性已验证。Auxiliary 接线完成后，主代理以同一隔离 Chromium 单案再次执行并通过。

另一个旧字幕 reload 用例在发新行动前失败：fixture 为字幕文本继承了显式空 translationLanguage，投影无法确定字幕语言。临时改用 HEAD 的 App 和 selector 后同样失败，临时诊断已清理；本轮没有改写其断言或旧记录。

所有验证均使用受控模型、临时磁盘、内存／浏览器隔离夹具及本地 HTTP；未调用真实模型、操作 Owner 正在玩的 Session 或改写真实 worlds/saves。SDL 状态、结构化检索、预览／应用编辑和 runtime 验证已使用；结构化结果不全或大文件编辑受限时，使用准确有界原生读取或命名定向编辑脚本。通过 SDL 写入的文件由工具安排增量索引；收口 repo.status 为 health 100、graph integrity verified，structural／semantic derived 仍报告陈旧。按工具提示继续可用检索通道；未手动刷新，不宣称语义索引已收敛。

## 版本保护与收口

- 改造前工作区快照：`codex/pre-ai-dm-first-20261102`，提交 `9550d4e9ae59e470a353c50a3900c1f875628fb4`，已在此前推送。
- 实施分支：`codex/ai-dm-first`；本轮开始基线 `51d865f61ad135453850ff1f5933488ca070fba8` 已在此前推送。本轮第 5 部分改动尚在工作区，未新增提交／推送。
- 原 `refactor/task-03-session-v2` 分支保留。没有更改版本、Tag、Release 或正式验收结论。
- 本轮所需的同伴控制决定已经得到 Owner 回复。其余最小实现没有等待 Owner 才能交付的阻碍。
- 真实模型的阅读吸引力、人物自然度、查询次数和等待是否值得，仍需正常试玩判断。AP、先攻扩展、格子／引擎、更广 XP／升级、自动摘要和任意魔法等保留后续设计范围；本轮不把这些能力计作完成。
- 当前停在本轮约定交付点。下一步由 Owner 的实际游玩反馈或新的具体任务确定，Final Acceptance 与 Repair overall 保持 OPEN。
