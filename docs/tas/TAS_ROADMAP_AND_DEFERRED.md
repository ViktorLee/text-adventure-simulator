# TAS 路线与延期

> 更新于 2026-12-13。产品取舍以 Owner 最新方向为准。本文区分当前工作、后续建议与延期能力。
> 旧路线、完成过程、SHA、Gate 与检查计数完整保留在 [2026-10-20 整理前快照](../archive/TAS_ROADMAP_HISTORY_20261020.md)。

## NOW：回到想玩的文字冒险

- 持续支持 External 世界更新。首批[世界兼容与存档升级](../specs/EXTERNAL_COMPATIBILITY.md)已接通。优先追踪会改变玩家进度的漏项，关注复杂脚本、特质授予与撤回、任务后续、同名与重命名对象、跨区迁移。原测试档无需逐个转换。
- 普通回合已接入[GM 安排、Narrator 续写](DECISIONS.md#gm-决定情节narrator-接续原文)。已支持分别指定 GM 和正文模型。下一步观察多轮文风、人物口吻、日常动作篇幅、规则交接和实际等待成本，再决定是否调整默认组合及特殊场景。已定交互与延期视觉、翻译事项见[决定索引](DECISIONS.md)。

- Owner 已确认 [AI DM First](TAS_PRODUCT_CONSTITUTION.md#ai-dm-first) 为最高原则；指南第 5 部分的正式 DM／领域／保存切片已实现，体验覆盖见[实施记录](../design/TAS_AI_DM_FIRST_PHASE5_EXECUTION.md)。

- 产品目标：以阅读吸引力、人物可信、选择后果、连续性和流畅节奏为中心。规则和结构化数据只在实际体验需要时增加。
- 2026-10-19 的相关 External 更新、Creator API 边界、Owner 想法和战斗构思已整理入库；入口见 [当前状态](TAS_CURRENT_STATE.md)。
- 2026-11-02 按 [代码与设计审查](../archive/TAS_CODE_DESIGN_REVIEW_20261020.md)开展系统优化；结果和验证范围见 [Repair 台账](TAS_REPAIR_EXECUTION_PLAN.md)。版本 0.10.1、Session v2 未改。
- 采用已有世界包、存档证据与公开资料；Owner 不增加 Creator API 订阅开支。
- 以实际游玩问题决定后续调查和实现，继续发挥既有逆向成果。全量重做逆向工程未列为前置任务。

## NEXT：真实游玩与后续取舍

[实施指南](../design/TAS_AI_DM_FIRST_IMPLEMENTATION_GUIDE.md)第 5 部分的首轮最小工程切片已完成，见[实施记录](../design/TAS_AI_DM_FIRST_PHASE5_EXECUTION.md)。2026-11-05 按新授权推进第 6–8 节，已将完整账本冒险、Director 旅行／学习、旧档恢复和长史查询固化为受控工程组合验证，实际范围见[推进记录](../design/TAS_AI_DM_FIRST_SECTIONS6_8_EXECUTION.md)。后续已选择普通交谈与自由撤离进行真实 6.1 试玩，修复实际接入缺陷，结果与范围见[试玩记录](../design/TAS_AI_DM_FIRST_LIVE_PLAYTEST_20261105.md)。继续以实际游玩的文字吸引力、人物反应与等待体验判断取舍。

1. 已选问路／雨天聊天和撒灰撤离作为首轮真实场景，继续结合实际正文与 Owner 反馈判断叙事、人物、行动与等待的取舍。
2. 在普通冒险主链与必要状态承接后，战斗候选方向为“回合制 + 可读战场 + 独立 Narrator 与人物对话”。[完整构思](../design/TAS_NARRATIVE_COMBAT_CONCEPT.md)包含玩法、引擎与实现边界；先在现有网页验证一场接入真实角色和保存的完整遭遇，再决定推广范围与引擎。
3. 当真实反馈指向翻译、资料复用、布局、草稿／阅读位置或连续性时，修复对应路径；公开更新只提供参照，不能凭外部修复清单认定 TAS 同样有缺陷。
4. 涉及新 External 输入时，针对实际导出核对 V37 及相关字段和 Trigger／Quest 语义。已有导入器对版本号的容忍不等于语义全部兼容。
5. 源码组织按具体功能的改动边界渐进整理；新战斗接入应避免继续把所有 UI、规则和播放逻辑集中追加到 app.js。目录建议见 [Repository Map](TAS_REPOSITORY_MAP.md)。

Owner 已确认回合制、独立 Narrator／人物展示和 DM 控制同伴；当前切片保存顺序、轮次与行动许可。2 AP、先攻扩展、方格及 Three.js 等引擎选择仍是建议。

## 已有交付的使用重点

当前具备冒险准备、角色库、语言／字幕、渐进资料翻译与本地词典、地图详情、资源图标、AI 配置与取消，以及正式回合／状态／任务的一组有界能力。最新记录见 [当前状态](TAS_CURRENT_STATE.md)，版本行为见 [CHANGELOG](../../CHANGELOG.md)。

翻译增强仍可能包括更充分的世界背景、词条语境与官方译名校订；按实际反馈决定投入。已完成的词典管理和持久化不再重复列作待办。

## DEFERRED：仍未实现或未冻结的范围

| 范围 | 保留的能力边界 |
| --- | --- |
| 遭遇扩展 | 已实现有序多角色持续遭遇及保存；更多先攻、AP、战场位置与引擎按实际体验决定 |
| F06 第二阶段 | 非 numeric damage 的 string/dice/object 来源；根据真实输入决定 |
| Status 扩展 | 通用叠加、替换、任意 buff/debuff 代数、世界时间条件和万能 authoring DSL；真实机制需要时再增加 |
| F18b/c、F11b | 原文分段归档／提交头／重写承接已实现；自动摘要、长期压缩及 AI 事件摘要延期 |
| 任务与报酬 | sourced 动态 offer、真实结局／日记、动态物件及 DM 后续给付已接；旧 completed 不按旧布尔值补发，更复杂经济规则按玩法定义 |
| Ability 费用扩展 | 已支持原描述中固定费用识别与持久绑定、情境费用当次裁定；复杂条件、百分比与实际模型识别质量按具体输入处理 |
| 普通物件扩展 | 已实现 player／actor／现场的稳定物权、掉落／重取和零消耗工具；容器、任意魔法机制与完整经济延期 |
| V-06 | OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX，保留具体问题，不扩大为通用文本分析承诺 |
| Group / Faction | persistent group continuity、群体战斗、混合结算、promotion、正式 affiliation/control、外交与层级组织 |
| Party / 成长 | 留守／跟随、受困位置与导师学习已接；更广伙伴日程、XP／升级来源及重大属性选择按世界玩法定义 |
| 世界与创作工具 | 更广事件脚本、视觉编辑器、任意世界自动生成完整战场、AI 创角等需另行定义范围 |
| 其他平台能力 | 移动端、多人、跨世界／跨设备迁移、全包预翻译和新的 provider 扩展 |
| 长期自动编排 | hidden planner、objective graph、跨回合自动规划 |
| 动态临时目标 | External 风格临时 Quest tracker 需独立定义生成、完成、持久化与 Authority |

这些条目不会因文档整理而自动变成实施队列，也不因旧 Gate PASS 而视为完成。若 Owner 后续明确改变其中某项范围，更新对应条目即可。

## 验收与发布

Capability Gate 与最小真实模型 evidence 保留既有 PM_REVIEWED / PASS；Final Acceptance 与 Repair overall 保持 OPEN。旧 Repair 表与验证命令是定位资料，不是所有新任务的默认工作流。实际游玩仍负责判断体验是否值得继续。

提交、推送、版本提升、Tag、Release、main 合并及 PR 更新按当前任务授权执行。

## 追溯入口

- [完整历史路线](../archive/TAS_ROADMAP_HISTORY_20261020.md)
- [既有修复与实际证据](TAS_REPAIR_EXECUTION_PLAN.md)
- [最新外部调查](../external-reference/research-snapshots/2026-10-19/EXTERNAL_UPDATE_REVIEW.md)
