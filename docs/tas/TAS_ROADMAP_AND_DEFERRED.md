# TAS 路线与延期

> 更新：2026-11-02。产品取舍以 Owner 最新方向为准。本文区分当前工作、后续建议与延期能力；保存提案不等于已授权实施。
> 旧路线、完成过程、SHA、Gate 与检查计数完整保留在 [2026-10-20 整理前快照](../archive/TAS_ROADMAP_HISTORY_20261020.md)。

## NOW：回到想玩的文字冒险

- Owner 已确认 [AI DM First](TAS_PRODUCT_CONSTITUTION.md#ai-dm-first) 为最高产品与架构原则；方向尚未完成实现。

- 产品目标：以阅读吸引力、人物可信、选择后果、连续性和流畅节奏为中心。规则和结构化数据只在实际体验需要时增加。
- 2026-10-19 的相关 External 更新、Creator API 边界、Owner 想法和战斗构思已整理入库；入口见 [当前状态](TAS_CURRENT_STATE.md)。
- 2026-11-02 按 [代码与设计审查](../archive/TAS_CODE_DESIGN_REVIEW_20261020.md)开展系统优化；结果和验证范围见 [Repair 台账](TAS_REPAIR_EXECUTION_PLAN.md)。版本 0.10.1、Session v2 未改。
- 采用已有世界包、存档证据与公开资料；Owner 不增加 Creator API 订阅开支。
- 以实际游玩问题决定后续调查和实现，继续发挥既有逆向成果。全量重做逆向工程未列为前置任务。

## NEXT：建议的体验验证方向，尚未启动实施

[AI DM First 后续实施指南](../design/TAS_AI_DM_FIRST_IMPLEMENTATION_GUIDE.md)给出审查依据与建议次序。Owner 已授权按指南推进，5.1 接线和可靠性修复已完成，证据与剩余基线失败见该节实施记录。下一包是 5.2：贯通 DM 按需查事实、裁定、执行和叙事的普通冒险切片，并承接重要文字事实和历史；动态物品、灵活任务与奖励沿同一条链接入，再按真实玩法需要完善人物、成长、世界变化，以及一场接入现有角色和保存的完整回合制遭遇。界面和源码随实际改动渐进整理。

1. 选择一小段愿意反复玩的场景，观察叙事是否吸引人、人物是否自然、行动是否清楚、等待是否值得。具体场景由后续任务确定。
2. 在普通冒险主链与必要状态承接后，战斗候选方向为“回合制 + 可读战场 + 独立 Narrator 与人物对话”。[完整构思](../design/TAS_NARRATIVE_COMBAT_CONCEPT.md)包含玩法、引擎与实现边界；先在现有网页验证一场接入真实角色和保存的完整遭遇，再决定推广范围与引擎。
3. 当真实反馈指向翻译、资料复用、布局、草稿／阅读位置或连续性时，修复对应路径；公开更新只提供参照，不能凭外部修复清单认定 TAS 同样有缺陷。
4. 涉及新 External 输入时，针对实际导出核对 V37 及相关字段和 Trigger／Quest 语义。已有导入器对版本号的容忍不等于语义全部兼容。
5. 源码组织按具体功能的改动边界渐进整理；新战斗接入应避免继续把所有 UI、规则和播放逻辑集中追加到 app.js。目录建议见 [Repository Map](TAS_REPOSITORY_MAP.md)。

2 AP、先攻顺序、方格、同伴自动行动和 Three.js 优先均为助手建议。Owner 已明确回合制并表达对独立 Narrator／角色对话框的期望；其余规则与引擎尚未冻结。

## 已有交付的使用重点

当前具备冒险准备、角色库、语言／字幕、渐进资料翻译与本地词典、地图详情、资源图标、AI 配置与取消，以及正式回合／状态／任务的一组有界能力。最新记录见 [当前状态](TAS_CURRENT_STATE.md)，版本行为见 [CHANGELOG](../../CHANGELOG.md)。

翻译增强仍可能包括更充分的世界背景、词条语境与官方译名校订；按实际反馈决定投入。已完成的词典管理和持久化不再重复列作待办。

## DEFERRED：仍未实现或未冻结的范围

| 范围 | 保留的能力边界 |
| --- | --- |
| F17 扩展／新战斗 | 持续敌对、先攻、多 NPC rounds、NPC→NPC 与更完整行动调度；本次进入设计讨论，正式实施仍待具体任务 |
| F06 第二阶段 | 非 numeric damage 的 string/dice/object 来源；根据真实输入决定 |
| Status 扩展 | 通用叠加、替换、任意 buff/debuff 代数、世界时间条件和万能 authoring DSL；真实机制需要时再增加 |
| F18b/c、F11b | 长期摘要、归档、保留／存储、retry revision 及 AI 事件摘要 |
| HS-08、F21 | 未解析开场／Trigger 来源到任务的承接、动态奖励与原约定的后续实际给付仍待设计；完整明确奖励已支持与任务同事务结算。当前 pending 没有后续处理入口；旧 completed 任务不由 rewardApplied 等旧布尔值自动补发 |
| Ability 费用扩展 | 已支持原描述中固定费用识别与持久绑定、情境费用当次裁定；复杂条件、百分比与实际模型识别质量按具体输入处理 |
| 普通物件扩展 | 已有 HS-06 v1 首次取得与本轮场景物件持久身份、位置及取得状态；独立 NPC 库存、掉落／重取、容器和任意魔法物品生成仍待具体设计 |
| V-06 | OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX，保留具体问题，不扩大为通用文本分析承诺 |
| Group / Faction | persistent group continuity、群体战斗、混合结算、promotion、正式 affiliation/control、外交与层级组织 |
| Party | 完整旅行伙伴机制；现有 membership 不代表全部同行行为 |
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
