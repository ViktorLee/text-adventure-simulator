# TAS 当前状态

> 更新：2026-11-02。本文只维护当前能力、最新产品方向和未完成事项。实现事实以实时源码为准；最近版本交付记录截至 2026-10-08。
> 各轮 SHA、测试计数、旧授权和过程已完整移至 [2026-10-20 整理前快照](../archive/TAS_CURRENT_STATE_HISTORY_20261020.md)。旧记录仅说明各自范围。

## 现在要做什么

Owner 已确认 [AI DM First](TAS_PRODUCT_CONSTITUTION.md#ai-dm-first) 为最高产品与架构原则：AI DM 按需读取事实、裁定和推动故事，系统落实并保存实际变化。方向尚未完成实现；当前仍由 Rules 主导正式裁定，奖励发放依赖已有模板，任务终结会勾完剩余步骤。实际能力以代码为准，后续按该原则设计迁移。

Owner 进一步确认[防剧透任务呈现](TAS_PRODUCT_CONSTITUTION.md#防剧透任务呈现)：任务开始显示概略描述与一条当前步骤，完成后可点击查看简短任务日记；这一方向尚未完成实现。

Owner 将项目重心重新明确为：有小说吸引力、可信因果与人物、自由表达和持续后果的文字冒险；游戏快乐与沉浸优先，工程严谨服务这种体验。完整原则见 [Product Constitution](TAS_PRODUCT_CONSTITUTION.md)。

2026-11-02 的 AI DM First 全系统审查已完成，形成 [后续实施指南](../design/TAS_AI_DM_FIRST_IMPLEMENTATION_GUIDE.md)及四份领域证据。随后按 Owner 授权完成 5.1 独立修复：文件安装与恢复双失败保留旧副本并报告路径、NPC 来源绑定费用接通共享 Resolver、正式 Narrator 透传 triggerGuidance、Event 子效果受阻保留跨回合重试，另完成取消与 fallback 分流及 state-trigger 调用统计。新增定向回归已通过；两项既有测试失败及证据边界见 [Repair 台账](TAS_REPAIR_EXECUTION_PLAN.md)。DM 主导普通冒险、灵活任务与动态物品仍按指南接续。

已保存的设计与调查：
- [External 更新与 Creator API 调查](../external-reference/research-snapshots/2026-10-19/EXTERNAL_UPDATE_REVIEW.md)：8 月研究后至 10 月 17 日的相关公开更新、来源与 Unknown。
- [回合制叙事战斗构思](../design/TAS_NARRATIVE_COMBAT_CONCEPT.md)：Owner 想法、战斗玩法、独立 Narrator／人物对话、引擎候选、实施接缝与阶段建议。
- [仓库结构与接手检查](../archive/TAS_HANDOFF_REVIEW_20261020.md)：目录和职责检查、实际问题、本轮整理与后续结构建议。

战斗设计尚未进入正式实现。Owner 已明确回合制，并希望分别设计 Narrator 与角色对话框；2 AP、方格、Three.js 优先、同伴控制方式均为提案。后续按具体任务选取一段可玩的体验推进，优先级见 [Roadmap](TAS_ROADMAP_AND_DEFERRED.md)。

## 版本与运行入口

- package.json 当前为 **0.10.1**；Session **formatVersion: 2**。2026-10-08 的开发分支收口记录不等于本轮核实了远端、Tag 或正式 Release。
- 启动：根目录“启动游戏.bat”，或 node scripts/ai-bridge.mjs；本地默认入口为 http://127.0.0.1:4173/index.html。
- UI 在 src/，本地服务／资料库／导入在 scripts/，规则在 src/runtime/；职责见 [Repository Map](TAS_REPOSITORY_MAP.md)。
- worlds/、saves/、sessions/ 和本机配置属于用户资料。SDL 属于独立开发基础设施。

## 已有的玩家能力

| 范围 | 当前记录支持的能力与边界 |
| --- | --- |
| 冒险准备 | 世界、主要语言、故事开场、作者模式、角色选择／编辑和旅程确认；保留开场原顺序，支持搜索与地图预览 |
| 自定义角色 | 按世界关联的浏览器本地角色库，独立于世界包刷新／删除；作者模式 difficulty 与系统 gameIntensity 尚无自动映射 |
| 叙事与对话 | 自然语言意图、可选 Action Assessment、Narrator、说话人绑定、头像、逐段播放和字幕；当前对话框切换 narration / event / dialogue 模式 |
| 语言与资料 | 主要语言统一生成与阅读，UI 语言独立；翻译不覆盖原文，公开资料按当前页渐进翻译 |
| 词典 | 世界包 translations/dictionary.json 持久化；分类／语言筛选、批量删除重译、大词典分批保存和恢复；浏览器缓存用于加速 |
| 地图与人物 | 地图详情、地点／区域图片及紧凑人物／资源展示；Party membership 与 Scene presence 分开 |
| 资源图标 | 24 个内置 SVG，辅助模型按资源语义选择，支持手动覆盖；presentation/resource-icons.json 持久化 |
| AI 配置 | Narrative 与 Auxiliary 分别配置；本机 Codex 模型目录、在途取消与基础 provider 路由 |
| 回合可靠性 | Resolver、Validator、Reducer、TurnController 分工；接受叙事后先持久化并应用，再揭晓 Check、播放正文与展示 Settlement；播放期间仍忙碌。播放重试不重复提交，保存失败可重试原候选；正式结算来自 appliedOps |
| 正式机制 | 有界任务生命周期、状态／冷却、濒死／死亡、资源调整和人物身份；能力范围仍有下述缺口 |

上述为已有交付与记录的摘要；2026-11-02 系统优化的具体证据见 [Repair 台账](TAS_REPAIR_EXECUTION_PLAN.md)。本轮没有重跑游戏或所有测试。翻译复用仍包含世界／会话范围、原文、字段类型与目标语言，未改为仅按实体 ID 存储。完整世界背景采集、完整词条语境及官方译名自动校订尚未全部实现。

## 战斗、连续性与未完成能力

- F17 v1 已完成 recent-conflict 的单 NPC opportunity，使用正式 Resolver 路径；它尚未提供完整持续战斗、先攻、多 NPC rounds 或 NPC→NPC 调度。
- retained narrative recall 已有，R09 让当前保留的全部 records 进入投影；正式提交仍执行 `slice(-80)`，当前召回只查仍保留的正文。F18b/c 的摘要生产、长期 archive、retention/storage 与 retry revision 仍待设计；被移出正文未发现另存／回填路径。F11a 开场事件日志已完成，F11b AI 摘要仍延期。
- HS-06 v1 的最近正文精确来源首次取得仍可用；此前系统优化补充现场普通物件的稳定身份、位置与取得状态，支持跨对话关联和同事务取得。独立 NPC 库存、掉落／重取、容器及任意魔法物品机制仍待具体设计。
- HS-07 Status v1／cooldown 与有界来源链已完成既有复核；通用叠加、任意效果代数和世界时间驱动状态未冻结。
- Party 有显式加入／离开及作者初始成员；完整旅行伙伴机制仍待完善。
- Group 可作为开场背景指导；persistent group state、群体战斗及 group-to-actor promotion 未实现。Faction 导入资料可保留，但正式 affiliation/control、外交和组织层级未冻结。
- HS-08 开场／Trigger→Quest 的未覆盖承接仍待处理。F21 已支持来源明确、模板与数量齐全的奖励整包在任务完成时同事务到账；缺选择、模板或数量时任务可完成但奖励整包 pending，**目前没有后续领取入口**，旧 completed 任务也不自动回补。复杂奖励与 pending 后续处理仍待设计。
- Ability 原描述中的固定费用可在同次识别后绑定，后续复用；情境费用按当次裁定，来源变化时重新识别。玩家 Assessment 与 NPC World Agency 均已接共享费用执行，包含明确无费；实际识别效果仍取决于模型与输入。
- V-06 保留 **OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX**；已完成 Player agency 修复不代表任意文本归因问题都已解决。
- 2026-09-24 记录过 Gemini dispatch 的既有基线测试失败；本轮未重测，不宣布其已修复或仍可复现。
- External 最新字段与修复说明尚未通过新的 TAS 导入／实际游戏逐项复核，完整 External parity 从未成立。

具体问题、实现证据与历史复核保留在 [Repair 台账](TAS_REPAIR_EXECUTION_PLAN.md)，不在本页复制执行过程。

## 验收与下一步边界

- 已记录 Capability Gate 与最小真实模型 evidence 为 **PM_REVIEWED / PASS**；其范围仍以原记录为准。
- Final Acceptance 和 Repair overall 保持 **OPEN**。局部测试通过、资料整理或概念演示均不升级体验验收。
- Owner 的正常游玩反馈用于判断自然度、连续性、等待与乐趣；历史 RT/UI 表按需定位，不要求接手者自动重跑整表。
- 当前没有购买 Creator API 订阅、全量重做逆向工程、引擎迁移、正式战斗实施或发布的新增授权。
- 下一项实现以 Owner 的具体要求为准；建议先处理明确缺陷并贯通 DM 主导的普通冒险，随后以一场有角色反应、能回到故事的小型回合制遭遇继续验证。

## 历史与定位

- [整理前完整状态](../archive/TAS_CURRENT_STATE_HISTORY_20261020.md)：各轮完成、验证、基线和历史边界。
- [2026-08-22 前状态](../archive/TAS_CURRENT_STATE_HISTORY_20260822.md)：更早阶段。
- [CHANGELOG](../../CHANGELOG.md)：版本行为历史。
- [Acceptance corpus](TAS_ACCEPTANCE_CORPUS.json)：仅在输入相关任务读取；本轮未更换输入。
